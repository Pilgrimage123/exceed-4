/**
 * Exceed Fighting System — Milestone 4: Fast Character-Agnostic Feature Extractors
 *
 * Extracts fixed-dimension, zero-allocation numeric feature vectors for:
 *   1. Post-Strike Potential Head `Phi_post(s')` (D = 16, < 1 us per call)
 *   2. Neutral Leaf Value Head `V_leaf(s)` (D = 18 including cached V*_Strike(s), < 2 us per call)
 *
 * Zero dependencies on opponent hidden hand/deck when used via Information-Set determinization.
 */

import type {
  Layer2CardInstance,
  Layer2EngineInstance,
  Layer2EnginePlayer,
} from '../layer2/types.ts';

/** Precomputed diminishing hand utility phi_hand(h) = sum_{k=1..min(h,7)} (0.45 + 1.10 / k). */
const HAND_UTILITY_TABLE: readonly number[] = (() => {
  const arr: number[] = [0];
  let acc = 0;
  for (let k = 1; k <= 12; k++) {
    acc += 0.45 + 1.1 / k;
    arr.push(acc);
  }
  return arr;
})();

export function diminishingHandUtility(handCount: number, maxHandSize = 7): number {
  const capped = Math.max(0, Math.min(handCount, maxHandSize));
  if (capped < HAND_UTILITY_TABLE.length) return HAND_UTILITY_TABLE[capped];
  let acc = HAND_UTILITY_TABLE[7];
  for (let k = 8; k <= capped; k++) {
    acc += 0.45 + 1.1 / k;
  }
  return acc;
}

export function scoreContinuousBoostCard(card: Layer2CardInstance, dist?: number): number {
  const b = card && (card.boost as Record<string, any> | undefined);
  if (!b) return 0;
  if (dist === undefined && b._staticScore !== undefined) return b._staticScore;
  const mods = b.statMods || {};
  const grdMod = mods.grd || 0;
  let v =
    0.45 * (mods.pow || 0) +
    0.55 * (mods.spd || 0) +
    0.35 * (mods.arm || 0) +
    (grdMod >= 0 ? 0.2 : 0.12) * grdMod;
  if (b.opponentPowMod) v -= 0.48 * b.opponentPowMod;
  if (b.stunImmune) v += 0.8;
  if (b.ignoreArmor) v += 0.65;
  if (b.ignoreGuard) v += 0.55;
  if (b.movementImmune) v += 0.25;
  if (b.rangeMaxBonus) v += 0.35 * b.rangeMaxBonus;
  if (b.rangeMinBonus && b.rangeMinBonus < 0) {
    v += 0.25 * (-b.rangeMinBonus);
  } else if (b.rangeMinBonus && b.rangeMinBonus > 0 && dist !== undefined) {
    v -= dist <= 1 ? 0.55 * b.rangeMinBonus : dist === 2 ? 0.15 * b.rangeMinBonus : 0;
  }
  if (b.grantsBeforePull) {
    const pAmt = Number(b.grantsBeforePull) || 1;
    v += dist !== undefined ? (dist >= 3 ? 0.55 : dist === 2 ? 0.35 : 0.1) : 0.35 * Math.min(1.5, pAmt * 0.5);
  }
  if (b.hitChoice === 'draw_or_advantage') v += 0.65;
  if (b.forcesOpponentWildSwingOnInitiate) v += 1.1;
  if (b.freeCritical || b.forcesFreeCritical) v += 0.7;
  if (b.grantsBurstAction) v += 0.9;
  if (Array.isArray(b.rangeImmuneRanges) && b.rangeImmuneRanges.length > 0) {
    if (dist !== undefined) {
      v += b.rangeImmuneRanges.includes(dist) ? 0.95 : 0.15;
    } else {
      v += 0.45;
    }
  }
  if (typeof b.onHit === 'function') {
    v += 0.35;
    if (b._onHitMeta === undefined) {
      const btOnHit = String((card as Record<string, any>).boostText || '');
      const hasAdv = /\bAdvantage\b/i.test(btOnHit);
      const hasOppDisc = /discard\s+(?:a\s+random\s+card|a\s+card\s+at\s+random|\d+\s+(?:random\s+)?cards?)/i.test(btOnHit);
      const mPow = /\+(\d+)\s*POW/i.exec(btOnHit);
      const mRange = /Hit,\s*Range\s*(\d+)/i.exec(btOnHit);
      const hasNegElse = /Otherwise,\s*-\d+\s*POW/i.test(btOnHit);
      b._onHitMeta = {
        hasAdv,
        hasOppDisc,
        powAmt: mPow ? Math.min(3, parseInt(mPow[1], 10)) : 0,
        condRange: mRange ? parseInt(mRange[1], 10) : 0,
        hasNegElse,
      };
    }
    const hm = b._onHitMeta as {
      hasAdv: boolean;
      hasOppDisc: boolean;
      powAmt: number;
      condRange: number;
      hasNegElse: boolean;
    };
    if (hm.hasAdv) v += 0.45;
    if (hm.hasOppDisc) v += 0.4;
    if (hm.powAmt > 0) {
      if (hm.hasNegElse) {
        v += 0.1;
      } else if (hm.condRange > 0 && dist !== undefined && dist !== hm.condRange) {
        v += 0.05 * hm.powAmt;
      } else {
        v += 0.2 * hm.powAmt;
      }
    }
  }
  if (typeof b.onCleanupIfWasHit === 'function') v += 0.65;
  if (typeof b.onEndOfStrike === 'function') {
    if (b._isKunaiOnEndOfStrike === undefined) {
      b._isKunaiOnEndOfStrike = /Gain\s+\d+\s+Kunai/i.test(String((card as Record<string, any>).boostText || ''));
    }
    if (b._isKunaiOnEndOfStrike) {
      v += 0.35;
    } else {
      const minR = typeof b.onEndOfStrikeMinRange === 'number' ? b.onEndOfStrikeMinRange : 1;
      const maxR = typeof b.onEndOfStrikeMaxRange === 'number' ? b.onEndOfStrikeMaxRange : 8;
      v += dist !== undefined ? (dist >= minR && dist <= maxR ? 0.85 : 0.25) : 0.55;
    }
  }
  if (b.toGaugeIfHitThisStrike || b.toGaugeIfWasHitThisStrike || b.toGaugeAfterStrike || b.expireToGaugeAtStartOfNextTurn || b.expireToGaugeAfterTurns) v += 0.25;
  if (b.doublePositivePowBonuses) v += 1.15;
  if (b.spdBonusIfBonusPowAtLeast) v += 0.95;
  if (b.opponentSetsFirst) v += 0.35;
  if (b.opponentCannotMove) v += dist !== undefined ? (dist <= 3 ? 1.05 : 0.45) : 0.85;
  if (b.initiatorStatMods || b.defenderStatMods) {
    const im = b.initiatorStatMods || {};
    const dm = b.defenderStatMods || {};
    const iScore = 0.45 * (im.pow || 0) + 0.55 * (im.spd || 0) + 0.35 * (im.arm || 0) + 0.2 * (im.grd || 0);
    const dScore = 0.45 * (dm.pow || 0) + 0.55 * (dm.spd || 0) + 0.35 * (dm.arm || 0) + 0.2 * (dm.grd || 0);
    v += 0.5 * (iScore + dScore);
  }
  if (b.powPerGaugeCardMax) v += 0.65;
  if (b.normalsStatMods) {
    const nm = b.normalsStatMods;
    v += 0.35 * (nm.pow || 0) + 0.4 * (nm.spd || 0) + 0.25 * (nm.arm || 0) + 0.15 * (nm.grd || 0);
  }
  if (b.normalsIgnoreGuard) v += 0.45;
  if (b.conditionalAttackBuff) v += 0.5;
  if (b.advantageIfOpponentMisses) v += 0.55;
  if (b.advantageIfOpponentStunnedThisStrike) v += 0.45;
  if (b.drawIfOpponentStunnedThisStrike) v += 0.35 * (Number(b.drawIfOpponentStunnedThisStrike) || 1);
  if (b.drawOnPassThrough) v += 0.35 * (Number(b.drawOnPassThrough) || 1);
  if (b.liveStatModsVsOpponentAttack) v += 0.45;
  if (b.onWasHitAtRange1) v += dist !== undefined ? (dist === 1 ? 0.75 : 0.2) : 0.45;
  if (b.wallJumpEdgeBonus) v += 0.2;
  if (b.blocksOpponentPassThrough) v += 0.3;
  if (b.beforeOptionalGaugeSpend && typeof b.beforeOptionalGaugeSpend === 'object') {
    const maxG = Number((b.beforeOptionalGaugeSpend as Record<string, any>).max) || 1;
    const powPer = Number((b.beforeOptionalGaugeSpend as Record<string, any>).powPerGauge) || 1;
    v += Math.min(0.85, 0.25 + 0.15 * maxG * powPer);
  }
  if (b.afterSelfMove) v += 0.25;
  if (b.sharedBeforeAdvance) {
    v += dist !== undefined ? (dist <= 1 ? -0.1 : dist >= 3 ? 0.25 : 0.1) : 0.1;
  }
  if (
    b.grantsBeforeAdvance ||
    b.grantsBeforeClose ||
    b.grantsBeforeCloseWithBonus ||
    b.grantsBeforeInteractiveMove ||
    b.grantsNormalsBeforeAdvance
  ) {
    v += b.grantsBeforeInteractiveMove ? 0.4 : 0.35;
  }
  if (b.grantsBeforeRetreat) {
    // Mandatory Before: Retreat shifts every Strike back and can break close-range kits
    const retSteps = Math.min(2, Number(b.grantsBeforeRetreat) || 1);
    v += dist !== undefined ? (dist <= 2 ? -0.28 * retSteps : dist === 3 ? -0.15 * retSteps : 0.15) : -0.1 * retSteps;
  }
  const oppPoisoned = !!(typeof b.statModsIfOppPoisoned === 'object' && dist !== undefined);
  if (b.statModsIfOppPoisoned) v += oppPoisoned ? 0.25 : 0.1;
  if (b.afterLifeLossIfOppPoisoned) v += 0.15;
  if (b.hitOptionalDetonatePoison) v += 0.15;
  if (b.afterPoisonIfNotHit) v += 0.2;
  if (b.afterPlacePoisonCloudOnSelf) v += 0.2;
  if (b.afterRetreat) v += 0.15;
  if (b.afterLoseAllArmor) v -= 0.1;
  if (b.afterMove) v += 0.15;
  if (b.afterAdvantage) v += 0.4;
  if (b.wildSwingStatMods) v += 0.45;
  if (b.grantsBeforeAdvanceIfAtEdge) v += 0.3;
  if (b.optionalForceSpendForPowOnHit) v += 0.35;
  if (b.beforeIfWasHitPow) {
    v += 0.28 * (Number(b.beforeIfWasHitPow) || 0);
  }
  if (b.beforeIfWasHitToGauge) {
    v += 0.22;
  }
  if (b.powPerDamageTakenThisStrike) {
    v += 0.85 * (Number(b.powPerDamageTakenThisStrike) || 0);
  }
  if (b.returnToHandIfExceeded) {
    v += 0.25;
  }
  if (b.sharedAfterDamageAndDiscard) {
    v += 0.12;
  }
  if (b.sustainIfNoNormalUsed || b.sustainIfNotStunned || b.sustainIfNotStunnedCost || b.sustainOnHitGaugeCost) v += 0.15;
  if (dist === undefined) b._staticScore = v;
  return v;
}

/**
 * Zero-allocation diminishing-returns aggregate for active continuous boosts.
 * Keeps full credit for the strongest boost while discounting extra stacked boosts
 * so neutral leaf evaluation does not reward passive boost-farming over striking.
 */
export function computeDiminishingBoostSum(
  boostsInPlay: readonly { card: Layer2CardInstance }[],
  dist: number,
  isArmory: boolean,
): number {
  let top1 = 0;
  let top2 = 0;
  let rest = 0;
  let negSum = 0;
  for (let i = 0; i < boostsInPlay.length; i++) {
    const s = scoreContinuousBoostCard(boostsInPlay[i].card, dist);
    if (s < 0) {
      negSum += s;
    } else if (s > top1) {
      rest += top2;
      top2 = top1;
      top1 = s;
    } else if (s > top2) {
      rest += top2;
      top2 = s;
    } else {
      rest += s;
    }
  }
  return (isArmory ? top1 + 0.65 * top2 + 0.35 * rest : top1 + 0.35 * top2 + 0.15 * rest) + negSum;
}

/**
 * Zero-allocation Range-1 brawler positional leverage for symmetric side evaluators.
 * Positive for a Range-1 brawler (Zangief/Potemkin) holding Range 1; because evaluators
 * take (baseMe - baseOpp), opponents are identically penalized for staying at Range 1.
 */
export function computeRange1BrawlerBonus(
  player: Layer2EnginePlayer,
  dist: number,
  charDef: Record<string, any> | undefined,
): number {
  if (dist !== 1 || !charDef) return 0;
  if (typeof charDef.extraCriticalStatsIfOpponentAtRange1 === 'function' && player.gauge.length >= 1) {
    return player.exceeded ? 1.15 : 0.65;
  }
  if (typeof charDef.rangeConditionalStatBonus === 'function') {
    return player.exceeded ? 0.85 : 0.55;
  }
  return 0;
}

interface CachedUltraSpec {
  readonly key: string;
  readonly gaugeCost: number;
  readonly copies: number;
  readonly card: Record<string, any>;
}

interface CachedKitPortfolioInfo {
  readonly ultras: readonly CachedUltraSpec[];
  readonly hasReviveContinuousBoost: boolean;
}

const KIT_PORTFOLIO_CACHE = new WeakMap<object, CachedKitPortfolioInfo>();

function getCachedKitPortfolioInfo(charDef: Record<string, any> | undefined): CachedKitPortfolioInfo | null {
  if (!charDef || typeof charDef !== 'object') return null;
  const cached = KIT_PORTFOLIO_CACHE.get(charDef);
  if (cached) return cached;

  const ultras: CachedUltraSpec[] = [];
  const seenUltraKeys = new Set<string>();
  let hasReviveContinuousBoost = false;

  const inspectList = (list: unknown) => {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      const c = list[i] as Record<string, any> | undefined;
      if (!c) continue;
      if (c.type === 'ultra' && !c.isAstral && c.key && !seenUltraKeys.has(c.key)) {
        seenUltraKeys.add(c.key);
        const cost = Number(c.gaugeCost) || 0;
        if (cost > 0) {
          ultras.push({
            key: String(c.key),
            gaugeCost: cost,
            copies: Number(c.copies) > 0 ? Number(c.copies) : 2,
            card: c,
          });
        }
      }
      if (!hasReviveContinuousBoost && c.boost) {
        const bSum = getBoostEffectSummary(c as Layer2CardInstance);
        if (bSum.revivesContinuousBoost) hasReviveContinuousBoost = true;
      }
    }
  };

  inspectList(charDef.specials);
  inspectList(charDef.ultras);

  const info: CachedKitPortfolioInfo = { ultras, hasReviveContinuousBoost };
  KIT_PORTFOLIO_CACHE.set(charDef, info);
  return info;
}

function countPublicCopiesOfKey(player: Layer2EnginePlayer, key: string): number {
  let seen = 0;
  const disc = player.discard;
  if (Array.isArray(disc)) {
    for (let i = 0; i < disc.length; i++) {
      if (disc[i] && disc[i].key === key) seen++;
    }
  }
  const gauge = player.gauge;
  if (Array.isArray(gauge)) {
    for (let i = 0; i < gauge.length; i++) {
      if (gauge[i] && gauge[i].key === key) seen++;
    }
  }
  const boosts = player.boostsInPlay;
  if (Array.isArray(boosts)) {
    for (let i = 0; i < boosts.length; i++) {
      if (boosts[i] && boosts[i].card && boosts[i].card.key === key) seen++;
    }
  }
  const od = player.overdrive;
  if (Array.isArray(od)) {
    for (let i = 0; i < od.length; i++) {
      if (od[i] && od[i].key === key) seen++;
    }
  }
  const sealed = (player as Record<string, any>).sealed as readonly Layer2CardInstance[] | undefined;
  if (Array.isArray(sealed)) {
    for (let i = 0; i < sealed.length; i++) {
      if (sealed[i] && sealed[i].key === key) seen++;
    }
  }
  return seen;
}

/**
 * Returns the minimum effective Gauge cost of an Ultra in `charDef` that still has at least one
 * copy not publicly accounted for in discard/gauge/boosts/overdrive/sealed.
 * Strictly Information-Set safe (NEVER reads `player.hand` or `player.deck`) and zero-allocation.
 * Returns 0 when Gauge costs are free or no affordable Ultra threshold exists.
 */
export function getMinLiveUltraCost(
  player: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
): number {
  if (!charDef) return 0;
  if (typeof charDef.gaugeCostsFree === 'function' && charDef.gaugeCostsFree(player)) return 0;
  const info = getCachedKitPortfolioInfo(charDef);
  if (!info || info.ultras.length === 0) return 0;

  let minCost = 99;
  const hasAdj = typeof charDef.ultraCostAdjust === 'function';
  for (let i = 0; i < info.ultras.length; i++) {
    const u = info.ultras[i];
    if (countPublicCopiesOfKey(player, u.key) >= u.copies) continue;
    const eff = hasAdj ? Math.max(0, Number(charDef.ultraCostAdjust(player, u.card)) || 0) : u.gaugeCost;
    if (eff > 0 && eff < minCost) minCost = eff;
  }
  return minCost === 99 ? 0 : minCost;
}

