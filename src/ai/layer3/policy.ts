/**
 * Exceed Fighting System — Layer 3: Full Modern Planner Match Policy (Milestone 3)
 *
 * Implements the complete `Engine.runHeadlessMatch` policy interface strictly using:
 *   - `engine.getInformationSet(player.id)` (ADR-0004: zero opponent hidden hand/deck access)
 *   - Layer 1 Belief Engine (via Layer 2 & Layer 3)
 *   - Layer 2 Zero-Sum Strike Resolver (`solveStrike`) + Shared Yield Policy (`resolveStrikeYield`)
 *   - Layer 3 SO-ISMCTS Neutral Planner (`planNeutralTurn`) + `ForcePruner`
 *
 * Zero dependencies on `game/ai.js`.
 */

import {
  getEffectiveCardGaugeCost,
  isHighValueFreeContinuousBoost,
} from '../calibration/features.ts';
import {
  StrikeTranspositionCache,
  canCardReachAtDist,
  canCardReachAtDistWithSetOption,
  resolveStrikeYield,
  solveStrike,
} from '../layer2/index.ts';
import type {
  Layer2CardInstance,
  Layer2EngineInstance,
  Layer2EnginePlayer,
  StrikeAction,
  StrikeYieldRequest,
} from '../layer2/types.ts';
import type { EngineGlobals } from '../worker/protocol.ts';
import {
  buildCanonicalBoostChoice,
  computeHandCardMrv,
  estimateQuickBoostValue,
  selectBestOverdriveOption,
  selectCanonicalForce,
} from './force-pruner.ts';
import { planNeutralTurn } from './ismcts.ts';
import { getPublicThreatProfile } from './neutral-evaluator.ts';
import { type DifficultyTier, resolveTierConfig } from './types.ts';

export interface ModernPolicyOptions {
  readonly tier?: DifficultyTier;
  readonly seed?: number;
  readonly rollouts?: number;
  readonly maxDepth?: number;
  readonly strikeSampleDepth?: number;
  readonly rootStrikeSamples?: number;
  readonly rootStrikeIterations?: number;
  readonly softmaxTau?: number;
  readonly useAnalyticBaseline?: boolean;
}

/**
 * Pure deterministic opening Mulligan selector using ONLY actor's own hand and
 * opponent's public characterKey.
 */
export function chooseModernMulliganKeys(
  hand: readonly Layer2CardInstance[],
  charDef: Record<string, any> | undefined,
  oppCharDef: Record<string, any> | undefined,
): string[] {
  if (!hand || hand.length === 0) return [];
  const keyCounts = new Map<string, number>();
  for (const c of hand) {
    keyCounts.set(c.key, (keyCounts.get(c.key) || 0) + 1);
  }

  // Determine preferred opening engagement range (Turn 1 starts at Range 4)
  const oppIsZoner =
    oppCharDef &&
    Array.isArray(oppCharDef.specials) &&
    oppCharDef.specials.filter((s: any) => s && s.range && s.range[1] >= 4).length >= 3;

  const setAsideUids: string[] = [];
  for (const c of hand) {
    if (c.isAstral || c.isFatality || c.type === 'fatality') continue; // Keep Astral Heat and Fatality cards
    const copies = keyCounts.get(c.key) || 1;
    // Preserve live opening EX pairs (except unaffordable high-cost Ultras)
    if (copies >= 2 && (c.gaugeCost || 0) === 0) continue;

    let score = 0;
    const gCost = c.gaugeCost || 0;
    const freeSynergyBoost = isHighValueFreeContinuousBoost(c);
    if (gCost >= 3) score -= freeSynergyBoost ? 0.35 : 2.4; // Keep Ultras with high-impact 0-Force synergy boosts
    else if (gCost >= 2) score -= freeSynergyBoost ? 0.15 : 1.3;
    if (freeSynergyBoost) score += 0.85;

    if (c.alwaysMiss) {
      // Passive Block on Turn 1 is low utility unless its boost is strong economy
      const hasEconBoost =
        c.boost &&
        (c.boost.nowDraw || c.boost.toGaugeInstead || c.boost.bonusAction || typeof c.boost.resolve === 'function');
      score -= hasEconBoost ? 0.2 : 1.5;
    }

    if (c.range) {
      const [lo, hi] = c.range;
      // Turn-1 Range 4 / Range 3 reachability or strong Range 2 mobility
      if (lo <= 4 && hi >= 4) score += 1.4;
      else if (lo <= 3 && hi >= 3) score += 0.9;
      else if (lo <= 2 && hi >= 2) score += 0.65;
      else if (lo === 1 && hi === 1) score += oppIsZoner ? -0.4 : 0.25;
    }

    if (c.boost) {
      if (
        c.boost.continuous ||
        c.boost.nowDraw ||
        c.boost.toGaugeInstead ||
        c.boost.bonusAction ||
        c.boost.nowClose ||
        c.boost.nowAdvance ||
        c.boost.moveSpec ||
        typeof c.boost.resolve === 'function'
      ) {
        score += 0.7;
      }
      if ((c.boost.force ?? 0) === 0) score += 0.35;
    }

    if (score < 0.15) {
      setAsideUids.push(c.uid);
    }
  }

  // Never mulligan away a solid full hand of 4+ cards without keeping at least 1 card
  if (setAsideUids.length >= hand.length && hand.length > 0) {
    setAsideUids.pop();
  }
  return setAsideUids;
}

