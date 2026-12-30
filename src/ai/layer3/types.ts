/**
 * Exceed Fighting System — Layer 3: Neutral IS-MCTS, Difficulty Ladder & Trainer Types (Milestone 3)
 *
 * Canonical types for Single-Observer IS-MCTS, ForcePruner canonical payments,
 * bounded-rationality difficulty tiers, full match policy, and async Trainer advice.
 */

import type { EquilibriumResult, StrikeAction, StrikeTranspositionCacheLike } from '../layer2/types.ts';
import type { InformationSetSnapshot, NeutralActionPayload } from '../worker/protocol.ts';

export type DifficultyTier = 'student' | 'warrior' | 'champion';

export type BeliefMode = 'flat' | 'conservation' | 'bayesian';

export interface DifficultyTierConfig {
  readonly tier: DifficultyTier;
  /** Deterministic SO-ISMCTS rollout count per neutral turn. */
  readonly rollouts: number;
  /** Maximum total plies from root (tree + heavy playout). */
  readonly maxDepth: number;
  /** Shallow tree depth up to which Strike outcomes are sampled into post-Strike neutral search. */
  readonly strikeSampleDepth: number;
  /** Layer 1 belief weighting mode. */
  readonly beliefMode: BeliefMode;
  /** Restricted Nash Response prior weight lambda (0 = pure GTO / unexploitative). */
  readonly rnrLambda: number;
  /** Quantal Response Softmax temperature (0 = zero artificial randomness). */
  readonly softmaxTau: number;
  /** Character Persona bias weight (1.0 = Student telegraphed, 0.45 = Warrior, 0.0 = Champion bias-free). */
  readonly personaWeight: number;
  /** Strike strategy sharpening exponent (Infinity = deterministic argmax, 2.5 = low-entropy Warrior, 1.0 = exact Nash). */
  readonly strikeSharpening: number;
  /** Layer 2 CFR+ iteration count at root Strike decisions. */
  readonly rootStrikeIterations: number;
  /** Layer 2 Harsanyi determinization sample count at root Strike decisions. */
  readonly rootStrikeSamples: number;
  /** Layer 2 Water-Filling CFR+ iterations inside neutral IS-MCTS rollouts. */
  readonly rolloutStrikeIterations: number;
}

export const DIFFICULTY_TIER_CONFIGS: Readonly<Record<DifficultyTier, DifficultyTierConfig>> = Object.freeze({
  student: Object.freeze({
    tier: 'student',
    rollouts: 24,
    maxDepth: 2,
    strikeSampleDepth: 0,
    beliefMode: 'flat',
    rnrLambda: 0,
    softmaxTau: 0,
    personaWeight: 1.0,
    strikeSharpening: Infinity,
    rootStrikeIterations: 48,
    rootStrikeSamples: 16,
    rolloutStrikeIterations: 32,
  }),
  warrior: Object.freeze({
    tier: 'warrior',
    rollouts: 100,
    maxDepth: 4,
    strikeSampleDepth: 1,
    beliefMode: 'conservation',
    rnrLambda: 0,
    softmaxTau: 0,
    personaWeight: 0.45,
    strikeSharpening: 2.5,
    rootStrikeIterations: 80,
    rootStrikeSamples: 24,
    rolloutStrikeIterations: 48,
  }),
  champion: Object.freeze({
    tier: 'champion',
    rollouts: 250,
    maxDepth: 6,
    strikeSampleDepth: 2,
    beliefMode: 'bayesian',
    rnrLambda: 0,
    softmaxTau: 0,
    personaWeight: 0.0,
    strikeSharpening: 1.0,
    rootStrikeIterations: 120,
    rootStrikeSamples: 48,
    rolloutStrikeIterations: 64,
  }),
});

export interface ForcePaymentEntry {
  readonly key: string;
  readonly zone: 'hand' | 'gauge';
  readonly uid?: string;
  readonly forceValue: number;
  readonly mrv: number;
}

export interface ForcePaymentPlan {
  readonly entries: readonly ForcePaymentEntry[];
  readonly forceUids: readonly string[];
  readonly forceCardKeys: readonly { readonly key: string; readonly zone: 'hand' | 'gauge' }[];
  readonly totalForce: number;
  readonly totalMrv: number;
}

export interface CancelPlanSpec {
  readonly cancel: boolean;
  readonly cancelMoveDirection?: 'advance' | 'retreat' | 'stay';
  readonly followUp?: 'strike' | 'exceed' | 'action' | null;
}

export interface NeutralMacroAction {
  readonly actionId: string;
  readonly label: string;
  readonly payload: NeutralActionPayload;
  readonly forceCost: number;
  readonly targetSpace?: number;
  readonly galsiaAction?: string;
  readonly cardKey?: string;
  readonly cancelPlan?: CancelPlanSpec | null;
}

