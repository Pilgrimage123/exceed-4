/**
 * Exceed Fighting System — Layer 3: ForcePruner & Canonical Neutral Macro-Action Generator
 *
 * Collapses the combinatorial 2^|H| Force-payment space into <= 16 canonical macro-actions
 * per turn with bound `{ targetSpace, forceCardKeys, boostChoice, cancelPlan }` payloads.
 * Strictly obeys ADR-0004 (Information Set boundary: never reads opponent's hidden hand/deck).
 */

import {
  cardHasHitExceedBonus,
  computeBoostPortfolioSynergy,
  countHelpfulOwnBoosts,
  getEffectiveCardGaugeCost,
  isHighValueFreeContinuousBoost,
  probeOnExceedMeta,
} from '../calibration/features.ts';
import {
  canCardReachAtDist,
  canCardReachAtDistWithSetOption,
  getBoostEffectSummary,
  getCancelBehaviorInfo,
  scoreContinuousBoostCard,
} from '../layer2/evaluator.ts';
import { evaluateRelativePosition } from '../layer2/position-kernel.ts';
import type {
  Layer2CardInstance,
  Layer2EngineInstance,
  Layer2EnginePlayer,
} from '../layer2/types.ts';
import type { EngineGlobals, LegalNeutralAction, NeutralActionPayload } from '../worker/protocol.ts';
import type {
  CancelPlanSpec,
  ForcePaymentEntry,
  ForcePaymentPlan,
  NeutralMacroAction,
} from './types.ts';

export interface ForceMrvContext {
  readonly engine: Layer2EngineInstance;
  readonly player: Layer2EnginePlayer;
  readonly opp: Layer2EnginePlayer;
  readonly targetDist: number;
  readonly handCounts: ReadonlyMap<string, number>;
  readonly gaugeCount: number;
  readonly exceedCost: number;
  readonly maxHandSize: number;
  readonly afterEndTurnDraw: boolean;
  readonly lethalDanger: boolean;
  readonly totalForce?: number;
  readonly charDef: Record<string, any> | undefined;
}

function cardCanReach(
  card: Layer2CardInstance,
  dist: number,
  player: Layer2EnginePlayer,
  opp: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
  remForce: number,
  gaugeCount: number,
): boolean {
  return canCardReachAtDistWithSetOption(card, dist, player, opp, charDef, remForce, gaugeCount, true);
}

interface BoostTextFlags {
  readonly returnsGaugeToHand: boolean;
  readonly discardToGaugeMax: number;
  readonly discardToHand: boolean;
  readonly handToGauge: boolean;
}

const BOOST_TEXT_FLAGS_CACHE = new WeakMap<object, BoostTextFlags>();
const NO_BOOST_TEXT_FLAGS: BoostTextFlags = {
  returnsGaugeToHand: false,
  discardToGaugeMax: 0,
  discardToHand: false,
  handToGauge: false,
};

function getBoostTextFlags(card: Layer2CardInstance): BoostTextFlags {
  const cached = BOOST_TEXT_FLAGS_CACHE.get(card);
  if (cached !== undefined) return cached;
  const text = card.boostText;
  if (!text) {
    BOOST_TEXT_FLAGS_CACHE.set(card, NO_BOOST_TEXT_FLAGS);
    return NO_BOOST_TEXT_FLAGS;
  }
  const returnsGaugeToHand =
    text.includes('Gauge') && /returns?\s+all\s+cards\s+from\s+your\s+Gauge\s+to\s+your\s+hand/i.test(text);
  let discardToGaugeMax = 0;
  if (text.includes('discard') && text.includes('Gauge')) {
    const m = /add\s+(?:the\s+top\s+(\d+)\s+cards?|a\s+card|\s*(\d+)\s+cards?)\s+(?:of|from)(?:\s+your)?\s+discard(?:\s+pile)?\s+to(?:\s+your)?\s+Gauge/i.exec(text);
    if (m) discardToGaugeMax = parseInt(m[1] || m[2] || '1', 10) || 1;
  }
  const discardToHand =
    text.includes('discard') &&
    text.includes('hand') &&
    /return\s+(?:a|\d+)\s+(?:card|cards|special|specials)\s+from\s+your\s+discard(?:\s+pile)?\s+to\s+your\s+hand/i.test(text);
  const boostObj = card.boost as Record<string, any> | undefined;
  const handToGauge =
    (boostObj && boostObj.choice && boostObj.choice.kind === 'optional_hand_to_gauge') ||
    (text.includes('hand') &&
      text.includes('Gauge') &&
      /add\s+(?:up\s+to\s+)?(?:\d+|a)\s+cards?\s+from\s+(?:your\s+)?hand\s+to\s+(?:your\s+)?Gauge/i.test(text));
  const flags: BoostTextFlags =
    !returnsGaugeToHand && discardToGaugeMax === 0 && !discardToHand && !handToGauge
      ? NO_BOOST_TEXT_FLAGS
      : { returnsGaugeToHand, discardToGaugeMax, discardToHand, handToGauge };
  BOOST_TEXT_FLAGS_CACHE.set(card, flags);
  return flags;
}

interface MrvTextFlags {
  readonly gaugeScaleSpd: boolean;
  readonly discardScalePow: boolean;
  readonly spendScalePow: boolean;
  readonly hitAdvantage: boolean;
}

const MRV_TEXT_FLAGS_CACHE = new WeakMap<object, MrvTextFlags>();
const NO_MRV_TEXT_FLAGS: MrvTextFlags = {
  gaugeScaleSpd: false,
  discardScalePow: false,
  spendScalePow: false,
  hitAdvantage: false,
};

function getMrvTextFlags(card: Layer2CardInstance): MrvTextFlags {
  const cached = MRV_TEXT_FLAGS_CACHE.get(card);
  if (cached !== undefined) return cached;
  const text = card.text;
  if (!text) {
    MRV_TEXT_FLAGS_CACHE.set(card, NO_MRV_TEXT_FLAGS);
    return NO_MRV_TEXT_FLAGS;
  }
  const gaugeScaleSpd =
    text.includes('Gauge') &&
    (/For\s+each\s+card\s+in\s+Gauge,\s*\+\d+\s+SPD/i.test(text) ||
      /\+\d+\s+ARM\s+for\s+each\s+card\s+in\s+(?:your\s+)?Gauge/i.test(text));
  const discardScalePow =
    text.includes('discard') && /\+1\s*POW\s+for\s+each\s+card\s+in\s+your\s+discard/i.test(text);
  const spendScalePow =
    text.includes('POW') &&
    (text.includes('spend') || text.includes('Spend')) &&
    /spend\s+up\s+to\s+[\{\[]\d+[\}\]][^\n]*\+\d+\s*POW/i.test(text) &&
    !!(card.hooks && (card.hooks.beforeGaugeSpend || card.hooks.optionalForceSpendForPow || card.hooks.beforeOptionalForceSpendForPow));
  const hitAdvantage = text.includes('Advantage') && /Hit:\s*[^\n]*\bAdvantage\b/i.test(text);
  const flags: MrvTextFlags =
    !gaugeScaleSpd && !discardScalePow && !spendScalePow && !hitAdvantage
      ? NO_MRV_TEXT_FLAGS
      : { gaugeScaleSpd, discardScalePow, spendScalePow, hitAdvantage };
  MRV_TEXT_FLAGS_CACHE.set(card, flags);
  return flags;
}

const BOOST_GATED_PASSIVE_CACHE = new WeakMap<object, boolean>();
const R1_PASSIVE_SPIKE_CACHE = new WeakMap<object, { innate: number; exceeded: number }>();

function getR1PassiveSpikeBonus(charDef: Record<string, any> | undefined, exceeded: boolean): number {
  if (!charDef || typeof charDef.attackStatMods !== 'function') return 0;
  let cached = R1_PASSIVE_SPIKE_CACHE.get(charDef);
  if (!cached) {
    const sample = { type: 'special', pow: 4, spd: 4, arm: 0, grd: 0, alwaysMiss: false };
    const evalGap = (exc: boolean): number => {
      try {
        const m1 = (charDef.attackStatMods({ exceeded: exc, boostsInPlay: [] }, sample, { initiator: true, dist: 1 }) || {}) as Record<string, any>;
        const m2 = (charDef.attackStatMods({ exceeded: exc, boostsInPlay: [] }, sample, { initiator: true, dist: 2 }) || {}) as Record<string, any>;
        const powDiff = (Number(m1.pow) || 0) - (Number(m2.pow) || 0);
        const iaGain = m1.ignoreArmor && !m2.ignoreArmor ? 1 : 0;
        if (powDiff <= 0 && iaGain === 0) return 0;
        return Math.min(0.85, (iaGain ? 0.40 : 0) + Math.max(0, powDiff) * 0.125);
      } catch {
        return 0;
      }
    };
    cached = { innate: evalGap(false), exceeded: evalGap(true) };
    R1_PASSIVE_SPIKE_CACHE.set(charDef, cached);
  }
  return exceeded ? cached.exceeded : cached.innate;
}

function hasBoostGatedCharPassive(charDef: Record<string, any> | undefined): boolean {
  if (!charDef) return false;
  const hit = BOOST_GATED_PASSIVE_CACHE.get(charDef);
  if (hit !== undefined) return hit;
  let result = Boolean(
    charDef.gaugeIsBoostArmory ||
    charDef.mayStrikeAfterContinuousBoost ||
    charDef.attackRangeBonus ||
    charDef.pushPullBoostLifeLoss,
  );
  if (!result && typeof charDef.attackStatMods === 'function') {
    const sample = { type: 'special', pow: 4, spd: 4, arm: 0, grd: 0, alwaysMiss: false };
    try {
      for (const exc of [false, true]) {
        const m0 = charDef.attackStatMods({ exceeded: exc, boostsInPlay: [] }, sample, { initiator: true, dist: 2 }) || {};
        const m1 = charDef.attackStatMods({ exceeded: exc, boostsInPlay: [{}] }, sample, { initiator: true, dist: 2 }) || {};
        if (
          (Number(m1.pow) || 0) > (Number(m0.pow) || 0) ||
          (Number(m1.spd) || 0) > (Number(m0.spd) || 0) ||
          (Number(m1.arm) || 0) > (Number(m0.arm) || 0) ||
          (Number(m1.grd) || 0) > (Number(m0.grd) || 0)
        ) {
          result = true;
          break;
        }
      }
    } catch {
      // Ignore hooks needing extra runtime state
    }
  }
  BOOST_GATED_PASSIVE_CACHE.set(charDef, result);
  return result;
}

const OPP_IGNORE_ARMOR_CACHE = new WeakMap<object, boolean>();

function oppHasIgnoreArmorAttack(oppCharDef: Record<string, any> | undefined): boolean {
  if (!oppCharDef) return false;
  const cached = OPP_IGNORE_ARMOR_CACHE.get(oppCharDef);
  if (cached !== undefined) return cached;
  let found = false;
  const lists = [oppCharDef.specials, oppCharDef.ultras];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c) continue;
      if (
        (c.hooks && c.hooks.ignoreArmor) ||
        (typeof c.text === 'string' && /Ignore\s+Armor/i.test(c.text))
      ) {
        found = true;
        break;
      }
    }
    if (found) break;
  }
  OPP_IGNORE_ARMOR_CACHE.set(oppCharDef, found);
  return found;
}

