/**
 * Exceed Fighting System — Unified Relative Positioning & Hazard Kernel
 *
 * Shared, zero-allocation positional evaluator used across:
 *   - Layer 2 Yield Micro-Policy (`yield-policy.ts` -> `scoreBoardPosition`)
 *   - Layer 3 Overdrive Option Selector & Move Pruner (`force-pruner.ts`)
 *   - Layer 3 Neutral Action Quick Scorer (`neutral-evaluator.ts`)
 *
 * Jointly scores:
 *   1. Own hand reach quality (reachable count, POW, EX pairs, affordable Ultras)
 *   2. Opponent public threat profile (`deadzoneByRange`, `maxPowByRange`, lethal cliffs)
 *   3. Corner-pin & edge-buff reversal (`specialsUltrasStatModsIfAtEdge`, `edgePushLifeLoss`)
 *   4. Declarative archetype range alignment (Range-1 brawlers, Zoners, `attackStatMods`)
 *   5. Active board tokens & hazards (`whirlwind`, `eddie`, `mines`, `poisonClouds`, `galsias`, `onEndOfStrike` range boosts)
 *
 * Strictly Information-Set safe: NEVER reads `opponent.hand` or `opponent.deck`.
 */

import { canCardReachAtDist } from './evaluator.ts';
import type {
  Layer2CardInstance,
  Layer2EngineInstance,
  Layer2EnginePlayer,
} from './types.ts';

export interface RelativePositionThreatView {
  readonly deadzoneByRange: readonly boolean[];
  readonly maxPowByRange: readonly number[];
  readonly affordableUltraByRange?: readonly boolean[];
  readonly lethalFatalityByRange?: readonly boolean[];
  readonly affordableAstralByRange?: readonly boolean[];
  readonly optimalMax: number;
}

export interface RelativePositionOptions {
  readonly oppProfile?: RelativePositionThreatView | null;
  readonly excludeUids?: ReadonlySet<string> | null;
  readonly engine?: Layer2EngineInstance | null;
  /** Optional starting space of mover so path-through hazards (mines/clouds/galsias) are penalized. */
  readonly fromPos?: number;
  /** True when immediately initiating a Strike after moving (lethal strike ignores non-lethal hazard penalty). */
  readonly immediateStrike?: boolean;
}

function getEffCardGaugeCost(
  card: Layer2CardInstance,
  player: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
  engine?: Layer2EngineInstance | null,
): number {
  if (!card || (card.type !== 'ultra' && !card.isFatality && card.type !== 'fatality')) return 0;
  if (card.freeIfEmptyHand && Array.isArray(player.hand)) {
    const rem = player.hand.length - (player.hand.some((hc) => hc && hc.uid === card.uid) ? 1 : 0);
    if (rem <= 0) return 0;
  }
  if (engine && typeof (engine as Record<string, any>).effectiveUltraGaugeCost === 'function' && card.type === 'ultra') {
    return (engine as Record<string, any>).effectiveUltraGaugeCost(player, card);
  }
  if (charDef && typeof charDef.gaugeCostsFree === 'function' && charDef.gaugeCostsFree(player)) return 0;
  if (charDef && typeof charDef.ultraCostAdjust === 'function' && card.type === 'ultra') {
    const adj = charDef.ultraCostAdjust(player, card);
    if (adj != null) return Math.max(0, Number(adj) || 0);
  }
  return card.gaugeCost || 0;
}

function pathOrSpaceHitsHazard(pos: number, fromPos: number | undefined, hazardSpace: number): boolean {
  if (hazardSpace === pos) return true;
  if (fromPos === undefined || fromPos === pos) return false;
  const lo = fromPos < pos ? fromPos : pos;
  const hi = fromPos > pos ? fromPos : pos;
  return hazardSpace > lo && hazardSpace < hi;
}

/**
 * Evaluates a candidate board pairing `(myPos, oppPos)` from `player`'s perspective.
 * Zero heap allocations on the common path (`player.hand.length <= 30`, `oppPos === opponent.pos`).
 */
