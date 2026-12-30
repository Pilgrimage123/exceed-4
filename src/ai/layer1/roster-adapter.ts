/**
 * Exceed Fighting System — Layer 1: Repository Roster & Public-State Adapter
 *
 * Bridges the repository's game/cards.js CHARACTERS/NORMALS/GG_NORMALS definitions
 * and game/ai.js `publicInfoOf()` snapshots into strongly-typed Layer 1 structures,
 * preserving the strict no-cheating invariant (never reading opponent.hand).
 */

import { BayesianUpdater } from './bayesian-updater.ts';
import { BeliefState } from './belief-state.ts';
import { CompiledBeliefModel } from './probability-engine.ts';
import { BoardState, CardDescriptor, CardPool, CardType, ObservedAction, parseBeforeMoveSpec } from './types.ts';

/** Raw card shape matching game/cards.js entries. */
export interface RawExceedCardDef {
  readonly key: string;
  readonly name: string;
  readonly type: 'normal' | 'special' | 'ultra' | 'unique' | 'fatality';
  readonly range: readonly [number, number] | null;
  readonly pow?: number;
  readonly spd?: number;
  readonly arm?: number;
  readonly grd?: number;
  readonly gaugeCost?: number;
  readonly copies?: number;
  readonly alwaysMiss?: boolean;
  readonly isAstral?: boolean;
  readonly isFatality?: boolean;
  readonly fatalityThreshold?: number;
  readonly text?: string;
  readonly hooks?: {
    readonly rangeMaxBonusIfInitiating?: number;
  };
  readonly boost?: {
    readonly cancelable?: boolean;
    readonly gaugeBattery?: boolean | string;
    readonly addToGaugeAfter?: boolean;
    readonly expireToGaugeAtStartOfNextTurn?: boolean;
    readonly expireToGaugeAfterTurns?: number;
    readonly toGaugeIfHitThisStrike?: boolean;
    readonly toGaugeIfWasHitThisStrike?: boolean;
    readonly toGaugeAfterStrike?: boolean;
    readonly toGaugeInstead?: boolean;
    readonly statMods?: {
      readonly pow?: number;
      readonly spd?: number;
      readonly arm?: number;
      readonly grd?: number;
    };
    readonly rangeImmuneRanges?: readonly number[];
  };
}

/** Raw character shape matching game/cards.js CHARACTERS[key]. */
export interface RawExceedCharacterDef {
  readonly key: string;
  readonly name: string;
  readonly specials: readonly RawExceedCardDef[];
  readonly normals?: readonly RawExceedCardDef[];
  readonly isStreetFighter?: boolean;
  readonly specialsRangeFromEddie?: boolean;
  readonly overdrive?: unknown;
  readonly wildSwingDeckPurge?: boolean;
  readonly exceedCost?: number;
}

/**
 * Public-only opponent snapshot matching game/ai.js `publicInfoOf(player)`
 * extended with public sealed / overdrive / revealedStrike / deck-order metadata.
 */
export interface EnginePublicSnapshot {
  readonly id?: string;
  readonly characterKey: string;
  readonly handCount: number;
  readonly deckCount: number;
  readonly discardKeys: readonly string[];
  readonly gaugeKeys: readonly string[];
  readonly boostKeys: readonly string[];
  readonly boostEntries?: readonly { readonly key: string; readonly ownerId?: string }[] | null;
  readonly sealedKeys?: readonly string[];
  readonly overdriveKeys?: readonly string[];
  readonly fuhaKeys?: readonly string[];
  readonly hasChargedCard?: boolean;
  readonly revealedStrike?: readonly string[];
  readonly reshuffleUsed?: boolean;
  readonly exceeded?: boolean;
  readonly deusSummoned?: boolean;
  readonly astralInPlayOrHand?: boolean;
  readonly astralPending?: boolean;
  readonly astralState?: 'none' | 'out_of_play' | 'pending' | 'in_hand' | 'public';
  readonly fatalityState?: 'none' | 'set_aside' | 'in_hand' | 'removed';
  readonly removedKeys?: readonly string[];
  readonly revealedHand?: {
    readonly keys: readonly string[];
    readonly handCount: number;
    readonly deckCount: number;
    readonly discardCount: number;
    readonly gaugeCount: number;
    readonly boostsCount: number;
    readonly overdriveCount?: number;
    readonly sealedCount?: number;
    readonly fuhaCount?: number;
  } | null;
  readonly knownDeckTop?: readonly string[];
  readonly knownDeckBottom?: readonly string[];
  readonly excludedHandKeys?: readonly string[];
  readonly observations?: readonly Record<string, any>[] | null;
}