export function estimateQuickBoostValue(
  card: Layer2CardInstance,
  player: Layer2EnginePlayer,
  opp: Layer2EnginePlayer,
  dist: number,
  engine: Layer2EngineInstance,
  charDef?: Record<string, any>,
  oppCharDef?: Record<string, any>,
): number {
  const b = card && card.boost;
  if (!b) return 0;
  const isOppBoostDiscard = !!(b.discardsOppBoost || (b.choice && b.choice.kind === 'boost_target'));
  const bSum = getBoostEffectSummary(card, dist);
  const btFlags = getBoostTextFlags(card);
  const staticCont = scoreContinuousBoostCard(card, dist);
  const effStaticCont = (b as Record<string, any>).targetPlayer === 'opponent' ? -staticCont : staticCont;
  let v = effStaticCont;
  const hasDiscardToHandEffect = !!(
    typeof b.resolve === 'function' &&
    btFlags.discardToHand &&
    !b.optionalForceSpend &&
    (/Specials?\s+from\s+your\s+discard/i.test(String((card as Record<string, any>).boostText || ''))
      ? player.discard.some((dc) => dc && dc.type === 'special')
      : player.discard.length > 0)
  );
  const hasRealBoostEffect =
    effStaticCont !== 0 ||
    bSum.draw > 0 ||
    bSum.advance > 0 ||
    bSum.close > 0 ||
    bSum.retreat > 0 ||
    bSum.push > 0 ||
    bSum.pull > 0 ||
    bSum.gainGauge > 0 ||
    (bSum.gainLife || 0) > 0 ||
    (bSum.gainKunai || 0) > 0 ||
    (player.chargedCard && (bSum.drawIfCharged || 0) > 0) ||
    !!bSum.bonusAction ||
    !!bSum.triggersStrike ||
    !!bSum.placeEddie ||
    !!bSum.forceExceed ||
    !!bSum.sealedToHand ||
    !!bSum.revivesContinuousBoost ||
    (bSum.discardToGaugeMax || 0) > 0 ||
    !!b.grantsBeforeInteractiveMove ||
    !!b.beforeOptionalGaugeSpend ||
    !!b.sharedBeforeAdvance ||
    !!b.optionalForceSpend ||
    !!b.choice ||
    hasDiscardToHandEffect ||
    !!(btFlags.returnsGaugeToHand && player.gauge.length > 0);
  if (b.continuous) {
    if (hasRealBoostEffect) v += 0.3;
    // Armory fighters whose cards scale off Boosts in play (e.g., Jack-O) value continuous boosts higher
    // only when deploying their initial boost, preventing endless passive boost stacking
    if (hasBoostGatedCharPassive(charDef) && countHelpfulOwnBoosts(player, dist) === 0) {
      v += 0.45;
    }
    const gaugeNow = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
    const excCostNow = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
    const hasSpdThresholdInPlay = player.boostsInPlay.some((be) => be && be.card && be.card.boost && be.card.boost.spdBonusIfBonusPowAtLeast);
    const hasDoublePowInPlay = player.boostsInPlay.some((be) => be && be.card && be.card.boost && be.card.boost.doublePositivePowBonuses);
    let posPowBoostSum = 0;
    for (const be of player.boostsInPlay) {
      const bb = be && be.card && be.card.boost;
      const pMod = bb ? ((bb.statMods && bb.statMods.pow) || bb.pow || 0) : 0;
      if (pMod > 0) posPowBoostSum += pMod;
    }
    const keyCountsHand = new Map<string, number>();
    for (const hc of player.hand) {
      if (hc.uid !== card.uid && !hc.alwaysMiss && getEffectiveCardGaugeCost(engine, player, hc) <= gaugeNow) {
        keyCountsHand.set(hc.key, (keyCountsHand.get(hc.key) || 0) + 1);
      }
    }
    let hasExPairInHand = false;
    for (const cnt of keyCountsHand.values()) {
      if (cnt >= 2) { hasExPairInHand = true; break; }
    }
    const critPowBonus = (charDef && charDef.grantsMutualCriticalPow && gaugeNow >= 1 && (player.exceeded || gaugeNow > excCostNow || posPowBoostSum >= 1 || hasDoublePowInPlay || hasExPairInHand))
      ? (player.exceeded ? 3 : 2)
      : 0;
    const maxReachablePosPow = (posPowBoostSum + critPowBonus + (hasExPairInHand ? 1 : 0)) * (hasDoublePowInPlay ? 2 : 1);
    if (b.spdBonusIfBonusPowAtLeast) {
      const thresh = Number((b.spdBonusIfBonusPowAtLeast as Record<string, any>).threshold) || 3;
      if (!hasSpdThresholdInPlay && maxReachablePosPow >= thresh) {
        v += 0.85;
      } else {
        v = Math.max(0, v - 0.65);
      }
    }
    if (b.doublePositivePowBonuses) {
      if (hasDoublePowInPlay) {
        return 0; // Second doublePositivePowBonuses in play is a mechanical no-op
      }
      const rawPosPow = posPowBoostSum + critPowBonus + (hasExPairInHand ? 1 : 0);
      if (rawPosPow >= 2 || (rawPosPow >= 1 && hasSpdThresholdInPlay)) {
        v += 0.75 + (hasSpdThresholdInPlay ? 0.35 : 0);
      } else {
        v = Math.max(0, v - 0.65);
      }
    }
    if ((((b.statMods && b.statMods.pow) || b.pow || 0) > 0) && (hasSpdThresholdInPlay || hasDoublePowInPlay)) {
      v += 0.45;
    }
    const boostPowMod = Number((b.statMods && b.statMods.pow) || b.pow || 0);
    const boostSpdMod = Number((b.statMods && b.statMods.spd) || b.spd || 0);
    const preHandAfter = Math.max(0, player.hand.length - 1 - (Number(b.force) || 0));
    const preLowThresh =
      bSum.lowHandThreshold !== undefined
        ? bSum.lowHandThreshold
        : (typeof (card as Record<string, any>).boostText === 'string' &&
            /3\s+or\s+fewer\s+cards\s+in\s+hand/i.test((card as Record<string, any>).boostText)
            ? 3
            : undefined);
    const preLowHandBlocked = preLowThresh !== undefined && preHandAfter > preLowThresh;
    if (!preLowHandBlocked && (boostPowMod > 0 || boostSpdMod > 0)) {
      let fastAtkCount = 0;
      let slowHeavyCount = 0;
      for (let hi = 0; hi < player.hand.length; hi++) {
        const hc = player.hand[hi];
        if (!hc || hc.uid === card.uid || hc.alwaysMiss) continue;
        if (getEffectiveCardGaugeCost(engine, player, hc) > gaugeNow) continue;
        if ((hc.spd || 0) >= 5) fastAtkCount++;
        else if ((hc.spd || 0) >= 2 && (hc.spd || 0) <= 4 && (hc.pow || 0) >= 5) slowHeavyCount++;
      }
      if (boostPowMod > 0 && fastAtkCount > 0) {
        v += 0.22 * Math.min(2, fastAtkCount);
      }
      if (boostSpdMod > 0 && slowHeavyCount > 0) {
        v += 0.24 * Math.min(2, slowHeavyCount);
      }
    }
    if (b.continuous && (b as Record<string, any>).targetPlayer !== 'opponent' && boostSpdMod <= -2) {
      const resolvedOppDef =
        oppCharDef || ((globalThis as Record<string, any>).CHARACTERS ? (globalThis as Record<string, any>).CHARACTERS[opp.characterKey] : undefined);
      if (oppHasIgnoreArmorAttack(resolvedOppDef)) {
        v -= 0.50;
      }
      if ((card as Record<string, any>).spdPerGaugeCard && gaugeNow >= 2 && canCardReachAtDist(card, dist, player, opp, charDef)) {
        v -= 0.85;
      }
      const hasArmOrGrdBoost = player.boostsInPlay.some((be) => {
        const bb = be && be.card && be.card.boost;
        return !!bb && (((bb.statMods && bb.statMods.arm) || 0) > 0 || ((bb.statMods && bb.statMods.grd) || 0) >= 3);
      });
      let slowHandCount = 0;
      for (let hi = 0; hi < player.hand.length; hi++) {
        const hc = player.hand[hi];
        if (!hc || hc.uid === card.uid || hc.alwaysMiss) continue;
        if (getEffectiveCardGaugeCost(engine, player, hc) > gaugeNow) continue;
        if ((hc.spd || 0) <= 3) slowHandCount++;
      }
      if (hasArmOrGrdBoost || slowHandCount >= 2) {
        v -= 0.30;
      }
    }
    if (b.continuous && (b as Record<string, any>).targetPlayer !== 'opponent' && !b.triggersStrike && !bSum.triggersStrike) {
      const boostArmMod = Number((b.statMods && b.statMods.arm) || b.arm || 0);
      if (dist >= 3 && boostArmMod >= 2 && boostPowMod <= 0 && boostSpdMod <= 0) {
        v -= 0.70;
      }
      if (!b.bonusAction && card.type === 'ultra' && cardHasHitExceedBonus(card)) {
        const effUltraCost = getEffectiveCardGaugeCost(engine, player, card);
        if ((!player.exceeded && gaugeNow >= 2) || (player.exceeded && gaugeNow >= Math.max(0, effUltraCost - 1))) {
          v -= 0.90;
        } else if (dist >= 3) {
          v -= 0.45;
        }
      }
    }
    if (b.continuous && (b as Record<string, any>).targetPlayer !== 'opponent' && ((b.rangeMinBonus || 0) > 0 || (b.grantsBeforeRetreat || 0) > 0)) {
      const fitWithout = handRangeFitAtDist(player, opp, dist, charDef, card.uid, false, engine);
      const simPlayerWithBoost: Layer2EnginePlayer = { ...player, boostsInPlay: [...player.boostsInPlay, { card }] };
      const fitWith = handRangeFitAtDist(simPlayerWithBoost, opp, dist, charDef, card.uid, false, engine);
      if (fitWithout > 0 && fitWith === 0) v -= 1.25;
      else if (fitWith < fitWithout) v -= 0.45 * (fitWithout - fitWith);
    }
    if (b.beforeOptionalGaugeSpend && gaugeNow === 0 && !(charDef && typeof charDef.gaugeCostsFree === 'function' && charDef.gaugeCostsFree(player))) {
      v = Math.max(0.05, v - 0.35);
    }
    if (b.toGaugeIfHitThisStrike && !player.exceeded && gaugeNow < excCostNow) {
      v += 0.3;
    }
    // Multiplicative boost-portfolio synergy delta (range-shifting x hand distribution, discard recursion pipeline, POW/SPD battery)
    if (b.sharedBeforeAdvance || (b.rangeMinBonus || 0) > 0 || (b.grantsBeforeRetreat || 0) > 0 || b.doublePositivePowBonuses || b.spdBonusIfBonusPowAtLeast) {
      const baseSyn = computeBoostPortfolioSynergy(player.boostsInPlay, player, dist, charDef, gaugeNow, excCostNow, { excludeUid: card.uid, engine });
      const nextSyn = computeBoostPortfolioSynergy(player.boostsInPlay, player, dist, charDef, gaugeNow, excCostNow, { extraBoostCard: card, excludeUid: card.uid, engine });
      const synDelta = nextSyn - baseSyn;
      if (b.sharedBeforeAdvance) {
        v += synDelta * 0.65;
      } else if (synDelta > 0 && (b.doublePositivePowBonuses || b.spdBonusIfBonusPowAtLeast)) {
        v += Math.min(0.45, synDelta * 0.35);
      }
    }
  }
  if (bSum.revivesContinuousBoost) {
    const gaugeNowRev = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
    const excCostRev = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
    const baseSyn = computeBoostPortfolioSynergy(player.boostsInPlay, player, dist, charDef, gaugeNowRev, excCostRev, { excludeUid: card.uid, engine });
    const nextSyn = computeBoostPortfolioSynergy(player.boostsInPlay, player, dist, charDef, gaugeNowRev, excCostRev, { extraBoostCard: card, excludeUid: card.uid, engine });
    v += (nextSyn - baseSyn) * 0.75;
  }
  if (b.choice && b.choice.kind === 'deck_look') {
    if (player.deck.length >= 2 && !(player.reshuffleUsed && player.deck.length <= 3)) {
      v += 0.55 + (player.hand.length <= 3 ? 0.35 : 0);
    } else if (player.reshuffleUsed && player.deck.length <= 3) {
      v -= 0.45;
    }
  }
  const isRequiresEdgeBlocked = !!(b.choice && b.choice.requiresEdge && player.pos !== 0 && player.pos !== 8);
  const handAfterBoostBase = Math.max(0, player.hand.length - 1 - (Number(b.force) || 0));
  const lowHandThresh =
    bSum.lowHandThreshold !== undefined
      ? bSum.lowHandThreshold
      : (typeof (card as Record<string, any>).boostText === 'string' &&
          /3\s+or\s+fewer\s+cards\s+in\s+hand/i.test((card as Record<string, any>).boostText)
          ? 3
          : undefined);
  const isLowHandBoostBlocked = lowHandThresh !== undefined && handAfterBoostBase > lowHandThresh;
  const effDrawRaw = isLowHandBoostBlocked ? (bSum.highHandDraw ?? 0) : bSum.draw;
  const rawDrawAmt = bSum.resetHandTarget
    ? bSum.resetHandTarget - handAfterBoostBase
    : effDrawRaw;
  const drawAmt = isLowHandBoostBlocked ? (bSum.highHandDraw ?? 0) : rawDrawAmt;
  if (drawAmt > 0) {
    if (player.reshuffleUsed && player.deck.length <= Math.max(2, drawAmt + 1)) {
      v -= 0.85;
    } else {
      v += 0.35 * drawAmt;
    }
  } else if (drawAmt < 0 && bSum.resetHandTarget) {
    v += 0.45 * drawAmt;
  }
  if (bSum.returnsToHand && effDrawRaw > 0 && !(player.reshuffleUsed && player.deck.length <= 3)) {
    v += 0.5;
  }
  if (
    bSum.drawIfOppMoreHand &&
    opp.hand.length > handAfterBoostBase &&
    !(player.reshuffleUsed && player.deck.length <= 2)
  ) {
    v += 0.35 * bSum.drawIfOppMoreHand;
  }
  const hasBlankGaugeBounce = !!(btFlags.returnsGaugeToHand && player.gauge.length === 0);
  const effBonusAction = isLowHandBoostBlocked ? !!(b.bonusAction || bSum.highHandBonusAction) : !!(b.bonusAction || bSum.bonusAction);
  if (!hasBlankGaugeBounce && effBonusAction) v += 0.7;
  if (bSum.forceExceed && !player.exceeded && !(charDef && charDef.exceedIsPenalty)) v += 1.25;
  if (bSum.selfDamage && bSum.selfDamage > 0) {
    const dmgScale = player.life <= 8 ? 0.55 : player.life <= 15 ? 0.32 : 0.16;
    v -= dmgScale * bSum.selfDamage;
  }
  if (bSum.oppDraw && bSum.oppDraw > 0) {
    // Soften opponent-draw penalty slightly when the boost triggers a follow-up Strike with movement.
    const penaltyPerDraw = (b.triggersStrike || bSum.triggersStrike) ? 0.55 : 1.1;
    v -= penaltyPerDraw * bSum.oppDraw;
  }
  if (bSum.gainLife && bSum.gainLife > 0 && player.life < player.maxLife) {
    const missing = player.maxLife - player.life;
    const healScale = player.life <= 10 ? 0.55 : player.life <= 18 ? 0.35 : 0.2;
    v += healScale * Math.min(missing, bSum.gainLife);
  }
  if (bSum.oppLifeLoss && bSum.oppLifeLoss > 0) {
    const burnScale = opp.life <= 8 ? 0.65 : 0.45;
    v += burnScale * Math.min(opp.life, bSum.oppLifeLoss);
  }
  if (bSum.drawIfCharged && bSum.drawIfCharged > 0 && player.chargedCard && !(player.reshuffleUsed && player.deck.length <= 2)) {
    v += 0.35 * bSum.drawIfCharged;
  }
  if (bSum.gainKunai && bSum.gainKunai > 0) {
    const curK = Number((player as unknown as Record<string, any>).kunai) || 0;
    if (curK < 5) {
      const lowNeed = Math.max(0, Math.min(bSum.gainKunai, 3 - curK));
      const highNeed = Math.max(0, Math.min(bSum.gainKunai - lowNeed, 5 - Math.max(curK, 3)));
      v += 0.35 * lowNeed + 0.18 * highNeed;
    }
  }
  if (bSum.placesWhirlwind) {
    v += (player as unknown as Record<string, any>).whirlwindPos == null ? 0.45 : 0.22;
  }
  if (bSum.placesPoisonCloud) v += 0.35;
  if (charDef && charDef.usesMines && b.continuous) {
    const activeMines = Array.isArray((player as unknown as Record<string, any>).mines)
      ? ((player as unknown as Record<string, any>).mines as number[]).length
      : 0;
    if (activeMines < 2) v += 0.45;
  }
  if (bSum.teleportsBehind) {
    const behind = opp.pos + (player.pos < opp.pos ? 1 : -1);
    if (behind >= 0 && behind <= 8) v += 0.45;
  }
  if (bSum.oppHandDiscard && opp.hand.length > 0) v += 0.65;
  if (bSum.placeEddie && player.eddiePos == null) v += 0.45;
  if (bSum.sealedToHand && Array.isArray(player.sealedCards) && player.sealedCards.length > 0) v += 0.55;
  const hasRealStrikeExtra =
    staticCont !== 0 ||
    bSum.draw !== 0 ||
    bSum.advance > 0 ||
    bSum.close > 0 ||
    bSum.retreat > 0 ||
    bSum.push > 0 ||
    bSum.pull > 0 ||
    bSum.teleportsBehind ||
    bSum.placesPoisonCloud ||
    bSum.gainGauge > 0 ||
    (bSum.gainLife || 0) > 0 ||
    (bSum.gainKunai || 0) > 0 ||
    !!b.toGaugeAfterStrike ||
    !!b.opponentSetsFirst ||
    !!b.toFuhaInstead ||
    !!b.choice ||
    !!b.optionalForceSpend ||
    hasDiscardToHandEffect;
  if (!isRequiresEdgeBlocked && hasRealStrikeExtra && (b.triggersStrike || bSum.triggersStrike || (b.conditionalTriggersStrikeIfCharged && player.chargedCard))) {
    v += 0.45;
  }
  if (isOppBoostDiscard) {
    const canTargetSelf = !!(b.discardsAnyContinuousBoost || (b.choice && b.choice.includeSelf));
    let bestSwing = 0;
    for (const be of opp.boostsInPlay) {
      const sv = scoreContinuousBoostCard(be.card, dist);
      if (sv > bestSwing) bestSwing = sv;
    }
    if (canTargetSelf) {
      for (const be of player.boostsInPlay) {
        const sv = scoreContinuousBoostCard(be.card, dist);
        const isHostile = sv < -0.1 || !!(be && (be as Record<string, any>).ownerId && (be as Record<string, any>).ownerId !== player.id);
        if (isHostile) {
          const swing = Math.max(0.55, -sv);
          if (swing > bestSwing) bestSwing = swing;
        }
      }
    }
    if (bestSwing > 0) {
      v += Math.max(0.85, Math.min(1.6, bestSwing * 1.15));
    } else if (opp.boostsInPlay.length > 0) {
      v += 1.0;
    }
  }
  if (b.discardsAllContinuousBoosts) {
    let oppSum = 0;
    for (const be of opp.boostsInPlay) oppSum += Math.max(0.3, scoreContinuousBoostCard(be.card, dist));
    let ownSum = 0;
    for (const be of player.boostsInPlay) ownSum += scoreContinuousBoostCard(be.card, dist);
    v += oppSum - ownSum * 0.9;
  }
  if (b.conditionalMayTriggerStrike && dist <= 3) v += 0.45;
  if (b.optionalForceSpend && !b.triggersStrike && b.optionalForceSpend.min === 0) {
    const needGauge = !player.exceeded && player.gauge.length < (engine.exceedCostFor ? engine.exceedCostFor(player) : 3);
    if (player.life < player.maxLife || needGauge) v += 0.55;
  }
  if (
    b.optionalForceSpend &&
    b.optionalForceSpend.max > 0 &&
    !b.bonusAction &&
    typeof b.resolve === 'function' &&
    bSum.draw === 0 &&
    bSum.push === 0
  ) {
    const runProbe = (spendAmt: number) => {
      let probeDraw = 0;
      let probePush = 0;
      let probePull = 0;
      let probeClose = 0;
      let probeRetreat = 0;
      let probeGauge = 0;
      const startHandLen = 0;
      const dummyPlayer = {
        pos: 4,
        hand: [] as any[],
        deck: [1, 2, 3, 4],
        discard: [
          { uid: '__probe_d1', type: 'special', name: 'd1' },
          { uid: '__probe_d2', type: 'special', name: 'd2' },
        ],
        gauge: [] as any[],
        boostsInPlay: [] as any[],
        sealedCards: [] as any[],
        fuhaCards: [] as any[],
        kunai: 0,
        whirlwindPos: null as number | null,
        poisonClouds: [] as number[],
      };
      const dummyOpp = {
        pos: Math.min(8, 4 + Math.max(1, Math.min(7, dist))),
        hand: [] as any[],
        deck: [] as any[],
        discard: [] as any[],
        gauge: [] as any[],
        boostsInPlay: [] as any[],
        sealedCards: [] as any[],
      };
      const dummyEngine = {
        opponentOf: () => dummyOpp,
        range: () => Math.abs(dummyPlayer.pos - dummyOpp.pos),
        draw: (_p: unknown, n: number) => {
          probeDraw += n || 0;
        },
        pushAway: (_p: unknown, _o: unknown, n: number) => {
          probePush += n || 0;
        },
        pullOpp: (_p: unknown, _o: unknown, n: number) => {
          probePull += n || 0;
        },
        pullTowardWithoutPassing: (_p: unknown, _o: unknown, n: number) => {
          probePull += n || 0;
        },
        pushToward: (_p: unknown, _o: unknown, n: number) => {
          probePull += n || 0;
        },
        gainGauge: (_p: unknown, n: number) => {
          probeGauge += n || 0;
        },
        advanceSelf: () => 0,
        closeSelf: (_p: unknown, _o: unknown, n: number) => {
          probeClose += n || 0;
          return n || 0;
        },
        retreatSelf: (_p: unknown, _o: unknown, n: number) => {
          probeRetreat += n || 0;
          return n || 0;
        },
        placeSelf: () => {},
        getAdjacentEmptySpaces: () => [],
        chooseDefaultAdjacentTeleportSpace: () => null,
        resolveOppHandDiscard: () => {},
        discardAllHand: () => {},
        discardFromHand: () => {},
        discardFromGauge: () => {},
        logMsg: () => {},
      };
      try {
        b.resolve({
          engine: dummyEngine,
          player: dummyPlayer,
          opponent: dummyOpp,
          bonusForceSpent: spendAmt,
          bonusAction: false,
        });
      } catch {
        // Ignore probe errors on complex stateful resolve hooks
      }
      const probeDiscardToHand = Math.max(0, dummyPlayer.hand.length - startHandLen);
      const totalGaugeAdded = probeGauge + dummyPlayer.gauge.length;
      return {
        probeDraw,
        probePush,
        probePull,
        probeClose,
        probeRetreat,
        probeGauge: totalGaugeAdded,
        probeDiscardToHand,
      };
    };
    let spentProbed = 1;
    let res = runProbe(1);
    const hasAny =
      res.probeDraw > 0 ||
      res.probePush > 0 ||
      res.probePull > 0 ||
      res.probeClose > 0 ||
      res.probeRetreat > 0 ||
      res.probeGauge > 0 ||
      res.probeDiscardToHand > 0;
    if (!hasAny && b.optionalForceSpend.max >= 2) {
      spentProbed = b.optionalForceSpend.max;
      res = runProbe(spentProbed);
    }
    const maxHandOpt = typeof engine.getMaxHandSize === 'function' ? engine.getMaxHandSize(player.characterKey) : 7;
    const handAfterOptBase = Math.max(0, player.hand.length - 1 - (Number(b.force) || 0));
    const optHandRoom = Math.max(0, maxHandOpt + 1 - handAfterOptBase);
    if (res.probeDraw > 0 && !(player.reshuffleUsed && player.deck.length <= 3) && optHandRoom > 0) {
      const usableDraw = Math.min(res.probeDraw, optHandRoom);
      let drawBonus = Math.max(0, 0.35 * usableDraw - 0.18 * spentProbed);
      if (handAfterOptBase <= 3 && b.optionalForceSpend.max >= 2 && spentProbed === 1 && (!player.reshuffleUsed || player.deck.length >= 6)) {
        const resMax = runProbe(b.optionalForceSpend.max);
        if (resMax.probeDraw > res.probeDraw) {
          const usableMax = Math.min(resMax.probeDraw, optHandRoom);
          drawBonus = Math.max(drawBonus, 0.35 * usableMax - 0.18 * b.optionalForceSpend.max);
        }
      }
      v += drawBonus;
    }
    if (res.probePush > 0 || res.probePull > 0) v += 0.2;
    if (res.probeClose > 0) v += dist > 1 ? 0.35 : 0.15;
    if (res.probeRetreat > 0) v += dist <= 2 ? 0.25 : 0.1;
    if (res.probeGauge > 0) v += 0.35 * res.probeGauge;
    const hasAnySpecialInDiscard = player.discard.some((dc) => dc && dc.type === 'special');
    if (res.probeDiscardToHand > 0 && (typeof (card as Record<string, any>).boostText === 'string' && /Specials?\s+from\s+your\s+discard/i.test((card as Record<string, any>).boostText) ? hasAnySpecialInDiscard : player.discard.length > 0)) {
      const avail = /Specials?\s+from\s+your\s+discard/i.test(String((card as Record<string, any>).boostText || ''))
        ? player.discard.filter((dc) => dc && dc.type === 'special').length
        : player.discard.length;
      v += 0.35 * Math.min(res.probeDiscardToHand, avail);
    }
  }
  if (typeof b.resolve === 'function' && btFlags.returnsGaugeToHand && player.gauge.length > 0) {
    v += 0.3 * Math.min(4, player.gauge.length);
  }
  const mergedDiscardToGauge = Math.max(btFlags.discardToGaugeMax || 0, bSum.discardToGaugeMax || 0);
  if (mergedDiscardToGauge > 0 && player.discard.length > 0) {
    v += 0.35 * Math.min(mergedDiscardToGauge, player.discard.length);
  }
  if (
    typeof b.resolve === 'function' &&
    btFlags.discardToHand &&
    !b.optionalForceSpend &&
    (/Specials?\s+from\s+your\s+discard/i.test(String((card as Record<string, any>).boostText || ''))
      ? player.discard.some((dc) => dc && dc.type === 'special')
      : player.discard.length > 0)
  ) {
    v += 0.35;
  }
  if (
    (typeof b.resolve === 'function' && btFlags.handToGauge) ||
    (b.choice && b.choice.kind === 'optional_hand_to_gauge')
  ) {
    if (player.hand.length >= 4 && (!player.exceeded || (charDef && charDef.exceedIsPenalty))) {
      v += 0.55;
    }
  }
  if (bSum.retreat > 0 && bSum.advance === 0 && bSum.close === 0 && bSum.pull === 0) {
    v += dist <= 2 ? 0.42 : dist === 3 ? 0.25 : 0.08;
  } else if (bSum.advance > 0 || bSum.close > 0 || bSum.retreat > 0 || bSum.push > 0 || bSum.pull > 0) {
    v += dist > 3 ? 0.38 : 0.2;
  }
  if (dist >= 2 && (bSum.pull > 0 || bSum.close > 0)) {
    const oppMoveImm = opp.boostsInPlay.some((be) => !!(be && be.card && be.card.boost && be.card.boost.movementImmune));
    const effectiveGapClose = (oppMoveImm ? 0 : bSum.pull) + bSum.close;
    if (effectiveGapClose > 0 && Math.max(1, dist - effectiveGapClose) === 1) {
      const r1Spike = getR1PassiveSpikeBonus(charDef, !!player.exceeded);
      if (r1Spike > 0) v += r1Spike;
    }
  }
  if (bSum.gainGauge > 0) {
    v += 0.35 * bSum.gainGauge;
    const gaugeNowG = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
    const excCostG = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
    if (!player.exceeded && gaugeNowG < excCostG) {
      v += 0.25 * bSum.gainGauge;
      if (excCostG >= 4 || gaugeNowG + bSum.gainGauge >= excCostG) {
        v += 0.25;
      }
      if ((Number(b.force) || 0) === 0 && drawAmt >= 1 && !(player.reshuffleUsed && player.deck.length <= 3)) {
        v += 0.35;
      }
    }
  }
  if ((b.triggersStrike || bSum.triggersStrike) && (bSum.close > 0 || bSum.pull > 0) && dist >= 2) {
    if ((Number(b.force) || 0) === 0) {
      v += 0.45;
      if (charDef && typeof charDef.selfMoveCap === 'function' && charDef.selfMoveCap(player) != null) {
        v += 0.25;
      }
    }
  }
  if (bSum.revivesContinuousBoost && player.discard.some((dc) => dc && dc.boost && dc.boost.continuous)) {
    v += 0.65;
  }
  if (b.choice && b.choice.kind === 'boost_target_bounce') {
    let bestTargetSwing = -Infinity;
    for (const be of opp.boostsInPlay) {
      const sv = scoreContinuousBoostCard(be.card, dist);
      if (sv > bestTargetSwing) bestTargetSwing = sv;
    }
    for (const be of player.boostsInPlay) {
      const sv = scoreContinuousBoostCard(be.card, dist);
      const isHostile = sv < -0.1 || !!(be && (be as Record<string, any>).ownerId && (be as Record<string, any>).ownerId !== player.id);
      if (isHostile) {
        const swing = Math.max(0.55, -sv);
        if (swing > bestTargetSwing) bestTargetSwing = swing;
      }
    }
    if (bestTargetSwing > -Infinity) {
      v += Math.max(0.45, Math.min(1.65, bestTargetSwing * 0.9));
    } else if (player.boostsInPlay.length > 0) {
      // Forced bounce of our own positive continuous boost when no opponent boost or debuff exists
      let minOwn = Infinity;
      for (const be of player.boostsInPlay) {
        const sv = scoreContinuousBoostCard(be.card, dist);
        if (sv < minOwn) minOwn = sv;
      }
      if (minOwn > 0) v -= Math.min(0.85, minOwn * 0.55);
    }
    if ((b.choice as Record<string, any>).drawOrAction) {
      const deckDanger = !!(player.reshuffleUsed && player.deck.length <= 2);
      const choosesAction = player.hand.length > 3 || deckDanger;
      v += choosesAction ? 0.72 : (deckDanger ? 0.25 : 0.45);
    }
  }
  if (b.choice && (b.choice.kind === 'card_name' || b.choice.kind === 'range_name') && opp.hand.length > 0) {
    v += b.choice.kind === 'range_name' ? (opp.hand.length >= 3 ? 0.85 : 0.65) : 0.45;
    if (typeof (card as Record<string, any>).boostText === 'string' && /discarded this way,\s*Strike/i.test((card as Record<string, any>).boostText)) {
      v += 0.3;
    }
  }
  if (b.choice && b.choice.kind === 'discard_boost') {
    const paidForce = Number(b.force) || 0;
    let totalF = 0;
    for (const hc of player.hand) if (hc && hc.uid !== card.uid) totalF += (hc.isFatality || hc.type === 'fatality') ? 0 : (hc.type === 'ultra' ? 2 : 1);
    for (const gc of player.gauge) if (gc) totalF += (gc.isFatality || gc.type === 'fatality') ? 0 : (gc.type === 'ultra' ? 2 : 1);
    const remForce = Math.max(0, totalF - paidForce);
    let bestCont = 0;
    for (const dc of player.discard) {
      if (!dc || !dc.boost || !dc.boost.continuous || dc.isFatality || dc.type === 'fatality') continue;
      if ((Number(dc.boost.force) || 0) > remForce) continue;
      const sv = scoreContinuousBoostCard(dc, dist);
      if (sv > bestCont) bestCont = sv;
    }
    if (bestCont > 0) {
      v += 0.35 + bestCont * 0.85 + (charDef && charDef.mayStrikeAfterContinuousBoost ? 0.55 : 0);
    }
  }
  if (b.choice && b.choice.kind === 'opp_hand_normals_discard' && opp.hand.length > 0) {
    const reqN = Number((b.choice as Record<string, any>).count) || 3;
    v += opp.hand.length >= reqN ? 1.55 : 0.45 + 0.3 * opp.hand.length;
  }
  if (b.choice && b.choice.kind === 'deck_peek_choice') {
    const deckLen = Array.isArray(player.deck) ? player.deck.length : 0;
    const gaugeNow = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
    const excCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
    const canHitNow = handRangeFitAtDist(player, opp, dist, charDef, card.uid, false, engine) > 0;
    if (deckLen > 0) {
      v += canHitNow ? 0.95 : ((!player.exceeded && gaugeNow < excCost) ? 0.78 : 0.48);
    }
  }
  if (b.choice && b.choice.kind === 'deck_search') {
    const deckLen = Array.isArray(player.deck) ? player.deck.length : 0;
    const hasFreeEmptyUltra = deckLen > 0 && player.deck.some((dc) => dc && dc.freeIfEmptyHand);
    if (deckLen > 0) {
      const handLoss = Math.max(0, player.hand.length - 1 - ((b.choice as Record<string, any>).discardDownTo ?? 1));
      v += (hasFreeEmptyUltra ? 1.45 : 0.95) - Math.min(0.85, handLoss * 0.16);
    }
  }
  if (b.choice && b.choice.kind === 'hand_to_deck_top' && player.hand.length >= 2) {
    const holdsTopDeckPowAttack = player.hand.some((hc) =>
      hc && hc.uid !== card.uid && !hc.alwaysMiss && (hc.pow || 0) === 0 && typeof hc.text === 'string' && /top card of your deck.*printed POW/i.test(hc.text),
    );
    v += holdsTopDeckPowAttack ? 0.85 : 0.35;
  }
  if (b.powPerGaugeCardMax) {
    const gaugeNow = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
    const maxP = Number(b.powPerGaugeCardMax) || 5;
    const effP = Math.min(maxP, gaugeNow);
    // Replace flat 0.65 credit from scoreContinuousBoostCard with live Gauge scaling
    v += -0.65 + effP * 0.34;
  }
  if (b.conditionalAttackBuff) {
    const targetKey = typeof b.conditionalAttackBuff === 'string' ? b.conditionalAttackBuff : null;
    const hasTarget = targetKey ? player.hand.some((hc) => hc && hc.key === targetKey && hc.uid !== card.uid) : false;
    v += -0.5 + (hasTarget ? (dist <= 2 ? 1.25 : 0.55) : 0.0);
  }
  if (isRequiresEdgeBlocked) {
    v = 0;
  } else if (b.choice && b.choice.kind === 'teleport_space' && b.choice.requiresEdge) {
    v += charDef && charDef.specialsUltrasStatModsIfAtEdge ? 1.15 : 0.55;
  }
  if (b.resolve && (bSum.retreat > 0) && typeof (card as Record<string, any>).boostText === 'string' && /If\s+(?:you\s+are\s+)?at\s+range\s+3,\s*take\s+another\s+action/i.test((card as Record<string, any>).boostText)) {
    const retDir = player.pos <= opp.pos ? -1 : 1;
    const landedPos = Math.max(0, Math.min(8, player.pos + retDir * bSum.retreat));
    const landedDist = Math.abs(landedPos - opp.pos);
    if (landedDist !== 3 && bSum.bonusAction) {
      v -= 0.70;
    }
  }
  if (b.choice && b.choice.kind === 'deck_arrange') {
    v += 0.25;
    if ((b.force || 0) === 0 && b.bonusAction) {
      const handFit = handRangeFitAtDist(player, opp, dist, charDef, card.uid);
      if (handFit < 0.6) v += 0.65 * (1 - handFit);
    }
    if (b.afterArrange && b.afterArrange.gaugeTopIfRangeAtLeast && dist >= b.afterArrange.gaugeTopIfRangeAtLeast) {
      v += 0.45;
    }
  }
  if (b.choice && b.choice.kind === 'teleport_adjacent' && !isRequiresEdgeBlocked) {
    v += dist >= 3 ? 0.65 : 0.2;
  } else if (b.choice && b.choice.kind === 'teleport_space' && !isRequiresEdgeBlocked) {
    v += dist <= 2 ? 0.55 : 0.25;
  } else if (b.choice && b.choice.kind === 'self_move_up_to' && !isRequiresEdgeBlocked) {
    v += dist > 3 ? 0.35 : 0.2;
  }
  if (b.toFuhaInstead && (player.fuhaCards ? player.fuhaCards.length : 0) < 3) {
    v += 0.85;
  }
  if (b.onCleanupIfWasHit) {
    v += 0.45;
  }
  if (b.choice && b.choice.kind === 'opp_hand_discard' && opp.hand.length > 0) {
    v += 0.95;
  }
  if (b.choice && b.choice.kind === 'poison_clouds') {
    const cloudCount = Array.isArray((player as Record<string, any>).poisonClouds)
      ? (player as Record<string, any>).poisonClouds.length
      : 0;
    if (cloudCount < 2) v += 0.65;
  }
  if (b.choice && b.choice.kind === 'galsia_space') {
    const gList = Array.isArray((player as Record<string, any>).galsias)
      ? (player as Record<string, any>).galsias
      : [];
    if (gList.length < 2) v += 0.75;
    else if (gList.some((g: any) => !g.buffed)) v += 0.3;
  }
  if (b.choice && b.choice.kind === 'eddie_space' && charDef && charDef.usesEddie) {
    v += 0.45;
  }
  if (b.choice && b.choice.kind === 'life_for_draw') {
    const maxHand = typeof engine.getMaxHandSize === 'function' ? engine.getMaxHandSize(player.characterKey) : 7;
    const handAfterBoost = Math.max(0, player.hand.length - 1);
    const handRoom = Math.max(0, maxHand - handAfterBoost);
    const handDeficit = Math.max(0, Math.min(handRoom, 5 - handAfterBoost));
    const deckSafe = !player.reshuffleUsed || player.deck.length >= 4;
    if (player.life >= 13 && handDeficit >= 1 && deckSafe) {
      v += 0.35 * Math.min(3, handDeficit, Math.floor((player.life - 10) / 3));
    }
  }
  if (b.choice && b.choice.kind === 'gauge_or_move') {
    const gaugeNow = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
    const excCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
    v += (!player.exceeded && gaugeNow < excCost) || dist > 2 ? 0.55 : 0.35;
  }
  if (b.toGaugeAfterStrike) {
    const gaugeNow = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
    const excCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
    v += (!player.exceeded && gaugeNow < excCost) ? 0.5 : 0.3;
  }
  if (b.opponentSetsFirst) {
    v += 0.4;
  }
  if (card.isAstral) v += 1.6;
  // Preserve negative scores for opponent-buffing drawbacks or severe overdraw/deckout risks
  return b.opponentPowMod || (bSum.resetHandTarget && drawAmt < 0) || (drawAmt > 0 && player.reshuffleUsed && player.deck.length <= Math.max(2, bSum.draw + 1))
    ? Math.max(-1.5, v)
    : Math.max(0, v);
}

