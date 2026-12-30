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
  scoreContinuousBoostCard,
} from '../calibration/features.ts';
import {
  POST_STRIKE_FEATURE_DIM,
  evaluateAntisymmetricHead,
  extractPostStrikeSideFeatures,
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

export function evaluateSinglePlayerPotential(
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  nextActiveId: 'p1' | 'p2',
  charactersMap?: Record<string, any>,
  weights: PostStrikeEvalWeights = DEFAULT_POST_STRIKE_WEIGHTS,
  unseenSummary?: UnseenOpponentSummary,
): number {
  const charDef = charactersMap ? charactersMap[player.characterKey] : undefined;

  // 1. Nonlinear concave survival life curve
  const life = Math.max(0, player.life);
  const vLife =
    weights.wHp * life +
    weights.wSurv * Math.log((life + weights.survDelta) / weights.survDelta);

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
  let vRes =
    diminishingHandUtility(player.hand.length, maxHand) -
    0.08 * highHandExcess +
    0.24 * handQuality +
    0.30 * player.deck.length +
    weights.wGauge * gauge +
    weights.wPair * livePairs;

  if (player.chargedCard) {
    vRes += player.exceeded ? 1.65 : 1.35;
  }
  if (charDef && charDef.hasFuha && Array.isArray(player.fuhaCards) && player.fuhaCards.length > 0) {
    const fc = player.fuhaCards.length;
    vRes += player.exceeded ? 0.38 * fc : (fc === 1 ? 0.72 : fc === 2 ? 1.32 : 1.80);
  }
  if (charDef && charDef.hasKunai && (player.kunai || 0) > 0) {
    vRes += (player.exceeded ? 0.52 : 0.42) * Math.min(6, player.kunai || 0);
  }
  if ((player as Record<string, any>).poisoned) {
    vRes -= opponent.exceeded ? 2.1 : 1.55;
  }
  if (!player.exceeded && exceedCost > 0) {
    const isLowCostMutualCrit = !!(charDef && charDef.grantsMutualCriticalPow && exceedCost <= 2);
    if (gauge >= exceedCost) {
      vRes += isLowCostMutualCrit ? 1.45 : weights.exceedReadyBonus;
    } else if (exceedCost === 2 && gauge === 1) {
      vRes += isLowCostMutualCrit ? 0.85 : weights.exceedReadyBonus * 0.55;
    } else if (exceedCost > 2 && gauge >= Math.ceil(exceedCost * 0.5)) {
      const progress = gauge / exceedCost;
      const freeGaugeMult = charDef && typeof charDef.gaugeCostsFree === 'function' ? 1.35 : 1.0;
      vRes += weights.exceedReadyBonus * 0.42 * progress * freeGaugeMult;
    }
  }
  vRes += computeLiveUltraThresholdBonus(player, charDef, gauge, 'post_strike');
  if (player.fatalityState === 'in_hand') {
    const fatCard = player.fatalityCard || player.hand.find((c) => c && (c.isFatality || c.type === 'fatality')) || null;
    const fThresh = (fatCard && fatCard.fatalityThreshold != null) ? fatCard.fatalityThreshold : 8;
    if (opponent.life <= fThresh) {
      vRes += gauge >= 2 ? 3.5 : 1.4;
    } else {
      vRes += 0.35;
    }
  } else if (charDef && charDef.isMortalKombat && player.fatalityState === 'set_aside') {
    const fThresh = (player.fatalityCard && player.fatalityCard.fatalityThreshold != null) ? player.fatalityCard.fatalityThreshold : 8;
    if (opponent.life <= fThresh + 2) {
      vRes += player.exceeded ? 0.65 : 0.25;
    }
  }
  if (player.reshuffleUsed && player.deck.length <= 2) {
    vRes -= weights.deckDangerPerMissing * (3 - player.deck.length);
  }

  // 3. Positional & corner control (0..8 internal coordinates, center = 4, corners = 0 or 8)
  const oppCharDef = charactersMap ? charactersMap[opponent.characterKey] : undefined;
  const atCorner = player.pos === 0 || player.pos === 8;
  const nearCorner = player.pos === 1 || player.pos === 7;
  const prefersEdge = !!(charDef && charDef.specialsUltrasStatModsIfAtEdge);
  const centerTerm = weights.wCenter * (1 - Math.abs(player.pos - 4) / 4);
  const cornerTerm = atCorner ? (prefersEdge ? weights.wCorner : -weights.wCorner) : 0;
  const twoFromCorner = player.pos === 2 || player.pos === 6;
  const oppEdgePush = oppCharDef && typeof oppCharDef.edgePushLifeLoss === 'number' ? oppCharDef.edgePushLifeLoss : 0;
  const oppShortPush = (oppCharDef && typeof oppCharDef.shortPushLifeLoss === 'number' && opponent.exceeded)
    ? oppCharDef.shortPushLifeLoss
    : 0;
  const effEdgePush = Math.max(oppEdgePush, oppShortPush);
  const edgePinPenalty = effEdgePush > 0
    ? (atCorner ? -0.95 * effEdgePush : nearCorner ? -0.45 * effEdgePush : twoFromCorner ? -0.15 * effEdgePush : 0)
    : 0;
  let vPos = centerTerm + cornerTerm + edgePinPenalty + weights.wRangeFit * rangeFit;
  const pClouds = (player as Record<string, any>).poisonClouds as number[] | undefined;
  if (Array.isArray(pClouds) && pClouds.length > 0) {
    for (let i = 0; i < pClouds.length; i++) {
      const sp = pClouds[i];
      const between = (player.pos < sp && sp < opponent.pos) || (opponent.pos < sp && sp < player.pos);
      vPos += 0.55 + (between ? 0.45 : Math.abs(sp - opponent.pos) === 1 ? 0.35 : 0);
    }
  }
  const pMines = (player as Record<string, any>).mines as number[] | undefined;
  if (Array.isArray(pMines) && pMines.length > 0) {
    for (let i = 0; i < pMines.length; i++) {
      const sp = pMines[i];
      const distOpp = Math.abs(sp - opponent.pos);
      const between = (player.pos < sp && sp < opponent.pos) || (opponent.pos < sp && sp < player.pos);
      vPos += 0.65 + (distOpp === 0 ? 0.55 : between ? 0.45 : distOpp === 1 ? 0.35 : 0);
    }
  }
  if (charDef && charDef.usesEddie && player.eddiePos != null) {
    const ed = Math.abs((player.eddiePos as number) - opponent.pos);
    vPos += ed >= 1 && ed <= 3 ? 0.75 : ed === 0 ? 0.6 : 0.35;
  }
  if (charDef && charDef.usesWhirlwind && (player as Record<string, any>).whirlwindPos != null) {
    const wPos = Number((player as Record<string, any>).whirlwindPos);
    if (wPos === opponent.pos) {
      vPos += 0.95;
    } else if ((player.pos < wPos && wPos < opponent.pos) || (opponent.pos < wPos && wPos < player.pos)) {
      vPos += 0.75;
    } else if (Math.abs(wPos - player.pos) <= 2 || Math.abs(wPos - opponent.pos) <= 2) {
      vPos += 0.35;
    }
  }

  // 4. Tempo, Initiative, Surviving Continuous Boosts, and Exceeded / Overdrive state
  const distPost = Math.abs(player.pos - opponent.pos);
  let vTempo = nextActiveId === player.id ? weights.wAdvantage : 0;
  for (let i = 0; i < player.boostsInPlay.length; i++) {
    vTempo += scoreContinuousBoostCard(player.boostsInPlay[i].card, distPost);
  }
  if (player.exceeded) {
    const exceedBaseScale =
      exceedCost > 0 ? (1.65 + 0.55 * Math.min(6, exceedCost)) / 2.2 : 1.85 / 2.2;
    const exceedSign = charDef && charDef.exceedIsPenalty ? -1 : 1;
    if (charDef && charDef.overdrive) {
      const odScale =
        Math.min(1.1, 0.65 + 0.35 * ((player.overdrive ? player.overdrive.length : 0) / Math.max(1, exceedCost))) *
        exceedBaseScale;
      vTempo += exceedSign * weights.wExceededState * odScale;
    } else {
      vTempo += exceedSign * weights.wExceededState * exceedBaseScale;
    }
  }

  return vLife + vRes + vPos + vTempo;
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
  const forceAnalytic = !!(opts && opts.useAnalyticBaseline) || weights !== DEFAULT_POST_STRIKE_WEIGHTS;
  if (!forceAnalytic) {
    const phiHead = getCalibratedWeights().phiPost;
    if (hasTrainedWeights(phiHead)) {
      const baseMe = extractPostStrikeSideFeatures(engine, me, opp, effNextActive, charactersMap, POST_SCRATCH, 0);
      const baseOpp = extractPostStrikeSideFeatures(
        engine,
        opp,
        me,
        effNextActive,
        charactersMap,
        POST_SCRATCH,
        POST_STRIKE_FEATURE_DIM,
      );
      return evaluateAntisymmetricHead(POST_SCRATCH, phiHead, false, baseMe - baseOpp);
    }
  }

  const resolvedOppSummary =
    typeof opts?.oppUnseenSummary === 'function'
      ? opts.oppUnseenSummary(
          opp,
          me,
          Math.abs(opp.pos - me.pos),
          typeof engine.gaugeCount === 'function' ? engine.gaugeCount(opp) : opp.gauge.length,
        )
      : opts?.oppUnseenSummary;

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