/**
 * Strictly symmetric per-player live-Ultra Gauge threshold valuation.
 * Preserves game-saving reversal Ultras (3G–4G) instead of burning the last Gauge on marginal Criticals.
 * Zero-allocation and strictly Information-Set safe.
 */
export function computeLiveUltraThresholdBonus(
  player: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
  gauge: number,
  mode: 'post_strike' | 'neutral',
): number {
  if (gauge <= 0 || !charDef) return 0;
  const minUltraCost = getMinLiveUltraCost(player, charDef);
  if (minUltraCost <= 0) return 0;
  const highCliffBonus = minUltraCost >= 3 ? 0.12 : 0;
  if (gauge >= minUltraCost) {
    if (mode === 'post_strike') {
      return (player.life <= 12 ? 0.62 : 0.44) + highCliffBonus;
    }
    return (player.life <= 12 ? 0.78 : 0.52) + highCliffBonus;
  }
  if (minUltraCost >= 2 && gauge === minUltraCost - 1) {
    return mode === 'post_strike' ? 0.16 : 0.2;
  }
  return 0;
}

/**
 * Fast O(k) multiplicative boost-portfolio synergy adjustment (for k <= 4 active boosts).
 * Captures three declarative interaction axes without character-key branching:
 *   1. POW/SPD multiplier battery (`doublePositivePowBonuses` x `spdBonusIfBonusPowAtLeast` x `+POW` x `grantsMutualCriticalPow`)
 *   2. Discard continuous-boost recursion battery (`revivesContinuousBoost` scaling with continuous boosts in discard)
 *   3. Joint range-shifting boost interaction (`rangeMinBonus`, `grantsBeforeRetreat`, `sharedBeforeAdvance`) vs actual hand distribution
 */
export function computeBoostPortfolioSynergy(
  boostsInPlay: readonly { card: Layer2CardInstance }[],
  player: Layer2EnginePlayer,
  dist: number,
  charDef: Record<string, any> | undefined,
  gaugeCount: number,
  exceedCost: number,
  opts?: {
    readonly extraBoostCard?: Layer2CardInstance | null;
    readonly excludeUid?: string;
    readonly engine?: Layer2EngineInstance | null;
  },
): number {
  const extraCard = opts?.extraBoostCard ?? null;
  const excludeUid = opts?.excludeUid;
  const engine = opts?.engine ?? null;

  let doublePowCount = 0;
  let spdThreshCount = 0;
  let minSpdThresh = 99;
  let posPowSum = 0;
  let rangeMinShift = 0;
  let beforeRetreatShift = 0;
  let sharedAdvanceShift = 0;
  let ownContCount = 0;

  const accumulateBoost = (card: Layer2CardInstance | null | undefined) => {
    const b = card && (card.boost as Record<string, any> | undefined);
    if (!b || b.targetPlayer === 'opponent') return;
    if (b.continuous) ownContCount++;
    if (b.doublePositivePowBonuses) doublePowCount++;
    if (b.spdBonusIfBonusPowAtLeast) {
      spdThreshCount++;
      const t = Number(b.spdBonusIfBonusPowAtLeast.threshold) || 3;
      if (t < minSpdThresh) minSpdThresh = t;
    }
    const pMod = (b.statMods && b.statMods.pow) || b.pow || 0;
    if (pMod > 0) posPowSum += pMod;
    if ((b.rangeMinBonus || 0) > 0) rangeMinShift += Number(b.rangeMinBonus) || 0;
    if ((b.grantsBeforeRetreat || 0) > 0) beforeRetreatShift += Number(b.grantsBeforeRetreat) || 0;
    if ((b.sharedBeforeAdvance || 0) > 0) sharedAdvanceShift += Number(b.sharedBeforeAdvance) || 0;
  };

  for (let i = 0; i < boostsInPlay.length; i++) {
    accumulateBoost(boostsInPlay[i]?.card);
  }
  if (extraCard && extraCard.boost && extraCard.boost.continuous) {
    accumulateBoost(extraCard);
  }

  let synergy = 0;

  // 1. POW / SPD Multiplier Battery (only scan hand for EX pairs when relevant)
  if (doublePowCount > 0 || spdThreshCount > 0) {
    const hand = player.hand;
    const handLen = hand.length;
    let hasExPair = false;
    if (handLen <= 30) {
      let seenMask = 0;
      for (let i = 0; i < handLen && !hasExPair; i++) {
        const c = hand[i];
        if (!c || c.alwaysMiss || c.uid === excludeUid) continue;
        if (getEffectiveCardGaugeCost(engine, player, c) > gaugeCount) continue;
        if ((seenMask & (1 << i)) !== 0) continue;
        for (let j = i + 1; j < handLen; j++) {
          const c2 = hand[j];
          if (c2 && c2.key === c.key && c2.uid !== excludeUid) {
            hasExPair = true;
            break;
          }
        }
      }
    } else {
      for (let i = 0; i < handLen && !hasExPair; i++) {
        const c = hand[i];
        if (!c || c.alwaysMiss || c.uid === excludeUid) continue;
        if (getEffectiveCardGaugeCost(engine, player, c) > gaugeCount) continue;
        for (let j = i + 1; j < handLen; j++) {
          const c2 = hand[j];
          if (c2 && c2.key === c.key && c2.uid !== excludeUid) {
            hasExPair = true;
            break;
          }
        }
      }
    }

    const canSpendCrit =
      !!(charDef && charDef.grantsMutualCriticalPow && gaugeCount >= 1) &&
      (player.exceeded || gaugeCount > exceedCost || posPowSum >= 1 || doublePowCount > 0 || hasExPair);
    const critPow = canSpendCrit ? (player.exceeded ? 3 : 2) : 0;
    const rawPosPow = posPowSum + critPow + (hasExPair ? 1 : 0);
    const effectivePosPow = rawPosPow * (doublePowCount > 0 ? 2 : 1);

    if (doublePowCount > 1) {
      synergy -= 1.15 * (doublePowCount - 1);
    }
    if (doublePowCount > 0) {
      if (rawPosPow === 0) {
        synergy -= 0.95;
      } else if (rawPosPow === 1 && spdThreshCount === 0) {
        synergy -= 0.55;
      } else if (rawPosPow >= 2) {
        synergy += 0.25 * Math.min(4, rawPosPow - 1);
      }
    }
    if (spdThreshCount > 0) {
      if (effectivePosPow >= minSpdThresh) {
        synergy += 0.75 + (player.exceeded && critPow >= 3 ? 0.35 : 0);
        // Super-additive payoff when doublePositivePowBonuses is what pushes bonus POW across the SPD threshold
        if (doublePowCount > 0 && rawPosPow < minSpdThresh) {
          synergy += 0.35;
        }
      } else {
        synergy -= 0.75;
      }
    }
  }

  // 2. Discard Continuous-Boost Recursion Battery (e.g., revivesContinuousBoost)
  const kitInfo = getCachedKitPortfolioInfo(charDef);
  const extraIsRevive = !!(extraCard && extraCard.boost && getBoostEffectSummary(extraCard, dist).revivesContinuousBoost);
  if (extraIsRevive || (kitInfo && kitInfo.hasReviveContinuousBoost)) {
    let discardContCount = 0;
    let bestDiscardContVal = 0;
    const disc = player.discard;
    if (Array.isArray(disc)) {
      for (let i = 0; i < disc.length; i++) {
        const dc = disc[i];
        const db = dc && (dc.boost as Record<string, any> | undefined);
        if (db && db.continuous && db.targetPlayer !== 'opponent') {
          discardContCount++;
          const sv = scoreContinuousBoostCard(dc, dist);
          if (sv > bestDiscardContVal) bestDiscardContVal = sv;
        }
      }
    }
    if (extraIsRevive) {
      if (discardContCount === 0) {
        synergy -= 0.85;
      } else {
        synergy += 0.35 * Math.min(3, discardContCount) + 0.3 * Math.max(0, bestDiscardContVal);
      }
    } else if (ownContCount > 0 && discardContCount < 2) {
      // Small pipeline synergy for cycling continuous boosts into discard for future recursion
      synergy += 0.16;
    }
  }

  // 3. Joint Range-Shifting Boost x Hand Distribution Synergy
  if (rangeMinShift > 0 || beforeRetreatShift > 0 || sharedAdvanceShift > 0) {
    const hand = player.hand;
    const handLen = hand.length;
    const effDist = Math.max(
      1,
      Math.min(8, dist + beforeRetreatShift - sharedAdvanceShift),
    );
    let baseReach = 0;
    let shiftedReach = 0;
    for (let i = 0; i < handLen; i++) {
      const c = hand[i];
      if (!c || c.alwaysMiss || !c.range || c.uid === excludeUid) continue;
      if (getEffectiveCardGaugeCost(engine, player, c) > gaugeCount) continue;
      const baseMin = c.range[0];
      const baseMax = c.range[1];
      if (dist >= baseMin && dist <= baseMax) baseReach++;
      const modMin = baseMin === 0 ? 0 : Math.max(1, baseMin + rangeMinShift);
      if (effDist >= modMin && effDist <= baseMax) shiftedReach++;
    }
    if (baseReach > 0 && shiftedReach === 0) {
      synergy -= 1.25;
    } else if (shiftedReach < baseReach) {
      synergy -= 0.38 * (baseReach - shiftedReach);
    } else if (shiftedReach > baseReach) {
      synergy += 0.32 * Math.min(3, shiftedReach - baseReach);
    }
  }

  return synergy;
}

/**
 * Returns the true runtime Gauge cost of a card, honoring character cost overrides
 * (e.g., Exceeded Hakumen `gaugeCostsFree`, Bang `ultraCostAdjust`).
 */
export function getEffectiveCardGaugeCost(
  engine: Layer2EngineInstance | null | undefined,
  player: Layer2EnginePlayer,
  card: Layer2CardInstance | { type?: string; gaugeCost?: number; key?: string } | null | undefined,
): number {
  if (!card) return 0;
  const raw = card.gaugeCost || 0;
  if (raw <= 0) return 0;
  if (
    engine &&
    typeof engine.effectiveUltraGaugeCost === 'function' &&
    (card.type === 'ultra' || (card as Layer2CardInstance).isAstral)
  ) {
    return engine.effectiveUltraGaugeCost(player, card as Layer2CardInstance);
  }
  return raw;
}

/**
 * True when a card carries a high-impact 0-Force Continuous Boost (e.g., POW doubling,
 * conditional +3 SPD, free Critical, Burst action) that makes it valuable to retain
 * even when its Ultra attack side is not yet Gauge-affordable.
 */
export function isHighValueFreeContinuousBoost(card: Layer2CardInstance | null | undefined): boolean {
  const b = card && (card.boost as Record<string, any> | undefined);
  if (!b || !b.continuous || (b.force || 0) > 0) return false;
  return !!(
    b.doublePositivePowBonuses ||
    b.spdBonusIfBonusPowAtLeast ||
    b.forcesFreeCritical ||
    b.freeCritical ||
    b.grantsBurstAction ||
    b.forcesOpponentWildSwingOnInitiate ||
    b.opponentCannotMove ||
    b.stunImmune
  );
}

/**
 * True when a fighter's kit includes an Astral Heat card (BlazBlue / Season 5).
 */
export function hasAstralInKit(charDef: Record<string, any> | undefined): boolean {
  if (!charDef) return false;
  if (charDef.astral) return true;
  if (Array.isArray(charDef.specials)) {
    return charDef.specials.some((c: any) => !!(c && c.isAstral));
  }
  return false;
}

/**
 * Zero-allocation effective reach check honoring character & card range modifiers:
 *   - Eddie range origin (`specialsRangeFromEddie`, Zato-1)
 *   - Active continuous boost `rangeMaxBonus`
 *   - Character `normalsRangeBonus` (Axl) and `attackRangeBonus` (Nu-13, Chun-Li)
 *   - Card `hooks.dynamicRangeMaxBonus` (Jack-O)
 *   - Card `noHitWithoutContinuousBoost` (C. Viper Burst Time)
 */
const BEFORE_MOVE_CACHE = new WeakMap<object, number>();
const ADVANCE_FAR_CACHE = new WeakMap<object, boolean>();
const ARENA_MAX_POS = 8;
const ARENA_BOARD_SIZE = 9;

export function isAdvanceAsFarAsPossible(card: Layer2CardInstance | null | undefined): boolean {
  if (!card) return false;
  const cached = ADVANCE_FAR_CACHE.get(card);
  if (cached !== undefined) return cached;
  const text = (card as Record<string, any>).text;
  const isFar =
    typeof text === 'string' && /Before:[^\n]*?Advance\s+as\s+far\s+as\s+possible/i.test(text);
  ADVANCE_FAR_CACHE.set(card, isFar);
  return isFar;
}

export function isPullScalingAdvanceAsFarCard(card: Layer2CardInstance | null | undefined): boolean {
  if (!card || !isAdvanceAsFarAsPossible(card)) return false;
  const hooks = card.hooks as Record<string, any> | null | undefined;
  if (hooks && typeof hooks.afterInteractiveMove === 'function') return true;
  const text = (card as Record<string, any>).text;
  return typeof text === 'string' && /Pull\s+any\s+number[^\n]*?\+1\s*POW/i.test(text);
}

/**
 * Exact simulation of Engine.advanceAsFarAsPossible (allowPass = true) on the 0..8 arena.
 */
export function computeAdvanceAsFarLanding(
  attackerPos: number,
  defenderPos: number,
): { landedPos: number; landedDist: number; sideSwapped: boolean } {
  if (attackerPos === defenderPos) {
    return { landedPos: attackerPos, landedDist: 0, sideSwapped: false };
  }
  const step = defenderPos > attackerPos ? 1 : -1;
  let pos = attackerPos;
  for (let i = 0; i < ARENA_BOARD_SIZE; i++) {
    let next = pos + step;
    if (next === defenderPos) next += step;
    if (next < 0 || next > ARENA_MAX_POS) break;
    pos = next;
  }
  const sideSwapped = (attackerPos < defenderPos) !== (pos < defenderPos);
  return { landedPos: pos, landedDist: Math.abs(pos - defenderPos), sideSwapped };
}

/**
 * Exact simulation of Advance-as-far-as-possible followed by Pull-any-number (pushToward, allowPass = true).
 */
export function computeAdvanceAsFarPullDistance(
  attackerPos: number,
  defenderPos: number,
): { landedPos: number; pulledPos: number; actualMoved: number; sideSwapped: boolean } {
  const { landedPos, sideSwapped } = computeAdvanceAsFarLanding(attackerPos, defenderPos);
  if (landedPos === defenderPos) {
    return { landedPos, pulledPos: defenderPos, actualMoved: 0, sideSwapped };
  }
  const toward = defenderPos > landedPos ? -1 : 1;
  let oPos = defenderPos;
  for (let i = 0; i < ARENA_MAX_POS; i++) {
    let next = oPos + toward;
    if (next === landedPos) next += toward;
    if (next < 0 || next > ARENA_MAX_POS) break;
    oPos = next;
  }
  return {
    landedPos,
    pulledPos: oPos,
    actualMoved: Math.abs(oPos - defenderPos),
    sideSwapped,
  };
}

interface BeforeReachSpec {
  readonly kind: 'none' | 'advance' | 'close' | 'pull' | 'retreat';
  readonly amount: number;
  readonly minAmount: number;
  readonly upTo: boolean;
  readonly asFar: boolean;
  readonly thenClose: number;
  readonly onlyWhenHit: boolean;
  readonly onlyAtEdge: boolean;
  readonly onlyWhenInitiating: boolean;
  readonly missOnSideSwap: boolean;
  readonly minGaugeForMove: number;
  readonly perGaugeSpendMax: number;
  readonly perGaugeAmount: number;
}

const NO_BEFORE_REACH_SPEC: BeforeReachSpec = Object.freeze({
  kind: 'none',
  amount: 0,
  minAmount: 0,
  upTo: false,
  asFar: false,
  thenClose: 0,
  onlyWhenHit: false,
  onlyAtEdge: false,
  onlyWhenInitiating: false,
  missOnSideSwap: false,
  minGaugeForMove: 0,
  perGaugeSpendMax: 0,
  perGaugeAmount: 0,
});

const BEFORE_REACH_SPEC_CACHE = new WeakMap<object, BeforeReachSpec>();

const CRITICAL_BEFORE_REACH_CACHE = new WeakMap<object, BeforeReachSpec>();