export interface EdgeStats {
  visits: number;
  valueSum: number;
  availVisits: number;
  prior: number;
  action: NeutralMacroAction;
}

export interface InfoSetNode {
  readonly infoKey: string;
  readonly actingPlayer: 'p1' | 'p2';
  readonly edges: Map<string, EdgeStats>;
  readonly children: Map<string, InfoSetNode>;
  totalVisits: number;
}

export interface RootActionSummary {
  readonly actionId: string;
  readonly label: string;
  readonly payload: NeutralActionPayload;
  readonly visits: number;
  readonly visitShare: number;
  readonly qValue: number;
  readonly prior: number;
  readonly winEstimate: number;
}

export interface NeutralPlanOptions {
  readonly tier?: DifficultyTier;
  readonly rollouts?: number;
  readonly maxDepth?: number;
  readonly strikeSampleDepth?: number;
  readonly beliefMode?: BeliefMode;
  readonly rnrLambda?: number;
  readonly softmaxTau?: number;
  readonly seed?: number;
  readonly cPuct?: number;
  readonly cache?: StrikeTranspositionCacheLike;
  readonly isCancelled?: () => boolean;
  readonly useAnalyticBaseline?: boolean;
  readonly earlyStop?: boolean;
}

export interface NeutralPlanResult {
  readonly tier: DifficultyTier;
  readonly chosenMacro: NeutralMacroAction;
  readonly chosenAction: NeutralActionPayload;
  readonly value: number;
  readonly winEstimate: number;
  readonly rolloutsRequested: number;
  readonly rolloutsCompleted: number;
  readonly cancelled: boolean;
  readonly rootActions: readonly RootActionSummary[];
  readonly strikeCellCacheSize: number;
  readonly strikeEqCacheSize: number;
  readonly silentClean: boolean;
}

export type TrainerMode =
  | 'awaiting_action'
  | 'strike_select'
  | 'defend_select'
  | 'post_strike_review'
  | 'mulligan_select'
  | 'mid_strike_choice';

export interface TrainerAlternative {
  readonly label: string;
  readonly ev: number;
  readonly winEstimate: number;
  readonly share?: number;
  readonly payload?: NeutralActionPayload | StrikeAction;
  readonly actionSpec?: Record<string, unknown>;
}

export interface TrainerAdviceOptions {
  readonly mode: TrainerMode;
  readonly seed?: number;
  readonly rollouts?: number;
  readonly isInitiator?: boolean;
  readonly activeReadingKey?: string | null;
  readonly pendingFreeCritical?: boolean;
  readonly oppKnownStrikeKey?: string | null;
  readonly oppKnownStrikeIsEx?: boolean;
  readonly humanPlayedActionId?: string | null;
  readonly midStrikeRequest?: Record<string, unknown> | null;
  readonly cache?: StrikeTranspositionCacheLike;
  readonly isCancelled?: () => boolean;
  readonly useAnalyticBaseline?: boolean;
}

export interface TrainerAdviceResult {
  readonly mode: TrainerMode;
  readonly source: 'modern_worker';
  readonly tier: 'champion';
  readonly contextLabel: string;
  readonly contextSpec?: { readonly key: string; readonly params?: Record<string, unknown> };
  readonly headline: string;
  readonly headlineSpec?: { readonly key: string; readonly params?: Record<string, unknown> };
  readonly exactPlay: string;
  readonly exactPlaySpec?: { readonly key: string; readonly params?: Record<string, unknown> };
  readonly actionSpec?: Record<string, unknown>;
  readonly why: string;
  readonly whySpec?: { readonly key: string; readonly params?: Record<string, unknown> };
  readonly reasons: readonly string[];
  readonly reasonSpecs?: readonly { readonly key: string; readonly params?: Record<string, unknown> }[];
  readonly breakpoints: readonly string[];
  readonly breakpointSpecs?: readonly { readonly key: string; readonly params?: Record<string, unknown> }[];
  readonly alternatives: readonly TrainerAlternative[];
  readonly winEstimate: number;
  readonly cancelled: boolean;
  readonly exec: Record<string, unknown> | null;
  readonly neutralPlan?: NeutralPlanResult | null;
  readonly strikeEquilibrium?: EquilibriumResult | null;
  readonly postStrikeReview?: {
    readonly playedActionId: string;
    readonly playedEv: number;
    readonly bestActionId: string;
    readonly bestEv: number;
    readonly evDelta: number;
    readonly grade: 'Optimal' | 'Good' | 'Inaccuracy' | 'Blunder';
    readonly gradeKey?: string;
    readonly playedSpec?: Record<string, unknown>;
    readonly optimalSpec?: Record<string, unknown>;
  } | null;
}

export function resolveTierConfig(tier: DifficultyTier = 'champion'): DifficultyTierConfig {
  return DIFFICULTY_TIER_CONFIGS[tier] || DIFFICULTY_TIER_CONFIGS.champion;
}
