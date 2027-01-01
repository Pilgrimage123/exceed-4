/**
 * Exceed Fighting System — Layer 2: Strike Resolver Types (Milestone 2)
 *
 * Canonical TypeScript contracts for factored Strike actions, zero-sum
 * post-Strike evaluation, shared deterministic generator yield micro-policy,
 * CFR+ / Harsanyi / Water-Filling solvers, and per-turn transposition caching.
 */

export type StrikeActionKind = 'single' | 'ex' | 'wild_swing';

/**
 * Factored Strike action (Trap 2 guardrail):
 *   (single | ex | wild_swing) x binary pre-reveal commitments
 *   (spendCrit, faceUp, spendSetTimeOption — only forked when legal & mechanically non-no-op).
 */
export interface StrikeAction {
  readonly id: string;
  readonly kind: StrikeActionKind;
  readonly cardKey: string | null;
  readonly gaugeCost: number;
  readonly cardsCommitted: 0 | 1 | 2;
  readonly spendCrit: boolean;
  readonly faceUp: boolean;
  readonly spendSetTimeOption: boolean;
  readonly setTimeChoiceKey?: string | null;
  readonly fromChargedCard?: boolean;
  readonly fuhaSpent?: number;
  readonly kunaiMode?: 'none' | 'pow' | 'spd' | 'both';
}

export type StrikeSolveMode = 'harsanyi' | 'waterfill';

export interface StrikeSolveOptions {
  /** 'harsanyi' (real-time K-sampled Bayesian CFR+) or 'waterfill' (fast IS-MCTS rollout relaxation). */
  readonly mode?: StrikeSolveMode;
  /** Whether the actor (infoSet.actor) is initiating the Strike. Defaults to infoSet.activePlayer === 'actor'. */
  readonly actorInitiates?: boolean;
  /** Deterministic PRNG seed for Harsanyi hand sampling and final mixed-strategy action sampling. */
  readonly seed?: number;
  /** Number of sampled opponent hand types K in Harsanyi mode (default 48). */
  readonly sampleCount?: number;
  /** Max CFR+ iterations (default 250 in harsanyi, 50 in waterfill). */
  readonly maxIterations?: number;
  /** Relative exploitability tolerance for early stopping (default 1e-3). */
  readonly exploitabilityTol?: number;
  /** Noise pruning threshold epsilon (default 0.01). */
  readonly pruneEpsilon?: number;
  /** Restricted Nash Response exploit blend lambda in [0, 0.35] (default 0). */
  readonly exploitLambda?: number;
  /** Optional empirical opponent prior weights keyed by action.id or cardKey for RNR. */
  readonly opponentPriorByKey?: Readonly<Record<string, number>>;
  /** Optional Focus Reading forced card key on defender. */
  readonly activeReadingKey?: string | null;
  /** Optional free Critical flag (e.g., from boost follow-up). */
  readonly pendingFreeCritical?: boolean;
  /** Optional known face-up opponent attack card key when actor is defending. */
  readonly oppKnownFaceUpKey?: string | null;
  /** Optional known opponent EX flag when oppKnownFaceUpKey is set. */
  readonly oppKnownFaceUpEx?: boolean;
  /** Optional public hint when opponent sets their Strike card first (e.g. Fakeout). Never reveals hidden card face. */
  readonly oppSetHint?: {
    readonly fromWildSwing: boolean;
    readonly isEX: boolean;
    readonly cardsCommitted: 0 | 1 | 2;
    readonly faceUpCardKey?: string | null;
  } | null;
  /** Optional shared per-turn transposition cache. */
  readonly cache?: StrikeTranspositionCacheLike;
  /** Optional fast Wild Swing expectation (top-4 deck cards) for high-throughput IS-MCTS rollouts. */
  readonly fastWildSwing?: boolean;
  /** Optional opt-out to force analytic bootstrap Phi_0 instead of calibrated Phi_post weights. */
  readonly useAnalyticBaseline?: boolean;
  /** Optional DifficultyTier shorthand ('student' | 'warrior' | 'champion') resolving beliefMode, personaWeight, strikeSharpening, sampleCount, and maxIterations. */
  readonly tier?: 'student' | 'warrior' | 'champion';
  /** Layer 1 belief mode ('flat' | 'conservation' | 'bayesian'). Defaults to 'bayesian'. */
  readonly beliefMode?: 'flat' | 'conservation' | 'bayesian';
  /** Character Persona bias weight (1.0 = Student, 0.45 = Warrior, 0.0 = Champion). */
  readonly personaWeight?: number;
  /** Strategy sharpening exponent (Infinity = argmax, 2.5 = Warrior, 1.0 = Champion Nash). */
  readonly strikeSharpening?: number;
}

