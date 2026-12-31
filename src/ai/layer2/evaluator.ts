/**
 * Exceed Fighting System — Layer 2: Non-Circular Post-Strike Potential Evaluator Phi_0(s')
 *
 * Evaluates any post-Strike Engine state in < 2 microseconds with ZERO recursive
 * Strike matrix calls (ADR-0014 Trap 1 / Milestone 2 & 4 guardrail).
 *
 * Strictly zero-sum antisymmetric:
 *   evaluatePostStrikeState(engine, 'p1', nextActive) === -evaluatePostStrikeState(engine, 'p2', nextActive)
 */

import {
  type CancelBehaviorInfo,
  canCardReachAtDist,
  canCardReachAtDistWithSetOption,
  computeLiveUltraThresholdBonus,
  computePostBeforeDist,
  diminishingHandUtility,
  getBoostEffectSummary,
  getCancelBehaviorInfo,
  getExceedStaticMeta,
  scoreContinuousBoostCard,
} from '../calibration/features.ts';
import {
  POST_STRIKE_FEATURE_DIM,
  evaluateScalarHead,
  getCalibratedWeights,
  hasTrainedWeights,
} from '../calibration/index.ts';
import type {
  Layer2CardInstance,
  Layer2EngineInstance,
  Layer2EnginePlayer,
  PostStrikeEvalWeights,
} from './types.ts';

export {
  type CancelBehaviorInfo,
  canCardReachAtDist,
  canCardReachAtDistWithSetOption,
  computePostBeforeDist,
  diminishingHandUtility,
  getBoostEffectSummary,
  getCancelBehaviorInfo,
  scoreContinuousBoostCard,
};

const POST_SCRATCH = new Float64Array(POST_STRIKE_FEATURE_DIM * 2);
const SINGLE_POST_SCRATCH = new Float64Array(POST_STRIKE_FEATURE_DIM);

export const DEFAULT_POST_STRIKE_WEIGHTS: PostStrikeEvalWeights = Object.freeze({
  wHp: 1.0,
  wSurv: 4.5,
  survDelta: 4.0,
  wGauge: 0.55,
  exceedReadyBonus: 0.85,
  wPair: 0.45,
  deckDangerPerMissing: 2.5,
  wCenter: 0.6,
  wCorner: 0.9,
  wRangeFit: 0.8,
  wAdvantage: 1.4,
  wExceededState: 2.2,
  terminalBase: 10_000,
  terminalLifeSlope: 10,
});

function effectiveCardGaugeCost(
  player: Layer2EnginePlayer,
  card: Layer2CardInstance,
  charDef: Record<string, any> | undefined,
): number {
  if (!card || (card.type !== 'ultra' && !card.isFatality && card.type !== 'fatality')) return 0;
  if (charDef && typeof charDef.gaugeCostsFree === 'function' && charDef.gaugeCostsFree(player)) return 0;
  if (charDef && typeof charDef.ultraCostAdjust === 'function' && card.type === 'ultra') {
    const adj = charDef.ultraCostAdjust(player, card);
    if (adj != null) return Math.max(0, Number(adj) || 0);
  }
  return card.gaugeCost || 0;
}

export function cardIntrinsicQuality(
  card: Layer2CardInstance,
  dist: number,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  gaugeCount: number,
  charDef: Record<string, any> | undefined,
): number {
  if (!card) return 0;
  if (card.isFatality || card.type === 'fatality') {
    const thresh = card.fatalityThreshold || 8;
    const affordable = effectiveCardGaugeCost(player, card, charDef) <= gaugeCount;
    return affordable && opponent.life <= thresh ? 1.45 : 0.45;
  }
  if (card.alwaysMiss) {
    return 0.28 + (player.life <= 10 ? 0.14 : 0);
  }
  const affordable = effectiveCardGaugeCost(player, card, charDef) <= gaugeCount;
  const reaches = affordable && canCardReachAtDist(card, dist, player, opponent, charDef);
  const combat = 0.055 * (card.pow || 0) + 0.05 * (card.spd || 0) + 0.025 * (card.arm || 0);
  const reachMult = reaches ? 1.0 : affordable ? 0.42 : 0.22;
  return Math.min(1.15, Math.max(0.12, 0.14 + combat * reachMult));
}

