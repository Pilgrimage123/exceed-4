/**
 * Exceed Fighting System — Layer 1: Bayesian Behavioral Update Module
 *
 * Updates per-card hand occupancy log-weights from publicly observable neutral and
 * combat actions without ever violating hard zone conservation constraints.
 *
 * Implements concrete likelihood heuristics for four pro-level Exceed tells:
 *  1. Paid Move into Range 1 instead of Striking (close-range commitment tell)
 *  2. Prepare or Change Cards while standing inside our threat range (bricked-hand tell)
 *  3. Force Discard of a specific card (Block/Focus defense discard, EX-pair preservation,
 *     and 2-Force Ultra economy tells)
 *  4. Strike Initiation at a specific distance (effective-range & Gauge affordability tell)
 */

import { BeliefState } from './belief-state.ts';
import { BoardState, CardDescriptor, CardPool, ObservedAction } from './types.ts';

export interface BayesianTellParams {
  // Tell 1: Paid Move (especially into Range 1 or retreating to Range 3-5) instead of Striking
  readonly moveTargetRangeBoost: number;
  readonly moveRange1FinishBonus: number;
  readonly moveRangedRetreatBonus: number;
  readonly movePrevRangePenalty: number;
  readonly moveForceCommitmentScale: number;

  // Tell 2: Prepare / Change Cards inside our threat range
  readonly passiveInThreatViablePenalty: number;
  readonly passiveInThreatDefensePenalty: number;
  readonly passiveInThreatDeadRangeBoost: number;
  readonly passiveOutOfThreatScale: number;
  readonly prepareCloseSpecialPenalty: number;

  // Tell 3: Force Discard of specific card X
  readonly discardBlockThreatAltBoost: number;
  readonly discardViableExBreakPenalty: number;
  readonly discardDeadSingletonNudge: number;
  readonly discardUltraEconomyNudge: number;
  readonly discardDefensiveDuplicateBoost: number;

  // Tell 4: Strike Initiation at specific distance d
  readonly strikeInRangeBoost: number;
  readonly strikeFastPowerBonus: number;
  readonly strikeOutOfRangePenalty: number;
  readonly strikeAlwaysMissPenalty: number;
  readonly strikeUnaffordableUltraPenalty: number;

  // Bonus Tell: Non-strike Boost played (split by Cancel / passive battery / trap semantics)
  readonly boostPlayedCurrentRangePenalty: number;
  readonly boostCancelCommittedBonus: number;
  readonly boostCancelCommittedOffRangePenalty: number;
  readonly boostPassiveTrapDefenseBonus: number;
  readonly boostCancelDeclinedPenalty: number;
  readonly boostCancelDeclinedHoldBonus: number;
  readonly maxBoostTellDelta: number;

  // Tell 5: Declining Exceed while healthy and holding >= exceedCost Gauge -> affordable high-Gauge Ultra signal
  readonly exceedDeclinedUltraBoost: number;
}

const DEFAULT_TELL_PARAMS: BayesianTellParams = Object.freeze({
  moveTargetRangeBoost: 0.65,
  moveRange1FinishBonus: 0.25,
  moveRangedRetreatBonus: 0.28,
  movePrevRangePenalty: -0.55,
  moveForceCommitmentScale: 0.2,

  passiveInThreatViablePenalty: -0.75,
  passiveInThreatDefensePenalty: -0.4,
  passiveInThreatDeadRangeBoost: 0.35,
  passiveOutOfThreatScale: 0.35,
  prepareCloseSpecialPenalty: -0.18,

  discardBlockThreatAltBoost: 0.45,
  discardViableExBreakPenalty: -0.6,
  discardDeadSingletonNudge: -0.1,
  discardUltraEconomyNudge: -0.08,
  discardDefensiveDuplicateBoost: 0.2,

  strikeInRangeBoost: 0.95,
  strikeFastPowerBonus: 0.2,
  strikeOutOfRangePenalty: -1.35,
  strikeAlwaysMissPenalty: -1.85,
  strikeUnaffordableUltraPenalty: -1.65,

  boostPlayedCurrentRangePenalty: -0.35,
  boostCancelCommittedBonus: 0.75,
  boostCancelCommittedOffRangePenalty: -0.25,
  boostPassiveTrapDefenseBonus: 0.25,
  boostCancelDeclinedPenalty: -0.35,
  boostCancelDeclinedHoldBonus: 0.15,
  maxBoostTellDelta: 0.85,

  exceedDeclinedUltraBoost: 0.28,
});

