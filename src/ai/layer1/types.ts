/**
 * Exceed Fighting System — Layer 1: Exact Card Counting & Belief State Engine
 * Core immutable catalog types, public/hidden zone schemas, and reachability math.
 */

export type CardType = 'normal' | 'special' | 'ultra' | 'unique' | 'fatality';

export type PublicZoneName =
  | 'discard'
  | 'gauge'
  | 'boostsInPlay'
  | 'sealed'
  | 'overdrive'
  | 'revealedStrike'
  | 'outOfPlay';

export interface BeforeMoveSpec {
  readonly kind: 'advance' | 'close' | 'retreat' | 'teleport' | 'advance_retreat' | 'adjacent' | 'push_or_pull';
  readonly amount: number;
  readonly minAmount?: number;
  readonly upTo: boolean;
  readonly minGaugeExtra?: number;
  readonly perGaugeSpendMax?: number;
  readonly perGaugeAmount?: number;
  readonly initiatingOnly?: boolean;
  readonly onlyAtEdge?: boolean;
}

export interface CardDescriptor {
  /** Dense integer index [0..C-1] used to index typed-array buffers in BeliefState. */
  readonly index: number;
  readonly key: string;
  readonly name: string;
  readonly type: CardType;
  /** Number of copies present in the starting deck (0 for out-of-play Astral / Fatality / summoned cards). */
  readonly initialDeckCopies: number;
  /** Total copies tracked across all zones including out-of-play (e.g., 1 for BlazBlue Astral Heat / MK Fatality). */
  readonly totalCopies: number;
  readonly range: readonly [number, number] | null;
  readonly pow: number;
  readonly spd: number;
  readonly arm: number;
  readonly grd: number;
  readonly gaugeCost: number;
  /** Force generated when discarded from hand (Ultras = 2, Normals/Specials = 1, Fatalities = 0). */
  readonly forceValue: 0 | 1 | 2;
  readonly alwaysMiss: boolean;
  readonly isAstral: boolean;
  readonly isFatality?: boolean;
  readonly fatalityThreshold?: number;
  readonly isDefensive: boolean;
  readonly beforeMove: BeforeMoveSpec | null;
  readonly beforeMoveAsFar?: boolean;
  readonly beforeMoveThenClose?: number;
  readonly criticalBeforeMove?: BeforeMoveSpec | null;
  readonly criticalRangeMinBonus?: number;
  readonly criticalRangeMaxBonus?: number;
  readonly kunaiRangeMaxPer?: number;
  readonly kunaiRangeSpendMax?: number;
  readonly rangeMaxBonusIfInitiating: number;
  readonly fuhaRangeMaxBonus?: number;
  readonly rangeIncludeIfSideSwapped?: boolean;
  readonly rangeExclude?: readonly number[];
  readonly missOnSideSwap?: boolean;
  readonly freeIfEmptyHand?: boolean;
  readonly movesEddieToSelf?: boolean;
  readonly dynamicRangeMaxPerBoost?: number;
  readonly dynamicRangeMaxIfAnyBoost?: number;
  readonly dynamicRangeMaxIfExceeded?: number;
  readonly noHitWithoutContinuousBoost?: boolean;
  readonly beforeOptionalDiscardOwnBoost?: boolean;
  readonly boostCancelable?: boolean;
  readonly boostGaugeBattery?: boolean;
  readonly boostIsDefensiveTrap?: boolean;
  /** Declarative kit-threat markers extracted from card definitions (zero fighter-key branches). */
  readonly hasAdvantageOnHit?: boolean;
  readonly hasIgnoreGuardOrArmor?: boolean;
  readonly hasSetupOrStatusEffect?: boolean;
  readonly isRangeShiftedNormal?: boolean;
}

export interface ActiveBoostRangeMods {
  readonly grantsNormalsBeforeAdvance?: number;
  readonly grantsBeforeAdvance?: number;
  readonly wallJumpEdgeBonus?: boolean;
  readonly grantsBeforeClose?: number;
  readonly grantsBeforeCloseWithBonus?: number | { readonly amount?: number };
  readonly grantsBeforePull?: number;
  readonly grantsBeforeRetreat?: number;
  readonly grantsBeforeInteractiveMove?: { readonly kind: string; readonly amount: number; readonly optional?: boolean };
  readonly sharedBeforeAdvance?: number;
  readonly normalsRangeMinBonus?: number;
  readonly normalsRangeBonus?: number;
  readonly rangeMinBonus?: number;
  readonly rangeMaxBonus?: number;
}

export interface BoardState {
  /** Current fighter-to-fighter distance on the 9-space arena (1..8). */
  readonly currentDist: number;
  /** Fighter-to-fighter distance immediately prior to the observed action. */
  readonly prevDist?: number;
  /** Distances at which OUR fighter currently poses a strong Strike threat. */
  readonly ourThreatRanges: readonly number[];
  /** Opponent's current public Gauge count (gates Ultra affordability). */
  readonly oppGaugeCount: number;
  readonly oppLife: number;
  readonly ourLife: number;
  readonly oppExceeded: boolean;
  /** Optional absolute board coordinates (0..8) for Zato-1 Eddie or Vega edge checks. */
  readonly oppPos?: number;
  readonly ourPos?: number;
  readonly oppEddiePos?: number | null;
  readonly oppWhirlwindPos?: number | null;
  readonly oppBoostCount?: number;
  /** Public continuous-boost range modifiers currently active on the opponent. */
  readonly oppBoostMods?: ActiveBoostRangeMods;
  /** Cards currently invalidated as Strikes by character passives (e.g., Exceeded Nagoriyuki Specials). */
  readonly oppInvalidStrikeKeys?: ReadonlySet<string>;
  readonly oppFuhaCount?: number;
  readonly oppKunai?: number;
  readonly oppHandCount?: number;
  /** Opponent's current Exceed Gauge cost (public from character card). */
  readonly oppExceedCost?: number;
}

export type ObservedAction =
  | {
      readonly type: 'move_paid';
      readonly fromDist: number;
      readonly toDist: number;
      readonly forceSpent: number;
    }
  | {
      readonly type: 'prepare';
    }
  | {
      readonly type: 'change_cards';
    }
  | {
      readonly type: 'force_discard';
      readonly discardedKey: string;
      readonly purpose: 'move' | 'change_cards' | 'boost' | 'block_armor' | 'character_action';
      readonly forceNeeded: number;
      readonly targetDist?: number;
    }
  | {
      readonly type: 'strike_initiated';
      readonly dist: number;
      readonly isWildSwing?: boolean;
    }
  | {
      readonly type: 'boost_played';
      readonly cardKey: string;
      readonly canceled?: boolean;
      readonly postBoostDist?: number;
      readonly boostKind?: 'passive_battery_or_trap' | 'cancel_declined' | 'cancel_committed' | 'default';
    }
  | {
      readonly type: 'exceed_declined';
    };

