/**
 * Exceed Fighting System — Layer 3: Pro-Level Neutral State Evaluator H_neutral(s)
 *
 * Strictly zero-sum antisymmetric neutral heuristic evaluator matching
 * docs/exceed-ai-layer3-neutral-ismcts.md §3:
 *   H_neutral(s, p1) === -H_neutral(s, p2) ∈ [-1, +1]
 *
 * Also provides fast prior scoring (`scoreNeutralActionQuick`) and hard survival
 * filtering (`isSuicidalNeutralAction`) for smart epsilon-greedy rollouts.
 */

import {
  computeAdvanceAsFarPullDistance,
  getEffectiveCardGaugeCost,
  hasAstralInKit,
  isPullScalingAdvanceAsFarCard,
} from '../calibration/features.ts';
import {
  NEUTRAL_LEAF_FEATURE_DIM,
  evaluateAntisymmetricHead,
  extractNeutralLeafSideFeatures,
  getCalibratedWeights,
  hasTrainedWeights,
} from '../calibration/index.ts';
import {
  canCardReachAtDist,
  canCardReachAtDistWithSetOption,
  diminishingHandUtility,
  getBoostEffectSummary,
  getCancelBehaviorInfo,
  scoreContinuousBoostCard,
} from '../layer2/evaluator.ts';
import type {
  Layer2CardInstance,
  Layer2EngineInstance,
  Layer2EnginePlayer,
} from '../layer2/types.ts';
import type { EngineGlobals } from '../worker/protocol.ts';
import { estimateQuickBoostValue } from './force-pruner.ts';
import type { NeutralMacroAction } from './types.ts';

interface PositioningTextFlags {
  readonly pushShortfall: number;
  readonly closeShortfall: number;
  readonly discardScalePow: boolean;
  readonly oppAtEdgeBonus: boolean;
  readonly selfAtEdgeBonus: boolean;
  readonly range5Bonus: boolean;
  readonly range1Bonus: boolean;
  readonly distSpdScale: boolean;
  readonly boostCountScale: boolean;
}

const POSITIONING_FLAGS_CACHE = new WeakMap<object, PositioningTextFlags>();
const NO_POS_FLAGS: PositioningTextFlags = {
  pushShortfall: 0,
  closeShortfall: 0,
  discardScalePow: false,
  oppAtEdgeBonus: false,
  selfAtEdgeBonus: false,
  range5Bonus: false,
  range1Bonus: false,
  distSpdScale: false,
  boostCountScale: false,
};

export function getPositioningTextFlags(card: Layer2CardInstance): PositioningTextFlags {
  const cached = POSITIONING_FLAGS_CACHE.get(card);
  if (cached !== undefined) return cached;
  const text = card.text;
  if (!text) {
    POSITIONING_FLAGS_CACHE.set(card, NO_POS_FLAGS);
    return NO_POS_FLAGS;
  }
  let pushShortfall = 0;
  let closeShortfall = 0;
  let discardScalePow = false;
  let oppAtEdgeBonus = false;
  let selfAtEdgeBonus = false;
  let range5Bonus = false;
  let range1Bonus = false;
  let distSpdScale = false;
  let boostCountScale = false;
  if (text.includes('ushed fewer')) {
    const m = /Pushed\s+fewer\s+than\s+(\d+)/i.exec(text);
    if (m) pushShortfall = parseInt(m[1], 10);
  }
  if (text.includes('losed fewer')) {
    const m = /Closed\s+fewer\s+than\s+(\d+)/i.exec(text);
    if (m) closeShortfall = parseInt(m[1], 10);
  }
  if (text.includes('discard')) {
    discardScalePow = /\+1\s*POW\s+for\s+each\s+card\s+in\s+your\s+discard/i.test(text);
  }
  if (text.includes('at the edge')) {
    oppAtEdgeBonus = text.includes('opponent is at the edge');
    selfAtEdgeBonus = text.includes('you are at the edge');
  }
  if (text.includes('Range 5')) {
    range5Bonus = /at\s+Range\s+5\+/i.test(text);
  }
  if (text.includes('Range 1')) {
    range1Bonus = /(?:at|Before,|Hit,)\s+Range\s+1\b/i.test(text);
  }
  if (text.includes('SPD') && text.includes('space')) {
    distSpdScale = /\+\d+\s*SPD\s+for\s+each\s+space|For\s+each\s+space\b[^.\n]*?,\s*\+\d+\s*SPD/i.test(text);
  }
  if (text.includes('Boost') && text.includes('in play')) {
    boostCountScale = /each\s+Boost\s+you\s+have\s+in\s+play/i.test(text);
  }
  const flags: PositioningTextFlags =
    pushShortfall === 0 &&
    closeShortfall === 0 &&
    !discardScalePow &&
    !oppAtEdgeBonus &&
    !selfAtEdgeBonus &&
    !range5Bonus &&
    !range1Bonus &&
    !distSpdScale &&
    !boostCountScale
      ? NO_POS_FLAGS
      : {
          pushShortfall,
          closeShortfall,
          discardScalePow,
          oppAtEdgeBonus,
          selfAtEdgeBonus,
          range5Bonus,
          range1Bonus,
          distSpdScale,
          boostCountScale,
        };
  POSITIONING_FLAGS_CACHE.set(card, flags);
  return flags;
}

const LEAF_SCRATCH = new Float64Array(NEUTRAL_LEAF_FEATURE_DIM * 2);

interface ThreatBand {
  readonly min: number;
  readonly max: number;
  readonly optimalMax: number;
}

export interface PublicThreatProfile extends ThreatBand {
  readonly threatCountByRange: readonly number[];
  readonly normalThreatByRange: readonly number[];
  readonly maxPowByRange: readonly number[];
  readonly affordableUltraByRange: readonly boolean[];
  readonly deadzoneByRange: readonly boolean[];
}

const DEFAULT_THREAT_BAND: ThreatBand = Object.freeze({ min: 1, max: 3, optimalMax: 2 });
const DEFAULT_THREAT_PROFILE: PublicThreatProfile = Object.freeze({
  min: 1,
  max: 3,
  optimalMax: 2,
  threatCountByRange: Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 0]),
  normalThreatByRange: Object.freeze([0, 2, 2, 2, 0, 0, 0, 0, 0]),
  maxPowByRange: Object.freeze([0, 5, 6, 6, 5, 0, 0, 0, 0]),
  affordableUltraByRange: Object.freeze([false, false, false, false, false, false, false, false, false]),
  deadzoneByRange: Object.freeze([true, false, false, false, true, true, true, true, true]),
});
const THREAT_PROFILE_CACHE = new WeakMap<object, Map<string, PublicThreatProfile>>();
const MAX_THREAT_PROFILE_CACHE_PER_CHAR = 64;
const BEFORE_CLOSE_ADV_RE = /Before:[^\n]*?(?:Close|Advance)\s+(\d+)/i;