export interface EquilibriumActionEntry {
  readonly action: StrikeAction;
  readonly probability: number;
  readonly expectedValue: number;
}

export interface EquilibriumResult {
  readonly mode: StrikeSolveMode;
  readonly actorId: 'p1' | 'p2';
  readonly initiatorId: 'p1' | 'p2';
  readonly chosenAction: StrikeAction;
  readonly chosenIndex: number;
  readonly actions: readonly StrikeAction[];
  readonly strategy: readonly number[];
  readonly entries: readonly EquilibriumActionEntry[];
  readonly opponentActions: readonly StrikeAction[];
  readonly opponentStrategy: readonly number[];
  readonly gameValue: number;
  readonly normalizedValue: number;
  readonly exploitability: number;
  readonly iterations: number;
  readonly prunedRowCount: number;
  readonly cacheHit: boolean;
  readonly cellEvalCount: number;
  readonly cellCacheHits: number;
  readonly silentClean: boolean;
}

export interface PostStrikeEvalWeights {
  readonly wHp: number;
  readonly wSurv: number;
  readonly survDelta: number;
  readonly wGauge: number;
  readonly exceedReadyBonus: number;
  readonly wPair: number;
  readonly deckDangerPerMissing: number;
  readonly wCenter: number;
  readonly wCorner: number;
  readonly wRangeFit: number;
  readonly wAdvantage: number;
  readonly wExceededState: number;
  readonly terminalBase: number;
  readonly terminalLifeSlope: number;
}

export interface StrikeYieldRequest {
  readonly type:
    | 'optional_retreat'
    | 'grasp_move'
    | 'block_force'
    | 'optional_force_spend_pow'
    | 'optional_gauge_spend'
    | 'hadoken_recycle'
    | 'sustain_choice'
    | 'sustain_choice_paid'
    | 'place_eddie'
    | 'may_exceed_choice'
    | 'named_choice_effect'
    | 'self_move'
    | 'scorpion_exceed_pull_choice'
    | 'ice_ball_cleanup_boost_choice'
    | 'raiden_exceed_push_choice'
    | 'wild_swing_validate'
    | string;
  readonly playerId: 'p1' | 'p2';
  readonly cardName?: string;
  readonly cardKey?: string;
  readonly amount?: number;
  readonly min?: number;
  readonly minSpend?: number;
  readonly max?: number;
  readonly maxForce?: number;
  readonly forceDirection?: 'advance' | 'retreat' | null;
  readonly attackerPow?: number;
  readonly defenderArmBase?: number;
  readonly defenderGuard?: number;
  readonly ignoreArmor?: boolean;
  readonly hand?: readonly { readonly uid: string; readonly name: string; readonly forceValue: number }[];
  readonly gauge?: readonly { readonly uid: string; readonly name: string; readonly forceValue: number }[];
  readonly currentPow?: number;
  readonly powPerForce?: number;
  readonly defenderArm?: number;
  readonly defenderGrd?: number;
  readonly defenderLife?: number;
  readonly defenderStunImmune?: boolean;
  readonly isFirstActivation?: boolean;
  readonly grantsAdvantage?: boolean;
  readonly discardCount?: number;
  readonly cost?: number;
  readonly currency?: 'gauge' | 'force';
  readonly spaces?: readonly number[];
  readonly currentPos?: number | null;
  readonly anySpace?: boolean;
  readonly selfPos?: number;
  readonly opponentPos?: number;
  readonly attackerPos?: number;
  readonly defenderPos?: number;
  readonly defenderImmune?: boolean;
  readonly shortPushTriggered?: boolean;
  readonly shortPushDamage?: number;
  readonly timing?: 'before' | 'after';
  readonly inRange?: boolean;
  readonly dist?: number;
  readonly mode?: 'advance' | 'teleport' | 'move' | 'advance_or_retreat' | 'move_adjacent';
  readonly defaultSpace?: number;
  readonly cardRange?: readonly [number, number] | null;
  readonly prefersCrossUp?: boolean;
  readonly selfCannotHitIfSideSwap?: boolean;
  readonly stepBySpace?: Readonly<Record<number, number>>;
  readonly moveBySpace?: Readonly<Record<number, { readonly dir: string; readonly steps: number }>>;
  readonly options?: readonly { readonly key: string; readonly label?: string }[];
  readonly allowDecline?: boolean;
  readonly promptText?: string;
  readonly powPerPullSpace?: number;
  readonly pushPerForce?: number;
  readonly thenPush?: number;
  readonly edgePushDamage?: number;
  readonly pullAmount?: number;
  readonly pushAmount?: number;
  readonly effect?: string;
  readonly perGauge?: number;
  readonly powPerGauge?: number;
  readonly isFatality?: boolean;
  readonly gaugeCost?: number;
  readonly forceCost?: number;
  readonly drawIfInvalid?: number;
  readonly deckCount?: number;
  readonly reshuffleUsed?: boolean;
}