function parseCriticalBeforeReachSpec(card: Layer2CardInstance): BeforeReachSpec {
  const cached = CRITICAL_BEFORE_REACH_CACHE.get(card);
  if (cached !== undefined) return cached;
  const critText = (card as Record<string, any>).criticalText;
  const critObj = (card as Record<string, any>).critical;
  if (!critObj || typeof critObj.before !== 'function' || typeof critText !== 'string') {
    CRITICAL_BEFORE_REACH_CACHE.set(card, NO_BEFORE_REACH_SPEC);
    return NO_BEFORE_REACH_SPEC;
  }
  const m = /Before:\s*(Close|Advance|Pull)\s+(?:up\s+to\s+(\d+)|(\d+))/i.exec(critText);
  if (!m) {
    CRITICAL_BEFORE_REACH_CACHE.set(card, NO_BEFORE_REACH_SPEC);
    return NO_BEFORE_REACH_SPEC;
  }
  const kind = m[1].toLowerCase() as 'close' | 'advance' | 'pull';
  const upTo = !!m[2];
  const amount = Math.min(ARENA_BOARD_SIZE, parseInt(m[2] || m[3], 10));
  const spec: BeforeReachSpec = {
    ...NO_BEFORE_REACH_SPEC,
    kind,
    amount,
    minAmount: upTo ? 0 : amount,
    upTo,
  };
  CRITICAL_BEFORE_REACH_CACHE.set(card, spec);
  return spec;
}

function effectiveGaugeCostForCard(
  card: Layer2CardInstance,
  player: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
): number {
  if (!card || (card.type !== 'ultra' && !card.isFatality && card.type !== 'fatality')) return 0;
  if (charDef && typeof charDef.gaugeCostsFree === 'function' && charDef.gaugeCostsFree(player)) return 0;
  if (charDef && typeof charDef.ultraCostAdjust === 'function' && card.type === 'ultra') {
    const adj = charDef.ultraCostAdjust(player, card);
    if (adj != null) return Math.max(0, Number(adj) || 0);
  }
  if ((card as Record<string, any>).freeIfEmptyHand && Array.isArray(player.hand)) {
    const inHand = player.hand.some((c) => c === card || (card.uid != null && c.uid === card.uid));
    const rem = player.hand.length - (inHand ? ((card as Record<string, any>).isEX ? 2 : 1) : 0);
    if (rem <= 0) return 0;
  }
  return card.gaugeCost || 0;
}

function parseCardBeforeReachSpec(card: Layer2CardInstance): BeforeReachSpec {
  const cached = BEFORE_REACH_SPEC_CACHE.get(card);
  if (cached !== undefined) return cached;
  const empty = NO_BEFORE_REACH_SPEC;
  const hooks = card.hooks as Record<string, any> | null | undefined;
  if (hooks && hooks.beforeGaugeSpend && typeof hooks.beforeGaugeSpend === 'object') {
    const bgs = hooks.beforeGaugeSpend as Record<string, any>;
    const maxSpend = Math.max(0, Number(bgs.max) || 0);
    const perGauge = Math.max(1, Number(bgs.perGauge) || 1);
    const rawEff = String(bgs.effect || 'pull').toLowerCase();
    const kind = (rawEff === 'close' || rawEff === 'advance' ? rawEff : 'pull') as 'pull' | 'close' | 'advance';
    if (maxSpend > 0) {
      const spec: BeforeReachSpec = {
        ...empty,
        kind,
        amount: maxSpend * perGauge,
        upTo: true,
        perGaugeSpendMax: maxSpend,
        perGaugeAmount: perGauge,
      };
      BEFORE_REACH_SPEC_CACHE.set(card, spec);
      return spec;
    }
  }
  const text = (card as Record<string, any>).text;
  if (typeof text !== 'string' || !text.includes('Before:')) {
    BEFORE_REACH_SPEC_CACHE.set(card, empty);
    return empty;
  }

  // Extract the Before: sentence slice
  const beforeMatch = /Before:\s*([^\n]+)/i.exec(text);
  const clause = beforeMatch ? beforeMatch[1] : text;
  const firstSentence = clause.split('.')[0] || clause;

  // Only treat as hit-gated if "If you were hit" starts the Before clause
  // (preserves unconditional movement in e.g. Anji's "Before: Close 2. If you were hit, +2 POW.").
  const onlyWhenHit = /^\s*If\s+you\s+were\s+hit\b/i.test(firstSentence);
  const onlyAtEdge = /^\s*If\s+you\s+are\s+at\s+the\s+edge(?:\s+of\s+the\s+arena)?\b/i.test(firstSentence);
  const onlyWhenInitiating = /^\s*If\s+you\s+initiated\b/i.test(firstSentence);
  const missOnSideSwap = /If\s+you\s+(?:Advanced|moved)\s+past\s+the\s+opponent[^.]*,?\s*this\s+attack\s+does\s+not\s+hit/i.test(text);

  const farMatch = /(?:You\s+may\s+)?Advance\s+as\s+far\s+as\s+possible(?:,\s*then\s+Close\s+(\d+))?/i.exec(clause);
  if (farMatch) {
    const thenClose = farMatch[1] ? parseInt(farMatch[1], 10) : 0;
    const spec: BeforeReachSpec = { ...empty, kind: 'advance', amount: ARENA_BOARD_SIZE, upTo: false, asFar: true, thenClose, onlyWhenHit, onlyAtEdge, onlyWhenInitiating, missOnSideSwap };
    BEFORE_REACH_SPEC_CACHE.set(card, spec);
    return spec;
  }

  const hasExecutableBefore = !!(card.before || (hooks && (typeof hooks.before === 'function' || hooks.beforeInteractiveMove || hooks.optionalRetreat || hooks.beforeGaugeSpend)));

  // "Spend up to [K] to Pull/Close N (for each|per) Gauge spent" — only credit when actually implemented
  const spendPerGauge = /Spend\s+up\s+to\s+\[(\d+)\]\s+to\s+(Pull|Close|Advance)\s+(\d+)\s+(?:for\s+each|per)/i.exec(firstSentence);
  if (spendPerGauge) {
    if (!hasExecutableBefore) {
      BEFORE_REACH_SPEC_CACHE.set(card, empty);
      return empty;
    }
    const k = parseInt(spendPerGauge[1], 10);
    const kind = spendPerGauge[2].toLowerCase() as 'pull' | 'close' | 'advance';
    const per = parseInt(spendPerGauge[3], 10);
    const spec: BeforeReachSpec = {
      ...empty,
      kind,
      amount: k * per,
      upTo: true,
      onlyWhenHit,
      onlyAtEdge,
      onlyWhenInitiating,
      missOnSideSwap,
      perGaugeSpendMax: k,
      perGaugeAmount: per,
    };
    BEFORE_REACH_SPEC_CACHE.set(card, spec);
    return spec;
  }

  // Deferred scaling Gauge spend with no before hook (e.g., "Before: Spend up to [4]. For each Gauge spent, +1 POW and Advance 3.")
  if (/^\s*Spend\s+up\s+to\s+\[\d+\]/i.test(firstSentence) && !hasExecutableBefore) {
    BEFORE_REACH_SPEC_CACHE.set(card, empty);
    return empty;
  }

  // "You must spend [K] if able. If you do, Close/Advance/Pull N"
  const mustSpend = /must\s+spend\s+\[(\d+)\]\s+if\s+able\.\s*If\s+you\s+do,\s*(Close|Advance|Pull)\s+(?:up\s+to\s+(\d+)|(\d+)(?:\s+or\s+|\s*[-–]\s*)(\d+)|(\d+))/i.exec(clause);
  if (mustSpend) {
    const minG = parseInt(mustSpend[1], 10);
    const kind = mustSpend[2].toLowerCase() as 'close' | 'advance' | 'pull';
    const upTo = !!mustSpend[3] || !!(mustSpend[4] && mustSpend[5]);
    const amt = mustSpend[3]
      ? parseInt(mustSpend[3], 10)
      : mustSpend[4] && mustSpend[5]
        ? Math.max(parseInt(mustSpend[4], 10), parseInt(mustSpend[5], 10))
        : parseInt(mustSpend[6], 10);
    const minAmount = mustSpend[4] && mustSpend[5] && !mustSpend[3]
      ? Math.min(parseInt(mustSpend[4], 10), parseInt(mustSpend[5], 10))
      : upTo ? 0 : Math.min(ARENA_BOARD_SIZE, amt);
    const spec: BeforeReachSpec = {
      ...empty,
      kind,
      amount: Math.min(ARENA_BOARD_SIZE, amt),
      minAmount,
      upTo,
      onlyWhenHit,
      onlyAtEdge,
      onlyWhenInitiating,
      missOnSideSwap,
      minGaugeForMove: minG,
    };
    BEFORE_REACH_SPEC_CACHE.set(card, spec);
    return spec;
  }

  // "Before: Advance or Retreat N" — align with actual hook.before when only Advance is implemented (e.g., Faust Mix Mix Mix)
  const advOrRet = /Advance\s+(?:(\d+)\s+)?or\s+Retreat\s+(\d+)/i.exec(firstSentence);
  if (advOrRet && !(hooks && hooks.beforeInteractiveMove)) {
    const amt = Math.max(advOrRet[1] ? parseInt(advOrRet[1], 10) : 0, parseInt(advOrRet[2], 10));
    const hookSrc = hooks && typeof hooks.before === 'function' ? String(hooks.before) : '';
    const onlyAdv = /advanceSelf/.test(hookSrc) && !/retreatSelf/.test(hookSrc);
    const upTo = /you\s+may/i.test(firstSentence);
    const spec: BeforeReachSpec = {
      ...empty,
      kind: onlyAdv ? 'advance' : 'retreat',
      amount: Math.min(ARENA_BOARD_SIZE, amt),
      minAmount: upTo ? 0 : Math.min(ARENA_BOARD_SIZE, amt),
      upTo,
      onlyWhenHit,
      onlyAtEdge,
      onlyWhenInitiating,
      missOnSideSwap,
    };
    BEFORE_REACH_SPEC_CACHE.set(card, spec);
    return spec;
  }

  // Standard "[You may] Advance/Close/Pull/Retreat (up to N | X or Y | X-Y | N)"
  const mv = /(You\s+may\s+)?(Advance|Close|Pull|Retreat)\s+(?:up\s+to\s+(\d+)|(\d+)(?:\s+or\s+|\s*[-–]\s*)(\d+)|(\d+))/i.exec(firstSentence);
  if (mv) {
    const isMay = !!mv[1];
    const kind = mv[2].toLowerCase() as 'advance' | 'close' | 'pull' | 'retreat';
    const isChoice = !!(mv[4] && mv[5]);
    const upTo = isMay || !!mv[3] || isChoice;
    const amt = mv[3]
      ? parseInt(mv[3], 10)
      : isChoice
        ? Math.max(parseInt(mv[4], 10), parseInt(mv[5], 10))
        : parseInt(mv[6], 10);
    const minAmount = !isMay && isChoice
      ? Math.min(parseInt(mv[4], 10), parseInt(mv[5], 10))
      : upTo ? 0 : Math.min(ARENA_BOARD_SIZE, amt);
    const spec: BeforeReachSpec = {
      ...empty,
      kind,
      amount: Math.min(ARENA_BOARD_SIZE, amt),
      minAmount,
      upTo,
      onlyWhenHit,
      onlyAtEdge,
      onlyWhenInitiating,
      missOnSideSwap,
    };
    BEFORE_REACH_SPEC_CACHE.set(card, spec);
    return spec;
  }

  BEFORE_REACH_SPEC_CACHE.set(card, empty);
  return empty;
}

export function getCardBeforeMoveAmount(card: Layer2CardInstance): number {
  const cached = BEFORE_MOVE_CACHE.get(card);
  if (cached !== undefined) return cached;
  const spec = parseCardBeforeReachSpec(card);
  let amt = 0;
  if (!spec.onlyWhenHit && !spec.onlyAtEdge && (spec.kind === 'advance' || spec.kind === 'close' || spec.kind === 'pull')) {
    amt = spec.amount;
  }
  BEFORE_MOVE_CACHE.set(card, amt);
  return amt;
}

function applyCharSelfMoveCap(
  charDef: Record<string, any> | undefined,
  player: Layer2EnginePlayer,
  steps: number,
): number {
  if (!charDef || typeof charDef.selfMoveCap !== 'function' || steps <= 0) return steps;
  try {
    const cap = charDef.selfMoveCap(player);
    if (cap != null && steps >= cap.threshold) return Number(cap.instead) || 0;
  } catch {
    // Ignore caps requiring extra runtime state
  }
  return steps;
}

function computeWhirlwindAdjustedMove(
  playerPos: number,
  oppPos: number,
  whirlwindPos: number,
  amt: number,
  allowPass: boolean,
): number {
  if (amt <= 0) return amt;
  const step = oppPos > playerPos ? 1 : -1;
  let p = playerPos;
  let entered = false;
  for (let i = 0; i < amt; i++) {
    const prev = p;
    let next = p + step;
    if (next === oppPos) {
      if (allowPass) next += step;
      else break;
    }
    if (next < 0 || next > ARENA_MAX_POS) break;
    p = next;
    if (p === whirlwindPos || (prev < whirlwindPos && whirlwindPos < p) || (p < whirlwindPos && whirlwindPos < prev)) {
      entered = true;
    }
  }
  return entered ? amt + 1 : amt;
}

const _charInitBeforeAdvCache = new Map<string, number>();

function getCharInitiatingBeforeAdvance(
  charDef: Record<string, any> | undefined,
  exceeded: boolean,
): number {
  if (!charDef || typeof charDef.attackBeforeHook !== 'function') return 0;
  const charKey = String(charDef.key || '');
  const cacheKey = `${charKey}|${exceeded ? 1 : 0}`;
  const hit = _charInitBeforeAdvCache.get(cacheKey);
  if (hit !== undefined) return hit;

  let adv = 0;
  const dummyAtt = { id: 'p1', pos: 0, exceeded: !!exceeded, strikeState: {}, boostsInPlay: [] };
  const dummyDef = { id: 'p2', pos: 8, exceeded: false, strikeState: {}, boostsInPlay: [] };
  const dummyEngine = {
    advanceSelf(_a: any, _d: any, n: number) { adv += Number(n) || 0; },
    closeSelf() {},
    retreatSelf() {},
    pushAway() {},
    pullTowardWithoutPassing() {},
    range: () => 8,
    logMsg() {},
  };
  try {
    charDef.attackBeforeHook(
      { engine: dummyEngine, attacker: dummyAtt, defender: dummyDef, attStats: {}, defStats: {} },
      { initiator: true, fromWildSwing: false },
    );
  } catch {
    adv = 0;
  }
  if (charKey) _charInitBeforeAdvCache.set(cacheKey, adv);
  return adv;
}

function stepAdvanceTowardPos(
  startP: number,
  oppP: number,
  amt: number,
  oppBlocksPassThrough: boolean,
): number {
  const dir = oppP > startP ? 1 : -1;
  let p = startP;
  for (let i = 0; i < amt; i++) {
    let next = p + dir;
    if (next === oppP) {
      if (oppBlocksPassThrough) break;
      next += dir;
    }
    if (next < 0 || next > ARENA_MAX_POS) break;
    p = next;
  }
  return p;
}

function stepAdvanceDistOnlyVal(curD: number, amt: number, oppBlocksPassThrough: boolean): number {
  return amt < curD ? curD - amt : (oppBlocksPassThrough ? 1 : Math.min(ARENA_MAX_POS, Math.max(1, amt - curD + 1)));
}