/**
 * Marginal Retention Value (MRV) for a single hand card as a Force payment candidate.
 * Lower MRV = cheaper / better to pitch as Force.
 */
export function computeHandCardMrv(card: Layer2CardInstance, ctx: ForceMrvContext): number {
  const fVal = typeof ctx.engine.forceValueOfCard === 'function' ? ctx.engine.forceValueOfCard(card) : (card.isFatality || card.type === 'fatality' ? 0 : card.type === 'ultra' ? 2 : 1);
  if (card.isFatality || card.type === 'fatality' || fVal <= 0) return 99;
  const gCost = getEffectiveCardGaugeCost(ctx.engine, ctx.player, card);
  const affordable = gCost <= ctx.gaugeCount + 1;
  const cardForce = Math.max(1, fVal);
  let totalForce = ctx.totalForce;
  if (totalForce === undefined) {
    totalForce = 0;
    for (const hc of ctx.player.hand) totalForce += (hc.isFatality || hc.type === 'fatality') ? 0 : (hc.type === 'ultra' ? 2 : 1);
    for (const gc of ctx.player.gauge) totalForce += (gc.isFatality || gc.type === 'fatality') ? 0 : (gc.type === 'ultra' ? 2 : 1);
  }
  const remForce = Math.max(0, totalForce - cardForce);
  const reaches = cardCanReach(card, ctx.targetDist, ctx.player, ctx.opp, ctx.charDef, remForce, ctx.gaugeCount);
  const sealsUltras = !!(ctx.charDef && ctx.charDef.sealsUltras);

  // Unaffordable Ultra: pitching it for 2 Force is a pro-level tempo play,
  // EXCEPT for fighters that Seal Ultras from hand on Hit (e.g., Happy Chaos)
  // or Ultras with high-value 0-Force Continuous Boosts (e.g., Akuma's POW/SPD engine boosts).
  if (card.type === 'ultra' && !affordable && !card.isAstral && !sealsUltras) {
    const boostVal = Math.max(0, estimateQuickBoostValue(card, ctx.player, ctx.opp, ctx.targetDist, ctx.engine, ctx.charDef));
    if (isHighValueFreeContinuousBoost(card)) {
      const copies = ctx.handCounts.get(card.key) || 1;
      const redundantDouble = !!(
        card.boost?.doublePositivePowBonuses &&
        ctx.player.boostsInPlay.some((be) => be && be.card && be.card.boost && be.card.boost.doublePositivePowBonuses)
      );
      if (redundantDouble || copies >= 2) {
        return 0.85;
      }
      // Protect single copy of core 0-Force engine Ultra boost from being casually pitched as 2 Force
      return 2.65 + 0.65 * boostVal;
    }
    return 0.75 + 0.35 * boostVal;
  }

  let threat = 0;
  if (!card.alwaysMiss) {
    let effPowMrv = card.pow || 0;
    if (effPowMrv === 0 && typeof card.text === 'string' && /top card of your deck.*printed POW/i.test(card.text)) {
      const topKnown = Array.isArray(ctx.player.knownDeckTop) && ctx.player.knownDeckTop.length > 0 ? ctx.player.knownDeckTop[ctx.player.knownDeckTop.length - 1] : null;
      const topCard = topKnown && Array.isArray(ctx.player.deck) && ctx.player.deck.length > 0 ? ctx.player.deck[ctx.player.deck.length - 1] : null;
      effPowMrv = topCard && topCard.key === topKnown ? (Number(topCard.pow) || 0) : 4.5;
    }
    const rawThreat = (0.4 * effPowMrv + 0.4 * (card.spd || 0) + 0.15 * (card.arm || 0)) / 4.0;
    threat = affordable ? rawThreat : rawThreat * 0.25;
  }
  const reachTerm = 2.2 * (reaches ? 1.0 : 0.2) * threat;

  const copies = ctx.handCounts.get(card.key) || 1;
  const highImpact = (card.pow || 0) >= 5 || card.type !== 'normal' || card.key === 'focus' || card.key === 'gg_focus' || card.key === 'block' || card.key === 'gg_block';
  const pairTerm = copies >= 2 ? 1.4 + (highImpact ? 0.45 : 0) + (reaches ? 0.3 : 0) : 0;

  const isDefensive = card.key === 'block' || card.key === 'gg_block' || card.key === 'focus' || card.key === 'gg_focus' || (card.arm || 0) >= 2;
  const defTerm = isDefensive && (ctx.lethalDanger || ctx.targetDist <= 2) ? 1.1 : 0;

  const boostTerm = 0.7 * Math.max(0, estimateQuickBoostValue(card, ctx.player, ctx.opp, ctx.targetDist, ctx.engine, ctx.charDef));

  const mrvFlags = getMrvTextFlags(card);
  let scalingTerm = 0;
  if (affordable && mrvFlags.hitAdvantage) scalingTerm += 0.3;
  if (card.boost && (card.boost.force || 0) === 0 && card.boost.bonusAction && getBoostEffectSummary(card, ctx.targetDist).draw >= 1) {
    scalingTerm += 0.3;
  }
  if (affordable && ctx.gaugeCount >= 2 && mrvFlags.gaugeScaleSpd) {
    scalingTerm += reaches ? 0.26 * Math.min(5, ctx.gaugeCount) : 0.18 * Math.min(4, ctx.gaugeCount);
  }
  if (affordable && ctx.player.discard.length >= 6 && mrvFlags.discardScalePow) {
    scalingTerm += 0.1 * Math.min(10, ctx.player.discard.length - 4);
  }
  if (affordable && remForce >= 1 && mrvFlags.spendScalePow) {
    scalingTerm += 0.25;
  }

  // Hand-limit spillover discount: pitching cards above maxHandSize before end-of-turn draw is much cheaper
  const projectedHand = ctx.player.hand.length + (ctx.afterEndTurnDraw ? 1 : 0);
  const spilloverDiscount = projectedHand > ctx.maxHandSize ? 0.55 : 0;

  // Low-hand threshold bonus (e.g., Baiken <= 3 cards): pitching down from threshold+1 is cheaper
  const lowHandDiscount =
    ctx.charDef &&
    typeof ctx.charDef.lowHandThreshold === 'number' &&
    ctx.player.hand.length === ctx.charDef.lowHandThreshold + 1
      ? 0.28
      : 0;

  // Protect Astral Heat cards (free Draw 2 + bonus action Burst)
  const astralGuard = card.isAstral ? 2.4 : 0;

  // Protect Ultras that can be Sealed from hand on Hit (Happy Chaos)
  const sealUltraGuard = sealsUltras && card.type === 'ultra' ? 1.25 : 0;

  // Mild extra retention for playable 2-Force Ultras so we don't pitch live finishers carelessly
  const playableUltraGuard = fVal >= 2 && affordable && !card.isAstral ? 0.65 : 0;

  // Protect "Hit, Exceed:" Ultras (e.g., Magna Tech Wheel) from being pitched as Force near/in Exceed
  const hitExceedUltraGuard =
    card.type === 'ultra' && !card.isAstral && cardHasHitExceedBonus(card) && (ctx.player.exceeded || ctx.gaugeCount >= 3)
      ? 0.85
      : 0;

  return Math.max(
    0.05,
    reachTerm + pairTerm + defTerm + boostTerm + scalingTerm + astralGuard + sealUltraGuard + playableUltraGuard + hitExceedUltraGuard - spilloverDiscount - lowHandDiscount,
  );
}

function buildMrvContext(
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opp: Layer2EnginePlayer,
  targetDist: number,
  charDef?: Record<string, any>,
): ForceMrvContext {
  const gaugeCount = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
  const exceedCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
  const maxHandSize = typeof engine.getMaxHandSize === 'function' ? engine.getMaxHandSize(player.characterKey) : 7;
  const handCounts = new Map<string, number>();
  let totalForce = 0;
  for (const c of player.hand) {
    if (!c) continue;
    handCounts.set(c.key, (handCounts.get(c.key) || 0) + 1);
    if (c.isFatality || c.type === 'fatality') continue;
    const fv = typeof engine.forceValueOfCard === 'function' ? engine.forceValueOfCard(c) : (c.type === 'ultra' ? 2 : 1);
    if (fv > 0) totalForce += fv;
  }
  for (const gc of player.gauge) {
    if (!gc || gc.isFatality || gc.type === 'fatality') continue;
    const fv = typeof engine.forceValueOfCard === 'function' ? engine.forceValueOfCard(gc) : (gc.type === 'ultra' ? 2 : 1);
    if (fv > 0) totalForce += fv;
  }
  return {
    engine,
    player,
    opp,
    targetDist,
    handCounts,
    gaugeCount,
    exceedCost,
    maxHandSize,
    afterEndTurnDraw: false,
    lethalDanger: player.life <= 8,
    totalForce,
    charDef,
  };
}

/**
 * Exact small-knapsack min-MRV Force selector (`ForcePruner.selectCanonicalForce`).
 * Handles 1-Force cards, 2-Force Ultras (both hand & Gauge), Guile's Gauge Force bonus,
 * Jack-O's Continuous Boost Gauge armory protection, and overspend penalty in < 1 microsecond.
 */