const STANDARD_NORMAL_TEMPLATES: readonly Layer2CardInstance[] = Object.freeze([
  { uid: '__n_grasp__', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
  { uid: '__n_cross__', key: 'cross', name: 'Cross', type: 'normal', range: [1, 2], pow: 3, spd: 6, arm: 0, grd: 0, before: { retreat: 3 } },
  { uid: '__n_assault__', key: 'assault', name: 'Assault', type: 'normal', range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 0, before: { advance: 2 } },
  { uid: '__n_sweep__', key: 'sweep', name: 'Sweep', type: 'normal', range: [1, 3], pow: 6, spd: 2, arm: 0, grd: 6 },
  { uid: '__n_spike__', key: 'spike', name: 'Spike', type: 'normal', range: [2, 3], pow: 5, spd: 4, arm: 0, grd: 4 },
  { uid: '__n_dive__', key: 'dive', name: 'Dive', type: 'normal', range: [1, 1], pow: 5, spd: 4, arm: 0, grd: 0, before: { advance: 3 } },
  { uid: '__n_focus__', key: 'focus', name: 'Focus', type: 'normal', range: [1, 2], pow: 4, spd: 1, arm: 2, grd: 5 },
  { uid: '__n_block__', key: 'block', name: 'Block', type: 'normal', range: null, pow: 0, spd: 0, arm: 2, grd: 99, alwaysMiss: true },
]);

function countPublicZoneCards(opp: Layer2EnginePlayer): Map<string, number> {
  const counts = new Map<string, number>();
  const addCard = (c: Layer2CardInstance | null | undefined): void => {
    if (!c || !c.key) return;
    counts.set(c.key, (counts.get(c.key) || 0) + 1);
  };
  const oppAny = opp as Record<string, any>;
  const zones = [opp.discard, opp.gauge, opp.sealedCards, opp.overdrive, oppAny.outOfPlay, oppAny.removedCards];
  for (let z = 0; z < zones.length; z++) {
    const arr = zones[z];
    if (!Array.isArray(arr)) continue;
    for (let i = 0; i < arr.length; i++) {
      addCard(arr[i]);
    }
  }
  if (Array.isArray(opp.boostsInPlay)) {
    for (let i = 0; i < opp.boostsInPlay.length; i++) {
      const entry = opp.boostsInPlay[i];
      if (entry && entry.card) addCard(entry.card);
    }
  }
  return counts;
}

/**
 * Computes a Range-indexed Public Threat Profile from strictly public Information Set data
 * (remaining unseen card pool, affordable Ultras, active continuous boosts, passive modifiers).
 * NEVER reads opp.hand or opp.deck. Zero Engine.cloneForSearch calls.
 */
export function getPublicThreatProfile(
  opp: Layer2EnginePlayer,
  charactersMap?: Record<string, any>,
  engine?: Layer2EngineInstance,
  defender?: Layer2EnginePlayer,
): PublicThreatProfile {
  const charDef = charactersMap ? charactersMap[opp.characterKey] : undefined;
  if (!charDef) return DEFAULT_THREAT_PROFILE;

  const oppGauge =
    engine && typeof engine.gaugeCount === 'function'
      ? engine.gaugeCount(opp)
      : Array.isArray(opp.gauge)
        ? opp.gauge.length
        : 0;
  const oppHasActiveFuha = !!(
    charDef.hasFuha &&
    (opp.exceeded || (Array.isArray(opp.fuhaCards) && opp.fuhaCards.length > 0))
  );
  const publicCounts = countPublicZoneCards(opp);

  const boostKeys: string[] = [];
  let activeBoostPowBonus = 0;
  if (Array.isArray(opp.boostsInPlay)) {
    for (let i = 0; i < opp.boostsInPlay.length; i++) {
      const bCard = opp.boostsInPlay[i] && opp.boostsInPlay[i].card;
      if (!bCard) continue;
      boostKeys.push(String(bCard.key || ''));
      const b = bCard.boost as Record<string, any> | undefined;
      if (b && b.statMods && typeof b.statMods.pow === 'number') {
        activeBoostPowBonus += b.statMods.pow;
      }
    }
    boostKeys.sort();
  }

  const depletedParts: string[] = [];
  const allKitCards: { card: any; isNormal: boolean; isUltra: boolean; copies: number }[] = [];
  if (Array.isArray(charDef.specials)) {
    for (const s of charDef.specials) {
      if (!s) continue;
      const copies = typeof s.copies === 'number' ? s.copies : 2;
      const isUltra = s.type === 'ultra' || !!s.isAstral || !!s.isFatality;
      allKitCards.push({ card: s, isNormal: false, isUltra, copies });
      const pub = publicCounts.get(s.key) || 0;
      if (pub > 0) depletedParts.push(`${s.key}:${Math.min(pub, copies)}`);
    }
  }
  if (Array.isArray(charDef.ultras)) {
    for (const u of charDef.ultras) {
      if (!u) continue;
      const copies = typeof u.copies === 'number' ? u.copies : 2;
      allKitCards.push({ card: u, isNormal: false, isUltra: true, copies });
      const pub = publicCounts.get(u.key) || 0;
      if (pub > 0) depletedParts.push(`${u.key}:${Math.min(pub, copies)}`);
    }
  }
  for (let i = 0; i < STANDARD_NORMAL_TEMPLATES.length; i++) {
    const n = STANDARD_NORMAL_TEMPLATES[i];
    allKitCards.push({ card: n, isNormal: true, isUltra: false, copies: 2 });
    const pub = publicCounts.get(n.key) || 0;
    if (pub > 0) depletedParts.push(`${n.key}:${Math.min(pub, 2)}`);
  }
  depletedParts.sort();

  const oppAny = opp as Record<string, any>;
  const hasBoardToken =
    (opp.eddiePos != null && charDef.specialsRangeFromEddie) || oppAny.whirlwindPos != null;
  const tokenPart = hasBoardToken
    ? `|p${opp.pos}|e${opp.eddiePos ?? ''}|w${oppAny.whirlwindPos ?? ''}`
    : '';
  const cacheKey = `${opp.exceeded ? 1 : 0}|g${oppGauge}|f${oppHasActiveFuha ? 1 : 0}|b:${boostKeys.join(',')}|d:${depletedParts.join(',')}${tokenPart}`;

  let bucket = THREAT_PROFILE_CACHE.get(charDef);
  if (bucket) {
    const cached = bucket.get(cacheKey);
    if (cached) return cached;
  }

  const threatCountByRange = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const normalThreatByRange = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const maxPowByRange = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const affordableUltraByRange = [false, false, false, false, false, false, false, false, false];
  const deadzoneByRange = [true, false, false, false, false, false, false, false, false];

  const oppView: Layer2EnginePlayer = hasBoardToken ? opp : { ...opp, pos: 0 };
  const defId: 'p1' | 'p2' = defender ? defender.id : opp.id === 'p1' ? 'p2' : 'p1';

  let longRangeSpecials = 0;
  let closeSpecials = 0;
  let effectiveThreatSpecials = 0;
  let fuhaExtended = 0;
  let maxReachSeen = 3;

  for (let i = 0; i < allKitCards.length; i++) {
    const entry = allKitCards[i];
    const c = entry.card;
    if (!c || c.alwaysMiss) continue;

    // Static kit band contribution (matches prior optimalMax heuristics for Balrog/Juri/Potemkin)
    if (!entry.isNormal && c.range) {
      if (c.range[1] >= 4) longRangeSpecials++;
      if (c.range[0] <= 2) closeSpecials++;
      let effMax = c.range[1];
      if (oppHasActiveFuha && c.fuha && c.fuha.rangeMaxBonus) {
        effMax += Number(c.fuha.rangeMaxBonus) || 0;
        if (effMax >= 5) fuhaExtended++;
      }
      if (typeof c.text === 'string') {
        const m = BEFORE_CLOSE_ADV_RE.exec(c.text);
        if (m) effMax = Math.min(6, effMax + parseInt(m[1], 10));
      }
      if (effMax > maxReachSeen) maxReachSeen = effMax;
      if (effMax >= 4) effectiveThreatSpecials++;
    }

    const pubCount = publicCounts.get(c.key) || 0;
    const remaining = Math.max(0, entry.copies - pubCount);
    if (remaining <= 0) continue;

    if (entry.isUltra && getEffectiveCardGaugeCost(engine, opp, c) > oppGauge) {
      continue;
    }

    const effPow = Math.max(0, (Number(c.pow) || 0) + activeBoostPowBonus);

    for (let d = 1; d <= 8; d++) {
      const defPos = hasBoardToken
        ? oppView.pos + d <= 8
          ? oppView.pos + d
          : Math.max(0, oppView.pos - d)
        : d;
      const defView: Layer2EnginePlayer = {
        id: defId,
        name: defender ? defender.name : defId,
        characterKey: defender ? defender.characterKey : '',
        pos: defPos,
        life: defender ? defender.life : 30,
        maxLife: defender ? defender.maxLife : 30,
        hand: [],
        deck: [],
        discard: [],
        gauge: [],
        overdrive: [],
        sealedCards: [],
        boostsInPlay: [],
        exceeded: false,
        reshuffleUsed: false,
        advantage: false,
        extraActionsRemaining: 0,
        eddiePos: null,
        knownDeckTop: [],
        knownDeckBottom: [],
        turnState: {},
        strikeState: {},
      };
      if (!canCardReachAtDist(c, d, oppView, defView, charDef)) continue;

      if (entry.isNormal) {
        normalThreatByRange[d] += remaining;
      } else {
        threatCountByRange[d] += remaining;
        if (entry.isUltra) affordableUltraByRange[d] = true;
        if (d > maxReachSeen) maxReachSeen = d;
      }
      if (effPow > maxPowByRange[d]) maxPowByRange[d] = effPow;
    }
  }

  let minReach = 8;
  for (let d = 1; d <= 8; d++) {
    deadzoneByRange[d] = threatCountByRange[d] === 0 && normalThreatByRange[d] <= 1;
    if (!deadzoneByRange[d] && d < minReach) minReach = d;
  }
  if (minReach > 8) minReach = 1;

  const capMax = Math.min(8, Math.max(5, maxReachSeen));
  const optimalMax =
    (longRangeSpecials >= 3 && longRangeSpecials > closeSpecials) || fuhaExtended >= 2
      ? 4
      : effectiveThreatSpecials >= 3
        ? 3
        : 2;
  const bandMax = longRangeSpecials >= 2 || maxReachSeen > 3 ? capMax : 3;

  const profile: PublicThreatProfile = {
    min: minReach,
    max: bandMax,
    optimalMax,
    threatCountByRange,
    normalThreatByRange,
    maxPowByRange,
    affordableUltraByRange,
    deadzoneByRange,
  };

  if (!bucket) {
    bucket = new Map();
    THREAT_PROFILE_CACHE.set(charDef, bucket);
  }
  if (bucket.size >= MAX_THREAT_PROFILE_CACHE_PER_CHAR) {
    const firstKey = bucket.keys().next().value;
    if (firstKey !== undefined) bucket.delete(firstKey);
  }
  bucket.set(cacheKey, profile);
  return profile;
}

/**
 * Estimates opponent's public threat range band [minDist, maxDist] without reading opp.hand!
 * Delegates to getPublicThreatProfile for backward compatibility.
 */
export function getPublicOptimalThreatBand(
  opp: Layer2EnginePlayer,
  charactersMap?: Record<string, any>,
  engine?: Layer2EngineInstance,
): ThreatBand {
  const charDef = charactersMap ? charactersMap[opp.characterKey] : undefined;
  if (!charDef) return DEFAULT_THREAT_BAND;
  const profile = getPublicThreatProfile(opp, charactersMap, engine);
  return { min: profile.min, max: profile.max, optimalMax: profile.optimalMax };
}

function hasCornerEscapeTool(player: Layer2EnginePlayer): boolean {
  let expendableForce = 0;
  for (let i = 0; i < player.hand.length; i++) {
    const c = player.hand[i];
    if (!c) continue;
    if (c.key === 'dive' || c.key === 'gg_dive' || c.key === 'cross' || c.key === 'gg_cross') {
      return true;
    }
    if (c.before && (c.before.advance || c.before.close || c.before.retreat)) {
      return true;
    }
    const hooks = c.hooks as Record<string, any> | undefined;
    const boost = c.boost as Record<string, any> | undefined;
    if (
      (hooks && hooks.beforeInteractiveMove && (
        hooks.beforeInteractiveMove.kind === 'teleport' ||
        hooks.beforeInteractiveMove.kind === 'move_adjacent' ||
        hooks.beforeInteractiveMove.kind === 'advance_or_retreat'
      )) ||
      (boost && boost.choice && (boost.choice.kind === 'teleport_space' || boost.choice.kind === 'teleport_adjacent'))
    ) {
      return true;
    }
    expendableForce += c.type === 'ultra' ? 2 : 1;
  }
  return expendableForce >= 4;
}

/**
 * Single-player raw neutral equity Phi_p(s) decomposing into 5 non-overlapping terms:
 *   Phi_life + Phi_cards + Phi_EX + Phi_pos + Phi_tempo
 * Strictly uses only `p`'s own hand and `opp`'s public board state (or symmetric determinization).
 */
export function evaluateSinglePlayerNeutralEquity(
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  charactersMap?: Record<string, any>,
): number {
  const charDef = charactersMap ? charactersMap[player.characterKey] : undefined;
  const dist = Math.abs(player.pos - opponent.pos);
  const oppProfile = getPublicThreatProfile(opponent, charactersMap, engine, player);
  const gauge = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
  const exceedCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
  const maxHand = typeof engine.getMaxHandSize === 'function' ? engine.getMaxHandSize(player.characterKey) : 7;

  // 1. Life & Nonlinear Lethal Threat (driven by PublicThreatProfile)
  const life = Math.max(0, player.life);
  let phiLife = 1.0 * life + 4.5 * Math.log((life + 4.0) / 4.0);
  if (
    !oppProfile.deadzoneByRange[dist] &&
    (life <= oppProfile.maxPowByRange[dist] || (life <= 7 && dist >= oppProfile.min && dist <= oppProfile.max))
  ) {
    phiLife -= 3.2;
    if (oppProfile.affordableUltraByRange[dist] && life <= oppProfile.maxPowByRange[dist]) {
      phiLife -= 0.8;
    }
  }

  // 2. Card Advantage vs. Cycle-1 Deck Fatigue
  const handVal = diminishingHandUtility(player.hand.length, maxHand);
  const deckFatigue = player.reshuffleUsed
    ? 14.0 / Math.pow(Math.max(1, player.deck.length), 1.35)
    : 0;
  const phiCards = handVal - deckFatigue;

  // 3. EX Pair Preservation Bonus + Range Fit (honoring Eddie, Axl, Nu-13, Jack-O, C. Viper modifiers)
  let reachable = 0;
  let validAttacks = 0;
  let phiEx = 0;
  const hand = player.hand;
  const handLen = hand.length;

  if (handLen <= 30) {
    let seenMask = 0;
    for (let i = 0; i < handLen; i++) {
      const c = hand[i];
      if (!c) continue;
      const canAttackHere = !c.alwaysMiss && getEffectiveCardGaugeCost(engine, player, c) <= gauge;
      let reachesHere = false;
      if (canAttackHere) {
        validAttacks++;
        reachesHere = canCardReachAtDist(c, dist, player, opponent, charDef);
        if (reachesHere) reachable++;
      }
      if ((seenMask & (1 << i)) === 0) {
        const key = c.key;
        let cnt = 1;
        for (let j = i + 1; j < handLen; j++) {
          const c2 = hand[j];
          if (c2 && c2.key === key) {
            cnt++;
            seenMask |= 1 << j;
          }
        }
        if (cnt >= 2) {
          const highImpact =
            (c.pow || 0) >= 5 ||
            c.type !== 'normal' ||
            key === 'focus' ||
            key === 'gg_focus' ||
            key === 'block' ||
            key === 'gg_block' ||
            key === 'cross' ||
            key === 'gg_cross'
              ? 0.35
              : 0;
          const inRange = (canAttackHere ? reachesHere : canCardReachAtDist(c, dist, player, opponent, charDef)) ? 0.25 : 0;
          phiEx += 0.55 + highImpact + inRange;
        }
      }
    }
  } else {
    const counts = new Map<string, number>();
    const sampleCard = new Map<string, Layer2CardInstance>();
    for (let i = 0; i < handLen; i++) {
      const c = hand[i];
      if (!c) continue;
      counts.set(c.key, (counts.get(c.key) || 0) + 1);
      if (!sampleCard.has(c.key)) sampleCard.set(c.key, c);
      if (!c.alwaysMiss && getEffectiveCardGaugeCost(engine, player, c) <= gauge) {
        validAttacks++;
        if (canCardReachAtDist(c, dist, player, opponent, charDef)) reachable++;
      }
    }
    for (const [key, cnt] of counts.entries()) {
      if (cnt >= 2) {
        const card = sampleCard.get(key)!;
        const highImpact =
          (card.pow || 0) >= 5 ||
          card.type !== 'normal' ||
          key === 'focus' ||
          key === 'gg_focus' ||
          key === 'block' ||
          key === 'gg_block' ||
          key === 'cross' ||
          key === 'gg_cross'
            ? 0.35
            : 0;
        const inRange = canCardReachAtDist(card, dist, player, opponent, charDef) ? 0.25 : 0;
        phiEx += 0.55 + highImpact + inRange;
      }
    }
  }
  const rangeFit = validAttacks > 0 ? reachable / validAttacks : 0;

  // 4. Positional & Corner Control (0..8 internal coordinates, center = 4, corners = 0 or 8)
  const center = 0.65 * (1 - Math.abs(player.pos - 4) / 4);
  const atEdge = player.pos === 0 || player.pos === 8;
  const nearEdge = player.pos === 1 || player.pos === 7;
  const prefersEdge = !!(charDef && charDef.specialsUltrasStatModsIfAtEdge);
  let cornerTerm = 0;
  if (prefersEdge) {
    cornerTerm = atEdge ? 0.9 : nearEdge ? 0.3 : 0;
  } else {
    const rawCorner = atEdge ? 1.65 : nearEdge ? 0.7 : 0;
    if (rawCorner > 0) {
      const escapeDisc = hasCornerEscapeTool(player) ? 0.55 : 0;
      cornerTerm = -rawCorner * (1 - escapeDisc);
    }
  }
  const oppCharDef = charactersMap ? charactersMap[opponent.characterKey] : undefined;
  const oppEdgePush = oppCharDef && typeof oppCharDef.edgePushLifeLoss === 'number' ? oppCharDef.edgePushLifeLoss : 0;
  const oppShortPush = (oppCharDef && typeof oppCharDef.shortPushLifeLoss === 'number' && opponent.exceeded)
    ? oppCharDef.shortPushLifeLoss
    : 0;
  const effEdgePush = Math.max(oppEdgePush, oppShortPush);
  const twoFromEdge = player.pos === 2 || player.pos === 6;
  const edgePinPenalty = effEdgePush > 0
    ? (atEdge ? -1.15 * effEdgePush : nearEdge ? -0.65 * effEdgePush : twoFromEdge ? -0.25 * effEdgePush : 0)
    : 0;
  let deadzonePenalty = 0;
  if (charDef && typeof charDef.normalsRangeMinBonus === 'function' && (charDef.normalsRangeMinBonus(player) || 0) > 0 && dist === 1) {
    let hasRange1Safety = false;
    for (let i = 0; i < player.hand.length; i++) {
      const hc = player.hand[i];
      if (!hc) continue;
      if (hc.alwaysMiss || (hc.type !== 'normal' && canCardReachAtDist(hc, 1, player, opponent, charDef))) {
        hasRange1Safety = true;
        break;
      }
    }
    deadzonePenalty = hasRange1Safety ? -0.75 : -1.35;
  }
  let pullSetupTerm = 0;
  let pushShortfallTerm = 0;
  let closeShortfallTerm = 0;
  let discardScaleTerm = 0;
  let textPosBonus = 0;
  const oppWallSpaces = opponent.pos > player.pos ? 8 - opponent.pos : opponent.pos;
  const selfAtEdge = player.pos === 0 || player.pos === 8;
  for (let i = 0; i < player.hand.length; i++) {
    const hc = player.hand[i];
    if (!hc || getEffectiveCardGaugeCost(engine, player, hc) > gauge) continue;
    if (pullSetupTerm === 0 && isPullScalingAdvanceAsFarCard(hc)) {
      const pullDist = computeAdvanceAsFarPullDistance(player.pos, opponent.pos).actualMoved;
      pullSetupTerm = 0.16 * pullDist;
    }
    const flags = getPositioningTextFlags(hc);
    if (flags === NO_POS_FLAGS) continue;
    if (pushShortfallTerm === 0 && flags.pushShortfall > 0 && oppWallSpaces < flags.pushShortfall) {
      pushShortfallTerm = 0.45;
    }
    if (closeShortfallTerm === 0 && flags.closeShortfall > 0 && dist <= flags.closeShortfall) {
      closeShortfallTerm = 0.4;
    }
    if (
      discardScaleTerm === 0 &&
      flags.discardScalePow &&
      player.discard.length >= 6 &&
      hc.range &&
      dist >= hc.range[0] &&
      dist <= hc.range[1]
    ) {
      discardScaleTerm = 0.08 * Math.min(12, player.discard.length);
    }
    if (textPosBonus < 0.7) {
      if (flags.oppAtEdgeBonus && oppWallSpaces === 0) textPosBonus += 0.4;
      if (flags.selfAtEdgeBonus && selfAtEdge) textPosBonus += 0.35;
      if (flags.range5Bonus && dist >= 5) textPosBonus += 0.25;
      if (flags.range1Bonus && dist === 1) textPosBonus += 0.25;
      if (flags.distSpdScale && dist >= 3) textPosBonus += 0.1 * Math.min(4, dist - 2);
      if (flags.boostCountScale && player.boostsInPlay.length > 0) {
        textPosBonus += 0.15 * Math.min(3, player.boostsInPlay.length);
      }
    }
  }
  const phiPos = center + cornerTerm + edgePinPenalty + 0.9 * rangeFit + deadzonePenalty + pullSetupTerm + pushShortfallTerm + closeShortfallTerm + discardScaleTerm + Math.min(0.7, textPosBonus);

  // 5. Tempo, Initiative, Active Boosts, Gauge, Exceed & Overdrive
  const isActive = engine.active === player.id;
  let initTerm = isActive
    ? 1.45
    : oppProfile.deadzoneByRange[dist]
      ? 0
      : oppProfile.affordableUltraByRange[dist]
        ? -2.1
        : dist >= oppProfile.min && dist <= oppProfile.optimalMax
          ? -1.85
          : 0;
  if (player.advantage) initTerm += 0.65;
  if ((player.extraActionsRemaining || 0) > 0) initTerm += 1.0 * (player.extraActionsRemaining || 0);

  let boostTerm = 0;
  let hasSpdPowThreshold = false;
  let hasPowMultiplierOrBonus = false;
  for (let i = 0; i < player.boostsInPlay.length; i++) {
    const bCard = player.boostsInPlay[i].card;
    boostTerm += scoreContinuousBoostCard(bCard, dist);
    if (bCard && bCard.boost) {
      if (bCard.boost.spdBonusIfBonusPowAtLeast) hasSpdPowThreshold = true;
      if (bCard.boost.doublePositivePowBonuses || ((bCard.boost.statMods && bCard.boost.statMods.pow) || bCard.boost.pow || 0) > 0) hasPowMultiplierOrBonus = true;
    }
  }
  if (hasSpdPowThreshold && (hasPowMultiplierOrBonus || (charDef && charDef.grantsMutualCriticalPow && gauge >= 1))) {
    boostTerm += 0.75;
  }

  let gaugeTerm = 0.55 * gauge;
  if (!player.exceeded && exceedCost > 0 && gauge >= exceedCost) {
    gaugeTerm += 0.85;
  }
  let exceedTerm = 0;
  if (player.exceeded) {
    const exceedBaseScale =
      exceedCost > 0 ? (1.65 + 0.55 * Math.min(6, exceedCost)) / 2.2 : 1.85 / 2.2;
    const exceedSign = charDef && charDef.exceedIsPenalty ? -1 : 1;
    if (charDef && charDef.overdrive) {
      const odScale =
        Math.min(1.1, 0.65 + 0.35 * ((player.overdrive ? player.overdrive.length : 0) / Math.max(1, exceedCost))) *
        exceedBaseScale;
      exceedTerm = exceedSign * 2.2 * odScale;
    } else {
      exceedTerm = exceedSign * 2.2 * exceedBaseScale;
    }
    if (charDef && charDef.grantsMutualCriticalPow) {
      exceedTerm += 0.65;
    }
  }

  let resourceZoneTerm = 0;
  if (player.chargedCard) {
    resourceZoneTerm += player.exceeded ? 1.55 : 1.15;
  }
  if (player.fuhaCards && player.fuhaCards.length > 0) {
    resourceZoneTerm += 0.72 * Math.min(3, player.fuhaCards.length);
  }
  if ((player.kunai || 0) > 0) {
    resourceZoneTerm += 0.42 * Math.min(6, player.kunai || 0);
  }
  if ((player as Record<string, any>).poisoned) {
    resourceZoneTerm -= opponent.exceeded ? 2.1 : 1.55;
  }
  const pClouds = (player as Record<string, any>).poisonClouds as number[] | undefined;
  if (Array.isArray(pClouds) && pClouds.length > 0) {
    for (let i = 0; i < pClouds.length; i++) {
      const sp = pClouds[i];
      const between = (player.pos < sp && sp < opponent.pos) || (opponent.pos < sp && sp < player.pos);
      resourceZoneTerm += 0.55 + (between ? 0.45 : Math.abs(sp - opponent.pos) === 1 ? 0.35 : 0);
    }
  }
  if (charDef && charDef.usesEddie && player.eddiePos != null) {
    const ed = Math.abs((player.eddiePos as number) - opponent.pos);
    resourceZoneTerm += ed >= 1 && ed <= 3 ? 0.75 : ed === 0 ? 0.6 : 0.35;
  }
  if (charDef && charDef.usesWhirlwind && (player as Record<string, any>).whirlwindPos != null) {
    const wPos = Number((player as Record<string, any>).whirlwindPos);
    if (wPos === opponent.pos) {
      resourceZoneTerm += 0.95;
    } else if ((player.pos < wPos && wPos < opponent.pos) || (opponent.pos < wPos && wPos < player.pos)) {
      resourceZoneTerm += 0.75;
    } else if (Math.abs(wPos - player.pos) <= 2 || Math.abs(wPos - opponent.pos) <= 2) {
      resourceZoneTerm += 0.35;
    }
  }

  const phiTempo = initTerm + boostTerm + gaugeTerm + exceedTerm + resourceZoneTerm;

  return phiLife + phiCards + phiEx + phiPos + phiTempo;
}

/**
 * Computes strictly antisymmetric neutral state value V_leaf(s) / H_neutral(s) ∈ [-1, +1]
 * from `perspectiveId`'s viewpoint:
 *   evaluateNeutralState(engine, 'p1') === -evaluateNeutralState(engine, 'p2')
 */
export function evaluateNeutralState(
  engine: Layer2EngineInstance,
  perspectiveId: 'p1' | 'p2',
  charactersMap?: Record<string, any>,
  opts?: { readonly vStrikeStar?: number; readonly useAnalyticBaseline?: boolean },
): number {
  const me = engine.P(perspectiveId);
  const opp = engine.P(engine.other(perspectiveId));

  if (engine.gameOver || engine.winner || me.life <= 0 || opp.life <= 0) {
    if (engine.winner === perspectiveId || (opp.life <= 0 && me.life > 0)) return 1.0;
    if (engine.winner === opp.id || (me.life <= 0 && opp.life > 0)) return -1.0;
    return 0.0;
  }

  if (!(opts && opts.useAnalyticBaseline)) {
    const vLeafHead = getCalibratedWeights().vLeaf;
    if (hasTrainedWeights(vLeafHead)) {
      const vStrike = opts && typeof opts.vStrikeStar === 'number' ? opts.vStrikeStar : 0;
      const baseMe = extractNeutralLeafSideFeatures(engine, me, opp, vStrike, charactersMap, LEAF_SCRATCH, 0);
      const baseOpp = extractNeutralLeafSideFeatures(
        engine,
        opp,
        me,
        -vStrike,
        charactersMap,
        LEAF_SCRATCH,
        NEUTRAL_LEAF_FEATURE_DIM,
      );
      return evaluateAntisymmetricHead(LEAF_SCRATCH, vLeafHead, true, (baseMe - baseOpp) / 16.0);
    }
  }

  const phiMe = evaluateSinglePlayerNeutralEquity(engine, me, opp, charactersMap);
  const phiOpp = evaluateSinglePlayerNeutralEquity(engine, opp, me, charactersMap);
  return Math.tanh((phiMe - phiOpp) / 16.0);
}

/**
 * Hard survival filter for smart heavy playouts:
 * prevents suicidal self-mill (Prepare / Change Cards at Cycle-1 deck <= 2) and
 * walking into opponent optimal threat range at critically low HP without striking.
 */
export function isSuicidalNeutralAction(
  engine: Layer2EngineInstance,
  actorId: 'p1' | 'p2',
  macro: NeutralMacroAction,
  globals: EngineGlobals,
): boolean {
  const player = engine.P(actorId);
  const opp = engine.P(engine.other(actorId));
  const t = macro.payload.type;

  // Immediate Cycle-1 self-mill prevention
  if (player.reshuffleUsed) {
    if (t === 'prepare' && player.deck.length <= 2) return true;
    if (t === 'changecards' && player.deck.length <= (macro.payload.count || 1) + 1) return true;
  }

  // Low-HP passive turn passing inside opponent optimal threat band
  const oppCharDef = (globals.CHARACTERS ? globals.CHARACTERS[opp.characterKey] : undefined) as Record<string, any> | undefined;
  const oppFuhaThreat = !!(
    oppCharDef &&
    oppCharDef.hasFuha &&
    (opp.exceeded || (Array.isArray(opp.fuhaCards) && opp.fuhaCards.length > 0))
  );
  const lowHpThreshold = opp.chargedCard ? 8 : oppFuhaThreat ? 7 : 6;
  const oppProfile = getPublicThreatProfile(opp, globals.CHARACTERS, engine, player);
  const effOptimalMax = opp.chargedCard
    ? Math.min(4, oppProfile.optimalMax + 1)
    : oppFuhaThreat
      ? Math.min(5, oppProfile.optimalMax + 1)
      : oppProfile.optimalMax;
  if (t === 'move' && typeof macro.targetSpace === 'number') {
    const nextDist = Math.abs(macro.targetSpace - opp.pos);
    const curDist = Math.abs(player.pos - opp.pos);
    if (!oppProfile.deadzoneByRange[nextDist]) {
      const dangerHp = Math.max(
        lowHpThreshold,
        oppProfile.affordableUltraByRange[nextDist] ? oppProfile.maxPowByRange[nextDist] : 0,
      );
      if (
        player.life <= dangerHp &&
        nextDist < curDist &&
        (nextDist <= effOptimalMax || oppProfile.affordableUltraByRange[nextDist])
      ) {
        return true;
      }
    }
  }
  if (t === 'prepare' || t === 'changecards') {
    const curDist = Math.abs(player.pos - opp.pos);
    if (!oppProfile.deadzoneByRange[curDist]) {
      const dangerHp = Math.max(
        lowHpThreshold,
        oppProfile.affordableUltraByRange[curDist] ? oppProfile.maxPowByRange[curDist] : 0,
      );
      if (
        player.life <= dangerHp &&
        (curDist <= effOptimalMax || oppProfile.affordableUltraByRange[curDist])
      ) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Evaluates distance-sensitive counterplay penalties from active opponent continuous boosts.
 * Strictly reads public `opp.boostsInPlay`, performs zero Engine.cloneForSearch calls,
 * and contains zero fighter-key branches.
 */
export function scoreOpponentBoostCounterplay(
  opp: Layer2EnginePlayer,
  dist: number,
  isInitiatingStrike: boolean,
): number {
  if (!Array.isArray(opp.boostsInPlay) || opp.boostsInPlay.length === 0) return 0;
  let penalty = 0;
  for (let i = 0; i < opp.boostsInPlay.length; i++) {
    const entry = opp.boostsInPlay[i];
    const b = entry && entry.card && (entry.card.boost as Record<string, any> | undefined);
    if (!b) continue;
    if (Array.isArray(b.rangeImmuneRanges) && b.rangeImmuneRanges.includes(dist)) {
      penalty -= isInitiatingStrike ? 1.15 : 0.85;
    }
    if (b.forcesOpponentWildSwingOnInitiate && isInitiatingStrike) {
      penalty -= 1.45;
    }
    if (typeof b.onEndOfStrike === 'function') {
      const maxR = typeof b.onEndOfStrikeMaxRange === 'number' ? b.onEndOfStrikeMaxRange : 8;
      if (dist <= maxR) {
        penalty -= isInitiatingStrike ? 0.8 : 0.55;
      }
    }
    if (b.onWasHitAtRange1 && dist === 1) {
      penalty -= isInitiatingStrike ? 0.85 : 0.45;
    }
    if (b.opponentCannotMove && !isInitiatingStrike && dist <= 3) {
      penalty -= 0.35;
    }
  }
  return penalty;
}

/**
 * Fast heuristic action score used for PUCT prior softmax P_prior(u, a) and
 * smart epsilon-greedy heavy playouts.
 */
export function scoreNeutralActionQuick(
  engine: Layer2EngineInstance,
  actorId: 'p1' | 'p2',
  macro: NeutralMacroAction,
  globals: EngineGlobals,
): number {
  const player = engine.P(actorId);
  const opp = engine.P(engine.other(actorId));
  const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
  const dist = Math.abs(player.pos - opp.pos);
  const oppBand = getPublicOptimalThreatBand(opp, globals.CHARACTERS);
  const gauge = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
  const exceedCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
  const maxHand = typeof engine.getMaxHandSize === 'function' ? engine.getMaxHandSize(player.characterKey) : 7;
  const t = macro.payload.type;

  const cardForceVal = (c: Layer2CardInstance): number =>
    typeof engine.forceValueOfCard === 'function' ? engine.forceValueOfCard(c) : c.type === 'ultra' ? 2 : 1;

  const liveReach = (
    d: number,
    excludeUids?: string | ReadonlySet<string>,
    extraBoostCard?: Layer2CardInstance | boolean,
  ): { count: number; maxPow: number; hasEx: boolean; initBonus: number } => {
    const counts = new Map<string, number>();
    let count = 0;
    let maxPow = 0;
    let hasEx = false;
    let initBonus = 0;
    const simBoostCard: Layer2CardInstance =
      typeof extraBoostCard === 'object' && extraBoostCard
        ? extraBoostCard
        : { uid: '__sim__', key: '__sim__', name: '', type: 'special' as const, range: null, pow: 0, spd: 0, arm: 0, grd: 0 };
    const simPlayer =
      extraBoostCard
        ? { ...player, boostsInPlay: [...player.boostsInPlay, { card: simBoostCard }] }
        : player;
    const hasAttackStatMods = !!(charDef && typeof charDef.attackStatMods === 'function');
    const isExcluded = (uid: string) =>
      typeof excludeUids === 'string'
        ? uid === excludeUids
        : excludeUids
          ? excludeUids.has(uid)
          : false;
    let availForce = 0;
    for (const hc of player.hand) {
      if (hc && !isExcluded(hc.uid)) availForce += cardForceVal(hc);
    }
    for (const gc of player.gauge) {
      if (gc && !isExcluded(gc.uid)) availForce += cardForceVal(gc);
    }
    if (player.chargedCard) {
      const ch = player.chargedCard;
      if (!ch.alwaysMiss && ch.range && getEffectiveCardGaugeCost(engine, player, ch) <= gauge) {
        const reaches = canCardReachAtDistWithSetOption(ch, d, simPlayer, opp, charDef, availForce, gauge, true);
        if (reaches) {
          count = 1;
          const mods = hasAttackStatMods
            ? (charDef!.attackStatMods(simPlayer, ch, { initiator: true, dist: d }) as Record<string, number> | null | undefined)
            : null;
          const chIsSpecOrUltra = ch.type === 'special' || ch.type === 'ultra';
          const chBonusPow = (chIsSpecOrUltra ? (player.exceeded ? 2 : 1) : 0) + (Number((ch.hooks as Record<string, any> | undefined)?.fromChargedCardStatMods?.pow) || 0) + (mods?.pow || 0);
          maxPow = (ch.pow || 0) + chBonusPow;
          if (mods) {
            initBonus = 0.22 * (mods.pow || 0) + 0.28 * (mods.spd || 0) + 0.14 * (mods.arm || 0);
          }
          const partner = player.hand.find((hc) => hc && !isExcluded(hc.uid) && hc.key === ch.key);
          const exGauge = getEffectiveCardGaugeCost(engine, player, ch) + (Number((ch as Record<string, any>).exExtraGaugeCost) || 0);
          if (partner && (ch.type !== 'ultra' || exGauge <= gauge)) {
            hasEx = true;
            maxPow += 1;
          }
        }
      }
      return { count, maxPow, hasEx, initBonus };
    }
    for (const c of player.hand) {
      if (!c || isExcluded(c.uid) || c.alwaysMiss || getEffectiveCardGaugeCost(engine, player, c) > gauge || !c.range) continue;
      if ((c.isFatality || c.type === 'fatality') && opp.life > (c.fatalityThreshold != null ? c.fatalityThreshold : 8)) continue;
      if (charDef && typeof charDef.invalidStrikeCard === 'function' && charDef.invalidStrikeCard(simPlayer, c)) continue;
      const remForce = availForce - cardForceVal(c);
      if (canCardReachAtDistWithSetOption(c, d, simPlayer, opp, charDef, remForce, gauge, true)) {
        count++;
        const mods = hasAttackStatMods
          ? (charDef!.attackStatMods(simPlayer, c, { initiator: true, dist: d }) as Record<string, number> | null | undefined)
          : null;
        const rcb = (d === 1 && charDef && typeof charDef.rangeConditionalStatBonus === 'function')
          ? (charDef.rangeConditionalStatBonus(simPlayer) as Record<string, number> | null | undefined)
          : null;
        const effPow = (c.pow || 0) + (mods?.pow || 0) + (rcb?.pow || 0);
        if (effPow > maxPow) maxPow = effPow;
        if (mods) {
          const cardInitBonus = 0.22 * (mods.pow || 0) + 0.28 * (mods.spd || 0) + 0.14 * (mods.arm || 0);
          if (cardInitBonus > initBonus) initBonus = cardInitBonus;
        }
        if (rcb) {
          const rcbBonus = 0.22 * (rcb.pow || 0) + 0.28 * (rcb.spd || 0) + 0.14 * (rcb.arm || 0);
          if (rcbBonus > initBonus) initBonus = rcbBonus;
        }
        const next = (counts.get(c.key) || 0) + 1;
        counts.set(c.key, next);
        if (next >= 2) hasEx = true;
      }
    }
    return { count, maxPow, hasEx, initBonus };
  };

  const buildExcludedSet = (baseUid?: string): Set<string> => {
    const s = new Set<string>();
    if (baseUid) s.add(baseUid);
    if (Array.isArray(macro.payload.forceUids)) {
      for (const u of macro.payload.forceUids) {
        if (typeof u === 'string') s.add(u);
      }
    }
    return s;
  };

  const applyBoostDistDelta = (
    d: number,
    bCard: Layer2CardInstance | undefined,
    boostChoice?: Record<string, any> | null,
  ): number => {
    if (!bCard || !bCard.boost) return d;
    if (boostChoice && typeof boostChoice.teleportSpace === 'number') {
      return Math.abs(boostChoice.teleportSpace - opp.pos);
    }
    const bChoice = bCard.boost.choice as Record<string, any> | undefined;
    if (bChoice && bChoice.kind === 'teleport_adjacent') {
      return 1;
    }
    if (bCard.key === 'scorpion_hellport') {
      const behind = opp.pos + (player.pos < opp.pos ? 1 : -1);
      if (behind >= 0 && behind <= 8) return 1;
    }
    if (bChoice && bChoice.kind === 'teleport_space') {
      const engAny = engine as Record<string, any>;
      if (typeof engAny.getTeleportSpaces === 'function') {
        const spaces: number[] = engAny.getTeleportSpaces(player, opp, bChoice.maxDist || 3);
        let bestDist = d;
        let bestCount = -1;
        for (const sp of spaces) {
          const spDist = Math.abs(sp - opp.pos);
          const cnt = liveReach(spDist, bCard.uid).count;
          if (cnt > bestCount) {
            bestCount = cnt;
            bestDist = spDist;
          }
        }
        return bestDist;
      }
    }
    const sum = getBoostEffectSummary(bCard, d);
    let cur = d;
    const isDirChoice = bChoice && (bChoice.kind === 'direction' || bChoice.kind === 'self_move_up_to');
    const isSelfAdvanceChoice = bChoice && bChoice.kind === 'self_advance';
    const isPushPullChoice = bChoice && bChoice.kind === 'push_pull';
    const chosenSteps = boostChoice && typeof boostChoice.advanceSteps === 'number' ? boostChoice.advanceSteps : null;
    if (isSelfAdvanceChoice) {
      const retFirst = Number(bChoice.retreatFirst) || 0;
      if (retFirst > 0) cur = Math.min(8, cur + retFirst);
      const steps = chosenSteps != null ? chosenSteps : (sum.advance || Number(bChoice.max) || Number(bChoice.min) || 0);
      if (steps > 0) {
        cur = steps < cur ? cur - steps : Math.max(1, 1 + steps - cur);
      }
    } else if (isDirChoice && bChoice.kind === 'self_move_up_to' && chosenSteps === 0) {
      return cur;
    } else if (isDirChoice && boostChoice && boostChoice.moveDirection === 'retreat') {
      const steps = chosenSteps ?? (sum.advance || Number(bChoice.amount) || 0);
      cur = Math.min(8, cur + steps);
    } else if (isDirChoice && boostChoice && boostChoice.moveDirection === 'advance' && chosenSteps != null) {
      cur = chosenSteps < cur ? cur - chosenSteps : Math.max(1, 1 + chosenSteps - cur);
    } else if (isPushPullChoice && boostChoice && boostChoice.pushPullDirection === 'push') {
      const steps = sum.pull || sum.push || Number(bChoice.amount) || 1;
      cur = Math.min(8, cur + steps);
    } else if (isPushPullChoice && boostChoice && boostChoice.pushPullDirection === 'pull') {
      const steps = sum.pull || sum.push || Number(bChoice.amount) || 1;
      cur = Math.max(1, cur - steps);
    } else {
      if (sum.close > 0) cur = Math.max(1, cur - sum.close);
      if (sum.advance > 0) cur = sum.advance < cur ? cur - sum.advance : Math.max(1, 1 + sum.advance - cur);
      if (sum.pull > 0) cur = Math.max(1, cur - sum.pull);
      if (sum.retreat > 0) cur = Math.min(8, cur + sum.retreat);
      if (sum.push > 0) cur = Math.min(8, cur + sum.push);
    }
    return cur;
  };

  const curReach = liveReach(dist);
  const mustStrikeToKeepExceed = !!(player.exceeded && charDef && charDef.revertOnNonStrikeTurn);

  if (t === 'strike') {
    const fatCard = player.fatalityState === 'in_hand'
      ? (player.hand.find((c) => c && (c.isFatality || c.type === 'fatality')) || player.fatalityCard || null)
      : null;
    const fatThresh = fatCard && fatCard.fatalityThreshold != null ? fatCard.fatalityThreshold : 8;
    const hasLiveFatality = !!(
      fatCard &&
      gauge >= 2 &&
      opp.life <= fatThresh &&
      canCardReachAtDist(fatCard, dist, player, opp, charDef, undefined, true)
    );
    if (curReach.count === 0 && !hasLiveFatality) return -2.6;
    let score = 1.25 + Math.min(1.6, curReach.count * 0.4) + (curReach.hasEx ? 0.9 : 0) + curReach.initBonus;
    if (curReach.maxPow >= opp.life) score += 2.8;
    if (hasLiveFatality) score += 3.2;
    if (player.boostsInPlay.length > 0) score += 0.95;
    if (player.reshuffleUsed && player.deck.length <= 2) score += 1.5; // Strikes don't draw EoT!
    if (mustStrikeToKeepExceed) score += 0.9;
    if (opp.chargedCard && dist >= 4) score += dist >= 5 ? 0.75 : 0.45; // Force locked Charged Card whiff at Range 4+
    if (!(hasLiveFatality || curReach.maxPow >= opp.life)) {
      score += scoreOpponentBoostCounterplay(opp, dist, true);
    } else if (
      Array.isArray(opp.boostsInPlay) &&
      opp.boostsInPlay.some((e) => Array.isArray((e?.card?.boost as Record<string, any> | undefined)?.rangeImmuneRanges) && (e.card.boost as Record<string, any>).rangeImmuneRanges.includes(dist))
    ) {
      score -= 1.15;
    }
    return score;
  }

  if (t === 'exceed') {
    let score = 2.45;
    if (charDef && charDef.onExceed) score += 0.65;
    if (charDef && charDef.isMortalKombat && player.fatalityState === 'set_aside') {
      const fThresh = (player.fatalityCard && player.fatalityCard.fatalityThreshold) || 8;
      if (opp.life <= fThresh) score += 2.2;
    }
    if (charDef && (charDef.gaugeIsBoostArmory || charDef.usesEddie || charDef.overdrive)) score += 0.55;
    if (
      charDef &&
      (charDef.attackRangeBonus ||
        charDef.normalsStatMods ||
        charDef.specialsUltrasStatModsIfAtEdge ||
        charDef.mayStrikeAfterChangeCards)
    ) {
      score += 0.45;
    }
    if (charDef && charDef.grantsMutualCriticalPow) {
      score += 0.55;
      const hasPowSpdBoost =
        player.boostsInPlay.some((be) => be.card.boost?.spdBonusIfBonusPowAtLeast || be.card.boost?.doublePositivePowBonuses) ||
        player.hand.some((hc) => hc.boost?.spdBonusIfBonusPowAtLeast || hc.boost?.doublePositivePowBonuses);
      if (hasPowSpdBoost) score += 0.35;
    }
    const lifeThresh = (charDef && charDef.optionalExceedLifeThreshold) || 7;
    if (player.life <= lifeThresh && dist <= oppBand.optimalMax && !(charDef && charDef.onExceed)) {
      score -= 0.65;
    }
    return score;
  }

  if (t === 'burst') {
    return 2.15;
  }

  if (t === 'boost' && macro.cardKey) {
    const card =
      (macro.payload.uid && player.hand.find((c) => c.uid === macro.payload.uid)) ||
      player.hand.find((c) => c.key === macro.cardKey);
    const bVal = card ? estimateQuickBoostValue(card, player, opp, dist, engine, charDef) : 0.4;
    let score = 0.38 + bVal * 0.78 - macro.forceCost * 0.55;
    if (bVal < 0 && opp.life > 8) {
      score -= 0.7; // Strongly discourage playing opponent-buffing boosts outside lethal windows
    }

    const boostObj = card && card.boost ? (card.boost as Record<string, any>) : undefined;
    const boostSummary = card ? getBoostEffectSummary(card, dist) : null;
    const isContinuous = !!(boostObj && boostObj.continuous);
    const excluded = buildExcludedSet(card ? card.uid : undefined);
    let postDist = applyBoostDistDelta(dist, card, macro.payload.boostChoice);
    if (macro.payload.retreatAfterBoost && charDef && charDef.mayRetreatAfterBoost) {
      postDist = Math.min(8, postDist + 1);
    }
    if (macro.payload.moveAfterContinuousBoost && charDef && charDef.mayMove1AfterContinuousBoost && player.exceeded && isContinuous) {
      if (macro.payload.moveAfterContinuousBoost === 'advance') postDist = Math.max(1, postDist - 1);
      else if (macro.payload.moveAfterContinuousBoost === 'retreat') postDist = Math.min(8, postDist + 1);
    }
    if (isContinuous && charDef && charDef.opponentStatModsIfOwnContinuousBoost && player.boostsInPlay.length === 0) {
      score += player.exceeded ? 0.65 : 0.45; // Activates -1 opp SPD chill (+1 ARM in Exceed)
    }
    if (boostObj && boostObj.choice && (boostObj.choice.kind === 'teleport_space' || boostObj.choice.kind === 'teleport_adjacent')) {
      const curWithoutSelf = liveReach(dist, excluded);
      const postReach = liveReach(postDist, excluded);
      if (curWithoutSelf.count === 0 && postReach.count > 0) {
        score += 1.15;
      }
    }
    const simBoostParam = isContinuous && card ? card : false;

    const mayFollowupStrike = !!(
      (charDef && charDef.mayStrikeAfterContinuousBoost && isContinuous) ||
      (boostObj && boostObj.mayTriggerStrike) ||
      (boostObj && boostObj.conditionalMayTriggerStrike && postDist === 1)
    );
    if (mayFollowupStrike) {
      const postReach = liveReach(postDist, excluded, simBoostParam);
      if (macro.payload.followUpStrike) {
        score += postReach.count > 0 ? 1.05 + (player.exceeded ? 0.45 : 0) : -1.8;
      } else {
        // Holding Continuous Boost safely when out of range or building Burst Time setup
        score += postReach.count === 0 ? 0.45 : 0.15;
      }
    }

    // Mandatory triggersStrike boosts (e.g., Focus, GG Focus, or Dash Low if Charged): never trigger forced whiff/Block Strike out of range!
    const triggersStrikeNow = !!(boostObj && (boostObj.triggersStrike || (boostObj.conditionalTriggersStrikeIfCharged && player.chargedCard)));
    if (triggersStrikeNow) {
      const postReach = liveReach(postDist, excluded, simBoostParam);
      const drawCount = boostSummary ? boostSummary.draw : (boostObj.draw || 0) + (boostObj.nowDraw || 0);
      if (postReach.count === 0 && drawCount < 2) {
        score -= 2.4;
      } else if (postReach.count > 0) {
        score += 0.45 + (postReach.maxPow >= opp.life ? 1.2 : 0);
      }
      score += scoreOpponentBoostCounterplay(opp, postDist, true);
    } else if (mayFollowupStrike && macro.payload.followUpStrike) {
      score += scoreOpponentBoostCounterplay(opp, postDist, true);
    }

    const rawCancelInfo = getCancelBehaviorInfo(charDef, !!player.exceeded);
    const firstCancelAvail = player.turnState?.firstCancelThisTurn !== false;
    const cancelInfo =
      !firstCancelAvail && charDef && charDef.key === 'ky'
        ? { ...rawCancelInfo, hasMove: false, moveAmount: 0, draws: 0 }
        : rawCancelInfo;
    const hasCancelSynergy =
      cancelInfo.hasMove ||
      cancelInfo.draws > 0 ||
      cancelInfo.powBonus > 0 ||
      (!!(charDef && charDef.multiCancelBurst) && player.boostsInPlay.length > 0);
    if (macro.cancelPlan?.cancel) {
      const cancelDir = cancelInfo.hasMove ? (macro.cancelPlan.cancelMoveDirection || 'stay') : 'stay';
      const cancelDist =
        cancelDir === 'advance'
          ? Math.max(1, postDist - cancelInfo.moveAmount)
          : cancelDir === 'retreat'
            ? Math.min(8, postDist + cancelInfo.moveAmount)
            : postDist;
      const cancelReach = liveReach(cancelDist, excluded, simBoostParam);
      const breaksExceed = !player.exceeded && exceedCost > 0 && gauge <= exceedCost;
      if (hasCancelSynergy) {
        score += cancelReach.count > 0 ? 1.0 : 0.65;
        if (cancelInfo.draws > 0) score += 0.35 * cancelInfo.draws;
        if (cancelInfo.powBonus > 0 && cancelReach.count > 0) score += 0.45 * cancelInfo.powBonus;
      } else if (cancelInfo.hasMove && cancelReach.count > curReach.count) {
        score += 0.55;
      } else if (breaksExceed) {
        score -= 0.85;
      } else if (cancelReach.count > 0) {
        score -= 0.15;
      } else {
        score -= 0.65;
      }
    }

    const keepsTurnOrStrikes = !!(
      triggersStrikeNow ||
      (boostObj && boostObj.bonusAction) ||
      macro.cancelPlan?.cancel ||
      (mayFollowupStrike && macro.payload.followUpStrike)
    );

    // Anti-stacking & out-of-range discipline for non-strike continuous boosts
    if (isContinuous && !keepsTurnOrStrikes) {
      const postReach = liveReach(postDist, excluded, simBoostParam);
      const hasPowSpdEngineInPlay = player.boostsInPlay.some(
        (be) => be && be.card && be.card.boost && (be.card.boost.spdBonusIfBonusPowAtLeast || be.card.boost.doublePositivePowBonuses),
      );
      const isComplementaryPowSpdBoost = !!(
        boostObj &&
        player.boostsInPlay.length < 2 &&
        ((boostObj.spdBonusIfBonusPowAtLeast && !player.boostsInPlay.some((be) => be.card.boost?.spdBonusIfBonusPowAtLeast)) ||
          (boostObj.doublePositivePowBonuses && !player.boostsInPlay.some((be) => be.card.boost?.doublePositivePowBonuses)) ||
          (((boostObj.statMods && boostObj.statMods.pow) || boostObj.pow || 0) > 0 && hasPowSpdEngineInPlay))
      );
      const isActiveLifeDraw = !!(
        boostObj &&
        boostObj.choice &&
        boostObj.choice.kind === 'life_for_draw' &&
        Number((macro.payload.boostChoice as Record<string, any> | undefined)?.lifeSpendForDraw) > 0
      );
      if (curReach.count === 0 && postReach.count === 0) {
        score -= (isComplementaryPowSpdBoost || isActiveLifeDraw) ? 0.25 : 1.1; // Out-of-range passive boost without movement or strike gives free tempo to opp
      }
      if (curReach.count > 0 && player.boostsInPlay.length >= 1) {
        score -= (isComplementaryPowSpdBoost || isActiveLifeDraw) ? 0.1 : 0.65; // Prefer striking with live in-range attacks over stacking duplicate passive boosts
      }
    }

    const isArmory = !!(charDef && charDef.gaugeIsBoostArmory);
    const boostCap = isArmory ? 3 : 2;
    if (
      player.boostsInPlay.length >= boostCap &&
      isContinuous &&
      !macro.cancelPlan?.cancel &&
      !(mayFollowupStrike && macro.payload.followUpStrike)
    ) {
      score -= 1.1; // Hard boost-stacking ceiling
    }
    if (macro.payload.retreatAfterBoost && charDef && charDef.mayRetreatAfterBoost && !triggersStrikeNow) {
      const postReach = liveReach(postDist, excluded, simBoostParam);
      if (postDist > oppBand.optimalMax && dist <= oppBand.optimalMax) {
        score += 0.55;
      } else if (postReach.count < curReach.count && curReach.count > 0) {
        score -= 0.6;
      }
    }
    if (macro.payload.moveAfterContinuousBoost && macro.payload.moveAfterContinuousBoost !== 'stay' && charDef && charDef.mayMove1AfterContinuousBoost && player.exceeded && isContinuous) {
      const postReach = liveReach(postDist, excluded, simBoostParam);
      score += (postReach.count - curReach.count) * 0.35;
      if (curReach.count === 0 && postReach.count > 0) score += 0.55;
    }
    if (card && card.isAstral) score += 1.8;
    if (curReach.maxPow >= opp.life && !keepsTurnOrStrikes) {
      score -= 2.2; // Strike immediately for lethal KO instead of playing non-strike boosts
    }
    if (mustStrikeToKeepExceed && !keepsTurnOrStrikes) {
      score -= 1.8;
    }
    return score;
  }

  if (t === 'move' && typeof macro.targetSpace === 'number') {
    const nextDist = Math.abs(macro.targetSpace - opp.pos);
    const nextReach = liveReach(nextDist, buildExcludedSet());
    const curCorner = player.pos === 0 || player.pos === 8 ? 1 : 0;
    const nextCorner = macro.targetSpace === 0 || macro.targetSpace === 8 ? 1 : 0;
    const prefersEdge = !!(charDef && charDef.specialsUltrasStatModsIfAtEdge);

    let score = -0.1 - macro.forceCost * 0.4;
    score += (nextReach.count - curReach.count) * 0.48 + (nextReach.initBonus - curReach.initBonus) * 0.85;
    if (curReach.count === 0 && nextReach.count > 0) {
      score += 0.95; // Urgent repositioning when currently holding 0 in-range attacks
    }
    const oppCharDefMove = (globals.CHARACTERS ? globals.CHARACTERS[opp.characterKey] : undefined) as Record<string, any> | undefined;
    const oppEdgePushMove = oppCharDefMove && typeof oppCharDefMove.edgePushLifeLoss === 'number' ? oppCharDefMove.edgePushLifeLoss : 0;
    const nextNearCorner = macro.targetSpace === 1 || macro.targetSpace === 7 ? 1 : 0;
    const curCenterDist = Math.abs(player.pos - 4);
    const nextCenterDist = Math.abs(macro.targetSpace - 4);
    if (!prefersEdge && curCorner && !nextCorner) score += oppEdgePushMove > 0 ? 0.9 * oppEdgePushMove : 1.35; // Corner escape!
    if (!prefersEdge && !curCorner && nextCorner) score -= oppEdgePushMove > 0 ? 0.9 * oppEdgePushMove : 1.1; // Avoid self-cornering
    if (oppEdgePushMove > 0 && !prefersEdge && nextNearCorner && nextCenterDist > curCenterDist) {
      score -= 0.35 * oppEdgePushMove;
    }
    if (prefersEdge && !curCorner && nextCorner) score += 1.15; // Vega edge activation!

    let pullDeltaBonus = 0;
    let closeShortfallDelta = 0;
    let discardScaleDelta = 0;
    for (let i = 0; i < player.hand.length; i++) {
      const hc = player.hand[i];
      if (!hc || getEffectiveCardGaugeCost(engine, player, hc) > gauge) continue;
      if (pullDeltaBonus === 0 && isPullScalingAdvanceAsFarCard(hc)) {
        const curPull = computeAdvanceAsFarPullDistance(player.pos, opp.pos).actualMoved;
        const nextPull = computeAdvanceAsFarPullDistance(macro.targetSpace, opp.pos).actualMoved;
        pullDeltaBonus = (nextPull - curPull) * 0.14;
        if (macro.payload.followUpStrike && nextPull >= 6) {
          pullDeltaBonus += 0.4;
        }
      }
      const flags = getPositioningTextFlags(hc);
      if (closeShortfallDelta === 0 && flags.closeShortfall > 0) {
        const curShort = dist < flags.closeShortfall ? 1 : 0;
        const nextShort = nextDist < flags.closeShortfall ? 1 : 0;
        closeShortfallDelta = (nextShort - curShort) * 0.25;
      }
      if (
        discardScaleDelta === 0 &&
        flags.discardScalePow &&
        player.discard.length >= 6 &&
        hc.range
      ) {
        const curIn = dist >= hc.range[0] && dist <= hc.range[1] ? 1 : 0;
        const nextIn = nextDist >= hc.range[0] && nextDist <= hc.range[1] ? 1 : 0;
        discardScaleDelta = (nextIn - curIn) * 0.06 * Math.min(12, player.discard.length);
      }
    }
    score += pullDeltaBonus + closeShortfallDelta + discardScaleDelta;
    const oppCloudsMove = (opp as Record<string, any>).poisonClouds as number[] | undefined;
    if (Array.isArray(oppCloudsMove) && oppCloudsMove.length > 0 && !(macro.payload.followUpStrike && nextReach.maxPow >= opp.life)) {
      const mLo = Math.min(player.pos, macro.targetSpace);
      const mHi = Math.max(player.pos, macro.targetSpace);
      for (let i = 0; i < oppCloudsMove.length; i++) {
        const sp = oppCloudsMove[i];
        if (sp === macro.targetSpace || (sp > mLo && sp < mHi)) {
          score -= (player as Record<string, any>).poisoned ? 0.85 : 1.35;
          break;
        }
      }
    }

    const curOppBoost = scoreOpponentBoostCounterplay(opp, dist, false);
    const nextOppBoost = scoreOpponentBoostCounterplay(opp, nextDist, !!macro.payload.followUpStrike);
    score += nextOppBoost - curOppBoost;

    // Initiative / threat-range discipline: avoid walking into opp optimal band and passing
    if (macro.payload.followUpStrike) {
      if (nextReach.count > 0) {
        score += 1.25 + Math.min(0.9, nextReach.count * 0.3) + (nextReach.maxPow >= opp.life ? 1.8 : 0);
      } else {
        score -= 2.0;
      }
    } else {
      const effOptimalMax = opp.chargedCard ? Math.min(4, oppBand.optimalMax + 1) : oppBand.optimalMax;
      if (nextDist <= effOptimalMax && dist > effOptimalMax) {
        score -= 1.55;
      } else if (nextDist > effOptimalMax && dist <= effOptimalMax && curReach.count === 0) {
        score += 0.75; // Safe spacing reset
      }
      if (
        nextDist === 1 &&
        dist > 1 &&
        oppCharDefMove &&
        (oppCharDefMove.extraCriticalStatsIfOpponentAtRange1 || oppCharDefMove.rangeConditionalStatBonus)
      ) {
        score -= 0.75; // Avoid walking into Range-1 brawler/Critical danger without striking
      }
      if (opp.chargedCard && nextDist >= 4 && nextDist > dist && nextReach.count > 0) {
        score += nextDist >= 5 ? 1.15 : 0.85; // Strand Balrog's locked Charged Card out of Close reach
      }
      if (mustStrikeToKeepExceed) score -= 1.8;
    }
    if (curReach.maxPow >= opp.life && !macro.payload.followUpStrike) score -= 1.8;
    return score;
  }

  if (t === 'prepare') {
    if (player.reshuffleUsed && player.deck.length <= 3) return -2.5;
    let score = 0.35 + (player.hand.length <= 3 ? 0.75 : player.hand.length >= maxHand - 1 ? -0.9 : 0.1);
    const effOptimalMax = opp.chargedCard ? Math.min(4, oppBand.optimalMax + 1) : oppBand.optimalMax;
    if (dist > effOptimalMax) score += 0.45; // Safe neutral Prepare outside threat band
    else score -= 0.45;
    if (
      dist <= effOptimalMax &&
      Array.isArray(opp.boostsInPlay) &&
      opp.boostsInPlay.some((e) => !!(e?.card?.boost as Record<string, any> | undefined)?.opponentCannotMove)
    ) {
      score -= 0.45;
    }
    // Low-hand threshold discipline (e.g., Baiken <= 3 cards): avoid drawing out of bonus band when in range
    if (
      charDef &&
      typeof charDef.lowHandThreshold === 'number' &&
      player.hand.length <= charDef.lowHandThreshold &&
      curReach.count > 0
    ) {
      score -= 0.95;
    }
    if (curReach.maxPow >= opp.life) score -= 2.2;
    if (mustStrikeToKeepExceed) score -= 1.8;
    return score;
  }

  if (t === 'changecards') {
    const cnt = macro.payload.count || 1;
    if (player.reshuffleUsed && player.deck.length <= cnt + 2) return -3.0;
    const usesGauge =
      Array.isArray(macro.payload.forceCardKeys) &&
      macro.payload.forceCardKeys.some((e: any) => typeof e === 'object' && e && e.zone === 'gauge');
    const hasCcBonus = !!(usesGauge && charDef && charDef.changeCardsForceBonus);
    let score = -0.1 - cnt * 0.25;
    if (hasCcBonus) {
      score += 1.65;
      if (charDef && typeof charDef.mayStrikeAfterChangeCards === 'function' && charDef.mayStrikeAfterChangeCards(player)) {
        score += 1.15;
      }
    }
    if (dist <= oppBand.optimalMax && !macro.payload.followUpStrike) {
      score -= 0.45;
      if (
        Array.isArray(opp.boostsInPlay) &&
        opp.boostsInPlay.some((e) => !!(e?.card?.boost as Record<string, any> | undefined)?.opponentCannotMove)
      ) {
        score -= 0.45;
      }
    }
    if (curReach.maxPow >= opp.life && !macro.payload.followUpStrike) score -= 2.2;
    if (mustStrikeToKeepExceed && !macro.payload.followUpStrike) score -= 1.8;
    return score;
  }

  if (t === 'reshuffle') {
    if (player.deck.length === 0) return 2.4;
    if (player.deck.length <= 3 && hasAstralInKit(charDef)) return 1.1; // Season 5 Astral prep
    return -1.4;
  }

  if (t === 'action') {
    const planning = charDef && charDef.action && charDef.action.planning;
    let score = 0.7 - macro.forceCost * 0.4;
    if (macro.payload.targetSpace != null && charDef && charDef.action && charDef.action.needsAdjacentSpace) {
      const ts = macro.payload.targetSpace;
      const postDist = Math.abs(ts - opp.pos);
      const excluded = buildExcludedSet();
      const postReach = liveReach(postDist, excluded);
      const crossed = (player.pos < opp.pos && ts > opp.pos) || (player.pos > opp.pos && ts < opp.pos);
      const selfCorner = ts === 0 || ts === 8;
      score += (postReach.count - curReach.count) * 0.45;
      if (curReach.count === 0 && postReach.count > 0) score += 0.95;
      if (crossed) {
        if (player.reshuffleUsed && player.deck.length <= 2) score -= 0.4;
        else score += 0.85;
      }
      if (selfCorner) score -= 0.75;
      else if (ts >= 2 && ts <= 6) score += 0.2;
      if (postDist <= oppBand.optimalMax && dist > oppBand.optimalMax && !crossed) score -= 0.65;
      if (mustStrikeToKeepExceed) score -= 1.8;
    } else if (planning) {
      const excluded = buildExcludedSet();
      if (planning.crossesUpToStrike) {
        const steps = macro.payload.steps != null ? macro.payload.steps : (dist === 1 ? 1 : 2);
        const engAny = engine as Record<string, any>;
        const endPos =
          typeof engAny.simulateAdvance === 'function'
            ? engAny.simulateAdvance(player.pos, opp.pos, steps, player).pos
            : player.pos;
        const crossed = (player.pos < opp.pos) !== (endPos < opp.pos);
        const postDist = Math.abs(endPos - opp.pos);
        const postReach = liveReach(postDist, excluded);
        if (crossed) {
          if (postReach.count === 0) {
            score -= 1.8;
          } else {
            score += 0.75 + Math.min(1.0, postReach.count * 0.35) + (curReach.count === 0 ? 0.65 : 0);
          }
        } else {
          score -= 0.75;
          if (postDist <= oppBand.optimalMax && dist > oppBand.optimalMax) score -= 1.2;
          if (curReach.count > 0) score -= 0.5;
        }
      } else if (planning.closes) {
        const oppMoveImmune = opp.boostsInPlay.some((b) => !!(b && b.card && b.card.boost && b.card.boost.movementImmune));
        const postDist = oppMoveImmune
          ? dist
          : (player.exceeded && dist === 1 && planning.closes >= 2 ? 2 : Math.max(1, dist - planning.closes));
        const postReach = liveReach(postDist, excluded);
        if (postReach.count === 0) {
          score -= 1.8; // Avoid spending Force to dive into a whiff-Strike (Baiken / I-No)
        } else {
          score += 0.55 + Math.min(1.0, postReach.count * 0.35);
          if (curReach.count === 0) score += 0.85;
          const actPow = Number(planning.exceededPowBonus || (charDef && charDef.actionStrikePowBonus) || 0);
          if (player.exceeded && actPow > 0) {
            score += 0.35 * actPow;
            if (postReach.maxPow + actPow >= opp.life) score += 1.4;
          }
        }
      } else if (planning.wantsInRange) {
        if (curReach.count === 0) {
          score = -1.6;
        } else {
          const hitDraws = player.exceeded ? Number(planning.exceededHitDraws || planning.hitDraws || 0) : Number(planning.hitDraws || 0);
          const actPow = player.exceeded ? Number(planning.exceededPowBonus || (charDef && charDef.actionStrikePowBonus) || 0) : 0;
          score = 1.25 + Math.min(1.6, curReach.count * 0.4) + (curReach.hasEx ? 0.9 : 0) + curReach.initBonus + 0.35 * hitDraws + 0.3 * actPow - macro.forceCost * 0.4;
          if (curReach.maxPow + actPow >= opp.life) score += 2.8;
        }
      } else if (planning.needsContinuousBoostInHand) {
        // Jack-O Action: simulates exact sources.find Continuous Boost + movement + Strike
        const pool = (player.exceeded ? [...player.hand, ...player.gauge] : player.hand).filter(
          (c) => c && !excluded.has(c.uid),
        );
        const chosen = pool.find((c) => c.boost && c.boost.continuous);
        if (!chosen || !chosen.boost) {
          return -3.0;
        }
        excluded.add(chosen.uid);
        const postDist = applyBoostDistDelta(dist, chosen);
        const postReach = liveReach(postDist, excluded, chosen);
        if (postReach.count > 0) {
          score += 1.2 + (player.boostsInPlay.length === 0 ? 0.55 : 0.2);
        } else {
          score -= 2.0;
        }
      } else if (planning.chargesCard) {
        if (player.chargedCard || player.hand.length === 0) {
          return -3.0;
        }
        score += 0.95 + (curReach.count === 0 ? 0.55 : 0) + (player.exceeded ? 0.35 : 0);
        if (curReach.maxPow >= opp.life) score -= 0.9;
      } else if (planning.storesFuha) {
        const fuhaCount = Array.isArray(player.fuhaCards) ? player.fuhaCards.length : 0;
        if (fuhaCount >= 3 || player.hand.length === 0) {
          return -3.0;
        }
        const hasFuhaPayoff = player.hand.some((hc) => hc && (hc as Record<string, any>).fuha);
        score += (fuhaCount === 0 ? 0.85 : fuhaCount === 1 ? 0.45 : 0.15)
          + (hasFuhaPayoff ? 0.35 : 0)
          + (curReach.count === 0 ? 0.45 : 0)
          - (player.hand.length <= 2 ? 0.75 : 0)
          - (dist <= oppBand.optimalMax && player.life <= 10 ? 0.55 : 0);
      } else if (planning.alwaysStrikes && curReach.count === 0) {
        score -= 1.5;
      }
      if (mustStrikeToKeepExceed && !planning.alwaysStrikes) score -= 1.8;
    } else if (macro.payload.targetSpace != null) {
      const ts = macro.payload.targetSpace;
      const postDist = Math.abs(ts - opp.pos);
      const excluded = buildExcludedSet();
      const postReach = liveReach(postDist, excluded);
      const crossed = (player.pos < opp.pos && ts > opp.pos) || (player.pos > opp.pos && ts < opp.pos);
      const selfCorner = ts === 0 || ts === 8;
      score += (postReach.count - curReach.count) * 0.45;
      if (curReach.count === 0 && postReach.count > 0) score += 0.95;
      if (crossed) {
        if (player.reshuffleUsed && player.deck.length <= 2) score -= 0.4;
        else score += 0.85;
      }
      if (selfCorner) score -= 0.75;
      else if (ts >= 2 && ts <= 6) score += 0.2;
      if (postDist <= oppBand.optimalMax && dist > oppBand.optimalMax && !crossed) score -= 0.65;
      if (mustStrikeToKeepExceed) score -= 1.8;
    } else if (macro.payload.direction === 'advance' || macro.payload.direction === 'retreat') {
      const nextDist = macro.payload.direction === 'advance' ? Math.max(1, dist - 1) : Math.min(8, dist + 1);
      const nextReach = liveReach(nextDist, buildExcludedSet());
      score += (nextReach.count - curReach.count) * 0.45;
      if (nextDist <= oppBand.optimalMax && dist > oppBand.optimalMax) score -= 1.1;
      if (mustStrikeToKeepExceed) score -= 1.8;
    } else if (mustStrikeToKeepExceed) {
      score -= 1.8;
    }
    return score;
  }

  return 0;
}