export interface BeliefUpdateReport {
  /** Cloned and updated BeliefState (input state is never mutated). */
  readonly state: BeliefState;
  /** Per-card log-weight deltas actually applied (key -> delta). */
  readonly logDeltas: Readonly<Record<string, number>>;
  /** Human-readable diagnostic summary of the tell applied. */
  readonly summary: string;
}

export function isStrongThreatCard(
  card: CardDescriptor,
  pool?: CardPool,
  board?: BoardState,
): boolean {
  if (card.alwaysMiss) return false;
  if (pool) return pool.isStrongThreatCard(card, board);
  return card.pow >= 5 || card.spd >= 5 || card.type === 'ultra';
}

function getCardThreatWeight(
  card: CardDescriptor,
  pool: CardPool,
  board: BoardState,
): number {
  return pool.getCardThreatWeight(card, board);
}

function buildReachOpts(board: BoardState, isInitiating: boolean) {
  return {
    isInitiating,
    boostMods: board.oppBoostMods,
    oppEddiePos: board.oppEddiePos,
    oppWhirlwindPos: board.oppWhirlwindPos,
    oppBoostCount: board.oppBoostCount,
    oppHandCount: board.oppHandCount,
    ourPos: board.ourPos,
    oppPos: board.oppPos,
    oppFuhaCount: board.oppFuhaCount,
    oppKunai: board.oppKunai,
    oppGaugeCount: board.oppGaugeCount,
    oppExceeded: board.oppExceeded,
  };
}

function isDefensiveStaple(card: CardDescriptor): boolean {
  return card.isDefensive || card.alwaysMiss;
}

export class BayesianUpdater {
  readonly params: BayesianTellParams;

  constructor(params: Partial<BayesianTellParams> = {}) {
    this.params = Object.freeze({ ...DEFAULT_TELL_PARAMS, ...params });
  }

  /**
   * Pure Bayesian behavioral likelihood update: clones `state`, adjusts log-weights
   * ONLY on unconstrained, non-excluded unknown cards, and validates invariants.
   */
  updateBeliefs(
    state: BeliefState,
    action: ObservedAction,
    board: BoardState,
  ): BeliefUpdateReport {
    const next = state.clone();
    const unknown = next.computeUnknownPool();
    const logDeltas: Record<string, number> = {};

    const applyDelta = (idx: number, delta: number) => {
      if (delta === 0) return;
      if (unknown[idx] === 0 || next.excludedFromHand[idx] === 1) return;
      const before = next.logWeights[idx];
      next.adjustLogWeight(idx, delta);
      const applied = next.logWeights[idx] - before;
      if (Math.abs(applied) > 1e-12) {
        const key = next.pool.cards[idx].key;
        logDeltas[key] = (logDeltas[key] ?? 0) + applied;
      }
    };

    let summary = '';

    switch (action.type) {
      case 'move_paid':
        summary = this.applyMovePaidTell(next, action, board, applyDelta);
        this.maybeApplyExceedDeclinedNudge(next, board, applyDelta, 0.7);
        break;
      case 'prepare':
        summary = this.applyPassiveNeutralTell(next, 'prepare', board, applyDelta);
        this.maybeApplyExceedDeclinedNudge(next, board, applyDelta, 1.0);
        break;
      case 'change_cards':
        summary = this.applyPassiveNeutralTell(next, 'change_cards', board, applyDelta);
        this.maybeApplyExceedDeclinedNudge(next, board, applyDelta, 0.75);
        break;
      case 'force_discard':
        summary = this.applyForceDiscardTell(next, action, board, unknown, applyDelta);
        break;
      case 'strike_initiated':
        summary = this.applyStrikeInitiatedTell(next, action, board, applyDelta);
        break;
      case 'boost_played':
        summary = this.applyBoostPlayedTell(next, action, board, applyDelta);
        if (!action.canceled) {
          this.maybeApplyExceedDeclinedNudge(next, board, applyDelta, 0.65);
        }
        break;
      case 'exceed_declined':
        summary = this.applyExceedDeclinedTell(next, board, applyDelta);
        break;
    }

    next.assertInvariants();
    return { state: next, logDeltas, summary };
  }