function toCardDescriptorWithoutIndex(
  raw: RawExceedCardDef,
  defaultCopies: number,
): Omit<CardDescriptor, 'index'> {
  const isAstral = !!raw.isAstral;
  const isFatality = !!(raw.isFatality || raw.type === 'fatality');
  const initialDeckCopies = (isAstral || isFatality) ? 0 : raw.copies == null ? defaultCopies : raw.copies;
  // Track Astral Heat / MK Fatality (1 copy starting outOfPlay) and 0-copy summoned cards (1 copy outOfPlay)
  const totalCopies = (isAstral || isFatality) ? 1 : initialDeckCopies === 0 ? 1 : initialDeckCopies;
  const type: CardType = raw.type;
  const forceValue: 0 | 1 | 2 = isFatality ? 0 : (raw.type === 'ultra' ? 2 : 1);
  const isDefensive =
    !!raw.alwaysMiss ||
    raw.key === 'block' ||
    raw.key === 'gg_block' ||
    raw.key === 'focus' ||
    raw.key === 'gg_focus' ||
    (raw.arm ?? 0) >= 2;

  const b = raw.boost;
  const boostCancelable = !!b?.cancelable;
  const boostGaugeBattery = !!(
    b &&
    (b.gaugeBattery ||
      b.addToGaugeAfter ||
      b.expireToGaugeAtStartOfNextTurn ||
      b.expireToGaugeAfterTurns ||
      b.toGaugeIfHitThisStrike ||
      b.toGaugeIfWasHitThisStrike ||
      b.toGaugeAfterStrike ||
      b.toGaugeInstead)
  );
  const boostIsDefensiveTrap = !!(
    b &&
    ((b.statMods?.grd ?? 0) >= 2 ||
      (b.statMods?.arm ?? 0) >= 2 ||
      (b.rangeImmuneRanges && b.rangeImmuneRanges.length > 0))
  );

  return {
    key: raw.key,
    name: raw.name,
    type,
    initialDeckCopies,
    totalCopies,
    range: raw.range ? ([raw.range[0], raw.range[1]] as const) : null,
    pow: raw.pow ?? 0,
    spd: raw.spd ?? 0,
    arm: raw.arm ?? 0,
    grd: raw.grd ?? 0,
    gaugeCost: raw.gaugeCost ?? 0,
    forceValue,
    alwaysMiss: !!raw.alwaysMiss,
    isAstral,
    isFatality,
    fatalityThreshold: raw.fatalityThreshold,
    isDefensive,
    beforeMove: (() => {
      const hooksAny = raw.hooks as Record<string, any> | undefined;
      const bgs = hooksAny && hooksAny.beforeGaugeSpend;
      if (bgs && Number(bgs.max) > 0) {
        const eff = String(bgs.effect || 'pull').toLowerCase();
        const maxSpend = Math.max(1, Number(bgs.max));
        const perGauge = Math.max(1, Number(bgs.perGauge) || 1);
        return {
          kind: (eff === 'advance' ? 'advance' : 'close') as 'advance' | 'close',
          amount: maxSpend * perGauge,
          upTo: true,
          minGaugeExtra: 1,
          perGaugeSpendMax: maxSpend,
          perGaugeAmount: perGauge,
        };
      }
      const bim = hooksAny && hooksAny.beforeInteractiveMove;
      if (!bim) return parseBeforeMoveSpec(raw.text);
      if (bim.kind === 'teleport') {
        return { kind: 'teleport' as const, amount: Number(bim.maxDist) || 3, upTo: true };
      }
      if (bim.kind === 'move_adjacent') {
        return { kind: 'adjacent' as const, amount: 8, upTo: true };
      }
      if (bim.kind === 'advance_or_retreat') {
        return { kind: 'advance_retreat' as const, amount: Number(bim.amount) || 2, upTo: false };
      }
      if (bim.kind === 'push_or_pull') {
        return { kind: 'push_or_pull' as const, amount: Number(bim.amount) || 2, upTo: false };
      }
      if (bim.kind === 'retreat' || bim.kind === 'self_retreat') {
        const minAmt = Number(bim.min) || 0;
        const maxAmt = Number(bim.max) || 2;
        return { kind: 'retreat' as const, amount: maxAmt, minAmount: minAmt, upTo: minAmt === 0 };
      }
      if (bim.kind === 'advance' || bim.kind === 'self_advance') {
        const minAmt = Number(bim.min) || 0;
        const maxAmt = Number(bim.max) || 2;
        return { kind: 'advance' as const, amount: maxAmt, minAmount: minAmt, upTo: minAmt === 0 };
      }
      return parseBeforeMoveSpec(raw.text);
    })(),
    ...(() => {
      if (typeof raw.text !== 'string') return {};
      const m = /Before:\s*([^\n]+)/i.exec(raw.text);
      if (!m) return {};
      const clause = m[1];
      if (!/^(?!\s*You\s+may\b)\s*Advance\s+as\s+far\s+as\s+possible/i.test(clause)) return {};
      const tc = clause.match(/then\s+Close\s+(\d+)/i);
      const thenClose = tc ? parseInt(tc[1], 10) : 0;
      return {
        beforeMoveAsFar: true,
        ...(thenClose > 0 ? { beforeMoveThenClose: thenClose } : {}),
      };
    })(),
    criticalBeforeMove: (() => {
      const critText = (raw as Record<string, any>).criticalText;
      const critObj = (raw as Record<string, any>).critical;
      if (!critObj || typeof critObj.before !== 'function' || typeof critText !== 'string') return null;
      return parseBeforeMoveSpec(critText);
    })(),
    criticalRangeMinBonus: Number((raw as Record<string, any>).critical?.rangeMinBonus) || 0,
    criticalRangeMaxBonus: Number((raw as Record<string, any>).critical?.rangeMaxBonus) || 0,
    kunaiRangeMaxPer: Number((raw.hooks as Record<string, any> | undefined)?.beforeOptionalKunaiSpend?.rangeMaxPer) || 0,
    kunaiRangeSpendMax: Number((raw.hooks as Record<string, any> | undefined)?.beforeOptionalKunaiSpend?.max) || 0,
    rangeMaxBonusIfInitiating: raw.hooks?.rangeMaxBonusIfInitiating ?? 0,
    fuhaRangeMaxBonus: Number((raw as Record<string, any>).fuha?.rangeMaxBonus) || 0,
    rangeIncludeIfSideSwapped: !!(raw as Record<string, any>).rangeIncludeIfSideSwapped,
    ...(Array.isArray((raw as Record<string, any>).rangeExclude) && (raw as Record<string, any>).rangeExclude.length > 0
      ? { rangeExclude: [...((raw as Record<string, any>).rangeExclude as number[])] }
      : {}),
    missOnSideSwap: !!((raw.hooks as Record<string, any> | undefined)?.selfCannotHitIfSideSwap || (typeof raw.text === 'string' && /(?:moved|advanced)\s+past[^.\n]*does\s+not\s+hit/i.test(raw.text))),
    freeIfEmptyHand: !!(raw as Record<string, any>).freeIfEmptyHand,
    movesEddieToSelf: !!(
      (raw.hooks && typeof (raw.hooks as Record<string, any>).before === 'function' && /placeEddie/.test(String((raw.hooks as Record<string, any>).before))) ||
      (typeof raw.text === 'string' && /place\s+Eddie\s+in\s+your\s+space/i.test(raw.text))
    ),
    noHitWithoutContinuousBoost: !!(raw as Record<string, any>).noHitWithoutContinuousBoost,
    beforeOptionalDiscardOwnBoost: !!(raw.hooks && (raw.hooks as Record<string, any>).beforeOptionalDiscardOwnBoost),
    ...(() => {
      const fn = (raw.hooks as Record<string, any> | undefined)?.dynamicRangeMaxBonus;
      if (typeof fn !== 'function') return {};
      const out: {
        dynamicRangeMaxPerBoost?: number;
        dynamicRangeMaxIfAnyBoost?: number;
        dynamicRangeMaxIfExceeded?: number;
      } = {};
      try {
        const b0 = Number(fn({ exceeded: false, boostsInPlay: [] }, {}, null, true)) || 0;
        const b1 = Number(fn({ exceeded: false, boostsInPlay: [{}] }, {}, null, true)) || 0;
        const b2 = Number(fn({ exceeded: false, boostsInPlay: [{}, {}] }, {}, null, true)) || 0;
        const be = Number(fn({ exceeded: true, boostsInPlay: [] }, {}, null, true)) || 0;
        if (b2 > b1 && b1 > 0) out.dynamicRangeMaxPerBoost = b2 - b1;
        else if (b1 > 0 && b2 === b1) out.dynamicRangeMaxIfAnyBoost = b1;
        if (be > b0) out.dynamicRangeMaxIfExceeded = be - b0;
      } catch {
        // ignore hooks that need full engine context
      }
      return out;
    })(),
    boostCancelable,
    boostGaugeBattery,
    boostIsDefensiveTrap,
    hasAdvantageOnHit: (() => {
      const txt = typeof raw.text === 'string' ? raw.text : '';
      return /\bAdvantage\b/i.test(txt);
    })(),
    hasIgnoreGuardOrArmor: (() => {
      const rawAny = raw as Record<string, any>;
      const txt = typeof raw.text === 'string' ? raw.text : '';
      const hooksAny = raw.hooks as Record<string, any> | undefined;
      return !!(
        rawAny.ignoreGuard ||
        rawAny.ignoreArmor ||
        rawAny.stunImmune ||
        (Array.isArray(hooksAny?.rangeImmuneRanges) && hooksAny.rangeImmuneRanges.length > 0) ||
        /Ignore\s+(?:Guard|Armor)|cannot\s+be\s+Stunned|immune\s+to\b/i.test(txt)
      );
    })(),
    hasSetupOrStatusEffect: (() => {
      const rawAny = raw as Record<string, any>;
      const txt = typeof raw.text === 'string' ? raw.text : '';
      const hooksAny = raw.hooks as Record<string, any> | undefined;
      return !!(
        rawAny.fuha ||
        hooksAny?.beforeOptionalKunaiSpend ||
        hooksAny?.selfBoostAndSustainAfterHit ||
        typeof hooksAny?.onOpponentMiss === 'function' ||
        /Poison|Cloud|Eddie|Whirlwind|Kunai|Fuha|Draw\s+\d|return\s+this\s+card\s+to\s+(?:the\s+top|your\s+hand)|discards?\s+\d|Move\s+opponent|Push\s+\d|Pull\s+\d|Add\s+this\s+to\s+your\s+Gauge|Boost\s+this|loses?\s+\d+\s+Life|top\s+card\s+of\s+your\s+deck\s+to\s+your\s+Gauge/i.test(
          txt,
        )
      );
    })(),
    isRangeShiftedNormal: (() => {
      if (type !== 'normal' || !raw.range) return false;
      return raw.range[1] >= 4 || raw.range[0] >= 3;
    })(),
  };
}

