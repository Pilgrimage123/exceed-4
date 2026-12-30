/**
 * Exceed Fighting System — Modern Planner Worker Protocol (Milestone 1)
 *
 * Canonical serializable request/response contracts shared by:
 *   1. Inline Blob Web Worker (browser / standalone file:// exceed_poc.html)
 *   2. Direct synchronous Node.js invocation (npm test, scripts/benchmark-ai.mjs)
 */

import type { ProbabilityQueryResult } from '../layer1/types.ts';
import type { RawExceedCardDef, RawExceedCharacterDef } from '../layer1/roster-adapter.ts';
import type { EquilibriumResult, StrikeSolveOptions } from '../layer2/types.ts';
import type {
  NeutralPlanOptions,
  NeutralPlanResult,
  TrainerAdviceOptions,
  TrainerAdviceResult,
} from '../layer3/types.ts';

export interface BoostEntrySnapshot {
  readonly key: string;
  readonly uid?: string;
  readonly ownerId?: string;
  readonly _sustainOnce?: boolean;
  readonly turnsUntilExpire?: number | null;
  readonly _skipNextExpiryCheck?: boolean;
  readonly turnsUntilStartExpire?: number | null;
}

export interface OpponentTendenciesSnapshot {
  readonly totalTurns?: number;
  readonly initiateStrikes?: number;
  readonly defendStrikes?: number;
  readonly exStrikes?: number;
  readonly wildSwingDefends?: number;
  readonly crossAtClose?: number;
  readonly blockOnDefend?: number;
  readonly slowHeavyAtClose?: number;
  readonly fastPokeAtClose?: number;
  readonly closeStrikesTotal?: number;
  readonly cardFreq?: Readonly<Record<string, number>>;
}

export interface PublicPlayerSnapshot {
  readonly id?: 'p1' | 'p2';
  readonly characterKey: string;
  readonly life: number;
  readonly maxLife: number;
  readonly pos: number;
  readonly handCount: number;
  readonly deckCount: number;
  readonly gaugeKeys: readonly string[];
  readonly discardKeys: readonly string[];
  readonly boostKeys: readonly string[];
  readonly boostEntries?: readonly BoostEntrySnapshot[] | null;
  readonly overdriveKeys?: readonly string[];
  readonly sealedKeys?: readonly string[];
  readonly exceeded: boolean;
  readonly deusSummoned?: boolean;
  readonly reshuffleUsed: boolean;
  readonly advantage?: boolean;
  readonly extraActionsRemaining?: number;
  readonly astralState?: 'none' | 'out_of_play' | 'pending' | 'in_hand' | 'public';
  readonly fatalityState?: 'none' | 'set_aside' | 'in_hand' | 'removed';
  readonly removedKeys?: readonly string[];
  readonly eddiePos?: number | null;
  readonly poisoned?: boolean;
  readonly poisonClouds?: readonly number[];
  readonly mines?: readonly number[];
  readonly galsias?: readonly { readonly pos: number; readonly buffed: boolean }[];
  readonly hasChargedCard?: boolean;
  readonly chargedCardKey?: string | null;
  readonly chargedCardUid?: string | null;
  readonly fuhaKeys?: readonly string[];
  readonly knownDeckTop?: readonly string[];
  readonly knownDeckBottom?: readonly string[];
  readonly handKeys?: readonly string[];
  readonly handUids?: readonly string[];
  readonly gaugeUids?: readonly string[];
  readonly discardUids?: readonly string[];
  readonly overdriveUids?: readonly string[];
  readonly canceledThisTurn?: boolean;
  readonly actionStrikeThisTurn?: boolean;
  readonly hadAdvantageThisTurn?: boolean;
  readonly movedActionThisTurn?: boolean;
  readonly fangRetreatUsedThisTurn?: boolean;
  readonly scorpionPullDrawUsedThisTurn?: boolean;
  readonly firstCancelThisTurn?: boolean;
  readonly exceedAtEndOfTurn?: boolean;
  readonly revertPending?: boolean;
  readonly strikeFocusActive?: boolean;
  readonly deckRemainingCounts?: readonly (readonly [string, number])[];
  readonly deckRemainingKeys?: readonly string[];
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
  readonly knownHandKeys?: readonly string[];
  readonly excludedHandKeys?: readonly string[];
  readonly observations?: readonly Record<string, any>[] | null;
  readonly tendencies?: OpponentTendenciesSnapshot | null;
}