  // =========================================================================
  // Tell 1: Paid Move (e.g., spending Force to Move into Range 1 instead of Striking)
  // =========================================================================
  private applyMovePaidTell(
    state: BeliefState,
    action: Extract<ObservedAction, { type: 'move_paid' }>,
    board: BoardState,
    applyDelta: (idx: number, delta: number) => void,
  ): string {
    const p = this.params;
    const pool = state.pool;
    // Higher Force spent signals stronger hand commitment to the destination distance.
    const commitmentMult = 1 + p.moveForceCommitmentScale * Math.max(0, action.forceSpent - 1);
    const isRange1Commitment = action.toDist === 1 && action.fromDist > 1;
    const isRangedRetreatCommitment =
      action.fromDist <= 2 && action.toDist >= 3 && board.oppLife > 10;

    for (let i = 0; i < pool.size; i++) {
      const card = pool.cards[i];
      if (!pool.isStrikeAffordableAndValid(card, board)) {
        // Unaffordable Ultra: cannot justify spending Force for an immediate Range-1 Strike.
        continue;
      }

      const reachOpts = buildReachOpts(board, true);
      const reachesTarget = pool.canReach(card, action.toDist, reachOpts);
      const reachedPrev = pool.canReach(card, action.fromDist, reachOpts);
      const threatWeight = getCardThreatWeight(card, pool, board);
      const isRangedThreat = !!(
        card.range &&
        card.range[1] >= 3 &&
        (card.type === 'special' || card.type === 'ultra' || card.pow >= 5)
      );

      if (reachesTarget && !reachedPrev) {
        // Primary signal: card was dead at fromDist and becomes live at toDist.
        let boost = p.moveTargetRangeBoost * commitmentMult * (0.85 + 0.3 * threatWeight);
        if (isRange1Commitment && (pool.isStrongThreatCard(card, board) || card.range?.[1] === 1)) {
          boost += p.moveRange1FinishBonus * (0.75 + 0.45 * threatWeight);
        } else if (isRangedRetreatCommitment && isRangedThreat) {
          // Non-lethal retreat from Range 1-2 to Range 3-5 signals ranged Specials / Spike
          boost += p.moveRangedRetreatBonus * (0.75 + 0.35 * threatWeight);
        }
        applyDelta(i, boost);
      } else if (reachesTarget && reachedPrev) {
        // Mildly positive if entering Range 1 improves pressure (e.g. Grasp/Assault/Sweep overlap),
        // or if retreating to Range 3-5 while healthy signals ranged Special/Spike comfort.
        if (isRange1Commitment && (card.spd >= pool.kitP75Spd || pool.isStrongThreatCard(card, board))) {
          applyDelta(i, p.moveRange1FinishBonus * (0.45 + 0.3 * threatWeight));
        } else if (isRangedRetreatCommitment && isRangedThreat) {
          applyDelta(i, p.moveRangedRetreatBonus * 0.5);
        }
      } else if (!reachesTarget && reachedPrev) {
        // Strong negative evidence: they paid Force to walk OUT of this card's range
        // instead of striking with it from fromDist.
        applyDelta(i, p.movePrevRangePenalty * commitmentMult * (0.85 + 0.25 * threatWeight));
      }
    }

    return (
      `Tell 1 [move_paid]: Force=${action.forceSpent}, Range ${action.fromDist} -> ${action.toDist}` +
      (isRange1Commitment
        ? ' (Range 1 close-combat commitment)'
        : isRangedRetreatCommitment
          ? ' (Range 3+ zoning retreat commitment)'
          : '')
    );
  }