function canCardReachCore(
  card: Layer2CardInstance,
  dist: number,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
  boostRangeMaxBonus?: number,
  isInitiating = false,
  boostRangeMinBonus?: number,
  allowWindBurn = true,
  forceFreeCrit = false,
  postBeforePull = 0,
  skipBoostInteractiveMove = false,
  overridePlayerPos?: number,
  overrideOppPos?: number,
  overrideDist?: number,
): boolean {
  const hasSideSwapIncludeCard = !!(card && (card as Record<string, any>).rangeIncludeIfSideSwapped);
  if (!card || (!card.range && !hasSideSwapIncludeCard) || card.alwaysMiss) return false;
  if ((card as Record<string, any>).noHitWithoutContinuousBoost && player.boostsInPlay.length === 0) {
    return false;
  }
  const cardText = (card as Record<string, any>).text;
  const movesEddieToSelf = typeof cardText === 'string' && cardText.includes('place Eddie in your space');
  let effDist = overrideDist !== undefined ? overrideDist : dist;
  let effPlayerPos = overridePlayerPos !== undefined ? overridePlayerPos : player.pos;
  const skipCharInitAdv = overridePlayerPos !== undefined;
  const charInitAdv = !skipCharInitAdv && isInitiating ? getCharInitiatingBeforeAdvance(charDef, !!player.exceeded) : 0;
  const hasPosForCharAdv =
    charInitAdv > 0 &&
    typeof player.pos === 'number' &&
    typeof opponent.pos === 'number' &&
    Math.abs(player.pos - opponent.pos) === dist;
  if (charInitAdv > 0 && !(charDef && charDef.specialsRangeFromEddie && player.eddiePos != null && card.type !== 'normal' && !movesEddieToSelf)) {
    if (hasPosForCharAdv) {
      const step = opponent.pos > player.pos ? 1 : -1;
      let p = player.pos;
      for (let i = 0; i < charInitAdv; i++) {
        let next = p + step;
        if (next === opponent.pos) next += step;
        if (next < 0 || next > ARENA_MAX_POS) break;
        p = next;
      }
      effPlayerPos = p;
      effDist = Math.abs(effPlayerPos - opponent.pos);
    } else {
      effDist = charInitAdv < effDist ? effDist - charInitAdv : Math.min(ARENA_MAX_POS, Math.max(1, charInitAdv - effDist + 1));
    }
  }
  if (charDef && charDef.specialsRangeFromEddie && player.eddiePos != null && card.type !== 'normal' && !movesEddieToSelf) {
    effDist = Math.abs((player.eddiePos as number) - opponent.pos);
  }
  // Mutually exclusive Wind-Enhanced vs. Tailwind:
  // Burning Whirlwind on Reveal grants free Critical (if card has one) and removes Whirlwind so Tailwind
  // does not fire during Before:. Keeping Whirlwind preserves Tailwind for Before: movement but does not
  // grant free Critical.
  const wwAhead = !!(
    charDef &&
    charDef.isStreetFighter &&
    charDef.usesWhirlwind &&
    (player as Record<string, any>).whirlwindPos != null &&
    Math.abs(Number((player as Record<string, any>).whirlwindPos) - opponent.pos) < Math.abs(effPlayerPos - opponent.pos) &&
    ((opponent.pos > effPlayerPos && Number((player as Record<string, any>).whirlwindPos) >= effPlayerPos) ||
      (opponent.pos < effPlayerPos && Number((player as Record<string, any>).whirlwindPos) <= effPlayerPos))
  );
  if (allowWindBurn && wwAhead) {
    if (
      canCardReachCore(
        card,
        dist,
        player,
        opponent,
        charDef,
        boostRangeMaxBonus,
        isInitiating,
        boostRangeMinBonus,
        false,
        false,
        postBeforePull,
      )
    ) {
      return true;
    }
    const burnedPlayer = { ...player, whirlwindPos: null } as Layer2EnginePlayer;
    return canCardReachCore(
      card,
      dist,
      burnedPlayer,
      opponent,
      charDef,
      boostRangeMaxBonus,
      isInitiating,
      boostRangeMinBonus,
      false,
      true,
      postBeforePull,
    );
  }
  let minR = card.range ? card.range[0] : 99;
  let maxR = card.range ? card.range[1] : -1;
  if (boostRangeMinBonus !== undefined) {
    minR += boostRangeMinBonus;
  } else {
    for (let i = 0; i < player.boostsInPlay.length; i++) {
      const bb = player.boostsInPlay[i] && player.boostsInPlay[i].card && player.boostsInPlay[i].card.boost;
      if (bb && bb.rangeMinBonus) minR += bb.rangeMinBonus;
    }
  }
  if (boostRangeMaxBonus !== undefined) {
    maxR += boostRangeMaxBonus;
  } else {
    for (let i = 0; i < player.boostsInPlay.length; i++) {
      const bb = player.boostsInPlay[i] && player.boostsInPlay[i].card && player.boostsInPlay[i].card.boost;
      if (bb && bb.rangeMaxBonus) maxR += bb.rangeMaxBonus;
    }
  }
  if (card.type === 'normal' && charDef && charDef.normalsRangeMinBonus) {
    minR += charDef.normalsRangeMinBonus(player) || 0;
  }
  minR = Math.max(card.range && card.range[0] === 0 ? 0 : 1, minR);
  if (card.type === 'normal' && charDef && charDef.normalsRangeBonus) {
    maxR += charDef.normalsRangeBonus(player) || 0;
  }
  if (charDef && charDef.attackRangeBonus) {
    maxR += charDef.attackRangeBonus(player, card) || 0;
  }
  const cardFuha = (card as Record<string, any>).fuha as Record<string, any> | undefined;
  if (
    cardFuha &&
    cardFuha.rangeMaxBonus &&
    charDef &&
    charDef.hasFuha &&
    (player.exceeded || (Array.isArray(player.fuhaCards) && player.fuhaCards.length > 0))
  ) {
    maxR += Number(cardFuha.rangeMaxBonus) || 0;
  }
  const hooks = card.hooks as Record<string, any> | null | undefined;
  if (isInitiating && hooks && typeof hooks.rangeMaxBonusIfInitiating === 'number') {
    maxR += hooks.rangeMaxBonusIfInitiating;
  }
  if (hooks && typeof hooks.dynamicRangeMaxBonus === 'function') {
    maxR += hooks.dynamicRangeMaxBonus(player, opponent, null, true) || 0;
  }
  if (hooks && hooks.beforeOptionalKunaiSpend && hooks.beforeOptionalKunaiSpend.rangeMaxPer) {
    const kunaiAvail = Number((player as Record<string, any>).kunai) || 0;
    if (kunaiAvail > 0) {
      const kMax = Math.min(Number(hooks.beforeOptionalKunaiSpend.max) || 2, kunaiAvail);
      maxR += kMax * (Number(hooks.beforeOptionalKunaiSpend.rangeMaxPer) || 0);
    }
  }
  const rawSpec = parseCardBeforeReachSpec(card);
  const selfAtEdge = effPlayerPos === 0 || effPlayerPos === ARENA_MAX_POS;
  const spec = (rawSpec.onlyAtEdge && !selfAtEdge) || (rawSpec.onlyWhenInitiating && !isInitiating)
    ? NO_BEFORE_REACH_SPEC
    : rawSpec;
  let extraBoostAdvance = 0;
  let extraBoostClose = 0;
  let extraBoostRetreat = 0;
  let extraBoostPull = 0;
  let boostInteractiveMove: Record<string, any> | null = null;
  let sharedBeforeAdv = 0;
  let discardablePosMinBonus = 0;
  let discardablePairedMaxBonus = 0;
  let oppMoveImmune = false;
  let oppBlocksPassThrough = false;
  if (opponent && Array.isArray(opponent.boostsInPlay) && opponent.boostsInPlay.length > 0) {
    for (let i = 0; i < opponent.boostsInPlay.length; i++) {
      const ob = opponent.boostsInPlay[i] && opponent.boostsInPlay[i].card && opponent.boostsInPlay[i].card.boost;
      if (!ob) continue;
      if (ob.movementImmune) oppMoveImmune = true;
      if (ob.blocksOpponentPassThrough) oppBlocksPassThrough = true;
      if (ob.sharedBeforeAdvance) sharedBeforeAdv += Number(ob.sharedBeforeAdvance) || 0;
    }
  }
  for (let i = 0; i < player.boostsInPlay.length; i++) {
    const bb = player.boostsInPlay[i] && player.boostsInPlay[i].card && player.boostsInPlay[i].card.boost;
    if (!bb) continue;
    if (bb.rangeMinBonus && bb.rangeMinBonus > discardablePosMinBonus) {
      discardablePosMinBonus = bb.rangeMinBonus;
      discardablePairedMaxBonus = bb.rangeMaxBonus && bb.rangeMaxBonus > 0 ? bb.rangeMaxBonus : 0;
    }
    if (card.type === 'normal' && bb.grantsNormalsBeforeAdvance) {
      extraBoostAdvance += Number(bb.grantsNormalsBeforeAdvance) || 0;
    }
    if (bb.grantsBeforeAdvance) extraBoostAdvance += Number(bb.grantsBeforeAdvance) || 0;
    if (bb.grantsBeforeAdvanceIfAtEdge && selfAtEdge) extraBoostAdvance += Number(bb.grantsBeforeAdvanceIfAtEdge) || 0;
    if (bb.wallJumpEdgeBonus && selfAtEdge) extraBoostAdvance += 2;
    if (bb.grantsBeforeClose) extraBoostClose += Number(bb.grantsBeforeClose) || 0;
    if (bb.grantsBeforeCloseWithBonus && typeof bb.grantsBeforeCloseWithBonus === 'object') {
      extraBoostClose += Number((bb.grantsBeforeCloseWithBonus as Record<string, any>).amount) || 0;
    }
    if (bb.grantsBeforePull && !oppMoveImmune) extraBoostPull += Number(bb.grantsBeforePull) || 0;
    if (bb.grantsBeforeRetreat) extraBoostRetreat += Number(bb.grantsBeforeRetreat) || 0;
    if (bb.grantsBeforeInteractiveMove && (bb.grantsBeforeInteractiveMove as Record<string, any>).kind === 'advance_or_retreat') {
      boostInteractiveMove = bb.grantsBeforeInteractiveMove as Record<string, any>;
    }
    if (bb.sharedBeforeAdvance) sharedBeforeAdv += Number(bb.sharedBeforeAdvance) || 0;
  }
  const hasPosBeforeBoostMoves =
    typeof effPlayerPos === 'number' &&
    typeof (overrideOppPos !== undefined ? overrideOppPos : opponent.pos) === 'number' &&
    Math.abs(effPlayerPos - (overrideOppPos !== undefined ? overrideOppPos : opponent.pos)) === effDist;
  let effOppPos = overrideOppPos !== undefined ? overrideOppPos : opponent.pos;
  // Engine runs continuous boost grantsBeforeRetreat / grantsBeforePull BEFORE grantsBeforeInteractiveMove & sharedBeforeAdvance
  if (!skipBoostInteractiveMove) {
    if (extraBoostRetreat > 0) {
      const cappedRet = applyCharSelfMoveCap(charDef, player, extraBoostRetreat);
      if (hasPosBeforeBoostMoves) {
        const retStep = effOppPos > effPlayerPos ? -1 : 1;
        effPlayerPos = Math.max(0, Math.min(ARENA_MAX_POS, effPlayerPos + retStep * cappedRet));
        effDist = Math.abs(effPlayerPos - effOppPos);
      } else {
        effDist = Math.min(ARENA_MAX_POS, effDist + cappedRet);
      }
    }
    if (extraBoostPull > 0 && effDist > 1) {
      if (hasPosBeforeBoostMoves) {
        const pullStep = effOppPos > effPlayerPos ? -1 : 1;
        const maxPull = Math.min(extraBoostPull, effDist - 1);
        effOppPos += pullStep * maxPull;
        effDist = Math.abs(effPlayerPos - effOppPos);
      } else {
        effDist = Math.max(1, effDist - extraBoostPull);
      }
    }
    if (boostInteractiveMove) {
      const cappedAmt = applyCharSelfMoveCap(charDef, player, Number(boostInteractiveMove.amount) || 2);
      const isOptional = boostInteractiveMove.optional !== false;
      if (cappedAmt > 0) {
        if (hasPosBeforeBoostMoves) {
          const advPos = stepAdvanceTowardPos(effPlayerPos, effOppPos, cappedAmt, oppBlocksPassThrough);
          const retDir = effOppPos > effPlayerPos ? -1 : 1;
          const retPos = Math.max(0, Math.min(ARENA_MAX_POS, effPlayerPos + retDir * cappedAmt));
          let testedAny = false;
          if (isOptional) {
            testedAny = true;
            if (canCardReachCore(card, dist, player, opponent, charDef, boostRangeMaxBonus, isInitiating, boostRangeMinBonus, allowWindBurn, forceFreeCrit, postBeforePull, true, effPlayerPos, effOppPos, effDist)) return true;
          }
          if (advPos !== effPlayerPos) {
            testedAny = true;
            if (canCardReachCore(card, dist, player, opponent, charDef, boostRangeMaxBonus, isInitiating, boostRangeMinBonus, allowWindBurn, forceFreeCrit, postBeforePull, true, advPos, effOppPos, Math.abs(advPos - effOppPos))) return true;
          }
          if (retPos !== effPlayerPos && retPos !== advPos) {
            testedAny = true;
            if (canCardReachCore(card, dist, player, opponent, charDef, boostRangeMaxBonus, isInitiating, boostRangeMinBonus, allowWindBurn, forceFreeCrit, postBeforePull, true, retPos, effOppPos, Math.abs(retPos - effOppPos))) return true;
          }
          if (testedAny) return false;
        } else {
          if (isOptional && canCardReachCore(card, dist, player, opponent, charDef, boostRangeMaxBonus, isInitiating, boostRangeMinBonus, allowWindBurn, forceFreeCrit, postBeforePull, true, undefined, undefined, effDist)) return true;
          if (canCardReachCore(card, dist, player, opponent, charDef, boostRangeMaxBonus, isInitiating, boostRangeMinBonus, allowWindBurn, forceFreeCrit, postBeforePull, true, undefined, undefined, stepAdvanceDistOnlyVal(effDist, cappedAmt, oppBlocksPassThrough))) return true;
          return canCardReachCore(card, dist, player, opponent, charDef, boostRangeMaxBonus, isInitiating, boostRangeMinBonus, allowWindBurn, forceFreeCrit, postBeforePull, true, undefined, undefined, Math.min(ARENA_MAX_POS, effDist + cappedAmt));
        }
      }
    }
  }
  if (sharedBeforeAdv > 0) {
    const cappedShared = applyCharSelfMoveCap(charDef, player, sharedBeforeAdv);
    if (hasPosBeforeBoostMoves) {
      effPlayerPos = stepAdvanceTowardPos(effPlayerPos, effOppPos, cappedShared, oppBlocksPassThrough);
      effDist = Math.abs(effPlayerPos - effOppPos);
    } else {
      effDist = stepAdvanceDistOnlyVal(effDist, cappedShared, oppBlocksPassThrough);
    }
  }

  const canDiscardBlockingMinBoost = !!(
    boostRangeMinBonus === undefined &&
    hooks &&
    hooks.beforeOptionalDiscardOwnBoost &&
    discardablePosMinBonus > 0
  );
  const altMinR = canDiscardBlockingMinBoost
    ? Math.max(card.range && card.range[0] === 0 ? 0 : 1, minR - discardablePosMinBonus)
    : minR;
  const altMaxR = canDiscardBlockingMinBoost
    ? Math.max(altMinR, maxR - discardablePairedMaxBonus)
    : maxR;
  const availGauge = Array.isArray(player.gauge) ? player.gauge.length : 0;
  const effCardCost = effectiveGaugeCostForCard(card, player, charDef);
  const gaugeIsFree = !!(charDef && typeof charDef.gaugeCostsFree === 'function' && charDef.gaugeCostsFree(player));
  let baseMoveAmt = 0;
  if (!spec.onlyWhenHit) {
    if (spec.kind === 'advance' || spec.kind === 'close' || spec.kind === 'pull') {
      if (spec.perGaugeSpendMax > 0) {
        const spareGauge = Math.max(0, availGauge - effCardCost);
        baseMoveAmt = Math.min(spec.perGaugeSpendMax, spareGauge) * spec.perGaugeAmount;
      } else if (spec.minGaugeForMove > 0) {
        baseMoveAmt = gaugeIsFree || availGauge >= effCardCost + spec.minGaugeForMove ? spec.amount : 0;
      } else {
        baseMoveAmt = spec.amount;
      }
    }
  }
  let critMoveAmt = 0;
  let critMinR = minR;
  let critMaxR = maxR;
  let hasCritRangeShift = false;
  if (charDef && charDef.isStreetFighter) {
    const hasFreeCrit =
      forceFreeCrit ||
      player.boostsInPlay.some((be) => be && be.card && be.card.boost && be.card.boost.forcesFreeCritical) ||
      !!(charDef.freeCriticalMinRange && player.exceeded && dist >= Number(charDef.freeCriticalMinRange));
    if (hasFreeCrit || availGauge >= effCardCost + 1) {
      const critObj = (card as Record<string, any>).critical as Record<string, any> | undefined;
      if (critObj && (critObj.rangeMinBonus || critObj.rangeMaxBonus)) {
        critMinR = Math.max(card.range && card.range[0] === 0 ? 0 : 1, minR + (Number(critObj.rangeMinBonus) || 0));
        critMaxR = maxR + (Number(critObj.rangeMaxBonus) || 0);
        hasCritRangeShift = true;
      }
      const critSpec = parseCriticalBeforeReachSpec(card);
      if (critSpec.kind === 'close' || critSpec.kind === 'advance' || critSpec.kind === 'pull') {
        critMoveAmt = critSpec.amount;
      }
    }
  }
  const hasRangeBoost =
    (boostRangeMaxBonus !== undefined && boostRangeMaxBonus > 0) ||
    (boostRangeMinBonus !== undefined && boostRangeMinBonus !== 0) ||
    player.boostsInPlay.some((be) => {
      const bb = be && be.card && be.card.boost;
      return !!(bb && (bb.rangeMaxBonus || bb.rangeMinBonus));
    });
  const rangeExclude =
    !hasRangeBoost && Array.isArray((card as Record<string, any>).rangeExclude)
      ? ((card as Record<string, any>).rangeExclude as number[])
      : null;
  const checkOppBoostImm = (postD: number): boolean => {
    if (!opponent || !Array.isArray(opponent.boostsInPlay) || opponent.boostsInPlay.length === 0) return false;
    for (let i = 0; i < opponent.boostsInPlay.length; i++) {
      const ob = opponent.boostsInPlay[i] && opponent.boostsInPlay[i].card && opponent.boostsInPlay[i].card.boost;
      const imm = ob && (ob as Record<string, any>).rangeImmuneRanges;
      if (Array.isArray(imm) && imm.includes(postD)) return true;
    }
    return false;
  };
  const matchesRangeBand = (d: number, loB: number, hiB: number): boolean => {
    if (d >= loB && d <= hiB && !(rangeExclude && rangeExclude.includes(d)) && !checkOppBoostImm(d)) return true;
    if (canDiscardBlockingMinBoost && d >= altMinR && d <= altMaxR && !checkOppBoostImm(d)) return true;
    if (postBeforePull > 0 && !oppMoveImmune && d > 1) {
      const pulledD = Math.max(1, d - postBeforePull);
      if (pulledD >= loB && pulledD <= hiB && !(rangeExclude && rangeExclude.includes(pulledD)) && !checkOppBoostImm(pulledD)) return true;
      if (canDiscardBlockingMinBoost && pulledD >= altMinR && pulledD <= altMaxR && !checkOppBoostImm(pulledD)) return true;
    }
    return false;
  };
  const matchesAnyBand = (d: number): boolean =>
    matchesRangeBand(d, minR, maxR) || (hasCritRangeShift && matchesRangeBand(d, critMinR, critMaxR));
  let moveAmt = baseMoveAmt + extraBoostAdvance + extraBoostClose;
  const bim = hooks && (hooks.beforeInteractiveMove as Record<string, any> | undefined);
  if (hasCritRangeShift && spec.kind === 'none' && extraBoostAdvance === 0 && extraBoostClose === 0 && extraBoostRetreat === 0 && !bim) {
    if (matchesAnyBand(effDist)) return true;
  }
  if (critMoveAmt > 0 && spec.kind === 'none' && extraBoostAdvance === 0 && extraBoostClose === 0 && extraBoostRetreat === 0 && !bim) {
    const critSpec = parseCriticalBeforeReachSpec(card);
    for (let a = 0; a <= critMoveAmt; a++) {
      const postD = critSpec.kind === 'advance'
        ? (a < effDist ? effDist - a : Math.max(1, 1 + a - effDist))
        : Math.max(1, effDist - a);
      if (matchesAnyBand(postD)) return true;
    }
  }
  if (hasCritRangeShift) {
    minR = Math.min(minR, critMinR);
    maxR = Math.max(maxR, critMaxR);
  }
  moveAmt += critMoveAmt;
  const sideSwapPassThrough = !!(charDef && charDef.sideSwapRangeInclude && moveAmt > effDist);

  if (bim && bim.kind === 'teleport') {
    const maxDist = Number(bim.maxDist) || 0;
    if (hasPosBeforeBoostMoves) {
      for (let sp = 0; sp <= ARENA_MAX_POS; sp++) {
        if (sp === effOppPos) continue;
        if (Math.abs(sp - effPlayerPos) > maxDist) continue;
        const landedDist = Math.abs(sp - effOppPos);
        if (matchesRangeBand(landedDist, minR, maxR)) return true;
      }
      return false;
    }
    for (let delta = -maxDist; delta <= maxDist; delta++) {
      const relPos = effDist + delta;
      if (relPos === 0) continue;
      const landedDist = Math.abs(relPos);
      if (landedDist >= 1 && landedDist <= ARENA_MAX_POS && matchesRangeBand(landedDist, minR, maxR)) {
        return true;
      }
    }
    return false;
  } else if (bim && bim.kind === 'move_adjacent') {
    if (minR > 1 || maxR < 1) return false;
    return !checkOppBoostImm(1);
  } else if (bim && bim.kind === 'advance_or_retreat') {
    const amt = Number(bim.amount) || 2;
    const advDist = amt < effDist ? effDist - amt : amt - effDist + 1;
    const retDist = Math.min(ARENA_MAX_POS, effDist + amt);
    return matchesRangeBand(advDist, minR, maxR) || matchesRangeBand(retDist, minR, maxR);
  } else if (bim && (bim.kind === 'retreat' || bim.kind === 'self_retreat')) {
    const bMin = Number(bim.min) || 0;
    const bMax = Number(bim.max) || 2;
    const maxRetRoom = hasPosBeforeBoostMoves
      ? (effPlayerPos <= effOppPos ? effPlayerPos : ARENA_MAX_POS - effPlayerPos)
      : bMax;
    for (let a = bMin; a <= bMax; a++) {
      const cappedA = applyCharSelfMoveCap(charDef, player, a);
      const actualRet = Math.min(cappedA, maxRetRoom);
      const postD = Math.min(ARENA_MAX_POS, effDist + actualRet);
      if (matchesRangeBand(postD, minR, maxR)) return true;
    }
    return false;
  } else if (bim && bim.kind === 'push_or_pull') {
    const amt = Number(bim.amount) || 2;
    if (oppMoveImmune) {
      return matchesRangeBand(effDist, minR, maxR);
    }
    const pullDist = Math.max(1, effDist - amt);
    const pushDir = hasPosBeforeBoostMoves ? (effPlayerPos <= effOppPos ? 1 : -1) : 1;
    const maxPushEnd = hasPosBeforeBoostMoves ? Math.max(0, Math.min(ARENA_MAX_POS, effOppPos + pushDir * amt)) : Math.min(ARENA_MAX_POS, effDist + amt);
    const pushDist = hasPosBeforeBoostMoves ? Math.abs(maxPushEnd - effPlayerPos) : maxPushEnd;
    return matchesRangeBand(pullDist, minR, maxR) || matchesRangeBand(pushDist, minR, maxR);
  } else if (bim && (bim.kind === 'advance' || bim.kind === 'self_advance')) {
    const bMax = Number(bim.max) || 2;
    if (baseMoveAmt === 0) moveAmt += bMax;
  }

  if (spec.asFar && hasPosBeforeBoostMoves) {
    const { landedDist, sideSwapped } = computeAdvanceAsFarLanding(effPlayerPos, effOppPos);
    const finalDist = spec.thenClose > 0 ? Math.max(1, landedDist - spec.thenClose) : landedDist;
    const passiveHit = !!(charDef && charDef.sideSwapRangeInclude && sideSwapped);
    if (spec.missOnSideSwap && sideSwapped) return false;
    if (passiveHit) {
      const postPullD = postBeforePull > 0 && !oppMoveImmune && finalDist > 1 ? Math.max(1, finalDist - postBeforePull) : finalDist;
      return !checkOppBoostImm(finalDist) || (postPullD !== finalDist && !checkOppBoostImm(postPullD));
    }
    return matchesRangeBand(finalDist, minR, maxR);
  }

  if (spec.kind === 'retreat' && !spec.onlyWhenHit && extraBoostAdvance === 0 && extraBoostClose === 0 && !bim) {
    const startAmt = spec.minAmount;
    const maxRetRoom = hasPosBeforeBoostMoves
      ? (effPlayerPos <= effOppPos ? effPlayerPos : ARENA_MAX_POS - effPlayerPos)
      : spec.amount;
    for (let a = startAmt; a <= spec.amount; a++) {
      const cappedRet = applyCharSelfMoveCap(charDef, player, a);
      const actualRet = Math.min(cappedRet, maxRetRoom);
      const postD = Math.min(ARENA_MAX_POS, effDist + actualRet);
      if (matchesRangeBand(postD, minR, maxR)) return true;
    }
    return false;
  }

  const hasWhirlwind = !!(charDef && charDef.usesWhirlwind && (player as Record<string, any>).whirlwindPos != null);
  const wPos = hasWhirlwind ? Number((player as Record<string, any>).whirlwindPos) : -1;

  if ((spec.kind === 'close' || spec.kind === 'pull') && !spec.onlyWhenHit && extraBoostAdvance === 0 && !bim && moveAmt > 0) {
    const startAmt = spec.upTo ? spec.minAmount : moveAmt;
    for (let a = startAmt; a <= moveAmt; a++) {
      const effA = spec.kind === 'close' && hasWhirlwind && hasPosBeforeBoostMoves
        ? computeWhirlwindAdjustedMove(effPlayerPos, effOppPos, wPos, a, false)
        : a;
      const postD = Math.max(1, effDist - effA);
      if (matchesRangeBand(postD, minR, maxR)) return true;
    }
    return false;
  }

  if ((spec.kind === 'advance' || extraBoostAdvance > 0 || (bim && (bim.kind === 'advance' || bim.kind === 'self_advance'))) && !spec.asFar && !spec.onlyWhenHit && extraBoostClose === 0 && moveAmt > 0 && spec.kind !== 'close' && spec.kind !== 'pull') {
    const passiveIncludeChar = !!(charDef && charDef.sideSwapRangeInclude);
    const passiveIncludeCard = !!(card as Record<string, any>).rangeIncludeIfSideSwapped;
    const startAmt =
      bim && (bim.kind === 'advance' || bim.kind === 'self_advance')
        ? Math.min(moveAmt, (Number(bim.min) || 0) + extraBoostAdvance)
        : spec.upTo
          ? spec.minAmount
          : moveAmt;
    for (let a = startAmt; a <= moveAmt; a++) {
      const cappedAmt = applyCharSelfMoveCap(charDef, player, a);
      let postD: number;
      let swapped: boolean;
      if (!hasPosBeforeBoostMoves) {
        if (cappedAmt < effDist) { postD = effDist - cappedAmt; swapped = false; }
        else { postD = Math.min(ARENA_MAX_POS, Math.max(1, cappedAmt - effDist + 1)); swapped = true; }
      } else {
        const effAmt = hasWhirlwind ? computeWhirlwindAdjustedMove(effPlayerPos, effOppPos, wPos, cappedAmt, true) : cappedAmt;
        const p = stepAdvanceTowardPos(effPlayerPos, effOppPos, effAmt, oppBlocksPassThrough);
        postD = Math.abs(p - effOppPos);
        swapped = (effPlayerPos < effOppPos) !== (p < effOppPos);
      }
      if (spec.missOnSideSwap && swapped) continue;
      const passiveOk = (passiveIncludeChar || passiveIncludeCard) && swapped;
      if (passiveOk) {
        const postPullD = postBeforePull > 0 && !oppMoveImmune && postD > 1 ? Math.max(1, postD - postBeforePull) : postD;
        if (!checkOppBoostImm(postD) || (postPullD !== postD && !checkOppBoostImm(postPullD))) return true;
      } else if (matchesRangeBand(postD, minR, maxR)) {
        return true;
      }
    }
    return false;
  }

  if (moveAmt > 0) {
    maxR += moveAmt;
  }
  const postDist = moveAmt > 0 ? Math.max(1, effDist - moveAmt) : effDist;
  if (sideSwapPassThrough) {
    const passMaxDist = Math.max(effDist, 1 + moveAmt - effDist);
    if (minR > passMaxDist || maxR < 1) return false;
    return !checkOppBoostImm(postDist);
  }
  if (matchesRangeBand(effDist, minR, maxR) && !checkOppBoostImm(postDist)) return true;
  if (postBeforePull > 0 && !oppMoveImmune && effDist > 1) {
    const pulledCheckDist = Math.max(1, effDist - postBeforePull);
    const pulledPostDist = moveAmt > 0 ? Math.max(1, pulledCheckDist - moveAmt) : pulledCheckDist;
    if (pulledCheckDist >= minR && pulledCheckDist <= maxR && !(rangeExclude && rangeExclude.includes(pulledCheckDist)) && !checkOppBoostImm(pulledPostDist)) return true;
  }
  return false;
}