/**
 * Constructs a `CardPool` from raw `game/cards.js` character + default normals definitions.
 * Mirrors `engine.js`'s `buildDeck(characterKey)` exactly across all 41 fighters:
 *  - Selects `charDef.normals || defaultNormals` (2 copies each)
 *  - Honors arbitrary `c.copies` (0, 2, 3, 4)
 *  - Tracks Season 5 `isAstral` cards starting in `outOfPlay`
 */
export function buildCardPoolFromRawData(
  charDef: RawExceedCharacterDef,
  defaultNormals: readonly RawExceedCardDef[],
): CardPool {
  const normalsPool = charDef.normals ?? defaultNormals;
  const cards: Omit<CardDescriptor, 'index'>[] = [];

  for (const c of normalsPool) {
    cards.push(toCardDescriptorWithoutIndex(c, 2));
  }
  for (const c of charDef.specials) {
    cards.push(toCardDescriptorWithoutIndex(c, 2));
  }

  const charAny = charDef as Record<string, any>;
  let exceedAttackRangeBonus = 0;
  let exceedAttackRangeBonusIfAnyBoost = 0;
  let exceedAttackRangeBonusPerBoost = 0;
  if (typeof charAny.attackRangeBonus === 'function') {
    try {
      const b0 = Number(charAny.attackRangeBonus({ exceeded: true, boostsInPlay: [] }, { type: 'special' })) || 0;
      const b1 = Number(charAny.attackRangeBonus({ exceeded: true, boostsInPlay: [{}] }, { type: 'special' })) || 0;
      const b2 = Number(charAny.attackRangeBonus({ exceeded: true, boostsInPlay: [{}, {}] }, { type: 'special' })) || 0;
      exceedAttackRangeBonus = b0;
      if (b2 > b1 && b1 > b0) {
        exceedAttackRangeBonusPerBoost = b2 - b1;
        if (b1 - b0 > exceedAttackRangeBonusPerBoost) {
          exceedAttackRangeBonusIfAnyBoost = (b1 - b0) - exceedAttackRangeBonusPerBoost;
        }
      } else if (b1 > b0 && b2 === b1) {
        exceedAttackRangeBonusIfAnyBoost = b1 - b0;
      }
    } catch {
      exceedAttackRangeBonus = 0;
    }
  }
  let normalsRangeMinBonus = 0;
  if (typeof charAny.normalsRangeMinBonus === 'function') {
    try {
      normalsRangeMinBonus = Number(charAny.normalsRangeMinBonus({ exceeded: false, boostsInPlay: [] })) || 0;
    } catch {
      normalsRangeMinBonus = 0;
    }
  }
  let normalsRangeBonus = 0;
  if (typeof charAny.normalsRangeBonus === 'function') {
    try {
      normalsRangeBonus = Number(charAny.normalsRangeBonus({ exceeded: false, boostsInPlay: [] })) || 0;
    } catch {
      normalsRangeBonus = 0;
    }
  }
  let exceedInitiatingBeforeAdvance = 0;
  if (typeof charAny.attackBeforeHook === 'function') {
    let adv = 0;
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
      charAny.attackBeforeHook(
        { engine: dummyEngine, attacker: { id: 'p1', pos: 0, exceeded: true, strikeState: {}, boostsInPlay: [] }, defender: { id: 'p2', pos: 8, exceeded: false, strikeState: {}, boostsInPlay: [] }, attStats: {}, defStats: {} },
        { initiator: true, fromWildSwing: false },
      );
      exceedInitiatingBeforeAdvance = adv;
    } catch {
      exceedInitiatingBeforeAdvance = 0;
    }
  }

  const hasNormalsRangeMod =
    typeof charAny.normalsRangeBonus === 'function' ||
    typeof charAny.normalsRangeMinBonus === 'function' ||
    Array.isArray(charDef.normals);

  let innateSelfMoveCap: { threshold: number; instead: number } | null = null;
  let exceededSelfMoveCap: { threshold: number; instead: number } | null = null;
  if (typeof charAny.selfMoveCap === 'function') {
    try {
      const c0 = charAny.selfMoveCap({ exceeded: false });
      if (c0 && typeof c0.threshold === 'number' && typeof c0.instead === 'number') {
        innateSelfMoveCap = { threshold: c0.threshold, instead: c0.instead };
      }
      const c1 = charAny.selfMoveCap({ exceeded: true });
      if (c1 && typeof c1.threshold === 'number' && typeof c1.instead === 'number') {
        exceededSelfMoveCap = { threshold: c1.threshold, instead: c1.instead };
      }
    } catch {
      innateSelfMoveCap = null;
      exceededSelfMoveCap = null;
    }
  }

  return new CardPool({
    characterKey: charDef.key,
    characterName: charDef.name,
    cards,
    specialsRangeFromEddie: !!charDef.specialsRangeFromEddie,
    usesWhirlwind: !!charAny.usesWhirlwind,
    usesOverdrive: !!charDef.overdrive,
    usesCritical: !!charDef.isStreetFighter,
    wildSwingDeckPurge: !!charDef.wildSwingDeckPurge,
    gaugeCostsFreeWhenExceeded: typeof charAny.gaugeCostsFree === 'function',
    sideSwapRangeInclude: !!charAny.sideSwapRangeInclude,
    exceedAttackRangeBonus,
    exceedAttackRangeBonusIfAnyBoost,
    exceedAttackRangeBonusPerBoost,
    exceedInitiatingBeforeAdvance,
    beforeOptionalForceSpendForPull: Number(charAny.beforeOptionalForceSpendForPull) || 0,
    freeCriticalMinRange: Number(charAny.freeCriticalMinRange) || 0,
    normalsRangeMinBonus,
    normalsRangeBonus,
    innateSelfMoveCap,
    exceededSelfMoveCap,
    exceedCost: charDef.exceedCost ?? 3,
    hasNormalsRangeMod,
  });
}