  // =========================================================================
  // Tell 2: Prepare or Change Cards while standing inside our threat range
  // =========================================================================
  private applyPassiveNeutralTell(
    state: BeliefState,
    kind: 'prepare' | 'change_cards',
    board: BoardState,
    applyDelta: (idx: number, delta: number) => void,
  ): string {
    const p = this.params;
    const pool = state.pool;
    const inOurThreatRange = board.ourThreatRanges.includes(board.currentDist);
    // Taking a passive turn INSIDE our threat range is far more informative than at safe distance.
    const threatScale = inOurThreatRange ? 1.0 : p.passiveOutOfThreatScale;
    // Change Cards is an even stronger admission of a bricked hand than Prepare.
    const actionScale = kind === 'change_cards' ? 1.15 : 1.0;
    const reachOpts = buildReachOpts(board, true);
    const isCloseNonLethalPrepare =
      kind === 'prepare' && board.currentDist <= 2 && board.oppLife > 10 && board.ourLife > 10;

    for (let i = 0; i < pool.size; i++) {
      const card = pool.cards[i];
      const affordable = pool.isStrikeAffordableAndValid(card, board);
      const reachesNow = affordable && pool.canReach(card, board.currentDist, reachOpts);

      if (reachesNow) {
        const threatWeight = 0.78 + 0.45 * getCardThreatWeight(card, pool, board);
        let delta = p.passiveInThreatViablePenalty * threatWeight * threatScale * actionScale;
        if (isCloseNonLethalPrepare && card.type === 'special' && pool.isStrongThreatCard(card, board)) {
          delta += p.prepareCloseSpecialPenalty;
        }
        applyDelta(i, delta);
      } else if (isDefensiveStaple(card)) {
        // If standing in threat range and spending Change Cards, slightly less likely they're
        // comfortably sitting on defensive answers (more modest for Prepare, which may bait us).
        const defScale = kind === 'change_cards' ? 1.0 : isCloseNonLethalPrepare ? 0.25 : 0.5;
        applyDelta(i, p.passiveInThreatDefensePenalty * threatScale * defScale);
      } else {
        // Off-range attacks or unaffordable Ultras explain why they couldn't initiate.
        const rangedBoost =
          isCloseNonLethalPrepare && card.range && card.range[1] >= 3 ? 0.12 : 0;
        applyDelta(i, p.passiveInThreatDeadRangeBoost * threatScale * actionScale + rangedBoost);
      }
    }

    return (
      `Tell 2 [${kind}]: dist=${board.currentDist}, ` +
      (inOurThreatRange
        ? 'inside our threat range (strong bricked-hand signal)'
        : 'outside our threat range (mild setup signal)')
    );
  }

  // =========================================================================
  // Tell 5: Declining Exceed while holding >= exceedCost Gauge and healthy
  // =========================================================================
  private maybeApplyExceedDeclinedNudge(
    state: BeliefState,
    board: BoardState,
    applyDelta: (idx: number, delta: number) => void,
    scale: number,
  ): number {
    const exceedCost = board.oppExceedCost ?? 0;
    if (
      board.oppExceeded ||
      exceedCost <= 0 ||
      board.oppGaugeCount < exceedCost ||
      board.oppLife <= 10
    ) {
      return 0;
    }
    const pool = state.pool;
    const baseBoost = this.params.exceedDeclinedUltraBoost * scale;
    let bumped = 0;
    for (let i = 0; i < pool.size; i++) {
      const card = pool.cards[i];
      if (card.type !== 'ultra' || card.gaugeCost < 2) continue;
      if (!pool.isStrikeAffordableAndValid(card, board)) continue;
      // Higher-Gauge Ultras (3G-4G) are the strongest reason to hold Gauge instead of Exceeding
      const tierMult = card.gaugeCost >= 3 ? 1.0 : 0.65;
      applyDelta(i, baseBoost * tierMult);
      bumped++;
    }
    return bumped;
  }

  private applyExceedDeclinedTell(
    state: BeliefState,
    board: BoardState,
    applyDelta: (idx: number, delta: number) => void,
  ): string {
    const bumped = this.maybeApplyExceedDeclinedNudge(state, board, applyDelta, 1.0);
    return `Tell 5 [exceed_declined]: Gauge=${board.oppGaugeCount}/${board.oppExceedCost ?? '?'}, up-weighted ${bumped} affordable Ultra(s)`;
  }

