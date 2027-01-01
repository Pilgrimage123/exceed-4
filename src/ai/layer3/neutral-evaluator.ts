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
  cardHasHitExceedBonus,
  computeAdvanceAsFarPullDistance,
  computeBoostPortfolioSynergy,
  computeDiminishingBoostSum,
  computeLiveUltraThresholdBonus,
  countHelpfulOwnBoosts,
  getEffectiveCardGaugeCost,
  getExceedStaticMeta,
  getCardBeforeMoveInfo,
  getHostileSelfDebuffPenalty,
  getSetTimeOptionCombatInfo,
  hasAstralInKit,
  isPullScalingAdvanceAsFarCard,
  probeOnExceedMeta,
} from '../calibration/features.ts';
import {
  NEUTRAL_LEAF_FEATURE_DIM,
  evaluateScalarHead,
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
import { evaluateRelativePosition } from '../layer2/position-kernel.ts';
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
  readonly lethalFatalityByRange: readonly boolean[];
  readonly affordableAstralByRange: readonly boolean[];
  readonly deadzoneByRange: readonly boolean[];
  readonly fatalityThreshold: number;
  readonly hasLiveFatality: boolean;
  readonly hasLiveAstral: boolean;
}

interface KitCardEntry {
  readonly card: any;
  readonly key: string;
  readonly isNormal: boolean;
  readonly isUltra: boolean;
  readonly isAstral: boolean;
  readonly isFatality: boolean;
  readonly copies: number;
  readonly baseBeforeCloseAdv: number;
  readonly hasPushOrPull: boolean;
  readonly condRangePowMin: number;
  readonly condRangePowMax: number;
  readonly condRangePow: number;
  readonly hitSpendGaugeCost: number;
  readonly hitSpendGaugePow: number;
  hitExceedPow: number;
  readonly lowHandMax: number;
  readonly lowHandPow: number;
  readonly discardPowPerCard: number;
  readonly wasHitCounterPow: number;
  readonly initPowBonus: number;
  readonly notPassPowBonus: number;
  readonly defendingSpdBonus: number;
  readonly wasHitClosesFar: boolean;
}

interface ActionPlanningMeta {
  readonly closes: number;
  readonly crossesUpToStrike: boolean;
  readonly alwaysStrikes: boolean;
  readonly wantsInRange: boolean;
  readonly wantsOutOfRange: boolean;
  readonly chargesCard: boolean;
  readonly storesFuha: boolean;
  readonly gauges: number;
  readonly draws: number;
  readonly exceededDraws: number;
  readonly moveAmount: number;
  readonly needsDirection: boolean;
  readonly exceededPowBonus: number;
  readonly actionForceCost: number;
  readonly actionIsAdvance: boolean;
  readonly actionIsPull: boolean;
}

interface DefendingUltraCounterInfo {
  readonly card: any;
  readonly minRange: number;
  readonly maxRange: number;
  readonly score: number;
}

interface CharKitMeta {
  readonly allKitCards: readonly KitCardEntry[];
  readonly keyToIdx: ReadonlyMap<string, number>;
  readonly fatalityThreshold: number;
  readonly hasAstral: boolean;
  readonly hasGaugeCostsFree: boolean;
  readonly hasAttackStatMods: boolean;
  readonly hasDynamicRangeAttackMods: boolean;
  readonly hasCleanupBoostEngine: boolean;
  readonly hasPushPullBoostLifeLoss: boolean;
  readonly hasMandatoryRetreatBefore: boolean;
  readonly hasBoostGatedPassive: boolean;
  readonly freeCriticalMinRange: number;
  readonly beforeOptionalForceSpendForPull: number;
  readonly hasRangeConditionalStatBonus: boolean;
  readonly hasExtraCritAtRange1: boolean;
  readonly hasMutualCriticalPow: boolean;
  readonly hasLowHandThreshold: boolean;
  readonly lowHandThreshold: number;
  readonly hasDiscardScalePow: boolean;
  readonly hasOverdrive: boolean;
  readonly exceedIsPenalty: boolean;
  readonly liftsMoveCap: boolean;
  readonly onExceedMayStrike: boolean;
  readonly onExceedDraws: number;
  readonly onExceedCloses: number;
  readonly onExceedRetreats: number;
  readonly onExceedPushes: number;
  readonly onExceedHeals: number;
  readonly exceedInitiatingBonusByRange: readonly number[];
  readonly defendingCounterScoreInnate: readonly number[];
  readonly defendingCounterScoreExceeded: readonly number[];
  readonly defendingUltraCounters: readonly DefendingUltraCounterInfo[];
  readonly actionPlanning: ActionPlanningMeta | null;
}

const DEFAULT_THREAT_BAND: ThreatBand = Object.freeze({ min: 1, max: 3, optimalMax: 2 });
const FALSE_RANGE_FLAGS = Object.freeze([false, false, false, false, false, false, false, false, false]);
const DEFAULT_THREAT_PROFILE: PublicThreatProfile = Object.freeze({
  min: 1,
  max: 3,
  optimalMax: 2,
  threatCountByRange: Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 0]),
  normalThreatByRange: Object.freeze([0, 2, 2, 2, 0, 0, 0, 0, 0]),
  maxPowByRange: Object.freeze([0, 5, 6, 6, 5, 0, 0, 0, 0]),
  affordableUltraByRange: FALSE_RANGE_FLAGS,
  lethalFatalityByRange: FALSE_RANGE_FLAGS,
  affordableAstralByRange: FALSE_RANGE_FLAGS,
  deadzoneByRange: Object.freeze([true, false, false, false, true, true, true, true, true]),
  fatalityThreshold: 0,
  hasLiveFatality: false,
  hasLiveAstral: false,
});
interface FastProfileEntry {
  charDef: object;
  exceeded: boolean;
  oppGauge: number;
  oppHasActiveFuha: boolean;
  oppKunai: number;
  oppOdLen: number;
  oppHandCountBucket: number;
  oppHandLowBucket: number;
  discardPowBucket: number;
  astralLive: boolean;
  fatalityLive: boolean;
  hasBoardToken: boolean;
  oppBackedAtWall: boolean;
  pos: number;
  eddiePos: unknown;
  whirlwindPos: unknown;
  discardRef: unknown;
  discardLen: number;
  discardLast: unknown;
  gaugeRef: unknown;
  gaugeLen: number;
  gaugeLast: unknown;
  boostsRef: unknown;
  boostsLen: number;
  boostsLast: unknown;
  sealedLen: number;
  fuhaLen: number;
  removedLen: number;
  outOfPlayLen: number;
  defSharedAdv: number;
  defMoveImmune: boolean;
  oppAtEdgeNow: boolean;
  defOppPowMod: number;
  profile: PublicThreatProfile;
}

const CHAR_KIT_META_CACHE = new WeakMap<object, CharKitMeta>();
const THREAT_PROFILE_CACHE = new WeakMap<object, Map<string, PublicThreatProfile>>();
const PLAYER_THREAT_FAST_CACHE = new WeakMap<object, FastProfileEntry>();
const MAX_THREAT_PROFILE_CACHE_PER_CHAR = 64;
const BEFORE_CLOSE_ADV_RE = /Before:[^\n]*?(?:Close|Advance)\s+(?:\d+\s+or\s+)?(\d+)/i;
const MANDATORY_RETREAT_BEFORE_RE = /Before:\s*Retreat\s+[1-9]/i;
const PUSH_OR_PULL_RE = /\b(?:Push|Pull)\s+\d/i;
const HIT_RANGE_POW_RE = /Hit,\s*Range\s*(\d+)(?:\s*[~-]\s*(\d+))?\s*:\s*\+(\d+)\s*POW/i;
const HIT_SPEND_POW_RE = /Hit:[^\n]*spend\s*\[(\d+)\][^\n]*\+(\d+)\s*POW/i;
const HIT_EXCEED_POW_RE = /Hit,\s*Exceed:\s*\+(\d+)\s*POW/i;
const LOW_HAND_POW_RE = /If\s+you\s+have\s+(\d+)\s+or\s+fewer\s+cards\s+in\s+hand,\s*\+(\d+)\s*POW/i;
const DISCARD_POW_RE = /Hit:\s*\+(\d+)\s*POW\s+for\s+each\s+card\s+in\s+(?:your\s+)?discard/i;
const WAS_HIT_POW_RE = /(?:Before|Hit):[^\n]*If\s+you\s+were\s+hit,\s*\+(\d+)\s*POW/i;
const NOT_PASS_POW_RE = /If\s+you\s+did\s+NOT\s+pass[^.]*?\+(\d+)\s*POW/i;
const WAS_HIT_CLOSE_FAR_RE = /If\s+you\s+were\s+hit[^\n]*Close\s+[5-9]/i;
const OPEN_SPACE_OPP_POS: readonly number[] = Object.freeze([0, 2, 2, 2, 2, 2, 1, 1, 0]);
const PUBLIC_COUNT_SCRATCH = new Uint8Array(64);