function getSpareForceForExceedPull(
  card: Layer2CardInstance,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
): number {
  const pullAmt = player.exceeded && charDef ? Number(charDef.beforeOptionalForceSpendForPull) || 0 : 0;
  if (pullAmt <= 0) return 0;
  if (opponent && Array.isArray(opponent.boostsInPlay)) {
    for (let i = 0; i < opponent.boostsInPlay.length; i++) {
      const ob = opponent.boostsInPlay[i] && opponent.boostsInPlay[i].card && opponent.boostsInPlay[i].card.boost;
      if (ob && ob.movementImmune) return 0;
    }
  }
  const availGauge = Array.isArray(player.gauge) ? player.gauge.length : 0;
  const effCost = effectiveGaugeCostForCard(card, player, charDef);
  let spareForce = Math.max(0, availGauge - effCost);
  if (spareForce < 1 && Array.isArray(player.hand)) {
    for (let i = 0; i < player.hand.length; i++) {
      const hc = player.hand[i];
      if (!hc || hc.uid === card.uid || hc.isFatality || hc.type === 'fatality') continue;
      spareForce += hc.type === 'ultra' ? 2 : 1;
      if (spareForce >= 1) break;
    }
  }
  return spareForce >= 1 ? pullAmt : 0;
}

export function canCardReachWithWindChoice(
  card: Layer2CardInstance,
  dist: number,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
  burnWhirlwind: boolean,
  isInitiating = false,
): boolean {
  if (!card || (!card.range && !(card as Record<string, any>).rangeIncludeIfSideSwapped) || card.alwaysMiss) return false;
  // At wind_enhanced_choice time, !gp[p.id] is guaranteed, so unpaid Gauge does not activate Critical.
  const simPlayer = {
    ...player,
    gauge: [],
    whirlwindPos: burnWhirlwind ? null : (player as Record<string, any>).whirlwindPos,
  } as Layer2EnginePlayer;
  if (canCardReachCore(card, dist, simPlayer, opponent, charDef, undefined, isInitiating, undefined, false, burnWhirlwind, 0)) {
    return true;
  }
  const pullAmt = getSpareForceForExceedPull(card, player, opponent, charDef);
  if (pullAmt > 0) {
    return canCardReachCore(card, dist, simPlayer, opponent, charDef, undefined, isInitiating, undefined, false, burnWhirlwind, pullAmt);
  }
  return false;
}

export function canCardReachAtDist(
  card: Layer2CardInstance,
  dist: number,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
  boostRangeMaxBonus?: number,
  isInitiating = false,
  boostRangeMinBonus?: number,
): boolean {
  if (canCardReachCore(card, dist, player, opponent, charDef, boostRangeMaxBonus, isInitiating, boostRangeMinBonus, true, false, 0)) {
    return true;
  }
  if (!card || (!card.range && !(card as Record<string, any>).rangeIncludeIfSideSwapped) || card.alwaysMiss) return false;
  const pullAmt = getSpareForceForExceedPull(card, player, opponent, charDef);
  if (pullAmt > 0) {
    return canCardReachCore(card, dist, player, opponent, charDef, boostRangeMaxBonus, isInitiating, boostRangeMinBonus, true, false, pullAmt);
  }
  return false;
}

export interface CancelBehaviorInfo {
  readonly hasMove: boolean;
  readonly moveAmount: number;
  readonly draws: number;
  readonly powBonus: number;
  readonly firstCancelOnly?: boolean;
}

const _cancelBehaviorCache = new Map<string, CancelBehaviorInfo>();

/**
 * Declaratively extracts character-specific Cancel behavior:
 * - Movement (e.g. Ky Kiske { needsMovementChoice: true, moveAmount: 1 })
 * - Draw (e.g. Ky Kiske Exceeded, Chipp Zanuff Exceeded)
 * - Power bonus (e.g. Sol Badguy powBonusIfCanceledThisTurn)
 */
export function getCancelBehaviorInfo(
  charDef: Record<string, any> | undefined,
  exceeded: boolean,
): CancelBehaviorInfo {
  if (!charDef) return { hasMove: false, moveAmount: 0, draws: 0, powBonus: 0 };
  const charKey = String(charDef.key || '');
  const cacheKey = `${charKey}|${exceeded ? 1 : 0}`;
  const hit = _cancelBehaviorCache.get(cacheKey);
  if (hit) return hit;

  let draws = 0;
  const dummyPlayer: Record<string, any> = {
    characterKey: charKey,
    exceeded: !!exceeded,
    turnState: { firstCancelThisTurn: true },
  };
  const dummyEngine: Record<string, any> = {
    draw(_p: any, n: number) { draws += Number(n) || 0; },
    logMsg() {},
    spaceWord(n: number) { return `${n}`; },
  };

  const hook = (exceeded && charDef.onCancelExceed) || charDef.onCancel;
  let hasMove = false;
  let moveAmount = 0;
  if (typeof hook === 'function') {
    try {
      const res = hook(dummyEngine, dummyPlayer, {});
      if (res && res.needsMovementChoice) {
        hasMove = true;
        moveAmount = Number(res.moveAmount) || 1;
      }
    } catch {
      // ignore defensive dummy mismatch
    }
  }

  let powBonus = 0;
  if (typeof charDef.powBonusIfCanceledThisTurn === 'function') {
    try {
      powBonus = Number(charDef.powBonusIfCanceledThisTurn(dummyPlayer)) || 0;
    } catch {
      // ignore
    }
  }
  if (powBonus === 0 && typeof charDef.attackStatMods === 'function') {
    try {
      const dummyUncanceled: Record<string, any> = {
        ...dummyPlayer,
        canceledThisTurn: false,
        turnState: { canceledThisTurn: false },
      };
      const dummyCanceled: Record<string, any> = {
        ...dummyPlayer,
        canceledThisTurn: true,
        turnState: { canceledThisTurn: true },
      };
      const baseMods = charDef.attackStatMods(dummyUncanceled, { type: 'special', pow: 4, spd: 4 }, { initiator: true, dist: 1 }) || {};
      const mods = charDef.attackStatMods(dummyCanceled, { type: 'special', pow: 4, spd: 4 }, { initiator: true, dist: 1 }) || {};
      const dPow = (Number(mods.pow) || 0) - (Number(baseMods.pow) || 0);
      const dSpd = (Number(mods.spd) || 0) - (Number(baseMods.spd) || 0);
      const dIgn = (mods.ignoreArmor && !baseMods.ignoreArmor) ? 0.5 : 0;
      const effPow = dPow + dSpd * 0.75 + dIgn;
      if (effPow > 0) powBonus = effPow;
    } catch {
      // ignore
    }
  }

  let firstCancelOnly = false;
  if (typeof hook === 'function' && (hasMove || draws > 0)) {
    try {
      let secondDraws = 0;
      const secondEngine: Record<string, any> = {
        draw(_p: any, n: number) { secondDraws += Number(n) || 0; },
        logMsg() {},
        spaceWord(n: number) { return `${n}`; },
      };
      const secondPlayer: Record<string, any> = {
        characterKey: charKey,
        exceeded: !!exceeded,
        turnState: { firstCancelThisTurn: false },
      };
      const res2 = hook(secondEngine, secondPlayer, {});
      const secondHasMove = !!(res2 && res2.needsMovementChoice);
      if ((hasMove && !secondHasMove) || (draws > 0 && secondDraws === 0)) {
        firstCancelOnly = true;
      }
    } catch {
      // ignore
    }
  }

  const out: CancelBehaviorInfo = { hasMove, moveAmount, draws, powBonus, firstCancelOnly };
  if (charKey) _cancelBehaviorCache.set(cacheKey, out);
  return out;
}

