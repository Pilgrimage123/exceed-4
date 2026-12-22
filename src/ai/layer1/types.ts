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
  readonly initiatingOnly?: boolean;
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
  readonly criticalBeforeMove?: BeforeMoveSpec | null;
  readonly criticalRangeMinBonus?: number;
  readonly criticalRangeMaxBonus?: number;
  readonly kunaiRangeMaxPer?: number;
  readonly kunaiRangeSpendMax?: number;
  readonly rangeMaxBonusIfInitiating: number;
  readonly fuhaRangeMaxBonus?: number;
  readonly rangeIncludeIfSideSwapped?: boolean;
  readonly missOnSideSwap?: boolean;
  readonly freeIfEmptyHand?: boolean;
  readonly movesEddieToSelf?: boolean;
  readonly dynamicRangeMaxPerBoost?: number;
  readonly dynamicRangeMaxIfAnyBoost?: number;
  readonly boostCancelable?: boolean;
  readonly boostGaugeBattery?: boolean;
  readonly boostIsDefensiveTrap?: boolean;
}

export interface ActiveBoostRangeMods {
  readonly grantsNormalsBeforeAdvance?: number;
  readonly grantsBeforeAdvance?: number;
  readonly wallJumpEdgeBonus?: boolean;
  readonly grantsBeforeClose?: number;
  readonly grantsBeforeCloseWithBonus?: number | { readonly amount?: number };
  readonly grantsBeforeRetreat?: number;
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
  /** Public continuous-boost range modifiers currently active on the opponent. */
  readonly oppBoostMods?: ActiveBoostRangeMods;
  /** Cards currently invalidated as Strikes by character passives (e.g., Exceeded Nagoriyuki Specials). */
  readonly oppInvalidStrikeKeys?: ReadonlySet<string>;
  readonly oppFuhaCount?: number;
  readonly oppKunai?: number;
  readonly oppHandCount?: number;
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
  // Conditional "Before: If you are at the edge, ..." is position-dependent and cannot be evaluated position-free.
  if (/^\s*If\s+you\s+are\s+at\s+the\s+edge\b/i.test(firstSentence)) return null;
  // Conditional "Before: If you initiated, ..." grants reach only when initiating.
  const initOnly = /^\s*If\s+you\s+initiated\b/i.test(firstSentence);
  // Skip deferred scaling Gauge-spend Before clauses (e.g., Tager Genesic/Magna Tech Wheel, Chipp Zansei Rouga).
  if (/^\s*Spend\s+up\s+to\s+\[\d+\]/i.test(firstSentence)) return null;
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
  if (match[3]) {
    return { kind, amount: parseInt(match[3], 10), upTo: true, ...(initOnly ? { initiatingOnly: true } : {}) };
  }
  if (match[4] && match[5]) {
    return { kind, amount: Math.max(parseInt(match[4], 10), parseInt(match[5], 10)), upTo: true, ...(initOnly ? { initiatingOnly: true } : {}) };
  }
  if (match[6]) {
    return { kind, amount: parseInt(match[6], 10), upTo: isMay, ...(initOnly ? { initiatingOnly: true } : {}) };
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
  readonly usesOverdrive: boolean;
  readonly usesCritical: boolean;
  readonly wildSwingDeckPurge: boolean;
  readonly gaugeCostsFreeWhenExceeded: boolean;
  readonly sideSwapRangeInclude: boolean;
  readonly exceedAttackRangeBonus: number;
  readonly exceedInitiatingBeforeAdvance: number;
  readonly beforeOptionalForceSpendForPull: number;
  readonly exceedCost: number;

  constructor(params: {
    characterKey: string;
    characterName: string;
    cards: readonly Omit<CardDescriptor, 'index'>[];
    specialsRangeFromEddie?: boolean;
    usesOverdrive?: boolean;
    usesCritical?: boolean;
    wildSwingDeckPurge?: boolean;
    gaugeCostsFreeWhenExceeded?: boolean;
    sideSwapRangeInclude?: boolean;
    exceedAttackRangeBonus?: number;
    exceedInitiatingBeforeAdvance?: number;
    beforeOptionalForceSpendForPull?: number;
    exceedCost?: number;
  }) {
    this.characterKey = params.characterKey;
    this.characterName = params.characterName;
    this.specialsRangeFromEddie = !!params.specialsRangeFromEddie;
    this.usesOverdrive = !!params.usesOverdrive;
    this.usesCritical = !!params.usesCritical;
    this.wildSwingDeckPurge = !!params.wildSwingDeckPurge;
    this.gaugeCostsFreeWhenExceeded = !!params.gaugeCostsFreeWhenExceeded;
    this.sideSwapRangeInclude = !!params.sideSwapRangeInclude;
    this.exceedAttackRangeBonus = params.exceedAttackRangeBonus ?? 0;
    this.exceedInitiatingBeforeAdvance = params.exceedInitiatingBeforeAdvance ?? 0;
    this.beforeOptionalForceSpendForPull = params.beforeOptionalForceSpendForPull ?? 0;
    this.exceedCost = params.exceedCost ?? 3;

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
      ourPos?: number;
      oppPos?: number;
      attackerPos?: number;
      defenderPos?: number;
      oppFuhaCount?: number;
      oppKunai?: number;
      oppBoostCount?: number;
      oppGaugeCount?: number;
      oppExceeded?: boolean;
    },
  ): boolean {
    if (card.alwaysMiss || (!card.range && !card.rangeIncludeIfSideSwapped)) return false;

    const effectiveDist =
      this.specialsRangeFromEddie &&
      card.type !== 'normal' &&
      !card.movesEddieToSelf &&
      opts?.oppEddiePos != null &&
      opts?.ourPos != null
        ? Math.abs(opts.oppEddiePos - opts.ourPos)
        : dist;

    const boostMods = opts?.boostMods;
    const boostCount = opts?.oppBoostCount ?? 0;
    const dynRangeBonus =
      (card.dynamicRangeMaxPerBoost ? card.dynamicRangeMaxPerBoost * boostCount : 0) +
      (card.dynamicRangeMaxIfAnyBoost && boostCount > 0 ? card.dynamicRangeMaxIfAnyBoost : 0);
    const rangeBonus =
      (opts?.isInitiating ? card.rangeMaxBonusIfInitiating : 0) +
      (opts?.oppExceeded ? this.exceedAttackRangeBonus : 0) +
      ((opts?.oppExceeded || (opts?.oppFuhaCount ?? 0) > 0) ? (card.fuhaRangeMaxBonus ?? 0) : 0) +
      (card.kunaiRangeMaxPer && (opts?.oppKunai ?? 0) > 0
        ? card.kunaiRangeMaxPer * Math.min(card.kunaiRangeSpendMax ?? 2, opts?.oppKunai ?? 0)
        : 0) +
      dynRangeBonus +
      (boostMods?.rangeMaxBonus ?? 0) +
      (card.type === 'normal' ? (boostMods?.normalsRangeBonus ?? 0) : 0);

    const lo = card.range
      ? Math.max(
          card.range[0] === 0 ? 0 : 1,
          card.range[0] +
            (card.type === 'normal' ? (boostMods?.normalsRangeMinBonus ?? 0) : 0) +
            (boostMods?.rangeMinBonus ?? 0),
        )
      : 99;
    const hi = card.range ? card.range[1] + rangeBonus : -1;

    const exceedInitAdv = opts?.oppExceeded && opts?.isInitiating ? this.exceedInitiatingBeforeAdvance : 0;
    const boostCloseBonus =
      typeof boostMods?.grantsBeforeCloseWithBonus === 'number'
        ? boostMods.grantsBeforeCloseWithBonus
        : Number(boostMods?.grantsBeforeCloseWithBonus?.amount) || 0;
    const boostAdvance =
      (card.type === 'normal' ? (boostMods?.grantsNormalsBeforeAdvance ?? 0) : 0) +
      (boostMods?.grantsBeforeAdvance ?? 0) +
      (boostMods?.wallJumpEdgeBonus && (opts?.oppPos === 0 || opts?.oppPos === BOARD_SIZE - 1) ? 2 : 0) +
      exceedInitAdv;
    const boostClose = (boostMods?.grantsBeforeClose ?? 0) + boostCloseBonus;
    const boostRetreat = boostMods?.grantsBeforeRetreat ?? 0;
    const oppGauge = opts?.oppGaugeCount;
    const freeGauge = !!(opts?.oppExceeded && this.gaugeCostsFreeWhenExceeded);
    const effCardCost = freeGauge ? 0 : card.gaugeCost;
    const rawSpec = card.beforeMove;
    const spec =
      (rawSpec && rawSpec.minGaugeExtra && oppGauge != null && oppGauge < effCardCost + rawSpec.minGaugeExtra) ||
      (rawSpec && rawSpec.initiatingOnly && !opts?.isInitiating)
        ? null
        : rawSpec;
    const hasCritGauge = this.usesCritical && (oppGauge == null || oppGauge >= effCardCost + 1);
    const critLo = hasCritGauge && (card.criticalRangeMinBonus || card.criticalRangeMaxBonus)
      ? Math.max(card.range && card.range[0] === 0 ? 0 : 1, lo + (card.criticalRangeMinBonus ?? 0))
      : lo;
    const critHi = hasCritGauge && (card.criticalRangeMinBonus || card.criticalRangeMaxBonus)
      ? hi + (card.criticalRangeMaxBonus ?? 0)
      : hi;
    const inBand = (d: number): boolean => (d >= lo && d <= hi) || (d >= critLo && d <= critHi);
    const critSpec =
      hasCritGauge && card.criticalBeforeMove
        ? card.criticalBeforeMove
        : null;
    if (critSpec) {
      const critKind = critSpec.kind === 'advance' ? 'advance' : 'close';
      const baseAmt = spec && (spec.kind === 'close' || spec.kind === 'advance') ? spec.amount : 0;
      const maxCritTotal = critSpec.amount + (spec && spec.kind === critKind ? baseAmt : 0);
      for (let a = 0; a <= maxCritTotal; a++) {
        const landedBase = distanceAfterFreeMove(effectiveDist, a, critKind);
        const landed = boostRetreat > 0 ? Math.min(BOARD_SIZE - 1, landedBase + boostRetreat) : landedBase;
        if (inBand(landed)) return true;
      }
    }

    if (spec?.kind === 'teleport') {
      const minLanded = Math.max(1, effectiveDist - spec.amount);
      const maxLanded = Math.min(BOARD_SIZE - 1, effectiveDist + spec.amount + boostRetreat);
      return maxLanded >= lo && minLanded <= hi;
    }

    if (spec?.kind === 'adjacent') {
      const landed = Math.min(BOARD_SIZE - 1, 1 + boostRetreat);
      return landed >= lo && landed <= hi;
    }

    if (spec?.kind === 'advance_retreat') {
      const advLanded = Math.min(BOARD_SIZE - 1, distanceAfterFreeMove(effectiveDist, spec.amount + boostAdvance, 'advance') + boostRetreat);
      const retLanded = Math.min(BOARD_SIZE - 1, effectiveDist + spec.amount + boostRetreat);
      return (advLanded >= lo && advLanded <= hi) || (retLanded >= lo && retLanded <= hi);
    }

    if (spec?.kind === 'push_or_pull') {
      const startDist = boostAdvance > 0 ? distanceAfterFreeMove(effectiveDist, boostAdvance, 'advance') : effectiveDist;
      const pullLanded = Math.min(BOARD_SIZE - 1, Math.max(1, startDist - spec.amount) + boostRetreat);
      const pushLanded = Math.min(BOARD_SIZE - 1, startDist + spec.amount + boostRetreat);
      return (pullLanded >= lo && pullLanded <= hi) || (pushLanded >= lo && pushLanded <= hi);
    }

    if (spec?.kind === 'retreat') {
      const atkP = opts?.attackerPos ?? opts?.oppPos;
      const defP = opts?.defenderPos ?? opts?.ourPos;
      const hasCoords = typeof atkP === 'number' && typeof defP === 'number' && atkP !== defP;
      const maxRetreatDist = hasCoords
        ? (atkP < defP ? defP : BOARD_SIZE - 1 - defP)
        : BOARD_SIZE - 1;
      const closeStartDist = boostClose > 0 ? Math.max(1, effectiveDist - boostClose) : effectiveDist;
      const startAmt = spec.upTo ? 0 : (spec.minAmount ?? spec.amount);
      for (let a = startAmt; a <= spec.amount; a++) {
        const landed = Math.min(maxRetreatDist, closeStartDist + a + boostRetreat);
        if (inBand(landed)) return true;
      }
      return false;
    }

    if (!spec && boostAdvance === 0 && boostClose === 0 && boostRetreat === 0) {
      if (inBand(effectiveDist)) return true;
      const exceedPull = opts?.oppExceeded ? this.beforeOptionalForceSpendForPull : 0;
      if (exceedPull > 0 && effectiveDist > 1) {
        return inBand(Math.max(1, effectiveDist - exceedPull));
      }
      return false;
    }

    if (!spec && boostAdvance === 0 && boostClose === 0 && boostRetreat > 0) {
      const atkP = opts?.attackerPos ?? opts?.oppPos;
      const defP = opts?.defenderPos ?? opts?.ourPos;
      const hasCoords = typeof atkP === 'number' && typeof defP === 'number' && atkP !== defP;
      const maxRetreatDist = hasCoords
        ? (atkP < defP ? defP : BOARD_SIZE - 1 - defP)
        : BOARD_SIZE - 1;
      const retreatedDist = Math.min(maxRetreatDist, effectiveDist + boostRetreat);
      return inBand(retreatedDist);
    }

    const kind = spec ? spec.kind : (boostAdvance > 0 ? 'advance' : 'close');
    const preClose = spec && spec.kind === 'advance' ? boostClose : 0;
    const preEffDist = preClose > 0 ? Math.max(1, effectiveDist - preClose) : effectiveDist;
    const amount = Math.min(BOARD_SIZE, (spec ? spec.amount : 0) + (kind === 'advance' ? boostAdvance : kind === 'close' ? boostClose : 0));
    const optional = spec ? spec.upTo : false;
    const atkP = opts?.attackerPos ?? opts?.oppPos;
    const defP = opts?.defenderPos ?? opts?.ourPos;
    const hasCoords = typeof atkP === 'number' && typeof defP === 'number' && atkP !== defP;

    if (optional && inBand(preEffDist)) {
      return true;
    }
    const exceedPull = opts?.oppExceeded ? this.beforeOptionalForceSpendForPull : 0;
    const startAmt = optional
      ? 1
      : (spec && spec.minAmount != null && spec.minAmount > 0 && spec.kind === kind
          ? Math.min(amount, spec.minAmount + (kind === 'advance' ? boostAdvance : kind === 'close' ? boostClose : 0))
          : amount);
    for (let a = startAmt; a <= amount; a++) {
      let landedBase: number;
      let swapped: boolean;
      if (hasCoords && kind === 'advance') {
        const dir = atkP < defP ? 1 : -1;
        let pos = atkP;
        if (preClose > 0) {
          for (let cs = 0; cs < preClose; cs++) {
            const next = pos + dir;
            if (next < 0 || next >= BOARD_SIZE || next === defP) break;
            pos = next;
          }
        }
        swapped = false;
        for (let step = 0; step < a; step++) {
          let next = pos + dir;
          if (next === defP) { next += dir; if (next >= 0 && next < BOARD_SIZE) swapped = true; }
          if (next < 0 || next >= BOARD_SIZE || next === defP) break;
          pos = next;
        }
        landedBase = Math.abs(pos - defP);
      } else {
        landedBase = distanceAfterFreeMove(preEffDist, a, kind);
        swapped = kind === 'advance' && a > 0 && a >= preEffDist;
      }
      const landed = boostRetreat > 0 ? Math.min(BOARD_SIZE - 1, landedBase + boostRetreat) : landedBase;
      if (card.missOnSideSwap && swapped) continue;
      if ((this.sideSwapRangeInclude || card.rangeIncludeIfSideSwapped) && swapped) return true;
      if (inBand(landed)) return true;
      if (exceedPull > 0 && landed > 1 && inBand(Math.max(1, landed - exceedPull))) return true;
    }
    return false;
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
}