const HAND_EVAL_SCRATCH = new Float64Array(3);

function countLivePairsAndRangeFit(
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  dist: number,
  gaugeCount: number,
  charDef: Record<string, any> | undefined,
): void {
  const hand = player.hand;
  const n = hand.length;
  if (n === 0) {
    HAND_EVAL_SCRATCH[0] = 0;
    HAND_EVAL_SCRATCH[1] = 0;
    HAND_EVAL_SCRATCH[2] = 0;
    return;
  }

  let reachable = 0;
  let validAttackCount = 0;
  let handQuality = 0;
  let livePairs = 0;

  if (n <= 30) {
    let pairedMask = 0;
    for (let i = 0; i < n; i++) {
      const c = hand[i];
      if (!c) continue;
      const isInvalid = !!(charDef && typeof charDef.invalidStrikeCard === 'function' && charDef.invalidStrikeCard(player, c));
      const affordable = !isInvalid && effectiveCardGaugeCost(player, c, charDef) <= gaugeCount;
      if (c.isFatality || c.type === 'fatality' || c.alwaysMiss) {
        handQuality += cardIntrinsicQuality(c, dist, player, opponent, gaugeCount, charDef);
        const isFat = !!(c.isFatality || c.type === 'fatality');
        const fatLive = !isFat || opponent.life <= ((c.fatalityThreshold != null ? c.fatalityThreshold : 8));
        if (affordable && !c.alwaysMiss && fatLive) {
          validAttackCount++;
          if (canCardReachAtDist(c, dist, player, opponent, charDef)) {
            reachable++;
          }
          if ((pairedMask & (1 << i)) === 0) {
            const key = c.key;
            let cnt = 1;
            for (let j = i + 1; j < n; j++) {
              const c2 = hand[j];
              if (c2 && c2.key === key && effectiveCardGaugeCost(player, c2, charDef) <= gaugeCount && !c2.alwaysMiss) {
                cnt++;
                pairedMask |= 1 << j;
              }
            }
            if (cnt >= 2) livePairs += cnt >> 1;
          }
        }
      } else {
        const combat = 0.055 * (c.pow || 0) + 0.05 * (c.spd || 0) + 0.025 * (c.arm || 0);
        if (affordable) {
          const reaches = canCardReachAtDist(c, dist, player, opponent, charDef);
          const reachMult = reaches ? 1.0 : 0.42;
          handQuality += Math.min(1.15, Math.max(0.12, 0.14 + combat * reachMult));
          validAttackCount++;
          if (reaches) reachable++;
          if ((pairedMask & (1 << i)) === 0) {
            const key = c.key;
            let cnt = 1;
            for (let j = i + 1; j < n; j++) {
              const c2 = hand[j];
              if (c2 && c2.key === key && effectiveCardGaugeCost(player, c2, charDef) <= gaugeCount && !c2.alwaysMiss) {
                cnt++;
                pairedMask |= 1 << j;
              }
            }
            if (cnt >= 2) livePairs += cnt >> 1;
          }
        } else {
          handQuality += Math.min(1.15, Math.max(0.12, 0.14 + combat * 0.22));
        }
      }
    }
  } else {
    const keyCounts = new Map<string, number>();
    for (let i = 0; i < n; i++) {
      const c = hand[i];
      if (!c) continue;
      const isInvalid = !!(charDef && typeof charDef.invalidStrikeCard === 'function' && charDef.invalidStrikeCard(player, c));
      const affordable = !isInvalid && effectiveCardGaugeCost(player, c, charDef) <= gaugeCount;
      if (c.isFatality || c.type === 'fatality' || c.alwaysMiss) {
        handQuality += cardIntrinsicQuality(c, dist, player, opponent, gaugeCount, charDef);
        const isFat = !!(c.isFatality || c.type === 'fatality');
        const fatLive = !isFat || opponent.life <= ((c.fatalityThreshold != null ? c.fatalityThreshold : 8));
        if (affordable && !c.alwaysMiss && fatLive) {
          validAttackCount++;
          keyCounts.set(c.key, (keyCounts.get(c.key) || 0) + 1);
          if (canCardReachAtDist(c, dist, player, opponent, charDef)) {
            reachable++;
          }
        }
      } else {
        const combat = 0.055 * (c.pow || 0) + 0.05 * (c.spd || 0) + 0.025 * (c.arm || 0);
        if (affordable) {
          const reaches = canCardReachAtDist(c, dist, player, opponent, charDef);
          const reachMult = reaches ? 1.0 : 0.42;
          handQuality += Math.min(1.15, Math.max(0.12, 0.14 + combat * reachMult));
          validAttackCount++;
          keyCounts.set(c.key, (keyCounts.get(c.key) || 0) + 1);
          if (reaches) reachable++;
        } else {
          handQuality += Math.min(1.15, Math.max(0.12, 0.14 + combat * 0.22));
        }
      }
    }
    for (const cnt of keyCounts.values()) {
      if (cnt >= 2) livePairs += Math.floor(cnt / 2);
    }
  }

  HAND_EVAL_SCRATCH[0] = livePairs;
  HAND_EVAL_SCRATCH[1] = validAttackCount > 0 ? reachable / validAttackCount : 0;
  HAND_EVAL_SCRATCH[2] = handQuality;
}