const STANDARD_NORMAL_TEMPLATES: readonly Layer2CardInstance[] = Object.freeze([
  { uid: '__n_grasp__', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
  { uid: '__n_cross__', key: 'cross', name: 'Cross', type: 'normal', range: [1, 2], pow: 3, spd: 6, arm: 0, grd: 0, text: 'After: Retreat 3.' },
  { uid: '__n_assault__', key: 'assault', name: 'Assault', type: 'normal', range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 0, text: 'Before: Close 2. Hit: Advantage.' },
  { uid: '__n_sweep__', key: 'sweep', name: 'Sweep', type: 'normal', range: [1, 3], pow: 6, spd: 2, arm: 0, grd: 6 },
  { uid: '__n_spike__', key: 'spike', name: 'Spike', type: 'normal', range: [2, 3], pow: 5, spd: 3, arm: 0, grd: 4 },
  { uid: '__n_dive__', key: 'dive', name: 'Dive', type: 'normal', range: [1, 1], pow: 5, spd: 4, arm: 0, grd: 0, text: 'Before: Advance 3. If side swap, cannot be hit.' },
  { uid: '__n_focus__', key: 'focus', name: 'Focus', type: 'normal', range: [1, 2], pow: 4, spd: 1, arm: 2, grd: 5 },
  { uid: '__n_block__', key: 'block', name: 'Block', type: 'normal', range: null, pow: 0, spd: 0, arm: 2, grd: 3, alwaysMiss: true },
]);

function getCharKitMeta(charDef: Record<string, any>): CharKitMeta {
  const cached = CHAR_KIT_META_CACHE.get(charDef);
  if (cached) return cached;

  const allKitCards: KitCardEntry[] = [];
  const keyToIdx = new Map<string, number>();
  let fatalityThreshold = 0;
  let hasAstral = !!charDef.astral;
  let hasMandatoryRetreatBefore = false;

  let hasDiscardScalePow = false;
  const pushCard = (c: any, isNormal: boolean, forceUltra: boolean): void => {
    if (!c || !c.key) return;
    const key = String(c.key);
    if (keyToIdx.has(key)) return;
    const isAstral = !!c.isAstral;
    const isFatality = !!(c.isFatality || c.type === 'fatality');
    const isUltra = forceUltra || c.type === 'ultra' || isAstral || isFatality;
    const copies = isAstral || isFatality ? 1 : typeof c.copies === 'number' ? c.copies : 2;
    let baseBeforeCloseAdv = 0;
    const hooksAny = c.hooks as Record<string, any> | undefined;
    const bim = hooksAny && hooksAny.beforeInteractiveMove;
    const txt = typeof c.text === 'string' ? c.text : '';
    if (!isNormal && txt) {
      const m = BEFORE_CLOSE_ADV_RE.exec(txt);
      if (m) baseBeforeCloseAdv = parseInt(m[1], 10) || 0;
    }
    const hasPushOrPull =
      PUSH_OR_PULL_RE.test(txt) ||
      !!(bim && (bim.kind === 'push_or_pull' || bim.kind === 'self_pull'));
    if (
      (bim && (bim.kind === 'retreat' || bim.kind === 'self_retreat') && (Number(bim.min) || 0) > 0) ||
      MANDATORY_RETREAT_BEFORE_RE.test(txt)
    ) {
      hasMandatoryRetreatBefore = true;
    }
    const hrMatch = txt ? HIT_RANGE_POW_RE.exec(txt) : null;
    const condRangePowMin = hrMatch ? parseInt(hrMatch[1], 10) || 0 : 0;
    const condRangePowMax = hrMatch ? parseInt(hrMatch[2] || hrMatch[1], 10) || 0 : 0;
    const condRangePow = hrMatch ? parseInt(hrMatch[3], 10) || 0 : 0;
    const hsMatch = txt ? HIT_SPEND_POW_RE.exec(txt) : null;
    const hitSpendGaugeCost = hsMatch ? parseInt(hsMatch[1], 10) || 0 : 0;
    const hitSpendGaugePow = hsMatch ? parseInt(hsMatch[2], 10) || 0 : 0;
    const heMatch = txt ? HIT_EXCEED_POW_RE.exec(txt) : null;
    const hitExceedPow = heMatch ? parseInt(heMatch[1], 10) || 0 : 0;
    const lhMatch = txt ? LOW_HAND_POW_RE.exec(txt) : null;
    const lowHandMax = lhMatch ? parseInt(lhMatch[1], 10) || 0 : 0;
    const lowHandPow = lhMatch ? parseInt(lhMatch[2], 10) || 0 : 0;
    const dpMatch = txt ? DISCARD_POW_RE.exec(txt) : null;
    const discardPowPerCard = dpMatch ? parseInt(dpMatch[1], 10) || 0 : 0;
    if (discardPowPerCard > 0) hasDiscardScalePow = true;
    const whMatch = txt ? WAS_HIT_POW_RE.exec(txt) : null;
    const wasHitCounterPow = whMatch ? parseInt(whMatch[1], 10) || 0 : 0;
    const initPowBonus = Number(hooksAny && hooksAny.powBonusIfInitiating) || 0;
    const npMatch = txt ? NOT_PASS_POW_RE.exec(txt) : null;
    const notPassPowBonus = npMatch ? parseInt(npMatch[1], 10) || 0 : 0;
    const defendingSpdBonus = Number(hooksAny && hooksAny.spdBonusIfDefending) || 0;
    const wasHitClosesFar = Boolean(txt && WAS_HIT_CLOSE_FAR_RE.test(txt));
    if (isAstral) hasAstral = true;
    if (isFatality) {
      const thresh = c.fatalityThreshold != null ? Number(c.fatalityThreshold) : 8;
      if (thresh > fatalityThreshold) fatalityThreshold = thresh;
    }
    keyToIdx.set(key, allKitCards.length);
    allKitCards.push({
      card: c,
      key,
      isNormal,
      isUltra,
      isAstral,
      isFatality,
      copies,
      baseBeforeCloseAdv,
      hasPushOrPull,
      condRangePowMin,
      condRangePowMax,
      condRangePow,
      hitSpendGaugeCost,
      hitSpendGaugePow,
      hitExceedPow,
      lowHandMax,
      lowHandPow,
      discardPowPerCard,
      wasHitCounterPow,
      initPowBonus,
      notPassPowBonus,
      defendingSpdBonus,
      wasHitClosesFar,
    });
  };

  if (Array.isArray(charDef.specials)) {
    for (let i = 0; i < charDef.specials.length; i++) {
      pushCard(charDef.specials[i], false, false);
    }
  }
  if (Array.isArray(charDef.ultras)) {
    for (let i = 0; i < charDef.ultras.length; i++) {
      pushCard(charDef.ultras[i], false, true);
    }
  }
  const normalsList =
    Array.isArray(charDef.normals) && charDef.normals.length > 0
      ? charDef.normals
      : STANDARD_NORMAL_TEMPLATES;
  for (let i = 0; i < normalsList.length; i++) {
    pushCard(normalsList[i], true, false);
  }

  const exceedProbe = probeOnExceedMeta(charDef);
  const rawPlan = charDef.action && charDef.action.planning ? (charDef.action.planning as Record<string, any>) : null;
  const actionResolveSrc =
    charDef.action && typeof charDef.action.resolve === 'function' ? String(charDef.action.resolve) : '';
  const actionPlanning: ActionPlanningMeta | null = rawPlan
    ? {
        closes: Number(rawPlan.closes) || 0,
        crossesUpToStrike: !!rawPlan.crossesUpToStrike,
        alwaysStrikes: !!rawPlan.alwaysStrikes,
        wantsInRange: !!rawPlan.wantsInRange,
        wantsOutOfRange: !!rawPlan.wantsOutOfRange,
        chargesCard: !!rawPlan.chargesCard,
        storesFuha: !!rawPlan.storesFuha,
        gauges: Number(rawPlan.gauges) || 0,
        draws: Number(rawPlan.draws) || 0,
        exceededDraws: Number(rawPlan.exceededDraws) || 0,
        moveAmount: Number(rawPlan.moveAmount) || 0,
        needsDirection: !!(charDef.action && charDef.action.needsDirection),
        exceededPowBonus: Number(rawPlan.exceededPowBonus || charDef.actionStrikePowBonus) || 0,
        actionForceCost:
          charDef.action && charDef.action.cost && typeof charDef.action.cost.force === 'number'
            ? charDef.action.cost.force
            : typeof charDef.action?.forceCost === 'number'
              ? charDef.action.forceCost
              : 1,
        actionIsAdvance: actionResolveSrc.includes('advanceSelf'),
        actionIsPull: actionResolveSrc.includes('pushToward') || actionResolveSrc.includes('pullTowardWithoutPassing'),
      }
    : null;

  const hasAttackStatMods = typeof charDef.attackStatMods === 'function';
  const hasDynamicRangeAttackMods = charDef.attackStatModsDynamicRange === true;
  const hasCleanupBoostEngine =
    typeof charDef.onStrikeCleanup === 'function' && /boostsInPlay/.test(String(charDef.onStrikeCleanup));
  const hasPushPullBoostLifeLoss = Boolean(charDef.pushPullBoostLifeLoss);
  let hasBoostGatedPassive =
    hasPushPullBoostLifeLoss ||
    hasCleanupBoostEngine;
  const sampleSpecialCard = { type: 'special', pow: 4, spd: 4, arm: 0, grd: 0, alwaysMiss: false };
  const scoreModObj = (m: Record<string, any> | null | undefined): number => {
    if (!m) return 0;
    return (
      0.3 * (Number(m.pow) || 0) +
      0.25 * (Number(m.spd) || 0) +
      0.15 * ((Number(m.arm) || 0) + (Number(m.grd) || 0)) +
      (m.ignoreArmor ? 0.25 : 0)
    );
  };
  if (!hasBoostGatedPassive && hasAttackStatMods) {
    try {
      for (const exc of [false, true]) {
        const s0 = scoreModObj(charDef.attackStatMods({ exceeded: exc, boostsInPlay: [] }, sampleSpecialCard, { initiator: true, dist: 2 }));
        const s1 = scoreModObj(charDef.attackStatMods({ exceeded: exc, boostsInPlay: [{}] }, sampleSpecialCard, { initiator: true, dist: 2 }));
        if (s1 > s0) {
          hasBoostGatedPassive = true;
          break;
        }
      }
    } catch {
      // Ignore hooks needing extra runtime state
    }
  }
  if (!hasBoostGatedPassive && typeof charDef.attackRangeBonus === 'function') {
    try {
      for (const exc of [false, true]) {
        const r0 = Number(charDef.attackRangeBonus({ exceeded: exc, boostsInPlay: [] }, sampleSpecialCard)) || 0;
        const r1 = Number(charDef.attackRangeBonus({ exceeded: exc, boostsInPlay: [{}] }, sampleSpecialCard)) || 0;
        if (r1 > r0) {
          hasBoostGatedPassive = true;
          break;
        }
      }
    } catch {
      // Ignore hooks needing extra runtime state
    }
  }

  const exceedInitiatingBonusByRange = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const defendingCounterScoreInnate = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const defendingCounterScoreExceeded = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const hasDefensiveRecoil =
    typeof charDef.onAfterStrike === 'function' && /wasInitiator\s*===\s*false/.test(String(charDef.onAfterStrike));
  const hasDefendingHitAnswer =
    typeof charDef.attackBeforeHook === 'function' && /wasHit/.test(String(charDef.attackBeforeHook));
  const baseDefBonus = (hasDefensiveRecoil ? 0.45 : 0) + (hasDefendingHitAnswer ? 0.45 : 0);

  // Avoid double-counting "Hit, Exceed: +N POW" riders that attackStatMods already applies per-card
  if (hasAttackStatMods) {
    let baseExcPow = 0;
    try {
      baseExcPow = Number(charDef.attackStatMods({ exceeded: true, boostsInPlay: [] }, sampleSpecialCard, { initiator: true, dist: 1 })?.pow) || 0;
    } catch {
      baseExcPow = 0;
    }
    for (let i = 0; i < allKitCards.length; i++) {
      const kc = allKitCards[i];
      if (kc.hitExceedPow <= 0) continue;
      try {
        const cardExcPow = Number(charDef.attackStatMods({ exceeded: true, boostsInPlay: [] }, kc.card, { initiator: true, dist: 1 })?.pow) || 0;
        if (cardExcPow - baseExcPow >= kc.hitExceedPow) {
          kc.hitExceedPow = 0;
        }
      } catch {
        // Ignore hooks needing extra runtime state
      }
    }
  }

  const wasHitCounterByRange = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const defendingUltraCounters: DefendingUltraCounterInfo[] = [];
  for (let i = 0; i < allKitCards.length; i++) {
    const kc = allKitCards[i];
    if (!kc.isUltra && (kc.wasHitCounterPow >= 3 || kc.defendingSpdBonus >= 2) && Array.isArray(kc.card.range)) {
      const rMin = Math.max(1, Number(kc.card.range[0]) || 1);
      const rMax = Math.min(8, Number(kc.card.range[1]) || 1);
      const addVal = kc.wasHitCounterPow >= 3 ? 0.45 : 0.4;
      for (let d = rMin; d <= rMax; d++) {
        wasHitCounterByRange[d] = Math.max(wasHitCounterByRange[d], addVal);
      }
    } else if (kc.isUltra && (kc.wasHitCounterPow >= 3 || kc.defendingSpdBonus >= 2)) {
      const rMin = Array.isArray(kc.card.range) ? Math.max(1, Number(kc.card.range[0]) || 1) : 1;
      const rMax = kc.wasHitClosesFar
        ? 8
        : Array.isArray(kc.card.range)
          ? Math.min(8, Number(kc.card.range[1]) || 2)
          : 2;
      defendingUltraCounters.push({
        card: kc.card,
        minRange: kc.wasHitClosesFar ? 1 : rMin,
        maxRange: rMax,
        score: kc.wasHitCounterPow >= 3 ? 0.65 : 0.55,
      });
    }
  }

  if (hasAttackStatMods || baseDefBonus > 0 || wasHitCounterByRange.some((v) => v > 0)) {
    const probeBoosts = hasBoostGatedPassive ? [{}] : [];
    for (let d = 1; d <= 8; d++) {
      let innInit = 0;
      let excInit = 0;
      let innDef = 0;
      let excDef = 0;
      if (hasAttackStatMods) {
        try {
          innInit = scoreModObj(charDef.attackStatMods({ exceeded: false, boostsInPlay: probeBoosts }, sampleSpecialCard, { initiator: true, dist: d }));
          excInit = scoreModObj(charDef.attackStatMods({ exceeded: true, boostsInPlay: probeBoosts }, sampleSpecialCard, { initiator: true, dist: d }));
        } catch {
          innInit = 0;
          excInit = 0;
        }
        try {
          innDef = scoreModObj(charDef.attackStatMods({ exceeded: false, boostsInPlay: [] }, sampleSpecialCard, { initiator: false, dist: d }));
          excDef = scoreModObj(charDef.attackStatMods({ exceeded: true, boostsInPlay: [] }, sampleSpecialCard, { initiator: false, dist: d }));
        } catch {
          innDef = 0;
          excDef = 0;
        }
      }
      exceedInitiatingBonusByRange[d] = Math.max(0, excInit - innInit);
      defendingCounterScoreInnate[d] = Math.max(0, innDef + baseDefBonus + wasHitCounterByRange[d]);
      defendingCounterScoreExceeded[d] = Math.max(0, excDef + baseDefBonus + wasHitCounterByRange[d] + (hasDefensiveRecoil ? 0.25 : 0));
    }
  }

  const meta: CharKitMeta = {
    allKitCards,
    keyToIdx,
    fatalityThreshold,
    hasAstral,
    hasGaugeCostsFree: typeof charDef.gaugeCostsFree === 'function',
    hasAttackStatMods,
    hasDynamicRangeAttackMods,
    hasCleanupBoostEngine,
    hasPushPullBoostLifeLoss,
    hasMandatoryRetreatBefore,
    hasBoostGatedPassive,
    freeCriticalMinRange: Number(charDef.freeCriticalMinRange) || 0,
    beforeOptionalForceSpendForPull: Number(charDef.beforeOptionalForceSpendForPull) || 0,
    hasRangeConditionalStatBonus: typeof charDef.rangeConditionalStatBonus === 'function',
    hasExtraCritAtRange1: typeof charDef.extraCriticalStatsIfOpponentAtRange1 === 'function',
    hasMutualCriticalPow: typeof charDef.grantsMutualCriticalPow === 'function',
    hasLowHandThreshold: typeof charDef.lowHandThreshold === 'number',
    lowHandThreshold: Number(charDef.lowHandThreshold) || 0,
    hasDiscardScalePow,
    hasOverdrive: !!charDef.overdrive,
    exceedIsPenalty: !!charDef.exceedIsPenalty,
    liftsMoveCap: getExceedStaticMeta(charDef).liftsMoveCap,
    onExceedMayStrike: exceedProbe.onExceedMayStrike,
    onExceedDraws: exceedProbe.onExceedDraws,
    onExceedCloses: exceedProbe.onExceedCloses,
    onExceedRetreats: exceedProbe.onExceedRetreats,
    onExceedPushes: exceedProbe.onExceedPushes,
    onExceedHeals: exceedProbe.onExceedHeals,
    exceedInitiatingBonusByRange,
    defendingCounterScoreInnate,
    defendingCounterScoreExceeded,
    defendingUltraCounters,
    actionPlanning,
  };
  CHAR_KIT_META_CACHE.set(charDef, meta);
  return meta;
}

function accumulatePublicZoneCounts(
  opp: Layer2EnginePlayer,
  keyToIdx: ReadonlyMap<string, number>,
  len: number,
): void {
  PUBLIC_COUNT_SCRATCH.fill(0, 0, len);
  const addArr = (arr: readonly any[] | undefined): void => {
    if (!Array.isArray(arr) || arr.length === 0) return;
    for (let i = 0; i < arr.length; i++) {
      const c = arr[i];
      if (!c || !c.key) continue;
      const idx = keyToIdx.get(c.key);
      if (idx !== undefined && idx < len) PUBLIC_COUNT_SCRATCH[idx]++;
    }
  };
  const oppAny = opp as Record<string, any>;
  addArr(opp.discard);
  addArr(opp.gauge);
  addArr(opp.sealedCards);
  addArr(opp.overdrive);
  addArr(opp.fuhaCards);
  addArr(oppAny.outOfPlay);
  addArr(opp.removedCards);
  if (Array.isArray(opp.boostsInPlay) && opp.boostsInPlay.length > 0) {
    for (let i = 0; i < opp.boostsInPlay.length; i++) {
      const entry = opp.boostsInPlay[i];
      const c = entry && entry.card;
      if (!c || !c.key) continue;
      const idx = keyToIdx.get(c.key);
      if (idx !== undefined && idx < len) PUBLIC_COUNT_SCRATCH[idx]++;
    }
  }
}

function isAstralPubliclyLive(opp: Layer2EnginePlayer, kitMeta: CharKitMeta): boolean {
  if (!kitMeta.hasAstral) return false;
  const oppAny = opp as Record<string, any>;
  if (oppAny.astralState === 'in_hand') return true;
  if (
    oppAny.astralState === 'out_of_play' ||
    oppAny.astralState === 'pending' ||
    oppAny.astralState === 'public' ||
    oppAny.astralState === 'none'
  ) {
    return false;
  }
  if (oppAny.astralCard != null || oppAny._astralPending) return false;
  return !!opp.reshuffleUsed;
}

function isFatalityPubliclyLive(
  opp: Layer2EnginePlayer,
  kitMeta: CharKitMeta,
  defenderLife: number,
): boolean {
  if (kitMeta.fatalityThreshold <= 0) return false;
  if (defenderLife > kitMeta.fatalityThreshold) return false;
  if (opp.fatalityState === 'in_hand') return true;
  if (opp.fatalityState === 'set_aside' && opp.exceeded) return true;
  return false;
}

/**
 * Computes a Range-indexed Public Threat Profile from strictly public Information Set data
 * (remaining unseen card pool, affordable Ultras/Fatalities/Astrals, active continuous boosts,
 * passive modifiers). NEVER reads opp.hand or opp.deck. Zero Engine.cloneForSearch calls.
 */
export function getPublicThreatProfile(
  opp: Layer2EnginePlayer,
  charactersMap?: Record<string, any>,
  engine?: Layer2EngineInstance,
  defender?: Layer2EnginePlayer,
  oppHandCountOverride?: number,
): PublicThreatProfile {
  const charDef = charactersMap ? charactersMap[opp.characterKey] : undefined;
  if (!charDef) return DEFAULT_THREAT_PROFILE;

  const kitMeta = getCharKitMeta(charDef);
  const kitLen = Math.min(kitMeta.allKitCards.length, PUBLIC_COUNT_SCRATCH.length);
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
  const oppKunai = Number((opp as Record<string, any>).kunai) || 0;
  const oppOdLen = Array.isArray(opp.overdrive) ? opp.overdrive.length : 0;
  const defLife = defender ? Math.max(0, defender.life) : 30;
  const astralLive = isAstralPubliclyLive(opp, kitMeta);
  const fatalityLive = isFatalityPubliclyLive(opp, kitMeta, defLife);

  const oppAny = opp as Record<string, any>;
  const hasBoardToken =
    (opp.eddiePos != null && charDef.specialsRangeFromEddie) || oppAny.whirlwindPos != null;
  const oppBackedAtWall = kitMeta.hasMandatoryRetreatBefore
    ? (opp.pos === 0 && (!defender || defender.pos > 0)) || (opp.pos === 8 && (!defender || defender.pos < 8))
    : false;
  const discardArr = opp.discard;
  const discardLen = Array.isArray(discardArr) ? discardArr.length : 0;
  const discardLast = discardLen > 0 ? discardArr[discardLen - 1] : null;
  const gaugeArr = opp.gauge;
  const gaugeLen = Array.isArray(gaugeArr) ? gaugeArr.length : 0;
  const gaugeLast = gaugeLen > 0 ? gaugeArr[gaugeLen - 1] : null;
  const boostsArr = opp.boostsInPlay;
  const boostsLen = Array.isArray(boostsArr) ? boostsArr.length : 0;
  const boostsLast = boostsLen > 0 ? boostsArr[boostsLen - 1] : null;
  const sealedLen = Array.isArray(opp.sealedCards) ? opp.sealedCards.length : 0;
  const fuhaLen = Array.isArray(opp.fuhaCards) ? opp.fuhaCards.length : 0;
  const removedLen = Array.isArray(opp.removedCards) ? opp.removedCards.length : 0;
  const outOfPlayLen = Array.isArray(oppAny.outOfPlay) ? oppAny.outOfPlay.length : 0;
  const exceeded = !!opp.exceeded;
  const oppPos = hasBoardToken ? opp.pos : 0;
  const oppEddiePos = hasBoardToken ? opp.eddiePos : null;
  const oppWhirlwindPos = hasBoardToken ? oppAny.whirlwindPos : null;
  let defSharedAdv = 0;
  let defMoveImmune = false;
  let defOppPowMod = 0;
  if (defender && Array.isArray(defender.boostsInPlay) && defender.boostsInPlay.length > 0) {
    for (let i = 0; i < defender.boostsInPlay.length; i++) {
      const db = defender.boostsInPlay[i] && defender.boostsInPlay[i].card && (defender.boostsInPlay[i].card.boost as Record<string, any> | undefined);
      if (db && db.sharedBeforeAdvance) defSharedAdv += Number(db.sharedBeforeAdvance) || 0;
      if (db && db.movementImmune) defMoveImmune = true;
      if (db && typeof db.opponentPowMod === 'number') defOppPowMod += db.opponentPowMod;
    }
  }
  const oppAtEdgeNow = opp.pos === 0 || opp.pos === 8;

  const rawHandCount =
    typeof oppHandCountOverride === 'number'
      ? oppHandCountOverride
      : typeof (oppAny as { handCount?: unknown }).handCount === 'number'
        ? Number((oppAny as { handCount?: number }).handCount)
        : -1;
  const oppHandCountBucket = rawHandCount >= 0 ? (rawHandCount >= 3 ? 3 : rawHandCount) : -1;
  const oppHandLowBucket =
    rawHandCount >= 0 && kitMeta.hasLowHandThreshold && rawHandCount <= kitMeta.lowHandThreshold ? 1 : 0;
  const discardPowBucket = kitMeta.hasDiscardScalePow ? Math.min(30, discardLen) : 0;

  // Level-1 O(1) zero-allocation fast-path cache per player object (never reads opp.hand/opp.deck contents)
  const fast = PLAYER_THREAT_FAST_CACHE.get(opp);
  if (
    fast &&
    fast.charDef === charDef &&
    fast.exceeded === exceeded &&
    fast.oppGauge === oppGauge &&
    fast.oppHasActiveFuha === oppHasActiveFuha &&
    fast.oppKunai === oppKunai &&
    fast.oppOdLen === oppOdLen &&
    fast.oppHandCountBucket === oppHandCountBucket &&
    fast.oppHandLowBucket === oppHandLowBucket &&
    fast.discardPowBucket === discardPowBucket &&
    fast.astralLive === astralLive &&
    fast.fatalityLive === fatalityLive &&
    fast.hasBoardToken === hasBoardToken &&
    fast.oppBackedAtWall === oppBackedAtWall &&
    fast.pos === oppPos &&
    fast.eddiePos === oppEddiePos &&
    fast.whirlwindPos === oppWhirlwindPos &&
    fast.discardRef === discardArr &&
    fast.discardLen === discardLen &&
    fast.discardLast === discardLast &&
    fast.gaugeRef === gaugeArr &&
    fast.gaugeLen === gaugeLen &&
    fast.gaugeLast === gaugeLast &&
    fast.boostsRef === boostsArr &&
    fast.boostsLen === boostsLen &&
    fast.boostsLast === boostsLast &&
    fast.sealedLen === sealedLen &&
    fast.fuhaLen === fuhaLen &&
    fast.removedLen === removedLen &&
    fast.outOfPlayLen === outOfPlayLen &&
    fast.defSharedAdv === defSharedAdv &&
    fast.defMoveImmune === defMoveImmune &&
    fast.oppAtEdgeNow === oppAtEdgeNow &&
    fast.defOppPowMod === defOppPowMod
  ) {
    return fast.profile;
  }

  accumulatePublicZoneCounts(opp, kitMeta.keyToIdx, kitLen);

  let boostSig = '';
  let activeBoostPowBonus = 0;
  let hasDoublePowBoost = false;
  let powPerGaugeBonus = 0;
  let hasFreeCriticalBoostOpp = false;
  let hasOwnContBoostOpp = false;
  let condBuffKeyOpp: string | null = null;
  if (boostsLen > 0) {
    for (let i = 0; i < boostsLen; i++) {
      const entryB = boostsArr[i];
      if (!entryB || (entryB.ownerId != null && entryB.ownerId !== opp.id)) continue;
      hasOwnContBoostOpp = true;
      const bCard = entryB.card;
      const b = bCard && (bCard.boost as Record<string, any> | undefined);
      if (b && b.forcesFreeCritical) hasFreeCriticalBoostOpp = true;
      if (b && typeof b.conditionalAttackBuff === 'string') condBuffKeyOpp = b.conditionalAttackBuff;
    }
    if (boostsLen === 1) {
      const bCard = boostsArr[0] && boostsArr[0].card;
      if (bCard) {
        boostSig = String(bCard.key || '');
        const b = bCard.boost as Record<string, any> | undefined;
        if (b) {
          if (b.statMods && typeof b.statMods.pow === 'number') activeBoostPowBonus += b.statMods.pow;
          if (b.doublePositivePowBonuses) hasDoublePowBoost = true;
          if (b.powPerGaugeCardMax) powPerGaugeBonus += Math.min(Number(b.powPerGaugeCardMax) || 0, oppGauge);
        }
      }
    } else {
      const boostKeys: string[] = [];
      for (let i = 0; i < boostsLen; i++) {
        const bCard = boostsArr[i] && boostsArr[i].card;
        if (!bCard) continue;
        boostKeys.push(String(bCard.key || ''));
        const b = bCard.boost as Record<string, any> | undefined;
        if (b) {
          if (b.statMods && typeof b.statMods.pow === 'number') activeBoostPowBonus += b.statMods.pow;
          if (b.doublePositivePowBonuses) hasDoublePowBoost = true;
          if (b.powPerGaugeCardMax) powPerGaugeBonus += Math.min(Number(b.powPerGaugeCardMax) || 0, oppGauge);
        }
      }
      boostKeys.sort();
      boostSig = boostKeys.join(',');
    }
  }
  const totalBoostPowBonus =
    (hasDoublePowBoost && activeBoostPowBonus > 0 ? activeBoostPowBonus * 2 : activeBoostPowBonus) +
    powPerGaugeBonus;

  let depletedSig = '';
  for (let i = 0; i < kitLen; i++) {
    const pub = PUBLIC_COUNT_SCRATCH[i];
    if (pub > 0) {
      const capped = pub < kitMeta.allKitCards[i].copies ? pub : kitMeta.allKitCards[i].copies;
      depletedSig += `${i}:${capped},`;
    }
  }

  const tokenPart = hasBoardToken
    ? `|p${opp.pos}|e${opp.eddiePos ?? ''}|w${oppAny.whirlwindPos ?? ''}`
    : '';
  const extraPart =
    (oppKunai > 0 ? `|k${oppKunai}` : '') +
    (oppOdLen > 0 ? `|od${oppOdLen}` : '') +
    `|h${oppHandCountBucket}` +
    (oppHandLowBucket ? '|lh1' : '') +
    (discardPowBucket > 0 ? `|dp${discardPowBucket}` : '') +
    (astralLive ? '|a1' : '') +
    (fatalityLive ? '|fl1' : '') +
    (oppBackedAtWall ? '|bw1' : '') +
    (defSharedAdv > 0 ? `|sa${defSharedAdv}` : '') +
    (defMoveImmune ? '|dmi1' : '') +
    (oppAtEdgeNow && charDef.specialsUltrasStatModsIfAtEdge ? '|oe1' : '') +
    (defOppPowMod !== 0 ? `|dopm${defOppPowMod}` : '');
  const cacheKey = `${exceeded ? 1 : 0}|g${oppGauge}|f${oppHasActiveFuha ? 1 : 0}|b:${boostSig}|d:${depletedSig}${extraPart}${tokenPart}`;

  const saveFast = (prof: PublicThreatProfile): PublicThreatProfile => {
    if (fast) {
      fast.charDef = charDef;
      fast.exceeded = exceeded;
      fast.oppGauge = oppGauge;
      fast.oppHasActiveFuha = oppHasActiveFuha;
      fast.oppKunai = oppKunai;
      fast.oppOdLen = oppOdLen;
      fast.oppHandCountBucket = oppHandCountBucket;
      fast.oppHandLowBucket = oppHandLowBucket;
      fast.discardPowBucket = discardPowBucket;
      fast.astralLive = astralLive;
      fast.fatalityLive = fatalityLive;
      fast.hasBoardToken = hasBoardToken;
      fast.oppBackedAtWall = oppBackedAtWall;
      fast.pos = oppPos;
      fast.eddiePos = oppEddiePos;
      fast.whirlwindPos = oppWhirlwindPos;
      fast.discardRef = discardArr;
      fast.discardLen = discardLen;
      fast.discardLast = discardLast;
      fast.gaugeRef = gaugeArr;
      fast.gaugeLen = gaugeLen;
      fast.gaugeLast = gaugeLast;
      fast.boostsRef = boostsArr;
      fast.boostsLen = boostsLen;
      fast.boostsLast = boostsLast;
      fast.sealedLen = sealedLen;
      fast.fuhaLen = fuhaLen;
      fast.removedLen = removedLen;
      fast.outOfPlayLen = outOfPlayLen;
      fast.defSharedAdv = defSharedAdv;
      fast.defMoveImmune = defMoveImmune;
      fast.oppAtEdgeNow = oppAtEdgeNow;
      fast.defOppPowMod = defOppPowMod;
      fast.profile = prof;
    } else {
      PLAYER_THREAT_FAST_CACHE.set(opp, {
        charDef,
        exceeded,
        oppGauge,
        oppHasActiveFuha,
        oppKunai,
        oppOdLen,
        oppHandCountBucket,
        oppHandLowBucket,
        discardPowBucket,
        astralLive,
        fatalityLive,
        hasBoardToken,
        oppBackedAtWall,
        pos: oppPos,
        eddiePos: oppEddiePos,
        whirlwindPos: oppWhirlwindPos,
        discardRef: discardArr,
        discardLen,
        discardLast,
        gaugeRef: gaugeArr,
        gaugeLen,
        gaugeLast,
        boostsRef: boostsArr,
        boostsLen,
        boostsLast,
        sealedLen,
        fuhaLen,
        removedLen,
        outOfPlayLen,
        defSharedAdv,
        defMoveImmune,
        oppAtEdgeNow,
        defOppPowMod,
        profile: prof,
      });
    }
    return prof;
  };

  let bucket = THREAT_PROFILE_CACHE.get(charDef);
  if (bucket) {
    const cached = bucket.get(cacheKey);
    if (cached) return saveFast(cached);
  }

  const threatCountByRange = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const normalThreatByRange = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const maxPowByRange = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  const affordableUltraByRange = [false, false, false, false, false, false, false, false, false];
  const lethalFatalityByRange = [false, false, false, false, false, false, false, false, false];
  const affordableAstralByRange = [false, false, false, false, false, false, false, false, false];
  const deadzoneByRange = [true, false, false, false, false, false, false, false, false];

  const oppView: Layer2EnginePlayer = hasBoardToken
    ? opp
    : ({
        id: opp.id,
        name: opp.name,
        characterKey: opp.characterKey,
        pos: 2,
        life: opp.life,
        maxLife: opp.maxLife,
        hand: [],
        deck: [],
        discard: opp.discard,
        gauge: opp.gauge,
        overdrive: opp.overdrive,
        sealedCards: opp.sealedCards,
        boostsInPlay: opp.boostsInPlay,
        exceeded: opp.exceeded,
        reshuffleUsed: opp.reshuffleUsed,
        advantage: opp.advantage,
        eddiePos: opp.eddiePos,
        whirlwindPos: oppAny.whirlwindPos,
        fuhaCards: opp.fuhaCards,
        kunai: oppAny.kunai,
        airborne: oppAny.airborne,
        fatalityState: opp.fatalityState,
        mooks: oppAny.mooks,
        galsias: oppAny.galsias,
        chargedCard: opp.chargedCard,
        knownDeckTop: [],
        knownDeckBottom: [],
        turnState: {},
        strikeState: {},
      } as Layer2EnginePlayer);
  const defId: 'p1' | 'p2' = defender ? defender.id : opp.id === 'p1' ? 'p2' : 'p1';
  const rcbAt1 =
    kitMeta.hasRangeConditionalStatBonus && typeof charDef.rangeConditionalStatBonus === 'function'
      ? Number((charDef.rangeConditionalStatBonus(opp) as Record<string, any> | null | undefined)?.pow) || 0
      : 0;
  const extraCritAt1Pow =
    kitMeta.hasExtraCritAtRange1 && oppGauge >= 1 ? (opp.exceeded ? 3 : 1) : 0;
  const ppBoostLoss =
    boostsLen > 0 && kitMeta.hasPushPullBoostLifeLoss
      ? typeof charDef.pushPullBoostLifeLoss === 'function'
        ? Number(charDef.pushPullBoostLifeLoss(opp)) || 0
        : Number(charDef.pushPullBoostLifeLoss) || 0
      : 0;

  let longRangeSpecials = 0;
  let closeSpecials = 0;
  let effectiveThreatSpecials = 0;
  let fuhaExtended = 0;
  let maxReachSeen = 3;
  let hasLiveFatality = false;
  let hasLiveAstral = false;

  const defView: Layer2EnginePlayer = {
    id: defId,
    name: defender ? defender.name : defId,
    characterKey: defender ? defender.characterKey : '',
    pos: 1,
    life: defLife,
    maxLife: defender ? defender.maxLife : 30,
    hand: [],
    deck: [],
    discard: [],
    gauge: [],
    overdrive: [],
    sealedCards: [],
    boostsInPlay: defSharedAdv > 0
      ? [{
          card: {
            uid: '__def_sa',
            key: '__def_sa',
            name: '',
            type: 'special',
            range: null,
            pow: 0,
            spd: 0,
            arm: 0,
            grd: 0,
            boost: { sharedBeforeAdvance: defSharedAdv },
          },
        }]
      : [],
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

  const setOptInfo = getSetTimeOptionCombatInfo(charDef, exceeded);
  const oppPublicForceBudget = (oppHandCountBucket >= 0 ? Math.max(0, oppHandCountBucket - 1) : 2) + oppGauge;
  const baseMutualCritPow =
    kitMeta.hasMutualCriticalPow && oppGauge >= 1
      ? Number((charDef.grantsMutualCriticalPow(opp) as Record<string, any> | null | undefined)?.pow) || 0
      : 0;
  const oppLowHandNow =
    rawHandCount >= 0 && kitMeta.hasLowHandThreshold && rawHandCount <= kitMeta.lowHandThreshold;

  for (let i = 0; i < kitLen; i++) {
    const entry = kitMeta.allKitCards[i];
    const c = entry.card;
    if (!c || c.alwaysMiss) continue;

    if (entry.isAstral && !astralLive) continue;
    if (entry.isFatality && !fatalityLive) continue;

    const pubCount = PUBLIC_COUNT_SCRATCH[i];
    const remaining = Math.max(0, entry.copies - pubCount);
    if (remaining <= 0) continue;

    // ADR-0004 public-only Ultra cost calculation: NEVER call engine.effectiveUltraGaugeCost(opp, c)
    // because that reads live opp.hand. Estimate freeIfEmptyHand purely from public rawHandCount.
    let effCardGaugeCost = 0;
    if (entry.isUltra || entry.isFatality) {
      if (charDef && typeof charDef.gaugeCostsFree === 'function' && charDef.gaugeCostsFree(opp)) {
        effCardGaugeCost = 0;
      } else if (c.freeIfEmptyHand && rawHandCount >= 0 && rawHandCount <= 1) {
        effCardGaugeCost = 0;
      } else if (charDef && typeof charDef.ultraCostAdjust === 'function' && entry.isUltra) {
        const adj = charDef.ultraCostAdjust(opp, c);
        effCardGaugeCost = adj != null ? Math.max(0, Number(adj) || 0) : (c.gaugeCost || 0);
      } else {
        effCardGaugeCost = c.gaugeCost || 0;
      }
    }
    if (entry.isUltra && effCardGaugeCost > oppGauge) {
      continue;
    }

    if (entry.isFatality) hasLiveFatality = true;
    if (entry.isAstral) hasLiveAstral = true;

    // Dynamic kit band contribution over LIVE remaining unseen cards
    if (!entry.isNormal && c.range) {
      if (c.range[1] >= 4) longRangeSpecials++;
      if (c.range[0] <= 2) closeSpecials++;
      let effMax = c.range[1];
      if (oppHasActiveFuha && c.fuha && c.fuha.rangeMaxBonus) {
        effMax += Number(c.fuha.rangeMaxBonus) || 0;
        if (effMax >= 5) fuhaExtended++;
      }
      if (entry.baseBeforeCloseAdv > 0) {
        effMax = Math.min(6, effMax + entry.baseBeforeCloseAdv);
      }
      if (effMax > maxReachSeen) maxReachSeen = effMax;
      if (effMax >= 4) effectiveThreatSpecials++;
    }

    let baseCardPow = Number(c.pow) || 0;
    if (baseCardPow === 0 && typeof c.text === 'string' && /top card of your deck.*printed POW/i.test(c.text)) {
      baseCardPow = 4.5;
    }
    const edgePowBonus =
      oppAtEdgeNow && !entry.isNormal && charDef && typeof charDef.specialsUltrasStatModsIfAtEdge === 'function'
        ? (Number((charDef.specialsUltrasStatModsIfAtEdge(opp, c) as Record<string, any> | null | undefined)?.pow) || 0)
        : 0;
    const faceUpPowBonus =
      charDef && typeof charDef.faceUpStatBonus === 'function' && (!charDef.canGoFaceUp || charDef.canGoFaceUp(c))
        ? (Number((charDef.faceUpStatBonus(opp) as Record<string, any> | null | undefined)?.pow) || 0)
        : 0;
    const ownBoostPowHook =
      hasOwnContBoostOpp && c.hooks && (c.hooks as Record<string, any>).powBonusIfOwnContinuousBoost
        ? (Number((c.hooks as Record<string, any>).powBonusIfOwnContinuousBoost) || 0)
        : 0;
    const freeCritPowBonus =
      hasFreeCriticalBoostOpp && c.critical && c.critical.statMods && typeof c.critical.statMods.pow === 'number'
        ? c.critical.statMods.pow
        : 0;
    const condBuffPowBonus =
      condBuffKeyOpp && c.key === condBuffKeyOpp ? 2 : 0;
    const pullScalePowBonus =
      c.hooks && (c.hooks as Record<string, any>).afterInteractiveMove && (c.hooks as Record<string, any>).interactiveHit === 'grasp_move' && typeof c.text === 'string' && /\+1 POW for each space pulled/i.test(c.text)
        ? 2
        : 0;
    const effPow = Math.max(
      0,
      baseCardPow +
        totalBoostPowBonus +
        defOppPowMod +
        edgePowBonus +
        faceUpPowBonus +
        ownBoostPowHook +
        freeCritPowBonus +
        condBuffPowBonus +
        pullScalePowBonus,
    );
    const canAffordCrit = oppGauge >= effCardGaugeCost + 1;
    const critMultPow = baseMutualCritPow > 0 && canAffordCrit
      ? (hasDoublePowBoost ? baseMutualCritPow * 2 : baseMutualCritPow)
      : 0;
    const canAffordSetOpt =
      setOptInfo != null &&
      oppGauge >= effCardGaugeCost + setOptInfo.gaugeCost &&
      oppPublicForceBudget >= setOptInfo.forceCost;

    for (let d = 1; d <= 8; d++) {
      if (hasBoardToken) {
        defView.pos = oppView.pos + d <= 8 ? oppView.pos + d : Math.max(0, oppView.pos - d);
      } else if (kitMeta.hasMandatoryRetreatBefore && oppBackedAtWall) {
        oppView.pos = 0;
        defView.pos = d;
      } else {
        const probePos = OPEN_SPACE_OPP_POS[d];
        oppView.pos = probePos;
        defView.pos = probePos + d;
      }
      const reachesBase = canCardReachAtDist(c, d, oppView, defView, charDef, undefined, true);
      const reachesWithOpt =
        reachesBase ||
        (canAffordSetOpt && canCardReachAtDistWithSetOption(c, d, oppView, defView, charDef, oppPublicForceBudget, oppGauge, true));
      if (!reachesWithOpt) continue;

      if (entry.isNormal) {
        normalThreatByRange[d] += remaining;
      } else {
        threatCountByRange[d] += remaining;
        if (entry.isUltra) affordableUltraByRange[d] = true;
        if (entry.isFatality) lethalFatalityByRange[d] = true;
        if (entry.isAstral) affordableAstralByRange[d] = true;
        if (d > maxReachSeen) maxReachSeen = d;
      }
      let atkModPow = 0;
      if (kitMeta.hasAttackStatMods) {
        let evalDist = d;
        if (kitMeta.hasDynamicRangeAttackMods && !entry.isNormal) {
          const bm = getCardBeforeMoveInfo(c);
          if (bm.close > 0) {
            evalDist = Math.max(1, d - bm.close);
          } else if (bm.advance > 0) {
            let advPos = oppView.pos;
            const step = defView.pos > oppView.pos ? 1 : -1;
            for (let s = 0; s < bm.advance; s++) {
              let next = advPos + step;
              if (next === defView.pos) next += step;
              if (next < 0 || next > 8) break;
              advPos = next;
            }
            evalDist = Math.abs(advPos - defView.pos);
          } else if (bm.retreat > 0) {
            const away = oppView.pos < defView.pos ? -1 : 1;
            const landed = Math.max(0, Math.min(8, oppView.pos + away * bm.retreat));
            evalDist = Math.abs(landed - defView.pos);
          }
        }
        try {
          atkModPow = Number((charDef.attackStatMods(opp, c, { initiator: true, dist: evalDist, oppAtEdge: defView.pos === 0 || defView.pos === 8 }) as Record<string, any> | null | undefined)?.pow) || 0;
        } catch {
          atkModPow = 0;
        }
      }
      const setOptPow =
        canAffordSetOpt && setOptInfo && setOptInfo.powBonus > 0
          ? (hasDoublePowBoost ? setOptInfo.powBonus * 2 : setOptInfo.powBonus)
          : 0;
      const condRangeBonus =
        entry.condRangePow > 0 && d >= entry.condRangePowMin && d <= entry.condRangePowMax ? entry.condRangePow : 0;
      const hitSpendBonus =
        entry.hitSpendGaugePow > 0 && (exceeded || oppGauge >= effCardGaugeCost + entry.hitSpendGaugeCost)
          ? entry.hitSpendGaugePow
          : 0;
      const hitExceedBonus = entry.hitExceedPow > 0 && exceeded ? entry.hitExceedPow : 0;
      const lowHandBonus =
        entry.lowHandPow > 0 && (oppLowHandNow || (rawHandCount >= 0 && rawHandCount <= entry.lowHandMax))
          ? entry.lowHandPow
          : 0;
      const discardScaleBonus = entry.discardPowPerCard > 0 ? entry.discardPowPerCard * discardLen : 0;
      const notPassBonus =
        entry.notPassPowBonus > 0 && d > entry.baseBeforeCloseAdv ? entry.notPassPowBonus : 0;
      const sideSwapExceedPow =
        exceeded && charDef && charDef.exceededSideSwapHit && entry.baseBeforeCloseAdv > 0 && d <= 3
          ? 1
          : 0;
      const rangePow =
        entry.isFatality
          ? Math.max(effPow, defLife)
          : entry.isAstral
            ? Math.max(
                effPow + discardScaleBonus + critMultPow + setOptPow,
                10,
              )
            : effPow +
              entry.initPowBonus +
              notPassBonus +
              sideSwapExceedPow +
              (d === 1 ? rcbAt1 + extraCritAt1Pow : 0) +
              atkModPow +
              critMultPow +
              setOptPow +
              condRangeBonus +
              hitSpendBonus +
              hitExceedBonus +
              lowHandBonus +
              discardScaleBonus +
              (entry.hasPushOrPull ? ppBoostLoss : 0);
      if (rangePow > maxPowByRange[d]) maxPowByRange[d] = rangePow;
    }
  }

  // Propagate affordable closing Action-Strike threats (e.g., {1} Pull 2 / Advance 2, Strike [+1 POW Ex])
  if (
    kitMeta.actionPlanning &&
    kitMeta.actionPlanning.alwaysStrikes &&
    kitMeta.actionPlanning.closes > 0 &&
    oppPublicForceBudget >= kitMeta.actionPlanning.actionForceCost &&
    !(kitMeta.actionPlanning.actionIsPull && defMoveImmune)
  ) {
    const closes = kitMeta.actionPlanning.closes;
    const isAdv = kitMeta.actionPlanning.actionIsAdvance;
    const actExPow = exceeded ? kitMeta.actionPlanning.exceededPowBonus : 0;
    const basePowSnap = maxPowByRange.slice();
    const baseUltraSnap = affordableUltraByRange.slice();
    for (let d = 1; d <= 8; d++) {
      const postD =
        isAdv && d <= closes
          ? (d === 1 && closes >= 2 ? 2 : 1)
          : Math.max(1, d - closes);
      if (basePowSnap[postD] > 0 && (postD < d || (d === 1 && actExPow > 0))) {
        const extPow = basePowSnap[postD] + actExPow;
        if (extPow > maxPowByRange[d]) maxPowByRange[d] = extPow;
        if (baseUltraSnap[postD]) affordableUltraByRange[d] = true;
      }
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
      : effectiveThreatSpecials >= 3 || threatCountByRange[3] >= 5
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
    lethalFatalityByRange,
    affordableAstralByRange,
    deadzoneByRange,
    fatalityThreshold: kitMeta.fatalityThreshold,
    hasLiveFatality,
    hasLiveAstral,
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
  return saveFast(profile);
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
 * Estimates remaining turns of deck survival from public deck/discard counts and EoT burn tempo.
 * Strictly Information-Set safe (only reads deck/discard counts & reshuffleUsed, never card identities).
 */
export function computeDeckSurvivalClock(
  player: Layer2EnginePlayer,
  charDef?: Record<string, any>,
): number {
  const deckLen = Array.isArray(player.deck) ? player.deck.length : 0;
  const discLen = Array.isArray(player.discard) ? player.discard.length : 0;
  const totalDrawsRemaining = player.reshuffleUsed
    ? deckLen
    : deckLen + Math.max(4, Math.min(20, discLen));
  // Fighters whose onEndOfTurnDraw consumes an extra top-deck card (e.g., deck-to-Gauge)
  // burn through their deck faster on passive turns.
  const burnRate = charDef && typeof charDef.onEndOfTurnDraw === 'function'
    ? 1.45
    : charDef && typeof charDef.onStrikeCleanup === 'function'
      ? 1.28
      : 1.0;
  return totalDrawsRemaining / burnRate;
}

/**
 * Single-player raw neutral equity Phi_p(s) decomposing into 5 non-overlapping terms:
 *   Phi_life + Phi_cards + Phi_EX + Phi_pos + Phi_tempo
 * Strictly uses only `p`'s own hand and `opp`'s public board state (or symmetric determinization).
 */
/**
 * Zero-allocation extraction of the 18 named Neutral Leaf components from the single live
 * evaluator backbone (ADR-0027). When `out` is `null`, skips buffer writes and returns the
 * exact prior-weighted sum directly.
 */
export function extractNeutralLeafSideComponents(
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  signedStrikeValue: number,
  charactersMap: Record<string, any> | undefined,
  out: Float64Array | null,
  offset = 0,
): number {
  const charDef = charactersMap ? charactersMap[player.characterKey] : undefined;
  const dist = Math.abs(player.pos - opponent.pos);
  const oppProfile = getPublicThreatProfile(opponent, charactersMap, engine, player);
  const gauge = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
  const exceedCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 3;
  const maxHand = typeof engine.getMaxHandSize === 'function' ? engine.getMaxHandSize(player.characterKey) : 7;

  const myKitMeta = charDef ? getCharKitMeta(charDef) : null;
  const isActive = engine.active === player.id;

  // 1. Life & Nonlinear Lethal Threat (driven by PublicThreatProfile: Ultras, Fatalities, Astral Heats)
  const life = Math.max(0, player.life);
  const logSurv = Math.log((life + 4.0) / 4.0);
  let lethalThreat = 0;
  if (oppProfile.lethalFatalityByRange[dist]) {
    lethalThreat -= isActive ? 3.4 : 4.6;
  } else if (oppProfile.affordableAstralByRange[dist]) {
    lethalThreat -= isActive ? 3.0 : 4.2;
  } else if (
    !oppProfile.deadzoneByRange[dist] &&
    (life <= oppProfile.maxPowByRange[dist] || (life <= 7 && dist >= oppProfile.min && dist <= oppProfile.max))
  ) {
    lethalThreat -= 3.2;
    if (oppProfile.affordableUltraByRange[dist] && life <= oppProfile.maxPowByRange[dist]) {
      lethalThreat -= isActive ? 1.05 : 1.7;
    }
  } else if (
    oppProfile.fatalityThreshold > 0 &&
    opponent.exceeded &&
    opponent.fatalityState === 'set_aside' &&
    life <= oppProfile.fatalityThreshold + 3 &&
    !oppProfile.deadzoneByRange[dist] &&
    (typeof engine.gaugeCount === 'function' ? engine.gaugeCount(opponent) : opponent.gauge.length) >= 2
  ) {
    lethalThreat -= 0.85;
  }

  // 2. Card Advantage vs. Cycle-1/Cycle-2 Deck Fatigue Clock (strictly symmetric)
  const handVal = diminishingHandUtility(player.hand.length, maxHand);
  const deckFatigue = player.reshuffleUsed
    ? -1.0 / Math.pow(Math.max(1, player.deck.length), 1.35)
    : 0;
  const fatigueRaceActive = !!(
    player.reshuffleUsed ||
    opponent.reshuffleUsed ||
    player.deck.length <= 8 ||
    opponent.deck.length <= 8
  );
  const deckClock = fatigueRaceActive ? Math.min(16, computeDeckSurvivalClock(player, charDef)) : 0;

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
  const centerNorm = 1 - Math.abs(player.pos - 4) / 4;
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
  const posExtras = edgePinPenalty + deadzonePenalty + pullSetupTerm + pushShortfallTerm + closeShortfallTerm + discardScaleTerm + Math.min(0.7, textPosBonus);

  // 5. Tempo, Initiative, Active Boosts, Gauge, Exceed & Overdrive, and Declarative Neutral Actions
  let initTerm = isActive
    ? 1.45
    : oppProfile.deadzoneByRange[dist]
      ? 0
      : oppProfile.lethalFatalityByRange[dist] || oppProfile.affordableAstralByRange[dist]
        ? -2.75
        : oppProfile.affordableUltraByRange[dist]
          ? -2.15
          : dist >= oppProfile.min && dist <= oppProfile.optimalMax
            ? -1.85
            : 0;
  if (
    !isActive &&
    myKitMeta &&
    !oppProfile.deadzoneByRange[dist] &&
    dist >= oppProfile.min &&
    dist <= oppProfile.optimalMax &&
    !oppProfile.lethalFatalityByRange[dist] &&
    !oppProfile.affordableAstralByRange[dist]
  ) {
    const defWall = player.exceeded
      ? (myKitMeta.defendingCounterScoreExceeded[dist] || 0)
      : (myKitMeta.defendingCounterScoreInnate[dist] || 0);
    if (defWall > 0) initTerm += Math.min(0.45, 0.45 * defWall);
  }
  if (player.advantage) initTerm += 0.65;
  if ((player.extraActionsRemaining || 0) > 0) initTerm += 1.0 * (player.extraActionsRemaining || 0);
  if (!isActive && oppCharDef) {
    const oppR1Brawler =
      (typeof oppCharDef.extraCriticalStatsIfOpponentAtRange1 === 'function' && opponent.gauge.length >= 1) ||
      typeof oppCharDef.rangeConditionalStatBonus === 'function';
    if (oppR1Brawler && dist === 1) {
      initTerm -= opponent.exceeded ? 0.85 : 0.45;
    } else if (
      !opponent.exceeded &&
      dist >= 2 &&
      dist <= 3 &&
      typeof oppCharDef.extraCriticalStatsIfOpponentAtRange1 === 'function'
    ) {
      const oppKitM = getCharKitMeta(oppCharDef);
      const oppExcCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(opponent) : (oppCharDef.exceedCost || 3);
      if (oppKitM.onExceedCloses >= 2 && opponent.gauge.length >= oppExcCost) {
        initTerm -= 0.4;
      }
    }
  }

  let boostTerm = computeDiminishingBoostSum(
    player.boostsInPlay,
    dist,
    !!(charDef && charDef.gaugeIsBoostArmory),
  );
  boostTerm += computeBoostPortfolioSynergy(
    player.boostsInPlay,
    player,
    dist,
    charDef,
    gauge,
    exceedCost,
    { engine },
  );

  if (countHelpfulOwnBoosts(player, dist) > 0 && myKitMeta && myKitMeta.hasBoostGatedPassive) {
    boostTerm += player.exceeded ? 0.65 : 0.45;
  }

  let gaugeReadinessAndUltra = 0;
  if (!player.exceeded && exceedCost > 0) {
    if (gauge >= exceedCost) {
      gaugeReadinessAndUltra += 0.85;
      if (myKitMeta && !myKitMeta.exceedIsPenalty) {
        if (myKitMeta.hasGaugeCostsFree) gaugeReadinessAndUltra += 0.85;
        if (myKitMeta.onExceedMayStrike && dist <= 4) gaugeReadinessAndUltra += 0.5;
        if (myKitMeta.onExceedDraws > 0) gaugeReadinessAndUltra += 0.18 * Math.min(3, myKitMeta.onExceedDraws);
        if (myKitMeta.onExceedCloses > 0 && dist > 1 && dist <= myKitMeta.onExceedCloses + 2) gaugeReadinessAndUltra += 0.45;
        if (myKitMeta.onExceedHeals > 0 && player.life <= player.maxLife - 2) {
          gaugeReadinessAndUltra += 0.18 * Math.min(4, myKitMeta.onExceedHeals);
        }
        if ((myKitMeta.onExceedRetreats > 0 || myKitMeta.onExceedPushes > 0) && dist <= oppProfile.optimalMax) {
          gaugeReadinessAndUltra += 0.3;
        }
        if (myKitMeta.freeCriticalMinRange > 0 && dist >= myKitMeta.freeCriticalMinRange) gaugeReadinessAndUltra += 0.45;
        if (myKitMeta.hasOverdrive) gaugeReadinessAndUltra += 0.4;
        if (
          myKitMeta.fatalityThreshold > 0 &&
          player.fatalityState === 'set_aside' &&
          opponent.life <= myKitMeta.fatalityThreshold &&
          gauge >= exceedCost + 2
        ) {
          gaugeReadinessAndUltra += 0.95;
        }
      }
    } else if (exceedCost === 2 && gauge === 1) {
      gaugeReadinessAndUltra += 0.45;
    } else if (exceedCost > 2 && gauge >= (exceedCost >= 4 ? 2 : Math.ceil(exceedCost * 0.5))) {
      const progress = gauge / exceedCost;
      const freeGaugeMult = myKitMeta && myKitMeta.hasGaugeCostsFree ? 1.35 : 1.0;
      const baseScale = exceedCost >= 4 ? 0.72 : 0.42;
      gaugeReadinessAndUltra += 0.85 * Math.min(0.88, baseScale * progress * freeGaugeMult);
    }
  }
  gaugeReadinessAndUltra += computeLiveUltraThresholdBonus(player, charDef, gauge, 'neutral');
  let exceedTerm = 0;
  if (player.exceeded) {
    const exceedBaseScale =
      exceedCost > 0 ? (1.95 + 0.58 * Math.min(6, exceedCost)) / 2.2 : 1.95 / 2.2;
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
      exceedTerm += 0.9;
    }
    if (myKitMeta && !myKitMeta.exceedIsPenalty) {
      if (myKitMeta.freeCriticalMinRange > 0 && dist >= myKitMeta.freeCriticalMinRange) {
        exceedTerm += 0.65;
      }
      if (myKitMeta.hasGaugeCostsFree) {
        exceedTerm += 0.75;
      }
      if (myKitMeta.beforeOptionalForceSpendForPull > 0 && dist > 1 && dist <= 4) {
        exceedTerm += 0.35;
      }
      if (myKitMeta.hasRangeConditionalStatBonus && dist === 1) {
        exceedTerm += 0.55;
      }
      if (myKitMeta.hasExtraCritAtRange1 && dist === 1 && gauge >= 1) {
        exceedTerm += 0.5;
      }
      if (!myKitMeta.hasBoostGatedPassive || countHelpfulOwnBoosts(player, dist) > 0) {
        exceedTerm += Math.min(1.05, myKitMeta.exceedInitiatingBonusByRange[dist] || 0);
        const excDefGain = Math.max(
          0,
          (myKitMeta.defendingCounterScoreExceeded[dist] || 0) - (myKitMeta.defendingCounterScoreInnate[dist] || 0),
        );
        if (excDefGain > 0) exceedTerm += Math.min(0.65, 0.55 * excDefGain);
      }
      if (myKitMeta.liftsMoveCap) {
        exceedTerm += 0.45;
      }
      if (charDef && charDef.exceededSideSwapHit) {
        exceedTerm += 0.55;
      }
    }
  }
  if (
    opponent.exceeded &&
    oppCharDef &&
    oppCharDef.overdrive &&
    Array.isArray(opponent.overdrive) &&
    opponent.overdrive.length > 0 &&
    (dist > oppProfile.optimalMax || oppProfile.deadzoneByRange[dist])
  ) {
    exceedTerm += 0.35; // Safe spacing outside opp threat band bleeds time-limited Overdrive
  }

  // Declarative neutral character action leverage (symmetric across me & opp)
  let actionAbilityTerm = 0;
  if (myKitMeta && myKitMeta.actionPlanning) {
    const ap = myKitMeta.actionPlanning;
    const effActionDraws = ap.draws + (player.exceeded ? ap.exceededDraws : 0);
    if (ap.closes > 0 && dist >= 1 && (ap.alwaysStrikes || dist > 1) && dist <= ap.closes + 2) {
      actionAbilityTerm += ap.alwaysStrikes ? 0.55 : 0.35;
      if (player.exceeded && ap.exceededPowBonus > 0) actionAbilityTerm += 0.25;
    } else if (ap.crossesUpToStrike && dist <= 2) {
      actionAbilityTerm += 0.4;
    } else if (ap.wantsInRange && ap.alwaysStrikes && dist <= 2) {
      actionAbilityTerm += player.exceeded ? 0.5 : 0.35;
    } else if (ap.moveAmount > 0 && ap.needsDirection) {
      actionAbilityTerm += 0.25 + (effActionDraws > 0 ? 0.3 : 0);
    }
    if (ap.chargesCard && !player.chargedCard) {
      actionAbilityTerm += 0.25;
    }
    if (ap.storesFuha && (!Array.isArray(player.fuhaCards) || player.fuhaCards.length < 3)) {
      actionAbilityTerm += 0.2;
    }
    if (
      (ap.gauges > 0 || (ap.draws > 0 && ap.wantsOutOfRange)) &&
      (dist > oppProfile.optimalMax || oppProfile.deadzoneByRange[dist])
    ) {
      actionAbilityTerm += 0.3;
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
  const pMines = (player as Record<string, any>).mines as number[] | undefined;
  if (Array.isArray(pMines) && pMines.length > 0) {
    for (let i = 0; i < pMines.length; i++) {
      const sp = pMines[i];
      const distOpp = Math.abs(sp - opponent.pos);
      const between = (player.pos < sp && sp < opponent.pos) || (opponent.pos < sp && sp < player.pos);
      resourceZoneTerm += 0.65 + (distOpp === 0 ? 0.55 : between ? 0.45 : distOpp === 1 ? 0.35 : 0);
    }
  }
  const pGalsias = (player as Record<string, any>).galsias as Array<{ pos: number; buffed?: boolean }> | undefined;
  if (Array.isArray(pGalsias) && pGalsias.length > 0) {
    for (let i = 0; i < pGalsias.length; i++) {
      const g = pGalsias[i];
      const distOpp = Math.abs(g.pos - opponent.pos);
      const between = (player.pos < g.pos && g.pos < opponent.pos) || (opponent.pos < g.pos && g.pos < player.pos);
      resourceZoneTerm += (g.buffed ? 1.05 : 0.65) + (distOpp <= 1 ? 0.55 : between ? 0.35 : 0);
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

  if (out !== null) {
    out[offset + 0] = life;
    out[offset + 1] = logSurv;
    out[offset + 2] = lethalThreat;
    out[offset + 3] = handVal;
    out[offset + 4] = deckFatigue;
    out[offset + 5] = deckClock;
    out[offset + 6] = phiEx;
    out[offset + 7] = centerNorm;
    out[offset + 8] = cornerTerm;
    out[offset + 9] = rangeFit;
    out[offset + 10] = posExtras;
    out[offset + 11] = initTerm;
    out[offset + 12] = boostTerm;
    out[offset + 13] = gauge;
    out[offset + 14] = gaugeReadinessAndUltra;
    out[offset + 15] = exceedTerm;
    out[offset + 16] = actionAbilityTerm + resourceZoneTerm;
    out[offset + 17] = Math.max(-1, Math.min(1, signedStrikeValue));
  }

  return (
    life +
    4.5 * logSurv +
    lethalThreat +
    handVal +
    14.0 * deckFatigue +
    0.22 * deckClock +
    phiEx +
    0.65 * centerNorm +
    cornerTerm +
    0.9 * rangeFit +
    posExtras +
    initTerm +
    boostTerm +
    0.55 * gauge +
    gaugeReadinessAndUltra +
    exceedTerm +
    actionAbilityTerm +
    resourceZoneTerm
  );
}

export function evaluateSinglePlayerNeutralEquity(
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opponent: Layer2EnginePlayer,
  charactersMap?: Record<string, any>,
): number {
  return extractNeutralLeafSideComponents(
    engine,
    player,
    opponent,
    0,
    charactersMap,
    null,
    0,
  );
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
      extractNeutralLeafSideComponents(engine, me, opp, vStrike, charactersMap, LEAF_SCRATCH, 0);
      extractNeutralLeafSideComponents(
        engine,
        opp,
        me,
        -vStrike,
        charactersMap,
        LEAF_SCRATCH,
        NEUTRAL_LEAF_FEATURE_DIM,
      );
      return evaluateScalarHead(LEAF_SCRATCH, vLeafHead, true, 16.0);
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

  // Immediate Cycle-1 self-mill prevention (accounting for extra end-of-turn deck mill hooks)
  if (player.reshuffleUsed) {
    const myCharDef = (globals.CHARACTERS ? globals.CHARACTERS[player.characterKey] : undefined) as Record<string, any> | undefined;
    const extraEotMill = myCharDef && typeof myCharDef.onEndOfTurnDraw === 'function' ? 1 : 0;
    if (t === 'prepare' && player.deck.length <= 2 + extraEotMill) return true;
    if (t === 'changecards' && player.deck.length <= (macro.payload.count || 1) + 1 + extraEotMill) return true;
    if (extraEotMill > 0 && (t === 'move' || t === 'discard_opp_boost') && !macro.payload.followUpStrike && player.deck.length <= 1 + extraEotMill) return true;
    if (t === 'action') {
      const ap = myCharDef ? getCharKitMeta(myCharDef).actionPlanning : null;
      if (ap) {
        const effDraws = ap.draws + (player.exceeded ? ap.exceededDraws : 0);
        if (effDraws > 0 && player.deck.length <= effDraws + 1 + extraEotMill) return true;
      }
    }
    if (t === 'boost' && macro.cardKey) {
      const card =
        (macro.payload.uid && player.hand.find((c) => c.uid === macro.payload.uid)) ||
        player.hand.find((c) => c.key === macro.cardKey);
      if (card && card.boost) {
        const bSum = getBoostEffectSummary(card, Math.abs(player.pos - opp.pos));
        const bAny = card.boost as Record<string, any>;
        const lifeDraw =
          bAny.choice && bAny.choice.kind === 'life_for_draw'
            ? (Number((macro.payload.boostChoice as Record<string, any> | undefined)?.lifeSpendForDraw) || 0) * (Number(bAny.choice.lifePerDraw) || 1)
            : 0;
        const effDraw = Math.max(bSum.draw || 0, lifeDraw);
        const keepsTurnOrStrikes = !!(
          bAny.triggersStrike ||
          bAny.bonusAction ||
          bSum.triggersStrike ||
          bSum.bonusAction ||
          macro.cancelPlan?.cancel ||
          macro.payload.followUpStrike
        );
        if (effDraw > 0 && player.deck.length <= effDraw + (keepsTurnOrStrikes ? 0 : 1 + extraEotMill)) {
          return true;
        }
      }
    }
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
    if (
      nextDist < curDist &&
      (oppProfile.lethalFatalityByRange[nextDist] || oppProfile.affordableAstralByRange[nextDist])
    ) {
      return true;
    }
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
    if (oppProfile.lethalFatalityByRange[curDist] || oppProfile.affordableAstralByRange[curDist]) {
      return true;
    }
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
  oppCharDef?: Record<string, any> | null,
): number {
  if (!Array.isArray(opp.boostsInPlay) || opp.boostsInPlay.length === 0) return 0;
  let penalty = 0;
  if (oppCharDef && typeof oppCharDef.opponentStatModsIfOwnContinuousBoost === 'function') {
    const debuff = oppCharDef.opponentStatModsIfOwnContinuousBoost(opp, null, null) || {};
    if ((debuff.spd || 0) < 0 || (debuff.pow || 0) < 0) {
      penalty -= isInitiatingStrike ? 0.55 : 0.35;
    }
  }
  for (let i = 0; i < opp.boostsInPlay.length; i++) {
    const entry = opp.boostsInPlay[i] as { card: Layer2CardInstance; ownerId?: string };
    if (entry && entry.ownerId != null && entry.ownerId !== opp.id) continue;
    const b = entry && entry.card && (entry.card.boost as Record<string, any> | undefined);
    if (!b) continue;
    if (typeof b.opponentPowMod === 'number' && b.opponentPowMod > 0 && isInitiatingStrike) {
      penalty += Math.min(1.15, 0.35 * b.opponentPowMod);
    }
    if (b.grantsNormalsBeforeAdvance && isInitiatingStrike && dist <= 5) {
      penalty -= 0.45;
    }
    if (b.onHitReturnAttackToDeckTopAndSelfToGauge && isInitiatingStrike) {
      penalty -= 0.35;
    }
    if (b.powPerGaugeCardMax) {
      const oppG = Array.isArray(opp.gauge) ? opp.gauge.length : 0;
      const effP = Math.min(Number(b.powPerGaugeCardMax) || 0, oppG);
      if (effP > 0 && isInitiatingStrike) penalty -= Math.min(1.1, 0.22 * effP);
    }
    if (b.conditionalAttackBuff && isInitiatingStrike && dist <= 2) {
      penalty -= 0.45;
    }
    if (b.optionalForceSpendForPowOnHit && isInitiatingStrike) {
      penalty -= 0.35;
    }
    if (isInitiatingStrike && (b.ignoreArmor || b.ignoreGuard || b.stunImmune)) {
      penalty -= 0.28;
    }
    if (Array.isArray(b.rangeImmuneRanges) && b.rangeImmuneRanges.includes(dist)) {
      penalty -= isInitiatingStrike ? 1.15 : 0.85;
    }
    if (b.forcesOpponentWildSwingOnInitiate && isInitiatingStrike) {
      penalty -= 1.45;
    }
    if (typeof b.onEndOfStrike === 'function' && typeof b.onEndOfStrikeMaxRange === 'number') {
      const minR = typeof b.onEndOfStrikeMinRange === 'number' ? b.onEndOfStrikeMinRange : 1;
      const maxR = b.onEndOfStrikeMaxRange;
      if (dist >= minR && dist <= maxR) {
        penalty -= isInitiatingStrike ? 0.8 : 0.55;
      }
    }
    if (b.onWasHitAtRange1 && dist === 1) {
      penalty -= isInitiatingStrike ? 0.85 : 0.45;
    }
    if (b.opponentCannotMove && !isInitiatingStrike && dist <= 3) {
      penalty -= 0.35;
    }
    if (isInitiatingStrike) {
      if (b.defenderStatMods && typeof b.defenderStatMods === 'object') {
        const dm = b.defenderStatMods as Record<string, number>;
        const defBonus = 0.15 * (dm.pow || 0) + 0.18 * (dm.spd || 0) + 0.14 * (dm.arm || 0) + 0.08 * (dm.grd || 0);
        if (defBonus > 0) penalty -= Math.min(0.65, defBonus);
      }
      if (typeof b.onCleanupIfWasHit === 'function') {
        penalty -= 0.35;
      }
      if (b.toGaugeIfWasHitThisStrike) {
        penalty -= 0.28;
      }
      if (b.sustainIfNotStunned && oppCharDef && getCharKitMeta(oppCharDef).hasCleanupBoostEngine) {
        penalty -= 0.22;
      }
      if (b.advantageIfOpponentMisses && dist >= 4) {
        penalty -= 0.25;
      }
      if (b.beforeIfWasHitPow) {
        penalty -= Math.min(0.65, 0.16 * (Number(b.beforeIfWasHitPow) || 0) + (b.beforeIfWasHitToGauge ? 0.12 : 0));
      }
      if (b.powPerDamageTakenThisStrike) {
        penalty -= Math.min(0.75, 0.55 * (Number(b.powPerDamageTakenThisStrike) || 0));
      }
      if (b.forcesFreeCritical || b.freeCritical) {
        penalty -= 0.35;
      }
      if (b.beforeOptionalGaugeSpend) {
        const oppHasGauge = (Array.isArray(opp.gauge) && opp.gauge.length > 0) || !!(oppCharDef && typeof oppCharDef.gaugeCostsFree === 'function' && oppCharDef.gaugeCostsFree(opp));
        if (oppHasGauge) penalty -= 0.35;
      }
      if (b.doublePositivePowBonuses || b.spdBonusIfBonusPowAtLeast) {
        const oppHasPowTrigger =
          (Array.isArray(opp.gauge) && opp.gauge.length > 0) ||
          opp.boostsInPlay.some((be) => {
            const ob = be && be.card && be.card.boost;
            return !!ob && (((ob.statMods && ob.statMods.pow) || 0) > 0);
          });
        if (oppHasPowTrigger) penalty -= 0.35;
      }
      if (b.sharedAfterDamageAndDiscard) {
        penalty -= 0.2;
      }
      if (b.statMods && typeof b.statMods === 'object') {
        const sm = b.statMods as Record<string, number>;
        const sBonus =
          0.22 * Math.max(0, sm.pow || 0) +
          0.28 * Math.max(0, sm.spd || 0) +
          0.16 * Math.max(0, sm.arm || 0) +
          0.10 * Math.max(0, sm.grd || 0);
        if (sBonus > 0) penalty -= Math.min(0.95, sBonus);
      }
      if (typeof b.onHit === 'function') {
        if (b._onHitMeta === undefined) {
          scoreContinuousBoostCard(entry.card, dist);
        }
        const hm = b._onHitMeta as
          | { hasAdv: boolean; hasOppDisc: boolean; powAmt: number; condRange: number; hasNegElse: boolean }
          | undefined;
        if (hm) {
          if (hm.hasAdv) penalty -= 0.35;
          if (hm.hasOppDisc) penalty -= 0.25;
          if (hm.powAmt > 0 && !hm.hasNegElse) penalty -= Math.min(0.30, 0.12 * hm.powAmt);
          if (typeof (entry.card as Record<string, any>).boostText === 'string' && /no cards in hand/i.test((entry.card as Record<string, any>).boostText)) {
            const oppHc = Array.isArray(opp.hand) ? opp.hand.length : 2;
            penalty -= oppHc <= 1 ? 0.85 : oppHc === 2 ? 0.25 : 0.0;
          }
        }
      }
    }
  }
  return Math.max(-2.4, penalty);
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
  const oppCharDefQuick = globals.CHARACTERS[opp.characterKey] as Record<string, any> | undefined;
  const oppKitMetaQuick = oppCharDefQuick ? getCharKitMeta(oppCharDefQuick) : null;
  const dist = Math.abs(player.pos - opp.pos);
  const oppProfile = getPublicThreatProfile(opp, globals.CHARACTERS, engine, player);
  const oppBand = oppProfile;
  const isOppLethalAt = (d: number): boolean =>
    !!(
      oppProfile.lethalFatalityByRange[d] ||
      oppProfile.affordableAstralByRange[d] ||
      (oppProfile.affordableUltraByRange[d] && player.life <= oppProfile.maxPowByRange[d])
    );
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
            ? (charDef!.attackStatMods(simPlayer, ch, { initiator: true, dist: d, oppAtEdge: opp.pos === 0 || opp.pos === 8 }) as Record<string, number> | null | undefined)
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
    let simPosPowBoosts = 0;
    let simHasDoublePow = false;
    let simHasSpdThresh = false;
    for (const be of simPlayer.boostsInPlay) {
      const bb = be && be.card && be.card.boost;
      if (!bb) continue;
      const pMod = ((bb.statMods && bb.statMods.pow) || bb.pow || 0);
      if (pMod > 0) simPosPowBoosts += pMod;
      if (bb.doublePositivePowBonuses) simHasDoublePow = true;
      if (bb.spdBonusIfBonusPowAtLeast) simHasSpdThresh = true;
    }
    const simCritPow =
      charDef &&
      charDef.grantsMutualCriticalPow &&
      gauge >= 1 &&
      (player.exceeded || opp.life <= 9 || simHasDoublePow || simHasSpdThresh)
        ? (player.exceeded ? 3 : 2)
        : 0;
    for (const c of player.hand) {
      if (!c || isExcluded(c.uid) || c.alwaysMiss || getEffectiveCardGaugeCost(engine, player, c) > gauge || !c.range) continue;
      if ((c.isFatality || c.type === 'fatality') && opp.life > (c.fatalityThreshold != null ? c.fatalityThreshold : 8)) continue;
      if (charDef && typeof charDef.invalidStrikeCard === 'function' && charDef.invalidStrikeCard(simPlayer, c)) continue;
      const remForce = availForce - cardForceVal(c);
      if (canCardReachAtDistWithSetOption(c, d, simPlayer, opp, charDef, remForce, gauge, true)) {
        count++;
        const mods = hasAttackStatMods
          ? (charDef!.attackStatMods(simPlayer, c, { initiator: true, dist: d, oppAtEdge: opp.pos === 0 || opp.pos === 8 }) as Record<string, number> | null | undefined)
          : null;
        const rcb = (d === 1 && charDef && typeof charDef.rangeConditionalStatBonus === 'function')
          ? (charDef.rangeConditionalStatBonus(simPlayer) as Record<string, number> | null | undefined)
          : null;
        const ec1 = (d === 1 && gauge >= 1 && charDef && typeof charDef.extraCriticalStatsIfOpponentAtRange1 === 'function')
          ? (charDef.extraCriticalStatsIfOpponentAtRange1(simPlayer) as Record<string, number> | null | undefined)
          : null;
        const next = (counts.get(c.key) || 0) + 1;
        counts.set(c.key, next);
        if (next >= 2) hasEx = true;
        const cHooks = c.hooks as Record<string, any> | undefined;
        const cCritMods = (c.critical && typeof c.critical === 'object' ? (c.critical as Record<string, any>).statMods : null) as Record<string, number> | null;
        const cardCritNegPow = cCritMods && typeof cCritMods.pow === 'number' && cCritMods.pow < 0 ? cCritMods.pow : 0;
        const canUseCritForCard = simCritPow > 0 && getEffectiveCardGaugeCost(engine, player, c) + 1 <= gauge;
        const effCritPosPow = canUseCritForCard ? simCritPow : 0;
        const canUseFaceUp = !!(charDef && typeof charDef.canGoFaceUp === 'function' && charDef.canGoFaceUp(c));
        const fuBonus = (canUseFaceUp && typeof charDef.faceUpStatBonus === 'function')
          ? (charDef.faceUpStatBonus(simPlayer) as Record<string, number> | null | undefined)
          : null;
        const cardPosPowBonus =
          simPosPowBoosts +
          effCritPosPow +
          (next >= 2 ? 1 : 0) +
          Math.max(0, mods?.pow || 0) +
          Math.max(0, rcb?.pow || 0) +
          Math.max(0, ec1?.pow || 0) +
          Math.max(0, fuBonus?.pow || 0);
        const doubledPosPow = (simHasDoublePow || !!(cHooks && cHooks.doublePositivePowBonuses))
          ? cardPosPowBonus * 2
          : cardPosPowBonus;
        const netPowBonus = doubledPosPow + (canUseCritForCard ? cardCritNegPow : 0) + Math.min(0, mods?.pow || 0) + Math.min(0, rcb?.pow || 0);
        const effPow = (c.pow || 0) + netPowBonus;
        if (effPow > maxPow) maxPow = effPow;
        let cardInitBonus = 0;
        if (mods) {
          cardInitBonus += 0.22 * (mods.pow || 0) + 0.28 * (mods.spd || 0) + 0.14 * (mods.arm || 0);
        }
        if (rcb) {
          cardInitBonus += 0.22 * (rcb.pow || 0) + 0.28 * (rcb.spd || 0) + 0.14 * (rcb.arm || 0);
        }
        if (ec1) {
          cardInitBonus += 0.22 * (ec1.pow || 0) + 0.28 * (ec1.spd || 0);
        }
        if (fuBonus) {
          cardInitBonus += 0.22 * (fuBonus.pow || 0) + 0.28 * (fuBonus.spd || 0);
        }
        if ((c as Record<string, any>).spdPerGaugeCard && gauge >= 2) {
          cardInitBonus += 0.24 * Math.min(5, gauge);
          if (typeof c.text === 'string' && c.text.includes('Advantage')) cardInitBonus += 0.25;
        }
        if (cardInitBonus > initBonus) initBonus = cardInitBonus;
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
    const bSumDist = getBoostEffectSummary(bCard, d);
    if (bSumDist.teleportsBehind) {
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
    } else if (bChoice && bChoice.kind === 'self_retreat') {
      const steps = chosenSteps != null ? chosenSteps : (sum.retreat || Number(bChoice.min) || 0);
      if (steps > 0) cur = Math.min(8, cur + steps);
    } else if (bChoice && bChoice.kind === 'self_close') {
      const steps = chosenSteps != null ? chosenSteps : (sum.close || Number(bChoice.min) || 0);
      if (steps > 0) cur = Math.max(1, cur - steps);
    } else if (bChoice && bChoice.kind === 'gauge_or_move') {
      const gmChoice = boostChoice && typeof boostChoice.gaugeOrMoveChoice === 'string' ? boostChoice.gaugeOrMoveChoice : 'gauge';
      const amt = Number(bChoice.amount) || 1;
      if (gmChoice === 'advance') cur = amt < cur ? cur - amt : Math.max(1, 1 + amt - cur);
      else if (gmChoice === 'retreat') cur = Math.min(8, cur + amt);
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
      if (sum.advance >= 8) {
        const engAny = engine as Record<string, any>;
        if (typeof engAny.simulateAdvance === 'function') {
          cur = Math.abs(engAny.simulateAdvance(player.pos, opp.pos, 9, player).pos - opp.pos);
        } else {
          cur = 1;
        }
      } else if (sum.advance > 0) {
        cur = sum.advance < cur ? cur - sum.advance : Math.max(1, 1 + sum.advance - cur);
      }
      if (sum.pull > 0) cur = Math.max(1, cur - sum.pull);
      if (sum.retreat > 0) cur = Math.min(8, cur + sum.retreat);
      if (sum.push > 0) cur = Math.min(8, cur + sum.push);
    }
    return cur;
  };

  const curReach = liveReach(dist);
  const mustStrikeToKeepExceed = !!(player.exceeded && charDef && charDef.revertOnNonStrikeTurn);
  const isOverdriveTickingSelf = !!(
    player.exceeded &&
    charDef &&
    charDef.overdrive &&
    Array.isArray(player.overdrive) &&
    player.overdrive.length > 0
  );
  const isOverdriveTickingOpp = !!(
    opp.exceeded &&
    oppCharDefQuick &&
    oppCharDefQuick.overdrive &&
    Array.isArray(opp.overdrive) &&
    opp.overdrive.length > 0
  );
  const hasStrongActiveBuff = player.boostsInPlay.some((be) => {
    const bb = be && be.card && (be.card.boost as Record<string, any> | undefined);
    if (!bb) return false;
    if (bb.stunImmune) return true;
    const p = Number((bb.statMods && bb.statMods.pow) || bb.pow || 0);
    const s = Number((bb.statMods && bb.statMods.spd) || bb.spd || 0);
    return p + s >= 2;
  });
  const selfGainsGaugeOnEoT = !!(
    !player.exceeded &&
    charDef &&
    typeof charDef.onEndOfTurnDraw === 'function' &&
    gauge < exceedCost &&
    !(player.reshuffleUsed && player.deck.length <= 4)
  );
  const oppGainsGaugeOnEoT = !!(
    !opp.exceeded &&
    oppCharDefQuick &&
    typeof oppCharDefQuick.onEndOfTurnDraw === 'function'
  );
  const oppExceedCostQuick = oppGainsGaugeOnEoT
    ? (typeof engine.exceedCostFor === 'function' ? Math.max(1, engine.exceedCostFor(opp)) : 8)
    : 1;
  const oppExceedUrgency = oppGainsGaugeOnEoT
    ? Math.min(1.0, (opp.gauge.length + 2) / oppExceedCostQuick)
    : 0;
  const fatigueRaceQuick = !!(player.reshuffleUsed || opp.reshuffleUsed);
  const fatigueClockLead = fatigueRaceQuick
    ? computeDeckSurvivalClock(player, charDef) - computeDeckSurvivalClock(opp, oppCharDefQuick)
    : 0;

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
    const helpfulBoostCount = countHelpfulOwnBoosts(player, dist);
    if (helpfulBoostCount > 0) score += player.hand.length <= 2 ? 0.5 : 0.85;
    if (hasStrongActiveBuff) score += 0.35; // Strike with active buff before opponent Techs/Retreats
    if (isOverdriveTickingSelf) score += 0.55; // Overdrive clock ticks on non-Strike turns
    if (player.reshuffleUsed && player.deck.length <= 2) score += 1.5; // Strikes don't draw EoT!
    else if (player.reshuffleUsed && player.deck.length <= 5) score += 0.55;
    if (fatigueClockLead >= 3 && player.life >= 12) {
      score += 0.4; // Winning fatigue race: safe Strike avoids EoT draw
    } else if (fatigueClockLead <= -3) {
      score += 0.55; // Losing fatigue race: push HP finish before deck-out
    }
    if (
      charDef &&
      typeof charDef.onStrikeCleanup === 'function' &&
      player.hand.length >= 3 &&
      helpfulBoostCount < 2 &&
      Array.isArray(player.deck) &&
      player.deck.length > 0 &&
      (!player.reshuffleUsed || player.deck.length >= 5)
    ) {
      let contInDeck = 0;
      for (let di = 0; di < player.deck.length; di++) {
        const dc = player.deck[di];
        if (dc && dc.boost && dc.boost.continuous) contInDeck++;
      }
      if (contInDeck / player.deck.length >= 0.4) score += 0.4;
    }
    if (mustStrikeToKeepExceed) score += 0.9;
    if (oppGainsGaugeOnEoT) score += 0.35 + 0.2 * oppExceedUrgency;
    if (opp.chargedCard && dist >= 4) score += dist >= 5 ? 0.75 : 0.45; // Force locked Charged Card whiff at Range 4+
    if (!(hasLiveFatality || curReach.maxPow >= opp.life)) {
      const hostileDebuffPen = getHostileSelfDebuffPenalty(player, dist);
      if (hostileDebuffPen < 0) score += Math.max(-0.95, hostileDebuffPen * 0.85);
      score += scoreOpponentBoostCounterplay(opp, dist, true, oppCharDefQuick);
      if (oppKitMetaQuick) {
        let defCounter = opp.exceeded
          ? oppKitMetaQuick.defendingCounterScoreExceeded[dist] || 0
          : oppKitMetaQuick.defendingCounterScoreInnate[dist] || 0;
        let defUltra = 0;
        const oppG = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(opp) : opp.gauge.length;
        for (let di = 0; di < oppKitMetaQuick.defendingUltraCounters.length; di++) {
          const du = oppKitMetaQuick.defendingUltraCounters[di];
          if (dist >= du.minRange && dist <= du.maxRange && oppG >= getEffectiveCardGaugeCost(engine, opp, du.card)) {
            defCounter += du.score;
            defUltra += du.score;
          }
        }
        if (defCounter > 0) {
          if (curReach.maxPow <= 4 && !curReach.hasEx) {
            score -= Math.min(0.65, defCounter * 0.45);
          } else if (curReach.maxPow <= 5) {
            score -= Math.min(0.45, defCounter * 0.32);
          } else if (defUltra > 0 && !curReach.hasEx) {
            score -= Math.min(0.40, defUltra * 0.45);
          }
        }
      }
    } else if (
      Array.isArray(opp.boostsInPlay) &&
      opp.boostsInPlay.some((e) => Array.isArray((e?.card?.boost as Record<string, any> | undefined)?.rangeImmuneRanges) && (e.card.boost as Record<string, any>).rangeImmuneRanges.includes(dist))
    ) {
      score -= 1.15;
    }
    return score;
  }

  if (t === 'exceed') {
    const isEotOnlyExceed = !!(charDef && charDef.endOfTurnDrawChoice && !charDef.onExceed && !charDef.attackStatMods && !charDef.normalsStatMods);
    let score = isEotOnlyExceed ? 0.65 : 2.45;
    if (charDef && charDef.onExceed) score += 0.65;
    if (charDef && typeof charDef.gaugeCostsFree === 'function') score += 0.85;
    if (charDef && charDef.isMortalKombat && player.fatalityState === 'set_aside') {
      const fThresh = (player.fatalityCard && player.fatalityCard.fatalityThreshold) || 8;
      if (opp.life <= fThresh) score += 2.2;
    }
    if (charDef && (charDef.gaugeIsBoostArmory || charDef.usesEddie || charDef.overdrive)) score += 0.55;
    if (charDef) {
      const myKitMeta = getCharKitMeta(charDef);
      const exInitGain = myKitMeta.exceedInitiatingBonusByRange[dist] || 0;
      if (exInitGain > 0) score += Math.min(0.65, exInitGain);
      const excDefGain = Math.max(
        0,
        (myKitMeta.defendingCounterScoreExceeded[dist] || 0) - (myKitMeta.defendingCounterScoreInnate[dist] || 0),
      );
      if (excDefGain > 0) score += Math.min(0.45, 0.45 * excDefGain);
      if (myKitMeta.liftsMoveCap) score += 0.45;
      if (charDef.exceededSideSwapHit) score += 0.55;
    }
    if (charDef && charDef.overdrivePreference === 'continuous_boost') {
      let contGauge = 0;
      for (let gi = 0; gi < player.gauge.length; gi++) {
        const gc = player.gauge[gi];
        if (gc && gc.boost && gc.boost.continuous) contGauge++;
      }
      if (contGauge >= Math.min(2, exceedCost)) score += 0.4;
      else if (contGauge === 0) score -= 0.35;
    }
    if (charDef && Number(charDef.stunGatedPayoff) > 0) score += 0.45;
    if (charDef && typeof charDef.extraCriticalStatsIfOpponentAtRange1 === 'function' && dist <= 3 && gauge > exceedCost) {
      score += 0.35;
    }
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
      score += 0.95;
      const hasPowSpdBoost =
        player.boostsInPlay.some((be) => be.card.boost?.spdBonusIfBonusPowAtLeast || be.card.boost?.doublePositivePowBonuses) ||
        player.hand.some((hc) => hc.boost?.spdBonusIfBonusPowAtLeast || hc.boost?.doublePositivePowBonuses);
      if (hasPowSpdBoost) score += 0.4;
    }
    if (charDef && charDef.onExceed) {
      const exMeta = probeOnExceedMeta(charDef);
      let postExDist = dist;
      if (exMeta.onExceedCloses > 0) postExDist = Math.max(1, postExDist - exMeta.onExceedCloses);
      if (exMeta.onExceedRetreats > 0) postExDist = Math.min(8, postExDist + exMeta.onExceedRetreats);
      if (exMeta.onExceedCloses > 0 && dist > 1 && dist <= exMeta.onExceedCloses + 1) {
        const postExReach = liveReach(postExDist);
        score += 0.65 + (postExReach.count > 0 ? 0.35 : 0);
      }
      if (exMeta.onExceedMayStrike) {
        const postExReach = liveReach(postExDist);
        if (macro.payload.followUpStrike) {
          score += postExReach.count > 0 || charDef.sealsUltras ? 0.55 : -1.45;
        } else {
          score += postExReach.count === 0 && !charDef.sealsUltras ? 0.25 : 0;
        }
      }
    }
    const remGaugeAfterExceed = Math.max(0, gauge - exceedCost);
    const isLiveExceedOverridingUltra = (hc: Layer2CardInstance): boolean => {
      if (!hc || hc.type !== 'ultra') return false;
      const effCost = getEffectiveCardGaugeCost(engine, player, hc);
      if (effCost > gauge) return false;
      if (!canCardReachAtDist(hc, dist, player, opp, charDef, undefined, true)) return false;
      if (hc.isAstral && (hc.spd || 0) <= 1 && gauge - effCost <= 1) return false;
      if (cardHasHitExceedBonus(hc) && (hc.pow || 0) < opp.life) return false;
      return (hc.pow || 0) >= opp.life - 2;
    };
    const hasAffInRangeUltra = player.hand.some(isLiveExceedOverridingUltra);
    const ultraBreaksOnExceed = player.hand.some(
      (hc) => isLiveExceedOverridingUltra(hc) && getEffectiveCardGaugeCost(engine, player, hc) > remGaugeAfterExceed,
    );
    if (curReach.maxPow >= opp.life && !macro.payload.followUpStrike) {
      score -= 1.85; // Don't spend Gauge Exceeding when hand already holds lethal Strike
    } else if (
      exceedCost >= 3 &&
      !(charDef && typeof charDef.gaugeCostsFree === 'function') &&
      !(charDef && charDef.grantsMutualCriticalPow) &&
      !(charDef && charDef.sealsUltras) &&
      curReach.count > 0 &&
      opp.life <= 10 &&
      hasAffInRangeUltra &&
      (!macro.payload.followUpStrike || ultraBreaksOnExceed)
    ) {
      score -= 1.95; // Preserve Gauge to finish with affordable Ultra instead of breaking affordability on Exceed
    }
    const lifeThresh = (charDef && charDef.optionalExceedLifeThreshold) || 7;
    const excDefGainExceed = charDef
      ? Math.max(
          0,
          (getCharKitMeta(charDef).defendingCounterScoreExceeded[dist] || 0) -
            (getCharKitMeta(charDef).defendingCounterScoreInnate[dist] || 0),
        )
      : 0;
    if (isOppLethalAt(dist) && !(charDef && charDef.onExceed)) {
      score -= player.life >= 7 && excDefGainExceed >= 0.45 ? 0.75 : 1.95;
    } else if (player.life <= lifeThresh && !oppProfile.deadzoneByRange[dist] && dist <= oppBand.optimalMax && !(charDef && charDef.onExceed)) {
      score -= 0.65;
    }
    return score;
  }

  if (t === 'burst') {
    if ((player.extraActionsRemaining || 0) > 0) return -2.0;
    if (curReach.maxPow >= opp.life) return -1.2;
    if (mustStrikeToKeepExceed) return -1.4;
    let score = 0.55 + Math.min(1.85, Math.max(0, player.hand.length - 1) * 0.45);
    if (player.hand.length <= 2) score -= 0.75;
    if (curReach.count > 0 && player.hand.length >= 4) score += 0.25;
    if (isOppLethalAt(dist) && curReach.count === 0) score += 0.45;
    return score;
  }

  if (t === 'boost' && macro.cardKey) {
    const card =
      (macro.payload.uid && player.hand.find((c) => c.uid === macro.payload.uid)) ||
      player.hand.find((c) => c.key === macro.cardKey);
    const bVal = card ? estimateQuickBoostValue(card, player, opp, dist, engine, charDef, oppCharDefQuick) : 0.4;
    let score = 0.38 + bVal * 0.78 - macro.forceCost * 0.55;
    if (bVal < 0 && opp.life > 8) {
      score -= 0.7; // Strongly discourage playing opponent-buffing boosts outside lethal windows
    }
    const boostObj = card && card.boost ? (card.boost as Record<string, any>) : undefined;
    if (card && card.type === 'ultra' && boostObj && (boostObj.spdBonusIfBonusPowAtLeast || boostObj.doublePositivePowBonuses)) {
      let posPowInPlay = 0;
      let hasDoubleInPlay = false;
      for (const be of player.boostsInPlay) {
        const bb = be && be.card && be.card.boost;
        if (!bb) continue;
        if (bb.doublePositivePowBonuses) hasDoubleInPlay = true;
        const pMod = ((bb.statMods && bb.statMods.pow) || bb.pow || 0);
        if (pMod > 0) posPowInPlay += pMod;
      }
      const handKeyCounts = new Map<string, number>();
      for (const hc of player.hand) {
        if (hc.uid !== card.uid && !hc.alwaysMiss && getEffectiveCardGaugeCost(engine, player, hc) <= gauge) {
          handKeyCounts.set(hc.key, (handKeyCounts.get(hc.key) || 0) + 1);
        }
      }
      let hasExPairAvail = false;
      for (const cnt of handKeyCounts.values()) {
        if (cnt >= 2) { hasExPairAvail = true; break; }
      }
      const critPow = (charDef && charDef.grantsMutualCriticalPow && gauge >= 1 && (player.exceeded || gauge > exceedCost || posPowInPlay >= 1 || hasDoubleInPlay || hasExPairAvail))
        ? (player.exceeded ? 3 : 2)
        : 0;
      if (player.hand.length <= 4) {
        score -= 0.65;
      }
      if (boostObj.spdBonusIfBonusPowAtLeast) {
        const maxPosPow = (posPowInPlay + critPow + (hasExPairAvail ? 1 : 0)) * (hasDoubleInPlay ? 2 : 1);
        const thresh = Number(boostObj.spdBonusIfBonusPowAtLeast.threshold) || 3;
        if (maxPosPow < thresh) {
          score -= 1.35;
        } else if (player.hand.length >= 4) {
          score += 0.45;
        }
      }
      if (boostObj.doublePositivePowBonuses) {
        const hasSpdInPlay = player.boostsInPlay.some((be) => be.card.boost?.spdBonusIfBonusPowAtLeast);
        const rawPosPowBoost = posPowInPlay + critPow + (hasExPairAvail ? 1 : 0);
        if (hasDoubleInPlay) {
          score -= 3.0;
        } else if (rawPosPowBoost === 0) {
          score -= 1.25;
        } else if (rawPosPowBoost === 1 && !hasSpdInPlay) {
          score -= 0.75;
        }
      }
    } else if (card && card.type === 'ultra' && player.hand.length <= 4) {
      const isFreeTempoUltraBoost =
        getEffectiveCardGaugeCost(engine, player, card) > gauge &&
        !!(boostObj && (boostObj.triggersStrike || boostObj.bonusAction));
      const isAstralBurstBoost = !!(card.isAstral && boostObj && boostObj.bonusAction);
      if (!isFreeTempoUltraBoost && !isAstralBurstBoost) {
        score -= 0.65;
      }
    }
    if (
      card &&
      card.isAstral &&
      boostObj &&
      boostObj.bonusAction &&
      !player.exceeded &&
      player.hand.length <= 5 &&
      !(player.reshuffleUsed && player.deck.length <= 4) &&
      card.hooks &&
      (card.hooks as Record<string, any>).reactiveArmPerGauge &&
      gauge <= getEffectiveCardGaugeCost(engine, player, card) + 1
    ) {
      score += 0.35;
    }

    const boostSummary = card ? getBoostEffectSummary(card, dist) : null;
    const isContinuous = !!(boostObj && boostObj.continuous);
    const isOppTargetCont = !!(isContinuous && boostObj && boostObj.targetPlayer === 'opponent');
    const excluded = buildExcludedSet(card ? card.uid : undefined);
    let postDist = applyBoostDistDelta(dist, card, macro.payload.boostChoice);
    if (macro.payload.retreatAfterBoost && charDef && charDef.mayRetreatAfterBoost) {
      postDist = Math.min(8, postDist + 1);
    }
    if (macro.payload.moveAfterContinuousBoost && charDef && charDef.mayMove1AfterContinuousBoost && player.exceeded && isContinuous) {
      if (macro.payload.moveAfterContinuousBoost === 'advance') postDist = Math.max(1, postDist - 1);
      else if (macro.payload.moveAfterContinuousBoost === 'retreat') postDist = Math.min(8, postDist + 1);
    }
    if (isContinuous && !isOppTargetCont && charDef && charDef.opponentStatModsIfOwnContinuousBoost && player.boostsInPlay.length === 0) {
      score += player.exceeded ? 0.65 : 0.45; // Activates -1 opp SPD chill (+1 ARM in Exceed)
    }
    if (boostObj && boostObj.choice && (boostObj.choice.kind === 'teleport_space' || boostObj.choice.kind === 'teleport_adjacent')) {
      const curWithoutSelf = liveReach(dist, excluded);
      const postReach = liveReach(postDist, excluded);
      if (curWithoutSelf.count === 0 && postReach.count > 0) {
        score += 1.15;
      }
    }
    const simBoostParam = isContinuous && !isOppTargetCont && card ? card : false;
    if (isContinuous && !isOppTargetCont && boostObj && ((boostObj.rangeMinBonus || 0) > 0 || (boostObj.grantsBeforeRetreat || 0) > 0)) {
      const reachWithoutSelf = liveReach(dist, excluded);
      const reachWithSelf = liveReach(dist, excluded, simBoostParam);
      if (reachWithoutSelf.count > 0 && reachWithSelf.count === 0) {
        score -= 1.65;
      }
    }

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

    const optSpendObj = boostObj && boostObj.optionalForceSpend ? (boostObj.optionalForceSpend as Record<string, any>) : null;
    const bonusForcePlanned = Array.isArray((macro.payload.boostChoice as Record<string, any> | undefined)?.bonusForceUids)
      ? ((macro.payload.boostChoice as Record<string, any>).bonusForceUids as unknown[]).length
      : 0;
    const triggersOptSpendStrike = !!(optSpendObj && optSpendObj.triggersStrike && bonusForcePlanned > 0);
    const isEdgeTeleportStrike = !!(
      boostObj &&
      boostObj.choice &&
      boostObj.choice.kind === 'teleport_space' &&
      boostObj.choice.requiresEdge &&
      (player.pos === 0 || player.pos === 8)
    );
    const triggersStrikeNow = !!(
      boostObj &&
      (boostObj.triggersStrike ||
        boostSummary?.triggersStrike ||
        isEdgeTeleportStrike ||
        (boostObj.conditionalTriggersStrikeIfCharged && player.chargedCard) ||
        triggersOptSpendStrike)
    );
    if (optSpendObj && optSpendObj.triggersStrike && bonusForcePlanned === 0) {
      score -= 1.35; // Discarding a Strike-trigger boost card without paying to Strike just passes turn
    } else if (optSpendObj && !optSpendObj.triggersStrike && bonusForcePlanned > 0 && boostSummary) {
      const estDraw = bonusForcePlanned * 2;
      if (player.reshuffleUsed && player.deck.length <= estDraw + 2) {
        score -= 1.25;
      } else if (player.hand.length + estDraw > maxHand + 2) {
        score -= 0.85;
      } else if (player.hand.length <= 4) {
        score += 0.22 * bonusForcePlanned;
      }
    }
    if (
      boostSummary &&
      boostSummary.resetHandTarget &&
      boostSummary.resetHandTarget > 0
    ) {
      const handAfterBase = Math.max(0, player.hand.length - 1 - macro.forceCost);
      const netLoss = handAfterBase - boostSummary.resetHandTarget;
      if (netLoss > 0) {
        score -= 0.55 * netLoss + (curReach.hasEx ? 0.5 : 0);
      }
    }
    if (
      boostObj &&
      boostObj.choice &&
      boostObj.choice.kind === 'direction' &&
      card &&
      typeof (card as Record<string, any>).boostText === 'string' &&
      /if\s+(?:you\s+)?(?:Advanced|moved)\s+past\s+(?:the\s+)?opponent/i.test((card as Record<string, any>).boostText)
    ) {
      const moveDir = (macro.payload.boostChoice as Record<string, any> | undefined)?.moveDirection;
      const amt = Number(boostObj.choice.amount) || 2;
      const engAny = engine as Record<string, any>;
      const advPos =
        typeof engAny.simulateAdvance === 'function'
          ? engAny.simulateAdvance(player.pos, opp.pos, amt, player).pos
          : player.pos;
      const crossed = moveDir === 'advance' && (player.pos < opp.pos) !== (advPos < opp.pos);
      const phantomDraw = boostSummary ? (boostSummary.draw || 0) * 0.35 * 0.78 : 0;
      if (moveDir === 'retreat') {
        score -= phantomDraw;
      } else if (crossed) {
        score += player.hand.length < maxHand ? 0.75 : 0.25;
        if (boostSummary && boostSummary.returnsToHand && player.hand.length < maxHand && !(player.reshuffleUsed && player.deck.length <= 4)) {
          score += 0.55;
        }
      } else {
        score -= phantomDraw + 0.25;
      }
    }
    if (triggersStrikeNow) {
      const curWithoutSelf = liveReach(dist, excluded);
      const postReach = liveReach(postDist, excluded, simBoostParam);
      const drawCount = boostSummary ? boostSummary.draw : (boostObj.draw || 0) + (boostObj.nowDraw || 0);
      const isZeroEffectInstantStrike =
        !isContinuous &&
        card != null &&
        scoreContinuousBoostCard(card, dist) === 0 &&
        drawCount === 0 &&
        (boostSummary?.gainGauge || 0) === 0 &&
        (boostSummary?.gainLife || 0) === 0 &&
        (boostSummary?.gainKunai || 0) === 0 &&
        !boostSummary?.oppHandDiscard &&
        !boostObj.toGaugeAfterStrike &&
        !boostObj.opponentSetsFirst &&
        !boostObj.choice &&
        postDist === dist;
      if (isZeroEffectInstantStrike) {
        score -= 2.2;
      } else if (postReach.count === 0 && drawCount < 2) {
        score -= 2.4;
      } else if (postReach.count > 0) {
        score += 0.45 + (postReach.maxPow >= opp.life ? 1.2 : 0);
        if (postDist < dist && curWithoutSelf.count === 0) {
          score += 0.95;
        } else if (postDist === 1 && dist >= 2 && postReach.count > curWithoutSelf.count) {
          score += 0.45;
        }
        if (
          isContinuous &&
          !isOppTargetCont &&
          (postReach.count > curWithoutSelf.count || postReach.maxPow > curWithoutSelf.maxPow)
        ) {
          score += 0.45;
        }
        if (boostObj.toGaugeAfterStrike) {
          score += (!player.exceeded && gauge < exceedCost) ? 0.55 : 0.35;
        }
        if (boostObj.opponentSetsFirst) {
          if (postReach.count >= 2) score += 0.50;
          else score += 0.20;
          if (countHelpfulOwnBoosts(player, postDist) >= 1) score += 0.40;
        }
      }
      score += scoreOpponentBoostCounterplay(opp, postDist, true, oppCharDefQuick);
    } else if (mayFollowupStrike && macro.payload.followUpStrike) {
      score += scoreOpponentBoostCounterplay(opp, postDist, true, oppCharDefQuick);
    }

    const rawCancelInfo = getCancelBehaviorInfo(charDef, !!player.exceeded);
    const firstCancelAvail = player.turnState?.firstCancelThisTurn !== false;
    const cancelInfo =
      !firstCancelAvail && rawCancelInfo.firstCancelOnly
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
      } else {
        if (player.turnState?.canceledThisTurn && !(charDef && charDef.multiCancelBurst)) {
          score -= 1.25;
        }
        if (isContinuous && !isOppTargetCont && player.boostsInPlay.length >= 1 && opp.life > 10) {
          score -= 0.95;
        }
        if (cancelInfo.hasMove && cancelReach.count > curReach.count) {
          score += 0.55;
        } else if (breaksExceed && opp.life > 8) {
          score -= 1.35;
        } else if (breaksExceed) {
          score -= 0.85;
        } else if (cancelReach.count > 0) {
          score -= 0.15;
        } else {
          score -= 0.65;
        }
      }
    }

    const handAfterBoostQuick = Math.max(0, player.hand.length - 1 - macro.forceCost);
    const lowHandBoostInactive = !!(
      boostSummary &&
      boostSummary.lowHandThreshold !== undefined &&
      handAfterBoostQuick > boostSummary.lowHandThreshold
    );
    const grantsDynamicBonusAction = !!(
      (!lowHandBoostInactive && boostSummary && boostSummary.bonusAction) ||
      (boostObj && boostObj.choice && boostObj.choice.kind === 'boost_target_bounce' &&
        (macro.payload.boostChoice as Record<string, any> | undefined)?.drawOrActionChoice === 'action')
    );
    const keepsTurnOrStrikes = !!(
      triggersStrikeNow ||
      (boostObj && boostObj.bonusAction) ||
      grantsDynamicBonusAction ||
      macro.cancelPlan?.cancel ||
      (mayFollowupStrike && macro.payload.followUpStrike)
    );

    // Zero-clone 2-step same-turn combo lookahead (Bonus Action / Cancel -> Strike or Exceed)
    if (keepsTurnOrStrikes && !triggersStrikeNow && !(mayFollowupStrike && macro.payload.followUpStrike)) {
      const comboCancelDir =
        macro.cancelPlan?.cancel && cancelInfo.hasMove
          ? (macro.cancelPlan.cancelMoveDirection || 'stay')
          : 'stay';
      const comboDist =
        comboCancelDir === 'advance'
          ? Math.max(1, postDist - cancelInfo.moveAmount)
          : comboCancelDir === 'retreat'
            ? Math.min(8, postDist + cancelInfo.moveAmount)
            : postDist;
      const comboReach = liveReach(comboDist, excluded, simBoostParam);
      const rawBoostPow = Number((boostObj?.statMods && boostObj.statMods.pow) || boostObj?.pow || 0);
      const rawBoostSpd = Number((boostObj?.statMods && boostObj.statMods.spd) || boostObj?.spd || 0);
      const hasDoublePowForCombo = !!(
        boostObj?.doublePositivePowBonuses ||
        player.boostsInPlay.some((be) => be && be.card && be.card.boost && be.card.boost.doublePositivePowBonuses)
      );
      const effComboPowLift =
        (hasDoublePowForCombo && rawBoostPow > 0 ? rawBoostPow * 2 : rawBoostPow) +
        (macro.cancelPlan?.cancel ? cancelInfo.powBonus : 0);
      const crossesPowWall = (curReach.maxPow < 4 && comboReach.maxPow + effComboPowLift >= 4) || (curReach.maxPow < 6 && comboReach.maxPow + effComboPowLift >= 6);
      if (comboReach.count > 0 && comboReach.maxPow + Math.max(0, effComboPowLift) >= opp.life && curReach.maxPow < opp.life) {
        score += 1.45;
      } else if (curReach.count === 0 && comboReach.count > 0) {
        score += 0.95;
      } else if (comboReach.count > 0 && (effComboPowLift + rawBoostSpd >= 2 || crossesPowWall)) {
        score += 0.45;
      }
      if (
        !player.exceeded &&
        exceedCost > 0 &&
        gauge < exceedCost &&
        boostSummary &&
        boostSummary.gainGauge > 0 &&
        gauge + boostSummary.gainGauge >= exceedCost
      ) {
        score += 0.75;
      }
    }

    const effBoostDraw = boostSummary
      ? (lowHandBoostInactive ? (boostSummary.highHandDraw ?? 0) : (boostSummary.draw || 0))
      : 0;
    // Free 0-Force cantrip boost (bonusAction + draw >= 1)
    if (
      macro.forceCost === 0 &&
      ((boostObj && boostObj.bonusAction) || grantsDynamicBonusAction) &&
      effBoostDraw >= 1 &&
      player.hand.length < maxHand &&
      !(player.reshuffleUsed && player.deck.length <= effBoostDraw + 2) &&
      !isOppLethalAt(postDist)
    ) {
      score += 0.55;
    }

    if (isContinuous && !isOppTargetCont && boostObj?.movementImmune && Number(oppCharDefQuick?.pushDrawCards) > 0) {
      score += 0.25;
    }
    const isDisruptBoostNow = !!(boostObj && (boostObj.discardsOppBoost || boostObj.discardsAllContinuousBoosts || boostObj.discardsAnyContinuousBoost || boostObj.choice?.kind === 'boost_target_bounce'));
    if (isDisruptBoostNow && oppCharDefQuick) {
      const oppKitM = getCharKitMeta(oppCharDefQuick);
      const hasOppSustained = opp.boostsInPlay.some((b) => {
        const be = b as { card?: Layer2CardInstance; ownerId?: string } | undefined;
        if (!be || !be.card || (be.ownerId != null && be.ownerId !== opp.id)) return false;
        const bb = be.card.boost as Record<string, any> | undefined;
        return !!(bb && (bb.sustainIfNotStunned || bb.sustainIfNotStunnedCost));
      });
      if (hasOppSustained && (oppKitM.hasCleanupBoostEngine || oppKitM.hasBoostGatedPassive)) {
        score += 0.55;
      }
    }
    // Anti-stacking & out-of-range discipline for non-strike continuous boosts
    if (isContinuous && !isOppTargetCont && !keepsTurnOrStrikes) {
      const postReach = liveReach(postDist, excluded, simBoostParam);
      const hasPowSpdEngineInPlay = player.boostsInPlay.some(
        (be) => be && be.card && be.card.boost && (be.card.boost.spdBonusIfBonusPowAtLeast || be.card.boost.doublePositivePowBonuses),
      );
      const hasDoublePowInPlay = player.boostsInPlay.some((be) => be && be.card && be.card.boost && be.card.boost.doublePositivePowBonuses);
      const hasPosPowBoostInPlay = player.boostsInPlay.some((be) => {
        const bb = be && be.card && be.card.boost;
        return !!bb && (((bb.statMods && bb.statMods.pow) || bb.pow || 0) > 0);
      });
      const helpfulOwnBoostsNow = countHelpfulOwnBoosts(player, dist);
      const isComplementaryPowSpdBoost = !!(
        boostObj &&
        helpfulOwnBoostsNow < 2 &&
        ((boostObj.spdBonusIfBonusPowAtLeast && !player.boostsInPlay.some((be) => be.card.boost?.spdBonusIfBonusPowAtLeast) && (player.exceeded || hasDoublePowInPlay || hasPosPowBoostInPlay)) ||
          (boostObj.doublePositivePowBonuses && !player.boostsInPlay.some((be) => be.card.boost?.doublePositivePowBonuses)) ||
          (((boostObj.statMods && boostObj.statMods.pow) || boostObj.pow || 0) > 0 && hasPowSpdEngineInPlay))
      );
      const isActiveLifeDraw = !!(
        boostObj &&
        boostObj.choice &&
        boostObj.choice.kind === 'life_for_draw' &&
        Number((macro.payload.boostChoice as Record<string, any> | undefined)?.lifeSpendForDraw) > 0
      );
      const myKitMetaBoost = charDef ? getCharKitMeta(charDef) : null;
      const isBoostGatedSetup = !!(
        myKitMetaBoost &&
        myKitMetaBoost.hasBoostGatedPassive &&
        helpfulOwnBoostsNow === 0
      );
      if (isBoostGatedSetup) {
        score += 0.4;
      }
      const selfPrefTupleBoost =
        Array.isArray(charDef?.persona?.preferredRanges) && charDef.persona.preferredRanges.length === 2
          ? charDef.persona.preferredRanges
          : null;
      const selfPrefMinBoost = selfPrefTupleBoost ? Number(selfPrefTupleBoost[0]) : 1;
      const selfPrefMaxBoost = selfPrefTupleBoost ? Number(selfPrefTupleBoost[1]) : 2;
      const isCloseRangeBoost =
        selfPrefMaxBoost <= 2 && !(selfPrefMinBoost >= 3 || (selfPrefMinBoost >= 2 && selfPrefMaxBoost >= 5));
      if (isCloseRangeBoost && dist >= 4 && !isBoostGatedSetup && !isActiveLifeDraw) {
        score -= 0.95 + (macro.forceCost >= 1 ? 0.40 : 0);
      }
      if (card && card.type === 'ultra' && cardHasHitExceedBonus(card)) {
        const effUltraCost = getEffectiveCardGaugeCost(engine, player, card);
        if ((!player.exceeded && gauge >= 2) || (player.exceeded && gauge >= Math.max(0, effUltraCost - 1))) {
          score -= 0.85;
        }
      }
      if (curReach.count === 0 && postReach.count === 0) {
        score -= (isActiveLifeDraw || isBoostGatedSetup) ? 0.25 : 1.1; // Out-of-range passive boost without movement or strike gives free tempo to opp
      }
      if (curReach.count > 0 && helpfulOwnBoostsNow >= 1) {
        const redundantDefStack = !!(
          boostObj &&
          (boostObj.stunImmune || Array.isArray(boostObj.rangeImmuneRanges)) &&
          hasStrongActiveBuff &&
          (boostSummary?.draw || 0) <= 1
        );
        const stackPenalty =
          helpfulOwnBoostsNow >= 2
            ? 1.85
            : curReach.count >= 2
              ? 1.35
              : 1.05;
        score -= (isComplementaryPowSpdBoost || isActiveLifeDraw) ? 0.2 : stackPenalty + (redundantDefStack ? 0.65 : 0); // Prefer striking with live in-range attacks over stacking duplicate passive boosts
      }
      if (boostSummary && boostSummary.close > 0 && dist === 1 && macro.forceCost > 0) {
        score -= 0.6; // Avoid paying Force for a 0-space Close boost when already at Range 1
      } else if (
        boostSummary &&
        boostSummary.close > 0 &&
        dist > 1 &&
        postDist === 1 &&
        charDef &&
        ((charDef.extraCriticalStatsIfOpponentAtRange1 && gauge >= 1) || charDef.rangeConditionalStatBonus)
      ) {
        score += 0.55; // Reward closing boosts that land a Range-1 brawler at Range 1
      }
    } else if (!isContinuous && !keepsTurnOrStrikes && curReach.count > 0) {
      const postReach = liveReach(postDist, excluded, simBoostParam);
      const escapesLethal = isOppLethalAt(dist) && !isOppLethalAt(postDist);
      const oppCharDefBoost = (globals.CHARACTERS ? globals.CHARACTERS[opp.characterKey] : undefined) as Record<string, any> | undefined;
      const escapesR1Brawler = !!(
        oppCharDefBoost &&
        ((oppCharDefBoost.extraCriticalStatsIfOpponentAtRange1 && opp.gauge.length >= 1) || oppCharDefBoost.rangeConditionalStatBonus) &&
        dist === 1 &&
        postDist >= 2 &&
        !(charDef && (charDef.extraCriticalStatsIfOpponentAtRange1 || charDef.rangeConditionalStatBonus))
      );
      const selfPrefTuple =
        Array.isArray(charDef?.persona?.preferredRanges) && charDef.persona.preferredRanges.length === 2
          ? charDef.persona.preferredRanges
          : null;
      const selfPrefMinB = selfPrefTuple ? Number(selfPrefTuple[0]) : 1;
      const selfPrefMaxB = selfPrefTuple ? Number(selfPrefTuple[1]) : 2;
      const isZonerSelfB = selfPrefMinB >= 3 || (selfPrefMinB >= 2 && selfPrefMaxB >= 5);
      const zonerDisengage = !!(
        isZonerSelfB &&
        dist <= 2 &&
        (postDist >= selfPrefMinB || (dist === 1 && postDist >= 2))
      );
      const isDisruptBoost = !!(boostObj && (boostObj.discardsOppBoost || boostObj.discardsAllContinuousBoosts || boostObj.discardsAnyContinuousBoost || boostObj.choice?.kind === 'opp_hand_discard' || boostObj.choice?.kind === 'boost_target_bounce'));
      const isCrossUpReturn = !!(
        boostSummary &&
        boostSummary.returnsToHand &&
        (macro.payload.boostChoice as Record<string, any> | undefined)?.moveDirection === 'advance' &&
        typeof (engine as Record<string, any>).simulateAdvance === 'function' &&
        (player.pos < opp.pos) !== ((engine as Record<string, any>).simulateAdvance(player.pos, opp.pos, Number(boostObj?.choice?.amount) || 2, player).pos < opp.pos)
      );
      if (escapesR1Brawler) score += 0.55;
      if (zonerDisengage) score += 0.4;
      if (!escapesLethal && !escapesR1Brawler && !zonerDisengage && !isDisruptBoost && !isCrossUpReturn && postReach.maxPow <= curReach.maxPow && !(boostSummary && boostSummary.gainGauge > 0 && !player.exceeded && gauge < exceedCost)) {
        score -= 0.55;
      }
      if (
        boostSummary &&
        boostSummary.gainGauge > 0 &&
        !player.exceeded &&
        gauge < exceedCost &&
        player.advantage &&
        macro.forceCost === 0
      ) {
        score += 0.35;
      }
    }
    if (player.reshuffleUsed && player.deck.length <= 5 && curReach.count > 0 && !keepsTurnOrStrikes) {
      score -= 0.45;
    }
    if (
      !keepsTurnOrStrikes &&
      curReach.count > 0 &&
      player.deck.length <= 5 &&
      effBoostDraw > 0
    ) {
      score -= player.reshuffleUsed ? 1.45 : 0.75; // Avoid drawing into reshuffle/deckout when live Strikes exist
    } else if (fatigueClockLead >= 3 && player.life >= 12 && effBoostDraw > 0 && !keepsTurnOrStrikes) {
      score -= 0.3 * Math.min(2, effBoostDraw); // Protect fatigue clock lead from unnecessary draw boosts
    }

    if (boostObj && boostObj.choice && boostObj.choice.kind === 'life_for_draw') {
      const spend = Number((macro.payload.boostChoice as Record<string, any> | undefined)?.lifeSpendForDraw) || 0;
      const lifePerDraw = Number(boostObj.choice.lifePerDraw) || 1;
      const drawn = spend * lifePerDraw;
      if (spend === 0) {
        const hasBaseValue = !!(
          isContinuous ||
          (boostSummary && (boostSummary.advance > 0 || boostSummary.close > 0 || boostSummary.retreat > 0)) ||
          boostObj.bonusAction
        );
        if (!hasBaseValue) {
          score -= 2.5; // Discarding a non-continuous card to draw 0 cards is strictly wasteful
        }
      } else if (player.life - spend <= 8 || (player.reshuffleUsed && player.deck.length <= drawn + 2)) {
        score -= 0.95;
      } else if (player.hand.length + drawn > maxHand + 1) {
        score -= 0.55;
      } else {
        score += drawn * (player.hand.length <= 4 && player.life >= 18 ? 0.45 : 0.22);
      }
    }
    if (boostObj && boostObj.choice && boostObj.choice.kind === 'gauge_or_move') {
      const gmChoice = String((macro.payload.boostChoice as Record<string, any> | undefined)?.gaugeOrMoveChoice || 'gauge');
      if (gmChoice === 'gauge') {
        if (!player.exceeded && exceedCost > 0 && gauge + 1 === exceedCost) {
          score += 1.15; // Immediately completes Exceed on the same turn via bonusAction
        } else if (!player.exceeded && exceedCost > 0 && gauge < exceedCost) {
          score += 0.65;
        } else if (!player.exceeded && exceedCost > 0 && gauge >= exceedCost && player.hand.length <= 4) {
          score -= 0.85; // Already have enough Gauge to Exceed; don't burn 2 cards at low hand size
        } else if (charDef && charDef.grantsMutualCriticalPow && gauge < 2) {
          score += 0.5;
        }
      } else {
        const curWithoutSelf = liveReach(dist, excluded);
        const postReachGm = liveReach(postDist, excluded);
        const isZeroDeltaAdv = gmChoice === 'advance' && postDist === dist && player.pos > 0 && player.pos < 8;
        if (isZeroDeltaAdv) {
          score -= 0.95; // Crossing over at Distance 1 without escaping corner changes nothing and wastes 2 cards
        } else if (curWithoutSelf.count === 0 && postReachGm.count > 0) {
          score += 0.65; // Unlocks an immediate follow-up Strike via bonusAction
        } else if (postReachGm.count <= curWithoutSelf.count && !(gmChoice === 'retreat' && player.life <= 12)) {
          score -= gmChoice === 'retreat' ? 0.85 : 0.7; // Avoid spending 2 cards just to shift 1 space without improving range
        }
      }
    }

    const isArmory = !!(charDef && charDef.gaugeIsBoostArmory);
    const boostCap = isArmory ? 3 : 2;
    if (
      countHelpfulOwnBoosts(player, dist) >= boostCap &&
      isContinuous &&
      !macro.cancelPlan?.cancel &&
      !(mayFollowupStrike && macro.payload.followUpStrike)
    ) {
      score -= 2.65; // Hard boost-stacking ceiling
    }
    if (
      charDef &&
      typeof charDef.lowHandThreshold === 'number' &&
      effBoostDraw === 0 &&
      !keepsTurnOrStrikes &&
      player.hand.length > charDef.lowHandThreshold &&
      handAfterBoostQuick <= charDef.lowHandThreshold
    ) {
      score += 0.35; // Shedding cards into low-hand threshold activates defensive/POW buffs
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
    if (!keepsTurnOrStrikes && isOppLethalAt(postDist)) {
      score -= 1.75; // Avoid passing turn inside opponent's affordable lethal Ultra/Fatality/Astral Range
    }
    if (!keepsTurnOrStrikes && selfGainsGaugeOnEoT) {
      score += 0.38;
    }
    if (isOverdriveTickingSelf && !keepsTurnOrStrikes) {
      score -= 0.55; // Don't waste Overdrive clock on non-striking boosts
    } else if (isOverdriveTickingOpp && !keepsTurnOrStrikes && dist <= oppBand.optimalMax && postDist > oppBand.optimalMax) {
      score += 0.35; // Escaping opponent Overdrive zone bleeds their Overdrive clock
    }
    if (mustStrikeToKeepExceed && !keepsTurnOrStrikes) {
      score -= 1.8;
    }
    return score;
  }

  if (t === 'move' && typeof macro.targetSpace === 'number') {
    const nextDist = Math.abs(macro.targetSpace - opp.pos);
    const moveExcluded = buildExcludedSet();
    const nextReach = liveReach(nextDist, moveExcluded);
    const curCorner = player.pos === 0 || player.pos === 8 ? 1 : 0;
    const nextCorner = macro.targetSpace === 0 || macro.targetSpace === 8 ? 1 : 0;
    const prefersEdge = !!(charDef && charDef.specialsUltrasStatModsIfAtEdge);

    let score = -0.1 - macro.forceCost * 0.4;
    score += (nextReach.count - curReach.count) * 0.48 + (nextReach.initBonus - curReach.initBonus) * 0.85;
    if (curReach.count === 0 && nextReach.count > 0) {
      score += 0.95; // Urgent repositioning when currently holding 0 in-range attacks
    }
    const oppCharDefMove = (globals.CHARACTERS ? globals.CHARACTERS[opp.characterKey] : undefined) as Record<string, any> | undefined;
    // Unified relative positioning & hazard kernel delta (consistent with yield & overdrive)
    const curKernelPos = evaluateRelativePosition(player.pos, opp.pos, player, opp, charDef, oppCharDefMove, {
      oppProfile,
      excludeUids: moveExcluded,
      engine,
    });
    const nextKernelPos = evaluateRelativePosition(macro.targetSpace, opp.pos, player, opp, charDef, oppCharDefMove, {
      oppProfile,
      excludeUids: moveExcluded,
      engine,
      fromPos: player.pos,
      immediateStrike: !!macro.payload.followUpStrike,
    });
    score += 0.35 * (nextKernelPos - curKernelPos);
    if (fatigueClockLead <= -3 && nextDist < dist && nextReach.count > 0 && !isOppLethalAt(nextDist)) {
      score += 0.4; // Behind on fatigue clock: close in to force HP finish
    }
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
    const oppMinesMove = (opp as Record<string, any>).mines as number[] | undefined;
    if (Array.isArray(oppMinesMove) && oppMinesMove.length > 0 && !(macro.payload.followUpStrike && nextReach.maxPow >= opp.life)) {
      const mLo = Math.min(player.pos, macro.targetSpace);
      const mHi = Math.max(player.pos, macro.targetSpace);
      for (let i = 0; i < oppMinesMove.length; i++) {
        const sp = oppMinesMove[i];
        if (sp === macro.targetSpace || (sp > mLo && sp < mHi)) {
          score -= 1.45;
          break;
        }
      }
    }
    const oppGalsiasMove = (opp as Record<string, any>).galsias as Array<{ pos: number; buffed?: boolean }> | undefined;
    if (Array.isArray(oppGalsiasMove) && oppGalsiasMove.length > 0 && !(macro.payload.followUpStrike && nextReach.maxPow >= opp.life)) {
      const mLo = Math.min(player.pos, macro.targetSpace);
      const mHi = Math.max(player.pos, macro.targetSpace);
      for (let i = 0; i < oppGalsiasMove.length; i++) {
        const g = oppGalsiasMove[i];
        if (g.pos === macro.targetSpace || (g.pos > mLo && g.pos < mHi)) {
          score -= g.buffed ? 1.45 : 1.15;
          break;
        }
      }
    }

    const curOppBoost = scoreOpponentBoostCounterplay(opp, dist, false, oppCharDefMove);
    const nextOppBoost = scoreOpponentBoostCounterplay(opp, nextDist, !!macro.payload.followUpStrike, oppCharDefMove);
    score += nextOppBoost - curOppBoost;
    if (charDef && charDef.hasKunai && (macro.forceCost || 0) >= 1 && (Number((player as unknown as Record<string, any>).kunai) || 0) < 6) {
      score += 0.35;
    }

    // Initiative / threat-range discipline: avoid walking into opp optimal band or lethal spike range and passing
    if (macro.payload.followUpStrike) {
      if (nextReach.count > 0) {
        score += 1.25 + Math.min(0.9, nextReach.count * 0.3) + (nextReach.maxPow >= opp.life ? 1.8 : 0);
      } else {
        score -= 2.0;
      }
    } else {
      const curLethal = isOppLethalAt(dist);
      const nextLethal = isOppLethalAt(nextDist);
      if (nextLethal && !curLethal) {
        score -= 2.6;
      } else if (curLethal && !nextLethal) {
        score += 2.2; // Escape opponent's lethal Ultra / Fatality / Astral Range
      } else if (curLethal && nextLethal) {
        score -= 1.1;
      }

      const effOptimalMax = opp.chargedCard ? Math.min(4, oppBand.optimalMax + 1) : oppBand.optimalMax;
      if (!oppProfile.deadzoneByRange[nextDist] && nextDist <= effOptimalMax && (dist > effOptimalMax || oppProfile.deadzoneByRange[dist])) {
        score -= 1.55 + (isOverdriveTickingOpp ? 0.45 : 0);
      } else if ((nextDist > effOptimalMax || oppProfile.deadzoneByRange[nextDist]) && !oppProfile.deadzoneByRange[dist] && dist <= effOptimalMax && curReach.count === 0) {
        score += 0.75 + (isOverdriveTickingOpp ? 0.48 : 0); // Safe spacing reset or step into opponent deadzone
      } else if (isOverdriveTickingOpp && (nextDist > effOptimalMax || oppProfile.deadzoneByRange[nextDist]) && !oppProfile.deadzoneByRange[dist] && dist <= effOptimalMax) {
        score += 0.42; // Disengage to starve opponent's time-limited Overdrive
      }
      if (isOverdriveTickingSelf) {
        if (nextReach.count > 0 && curReach.count === 0) score += 0.45;
        else if (nextReach.count === 0) score -= 0.45;
      }
      if (oppProfile.deadzoneByRange[nextDist] && !oppProfile.deadzoneByRange[dist]) {
        score += 0.45;
      }
      if (
        oppKitMetaQuick &&
        oppKitMetaQuick.freeCriticalMinRange > 0 &&
        opp.exceeded
      ) {
        const minR = oppKitMetaQuick.freeCriticalMinRange;
        if (nextDist >= minR && dist < minR) score -= 0.65;
        else if (nextDist < minR && dist >= minR) score += 0.55;
      }
      if (
        oppKitMetaQuick &&
        oppKitMetaQuick.actionPlanning &&
        oppKitMetaQuick.actionPlanning.closes > 0 &&
        oppKitMetaQuick.actionPlanning.alwaysStrikes
      ) {
        const closeThreat = oppKitMetaQuick.actionPlanning.closes + 1;
        if (nextDist <= closeThreat && dist > closeThreat) score -= 0.55;
      }
      const oppIsR1Brawler = !!(
        oppCharDefMove &&
        ((oppCharDefMove.extraCriticalStatsIfOpponentAtRange1 && opp.gauge.length >= 1) || oppCharDefMove.rangeConditionalStatBonus)
      );
      const selfIsR1Brawler = !!(
        charDef &&
        ((charDef.extraCriticalStatsIfOpponentAtRange1 && gauge >= 1) || charDef.rangeConditionalStatBonus)
      );
      const selfPrefTuple =
        Array.isArray(charDef?.persona?.preferredRanges) && charDef.persona.preferredRanges.length === 2
          ? charDef.persona.preferredRanges
          : null;
      const selfPrefMin = selfPrefTuple ? Number(selfPrefTuple[0]) : 1;
      const selfPrefMax = selfPrefTuple ? Number(selfPrefTuple[1]) : 2;
      const isZonerSelf = selfPrefMin >= 3 || (selfPrefMin >= 2 && selfPrefMax >= 5);
      if (oppIsR1Brawler && dist === 1 && nextDist >= 2 && !selfIsR1Brawler) {
        score += opp.exceeded ? 1.25 : 0.95; // Escape Range-1 brawler even when holding Range-1 Normals
      }
      if (isZonerSelf && dist <= 2 && nextDist >= selfPrefMin && nextReach.count > 0) {
        score += 0.85; // Let zoners reset to preferred range even when Normals reach close
      } else if (isZonerSelf && dist === 1 && nextDist >= 2 && nextReach.count > 0) {
        score += 0.55;
      }
      if (selfIsR1Brawler && dist > 1 && nextDist === 1 && nextReach.count > 0) {
        score += 0.75; // Reward Range-1 brawlers closing into their optimal threat range
      } else if (selfIsR1Brawler && dist > 2 && nextDist < dist && nextDist <= 3 && !isOppLethalAt(nextDist)) {
        score += 0.25; // Help Range-1 brawlers close smoothly toward zoners
      } else if (selfIsR1Brawler && dist === 1 && nextDist > 1) {
        score -= 0.65;
      }
      const isCloseRangeKit = selfIsR1Brawler || (selfPrefMax <= 2 && !isZonerSelf);
      if (isCloseRangeKit && dist >= 4 && !isOppLethalAt(nextDist)) {
        if (nextDist < dist && curReach.count === 0) {
          score += 0.85;
          if (nextReach.count > 0) score += 0.45;
          if (oppGainsGaugeOnEoT) score += 0.35 + 0.30 * oppExceedUrgency;
        } else if (nextDist < dist && curReach.count === 1 && nextReach.count >= curReach.count + 2) {
          score += 0.65;
        } else if (nextDist > dist && curReach.count === 0) {
          score -= 0.60;
        }
      }
      if (player.reshuffleUsed && player.deck.length <= 5 && curReach.count > 0) {
        score -= 0.45;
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
      if (selfGainsGaugeOnEoT) score += 0.38;
      if (mustStrikeToKeepExceed) score -= 1.8;
    }
    if (curReach.maxPow >= opp.life && !macro.payload.followUpStrike) score -= 1.8;
    return score;
  }

  if (t === 'prepare') {
    if (player.reshuffleUsed && player.deck.length <= 3) return -2.5;
    const handVal = player.hand.length <= 3
      ? 0.75
      : player.hand.length >= maxHand
        ? -1.45
        : player.hand.length >= maxHand - 1
          ? -1.05
          : 0.05;
    let score = 0.3 + handVal;
    if (charDef && charDef.usesWhirlwind) {
      score += (player as unknown as Record<string, any>).whirlwindPos == null ? 0.55 : 0.25;
    }
    const effOptimalMax = opp.chargedCard ? Math.min(4, oppBand.optimalMax + 1) : oppBand.optimalMax;
    if (isOppLethalAt(dist)) {
      score -= 2.25;
    } else if (dist > effOptimalMax || oppProfile.deadzoneByRange[dist]) {
      score += 0.45; // Safe neutral Prepare outside threat band or inside opponent deadzone
    } else {
      score -= 0.45;
      if (curReach.count >= 2 && (curReach.maxPow >= 5 || curReach.hasEx)) {
        score -= 0.35; // Avoid stalling when holding strong in-range attacks inside threat range
      }
    }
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
      player.hand.length <= charDef.lowHandThreshold + 1 &&
      curReach.count > 0
    ) {
      score -= player.hand.length <= charDef.lowHandThreshold ? 1.15 : 0.45;
    }
    if (fatigueClockLead >= 3 && player.life >= 12) {
      score -= 0.6; // Winning fatigue race: avoid unnecessary extra draws
    } else if (fatigueClockLead <= -3) {
      score -= 0.5; // Losing fatigue race: passive Prepare accelerates deck-out
    }
    if (selfGainsGaugeOnEoT) score += 0.38;
    if (oppGainsGaugeOnEoT) score -= 0.35 + 0.3 * oppExceedUrgency;
    if (isOverdriveTickingSelf) score -= 0.75;
    else if (isOverdriveTickingOpp && !isOppLethalAt(dist) && (dist > effOptimalMax || oppProfile.deadzoneByRange[dist])) score += 0.45;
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
    const exceedCost = typeof engine.exceedCostFor === 'function' ? engine.exceedCostFor(player) : 2;
    const gaugeCount = typeof engine.gaugeCount === 'function' ? engine.gaugeCount(player) : player.gauge.length;
    const gaugeReadyForCc = player.exceeded || gaugeCount > exceedCost || player.hand.length <= 2;
    let score = hasCcBonus
      ? (player.hand.length >= maxHand && !macro.payload.followUpStrike
          ? -1.15
          : player.hand.length + cnt <= maxHand + 2
            ? (player.hand.length <= 4 ? 0.35 : 0.05)
            : -0.65)
      : (player.hand.length >= maxHand - 1 ? -0.95 - cnt * 0.35 : -0.1 - cnt * 0.25);
    if (!hasCcBonus && usesGauge && !player.exceeded && gaugeCount <= exceedCost && player.hand.length >= 3) {
      score -= 0.75; // Protect pre-Exceed Gauge from non-bonus Change Cards burn
    }
    if (hasCcBonus) {
      score += gaugeReadyForCc ? 1.65 : -0.45;
      // Spending 1 Gauge generates +2 bonus Force (3 total): prefer drawing 3 over wasting bonus Force on 1
      if (cnt >= 3 && player.hand.length + cnt <= maxHand + 2) {
        score += 0.35;
      } else if (cnt === 1) {
        score -= 0.45;
      }
      if (
        gaugeReadyForCc &&
        charDef &&
        typeof charDef.mayStrikeAfterChangeCards === 'function' &&
        charDef.mayStrikeAfterChangeCards(player)
      ) {
        score += macro.payload.followUpStrike ? 1.15 : 0.35;
      }
    }
    if (!macro.payload.followUpStrike) {
      if (isOppLethalAt(dist)) {
        score -= 2.25;
      } else if (!oppProfile.deadzoneByRange[dist] && dist <= oppBand.optimalMax) {
        score -= 0.45;
        if (
          Array.isArray(opp.boostsInPlay) &&
          opp.boostsInPlay.some((e) => !!(e?.card?.boost as Record<string, any> | undefined)?.opponentCannotMove)
        ) {
          score -= 0.45;
        }
      }
      if (fatigueClockLead >= 3 && player.life >= 12) {
        score -= 0.45;
      } else if (fatigueClockLead <= -3) {
        score -= 0.5;
      }
    }
    if (
      !hasCcBonus &&
      !usesGauge &&
      curReach.count === 0 &&
      player.hand.length >= 4 &&
      cnt >= 2 &&
      (!player.reshuffleUsed || player.deck.length >= cnt + 5) &&
      !isOppLethalAt(dist) &&
      !isOverdriveTickingSelf
    ) {
      score += 1.15 + (player.hand.length >= 5 ? 0.35 : 0); // Emergency brick-escape beats drawing more dead bricks with empty Prepare
    }
    if (charDef && charDef.hasKunai && (macro.forceCost || 0) >= 1 && (Number((player as unknown as Record<string, any>).kunai) || 0) < 6) {
      score += 0.35;
    }
    if (!macro.payload.followUpStrike) {
      if (selfGainsGaugeOnEoT) score += 0.38;
      if (oppGainsGaugeOnEoT) score -= 0.25 + 0.25 * oppExceedUrgency;
      if (isOverdriveTickingSelf) score -= 0.65;
    }
    if (curReach.maxPow >= opp.life && !macro.payload.followUpStrike) score -= 2.2;
    if (mustStrikeToKeepExceed && !macro.payload.followUpStrike) score -= 1.8;
    return score;
  }

  if (t === 'reshuffle') {
    if (player.deck.length === 0) return 2.4;
    if (hasAstralInKit(charDef)) {
      if (player.deck.length <= 3) return 1.25 - (isOverdriveTickingSelf ? 0.35 : 0);
      if (
        !player.reshuffleUsed &&
        player.deck.length <= 6 &&
        player.discard.length >= 11 &&
        !isOppLethalAt(dist) &&
        curReach.maxPow < opp.life
      ) {
        const earlyPenalty =
          player.deck.length >= 4 && (countHelpfulOwnBoosts(player, dist) >= 2 || player.gauge.length >= 3)
            ? 0.55
            : 0;
        return 0.85 + (player.deck.length <= 4 ? 0.45 : 0) - earlyPenalty - (isOverdriveTickingSelf ? 0.45 : 0);
      }
    }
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
    } else if (charDef && charDef.action && charDef.action.needsGalsiaAction) {
      const pGalsias = Array.isArray((player as unknown as Record<string, any>).galsias)
        ? ((player as unknown as Record<string, any>).galsias as Array<{ pos: number; buffed?: boolean }>)
        : [];
      const isUpgrade = macro.payload.galsiaAction === 'upgrade';
      if (isUpgrade) {
        const unbuffed = pGalsias.filter((g) => !g.buffed);
        if (unbuffed.length === 0) return -3.0;
        const nearUnbuffed = unbuffed.some((g) => Math.abs(g.pos - opp.pos) <= 1);
        const canDraw = !(player.reshuffleUsed && player.deck.length <= 2);
        score += 0.65
          + (nearUnbuffed ? 0.55 : 0.15)
          + (player.exceeded && unbuffed.length >= 2 ? 0.35 : 0)
          + (canDraw ? (player.hand.length <= 4 ? 0.45 : 0.2) : -1.8);
      } else if (macro.payload.targetSpace != null) {
        const ts = macro.payload.targetSpace;
        const tokDistOpp = Math.abs(ts - opp.pos);
        const between = (ts > player.pos && ts < opp.pos) || (ts < player.pos && ts > opp.pos);
        const alreadyNearOpp = pGalsias.some((g) => Math.abs(g.pos - opp.pos) <= 1);
        score += (pGalsias.length < 2 ? 0.45 : -0.15)
          + (tokDistOpp <= 1 ? (alreadyNearOpp ? 0.25 : 0.75) : tokDistOpp === 2 ? 0.3 : -0.2)
          + (between ? 0.25 : 0)
          + (player.exceeded ? 0.2 : 0);
      }
      if (curReach.maxPow >= opp.life) score -= 2.0;
      if (isOppLethalAt(dist)) score -= 1.25;
      if (mustStrikeToKeepExceed) score -= 1.8;
    } else if (planning) {
      const excluded = buildExcludedSet();
      const resolveSrc = charDef && charDef.action && typeof charDef.action.resolve === 'function' ? String(charDef.action.resolve) : '';
      const isAdvanceAction = resolveSrc.includes('advanceSelf');
      const isPullAction = resolveSrc.includes('pushToward') || resolveSrc.includes('pullTowardWithoutPassing');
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
            score += scoreOpponentBoostCounterplay(opp, postDist, true, oppCharDefQuick);
          }
        } else {
          score -= 0.75;
          if (postDist <= oppBand.optimalMax && dist > oppBand.optimalMax) score -= 1.2;
          if (curReach.count > 0) score -= 0.5;
        }
      } else if (planning.closes) {
        const oppMoveImmune = opp.boostsInPlay.some((b) => !!(b && b.card && b.card.boost && b.card.boost.movementImmune));
        const engAny = engine as Record<string, any>;
        let postDist = Math.max(1, dist - planning.closes);
        if (isAdvanceAction) {
          postDist = typeof engAny.simulateAdvance === 'function'
            ? Math.abs(engAny.simulateAdvance(player.pos, opp.pos, planning.closes, player).pos - opp.pos)
            : (dist <= planning.closes ? (dist === 1 && planning.closes >= 2 ? 2 : 1) : Math.max(1, dist - planning.closes));
        } else if (isPullAction) {
          if (oppMoveImmune) {
            postDist = dist;
          } else if (player.exceeded && resolveSrc.includes('pushToward')) {
            const stepToward = opp.pos > player.pos ? -1 : 1;
            let oPos = opp.pos;
            for (let s = 0; s < planning.closes; s++) {
              let next = oPos + stepToward;
              if (next === player.pos) next += stepToward;
              if (next < 0 || next > 8) break;
              oPos = next;
            }
            postDist = Math.abs(player.pos - oPos);
          } else {
            postDist = Math.max(1, dist - planning.closes);
          }
        }
        const postReach = liveReach(postDist, excluded);
        const willStrike = !!(planning.alwaysStrikes || (planning.mayStrike && player.exceeded && macro.payload.followUpStrike));
        if (willStrike) {
          if (postReach.count === 0) {
            score -= 1.8; // Avoid diving/spending Force into a whiff-Strike
          } else {
            score += 0.65 + Math.min(1.0, postReach.count * 0.35);
            if (curReach.count === 0) score += 0.85;
            if (planning.draws) score += player.hand.length <= 4 ? 0.45 : 0.15;
            const actPow = Number(planning.exceededPowBonus || (charDef && charDef.actionStrikePowBonus) || 0);
            if (player.exceeded && actPow > 0) {
              score += 0.35 * actPow;
              if (postReach.maxPow + actPow >= opp.life) score += 1.4;
            }
            if (postReach.maxPow >= opp.life) score += 1.6;
            score += scoreOpponentBoostCounterplay(opp, postDist, true, oppCharDefQuick);
          }
        } else {
          // Non-striking Close (+ Draw) action (e.g., Innate Close 1 + Draw 1, or Exceeded Close 1 + Draw 1 without Strike)
          if (player.reshuffleUsed && player.deck.length <= (planning.draws || 0) + 2) {
            score -= 2.4;
          } else if (curReach.maxPow >= opp.life || (planning.mayStrike && player.exceeded && postReach.maxPow >= opp.life)) {
            score -= 1.9; // Do not forfeit lethal Strike
          } else {
            if (planning.draws) score += player.hand.length <= 4 ? 0.55 : 0.15;
            score += (postReach.count - curReach.count) * 0.38;
            if (curReach.count === 0 && postDist < dist) score += 0.45;
            if (isOppLethalAt(postDist)) score -= 1.75;
            else if (postDist <= oppBand.optimalMax && dist > oppBand.optimalMax && postReach.count === 0) score -= 0.75;
            if (planning.mayStrike && player.exceeded && postReach.count > 0) score -= 0.45;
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
          else if (planning.alwaysStrikes) score += scoreOpponentBoostCounterplay(opp, dist, true, oppCharDefQuick);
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
          score += scoreOpponentBoostCounterplay(opp, postDist, true, oppCharDefQuick);
        } else {
          score -= 2.0;
        }
      } else if (planning.chargesCard) {
        if (player.chargedCard || player.hand.length === 0) {
          return -3.0;
        }
        score += 0.95 + (curReach.count === 0 ? 0.55 : 0) + (player.exceeded ? 0.35 : 0);
        if (curReach.maxPow >= opp.life) score -= 0.9;
        if (isOppLethalAt(dist)) score -= 1.6;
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
          - (dist <= oppBand.optimalMax && player.life <= 10 ? 0.55 : 0)
          - (isOppLethalAt(dist) ? 1.6 : 0);
      } else if (planning.moveAmount > 0 && charDef && charDef.action && charDef.action.needsDirection) {
        const effDraws = (Number(planning.draws) || 0) + (player.exceeded ? (Number(planning.exceededDraws) || 0) : 0);
        if (player.reshuffleUsed && effDraws > 0 && player.deck.length <= effDraws + 2) {
          score -= 2.4;
        } else {
          const oppMoveImmune = opp.boostsInPlay.some((b) => !!(b && b.card && b.card.boost && b.card.boost.movementImmune));
          const dir = String(macro.payload.direction || 'retreat');
          const moveAmt = Number(planning.moveAmount) || 1;
          const postDist = oppMoveImmune
            ? dist
            : dir === 'advance'
              ? Math.max(1, dist - moveAmt)
              : Math.min(8, dist + moveAmt);
          const postReach = liveReach(postDist, excluded);
          if (effDraws > 0) {
            score += player.hand.length <= 4 ? 0.45 : player.hand.length < maxHand ? 0.2 : -0.15;
          }
          score += (postReach.count - curReach.count) * 0.35;
          if (planning.wantsOutOfRange && postDist > oppBand.optimalMax && dist <= oppBand.optimalMax) {
            score += 0.55;
          }
          if (Array.isArray(player.boostsInPlay) && player.boostsInPlay.length > 0) {
            for (let i = 0; i < player.boostsInPlay.length; i++) {
              const b = player.boostsInPlay[i] && player.boostsInPlay[i].card && (player.boostsInPlay[i].card.boost as Record<string, any> | undefined);
              if (b && typeof b.onEndOfStrike === 'function' && typeof b.onEndOfStrikeMaxRange === 'number') {
                const minR = typeof b.onEndOfStrikeMinRange === 'number' ? b.onEndOfStrikeMinRange : 1;
                const maxR = b.onEndOfStrikeMaxRange;
                const wasIn = dist >= minR && dist <= maxR;
                const nowIn = postDist >= minR && postDist <= maxR;
                if (nowIn && !wasIn) score += 0.45;
                else if (!nowIn && wasIn) score -= 0.35;
              }
            }
          }
          if (curReach.maxPow >= opp.life) score -= 1.8;
        }
      } else if (planning.draws > 0) {
        if (planning.needsDeck && player.deck.length === 0) return -3.0;
        if (player.reshuffleUsed && player.deck.length <= planning.draws + 2) {
          score -= 2.4;
        } else if (player.hand.length >= maxHand) {
          score -= 0.95;
        } else {
          const thinBonus = planning.wantsThinHand
            ? (player.hand.length <= 3 ? 0.95 : player.hand.length <= 5 ? 0.65 : player.hand.length === 6 ? 0.15 : -0.35)
            : 0.25 * planning.draws;
          score += thinBonus + (curReach.count === 0 ? 0.65 : !curReach.hasEx ? 0.3 : 0);
          if (isOppLethalAt(dist)) score -= 1.85;
          if (curReach.maxPow >= opp.life) score -= 2.0;
        }
      } else if (planning.alwaysStrikes && planning.needsDeck) {
        if (player.deck.length === 0 || (player.reshuffleUsed && player.deck.length <= 2)) {
          return -2.5;
        }
        if (curReach.count === 0) {
          return -2.0;
        }
        const helpfulActionBoosts = countHelpfulOwnBoosts(player, dist);
        const freeBoostBonus = !player.reshuffleUsed && player.deck.length >= 6 && helpfulActionBoosts < 2 ? 0.45 : 0;
        const deckCaution = player.reshuffleUsed && player.deck.length <= 4 ? 0.15 : (player.exceeded ? 0.65 : 0.4);
        score =
          1.25 +
          freeBoostBonus +
          Math.min(1.6, curReach.count * 0.4) +
          (curReach.hasEx ? 0.9 : 0) +
          curReach.initBonus +
          (curReach.maxPow >= opp.life ? 2.8 : 0) +
          (helpfulActionBoosts > 0 ? 0.85 : 0) +
          deckCaution -
          macro.forceCost * 0.4;
        if (curReach.maxPow < opp.life) {
          const hostileDebuffPen = getHostileSelfDebuffPenalty(player, dist);
          if (hostileDebuffPen < 0) score += Math.max(-0.95, hostileDebuffPen * 0.85);
          score += scoreOpponentBoostCounterplay(opp, dist, true, oppCharDefQuick);
        }
      } else if (planning.alwaysStrikes && curReach.count === 0) {
        score -= 1.5;
      } else if (planning.alwaysStrikes) {
        score += scoreOpponentBoostCounterplay(opp, dist, true, oppCharDefQuick);
      }
      if (mustStrikeToKeepExceed && !(planning.alwaysStrikes || (planning.mayStrike && player.exceeded && macro.payload.followUpStrike))) score -= 1.8;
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

  if (t === 'discard_opp_boost') {
    const targetEntry = [...opp.boostsInPlay, ...player.boostsInPlay].find(
      (b) =>
        b &&
        b.card &&
        (b as Record<string, any>).ownerId !== player.id &&
        (b.card.uid === macro.payload.boostUid || b.card.key === macro.payload.cardKey),
    );
    if (!targetEntry || !targetEntry.card) return -2.5;
    const removedVal = Math.max(0.4, scoreContinuousBoostCard(targetEntry.card, dist));
    let sc = removedVal * 1.45 - macro.forceCost * 0.35 + (player.hand.length >= 4 ? 0.45 : 0);
    if (curReach.count === 0) sc += 0.35; // Out of range: good time to strip opponent's EX continuous boost
    if (curReach.maxPow >= opp.life) sc -= 2.2; // Don't pass lethal Strike
    if (isOppLethalAt(dist)) sc -= 1.25;
    if (mustStrikeToKeepExceed) sc -= 1.8;
    return sc;
  }

  return 0;
}