export interface CardProbabilityBreakdown {
  readonly probAtLeastOne: number;
  readonly probExactlyTwo: number;
  /** Exact P(copies in hand >= 2) — identical to probExactlyTwo for 2-copy cards, exact for 3–4 copy cards. */
  readonly probExReady: number;
  readonly probTopOfDeck: number;
  readonly expectedCopiesInHand: number;
}

export interface ProbabilityQueryResult {
  readonly cardKey: string;
  readonly knownInHand: number;
  readonly unknownInPool: number;
  readonly excludedFromHand: boolean;
  /** Exact Bayesian-weighted marginal probabilities via Multivariate Fisher's Noncentral Hypergeometric DP. */
  readonly bayesian: CardProbabilityBreakdown;
  /** Exact unweighted combinatorial probabilities (uniform prior over unknown pool, respecting hard constraints). */
  readonly exactUnweighted: CardProbabilityBreakdown;
}

export interface Determinization {
  readonly handIndices: readonly number[];
  readonly handKeys: readonly string[];
  /** Concrete deck ordered from top (index 0, next draw / Wild Swing) to bottom. */
  readonly deckTopToBottomIndices: readonly number[];
  readonly deckTopToBottomKeys: readonly string[];
  /** Natural log of the posterior probability P(unknownHandMultiset | BeliefState) up to deck-order permutation. */
  readonly logHandProbability: number;
}

export type Rng = () => number;

export const BOARD_SIZE = 9;