/**
 * Single-sided non-terminal state potential V_p(s').
 * Subtracting V_opp(s') from V_ai(s') guarantees exact zero-sum antisymmetry.
 */
export interface UnseenOpponentSummary {
  readonly expectedPerCardQuality: number;
  readonly expectedRangeFit: number;
  readonly expectedExPairs: number;
}

/**
 * Zero-allocation extraction of the 17 named Post-Strike components from the single live
 * evaluator backbone (ADR-0027). Preserves `unseenSummary` conservation and all kit/hazard terms.
 * When `out` is `null`, skips buffer writes and returns the exact prior-weighted sum directly.
 */
export function extractPostStrikeSideComponents(
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  nextActiveId: 'p1' | 'p2',
  charactersMap: Record<string, any> | undefined,
  out: Float64Array | null,
  offset = 0,
  unseenSummary?: UnseenOpponentSummary,
): number {
  const charDef = charactersMap ? charactersMap[player.characterKey] : undefined;

  // 1. Nonlinear concave survival life curve
  const life = Math.max(0, player.life);
  const logSurv = Math.log((life + DEFAULT_POST_STRIKE_WEIGHTS.survDelta) / DEFAULT_POST_STRIKE_WEIGHTS.survDelta);

  // 2. Resource equity: hand diminishing curve, card quality, unseen deck equity, Gauge, Exceed readiness, EX pairs, deck-out risk
  const maxHand = typeof engine.getMaxHandSize === 'function' ? engine.getMaxHandSize(player.characterKey) : 7;
  const gauge = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
  const exceedCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
  const dist = Math.abs(player.pos - opponent.pos);
  let livePairs: number;
  let rangeFit: number;
  let handQuality: number;
  if (unseenSummary) {
    handQuality = player.hand.length * unseenSummary.expectedPerCardQuality;
    rangeFit = unseenSummary.expectedRangeFit;
    livePairs = unseenSummary.expectedExPairs * Math.min(1, player.hand.length / 4);
  } else {
    countLivePairsAndRangeFit(player, opponent, dist, gauge, charDef);
    livePairs = HAND_EVAL_SCRATCH[0];
    rangeFit = HAND_EVAL_SCRATCH[1];
    handQuality = HAND_EVAL_SCRATCH[2];
  }

  const highHandExcess = Math.max(0, player.hand.length - 4);
  const handUtil = diminishingHandUtility(player.hand.length, maxHand) - 0.08 * highHandExcess;

  let kitAndHazards = 0;
  if (player.chargedCard) {
    kitAndHazards += player.exceeded ? 1.65 : 1.35;
  }
  if (charDef && charDef.hasFuha && Array.isArray(player.fuhaCards) && player.fuhaCards.length > 0) {
    const fc = player.fuhaCards.length;
    kitAndHazards += player.exceeded ? 0.38 * fc : (fc === 1 ? 0.72 : fc === 2 ? 1.32 : 1.80);
  }
  if (charDef && charDef.hasKunai && (player.kunai || 0) > 0) {
    kitAndHazards += (player.exceeded ? 0.52 : 0.42) * Math.min(6, player.kunai || 0);
  }
  if ((player as Record<string, any>).poisoned) {
    kitAndHazards -= opponent.exceeded ? 2.1 : 1.55;
  }
  let exceedReadiness = 0;
  if (!player.exceeded && exceedCost > 0) {
    const isLowCostMutualCrit = !!(charDef && charDef.grantsMutualCriticalPow && exceedCost <= 2);
    if (gauge >= exceedCost) {
      exceedReadiness = isLowCostMutualCrit ? 1.45 / DEFAULT_POST_STRIKE_WEIGHTS.exceedReadyBonus : 1.0;
    } else if (exceedCost === 2 && gauge === 1) {
      exceedReadiness = isLowCostMutualCrit ? 0.85 / DEFAULT_POST_STRIKE_WEIGHTS.exceedReadyBonus : 0.55;
    } else if (exceedCost > 2 && gauge >= (exceedCost >= 4 ? 2 : Math.ceil(exceedCost * 0.5))) {
      const progress = gauge / exceedCost;
      const freeGaugeMult = charDef && typeof charDef.gaugeCostsFree === 'function' ? 1.35 : 1.0;
      const baseScale = exceedCost >= 4 ? 0.72 : 0.42;
      exceedReadiness = Math.min(0.88, baseScale * progress * freeGaugeMult);
    }
  }
  const liveUltraBonus = computeLiveUltraThresholdBonus(player, charDef, gauge, 'post_strike');
  if (player.fatalityState === 'in_hand') {
    const fatCard = player.fatalityCard || player.hand.find((c) => c && (c.isFatality || c.type === 'fatality')) || null;
    const fThresh = (fatCard && fatCard.fatalityThreshold != null) ? fatCard.fatalityThreshold : 8;
    if (opponent.life <= fThresh) {
      kitAndHazards += gauge >= 2 ? 3.5 : 1.4;
    } else {
      kitAndHazards += 0.35;
    }
  } else if (charDef && charDef.isMortalKombat && player.fatalityState === 'set_aside') {
    const fThresh = (player.fatalityCard && player.fatalityCard.fatalityThreshold != null) ? player.fatalityCard.fatalityThreshold : 8;
    if (opponent.life <= fThresh + 2) {
      kitAndHazards += player.exceeded ? 0.65 : 0.25;
    }
  }
  const deckDanger = player.reshuffleUsed && player.deck.length <= 2 ? -(3 - player.deck.length) : 0;

  // 3. Positional & corner control (0..8 internal coordinates, center = 4, corners = 0 or 8)
  const oppCharDef = charactersMap ? charactersMap[opponent.characterKey] : undefined;
  const atCorner = player.pos === 0 || player.pos === 8;
  const nearCorner = player.pos === 1 || player.pos === 7;
  const prefersEdge = !!(charDef && charDef.specialsUltrasStatModsIfAtEdge);
  const center = 1 - Math.abs(player.pos - 4) / 4;
  const corner = atCorner ? (prefersEdge ? 1 : -1) : 0;
  const twoFromCorner = player.pos === 2 || player.pos === 6;
  const oppEdgePush = oppCharDef && typeof oppCharDef.edgePushLifeLoss === 'number' ? oppCharDef.edgePushLifeLoss : 0;
  const oppShortPush = (oppCharDef && typeof oppCharDef.shortPushLifeLoss === 'number' && opponent.exceeded)
    ? oppCharDef.shortPushLifeLoss
    : 0;
  const effEdgePush = Math.max(oppEdgePush, oppShortPush);
  if (effEdgePush > 0) {
    kitAndHazards += atCorner ? -0.95 * effEdgePush : nearCorner ? -0.45 * effEdgePush : twoFromCorner ? -0.15 * effEdgePush : 0;
  }
  const pClouds = (player as Record<string, any>).poisonClouds as number[] | undefined;
  if (Array.isArray(pClouds) && pClouds.length > 0) {
    for (let i = 0; i < pClouds.length; i++) {
      const sp = pClouds[i];
      const between = (player.pos < sp && sp < opponent.pos) || (opponent.pos < sp && sp < player.pos);
      kitAndHazards += 0.55 + (between ? 0.45 : Math.abs(sp - opponent.pos) === 1 ? 0.35 : 0);
    }
  }
  const pMines = (player as Record<string, any>).mines as number[] | undefined;
  if (Array.isArray(pMines) && pMines.length > 0) {
    for (let i = 0; i < pMines.length; i++) {
      const sp = pMines[i];
      const distOpp = Math.abs(sp - opponent.pos);
      const between = (player.pos < sp && sp < opponent.pos) || (opponent.pos < sp && sp < player.pos);
      kitAndHazards += 0.65 + (distOpp === 0 ? 0.55 : between ? 0.45 : distOpp === 1 ? 0.35 : 0);
    }
  }
  if (charDef && charDef.usesEddie && player.eddiePos != null) {
    const ed = Math.abs((player.eddiePos as number) - opponent.pos);
    kitAndHazards += ed >= 1 && ed <= 3 ? 0.75 : ed === 0 ? 0.6 : 0.35;
  }
  if (charDef && charDef.usesWhirlwind && (player as Record<string, any>).whirlwindPos != null) {
    const wPos = Number((player as Record<string, any>).whirlwindPos);
    if (wPos === opponent.pos) {
      kitAndHazards += 0.95;
    } else if ((player.pos < wPos && wPos < opponent.pos) || (opponent.pos < wPos && wPos < player.pos)) {
      kitAndHazards += 0.75;
    } else if (Math.abs(wPos - player.pos) <= 2 || Math.abs(wPos - opponent.pos) <= 2) {
      kitAndHazards += 0.35;
    }
  }

  // 4. Tempo, Initiative, Surviving Continuous Boosts, and Exceeded / Overdrive state
  const distPost = Math.abs(player.pos - opponent.pos);
  const advantage = nextActiveId === player.id ? 1 : 0;
  let boostSum = 0;
  for (let i = 0; i < player.boostsInPlay.length; i++) {
    boostSum += scoreContinuousBoostCard(player.boostsInPlay[i].card, distPost);
  }
  let exceededState = 0;
  if (player.exceeded) {
    const exceedBaseScale =
      exceedCost > 0 ? (1.95 + 0.58 * Math.min(6, exceedCost)) / 2.2 : 1.95 / 2.2;
    const exceedSign = charDef && charDef.exceedIsPenalty ? -1 : 1;
    let excStaticBonus = 0;
    if (exceedSign > 0 && charDef) {
      const excMeta = getExceedStaticMeta(charDef);
      excStaticBonus = (0.45 * Math.min(1.0, excMeta.defStatDelta) + (excMeta.liftsMoveCap ? 0.35 : 0)) / 2.2;
    }
    if (charDef && charDef.overdrive) {
      const odScale =
        Math.min(1.1, 0.65 + 0.35 * ((player.overdrive ? player.overdrive.length : 0) / Math.max(1, exceedCost))) *
        exceedBaseScale;
      exceededState = exceedSign * (odScale + excStaticBonus * Math.max(0.75, odScale / exceedBaseScale));
    } else {
      exceededState = exceedSign * (exceedBaseScale + excStaticBonus);
    }
  }

  if (out !== null) {
    out[offset + 0] = life;
    out[offset + 1] = logSurv;
    out[offset + 2] = handUtil;
    out[offset + 3] = handQuality;
    out[offset + 4] = player.deck.length;
    out[offset + 5] = gauge;
    out[offset + 6] = livePairs;
    out[offset + 7] = exceedReadiness;
    out[offset + 8] = liveUltraBonus;
    out[offset + 9] = deckDanger;
    out[offset + 10] = center;
    out[offset + 11] = corner;
    out[offset + 12] = rangeFit;
    out[offset + 13] = advantage;
    out[offset + 14] = boostSum;
    out[offset + 15] = exceededState;
    out[offset + 16] = kitAndHazards;
  }

  return (
    life +
    4.5 * logSurv +
    handUtil +
    0.24 * handQuality +
    0.3 * player.deck.length +
    0.55 * gauge +
    0.45 * livePairs +
    0.85 * exceedReadiness +
    liveUltraBonus +
    2.5 * deckDanger +
    0.6 * center +
    0.9 * corner +
    0.8 * rangeFit +
    1.4 * advantage +
    boostSum +
    2.2 * exceededState +
    kitAndHazards
  );
}