/**
 * Extracts public boost keys belonging to `snapshot`'s owner (excluding cross-owner boosts
 * attached to `snapshot` by the opponent, and including `extraOwnPublicBoostKeys` attached
 * by `snapshot`'s owner onto the opponent).
 */
export function extractOwnPublicBoostKeys(
  snapshot: EnginePublicSnapshot,
  pool: CardPool,
  extraOwnPublicBoostKeys?: readonly string[],
): string[] {
  const keys: string[] = [];
  if (Array.isArray(snapshot.boostEntries) && snapshot.boostEntries.length > 0) {
    for (const be of snapshot.boostEntries) {
      if (!be || !be.key || !pool.hasKey(be.key)) continue;
      if (be.ownerId && snapshot.id && be.ownerId !== snapshot.id) continue;
      keys.push(be.key);
    }
  } else {
    for (const k of snapshot.boostKeys || []) {
      if (pool.hasKey(k)) keys.push(k);
    }
  }
  for (const k of extraOwnPublicBoostKeys || []) {
    if (pool.hasKey(k)) keys.push(k);
  }
  return keys;
}

/**
 * Extracts boost keys currently attached to `infoSet.actor` that belong to `infoSet.opponent`'s card pool
 * (e.g., `targetPlayer: 'opponent'` continuous boosts such as Faust's Snip, Snip, Snip).
 */
export function extractExtraOppBoostKeys(
  infoSet: {
    readonly actor: {
      readonly id?: string;
      readonly characterKey: string;
      readonly boostKeys?: readonly string[];
      readonly boostEntries?: readonly { readonly key: string; readonly ownerId?: string }[] | null;
    };
    readonly opponent?: { readonly id?: string };
  },
  oppPool: CardPool,
  globals?: {
    readonly CHARACTERS: Record<string, RawExceedCharacterDef>;
    readonly NORMALS: readonly RawExceedCardDef[];
  },
): string[] {
  const extraOppBoostKeys: string[] = [];
  const actor = infoSet.actor;
  if (Array.isArray(actor.boostEntries) && actor.boostEntries.length > 0) {
    for (const be of actor.boostEntries) {
      if (!be || !be.key || !oppPool.hasKey(be.key)) continue;
      if (be.ownerId && actor.id && be.ownerId !== actor.id) {
        extraOppBoostKeys.push(be.key);
      } else if (be.ownerId && !actor.id && infoSet.opponent?.id && be.ownerId === infoSet.opponent.id) {
        extraOppBoostKeys.push(be.key);
      }
    }
  } else if (Array.isArray(actor.boostKeys) && actor.boostKeys.length > 0 && globals) {
    const actorChar = globals.CHARACTERS[actor.characterKey];
    const actorPool = actorChar ? buildCardPoolFromRawData(actorChar, globals.NORMALS) : null;
    for (const k of actor.boostKeys) {
      if (oppPool.hasKey(k) && (!actorPool || !actorPool.hasKey(k))) {
        extraOppBoostKeys.push(k);
      }
    }
  }
  return extraOppBoostKeys;
}