export interface SetTimeOptionCombatInfo {
  readonly rangeMinBonus: number;
  readonly rangeBonus: number;
  readonly pullAmount: number;
  readonly powBonus: number;
  readonly spdBonus: number;
  readonly armBonus: number;
  readonly grdBonus: number;
  readonly forceCost: number;
  readonly gaugeCost: number;
  readonly lifeCost: number;
  readonly initiatorOnly: boolean;
}

const _setTimeOptionRangeCache = new Map<string, SetTimeOptionCombatInfo | null>();

export function getSetTimeOptionCombatInfo(
  charDef: Record<string, any> | undefined,
  exceeded: boolean,
): SetTimeOptionCombatInfo | null {
  const opt = charDef && charDef.setTimeOption;
  if (!opt || typeof opt.apply !== 'function') return null;
  const charKey = String(charDef.key || '');
  const cacheKey = `${charKey}|${exceeded ? 1 : 0}`;
  if (_setTimeOptionRangeCache.has(cacheKey)) {
    return _setTimeOptionRangeCache.get(cacheKey) ?? null;
  }

  let pullAmount = 0;
  const dummyPlayer: Record<string, any> = { characterKey: charKey, exceeded: !!exceeded, strikeState: {} };
  const dummyEngine: Record<string, any> = {
    pullTowardWithoutPassing(_t: any, _s: any, amt: number) {
      pullAmount += Number(amt) || 0;
    },
    draw() {},
  };
  if (typeof opt.available === 'function') {
    try {
      if (!opt.available(dummyEngine, dummyPlayer, {})) {
        if (charKey) _setTimeOptionRangeCache.set(cacheKey, null);
        return null;
      }
    } catch {
      return null;
    }
  }
  try {
    opt.apply(dummyEngine, dummyPlayer, {}, null);
  } catch {
    return null;
  }
  const cost = opt.cost || {};
  const statMods = (dummyPlayer.strikeState && dummyPlayer.strikeState.setOptionStatMods) || {};
  const info: SetTimeOptionCombatInfo = {
    rangeMinBonus: Number(dummyPlayer.strikeState && dummyPlayer.strikeState.setOptionRangeMinBonus) || 0,
    rangeBonus: Number(dummyPlayer.strikeState && dummyPlayer.strikeState.setOptionRangeBonus) || 0,
    pullAmount,
    powBonus: Number(statMods.pow) || 0,
    spdBonus: Number(statMods.spd) || 0,
    armBonus: Number(statMods.arm) || 0,
    grdBonus: Number(statMods.grd) || 0,
    forceCost: Number(cost.force) || 0,
    gaugeCost: Number(cost.gauge) || 0,
    lifeCost: Number(cost.life) || 0,
    initiatorOnly: !!opt.initiatorOnly,
  };
  if (charKey) _setTimeOptionRangeCache.set(cacheKey, info);
  return info;
}

function getSetTimeOptionRangeInfo(
  charDef: Record<string, any> | undefined,
  exceeded: boolean,
): SetTimeOptionCombatInfo | null {
  return getSetTimeOptionCombatInfo(charDef, exceeded);
}

/**
 * Reachability check that also accounts for affordable `charDef.setTimeOption` range bonuses
 * (e.g., Nu-13 {1}: +4 RNG, Ramlethal {2}: +1 RNG, Iron Tager [1]: Pull 2) for neutral planning and reach diagnostics.
 */
export function canCardReachAtDistWithSetOption(
  card: Layer2CardInstance,
  dist: number,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
  remForceForCard: number,
  gaugeCount: number,
  isInitiator = true,
  boostRangeMaxBonus?: number,
): boolean {
  if (canCardReachAtDist(card, dist, player, opponent, charDef, boostRangeMaxBonus, isInitiator)) {
    return true;
  }
  if (!card || !card.range || card.alwaysMiss) return false;
  const info = getSetTimeOptionRangeInfo(charDef, !!player.exceeded);
  if (!info || (info.rangeBonus <= 0 && info.pullAmount <= 0)) return false;
  if (info.initiatorOnly && !isInitiator) return false;
  const effCardCost = effectiveGaugeCostForCard(card, player, charDef);
  if (effCardCost + info.gaugeCost > gaugeCount) return false;
  if (remForceForCard < info.forceCost) return false;

  let baseBoostBonus = boostRangeMaxBonus;
  let baseBoostMinBonus = 0;
  if (baseBoostBonus === undefined) {
    baseBoostBonus = 0;
    for (let i = 0; i < player.boostsInPlay.length; i++) {
      const bb = player.boostsInPlay[i] && player.boostsInPlay[i].card && player.boostsInPlay[i].card.boost;
      if (bb && bb.rangeMinBonus) baseBoostMinBonus += bb.rangeMinBonus;
      if (bb && bb.rangeMaxBonus) baseBoostBonus += bb.rangeMaxBonus;
    }
  } else {
    for (let i = 0; i < player.boostsInPlay.length; i++) {
      const bb = player.boostsInPlay[i] && player.boostsInPlay[i].card && player.boostsInPlay[i].card.boost;
      if (bb && bb.rangeMinBonus) baseBoostMinBonus += bb.rangeMinBonus;
    }
  }
  let effDist = dist;
  if (info.pullAmount > 0) {
    const oppMoveImmune = Array.isArray(opponent.boostsInPlay) && opponent.boostsInPlay.some(
      (ob) => !!(ob && ob.card && ob.card.boost && ob.card.boost.movementImmune),
    );
    if (!oppMoveImmune) {
      effDist = Math.max(1, dist - info.pullAmount);
    }
  }
  return canCardReachAtDist(card, effDist, player, opponent, charDef, baseBoostBonus + info.rangeBonus, isInitiator, baseBoostMinBonus + info.rangeMinBonus);
}

export interface BoostEffectSummary {
  readonly draw: number;
  readonly oppDraw?: number;
  readonly advance: number;
  readonly close: number;
  readonly retreat: number;
  readonly push: number;
  readonly pull: number;
  readonly gainGauge: number;
  readonly gainLife?: number;
  readonly oppLifeLoss?: number;
  readonly gainKunai?: number;
  readonly drawIfCharged?: number;
  readonly placesWhirlwind?: boolean;
  readonly placesPoisonCloud?: boolean;
  readonly teleportsBehind?: boolean;
  readonly oppHandDiscard?: boolean;
  readonly mayTriggerStrike?: boolean;
  readonly bonusAction?: boolean;
  readonly triggersStrike?: boolean;
  readonly resetHandTarget?: number;
  readonly discardToGaugeMax?: number;
  readonly drawIfOppMoreHand?: number;
  readonly revivesContinuousBoost?: boolean;
  readonly placeEddie?: boolean;
  readonly forceExceed?: boolean;
  readonly selfDamage?: number;
  readonly sealedToHand?: boolean;
  readonly returnsToHand?: boolean;
  readonly lowHandThreshold?: number;
  readonly highHandDraw?: number;
  readonly highHandBonusAction?: boolean;
}

const _boostSummaryCache = new Map<string, BoostEffectSummary>();

/**
 * Declarative cached summary of a card's Boost effects, capturing both static fields
 * (`nowDraw`, `nowAdvance`, `grantsBeforeAdvance`, `toGaugeInstead`, `moveSpec`) and
 * `boost.resolve(ctx)` probed at optional `dist` (1..8) for range-conditional Boosts.
 */
export function getBoostEffectSummary(
  card: Layer2CardInstance | null | undefined,
  dist?: number,
): BoostEffectSummary {
  const b = card && (card.boost as Record<string, any> | undefined);
  if (!b) {
    return { draw: 0, advance: 0, close: 0, retreat: 0, push: 0, pull: 0, gainGauge: 0, bonusAction: false };
  }
  const key = card && card.key ? card.key : '';
  const distBucket = dist != null && Number.isFinite(dist) ? Math.max(1, Math.min(8, Math.round(dist))) : 0;
  const cacheKey = key ? `${key}|${distBucket}` : '';
  if (cacheKey) {
    const hit = _boostSummaryCache.get(cacheKey);
    if (hit) return hit;
  }

  const skipsNowDrawInEngine = !!(b.toGaugeInstead || b.toFuhaInstead) && typeof b.resolve === 'function';
  let draw = (Number(b.draw) || 0) + (skipsNowDrawInEngine ? 0 : (Number(b.nowDraw) || 0));
  let oppDraw = 0;
  let gainLife = 0;
  let oppLifeLoss = 0;
  let gainKunai = 0;
  let drawIfCharged = 0;
  let placesWhirlwind = false;
  let mayTriggerStrike = false;
  if (b.choice && b.choice.kind === 'deck_arrange') {
    draw += Number(b.choice.pickToHand) || 0;
  }
  let advance = (Number(b.nowAdvance) || 0) + (Number(b.advance) || 0);
  let close = (Number(b.nowClose) || 0) + (Number(b.close) || 0);
  let retreat = (Number(b.nowRetreat) || 0) + (Number(b.retreat) || 0);
  let push = Number(b.push) || 0;
  let pull = Number(b.pull) || 0;
  let gainGauge = (Number(b.gainGauge) || 0) + (b.toGaugeInstead ? 1 : 0);
  let bonusAction = !!(b.bonusAction || b.grantsAnotherTurn);
  let triggersStrike = !!b.triggersStrike;
  let resetHandTarget = 0;
  let discardToGaugeMax = 0;
  let drawIfOppMoreHand = 0;
  let revivesContinuousBoost = false;
  let placeEddie = false;
  let placesPoisonCloud = false;
  let teleportsBehind = false;
  let oppHandDiscard = false;
  let forceExceed = false;
  let selfDamage = 0;
  let sealedToHand = false;
  let returnsToHand = false;
  let lowHandThreshold: number | undefined = undefined;
  let highHandDraw: number | undefined = undefined;
  let highHandBonusAction: boolean | undefined = undefined;

  if (b.moveSpec && typeof b.moveSpec === 'object') {
    const ms = b.moveSpec as Record<string, any>;
    const maxAmt = Number(ms.max) || 0;
    if (ms.kind === 'advance') advance = Math.max(advance, maxAmt);
    else if (ms.kind === 'close') close = Math.max(close, maxAmt);
    else if (ms.kind === 'retreat') retreat = Math.max(retreat, maxAmt);
  }

  if (typeof b.resolve === 'function') {
    const dProbe = distBucket > 0 ? distBucket : 4;
    const startP = Math.max(0, Math.min(4, ARENA_MAX_POS - dProbe));
    const startO = startP + dProbe;
    const sentinelDiscard = [
      { uid: '__disc_0', _sentinel: true },
      { uid: '__disc_1', _sentinel: true },
      { uid: '__disc_2', _sentinel: true },
      { uid: '__disc_3', _sentinel: true },
    ];
    const dummyPlayer: Record<string, any> = {
      id: 'p1', name: 'P1', pos: startP, life: 20, maxLife: 30, hand: [], deck: [], discard: sentinelDiscard.slice(), gauge: [],
      sealedCards: [], fuhaCards: [], kunai: 0, whirlwindPos: null, poisonClouds: [], galsias: [],
      boostsInPlay: [], strikeState: {}, turnState: {},
    };
    const dummyOpp: Record<string, any> = {
      id: 'p2', name: 'P2', pos: startO, life: 20, maxLife: 30, hand: [], deck: [], discard: [], gauge: [],
      sealedCards: [], boostsInPlay: [], strikeState: {}, turnState: {},
    };
    const moveSim = (m: any, o: any, n: number, dir: 'advance' | 'close' | 'retreat') => {
      if (!m || !o) return;
      const step = o.pos > m.pos ? 1 : -1;
      const sDir = dir === 'retreat' ? -step : step;
      let pos = m.pos;
      for (let i = 0; i < n; i++) {
        let next = pos + sDir;
        if (dir === 'advance' && next === o.pos) next += sDir;
        if (next < 0 || next > ARENA_MAX_POS) break;
        if (next === o.pos) break;
        pos = next;
      }
      m.pos = pos;
    };
    const dummyEngine: Record<string, any> = {
      range(a: any, bObj: any) { return Math.abs((a?.pos ?? 0) - (bObj?.pos ?? 0)); },
      draw(p: any, n: number) {
        if (p === dummyOpp) oppDraw += Number(n) || 0;
        else draw += Number(n) || 0;
      },
      advanceSelf(p: any, o: any, n: number) { advance += Number(n) || 0; moveSim(p, o, Number(n) || 0, 'advance'); },
      advanceAsFarAsPossible(p: any, o: any) { advance += ARENA_BOARD_SIZE; moveSim(p, o, ARENA_BOARD_SIZE, 'advance'); },
      closeSelf(p: any, o: any, n: number) { close += Number(n) || 0; moveSim(p, o, Number(n) || 0, 'close'); },
      retreatSelf(p: any, o: any, n: number) { retreat += Number(n) || 0; moveSim(p, o, Number(n) || 0, 'retreat'); },
      pushAway(_o: any, _p: any, n: number) { push += Number(n) || 0; },
      pushToward(_o: any, _p: any, n: number) { pull += Number(n) || 0; },
      placeGalsia() { return true; },
      upgradeGalsia() { return 0; },
      getValidGalsiaSpaces() { return []; },
      pullTowardWithoutPassing(_o: any, _p: any, n: number) { pull += Number(n) || 0; },
      addToGauge(_p: any, _c: any) { gainGauge += 1; },
      addTopDeckToGauge() { gainGauge += 1; },
      gainGauge(_p: any, n: number) { gainGauge += Number(n) || 1; },
      peekTopN(_p: any, n: number) { return Array.from({ length: Number(n) || 0 }, (_, i) => ({ uid: `__peek_${i}` })); },
      addLowestCardFromHandToGauge() {},
      forceExceed() { forceExceed = true; },
      randomDiscardFromHand() {},
      getTeleportSpaces() { return []; },
      chooseDefaultTeleportSpace() { return null; },
      getAdjacentEmptySpaces() { return []; },
      chooseDefaultAdjacentTeleportSpace() { return null; },
      placeSelf(p: any, o: any, target: number) {
        if (p && typeof target === 'number') {
          if (o && ((p.pos < o.pos && target > o.pos) || (p.pos > o.pos && target < o.pos))) {
            teleportsBehind = true;
          }
          p.pos = target;
        }
      },
      cappedSelfMove(_p: any, amt: number) { return Number(amt) || 0; },
      resolveOppHandDiscard() { oppHandDiscard = true; },
      gainKunai(_p: any, n?: number) { gainKunai += Number(n) || 1; },
      refillKunai() { gainKunai = Math.max(gainKunai, 3); },
      placeWhirlwind() { placesWhirlwind = true; },
      moveWhirlwindSigned() {},
      getEmptyPoisonCloudSpaces() { return []; },
      chooseDefaultPoisonCloudSpaces() { return []; },
      placePoisonCloud() { placesPoisonCloud = true; },
      takeDamageNonLethal(_p: any, n?: number) { selfDamage += Number(n) || 0; },
      placeEddie() { placeEddie = true; },
      discardOpponentContinuousBoost() {},
      discardContinuousBoostInPlay() {},
      discardAllHand() {},
      discardFromHand(p: any, uid: string) {
        if (!p || !Array.isArray(p.hand)) return null;
        const idx = p.hand.findIndex((c: any) => c && c.uid === uid);
        return idx >= 0 ? p.hand.splice(idx, 1)[0] : null;
      },
      discardFromGauge() { return null; },
      moveChoice() {},
      reviveBestContinuousBoostFromDiscard() { revivesContinuousBoost = true; },
      gainLife(_p: any, n?: number) { gainLife += Number(n) || 0; },
      loseLife(_p: any, n?: number) { oppLifeLoss += Number(n) || 0; },
      discardAllContinuousBoosts() {},
      shuffleDeck() {},
      recordHandReveal() {},
      grantAdvantage() {},
      setReading() {},
      logMsg() {},
      spaceWord(n: number) { return `${n}`; },
    };
    const resolveCtx: Record<string, any> = {
      engine: dummyEngine,
      player: dummyPlayer,
      opponent: dummyOpp,
      card,
      namedCardKey: 'grasp',
      pushPullDirection: 'push',
      moveDirection: 'advance',
      advanceSteps: (b.choice && b.choice.kind === 'self_advance' && typeof b.choice.max === 'number') ? b.choice.max : undefined,
      gaugeInsteadOfDiscard: false,
      grantBonusAction: false,
      grantTriggersStrike: false,
      returnBoostToHand: false,
    };
    try {
      b.resolve(resolveCtx);
      const sentinelInGauge = dummyPlayer.gauge.filter((c: any) => c && c._sentinel).length;
      if (sentinelInGauge > 0) discardToGaugeMax = sentinelInGauge;
      const nonSentinelGauge = dummyPlayer.gauge.length - sentinelInGauge;
      if (nonSentinelGauge > 0) gainGauge += nonSentinelGauge;
      if (resolveCtx.gaugeInsteadOfDiscard) gainGauge += 1;
      if (resolveCtx.grantBonusAction) bonusAction = true;
      if (resolveCtx.grantTriggersStrike) triggersStrike = true;
      if (resolveCtx.grantMayTriggerStrike) mayTriggerStrike = true;
      if (resolveCtx.returnBoostToHand) returnsToHand = true;
    } catch {
      // ignore defensive dummy mismatch on rare custom hooks
    }
    if (/chargedCard/.test(String(b.resolve))) {
      let probeDraw = 0;
      const chargedDummyPlayer: Record<string, any> = {
        ...dummyPlayer,
        hand: [],
        gauge: [],
        discard: sentinelDiscard.slice(),
        chargedCard: { key: '__probe_charged', type: 'special' },
      };
      const chargedEngine: Record<string, any> = {
        ...dummyEngine,
        draw(p: any, n: number) { if (p !== dummyOpp) probeDraw += Number(n) || 0; },
        advanceSelf() {},
        advanceAsFarAsPossible() {},
        closeSelf() {},
        retreatSelf() {},
        pushAway() {},
        pushToward() {},
        pullTowardWithoutPassing() {},
      };
      try {
        b.resolve({
          ...resolveCtx,
          engine: chargedEngine,
          player: chargedDummyPlayer,
          opponent: { ...dummyOpp },
        });
        if (probeDraw > draw) drawIfCharged = probeDraw - draw;
      } catch {
        // ignore defensive mismatch
      }
    }
    const resolveSrcStr = String(b.resolve);
    const mLowHand = /hand\.length\s*<=\s*(\d+)/.exec(resolveSrcStr);
    if (mLowHand) {
      const thresh = parseInt(mLowHand[1], 10);
      if (Number.isFinite(thresh) && thresh >= 0 && thresh <= 7) {
        let hiDraw = (Number(b.draw) || 0) + (skipsNowDrawInEngine ? 0 : (Number(b.nowDraw) || 0));
        let hiBonus = !!(b.bonusAction || b.grantsAnotherTurn);
        const hiPlayer: Record<string, any> = {
          ...dummyPlayer,
          hand: Array.from({ length: thresh + 3 }, (_, idx) => ({ uid: `__hi_${idx}`, key: 'grasp', type: 'normal' })),
          gauge: [],
          discard: sentinelDiscard.slice(),
        };
        const hiEngine: Record<string, any> = {
          ...dummyEngine,
          draw(p: any, n: number) { if (p !== dummyOpp) hiDraw += Number(n) || 0; },
        };
        const hiCtx: Record<string, any> = {
          ...resolveCtx,
          engine: hiEngine,
          player: hiPlayer,
          opponent: { ...dummyOpp },
          grantBonusAction: false,
          grantTriggersStrike: false,
          returnBoostToHand: false,
        };
        try {
          b.resolve(hiCtx);
          if (hiCtx.grantBonusAction) hiBonus = true;
          if (hiDraw !== draw || hiBonus !== bonusAction) {
            lowHandThreshold = thresh;
            highHandDraw = hiDraw;
            highHandBonusAction = hiBonus;
          }
        } catch {
          // ignore defensive mismatch
        }
      }
    }
    const bt = String((card as Record<string, any>).boostText || '');
    if (bt) {
      const mAdjust = /until\s+they\s+have\s+(\d+)\s+cards/i.exec(bt);
      const mDiscDraw = /discard\s+(?:all\s+(?:cards\s+in\s+)?)?your\s+hand\.?\s*(?:Then,?\s*)?draw\s+(\d+)/i.exec(bt);
      if (mAdjust) resetHandTarget = parseInt(mAdjust[1], 10);
      else if (mDiscDraw) resetHandTarget = draw > 0 ? draw : parseInt(mDiscDraw[1], 10);
      else if (/shuffle\s+your\s+hand\s+into\s+your\s+deck/i.test(bt) && draw > 0) resetHandTarget = draw;
      const mOppMore = /opponent\s+has\s+more\s+cards\s+in\s+hand\s+than\s+you,\s*draw\s+(\d+)/i.exec(bt);
      if (mOppMore) drawIfOppMoreHand = parseInt(mOppMore[1], 10);
      if (/sealed\s+area\s+to\s+your\s+hand/i.test(bt)) sealedToHand = true;
    }
  }

  const out: BoostEffectSummary = {
    draw, oppDraw, advance, close, retreat, push, pull, gainGauge,
    gainLife, oppLifeLoss, gainKunai, drawIfCharged, placesWhirlwind, placesPoisonCloud,
    teleportsBehind, oppHandDiscard, mayTriggerStrike,
    bonusAction, triggersStrike,
    resetHandTarget, discardToGaugeMax, drawIfOppMoreHand, revivesContinuousBoost,
    placeEddie, forceExceed, selfDamage, sealedToHand, returnsToHand,
    lowHandThreshold, highHandDraw, highHandBonusAction,
  };
  if (cacheKey) _boostSummaryCache.set(cacheKey, out);
  return out;
}