export function evaluateSinglePlayerPotential(
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  nextActiveId: 'p1' | 'p2',
  charactersMap?: Record<string, any>,
  weights: PostStrikeEvalWeights = DEFAULT_POST_STRIKE_WEIGHTS,
  unseenSummary?: UnseenOpponentSummary,
): number {
  if (weights === DEFAULT_POST_STRIKE_WEIGHTS) {
    return extractPostStrikeSideComponents(
      engine,
      player,
      opponent,
      nextActiveId,
      charactersMap,
      null,
      0,
      unseenSummary,
    );
  }
  const base = extractPostStrikeSideComponents(
    engine,
    player,
    opponent,
    nextActiveId,
    charactersMap,
    SINGLE_POST_SCRATCH,
    0,
    unseenSummary,
  );
  const life = SINGLE_POST_SCRATCH[0];
  const customSurv = Math.log((life + weights.survDelta) / weights.survDelta);
  return (
    base +
    (weights.wHp - DEFAULT_POST_STRIKE_WEIGHTS.wHp) * life +
    weights.wSurv * customSurv -
    DEFAULT_POST_STRIKE_WEIGHTS.wSurv * SINGLE_POST_SCRATCH[1] +
    (weights.wGauge - DEFAULT_POST_STRIKE_WEIGHTS.wGauge) * SINGLE_POST_SCRATCH[5] +
    (weights.wPair - DEFAULT_POST_STRIKE_WEIGHTS.wPair) * SINGLE_POST_SCRATCH[6] +
    (weights.exceedReadyBonus - DEFAULT_POST_STRIKE_WEIGHTS.exceedReadyBonus) * SINGLE_POST_SCRATCH[7] +
    (weights.deckDangerPerMissing - DEFAULT_POST_STRIKE_WEIGHTS.deckDangerPerMissing) * SINGLE_POST_SCRATCH[9] +
    (weights.wCenter - DEFAULT_POST_STRIKE_WEIGHTS.wCenter) * SINGLE_POST_SCRATCH[10] +
    (weights.wCorner - DEFAULT_POST_STRIKE_WEIGHTS.wCorner) * SINGLE_POST_SCRATCH[11] +
    (weights.wRangeFit - DEFAULT_POST_STRIKE_WEIGHTS.wRangeFit) * SINGLE_POST_SCRATCH[12] +
    (weights.wAdvantage - DEFAULT_POST_STRIKE_WEIGHTS.wAdvantage) * SINGLE_POST_SCRATCH[13] +
    (weights.wExceededState - DEFAULT_POST_STRIKE_WEIGHTS.wExceededState) * SINGLE_POST_SCRATCH[15]
  );
}