/**
 * Reconstructs an exact, invariant-verified `BeliefState` from a public-only engine snapshot.
 */
export function createBeliefStateFromPublicSnapshot(
  pool: CardPool,
  snapshot: EnginePublicSnapshot,
  extraOwnPublicBoostKeys?: readonly string[],
): BeliefState {
  const state = new BeliefState(pool, {
    openingHandSize: 0,
    validateInvariants: false,
  });

  // Reset outOfPlay and compute from known zone presence
  state.outOfPlay.fill(0);

  const addKeys = (zone: Uint8Array, keys: readonly string[] | undefined) => {
    if (!keys) return;
    for (const k of keys) {
      if (!pool.hasKey(k)) {
        throw new Error(`Unknown card key "${k}" for fighter "${pool.characterKey}" in public snapshot`);
      }
      zone[pool.indexOf(k)]++;
    }
  };

  addKeys(state.discard, snapshot.discardKeys);
  addKeys(state.gauge, snapshot.gaugeKeys);
  const ownBoostKeys = extractOwnPublicBoostKeys(snapshot, pool, extraOwnPublicBoostKeys);
  let ownBoostCount = 0;
  for (const k of ownBoostKeys) {
    state.boostsInPlay[pool.indexOf(k)]++;
    ownBoostCount++;
  }
  addKeys(state.sealed, snapshot.sealedKeys);
  addKeys(state.sealed, snapshot.fuhaKeys);
  addKeys(state.overdrive, snapshot.overdriveKeys);
  addKeys(state.revealedStrike, snapshot.revealedStrike);

  const astralInHandOrPlay = !!snapshot.astralInPlayOrHand || snapshot.astralState === 'in_hand' || snapshot.astralState === 'public';
  const fatalityInHand = snapshot.fatalityState === 'in_hand';

  // Account for out-of-play cards (Astral Heat / MK Fatality / 0-copy summoned cards) unless already visible or in play
  const chargedHiddenCount = snapshot.hasChargedCard ? 1 : 0;
  const totalZoneCards =
    snapshot.handCount +
    chargedHiddenCount +
    snapshot.deckCount +
    snapshot.discardKeys.length +
    snapshot.gaugeKeys.length +
    ownBoostCount +
    (snapshot.sealedKeys ? snapshot.sealedKeys.length : 0) +
    (snapshot.fuhaKeys ? snapshot.fuhaKeys.length : 0) +
    (snapshot.overdriveKeys ? snapshot.overdriveKeys.length : 0) +
    (snapshot.revealedStrike ? snapshot.revealedStrike.length : 0);

  for (let i = 0; i < pool.size; i++) {
    const desc = pool.cards[i];
    const oopDefault = desc.totalCopies - desc.initialDeckCopies;
    if (oopDefault <= 0) continue;
    const alreadyPublic = state.getPublicCount(i);
    const summonedIntoPlay =
      (desc.isAstral && astralInHandOrPlay) ||
      (desc.isFatality && fatalityInHand) ||
      (desc.key === 'hc_deus_ex_machina' &&
        (alreadyPublic > 0 || totalZoneCards > pool.totalInitialDeckCopies));
    if (summonedIntoPlay) {
      state.outOfPlay[i] = 0;
      if (alreadyPublic === 0) {
        // Astral Heat / MK Fatality / Deus Ex Machina enters hand publicly, so it is a known hand card.
        state.knownHand[i] = 1;
      }
    } else {
      state.outOfPlay[i] = Math.max(0, oopDefault - alreadyPublic);
    }
  }

  state.handSize = snapshot.handCount + chargedHiddenCount;
  state.deckSize = snapshot.deckCount;
  state.reshuffleUsed = !!snapshot.reshuffleUsed;
  state.reshuffleCycle = snapshot.reshuffleUsed ? 1 : 0;
  state.astralPending = !!snapshot.astralPending || snapshot.astralState === 'pending';

  if (snapshot.knownDeckTop) {
    state.knownDeckTop = snapshot.knownDeckTop.map((k) => pool.indexOf(k));
  }
  if (snapshot.knownDeckBottom) {
    state.knownDeckBottom = snapshot.knownDeckBottom.map((k) => pool.indexOf(k));
  }

  // Honor valid exact hand reveals (same public-count freshness rule as game/ai.js,
  // plus strict copy-conservation & Fuha/revealedStrike checks to reject stale count collisions).
  const rev = snapshot.revealedHand;
  const odLen = (snapshot.overdriveKeys || []).length;
  const sealedLen = (snapshot.sealedKeys || []).length;
  const fuhaLen = (snapshot.fuhaKeys || []).length;
  const hasRevStrike = (snapshot.revealedStrike || []).length > 0;
  let revConsistent = !!(
    rev &&
    !hasRevStrike &&
    Array.isArray(rev.keys) &&
    rev.keys.length === snapshot.handCount &&
    rev.handCount === snapshot.handCount &&
    rev.deckCount === snapshot.deckCount &&
    rev.discardCount === snapshot.discardKeys.length &&
    rev.gaugeCount === snapshot.gaugeKeys.length &&
    rev.boostsCount === snapshot.boostKeys.length &&
    (rev.overdriveCount == null || rev.overdriveCount === odLen) &&
    (rev.sealedCount == null || rev.sealedCount === sealedLen) &&
    (rev.fuhaCount == null || rev.fuhaCount === fuhaLen)
  );
  if (revConsistent && rev) {
    const revCounts = new Uint8Array(pool.size);
    for (const k of rev.keys) {
      if (!pool.hasKey(k)) {
        revConsistent = false;
        break;
      }
      const idx = pool.indexOf(k);
      revCounts[idx]++;
      if (state.getPublicCount(idx) + state.outOfPlay[idx] + revCounts[idx] > pool.cards[idx].totalCopies) {
        revConsistent = false;
        break;
      }
    }
  }
  if (revConsistent && rev) {
    if (snapshot.hasChargedCard) {
      state.knownHand.fill(0);
      for (const k of rev.keys) {
        state.observeKnownHandCard(k, 1);
      }
      state.logWeights.fill(0);
      state.assertInvariants();
    } else {
      state.observeFullHandReveal(rev.keys);
    }
  } else {
    if (Array.isArray(snapshot.excludedHandKeys) && snapshot.excludedHandKeys.length > 0) {
      for (const k of snapshot.excludedHandKeys) {
        if (!pool.hasKey(k)) continue;
        const idx = pool.indexOf(k);
        if (state.knownHand[idx] === 0) {
          state.excludedFromHand[idx] = 1;
          state.logWeights[idx] = 0;
        }
      }
      // If a card returned from discard/sealed/etc. invalidated stale exclusion hints, clear exclusions safely.
      const unknown = state.computeUnknownPool();
      let eligible = 0;
      for (let i = 0; i < pool.size; i++) {
        if (state.excludedFromHand[i] === 0) {
          eligible += unknown[i];
        }
      }
      if (eligible < state.getUnknownHandSlots()) {
        state.excludedFromHand.fill(0);
      }
    }
    state.assertInvariants();
  }

  return state;
}