/**
 * Creates a full Modern Planner policy compatible with `Engine.runHeadlessMatch`.
 */
export function createModernAiPolicy(
  tier: DifficultyTier,
  globals: EngineGlobals,
  opts: ModernPolicyOptions = {},
) {
  const cfg = resolveTierConfig(tier);
  const seedBase = (opts.seed != null ? opts.seed : 1337) >>> 0;
  const rng = globals.Engine.createRng(seedBase);
  const strikeCache = new StrikeTranspositionCache();
  let lastTurnCached = -1;
  let stepCounter = 0;

  // One-shot pre-reveal Strike commitments chosen by Layer 2 equilibrium solver
  let pendingStrikeCommit: {
    playerId: 'p1' | 'p2';
    action: StrikeAction;
  } | null = null;

  // One-shot cancel decision chosen by Layer 3 IS-MCTS
  let pendingCancelDecision: {
    cardKey: string;
    cancel: boolean;
    cancelMoveDirection?: 'advance' | 'retreat' | 'stay';
  } | null = null;
  let pendingCancelMoveDirection: 'advance' | 'retreat' | 'stay' | null = null;

  // One-shot follow-up Strike decision after Continuous Boost (e.g., C. Viper) chosen by Layer 3 IS-MCTS
  let pendingFollowupStrikeDecision: {
    playerId: 'p1' | 'p2';
    wantsStrike: boolean;
  } | null = null;

  // One-shot pass-through Strike decision after Move (e.g., Exceeded Blanka) chosen by Layer 3 IS-MCTS
  let pendingMovePassThroughStrike: {
    playerId: 'p1' | 'p2';
    wantsStrike: boolean;
  } | null = null;

  // One-shot modal Boost choice (e.g., Dhalsim Yoga Float direction, push/pull, etc.) chosen by Layer 3 IS-MCTS
  let pendingBoostChoice: {
    playerId: 'p1' | 'p2';
    cardKey: string;
    choice: Record<string, unknown>;
  } | null = null;

  const nextSeed = (): number => {
    stepCounter++;
    return ((seedBase ^ (stepCounter * 2654435761) ^ Math.floor(rng() * 0x7fffffff)) >>> 0) || 1;
  };

  const syncTurnCache = (engine: Layer2EngineInstance) => {
    const turn = (engine as Record<string, any>).turn ?? -1;
    if (turn !== lastTurnCached) {
      strikeCache.clear();
      lastTurnCached = turn;
    }
  };

  const quickStrikeCheck = (
    engine: Layer2EngineInstance,
    player: Layer2EnginePlayer,
    opp: Layer2EnginePlayer,
    isInitiator: boolean,
  ): number => {
    syncTurnCache(engine);
    const infoSet = engine.getInformationSet(player.id);
    const eq = solveStrike(infoSet, globals, {
      mode: 'waterfill',
      beliefMode: cfg.beliefMode,
      actorInitiates: isInitiator,
      maxIterations: cfg.rolloutStrikeIterations,
      exploitLambda: cfg.rnrLambda,
      useAnalyticBaseline: !!opts.useAnalyticBaseline,
      seed: nextSeed(),
      cache: strikeCache,
    });
    return eq.gameValue;
  };

  const quickStrikeDelta = (
    engine: Layer2EngineInstance,
    player: Layer2EnginePlayer,
    opp: Layer2EnginePlayer,
    isInitiator: boolean,
  ): number => {
    const strikeV = quickStrikeCheck(engine, player, opp, isInitiator);
    const oppInitV = quickStrikeCheck(engine, player, opp, false);
    return strikeV - oppInitV;
  };

  const hasInRangeFollowup = (
    engine: Layer2EngineInstance,
    player: Layer2EnginePlayer,
    opp: Layer2EnginePlayer,
  ): boolean => {
    if (player.chargedCard || player.hand.length === 0) return true;
    const dist = Math.abs(player.pos - opp.pos);
    const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
    const gaugeCount = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
    let totalForce = 0;
    for (const hc of player.hand) totalForce += engine.forceValueOfCard(hc);
    for (const gc of player.gauge) totalForce += engine.forceValueOfCard(gc);
    return player.hand.some((c) => {
      if (getEffectiveCardGaugeCost(engine, player, c) > gaugeCount) return false;
      const remForce = Math.max(0, totalForce - engine.forceValueOfCard(c));
      return canCardReachAtDistWithSetOption(c, dist, player, opp, charDef, remForce, gaugeCount, true);
    });
  };

  const normalizeExclude = (excludeUids: unknown): string[] => {
    if (!excludeUids) return [];
    if (Array.isArray(excludeUids)) return excludeUids.filter((u): u is string => typeof u === 'string');
    if (typeof excludeUids === 'string') return [excludeUids];
    return [];
  };

  return {
    tier,

    chooseMulligan(_engine: Layer2EngineInstance, player: Layer2EnginePlayer, opp: Layer2EnginePlayer): string[] {
      const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
      const oppCharDef = globals.CHARACTERS[opp.characterKey] as Record<string, any> | undefined;
      return chooseModernMulliganKeys(player.hand, charDef, oppCharDef);
    },

    chooseOverdrive(
      engine: Layer2EngineInstance,
      player: Layer2EnginePlayer,
      opp: Layer2EnginePlayer,
      options: readonly { key: string; label?: string }[],
    ): string | null {
      return selectBestOverdriveOption(engine, player, opp, options, globals.CHARACTERS);
    },

    chooseAction(engine: Layer2EngineInstance, player: Layer2EnginePlayer, _opp: Layer2EnginePlayer) {
      syncTurnCache(engine);
      pendingCancelDecision = null;
      pendingCancelMoveDirection = null;
      pendingFollowupStrikeDecision = null;
      pendingMovePassThroughStrike = null;
      pendingBoostChoice = null;
      const infoSet = engine.getInformationSet(player.id);
      const plan = planNeutralTurn(infoSet, globals, {
        tier,
        rollouts: opts.rollouts ?? cfg.rollouts,
        maxDepth: opts.maxDepth ?? cfg.maxDepth,
        strikeSampleDepth: opts.strikeSampleDepth ?? cfg.strikeSampleDepth,
        softmaxTau: opts.softmaxTau ?? cfg.softmaxTau,
        useAnalyticBaseline: !!opts.useAnalyticBaseline,
        seed: nextSeed(),
        cache: strikeCache,
      });

      const act = plan.chosenAction;

      if (act.type === 'boost') {
        const card =
          (act.uid && player.hand.find((c) => c.uid === act.uid)) ||
          (act.cardKey && player.hand.find((c) => c.key === act.cardKey && c.boost)) ||
          null;
        if (!card) return { type: 'prepare' };
        if (typeof act.followUpStrike === 'boolean') {
          pendingFollowupStrikeDecision = {
            playerId: player.id,
            wantsStrike: act.followUpStrike,
          };
        }
        if (typeof act.cancel === 'boolean') {
          pendingCancelDecision = {
            cardKey: card.key,
            cancel: act.cancel,
            cancelMoveDirection: act.cancelMoveDirection || 'stay',
          };
        }
        const actAny = act as Record<string, any>;
        if (actAny.boostChoice && typeof actAny.boostChoice === 'object') {
          pendingBoostChoice = {
            playerId: player.id,
            cardKey: card.key,
            choice: { ...actAny.boostChoice },
          };
        }
        return {
          type: 'boost',
          uid: card.uid,
          cardKey: card.key,
          ...(Array.isArray(act.forceUids) ? { forceUids: [...act.forceUids] } : {}),
          ...(Array.isArray(act.forceCardKeys) ? { forceCardKeys: [...act.forceCardKeys] } : {}),
          ...(actAny.boostChoice && typeof actAny.boostChoice === 'object' ? { boostChoice: { ...actAny.boostChoice } } : {}),
          ...(typeof act.followUpStrike === 'boolean' ? { followUpStrike: act.followUpStrike } : {}),
          ...(typeof act.retreatAfterBoost === 'boolean' ? { retreatAfterBoost: act.retreatAfterBoost } : {}),
          ...(actAny.moveAfterContinuousBoost ? { moveAfterContinuousBoost: actAny.moveAfterContinuousBoost } : {}),
          ...(typeof act.cancel === 'boolean' ? { cancel: act.cancel } : {}),
          ...(act.cancel && act.cancelMoveDirection ? { cancelMoveDirection: act.cancelMoveDirection } : {}),
          cancelPlan: act.cancel ? { followUp: null } : null,
        };
      }

      if (act.type === 'move') {
        const actAny = act as Record<string, any>;
        if (typeof actAny.followUpStrike === 'boolean') {
          pendingMovePassThroughStrike = {
            playerId: player.id,
            wantsStrike: actAny.followUpStrike,
          };
        }
        return {
          type: 'move',
          targetSpace: act.targetSpace,
          direction: act.direction,
          steps: act.steps,
          ...(Array.isArray(act.forceUids) ? { forceUids: [...act.forceUids] } : {}),
          ...(Array.isArray(act.forceCardKeys) ? { forceCardKeys: [...act.forceCardKeys] } : {}),
          followUpStrike: actAny.followUpStrike,
        };
      }

      if (act.type === 'changecards') {
        if (typeof act.followUpStrike === 'boolean') {
          pendingFollowupStrikeDecision = {
            playerId: player.id,
            wantsStrike: act.followUpStrike,
          };
        }
        const uids: string[] = [];
        if (Array.isArray(act.forceCardKeys)) {
          const used = new Set<string>();
          for (const e of act.forceCardKeys) {
            const key = typeof e === 'string' ? e : e.key;
            const zone = typeof e === 'string' ? 'hand' : (e.zone || 'hand');
            const arr = zone === 'gauge' ? player.gauge : player.hand;
            const m = arr.find((c) => c.key === key && !used.has(c.uid));
            if (m) {
              used.add(m.uid);
              uids.push(m.uid);
            }
          }
        }
        return {
          type: 'changecards',
          n: act.count || uids.length || 1,
          uids,
          ...(typeof act.followUpStrike === 'boolean' ? { followUpStrike: act.followUpStrike } : {}),
        };
      }

      if (act.type === 'burst') {
        const found = player.boostsInPlay.find(
          (b) => b.card && (b.card.uid === act.boostUid || b.card.key === act.cardKey),
        );
        return {
          type: 'burst',
          cardKey: act.cardKey,
          boostUid: found ? found.card.uid : act.boostUid,
        };
      }

      if (act.type === 'action') {
        if (typeof act.followUpStrike === 'boolean') {
          pendingFollowupStrikeDecision = {
            playerId: player.id,
            wantsStrike: act.followUpStrike,
          };
        }
        return {
          type: 'action',
          ...(act.direction ? { direction: act.direction } : {}),
          ...(act.steps != null ? { steps: act.steps } : {}),
          ...(act.targetSpace != null ? { targetSpace: act.targetSpace } : {}),
          ...(Array.isArray(act.forceUids) ? { forceUids: [...act.forceUids] } : {}),
          ...(Array.isArray(act.forceCardKeys) ? { forceCardKeys: [...act.forceCardKeys] } : {}),
          ...(act.handToGaugeKeys ? { handToGaugeKeys: act.handToGaugeKeys } : {}),
          ...(act.chargeCardKey ? { chargeCardKey: act.chargeCardKey } : {}),
          ...(act.fuhaCardKey ? { fuhaCardKey: act.fuhaCardKey } : {}),
          ...(typeof act.followUpStrike === 'boolean' ? { followUpStrike: act.followUpStrike } : {}),
        };
      }

      if (act.type === 'exceed') {
        if (typeof act.followUpStrike === 'boolean') {
          pendingFollowupStrikeDecision = {
            playerId: player.id,
            wantsStrike: act.followUpStrike,
          };
        }
        return {
          type: 'exceed',
          ...(typeof act.followUpStrike === 'boolean' ? { followUpStrike: act.followUpStrike } : {}),
          ...(typeof act.followUpAction === 'boolean' ? { followUpAction: act.followUpAction } : {}),
          ...(act.handToGaugeUid !== undefined ? { handToGaugeUid: act.handToGaugeUid } : {}),
          ...(act.handToGaugeKey !== undefined ? { handToGaugeKey: act.handToGaugeKey } : {}),
          ...(Array.isArray(act.handToGaugeKeys) ? { handToGaugeKeys: [...act.handToGaugeKeys] } : {}),
          ...(act.chargeCardKey !== undefined ? { chargeCardKey: act.chargeCardKey } : {}),
        };
      }

      return { type: act.type };
    },

    chooseHandToGaugeCount(_engine: Layer2EngineInstance, player: Layer2EnginePlayer, _opp: Layer2EnginePlayer, max: number): number {
      return Math.min(max, Math.max(1, player.hand.length - 2));
    },

    chooseHandToGaugeUids(engine: Layer2EngineInstance, player: Layer2EnginePlayer, opp: Layer2EnginePlayer, count: number): string[] {
      const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
      const plan = selectCanonicalForce(engine, player, opp, count, {
        targetDist: Math.abs(player.pos - opp.pos),
        allowGauge: false,
        charDef,
      });
      if (plan && plan.forceUids.length > 0) return [...plan.forceUids].slice(0, count);
      return player.hand.slice(0, count).map((c) => c.uid);
    },

    chooseExceedHandToGaugeUid(engine: Layer2EngineInstance, player: Layer2EnginePlayer, opp: Layer2EnginePlayer): string | null {
      if (player.hand.length < 3) return null;
      const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
      const plan = selectCanonicalForce(engine, player, opp, 1, {
        targetDist: Math.abs(player.pos - opp.pos),
        allowGauge: false,
        charDef,
      });
      return plan && plan.forceUids[0] ? plan.forceUids[0] : null;
    },

    wantsExceedFollowupStrike(engine: Layer2EngineInstance, player: Layer2EnginePlayer, opp: Layer2EnginePlayer): boolean {
      if (pendingFollowupStrikeDecision && pendingFollowupStrikeDecision.playerId === player.id) {
        const wants = pendingFollowupStrikeDecision.wantsStrike;
        pendingFollowupStrikeDecision = null;
        return wants;
      }
      if (!hasInRangeFollowup(engine, player, opp)) return false;
      return quickStrikeDelta(engine, player, opp, true) > -2.5;
    },

    wantsChangeCardsFollowupStrike(engine: Layer2EngineInstance, player: Layer2EnginePlayer, opp: Layer2EnginePlayer): boolean {
      if (pendingFollowupStrikeDecision && pendingFollowupStrikeDecision.playerId === player.id) {
        const wants = pendingFollowupStrikeDecision.wantsStrike;
        pendingFollowupStrikeDecision = null;
        return wants;
      }
      if (!hasInRangeFollowup(engine, player, opp)) return false;
      return quickStrikeDelta(engine, player, opp, true) > -2.5;
    },

    wantsBoostFollowupStrike(engine: Layer2EngineInstance, player: Layer2EnginePlayer, opp: Layer2EnginePlayer): boolean {
      if (pendingFollowupStrikeDecision && pendingFollowupStrikeDecision.playerId === player.id) {
        const wants = pendingFollowupStrikeDecision.wantsStrike;
        pendingFollowupStrikeDecision = null;
        return wants;
      }
      if (!hasInRangeFollowup(engine, player, opp)) return false;
      const delta = quickStrikeDelta(engine, player, opp, true);
      return delta > (player.exceeded ? -2.75 : -2.25);
    },

    wantsMovePassThroughStrike(engine: Layer2EngineInstance, player: Layer2EnginePlayer, opp: Layer2EnginePlayer): boolean {
      if (pendingMovePassThroughStrike && pendingMovePassThroughStrike.playerId === player.id) {
        const wants = pendingMovePassThroughStrike.wantsStrike;
        pendingMovePassThroughStrike = null;
        return wants;
      }
      if (!hasInRangeFollowup(engine, player, opp)) return false;
      const delta = quickStrikeDelta(engine, player, opp, true);
      return delta > (player.exceeded ? -2.75 : -2.25);
    },

    chooseDeckLookDraw(
      engine: Layer2EngineInstance,
      player: Layer2EnginePlayer,
      opp: Layer2EnginePlayer,
      peeked: readonly Layer2CardInstance[],
    ): Layer2CardInstance | null {
      if (!peeked || peeked.length === 0) return null;
      const dist = Math.abs(player.pos - opp.pos);
      const handCounts = new Map<string, number>();
      for (const c of player.hand) handCounts.set(c.key, (handCounts.get(c.key) || 0) + 1);
      const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
      const ctx = {
        engine,
        player,
        opp,
        targetDist: dist,
        handCounts,
        gaugeCount: engine.gaugeCount(player),
        exceedCost: engine.exceedCostFor(player),
        maxHandSize: engine.getMaxHandSize(player.characterKey),
        afterEndTurnDraw: true,
        lethalDanger: player.life <= 8,
        charDef,
      };
      let best = peeked[0];
      let bestVal = -Infinity;
      for (const c of peeked) {
        const val = computeHandCardMrv(c, ctx) + (handCounts.has(c.key) ? 1.2 : 0);
        if (val > bestVal) {
          bestVal = val;
          best = c;
        }
      }
      return best;
    },

    chooseDeckLookAction(
      engine: Layer2EngineInstance,
      player: Layer2EnginePlayer,
      opp: Layer2EnginePlayer,
      peeked: readonly Layer2CardInstance[],
    ): { chosenUid: string | null; mode: 'strike' | 'boost' | 'draw' | null } {
      if (!peeked || peeked.length === 0) return { chosenUid: null, mode: null };
      const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
      const dist = Math.abs(player.pos - opp.pos);
      const gauge = engine.gaugeCount(player);
      // Prefer in-range high-POW strike if strong, else best boost, else legally discard all (never 'draw' for Sickle Storm).
      let bestStrike: Layer2CardInstance | null = null;
      let bestStrikeScore = -1e9;
      let bestBoost: Layer2CardInstance | null = null;
      let bestBoostScore = -1e9;
      for (const c of peeked) {
        const canStrike =
          !c.alwaysMiss &&
          c.range &&
          (typeof (engine as Record<string, any>).canPayStrikeCard === 'function'
            ? (engine as Record<string, any>).canPayStrikeCard(player, c, { isInitiator: true })
            : getEffectiveCardGaugeCost(engine, player, c) <= gauge) &&
          canCardReachAtDist(c, dist, player, opp, charDef, undefined, true);
        if (canStrike) {
          const s = (c.pow || 0) + (c.spd || 0) * 0.5;
          if (s > bestStrikeScore) {
            bestStrikeScore = s;
            bestStrike = c;
          }
        }
        if (c.boost && (c.boost.force || 0) === 0) {
          const b = estimateQuickBoostValue(c, player, opp, dist, engine, charDef);
          if (b > bestBoostScore) {
            bestBoostScore = b;
            bestBoost = c;
          }
        }
      }
      if (bestStrike && bestStrikeScore >= 5.0) {
        return { chosenUid: bestStrike.uid, mode: 'strike' };
      }
      if (bestBoost && bestBoostScore >= 0.4) {
        return { chosenUid: bestBoost.uid, mode: 'boost' };
      }
      if (bestStrike) {
        return { chosenUid: bestStrike.uid, mode: 'strike' };
      }
      return { chosenUid: null, mode: null };
    },

    chooseForcePayment(
      engine: Layer2EngineInstance,
      player: Layer2EnginePlayer,
      opp: Layer2EnginePlayer,
      need: number,
      excludeUids: unknown,
      payOpts: Record<string, any> = {},
    ): string[] | null {
      const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
      const plan = selectCanonicalForce(engine, player, opp, need, {
        targetDist: Math.abs(player.pos - opp.pos),
        excludeUids: normalizeExclude(excludeUids),
        allowGauge: payOpts.allowGauge !== false,
        afterEndTurnDraw: !!payOpts.afterEndTurnDraw,
        charDef,
      });
      return plan ? [...plan.forceUids] : null;
    },

    chooseChangeCardsUids(
      engine: Layer2EngineInstance,
      player: Layer2EnginePlayer,
      opp: Layer2EnginePlayer,
      targetN: number,
    ): string[] {
      const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
      const plan = selectCanonicalForce(engine, player, opp, targetN, {
        targetDist: Math.abs(player.pos - opp.pos),
        allowGauge: !!(charDef && charDef.changeCardsForceBonus) || player.hand.length <= 2,
        afterEndTurnDraw: true,
        charDef,
        isChangeCards: true,
      });
      if (plan && plan.forceUids.length > 0) return [...plan.forceUids];
      return player.hand.slice(0, Math.min(targetN, player.hand.length)).map((c) => c.uid);
    },

    chooseBoostExtra(
      engine: Layer2EngineInstance,
      player: Layer2EnginePlayer,
      opp: Layer2EnginePlayer,
      card: Layer2CardInstance,
      baseForceUids: readonly string[],
    ): Record<string, unknown> {
      const canonical = buildCanonicalBoostChoice(engine, player, opp, card, baseForceUids || [], globals);
      if (pendingBoostChoice && pendingBoostChoice.playerId === player.id && pendingBoostChoice.cardKey === card.key) {
        const chosen = pendingBoostChoice.choice;
        pendingBoostChoice = null;
        return { ...canonical, ...chosen };
      }
      return canonical;
    },

    choosePendingRangeDiscard(
      engine: Layer2EngineInstance,
      player: Layer2EnginePlayer,
      matchingCards: readonly Layer2CardInstance[],
    ): string | null {
      if (!matchingCards || matchingCards.length === 0) return null;
      const opp = engine.P(engine.other(player.id));
      const dist = Math.abs(player.pos - opp.pos);
      const handCounts = new Map<string, number>();
      for (const c of player.hand) handCounts.set(c.key, (handCounts.get(c.key) || 0) + 1);
      const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
      const ctx = {
        engine,
        player,
        opp,
        targetDist: dist,
        handCounts,
        gaugeCount: engine.gaugeCount(player),
        exceedCost: engine.exceedCostFor(player),
        maxHandSize: engine.getMaxHandSize(player.characterKey),
        afterEndTurnDraw: false,
        lethalDanger: player.life <= 8,
        charDef,
      };
      let cheapest = matchingCards[0];
      let cheapestCost = Infinity;
      for (const c of matchingCards) {
        const mrv = computeHandCardMrv(c, ctx);
        if (mrv < cheapestCost) {
          cheapestCost = mrv;
          cheapest = c;
        }
      }
      return cheapest.uid;
    },

    shouldRetreatAfterBoost(
      _engine: Layer2EngineInstance,
      player: Layer2EnginePlayer,
      opp: Layer2EnginePlayer,
      willStrike: boolean,
    ): boolean {
      if (willStrike) return false;
      const dist = Math.abs(player.pos - opp.pos);
      const oppProfile = getPublicThreatProfile(opp, globals.CHARACTERS, _engine, player);
      return !oppProfile.deadzoneByRange[dist] && (dist <= oppProfile.optimalMax || oppProfile.affordableUltraByRange[dist]);
    },

    shouldCancel(
      engine: Layer2EngineInstance,
      player: Layer2EnginePlayer,
      opp: Layer2EnginePlayer,
      boostCard: Layer2CardInstance,
    ): boolean {
      if (pendingCancelDecision && boostCard && pendingCancelDecision.cardKey === boostCard.key) {
        const dec = pendingCancelDecision.cancel;
        pendingCancelMoveDirection = dec ? (pendingCancelDecision.cancelMoveDirection || 'stay') : null;
        pendingCancelDecision = null;
        return dec;
      }
      const gauge = engine.gaugeCount(player);
      const exceedCost = engine.exceedCostFor(player);
      // Guard Exceed Gauge floor unless immediate high-EV strike is ready
      if (!player.exceeded && exceedCost > 0 && gauge <= exceedCost && opp.life > 6) {
        return false;
      }
      if (!hasInRangeFollowup(engine, player, opp)) return false;
      return quickStrikeDelta(engine, player, opp, true) > -1.0;
    },

    chooseCancelMoveDirection(
      engine: Layer2EngineInstance,
      player: Layer2EnginePlayer,
      opp: Layer2EnginePlayer,
      moveAmount: number,
    ): 'advance' | 'retreat' | 'stay' {
      if (pendingCancelMoveDirection) {
        const dir = pendingCancelMoveDirection;
        pendingCancelMoveDirection = null;
        return dir;
      }
      if (pendingCancelDecision && pendingCancelDecision.cancelMoveDirection) {
        return pendingCancelDecision.cancelMoveDirection;
      }
      const dist = Math.abs(player.pos - opp.pos);
      const amt = moveAmount || 1;
      const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
      const fit = (d: number) =>
        player.hand.filter((c) => getEffectiveCardGaugeCost(engine, player, c) <= player.gauge.length && canCardReachAtDist(c, d, player, opp, charDef)).length;
      const stayFit = fit(dist);
      const advFit = fit(Math.max(1, dist - amt));
      const retFit = fit(Math.min(8, dist + amt));
      if (advFit > stayFit && advFit >= retFit) return 'advance';
      if (retFit > stayFit) return 'retreat';
      return 'stay';
    },

    chooseStrike(
      engine: Layer2EngineInstance,
      player: Layer2EnginePlayer,
      _opp: Layer2EnginePlayer,
      ctx: {
        iAmInitiator: boolean;
        handOverride?: readonly Layer2CardInstance[] | null;
        oppKnownStrike?: { card: Layer2CardInstance; isEx?: boolean } | null;
        activeReadingKey?: string | null;
        oppSetHint?: { fromWildSwing: boolean; isEX: boolean; cardsCommitted: 0 | 1 | 2; faceUpCardKey?: string | null } | null;
      },
    ) {
      syncTurnCache(engine);
      const hand = ctx.handOverride || player.hand;
      if (!player.chargedCard && (!hand || hand.length === 0)) {
        pendingStrikeCommit = null;
        return { type: 'wildswing' };
      }

      const infoSet = engine.getInformationSet(player.id);
      const eq = solveStrike(infoSet, globals, {
        mode: 'harsanyi',
        beliefMode: cfg.beliefMode,
        personaWeight: cfg.personaWeight,
        strikeSharpening: cfg.strikeSharpening,
        actorInitiates: ctx.iAmInitiator,
        sampleCount: opts.rootStrikeSamples ?? cfg.rootStrikeSamples,
        maxIterations: opts.rootStrikeIterations ?? cfg.rootStrikeIterations,
        exploitLambda: cfg.rnrLambda,
        activeReadingKey: ctx.activeReadingKey || null,
        oppKnownFaceUpKey: ctx.oppKnownStrike && ctx.oppKnownStrike.card ? ctx.oppKnownStrike.card.key : null,
        oppKnownFaceUpEx: !!(ctx.oppKnownStrike && ctx.oppKnownStrike.isEx),
        oppSetHint: ctx.oppSetHint || null,
        useAnalyticBaseline: !!opts.useAnalyticBaseline,
        seed: nextSeed(),
        cache: strikeCache,
      });

      const chosen = eq.chosenAction;
      pendingStrikeCommit = { playerId: player.id, action: chosen };
      const fuhaField = chosen && chosen.fuhaSpent != null ? { fuhaSpent: chosen.fuhaSpent } : {};
      const kunaiField = chosen && chosen.kunaiMode ? { kunaiMode: chosen.kunaiMode } : {};

      if (player.chargedCard) {
        if (chosen && chosen.kind === 'ex') {
          const partner = (player.hand || []).find((c) => c.key === player.chargedCard!.key);
          if (partner && (typeof engine.canPayStrikeCard !== 'function' || engine.canPayStrikeCard(player, player.chargedCard, { isEX: true, secondCard: partner }))) {
            return {
              type: 'ex_charged',
              uid2: partner.uid,
              faceUp: chosen.faceUp,
              ...fuhaField,
              ...kunaiField,
            };
          }
        }
        return {
          type: 'charged',
          faceUp: chosen ? chosen.faceUp : false,
          ...fuhaField,
          ...kunaiField,
        };
      }

      if (!chosen || chosen.kind === 'wild_swing' || !chosen.cardKey) {
        return { type: 'wildswing' };
      }

      const copies = hand.filter((c) => c.key === chosen.cardKey);
      if (chosen.kind === 'ex' && copies.length >= 2) {
        return {
          type: 'ex',
          uid1: copies[0].uid,
          uid2: copies[1].uid,
          faceUp: chosen.faceUp,
          ...fuhaField,
          ...kunaiField,
        };
      }
      if (copies.length >= 1) {
        return {
          type: 'hand',
          uid: copies[0].uid,
          faceUp: chosen.faceUp,
          ...fuhaField,
          ...kunaiField,
        };
      }
      return { type: 'wildswing' };
    },

    shouldPaySetTimeOption(
      engine: Layer2EngineInstance,
      player: Layer2EnginePlayer,
      opp: Layer2EnginePlayer,
      card: Layer2CardInstance,
      isInitiator: boolean,
    ): { pay: boolean; forceUids?: string[] } | null {
      const offer = engine.setTimeOptionFor(player, card, isInitiator);
      if (!offer) return null;
      const commit = pendingStrikeCommit && pendingStrikeCommit.playerId === player.id ? pendingStrikeCommit.action : null;
      const wantsPay = commit ? !!commit.spendSetTimeOption : false;
      if (!wantsPay) return { pay: false };
      const forceCost = (offer.cost && offer.cost.force) || 0;
      if (forceCost > 0) {
        const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
        const plan = selectCanonicalForce(engine, player, opp, forceCost, {
          targetDist: Math.abs(player.pos - opp.pos),
          excludeUids: [card.uid],
          charDef,
        });
        if (!plan) return { pay: false };
        return { pay: true, forceUids: [...plan.forceUids] };
      }
      return { pay: true };
    },

    chooseFaceUp(
      _engine: Layer2EngineInstance,
      player: Layer2EnginePlayer,
      _opp: Layer2EnginePlayer,
      _card: Layer2CardInstance,
      _isInitiator: boolean,
      preselectedFaceUp?: boolean,
    ): boolean {
      if (typeof preselectedFaceUp === 'boolean') return preselectedFaceUp;
      const commit = pendingStrikeCommit && pendingStrikeCommit.playerId === player.id ? pendingStrikeCommit.action : null;
      return commit ? !!commit.faceUp : false;
    },

    chooseCritical(
      engine: Layer2EngineInstance,
      player: Layer2EnginePlayer,
      _opp: Layer2EnginePlayer,
      card: Layer2CardInstance,
      _fromWildSwing: boolean,
      _isInitiator: boolean,
      pendingFreeCritical: boolean,
    ): { pay: boolean; free: boolean } {
      if (pendingFreeCritical || engine.hasFreeCriticalBoost(player, card)) {
        return { pay: true, free: true };
      }
      const commit = pendingStrikeCommit && pendingStrikeCommit.playerId === player.id ? pendingStrikeCommit.action : null;
      if (commit && commit.spendCrit && engine.canPayCritical(player)) {
        return { pay: true, free: false };
      }
      return { pay: false, free: false };
    },

    chooseFuhaSpend(
      _engine: Layer2EngineInstance,
      player: Layer2EnginePlayer,
      _opp: Layer2EnginePlayer,
      card: Layer2CardInstance,
    ): number {
      const commit = pendingStrikeCommit && pendingStrikeCommit.playerId === player.id ? pendingStrikeCommit.action : null;
      pendingStrikeCommit = null;
      if (commit && commit.fuhaSpent != null) return commit.fuhaSpent;
      if (!card || card.alwaysMiss || !Array.isArray(player.fuhaCards) || player.fuhaCards.length === 0) return 0;
      return card.allowsExtraFuhaSpend ? player.fuhaCards.length : 1;
    },

    chooseKunaiMode(
      _engine: Layer2EngineInstance,
      player: Layer2EnginePlayer,
      _opp: Layer2EnginePlayer,
      card: Layer2CardInstance,
    ): 'none' | 'pow' | 'spd' | 'both' {
      const commit = pendingStrikeCommit && pendingStrikeCommit.playerId === player.id ? pendingStrikeCommit.action : null;
      if (commit && commit.kunaiMode) return commit.kunaiMode;
      if (!card || card.alwaysMiss || (player.kunai || 0) <= 0) return 'none';
      return player.exceeded ? 'both' : ((card.spd || 0) >= 4 ? 'spd' : 'pow');
    },

    resolveStrikeRequest(engine: Layer2EngineInstance, req: StrikeYieldRequest) {
      return resolveStrikeYield(engine, req, globals.CHARACTERS);
    },

    chooseDiscardToMaxHand(engine: Layer2EngineInstance, player: Layer2EnginePlayer, opp: Layer2EnginePlayer): void {
      const maxHand = engine.getMaxHandSize(player.characterKey);
      const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
      while (player.hand.length > maxHand) {
        const discardable = player.hand.filter((c) => !c.isFatality && c.type !== 'fatality');
        if (discardable.length === 0) break;
        const plan = selectCanonicalForce(engine, player, opp, 1, {
          targetDist: Math.abs(player.pos - opp.pos),
          allowGauge: false,
          charDef,
        });
        const uid = (plan && plan.forceUids[0]) || (discardable[0] && discardable[0].uid);
        const engAny = engine as Record<string, any>;
        if (!uid || !engAny.discardFromHand(player, uid)) break;
      }
    },
  };
}