/** Deterministic Mulberry32 PRNG for reproducible tests, traces, and MCTS rollouts. */
export function createMulberry32(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes resulting fighter-to-fighter distance after a free Before: Advance/Close move.
 * Mirrors game/ai.js `distanceAfterFreeMove` on the 1D Exceed arena.
 */
export function distanceAfterFreeMove(dist: number, amount: number, kind: 'advance' | 'close'): number {
  if (amount <= 0) return dist;
  if (kind === 'close') {
    return Math.max(1, dist - amount);
  }
  return amount < dist ? dist - amount : amount - dist + 1;
}

/**
 * Parses Exceed card text for Before: Advance/Close self-movement.
 * Mirrors game/ai.js `parseBeforeMoverSpec` / `parseBeforeMoverAmount`.
 */
export function parseBeforeMoveSpec(text: string | undefined): BeforeMoveSpec | null {
  if (!text) return null;
  const beforeMatch = /Before:\s*([^\n]+)/i.exec(text);
  if (!beforeMatch) return null;
  const clause = beforeMatch[1];
  const firstSentence = clause.split('.')[0] || clause;
  // Conditional "Before: If you were hit, ..." does not grant proactive reach.
  // Allow unconditional moves whose *later* sentence mentions "If you were hit" (e.g., Anji Fuujin/Kou).
  if (/^\s*If\s+you\s+were\s+hit\b/i.test(firstSentence)) return null;
  // Conditional "Before: If you are at the edge, ..." is gated on effAtkPos in CardPool.canReach.
  const edgeOnly = /^\s*If\s+you\s+are\s+at\s+the\s+edge\b/i.test(firstSentence);
  // Conditional "Before: If you initiated, ..." grants reach only when initiating.
  const initOnly = /^\s*If\s+you\s+initiated\b/i.test(firstSentence);
  // Skip deferred scaling Gauge-spend Before clauses (e.g., Tager Genesic/Magna Tech Wheel, Chipp Zansei Rouga).
  if (/^\s*Spend\s+up\s+to\s+\[\d+\]/i.test(firstSentence)) return null;
  // "Before: You must spend [K] if able. If you do, Close/Advance/Pull N" (e.g., Hakumen Enma / Yanagi)
  const mustSpend = /must\s+spend\s+\[(\d+)\]\s+if\s+able\.\s*If\s+you\s+do,\s*(Close|Advance|Pull)\s+(?:up\s+to\s+(\d+)|(\d+)(?:\s+or\s+|\s*[-–]\s*)(\d+)|(\d+))/i.exec(clause);
  if (mustSpend) {
    const minG = parseInt(mustSpend[1], 10);
    const rawKind = mustSpend[2].toLowerCase();
    const kind = (rawKind === 'pull' ? 'close' : rawKind) as 'close' | 'advance';
    const upTo = !!mustSpend[3] || !!(mustSpend[4] && mustSpend[5]);
    const amt = mustSpend[3]
      ? parseInt(mustSpend[3], 10)
      : mustSpend[4] && mustSpend[5]
        ? Math.max(parseInt(mustSpend[4], 10), parseInt(mustSpend[5], 10))
        : parseInt(mustSpend[6], 10);
    const minAmount = mustSpend[4] && mustSpend[5] && !mustSpend[3]
      ? Math.min(parseInt(mustSpend[4], 10), parseInt(mustSpend[5], 10))
      : upTo ? 0 : Math.min(BOARD_SIZE, amt);
    return {
      kind,
      amount: Math.min(BOARD_SIZE, amt),
      minAmount,
      upTo,
      minGaugeExtra: minG,
      ...(initOnly ? { initiatingOnly: true } : {}),
    };
  }
  const farMatch = clause.match(/^(?:You\s+may\s+)?(Advance|Close)\s+as\s+far\s+as\s+possible/i);
  if (farMatch) {
    return {
      kind: farMatch[1].toLowerCase() as 'advance' | 'close',
      amount: BOARD_SIZE,
      upTo: true,
      ...(initOnly ? { initiatingOnly: true } : {}),
    };
  }
  const advOrRet = firstSentence.match(/Advance\s+(?:(\d+)\s+)?or\s+Retreat\s+(\d+)/i);
  if (advOrRet) {
    const amt = Math.max(advOrRet[1] ? parseInt(advOrRet[1], 10) : 0, parseInt(advOrRet[2], 10));
    return {
      kind: 'advance_retreat',
      amount: amt,
      upTo: /you\s+may/i.test(firstSentence),
      ...(initOnly ? { initiatingOnly: true } : {}),
    };
  }
  const pushOrPull = firstSentence.match(/Push\s+or\s+Pull\s+(\d+)/i);
  if (pushOrPull) {
    return {
      kind: 'push_or_pull',
      amount: parseInt(pushOrPull[1], 10),
      upTo: /you\s+may/i.test(firstSentence),
      ...(initOnly ? { initiatingOnly: true } : {}),
    };
  }
  const match = firstSentence.match(
    /(You\s+may\s+)?(Advance|Close|Pull|Retreat)\s+(?:up to\s+(\d+)|(\d+)(?:\s+or\s+|\s*[-–]\s*)(\d+)|(\d+))/i,
  );
  if (!match) return null;
  const isMay = !!match[1];
  const rawKind = match[2].toLowerCase();
  const kind = (rawKind === 'pull' ? 'close' : rawKind) as 'advance' | 'close' | 'retreat';
  const condFlags = {
    ...(initOnly ? { initiatingOnly: true } : {}),
    ...(edgeOnly ? { onlyAtEdge: true } : {}),
  };
  if (match[3]) {
    return { kind, amount: parseInt(match[3], 10), upTo: true, ...condFlags };
  }
  if (match[4] && match[5]) {
    return { kind, amount: Math.max(parseInt(match[4], 10), parseInt(match[5], 10)), upTo: true, ...condFlags };
  }
  if (match[6]) {
    return { kind, amount: parseInt(match[6], 10), upTo: isMay, ...condFlags };
  }
  return null;
}

/**
 * Immutable static fighter decklist catalog mapping card keys <-> dense indices [0..C-1].
 */
export class CardPool {
  readonly characterKey: string;
  readonly characterName: string;
  readonly cards: readonly CardDescriptor[];
  readonly indexByKey: ReadonlyMap<string, number>;
  readonly totalInitialDeckCopies: number;
  readonly totalTrackedCopies: number;
  readonly astralIndex: number | null;
  readonly specialsRangeFromEddie: boolean;
  readonly usesWhirlwind: boolean;
  readonly usesOverdrive: boolean;
  readonly usesCritical: boolean;
  readonly wildSwingDeckPurge: boolean;
  readonly gaugeCostsFreeWhenExceeded: boolean;
  readonly sideSwapRangeInclude: boolean;
  readonly exceedAttackRangeBonus: number;
  readonly exceedAttackRangeBonusIfAnyBoost: number;
  readonly exceedAttackRangeBonusPerBoost: number;
  readonly exceedInitiatingBeforeAdvance: number;
  readonly beforeOptionalForceSpendForPull: number;
  readonly freeCriticalMinRange: number;
  readonly normalsRangeMinBonus: number;
  readonly normalsRangeBonus: number;
  readonly innateSelfMoveCap: { readonly threshold: number; readonly instead: number } | null;
  readonly exceededSelfMoveCap: { readonly threshold: number; readonly instead: number } | null;
  readonly exceedCost: number;
  readonly hasNormalsRangeMod: boolean;
  readonly kitAvgPow: number;
  readonly kitAvgSpd: number;
  readonly kitP75Pow: number;
  readonly kitP75Spd: number;
  readonly baseThreatWeights: Float64Array;

  constructor(params: {
    characterKey: string;
    characterName: string;
    cards: readonly Omit<CardDescriptor, 'index'>[];
    specialsRangeFromEddie?: boolean;
    usesWhirlwind?: boolean;
    usesOverdrive?: boolean;
    usesCritical?: boolean;
    wildSwingDeckPurge?: boolean;
    gaugeCostsFreeWhenExceeded?: boolean;
    sideSwapRangeInclude?: boolean;
    exceedAttackRangeBonus?: number;
    exceedAttackRangeBonusIfAnyBoost?: number;
    exceedAttackRangeBonusPerBoost?: number;
    exceedInitiatingBeforeAdvance?: number;
    beforeOptionalForceSpendForPull?: number;
    freeCriticalMinRange?: number;
    normalsRangeMinBonus?: number;
    normalsRangeBonus?: number;
    innateSelfMoveCap?: { readonly threshold: number; readonly instead: number } | null;
    exceededSelfMoveCap?: { readonly threshold: number; readonly instead: number } | null;
    exceedCost?: number;
    hasNormalsRangeMod?: boolean;
  }) {
    this.characterKey = params.characterKey;
    this.characterName = params.characterName;
    this.specialsRangeFromEddie = !!params.specialsRangeFromEddie;
    this.usesWhirlwind = !!params.usesWhirlwind;
    this.usesOverdrive = !!params.usesOverdrive;
    this.usesCritical = !!params.usesCritical;
    this.wildSwingDeckPurge = !!params.wildSwingDeckPurge;
    this.gaugeCostsFreeWhenExceeded = !!params.gaugeCostsFreeWhenExceeded;
    this.sideSwapRangeInclude = !!params.sideSwapRangeInclude;
    this.exceedAttackRangeBonus = params.exceedAttackRangeBonus ?? 0;
    this.exceedAttackRangeBonusIfAnyBoost = params.exceedAttackRangeBonusIfAnyBoost ?? 0;
    this.exceedAttackRangeBonusPerBoost = params.exceedAttackRangeBonusPerBoost ?? 0;
    this.exceedInitiatingBeforeAdvance = params.exceedInitiatingBeforeAdvance ?? 0;
    this.beforeOptionalForceSpendForPull = params.beforeOptionalForceSpendForPull ?? 0;
    this.freeCriticalMinRange = params.freeCriticalMinRange ?? 0;
    this.normalsRangeMinBonus = params.normalsRangeMinBonus ?? 0;
    this.normalsRangeBonus = params.normalsRangeBonus ?? 0;
    this.innateSelfMoveCap = params.innateSelfMoveCap ?? null;
    this.exceededSelfMoveCap = params.exceededSelfMoveCap ?? null;
    this.exceedCost = params.exceedCost ?? 3;
    this.hasNormalsRangeMod = !!params.hasNormalsRangeMod;

    const indexed: CardDescriptor[] = [];
    const map = new Map<string, number>();
    let deckTotal = 0;
    let trackedTotal = 0;
    let astralIdx: number | null = null;

    for (let i = 0; i < params.cards.length; i++) {
      const raw = params.cards[i];
      if (map.has(raw.key)) {
        throw new Error(`Duplicate card key "${raw.key}" in CardPool for ${params.characterKey}`);
      }
      if (raw.initialDeckCopies < 0 || raw.totalCopies < raw.initialDeckCopies) {
        throw new Error(`Invalid copy counts for card "${raw.key}"`);
      }
      const desc: CardDescriptor = { ...raw, index: i };
      indexed.push(desc);
      map.set(desc.key, i);
      deckTotal += desc.initialDeckCopies;
      trackedTotal += desc.totalCopies;
      if (desc.isAstral) {
        astralIdx = i;
      }
    }

    this.cards = Object.freeze(indexed);
    this.indexByKey = map;
    this.totalInitialDeckCopies = deckTotal;
    this.totalTrackedCopies = trackedTotal;
    this.astralIndex = astralIdx;

    // Precompute kit-relative attack stat baselines & base threat weights once per fighter pool
    const pows: number[] = [];
    const spds: number[] = [];
    for (let i = 0; i < indexed.length; i++) {
      const c = indexed[i];
      if (c.alwaysMiss) continue;
      pows.push(c.pow);
      spds.push(c.spd);
    }
    pows.sort((a, b) => a - b);
    spds.sort((a, b) => a - b);
    const atkN = pows.length;
    this.kitAvgPow = atkN > 0 ? pows.reduce((s, v) => s + v, 0) / atkN : 4;
    this.kitAvgSpd = atkN > 0 ? spds.reduce((s, v) => s + v, 0) / atkN : 4;
    this.kitP75Pow = atkN > 0 ? pows[Math.min(atkN - 1, Math.floor(atkN * 0.75))] : 5;
    this.kitP75Spd = atkN > 0 ? spds[Math.min(atkN - 1, Math.floor(atkN * 0.75))] : 5;

    const weights = new Float64Array(indexed.length);
    for (let i = 0; i < indexed.length; i++) {
      const c = indexed[i];
      if (c.alwaysMiss) {
        weights[i] = 0;
        continue;
      }
      const relPow = this.kitP75Pow > 0 ? Math.min(1, c.pow / Math.max(4, this.kitP75Pow)) : 0;
      const relSpd = this.kitP75Spd > 0 ? Math.min(1, c.spd / Math.max(4, this.kitP75Spd)) : 0;
      let w = 0.28 * relPow + 0.24 * relSpd;
      if (c.pow >= this.kitP75Pow && c.pow >= 4) w += 0.08;
      if (c.spd >= this.kitP75Spd && c.spd >= 4) w += 0.08;
      if (c.type === 'ultra' || c.isAstral || c.isFatality) {
        w += 0.28;
      } else if (c.type === 'special' || c.type === 'unique') {
        w += 0.16;
      }
      if (c.beforeMove || c.criticalBeforeMove) {
        w += 0.16;
      }
      if (c.hasAdvantageOnHit) {
        w += 0.14;
      }
      if (c.hasSetupOrStatusEffect) {
        w += 0.14;
      }
      if (c.hasIgnoreGuardOrArmor) {
        w += 0.1;
      }
      if (c.range && c.range[1] >= 4) {
        w += 0.12;
      }
      if (c.type === 'normal' && (c.isRangeShiftedNormal || this.hasNormalsRangeMod)) {
        w += 0.14;
      }
      if (c.arm >= 2 || c.grd >= 5) {
        w += 0.08;
      }
      weights[i] = Math.min(1.0, w);
    }
    this.baseThreatWeights = weights;
  }

  get size(): number {
    return this.cards.length;
  }

  indexOf(key: string): number {
    const idx = this.indexByKey.get(key);
    if (idx === undefined) {
      throw new Error(`Unknown card key "${key}" for character "${this.characterKey}"`);
    }
    return idx;
  }

  hasKey(key: string): boolean {
    return this.indexByKey.has(key);
  }

  getByKey(key: string): CardDescriptor {
    return this.cards[this.indexOf(key)];
  }

  getByIndex(index: number): CardDescriptor {
    const card = this.cards[index];
    if (!card) {
      throw new RangeError(`Card index ${index} out of bounds [0..${this.cards.length - 1}]`);
    }
    return card;
  }

  /**
   * Computes whether `card` can connect from fighter distance `dist`, accounting for
   * forced/optional Before-movement, active continuous boosts, initiation bonuses,
   * and Zato-1's Eddie range origin.
   */
  canReach(
    card: CardDescriptor,
    dist: number,
    opts?: {
      isInitiating?: boolean;
      boostMods?: ActiveBoostRangeMods;
      oppEddiePos?: number | null;
      oppWhirlwindPos?: number | null;
      ourPos?: number;
      oppPos?: number;
      attackerPos?: number;
      defenderPos?: number;
      oppFuhaCount?: number;
      oppKunai?: number;
      oppBoostCount?: number;
      oppGaugeCount?: number;
      oppHandCount?: number;
      oppExceeded?: boolean;
    },
  ): boolean {
    return this.canReachCore(card, dist, opts, true, false, false);
  }

  private canReachCore(
    card: CardDescriptor,
    dist: number,
    opts: {
      isInitiating?: boolean;
      boostMods?: ActiveBoostRangeMods;
      oppEddiePos?: number | null;
      oppWhirlwindPos?: number | null;
      ourPos?: number;
      oppPos?: number;
      attackerPos?: number;
      defenderPos?: number;
      oppFuhaCount?: number;
      oppKunai?: number;
      oppBoostCount?: number;
      oppGaugeCount?: number;
      oppHandCount?: number;
      oppExceeded?: boolean;
    } | undefined,
    allowWindBurn: boolean,
    forceFreeCrit: boolean,
    skipCritBeforeMove: boolean,
  ): boolean {
    if (card.alwaysMiss || (!card.range && !card.rangeIncludeIfSideSwapped)) return false;
    const boostCount = opts?.oppBoostCount ?? 0;
    if (card.noHitWithoutContinuousBoost && boostCount === 0) return false;

    const atkPInit = opts?.attackerPos ?? opts?.oppPos;
    const defPInit = opts?.defenderPos ?? opts?.ourPos;
    const exceedInitAdv = opts?.oppExceeded && opts?.isInitiating ? this.exceedInitiatingBeforeAdvance : 0;
    let baseDistAfterCharAdv = dist;
    let effAtkPos = atkPInit;
    const isEddieRemote = !!(
      this.specialsRangeFromEddie &&
      card.type !== 'normal' &&
      !card.movesEddieToSelf &&
      opts?.oppEddiePos != null &&
      defPInit != null
    );
    if (exceedInitAdv > 0 && !isEddieRemote) {
      if (typeof atkPInit === 'number' && typeof defPInit === 'number' && Math.abs(atkPInit - defPInit) === dist) {
        const step = defPInit > atkPInit ? 1 : -1;
        let p = atkPInit;
        for (let i = 0; i < exceedInitAdv; i++) {
          let next = p + step;
          if (next === defPInit) next += step;
          if (next < 0 || next >= BOARD_SIZE) break;
          p = next;
        }
        effAtkPos = p;
        baseDistAfterCharAdv = Math.abs(p - defPInit);
      } else {
        baseDistAfterCharAdv = exceedInitAdv < dist ? dist - exceedInitAdv : Math.min(BOARD_SIZE - 1, Math.max(1, exceedInitAdv - dist + 1));
      }
    }

    const effectiveDistBase =
      isEddieRemote && opts?.oppEddiePos != null && defPInit != null
        ? Math.abs(opts.oppEddiePos - defPInit)
        : baseDistAfterCharAdv;

    // Mutually exclusive Wind-Enhanced vs. Tailwind:
    // Option A: Keep Whirlwind on board (Tailwind active, Critical only if paid/non-WW free).
    // Option B: Burn Whirlwind on Reveal (no Tailwind, Critical free if card has one).
    const wwAhead = !!(
      this.usesWhirlwind &&
      opts?.oppWhirlwindPos != null &&
      typeof effAtkPos === 'number' &&
      typeof defPInit === 'number' &&
      Math.abs(opts.oppWhirlwindPos - defPInit) < Math.abs(effAtkPos - defPInit) &&
      ((defPInit > effAtkPos && opts.oppWhirlwindPos >= effAtkPos) ||
        (defPInit < effAtkPos && opts.oppWhirlwindPos <= effAtkPos))
    );
    if (allowWindBurn && wwAhead) {
      if (this.canReachCore(card, dist, opts, false, false, false)) return true;
      return this.canReachCore(card, dist, { ...opts, oppWhirlwindPos: null }, false, true, false);
    }

    const boostMods = opts?.boostMods;
    const dynRangeBonus =
      (card.dynamicRangeMaxPerBoost ? card.dynamicRangeMaxPerBoost * boostCount : 0) +
      (card.dynamicRangeMaxIfAnyBoost && boostCount > 0 ? card.dynamicRangeMaxIfAnyBoost : 0) +
      (card.dynamicRangeMaxIfExceeded && opts?.oppExceeded ? card.dynamicRangeMaxIfExceeded : 0);
    const charNormMin = card.type === 'normal' ? (boostMods?.normalsRangeMinBonus ?? this.normalsRangeMinBonus) : 0;
    const charNormMax = card.type === 'normal' ? (boostMods?.normalsRangeBonus ?? this.normalsRangeBonus) : 0;
    const rangeBonus =
      (opts?.isInitiating ? card.rangeMaxBonusIfInitiating : 0) +
      (opts?.oppExceeded
        ? this.exceedAttackRangeBonus +
          (boostCount > 0 ? this.exceedAttackRangeBonusIfAnyBoost : 0) +
          this.exceedAttackRangeBonusPerBoost * boostCount
        : 0) +
      ((opts?.oppExceeded || (opts?.oppFuhaCount ?? 0) > 0) ? (card.fuhaRangeMaxBonus ?? 0) : 0) +
      (card.kunaiRangeMaxPer && (opts?.oppKunai ?? 0) > 0
        ? card.kunaiRangeMaxPer * Math.min(card.kunaiRangeSpendMax ?? 2, opts?.oppKunai ?? 0)
        : 0) +
      dynRangeBonus +
      (boostMods?.rangeMaxBonus ?? 0) +
      charNormMax;

    const baseLo = card.range
      ? Math.max(card.range[0] === 0 ? 0 : 1, card.range[0] + charNormMin)
      : 99;
    const lo = card.range
      ? Math.max(
          card.range[0] === 0 ? 0 : 1,
          card.range[0] + charNormMin + (boostMods?.rangeMinBonus ?? 0),
        )
      : 99;
    const hi = card.range ? card.range[1] + rangeBonus : -1;

    const boostCloseBonus =
      typeof boostMods?.grantsBeforeCloseWithBonus === 'number'
        ? boostMods.grantsBeforeCloseWithBonus
        : Number(boostMods?.grantsBeforeCloseWithBonus?.amount) || 0;
    const boostAdvance =
      (card.type === 'normal' ? (boostMods?.grantsNormalsBeforeAdvance ?? 0) : 0) +
      (boostMods?.grantsBeforeAdvance ?? 0) +
      (boostMods?.wallJumpEdgeBonus && (effAtkPos === 0 || effAtkPos === BOARD_SIZE - 1) ? 2 : 0);
    const boostClose = (boostMods?.grantsBeforeClose ?? 0) + boostCloseBonus;
    const boostPull = boostMods?.grantsBeforePull ?? 0;
    const boostRetreat = boostMods?.grantsBeforeRetreat ?? 0;
    const activeSelfCap = opts?.oppExceeded ? this.exceededSelfMoveCap : this.innateSelfMoveCap;
    const capSelfSteps = (steps: number): number =>
      activeSelfCap && steps >= activeSelfCap.threshold ? activeSelfCap.instead : steps;
    // Engine runs continuous boost grantsBeforeRetreat / grantsBeforePull BEFORE grantsBeforeInteractiveMove & sharedBeforeAdvance
    let effDefPos = defPInit;
    let effectiveDist = effectiveDistBase;
    if (boostRetreat > 0) {
      const cappedRet = capSelfSteps(boostRetreat);
      if (typeof effAtkPos === 'number' && typeof effDefPos === 'number' && Math.abs(effAtkPos - effDefPos) === effectiveDist) {
        const retStep = effDefPos > effAtkPos ? -1 : 1;
        effAtkPos = Math.max(0, Math.min(BOARD_SIZE - 1, effAtkPos + retStep * cappedRet));
        effectiveDist = Math.abs(effAtkPos - effDefPos);
      } else {
        effectiveDist = Math.min(BOARD_SIZE - 1, effectiveDist + cappedRet);
      }
    }
    if (boostPull > 0 && effectiveDist > 1) {
      if (typeof effAtkPos === 'number' && typeof effDefPos === 'number' && Math.abs(effAtkPos - effDefPos) === effectiveDist) {
        const pullStep = effDefPos > effAtkPos ? -1 : 1;
        const maxPull = Math.min(boostPull, effectiveDist - 1);
        effDefPos += pullStep * maxPull;
        effectiveDist = Math.abs(effAtkPos - effDefPos);
      } else {
        effectiveDist = Math.max(1, effectiveDist - boostPull);
      }
    }
    const stepAdvPass = (startP: number, oppP: number, amt: number): number => {
      const dir = oppP > startP ? 1 : -1;
      let p = startP;
      for (let i = 0; i < amt; i++) {
        let next = p + dir;
        if (next === oppP) next += dir;
        if (next < 0 || next >= BOARD_SIZE) break;
        p = next;
      }
      return p;
    };
    const sharedBeforeAdv = boostMods?.sharedBeforeAdvance ?? 0;
    const boostInteractiveMove = boostMods?.grantsBeforeInteractiveMove;
    const oppGauge = opts?.oppGaugeCount;
    const freeGauge = !!(opts?.oppExceeded && this.gaugeCostsFreeWhenExceeded);
    const effCardCost = freeGauge ? 0 : card.gaugeCost;
    const rawSpec = card.beforeMove;
    const checkFromPos = (curAtkPos: number | undefined, curDefPos: number | undefined, curStartDist: number): boolean => {
      let cAtkPos = curAtkPos;
      const cDefPos = curDefPos;
      let cDist = curStartDist;
      if (sharedBeforeAdv > 0) {
        const cappedShared = capSelfSteps(sharedBeforeAdv);
        if (typeof cAtkPos === 'number' && typeof cDefPos === 'number' && Math.abs(cAtkPos - cDefPos) === cDist) {
          cAtkPos = stepAdvPass(cAtkPos, cDefPos, cappedShared);
          cDist = Math.abs(cAtkPos - cDefPos);
        } else {
          cDist = cappedShared < cDist ? cDist - cappedShared : Math.min(BOARD_SIZE - 1, Math.max(1, cappedShared - cDist + 1));
        }
      }
      const isAtEdge = typeof cAtkPos === 'number' && (cAtkPos === 0 || cAtkPos === BOARD_SIZE - 1);
      let spec: BeforeMoveSpec | null =
        (rawSpec && rawSpec.minGaugeExtra && !freeGauge && oppGauge != null && oppGauge < effCardCost + rawSpec.minGaugeExtra) ||
        (rawSpec && rawSpec.initiatingOnly && !opts?.isInitiating) ||
        (rawSpec && rawSpec.onlyAtEdge && !isAtEdge)
          ? null
          : rawSpec;
      // Per-gauge spend cards (e.g. Tager Magna Tech Wheel, Chipp Zansei Rouga) scale amount by spare Gauge * perGaugeAmount
      if (spec && spec.perGaugeSpendMax && oppGauge != null) {
        const spareGauge = freeGauge ? spec.perGaugeSpendMax : Math.max(0, oppGauge - effCardCost);
        const countCap = Math.min(spec.perGaugeSpendMax, spareGauge);
        const perAmt = spec.perGaugeAmount ?? 1;
        spec = countCap > 0 ? { ...spec, amount: Math.min(BOARD_SIZE, countCap * perAmt) } : null;
      }

      const freeCritByRange = !!(this.freeCriticalMinRange && opts?.oppExceeded && dist >= this.freeCriticalMinRange);
      const hasCritGauge = this.usesCritical && (forceFreeCrit || freeCritByRange || oppGauge == null || oppGauge >= effCardCost + 1);
      const critLo = hasCritGauge && (card.criticalRangeMinBonus || card.criticalRangeMaxBonus)
        ? Math.max(card.range && card.range[0] === 0 ? 0 : 1, lo + (card.criticalRangeMinBonus ?? 0))
        : lo;
      const critHi = hasCritGauge && (card.criticalRangeMinBonus || card.criticalRangeMaxBonus)
        ? hi + (card.criticalRangeMaxBonus ?? 0)
        : hi;
      const hasRangeBoost = (boostMods?.rangeMaxBonus ?? 0) > 0 || (boostMods?.rangeMinBonus ?? 0) !== 0;
      const rangeExclude = !hasRangeBoost && card.rangeExclude && card.rangeExclude.length > 0 ? card.rangeExclude : null;
      const canDiscardBlockingMinBoost = !!(card.beforeOptionalDiscardOwnBoost && (boostMods?.rangeMinBonus ?? 0) > 0 && boostCount > 0);
      const inBand = (d: number): boolean =>
        (!(rangeExclude && rangeExclude.includes(d)) && ((d >= lo && d <= hi) || (d >= critLo && d <= critHi))) ||
        (canDiscardBlockingMinBoost && d >= baseLo && d <= hi);
      const rawExceedPull = opts?.oppExceeded ? this.beforeOptionalForceSpendForPull : 0;
      const hasSpareForceForPull =
        rawExceedPull > 0 &&
        (freeGauge ||
          (oppGauge != null && oppGauge >= effCardCost + 1) ||
          opts?.oppHandCount == null ||
          opts.oppHandCount >= 2);
      const exceedPull = hasSpareForceForPull ? rawExceedPull : 0;
      const inBandWithExceedPull = (d: number): boolean =>
        inBand(d) || (exceedPull > 0 && d > 1 && inBand(Math.max(1, d - exceedPull)));

      const critSpec =
        !skipCritBeforeMove && hasCritGauge && card.criticalBeforeMove
          ? card.criticalBeforeMove
          : null;
      if (critSpec) {
        const critKind = critSpec.kind === 'advance' ? 'advance' : 'close';
        if (!spec || spec.kind === critKind) {
          // Optional Critical: can hit either without critSpec or with critSpec folded into spec (preserving Tailwind + 1D sim)
          if (this.canReachCore(card, dist, opts, false, forceFreeCrit, true)) return true;
          spec = spec
            ? { ...spec, amount: Math.min(BOARD_SIZE, spec.amount + critSpec.amount), minAmount: (spec.minAmount ?? spec.amount) + critSpec.amount }
            : { kind: critKind, amount: critSpec.amount, upTo: critSpec.upTo };
        } else {
          const baseAmt = spec && (spec.kind === 'close' || spec.kind === 'advance') ? spec.amount : 0;
          const maxCritTotal = critSpec.amount + (spec && spec.kind === critKind ? baseAmt : 0);
          for (let a = 0; a <= maxCritTotal; a++) {
            const landed = distanceAfterFreeMove(cDist, a, critKind);
            if (inBandWithExceedPull(landed)) return true;
          }
        }
      }

      if (spec?.kind === 'teleport') {
        const minLanded = Math.max(1, cDist - spec.amount);
        const maxLanded = Math.min(BOARD_SIZE - 1, cDist + spec.amount);
        return maxLanded >= lo && minLanded <= hi;
      }

      if (spec?.kind === 'adjacent') {
        return inBandWithExceedPull(1);
      }

      if (spec?.kind === 'advance_retreat') {
        const advLanded = Math.min(BOARD_SIZE - 1, distanceAfterFreeMove(cDist, spec.amount + boostAdvance, 'advance'));
        const retLanded = Math.min(BOARD_SIZE - 1, cDist + spec.amount);
        return inBandWithExceedPull(advLanded) || inBandWithExceedPull(retLanded);
      }

      const atkNum = typeof cAtkPos === 'number' ? cAtkPos : null;
      const defNum = typeof cDefPos === 'number' ? cDefPos : null;

      if (card.beforeMoveAsFar && atkNum !== null && defNum !== null && atkNum !== defNum) {
        const step = defNum > atkNum ? 1 : -1;
        let pos = atkNum;
        for (let i = 0; i < BOARD_SIZE; i++) {
          let next = pos + step;
          if (next === defNum) next += step;
          if (next < 0 || next >= BOARD_SIZE) break;
          pos = next;
        }
        const swapped = (atkNum < defNum) !== (pos < defNum);
        if (card.missOnSideSwap && swapped) return false;
        const baseDist = Math.abs(pos - defNum);
        const landed = card.beforeMoveThenClose ? Math.max(1, baseDist - card.beforeMoveThenClose) : baseDist;
        if ((this.sideSwapRangeInclude || card.rangeIncludeIfSideSwapped) && swapped) return true;
        return inBandWithExceedPull(landed);
      }

      if (spec?.kind === 'push_or_pull') {
        const startDist = boostAdvance > 0 ? distanceAfterFreeMove(cDist, boostAdvance, 'advance') : cDist;
        const pullLanded = Math.max(1, startDist - spec.amount);
        const hasCoords = atkNum !== null && defNum !== null && atkNum !== defNum;
        const pushDir = atkNum !== null && defNum !== null && atkNum <= defNum ? 1 : -1;
        const pushEnd = hasCoords && defNum !== null
          ? Math.max(0, Math.min(BOARD_SIZE - 1, defNum + pushDir * spec.amount))
          : Math.min(BOARD_SIZE - 1, startDist + spec.amount);
        const pushLanded = hasCoords && atkNum !== null ? Math.abs(pushEnd - atkNum) : pushEnd;
        return inBandWithExceedPull(pullLanded) || inBandWithExceedPull(pushLanded);
      }

      if (spec?.kind === 'retreat') {
        const maxRetreatDist = atkNum !== null && defNum !== null && atkNum !== defNum
          ? (atkNum < defNum ? defNum : BOARD_SIZE - 1 - defNum)
          : BOARD_SIZE - 1;
        const closeStartDist = boostClose > 0 ? Math.max(1, cDist - boostClose) : cDist;
        const startAmt = spec.upTo ? 0 : (spec.minAmount ?? spec.amount);
        for (let a = startAmt; a <= spec.amount; a++) {
          const landed = Math.min(maxRetreatDist, closeStartDist + capSelfSteps(a));
          if (inBandWithExceedPull(landed)) return true;
        }
        return false;
      }

      if (!spec && boostAdvance === 0 && boostClose === 0) {
        return inBandWithExceedPull(cDist);
      }

      const kind = spec ? spec.kind : (boostAdvance > 0 ? 'advance' : 'close');
      // Sequential boost pre-move: simulate boostAdvance BEFORE a Before: Close card,
      // and boostClose BEFORE a Before: Advance card (e.g., Cammy Dive Kick Boost + Assault).
      const preClose = spec && spec.kind === 'advance' ? boostClose : 0;
      const preBoostAdv = spec && spec.kind === 'close' ? boostAdvance : 0;
      let preEffDist = preClose > 0 ? Math.max(1, cDist - preClose) : cDist;
      let preAtkPos = atkNum;
      let preBoostSwapped = false;
      if (preBoostAdv > 0) {
        if (preAtkPos !== null && defNum !== null && preAtkPos !== defNum) {
          const bDir = preAtkPos < defNum ? 1 : -1;
          let pCur = preAtkPos;
          const bSteps = capSelfSteps(preBoostAdv);
          for (let bs = 0; bs < bSteps; bs++) {
            let next = pCur + bDir;
            if (next === defNum) {
              next += bDir;
              if (next >= 0 && next < BOARD_SIZE) preBoostSwapped = true;
            }
            if (next < 0 || next >= BOARD_SIZE || next === defNum) break;
            pCur = next;
          }
          preAtkPos = pCur;
          preEffDist = Math.abs(preAtkPos - defNum);
        } else {
          const bSteps = capSelfSteps(preBoostAdv);
          preBoostSwapped = bSteps > 0 && bSteps >= preEffDist;
          preEffDist = distanceAfterFreeMove(preEffDist, bSteps, 'advance');
        }
      }
      const addAdv = kind === 'advance' ? boostAdvance : 0;
      const addClose = kind === 'close' ? boostClose : 0;
      const amount = Math.min(BOARD_SIZE, (spec ? spec.amount : 0) + addAdv + addClose);
      const optional = spec ? spec.upTo : false;
      const hasWhirlwind = !!(this.usesWhirlwind && opts?.oppWhirlwindPos != null);
      const wPos = hasWhirlwind ? Number(opts!.oppWhirlwindPos) : -1;

      if (optional && inBandWithExceedPull(preEffDist)) {
        return true;
      }
      const startAmt = optional
        ? 1
        : (spec && spec.minAmount != null && spec.minAmount > 0 && spec.kind === kind
            ? Math.min(amount, spec.minAmount + addAdv + addClose)
            : amount);
      const computeWWAdj = (pos: number, defPos: number, aSteps: number, allowPass: boolean): number => {
        if (!hasWhirlwind || aSteps <= 0) return aSteps;
        const dir = defPos > pos ? 1 : -1;
        let cur = pos;
        let entered = false;
        for (let i = 0; i < aSteps; i++) {
          const prev = cur;
          let next = cur + dir;
          if (next === defPos) {
            if (allowPass) next += dir;
            else break;
          }
          if (next < 0 || next >= BOARD_SIZE) break;
          cur = next;
          if (cur === wPos || (prev < wPos && wPos < cur) || (cur < wPos && wPos < prev)) entered = true;
        }
        return entered ? aSteps + 1 : aSteps;
      };

      for (let a = startAmt; a <= amount; a++) {
        let landedBase: number;
        let swapped: boolean;
        if (preAtkPos !== null && defNum !== null && preAtkPos !== defNum && kind === 'advance') {
          const dir = preAtkPos < defNum ? 1 : -1;
          let pos = preAtkPos;
          if (preClose > 0) {
            for (let cs = 0; cs < preClose; cs++) {
              const next = pos + dir;
              if (next < 0 || next >= BOARD_SIZE || next === defNum) break;
              pos = next;
            }
          }
          const effA = computeWWAdj(pos, defNum, capSelfSteps(a), true);
          swapped = preBoostSwapped;
          for (let step = 0; step < effA; step++) {
            let next = pos + dir;
            if (next === defNum) {
              next += dir;
              if (next >= 0 && next < BOARD_SIZE) swapped = true;
            }
            if (next < 0 || next >= BOARD_SIZE || next === defNum) break;
            pos = next;
          }
          landedBase = Math.abs(pos - defNum);
        } else if (preBoostAdv > 0 && kind === 'close') {
          swapped = preBoostSwapped;
          landedBase = Math.max(1, preEffDist - capSelfSteps(a));
        } else if (atkNum !== null && defNum !== null && atkNum !== defNum && kind === 'close') {
          const effA = computeWWAdj(atkNum, defNum, a, false);
          landedBase = Math.max(1, preEffDist - effA);
          swapped = false;
        } else {
          const effStep = kind === 'advance' ? capSelfSteps(a) : a;
          landedBase = distanceAfterFreeMove(preEffDist, effStep, kind);
          swapped = kind === 'advance' && effStep > 0 && effStep >= preEffDist;
        }
        const landed = landedBase;
        if (card.missOnSideSwap && swapped) continue;
        if ((this.sideSwapRangeInclude || card.rangeIncludeIfSideSwapped) && swapped) return true;
        if (inBandWithExceedPull(landed)) return true;
      }
      return false;
    };

    if (boostInteractiveMove && boostInteractiveMove.kind === 'advance_or_retreat') {
      const cappedAmt = capSelfSteps(Number(boostInteractiveMove.amount) || 2);
      const isOptional = boostInteractiveMove.optional !== false;
      if (cappedAmt <= 0) {
        return checkFromPos(effAtkPos, effDefPos, effectiveDist);
      }
      if (typeof effAtkPos === 'number' && typeof effDefPos === 'number' && Math.abs(effAtkPos - effDefPos) === effectiveDist) {
        const advPos = stepAdvPass(effAtkPos, effDefPos, cappedAmt);
        const retDir = effDefPos > effAtkPos ? -1 : 1;
        const retPos = Math.max(0, Math.min(BOARD_SIZE - 1, effAtkPos + retDir * cappedAmt));
        let testedAny = false;
        if (isOptional) {
          testedAny = true;
          if (checkFromPos(effAtkPos, effDefPos, effectiveDist)) return true;
        }
        if (advPos !== effAtkPos) {
          testedAny = true;
          if (checkFromPos(advPos, effDefPos, Math.abs(advPos - effDefPos))) return true;
        }
        if (retPos !== effAtkPos && retPos !== advPos) {
          testedAny = true;
          if (checkFromPos(retPos, effDefPos, Math.abs(retPos - effDefPos))) return true;
        }
        if (!testedAny) {
          return checkFromPos(effAtkPos, effDefPos, effectiveDist);
        }
        return false;
      }
      if (isOptional && checkFromPos(effAtkPos, effDefPos, effectiveDist)) return true;
      const advDist = cappedAmt < effectiveDist ? effectiveDist - cappedAmt : Math.min(BOARD_SIZE - 1, Math.max(1, cappedAmt - effectiveDist + 1));
      if (checkFromPos(effAtkPos, effDefPos, advDist)) return true;
      return checkFromPos(effAtkPos, effDefPos, Math.min(BOARD_SIZE - 1, effectiveDist + cappedAmt));
    }
    return checkFromPos(effAtkPos, effDefPos, effectiveDist);
  }

  /**
   * Checks whether the opponent can legally set `card` as a Strike right now
   * without triggering an involuntary Wild Swing substitution.
   */
  isStrikeAffordableAndValid(card: CardDescriptor, board: BoardState): boolean {
    const freeEmpty = !!(card.freeIfEmptyHand && (board.oppHandCount == null || board.oppHandCount <= 1));
    const effCost = freeEmpty || (board.oppExceeded && this.gaugeCostsFreeWhenExceeded) ? 0 : card.gaugeCost;
    if (effCost > board.oppGaugeCount) return false;
    if (board.oppInvalidStrikeKeys && board.oppInvalidStrikeKeys.has(card.key)) return false;
    return true;
  }

  /**
   * Computes fighter-aware threat weight in [0, 1.35] for `card`, combining the
   * precomputed kit-relative baseline with live public board modifiers
   * (Exceed-enabled free Ultras, active Fatalities/Astrals, Fuha/Kunai/Normal-range boosts).
   */
  getCardThreatWeight(card: CardDescriptor, board?: BoardState): number {
    if (card.alwaysMiss) return 0;
    let w = card.index >= 0 && card.index < this.baseThreatWeights.length ? this.baseThreatWeights[card.index] : 0;
    if (!board) return w;

    if (
      (card.type === 'ultra' || card.isAstral || card.isFatality) &&
      !this.isStrikeAffordableAndValid(card, board)
    ) {
      return 0.2;
    }
    if (board.oppExceeded && this.gaugeCostsFreeWhenExceeded && (card.type === 'ultra' || card.isAstral)) {
      w += 0.3;
    }
    if (card.isFatality && board.ourLife <= (card.fatalityThreshold ?? 8)) {
      w += 0.4;
    }
    if (card.isAstral && this.isStrikeAffordableAndValid(card, board)) {
      w += 0.35;
    }
    if (card.type === 'ultra' && this.isStrikeAffordableAndValid(card, board) && board.ourLife <= card.pow) {
      w += 0.25;
    }
    if (card.fuhaRangeMaxBonus && (board.oppExceeded || (board.oppFuhaCount ?? 0) > 0)) {
      w += 0.15;
    }
    if (card.kunaiRangeMaxPer && (board.oppKunai ?? 0) > 0) {
      w += 0.12;
    }
    if (
      card.type === 'normal' &&
      ((board.oppBoostMods?.normalsRangeBonus ?? 0) > 0 ||
        (board.oppBoostMods?.normalsRangeMinBonus ?? 0) > 0 ||
        (board.oppBoostMods?.grantsNormalsBeforeAdvance ?? 0) > 0)
    ) {
      w += 0.15;
    }
    return Math.min(1.35, w);
  }

  /**
   * Fighter-aware threat predicate replacing flat `pow >= 5 || spd >= 5 || ultra` cutoffs.
   */
  isStrongThreatCard(card: CardDescriptor, board?: BoardState): boolean {
    if (card.alwaysMiss) return false;
    if (board && !this.isStrikeAffordableAndValid(card, board)) return false;
    return this.getCardThreatWeight(card, board) >= 0.48;
  }
}