export function selectCanonicalForce(
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opp: Layer2EnginePlayer,
  forceNeeded: number,
  opts: {
    targetDist?: number;
    excludeUids?: readonly string[];
    allowGauge?: boolean;
    afterEndTurnDraw?: boolean;
    charDef?: Record<string, any>;
    isChangeCards?: boolean;
  } = {},
): ForcePaymentPlan | null {
  if (forceNeeded <= 0) {
    return { entries: [], forceUids: [], forceCardKeys: [], totalForce: 0, totalMrv: 0 };
  }

  const excludeSet = new Set(opts.excludeUids || []);
  const targetDist = opts.targetDist != null ? opts.targetDist : Math.abs(player.pos - opp.pos);
  const gaugeCount = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
  const exceedCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
  const maxHandSize = typeof engine.getMaxHandSize === 'function' ? engine.getMaxHandSize(player.characterKey) : 7;
  const allowGauge = opts.allowGauge !== false;

  const handCounts = new Map<string, number>();
  let availableForce = 0;
  for (const c of player.hand) {
    if (!excludeSet.has(c.uid)) {
      handCounts.set(c.key, (handCounts.get(c.key) || 0) + 1);
      if (c.isFatality || c.type === 'fatality') continue;
      const fv = typeof engine.forceValueOfCard === 'function' ? engine.forceValueOfCard(c) : (c.type === 'ultra' ? 2 : 1);
      if (fv > 0) availableForce += fv;
    }
  }
  for (const gc of player.gauge) {
    if (gc && !excludeSet.has(gc.uid)) {
      if (gc.isFatality || gc.type === 'fatality') continue;
      const fv = typeof engine.forceValueOfCard === 'function' ? engine.forceValueOfCard(gc) : (gc.type === 'ultra' ? 2 : 1);
      if (fv > 0) availableForce += fv;
    }
  }

  const ctx: ForceMrvContext = {
    engine,
    player,
    opp,
    targetDist,
    handCounts,
    gaugeCount,
    exceedCost,
    maxHandSize,
    afterEndTurnDraw: !!opts.afterEndTurnDraw,
    lethalDanger: player.life <= 8,
    totalForce: availableForce,
    charDef: opts.charDef,
  };

  const candidates: ForcePaymentEntry[] = [];
  for (let i = 0; i < player.hand.length; i++) {
    const c = player.hand[i];
    if (!c || excludeSet.has(c.uid) || c.isFatality || c.type === 'fatality') continue;
    const fVal = typeof engine.forceValueOfCard === 'function' ? engine.forceValueOfCard(c) : (c.type === 'ultra' ? 2 : 1);
    if (fVal <= 0) continue;
    candidates.push({
      key: c.key,
      zone: 'hand',
      uid: c.uid,
      forceValue: fVal,
      mrv: computeHandCardMrv(c, ctx),
    });
  }

  let ccGaugeBonus = 0;
  let ccBonusGaugeEntries: ForcePaymentEntry[] = [];
  if (allowGauge && player.gauge.length > 0) {
    const needForExceed = !player.exceeded && exceedCost > 0 && gaugeCount <= exceedCost + 1;
    const lowHandDiscount = player.hand.length <= 2 ? 0.9 : 0;
    const hasGuileCcBonus = !!(opts.isChangeCards && opts.charDef && typeof opts.charDef.changeCardsForceBonus === 'function');
    const preserveArmory = !!(opts.charDef && opts.charDef.gaugeIsBoostArmory);
    const preserveOdCont = !!(opts.charDef && !player.exceeded && opts.charDef.overdrivePreference === 'continuous_boost');
    const guileReadyForGaugeCc = hasGuileCcBonus && (player.exceeded || gaugeCount > exceedCost);
    const conservePreExceedGauge = !guileReadyForGaugeCc && needForExceed && player.hand.length >= 3;
    if (hasGuileCcBonus) {
      const firstGauge = player.gauge.find((c) => c && !excludeSet.has(c.uid) && !c.isFatality && c.type !== 'fatality');
      if (firstGauge) {
        ccGaugeBonus = Number(opts.charDef!.changeCardsForceBonus(player, { spent: [firstGauge], spentFromGauge: 1 })) || 0;
      }
    }
    const baseGaugeMrv = guileReadyForGaugeCc
      ? 0.05
      : Math.max(
          0.35,
          1.6
            + (needForExceed ? (hasGuileCcBonus && ccGaugeBonus > 0 && !conservePreExceedGauge ? 1.05 : 2.8) : 0)
            - lowHandDiscount
            - (hasGuileCcBonus && !conservePreExceedGauge ? 1.15 : 0),
        );
    for (let i = 0; i < player.gauge.length; i++) {
      const c = player.gauge[i];
      if (!c || excludeSet.has(c.uid) || c.isFatality || c.type === 'fatality') continue;
      const fVal = typeof engine.forceValueOfCard === 'function' ? engine.forceValueOfCard(c) : (c.type === 'ultra' ? 2 : 1);
      if (fVal <= 0) continue;
      // Protect Continuous Boosts in Gauge for armory characters (e.g., Jack-O) and continuous_boost Overdrive (e.g., Platinum)
      const armoryGuard = c.boost && c.boost.continuous
        ? (preserveArmory ? 1.5 : preserveOdCont ? 1.15 : 0)
        : 0;
      const gEntry: ForcePaymentEntry = {
        key: c.key,
        zone: 'gauge',
        uid: c.uid,
        forceValue: fVal,
        mrv: baseGaugeMrv + armoryGuard + i * 0.001,
      };
      if (ccGaugeBonus > 0 && opts.isChangeCards) {
        ccBonusGaugeEntries.push(gEntry);
      } else {
        candidates.push(gEntry);
      }
    }
  }

  const runDpKnapsack = (
    pool: readonly ForcePaymentEntry[],
    targetForce: number,
  ): { entries: ForcePaymentEntry[]; totalForce: number; cost: number } | null => {
    if (targetForce <= 0) {
      return { entries: [], totalForce: 0, cost: 0 };
    }
    const maxF = targetForce + 1;
    const INF = 1e9;
    const dpCost = new Float64Array(maxF + 1);
    const dpPick: (ForcePaymentEntry[] | null)[] = new Array(maxF + 1).fill(null);
    dpCost.fill(INF);
    dpCost[0] = 0;
    dpPick[0] = [];

    for (let i = 0; i < pool.length; i++) {
      const cand = pool[i];
      for (let f = maxF; f >= 0; f--) {
        if (dpCost[f] >= INF) continue;
        const nf = Math.min(maxF, f + cand.forceValue);
        const nextCost = dpCost[f] + cand.mrv;
        if (nextCost < dpCost[nf] - 1e-9) {
          dpCost[nf] = nextCost;
          dpPick[nf] = [...(dpPick[f] || []), cand];
        }
      }
    }

    const exactCost = dpCost[targetForce];
    const overCost = dpCost[maxF] + (opts.isChangeCards ? 0.35 : 1.35);

    if (exactCost <= overCost && dpPick[targetForce]) {
      const entries = dpPick[targetForce]!;
      return { entries, totalForce: entries.reduce((s, e) => s + e.forceValue, 0), cost: exactCost };
    }
    if (dpPick[maxF]) {
      const entries = dpPick[maxF]!;
      return { entries, totalForce: entries.reduce((s, e) => s + e.forceValue, 0), cost: overCost };
    }
    return null;
  };

  let bestSolution = runDpKnapsack(candidates, forceNeeded);

  // First-Gauge bonus for Change Cards (e.g., Guile Innate/Exceed: first Gauge generates +2 extra Force)
  if (ccGaugeBonus > 0 && ccBonusGaugeEntries.length > 0 && opts.isChangeCards) {
    // Also allow pure-hand vs bonus-Gauge comparison; bonus applies once to the cheapest Gauge card
    const handOnly = bestSolution;
    let bestGIdx = 0;
    for (let i = 1; i < ccBonusGaugeEntries.length; i++) {
      if (ccBonusGaugeEntries[i].mrv < ccBonusGaugeEntries[bestGIdx].mrv) bestGIdx = i;
    }
    const firstG = ccBonusGaugeEntries[bestGIdx];
    const remTarget = Math.max(0, forceNeeded - (firstG.forceValue + ccGaugeBonus));
    const remPool = [...candidates, ...ccBonusGaugeEntries.filter((_, i) => i !== bestGIdx)];
    const remSol = runDpKnapsack(remPool, remTarget);
    if (remSol) {
      const totalBonusForce = firstG.forceValue + ccGaugeBonus + remSol.totalForce;
      const bonusWastePenalty = totalBonusForce > forceNeeded ? (totalBonusForce - forceNeeded) * 0.45 : 0;
      const bonusSolution = {
        entries: [firstG, ...remSol.entries],
        totalForce: totalBonusForce,
        cost: firstG.mrv + remSol.cost + bonusWastePenalty,
      };
      // Include raw gauge entries in case spending Gauge without counting bonus is ever needed
      if (!handOnly || bonusSolution.cost < handOnly.cost - 1e-9) {
        bestSolution = bonusSolution;
      }
    }
    // If bonus solution didn't beat handOnly, still ensure gauge cards without bonus remain in pool fallback
    if (!bestSolution) {
      bestSolution = runDpKnapsack([...candidates, ...ccBonusGaugeEntries], forceNeeded);
    }
  }

  if (!bestSolution) return null;

  const forceUids: string[] = [];
  const forceCardKeys: { key: string; zone: 'hand' | 'gauge' }[] = [];
  for (const e of bestSolution.entries) {
    if (e.uid) forceUids.push(e.uid);
    forceCardKeys.push({ key: e.key, zone: e.zone });
  }

  return {
    entries: bestSolution.entries,
    forceUids,
    forceCardKeys,
    totalForce: bestSolution.totalForce,
    totalMrv: bestSolution.cost,
  };
}

function handRangeFitAtDist(
  player: Layer2EnginePlayer,
  opp: Layer2EnginePlayer,
  dist: number,
  charDef: Record<string, any> | undefined,
  excludeUid?: string,
  extraBoostInPlay = false,
  engine?: Layer2EngineInstance,
): number {
  let reach = 0;
  let total = 0;
  const gaugeLen = player.gauge.length;
  const simPlayer =
    extraBoostInPlay && player.boostsInPlay.length === 0
      ? { ...player, boostsInPlay: [{ card: { uid: '__sim__', key: '__sim__', name: '', type: 'special' as const, range: null, pow: 0, spd: 0, arm: 0, grd: 0 } }] }
      : player;
  const fVal = (c: Layer2CardInstance): number => {
    if (engine && typeof engine.forceValueOfCard === 'function') return engine.forceValueOfCard(c);
    return (c.isFatality || c.type === 'fatality') ? 0 : (c.type === 'ultra' ? 2 : 1);
  };
  let availForce = 0;
  for (const hc of player.hand) {
    if (hc && hc.uid !== excludeUid) availForce += fVal(hc);
  }
  for (const gc of player.gauge) {
    if (gc && gc.uid !== excludeUid) availForce += fVal(gc);
  }
  for (const c of player.hand) {
    if (!c || c.uid === excludeUid || c.alwaysMiss || !c.range) continue;
    if (charDef && typeof charDef.invalidStrikeCard === 'function' && charDef.invalidStrikeCard(player, c)) continue;
    if (getEffectiveCardGaugeCost(engine, player, c) > gaugeLen) continue;
    const remForce = availForce - fVal(c);
    const strikeForceCost =
      engine && typeof (engine as Record<string, any>).effectiveStrikeForceCost === 'function'
        ? Number((engine as Record<string, any>).effectiveStrikeForceCost(player, c)) || 0
        : Number((c as Record<string, any>).forceCost) || 0;
    if (strikeForceCost > 0 && remForce < strikeForceCost) continue;
    total++;
    if (canCardReachAtDistWithSetOption(c, dist, simPlayer, opp, charDef, remForce - strikeForceCost, gaugeLen, true)) reach++;
  }
  return total > 0 ? reach / total : 0;
}

function rangeThreatAdjustment(
  d: number,
  opp: Layer2EnginePlayer,
  charDef: Record<string, any> | undefined,
  oppCharDef: Record<string, any> | undefined,
): number {
  const selfIsR1 = !!(charDef && (charDef.extraCriticalStatsIfOpponentAtRange1 || charDef.rangeConditionalStatBonus));
  const oppIsR1 = !!(
    oppCharDef &&
    ((oppCharDef.extraCriticalStatsIfOpponentAtRange1 && opp.gauge.length >= 1) || oppCharDef.rangeConditionalStatBonus)
  );
  let adj = 0;
  if (d === 1 && oppIsR1 && !selfIsR1) adj -= opp.exceeded ? 0.95 : 0.65;
  if (d === 1 && selfIsR1) adj += 0.5;
  if (
    Array.isArray(charDef?.persona?.preferredRanges) &&
    charDef.persona.preferredRanges.length === 2 &&
    Number(charDef.persona.preferredRanges[0]) >= 3 &&
    d >= Number(charDef.persona.preferredRanges[0])
  ) {
    adj += 0.35;
  }
  return adj;
}

/**
 * Builds canonical deterministic boost choice payloads (`boostChoice`) strictly from public
 * opponent information + actor's own hand.
 */