export interface StrikeTranspositionCacheLike {
  getCell(key: string): number | undefined;
  setCell(key: string, value: number): void;
  getEquilibrium(key: string): Omit<EquilibriumResult, 'chosenAction' | 'chosenIndex' | 'cacheHit'> | undefined;
  setEquilibrium(key: string, value: Omit<EquilibriumResult, 'chosenAction' | 'chosenIndex' | 'cacheHit'>): void;
  clear(): void;
  readonly cellSize: number;
  readonly eqSize: number;
}

export interface PuctEdge {
  readonly prior: number;
  readonly visits: number;
  readonly availability: number;
  readonly valueSum: number;
}

export interface MixedStrategyResult {
  readonly probabilities: readonly number[];
  readonly opponentProbabilities: readonly number[];
  readonly value: number;
  readonly exploitability: number;
  readonly iterations: number;
}

/** Runtime subset of game/engine.js Engine instance used by Layer 2. */
export interface Layer2EnginePlayer {
  id: 'p1' | 'p2';
  name: string;
  characterKey: string;
  pos: number;
  life: number;
  maxLife: number;
  hand: Layer2CardInstance[];
  deck: Layer2CardInstance[];
  discard: Layer2CardInstance[];
  gauge: Layer2CardInstance[];
  boostsInPlay: { card: Layer2CardInstance; ownerId?: string; turnsUntilExpire?: number | null }[];
  overdrive: Layer2CardInstance[];
  sealedCards: Layer2CardInstance[];
  exceeded: boolean;
  reshuffleUsed: boolean;
  advantage: boolean;
  extraActionsRemaining?: number;
  eddiePos: number | null;
  whirlwindPos?: number | null;
  kunai?: number;
  poisoned?: boolean;
  poisonClouds?: number[];
  mines?: number[];
  galsias?: Array<{ pos: number; buffed: boolean }>;
  chargedCard?: Layer2CardInstance | null;
  fuhaCards?: Layer2CardInstance[];
  fatalityCard?: Layer2CardInstance | null;
  fatalityState?: 'none' | 'set_aside' | 'in_hand' | 'removed';
  removedCards?: Layer2CardInstance[];
  knownDeckTop: string[];
  knownDeckBottom: string[];
  turnState: {
    strikeThisTurn?: boolean;
    canceledThisTurn?: boolean;
    actionStrikeThisTurn?: boolean;
    hadAdvantageThisTurn?: boolean;
    movedActionThisTurn?: boolean;
    firstCancelThisTurn?: boolean;
  };
  strikeState: {
    setOptionRangeBonus?: number;
    faceUp?: boolean;
    [k: string]: unknown;
  };
}

export interface Layer2CardInstance {
  uid: string;
  key: string;
  name: string;
  type: 'normal' | 'special' | 'ultra' | 'unique' | 'fatality';
  range: [number, number] | null;
  pow: number;
  spd: number;
  arm: number;
  grd: number;
  gaugeCost?: number;
  exExtraGaugeCost?: number;
  freeIfEmptyHand?: boolean;
  alwaysMiss?: boolean;
  isAstral?: boolean;
  isFatality?: boolean;
  fatalityThreshold?: number;
  isEX?: boolean;
  before?: Record<string, any> | null;
  critical?: Record<string, unknown> | null;
  hooks?: Record<string, unknown> | null;
  fuha?: Record<string, any> | null;
  allowsExtraFuhaSpend?: boolean;
  text?: string;
  boostText?: string;
  boost?: {
    name?: string;
    statMods?: { pow?: number; spd?: number; arm?: number; grd?: number };
    stunImmune?: boolean;
    ignoreArmor?: boolean;
    ignoreGuard?: boolean;
    rangeMaxBonus?: number;
    forcesOpponentWildSwingOnInitiate?: boolean;
    continuous?: boolean;
    cancelable?: boolean;
    draw?: number;
    bonusAction?: boolean;
    triggersStrike?: boolean;
    heal?: number;
    discardsOppBoost?: boolean;
    discardsAnyContinuousBoost?: boolean;
    move?: number;
    advance?: number;
    retreat?: number;
    close?: number;
    gainGauge?: number;
    choice?: { kind?: string; amount?: number; includeSelf?: boolean; [k: string]: any };
    [k: string]: any;
  } | null;
}