export interface InformationSetSnapshot {
  readonly turnNumber: number;
  readonly activePlayer: 'actor' | 'opponent';
  readonly actor: PublicPlayerSnapshot;
  readonly opponent: PublicPlayerSnapshot;
  readonly canExceed: boolean;
}

export interface DeterminizationOverride {
  readonly opponentId?: 'p1' | 'p2';
  readonly handKeys?: readonly string[];
  readonly deckKeys?: readonly string[];
  readonly actor?: { readonly deckKeys?: readonly string[] };
  readonly opponent?: { readonly handKeys?: readonly string[]; readonly deckKeys?: readonly string[]; readonly chargedCardKey?: string | null };
  readonly seed?: number;
}

export interface LegalNeutralAction {
  readonly type:
    | 'strike'
    | 'move'
    | 'boost'
    | 'prepare'
    | 'changecards'
    | 'exceed'
    | 'action'
    | 'burst'
    | 'discard_opp_boost'
    | 'reshuffle';
  readonly targetSpace?: number;
  readonly galsiaAction?: string;
  readonly direction?: 'advance' | 'retreat';
  readonly steps?: number;
  readonly forceCost?: number;
  readonly crossedOpponent?: boolean;
  readonly cardKey?: string;
  readonly cardName?: string;
  readonly uid?: string;
  readonly cancelable?: boolean;
  readonly choiceKind?: string | null;
  readonly count?: number;
  readonly gaugeCost?: number;
  readonly needsHandToGaugeChoice?: boolean;
  readonly maxHandToGauge?: number;
  readonly needsHandToChargeChoice?: boolean;
  readonly needsHandToFuhaChoice?: boolean;
  readonly needsDeckLook?: number;
  readonly boostUid?: string;
  readonly extraActions?: number;
}

export interface NeutralActionPayload {
  readonly type: LegalNeutralAction['type'];
  readonly targetSpace?: number;
  readonly galsiaAction?: string;
  readonly direction?: 'advance' | 'retreat';
  readonly steps?: number;
  readonly cardKey?: string;
  readonly uid?: string;
  readonly boostUid?: string;
  readonly count?: number;
  readonly forceUids?: readonly string[];
  readonly forceCardKeys?: readonly (string | { readonly key: string; readonly zone?: 'hand' | 'gauge' })[];
  readonly boostChoice?: Record<string, unknown>;
  readonly cancel?: boolean;
  readonly cancelMoveDirection?: 'advance' | 'retreat' | 'stay';
  readonly followUpStrike?: boolean;
  readonly followUpAction?: boolean;
  readonly retreatAfterBoost?: boolean;
  readonly moveAfterContinuousBoost?: 'advance' | 'retreat' | 'stay';
  readonly handToGaugeUid?: string | null;
  readonly handToGaugeKey?: string | null;
  readonly handToGaugeKeys?: readonly string[];
  readonly chargeCardKey?: string | null;
  readonly fuhaCardKey?: string | null;
  readonly deckLookKey?: string;
  readonly deckLookChoice?: { readonly cardKey?: string; readonly chosenUid?: string; readonly mode?: 'strike' | 'boost' | 'draw' | null };
}

export interface NeutralStepOutcome {
  readonly ok: boolean;
  readonly type?: string;
  readonly reason?: string;
  readonly needsStrike?: boolean;
  readonly freeCritical?: boolean;
  readonly canceled?: boolean;
  readonly sameTurnContinue?: boolean;
  readonly nextActive?: 'p1' | 'p2' | null;
  readonly gameOver: boolean;
  readonly winner: 'p1' | 'p2' | null;
}