export function buildCanonicalBoostChoice(
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opp: Layer2EnginePlayer,
  card: Layer2CardInstance,
  baseForceUids: readonly string[],
  globals: EngineGlobals,
): Record<string, unknown> {
  const b = card && card.boost;
  if (!b) return {};
  const choice: Record<string, unknown> = {};
  const choiceKind = b.choice && b.choice.kind;
  const dist = Math.abs(player.pos - opp.pos);
  const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
  const oppCharDef = globals.CHARACTERS[opp.characterKey] as Record<string, any> | undefined;

  if (choiceKind === 'card_name' || choiceKind === 'normal_name') {
    const oppNormals = (oppCharDef && oppCharDef.normals) || globals.NORMALS;
    const pool = choiceKind === 'normal_name'
      ? oppNormals
      : [...oppNormals, ...((oppCharDef && oppCharDef.specials) || [])];
    // Pick highest-threat unseen card at current range using strictly public counts
    const publicCounts = new Map<string, number>();
    for (const c of opp.discard) publicCounts.set(c.key, (publicCounts.get(c.key) || 0) + 1);
    for (const c of opp.gauge) publicCounts.set(c.key, (publicCounts.get(c.key) || 0) + 1);
    for (const be of opp.boostsInPlay) publicCounts.set(be.card.key, (publicCounts.get(be.card.key) || 0) + 1);
    if (opp.sealedCards) {
      for (const c of opp.sealedCards) publicCounts.set(c.key, (publicCounts.get(c.key) || 0) + 1);
    }
    if (opp.overdrive) {
      for (const c of opp.overdrive) publicCounts.set(c.key, (publicCounts.get(c.key) || 0) + 1);
    }
    const oppAny = opp as unknown as Record<string, any>;
    const revealedKeys = new Set<string>(
      Array.isArray(oppAny.revealedHand)
        ? oppAny.revealedHand.map((c: any) => (typeof c === 'string' ? c : c && c.key)).filter(Boolean)
        : Array.isArray(oppAny.knownHandKeys)
          ? oppAny.knownHandKeys
          : [],
    );

    let bestKey: string | null = null;
    let bestScore = -1e9;
    const seen = new Set<string>();
    for (const def of pool) {
      if (!def || def.isAstral || def.isFatality || seen.has(def.key)) continue;
      seen.add(def.key);
      const isConfirmed = revealedKeys.has(def.key);
      const totalCopies = def.copies != null ? def.copies : 2;
      const unseen = isConfirmed ? 1 : Math.max(0, totalCopies - (publicCounts.get(def.key) || 0));
      if (unseen <= 0) continue;
      const reachesNow = def.range
        ? canCardReachAtDist(def, dist, opp, player, oppCharDef, undefined, false)
        : false;
      const inRange = reachesNow ? 1.5 : 0.4;
      const confirmedBoost = isConfirmed ? 24.0 : 1.0;
      const score = confirmedBoost * unseen * inRange * ((def.pow || 0) * 0.5 + (def.spd || 0) * 0.35 + 1);
      if (score > bestScore) {
        bestScore = score;
        bestKey = def.key;
      }
    }
    choice.namedCardKey = bestKey || (oppNormals[0] && oppNormals[0].key) || 'sweep';
  } else if (choiceKind === 'range_name') {
    const oppNormals = (oppCharDef && oppCharDef.normals) || globals.NORMALS;
    const pool = [...oppNormals, ...((oppCharDef && oppCharDef.specials) || [])];
    const publicCounts = new Map<string, number>();
    for (const c of opp.discard) publicCounts.set(c.key, (publicCounts.get(c.key) || 0) + 1);
    for (const c of opp.gauge) publicCounts.set(c.key, (publicCounts.get(c.key) || 0) + 1);
    for (const be of opp.boostsInPlay) publicCounts.set(be.card.key, (publicCounts.get(be.card.key) || 0) + 1);
    if (opp.sealedCards) {
      for (const c of opp.sealedCards) publicCounts.set(c.key, (publicCounts.get(c.key) || 0) + 1);
    }
    if (opp.overdrive) {
      for (const c of opp.overdrive) publicCounts.set(c.key, (publicCounts.get(c.key) || 0) + 1);
    }
    const oppAny = opp as unknown as Record<string, any>;
    const revealedKeys = new Set<string>(
      Array.isArray(oppAny.revealedHand)
        ? oppAny.revealedHand.map((c: any) => (typeof c === 'string' ? c : c && c.key)).filter(Boolean)
        : Array.isArray(oppAny.knownHandKeys)
          ? oppAny.knownHandKeys
          : [],
    );
    const rangeScore = new Float64Array(9);
    const seen = new Set<string>();
    for (const def of pool) {
      if (!def || def.isAstral || def.isFatality || !Array.isArray(def.range) || seen.has(def.key)) continue;
      seen.add(def.key);
      const isConfirmed = revealedKeys.has(def.key);
      const totalCopies = def.copies != null ? def.copies : 2;
      const unseen = isConfirmed ? 1 : Math.max(0, totalCopies - (publicCounts.get(def.key) || 0));
      if (unseen <= 0) continue;
      const lo = Math.max(1, Number(def.range[0]) || 1);
      const hi = Math.min(8, Number(def.range[1]) || lo);
      const weight = (isConfirmed ? 24.0 : 1.0) * unseen * (1.0 + (def.pow || 0) * 0.08 + (def.type !== 'normal' ? 0.15 : 0));
      for (let r = lo; r <= hi; r++) {
        rangeScore[r] += weight;
      }
    }
    let bestRange = Math.max(1, Math.min(8, dist));
    let bestVal = -1;
    for (let r = 1; r <= 8; r++) {
      // Mild tie-breaker toward current distance so threats at current spacing are stripped first
      const val = rangeScore[r] + (r === dist ? 0.12 : 0);
      if (val > bestVal) {
        bestVal = val;
        bestRange = r;
      }
    }
    choice.namedRange = bestRange;
  } else if (choiceKind === 'boost_target') {
    const canTargetSelf = !!(b.discardsAnyContinuousBoost || (b.choice && b.choice.includeSelf));
    let bestEntry: { card: Layer2CardInstance } | null = null;
    let bestSwing = -1e9;
    for (const be of opp.boostsInPlay) {
      const sv = scoreContinuousBoostCard(be.card, dist);
      if (sv > bestSwing) {
        bestSwing = sv;
        bestEntry = be;
      }
    }
    if (canTargetSelf) {
      for (const be of player.boostsInPlay) {
        const sv = scoreContinuousBoostCard(be.card, dist);
        const isHostile = sv < -0.1 || !!(be && (be as Record<string, any>).ownerId && (be as Record<string, any>).ownerId !== player.id);
        const swing = isHostile ? Math.max(0.55, -sv) : -sv - 0.5;
        if (opp.boostsInPlay.length === 0 ? swing > bestSwing : (isHostile && swing > bestSwing)) {
          bestSwing = swing;
          bestEntry = be;
        }
      }
    }
    if (bestEntry) {
      choice.targetBoostUid = bestEntry.card.uid;
      choice.targetBoostKey = bestEntry.card.key;
    }
  } else if (choiceKind === 'push_pull' || choiceKind === 'direction') {
    const amt = (b.choice && b.choice.amount) || 1;
    const engAny = engine as Record<string, any>;
    const retDir = player.pos <= opp.pos ? -1 : 1;
    const retPos = Math.max(0, Math.min(8, player.pos + retDir * amt));
    const advEndPos =
      choiceKind === 'direction' && typeof engAny.simulateAdvance === 'function'
        ? engAny.simulateAdvance(player.pos, opp.pos, amt, player).pos
        : null;
    const advDist =
      choiceKind === 'direction'
        ? (advEndPos != null ? Math.abs(advEndPos - opp.pos) : (amt < dist ? dist - amt : Math.max(1, 1 + amt - dist)))
        : Math.max(1, dist - amt);
    const retDist = choiceKind === 'direction' ? Math.abs(retPos - opp.pos) : Math.min(8, dist + amt);
    const advFit = handRangeFitAtDist(player, opp, advDist, charDef, card.uid) + rangeThreatAdjustment(advDist, opp, charDef, oppCharDef);
    const retFit = handRangeFitAtDist(player, opp, retDist, charDef, card.uid) + rangeThreatAdjustment(retDist, opp, charDef, oppCharDef);
    if (choiceKind === 'push_pull') {
      choice.pushPullDirection = advFit >= retFit ? 'pull' : 'push';
    } else if (retPos === player.pos && advEndPos !== player.pos) {
      choice.moveDirection = 'advance';
    } else {
      choice.moveDirection = advFit >= retFit ? 'advance' : 'retreat';
    }
    if (choiceKind === 'direction' && b.choice && b.choice.thenHandToGauge) {
      const excludeSet = new Set([card.uid, ...baseForceUids]);
      const remaining = player.hand.filter((c) => !excludeSet.has(c.uid));
      if (remaining.length > 0) {
        const plan = selectCanonicalForce(engine, player, opp, 1, {
          targetDist: choice.moveDirection === 'advance' ? advDist : retDist,
          excludeUids: [...excludeSet],
          allowGauge: false,
          charDef,
        });
        if (plan && plan.forceUids[0]) {
          choice.handToGaugeUid = plan.forceUids[0];
          const mCard = remaining.find((c) => c.uid === plan.forceUids[0]);
          if (mCard) choice.handToGaugeKey = mCard.key;
        }
      }
    }
  } else if (choiceKind === 'optional_opp_move') {
    const dir = (b.choice && b.choice.direction) === 'pull' ? 'pull' : 'push';
    const amt = (b.choice && b.choice.amount) || 1;
    const stayFit = handRangeFitAtDist(player, opp, dist, charDef, card.uid) + rangeThreatAdjustment(dist, opp, charDef, oppCharDef);
    const nextDist = dir === 'pull' ? Math.max(1, dist - amt) : Math.min(8, dist + amt);
    const movedFit = handRangeFitAtDist(player, opp, nextDist, charDef, card.uid) + rangeThreatAdjustment(nextDist, opp, charDef, oppCharDef);
    choice.pushPullDirection = movedFit >= stayFit ? dir : 'skip';
  } else if (choiceKind === 'optional_hand_to_gauge') {
    const excludeSet = new Set([card.uid, ...baseForceUids]);
    const remaining = player.hand.filter((c) => !excludeSet.has(c.uid));
    const needExceed = !player.exceeded && player.gauge.length < engine.exceedCostFor(player);
    if (remaining.length >= 4 || (needExceed && remaining.length >= 2)) {
      const plan = selectCanonicalForce(engine, player, opp, 1, {
        targetDist: dist,
        excludeUids: [...excludeSet],
        allowGauge: false,
        charDef,
      });
      if (plan && plan.forceUids[0]) {
        choice.handToGaugeUid = plan.forceUids[0];
        const mCard = remaining.find((c) => c.uid === plan.forceUids[0]);
        if (mCard) choice.handToGaugeKey = mCard.key;
      }
    } else {
      choice.handToGaugeUid = null;
      choice.handToGaugeKey = null;
    }
  } else if (choiceKind === 'eddie_space') {
    const engAny = engine as Record<string, any>;
    const spaces: number[] =
      typeof engAny.eddiePlacementSpaces === 'function' ? engAny.eddiePlacementSpaces(player, card, true) : [player.pos];
    let bestSpace = spaces[0] != null ? spaces[0] : player.pos;
    let bestScore = -1e9;
    for (const sp of spaces) {
      const d = Math.abs(sp - opp.pos);
      let s = d === 1 || d === 2 ? 0.85 : d === 0 || d === 3 ? 0.45 : 0;
      for (const c of player.hand) {
        if (c.uid !== card.uid && c.type !== 'normal' && c.range && d >= c.range[0] && d <= c.range[1]) {
          s += 1.2 + (c.pow || 0) * 0.14 + (c.spd || 0) * 0.08;
        }
      }
      if (s > bestScore) {
        bestScore = s;
        bestSpace = sp;
      }
    }
    choice.eddieSpace = bestSpace;
  } else if (choiceKind === 'whirlwind_scouter') {
    const pAny = player as unknown as Record<string, any>;
    const dirToOpp = opp.pos >= player.pos ? 1 : -1;
    const targetAhead = Math.max(0, Math.min(8, player.pos + dirToOpp));
    if (pAny.whirlwindPos == null) {
      choice.whirlwindChoice = 'place';
    } else {
      const delta = Math.max(-2, Math.min(2, targetAhead - pAny.whirlwindPos));
      if (delta !== 0) {
        choice.whirlwindChoice = 'move';
        choice.whirlwindDelta = delta;
      } else {
        choice.whirlwindChoice = 'place';
      }
    }
  } else if (choiceKind === 'poison_clouds') {
    const ch = (b.choice || {}) as Record<string, any>;
    const minR = ch.minRange != null ? ch.minRange : 2;
    const maxR = ch.maxRange != null ? ch.maxRange : 4;
    const maxC = ch.maxCount != null ? ch.maxCount : 2;
    const engAny = engine as Record<string, any>;
    if (typeof engAny.getEmptyPoisonCloudSpaces === 'function' && typeof engAny.chooseDefaultPoisonCloudSpaces === 'function') {
      const validSpaces = engAny.getEmptyPoisonCloudSpaces(player, opp, minR, maxR);
      choice.poisonCloudSpaces = engAny.chooseDefaultPoisonCloudSpaces(player, opp, validSpaces, maxC);
    } else {
      choice.poisonCloudSpaces = [];
    }
  } else if (choiceKind === 'galsia_space') {
    const ch = (b.choice || {}) as Record<string, any>;
    const minR = ch.minRange != null ? ch.minRange : 1;
    const maxR = ch.maxRange != null ? ch.maxRange : 3;
    const engAny = engine as Record<string, any>;
    if (typeof engAny.getValidGalsiaSpaces === 'function') {
      const validSpaces: number[] = engAny.getValidGalsiaSpaces(player, opp, minR, maxR);
      if (validSpaces.length > 0) {
        validSpaces.sort((a, b) => Math.abs(a - opp.pos) - Math.abs(b - opp.pos));
        choice.galsiaSpace = validSpaces[0];
      }
    }
  } else if (choiceKind === 'self_advance') {
    const minSt = (b.choice && b.choice.min) || 0;
    const maxSt = (b.choice && b.choice.max) || 2;
    const retreatFirst = (b.choice && b.choice.retreatFirst) || 0;
    let basePos = player.pos;
    if (retreatFirst > 0) {
      const retDir = player.pos <= opp.pos ? -1 : 1;
      basePos = Math.max(0, Math.min(8, player.pos + retDir * retreatFirst));
    }
    let bestSt = maxSt;
    let bestFit = -1e9;
    const engAny = engine as Record<string, any>;
    for (let st = minSt; st <= maxSt; st++) {
      const endPos = st === 0 ? basePos : (typeof engAny.simulateAdvance === 'function' ? engAny.simulateAdvance(basePos, opp.pos, st, player).pos : basePos);
      const endDist = Math.abs(endPos - opp.pos);
      let fit = handRangeFitAtDist(player, opp, endDist, charDef, card.uid) + rangeThreatAdjustment(endDist, opp, charDef, oppCharDef);
      const crossed = (basePos < opp.pos && endPos > opp.pos) || (basePos > opp.pos && endPos < opp.pos);
      if (crossed && (player.exceeded || /cross-?up|pass(?:es|ing)?\s+through/i.test(String((card as Record<string, any>).boostText || '')))) fit += 0.6;
      if (fit > bestFit) { bestFit = fit; bestSt = st; }
    }
    choice.advanceSteps = bestSt;
  } else if (choiceKind === 'self_retreat') {
    const minSt = (b.choice && b.choice.min) || 0;
    const maxSt = (b.choice && b.choice.max) || 4;
    const retDir = player.pos <= opp.pos ? -1 : 1;
    let bestSt = minSt;
    let bestFit = -1e9;
    for (let st = minSt; st <= maxSt; st++) {
      const endPos = Math.max(0, Math.min(8, player.pos + retDir * st));
      const endDist = Math.abs(endPos - opp.pos);
      const fit = handRangeFitAtDist(player, opp, endDist, charDef, card.uid) + rangeThreatAdjustment(endDist, opp, charDef, oppCharDef);
      if (fit > bestFit) {
        bestFit = fit;
        bestSt = st;
      }
    }
    choice.advanceSteps = bestSt;
  } else if (choiceKind === 'self_close') {
    const minSt = (b.choice && b.choice.min) || 0;
    const maxSt = (b.choice && b.choice.max) || 2;
    const distNow = Math.abs(player.pos - opp.pos);
    const maxClose = Math.min(maxSt, Math.max(0, distNow - 1));
    let bestSt = Math.min(minSt, maxClose);
    let bestFit = -1e9;
    for (let st = minSt; st <= maxClose; st++) {
      const endDist = Math.max(1, distNow - st);
      const fit = handRangeFitAtDist(player, opp, endDist, charDef, card.uid) + rangeThreatAdjustment(endDist, opp, charDef, oppCharDef);
      if (fit > bestFit) {
        bestFit = fit;
        bestSt = st;
      }
    }
    choice.advanceSteps = bestSt;
  } else if (choiceKind === 'teleport_space') {
    const engAny = engine as Record<string, any>;
    const maxDist = (b.choice && b.choice.maxDist) || 3;
    const spaces: number[] =
      typeof engAny.getTeleportSpaces === 'function' ? engAny.getTeleportSpaces(player, opp, maxDist) : [player.pos];
    let bestSpace = spaces[0] != null ? spaces[0] : player.pos;
    let bestFit = -1e9;
    for (const sp of spaces) {
      const d = Math.abs(sp - opp.pos);
      let fit = handRangeFitAtDist(player, opp, d, charDef, card.uid) + rangeThreatAdjustment(d, opp, charDef, oppCharDef);
      if (charDef && charDef.specialsUltrasStatModsIfAtEdge) {
        if (sp === 0 || sp === 8) fit += 0.35;
      } else if (sp === 0 || sp === 8) {
        fit -= 0.15;
      }
      if (fit > bestFit) { bestFit = fit; bestSpace = sp; }
    }
    choice.teleportSpace = bestSpace;
  } else if (choiceKind === 'teleport_adjacent') {
    const engAny = engine as Record<string, any>;
    const spaces: number[] =
      typeof engAny.getAdjacentEmptySpaces === 'function' ? engAny.getAdjacentEmptySpaces(player, opp) : [];
    if (spaces.length > 0) {
      let bestSpace = spaces[0];
      let bestFit = -1e9;
      for (const sp of spaces) {
        const d = Math.abs(sp - opp.pos);
        let fit = handRangeFitAtDist(player, opp, d, charDef, card.uid) + rangeThreatAdjustment(d, opp, charDef, oppCharDef);
        if (sp === 0 || sp === 8) fit -= 0.25;
        fit += 0.05 * (1 - Math.abs(sp - 4) / 4);
        if (fit > bestFit) { bestFit = fit; bestSpace = sp; }
      }
      choice.teleportSpace = bestSpace;
    }
  } else if (choiceKind === 'self_move_up_to') {
    const maxSt = (b.choice && b.choice.max) || 2;
    const engAny = engine as Record<string, any>;
    const cands: { dir: 'advance' | 'retreat' | null; steps: number; endPos: number }[] = [
      { dir: null, steps: 0, endPos: player.pos },
    ];
    for (let st = 1; st <= maxSt; st++) {
      const endAdv = typeof engAny.simulateAdvance === 'function'
        ? engAny.simulateAdvance(player.pos, opp.pos, st, player).pos
        : player.pos;
      cands.push({ dir: 'advance', steps: st, endPos: endAdv });
      const retDir = player.pos <= opp.pos ? -1 : 1;
      const endRet = Math.max(0, Math.min(8, player.pos + retDir * st));
      cands.push({ dir: 'retreat', steps: st, endPos: endRet });
    }
    let best = cands[0];
    let bestFit = -1e9;
    for (const c of cands) {
      const d = Math.abs(c.endPos - opp.pos);
      const fit = handRangeFitAtDist(player, opp, d, charDef, card.uid) + rangeThreatAdjustment(d, opp, charDef, oppCharDef) - (c.endPos === 0 || c.endPos === 8 ? 0.1 : 0);
      if (fit > bestFit) {
        bestFit = fit;
        best = c;
      }
    }
    choice.moveDirection = best.dir;
    choice.advanceSteps = best.steps;
  } else if (choiceKind === 'life_for_draw') {
    const ch = (b.choice || {}) as Record<string, any>;
    const lifePerDraw = Number(ch.lifePerDraw) || 1;
    const step = lifePerDraw > 0 && lifePerDraw < 1 ? Math.max(1, Math.round(1 / lifePerDraw)) : 1;
    const maxLifeSpend = Math.min(Number(ch.max) || 5, Math.max(0, player.life - 1));
    const maxHand = typeof engine.getMaxHandSize === 'function' ? engine.getMaxHandSize(player.characterKey) : 7;
    const deckSafe = player.reshuffleUsed ? Math.max(0, player.deck.length - 2) : 5;
    const handAfterBoost = Math.max(0, player.hand.length - 1);
    const handRoom = Math.max(0, maxHand - handAfterBoost);
    const handDeficit = Math.max(0, Math.min(handRoom, 5 - handAfterBoost));
    let safeLifeBudget = 0;
    if (player.life >= 24 && handAfterBoost <= 2) safeLifeBudget = 4;
    else if (player.life >= 20 && handAfterBoost <= 3) safeLifeBudget = 3;
    else if (player.life >= 16 && handAfterBoost <= 4) safeLifeBudget = 2;
    else if (player.life >= 13 && handAfterBoost <= 4) safeLifeBudget = 1;
    const rawSpend = Math.max(0, Math.min(maxLifeSpend, deckSafe * step, handDeficit * step, safeLifeBudget));
    choice.lifeSpendForDraw = Math.floor(rawSpend / step) * step;
  } else if (choiceKind === 'gauge_or_move') {
    const amt = Number((b.choice as Record<string, any>).amount) || 1;
    const gaugeNow = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
    const excCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
    const curFitNow = handRangeFitAtDist(player, opp, dist, charDef, card.uid, false, engine) + rangeThreatAdjustment(dist, opp, charDef, oppCharDef);
    const advFit = handRangeFitAtDist(player, opp, Math.max(1, dist - amt), charDef, card.uid, false, engine) + rangeThreatAdjustment(Math.max(1, dist - amt), opp, charDef, oppCharDef);
    const retFit = handRangeFitAtDist(player, opp, Math.min(8, dist + amt), charDef, card.uid, false, engine) + rangeThreatAdjustment(Math.min(8, dist + amt), opp, charDef, oppCharDef);
    const needsGauge =
      (!player.exceeded && gaugeNow < excCost) ||
      (!!(charDef && charDef.grantsMutualCriticalPow) && gaugeNow < 2);
    if (curFitNow === 0 && Math.max(advFit, retFit) > 0) {
      choice.gaugeOrMoveChoice = advFit >= retFit ? 'advance' : 'retreat';
    } else if (needsGauge || (curFitNow > 0 && Math.max(advFit, retFit) <= curFitNow + 0.15)) {
      choice.gaugeOrMoveChoice = 'gauge';
    } else {
      choice.gaugeOrMoveChoice = advFit >= retFit ? 'advance' : 'retreat';
    }
  } else if (choiceKind === 'opp_hand_discard') {
    // Opponent hand is hidden at neutral planning time; engine chooses optimal discard on resolution.
  } else if (choiceKind === 'deck_look' || choiceKind === 'deck_arrange') {
    // Deck-look (Sickle Storm) resolves interactively; deck_arrange uses engine heuristic when omitted.
  } else if (
    choiceKind === 'deck_peek_choice' ||
    choiceKind === 'opp_deck_peek' ||
    choiceKind === 'hand_to_deck_top' ||
    choiceKind === 'hand_multi_discard' ||
    choiceKind === 'opp_hand_normals_discard' ||
    choiceKind === 'deck_search' ||
    choiceKind === 'zone_to_hand' ||
    choiceKind === 'discard_continuous_boost' ||
    choiceKind === 'discard_boost' ||
    choiceKind === 'boost_target_bounce' ||
    choiceKind === 'draw_or_strike'
  ) {
    if (choiceKind === 'discard_boost') {
      const excludeSet = new Set([card.uid, ...baseForceUids]);
      let remForce = 0;
      for (const hc of player.hand) if (hc && !excludeSet.has(hc.uid)) remForce += (hc.isFatality || hc.type === 'fatality') ? 0 : (hc.type === 'ultra' ? 2 : 1);
      for (const gc of player.gauge) if (gc && !excludeSet.has(gc.uid)) remForce += (gc.isFatality || gc.type === 'fatality') ? 0 : (gc.type === 'ultra' ? 2 : 1);
      let bestCard: Layer2CardInstance | null = null;
      let bestScore = 0;
      for (const dc of player.discard) {
        if (!dc || !dc.boost || !dc.boost.continuous || dc.isFatality || dc.type === 'fatality') continue;
        if ((Number(dc.boost.force) || 0) > remForce) continue;
        const sv = scoreContinuousBoostCard(dc, dist);
        if (sv > bestScore) {
          bestScore = sv;
          bestCard = dc;
        }
      }
      if (bestCard) {
        choice.targetBoostUid = bestCard.uid;
        choice.targetBoostKey = bestCard.key;
      } else {
        choice.targetBoostUid = null;
      }
    } else if (choiceKind === 'discard_continuous_boost' || choiceKind === 'boost_target_bounce') {
      let bestEntry: { card: Layer2CardInstance } | null = null;
      let bestSwing = -Infinity;
      for (const be of opp.boostsInPlay) {
        const sv = scoreContinuousBoostCard(be.card, dist);
        if (sv > bestSwing) {
          bestSwing = sv;
          bestEntry = be;
        }
      }
      for (const be of player.boostsInPlay) {
        const sv = scoreContinuousBoostCard(be.card, dist);
        const isHostile = sv < -0.1 || !!(be && (be as Record<string, any>).ownerId && (be as Record<string, any>).ownerId !== player.id);
        const swing = isHostile ? Math.max(0.55, -sv) : -sv - 0.5;
        if (opp.boostsInPlay.length === 0 ? swing > bestSwing : (isHostile && swing > bestSwing)) {
          bestSwing = swing;
          bestEntry = be;
        }
      }
      if (bestEntry) {
        choice.targetBoostUid = bestEntry.card.uid;
        choice.targetBoostKey = bestEntry.card.key;
      }
      if (choiceKind === 'boost_target_bounce' && (b.choice as Record<string, any>)?.drawOrAction) {
        const deckDanger = !!(player.reshuffleUsed && player.deck.length <= 2);
        const pressLethal = opp.life <= 8 && player.hand.length >= 2 && handRangeFitAtDist(player, opp, dist, charDef, card.uid, false, engine) > 0;
        choice.drawOrActionChoice = (player.hand.length <= 3 && !deckDanger && !pressLethal) ? 'draw' : 'action';
      }
    } else if (choiceKind === 'draw_or_strike') {
      const inRangeNow = handRangeFitAtDist(player, opp, Math.max(1, dist - 1), charDef, card.uid, false, engine);
      choice.drawOrStrikeChoice = inRangeNow > 0 ? 'strike' : 'draw';
    } else if (choiceKind === 'deck_peek_choice') {
      const canHitNow = handRangeFitAtDist(player, opp, dist, charDef, card.uid, false, engine) > 0;
      const topKnown = Array.isArray(player.knownDeckTop) && player.knownDeckTop.length > 0 ? player.knownDeckTop[player.knownDeckTop.length - 1] : null;
      const topCard = topKnown && Array.isArray(player.deck) && player.deck.length > 0 ? player.deck[player.deck.length - 1] : null;
      const topIsFreeEmptyUltra = !!(topCard && topCard.key === topKnown && topCard.freeIfEmptyHand);
      if (canHitNow && player.gauge.length >= 2 && !topIsFreeEmptyUltra) {
        choice.strikeOrGaugeChoice = 'strike';
      } else {
        choice.strikeOrGaugeChoice = 'gauge';
      }
    } else if (choiceKind === 'opp_deck_peek') {
      if (!(b.choice as Record<string, any>)?.peekOnly) {
        choice.discardOppDeckTop = true;
      }
    } else if (choiceKind === 'zone_to_hand') {
      const zoneName = String((b.choice as Record<string, any>)?.zone || 'gauge');
      const src = ((player as Record<string, any>)[zoneName] || []) as Layer2CardInstance[];
      if (src.length > 0) choice.zoneCardUid = src[src.length - 1].uid;
    } else if (choiceKind === 'hand_to_deck_top') {
      const excludeSet = new Set([card.uid, ...baseForceUids]);
      const rem = player.hand.filter((c) => !excludeSet.has(c.uid));
      if (rem.length > 0) {
        const holdsTopDeckPowAttack = rem.some((hc) =>
          hc && !hc.alwaysMiss && (hc.pow || 0) === 0 && typeof hc.text === 'string' && /top card of your deck.*printed POW/i.test(hc.text),
        );
        if (holdsTopDeckPowAttack) {
          const rig = rem.slice().sort((a, b2) => (b2.pow || 0) - (a.pow || 0))[0];
          choice.handToDeckTopUid = rig.uid;
          choice.skipDrawStep = false;
        } else {
          const mrvCtx = buildMrvContext(engine, player, opp, dist, charDef);
          const pick = rem.slice().sort((a, b2) => computeHandCardMrv(a, mrvCtx) - computeHandCardMrv(b2, mrvCtx))[0];
          choice.handToDeckTopUid = pick.uid;
          choice.skipDrawStep = rem.length - 1 <= 1 && player.hand.some((hc) => hc && hc.freeIfEmptyHand);
        }
      }
    } else if (choiceKind === 'hand_multi_discard') {
      const excludeSet = new Set([card.uid, ...baseForceUids]);
      const rem = player.hand.filter((c) => !excludeSet.has(c.uid));
      const hasFreeEmptyUltra = rem.some((hc) => hc && hc.freeIfEmptyHand && canCardReachAtDist(hc, dist, player, opp, charDef, undefined, true));
      if (hasFreeEmptyUltra && rem.length > 1) {
        const keep = rem.find((hc) => hc && hc.freeIfEmptyHand && canCardReachAtDist(hc, dist, player, opp, charDef, undefined, true));
        choice.discardUids = keep ? rem.filter((c) => c.uid !== keep.uid).map((c) => c.uid) : [];
      } else {
        choice.discardUids = [];
      }
    } else if (choiceKind === 'deck_search') {
      const deckCards = Array.isArray(player.deck) ? player.deck : [];
      if (deckCards.length > 0) {
        const bestDeckCard = deckCards.slice().sort((a, b2) => {
          const scoreCard = (dc: Layer2CardInstance) =>
            (dc.freeIfEmptyHand ? 10 : 0) +
            (canCardReachAtDist(dc, dist, player, opp, charDef, undefined, true) ? 3 : 0) +
            (dc.type === 'ultra' ? 2 : dc.type === 'special' ? 1 : 0) +
            (dc.pow || 0) * 0.25;
          return scoreCard(b2) - scoreCard(a);
        })[0];
        if (bestDeckCard) {
          choice.deckSearchCardUid = bestDeckCard.uid;
          const excludeSet = new Set([card.uid, ...baseForceUids]);
          const remHand = player.hand.filter((c) => !excludeSet.has(c.uid));
          const downTo = Number((b.choice as Record<string, any>)?.discardDownTo ?? 1);
          if (downTo === 1 && remHand.length > 0) {
            choice.discardUids = remHand.map((c) => c.uid);
          }
          choice.skipDrawStep = !!bestDeckCard.freeIfEmptyHand;
        }
      }
    }
    if ((b.choice as Record<string, any>)?.thenHandToGauge) {
      const excludeSet = new Set([card.uid, ...baseForceUids]);
      const rem = player.hand.filter((c) => !excludeSet.has(c.uid));
      if (rem.length > 0) {
        const mrvCtx = buildMrvContext(engine, player, opp, dist, charDef);
        const pick = rem.slice().sort((a, b2) => computeHandCardMrv(a, mrvCtx) - computeHandCardMrv(b2, mrvCtx))[0];
        choice.handToGaugeUid = pick.uid;
      }
    }
  }

  const optSpend = b.optionalForceSpend as Record<string, any> | undefined;
  if (optSpend && typeof optSpend.max === 'number' && optSpend.max > 0) {
    const minSpend = Math.max(0, Number(optSpend.min) || 0);
    const healPerForce = Number(optSpend.healPerForce) || 0;
    const discardToGaugePerForce = Number(optSpend.discardToGaugePerForce) || 0;
    const excludeSet = [card.uid, ...baseForceUids];
    let want = 0;
    if (optSpend.triggersStrike) {
      const targetSpend = Math.max(1, minSpend);
      const bSumOpt = getBoostEffectSummary(card, dist);
      const advSteps = Number(choice.advanceSteps) || 0;
      let postDistEst = dist;
      if (choiceKind === 'self_retreat' && advSteps > 0) {
        postDistEst = Math.min(8, dist + advSteps);
      } else if (choiceKind === 'self_close' && advSteps > 0) {
        postDistEst = Math.max(1, dist - advSteps);
      } else if (advSteps > 0) {
        postDistEst = choice.moveDirection === 'retreat'
          ? Math.min(8, dist + advSteps)
          : Math.max(1, dist - advSteps);
      } else {
        if (bSumOpt.close > 0) postDistEst = Math.max(1, postDistEst - bSumOpt.close);
        if (bSumOpt.advance > 0) postDistEst = bSumOpt.advance < postDistEst ? postDistEst - bSumOpt.advance : Math.max(1, 1 + bSumOpt.advance - postDistEst);
        if (bSumOpt.pull > 0) postDistEst = Math.max(1, postDistEst - bSumOpt.pull);
        if (bSumOpt.retreat > 0) postDistEst = Math.min(8, postDistEst + bSumOpt.retreat);
        if (bSumOpt.push > 0) postDistEst = Math.min(8, postDistEst + bSumOpt.push);
      }
      const fit = handRangeFitAtDist(player, opp, postDistEst, charDef, card.uid, !!b.continuous, engine);
      if (fit > 0) want = Math.min(optSpend.max, targetSpend);
    } else if (healPerForce > 0 || discardToGaugePerForce > 0) {
      const exceedCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
      const needExceed = !player.exceeded && player.gauge.length < exceedCost;
      const missingLife = Math.max(0, player.maxLife - player.life);
      const availDiscard = Array.isArray(player.discard) ? player.discard.length : 0;
      const gaugeCap = discardToGaugePerForce > 0 ? Math.min(optSpend.max, availDiscard) : 0;
      const healWant = healPerForce > 0 ? Math.min(optSpend.max, missingLife) : 0;
      if (player.life <= 18 || (needExceed && gaugeCap > 0) || missingLife >= 2) {
        want = Math.min(optSpend.max, Math.max(healWant, needExceed ? gaugeCap : 0));
      } else if (player.hand.length >= 4 && (healWant >= 1 || gaugeCap >= 1)) {
        want = 1;
      }
    } else {
      const bText = String((card as Record<string, any>).boostText || '');
      const handAfterBase = Math.max(0, player.hand.length - 1 - (Number(b.force) || 0));
      if (/Push\s+\d+/i.test(bText) && dist <= 2 && !(player.reshuffleUsed && player.deck.length <= 4)) {
        const oppIsR1Brawler = !!(
          oppCharDef &&
          ((oppCharDef.extraCriticalStatsIfOpponentAtRange1 && opp.gauge.length >= 1) || oppCharDef.rangeConditionalStatBonus)
        );
        if (oppIsR1Brawler || handAfterBase <= 5 || dist === 1) {
          want = Math.min(optSpend.max, dist === 1 ? 2 : 1);
        }
      } else if (/draw\s+\d+/i.test(bText) && !(player.reshuffleUsed && player.deck.length <= 4) && handAfterBase <= 5) {
        if (handAfterBase <= 3 && (!player.reshuffleUsed || player.deck.length >= 6)) {
          want = optSpend.max;
        } else {
          want = Math.min(optSpend.max, Math.max(1, minSpend));
        }
      } else if (/Specials?\s+from\s+your\s+discard/i.test(bText) && player.discard.filter((dc) => dc && dc.type === 'special').length >= 1) {
        want = Math.max(minSpend, Math.min(optSpend.max, 2));
      } else if (/Close\s+1/i.test(bText) && dist >= 2) {
        want = Math.min(optSpend.max, Math.max(minSpend, dist - 1));
      }
    }
    if (want > 0 && want >= minSpend) {
      const plan = selectCanonicalForce(engine, player, opp, want, {
        targetDist: dist,
        excludeUids: excludeSet,
        allowGauge: player.life <= 12,
        charDef,
      });
      if (plan && plan.forceUids.length > 0) {
        choice.bonusForceUids = [...plan.forceUids];
        choice.bonusForceKeys = plan.forceCardKeys.map((e) => e.key);
      } else {
        choice.bonusForceUids = [];
        choice.bonusForceKeys = [];
      }
    } else {
      choice.bonusForceUids = [];
      choice.bonusForceKeys = [];
    }
  }

  return choice;
}