const _sharedBayesianUpdater = new BayesianUpdater();

/**
 * Builds a tier-appropriate CompiledBeliefModel from an InformationSetSnapshot:
 *  - 'flat' (Student): conserved zones for legal determinization, zero behavioral weights
 *  - 'conservation' (Warrior): exact card-counting conservation, zero behavioral weights
 *  - 'bayesian' (Champion): exact conservation + BayesianUpdater replay of public opponent observations
 */
export function buildOpponentBeliefForTier(
  infoSet: {
    readonly actor: { readonly pos: number; readonly life: number; readonly characterKey: string };
    readonly opponent: EnginePublicSnapshot & { readonly pos: number; readonly life: number; readonly gaugeKeys: readonly string[] };
  },
  globals: {
    readonly CHARACTERS: Record<string, RawExceedCharacterDef>;
    readonly NORMALS: readonly RawExceedCardDef[];
  },
  beliefMode: 'flat' | 'conservation' | 'bayesian' = 'bayesian',
): { pool: CardPool; belief: BeliefState; compiled: CompiledBeliefModel } {
  const oppChar = globals.CHARACTERS[infoSet.opponent.characterKey];
  if (!oppChar) {
    throw new Error(`Unknown opponent characterKey: ${infoSet.opponent.characterKey}`);
  }
  const pool = buildCardPoolFromRawData(oppChar, globals.NORMALS);
  const extraOppBoostKeys = extractExtraOppBoostKeys(infoSet, pool, globals);
  const belief = createBeliefStateFromPublicSnapshot(pool, infoSet.opponent, extraOppBoostKeys);
  if (beliefMode !== 'bayesian') {
    belief.logWeights.fill(0);
    return { pool, belief, compiled: new CompiledBeliefModel(belief, false) };
  }

  const obs = infoSet.opponent.observations;
  if (Array.isArray(obs) && obs.length > 0) {
    const curDist = Math.max(1, Math.min(8, Math.abs(infoSet.actor.pos - infoSet.opponent.pos)));
    const actorChar = globals.CHARACTERS[infoSet.actor.characterKey];
    const threatSet = new Set<number>([1, 2]);
    if (actorChar && Array.isArray(actorChar.specials)) {
      for (const s of actorChar.specials) {
        if (!s || s.alwaysMiss || !Array.isArray(s.range)) continue;
        for (let d = s.range[0]; d <= s.range[1]; d++) {
          if (d >= 1 && d <= 8) threatSet.add(d);
        }
      }
    }
    const rawOppBoostMods = ((infoSet.opponent as Record<string, any>).activeBoostMods || {}) as Record<string, any>;
    const oppCharAny = oppChar as Record<string, any> | undefined;
    const charNormalsMinBonus =
      typeof oppCharAny?.normalsRangeMinBonus === 'function' ? Number(oppCharAny.normalsRangeMinBonus(infoSet.opponent)) || 0 : 0;
    const charNormalsMaxBonus =
      typeof oppCharAny?.normalsRangeBonus === 'function' ? Number(oppCharAny.normalsRangeBonus(infoSet.opponent)) || 0 : 0;
    let derivedGrantsBeforePull = Number(rawOppBoostMods.grantsBeforePull) || 0;
    let derivedInteractiveMove = rawOppBoostMods.grantsBeforeInteractiveMove as
      | { readonly kind: string; readonly amount: number; readonly optional?: boolean }
      | undefined;
    let derivedSharedBeforeAdvance = Number(rawOppBoostMods.sharedBeforeAdvance) || 0;
    if (oppCharAny && Array.isArray(infoSet.opponent.boostKeys) && infoSet.opponent.boostKeys.length > 0) {
      const oppKitCards = [...(oppCharAny.specials || []), ...(oppCharAny.normals || globals.NORMALS || [])];
      for (const bk of infoSet.opponent.boostKeys) {
        const bDef = oppKitCards.find((c: any) => c && c.key === bk);
        const bb = bDef && bDef.boost;
        if (!bb) continue;
        if (!rawOppBoostMods.grantsBeforePull && bb.grantsBeforePull) {
          derivedGrantsBeforePull += Number(bb.grantsBeforePull) || 0;
        }
        if (!derivedInteractiveMove && bb.grantsBeforeInteractiveMove && bb.grantsBeforeInteractiveMove.kind === 'advance_or_retreat') {
          derivedInteractiveMove = bb.grantsBeforeInteractiveMove;
        }
        if (!rawOppBoostMods.sharedBeforeAdvance && bb.sharedBeforeAdvance) {
          derivedSharedBeforeAdvance += Number(bb.sharedBeforeAdvance) || 0;
        }
      }
    }
    const actorAny = infoSet.actor as Record<string, any>;
    const selfCharAny = globals.CHARACTERS[infoSet.actor.characterKey] as Record<string, any> | undefined;
    const selfBoostKeys: string[] = Array.isArray(actorAny.boostKeys)
      ? actorAny.boostKeys
      : Array.isArray(actorAny.boostsInPlay)
        ? actorAny.boostsInPlay.map((be: any) => be && be.card && be.card.key).filter(Boolean)
        : [];
    if (!rawOppBoostMods.sharedBeforeAdvance && selfCharAny && selfBoostKeys.length > 0) {
      const selfKitCards = [...(selfCharAny.specials || []), ...(selfCharAny.normals || globals.NORMALS || [])];
      for (const bk of selfBoostKeys) {
        const bDef = selfKitCards.find((c: any) => c && c.key === bk);
        if (bDef && bDef.boost && bDef.boost.sharedBeforeAdvance) {
          derivedSharedBeforeAdvance += Number(bDef.boost.sharedBeforeAdvance) || 0;
        }
      }
    }
    const oppBoostMods = {
      ...rawOppBoostMods,
      ...(derivedGrantsBeforePull > 0 ? { grantsBeforePull: derivedGrantsBeforePull } : {}),
      ...(derivedInteractiveMove ? { grantsBeforeInteractiveMove: derivedInteractiveMove } : {}),
      ...(derivedSharedBeforeAdvance > 0 ? { sharedBeforeAdvance: derivedSharedBeforeAdvance } : {}),
      normalsRangeMinBonus: (Number(rawOppBoostMods.normalsRangeMinBonus) || 0) + charNormalsMinBonus,
      normalsRangeBonus: (Number(rawOppBoostMods.normalsRangeBonus) || 0) + charNormalsMaxBonus,
    };
    const oppInvalidStrikeKeys = new Set<string>();
    if (typeof oppCharAny?.invalidStrikeCard === 'function') {
      for (const cd of pool.cards) {
        if (oppCharAny.invalidStrikeCard(infoSet.opponent, cd)) oppInvalidStrikeKeys.add(cd.key);
      }
    }
    const baseBoard: BoardState = {
      currentDist: curDist,
      ourThreatRanges: Array.from(threatSet),
      oppGaugeCount: infoSet.opponent.gaugeKeys ? infoSet.opponent.gaugeKeys.length : 0,
      oppLife: infoSet.opponent.life ?? 30,
      ourLife: infoSet.actor.life ?? 30,
      oppExceeded: !!infoSet.opponent.exceeded,
      ourPos: infoSet.actor.pos,
      oppPos: infoSet.opponent.pos,
      oppEddiePos: (infoSet.opponent as Record<string, any>).eddiePos ?? null,
      oppWhirlwindPos: (infoSet.opponent as Record<string, any>).whirlwindPos ?? null,
      oppBoostCount: infoSet.opponent.boostKeys ? infoSet.opponent.boostKeys.length : 0,
      oppBoostMods,
      ...(oppInvalidStrikeKeys.size > 0 ? { oppInvalidStrikeKeys } : {}),
      oppFuhaCount: (infoSet.opponent.fuhaKeys || []).length,
      oppKunai: Number((infoSet.opponent as Record<string, any>).kunai) || 0,
      oppHandCount: infoSet.opponent.handCount,
      oppExceedCost: typeof oppCharAny?.exceedCost === 'number' ? oppCharAny.exceedCost : undefined,
    };

    const revObsSeq =
      (infoSet.opponent.revealedHand as { obsSeq?: number } | null | undefined)?.obsSeq;
    let curBelief = belief;
    let prevDist = curDist;
    for (let idx = 0; idx < obs.length; idx++) {
      const entry = obs[idx];
      if (!entry || typeof entry !== 'object') continue;
      if (typeof revObsSeq === 'number' && typeof entry._seq === 'number' && entry._seq <= revObsSeq) {
        continue;
      }
      let mapped: ObservedAction | null = null;
      const t = entry.type;
      if (t === 'move' && typeof entry.dist === 'number') {
        const toDist = Math.max(1, Math.min(8, Math.round(entry.dist)));
        const fSpent = typeof entry.forceSpent === 'number' ? Math.max(1, entry.forceSpent) : 1;
        const fromDist =
          typeof entry.fromDist === 'number'
            ? Math.max(1, Math.min(8, Math.round(entry.fromDist)))
            : prevDist !== toDist
              ? prevDist
              : Math.min(8, toDist + fSpent);
        mapped = {
          type: 'move_paid',
          fromDist,
          toDist,
          forceSpent: fSpent,
        };
        prevDist = toDist;
      } else if (t === 'prepare') {
        mapped = { type: 'prepare' };
      } else if (t === 'changecards' || t === 'change_cards') {
        mapped = { type: 'change_cards' };
      } else if (t === 'strike' && typeof entry.dist === 'number') {
        mapped = {
          type: 'strike_initiated',
          dist: Math.max(1, Math.min(8, Math.round(entry.dist))),
          isWildSwing: !!entry.isWildSwing,
        };
      } else if (t === 'boost' && typeof entry.cardKey === 'string') {
        mapped = {
          type: 'boost_played',
          cardKey: entry.cardKey,
          canceled: !!entry.canceled,
          postBoostDist: typeof entry.postBoostDist === 'number' ? entry.postBoostDist : undefined,
        };
      } else if (t === 'force_discard' && typeof entry.discardedKey === 'string' && pool.hasKey(entry.discardedKey)) {
        mapped = {
          type: 'force_discard',
          discardedKey: entry.discardedKey,
          purpose: entry.purpose || 'move',
          forceNeeded: typeof entry.forceNeeded === 'number' ? entry.forceNeeded : 1,
          targetDist: typeof entry.targetDist === 'number' ? entry.targetDist : curDist,
        };
      }
      if (!mapped) continue;
      try {
        const hb = entry._board as Record<string, any> | undefined;
        const histBoard: BoardState = {
          ...baseBoard,
          currentDist:
            typeof entry.dist === 'number'
              ? Math.max(1, Math.min(8, Math.round(entry.dist)))
              : typeof hb?.dist === 'number'
                ? Math.max(1, Math.min(8, Math.round(hb.dist)))
                : baseBoard.currentDist,
          ...(hb
            ? {
                oppGaugeCount: typeof hb.oppGaugeCount === 'number' ? hb.oppGaugeCount : baseBoard.oppGaugeCount,
                oppExceeded: typeof hb.oppExceeded === 'boolean' ? hb.oppExceeded : baseBoard.oppExceeded,
                oppPos: typeof hb.oppPos === 'number' ? hb.oppPos : baseBoard.oppPos,
                ourPos: typeof hb.ourPos === 'number' ? hb.ourPos : baseBoard.ourPos,
                oppFuhaCount: typeof hb.oppFuhaCount === 'number' ? hb.oppFuhaCount : baseBoard.oppFuhaCount,
              }
            : {}),
        };
        const updated = _sharedBayesianUpdater.updateBeliefs(curBelief, mapped, histBoard).state;
        const ageSteps = obs.length - 1 - idx;
        if (ageSteps > 0) {
          const decay = Math.pow(0.8, ageSteps);
          for (let wi = 0; wi < curBelief.logWeights.length; wi++) {
            const diff = updated.logWeights[wi] - curBelief.logWeights[wi];
            if (diff !== 0) {
              curBelief.adjustLogWeight(wi, diff * decay);
            }
          }
          curBelief.assertInvariants();
        } else {
          curBelief = updated;
        }
      } catch {
        // Ignore stale or out-of-sync historical tells safely
      }
    }
    return { pool, belief: curBelief, compiled: new CompiledBeliefModel(curBelief, false) };
  }

  return { pool, belief, compiled: new CompiledBeliefModel(belief, false) };
}

