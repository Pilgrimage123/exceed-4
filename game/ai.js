// ===== ai.js =====
// ============================================================
// AI — heuristic action policy + Monte Carlo strike selection
// ============================================================
// IMPORTANT (fairness / "no cheating"): every function in this file that
// reasons about the OPPONENT only receives a `PublicInfo` snapshot built by
// publicInfoOf() below. That snapshot never includes opponent.hand contents,
// only its length. The AI reconstructs a plausible opponent hand by
// sampling uniformly from cards that are still "unseen" to it (i.e. not in
// the opponent's own discard/gauge/boosts-in-play, which ARE public per the
// rulebook). This mirrors what a competent human opponent could infer.


function publicInfoOf(player, engine = null) {
  return Engine.buildPublicPlayer(player, false, engine);
}

function _fallbackAiRng(seed = 0x517cc1b7) {
  if (typeof Engine !== 'undefined' && typeof Engine.createRng === 'function') {
    return Engine.createRng(seed);
  }
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// How consistent is a candidate hand with what this player has actually been DOING?
//
// The hand sampler draws uniformly from everything not visibly out of the opponent's
// deck, which is a correct prior and a poor belief: it never updated on anything the
// opponent did. Someone who chose to start an exchange from Range 4 is holding
// something that works at Range 4; someone who walked to Range 4 wanted to be there;
// someone who spent their turn on a Boost was, more often than not, holding a hand that
// couldn't start one from where they stood. None of that is hidden information — it is
// the ordinary read every human player makes automatically.
//
// Returns a multiplicative weight (never zero, so no hand is ever ruled out entirely by
// a heuristic — this is a lean, not a deduction).
function handLikelihood(hand, observations, boostMods, characterKey = null) {
  if (!hand || !hand.length) return 1;
  let w = 1;
  // Archetype prior: Reverse-Mulligan fighters (wildSwingDeckPurge: Leo, I-No)
  // actively retain Block (alwaysMiss) in hand during opening mulligan/reshuffle.
  const char = characterKey && CHARACTERS[characterKey];
  if (char && char.wildSwingDeckPurge && hand.some(c => c && c.alwaysMiss)) {
    w *= Math.exp(0.6);
  }
  if (!observations || !observations.length) return Math.max(0.05, w);
  // Recent actions say more about the current hand than older ones.
  const n = observations.length;
  for (let i = 0; i < n; i++) {
    const obs = observations[i];
    if (!obs || obs.dist == null) continue;
    const recency = 0.5 + 0.5 * ((i + 1) / n);
    const frac = hand.filter(c => isEffectivelyInRange(c, obs.dist, boostMods)).length / hand.length;
    if (obs.type === 'strike' || obs.type === 'move') {
      // They committed to this distance: hands that work there are likelier.
      w *= 1 + recency * (frac - 0.35);
    } else if (obs.type === 'boost') {
      const boostCard = obs.cardKey ? _cardByKeyMap.get(obs.cardKey) : null;
      const bsm = (boostCard && boostCard.boost && boostCard.boost.statMods) || {};
      const isPassiveOrTrap = !!(
        obs.boostKind === 'passive_battery_or_trap' ||
        obs.isGaugeBatteryOrTrap ||
        (boostCard && boostCard.boost && (
          boostCard.boost.addToGaugeAfter ||
          boostCard.boost.gaugeBattery ||
          boostCard.boost.expireToGaugeAtStartOfNextTurn ||
          boostCard.boost.expireToGaugeAfterTurns ||
          (bsm.grd || 0) >= 2 ||
          (bsm.arm || 0) >= 2 ||
          boostCard.boost.rangeImmuneRanges
        ))
      );
      if (obs.canceled === true || obs.boostKind === 'cancel_committed') {
        const targetDist = obs.postBoostDist != null ? obs.postBoostDist : obs.dist;
        const postFrac = hand.filter(c => isEffectivelyInRange(c, targetDist, boostMods)).length / hand.length;
        w *= 1 + recency * 0.75 * (postFrac - 0.30);
      } else if (isPassiveOrTrap) {
        const defFrac = hand.filter(c => c && (c.alwaysMiss || (c.grd || 0) >= 4 || (c.arm || 0) >= 2 || ((c.spd || 0) >= 5 && isEffectivelyInRange(c, obs.dist, boostMods)))).length / hand.length;
        w *= 1 + recency * 0.25 * (defFrac - 0.25);
      } else if (obs.boostKind === 'cancel_declined' || (obs.isCancelable && obs.canceled === false)) {
        w *= 1 + recency * 0.35 * (0.35 - frac);
      } else {
        // Default boost tell: mild evidence the hand was not ready to strike immediately.
        w *= 1 + recency * 0.5 * (0.35 - frac);
      }
    }
  }
  return Math.max(0.05, w);
}

// ---------------- Difficulty tiers ----------------
// `randomness` is the fraction of individual AI decisions (non-strike action, strike
// card selection, defense card selection, boost naming, and Grasp/Block/Hadoken
// strike-resolution choices) that get replaced with a uniform-random legal choice
// instead of the evaluated/heuristic one. Champion never does this (randomness: 0) —
// it's the fully "fixed" AI described in HANDOFF.md. Warrior and Student are Champion
// plus an extra 20%/40% chance per decision of just picking something at random.
const AI_DIFFICULTIES = {
  champion: { key: 'champion', label: 'Champion', randomness: 0 },
  warrior: { key: 'warrior', label: 'Warrior', randomness: 0.20 },
  student: { key: 'student', label: 'Student', randomness: 0.40 },
};

// Build the set of card "keys seen" for an opponent (things no longer possibly in hand OR deck as unknown)
// Deck composition is static per character (it never changes over a game) —
// `buildDeck()` deep-clones every card object and assigns a fresh uid on every
// call, which is correct for actually dealing a real deck but wasteful when this
// file only ever wants the STATIC set of card keys/definitions a character's deck
// contains (this Monte Carlo sampling runs `unseenPoolForOpponent`/`cardByKey` many
// times per turn). Cached here since it's pure, static data derived from
// NORMALS/CHARACTERS — never mutated, so memoizing is safe.
const _allCardDefsCache = allCardDefs();
const _cardByKeyMap = new Map(_allCardDefsCache.map(c => [c.key, c]));
const _deckKeysCache = new Map();
function deckKeysForCharacter(characterKey) {
  let keys = _deckKeysCache.get(characterKey);
  if (keys) return keys;
  keys = [];
  const char = CHARACTERS[characterKey];
  // Mirror engine.js's buildDeck(characterKey) exactly:
  // - Use character's own Normals pool (NORMALS or GG_NORMALS), 2 copies each.
  // - Skip Season 5 Astral Heat cards (they start out of play, not in deck).
  // - Honor per-card `copies` (0 for Happy Chaos's Deus Ex Machina, 3 for
  //   Goldlewis/Happy Chaos cards, 4 for Axl's Sickle Flash; default 2).
  const normalsPool = (char && char.normals) || NORMALS;
  for (const c of normalsPool) {
    const n = c.copies == null ? 2 : c.copies;
    for (let i = 0; i < n; i++) keys.push(c.key);
  }
  for (const c of (char ? char.specials : [])) {
    if (c.isAstral || c.isFatality || c.type === 'fatality') continue;
    const n = c.copies == null ? 2 : c.copies;
    for (let i = 0; i < n; i++) keys.push(c.key);
  }
  _deckKeysCache.set(characterKey, keys);
  return keys;
}

const _astralKeyCache = new Map();
function astralKeyForCharacter(characterKey) {
  if (!characterKey) return null;
  if (_astralKeyCache.has(characterKey)) return _astralKeyCache.get(characterKey);
  const char = CHARACTERS[characterKey];
  const astral = char && Array.isArray(char.specials) ? char.specials.find(c => c.isAstral) : null;
  const key = astral ? astral.key : null;
  _astralKeyCache.set(characterKey, key);
  return key;
}

function effectiveUltraGaugeCost(card, characterKey, exceeded, overdriveCardsOrKeys = null, handCount = null) {
  if (!card || (card.type !== 'ultra' && !card.isFatality && card.type !== 'fatality')) return 0;
  const char = characterKey && CHARACTERS[characterKey];
  if (char && char.gaugeCostsFree && char.gaugeCostsFree({ exceeded: !!exceeded })) return 0;
  if (card.freeIfEmptyHand && handCount != null) {
    const used = card.isEX ? 2 : 1;
    if (handCount - used <= 0) return 0;
  }
  let cost = card.gaugeCost || 0;
  if (char && typeof char.ultraCostAdjust === 'function') {
    const od = Array.isArray(overdriveCardsOrKeys)
      ? overdriveCardsOrKeys.map(x => (typeof x === 'string' ? (cardByKey(characterKey, x) || { key: x }) : x))
      : [];
    const adj = char.ultraCostAdjust({ exceeded: !!exceeded, overdrive: od }, card, cost);
    if (adj != null) cost = adj;
  }
  return Math.max(0, cost);
}

function unseenPoolForOpponent(oppPublic) {
  const fullDeckKeys = deckKeysForCharacter(oppPublic.characterKey);
  const counts = new Map();
  const addRemoved = (arr) => {
    if (!arr) return;
    for (let i = 0; i < arr.length; i++) {
      const k = arr[i];
      counts.set(k, (counts.get(k) || 0) + 1);
    }
  };
  addRemoved(oppPublic.discardKeys);
  addRemoved(oppPublic.gaugeKeys);
  addRemoved(oppPublic.boostKeys);
  addRemoved(oppPublic.overdriveKeys);
  addRemoved(oppPublic.sealedKeys);
  const astralKey = (oppPublic && oppPublic.astralState === 'in_hand')
    ? astralKeyForCharacter(oppPublic.characterKey)
    : null;
  if (counts.size === 0) {
    const out = fullDeckKeys.slice();
    if (astralKey) out.push(astralKey);
    return out;
  }
  const pool = [];
  for (let i = 0; i < fullDeckKeys.length; i++) {
    const k = fullDeckKeys[i];
    const rem = counts.get(k) || 0;
    if (rem > 0) counts.set(k, rem - 1);
    else pool.push(k);
  }
  if (astralKey && !(counts.get(astralKey) > 0)) {
    pool.push(astralKey);
  }
  return pool; // this represents "hand + deck" combined unknown composition
}

function cardByKey(characterKey, key) {
  // Card definitions are globally unique by key regardless of which character's
  // deck they conceptually belong to (Normals are shared, Specials are
  // character-exclusive) — `characterKey` is kept in the signature for clarity at
  // call sites but isn't actually needed to disambiguate the lookup.
  return _cardByKeyMap.get(key);
}

const _strategicProfileCache = new Map();
function characterStrategicProfile(characterKey) {
  if (!characterKey) {
    return {
      isZonerOrTeleporter: false,
      preferredDist: 2,
      boostQuality: 1.0,
      economyQualityFactor: 1.0,
      isArmoredBrawler: false,
      isFragileSpeedster: false,
      hasCounterThreat: false,
    };
  }
  const hit = _strategicProfileCache.get(characterKey);
  if (hit) return hit;
  const char = CHARACTERS[characterKey] || {};
  const specials = [...(char.specials || []), ...(char.ultras || [])].filter(c => !c.isAstral && !c.isFatality && c.type !== 'fatality');
  let farCount = 0, closeOnlyCount = 0, retreatEscapeBoosts = 0, economyBoosts = 0;
  let boostSum = 0, boostCount = 0, powSum = 0, atkCount = 0, spdSum = 0;
  let armorCount = 0, armSum = 0, lowGrdCount = 0, counterThreat = false;
  for (const c of specials) {
    const r = c.range;
    if (!c.alwaysMiss && r) {
      atkCount++;
      powSum += c.pow || 0;
      spdSum += c.spd || 0;
      if (r[1] >= 4) farCount++;
      if (r[1] <= 2) closeOnlyCount++;
      const cardArm = (c.arm || 0);
      const boostArm = (c.boost && c.boost.statMods && c.boost.statMods.arm) || 0;
      armSum += cardArm + boostArm;
      if (cardArm >= 1 || (c.hooks && c.hooks.stunImmune) || boostArm >= 2) {
        armorCount++;
      }
      if ((c.grd || 0) <= 2) lowGrdCount++;
    }
    if ((c.hooks && c.hooks.hitImmuneToFasterAttacks) || /Before:\s*If you were hit/i.test(c.text || '')) {
      counterThreat = true;
    }
    if (c.boost) {
      boostCount++;
      const sm = c.boost.statMods || {};
      const baseB = (sm.pow || 0) * 1.2 + (sm.spd || 0) * 0.8 + (sm.arm || 0) * 1.0 + (sm.grd || 0) * 0.8
        + (c.boost.ignoreArmor ? 1.8 : 0) + (c.boost.ignoreGuard ? 1.6 : 0) + (c.boost.stunImmune ? 1.6 : 0)
        + (c.boost.cancelable ? 0.55 : 0) + (c.boost.nowDraw ? c.boost.nowDraw * 0.5 : 0);
      boostSum += baseB;
      const bt = c.boostText || '';
      if (/\b(?:Retreat\s+[2-9]|Move to any space|Move to an edge|Push\s+[2-9])/i.test(bt)) {
        retreatEscapeBoosts++;
      }
      if (c.boost.nowDraw || c.boost.toGaugeInstead || c.boost.gaugeBattery || c.boost.expireToGaugeAfterTurns || c.boost.expireToGaugeAtStartOfNextTurn) {
        economyBoosts++;
      }
      if (c.boost.forcesOpponentWildSwingOnInitiate || (c.boost.choice && c.boost.choice.kind === 'normal_name')) {
        counterThreat = true;
      }
    }
  }
  const stoText = char.setTimeOption
    ? (typeof char.setTimeOption.text === 'function'
      ? `${char.setTimeOption.text({ exceeded: false }) || ''} ${char.setTimeOption.text({ exceeded: true }) || ''}`
      : (char.setTimeOption.text || ''))
    : '';
  if (char.setTimeOption && /GRD\/ARM|ARM/i.test(stoText)) counterThreat = true;
  const hasNormalsRangeBonus = !!(
    (char.normalsRangeBonus && ((char.normalsRangeBonus({ exceeded: false }) || 0) > 0 || (char.normalsRangeBonus({ exceeded: true }) || 0) > 0))
  );
  const farFrac = atkCount ? farCount / atkCount : 0;
  const closeFrac = atkCount ? closeOnlyCount / atkCount : 0;
  const avgPow = atkCount ? powSum / atkCount : 4.2;
  const avgSpd = atkCount ? spdSum / atkCount : 4.0;
  const boostQuality = boostCount ? boostSum / boostCount : 1.0;
  const isZonerOrTeleporter = !char.specialsRangeFromEddie && (
    hasNormalsRangeBonus ||
    (farFrac >= 0.28 && closeFrac <= 0.45) ||
    (farCount >= 2 && retreatEscapeBoosts >= 2) ||
    retreatEscapeBoosts >= 3
  );
  const preferredDist = isZonerOrTeleporter ? 4 : (closeFrac >= 0.45 ? 1 : (farFrac >= 0.25 ? 3 : 2));
  const economyQualityFactor = (economyBoosts >= 3 && avgPow < 4.4) ? 0.80 : (economyBoosts >= 2 && avgPow < 4.6 ? 0.90 : 1.0);
  const profile = {
    isZonerOrTeleporter,
    preferredDist,
    boostQuality,
    economyQualityFactor,
    isArmoredBrawler: (armorCount >= 3 && closeFrac >= 0.45) || (armSum >= 4 && closeFrac >= 0.45) || (!!char.selfMoveCap && avgPow >= 4.5),
    isFragileSpeedster: avgSpd >= 4.6 && lowGrdCount >= 4,
    hasCounterThreat: counterThreat,
  };
  _strategicProfileCache.set(characterKey, profile);
  return profile;
}

function _combExact(n, k) {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  k = Math.min(k, n - k);
  let res = 1;
  for (let i = 1; i <= k; i++) res = (res * (n - k + i)) / i;
  return res;
}

// Exact hypergeometric marginal availability probabilities for every card in opponent's
// unseen pool, accounting for revealedHand, knownHandKeys, astralState, and excludedHandKeys.
// Returns Map<cardKey, { avail: P(count >= 1), pairAvail: P(count >= 2), knownCount, unseenAllowed }>.
function computeExactOpponentMarginals(oppPublic) {
  const out = new Map();
  if (!oppPublic || !oppPublic.handCount || oppPublic.handCount <= 0) return out;
  const rev = oppPublic.revealedHand;
  const odLen = (oppPublic.overdriveKeys || []).length;
  const sealedLen = (oppPublic.sealedKeys || []).length;
  if (rev && rev.handCount === oppPublic.handCount && rev.deckCount === oppPublic.deckCount &&
      rev.discardCount === (oppPublic.discardKeys || []).length && rev.gaugeCount === (oppPublic.gaugeKeys || []).length &&
      rev.boostsCount === (oppPublic.boostKeys || []).length &&
      (rev.overdriveCount == null || rev.overdriveCount === odLen) &&
      (rev.sealedCount == null || rev.sealedCount === sealedLen) &&
      Array.isArray(rev.keys)) {
    const revFreq = new Map();
    for (const k of rev.keys) revFreq.set(k, (revFreq.get(k) || 0) + 1);
    for (const [k, cnt] of revFreq) {
      out.set(k, { avail: 1.0, pairAvail: cnt >= 2 ? 1.0 : 0.0, knownCount: cnt, unseenAllowed: 0 });
    }
    return out;
  }

  const pool = unseenPoolForOpponent(oppPublic).slice();
  const kTotal = Math.min(oppPublic.handCount, pool.length);
  if (kTotal <= 0) return out;

  const knownBase = Array.isArray(oppPublic.knownHandKeys) ? oppPublic.knownHandKeys : [];
  const astralKey = (oppPublic && oppPublic.astralState === 'in_hand')
    ? astralKeyForCharacter(oppPublic.characterKey)
    : null;
  const known = (astralKey && !knownBase.includes(astralKey))
    ? [...knownBase, astralKey]
    : knownBase;

  const knownFreq = new Map();
  let knownApplied = 0;
  for (let i = 0; i < known.length && knownApplied < kTotal; i++) {
    const key = known[i];
    const pIdx = pool.indexOf(key);
    if (pIdx !== -1) {
      pool.splice(pIdx, 1);
      knownFreq.set(key, (knownFreq.get(key) || 0) + 1);
      knownApplied++;
    }
  }

  const hRem = Math.max(0, kTotal - knownApplied);
  const excludedSet = new Set(Array.isArray(oppPublic.excludedHandKeys) ? oppPublic.excludedHandKeys : []);
  const allowedCounts = new Map();
  let N = 0;
  for (let i = 0; i < pool.length; i++) {
    const k = pool[i];
    if (excludedSet.has(k)) continue;
    allowedCounts.set(k, (allowedCounts.get(k) || 0) + 1);
    N++;
  }
  const hAllowed = Math.min(hRem, N);
  const denom = hAllowed > 0 && N > 0 ? _combExact(N, hAllowed) : 1;

  const allKeys = new Set([...knownFreq.keys(), ...allowedCounts.keys()]);
  for (const key of allKeys) {
    const kc = knownFreq.get(key) || 0;
    const uc = allowedCounts.get(key) || 0;
    let avail = 0;
    if (kc >= 1) {
      avail = 1.0;
    } else if (hAllowed > 0 && uc > 0 && denom > 0) {
      const p0 = _combExact(N - uc, hAllowed) / denom;
      avail = Math.max(0, Math.min(1, 1 - p0));
    }

    let pairAvail = 0;
    if (kc >= 2) {
      pairAvail = 1.0;
    } else if (kc === 1) {
      if (hAllowed > 0 && uc > 0 && denom > 0) {
        const p0 = _combExact(N - uc, hAllowed) / denom;
        pairAvail = Math.max(0, Math.min(1, 1 - p0));
      }
    } else if (hAllowed >= 2 && uc >= 2 && denom > 0) {
      const p0 = _combExact(N - uc, hAllowed) / denom;
      const p1 = (uc * _combExact(N - uc, hAllowed - 1)) / denom;
      pairAvail = Math.max(0, Math.min(1, 1 - p0 - p1));
    }

    out.set(key, { avail, pairAvail, knownCount: kc, unseenAllowed: uc });
  }
  return out;
}

// Exact hypergeometric probability that an opponent holding `handCount` cards drawn
// from `unseenPoolForOpponent(oppPublic)` holds >= 2 copies of an attack reaching `dist`.
function exactUnseenExProbability(oppPublic, dist, oppBoostMods = null) {
  if (!oppPublic || !oppPublic.handCount || oppPublic.handCount < 2) return 0;
  const oppMods = oppBoostMods || boostModsFromKeys(oppPublic.boostKeys);
  const oppGauge = (oppPublic.gaugeKeys || []).length;
  const marginals = computeExactOpponentMarginals(oppPublic);
  if (!marginals.size) return 0;

  let probNoEx = 1.0;
  for (const [k, m] of marginals) {
    if (m.pairAvail <= 0) continue;
    const card = cardByKey(oppPublic.characterKey, k);
    if (!card || card.alwaysMiss) continue;
    if ((card.gaugeCost || 0) > oppGauge) continue;
    if (!isCardValidForStrike(oppPublic.characterKey, oppPublic.exceeded, card)) continue;
    if (!isEffectivelyInRange(card, dist, oppMods, oppPublic.characterKey, !!oppPublic.exceeded)) continue;
    if (m.pairAvail >= 1.0 - 1e-9) return 1.0;
    // Focus on attacks that actually gain meaningful above-curve threat when EX-ed
    if ((card.pow || 0) < 3 && (card.spd || 0) < 5) continue;
    probNoEx *= (1 - m.pairAvail);
  }
  return Math.max(0, Math.min(1, 1 - probNoEx));
}


function sampleOpponentHand(oppPublic, rng, precomputedPool = null) {
  const rev = oppPublic.revealedHand;
  const odLen = (oppPublic.overdriveKeys || []).length;
  const sealedLen = (oppPublic.sealedKeys || []).length;
  if (rev && rev.handCount === oppPublic.handCount && rev.deckCount === oppPublic.deckCount &&
      rev.discardCount === oppPublic.discardKeys.length && rev.gaugeCount === oppPublic.gaugeKeys.length &&
      rev.boostsCount === oppPublic.boostKeys.length &&
      (rev.overdriveCount == null || rev.overdriveCount === odLen) &&
      (rev.sealedCount == null || rev.sealedCount === sealedLen)) {
    return rev.keys.map(k => cardByKey(oppPublic.characterKey, k));
  }
  const pool = precomputedPool ? precomputedPool.slice() : unseenPoolForOpponent(oppPublic);
  const k = Math.min(oppPublic.handCount, pool.length);
  const out = [];
  const knownBase = Array.isArray(oppPublic.knownHandKeys) ? oppPublic.knownHandKeys : [];
  const astralKey = (oppPublic && oppPublic.astralState === 'in_hand')
    ? astralKeyForCharacter(oppPublic.characterKey)
    : null;
  const known = (astralKey && !knownBase.includes(astralKey))
    ? [...knownBase, astralKey]
    : knownBase;
  for (let i = 0; i < known.length && out.length < k; i++) {
    const key = known[i];
    const pIdx = pool.indexOf(key);
    if (pIdx !== -1) {
      pool.splice(pIdx, 1);
      const cardDef = cardByKey(oppPublic.characterKey, key);
      if (cardDef) out.push(cardDef);
    }
  }
  const excludedArr = Array.isArray(oppPublic.excludedHandKeys) ? oppPublic.excludedHandKeys : [];
  let candidatePool = pool;
  let fallbackPool = null;
  if (excludedArr.length > 0) {
    const excludedSet = new Set(excludedArr);
    candidatePool = [];
    fallbackPool = [];
    for (let i = 0; i < pool.length; i++) {
      if (excludedSet.has(pool[i])) fallbackPool.push(pool[i]);
      else candidatePool.push(pool[i]);
    }
  }
  const remNeed = Math.min(k - out.length, pool.length);
  const drawFrom = (arr, count) => {
    for (let i = 0; i < count && i < arr.length; i++) {
      const j = i + Math.floor(rng() * (arr.length - i));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
      out.push(cardByKey(oppPublic.characterKey, arr[i]));
    }
  };
  const takeAllowed = Math.min(remNeed, candidatePool.length);
  drawFrom(candidatePool, takeAllowed);
  if (out.length < k && fallbackPool && fallbackPool.length > 0) {
    drawFrom(fallbackPool, k - out.length);
  }
  return out;
}

// Sum the continuous-boost stat bonuses represented by a list of boost card keys
// (this is legitimate to compute for the OPPONENT too — boostsInPlay is public info,
// and each key's boost text is static card data, not hidden information).
function boostModsFromKeys(keys) {
  const mods = {
    pow: 0, spd: 0, arm: 0, grd: 0, ignoreArmor: false, ignoreGuard: false, rangeImmuneRanges: [], stunImmune: false,
    initiatorStatMods: { pow: 0, spd: 0, arm: 0, grd: 0 },
    defenderStatMods: { pow: 0, spd: 0, arm: 0, grd: 0 },
    rangeMaxBonus: 0,
    grantsNormalsBeforeAdvance: 0, grantsBeforeAdvance: 0, grantsBeforeRetreat: 0,
    grantsBeforeCloseWithBonus: 0, opponentPowMod: 0,
    powPerGaugeCardMax: 0, doublePositivePowBonuses: false, spdBonusIfBonusPowAtLeast: null,
    conditionalAttackBuffs: [], afterLoseAllArmor: false, hasOnHitAdvantage: false,
    // Does this player have at least one Continuous Boost currently in play?
    // boostsInPlay only ever holds continuous boosts (non-continuous ones resolve
    // and discard immediately), so a non-empty key list is exactly this condition —
    // feeds C. Viper's `noHitWithoutContinuousBoost`/`powBonusIfOwnContinuousBoost`
    // (Burst Time / Emergency Combination) in evalMatchup below.
    hasOwnContinuousBoost: !!(keys && keys.length > 0),
    boostCount: (keys && keys.length) || 0,
  };
  for (const key of (keys || [])) {
    const c = _cardByKeyMap.get(key);
    if (!c || !c.boost) continue;
    const sm = c.boost.statMods || {};
    mods.pow += sm.pow || 0; mods.spd += sm.spd || 0; mods.arm += sm.arm || 0; mods.grd += sm.grd || 0;
    const ism = c.boost.initiatorStatMods || null;
    if (ism) {
      mods.initiatorStatMods.pow += ism.pow || 0; mods.initiatorStatMods.spd += ism.spd || 0;
      mods.initiatorStatMods.arm += ism.arm || 0; mods.initiatorStatMods.grd += ism.grd || 0;
    }
    const dsm = c.boost.defenderStatMods || null;
    if (dsm) {
      mods.defenderStatMods.pow += dsm.pow || 0; mods.defenderStatMods.spd += dsm.spd || 0;
      mods.defenderStatMods.arm += dsm.arm || 0; mods.defenderStatMods.grd += dsm.grd || 0;
    }
    if (c.boost.ignoreArmor) mods.ignoreArmor = true;
    if (c.boost.ignoreGuard) mods.ignoreGuard = true;
    if (c.boost.rangeMaxBonus) mods.rangeMaxBonus += c.boost.rangeMaxBonus;
    if (c.boost.powPerGaugeCardMax) mods.powPerGaugeCardMax = Math.max(mods.powPerGaugeCardMax, c.boost.powPerGaugeCardMax);
    if (c.boost.doublePositivePowBonuses) mods.doublePositivePowBonuses = true;
    if (c.boost.spdBonusIfBonusPowAtLeast) mods.spdBonusIfBonusPowAtLeast = c.boost.spdBonusIfBonusPowAtLeast;
    if (c.boost.conditionalAttackBuff) mods.conditionalAttackBuffs.push(c.boost.conditionalAttackBuff);
    if (c.boost.afterLoseAllArmor) mods.afterLoseAllArmor = true;
    if (c.boost.continuous && /Hit:[^\n.]*\bAdvantage\b/i.test(c.boostText || '')) mods.hasOnHitAdvantage = true;
    // Cammy's CQC boost ("Attacks at range 1 don't hit you") — a continuous boost
    // can grant the same range-immunity a base card can print; public info (the
    // boost key is visible), so legitimate to use the same way ignoreArmor is.
    if (c.boost.rangeImmuneRanges) mods.rangeImmuneRanges = mods.rangeImmuneRanges.concat(c.boost.rangeImmuneRanges);
    // Zangief's Ultimate Atomic Buster boost ("Stun Immunity").
    if (c.boost.stunImmune) mods.stunImmune = true;
    // Cammy's Dive Kick boost: "Your Normals have 'Before: Advance 3.'"
    if (c.boost.grantsNormalsBeforeAdvance) mods.grantsNormalsBeforeAdvance = Math.max(mods.grantsNormalsBeforeAdvance, c.boost.grantsNormalsBeforeAdvance);
    // Noel's Zero Gun: Fenrir / Bang's Fatal Eruption boost: "[+] Before: Advance 2"
    if (c.boost.grantsBeforeAdvance) mods.grantsBeforeAdvance = Math.max(mods.grantsBeforeAdvance, c.boost.grantsBeforeAdvance);
    // Platinum's Happy Magicka boost: "[+] Before: Retreat 2"
    if (c.boost.grantsBeforeRetreat) mods.grantsBeforeRetreat = Math.max(mods.grantsBeforeRetreat, c.boost.grantsBeforeRetreat);
    // Sol Badguy's Tyrant Rave boost: "[+] Before: Close 1; if you Closed fewer than 1 space, +2POW"
    if (c.boost.grantsBeforeCloseWithBonus) mods.grantsBeforeCloseWithBonus = Math.max(mods.grantsBeforeCloseWithBonus, c.boost.grantsBeforeCloseWithBonus.amount || 0);
    // C. Viper's Burning Dance boost: "[+] Opponent has +3 POW" — mirrors
    // engine.js's liveStats `oppPowDebuff` aggregation (see its comment there for
    // why this is the one cross-player continuous-boost field in the codebase).
    if (c.boost.opponentPowMod) mods.opponentPowMod += c.boost.opponentPowMod;
  }
  return mods;
}

// How far a card's own "Before: Advance N" self-movement can carry its owner, used
// to approximate Cammy's Innate ("If you move past the opponent during a Strike,
// your attack's range includes them"). Delegates to parseBeforeMoverAmount for a
// single source of truth.
function moverAdvanceAmount(card) {
  if (!card || !card.text) return 0;
  // Only care about Advance (not Close) for crossing logic, so filter to that subset.
  if (!card.text.includes('Before: Advance')) return 0;
  return parseBeforeMoverAmount(card.text);
}

// Cammy-only: does setting this card at this position/distance let her move past the
// opponent (a genuine side-swap), triggering her Innate's guaranteed range
// inclusion? Uses exact 1D path simulation (walls block cross-ups) when positions
// are supplied, falling back to `amt > dist` otherwise.
function cammyCrossesOpponent(card, dist, myPos = null, oppPos = null) {
  if (!card || card.owner !== 'cammy') return false;
  const amt = moverAdvanceAmount(card);
  if (amt <= 0) return false;
  if (myPos != null && oppPos != null && typeof Engine !== 'undefined' && Engine.simulateMovementPath) {
    return Engine.simulateMovementPath(myPos, oppPos, amt, 'advance').didCrossUp;
  }
  return amt > dist;
}

// ---------------- Critical payment modeling (shared by evalMatchup AND the
// actual pay/don't-pay decision in chooseCriticalPayment, so the strike
// evaluator and the real decision never disagree about the same card) ----------------
// A Critical is "real" (worth paying 1 Gauge for almost always) if the card has its
// own printed `critical` clause, OR — this is the part a naive `!!card.critical`
// check misses — if the SETTING character has a passive that grants Critical text
// onto whatever card they set (Zangief's Innate/Exceeded: "If the opponent is at
// range 1 when you set your attack, it gains Critical: +Power, +Speed", range-1
// gated; Akuma's Innate/Exceeded: "Your attacks have Critical: Both players have
// +2/+3 POW", unconditional on range — every attack he sets carries it), which
// can be live even on a card with no `critical` field of its own (Zangief's
// Ultimate Atomic Buster/Spinning Piledriver/Siberian Blizzard; all 4 of Akuma's
// no-`critical`-field cards — goshoryuken, tatsumaki_zankukyaku,
// demon_armageddon, wrath_of_the_raging_demon).
// Missing this case would make chooseCriticalPayment treat a genuinely valuable
// Critical as a pure bluff for those cards specifically.
function hasRealCriticalValue(card, ownerCharacterKey, dist, fromWildSwing) {
  if (card && card.critical) return true;
  const char = CHARACTERS[ownerCharacterKey];
  if (char && char.extraCriticalStatsIfOpponentAtRange1 && dist === 1) return true;
  if (char && char.wildSwingCriticalStatMods && fromWildSwing) return true;
  return !!(char && char.grantsMutualCriticalPow);
}

// Same 0.85 / 0.08 constants chooseCriticalPayment already used — named here so
// evalMatchup's expected-value blending and the actual pay decision can't drift
// apart if one gets tuned later without the other.
const CRITICAL_PAY_PROB_REAL = 0.85;
const CRITICAL_PAY_PROB_BLUFF = 0.08;
// Akuma-specific nudge: his mutual Critical grant is unique among every source
// of "real Critical value" in this file (Zangief's range-1 grant, every card's
// own printed `critical` text) in that it ALSO buffs the OPPONENT's live POW by
// the same amount, not just the payer's — the flat 85% "always pay a real
// Critical" heuristic has no notion of that. Paying is still usually correct
// (his own +2/+3 POW is real value, and any card that ALSO has its own printed
// Critical text — gohadoken/hyakkishu/zugaihasatsu — already justifies paying
// on that text alone), so this is a modest discount, not a reversal: only
// applied when the mutual grant is the SOLE source of real value on the card
// (his 4 cards with no `critical` field of their own — goshoryuken,
// tatsumaki_zankukyaku, demon_armageddon, wrath_of_the_raging_demon). This is
// deliberately not a full game-theoretic model of "does paying help me more
// than it helps them this exchange" (would need live hit/speed-order
// information chooseCriticalPayment doesn't have at this call site) — see
// HANDOFF.md's pre-existing "evalMatchup doesn't model Criticals" gap for why
// a deeper fix is out of scope here.
const CRITICAL_PAY_PROB_AKUMA_MUTUAL_ONLY = 0.70;
function criticalPayProbability(card, ownerCharacterKey, dist, fromWildSwing, gaugeCount) {
  // Only Street Fighter characters (Season 3) can pay 1 Gauge for Critical —
  // matches engine.canPayCritical() so non-SF fighters never accrue phantom bluff
  // costs in evalMatchupDetail.
  const char = CHARACTERS[ownerCharacterKey];
  if (!char || !char.isStreetFighter) return 0;
  // A Critical costs 1 Gauge. Someone with none cannot pay one, and the evaluator used
  // to model every opponent as if they always could — which quietly inflated the
  // apparent strength of every card in a Gauge-starved opponent's sampled hand. Passing
  // a known Gauge count (own side always, opponent side from the fully-public
  // publicInfoOf().gauge) collapses that to zero; omitting it keeps the old behaviour.
  if (gaugeCount != null && gaugeCount <= 0) return 0;
  if (!hasRealCriticalValue(card, ownerCharacterKey, dist, fromWildSwing)) return CRITICAL_PAY_PROB_BLUFF;
  if ((!card || !card.critical) && char.grantsMutualCriticalPow) {
    return CRITICAL_PAY_PROB_AKUMA_MUTUAL_ONLY;
  }
  return CRITICAL_PAY_PROB_REAL;
}

// ---------------- Resource pricing ----------------
// Gauge is the only real currency in this game: it pays for Ultras, for Criticals, and
// for Exceed — and Exceed is half of every character's kit. Before this constant
// existed, NOTHING in this file ever subtracted the cost of spending it: `gaugeCost`
// was read once, as an affordability filter in buildStrikeCandidates, and a 4-Gauge
// Ultra scored exactly the same as a free Normal that dealt the same damage. Measured
// consequence over 100 AI-vs-AI games: 1.73 Gauge held on average, and Exceed taken at
// only 84 of the 528 decisions where it was legal (0.84 Exceeds per GAME across both
// sides). This is the exchange rate between one Gauge card and one point of net damage,
// in the same units evalMatchup returns.
const GAUGE_POINT_VALUE = 0.45;
// Extra penalty per Gauge when spending would drop the player below their Exceed
// threshold — the difference between "this Gauge is a resource" and "this Gauge is the
// game plan". Applied by chooseStrikeSelection, which knows the live count.
const GAUGE_SCARCITY_MULTIPLIER = 1.8;
// An EX Strike pairs two copies of a card for +1/+1/+1/+1 and DISCARDS the second one.
// buildStrikeCandidates used to hand the synthetic card to the evaluator with no cost
// attached at all, so EX was pure upside and got used ~2x per game per side. This is
// the baseline value of the copy that goes away; chooseStrikeSelection scales it up as
// the hand gets thin, because the last spare card costs far more than the fifth.
const EX_DISCARD_COST = 0.55;

// Everything a PAID Critical could add to this card: its own printed `critical`
// clause's stat mods / ignoreArmor / ignoreGuard / rangeImmuneRanges / stunImmune,
// plus the character-passive grant described above (which can stack onto a card
// that also has its own `critical` text — Zangief's Innate never replaces a card's
// own Critical, only adds to it). Mirrors engine.js's `liveStats`/
// `computeRangeImmunity` critical-paid branches, kept in sync deliberately (see
// their comments) — this is the static, no-live-Gauge-count version used for
// evaluation instead of actual resolution.
// NOT modeled: `critical.before`/`.hit`/`.after` side-effect hooks (e.g. Double
// Lariat's "Critical, After: Move 2", Atomic Suplex's "Critical, After: Close 3")
// — those are positional, not stat/damage effects, same class of gap the base
// hasMover() approximation below already accepts for ordinary Before-movement.
function criticalGrant(card, ownerCharacterKey, dist, exceeded) {
  const grant = { pow: 0, spd: 0, arm: 0, grd: 0, ignoreArmor: false, ignoreGuard: false, rangeImmuneRanges: [], stunImmune: false, beforeMove: null };
  if (card && card.critical) {
    const sm = card.critical.statMods || {};
    grant.pow += sm.pow || 0; grant.spd += sm.spd || 0; grant.arm += sm.arm || 0; grant.grd += sm.grd || 0;
    if (card.critical.ignoreArmor) grant.ignoreArmor = true;
    if (card.critical.ignoreGuard) grant.ignoreGuard = true;
    if (card.critical.rangeImmuneRanges) grant.rangeImmuneRanges = grant.rangeImmuneRanges.concat(card.critical.rangeImmuneRanges);
    if (card.critical.stunImmune) grant.stunImmune = true;
    const critTxt = card.criticalText || card.text || '';
    const bm = critTxt.match(/Critical,\s*Before:\s*(?:You may\s+)?(Advance|Close|Retreat)\s+(?:up to\s+)?(\d+)/i);
    if (bm) {
      grant.beforeMove = { kind: bm[1].toLowerCase(), amount: parseInt(bm[2], 10) };
    }
  }
  const char = CHARACTERS[ownerCharacterKey];
  if (char && char.extraCriticalStatsIfOpponentAtRange1 && dist === 1) {
    const bonus = char.extraCriticalStatsIfOpponentAtRange1({ exceeded: !!exceeded }) || {};
    grant.pow += bonus.pow || 0; grant.spd += bonus.spd || 0;
  }
  // Akuma's Innate/Exceeded mutual Critical grant: credits at least the
  // OWNER's own +2/+3 POW here (same "my own card gets stronger" shape every
  // other branch in this function already models). The opponent-side half of
  // the grant is a genuinely different, cross-player effect that this
  // single-card evaluation helper isn't shaped to express — same pre-existing,
  // documented limitation as "evalMatchup() doesn't model Criticals" fully
  // (see HANDOFF.md §6); not modeling it here doesn't make the AI overvalue
  // anything, only undervalue the opponent's matching gain, which is the
  // safe direction to be wrong in for a card-selection heuristic.
  if (char && char.grantsMutualCriticalPow) {
    const bonus = char.grantsMutualCriticalPow({ exceeded: !!exceeded }) || {};
    grant.pow += bonus.pow || 0;
  }
  return grant;
}

// Quick static evaluation of "how good is cardA (mine) vs cardB (theirs)" from my perspective,
// used inside Monte Carlo sampling. Doesn't run the full engine (too slow at scale) — approximates
// the same priority/range/damage math the engine uses. myBoostMods/oppBoostMods are the sum of
// each side's currently-active continuous boosts (see boostModsFromKeys) — critical so the AI
// correctly rates a strike into (or out of) an opponent who's sitting on a live power/speed boost.
// myExceeded/oppExceeded (both public/self-known — Exceeded status is visible on the life panel)
// feed Cammy's Exceeded bonus and Zangief's Exceeded Critical grant; default false is safe for any
// call site that hasn't been updated to pass them. myCharacterKey/oppCharacterKey identify who's
// actually WIELDING each card — not always the same as card.owner, since Normals are shared across
// characters and a character passive (Zangief's Innate) can apply to a Normal he sets too — default
// null is safe (just skips character-passive Critical grants, never over-values).
// Critical payment itself is never modeled as a hard yes/no here (evalMatchup has no live Gauge
// count to check against, same limitation `chooseCriticalPayment` has) — instead every Critical
// effect is blended in as an expected value, weighted by `criticalPayProbability` (the same ~85%
// real / ~8% bluff acceptance rates the actual AI decision uses), so a card with a strong printed
// Critical is correctly rated as stronger than its base stats alone even before anyone's actually
// decided to pay for it.
// evalMatchup returns just the scalar (every existing call site wants exactly that).
// evalMatchupDetail below returns the full record it is derived from.
//
// The scalar is a NET number: my damage minus their damage, plus a flat tempo bonus for
// connecting, plus a few riders. That is fine for ranking cards against each other, and
// it is badly wrong as a substitute for the underlying damage figures — the three-turn
// planner used to derive BOTH players' life totals from this one number
// (`oppLife -= max(0, ev)`, `myLife -= max(0, -ev)`), which books a 6-for-5 trade as
// "opponent loses 1, I lose 0" and makes every mutual exchange look like a clean win.
// Races — the decisive phase of expert play — were invisible. Callers that care about
// life must use evalMatchupDetail and read myDmg/oppDmg separately.
function evalMatchup(opts) {
  return evalMatchupDetail(opts).value;
}

// `eddiePositions` (optional, `{ mine, theirs }` board spaces or null) exists for the
// one character whose attacks are not measured from where he is standing: Zato-1's
// Specials/Ultras measure from Eddie (see engine.attackSourcePos). Omitting it — which
// every caller that isn't evaluating a live board does — reproduces the old behaviour
// exactly, since it only ever changes the two reachability checks below.
// Declarative simulator for character setTimeOption effects (Season 5 + GGST:
// Jin, Noel, Iron Tager, Nu-13, Anji, May, Ramlethal). Executes the character's
// setTimeOption.apply against a lightweight dummy state so ai.js never branches
// on characterKey names.
function simulateSetTimeOptionEffects(characterKey, exceeded, card, isInitiator, choiceKey = null) {
  const char = characterKey && CHARACTERS[characterKey];
  const opt = (card && card.setTimeOption) || (char && char.setTimeOption);
  if (!opt) return null;
  if (opt.initiatorOnly && !isInitiator) return null;
  const cost = opt.cost || {};
  const dummyPlayer = { characterKey, exceeded: !!exceeded, life: 30, strikeState: {} };
  const dummyOpponent = {};
  let pullBefore = 0;
  let drawAfter = 0;
  const dummyEngine = {
    range() { return 3; },
    pullTowardWithoutPassing(_opp, _p, amt) { pullBefore += amt || 0; },
    draw(_p, n) { drawAfter += n || 0; },
    logMsg() {},
  };
  if (typeof opt.available === 'function') {
    try {
      if (!opt.available(dummyEngine, dummyPlayer, card)) return null;
    } catch (_e) {
      return null;
    }
  }
  const choices = typeof opt.choices === 'function'
    ? (opt.choices(dummyEngine, dummyPlayer, card) || [])
    : (Array.isArray(opt.choices) ? opt.choices : null);
  try {
    if (typeof opt.apply === 'function') {
      opt.apply(dummyEngine, dummyPlayer, dummyOpponent, card, choiceKey);
    }
    if (typeof dummyPlayer.strikeState.setOptionAfter === 'function') {
      dummyPlayer.strikeState.setOptionAfter(dummyEngine, dummyPlayer);
    }
  } catch (_e) {
    return null;
  }
  const statMods = dummyPlayer.strikeState.setOptionStatMods || {};
  const rangeBonus = dummyPlayer.strikeState.setOptionRangeBonus || 0;
  const rangeMinBonus = dummyPlayer.strikeState.setOptionRangeMinBonus || 0;
  const stunImmune = !!dummyPlayer.strikeState.setOptionStunImmune;
  return {
    cost,
    text: typeof opt.text === 'function' ? opt.text(dummyPlayer) : (opt.text || ''),
    pow: statMods.pow || 0,
    spd: statMods.spd || 0,
    arm: statMods.arm || 0,
    grd: statMods.grd || 0,
    rangeBonus,
    rangeMinBonus,
    stunImmune,
    choices,
    pullBefore,
    drawAfter,
  };
}

const _charStrikeHooksCache = new Map();
function simulateCharacterStrikeHooks(characterKey, card, exceeded, isInitiator, eddieInPlay = false) {
  const empty = { beforeAdvance: 0, hitLifeGain: 0, hitOppDiscards: 0, hitDraws: 0, hitGrantsAdvantage: false, afterDraws: 0 };
  const char = characterKey && CHARACTERS[characterKey];
  if (!char || !card) return empty;
  if (!char.attackBeforeHook && !char.attackHitHook && !char.attackAfterHook) return empty;
  const cardType = card.type || 'normal';
  const cacheKey = `${characterKey}|${cardType}|${exceeded ? 1 : 0}|${isInitiator ? 1 : 0}|${eddieInPlay ? 1 : 0}`;
  const cached = _charStrikeHooksCache.get(cacheKey);
  if (cached) return cached;

  let beforeAdvance = 0;
  let hitLifeGain = 0;
  let hitOppDiscards = 0;
  let hitDraws = 0;
  let hitGrantsAdvantage = false;
  let afterDraws = 0;
  let phase = 'before';

  const dummyAttacker = { id: 'att', characterKey, exceeded: !!exceeded, eddiePos: eddieInPlay ? 1 : null, hand: [] };
  const dummyDefender = { id: 'def' };
  const dummyEngine = {
    eddieInPlay: (p) => !!(p && p.eddiePos != null),
    advanceSelf: (p, _o, amt) => { if (p === dummyAttacker && phase === 'before') beforeAdvance += amt || 0; },
    gainLife: (p, amt) => { if (p === dummyAttacker) hitLifeGain += amt || 0; },
    randomDiscardFromHand: (p, amt) => { if (p === dummyDefender) hitOppDiscards += amt || 1; },
    draw: (p, amt) => {
      if (p === dummyAttacker) {
        if (phase === 'hit') hitDraws += amt || 1;
        else if (phase === 'after') afterDraws += amt || 1;
      }
    },
    grantAdvantage: (p) => { if (p === dummyAttacker) hitGrantsAdvantage = true; },
    logMsg: () => {},
  };
  const dummyCtx = {
    engine: dummyEngine,
    attacker: dummyAttacker,
    defender: dummyDefender,
    attackerCard: { type: cardType, name: card.name || '' },
    strikeInitiator: isInitiator ? dummyAttacker : dummyDefender,
  };
  try {
    if (typeof char.attackBeforeHook === 'function') {
      char.attackBeforeHook(dummyCtx, { initiator: !!isInitiator, fromWildSwing: false });
    }
    phase = 'hit';
    if (typeof char.attackHitHook === 'function') {
      const res = char.attackHitHook(dummyCtx);
      if (res && typeof res.next === 'function') res.next();
    }
    phase = 'after';
    if (typeof char.attackAfterHook === 'function') {
      const res = char.attackAfterHook(dummyCtx);
      if (res && typeof res.next === 'function') res.next();
    }
  } catch (_e) { /* ignore non-deterministic hook yields */ }

  const out = { beforeAdvance, hitLifeGain, hitOppDiscards, hitDraws, hitGrantsAdvantage, afterDraws };
  _charStrikeHooksCache.set(cacheKey, out);
  return out;
}

function characterStrikePassives(card, characterKey, exceeded, isInitiator, boostCount = 0, dist = null, extraInfo = null) {
  const out = { pow: 0, spd: 0, arm: 0, grd: 0, rangeBonus: 0, rangeMinBonus: 0 };
  const char = characterKey && CHARACTERS[characterKey];
  if (!char || !card) return out;
  const dummy = {
    exceeded: !!exceeded,
    boostsInPlay: new Array(boostCount || 0),
    turnState: (extraInfo && extraInfo.turnState) || {},
  };
  if (card.type === 'normal' && char.normalsStatMods) {
    const nm = char.normalsStatMods(dummy) || {};
    out.pow += nm.pow || 0; out.spd += nm.spd || 0; out.arm += nm.arm || 0; out.grd += nm.grd || 0;
  }
  if (char.attackStatMods) {
    const info = Object.assign({ initiator: !!isInitiator, fromWildSwing: false, dist, oppAtEdge: false }, extraInfo || {});
    const am = char.attackStatMods(dummy, card, info) || {};
    out.pow += am.pow || 0; out.spd += am.spd || 0; out.arm += am.arm || 0; out.grd += am.grd || 0;
  }
  // Range-1 initiator passive (Potemkin Innate/Exceed: +1/+2 POW and +1/+2 ARM at Range 1).
  if (char.rangeConditionalStatBonus && isInitiator && dist === 1) {
    const rm = char.rangeConditionalStatBonus(dummy) || {};
    out.pow += rm.pow || 0; out.spd += rm.spd || 0; out.arm += rm.arm || 0; out.grd += rm.grd || 0;
  }
  if (card.type === 'normal' && char.normalsRangeMinBonus) {
    out.rangeMinBonus += char.normalsRangeMinBonus(dummy) || 0;
  }
  if (card.type === 'normal' && char.normalsRangeBonus) {
    out.rangeBonus += char.normalsRangeBonus(dummy) || 0;
  }
  if (char.attackRangeBonus) {
    out.rangeBonus += char.attackRangeBonus(dummy, card) || 0;
  }
  return out;
}

function hasAdvantageOnHit(card, didSideSwap = null, hitDist = null) {
  if (!card) return false;
  if (card.hooks && card.hooks.grantsAdvantage) return true;
  if (!card.text || !/\bAdvantage\b/i.test(card.text)) return false;
  // Conditional side-swap Advantage (e.g. Ryu's Tatsumaki): only grant if cross-up occurred.
  if (/If you (?:Advanced|moved) past[^\n.]*\bAdvantage\b/i.test(card.text)) {
    return !!didSideSwap;
  }
  // Range-conditional Advantage (e.g. Ky's Stun Edge: "Hit, Range 2: +2 POW, Advantage.")
  const rngAdv = card.text.match(/Hit,\s*Range\s*(\d+)(?:[~-](\d+))?:[^\n.]*\bAdvantage\b/i);
  if (rngAdv && hitDist != null) {
    const lo = parseInt(rngAdv[1], 10);
    const hi = rngAdv[2] ? parseInt(rngAdv[2], 10) : lo;
    return hitDist >= lo && hitDist <= hi;
  }
  return true;
}

function cornerPayoffAmount(card) {
  if (!card || !card.text) return 0;
  return /edge of the arena/i.test(card.text) ? 1.35 : 0;
}

function simulateForcedBeforeOutcome(card, moverPos, otherPos, moverBoostMods, opts = null) {
  if (moverPos == null || otherPos == null || moverPos === otherPos) {
    return { pos: moverPos, didCrossUp: false, closedAmount: 0 };
  }
  const iInitiated = opts && opts.iInitiated !== undefined ? !!opts.iInitiated : true;
  const critBeforeMove = opts && opts.critBeforeMove ? opts.critBeforeMove : null;
  const charBeforeAdvance = (opts && opts.charBeforeAdvance) || 0;
  let pos = moverPos;
  let didCrossUp = false;
  let closedAmount = 0;
  const applyMove = (amt, mode) => {
    if (!amt || amt <= 0) return;
    const beforeDist = Math.abs(pos - otherPos);
    if (typeof Engine !== 'undefined' && Engine.simulateMovementPath) {
      const sim = Engine.simulateMovementPath(pos, otherPos, amt, mode);
      pos = sim.endSpace;
      if (sim.didCrossUp) didCrossUp = true;
    } else {
      const toward = pos < otherPos ? 1 : -1;
      if (mode === 'retreat') pos = Math.max(0, Math.min(BOARD_SIZE - 1, pos - toward * amt));
      else if (mode === 'close') pos = pos + toward * Math.min(amt, Math.max(0, Math.abs(pos - otherPos) - 1));
      else {
        const dist = Math.abs(pos - otherPos);
        if (amt > dist) didCrossUp = true;
        pos = amt < dist ? pos + toward * amt : otherPos + toward * (amt - dist + 1);
        pos = Math.max(0, Math.min(BOARD_SIZE - 1, pos));
      }
    }
    if (mode === 'close') {
      closedAmount += Math.max(0, beforeDist - Math.abs(pos - otherPos));
    }
  };
  if (moverBoostMods) {
    if (card && card.type === 'normal' && moverBoostMods.grantsNormalsBeforeAdvance) applyMove(moverBoostMods.grantsNormalsBeforeAdvance, 'advance');
    if (moverBoostMods.grantsBeforeAdvance) applyMove(moverBoostMods.grantsBeforeAdvance, 'advance');
    if (moverBoostMods.grantsBeforeCloseWithBonus) applyMove(moverBoostMods.grantsBeforeCloseWithBonus, 'close');
    if (moverBoostMods.grantsBeforeRetreat) applyMove(moverBoostMods.grantsBeforeRetreat, 'retreat');
  }
  if (charBeforeAdvance > 0) {
    applyMove(charBeforeAdvance, 'advance');
  }
  if (critBeforeMove && critBeforeMove.amount > 0) {
    applyMove(critBeforeMove.amount, critBeforeMove.kind);
  }
  const spec = card && card.text ? parseBeforeMoverSpec(card.text) : null;
  const forcedEvenIfRangeText = !!(card && card.text && /If you (?:Advanced|moved) past the opponent,\s*this attack does not hit/i.test(card.text));
  if (spec && (!spec.initiatorOnly || iInitiated) && (!spec.upTo || forcedEvenIfRangeText)) {
    applyMove(spec.amount, spec.kind);
  }
  return { pos, didCrossUp, closedAmount };
}

function simulateForcedBeforePos(card, moverPos, otherPos, moverBoostMods) {
  return simulateForcedBeforeOutcome(card, moverPos, otherPos, moverBoostMods).pos;
}

// Estimate resulting distance after `card` connects (Before + Hit + After movement),
// enabling multi-turn positional sequencing in planThreeTurns (e.g. Dive -> Grasp -> Assault).
function estimateStrikeEndDist(card, startDist, boostMods = null) {
  if (!card || card.alwaysMiss) return startDist;
  let d = startDist;
  const applyDistMove = (amt, kind) => {
    if (!amt || amt <= 0) return;
    if (kind === 'advance') {
      d = amt < d ? d - amt : Math.min(BOARD_SIZE - 1, amt - d + 1);
    } else if (kind === 'close' || kind === 'pull') {
      d = Math.max(1, d - amt);
    } else if (kind === 'retreat' || kind === 'push') {
      d = Math.min(BOARD_SIZE - 1, d + amt);
    }
  };
  if (boostMods) {
    if (card.type === 'normal' && boostMods.grantsNormalsBeforeAdvance) applyDistMove(boostMods.grantsNormalsBeforeAdvance, 'advance');
    if (boostMods.grantsBeforeAdvance) applyDistMove(boostMods.grantsBeforeAdvance, 'advance');
    if (boostMods.grantsBeforeCloseWithBonus) applyDistMove(boostMods.grantsBeforeCloseWithBonus, 'close');
    if (boostMods.grantsBeforeRetreat) applyDistMove(boostMods.grantsBeforeRetreat, 'retreat');
  }
  const text = card.text || '';
  const beforeSpec = text ? parseBeforeMoverSpec(text) : null;
  if (beforeSpec && !beforeSpec.upTo) applyDistMove(beforeSpec.amount, beforeSpec.kind);
  const clauses = text.split(/(?<=[.\n])\s*/);
  for (const cl of clauses) {
    if (!/^(?:Hit|After):/i.test(cl)) continue;
    let m;
    if ((m = cl.match(/\b(?:Push or Pull|Move)(?:\s+opponent)?\s+(?:up to\s+)?(\d+)/i))) {
      applyDistMove(parseInt(m[1], 10), d <= 2 ? 'push' : 'pull');
    } else if ((m = cl.match(/\bAdvance or Retreat(?:\s+opponent)?\s+(?:up to\s+)?(\d+)/i))) {
      applyDistMove(parseInt(m[1], 10), d > 2 ? 'advance' : 'retreat');
    } else if ((m = cl.match(/\b(Advance|Retreat|Close|Push|Pull)(?:\s+opponent)?\s+(?:up to\s+)?(\d+)/i))) {
      applyDistMove(parseInt(m[2], 10), m[1].toLowerCase());
    }
  }
  return Math.max(1, Math.min(BOARD_SIZE - 1, d));
}

const _hitAfterSpecCache = new Map();
function parseHitAndAfterSpecs(card) {
  if (!card || !card.text) return { hitMoves: [], afterMoves: [] };
  const cacheKey = card.key || card.text;
  const cached = _hitAfterSpecCache.get(cacheKey);
  if (cached) return cached;
  const hitMoves = [];
  const afterMoves = [];
  const clauses = card.text.split(/(?<=[.\n])\s*/);
  for (const cl of clauses) {
    const isHit = /^Hit\b/i.test(cl) && !/^Critical/i.test(cl);
    const isAfter = /^After\b/i.test(cl) && !/^Critical/i.test(cl);
    if (!isHit && !isAfter) continue;
    if (/\bIf\s+(?:you\s+were\s+hit|the\s+opponent\s+is\s+stunned|you\s+hit|you\s+did\s+not)\b/i.test(cl)) continue;
    let m;
    const targetList = isHit ? hitMoves : afterMoves;
    if ((m = cl.match(/\b(?:Push or Pull|Move)(?:\s+opponent)?\s+(?:up to\s+)?(\d+)/i))) {
      targetList.push({ kind: 'push_or_pull', amount: parseInt(m[1], 10) });
    } else if ((m = cl.match(/\bAdvance or Retreat\s+(?:up to\s+)?(\d+)/i))) {
      targetList.push({ kind: 'advance_or_retreat', amount: parseInt(m[1], 10) });
    } else if ((m = cl.match(/\b(Advance|Retreat|Close|Push|Pull)(?:\s+opponent)?\s+(?:up to\s+)?(\d+)/i))) {
      targetList.push({ kind: m[1].toLowerCase(), amount: parseInt(m[2], 10) });
    }
  }
  const spec = { hitMoves, afterMoves };
  _hitAfterSpecCache.set(cacheKey, spec);
  return spec;
}

function apply1DDisplacementList(actorPos, targetPos, moveList, targetMovementImmune = false) {
  if (!moveList || !moveList.length || actorPos == null || targetPos == null) {
    return { actorPos, targetPos };
  }
  let aPos = actorPos;
  let tPos = targetPos;
  for (let i = 0; i < moveList.length; i++) {
    const mv = moveList[i];
    const amt = mv.amount || 0;
    if (amt <= 0 || aPos === tPos) continue;
    const d = Math.abs(aPos - tPos);
    let kind = mv.kind;
    if (kind === 'push_or_pull') kind = d <= 2 ? 'push' : 'pull';
    else if (kind === 'advance_or_retreat') kind = d > 2 ? 'advance' : 'retreat';
    if (kind === 'push') {
      if (!targetMovementImmune && typeof Engine !== 'undefined' && Engine.simulateMovementPath) {
        tPos = Engine.simulateMovementPath(tPos, aPos, amt, 'retreat').endSpace;
      } else if (!targetMovementImmune) {
        const dirAway = tPos > aPos ? 1 : -1;
        tPos = Math.max(0, Math.min(BOARD_SIZE - 1, tPos + dirAway * amt));
      }
    } else if (kind === 'pull') {
      if (!targetMovementImmune && typeof Engine !== 'undefined' && Engine.simulateMovementPath) {
        tPos = Engine.simulateMovementPath(tPos, aPos, amt, 'advance').endSpace;
      } else if (!targetMovementImmune) {
        const dirToward = tPos > aPos ? -1 : 1;
        tPos = Math.max(0, Math.min(BOARD_SIZE - 1, tPos + dirToward * Math.min(amt, d - 1)));
      }
    } else if (kind === 'retreat' || kind === 'advance' || kind === 'close') {
      if (typeof Engine !== 'undefined' && Engine.simulateMovementPath) {
        aPos = Engine.simulateMovementPath(aPos, tPos, amt, kind).endSpace;
      } else {
        const toward = aPos < tPos ? 1 : -1;
        if (kind === 'retreat') aPos = Math.max(0, Math.min(BOARD_SIZE - 1, aPos - toward * amt));
        else if (kind === 'close') aPos = aPos + toward * Math.min(amt, Math.max(0, d - 1));
        else aPos = amt < d ? aPos + toward * amt : Math.max(0, Math.min(BOARD_SIZE - 1, tPos + toward * (amt - d + 1)));
      }
    }
  }
  return { actorPos: aPos, targetPos: tPos };
}

function evalMatchupDetail({
  myCard, myPos, myBoostMods,
  oppCard, oppPos, oppBoostMods,
  iInitiated,
  myExceeded, oppExceeded,
  myCharacterKey, oppCharacterKey,
  myGaugeCount = 0, oppGaugeCount = 0,
  eddiePositions = null,
  myLife = null, oppLife = null,
  myForceAvailable = null,
  mySetTimeForcePrice = 0.45,
  myHandCount = null, oppHandCount = null,
  myDiscardCount = 0, oppDiscardCount = 0,
  myOverdrive = null, oppOverdrive = null,
  _forceMyCritical = null,
  _skipSetTimeOption = false,
}) {
  const mb = myBoostMods || { pow: 0, spd: 0, arm: 0, grd: 0, ignoreArmor: false, rangeImmuneRanges: [], stunImmune: false, opponentPowMod: 0, hasOwnContinuousBoost: false, rangeMaxBonus: 0, boostCount: 0, conditionalAttackBuffs: [], afterLoseAllArmor: false };
  const ob = oppBoostMods || { pow: 0, spd: 0, arm: 0, grd: 0, ignoreArmor: false, rangeImmuneRanges: [], stunImmune: false, opponentPowMod: 0, hasOwnContinuousBoost: false, rangeMaxBonus: 0, boostCount: 0, conditionalAttackBuffs: [], afterLoseAllArmor: false };
  const dist = Math.abs(myPos - oppPos);
  const myChar = myCharacterKey && CHARACTERS[myCharacterKey];
  const oppChar = oppCharacterKey && CHARACTERS[oppCharacterKey];
  const myEddieInPlay = !!(eddiePositions && eddiePositions.mine != null);
  const oppEddieInPlay = !!(eddiePositions && eddiePositions.theirs != null);
  const myCharHooks = simulateCharacterStrikeHooks(myCharacterKey, myCard, myExceeded, iInitiated, myEddieInPlay);
  const oppCharHooks = simulateCharacterStrikeHooks(oppCharacterKey, oppCard, oppExceeded, !iInitiated, oppEddieInPlay);
  // Vega's Innate/Exceed: "If you are at the edge of the arena when you set your
  // attack, your Specials and Ultras have +2 POW" (Exceeded: +3 POW/+1 SPD).
  const isAtEdgePos = (pos) => pos === 0 || pos === BOARD_SIZE - 1;
  const vegaEdgeGrant = (card, characterKey, pos, exceeded) => {
    if (!card || card.type === 'normal') return { pow: 0, spd: 0 };
    const char = CHARACTERS[characterKey];
    if (char && char.specialsUltrasStatModsIfAtEdge && isAtEdgePos(pos)) {
      return char.specialsUltrasStatModsIfAtEdge({ exceeded: !!exceeded }) || {};
    }
    return { pow: 0, spd: 0 };
  };
  const evalLiveMods = (card, characterKey, exceeded, bMods, isInit, gCount, hCount) => {
    const out = { pow: 0, spd: 0, arm: 0, grd: 0 };
    if (!card) return out;
    if (card.spdPerGaugeCard) out.spd += (gCount || 0);
    if (card.hooks && card.hooks.spdBonusPerRangeAtSetTime) out.spd += dist * card.hooks.spdBonusPerRangeAtSetTime;
    if (card.hooks && typeof card.hooks.liveStatMods === 'function') {
      try {
        const bCount = bMods.boostCount != null ? bMods.boostCount : (bMods.hasOwnContinuousBoost ? 1 : 0);
        const dummyP = {
          characterKey,
          exceeded: !!exceeded,
          boostsInPlay: new Array(bCount).fill({}),
          hand: new Array(hCount != null ? hCount : 4),
          gauge: new Array(gCount || 0),
        };
        const dummyO = {};
        const dummyEngine = { range: () => dist };
        const lm = card.hooks.liveStatMods(dummyP, dummyO, dummyEngine, { initiator: isInit, fromWildSwing: false, dist }) || {};
        out.pow += lm.pow || 0; out.spd += lm.spd || 0; out.arm += lm.arm || 0; out.grd += lm.grd || 0;
      } catch (_e) { /* ignore custom liveStatMods error */ }
    }
    const baseKey = (card._baseCard && card._baseCard.key) || card.key;
    if (bMods && Array.isArray(bMods.conditionalAttackBuffs)) {
      for (const cab of bMods.conditionalAttackBuffs) {
        if (!cab.targetKey || cab.targetKey === baseKey) {
          const sm = cab.statMods || {};
          out.pow += sm.pow || 0; out.spd += sm.spd || 0; out.arm += sm.arm || 0; out.grd += sm.grd || 0;
        }
      }
    }
    return out;
  };
  const hasConditionalFreeCrit = (card, bMods, charDef, isExc, isInit) => {
    if (charDef && charDef.mayStrikeAfterContinuousBoost && isExc && isInit && bMods && bMods.hasOwnContinuousBoost) {
      return true;
    }
    if (!card || !bMods || !Array.isArray(bMods.conditionalAttackBuffs)) return false;
    const baseKey = (card._baseCard && card._baseCard.key) || card.key;
    return bMods.conditionalAttackBuffs.some(cab => cab && cab.grantsFreeCritical && (!cab.targetKey || cab.targetKey === baseKey));
  };
  const myFreeCritFromBoost = hasConditionalFreeCrit(myCard, mb, myChar, myExceeded, iInitiated);
  const oppFreeCritFromBoost = hasConditionalFreeCrit(oppCard, ob, oppChar, oppExceeded, !iInitiated);
  const myEdge = vegaEdgeGrant(myCard, myCharacterKey, myPos, myExceeded);
  const oppEdge = vegaEdgeGrant(oppCard, oppCharacterKey, oppPos, oppExceeded);
  const myPass = characterStrikePassives(myCard, myCharacterKey, myExceeded, iInitiated, mb.boostCount || 0, dist, { oppAtEdge: isAtEdgePos(oppPos) });
  const oppPass = characterStrikePassives(oppCard, oppCharacterKey, oppExceeded, !iInitiated, ob.boostCount || 0, dist, { oppAtEdge: isAtEdgePos(myPos) });
  const myLive = evalLiveMods(myCard, myCharacterKey, myExceeded, mb, iInitiated, myGaugeCount, myHandCount);
  const oppLive = evalLiveMods(oppCard, oppCharacterKey, oppExceeded, ob, !iInitiated, oppGaugeCount, oppHandCount);
  const myRoleBoost = (iInitiated ? mb.initiatorStatMods : mb.defenderStatMods) || {};
  const oppRoleBoost = (!iInitiated ? ob.initiatorStatMods : ob.defenderStatMods) || {};
  const mySpd = myCard.spd + mb.spd + (myRoleBoost.spd || 0) + (myLive.spd || 0) + (myEdge.spd || 0) + myPass.spd + (myCard.hooks?.spdBonusIfDefending && !iInitiated ? myCard.hooks.spdBonusIfDefending : 0)
    + (myCard.hooks?.spdBonusIfInitiating && iInitiated ? myCard.hooks.spdBonusIfInitiating : 0);
  const oppSpd = oppCard.spd + ob.spd + (oppRoleBoost.spd || 0) + (oppLive.spd || 0) + (oppEdge.spd || 0) + oppPass.spd + (oppCard.hooks?.spdBonusIfDefending && iInitiated ? oppCard.hooks.spdBonusIfDefending : 0)
    + (oppCard.hooks?.spdBonusIfInitiating && !iInitiated ? oppCard.hooks.spdBonusIfInitiating : 0);
  const myPow = myCard.pow + mb.pow + (myRoleBoost.pow || 0) + (myLive.pow || 0) + myPass.pow + (mb.powPerGaugeCardMax ? Math.min(mb.powPerGaugeCardMax, myGaugeCount) : 0)
    + (myEdge.pow || 0) + (myCard.hooks?.powBonusIfInitiating && iInitiated ? myCard.hooks.powBonusIfInitiating : 0)
    + (myCard.hooks?.powBonusIfDefending && !iInitiated ? myCard.hooks.powBonusIfDefending : 0)
    + (myCard.hooks?.powBonusIfOwnContinuousBoost && mb.hasOwnContinuousBoost ? myCard.hooks.powBonusIfOwnContinuousBoost : 0)
    + (ob.opponentPowMod || 0);
  const oppPow = oppCard.pow + ob.pow + (oppRoleBoost.pow || 0) + (oppLive.pow || 0) + oppPass.pow + (ob.powPerGaugeCardMax ? Math.min(ob.powPerGaugeCardMax, oppGaugeCount) : 0)
    + (oppEdge.pow || 0) + (oppCard.hooks?.powBonusIfInitiating && !iInitiated ? oppCard.hooks.powBonusIfInitiating : 0)
    + (oppCard.hooks?.powBonusIfDefending && iInitiated ? oppCard.hooks.powBonusIfDefending : 0)
    + (oppCard.hooks?.powBonusIfOwnContinuousBoost && ob.hasOwnContinuousBoost ? oppCard.hooks.powBonusIfOwnContinuousBoost : 0)
    + (mb.opponentPowMod || 0);
  const myArm = (myCard.hooks && myCard.hooks.selfArmorZero) ? 0 : (myCard.arm + mb.arm + (myRoleBoost.arm || 0) + (myLive.arm || 0) + myPass.arm + (myCard.hooks?.armBonusIfDefending && !iInitiated ? myCard.hooks.armBonusIfDefending : 0));
  const oppArm = (oppCard.hooks && oppCard.hooks.selfArmorZero) ? 0 : (oppCard.arm + ob.arm + (oppRoleBoost.arm || 0) + (oppLive.arm || 0) + oppPass.arm + (oppCard.hooks?.armBonusIfDefending && iInitiated ? oppCard.hooks.armBonusIfDefending : 0));
  const myBaseGrd = myCard.guardEqualsHandSize ? (myHandCount != null ? myHandCount : 4) : (myCard.grd || 0);
  const oppBaseGrd = oppCard.guardEqualsHandSize ? (oppHandCount != null ? oppHandCount : 4) : (oppCard.grd || 0);
  const myGrd = myBaseGrd + mb.grd + (myRoleBoost.grd || 0) + (myLive.grd || 0) + myPass.grd + (myCard.hooks?.grdBonusIfDefending && !iInitiated ? myCard.hooks.grdBonusIfDefending : 0);
  const oppGrd = oppBaseGrd + ob.grd + (oppRoleBoost.grd || 0) + (oppLive.grd || 0) + oppPass.grd + (oppCard.hooks?.grdBonusIfDefending && iInitiated ? oppCard.hooks.grdBonusIfDefending : 0);
  const myIgnoreArmor = !!(myCard.hooks && myCard.hooks.ignoreArmor) || mb.ignoreArmor;
  const oppIgnoreArmor = !!(oppCard.hooks && oppCard.hooks.ignoreArmor) || ob.ignoreArmor;
  const myIgnoreGuard = !!(myCard.hooks && myCard.hooks.ignoreGuard) || !!mb.ignoreGuard;
  const oppIgnoreGuard = !!(oppCard.hooks && oppCard.hooks.ignoreGuard) || !!ob.ignoreGuard;

  // Critical, evaluated at the ACTUAL pre-strike distance ("when you set your
  // attack"), not the post-movement effective distance computed below.
  const myCritProb = myFreeCritFromBoost ? 1.0 : (_forceMyCritical != null ? (_forceMyCritical ? 1 : 0)
    : criticalPayProbability(myCard, myCharacterKey, dist, false, myGaugeCount));
  const oppCritProb = oppFreeCritFromBoost ? 1.0 : criticalPayProbability(oppCard, oppCharacterKey, dist, false, oppGaugeCount);
  const myCrit = criticalGrant(myCard, myCharacterKey, dist, myExceeded);
  const oppCrit = criticalGrant(oppCard, oppCharacterKey, dist, oppExceeded);
  let myPowFull = myPow + myCrit.pow * myCritProb, mySpdFull = mySpd + myCrit.spd * myCritProb;
  let oppPowFull = oppPow + oppCrit.pow * oppCritProb, oppSpdFull = oppSpd + oppCrit.spd * oppCritProb;
  // Account for opponent's Akuma mutual Critical POW grant when forced/simulated
  if (oppChar && oppChar.grantsMutualCriticalPow && oppCritProb > 0) {
    const mGrant = oppChar.grantsMutualCriticalPow({ exceeded: !!oppExceeded }) || {};
    myPowFull += (mGrant.pow || 0) * oppCritProb;
  }
  if (myChar && myChar.grantsMutualCriticalPow && myCritProb > 0) {
    const mGrant = myChar.grantsMutualCriticalPow({ exceeded: !!myExceeded }) || {};
    oppPowFull += (mGrant.pow || 0) * myCritProb;
  }
  if ((myCard.hooks && myCard.hooks.doublePositivePowBonuses) || mb.doublePositivePowBonuses) {
    const bonus = Math.max(0, myPowFull - (myCard.pow || 0));
    myPowFull += bonus;
  }
  if ((oppCard.hooks && oppCard.hooks.doublePositivePowBonuses) || ob.doublePositivePowBonuses) {
    const bonus = Math.max(0, oppPowFull - (oppCard.pow || 0));
    oppPowFull += bonus;
  }
  if (mb.spdBonusIfBonusPowAtLeast && (myPowFull - (myCard.pow || 0)) >= (mb.spdBonusIfBonusPowAtLeast.threshold || 3)) {
    mySpdFull += (mb.spdBonusIfBonusPowAtLeast.spd || 0);
  }
  if (ob.spdBonusIfBonusPowAtLeast && (oppPowFull - (oppCard.pow || 0)) >= (ob.spdBonusIfBonusPowAtLeast.threshold || 3)) {
    oppSpdFull += (ob.spdBonusIfBonusPowAtLeast.spd || 0);
  }
  const myArmFull = myArm + myCrit.arm * myCritProb, oppArmFull = oppArm + oppCrit.arm * oppCritProb;
  const myGrdFull = myGrd + myCrit.grd * myCritProb, oppGrdFull = oppGrd + oppCrit.grd * oppCritProb;
  const myCritLikely = myCritProb > 0.5, oppCritLikely = oppCritProb > 0.5;

  const iGoFirst = mySpdFull > oppSpdFull || (mySpdFull === oppSpdFull && iInitiated);
  const myMoveImmune = !!(myCard.hooks && myCard.hooks.movementImmune);
  const oppMoveImmune = !!(oppCard.hooks && oppCard.hooks.movementImmune);
  const myHitAfterSpecs = parseHitAndAfterSpecs(myCard);
  const oppHitAfterSpecs = parseHitAndAfterSpecs(oppCard);

  // Full 2-Phase Activation Kinematics:
  // In Exceed rules, the faster fighter completes their ENTIRE activation
  // (Before -> Range/Hit check -> Hit: Push/Pull -> After: Retreat/Advance/Close,
  // where After: fires even on a whiff!) BEFORE the slower fighter activates and checks range.
  const attackSourceDist = (card, characterKey, ownPos, eddiePos, targetPos) => {
    const char = CHARACTERS[characterKey];
    if (char && char.specialsRangeFromEddie && eddiePos != null && card && card.type !== 'normal') {
      return Math.abs(eddiePos - targetPos);
    }
    return Math.abs(ownPos - targetPos);
  };
  const myMinRangeBonus = myPass.rangeMinBonus || 0;
  const oppMinRangeBonus = oppPass.rangeMinBonus || 0;
  const myExtraRange = myPass.rangeBonus + (mb.rangeMaxBonus || 0) +
    (myCard.hooks?.rangeMaxBonusIfInitiating && iInitiated ? myCard.hooks.rangeMaxBonusIfInitiating : 0);
  const oppExtraRange = oppPass.rangeBonus + (ob.rangeMaxBonus || 0) +
    (oppCard.hooks?.rangeMaxBonusIfInitiating && !iInitiated ? oppCard.hooks.rangeMaxBonusIfInitiating : 0);
  const cardReachesAtPostDist = (card, d, extraRange, extraMinRange = 0) => !!(card && !card.alwaysMiss && card.range && d >= card.range[0] + (extraMinRange || 0) && d <= card.range[1] + (extraRange || 0));

  let myBeforeRes, oppBeforeRes;
  let myAttackDist, myPostBeforeDist, oppAttackDist, oppPostBeforeDist;
  let myHits = false, oppHits = false;
  let effMyPos = myPos, effOppPos = oppPos;
  let postFirstMyPos = myPos, postFirstOppPos = oppPos;
  let endMyPos = myPos, endOppPos = oppPos;

  const myCritBeforeMove = myCritLikely ? myCrit.beforeMove : null;
  const oppCritBeforeMove = oppCritLikely ? oppCrit.beforeMove : null;

  if (iGoFirst) {
    // 1. My Before movement
    myBeforeRes = simulateForcedBeforeOutcome(myCard, myPos, oppPos, mb, { iInitiated, critBeforeMove: myCritBeforeMove, charBeforeAdvance: myCharHooks.beforeAdvance });
    effMyPos = myBeforeRes.pos;
    myAttackDist = attackSourceDist(myCard, myCharacterKey, myPos, eddiePositions && eddiePositions.mine, oppPos);
    myPostBeforeDist = attackSourceDist(myCard, myCharacterKey, effMyPos, eddiePositions && eddiePositions.mine, oppPos);
    myHits = cardReachesFrom(myCard, myAttackDist, mb, myExtraRange, myCritBeforeMove, iInitiated, myMinRangeBonus) || (effMyPos !== myPos && cardReachesAtPostDist(myCard, myPostBeforeDist, myExtraRange, myMinRangeBonus));
    if (cammyCrossesOpponent(myCard, dist, myPos, oppPos)) myHits = true;
    if (myCard.rangeIncludeIfSideSwapped && myBeforeRes.didCrossUp) myHits = true;

    // 2. My Hit: Push/Pull (if myHits) + My After: Retreat/Advance/Close (even on whiff!)
    let midMyPos = effMyPos, midOppPos = oppPos;
    if (myHits && myHitAfterSpecs.hitMoves.length) {
      const hm = apply1DDisplacementList(midMyPos, midOppPos, myHitAfterSpecs.hitMoves, oppMoveImmune);
      midMyPos = hm.actorPos; midOppPos = hm.targetPos;
    }
    if (myHitAfterSpecs.afterMoves.length) {
      const am = apply1DDisplacementList(midMyPos, midOppPos, myHitAfterSpecs.afterMoves, oppMoveImmune);
      midMyPos = am.actorPos; midOppPos = am.targetPos;
    }
    postFirstMyPos = midMyPos; postFirstOppPos = midOppPos;
    // 3. Opponent's Before movement & Range check from post-my-activation coordinates (midMyPos, midOppPos)
    oppBeforeRes = simulateForcedBeforeOutcome(oppCard, midOppPos, midMyPos, ob, { iInitiated: !iInitiated, critBeforeMove: oppCritBeforeMove, charBeforeAdvance: oppCharHooks.beforeAdvance });
    effOppPos = oppBeforeRes.pos;
    oppAttackDist = attackSourceDist(oppCard, oppCharacterKey, midOppPos, eddiePositions && eddiePositions.theirs, midMyPos);
    oppPostBeforeDist = attackSourceDist(oppCard, oppCharacterKey, effOppPos, eddiePositions && eddiePositions.theirs, midMyPos);
    oppHits = cardReachesFrom(oppCard, oppAttackDist, ob, oppExtraRange, oppCritBeforeMove, !iInitiated, oppMinRangeBonus) || (effOppPos !== midOppPos && cardReachesAtPostDist(oppCard, oppPostBeforeDist, oppExtraRange, oppMinRangeBonus));
    if (cammyCrossesOpponent(oppCard, Math.abs(midOppPos - midMyPos), midOppPos, midMyPos)) oppHits = true;
    if (oppCard.rangeIncludeIfSideSwapped && oppBeforeRes.didCrossUp) oppHits = true;
    endMyPos = midMyPos; endOppPos = effOppPos;
  } else {
    // 1. Opponent's Before movement
    oppBeforeRes = simulateForcedBeforeOutcome(oppCard, oppPos, myPos, ob, { iInitiated: !iInitiated, critBeforeMove: oppCritBeforeMove, charBeforeAdvance: oppCharHooks.beforeAdvance });
    effOppPos = oppBeforeRes.pos;
    oppAttackDist = attackSourceDist(oppCard, oppCharacterKey, oppPos, eddiePositions && eddiePositions.theirs, myPos);
    oppPostBeforeDist = attackSourceDist(oppCard, oppCharacterKey, effOppPos, eddiePositions && eddiePositions.theirs, myPos);
    oppHits = cardReachesFrom(oppCard, oppAttackDist, ob, oppExtraRange, oppCritBeforeMove, !iInitiated, oppMinRangeBonus) || (effOppPos !== oppPos && cardReachesAtPostDist(oppCard, oppPostBeforeDist, oppExtraRange, oppMinRangeBonus));
    if (cammyCrossesOpponent(oppCard, dist, oppPos, myPos)) oppHits = true;
    if (oppCard.rangeIncludeIfSideSwapped && oppBeforeRes.didCrossUp) oppHits = true;

    // 2. Opponent's Hit: Push/Pull (if oppHits) + Opponent's After: Retreat/Advance/Close (even on whiff!)
    let midOppPos = effOppPos, midMyPos = myPos;
    if (oppHits && oppHitAfterSpecs.hitMoves.length) {
      const hm = apply1DDisplacementList(midOppPos, midMyPos, oppHitAfterSpecs.hitMoves, myMoveImmune);
      midOppPos = hm.actorPos; midMyPos = hm.targetPos;
    }
    if (oppHitAfterSpecs.afterMoves.length) {
      const am = apply1DDisplacementList(midOppPos, midMyPos, oppHitAfterSpecs.afterMoves, myMoveImmune);
      midOppPos = am.actorPos; midMyPos = am.targetPos;
    }
    postFirstMyPos = midMyPos; postFirstOppPos = midOppPos;
    // 3. My Before movement & Range check from post-opponent-activation coordinates (midMyPos, midOppPos)
    myBeforeRes = simulateForcedBeforeOutcome(myCard, midMyPos, midOppPos, mb, { iInitiated, critBeforeMove: myCritBeforeMove, charBeforeAdvance: myCharHooks.beforeAdvance });
    effMyPos = myBeforeRes.pos;
    myAttackDist = attackSourceDist(myCard, myCharacterKey, midMyPos, eddiePositions && eddiePositions.mine, midOppPos);
    myPostBeforeDist = attackSourceDist(myCard, myCharacterKey, effMyPos, eddiePositions && eddiePositions.mine, midOppPos);
    myHits = cardReachesFrom(myCard, myAttackDist, mb, myExtraRange, myCritBeforeMove, iInitiated, myMinRangeBonus) || (effMyPos !== midMyPos && cardReachesAtPostDist(myCard, myPostBeforeDist, myExtraRange, myMinRangeBonus));
    if (cammyCrossesOpponent(myCard, Math.abs(midMyPos - midOppPos), midMyPos, midOppPos)) myHits = true;
    if (myCard.rangeIncludeIfSideSwapped && myBeforeRes.didCrossUp) myHits = true;
    endMyPos = effMyPos; endOppPos = midOppPos;
  }

  const effDistAfterFirstMove = iGoFirst ? oppAttackDist : myAttackDist;
  const mySideSwapped = myBeforeRes.didCrossUp;
  const oppSideSwapped = oppBeforeRes.didCrossUp;

  const oppRangeImmune = [...((oppCard.hooks && oppCard.hooks.rangeImmuneRanges) || []), ...(ob.rangeImmuneRanges || []), ...(oppCritLikely ? oppCrit.rangeImmuneRanges : [])];
  const myRangeImmune = [...((myCard.hooks && myCard.hooks.rangeImmuneRanges) || []), ...(mb.rangeImmuneRanges || []), ...(myCritLikely ? myCrit.rangeImmuneRanges : [])];

  let myPowBonus = 0, myAdvantageBonus = false, oppPowBonus = 0, oppAdvantageBonus = false;
  let myIgnoreArmorSwap = false, oppIgnoreArmorSwap = false;
  let myIgnoreGuardSwap = false, oppIgnoreGuardSwap = false;

  if (cammyCrossesOpponent(myCard, dist, myPos, oppPos) && myExceeded) {
    myPowBonus += 1; myAdvantageBonus = true;
  }
  if (cammyCrossesOpponent(oppCard, dist, oppPos, myPos) && oppExceeded) {
    oppPowBonus += 1; oppAdvantageBonus = true;
  }

  const hasSelfSwapMiss = (c) => !!(c && c.text && /If you (?:Advanced|moved) past the opponent,\s*this attack does not hit/i.test(c.text));
  const hasSwapUnhittable = (c) => !!(c && c.text && (
    /If (?:side swap|you Advanced past the opponent),\s*(?:cannot be hit|opponent's attack doesn't hit|their attacks? do(?:es)? not hit you)/i.test(c.text) ||
    /If you (?:Advanced|moved) past[^.\n]*(?:cannot be hit|their attacks? do(?:es)? not hit)/i.test(c.text)
  ));
  if (mySideSwapped && hasSelfSwapMiss(myCard)) myHits = false;
  if (oppSideSwapped && hasSelfSwapMiss(oppCard)) oppHits = false;

  // Side-swap Ignore Armor / Ignore Guard / conditional +POW bonuses (Mami Circular, Ken Tatsumaki, Guren Senpukyaku)
  const applySideSwapTextBonuses = (card, swapped) => {
    let extraPow = 0, ignArm = false, ignGrd = false;
    const txt = (card && card.text) || '';
    if (!txt) return { extraPow, ignArm, ignGrd };
    if (swapped && /If you (?:Advanced|moved) past[^.\n]*Ignore Armor/i.test(txt)) ignArm = true;
    if (swapped && /If you (?:Advanced|moved) past[^.\n]*Ignore Guard/i.test(txt)) ignGrd = true;
    const swapPowMatch = swapped && txt.match(/If you (?:Advanced|moved) past[^.\n]*\+(\d+)\s*(?:POW|Power)/i);
    if (swapPowMatch) extraPow += parseInt(swapPowMatch[1], 10);
    const noSwapMatch = !swapped && txt.match(/If you did not (?:Advance past|move past|pass) the opponent[^.\n]*\+(\d+)\s*(?:POW|Power)/i);
    if (noSwapMatch) extraPow += parseInt(noSwapMatch[1], 10);
    return { extraPow, ignArm, ignGrd };
  };
  const mySwapFx = applySideSwapTextBonuses(myCard, mySideSwapped);
  const oppSwapFx = applySideSwapTextBonuses(oppCard, oppSideSwapped);
  myPowBonus += mySwapFx.extraPow; myIgnoreArmorSwap = mySwapFx.ignArm; myIgnoreGuardSwap = mySwapFx.ignGrd;
  oppPowBonus += oppSwapFx.extraPow; oppIgnoreArmorSwap = oppSwapFx.ignArm; oppIgnoreGuardSwap = oppSwapFx.ignGrd;

  // Conditional Before/Hit POW & reactive counter riders (Astral Heats, Season 5, GGST)
  const applyConditionalRiders = (card, isFirst, otherHitFirst, checkDist, lifeVal, discCnt, closedAmt, isInitiator, foePosBeforeHit, actorPosBeforeHit, foeMoveImm) => {
    let extraPow = 0, reactiveClose = 0, ignArm = false, ignGrd = false;
    const txt = (card && card.text) || '';
    if (!txt) return { extraPow, reactiveClose, ignArm, ignGrd };
    let m;
    if (lifeVal === 1 && (m = txt.match(/If you have exactly 1 life,\s*\+(\d+)\s*POW/i))) {
      extraPow += parseInt(m[1], 10);
    }
    if ((m = txt.match(/(?:Hit|Before),\s*Range\s*(\d+)(?:[~-](\d+))?:\s*\+(\d+)\s*POW/i))) {
      const rLo = parseInt(m[1], 10);
      const rHi = m[2] ? parseInt(m[2], 10) : rLo;
      if (checkDist >= rLo && checkDist <= rHi) extraPow += parseInt(m[3], 10);
    }
    // "If you Closed fewer than N spaces, +M POW" (May's Mr. Dolphin, Sol's Tyrant Rave boost)
    if ((m = txt.match(/If you Closed fewer than\s*(\d+)\s*spaces?,\s*\+(\d+)\s*POW/i))) {
      const req = parseInt(m[1], 10);
      if ((closedAmt || 0) < req) extraPow += parseInt(m[2], 10);
    }
    // "If you Closed fewer than N spaces, Ignore Guard" (I-No's Stroke the Big Tree)
    if ((m = txt.match(/If you Closed fewer than\s*(\d+)\s*spaces?,\s*Ignore Guard/i))) {
      const req = parseInt(m[1], 10);
      if ((closedAmt || 0) < req) ignGrd = true;
    }
    // "Hit: If you initiated [this Strike], +M POW" (Jin's Violent Ice, Ragna's Inferno Divider)
    if (isInitiator && (m = txt.match(/Hit:\s*If you initiated(?:\s+this\s+Strike)?,\s*\+(\d+)\s*(?:POW|Power)/i))) {
      extraPow += parseInt(m[1], 10);
    }
    // "If you initiated, Ignore Armor" (Millia's Bad Moon)
    if (isInitiator && /If you initiated,\s*Ignore Armor/i.test(txt)) {
      ignArm = true;
    }
    // "If (the opponent was )?Pushed fewer than N spaces, +M POW" (Sol's Tyrant Rave, Axl's Sickle Flash, Testament's Nostrovia, Ramlethal's Bajoneto/Sabrobato)
    if ((m = txt.match(/If (?:the opponent was )?Pushed fewer than\s*(\d+)\s*spaces?,\s*\+(\d+)\s*(?:POW|Power)/i))) {
      const req = parseInt(m[1], 10), bonus = parseInt(m[2], 10);
      if (foeMoveImm) {
        extraPow += bonus;
      } else if (foePosBeforeHit != null && actorPosBeforeHit != null) {
        const pushDir = foePosBeforeHit >= actorPosBeforeHit ? 1 : -1;
        const roomBehind = pushDir > 0 ? (BOARD_SIZE - 1 - foePosBeforeHit) : foePosBeforeHit;
        if (roomBehind < req) extraPow += bonus;
      }
    }
    if (/Hit:\s*\+1\s*POW for each card in your discard/i.test(txt)) {
      extraPow += Math.max(0, discCnt || 0);
    }
    if (!isFirst && otherHitFirst && (m = txt.match(/Before:\s*If you were hit,\s*\+(\d+)\s*POW(?:\s+and\s+Close\s+(\d+))?/i))) {
      extraPow += parseInt(m[1], 10);
      if (m[2]) reactiveClose = parseInt(m[2], 10);
    }
    return { extraPow, reactiveClose, ignArm, ignGrd };
  };
  const myEffDist = myPostBeforeDist != null ? myPostBeforeDist : (iGoFirst ? (reachableDistsForCard(myCard, myAttackDist, mb, myCritBeforeMove, iInitiated)[0] || myAttackDist) : effDistAfterFirstMove);
  const oppEffDist = oppPostBeforeDist != null ? oppPostBeforeDist : (!iGoFirst ? (reachableDistsForCard(oppCard, oppAttackDist, ob, oppCritBeforeMove, !iInitiated)[0] || oppAttackDist) : effDistAfterFirstMove);
  const myCond = applyConditionalRiders(myCard, iGoFirst, !iGoFirst && oppHits, myEffDist, myLife, myDiscardCount, myBeforeRes.closedAmount, iInitiated, iGoFirst ? postFirstOppPos : endOppPos, iGoFirst ? postFirstMyPos : endMyPos, oppMoveImmune);
  const oppCond = applyConditionalRiders(oppCard, !iGoFirst, iGoFirst && myHits, oppEffDist, oppLife, oppDiscardCount, oppBeforeRes.closedAmount, !iInitiated, !iGoFirst ? postFirstMyPos : endMyPos, !iGoFirst ? postFirstOppPos : endOppPos, myMoveImmune);
  myPowBonus += myCond.extraPow;
  oppPowBonus += oppCond.extraPow;
  if (myCond.ignArm) myIgnoreArmorSwap = true;
  if (myCond.ignGrd) myIgnoreGuardSwap = true;
  if (oppCond.ignArm) oppIgnoreArmorSwap = true;
  if (oppCond.ignGrd) oppIgnoreGuardSwap = true;
  if (myCond.reactiveClose > 0 && !myHits) {
    myHits = cardReachesFrom(myCard, Math.max(1, myAttackDist - myCond.reactiveClose), mb, myExtraRange);
  }
  if (oppCond.reactiveClose > 0 && !oppHits) {
    oppHits = cardReachesFrom(oppCard, Math.max(1, oppAttackDist - oppCond.reactiveClose), ob, oppExtraRange);
  }
  if (oppRangeImmune.includes(iGoFirst ? dist : effDistAfterFirstMove)) myHits = false;
  if (myRangeImmune.includes(!iGoFirst ? dist : effDistAfterFirstMove)) oppHits = false;
  if (iGoFirst && mySideSwapped && hasSwapUnhittable(myCard)) oppHits = false;
  if (!iGoFirst && oppSideSwapped && hasSwapUnhittable(oppCard)) oppHits = false;
  if (myCard.noHitWithoutContinuousBoost && !mb.hasOwnContinuousBoost) myHits = false;
  if (oppCard.noHitWithoutContinuousBoost && !ob.hasOwnContinuousBoost) oppHits = false;
  if (myCard.hooks && myCard.hooks.hitImmuneToFasterAttacks && oppSpdFull > mySpdFull) myHits = false;
  if (oppCard.hooks && oppCard.hooks.hitImmuneToFasterAttacks && mySpdFull > oppSpdFull) myHits = false;

  // "After: Lose all Armor" (Tiger Uppercut, Ultimate Fortissimo, Behemoth Typhoon Slam, Chain of Chiron):
  // Only strips the faster fighter's Armor AFTER their own activation, before the slower fighter strikes back.
  // Conversely, "After: +N ARM" (Sol's Gun Flame) bolsters the faster fighter's Armor before the slower fighter strikes.
  const myLosesArmorAfter = !!(myCard.hooks && myCard.hooks.afterLoseAllArmor) || !!mb.afterLoseAllArmor;
  const oppLosesArmorAfter = !!(oppCard.hooks && oppCard.hooks.afterLoseAllArmor) || !!ob.afterLoseAllArmor;
  const myAfterArmMatch = myCard.text && myCard.text.match(/After:[^.\n]*\+(\d+)\s*ARM/i);
  const oppAfterArmMatch = oppCard.text && oppCard.text.match(/After:[^.\n]*\+(\d+)\s*ARM/i);
  const myAfterArmGain = myAfterArmMatch ? parseInt(myAfterArmMatch[1], 10) : 0;
  const oppAfterArmGain = oppAfterArmMatch ? parseInt(oppAfterArmMatch[1], 10) : 0;
  const myArmAtOppHit = iGoFirst ? (myLosesArmorAfter ? 0 : myArmFull + myAfterArmGain) : myArmFull;
  const oppArmAtMyHit = !iGoFirst ? (oppLosesArmorAfter ? 0 : oppArmFull + oppAfterArmGain) : oppArmFull;

  const myPowTotal = myPowFull + myPowBonus, oppPowTotal = oppPowFull + oppPowBonus;
  const effOppArmForMyHit = (myIgnoreArmor || myIgnoreArmorSwap) ? 0 : oppArmAtMyHit * (1 - (myCrit.ignoreArmor ? myCritProb : 0));
  const effMyArmForOppHit = (oppIgnoreArmor || oppIgnoreArmorSwap) ? 0 : myArmAtOppHit * (1 - (oppCrit.ignoreArmor ? oppCritProb : 0));
  const effOppGrdForMyHit = (myIgnoreGuard || myIgnoreGuardSwap) ? 0 : oppGrdFull * (1 - (myCrit.ignoreGuard ? myCritProb : 0));
  const effMyGrdForOppHit = (oppIgnoreGuard || oppIgnoreGuardSwap) ? 0 : myGrdFull * (1 - (oppCrit.ignoreGuard ? oppCritProb : 0));
  const myStunImmune = !!mb.stunImmune || (myCritLikely && myCrit.stunImmune) || !!(myCard.hooks && myCard.hooks.stunImmune);
  const oppStunImmune = !!ob.stunImmune || (oppCritLikely && oppCrit.stunImmune) || !!(oppCard.hooks && oppCard.hooks.stunImmune);

  let myDmg = 0, oppDmg = 0, oppStunned = false, iStunned = false;
  if (iGoFirst) {
    if (myHits) {
      myDmg = Math.max(0, myPowTotal - effOppArmForMyHit);
      if (myDmg > effOppGrdForMyHit && !oppStunImmune) oppStunned = true;
    }
    if (myHits && myCritLikely && myCard.text && /Critical,\s*Hit:\s*Opponent's attack doesn't hit/i.test(myCard.text)) {
      oppHits = false;
    }
    const oppKilled = oppLife != null && myDmg >= oppLife;
    if (!oppKilled && !oppStunned && oppHits) {
      oppDmg = Math.max(0, oppPowTotal - effMyArmForOppHit);
    }
    if (!oppKilled && !oppStunned) {
      if (oppHits && oppHitAfterSpecs.hitMoves.length) {
        const hm = apply1DDisplacementList(endOppPos, endMyPos, oppHitAfterSpecs.hitMoves, myMoveImmune);
        endOppPos = hm.actorPos; endMyPos = hm.targetPos;
      }
      if (oppHitAfterSpecs.afterMoves.length) {
        const am = apply1DDisplacementList(endOppPos, endMyPos, oppHitAfterSpecs.afterMoves, myMoveImmune);
        endOppPos = am.actorPos; endMyPos = am.targetPos;
      }
    } else {
      endOppPos = postFirstOppPos;
    }
  } else {
    if (oppHits) {
      oppDmg = Math.max(0, oppPowTotal - effMyArmForOppHit);
      if (oppDmg > effMyGrdForOppHit && !myStunImmune) iStunned = true;
    }
    if (oppHits && oppCritLikely && oppCard.text && /Critical,\s*Hit:\s*Opponent's attack doesn't hit/i.test(oppCard.text)) {
      myHits = false;
    }
    const myKilled = myLife != null && oppDmg >= myLife;
    if (!myKilled && !iStunned && myHits) {
      myDmg = Math.max(0, myPowTotal - effOppArmForMyHit);
    }
    if (!myKilled && !iStunned) {
      if (myHits && myHitAfterSpecs.hitMoves.length) {
        const hm = apply1DDisplacementList(endMyPos, endOppPos, myHitAfterSpecs.hitMoves, oppMoveImmune);
        endMyPos = hm.actorPos; endOppPos = hm.targetPos;
      }
      if (myHitAfterSpecs.afterMoves.length) {
        const am = apply1DDisplacementList(endMyPos, endOppPos, myHitAfterSpecs.afterMoves, oppMoveImmune);
        endMyPos = am.actorPos; endOppPos = am.targetPos;
      }
    } else {
      endMyPos = postFirstMyPos;
    }
  }
  const oppKilled = oppLife != null && myDmg >= oppLife;
  const myKilled = myLife != null && oppDmg >= myLife;
  const endDist = Math.max(1, Math.abs(endMyPos - endOppPos));

  // value: damage dealt minus damage taken, small bonus for hitting (gauge/tempo), penalty for whiffing an ultra
  let value = myDmg - oppDmg;
  if (myHits && myCharHooks.hitLifeGain > 0) value += myCharHooks.hitLifeGain * 0.85;
  if (oppHits && !iStunned && !oppKilled && oppCharHooks.hitLifeGain > 0) value -= oppCharHooks.hitLifeGain * 0.75;
  if (myHits) value += 1.0; // tempo/gauge value of connecting
  if (myAdvantageBonus) value += 0.5; // Cammy's Exceeded side-swap also grants Advantage
  const myGrantsAdvantage = !!(myHits && !myAdvantageBonus && (mb.hasOnHitAdvantage || myCharHooks.hitGrantsAdvantage || hasAdvantageOnHit(myCard, mySideSwapped, myEffDist)));
  if (myGrantsAdvantage) value += 1.25;
  if (oppHits && !iStunned && !oppKilled && !oppAdvantageBonus && (ob.hasOnHitAdvantage || oppCharHooks.hitGrantsAdvantage || hasAdvantageOnHit(oppCard, oppSideSwapped, oppEffDist))) {
    value -= 1.05;
  }
  if (myCard.type === 'ultra' && !myHits) value -= 3; // wasted resource
  if (myCard.hooks && myCard.hooks.movementImmune) value += 0.3;
  // Stun-gated after-strike payoffs (Millia hair/advantage, Leo free Exceed)
  if (oppStunned && !oppKilled && myChar && myChar.stunGatedPayoff) {
    value += myChar.stunGatedPayoff;
  }
  if (iStunned && !myKilled && oppChar && oppChar.stunGatedPayoff) {
    value -= oppChar.stunGatedPayoff * 0.85;
  }
  // 1D Corner-wall collision payoffs (e.g. Tyrant Rave / Banki Messai near edge of arena)
  if (myHits && (endOppPos <= 1 || endOppPos >= BOARD_SIZE - 2)) {
    value += cornerPayoffAmount(myCard);
  }
  // Armor/Guard resilience vs burst/POW-stacking opponents (Chipp / Burning Dance)
  if (!iGoFirst && oppHits && !iStunned && myDmg > 0 && (myGrdFull >= 4 || myArmFull >= 2 || myStunImmune)) {
    if ((oppChar && oppChar.multiCancelBurst) || ob.pow >= 2 || mb.opponentPowMod > 0) {
      value += 0.4;
    }
  }

  // ---- Non-damage setup & intentional whiff/dodge tempo credit (P1) ----
  // 1. Intentional whiff / range-immunity / Empty-Cross dodge: opponent swung a real
  //    attack that missed while we took 0 damage (due to range immunity, Before evasion,
  //    or faster After: Retreat/Advance pulling us out of their range).
  if (!oppHits && (oppCard.pow || 0) > 0 && oppDmg === 0 && !iStunned) {
    const fasterAfterDodged = iGoFirst && myHitAfterSpecs.afterMoves.length > 0 &&
      cardReachesFrom(oppCard, dist, ob, oppExtraRange);
    const dodgedByImmunityOrMove = myRangeImmune.includes(dist) ||
      fasterAfterDodged ||
      (iGoFirst && mySideSwapped && hasSwapUnhittable(myCard)) ||
      !!(myCard.hooks && (myCard.hooks.beforeRetreat || myCard.hooks.beforeAdvance || myCard.hooks.beforeClose)) ||
      !!(myCard.text && /Before:\s*(Retreat|Advance|Close)/i.test(myCard.text));
    if (dodgedByImmunityOrMove) {
      value += 0.8 + (oppCard.type === 'ultra' ? 0.6 : 0);
    }
  }
  // 2. Zato-1 Eddie placement credit: Normals place Eddie in the After step when Eddie
  //    is currently off the board, unlocking all of Zato-1's Specials/Ultras.
  if (myChar && myChar.usesEddie && myCard.type === 'normal' && !(eddiePositions && eddiePositions.mine != null) && !iStunned) {
    value += 1.2;
  }
  // 3. Self-installing Continuous Boost on Hit/After (e.g., Testament's Unholy Diver).
  if (myCard.hooks && myCard.hooks.selfBoostAndSustainAfterHit && myHits && !iStunned) {
    value += Math.max(0.8, scoreBoostCard(myCard) * 0.7);
  }
  // 4. Long-range pull / distance-closing setup pokes (e.g., Potemkin's Heat Knuckle / Slide Head).
  if (dist >= 3 && oppDmg === 0 && !iStunned) {
    const hasPullOrCloseSetup = !!(myCard.hooks && (myCard.hooks.hitPull || myCard.hooks.afterPull || myCard.hooks.beforePull)) ||
      !!(myCard.text && /(?:Hit|After|Before):[^.]*\b(?:Pull|Close)\s+[1-9]/i.test(myCard.text));
    if (hasPullOrCloseSetup) {
      value += 0.65;
    }
  }

  // 5. On-Hit / After Economy, Gauge & Hand Disruption Riders
  const economyHookValue = (card, didHit, wasStunned, oppDead, didSwap, foeHandCount, ownDiscCount, foeEndPos, foeStartPos, closedAmt, charHooks = null) => {
    let eco = 0;
    if (charHooks) {
      if (didHit && !oppDead) {
        if (charHooks.hitOppDiscards > 0 && (foeHandCount == null || foeHandCount > 0)) {
          eco += 0.85 * Math.min(charHooks.hitOppDiscards, foeHandCount != null ? foeHandCount : charHooks.hitOppDiscards);
        }
        if (charHooks.hitDraws > 0) {
          eco += 0.50 * Math.min(4, charHooks.hitDraws);
        }
      }
      if (!wasStunned && charHooks.afterDraws > 0) {
        eco += 0.45 * Math.min(3, charHooks.afterDraws);
      }
    }
    const txt = (card && card.text) || '';
    if (!txt) return eco;
    let m;
    if ((m = txt.match(/if (?:you )?closed fewer than\s*(\d+)(?:\s*spaces?)?,\s*draw\s+(\d+)/i))) {
      const req = parseInt(m[1], 10), dr = parseInt(m[2], 10);
      if ((closedAmt || 0) < req) eco += 0.50 * Math.min(3, dr);
    }
    if (didHit && !oppDead) {
      if (/Hit:\s*The opponent must discard their hand/i.test(txt)) {
        eco += 2.5 + (foeHandCount != null ? Math.min(1.5, foeHandCount * 0.25) : 0);
      } else if ((m = txt.match(/Hit:[^\n]*opponent must discard\s+(\d+)\s+cards?/i))) {
        const cnt = Math.min(3, parseInt(m[1], 10));
        if (foeHandCount == null || foeHandCount > 0) eco += 0.80 * Math.min(cnt, foeHandCount != null ? foeHandCount : cnt);
      } else if (/Hit:[^.\n]*discard a (?:random card|card at random)/i.test(txt) && (!/If you (?:Advanced|moved) past/i.test(txt) || didSwap)) {
        if (foeHandCount == null || foeHandCount > 0) eco += 0.85;
      }
      // Corner-clamped push draw (Ky's Dire Eclat / Ramlethal's Sabrobato: "if the opponent was Pushed fewer than N spaces, ... draw M")
      if ((m = txt.match(/if (?:the opponent was )?Pushed fewer than\s*(\d+)\s*spaces?,[^\n.]*draw\s+(\d+)/i))) {
        const req = parseInt(m[1], 10), dr = parseInt(m[2], 10);
        if (foeEndPos != null && foeStartPos != null && Math.abs(foeEndPos - foeStartPos) < req) {
          eco += 0.50 * Math.min(3, dr);
        }
      }
      if (/Hit:[^.\n]*add[^\n.]*to your Gauge/i.test(txt)) {
        eco += 0.50;
      }
      if (card.hooks && card.hooks.interactiveAfter === 'hadoken_recycle' && (ownDiscCount || 0) > 0) {
        eco += 0.45;
      }
    }
    // Draw riders on Hit / After (excluding stun-gated and conditional "If the opponent was Pushed" unless accounted above)
    if (didHit && !oppDead && (m = txt.match(/Hit:(?:[^\n.]*,\s*)?(?!\s*If the opponent)[^\n.]*\bdraw\s+(\d+)/i))) {
      eco += 0.50 * Math.min(4, parseInt(m[1], 10));
    }
    if (!wasStunned && (m = txt.match(/After:(?:[^\n.]*,\s*)?(?!\s*If the opponent)[^\n.]*\bdraw\s+(\d+)/i))) {
      eco += 0.45 * Math.min(3, parseInt(m[1], 10));
    }
    return eco;
  };
  value += economyHookValue(myCard, myHits, iStunned, oppKilled, mySideSwapped, oppHandCount, myDiscardCount, endOppPos, oppPos, myBeforeRes.closedAmount, myCharHooks);
  value -= economyHookValue(oppCard, oppHits, oppStunned, myKilled, oppSideSwapped, myHandCount, oppDiscardCount, endMyPos, myPos, oppBeforeRes.closedAmount, oppCharHooks) * 0.85;

  // 6. Post-Strike Spacing & Corner Continuation (LUYG Fireball Meta & Corner Control)
  if (!oppKilled && !myKilled) {
    const myProf = characterStrategicProfile(myCharacterKey);
    const oppProf = characterStrategicProfile(oppCharacterKey);
    let posDelta = 0;
    if (oppProf.isZonerOrTeleporter && !myProf.isZonerOrTeleporter && endDist > dist && endDist >= 4) {
      // Avoid Cross-retreating or pushing a zoner into their uncontestable R4-8 fireball zone
      posDelta -= 0.35 * Math.min(2, endDist - 3);
    } else if (myProf.isZonerOrTeleporter && !oppProf.isZonerOrTeleporter && endDist > dist && endDist >= 4) {
      posDelta += 0.30 * Math.min(2, endDist - 3);
    }
    if ((endOppPos === 0 || endOppPos === BOARD_SIZE - 1) && oppPos !== 0 && oppPos !== BOARD_SIZE - 1) {
      posDelta += 0.25;
    }
    if ((endMyPos === 0 || endMyPos === BOARD_SIZE - 1) && myPos !== 0 && myPos !== BOARD_SIZE - 1 && !myProf.isZonerOrTeleporter) {
      posDelta -= 0.25;
    }
    value += Math.max(-0.75, Math.min(0.75, posDelta));
  }

  // ---- resource cost (see GAUGE_POINT_VALUE) ----
  const effMyGaugeCost = effectiveUltraGaugeCost(myCard, myCharacterKey, myExceeded, myOverdrive, myHandCount);
  const effOppGaugeCost = effectiveUltraGaugeCost(oppCard, oppCharacterKey, oppExceeded, oppOverdrive, oppHandCount);
  value -= GAUGE_POINT_VALUE * effMyGaugeCost;
  if (!myFreeCritFromBoost) value -= GAUGE_POINT_VALUE * myCritProb;
  value += GAUGE_POINT_VALUE * effOppGaugeCost * 0.5;

  const baseResult = {
    value,
    myDmg, oppDmg, myHits, oppHits, iStunned, oppStunned, iGoFirst,
    grantsAdvantage: myGrantsAdvantage || myAdvantageBonus,
    endMyPos, endOppPos, endDist,
    setTimeOptionRecommended: false,
    setTimeForceCost: 0,
    setTimeGaugeCost: 0,
  };

  // ---- Declarative Set-Time Option modeling (Season 5, GGST, Final Fight) ----
  const hasSetTimeOpt = !!(myCard.setTimeOption || (myChar && myChar.setTimeOption));
  if (!_skipSetTimeOption && hasSetTimeOpt && !myCard.alwaysMiss) {
    const baseEff = simulateSetTimeOptionEffects(myCharacterKey, myExceeded, myCard, iInitiated);
    if (baseEff) {
      const choiceKeys = (Array.isArray(baseEff.choices) && baseEff.choices.length > 0)
        ? baseEff.choices.map(ch => ch.key)
        : [null];
      let bestPaidResult = null;
      let bestPaidNet = baseResult.value + 0.05;
      for (const cKey of choiceKeys) {
        const eff = cKey != null
          ? simulateSetTimeOptionEffects(myCharacterKey, myExceeded, myCard, iInitiated, cKey)
          : baseEff;
        if (!eff) continue;
        const canPayGauge = !eff.cost.gauge || (myGaugeCount || 0) >= eff.cost.gauge;
        const canPayForce = !eff.cost.force || (myForceAvailable == null ? true : myForceAvailable >= eff.cost.force);
        const canPayLife = !eff.cost.life || myLife == null || myLife > eff.cost.life;
        if (!canPayGauge || !canPayForce || !canPayLife) continue;
        const modCard = Object.assign({}, myCard, {
          pow: (myCard.pow || 0) + eff.pow,
          spd: (myCard.spd || 0) + eff.spd,
          arm: (myCard.arm || 0) + eff.arm,
          grd: (myCard.grd || 0) + eff.grd,
          range: myCard.range
            ? [Math.max(1, myCard.range[0] + (eff.rangeMinBonus || 0)), myCard.range[1] + eff.rangeBonus]
            : myCard.range,
          hooks: eff.stunImmune ? Object.assign({}, myCard.hooks || {}, { stunImmune: true }) : myCard.hooks,
        });
        let modOppPos = oppPos;
        if (eff.pullBefore > 0 && dist > 1) {
          const pullSteps = Math.min(eff.pullBefore, dist - 1);
          modOppPos = oppPos > myPos ? oppPos - pullSteps : oppPos + pullSteps;
        }
        const paidDetail = evalMatchupDetail({
          myCard: modCard, myPos, myBoostMods,
          oppCard, oppPos: modOppPos, oppBoostMods,
          iInitiated, myExceeded, oppExceeded,
          myCharacterKey, oppCharacterKey,
          myGaugeCount: Math.max(0, (myGaugeCount || 0) - (eff.cost.gauge || 0)),
          oppGaugeCount,
          eddiePositions,
          myLife: eff.cost.life && myLife != null ? Math.max(1, myLife - eff.cost.life) : myLife,
          oppLife,
          myForceAvailable,
          mySetTimeForcePrice,
          myHandCount, oppHandCount,
          myDiscardCount, oppDiscardCount,
          myOverdrive, oppOverdrive,
          _forceMyCritical,
          _skipSetTimeOption: true,
        });
        const resourcePrice = (eff.cost.force || 0) * mySetTimeForcePrice +
          (eff.cost.gauge || 0) * GAUGE_POINT_VALUE +
          (eff.cost.life || 0) * 0.65;
        const drawBonus = (eff.drawAfter || 0) * 0.55;
        const paidNetValue = paidDetail.value + drawBonus - resourcePrice;
        if (paidNetValue > bestPaidNet) {
          bestPaidNet = paidNetValue;
          bestPaidResult = Object.assign({}, paidDetail, {
            value: paidNetValue,
            setTimeOptionRecommended: true,
            setTimeForceCost: eff.cost.force || 0,
            setTimeGaugeCost: eff.cost.gauge || 0,
            setTimeChoiceKey: cKey,
          });
        }
      }
      if (bestPaidResult) return bestPaidResult;
    }
  }

  return baseResult;
}

// (`chooseStrikeCard` used to live here: the original Monte Carlo strike picker, which
// assumed a single locally-best opponent response and sampled via softmax. It was
// superseded by `chooseStrikeSelection` below — which also weighs EX pairs and solves a
// real mixed strategy — and kept exported long after its last caller disappeared. Removed
// once a search confirmed nothing in the project called it.)

// (`shouldWildSwing` used to live here: a fixed `bestHandScore < -1.5` threshold followed
// by a flat 15% dice roll. It was removed once `wildSwingExpectedValue` below made Wild
// Swing a real, priced option — the two ran in series inside chooseStrikeSelection, so the
// dice roll could override a principled comparison that had just decided against swinging.
// Don't reintroduce a random override on top of the payoff comparison.)

function isCardValidForStrike(characterKey, exceeded, card) {
  if (!card) return false;
  const char = characterKey && CHARACTERS[characterKey];
  if (char && char.invalidStrikeCard && char.invalidStrikeCard({ exceeded: !!exceeded }, card)) return false;
  return true;
}

// Build EX-strike candidates: pairs of same-key cards in hand, each producing a
// synthetic +1/+1/+1/+1 card. The AI is allowed to see and use these — it's fully
// legitimate since they're built from the AI's own hand.
function buildStrikeCandidates(hand, buildExCardFn, gaugeCount, characterKey = null, exceeded = false, forcePool = null, overdriveCards = null) {
  const availPool = forcePool || hand;
  const handLen = hand ? hand.length : 0;
  const usableHand = hand.filter(c => {
    if (!isCardValidForStrike(characterKey, exceeded, c)) return false;
    const gCost = effectiveUltraGaugeCost(c, characterKey, exceeded, overdriveCards, handLen);
    if (gaugeCount != null && gCost > gaugeCount) return false;
    if ((c.forceCost || 0) > 0 && !canPayExactForce(availPool, c.forceCost, c.uid)) return false;
    return true;
  });
  const candidates = usableHand.map(c => ({ displayCard: c, selection: { type: 'hand', uid: c.uid } }));
  const seenPairs = new Set();
  for (let i = 0; i < usableHand.length; i++) {
    for (let j = i + 1; j < usableHand.length; j++) {
      if (usableHand[i].key === usableHand[j].key && !seenPairs.has(usableHand[i].key)) {
        // Prune wasteful EX Block (alwaysMiss): spending a 2nd card for +1 SPD on a card that cannot hit
        // wastes 1 card of Force/hand economy when single Block + Force already grants +2 ARM per Force.
        if (usableHand[i].alwaysMiss) continue;
        seenPairs.add(usableHand[i].key);
        const exCard = buildExCardFn(usableHand[i], usableHand[j]);
        const baseGCost = effectiveUltraGaugeCost(exCard, characterKey, exceeded, overdriveCards, handLen);
        const charDef = characterKey && CHARACTERS[characterKey];
        const gaugeFree = !!(charDef && charDef.gaugeCostsFree && charDef.gaugeCostsFree({ exceeded }));
        const exGCost = exCard.type === 'ultra' && !gaugeFree
          ? (baseGCost + (exCard.exExtraGaugeCost || 0))
          : 0;
        if (gaugeCount != null && exGCost > gaugeCount) continue;
        if ((exCard.forceCost || 0) > 0) {
          const remPool = availPool.filter(x => x.uid !== usableHand[i].uid && x.uid !== usableHand[j].uid);
          if (!canPayExactForce(remPool, exCard.forceCost)) continue;
        }
        candidates.push({
          displayCard: exCard,
          selection: { type: 'ex', uid1: usableHand[i].uid, uid2: usableHand[j].uid },
        });
      }
    }
  }
  return candidates;
}

// ---------------- Simultaneous-move strike selection ----------------
function buildOpponentAnswerSet(oppPublic, rng, samples = 48, maxCards = 12, oppKnownStrike = null, activeReadingKey = null, iAmInitiator = true, dist = null, myLife = null) {
  if (oppKnownStrike && oppKnownStrike.card) {
    let knownCard = oppKnownStrike.card;
    const oppChar = oppPublic && oppPublic.characterKey && CHARACTERS[oppPublic.characterKey];
    let bonusPow = 0, bonusSpd = 0, ignoreArm = false;
    if (oppKnownStrike.faceUp && oppChar && oppChar.faceUpStatBonus) {
      const fub = oppChar.faceUpStatBonus({ exceeded: !!oppPublic.exceeded }) || {};
      bonusPow += fub.pow || 0;
      bonusSpd += fub.spd || 0;
      if (fub.ignoreArmor) ignoreArm = true;
    }
    if (oppKnownStrike.criticalPaid && knownCard.critical) {
      const cm = knownCard.critical.statMods || {};
      bonusPow += cm.pow || 0;
      bonusSpd += cm.spd || 0;
      if (knownCard.critical.ignoreArmor) ignoreArm = true;
    }
    if (bonusPow || bonusSpd || ignoreArm) {
      knownCard = Object.assign({}, knownCard, {
        pow: (knownCard.pow || 0) + bonusPow,
        spd: (knownCard.spd || 0) + bonusSpd,
        hooks: ignoreArm ? Object.assign({}, knownCard.hooks || {}, { ignoreArmor: true }) : knownCard.hooks,
      });
    }
    return [{ card: knownCard, prior: 1.0, availCap: 1.0, knownStrike: oppKnownStrike }];
  }
  const exactMarginals = computeExactOpponentMarginals(oppPublic);
  const counts = new Map();
  const availCounts = new Map();
  const pairAvailCounts = new Map();
  let hands = 0;
  const oppMods = boostModsFromKeys(oppPublic.boostKeys);
  const oppPool = unseenPoolForOpponent(oppPublic);
  const oppChar = oppPublic.characterKey && CHARACTERS[oppPublic.characterKey];
  const hasWildSwingPurge = !!(oppChar && oppChar.wildSwingDeckPurge);
  for (let s = 0; s < samples; s++) {
    const h = sampleOpponentHand(oppPublic, rng, oppPool);
    if (!h.length) continue;
    const w = handLikelihood(h, oppPublic.observations, oppMods, oppPublic.characterKey);
    hands += w;
    // If Reading (or Matsuri) is active for this Strike, any sampled opponent hand that
    // contains the named Normal MUST legally respond with that exact Normal.
    if (activeReadingKey && h.some(c => c && c.key === activeReadingKey)) {
      counts.set(activeReadingKey, (counts.get(activeReadingKey) || 0) + w * 2.5);
      availCounts.set(activeReadingKey, (availCounts.get(activeReadingKey) || 0) + w);
      continue;
    }
    const seen = new Set();
    const freq = new Map();
    for (const c of h) {
      if (!c) continue;
      freq.set(c.key, (freq.get(c.key) || 0) + 1);
      if (seen.has(c.key)) continue;
      seen.add(c.key);
      const cardPriorMult = (hasWildSwingPurge && c.alwaysMiss) ? Math.exp(0.6) : 1;
      counts.set(c.key, (counts.get(c.key) || 0) + w * cardPriorMult);
      availCounts.set(c.key, (availCounts.get(c.key) || 0) + w);
    }
    for (const [k, qty] of freq) {
      if (qty >= 2) pairAvailCounts.set(k, (pairAvailCounts.get(k) || 0) + w);
    }
  }
  if (!hands) return [];
  const oppGauge = (oppPublic.gaugeKeys || []).length;
  const knownSet = new Set(Array.isArray(oppPublic.knownHandKeys) ? oppPublic.knownHandKeys : []);
  if (oppPublic && oppPublic.astralState === 'in_hand') {
    const aKey = astralKeyForCharacter(oppPublic.characterKey);
    if (aKey) knownSet.add(aKey);
  }
  // Ensure exact hypergeometric marginals prevent Monte Carlo dropout on small sample counts
  if (!activeReadingKey || !knownSet.has(activeReadingKey)) {
    for (const [key, m] of exactMarginals) {
      if (m.avail > 0 && !counts.has(key)) {
        const c = cardByKey(oppPublic.characterKey, key);
        const cardPriorMult = (hasWildSwingPurge && c && c.alwaysMiss) ? Math.exp(0.6) : 1;
        counts.set(key, m.avail * hands * 0.5 * cardPriorMult);
        availCounts.set(key, m.avail * hands);
        if (m.pairAvail > 0) pairAvailCounts.set(key, m.pairAvail * hands);
      }
    }
  }
  const tend = oppPublic.tendencies || null;
  const totalTendStrikes = tend ? ((tend.initiateStrikes || 0) + (tend.defendStrikes || 0)) : 0;
  const entries = [];
  const exCandidates = [];
  for (const [key, n] of counts) {
    const card = cardByKey(oppPublic.characterKey, key);
    if (!card) continue;
    if (!isCardValidForStrike(oppPublic.characterKey, oppPublic.exceeded, card)) continue;
    const oppGCost = effectiveUltraGaugeCost(card, oppPublic.characterKey, !!oppPublic.exceeded, oppPublic.overdriveKeys, oppPublic.handCount);
    if (oppGCost > oppGauge) continue;
    const exactM = exactMarginals.get(key);
    const empAvail = (availCounts.get(key) || 0) / hands;
    const rawAvail = knownSet.has(key)
      ? 1.0
      : (exactM ? (0.65 * exactM.avail + 0.35 * empAvail) : empAvail);
    let prior = exactM ? (0.50 * (n / hands) + 0.50 * exactM.avail) : (n / hands);
    // Session-adaptive opponent tendency tilt (Restricted Nash Response prior adjustment)
    if (tend && totalTendStrikes >= 2) {
      const empRate = ((tend.cardFreq && tend.cardFreq[key]) || 0) / totalTendStrikes;
      if (empRate >= 0.22) prior *= (1 + 0.45 * empRate);
      if (dist != null && dist <= 2 && (tend.closeStrikesTotal || 0) >= 2) {
        const closeTot = tend.closeStrikesTotal;
        if ((key === 'cross' || key === 'gg_cross') && (tend.crossAtClose / closeTot) >= 0.35) {
          prior *= (1 + 0.50 * (tend.crossAtClose / closeTot));
        } else if ((card.spd || 0) <= 2 && !card.alwaysMiss && (tend.slowHeavyAtClose / closeTot) >= 0.35) {
          prior *= (1 + 0.45 * (tend.slowHeavyAtClose / closeTot));
        } else if ((card.spd || 0) >= 5 && (tend.fastPokeAtClose / closeTot) >= 0.40) {
          prior *= (1 + 0.40 * (tend.fastPokeAtClose / closeTot));
        }
      }
      if (iAmInitiator && card.alwaysMiss && (tend.defendStrikes || 0) >= 2 && (tend.blockOnDefend / tend.defendStrikes) >= 0.35) {
        prior *= (1 + 0.50 * (tend.blockOnDefend / tend.defendStrikes));
      }
    }
    // Life-state & active-boost behavioral prior tilts (strictly public info; availCap remains exact hypergeometric).
    const oppLifeVal = oppPublic && oppPublic.life != null ? oppPublic.life : null;
    if (oppLifeVal != null && myLife != null) {
      const oppBehind = (myLife - oppLifeVal) >= 6 || oppLifeVal <= 8;
      const oppAhead = (oppLifeVal - myLife) >= 6 && myLife > 8;
      if (oppBehind) {
        if ((card.pow || 0) >= 5 || card.type === 'ultra') prior *= 1.15;
        else if (card.alwaysMiss) prior *= 0.85;
      } else if (oppAhead) {
        if ((card.spd || 0) >= 5 || (card.grd || 0) >= 5 || card.alwaysMiss) prior *= 1.12;
      }
    }
    if (oppMods && oppMods.hasOwnContinuousBoost && !card.alwaysMiss) {
      if ((oppMods.spd || 0) >= 2 && (card.pow || 0) >= 5 && (card.spd || 0) <= 3) prior *= 1.18;
      if ((oppMods.pow || 0) >= 2 && (card.spd || 0) >= 5) prior *= 1.15;
    }
    const availCap = Math.min(1.0, Math.max(0.05, rawAvail));
    entries.push({ card, prior, availCap, baseKey: key });

    // Opponent EX Strike candidate column (when opponent holds >= 2 cards and pair availability >= 3%)
    if (!card.alwaysMiss && (oppPublic.handCount || 0) >= 2 && !activeReadingKey) {
      const empPairAvail = (pairAvailCounts.get(key) || 0) / hands;
      const pairAvail = exactM ? (0.65 * exactM.pairAvail + 0.35 * empPairAvail) : empPairAvail;
      if (pairAvail >= 0.03) {
        const exCard = {
          ...card,
          _baseCard: card,
          isEX: true,
          pow: (card.pow || 0) + 1 + (card.exBonusPow || 0),
          spd: (card.spd || 0) + 1,
          arm: (card.arm || 0) + 1,
          grd: (card.grd || 0) + 1,
        };
        const exBaseGCost = effectiveUltraGaugeCost(exCard, oppPublic.characterKey, !!oppPublic.exceeded, oppPublic.overdriveKeys, oppPublic.handCount);
        const gaugeFree = !!(oppChar && oppChar.gaugeCostsFree && oppChar.gaugeCostsFree({ exceeded: !!oppPublic.exceeded }));
        const exGCost = exCard.type === 'ultra' && !gaugeFree
          ? (exBaseGCost + (exCard.exExtraGaugeCost || 0))
          : 0;
        if (exGCost <= oppGauge) {
          const exTendRate = (tend && totalTendStrikes >= 2) ? ((tend.exStrikes || 0) / totalTendStrikes) : 0.15;
          exCandidates.push({
            card: exCard,
            prior: prior * Math.min(0.65, pairAvail * (1 + 0.6 * exTendRate)),
            availCap: Math.min(availCap, Math.max(0.05, pairAvail)),
            baseKey: key,
            isExCol: true,
          });
        }
      }
    }
  }
  entries.sort((a, b) => b.prior - a.prior);
  const top = entries.slice(0, maxCards);
  if (exCandidates.length > 0) {
    exCandidates.sort((a, b) => b.prior - a.prior);
    const topEx = exCandidates.slice(0, 3);
    for (const exE of topEx) {
      if (top.some(e => e.baseKey === exE.baseKey)) {
        top.push(exE);
      }
    }
  }
  const total = top.reduce((s, e) => s + e.prior, 0) || 1;
  for (const e of top) e.prior /= total;
  return top;
}

// Water-filling projection of strategy vector `q` onto the simplex with upper bounds `caps`:
// 0 <= out[j] <= caps[j], sum(out) == 1. Preserves regret-matched ratios among uncapped cards
// while preventing rare unseen cards from exceeding their real availability in opponent's hand.
function projectSimplexWithCaps(q, caps) {
  const m = q.length;
  if (!m) return;
  let capSum = 0;
  for (let j = 0; j < m; j++) capSum += caps[j];
  const scale = capSum < 1 - 1e-9 && capSum > 0 ? (1 / capSum) : 1;
  const effCaps = new Float64Array(m);
  for (let j = 0; j < m; j++) effCaps[j] = caps[j] * scale;

  const active = new Uint8Array(m);
  for (let j = 0; j < m; j++) active[j] = 1;
  let remainingMass = 1.0;

  for (let pass = 0; pass < m; pass++) {
    let activeWeight = 0;
    for (let j = 0; j < m; j++) {
      if (active[j]) activeWeight += q[j];
    }
    let anyCapped = false;
    if (activeWeight <= 1e-12) {
      let activeCount = 0;
      for (let j = 0; j < m; j++) if (active[j]) activeCount++;
      const uniform = activeCount ? (remainingMass / activeCount) : 0;
      for (let j = 0; j < m; j++) {
        if (!active[j]) continue;
        if (uniform > effCaps[j] + 1e-12) {
          q[j] = effCaps[j];
          remainingMass -= effCaps[j];
          active[j] = 0;
          anyCapped = true;
        } else {
          q[j] = uniform;
        }
      }
    } else {
      const factor = remainingMass / activeWeight;
      for (let j = 0; j < m; j++) {
        if (!active[j]) continue;
        const scaled = q[j] * factor;
        if (scaled > effCaps[j] + 1e-12) {
          q[j] = effCaps[j];
          remainingMass -= effCaps[j];
          active[j] = 0;
          anyCapped = true;
        }
      }
      if (!anyCapped) {
        for (let j = 0; j < m; j++) {
          if (active[j]) q[j] *= factor;
        }
      }
    }
    if (!anyCapped) break;
  }
}

// Regret matching (Hart & Mas-Colell) on a two-player payoff matrix. `A[i][j]` is my
// value when I play i and they play j; `B[i][j]` is THEIR value in the same cell — the
// game is general-sum here (evalMatchup gives both sides a tempo bonus for connecting,
// so both can score positively in one exchange), so both sides get their own regret
// vector rather than assuming zero-sum. `availCaps` (or fallback `priors`) constrains
// opponent card play frequencies by real hand availability via water-filling projection.
// `exploitLambda` (Restricted Nash Response, 0..0.30) blends opponent play frequencies
// toward their empirical/prior distribution `priors` so the AI exploits observed human habits.
function solveMixedStrategy(A, B, priors, iters = 300, availCaps = null, exploitLambda = 0) {
  const n = A.length, m = n ? A[0].length : 0;
  if (!n || !m) return { my: [], opp: [] };
  const regA = new Float64Array(n), regB = new Float64Array(m);
  const sumA = new Float64Array(n), sumB = new Float64Array(m);
  const sa = new Float64Array(n), sb = new Float64Array(m);
  const uA = new Float64Array(n), uB = new Float64Array(m);
  let normPriors = null;
  if (priors && priors.length === m) {
    let pSum = 0;
    for (let j = 0; j < m; j++) pSum += Math.max(0, priors[j] || 0);
    if (pSum > 0) {
      normPriors = new Float64Array(m);
      for (let j = 0; j < m; j++) normPriors[j] = Math.max(0, priors[j] || 0) / pSum;
    }
  }
  let caps = availCaps;
  if (!caps && normPriors) {
    // Backwards-compatible soft availability cap derived from prior + floor so
    // non-zero-prior cards are never artificially crushed to zero by multiplicative shrinkage.
    caps = Array.from(normPriors, p => Math.min(1.0, Math.max(0.15, p * m * 0.45)));
  }
  const tau = exploitLambda > 0 && normPriors ? exploitLambda * 8.0 : 0;
  const fillStrat = (reg, out, initPriors, priorAnchorWeight = 0, stepNum = 1) => {
    let tot = 0;
    const invStep = 1 / Math.max(1, stepNum);
    for (let i = 0; i < reg.length; i++) {
      const avgReg = reg[i] > 0 ? reg[i] * invStep : 0;
      const anchor = (priorAnchorWeight > 0 && initPriors) ? priorAnchorWeight * (initPriors[i] || 0) : 0;
      const v = avgReg + anchor;
      out[i] = v;
      tot += v;
    }
    if (tot <= 0) {
      if (initPriors) {
        let pTot = 0;
        for (let i = 0; i < reg.length; i++) pTot += (initPriors[i] || 0);
        if (pTot > 0) {
          for (let i = 0; i < reg.length; i++) out[i] = (initPriors[i] || 0) / pTot;
          return;
        }
      }
      const u = 1 / reg.length;
      for (let i = 0; i < reg.length; i++) out[i] = u;
    } else {
      const inv = 1 / tot;
      for (let i = 0; i < reg.length; i++) out[i] *= inv;
    }
  };
  for (let t = 0; t < iters; t++) {
    fillStrat(regA, sa, null, 0, t + 1);
    fillStrat(regB, sb, normPriors, tau, t + 1);
    if (caps) {
      projectSimplexWithCaps(sb, caps);
      if (exploitLambda > 0 && normPriors) {
        for (let j = 0; j < m; j++) {
          sb[j] = (1 - exploitLambda) * sb[j] + exploitLambda * normPriors[j];
        }
        projectSimplexWithCaps(sb, caps);
      }
    } else if (normPriors) {
      let tot = 0;
      for (let j = 0; j < m; j++) {
        const w = sb[j] * normPriors[j];
        sb[j] = w;
        tot += w;
      }
      if (tot > 0) {
        const inv = 1 / tot;
        for (let j = 0; j < m; j++) sb[j] *= inv;
      } else {
        for (let j = 0; j < m; j++) sb[j] = normPriors[j];
      }
    }
    for (let i = 0; i < n; i++) sumA[i] += sa[i];
    for (let j = 0; j < m; j++) sumB[j] += sb[j];
    let evA = 0;
    for (let i = 0; i < n; i++) {
      let v = 0;
      const rowA = A[i];
      for (let j = 0; j < m; j++) v += sb[j] * rowA[j];
      uA[i] = v; evA += sa[i] * v;
    }
    for (let i = 0; i < n; i++) regA[i] += uA[i] - evA;
    let evB = 0;
    for (let j = 0; j < m; j++) {
      let v = 0;
      for (let i = 0; i < n; i++) v += sa[i] * B[i][j];
      uB[j] = v; evB += sb[j] * v;
    }
    for (let j = 0; j < m; j++) regB[j] += uB[j] - evB;
  }
  const normArr = (sum) => {
    let t = 0;
    for (let i = 0; i < sum.length; i++) t += sum[i];
    const inv = t > 0 ? 1 / t : 1;
    const out = new Array(sum.length);
    for (let i = 0; i < sum.length; i++) out[i] = sum[i] * inv;
    return out;
  };
  return { my: normArr(sumA), opp: normArr(sumB) };
}

// Quantal Response Equilibrium (QRE) Softmax sampler for bounded-rationality difficulty scaling
// (Warrior: randomness = 0.20 -> tau = 0.70; Student: randomness = 0.40 -> tau = 1.40).
// Samples options with probability proportional to exp((Q_i - Q_max) / tau) so lower difficulties
// prefer human-like reasonable alternatives while avoiding catastrophic rules-ignorant blunders.
function sampleQuantalSoftmax(items, getScore, randomness, rng) {
  if (!items || !items.length) return null;
  if (items.length === 1) return items[0];
  const tau = Math.max(0.05, 3.5 * randomness);
  let maxQ = -Infinity;
  const scores = new Array(items.length);
  for (let i = 0; i < items.length; i++) {
    const q = Number(getScore(items[i], i));
    scores[i] = Number.isFinite(q) ? q : -50;
    if (scores[i] > maxQ) maxQ = scores[i];
  }
  const weights = new Float64Array(items.length);
  let totalW = 0;
  for (let i = 0; i < items.length; i++) {
    const w = Math.exp(Math.max(-30, (scores[i] - maxQ) / tau));
    weights[i] = w;
    totalW += w;
  }
  if (totalW <= 0) return items[0];
  let r = rng() * totalW;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

// What a candidate costs in resources beyond whatever evalMatchup already charged.
function candidateResourceCost(candidate, handSize, myGaugeCount, myCharacterKey, myExceeded, meFull = null, lifeDiff = 0) {
  let cost = 0;
  const selType = candidate && candidate.selection && candidate.selection.type;
  const card = candidate && candidate.displayCard;
  const riskScale = lifeDiff >= 4 ? 1.15 : (lifeDiff <= -4 ? 0.85 : 1.0);
  const myChar = myCharacterKey ? CHARACTERS[myCharacterKey] : null;
  const maxHand = (myChar && myChar.maxHandSize) || 7;
  if (selType === 'ex') {
    // The last spare card costs much more than the fifth; ahead protects resources, behind plays to outs.
    // At hand-limit spillover (handSize >= maxHand), the 2nd EX card is much cheaper; after reshuffle on
    // a thin deck, burning 2 cards in one Strike accelerates deck-out.
    const thin = Math.max(0, 5 - handSize);
    const spilloverMult = handSize >= maxHand ? 0.55 : 1.0;
    const deckThinPenalty = (meFull && meFull.reshuffleUsed && Array.isArray(meFull.deck) && meFull.deck.length <= 6)
      ? (7 - meFull.deck.length) * 0.14
      : 0;
    cost += EX_DISCARD_COST * (1 + thin * 0.35) * riskScale * spilloverMult + deckThinPenalty;
  }
  if (card && (selType === 'hand' || selType === 'ex') && !card.alwaysMiss) {
    const thin = Math.max(0, 4 - handSize);
    const isCornerstone = (card.spd || 0) >= 6 || (card.grd || 0) >= 5 ||
      !!(card.hooks && card.hooks.ignoreArmor) ||
      !!(card.range && card.range[1] >= 4 && (card.pow || 0) >= 3);
    let soleCopy = false;
    if (isCornerstone && meFull) {
      const baseKey = (card._baseCard && card._baseCard.key) || card.key;
      const liveCopies = [...(meFull.hand || []), ...(meFull.deck || [])].filter(c => c.key === baseKey).length;
      if (liveCopies <= 1) soleCopy = true;
    }
    const solePenalty = soleCopy ? (lifeDiff >= 4 ? 0.56 : 0.45) : 0;
    cost += 0.22 + thin * 0.14 + solePenalty;
  }
  const gaugeCost = effectiveUltraGaugeCost(card, myCharacterKey, myExceeded, meFull && meFull.overdrive, handSize);
  if (gaugeCost > 0 && !myExceeded) {
    const exceedCost = (CHARACTERS[myCharacterKey] || {}).exceedCost || 2;
    const after = (myGaugeCount || 0) - gaugeCost;
    const shortfall = Math.max(0, Math.min(exceedCost, exceedCost - after));
    cost += GAUGE_POINT_VALUE * (GAUGE_SCARCITY_MULTIPLIER - 1) * shortfall;
  }
  return cost;
}

// What an unknown top-of-deck card is worth against the opponent's solved answer mix.
// Faithfully models Engine.resolveStrikeSteps (`payAttackCosts`): flipping an unaffordable
// Ultra discards it and forces a re-flip from the remaining deck, burning extra deck cards.
function wildSwingExpectedValue({ myCharacterKey, myPos, mb, answers, oppMix, oppPublic, ob, iAmInitiator, myExceeded, oppExceeded, myGaugeCount, eddiePositions = null, meDeck = null, knownTopCard = null, rng, picks = 8, meReshuffleUsed = false, meOverdrive = null, myHandSize = null }) {
  if (!answers.length) return 0;
  const gAvail = myGaugeCount || 0;
  const isLegalWildFlip = (card) => {
    if (!card) return false;
    if (!isCardValidForStrike(myCharacterKey, !!myExceeded, card)) return false;
    if (card.type === 'ultra') {
      const gCost = effectiveUltraGaugeCost(card, myCharacterKey, !!myExceeded, meOverdrive, myHandSize);
      if (gCost > gAvail) return false;
    }
    return true;
  };
  const evalCard = (card) => {
    let v = 0;
    for (let j = 0; j < answers.length; j++) {
      v += (oppMix[j] || 0) * evalMatchup({
        myCard: card, myPos, myBoostMods: mb,
        oppCard: answers[j].card, oppPos: oppPublic.pos, oppBoostMods: ob,
        iInitiated: iAmInitiator, myExceeded, oppExceeded,
        myCharacterKey, oppCharacterKey: oppPublic.characterKey,
        myGaugeCount: gAvail, oppGaugeCount: (oppPublic.gaugeKeys || []).length,
        eddiePositions,
      });
    }
    return v;
  };
  const deckExhaustionPenalty = (deckLen, reFlipFrac) => {
    let pen = reFlipFrac * (meReshuffleUsed ? 1.8 : 0.25);
    if (meReshuffleUsed && deckLen > 0 && deckLen <= 5) {
      pen += (6 - deckLen) * 0.50;
    }
    return pen;
  };
  if (knownTopCard) {
    if (isLegalWildFlip(knownTopCard)) {
      return evalCard(knownTopCard) - (meReshuffleUsed && Array.isArray(meDeck) && meDeck.length <= 4 ? (5 - meDeck.length) * 0.45 : 0);
    }
    if (Array.isArray(meDeck) && meDeck.length > 1) {
      meDeck = meDeck.slice(1);
    } else {
      return -8.0;
    }
  }
  if (Array.isArray(meDeck) && meDeck.length > 0) {
    const byKey = new Map();
    let legalCount = 0, illegalCount = 0;
    for (let i = 0; i < meDeck.length; i++) {
      const card = meDeck[i];
      if (!card) continue;
      if (!isLegalWildFlip(card)) { illegalCount++; continue; }
      legalCount++;
      const k = card.key || card.name || `idx_${i}`;
      const cur = byKey.get(k);
      if (cur) cur.count++;
      else byKey.set(k, { card, count: 1 });
    }
    if (legalCount === 0) return -8.0;
    let total = 0;
    for (const entry of byKey.values()) {
      total += evalCard(entry.card) * entry.count;
    }
    const reFlipFrac = illegalCount / (legalCount + illegalCount);
    return (total / legalCount) - deckExhaustionPenalty(meDeck.length, reFlipFrac);
  }
  const keys = deckKeysForCharacter(myCharacterKey);
  if (!keys.length) return 0;
  let total = 0, n = 0;
  for (let p = 0; p < picks; p++) {
    const card = cardByKey(myCharacterKey, keys[Math.floor(rng() * keys.length)]);
    if (!card || !isLegalWildFlip(card)) continue;
    total += evalCard(card); n++;
  }
  return n ? total / n : 0;
}

// Monte Carlo strike SELECTION (extends chooseStrikeCard to also weigh EX pairs).
function chooseStrikeSelection({ hand, myPos, oppPublic, iAmInitiator, rng, samples = 120, buildExCardFn, myBoostMods, randomness = 0, myGaugeCount = 0, myExceeded = false, myCharacterKey = null, myEddiePos = null, meFull = null, turnNumber = 0, oppKnownStrike = null, activeReadingKey = null, coachDeterministic = false, includeMath = false, forcedKey = null }) {
  // Mandatory Charged Card (e.g., Balrog's Charge Punch): must use the face-down Charged Card on Strike,
  // optionally pairing with a matching copy from hand for EX when affordable.
  if (meFull && meFull.chargedCard) {
    const ch = meFull.chargedCard;
    const myCharDef = myCharacterKey && CHARACTERS[myCharacterKey];
    const gaugeFree = !!(myCharDef && myCharDef.gaugeCostsFree && myCharDef.gaugeCostsFree({ exceeded: myExceeded }));
    const baseGCost = effectiveUltraGaugeCost(ch, myCharacterKey, myExceeded, meFull.overdrive, hand.length);
    const matchingHand = (hand || []).find(c => c && c.key === ch.key && c.uid !== ch.uid);
    if (matchingHand && buildExCardFn && !ch.alwaysMiss) {
      const exCard = buildExCardFn(ch, matchingHand);
      const exGCost = exCard.type === 'ultra' && !gaugeFree
        ? (baseGCost + (exCard.exExtraGaugeCost || 0))
        : 0;
      const exFCost = exCard.forceCost || 0;
      const remPool = [...(meFull.hand || []), ...(meFull.gauge || [])].filter(x => x.uid !== matchingHand.uid);
      if (exGCost <= myGaugeCount && (exFCost === 0 || canPayExactForce(remPool, exFCost))) {
        const curDist = oppPublic ? Math.abs(myPos - oppPublic.pos) : 1;
        const inRange = isEffectivelyInRange(exCard, curDist, myBoostMods, myCharacterKey, myExceeded);
        if (inRange && (hand.length >= 2 || (oppPublic && oppPublic.life <= 10))) {
          return { selection: { type: 'ex_charged', uid2: matchingHand.uid }, displayCard: exCard, scores: null };
        }
      }
    }
    return { selection: { type: 'charged' }, displayCard: ch, scores: null };
  }
  if (!coachDeterministic && !forcedKey && typeof NativeCpuAI !== 'undefined' && NativeCpuAI.isModernActive() && meFull && oppPublic && !activeReadingKey) {
    const snap = NativeCpuAI.decisionSnapshot(meFull, oppPublic, false, {
      turnNumber,
      seed: Math.floor(rng() * 0x7fffffff),
      activePlayer: iAmInitiator ? 'actor' : 'opponent',
    });
    const nativeStrike = iAmInitiator ? NativeCpuAI.chooseStrikeAction(snap) : NativeCpuAI.chooseDefenseAction(snap);
    if (nativeStrike) {
      const sel = NativeCpuAI.resolveNativeStrikeToEngineSelection(nativeStrike, meFull);
      if (sel) {
        if (sel.type === 'wildswing') return { selection: sel, displayCard: null, scores: null };
        const chosenCard = hand.find(c => c.uid === (sel.uid || sel.uid1));
        if (chosenCard) {
          const myCharDef = myCharacterKey && CHARACTERS[myCharacterKey];
          const gaugeFree = !!(myCharDef && myCharDef.gaugeCostsFree && myCharDef.gaugeCostsFree({ exceeded: myExceeded }));
          const secondCard = sel.type === 'ex' ? hand.find(c => c.uid === sel.uid2) : null;
          const displayCard = sel.type === 'ex' && buildExCardFn
            ? buildExCardFn(chosenCard, secondCard)
            : chosenCard;
          const baseGCost = effectiveUltraGaugeCost(displayCard, myCharacterKey, myExceeded, meFull && meFull.overdrive, hand.length);
          const finalGCost = displayCard && displayCard.type === 'ultra' && !gaugeFree
            ? (baseGCost + (displayCard.isEX && displayCard.exExtraGaugeCost ? displayCard.exExtraGaugeCost : 0))
            : 0;
          const fCost = (displayCard && displayCard.forceCost) || 0;
          const forcePool = meFull ? [...(meFull.hand || []), ...(meFull.gauge || [])] : hand;
          const remPool = forcePool.filter(x => x.uid !== chosenCard.uid && (!secondCard || x.uid !== secondCard.uid));
          if (finalGCost <= myGaugeCount && (fCost === 0 || canPayExactForce(remPool, fCost))) {
            return { selection: sel, displayCard, scores: null };
          }
        }
      }
    }
  }
  const forcePool = meFull ? [...(meFull.hand || []), ...(meFull.gauge || [])] : null;
  let candidates = buildStrikeCandidates(hand, buildExCardFn, myGaugeCount, myCharacterKey, myExceeded, forcePool, meFull && meFull.overdrive);
  if (forcedKey) {
    const forcedCands = candidates.filter(c => {
      const dc = c.displayCard;
      const baseKey = (dc && dc._baseCard && dc._baseCard.key) || (dc && dc.key);
      return baseKey === forcedKey;
    });
    if (forcedCands.length > 0) candidates = forcedCands;
  }

  if (candidates.length === 0) {
    return { selection: { type: 'wildswing' }, displayCard: null, scores: [] };
  }

  if (randomness >= 1.0 && rng() < randomness) {
    const pool = [...candidates.map(c => c.selection), { type: 'wildswing' }];
    const selection = pool[Math.floor(rng() * pool.length)];
    return { selection, displayCard: null, scores: null };
  }

  const mb = myBoostMods || boostModsFromKeys([]);
  const ob = boostModsFromKeys(oppPublic.boostKeys);
  const oppExceeded = !!oppPublic.exceeded;
  const oppCharacterKey = oppPublic.characterKey;
  const oppGaugeCount = (oppPublic.gaugeKeys || []).length;
  const curDist = Math.abs(myPos - oppPublic.pos);

  const effSamples = randomness >= 0.35 ? Math.max(12, Math.floor(samples * 0.5)) : Math.max(16, Math.min(64, samples));
  const myLifeForPriors = meFull && meFull.life != null ? meFull.life : null;
  const answers = buildOpponentAnswerSet(oppPublic, rng, effSamples, 12, oppKnownStrike, activeReadingKey, iAmInitiator, curDist, myLifeForPriors);
  if (!answers.length) {
    let bestIdx = 0, best = -Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i].displayCard;
      const v = (isEffectivelyInRange(c, curDist, mb, myCharacterKey, myExceeded) ? 10 : 0) + (c.pow || 0);
      if (v > best) { best = v; bestIdx = i; }
    }
    return { selection: candidates[bestIdx].selection, displayCard: candidates[bestIdx].displayCard, scores: null };
  }

  // ---- the payoff matrix ----
  const eddiePositions = { mine: myEddiePos, theirs: oppPublic.eddiePos != null ? oppPublic.eddiePos : null };
  const eddiePositionsSwapped = { mine: eddiePositions.theirs, theirs: eddiePositions.mine };
  const myLife = meFull && meFull.life != null ? meFull.life : null;
  const oppLife = oppPublic && oppPublic.life != null ? oppPublic.life : null;
  const myDiscardCount = meFull && Array.isArray(meFull.discard) ? meFull.discard.length : 0;
  const oppDiscardCount = oppPublic && Array.isArray(oppPublic.discardKeys) ? oppPublic.discardKeys.length : 0;
  const myOverdrive = meFull && Array.isArray(meFull.overdrive) ? meFull.overdrive : null;
  const oppOverdrive = oppPublic && Array.isArray(oppPublic.overdriveKeys) ? oppPublic.overdriveKeys : null;
  const lifeDiff = (myLife != null && oppLife != null) ? (myLife - oppLife) : 0;
  const myChar = myCharacterKey && CHARACTERS[myCharacterKey];
  const n = candidates.length, m = answers.length;
  const A = [], A_zs = [], B_zs = [];
  for (let i = 0; i < n; i++) {
    let my = candidates[i].displayCard;
    // Joint Face-Up macro evaluation (Sagat / Happy Chaos Steady Aim):
    // When defending (!iAmInitiator), initiator has already set their card, so revealing face-up
    // grants faceUpStatBonus with zero information leakage. When initiating, face-up is preferred
    // if the boosted card's worst-case counter across opponent answers still beats hidden play.
    if (myChar && typeof myChar.faceUpStatBonus === 'function' && (!myChar.canGoFaceUp || myChar.canGoFaceUp(my))) {
      const fuBonus = myChar.faceUpStatBonus({ exceeded: !!myExceeded }, my) || {};
      if (fuBonus.pow || fuBonus.spd || fuBonus.arm || fuBonus.grd || fuBonus.ignoreArmor) {
        const fuCard = Object.assign({}, my, {
          pow: (my.pow || 0) + (fuBonus.pow || 0),
          spd: (my.spd || 0) + (fuBonus.spd || 0),
          arm: (my.arm || 0) + (fuBonus.arm || 0),
          grd: (my.grd || 0) + (fuBonus.grd || 0),
          hooks: fuBonus.ignoreArmor ? Object.assign({}, my.hooks || {}, { ignoreArmor: true }) : my.hooks,
        });
        if (!iAmInitiator) {
          my = fuCard;
          candidates[i].faceUpRecommended = true;
          candidates[i].selection = Object.assign({}, candidates[i].selection, { faceUp: true });
        } else {
          let minFu = Infinity, avgHid = 0;
          for (let j = 0; j < m; j++) {
            const p = answers[j].prior || (1 / m);
            const vHid = evalMatchup({
              myCard: my, myPos, myBoostMods: mb,
              oppCard: answers[j].card, oppPos: oppPublic.pos, oppBoostMods: ob,
              iInitiated: true, myExceeded, oppExceeded,
              myCharacterKey, oppCharacterKey,
              myGaugeCount, oppGaugeCount, eddiePositions,
              myLife, oppLife,
            });
            const vFu = evalMatchup({
              myCard: fuCard, myPos, myBoostMods: mb,
              oppCard: answers[j].card, oppPos: oppPublic.pos, oppBoostMods: ob,
              iInitiated: true, myExceeded, oppExceeded,
              myCharacterKey, oppCharacterKey,
              myGaugeCount, oppGaugeCount, eddiePositions,
              myLife, oppLife,
            });
            avgHid += p * vHid;
            if (vFu < minFu) minFu = vFu;
          }
          if (minFu >= avgHid - 0.15) {
            my = fuCard;
            candidates[i].faceUpRecommended = true;
            candidates[i].selection = Object.assign({}, candidates[i].selection, { faceUp: true });
          }
        }
      }
    }
    const penalty = candidateResourceCost(candidates[i], hand.length, myGaugeCount, myCharacterKey, myExceeded, meFull, lifeDiff);
    const rowA = new Array(m), rowAzs = new Array(m), rowBzs = new Array(m);
    for (let j = 0; j < m; j++) {
      const opp = answers[j].card;
      const myEval = evalMatchup({
        myCard: my, myPos, myBoostMods: mb,
        oppCard: opp, oppPos: oppPublic.pos, oppBoostMods: ob,
        iInitiated: iAmInitiator, myExceeded, oppExceeded,
        myCharacterKey, oppCharacterKey,
        myGaugeCount, oppGaugeCount, eddiePositions,
        myLife, oppLife,
        myHandCount: hand.length, oppHandCount: oppPublic.handCount,
        myDiscardCount, oppDiscardCount,
        myOverdrive, oppOverdrive,
      });
      const oppEval = evalMatchup({
        myCard: opp, myPos: oppPublic.pos, myBoostMods: ob,
        oppCard: my, oppPos: myPos, oppBoostMods: mb,
        iInitiated: !iAmInitiator, oppExceeded, myExceeded,
        myCharacterKey: oppCharacterKey, oppCharacterKey: myCharacterKey,
        myGaugeCount: oppGaugeCount, oppGaugeCount: myGaugeCount, eddiePositions: eddiePositionsSwapped,
        myLife: oppLife, oppLife: myLife,
        myHandCount: oppPublic.handCount, oppHandCount: hand.length,
        myDiscardCount: oppDiscardCount, oppDiscardCount: myDiscardCount,
        myOverdrive: oppOverdrive, oppOverdrive: myOverdrive,
      });
      rowA[j] = myEval - penalty;
      // Antisymmetrized zero-sum game matrix for regret-matching convergence
      const zsExchange = 0.5 * (myEval - oppEval);
      rowAzs[j] = zsExchange - penalty;
      rowBzs[j] = -zsExchange + 0.5 * penalty;
    }
    A.push(rowA); A_zs.push(rowAzs); B_zs.push(rowBzs);
  }

  const priors = answers.map(a => a.prior);
  const availCaps = answers.map(a => a.availCap != null ? a.availCap : 1.0);

  // "Best Best Case" defensive column clamping (Tirankin's rule):
  // When defending against an opponent column j that beats EVERY card in our hand
  // (colMax <= -2.2) and isn't guaranteed (availCap < 0.75), clamp its differential
  // impact in the solver matrix `A_solve` so the AI selects the hand card that dominates
  // the beatable columns rather than compromising into a passive card that loses to everything.
  let A_solve = A_zs;
  if (!iAmInitiator && n > 1 && m > 1) {
    A_solve = A_zs.map(row => row.slice());
    for (let j = 0; j < m; j++) {
      if ((availCaps[j] || 1) >= 0.75) continue;
      let colMax = -Infinity;
      for (let i = 0; i < n; i++) if (A_zs[i][j] > colMax) colMax = A_zs[i][j];
      if (colMax <= -2.2) {
        const floorVal = colMax - 0.35;
        for (let i = 0; i < n; i++) {
          if (A_solve[i][j] < floorVal) A_solve[i][j] = floorVal;
        }
      }
    }
  }

  // Restricted Nash Response (RNR) exploitation weight lambda:
  // Scales from 0 (turn 1) up to 0.25 once opponent has shown >= 2 strikes (attenuated on lower difficulties).
  const tend = oppPublic && oppPublic.tendencies;
  const totalTendStrikes = tend ? ((tend.initiateStrikes || 0) + (tend.defendStrikes || 0)) : 0;
  const baseLambda = totalTendStrikes >= 2 ? Math.min(0.25, 0.06 * totalTendStrikes) : 0;
  const exploitLambda = randomness > 0 ? baseLambda * Math.max(0, 1 - 2 * randomness) : baseLambda;

  const { my: mix, opp: oppMix } = solveMixedStrategy(A_solve, B_zs, priors, 300, availCaps, exploitLambda);

  // Strict row-dominance pruning on solved mix: zero out any candidate row i that is
  // strictly dominated across every opponent column j by another candidate row i'.
  if (n > 1) {
    const dominated = new Uint8Array(n);
    let kept = n;
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < n; k++) {
        if (i === k || dominated[k]) continue;
        let allBetter = true;
        for (let j = 0; j < m; j++) {
          if (A_solve[k][j] <= A_solve[i][j] + 0.05) { allBetter = false; break; }
        }
        if (allBetter && kept > 1) {
          dominated[i] = 1;
          kept--;
          break;
        }
      }
    }
    if (kept < n) {
      let remMass = 0;
      for (let i = 0; i < n; i++) {
        if (dominated[i]) mix[i] = 0;
        else remMass += mix[i];
      }
      if (remMass > 0) {
        for (let i = 0; i < n; i++) mix[i] /= remMass;
      }
    }
  }

  // True un-clamped expected values against `oppMix` for honest Wild Swing & EX-breakpoint comparison
  const scores = A.map(row => row.reduce((s, v, j) => s + v * (oppMix[j] || 0), 0));
  if (hand.length <= 4 && (oppLife == null || oppLife > 6)) {
    const baseScoreByKey = new Map();
    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      if (cand.selection && cand.selection.type === 'hand' && cand.displayCard) {
        const k = cand.displayCard.key;
        if (!baseScoreByKey.has(k) || scores[i] > baseScoreByKey.get(k)) baseScoreByKey.set(k, scores[i]);
      }
    }
    let adjustedMix = false;
    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      if (cand.selection && cand.selection.type === 'ex' && cand.displayCard) {
        const baseKey = (cand.displayCard._baseCard && cand.displayCard._baseCard.key) || cand.displayCard.key;
        const baseScore = baseScoreByKey.get(baseKey);
        if (baseScore != null && baseScore >= 0.8 && (scores[i] - baseScore) < 0.35) {
          scores[i] -= 0.40;
          if (mix[i] > 0) { mix[i] *= 0.35; adjustedMix = true; }
        }
      }
    }
    if (adjustedMix) {
      const rem = mix.reduce((s, v) => s + v, 0);
      if (rem > 0) for (let i = 0; i < mix.length; i++) mix[i] /= rem;
    }
  }
  const bestScore = scores.length ? Math.max(...scores) : -Infinity;

  // ---- Wild Swing as a real option, not a desperation dice roll ----
  const knownTopKey = (meFull && Array.isArray(meFull.knownDeckTop) && meFull.knownDeckTop.length > 0)
    ? meFull.knownDeckTop[meFull.knownDeckTop.length - 1]
    : null;
  const knownTopCard = knownTopKey ? cardByKey(myCharacterKey, knownTopKey) : null;
  const meDeckArr = meFull && Array.isArray(meFull.deck) ? meFull.deck : null;
  const meReshuffled = !!(meFull && meFull.reshuffleUsed);
  const wsValue = wildSwingExpectedValue({
    myCharacterKey, myPos, mb, answers, oppMix, oppPublic, ob, iAmInitiator, myExceeded,
    oppExceeded, myGaugeCount, eddiePositions,
    meDeck: meDeckArr,
    knownTopCard,
    meReshuffleUsed: meReshuffled,
    meOverdrive: meFull && meFull.overdrive,
    myHandSize: hand.length,
    rng,
  });
  let takeLMargin;
  if (!iAmInitiator) {
    takeLMargin = 0.25;
    if (ob.hasOwnContinuousBoost && bestScore < -1.5) takeLMargin = 0.05;
    else if (hand.length <= 3 && bestScore < -1.8 && !(meReshuffled && meDeckArr && meDeckArr.length <= 5)) takeLMargin = 0.10;
    if (oppGaugeCount >= 3 && bestScore < -1.8) takeLMargin = Math.min(takeLMargin, 0.05);
  } else {
    takeLMargin = knownTopCard ? 0.05 : 0.65;
  }
  if (meReshuffled && meDeckArr && meDeckArr.length <= 4) takeLMargin += 1.2;

  // Bounded-rationality Quantal Response Softmax when 0 < randomness < 1 (Warrior / Student)
  if (randomness > 0 && randomness < 1.0) {
    const qrePool = candidates.map((c, idx) => ({ idx, score: scores[idx] }));
    qrePool.push({ idx: -1, score: wsValue - takeLMargin });
    const picked = sampleQuantalSoftmax(qrePool, item => item.score, randomness, rng);
    if (!picked || picked.idx === -1) {
      return { selection: { type: 'wildswing' }, displayCard: null, scores, wsValue, candidates };
    }
    return {
      selection: candidates[picked.idx].selection,
      displayCard: candidates[picked.idx].displayCard,
      scores,
      wsValue,
      candidates,
    };
  }

  const buildCoachMath = (chosenIdx) => {
    if (!includeMath) return null;
    const isWs = chosenIdx < 0;
    const chosenCand = isWs ? null : candidates[chosenIdx];
    const myCard = chosenCand ? chosenCand.displayCard : null;
    const weightedOpp = answers.map((ans, j) => ({
      j,
      card: ans.card,
      prob: oppMix[j] != null ? oppMix[j] : (priors[j] || (1 / Math.max(1, m))),
    })).sort((a, b) => b.prob - a.prob);

    let expectedMyDmg = 0, expectedOppDmg = 0, winOrTradeRate = 0, stunOppRate = 0, gotStunnedRate = 0;
    const topMatchups = [];
    if (myCard) {
      let totalProb = 0;
      for (let k = 0; k < weightedOpp.length; k++) {
        const w = weightedOpp[k];
        if (w.prob <= 0.001 && topMatchups.length >= 4) continue;
        const det = evalMatchupDetail({
          myCard, myPos, myBoostMods: mb,
          oppCard: w.card, oppPos: oppPublic.pos, oppBoostMods: ob,
          iInitiated: iAmInitiator, myExceeded, oppExceeded,
          myCharacterKey, oppCharacterKey,
          myGaugeCount, oppGaugeCount, eddiePositions,
          myLife, oppLife,
        });
        const p = w.prob;
        totalProb += p;
        expectedMyDmg += p * (det.myDmg || 0);
        expectedOppDmg += p * (det.oppDmg || 0);
        if (det.oppStunned) stunOppRate += p;
        if (det.myStunned) gotStunnedRate += p;
        if ((det.myDmg || 0) > (det.oppDmg || 0) || (det.oppStunned && !det.myStunned) || ((det.myDmg || 0) === (det.oppDmg || 0) && (det.myDmg || 0) > 0)) {
          winOrTradeRate += p;
        }
        if (topMatchups.length < 4) {
          let outcome = 'Even';
          if (det.oppStunned && !det.myStunned) outcome = 'Stuns opp';
          else if (det.myStunned && !det.oppStunned) outcome = 'Gets stunned';
          else if ((det.myDmg || 0) > (det.oppDmg || 0)) outcome = 'Wins trade';
          else if ((det.oppDmg || 0) > (det.myDmg || 0)) outcome = 'Loses trade';
          else if ((det.myDmg || 0) === 0 && (det.oppDmg || 0) === 0) outcome = 'Whiff / block';
          topMatchups.push({
            oppName: w.card ? w.card.name : 'Unknown',
            oppKey: w.card ? w.card.key : '',
            prob: Number(p.toFixed(3)),
            myDmg: Number((det.myDmg || 0).toFixed(1)),
            oppDmg: Number((det.oppDmg || 0).toFixed(1)),
            myStunned: !!det.myStunned,
            oppStunned: !!det.oppStunned,
            outcome,
            score: Number(((A[chosenIdx] && A[chosenIdx][w.j] != null) ? A[chosenIdx][w.j] : (det.value || 0)).toFixed(2)),
          });
        }
      }
      if (totalProb > 0.001 && totalProb < 0.999) {
        expectedMyDmg /= totalProb;
        expectedOppDmg /= totalProb;
        winOrTradeRate /= totalProb;
        stunOppRate /= totalProb;
        gotStunnedRate /= totalProb;
      }
    } else {
      for (const w of weightedOpp.slice(0, 4)) {
        topMatchups.push({
          oppName: w.card ? w.card.name : 'Unknown',
          oppKey: w.card ? w.card.key : '',
          prob: Number(w.prob.toFixed(3)),
          myDmg: null,
          oppDmg: null,
          myStunned: false,
          oppStunned: false,
          outcome: 'Top-deck flip',
          score: Number((wsValue || 0).toFixed(2)),
        });
      }
    }
    return {
      chosenIdx,
      chosenScore: Number((isWs ? wsValue : scores[chosenIdx]).toFixed(2)),
      bestScore: Number(bestScore.toFixed(2)),
      wsValue: Number(wsValue.toFixed(2)),
      takeLMargin: Number(takeLMargin.toFixed(2)),
      mixWeight: (!isWs && mix[chosenIdx] != null) ? Number(mix[chosenIdx].toFixed(3)) : null,
      expectedMyDmg: myCard ? Number(expectedMyDmg.toFixed(1)) : null,
      expectedOppDmg: myCard ? Number(expectedOppDmg.toFixed(1)) : null,
      winOrTradeRate: myCard ? Number(winOrTradeRate.toFixed(3)) : null,
      stunOppRate: myCard ? Number(stunOppRate.toFixed(3)) : null,
      gotStunnedRate: myCard ? Number(gotStunnedRate.toFixed(3)) : null,
      topMatchups,
      forcedKey: forcedKey || null,
      oppKnownStrikeName: oppKnownStrike ? oppKnownStrike.name : null,
    };
  };

  if (!forcedKey && wsValue > bestScore + takeLMargin) {
    return { selection: { type: 'wildswing' }, displayCard: null, scores, wsValue, candidates, takeLMargin, coachMath: buildCoachMath(-1) };
  }
  let chosenIdx = 0;
  if (coachDeterministic) {
    let bestIdx = 0;
    for (let i = 1; i < candidates.length; i++) {
      const sCur = scores[i], sBest = scores[bestIdx];
      if (sCur > sBest + 1e-6) {
        bestIdx = i;
      } else if (Math.abs(sCur - sBest) <= 1e-6) {
        const mCur = mix[i] || 0, mBest = mix[bestIdx] || 0;
        if (mCur > mBest + 1e-6) bestIdx = i;
        else if (Math.abs(mCur - mBest) <= 1e-6) {
          const cCur = candidates[i].displayCard || {}, cBest = candidates[bestIdx].displayCard || {};
          if ((cCur.pow || 0) !== (cBest.pow || 0)) {
            if ((cCur.pow || 0) > (cBest.pow || 0)) bestIdx = i;
          } else if ((cCur.spd || 0) !== (cBest.spd || 0)) {
            if ((cCur.spd || 0) > (cBest.spd || 0)) bestIdx = i;
          } else if (String(cCur.key || '') < String(cBest.key || '')) {
            bestIdx = i;
          }
        }
      }
    }
    chosenIdx = bestIdx;
  } else {
    let r = rng();
    chosenIdx = mix.length - 1;
    for (let i = 0; i < mix.length; i++) { r -= mix[i]; if (r <= 0) { chosenIdx = i; break; } }
    if (chosenIdx < 0 || chosenIdx >= candidates.length) chosenIdx = 0;
  }
  return { selection: candidates[chosenIdx].selection, displayCard: candidates[chosenIdx].displayCard, scores, wsValue, candidates, takeLMargin, coachMath: buildCoachMath(chosenIdx) };
}

// Resolve a yielded strike-resolution request for the AI (Grasp push, Block Force spend,
// Hadoken recycle). Only ever sees the request's own numeric fields — never a hand array.
// `randomness` (see AI_DIFFICULTIES): with that probability, answer with a random legal
// value instead of the heuristic one.
// How good a resulting distance is: how much of my hand reaches from there, net of how
// much of the opponent's plausible hand reaches me. The same question bestMoveTarget
// answers for the paid Move action — the machinery already existed, it just was never
// called from the strike-resolution answers.
function graspPositionScore(ctx, dist, nextMyPos = null, nextOppPos = null) {
  const hand = ctx.hand || [];
  const chKey = ctx.characterKey || null;
  const exceeded = !!ctx.myExceeded;
  const oppChKey = ctx.oppPublic && ctx.oppPublic.characterKey;
  const oppExc = !!(ctx.oppPublic && ctx.oppPublic.exceeded);
  const mine = hand.length ? hand.filter(c => isEffectivelyInRange(c, dist, ctx.boostMods, chKey, exceeded)).length / hand.length : 0;
  let theirs = 0;
  if (ctx.oppHandSample && ctx.oppHandSample.length) {
    theirs = ctx.oppHandSample.filter(c => isEffectivelyInRange(c, dist, ctx.oppBoostMods, oppChKey, oppExc)).length / ctx.oppHandSample.length;
  }
  let score = mine - 0.5 * theirs;
  if (nextOppPos != null && (nextOppPos === 0 || nextOppPos === BOARD_SIZE - 1)) {
    const prox = dist <= 2 ? 0.30 : (dist === 3 ? 0.16 : 0.06);
    const hasCornerPayoff = hand.some(c => cornerPayoffAmount(c) > 0);
    score += prox + (hasCornerPayoff ? 0.25 : 0);
  }
  if (nextMyPos != null && (nextMyPos === 0 || nextMyPos === BOARD_SIZE - 1)) {
    const prox = dist <= 2 ? 0.28 : 0.10;
    score -= prox;
  }
  return score;
}
function bestGraspAmount(ctx, direction, min, max, request = null) {
  if (!ctx || !ctx.hand || ctx.dist == null) return max;
  let best = null;
  const has1D = ctx.myPos != null && ctx.oppPos != null;
  const edgeBurn = (request && request.edgePushDamage != null)
    ? request.edgePushDamage
    : ((ctx.characterKey && CHARACTERS[ctx.characterKey] && CHARACTERS[ctx.characterKey].edgePushLifeLoss) || 0);
  const thenPush = (request && request.thenPush) ? request.thenPush : 0;
  for (let amount = min; amount <= max; amount++) {
    let d, endOpp = null, triggersEdge = false;
    if (has1D && typeof Engine !== 'undefined' && Engine.simulateMovementPath) {
      const mode = direction === 'retreat' ? 'retreat' : 'close';
      if (direction === 'retreat') {
        const dirSign = ctx.oppPos >= ctx.myPos ? 1 : -1;
        const rawPos = ctx.oppPos + dirSign * amount;
        if (rawPos < 0 || rawPos > BOARD_SIZE - 1) triggersEdge = true;
        endOpp = Math.max(0, Math.min(BOARD_SIZE - 1, rawPos));
      } else {
        endOpp = Engine.simulateMovementPath(ctx.oppPos, ctx.myPos, amount, mode, { blocksPassThrough: !thenPush }).endSpace;
      }
      if (thenPush > 0) {
        const postDir = endOpp >= ctx.myPos ? 1 : -1;
        const rawAfter = endOpp + postDir * thenPush;
        if (rawAfter < 0 || rawAfter > BOARD_SIZE - 1) triggersEdge = true;
        endOpp = Math.max(0, Math.min(BOARD_SIZE - 1, rawAfter));
      }
      d = Math.abs(ctx.myPos - endOpp);
    } else if (has1D) {
      const dirSign = ctx.oppPos >= ctx.myPos ? 1 : -1;
      if (direction === 'retreat') {
        const rawPos = ctx.oppPos + dirSign * amount;
        if (rawPos < 0 || rawPos > BOARD_SIZE - 1) triggersEdge = true;
        endOpp = Math.max(0, Math.min(BOARD_SIZE - 1, rawPos));
      } else {
        endOpp = Math.max(0, Math.min(BOARD_SIZE - 1, ctx.oppPos - dirSign * Math.min(amount, Math.max(0, ctx.dist - 1))));
      }
      if (thenPush > 0) {
        const postDir = endOpp >= ctx.myPos ? 1 : -1;
        const rawAfter = endOpp + postDir * thenPush;
        if (rawAfter < 0 || rawAfter > BOARD_SIZE - 1) triggersEdge = true;
        endOpp = Math.max(0, Math.min(BOARD_SIZE - 1, rawAfter));
      }
      d = Math.abs(ctx.myPos - endOpp);
    } else {
      d = direction === 'retreat'
        ? Math.min(BOARD_SIZE - 1, ctx.dist + amount)
        : Math.max(1, ctx.dist - amount);
      if (thenPush > 0) d = Math.min(BOARD_SIZE - 1, d + thenPush);
    }
    let score = graspPositionScore(ctx, d, has1D ? ctx.myPos : null, endOpp);
    if (triggersEdge && edgeBurn > 0) {
      score += edgeBurn * 0.95 + (ctx.oppLife != null && ctx.oppLife <= edgeBurn ? 10000 : 0);
    }
    if (!best || score > best.score) best = { score, amount };
  }
  return best.amount;
}

// `ctx` (optional) turns strike-resolution prompts into board-aware decisions:
//   { hand, gauge, dist, myPos, oppPos, boostMods, characterKey, oppPublic, myExceeded, myLife, oppLife, lethalEmergency }
function resolveAIStrikeRequest(request, rng, randomness = 0, ctx = null) {
  if (rng() < randomness) {
    if (request.type === 'grasp_move') {
      const min = request.min != null ? request.min : 1, max = request.max != null ? request.max : 2;
      const amount = min + Math.floor(rng() * (max - min + 1));
      const direction = request.forceDirection || (rng() < 0.5 ? 'advance' : 'retreat');
      return { amount, direction };
    }
    if (request.type === 'block_force') return request.ignoreArmor ? 0 : Math.floor(rng() * (request.maxForce + 1));
    if (request.type === 'hadoken_recycle') return request.discardCount === 0 ? false : rng() < 0.5;
    if (request.type === 'sustain_choice') return rng() < 0.5;
    if (request.type === 'optional_gauge_spend') return rng() < 0.5;
    if (request.type === 'optional_retreat') return rng() < 0.5;
    if (request.type === 'sustain_choice_paid') return rng() < 0.5;
    if (request.type === 'optional_force_spend_pow') return Math.floor(rng() * (request.max + 1));
    if (request.type === 'scorpion_exceed_pull_choice') return { uids: [] };
    if (request.type === 'raiden_exceed_push_choice') return { uids: [] };
    if (request.type === 'ice_ball_cleanup_boost_choice') return rng() < 0.5;
    if (request.type === 'optional_kunai_spend') return Math.floor(rng() * (request.max + 1));
    if (request.type === 'may_exceed_choice') return rng() < 0.5;
    if (request.type === 'named_choice_effect') {
      const opts = request.options || [];
      return opts.length ? opts[Math.floor(rng() * opts.length)].key : null;
    }
    if (request.type === 'place_eddie') {
      return chooseEddieSpace({ ...request, rng, randomness: 1 });
    }
    if (request.type === 'self_move') {
      const spaces = Array.isArray(request.spaces) ? request.spaces : [];
      return spaces.length ? spaces[Math.floor(rng() * spaces.length)] : (request.defaultSpace ?? null);
    }
    if (request.type === 'gauge_spend_scaling') {
      return Math.floor(rng() * ((request.max || 0) + 1));
    }
    if (request.type === 'wind_enhanced_choice' || request.type === 'altair_consume_whirlwind') {
      return rng() < 0.5;
    }
    if (request.type === 'place_whirlwind') {
      const valid = Array.isArray(request.validSpaces) ? request.validSpaces : [];
      return valid.length ? valid[Math.floor(rng() * valid.length)] : 0;
    }
    if (request.type === 'zone_card_pick') {
      const pool = Array.isArray(request.cards) ? request.cards : [];
      if (pool.length === 0) return [];
      const count = Math.max(1, request.count || 1);
      return pool.slice(0, count).map(c => c.uid);
    }
    if (request.type === 'nested_attack_select') {
      const cands = Array.isArray(request.cards) ? request.cards : [];
      return cands.length ? cands[Math.floor(rng() * cands.length)].uid : null;
    }
    return null;
  }
  if (request.type === 'grasp_move') {
    const max = request.max != null ? request.max : 2;
    const min = request.min != null ? request.min : 1;
    if (request.forceDirection) {
      return { amount: bestGraspAmount(ctx, request.forceDirection, min, max, request), direction: request.forceDirection };
    }
    if (!ctx || !ctx.hand || ctx.dist == null) {
      return { amount: max, direction: 'retreat' };
    }
    let best = null;
    const has1D = ctx.myPos != null && ctx.oppPos != null;
    const edgeBurn = (request.edgePushDamage != null)
      ? request.edgePushDamage
      : ((ctx.characterKey && CHARACTERS[ctx.characterKey] && CHARACTERS[ctx.characterKey].edgePushLifeLoss) || 0);
    for (const direction of ['advance', 'retreat']) {
      for (let amount = min; amount <= max; amount++) {
        let d, endOpp = null, triggersEdge = false;
        if (has1D && typeof Engine !== 'undefined' && Engine.simulateMovementPath) {
          const mode = direction === 'retreat' ? 'retreat' : 'close';
          if (direction === 'retreat') {
            const dirSign = ctx.oppPos >= ctx.myPos ? 1 : -1;
            const rawPos = ctx.oppPos + dirSign * amount;
            if (rawPos < 0 || rawPos > BOARD_SIZE - 1) triggersEdge = true;
            endOpp = Math.max(0, Math.min(BOARD_SIZE - 1, rawPos));
          } else {
            endOpp = Engine.simulateMovementPath(ctx.oppPos, ctx.myPos, amount, mode, { blocksPassThrough: true }).endSpace;
          }
          d = Math.abs(ctx.myPos - endOpp);
        } else if (has1D) {
          const dirSign = ctx.oppPos >= ctx.myPos ? 1 : -1;
          if (direction === 'retreat') {
            const rawPos = ctx.oppPos + dirSign * amount;
            if (rawPos < 0 || rawPos > BOARD_SIZE - 1) triggersEdge = true;
            endOpp = Math.max(0, Math.min(BOARD_SIZE - 1, rawPos));
          } else {
            endOpp = Math.max(0, Math.min(BOARD_SIZE - 1, ctx.oppPos - dirSign * Math.min(amount, Math.max(0, ctx.dist - 1))));
          }
          d = Math.abs(ctx.myPos - endOpp);
        } else {
          d = direction === 'retreat'
            ? Math.min(BOARD_SIZE - 1, ctx.dist + amount)
            : Math.max(1, ctx.dist - amount);
        }
        let score = graspPositionScore(ctx, d, has1D ? ctx.myPos : null, endOpp);
        if (triggersEdge && edgeBurn > 0) {
          score += edgeBurn * 0.95 + (ctx.oppLife != null && ctx.oppLife <= edgeBurn ? 10000 : 0);
        }
        if (!best || score > best.score) best = { score, amount, direction };
      }
    }
    return { amount: best.amount, direction: best.direction };
  }
  if (request.type === 'wind_enhanced_choice') {
    return !!request.hasCritical;
  }
  if (request.type === 'place_whirlwind') {
    const valid = Array.isArray(request.validSpaces) ? request.validSpaces : [];
    if (valid.length === 0) return 0;
    if (ctx && ctx.myPos != null && request.opponentPos != null) {
      const preferred = request.opponentPos >= ctx.myPos ? ctx.myPos + 1 : ctx.myPos - 1;
      if (valid.includes(preferred)) return preferred;
    }
    return valid[Math.floor(valid.length / 2)];
  }
  if (request.type === 'altair_consume_whirlwind') {
    return true;
  }
  if (request.type === 'gauge_spend_scaling') {
    const gaugeCount = ctx && ctx.gaugeCount != null ? ctx.gaugeCount : (ctx && ctx.gauge ? ctx.gauge.length : 0);
    const maxSpend = Math.max(0, Math.min(Number(request.max) || 0, gaugeCount));
    if (maxSpend <= 0) return 0;
    const oppPublic = ctx && ctx.oppPublic ? ctx.oppPublic : null;
    if (request.effect === 'pull') {
      const oppMoveImm = !!(oppPublic && Array.isArray(oppPublic.boostKeys) && oppPublic.boostKeys.some(k => {
        const c = _cardByKeyMap.get(k);
        return !!(c && c.boost && c.boost.movementImmune);
      }));
      if (oppMoveImm) return 0;
    } else if (request.effect === 'close' || request.effect === 'advance') {
      const selfLocked = !!(oppPublic && Array.isArray(oppPublic.boostKeys) && oppPublic.boostKeys.some(k => {
        const c = _cardByKeyMap.get(k);
        return !!(c && c.boost && c.boost.opponentCannotMove);
      }));
      if (selfLocked) return 0;
    }
    const cardDef = request.cardKey ? _cardByKeyMap.get(request.cardKey) : null;
    const cardRange = cardDef && Array.isArray(cardDef.range) ? cardDef.range : null;
    if (!cardRange) return 0;
    const rangeMaxBonus = (ctx && ctx.boostMods && ctx.boostMods.rangeMaxBonus) || 0;
    const minR = cardRange[0];
    const maxR = cardRange[1] + rangeMaxBonus;
    const curDist = (ctx && ctx.dist != null) ? ctx.dist : (ctx && ctx.myPos != null && ctx.oppPos != null ? Math.abs(ctx.myPos - ctx.oppPos) : 3);
    const perGauge = Math.max(1, Number(request.perGauge) || 1);
    const powPerGauge = Math.max(0, Number(request.powPerGauge) || 0);
    const oppLife = (ctx && ctx.oppLife != null) ? ctx.oppLife : (oppPublic && oppPublic.life != null ? oppPublic.life : 30);
    if (curDist >= minR && curDist <= maxR) {
      if (powPerGauge > 0 && cardDef && (cardDef.pow || 0) < oppLife) {
        for (let s = 1; s <= maxSpend; s++) {
          const moveAmt = s * perGauge;
          const postDist = request.effect === 'advance'
            ? (moveAmt < curDist ? curDist - moveAmt : Math.max(1, 1 + moveAmt - curDist))
            : Math.max(1, curDist - moveAmt);
          if (postDist >= minR && postDist <= maxR && (cardDef.pow || 0) + s * powPerGauge >= oppLife) {
            return s;
          }
        }
      }
      return 0;
    }
    for (let s = 1; s <= maxSpend; s++) {
      const moveAmt = s * perGauge;
      const postDist = request.effect === 'advance'
        ? (moveAmt < curDist ? curDist - moveAmt : Math.max(1, 1 + moveAmt - curDist))
        : Math.max(1, curDist - moveAmt);
      if (postDist >= minR && postDist <= maxR) return s;
    }
    return 0;
  }
  if (request.type === 'block_force') {
    if (request.ignoreArmor) return 0;
    const rawDmg = Math.max(0, request.attackerPow - request.defenderArmBase);
    const myLife = ctx && ctx.myLife != null ? ctx.myLife : 30;
    const toSurvive = rawDmg >= myLife ? Math.ceil((rawDmg - myLife + 1) / 2) : 0;
    const toAvoidStun = Math.max(0, Math.ceil((request.attackerPow - request.defenderArmBase - request.defenderGuard) / 2));
    const toZeroDamage = Math.max(0, Math.ceil(rawDmg / 2));
    const HAND_RESERVE = (ctx && ctx.lethalEmergency) ? 0 : 2;
    const cap = Math.max(0, request.maxForce - HAND_RESERVE);
    // Prioritize preventing lethal and preventing Stun (so Block still activates + draws).
    const essential = Math.max(toSurvive, toAvoidStun);
    if (essential > 0) {
      // Even if hand is tight, pay to survive or avoid Stun if affordable within 1 card reserve.
      const tightCap = Math.max(cap, Math.max(0, request.maxForce - (ctx && ctx.lethalEmergency ? 0 : 1)));
      if (toSurvive <= request.maxForce && toSurvive > 0 && toAvoidStun > request.maxForce) return toSurvive;
      return Math.min(essential, tightCap);
    }
    // Stun & lethal are already avoided at 0 Force: do NOT dump cards just for minor chip damage.
    // Only spend 1 surplus Force if hand is overflowing (maxForce >= 6) to absorb 4+ remaining damage.
    if (request.maxForce >= 6 && rawDmg >= 4 && toZeroDamage >= 2) {
      return 1;
    }
    return 0;
  }
  if (request.type === 'hadoken_recycle') {
    if (request.discardCount === 0) return false;
    // Don't recycle Hadoken back on top of deck if hand already holds 2+ copies at close range.
    if (ctx && Array.isArray(ctx.hand) && request.cardKey) {
      const sameInHand = ctx.hand.filter(c => c && c.key === request.cardKey).length;
      if (sameInHand >= 2 && (ctx.dist != null && ctx.dist <= 2) && (ctx.deckCount || 0) >= 4) {
        return false;
      }
    }
    return true;
  }
  if (request.type === 'sustain_choice') {
    const cardDef = request.cardKey
      ? _cardByKeyMap.get(request.cardKey)
      : (request.cardName ? Array.from(_cardByKeyMap.values()).find(c => c.name === request.cardName) : null);
    if (cardDef && ctx && Array.isArray(ctx.hand) && ctx.dist != null) {
      const sVal = scoreBoostCardContextual(cardDef, {
        hand: ctx.hand,
        dist: ctx.dist,
        oppBoostsInPlay: (ctx.oppPublic && ctx.oppPublic.boostKeys) || [],
        oppPublic: ctx.oppPublic || null,
        boostMods: ctx.boostMods || null,
        myCharacterKey: ctx.characterKey || null,
        myExceeded: !!ctx.myExceeded,
      });
      return sVal > 0.05;
    }
    return true;
  }
  if (request.type === 'optional_gauge_spend') {
    // Protect Exceed Gauge reserve unless we are already Exceeded, close to lethal,
    // or have excess Gauge beyond Exceed threshold.
    if (ctx && ctx.gaugeCount != null && !ctx.myExceeded && ctx.exceedCost != null) {
      const oppLow = ctx.oppLife != null && ctx.oppLife <= 9;
      if (ctx.gaugeCount - (request.amount || 1) < ctx.exceedCost && !oppLow && !ctx.lethalEmergency) {
        return false;
      }
    }
    return true;
  }
  if (request.type === 'optional_retreat') {
    if (ctx && ctx.hand && ctx.dist != null) {
      return graspPositionScore(ctx, Math.min(BOARD_SIZE - 1, ctx.dist + 1)) >= graspPositionScore(ctx, ctx.dist);
    }
    return true;
  }
  if (request.type === 'sustain_choice_paid') {
    const cost = request.cost || 1;
    if (request.currency === 'gauge') {
      const gaugeCount = ctx && ctx.gauge ? ctx.gauge.length : (ctx && ctx.gaugeCount != null ? ctx.gaugeCount : 0);
      if (gaugeCount < cost) return false;
      const oppLow = ctx && ctx.oppLife != null && ctx.oppLife <= 9;
      if (ctx && !ctx.myExceeded && ctx.exceedCost != null && gaugeCount - cost < ctx.exceedCost && !oppLow && !ctx.lethalEmergency) {
        return false;
      }
      return true;
    }
    if (ctx && (ctx.hand || ctx.gauge)) {
      const totalForce = [...(ctx.hand || []), ...(ctx.gauge || [])].reduce((s, c) => s + planForceValueOf(c), 0);
      if (totalForce - cost < 1 && !ctx.lethalEmergency) return false;
      const cardDef = request.cardName ? Array.from(_cardByKeyMap.values()).find(c => c.name === request.cardName) : null;
      if (cardDef && scoreBoostCard(cardDef) < cost * 0.7 && !ctx.lethalEmergency) return false;
    }
    return true;
  }
  if (request.type === 'optional_kunai_spend') {
    const max = request.max || 0;
    if (max <= 0) return 0;
    if (request.timing === 'before') {
      const dist = request.dist != null ? request.dist : (ctx && ctx.dist != null ? ctx.dist : 1);
      const minR = request.cardRange ? request.cardRange[0] : 1;
      const maxR = request.cardRange ? request.cardRange[1] : 1;
      const rangePer = request.rangeMaxPer || 0;
      let minForRange = 0;
      if (dist < minR) return 0;
      if (dist > maxR) {
        if (rangePer <= 0 || dist > maxR + max * rangePer) return 0;
        minForRange = Math.ceil((dist - maxR) / rangePer);
      }
      const powPer = request.powPer || 0;
      if (powPer <= 0) return minForRange;
      const curPow = request.currentPow || 0;
      const defArm = request.defenderArm || 0;
      const defGrd = request.defenderGrd || 0;
      const defLife = request.defenderLife || 30;
      const stunImmune = !!request.defenderStunImmune;
      let best = minForRange;
      let bestNet = -Infinity;
      for (let k = minForRange; k <= max; k++) {
        const dmg = Math.max(0, curPow + k * powPer - defArm);
        const lethal = dmg >= defLife ? 100 : 0;
        const stun = (request.isFirstActivation && !stunImmune && dmg > defGrd) ? 2.5 : 0;
        const net = lethal + stun + Math.min(dmg, defLife) * 1.0 - k * 0.55;
        if (net > bestNet + 1e-9) { bestNet = net; best = k; }
      }
      return best;
    }
    if (request.timing === 'hit') {
      if (request.defenderLife != null && request.defenderLife <= 0) return 0;
      if (request.grantsAdvantage) return 1;
      if (request.lifeLossPer && request.lifeLossPer > 0) {
        const defLife = request.defenderLife != null ? request.defenderLife : 30;
        const needLethal = Math.ceil(defLife / request.lifeLossPer);
        if (needLethal <= max) return needLethal;
        return max;
      }
    }
    return 0;
  }
  if (request.type === 'scorpion_exceed_pull_choice') {
    if (request.defenderImmune) return { uids: [] };
    const pullAmt = request.pullAmount || 1;
    const curDist = request.dist != null ? request.dist : (ctx && ctx.dist != null ? ctx.dist : 3);
    const cr = Array.isArray(request.cardRange) ? request.cardRange : null;
    if (!cr) return { uids: [] };
    const inNow = curDist >= cr[0] && curDist <= cr[1];
    const pulled = Math.max(1, curDist - pullAmt);
    const inAfter = pulled >= cr[0] && pulled <= cr[1];
    return (!inNow && inAfter) ? true : { uids: [] };
  }
  if (request.type === 'raiden_exceed_push_choice') {
    const pushAmt = request.pushAmount || 2;
    const defPos = request.defenderPos != null ? request.defenderPos : (ctx && ctx.oppPos != null ? ctx.oppPos : 4);
    const attPos = request.attackerPos != null ? request.attackerPos : (ctx && ctx.myPos != null ? ctx.myPos : 3);
    const dir = attPos <= defPos ? 1 : -1;
    const rawPos = defPos + dir * pushAmt;
    const wallBlocked = rawPos < 0 || rawPos > BOARD_SIZE - 1;
    const cannotFullPush = !!request.defenderImmune || wallBlocked;
    const shortBurn = !request.shortPushTriggered && cannotFullPush ? (request.shortPushDamage || 2) : 0;
    const handCount = (ctx && ctx.hand ? ctx.hand.length : (request.hand ? request.hand.length : 0));
    if (shortBurn > 0) {
      if ((request.defenderLife || 30) <= shortBurn) return true;
      if (handCount >= 2 || (request.gauge && request.gauge.length >= 1)) return true;
    }
    const clampedPos = Math.max(0, Math.min(BOARD_SIZE - 1, rawPos));
    const hitsEdge = clampedPos === 0 || clampedPos === BOARD_SIZE - 1;
    const hasBolt = !!(ctx && ctx.hand && ctx.hand.some(c => c.key === 'raiden_lightning_bolt'));
    if (hitsEdge && hasBolt && handCount >= 3) return true;
    return { uids: [] };
  }
  if (request.type === 'ice_ball_cleanup_boost_choice') {
    const gc = (ctx && ctx.gaugeCount != null) ? ctx.gaugeCount : 0;
    const exceedCost = (ctx && ctx.exceedCost != null) ? ctx.exceedCost : 3;
    if (ctx && !ctx.myExceeded && gc === exceedCost - 1 && (ctx.oppLife || 30) <= 10) return false;
    return true;
  }
  if (request.type === 'optional_force_spend_pow') {
    if (request.timing === 'before' && request.inRange === false) return 0;
    // Threshold-aware spend (Temple Massage, Thunder Knuckle, Slashy Slashy!, Hundred Hand Slap):
    // pay to reach Lethal, Stun, or Edge of the Dohyo wall burn; avoid burning Force for minor chip damage.
    if (ctx && (ctx.hand || ctx.gauge)) {
      const handForce = (ctx.hand || []).reduce((s, c) => s + planForceValueOf(c), 0);
      const gaugeForce = (ctx.gauge || []).reduce((s, c) => s + planForceValueOf(c), 0);
      const totalForce = handForce + gaugeForce;
      const powPerForce = request.powPerForce || 1;
      const pushPerForce = request.pushPerForce || 0;
      const edgeBurn = (pushPerForce > 0 && request.edgePushDamage) ? request.edgePushDamage : 0;
      const curPow = request.currentPow != null ? request.currentPow : (ctx.cardPow || 0);
      const defArm = request.defenderArm || 0;
      const defGrd = request.defenderGrd != null ? request.defenderGrd : 4;
      const defLife = request.defenderLife != null ? request.defenderLife : (ctx.oppLife != null ? ctx.oppLife : 30);

      const has1D = ctx.myPos != null && ctx.oppPos != null && edgeBurn > 0;
      const dirSign = has1D ? (ctx.oppPos >= ctx.myPos ? 1 : -1) : 1;
      const edgeBurnFor = (f) => {
        if (!has1D) return 0;
        const raw = ctx.oppPos + dirSign * (1 + f * pushPerForce);
        return (raw < 0 || raw > BOARD_SIZE - 1) ? edgeBurn : 0;
      };
      const baseEdgeBurn = edgeBurnFor(0);

      let needLethal = Infinity;
      for (let f = 0; f <= request.max; f++) {
        const dmg = Math.max(0, curPow + f * powPerForce - defArm) + edgeBurnFor(f);
        if (dmg >= defLife) { needLethal = f; break; }
      }
      const oppLow = ctx.lethalEmergency || needLethal <= request.max || defLife <= 6;
      const reserve = oppLow ? 0 : 2;
      const maxAffordable = Math.max(0, Math.min(request.max, totalForce - reserve));

      if (needLethal <= Math.min(request.max, totalForce)) {
        return Math.max(0, needLethal);
      }
      const canStun = !request.defenderStunImmune && request.isFirstActivation !== false && curPow > 0;
      if (canStun) {
        const curDmg = Math.max(0, curPow - defArm);
        if (curDmg <= defGrd) {
          const needStun = Math.max(0, Math.ceil((defGrd + 1 + defArm - curPow) / powPerForce));
          if (needStun > 0 && needStun <= maxAffordable && needStun <= 3) {
            return needStun;
          }
        }
      }
      // Hundred Hand Slap: spend minimum Force that unlocks Edge of the Dohyo wall burn (+2 Life loss)
      if (has1D && baseEdgeBurn === 0) {
        for (let f = 1; f <= maxAffordable; f++) {
          if (edgeBurnFor(f) > 0) return f;
        }
      }
      // If neither lethal nor stun is changed, only spend up to 1 Force if hand is near full (>= 6 Force).
      if (handForce >= 6 && maxAffordable >= 1) return 1;
      return curPow > 0 ? 0 : Math.min(maxAffordable, 1);
    }
    return request.max;
  }
  if (request.type === 'self_move') {
    const spaces = Array.isArray(request.spaces) ? request.spaces : [];
    if (spaces.length === 0) return request.defaultSpace ?? null;
    const oppPos = request.opponentPos != null ? request.opponentPos : 4;
    const selfPos = request.selfPos != null ? request.selfPos : 0;
    const range = request.cardRange;
    const prefersCross = !!request.prefersCrossUp;
    let best = request.defaultSpace ?? spaces[0];
    let bestScore = -1e9;
    for (const s of spaces) {
      const d = Math.abs(s - oppPos);
      const crossed = (selfPos < oppPos && s > oppPos) || (selfPos > oppPos && s < oppPos);
      let sc = 0;
      if (request.timing === 'before' && range) {
        if (d >= range[0] && d <= range[1]) sc += 100;
        else sc -= Math.abs(d - range[0]) * 10;
      } else if (request.timing === 'after' || request.timing === 'hit') {
        const isZoner = ctx && ctx.characterKey === 'dhalsim';
        sc += isZoner ? d * 4 : -Math.abs(d - 2) * 3;
      }
      if (prefersCross && crossed) sc += 25;
      if (s === 0 || s === 8) sc -= 3;
      if (sc > bestScore) { bestScore = sc; best = s; }
    }
    return best;
  }
  if (request.type === 'may_exceed_choice') {
    return true;
  }
  if (request.type === 'named_choice_effect') {
    const byKey = {};
    for (const o of request.options) byKey[o.key] = o;
    // Platinum's Cleanup deck reveal: reveal unless deck is at 1 card with no reshuffle left.
    if (request.options.length === 1 && byKey.reveal) {
      if (ctx && ctx.deckCount === 1 && ctx.reshuffleUsed && request.allowDecline) return null;
      return 'reveal';
    }
    // Platinum's Exceed sustain choice: pick highest-ongoing-value Continuous Boost (> 0), or decline.
    if (ctx && Array.isArray(ctx.boostsInPlay) && ctx.boostsInPlay.length > 0 &&
        request.options.every(o => ctx.boostsInPlay.some(b => b && b.card && b.card.uid === o.key))) {
      let bestKey = null, bestScore = 0.05;
      for (const o of request.options) {
        const entry = ctx.boostsInPlay.find(b => b && b.card && b.card.uid === o.key);
        if (!entry) continue;
        const s = scoreActiveContinuousBoostValue(entry.card, {
          hand: ctx.hand || [],
          dist: ctx.dist != null ? ctx.dist : 2,
          oppBoostsInPlay: (ctx.oppPublic && ctx.oppPublic.boostKeys) || [],
          oppPublic: ctx.oppPublic || null,
          boostMods: ctx.boostMods || null,
          myCharacterKey: ctx.characterKey || null,
          myExceeded: !!ctx.myExceeded,
        });
        if (s > bestScore) { bestScore = s; bestKey = o.key; }
      }
      return bestKey || (request.allowDecline ? null : (request.options[0] ? request.options[0].key : null));
    }
    if (byKey.discard_boost_bonus) return 'discard_boost_bonus';
    if (byKey.advantage) return 'advantage';
    if (byKey.fang_poison_force) {
      const oppPoisoned = !!(ctx && ctx.oppPublic && ctx.oppPublic.poisoned);
      const handLen = (ctx && ctx.hand ? ctx.hand.length : 0);
      return (!oppPoisoned && handLen >= 2) ? 'fang_poison_force' : (request.allowDecline ? null : 'fang_poison_force');
    }
    if (byKey.detonate_poison) {
      const oppLife = (ctx && ctx.oppLife != null) ? ctx.oppLife : 30;
      const myLife = (ctx && ctx.myLife != null) ? ctx.myLife : 30;
      const myExc = !!(ctx && ctx.myExceeded);
      if (oppLife <= 6 || myLife <= 8 || !myExc) return 'detonate_poison';
      return request.allowDecline ? null : 'detonate_poison';
    }
    if (byKey.seal) {
      const hasUltra = !!(ctx && Array.isArray(ctx.hand) && ctx.hand.some(c => c && c.type === 'ultra'));
      if (!hasUltra && request.allowDecline) return null;
      return 'seal';
    }
    if (byKey.move_1 || byKey.move_2) {
      const wwPos = ctx && ctx.player ? ctx.player.whirlwindPos : null;
      const oppPos = ctx && ctx.oppPos != null ? ctx.oppPos : null;
      if (wwPos != null && oppPos != null && byKey.move_2 && Math.abs(oppPos - wwPos) >= 2) {
        return 'move_2';
      }
      return byKey.move_1 ? 'move_1' : 'move_2';
    }
    if (request.options.every(o => typeof o.key === 'string' && o.key.startsWith('poison_space_'))) {
      const oppPos = ctx && ctx.oppPos != null ? ctx.oppPos : 4;
      let bestK = request.options[0].key;
      let bestD = Infinity;
      for (const o of request.options) {
        const sp = Number(o.key.slice('poison_space_'.length));
        const d = Math.abs(sp - oppPos);
        if (d < bestD) { bestD = d; bestK = o.key; }
      }
      return bestK;
    }
    if (byKey.draw && (!ctx || !ctx.hand || ctx.hand.length <= 3)) return 'draw';
    if ((byKey.advance || byKey.retreat || byKey.close) && ctx && ctx.hand && ctx.dist != null) {
      const parseSteps = (opt) => {
        const m = opt ? /(\d+)/.exec(`${opt.label || ''} ${opt.key || ''}`) : null;
        if (m) return Math.max(1, parseInt(m[1], 10));
        return /\b2\b/.test(request.promptText || '') ? 2 : 1;
      };
      const stayScore = graspPositionScore(ctx, ctx.dist);
      const advSteps = byKey.advance ? parseSteps(byKey.advance) : 1;
      const retSteps = byKey.retreat ? parseSteps(byKey.retreat) : 1;
      const clsSteps = byKey.close ? parseSteps(byKey.close) : 1;
      const advDist = Math.max(1, ctx.dist - advSteps);
      const retDist = Math.min(BOARD_SIZE - 1, ctx.dist + retSteps);
      const clsDist = Math.max(1, ctx.dist - clsSteps);
      const advScore = byKey.advance ? graspPositionScore(ctx, advDist) : -Infinity;
      const retScore = byKey.retreat ? graspPositionScore(ctx, retDist) : -Infinity;
      const clsScore = byKey.close ? graspPositionScore(ctx, clsDist) : -Infinity;
      const bestMoveScore = Math.max(advScore, retScore, clsScore);
      if (byKey.draw && ctx.hand.length < 7 && bestMoveScore <= stayScore + 0.12) {
        return 'draw';
      }
      if (clsScore >= advScore && clsScore >= retScore && (clsScore > stayScore || !request.allowDecline) && byKey.close) return 'close';
      if (advScore >= retScore && (advScore > stayScore || !request.allowDecline) && byKey.advance) return 'advance';
      if (retScore > advScore && (retScore > stayScore || !request.allowDecline) && byKey.retreat) return 'retreat';
      if (request.allowDecline) return null;
    }
    if (byKey.draw) return 'draw';
    if (byKey.close) return 'close';
    if (byKey.advance) return 'advance';
    if (byKey.retreat) return 'retreat';
    return request.options[0] ? request.options[0].key : null;
  }
  if (request.type === 'place_eddie') {
    return chooseEddieSpace({ ...request, rng, randomness: 0 });
  }
  if (request.type === 'zone_card_pick') {
    const pool = Array.isArray(request.cards) ? request.cards : [];
    if (pool.length === 0) return [];
    const count = Math.max(1, request.count || 1);
    if (request.allowDecline && request.fromZone === 'hand' && pool.length <= 2) return [];
    return pool.slice(0, count).map(c => c.uid);
  }
  if (request.type === 'nested_attack_select') {
    const cands = Array.isArray(request.cards) ? request.cards : [];
    if (cands.length === 0) return null;
    const dist = ctx && ctx.dist != null ? ctx.dist : 2;
    const inRange = cands.filter(c => c.range && dist >= c.range[0] && dist <= c.range[1]);
    if (inRange.length === 0) return null;
    inRange.sort((a, b) => ((b.pow || 0) - (a.pow || 0)) || ((b.spd || 0) - (a.spd || 0)));
    return inRange[0].uid;
  }
  if (request.type === 'wild_swing_validate') {
    return true;
  }
  return null;
}

// Sagat's Innate/Exceed & Happy Chaos's Steady Aim: trade revealing the attack
// face-up before defense is chosen for stat bonuses (+SPD/+POW or +POW/Ignore Armor).
// When board/opponent context is provided, compares hidden EV against worst-case
// defender counter EV over sampled plausible hands; falls back to card heuristic if omitted.
function chooseFaceUp({
  card, rng, randomness = 0,
  myPos = null, oppPublic = null, myBoostMods = null,
  myExceeded = false, myCharacterKey = null, myGaugeCount = 0,
  myLife = null, iInitiated = true,
}) {
  if (rng() < randomness) return rng() < 0.5;
  if (card && oppPublic && myPos != null && myCharacterKey) {
    const char = CHARACTERS[myCharacterKey];
    const fuBonus = (char && typeof char.faceUpStatBonus === 'function')
      ? (char.faceUpStatBonus({ exceeded: !!myExceeded }, card) || {})
      : {};
    const hasPositiveBonus = (fuBonus.pow || 0) > 0 || (fuBonus.spd || 0) > 0 || (fuBonus.arm || 0) > 0 || (fuBonus.grd || 0) > 0 || !!fuBonus.ignoreArmor;
    // When defending (!iInitiated), the initiator has already locked in their attack card
    // before the defender chooses face-up/face-down, so setting face-up leaks zero information
    // and is a strictly dominant free stat upgrade whenever fuBonus is positive.
    if (!iInitiated && hasPositiveBonus) return true;
    const boostedCard = Object.assign({}, card, {
      pow: (card.pow || 0) + (fuBonus.pow || 0),
      spd: (card.spd || 0) + (fuBonus.spd || 0),
      arm: (card.arm || 0) + (fuBonus.arm || 0),
      grd: (card.grd || 0) + (fuBonus.grd || 0),
      hooks: Object.assign({}, card.hooks || {}, fuBonus.ignoreArmor ? { ignoreArmor: true } : {}),
    });
    const oppCharKey = oppPublic.characterKey || null;
    const oppPos = oppPublic.pos != null ? oppPublic.pos : 4;
    const mb = myBoostMods || boostModsFromKeys([]);
    const ob = boostModsFromKeys(oppPublic.boostKeys || []);
    const oppGauge = (oppPublic.gaugeKeys || []).length;
    const oppLife = oppPublic.life != null ? oppPublic.life : 30;
    const answers = buildOpponentAnswerSet(oppPublic, rng, 18, 6);
    if (answers.length > 0) {
      let evHidden = 0;
      const sampleCount = (oppPublic.handCount || 0) > 0 ? 4 : 1;
      for (let s = 0; s < sampleCount; s++) {
        const samp = (oppPublic.handCount || 0) > 0 ? sampleOpponentHand(oppPublic, rng) : [];
        const hiddenPool = samp.length > 0 ? samp : answers.slice(0, 4).map(a => a.card);
        let sSum = 0, sCnt = 0;
        for (const oppC of hiddenPool) {
          if (!oppC) continue;
          sSum += evalMatchup({
            myCard: card, myPos, myBoostMods: mb,
            oppCard: oppC, oppPos, oppBoostMods: ob,
            iInitiated, myExceeded: !!myExceeded, oppExceeded: !!oppPublic.exceeded,
            myCharacterKey, oppCharacterKey: oppCharKey,
            myGaugeCount, oppGaugeCount: oppGauge,
            myLife, oppLife,
          });
          sCnt++;
        }
        if (sCnt > 0) evHidden += (sSum / sCnt) / sampleCount;
      }
      // Face-up reveals our exact boosted card when initiating, letting the defender pick their best counter in hand.
      let evFaceUp = 0;
      for (let s = 0; s < sampleCount; s++) {
        const samp = (oppPublic.handCount || 0) > 0 ? sampleOpponentHand(oppPublic, rng) : [];
        const candidates = samp.length > 0 ? samp : answers.slice(0, 4).map(a => a.card);
        let minVal = Infinity;
        let avgVal = 0;
        let cnt = 0;
        for (const oppC of candidates) {
          if (!oppC) continue;
          const v = evalMatchup({
            myCard: boostedCard, myPos, myBoostMods: mb,
            oppCard: oppC, oppPos, oppBoostMods: ob,
            iInitiated, myExceeded: !!myExceeded, oppExceeded: !!oppPublic.exceeded,
            myCharacterKey, oppCharacterKey: oppCharKey,
            myGaugeCount, oppGaugeCount: oppGauge,
            myLife, oppLife,
          });
          if (v < minVal) minVal = v;
          avgVal += v;
          cnt++;
        }
        const sampleEv = iInitiated
          ? (minVal === Infinity ? evHidden : minVal)
          : (cnt > 0 ? avgVal / cnt : evHidden);
        evFaceUp += sampleEv / sampleCount;
      }
      return evFaceUp >= evHidden - 0.15;
    }
  }
  let p = 0.55;
  if ((card.spd || 0) >= 5) p += 0.15;
  if ((card.arm || 0) >= 2) p += 0.1;
  if (card.type === 'ultra') p -= 0.3;
  if ((card.spd || 0) <= 2) p -= 0.15;
  return rng() < Math.max(0.05, Math.min(0.9, p));
}

// Season 5 Overdrive tick (see engine.js's Overdrive section): most BlazBlue
// Overdrive effects are directional — "Close or Retreat 1", "Advance or Retreat 2",
// "you may Push 1" — so the option list they offer is scored here rather than taken
// blind. The only public, non-cheating signal worth using is distance: a fighter
// whose deck wants to be close should close, one that wants space should back off.
// Each option carries a `prefer` tag from the character definition ('close',
// 'retreat', 'decline', or none) and this weighs those against the current Range,
// which keeps the whole roster's Overdrives on one shared heuristic instead of
// sixteen bespoke ones.
function chooseOverdriveOption({ options, me, oppPublic, engine, rng, randomness = 0 }) {
  if (!options || options.length === 0) return null;
  if (rng && rng() < randomness) return options[Math.floor(rng() * options.length)].key;
  const myPos = me && me.pos != null ? me.pos : 0;
  const oppPos = oppPublic && oppPublic.pos != null ? oppPublic.pos : 0;
  const dist = Math.abs(myPos - oppPos);
  const hand = (me && Array.isArray(me.hand)) ? me.hand : [];
  const odPool = (me && Array.isArray(me.overdrive)) ? me.overdrive : [];
  const mb = (engine && me && typeof engine.activeBoostMods === 'function')
    ? engine.activeBoostMods(me)
    : boostModsFromKeys(me && Array.isArray(me.boostsInPlay) ? me.boostsInPlay.map(b => (b && b.card ? b.card.key : b)) : []);
  const myCharKey = me && me.characterKey ? me.characterKey : null;
  const myExceeded = !!(me && me.exceeded);
  const myGauge = (me && Array.isArray(me.gauge)) ? me.gauge.length : 0;
  const { target: idealDist } = hand.length > 0
    ? bestMoveTarget(hand, dist, mb, myCharKey, myPos, oppPos, myExceeded, oppPublic && oppPublic.characterKey)
    : { target: 2 };

  const scored = options.map(o => {
    let w = 0;
    // 1. Card-return Overdrives (e.g., Hakumen returning a card from Overdrive to hand):
    const odCard = odPool.find(c => c && (c.uid === o.key || c.key === o.key));
    if (odCard) {
      w = (odCard.pow || 0) * 1.1 + (odCard.spd || 0) * 0.6 + (odCard.grd || 0) * 0.4 + (odCard.arm || 0) * 0.5;
      if (isEffectivelyInRange(odCard, dist, mb, myCharKey, myExceeded)) w += 2.5;
      const effCost = effectiveUltraGaugeCost(odCard, myCharKey, myExceeded, odPool);
      if (odCard.type === 'ultra') {
        w += (effCost <= myGauge) ? 3.5 : -1.0;
      }
      if (hand.some(h => h && h.key === odCard.key)) w += 2.0; // forms an EX pair in hand
      w += scoreBoostCard(odCard) * 0.35;
      return { key: o.key, w: w + (rng ? rng() * 0.01 : 0) };
    }
    // 2. Directional / Push / Pull Overdrives (Ragna, Tager, Noel, Taokaka):
    if (hand.length > 0 && (o.prefer === 'close' || o.prefer === 'retreat' || o.prefer === 'push' || o.prefer === 'decline' || o.key === 'advance' || o.key === 'retreat' || o.key === 'close' || o.key === 'push' || o.key === 'pull')) {
      const mAmt = (o.label || '').match(/(\d+)/);
      const amt = mAmt ? parseInt(mAmt[1], 10) : 1;
      let simDist = dist;
      if (o.key === 'advance') {
        simDist = distanceAfterFreeMove(dist, amt, 'advance');
      } else if (o.prefer === 'close' || o.key === 'close' || o.key === 'pull') {
        simDist = Math.max(1, dist - amt);
      } else if (o.prefer === 'retreat' || o.prefer === 'push' || o.key === 'retreat' || o.key === 'push') {
        simDist = Math.min(BOARD_SIZE - 1, dist + amt);
      }
      const inRangeCnt = hand.filter(c => c && !c.alwaysMiss && isEffectivelyInRange(c, simDist, mb, myCharKey, myExceeded)).length;
      w = inRangeCnt * 1.5 - Math.abs(simDist - (idealDist || 2)) * 0.6 + (o.prefer === 'decline' ? -0.15 : 0);
      return { key: o.key, w: w + (rng ? rng() * 0.01 : 0) };
    }
    if (o.prefer === 'close') w = dist - 2;
    else if (o.prefer === 'retreat' || o.prefer === 'push') w = 2 - dist;
    else if (o.prefer === 'decline') w = -0.5;
    else w = 0.25;
    return { key: o.key, w: w + (rng ? rng() * 0.01 : 0) };
  });
  scored.sort((a, b) => b.w - a.w);
  return scored[0].key;
}

// Score how much denying/forcing a card would matter — used by chooseNamedCardKey.
// Higher power and resource-cost cards are worth more to take out of an opponent's hand.
function scoreNamedCardKey(key, characterKey, oppPublic = null, dist = null) {
  const c = cardByKey(characterKey, key);
  if (!c) return 0;
  let score = c.pow || 0;
  if (c.type === 'ultra') {
    const oppGauge = oppPublic && Array.isArray(oppPublic.gaugeKeys) ? oppPublic.gaugeKeys.length : null;
    const effCost = oppPublic
      ? effectiveUltraGaugeCost(c, characterKey, !!oppPublic.exceeded, oppPublic.overdriveKeys)
      : (c.gaugeCost || 0);
    // An affordable Ultra is a top-priority threat to strip; an unaffordable Ultra is mostly 2-Force fodder.
    score += (oppGauge == null || effCost <= oppGauge) ? 3.5 : 1.0;
  } else if (c.type === 'special') {
    score += 1.2;
  }
  if (dist != null && oppPublic) {
    const ob = boostModsFromKeys(oppPublic.boostKeys);
    if (isEffectivelyInRange(c, dist, ob, characterKey, !!oppPublic.exceeded)) {
      score += 1.25;
    }
  }
  return score;
}

// Naming a card with Block's boost / Somersault Skull Diver ('card_name' -> discard) or
// naming a Normal with Focus's Reading / Anji's Matsuri ('normal_name' -> force defense):
// - When discarding ('card_name'), weights card threat by unseen copy count and live range/gauge.
// - When forcing a Normal ('normal_name'), evaluates which candidate Normal our own hand
//   attacks beat most decisively, weighted by how likely the opponent holds that Normal.
function chooseNamedCardKey({ oppPublic, pool, rng, randomness = 0, mode = null, me = null, myBoostMods = null, excludeUid = null }) {
  if (!pool || pool.length === 0) return null;
  if (rng() < randomness) return pool[Math.floor(rng() * pool.length)];
  const oppCharKey = oppPublic && oppPublic.characterKey ? oppPublic.characterKey : null;
  const dist = (me && me.pos != null && oppPublic && oppPublic.pos != null)
    ? Math.abs(me.pos - oppPublic.pos)
    : null;
  const knownBase = oppPublic && Array.isArray(oppPublic.knownHandKeys) ? oppPublic.knownHandKeys : [];
  const astralKey = (oppPublic && oppPublic.astralState === 'in_hand')
    ? astralKeyForCharacter(oppCharKey)
    : null;
  const known = (astralKey && !knownBase.includes(astralKey)) ? [...knownBase, astralKey] : knownBase;

  const unseenList = oppCharKey ? unseenPoolForOpponent(oppPublic) : [];
  const unseenCounts = new Map();
  for (const k of unseenList) unseenCounts.set(k, (unseenCounts.get(k) || 0) + 1);

  const isForceNormalMode = mode === 'force_normal' || (
    mode !== 'discard' &&
    me && Array.isArray(me.hand) &&
    pool.every(k => { const c = cardByKey(oppCharKey, k); return c && c.type === 'normal'; })
  );

  // Mode B: Reading / Matsuri — name a Normal that the opponent is known/likely to hold
  // AND that our own remaining hand attacks punish.
  if (isForceNormalMode && me && Array.isArray(me.hand)) {
    const myRemaining = me.hand.filter(c => c && c.uid !== excludeUid && !c.alwaysMiss && isCardValidForStrike(me.characterKey, me.exceeded, c));
    if (myRemaining.length > 0 && oppPublic && oppPublic.pos != null && me.pos != null) {
      const mb = myBoostMods || boostModsFromKeys((me.boostsInPlay || []).map(b => (b && b.card ? b.card.key : b)));
      const ob = boostModsFromKeys(oppPublic.boostKeys);
      const myGauge = (me.gauge || []).length;
      const oppGauge = (oppPublic.gaugeKeys || []).length;
      const knownInPool = pool.filter(k => known.includes(k));
      const candidateNormals = knownInPool.length > 0
        ? knownInPool
        : (unseenCounts.size > 0 ? pool.filter(k => (unseenCounts.get(k) || 0) > 0) : pool);
      const normList = candidateNormals.length > 0 ? candidateNormals : pool;
      const scoredNormals = normList.map(normKey => {
        const normCard = cardByKey(oppCharKey, normKey);
        if (!normCard) return { key: normKey, w: -999 };
        let bestMatchup = -Infinity;
        for (const myCard of myRemaining) {
          if (effectiveUltraGaugeCost(myCard, me.characterKey, me.exceeded, me.overdrive) > myGauge) continue;
          const ev = evalMatchup({
            myCard, myPos: me.pos, myBoostMods: mb,
            oppCard: normCard, oppPos: oppPublic.pos, oppBoostMods: ob,
            iInitiated: true, myExceeded: !!me.exceeded, oppExceeded: !!oppPublic.exceeded,
            myCharacterKey: me.characterKey, oppCharacterKey: oppCharKey,
            myGaugeCount: myGauge, oppGaugeCount: oppGauge,
            myLife: me.life, oppLife: oppPublic.life,
          });
          if (ev > bestMatchup) bestMatchup = ev;
        }
        if (bestMatchup === -Infinity) bestMatchup = 0;
        const copyCnt = known.includes(normKey) ? 3.5 : (0.65 + 0.35 * (unseenCounts.get(normKey) || 1));
        return { key: normKey, w: (bestMatchup + 5.0) * copyCnt + rng() * 0.01 };
      });
      scoredNormals.sort((a, b) => b.w - a.w);
      return scoredNormals[0].key;
    }
  }

  // Mode A: Parry / Shadaloo Intelligence — discard-naming boost
  if (known.length > 0) {
    const knownInPool = pool.filter(k => known.includes(k));
    if (knownInPool.length > 0) {
      knownInPool.sort((a, b) => scoreNamedCardKey(b, oppCharKey, oppPublic, dist) - scoreNamedCardKey(a, oppCharKey, oppPublic, dist));
      return knownInPool[0];
    }
  }
  let candidatePool = pool;
  if (oppCharKey && unseenCounts.size > 0) {
    const live = pool.filter(k => (unseenCounts.get(k) || 0) > 0);
    if (live.length > 0) candidatePool = live;
  }
  const scored = candidatePool.map(key => {
    const copies = unseenCounts.get(key) || 1;
    // Weight threat by copy availability so 2-3 copy live threats beat 1-copy longshots
    const copyMult = 0.75 + 0.25 * copies;
    const baseScore = scoreNamedCardKey(key, oppCharKey, oppPublic, dist);
    return { key, w: baseScore * copyMult + rng() * 0.01 };
  });
  scored.sort((a, b) => b.w - a.w);
  if (scored.length > 1 && rng() < 0.25 && scored[0].w - scored[1].w < 1.0) return scored[1].key;
  return scored[0].key;
}

// Zangief's Flying Power Bomb boost: "Name a Range."
// If opponent's hand has known cards (from a reveal), targets the range that forces the
// highest-value minimum discard; otherwise scores ranges across sampled opponent hands.
function chooseRangeToName({ rng, randomness = 0, oppPublic = null }) {
  if (oppPublic && Array.isArray(oppPublic.knownHandKeys) && oppPublic.knownHandKeys.length > 0 && rng() >= randomness) {
    const knownCards = oppPublic.knownHandKeys
      .map(k => cardByKey(oppPublic.characterKey, k))
      .filter(c => c && Array.isArray(c.range));
    if (knownCards.length > 0) {
      let bestRange = 1, bestVal = -Infinity;
      for (let r = 1; r <= 8; r++) {
        const matching = knownCards.filter(c => r >= c.range[0] && r <= c.range[1]);
        if (!matching.length) continue;
        // Opponent chooses which matching card to discard (they will dump the weakest match)
        const minScore = Math.min(...matching.map(c => scoreNamedCardKey(c.key, oppPublic.characterKey, oppPublic)));
        const val = minScore + matching.length * 0.15;
        if (val > bestVal) { bestVal = val; bestRange = r; }
      }
      if (bestVal > -Infinity) return bestRange;
    }
  }
  const freq = {};
  const source = oppPublic
    ? sampleOpponentHand(oppPublic, rng).concat(sampleOpponentHand(oppPublic, rng))
    : Array.from(_cardByKeyMap.values());
  const pool = source.length ? source : Array.from(_cardByKeyMap.values());
  for (const card of pool) {
    if (!card || !card.range) continue;
    const weight = 1 + (card.pow || 0) * 0.2;
    for (let r = card.range[0]; r <= card.range[1]; r++) freq[r] = (freq[r] || 0) + weight;
  }
  const values = Object.keys(freq).map(Number);
  if (values.length === 0) return 1;
  if (rng() < randomness) return values[Math.floor(rng() * values.length)];
  values.sort((a, b) => freq[b] - freq[a]);
  return values[0];
}

// Zangief's Flying Power Bomb boost, the OTHER side of the same mechanic: when 2+
// of THIS player's own hand cards match the named Range and they must choose which
// to discard (see engine.pendingRangeDiscard), keep the highest-Power card and give
// up the weakest matching one — a simple, defensible heuristic, not a full
// evaluation of each card's situational value.
function chooseRangeDiscard(matchingCards, rng) {
  if (!matchingCards || matchingCards.length === 0) return null;
  const scored = matchingCards.map(c => ({ c, w: (c.pow || 0) + rng() * 0.01 }));
  scored.sort((a, b) => a.w - b.w);
  return scored[0].c.uid;
}

const _beforeMoverSpecCache = new Map();
function parseBeforeMoverSpec(text) {
  if (!text) return null;
  const hit = _beforeMoverSpecCache.get(text);
  if (hit !== undefined) return hit;
  let spec = null;
  const initiatorOnly = /Before:\s*If you initiated,/i.test(text);
  if (/Before:\s*(?:If you initiated,\s*)?(Advance|Close) as far as possible/i.test(text)) {
    spec = { kind: /Close as far as possible/i.test(text) ? 'close' : 'advance', amount: BOARD_SIZE, upTo: true, initiatorOnly };
  } else {
    const m = text.match(/Before:\s*(?:If you initiated,\s*)?(?:You may\s+)?(Advance|Close|Retreat)\s+(?:up to\s+(\d+)|(\d+)\s+or\s+(\d+)|(\d+)[~-](\d+)|(\d+))/i);
    if (m) {
      const kind = m[1].toLowerCase();
      const hasYouMay = /Before:\s*(?:If you initiated,\s*)?You may/i.test(text);
      const hasSelfSwapMiss = /If you (?:Advanced|moved) past the opponent,\s*this attack does not hit/i.test(text);
      if (m[2]) spec = { kind, amount: parseInt(m[2], 10), upTo: true, initiatorOnly };
      else if (m[3] && m[4]) spec = { kind, amount: Math.max(parseInt(m[3], 10), parseInt(m[4], 10)), upTo: !hasSelfSwapMiss, initiatorOnly };
      else if (m[5] && m[6]) spec = { kind, amount: Math.max(parseInt(m[5], 10), parseInt(m[6], 10)), upTo: !hasSelfSwapMiss, initiatorOnly };
      else spec = { kind, amount: parseInt(m[7], 10), upTo: hasYouMay, initiatorOnly };
    } else {
      const mp = text.match(/Before:\s*(?:If you initiated,\s*)?(?:Push or\s+)?Pull\s+(?:up to\s+(\d+)|(\d+)\s+or\s+(\d+)|(\d+)[~-](\d+)|(\d+))/i);
      if (mp) {
        if (mp[1]) spec = { kind: 'pull', amount: parseInt(mp[1], 10), upTo: true, initiatorOnly };
        else if (mp[2] && mp[3]) spec = { kind: 'pull', amount: Math.max(parseInt(mp[2], 10), parseInt(mp[3], 10)), upTo: true, initiatorOnly };
        else if (mp[4] && mp[5]) spec = { kind: 'pull', amount: Math.max(parseInt(mp[4], 10), parseInt(mp[5], 10)), upTo: true, initiatorOnly };
        else spec = { kind: 'pull', amount: parseInt(mp[6], 10), upTo: /Push or Pull/i.test(text), initiatorOnly };
      }
    }
  }
  _beforeMoverSpecCache.set(text, spec);
  return spec;
}

// Where a free (card-effect) move of `amount` spaces leaves you, in DISTANCE terms.
function distanceAfterFreeMove(dist, amount, kind) {
  if (kind === 'close' || kind === 'pull') return Math.max(1, dist - amount);
  if (kind === 'retreat' || kind === 'push') return Math.min(BOARD_SIZE - 1, dist + amount);
  return amount < dist ? dist - amount : amount - dist + 1;
}

// Every distance the owner of `card` could be standing at when its range check happens.
// A forced mover cannot decline, so the pre-move distance is NOT included for one;
// an "up to N" mover can always choose 0, so for those it is.
function reachableDistsForCard(card, dist, boostMods, critBeforeMove = null, iInitiated = true) {
  if (!card) return [dist];
  const baseDist = (critBeforeMove && critBeforeMove.amount > 0)
    ? distanceAfterFreeMove(dist, critBeforeMove.amount, critBeforeMove.kind)
    : dist;
  const rawSpec = card.text ? parseBeforeMoverSpec(card.text) : null;
  const spec = (rawSpec && rawSpec.initiatorOnly && !iInitiated) ? null : rawSpec;
  const boostAdvance =
    ((boostMods && card.type === 'normal' && boostMods.grantsNormalsBeforeAdvance) ? boostMods.grantsNormalsBeforeAdvance : 0) +
    ((boostMods && boostMods.grantsBeforeAdvance) ? boostMods.grantsBeforeAdvance : 0);
  const boostRetreat = (boostMods && boostMods.grantsBeforeRetreat) ? boostMods.grantsBeforeRetreat : 0;
  if (!spec && !boostAdvance && !boostRetreat) return [baseDist];
  if (!spec && !boostAdvance && boostRetreat > 0) {
    return [Math.min(BOARD_SIZE - 1, baseDist + boostRetreat)];
  }
  const kind = spec ? spec.kind : 'advance';
  // A boost-granted "Before: Advance N" stacks with the card's own Before step; treating
  // the total as one move is the same approximation getMoverSlack always made.
  const amount = Math.min(BOARD_SIZE, (spec ? spec.amount : 0) + boostAdvance);
  const optional = spec ? spec.upTo : false;
  const out = optional ? [baseDist] : [];
  const from = optional ? 1 : amount;
  for (let a = from; a <= amount; a++) {
    const movedDist = distanceAfterFreeMove(baseDist, a, kind);
    out.push(boostRetreat > 0 ? Math.min(BOARD_SIZE - 1, movedDist + boostRetreat) : movedDist);
  }
  return out.length ? out : [baseDist];
}

// Can this card connect, set from `dist`, once its own Before-movement is taken into
// account? Replaces the "widen range[1] by the movement amount" approximation, which
// silently assumed movement only ever helps.
function cardReachesFrom(card, dist, boostMods, rangeMaxBonus, critBeforeMove = null, iInitiated = true, rangeMinBonus = 0) {
  if (!card || !card.range) return false;
  const lo = card.range[0] + (rangeMinBonus || 0), hi = card.range[1] + (rangeMaxBonus || 0);
  for (const d of reachableDistsForCard(card, dist, boostMods, critBeforeMove, iInitiated)) {
    if (d >= lo && d <= hi) return true;
  }
  return false;
}

function parseBeforeMoverAmount(text, defaultSlack = 2) {
  if (!text) return 0;
  // "as far as possible" is special — treated as board-spanning (same as moverAdvanceAmount).
  if (/Before: (?:Advance|Close) as far as possible/.test(text)) return 99;
  // Match "Before: Advance N", "Before: Close N", "Before: Advance/Close N or M" (take max),
  // "Before: Advance/Close up to N", etc.
  const match = text.match(/Before: (?:Advance|Close)\s+(?:up to\s+(\d+)|(\d+)\s+or\s+(\d+)|(\d+))/i);
  if (!match) return 0; // Found "Before: Advance/Close" but no number = can't quantify, skip.
  if (match[1]) return parseInt(match[1], 10); // "up to N"
  if (match[2] && match[3]) return Math.max(parseInt(match[2], 10), parseInt(match[3], 10)); // "N or M"
  if (match[4]) return parseInt(match[4], 10); // "N"
  return 0; // Unparseable, already handled above or fallback
}

function isEffectivelyInRange(card, dist, boostMods, characterKey = null, exceeded = false) {
  if (!card || !card.range) return false;
  let rangeMaxBonus = (card.hooks && card.hooks.rangeMaxBonusIfInitiating ? card.hooks.rangeMaxBonusIfInitiating : 0) +
    ((boostMods && boostMods.rangeMaxBonus) || 0) +
    (exceeded && card.fuha && card.fuha.rangeMaxBonus ? card.fuha.rangeMaxBonus : 0);
  let rangeMinBonus = 0;
  if (characterKey) {
    const pass = characterStrikePassives(card, characterKey, exceeded, false, (boostMods && boostMods.boostCount) || 0);
    rangeMaxBonus += pass.rangeBonus;
    rangeMinBonus += pass.rangeMinBonus || 0;
  }
  return cardReachesFrom(card, dist, boostMods, rangeMaxBonus, null, true, rangeMinBonus);
}

function vegaEdgeTargetDistance(myCharacterKey, hand, currentDist, myPos, oppPos) {
  if (myCharacterKey !== 'vega' || myPos == null || oppPos == null || myPos === oppPos) return null;
  const specialsUltrasCount = hand.filter(c => c.type !== 'normal').length;
  if (hand.length === 0 || specialsUltrasCount * 2 < hand.length) return null; // hand must favor Specials/Ultras
  return myPos > oppPos
    ? currentDist + ((BOARD_SIZE - 1) - myPos) // retreat toward the high edge
    : currentDist + myPos;                     // retreat toward the low edge (position 0)
}

function bestMoveTarget(hand, currentDist, boostMods, myCharacterKey = null, myPos = null, oppPos = null, myExceeded = false, oppCharacterKey = null) {
  const edgeTargetDist = vegaEdgeTargetDistance(myCharacterKey, hand, currentDist, myPos, oppPos);
  const cornerDist = (myCharacterKey !== 'vega' && myPos != null && oppPos != null && myPos !== oppPos)
    ? (myPos > oppPos ? currentDist + ((BOARD_SIZE - 1) - myPos) : currentDist + myPos)
    : null;
  const oppProfile = oppCharacterKey ? characterStrategicProfile(oppCharacterKey) : null;
  const slowWalkZoner = !!(oppProfile && oppProfile.isZonerOrTeleporter && currentDist >= 4);
  const hasMidRange = slowWalkZoner && hand.some(c => !c.alwaysMiss && isEffectivelyInRange(c, 3, boostMods, myCharacterKey, myExceeded));
  let best = null, bestCount = -1;
  for (let d = 1; d <= 8; d++) {
    let count = 0;
    for (const c of hand) if (isEffectivelyInRange(c, d, boostMods, myCharacterKey, myExceeded)) count++;
    if (edgeTargetDist === d) count += 1.5;
    if (cornerDist === d && edgeTargetDist !== d) count -= 0.35; // avoid voluntarily cornering non-Vega fighters
    if (slowWalkZoner) {
      if (d === 3 && hasMidRange) count += 0.55;
      if (d === 1 && count > 0) count -= 0.45;
      count -= Math.abs(d - currentDist) * 0.22;
    }
    if (count > bestCount || (count === bestCount && Math.abs(d - currentDist) < Math.abs(best - currentDist))) {
      bestCount = count; best = d;
    }
  }
  return { target: best, count: bestCount };
}

// Score a boost card's value (used when actually deciding which boost to play, instead
// of picking uniformly at random among every force-0 boost). Weighs continuous stat
// mods, card draw, and the tempo value of Focus's Reading / Block's naming.
// Deliberately does NOT value Cross's Run, Assault's Backstep, or Dive's Tech — those
// three have no stat mods, no draw, no naming clause, so this returns exactly 0 for
// them and they'd only ever get picked by tie-breaking noise. That's not a case of
// "these boosts have no value," it's that their value is entirely positional/
// situational and can't be read off the card in isolation — see
// scoreBoostCardContextual below, which is what call sites should actually use.
function getBoostDrawCount(card) {
  if (!card || !card.boost) return 0;
  if (card.boost.nowDraw) return card.boost.nowDraw;
  const bt = card.boostText || '';
  if (!bt) return 0;
  // Strip Strike-time (Before/Hit/After/Cleanup) lines and conditional/uncertain sentences
  const immediateLines = bt.split(/\n/).filter(line => !/^\s*(?:\[\+\]\s*)?(?:Before|Hit|After|Cleanup)\b/i.test(line));
  const cleanSentences = immediateLines
    .join(' ')
    .split(/(?<=\.)\s*/)
    .filter(s => s && !/\b(?:if|spend\s+up\s+to|shuffle\s+your\s+hand|draw\s+or\s+discard)\b/i.test(s))
    .join(' ');
  const m = cleanSentences.match(/\bdraw\s+(\d+)\b/i);
  return m ? parseInt(m[1], 10) : 0;
}

function scoreBoostCard(card) {
  const b = card && card.boost ? card.boost : {};
  const sm = b.statMods || {};
  const choiceKind = b.choice && b.choice.kind;
  const ism = b.initiatorStatMods || {};
  const dsm = b.defenderStatMods || {};
  let score = (sm.pow || 0) * 1.2 + (sm.spd || 0) * 0.8 + (sm.arm || 0) * 1.0 + (sm.grd || 0) * 0.8
    + ((ism.pow || 0) * 1.2 + (ism.spd || 0) * 0.8 + (ism.arm || 0) * 1.0 + (ism.grd || 0) * 0.8) * 0.65
    + ((dsm.pow || 0) * 1.2 + (dsm.spd || 0) * 0.8 + (dsm.arm || 0) * 1.0 + (dsm.grd || 0) * 0.8) * 0.55;
  if (b.conditionalAttackBuff) {
    const csm = b.conditionalAttackBuff.statMods || {};
    score += (csm.pow || 0) * 0.45 + (csm.spd || 0) * 0.35 + (csm.grd || 0) * 0.25 + (b.conditionalAttackBuff.grantsFreeCritical ? 0.65 : 0);
  }
  if (b.ignoreArmor) score += 2;
  if (b.ignoreGuard) score += 1.8;
  if (b.powPerGaugeCardMax) score += 2.0;
  if (b.doublePositivePowBonuses) score += 2.2;
  if (b.spdBonusIfBonusPowAtLeast) score += 1.6;
  if (b.stunImmune) score += 1.8;
  if (b.forcesFreeCritical) score += 1.4;
  if (b.movementImmune) score += 0.45;
  if (b.discardsAllContinuousBoosts) score += 0.35;
  if (b.rangeMaxBonus) score += b.rangeMaxBonus * 1.2;
  if (b.rangeImmuneRanges && b.rangeImmuneRanges.length) score += 1.4;
  if (b.grantsBeforeCloseWithBonus) score += 1.6;
  if (b.grantsBeforeAdvance) score += 1.2;
  if (b.grantsBeforeRetreat) score += 1.0;
  const drawCnt = getBoostDrawCount(card);
  if (drawCnt > 0) score += drawCnt * 0.7;
  if (b.bonusAction || b.grantsAnotherTurn) score += 1.6;
  if (b.triggersStrike && choiceKind !== 'normal_name') score += 1.25;
  else if (b.conditionalMayTriggerStrike) score += 0.65;
  else if (b.optionalForceSpend && b.optionalForceSpend.triggersStrike) score += 0.75;
  const bt = (card && card.boostText) || '';
  if (b.continuous && /Hit:[^\n.]*\bAdvantage\b/i.test(bt)) score += 1.15;
  const hitDrawM = b.continuous ? bt.match(/Hit:[^\n.]*\bDraw\s+(\d+)/i) : null;
  if (hitDrawM) score += 0.65 * Math.min(3, parseInt(hitDrawM[1], 10));
  if (b.toGaugeInstead) score += 1.3;
  if (b.toFuhaInstead) score += 1.35;
  if (b.onCleanupIfWasHit) score += 0.8;
  if (b.expireToGaugeAtStartOfNextTurn || b.expireToGaugeAfterTurns || b.gaugeBattery === 'start_of_turn') score += 1.1;
  if (b.toGaugeIfHitThisStrike || b.toGaugeIfWasHitThisStrike || b.toGaugeAfterStrike || b.gaugeBattery === 'on_hit') score += 0.9;
  if (b.forcesOpponentWildSwingOnInitiate) score += 1.4;
  if (b.opponentCannotMove) score += 1.4;
  if (b.opponentPowMod && b.opponentPowMod > 0) score -= b.opponentPowMod * 0.45;
  if (choiceKind === 'normal_name') score += 2.2; // Focus's Reading / Anji's Matsuri: forces a defense, strong tempo swing
  if (choiceKind === 'card_name') score += 1.6; // Block's Parry / Somersault Skull Diver: denies/reveals a card
  if (choiceKind === 'range_name') score += 1.5; // Zangief's Intimidate: forces range discard or reveals hand
  if (choiceKind === 'opp_hand_discard') score += 1.9; // Juri's Pure Sadism: inspect hand and force discard
  if (choiceKind === 'self_move_up_to') score += 0.8; // Juri's Taunt: flexible reposition into Strike
  return score;
}

// Data-driven immediate movement specification for any Boost card (S1 Normals,
// GGST Normals, and all character Special/Ultra movement boosts). Reads explicit
// `boost.moveSpec` first, then `boost.nowClose`, then parses immediate movement
// clauses from `boostText` (stripping Before:/Hit:/After: strike-time clauses).
function getBoostMoveSpec(card) {
  if (!card || !card.boost) return null;
  const b = card.boost;
  if (b.moveSpec) return b.moveSpec;
  if (b.nowClose) return { kind: 'close', min: b.nowClose, max: b.nowClose };
  const raw = card.boostText || '';
  if (!raw) return null;
  // Strip strike-time trigger sentences so only immediate ("Now:" / instant) movement counts.
  const immediate = raw
    .split(/(?<=[.\n])\s*/)
    .filter(s => !/^(?:Before|Hit|After|Cleanup|At the start of your turn)\b/i.test(s.replace(/^\[\+\]\s*/, '')))
    .join(' ');
  let m;
  if ((m = immediate.match(/Advance or Retreat\s+(?:up to\s+(\d+)|(\d+)\s+or\s+(\d+)|(\d+))/i))) {
    if (m[1]) return { kind: 'adv_or_ret', min: 0, max: parseInt(m[1], 10) };
    if (m[2] && m[3]) return { kind: 'adv_or_ret', min: parseInt(m[2], 10), max: parseInt(m[3], 10) };
    const n = parseInt(m[4], 10); return { kind: 'adv_or_ret', min: n, max: n };
  }
  if ((m = immediate.match(/\bMove\s+(?:up to\s+(\d+)|(\d+)\s+or\s+(\d+)|(\d+))/i))) {
    if (m[1]) return { kind: 'adv_or_ret', min: 0, max: parseInt(m[1], 10) };
    if (m[2] && m[3]) return { kind: 'adv_or_ret', min: parseInt(m[2], 10), max: parseInt(m[3], 10) };
    const n = parseInt(m[4], 10); return { kind: 'adv_or_ret', min: n, max: n };
  }
  if ((m = immediate.match(/Push or Pull\s+(?:up to\s+(\d+)|(\d+)\s+or\s+(\d+)|(\d+))/i))) {
    if (m[1]) return { kind: 'push_pull', min: 0, max: parseInt(m[1], 10) };
    if (m[2] && m[3]) return { kind: 'push_pull', min: parseInt(m[2], 10), max: parseInt(m[3], 10) };
    const n = parseInt(m[4], 10); return { kind: 'push_pull', min: n, max: n };
  }
  if ((m = immediate.match(/Advance\s+(?:up to\s+(\d+)|(\d+)\s+or\s+(\d+)|(\d+))/i))) {
    if (m[1]) return { kind: 'advance', min: 0, max: parseInt(m[1], 10) };
    if (m[2] && m[3]) return { kind: 'advance', min: parseInt(m[2], 10), max: parseInt(m[3], 10) };
    const n = parseInt(m[4], 10); return { kind: 'advance', min: n, max: n };
  }
  if ((m = immediate.match(/Retreat\s+(?:up to\s+(\d+)|(\d+)\s+or\s+(\d+)|(\d+))/i))) {
    if (m[1]) return { kind: 'retreat', min: 0, max: parseInt(m[1], 10) };
    if (m[2] && m[3]) return { kind: 'retreat', min: parseInt(m[2], 10), max: parseInt(m[3], 10) };
    const n = parseInt(m[4], 10); return { kind: 'retreat', min: n, max: n };
  }
  if ((m = immediate.match(/Close\s+(?:up to\s+(\d+)|(\d+)\s+or\s+(\d+)|(\d+))/i))) {
    if (m[1]) return { kind: 'close', min: 0, max: parseInt(m[1], 10) };
    if (m[2] && m[3]) return { kind: 'close', min: parseInt(m[2], 10), max: parseInt(m[3], 10) };
    const n = parseInt(m[4], 10); return { kind: 'close', min: n, max: n };
  }
  if ((m = immediate.match(/Push\s+(?:up to\s+(\d+)|(\d+)\s+or\s+(\d+)|(\d+))/i))) {
    if (m[1]) return { kind: 'retreat', min: 0, max: parseInt(m[1], 10) };
    if (m[2] && m[3]) return { kind: 'retreat', min: parseInt(m[2], 10), max: parseInt(m[3], 10) };
    const n = parseInt(m[4], 10); return { kind: 'retreat', min: n, max: n };
  }
  if ((m = immediate.match(/Pull\s+(?:up to\s+(\d+)|(\d+)\s+or\s+(\d+)|(\d+))/i))) {
    if (m[1]) return { kind: 'advance', min: 0, max: parseInt(m[1], 10) };
    if (m[2] && m[3]) return { kind: 'advance', min: parseInt(m[2], 10), max: parseInt(m[3], 10) };
    const n = parseInt(m[4], 10); return { kind: 'advance', min: n, max: n };
  }
  return null;
}

// The reachable resulting DISTANCES for any movement Boost (S1 Run/Backstep, GGST
// Dash/Area Shift, and all character Special/Ultra movement boosts) from `dist`.
// Accepts either a card object or a card key string for backward compatibility.
function movementBoostReachableDist(cardOrKey, dist) {
  const card = typeof cardOrKey === 'string' ? _cardByKeyMap.get(cardOrKey) : cardOrKey;
  const spec = getBoostMoveSpec(card);
  if (!spec) {
    // Legacy fallback if called with keys before _cardByKeyMap had moveSpec
    if (cardOrKey === 'cross') {
      const r = [dist];
      for (let amt = 1; amt <= 3; amt++) r.push(amt < dist ? dist - amt : amt - dist + 1);
      return r;
    }
    if (cardOrKey === 'assault') {
      const r = [dist];
      for (let amt = 1; amt <= 4; amt++) r.push(dist + amt);
      return r;
    }
    return null;
  }
  const seen = new Set();
  const add = (d) => seen.add(Math.max(1, Math.min(BOARD_SIZE - 1, d)));
  const lo = Math.max(0, spec.min | 0);
  const hi = Math.max(lo, spec.max | 0);
  for (let amt = lo; amt <= hi; amt++) {
    if (amt === 0) { add(dist); continue; }
    if (spec.kind === 'advance' || spec.kind === 'adv_or_ret' || spec.kind === 'push_pull') {
      add(amt < dist ? dist - amt : amt - dist + 1);
    }
    if (spec.kind === 'retreat' || spec.kind === 'adv_or_ret' || spec.kind === 'push_pull') {
      add(dist + amt);
    }
    if (spec.kind === 'close') {
      add(Math.max(1, dist - amt));
    }
  }
  return seen.size ? [...seen] : null;
}

function isOppBoostDiscardBoost(card) {
  if (!card || !card.boost) return false;
  if (card.boost.discardsOppBoost || card.boost.discardsAllContinuousBoosts) return true;
  if (card.boost.choice && card.boost.choice.kind === 'boost_target') return true;
  return /discard (?:a continuous|another|target|all continuous) boost/i.test(card.boostText || '');
}

function scoreMovementBoostCard(card, hand, dist, boostMods) {
  const reachable = movementBoostReachableDist(card, dist);
  if (!reachable) return null;
  const countAt = (d) => hand.filter(c => c.uid !== card.uid && isEffectivelyInRange(c, d, boostMods)).length;
  const currentCount = countAt(dist);
  let bestCount = currentCount;
  for (const d of reachable) { const c = countAt(d); if (c > bestCount) bestCount = c; }
  let score = Math.max(0, bestCount - currentCount) * 1.5;
  const b = card && card.boost;
  if (b && (b.addToGaugeIfPassed || /pulled\s+past\s+you[^.]*gauge/i.test(card.boostText || ''))) {
    const amt = (b.moveSpec && b.moveSpec.max) || (b.choice && b.choice.amount) || 2;
    if (dist <= amt) score += 1.25;
  }
  return score;
}

// Dive's Tech (discard the opponent's active Continuous Boost) is worthless if they
// don't have one active right now — purely situational, valued off whatever's
// actually being denied. A player can have MULTIPLE continuous boosts active at once
// (nothing in this engine auto-replaces an older one when a new one is played, and
// boosts persist until consumed by that player's own next Strike or an expiry clause)
// — engine.discardOpponentContinuousBoost can target any of them by uid, so both this
// (valuing whether to play Dive at all) and chooseBoostTargetToDiscard below (choosing
// WHICH one, once Dive is being played) care about the same question: which currently-
// active opponent boost is most valuable to deny? Shared here so they can't disagree.
function scoreOppBoostThreat(targetCard, context = null) {
  if (!targetCard) return 0;
  const tb = targetCard.boost || {};
  const sm = tb.statMods || {};
  // Never strip an opponent Continuous Boost that only buffs OUR POW (e.g. Burning Dance).
  if (tb.opponentPowMod && tb.opponentPowMod > 0 && !(sm.pow > 0 || sm.spd > 0 || sm.arm > 0 || sm.grd > 0 || tb.stunImmune || tb.ignoreArmor || tb.opponentCannotMove)) {
    return 0;
  }
  let val = scoreBoostCard(targetCard) * 1.1;
  if (context && Array.isArray(context.hand) && context.dist != null) {
    const hand = context.hand;
    const inRange = hand.filter(c => !c.alwaysMiss && isEffectivelyInRange(c, context.dist, context.boostMods, context.myCharacterKey, !!context.myExceeded));
    if (tb.opponentCannotMove && inRange.length === 0) {
      val += 3.2; // locking us out of range demands immediate removal!
    }
    if (tb.rangeImmuneRanges && tb.rangeImmuneRanges.includes(context.dist) && inRange.length > 0) {
      val += 3.2; // current distance immunity blanks our entire hand!
    }
    if (hand.length > 0 && inRange.length === 0 && !tb.opponentCannotMove) {
      val *= 0.80;
    } else if (inRange.length > 0) {
      const maxArm = inRange.reduce((m, c) => Math.max(m, c.arm || 0), 0);
      const maxGrd = inRange.reduce((m, c) => Math.max(m, c.grd || 0), 0);
      const hasMidSpeed = inRange.some(c => (c.spd || 0) >= 3 && (c.spd || 0) <= 6);
      if (tb.ignoreArmor && maxArm >= 2) val *= 1.3;
      if ((sm.spd || 0) >= 2 && hasMidSpeed) val += 1.1;
      if ((sm.pow || 0) >= 2 && maxGrd >= 4) val += 0.9;
      if ((sm.pow || 0) >= 2 && (sm.spd || 0) <= 0 && (sm.arm || 0) <= 0 && !tb.ignoreArmor && !tb.stunImmune && maxGrd <= 2) {
        val *= 0.72;
      }
    }
  }
  return val;
}

function bestOpponentBoostKey(oppBoostsInPlayKeys, context = null) {
  if (!oppBoostsInPlayKeys || oppBoostsInPlayKeys.length === 0) return null;
  let bestKey = null, bestScore = -Infinity;
  for (const key of oppBoostsInPlayKeys) {
    const targetCard = _cardByKeyMap.get(key);
    if (!targetCard) continue;
    const s = scoreOppBoostThreat(targetCard, context);
    if (s > bestScore) { bestScore = s; bestKey = key; }
  }
  return bestKey;
}
function scoreTechBoostCard(oppBoostsInPlayKeys, context = null) {
  const key = bestOpponentBoostKey(oppBoostsInPlayKeys, context);
  if (!key) return 0;
  const targetCard = _cardByKeyMap.get(key);
  if (!targetCard) return 0;
  return scoreOppBoostThreat(targetCard, context);
}

function chooseBoostTargetToDiscard({ oppBoostsInPlayKeys, rng, randomness = 0, context = null }) {
  if (!oppBoostsInPlayKeys || oppBoostsInPlayKeys.length === 0) return null;
  if (randomness > 0 && rng() < randomness) {
    return oppBoostsInPlayKeys[Math.floor(rng() * oppBoostsInPlayKeys.length)];
  }
  return bestOpponentBoostKey(oppBoostsInPlayKeys, context);
}

// Ongoing value of an ALREADY-ACTIVE Continuous Boost in play (strips already-resolved
// one-shot play effects like `nowDraw` and `bonusAction` so boosts like Burning Dance
// whose only remaining effect is `Opponent has +3 POW` are correctly seen as negative).
function scoreActiveContinuousBoostValue(card, ctx = {}) {
  let s = scoreBoostCardContextual(card, ctx);
  const b = (card && card.boost) || {};
  const drawCnt = getBoostDrawCount(card);
  if (drawCnt > 0) s -= drawCnt * 0.6;
  if (b.bonusAction) s -= 1.0;
  return s;
}

function chooseSelfBoostToDiscard({ player, dist, oppPublic = null, boostMods = null }) {
  if (!player || !Array.isArray(player.boostsInPlay) || player.boostsInPlay.length === 0) return null;
  let lowest = player.boostsInPlay[0], lowestScore = Infinity;
  for (const entry of player.boostsInPlay) {
    if (!entry || !entry.card) continue;
    const s = scoreActiveContinuousBoostValue(entry.card, {
      hand: player.hand || [],
      dist,
      oppBoostsInPlay: (oppPublic && oppPublic.boostKeys) || [],
      oppPublic,
      boostMods,
      myCharacterKey: player.characterKey,
      myExceeded: !!player.exceeded,
    });
    if (s < lowestScore) { lowestScore = s; lowest = entry; }
  }
  return lowest && lowest.card ? lowest.card.uid : null;
}

// Zato-1's Eddie placement ("place Eddie in a space within this attack's Range" /
// "in any space"). Eddie is what his Specials and Ultras are measured FROM, so the
// question is purely "from which space would my hand reach?" — every candidate space
// is scored by how many cards in hand cover the distance from it to the opponent,
// tie-broken toward standing next to the opponent (which keeps the short-range cards
// live even after they move a space, and is where the printed ranges cluster).
// Returns null when there is nothing to choose from; callers treat that as declining.
function chooseEddieSpace({ spaces, opponentPos, selfPos, handRanges, rng = null, randomness = 0 }) {
  const effRng = typeof rng === 'function' ? rng : _fallbackAiRng();
  if (!spaces || spaces.length === 0) return null;
  if (randomness > 0 && effRng() < randomness) return spaces[Math.floor(effRng() * spaces.length)];
  const ranges = handRanges || [];
  let best = null;
  for (const space of spaces) {
    const d = Math.abs(space - opponentPos);
    let covered = 0;
    for (const r of ranges) if (d >= r.min && d <= r.max) covered++;
    // Distance 0 means Eddie is standing ON the opponent, which only the 0~1 cards can
    // use — hence the tie-break toward 1 rather than toward 0.
    const proximity = -Math.abs(d - 1) * 0.1;
    const score = covered + proximity + (selfPos != null ? -Math.abs(space - selfPos) * 0.001 : 0);
    if (!best || score > best.score) best = { score, space };
  }
  return best ? best.space : null;
}

// Context-aware boost scoring — the entry point call sites should actually use.
// scoreBoostCard alone can't value Run/Backstep/Tech (see their comments above): it
// has no visibility into the player's hand/distance or the opponent's active boosts.
// Strict superset of scoreBoostCard, not a separate path — everything else (Focus,
// Block, every character's continuous boosts) falls straight through unchanged.
function scoreBoostCardContextual(card, { hand, dist, oppBoostsInPlay, oppPublic = null, boostMods, myCharacterKey = null, myExceeded = false, myDeckLen = null, myReshuffleUsed = false }) {
  let base = scoreBoostCard(card);
  const b = (card && card.boost) || {};
  const sm = b.statMods || {};
  const choiceKind = b.choice && b.choice.kind;
  if (b.conditionalAttackBuff && Array.isArray(hand)) {
    const targetKey = b.conditionalAttackBuff.targetKey;
    const matchingTargets = hand.filter(c => c && c.uid !== (card && card.uid) && c.key === targetKey);
    if (matchingTargets.length > 0) {
      base += 1.8;
      if (matchingTargets.some(c => isEffectivelyInRange(c, dist, boostMods, myCharacterKey, !!myExceeded))) {
        base += 0.9;
      }
    } else {
      base *= 0.12; // do not waste a turn playing Anger Charge without Tiger Uppercut in hand
    }
  }
  if (b.forcesOpponentWildSwingOnInitiate && oppPublic && oppPublic.handCount != null) {
    base += Math.min(1.6, Math.max(0, (oppPublic.handCount - 1) * 0.35));
  }
  const hasReachableAttack = !Array.isArray(hand) || hand.length === 0 || hand.some(c => {
    if (!c || c.uid === (card && card.uid) || c.alwaysMiss) return false;
    const augMods = b.rangeMaxBonus ? { ...(boostMods || {}), rangeMaxBonus: ((boostMods && boostMods.rangeMaxBonus) || 0) + b.rangeMaxBonus } : boostMods;
    return isEffectivelyInRange(c, dist, augMods, myCharacterKey, !!myExceeded);
  });
  // Naming boosts (Parry, Shadaloo Intelligence, Intimidate, Reading, Matsuri):
  if ((choiceKind === 'card_name' || choiceKind === 'range_name') && oppPublic && oppPublic.handCount === 0) {
    return -1.2;
  }
  if ((choiceKind === 'card_name' || choiceKind === 'range_name') && oppPublic && Array.isArray(oppPublic.knownHandKeys) && oppPublic.knownHandKeys.length > 0) {
    if (choiceKind === 'card_name') {
      base += 1.1; // guaranteed discard from known hand
      if (/If a card was discarded this way,\s*Strike/i.test(card.boostText || '') && hasReachableAttack) {
        base += 1.2; // Shadaloo Intelligence also triggers a free Strike on hit!
      }
    } else if (choiceKind === 'range_name') {
      const hasKnownRanged = oppPublic.knownHandKeys.some(k => {
        const c = cardByKey(oppPublic.characterKey, k);
        return c && Array.isArray(c.range);
      });
      if (hasKnownRanged) base += 0.9;
    }
  }
  if (choiceKind === 'normal_name' && oppPublic) {
    if (oppPublic.handCount === 0) base -= 1.2;
    else if (Array.isArray(oppPublic.knownHandKeys) && oppPublic.knownHandKeys.length > 0) {
      const knownNormals = oppPublic.knownHandKeys.filter(k => {
        const c = cardByKey(oppPublic.characterKey, k);
        return c && c.type === 'normal';
      });
      if (knownNormals.length > 0 && hasReachableAttack) base += 1.0;
      else if (oppPublic.knownHandKeys.length === oppPublic.handCount && knownNormals.length === 0) base *= 0.25;
    }
  }
  const refreshM = ((card && card.boostText) || '').match(/Discard your hand\.\s*Draw\s+(\d+)/i);
  if (refreshM && Array.isArray(hand)) {
    const drawN = parseInt(refreshM[1], 10);
    const netCards = drawN - Math.max(0, hand.length - 1);
    if (netCards > 0) base += Math.max(0.5, netCards * 0.65);
    else if (netCards <= -2) base -= 1.0;
  }
  if (myReshuffleUsed && myDeckLen != null) {
    const hitDrawM = (b.continuous && card && card.boostText) ? card.boostText.match(/Hit:[^\n.]*\bDraw\s+(\d+)/i) : null;
    const eotDraw = (!b.bonusAction && !b.triggersStrike) ? 1 : 0;
    const explicitDraws = refreshM
      ? parseInt(refreshM[1], 10)
      : (getBoostDrawCount(card) + (hitDrawM ? parseInt(hitDrawM[1], 10) : 0));
    const totalDraws = explicitDraws + (myDeckLen <= 12 ? eotDraw : 0);
    if (totalDraws > 0) {
      if (explicitDraws >= myDeckLen || (myDeckLen <= 3 && totalDraws >= myDeckLen)) base -= 12.0; // never suicide via deck-out draw boost
      else if (myDeckLen <= 12) base -= totalDraws * (myDeckLen <= 5 ? 1.5 : 0.75);
    }
  }
  if (b.triggersStrike && !hasReachableAttack && !getBoostMoveSpec(card) && !refreshM) {
    base *= 0.25; // avoid mandatory Strike boost when no remaining attack in hand can reach
  }
  if (b.continuous) {
    // Win-More dampener: avoid slow double-stacking of uncancelable continuous boosts.
    if (boostMods && boostMods.hasOwnContinuousBoost && !b.nowDraw && !b.bonusAction) {
      base *= b.cancelable ? 0.78 : 0.55;
    }
    // Pure combat-stat continuous boosts (and on-hit batteries) lose urgency if nothing reaches dist.
    const freeBattery = !!(b.toGaugeInstead || b.gaugeBattery === 'start_of_turn' || b.expireToGaugeAtStartOfNextTurn || b.expireToGaugeAfterTurns);
    if (!hasReachableAttack && !b.nowDraw && !freeBattery && !b.bonusAction && !getBoostMoveSpec(card)) {
      base *= 0.55;
    }
    // Breakpoint marginal value + Hand-Parity Synergy ("Speed on Slows / Power on Fasts"):
    if (Array.isArray(hand) && hand.length > 0 && (sm.spd > 0 || sm.pow > 0)) {
      const mbSpd = (boostMods && boostMods.spd) || 0;
      const mbPow = (boostMods && boostMods.pow) || 0;
      let spdBreakpoint = false, powBreakpoint = false;
      let inRangeCount = 0, slowHeavyCount = 0, fastPokeCount = 0, allFastCount = 0;
      for (const c of hand) {
        if (!c || c.uid === (card && card.uid) || c.alwaysMiss) continue;
        if (!isEffectivelyInRange(c, dist, boostMods, myCharacterKey, !!myExceeded)) continue;
        inRangeCount++;
        const curSpd = (c.spd || 0) + mbSpd;
        const nextSpd = curSpd + (sm.spd || 0);
        if ((curSpd < 5 && nextSpd >= 5) || (curSpd < 6 && nextSpd >= 6)) spdBreakpoint = true;
        const curPow = (c.pow || 0) + mbPow;
        const nextPow = curPow + (sm.pow || 0);
        if ((curPow < 6 && nextPow >= 6) || (curPow < 7 && nextPow >= 7)) powBreakpoint = true;
        if (curSpd <= 4 && curPow >= 4) slowHeavyCount++;
        if (curSpd >= 5 && curPow <= 4) fastPokeCount++;
        if (curSpd >= 6) allFastCount++;
      }
      if (spdBreakpoint) base += 0.45;
      if (powBreakpoint) base += 0.40;
      if (sm.spd > 0) {
        if (slowHeavyCount > 0) base += 0.35; // Speed on Slows
        else if (inRangeCount > 0 && allFastCount === inRangeCount && !(sm.pow > 0)) base -= 0.25;
      }
      if (sm.pow > 0 && fastPokeCount > 0) {
        base += 0.35; // Power on Fasts
      }
    }
    // Matchup-trait boost synergy against opponent archetype.
    const oppProfile = oppPublic && oppPublic.characterKey ? characterStrategicProfile(oppPublic.characterKey) : null;
    if (oppProfile) {
      if (oppProfile.isArmoredBrawler && b.ignoreArmor) base += 1.2;
      if (oppProfile.isFragileSpeedster && ((sm.grd || 0) >= 2 || (sm.arm || 0) >= 1 || b.stunImmune)) base += 0.8;
      if (oppProfile.hasCounterThreat && (b.ignoreGuard || b.stunImmune)) base += 0.6;
    }
  }
  const oppKeys = oppBoostsInPlay || (oppPublic && oppPublic.boostKeys) || [];
  const movement = scoreMovementBoostCard(card, hand, dist, boostMods);
  let tech = 0;
  if (b.discardsAllContinuousBoosts) {
    for (const k of oppKeys) {
      const tc = _cardByKeyMap.get(k);
      if (tc) tech += scoreOppBoostThreat(tc, { hand, dist, boostMods, myCharacterKey, myExceeded, oppPublic });
    }
    if (boostMods && boostMods.hasOwnContinuousBoost && !(boostMods.opponentPowMod > 0)) {
      tech -= 1.55;
    } else if (boostMods && boostMods.opponentPowMod > 0) {
      tech += 0.8;
    }
  } else if (isOppBoostDiscardBoost(card)) {
    tech = scoreTechBoostCard(oppKeys, { hand, dist, boostMods, myCharacterKey, myExceeded, oppPublic });
  }
  let selfDiscardAdjust = 0;
  if (isOppBoostDiscardBoost(card) && !b.discardsAllContinuousBoosts && oppKeys.length === 0) {
    if (b.discardsAnyContinuousBoost && boostMods && boostMods.hasOwnContinuousBoost) {
      // No opponent boosts in play: includeSelf Tech strips Burning Dance (+POW to opponent) or harms our own boost.
      selfDiscardAdjust = (boostMods.opponentPowMod > 0) ? 0.8 : -1.8;
    } else if (movement === null) {
      // No boosts in play to discard: playing a pure Boost-Discard tech wastes a card and turn.
      return Math.min(-1.6, base - 1.6);
    }
  }
  if (b.conditionalMayTriggerStrike && dist <= 3) {
    const r1Reach = Array.isArray(hand) && hand.some(c =>
      c && c.uid !== card.uid && !c.alwaysMiss && isEffectivelyInRange(c, 1, boostMods, myCharacterKey, !!myExceeded));
    if (r1Reach) base += 0.75;
  }
  if (movement !== null) return movement + base + tech + selfDiscardAdjust;
  if (tech > 0 || isOppBoostDiscardBoost(card)) return tech + base + selfDiscardAdjust;
  return base;
}

// ---------------- Critical (see cards.js's header comment + engine.canPayCritical
// for the full rule) ----------------
function chooseCriticalPayment({ card, rng, randomness = 0, ownerCharacterKey = null, dist = null, fromWildSwing = false, oppPublic = null, myBoostMods = null, myExceeded = false, myGaugeCount = null, myPos = null, myLife = null, oppLife = null, iInitiated = true, oppKnownStrike = null, player = null }) {
  const char = CHARACTERS[ownerCharacterKey] || {};
  if (char.freeCriticalMinRange && myExceeded && dist != null && dist >= char.freeCriticalMinRange) return true;
  if (randomness > 0 && rng() < randomness) return rng() < 0.5;
  if (oppPublic != null && myPos != null && card && !card.alwaysMiss) {
    if (!hasRealCriticalValue(card, ownerCharacterKey, dist, fromWildSwing)) return false;
    const curDist = dist != null ? dist : (oppPublic.pos != null ? Math.abs(myPos - oppPublic.pos) : null);
    const answers = buildOpponentAnswerSet(oppPublic, rng, 16, 8, oppKnownStrike, null, iInitiated, curDist, myLife);
    if (answers.length) {
      const mb = myBoostMods || boostModsFromKeys([]);
      const ob = boostModsFromKeys(oppPublic.boostKeys);
      const char = CHARACTERS[ownerCharacterKey] || {};
      const exceedCost = char.exceedCost || 3;
      const reserveFloor = player
        ? computeGaugeReserveFloor(player, curDist, mb)
        : (!myExceeded ? exceedCost : 0);
      const dipsBelowFloor = myGaugeCount != null && (myGaugeCount - 1) < reserveFloor && (oppLife == null || oppLife > 6);
      const gaugeCostPenalty = GAUGE_POINT_VALUE * (dipsBelowFloor ? 1.65 : 0.95);
      let noCritEv = 0, withCritEv = 0, critLethalGain = false, stunFlipWeight = 0;
      for (const a of answers) {
        const w = a.prior != null ? a.prior : (1 / answers.length);
        const d0 = evalMatchupDetail({
          myCard: card, myPos, myBoostMods: mb,
          oppCard: a.card, oppPos: oppPublic.pos, oppBoostMods: ob,
          iInitiated, myExceeded, oppExceeded: !!oppPublic.exceeded,
          myCharacterKey: ownerCharacterKey, oppCharacterKey: oppPublic.characterKey,
          myGaugeCount: myGaugeCount || 0, oppGaugeCount: (oppPublic.gaugeKeys || []).length,
          myLife, oppLife, _forceMyCritical: false, _skipSetTimeOption: true,
        });
        const d1 = evalMatchupDetail({
          myCard: card, myPos, myBoostMods: mb,
          oppCard: a.card, oppPos: oppPublic.pos, oppBoostMods: ob,
          iInitiated, myExceeded, oppExceeded: !!oppPublic.exceeded,
          myCharacterKey: ownerCharacterKey, oppCharacterKey: oppPublic.characterKey,
          myGaugeCount: Math.max(0, (myGaugeCount || 1) - 1), oppGaugeCount: (oppPublic.gaugeKeys || []).length,
          myLife, oppLife, _forceMyCritical: true, _skipSetTimeOption: true,
        });
        noCritEv += w * d0.value;
        withCritEv += w * d1.value;
        if (oppLife != null && d1.myDmg >= oppLife && d0.myDmg < oppLife) critLethalGain = true;
        if ((!d0.oppStunned && d1.oppStunned) || (d0.myStunned && !d1.myStunned)) stunFlipWeight += w;
      }
      if (critLethalGain) return true;
      const ignGrdBonus = (card.critical && card.critical.ignoreGuard) ? 0.45 : 0;
      const flipBonus = stunFlipWeight * 0.55;
      return (withCritEv + ignGrdBonus + flipBonus - noCritEv) > gaugeCostPenalty * 0.65;
    }
  }
  return rng() < criticalPayProbability(card, ownerCharacterKey, dist, fromWildSwing);
}

// ---------------- opening-hand mulligan (see engine.performMulligan) ----------------
function scoreMulliganCard(card, characterKey = null, hand = null, oppCharacterKey = null) {
  if (!card) return -10;
  const char = characterKey && CHARACTERS[characterKey] ? CHARACTERS[characterKey] : null;
  if (char && char.wildSwingDeckPurge && card.alwaysMiss) {
    return 6.5;
  }
  const oppProfile = oppCharacterKey ? characterStrategicProfile(oppCharacterKey) : null;
  let score = (card.pow || 0) * 1.0 + (card.spd || 0) * 0.6 + (card.arm || 0) * 0.8 + (card.grd || 0) * 0.5;
  if (card.range) score += (card.range[1] - card.range[0]) * 0.4;
  const b = card.boost || {};
  const boostVal = scoreBoostCard(card);
  const moveSpec = b.force === 0 ? getBoostMoveSpec(card) : null;
  const isApproachBoost = !!(moveSpec && (moveSpec.kind === 'advance' || moveSpec.kind === 'close' || moveSpec.kind === 'move'));
  if (b.force === 0) {
    score += boostVal * 0.35;
    if (moveSpec) score += 1.2;
    if (isApproachBoost && oppProfile && oppProfile.isZonerOrTeleporter) score += 0.85;
    if (b.bonusAction || b.toGaugeInstead) score += 2.2;
    if (/exceed \(at no cost\)/i.test(card.boostText || '')) score += 3.5;
  }
  if (card.type === 'ultra') {
    const cheapOrEngine = (card.gaugeCost || 0) <= 1 || b.toGaugeInstead || b.bonusAction;
    if (cheapOrEngine) {
      score -= 0.4;
    } else {
      // Unaffordable Turn-1 Ultras cannot strike early; discount strike stats and penalize dead gauge lock.
      score -= (card.pow || 0) * 0.65 + (card.spd || 0) * 0.35 + (card.gaugeCost || 2) * 1.15 + 1.2;
      if (Array.isArray(hand)) {
        const heavyUltras = hand.filter(c => c && c.type === 'ultra' && (c.gaugeCost || 0) >= 2 && !((c.boost || {}).toGaugeInstead || (c.boost || {}).bonusAction)).length;
        if (heavyUltras >= 2) score -= 1.2;
      }
    }
  } else if (card.alwaysMiss && !b.toGaugeInstead && !b.bonusAction && !b.nowDraw) {
    // Passive always-miss normals/blocks clog Turn-1 offense unless boost/economy justifies keeping them.
    score -= 2.25;
  }
  if (char && char.wildSwingDeckPurge && card.range && card.range[0] === 1 && card.range[1] === 1 && (card.pow || 0) <= 4) {
    score += 1.4;
  }
  if (!card.alwaysMiss && card.type !== 'ultra' && isEffectivelyInRange(card, 4, null, characterKey, false)) {
    score += 1.05;
    if (oppProfile && oppProfile.isZonerOrTeleporter) score += 0.6;
  } else if (isApproachBoost && Array.isArray(hand)) {
    const closeHeavy = hand.filter(c => c && c.range && c.range[1] <= 2 && !c.alwaysMiss).length;
    if (closeHeavy >= 2) score += 0.55;
  }
  if (Array.isArray(hand) && card.range && !card.alwaysMiss) {
    const band = card.range[1] >= 4 ? 'far' : (card.range[1] >= 2 ? 'mid' : 'close');
    const sameBandCount = hand.filter(c => {
      if (!c || !c.range || c.alwaysMiss) return false;
      const b2 = c.range[1] >= 4 ? 'far' : (c.range[1] >= 2 ? 'mid' : 'close');
      return b2 === band;
    }).length;
    if (char && char.prefersRangeDiversity) {
      if (sameBandCount === 1) score += 1.2;
      else if (sameBandCount >= 3) score -= 0.7;
    } else {
      if (sameBandCount === 1 && (band === 'mid' || band === 'far')) score += 0.85;
      else if (sameBandCount >= 3 && band === 'close' && !(char && char.wildSwingDeckPurge)) score -= 0.75;
    }
    if (card.type !== 'ultra' && !(char && char.prefersRangeDiversity && band === 'close')) {
      const sameKeyCount = hand.filter(c => c && c.key === card.key).length;
      if (sameKeyCount >= 2) score += 1.45;
    }
  }
  if (oppProfile) {
    if (oppProfile.isZonerOrTeleporter) {
      if (card.range && card.range[1] >= 3 && !card.alwaysMiss) score += 0.55;
      if (card.range && card.range[1] === 1 && (card.spd || 0) <= 3 && !isApproachBoost && !(char && char.wildSwingDeckPurge)) {
        score -= 0.6;
      }
    } else if (oppProfile.preferredDist <= 2) {
      if (!card.alwaysMiss && (card.spd || 0) >= 5) score += 0.5;
      if ((card.grd || 0) >= 5 || (card.arm || 0) >= 2) score += 0.45;
    }
  }
  return score;
}

function chooseMulliganSetAside(hand, rng, randomness = 0, characterKey = null, oppCharacterKey = null) {
  if (hand.length === 0) return [];
  if (randomness > 0 && rng() < randomness) {
    return hand.filter(() => rng() < 0.3).map(c => c.uid);
  }
  const scored = hand.map(c => ({ uid: c.uid, card: c, score: scoreMulliganCard(c, characterKey, hand, oppCharacterKey) }));
  scored.sort((a, b) => a.score - b.score);
  const softCap = Math.max(2, Math.floor(hand.length * 0.6));
  const threshold = 3.5;
  const severeBrickThreshold = 2.0;
  const setAside = [];
  for (const s of scored) {
    if (s.score >= threshold) break;
    if (setAside.length >= softCap && s.score >= severeBrickThreshold) break;
    setAside.push(s.uid);
  }
  return setAside;
}

// ---------------- Marginal Retention Value (MRV) Force/Gauge payment ----------------
// Computes how painful it is to discard `card` from `zone` ('hand' | 'gauge') as Force.
// Lower cost = more disposable. Decays preservation premiums to 0 when `lethalEmergency`
// is true so survival/lethal overrides long-term economy.
//
// Universal economy mechanics modeled here:
//  1. Hand-limit spillover discount: at/near maxHandSize (7, or 9 for Goldlewis), spending
//     a hand card prevents an end-of-turn forced discard, making it nearly free Force.
//  2. Unaffordable 2-Force Ultra pitching: an Ultra whose Gauge cost is out of reach
//     (and isn't a sealed/free-Burst engine piece) is prime 2-Force fodder that preserves
//     two playable Normals/Specials.
//  3. Live EX-pair protection: holding 2+ copies of a playable Normal/Special in hand
//     adds a retention premium so Force payments don't break live EX pairs casually.
//  4. Hand-vs-Gauge arbitrage: compares Gauge against real Exceed + live Ultra + Cancel
//     floors so surplus Gauge is spent before cannibalizing a thin live hand.
function computeGaugeReserveFloor(player, dist = null, boostMods = null) {
  if (!player) return 0;
  const char = CHARACTERS[player.characterKey] || null;
  if (char && char.gaugeIsBoostArmory) return Infinity;
  const gaugeLen = Array.isArray(player.gauge) ? player.gauge.length : 0;
  const exceedCost = (char && char.exceedCost != null) ? char.exceedCost : 2;
  const wantsExceed = !!(char && !player.exceeded && char.canExceedAction !== false && !char.exceedIsPenalty);
  const exceedTarget = wantsExceed ? (exceedCost + (char.preferredExceedReserveGauge || 0)) : 0;
  const hand = Array.isArray(player.hand) ? player.hand : [];
  const mb = boostMods || boostModsFromKeys((player.boostsInPlay || []).map(b => b && b.card ? b.card.key : b));
  let liveUltraNeed = 0;
  let wantsCancel = 0;
  for (let i = 0; i < hand.length; i++) {
    const h = hand[i];
    if (!h) continue;
    if (h.type === 'ultra' && !h.alwaysMiss) {
      const gCost = effectiveUltraGaugeCost(h, player.characterKey, !!player.exceeded, player.overdrive, hand.length);
      if (gCost > 0 && gCost <= gaugeLen && (dist == null || isEffectivelyInRange(h, dist, mb, player.characterKey, !!player.exceeded))) {
        if (gCost > liveUltraNeed) liveUltraNeed = gCost;
      }
    }
    if (h.boost && h.boost.cancelable && (h.boost.force || 0) === 0 && scoreBoostCard(h) >= 1.5) {
      wantsCancel = 1;
    }
  }
  return Math.max(exceedTarget, liveUltraNeed, wantsCancel);
}

function isUnaffordableHandUltra(card, player, handLen = null, gaugeLen = null) {
  if (!card || card.type !== 'ultra') return false;
  const char = player && CHARACTERS[player.characterKey] ? CHARACTERS[player.characterKey] : null;
  if (char && char.sealsUltras) return false;
  if (card.boost && card.boost.bonusAction && (card.boost.force || 0) === 0 && getBoostDrawCount(card) >= 2) {
    return false; // Astral Heat free Burst
  }
  if (card.boost && (card.boost.force || 0) === 0 && scoreBoostCard(card) >= 2.2) {
    return false; // High-value free engine boost
  }
  const hLen = handLen != null ? handLen : (player && Array.isArray(player.hand) ? player.hand.length : 0);
  const gLen = gaugeLen != null ? gaugeLen : (player && Array.isArray(player.gauge) ? player.gauge.length : 0);
  const gCost = effectiveUltraGaugeCost(card, player ? player.characterKey : null, !!(player && player.exceeded), player ? player.overdrive : null, hLen);
  return gCost >= 2 && gCost > gLen + 1;
}

function computeForceDiscardCost(card, { player, zone = 'hand', lethalEmergency = false, dist = null, boostMods = null, afterEndTurnDraw = false }) {
  const char = player && CHARACTERS[player.characterKey] ? CHARACTERS[player.characterKey] : null;
  const survivalFactor = lethalEmergency ? 0.0 : 1.0;
  const hand = (player && Array.isArray(player.hand)) ? player.hand : [];
  const gauge = (player && Array.isArray(player.gauge)) ? player.gauge : [];
  const handLen = hand.length;
  const gaugeLen = gauge.length;
  const maxHand = (char && char.maxHandSize) || 7;
  const mb = boostMods || boostModsFromKeys((player && player.boostsInPlay || []).map(b => b && b.card ? b.card.key : b));

  let cost = 1.0 + (card.pow || 0) * 0.12 + (card.spd || 0) * 0.08 + scoreBoostCard(card) * 0.15;
  const inRangeHand = dist != null && zone === 'hand' && !card.alwaysMiss &&
    isEffectivelyInRange(card, dist, mb, player ? player.characterKey : null, !!(player && player.exceeded));

  if (card.type === 'ultra') {
    const gCost = effectiveUltraGaugeCost(card, player ? player.characterKey : null, !!(player && player.exceeded), player ? player.overdrive : null, handLen);
    if (zone === 'hand' && isUnaffordableHandUltra(card, player, handLen, gaugeLen)) {
      // Unaffordable Ultra in hand is prime 2-Force fodder: pitching 1 card generates 2 Force
      // while preserving two playable Normals/Specials.
      cost -= 0.55 * survivalFactor;
    } else if (zone === 'hand' && gCost <= gaugeLen && (dist == null || inRangeHand)) {
      cost += 0.55 * survivalFactor; // live castable Ultra
    } else {
      cost += 0.35; // baseline value of 2-Force Ultra
    }
  }
  if (inRangeHand) {
    cost += 0.45; // prefer pitching dead-range cards over live threats
  }
  // Hand-limit spillover discount: at or above maxHandSize (7, or 9 for Goldlewis), spending
  // a hand card avoids an end-of-turn forced discard, making hand Force dramatically cheaper.
  if (zone === 'hand' && handLen >= maxHand) {
    cost -= afterEndTurnDraw ? 0.85 : 0.65;
  } else if (zone === 'hand' && afterEndTurnDraw && handLen === maxHand - 1) {
    cost -= 0.25;
  }
  if (survivalFactor > 0 && zone === 'hand' && card.boost && card.boost.bonusAction && (card.boost.force || 0) === 0 && getBoostDrawCount(card) >= 2) {
    // Astral Heat "Burst" ("Draw 2. Seal this and take another action.") nets 2 fresh cards
    // and costs 0 actions — never pitch it as Force fodder before using its Burst!
    cost += 2.8 * survivalFactor;
  }
  // Live EX-pair protection: avoid breaking an in-hand EX pair when non-pair fodder exists.
  if (survivalFactor > 0 && zone === 'hand' && card.type !== 'ultra' && !card.alwaysMiss && handLen >= 2) {
    const handCopies = hand.filter(c => c && c.key === card.key).length;
    if (handCopies >= 2) {
      cost += (inRangeHand ? 0.75 : 0.45) * survivalFactor;
    }
  }
  if (survivalFactor > 0 && char) {
    // Jack-O Gauge Armory: stocked Continuous Boosts in Gauge are her live weapon rack.
    if (char.gaugeIsBoostArmory && zone === 'gauge' && card.boost && card.boost.continuous) {
      cost += 3.5 * survivalFactor;
    }
    // Happy Chaos Seal-vs-Discard: pitching a 1G Ultra as Force permanently discards it
    // instead of letting it enter the recoverable Sealed area.
    if (char.sealsUltras && card.type === 'ultra') {
      cost += 4.0 * survivalFactor;
    }
    // Leo / I-No Reverse Mulligan: keep Block out of discard/reshuffle when possible.
    if (char.wildSwingDeckPurge && zone === 'hand' && card.alwaysMiss) {
      cost += 1.2 * survivalFactor;
    }
    // Nagoriyuki pre-reshuffle Normal survival: keep Normals when deck is thinning before reshuffle.
    if (char.exceedIsPenalty && zone === 'hand' && card.type === 'normal' && !player.reshuffleUsed && (player.deck || []).length <= 10) {
      cost += 2.2 * survivalFactor;
    }
    // Last-Copy Mixup Preservation: protect the sole remaining copy in hand+deck of a
    // unique cornerstone role (Speed >= 6 check, defensive reversal, Ignore Armor, Guard >= 5 defense, R4+ projectile).
    if (zone === 'hand' && player) {
      const liveCopies = [...hand, ...(player.deck || [])].filter(c => c.key === card.key).length;
      const isDefReversal = !!(card.hooks && card.hooks.spdBonusIfDefending >= 2);
      const isCornerstone = (card.spd || 0) >= 6 || (card.grd || 0) >= 5 || isDefReversal ||
        !!(card.hooks && card.hooks.ignoreArmor) ||
        !!(card.range && card.range[1] >= 4 && (card.pow || 0) >= 3);
      if (liveCopies <= 1 && isCornerstone) {
        cost += 1.6 * survivalFactor;
      }
      if (isDefReversal && dist != null && dist <= 2) {
        cost += 0.4 * survivalFactor;
      }
    }
  }
  // Hand-vs-Gauge arbitrage: protect Gauge up to the real Exceed / live-Ultra / Cancel floor,
  // but spend surplus Gauge preferentially over live hand cards (especially on a thin hand).
  if (zone === 'gauge' && !(char && char.gaugeIsBoostArmory)) {
    const gaugeFloor = computeGaugeReserveFloor(player, dist, mb);
    if (gaugeLen <= gaugeFloor) {
      cost += 0.9 * survivalFactor;
    } else {
      // Surplus Gauge: cheaper than cannibalizing live hand cards, especially with thin hand.
      cost -= 0.45 + (handLen <= 3 ? 0.35 : 0);
    }
  }
  return Math.max(0.05, cost);
}

// Minimum-MRV DP solver mirroring native/src/lib.rs's `choose_force_payment`
// (allows legal Force overpayment when exact payment is impossible, tie-breaks on
// least wasted Force). Matches engine.forceValueOfCard: Ultras = 2 Force from both
// Hand and Gauge; Normals/Specials = 1 Force. Returns `{ uids, totalCost, totalForce }`
// or null if unaffordable.
function pickForceCardsMRVWithCost(player, target, excludeUids = null, opts = {}) {
  if (target <= 0) return { uids: [], totalCost: 0, totalForce: 0 };
  const excluded = excludeUids instanceof Set ? excludeUids
    : Array.isArray(excludeUids) ? new Set(excludeUids)
    : (excludeUids ? new Set([excludeUids]) : new Set());
  const entries = [];
  for (const c of (player.hand || [])) {
    if (excluded.has(c.uid) || c.isFatality || c.type === 'fatality') continue;
    entries.push({
      uid: c.uid,
      force: c.type === 'ultra' ? 2 : 1,
      cost: computeForceDiscardCost(c, { player, zone: 'hand', ...opts }),
    });
  }
  for (const c of (player.gauge || [])) {
    if (excluded.has(c.uid) || c.isFatality || c.type === 'fatality') continue;
    entries.push({
      uid: c.uid,
      force: c.type === 'ultra' ? 2 : 1,
      cost: computeForceDiscardCost(c, { player, zone: 'gauge', ...opts }),
    });
  }
  // 0/1 knapsack DP over target Force (capped at target; overpayment lands in dp[target]).
  const dp = new Array(target + 1).fill(null);
  dp[0] = { cost: 0, force: 0, uids: [] };
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.force <= 0) continue;
    for (let prev = target; prev >= 0; prev--) {
      const cur = dp[prev];
      if (!cur) continue;
      const nextS = Math.min(target, prev + e.force);
      const excessForce = Math.max(0, (prev + e.force) - target);
      const nextCost = cur.cost + e.cost + excessForce * 1.1;
      const nextForce = cur.force + e.force;
      const old = dp[nextS];
      if (!old || nextCost < old.cost - 1e-9 || (Math.abs(nextCost - old.cost) <= 1e-9 && nextForce < old.force)) {
        dp[nextS] = { cost: nextCost, force: nextForce, uids: [...cur.uids, e.uid] };
      }
    }
  }
  if (!dp[target]) return null;
  return { uids: dp[target].uids, totalCost: dp[target].cost, totalForce: dp[target].force };
}

// Convenience wrapper returning just the card uid array or null if unaffordable.
function pickForceCardsMRV(player, target, excludeUids = null, opts = {}) {
  const res = pickForceCardsMRVWithCost(player, target, excludeUids, opts);
  return res ? res.uids : null;
}

// Dynamic Change Cards planner (CC1-CC4, 2-Force Ultra pitching, & surplus Gauge-burn CC).
// Evaluates exact dead-weight cards in hand and surplus Gauge above Exceed/Ultra reserves,
// returning up to 3 legal, deck-safe candidate plans for `planCandidateActions`.
function buildChangeCardsPlans(mePublicFull, dist, myBoostMods = null, oppPublic = null) {
  if (!mePublicFull) return [];
  const hand = Array.isArray(mePublicFull.hand) ? mePublicFull.hand : [];
  const gauge = Array.isArray(mePublicFull.gauge) ? mePublicFull.gauge : [];
  if (hand.length === 0 && gauge.length === 0) return [];
  const char = CHARACTERS[mePublicFull.characterKey] || {};
  const maxHand = char.maxHandSize || 7;
  const deckLen = Array.isArray(mePublicFull.deck) ? mePublicFull.deck.length : 0;
  const discardLen = Array.isArray(mePublicFull.discard) ? mePublicFull.discard.length : 0;
  const reshuffleUsed = !!mePublicFull.reshuffleUsed;
  const maxSafeDraws = reshuffleUsed
    ? Math.max(0, deckLen - 2)
    : Math.min(6, Math.max(0, deckLen + discardLen - 1));
  if (maxSafeDraws < 2) return []; // Change Cards always draws at least 1 + 1 EoT

  const mb = myBoostMods || boostModsFromKeys((mePublicFull.boostsInPlay || []).map(b => b && b.card ? b.card.key : b));
  const lethalEmergency = (mePublicFull.life != null && mePublicFull.life <= 8) || (oppPublic && oppPublic.life <= 6);
  const hasGuileBonus = typeof char.changeCardsForceBonus === 'function';

  const handEntries = hand.map((c, idx) => {
    const fVal = c.type === 'ultra' ? 2 : 1;
    const reaches = !c.alwaysMiss && isEffectivelyInRange(c, dist, mb, mePublicFull.characterKey, !!mePublicFull.exceeded);
    const goodFreeBoost = !!(c.boost && (c.boost.force || 0) === 0 && scoreBoostCard(c) >= 1.8);
    const unafUltra = isUnaffordableHandUltra(c, mePublicFull, hand.length, gauge.length);
    const isDead = unafUltra || (!c.alwaysMiss && !reaches && !goodFreeBoost);
    const baseCost = computeForceDiscardCost(c, {
      player: mePublicFull, zone: 'hand', dist, lethalEmergency, boostMods: mb, afterEndTurnDraw: true,
    });
    const ccScore = baseCost - (unafUltra ? 0.55 : 0) - (isDead ? 0.35 : 0);
    return { card: c, uid: c.uid, idx, zone: 'hand', fVal, isDead, unafUltra, cost: ccScore };
  }).sort((a, b) => a.cost - b.cost);

  const gaugeFloor = computeGaugeReserveFloor(mePublicFull, dist, mb);
  const surplusGaugeCap = char.gaugeIsBoostArmory
    ? 0
    : Math.max(hasGuileBonus && gauge.length > 0 ? 1 : 0, Math.max(0, gauge.length - gaugeFloor));

  const gaugeEntries = surplusGaugeCap > 0
    ? gauge.map(c => ({
        card: c,
        uid: c.uid,
        idx: -1,
        zone: 'gauge',
        fVal: c.type === 'ultra' ? 2 : 1,
        isDead: false,
        unafUltra: false,
        cost: computeForceDiscardCost(c, {
          player: mePublicFull, zone: 'gauge', dist, lethalEmergency, boostMods: mb, afterEndTurnDraw: true,
        }),
      })).sort((a, b) => a.cost - b.cost).slice(0, surplusGaugeCap)
    : [];

  const makePlan = (items, tag) => {
    if (!items || items.length === 0) return null;
    let forceValue = 0, handSpent = 0, gaugeSpent = 0, deadReplaced = 0, ultraHandPitched = 0, usedBits = 0;
    const uids = [];
    for (const it of items) {
      uids.push(it.uid);
      forceValue += it.fVal;
      if (it.zone === 'hand') {
        handSpent++;
        if (it.isDead) deadReplaced++;
        if (it.unafUltra) ultraHandPitched++;
        if (it.idx >= 0 && it.idx < 30) usedBits |= (1 << it.idx);
      } else {
        gaugeSpent++;
      }
    }
    const bonusDraw = (gaugeSpent > 0 && hasGuileBonus)
      ? (char.changeCardsForceBonus(mePublicFull, { spent: items.map(i => i.card), spentFromGauge: gaugeSpent }) || 0)
      : 0;
    const totalDraws = forceValue + bonusDraw + 1; // +1 end-of-turn draw
    if (totalDraws > maxSafeDraws) return null;
    const projectedHand = hand.length - handSpent + totalDraws;
    if (projectedHand > maxHand + 2) return null; // avoid severe wasteful overdraw
    return {
      type: 'changecards',
      n: uids.length,
      uids,
      forceValue,
      bonusDraw,
      handSpent,
      gaugeSpent,
      deadReplaced,
      ultraHandPitched,
      usedBits,
      _tag: tag,
    };
  };

  const plans = [];
  const seen = new Set();
  const pushPlan = (p) => {
    if (!p) return;
    const sig = p.uids.slice().sort().join(',');
    if (seen.has(sig)) return;
    seen.add(sig);
    plans.push(p);
  };

  const deadHand = handEntries.filter(e => e.isDead);
  const unafUltras = handEntries.filter(e => e.unafUltra);

  // 1. Standalone 2-Force Ultra pitch (1 dead card -> 2 Force -> +2 net cards in hand!)
  if (unafUltras.length > 0 && hand.length <= maxHand) {
    pushPlan(makePlan([unafUltras[0]], 'ultra_pitch'));
  }

  // 2. Targeted Dead-Hand Sculpt (CC1..CC4 covering actual dead cards in hand)
  if (deadHand.length > 0) {
    const maxDeadCount = Math.min(4, deadHand.length);
    const fullDeadItems = [];
    let runningDraws = 1; // EoT draw
    for (let i = 0; i < maxDeadCount; i++) {
      const nextDraws = runningDraws + deadHand[i].fVal;
      const nextHand = hand.length - (i + 1) + nextDraws;
      if (nextDraws > maxSafeDraws || nextHand > maxHand + 1) break;
      fullDeadItems.push(deadHand[i]);
      runningDraws = nextDraws;
    }
    if (fullDeadItems.length > 0) pushPlan(makePlan(fullDeadItems, 'dead_sculpt'));
    // If pitching 3-4 dead cards, also offer a lighter CC1/CC2 option for comparison
    if (fullDeadItems.length >= 3) {
      pushPlan(makePlan(fullDeadItems.slice(0, 2), 'dead_sculpt_light'));
    }
  }

  // 3. Surplus Gauge-Burn CC (spend excess Gauge for pure card advantage without losing hand cards)
  if (gaugeEntries.length > 0 && hand.length <= maxHand - 1) {
    const gPick = [];
    let gDraws = 1;
    const maxG = Math.min(2, gaugeEntries.length);
    for (let i = 0; i < maxG; i++) {
      const bExtra = (i === 0 && hasGuileBonus)
        ? (char.changeCardsForceBonus(mePublicFull, { spent: [gaugeEntries[i].card], spentFromGauge: 1 }) || 0)
        : 0;
      const nextDraws = gDraws + gaugeEntries[i].fVal + bExtra;
      if (nextDraws > maxSafeDraws || hand.length + nextDraws > maxHand + 1) break;
      gPick.push(gaugeEntries[i]);
      gDraws = nextDraws;
    }
    if (gPick.length > 0) {
      pushPlan(makePlan(gPick, 'gauge_burn'));
      // If we also have 1 dead hand card and a thin hand, combine 1 dead hand + 1 surplus Gauge
      if (deadHand.length > 0 && hand.length <= 4 && plans.length < 3) {
        pushPlan(makePlan([deadHand[0], gPick[0]], 'hybrid_gauge_dead'));
      }
    }
  }

  // 4. Conservative fallback CC1 when no strictly dead cards exist (lets planner compare vs Prepare)
  if (plans.length === 0 && handEntries.length > 0) {
    pushPlan(makePlan([handEntries[0]], 'cc1_fallback'));
  }

  return plans.slice(0, 3);
}

// Runtime Change Cards UID selector used by ui.js when executing a Change Cards action
// without pre-selected `action.uids` (or validating pre-selected UIDs).
function chooseChangeCardsUids(player, count, dist = null, boostMods = null, oppPublic = null) {
  if (!player) return [];
  const hand = Array.isArray(player.hand) ? player.hand : [];
  const gauge = Array.isArray(player.gauge) ? player.gauge : [];
  const char = CHARACTERS[player.characterKey] || {};
  const mb = boostMods || boostModsFromKeys((player.boostsInPlay || []).map(b => b && b.card ? b.card.key : b));
  const lethalEmergency = (player.life != null && player.life <= 8) || (oppPublic && oppPublic.life <= 6);
  const targetN = Math.max(1, Math.min(count || 1, hand.length + gauge.length));
  const gaugeFloor = computeGaugeReserveFloor(player, dist, mb);
  const hasGuileBonus = typeof char.changeCardsForceBonus === 'function';
  const surplusGaugeCap = char.gaugeIsBoostArmory
    ? 0
    : Math.max(hasGuileBonus && gauge.length > 0 ? 1 : 0, Math.max(0, gauge.length - gaugeFloor));

  const candidates = [];
  for (const c of hand) {
    const unafUltra = isUnaffordableHandUltra(c, player, hand.length, gauge.length);
    const reaches = !c.alwaysMiss && dist != null && isEffectivelyInRange(c, dist, mb, player.characterKey, !!player.exceeded);
    const goodFreeBoost = !!(c.boost && (c.boost.force || 0) === 0 && scoreBoostCard(c) >= 1.8);
    const isDead = unafUltra || (dist != null && !c.alwaysMiss && !reaches && !goodFreeBoost);
    const cost = computeForceDiscardCost(c, {
      player, zone: 'hand', dist, lethalEmergency, boostMods: mb, afterEndTurnDraw: true,
    }) - (unafUltra ? 0.55 : 0) - (isDead ? 0.35 : 0);
    candidates.push({ uid: c.uid, zone: 'hand', cost });
  }
  if (surplusGaugeCap > 0) {
    const gScored = gauge.map(c => ({
      uid: c.uid,
      zone: 'gauge',
      cost: computeForceDiscardCost(c, {
        player, zone: 'gauge', dist, lethalEmergency, boostMods: mb, afterEndTurnDraw: true,
      }) - (hasGuileBonus ? 0.8 : 0),
    })).sort((a, b) => a.cost - b.cost);
    candidates.push(...gScored.slice(0, surplusGaugeCap));
  }
  candidates.sort((a, b) => a.cost - b.cost);
  const chosen = candidates.slice(0, targetN).map(e => e.uid);
  if (hasGuileBonus && gauge.length > 0 && !chosen.some(u => gauge.some(g => g.uid === u))) {
    chosen.push(gauge[0].uid);
  }
  return chosen;
}

// Smart Cancel evaluator replacing the blind `gaugeCount > exceedCost` hard reserve.
// Honors a planner-generated `cancelPlan`, always cancels if the post-boost board has
// `certainLethal`, and otherwise weighs immediate Strike EV + Cancel character bonuses
// (Sol's +POW, Ky's Cancel movement, Chipp's Exceed draw) against Gauge opportunity cost.
function shouldAICancel({ player, oppPublic, boostCard, cancelPlan = null, dist = null, myBoostMods = null, rng = null }) {
  const effRng = typeof rng === 'function' ? rng : _fallbackAiRng();
  const gaugeCount = (player.gauge || []).length;
  if (!boostCard || !boostCard.boost || !boostCard.boost.cancelable || gaugeCount < 1) return false;
  if (cancelPlan && cancelPlan.followUp) return true;
  const char = CHARACTERS[player.characterKey] || {};
  const d = dist != null ? dist : (oppPublic ? Math.abs(player.pos - oppPublic.pos) : 1);
  const mods = myBoostMods || boostModsFromKeys((player.boostsInPlay || []).map(b => b.card ? b.card.key : b));
  const ob = oppPublic ? boostModsFromKeys(oppPublic.boostKeys) : boostModsFromKeys([]);
  if (oppPublic && certainLethal({ mePublicFull: player, oppPublic, dist: d, myBoostMods: mods, rng: effRng })) {
    return true;
  }
  const exceedCost = char.exceedCost != null ? char.exceedCost : 2;
  const canExceedAfterCancel = !player.exceeded && char.canExceedAction !== false && !char.exceedIsPenalty && (gaugeCount - 1) >= exceedCost;
  const liveAttacks = (player.hand || []).filter(c =>
    isEffectivelyInRange(c, d, mods, player.characterKey, player.exceeded) && (c.pow || 0) > 0 &&
    (effectiveUltraGaugeCost(c, player.characterKey, !!player.exceeded, player.overdrive, (player.hand || []).length) <= gaugeCount - 1)
  );
  if (liveAttacks.length === 0) {
    if (canExceedAfterCancel && (gaugeCount - 1) >= exceedCost + (char.preferredExceedReserveGauge || 0)) return true;
    return false;
  }
  const oppLowLife = oppPublic && oppPublic.life <= 8;
  const oppThreatBoost = !!(ob && ob.hasOwnContinuousBoost);
  const hasCancelPayoff = !!(char.powBonusIfCanceledThisTurn || char.onCancel);
  const reserveFloor = computeGaugeReserveFloor(player, d, mods);
  const cancelPow = char.powBonusIfCanceledThisTurn ? (player.exceeded ? 2 : 1) : 0;
  const postMods = cancelPow ? { ...mods, pow: (mods.pow || 0) + cancelPow } : mods;
  const baselineOpp = { key: 'sweep', name: 'Sweep', type: 'normal', range: [1, 3], pow: 5, spd: 2, arm: 0, grd: 4 };
  const bestPostEv = Math.max(...liveAttacks.map(c => evalMatchup({
    myCard: c, myPos: player.pos, myBoostMods: postMods,
    oppCard: baselineOpp, oppPos: oppPublic ? oppPublic.pos : (player.pos + d), oppBoostMods: ob,
    iInitiated: true, myExceeded: !!player.exceeded, oppExceeded: !!(oppPublic && oppPublic.exceeded),
    myCharacterKey: player.characterKey, oppCharacterKey: oppPublic ? oppPublic.characterKey : null,
    myGaugeCount: gaugeCount - 1, oppGaugeCount: oppPublic && oppPublic.gaugeKeys ? oppPublic.gaugeKeys.length : 0,
    myLife: player.life, oppLife: oppPublic ? oppPublic.life : 30,
  })));
  if (hasCancelPayoff) {
    if (player.exceeded) return true;
    if (gaugeCount > exceedCost + 1) return true;
    if (oppLowLife && bestPostEv > 0.35) return true;
    if (gaugeCount <= exceedCost) return false;
    return bestPostEv > 0.35;
  }
  if (oppLowLife && bestPostEv > 0.20) return true;
  if (oppThreatBoost && bestPostEv > 0.45 && gaugeCount >= reserveFloor) return true;
  if ((gaugeCount - 1) < reserveFloor) return bestPostEv >= 1.35;
  return bestPostEv > 0.15;
}

// Fully-random legal action — used both as the difficulty "randomness" override and as
// the literal baseline a Warrior/Student sometimes falls back to. Mirrors the actions
// chooseAction can return (same shapes runAITurn expects).
function pickRandomLegalAction({ mePublicFull, canExceed, rng }) {
  const opts = ['prepare', 'move', 'changecards', 'strike'];
  if (mePublicFull.hand.length > 0) opts.push('boost');
  if (canExceed) opts.push('exceed');
  const pick = opts[Math.floor(rng() * opts.length)];
  if (pick === 'move') return { type: 'move', target: Math.floor(rng() * 9) };
  if (pick === 'changecards') return { type: 'changecards', n: 1 + Math.floor(rng() * Math.max(1, mePublicFull.hand.length)) };
  if (pick === 'boost') return { type: 'boost', uid: mePublicFull.hand[Math.floor(rng() * mePublicFull.hand.length)].uid };
  return { type: pick };
}

// ---------------- Boost-vs-strike timing ----------------
// A much cheaper stand-in for chooseStrikeCard's full nested best-response search
// (which is O(samples * myCandidates * sampledOpponentHandSize) — too expensive to
// run twice per chooseAction decision, see estimateBoostTimingValue below). Instead
// of finding the opponent's best response to each of my cards, this samples a
// single random plausible opponent card per draw and averages — a noisier,
// non-adversarial estimate, but since baseline and boosted both use the identical
// method, the bias mostly cancels out in the DELTA between them, which is all this
// is used for. O(samples * myCandidates) — no inner search over the opponent's hand.
function quickBestStrikeValue({ hand, myPos, oppPublic, rng, myBoostMods, myExceeded, myCharacterKey, samples }) {
  const validHand = hand.filter(c => isCardValidForStrike(myCharacterKey, myExceeded, c));
  if (!validHand.length) return 0;
  const ob = boostModsFromKeys(oppPublic.boostKeys);
  const oppExceeded = !!oppPublic.exceeded;
  const totals = validHand.map(() => 0);
  let n = 0;
  for (let s = 0; s < samples; s++) {
    const sampledHand = sampleOpponentHand(oppPublic, rng);
    if (!sampledHand.length) continue;
    const opp = sampledHand[Math.floor(rng() * sampledHand.length)];
    n++;
    for (let i = 0; i < validHand.length; i++) {
      totals[i] += evalMatchup({
        myCard: validHand[i], myPos, myBoostMods,
        oppCard: opp, oppPos: oppPublic.pos, oppBoostMods: ob,
        iInitiated: true, myExceeded, oppExceeded,
        myCharacterKey, oppCharacterKey: oppPublic.characterKey,
      });
    }
  }
  if (n === 0) return 0;
  let best = -Infinity;
  for (let i = 0; i < validHand.length; i++) {
    const avg = totals[i] / n;
    if (avg > best) best = avg;
  }
  return best;
}

// For a CONTINUOUS boost specifically (its value is entirely about improving a
// FUTURE strike, unlike a one-shot boost like Focus's Reading or Block's naming,
// whose value is direct and already captured by scoreBoostCard below), estimate
// whether playing it now is actually worth trading away — or delaying — this
// turn's strike. Compares "my best strike score with this card still in hand,
// unboosted" against "my best strike score with the card gone from hand (it's
// consumed into boostsInPlay) but its continuous effect now live" — via
// quickBestStrikeValue above rather than the full chooseStrikeCard machinery, since
// this runs on every non-strike decision where a continuous boost is in hand (not
// once per actual strike) and the full nested search measurably slowed the test
// suite by roughly an order of magnitude when tried directly.
// `iAmInitiator: true` is a simplifying assumption (this estimates "how good my
// next self-initiated strike looks," which is the natural planning frame for
// deciding whether to invest a turn in setup — it doesn't try to model whether
// the opponent strikes first before that happens). Returns a signed delta:
// positive means boosting looks like a real upgrade over striking with the hand
// as-is; negative means the card was doing more work staying in hand.
function estimateBoostTimingValue({ card, hand, myPos, oppPublic, rng, myBoostMods, myExceeded, myCharacterKey, samples = 12 }) {
  const boost = card.boost || {};
  const restHand = hand.filter(c => c.uid !== card.uid);
  if (restHand.length === 0) return 0; // nothing left to strike with afterward — not modeled, don't credit it
  const baseMods = myBoostMods || { pow: 0, spd: 0, arm: 0, grd: 0, ignoreArmor: false, rangeImmuneRanges: [], stunImmune: false, opponentPowMod: 0, hasOwnContinuousBoost: false };
  const dist = Math.abs(myPos - oppPublic.pos);

  // Cross's Run / Assault's Backstep change WHERE I strike from, not my stats — a
  // different shape of "what does boosting set up" than continuous boosts below, but
  // still exactly the question quickBestStrikeValue answers: my best achievable
  // strike, now from a different distance instead of with different stat mods.
  // Evaluates every distance the boost could reach (see movementBoostReachableDist)
  // and keeps the best, since "up to N" is the player's choice of amount.
  const reachable = movementBoostReachableDist(card, dist);
  if (reachable) {
    const baselineBest = quickBestStrikeValue({ hand, myPos, oppPublic, rng, myBoostMods: baseMods, myExceeded, myCharacterKey, samples });
    let bestAcrossReach = -Infinity;
    for (const d of reachable) {
      // Only the resulting DISTANCE matters to evalMatchup/quickBestStrikeValue (never
      // which side of the opponent it's on) — reconstructing a position at that
      // distance is enough, board-edge clamping isn't modeled here, same simplification
      // bestMoveTarget already accepts for the plain Move action.
      const simPos = oppPublic.pos + d;
      const v = quickBestStrikeValue({ hand: restHand, myPos: simPos, oppPublic, rng, myBoostMods: baseMods, myExceeded, myCharacterKey, samples });
      if (v > bestAcrossReach) bestAcrossReach = v;
    }
    return bestAcrossReach - baselineBest;
  }

  if (!boost.continuous) return 0;
  const baselineBest = quickBestStrikeValue({ hand, myPos, oppPublic, rng, myBoostMods: baseMods, myExceeded, myCharacterKey, samples });
  const sm = boost.statMods || {};
  const boostedMods = {
    pow: baseMods.pow + (sm.pow || 0), spd: baseMods.spd + (sm.spd || 0),
    arm: baseMods.arm + (sm.arm || 0), grd: baseMods.grd + (sm.grd || 0),
    ignoreArmor: baseMods.ignoreArmor || !!boost.ignoreArmor,
    rangeImmuneRanges: [...(baseMods.rangeImmuneRanges || []), ...(boost.rangeImmuneRanges || [])],
    stunImmune: baseMods.stunImmune || !!boost.stunImmune,
    opponentPowMod: (baseMods.opponentPowMod || 0) + (boost.opponentPowMod || 0),
    conditionalAttackBuffs: [...(baseMods.conditionalAttackBuffs || []), ...(boost.conditionalAttackBuff ? [boost.conditionalAttackBuff] : [])],
    afterLoseAllArmor: !!baseMods.afterLoseAllArmor || !!boost.afterLoseAllArmor,
    // Playing THIS continuous boost now means the hypothetical post-boost state has
    // at least one Continuous Boost in play, regardless of what was already active —
    // unlocks C. Viper's Burst Time (noHitWithoutContinuousBoost) and Emergency
    // Combination (powBonusIfOwnContinuousBoost) in the simulated boostedBest strike
    // below, same as the real hasOwnContinuousBoost flag boostModsFromKeys computes.
    hasOwnContinuousBoost: true,
  };
  const boostedBest = quickBestStrikeValue({ hand: restHand, myPos, oppPublic, rng, myBoostMods: boostedMods, myExceeded, myCharacterKey, samples });
  return boostedBest - baselineBest;
}

// ================= three-turn lookahead planner =================
// The action policy below (`chooseAction`) is a one-turn heuristic: it scores what is
// good RIGHT NOW and rolls dice between the options. This planner sits on top of it and
// answers the harder question — "which action leaves me best off after my turn, the
// opponent's answer, and my turn after that?" — i.e. a real 3-turn (my/theirs/mine)
// search over the same abstract state the rest of this file already reasons about.
//
// HANDOFF.md §6 previously argued against building this, on the grounds that a deeper
// Monte Carlo search stacked on an already-noisy per-ply evaluator amplifies noise. That
// objection is answered structurally rather than ignored: the Monte Carlo part runs
// ONCE per decision, up front, producing a small table of expected exchange values
// ("what is my best Strike worth at distance d, initiating or defending"), and the tree
// search itself is then pure arithmetic over that table. So depth costs a few dozen
// table lookups, not a few dozen nested samplings — the failure mode that analysis
// warned about (noise compounding per ply) can't happen, because there is only one
// sampling stage total.
//
// Fairness is unchanged (see this file's header): the opponent is modelled from
// `publicInfoOf` plus `sampleOpponentHand`, never from their real hand.
const PLAN_CONFIG = {
  // Master switch, so a session can A/B the planner against the legacy one-turn policy
  // without editing call sites (tests/planner benchmarks flip this).
  enabled: true,
  oppHandSamples: 6,      // plausible opponent hands drawn once per decision
  oppResponseCap: 3,      // opponent cards considered as a best response to each of mine
  myCardCap: 8,           // evaluate full 7-card hands (plus Noel's 8-card cap) without blinding newly drawn cards
  moveTargets: 2,         // how far either way a Move is considered on THIS turn
  boostCandidates: 4,     // distinct Boost cards evaluated as separate first-turn actions
  // How hard to press when behind on life. The one-turn heuristic below the planner had
  // a `desperation` term that measured this and is unreachable in practice (the planner
  // answers on essentially every decision), so the idea is carried here instead. It is
  // applied to the whole LINE in planThreeTurns, never inside planEvaluate, because
  // test_ai_planner.js pins the life term to being exactly linear in the life lead.
  aggression: 0.22,
  // Third-turn Moves are held to one space either way. This is the search's main
  // pruning lever and it is deliberately on distance rather than on action type: every
  // new distance forces a fresh Monte Carlo table entry (the only expensive thing in
  // here), while the third turn's real question is "can I Strike well from roughly
  // here", which one space of slack answers.
  ply3MoveTargets: 2,
  discount: 0.8,          // a turn from now is worth slightly less than this turn
  // Terminal-state weights, all on the same scale as an exchange value (roughly
  // "net damage this exchange"), so the search never trades 6 damage for a tidier hand.
  w: {
    // Life is the win condition and the ONLY place damage is priced, so this weight sets
    // the exchange rate between "deal 1 more damage" and every positional term below.
    // At 0.5, a 5-damage exchange (2.5) is worth about what entering Exceed Mode is,
    // which is roughly the trade a strong player makes.
    // Re-tuned when the exchange table started reporting REAL damage instead of a net
    // scalar inflated by a flat "you connected" tempo bonus. Under the old numbers a
    // connecting strike scored about 1.0 while playing a continuous Boost scored about
    // 1.75, because a Boost collects `boost` + a persistent `strikeSetup` improvement
    // while a Strike has to pay for the damage it takes. The planner responded exactly
    // as the arithmetic told it to: 37% of all turns were Boosts, Strikes fell to 12%,
    // and games ran ~60% longer. Setup is POTENTIAL and only life is REALISED, so life
    // now outweighs setup rather than the other way round.
    life: 0.85,           // per point of life lead
    strikeSetup: 0.5,     // quality of the best Strike available from the final state
    range: 0.9,           // fraction of hand that can actually connect
    gauge: 0.35,          // per Gauge card (Ultras/Criticals/Exceed all draw on it)
    canExceed: 0.55,      // reaching a bankable Exceed threshold
    hand: 0.3,            // per card in hand, up to the character's max hand size
    overdraw: -0.15,      // mild friction above 7 (discard-to-7 still upgrades hand selection)
    boost: 0.3,           // per continuous Boost in play, ON TOP of its modelled grants
    // Exceed Mode is worth more than the stat deltas evalMatchup can see: most Innate/
    // Exceed upgrades are hooks (extra draws, Advantage riders, free repositioning) that
    // the exchange table doesn't model at all, so the flat term carries that weight.
    exceeded: 3.3,        // being in Exceed Mode
    advantage: 1.5,       // acting again before the opponent does
    deckRisk: -1.5,       // deck about to run out with the Reshuffle already spent
    multiUse: 0.25,       // per card that is worth having as attack AND boost AND Force
    // What handing the opponent a turn is worth TO THEM when they don't attack with it.
    // Without this the model prices their turn only as a Strike risk, so a turn they
    // spend improving their position costs me nothing — which makes my own stalling
    // look free while theirs is harmless. Both players then have every incentive to set
    // up forever, and they did: average game length went from 32 turns to 45.
    oppTempo: 0.5,
  },
};

// A stable key for a set of boost modifiers, so the exchange-value table can memoize.
function planModsKey(m) {
  if (!m) return '0';
  return [m.pow | 0, m.spd | 0, m.arm | 0, m.grd | 0, m.ignoreArmor ? 1 : 0,
    m.ignoreGuard ? 1 : 0, m.rangeMaxBonus | 0, m.hasOnHitAdvantage ? 1 : 0,
    m.stunImmune ? 1 : 0, m.opponentPowMod | 0, m.hasOwnContinuousBoost ? 1 : 0,
    m.afterLoseAllArmor ? 1 : 0,
    (m.conditionalAttackBuffs || []).map(cb => cb.targetKey).join('+'),
    (m.rangeImmuneRanges || []).join('.')].join(',');
}

// Merge a continuous Boost's grants into a set of modifiers — the same merge
// estimateBoostTimingValue does for its own one-card lookahead, factored out so both
// use identical semantics.
function planApplyBoostMods(base, boost, card = null) {
  const sm = (boost && boost.statMods) || {};
  const bt = (card && card.boostText) || '';
  return {
    pow: (base.pow || 0) + (sm.pow || 0), spd: (base.spd || 0) + (sm.spd || 0),
    arm: (base.arm || 0) + (sm.arm || 0), grd: (base.grd || 0) + (sm.grd || 0),
    ignoreArmor: !!base.ignoreArmor || !!(boost && boost.ignoreArmor),
    ignoreGuard: !!base.ignoreGuard || !!(boost && boost.ignoreGuard),
    rangeMaxBonus: (base.rangeMaxBonus || 0) + ((boost && boost.rangeMaxBonus) || 0),
    hasOnHitAdvantage: !!base.hasOnHitAdvantage || !!(boost && boost.continuous && /Hit:[^\n.]*\bAdvantage\b/i.test(bt)),
    rangeImmuneRanges: [...(base.rangeImmuneRanges || []), ...((boost && boost.rangeImmuneRanges) || [])],
    stunImmune: !!base.stunImmune || !!(boost && boost.stunImmune),
    opponentPowMod: (base.opponentPowMod || 0) + ((boost && boost.opponentPowMod) || 0),
    conditionalAttackBuffs: [...(base.conditionalAttackBuffs || []), ...(boost && boost.conditionalAttackBuff ? [boost.conditionalAttackBuff] : [])],
    afterLoseAllArmor: !!base.afterLoseAllArmor || !!(boost && boost.afterLoseAllArmor),
    hasOwnContinuousBoost: true,
  };
}

// The single sampling stage. Builds the opponent-hand samples and the memoized
// exchange-value table every node in the tree reads from.
function buildPlanContext({ mePublicFull, oppPublic, myBoostMods, rng }) {
  const cfg = PLAN_CONFIG;
  const oppMods = boostModsFromKeys(oppPublic.boostKeys);
  const oppHands = [];
  const oppHandWeights = [];
  let oppWeightTotal = 0;
  for (let i = 0; i < cfg.oppHandSamples; i++) {
    const h = sampleOpponentHand(oppPublic, rng);
    if (!h.length) continue;
    // Same behaviour-conditioned weighting buildOpponentAnswerSet uses, so the planner
    // and the strike selector believe the same things about the opponent's hand.
    const w = handLikelihood(h, oppPublic.observations, oppMods, oppPublic.characterKey);
    oppHands.push(h); oppHandWeights.push(w); oppWeightTotal += w;
  }
  if (!oppWeightTotal) oppWeightTotal = 1;
  const rawHand = mePublicFull.hand || [];
  const myGaugeLen = (mePublicFull.gauge || []).length;
  const myHand = rawHand.length <= cfg.myCardCap
    ? rawHand
    : [...rawHand].sort((a, b) => {
        const aCost = effectiveUltraGaugeCost(a, mePublicFull.characterKey, !!mePublicFull.exceeded, mePublicFull.overdrive, rawHand.length);
        const bCost = effectiveUltraGaugeCost(b, mePublicFull.characterKey, !!mePublicFull.exceeded, mePublicFull.overdrive, rawHand.length);
        const aPay = aCost <= myGaugeLen ? 1 : 0;
        const bPay = bCost <= myGaugeLen ? 1 : 0;
        return bPay - aPay;
      }).slice(0, cfg.myCardCap);
  const memo = new Map();
  const rangeMemo = new Map();
  const oppExceeded = !!oppPublic.exceeded;

  const myProfile = characterStrategicProfile(mePublicFull.characterKey);
  const oppProfile = characterStrategicProfile(oppPublic.characterKey);
  const oppRecentPrepares = (oppPublic.observations || []).filter(o => o && o.type === 'prepare').length;
  const exProbCache = new Map();
  function oppExProb(dist) {
    if (exProbCache.has(dist)) return exProbCache.get(dist);
    const p = exactUnseenExProbability(oppPublic, dist, oppMods);
    exProbCache.set(dist, p);
    return p;
  }

  // Expected value (from MY point of view, in net-damage units) of an exchange at
  // `dist`, with me picking my best attack and the opponent picking their best answer
  // to it — a real max-min, not the noisier single-random-card estimate
  // quickBestStrikeValue uses, because here the result is reused across the whole tree
  // instead of being computed per candidate.
  // Returns the full record — value plus the damage figures the value was built from —
  // because the planner's life bookkeeping must not be derived from the net scalar (see
  // evalMatchup's header for why: a 6-for-5 trade nets +1 and used to be booked as
  // "opponent loses 1, I lose nothing", which made every race look like a clean win).
  const myGaugeCount = (mePublicFull.gauge || []).length;
  const oppGaugeCount = (oppPublic.gaugeKeys || []).length;
  const defaultMyEddiePos = mePublicFull.eddiePos != null ? mePublicFull.eddiePos : null;
  const oppEddiePos = oppPublic.eddiePos != null ? oppPublic.eddiePos : null;
  function exchangeDetail(dist, mods, myExceeded, iInitiate, usedMask = 0, myPosArg = null, oppPosArg = null, myEddiePosArg = undefined) {
    const zero = { value: 0, myDmg: 0, oppDmg: 0, playedBit: 0, expectedEndDist: dist, playedCardType: null };
    if (!oppHands.length || !myHand.length) return zero;
    const effOppPos = oppPosArg != null ? oppPosArg : oppPublic.pos;
    const effMyPos = (myPosArg != null && oppPosArg != null && Math.abs(myPosArg - oppPosArg) === dist)
      ? myPosArg
      : (Math.abs(mePublicFull.pos - effOppPos) === dist
          ? mePublicFull.pos
          : ((effOppPos + dist <= BOARD_SIZE - 1) ? effOppPos + dist : effOppPos - dist));
    const effMyEddiePos = myEddiePosArg !== undefined ? myEddiePosArg : defaultMyEddiePos;
    const eddieKey = effMyEddiePos == null ? 'n' : String(effMyEddiePos);
    const posKey = effMyPos + ':' + effOppPos + ':' + eddieKey;
    const key = dist + '|' + planModsKey(mods) + '|' + (myExceeded ? 1 : 0) + '|' + (iInitiate ? 1 : 0) + '|' + usedMask + '|' + posKey;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    const eddiePositions = { mine: effMyEddiePos, theirs: oppEddiePos };
    let best = null;
    for (let mi = 0; mi < myHand.length; mi++) {
      if (usedMask & (1 << mi)) continue;
      const myCard = myHand[mi];
      // Resource cost of committing this card, on the same terms chooseStrikeSelection
      // charges — otherwise the planner keeps valuing a 4-Gauge Ultra as free damage and
      // plans lines around a strike the strike-selector would never actually make.
      const gaugeCost = effectiveUltraGaugeCost(myCard, mePublicFull.characterKey, myExceeded, mePublicFull.overdrive, mePublicFull.hand.length);
      if (gaugeCost > myGaugeCount) continue; // can't pay: not a real option
      let totalV = 0, totalMy = 0, totalOpp = 0;
      let repForceCost = 0, repGaugeCost = 0, repAdvVotes = 0;
      const thinCost = (handLen) => (handLen <= 2 ? 1.15 : (handLen <= 3 ? 0.75 : 0.45));
      const myDiscLen = Array.isArray(mePublicFull.discard) ? mePublicFull.discard.length : 0;
      const oppDiscLen = Array.isArray(oppPublic.discardKeys) ? oppPublic.discardKeys.length : 0;
      for (let hi = 0; hi < oppHands.length; hi++) {
        const oppHand = oppHands[hi], hw = oppHandWeights[hi];
        let worst = null;
        const n = Math.min(cfg.oppResponseCap, oppHand.length);
        const evals = [];
        for (let i = 0; i < n; i++) {
          const d = evalMatchupDetail({
            myCard, myPos: effMyPos, myBoostMods: mods,
            oppCard: oppHand[i], oppPos: effOppPos, oppBoostMods: oppMods,
            iInitiated: iInitiate, myExceeded, oppExceeded,
            myCharacterKey: mePublicFull.characterKey, oppCharacterKey: oppPublic.characterKey,
            myGaugeCount, oppGaugeCount,
            myForceAvailable: (mePublicFull.hand.length + myGaugeCount),
            mySetTimeForcePrice: thinCost(mePublicFull.hand.length),
            myHandCount: mePublicFull.hand.length, oppHandCount: oppPublic.handCount,
            myDiscardCount: myDiscLen, oppDiscardCount: oppDiscLen,
            myOverdrive: mePublicFull.overdrive, oppOverdrive: oppPublic.overdriveKeys,
            myLife: mePublicFull.life, oppLife: oppPublic.life,
            eddiePositions,
          });
          evals.push(d);
          if (!worst || d.value < worst.value) worst = d;
        }
        if (!worst) continue;
        // Simultaneous-game soft-min blend: because the defender does not see our hidden card
        // at set time, blending 55% worst-case with 45% Quantal Response opponent expectation
        // prevents face-up max-min pessimism from starving healthy strike mix-ups.
        let blendV = worst.value;
        let blendMy = worst.myDmg;
        let blendOpp = worst.oppDmg;
        if (evals.length > 1) {
          const beta = 1.35;
          const minV = worst.value;
          let wSum = 0, qV = 0, qMy = 0, qOpp = 0;
          for (let i = 0; i < evals.length; i++) {
            const ev = evals[i];
            const w = Math.exp(-beta * Math.min(8, ev.value - minV));
            wSum += w;
            qV += w * ev.value;
            qMy += w * ev.myDmg;
            qOpp += w * ev.oppDmg;
          }
          if (wSum > 0) {
            blendV = 0.55 * worst.value + 0.45 * (qV / wSum);
            blendMy = 0.55 * worst.myDmg + 0.45 * (qMy / wSum);
            blendOpp = 0.55 * worst.oppDmg + 0.45 * (qOpp / wSum);
          }
        }
        totalV += blendV * hw; totalMy += blendMy * hw; totalOpp += blendOpp * hw;
        repForceCost += (worst.setTimeForceCost || 0) * hw;
        repGaugeCost += (worst.setTimeGaugeCost || 0) * hw;
        if (worst.grantsAdvantage) repAdvVotes += hw;
      }
      const k = oppWeightTotal;
      const avgMy = totalMy / k;
      const rec = {
        value: totalV / k, myDmg: avgMy, oppDmg: totalOpp / k,
        setTimeForceCost: Math.round(repForceCost / k),
        setTimeGaugeCost: Math.round(repGaugeCost / k),
        grantsAdvantage: repAdvVotes >= k * 0.5,
        playedBit: 1 << mi,
        playedCardType: myCard.type || null,
        expectedEndDist: avgMy >= 1.0 ? estimateStrikeEndDist(myCard, dist, mods) : dist,
      };
      if (!best || rec.value > best.value) best = rec;
    }
    if (!best) best = zero;
    memo.set(key, best);
    return best;
  }
  function exchangeValue(dist, mods, myExceeded, iInitiate) {
    // Kept returning a plain number: it is compared with === in test_ai_planner.js's
    // "opponent modelling stays inside public information" check, and several call sites
    // only ever want the scalar.
    return exchangeDetail(dist, mods, myExceeded, iInitiate, 0).value;
  }

  // What the opponent's OWN best Strike at this distance is worth TO THEM.
  function oppInitiateDetail(dist, myMods, myExceeded, myPosArg = null, oppPosArg = null, myEddiePosArg = undefined) {
    const zero = { value: 0, dmgToMe: 0 };
    if (!oppHands.length || !myHand.length) return zero;
    const effOppPos = oppPosArg != null ? oppPosArg : oppPublic.pos;
    const effMyPos = (myPosArg != null && oppPosArg != null && Math.abs(myPosArg - oppPosArg) === dist)
      ? myPosArg
      : (Math.abs(mePublicFull.pos - effOppPos) === dist
          ? mePublicFull.pos
          : ((effOppPos + dist <= BOARD_SIZE - 1) ? effOppPos + dist : effOppPos - dist));
    const effMyEddiePos = myEddiePosArg !== undefined ? myEddiePosArg : defaultMyEddiePos;
    const eddieKey = effMyEddiePos == null ? 'n' : String(effMyEddiePos);
    const key = 'O' + dist + '|' + planModsKey(myMods) + '|' + (myExceeded ? 1 : 0) + '|' + effMyPos + ':' + effOppPos + ':' + eddieKey;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    const oppEddiePositions = { mine: oppEddiePos, theirs: effMyEddiePos };
    let total = 0, totalDmg = 0, seen = 0;
    const oppForce = (oppPublic.handCount || 0) + oppGaugeCount;
    for (let hi = 0; hi < oppHands.length; hi++) {
      const oppHand = oppHands[hi], hw = oppHandWeights[hi];
      let bestForThem = null;
      const n = Math.min(cfg.oppResponseCap, oppHand.length);
      for (let i = 0; i < n; i++) {
        let worstForThem = null;
        const myDefs = [];
        for (const myCard of myHand) {
          const d = evalMatchupDetail({
            myCard: oppHand[i], myPos: effOppPos, myBoostMods: oppMods,
            oppCard: myCard, oppPos: effMyPos, oppBoostMods: myMods,
            iInitiated: true, myExceeded: oppExceeded, oppExceeded: myExceeded,
            myCharacterKey: oppPublic.characterKey, oppCharacterKey: mePublicFull.characterKey,
            myGaugeCount: oppGaugeCount, oppGaugeCount: myGaugeCount,
            myForceAvailable: oppForce,
            eddiePositions: oppEddiePositions,
          });
          myDefs.push(d);
          if (!worstForThem || d.value < worstForThem.value) worstForThem = d;
        }
        if (!worstForThem) continue;
        // Simultaneous-game symmetric soft-min (55% worst + 45% Quantal Response over my defenses):
        // matches exchangeDetail so passing the turn doesn't assume 100% clairvoyant counter-picking
        // out of a full 7-card hand while Turn-1 Strikes pay realistic counter risk.
        let blendV = worstForThem.value;
        let blendDmg = worstForThem.myDmg;
        if (myDefs.length > 1) {
          const beta = 1.35;
          const minV = worstForThem.value;
          let wSum = 0, qV = 0, qDmg = 0;
          for (let j = 0; j < myDefs.length; j++) {
            const ev = myDefs[j];
            const w = Math.exp(-beta * Math.min(8, ev.value - minV));
            wSum += w;
            qV += w * ev.value;
            qDmg += w * ev.myDmg;
          }
          if (wSum > 0) {
            blendV = 0.55 * worstForThem.value + 0.45 * (qV / wSum);
            blendDmg = 0.55 * worstForThem.myDmg + 0.45 * (qDmg / wSum);
          }
        }
        if (!bestForThem || blendV > bestForThem.value) {
          bestForThem = { value: blendV, myDmg: blendDmg };
        }
      }
      if (bestForThem) { total += bestForThem.value * hw; totalDmg += bestForThem.myDmg * hw; seen += hw; }
    }
    let val = seen ? total / seen : 0;
    let dmg = seen ? totalDmg / seen : 0;
    // Myth of Card Advantage (Economy discounting) & Hypergeometric EX threat scaling:
    const exProb = oppExProb(dist);
    if (exProb < 0.35 && oppProfile.economyQualityFactor < 1.0) {
      val *= oppProfile.economyQualityFactor;
    } else if (exProb > 0.30) {
      const exThreat = (exProb - 0.30) * 1.4;
      val += exThreat;
      dmg += exThreat * 0.8;
    }
    const rec = seen ? { value: val, dmgToMe: dmg } : zero;
    memo.set(key, rec);
    return rec;
  }
  function oppInitiateValue(dist, myMods, myExceeded) {
    return oppInitiateDetail(dist, myMods, myExceeded).value;
  }

  // How likely the opponent is to have something that connects at `dist` — accounts for
  // opponent character passives (Axl normalsRangeBonus, Nu-13/Chun-Li Exceed range) and
  // affordable setTimeOption range/pull modifiers (Ramlethal).
  const oppCharDef = oppPublic.characterKey && CHARACTERS[oppPublic.characterKey];
  const oppHasSetRangeOrPull = !!(oppCharDef && oppCharDef.setTimeOption);
  const oppAvailForceEst = (oppPublic.handCount || 0) + oppGaugeCount;
  function oppInRangeFraction(dist) {
    const hit = rangeMemo.get(dist);
    if (hit !== undefined) return hit;
    let inRange = 0, total = 0;
    for (const h of oppHands) {
      for (const c of h) {
        total++;
        let reaches = isEffectivelyInRange(c, dist, oppMods, oppPublic.characterKey, oppExceeded);
        if (!reaches && oppHasSetRangeOrPull && !c.alwaysMiss) {
          const eff = simulateSetTimeOptionEffects(oppPublic.characterKey, oppExceeded, c, true);
          if (eff && (!eff.cost.gauge || oppGaugeCount >= eff.cost.gauge) && (!eff.cost.force || oppAvailForceEst >= eff.cost.force)) {
            const modD = Math.max(1, dist - (eff.pullBefore || 0));
            const modC = eff.rangeBonus && c.range ? { ...c, range: [c.range[0], c.range[1] + eff.rangeBonus] } : c;
            if (isEffectivelyInRange(modC, modD, oppMods, oppPublic.characterKey, oppExceeded)) reaches = true;
          }
        }
        if (reaches) inRange++;
      }
    }
    const frac = total ? inRange / total : 0;
    rangeMemo.set(dist, frac);
    return frac;
  }

  const myRangeMemo = new Map();
  function myInRangeFraction(dist, usedMask = 0) {
    const key = dist + '|' + usedMask;
    const hit = myRangeMemo.get(key);
    if (hit !== undefined) return hit;
    let n = 0, avail = 0;
    for (let mi = 0; mi < myHand.length; mi++) {
      if (usedMask & (1 << mi)) continue;
      avail++;
      if (isEffectivelyInRange(myHand[mi], dist, myBoostMods, mePublicFull.characterKey, !!mePublicFull.exceeded)) n++;
    }
    const frac = avail ? n / avail : 0;
    myRangeMemo.set(key, frac);
    return frac;
  }

  // Expected marginal Strike upgrade from cards drawn out of `mePublicFull.deck` when
  // the remaining root hand has weak or zero coverage at `dist`.
  const myDeck = Array.isArray(mePublicFull.deck) ? mePublicFull.deck : [];
  const deckDrawMemo = new Map();
  function deckDrawExchangeBoost(dist, mods, myExceeded, drawnCards, currentExVal) {
    if (!drawnCards || drawnCards <= 0 || myDeck.length === 0) return 0;
    const key = dist + '|' + planModsKey(mods) + '|' + (myExceeded ? 1 : 0);
    let deckStats = deckDrawMemo.get(key);
    if (deckStats === undefined) {
      let inRangeCnt = 0;
      let scoreSum = 0;
      for (let i = 0; i < myDeck.length; i++) {
        const c = myDeck[i];
        if (!c || c.alwaysMiss) continue;
        const gCost = effectiveUltraGaugeCost(c, mePublicFull.characterKey, myExceeded, mePublicFull.overdrive, mePublicFull.hand.length);
        if (gCost > myGaugeCount) continue;
        if (isEffectivelyInRange(c, dist, mods, mePublicFull.characterKey, myExceeded)) {
          inRangeCnt++;
          scoreSum += Math.max(0.5, (c.pow || 0) * 0.48 + (c.spd || 0) * 0.22 - 1.1);
        }
      }
      const pSingle = inRangeCnt / myDeck.length;
      const avgDrawVal = inRangeCnt > 0 ? (scoreSum / inRangeCnt) : 0;
      deckStats = { pSingle, avgDrawVal };
      deckDrawMemo.set(key, deckStats);
    }
    if (deckStats.pSingle <= 0) return 0;
    const pAtLeastOne = 1 - Math.pow(Math.max(0, 1 - deckStats.pSingle), Math.min(5, drawnCards));
    const gain = Math.max(0, deckStats.avgDrawVal - Math.max(0, currentExVal));
    return pAtLeastOne * gain;
  }

  function deckReachableFraction(dist, mods, myExceeded) {
    if (myDeck.length === 0) return 0;
    const key = dist + '|' + planModsKey(mods) + '|' + (myExceeded ? 1 : 0);
    let deckStats = deckDrawMemo.get(key);
    if (deckStats === undefined) {
      deckDrawExchangeBoost(dist, mods, myExceeded, 1, 0);
      deckStats = deckDrawMemo.get(key);
    }
    return deckStats ? deckStats.pSingle : 0;
  }

  // The distance the opponent would most like to be at, within one turn's reach.
  let oppPreferredDist = Math.abs(mePublicFull.pos - oppPublic.pos);
  {
    let bestFrac = -1;
    const cur = oppPreferredDist;
    for (let d = Math.max(0, cur - 2); d <= Math.min(BOARD_SIZE - 1, cur + 2); d++) {
      const f = oppInRangeFraction(d);
      if (f > bestFrac) { bestFrac = f; oppPreferredDist = d; }
    }
  }

  const oppCannotMove = (oppPublic.boostKeys || []).some(k => {
    const c = _cardByKeyMap.get(k);
    return c && c.boost && c.boost.opponentCannotMove;
  });

  return {
    cfg, exchangeValue, exchangeDetail, oppInitiateValue, oppInitiateDetail,
    oppInRangeFraction, myInRangeFraction, deckDrawExchangeBoost, deckReachableFraction, oppPreferredDist, oppMods, myHand, oppHands,
    oppPublic, oppCannotMove, myProfile, oppProfile, oppRecentPrepares, oppExProb,
  };
}

// The abstract state the search moves through. Deliberately small: everything the
// weights below read, and nothing else. Hand CONTENTS are not tracked per node — the
// exchange table is built from the root hand and `handFactor` discounts it as the hand
// shrinks, which is far cheaper than re-sampling per node and (unlike re-sampling)
// cannot introduce fresh noise deeper in the tree.
const _onExceedPlanCache = new Map();
function parseOnExceedPlan(char) {
  if (!char) return null;
  const key = char.key || char.name || '';
  if (_onExceedPlanCache.has(key)) return _onExceedPlanCache.get(key);
  const txt = char.exceedText || '';
  const m = txt.match(/When you Exceed,\s*([^.\n]+)/i);
  if (!m) { _onExceedPlanCache.set(key, null); return null; }
  const clause = m[1];
  const drawM = clause.match(/\bdraw\s+(\d+)\b/i);
  const closeM = clause.match(/\b(?:Close|Pull)\s+(?:up to\s+)?(\d+)\b/i);
  const retreatM = clause.match(/\bRetreat\s+(?:up to\s+)?(\d+)\b/i);
  const plan = {
    draws: drawM ? parseInt(drawM[1], 10) : 0,
    close: closeM ? parseInt(closeM[1], 10) : 0,
    retreat: retreatM ? parseInt(retreatM[1], 10) : 0,
    mayStrike: /\bStrike\b/i.test(clause),
    handToGauge: /add a card from your hand to your Gauge/i.test(clause),
    mayAction: /take this action immediately/i.test(clause),
    shuffleDiscardIntoDeck: /shuffle your discard into your deck/i.test(clause),
  };
  const empty = !plan.draws && !plan.close && !plan.retreat && !plan.mayStrike && !plan.handToGauge && !plan.mayAction && !plan.shuffleDiscardIntoDeck;
  const out = empty ? null : plan;
  _onExceedPlanCache.set(key, out);
  return out;
}

const _onCancelPlanCache = new Map();
function parseOnCancelPlan(char) {
  if (!char) return null;
  const key = char.key || char.name || '';
  if (_onCancelPlanCache.has(key)) return _onCancelPlanCache.get(key);
  const innate = char.innateText || '';
  const exceed = char.exceedText || '';
  const combined = innate + '\n' + exceed;
  let moveAmount = 0;
  let exceededDraws = 0;
  const cancelLineM = combined.match(/(?:first time(?: each turn)? you Cancel|When you Cancel)[^\n]*/i);
  if (cancelLineM) {
    const mvM = cancelLineM[0].match(/(?:Advance or Retreat|Move)\s+(\d+)/i);
    if (mvM) moveAmount = parseInt(mvM[1], 10);
  }
  const exCancelM = exceed.match(/(?:first time(?: each turn)? you Cancel|When you Cancel)[^\n]*/i);
  if (exCancelM) {
    const drM = exCancelM[0].match(/\bdraw\s+(\d+)\b/i);
    if (drM) exceededDraws = parseInt(drM[1], 10);
  }
  const out = (moveAmount > 0 || exceededDraws > 0) ? { moveAmount, exceededDraws } : null;
  _onCancelPlanCache.set(key, out);
  return out;
}

const _exceededOngoingBonusCache = new Map();
function computeExceededOngoingBonus(characterKey) {
  if (!characterKey) return 0;
  if (_exceededOngoingBonusCache.has(characterKey)) return _exceededOngoingBonusCache.get(characterKey);
  const char = CHARACTERS[characterKey];
  if (!char || char.exceedIsPenalty || char.canExceedAction === false) {
    _exceededOngoingBonusCache.set(characterKey, 0);
    return 0;
  }
  let bonus = 0;
  if (typeof char.rangeConditionalStatBonus === 'function') {
    const base = char.rangeConditionalStatBonus({ exceeded: false }) || {};
    const exc = char.rangeConditionalStatBonus({ exceeded: true }) || {};
    const statSum = s => (s.pow || 0) + (s.spd || 0) + (s.arm || 0) + (s.grd || 0);
    bonus += Math.max(0, statSum(exc) - statSum(base)) * 0.25;
  }
  const cp = parseOnCancelPlan(char);
  if (cp && cp.exceededDraws > 0) bonus += 0.55;
  const ap = char.action && char.action.planning;
  if (ap) {
    bonus += (ap.exceededPowBonus || 0) * 0.30 +
      (ap.exceededDraws ? 0.30 : 0) +
      (ap.exceededHitDraws ? 0.25 : 0) +
      (ap.mayStrike ? 0.25 : 0);
  }
  if (char.setTimeOption && typeof simulateSetTimeOptionEffects === 'function') {
    const dummy = { key: '_probe', type: 'normal', range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 0 };
    const e0 = simulateSetTimeOptionEffects(characterKey, false, dummy, true);
    const e1 = simulateSetTimeOptionEffects(characterKey, true, dummy, true);
    if (e0 && e1) {
      const val = e => (e.pow || 0) + (e.spd || 0) + (e.arm || 0) + (e.grd || 0) * 0.5 + (e.rangeBonus || 0);
      if (val(e1) > val(e0)) bonus += Math.min(0.45, (val(e1) - val(e0)) * 0.30);
    }
  }
  if (typeof char.attackRangeBonus === 'function' || typeof char.normalsStatMods === 'function' ||
      typeof char.powBonusIfCanceledThisTurn === 'function') {
    bonus += 0.25;
  }
  const capped = Math.min(0.85, bonus);
  _exceededOngoingBonusCache.set(characterKey, capped);
  return capped;
}

function planRootState(mePublicFull, oppPublic, myBoostMods) {
  const char = CHARACTERS[mePublicFull.characterKey] || {};
  const maxHand = char.maxHandSize || 7;
  const oppObs = (oppPublic && oppPublic.observations) || [];
  return {
    myPos: mePublicFull.pos,
    oppPos: oppPublic.pos,
    eddiePos: mePublicFull.eddiePos != null ? mePublicFull.eddiePos : null,
    usesEddie: !!char.usesEddie,
    mayStrikeAfterContinuousBoost: !!char.mayStrikeAfterContinuousBoost,
    dist: Math.abs(mePublicFull.pos - oppPublic.pos),
    initialDist: Math.abs(mePublicFull.pos - oppPublic.pos),
    myLife: mePublicFull.life, oppLife: oppPublic.life,
    maxLife: mePublicFull.maxLife || 30, oppMaxLife: oppPublic.maxLife || 30,
    hand: mePublicFull.hand.length,
    maxHand,
    oppHandCount: oppPublic.handCount || 0,
    oppRecentPrepares: oppObs.filter(o => o && o.type === 'prepare').length,
    deck: mePublicFull.deck.length,
    discard: (mePublicFull.discard || []).length,
    gauge: mePublicFull.gauge.length,
    exceeded: !!mePublicFull.exceeded,
    exceededOngoingBonus: computeExceededOngoingBonus(mePublicFull.characterKey),
    advantage: !!mePublicFull.advantage,
    reshuffleUsed: !!mePublicFull.reshuffleUsed,
    continuous: mePublicFull.boostsInPlay.length,
    mods: myBoostMods || boostModsFromKeys([]),
    rootHandSize: Math.max(1, mePublicFull.hand.length),
    usedAttacks: 0,
    usedMask: 0,
    drawnCards: 0,
    exceedCost: char.exceedCost != null ? char.exceedCost : 2,
    canExceedAction: char.canExceedAction !== false,
    exceedIsPenalty: !!char.exceedIsPenalty,
    preferredExceedReserveGauge: char.preferredExceedReserveGauge || 0,
    optionalExceedLifeThreshold: char.optionalExceedLifeThreshold || 0,
    lowHandThreshold: char.lowHandThreshold || 0,
    multiCancelBurst: !!char.multiCancelBurst,
    sealsUltras: !!char.sealsUltras,
    sealedCount: (mePublicFull.sealedCards || []).length,
    overdriveCount: (mePublicFull.overdrive || []).length,
    oppOverdriveCount: ((oppPublic && oppPublic.overdriveKeys) || []).length,
    normalsInHand: mePublicFull.hand.filter(c => c.type === 'normal').length,
    exceededWithZeroReserve: false,
    cancelPowBonus: char.powBonusIfCanceledThisTurn ? (mePublicFull.exceeded ? 2 : 1) : 0,
    onExceedPlan: parseOnExceedPlan(char),
    onCancelPlan: parseOnCancelPlan(char),
    multiUse: mePublicFull.hand.filter(c => c.boost && (c.pow || 0) >= 3 && scoreBoostCard(c) >= 1.5).length,
    gaugeIsBoostArmory: !!char.gaugeIsBoostArmory,
    liveUltraGaugeNeed: (() => {
      const d0 = Math.abs(mePublicFull.pos - oppPublic.pos);
      const gLen = (mePublicFull.gauge || []).length;
      let maxNeed = 0;
      for (const c of (mePublicFull.hand || [])) {
        if (!c || c.type !== 'ultra' || c.alwaysMiss) continue;
        const gCost = effectiveUltraGaugeCost(c, mePublicFull.characterKey, !!mePublicFull.exceeded, mePublicFull.overdrive, mePublicFull.hand.length);
        if (gCost > 0 && gCost <= gLen && isEffectivelyInRange(c, d0, myBoostMods || boostModsFromKeys([]), mePublicFull.characterKey, !!mePublicFull.exceeded)) {
          if (gCost > maxNeed) maxNeed = gCost;
        }
      }
      return maxNeed;
    })(),
    unaffordableHandUltras: (mePublicFull.hand || []).filter(c => isUnaffordableHandUltra(c, mePublicFull)).length,
    astralOutOfPlay: mePublicFull.astralState === 'out_of_play',
    oppDeckCount: oppPublic.deckCount != null ? oppPublic.deckCount : 15,
    oppReshuffleUsed: !!oppPublic.reshuffleUsed,
    oppGauge: (oppPublic.gaugeKeys || []).length,
    oppExceeded: !!oppPublic.exceeded,
    oppExceedCost: (() => {
      const oc = oppPublic && oppPublic.characterKey ? CHARACTERS[oppPublic.characterKey] : null;
      return oc && oc.exceedCost != null ? oc.exceedCost : 2;
    })(),
    discardQuality: (() => {
      const disc = mePublicFull.discard || [];
      if (disc.length < 4) return 0;
      const d0 = Math.abs(mePublicFull.pos - oppPublic.pos);
      const mb0 = myBoostMods || boostModsFromKeys([]);
      let strongDisc = 0;
      for (const c of disc) {
        if (!c || c.alwaysMiss) continue;
        const reaches = isEffectivelyInRange(c, d0, mb0, mePublicFull.characterKey, !!mePublicFull.exceeded);
        const goodBoost = c.boost && (c.boost.force || 0) === 0 && scoreBoostCard(c) >= 1.4;
        if (reaches || goodBoost || (c.pow || 0) >= 5 || (c.spd || 0) >= 6) strongDisc++;
      }
      const discFrac = strongDisc / disc.length;
      const deckArr = mePublicFull.deck || [];
      let deckReach = 0;
      for (const c of deckArr) {
        if (c && !c.alwaysMiss && isEffectivelyInRange(c, d0, mb0, mePublicFull.characterKey, !!mePublicFull.exceeded)) deckReach++;
      }
      const deckFrac = deckArr.length > 0 ? deckReach / deckArr.length : 0;
      return Math.max(-0.5, Math.min(1.0, discFrac - deckFrac * 0.6));
    })(),
    forcePerCard: (() => {
      const payers = [...mePublicFull.hand, ...mePublicFull.gauge];
      if (!payers.length) return 1;
      return payers.reduce((s, c) => s + planForceValueOf(c), 0) / payers.length;
    })(),
  };
}
function planClone(st) { return { ...st, mods: st.mods }; }

function planHandFactor(st) {
  let maskBits = 0, m = st.usedMask || 0;
  while (m) { maskBits += m & 1; m >>>= 1; }
  const size = Math.max(0.55, Math.min(1, (st.hand + maskBits) / st.rootHandSize));
  return size * Math.pow(0.92, st.usedAttacks || 0);
}

// Exact FORCE cost of moving to `target` (distance) or `targetPos` (1D square):
// `steps = |targetPos - myPos| - (crossed ? 1 : 0)`, plus +1 Force if crossed => `|targetPos - myPos|`.
function planMoveCost(st, target, targetPos = null) {
  if (targetPos != null && st.myPos != null && st.oppPos != null) {
    return Math.abs(targetPos - st.myPos);
  }
  return Math.abs(st.dist - target);
}

// The search tracks resources as card COUNTS (and deliberately lets them go fractional —
// see the `st.gauge += 0.7` for a banked attack), so Force is derived from those counts via
// the root's average Force-per-card rather than tracked as a second, separately-maintained
// field that every hand-size change would have to remember to update.
function planForceValueOf(card) { return !card || card.isFatality || card.type === 'fatality' ? 0 : (card.type === 'ultra' ? 2 : 1); }
function planAvailableForce(st) { return (st.hand + st.gauge) * (st.forcePerCard || 1); }
function planCardsForForce(st, force) { return force / (st.forcePerCard || 1); }

// Smart Hand-vs-Gauge Force spending inside the 3-turn planner:
//  1. Pitch unaffordable 2-Force Ultras from hand when paying >=2 Force.
//  2. Spend Hand-limit spillover first (cards that would be discarded at end of turn).
//  3. Spend surplus Gauge (above Exceed/live-Ultra floor, unless Gauge Armory) before
//     cannibalizing a compact/thin live hand (<=4 cards).
//  4. Otherwise spend Hand first to protect scarce Exceed/Ultra Gauge, then remaining Gauge.
function planSpendForce(st, forceNeeded, { afterEndTurnDraw = false } = {}) {
  if (!forceNeeded || forceNeeded <= 0) return { cardsSpent: 0, fromHand: 0, fromGauge: 0, spilloverUsed: 0 };
  let remForce = forceNeeded;
  let fromHand = 0;
  let fromGauge = 0;
  let spilloverUsed = 0;

  // 1. Pitching an unaffordable 2-Force Ultra in hand covers 2 Force with 1 card.
  while (remForce >= 2 && (st.unaffordableHandUltras || 0) > 0 && st.hand >= 1) {
    st.hand -= 1;
    st.unaffordableHandUltras -= 1;
    fromHand += 1;
    remForce -= 2;
  }

  let remCards = Math.min(st.hand + st.gauge, planCardsForForce(st, remForce));
  if (remCards <= 0) return { cardsSpent: fromHand, fromHand, fromGauge: 0, spilloverUsed: 0 };

  // 2. Hand-limit spillover: cards above maxHand (or maxHand-1 before EoT draw) are free Force.
  const cap = st.maxHand || 7;
  const spillTrigger = afterEndTurnDraw ? (cap - 1) : cap;
  const spillAvail = Math.max(0, st.hand - spillTrigger);
  if (spillAvail > 0 && remCards > 0) {
    const take = Math.min(remCards, spillAvail);
    st.hand -= take;
    fromHand += take;
    spilloverUsed += take;
    remCards -= take;
  }

  // 3. Surplus Gauge arbitrage: protect compact live hands by paying from excess Gauge first.
  const wantsExceed = !st.exceeded && st.canExceedAction !== false && !st.exceedIsPenalty;
  const gaugeFloor = st.gaugeIsBoostArmory
    ? st.gauge
    : Math.max(wantsExceed ? (st.exceedCost + (st.preferredExceedReserveGauge || 0)) : 0, st.liveUltraGaugeNeed || 0);
  const surplusGauge = Math.max(0, st.gauge - gaugeFloor);
  if (remCards > 0 && surplusGauge > 0 && st.hand <= 4) {
    const take = Math.min(remCards, surplusGauge);
    st.gauge -= take;
    fromGauge += take;
    remCards -= take;
  }

  // 4. Default: spend Hand before dipping into scarce Exceed/Ultra Gauge, then fallback to Gauge.
  if (remCards > 0) {
    const takeHand = Math.min(remCards, st.hand);
    st.hand -= takeHand;
    fromHand += takeHand;
    remCards -= takeHand;
  }
  if (remCards > 0) {
    const takeGauge = Math.min(remCards, st.gauge);
    st.gauge = Math.max(0, st.gauge - takeGauge);
    fromGauge += takeGauge;
  }
  return { cardsSpent: fromHand + fromGauge, fromHand, fromGauge, spilloverUsed };
}

// Candidate actions from a "my turn" node. Deliberately the same action vocabulary
// chooseAction already returns, so a plan can be handed straight back to ui.js.
function planCandidateActions(st, ctx, mePublicFull, canExceed, boosts, windowOverride) {
  const acts = [{ type: 'strike' }]; // with an empty hand this is the forced Wild Swing
  const window = windowOverride === undefined ? ctx.cfg.moveTargets : windowOverride;
  const canSelfMove = !ctx.oppCannotMove;
  const charSelfCap = (() => {
    const ch = CHARACTERS[mePublicFull.characterKey];
    return ch && ch.selfMoveCap ? ch.selfMoveCap(mePublicFull) : null;
  })();
  const isPly1 = windowOverride === undefined;
  if (canSelfMove) {
    const has1D = st.myPos != null && st.oppPos != null;
    for (let d = Math.max(1, st.dist - window); d <= Math.min(BOARD_SIZE - 1, st.dist + window); d++) {
      if (d === st.dist) {
        if (!has1D || !isPly1) continue;
        const altSq = st.myPos < st.oppPos ? st.oppPos + d : st.oppPos - d;
        if (altSq < 0 || altSq >= BOARD_SIZE || altSq === st.myPos || altSq === st.oppPos) continue;
        const passCost = planMoveCost(st, d, altSq);
        const cornerEscapeWorth = st.myPos <= 1 || st.myPos >= BOARD_SIZE - 2 || altSq === 0 || altSq === BOARD_SIZE - 1;
        if (!cornerEscapeWorth && passCost > 2) continue;
        if (passCost > window + 1) continue;
        if (charSelfCap && passCost >= charSelfCap.threshold && passCost > charSelfCap.instead) continue;
        if (passCost > 0 && passCost <= planAvailableForce(st)) {
          acts.push({ type: 'move', target: d, targetPos: altSq, targetSpace: altSq, _moveCost: passCost });
        }
        continue;
      }
      let bestSq = null;
      let cost = planMoveCost(st, d);
      if (has1D) {
        const candidates = [st.oppPos - d, st.oppPos + d].filter(sq =>
          sq >= 0 && sq < BOARD_SIZE && sq !== st.myPos && sq !== st.oppPos
        );
        if (candidates.length === 0) continue;
        let bestCost = Infinity;
        for (const sq of candidates) {
          const c = planMoveCost(st, d, sq);
          const curCorner = bestSq === 0 || bestSq === BOARD_SIZE - 1;
          const nextCorner = sq === 0 || sq === BOARD_SIZE - 1;
          if (c < bestCost || (c === bestCost && curCorner && !nextCorner)) {
            bestCost = c;
            bestSq = sq;
          }
        }
        if (bestCost > window + 1) continue;
        cost = bestCost;
      }
      if (charSelfCap && cost >= charSelfCap.threshold && cost > charSelfCap.instead) continue;
      if (cost > 0 && cost <= planAvailableForce(st)) {
        const moveAct = { type: 'move', target: d };
        if (bestSq != null) { moveAct.targetPos = bestSq; moveAct.targetSpace = bestSq; moveAct._moveCost = cost; }
        acts.push(moveAct);
      }
    }
  }
  const suppressDrawForLowHand = st.lowHandThreshold > 0 && st.hand >= st.lowHandThreshold;
  const thinReshuffledWithAttack = st.reshuffleUsed && st.deck <= 6 && st.hand >= 2 && ctx.myInRangeFraction(st.dist, st.usedMask || 0) > 0;
  if (!suppressDrawForLowHand && !thinReshuffledWithAttack) {
    if (!(st.reshuffleUsed && st.deck <= 2)) acts.push({ type: 'prepare' });
    if ((st.hand > 0 || st.gauge > 0) && !(st.reshuffleUsed && st.deck <= 3)) {
      if (isPly1) {
        const ccPlans = buildChangeCardsPlans(mePublicFull, st.dist, st.mods, ctx.oppPublic);
        for (const p of ccPlans) acts.push(p);
      } else if (st.hand > 0) {
        const ccCap = (st.reshuffleUsed && st.deck <= 6) ? 1 : 2;
        acts.push({ type: 'changecards', n: Math.min(ccCap, st.hand) });
      }
    }
  }
  const boostList = !boosts ? [] : (Array.isArray(boosts) ? boosts : [boosts]);
  if (st.hand > 0) {
    let usedBoosts = 0;
    for (const b of boostList) {
      if (usedBoosts >= ctx.cfg.boostCandidates) break;
      const bIdx = (ctx && ctx.myHand && b.card) ? ctx.myHand.findIndex(c => c.uid === b.card.uid) : -1;
      if (bIdx >= 0 && ((st.usedMask || 0) & (1 << bIdx))) continue;
      const boostObj = b.card && b.card.boost;
      const hasUsefulMove = b.reposition != null && b.reposition !== st.dist;
      const hasLivePayoff = b.score > 0.05 || hasUsefulMove || !!(boostObj && (boostObj.bonusAction || boostObj.grantsAnotherTurn || boostObj.triggersStrike));
      if (!hasLivePayoff) continue;
      usedBoosts++;
      acts.push({ type: 'boost', uid: b.card.uid, _boost: b });
      // Depth-capped Cancel-Chain Macro Actions (ply 1 only to keep branching bounded):
      // models Boost -> Cancel -> Strike, Boost -> Cancel -> Exceed, and (for movement
      // openers or multi-cancel burst kits) MoveBoost -> Cancel -> StatBoost -> Cancel -> Strike.
      const selfGaugeGain = (boostObj && boostObj.toGaugeInstead) ? 1 : 0;
      const availGaugeForCancel = st.gauge + selfGaugeGain;
      if (isPly1 && boostObj && boostObj.cancelable && availGaugeForCancel >= 1) {
        acts.push({ type: 'boost_cancel', uid: b.card.uid, _boost: b, followUp: 'strike' });
        if (canExceed && st.canExceedAction !== false && !st.exceeded && availGaugeForCancel >= st.exceedCost + 1) {
          acts.push({ type: 'boost_cancel', uid: b.card.uid, _boost: b, followUp: 'exceed' });
        }
        if ((st.multiCancelBurst || hasUsefulMove) && availGaugeForCancel >= 2 && st.hand >= 3) {
          const second = boostList.find(b2 =>
            b2.card.uid !== b.card.uid && b2.card.boost && b2.card.boost.cancelable && b2.card.boost.continuous && b2.score > 0
          );
          if (second) {
            acts.push({ type: 'boost_cancel', uid: b.card.uid, _boost: b, secondBoost: second, followUp: 'strike' });
          }
        }
      }
    }
  }
  if (canExceed && st.canExceedAction !== false && !st.exceeded && st.gauge >= st.exceedCost) acts.push({ type: 'exceed' });
  if (isPly1 && !st.reshuffleUsed && st.discard >= 4 && (
    st.deck <= 5 ||
    (st.astralOutOfPlay && st.deck <= 7 && st.discard >= 7)
  )) {
    acts.push({ type: 'reshuffle' });
  }
  const char = CHARACTERS[mePublicFull.characterKey];
  if (char && char.action && !(char.action.normalOnly && mePublicFull.exceeded)) {
    const cost = typeof char.actionForceCost === 'function' ? (char.actionForceCost(mePublicFull) || 0) : (char.actionForceCost || 0);
    const plan = char.action.planning;
    const closes = plan && plan.closes != null ? plan.closes : char.action.planCloses;
    const alwaysStrikes = plan && plan.alwaysStrikes != null ? plan.alwaysStrikes : char.action.alwaysStrikes;
    const postActionDist = closes ? Math.max(1, st.dist - closes) : st.dist;
    const deadAlwaysStrike = !!(alwaysStrikes && st.hand > 0 && ctx.myInRangeFraction(postActionDist, st.usedMask || 0) <= 0);
    if (cost <= planAvailableForce(st) && !deadAlwaysStrike) {
      if (char.action.needsDirection) {
        if (canSelfMove || !(plan && plan.moveAmount > 0)) {
          acts.push({ type: 'action', direction: 'advance', _spec: char.action, _forceCost: cost });
          acts.push({ type: 'action', direction: 'retreat', _spec: char.action, _forceCost: cost });
        }
      } else if (Array.isArray(char.action.needsAdvanceSteps)) {
        for (const steps of char.action.needsAdvanceSteps) {
          acts.push({ type: 'action', steps, _spec: char.action, _forceCost: cost });
        }
      } else if (char.action.needsAdjacentSpace) {
        const myPos = st.myPos != null ? st.myPos : mePublicFull.pos;
        const oppPos = st.oppPos != null ? st.oppPos : 4;
        for (const sp of [oppPos - 1, oppPos + 1]) {
          if (sp >= 0 && sp < BOARD_SIZE && sp !== oppPos && sp !== myPos) {
            acts.push({ type: 'action', targetSpace: sp, _spec: char.action, _forceCost: cost });
          }
        }
      } else if (char.action.needsGalsiaAction) {
        const myPos = st.myPos != null ? st.myPos : mePublicFull.pos;
        const oppPos = st.oppPos != null ? st.oppPos : 4;
        const galsias = Array.isArray(mePublicFull.galsias) ? mePublicFull.galsias : [];
        if (galsias.some(g => !g.buffed)) {
          acts.push({ type: 'action', galsiaAction: 'upgrade', _spec: char.action, _forceCost: cost });
        }
        const maxR = st.exceeded ? 4 : 3;
        const valid = [];
        for (let sp = 0; sp < BOARD_SIZE; sp++) {
          const d = Math.abs(sp - myPos);
          if (d >= 1 && d <= maxR && sp !== oppPos && !galsias.some(g => g.pos === sp)) valid.push(sp);
        }
        valid.sort((a, b) => Math.abs(a - oppPos) - Math.abs(b - oppPos));
        for (const sp of valid.slice(0, 2)) {
          acts.push({ type: 'action', targetSpace: sp, _spec: char.action, _forceCost: cost });
        }
      } else {
        acts.push({ type: 'action', _spec: char.action, _forceCost: cost });
      }
    }
  }
  return acts;
}

// Apply one of my actions. Returns the immediate expected score of taking it plus the
// resulting state. Life changes are approximated from the exchange value's sign (the
// table returns a net swing, not separate damage figures) — good enough for the terms
// that actually read life here (kill proximity and the life-lead weight).
function planDraw(st, n) {
  if (n <= 0) return;
  st.drawnCards = (st.drawnCards || 0) + n;
  if (n > st.deck) {
    if (st.reshuffleUsed) {
      st.deckOut = true;
      st.deck = 0;
      return;
    }
    const rem = n - st.deck;
    st.reshuffleUsed = true;
    const pool = st.discard != null ? st.discard : 12;
    st.discard = 0;
    if (rem > pool) {
      st.deckOut = true;
      st.deck = 0;
      return;
    }
    st.deck = Math.max(0, pool - rem);
    return;
  }
  st.deck = Math.max(0, st.deck - n);
}

function planApplySingleBoostEffects(st, boostEntry, countAsUsedAttack = true, ctx = null) {
  st.hand = Math.max(0, st.hand - 1);
  if (ctx && ctx.myHand && boostEntry && boostEntry.card) {
    const idx = ctx.myHand.findIndex(c => c.uid === boostEntry.card.uid);
    if (idx >= 0) st.usedMask = (st.usedMask || 0) | (1 << idx);
  }
  const boost = boostEntry && boostEntry.card && boostEntry.card.boost;
  if (boost && boost.force > 0) {
    const endsTurnWithDraw = !(boost.bonusAction || boost.triggersStrike);
    planSpendForce(st, boost.force, { afterEndTurnDraw: endsTurnWithDraw });
  }
  const bCard = boostEntry && boostEntry.card;
  const refreshM = ((bCard && bCard.boostText) || '').match(/Discard your hand\.\s*Draw\s+(\d+)/i);
  if (refreshM) {
    const drawN = parseInt(refreshM[1], 10);
    st.hand = drawN;
    planDraw(st, drawN);
  } else {
    const drawCnt = bCard ? getBoostDrawCount(bCard) : 0;
    if (drawCnt > 0) { st.hand += drawCnt; planDraw(st, drawCnt); }
  }
  if (boost && boost.toGaugeInstead) {
    st.gauge += 1;
  } else if (boost && (boost.expireToGaugeAtStartOfNextTurn || boost.gaugeBattery === 'start_of_turn')) {
    st.gauge += 0.85;
  } else if (boost && (boost.addToGaugeIfPassed || /pulled\s+past\s+you[^.]*gauge/i.test((bCard && bCard.boostText) || ''))) {
    const amt = (boost.moveSpec && boost.moveSpec.max) || (boost.choice && boost.choice.amount) || 2;
    if (st.dist <= amt) st.gauge += 0.85;
  }
  if (boost && boost.continuous) {
    st.mods = planApplyBoostMods(st.mods, boost, bCard);
    st.continuous += 1;
  }
  if (boostEntry && boostEntry.reposition != null) {
    st.dist = boostEntry.reposition;
    if (st.myPos != null && st.oppPos != null) {
      const side = st.myPos <= st.oppPos ? -1 : 1;
      const cand = st.oppPos + side * st.dist;
      st.myPos = (cand >= 0 && cand < BOARD_SIZE) ? cand : Math.max(0, Math.min(BOARD_SIZE - 1, st.oppPos - side * st.dist));
    }
  }
  if (boostEntry && boostEntry.staticValue) {
    const mult = (boost && boost.continuous)
      ? (st.continuous <= 1 ? 0.20 : st.continuous === 2 ? 0.08 : 0)
      : 0.20;
    st.quality = (st.quality || 0) + boostEntry.staticValue * mult;
  }
  if (countAsUsedAttack) st.usedAttacks = (st.usedAttacks || 0) + 0.35;
}

function planApplyMyAction(st0, act, ctx, extra) {
  const st = planClone(st0);
  let gain = 0;
  const applySetTimeCost = (ex) => {
    if (ex.setTimeGaugeCost > 0) st.gauge = Math.max(0, st.gauge - ex.setTimeGaugeCost);
    if (ex.setTimeForceCost > 0) {
      planSpendForce(st, ex.setTimeForceCost, { afterEndTurnDraw: false });
    }
  };
  const markStrikeCommit = (ex) => {
    if (ex.playedBit) st.usedMask = (st.usedMask || 0) | ex.playedBit;
    if (ex.expectedEndDist != null && ex.myDmg >= 1.0) {
      st.dist = ex.expectedEndDist;
      if (st.myPos != null && st.oppPos != null) {
        const side = st.myPos <= st.oppPos ? -1 : 1;
        const cand = st.oppPos + side * st.dist;
        st.myPos = (cand >= 0 && cand < BOARD_SIZE) ? cand : Math.max(0, Math.min(BOARD_SIZE - 1, st.oppPos - side * st.dist));
      }
    }
    if (st.usesEddie) {
      if (ex.playedCardType === 'normal' && ex.myDmg > 0 && st.oppPos != null) {
        const behind = st.myPos != null && st.myPos <= st.oppPos ? st.oppPos + 1 : st.oppPos - 1;
        st.eddiePos = (behind >= 0 && behind < BOARD_SIZE) ? behind : Math.max(0, Math.min(BOARD_SIZE - 1, st.oppPos - 1));
      } else if (ex.playedCardType === 'special' || ex.playedCardType === 'ultra') {
        st.eddiePos = null;
      }
    }
  };
  const decayStrikeBoosts = () => {
    st.mods = boostModsFromKeys([]);
    st.continuous = 0;
  };
  if (act.type === 'strike') {
    const ex = ctx.exchangeDetail(st.dist, st.mods, st.exceeded, true, st.usedMask || 0, st.myPos, st.oppPos, st.eddiePos);
    const f = planHandFactor(st);
    st.oppLife = Math.max(0, st.oppLife - ex.myDmg * f);
    st.myLife = Math.max(0, st.myLife - ex.oppDmg * f);
    applySetTimeCost(ex);
    markStrikeCommit(ex);
    // Prepare-Chicken discipline: avoid weak unboosted strikes on a thin hand into a stocked opponent.
    if ((st.oppHandCount >= 6 || (st.oppRecentPrepares >= 1 && st.oppHandCount >= 5)) && st.hand <= 3 && !st.mods.hasOwnContinuousBoost && ex.value < 2.2) {
      st.quality = (st.quality || 0) - 0.70;
    }
    st.gauge += 0.7;      // a connecting attack banks itself; a miss discards
    st.usedAttacks = (st.usedAttacks || 0) + 1;
    st.justStruck = true;
    // In Exceed, initiating a Strike does NOT trigger an end-of-turn draw (unlike Boost/Move/Prepare).
    st.advantage = !!ex.grantsAdvantage;
    decayStrikeBoosts();
  } else if (act.type === 'move') {
    const moveForce = act._moveCost != null ? act._moveCost : planMoveCost(st, act.target, act.targetPos);
    const spend = planSpendForce(st, moveForce, { afterEndTurnDraw: true });
    const cards = spend.cardsSpent;
    // Zoner/Teleport Slow-Walk discipline: avoid dumping 3+ Force rushing adjacent vs escape zoners.
    if (ctx.oppProfile && ctx.oppProfile.isZonerOrTeleporter && st0.dist >= 4) {
      if (act.target <= 2 && cards >= 2.5) {
        st.quality = (st.quality || 0) - 0.75 * (cards - 2);
      } else if (act.target >= 3 && act.target < st0.dist && Math.abs(st0.dist - act.target) === 1) {
        st.quality = (st.quality || 0) + 0.35;
      }
    }
    // Avoid spending Force to abandon our own attack range band (nextFrac <= 0.30) just to evade Turn-2.
    if (ctx.myInRangeFraction && act.target > st0.dist && !(ctx.myProfile && ctx.myProfile.isZonerOrTeleporter)) {
      const prevFrac = ctx.myInRangeFraction(st0.dist, st0.usedMask || 0);
      const nextFrac = ctx.myInRangeFraction(act.target, st0.usedMask || 0);
      if (prevFrac >= 0.40 && nextFrac < prevFrac - 0.15 && nextFrac <= 0.30) {
        const curEx = ctx.exchangeDetail(st0.dist, st0.mods, st0.exceeded, true, st0.usedMask || 0, st0.myPos, st0.oppPos, st0.eddiePos);
        if (curEx.value >= -0.35) st.quality = (st.quality || 0) - (prevFrac - nextFrac) * 1.6;
      }
    }
    st.dist = act.target;
    if (act.targetPos != null) st.myPos = act.targetPos;
    st.hand += 1; planDraw(st, 1); // end-of-turn draw
  } else if (act.type === 'prepare') {
    if (st.hand <= 3 && st.oppHandCount >= 5 && !st.reshuffleUsed) {
      st.quality = (st.quality || 0) + 0.55;
    }
    if (st.overdriveCount > 0) {
      const curEx = ctx.exchangeDetail(st.dist, st.mods, st.exceeded, true, st.usedMask || 0, st.myPos, st.oppPos, st.eddiePos);
      if (curEx.value >= 1.0) st.quality = (st.quality || 0) - 0.45; // don't waste finite Overdrive turns on passive Prepare
    }
    st.hand += 2; planDraw(st, 2); // Prepare draws 1, plus the end-of-turn draw
  } else if (act.type === 'changecards') {
    const inRangeFrac = ctx.myInRangeFraction ? ctx.myInRangeFraction(st.dist, st.usedMask || 0) : 0.5;
    const deckReach = ctx.deckReachableFraction ? ctx.deckReachableFraction(st.dist, st.mods, st.exceeded) : 0.45;
    if (act.forceValue != null) {
      const handSpent = Math.min(st.hand, act.handSpent || 0);
      const gaugeSpent = Math.min(st.gauge, act.gaugeSpent || 0);
      const totalDraws = act.forceValue + (act.bonusDraw || 0) + 1; // Force + Guile bonus + EoT draw
      st.hand = Math.max(0, st.hand - handSpent) + totalDraws;
      st.gauge = Math.max(0, st.gauge - gaugeSpent);
      if (act.usedBits) st.usedMask = (st.usedMask || 0) | act.usedBits;
      if (act.ultraHandPitched > 0) {
        st.unaffordableHandUltras = Math.max(0, (st.unaffordableHandUltras || 0) - act.ultraHandPitched);
      }
      planDraw(st, totalDraws);
      // Credit exact dead-card replacement scaled by real remaining deck reachability.
      const deadReplaced = act.deadReplaced || 0;
      const nonDeadHandSpent = Math.max(0, handSpent - deadReplaced);
      st.quality = (st.quality || 0) + deadReplaced * (0.14 + 0.30 * deckReach) - nonDeadHandSpent * 0.08;
      // Under-Fire / Dead-Hand rescue: cycling dead cards when hand coverage is weak beats
      // passive Prepare which leaves dead bricks clogging hand slots.
      if (inRangeFrac <= 0.25 && (deadReplaced > 0 || gaugeSpent > 0)) {
        st.quality += (st.dist <= 3 ? 0.55 : 0.30);
      }
    } else {
      const draws = Math.round(act.n * (st.forcePerCard || 1));
      st.hand += (draws - act.n) + 1;
      planDraw(st, draws + 1);
      st.quality = (st.quality || 0) + act.n * (0.10 + 0.12 * deckReach);
      if (inRangeFrac <= 0.25) {
        st.quality += (st.dist <= 3 ? 0.55 : 0.30);
      }
    }
  } else if (act.type === 'boost') {
    const bObj = act._boost && act._boost.card && act._boost.card.boost;
    const freeContinuousStrike = !!(st.mayStrikeAfterContinuousBoost && st.exceeded && bObj && bObj.continuous);
    if (bObj && bObj.continuous && st0.continuous >= 1 && !freeContinuousStrike) {
      // Plain non-cancel Boost passes the turn; curb Win-More and infinite 0-Force GGST boost stacking.
      const isBattery = !!(bObj.nowDraw || bObj.expireToGaugeAtStartOfNextTurn || bObj.gaugeBattery === 'start_of_turn');
      const curEx = ctx.exchangeDetail(st0.dist, st0.mods, st0.exceeded, true, st0.usedMask || 0, st0.myPos, st0.oppPos, st0.eddiePos);
      if (!isBattery) st.quality = (st.quality || 0) - 0.35;
      if (curEx.value >= 0.9) st.quality = (st.quality || 0) - 0.45;
      if (st0.continuous >= 2) st.quality = (st.quality || 0) - 0.70 * (st0.continuous - 1);
    }
    if (bObj && bObj.continuous && !st0.mods.hasOwnContinuousBoost && ctx.oppMods && ctx.oppMods.hasOwnContinuousBoost &&
        ctx.oppProfile && ctx.myProfile && (ctx.oppProfile.boostQuality - ctx.myProfile.boostQuality) > 0.35 && !freeContinuousStrike) {
      st.quality = (st.quality || 0) - 0.25;
    }
    if (bObj && (bObj.bonusAction || bObj.grantsAnotherTurn || bObj.triggersStrike || freeContinuousStrike)) {
      // A boost with bonusAction (like Astral Heat's Burst: "Draw 2. Seal this and take another action."),
      // triggersStrike (like Focus's Reading / Anji's Matsuri), or C. Viper's Exceeded Continuous Boost
      // resolves and immediately grants a follow-up action on the same turn without handing the turn to the opponent first.
      planApplySingleBoostEffects(st, act._boost, false, ctx);
      const ex = ctx.exchangeDetail(st.dist, st.mods, st.exceeded, true, st.usedMask || 0, st.myPos, st.oppPos, st.eddiePos);
      if (bObj.triggersStrike || ex.value >= 0.8 || (freeContinuousStrike && ex.value > 0)) {
        const f = planHandFactor(st);
        st.oppLife = Math.max(0, st.oppLife - ex.myDmg * f);
        st.myLife = Math.max(0, st.myLife - ex.oppDmg * f);
        applySetTimeCost(ex);
        markStrikeCommit(ex);
        st.gauge += 0.7;
        st.usedAttacks = (st.usedAttacks || 0) + 1;
        st.advantage = !!ex.grantsAdvantage;
        decayStrikeBoosts();
      } else {
        // BonusAction followed by a non-Strike action (e.g. Prepare / reposition) + end-of-turn draw
        st.hand += (freeContinuousStrike ? 1 : 2);
        planDraw(st, freeContinuousStrike ? 1 : 2);
      }
    } else {
      planApplySingleBoostEffects(st, act._boost, true, ctx);
      st.hand += 1; planDraw(st, 1);
    }
  } else if (act.type === 'boost_cancel') {
    // Atomic Boost -> Cancel -> FollowUp within a single turn (zero opponent interruption!).
    planApplySingleBoostEffects(st, act._boost, false, ctx);
    st.gauge = Math.max(0, st.gauge - 1);
    if (act.secondBoost) {
      planApplySingleBoostEffects(st, act.secondBoost, false, ctx);
      st.gauge = Math.max(0, st.gauge - 1);
    }
    const cancelPlan = st.onCancelPlan;
    if (cancelPlan && st.exceeded && cancelPlan.exceededDraws > 0) {
      st.hand += cancelPlan.exceededDraws;
      planDraw(st, cancelPlan.exceededDraws);
    }
    if (act.followUp === 'exceed') {
      if (cancelPlan && cancelPlan.moveAmount > 0 && !ctx.oppCannotMove) {
        const cands = [st.dist, Math.max(1, st.dist - cancelPlan.moveAmount), Math.min(BOARD_SIZE - 1, st.dist + cancelPlan.moveAmount)];
        let bestD = st.dist, bestF = -Infinity;
        for (const d of cands) {
          const f = ctx.myInRangeFraction(d, st.usedMask || 0);
          if (f > bestF) { bestF = f; bestD = d; }
        }
        st.dist = bestD;
      }
      st.gauge = Math.max(0, st.gauge - st.exceedCost);
      st.exceeded = true;
      if (st.preferredExceedReserveGauge > 0 && st.gauge < st.preferredExceedReserveGauge) {
        st.exceededWithZeroReserve = true;
      }
      let didExceedStrike = false;
      const ep = st.onExceedPlan;
      if (ep) {
        if (ep.draws > 0) { st.hand += ep.draws; planDraw(st, ep.draws); }
        if (ep.close > 0) {
          st.dist = Math.max(1, st.dist - ep.close);
          if (st.myPos != null && st.oppPos != null) {
            const side = st.myPos <= st.oppPos ? -1 : 1;
            st.myPos = Math.max(0, Math.min(BOARD_SIZE - 1, st.oppPos + side * st.dist));
          }
        }
        if (ep.retreat > 0) {
          st.dist = Math.min(BOARD_SIZE - 1, st.dist + ep.retreat);
          if (st.myPos != null && st.oppPos != null) {
            const side = st.myPos <= st.oppPos ? -1 : 1;
            st.myPos = Math.max(0, Math.min(BOARD_SIZE - 1, st.oppPos + side * st.dist));
          }
        }
        if (ep.shuffleDiscardIntoDeck && st.discard > 0) { st.deck += st.discard; st.discard = 0; }
        if (ep.handToGauge && st.hand > 0) { st.hand -= 1; st.gauge += 1; }
        if (ep.mayAction && st.hand > 0) {
          const conv = Math.min(3, st.hand);
          st.gauge += conv;
          planDraw(st, conv);
        }
        if (ep.mayStrike) {
          const ex = ctx.exchangeDetail(st.dist, st.mods, st.exceeded, true, st.usedMask || 0, st.myPos, st.oppPos, st.eddiePos);
          if (ex.value > -0.25) {
            const f = planHandFactor(st);
            st.oppLife = Math.max(0, st.oppLife - ex.myDmg * f);
            st.myLife = Math.max(0, st.myLife - ex.oppDmg * f);
            applySetTimeCost(ex);
            markStrikeCommit(ex);
            st.gauge += 0.7;
            st.usedAttacks = (st.usedAttacks || 0) + 1;
            st.advantage = !!ex.grantsAdvantage;
            decayStrikeBoosts();
            didExceedStrike = true;
          }
        }
      }
      if (!didExceedStrike) { st.hand += 1; planDraw(st, 1); }
    } else {
      // Follow-up Strike: apply character's on-Cancel POW bonus (Sol) and on-Cancel step (Ky).
      const strikeMods = st.cancelPowBonus
        ? { ...st.mods, pow: (st.mods.pow || 0) + st.cancelPowBonus }
        : st.mods;
      if (cancelPlan && cancelPlan.moveAmount > 0 && !ctx.oppCannotMove) {
        const cands = [st.dist, Math.max(1, st.dist - cancelPlan.moveAmount), Math.min(BOARD_SIZE - 1, st.dist + cancelPlan.moveAmount)];
        let bestD = st.dist, bestV = -Infinity;
        for (const d of cands) {
          const v = ctx.exchangeDetail(d, strikeMods, st.exceeded, true, st.usedMask || 0, st.myPos, st.oppPos, st.eddiePos).value;
          if (v > bestV) { bestV = v; bestD = d; }
        }
        st.dist = bestD;
        if (st.myPos != null && st.oppPos != null) {
          const side = st.myPos <= st.oppPos ? -1 : 1;
          const cand = st.oppPos + side * st.dist;
          st.myPos = (cand >= 0 && cand < BOARD_SIZE) ? cand : Math.max(0, Math.min(BOARD_SIZE - 1, st.oppPos - side * st.dist));
        }
      }
      const ex = ctx.exchangeDetail(st.dist, strikeMods, st.exceeded, true, st.usedMask || 0, st.myPos, st.oppPos, st.eddiePos);
      const f = planHandFactor(st);
      st.oppLife = Math.max(0, st.oppLife - ex.myDmg * f);
      st.myLife = Math.max(0, st.myLife - ex.oppDmg * f);
      applySetTimeCost(ex);
      markStrikeCommit(ex);
      st.gauge += 0.7;
      st.usedAttacks = (st.usedAttacks || 0) + 1;
      st.advantage = !!ex.grantsAdvantage;
      decayStrikeBoosts();
    }
  } else if (act.type === 'exceed') {
    st.gauge = Math.max(0, st.gauge - st.exceedCost);
    st.exceeded = true;
    if (st.preferredExceedReserveGauge > 0 && st.gauge < st.preferredExceedReserveGauge) {
      st.exceededWithZeroReserve = true;
    }
    let didExceedStrike = false;
    const ep = st.onExceedPlan;
    if (ep) {
      if (ep.draws > 0) { st.hand += ep.draws; planDraw(st, ep.draws); }
      if (ep.close > 0) {
        st.dist = Math.max(1, st.dist - ep.close);
        if (st.myPos != null && st.oppPos != null) {
          const side = st.myPos <= st.oppPos ? -1 : 1;
          st.myPos = Math.max(0, Math.min(BOARD_SIZE - 1, st.oppPos + side * st.dist));
        }
      }
      if (ep.retreat > 0) {
        st.dist = Math.min(BOARD_SIZE - 1, st.dist + ep.retreat);
        if (st.myPos != null && st.oppPos != null) {
          const side = st.myPos <= st.oppPos ? -1 : 1;
          st.myPos = Math.max(0, Math.min(BOARD_SIZE - 1, st.oppPos + side * st.dist));
        }
      }
      if (ep.shuffleDiscardIntoDeck && st.discard > 0) { st.deck += st.discard; st.discard = 0; }
      if (ep.handToGauge && st.hand > 0) { st.hand -= 1; st.gauge += 1; }
      if (ep.mayAction && st.hand > 0) {
        const conv = Math.min(3, st.hand);
        st.gauge += conv;
        planDraw(st, conv);
      }
      if (ep.mayStrike) {
        const ex = ctx.exchangeDetail(st.dist, st.mods, st.exceeded, true, st.usedMask || 0, st.myPos, st.oppPos, st.eddiePos);
        if (ex.value > -0.25) {
          const f = planHandFactor(st);
          st.oppLife = Math.max(0, st.oppLife - ex.myDmg * f);
          st.myLife = Math.max(0, st.myLife - ex.oppDmg * f);
          applySetTimeCost(ex);
          markStrikeCommit(ex);
          st.gauge += 0.7;
          st.usedAttacks = (st.usedAttacks || 0) + 1;
          st.advantage = !!ex.grantsAdvantage;
          decayStrikeBoosts();
          didExceedStrike = true;
        }
      }
    }
    if (!didExceedStrike) { st.hand += 1; planDraw(st, 1); }
  } else if (act.type === 'action') {
    st.quality = (st.quality || 0) + ((extra && extra.actionScore) || 0);
    const spec = act._spec || {};
    const plan = spec.planning || {};
    if (act._forceCost > 0) {
      const actionWillDraw = !(plan.alwaysStrikes || (plan.mayStrike && st.exceeded));
      const spend = planSpendForce(st, act._forceCost, { afterEndTurnDraw: actionWillDraw });
      if (st0.hand <= 3 && spend.fromHand > 0) st.quality = (st.quality || 0) - 0.30;
    }
    if (act.targetSpace != null && st.myPos != null && st.oppPos != null) {
      const crossed = (st.myPos < st.oppPos && act.targetSpace > st.oppPos) || (st.myPos > st.oppPos && act.targetSpace < st.oppPos);
      st.myPos = act.targetSpace;
      st.dist = Math.abs(st.myPos - st.oppPos);
      if (crossed && plan.draws) { st.hand += plan.draws; planDraw(st, plan.draws); }
    } else {
      if (act.direction === 'advance' || act.direction === 'retreat') {
        const mv = plan.moveAmount || 1;
        if (st.myPos != null && st.oppPos != null && typeof Engine !== 'undefined' && Engine.simulateMovementPath) {
          const sim = Engine.simulateMovementPath(st.myPos, st.oppPos, mv, act.direction);
          st.myPos = sim.endSpace;
          st.dist = Math.abs(st.myPos - st.oppPos);
        } else {
          st.dist = act.direction === 'advance'
            ? distanceAfterFreeMove(st.dist, mv, 'advance')
            : Math.min(BOARD_SIZE - 1, st.dist + mv);
        }
      }
      const closes = plan.closes != null ? plan.closes : spec.planCloses;
      if (closes) {
        st.dist = Math.max(1, st.dist - closes);
        if (st.myPos != null && st.oppPos != null) {
          const side = st.myPos <= st.oppPos ? -1 : 1;
          st.myPos = Math.max(0, Math.min(BOARD_SIZE - 1, st.oppPos + side * st.dist));
        }
      }
      if (plan.draws) { st.hand += plan.draws; planDraw(st, plan.draws); }
    }
    const alwaysStrikes = plan.alwaysStrikes != null ? plan.alwaysStrikes : spec.alwaysStrikes;
    if (st.exceeded && plan.exceededDraws) { st.hand += plan.exceededDraws; planDraw(st, plan.exceededDraws); }
    if (st.exceeded && plan.exceededGauges != null) {
      st.gauge += Math.min(st.hand, plan.exceededGauges);
    } else if (plan.gauges) {
      st.gauge += plan.gauges;
    }
    let didActionStrike = false;
    if (alwaysStrikes || (plan.mayStrike && st.exceeded)) {
      const actionStrikeMods = (st.exceeded && plan.exceededPowBonus)
        ? { ...st.mods, pow: (st.mods.pow || 0) + plan.exceededPowBonus }
        : st.mods;
      const ex = ctx.exchangeDetail(st.dist, actionStrikeMods, st.exceeded, true, st.usedMask || 0, st.myPos, st.oppPos, st.eddiePos);
      if (alwaysStrikes || ex.value > -0.25) {
        const f = planHandFactor(st);
        st.oppLife = Math.max(0, st.oppLife - ex.myDmg * f);
        st.myLife = Math.max(0, st.myLife - ex.oppDmg * f);
        applySetTimeCost(ex);
        markStrikeCommit(ex);
        st.gauge += 0.7;
        st.usedAttacks = (st.usedAttacks || 0) + 1;
        st.justStruck = true;
        st.advantage = !!ex.grantsAdvantage;
        const hitDraws = (st.exceeded && plan.exceededHitDraws) ? plan.exceededHitDraws : (plan.hitDraws || 0);
        if (hitDraws > 0 && ex.myDmg > 0) {
          const hitScale = Math.min(1, ex.myDmg / 3.5);
          st.hand += hitDraws * hitScale;
          planDraw(st, Math.ceil(hitDraws * hitScale));
        }
        decayStrikeBoosts();
        didActionStrike = true;
      }
    }
    if (!didActionStrike) { st.hand += 1; planDraw(st, 1); }
  } else if (act.type === 'reshuffle') {
    const prevDeck = st.deck;
    const prevDiscard = st.discard || 0;
    st.deck = prevDeck + prevDiscard;
    st.discard = 0;
    st.reshuffleUsed = true;
    if (st.astralOutOfPlay) {
      st.astralOutOfPlay = false;
      st.hand += 1;
      st.quality = (st.quality || 0) + 1.35;
    }
    st.hand += 1;
    planDraw(st, 1);
    const inRangeFrac = ctx.myInRangeFraction ? ctx.myInRangeFraction(st.dist, st.usedMask || 0) : 0.5;
    if (prevDeck <= 1 && prevDiscard >= 4) {
      st.quality = (st.quality || 0) + 1.15;
    } else if (prevDeck <= 4 && prevDiscard >= 8 && (st.discardQuality || 0) > 0.15) {
      const handNeedScale = inRangeFrac <= 0.35 ? 1.15 : (st0.hand <= 3 ? 1.0 : 0.65);
      st.quality = (st.quality || 0) + (0.35 + (st.discardQuality || 0) * 0.85) * handNeedScale;
    } else if (!st0.astralOutOfPlay && prevDeck >= 4) {
      st.quality = (st.quality || 0) - 0.50;
    }
  }
  return { st, gain };
}

function planApplyOppTurn(st0, ctx) {
  const st = planClone(st0);
  if (st.advantage) { st.advantage = false; st.justStruck = false; return { st, gain: 0 }; }
  const oppStrikeDiscount = st.justStruck ? 0.85 : 1.0;
  st.justStruck = false;
  const theirDetail = ctx.oppInitiateDetail(st.dist, st.mods, st.exceeded, st.myPos, st.oppPos, st.eddiePos);
  const oppDefFactor = Math.max(0.84, planHandFactor(st));
  const theirEv = (theirDetail.value * oppStrikeDiscount) / oppDefFactor;
  const oppInRange = ctx.oppInRangeFraction(st.dist);
  let appetite = Math.max(0.15, Math.min(1, 0.35 + theirEv * 0.25));
  const oppHasLiveBoost = !!(ctx.oppMods && ctx.oppMods.hasOwnContinuousBoost);
  if (oppHasLiveBoost && oppInRange > 0) {
    appetite = Math.max(appetite, 0.80);
  }
  const expOppDmg = Math.max(0, theirDetail.dmgToMe * oppStrikeDiscount) / oppDefFactor;
  if (st.myLife > 0 && expOppDmg >= st.myLife && oppInRange > 0) {
    appetite = Math.max(appetite, 0.90);
  }
  let pStrike = Math.max(0, Math.min(0.92, oppInRange * 0.85 * appetite * oppStrikeDiscount));
  if (oppHasLiveBoost && oppInRange > 0) {
    pStrike = Math.max(pStrike, Math.min(0.92, oppInRange * 0.92));
  }
  const gain = 0;
  st.myLife = Math.max(0, st.myLife - pStrike * expOppDmg);
  if (st0.myLife > 0 && expOppDmg >= st0.myLife && pStrike >= 0.25) {
    st.quality = (st.quality || 0) - Math.min(3.5, 1.8 * pStrike * (expOppDmg / Math.max(1, st0.myLife)));
  }
  if (st.mods && st.mods.hasOwnContinuousBoost && pStrike >= 0.35) {
    st.mods = boostModsFromKeys([]);
    st.continuous = 0;
  }
  st.quality = (st.quality || 0) - ctx.cfg.w.oppTempo * (1 - pStrike);
  if (!st.oppExceeded && st.oppGauge != null && st.oppExceedCost != null && st.oppGauge >= st.oppExceedCost && pStrike < 0.55) {
    st.quality = (st.quality || 0) - 0.25 * (1 - pStrike);
  }
  if (st.oppOverdriveCount > 0) {
    st.oppOverdriveCount = Math.max(0, st.oppOverdriveCount - 1);
    st.quality += 0.22 * (1 - pStrike);
  }
  const drift = (1 - pStrike) * 0.5;
  st.dist = Math.round(st.dist + (ctx.oppPreferredDist - st.dist) * drift);
  st.dist = Math.max(1, Math.min(BOARD_SIZE - 1, st.dist));
  if (st.myPos != null && st.oppPos != null) {
    const dir = st.oppPos >= st.myPos ? 1 : -1;
    st.oppPos = Math.max(0, Math.min(BOARD_SIZE - 1, st.myPos + dir * st.dist));
  }
  return { st, gain };
}

function computeMatchPhaseWeights(myLife, oppLife, maxLife = 30, oppMaxLife = 30) {
  const myPct = myLife / Math.max(1, maxLife);
  const oppPct = oppLife / Math.max(1, oppMaxLife);
  if (myLife <= 10 || oppLife <= 10 || myPct <= 0.34 || oppPct <= 0.34) {
    return { phase: 'endgame', gaugeScale: 0.65, exceedScale: 0.55, handScale: 0.82, setupScale: 1.28 };
  }
  if (myLife >= 22 && oppLife >= 22 && myPct >= 0.73 && oppPct >= 0.73) {
    return { phase: 'opening', gaugeScale: 1.15, exceedScale: 1.15, handScale: 1.08, setupScale: 0.95 };
  }
  return { phase: 'midgame', gaugeScale: 1.0, exceedScale: 1.0, handScale: 1.0, setupScale: 1.0 };
}

function planEvaluate(st, ctx) {
  const w = ctx.cfg.w;
  const phaseW = computeMatchPhaseWeights(st.myLife, st.oppLife, st.maxLife || 30, st.oppMaxLife || 30);
  let v = 0;
  v += w.life * ((st.myLife - st.oppLife));
  if (st.oppLife <= 0) v += 25;
  if (st.myLife <= 0) v -= 25;
  let exVal = ctx.exchangeDetail
    ? ctx.exchangeDetail(st.dist, st.mods, st.exceeded, true, st.usedMask || 0, st.myPos, st.oppPos, st.eddiePos).value
    : ctx.exchangeValue(st.dist, st.mods, st.exceeded, true);
  if ((st.drawnCards || 0) > 0 && ctx.deckDrawExchangeBoost) {
    const curFrac = ctx.myInRangeFraction(st.dist, st.usedMask || 0);
    if (curFrac < 0.5) {
      const drawScale = curFrac === 0 ? 1.0 : Math.min(0.7, (0.5 - curFrac) * 1.4);
      exVal += drawScale * ctx.deckDrawExchangeBoost(st.dist, st.mods, st.exceeded, st.drawnCards, exVal);
    }
  }
  v += w.strikeSetup * phaseW.setupScale * exVal * planHandFactor(st);
  v += w.range * (ctx.myInRangeFraction(st.dist, st.usedMask || 0) - 0.5 * ctx.oppInRangeFraction(st.dist));
  if (st.myPos != null && st.oppPos != null) {
    const cornerWeight = st.dist <= 2 ? 0.55 : (st.dist === 3 ? 0.32 : 0.14);
    if (st.oppPos === 0 || st.oppPos === BOARD_SIZE - 1) v += cornerWeight;
    if (st.myPos === 0 || st.myPos === BOARD_SIZE - 1) v -= cornerWeight;
  }
  const targetGauge = st.exceedCost + (st.preferredExceedReserveGauge || 0);
  const usefulGauge = Math.min(st.gauge, targetGauge);
  v += (w.gauge * usefulGauge + w.gauge * 0.4 * Math.max(0, st.gauge - targetGauge)) * phaseW.gaugeScale;
  if (!st.exceeded && st.canExceedAction !== false && !st.exceedIsPenalty && st.gauge >= targetGauge) v += w.canExceed * phaseW.exceedScale;
  const withinHand = Math.min(st.hand, st.maxHand);
  if (st.lowHandThreshold > 0) {
    const cappedHand = Math.min(withinHand, st.lowHandThreshold);
    const excessHand = Math.max(0, withinHand - (st.lowHandThreshold + 1));
    v += w.hand * cappedHand - 0.25 * excessHand + w.overdraw * Math.max(0, st.hand - st.maxHand);
    if (st.hand >= 2 && st.hand <= st.lowHandThreshold + 1) v += 0.45;
  } else {
    let handVal = -0.55;
    if (withinHand >= 1) {
      handVal = 0.15 + Math.max(0, Math.min(withinHand, 5) - 1) * 0.36 + Math.max(0, withinHand - 5) * 0.14;
    }
    v += handVal * phaseW.handScale + w.overdraw * Math.max(0, st.hand - st.maxHand);
  }
  const cappedCont = Math.min(2, st.continuous);
  const effContinuous = cappedCont <= 1 ? cappedCont : (1 + 0.30 * (cappedCont - 1));
  v += w.boost * effContinuous;
  if (st.exceeded) {
    if (st.exceedIsPenalty) {
      v -= 2.0;
    } else {
      let exceedVal = (w.exceeded + (st.exceededOngoingBonus || 0)) * phaseW.exceedScale;
      if (st.sealsUltras && st.sealedCount < 2) exceedVal *= 0.35;
      if (st.optionalExceedLifeThreshold > 0 && st.oppLife <= st.optionalExceedLifeThreshold) exceedVal *= 0.4;
      if (st.exceededWithZeroReserve) exceedVal -= 0.75;
      v += exceedVal;
    }
  } else if (st.exceedIsPenalty && st.deck <= 5) {
    v += 0.35 * Math.min(3, st.normalsInHand || 0);
  }
  if (st.advantage) {
    const followReach = ctx.myInRangeFraction ? ctx.myInRangeFraction(st.dist, st.usedMask || 0) : 0.5;
    const readyScale = st.hand <= 0
      ? 0.25
      : (followReach > 0 ? (0.85 + Math.min(0.65, followReach * 0.75) + (exVal > 0.5 ? 0.25 : 0)) : 0.55);
    const cornerPinBonus = (st.oppPos === 0 || st.oppPos === BOARD_SIZE - 1) && st.dist <= 2 ? 0.30 : 0;
    v += w.advantage * readyScale + cornerPinBonus;
  }
  if (st.deckOut) v -= 25;
  if (st.deck <= 2 && st.reshuffleUsed) v += w.deckRisk;
  if (st.reshuffleUsed && st.deck <= 13) {
    v -= 0.60 * (14 - st.deck);
    if (st.deck <= 4) v -= 1.2;
    if (st.deck === 0) v -= 12.0;
  }
  if (st.oppReshuffleUsed && st.oppDeckCount != null && st.oppDeckCount <= 6) {
    const oppClockPressure = (7 - st.oppDeckCount) * 0.28;
    const mySafeDeck = (!st.reshuffleUsed || st.deck > st.oppDeckCount + 2);
    if (mySafeDeck && st.myLife > 6) {
      v += oppClockPressure * Math.min(1.5, st.myLife / 14);
    }
  }
  v += w.multiUse * Math.min(st.multiUse, st.hand);
  v += (st.quality || 0);
  return v;
}

function planThreeTurns({ mePublicFull, oppPublic, canExceed, rng, myBoostMods, topBoost, boosts, actionScore, includeRanked = false }) {
  const ctx = buildPlanContext({ mePublicFull, oppPublic, myBoostMods, rng });
  if (!ctx.oppHands.length || !ctx.myHand.length) return null;
  const root = planRootState(mePublicFull, oppPublic, myBoostMods);
  const extra = { actionScore };
  const boostCandidates = boosts || topBoost;
  const first = planCandidateActions(root, ctx, mePublicFull, canExceed, boostCandidates);
  if (!first.length) return null;
  const d = ctx.cfg.discount;
  // Press harder when behind, bank resources when ahead — the life-awareness the
  // unreachable one-turn heuristic used to carry. Applied to the LINE's total damage
  // swing rather than inside planEvaluate, so the leaf evaluation stays exactly linear
  // in the life lead (pinned by test_ai_planner.js).
  const maxLife = root.maxLife || 30, oppMaxLife = root.oppMaxLife || 30;
  let desperation = Math.max(-1, Math.min(1, ((root.oppLife / oppMaxLife) - (root.myLife / maxLife)) * 2));
  if (root.reshuffleUsed && root.deck <= 12) {
    // Under a post-reshuffle deck clock, stalling while ahead loses to deck-out — press for KO.
    desperation = Math.max(0.65, desperation);
  }

  const normalizeAct = (act) => {
    if (act.type === 'boost_cancel') {
      return {
        type: 'boost',
        uid: act.uid,
        cancelPlan: {
          followUp: act.followUp,
          secondBoostUid: act.secondBoost ? act.secondBoost.card.uid : null,
        },
      };
    }
    const out = { type: act.type };
    if (act.type === 'move') {
      out.target = act.target;
      if (Number.isInteger(act.targetSpace)) out.targetSpace = act.targetSpace;
      else if (Number.isInteger(act.targetPos)) out.targetSpace = act.targetPos;
    }
    if (act.type === 'changecards') {
      out.n = act.n;
      if (Array.isArray(act.uids) && act.uids.length > 0) out.uids = act.uids;
    }
    if (act.type === 'boost') out.uid = act.uid;
    if (act.type === 'action') {
      if (act.direction) out.direction = act.direction;
      if (act.steps != null) out.steps = act.steps;
      if (act.targetSpace != null) out.targetSpace = act.targetSpace;
    }
    return out;
  };

  let bestAct = null, bestScore = -Infinity;
  const scoredList = includeRanked ? [] : null;
  for (const a1 of first) {
    const r1 = planApplyMyAction(root, a1, ctx, extra);
    if (r1.st.oppLife <= 0) {
      let total = r1.gain + planEvaluate(r1.st, ctx);
      const dealt = root.oppLife - r1.st.oppLife;
      const taken = root.myLife - r1.st.myLife;
      total += ctx.cfg.aggression * desperation * (dealt - taken);
      if (scoredList) scoredList.push({ raw: a1, action: normalizeAct(a1), score: total });
      if (total > bestScore) { bestScore = total; bestAct = a1; }
      continue;
    }
    const r2 = planApplyOppTurn(r1.st, ctx);
    // Third turn: expand the same vocabulary again, beam-limited by a cheap static
    // pre-score so the branching factor stays flat instead of squaring.
    const third = planCandidateActions(r2.st, ctx, mePublicFull, canExceed && !r2.st.exceeded,
      boostCandidates, ctx.cfg.ply3MoveTargets);
    let bestThird = -Infinity, bestLeafState = null;
    for (const a3 of third) {
      const r3 = planApplyMyAction(r2.st, a3, ctx, extra);
      const leaf = r3.gain + planEvaluate(r3.st, ctx);
      if (leaf > bestThird) { bestThird = leaf; bestLeafState = r3.st; }
    }
    if (bestThird === -Infinity) { bestThird = planEvaluate(r2.st, ctx); bestLeafState = r2.st; }
    let total = r1.gain + d * r2.gain + d * d * bestThird;
    if (bestLeafState) {
      const dealt = root.oppLife - bestLeafState.oppLife;
      const taken = root.myLife - bestLeafState.myLife;
      total += ctx.cfg.aggression * desperation * (dealt - taken);
    }
    if (scoredList) scoredList.push({ raw: a1, action: normalizeAct(a1), score: total });
    if (total > bestScore) { bestScore = total; bestAct = a1; }
  }
  if (!bestAct) return null;
  const result = { action: normalizeAct(bestAct), score: bestScore };
  if (scoredList) {
    scoredList.sort((a, b) => b.score - a.score);
    result.ranked = scoredList;
  }
  return result;
}

// ---------------- non-strike action heuristic (full info about itself, public info about opponent) ----------------
// `randomness` (see AI_DIFFICULTIES): with that probability, skip all evaluation below
// and just take a uniform-random legal action instead. `myBoostMods` (the AI's OWN
// currently-active continuous boosts, full info about itself like everything else this
// function receives) feeds the boost-timing lookahead above — defaults to a zeroed set
// so any call site that hasn't been updated still works (just skips crediting stacking
// with existing boosts, never over-values).
// Generic, data-driven scorer for a character's per-turn Innate/Exceeded action.
//
// This used to be a chain of `characterKey === '...'` branches — which violates the
// project's own architecture rule (HANDOFF §4b: never branch on characterKey outside
// cards.js) and, more practically, meant every new character with an action needed a
// matching edit here or scored -Infinity forever. The per-character knowledge now lives
// on `CHARACTERS[key].action.planning` in cards.js; this reads it.
//
// (Worth recording, because the opposite was assumed at the start of this work: only 9
// of the 40 characters in CHARACTERS have an `action` at all, and they are exactly the 9
// the old chain covered. The -Infinity default only ever fired for genuinely passive
// characters, where it is correct — render.js's actionButtons() doesn't even draw a
// button for them. So this is an architecture fix, not a coverage fix.)
function scoreCharacterAction(characterKey, ctx) {
  const { mePublicFull, dist, handCount, inRangeCount, boostMods } = ctx;
  const char = CHARACTERS[characterKey];
  if (!char || !char.action || (char.action.normalOnly && mePublicFull && mePublicFull.exceeded)) return -Infinity;
  const plan = char.action.planning;
  if (!plan) return scoreCharacterActionLegacy(characterKey, ctx);

  // Affordability first: an action the AI can't pay for must never be chosen, or
  // ui.js's runAITurn picks 'action' and then silently skips the turn.
  const cost = typeof char.actionForceCost === 'function' ? (char.actionForceCost(mePublicFull) || 0) : (char.actionForceCost || 0);
  if (cost > 0 && !canPayExactForce([...(mePublicFull.hand || []), ...(mePublicFull.gauge || [])], cost)) return -Infinity;

  // Hard preconditions — an action whose effect can't happen is a wasted turn (and, for
  // the paid ones, a wasted Force payment too).
  if (plan.needsDeck && mePublicFull.deck.length === 0 && mePublicFull.discard.length === 0) return -Infinity;
  if (plan.needsContinuousBoostInHand) {
    const sources = mePublicFull.exceeded ? [...mePublicFull.hand, ...mePublicFull.gauge] : mePublicFull.hand;
    if (!sources.some(c => c && c.boost && c.boost.continuous)) return -Infinity;
  }
  if (plan.wantsFullHand && handCount === 0) return -Infinity;
  if (plan.chargesCard && (mePublicFull.chargedCard || handCount === 0)) return -Infinity;
  if (plan.storesFuha && ((mePublicFull.fuhaCards || []).length >= 3 || handCount === 0 || mePublicFull.exceeded)) return -Infinity;
  // An action that commits to a Strike with nothing that can connect, and no
  // repositioning of its own to fix that, is a guaranteed whiff.
  if (plan.alwaysStrikes) {
    const closes = plan.closes || 0;
    const postDist = closes ? Math.max(1, dist - closes) : dist;
    const postInRange = closes
      ? (mePublicFull.hand || []).filter(c => isEffectivelyInRange(c, postDist, boostMods, characterKey, mePublicFull.exceeded)).length
      : inRangeCount;
    if (postInRange === 0) return -Infinity;
  }

  let value = plan.base != null ? plan.base : 0.2;
  if (plan.chargesCard) {
    value += 0.45;
    if (mePublicFull.exceeded) value += 0.2;
  }
  if (plan.storesFuha) {
    const stored = (mePublicFull.fuhaCards || []).length;
    if (stored === 0 && handCount >= 3) value += 0.35;
    else if (stored === 1 && handCount >= 4) value += 0.15;
    else if (handCount <= 2) value -= 0.25;
  }
  if (plan.wantsOutOfRange && inRangeCount === 0) value += 0.4;
  if (plan.wantsInRange) value += inRangeCount > 0 ? 0.15 : -0.4;
  if (plan.wantsThinHand && handCount <= 3) value += 0.2;
  if (plan.wantsFullHand) {
    if (handCount >= 4) value += 0.15;
    // Gauge-conversion actions matter most when Exceed is still out of reach.
    if (mePublicFull.gauge.length < (char.exceedCost || 2)) value += 0.25;
  }
  if (plan.mayStrike && mePublicFull.exceeded) value += 0.15;
  if (plan.exceededBonus && mePublicFull.exceeded) value += plan.exceededBonus;
  // Dynamic deck-boost & hand-diversity scoring for topdeck-boost actions (Faust):
  // strong when holding diverse range bands (R1, R2-3, R4+) and remaining deck has high
  // boost quality; penalized when hand is single-range or low HP risks Bomb self-damage.
  if (char.prefersRangeDiversity && plan.needsDeck) {
    const hand = mePublicFull.hand || [];
    const bands = new Set();
    for (const c of hand) {
      if (!c.range) continue;
      if (c.range[0] <= 1) bands.add('close');
      if (c.range[0] <= 3 && c.range[1] >= 2) bands.add('mid');
      if (c.range[1] >= 4) bands.add('far');
    }
    const diversityBonus = (bands.size - 1) * 0.25; // 0 for 1 band, +0.25 for 2, +0.5 for all 3
    const deck = mePublicFull.deck || [];
    let deckBoostQuality = 0;
    if (deck.length > 0) {
      const avg = deck.reduce((s, c) => s + scoreBoostCard(c) + (getBoostMoveSpec(c) ? 1.0 : 0), 0) / deck.length;
      deckBoostQuality = Math.min(0.45, avg * 0.12);
    }
    const myLife = ctx.life != null ? ctx.life : (mePublicFull.life != null ? mePublicFull.life : 30);
    const selfDmgRisk = myLife <= 5 ? -0.35 : 0;
    value += diversityBonus + deckBoostQuality + selfDmgRisk;
  }
  return value;
}

// Decide how many stored Fuha cards to spend when setting an attack (Juri Han).
function chooseFuhaSpendCount({ player, card, isInitiator = false, dist = 1, oppPublic = null, myBoostMods = null, rng = Math.random, randomness = 0 }) {
  if (!player || !card || !(player.fuhaCards && player.fuhaCards.length)) return 0;
  const stored = player.fuhaCards.length;
  const maxSpend = card.allowsExtraFuhaSpend ? stored : 1;
  if (randomness >= 0.9 && typeof rng === 'function' && rng() < 0.4) {
    return Math.floor(rng() * (maxSpend + 1));
  }
  const baseInRange = !card.alwaysMiss && isEffectivelyInRange(card, dist, myBoostMods, player.characterKey, !!player.exceeded);
  const fuhaRangeBonus = card.fuha && card.fuha.rangeMaxBonus ? card.fuha.rangeMaxBonus : 0;
  const fuhaUnlocksRange = !baseInRange && !card.alwaysMiss && fuhaRangeBonus > 0 &&
    cardReachesFrom(card, dist, myBoostMods, ((myBoostMods && myBoostMods.rangeMaxBonus) || 0) + fuhaRangeBonus, null, true, 0);
  const canReach = baseInRange || fuhaUnlocksRange;

  if (card.allowsExtraFuhaSpend) {
    if (!canReach) return 0;
    const oppLife = oppPublic && oppPublic.life != null ? oppPublic.life : 30;
    if (oppLife <= 12 || stored >= 2 || player.exceeded) return stored;
    return 1;
  }
  if (!canReach) return 0;
  if (card.fuha && !player.exceeded) {
    if (fuhaUnlocksRange) return 1;
    if (card.fuha.statMods || card.fuha.ignoreArmor || card.fuha.after) return 1;
  }
  if (player.exceeded) return 1; // +1 POW, +1 SPD is strong on any connecting attack
  if (stored >= 2 || isInitiator) return 1;
  return 0;
}

// Decide set-time Kunai mode ('none' | 'pow' | 'spd' | 'both') for Ibuki.
function chooseKunaiMode({ player, card, isInitiator = false, dist = 1, oppPublic = null, myBoostMods = null, rng = Math.random, randomness = 0 }) {
  if (!player || !card || card.alwaysMiss || (player.kunai || 0) <= 0) return 'none';
  if (randomness >= 0.9 && typeof rng === 'function' && rng() < 0.35) {
    if (player.exceeded) return rng() < 0.5 ? 'both' : 'none';
    const r = rng();
    return r < 0.33 ? 'pow' : r < 0.66 ? 'spd' : 'none';
  }
  const inRange = isEffectivelyInRange(card, dist, myBoostMods, player.characterKey, !!player.exceeded);
  const kunaiMaxBonus = (card.hooks && card.hooks.beforeOptionalKunaiSpend && card.hooks.beforeOptionalKunaiSpend.rangeMaxPer)
    ? Math.min(player.kunai - 1, card.hooks.beforeOptionalKunaiSpend.max || 0) * (card.hooks.beforeOptionalKunaiSpend.rangeMaxPer || 0)
    : 0;
  const canReach = inRange || (kunaiMaxBonus > 0 && cardReachesFrom(card, dist, myBoostMods, ((myBoostMods && myBoostMods.rangeMaxBonus) || 0) + kunaiMaxBonus, null, true, 0));
  if (!canReach) return 'none';
  if (player.exceeded) return 'both';
  if ((player.kunai || 0) <= 1 && !isInitiator && (card.spd || 0) < 4) return 'none';
  return (card.spd || 0) >= 4 ? 'spd' : 'pow';
}

// The pre-`planning` scoring chain, kept as a fallback for any character whose action
// has no metadata yet (adding one should be a cards.js edit, not an ai.js one).
function scoreCharacterActionLegacy(characterKey, { mePublicFull, oppPublic, dist, life, maxLife, oppLife, oppMaxLife, handCount, inRangeCount }) {
  const char = CHARACTERS[characterKey];
  if (!char || !char.action || (char.action.normalOnly && mePublicFull && mePublicFull.exceeded)) return -Infinity;

  // Ryu's action: Move 1 (free repositioning every turn).
  if (characterKey === 'ryu') {
    const { target: bestMove } = bestMoveTarget(mePublicFull.hand, dist);
    // Value increases if this move gets more cards in range, decreases if we'd be moving away from that target.
    // Simple heuristic: moving toward bestMove distance is almost always worth it (free card advantage potential).
    const moveValue = Math.abs(dist - bestMove) > 0 ? 0.4 : -0.1;
    return moveValue;
  }

  // Ken's action: Close 1, draw 1. Enhanced by Exceed: Close 1 + draw 1, then may Strike.
  if (characterKey === 'ken') {
    // Close is almost always useful (get in range faster), draw is always good (more options).
    let actionValue = 0.3;
    // Bonus if we're out of range (Close gets us in).
    if (inRangeCount === 0) actionValue += 0.4;
    // Big bonus if exceeded and we can chain into a Strike (mayStrike: true).
    if (mePublicFull.exceeded) actionValue += 0.3;
    return actionValue;
  }

  // Actions with a real [1] Force cost (Baiken/I-No/Jack-O, see HANDOFF.md §6) are only
  // worth scoring if the AI can actually pay it — otherwise ui.js's runAITurn would pick
  // 'action' and then silently skip the turn when it can't afford it. Same shallow
  // "any single card works" affordability check the rest of this heuristic uses (actual
  // Force-value accounting happens later, in ui.js's pickForceUidsForTarget).
  const cost = typeof char.actionForceCost === 'function' ? (char.actionForceCost(mePublicFull) || 0) : (char.actionForceCost || 0);
  if (cost > 0 && !canPayExactForce([...(mePublicFull.hand || []), ...(mePublicFull.gauge || [])], cost)) return -Infinity;

  // Baiken's action: Pull 2 (Innate stops adjacent; Exceed may cross), then always
  // Strike (+1POW if Exceeded — actionStrikePowBonus). Unlike Ryu/Ken, this always
  // commits to a Strike this turn, so it's most valuable when the hand is otherwise
  // out of range (the Pull fixes that) — same "no deeper lookahead" simplification
  // level as Ryu/Ken above.
  if (characterKey === 'baiken') {
    let actionValue = 0.2;
    if (inRangeCount === 0) actionValue += 0.4;
    if (mePublicFull.exceeded) actionValue += 0.1;
    return actionValue;
  }

  // I-No's action: Advance 2, then always Strike (+1POW if Exceeded) — same shape as
  // Baiken's above, just Advance instead of Pull.
  if (characterKey === 'ino') {
    let actionValue = 0.2;
    if (inRangeCount === 0) actionValue += 0.4;
    if (mePublicFull.exceeded) actionValue += 0.1;
    return actionValue;
  }

  // Jack-O's action: forced Continuous Boost play (uncancelable) from hand (or hand+
  // Gauge if Exceeded), then always Strike. Only worth taking when a Continuous Boost
  // is actually available — mirrors the action's own no-op-if-none check in cards.js,
  // otherwise it burns the [1] Force for nothing.
  if (characterKey === 'jacko') {
    const sources = mePublicFull.exceeded ? [...mePublicFull.hand, ...mePublicFull.gauge] : mePublicFull.hand;
    const hasContinuousBoost = sources.some(c => c && c.boost && c.boost.continuous);
    if (!hasContinuousBoost) return -Infinity;
    return 0.3;
  }

  // Giovanna's action: Strike with "Hit: Draw N" (wired via actionStrikeHitHook). No
  // repositioning component (unlike Baiken/I-No), so it's only worth it when something's
  // already in range — otherwise it's just a guaranteed whiff.
  if (characterKey === 'giovanna') {
    if (inRangeCount === 0) return -Infinity;
    return mePublicFull.exceeded ? 0.3 : 0.15;
  }

  // Bang's action: "Look at the top 2 cards of your deck, draw 1, discard the other."
  // Free selective card draw with no downside beyond spending the turn — worth about
  // as much as Ryu's free Move, and worth slightly more when the hand is thin or
  // nothing is in range (a filtered draw is the best fix available for both).
  if (characterKey === 'bang') {
    if (mePublicFull.deck.length === 0 && mePublicFull.discard.length === 0) return -Infinity;
    let actionValue = 0.35;
    if (handCount <= 3) actionValue += 0.2;
    if (inRangeCount === 0) actionValue += 0.1;
    return actionValue;
  }

  // Faust's action: forced Boost from the top of the deck (uncancelable), then Strike
  // if a Boost card came up. Value is speculative (the AI can't see the deck's top
  // card ahead of time), so scored modestly — same "no deeper lookahead" spirit as
  // this function's other branches — and only when there's a card left to reveal.
  if (characterKey === 'faust') {
    if (mePublicFull.deck.length === 0) return -Infinity;
    return 0.1;
  }

  // M. Bison's action: "Add [up to N] card(s) from hand to Gauge, draw that many" —
  // pure card-economy conversion (Gauge is valuable for Exceed/Ultras/Criticals), no
  // Force cost. Worth more with a fuller hand (more spare cards to convert) and when
  // Gauge is running low relative to Exceed cost.
  if (characterKey === 'mbison') {
    if (handCount === 0) return -Infinity;
    const gaugeLow = mePublicFull.gauge.length < (char.exceedCost || 2);
    let actionValue = 0.15;
    if (gaugeLow) actionValue += 0.25;
    if (handCount >= 4) actionValue += 0.15;
    return actionValue;
  }

  // Default: unknown action type, don't score it.
  return -Infinity;
}

// Prepare (draw 1, free) vs ChangeCards (discard N, draw N) both put a fresh card in
// hand, but ChangeCards actually gets rid of dead weight first — cards that are neither
// boosts nor currently reachable. Prepare is only the smarter pick when the hand doesn't
// have much dead weight to shed; otherwise it's strictly worse than ChangeCards for the
// same "get a new card" goal, since it leaves the dead card sitting in hand.
function preferChangeCardsOverPrepare(hand, dist, boostMods, characterKey = null, exceeded = false) {
  const handCount = hand.length;
  if (handCount < 2) return false;
  const deadCount = hand.filter(c =>
    !c.alwaysMiss &&
    !isEffectivelyInRange(c, dist, boostMods, characterKey, exceeded) &&
    !(c.boost && (c.boost.force || 0) === 0 && scoreBoostCard(c) >= 1.8)
  ).length;
  const inRangeCount = hand.filter(c => !c.alwaysMiss && isEffectivelyInRange(c, dist, boostMods, characterKey, exceeded)).length;
  if (inRangeCount === 0 && deadCount >= 1) return true;
  return deadCount >= Math.ceil(handCount / 2);
}

// Is there a strike from here that kills through the opponent's best answer? Uses the
// same evaluator the strike selector uses, so "the AI thinks this is lethal" and "the AI
// would actually pick this card" cannot disagree. Deliberately conservative: it takes
// the MINIMUM damage across their plausible answers, so a maybe-kill doesn't fire it.
function certainLethal({ mePublicFull, oppPublic, dist, myBoostMods, rng }) {
  if (!mePublicFull.hand.length || oppPublic.life <= 0) return false;
  const mb = myBoostMods || boostModsFromKeys([]);
  const myGauge = (mePublicFull.gauge || []).length;
  const myDiscLen = Array.isArray(mePublicFull.discard) ? mePublicFull.discard.length : 0;
  // Fast-path: if no affordable card can possibly reach oppPublic.life even with boost/edge/critical/Astral headroom, skip sampling.
  let maxUpperPow = -Infinity;
  for (const card of mePublicFull.hand) {
    if (effectiveUltraGaugeCost(card, mePublicFull.characterKey, mePublicFull.exceeded, mePublicFull.overdrive, mePublicFull.hand.length) > myGauge) continue;
    const upper = (card.pow || 0) + (mb.pow || 0) + 10 + myDiscLen;
    if (upper > maxUpperPow) maxUpperPow = upper;
  }
  if (maxUpperPow < oppPublic.life) return false;
  const ob = boostModsFromKeys(oppPublic.boostKeys);
  const oppGauge = (oppPublic.gaugeKeys || []).length;
  const answers = buildOpponentAnswerSet(oppPublic, rng, 16);
  if (!answers.length) return false;
  for (const card of mePublicFull.hand) {
    if (effectiveUltraGaugeCost(card, mePublicFull.characterKey, mePublicFull.exceeded, mePublicFull.overdrive, mePublicFull.hand.length) > myGauge) continue;
    let worst = Infinity;
    for (const a of answers) {
      const d = evalMatchupDetail({
        myCard: card, myPos: mePublicFull.pos, myBoostMods: mb,
        oppCard: a.card, oppPos: oppPublic.pos, oppBoostMods: ob,
        iInitiated: true, myExceeded: !!mePublicFull.exceeded, oppExceeded: !!oppPublic.exceeded,
        myCharacterKey: mePublicFull.characterKey, oppCharacterKey: oppPublic.characterKey,
        myGaugeCount: myGauge, oppGaugeCount: oppGauge,
        myLife: mePublicFull.life, oppLife: oppPublic.life,
        myHandCount: mePublicFull.hand.length, oppHandCount: oppPublic.handCount,
        myDiscardCount: myDiscLen, oppDiscardCount: Array.isArray(oppPublic.discardKeys) ? oppPublic.discardKeys.length : 0,
        myOverdrive: mePublicFull.overdrive, oppOverdrive: oppPublic.overdriveKeys,
      });
      if (d.myDmg < worst) worst = d.myDmg;
      if (worst < oppPublic.life) break;
    }
    if (worst >= oppPublic.life) return true;
  }
  return false;
}

// Every zero-Force Boost in hand, ranked, annotated with what the three-turn planner
// needs to model it as a distinct candidate action:
//   `reposition`  — the distance a movement Boost (Run/Backstep) would move me to
//   `staticValue` — the non-positional, non-stat value of the card (Reading's forced
//                   defence, Block's naming, Tech's denial), which has no state effect
//                   for the planner to simulate and would otherwise score as zero.
function buildBoostCandidates(mePublicFull, dist, oppPublic, myBoostMods, hand) {
  const ctx = {
    hand, dist, oppBoostsInPlay: oppPublic.boostKeys, oppPublic, boostMods: myBoostMods,
    myCharacterKey: mePublicFull.characterKey, myExceeded: !!mePublicFull.exceeded,
    myDeckLen: (mePublicFull.deck || []).length, myReshuffleUsed: !!mePublicFull.reshuffleUsed,
  };
  const pool = [...hand, ...(mePublicFull.gauge || [])];
  const out = [];
  for (const card of hand) {
    if (!card.boost) continue;
    const cost = card.boost.force || 0;
    if (cost > 0 && !canPayExactForce(pool, cost, card.uid)) continue;
    const score = scoreBoostCardContextual(card, ctx);
    const entry = { card, score };
    const reachable = movementBoostReachableDist(card, dist);
    if (reachable) {
      // Pick the distance that brings the most of the rest of the hand into range —
      // the same question bestMoveTarget answers for the paid Move action.
      let best = dist, bestCount = -1;
      for (const d of reachable) {
        const count = hand.filter(c => c.uid !== card.uid && isEffectivelyInRange(c, d, myBoostMods)).length;
        if (count > bestCount) { bestCount = count; best = d; }
      }
      entry.reposition = best;
    } else if (!card.boost.continuous) {
      entry.staticValue = score;
    }
    out.push(entry);
  }
  out.sort((a, b) => b.score - a.score);
  return out;
}

function canPayExactForce(cards, targetForce, excludeUid = null) {
  if (targetForce <= 0) return targetForce === 0;
  let ones = 0, twos = 0;
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    if (!c || c.uid === excludeUid) continue;
    if (c.type === 'ultra') twos++;
    else ones++;
  }
  // Official Exceed rules allow Force overpayment (e.g. a 2-Force Ultra paying a 1-Force cost).
  return targetForce <= ones + 2 * twos;
}

// `usePlanner` defaults to the global switch; a caller can force it off for one side to
// A/B the three-turn planner against the legacy one-turn heuristic in the same game.
function isNativeActionLegal(action, me, opp, canExceed) {
  if (!action || !action.type) return false;
  const pool = [...(me.hand || []), ...(me.gauge || [])];
  if (action.type === 'exceed') return !!canExceed;
  if (action.type === 'reshuffle') return !me.reshuffleUsed;
  if (action.type === 'action') {
    const char = CHARACTERS[me.characterKey];
    if (!char || !char.action || (char.action.normalOnly && me.exceeded)) return false;
    const cost = typeof char.actionForceCost === 'function' ? (char.actionForceCost(me) || 0) : (char.actionForceCost || 0);
    return cost === 0 || canPayExactForce(pool, cost);
  }
  if (action.type === 'boost') {
    if (typeof action.cardKey !== 'string') return false;
    const card = (me.hand || []).find(c => c.key === action.cardKey && c.boost);
    if (!card) return false;
    const cost = card.boost.force || 0;
    if (!(cost === 0 || canPayExactForce(pool, cost, card.uid))) return false;
    if (action.cancelPlan != null) {
      if (typeof action.cancelPlan !== 'object') return false;
      if (!card.boost.cancelable) return false;
      const gaugeCount = (me.gauge || []).length;
      if (gaugeCount < 1) return false;
      const fu = action.cancelPlan.followUp;
      if (fu !== 'strike' && fu !== 'exceed' && fu !== 'boost') return false;
      if (fu === 'exceed') {
        const ch = CHARACTERS[me.characterKey];
        if (!ch || ch.canExceedAction === false) return false;
        const exceedCost = ch.exceedCost != null ? ch.exceedCost : 3;
        if (me.exceeded || gaugeCount - 1 < exceedCost) return false;
      }
      if (fu === 'boost') {
        if (typeof action.cancelPlan.secondBoostKey !== 'string') return false;
        const second = (me.hand || []).find(c => c.uid !== card.uid && c.key === action.cancelPlan.secondBoostKey && c.boost);
        if (!second) return false;
      } else if (action.cancelPlan.secondBoostKey != null) {
        if (typeof action.cancelPlan.secondBoostKey !== 'string') return false;
        const second = (me.hand || []).find(c => c.uid !== card.uid && c.key === action.cancelPlan.secondBoostKey && c.boost);
        if (!second) return false;
      }
    }
    return true;
  }
  if (action.type === 'move') {
    if (!Number.isInteger(action.targetSpace) || action.targetSpace < 0 || action.targetSpace > 8) return false;
    if (action.targetSpace === me.pos || (opp && action.targetSpace === opp.pos)) return false;
    const oppKeys = opp ? (opp.boostKeys || (opp.boostsInPlay || []).map(b => (typeof b === 'string' ? b : b && b.card && b.card.key))) : [];
    const blocked = oppKeys.some(k => {
      const c = k ? _cardByKeyMap.get(k) : null;
      return c && c.boost && c.boost.opponentCannotMove;
    });
    if (blocked) return false;
    const forceCost = Math.abs(action.targetSpace - me.pos);
    const ch = CHARACTERS[me.characterKey];
    const cap = ch && ch.selfMoveCap ? ch.selfMoveCap(me) : null;
    if (cap && forceCost >= cap.threshold && forceCost > cap.instead) return false;
    return canPayExactForce(pool, forceCost);
  }
  if (action.type === 'changecards') {
    return Number.isInteger(action.n) && action.n >= 1 && canPayExactForce(pool, action.n);
  }
  if (action.type === 'burst') {
    return typeof action.cardKey === 'string' &&
      (me.boostsInPlay || []).some(entry => entry.card && entry.card.key === action.cardKey && entry.card.boost && entry.card.boost.grantsBurstAction);
  }
  if (action.type === 'discard_opp_boost') {
    const entries = [...(opp && opp.boostsInPlay ? opp.boostsInPlay : []), ...(me.boostsInPlay || [])];
    const match = entries.find(entry =>
      entry && entry.card && entry.ownerId !== me.id &&
      (entry.card.uid === action.boostUid || entry.card.key === action.cardKey) &&
      entry.card.boost && entry.card.boost.oppSpendForceToDiscard
    );
    if (!match) return false;
    return canPayExactForce(pool, match.card.boost.oppSpendForceToDiscard || 2);
  }
  return action.type === 'strike' || action.type === 'prepare';
}

// ---------------- P1 Secondary Boost, Set-Time Option, and Deck-Look Valuation Helpers ----------------

function shouldPaySetTimeOption({ player, oppPublic, card, isInitiator, boostMods = null, rng = null }) {
  const effRng = typeof rng === 'function' ? rng : _fallbackAiRng();
  if (!player || !card || card.alwaysMiss) return { pay: false, forceUids: null, choiceKey: null, netGain: -Infinity };
  const baseEff = simulateSetTimeOptionEffects(player.characterKey, player.exceeded, card, isInitiator);
  if (!baseEff) return { pay: false, forceUids: null, choiceKey: null, netGain: -Infinity };
  if (baseEff.cost.life && player.life <= baseEff.cost.life) {
    return { pay: false, forceUids: null, choiceKey: null, netGain: -Infinity };
  }
  const dist = oppPublic ? Math.abs(player.pos - oppPublic.pos) : 3;
  const myGauge = (player.gauge || []).length;
  const char = CHARACTERS[player.characterKey];
  const oppLife = oppPublic && oppPublic.life != null ? oppPublic.life : 30;
  const lethalEmergency = player.life <= 8 || oppLife <= 6;

  let chosenForceUids = null;
  let resourcePrice = 0;

  if (baseEff.cost.gauge) {
    if (myGauge < baseEff.cost.gauge) return { pay: false, forceUids: null, choiceKey: null, netGain: -Infinity };
    const exceedCost = (char && char.exceedCost) || 3;
    const exceedShortfall = (!player.exceeded && myGauge - baseEff.cost.gauge < exceedCost && !lethalEmergency)
      ? 1.5
      : 1.0;
    resourcePrice += baseEff.cost.gauge * GAUGE_POINT_VALUE * exceedShortfall;
  }

  if (baseEff.cost.force) {
    const picked = pickForceCardsMRVWithCost(
      player,
      baseEff.cost.force,
      card.uid != null ? [card.uid] : [],
      { dist, lethalEmergency }
    );
    if (!picked || !Array.isArray(picked.uids) || !picked.uids.length) {
      return { pay: false, forceUids: null, choiceKey: null, netGain: -Infinity };
    }
    chosenForceUids = picked.uids;
    resourcePrice += picked.totalCost * 0.45;
  }

  if (baseEff.cost.life) {
    resourcePrice += baseEff.cost.life * (player.life <= 6 ? 1.15 : 0.65);
  }

  const mb = boostMods || boostModsFromKeys((player.boostsInPlay || []).map(b => b.card ? b.card.key : b));
  const ob = boostModsFromKeys((oppPublic && oppPublic.boostKeys) || []);
  const answers = oppPublic ? buildOpponentAnswerSet(oppPublic, effRng, 20, 8) : [];
  const oppCards = answers.length
    ? answers
    : [{ card: { key: 'sweep', name: 'Sweep', type: 'normal', range: [1, 3], pow: 5, spd: 2, arm: 0, grd: 4 }, prior: 1 }];

  const oppPos = oppPublic ? oppPublic.pos : (player.pos + dist);
  const eddiePositions = {
    mine: player.eddiePos != null ? player.eddiePos : null,
    theirs: oppPublic && oppPublic.eddiePos != null ? oppPublic.eddiePos : null,
  };
  const oppGauge = (oppPublic && oppPublic.gaugeKeys ? oppPublic.gaugeKeys.length : 0);

  let baseEv = 0;
  for (const ans of oppCards) {
    const w = ans.prior != null ? ans.prior : (1 / oppCards.length);
    const baseD = evalMatchupDetail({
      myCard: card, myPos: player.pos, myBoostMods: mb,
      oppCard: ans.card, oppPos, oppBoostMods: ob,
      iInitiated: !!isInitiator, myExceeded: !!player.exceeded, oppExceeded: !!(oppPublic && oppPublic.exceeded),
      myCharacterKey: player.characterKey, oppCharacterKey: oppPublic ? oppPublic.characterKey : null,
      myGaugeCount: myGauge, oppGaugeCount: oppGauge,
      eddiePositions, myLife: player.life, oppLife,
      _skipSetTimeOption: true,
    });
    baseEv += w * baseD.value;
  }

  const choiceKeys = (Array.isArray(baseEff.choices) && baseEff.choices.length > 0)
    ? baseEff.choices.map(ch => ch.key)
    : [null];
  let bestPaidNet = -Infinity;
  let bestChoiceKey = null;

  for (const cKey of choiceKeys) {
    const eff = cKey != null
      ? simulateSetTimeOptionEffects(player.characterKey, player.exceeded, card, isInitiator, cKey)
      : baseEff;
    if (!eff) continue;
    const modCard = Object.assign({}, card, {
      pow: (card.pow || 0) + eff.pow,
      spd: (card.spd || 0) + eff.spd,
      arm: (card.arm || 0) + eff.arm,
      grd: (card.grd || 0) + eff.grd,
      range: card.range
        ? [Math.max(1, card.range[0] + (eff.rangeMinBonus || 0)), card.range[1] + eff.rangeBonus]
        : card.range,
      hooks: eff.stunImmune ? Object.assign({}, card.hooks || {}, { stunImmune: true }) : card.hooks,
    });
    let modOppPos = oppPos;
    if (eff.pullBefore > 0 && dist > 1) {
      const pullSteps = Math.min(eff.pullBefore, dist - 1);
      modOppPos = oppPos > player.pos ? oppPos - pullSteps : oppPos + pullSteps;
    }
    let paidEv = 0;
    for (const ans of oppCards) {
      const w = ans.prior != null ? ans.prior : (1 / oppCards.length);
      const paidD = evalMatchupDetail({
        myCard: modCard, myPos: player.pos, myBoostMods: mb,
        oppCard: ans.card, oppPos: modOppPos, oppBoostMods: ob,
        iInitiated: !!isInitiator, myExceeded: !!player.exceeded, oppExceeded: !!(oppPublic && oppPublic.exceeded),
        myCharacterKey: player.characterKey, oppCharacterKey: oppPublic ? oppPublic.characterKey : null,
        myGaugeCount: Math.max(0, myGauge - (eff.cost.gauge || 0)), oppGaugeCount: oppGauge,
        eddiePositions,
        myLife: eff.cost.life ? Math.max(1, player.life - eff.cost.life) : player.life,
        oppLife,
        _skipSetTimeOption: true,
      });
      paidEv += w * paidD.value;
    }
    const drawBonus = (eff.drawAfter || 0) * 0.55;
    const paidNet = (paidEv + drawBonus - resourcePrice) - baseEv;
    if (paidNet > bestPaidNet) {
      bestPaidNet = paidNet;
      bestChoiceKey = cKey;
    }
  }

  return {
    pay: bestPaidNet > 0.05,
    forceUids: chosenForceUids,
    choiceKey: bestChoiceKey,
    netGain: bestPaidNet,
  };
}

function chooseBoostPushPullDirection({ player, oppPublic, card, boostMods = null }) {
  const myPos = player.pos;
  const oppPos = oppPublic ? oppPublic.pos : 4;
  const dist = Math.abs(myPos - oppPos);
  const mb = boostMods || boostModsFromKeys((player.boostsInPlay || []).map(b => b.card ? b.card.key : b));
  const remainingHand = (player.hand || []).filter(c => !card || c.uid !== card.uid);
  const amt = (card && card.boost && ((card.boost.moveSpec && card.boost.moveSpec.max) || (card.boost.choice && card.boost.choice.amount))) || 2;
  const gaugeOnPass = !!(card && card.boost && (
    card.boost.addToGaugeIfPassed ||
    /pulled\s+past\s+you[^.]*gauge/i.test(card.boostText || '')
  ));
  const allowPass = !!(card && card.boost && (gaugeOnPass || (card.boost.choice && card.boost.choice.allowPass)));

  // Simulate opponent's post-push and post-pull board position.
  const dirTowardMe = oppPos > myPos ? -1 : 1;
  const dirAwayFromMe = -dirTowardMe;
  const simOppPos = (stepDir) => {
    let p = oppPos;
    let passed = false;
    for (let s = 0; s < amt; s++) {
      let next = p + stepDir;
      if (next === myPos) {
        if (!allowPass) break;
        next += stepDir;
        passed = true;
      }
      if (next < 0 || next >= BOARD_SIZE) break;
      p = next;
    }
    return { pos: p, dist: Math.abs(myPos - p), passed };
  };

  const pullSim = simOppPos(dirTowardMe);
  const pushSim = simOppPos(dirAwayFromMe);
  const { target: idealDist } = bestMoveTarget(remainingHand, dist, mb, player.characterKey, myPos, oppPos);

  const scoreOutcome = (sim, isPull) => {
    const reachable = remainingHand.filter(c => isEffectivelyInRange(c, sim.dist, mb, player.characterKey, !!player.exceeded)).length;
    let score = reachable * 1.2 - Math.abs(sim.dist - idealDist) * 0.45;
    if (sim.pos === 0 || sim.pos === BOARD_SIZE - 1) {
      score += sim.dist <= 2 ? 0.55 : (sim.dist === 3 ? 0.30 : 0.12);
    }
    if (isPull && sim.passed && gaugeOnPass) {
      score += 1.6;
    }
    return score;
  };

  return scoreOutcome(pullSim, true) >= scoreOutcome(pushSim, false) ? 'pull' : 'push';
}

function chooseBoostMoveDirection({ player, oppPublic, card, boostMods = null }) {
  const myPos = player.pos;
  const oppPos = oppPublic ? oppPublic.pos : 4;
  const dist = Math.abs(myPos - oppPos);
  const mb = boostMods || boostModsFromKeys((player.boostsInPlay || []).map(b => b.card ? b.card.key : b));
  const remainingHand = (player.hand || []).filter(c => !card || c.uid !== card.uid);
  const amt = (card && card.boost && ((card.boost.moveSpec && card.boost.moveSpec.max) || (card.boost.choice && card.boost.choice.amount))) || 1;
  const { target: idealDist } = bestMoveTarget(remainingHand, dist, mb, player.characterKey, myPos, oppPos, !!player.exceeded, oppPublic && oppPublic.characterKey);
  const simEnd = (dir) => {
    if (typeof Engine !== 'undefined' && Engine.simulateMovementPath) {
      const endPos = Engine.simulateMovementPath(myPos, oppPos, amt, dir).endSpace;
      return { pos: endPos, dist: Math.abs(endPos - oppPos) };
    }
    const d = dir === 'advance' ? distanceAfterFreeMove(dist, amt, 'advance') : Math.min(BOARD_SIZE - 1, dist + amt);
    const dirSign = myPos <= oppPos ? 1 : -1;
    const rawPos = dir === 'advance' ? myPos + dirSign * amt : myPos - dirSign * amt;
    return { pos: Math.max(0, Math.min(BOARD_SIZE - 1, rawPos)), dist: d };
  };
  const adv = simEnd('advance');
  const ret = simEnd('retreat');
  const scorePos = (sim) => {
    const reach = remainingHand.filter(c => isEffectivelyInRange(c, sim.dist, mb, player.characterKey, !!player.exceeded)).length;
    let s = reach * 1.2 - Math.abs(sim.dist - idealDist) * 0.55;
    if (sim.pos === 0 || sim.pos === BOARD_SIZE - 1) s -= sim.dist <= 2 ? 0.50 : 0.18;
    return s;
  };
  return scorePos(adv) >= scorePos(ret) ? 'advance' : 'retreat';
}

function chooseOptionalBoostForceSpend({ player, oppPublic, card, baseForceUids = [] }) {
  if (!player || !card || !card.boost || !card.boost.optionalForceSpend) return [];
  const opt = card.boost.optionalForceSpend;
  const maxAllowed = opt.max || 0;
  if (maxAllowed <= 0) return [];
  const myPos = player.pos;
  const oppPos = oppPublic ? oppPublic.pos : 4;
  const dist = Math.abs(myPos - oppPos);
  const excluded = [card.uid, ...(baseForceUids || [])];
  const excludedSet = new Set(excluded);
  const maxHandSize = (CHARACTERS[player.characterKey] && CHARACTERS[player.characterKey].maxHandSize) || 7;
  const bText = card.boostText || '';

  const drawMatch =
    bText.match(/draw\s+(\d+)\s*(?:cards?)?\s*(?:for\s+each|per\s+force)/i) ||
    bText.match(/for\s+each(?:\s+force)?[^.]*draw\s+(\d+)/i);
  const drawPerForce = opt.drawPerForce != null ? opt.drawPerForce : (drawMatch ? parseInt(drawMatch[1], 10) : 0);

  const closeMatch =
    bText.match(/for\s+each(?:\s+force)?[^.]*close\s+(\d+)/i) ||
    bText.match(/close\s+(\d+)[^.]*for\s+each/i);
  const closePerForce = opt.closePerForce != null ? opt.closePerForce : (closeMatch ? parseInt(closeMatch[1], 10) : 0);

  const returnSpecials = /return[^.]*specials?[^.]*discard/i.test(bText);

  // If the boost already unconditionally triggers a Strike and has no per-Force scaling
  // effect or recursion payoff, spending bonus Force gives zero marginal benefit.
  if (card.boost.triggersStrike && !drawPerForce && !closePerForce && !returnSpecials && !opt.powPerForce && !/for\s+each/i.test(bText)) {
    return [];
  }

  const remainingHand = (player.hand || []).filter(c => !excludedSet.has(c.uid));
  const currentHandAfterBase = remainingHand.length;
  const mb = boostModsFromKeys((player.boostsInPlay || []).map(b => b.card ? b.card.key : b));
  const { target: idealDist } = closePerForce > 0
    ? bestMoveTarget(remainingHand, dist, mb, player.characterKey, myPos, oppPos)
    : { target: dist };
  const baseReach = closePerForce > 0
    ? remainingHand.filter(c => isEffectivelyInRange(c, dist, mb)).length
    : 0;
  const discardSpecials = returnSpecials
    ? (player.discard || []).filter(c => c && c.type === 'special').length
    : 0;

  let bestUids = [];
  let bestNet = 0;
  const minRequired = opt.min != null ? opt.min : 1;
  const lifePerForce = Number(opt.healPerForce) || 0;
  const gaugeFromDiscardPerForce = Number(opt.discardToGaugePerForce) || 0;
  const startSpend = Math.max(1, minRequired);
  for (let spend = startSpend; spend <= maxAllowed; spend++) {
    if (drawPerForce > 0 && currentHandAfterBase >= maxHandSize) break;
    if (returnSpecials && spend < maxAllowed) continue;
    if (returnSpecials && discardSpecials === 0) break;

    const picked = pickForceCardsMRVWithCost(
      player,
      spend,
      excluded,
      { dist, lethalEmergency: player.life <= 8 }
    );
    if (!picked || !Array.isArray(picked.uids) || picked.uids.length === 0) break;

    const handSpentCount = picked.uids.filter(u => (player.hand || []).some(c => c.uid === u)).length;
    const gaugeSpentCount = picked.uids.length - handSpentCount;
    let marginalBenefit = 0;

    if (drawPerForce > 0) {
      const postDrawHandSize = currentHandAfterBase - handSpentCount + spend * drawPerForce;
      if (postDrawHandSize > maxHandSize) continue;
      const perUnit = drawPerForce * 1.15 + (/push/i.test(bText) ? 0.35 : 0);
      marginalBenefit = spend * perUnit;
    } else if (closePerForce > 0) {
      const newDist = Math.max(1, dist - spend * closePerForce);
      if (newDist === dist) break;
      const newReach = remainingHand.filter(c => isEffectivelyInRange(c, newDist, mb)).length;
      const distGain = Math.abs(dist - idealDist) - Math.abs(newDist - idealDist);
      marginalBenefit = (newReach - baseReach) * 1.15 + distGain * 0.65;
    } else if (returnSpecials) {
      const recovered = Math.min(2, discardSpecials);
      const postHandSize = currentHandAfterBase - handSpentCount + recovered;
      if (postHandSize > maxHandSize) continue;
      marginalBenefit = recovered * 1.6;
    } else if (lifePerForce > 0 || gaugeFromDiscardPerForce > 0) {
      const availDiscard = (player.discard || []).length + picked.uids.length;
      const retrievedGauge = Math.min(spend * gaugeFromDiscardPerForce, availDiscard);
      const netGaugeGain = Math.max(0, retrievedGauge - gaugeSpentCount);
      const healAmount = Math.min(spend * lifePerForce, Math.max(0, (player.maxLife || 30) - player.life));
      const lifeWeight = player.life <= 12 ? 1.25 : player.life <= 24 ? 0.85 : 0.45;
      const exceedCost = (CHARACTERS[player.characterKey] && CHARACTERS[player.characterKey].exceedCost) || 3;
      const needExceed = !player.exceeded && (player.gauge || []).length < exceedCost;
      const gaugeWeight = needExceed ? 0.95 : 0.6;
      marginalBenefit = healAmount * lifeWeight + retrievedGauge * (netGaugeGain > 0 ? gaugeWeight : 0.15);
    } else if (opt.triggersStrike) {
      const spec = getBoostMoveSpec(card);
      const afterDist = (spec && spec.kind === 'close')
        ? Math.max(1, dist - (spec.max || 0))
        : (spec && spec.kind === 'retreat')
          ? Math.min(BOARD_SIZE - 1, dist + (spec.max || 0))
          : dist;
      const spentSet = new Set(picked.uids);
      const afterHand = remainingHand.filter(c => !spentSet.has(c.uid));
      if (spend >= 2 && (player.gauge || []).length + remainingHand.length < 4 && player.life > 8) continue;
      const inRange = afterHand.filter(c => !c.alwaysMiss && isEffectivelyInRange(c, afterDist, mb, player.characterKey, !!player.exceeded));
      const sm = (card.boost && card.boost.statMods) || {};
      const statPayoff = (sm.pow || 0) * 0.55 + (sm.spd || 0) * 0.55;
      marginalBenefit = inRange.length > 0 ? (1.85 + (spend - 1) * 0.95 + statPayoff) : 0;
    } else {
      marginalBenefit = spend * 1.25;
    }

    const net = marginalBenefit - picked.totalCost;
    if (net > bestNet) {
      bestNet = net;
      bestUids = picked.uids;
    }
  }
  return bestUids;
}

function chooseDeckLookAction({ player, oppPublic, peeked, boostMods = null, rng = null }) {
  const effRng = typeof rng === 'function' ? rng : _fallbackAiRng();
  if (!peeked || !peeked.length) return { chosenUid: null, mode: null };
  const dist = oppPublic ? Math.abs(player.pos - oppPublic.pos) : 3;
  const mb = boostMods || boostModsFromKeys((player.boostsInPlay || []).map(b => b.card ? b.card.key : b));
  const ob = boostModsFromKeys((oppPublic && oppPublic.boostKeys) || []);
  const myGauge = (player.gauge || []).length;
  const oppGauge = (oppPublic && oppPublic.gaugeKeys ? oppPublic.gaugeKeys.length : 0);
  const answers = oppPublic ? buildOpponentAnswerSet(oppPublic, effRng, 18, 8) : [];
  const oppCards = answers.length
    ? answers
    : [{ card: { key: 'sweep', name: 'Sweep', type: 'normal', range: [1, 3], pow: 5, spd: 2, arm: 0, grd: 4 }, prior: 1 }];

  let bestUid = null;
  let bestMode = null;
  let bestScore = -0.35; // threshold below which discarding all is preferable to forced bad strike

  for (const c of peeked) {
    if (!c) continue;
    // Candidate 1: Strike with c
    const charDef = CHARACTERS[player.characterKey];
    const gaugeFree = !!(charDef && charDef.gaugeCostsFree && charDef.gaugeCostsFree(player));
    const gCost = c.type === 'ultra' && !gaugeFree ? (c.gaugeCost || 0) : 0;
    if (isCardValidForStrike(player.characterKey, player.exceeded, c) && gCost <= myGauge && !c.alwaysMiss) {
      let ev = 0;
      for (const ans of oppCards) {
        const w = ans.prior != null ? ans.prior : (1 / oppCards.length);
        const d = evalMatchupDetail({
          myCard: c, myPos: player.pos, myBoostMods: mb,
          oppCard: ans.card, oppPos: oppPublic ? oppPublic.pos : (player.pos + dist), oppBoostMods: ob,
          iInitiated: true, myExceeded: !!player.exceeded, oppExceeded: !!(oppPublic && oppPublic.exceeded),
          myCharacterKey: player.characterKey, oppCharacterKey: oppPublic ? oppPublic.characterKey : null,
          myGaugeCount: myGauge, oppGaugeCount: oppGauge,
          myLife: player.life, oppLife: oppPublic ? oppPublic.life : 30,
        });
        ev += w * d.value;
      }
      if (ev > bestScore) {
        bestScore = ev;
        bestUid = c.uid;
        bestMode = 'strike';
      }
    }
    // Candidate 2: Boost with c (resolveDeckLookChoice supports 0-Force choice-free boosts)
    if (c.boost && (c.boost.force || 0) === 0 && !c.boost.choice) {
      const bScore = scoreBoostCardContextual(c, {
        hand: player.hand || [],
        dist,
        oppBoostsInPlay: (oppPublic && oppPublic.boostKeys) || [],
        oppPublic,
        boostMods: mb,
      });
      if (bScore > bestScore && bScore > 0.1) {
        bestScore = bScore;
        bestUid = c.uid;
        bestMode = 'boost';
      }
    }
  }

  return { chosenUid: bestUid, mode: bestMode, score: bestScore };
}

// Generic post-boost Retreat 1 evaluator (e.g. Chun-Li's Innate "After you resolve a Boost,
// you may Retreat 1; if you would Strike, retreat first"). Avoids retreating out of range
// of a follow-up Strike or into dead space unless spacing actually improves hand coverage.
function shouldRetreatAfterBoost({ player, oppPublic, willStrike = false, myBoostMods = null }) {
  if (!player || !oppPublic || player.pos == null || oppPublic.pos == null) return false;
  const sim = (typeof Engine !== 'undefined' && Engine.simulateMovementPath)
    ? Engine.simulateMovementPath(player.pos, oppPublic.pos, 1, 'retreat')
    : null;
  const dist = Math.abs(player.pos - oppPublic.pos);
  const postPos = sim ? sim.endSpace : (player.pos < oppPublic.pos ? Math.max(0, player.pos - 1) : Math.min(BOARD_SIZE - 1, player.pos + 1));
  const postDist = Math.abs(postPos - oppPublic.pos);
  if (postDist === dist) return false;

  const mb = myBoostMods || boostModsFromKeys((player.boostsInPlay || []).map(b => b && b.card ? b.card.key : b));
  const hand = player.hand || [];
  const ctx = {
    hand,
    boostMods: mb,
    characterKey: player.characterKey,
    myExceeded: !!player.exceeded,
    oppPublic,
  };
  if (willStrike) {
    const reachAtCur = hand.filter(c => c && !c.alwaysMiss && isEffectivelyInRange(c, dist, mb, player.characterKey, !!player.exceeded));
    const reachAtPost = hand.filter(c => c && !c.alwaysMiss && isEffectivelyInRange(c, postDist, mb, player.characterKey, !!player.exceeded));
    if (reachAtPost.length === 0 && reachAtCur.length > 0) return false;
    const maxPowCur = reachAtCur.reduce((m, c) => Math.max(m, (c.pow || 0) + (c.type === 'ultra' ? 1.5 : 0)), 0);
    const maxPowPost = reachAtPost.reduce((m, c) => Math.max(m, (c.pow || 0) + (c.type === 'ultra' ? 1.5 : 0)), 0);
    if (maxPowPost + 0.5 < maxPowCur) return false;
    return graspPositionScore(ctx, postDist) >= graspPositionScore(ctx, dist) - 0.15;
  }
  const stayScore = graspPositionScore(ctx, dist);
  const retScore = graspPositionScore(ctx, postDist);
  return retScore >= stayScore - (dist === 1 ? 0.1 : 0.02);
}

// Generic filtered deck-look draw chooser (e.g. Bang's Innate: "Look at top 2, draw 1, discard the other").
// Credits EX pair completion, Ultra gauge affordability, Overdrive archetype synergy, and boost value.
function chooseDeckLookDraw({ player, oppPublic, peeked, boostMods = null }) {
  if (!peeked || peeked.length === 0) return null;
  if (peeked.length === 1) return peeked[0];
  const dist = oppPublic && oppPublic.pos != null ? Math.abs(player.pos - oppPublic.pos) : 2;
  const mb = boostMods || boostModsFromKeys((player.boostsInPlay || []).map(b => b && b.card ? b.card.key : b));
  const hand = player.hand || [];
  const myGauge = (player.gauge || []).length;
  const charDef = CHARACTERS[player.characterKey];
  const odPref = charDef && charDef.overdrivePreference;
  const odKeys = new Set((player.overdrive || []).map(c => c.key));

  const scorePeekCard = (c) => {
    if (!c) return -999;
    let s = 0;
    const reaches = isEffectivelyInRange(c, dist, mb, player.characterKey, !!player.exceeded);
    if (reaches) s += 2.4;
    else {
      const rDists = reachableDistsForCard(c, dist, mb);
      if (rDists.some(d => isEffectivelyInRange(c, d, mb, player.characterKey, !!player.exceeded))) s += 1.4;
    }
    s += (c.pow || 0) * 0.65 + (c.spd || 0) * 0.30;
    // EX pair completion bonus: drawing a second copy lets us play an EX Strike (+1 all stats).
    if (c.type !== 'ultra' && hand.some(h => h && h.key === c.key)) {
      s += 2.3;
    }
    if (c.type === 'ultra') {
      const gCost = effectiveUltraGaugeCost(c, player.characterKey, !!player.exceeded, player.overdrive);
      if (gCost <= myGauge) s += 1.5;
      else s -= 0.7; // harder to deploy immediately if we lack Gauge
    }
    // Overdrive-archetype synergy (Bang wants unique Specials; Platinum wants Continuous Boosts)
    if (odPref === 'discard_match' && c.type === 'special' && !odKeys.has(c.key)) {
      s += 0.8;
    } else if (odPref === 'continuous_boost' && c.boost && c.boost.continuous) {
      s += 0.7;
    }
    if (c.boost) {
      const bW = (c.boost.force || 0) === 0 ? 0.55 : 0.25;
      s += Math.max(0, scoreBoostCardContextual(c, {
        hand, dist,
        oppBoostsInPlay: (oppPublic && oppPublic.boostKeys) || [],
        oppPublic, boostMods: mb,
        myCharacterKey: player.characterKey, myExceeded: !!player.exceeded,
      })) * bW;
    }
    return s;
  };

  let best = peeked[0], bestScore = -Infinity;
  for (const c of peeked) {
    const s = scorePeekCard(c);
    if (s > bestScore) { bestScore = s; best = c; }
  }
  return best;
}

function chooseAction({ me, mePublicFull, oppPublic, canExceed, rng, randomness = 0, myBoostMods, usePlanner = PLAN_CONFIG.enabled, turnNumber = 0 }) {
  // Native/WASM planning is opt-in until it clears the differential promotion gate.
  // It receives a detached, canonical snapshot only; a bad or unavailable backend
  // returns null and this established JS policy remains the safe fallback.
  if (typeof NativeCpuAI !== 'undefined' && NativeCpuAI.isModernActive()) {
    const snap = NativeCpuAI.decisionSnapshot(mePublicFull, oppPublic, canExceed, {
      turnNumber,
      seed: Math.floor(rng() * 0x7fffffff),
      activePlayer: 'actor',
    });
    const nativeAction = NativeCpuAI.chooseNeutralAction(snap);
    if (nativeAction && isNativeActionLegal(nativeAction, mePublicFull, oppPublic, canExceed)) {
      const resolved = NativeCpuAI.resolveNativeActionToEngineAction(nativeAction, mePublicFull);
      if (resolved) return resolved;
    }
  }
  if (randomness >= 1.0 && rng() < randomness) return pickRandomLegalAction({ mePublicFull, canExceed, rng });

  const dist = Math.abs(mePublicFull.pos - oppPublic.pos);
  const life = mePublicFull.life;
  const maxLife = mePublicFull.maxLife || 30;
  const oppLife = oppPublic.life;
  const oppMaxLife = oppPublic.maxLife || 30;
  const handCount = mePublicFull.hand.length;

  if (certainLethal({ mePublicFull, oppPublic, dist, myBoostMods, rng })) return { type: 'strike' };

  const burstBoost = mePublicFull.boostsInPlay.find(b => b.card.boost && b.card.boost.grantsBurstAction);
  if (burstBoost) return { type: 'burst', boostUid: burstBoost.card.uid };

  if (!mePublicFull.reshuffleUsed && (
    (mePublicFull.deck.length === 0 && mePublicFull.discard.length >= 1) ||
    (mePublicFull.astralState === 'out_of_play' && mePublicFull.deck.length <= 6 && mePublicFull.discard.length >= 8 && life >= 12)
  )) {
    return { type: 'reshuffle' };
  }

  if (handCount === 0) return { type: 'strike' }; // forced wild swing

  const inRangeCount = mePublicFull.hand.filter(c => isEffectivelyInRange(c, dist, myBoostMods, mePublicFull.characterKey, mePublicFull.exceeded)).length;
  const actionScore = scoreCharacterAction(mePublicFull.characterKey, {
    mePublicFull, oppPublic, dist, life, maxLife, oppLife, oppMaxLife, handCount, inRangeCount, boostMods: myBoostMods,
  });

  if (usePlanner) {
    const useQuantal = randomness > 0 && randomness < 1.0;
    const planned = planThreeTurns({
      mePublicFull, oppPublic, canExceed, rng, myBoostMods,
      boosts: buildBoostCandidates(mePublicFull, dist, oppPublic, myBoostMods, mePublicFull.hand),
      actionScore: actionScore > -Infinity ? actionScore : 0,
      includeRanked: useQuantal,
    });
    if (planned) {
      let act = planned.action;
      if (useQuantal && Array.isArray(planned.ranked) && planned.ranked.length > 1) {
        const picked = sampleQuantalSoftmax(planned.ranked, item => item.score, randomness, rng);
        if (picked && picked.action) act = picked.action;
      }
      const charDef = CHARACTERS[mePublicFull.characterKey];
      if (act.type === 'action' && charDef && charDef.action && charDef.action.needsDirection && !act.direction) {
        const { target: bestMove } = bestMoveTarget(mePublicFull.hand, dist, myBoostMods, mePublicFull.characterKey, mePublicFull.pos, oppPublic.pos, mePublicFull.exceeded, oppPublic.characterKey);
        act.direction = dist > bestMove ? 'advance' : (dist < bestMove ? 'retreat' : (rng() < 0.5 ? 'advance' : 'retreat'));
      }
      if (act.type === 'boost' && !mePublicFull.hand.some(c => c.uid === act.uid)) {
        return { type: 'prepare' };
      }
      if (act.type === 'action' && actionScore === -Infinity) return { type: 'prepare' };
      return act;
    }
  }
  if (randomness > 0 && rng() < randomness) return pickRandomLegalAction({ mePublicFull, canExceed, rng });

  // Minimal safe fallback when planner is disabled or no opponent samples are available
  if (inRangeCount === 0) {
    const oppRooted = (oppPublic.boostKeys || []).some(k => {
      const c = _cardByKeyMap.get(k);
      return c && c.boost && c.boost.opponentCannotMove;
    });
    if (!oppRooted) {
      const { target, count } = bestMoveTarget(mePublicFull.hand, dist, myBoostMods, mePublicFull.characterKey, mePublicFull.pos, oppPublic.pos, mePublicFull.exceeded, oppPublic.characterKey);
      if (count > 0 && target !== dist) return { type: 'move', target };
    }
    const charDef = CHARACTERS[mePublicFull.characterKey];
    const suppressDraw = !!(charDef && charDef.lowHandThreshold > 0 && handCount >= charDef.lowHandThreshold);
    if (!suppressDraw && preferChangeCardsOverPrepare(mePublicFull.hand, dist, myBoostMods, mePublicFull.characterKey, mePublicFull.exceeded)) {
      return { type: 'changecards', n: Math.min(2, handCount) };
    }
    return { type: 'prepare' };
  }
  return { type: 'strike' };
}

// ---------------- In-Game Strategic Coach (Part 2 — strictly fair, PublicInfo only) ----------------
// Computes live situational readouts (Danger Level, Exact Hypergeometric EX Threat,
// Liberated Zones, Matchup Archetype Lens, Sequencing Chains, and Marco/Theory Cues).
function computeBoardTacticalRead({ mePublicFull, oppPublic, dist = null, myBoostMods = null, oppBoostMods = null, canExceed = false }) {
  if (!mePublicFull || !oppPublic) return null;
  const d = dist != null ? dist : Math.abs(mePublicFull.pos - oppPublic.pos);
  const mb = myBoostMods || boostModsFromKeys((mePublicFull.boostsInPlay || []).map(b => b && b.card ? b.card.key : b));
  const ob = oppBoostMods || boostModsFromKeys(oppPublic.boostKeys || []);
  const hand = mePublicFull.hand || [];
  const myGaugeCount = (mePublicFull.gauge || []).length;
  const oppGaugeCount = (oppPublic.gaugeKeys || []).length;
  const oppHandCount = oppPublic.handCount || 0;
  const myExceeded = !!mePublicFull.exceeded;
  const oppExceeded = !!oppPublic.exceeded;

  const myProfile = characterStrategicProfile(mePublicFull.characterKey);
  const oppProfile = characterStrategicProfile(oppPublic.characterKey);
  const oppExProb = exactUnseenExProbability(oppPublic, d, ob);

  // Count unseen opponent cards & total printed copies strictly from public zones.
  const oppFullKeys = deckKeysForCharacter(oppPublic.characterKey);
  const oppMaxCounts = new Map();
  for (const k of oppFullKeys) oppMaxCounts.set(k, (oppMaxCounts.get(k) || 0) + 1);
  const oppPool = unseenPoolForOpponent(oppPublic);
  const oppUnseenCounts = new Map();
  for (const k of oppPool) oppUnseenCounts.set(k, (oppUnseenCounts.get(k) || 0) + 1);

  const oppThreats = [];
  for (const [key, rem] of oppUnseenCounts) {
    if (rem <= 0) continue;
    const card = cardByKey(oppPublic.characterKey, key);
    if (!card || card.alwaysMiss) continue;
    if ((card.gaugeCost || 0) > oppGaugeCount) continue;
    if (!isEffectivelyInRange(card, d, ob, oppPublic.characterKey, oppExceeded)) continue;
    const threatScore = (card.pow || 0) * 1.15 + (card.spd || 0) * 0.9 + (card.grd || 0) * 0.4 + (rem >= 2 ? 1.4 : 0);
    oppThreats.push({
      key,
      name: card.name,
      rem,
      max: oppMaxCounts.get(key) || rem,
      exPossible: rem >= 2 && oppHandCount >= 2,
      pow: card.pow || 0,
      spd: card.spd || 0,
      grd: card.grd || 0,
      gaugeCost: card.gaugeCost || 0,
      threatScore,
    });
  }
  oppThreats.sort((a, b) => b.threatScore - a.threatScore);

  const liberatedZones = [];
  for (const [key, max] of oppMaxCounts) {
    if ((oppUnseenCounts.get(key) || 0) > 0) continue;
    const card = cardByKey(oppPublic.characterKey, key);
    if (!card) continue;
    const baseKey = key.replace(/^gg_/, '');
    const notable = baseKey === 'focus' || baseKey === 'sweep' || baseKey === 'block' || baseKey === 'spike' || baseKey === 'dive' ||
      (card.type === 'special' && ((card.pow || 0) >= 6 || (card.spd || 0) >= 6 || (card.hooks && card.hooks.hitImmuneToFasterAttacks)));
    if (notable) {
      liberatedZones.push({ key, name: card.name, max });
    }
  }

  const myInRangeCards = hand.filter(c => c && !c.alwaysMiss && (c.gaugeCost || 0) <= myGaugeCount && isEffectivelyInRange(c, d, mb, mePublicFull.characterKey, myExceeded));

  // Threat Assessment: check if opponent's active Continuous Boost actually affects our in-range options.
  const hasOppBoost = (oppPublic.boostKeys || []).length > 0;
  let boostRelevant = false;
  let boostThreatNote = null;
  if (hasOppBoost) {
    if (oppThreats.length === 0) {
      boostRelevant = false;
      boostThreatNote = `Opponent has an active Boost, but few unseen attacks reach Range ${d} — pressure or pass safely.`;
    } else {
      const powMatters = (ob.pow || 0) > 0 && myInRangeCards.some(c => (c.grd || 0) >= 3);
      const armMatters = !!ob.ignoreArmor && myInRangeCards.some(c => (c.arm || 0) >= 1);
      const spdOrDefMatters = (ob.spd || 0) > 0 || (ob.arm || 0) > 0 || (ob.grd || 0) > 0 || !!ob.stunImmune || (ob.opponentPowMod || 0) < 0;
      boostRelevant = powMatters || armMatters || spdOrDefMatters;
      if (!boostRelevant && (ob.pow || 0) > 0) {
        boostThreatNote = `Opponent's +${ob.pow} POW Boost does not change stun breakpoints against your faster/0-Guard hand — focus on Speed or range.`;
      } else if (boostRelevant) {
        boostThreatNote = `Opponent's Boost alters Range ${d} breakpoints — weigh repositioning or defensive Wild Swing over 1-for-1 Tech.`;
      }
    }
  }

  // Danger Level assessment (Marco's Danger Levels + EX probability + Economy correction).
  let dangerScore = 0;
  const oppCharDef = CHARACTERS[oppPublic.characterKey] || {};
  const oppExceedCost = oppCharDef.exceedCost || 3;
  if (mePublicFull.life <= 8) dangerScore += 3.0;
  else if (mePublicFull.life <= 15) dangerScore += 1.0;
  if (oppGaugeCount >= 3 || (!oppExceeded && oppGaugeCount >= oppExceedCost)) dangerScore += 1.4;
  if (oppExProb >= 0.40) dangerScore += 2.0;
  else if (oppExProb >= 0.22) dangerScore += 1.0;
  if (oppThreats.length === 0) dangerScore -= 2.0;
  else if (oppThreats.length >= 4) dangerScore += 1.0;
  if (hasOppBoost && boostRelevant) dangerScore += 1.5;
  if (oppProfile.economyQualityFactor < 1.0 && oppExProb < 0.35 && oppHandCount >= 5) dangerScore -= 0.5;

  const dangerLevel = dangerScore >= 4.0 ? 'Critical' : (dangerScore >= 1.8 ? 'Elevated' : 'Low');
  let dangerReason = '';
  if (dangerLevel === 'Critical') {
    dangerReason = mePublicFull.life <= 8
      ? `Low life (${mePublicFull.life} HP) with ${Math.round(oppExProb * 100)}% EX threat at Range ${d}`
      : `High Range ${d} threat (${Math.round(oppExProb * 100)}% EX · ${oppGaugeCount}G)`;
  } else if (dangerLevel === 'Elevated') {
    dangerReason = hasOppBoost && boostRelevant
      ? `Active opponent Boost and ${Math.round(oppExProb * 100)}% EX risk at Range ${d}`
      : `${oppThreats.length} unseen threat${oppThreats.length === 1 ? '' : 's'} in range (${Math.round(oppExProb * 100)}% EX)`;
  } else {
    dangerReason = oppThreats.length === 0
      ? `Few unseen opponent answers reach Range ${d}`
      : `Low EX odds (${Math.round(oppExProb * 100)}%) and manageable Range ${d} damage`;
  }

  // Matchup archetype lens (strictly data-driven from characterStrategicProfile).
  let matchupLabel = 'Balanced Neutral';
  let matchupAdvice = `Track Speed curve at Range ${d} and make every action push your win condition.`;
  if (oppProfile.isZonerOrTeleporter) {
    matchupLabel = 'vs Zoner / Teleporter';
    matchupAdvice = d >= 4
      ? `Preserve Force and hand cards — slow-walk 1 space toward Range 3 instead of rushing Range 1.`
      : `Keep threats live around Range 1–3; avoid giving them free escape space.`;
  } else if (oppProfile.isArmoredBrawler) {
    matchupLabel = 'vs Armored Brawler';
    matchupAdvice = `Armor and high Guard punish fast light pokes; prioritize Ignore Armor boosts, heavy POW, or clean spacing.`;
  } else if (oppProfile.hasCounterThreat) {
    matchupLabel = 'vs Counter / Guard Kit';
    matchupAdvice = `Track their Discard before overcommitting speed; force blocks or bait out defensive answers.`;
  } else if (oppProfile.isFragileSpeedster) {
    matchupLabel = 'vs Fast / Fragile Kit';
    matchupAdvice = `Guard breakpoints (4–5 GRD) and Speed ties punish low-Guard rushes heavily.`;
  } else if (oppProfile.economyQualityFactor < 1.0) {
    matchupLabel = 'vs Economy Kit';
    matchupAdvice = `Don't fear raw hand count early — respect their EX probability once the deck thins past half.`;
  }

  // Hand sequencing chains: Attack 1 (at dist) -> post-strike dist -> newly unlocked Attack 2 (-> Attack 3).
  const sequencingChains = [];
  const seenChainSig = new Set();
  for (let i = 0; i < hand.length; i++) {
    const c1 = hand[i];
    if (!c1 || c1.alwaysMiss || (c1.gaugeCost || 0) > myGaugeCount) continue;
    if (!isEffectivelyInRange(c1, d, mb, mePublicFull.characterKey, myExceeded)) continue;
    const d1 = estimateStrikeEndDist(c1, d, mb);
    if (d1 === d) continue;
    for (let j = 0; j < hand.length; j++) {
      if (i === j) continue;
      const c2 = hand[j];
      if (!c2 || c2.alwaysMiss || (c2.gaugeCost || 0) > myGaugeCount) continue;
      if (isEffectivelyInRange(c2, d, mb, mePublicFull.characterKey, myExceeded)) continue; // specifically highlight newly unlocked follow-ups
      if (!isEffectivelyInRange(c2, d1, mb, mePublicFull.characterKey, myExceeded)) continue;
      let chainStr = `${c1.name} (R${d}\u2192R${d1}) \u2192 ${c2.name}`;
      const d2 = estimateStrikeEndDist(c2, d1, mb);
      if (d2 !== d1) {
        const c3 = hand.find((c, k) => k !== i && k !== j && c && !c.alwaysMiss && (c.gaugeCost || 0) <= myGaugeCount && !isEffectivelyInRange(c, d1, mb, mePublicFull.characterKey, myExceeded) && isEffectivelyInRange(c, d2, mb, mePublicFull.characterKey, myExceeded));
        if (c3) chainStr += ` (R${d1}\u2192R${d2}) \u2192 ${c3.name}`;
      }
      if (!seenChainSig.has(chainStr)) {
        seenChainSig.add(chainStr);
        sequencingChains.push(chainStr);
      }
      if (sequencingChains.length >= 2) break;
    }
    if (sequencingChains.length >= 2) break;
  }
  if (myGaugeCount >= 1) {
    const cancelBoost = hand.find(c => c && c.boost && c.boost.cancelable && (c.boost.force || 0) === 0);
    if (cancelBoost && myInRangeCards.some(c => c.uid !== cancelBoost.uid)) {
      const follow = myInRangeCards.find(c => c.uid !== cancelBoost.uid);
      sequencingChains.push(`${cancelBoost.name} Boost \u2192 Cancel (1G) \u2192 ${follow.name}`);
    }
  }

  // Situational Marco / Theory coaching cues (max 3 concise high-signal items).
  const cues = [];
  if (boostThreatNote) cues.push(boostThreatNote);
  if (hand.length <= 3 && oppHandCount >= 5) {
    cues.push(`Prepare-Chicken: holding ${hand.length} card${hand.length === 1 ? '' : 's'} into opponent's ${oppHandCount} — Prepare forces them toward the 7-card cap first.`);
  }
  if (oppProfile.isZonerOrTeleporter && d >= 4) {
    cues.push(`Zoner Spacing: trade time over Force at Range ${d}; step toward Range 3 while sculpting your hand.`);
  }
  if ((mePublicFull.boostsInPlay || []).length >= 1) {
    cues.push(`Avoid Win-More: you already have a Continuous Boost active — cash it in with a Strike rather than stacking more.`);
  } else if (hasOppBoost && oppProfile.boostQuality > myProfile.boostQuality * 1.25) {
    cues.push(`Boost Disparity: opponent's kit favors prolonged boost wars — answer with range, pressure, or cleanup instead of matching.`);
  }
  if (oppProfile.economyQualityFactor < 1.0 && oppHandCount >= 6 && oppExProb < 0.25) {
    cues.push(`Myth of Card Advantage: opponent's ${oppHandCount}-card hand only yields ~${Math.round(oppExProb * 100)}% EX at Range ${d} — keep pressing.`);
  }
  if (mePublicFull.astralState === 'out_of_play' && (mePublicFull.deck || []).length <= 7 && (mePublicFull.discard || []).length >= 7) {
    cues.push(`Astral Burst Window: Manual Reshuffle unlocks your Astral Heat (Burst = Draw 2 + extra action).`);
  }
  if (liberatedZones.length > 0) {
    const names = liberatedZones.slice(0, 2).map(z => z.name).join(' & ');
    cues.push(`Liberated Range ${d}: opponent has 0 unseen copies of ${names} left.`);
  }

  return {
    dist: d,
    handCount: hand.length,
    gaugeCount: myGaugeCount,
    oppHandCount,
    oppGaugeCount,
    oppExProb,
    inRangeCount: myInRangeCards.length,
    canExceed: !!canExceed,
    dangerLevel,
    dangerReason,
    boostRelevant,
    oppThreats: oppThreats.slice(0, 4),
    liberatedZones: liberatedZones.slice(0, 3),
    matchupLabel,
    matchupAdvice,
    sequencingChains: sequencingChains.slice(0, 3),
    cues: cues.slice(0, 3),
  };
}

function formatPlanActionLabel(action, mePublicFull, dist) {
  if (!action || !action.type) return 'Prepare';
  const hand = (mePublicFull && mePublicFull.hand) || [];
  switch (action.type) {
    case 'strike': return 'Strike';
    case 'prepare': return 'Prepare (+1 card, keep draw)';
    case 'exceed': return 'Exceed';
    case 'reshuffle': return 'Manual Reshuffle';
    case 'burst': return 'Burst Action';
    case 'discard_opp_boost': {
      const cardObj = action.cardKey ? _cardByKeyMap.get(action.cardKey) : null;
      const name = action.cardName || (cardObj && cardObj.name) || 'Opponent Boost';
      const cost = action.forceCost || (cardObj && cardObj.boost && cardObj.boost.oppSpendForceToDiscard) || 2;
      return `Discard ${name} (${cost} Force)`;
    }
    case 'action': {
      const ch = mePublicFull && CHARACTERS[mePublicFull.characterKey];
      const lbl = (ch && ch.action && (typeof ch.action.label === 'function' ? ch.action.label(mePublicFull) : ch.action.label)) || 'Character Action';
      return `${lbl}${action.direction ? ` (${action.direction})` : ''}`;
    }
    case 'move': {
      const target = action.target != null ? action.target : dist;
      const cost = Math.abs(target - dist);
      return `Move to Range ${target} (${cost} Force)`;
    }
    case 'changecards': return `Change Cards (${action.n || 1} Force)`;
    case 'boost': {
      const card = hand.find(c => c.uid === action.uid);
      const name = card ? card.name : 'Boost';
      if (action.cancelPlan) {
        const fu = action.cancelPlan.followUp === 'exceed'
          ? 'Exceed'
          : (action.cancelPlan.followUp === 'boost' ? '2nd Boost' : 'Strike');
        return `Boost ${name} \u2192 Cancel \u2192 ${fu}`;
      }
      return `Boost ${name}`;
    }
    default: return String(action.type);
  }
}

// ---------------- Deterministic, Strictly Fair Full-Match AI Coach ----------------

function coachFairSignature({ mode = 'awaiting_action', meFull, oppPublic, turnNumber = 0, extra = '' }) {
  const keysOf = (arr) => Array.isArray(arr)
    ? arr.map(c => (typeof c === 'string' ? c : (c && c.key) || '')).sort().join(',')
    : '';
  const meBoosts = Array.isArray(meFull && meFull.boostsInPlay)
    ? meFull.boostsInPlay.map(b => (b && b.card ? b.card.key : (typeof b === 'string' ? b : ''))).sort().join(',')
    : '';
  const mePart = meFull
    ? [
        meFull.characterKey || '',
        meFull.pos != null ? meFull.pos : '',
        meFull.life != null ? meFull.life : '',
        meFull.exceeded ? 1 : 0,
        meFull.reshuffleUsed ? 1 : 0,
        meFull.astralState || '',
        meFull.eddiePos != null ? meFull.eddiePos : '',
        (meFull.deck || []).length,
        keysOf(meFull.hand),
        keysOf(meFull.gauge),
        keysOf(meFull.discard),
        meBoosts,
        keysOf(meFull.overdrive),
        keysOf(meFull.sealed || meFull.sealedCards),
      ].join('|')
    : '';
  const oppPart = oppPublic
    ? [
        oppPublic.characterKey || '',
        oppPublic.pos != null ? oppPublic.pos : '',
        oppPublic.life != null ? oppPublic.life : '',
        oppPublic.exceeded ? 1 : 0,
        oppPublic.reshuffleUsed ? 1 : 0,
        oppPublic.astralState || '',
        oppPublic.eddiePos != null ? oppPublic.eddiePos : '',
        oppPublic.handCount != null ? oppPublic.handCount : 0,
        oppPublic.deckCount != null ? oppPublic.deckCount : 0,
        keysOf(oppPublic.gaugeKeys),
        keysOf(oppPublic.discardKeys),
        keysOf(oppPublic.boostKeys),
        keysOf(oppPublic.overdriveKeys),
        keysOf(oppPublic.sealedKeys),
      ].join('|')
    : '';
  return `${mode}#${turnNumber}#${mePart}#${oppPart}#${extra}`;
}

function makeCoachRng(seedStr) {
  let h = 2166136261 >>> 0;
  const s = String(seedStr || 'coach');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  let state = (h || 0x9e3779b9) >>> 0;
  return function coachRng() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function coachCardStatsLine(card, mb = null) {
  if (!card) return '';
  if (card.alwaysMiss) {
    const arm = (card.arm || 0) + ((mb && mb.arm) || 0);
    const grd = (card.grd || 0) + ((mb && mb.grd) || 0);
    return `Defense · ARM ${arm} · GRD ${grd}`;
  }
  const rMin = card.range ? Math.max(1, card.range[0] + ((mb && mb.rangeMin) || 0)) : 1;
  const rMax = card.range ? Math.max(rMin, card.range[1] + ((mb && mb.rangeMax) || 0)) : 1;
  const pow = (card.pow || 0) + ((mb && mb.pow) || 0);
  const spd = (card.spd || 0) + ((mb && mb.spd) || 0);
  const arm = (card.arm || 0) + ((mb && mb.arm) || 0);
  const grd = (card.grd || 0) + ((mb && mb.grd) || 0);
  const rStr = rMin === rMax ? `${rMin}` : `${rMin}-${rMax}`;
  return `RNG ${rStr} · POW ${pow} · SPD ${spd} · ARM ${arm} · GRD ${grd}`;
}

function coachCardRetentionReason(card, zone, { player, dist = null, mb = null }) {
  if (!card) return 'lowest retention cost';
  if (zone === 'gauge') {
    const char = player && CHARACTERS[player.characterKey];
    const exceedCost = (char && char.exceedCost != null) ? char.exceedCost : 2;
    const gLen = (player && player.gauge ? player.gauge.length : 0);
    if (player && !player.exceeded && gLen <= exceedCost) return 'Gauge spend (tight on Exceed)';
    return 'surplus Gauge (preserves hand options)';
  }
  if (card.type === 'ultra') return '2-Force Ultra (covers 2 Force with 1 card)';
  if (card.alwaysMiss) return 'reactive card (non-attack)';
  if (dist != null && !isEffectivelyInRange(card, dist, mb || boostModsFromKeys([]), player && player.characterKey, !!(player && player.exceeded))) {
    return `out of range at Range ${dist}`;
  }
  const copiesInHand = (player && player.hand || []).filter(c => c.key === card.key).length;
  if (copiesInHand >= 2) return 'duplicate copy in hand';
  return 'lowest marginal hand value';
}

function coachExplainForcePayment(player, targetForce, excludeUids = null, opts = {}) {
  const need = Math.max(0, Number(targetForce) || 0);
  if (need === 0) {
    return { affordable: true, uids: [], items: [], totalForce: 0, overpay: 0, exactText: '0 Force (free)', costBreakdown: [] };
  }
  const res = pickForceCardsMRVWithCost(player, need, excludeUids, opts);
  if (!res) {
    return { affordable: false, uids: [], items: [], totalForce: 0, overpay: 0, exactText: '', costBreakdown: [] };
  }
  const handMap = new Map((player.hand || []).map(c => [c.uid, c]));
  const gaugeMap = new Map((player.gauge || []).map(c => [c.uid, c]));
  const items = [];
  for (const uid of res.uids) {
    const inHand = handMap.get(uid);
    const inGauge = gaugeMap.get(uid);
    const card = inHand || inGauge;
    if (!card) continue;
    const zone = inHand ? 'hand' : 'gauge';
    const zoneLabel = zone === 'hand' ? 'Hand' : 'Gauge';
    const forceVal = zone === 'gauge' ? 1 : (card.type === 'ultra' ? 2 : 1);
    const cost = computeForceDiscardCost(card, { player, zone, ...opts });
    items.push({
      uid,
      name: card.name,
      zone,
      zoneLabel,
      forceVal,
      cost: Number(cost.toFixed(2)),
      why: coachCardRetentionReason(card, zone, { player, dist: opts.dist, mb: opts.mb }),
      tag: `${card.name} [${zoneLabel}]`,
    });
  }
  const excludedSet = excludeUids instanceof Set ? excludeUids
    : Array.isArray(excludeUids) ? new Set(excludeUids)
    : (excludeUids ? new Set([excludeUids]) : new Set());
  const chosenSet = new Set(res.uids);
  const keptBest = [];
  for (const c of (player.hand || [])) {
    if (excludedSet.has(c.uid) || chosenSet.has(c.uid)) continue;
    const cost = computeForceDiscardCost(c, { player, zone: 'hand', ...opts });
    keptBest.push({ name: c.name, zoneLabel: 'Hand', cost: Number(cost.toFixed(2)), kept: true });
  }
  keptBest.sort((a, b) => b.cost - a.cost);
  const costBreakdown = [
    ...items.map(it => ({ label: `Spend ${it.tag} (${it.forceVal}F)`, note: `${it.why} · loss ${it.cost.toFixed(2)}` })),
    ...keptBest.slice(0, 2).map(k => ({ label: `Keep ${k.name} [Hand]`, note: `higher value · retention ${k.cost.toFixed(2)}` })),
  ];
  const exactText = items.map(it => it.tag).join(', ');
  return {
    affordable: true,
    uids: res.uids,
    items,
    totalForce: res.totalForce,
    overpay: Math.max(0, res.totalForce - need),
    exactText,
    costBreakdown,
  };
}

function coachPickLowestCostCards(player, count, { pool = 'hand_and_gauge', excludeUids = null, dist = null, mb = null, lethalEmergency = false } = {}) {
  const n = Math.max(0, Number(count) || 0);
  if (n === 0 || !player) return { uids: [], items: [], costBreakdown: [], totalForce: 0, exactText: 'None' };
  const excluded = excludeUids instanceof Set ? excludeUids
    : Array.isArray(excludeUids) ? new Set(excludeUids)
    : (excludeUids ? new Set([excludeUids]) : new Set());
  const entries = [];
  for (const c of (player.hand || [])) {
    if (excluded.has(c.uid)) continue;
    const cost = computeForceDiscardCost(c, { player, zone: 'hand', dist, lethalEmergency });
    entries.push({ card: c, uid: c.uid, zone: 'hand', zoneLabel: 'Hand', forceVal: c.type === 'ultra' ? 2 : 1, cost });
  }
  if (pool === 'hand_and_gauge') {
    for (const c of (player.gauge || [])) {
      if (excluded.has(c.uid)) continue;
      const cost = computeForceDiscardCost(c, { player, zone: 'gauge', dist, lethalEmergency });
      entries.push({ card: c, uid: c.uid, zone: 'gauge', zoneLabel: 'Gauge', forceVal: c.type === 'ultra' ? 2 : 1, cost });
    }
  }
  entries.sort((a, b) => (a.cost - b.cost) || String(a.card.key || '').localeCompare(String(b.card.key || '')));
  const picked = entries.slice(0, n);
  const kept = entries.slice(n).sort((a, b) => b.cost - a.cost);
  const items = picked.map(e => ({
    uid: e.uid,
    name: e.card.name,
    zone: e.zone,
    zoneLabel: e.zoneLabel,
    forceVal: e.forceVal,
    cost: Number(e.cost.toFixed(2)),
    why: coachCardRetentionReason(e.card, e.zone, { player, dist, mb }),
    tag: `${e.card.name} [${e.zoneLabel}]`,
  }));
  const costBreakdown = [
    ...items.map(it => ({ label: `Pick ${it.tag}`, note: `${it.why} · loss ${it.cost.toFixed(2)}` })),
    ...kept.slice(0, 2).map(k => ({ label: `Keep ${k.card.name} [${k.zoneLabel}]`, note: `higher value · retention ${k.cost.toFixed(2)}` })),
  ];
  const totalForce = items.reduce((s, it) => s + it.forceVal, 0);
  return { uids: items.map(it => it.uid), items, costBreakdown, totalForce, exactText: items.map(it => it.tag).join(', ') };
}

function coachResolveMoveSpec(mePublicFull, oppPublic, targetRange, engine = null, targetSpace = null) {
  const curDist = Math.abs(mePublicFull.pos - oppPublic.pos);
  if (Number.isInteger(targetSpace) && targetSpace >= 0 && targetSpace < BOARD_SIZE && targetSpace !== mePublicFull.pos && targetSpace !== oppPublic.pos) {
    const movingTowardOpp = (mePublicFull.pos < oppPublic.pos && targetSpace > mePublicFull.pos) ||
                            (mePublicFull.pos > oppPublic.pos && targetSpace < mePublicFull.pos);
    const dir = movingTowardOpp ? 'advance' : 'retreat';
    const crossed = (mePublicFull.pos < oppPublic.pos && targetSpace > oppPublic.pos) ||
                    (mePublicFull.pos > oppPublic.pos && targetSpace < oppPublic.pos);
    const spaces = Math.abs(targetSpace - mePublicFull.pos) - (crossed ? 1 : 0);
    if (spaces > 0) {
      const force = (dir === 'advance' && engine && typeof engine.simulateAdvance === 'function')
        ? engine.simulateAdvance(mePublicFull.pos, oppPublic.pos, spaces, mePublicFull).force
        : Math.abs(targetSpace - mePublicFull.pos);
      return { dir, spaces, targetRange: Math.abs(targetSpace - oppPublic.pos), targetSpace, force };
    }
  }
  const clampedTarget = Math.max(1, Math.min(BOARD_SIZE - 1, targetRange != null ? targetRange : curDist));
  if (clampedTarget === curDist) return null;
  const dir = clampedTarget < curDist ? 'advance' : 'retreat';
  const spaces = Math.abs(clampedTarget - curDist);
  let maxSpaces = spaces;
  let force = spaces;
  if (engine && typeof engine.maxUsefulSpaces === 'function') {
    maxSpaces = engine.maxUsefulSpaces(mePublicFull, oppPublic, dir);
    if (spaces > maxSpaces || maxSpaces <= 0) return null;
  } else if (dir === 'retreat') {
    const dirSign = mePublicFull.pos < oppPublic.pos ? -1 : 1;
    const endPos = mePublicFull.pos + dirSign * spaces;
    if (endPos < 0 || endPos >= BOARD_SIZE) return null;
  }
  if (dir === 'advance' && engine && typeof engine.simulateAdvance === 'function') {
    const sim = engine.simulateAdvance(mePublicFull.pos, oppPublic.pos, spaces, mePublicFull);
    force = sim.force;
    const endDist = Math.abs(sim.pos - oppPublic.pos);
    return { dir, spaces, targetRange: endDist, force };
  }
  return { dir, spaces, targetRange: clampedTarget, force };
}

function coachVerifyNeutralAction(action, { mePublicFull, oppPublic, canExceed, dist, mb, engine = null }) {
  if (!action || !action.type) return { legal: false };
  const lethalEmergency = (mePublicFull.life <= 8) || (oppPublic.life <= 6);
  const payOpts = { dist, mb, lethalEmergency };
  switch (action.type) {
    case 'strike':
      return { legal: true, action };
    case 'prepare':
      return { legal: true, action };
    case 'exceed': {
      const ok = engine && typeof engine.canExceed === 'function' ? engine.canExceed(mePublicFull) : !!canExceed;
      return { legal: ok, action };
    }
    case 'reshuffle': {
      const ok = !mePublicFull.reshuffleUsed && (mePublicFull.discard || []).length > 0;
      return { legal: ok, action };
    }
    case 'burst': {
      const entry = (mePublicFull.boostsInPlay || []).find(b => b && b.card && b.card.boost && b.card.boost.grantsBurstAction && (!action.boostUid || b.card.uid === action.boostUid));
      return entry ? { legal: true, action: { type: 'burst', boostUid: entry.card.uid }, boostCard: entry.card } : { legal: false };
    }
    case 'discard_opp_boost': {
      const oppBoosts = (engine && typeof engine.P === 'function' && oppPublic && oppPublic.id)
        ? (engine.P(oppPublic.id).boostsInPlay || [])
        : (oppPublic && Array.isArray(oppPublic.boostsInPlay) ? oppPublic.boostsInPlay : []);
      const entry = [...oppBoosts, ...(mePublicFull.boostsInPlay || [])].find(b =>
        b && b.card && b.ownerId !== mePublicFull.id &&
        b.card.boost && b.card.boost.oppSpendForceToDiscard &&
        ((action.boostUid && b.card.uid === action.boostUid) || (action.cardKey && b.card.key === action.cardKey))
      );
      if (!entry) return { legal: false };
      const need = entry.card.boost.oppSpendForceToDiscard || 2;
      const payment = coachExplainForcePayment(mePublicFull, need, null, payOpts);
      if (!payment.affordable) return { legal: false };
      return {
        legal: true,
        action: { type: 'discard_opp_boost', boostUid: entry.card.uid, cardKey: entry.card.key, cardName: entry.card.name, forceCost: need },
        boostCard: entry.card,
        need,
        payment,
      };
    }
    case 'boost': {
      const card = (mePublicFull.hand || []).find(c => c.uid === action.uid && c.boost);
      if (!card) return { legal: false };
      const need = engine && typeof engine.cardBoostForce === 'function' ? engine.cardBoostForce(card) : ((card.boost && card.boost.force) || 0);
      const payment = coachExplainForcePayment(mePublicFull, need, [card.uid], payOpts);
      if (!payment.affordable) return { legal: false };
      const actCopy = Object.assign({}, action);
      if (actCopy.cancelPlan && (mePublicFull.gauge || []).length < 1) {
        delete actCopy.cancelPlan;
      }
      return { legal: true, action: actCopy, card, need, payment };
    }
    case 'move': {
      const spec = coachResolveMoveSpec(mePublicFull, oppPublic, action.target, engine, action.targetSpace);
      if (!spec || spec.spaces <= 0) return { legal: false };
      const payment = coachExplainForcePayment(mePublicFull, spec.force, null, payOpts);
      if (!payment.affordable) return { legal: false };
      return { legal: true, action: Object.assign({}, action, { target: spec.targetRange }), spec, payment };
    }
    case 'changecards': {
      const poolSize = (mePublicFull.hand || []).length + (mePublicFull.gauge || []).length;
      if (poolSize < 1) return { legal: false };
      const n = Math.max(1, Math.min(action.n || 1, poolSize));
      const picks = coachPickLowestCostCards(mePublicFull, n, { pool: 'hand_and_gauge', dist, mb, lethalEmergency });
      if (picks.items.length < 1) return { legal: false };
      const char = CHARACTERS[mePublicFull.characterKey];
      const spentGauge = picks.items.some(it => it.zone === 'gauge');
      const bonusDraw = (spentGauge && char && typeof char.changeCardsForceBonus === 'function') ? (char.changeCardsForceBonus(mePublicFull) || 0) : 0;
      return { legal: true, action: { type: 'changecards', n: picks.items.length }, picks, projectedDraw: picks.totalForce + bonusDraw };
    }
    case 'action': {
      const char = CHARACTERS[mePublicFull.characterKey];
      if (!char || !char.action || (char.action.normalOnly && mePublicFull.exceeded)) return { legal: false };
      if (char.action.needsHandToGaugeChoice && (mePublicFull.hand || []).length < 1) return { legal: false };
      const need = engine && typeof engine.actionForceCostFor === 'function' ? engine.actionForceCostFor(mePublicFull) : (char.actionForceCost || 0);
      const payment = coachExplainForcePayment(mePublicFull, need, null, payOpts);
      if (!payment.affordable) return { legal: false };
      const actCopy = Object.assign({}, action);
      if (char.action.needsDirection && !actCopy.direction) {
        const { target: bestMove } = bestMoveTarget(mePublicFull.hand || [], dist, mb, mePublicFull.characterKey, mePublicFull.pos, oppPublic.pos, mePublicFull.exceeded, oppPublic.characterKey);
        actCopy.direction = dist > bestMove ? 'advance' : (dist < bestMove ? 'retreat' : 'advance');
      } else if (char.action.needsAdjacentSpace && actCopy.targetSpace == null) {
        const adj = [oppPublic.pos - 1, oppPublic.pos + 1].filter(sp => sp >= 0 && sp < BOARD_SIZE && sp !== mePublicFull.pos && sp !== oppPublic.pos);
        if (!adj.length) return { legal: false };
        const cross = adj.find(sp => (mePublicFull.pos < oppPublic.pos && sp > oppPublic.pos) || (mePublicFull.pos > oppPublic.pos && sp < oppPublic.pos));
        actCopy.targetSpace = cross != null ? cross : adj[0];
      } else if (char.action.needsGalsiaAction && !actCopy.galsiaAction && actCopy.targetSpace == null) {
        const galsias = Array.isArray(mePublicFull.galsias) ? mePublicFull.galsias : [];
        const maxR = mePublicFull.exceeded ? 4 : 3;
        const valid = [];
        for (let sp = 0; sp < BOARD_SIZE; sp++) {
          const d = Math.abs(sp - mePublicFull.pos);
          if (d >= 1 && d <= maxR && sp !== oppPublic.pos && !galsias.some(g => g.pos === sp)) valid.push(sp);
        }
        valid.sort((a, b) => Math.abs(a - oppPublic.pos) - Math.abs(b - oppPublic.pos));
        if (galsias.some(g => !g.buffed) && (galsias.length >= 2 || valid.length === 0)) {
          actCopy.galsiaAction = 'upgrade';
        } else if (valid.length > 0) {
          actCopy.targetSpace = valid[0];
        } else {
          return { legal: false };
        }
      }
      let gaugePicks = null;
      if (char.action.needsHandToGaugeChoice) {
        const maxN = typeof char.action.maxHandToGauge === 'function' ? char.action.maxHandToGauge(mePublicFull) : 1;
        const pickN = Math.max(1, Math.min(maxN, (mePublicFull.hand || []).length));
        gaugePicks = coachPickLowestCostCards(mePublicFull, pickN, { pool: 'hand_only', dist, mb, lethalEmergency });
      }
      return { legal: true, action: actCopy, need, payment, gaugePicks };
    }
    default:
      return { legal: false };
  }
}

function adviseClassicStrike({ meFull, oppPublic, isDefense, myBoostMods, buildExCardFn, rng = null, turnNumber = 0, oppKnownStrike = null, activeReadingKey = null, forcedWildSwingOnly = false, forcedKey = null }) {
  const dist = Math.abs(meFull.pos - oppPublic.pos);
  const mb = myBoostMods || boostModsFromKeys((meFull.boostsInPlay || []).map(b => b && b.card ? b.card.key : b));
  const ob = boostModsFromKeys(oppPublic.boostKeys || []);
  const boardRead = computeBoardTacticalRead({ mePublicFull: meFull, oppPublic, dist, myBoostMods: mb, oppBoostMods: ob, canExceed: false });
  const mode = isDefense ? 'defend_select' : 'strike_select';
  const contextLabel = isDefense ? 'Defense Strike' : 'Attack Strike';
  const effRng = typeof rng === 'function'
    ? rng
    : makeCoachRng(coachFairSignature({
        mode,
        meFull,
        oppPublic,
        turnNumber,
        extra: `${oppKnownStrike ? oppKnownStrike.key : ''}|${activeReadingKey || ''}|${forcedKey || ''}|${forcedWildSwingOnly ? 1 : 0}`,
      }));

  if (forcedWildSwingOnly) {
    return {
      mode,
      contextLabel,
      selection: { type: 'wildswing' },
      exec: { kind: isDefense ? 'defend' : 'strike', selection: { type: 'wildswing' } },
      headline: 'Wild Swing (Forced)',
      exactPlay: 'Flip top of deck (opponent Focus prevents playing from hand)',
      why: "Opponent's active Focus boost requires you to respond with a Wild Swing.",
      reasons: [
        "Opponent's Focus boost forces a Wild Swing—hand cards are not legal here.",
        'Your hand remains intact for your follow-up turn.',
      ],
      breakpoints: [],
      soleCopyAlert: null,
      alternatives: [{ label: 'Wild Swing (Forced)', score: 0, delta: 0, isBest: true }],
      math: { statsLine: 'Top-of-deck flip', expectedSummary: 'Only legal defense under active Focus.' },
      boardRead,
    };
  }

  if (!meFull.hand || meFull.hand.length === 0) {
    return {
      mode,
      contextLabel,
      selection: { type: 'wildswing' },
      exec: { kind: isDefense ? 'defend' : 'strike', selection: { type: 'wildswing' } },
      headline: 'Wild Swing (top of deck)',
      exactPlay: 'Flip top card of deck automatically (0 cards in hand)',
      why: 'Your hand is empty, so flipping from the top of your deck is automatic.',
      reasons: [
        'With 0 cards in hand, Wild Swing is your only legal Strike option.',
      ],
      breakpoints: [],
      soleCopyAlert: null,
      alternatives: [{ label: 'Wild Swing (top of deck)', score: 0, delta: 0, isBest: true }],
      math: { statsLine: 'Top-of-deck flip', expectedSummary: 'No hand cards available.' },
      boardRead,
    };
  }

  const exBuilder = typeof buildExCardFn === 'function'
    ? buildExCardFn
    : ((a, b) => Object.assign({}, a, {
        isEX: true,
        _baseCard: a,
        pow: (a.pow || 0) + 1,
        spd: (a.spd || 0) + 1,
        arm: (a.arm || 0) + 1,
        grd: (a.grd || 0) + 1,
        uid: `${a.uid}+${b ? b.uid : 'ex'}`,
      }));

  const res = chooseStrikeSelection({
    hand: meFull.hand,
    myPos: meFull.pos,
    oppPublic,
    iAmInitiator: !isDefense,
    rng: effRng,
    samples: 100,
    buildExCardFn: exBuilder,
    myBoostMods: mb,
    randomness: 0,
    myGaugeCount: (meFull.gauge || []).length,
    myExceeded: !!meFull.exceeded,
    myCharacterKey: meFull.characterKey,
    myEddiePos: meFull.eddiePos,
    meFull,
    turnNumber,
    oppKnownStrike,
    activeReadingKey,
    coachDeterministic: true,
    includeMath: true,
    forcedKey,
  });

  const sel = res && res.selection ? res.selection : { type: 'wildswing' };
  const candidates = (res && Array.isArray(res.candidates)) ? res.candidates : [];
  const scores = (res && Array.isArray(res.scores)) ? res.scores : [];
  const wsValue = (res && typeof res.wsValue === 'number') ? res.wsValue : null;
  const takeLMargin = (res && typeof res.takeLMargin === 'number') ? res.takeLMargin : 0.35;
  const cm = (res && res.coachMath) || null;

  const altEntries = [];
  for (let i = 0; i < candidates.length && i < scores.length; i++) {
    const c = candidates[i];
    const dc = c.displayCard;
    if (!dc) continue;
    const isChosen = (sel.type === 'ex' && c.selection.type === 'ex' && c.selection.uid1 === sel.uid1)
      || (sel.type === 'hand' && c.selection.type === 'hand' && c.selection.uid === sel.uid);
    altEntries.push({
      label: c.selection && c.selection.type === 'ex' ? `EX ${dc.name}` : dc.name,
      score: scores[i],
      decisionScore: scores[i],
      type: c.selection.type,
      uid: c.selection.uid || c.selection.uid1,
      isChosen,
    });
  }
  if (wsValue != null && !forcedKey) {
    altEntries.push({
      label: 'Wild Swing (Save Hand)',
      score: wsValue,
      decisionScore: wsValue - takeLMargin,
      type: 'wildswing',
      uid: null,
      isChosen: sel.type === 'wildswing',
    });
  }
  altEntries.sort((a, b) => (b.isChosen ? 1 : 0) - (a.isChosen ? 1 : 0) || (b.decisionScore - a.decisionScore));
  const topDecisionScore = altEntries.length ? altEntries[0].decisionScore : 0;
  const alternatives = altEntries.slice(0, 3).map((item, idx) => ({
    label: item.label,
    score: Number(item.score.toFixed(2)),
    delta: idx === 0 ? 0 : Number((item.decisionScore - topDecisionScore).toFixed(2)),
    isBest: idx === 0,
  }));

  let chosenCard = null;
  let headline = 'Wild Swing (Save Hand)';
  let exactPlay = `Wild Swing · Flip top of deck and keep all ${meFull.hand.length} hand card${meFull.hand.length === 1 ? '' : 's'}`;
  if (sel.type === 'ex') {
    chosenCard = res.displayCard || meFull.hand.find(c => c.uid === sel.uid1);
    const fuTag = sel.faceUp ? ' (Face Up)' : '';
    headline = `Set EX ${chosenCard ? chosenCard.name : 'Pair'}${fuTag}`;
    exactPlay = `Pair 2× ${chosenCard ? chosenCard.name : 'copy'} (+1 POW/SPD/ARM/GRD) · ${coachCardStatsLine(chosenCard, mb)}`;
  } else if (sel.type === 'hand') {
    chosenCard = res.displayCard || meFull.hand.find(c => c.uid === sel.uid);
    const fuTag = sel.faceUp ? ' (Face Up)' : '';
    headline = `Set ${chosenCard ? chosenCard.name : 'Card'}${fuTag}`;
    exactPlay = `${chosenCard ? chosenCard.name : 'Card'} [Hand] · ${coachCardStatsLine(chosenCard, mb)}`;
  }

  // If the chosen attack card itself has a printed Force cost, specify exact Force payment cards!
  let attackForcePay = null;
  if (chosenCard && (chosenCard.forceCost || 0) > 0) {
    const exclude = sel.type === 'ex' ? [sel.uid1, sel.uid2] : [sel.uid];
    attackForcePay = coachExplainForcePayment(meFull, chosenCard.forceCost, exclude, {
      dist, mb, lethalEmergency: (meFull.life <= 8) || (oppPublic.life <= 6),
    });
    if (attackForcePay.affordable && attackForcePay.exactText) {
      exactPlay += ` · Pay ${chosenCard.forceCost} Force: ${attackForcePay.exactText}`;
    }
  }

  const breakpoints = [];
  let soleCopyAlert = null;
  if (chosenCard && !chosenCard.alwaysMiss) {
    const effPow = (chosenCard.pow || 0) + (mb.pow || 0);
    const effSpd = (chosenCard.spd || 0) + (mb.spd || 0);
    const effGrd = (chosenCard.grd || 0) + (mb.grd || 0);
    const tieWinner = isDefense ? effSpd + 0.5 : effSpd;
    if (tieWinner >= 7.5) breakpoints.push(`Speed ${effSpd}: outspeeds Grasp (SPD 7)`);
    else if (tieWinner >= 6.5) breakpoints.push(`Speed ${effSpd}: beats Cross / Range 2 curve`);
    else if (tieWinner >= 5.5) breakpoints.push(`Speed ${effSpd}: beats Assault / Range 3 curve`);
    else if (tieWinner >= 4.5) breakpoints.push(`Speed ${effSpd}: beats Dive / Range 4 curve`);

    if (effPow >= 7) breakpoints.push(`Power ${effPow}: breaks Sweep (6 GRD)`);
    else if (effPow >= 6) breakpoints.push(`Power ${effPow}: breaks Focus (5 GRD w/o Armor)`);
    else if (effPow >= 5) breakpoints.push(`Power ${effPow}: breaks Spike (4 GRD)`);
    if (effGrd >= 5) breakpoints.push(`Guard ${effGrd}: absorbs Dive & 5-POW hits`);
    if (mb.ignoreArmor || (chosenCard.hooks && chosenCard.hooks.ignoreArmor)) breakpoints.push('Ignore Armor cuts through Block/Focus');

    const baseKey = (chosenCard._baseCard && chosenCard._baseCard.key) || chosenCard.key;
    const isCornerstone = (chosenCard.spd || 0) >= 6 || (chosenCard.grd || 0) >= 5 || !!(chosenCard.hooks && chosenCard.hooks.ignoreArmor) || !!(chosenCard.range && chosenCard.range[1] >= 4 && (chosenCard.pow || 0) >= 3);
    const liveCopies = [...(meFull.hand || []), ...(meFull.deck || [])].filter(c => c.key === baseKey).length;
    if (isCornerstone && liveCopies <= 1) {
      soleCopyAlert = `Heads-up: this commits your last live copy of ${chosenCard.name} in hand/deck.`;
    }
  }

  const reasons = [];
  if (forcedKey) {
    reasons.push(`Opponent's Reading requires defending with ${cardNameForKey(forcedKey)}${sel.type === 'ex' ? ' — pairing EX wins more exchanges than a single copy.' : '.'}`);
  }
  if (oppKnownStrike) {
    reasons.push(`Countering opponent's face-up ${oppKnownStrike.name} directly at Range ${dist}.`);
  }
  if (sel.type === 'wildswing') {
    if (isDefense && ob.hasOwnContinuousBoost) {
      reasons.push(`Take an L cleanly: opponent boosted for this Strike, and Wild Swing (EV ${cm ? cm.wsValue.toFixed(2) : '0.00'}) preserves your hand instead of burning good cards into a negative exchange (best hand card EV ${cm ? cm.bestScore.toFixed(2) : '0.00'}).`);
    } else if (isDefense) {
      reasons.push(`No card in hand trades profitably enough at Range ${dist} (best hand EV ${cm ? cm.bestScore.toFixed(2) : '0.00'} vs Wild Swing ${cm ? cm.wsValue.toFixed(2) : '0.00'}) — saving your hand protects your counter-turn.`);
    } else {
      reasons.push(`Wild Swing (EV ${cm ? cm.wsValue.toFixed(2) : '0.00'}) outperforms committing a hand card (best ${cm ? cm.bestScore.toFixed(2) : '0.00'}) at Range ${dist}.`);
    }
  } else {
    if (cm && cm.expectedMyDmg != null && cm.expectedOppDmg != null) {
      const winPct = Math.round((cm.winOrTradeRate || 0) * 100);
      const stunPct = Math.round((cm.stunOppRate || 0) * 100);
      reasons.push(`Highest expected exchange (EV ${cm.chosenScore >= 0 ? '+' : ''}${cm.chosenScore.toFixed(2)}): averages ${cm.expectedMyDmg} dmg dealt vs ${cm.expectedOppDmg} taken (${winPct}% favorable/trade${stunPct >= 20 ? `, ${stunPct}% opp stun` : ''}).`);
    }
    if (cm && Array.isArray(cm.topMatchups) && cm.topMatchups.length) {
      const goodAgainst = cm.topMatchups.filter(m => m.outcome === 'Stuns opp' || m.outcome === 'Wins trade');
      const watchOut = cm.topMatchups.find(m => m.outcome === 'Gets stunned' || m.outcome === 'Loses trade');
      if (goodAgainst.length) {
        const list = goodAgainst.slice(0, 2).map(m => `${m.oppName} (${Math.round(m.prob * 100)}%)`).join(' & ');
        reasons.push(`Beats ${list}${watchOut ? `; main threat is ${watchOut.oppName} (${Math.round(watchOut.prob * 100)}%)` : ''}.`);
      } else if (watchOut) {
        reasons.push(`Minimizes losses against top threat ${watchOut.oppName} (${Math.round(watchOut.prob * 100)}%) compared to other hand options.`);
      }
    }
    if (breakpoints.length) {
      reasons.push(breakpoints[0] + (sel.faceUp ? ' (Face-Up bonus active).' : '.'));
    }
    if (alternatives.length > 1) {
      const gap = Math.abs(alternatives[1].delta);
      if (gap <= 0.25) {
        reasons.push(`Close call: ${alternatives[1].label} is only ${gap.toFixed(2)} behind if you want to save ${chosenCard ? chosenCard.name : 'this card'}.`);
      }
    }
  }

  let why = '';
  if (sel.type === 'wildswing') {
    if (isDefense && ob.hasOwnContinuousBoost) {
      why = `Take an L cleanly: opponent boosted for this Strike, and Wild Swinging preserves your hand for the counter-turn instead of burning good cards in a negative exchange.`;
    } else if (isDefense) {
      why = `Wild Swing saves your key hand options at Range ${dist} when no card in hand trades profitably enough to justify spending it.`;
    } else {
      why = `Wild Swing flips fresh top-deck threat at Range ${dist} without sacrificing scarce hand cards.`;
    }
  } else if (sel.type === 'ex') {
    const bpNote = breakpoints.length ? ` (${breakpoints[0]})` : '';
    why = `Committing two copies for EX ${chosenCard ? chosenCard.name : 'pair'} gives +1 to all stats${bpNote} and wins the equilibrium trade at Range ${dist}.`;
  } else {
    const bpNote = breakpoints.length ? ` (${breakpoints[0]})` : '';
    why = `${chosenCard ? chosenCard.name : 'This card'} posts the strongest expected exchange against opponent's Range ${dist} pool${bpNote}.`;
  }

  const expectedSummary = cm && cm.expectedMyDmg != null
    ? `EV ${cm.chosenScore >= 0 ? '+' : ''}${cm.chosenScore.toFixed(2)} · Est. ${cm.expectedMyDmg} dmg dealt vs ${cm.expectedOppDmg} taken · Win/Trade ${Math.round((cm.winOrTradeRate || 0) * 100)}% · Opp Stun ${Math.round((cm.stunOppRate || 0) * 100)}% · Wild Swing EV ${cm.wsValue.toFixed(2)}`
    : (cm ? `Wild Swing EV ${cm.wsValue.toFixed(2)} vs best hand EV ${cm.bestScore.toFixed(2)}` : '');

  return {
    mode,
    contextLabel,
    selection: sel,
    exec: { kind: isDefense ? 'defend' : 'strike', selection: sel },
    headline,
    exactPlay,
    why,
    reasons: reasons.slice(0, 3),
    breakpoints: breakpoints.slice(0, 3),
    soleCopyAlert,
    alternatives,
    math: {
      statsLine: chosenCard ? coachCardStatsLine(chosenCard, mb) : 'Top-of-deck Wild Swing',
      expectedSummary,
      threatMatchups: (cm && cm.topMatchups) || [],
      costBreakdown: attackForcePay ? attackForcePay.costBreakdown : [],
    },
    boardRead,
  };
}

function adviseClassicTurn({ mePublicFull, oppPublic, canExceed, myBoostMods, rng = null, turnNumber = 0, engine = null, buildExCardFn = null, activeReadingKey = null }) {
  const dist = Math.abs(mePublicFull.pos - oppPublic.pos);
  const mb = myBoostMods || boostModsFromKeys((mePublicFull.boostsInPlay || []).map(b => b && b.card ? b.card.key : b));
  const ob = boostModsFromKeys(oppPublic.boostKeys || []);
  const boardRead = computeBoardTacticalRead({ mePublicFull, oppPublic, dist, myBoostMods: mb, oppBoostMods: ob, canExceed });
  const effRng = typeof rng === 'function'
    ? rng
    : makeCoachRng(coachFairSignature({ mode: 'awaiting_action', meFull: mePublicFull, oppPublic, turnNumber, extra: `${canExceed ? 1 : 0}|${activeReadingKey || ''}` }));

  const finish = ({ action, exec = null, headline, exactPlay = '', why, reasons = [], breakpoints = [], soleCopyAlert = null, alternatives = [], math = null }) => ({
    mode: 'awaiting_action',
    contextLabel: 'Turn Action',
    action,
    exec,
    headline,
    exactPlay,
    why,
    reasons: reasons.length ? reasons.slice(0, 3) : (why ? [why] : []),
    breakpoints,
    soleCopyAlert,
    alternatives,
    math,
    boardRead,
  });

  if (certainLethal({ mePublicFull, oppPublic, dist, myBoostMods: mb, rng: effRng })) {
    const strikeAdvice = adviseClassicStrike({
      meFull: mePublicFull, oppPublic, isDefense: false, myBoostMods: mb,
      buildExCardFn, rng: effRng, turnNumber, activeReadingKey,
    });
    return finish({
      action: { type: 'strike' },
      exec: { kind: 'turn_strike', selection: strikeAdvice.selection },
      headline: `Strike for Lethal · ${strikeAdvice.headline}`,
      exactPlay: strikeAdvice.exactPlay,
      why: `Your hand guarantees enough damage through the opponent's best remaining answers at Range ${dist}.`,
      reasons: [
        `Guaranteed lethal at Range ${dist} against opponent's remaining ${oppPublic.life} life.`,
        ...(strikeAdvice.reasons || []).slice(0, 2),
      ],
      breakpoints: strikeAdvice.breakpoints || [],
      soleCopyAlert: strikeAdvice.soleCopyAlert || null,
      alternatives: [{ label: `Strike (${strikeAdvice.headline})`, score: 99, delta: 0, isBest: true }],
      math: strikeAdvice.math,
    });
  }

  const burstBoost = (mePublicFull.boostsInPlay || []).find(b => b && b.card && b.card.boost && b.card.boost.grantsBurstAction);
  if (burstBoost) {
    return finish({
      action: { type: 'burst', boostUid: burstBoost.card.uid },
      exec: { kind: 'turn_burst', boostUid: burstBoost.card.uid },
      headline: `Trigger Burst (${burstBoost.card.name})`,
      exactPlay: `Use Burst button to cash in ${burstBoost.card.name} for chained actions`,
      why: `Cash in your active Burst boost for multiple actions before the opponent gets a turn.`,
      reasons: [
        `${burstBoost.card.name} is already active in play—triggering Burst gives consecutive actions with full initiative.`,
        `Avoid waiting and risking opponent disruption before converting this advantage.`,
      ],
      alternatives: [{ label: `Trigger Burst (${burstBoost.card.name})`, score: 10, delta: 0, isBest: true }],
      math: { planSummary: 'Active Burst action takes priority over standard neutral actions.' },
    });
  }

  if (!mePublicFull.reshuffleUsed && (mePublicFull.discard || []).length > 0 && (
    ((mePublicFull.deck || []).length <= 1 && (mePublicFull.discard || []).length >= 3) ||
    (mePublicFull.astralState === 'out_of_play' && (mePublicFull.deck || []).length <= 6 && (mePublicFull.discard || []).length >= 8 && mePublicFull.life >= 12)
  )) {
    const isAstralTiming = mePublicFull.astralState === 'out_of_play' && (mePublicFull.deck || []).length > 1;
    return finish({
      action: { type: 'reshuffle' },
      exec: { kind: 'turn_reshuffle' },
      headline: isAstralTiming ? 'Manual Reshuffle for Astral Burst' : 'Manual Reshuffle Now',
      exactPlay: `Use Reshuffle (once per game) · ${mePublicFull.discard.length} discard cards return to deck`,
      why: isAstralTiming
        ? `Reshuffling now puts your Astral Heat into hand (Burst = Draw 2 + extra action) while your life total stays healthy.`
        : `Your deck is nearly empty (${mePublicFull.deck.length} left) — reshuffle before being forced to Wild Swing dry.`,
      reasons: isAstralTiming
        ? [
            `Unlocking Astral Heat grants a free Draw 2 + extra action Burst immediately.`,
            `Your life (${mePublicFull.life}) safely absorbs the reshuffle tempo while rebuilding ${mePublicFull.discard.length} discard cards.`,
          ]
        : [
            `Only ${mePublicFull.deck.length} card left in deck—reclaiming ${mePublicFull.discard.length} discarded cards prevents decking out.`,
          ],
      alternatives: [{ label: isAstralTiming ? 'Manual Reshuffle (Astral)' : 'Manual Reshuffle', score: 8, delta: 0, isBest: true }],
      math: { planSummary: `Deck: ${mePublicFull.deck.length} · Discard: ${mePublicFull.discard.length} · Life: ${mePublicFull.life}` },
    });
  }

  if (!mePublicFull.hand || mePublicFull.hand.length === 0) {
    return finish({
      action: { type: 'strike' },
      exec: { kind: 'turn_strike', selection: { type: 'wildswing' } },
      headline: 'Strike · Wild Swing (Empty Hand)',
      exactPlay: 'Initiate Strike and flip top card of deck automatically',
      why: 'With 0 cards in hand, Striking flips from the top of your deck cleanly.',
      reasons: [
        'Empty hand turns Strike into a zero-hand-cost Wild Swing off the top of your deck.',
      ],
      alternatives: [{ label: 'Strike (Wild Swing)', score: 0, delta: 0, isBest: true }],
      math: { planSummary: '0 cards in hand; Wild Swing attacks immediately without spending resources.' },
    });
  }

  const inRangeCount = boardRead.inRangeCount;
  const actionScore = scoreCharacterAction(mePublicFull.characterKey, {
    mePublicFull, oppPublic, dist,
    life: mePublicFull.life, maxLife: mePublicFull.maxLife || 30,
    oppLife: oppPublic.life, oppMaxLife: oppPublic.maxLife || 30,
    handCount: mePublicFull.hand.length, inRangeCount, boostMods: mb,
  });

  const planned = planThreeTurns({
    mePublicFull, oppPublic, canExceed, rng: effRng, myBoostMods: mb,
    boosts: buildBoostCandidates(mePublicFull, dist, oppPublic, mb, mePublicFull.hand),
    actionScore: actionScore > -Infinity ? actionScore : 0,
    includeRanked: true,
  });

  // Verify legality across ranked lines so Coach never recommends an illegal/unaffordable move
  const rankedRaw = (planned && Array.isArray(planned.ranked) && planned.ranked.length)
    ? planned.ranked
    : (planned && planned.action ? [{ action: planned.action, score: planned.score || 0 }] : []);

  const verifiedRanked = [];
  for (const item of rankedRaw) {
    const v = coachVerifyNeutralAction(item.action, { mePublicFull, oppPublic, canExceed, dist, mb, engine });
    if (v.legal) verifiedRanked.push({ ...v, score: item.score });
  }

  if (verifiedRanked.length > 0) {
    const winner = verifiedRanked[0];
    const act = winner.action;
    const bestScore = winner.score;

    const seenLabels = new Set();
    const alternatives = [];
    for (const item of verifiedRanked) {
      const lbl = formatPlanActionLabel(item.action, mePublicFull, dist);
      if (seenLabels.has(lbl)) continue;
      seenLabels.add(lbl);
      alternatives.push({
        label: lbl,
        score: Number(item.score.toFixed(2)),
        delta: alternatives.length === 0 ? 0 : Number((item.score - bestScore).toFixed(2)),
        isBest: alternatives.length === 0,
      });
      if (alternatives.length >= 3) break;
    }

    let headline = formatPlanActionLabel(act, mePublicFull, dist);
    let exactPlay = '';
    let why = '';
    let exec = null;
    const reasons = [];
    let breakpoints = [];
    let soleCopyAlert = null;
    let math = {
      planSummary: `3-turn line score ${bestScore.toFixed(2)} at Range ${dist} (${inRangeCount}/${mePublicFull.hand.length} cards in range).`,
      threatMatchups: [],
      costBreakdown: [],
    };

    switch (act.type) {
      case 'strike': {
        const strikeAdvice = adviseClassicStrike({
          meFull: mePublicFull, oppPublic, isDefense: false, myBoostMods: mb,
          buildExCardFn, rng: effRng, turnNumber, activeReadingKey,
        });
        headline = `Strike · ${strikeAdvice.headline}`;
        exactPlay = strikeAdvice.exactPlay;
        exec = { kind: 'turn_strike', selection: strikeAdvice.selection };
        const seqNote = boardRead.sequencingChains.length ? ` Sequencing opens ${boardRead.sequencingChains[0]}.` : '';
        why = `Initiating with ${strikeAdvice.headline} at Range ${dist} gives the highest 3-turn payoff (${inRangeCount} in-range option${inRangeCount === 1 ? '' : 's'}, opponent EX threat ${Math.round(boardRead.oppExProb * 100)}%).${seqNote}`;
        reasons.push(`Striking now leads the 3-turn evaluation at Range ${dist} (opponent EX threat ${Math.round(boardRead.oppExProb * 100)}%).`);
        for (const r of (strikeAdvice.reasons || []).slice(0, 2)) reasons.push(r);
        breakpoints = strikeAdvice.breakpoints || [];
        soleCopyAlert = strikeAdvice.soleCopyAlert || null;
        if (alternatives.length > 0) alternatives[0].label = headline;
        math = {
          statsLine: strikeAdvice.math && strikeAdvice.math.statsLine,
          expectedSummary: strikeAdvice.math && strikeAdvice.math.expectedSummary,
          threatMatchups: (strikeAdvice.math && strikeAdvice.math.threatMatchups) || [],
          costBreakdown: (strikeAdvice.math && strikeAdvice.math.costBreakdown) || [],
          planSummary: `3-turn Strike score ${bestScore.toFixed(2)} · Top card ${strikeAdvice.headline}.`,
        };
        break;
      }
      case 'boost': {
        const card = winner.card || mePublicFull.hand.find(c => c.uid === act.uid);
        const cardName = card ? card.name : 'Boost';
        const need = winner.need || 0;
        const pay = winner.payment;
        exec = card ? { kind: 'turn_boost', cardUid: card.uid, need, forceUids: pay ? pay.uids : [] } : null;
        const payPart = need > 0 && pay && pay.exactText ? ` · Pay ${need} Force: ${pay.exactText}` : ' · 0 Force';
        let cancelPart = '';
        if (act.cancelPlan) {
          const fu = act.cancelPlan.followUp === 'exceed'
            ? 'Exceed'
            : (act.cancelPlan.followUp === 'boost' ? 'play a 2nd Boost' : 'Strike');
          cancelPart = ` → Cancel (1 Gauge) → ${fu}`;
        }
        exactPlay = `Boost ${cardName} [Hand]${payPart}${cancelPart}`;
        if (act.cancelPlan) {
          why = `${cardName} into a 1-Gauge Cancel upgrades your stats/position without handing initiative to the opponent.`;
          reasons.push(`Playing ${cardName} then spending 1 Gauge to Cancel keeps initiative for an immediate follow-up.`);
        } else {
          why = `${cardName} improves Range ${dist} breakpoints and forces the opponent to respond into an active threat.`;
          reasons.push(`${cardName} upgrades your Range ${dist} threat profile${card && card.boostText ? ` (${card.boostText})` : ''}.`);
        }
        if (need > 0 && pay && pay.items.length) {
          reasons.push(`Pay ${need} Force with ${pay.exactText} (${pay.items[0].why}) to keep higher-value threats.`);
          math.costBreakdown = pay.costBreakdown;
        } else {
          reasons.push(`Costs 0 Force, preserving your entire remaining hand for the upcoming exchange.`);
        }
        break;
      }
      case 'move': {
        const spec = winner.spec;
        const target = spec.targetRange;
        const dirWord = spec.dir === 'advance' ? 'Advance' : 'Retreat';
        const pay = winner.payment;
        exec = { kind: 'turn_move', dir: spec.dir, spaces: spec.spaces, force: spec.force, forceUids: pay ? pay.uids : [] };
        headline = `Move ${dirWord} ${spec.spaces} (to Range ${target})`;
        exactPlay = spec.force > 0 && pay && pay.exactText
          ? `${dirWord} ${spec.spaces} · Pay ${spec.force} Force: ${pay.exactText}`
          : `${dirWord} ${spec.spaces} (0 Force)`;
        if (alternatives.length > 0) alternatives[0].label = headline;
        const oppProfile = characterStrategicProfile(oppPublic.characterKey);
        const unlockedCards = mePublicFull.hand.filter(c =>
          (!pay || !pay.uids.includes(c.uid)) &&
          isEffectivelyInRange(c, target, mb, mePublicFull.characterKey, mePublicFull.exceeded)
        );
        const unlockedNames = unlockedCards.slice(0, 3).map(c => c.name).join(', ');
        const exNow = Math.round(exactUnseenExProbability(oppPublic, dist, ob) * 100);
        const exAfter = Math.round(exactUnseenExProbability(oppPublic, target, ob) * 100);
        if (oppProfile.isZonerOrTeleporter && dist >= 4 && spec.spaces === 1 && target >= 3) {
          why = `Slow-walk 1 space toward Range ${target}: preserves hand cards against a Zoner/Teleporter instead of burning Force for Range 1.`;
          reasons.push(`Slow-walk against a Zoner/Teleporter: spending only ${spec.force} Force keeps hand cards intact while closing to Range ${target}.`);
        } else {
          why = `Moving from Range ${dist} to ${target} unlocks ${unlockedCards.length} attack${unlockedCards.length === 1 ? '' : 's'} while limiting opponent EX risk (${exAfter}%).`;
          reasons.push(`Range ${target} gives you ${unlockedCards.length} live attack${unlockedCards.length === 1 ? '' : 's'}${unlockedNames ? ` (${unlockedNames})` : ''} (opp EX ${exNow}% → ${exAfter}%).`);
        }
        if (spec.force > 0 && pay && pay.items.length) {
          reasons.push(`Pay with ${pay.exactText} (${pay.items[0].why}) so your Range ${target} threats stay in hand.`);
          math.costBreakdown = pay.costBreakdown;
        }
        break;
      }
      case 'prepare': {
        exec = { kind: 'turn_prepare' };
        exactPlay = 'Choose Prepare (+1 card now, +1 end-of-turn draw = 2 cards total)';
        if (mePublicFull.hand.length <= 3 && oppPublic.handCount >= 5) {
          why = `Prepare-Chicken: with ${mePublicFull.hand.length} cards vs their ${oppPublic.handCount}, drawing builds options and forces them to act near the 7-card cap first.`;
          reasons.push(`Prepare-Chicken edge: your ${mePublicFull.hand.length}-card hand grows safely while opponent (${oppPublic.handCount} cards) faces the hand-size cap first.`);
        } else {
          why = `No attack or Boost justifies committing resources at Range ${dist}; drawing builds hand quality safely.`;
          reasons.push(`No attack or Boost beats holding position at Range ${dist} (${inRangeCount} in-range option${inRangeCount === 1 ? '' : 's'}).`);
        }
        reasons.push(`Drawing 2 cards increases both Strike coverage and future Force flexibility without losing tempo.`);
        break;
      }
      case 'changecards': {
        const picks = winner.picks;
        const n = picks.items.length;
        const proj = winner.projectedDraw;
        exec = { kind: 'turn_changecards', uids: picks.uids };
        headline = `Change ${n} Card${n === 1 ? '' : 's'} (Draw ${proj})`;
        exactPlay = `Discard ${n}: ${picks.exactText} → draw ${proj} card${proj === 1 ? '' : 's'}`;
        if (alternatives.length > 0) alternatives[0].label = headline;
        why = `Trading ${n} lower-impact card${n === 1 ? '' : 's'} (${picks.exactText}) cycles dead Range ${dist} weight for ${proj} fresh card${proj === 1 ? '' : 's'}.`;
        reasons.push(`Cycles ${picks.exactText} (${picks.items[0].why}) for ${proj} fresh draw${proj === 1 ? '' : 's'} without shrinking hand size.`);
        reasons.push(`Preserves your highest-value cards in hand while hunting stronger Range ${dist} answers.`);
        math.costBreakdown = picks.costBreakdown;
        break;
      }
      case 'exceed': {
        const char = CHARACTERS[mePublicFull.characterKey] || {};
        const cost = char.exceedCost != null ? char.exceedCost : 2;
        exec = { kind: 'turn_exceed' };
        exactPlay = `Spend ${cost} Gauge to flip ${char.name || 'fighter'} to Exceed mode`;
        why = `Spending ${cost} Gauge to Exceed upgrades your abilities permanently and outperforms holding the Gauge here.`;
        reasons.push(`Permanent Exceed upgrade outvalues holding ${cost} Gauge in the current board state.`);
        if (char.exceedText) reasons.push(`Unlocks: ${char.exceedText}`);
        break;
      }
      case 'action': {
        const char = CHARACTERS[mePublicFull.characterKey] || {};
        const lbl = (char.action && (typeof char.action.label === 'function' ? char.action.label(mePublicFull) : char.action.label)) || 'Character Action';
        const dirText = act.direction ? ` (${act.direction})` : '';
        const need = winner.need || 0;
        const pay = winner.payment;
        exec = {
          kind: 'turn_action',
          direction: act.direction || null,
          need,
          forceUids: pay ? pay.uids : [],
          gaugeUids: winner.gaugePicks ? winner.gaugePicks.uids : [],
        };
        exactPlay = `Use ★ ${lbl}${dirText}`;
        if (need > 0 && pay && pay.exactText) exactPlay += ` · Pay ${need} Force: ${pay.exactText}`;
        if (winner.gaugePicks && winner.gaugePicks.exactText) exactPlay += ` · Tuck to Gauge: ${winner.gaugePicks.exactText}`;
        why = `Your character action (${lbl}${dirText}) generates immediate value without passing initiative at a bad exchange.`;
        reasons.push(`${lbl}${dirText} scores highest across the 3-turn lookahead at Range ${dist}.`);
        if (need > 0 && pay && pay.items.length) {
          reasons.push(`Pay ${need} Force with ${pay.exactText} (${pay.items[0].why}).`);
          math.costBreakdown = pay.costBreakdown;
        } else if (winner.gaugePicks && winner.gaugePicks.items.length) {
          reasons.push(`Move ${winner.gaugePicks.exactText} into Gauge to draw fresh replacements.`);
          math.costBreakdown = winner.gaugePicks.costBreakdown;
        }
        break;
      }
      default:
        exactPlay = headline;
        why = `Best 3-turn positional and resource balance at Range ${dist}.`;
    }

    return finish({ action: act, exec, headline, exactPlay, why, reasons, breakpoints, soleCopyAlert, alternatives, math });
  }

  return finish({
    action: { type: 'prepare' },
    exec: { kind: 'turn_prepare' },
    headline: 'Prepare (+1 card, keep draw)',
    exactPlay: 'Choose Prepare to draw 2 total cards this turn',
    why: `Safe option at Range ${dist} to add hand flexibility.`,
    reasons: [`No other legal action outscores drawing cards safely at Range ${dist}.`],
    alternatives: [{ label: 'Prepare (+1 card, keep draw)', score: 0, delta: 0, isBest: true }],
    math: { planSummary: `Fallback safe neutral action at Range ${dist}.` },
  });
}

// Unified full-match Coach dispatcher covering every interactive human decision mode.
function adviseCurrentDecision({ mode, meFull, oppPublic, engine = null, sel = null, pendingAiAttack = null, canExceed = false, myBoostMods = null, buildExCardFn = null, turnNumber = 0, rng = null }) {
  const m = mode || 'awaiting_action';
  const dist = Math.abs(meFull.pos - oppPublic.pos);
  const mb = myBoostMods || (engine && typeof engine.activeBoostMods === 'function'
    ? engine.activeBoostMods(meFull)
    : boostModsFromKeys((meFull.boostsInPlay || []).map(b => b && b.card ? b.card.key : b)));
  const ob = boostModsFromKeys(oppPublic.boostKeys || []);
  const boardRead = computeBoardTacticalRead({ mePublicFull: meFull, oppPublic, dist, myBoostMods: mb, oppBoostMods: ob, canExceed });
  const lethalEmergency = (meFull.life <= 8) || (oppPublic.life <= 6);
  const s = sel || {};
  const extraSig = [
    s.dir || '', s.spaces || '', s.force || '', s.need || '', s.n || '', s.cardUid || '',
    s.request ? s.request.type : '', s.forcedKey || '', s.forcedWildSwingOnly ? 1 : 0,
    s.card ? s.card.key : '', s.hideCardName ? 1 : 0, s.modeKind || '',
  ].join('|');
  const effRng = typeof rng === 'function'
    ? rng
    : makeCoachRng(coachFairSignature({ mode: m, meFull, oppPublic, turnNumber, extra: extraSig }));

  const pack = ({ contextLabel, headline, exactPlay = '', why, reasons = [], breakpoints = [], soleCopyAlert = null, alternatives = [], math = null, action = null, selection = null, exec = null }) => ({
    mode: m,
    contextLabel,
    headline,
    exactPlay,
    why,
    reasons: reasons.length ? reasons.slice(0, 3) : (why ? [why] : []),
    breakpoints,
    soleCopyAlert,
    alternatives,
    math,
    boardRead,
    action,
    selection,
    exec,
  });

  // 1. Neutral turn
  if (m === 'awaiting_action') {
    const activeReadingKey = (engine && engine._reading && engine._reading.boosterId === meFull.id) ? engine._reading.cardKey : null;
    return adviseClassicTurn({
      mePublicFull: meFull, oppPublic, canExceed, myBoostMods: mb,
      rng: effRng, turnNumber, engine, buildExCardFn, activeReadingKey,
    });
  }

  // 2. Strike & Defense card selection
  if (m === 'strike_select' || m === 'defend_select') {
    const isDefense = m === 'defend_select';
    const oppKnownStrike = (isDefense && pendingAiAttack && pendingAiAttack.faceUp && pendingAiAttack.card) ? pendingAiAttack.card : null;
    const activeReadingKey = (!isDefense && engine && engine._reading && engine._reading.boosterId === meFull.id) ? engine._reading.cardKey : null;
    const forcedUidCard = (isDefense && s.forcedUid) ? (meFull.hand || []).find(c => c.uid === s.forcedUid) : null;
    return adviseClassicStrike({
      meFull, oppPublic, isDefense, myBoostMods: mb, buildExCardFn,
      rng: effRng, turnNumber, oppKnownStrike, activeReadingKey,
      forcedWildSwingOnly: !!(isDefense && s.forcedWildSwingOnly),
      forcedKey: (isDefense && s.forcedKey) || (forcedUidCard && forcedUidCard.key) || null,
    });
  }

  // 3. Opening Mulligan
  if (m === 'mulligan_select') {
    const hand = meFull.hand || [];
    const setAsideUids = chooseMulliganSetAside(hand, effRng, 0, meFull.characterKey);
    const setAsideSet = new Set(setAsideUids);
    const setAsideCards = hand.filter(c => setAsideSet.has(c.uid));
    const keepCards = hand.filter(c => !setAsideSet.has(c.uid));
    const char = CHARACTERS[meFull.characterKey] || {};
    const scored = hand.map(c => ({
      card: c,
      score: Number(scoreMulliganCard(c, meFull.characterKey, hand).toFixed(2)),
      drop: setAsideSet.has(c.uid),
    })).sort((a, b) => b.score - a.score);

    const headline = setAsideCards.length > 0
      ? `Set Aside ${setAsideCards.map(c => c.name).join(', ')}`
      : `Keep All ${hand.length} Opening Cards`;
    const exactPlay = setAsideCards.length > 0
      ? `Mulligan ${setAsideCards.length}: ${setAsideCards.map(c => c.name).join(', ')} · Keep: ${keepCards.map(c => c.name).join(', ')}`
      : `Confirm Mulligan with 0 cards set aside (${keepCards.map(c => c.name).join(', ')})`;
    const reasons = [];
    if (setAsideCards.length > 0) {
      const hasHighUltra = setAsideCards.some(c => c.type === 'ultra' && (c.gaugeCost || 0) >= 2);
      if (hasHighUltra) reasons.push('Expensive Ultras sit dead in opening hands before you build Gauge—digging for early pressure is higher value.');
      else reasons.push(`${setAsideCards.map(c => c.name).join(', ')} score lowest for opening turns (below 3.5 opener threshold).`);
      reasons.push(`Keeping ${keepCards.map(c => c.name).join(', ')} preserves your strongest early spacing and free-Boost tempo.`);
    } else {
      reasons.push('All opening cards score above the keep threshold (good early stats, range coverage, or 0-Force Boosts).');
      if (char.wildSwingDeckPurge && hand.some(c => c.alwaysMiss)) {
        reasons.push('Reverse Mulligan: keeping low-impact/Block cards in hand keeps them out of your Wild Swing deck.');
      }
    }
    return pack({
      contextLabel: 'Opening Mulligan',
      headline,
      exactPlay,
      why: reasons[0],
      reasons,
      exec: { kind: 'mulligan', uids: [...setAsideUids] },
      alternatives: [
        { label: headline, score: 1, delta: 0, isBest: true },
        { label: setAsideCards.length > 0 ? 'Keep All Cards' : 'Set Aside Lowest Card', score: 0, delta: -1, isBest: false },
      ],
      math: {
        expectedSummary: `Mulligan keep threshold: 3.50 (max ${Math.floor(hand.length / 2)} cards set aside).`,
        costBreakdown: scored.map(x => ({
          label: `${x.drop ? 'Set Aside' : 'Keep'} ${x.card.name}`,
          note: `opener score ${x.score.toFixed(2)}`,
        })),
      },
    });
  }

  // 4. Move Setup
  if (m === 'move_setup') {
    const candidates = [];
    for (const dir of ['advance', 'retreat']) {
      const maxSp = engine && typeof engine.maxUsefulSpaces === 'function' ? engine.maxUsefulSpaces(meFull, oppPublic, dir) : 3;
      for (let sp = 1; sp <= Math.min(maxSp, 4); sp++) {
        const target = dir === 'advance' ? Math.max(1, dist - sp) : Math.min(BOARD_SIZE - 1, dist + sp);
        const spec = coachResolveMoveSpec(meFull, oppPublic, target, engine);
        if (!spec) continue;
        const pay = coachExplainForcePayment(meFull, spec.force, null, { dist, mb, lethalEmergency });
        if (!pay.affordable) continue;
        const remHand = (meFull.hand || []).filter(c => !pay.uids.includes(c.uid));
        const reachAfter = remHand.filter(c => isEffectivelyInRange(c, spec.targetRange, mb, meFull.characterKey, meFull.exceeded)).length;
        const oppExAfter = exactUnseenExProbability(oppPublic, spec.targetRange, ob);
        const val = reachAfter * 1.6 - oppExAfter * 1.4 - pay.items.reduce((a, b) => a + b.cost, 0) * 0.65;
        candidates.push({ spec, pay, reachAfter, oppExAfter, val, label: `${dir === 'advance' ? 'Advance' : 'Retreat'} ${spec.spaces} → Range ${spec.targetRange} (${spec.force}F)` });
      }
    }
    candidates.sort((a, b) => b.val - a.val);
    if (!candidates.length) {
      return pack({
        contextLabel: 'Move Setup',
        headline: 'Cancel Move (Cannot Afford)',
        exactPlay: 'Back out to main actions—no legal paid move is affordable',
        why: 'You do not have enough Force to pay for a useful Move right now.',
        exec: { kind: 'cancel_to_action' },
      });
    }
    const best = candidates[0];
    const dirWord = best.spec.dir === 'advance' ? 'Advance' : 'Retreat';
    return pack({
      contextLabel: 'Move Setup',
      headline: `${dirWord} ${best.spec.spaces} (to Range ${best.spec.targetRange})`,
      exactPlay: `${dirWord} ${best.spec.spaces} · Pay ${best.spec.force} Force: ${best.pay.exactText}`,
      why: `Reaching Range ${best.spec.targetRange} keeps ${best.reachAfter} live attack${best.reachAfter === 1 ? '' : 's'} in hand while holding opponent EX risk at ${Math.round(best.oppExAfter * 100)}%.`,
      exec: { kind: 'turn_move', dir: best.spec.dir, spaces: best.spec.spaces, force: best.spec.force, forceUids: best.pay ? best.pay.uids : [] },
      reasons: [
        `Range ${best.spec.targetRange} gives ${best.reachAfter} remaining in-range attack${best.reachAfter === 1 ? '' : 's'} after paying Force.`,
        `Pay ${best.spec.force} Force using ${best.pay.exactText} (${best.pay.items[0] ? best.pay.items[0].why : 'lowest cost'}).`,
      ],
      alternatives: candidates.slice(0, 3).map((c, idx) => ({
        label: c.label,
        score: Number(c.val.toFixed(2)),
        delta: idx === 0 ? 0 : Number((c.val - best.val).toFixed(2)),
        isBest: idx === 0,
      })),
      math: { costBreakdown: best.pay.costBreakdown },
    });
  }

  // 5. Force Payment Pickers (Move / Boost / Character Action / Set-Time Option)
  if (m === 'move_force_select' || m === 'boost_force_select' || m === 'action_force_select' || m === 'set_time_option_force_select') {
    const need = m === 'move_force_select' ? (s.force || 0) : (s.need || 0);
    const exclude = m === 'boost_force_select' && s.cardUid ? [s.cardUid] : null;
    const pay = coachExplainForcePayment(meFull, need, exclude, { dist, mb, lethalEmergency });
    const labelMap = {
      move_force_select: 'Move Force Payment',
      boost_force_select: 'Boost Force Payment',
      action_force_select: s.discardOppBoostUid ? 'Discard Boost Force Payment' : 'Action Force Payment',
      set_time_option_force_select: 'Innate Force Payment',
    };
    if (!pay.affordable) {
      return pack({
        contextLabel: labelMap[m],
        headline: 'Cancel (Insufficient Force)',
        exactPlay: `Need ${need} Force, but available cards cannot cover it`,
        why: `You cannot pay ${need} Force cleanly; cancel and choose another action.`,
        exec: { kind: m === 'set_time_option_force_select' ? 'set_time_force_skip' : 'cancel_to_action' },
      });
    }
    const forceExecKind = m === 'move_force_select' ? 'move_force'
      : (m === 'boost_force_select' ? 'boost_force'
      : (m === 'action_force_select' ? 'action_force' : 'set_time_force'));
    return pack({
      contextLabel: labelMap[m],
      headline: `Pay ${need} Force: ${pay.exactText}`,
      exactPlay: `Select ${pay.exactText}${pay.overpay > 0 ? ` (${pay.totalForce}F total, minimal overpay)` : ` (exact ${need} Force)`}`,
      why: `${pay.exactText} minimizes lost hand equity (${pay.items[0] ? pay.items[0].why : 'lowest cost'}).`,
      exec: { kind: forceExecKind, uids: [...pay.uids] },
      reasons: [
        `Lowest Marginal Retention Value combination: ${pay.items.map(it => `${it.tag} (${it.why})`).join('; ')}.`,
        `Protects your live Range ${dist} attacks, sole-copy cornerstones, and Exceed Gauge reserve.`,
      ],
      alternatives: [{ label: `Pay ${pay.exactText}`, score: Number((-pay.items.reduce((a, b) => a + b.cost, 0)).toFixed(2)), delta: 0, isBest: true }],
      math: {
        expectedSummary: `Target: ${need} Force · Paid: ${pay.totalForce} Force · Retention loss: ${pay.items.reduce((a, b) => a + b.cost, 0).toFixed(2)}`,
        costBreakdown: pay.costBreakdown,
      },
    });
  }

  // 6. Optional Bonus Force Spend on Boost (e.g. Winter Mantis)
  if (m === 'boost_bonus_force_select') {
    const maxF = s.bonusMax || 0;
    const minF = s.bonusMin || 1;
    const availForce = [...(meFull.hand || []), ...(meFull.gauge || [])]
      .filter(c => c.uid !== s.cardUid)
      .reduce((acc, c) => acc + (c.type === 'ultra' && (meFull.hand || []).includes(c) ? 2 : 1), 0);
    const wantSpend = (meFull.hand || []).length <= 4 ? Math.min(maxF, Math.max(minF, availForce >= 2 ? 2 : 1)) : Math.min(maxF, 1);
    const pay = coachExplainForcePayment(meFull, wantSpend, s.cardUid ? [s.cardUid] : null, { dist, mb, lethalEmergency });
    if (wantSpend > 0 && pay.affordable) {
      return pack({
        contextLabel: 'Optional Boost Force',
        headline: `Spend ${wantSpend} Force: ${pay.exactText}`,
        exactPlay: `Select ${pay.exactText} to trigger the extra Boost bonus`,
        why: `Spending ${wantSpend} Force converts disposable cards into push/draw value.`,
        exec: { kind: 'boost_bonus_force', uids: [...pay.uids] },
        reasons: [
          `Spending ${pay.exactText} (${pay.items[0] ? pay.items[0].why : 'lowest loss'}) gains card draw and board space.`,
        ],
        math: { costBreakdown: pay.costBreakdown },
      });
    }
    return pack({
      contextLabel: 'Optional Boost Force',
      headline: 'Spend 0 Force (Skip Bonus)',
      exactPlay: 'Confirm with 0 extra Force spent',
      why: 'Preserving your hand cards is safer than paying extra Force here.',
      exec: { kind: 'boost_bonus_force', uids: [] },
    });
  }

  // 7. Boost Card Selection
  if (m === 'boost_select') {
    const cands = buildBoostCandidates(meFull, dist, oppPublic, mb, meFull.hand || [])
      .map(b => {
        const card = (meFull.hand || []).find(c => c.uid === b.uid);
        if (!card) return null;
        const need = engine && typeof engine.cardBoostForce === 'function' ? engine.cardBoostForce(card) : ((card.boost && card.boost.force) || 0);
        const pay = coachExplainForcePayment(meFull, need, [card.uid], { dist, mb, lethalEmergency });
        if (!pay.affordable) return null;
        return { card, need, pay, score: b.score || 0 };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score);
    if (!cands.length) {
      return pack({
        contextLabel: 'Boost Selection',
        headline: 'Cancel Boost (No Good Target)',
        exactPlay: 'Back out to Turn Actions—no affordable high-value Boost in hand',
        why: 'None of your hand cards have a profitable affordable Boost in this position.',
        exec: { kind: 'cancel_to_action' },
      });
    }
    const top = cands[0];
    return pack({
      contextLabel: 'Boost Selection',
      headline: `Boost ${top.card.name}`,
      exactPlay: top.need > 0 ? `Play ${top.card.name} [Hand] · Pay ${top.need} Force: ${top.pay.exactText}` : `Play ${top.card.name} [Hand] (0 Force)`,
      why: `${top.card.name} is your highest-value Boost at Range ${dist}${top.card.boostText ? ` (${top.card.boostText})` : ''}.`,
      exec: { kind: 'turn_boost', cardUid: top.card.uid, need: top.need, forceUids: top.pay ? [...top.pay.uids] : [] },
      reasons: [
        `${top.card.name} scores highest (${top.score.toFixed(2)}) among your legal Boost options at Range ${dist}.`,
        top.need > 0 ? `Pay ${top.need} Force with ${top.pay.exactText} to protect key attacks.` : 'Costs 0 Force, keeping the rest of your hand intact.',
      ],
      alternatives: cands.slice(0, 3).map((c, idx) => ({
        label: `Boost ${c.card.name}`,
        score: Number(c.score.toFixed(2)),
        delta: idx === 0 ? 0 : Number((c.score - top.score).toFixed(2)),
        isBest: idx === 0,
      })),
      math: { costBreakdown: top.pay.costBreakdown },
    });
  }

  // 8. Change Cards Setup & Card Picker
  if (m === 'changecards_setup' || m === 'changecards_select') {
    const poolSize = (meFull.hand || []).length + (meFull.gauge || []).length;
    const targetN = m === 'changecards_select'
      ? Math.max(1, Math.min(s.n || 1, poolSize))
      : Math.max(1, Math.min(poolSize, Math.min(3, (meFull.hand || []).filter(c => !isEffectivelyInRange(c, dist, mb, meFull.characterKey, meFull.exceeded)).length || 1)));
    const picks = coachPickLowestCostCards(meFull, targetN, { pool: 'hand_and_gauge', dist, mb, lethalEmergency });
    const char = CHARACTERS[meFull.characterKey];
    const spentGauge = picks.items.some(it => it.zone === 'gauge');
    const bonusDraw = (spentGauge && char && typeof char.changeCardsForceBonus === 'function') ? (char.changeCardsForceBonus(meFull) || 0) : 0;
    const projDraw = picks.totalForce + bonusDraw;
    return pack({
      contextLabel: m === 'changecards_setup' ? 'Change Cards Count' : 'Change Cards Selection',
      headline: m === 'changecards_setup' ? `Change ${targetN} Card${targetN === 1 ? '' : 's'} (Draw ${projDraw})` : `Discard: ${picks.exactText}`,
      exactPlay: `Spend ${targetN}: ${picks.exactText} → draw ${projDraw} card${projDraw === 1 ? '' : 's'}`,
      why: `Pitching ${picks.exactText} sheds your lowest-impact cards at Range ${dist} for ${projDraw} fresh draw${projDraw === 1 ? '' : 's'}.`,
      exec: { kind: 'turn_changecards', uids: [...picks.uids] },
      reasons: [
        `Lowest retention loss cards: ${picks.items.map(it => `${it.tag} (${it.why})`).join('; ')}.`,
        `Keeps your best Range ${dist} answers while cycling dead cards.`,
      ],
      math: { expectedSummary: `Spending ${targetN} card${targetN === 1 ? '' : 's'} yields ${projDraw} drawn card${projDraw === 1 ? '' : 's'}.`, costBreakdown: picks.costBreakdown },
    });
  }

  // 9. Discard to Hand Limit
  if (m === 'discard_to_seven') {
    const maxHand = engine && typeof engine.getMaxHandSize === 'function' ? engine.getMaxHandSize(meFull.characterKey) : 7;
    const over = Math.max(1, (meFull.hand || []).length - maxHand);
    const picks = coachPickLowestCostCards(meFull, over, { pool: 'hand_only', dist, mb, lethalEmergency });
    return pack({
      contextLabel: 'Hand-Limit Discard',
      headline: `Discard ${picks.exactText}`,
      exactPlay: `Discard ${over} card${over === 1 ? '' : 's'} to reach ${maxHand}: ${picks.exactText}`,
      why: `${picks.exactText} has the lowest marginal retention value at Range ${dist}.`,
      exec: { kind: 'discard_to_seven', uids: [...picks.uids] },
      reasons: [
        `${picks.items.map(it => `${it.name} (${it.why})`).join('; ')}.`,
        `Preserves your highest-value Range ${dist} attacks and sole-copy cornerstones.`,
      ],
      math: { costBreakdown: picks.costBreakdown },
    });
  }

  // 10. Range Discard Choice (Flying Power Bomb)
  if (m === 'range_discard_choice') {
    const matches = Array.isArray(s.matchingCards) ? s.matchingCards : [];
    const scored = matches.map(c => ({
      card: c,
      cost: computeForceDiscardCost(c, { player: meFull, zone: 'hand', dist, lethalEmergency }),
    })).sort((a, b) => a.cost - b.cost);
    const pick = scored[0];
    if (!pick) {
      return pack({ contextLabel: 'Forced Discard', headline: 'Confirm Discard', why: 'Pick any highlighted matching card.' });
    }
    return pack({
      contextLabel: `Forced Discard (Range ${s.namedRange || '?'})`,
      headline: `Discard ${pick.card.name}`,
      exactPlay: `Discard ${pick.card.name} [Hand]`,
      why: `${pick.card.name} is the lowest-cost loss among your cards that include Range ${s.namedRange || '?'}.`,
      exec: { kind: 'range_discard', uid: pick.card.uid },
      reasons: [
        `Retention cost ${pick.cost.toFixed(2)} — cheaper to lose than keeping ${scored[1] ? scored[1].card.name : 'your other options'}.`,
      ],
      math: {
        costBreakdown: scored.map(x => ({ label: `${x.card.name} [Hand]`, note: `retention cost ${x.cost.toFixed(2)}` })),
      },
    });
  }

  // 11. Hand-to-Gauge Selection (M. Bison / Exceed / Giovanna Boost)
  if (m === 'action_gauge_select') {
    const exclude = Array.isArray(s.excludeUids) ? s.excludeUids : [];
    const avail = (meFull.hand || []).filter(c => !exclude.includes(c.uid));
    const maxN = Math.min(s.max || 1, avail.length);
    const isOptional = s.modeKind === 'exceed_hand_to_gauge' || s.modeKind === 'boost_hand_to_gauge';
    if (maxN === 0) {
      return pack({ contextLabel: 'Hand to Gauge', headline: 'Skip', exactPlay: 'No eligible cards to move to Gauge', why: 'No cards available.', exec: { kind: 'action_gauge', skip: true, uids: [] } });
    }
    const picks = coachPickLowestCostCards(meFull, maxN, { pool: 'hand_only', excludeUids: exclude, dist, mb, lethalEmergency });
    const topCost = picks.items[0] ? picks.items[0].cost : 9;
    if (isOptional && avail.length <= 2 && topCost > 2.2) {
      return pack({
        contextLabel: 'Hand to Gauge',
        headline: 'Skip (Keep Hand Cards)',
        exactPlay: 'Click Skip to preserve your small hand',
        why: `With only ${avail.length} cards in hand, keeping your threats beats converting one into Gauge.`,
        exec: { kind: 'action_gauge', skip: true, uids: [] },
      });
    }
    return pack({
      contextLabel: 'Hand to Gauge',
      headline: `Add to Gauge: ${picks.exactText}`,
      exactPlay: `Select ${picks.exactText}${isOptional ? ' (or Skip if saving hand)' : ' to gain Gauge and draw replacements'}`,
      why: `${picks.exactText} is the lowest-impact card to convert into Gauge right now.`,
      exec: { kind: 'action_gauge', skip: false, uids: [...picks.uids] },
      reasons: [
        `${picks.items.map(it => `${it.name} (${it.why})`).join('; ')}.`,
        'Builds Gauge toward Exceed / Ultras while keeping your best Range threats in hand.',
      ],
      math: { costBreakdown: picks.costBreakdown },
    });
  }

  // 12. Critical Choice (strictly blind when hideCardName is true!)
  if (m === 'critical_choice') {
    const isBlind = !!s.hideCardName;
    const card = isBlind ? null : s.card;
    const char = CHARACTERS[meFull.characterKey] || {};
    const exceedCost = char.exceedCost != null ? char.exceedCost : 2;
    const gCount = (meFull.gauge || []).length;
    if (isBlind) {
      const hasBlindCritBonus = typeof char.wildSwingCriticalStatMods === 'function';
      const canSpareGauge = meFull.exceeded || gCount > exceedCost || lethalEmergency;
      const shouldPay = hasBlindCritBonus && canSpareGauge;
      return pack({
        contextLabel: 'Critical Choice (Blind Wild Swing)',
        headline: shouldPay ? 'Pay 1 Gauge for Critical' : 'Decline Critical (Save Gauge)',
        exactPlay: shouldPay ? 'Spend 1 Gauge to trigger Wild Swing Critical bonus' : 'Do not spend Gauge on an unknown Wild Swing',
        why: shouldPay
          ? 'Your fighter grants a guaranteed Critical bonus on Wild Swings and your Gauge can afford it.'
          : 'Blind Wild Swing Criticals risk wasting 1 Gauge on a card with weak or irrelevant Critical text.',
        exec: { kind: 'critical', pay: !!shouldPay },
        reasons: [
          `Gauge available: ${gCount}${!meFull.exceeded ? ` (Exceed costs ${exceedCost})` : ' (already Exceeded)'}.`,
          shouldPay ? 'Guaranteed Wild Swing Critical stats justify 1 Gauge here.' : 'Save Gauge for known Criticals, Exceed, or Ultras.',
        ],
      });
    }
    const pay = chooseCriticalPayment({
      card, rng: effRng, randomness: 0,
      ownerCharacterKey: meFull.characterKey, dist, fromWildSwing: false,
      oppPublic, myBoostMods: mb, myExceeded: !!meFull.exceeded,
      myGaugeCount: gCount, myPos: meFull.pos, myLife: meFull.life, oppLife: oppPublic.life,
      iInitiated: engine ? engine.active === meFull.id : true,
    });
    const critDesc = (card && card.criticalText) ? card.criticalText : 'card Critical effect';
    return pack({
      contextLabel: 'Critical Choice',
      headline: pay ? `Pay 1 Gauge for Critical (${card ? card.name : 'Attack'})` : `Decline Critical (Save Gauge)`,
      exactPlay: pay ? `Spend 1 Gauge to activate: ${critDesc}` : `Keep all ${gCount} Gauge and resolve ${card ? card.name : 'attack'} normally`,
      why: pay
        ? `Activating Critical (${critDesc}) swings the expected exchange enough to justify 1 Gauge.`
        : `Saving 1 Gauge (${gCount} available${!meFull.exceeded ? `, Exceed costs ${exceedCost}` : ''}) outvalues this Critical bonus here.`,
      exec: { kind: 'critical', pay: !!pay },
      reasons: [
        `Effect: ${critDesc}.`,
        pay
          ? `Expected exchange gain exceeds Gauge reserve cost (Gauge ${gCount} → ${Math.max(0, gCount - 1)}).`
          : `Holding Gauge preserves ${!meFull.exceeded && gCount <= exceedCost ? 'your Exceed threshold' : 'Ultra/Cancel flexibility'}.`,
      ],
      alternatives: [
        { label: pay ? 'Pay 1 Gauge (Critical)' : 'Decline Critical', score: 1, delta: 0, isBest: true },
        { label: pay ? 'Decline Critical' : 'Pay 1 Gauge (Critical)', score: 0, delta: -1, isBest: false },
      ],
    });
  }

  // 13. Cancel Choice (1 Gauge extra action)
  if (m === 'cancel_choice') {
    const gCount = (meFull.gauge || []).length;
    const char = CHARACTERS[meFull.characterKey] || {};
    const exceedCost = char.exceedCost != null ? char.exceedCost : 2;
    const fakeBoost = { name: s.cardName || 'Boost', boost: { cancelable: true } };
    const should = shouldAICancel({ player: meFull, oppPublic, boostCard: fakeBoost, dist, myBoostMods: mb, rng: effRng });
    const nextAction = should ? adviseClassicTurn({ mePublicFull: meFull, oppPublic, canExceed: (gCount - 1) >= exceedCost && !meFull.exceeded, myBoostMods: mb, rng: effRng, turnNumber, engine, buildExCardFn }) : null;
    return pack({
      contextLabel: 'Cancel Choice (1 Gauge)',
      headline: should ? `Cancel (Spend 1 Gauge)` : 'End Turn (Save Gauge)',
      exactPlay: should
        ? `Spend 1 Gauge to Cancel${nextAction ? ` → Follow up: ${nextAction.headline}` : ' and take another action'}`
        : `Decline Cancel and keep ${gCount} Gauge`,
      why: should
        ? `Keeping initiative immediately converts your Boost into ${nextAction ? nextAction.headline : 'pressure'} before the opponent can answer.`
        : `No immediate follow-up justifies spending 1 Gauge here (${gCount} Gauge${!meFull.exceeded ? `, Exceed costs ${exceedCost}` : ''}).`,
      exec: { kind: 'cancel', wantsCancel: !!should },
      reasons: should
        ? [
            `Converts your active Boost immediately without passing the turn.`,
            nextAction ? `Recommended follow-up after Cancel: ${nextAction.headline}.` : `Leaves ${Math.max(0, gCount - 1)} Gauge remaining.`,
          ]
        : [
            `Conserves Gauge (${gCount} available${!meFull.exceeded ? ` vs Exceed cost ${exceedCost}` : ''}).`,
            `Hand reach at Range ${dist}: ${boardRead.inRangeCount}/${(meFull.hand || []).length} cards.`,
          ],
    });
  }

  // 14. Face-Up Choice (Sagat / Happy Chaos)
  if (m === 'face_up_choice') {
    const card = s.card;
    const iInitiated = engine ? engine.active === meFull.id : true;
    const wants = chooseFaceUp({
      card, rng: effRng, randomness: 0, myPos: meFull.pos, oppPublic, myBoostMods: mb,
      myExceeded: !!meFull.exceeded, myCharacterKey: meFull.characterKey,
      myGaugeCount: (meFull.gauge || []).length, myLife: meFull.life, iInitiated,
    });
    return pack({
      contextLabel: 'Face-Up Strike Choice',
      headline: wants ? `Set ${card ? card.name : 'Attack'} Face Up` : `Set ${card ? card.name : 'Attack'} Face Down`,
      exactPlay: wants ? 'Reveal attack face up for bonus stats' : 'Keep attack hidden face down',
      why: wants
        ? (iInitiated ? 'Even if opponent sees the card, the Face-Up stat bonus beats their worst-case counter.' : 'As defender, the attacker is already locked in—Face-Up stats are pure free value!')
        : 'Keeping your card hidden avoids giving the defender a free perfect counter.',
      exec: { kind: 'face_up', wantsFaceUp: !!wants },
    });
  }

  // 15. Set-Time Option Choice (Season 5 Innates)
  if (m === 'set_time_option_choice') {
    const iInitiated = engine ? engine.active === meFull.id : true;
    const dec = typeof shouldPaySetTimeOption === 'function'
      ? shouldPaySetTimeOption({ player: meFull, oppPublic, card: s.card, isInitiator: iInitiated, boostMods: mb, rng: effRng })
      : { pay: false };
    const wants = !!(dec && dec.pay);
    const forceNeed = (s.cost && s.cost.force) || 0;
    const payPlan = wants && forceNeed > 0 ? coachExplainForcePayment(meFull, forceNeed, null, { dist, mb, lethalEmergency }) : null;
    return pack({
      contextLabel: 'Set-Time Innate Option',
      headline: wants ? `Activate Innate Option` : 'Decline Innate Option',
      exactPlay: wants
        ? `Pay to trigger: ${s.text || 'Innate bonus'}${payPlan && payPlan.exactText ? ` · Pay: ${payPlan.exactText}` : ''}`
        : 'Skip payment and resolve the Strike normally',
      why: wants
        ? `The bonus (${s.text || 'Innate'}) improves this Strike's expected exchange beyond its resource cost.`
        : 'Saving your Gauge/Force outweighs the marginal gain on this Strike.',
      exec: { kind: 'set_time_option', accept: wants, choiceKey: dec && dec.choiceKey ? dec.choiceKey : null, forceUids: payPlan ? [...payPlan.uids] : [] },
      math: payPlan ? { costBreakdown: payPlan.costBreakdown } : null,
    });
  }

  // 16. Overdrive Choice
  if (m === 'overdrive_choice') {
    const opts = Array.isArray(s.options) ? s.options : [];
    const chosenKey = opts.length && typeof chooseOverdriveOption === 'function'
      ? chooseOverdriveOption({ options: opts, me: meFull, oppPublic, engine, rng: effRng, randomness: 0 })
      : (opts[0] && opts[0].key);
    const chosenOpt = opts.find(o => o.key === chosenKey) || opts[0];
    return pack({
      contextLabel: 'Overdrive Trigger',
      headline: chosenOpt ? `Choose: ${chosenOpt.label}` : 'Resolve Overdrive',
      exactPlay: chosenOpt ? chosenOpt.label : 'Pick available Overdrive option',
      why: `Best Overdrive effect for your current Range ${dist}, hand (${(meFull.hand || []).length}), and life (${meFull.life} vs ${oppPublic.life}).`,
      exec: chosenOpt ? { kind: 'overdrive', key: chosenOpt.key } : null,
    });
  }

  // 17. May Strike / Exceed Follow-Up Choices
  if (m === 'may_strike_choice' || m === 'char_exceed_strike_choice') {
    const strikeAdvice = adviseClassicStrike({
      meFull, oppPublic, isDefense: false, myBoostMods: mb,
      buildExCardFn, rng: effRng, turnNumber,
    });
    const bestEv = strikeAdvice.math && strikeAdvice.alternatives && strikeAdvice.alternatives[0] ? strikeAdvice.alternatives[0].score : 0;
    const freeCrit = !!(s.freeCritical);
    const shouldStrike = freeCrit || bestEv > 0.35 || boardRead.inRangeCount >= 2;
    return pack({
      contextLabel: 'Optional Follow-Up Strike',
      headline: shouldStrike ? `Take Strike · ${strikeAdvice.headline}` : 'Decline Strike (Save Turn)',
      exactPlay: shouldStrike
        ? `Click Strike${freeCrit ? ' (Free Critical!)' : ''} → ${strikeAdvice.exactPlay}`
        : 'Decline the optional Strike and keep your hand/position',
      why: shouldStrike
        ? `Striking now with ${strikeAdvice.headline} yields a positive exchange (EV ${bestEv >= 0 ? '+' : ''}${bestEv.toFixed(2)})${freeCrit ? ' with free Critical' : ''}.`
        : `Range ${dist} favors declining the Strike (best EV ${bestEv.toFixed(2)}) rather than forcing a weak exchange.`,
      exec: { kind: m === 'char_exceed_strike_choice' ? 'char_exceed_strike' : 'may_strike', wantsStrike: shouldStrike, strikeSelection: shouldStrike ? strikeAdvice.selection : null },
      reasons: shouldStrike ? strikeAdvice.reasons : [`Only ${boardRead.inRangeCount} in-range option${boardRead.inRangeCount === 1 ? '' : 's'} at Range ${dist}.`],
      math: strikeAdvice.math,
    });
  }

  if (m === 'char_exceed_action_choice') {
    const sc = scoreCharacterAction(meFull.characterKey, {
      mePublicFull: meFull, oppPublic, dist,
      life: meFull.life, maxLife: meFull.maxLife || 30,
      oppLife: oppPublic.life, oppMaxLife: oppPublic.maxLife || 30,
      handCount: (meFull.hand || []).length, inRangeCount: boardRead.inRangeCount, boostMods: mb,
    });
    const take = sc > 0;
    return pack({
      contextLabel: 'Exceed Bonus Action',
      headline: take ? 'Take Immediate Character Action' : 'Skip Bonus Action',
      exactPlay: take ? 'Accept immediate character action now' : 'Decline and end turn normally',
      why: take ? 'Taking the immediate action generates free Gauge/hand cycle immediately after Exceeding.' : 'Your current hand is better kept intact than cycled right now.',
      exec: { kind: 'char_exceed_action', take },
    });
  }

  // 18. Retreat After Boost (Chun-Li)
  if (m === 'retreat_after_boost_choice') {
    const stayD = dist, retD = Math.min(BOARD_SIZE - 1, dist + 1);
    const ctx = { hand: meFull.hand, boostMods: mb, characterKey: meFull.characterKey, myExceeded: !!meFull.exceeded, oppPublic, oppBoostMods: ob, oppHandSample: sampleOpponentHand(oppPublic, effRng) };
    const stayScore = graspPositionScore(ctx, stayD);
    const retScore = graspPositionScore(ctx, retD);
    const wants = retD !== stayD && retScore >= stayScore;
    return pack({
      contextLabel: 'Post-Boost Retreat',
      headline: wants ? `Retreat 1 (to Range ${retD})` : `Stay at Range ${stayD}`,
      exactPlay: wants ? `Click Retreat 1 → moves to Range ${retD}` : `Click Stay at Range ${stayD}`,
      why: wants
        ? `Range ${retD} gives a better net hand-reach advantage than Range ${stayD}.`
        : `Staying at Range ${stayD} keeps more of your hand in range for your next exchange.`,
      exec: { kind: 'retreat_after_boost', wantsRetreat: wants },
    });
  }

  // 19. Naming Prompts (Block / Focus Reading / Flying Power Bomb)
  if (m === 'name_choice') {
    const pool = Array.isArray(s.namePool) ? s.namePool : [];
    const scored = pool.map(k => ({
      key: k,
      name: cardNameForKey(k),
      score: scoreNamedCardKey(k, oppPublic.characterKey, oppPublic, dist),
    })).sort((a, b) => b.score - a.score);
    const best = scored[0];
    return pack({
      contextLabel: 'Name a Card',
      headline: best ? `Name ${best.name}` : 'Name Top Threat',
      exactPlay: best ? `Select ${best.name}` : 'Select highest-probability opponent card',
      why: best
        ? `${best.name} has the highest threat & unseen probability weight in ${oppPublic.name || 'opponent'}'s Range ${dist} pool.`
        : 'Pick the opponent card with the most unseen copies.',
      exec: best ? { kind: 'name_card', key: best.key } : null,
      alternatives: scored.slice(0, 3).map((x, idx) => ({
        label: x.name,
        score: Number(x.score.toFixed(2)),
        delta: idx === 0 ? 0 : Number((x.score - best.score).toFixed(2)),
        isBest: idx === 0,
      })),
    });
  }

  if (m === 'name_range_choice') {
    const oppUnseen = unseenCardsOf(oppPublic);
    const counts = [];
    for (let r = 1; r <= 8; r++) {
      const hits = oppUnseen.filter(c => c.range && r >= c.range[0] && r <= c.range[1]).length;
      counts.push({ r, hits });
    }
    counts.sort((a, b) => b.hits - a.hits || Math.abs(a.r - dist) - Math.abs(b.r - dist));
    const best = counts[0];
    return pack({
      contextLabel: 'Name a Range',
      headline: `Name Range ${best.r}`,
      exactPlay: `Set Range to ${best.r} and confirm`,
      why: `Range ${best.r} matches ${best.hits} unseen cards in opponent's remaining pool — maximizing discard odds.`,
      exec: { kind: 'name_range', range: best.r },
      alternatives: counts.slice(0, 3).map((c, idx) => ({
        label: `Range ${c.r} (${c.hits} unseen)`,
        score: c.hits,
        delta: idx === 0 ? 0 : (c.hits - best.hits),
        isBest: idx === 0,
      })),
    });
  }

  // 20. Boost Target / Push-Pull / Direction / Special Move 1 / Eddie Space
  if (m === 'boost_target_choice') {
    const targets = Array.isArray(s.boostTargets) ? s.boostTargets : [];
    const scored = targets.map(t => {
      const oppEntry = (engine && engine.P ? engine.P(engine.other(meFull.id)).boostsInPlay : []).find(b => b.card && b.card.uid === t.uid);
      const val = t.owner === 'self' ? -5 : (oppEntry ? scoreBoostCard(oppEntry.card) + 2 : 2);
      return { t, val };
    }).sort((a, b) => b.val - a.val);
    const best = scored[0];
    return pack({
      contextLabel: 'Discard Boost Target',
      headline: best ? `Discard ${best.t.name}` : 'Discard Opponent Boost',
      exactPlay: best ? `Target ${best.t.name}` : 'Pick the strongest enemy Boost',
      why: best ? `Removing ${best.t.name} strips the highest ongoing value from the opponent.` : 'Remove the opponent boost with the strongest active modifier.',
      exec: best ? { kind: 'boost_target', uid: best.t.uid } : null,
    });
  }

  if (m === 'push_pull_choice' || m === 'move_direction_choice' || m === 'special_move1') {
    const amt = s.amount || (m === 'push_pull_choice' ? 2 : 1);
    const isPushPull = m === 'push_pull_choice';
    const optLabels = isPushPull
      ? [{ key: 'push', label: `Push ${amt}`, nextDist: Math.min(BOARD_SIZE - 1, dist + amt) }, { key: 'pull', label: `Pull ${amt}`, nextDist: Math.max(1, dist - amt) }]
      : [
          { key: 'advance', label: `Advance ${amt}`, nextDist: Math.max(1, dist - amt) },
          { key: 'retreat', label: `Retreat ${amt}`, nextDist: Math.min(BOARD_SIZE - 1, dist + amt) },
          ...(s.optional ? [{ key: 'stay', label: 'Stay Put', nextDist: dist }] : []),
        ];
    const ctx = { hand: meFull.hand, boostMods: mb, characterKey: meFull.characterKey, myExceeded: !!meFull.exceeded, oppPublic, oppBoostMods: ob, oppHandSample: sampleOpponentHand(oppPublic, effRng) };
    const scored = optLabels.map(o => ({ ...o, score: graspPositionScore(ctx, o.nextDist) })).sort((a, b) => b.score - a.score);
    const best = scored[0];
    const reach = (meFull.hand || []).filter(c => isEffectivelyInRange(c, best.nextDist, mb, meFull.characterKey, meFull.exceeded)).length;
    const dirExecKind = isPushPull ? 'push_pull' : (m === 'special_move1' ? 'special_move1' : 'move_direction');
    return pack({
      contextLabel: isPushPull ? 'Push or Pull' : 'Movement Direction',
      headline: `${best.label} (to Range ${best.nextDist})`,
      exactPlay: `Choose ${best.label}`,
      why: `Landing at Range ${best.nextDist} puts ${reach}/${(meFull.hand || []).length} of your hand in range while minimizing opponent reach.`,
      exec: { kind: dirExecKind, dir: best.key },
      alternatives: scored.map((o, idx) => ({
        label: `${o.label} (Range ${o.nextDist})`,
        score: Number(o.score.toFixed(2)),
        delta: idx === 0 ? 0 : Number((o.score - best.score).toFixed(2)),
        isBest: idx === 0,
      })),
    });
  }

  if (m === 'eddie_space_choice' || m === 'place_eddie_choice') {
    const spaces = (s.request && s.request.spaces) || s.spaces || [];
    const reqObj = s.request || { spaces, opponentPos: oppPublic.pos, selfPos: meFull.pos, handRanges: (meFull.hand || []).filter(c => c.type !== 'normal' && c.range).map(c => c.range) };
    const bestSpace = chooseEddieSpace({ ...reqObj, rng: effRng, randomness: 0 });
    const distFromOpp = bestSpace != null ? Math.abs(bestSpace - oppPublic.pos) : dist;
    return pack({
      contextLabel: 'Place Eddie',
      headline: `Place Eddie on Space ${bestSpace != null ? bestSpace + 1 : '?'}`,
      exactPlay: `Click board Space ${bestSpace != null ? bestSpace + 1 : '?'} (Range ${distFromOpp} from opponent)`,
      why: `Space ${bestSpace != null ? bestSpace + 1 : '?'} puts Eddie at Range ${distFromOpp}, maximizing your Special/Ultra coverage.`,
      exec: bestSpace != null ? { kind: m === 'place_eddie_choice' ? 'place_eddie' : 'eddie_space', pos: bestSpace } : null,
    });
  }

  // 21. Deck-Look Choice (Sickle Storm / Bang)
  if (m === 'decklook_choice') {
    const peeked = Array.isArray(s.peeked) ? s.peeked : [];
    if (!peeked.length) return pack({ contextLabel: 'Deck Peek', headline: 'Discard All', why: 'No peeked cards available.', exec: { kind: 'decklook', uid: null, mode: null } });
    if (s.drawMode) {
      const scored = peeked.map(c => ({
        card: c,
        val: computeForceDiscardCost(c, { player: meFull, zone: 'hand', dist, lethalEmergency }),
      })).sort((a, b) => b.val - a.val);
      const best = scored[0];
      return pack({
        contextLabel: 'Deck Peek (Draw 1)',
        headline: `Draw ${best.card.name}`,
        exactPlay: `Choose Draw on ${best.card.name}`,
        why: `${best.card.name} has the highest immediate value at Range ${dist} among the peeked cards.`,
        exec: { kind: 'decklook', uid: best.card.uid, mode: 'draw' },
        alternatives: scored.map((x, idx) => ({ label: `Draw ${x.card.name}`, score: Number(x.val.toFixed(2)), delta: idx === 0 ? 0 : Number((x.val - best.val).toFixed(2)), isBest: idx === 0 })),
      });
    }
    const opts = [];
    for (const c of peeked) {
      if (c.boost) {
        const bScore = scoreBoostCardContextual(c, { hand: meFull.hand || [], dist, oppBoostsInPlay: oppPublic.boostKeys || [], oppPublic, boostMods: mb, myCharacterKey: meFull.characterKey, myExceeded: !!meFull.exceeded });
        opts.push({ label: `Boost ${c.name}`, score: bScore, exact: `Click Boost on ${c.name}`, uid: c.uid, mode: 'boost' });
      }
      if (!c.alwaysMiss && isEffectivelyInRange(c, dist, mb, meFull.characterKey, meFull.exceeded)) {
        const sScore = (c.pow || 0) * 0.45 + (c.spd || 0) * 0.25;
        opts.push({ label: `Strike with ${c.name}`, score: sScore, exact: `Click Strike on ${c.name} (${coachCardStatsLine(c, mb)})`, uid: c.uid, mode: 'strike' });
      }
    }
    opts.push({ label: 'Discard All', score: 0.1, exact: 'Click Discard All (no strong peeked option)', uid: null, mode: null });
    opts.sort((a, b) => b.score - a.score);
    const best = opts[0];
    return pack({
      contextLabel: 'Deck Peek (Boost or Strike)',
      headline: best.label,
      exactPlay: best.exact,
      why: `${best.label} delivers the strongest immediate payoff from the top ${peeked.length} cards at Range ${dist}.`,
      exec: { kind: 'decklook', uid: best.uid, mode: best.mode },
      alternatives: opts.slice(0, 3).map((o, idx) => ({ label: o.label, score: Number(o.score.toFixed(2)), delta: idx === 0 ? 0 : Number((o.score - best.score).toFixed(2)), isBest: idx === 0 })),
    });
  }

  // 22. Mid-Strike Generator Yields
  const req = s.request;
  if (req && req.type) {
    const reqCtx = {
      hand: meFull.hand || [],
      gauge: meFull.gauge || [],
      dist,
      myPos: meFull.pos,
      oppPos: oppPublic.pos,
      boostMods: mb,
      characterKey: meFull.characterKey,
      myExceeded: !!meFull.exceeded,
      exceedCost: (CHARACTERS[meFull.characterKey] && CHARACTERS[meFull.characterKey].exceedCost) || 2,
      gaugeCount: (meFull.gauge || []).length,
      myLife: meFull.life,
      oppLife: oppPublic.life,
      lethalEmergency,
      cardPow: (s.resolvingCard && s.resolvingCard.pow) || null,
      oppPublic,
      oppBoostMods: ob,
      oppHandSample: sampleOpponentHand(oppPublic, effRng),
      boostsInPlay: meFull.boostsInPlay || [],
      deckCount: (meFull.deck || []).length,
      reshuffleUsed: !!meFull.reshuffleUsed,
      handCount: (meFull.hand || []).length,
      maxHandSize: engine && typeof engine.getMaxHandSize === 'function' ? engine.getMaxHandSize(meFull.characterKey) : 7,
    };
    const ans = resolveAIStrikeRequest(req, effRng, 0, reqCtx);

    if (req.type === 'block_force') {
      const k = Math.max(0, Number(ans) || 0);
      const rawDmg = Math.max(0, (req.attackerPow || 0) - (req.defenderArmBase || 0));
      const newDmg = Math.max(0, rawDmg - k * 2);
      const avoidsStun = rawDmg > (req.defenderGuard || 0) && newDmg <= (req.defenderGuard || 0);
      const avoidsLethal = rawDmg >= meFull.life && newDmg < meFull.life;
      if (k === 0) {
        return pack({
          contextLabel: 'Mid-Strike: Block Armor',
          headline: 'Spend 0 Force on Block',
          exactPlay: 'Confirm 0 Force spent (keep all hand/Gauge cards)',
          why: req.ignoreArmor
            ? "Opponent's attack ignores Armor, so spending Force adds 0 damage reduction."
            : (rawDmg <= (req.defenderGuard || 0)
                ? `Base Armor/Guard already prevents Stun (${rawDmg} dmg ≤ ${req.defenderGuard || 0} GRD)—save your cards.`
                : 'Preventing Stun/damage costs too many cards compared to preserving your hand.'),
          exec: { kind: 'mid_block_force', uids: [] },
          reasons: [
            req.ignoreArmor ? 'Opponent ignores Armor—spending Force is wasted.' : `Incoming damage after base Armor: ${rawDmg} vs Guard ${req.defenderGuard || 0}.`,
            'Saving hand cards preserves your counter-turn options.',
          ],
        });
      }
      const pay = coachExplainForcePayment(meFull, k, null, { dist, mb, lethalEmergency });
      return pack({
        contextLabel: 'Mid-Strike: Block Armor',
        headline: `Spend ${k} Force (+${k * 2} Armor)`,
        exactPlay: pay.affordable && pay.exactText ? `Pay ${k} Force: ${pay.exactText} (damage ${rawDmg} → ${newDmg})` : `Spend ${k} Force (damage ${rawDmg} → ${newDmg})`,
        why: avoidsLethal
          ? `Spending ${k} Force saves you from lethal (${rawDmg} → ${newDmg} dmg)!`
          : (avoidsStun
              ? `Spending ${k} Force drops damage to ${newDmg} (≤ ${req.defenderGuard} GRD) so Block isn't stunned and still activates.`
              : `Absorbs ${rawDmg - newDmg} damage using surplus Force.`),
        exec: { kind: 'mid_block_force', uids: pay.affordable ? [...pay.uids] : [] },
        reasons: [
          `Reduces incoming damage from ${rawDmg} to ${newDmg}${avoidsStun ? ' — prevents Stun!' : (avoidsLethal ? ' — prevents Lethal!' : '.')}`,
          pay.affordable && pay.exactText ? `Spend ${pay.exactText} (${pay.items[0] ? pay.items[0].why : 'lowest cost'}).` : `Keep your highest-value cards intact.`,
        ],
        math: {
          expectedSummary: `Attacker POW ${req.attackerPow} · Base ARM ${req.defenderArmBase} · GRD ${req.defenderGuard} · Spend ${k}F → +${k * 2} ARM`,
          costBreakdown: pay.costBreakdown,
        },
      });
    }

    if (req.type === 'grasp_move') {
      const graspDir = (ans && ans.direction) || 'retreat';
      const dirWord = graspDir === 'advance' ? 'Pull' : 'Push';
      const amt = (ans && ans.amount != null) ? ans.amount : (req.max != null ? req.max : 1);
      const nextDist = req.thenPush
        ? Math.min(BOARD_SIZE - 1, Math.max(1, dist - amt) + req.thenPush)
        : (dirWord === 'Push' ? Math.min(BOARD_SIZE - 1, dist + amt) : Math.max(1, dist - amt));
      const reach = (meFull.hand || []).filter(c => isEffectivelyInRange(c, nextDist, mb, meFull.characterKey, meFull.exceeded)).length;
      return pack({
        contextLabel: 'Mid-Strike: Push / Pull',
        headline: req.thenPush ? `${dirWord} ${amt}, then Push ${req.thenPush}` : `${dirWord} ${amt} (to Range ${nextDist})`,
        exactPlay: `Choose ${dirWord} ${amt} space${amt === 1 ? '' : 's'}`,
        why: req.thenPush
          ? `Following with Push ${req.thenPush} puts the opponent at Range ${nextDist} and pressures Edge of the Dohyo.`
          : `Ending at Range ${nextDist} puts ${reach}/${(meFull.hand || []).length} of your hand in range while reducing opponent pressure.`,
        exec: { kind: 'mid_grasp_move', amount: amt, direction: graspDir },
        reasons: [
          `Range ${nextDist} maximizes your next-turn reach (${reach} live card${reach === 1 ? '' : 's'}) minus opponent threat.`,
        ],
      });
    }

    if (req.type === 'optional_kunai_spend') {
      const k = Math.max(0, Number(ans) || 0);
      const parts = [];
      if (req.powPer && k > 0) parts.push(`+${k * req.powPer} POW`);
      if (req.rangeMaxPer && k > 0) parts.push(`+${k * req.rangeMaxPer} Max RNG`);
      if (req.grantsAdvantage && k > 0) parts.push('Advantage');
      if (req.lifeLossPer && k > 0) parts.push(`${k * req.lifeLossPer} Life Loss`);
      return pack({
        contextLabel: `Mid-Strike: ${req.cardName || 'Kunai'}`,
        headline: k > 0 ? `Spend ${k} Kunai (${parts.join(', ')})` : 'Spend 0 Kunai (Save)',
        exactPlay: `Confirm ${k} Kunai`,
        why: k > 0
          ? `Spending ${k} Kunai converts your stockpile into ${parts.join(' and ')}.`
          : 'Saving Kunai preserves future Power/Speed spikes and finishers.',
        exec: { kind: 'mid_kunai', amount: k },
      });
    }

    if (req.type === 'optional_force_spend_pow') {
      const k = Math.max(0, Number(ans) || 0);
      const powPer = req.powPerForce || 1;
      const pushPer = req.pushPerForce || 0;
      const pushNote = pushPer > 0 ? `, +${k * pushPer} Push` : '';
      const pay = k > 0 ? coachExplainForcePayment(meFull, k, null, { dist, mb, lethalEmergency }) : null;
      return pack({
        contextLabel: 'Mid-Strike: Force for Power',
        headline: k > 0 ? `Spend ${k} Force (+${k * powPer} POW${pushNote})` : 'Spend 0 Force (Keep Hand)',
        exactPlay: k > 0 && pay && pay.exactText ? `Pay ${k} Force: ${pay.exactText}` : `Confirm ${k} Force`,
        why: k > 0
          ? `Adding +${k * powPer} POW${pushNote} crosses a Lethal, Stun, or Edge of the Dohyo breakpoint.`
          : 'Extra Power does not cross a Lethal or Stun threshold here—save your cards.',
        exec: { kind: 'mid_force_pow', amount: k },
        math: pay ? { costBreakdown: pay.costBreakdown } : null,
      });
    }

    if (req.type === 'scorpion_exceed_pull_choice') {
      const doPull = !!(ans === true || (ans && Array.isArray(ans.uids) && ans.uids.length > 0));
      const pay = doPull ? coachExplainForcePayment(meFull, 1, null, { dist, mb, lethalEmergency }) : null;
      const canPay = !!(doPull && pay && pay.affordable && pay.uids && pay.uids.length > 0);
      return pack({
        contextLabel: 'Mid-Strike: Scorpion Exceed Pull',
        headline: canPay ? `Spend 1 Force to Pull ${req.pullAmount || 1}` : 'Skip Exceed Pull (Keep Hand)',
        exactPlay: canPay ? `Select ${pay.exactText || '1 Force card'} and Confirm Pull` : 'Skip Pull',
        why: canPay
          ? `Pulling brings ${req.cardName || 'your attack'} cleanly into range.`
          : 'Your attack is already in range or pulling does not convert a miss into a hit.',
        exec: { kind: 'mid_scorpion_exceed_pull', uids: canPay ? [...pay.uids] : [] },
      });
    }

    if (req.type === 'gauge_spend_scaling') {
      const amt = Math.max(0, Number(ans) || 0);
      const powNote = (amt > 0 && req.powPerGauge) ? ` (+${amt * req.powPerGauge} POW)` : '';
      return pack({
        contextLabel: `Mid-Strike: ${req.cardName || 'Gauge Spend'}`,
        headline: amt > 0 ? `Spend ${amt} Gauge (${req.effect || 'move'}${powNote})` : 'Spend 0 Gauge (Keep)',
        exactPlay: `Choose Spend ${amt} Gauge`,
        why: amt > 0
          ? `Spending ${amt} Gauge brings ${req.cardName || 'your attack'} into effective range${powNote}.`
          : 'Saving Gauge preserves your Exceed/Ultra resources.',
        exec: { kind: 'mid_gauge_spend_scaling', amount: amt },
      });
    }

    if (req.type === 'wind_enhanced_choice') {
      const wants = !!ans;
      const payoff = req.hasCritical ? 'activate Critical for free' : '+1 POW';
      return pack({
        contextLabel: 'On-Reveal: Wind-Enhanced',
        headline: wants ? `Consume Whirlwind (${payoff})` : 'Keep Whirlwind',
        exactPlay: wants ? 'Click Remove Whirlwind' : 'Click Keep Whirlwind',
        why: wants ? `Removing Whirlwind grants ${payoff}.` : 'Preserving Whirlwind keeps positioning/Tailwind pressure active.',
        exec: { kind: 'mid_wind_enhanced', wants },
      });
    }

    if (req.type === 'place_whirlwind') {
      const sp = Number.isInteger(ans) ? ans : (Array.isArray(req.validSpaces) ? req.validSpaces[0] : 0);
      return pack({
        contextLabel: `Before: ${req.cardName || 'Whirlwind'}`,
        headline: `Place Whirlwind on Space ${sp + 1}`,
        exactPlay: `Click Space ${sp + 1}`,
        why: 'Places Whirlwind along the lane where you can immediately surf Tailwind or trigger Wind-Enhanced effects.',
        exec: { kind: 'mid_place_whirlwind', space: sp },
      });
    }

    if (req.type === 'altair_consume_whirlwind') {
      const wants = !!ans;
      return pack({
        contextLabel: 'Before: Altair',
        headline: wants ? 'Consume Whirlwind (+2 POW, Ignore Guard)' : 'Keep Whirlwind',
        exactPlay: wants ? 'Click Remove Whirlwind' : 'Click Keep Whirlwind',
        why: wants ? 'Consuming Whirlwind gives +2 POW and Ignore Guard on Altair.' : 'Preserving Whirlwind keeps positioning active.',
        exec: { kind: 'mid_altair_consume_whirlwind', wants },
      });
    }

    if (req.type === 'raiden_exceed_push_choice') {
      const doPush = !!(ans === true || (ans && Array.isArray(ans.uids) && ans.uids.length > 0));
      const pay = doPush ? coachExplainForcePayment(meFull, 1, null, { dist, mb, lethalEmergency }) : null;
      const canPay = !!(doPush && pay && pay.affordable && pay.uids && pay.uids.length > 0);
      return pack({
        contextLabel: 'Mid-Strike: Raiden Exceed Push',
        headline: canPay ? `Spend 1 Force to Push ${req.pushAmount || 2}` : 'Skip Exceed Push (Keep Hand)',
        exactPlay: canPay ? `Select ${pay.exactText || '1 Force card'} and Confirm Push` : 'Skip Push',
        why: canPay
          ? 'Pushing pins the opponent at the edge or deals 2 bonus short-push Life loss.'
          : 'Save your Force for stronger follow-up pressure.',
        exec: { kind: 'mid_raiden_exceed_push', uids: canPay ? [...pay.uids] : [] },
      });
    }

    if (req.type === 'ice_ball_cleanup_boost_choice') {
      const wantsBoost = !!ans;
      return pack({
        contextLabel: 'Cleanup: Ice Ball Boost',
        headline: wantsBoost ? 'Put Ice Ball into play as Boost ([+] +2 POW)' : 'Add Ice Ball to Gauge',
        exactPlay: wantsBoost ? 'Click Put into play as Boost' : 'Click Add to Gauge',
        why: wantsBoost
          ? 'Dropping Ice Ball into play immediately activates +2 POW and Sub-Zero’s -1 SPD chill aura for your Advantage turn.'
          : 'Keeping Ice Ball in Gauge fuels Exceed or Spine Rip.',
        exec: { kind: 'mid_ice_ball_boost', wants: wantsBoost },
      });
    }

    if (req.type === 'self_move') {
      const targetSpace = Number.isInteger(ans) ? ans : (req.defaultSpace ?? req.selfPos);
      const nextDist = req.opponentPos != null ? Math.abs(targetSpace - req.opponentPos) : dist;
      const crossed = req.opponentPos != null && ((req.selfPos < req.opponentPos && targetSpace > req.opponentPos) || (req.selfPos > req.opponentPos && targetSpace < req.opponentPos));
      const modeVerb = req.mode === 'teleport' ? 'Teleport' : (req.mode === 'advance' ? 'Advance' : 'Move');
      return pack({
        contextLabel: `Mid-Strike: ${req.cardName || 'Movement'}`,
        headline: `${modeVerb} to Space ${targetSpace + 1} (Range ${nextDist})`,
        exactPlay: `Select Space ${targetSpace + 1}`,
        why: req.timing === 'before'
          ? `Space ${targetSpace + 1} puts you at Range ${nextDist}${crossed ? ' (cross-up)' : ''} so ${req.cardName || 'your attack'} connects cleanly.`
          : `Repositioning to Space ${targetSpace + 1} (Range ${nextDist}) sets up your next turn.`,
        exec: { kind: 'mid_self_move', space: targetSpace },
      });
    }

    if (req.type === 'hadoken_recycle') {
      return pack({
        contextLabel: 'Mid-Strike: Recycle Card',
        headline: ans ? 'Recycle onto Deck' : 'Keep in Discard',
        exactPlay: ans ? 'Confirm recycling the card on top of your deck' : 'Decline recycle',
        why: ans ? 'Placing a strong projectile back on top of your deck guarantees reliable future draws.' : 'You already hold enough copies at close range; draw toward other answers instead.',
        exec: { kind: 'mid_hadoken_recycle', wants: !!ans },
      });
    }

    if (req.type === 'sustain_choice' || req.type === 'sustain_choice_paid') {
      const costText = req.type === 'sustain_choice_paid' ? ` (${req.cost || 1} ${req.currency === 'gauge' ? 'Gauge' : 'Force'})` : ' (Free)';
      return pack({
        contextLabel: 'Cleanup: Sustain Boost',
        headline: ans ? `Sustain ${req.cardName || 'Boost'}${costText}` : `Let ${req.cardName || 'Boost'} Expire`,
        exactPlay: ans ? `Choose Sustain${costText}` : 'Choose Decline / Expire',
        why: ans
          ? `${req.cardName || 'This Continuous Boost'} continues to boost your upcoming Range ${dist} exchanges.`
          : `Letting ${req.cardName || 'this Boost'} expire saves resources/Exceed Gauge over its remaining value.`,
        exec: { kind: req.type === 'sustain_choice_paid' ? 'mid_sustain_paid' : 'mid_sustain', wants: !!ans },
      });
    }

    if (req.type === 'optional_gauge_spend') {
      const amt = req.amount || 1;
      return pack({
        contextLabel: 'Mid-Strike: Optional Gauge Spend',
        headline: ans ? `Spend ${amt} Gauge` : 'Save Gauge (Decline)',
        exactPlay: ans ? `Pay ${amt} Gauge for the bonus effect` : `Decline and preserve ${(meFull.gauge || []).length} Gauge`,
        why: ans ? 'You have enough Gauge headroom (or lethal pressure) to cash in this effect.' : 'Save Gauge to protect your Exceed threshold.',
        exec: { kind: 'mid_gauge_spend', wants: !!ans },
      });
    }

    if (req.type === 'optional_retreat') {
      const nextDist = Math.min(BOARD_SIZE - 1, dist + 1);
      return pack({
        contextLabel: 'Mid-Strike: Optional Retreat',
        headline: ans ? `Retreat 1 (to Range ${nextDist})` : `Stay at Range ${dist}`,
        exactPlay: ans ? 'Choose Retreat 1' : 'Choose Stay',
        why: ans ? `Range ${nextDist} improves your hand-reach advantage after the Strike.` : `Staying at Range ${dist} keeps more of your hand in range.`,
        exec: { kind: 'mid_retreat', wants: !!ans },
      });
    }

    if (req.type === 'may_exceed_choice') {
      return pack({
        contextLabel: 'Mid-Strike: Free Exceed',
        headline: 'Exceed Now (Free)',
        exactPlay: 'Accept the free Exceed upgrade',
        why: 'Upgrading to Exceed at no Gauge cost gives permanent power for the rest of the match.',
        exec: { kind: 'mid_may_exceed', wants: true },
      });
    }

    if (req.type === 'place_eddie') {
      const eddiePos = Number.isInteger(ans) ? ans : null;
      return pack({
        contextLabel: 'Mid-Strike: Place Eddie',
        headline: eddiePos != null ? `Place Eddie on Space ${eddiePos + 1}` : 'Skip Placing Eddie',
        exactPlay: eddiePos != null ? `Select Space ${eddiePos + 1}` : 'Decline placing Eddie',
        why: eddiePos != null
          ? `Space ${eddiePos + 1} maximizes how many of your Specials/Ultras threaten ${oppPublic.name || 'the opponent'} next turn.`
          : 'Keeping Eddie off the board preserves your current positioning.',
        exec: { kind: 'place_eddie', pos: eddiePos },
      });
    }

    if (req.type === 'named_choice_effect') {
      const opts = Array.isArray(req.options) ? req.options : [];
      const chosenOpt = ans != null ? opts.find(o => o.key === ans) : null;
      return pack({
        contextLabel: 'Mid-Strike Effect Choice',
        headline: chosenOpt ? `Choose: ${chosenOpt.label}` : 'Decline Effect',
        exactPlay: chosenOpt ? `Select "${chosenOpt.label}"` : 'Select Decline / Skip',
        why: chosenOpt
          ? `"${chosenOpt.label}" gives the strongest board/hand advantage at Range ${dist}.`
          : 'Declining preserves your deck/resources better than any listed option here.',
        exec: { kind: 'mid_named_choice', key: chosenOpt ? chosenOpt.key : null },
      });
    }
  }

  // Fallback for non-decision modes (strike_result, game_over, AI turn)
  return pack({
    contextLabel: 'Tactical Read',
    headline: 'Waiting for Next Decision',
    exactPlay: 'No human action required right now',
    why: `Current spacing is Range ${dist}; ask Coach again once your next decision prompt opens.`,
  });
}