export function evaluateRelativePosition(
  myPos: number,
  oppPos: number,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
  oppCharDef: Record<string, any> | undefined,
  opts?: RelativePositionOptions,
): number {
  const dist = Math.abs(myPos - oppPos);
  const engine = opts?.engine ?? null;
  const excludeUids = opts?.excludeUids ?? null;
  const oppProfile = opts?.oppProfile ?? null;
  const fromPos = opts?.fromPos;
  const immediateStrike = !!opts?.immediateStrike;

  const gaugeLen =
    engine && typeof engine.gaugeCount === 'function'
      ? engine.gaugeCount(player)
      : player.gauge.length;
  const oppGaugeLen =
    engine && typeof engine.gaugeCount === 'function'
      ? engine.gaugeCount(opponent)
      : opponent.gauge.length;

  const myAtCorner = myPos === 0 || myPos === 8;
  const myNearCorner = myPos === 1 || myPos === 7;
  const oppAtCorner = oppPos === 0 || oppPos === 8;
  const prefersEdge = !!(charDef && charDef.specialsUltrasStatModsIfAtEdge);
  const oppPrefersEdge = !!(oppCharDef && oppCharDef.specialsUltrasStatModsIfAtEdge);

  let score = 0;

  // 1. Corner-pin & edge-buff reversal + center control
  if (oppAtCorner) {
    // Trapping opponent at corner is strong, EXCEPT when opponent gains edge buffs
    score += oppPrefersEdge ? -0.45 : 0.9;
  }
  const oppEdgePush = oppCharDef && typeof oppCharDef.edgePushLifeLoss === 'number' ? oppCharDef.edgePushLifeLoss : 0;
  const oppShortPush =
    oppCharDef && typeof oppCharDef.shortPushLifeLoss === 'number' && opponent.exceeded
      ? oppCharDef.shortPushLifeLoss
      : 0;
  const effEdgePush = Math.max(oppEdgePush, oppShortPush);

  if (myAtCorner) {
    score += prefersEdge ? 0.9 : -(0.9 + 0.55 * effEdgePush);
  } else if (myNearCorner && !prefersEdge && effEdgePush > 0) {
    score -= 0.35 * effEdgePush;
  }
  if (!prefersEdge) {
    score += 0.32 * (1 - Math.abs(myPos - 4) / 4);
  }

  // 2. Own hand reach quality (playable ratio, POW, EX pairs, affordable Ultras)
  const hand = player.hand;
  const handLen = hand.length;
  let playable = 0;
  let inRange = 0;
  let maxPow = 0;
  let exInRange = 0;
  let affordableUltraInRange = 0;

  const reachMe = myPos !== player.pos ? ({ ...player, pos: myPos } as Layer2EnginePlayer) : player;
  const reachOpp = oppPos !== opponent.pos ? ({ ...opponent, pos: oppPos } as Layer2EnginePlayer) : opponent;
  const canUseMask = handLen <= 30;
  let seenMask = 0;

  for (let i = 0; i < handLen; i++) {
    const c = hand[i];
    if (!c || c.alwaysMiss || (!c.range && !(c as Record<string, any>).rangeIncludeIfSideSwapped)) continue;
    if (excludeUids && excludeUids.has(c.uid)) continue;
    if (charDef && typeof charDef.invalidStrikeCard === 'function' && charDef.invalidStrikeCard(player, c)) continue;
    const gCost = getEffCardGaugeCost(c, player, charDef, engine);
    if (gCost > gaugeLen) continue;

    playable++;
    const reaches = canCardReachAtDist(c, dist, reachMe, reachOpp, charDef, undefined, true);
    if (reaches) {
      inRange++;
      const p = Number(c.pow) || 0;
      if (p > maxPow) maxPow = p;
      if (c.type === 'ultra') affordableUltraInRange++;

      if (canUseMask && (seenMask & (1 << i)) === 0) {
        const key = c.key;
        for (let j = i + 1; j < handLen; j++) {
          const c2 = hand[j];
          if (c2 && c2.key === key && !(excludeUids && excludeUids.has(c2.uid))) {
            seenMask |= 1 << j;
            exInRange++;
            break;
          }
        }
      }
    }
  }

  if (playable > 0) {
    score += 1.25 * (inRange / playable);
    if (inRange > 0) {
      score += 0.08 * Math.min(10, maxPow);
      if (exInRange > 0) score += 0.35 * Math.min(2, exInRange);
      if (affordableUltraInRange > 0) score += 0.35;
    }
  }

  const hasImmediateLethal = immediateStrike && maxPow >= opponent.life;

  // 3. Opponent public threat profile (deadzone bonus & lethal cliff avoidance)
  if (oppProfile && dist >= 1 && dist <= 8) {
    if (oppProfile.deadzoneByRange[dist]) {
      score += 0.5;
    } else if (!hasImmediateLethal) {
      const oppFatal = !!(oppProfile.lethalFatalityByRange && oppProfile.lethalFatalityByRange[dist]);
      const oppAstral = !!(oppProfile.affordableAstralByRange && oppProfile.affordableAstralByRange[dist]);
      const oppMaxPow = oppProfile.maxPowByRange[dist] || 0;
      if (oppFatal || oppAstral) {
        score -= 2.4;
      } else if (player.life <= oppMaxPow) {
        score -= 1.85;
        if (oppProfile.affordableUltraByRange && oppProfile.affordableUltraByRange[dist]) {
          score -= 0.45;
        }
      } else if (
        oppProfile.affordableUltraByRange &&
        oppProfile.affordableUltraByRange[dist] &&
        player.life <= oppMaxPow + 2
      ) {
        score -= 0.85;
      }
    }
  }

  // 4. Declarative archetype & range-conditional alignment
  const selfIsR1Brawler = !!(
    charDef &&
    ((charDef.extraCriticalStatsIfOpponentAtRange1 && gaugeLen >= 1) || charDef.rangeConditionalStatBonus)
  );
  const oppIsR1Brawler = !!(
    oppCharDef &&
    ((oppCharDef.extraCriticalStatsIfOpponentAtRange1 && oppGaugeLen >= 1) || oppCharDef.rangeConditionalStatBonus)
  );
  if (dist === 1 && selfIsR1Brawler) {
    score += player.exceeded ? 1.1 : 0.7;
  } else if (dist === 1 && oppIsR1Brawler && !selfIsR1Brawler) {
    score -= opponent.exceeded ? 1.2 : 0.8;
  }

  const selfPrefMin =
    Array.isArray(charDef?.persona?.preferredRanges) && charDef.persona.preferredRanges.length === 2
      ? Number(charDef.persona.preferredRanges[0])
      : 1;
  const oppPrefMin =
    Array.isArray(oppCharDef?.persona?.preferredRanges) && oppCharDef.persona.preferredRanges.length === 2
      ? Number(oppCharDef.persona.preferredRanges[0])
      : 1;
  const selfIsZoner = selfPrefMin >= 3 || !!(charDef && typeof charDef.normalsRangeBonus === 'function');
  const oppIsZoner = oppPrefMin >= 3 || !!(oppCharDef && typeof oppCharDef.normalsRangeBonus === 'function');

  if (selfIsZoner) {
    score += dist >= selfPrefMin ? 0.55 : dist === 1 ? -0.65 : -0.2;
  }
  if (oppIsZoner && !selfIsZoner) {
    // Non-zoners gain pressure when inside a zoner's minimum comfortable range
    if (dist <= 2) score += 0.45;
    else if (dist >= oppPrefMin) score -= 0.35;
  }

  if (
    charDef &&
    typeof charDef.normalsRangeMinBonus === 'function' &&
    (charDef.normalsRangeMinBonus(player) || 0) > 0 &&
    dist === 1
  ) {
    score -= 0.65;
  }

  if (charDef && typeof charDef.attackStatMods === 'function') {
    const mod = charDef.attackStatMods(player, { type: 'special' }, { initiator: true, dist, oppAtEdge: oppAtCorner });
    if (mod) {
      score += 0.3 * (mod.pow || 0) + 0.35 * (mod.spd || 0);
    }
  }

  // 5. Active board tokens & hazards (opponent traps to avoid + own setups to exploit)
  const oppAny = opponent as Record<string, any>;
  const myAny = player as Record<string, any>;

  if (!hasImmediateLethal) {
    const oppClouds = oppAny.poisonClouds as number[] | undefined;
    if (Array.isArray(oppClouds) && oppClouds.length > 0) {
      for (let i = 0; i < oppClouds.length; i++) {
        if (pathOrSpaceHitsHazard(myPos, fromPos, oppClouds[i])) {
          score -= myAny.poisoned ? 0.75 : 1.25;
          break;
        }
      }
    }
    const oppMines = oppAny.mines as number[] | undefined;
    if (Array.isArray(oppMines) && oppMines.length > 0) {
      for (let i = 0; i < oppMines.length; i++) {
        if (pathOrSpaceHitsHazard(myPos, fromPos, oppMines[i])) {
          score -= 1.35;
          break;
        }
      }
    }
    const oppGalsias = oppAny.galsias as Array<{ pos: number; buffed?: boolean }> | undefined;
    if (Array.isArray(oppGalsias) && oppGalsias.length > 0) {
      for (let i = 0; i < oppGalsias.length; i++) {
        const g = oppGalsias[i];
        if (!g) continue;
        if (pathOrSpaceHitsHazard(myPos, fromPos, g.pos)) {
          score -= g.buffed ? 1.25 : 0.85;
          break;
        }
      }
    }
  }

  // Own active tokens: Whirlwind, Eddie, Mines, Poison Clouds, Galsias
  if (charDef && charDef.usesWhirlwind && myAny.whirlwindPos != null) {
    const wPos = Number(myAny.whirlwindPos);
    if (wPos === oppPos) {
      score += 0.85;
    } else if ((myPos < wPos && wPos < oppPos) || (oppPos < wPos && wPos < myPos)) {
      score += 0.55;
    } else if (Math.abs(wPos - myPos) <= 2 || Math.abs(wPos - oppPos) <= 2) {
      score += 0.25;
    }
  }
  if (charDef && charDef.usesEddie && player.eddiePos != null) {
    const ed = Math.abs(Number(player.eddiePos) - oppPos);
    score += ed >= 1 && ed <= 3 ? 0.55 : ed === 0 ? 0.4 : 0.15;
  }
  const myMines = myAny.mines as number[] | undefined;
  if (Array.isArray(myMines) && myMines.length > 0) {
    for (let i = 0; i < myMines.length; i++) {
      const sp = myMines[i];
      const dOpp = Math.abs(sp - oppPos);
      const between = (myPos < sp && sp < oppPos) || (oppPos < sp && sp < myPos);
      score += dOpp === 0 ? 0.65 : between ? 0.4 : dOpp === 1 ? 0.25 : 0;
    }
  }
  const myClouds = myAny.poisonClouds as number[] | undefined;
  if (Array.isArray(myClouds) && myClouds.length > 0) {
    for (let i = 0; i < myClouds.length; i++) {
      const sp = myClouds[i];
      const between = (myPos < sp && sp < oppPos) || (oppPos < sp && sp < myPos);
      score += sp === oppPos ? 0.55 : between ? 0.35 : Math.abs(sp - oppPos) === 1 ? 0.2 : 0;
    }
  }
  const myGalsias = myAny.galsias as Array<{ pos: number; buffed?: boolean }> | undefined;
  if (Array.isArray(myGalsias) && myGalsias.length > 0) {
    for (let i = 0; i < myGalsias.length; i++) {
      const g = myGalsias[i];
      if (!g) continue;
      const dOpp = Math.abs(g.pos - oppPos);
      const between = (myPos < g.pos && g.pos < oppPos) || (oppPos < g.pos && g.pos < myPos);
      score += dOpp <= 1 ? (g.buffed ? 0.65 : 0.45) : between ? 0.25 : 0;
    }
  }

  // Own active range-triggered End-of-Strike Continuous Boosts
  const boosts = player.boostsInPlay;
  if (Array.isArray(boosts) && boosts.length > 0) {
    for (let i = 0; i < boosts.length; i++) {
      const bb = boosts[i] && boosts[i].card && (boosts[i].card.boost as Record<string, any> | undefined);
      if (
        bb &&
        typeof bb.onEndOfStrike === 'function' &&
        typeof bb.onEndOfStrikeMaxRange === 'number'
      ) {
        const minR = typeof bb.onEndOfStrikeMinRange === 'number' ? bb.onEndOfStrikeMinRange : 1;
        if (dist >= minR && dist <= bb.onEndOfStrikeMaxRange) {
          score += 0.55;
        }
      }
    }
  }

  return score;
}