const _beforeMoveCache = new Map<string, { advance: number; close: number; retreat: number }>();

/**
 * Declarative cached summary of a card's `hooks.before` self-movement (e.g., Assault, Type One, Alpha Blade).
 */
export function getCardBeforeMoveInfo(
  card: Layer2CardInstance | null | undefined,
): { advance: number; close: number; retreat: number } {
  if (!card) return { advance: 0, close: 0, retreat: 0 };
  if (card.before) {
    return {
      advance: Number(card.before.advance) || 0,
      close: Number(card.before.close) || 0,
      retreat: Number(card.before.retreat) || 0,
    };
  }
  const hooks = card.hooks as Record<string, any> | null | undefined;
  if (!hooks || typeof hooks.before !== 'function') {
    return { advance: 0, close: 0, retreat: 0 };
  }
  if (card.key) {
    const hit = _beforeMoveCache.get(card.key);
    if (hit) return hit;
  }
  let advance = 0;
  let close = 0;
  let retreat = 0;
  const dummyAtk: Record<string, any> = { id: 'p1', name: 'P1', pos: 0, life: 20, maxLife: 30, hand: [], gauge: [], strikeState: {} };
  const dummyDef: Record<string, any> = { id: 'p2', name: 'P2', pos: 7, life: 20, maxLife: 30, hand: [], gauge: [], strikeState: {} };
  const dummyEng: Record<string, any> = {
    advanceSelf(m: any, _o: any, amt: number, allowPass?: boolean) {
      if (m === dummyAtk) {
        if (allowPass) advance += Number(amt) || 0;
        else close += Number(amt) || 0;
      }
    },
    closeSelf(m: any, _o: any, amt: number) {
      if (m === dummyAtk) close += Number(amt) || 0;
    },
    retreatSelf(m: any, _o: any, amt: number) {
      if (m === dummyAtk) retreat += Number(amt) || 0;
    },
    draw() {},
    logMsg() {},
    spaceWord(n: number) { return `${n}`; },
  };
  try {
    hooks.before({ engine: dummyEng, attacker: dummyAtk, defender: dummyDef });
  } catch {
    // ignore optional strikeState-only hooks
  }
  const res = { advance, close, retreat };
  if (card.key) _beforeMoveCache.set(card.key, res);
  return res;
}

export function computePostBeforeDist(
  card: Layer2CardInstance,
  dist: number,
  player: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
): number | null {
  const mv = getCardBeforeMoveInfo(card);
  if (mv.advance === 0 && mv.close === 0 && mv.retreat === 0) return null;
  let cap: { threshold: number; instead: number } | null = null;
  if (charDef && typeof charDef.selfMoveCap === 'function') {
    cap = charDef.selfMoveCap(player);
  }
  const applyCap = (amt: number) => (cap && amt >= cap.threshold ? cap.instead : amt);
  let d = dist;
  if (mv.close > 0) {
    d = Math.max(1, d - applyCap(mv.close));
  }
  if (mv.advance > 0) {
    const a = applyCap(mv.advance);
    d = a < d ? d - a : Math.max(1, 1 + a - d);
  }
  if (mv.retreat > 0) {
    d = Math.min(8, d + applyCap(mv.retreat));
  }
  return d === dist ? null : d;
}

export const POST_STRIKE_FEATURE_DIM = 16;
export const NEUTRAL_LEAF_FEATURE_DIM = 18;

export const POST_STRIKE_FEATURE_NAMES: readonly string[] = Object.freeze([
  'lifeNorm',
  'logSurv',
  'lethalDanger',
  'lowLifeCloseThreat',
  'handDim',
  'handRaw',
  'exPairs',
  'gaugeNorm',
  'exceedReady',
  'exceededOd',
  'deckFatigue',
  'centerCtrl',
  'cornerPref',
  'rangeFit',
  'boostScore',
  'advantageOrToken',
]);

export const NEUTRAL_LEAF_FEATURE_NAMES: readonly string[] = Object.freeze([
  'lifeNorm',
  'logSurv',
  'lethalDanger',
  'lowLifeOptThreat',
  'handDim',
  'deckFatigue',
  'exPairs',
  'cornerGeom',
  'rangeFit',
  'isActive',
  'advantageOrExtra',
  'boostScore',
  'gaugeNorm',
  'exceedReady',
  'exceededOd',
  'tokenInPlay',
  'vStrikeStar',
  'vStrikeThreat',
]);

// Zero-allocation scratch [livePairs, rangeFit, hasEscape (0|1)]
const HAND_SCRATCH = new Float64Array(3);

/** Zero-allocation count of live EX pairs, affordable reach fraction, and optional corner escape tools. */
function analyzeHandIntoScratch(
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  dist: number,
  gaugeCount: number,
  charDef: Record<string, any> | undefined,
  needEscape: boolean,
  engine?: Layer2EngineInstance,
): void {
  const hand = player.hand;
  const n = hand.length;
  if (n === 0) {
    HAND_SCRATCH[0] = 0;
    HAND_SCRATCH[1] = 0;
    HAND_SCRATCH[2] = 0;
    return;
  }

  let boostRangeBonus = 0;
  for (let i = 0; i < player.boostsInPlay.length; i++) {
    const bb = player.boostsInPlay[i] && player.boostsInPlay[i].card && player.boostsInPlay[i].card.boost;
    if (bb && bb.rangeMaxBonus) boostRangeBonus += bb.rangeMaxBonus;
  }

  let reachable = 0;
  let validCount = 0;
  let livePairs = 0;
  let hasEscape = false;
  let totalForce = 0;

  // Stack-allocated bitmask of visited keys (hand length <= 30) prevents heap Map allocation
  let pairedMask = 0;
  for (let i = 0; i < n; i++) {
    const c = hand[i];
    if (!c) continue;
    if (needEscape && !hasEscape) {
      totalForce += c.type === 'ultra' ? 2 : 1;
      if (
        c.key === 'dive' ||
        c.key === 'gg_dive' ||
        c.key === 'cross' ||
        c.key === 'gg_cross' ||
        (c.before && (c.before.advance || c.before.close || c.before.retreat))
      ) {
        hasEscape = true;
      }
    }

    const isInvalid = !!(charDef && typeof charDef.invalidStrikeCard === 'function' && charDef.invalidStrikeCard(player, c));
    if (!isInvalid && getEffectiveCardGaugeCost(engine, player, c) <= gaugeCount && !c.alwaysMiss) {
      validCount++;
      if (canCardReachAtDist(c, dist, player, opponent, charDef, boostRangeBonus)) {
        reachable++;
      }
      if (i < 30 && (pairedMask & (1 << i)) === 0) {
        let copies = 1;
        for (let j = i + 1; j < n && j < 30; j++) {
          const c2 = hand[j];
          if (c2 && c2.key === c.key) {
            copies++;
            pairedMask |= 1 << j;
          }
        }
        if (copies >= 2) livePairs += copies >> 1;
      }
    }
  }

  HAND_SCRATCH[0] = livePairs;
  HAND_SCRATCH[1] = validCount > 0 ? reachable / validCount : 0;
  HAND_SCRATCH[2] = hasEscape || totalForce >= 4 ? 1 : 0;
}

const OPP_BAND_CACHE = new WeakMap<object, { optimalMax: number; threatMax: number }>();
const DEFAULT_OPP_BAND = { optimalMax: 2, threatMax: 3 };

function estimateOppOptimalMax(oppCharDef: Record<string, any> | undefined): { optimalMax: number; threatMax: number } {
  if (!oppCharDef) return DEFAULT_OPP_BAND;
  const cached = OPP_BAND_CACHE.get(oppCharDef);
  if (cached) return cached;
  let longRange = 0;
  let close = 0;
  let effectiveThreat = 0;
  const specs = Array.isArray(oppCharDef.specials) ? oppCharDef.specials : null;
  if (specs) {
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      if (!s || !s.range || s.alwaysMiss) continue;
      if (s.range[1] >= 4) longRange++;
      if (s.range[0] <= 2) close++;
      let effMax = s.range[1];
      if (typeof s.text === 'string') {
        const m = /Before:[^\n]*?(?:Close|Advance)\s+(\d+)/i.exec(s.text);
        if (m) effMax = Math.min(6, effMax + parseInt(m[1], 10));
      }
      if (effMax >= 4) effectiveThreat++;
    }
  }
  const res =
    longRange >= 3 && longRange > close
      ? { optimalMax: 4, threatMax: 5 }
      : effectiveThreat >= 3
        ? { optimalMax: 3, threatMax: 5 }
        : { optimalMax: 2, threatMax: longRange >= 2 ? 5 : 3 };
  OPP_BAND_CACHE.set(oppCharDef, res);
  return res;
}

function hasTokenInPlay(
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
): number {
  if (charDef && charDef.usesEddie && player.eddiePos != null) {
    const ed = Math.abs((player.eddiePos as number) - opponent.pos);
    return ed >= 1 && ed <= 3 ? 1.0 : ed === 0 ? 0.85 : 0.45;
  }
  if (charDef && charDef.gaugeIsBoostArmory && player.boostsInPlay.length > 0) {
    return Math.min(1.0, 0.55 + 0.25 * player.boostsInPlay.length);
  }
  if (player.chargedCard) return 0.9;
  if (charDef && charDef.hasFuha && Array.isArray(player.fuhaCards) && player.fuhaCards.length > 0) {
    return Math.min(1.0, 0.34 * player.fuhaCards.length);
  }
  if (charDef && charDef.hasKunai && (((player as unknown as { kunai?: number }).kunai) || 0) > 0) {
    return Math.min(1.0, 0.18 * (((player as unknown as { kunai?: number }).kunai) || 0));
  }
  if (player.overdrive && player.overdrive.length > 0) return 1;
  if (player.sealedCards && player.sealedCards.length > 0) return 0.5;
  for (let i = 0; i < player.boostsInPlay.length; i++) {
    const b = player.boostsInPlay[i];
    if (b && b.card && b.card.boost && (b.card.boost.isToken || b.card.boost.servant || b.card.type === 'unique')) return 1;
  }
  return 0;
}

/**
 * Extracts D=16 single-player Post-Strike feature vector into `out` at `offset`
 * and returns the exact analytic single-side Phi_0 potential in the same zero-allocation pass.
 * Strictly zero recursive Strike calls; safe and < 0.8 us per side.
 */
