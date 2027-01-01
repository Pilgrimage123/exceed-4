// Pure, fog-of-war-safe Strike Preview Engine & Controller.
// Consumes solely Engine.prototype.getInformationSet(playerId) — never reads
// hidden opponent hand, deck order, or face-down strike cards.

const SimulateStrikePreview = (() => {
  let _cardIndex = null;
  function resolveCardByKey(key) {
    if (!key) return null;
    if (typeof CARD_BY_KEY !== 'undefined' && CARD_BY_KEY[key]) return CARD_BY_KEY[key];
    if (!_cardIndex) {
      _cardIndex = Object.create(null);
      if (typeof NORMALS !== 'undefined') for (const c of NORMALS) _cardIndex[c.key] = c;
      if (typeof GG_NORMALS !== 'undefined') for (const c of GG_NORMALS) _cardIndex[c.key] = c;
      if (typeof CHARACTERS !== 'undefined') {
        for (const ch of Object.values(CHARACTERS)) {
          if (ch && Array.isArray(ch.specials)) {
            for (const c of ch.specials) _cardIndex[c.key] = c;
          }
          if (ch && Array.isArray(ch.normals)) {
            for (const c of ch.normals) _cardIndex[c.key] = c;
          }
        }
      }
    }
    return _cardIndex[key] || null;
  }

  function forceValueOfCard(card) {
    if (!card || card.isFatality || card.type === 'fatality') return 0;
    return card.type === 'ultra' ? 2 : 1;
  }

  function readNumericBonus(val) {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (val && typeof val.max === 'number' && Number.isFinite(val.max)) return val.max;
    return 0;
  }

  function canSpendForForce(card) {
    return !!(card && !card.isFatality && card.type !== 'fatality');
  }

  function spendForceFromSimPlayer(simMe, cost) {
    const need0 = Math.max(0, cost | 0);
    if (need0 <= 0 || !simMe) return true;
    const hand = Array.isArray(simMe.hand) ? simMe.hand : [];
    const gauge = Array.isArray(simMe.gauge) ? simMe.gauge : [];
    const pool = [
      ...hand.map((c, idx) => ({ zone: 'hand', idx, c })),
      ...gauge.map((c, idx) => ({ zone: 'gauge', idx, c })),
    ].filter((e) => canSpendForForce(e.c));
    const cap = pool.reduce((s, e) => s + forceValueOfCard(e.c), 0);
    if (cap < need0) return false;
    pool.sort((a, b) => (forceValueOfCard(a.c) - forceValueOfCard(b.c)) || ((a.c.pow || 0) - (b.c.pow || 0)));
    const chosen = new Set();
    let spent = 0;
    for (const e of pool) {
      const v = forceValueOfCard(e.c);
      if (spent + v > need0) continue;
      chosen.add(e);
      spent += v;
      if (spent >= need0) break;
    }
    if (spent < need0) {
      for (const e of pool) {
        if (chosen.has(e)) continue;
        chosen.add(e);
        spent += forceValueOfCard(e.c);
        if (spent >= need0) break;
      }
    }
    const handIdx = [...chosen].filter((e) => e.zone === 'hand').map((e) => e.idx).sort((a, b) => b - a);
    const gaugeIdx = [...chosen].filter((e) => e.zone === 'gauge').map((e) => e.idx).sort((a, b) => b - a);
    for (const i of handIdx) {
      const [c] = hand.splice(i, 1);
      if (c) simMe.discard.push(c);
    }
    for (const i of gaugeIdx) {
      const [c] = gauge.splice(i, 1);
      if (c) simMe.discard.push(c);
    }
    return true;
  }

  function makeSimPlayer(pub, isActor, playedCardKey, isEX, fromChargedCard = false) {
    const boosts = Array.isArray(pub.boostEntries)
      ? pub.boostEntries.map((e) => {
          const k = typeof e === 'string' ? e : e.key;
          const resolved = resolveCardByKey(k);
          return {
            card: resolved || { key: k, boost: {}, _unresolved: true },
            ownerId: (e && typeof e === 'object' && e.ownerId) ? e.ownerId : pub.id,
            _sustainOnce: !!(e && typeof e === 'object' && e._sustainOnce),
            turnsUntilExpire: (e && typeof e === 'object' && e.turnsUntilExpire != null) ? e.turnsUntilExpire : null,
            turnsUntilStartExpire: (e && typeof e === 'object' && e.turnsUntilStartExpire != null) ? e.turnsUntilStartExpire : null,
          };
        })
      : (pub.boostKeys || []).map((k) => {
          const resolved = resolveCardByKey(k);
          return { card: resolved || { key: k, boost: {}, _unresolved: true }, ownerId: pub.id };
        });
    const gauge = (pub.gaugeKeys || []).map((k) => resolveCardByKey(k) || { key: k, type: 'normal' });
    const discard = (pub.discardKeys || []).map((k) => resolveCardByKey(k) || { key: k });
    let hand;
    if (isActor && Array.isArray(pub.handKeys)) {
      const keys = pub.handKeys.slice();
      if (playedCardKey) {
        let toRemove = fromChargedCard ? (isEX ? 1 : 0) : (isEX ? 2 : 1);
        const removed = [];
        for (let i = keys.length - 1; i >= 0 && toRemove > 0; i--) {
          if (keys[i] === playedCardKey) {
            removed.push(keys[i]);
            keys.splice(i, 1);
            toRemove--;
          }
        }
        if (isEX && removed.length > (fromChargedCard ? 0 : 1)) {
          discard.push(resolveCardByKey(playedCardKey) || { key: playedCardKey });
        }
      }
      hand = keys.map((k) => resolveCardByKey(k) || { key: k, type: 'normal' });
    } else {
      hand = new Array(pub.handCount || 0).fill({ key: '_hidden', type: 'normal' });
    }
    const knownTopKeys = isActor && Array.isArray(pub.knownDeckTop) ? pub.knownDeckTop : [];
    const deck = knownTopKeys.map((k) => resolveCardByKey(k) || { key: k, pow: 0 });
    return {
      id: pub.id,
      name: pub.id === 'p1' ? 'You' : 'CPU',
      characterKey: pub.characterKey,
      life: pub.life,
      maxLife: pub.maxLife || 30,
      pos: pub.pos,
      eddiePos: pub.eddiePos != null ? pub.eddiePos : null,
      whirlwindPos: pub.whirlwindPos != null ? pub.whirlwindPos : null,
      poisoned: !!pub.poisoned,
      poisonClouds: Array.isArray(pub.poisonClouds) ? pub.poisonClouds.slice() : [],
      mines: Array.isArray(pub.mines) ? pub.mines.slice() : [],
      exceeded: !!pub.exceeded,
      advantage: !!pub.advantage,
      reshuffleUsed: !!pub.reshuffleUsed,
      kunai: Number(pub.kunai) || 0,
      _deusSummoned: !!pub.deusSummoned,
      hand,
      gauge,
      deck,
      knownDeckTop: knownTopKeys.slice(),
      publicKnownDeckTop: [],
      discard,
      boostsInPlay: boosts,
      sealedCards: (pub.sealedKeys || []).map((k) => resolveCardByKey(k) || { key: k }),
      overdrive: (pub.overdriveKeys || []).map((k) => resolveCardByKey(k) || { key: k }),
      chargedCard: isActor && pub.chargedCardKey ? (resolveCardByKey(pub.chargedCardKey) || { key: pub.chargedCardKey }) : null,
      fuhaCards: (pub.fuhaKeys || []).map((k) => resolveCardByKey(k) || { key: k }),
      canceledThisTurn: isActor ? !!pub.canceledThisTurn : false,
      actionStrikeThisTurn: isActor ? !!pub.actionStrikeThisTurn : false,
      hadAdvantageThisTurn: isActor ? !!pub.hadAdvantageThisTurn : false,
      turnState: {
        canceledThisTurn: isActor ? !!pub.canceledThisTurn : false,
        actionStrikeThisTurn: isActor ? !!pub.actionStrikeThisTurn : false,
        hadAdvantageThisTurn: isActor ? !!pub.hadAdvantageThisTurn : false,
        forceEdgeInnateBonusThisTurn: isActor ? !!pub.forceEdgeInnateBonusThisTurn : false,
        guyPassThroughTriggered: isActor ? !!pub.guyPassThroughTriggered : false,
        firstCancelThisTurn: isActor && pub.firstCancelThisTurn !== undefined ? !!pub.firstCancelThisTurn : true,
        fangRetreatUsedThisTurn: isActor ? !!pub.fangRetreatUsedThisTurn : false,
        scorpionPullDrawUsedThisTurn: isActor ? !!pub.scorpionPullDrawUsedThisTurn : false,
        exceedAtEndOfTurn: isActor ? !!pub.exceedAtEndOfTurn : false,
        nextAttackPowBonus: pub.nextAttackPowBonus || 0,
        mrxExceedBuffPowSpd: pub.mrxExceedBuffPowSpd || 0,
      },
      mooks: Array.isArray(pub.mooks) ? pub.mooks.slice() : [],
    galsias: Array.isArray(pub.galsias) ? pub.galsias.map(g => ({ pos: g.pos, buffed: !!g.buffed })) : [],
      greenHealth: pub.greenHealth || 0,
      strikeState: {
        focusActive: false,
        rangeImmune: [],
        blocksOpponentPassThrough: false,
        unhittable: false,
        faceUp: false,
        setOptionStatMods: null,
        setOptionRangeMinBonus: 0,
        setOptionRangeBonus: 0,
        setOptionAfter: null,
        wasHit: false,
        beforeKunaiPowBonus: 0,
        beforeKunaiRangeMaxBonus: 0,
        windEnhancedPowBonus: 0,
        wallJumpActive: false,
        tailwindPowBonus: 0,
        movedThisStrike: false,
        movedPastOpponent: false,
        guyPassThroughTriggered: false,
        guyExceedPassThroughPow: 0,
      },
    };
  }

  function computeBoostModsFromPlayer(simPlayer, fallbackPub) {
    if (!simPlayer || !Array.isArray(simPlayer.boostsInPlay)) {
      if (fallbackPub && fallbackPub.activeBoostMods) return { ...fallbackPub.activeBoostMods };
      return {
        pow: 0, spd: 0, arm: 0, grd: 0, ignoreArmor: false, ignoreGuard: false, stunImmune: false, movementImmune: false,
        initiatorStatMods: { pow: 0, spd: 0, arm: 0, grd: 0 },
        defenderStatMods: { pow: 0, spd: 0, arm: 0, grd: 0 },
        conditionalAttackBuffs: [],
      };
    }
    if (fallbackPub && fallbackPub.activeBoostMods && simPlayer.boostsInPlay.some((b) => b && b.card && b.card._unresolved)) {
      return { ...fallbackPub.activeBoostMods };
    }
    const mods = {
      pow: 0, spd: 0, arm: 0, grd: 0,
      ignoreArmor: false, ignoreGuard: false, stunImmune: false, movementImmune: false,
      rangeImmuneRanges: [],
      initiatorStatMods: { pow: 0, spd: 0, arm: 0, grd: 0 },
      defenderStatMods: { pow: 0, spd: 0, arm: 0, grd: 0 },
      conditionalAttackBuffs: [],
      doublePositivePowBonuses: false,
      spdBonusIfBonusPowAtLeast: null,
      wallJumpEdgeBonus: false,
      hasOwnContinuousBoost: simPlayer.boostsInPlay.some((b) => b && (!b.ownerId || b.ownerId === simPlayer.id)),
    };
    const gaugeLen = Array.isArray(simPlayer.gauge) ? simPlayer.gauge.length : 0;
    for (const b of simPlayer.boostsInPlay) {
      const bo = b && b.card && b.card.boost;
      if (!bo) continue;
      const sm = bo.statMods || {};
      mods.pow += sm.pow || 0;
      mods.spd += sm.spd || 0;
      mods.arm += sm.arm || 0;
      mods.grd += sm.grd || 0;
      if (bo.initiatorStatMods) {
        mods.initiatorStatMods.pow += bo.initiatorStatMods.pow || 0;
        mods.initiatorStatMods.spd += bo.initiatorStatMods.spd || 0;
        mods.initiatorStatMods.arm += bo.initiatorStatMods.arm || 0;
        mods.initiatorStatMods.grd += bo.initiatorStatMods.grd || 0;
      }
      if (bo.defenderStatMods) {
        mods.defenderStatMods.pow += bo.defenderStatMods.pow || 0;
        mods.defenderStatMods.spd += bo.defenderStatMods.spd || 0;
        mods.defenderStatMods.arm += bo.defenderStatMods.arm || 0;
        mods.defenderStatMods.grd += bo.defenderStatMods.grd || 0;
      }
      if (bo.powPerGaugeCardMax) mods.pow += Math.min(bo.powPerGaugeCardMax, gaugeLen);
      if (bo.ignoreArmor) mods.ignoreArmor = true;
      if (bo.ignoreGuard) mods.ignoreGuard = true;
      if (bo.stunImmune) mods.stunImmune = true;
      if (bo.movementImmune) mods.movementImmune = true;
      if (bo.doublePositivePowBonuses) mods.doublePositivePowBonuses = true;
      if (bo.spdBonusIfBonusPowAtLeast) mods.spdBonusIfBonusPowAtLeast = bo.spdBonusIfBonusPowAtLeast;
      if (bo.conditionalAttackBuff) mods.conditionalAttackBuffs.push(bo.conditionalAttackBuff);
      if (bo.rangeImmuneRanges) mods.rangeImmuneRanges = mods.rangeImmuneRanges.concat(bo.rangeImmuneRanges);
      if (bo.wallJumpEdgeBonus) mods.wallJumpEdgeBonus = true;
    }
    return mods;
  }

  function computeVisibleBoostMods(pub, simPlayer = null) {
    if (simPlayer) return computeBoostModsFromPlayer(simPlayer, pub);
    if (pub && pub.activeBoostMods) return { ...pub.activeBoostMods };
    return { pow: 0, spd: 0, arm: 0, grd: 0, ignoreArmor: false, stunImmune: false, movementImmune: false };
  }

  function computeOppVisibleRangeImmunity(simOpp) {
    const out = [];
    for (const b of (simOpp.boostsInPlay || [])) {
      if (b.card && b.card.boost && Array.isArray(b.card.boost.rangeImmuneRanges)) {
        for (const r of b.card.boost.rangeImmuneRanges) {
          if (!out.includes(r)) out.push(r);
        }
      }
    }
    return out;
  }

  function hasFreeCriticalBoost(simMe, simOpp, card = null) {
    const baseKey = card ? ((card._baseCard && card._baseCard.key) || card.key) : null;
    if ((simMe.boostsInPlay || []).some((b) => {
      const bo = b && b.card && b.card.boost;
      if (!bo) return false;
      if (bo.forcesFreeCritical) return true;
      const cab = bo.conditionalAttackBuff;
      return !!(cab && cab.grantsFreeCritical && (!baseKey || !cab.targetKey || cab.targetKey === baseKey));
    })) {
      return true;
    }
    const char = (typeof CHARACTERS !== 'undefined' && CHARACTERS[simMe.characterKey]) || {};
    if (char.freeCriticalMinRange && simMe.exceeded && simOpp) {
      if (Math.abs(simMe.pos - simOpp.pos) >= char.freeCriticalMinRange) return true;
    }
    return false;
  }

  function gaugeCostsAreFree(simMe) {
    const char = (typeof CHARACTERS !== 'undefined' && CHARACTERS[simMe.characterKey]) || {};
    return !!(char.gaugeCostsFree && char.gaugeCostsFree(simMe));
  }

  function effectiveUltraGaugeCost(simMe, card, isEX = false) {
    if (!card || (card.type !== 'ultra' && !(card.isFatality || card.type === 'fatality'))) return 0;
    if (gaugeCostsAreFree(simMe)) return 0;
    const exDelta = (isEX && card.exExtraGaugeCost) ? card.exExtraGaugeCost : 0;
    const char = (typeof CHARACTERS !== 'undefined' && CHARACTERS[simMe.characterKey]) || {};
    if (char && char.ultraCostAdjust && card.type === 'ultra') {
      const adj = char.ultraCostAdjust(simMe, card);
      if (adj != null) return Math.max(0, adj + exDelta);
    }
    if (card.freeIfEmptyHand && (!simMe.hand || simMe.hand.length <= 0)) return 0;
    return (card.gaugeCost || 0) + exDelta;
  }

  function buildEffectiveCard(card, isEX) {
    if (!card) return null;
    if (!isEX) return card;
    return {
      ...card,
      _baseCard: card,
      pow: (card.pow || 0) + 1 + (card.exBonusPow || 0),
      spd: (card.spd || 0) + 1,
      arm: (card.arm || 0) + 1,
      grd: (card.grd || 0) + 1,
      isEX: true,
    };
  }

  function computeEffectiveRange(simMe, simOpp, card, fakeEngine, isInitiator, criticalActive = false, fuhaActive = false) {
    if (!card || !card.range) {
      return {
        minRange: null,
        maxRange: null,
        printedMinRange: null,
        printedMaxRange: null,
      };
    }
    const char = (typeof CHARACTERS !== 'undefined' && CHARACTERS[simMe.characterKey]) || {};
    const oppChar = (typeof CHARACTERS !== 'undefined' && CHARACTERS[simOpp.characterKey]) || {};
    const printedMin = card.range[0];
    const printedMax = card.range[1];
    let minR = printedMin;
    let maxR = printedMax;

    if (card.hooks && card.hooks.rangeMaxBonusIfInitiating && isInitiator) {
      maxR += card.hooks.rangeMaxBonusIfInitiating;
    }
    for (const b of (simMe.boostsInPlay || [])) {
      if (b.card && b.card.boost && b.card.boost.rangeMinBonus) {
        minR += b.card.boost.rangeMinBonus;
      }
      if (b.card && b.card.boost && b.card.boost.rangeMaxBonus) {
        maxR += b.card.boost.rangeMaxBonus;
      }
    }
    if (card.type === 'normal' && char.normalsRangeMinBonus) {
      minR += readNumericBonus(char.normalsRangeMinBonus(simMe));
    }
    if (card.type === 'normal' && char.normalsRangeBonus) {
      maxR += readNumericBonus(char.normalsRangeBonus(simMe));
    }
    if (char.attackRangeBonus) {
      maxR += readNumericBonus(char.attackRangeBonus(simMe, card));
    }
    if (simMe.strikeState && simMe.strikeState.setOptionRangeMinBonus) {
      minR += simMe.strikeState.setOptionRangeMinBonus;
    }
    if (simMe.strikeState && simMe.strikeState.setOptionRangeBonus) {
      maxR += simMe.strikeState.setOptionRangeBonus;
    }
    if (criticalActive && card.critical && card.critical.rangeMinBonus) {
      minR += card.critical.rangeMinBonus;
    }
    if (criticalActive && card.critical && card.critical.rangeMaxBonus) {
      maxR += card.critical.rangeMaxBonus;
    }
    if (fuhaActive && card.fuha && card.fuha.rangeMaxBonus) {
      maxR += card.fuha.rangeMaxBonus;
    }
    if (card.hooks && card.hooks.dynamicRangeMaxBonus) {
      maxR += readNumericBonus(card.hooks.dynamicRangeMaxBonus(simMe, simOpp, fakeEngine, isInitiator));
    }

    minR = Math.max((card.range && card.range[0] === 0) ? 0 : 1, minR);
    return {
      minRange: minR,
      maxRange: maxR,
      printedMinRange: printedMin,
      printedMaxRange: printedMax,
    };
  }

  function computeVisibleStats(simMe, simOpp, mePub, oppPub, card, opts = {}) {
    const mods = computeVisibleBoostMods(mePub, simMe);
    const oppMods = computeVisibleBoostMods(oppPub, simOpp);
    const char = (typeof CHARACTERS !== 'undefined' && CHARACTERS[simMe.characterKey]) || {};
    const oppChar = (typeof CHARACTERS !== 'undefined' && CHARACTERS[simOpp.characterKey]) || {};
    const initiator = opts.isInitiator !== false;
    const distNow = Math.abs(simMe.pos - simOpp.pos);
    const criticalActive = !!opts.criticalActive;

    const cm = { ...((criticalActive && card.critical && card.critical.statMods) || {}) };
    if (criticalActive && opts.fromWildSwing && char.wildSwingCriticalStatMods) {
      const b = char.wildSwingCriticalStatMods(simMe) || {};
      cm.pow = (cm.pow || 0) + (b.pow || 0);
      cm.spd = (cm.spd || 0) + (b.spd || 0);
    }
    if (criticalActive && char.extraCriticalStatsIfOpponentAtRange1 && distNow === 1) {
      const b = char.extraCriticalStatsIfOpponentAtRange1(simMe) || {};
      cm.pow = (cm.pow || 0) + (b.pow || 0);
      cm.spd = (cm.spd || 0) + (b.spd || 0);
    }
    if (criticalActive && char.grantsMutualCriticalPow) {
      const b = char.grantsMutualCriticalPow(simMe) || {};
      cm.pow = (cm.pow || 0) + (b.pow || 0);
    }

    const nsm = (card.type === 'normal' && char.normalsStatMods) ? (char.normalsStatMods(simMe) || {}) : {};
    const isAtEdge = simMe.pos === 0 || simMe.pos === BOARD_SIZE - 1 || !!(simMe.turnState && simMe.turnState.forceEdgeInnateBonusThisTurn);
    const esm = (card.type !== 'normal' && char.specialsUltrasStatModsIfAtEdge && isAtEdge)
      ? (char.specialsUltrasStatModsIfAtEdge(simMe) || {}) : {};
    const rcb = (char.rangeConditionalStatBonus && initiator && distNow === 1)
      ? (char.rangeConditionalStatBonus(simMe) || {}) : {};
    const wsm = (opts.fromWildSwing && char.wildSwingStatMods && simMe.exceeded)
      ? { ...(char.wildSwingStatMods(simMe) || {}) } : {};
    if (opts.fromWildSwing && Array.isArray(simMe.boostsInPlay)) {
      for (const b of simMe.boostsInPlay) {
        const bws = b && b.card && b.card.boost && b.card.boost.wildSwingStatMods;
        if (bws) {
          for (const k of ['pow', 'spd', 'arm', 'grd']) {
            if (bws[k]) wsm[k] = (wsm[k] || 0) + bws[k];
          }
        }
      }
    }
    const cancelBonus = (char.powBonusIfCanceledThisTurn && simMe.canceledThisTurn)
      ? (char.powBonusIfCanceledThisTurn(simMe) || 0) : 0;
    const actionStrikeBonus = (char.actionStrikePowBonus && simMe.actionStrikeThisTurn && simMe.exceeded)
      ? (char.actionStrikePowBonus || 0) : 0;

    let oppPowDebuff = 0;
    for (const b of simOpp.boostsInPlay) {
      if (b.card && b.card.boost && b.card.boost.opponentPowMod) oppPowDebuff += b.card.boost.opponentPowMod;
    }
    const oppCharDebuff = (oppChar.opponentStatModsIfOwnContinuousBoost && simOpp.boostsInPlay.length > 0)
      ? (oppChar.opponentStatModsIfOwnContinuousBoost(simOpp, simMe, card) || {})
      : {};

    const rangeSpdBonus = (card.hooks && card.hooks.spdBonusPerRangeAtSetTime) ? Math.max(0, distNow - 1) : 0;
    const gaugeSpdBonus = card.spdPerGaugeCard ? simMe.gauge.length : 0;

    const fakeEngine = {
      BOARD_SIZE,
      range: (a, b) => Math.abs(a.pos - b.pos),
      isAtEdge: (p) => p.pos === 0 || p.pos === BOARD_SIZE - 1,
      gaugeCount: (p) => p.gauge.length,
      activeBoostMods: (p) => (p.id === simMe.id ? mods : oppMods),
    };

    const availFuha = (simMe.fuhaCards || []).length;
    const maxFuhaSpend = card.allowsExtraFuhaSpend ? availFuha : Math.min(1, availFuha);
    const fuhaSpent = Math.max(0, Math.min(maxFuhaSpend, (opts.fuhaSpent || 0) | 0));
    const simMePostSet = fuhaSpent > 0 && Array.isArray(simMe.fuhaCards)
      ? { ...simMe, fuhaCards: simMe.fuhaCards.slice(0, Math.max(0, availFuha - fuhaSpent)) }
      : simMe;

    const oppAtEdgeNow = !!(simOpp && (simOpp.pos === 0 || simOpp.pos === BOARD_SIZE - 1));
    const asm = char.attackStatMods
      ? (char.attackStatMods(simMePostSet, card, { initiator, fromWildSwing: !!opts.fromWildSwing, dist: distNow, oppAtEdge: oppAtEdgeNow, oppPos: simOpp ? simOpp.pos : null, opponent: simOpp }) || {})
      : {};
    const cdm = (card.hooks && card.hooks.liveStatMods)
      ? (card.hooks.liveStatMods(simMePostSet, simOpp, fakeEngine, { initiator, fromWildSwing: !!opts.fromWildSwing, dist: distNow }) || {})
      : {};

    const printedPow = (card._baseCard ? card._baseCard.pow : card.pow) || 0;
    const printedSpd = card.spd || 0;
    const printedArm = card.arm || 0;
    const printedGrd = card.guardEqualsHandSize ? simMe.hand.length : (card.grd || 0);

    const statTotal = {
      pow: card.pow || 0,
      spd: printedSpd,
      arm: printedArm,
      grd: printedGrd,
    };
    let positivePowBonus = Math.max(0, (card.pow || 0) - printedPow);
    const addMods = (m) => {
      if (!m) return;
      const dp = m.pow || 0;
      statTotal.pow += dp;
      if (dp > 0) positivePowBonus += dp;
      statTotal.spd += m.spd || 0;
      statTotal.arm += m.arm || 0;
      statTotal.grd += m.grd || 0;
    };
    const roleBoostMods = initiator ? mods.initiatorStatMods : mods.defenderStatMods;
    const fromChargedCard = opts.fromChargedCard !== undefined
      ? !!opts.fromChargedCard
      : !!(char.hasChargeZone && mePub && mePub.chargedCardKey && card.key === mePub.chargedCardKey);
    const chb = (fromChargedCard && char.chargedStatBonus) ? (char.chargedStatBonus(simMe, card) || {}) : {};
    const cardChargedMods = (fromChargedCard && card.hooks && card.hooks.fromChargedCardStatMods)
      ? card.hooks.fromChargedCardStatMods
      : {};
    const fuhaActive = !!(card.fuha && (simMe.exceeded || fuhaSpent > 0));
    const fuhaCharBonus = (char.hasFuha && fuhaSpent > 0)
      ? {
          pow: (simMe.exceeded ? 1 : 0) + (card.allowsExtraFuhaSpend && fuhaSpent > 1 ? (fuhaSpent - 1) : 0),
          spd: 1,
        }
      : {};
    const fuhaCardMods = (fuhaActive && card.fuha.statMods) ? card.fuha.statMods : {};
    const kunaiMode = opts.kunaiMode || 'none';
    const kunaiSetMods = (char.hasKunai && !card.alwaysMiss && kunaiMode !== 'none')
      ? {
          pow: (kunaiMode === 'pow' || kunaiMode === 'both') ? 1 : 0,
          spd: (kunaiMode === 'spd' || kunaiMode === 'both') ? 1 : 0,
        }
      : {};
    const fangPoisonMods = {};
    if (char.usesPoison && simMe.exceeded && simOpp.poisoned) {
      fangPoisonMods.pow = (fangPoisonMods.pow || 0) + 1;
    }
    if (simOpp.poisoned) {
      for (const b of (simMe.boostsInPlay || [])) {
        const sm = b.card && b.card.boost && b.card.boost.statModsIfOppPoisoned;
        if (sm) {
          for (const k of ['pow', 'spd', 'arm', 'grd']) {
            if (sm[k]) fangPoisonMods[k] = (fangPoisonMods[k] || 0) + sm[k];
          }
        }
      }
    }
    const normalsBoostMods = { pow: 0, spd: 0, arm: 0, grd: 0 };
    let normalsBoostIgnoreGuard = false;
    if (card.type === 'normal') {
      for (const b of (simMe.boostsInPlay || [])) {
        const bo = b.card && b.card.boost;
        if (!bo) continue;
        if (bo.normalsStatMods) {
          if (!card.alwaysMiss) normalsBoostMods.pow += bo.normalsStatMods.pow || 0;
          normalsBoostMods.spd += bo.normalsStatMods.spd || 0;
          normalsBoostMods.arm += bo.normalsStatMods.arm || 0;
          normalsBoostMods.grd += bo.normalsStatMods.grd || 0;
        }
        if (bo.normalsIgnoreGuard) normalsBoostIgnoreGuard = true;
      }
    }
    const fub = (opts.faceUp && initiator && char.faceUpStatBonus && (!char.canGoFaceUp || char.canGoFaceUp(card)))
      ? (char.faceUpStatBonus(simMe) || {})
      : {};
    const wallJumpRevealMods = (mods.wallJumpEdgeBonus && (simMe.pos === 0 || simMe.pos === BOARD_SIZE - 1))
      ? { pow: 2 } : {};
    for (const m of [cdm, mods, roleBoostMods, cm, nsm, esm, wsm, rcb, asm, chb, cardChargedMods, fuhaCharBonus, fuhaCardMods, kunaiSetMods, wallJumpRevealMods, fangPoisonMods, normalsBoostMods, fub, oppCharDebuff]) addMods(m);
    const baseKey = (card && card._baseCard && card._baseCard.key) || (card && card.key);
    if (mods.conditionalAttackBuffs) {
      for (const cab of mods.conditionalAttackBuffs) {
        if (!cab.targetKey || cab.targetKey === baseKey) {
          addMods(cab.statMods);
        }
      }
    }
    const nextAtkPow = (simMe.turnState && simMe.turnState.nextAttackPowBonus) ? simMe.turnState.nextAttackPowBonus : 0;
    const mrxBuff = (simMe.turnState && simMe.turnState.mrxExceedBuffPowSpd) ? simMe.turnState.mrxExceedBuffPowSpd : 0;
    if (cancelBonus > 0) positivePowBonus += cancelBonus;
    if (actionStrikeBonus > 0) positivePowBonus += actionStrikeBonus;
    if (oppPowDebuff > 0) positivePowBonus += oppPowDebuff;
    if (nextAtkPow > 0) positivePowBonus += nextAtkPow;
    if (mrxBuff > 0) positivePowBonus += mrxBuff;
    statTotal.pow += cancelBonus + actionStrikeBonus + oppPowDebuff + nextAtkPow + mrxBuff;
    statTotal.spd += rangeSpdBonus + gaugeSpdBonus + mrxBuff;
    if ((card.spd || 0) >= 0 && (asm.spd || 0) < 0 && statTotal.spd < 0) {
      statTotal.spd = 0;
    }

    if (card.hooks) {
      if (card.hooks.spdBonusIfDefending && !initiator) statTotal.spd += card.hooks.spdBonusIfDefending;
      if (card.hooks.spdBonusIfInitiating && initiator) statTotal.spd += card.hooks.spdBonusIfInitiating;
      if (card.hooks.powBonusIfInitiating && initiator) {
        statTotal.pow += card.hooks.powBonusIfInitiating;
        if (card.hooks.powBonusIfInitiating > 0) positivePowBonus += card.hooks.powBonusIfInitiating;
      }
      if (card.hooks.powBonusIfDefending && !initiator) {
        statTotal.pow += card.hooks.powBonusIfDefending;
        if (card.hooks.powBonusIfDefending > 0) positivePowBonus += card.hooks.powBonusIfDefending;
      }
      if (card.hooks.armBonusIfDefending && !initiator) statTotal.arm += card.hooks.armBonusIfDefending;
      if (card.hooks.grdBonusIfDefending && !initiator) statTotal.grd += card.hooks.grdBonusIfDefending;
      if (typeof card.hooks.spdBonusMultiplier === 'function') {
        const spdMult = card.hooks.spdBonusMultiplier(simMe, card, { fromWildSwing: !!opts.fromWildSwing }) || 1;
        if (spdMult > 1) {
          const baseSpd = card.spd || 0;
          statTotal.spd = baseSpd + (statTotal.spd - baseSpd) * spdMult;
        }
      }
    }
    if (card.hooks && card.hooks.selfArmorZero) statTotal.arm = 0;

    // Akuma's Demon Armageddon (double positive POW bonuses) and Wrath of the Raging Demon
    // boost (if bonus POW >= threshold, +SPD) — mirrors Engine.applyPowDoublingAndBonusPowSpd.
    const doublePow = !!(card.hooks && card.hooks.doublePositivePowBonuses) ||
      (simMe.boostsInPlay || []).some(b => b.card && b.card.boost && b.card.boost.doublePositivePowBonuses);
    if (doublePow && positivePowBonus > 0) {
      statTotal.pow += positivePowBonus;
      positivePowBonus *= 2;
    }
    for (const b of (simMe.boostsInPlay || [])) {
      const spec = b.card && b.card.boost && b.card.boost.spdBonusIfBonusPowAtLeast;
      if (spec && positivePowBonus >= (spec.threshold || 3)) {
        statTotal.spd += (spec.spd || 0);
      }
    }

    const rangeInfo = computeEffectiveRange(simMe, simOpp, card, fakeEngine, initiator, criticalActive, fuhaActive);
    const oppRangeImmune = computeOppVisibleRangeImmunity(simOpp);

    return {
      pow: statTotal.pow,
      spd: statTotal.spd,
      arm: statTotal.arm,
      grd: statTotal.grd,
      printedPow,
      printedSpd,
      printedArm,
      printedGrd,
      minRange: rangeInfo.minRange,
      maxRange: rangeInfo.maxRange,
      printedMinRange: rangeInfo.printedMinRange,
      printedMaxRange: rangeInfo.printedMaxRange,
      ignoreArmor: !!(card.hooks && card.hooks.ignoreArmor) || !!mods.ignoreArmor || !!fub.ignoreArmor || !!asm.ignoreArmor || !!(criticalActive && card.critical && card.critical.ignoreArmor) || !!(fuhaActive && card.fuha && card.fuha.ignoreArmor),
      ignoreGuard: !!(card.hooks && card.hooks.ignoreGuard) || !!mods.ignoreGuard || normalsBoostIgnoreGuard || !!asm.ignoreGuard || !!(criticalActive && card.critical && card.critical.ignoreGuard),
      _nonCharIgnoreArmor: !!(card.hooks && card.hooks.ignoreArmor) || !!mods.ignoreArmor || !!fub.ignoreArmor || !!(criticalActive && card.critical && card.critical.ignoreArmor) || !!(fuhaActive && card.fuha && card.fuha.ignoreArmor),
      _nonCharIgnoreGuard: !!(card.hooks && card.hooks.ignoreGuard) || !!mods.ignoreGuard || normalsBoostIgnoreGuard || !!(criticalActive && card.critical && card.critical.ignoreGuard),
      oppVisibleArm: oppMods.arm || 0,
      oppVisibleGrd: oppMods.grd || 0,
      oppStunImmune: !!oppMods.stunImmune,
      oppMovementImmune: !!oppMods.movementImmune || !!(simOpp.strikeState && simOpp.strikeState.focusActive),
      oppRangeImmune,
      fromChargedCard,
      fuhaSpent,
      fuhaActive,
      doublePositivePowBonuses: doublePow,
    };
  }

  function maxAffordableHandForce(simMe, maxWanted) {
    const cap = Math.max(0, maxWanted | 0);
    if (cap <= 0 || !simMe) return 0;
    const pool = [
      ...(Array.isArray(simMe.hand) ? simMe.hand : []),
      ...(Array.isArray(simMe.gauge) ? simMe.gauge : []),
    ];
    if (pool.length === 0) return 0;
    const byCost = pool.sort((a, b) =>
      (forceValueOfCard(a) - forceValueOfCard(b)) || ((a.pow || 0) - (b.pow || 0)));
    let spent = 0;
    for (const c of byCost) {
      const v = forceValueOfCard(c);
      if (spent + v > cap) continue;
      spent += v;
      if (spent >= cap) break;
    }
    return spent;
  }

  function detectOptionalBranches(card, simMe, availableGaugeForBefore = null, isInitiator = true) {
    const branches = [];
    if (!card) return branches;
    const hooks = card.hooks || {};
    const char = (typeof CHARACTERS !== 'undefined' && simMe && CHARACTERS[simMe.characterKey]) || {};
    const setOpt = card.setTimeOption || char.setTimeOption;
    if (setOpt && (!setOpt.initiatorOnly || isInitiator)) {
      const avail = !setOpt.available || setOpt.available({ gaugeCount: (p) => (p && p.gauge ? p.gauge.length : 0) }, simMe, card);
      const c = setOpt.cost || {};
      const okLife = !c.life || (simMe && simMe.life > c.life);
      const okGauge = !c.gauge || ((availableGaugeForBefore != null ? availableGaugeForBefore : (simMe ? simMe.gauge.length : 0)) >= c.gauge);
      const okForce = !c.force || maxAffordableHandForce(simMe, c.force) >= c.force;
      if (avail && okLife && okGauge && okForce) {
        const lbl = typeof setOpt.text === 'function' ? setOpt.text(simMe) : setOpt.text;
        branches.push({
          id: 'setTimeOption',
          type: 'set',
          label: lbl || 'Set-Time Option',
        });
      }
    }
    if (hooks.beforeGaugeSpend) {
      const spec = hooks.beforeGaugeSpend;
      const avail = availableGaugeForBefore != null ? availableGaugeForBefore : (simMe ? simMe.gauge.length : 0);
      const maxSpend = Math.min(spec.max || 0, avail);
      if (maxSpend > 0) {
        const verb = spec.effect === 'pull' ? 'Pull' : (spec.effect === 'close' ? 'Close' : 'Advance');
        const total = maxSpend * (spec.perGauge || 1);
        branches.push({
          id: 'beforeGaugeSpend',
          type: 'before',
          label: `${verb} ${total} (${maxSpend} Gauge)`,
          max: maxSpend,
          effect: spec.effect,
          perGauge: spec.perGauge || 1,
        });
      }
    }
    if (char.beforeOptionalForceSpendForPull && simMe && simMe.exceeded && maxAffordableHandForce(simMe, 1) >= 1) {
      branches.push({
        id: 'scorpionExceedPull',
        type: 'before',
        label: `Pull ${char.beforeOptionalForceSpendForPull} (1 Force)`,
      });
    }
    if (char.shortPushLifeLoss && simMe && simMe.exceeded && maxAffordableHandForce(simMe, 1) >= 1) {
      branches.push({
        id: 'raidenExceedPush',
        type: 'hit',
        label: 'Push 2 (1 Force)',
      });
    }
    if (hooks.optionalRetreat) {
      branches.push({ id: 'optionalRetreat', type: 'before', label: `Retreat ${hooks.optionalRetreat}` });
    }
    const forceSpecs = [];
    if (hooks.beforeOptionalForceSpendForPow) forceSpecs.push(hooks.beforeOptionalForceSpendForPow);
    if (hooks.optionalForceSpendForPow) forceSpecs.push(hooks.optionalForceSpendForPow);
    if (hooks.optionalForceSpendPow) {
      forceSpecs.push({ max: hooks.optionalForceSpendPow.force || 1, powPerForce: hooks.optionalForceSpendPow.pow || 1 });
    }
    if (hooks.beforeOptionalForceSpend) {
      const bofs = hooks.beforeOptionalForceSpend;
      forceSpecs.push({
        max: bofs.max || 1,
        min: bofs.min || 1,
        powPerForce: bofs.powBonus ? (bofs.powBonus / (bofs.max || 1)) : 0,
        rangeMaxPerForce: bofs.rangeMaxPerForce || 0,
        ignoreArmor: !!bofs.ignoreArmor,
      });
    }
    if (hooks.hitOptionalForceSpend) {
      const hofs = hooks.hitOptionalForceSpend;
      forceSpecs.push({
        max: hofs.max || 1,
        min: hofs.min || 1,
        powPerForce: hofs.powBonus ? (hofs.powBonus / (hofs.max || 1)) : 0,
        drawPerForce: hofs.drawBonus ? (hofs.drawBonus / (hofs.max || 1)) : 0,
        ignoreGuard: !!hofs.ignoreGuard,
      });
    }
    if (hooks.afterOptionalForceSpend) {
      const aofs = hooks.afterOptionalForceSpend;
      forceSpecs.push({
        max: aofs.max || 1,
        min: aofs.min || 1,
        armBonus: aofs.armBonus || 0,
      });
    }
    for (const b of (simMe.boostsInPlay || [])) {
      if (b.card && b.card.boost && b.card.boost.optionalForceSpendForPowOnHit) {
        forceSpecs.push(b.card.boost.optionalForceSpendForPowOnHit);
      }
    }
    if (forceSpecs.length > 0) {
      let totalForce = 0;
      let totalPow = 0;
      let totalPush = 0;
      let totalDraw = 0;
      let totalArm = 0;
      let hasIgnoreArmor = false;
      let hasIgnoreGuard = false;
      for (const spec of forceSpecs) {
        const minReq = spec.min || 1;
        const spendable = maxAffordableHandForce(simMe, spec.max || 1);
        if (spendable < minReq) continue;
        totalForce += spendable;
        totalPow += spendable * (spec.powPerForce || 0);
        totalPush += spendable * (spec.pushPerForce || 0);
        totalDraw += spendable * (spec.drawPerForce || 0);
        totalArm += spendable * (spec.armBonus ? (spec.armBonus / (spec.max || 1)) : 0);
        if (spec.ignoreArmor) hasIgnoreArmor = true;
        if (spec.ignoreGuard) hasIgnoreGuard = true;
      }
      if (totalForce > 0) {
        const parts = [];
        if (totalPow > 0) parts.push(`+${totalPow} POW`);
        if (totalPush > 0) parts.push(`+${totalPush} Push`);
        if (totalDraw > 0) parts.push(`+${totalDraw} Draw`);
        if (totalArm > 0) parts.push(`+${totalArm} ARM`);
        if (hasIgnoreArmor) parts.push('Ignore ARM');
        if (hasIgnoreGuard) parts.push('Ignore GRD');
        branches.push({
          id: 'optionalForceSpendForPow',
          type: 'hit',
          label: `${parts.join(', ')} (${totalForce} Force)`,
          force: totalForce,
          pow: totalPow,
          push: totalPush,
          draw: totalDraw,
          arm: totalArm,
          ignoreArmor: hasIgnoreArmor,
          ignoreGuard: hasIgnoreGuard,
        });
      }
    }
    if (hooks.optionalGaugeSpend) {
      const g = hooks.optionalGaugeSpend;
      const amt = g.amount != null ? g.amount : (g.gauge || 1);
      if (simMe.gauge.length >= amt) {
        const benefit = g.grantsAdvantage ? 'Advantage' : 'Effect';
        branches.push({
          id: 'optionalGaugeSpend',
          type: 'hit',
          label: g.label || `${benefit} (${amt} Gauge)`,
          amount: amt,
          grantsAdvantage: !!g.grantsAdvantage,
        });
      }
    }
    return branches;
  }

  function computeHitboxSpaces(sourcePos, minR, maxR, card) {
    if (!card || card.alwaysMiss || minR == null || maxR == null) return [];
    const spaces = [];
    for (let s = 0; s < BOARD_SIZE; s++) {
      const d = Math.abs(s - sourcePos);
      if (d >= minR && d <= maxR && !(Array.isArray(card.rangeExclude) && card.rangeExclude.includes(d))) spaces.push(s);
    }
    return spaces;
  }

  function formatRangeBand(minR, maxR) {
    if (minR == null || maxR == null) return '—';
    return minR === maxR ? `${minR}` : `${minR}–${maxR}`;
  }

  function formatMoveLabel(startPos, endPos, kindLabel, didCrossUp, wallTruncated, blocked, capped) {
    if (blocked) return 'Blocked (Cannot Move)';
    const delta = Math.abs(endPos - startPos);
    if (delta === 0) {
      if (wallTruncated) return `Wall Stop (Sp ${startPos + 1})`;
      return null;
    }
    const notes = [];
    if (didCrossUp) notes.push('Cross-Up ⇄');
    if (capped) notes.push('Capped');
    if (wallTruncated) notes.push('Wall');
    const suffix = notes.length ? ` · ${notes.join(', ')}` : '';
    return `${kindLabel} (Sp ${startPos + 1}→${endPos + 1}${suffix})`;
  }

  function run(infoSet, rawCard, opts = {}) {
    if (!infoSet || !infoSet.actor || !infoSet.opponent) return null;
    const isEX = !!opts.isEX;
    const isInitiator = opts.isInitiator !== false;
    const useOptionalBranch = !!opts.useOptionalBranch;
    const mePub = infoSet.actor;
    const oppPub = infoSet.opponent;

    // Wild Swing or missing card is purely stochastic
    if (!rawCard || rawCard.isWildSwing) {
      const oppMods = computeVisibleBoostMods(oppPub);
      const startPos = mePub.pos;
      const oppStartPos = oppPub.pos;
      const initialDist = Math.abs(startPos - oppStartPos);
      return {
        cardKey: 'wild_swing',
        cardName: 'Wild Swing',
        cardType: 'wild_swing',
        isEX: false,
        isInitiator,
        criticalActive: false,
        criticalFree: false,
        canPreviewCritical: false,
        effectiveStats: {
          pow: '?', spd: '?', arm: '?', grd: '?',
          printedPow: '?', printedSpd: '?', printedArm: '?', printedGrd: '?',
          minRange: null, maxRange: null, printedMinRange: null, printedMaxRange: null,
          ignoreArmor: false, ignoreGuard: false,
          oppVisibleArm: oppMods.arm || 0, oppVisibleGrd: oppMods.grd || 0,
          oppStunImmune: !!oppMods.stunImmune, oppRangeImmune: [],
        },
        startSpace: startPos,
        oppStartSpace: oppStartPos,
        initialDist,
        movementPath: [startPos],
        postBeforeSpace: startPos,
        beforeMoveSummary: null,
        didCrossUp: false,
        wallTruncated: false,
        moveBlockedByBoost: false,
        moveCappedByInnate: false,
        attackOrigin: startPos,
        usesEddie: false,
        postBeforeDist: initialDist,
        hitboxSpaces: [],
        willWhiff: false,
        expectedHit: false,
        missReason: null,
        missReasonLabel: null,
        hitBySideSwap: false,
        hitByBeforeMove: false,
        projectedDamage: 0,
        damageFormula: '? (Top of Deck)',
        oppLifeBefore: oppPub.life,
        oppLifeAfter: oppPub.life,
        oppLifeLoss: 0,
        selfLifeBefore: mePub.life,
        selfLifeAfter: mePub.life,
        selfLifeDelta: 0,
        isPublicStateLethal: false,
        isFatalityInstantWin: false,
        breaksVisibleGuard: false,
        oppPostHitSpace: null,
        oppHitMovePath: null,
        oppHitMoveSummary: null,
        postAfterSpace: null,
        afterPath: null,
        afterMoveSummary: null,
        effectsSummary: ['Random top card of deck'],
        hasStochasticVariance: true,
        optionalBranches: [],
      };
    }

    const fromChargedCard = opts.fromChargedCard != null
      ? !!opts.fromChargedCard
      : !!(mePub.chargedCardKey && mePub.chargedCardKey === rawCard.key);
    const simMe = makeSimPlayer(mePub, true, rawCard.key, isEX, fromChargedCard);
    simMe._inStrike = true;
    const simOpp = makeSimPlayer(oppPub, false, null, false, false);
    const card = buildEffectiveCard(rawCard, isEX);
    const char = (typeof CHARACTERS !== 'undefined' && CHARACTERS[simMe.characterKey]) || {};
    const oppChar = (typeof CHARACTERS !== 'undefined' && CHARACTERS[simOpp.characterKey]) || {};
    if (opts.faceUp && isInitiator && char.faceUpStatBonus && (!char.canGoFaceUp || char.canGoFaceUp(card))) {
      simMe.strikeState.faceUp = true;
    }
    const initialDist = Math.abs(simMe.pos - simOpp.pos);

    const isFatality = !!(card.isFatality || card.type === 'fatality');
    const rawHandCount = Array.isArray(mePub.handKeys) ? mePub.handKeys.filter(k => k === rawCard.key).length : 0;
    const invalidStrikeCard = !!(char && char.invalidStrikeCard && char.invalidStrikeCard(simMe, rawCard));
    const hasExPartner = fromChargedCard ? rawHandCount >= 1 : rawHandCount >= 2;
    let canPreviewEX = !invalidStrikeCard && !isFatality && hasExPartner && !rawCard.alwaysMiss;
    if (canPreviewEX) {
      const exSimMe = makeSimPlayer(mePub, true, rawCard.key, true, fromChargedCard);
      const exCard = buildEffectiveCard(rawCard, true);
      const exUltraCost = effectiveUltraGaugeCost(exSimMe, exCard, true);
      if (rawCard.type === 'ultra' && exSimMe.gauge.length < exUltraCost) {
        canPreviewEX = false;
      } else {
        if (exUltraCost > 0) exSimMe.gauge.splice(Math.max(0, exSimMe.gauge.length - exUltraCost), exUltraCost);
        const fCost = rawCard.forceCost || 0;
        if (fCost > 0 && !spendForceFromSimPlayer(exSimMe, fCost)) canPreviewEX = false;
      }
    }

    // Mirror payAttackCosts Gauge & Force deductions on simMe before stat evaluation
    // so spdPerGaugeCard / powPerGaugeCardMax see exact remaining Gauge.
    const ultraCost = effectiveUltraGaugeCost(simMe, card, isEX);
    if (ultraCost > 0 && simMe.gauge.length >= ultraCost) {
      const spent = simMe.gauge.splice(simMe.gauge.length - ultraCost, ultraCost);
      simMe.discard.push(...spent);
    }
    const forceCost = card.forceCost || 0;
    if (forceCost > 0) {
      spendForceFromSimPlayer(simMe, forceCost);
    }
    const availableGaugeForCrit = simMe.gauge.length;
    const criticalFree = !!opts.freeCritical || hasFreeCriticalBoost(simMe, simOpp, rawCard);
    const hasCritEffect = !!(
      card.critical ||
      (char.extraCriticalStatsIfOpponentAtRange1 && initialDist === 1) ||
      char.grantsMutualCriticalPow
    );
    const canPreviewCritical = !criticalFree && !!char.isStreetFighter && availableGaugeForCrit >= 1 && hasCritEffect;
    const criticalActive = criticalFree || (!!opts.criticalPaid && !!char.isStreetFighter && availableGaugeForCrit >= 1);
    if (opts.criticalPaid && !criticalFree && char.isStreetFighter && simMe.gauge.length >= 1) {
      const sc = simMe.gauge.splice(simMe.gauge.length - 1, 1);
      simMe.discard.push(...sc);
    }

    const fuhaAvail = Array.isArray(mePub.fuhaKeys) ? mePub.fuhaKeys.length : 0;
    const maxFuhaSpend = (char.hasFuha && !rawCard.alwaysMiss && fuhaAvail > 0)
      ? (rawCard.allowsExtraFuhaSpend ? fuhaAvail : 1)
      : 0;
    const canPreviewFuha = maxFuhaSpend > 0;
    const clampedFuhaSpent = Math.max(0, Math.min(maxFuhaSpend, Number(opts.fuhaSpent) || 0));

    const kunaiAvail = Number(mePub.kunai) || 0;
    const canPreviewKunai = !!(char.hasKunai && !rawCard.alwaysMiss && kunaiAvail > 0);
    const rawKunaiMode = opts.kunaiMode || 'none';
    const clampedKunaiMode = !canPreviewKunai
      ? 'none'
      : (simMe.exceeded ? (rawKunaiMode === 'both' ? 'both' : 'none') : ((rawKunaiMode === 'pow' || rawKunaiMode === 'spd') ? rawKunaiMode : 'none'));

    const stats = computeVisibleStats(simMe, simOpp, mePub, oppPub, card, {
      ...opts,
      fromChargedCard,
      fuhaSpent: clampedFuhaSpent,
      kunaiMode: clampedKunaiMode,
      isInitiator,
      criticalActive,
    });
    const optionalBranches = detectOptionalBranches(card, simMe, simMe.gauge.length, isInitiator);

    let hasStochasticVariance = !!(
      (card.hooks && (card.hooks.wildSwing || card.hooks.stochastic)) ||
      card.type === 'wild_swing' ||
      card.key === 'faust_what_could_this_be' ||
      (card.key === 'koryuken' && simMe.deck.length === 0)
    );

    const startPos = simMe.pos;
    const oppStartPos = simOpp.pos;
    const movementPath = [startPos];
    let didCrossUp = false;
    let wallTruncated = false;
    let moveBlockedByBoost = false;
    let moveCappedByInnate = false;
    let beforeMoveKind = null;
    let beforeMoveReq = 0;
    let powBonus = 0;

    let oppPostHitSpace = null;
    let oppHitMovePath = null;
    let oppHitMoveKind = null;
    let oppHitMoveAmt = 0;
    let oppHitWall = false;
    let edgePushTriggered = false;
    let edgePushBonusLoss = 0;
    let shortPushTriggered = false;
    let shortPushBonusLoss = 0;
    let pushPullBoostTriggered = false;
    let pushPullBoostBonusLoss = 0;
    let mineBonusLoss = 0;

    const effectsSet = new Set();
    let totalDraws = 0;
    let pushDrawAdded = false;
    let oppDiscards = 0;
    let directOppLifeLoss = 0;

    const isPushPullImmune = (target) => {
      if (target.strikeState && target.strikeState.focusActive) return true;
      return (target.boostsInPlay || []).some((b) => b.card && b.card.boost && b.card.boost.movementImmune);
    };

    const cappedSelfMove = (mover, opponent, amount, forced) => {
      if (forced) return amount;
      for (const b of (opponent.boostsInPlay || [])) {
        if (b.card && b.card.boost && b.card.boost.opponentCannotMove) {
          if (mover.id === simMe.id) moveBlockedByBoost = true;
          return 0;
        }
      }
      const mChar = (typeof CHARACTERS !== 'undefined' && CHARACTERS[mover.characterKey]) || {};
      if (!mChar.selfMoveCap) return amount;
      const cap = mChar.selfMoveCap(mover);
      if (cap != null && amount >= cap.threshold) {
        if (mover.id === simMe.id) moveCappedByInnate = true;
        return cap.instead;
      }
      return amount;
    };

    const applyBeforeMove = (amount, mode) => {
      let cappedAmt = cappedSelfMove(simMe, simOpp, amount, false);
      const oppBlocksPass = Array.isArray(simOpp.boostsInPlay) && simOpp.boostsInPlay.some((b) => b && b.card && b.card.boost && b.card.boost.blocksOpponentPassThrough);
      const hasTailwind = !!(char.usesWhirlwind && simMe.whirlwindPos != null && !simMe._tailwindUsedThisAction && cappedAmt > 0);
      if (hasTailwind) {
        const probe = Engine.simulateMovementPath(simMe.pos, simOpp.pos, cappedAmt, mode, oppBlocksPass ? { blocksPassThrough: true } : {});
        if (Engine.prototype.pathEntersOrCrosses(probe.path, simMe.whirlwindPos)) {
          cappedAmt += 1;
          simMe._tailwindUsedThisAction = true;
          if (simMe.exceeded) powBonus += 1;
        }
      }
      if (!beforeMoveKind && amount > 0) {
        beforeMoveKind = mode === 'advance' ? 'Advance' : (mode === 'close' ? 'Close' : 'Retreat');
        beforeMoveReq = amount;
      }
      const res = Engine.simulateMovementPath(simMe.pos, simOpp.pos, cappedAmt, mode, oppBlocksPass ? { blocksPassThrough: true } : {});
      if (res.path.length > 1) {
        for (let i = 1; i < res.path.length; i++) movementPath.push(res.path[i]);
      }
      const prev = simMe.pos;
      simMe.pos = res.endSpace;
      if (res.didCrossUp) {
        didCrossUp = true;
        if (char.onPassThroughOpponent) {
          try {
            char.onPassThroughOpponent({
              draw: (p, n) => { if (p && p.id === simMe.id) totalDraws += (n || 1); },
              loseLife: (t, amt) => { if (t && t.id === simOpp.id) directOppLifeLoss += amt; },
              logMsg: () => {},
            }, simMe, simOpp);
          } catch (_) {}
        }
      }
      if (res.wallTruncated) wallTruncated = true;
      return Math.abs(res.endSpace - prev);
    };

    const triggerPreviewMineAlong = (target, spaces) => {
      if (!target || target.id !== simOpp.id || !Array.isArray(simMe.mines) || simMe.mines.length === 0) return;
      for (const sp of spaces) {
        const mIdx = simMe.mines.indexOf(sp);
        if (mIdx !== -1) {
          simMe.mines.splice(mIdx, 1);
          mineBonusLoss += 2;
          effectsSet.add('Mine (−2 Life)');
        }
      }
    };

    const applyOppHitMove = (target, sourcePos, amount, mode) => {
      if (target.id !== simOpp.id) return 0;
      const immune = isPushPullImmune(target);
      if (immune) {
        effectsSet.add('CPU Push/Pull Immune');
        if (mode === 'push' && simMe.exceeded && char.shortPushLifeLoss && amount > 0 && !shortPushTriggered) {
          shortPushTriggered = true;
          shortPushBonusLoss += char.shortPushLifeLoss;
          effectsSet.add(`Thunder God Short Push (−${char.shortPushLifeLoss} Life)`);
        }
        return 0;
      }
      let effAmount = amount;
      if (char.specialHitBonusMoveTowardEdge && (card.type === 'special' || card.type === 'ultra') && effAmount > 0) {
        if (mode === 'push') {
          const dir = sourcePos <= target.pos ? 1 : -1;
          const baseLand = Math.max(0, Math.min(BOARD_SIZE - 1, target.pos + dir * effAmount));
          if ((dir > 0 && baseLand > 4) || (dir < 0 && baseLand < 4)) {
            effAmount += char.specialHitBonusMoveTowardEdge;
          }
        } else {
          const sim = Engine.simulateMovementPath(target.pos, sourcePos, effAmount, mode === 'pull_pass' ? 'advance' : 'close', {});
          const stepDir = sim.endSpace > target.pos ? 1 : (sim.endSpace < target.pos ? -1 : 0);
          if ((stepDir > 0 && sim.endSpace > 4) || (stepDir < 0 && sim.endSpace < 4)) {
            effAmount += char.specialHitBonusMoveTowardEdge;
          }
        }
      }
      const prev = target.pos;
      let res;
      if (mode === 'push') {
        const dir = sourcePos <= target.pos ? 1 : -1;
        const rawPos = target.pos + dir * effAmount;
        const clamped = Math.max(0, Math.min(BOARD_SIZE - 1, rawPos));
        const path = [prev];
        if (clamped !== prev) {
          const step = clamped > prev ? 1 : -1;
          for (let p = prev + step; step > 0 ? p <= clamped : p >= clamped; p += step) path.push(p);
        }
        res = {
          path,
          endSpace: clamped,
          wallTruncated: Math.abs(clamped - prev) < effAmount,
        };
        if ((rawPos < 0 || rawPos > BOARD_SIZE - 1) && char.edgePushLifeLoss && !edgePushTriggered) {
          edgePushTriggered = true;
          edgePushBonusLoss += char.edgePushLifeLoss;
          effectsSet.add(`Edge of the Dohyo (−${char.edgePushLifeLoss} Life)`);
        }
        if (res.wallTruncated && simMe.exceeded && char.shortPushLifeLoss && effAmount > 0 && !shortPushTriggered) {
          shortPushTriggered = true;
          shortPushBonusLoss += char.shortPushLifeLoss;
          effectsSet.add(`Thunder God Short Push (−${char.shortPushLifeLoss} Life)`);
        }
      } else {
        // Pull toward sourcePos: 'pull_pass' (pushToward) or 'pull_nopass' (pullTowardWithoutPassing)
        res = Engine.simulateMovementPath(target.pos, sourcePos, effAmount, mode === 'pull_pass' ? 'advance' : 'close', {});
      }
      if (effAmount > 0 && !pushPullBoostTriggered && Array.isArray(simMe.boostsInPlay) && simMe.boostsInPlay.length > 0 && char.pushPullBoostLifeLoss) {
        const ppLoss = typeof char.pushPullBoostLifeLoss === 'function' ? char.pushPullBoostLifeLoss(simMe) : Number(char.pushPullBoostLifeLoss) || 0;
        if (ppLoss > 0) {
          pushPullBoostTriggered = true;
          pushPullBoostBonusLoss += ppLoss;
          effectsSet.add(`Aegis Bounce (−${ppLoss} Life)`);
        }
      }
      target.pos = res.endSpace;
      if (res.path.length > 1) {
        triggerPreviewMineAlong(target, res.path.slice(1));
      }
      if (!oppHitMovePath) oppHitMovePath = [oppStartPos];
      if (res.path.length > 1) {
        for (let i = 1; i < res.path.length; i++) oppHitMovePath.push(res.path[i]);
      }
      if (target.pos !== oppStartPos) oppPostHitSpace = target.pos;
      if (!oppHitMoveKind) {
        oppHitMoveKind = mode === 'push' ? 'Push CPU' : 'Pull CPU';
        oppHitMoveAmt = effAmount;
      }
      if (res.wallTruncated) oppHitWall = true;
      return Math.abs(target.pos - prev);
    };

    const attackSourcePosOf = (attacker, c) => {
      const aChar = (typeof CHARACTERS !== 'undefined' && CHARACTERS[attacker.characterKey]) || {};
      if (aChar.specialsRangeFromEddie && aChar.usesEddie && attacker.eddiePos != null && c && (c.type === 'special' || c.type === 'ultra')) {
        return attacker.eddiePos;
      }
      return attacker.pos;
    };

    const makeSimEngine = (moveHandlers) => ({
      BOARD_SIZE,
      spaceWord: (n) => `${n} space${n === 1 ? '' : 's'}`,
      range: (a, b) => Math.abs(a.pos - b.pos),
      isAtEdge: (p) => p.pos === 0 || p.pos === BOARD_SIZE - 1,
      gaugeCount: (p) => (p && p.gauge ? p.gauge.length : 0),
      eddieInPlay: (p) => {
        const pChar = (typeof CHARACTERS !== 'undefined' && CHARACTERS[p.characterKey]) || {};
        return !!(pChar.usesEddie && p.eddiePos != null);
      },
      attackSourcePos: (a, c) => attackSourcePosOf(a, c),
      attackRange: (a, d, c) => Math.abs(attackSourcePosOf(a, c) - d.pos),
      spacesBehindAwayFrom: (target, source) => {
        const dir = source.pos <= target.pos ? 1 : -1;
        return dir === 1 ? (BOARD_SIZE - 1 - target.pos) : target.pos;
      },
      activeBoostMods: (p) => (p.id === simMe.id ? computeVisibleBoostMods(mePub) : computeVisibleBoostMods(oppPub)),
      forceValueOfCard,
      advanceSelf: (m, o, amt, allowPass, forced) => moveHandlers.advanceSelf(m, o, amt, allowPass, forced),
      closeSelf: (m, o, amt) => moveHandlers.closeSelf(m, o, amt),
      retreatSelf: (m, o, amt) => moveHandlers.retreatSelf(m, o, amt),
      advanceAsFarAsPossible: (m, o) => moveHandlers.advanceSelf(m, o, BOARD_SIZE, true, false),
      moveChoice: (m, amt) => moveHandlers.advanceSelf(m, m.id === simMe.id ? simOpp : simMe, amt, true, false),
      pushAway: (target, source, amt) => moveHandlers.pushAway(target, source, amt),
      pushAwayFromAttackSource: (a, d, c, amt) => moveHandlers.pushAway(d, { pos: attackSourcePosOf(a, c) }, amt),
      pushToward: (target, source, amt) => moveHandlers.pushToward(target, source, amt),
      pullTowardWithoutPassing: (target, source, amt) => moveHandlers.pullNoPass(target, source, amt),
      gainLife: (p, amt) => {
        if (!p || !amt) return 0;
        const before = p.life;
        p.life = Math.min(p.maxLife, p.life + amt);
        return p.life - before;
      },
      gainKunai: (p, amt) => {
        if (p && p.id === simMe.id) effectsSet.add(`+${amt || 1} Kunai`);
      },
      placeWhirlwind: (p, sp) => {
        if (p && typeof sp === 'number') p.whirlwindPos = sp;
      },
      moveWhirlwindToward: (p, o, amt) => {
        if (!p || p.whirlwindPos == null || !o) return { enteredOpponentSpace: false };
        const dir = o.pos > p.whirlwindPos ? 1 : (o.pos < p.whirlwindPos ? -1 : 0);
        let entered = false;
        for (let i = 0; i < (amt || 0) && dir !== 0; i++) {
          const next = p.whirlwindPos + dir;
          if (next < 0 || next >= BOARD_SIZE) break;
          p.whirlwindPos = next;
          if (next === o.pos) { entered = true; break; }
        }
        return { enteredOpponentSpace: entered };
      },
      removeWhirlwind: (p) => { if (p) p.whirlwindPos = null; },
      takeDamageNonLethal: (p, amt) => {
        if (!p || !amt) return;
        p.life = Math.max(1, p.life - amt);
      },
      grantAdvantage: (p) => {
        if (p && p.id === simMe.id) effectsSet.add('+Advantage');
      },
      draw: (p, n) => {
        if (p && p.id === simMe.id) totalDraws += (n || 1);
      },
      randomDiscardFromHand: (p, n) => {
        const amt = Math.max(0, n | 0);
        if (p && p.id === simOpp.id) oppDiscards += amt;
        if (p && Array.isArray(p.hand) && amt > 0) {
          const drop = Math.min(amt, p.hand.length);
          for (let i = 0; i < drop; i++) {
            const c = p.hand.pop();
            if (c && Array.isArray(p.discard)) p.discard.push(c);
          }
        }
      },
      discardAllHand: (p) => {
        if (p && p.id === simOpp.id) effectsSet.add('CPU discards hand');
        if (p && p.id === simMe.id) effectsSet.add('You discard hand');
        if (p && Array.isArray(p.hand)) {
          if (Array.isArray(p.discard)) p.discard.push(...p.hand);
          p.hand.length = 0;
        }
      },
      discardFromHand: (p, uid) => {
        if (!p || !Array.isArray(p.hand)) return null;
        const idx = p.hand.findIndex((c) => c && c.uid === uid);
        if (idx === -1) return null;
        const [removed] = p.hand.splice(idx, 1);
        if (removed && Array.isArray(p.discard)) p.discard.push(removed);
        return removed;
      },
      sealCardFromHand: () => null,
      spendGaugeIfAble: (p, n) => {
        if (!p || p.gauge.length < n) return false;
        p.gauge.splice(p.gauge.length - n, n);
        return true;
      },
      addTopDeckToGauge: (p) => { if (p && p.id === simMe.id) effectsSet.add('+1 Gauge'); },
      addLowestCardFromHandToGauge: () => null,
      discardOpponentContinuousBoost: () => { effectsSet.add('Discard CPU boost'); },
      reviveBestContinuousBoostFromDiscard: (player, opponent = null, _src = '', reviveOpts = {}) => {
        if (!player || !Array.isArray(player.discard)) return null;
        let cands = player.discard.filter(c => c && c.boost && c.boost.continuous);
        if (cands.length === 0) return null;
        const score = (c) => {
          const b = c.boost || {};
          const sm = b.statMods || {};
          return (sm.pow || 0) * 1.5 + (sm.spd || 0) * 1.4 + (sm.arm || 0) * 1.1 + (sm.grd || 0) * 0.45 +
            (b.rangeMaxBonus || 0) * 1.5 + (b.ignoreArmor ? 2 : 0) + (b.ignoreGuard ? 2 : 0) +
            (b.stunImmune ? 2 : 0) + (b.grantsBeforeAdvance || b.grantsBeforeClose || b.grantsBeforePull || b.grantsBeforeRetreat ? 1.5 : 0) +
            (typeof b.onHit === 'function' ? 1 : 0) + (typeof b.onEndOfStrike === 'function' ? 1 : 0);
        };
        if (reviveOpts && reviveOpts.attackCard && Array.isArray(reviveOpts.attackCard.range) && opponent) {
          const dist = Math.abs(player.pos - opponent.pos);
          const baseMin = reviveOpts.attackCard.range[0];
          const baseMax = reviveOpts.attackCard.range[1];
          let curMinR = baseMin;
          let curMaxR = baseMax;
          for (const bp of (player.boostsInPlay || [])) {
            const bb = bp && bp.card && bp.card.boost;
            if (!bb) continue;
            if (bb.rangeMinBonus) curMinR += bb.rangeMinBonus;
            if (bb.rangeMaxBonus) curMaxR += bb.rangeMaxBonus;
          }
          const clampMin = (v) => Math.max(baseMin === 0 ? 0 : 1, v);
          if (dist >= clampMin(curMinR) && dist <= curMaxR) {
            cands = cands.filter(c => {
              const cb = c.boost || {};
              const newMinR = clampMin(curMinR + (cb.rangeMinBonus || 0));
              const newMaxR = curMaxR + (cb.rangeMaxBonus || 0);
              return dist >= newMinR && dist <= newMaxR;
            });
          }
          if (cands.length === 0) return null;
        }
        const best = cands.reduce((a, b) => (score(b) > score(a) ? b : a));
        if (reviveOpts && reviveOpts.attackCard && reviveOpts.optional !== false && score(best) <= 0) return null;
        const idx = player.discard.indexOf(best);
        if (idx !== -1) player.discard.splice(idx, 1);
        player.boostsInPlay.push({ card: best });
        if (reviveOpts && reviveOpts.runImmediate && best.boost && best.boost.nowDraw && player.id === simMe.id) {
          totalDraws += best.boost.nowDraw;
        }
        return best;
      },
      placeEddie: (p, space) => {
        if (p && Number.isInteger(space)) {
          p.eddiePos = space;
          return 1;
        }
        return 0;
      },
      upgradeGalsia: (owner, count = 1) => {
        if (!owner || !Array.isArray(owner.galsias) || owner.galsias.length === 0 || count <= 0) return 0;
        const oppObj = (typeof simOpp !== 'undefined' && simOpp && simOpp.id !== owner.id)
          ? simOpp
          : ((typeof simMe !== 'undefined' && simMe && simMe.id !== owner.id) ? simMe : null);
        const oppPos = oppObj && oppObj.pos != null ? oppObj.pos : owner.pos;
        const unbuffed = owner.galsias
          .filter(g => !g.buffed)
          .sort((a, b) => Math.abs(a.pos - oppPos) - Math.abs(b.pos - oppPos));
        let up = 0;
        for (let i = 0; i < Math.min(count, unbuffed.length); i++) {
          unbuffed[i].buffed = true;
          up += 1;
        }
        return up;
      },
      placeGalsia: (owner, space, buffed = false) => {
        if (!owner || !Number.isInteger(space)) return false;
        if (!Array.isArray(owner.galsias)) owner.galsias = [];
        const existing = owner.galsias.find(g => g.pos === space);
        if (existing) {
          if (buffed) existing.buffed = true;
          return true;
        }
        if (owner.galsias.length >= 2) owner.galsias.shift();
        owner.galsias.push({ pos: space, buffed: !!buffed });
        return true;
      },
      shuffleDeck: () => {},
      forceExceed: () => { effectsSet.add('Exceed!'); },
      setReading: () => {},
      recordHandReveal: () => {},
      peekTopN: () => [],
      playForcedBoost: () => {},
      addTopDiscardToFuha: (p) => { if (p && p.id === simMe.id && (simMe.fuhaCards || []).length < 3) effectsSet.add('+1 Fuha'); },
      usesPoison: (p) => !!(p && typeof CHARACTERS !== 'undefined' && CHARACTERS[p.characterKey] && CHARACTERS[p.characterKey].usesPoison),
      inflictPoison: (source, target) => {
        if (!target || target.poisoned) return false;
        target.poisoned = true;
        if (target.id === simOpp.id) effectsSet.add('Inflict Poisoned');
        return true;
      },
      removePoison: (target) => {
        if (!target || !target.poisoned) return false;
        target.poisoned = false;
        if (target.id === simOpp.id) effectsSet.add('Remove Poisoned');
        return true;
      },
      placePoisonCloud: (owner, space) => {
        if (!owner || space < 0 || space >= BOARD_SIZE) return false;
        if (owner.id === simMe.id) effectsSet.add('Place Poison Cloud');
        return true;
      },
      loseLife: (target, amt) => {
        if (!target || !amt) return;
        if (target.id === simOpp.id) directOppLifeLoss += amt;
        else target.life = Math.max(0, target.life - amt);
      },
      logMsg: () => {},
    });

    const beforeEngine = makeSimEngine({
      advanceSelf: (m, o, amt, allowPass) => { if (m.id === simMe.id) applyBeforeMove(amt, allowPass ? 'advance' : 'close'); },
      closeSelf: (m, o, amt) => { if (m.id === simMe.id) applyBeforeMove(amt, 'close'); },
      retreatSelf: (m, o, amt) => { if (m.id === simMe.id) applyBeforeMove(amt, 'retreat'); },
      pushAway: (target, source, amt) => {
        if (target && target.id === simOpp.id && !stats.oppMovementImmune) {
          applyOppHitMove(simOpp, source ? source.pos : simMe.pos, amt, 'push');
        }
      },
      pushToward: (target, source, amt) => {
        if (target && target.id === simOpp.id && !stats.oppMovementImmune) {
          applyOppHitMove(simOpp, source ? source.pos : simMe.pos, amt, 'pull_pass');
        }
      },
      pullNoPass: (target, source, amt) => {
        if (target && target.id === simOpp.id && !stats.oppMovementImmune) {
          applyOppHitMove(simOpp, source ? source.pos : simMe.pos, amt, 'pull_nopass');
        }
      },
    });

    const simCtx = {
      engine: beforeEngine,
      attacker: simMe,
      defender: simOpp,
      attackerCard: card,
      defenderCard: null,
      strikeInitiator: isInitiator ? simMe : simOpp,
      sideSwapped: false,
      powBonus: 0,
      ignoreGuardThisHit: false,
      hitLanded: false,
      selfCannotHit: false,
      criticalPaid: criticalActive,
      attStats: stats,
      defStats: { pow: 0, spd: 0, arm: stats.oppVisibleArm, grd: stats.oppVisibleGrd },
      advance: (amt) => applyBeforeMove(amt, 'advance'),
      close: (amt) => applyBeforeMove(amt, 'close'),
      retreat: (amt) => applyBeforeMove(amt, 'retreat'),
      push: () => {},
      pull: () => {},
    };

    // 1. Boost-granted Before movement
    const preBeforeBoostSig = (simMe.boostsInPlay || []).map(b => b.card && b.card.key).join(',');
    for (const b of simMe.boostsInPlay) {
      if (b.card && b.card.boost && b.card.boost.wallJumpEdgeBonus && (simMe.pos === 0 || simMe.pos === BOARD_SIZE - 1)) {
        applyBeforeMove(2, 'advance');
      }
      const bonus = b.card && b.card.boost && b.card.boost.grantsNormalsBeforeAdvance;
      if (bonus && card.type === 'normal') {
        const beforeSide = simMe.pos < simOpp.pos;
        applyBeforeMove(bonus, 'advance');
        if (beforeSide !== (simMe.pos < simOpp.pos)) simCtx.sideSwapped = true;
      }
      const allAdv = b.card && b.card.boost && b.card.boost.grantsBeforeAdvance;
      if (allAdv) {
        const beforeSide = simMe.pos < simOpp.pos;
        applyBeforeMove(allAdv, 'advance');
        if (beforeSide !== (simMe.pos < simOpp.pos)) simCtx.sideSwapped = true;
      }
      const edgeAdv = b.card && b.card.boost && b.card.boost.grantsBeforeAdvanceIfAtEdge;
      if (edgeAdv && (simMe.pos === 0 || simMe.pos === BOARD_SIZE - 1)) {
        const beforeSide = simMe.pos < simOpp.pos;
        applyBeforeMove(edgeAdv, 'advance');
        if (beforeSide !== (simMe.pos < simOpp.pos)) simCtx.sideSwapped = true;
      }
      const closeBonus = b.card && b.card.boost && b.card.boost.grantsBeforeCloseWithBonus;
      if (closeBonus) {
        const moved = applyBeforeMove(closeBonus.amount, 'close');
        if (moved < closeBonus.amount) powBonus += closeBonus.pow || 0;
      }
      const closeAmt = b.card && b.card.boost && b.card.boost.grantsBeforeClose;
      if (closeAmt) {
        applyBeforeMove(closeAmt, 'close');
      }
      const pullAmt = b.card && b.card.boost && b.card.boost.grantsBeforePull;
      if (pullAmt && !stats.oppMovementImmune) {
        applyOppHitMove(simOpp, simMe.pos, pullAmt, 'pull_nopass');
      }
      const retAmt = b.card && b.card.boost && b.card.boost.grantsBeforeRetreat;
      if (retAmt) {
        applyBeforeMove(retAmt, 'retreat');
      }
      const boostMoveSpec = b.card && b.card.boost && b.card.boost.grantsBeforeInteractiveMove;
      if (boostMoveSpec && boostMoveSpec.kind === 'advance_or_retreat') {
        const amt = boostMoveSpec.amount || 2;
        const cappedAmt = cappedSelfMove(simMe, simOpp, amt, false);
        const oppBlocksPass = Array.isArray(simOpp.boostsInPlay) && simOpp.boostsInPlay.some((ob) => ob && ob.card && ob.card.boost && ob.card.boost.blocksOpponentPassThrough);
        const minR = stats.minRange != null ? stats.minRange : 1;
        const maxR = stats.maxRange != null ? stats.maxRange : 1;
        const dirs = boostMoveSpec.optional === false ? ['advance', 'retreat'] : ['stay', 'advance', 'retreat'];
        let bestDir = dirs[0];
        let bestScore = -Infinity;
        for (const dir of dirs) {
          const endPos = dir === 'stay'
            ? simMe.pos
            : Engine.simulateMovementPath(simMe.pos, simOpp.pos, cappedAmt, dir, dir === 'advance' && oppBlocksPass ? { blocksPassThrough: true } : {}).endSpace;
          const d = Math.abs(endPos - simOpp.pos);
          const inBand = d >= minR && d <= maxR && !stats.oppRangeImmune.includes(d);
          const sc = (inBand ? 10 : -Math.min(Math.abs(d - minR), Math.abs(d - maxR))) - Math.abs(endPos - 4) * 0.1;
          if (sc > bestScore) { bestScore = sc; bestDir = dir; }
        }
        if (bestDir !== 'stay' && cappedAmt > 0) {
          const beforeSide = simMe.pos < simOpp.pos;
          applyBeforeMove(amt, bestDir);
          if (beforeSide !== (simMe.pos < simOpp.pos)) simCtx.sideSwapped = true;
        }
      }
    }

    // 2. Character Before hook
    if (char.attackBeforeHook) {
      const hookSrc = String(char.attackBeforeHook);
      const needsExceed = /attacker\.exceeded/.test(hookSrc);
      const needsSpecOrUltra = /type\s*!==\s*['"]special['"]/.test(hookSrc);
      if (/wasHit/.test(hookSrc) && (!needsExceed || simMe.exceeded) && (!needsSpecOrUltra || card.type === 'special' || card.type === 'ultra')) {
        effectsSet.add('If Hit (Not Stunned): +POW');
      }
      try {
        char.attackBeforeHook(simCtx, { initiator: isInitiator, fromWildSwing: !!opts.fromWildSwing });
      } catch (_) {}
    }

    // 3. Card Before hook & Critical Before hook
    if (card.key === 'rashid_altair') {
      applyBeforeMove(1, 'advance');
      if (simMe.whirlwindPos != null && (simMe.whirlwindPos === simMe.pos || simMe.whirlwindPos === simOpp.pos)) {
        powBonus += 2;
        simCtx.ignoreGuardThisHit = true;
      }
    }
    if (card.hooks && card.hooks.before) {
      try {
        card.hooks.before(simCtx);
      } catch (_) {}
    }
    const postBeforeBoostSig = (simMe.boostsInPlay || []).map(b => b.card && b.card.key).join(',');
    if (postBeforeBoostSig !== preBeforeBoostSig) {
      const refreshed = computeVisibleStats(simMe, simOpp, mePub, oppPub, card, {
        ...opts,
        fromChargedCard,
        fuhaSpent: clampedFuhaSpent,
        kunaiMode: clampedKunaiMode,
        isInitiator,
        criticalActive,
      });
      Object.assign(stats, refreshed);
    }
    if (card.hooks && card.hooks.beforeInteractiveMove) {
      const spec = card.hooks.beforeInteractiveMove;
      const minR = stats.minRange != null ? stats.minRange : 1;
      const maxR = stats.maxRange != null ? stats.maxRange : 1;
      const oppBlocksPass = Array.isArray(simOpp.boostsInPlay) && simOpp.boostsInPlay.some((b) => b && b.card && b.card.boost && b.card.boost.blocksOpponentPassThrough);
      if (spec.kind === 'advance' || spec.kind === 'self_advance') {
        const minSt = spec.min || 0;
        const maxSt = spec.max || 3;
        const avoidsCross = !!card.hooks.selfCannotHitIfSideSwap;
        const wantsCross = !avoidsCross && !!(card.hooks.bonusIfSideSwapped || simMe.exceeded || (criticalActive && card.key === 'blanka_rolling_attack'));
        let bestSteps = minSt;
        let bestScore = -Infinity;
        for (let st = minSt; st <= maxSt; st++) {
          const cappedAmt = cappedSelfMove(simMe, simOpp, st, false);
          const simRes = Engine.simulateMovementPath(simMe.pos, simOpp.pos, cappedAmt, 'advance', oppBlocksPass ? { blocksPassThrough: true } : {});
          const d = Math.abs(simRes.endSpace - simOpp.pos);
          const inBand = d >= minR && d <= maxR && !stats.oppRangeImmune.includes(d) && !(avoidsCross && simRes.didCrossUp);
          let sc = (inBand ? 10 : -Math.abs(d - minR)) + (wantsCross && simRes.didCrossUp ? 3 : 0);
          if (sc > bestScore) { bestScore = sc; bestSteps = st; }
        }
        if (bestSteps > 0) {
          const beforeSide = simMe.pos < simOpp.pos;
          applyBeforeMove(bestSteps, 'advance');
          if (beforeSide !== (simMe.pos < simOpp.pos)) simCtx.sideSwapped = true;
        }
      } else if (spec.kind === 'retreat' || spec.kind === 'self_retreat') {
        const minSt = spec.min || 1;
        const maxSt = spec.max || 2;
        let bestSteps = minSt;
        let bestScore = -Infinity;
        for (let st = minSt; st <= maxSt; st++) {
          const cappedAmt = cappedSelfMove(simMe, simOpp, st, false);
          const simRes = Engine.simulateMovementPath(simMe.pos, simOpp.pos, cappedAmt, 'retreat', {});
          const d = Math.abs(simRes.endSpace - simOpp.pos);
          const inBand = d >= minR && d <= maxR && !stats.oppRangeImmune.includes(d);
          const sc = (inBand ? 10 : -Math.min(Math.abs(d - minR), Math.abs(d - maxR))) - Math.abs(simRes.endSpace - 4) * 0.1;
          if (sc > bestScore) { bestScore = sc; bestSteps = st; }
        }
        if (bestSteps > 0) {
          applyBeforeMove(bestSteps, 'retreat');
        }
      } else if (spec.kind === 'teleport') {
        const maxDist = spec.maxDist || 3;
        let bestSpace = simMe.pos;
        let bestScore = -Infinity;
        for (let sp = Math.max(0, simMe.pos - maxDist); sp <= Math.min(BOARD_SIZE - 1, simMe.pos + maxDist); sp++) {
          if (sp === simOpp.pos) continue;
          const d = Math.abs(sp - simOpp.pos);
          const inBand = d >= minR && d <= maxR && !stats.oppRangeImmune.includes(d);
          const sc = (inBand ? 10 : -Math.abs(d - minR)) - Math.abs(sp - 4) * 0.1;
          if (sc > bestScore) { bestScore = sc; bestSpace = sp; }
        }
        if (bestSpace !== simMe.pos) {
          const beforeSide = simMe.pos < simOpp.pos;
          beforeMoveKind = 'Teleport';
          beforeMoveReq = Math.abs(bestSpace - simMe.pos);
          simMe.pos = bestSpace;
          movementPath.push(bestSpace);
          if (beforeSide !== (simMe.pos < simOpp.pos)) {
            didCrossUp = true;
            simCtx.sideSwapped = true;
          }
        }
      } else if (spec.kind === 'move_adjacent') {
        const adj = [simOpp.pos - 1, simOpp.pos + 1].filter(sp =>
          sp >= 0 && sp < BOARD_SIZE && sp !== simOpp.pos && sp !== simMe.pos
        );
        if (adj.length > 0) {
          // Prefer keeping center control (closest to center space 4)
          const bestSpace = adj.reduce((best, sp) => (Math.abs(sp - 4) < Math.abs(best - 4) ? sp : best), adj[0]);
          const beforeSide = simMe.pos < simOpp.pos;
          beforeMoveKind = spec.isPlace ? 'Place Adjacent' : 'Move Adjacent';
          beforeMoveReq = Math.abs(bestSpace - simMe.pos);
          simMe.pos = bestSpace;
          movementPath.push(bestSpace);
          if (!spec.isPlace && beforeSide !== (simMe.pos < simOpp.pos)) {
            didCrossUp = true;
            simCtx.sideSwapped = true;
          }
        }
      } else if (spec.kind === 'advance_or_retreat') {
        const amt = spec.amount || 2;
        const cappedAmt = cappedSelfMove(simMe, simOpp, amt, false);
        let bestDir = 'advance';
        let bestScore = -Infinity;
        for (const dir of ['advance', 'retreat']) {
          const simRes = Engine.simulateMovementPath(simMe.pos, simOpp.pos, cappedAmt, dir, dir === 'advance' && oppBlocksPass ? { blocksPassThrough: true } : {});
          const d = Math.abs(simRes.endSpace - simOpp.pos);
          const inBand = d >= minR && d <= maxR && !stats.oppRangeImmune.includes(d);
          const sc = (inBand ? 10 : -Math.min(Math.abs(d - minR), Math.abs(d - maxR))) - Math.abs(simRes.endSpace - 4) * 0.1;
          if (sc > bestScore) { bestScore = sc; bestDir = dir; }
        }
        if (amt > 0) {
          const beforeSide = simMe.pos < simOpp.pos;
          applyBeforeMove(amt, bestDir);
          if (beforeSide !== (simMe.pos < simOpp.pos)) simCtx.sideSwapped = true;
        }
      } else if (spec.kind === 'push_or_pull') {
        const amt = spec.amount || 2;
        if (!stats.oppMovementImmune && amt > 0) {
          const pullRes = Engine.simulateMovementPath(simOpp.pos, simMe.pos, amt, 'close', {});
          const pushRes = Engine.simulateMovementPath(simOpp.pos, simMe.pos, amt, 'retreat', {});
          const dPull = Math.abs(pullRes.endSpace - simMe.pos);
          const dPush = Math.abs(pushRes.endSpace - simMe.pos);
          const pullHit = dPull >= minR && dPull <= maxR && !stats.oppRangeImmune.includes(dPull);
          const pushHit = dPush >= minR && dPush <= maxR && !stats.oppRangeImmune.includes(dPush);
          const chosenMode = (!pullHit && pushHit) ? 'push' : 'pull_nopass';
          applyOppHitMove(simOpp, simMe.pos, amt, chosenMode);
        }
      } else if (spec.kind === 'self_pull') {
        const minPull = spec.min != null ? spec.min : 1;
        const maxPull = spec.max != null ? spec.max : 2;
        if (!stats.oppMovementImmune && maxPull > 0) {
          let bestAmt = maxPull;
          let bestScore = -Infinity;
          for (let amt = minPull; amt <= maxPull; amt++) {
            const pullRes = Engine.simulateMovementPath(simOpp.pos, simMe.pos, amt, 'close', {});
            const d = Math.abs(pullRes.endSpace - simMe.pos);
            const inBand = d >= minR && d <= maxR && !stats.oppRangeImmune.includes(d);
            const sc = (inBand ? 10 : -Math.min(Math.abs(d - minR), Math.abs(d - maxR))) - Math.abs(pullRes.endSpace - 4) * 0.1;
            if (sc > bestScore) { bestScore = sc; bestAmt = amt; }
          }
          if (bestAmt > 0) {
            applyOppHitMove(simOpp, simMe.pos, bestAmt, 'pull_nopass');
          }
        }
      }
    }
    if (criticalActive && card.critical && card.critical.before) {
      try {
        card.critical.before(simCtx);
      } catch (_) {}
    }

    // 4. Optional Before branch (when toggled on)
    if (useOptionalBranch && card.hooks && card.hooks.beforeGaugeSpend) {
      const bgs = optionalBranches.find((b) => b.id === 'beforeGaugeSpend');
      if (bgs && bgs.max > 0) {
        const amt = bgs.max * (bgs.perGauge || 1);
        if (bgs.powPerGauge) powBonus += bgs.max * bgs.powPerGauge;
        if (bgs.effect === 'pull') {
          applyOppHitMove(simOpp, simMe.pos, amt, 'pull_nopass');
          effectsSet.add(`Pull ${amt} (${bgs.max}G)`);
        } else if (bgs.effect === 'close') {
          applyBeforeMove(amt, 'close');
          effectsSet.add(`Close ${amt} (${bgs.max}G)`);
        } else if (bgs.effect === 'advance') {
          applyBeforeMove(amt, 'advance');
          effectsSet.add(`Advance ${amt} (${bgs.max}G)`);
        }
      }
    }
    if (useOptionalBranch && char.beforeOptionalForceSpendForPull && simMe.exceeded && maxAffordableHandForce(simMe, 1) >= 1) {
      applyOppHitMove(simOpp, simMe.pos, char.beforeOptionalForceSpendForPull, 'pull_pass');
      effectsSet.add(`Exceed Pull ${char.beforeOptionalForceSpendForPull} (1F)`);
    }
    if (useOptionalBranch && card.hooks && card.hooks.optionalRetreat) {
      applyBeforeMove(card.hooks.optionalRetreat, 'retreat');
    }

    let guyPassThroughPowApplied = 0;
    if (simMe.strikeState && simMe.strikeState.guyExceedPassThroughPow) {
      guyPassThroughPowApplied = simMe.strikeState.guyExceedPassThroughPow;
      powBonus += guyPassThroughPowApplied;
    }
    if (simCtx.sideSwapped) didCrossUp = true;
    if (card.hooks && card.hooks.selfCannotHitIfSideSwap && didCrossUp) {
      simCtx.selfCannotHit = true;
    }
    if (card.hooks && card.hooks.bonusIfSideSwapped && didCrossUp) {
      const bsw = card.hooks.bonusIfSideSwapped;
      if (bsw.pow) powBonus += bsw.pow;
      if (bsw.grd) stats.grd += bsw.grd;
      if (bsw.ignoreGuard) simCtx.ignoreGuardThisHit = true;
    }
    const postBeforeSpace = simMe.pos;
    // Re-evaluate Live-Range/Edge character attackStatMods after Before: movement (matches engine.js).
    {
      const prevDist = Math.abs(mePub.pos - oppPub.pos);
      const nextDist = Math.abs(postBeforeSpace - simOpp.pos);
      const prevOppAtEdge = oppPub.pos === 0 || oppPub.pos === BOARD_SIZE - 1;
      const nextOppAtEdge = simOpp.pos === 0 || simOpp.pos === BOARD_SIZE - 1;
      if (char.attackStatMods && char.attackStatModsDynamicRange === true && (nextDist !== prevDist || nextOppAtEdge !== prevOppAtEdge || simOpp.pos !== oppPub.pos)) {
        const oldM = char.attackStatMods(simMe, card, { initiator: isInitiator, fromWildSwing: !!opts.fromWildSwing, dist: prevDist, oppAtEdge: prevOppAtEdge, oppPos: oppPub.pos, opponent: simOpp }) || {};
        const newM = char.attackStatMods(simMe, card, { initiator: isInitiator, fromWildSwing: !!opts.fromWildSwing, dist: nextDist, oppAtEdge: nextOppAtEdge, oppPos: simOpp ? simOpp.pos : null, opponent: simOpp }) || {};
        stats.pow += (newM.pow || 0) - (oldM.pow || 0);
        stats.arm += (newM.arm || 0) - (oldM.arm || 0);
        stats.grd += (newM.grd || 0) - (oldM.grd || 0);
        if (newM.ignoreArmor && !oldM.ignoreArmor) stats.ignoreArmor = true;
        else if (!newM.ignoreArmor && oldM.ignoreArmor && !stats._nonCharIgnoreArmor) stats.ignoreArmor = false;
        if (newM.ignoreGuard && !oldM.ignoreGuard) stats.ignoreGuard = true;
        else if (!newM.ignoreGuard && oldM.ignoreGuard && !stats._nonCharIgnoreGuard) stats.ignoreGuard = false;
      }
    }
    if (simMe.strikeState.unhittable) effectsSet.add('Unhittable (Cross-Up)');

    // 5. Range & Hit validation (Zato-1 Specials/Ultras measure from Eddie if in play)
    const usesEddie = !!(char.specialsRangeFromEddie && char.usesEddie && simMe.eddiePos != null && (card.type === 'special' || card.type === 'ultra'));
    const attackOrigin = usesEddie ? simMe.eddiePos : postBeforeSpace;
    const postBeforeDist = Math.abs(attackOrigin - simOpp.pos);
    if (card.hooks && card.hooks.liveRangePowBonus && postBeforeDist === card.hooks.liveRangePowBonus.range) {
      powBonus += card.hooks.liveRangePowBonus.pow || 0;
    }

    const hitboxSpaces = computeHitboxSpaces(attackOrigin, stats.minRange, stats.maxRange, card);
    const passiveRangeInclude = !!(char.sideSwapRangeInclude && didCrossUp) || !!(card.rangeIncludeIfSideSwapped && didCrossUp);
    const burstTimeBlocked = !!(card.noHitWithoutContinuousBoost && !(simMe.boostsInPlay || []).some((b) => !b.ownerId || b.ownerId === simMe.id));
    const rangeImmune = stats.oppRangeImmune.includes(postBeforeDist);

    const attHasRangeBoost = Array.isArray(simMe.boostsInPlay) && simMe.boostsInPlay.some((b) =>
      b && b.card && b.card.boost && ((b.card.boost.rangeMaxBonus || 0) > 0 || (b.card.boost.rangeMinBonus || 0) < 0)
    );
    const excludedByRangeGap = !!(Array.isArray(card.rangeExclude) && card.rangeExclude.includes(postBeforeDist) && !attHasRangeBoost && !(simMe.strikeState && simMe.strikeState.setOptionRangeBonus > 0));
    const inPrintedOrBonusBand = !excludedByRangeGap && !!(stats.minRange != null && stats.maxRange != null && postBeforeDist >= stats.minRange && postBeforeDist <= stats.maxRange);
    const hitBySideSwap = !excludedByRangeGap && !inPrintedOrBonusBand && passiveRangeInclude;
    if (hitBySideSwap && !hitboxSpaces.includes(simOpp.pos)) {
      hitboxSpaces.push(simOpp.pos);
    }

    let missReason = null;
    let missReasonLabel = null;
    if (isFatality && !isInitiator) {
      missReason = 'always_miss';
      missReasonLabel = 'Fatality: Initiator Only';
    } else if (isFatality && oppPub.life > (card.fatalityThreshold != null ? card.fatalityThreshold : 8)) {
      missReason = 'always_miss';
      missReasonLabel = `Opponent above ≤${card.fatalityThreshold != null ? card.fatalityThreshold : 8} HP threshold`;
    } else if (char.invalidStrikeCard && char.invalidStrikeCard(simMe, card)) {
      missReason = 'invalid';
      missReasonLabel = 'Invalid Strike Card';
    } else if (card.alwaysMiss) {
      missReason = 'always_miss';
      missReasonLabel = 'Cannot Hit (Defense/Utility)';
    } else if (burstTimeBlocked) {
      missReason = 'no_continuous_boost';
      missReasonLabel = 'Needs Continuous Boost';
    } else if (simCtx.selfCannotHit) {
      missReason = 'self_cannot_hit';
      missReasonLabel = 'Crossed Past (Cannot Hit)';
    } else if (rangeImmune) {
      missReason = 'range_immune';
      missReasonLabel = `CPU Range Immune at Rng ${postBeforeDist}`;
    } else if (excludedByRangeGap) {
      missReason = 'out_of_range';
      missReasonLabel = `Range gap skips Rng ${postBeforeDist}`;
    } else if (!inPrintedOrBonusBand && !passiveRangeInclude) {
      missReason = 'out_of_range';
      missReasonLabel = `Out of Range (Dist ${postBeforeDist} vs Rng ${formatRangeBand(stats.minRange, stats.maxRange)})`;
    }
    const willWhiff = missReason !== null;

    const initialOrigin = usesEddie ? simMe.eddiePos : startPos;
    const initialOriginDist = Math.abs(initialOrigin - oppStartPos);
    const initiallyInRange = !!(stats.minRange != null && stats.maxRange != null && initialOriginDist >= stats.minRange && initialOriginDist <= stats.maxRange);
    const hitByBeforeMove = !willWhiff && !initiallyInRange && (postBeforeSpace !== startPos || hitBySideSwap);

    // 6. Hit hooks (only when expected to connect) — runs BEFORE damage math in engine.js
    const hitEngine = makeSimEngine({
      advanceSelf: (m, o, amt, allowPass) => {
        if (m.id === simOpp.id) applyOppHitMove(m, o.pos, amt, allowPass ? 'pull_pass' : 'pull_nopass');
        else if (m.id === simMe.id) {
          const cappedAmt = cappedSelfMove(simMe, simOpp, amt, false);
          const r = Engine.simulateMovementPath(simMe.pos, simOpp.pos, cappedAmt, 'advance', {});
          simMe.pos = r.endSpace;
          if (r.didCrossUp) {
            didCrossUp = true;
            if (char.onPassThroughOpponent) {
              try {
                char.onPassThroughOpponent({
                  draw: (p, n) => { if (p && p.id === simMe.id) totalDraws += (n || 1); },
                  loseLife: (t, amt2) => { if (t && t.id === simOpp.id) directOppLifeLoss += amt2; },
                  logMsg: () => {},
                }, simMe, simOpp);
              } catch (_) {}
            }
          }
        }
      },
      closeSelf: (m, o, amt) => {
        if (m.id === simOpp.id) applyOppHitMove(m, o.pos, amt, 'pull_nopass');
        else if (m.id === simMe.id) {
          const cappedAmt = cappedSelfMove(simMe, simOpp, amt, false);
          const r = Engine.simulateMovementPath(simMe.pos, simOpp.pos, cappedAmt, 'close', {});
          simMe.pos = r.endSpace;
        }
      },
      retreatSelf: (m, o, amt) => {
        if (m.id === simMe.id) {
          const cappedAmt = cappedSelfMove(simMe, simOpp, amt, false);
          const r = Engine.simulateMovementPath(simMe.pos, simOpp.pos, cappedAmt, 'retreat', {});
          simMe.pos = r.endSpace;
        }
      },
      pushAway: (target, source, amt) => {
        const moved = applyOppHitMove(target, source.pos, amt, 'push');
        if (char.pushDrawCards && target.id === simOpp.id && !isPushPullImmune(simOpp) && amt > 0 && !pushDrawAdded) {
          pushDrawAdded = true;
          totalDraws += char.pushDrawCards;
        }
        return moved;
      },
      pushToward: (target, source, amt) => applyOppHitMove(target, source.pos, amt, 'pull_pass'),
      pullNoPass: (target, source, amt) => applyOppHitMove(target, source.pos, amt, 'pull_nopass'),
    });

    if (!willWhiff) {
      const oppOnWhirlwindAtHitStart = !!(char.usesWhirlwind && simMe.whirlwindPos != null && simOpp.pos === simMe.whirlwindPos);
      const hitCtx = {
        ...simCtx,
        engine: hitEngine,
        hitLanded: true,
        hitRange: postBeforeDist,
        beforeForceSpent: (useOptionalBranch && card.hooks && card.hooks.beforeOptionalForceSpendForPow)
          ? maxAffordableHandForce(simMe, card.hooks.beforeOptionalForceSpendForPow.max || 1)
          : 0,
        push: (amt) => applyOppHitMove(simOpp, simMe.pos, amt, 'push'),
        pull: (amt) => applyOppHitMove(simOpp, simMe.pos, amt, 'pull_pass'),
      };

      if (card.hooks && card.hooks.hitSelfMove) {
        const hm = card.hooks.hitSelfMove;
        if (hm.mode === 'close_or_retreat') {
          effectsSet.add(`Hit: Close/Retreat ${hm.amount || 1}`);
        } else if (hm.amount && !hm.max) {
          effectsSet.add(`Hit: Move ${hm.amount}`);
        } else if (hm.min != null && hm.min > 0) {
          effectsSet.add(`Hit: Move ${hm.min}–${hm.max || hm.min}`);
        } else {
          effectsSet.add(`Hit: Move up to ${hm.max || 2}`);
        }
      }
      if (card.hooks && card.hooks.interactiveHit === 'grasp_move' && (!card.hooks.interactiveHitOnlyIfSideSwapped || didCrossUp)) {
        const mMin = card.hooks.moveMin != null ? card.hooks.moveMin : 1;
        const mMax = card.hooks.moveMax != null ? card.hooks.moveMax : 2;
        const forceDir = card.hooks.moveForceDirection || null;
        if (forceDir && mMin === mMax) {
          const moved = applyOppHitMove(simOpp, simMe.pos, mMax, forceDir === 'advance' ? 'pull_pass' : 'push');
          if (card.hooks.afterInteractiveMove) {
            try { card.hooks.afterInteractiveMove(hitCtx, moved); } catch (_) {}
          }
        } else {
          const dirText = forceDir === 'advance' ? 'Pull' : (forceDir === 'retreat' ? 'Push' : 'Push/Pull');
          const rangeTxt = mMin === mMax ? `${mMax}` : `${mMin}–${mMax}`;
          if (card.hooks.thenPush && card.hooks.afterInteractiveMove) {
            effectsSet.add(`${dirText} CPU ${rangeTxt}, then Push ${card.hooks.thenPush}`);
            try { card.hooks.afterInteractiveMove(hitCtx, 0); } catch (_) {}
          } else {
            oppHitMoveKind = `${dirText} CPU ${rangeTxt} (Choice)`;
            effectsSet.add(`${dirText} CPU ${rangeTxt} (Choice)`);
            if (forceDir !== 'advance' && char.pushDrawCards && !isPushPullImmune(simOpp) && !pushDrawAdded) {
              effectsSet.add(`Push \u2192 Draw ${char.pushDrawCards} (Broadsword Reach)`);
            }
            if (card.hooks.afterInteractiveMove) {
              try { card.hooks.afterInteractiveMove(hitCtx, 0); } catch (_) {}
            }
          }
        }
      } else if (card.hooks && card.hooks.hit) {
        try { card.hooks.hit(hitCtx); } catch (_) {}
      }

      if (criticalActive && card.critical && card.critical.hit) {
        try { card.critical.hit(hitCtx); } catch (_) {}
      }

      if (card.hooks && card.hooks.hitChoice && useOptionalBranch) {
        const spec = card.hooks.hitChoice;
        const hcOpts = typeof spec.options === 'function' ? spec.options(hitCtx) : spec.options;
        if (Array.isArray(hcOpts) && hcOpts.length > 0 && spec.resolve) {
          try { spec.resolve(hitCtx, hcOpts[0].key); } catch (_) {}
        }
      }
      if (simMe.exceeded && didCrossUp && char.exceededSideSwapHit) {
        try { char.exceededSideSwapHit(hitCtx); } catch (_) {}
      }

      // Safely step generator character hit hooks (e.g. Ragna life gain, Zato-1 Advantage, Testament choice, E. Honda Exceed Push 1)
      const stepHitGenerator = (genFn) => {
        try {
          const gen = genFn(hitCtx);
          if (gen && typeof gen.next === 'function') {
            const step = gen.next();
            if (!step.done && step.value && step.value.type === 'grasp_move') {
              if (step.value.forceDirection === 'retreat' && step.value.min === 0 && step.value.max === 1) {
                effectsSet.add('May Push 1 (Exceed)');
              } else {
                effectsSet.add('Push/Pull 1 (Choice)');
              }
            } else if (!step.done && step.value && step.value.type === 'raiden_exceed_push_choice') {
              if (!useOptionalBranch) {
                effectsSet.add('May Spend 1F: Push 2');
              }
            }
          }
        } catch (_) {}
      };
      if (card.type === 'normal' && char.normalsHitHook) stepHitGenerator(char.normalsHitHook);
      if (char.attackHitHook) stepHitGenerator(char.attackHitHook);
      if (simMe.actionStrikeThisTurn && char.actionStrikeHitHook) {
        try { char.actionStrikeHitHook(hitCtx); } catch (_) {}
      }

      for (const b of simMe.boostsInPlay) {
        if (b.card && b.card.boost && b.card.boost.onHit) {
          try {
            hitCtx.player = simMe;
            hitCtx.opponent = simOpp;
            b.card.boost.onHit(hitCtx);
          } catch (_) {}
        }
      }

      // Optional Hit branches (when toggled on)
      if (useOptionalBranch) {
        const forceBranch = optionalBranches.find((b) => b.id === 'optionalForceSpendForPow');
        if (forceBranch) {
          powBonus += forceBranch.pow || 0;
          if (forceBranch.arm) stats.arm += forceBranch.arm;
          if (forceBranch.ignoreArmor) stats.ignoreArmor = true;
          if (forceBranch.ignoreGuard) stats.ignoreGuard = true;
        }
        const gaugeBranch = optionalBranches.find((b) => b.id === 'optionalGaugeSpend');
        if (gaugeBranch && gaugeBranch.grantsAdvantage) effectsSet.add('+Advantage (Gauge)');
        const raidenPushBranch = optionalBranches.find((b) => b.id === 'raidenExceedPush');
        if (raidenPushBranch) {
          applyOppHitMove(simOpp, simMe.pos, 2, 'push');
          effectsSet.add('Exceed Push 2 (1F)');
        }
      }
      if (card.hooks && card.hooks.optionalDiscardBoost) {
        const spec = card.hooks.optionalDiscardBoost;
        const hasBoost = (simMe.boostsInPlay || []).some(b => b && b.card && b.card.key === spec.cardKey);
        if (hasBoost) {
          const branchLabel = `Discard ${spec.label || 'Boost'} (+${spec.pow || 0} POW${spec.ignoreArmor ? ', Ignore ARM' : ''})`;
          optionalBranches.push({
            id: 'optionalDiscardBoost',
            label: branchLabel,
            pow: spec.pow || 0,
            ignoreArmor: !!spec.ignoreArmor,
          });
          if (opts.useOptionalBranch) {
            powBonus += spec.pow || 0;
            if (spec.ignoreArmor) stats.ignoreArmor = true;
          } else {
            effectsSet.add(`May ${branchLabel}`);
          }
        }
      }
      if (card.hooks && card.hooks.beforeOptionalKunaiSpend && (simMe.kunai || 0) > 0) {
        const kSpec = card.hooks.beforeOptionalKunaiSpend;
        effectsSet.add(`May spend up to ${Math.min(kSpec.max || 2, simMe.kunai)} Kunai`);
      }
      if (card.hooks && card.hooks.hitOptionalKunaiSpend && (simMe.kunai || 0) > 0) {
        const kSpec = card.hooks.hitOptionalKunaiSpend;
        effectsSet.add(`May spend up to ${Math.min(kSpec.max || 2, simMe.kunai)} Kunai`);
      }
      if (simOpp.poisoned && (simMe.boostsInPlay || []).some(b => b && b.card && b.card.boost && b.card.boost.hitOptionalDetonatePoison)) {
        const detBoost = simMe.boostsInPlay.find(b => b && b.card && b.card.boost && b.card.boost.hitOptionalDetonatePoison);
        const detDmg = detBoost.card.boost.hitOptionalDetonatePoison || 2;
        effectsSet.add(`May detonate Poison (−${detDmg} Life)`);
      }
      if (char.usesWhirlwind && (oppOnWhirlwindAtHitStart || (simMe.whirlwindPos != null && simOpp.pos === simMe.whirlwindPos))) {
        powBonus += 1;
      }
      if (simMe.strikeState && simMe.strikeState.guyExceedPassThroughPow > guyPassThroughPowApplied) {
        powBonus += (simMe.strikeState.guyExceedPassThroughPow - guyPassThroughPowApplied);
        guyPassThroughPowApplied = simMe.strikeState.guyExceedPassThroughPow;
      }

      simCtx.powBonus = hitCtx.powBonus;
      simCtx.ignoreGuardThisHit = hitCtx.ignoreGuardThisHit;
    }

    // Finalize effective POW & ignore flags after Before + Hit hooks
    const extraPowBonus = powBonus + (simCtx.powBonus || 0);
    stats.pow += (stats.doublePositivePowBonuses && extraPowBonus > 0) ? extraPowBonus * 2 : extraPowBonus;
    if (simCtx.ignoreGuardThisHit) stats.ignoreGuard = true;
    if (!isInitiator && char.defendingSpeedWinBonus && (card.type === 'special' || card.type === 'ultra') && !card.alwaysMiss) {
      effectsSet.add('If faster (Defending): +2 POW, Hit: Advantage');
    }
    if (typeof char.attackBeforeHook === 'function' && /wasHit/.test(String(char.attackBeforeHook)) && !card.alwaysMiss) {
      try {
        const baseCtx = { attacker: { ...simMe, strikeState: { ...(simMe.strikeState || {}), wasHit: false } }, attackerCard: card, defender: simOpp, powBonus: 0, engine: { logMsg() {} } };
        char.attackBeforeHook(baseCtx);
        const hitCtxProbe = { attacker: { ...simMe, strikeState: { ...(simMe.strikeState || {}), wasHit: true } }, attackerCard: card, defender: simOpp, powBonus: 0, engine: { logMsg() {} } };
        char.attackBeforeHook(hitCtxProbe);
        const wasHitDelta = (hitCtxProbe.powBonus || 0) - (baseCtx.powBonus || 0);
        if (wasHitDelta > 0) {
          effectsSet.add(`If hit & not Stunned: +${wasHitDelta} POW`);
        }
      } catch (_) {}
    }
    if (criticalActive && char.grantsMutualCriticalPow) {
      const mutPow = (char.grantsMutualCriticalPow(simMe) || {}).pow || 0;
      if (mutPow > 0) effectsSet.add(`Mutual +${mutPow} POW`);
    }
    if (stats.ignoreArmor) effectsSet.add('Ignores ARM');
    if (stats.ignoreGuard) effectsSet.add('Ignores GRD');

    // 7. Projected damage, Life Loss, Guard Break, & Public-State Lethal
    const oppCard = opts.oppCard || simOpp.strikeCard || (simOpp.strikeState && simOpp.strikeState.card) || oppPub.faceUpStrikeCard || null;
    let extraOppArm = 0;
    if (oppCard && oppCard.hooks && oppCard.hooks.reactiveArmPerGauge) {
      extraOppArm += (simOpp.gauge ? simOpp.gauge.length : 0) * oppCard.hooks.reactiveArmPerGauge;
    }
    const effectiveOppArmor = stats.ignoreArmor ? 0 : (stats.oppVisibleArm + extraOppArm);
    const effectiveOppGuard = stats.ignoreGuard ? 0 : stats.oppVisibleGrd;
    const projectedDamage = willWhiff ? 0 : Math.max(0, stats.pow - effectiveOppArmor);
    const oppLifeBefore = oppPub.life;
    const overchargeBoost = simMe.boostsInPlay.find(b => b.card && b.card.boost && b.card.boost.onEndOfStrike && (b.card.boost.onEndOfStrikeMaxRange != null || /lose\s+\d+\s+life/i.test(b.card.boostText || '')));
    const hasOverchargeBoost = !!overchargeBoost;
    const overchargeRangeMin = overchargeBoost && overchargeBoost.card.boost.onEndOfStrikeMinRange != null
      ? overchargeBoost.card.boost.onEndOfStrikeMinRange
      : 1;
    const overchargeRangeCap = overchargeBoost
      ? (overchargeBoost.card.boost.onEndOfStrikeMaxRange || 2)
      : 0;
    const overchargeLifeLoss = overchargeBoost && overchargeBoost.card.boost.onEndOfStrikeLifeLoss != null
      ? overchargeBoost.card.boost.onEndOfStrikeLifeLoss
      : 2;
    let totalOppLoss = (willWhiff ? 0 : (projectedDamage + edgePushBonusLoss + shortPushBonusLoss + pushPullBoostBonusLoss)) + directOppLifeLoss + mineBonusLoss;
    const oppLifeFloor = (oppCard && oppCard.hooks && oppCard.hooks.lifeFloor != null)
      ? oppCard.hooks.lifeFloor
      : ((simOpp && simOpp.strikeState && simOpp.strikeState.lifeFloor != null) ? simOpp.strikeState.lifeFloor : 0);
    let oppLifeAfter = Math.max(oppLifeFloor, oppLifeBefore - totalOppLoss);
    let oppLifeLoss = oppLifeBefore - oppLifeAfter;
    const isFatalityInstantWin = !!(isFatality && isInitiator && card.hooks && !willWhiff && !hasStochasticVariance && oppLifeBefore <= (card.fatalityThreshold != null ? card.fatalityThreshold : 8) && (card.hooks.winOnHit || (card.hooks.winIfDealsDamage && projectedDamage > 0)));
    if (isFatalityInstantWin) {
      oppLifeAfter = 0;
      oppLifeLoss = oppLifeBefore;
      effectsSet.add('FATALITY — Instant Win!');
    }
    let isPublicStateLethal = isFatalityInstantWin || (!willWhiff && !hasStochasticVariance && totalOppLoss >= oppLifeBefore && oppLifeBefore > 0);
    const breaksVisibleGuard = !willWhiff && !stats.oppStunImmune && projectedDamage > effectiveOppGuard;

    let damageFormula;
    if (hasStochasticVariance) {
      damageFormula = '? (Variable)';
    } else if (willWhiff) {
      damageFormula = '0 (Miss)';
    } else if (stats.ignoreArmor && stats.oppVisibleArm > 0) {
      damageFormula = `${stats.pow} POW (Ignores ${stats.oppVisibleArm} ARM) = ${projectedDamage}`;
    } else if (effectiveOppArmor > 0) {
      damageFormula = `${stats.pow} POW − ${effectiveOppArmor} ARM = ${projectedDamage}`;
    } else {
      damageFormula = `${stats.pow} POW = ${projectedDamage}`;
    }

    // 8. Post-After movement preview (runs EVEN ON MISS per Exceed rules!)
    let postAfterSpace = null;
    let afterPath = null;
    let afterMoveKind = null;
    let afterWallTruncated = false;
    let afterCrossUp = false;
    const hasAfterHook = !!(
      (card.hooks && (card.hooks.after || card.hooks.afterSelfMove)) ||
      (stats.fuhaActive && card.fuha && card.fuha.after) ||
      (criticalActive && card.critical && (card.critical.after || card.critical.afterSelfMove)) ||
      char.attackAfterHook ||
      (simMe.boostsInPlay || []).some((b) => b.card && b.card.boost && (b.card.boost.afterRetreat || b.card.boost.afterPlacePoisonCloudOnSelf || b.card.boost.afterLifeLossIfOppPoisoned))
    );
    if (hasAfterHook) {
      const savedPos = simMe.pos;
      const afterSteps = [savedPos];
      const applyAfterMove = (amt, mode) => {
        const cappedAmt = cappedSelfMove(simMe, simOpp, amt, false);
        if (!afterMoveKind && amt > 0) {
          afterMoveKind = mode === 'advance' ? 'Advance' : (mode === 'close' ? 'Close' : 'Retreat');
        }
        const r = Engine.simulateMovementPath(simMe.pos, simOpp.pos, cappedAmt, mode, {});
        simMe.pos = r.endSpace;
        for (let i = 1; i < r.path.length; i++) afterSteps.push(r.path[i]);
        if (r.wallTruncated) afterWallTruncated = true;
        if (r.didCrossUp) {
          afterCrossUp = true;
          if (char.onPassThroughOpponent) {
            try {
              char.onPassThroughOpponent({
                draw: (p, n) => { if (p && p.id === simMe.id) totalDraws += (n || 1); },
                loseLife: (t, amt) => { if (t && t.id === simOpp.id) directOppLifeLoss += amt; },
                logMsg: () => {},
              }, simMe, simOpp);
            } catch (_) {}
          }
        }
      };
      const afterEngine = makeSimEngine({
        advanceSelf: (m, o, amt, allowPass) => { if (m.id === simMe.id) applyAfterMove(amt, allowPass ? 'advance' : 'close'); },
        closeSelf: (m, o, amt) => { if (m.id === simMe.id) applyAfterMove(amt, 'close'); },
        retreatSelf: (m, o, amt) => { if (m.id === simMe.id) applyAfterMove(amt, 'retreat'); },
        pushAway: () => {},
        pushToward: () => {},
        pullNoPass: () => {},
      });
      const afterCtx = {
        ...simCtx,
        hitLanded: !willWhiff,
        engine: afterEngine,
        advance: (amt) => applyAfterMove(amt, 'advance'),
        close: (amt) => applyAfterMove(amt, 'close'),
        retreat: (amt) => applyAfterMove(amt, 'retreat'),
      };
      if (card.hooks && card.hooks.after) {
        try { card.hooks.after(afterCtx); } catch (_) {}
      }
      if (stats.fuhaActive && card.fuha && card.fuha.after) {
        try { card.fuha.after(afterCtx); } catch (_) {}
      }
      if (criticalActive && card.critical && card.critical.after) {
        try { card.critical.after(afterCtx); } catch (_) {}
      }
      if (char.attackAfterHook) {
        try {
          const ah = char.attackAfterHook(afterCtx);
          if (ah && typeof ah.next === 'function') {
            const st = ah.next();
            if (!st.done && st.value && st.value.type === 'optional_retreat') {
              effectsSet.add(`May Retreat ${st.value.amount || 1}`);
            }
          }
        } catch (_) {}
      }
      if (card.hooks && card.hooks.afterSelfMove) {
        const am = card.hooks.afterSelfMove;
        if (am.mode === 'close_or_retreat') {
          effectsSet.add(`After: Close/Retreat ${am.amount || 1}`);
        } else if (am.mode === 'advance_up_to') {
          effectsSet.add(`After: Advance up to ${am.max || 2}`);
        } else if (am.amount && !am.max) {
          effectsSet.add(`After: Move ${am.amount}`);
        } else if (am.min != null && am.min > 0) {
          effectsSet.add(`After: Move ${am.min}–${am.max || am.min}`);
        } else {
          effectsSet.add(`After: Move up to ${am.max || 2}`);
        }
      }
      for (const b of (simMe.boostsInPlay || [])) {
        const bo = b.card && b.card.boost;
        if (!bo) continue;
        if (bo.afterLifeLossIfOppPoisoned && simOpp.poisoned) {
          totalOppLoss += bo.afterLifeLossIfOppPoisoned;
          oppLifeAfter = Math.max(0, oppLifeBefore - totalOppLoss);
          oppLifeLoss = oppLifeBefore - oppLifeAfter;
          isPublicStateLethal = !hasStochasticVariance && totalOppLoss >= oppLifeBefore && oppLifeBefore > 0;
          effectsSet.add(`Slow Seep (−${bo.afterLifeLossIfOppPoisoned} Life)`);
        }
        if (bo.afterPlacePoisonCloudOnSelf) {
          effectsSet.add('Place Poison Cloud');
        }
        if (bo.afterRetreat) {
          applyAfterMove(bo.afterRetreat, 'retreat');
        }
        if (bo.afterMove) {
          effectsSet.add(`After: Move ${bo.afterMove}`);
        }
      }
      if (simMe.pos !== savedPos) {
        postAfterSpace = simMe.pos;
        afterPath = afterSteps;
      }
      simMe.pos = savedPos;
    }
    const endOfStrikePos = postAfterSpace != null ? postAfterSpace : simMe.pos;
    const endOfStrikeDist = Math.abs(endOfStrikePos - simOpp.pos);
    let postOppDelta = 0;
    if (hasOverchargeBoost && endOfStrikeDist >= overchargeRangeMin && endOfStrikeDist <= overchargeRangeCap) {
      postOppDelta += overchargeLifeLoss;
    }
    if (Array.isArray(simMe.mines) && simMe.mines.includes(simOpp.pos)) {
      const mIdx = simMe.mines.indexOf(simOpp.pos);
      if (mIdx !== -1) simMe.mines.splice(mIdx, 1);
      postOppDelta += 2;
      effectsSet.add('Mine (−2 Life)');
    }
    if (postOppDelta > 0) {
      totalOppLoss += postOppDelta;
      oppLifeAfter = Math.max(oppLifeFloor, oppLifeBefore - totalOppLoss);
      oppLifeLoss = oppLifeBefore - oppLifeAfter;
      isPublicStateLethal = !hasStochasticVariance && totalOppLoss >= oppLifeBefore && oppLifeBefore > 0;
    }

    // 9. Card Cleanup preview (e.g. Nagoriyuki Exceed Normals non-lethal self-damage)
    const cleanups = [
      char.cardCleanupFor && char.cardCleanupFor(simMe, card),
      card.cleanup,
    ].filter(Boolean);
    for (const cl of cleanups) {
      if (cl.nonLethalDamage) {
        simMe.life = Math.max(1, simMe.life - cl.nonLethalDamage);
      }
      if (cl.draw) totalDraws += cl.draw;
    }

    const selfLifeBefore = mePub.life;
    const selfLifeAfter = simMe.life;
    const selfLifeDelta = selfLifeAfter - selfLifeBefore;
    if (selfLifeDelta > 0) effectsSet.add(`You +${selfLifeDelta} HP`);
    else if (selfLifeDelta < 0) effectsSet.add(`You ${selfLifeDelta} HP`);
    if (totalDraws > 0) effectsSet.add(`Draw ${totalDraws}`);
    if (oppDiscards > 0) effectsSet.add(`CPU discards ${oppDiscards}`);

    const beforeMoveSummary = beforeMoveKind
      ? formatMoveLabel(startPos, postBeforeSpace, `${beforeMoveKind} ${beforeMoveReq}`, didCrossUp, wallTruncated, moveBlockedByBoost, moveCappedByInnate)
      : null;

    let oppHitMoveSummary = null;
    if (oppPostHitSpace != null && oppHitMoveKind) {
      oppHitMoveSummary = `${oppHitMoveKind} ${oppHitMoveAmt} (Sp ${oppStartPos + 1}→${oppPostHitSpace + 1}${oppHitWall ? ' · Wall' : ''})`;
    } else if (oppHitMoveKind && oppHitMoveKind.includes('(Choice)')) {
      oppHitMoveSummary = oppHitMoveKind;
    }

    const afterMoveSummary = (postAfterSpace != null && afterMoveKind)
      ? formatMoveLabel(postBeforeSpace, postAfterSpace, `${afterMoveKind} ${Math.abs(postAfterSpace - postBeforeSpace)}`, afterCrossUp, afterWallTruncated, false, moveCappedByInnate)
      : null;

    return {
      cardKey: card.key,
      cardName: card.name || card.key,
      cardType: card.type || 'normal',
      isEX,
      canPreviewEX,
      isInitiator,
      criticalActive,
      criticalFree,
      canPreviewCritical,
      canPreviewFuha,
      maxFuhaSpend,
      fuhaSpent: stats.fuhaSpent || 0,
      fuhaActive: !!stats.fuhaActive,
      fromChargedCard,
      effectiveStats: stats,
      startSpace: startPos,
      oppStartSpace: oppStartPos,
      initialDist,
      movementPath,
      postBeforeSpace,
      beforeMoveSummary,
      didCrossUp,
      wallTruncated,
      moveBlockedByBoost,
      moveCappedByInnate,
      attackOrigin,
      usesEddie,
      postBeforeDist,
      hitboxSpaces,
      willWhiff,
      expectedHit: !willWhiff && !hasStochasticVariance,
      missReason,
      missReasonLabel,
      hitBySideSwap,
      hitByBeforeMove,
      projectedDamage,
      damageFormula,
      oppLifeBefore,
      oppLifeAfter,
      oppLifeLoss,
      selfLifeBefore,
      selfLifeAfter,
      selfLifeDelta,
      isPublicStateLethal,
      isFatalityInstantWin,
      breaksVisibleGuard,
      oppPostHitSpace,
      oppHitMovePath,
      oppHitMoveSummary,
      postAfterSpace,
      afterPath,
      afterMoveSummary,
      effectsSummary: [...effectsSet],
      hasStochasticVariance,
      optionalBranches,
    };
  }

  return { run, resolveCardByKey, formatRangeBand };
})();

// State-change memoization for hand-wide Lethal Aura, range chips & EX pair checks
const PreviewMemo = (() => {
  let lastFingerprint = '';
  let cachedMap = new Map();

  function fingerprint(infoSet, isInitiator) {
    if (!infoSet || !infoSet.actor || !infoSet.opponent) return '';
    const a = infoSet.actor;
    const o = infoSet.opponent;
    return [
      infoSet.turnNumber,
      isInitiator ? 1 : 0,
      a.pos, o.pos, a.life, o.life,
      a.exceeded ? 1 : 0, o.exceeded ? 1 : 0,
      a.canceledThisTurn ? 1 : 0, a.actionStrikeThisTurn ? 1 : 0, a.forceEdgeInnateBonusThisTurn ? 1 : 0, a.movedActionThisTurn ? 1 : 0,
      a.eddiePos, o.eddiePos,
      a.whirlwindPos, o.whirlwindPos,
      a.kunai || 0, o.kunai || 0,
      a.poisoned ? 1 : 0, o.poisoned ? 1 : 0,
      (a.poisonClouds || []).join(','), (o.poisonClouds || []).join(','),
      (a.mines || []).join(','), (o.mines || []).join(','),
    (a.galsias || []).map(g => `${g.pos}:${g.buffed ? 1 : 0}`).join(','),
    (o.galsias || []).map(g => `${g.pos}:${g.buffed ? 1 : 0}`).join(','),
      a.deusSummoned ? 1 : 0,
      (a.knownDeckTop || []).join(','),
      (a.handKeys || []).join(','),
      (a.gaugeKeys || []).length,
      (a.discardKeys || []).join(','),
      a.chargedCardKey || '',
      o.hasChargedCard ? 1 : 0,
      (a.fuhaKeys || []).join(','),
      (o.fuhaKeys || []).join(','),
      (a.boostKeys || []).join(','),
      (o.boostKeys || []).join(','),
      o.strikeFocusActive ? 1 : 0,
    ].join('|');
  }

  function evaluateHand(infoSet, handCards, engine, player, opts = {}) {
    const isInitiator = opts.isInitiator !== false;
    const freeCritical = !!opts.freeCritical;
    const fp = `${fingerprint(infoSet, isInitiator)}|fc${freeCritical ? 1 : 0}`;
    if (fp && fp === lastFingerprint && cachedMap.size > 0) return cachedMap;
    const next = new Map();
    const counts = {};
    for (const c of (handCards || [])) counts[c.key] = (counts[c.key] || 0) + 1;

    for (const c of (handCards || [])) {
      const validStrike = !engine || !player || typeof engine.isValidStrikeCard !== 'function' || engine.isValidStrikeCard(player, c);
      const canPayBase = !engine || !player || (typeof engine.canPayStrikeCard === 'function'
        ? engine.canPayStrikeCard(player, c)
        : (typeof engine.canPayUltra !== 'function' || c.type !== 'ultra' || engine.canPayUltra(player, c)));
      const canPlay = validStrike && canPayBase;
      const base = canPlay ? SimulateStrikePreview.run(infoSet, c, { isEX: false, isInitiator, freeCritical }) : null;
      const secondCopy = counts[c.key] >= 2 ? (handCards || []).find(o => o && o.key === c.key && o !== c) : null;
      const canPayEx = !!(secondCopy && (!engine || !player || (typeof engine.canPayStrikeCard === 'function'
        ? engine.canPayStrikeCard(player, c, { isEX: true, secondCard: secondCopy })
        : canPayBase)));
      const exPlayable = validStrike && counts[c.key] >= 2 && canPayEx;
      const ex = exPlayable ? SimulateStrikePreview.run(infoSet, c, { isEX: true, isInitiator, freeCritical }) : null;
      next.set(c.uid || c.key, { base, ex, canPlay, exPlayable });
    }
    lastFingerprint = fp;
    cachedMap = next;
    return cachedMap;
  }

  function invalidate() {
    lastFingerprint = '';
    cachedMap.clear();
  }

  return { evaluateHand, invalidate };
})();

// Controller subscribing to hover & toggle events and dispatching to renderers
const StrikePreviewController = (() => {
  let activeHover = null; // { card, isEX, useOptionalBranch, criticalPaid, fuhaSpent }
  let lastTargetLock = null;

  function refresh() {
    if (!activeHover || typeof G === 'undefined' || !G.engine) {
      if (typeof ArenaTelegraphRenderer !== 'undefined') ArenaTelegraphRenderer.clear();
      if (typeof ClashSummaryBanner !== 'undefined') ClashSummaryBanner.clear();
      lastTargetLock = null;
      return;
    }
    const infoSet = G.engine.getInformationSet('p1');
    const result = SimulateStrikePreview.run(infoSet, activeHover.card, {
      isEX: activeHover.isEX,
      useOptionalBranch: activeHover.useOptionalBranch,
      criticalPaid: activeHover.criticalPaid,
      freeCritical: !!(G && G.pendingFreeCritical),
      fuhaSpent: activeHover.fuhaSpent || 0,
      kunaiMode: activeHover.kunaiMode || 'none',
      isInitiator: G.mode !== 'defend_select',
    });
    if (typeof ArenaTelegraphRenderer !== 'undefined') {
      ArenaTelegraphRenderer.render(result, infoSet);
    }
    if (typeof ClashSummaryBanner !== 'undefined') {
      ClashSummaryBanner.render(result, infoSet, activeHover);
    }
    if (typeof updateUniversalInspectorSlot === 'function') {
      updateUniversalInspectorSlot();
    }
    const locked = !!(result && !result.willWhiff);
    if (locked !== lastTargetLock) {
      lastTargetLock = locked;
      if (locked && typeof EventBus !== 'undefined') EventBus.emit('OnTargetLockChanged', { locked: true, cardKey: result.cardKey });
    }
  }

  if (typeof EventBus !== 'undefined') {
    EventBus.on('OnCardHoverStart', (payload) => {
      if (!payload || !payload.card) return;
      const sameCard = !!(activeHover && activeHover.card && activeHover.card.key === payload.card.key);
      activeHover = {
        card: payload.card,
        isEX: !!payload.isEX,
        useOptionalBranch: sameCard ? !!activeHover.useOptionalBranch : false,
        criticalPaid: sameCard ? !!activeHover.criticalPaid : false,
        fuhaSpent: sameCard ? (activeHover.fuhaSpent || 0) : 0,
        kunaiMode: sameCard ? (activeHover.kunaiMode || 'none') : 'none',
      };
      refresh();
    });
    EventBus.on('OnCardHoverEnd', () => {
      activeHover = null;
      refresh();
    });
    EventBus.on('OnToggleEXMode', (payload) => {
      if (!activeHover) return;
      const desired = payload && typeof payload.isEX === 'boolean' ? payload.isEX : !activeHover.isEX;
      if (desired && typeof G !== 'undefined' && G && G.engine && typeof G.human === 'function') {
        const human = G.human();
        const card = activeHover.card;
        if (human && card) {
          const isChargedCard = !!(human.chargedCard && human.chargedCard.key === card.key && (!card.uid || human.chargedCard.uid === card.uid));
          const other = isChargedCard
            ? human.hand.find(c => c.key === card.key)
            : human.hand.find(c => c.key === card.key && c.uid !== card.uid);
          const valid = typeof G.engine.isValidStrikeCard !== 'function' || G.engine.isValidStrikeCard(human, card);
          const canPayEx = !!(other && (typeof G.engine.canPayStrikeCard === 'function'
            ? G.engine.canPayStrikeCard(human, card, { isEX: true, secondCard: other })
            : (card.type !== 'ultra' || typeof G.engine.canPayUltra !== 'function' || G.engine.canPayUltra(human, card))));
          if (!other || !valid || !canPayEx) return;
        }
      }
      activeHover.isEX = desired;
      refresh();
    });
    EventBus.on('OnToggleOptionalBranch', (payload) => {
      if (!activeHover) return;
      activeHover.useOptionalBranch = payload && typeof payload.enabled === 'boolean'
        ? payload.enabled
        : !activeHover.useOptionalBranch;
      refresh();
    });
    EventBus.on('OnToggleCriticalPreview', (payload) => {
      if (!activeHover) return;
      activeHover.criticalPaid = payload && typeof payload.enabled === 'boolean'
        ? payload.enabled
        : !activeHover.criticalPaid;
      refresh();
    });
    EventBus.on('OnToggleFuhaPreview', (payload) => {
      if (!activeHover || typeof G === 'undefined' || !G || !G.engine) return;
      const human = typeof G.human === 'function' ? G.human() : null;
      const char = human && typeof CHARACTERS !== 'undefined' ? CHARACTERS[human.characterKey] : null;
      const card = activeHover.card;
      const fuhaCount = human && Array.isArray(human.fuhaCards) ? human.fuhaCards.length : 0;
      const maxSpend = (char && char.hasFuha && card && !card.alwaysMiss && fuhaCount > 0)
        ? (card.allowsExtraFuhaSpend ? fuhaCount : 1)
        : 0;
      if (maxSpend <= 0) return;
      if (payload && typeof payload.count === 'number') {
        activeHover.fuhaSpent = Math.max(0, Math.min(maxSpend, payload.count | 0));
      } else {
        activeHover.fuhaSpent = ((activeHover.fuhaSpent || 0) + 1) % (maxSpend + 1);
      }
      refresh();
    });
    EventBus.on('OnToggleKunaiPreview', (payload) => {
      if (!activeHover || typeof G === 'undefined' || !G || !G.engine) return;
      const human = typeof G.human === 'function' ? G.human() : null;
      const char = human && typeof CHARACTERS !== 'undefined' ? CHARACTERS[human.characterKey] : null;
      const card = activeHover.card;
      const kunaiAvail = human ? (human.kunai || 0) : 0;
      if (!char || !char.hasKunai || !card || card.alwaysMiss || kunaiAvail <= 0) return;
      if (payload && typeof payload.mode === 'string') {
        activeHover.kunaiMode = payload.mode;
      } else if (human.exceeded) {
        activeHover.kunaiMode = activeHover.kunaiMode === 'both' ? 'none' : 'both';
      } else {
        const order = ['none', 'pow', 'spd'];
        const idx = order.indexOf(activeHover.kunaiMode || 'none');
        activeHover.kunaiMode = order[(idx + 1) % order.length];
      }
      refresh();
    });
  }

  function syncSelectedCard(card, isEX = false) {
    if (!card) {
      activeHover = null;
      refresh();
      return;
    }
    const sameCard = !!(activeHover && activeHover.card && activeHover.card.key === card.key);
    activeHover = {
      card,
      isEX: !!isEX,
      useOptionalBranch: sameCard ? !!activeHover.useOptionalBranch : false,
      criticalPaid: sameCard ? !!activeHover.criticalPaid : false,
      fuhaSpent: sameCard ? (activeHover.fuhaSpent || 0) : 0,
      kunaiMode: sameCard ? (activeHover.kunaiMode || 'none') : 'none',
    };
    refresh();
  }

  return {
    refresh,
    syncSelectedCard,
    getActiveHover: () => activeHover,
    clear: () => { activeHover = null; refresh(); },
  };
})();