  // =========================================================================
  // Tell 3: Discarding a specific card X as Force (Block pitch / EX break / Ultra economy)
  // =========================================================================
  private applyForceDiscardTell(
    state: BeliefState,
    action: Extract<ObservedAction, { type: 'force_discard' }>,
    board: BoardState,
    unknown: Uint8Array,
    applyDelta: (idx: number, delta: number) => void,
  ): string {
    const p = this.params;
    const pool = state.pool;
    const discIdx = pool.indexOf(action.discardedKey);
    const discCard = pool.cards[discIdx];
    const evalDist = action.targetDist ?? board.currentDist;
    const inThreat = board.ourThreatRanges.includes(evalDist);
    const remainingUnknownCopies = unknown[discIdx];

    const notes: string[] = [];

    const reachOpts = buildReachOpts(board, true);
    // Sub-case A: Discarding a premium defensive staple (Block / Focus)
    if (isDefensiveStaple(discCard)) {
      if (inThreat || board.oppLife <= 12) {
        // Pitching Block/Focus under pressure signals either a redundant 2nd copy or a kit-strong threat.
        if (remainingUnknownCopies > 0) {
          applyDelta(discIdx, p.discardDefensiveDuplicateBoost);
          notes.push('redundant defensive copy plausible');
        }
        for (let i = 0; i < pool.size; i++) {
          if (i === discIdx) continue;
          const other = pool.cards[i];
          if (
            pool.isStrikeAffordableAndValid(other, board) &&
            pool.canReach(other, evalDist, reachOpts) &&
            pool.isStrongThreatCard(other, board)
          ) {
            const tw = getCardThreatWeight(other, pool, board);
            applyDelta(i, p.discardBlockThreatAltBoost * (0.75 + 0.4 * tw));
          }
        }
        notes.push(`pitched ${discCard.name} under pressure -> boosted Range-${evalDist} threats`);
      } else {
        applyDelta(discIdx, p.discardDeadSingletonNudge);
        notes.push(`pitched ${discCard.name} safely out of threat`);
      }
    }
    // Sub-case B: 2-Force Ultra efficiency pitch
    else if (discCard.forceValue === 2 && (action.forceNeeded >= 2 || !pool.isStrikeAffordableAndValid(discCard, board))) {
      // Pro players routinely pitch an unaffordable Ultra for 2 Force; minimal negative read on 2nd copy.
      applyDelta(discIdx, p.discardUltraEconomyNudge);
      notes.push(`2-Force Ultra economy pitch (${discCard.name})`);
    }
    // Sub-case C: EX-pair preservation read on a live attack card
    else {
      const discWasViable =
        pool.isStrikeAffordableAndValid(discCard, board) &&
        pool.canReach(discCard, evalDist, reachOpts);

      if (discWasViable && remainingUnknownCopies > 0) {
        // Pitching a live threat at evalDist strongly argues against breaking an EX pair.
        const tw = getCardThreatWeight(discCard, pool, board);
        applyDelta(discIdx, p.discardViableExBreakPenalty * (0.85 + 0.25 * tw));
        notes.push(
          `pitched live ${discCard.name} -> penalized remaining copy (unlikely to break EX pair)`,
        );
      } else {
        applyDelta(discIdx, p.discardDeadSingletonNudge);
        notes.push(`pitched off-range/low-priority ${discCard.name}`);
      }
    }

    return `Tell 3 [force_discard:${discCard.key} for ${action.purpose}]: ${notes.join('; ')}`;
  }