// ===========================================================================
// Built-in Canonical Standard Normals & Ryu Decklist (exact game/cards.js data)
// ===========================================================================

const STANDARD_NORMALS_RAW: readonly RawExceedCardDef[] = Object.freeze([
  {
    key: 'assault',
    name: 'Assault',
    type: 'normal',
    range: [1, 1],
    pow: 4,
    spd: 5,
    arm: 0,
    grd: 0,
    text: 'Before: Close 2. Hit: Advantage.',
  },
  {
    key: 'block',
    name: 'Block',
    type: 'normal',
    range: null,
    pow: 0,
    spd: 0,
    arm: 2,
    grd: 3,
    alwaysMiss: true,
    text: 'When hit, spend any amount of Force for +2 Armor for each Force.',
  },
  {
    key: 'cross',
    name: 'Cross',
    type: 'normal',
    range: [1, 2],
    pow: 3,
    spd: 6,
    arm: 0,
    grd: 0,
    text: 'After: Retreat 3.',
  },
  {
    key: 'dive',
    name: 'Dive',
    type: 'normal',
    range: [1, 1],
    pow: 5,
    spd: 4,
    arm: 0,
    grd: 0,
    text: 'Before: Advance 3. If side swap, cannot be hit.',
  },
  {
    key: 'focus',
    name: 'Focus',
    type: 'normal',
    range: [1, 2],
    pow: 4,
    spd: 1,
    arm: 2,
    grd: 5,
    text: "Opponents can't move you. After: Draw 1.",
  },
  {
    key: 'grasp',
    name: 'Grasp',
    type: 'normal',
    range: [1, 1],
    pow: 3,
    spd: 7,
    arm: 0,
    grd: 0,
    text: 'Hit: Move opponent 1-2.',
  },
  {
    key: 'spike',
    name: 'Spike',
    type: 'normal',
    range: [2, 3],
    pow: 5,
    spd: 3,
    arm: 0,
    grd: 4,
    text: 'Ignore Guard, Armor.',
  },
  {
    key: 'sweep',
    name: 'Sweep',
    type: 'normal',
    range: [1, 3],
    pow: 6,
    spd: 2,
    arm: 0,
    grd: 6,
    text: 'Hit: Opponent discards 1 at random.',
  },
]);