/**
 * Computes strictly zero-sum post-Strike potential Phi_post(s') (calibrated Residual Tiny-MLP)
 * or analytic Phi_0(s') when requested/untrained, from `perspectiveId`'s viewpoint:
 *   Phi(s', p1) === -Phi(s', p2)
 */
export type OppUnseenSummaryOrResolver =
  | UnseenOpponentSummary
  | ((opp: Layer2EnginePlayer, actor: Layer2EnginePlayer, dist: number, gauge: number) => UnseenOpponentSummary);

export function evaluatePostStrikeState(
  engine: Layer2EngineInstance,
  perspectiveId: 'p1' | 'p2',
  nextActiveId?: 'p1' | 'p2',
  charactersMap?: Record<string, any>,
  weights: PostStrikeEvalWeights = DEFAULT_POST_STRIKE_WEIGHTS,
  opts?: { readonly useAnalyticBaseline?: boolean; readonly oppUnseenSummary?: OppUnseenSummaryOrResolver },
): number {
  const me = engine.P(perspectiveId);
  const opp = engine.P(engine.other(perspectiveId));

  // Terminal check (KO or Deck-Out)
  if (engine.gameOver || engine.winner || me.life <= 0 || opp.life <= 0) {
    if (engine.winner === perspectiveId || (opp.life <= 0 && me.life > 0)) {
      return weights.terminalBase + weights.terminalLifeSlope * Math.max(0, me.life);
    }
    if (engine.winner === opp.id || (me.life <= 0 && opp.life > 0)) {
      return -(weights.terminalBase + weights.terminalLifeSlope * Math.max(0, opp.life));
    }
    // Simultaneous 0-life draw edge case
    return 0;
  }

  const effNextActive = nextActiveId || engine.active;
  const resolvedOppSummary =
    typeof opts?.oppUnseenSummary === 'function'
      ? opts.oppUnseenSummary(
          opp,
          me,
          Math.abs(opp.pos - me.pos),
          typeof engine.gaugeCount === 'function' ? engine.gaugeCount(opp) : opp.gauge.length,
        )
      : opts?.oppUnseenSummary;

  const forceAnalytic = !!(opts && opts.useAnalyticBaseline) || weights !== DEFAULT_POST_STRIKE_WEIGHTS;
  if (!forceAnalytic) {
    const phiHead = getCalibratedWeights().phiPost;
    if (hasTrainedWeights(phiHead)) {
      extractPostStrikeSideComponents(engine, me, opp, effNextActive, charactersMap, POST_SCRATCH, 0);
      extractPostStrikeSideComponents(
        engine,
        opp,
        me,
        effNextActive,
        charactersMap,
        POST_SCRATCH,
        POST_STRIKE_FEATURE_DIM,
        resolvedOppSummary,
      );
      return evaluateScalarHead(POST_SCRATCH, phiHead, false, 1.0);
    }
  }

  const vMe = evaluateSinglePlayerPotential(engine, me, opp, effNextActive, charactersMap, weights);
  const vOpp = evaluateSinglePlayerPotential(engine, opp, me, effNextActive, charactersMap, weights, resolvedOppSummary);
  return vMe - vOpp;
}

/** Smoothly squashes raw scalar utility into [-1, +1] for bounded value heads / PUCT backup. */
export function evaluateNormalizedUtility(rawUtility: number, scale = 15.0): number {
  if (!Number.isFinite(rawUtility)) return rawUtility > 0 ? 1 : -1;
  if (Math.abs(rawUtility) >= 5_000) return rawUtility > 0 ? 1 : -1;
  return Math.tanh(rawUtility / scale);
}