  // =========================================================================
  // Tell 4: Initiating a Strike at specific distance d (e.g., Range 2–3)
  // =========================================================================
  private applyStrikeInitiatedTell(
    state: BeliefState,
    action: Extract<ObservedAction, { type: 'strike_initiated' }>,
    board: BoardState,
    applyDelta: (idx: number, delta: number) => void,
  ): string {
    if (action.isWildSwing) {
      return `Tell 4 [strike_initiated]: Wild Swing at Range ${action.dist} (no hand-intent update)`;
    }

    const p = this.params;
    const pool = state.pool;
    const reachOpts = buildReachOpts(board, true);

    for (let i = 0; i < pool.size; i++) {
      const card = pool.cards[i];

      if (card.alwaysMiss) {
        // Players almost never initiate a Strike with Block.
        applyDelta(i, p.strikeAlwaysMissPenalty);
        continue;
      }

      if (!pool.isStrikeAffordableAndValid(card, board)) {
        // Setting an unaffordable Ultra forces an involuntary Wild Swing substitution.
        applyDelta(i, p.strikeUnaffordableUltraPenalty);
        continue;
      }

      const reaches = pool.canReach(card, action.dist, reachOpts);

      if (reaches) {
        let boost = p.strikeInRangeBoost;
        if (pool.isStrongThreatCard(card, board)) {
          const tw = getCardThreatWeight(card, pool, board);
          boost += p.strikeFastPowerBonus * (0.65 + 0.65 * tw);
        }
        applyDelta(i, boost);
      } else {
        applyDelta(i, p.strikeOutOfRangePenalty);
      }
    }

    return `Tell 4 [strike_initiated]: Opponent initiated Strike at Range ${action.dist} (Gauge=${board.oppGaugeCount})`;
  }

  // =========================================================================
  // Supporting Tell: Playing a Boost (split by Cancel / Battery / Trap intent)
  // =========================================================================
  private applyBoostPlayedTell(
    state: BeliefState,
    action: Extract<ObservedAction, { type: 'boost_played' }>,
    board: BoardState,
    applyDelta: (idx: number, delta: number) => void,
  ): string {
    const p = this.params;
    const pool = state.pool;
    const maxDelta = Math.abs(p.maxBoostTellDelta);
    const applyClamped = (idx: number, rawDelta: number) => {
      const clamped = Math.max(-maxDelta, Math.min(maxDelta, rawDelta));
      applyDelta(idx, clamped);
    };

    const playedCard = pool.hasKey(action.cardKey) ? pool.getByKey(action.cardKey) : null;
    const resolvedKind: 'cancel_committed' | 'passive_battery_or_trap' | 'cancel_declined' | 'default' =
      action.canceled === true || action.boostKind === 'cancel_committed'
        ? 'cancel_committed'
        : action.boostKind === 'passive_battery_or_trap' ||
            playedCard?.boostGaugeBattery ||
            playedCard?.boostIsDefensiveTrap
          ? 'passive_battery_or_trap'
          : action.boostKind === 'cancel_declined' ||
              (playedCard?.boostCancelable && board.oppGaugeCount >= 1)
            ? 'cancel_declined'
            : 'default';

    const initReachOpts = buildReachOpts(board, true);
    const defReachOpts = buildReachOpts(board, false);

    if (resolvedKind === 'cancel_committed') {
      const targetDist = action.postBoostDist ?? board.currentDist;
      for (let i = 0; i < pool.size; i++) {
        const card = pool.cards[i];
        if (!pool.isStrikeAffordableAndValid(card, board)) continue;
        const reachesPost = pool.canReach(card, targetDist, initReachOpts);
        if (reachesPost) {
          const tw = getCardThreatWeight(card, pool, board);
          const bonus = p.boostCancelCommittedBonus + (pool.isStrongThreatCard(card, board) ? 0.1 * tw : 0);
          applyClamped(i, bonus);
        } else if (!isDefensiveStaple(card)) {
          applyClamped(i, p.boostCancelCommittedOffRangePenalty);
        }
      }
      return `Tell [boost_played:${action.cardKey}|cancel_committed]: Threat follow-up at Range ${targetDist}`;
    }

    if (resolvedKind === 'passive_battery_or_trap') {
      // Passive Gauge batteries and defensive traps do NOT imply a bricked attack hand;
      // gently up-weight defensive staples & fast/kit-strong counter-attacks only.
      for (let i = 0; i < pool.size; i++) {
        const card = pool.cards[i];
        const fastCounter =
          !card.alwaysMiss &&
          (card.spd >= pool.kitP75Spd || card.spd >= 5 || card.arm >= 2) &&
          pool.isStrikeAffordableAndValid(card, board) &&
          pool.canReach(card, board.currentDist, defReachOpts);
        if (isDefensiveStaple(card) || fastCounter) {
          applyClamped(i, p.boostPassiveTrapDefenseBonus);
        }
      }
      return `Tell [boost_played:${action.cardKey}|passive_battery_or_trap]: Defensive/Gauge setup at Range ${board.currentDist}`;
    }

    if (resolvedKind === 'cancel_declined') {
      const savingForExceed = !board.oppExceeded && board.oppGaugeCount <= pool.exceedCost;
      for (let i = 0; i < pool.size; i++) {
        const card = pool.cards[i];
        const reachesNow =
          pool.isStrikeAffordableAndValid(card, board) &&
          pool.canReach(card, board.currentDist, initReachOpts);
        if (reachesNow) {
          applyClamped(i, p.boostCancelDeclinedPenalty);
        } else if (savingForExceed || card.type === 'ultra') {
          applyClamped(i, p.boostCancelDeclinedHoldBonus);
        }
      }
      return `Tell [boost_played:${action.cardKey}|cancel_declined]: Declined Cancel at Range ${board.currentDist}`;
    }

    for (let i = 0; i < pool.size; i++) {
      const card = pool.cards[i];
      if (
        pool.isStrikeAffordableAndValid(card, board) &&
        pool.canReach(card, board.currentDist, initReachOpts)
      ) {
        applyClamped(i, p.boostPlayedCurrentRangePenalty);
      }
    }
    return `Tell [boost_played:${action.cardKey}]: Setup turn at Range ${board.currentDist}`;
  }
}