export type WorkerRequest =
  | { readonly id: number; readonly type: 'ping' }
  | { readonly id: number; readonly type: 'cancel'; readonly targetId: number }
  | {
      readonly id: number;
      readonly type: 'sample_belief';
      readonly infoSet: InformationSetSnapshot;
      readonly seed?: number;
      readonly count?: number;
    }
  | {
      readonly id: number;
      readonly type: 'enumerate_legal_actions';
      readonly infoSet: InformationSetSnapshot;
      readonly seed?: number;
    }
  | {
      readonly id: number;
      readonly type: 'simulate_neutral_step';
      readonly infoSet: InformationSetSnapshot;
      readonly action: NeutralActionPayload;
      readonly seed?: number;
      readonly determinization?: DeterminizationOverride;
    }
  | {
      readonly id: number;
      readonly type: 'inspect_forward_model';
      readonly infoSet: InformationSetSnapshot;
      readonly seed?: number;
      readonly determinization?: DeterminizationOverride;
    }
  | {
      readonly id: number;
      readonly type: 'solve_strike';
      readonly infoSet: InformationSetSnapshot;
      readonly options?: Omit<StrikeSolveOptions, 'cache'>;
    }
  | {
      readonly id: number;
      readonly type: 'plan_neutral';
      readonly infoSet: InformationSetSnapshot;
      readonly options?: Omit<NeutralPlanOptions, 'cache' | 'isCancelled'>;
    }
  | {
      readonly id: number;
      readonly type: 'advise';
      readonly infoSet: InformationSetSnapshot;
      readonly options: Omit<TrainerAdviceOptions, 'cache' | 'isCancelled'>;
    }
  | {
      readonly id: number;
      readonly type: 'choose_mulligan';
      readonly infoSet: InformationSetSnapshot;
    }
  | {
      readonly id: number;
      readonly type: 'choose_overdrive';
      readonly infoSet: InformationSetSnapshot;
      readonly options: readonly { readonly key: string; readonly label?: string }[];
    }
  | {
      readonly id: number;
      readonly type: 'resolve_strike_yield';
      readonly infoSet: InformationSetSnapshot;
      readonly request: Record<string, unknown>;
    }
  | {
      readonly id: number;
      readonly type: 'choose_discard_to_max_hand';
      readonly infoSet: InformationSetSnapshot;
    };

export interface PingPayload {
  readonly ready: boolean;
  readonly protocolVersion: number;
  readonly rosterCount: number;
  readonly layer1Ready: boolean;
  readonly layer2Ready: boolean;
  readonly layer3Ready: boolean;
  readonly forwardModelReady: boolean;
  readonly calibrationReady: boolean;
  readonly calibrationGames?: number;
}

export interface SampleBeliefPayload {
  readonly characterKey: string;
  readonly handCount: number;
  readonly deckCount: number;
  readonly marginals: readonly ProbabilityQueryResult[];
  readonly samples: readonly {
    readonly handKeys: readonly string[];
    readonly deckKeys: readonly string[];
  }[];
}

export interface EnumerateLegalActionsPayload {
  readonly actorId: 'p1' | 'p2';
  readonly actions: readonly LegalNeutralAction[];
}

export interface SimulateNeutralStepPayload {
  readonly step: NeutralStepOutcome;
  readonly nextInfoSet: InformationSetSnapshot;
  readonly silentClean: boolean;
}

export interface InspectForwardModelPayload {
  readonly actorId: 'p1' | 'p2';
  readonly activeId: 'p1' | 'p2';
  readonly legalActionCount: number;
  readonly silentClean: boolean;
  readonly cloneIsolated: boolean;
  readonly actorPos: number;
  readonly opponentPos: number;
  readonly actorLife: number;
  readonly opponentLife: number;
}