const RYU_CHARACTER_RAW: RawExceedCharacterDef = Object.freeze<RawExceedCharacterDef>({
  key: 'ryu',
  name: 'Ryu',
  isStreetFighter: true,
  specials: [
    {
      key: 'donkey_kick',
      name: 'Donkey Kick',
      type: 'special',
      range: [1, 2],
      pow: 6,
      spd: 4,
      arm: 0,
      grd: 4,
      text: 'Hit: Push 2, Advantage.',
    },
    {
      key: 'hadoken_ryu',
      name: 'Hadoken',
      type: 'special',
      range: [3, 6],
      pow: 4,
      spd: 4,
      arm: 0,
      grd: 0,
      text: 'After: If you hit, you may return this card to the top of your Deck.',
    },
    {
      key: 'one_inch_punch',
      name: 'One Inch Punch',
      type: 'special',
      range: [1, 1],
      pow: 5,
      spd: 3,
      arm: 0,
      grd: 6,
      text: 'Ignore Armor. Hit: Push 3.',
    },
    {
      key: 'shoryuken_ryu',
      name: 'Shoryuken',
      type: 'special',
      range: [1, 1],
      pow: 4,
      spd: 5,
      arm: 0,
      grd: 0,
      text: 'If opponent initiated the Strike, +2 Speed.',
    },
    {
      key: 'tatsumaki_ryu',
      name: 'Tatsumaki Senpukyaku',
      type: 'special',
      range: [1, 2],
      pow: 5,
      spd: 3,
      arm: 0,
      grd: 4,
      text: 'Before: Advance 2. Hit: If you moved past the opponent this strike, Advantage.',
    },
    {
      key: 'metsu_hadoken',
      name: 'Metsu Hadoken',
      type: 'ultra',
      gaugeCost: 3,
      range: [3, 5],
      pow: 7,
      spd: 5,
      arm: 0,
      grd: 0,
      text: 'After: Move up to 2.',
    },
    {
      key: 'metsu_shoryuken',
      name: 'Metsu Shoryuken',
      type: 'ultra',
      gaugeCost: 4,
      range: [1, 1],
      pow: 7,
      spd: 5,
      arm: 0,
      grd: 0,
      text: 'If opponent initiated the Strike, +3 Speed.',
    },
  ],
});

/** Pre-built standard 30-card Ryu CardPool (exact match to game/cards.js). */
export const RYU_STANDARD_POOL: CardPool = buildCardPoolFromRawData(
  RYU_CHARACTER_RAW,
  STANDARD_NORMALS_RAW,
);