/**
 * Convenience functional wrapper matching `update_beliefs(observed_action, board_state)`.
 */
export function updateBeliefs(
  state: BeliefState,
  observedAction: ObservedAction,
  boardState: BoardState,
  params?: Partial<BayesianTellParams>,
): BeliefUpdateReport {
  return new BayesianUpdater(params).updateBeliefs(state, observedAction, boardState);
}

export interface PublicOpponentProfileSource {
  readonly tendencies?: {
    readonly initiateStrikes?: number;
    readonly defendStrikes?: number;
    readonly exStrikes?: number;
    readonly wildSwingDefends?: number;
    readonly blockOnDefend?: number;
    readonly slowHeavyAtClose?: number;
    readonly fastPokeAtClose?: number;
    readonly closeStrikesTotal?: number;
    readonly cardFreq?: Readonly<Record<string, number>>;
  } | null;
  readonly observations?: readonly Record<string, any>[] | null;
}

export interface OnlineOpponentProfile {
  readonly sampleCount: number;
  readonly recommendedLambda: number;
  readonly priorByKey: Readonly<Record<string, number>> | null;
  readonly blockBias: number;
  readonly fastBias: number;
  readonly slowHeavyBias: number;
  readonly passiveBias: number;
}

/**
 * Computes bounded Restricted Nash Response (RNR) parameters from an opponent's
 * strictly public strike tendencies and neutral observation window.
 *
 * Requires at least 3 observed strikes before departing from pure Nash equilibrium (`lambda = 0`)
 * and caps `recommendedLambda <= 0.22` to preserve >= 78% minimax safety against adaptation traps.
 */