export interface Layer2EngineInstance {
  silent: boolean;
  log: unknown[];
  events: unknown[];
  active: 'p1' | 'p2';
  gameOver: boolean;
  winner: 'p1' | 'p2' | null;
  rng: () => number;
  P(id: 'p1' | 'p2'): Layer2EnginePlayer;
  other(id: 'p1' | 'p2'): 'p1' | 'p2';
  range(a: Layer2EnginePlayer, b: Layer2EnginePlayer): number;
  attackRange(attacker: Layer2EnginePlayer, defender: Layer2EnginePlayer, card: Layer2CardInstance): number;
  gaugeCount(player: Layer2EnginePlayer): number;
  spendGauge(player: Layer2EnginePlayer, n: number): Layer2CardInstance[];
  forceValueOfCard(card: Layer2CardInstance): number;
  exceedCostFor(player: Layer2EnginePlayer): number;
  getMaxHandSize(characterKey: string): number;
  isValidStrikeCard(player: Layer2EnginePlayer, card: Layer2CardInstance, opts?: { isInitiator?: boolean }): boolean;
  effectiveUltraGaugeCost?(player: Layer2EnginePlayer, card: Layer2CardInstance): number;
  canPayStrikeCard?(player: Layer2EnginePlayer, card: Layer2CardInstance, opts?: { isEX?: boolean; secondCard?: Layer2CardInstance | null }): boolean;
  mustWildSwing(initiator: Layer2EnginePlayer, defender: Layer2EnginePlayer): boolean;
  canPayCritical(player: Layer2EnginePlayer): boolean;
  hasFreeCriticalBoost(player: Layer2EnginePlayer, card?: Layer2CardInstance | null): boolean;
  setTimeOptionFor(player: Layer2EnginePlayer, card: Layer2CardInstance, isInitiator: boolean): { text?: string; cost?: { gauge?: number; force?: number; life?: number }; choices?: { key: string; label?: string }[] } | null;
  applySetTimeOption(player: Layer2EnginePlayer, opponent: Layer2EnginePlayer, card: Layer2CardInstance, chosenForceUids?: string[] | null, choiceKey?: string | null): boolean;
  setFaceUpThisStrike(player: Layer2EnginePlayer, val: boolean): void;
  spendFuha?(player: Layer2EnginePlayer, count?: number): number;
  spendSetTimeKunai?(player: Layer2EnginePlayer): boolean;
  getEmptyPoisonCloudSpaces?(player: Layer2EnginePlayer, opponent: Layer2EnginePlayer, minRange: number, maxRange: number): number[];
  chooseDefaultPoisonCloudSpaces?(player: Layer2EnginePlayer, opponent: Layer2EnginePlayer, validSpaces: number[], maxCount: number): number[];
  resolveStrikeCardSelection(player: Layer2EnginePlayer, choice: Record<string, unknown>): { card: Layer2CardInstance; fromWildSwing: boolean; exSecondCard?: Layer2CardInstance; faceUp?: boolean; criticalPaid?: boolean; fromChargedCard?: boolean; fuhaSpent?: number; kunaiMode?: string } | null;
  runStrikeAuto(
    params: {
      initiator: 'p1' | 'p2';
      attackerSel: Record<string, unknown>;
      defenderSel: Record<string, unknown>;
      gaugePay: Record<string, boolean>;
    },
    resolveRequest: (req: StrikeYieldRequest) => unknown,
  ): { nextActive: 'p1' | 'p2'; winner?: 'p1' | 'p2' | null } | null;
  cloneForSearch(determinization?: Record<string, unknown> | null): Layer2EngineInstance;
  getLegalNeutralActions(playerId: 'p1' | 'p2', opts?: Record<string, unknown>): any[];
  applyNeutralStep(playerId: 'p1' | 'p2', action: Record<string, any>, opts?: Record<string, unknown>): any;
  getInformationSet(playerId: 'p1' | 'p2'): any;
  pushAway(target: Layer2EnginePlayer, source: Layer2EnginePlayer, amount: number): void;
  pushToward(target: Layer2EnginePlayer, source: Layer2EnginePlayer, amount: number): void;
  retreatSelf(mover: Layer2EnginePlayer, opponent: Layer2EnginePlayer, amount: number): void;
}