export function extractPostStrikeSideFeatures(
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  nextActiveId: 'p1' | 'p2',
  charactersMap: Record<string, any> | undefined,
  out: Float64Array,
  offset = 0,
): number {
  const charDef = charactersMap ? charactersMap[player.characterKey] : undefined;
  const oppCharDef = charactersMap ? charactersMap[opponent.characterKey] : undefined;

  const life = player.life > 0 ? player.life : 0;
  const maxHand = charDef ? (charDef.maxHandSize || 7) : 7;
  const gauge = player.gauge.length;
  const exceedCost =
    typeof engine.exceedCostFor === 'function'
      ? engine.exceedCostFor(player)
      : (charDef ? (charDef.exceedCost ?? 3) : 3);
  const dist = Math.abs(player.pos - opponent.pos);

  analyzeHandIntoScratch(player, opponent, dist, gauge, charDef, false, engine);
  const livePairs = HAND_SCRATCH[0];
  const rangeFit = HAND_SCRATCH[1];
  const oppBand = estimateOppOptimalMax(oppCharDef);

  let boostSum = 0;
  for (let i = 0; i < player.boostsInPlay.length; i++) {
    boostSum += scoreContinuousBoostCard(player.boostsInPlay[i].card, dist);
  }

  const prefersEdge = !!(charDef && charDef.specialsUltrasStatModsIfAtEdge);
  const atCorner = player.pos === 0 || player.pos === 8;
  const nearCorner = player.pos === 1 || player.pos === 7;
  const center = 1 - Math.abs(player.pos - 4) / 4;
  const cornerPref = atCorner ? (prefersEdge ? 1 : -1) : nearCorner ? (prefersEdge ? 0.35 : -0.4) : 0;

  const exceedBaseScale =
    exceedCost > 0 ? (1.65 + 0.55 * Math.min(6, exceedCost)) / 2.2 : 1.85 / 2.2;
  const exceededOdRaw = player.exceeded
    ? (charDef && charDef.overdrive
        ? Math.min(1.1, 0.65 + 0.35 * ((player.overdrive ? player.overdrive.length : 0) / Math.max(1, exceedCost)))
        : 1.0) * exceedBaseScale
    : 0;
  const exceededOd = charDef && charDef.exceedIsPenalty ? -exceededOdRaw : exceededOdRaw;

  const isNextAct = nextActiveId === player.id ? 1 : 0;
  const tokenVal = hasTokenInPlay(player, opponent, charDef);
  const logSurv = Math.log((life + 4.0) / 4.0);
  const handDim = diminishingHandUtility(player.hand.length, maxHand);
  const exceedReady = !player.exceeded && exceedCost > 0 && gauge >= exceedCost ? 1 : 0;
  // True Cycle-1 deck-out cliff only (deck <= 4), avoiding reverse-causality confounder at safe deck sizes
  const deckCliff = player.reshuffleUsed && player.deck.length <= 4 ? (5 - player.deck.length) / 4 : 0;

  out[offset + 0] = life / 30;
  out[offset + 1] = logSurv / 2.2;
  out[offset + 2] = life <= 7 ? 1 : 0;
  out[offset + 3] = life <= 7 && dist <= oppBand.threatMax ? 1 : 0;
  out[offset + 4] = handDim / 6.5;
  out[offset + 5] = Math.min(9, player.hand.length) / 7;
  out[offset + 6] = Math.min(3, livePairs) / 2.5;
  out[offset + 7] = Math.min(8, gauge) / 6;
  out[offset + 8] = exceedReady;
  out[offset + 9] = exceededOd;
  out[offset + 10] = deckCliff;
  out[offset + 11] = center;
  out[offset + 12] = cornerPref;
  out[offset + 13] = rangeFit;
  out[offset + 14] = Math.min(3.5, boostSum) / 2.5;
  out[offset + 15] = isNextAct + 0.35 * tokenVal;

  // Exact single-side Phi_0 analytic backbone computed with zero extra loop iterations
  const vLife = life + 4.5 * logSurv;
  let vRes = handDim + 0.55 * gauge + 0.45 * livePairs + (exceedReady ? 0.85 : 0);
  if (player.chargedCard) vRes += player.exceeded ? 1.65 : 1.35;
  if (charDef && charDef.hasFuha && Array.isArray(player.fuhaCards) && player.fuhaCards.length > 0) {
    const fc = player.fuhaCards.length;
    vRes += player.exceeded ? 0.38 * fc : (fc === 1 ? 0.72 : fc === 2 ? 1.32 : 1.80);
  }
  if (player.reshuffleUsed && player.deck.length <= 2) vRes -= 2.5 * (3 - player.deck.length);
  const oppEdgePush = oppCharDef && typeof oppCharDef.edgePushLifeLoss === 'number' ? oppCharDef.edgePushLifeLoss : 0;
  const oppShortPush = (oppCharDef && typeof oppCharDef.shortPushLifeLoss === 'number' && opponent.exceeded)
    ? oppCharDef.shortPushLifeLoss
    : 0;
  const effEdgePush = Math.max(oppEdgePush, oppShortPush);
  const edgePinPenalty = effEdgePush > 0
    ? (atCorner ? -0.55 * effEdgePush : nearCorner ? -0.22 * effEdgePush : 0)
    : 0;
  const vPos = 0.6 * center + (atCorner ? (prefersEdge ? 0.9 : -0.9) : 0) + edgePinPenalty + 0.8 * rangeFit + computeRange1BrawlerBonus(player, dist, charDef);
  const vTempo = (isNextAct ? 1.4 : 0) + boostSum + 2.2 * exceededOd;
  return vLife + vRes + vPos + vTempo;
}

/**
 * Extracts D=18 single-player Neutral Leaf feature vector into `out` at `offset`
 * and returns the analytic single-side neutral equity (raw, before /16) in the same zero-allocation pass.
 * `signedStrikeValue` is the normalized Layer 2 V*_Strike(s) from `player`'s perspective in [-1, 1].
 */
export function extractNeutralLeafSideFeatures(
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  signedStrikeValue: number,
  charactersMap: Record<string, any> | undefined,
  out: Float64Array,
  offset = 0,
): number {
  const charDef = charactersMap ? charactersMap[player.characterKey] : undefined;
  const oppCharDef = charactersMap ? charactersMap[opponent.characterKey] : undefined;

  const life = player.life > 0 ? player.life : 0;
  const maxHand = charDef ? (charDef.maxHandSize || 7) : 7;
  const gauge = player.gauge.length;
  const exceedCost =
    typeof engine.exceedCostFor === 'function'
      ? engine.exceedCostFor(player)
      : (charDef ? (charDef.exceedCost ?? 3) : 3);
  const dist = Math.abs(player.pos - opponent.pos);

  analyzeHandIntoScratch(player, opponent, dist, gauge, charDef, true, engine);
  const livePairs = HAND_SCRATCH[0];
  const rangeFit = HAND_SCRATCH[1];
  const hasEscape = HAND_SCRATCH[2] !== 0;
  const oppBand = estimateOppOptimalMax(oppCharDef);

  const boostSum = computeDiminishingBoostSum(
    player.boostsInPlay,
    dist,
    !!(charDef && charDef.gaugeIsBoostArmory),
  );

  const prefersEdge = !!(charDef && charDef.specialsUltrasStatModsIfAtEdge);
  const atEdge = player.pos === 0 || player.pos === 8;
  const nearEdge = player.pos === 1 || player.pos === 7;
  const center = 1 - Math.abs(player.pos - 4) / 4;
  let cornerTerm = 0;
  let rawCornerPts = 0;
  if (prefersEdge) {
    cornerTerm = atEdge ? 1.0 : nearEdge ? 0.35 : 0;
    rawCornerPts = atEdge ? 0.9 : nearEdge ? 0.3 : 0;
  } else if (atEdge || nearEdge) {
    const raw = atEdge ? 1.0 : 0.42;
    cornerTerm = -raw * (hasEscape ? 0.45 : 1.0);
    rawCornerPts = -(atEdge ? 1.65 : 0.7) * (hasEscape ? 0.45 : 1.0);
  }
  const cornerGeom = 0.4 * center + 0.6 * cornerTerm;

  const isActive = engine.active === player.id ? 1 : 0;
  const deckFatigue = player.reshuffleUsed ? 1.0 / Math.pow(Math.max(1, player.deck.length), 1.35) : 0;
  const exceedBaseScale =
    exceedCost > 0 ? (1.65 + 0.55 * Math.min(6, exceedCost)) / 2.2 : 1.85 / 2.2;
  const exceededOdRaw = player.exceeded
    ? (charDef && charDef.overdrive
        ? Math.min(1.1, 0.65 + 0.35 * ((player.overdrive ? player.overdrive.length : 0) / Math.max(1, exceedCost)))
        : 1.0) * exceedBaseScale
    : 0;
  const exceededOd = charDef && charDef.exceedIsPenalty ? -exceededOdRaw : exceededOdRaw;
  const logSurv = Math.log((life + 4.0) / 4.0);
  const handDim = diminishingHandUtility(player.hand.length, maxHand);
  const exceedReady = !player.exceeded && exceedCost > 0 && gauge >= exceedCost ? 1 : 0;
  const inOppOpt = dist >= 1 && dist <= oppBand.optimalMax;
  const inOppThreat = dist >= 1 && dist <= oppBand.threatMax;

  out[offset + 0] = life / 30;
  out[offset + 1] = logSurv / 2.2;
  out[offset + 2] = life <= 7 ? 1 : 0;
  out[offset + 3] = life <= 7 && inOppThreat ? 1 : 0;
  out[offset + 4] = handDim / 6.5;
  out[offset + 5] = deckFatigue;
  out[offset + 6] = Math.min(3, livePairs) / 2.5;
  out[offset + 7] = cornerGeom;
  out[offset + 8] = rangeFit;
  out[offset + 9] = isActive;
  out[offset + 10] = (player.advantage ? 0.5 : 0) + Math.min(2, player.extraActionsRemaining || 0) * 0.6;
  out[offset + 11] = Math.min(2.5, boostSum) / 2.5;
  out[offset + 12] = Math.min(8, gauge) / 6;
  out[offset + 13] = exceedReady;
  out[offset + 14] = exceededOd;
  out[offset + 15] = hasTokenInPlay(player, opponent, charDef);
  out[offset + 16] = Math.max(-1, Math.min(1, signedStrikeValue));
  out[offset + 17] = isActive === 0 && inOppOpt ? 1 : 0;

  // Analytic neutral equity backbone computed in the same zero-allocation pass
  const phiLife = life + 4.5 * logSurv - (life <= 7 && inOppThreat ? 3.2 : 0);
  const phiCards = handDim - 14.0 * deckFatigue;
  let phiEx = 0.72 * livePairs;
  if (player.chargedCard) phiEx += player.exceeded ? 1.65 : 1.35;
  if (charDef && charDef.hasFuha && Array.isArray(player.fuhaCards) && player.fuhaCards.length > 0) {
    const fc = player.fuhaCards.length;
    phiEx += player.exceeded ? 0.38 * fc : (fc === 1 ? 0.72 : fc === 2 ? 1.32 : 1.80);
  }
  const oppEdgePush = oppCharDef && typeof oppCharDef.edgePushLifeLoss === 'number' ? oppCharDef.edgePushLifeLoss : 0;
  const oppShortPush = (oppCharDef && typeof oppCharDef.shortPushLifeLoss === 'number' && opponent.exceeded)
    ? oppCharDef.shortPushLifeLoss
    : 0;
  const effEdgePush = Math.max(oppEdgePush, oppShortPush);
  const edgePinPenalty = effEdgePush > 0
    ? (atEdge ? -0.55 * effEdgePush : nearEdge ? -0.22 * effEdgePush : 0)
    : 0;
  const phiPos = 0.65 * center + rawCornerPts + edgePinPenalty + 0.9 * rangeFit + computeRange1BrawlerBonus(player, dist, charDef);
  const initTerm =
    (isActive ? 1.45 : inOppOpt ? -1.85 : 0) +
    (player.advantage ? 0.65 : 0) +
    (player.extraActionsRemaining || 0);
  const phiTempo = initTerm + boostSum + 0.55 * gauge + (exceedReady ? 0.85 : 0) + 2.2 * exceededOd;
  return phiLife + phiCards + phiEx + phiPos + phiTempo;
}

export interface OnExceedProbeMeta {
  readonly onExceedMayStrike: boolean;
  readonly onExceedMayAction: boolean;
  readonly onExceedMayHandToGauge: boolean;
  readonly onExceedDraws: number;
  readonly onExceedCloses: number;
  readonly onExceedRetreats: number;
  readonly onExceedPushes: number;
  readonly onExceedHeals: number;
}

export function probeOnExceedMeta(charDef: Record<string, any> | undefined): OnExceedProbeMeta {
  if (!charDef || typeof charDef.onExceed !== 'function') {
    return {
      onExceedMayStrike: false,
      onExceedMayAction: false,
      onExceedMayHandToGauge: false,
      onExceedDraws: 0,
      onExceedCloses: 0,
      onExceedRetreats: 0,
      onExceedPushes: 0,
      onExceedHeals: 0,
    };
  }
  let onExceedDraws = 0;
  let onExceedCloses = 0;
  let onExceedRetreats = 0;
  let onExceedPushes = 0;
  let onExceedHeals = 0;
  let onExceedMayStrike = false;
  let onExceedMayAction = false;
  let onExceedMayHandToGauge = false;
  let uidCounter = 0;

  const makeDummyState = () => {
    const kitDiscard: Record<string, any>[] = [];
    if (Array.isArray(charDef.ultras)) {
      for (const u of charDef.ultras) {
        if (u && u.key) kitDiscard.push({ ...u, uid: `probe_u_${++uidCounter}` });
      }
    }
    if (Array.isArray(charDef.specials)) {
      for (const s of charDef.specials) {
        if (s && s.key) kitDiscard.push({ ...s, uid: `probe_s_${++uidCounter}` });
      }
    }
    const dummyPlayer: Record<string, any> = {
      id: 'p1',
      name: String(charDef.name || 'P1'),
      characterKey: String(charDef.key || ''),
      pos: 0,
      life: 20,
      maxLife: 30,
      hand: [{ key: '__probe_hand__', name: 'Probe', uid: 'probe_h1', type: 'normal', range: [1, 3], pow: 4, spd: 4 }],
      deck: [],
      discard: kitDiscard,
      gauge: [],
      overdrive: [],
      sealedCards: [],
      boostsInPlay: [],
      fuhaCards: [],
      chargedCard: null,
      exceeded: true,
      turnState: {},
      strikeState: {},
    };
    const dummyOpp: Record<string, any> = {
      id: 'p2',
      name: 'P2',
      pos: 8,
      life: 20,
      maxLife: 30,
      hand: [],
      deck: [],
      discard: [],
      gauge: [],
      boostsInPlay: [],
      turnState: {},
      strikeState: {},
    };
    return { dummyPlayer, dummyOpp };
  };

  const makeDummyEngine = (
    dummyPlayer: Record<string, any>,
    dummyOpp: Record<string, any>,
    recordMetrics: boolean,
  ): Record<string, any> => ({
    draw(p: any, n: number) {
      if (recordMetrics && p === dummyPlayer) onExceedDraws += Number(n) || 0;
    },
    closeSelf(p: any, _o: any, n: number) {
      if (recordMetrics && p === dummyPlayer) onExceedCloses += Number(n) || 0;
    },
    advanceSelf(p: any, _o: any, n: number) {
      if (recordMetrics && p === dummyPlayer) onExceedCloses += Number(n) || 0;
    },
    pullTowardWithoutPassing(_o: any, p: any, n: number) {
      if (recordMetrics && p === dummyPlayer) onExceedCloses += Number(n) || 0;
    },
    pushToward(_o: any, p: any, n: number) {
      if (recordMetrics && p === dummyPlayer) onExceedCloses += Number(n) || 0;
    },
    retreatSelf(p: any, _o: any, n: number) {
      if (recordMetrics && p === dummyPlayer) onExceedRetreats += Number(n) || 0;
    },
    pushAway(_o: any, p: any, n: number) {
      if (recordMetrics && p === dummyPlayer) onExceedPushes += Number(n) || 0;
    },
    gainLife(p: any, n: number) {
      if (recordMetrics && p === dummyPlayer) onExceedHeals += Number(n) || 0;
    },
    shuffleDiscardIntoDeck() {},
    consumeKnownHandKey() {},
    getEmptyPoisonCloudSpaces: () => [],
    chooseDefaultPoisonCloudSpaces: () => [],
    placePoisonCloud() {},
    simulateAdvance(pos: number, oppPos: number, steps: number) {
      const dir = pos <= oppPos ? 1 : -1;
      const next = Math.max(0, Math.min(8, pos + dir * (Number(steps) || 0)));
      return { pos: next, force: Number(steps) || 0 };
    },
    spaceWord: (n: number) => `${n} space${n === 1 ? '' : 's'}`,
    nextUid: () => `probe_uid_${++uidCounter}`,
    logMsg() {},
    range: (a: any, b: any) => Math.abs((a?.pos ?? 0) - (b?.pos ?? 8)),
    other: (id: string) => (id === 'p1' ? 'p2' : 'p1'),
    P: (id: string) => (id === 'p1' ? dummyPlayer : dummyOpp),
  });

  try {
    const { dummyPlayer, dummyOpp } = makeDummyState();
    const dummyEngine = makeDummyEngine(dummyPlayer, dummyOpp, true);
    const res = charDef.onExceed(dummyEngine, dummyPlayer, dummyOpp, {});
    if (res && typeof res === 'object') {
      if (res.mayStrike) onExceedMayStrike = true;
      if (res.mayAction) onExceedMayAction = true;
      if (res.mayHandToGauge) onExceedMayHandToGauge = true;
    }
  } catch {
    // Ignore character-specific hooks that require extra engine fields
  }

  if (!onExceedMayHandToGauge) {
    try {
      const { dummyPlayer, dummyOpp } = makeDummyState();
      const dummyEngine = makeDummyEngine(dummyPlayer, dummyOpp, false);
      const resDeferred = charDef.onExceed(dummyEngine, dummyPlayer, dummyOpp, { deferHandToGauge: true });
      if (resDeferred && typeof resDeferred === 'object' && resDeferred.mayHandToGauge) {
        onExceedMayHandToGauge = true;
      }
    } catch {
      // Ignore
    }
  }

  return {
    onExceedMayStrike,
    onExceedMayAction,
    onExceedMayHandToGauge,
    onExceedDraws,
    onExceedCloses,
    onExceedRetreats,
    onExceedPushes,
    onExceedHeals,
  };
}