export function computeOnlineOpponentProfile(
  oppPublic: PublicOpponentProfileSource | null | undefined,
  oppPool?: CardPool | null,
): OnlineOpponentProfile {
  const zero: OnlineOpponentProfile = {
    sampleCount: 0,
    recommendedLambda: 0,
    priorByKey: null,
    blockBias: 0,
    fastBias: 0,
    slowHeavyBias: 0,
    passiveBias: 0,
  };
  if (!oppPublic) return zero;

  const tend = oppPublic.tendencies;
  const obs = Array.isArray(oppPublic.observations) ? oppPublic.observations : null;
  const initCount = Number(tend?.initiateStrikes) || 0;
  const defCount = Number(tend?.defendStrikes) || 0;
  const sampleCount = initCount + defCount;

  let passiveNeutral = 0;
  if (obs && obs.length > 0) {
    const start = Math.max(0, obs.length - 4);
    for (let i = start; i < obs.length; i++) {
      const o = obs[i];
      if (!o) continue;
      if (o.type === 'prepare' || (o.type === 'boost' && !o.canceled)) {
        passiveNeutral++;
      }
    }
  }
  const passiveBias = passiveNeutral >= 3 ? Math.min(1, (passiveNeutral - 2) * 0.5) : 0;

  if (sampleCount < 3) {
    return {
      ...zero,
      sampleCount,
      passiveBias,
    };
  }

  const blockRate = defCount >= 2 ? (Number(tend?.blockOnDefend) || 0) / defCount : 0;
  const blockBias = defCount >= 2 && blockRate >= 0.45 ? Math.min(1, (blockRate - 0.35) / 0.45) : 0;

  const closeTotal = Number(tend?.closeStrikesTotal) || 0;
  const fastRate = closeTotal >= 2 ? (Number(tend?.fastPokeAtClose) || 0) / closeTotal : 0;
  const slowHeavyRate = closeTotal >= 2 ? (Number(tend?.slowHeavyAtClose) || 0) / closeTotal : 0;
  const fastBias = closeTotal >= 2 && fastRate >= 0.6 ? Math.min(1, (fastRate - 0.5) / 0.4) : 0;
  const slowHeavyBias = closeTotal >= 2 && slowHeavyRate >= 0.55 ? Math.min(1, (slowHeavyRate - 0.45) / 0.4) : 0;

  const freq = tend?.cardFreq || {};
  let maxCardFreq = 0;
  for (const k in freq) {
    const c = Number(freq[k]) || 0;
    if (c > maxCardFreq) maxCardFreq = c;
  }
  const repeatConcentration = sampleCount > 0 ? maxCardFreq / sampleCount : 0;

  let rawLambda = 0;
  if (blockBias > 0) rawLambda += 0.08 + 0.06 * blockBias;
  if (fastBias > 0) rawLambda += 0.07 + 0.05 * fastBias;
  if (slowHeavyBias > 0) rawLambda += 0.07 + 0.05 * slowHeavyBias;
  if (repeatConcentration >= 0.4 && maxCardFreq >= 2) rawLambda += 0.06;
  if (passiveBias > 0) rawLambda += 0.04 * passiveBias;

  if (rawLambda < 0.04) {
    return {
      sampleCount,
      recommendedLambda: 0,
      priorByKey: null,
      blockBias,
      fastBias,
      slowHeavyBias,
      passiveBias,
    };
  }

  const recommendedLambda = Math.min(0.22, Number(rawLambda.toFixed(4)));
  let priorByKey: Record<string, number> | null = null;
  if (oppPool && oppPool.size > 0) {
    const map: Record<string, number> = {};
    let total = 0;
    for (let i = 0; i < oppPool.size; i++) {
      const card = oppPool.cards[i];
      const obsCnt = Number(freq[card.key]) || 0;
      let weight = 1.0 + Math.min(2.0, obsCnt * 0.7);
      if (blockBias > 0 && card.alwaysMiss) {
        weight *= 1.0 + 0.65 * blockBias;
      }
      if (fastBias > 0 && !card.alwaysMiss && card.spd >= 5) {
        weight *= 1.0 + 0.45 * fastBias;
      }
      if (slowHeavyBias > 0 && !card.alwaysMiss && card.spd <= 2) {
        weight *= 1.0 + 0.45 * slowHeavyBias;
      }
      // Bound relative weight within [0.8, 2.4] before normalizing so RNR never starves tail defense
      weight = Math.max(0.8, Math.min(2.4, weight));
      map[card.key] = weight;
      total += weight;
    }
    if (total > 0) {
      const inv = 1 / total;
      for (const k in map) {
        map[k] = Number((map[k] * inv).toFixed(6));
      }
      priorByKey = map;
    }
  }

  return {
    sampleCount,
    recommendedLambda,
    priorByKey,
    blockBias,
    fastBias,
    slowHeavyBias,
    passiveBias,
  };
}