/**
 * Enumerates <= 16 canonical macro-actions for `actorId` directly from `Engine.getLegalNeutralActions`.
 * Every returned action is guaranteed legal by the Rules Oracle and carries bound canonical Force
 * payments and Boost choices.
 */
export function enumerateCanonicalNeutralMacros(
  engine: Layer2EngineInstance,
  actorId: 'p1' | 'p2',
  globals: EngineGlobals,
  opts: { maxMacros?: number; includeCancelVariants?: boolean } = {},
): NeutralMacroAction[] {
  const player = engine.P(actorId);
  const opp = engine.P(engine.other(actorId));
  const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
  const rawLegal: LegalNeutralAction[] = engine.getLegalNeutralActions(actorId);
  const maxMacros = opts.maxMacros || 18;
  const includeCancelVariants = opts.includeCancelVariants !== false;

  const macros: NeutralMacroAction[] = [];
  const seenIds = new Set<string>();
  const gaugeCount = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
  const exceedCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
  const curDist = Math.abs(player.pos - opp.pos);
  const curFit = handRangeFitAtDist(player, opp, curDist, charDef, undefined, false, engine);

  const cancelInfo = getCancelBehaviorInfo(charDef, !!player.exceeded);
  const hasCancelSynergy =
    cancelInfo.hasMove ||
    cancelInfo.draws > 0 ||
    cancelInfo.powBonus > 0 ||
    (!!(charDef && charDef.multiCancelBurst) && player.boostsInPlay.length > 0);
  const reserveFloor = (charDef && charDef.preferredExceedReserveGauge) || 0;
  const alreadyCanceledThisTurn = !!(player.turnState && player.turnState.canceledThisTurn);
  const canConsiderCancel =
    !(alreadyCanceledThisTurn && !(charDef && charDef.multiCancelBurst) && opp.life > 8) &&
    (player.exceeded ||
      exceedCost === 0 ||
      gaugeCount > exceedCost + reserveFloor ||
      opp.life <= 10 ||
      hasCancelSynergy ||
      (cancelInfo.hasMove && curFit > 0));

  const pushMacro = (m: NeutralMacroAction) => {
    if (seenIds.has(m.actionId)) return;
    seenIds.add(m.actionId);
    macros.push(m);
  };

  // Helper to resolve canonical card uid from hand by key
  const handCardByKey = new Map<string, Layer2CardInstance>();
  for (const c of player.hand) {
    if (!handCardByKey.has(c.key)) handCardByKey.set(c.key, c);
  }

  // Skip strictly-dominated paid Move when an equivalent cheaper bidirectional self-move Character Action is legal
  const hasLegalCharAction = rawLegal.some((a) => a.type === 'action');
  const charAct = hasLegalCharAction && charDef && charDef.action ? charDef.action : null;
  const charActForceCost = charAct
    ? (typeof charAct.cost?.force === 'number'
        ? charAct.cost.force
        : (typeof charAct.forceCost === 'number' ? charAct.forceCost : 0))
    : Infinity;
  const charActMoveAmt =
    charAct && charAct.needsDirection && charAct.planning && typeof charAct.planning.moveAmount === 'number'
      ? charAct.planning.moveAmount
      : 0;
  const charActResolveSrc = charAct && typeof charAct.resolve === 'function' ? String(charAct.resolve) : '';
  const charActIsSelfBidirectionalMove =
    charActMoveAmt > 0 && charActResolveSrc.includes('advanceSelf') && charActResolveSrc.includes('retreatSelf');
  const charActMillUnsafe = !!(
    player.exceeded &&
    Number(charAct?.planning?.exceededDraws) > 0 &&
    player.reshuffleUsed &&
    player.deck.length <= 2
  );
  const freeBidirectionalSelfMoveSteps =
    charActIsSelfBidirectionalMove && !charActMillUnsafe ? charActMoveAmt : 0;

  for (let i = 0; i < rawLegal.length; i++) {
    const act = rawLegal[i];
    if (act.type === 'strike') {
      const fatCardInHand = player.fatalityState === 'in_hand'
        ? (player.hand.find((c) => c && (c.isFatality || c.type === 'fatality')) || player.fatalityCard || null)
        : null;
      const fatThresh = fatCardInHand && fatCardInHand.fatalityThreshold != null ? fatCardInHand.fatalityThreshold : 8;
      const hasLiveFatInHand = !!(
        fatCardInHand &&
        gaugeCount >= 2 &&
        opp.life <= fatThresh &&
        canCardReachAtDist(fatCardInHand, Math.abs(player.pos - opp.pos), player, opp, charDef, undefined, true)
      );
      const allowProactiveStrike =
        curFit > 0 ||
        !!player.chargedCard ||
        hasLiveFatInHand ||
        player.hand.length === 0 ||
        !!(charDef && (charDef.wildSwingCritical || charDef.wildSwingCriticalStatMods)) ||
        !!(player.exceeded && charDef && charDef.revertOnNonStrikeTurn) ||
        (player.reshuffleUsed && player.deck.length <= 2) ||
        rawLegal.length === 1;
      if (allowProactiveStrike) {
        pushMacro({
          actionId: 'strike',
          label: 'Initiate Strike',
          payload: { type: 'strike' },
          forceCost: 0,
        });
      }
      continue;
    }

    if (act.type === 'exceed') {
      const exceedMeta = probeOnExceedMeta(charDef);
      let postExceedDist = curDist;
      if (exceedMeta.onExceedCloses > 0) postExceedDist = Math.max(1, postExceedDist - exceedMeta.onExceedCloses);
      if (exceedMeta.onExceedRetreats > 0) postExceedDist = Math.min(8, postExceedDist + exceedMeta.onExceedRetreats);
      const postExceedFit = postExceedDist !== curDist
        ? handRangeFitAtDist(player, opp, postExceedDist, charDef, undefined, false, engine)
        : curFit;
      const wantFollowup = postExceedFit > 0 || !!(charDef && charDef.sealsUltras);

      // Prepare optional post-Exceed character action payloads (Balrog charge / M. Bison hand-to-gauge)
      let exceedChargeCardKey: string | null | undefined;
      let exceedHandToGaugeKeys: string[] | undefined;
      const actionDef = charDef && charDef.action ? (charDef.action as Record<string, any>) : null;
      if (exceedMeta.onExceedMayAction && actionDef && actionDef.needsHandToChargeChoice && !player.chargedCard && player.hand.length > 0) {
        let bestCard: Layer2CardInstance | null = null;
        let bestSc = -1e9;
        for (const hc of player.hand) {
          if (!hc || hc.isFatality || hc.type === 'fatality') continue;
          const effCost = getEffectiveCardGaugeCost(engine, player, hc);
          const unaffordable = hc.type === 'ultra' && effCost > Math.max(0, gaugeCount - exceedCost);
          const reaches = cardCanReach(hc, postExceedDist, player, opp, charDef, 0, Math.max(0, gaugeCount - exceedCost));
          const hooks = hc.hooks as Record<string, any> | null | undefined;
          const cMods = hooks && hooks.fromChargedCardStatMods as Record<string, number> | undefined;
          const chargeBonus = cMods
            ? (cMods.pow || 0) * 1.1 + (cMods.spd || 0) * 1.3 + (cMods.arm || 0) * 0.7 + (cMods.grd || 0) * 0.5
            : 0;
          const sc =
            (unaffordable ? -20 : 0) +
            (hc.alwaysMiss ? -6 : (hc.pow || 0) * 1.1 + (hc.spd || 0) * 0.45) +
            chargeBonus +
            (reaches ? 3.5 : 0) +
            (hc.type === 'special' || hc.type === 'ultra' ? 3.5 : -1.5);
          if (sc > bestSc) { bestSc = sc; bestCard = hc; }
        }
        exceedChargeCardKey = bestCard ? bestCard.key : null;
      }
      if (exceedMeta.onExceedMayAction && actionDef && actionDef.needsHandToGaugeChoice && player.hand.length > 0) {
        const maxH2G = typeof actionDef.maxHandToGauge === 'function'
          ? actionDef.maxHandToGauge({ ...player, exceeded: true })
          : 3;
        const n = Math.min(maxH2G, Math.max(1, player.hand.length - 2));
        const mrvCtx = buildMrvContext(engine, player, opp, postExceedDist, charDef);
        const picked = player.hand
          .filter((c) => c && !c.isFatality && c.type !== 'fatality')
          .slice()
          .sort((a, b2) => computeHandCardMrv(a, mrvCtx) - computeHandCardMrv(b2, mrvCtx))
          .slice(0, n);
        if (picked.length > 0) {
          exceedHandToGaugeKeys = picked.map((c) => c.key);
        }
      }

      if (exceedMeta.onExceedMayStrike) {
        // Branch both Exceed -> Pass and Exceed -> Strike so IS-MCTS accurately values post-Exceed draw/close
        pushMacro({
          actionId: 'exceed',
          label: 'Exceed',
          payload: {
            type: 'exceed',
            followUpStrike: false,
            followUpAction: false,
          },
          forceCost: 0,
        });
        pushMacro({
          actionId: 'exceed+strike',
          label: 'Exceed + Strike',
          payload: {
            type: 'exceed',
            followUpStrike: true,
            followUpAction: false,
          },
          forceCost: 0,
        });
      } else if (exceedMeta.onExceedMayHandToGauge && player.hand.length >= 1) {
        // Branch Giovanna's optional Exceed hand-to-gauge so search and execution agree at every hand size
        const gPlan = selectCanonicalForce(engine, player, opp, 1, {
          targetDist: postExceedDist,
          allowGauge: false,
          charDef,
        });
        const gKey = (gPlan && gPlan.forceCardKeys[0] && gPlan.forceCardKeys[0].key) || null;
        pushMacro({
          actionId: 'exceed',
          label: 'Exceed [Keep Hand]',
          payload: {
            type: 'exceed',
            followUpStrike: false,
            followUpAction: false,
            handToGaugeUid: null,
            handToGaugeKey: null,
          },
          forceCost: 0,
        });
        if (gKey) {
          pushMacro({
            actionId: 'exceed+gauge',
            label: 'Exceed [+1 Gauge]',
            payload: {
              type: 'exceed',
              followUpStrike: false,
              followUpAction: false,
              handToGaugeKey: gKey,
            },
            forceCost: 0,
          });
        }
      } else if (exceedMeta.onExceedMayAction && ((exceedChargeCardKey != null) || (exceedHandToGaugeKeys && exceedHandToGaugeKeys.length > 0))) {
        // Branch Balrog / M. Bison post-Exceed Character Action vs plain Exceed
        pushMacro({
          actionId: 'exceed',
          label: 'Exceed',
          payload: {
            type: 'exceed',
            followUpStrike: false,
            followUpAction: false,
          },
          forceCost: 0,
        });
        pushMacro({
          actionId: 'exceed+action',
          label: 'Exceed + Action',
          payload: {
            type: 'exceed',
            followUpStrike: false,
            followUpAction: true,
            ...(exceedChargeCardKey ? { chargeCardKey: exceedChargeCardKey } : {}),
            ...(exceedHandToGaugeKeys ? { handToGaugeKeys: exceedHandToGaugeKeys } : {}),
          },
          forceCost: 0,
        });
      } else {
        pushMacro({
          actionId: 'exceed',
          label: 'Exceed',
          payload: {
            type: 'exceed',
            followUpStrike: wantFollowup,
            followUpAction: false,
          },
          forceCost: 0,
        });
      }
      continue;
    }

    if (act.type === 'prepare') {
      pushMacro({
        actionId: 'prepare',
        label: 'Prepare (Draw 1)',
        payload: { type: 'prepare' },
        forceCost: 0,
      });
      continue;
    }

    if (act.type === 'reshuffle') {
      pushMacro({
        actionId: 'reshuffle',
        label: 'Manual Reshuffle',
        payload: { type: 'reshuffle' },
        forceCost: 0,
      });
      continue;
    }

    if (act.type === 'burst') {
      pushMacro({
        actionId: `burst:${act.cardKey || 'astral'}`,
        label: `Burst (${act.cardKey || 'Extra Actions'})`,
        payload: { type: 'burst', cardKey: act.cardKey, boostUid: act.boostUid },
        forceCost: 0,
        cardKey: act.cardKey,
      });
      continue;
    }

    if (act.type === 'discard_opp_boost') {
      const cost = act.forceCost || 2;
      const plan = selectCanonicalForce(engine, player, opp, cost, {
        targetDist: Math.abs(player.pos - opp.pos),
        afterEndTurnDraw: true,
        charDef,
      });
      if (!plan) continue;
      const targetEntry = [...opp.boostsInPlay, ...player.boostsInPlay].find(
        (b) => b && b.card && (b.card.uid === act.boostUid || b.card.key === act.cardKey),
      );
      const targetName = act.cardName || (targetEntry && targetEntry.card && targetEntry.card.name) || act.cardKey || 'Opponent Boost';
      pushMacro({
        actionId: `discard_opp_boost:${act.cardKey || act.boostUid || 'boost'}`,
        label: `Discard ${targetName} (${cost}F)`,
        payload: {
          type: 'discard_opp_boost',
          cardKey: act.cardKey,
          boostUid: act.boostUid,
          forceCardKeys: plan.forceCardKeys,
          forceUids: plan.forceUids,
        },
        forceCost: cost,
        cardKey: act.cardKey,
      });
      continue;
    }

    if (act.type === 'move' && typeof act.targetSpace === 'number') {
      const cost = act.forceCost || 0;
      const targetDist = Math.abs(act.targetSpace - opp.pos);
      const plan = selectCanonicalForce(engine, player, opp, cost, {
        targetDist,
        afterEndTurnDraw: true,
        charDef,
      });
      if (!plan) continue;
      const dirWord = act.direction === 'advance' ? 'Advance' : 'Retreat';
      const crossed = act.direction === 'advance' &&
        ((player.pos < opp.pos && act.targetSpace > opp.pos) || (player.pos > opp.pos && act.targetSpace < opp.pos));
      const canPassThroughStrike = !!(
        crossed &&
        charDef &&
        typeof charDef.mayStrikeOnMovePassThrough === 'function' &&
        charDef.mayStrikeOnMovePassThrough(player)
      );
      const moveSteps = act.steps || Math.abs(act.targetSpace - player.pos);
      if (
        !canPassThroughStrike &&
        freeBidirectionalSelfMoveSteps > 0 &&
        moveSteps === freeBidirectionalSelfMoveSteps &&
        cost > charActForceCost
      ) {
        continue;
      }
      if (canPassThroughStrike) {
        pushMacro({
          actionId: `move:${act.targetSpace}+strike`,
          label: `Move to Space ${act.targetSpace + 1} (${dirWord} ${act.steps || cost}, ${cost}F) + Strike`,
          payload: {
            type: 'move',
            targetSpace: act.targetSpace,
            direction: act.direction,
            steps: act.steps,
            forceCardKeys: plan.forceCardKeys,
            forceUids: plan.forceUids,
            followUpStrike: true,
          },
          forceCost: cost,
          targetSpace: act.targetSpace,
        });
      }
      pushMacro({
        actionId: `move:${act.targetSpace}`,
        label: `Move to Space ${act.targetSpace + 1} (${dirWord} ${act.steps || cost}, ${cost}F)`,
        payload: {
          type: 'move',
          targetSpace: act.targetSpace,
          direction: act.direction,
          steps: act.steps,
          forceCardKeys: plan.forceCardKeys,
          forceUids: plan.forceUids,
          ...(canPassThroughStrike ? { followUpStrike: false } : {}),
        },
        forceCost: cost,
        targetSpace: act.targetSpace,
      });
      continue;
    }

    if (act.type === 'boost' && act.cardKey) {
      const card = (act.uid && player.hand.find((c) => c.uid === act.uid)) || handCardByKey.get(act.cardKey);
      if (!card || !card.boost) continue;
      if (
        card.boost.doublePositivePowBonuses &&
        player.boostsInPlay.some((be) => be && be.card && be.card.boost && be.card.boost.doublePositivePowBonuses)
      ) {
        continue; // Redundant second doublePositivePowBonuses boost does nothing
      }
      if (
        card.boost.grantsBurstAction &&
        player.boostsInPlay.some((be) => be && be.card && be.card.boost && be.card.boost.grantsBurstAction)
      ) {
        continue; // Redundant second Burst-action Continuous Boost (e.g., One Vision)
      }
      if (
        card.boost.movementImmune &&
        player.boostsInPlay.some((be) => be && be.card && be.card.boost && be.card.boost.movementImmune && be.card.key === card.key)
      ) {
        continue; // Redundant duplicate self-slowing movement-immune Continuous Boost (e.g., Spark Bolt)
      }
      const bSum = getBoostEffectSummary(card, curDist);
      const bTextFlags = getBoostTextFlags(card);
      const bStaticScore = scoreContinuousBoostCard(card, curDist);
      const hasAnyStatMods = !!(
        card.boost.statMods &&
        ((card.boost.statMods.pow || 0) !== 0 ||
          (card.boost.statMods.spd || 0) !== 0 ||
          (card.boost.statMods.arm || 0) !== 0 ||
          (card.boost.statMods.grd || 0) !== 0)
      );
      const hasDiscardToHandNow = !!(
        typeof card.boost.resolve === 'function' &&
        bTextFlags.discardToHand &&
        !card.boost.optionalForceSpend &&
        (/Specials?\s+from\s+your\s+discard/i.test(String((card as Record<string, any>).boostText || ''))
          ? player.discard.some((dc) => dc && dc.type === 'special')
          : player.discard.length > 0)
      );
      const hasGaugeBounceNow = !!(bTextFlags.returnsGaugeToHand && player.gauge.length > 0);
      if (bTextFlags.returnsGaugeToHand && player.gauge.length === 0) {
        continue; // Returns 0 Gauge cards to hand and wastes the card (e.g., Mortobato at 0G)
      }
      if (card.boost.continuous) {
        const hasAnyContCapability =
          hasAnyStatMods ||
          bStaticScore !== 0 ||
          bSum.draw > 0 ||
          bSum.advance > 0 ||
          bSum.close > 0 ||
          bSum.retreat > 0 ||
          bSum.push > 0 ||
          bSum.pull > 0 ||
          bSum.gainGauge > 0 ||
          !!card.boost.grantsBeforeInteractiveMove ||
          !!card.boost.beforeOptionalGaugeSpend ||
          !!card.boost.sharedBeforeAdvance ||
          !!card.boost.triggersStrike ||
          !!card.boost.mayTriggerStrike ||
          !!card.boost.conditionalMayTriggerStrike ||
          !!card.boost.bonusAction ||
          !!card.boost.optionalForceSpend ||
          !!card.boost.choice ||
          hasBoostGatedCharPassive(charDef);
        if (!hasAnyContCapability) {
          continue; // Deferred empty Continuous Boost with no active stats/hooks
        }
      } else {
        const hasNonStrikeEffect =
          bSum.draw !== 0 ||
          bSum.advance > 0 ||
          bSum.close > 0 ||
          bSum.retreat > 0 ||
          bSum.push > 0 ||
          bSum.pull > 0 ||
          bSum.gainGauge > 0 ||
          (bSum.gainLife || 0) > 0 ||
          (bSum.gainKunai || 0) > 0 ||
          (player.chargedCard && (bSum.drawIfCharged || 0) > 0) ||
          !!bSum.bonusAction ||
          !!bSum.forceExceed ||
          !!bSum.revivesContinuousBoost ||
          !!bSum.sealedToHand ||
          (bSum.discardToGaugeMax || 0) > 0 ||
          !!card.boost.toGaugeInstead ||
          !!card.boost.toFuhaInstead ||
          !!card.boost.toGaugeAfterStrike ||
          !!card.boost.opponentSetsFirst ||
          !!card.boost.optionalForceSpend ||
          !!card.boost.choice ||
          hasDiscardToHandNow ||
          hasGaugeBounceNow;
        if (!hasNonStrikeEffect) {
          continue; // Conditional/out-of-range zero-effect one-off Boost (e.g., Sledgehammer R!=1, Zantetsu R!=3, Dauro 0 Specials)
        }
      }

      const cost = act.forceCost || 0;
      const plan = selectCanonicalForce(engine, player, opp, cost, {
        targetDist: curDist,
        excludeUids: [card.uid],
        afterEndTurnDraw: !card.boost.bonusAction && !card.boost.triggersStrike,
        charDef,
      });
      if (!plan) continue;
      const baseBoostChoice = buildCanonicalBoostChoice(engine, player, opp, card, plan.forceUids, globals);
      if (
        !card.boost.continuous &&
        card.boost.optionalForceSpend &&
        !(card.boost.optionalForceSpend as Record<string, any>).triggersStrike &&
        !card.boost.bonusAction &&
        !card.boost.triggersStrike &&
        bSum.draw === 0 &&
        bSum.advance === 0 &&
        bSum.close === 0 &&
        bSum.retreat === 0 &&
        bSum.push === 0 &&
        bSum.pull === 0 &&
        bSum.gainGauge === 0 &&
        (!Array.isArray(baseBoostChoice.bonusForceUids) || baseBoostChoice.bonusForceUids.length === 0)
      ) {
        continue; // Prune no-op 0-Force optionalForceSpend discard boost (e.g., Winter Mantis at Range 5/full hand)
      }
      const boostLabel = card.boost.name ? `${card.name} — ${card.boost.name}` : card.name;
      let postDistForFollowup = curDist;
      if (bSum.close > 0) postDistForFollowup = Math.max(1, postDistForFollowup - bSum.close);
      const mayFollowupStrike = !!(
        ((charDef && charDef.mayStrikeAfterContinuousBoost && card.boost.continuous) ||
          card.boost.mayTriggerStrike ||
          bSum.mayTriggerStrike ||
          (card.boost.conditionalMayTriggerStrike && postDistForFollowup === 1)) &&
        !card.boost.triggersStrike &&
        (!card.boost.bonusAction || (charDef && charDef.mayStrikeAfterContinuousBoost && card.boost.continuous))
      );

      // Branch high-impact modal Boost choices so IS-MCTS searches both options instead of 1 guess
      const modalKind = card.boost.choice && card.boost.choice.kind;
      const optSpendSpec = card.boost.optionalForceSpend as Record<string, any> | undefined;
      const modalVariants: { suffix: string; labelQual: string; choice: Record<string, unknown> }[] = [];
      if (modalKind === 'push_pull') {
        modalVariants.push(
          { suffix: ':pull', labelQual: ' [Pull]', choice: { ...baseBoostChoice, pushPullDirection: 'pull' } },
          { suffix: ':push', labelQual: ' [Push]', choice: { ...baseBoostChoice, pushPullDirection: 'push' } },
        );
      } else if (modalKind === 'direction') {
        const dirAmt = Number(card.boost.choice && (card.boost.choice as Record<string, any>).amount) || 1;
        const engAnyDir = engine as Record<string, any>;
        const advEndPos = typeof engAnyDir.simulateAdvance === 'function'
          ? engAnyDir.simulateAdvance(player.pos, opp.pos, dirAmt, player).pos
          : player.pos;
        const retRoom = player.pos <= opp.pos ? player.pos : 8 - player.pos;
        if (advEndPos !== player.pos || retRoom === 0) {
          modalVariants.push(
            { suffix: ':adv', labelQual: ' [Advance]', choice: { ...baseBoostChoice, moveDirection: 'advance' } },
          );
        }
        if (retRoom > 0) {
          modalVariants.push(
            { suffix: ':ret', labelQual: ' [Retreat]', choice: { ...baseBoostChoice, moveDirection: 'retreat' } },
          );
        }
      } else if (modalKind === 'optional_hand_to_gauge' && baseBoostChoice.handToGaugeUid) {
        modalVariants.push(
          { suffix: ':gauge', labelQual: ' [+Gauge]', choice: { ...baseBoostChoice } },
          { suffix: ':keep', labelQual: ' [Keep Hand]', choice: { ...baseBoostChoice, handToGaugeUid: null, handToGaugeKey: null } },
        );
      } else if (modalKind === 'gauge_or_move') {
        modalVariants.push(
          { suffix: ':gauge', labelQual: ' [+Gauge]', choice: { ...baseBoostChoice, gaugeOrMoveChoice: 'gauge' } },
        );
        if (curDist > 1 || player.pos === 0 || player.pos === 8) {
          modalVariants.push(
            { suffix: ':adv', labelQual: ' [Advance]', choice: { ...baseBoostChoice, gaugeOrMoveChoice: 'advance' } },
          );
        }
        if (curDist < 4 || player.life <= 14) {
          modalVariants.push(
            { suffix: ':ret', labelQual: ' [Retreat]', choice: { ...baseBoostChoice, gaugeOrMoveChoice: 'retreat' } },
          );
        }
      } else if (modalKind === 'life_for_draw') {
        const chLfd = (card.boost.choice || {}) as Record<string, any>;
        const lifePerDraw = Number(chLfd.lifePerDraw) || 1;
        const step = lifePerDraw > 0 && lifePerDraw < 1 ? Math.max(1, Math.round(1 / lifePerDraw)) : 1;
        const want = Math.max(0, Number(baseBoostChoice.lifeSpendForDraw) || 0);
        const draws = Math.floor(want / step);
        if (draws > 0) {
          modalVariants.push(
            { suffix: `:draw${draws}`, labelQual: ` [Draw ${draws}]`, choice: { ...baseBoostChoice, lifeSpendForDraw: draws * step } },
          );
          if (draws >= 3) {
            modalVariants.push(
              { suffix: `:draw${draws - 1}`, labelQual: ` [Draw ${draws - 1}]`, choice: { ...baseBoostChoice, lifeSpendForDraw: (draws - 1) * step } },
            );
          }
        } else if (card.boost.continuous) {
          // Keep Continuous base stats (e.g., Ragna Hell's Fang +1 POW / +2 ARM) when life or hand caps draws at 0
          modalVariants.push(
            { suffix: ':base', labelQual: '', choice: { ...baseBoostChoice, lifeSpendForDraw: 0 } },
          );
        }
      } else if (optSpendSpec && optSpendSpec.triggersStrike) {
        const minSpend = Math.max(1, Number(optSpendSpec.min) || 1);
        const hasPlannedSpend = Array.isArray(baseBoostChoice.bonusForceUids) && baseBoostChoice.bonusForceUids.length > 0;
        let spendChoice: Record<string, unknown> | null = hasPlannedSpend ? { ...baseBoostChoice } : null;
        if (!spendChoice) {
          const bonusPlan = selectCanonicalForce(engine, player, opp, minSpend, {
            targetDist: curDist,
            excludeUids: [card.uid, ...plan.forceUids],
            allowGauge: player.life <= 12,
            charDef,
          });
          if (bonusPlan && bonusPlan.forceUids.length > 0) {
            spendChoice = {
              ...baseBoostChoice,
              bonusForceUids: [...bonusPlan.forceUids],
              bonusForceKeys: bonusPlan.forceCardKeys.map((e) => e.key),
            };
          }
        }
        if (spendChoice) {
          modalVariants.push(
            { suffix: '+optstrike', labelQual: ` [Spend ${minSpend}F + Strike]`, choice: spendChoice },
            { suffix: ':nospend', labelQual: ' [No Strike]', choice: { ...baseBoostChoice, bonusForceUids: [], bonusForceKeys: [] } },
          );
        } else {
          modalVariants.push({ suffix: '', labelQual: '', choice: { ...baseBoostChoice, bonusForceUids: [], bonusForceKeys: [] } });
        }
      } else {
        modalVariants.push({ suffix: '', labelQual: '', choice: baseBoostChoice });
      }

      const supportsRetreatAfterBoost = !!(charDef && charDef.mayRetreatAfterBoost && curDist < 8);
      const supportsMove1AfterContBoost = !!(
        charDef &&
        charDef.mayMove1AfterContinuousBoost &&
        player.exceeded &&
        card.boost.continuous
      );
      const hasPowSpdEngineBoostInPlay = player.boostsInPlay.some(
        (be) => be && be.card && be.card.boost && (be.card.boost.spdBonusIfBonusPowAtLeast || be.card.boost.doublePositivePowBonuses),
      );
      const hasDoublePowEngineBoostInPlay = player.boostsInPlay.some((be) => be && be.card && be.card.boost && be.card.boost.doublePositivePowBonuses);
      const hasPosPowBoostInPlay = player.boostsInPlay.some((be) => {
        const bb = be && be.card && be.card.boost;
        return !!bb && (((bb.statMods && bb.statMods.pow) || bb.pow || 0) > 0);
      });
      const helpfulBoostCount = countHelpfulOwnBoosts(player, curDist);
      const isComplementaryPowSpdBoost = !!(
        helpfulBoostCount < 2 &&
        ((card.boost.spdBonusIfBonusPowAtLeast && !player.boostsInPlay.some((be) => be.card.boost?.spdBonusIfBonusPowAtLeast) && (player.exceeded || hasDoublePowEngineBoostInPlay || hasPosPowBoostInPlay)) ||
          (card.boost.doublePositivePowBonuses && !player.boostsInPlay.some((be) => be.card.boost?.doublePositivePowBonuses)) ||
          ((((card.boost.statMods && card.boost.statMods.pow) || card.boost.pow || 0) > 0) && hasPowSpdEngineBoostInPlay))
      );
      const isLifeForDrawBoost = !!(card.boost.choice && card.boost.choice.kind === 'life_for_draw' && player.life >= 12);
      const boostCapPruner = charDef && charDef.gaugeIsBoostArmory ? 3 : 2;
      const isAtPassiveBoostCap = !!(
        card.boost.continuous &&
        card.boost.targetPlayer !== 'opponent' &&
        helpfulBoostCount >= boostCapPruner &&
        !card.boost.triggersStrike &&
        !card.boost.mayTriggerStrike &&
        !card.boost.conditionalMayTriggerStrike &&
        !card.boost.bonusAction &&
        !(charDef && charDef.usesMines && ((player as unknown as Record<string, any>).mines?.length || 0) < 2)
      );
      const hasStunImmuneInPlay = player.boostsInPlay.some((be) => !!(be && be.card && be.card.boost && be.card.boost.stunImmune));
      const isDuplicateStunImmune = !!(
        card.boost.continuous &&
        card.boost.stunImmune &&
        hasStunImmuneInPlay &&
        !isComplementaryPowSpdBoost &&
        !card.boost.triggersStrike &&
        !card.boost.mayTriggerStrike &&
        !card.boost.conditionalMayTriggerStrike &&
        !card.boost.bonusAction &&
        bSum.close === 0 &&
        bSum.advance === 0 &&
        bSum.pull === 0 &&
        bSum.draw === 0 &&
        !(charDef && charDef.gaugeIsBoostArmory && helpfulBoostCount < 3)
      );
      const isRedundantPassiveCont = isAtPassiveBoostCap || isDuplicateStunImmune || !!(
        card.boost.continuous &&
        helpfulBoostCount >= 1 &&
        !isComplementaryPowSpdBoost &&
        !isLifeForDrawBoost &&
        !supportsMove1AfterContBoost &&
        !card.boost.triggersStrike &&
        !card.boost.mayTriggerStrike &&
        !card.boost.conditionalMayTriggerStrike &&
        !card.boost.bonusAction &&
        !card.boost.expireToGaugeAfterTurns &&
        !card.boost.expireToGaugeAtStartOfNextTurn &&
        !card.boost.sustainedForever &&
        !(charDef && charDef.gaugeIsBoostArmory && helpfulBoostCount < 3) &&
        !(charDef && charDef.usesMines && ((player as unknown as Record<string, any>).mines?.length || 0) < 2) &&
        bSum.close === 0 &&
        bSum.advance === 0 &&
        bSum.pull === 0 &&
        bSum.draw === 0 &&
        bSum.gainGauge === 0 &&
        !hasBoostGatedCharPassive(charDef)
      );
      if (!isRedundantPassiveCont) {
        for (const mv of modalVariants) {
          const retreatOpts = supportsRetreatAfterBoost ? [false, true] : [false];
          const move1Opts: readonly ('stay' | 'advance' | 'retreat')[] = supportsMove1AfterContBoost
            ? ['stay', 'advance', 'retreat']
            : ['stay'];
          for (const retreatAfterBoost of retreatOpts) {
            for (const moveAfterContinuousBoost of move1Opts) {
              const mv1Suffix = moveAfterContinuousBoost === 'stay' ? '' : `:${moveAfterContinuousBoost}1`;
              const mv1Label = moveAfterContinuousBoost === 'advance'
                ? ' [Adv 1]'
                : moveAfterContinuousBoost === 'retreat'
                  ? ' [Ret 1]'
                  : '';
              pushMacro({
                actionId: `boost:${card.key}${mv.suffix}${retreatAfterBoost ? ':retreat1' : ''}${mv1Suffix}`,
                label: `Boost: ${boostLabel}${mv.labelQual}${retreatAfterBoost ? ' [Retreat 1]' : ''}${mv1Label}${cost > 0 ? ` (${cost}F)` : ''}`,
                payload: {
                  type: 'boost',
                  cardKey: card.key,
                  uid: card.uid,
                  forceCardKeys: plan.forceCardKeys,
                  forceUids: plan.forceUids,
                  boostChoice: mv.choice,
                  cancel: false,
                  followUpStrike: false,
                  retreatAfterBoost,
                  ...(supportsMove1AfterContBoost ? { moveAfterContinuousBoost } : {}),
                },
                forceCost: cost,
                cardKey: card.key,
                cancelPlan: null,
              });
            }
          }
        }
      }
      const boostChoice = baseBoostChoice;

      // Explicit Boost -> immediate Strike variant for `mayStrikeAfterContinuousBoost`, `mayTriggerStrike`, or Range-1 `conditionalMayTriggerStrike`
      if (mayFollowupStrike) {
        const followupDist = card.boost.conditionalMayTriggerStrike ? postDistForFollowup : curDist;
        const postFit = handRangeFitAtDist(player, opp, followupDist, charDef, card.uid, true, engine);
        if (postFit > 0) {
          pushMacro({
            actionId: `boost:${card.key}+strike`,
            label: `Boost + Strike: ${boostLabel}${cost > 0 ? ` (${cost}F)` : ''}`,
            payload: {
              type: 'boost',
              cardKey: card.key,
              uid: card.uid,
              forceCardKeys: plan.forceCardKeys,
              forceUids: plan.forceUids,
              boostChoice,
              cancel: false,
              followUpStrike: true,
              retreatAfterBoost: false,
            },
            forceCost: cost,
            cardKey: card.key,
            cancelPlan: null,
          });
        }
      }

      // Season 4 Cancel variant: let IS-MCTS explore Cancel whenever gauge >= 1 and not stalling on empty exact-Exceed turn
      if (
        includeCancelVariants &&
        act.cancelable &&
        gaugeCount >= 1 &&
        canConsiderCancel &&
        !card.boost.bonusAction &&
        !card.boost.triggersStrike &&
        !(card.boost.conditionalTriggersStrikeIfCharged && player.chargedCard)
      ) {
        let cancelDir: 'advance' | 'retreat' | 'stay' = 'stay';
        const bSumC = getBoostEffectSummary(card, curDist);
        let cancelDist = curDist;
        if (bSumC.close > 0) cancelDist = Math.max(1, cancelDist - bSumC.close);
        if (bSumC.advance > 0) cancelDist = bSumC.advance < cancelDist ? cancelDist - bSumC.advance : Math.max(1, 1 + bSumC.advance - cancelDist);
        if (bSumC.pull > 0) cancelDist = Math.max(1, cancelDist - bSumC.pull);
        if (bSumC.retreat > 0) cancelDist = Math.min(8, cancelDist + bSumC.retreat);
        if (cancelInfo.hasMove) {
          const stayFit = handRangeFitAtDist(player, opp, cancelDist, charDef, card.uid, !!card.boost.continuous, engine);
          const advDistC = cancelInfo.moveAmount < cancelDist ? cancelDist - cancelInfo.moveAmount : Math.max(1, 1 + cancelInfo.moveAmount - cancelDist);
          const advFit = handRangeFitAtDist(player, opp, advDistC, charDef, card.uid, !!card.boost.continuous, engine);
          const retFit = handRangeFitAtDist(player, opp, Math.min(8, cancelDist + cancelInfo.moveAmount), charDef, card.uid, !!card.boost.continuous, engine);
          if (advFit > stayFit && advFit >= retFit) {
            cancelDir = 'advance';
            cancelDist = advDistC;
          } else if (retFit > stayFit) {
            cancelDir = 'retreat';
            cancelDist = Math.min(8, cancelDist + cancelInfo.moveAmount);
          } else {
            cancelDir = 'stay';
          }
        }
        const exceedCostC = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
        const cancelReach = handRangeFitAtDist(player, opp, cancelDist, charDef, card.uid, !!card.boost.continuous, engine);
        const cancelFollowUp: CancelPlanSpec['followUp'] =
          !player.exceeded && exceedCostC > 0 && gaugeCount - 1 >= exceedCostC && cancelReach === 0
            ? 'exceed'
            : cancelReach > 0
              ? 'strike'
              : null;
        const cancelPlan: CancelPlanSpec = {
          cancel: true,
          cancelMoveDirection: cancelDir,
          followUp: cancelFollowUp,
        };
        pushMacro({
          actionId: `boost:${card.key}+cancel`,
          label: `Boost + Cancel: ${boostLabel} (1G)`,
          payload: {
            type: 'boost',
            cardKey: card.key,
            uid: card.uid,
            forceCardKeys: plan.forceCardKeys,
            forceUids: plan.forceUids,
            boostChoice,
            cancel: true,
            cancelMoveDirection: cancelDir,
            followUpStrike: false,
          },
          forceCost: cost,
          cardKey: card.key,
          cancelPlan,
        });
      }
      continue;
    }

    if (act.type === 'changecards' && typeof act.count === 'number') {
      // Collapse Change Cards to k in {1, 2, 3} (or max legal) to keep branching <= 16
      if (act.count > 3) continue;
      const exceedCostCc = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
      const hasCcGaugeBonus = !!(charDef && charDef.changeCardsForceBonus);
      const readyForCcGauge = hasCcGaugeBonus && (player.exceeded || gaugeCount > exceedCostCc);
      const allowGauge = readyForCcGauge || player.hand.length <= 2;
      const plan = selectCanonicalForce(engine, player, opp, act.count, {
        targetDist: curDist,
        allowGauge,
        afterEndTurnDraw: true,
        charDef,
        isChangeCards: true,
      });
      if (!plan) continue;
      const usedGauge = plan.entries.some((e) => e.zone === 'gauge');
      const mayFollowupStrike = !!(
        usedGauge &&
        charDef &&
        typeof charDef.mayStrikeAfterChangeCards === 'function' &&
        charDef.mayStrikeAfterChangeCards(player)
      );
      if (mayFollowupStrike) {
        pushMacro({
          actionId: `cc:${act.count}`,
          label: `Change Cards (${act.count}F)`,
          payload: {
            type: 'changecards',
            count: act.count,
            forceCardKeys: plan.forceCardKeys,
            forceUids: plan.forceUids,
            followUpStrike: false,
          },
          forceCost: act.count,
        });
        pushMacro({
          actionId: `cc:${act.count}+strike`,
          label: `Change Cards (${act.count}F) + Strike`,
          payload: {
            type: 'changecards',
            count: act.count,
            forceCardKeys: plan.forceCardKeys,
            forceUids: plan.forceUids,
            followUpStrike: true,
          },
          forceCost: act.count,
        });
      } else {
        pushMacro({
          actionId: `cc:${act.count}`,
          label: `Change Cards (${act.count}F)`,
          payload: {
            type: 'changecards',
            count: act.count,
            forceCardKeys: plan.forceCardKeys,
            forceUids: plan.forceUids,
          },
          forceCost: act.count,
        });
      }
      continue;
    }

    if (act.type === 'action') {
      const planning = charDef && charDef.action && charDef.action.planning;
      // Skip no-op Character Actions declaratively via action.planning metadata
      if (planning && planning.needsContinuousBoostInHand) {
        const pool = player.exceeded ? [...player.hand, ...player.gauge] : player.hand;
        if (!pool.some((c) => c && c.boost && c.boost.continuous)) continue;
      }
      if (planning && planning.needsDeck && player.deck.length === 0) {
        continue;
      }

      const cost = act.forceCost || 0;
      const engAnyAct = engine as Record<string, any>;
      const actTextForMove = `${(charDef && charDef.action && charDef.action.label) || ''} ${(charDef && charDef.innateText) || ''}`;
      const resolveSrcAct = charDef && charDef.action && typeof charDef.action.resolve === 'function' ? String(charDef.action.resolve) : '';
      const isAdvanceAction = resolveSrcAct.includes('advanceSelf') || !!(planning && planning.closes && /\bAdvance\b/i.test(actTextForMove) && !/\bClose\b/i.test(actTextForMove));
      const isPullAction = resolveSrcAct.includes('pushToward') || resolveSrcAct.includes('pullTowardWithoutPassing');
      const oppMoveImmuneAct = opp.boostsInPlay.some((b) => !!(b && b.card && b.card.boost && b.card.boost.movementImmune));
      let targetDistForForce = curDist;
      if (planning && planning.closes) {
        if (isAdvanceAction && typeof engAnyAct.simulateAdvance === 'function') {
          targetDistForForce = Math.abs(engAnyAct.simulateAdvance(player.pos, opp.pos, planning.closes, player).pos - opp.pos);
        } else if (isPullAction && oppMoveImmuneAct) {
          targetDistForForce = curDist;
        } else if (isPullAction && player.exceeded && resolveSrcAct.includes('pushToward')) {
          const stepToward = opp.pos > player.pos ? -1 : 1;
          let oPos = opp.pos;
          for (let s = 0; s < planning.closes; s++) {
            let next = oPos + stepToward;
            if (next === player.pos) next += stepToward;
            if (next < 0 || next > 8) break;
            oPos = next;
          }
          targetDistForForce = Math.abs(player.pos - oPos);
        } else {
          targetDistForForce = Math.max(1, curDist - planning.closes);
        }
      }
      const plan = selectCanonicalForce(engine, player, opp, cost, {
        targetDist: targetDistForForce,
        afterEndTurnDraw: !(planning && planning.alwaysStrikes),
        charDef,
      });
      if (!plan) continue;
      // Guard against spending the ONLY continuous boost (or leaving too little Force for its own boost cost) in Jack-O's Action
      if (planning && planning.needsContinuousBoostInHand) {
        const spentSet = new Set(plan.forceUids);
        const remPool = (player.exceeded ? [...player.hand, ...player.gauge] : player.hand).filter(
          (c) => c && !spentSet.has(c.uid),
        );
        const chosen = remPool.find((c) => c.boost && c.boost.continuous);
        if (!chosen) continue;
        const boostForceCost = (chosen.boost && chosen.boost.force) || 0;
        if (boostForceCost > 0) {
          let remForce = 0;
          for (const c of player.hand) {
            if (!spentSet.has(c.uid) && c.uid !== chosen.uid) remForce += engine.forceValueOfCard(c);
          }
          for (const c of player.gauge) {
            if (!spentSet.has(c.uid) && c.uid !== chosen.uid) remForce += engine.forceValueOfCard(c);
          }
          if (remForce < boostForceCost) continue;
        }
      }

      const dirSuffix = act.direction ? `:${act.direction}` : '';
      const stepsSuffix = act.steps != null ? `:steps:${act.steps}` : '';
      const spaceSuffix = act.galsiaAction ? `:galsia:${act.galsiaAction}` : (act.targetSpace != null ? `:sp:${act.targetSpace}` : '');
      let handToGaugeKeys: string[] | undefined;
      if (act.needsHandToGaugeChoice && act.maxHandToGauge) {
        const n = Math.min(act.maxHandToGauge, Math.max(1, player.hand.length - 2));
        const mrvCtx = buildMrvContext(engine, player, opp, curDist, charDef);
        const picked = player.hand
          .filter((c) => c && !c.isFatality && c.type !== 'fatality')
          .slice()
          .sort((a, b2) => computeHandCardMrv(a, mrvCtx) - computeHandCardMrv(b2, mrvCtx))
          .slice(0, n);
        if (picked.length > 0) handToGaugeKeys = picked.map((c) => c.key);
      }
      let chargeCardKey: string | null | undefined;
      let fuhaCardKey: string | null | undefined;
      if (act.needsHandToChargeChoice) {
        if (player.chargedCard || player.hand.length === 0) continue;
        let bestCard = player.hand[0];
        let bestSc = -1e9;
        for (const hc of player.hand) {
          if (!hc) continue;
          const effCost = getEffectiveCardGaugeCost(engine, player, hc);
          const unaffordable = hc.type === 'ultra' && effCost > gaugeCount;
          const reaches = cardCanReach(hc, curDist, player, opp, charDef, 0, gaugeCount);
          const hooks = hc.hooks as Record<string, any> | null | undefined;
          const cMods = hooks && hooks.fromChargedCardStatMods as Record<string, number> | undefined;
          const chargeBonus = cMods
            ? (cMods.pow || 0) * 1.1 + (cMods.spd || 0) * 1.3 + (cMods.arm || 0) * 0.7 + (cMods.grd || 0) * 0.5
            : 0;
          const exPartner = player.hand.find((o) => o && o.uid !== hc.uid && o.key === hc.key);
          const exReady = !!(exPartner && !hc.alwaysMiss && (hc.type !== 'ultra' || effCost + (Number((hc as Record<string, any>).exExtraGaugeCost) || 0) <= gaugeCount));
          const sc =
            (unaffordable ? -20 : 0) +
            (hc.alwaysMiss ? -6 : (hc.pow || 0) * 1.1 + (hc.spd || 0) * 0.45) +
            chargeBonus +
            (exReady ? 1.8 : 0) +
            (reaches ? 3.5 : 0) +
            (hc.type === 'special' || hc.type === 'ultra' ? (player.exceeded ? 3.5 : 2.2) : -1.5);
          if (sc > bestSc) { bestSc = sc; bestCard = hc; }
        }
        chargeCardKey = bestCard ? bestCard.key : null;
      }
      if (act.needsHandToFuhaChoice) {
        if ((player.fuhaCards ? player.fuhaCards.length : 0) >= 3 || player.hand.length === 0) continue;
        const fPlan = selectCanonicalForce(engine, player, opp, 1, {
          targetDist: curDist,
          allowGauge: false,
          charDef,
        });
        fuhaCardKey = (fPlan && fPlan.forceCardKeys[0] && fPlan.forceCardKeys[0].key) || player.hand[0].key;
      }
      const rawActLabel = charDef && charDef.action && charDef.action.label;
      const baseLabel = (typeof rawActLabel === 'function' ? rawActLabel(player) : rawActLabel) || 'Character Action';
      const qualLabel = act.galsiaAction
        ? ` (${act.galsiaAction === 'upgrade' ? 'Upgrade + Draw 1' : act.galsiaAction})`
        : act.direction
        ? ` (${act.direction})`
        : (act.steps != null
          ? ` (${act.steps})`
          : (act.targetSpace != null
            ? ` (Space ${act.targetSpace + 1}${((player.pos < opp.pos && act.targetSpace > opp.pos) || (player.pos > opp.pos && act.targetSpace < opp.pos)) ? ', Cross-up +1 Card' : ''})`
            : ''));
      const actionMayStrike = !!(planning && planning.mayStrike && player.exceeded && !planning.alwaysStrikes);
      if (actionMayStrike) {
        pushMacro({
          actionId: `action${dirSuffix}${stepsSuffix}${spaceSuffix}`,
          label: `${baseLabel}${qualLabel}`,
          payload: {
            type: 'action',
            ...(act.direction ? { direction: act.direction } : {}),
            ...(act.steps != null ? { steps: act.steps } : {}),
            ...(act.targetSpace != null ? { targetSpace: act.targetSpace } : {}),
            forceCardKeys: plan.forceCardKeys,
            forceUids: plan.forceUids,
            handToGaugeKeys,
            ...(chargeCardKey ? { chargeCardKey } : {}),
            ...(fuhaCardKey ? { fuhaCardKey } : {}),
            followUpStrike: false,
          },
          forceCost: cost,
          ...(act.targetSpace != null ? { targetSpace: act.targetSpace } : {}),
        });
        pushMacro({
          actionId: `action${dirSuffix}${stepsSuffix}${spaceSuffix}+strike`,
          label: `${baseLabel}${qualLabel} + Strike`,
          payload: {
            type: 'action',
            ...(act.direction ? { direction: act.direction } : {}),
            ...(act.steps != null ? { steps: act.steps } : {}),
            ...(act.targetSpace != null ? { targetSpace: act.targetSpace } : {}),
            forceCardKeys: plan.forceCardKeys,
            forceUids: plan.forceUids,
            handToGaugeKeys,
            ...(chargeCardKey ? { chargeCardKey } : {}),
            ...(fuhaCardKey ? { fuhaCardKey } : {}),
            followUpStrike: true,
          },
          forceCost: cost,
          ...(act.targetSpace != null ? { targetSpace: act.targetSpace } : {}),
        });
      } else {
        pushMacro({
          actionId: `action${dirSuffix}${stepsSuffix}${spaceSuffix}`,
          label: `${baseLabel}${qualLabel}`,
          payload: {
            type: 'action',
            ...(act.galsiaAction ? { galsiaAction: act.galsiaAction } : {}),
            ...(act.direction ? { direction: act.direction } : {}),
            ...(act.steps != null ? { steps: act.steps } : {}),
            ...(act.targetSpace != null ? { targetSpace: act.targetSpace } : {}),
            forceCardKeys: plan.forceCardKeys,
            forceUids: plan.forceUids,
            handToGaugeKeys,
            ...(chargeCardKey ? { chargeCardKey } : {}),
            ...(fuhaCardKey ? { fuhaCardKey } : {}),
          },
          forceCost: cost,
          ...(act.targetSpace != null ? { targetSpace: act.targetSpace } : {}),
        });
      }
    }
  }

  if (macros.length <= maxMacros) {
    return macros;
  }

  const prefersEdge = !!(charDef && charDef.specialsUltrasStatModsIfAtEdge);

  // Deterministic cap <= maxMacros preserving Strike, Exceed, Prepare, Reshuffle, Action, Burst,
  // best Moves (honoring edge preference & out-of-range urgency), and best Boosts
  const priority = (m: NeutralMacroAction): number => {
    const t = m.payload.type;
    if (t === 'strike') return 100;
    if (t === 'exceed') return 95;
    if (t === 'burst') return 92;
    if (t === 'action') return 88;
    if (t === 'discard_opp_boost') return 86;
    if (t === 'prepare') return 85;
    if (t === 'reshuffle') return 82;
    if (t === 'boost') {
      const card = m.cardKey ? handCardByKey.get(m.cardKey) : undefined;
      const bVal = card ? estimateQuickBoostValue(card, player, opp, curDist, engine, charDef) : 0;
      const strikeBonus = m.payload.followUpStrike ? 6 : 0;
      const cancelFitGain =
        cancelInfo.hasMove && m.cancelPlan?.cancel && m.cancelPlan.cancelMoveDirection && m.cancelPlan.cancelMoveDirection !== 'stay'
          ? 2
          : 0;
      const cancelBonus = m.cancelPlan?.cancel ? (hasCancelSynergy ? 5 : cancelFitGain) : 0;
      const unlocksCancelStrike = !!(m.cancelPlan?.cancel && m.cancelPlan.followUp === 'strike');
      const freeCantripFit = !!(card?.boost?.bonusAction && m.forceCost === 0 && (curFit > 0 || bVal >= 0.8));
      const comboStarterLift =
        (unlocksCancelStrike && (curFit === 0 || hasCancelSynergy))
          ? 24
          : (card?.boost?.bonusAction && (freeCantripFit || curFit === 0)) ||
            (m.cancelPlan?.cancel && curFit === 0)
            ? 20
            : m.cancelPlan?.cancel && hasCancelSynergy
              ? 12
              : 0;
      return 60 + bVal * 5 + strikeBonus + cancelBonus + comboStarterLift - m.forceCost * 3;
    }
    if (t === 'move' && typeof m.targetSpace === 'number') {
      const targetDist = Math.abs(m.targetSpace - opp.pos);
      const fit = handRangeFitAtDist(player, opp, targetDist, charDef, undefined, false, engine);
      const oppCharDefCap = globals.CHARACTERS ? (globals.CHARACTERS[opp.characterKey] as Record<string, any> | undefined) : undefined;
      const curPosEval = evaluateRelativePosition(player.pos, opp.pos, player, opp, charDef, oppCharDefCap, { engine });
      const nextPosEval = evaluateRelativePosition(m.targetSpace, opp.pos, player, opp, charDef, oppCharDefCap, {
        engine,
        fromPos: player.pos,
        immediateStrike: !!m.payload.followUpStrike,
      });
      const isEdge = m.targetSpace === 0 || m.targetSpace === 8;
      const posTerm = (nextPosEval - curPosEval) * 4 + (prefersEdge ? (isEdge ? 6 : 0) : (1 - Math.abs(m.targetSpace - 4) / 4) * 2);
      const outOfRangeUrgency = curFit === 0 && fit > 0 ? 12 : 0;
      return 52 + fit * 16 + posTerm + outOfRangeUrgency - m.forceCost * 3;
    }
    if (t === 'changecards') return 40 - (m.payload.count || 1) * 2;
    return 10;
  };

  return macros.sort((a, b) => priority(b) - priority(a)).slice(0, maxMacros);
}