export type WorkerResponse =
  | { readonly id: number; readonly ok: true; readonly type: 'ping'; readonly payload: PingPayload; readonly elapsedMs: number }
  | { readonly id: number; readonly ok: true; readonly type: 'cancel'; readonly payload: { readonly cancelled: boolean }; readonly elapsedMs: number }
  | { readonly id: number; readonly ok: true; readonly type: 'sample_belief'; readonly payload: SampleBeliefPayload; readonly elapsedMs: number }
  | { readonly id: number; readonly ok: true; readonly type: 'enumerate_legal_actions'; readonly payload: EnumerateLegalActionsPayload; readonly elapsedMs: number }
  | { readonly id: number; readonly ok: true; readonly type: 'simulate_neutral_step'; readonly payload: SimulateNeutralStepPayload; readonly elapsedMs: number }
  | { readonly id: number; readonly ok: true; readonly type: 'inspect_forward_model'; readonly payload: InspectForwardModelPayload; readonly elapsedMs: number }
  | { readonly id: number; readonly ok: true; readonly type: 'solve_strike'; readonly payload: EquilibriumResult; readonly elapsedMs: number }
  | { readonly id: number; readonly ok: true; readonly type: 'plan_neutral'; readonly payload: NeutralPlanResult; readonly elapsedMs: number }
  | { readonly id: number; readonly ok: true; readonly type: 'advise'; readonly payload: TrainerAdviceResult; readonly elapsedMs: number }
  | { readonly id: number; readonly ok: true; readonly type: 'choose_mulligan'; readonly payload: { readonly cardKeys: readonly string[] }; readonly elapsedMs: number }
  | { readonly id: number; readonly ok: true; readonly type: 'choose_overdrive'; readonly payload: { readonly key: string | null }; readonly elapsedMs: number }
  | { readonly id: number; readonly ok: true; readonly type: 'resolve_strike_yield'; readonly payload: { readonly answer: unknown }; readonly elapsedMs: number }
  | { readonly id: number; readonly ok: true; readonly type: 'choose_discard_to_max_hand'; readonly payload: { readonly discardKeys: readonly string[] }; readonly elapsedMs: number }
  | { readonly id: number; readonly ok: false; readonly type: WorkerRequest['type']; readonly error: string; readonly elapsedMs: number };

export interface SearchEngineInstance {
  silent: boolean;
  log: unknown[];
  events: unknown[];
  active: 'p1' | 'p2';
  gameOver: boolean;
  winner: 'p1' | 'p2' | null;
  P(id: 'p1' | 'p2'): { pos: number; life: number; hand: unknown[]; deck: unknown[] };
  cloneForSearch(determinization?: DeterminizationOverride | null): SearchEngineInstance;
  getLegalNeutralActions(playerId: 'p1' | 'p2', opts?: Record<string, unknown>): LegalNeutralAction[];
  applyNeutralStep(playerId: 'p1' | 'p2', action: NeutralActionPayload, opts?: Record<string, unknown>): NeutralStepOutcome;
  getInformationSet(playerId: 'p1' | 'p2'): InformationSetSnapshot;
}

export interface EngineStaticApi {
  createRng(seed?: number): () => number;
  fromInformationSet(
    infoSet: InformationSetSnapshot,
    determinization?: DeterminizationOverride | null,
    opts?: { seed?: number; rng?: () => number },
  ): SearchEngineInstance;
}

export interface EngineGlobals {
  readonly CHARACTERS: Record<string, RawExceedCharacterDef>;
  readonly NORMALS: readonly RawExceedCardDef[];
  readonly GG_NORMALS?: readonly RawExceedCardDef[];
  readonly Engine: EngineStaticApi;
}

export interface ModernWorkerHandler {
  handleRequest(req: WorkerRequest): WorkerResponse;
  isCancelled(id: number): boolean;
  clearCancelled(id: number): void;
}