/**
 * Shared Overdrive option selector for policy, IS-MCTS rollouts, and Worker runtime.
 * Scores directional moves, draw/heal, and card-return options (Hakumen Overdrive-to-hand,
 * Bang Discard recursion) using MRV + EX-pair + multi-copy bonuses.
 */
export function selectBestOverdriveOption(
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opp: Layer2EnginePlayer,
  options: readonly { key: string; label?: string }[],
  charactersMap?: Record<string, any>,
): string | null {
  if (!options || options.length === 0) return null;
  const dist = Math.abs(player.pos - opp.pos);
  const charDef = charactersMap ? charactersMap[player.characterKey] : undefined;
  const oppCharDef = charactersMap ? charactersMap[opp.characterKey] : undefined;
  const gaugeCount = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
  const exceedCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
  const maxHandSize = typeof engine.getMaxHandSize === 'function' ? engine.getMaxHandSize(player.characterKey) : 7;

  const oppPrefMin =
    Array.isArray(oppCharDef?.persona?.preferredRanges) && oppCharDef.persona.preferredRanges.length === 2
      ? Number(oppCharDef.persona.preferredRanges[0])
      : 1;
  const oppIsZoner = oppPrefMin >= 3 || !!(oppCharDef && typeof oppCharDef.normalsRangeBonus === 'function');

  const handReachQuality = (d: number) => {
    let q = 0;
    for (let i = 0; i < player.hand.length; i++) {
      const c = player.hand[i];
      if (!c || c.alwaysMiss) continue;
      if (getEffectiveCardGaugeCost(engine, player, c) <= gaugeCount && canCardReachAtDist(c, d, player, opp, charDef, undefined, true)) {
        q += 0.65 + 0.12 * (Number(c.pow) || 0);
      }
    }
    return q;
  };

  let mrvCtx: ForceMrvContext | null = null;
  const getMrvCtx = (): ForceMrvContext => {
    if (mrvCtx) return mrvCtx;
    const handCounts = new Map<string, number>();
    for (const c of player.hand) handCounts.set(c.key, (handCounts.get(c.key) || 0) + 1);
    mrvCtx = {
      engine,
      player,
      opp,
      targetDist: dist,
      handCounts,
      gaugeCount,
      exceedCost,
      maxHandSize,
      afterEndTurnDraw: true,
      lethalDanger: player.life <= 8,
      charDef,
    };
    return mrvCtx;
  };

  const curRelPosScore = evaluateRelativePosition(player.pos, opp.pos, player, opp, charDef, oppCharDef, { engine });

  let bestKey = options[0].key;
  let bestScore = -1e9;
  for (const opt of options) {
    let s = 0;
    const labelNumMatch = typeof opt.label === 'string' ? /(\d+)/.exec(opt.label) : null;
    const parsedSteps = labelNumMatch ? Math.max(1, parseInt(labelNumMatch[1], 10)) : null;
    if (opt.key === 'advance' || opt.key === 'close' || opt.key === 'pull') {
      const stepAmt = parsedSteps ?? 1;
      const engAny = engine as Record<string, any>;
      let nextMyPos = player.pos;
      let nextOppPos = opp.pos;
      if (opt.key === 'advance') {
        if (typeof engAny.simulateAdvance === 'function') {
          nextMyPos = engAny.simulateAdvance(player.pos, opp.pos, stepAmt, player).pos;
        } else {
          const dir = opp.pos > player.pos ? 1 : -1;
          let p = player.pos;
          for (let i = 0; i < stepAmt; i++) {
            let nx = p + dir;
            if (nx === opp.pos) nx += dir;
            if (nx < 0 || nx > 8) break;
            p = nx;
          }
          nextMyPos = p;
        }
      } else if (opt.key === 'close') {
        const dir = opp.pos > player.pos ? 1 : -1;
        const maxClose = Math.max(0, dist - 1);
        nextMyPos = player.pos + dir * Math.min(stepAmt, maxClose);
      } else {
        // pull opponent closer without passing through player
        const dir = player.pos > opp.pos ? 1 : -1;
        const maxPull = Math.max(0, dist - 1);
        nextOppPos = opp.pos + dir * Math.min(stepAmt, maxPull);
      }
      const nextDist = Math.abs(nextMyPos - nextOppPos);
      const nextRelPosScore = evaluateRelativePosition(nextMyPos, nextOppPos, player, opp, charDef, oppCharDef, {
        engine,
        fromPos: opt.key === 'pull' ? undefined : player.pos,
      });
      s = (nextRelPosScore - curRelPosScore) + (nextDist < dist ? 0.35 : -0.25);
      if (oppIsZoner && dist >= 3 && nextDist < dist) {
        s += nextDist <= 2 ? 0.55 : 0.25;
      }
    } else if (opt.key === 'retreat' || opt.key === 'push') {
      const stepAmt = parsedSteps ?? 1;
      const pushDir = opp.pos > player.pos ? 1 : -1;
      const retDir = player.pos <= opp.pos ? -1 : 1;
      const maxRoom =
        opt.key === 'push'
          ? Math.max(0, pushDir > 0 ? 8 - opp.pos : opp.pos)
          : Math.max(0, retDir > 0 ? 8 - player.pos : player.pos);
      const actualStep = Math.min(stepAmt, maxRoom);
      if (actualStep === 0) {
        s = -0.35;
      } else {
        const nextMyPos = opt.key === 'retreat' ? player.pos + retDir * actualStep : player.pos;
        const nextOppPos = opt.key === 'push' ? opp.pos + pushDir * actualStep : opp.pos;
        const nextDist = Math.abs(nextMyPos - nextOppPos);
        const nextRelPosScore = evaluateRelativePosition(nextMyPos, nextOppPos, player, opp, charDef, oppCharDef, {
          engine,
          fromPos: opt.key === 'retreat' ? player.pos : undefined,
        });
        const curReachQ = handReachQuality(dist);
        const lowHpSafety = player.life <= 8 && !oppIsZoner && nextDist > dist ? 0.55 : 0;
        s = (nextRelPosScore - curRelPosScore) + lowHpSafety;
        if (oppIsZoner && nextDist > dist && dist < oppPrefMin && nextDist >= oppPrefMin - 1) {
          s -= dist <= 1 && curReachQ > 0 ? 1.1 : 0.65;
        }
      }
    } else if (opt.key === 'decline') {
      s = 0;
    } else if (opt.key === 'draw') {
      s = player.reshuffleUsed && player.deck.length <= 2 ? -5 : 1.05;
    } else if (opt.key === 'heal') {
      s = player.life < player.maxLife ? 1.25 : -1;
    } else {
      const odPool = Array.isArray(player.overdrive) ? player.overdrive : [];
      const discPool = Array.isArray(player.discard) ? player.discard : [];
      const card =
        odPool.find((c) => c.uid === opt.key || c.key === opt.key) ||
        discPool.find((c) => c.uid === opt.key || c.key === opt.key);
      if (card) {
        const ctx = getMrvCtx();
        const mrv = computeHandCardMrv(card, ctx);
        const exBonus = ctx.handCounts.has(card.key) ? 1.2 : 0;
        const copiesInDiscard = discPool.filter((c) => c.key === card.key).length;
        const multiCopyBonus = copiesInDiscard > 1 ? 0.9 * (copiesInDiscard - 1) : 0;
        s = mrv + exBonus + multiCopyBonus;
      } else {
        s = 0.45;
      }
    }
    if (s > bestScore) {
      bestScore = s;
      bestKey = opt.key;
    }
  }
  return bestKey;
}
