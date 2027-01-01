/**
 * Exceed Fighting System — Layer 3: Single-Observer IS-MCTS Neutral Planner (Milestone 3)
 *
 * Implements docs/exceed-ai-layer3-neutral-ismcts.md and ADR-0014:
 *   - Strict Information-Set isolation (reconstructs silent Engine solely from InformationSetSnapshot)
 *   - Layer 1 rejection-free determinization scaled by difficulty tier (`flat` / `conservation` / `bayesian`)
 *   - Availability-Normalized PUCT (`selectPuct`) over shared InfoSetNode tree
 *   - Asymmetric observability: opponent nodes NEVER inspect AI's hidden hand
 *   - Depth-gated Layer 2 Water-Filling CFR+ at Strike edges & leaves (Trap 1 guardrail)
 *   - Shared per-turn StrikeTranspositionCache + fast search-local Strike equilibrium memoization
 *   - Smart epsilon-greedy heavy playouts with hard survival filtering
 *   - Bounded-rationality QRE Softmax root selection for difficulty tiers (Champion / Warrior / Student)
 */

import {
  cardHasHitExceedBonus,
  getCardBeforeMoveInfo,
  getEffectiveCardGaugeCost,
  getSetTimeOptionCombatInfo,
} from '../calibration/features.ts';
import {
  CompiledBeliefModel,
  buildOpponentBeliefForTier,
  computeOnlineOpponentProfile,
} from '../layer1/index.ts';
import {
  StrikeTranspositionCache,
  canCardReachAtDist,
  canCardReachAtDistWithSetOption,
  evaluateNormalizedUtility,
  resolveStrikeYield,
  sampleWeightedChargedIndex,
  selectCheapestForceUids,
  selectPuct,
  solveStrike,
} from '../layer2/index.ts';
import type {
  EquilibriumResult,
  Layer2CardInstance,
  Layer2EngineInstance,
  Layer2EnginePlayer,
  StrikeAction,
} from '../layer2/types.ts';
import type { EngineGlobals, InformationSetSnapshot, NeutralActionPayload } from '../worker/protocol.ts';
import { enumerateCanonicalNeutralMacros, selectBestOverdriveOption } from './force-pruner.ts';
import {
  evaluateNeutralState,
  isSuicidalNeutralAction,
  scoreNeutralActionQuick,
} from './neutral-evaluator.ts';
import { scorePersonaNeutralBias } from './persona.ts';
import {
  type BeliefMode,
  type DifficultyTier,
  type EdgeStats,
  type InfoSetNode,
  type NeutralMacroAction,
  type NeutralPlanOptions,
  type NeutralPlanResult,
  type RootActionSummary,
  resolveTierConfig,
} from './types.ts';

function sampleCategorical(probs: readonly number[], rng: () => number): number {
  const r = rng();
  let acc = 0;
  for (let i = 0; i < probs.length; i++) {
    acc += probs[i];
    if (r <= acc) return i;
  }
  return Math.max(0, probs.length - 1);
}

function softmax(scores: readonly number[], temperature = 1.0): number[] {
  if (scores.length === 0) return [];
  const t = Math.max(1e-6, temperature);
  let maxVal = -Infinity;
  for (let i = 0; i < scores.length; i++) {
    if (scores[i] > maxVal) maxVal = scores[i];
  }
  const exps = new Array<number>(scores.length);
  let sum = 0;
  for (let i = 0; i < scores.length; i++) {
    const e = Math.exp((scores[i] - maxVal) / t);
    exps[i] = e;
    sum += e;
  }
  const inv = sum > 0 ? 1 / sum : 1 / scores.length;
  for (let i = 0; i < scores.length; i++) {
    exps[i] *= inv;
  }
  return exps;
}

/**
 * Canonical Information-Set hash for `actingId`.
 * For `rootActorId`, hashes public state + own private `handSig`.
 * For the opponent (`actingId !== rootActorId`), hashes public state + a compact
 * 6-state tactical hand-readiness bucket `(inRangeThreatTier, canPayMoveIntoRange)`
 * instead of exact 5-card `handSig` — preventing tree collapse across determinizations.
 */
function poisonCloudsSig(player: Layer2EnginePlayer): string {
  if (!Array.isArray(player.poisonClouds) || player.poisonClouds.length === 0) return '-';
  return [...player.poisonClouds].sort((a, b) => a - b).join(',');
}

function computeInfoSetKey(
  engine: Layer2EngineInstance,
  actingId: 'p1' | 'p2',
  rootActorId: 'p1' | 'p2',
  globals: EngineGlobals,
): string {
  const act = engine.P(actingId);
  const opp = engine.P(engine.other(actingId));
  let handSig: string;
  if (actingId === rootActorId) {
    handSig = act.hand
      .map((c) => c.key)
      .sort()
      .join(',');
  } else {
    const dist = Math.abs(act.pos - opp.pos);
    const gauge = engine.gaugeCount(act);
    const charDef = globals.CHARACTERS[act.characterKey] as Record<string, any> | undefined;
    let inRangeCount = 0;
    let hasStrongOrEx = false;
    const keyCounts = new Map<string, number>();
    let totalForce = 0;
    for (const c of act.hand) {
      totalForce += engine.forceValueOfCard(c);
      keyCounts.set(c.key, (keyCounts.get(c.key) || 0) + 1);
      const isInvalid = !!(charDef && typeof charDef.invalidStrikeCard === 'function' && charDef.invalidStrikeCard(act, c));
      if (!isInvalid && !c.alwaysMiss && getEffectiveCardGaugeCost(engine, act, c) <= gauge && canCardReachAtDist(c, dist, act, opp, charDef)) {
        inRangeCount++;
        if (c.type === 'ultra' || (c.pow || 0) >= 5 || (keyCounts.get(c.key) || 0) >= 2) {
          hasStrongOrEx = true;
        }
      }
    }
    const threatTier = inRangeCount === 0 ? 0 : hasStrongOrEx || inRangeCount >= 3 ? 2 : 1;
    const canMove = totalForce >= 1 ? 1 : 0;
    handSig = `B:${threatTier}:${canMove}`;
  }
  const actBoosts = act.boostsInPlay
    .map((b) => b.card.key)
    .sort()
    .join(',');
  const oppBoosts = opp.boostsInPlay
    .map((b) => b.card.key)
    .sort()
    .join(',');
  return [
    actingId,
    act.pos,
    opp.pos,
    act.eddiePos ?? -1,
    opp.eddiePos ?? -1,
    act.whirlwindPos ?? -1,
    opp.whirlwindPos ?? -1,
    act.life,
    opp.life,
    act.gauge.length,
    opp.gauge.length,
    act.hand.length,
    opp.hand.length,
    act.deck.length,
    opp.deck.length,
    act.exceeded ? 1 : 0,
    opp.exceeded ? 1 : 0,
    act.reshuffleUsed ? 1 : 0,
    opp.reshuffleUsed ? 1 : 0,
    act.advantage ? 1 : 0,
    act.turnState?.hadAdvantageThisTurn ? 1 : 0,
    act.turnState?.canceledThisTurn ? 1 : 0,
    act.turnState?.movedActionThisTurn ? 1 : 0,
    opp.turnState?.movedActionThisTurn ? 1 : 0,
    act.extraActionsRemaining || 0,
    act.chargedCard ? act.chargedCard.key : '',
    opp.chargedCard ? 1 : 0,
    Array.isArray(act.fuhaCards) ? act.fuhaCards.length : 0,
    Array.isArray(opp.fuhaCards) ? opp.fuhaCards.length : 0,
    act.kunai || 0,
    opp.kunai || 0,
    act.poisoned ? 1 : 0,
    opp.poisoned ? 1 : 0,
    poisonCloudsSig(act),
    poisonCloudsSig(opp),
    Array.isArray(act.mines) && act.mines.length > 0 ? [...act.mines].sort((a, b) => a - b).join(',') : '-',
    Array.isArray(opp.mines) && opp.mines.length > 0 ? [...opp.mines].sort((a, b) => a - b).join(',') : '-',
    Array.isArray(act.sealedCards) ? act.sealedCards.length : 0,
    Array.isArray(opp.sealedCards) ? opp.sealedCards.length : 0,
    Array.isArray(act.overdrive) ? act.overdrive.length : 0,
    Array.isArray(opp.overdrive) ? opp.overdrive.length : 0,
    actBoosts,
    oppBoosts,
    handSig,
  ].join('|');
}

/**
 * Single-Observer Strike memo key from `rootActorId`'s Information Set.
 * Hashes ONLY `rootActorId`'s hand + public state (NEVER opponent's hidden hand),
 * guaranteeing high cache hit rates across determinizations and zero Reverse Leakage.
 */
function buildStrikeMemoKey(
  engine: Layer2EngineInstance,
  rootActorId: 'p1' | 'p2',
  initiatorId: 'p1' | 'p2',
  freeCritical: boolean,
): string {
  const me = engine.P(rootActorId);
  const opp = engine.P(engine.other(rootActorId));
  const myHand = me.hand
    .map((c) => c.key)
    .sort()
    .join(',');
  const myBoosts = me.boostsInPlay
    .map((b) => b.card.key)
    .sort()
    .join(',');
  const oppBoosts = opp.boostsInPlay
    .map((b) => b.card.key)
    .sort()
    .join(',');
  return [
    initiatorId === rootActorId ? 'I' : 'D',
    freeCritical ? 1 : 0,
    me.pos,
    opp.pos,
    me.eddiePos ?? -1,
    opp.eddiePos ?? -1,
    me.whirlwindPos ?? -1,
    opp.whirlwindPos ?? -1,
    me.life,
    opp.life,
    me.gauge.length,
    opp.gauge.length,
    me.exceeded ? 1 : 0,
    opp.exceeded ? 1 : 0,
    me.reshuffleUsed ? 1 : 0,
    opp.reshuffleUsed ? 1 : 0,
    opp.hand.length,
    opp.deck.length,
    opp.discard.length,
    me.chargedCard ? me.chargedCard.key : '',
    opp.chargedCard ? 1 : 0,
    Array.isArray(me.fuhaCards) ? me.fuhaCards.length : 0,
    Array.isArray(opp.fuhaCards) ? opp.fuhaCards.length : 0,
    me.kunai || 0,
    opp.kunai || 0,
    me.turnState?.hadAdvantageThisTurn ? 1 : 0,
    opp.turnState?.hadAdvantageThisTurn ? 1 : 0,
    me.turnState?.canceledThisTurn ? 1 : 0,
    opp.turnState?.canceledThisTurn ? 1 : 0,
    me.turnState?.actionStrikeThisTurn ? 1 : 0,
    opp.turnState?.actionStrikeThisTurn ? 1 : 0,
    me.turnState?.movedActionThisTurn ? 1 : 0,
    opp.turnState?.movedActionThisTurn ? 1 : 0,
    me.poisoned ? 1 : 0,
    opp.poisoned ? 1 : 0,
    poisonCloudsSig(me),
    poisonCloudsSig(opp),
    Array.isArray(me.mines) && me.mines.length > 0 ? [...me.mines].sort((a, b) => a - b).join(',') : '-',
    Array.isArray(opp.mines) && opp.mines.length > 0 ? [...opp.mines].sort((a, b) => a - b).join(',') : '-',
    Array.isArray(me.sealedCards) ? me.sealedCards.length : 0,
    Array.isArray(opp.sealedCards) ? opp.sealedCards.length : 0,
    Array.isArray(me.overdrive) ? me.overdrive.length : 0,
    Array.isArray(opp.overdrive) ? opp.overdrive.length : 0,
    myBoosts,
    oppBoosts,
    myHand,
  ].join('|');
}

function buildTierOpponentBelief(
  infoSet: InformationSetSnapshot,
  globals: EngineGlobals,
  beliefMode: BeliefMode,
): CompiledBeliefModel {
  return buildOpponentBeliefForTier(infoSet, globals, beliefMode).compiled;
}

/**
 * Resolves a concrete StrikeAction into an Engine attack selection on `player`,
 * strictly respecting cards actually held in `player.hand` (falling back to Wild Swing).
 */
function materializeConcreteStrikeSelection(
  engine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opp: Layer2EnginePlayer,
  action: StrikeAction,
  isInitiator: boolean,
  pendingFreeCritical: boolean,
): Record<string, any> | null {
  let rawChoice: Record<string, any>;
  if (player.chargedCard) {
    const partner = action.kind === 'ex'
      ? player.hand.find((c) => c.key === player.chargedCard!.key)
      : null;
    if (partner && (typeof engine.canPayStrikeCard !== 'function' || engine.canPayStrikeCard(player, player.chargedCard, { isEX: true, secondCard: partner }))) {
      rawChoice = { type: 'ex_charged', uid2: partner.uid };
    } else {
      rawChoice = { type: 'charged' };
    }
  } else if (action.kind === 'wild_swing' || !action.cardKey) {
    rawChoice = { type: 'wildswing' };
  } else {
    const copies = player.hand.filter((c) => c.key === action.cardKey);
    if (action.kind === 'ex' && copies.length >= 2) {
      rawChoice = { type: 'ex', uid1: copies[0].uid, uid2: copies[1].uid };
    } else if (copies.length >= 1) {
      rawChoice = { type: 'hand', uid: copies[0].uid };
    } else {
      rawChoice = { type: 'wildswing' };
    }
  }

  let sel = engine.resolveStrikeCardSelection(player, rawChoice);
  if (!sel && !engine.gameOver) {
    sel = engine.resolveStrikeCardSelection(player, player.chargedCard ? { type: 'charged' } : { type: 'wildswing' });
  }
  if (!sel) return null;

  if (action.spendSetTimeOption) {
    const offer = engine.setTimeOptionFor(player, sel.card, isInitiator);
    if (offer) {
      const fCost = offer.cost && offer.cost.force ? offer.cost.force : 0;
      const chosenUids =
        fCost > 0
          ? selectCheapestForceUids(engine, player, opp, fCost).uids
          : null;
      engine.applySetTimeOption(player, opp, sel.card, chosenUids, action.setTimeChoiceKey ?? null);
    }
  }

  if (action.faceUp && !sel.fromWildSwing) {
    sel.faceUp = true;
    engine.setFaceUpThisStrike(player, true);
  }

  const freeCrit = pendingFreeCritical || engine.hasFreeCriticalBoost(player, sel.card);
  if (action.spendCrit || freeCrit) {
    if (!freeCrit && engine.canPayCritical(player)) {
      const spent = engine.spendGauge(player, 1);
      player.discard.push(...spent);
      sel.criticalPaid = true;
    } else if (freeCrit) {
      sel.criticalPaid = true;
    } else {
      sel.criticalPaid = false;
    }
  } else {
    sel.criticalPaid = false;
  }

  if (!sel.fromWildSwing && action.fuhaSpent && action.fuhaSpent > 0 && typeof engine.spendFuha === 'function') {
    const stored = Array.isArray(player.fuhaCards) ? player.fuhaCards.length : 0;
    const maxSpend = sel.card && sel.card.allowsExtraFuhaSpend ? stored : Math.min(1, stored);
    const actual = Math.min(action.fuhaSpent, maxSpend);
    if (actual > 0) {
      sel.fuhaSpent = engine.spendFuha(player, actual);
    }
  }
  if (!sel.fromWildSwing && action.kunaiMode && action.kunaiMode !== 'none' && typeof engine.spendSetTimeKunai === 'function') {
    if (engine.spendSetTimeKunai(player)) {
      (sel as Record<string, unknown>).kunaiMode = action.kunaiMode;
    }
  }

  return sel;
}

/**
 * Samples one legal defender StrikeAction from Layer 2's opponent equilibrium strategy
 * constrained strictly to the concrete determinized `defender.hand`.
 */
function sampleLegalDefenderAction(
  eq: EquilibriumResult,
  defender: Layer2EnginePlayer,
  rng: () => number,
): StrikeAction {
  const handCounts = new Map<string, number>();
  for (const c of defender.hand) {
    handCounts.set(c.key, (handCounts.get(c.key) || 0) + 1);
  }

  const legalActions: StrikeAction[] = [];
  const legalWeights: number[] = [];
  let weightSum = 0;

  for (let j = 0; j < eq.opponentActions.length; j++) {
    const oa = eq.opponentActions[j];
    const w = eq.opponentStrategy[j] || 0;
    if (oa.kind === 'wild_swing') {
      legalActions.push(oa);
      legalWeights.push(w);
      weightSum += w;
    } else if (oa.cardKey) {
      const cnt = handCounts.get(oa.cardKey) || 0;
      if ((oa.kind === 'single' && cnt >= 1) || (oa.kind === 'ex' && cnt >= 2)) {
        legalActions.push(oa);
        legalWeights.push(w);
        weightSum += w;
      }
    }
  }

  if (legalActions.length === 0) {
    return {
      id: 'ws',
      kind: 'wild_swing',
      cardKey: null,
      gaugeCost: 0,
      cardsCommitted: 0,
      spendCrit: false,
      faceUp: false,
      spendSetTimeOption: false,
    };
  }

  if (weightSum <= 1e-12) {
    const idx = Math.floor(rng() * legalActions.length);
    return legalActions[Math.min(legalActions.length - 1, idx)];
  }

  const probs = legalWeights.map((w) => w / weightSum);
  return legalActions[sampleCategorical(probs, rng)];
}

/**
 * Fast quick-scoring Strike card picker for deep MCTS heavyRollout concrete clashes (~0.07 ms).
 */
const ROLLOUT_HIT_ADV_CACHE = new WeakMap<object, boolean>();
function cardHasHitAdvantage(card: Layer2CardInstance): boolean {
  const hit = ROLLOUT_HIT_ADV_CACHE.get(card);
  if (hit !== undefined) return hit;
  const txt = typeof card.text === 'string' ? card.text : '';
  const has = txt.includes('Advantage') && /Hit:\s*[^\n]*\bAdvantage\b/i.test(txt);
  ROLLOUT_HIT_ADV_CACHE.set(card, has);
  return has;
}

export type StrikeArchetype = 'fast_attack' | 'heavy_guard' | 'block_focus' | 'ultra' | 'wild_swing';

export interface RolloutArchetypeEntry {
  readonly counts: Record<StrikeArchetype, number>;
  total: number;
}

export type RolloutArchetypeTable = Map<string, RolloutArchetypeEntry>;

const CACHE_ARCHETYPE_TABLES = new WeakMap<object, RolloutArchetypeTable>();
const CHAR_CARD_LOOKUP_CACHE = new WeakMap<object, Map<string, Record<string, any>>>();

export function getOrCreateArchetypeTable(cache: object): RolloutArchetypeTable {
  let tbl = CACHE_ARCHETYPE_TABLES.get(cache);
  if (!tbl) {
    tbl = new Map<string, RolloutArchetypeEntry>();
    CACHE_ARCHETYPE_TABLES.set(cache, tbl);
  }
  return tbl;
}

export function classifyStrikeCardArchetype(
  card: Layer2CardInstance | Record<string, any> | null | undefined,
  isWildSwing = false,
): StrikeArchetype {
  if (isWildSwing || !card) return 'wild_swing';
  if (card.alwaysMiss) return 'block_focus';
  if (card.type === 'ultra' || card.type === 'fatality' || card.isFatality) return 'ultra';
  const spd = Number(card.spd) || 0;
  const grd = Number(card.grd) || 0;
  const arm = Number(card.arm) || 0;
  const hooks = (card.hooks || {}) as Record<string, any>;
  if (spd >= 5) return 'fast_attack';
  if (grd >= 4 || arm >= 2 || hooks.stunImmune || hooks.hitImmuneToFasterAttacks || (card as Record<string, any>).stunImmune) {
    return 'heavy_guard';
  }
  return spd >= 4 ? 'fast_attack' : 'heavy_guard';
}

function archetypeBucketKey(playerId: 'p1' | 'p2', dist: number, isInitiator: boolean): string {
  const db = dist <= 1 ? 1 : dist <= 2 ? 2 : dist <= 4 ? 3 : 4;
  return `${playerId}|${db}|${isInitiator ? 1 : 0}`;
}

function lookupCardDefForArchetype(
  cardKey: string | undefined,
  charDef: Record<string, any> | undefined,
  globals: EngineGlobals,
): Record<string, any> | null {
  if (!cardKey) return null;
  if (charDef) {
    let map = CHAR_CARD_LOOKUP_CACHE.get(charDef);
    if (!map) {
      map = new Map<string, Record<string, any>>();
      const addList = (arr: readonly any[] | undefined) => {
        if (!Array.isArray(arr)) return;
        for (let i = 0; i < arr.length; i++) {
          const c = arr[i];
          if (c && c.key) map!.set(String(c.key), c);
        }
      };
      addList(charDef.specials);
      addList(charDef.ultras);
      if (charDef.astral && charDef.astral.key) map.set(String(charDef.astral.key), charDef.astral);
      if (charDef.fatality && charDef.fatality.key) map.set(String(charDef.fatality.key), charDef.fatality);
      addList(globals.NORMALS);
      addList(globals.GG_NORMALS);
      CHAR_CARD_LOOKUP_CACHE.set(charDef, map);
    }
    const found = map.get(cardKey);
    if (found) return found;
  }
  for (let i = 0; i < globals.NORMALS.length; i++) {
    if (globals.NORMALS[i].key === cardKey) return globals.NORMALS[i] as Record<string, any>;
  }
  if (Array.isArray(globals.GG_NORMALS)) {
    for (let i = 0; i < globals.GG_NORMALS.length; i++) {
      if (globals.GG_NORMALS[i].key === cardKey) return globals.GG_NORMALS[i] as Record<string, any>;
    }
  }
  return null;
}

export function recordEquilibriumArchetypePriors(
  table: RolloutArchetypeTable,
  rootActorId: 'p1' | 'p2',
  oppId: 'p1' | 'p2',
  dist: number,
  initiatorId: 'p1' | 'p2',
  eq: EquilibriumResult,
  rootCharDef: Record<string, any> | undefined,
  oppCharDef: Record<string, any> | undefined,
  globals: EngineGlobals,
): void {
  const accumulate = (
    playerId: 'p1' | 'p2',
    isInitiator: boolean,
    actions: readonly StrikeAction[],
    strategy: readonly number[],
    charDef: Record<string, any> | undefined,
  ) => {
    if (!actions || !strategy || actions.length === 0) return;
    const key = archetypeBucketKey(playerId, dist, isInitiator);
    let entry = table.get(key);
    if (!entry) {
      entry = {
        counts: { fast_attack: 0, heavy_guard: 0, block_focus: 0, ultra: 0, wild_swing: 0 },
        total: 0,
      };
      table.set(key, entry);
    }
    // Exponentially cap old mass so late-match adaptation stays responsive
    if (entry.total > 18) {
      const scale = 0.75;
      entry.counts.fast_attack *= scale;
      entry.counts.heavy_guard *= scale;
      entry.counts.block_focus *= scale;
      entry.counts.ultra *= scale;
      entry.counts.wild_swing *= scale;
      entry.total *= scale;
    }
    for (let i = 0; i < actions.length; i++) {
      const p = strategy[i] || 0;
      if (p <= 0.01) continue;
      const act = actions[i];
      const isWs = act.kind === 'wild_swing';
      const cDef = isWs ? null : lookupCardDefForArchetype(act.cardKey ?? undefined, charDef, globals);
      const arch = classifyStrikeCardArchetype(cDef, isWs);
      entry.counts[arch] += p;
      entry.total += p;
    }
  };

  const rootIsInit = initiatorId === rootActorId;
  accumulate(rootActorId, rootIsInit, eq.actions, eq.strategy, rootCharDef);
  accumulate(oppId, !rootIsInit, eq.opponentActions, eq.opponentStrategy, oppCharDef);
}

export function getArchetypePriorBonus(
  table: RolloutArchetypeTable | undefined,
  playerId: 'p1' | 'p2',
  dist: number,
  isInitiator: boolean,
  card: Layer2CardInstance | Record<string, any> | null | undefined,
  isWildSwing = false,
): number {
  if (!table) return 0;
  const entry = table.get(archetypeBucketKey(playerId, dist, isInitiator));
  if (!entry || entry.total < 0.75) return 0;
  const arch = classifyStrikeCardArchetype(card, isWildSwing);
  const freq = entry.counts[arch] / entry.total;
  return (freq - 0.2) * 1.15;
}

const ROLLOUT_HIT_PUSH_CACHE = new WeakMap<object, boolean>();
const ROLLOUT_CHAR_WAS_HIT_CACHE = new WeakMap<object, { hasWasHit: boolean; hasCleanupBoost: boolean }>();

function cardHasHitPush(card: Layer2CardInstance): boolean {
  const hit = ROLLOUT_HIT_PUSH_CACHE.get(card);
  if (hit !== undefined) return hit;
  const k = card.key;
  const res =
    k === 'grasp' ||
    k === 'gg_grasp' ||
    (typeof card.text === 'string' && card.text.includes('Push') && /Hit:[^\n]*Push\s+\d/i.test(card.text));
  ROLLOUT_HIT_PUSH_CACHE.set(card, res);
  return res;
}

function getRolloutCharFlags(charDef: Record<string, any> | undefined): { hasWasHit: boolean; hasCleanupBoost: boolean } {
  if (!charDef) return { hasWasHit: false, hasCleanupBoost: false };
  const hit = ROLLOUT_CHAR_WAS_HIT_CACHE.get(charDef);
  if (hit !== undefined) return hit;
  const res = {
    hasWasHit: typeof charDef.attackBeforeHook === 'function' && /wasHit/.test(String(charDef.attackBeforeHook)),
    hasCleanupBoost: typeof charDef.onStrikeCleanup === 'function' && /boostsInPlay/.test(String(charDef.onStrikeCleanup)),
  };
  ROLLOUT_CHAR_WAS_HIT_CACHE.set(charDef, res);
  return res;
}

function getCharWasHitCounterPow(
  charDef: Record<string, any> | undefined,
  player: Layer2EnginePlayer,
  opp: Layer2EnginePlayer,
  card: Layer2CardInstance,
): number {
  if (!charDef || !getRolloutCharFlags(charDef).hasWasHit || card.alwaysMiss) return 0;
  try {
    const baseCtx = { attacker: { ...player, strikeState: { ...(player.strikeState || {}), wasHit: false } }, attackerCard: card, defender: opp, powBonus: 0, engine: { logMsg() {} } };
    charDef.attackBeforeHook(baseCtx);
    const hitCtx = { attacker: { ...player, strikeState: { ...(player.strikeState || {}), wasHit: true } }, attackerCard: card, defender: opp, powBonus: 0, engine: { logMsg() {} } };
    charDef.attackBeforeHook(hitCtx);
    return Math.max(0, (Number(hitCtx.powBonus) || 0) - (Number(baseCtx.powBonus) || 0));
  } catch {
    return 0;
  }
}

export function pickFastRolloutStrikeSelection(
  simEngine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opp: Layer2EnginePlayer,
  isInitiator: boolean,
  pendingFreeCritical: boolean,
  charactersMap: Record<string, any> | undefined,
  rng: () => number,
  archetypeTable?: RolloutArchetypeTable,
): Record<string, any> | null {
  const dist = Math.abs(player.pos - opp.pos);
  const charDef = charactersMap ? charactersMap[player.characterKey] : undefined;

  let sel: Record<string, any> | null = null;
  if (player.chargedCard) {
    const ch = player.chargedCard;
    const partner = player.hand.find((c) => c.key === ch.key);
    const inRange = canCardReachAtDist(ch, dist, player, opp, charDef, undefined, isInitiator);
    const canEx = !!(partner && inRange && !ch.alwaysMiss &&
      (typeof simEngine.canPayStrikeCard !== 'function' || simEngine.canPayStrikeCard(player, ch, { isEX: true, secondCard: partner })));
    const choice = canEx && player.hand.length >= 2
      ? { type: 'ex_charged', uid2: partner!.uid }
      : { type: 'charged' };
    sel = simEngine.resolveStrikeCardSelection(player, choice);
    if (!sel) return null;
  } else {
    if (!isInitiator && simEngine.mustWildSwing(opp, player)) {
      return simEngine.resolveStrikeCardSelection(player, { type: 'wildswing' });
    }
    const gaugeCount = simEngine.gaugeCount(player);
    const byKey = new Map<string, Layer2CardInstance[]>();
    for (const c of player.hand) {
      const arr = byKey.get(c.key);
      if (arr) arr.push(c);
      else byKey.set(c.key, [c]);
    }

    let bestChoice: Record<string, any> = { type: 'wildswing' };
    const wsArchBonus = getArchetypePriorBonus(archetypeTable, player.id, dist, isInitiator, null, true);
    let bestScore = -1.5 + wsArchBonus;
    let bestNeedsSetOpt = false;
    let bestSetOptForce = 0;

    let totalHandForce = 0;
    for (const hc of player.hand) totalHandForce += simEngine.forceValueOfCard(hc);

    const sharedAfterActive =
      player.boostsInPlay.some((b) => !!(b && b.card && b.card.boost && (b.card.boost as Record<string, any>).sharedAfterDamageAndDiscard)) ||
      opp.boostsInPlay.some((b) => !!(b && b.card && b.card.boost && (b.card.boost as Record<string, any>).sharedAfterDamageAndDiscard));
    const setOptInfo = getSetTimeOptionCombatInfo(charDef, !!player.exceeded);

    for (const copies of byKey.values()) {
      const c = copies[0];
      if (!c || getEffectiveCardGaugeCost(simEngine, player, c) > gaugeCount) continue;
      if (!simEngine.isValidStrikeCard(player, c, { isInitiator })) continue;
      if (typeof simEngine.canPayStrikeCard === 'function' && !simEngine.canPayStrikeCard(player, c)) continue;
      const isFat = !!(c.isFatality || c.type === 'fatality');
      const fatThresh = c.fatalityThreshold != null ? c.fatalityThreshold : 8;
      if (isFat && (!isInitiator || opp.life > fatThresh)) continue;
      const baseInRange = canCardReachAtDist(c, dist, player, opp, charDef, undefined, isInitiator);
      let inRange = baseInRange;
      let needsSetOpt = false;
      let setOptGaugeCost = 0;
      let setOptForceCost = 0;
      let setOptPowBonus = 0;
      let setOptSpdBonus = 0;
      let setOptArmBonus = 0;
      let setOptGrdBonus = 0;
      const effCardGauge = getEffectiveCardGaugeCost(simEngine, player, c);
      const remForce = Math.max(0, totalHandForce - simEngine.forceValueOfCard(c));
      if (!baseInRange && isInitiator && typeof simEngine.setTimeOptionFor === 'function') {
        const offer = simEngine.setTimeOptionFor(player, c, true);
        if (offer) {
          const optCost = offer.cost || {};
          setOptGaugeCost = Number(optCost.gauge) || 0;
          setOptForceCost = Number(optCost.force) || 0;
          const optLifeCost = Number(optCost.life) || 0;
          const exceedCostRoll = typeof simEngine.exceedCostFor === 'function' ? simEngine.exceedCostFor(player) : 3;
          const breaksHighExceed =
            setOptGaugeCost > 0 &&
            !player.exceeded &&
            exceedCostRoll >= 4 &&
            gaugeCount >= exceedCostRoll - 1 &&
            gaugeCount - setOptGaugeCost < exceedCostRoll &&
            opp.life > 12;
          const pullsSafelyAndWell = (() => {
            if (!(setOptInfo && setOptInfo.pullAmount > 0 && setOptInfo.rangeBonus === 0)) return true;
            if (dist <= 1 || c.alwaysMiss) return false;
            const actualPull = Math.min(setOptInfo.pullAmount, Math.max(0, dist - 1));
            const pullDir = opp.pos > player.pos ? -1 : 1;
            const simOppAfterPull = { ...opp, pos: opp.pos + pullDir * actualPull };
            const postPullDist = Math.abs(player.pos - simOppAfterPull.pos);
            if (!canCardReachAtDist(c, postPullDist, player, simOppAfterPull, charDef, undefined, true)) {
              return false;
            }
            if (!player.exceeded && gaugeCount <= exceedCostRoll && setOptGaugeCost > 0) {
              return (c.pow || 0) >= 5 || (c.pow || 0) >= opp.life || cardHasHitAdvantage(c);
            }
            return true;
          })();
          if (
            !breaksHighExceed &&
            pullsSafelyAndWell &&
            effCardGauge + setOptGaugeCost <= gaugeCount &&
            setOptForceCost <= remForce &&
            (optLifeCost <= 0 || player.life > optLifeCost) &&
            canCardReachAtDistWithSetOption(c, dist, player, opp, charDef, remForce, gaugeCount, true)
          ) {
            inRange = true;
            needsSetOpt = true;
            if (setOptInfo) {
              setOptPowBonus = setOptInfo.powBonus;
              setOptSpdBonus = setOptInfo.spdBonus;
              setOptArmBonus = setOptInfo.armBonus;
              setOptGrdBonus = setOptInfo.grdBonus;
            }
          }
        }
      }
      const hooks = (c.hooks || {}) as Record<string, any>;
      const defPowBonus = !isInitiator && hooks.powBonusIfDefending ? Number(hooks.powBonusIfDefending) || 0 : 0;
      const defSpdBonus = !isInitiator && hooks.spdBonusIfDefending ? Number(hooks.spdBonusIfDefending) || 0 : 0;
      const defArmBonus = !isInitiator && hooks.armBonusIfDefending ? Number(hooks.armBonusIfDefending) || 0 : 0;
      const defGrdBonus = !isInitiator && hooks.grdBonusIfDefending ? Number(hooks.grdBonusIfDefending) || 0 : 0;
      const dynRangeChar = !!(charDef && charDef.attackStatModsDynamicRange === true);
      let modEvalDist = dist;
      let modOppAtEdge = opp.pos === 0 || opp.pos === 8;
      if (dynRangeChar && c.type !== 'normal' && typeof charDef?.attackStatMods === 'function') {
        const bm = getCardBeforeMoveInfo(c);
        if (bm.close > 0) {
          modEvalDist = Math.max(1, dist - bm.close);
        } else if (bm.advance > 0) {
          let advPos = player.pos;
          const step = opp.pos > player.pos ? 1 : -1;
          for (let s = 0; s < bm.advance; s++) {
            let next = advPos + step;
            if (next === opp.pos) next += step;
            if (next < 0 || next > 8) break;
            advPos = next;
          }
          modEvalDist = Math.abs(advPos - opp.pos);
        } else if (bm.retreat > 0) {
          const away = player.pos < opp.pos ? -1 : 1;
          const landed = Math.max(0, Math.min(8, player.pos + away * bm.retreat));
          modEvalDist = Math.abs(landed - opp.pos);
        }
      }
      const charMod = (charDef && typeof charDef.attackStatMods === 'function')
        ? (charDef.attackStatMods(player, c, { initiator: isInitiator, dist: modEvalDist, oppAtEdge: modOppAtEdge }) as Record<string, any> | null | undefined)
        : null;
      const normMod = (c.type === 'normal' && charDef && typeof charDef.normalsStatMods === 'function')
        ? (charDef.normalsStatMods(player) as Record<string, number> | null | undefined)
        : null;
      const mPow = (charMod?.pow || 0) + (normMod?.pow || 0);
      const mSpd = (charMod?.spd || 0) + (normMod?.spd || 0);
      const mArm = (charMod?.arm || 0) + (normMod?.arm || 0);
      const mGrd = (charMod?.grd || 0) + (normMod?.grd || 0);
      if (
        baseInRange &&
        !c.alwaysMiss &&
        setOptInfo &&
        (!setOptInfo.initiatorOnly || isInitiator) &&
        (setOptInfo.powBonus > 0 || setOptInfo.spdBonus > 0) &&
        typeof simEngine.setTimeOptionFor === 'function' &&
        effCardGauge + setOptInfo.gaugeCost <= gaugeCount &&
        setOptInfo.forceCost <= remForce &&
        (setOptInfo.lifeCost <= 0 || player.life > setOptInfo.lifeCost)
      ) {
        const basePowTotal = (c.pow || 0) + defPowBonus + mPow;
        const optGain =
          0.35 * setOptInfo.powBonus +
          0.32 * setOptInfo.spdBonus +
          0.2 * setOptInfo.armBonus +
          (basePowTotal < opp.life && basePowTotal + setOptInfo.powBonus >= opp.life ? 2.0 : 0);
        const optCostVal = setOptInfo.gaugeCost * 0.45 + setOptInfo.forceCost * 0.35 + setOptInfo.lifeCost * 0.25;
        if (optGain > optCostVal + 0.05 && simEngine.setTimeOptionFor(player, c, isInitiator)) {
          needsSetOpt = true;
          setOptGaugeCost = setOptInfo.gaugeCost;
          setOptForceCost = setOptInfo.forceCost;
          setOptPowBonus = setOptInfo.powBonus;
          setOptSpdBonus = setOptInfo.spdBonus;
          setOptArmBonus = setOptInfo.armBonus;
          setOptGrdBonus = setOptInfo.grdBonus;
        }
      }
      const isWasHitCounter =
        typeof c.text === 'string' && /Before:\s*If\s+you\s+were\s+hit\b/i.test(c.text) && (c.pow || 0) <= 2;
      let liveModPow = 0;
      let liveModSpd = 0;
      let liveModArm = 0;
      let liveModGrd = 0;
      if (typeof hooks.liveStatMods === 'function') {
        try {
          const lm = hooks.liveStatMods(player, opp) as Record<string, number> | null | undefined;
          if (lm) {
            liveModPow = Number(lm.pow) || 0;
            liveModSpd = Number(lm.spd) || 0;
            liveModArm = Number(lm.arm) || 0;
            liveModGrd = Number(lm.grd) || 0;
          }
        } catch {
          // Ignore hooks needing extra strike state
        }
      }
      const discardScalePowRoll =
        typeof c.text === 'string' &&
        c.text.includes('discard') &&
        /Hit:\s*\+\d+\s*POW\s+for\s+each\s+card\s+in\s+(?:your\s+)?discard/i.test(c.text)
          ? Math.min(12, Array.isArray(player.discard) ? player.discard.length : 0)
          : 0;
      let topDeckPowRoll = 0;
      if ((c.pow || 0) === 0 && typeof c.text === 'string' && /top card of your deck.*printed POW/i.test(c.text)) {
        const topKnown = Array.isArray(player.knownDeckTop) && player.knownDeckTop.length > 0 ? player.knownDeckTop[player.knownDeckTop.length - 1] : null;
        const topCard = topKnown && Array.isArray(player.deck) && player.deck.length > 0 ? player.deck[player.deck.length - 1] : null;
        topDeckPowRoll = topCard && topCard.key === topKnown ? (Number(topCard.pow) || 0) : 4.5;
      }
      const saikyoDiscardPowRoll =
        typeof c.text === 'string' && /Discard up to 3 cards at random/i.test(c.text)
          ? Math.min(2, Math.max(0, player.hand.length - 1))
          : 0;
      const sideSwapExceedBonus =
        player.exceeded && charDef && charDef.exceededSideSwapHit &&
        typeof c.text === 'string' && /Before:\s*Advance/i.test(c.text) && dist <= 3
          ? 0.55
          : 0;
      const effPowRoll = (c.pow || 0) + defPowBonus + mPow + setOptPowBonus + liveModPow + discardScalePowRoll + topDeckPowRoll + saikyoDiscardPowRoll;
      const effSpdRoll =
        (c.spd || 0) +
        defSpdBonus +
        mSpd +
        setOptSpdBonus +
        liveModSpd +
        ((c as Record<string, any>).spdPerGaugeCard ? gaugeCount : 0);
      const remGaugeAfterReveal = Math.max(0, gaugeCount - effCardGauge - setOptGaugeCost);
      const effArmRoll =
        (c.arm || 0) +
        defArmBonus +
        mArm +
        setOptArmBonus +
        liveModArm +
        (hooks.reactiveArmPerGauge ? Math.min(9, (Number(hooks.reactiveArmPerGauge) || 0) * remGaugeAfterReveal) : 0);
      const effGrdRoll = (c.grd || 0) + defGrdBonus + mGrd + setOptGrdBonus + liveModGrd;
      let score = inRange
        ? 1.8 + 0.35 * effPowRoll + 0.32 * effSpdRoll + 0.2 * effArmRoll + 0.12 * effGrdRoll + sideSwapExceedBonus
        : -2.4 + 0.15 * effArmRoll + 0.1 * effGrdRoll;
      if (inRange && !c.alwaysMiss && hooks.reactiveArmPerGauge && effSpdRoll <= 1 && effGrdRoll <= 4 && remGaugeAfterReveal <= 1) {
        score -= 0.25 * Math.max(0, effPowRoll - 4);
      }
      if (inRange && !c.alwaysMiss && effCardGauge >= 3 && !player.exceeded && effPowRoll < opp.life) {
        const excCostRoll = typeof simEngine.exceedCostFor === 'function' ? simEngine.exceedCostFor(player) : 3;
        if (excCostRoll >= 4 && gaugeCount >= excCostRoll - 1 && gaugeCount - effCardGauge < excCostRoll) {
          if (cardHasHitExceedBonus(c)) score -= 1.1;
          else if (gaugeCount >= excCostRoll) score -= 0.65;
        }
      }
      if (c.alwaysMiss && !isInitiator) {
        // Defensive Block/Guard cards are viable only when holding solid ARM/GRD.
        score = Math.max(score, -0.15 + 0.22 * (c.arm || 0) + 0.18 * (c.grd || 0));
      }
      if (inRange && !c.alwaysMiss) {
        if (hooks.beforeOptionalDiscardOwnBoost && player.boostsInPlay.length > 0) {
          score += 0.35 * (Number(hooks.beforeOptionalDiscardOwnBoost.powBonus) || 2);
        }
        if (hooks.ignoreArmor || charMod?.ignoreArmor) score += 0.3;
        if (hooks.ignoreGuard || charMod?.ignoreGuard) score += 0.4;
        if (hooks.hitImmuneToFasterAttacks) score += 1.1;
        if (hooks.beforeOptionalFreeBoost && player.hand.length >= 2) score += 0.55;
        const myPushDraw = Number(charDef?.pushDrawCards) || 0;
        const oppMoveImmRoll = opp.boostsInPlay.some((b) => !!(b && b.card && b.card.boost && b.card.boost.movementImmune));
        if (myPushDraw > 0 && !oppMoveImmRoll && cardHasHitPush(c) && (!player.reshuffleUsed || player.deck.length > 1)) {
          score += (player.hand.length >= 6 ? 0.15 : 0.45) * myPushDraw;
        }
        const charWasHitPow = getCharWasHitCounterPow(charDef, player, opp, c);
        if (charWasHitPow > 0 && (effGrdRoll >= 4 || effArmRoll >= 1 || hooks.stunImmune || (c as Record<string, any>).stunImmune)) {
          if (!isInitiator || effSpdRoll <= 3) {
            score += 0.22 * charWasHitPow + (effArmRoll >= 1 && effGrdRoll >= 4 ? 0.15 : 0);
          }
        }
        const stunPayoff = Number(charDef?.stunGatedPayoff) || 0;
        if (stunPayoff > 0 && effSpdRoll >= 5 && (effPowRoll >= 3 || hooks.ignoreGuard)) {
          score += 0.4 * (player.exceeded ? 1.35 : 1.0);
        }
        if (cardHasHitAdvantage(c)) score += 0.35;
        if (
          typeof c.text === 'string' &&
          /play\s+up\s+to\s+\d+\s+Continuous\s+Boosts?\s+from\s+your\s+discard/i.test(c.text) &&
          Array.isArray(player.discard) &&
          player.discard.length > 0
        ) {
          let contInDiscard = 0;
          for (let di = 0; di < player.discard.length; di++) {
            const dc = player.discard[di];
            if (dc && dc.boost && dc.boost.continuous) contInDiscard++;
          }
          if (contInDiscard > 0) score += 0.55 * Math.min(2, contInDiscard);
        }
        const oppCharDefRoll = charactersMap ? charactersMap[opp.characterKey] : undefined;
        if (oppCharDefRoll && Number(oppCharDefRoll.pushDrawCards) > 0 && hooks.movementImmune) {
          score += 0.35;
        }
        if (oppCharDefRoll && opp.boostsInPlay.some((b) => {
          const be = b as { card?: Layer2CardInstance; ownerId?: string } | undefined;
          return !!(be && be.card && (be.ownerId == null || be.ownerId === opp.id) && be.card.boost && be.card.boost.sustainIfNotStunned);
        })) {
          if (effSpdRoll >= 4 && (effPowRoll >= 4 || hooks.ignoreGuard || charMod?.ignoreGuard)) {
            score += getRolloutCharFlags(oppCharDefRoll).hasCleanupBoost ? 0.35 : 0.2;
          }
        }
        if (oppCharDefRoll && oppCharDefRoll.grantsMutualCriticalPow) {
          if (effSpdRoll >= 5) score += 0.25;
          if (effArmRoll > 0 || hooks.stunImmune || (c as Record<string, any>).stunImmune) score += 0.25;
        }
        if (oppCharDefRoll && Number(oppCharDefRoll.stunGatedPayoff) > 0 && !isInitiator) {
          if (effGrdRoll >= 4 || hooks.stunImmune || (c as Record<string, any>).stunImmune) score += 0.3;
        }
        if (sharedAfterActive) {
          // Faster attacks resolve shared After: damage first; reward sturdy slower answers
          score -= 0.08 * Math.max(0, effSpdRoll - 2);
        }
      }
      if (isWasHitCounter) {
        if (isInitiator) score -= 2.2;
        else if (inRange && (hooks.stunImmune || (c as Record<string, any>).stunImmune || effGrdRoll >= 5)) score += 2.2;
      }
      if (c.type === 'ultra' && inRange) score += 0.9;
      if (isFat && isInitiator && inRange && opp.life <= fatThresh) score += 8.0;
      else if (inRange && effPowRoll >= opp.life) score += 2.0;
      const setOptPenalty = needsSetOpt ? setOptGaugeCost * 0.45 + setOptForceCost * 0.35 : 0;
      const archPrior = getArchetypePriorBonus(archetypeTable, player.id, dist, isInitiator, c, false);
      const archJitter = archPrior !== 0 ? (rng() - 0.5) * 0.14 : 0;
      const adjScore = score - setOptPenalty + archPrior + archJitter;
      if (adjScore > bestScore) {
        bestScore = adjScore;
        const canEx = !!(
          copies.length >= 2 &&
          inRange &&
          adjScore > 3.6 &&
          !c.alwaysMiss &&
          (!needsSetOpt || getEffectiveCardGaugeCost(simEngine, player, c) + setOptGaugeCost <= gaugeCount) &&
          (typeof simEngine.canPayStrikeCard !== 'function' ||
            simEngine.canPayStrikeCard(player, c, { isEX: true, secondCard: copies[1] }))
        );
        bestChoice = canEx
          ? { type: 'ex', uid1: copies[0].uid, uid2: copies[1].uid }
          : { type: 'hand', uid: copies[0].uid };
        bestNeedsSetOpt = needsSetOpt;
        bestSetOptForce = setOptForceCost;
      }
    }

    sel = simEngine.resolveStrikeCardSelection(player, bestChoice);
    if (!sel && !simEngine.gameOver) {
      sel = simEngine.resolveStrikeCardSelection(player, { type: 'wildswing' });
      bestNeedsSetOpt = false;
    }
    if (!sel) return null;
    if (bestNeedsSetOpt && !sel.fromWildSwing && typeof simEngine.applySetTimeOption === 'function') {
      const fUids = bestSetOptForce > 0
        ? selectCheapestForceUids(simEngine, player, opp, bestSetOptForce, charactersMap).uids
        : null;
      simEngine.applySetTimeOption(player, opp, sel.card, fUids, null);
    }
  }
  const freeCrit = !!(pendingFreeCritical || simEngine.hasFreeCriticalBoost(player, sel.card));
  let critPaid = freeCrit;
  if (!freeCrit && simEngine.canPayCritical(player) && sel.card && !sel.card.alwaysMiss) {
    const cardCost = getEffectiveCardGaugeCost(simEngine, player, sel.card);
    const remGauge = simEngine.gaugeCount(player) - cardCost;
    const inRangeSel = canCardReachAtDist(sel.card, dist, player, opp, charDef, undefined, isInitiator);
    const critObj = sel.card.critical as Record<string, any> | undefined;
    const hasCritBefore = !!(critObj && typeof critObj.before === 'function');
    const baseRange = Array.isArray(sel.card.range) ? sel.card.range : null;
    const critMinBonus = Number(critObj?.rangeMinBonus) || 0;
    const critMaxBonus = Number(critObj?.rangeMaxBonus) || 0;
    const wouldSelfWhiffCrit = !!(baseRange && critMinBonus > 0 && baseRange[0] + critMinBonus > dist);
    const needsCritForRange = !!(
      baseRange &&
      (critMinBonus !== 0 || critMaxBonus !== 0) &&
      (dist < baseRange[0] || dist > baseRange[1]) &&
      dist >= baseRange[0] + critMinBonus &&
      dist <= baseRange[1] + critMaxBonus
    );
    const isMutualCritChar = !!(charDef && charDef.grantsMutualCriticalPow);
    const hasCharCrit = !!(
      isMutualCritChar ||
      (charDef && charDef.extraCriticalStatsIfOpponentAtRange1 && dist === 1) ||
      (sel.fromWildSwing && charDef && charDef.wildSwingCriticalStatMods)
    );
    const hasCardCrit = !!sel.card.critical;
    if (!wouldSelfWhiffCrit && remGauge >= 1 && (hasCharCrit || hasCardCrit) && (inRangeSel || (!isMutualCritChar && sel.fromWildSwing))) {
      const exceedCost = typeof simEngine.exceedCostFor === 'function' ? simEngine.exceedCostFor(player) : 3;
      let activeSpdBoosts = 0;
      let posPowBoosts = 0;
      let hasSpdThresholdInPlay = false;
      let spdThresh = 3;
      let spdBonus = 0;
      let hasDoublePowInPlay = !!(sel.card.hooks && (sel.card.hooks as Record<string, any>).doublePositivePowBonuses);
      for (const b of player.boostsInPlay) {
        const bb = b && b.card && b.card.boost;
        if (!bb) continue;
        activeSpdBoosts += ((bb.statMods && bb.statMods.spd) || bb.spd || 0);
        const pMod = ((bb.statMods && bb.statMods.pow) || bb.pow || 0);
        if (pMod > 0) posPowBoosts += pMod;
        if (bb.doublePositivePowBonuses) hasDoublePowInPlay = true;
        if (bb.spdBonusIfBonusPowAtLeast) {
          hasSpdThresholdInPlay = true;
          spdThresh = Number((bb.spdBonusIfBonusPowAtLeast as Record<string, any>).threshold) || 3;
          spdBonus = Math.max(spdBonus, Number((bb.spdBonusIfBonusPowAtLeast as Record<string, any>).spd) || 3);
        }
      }
      const hasPowSynergyBoost = hasSpdThresholdInPlay || hasDoublePowInPlay;
      const critPow = player.exceeded ? 3 : 2;
      const willTriggerIHM = hasSpdThresholdInPlay && (posPowBoosts + (sel.card.isEX ? 1 : 0) + critPow) * (hasDoublePowInPlay ? 2 : 1) >= spdThresh;
      const effSpd = (sel.card.spd || 0) + (sel.card.isEX ? 1 : 0) + activeSpdBoosts + (willTriggerIHM ? spdBonus : 0);
      const critRangeImm = Array.isArray(critObj?.rangeImmuneRanges) ? (critObj.rangeImmuneRanges as number[]) : null;
      const deadRangeImmCrit = !!(
        critRangeImm &&
        critRangeImm.length > 0 &&
        !critRangeImm.includes(dist) &&
        !hasCritBefore &&
        !needsCritForRange &&
        opp.life > 8
      );
      const isNegativePowCardCrit = !!(critObj && critObj.statMods && Number(critObj.statMods.pow) < 0);
      const negativePowCritJustified =
        !isNegativePowCardCrit ||
        willTriggerIHM ||
        opp.life <= 6;
      const mutualSpeedJustified =
        !isMutualCritChar ||
        willTriggerIHM ||
        effSpd >= (isInitiator ? 4 : 5) ||
        (opp.life <= 6 && effSpd >= 3);
      const canSpendWithoutBreakingExceed =
        player.exceeded ||
        exceedCost <= 0 ||
        remGauge > exceedCost ||
        opp.life <= 10 ||
        (hasPowSynergyBoost && (player.exceeded || (hasDoublePowInPlay && opp.life <= 14))) ||
        (!!(charDef && charDef.extraCriticalStatsIfOpponentAtRange1 && dist === 1 && sel.card.critical?.after && remGauge >= 2)) ||
        hasCritBefore ||
        needsCritForRange;
      if (
        !deadRangeImmCrit &&
        negativePowCritJustified &&
        mutualSpeedJustified &&
        canSpendWithoutBreakingExceed &&
        (hasCharCrit || hasCritBefore || needsCritForRange || (hasPowSynergyBoost && player.exceeded) || opp.life <= 10 || isInitiator)
      ) {
        const spent = simEngine.spendGauge(player, 1);
        player.discard.push(...spent);
        critPaid = true;
      }
    }
  }
  sel.criticalPaid = critPaid;

  if (
    !sel.fromWildSwing &&
    isInitiator &&
    charDef &&
    typeof charDef.canGoFaceUp === 'function' &&
    sel.card &&
    !sel.card.alwaysMiss &&
    charDef.canGoFaceUp(sel.card) &&
    typeof simEngine.setFaceUpThisStrike === 'function'
  ) {
    let activePowB = critPaid && charDef.grantsMutualCriticalPow ? (player.exceeded ? 3 : 2) : 0;
    let activeSpdB = 0;
    for (let bi = 0; bi < player.boostsInPlay.length; bi++) {
      const bb = player.boostsInPlay[bi]?.card?.boost as Record<string, any> | undefined;
      if (!bb) continue;
      activePowB += Number((bb.statMods && bb.statMods.pow) || bb.pow || 0);
      activeSpdB += Number((bb.statMods && bb.statMods.spd) || bb.spd || 0);
    }
    const selAny = sel.card as Record<string, any>;
    const effPowRoll = (sel.card.pow || 0) + (selAny.isEX ? 1 : 0) + activePowB;
    const effSpdRoll = (sel.card.spd || 0) + (selAny.isEX ? 1 : 0) + activeSpdB;
    const crossesSpdTier = effSpdRoll === 3 || effSpdRoll === 4 || effSpdRoll === 5;
    const hasFaceUpCharBonus = !!charDef.faceUpStatBonus;
    const faceUpJustified =
      hasFaceUpCharBonus ||
      effPowRoll >= opp.life ||
      (dist >= 4 && sel.card.type !== 'normal') ||
      crossesSpdTier;
    if (faceUpJustified) {
      simEngine.setFaceUpThisStrike(player, true);
    }
  }
  if (
    !sel.fromWildSwing &&
    charDef &&
    charDef.hasFuha &&
    Array.isArray(player.fuhaCards) &&
    player.fuhaCards.length > 0 &&
    sel.card &&
    !sel.card.alwaysMiss &&
    typeof simEngine.spendFuha === 'function'
  ) {
    const cardFuha = (sel.card as Record<string, any>).fuha as Record<string, any> | undefined;
    const inRangeWithFuha = canCardReachAtDist(sel.card, dist, player, opp, charDef, undefined, isInitiator);
    if (sel.card.allowsExtraFuhaSpend && inRangeWithFuha) {
      sel.fuhaSpent = simEngine.spendFuha(player, player.fuhaCards.length);
    } else if (inRangeWithFuha && (player.exceeded || cardFuha || isInitiator)) {
      sel.fuhaSpent = simEngine.spendFuha(player, 1);
    }
  }
  if (
    !sel.fromWildSwing &&
    charDef &&
    charDef.hasKunai &&
    (player.kunai || 0) >= 1 &&
    sel.card &&
    !sel.card.alwaysMiss &&
    typeof simEngine.spendSetTimeKunai === 'function'
  ) {
    const inRange = canCardReachAtDist(sel.card, dist, player, opp, charDef, undefined, isInitiator);
    if (inRange && simEngine.spendSetTimeKunai(player)) {
      (sel as Record<string, unknown>).kunaiMode = player.exceeded ? 'both' : ((sel.card.spd || 0) >= 4 ? 'spd' : 'pow');
    }
  }
  return sel;
}

function pickBestOverdriveKeyForSearch(
  simEngine: Layer2EngineInstance,
  player: Layer2EnginePlayer,
  opp: Layer2EnginePlayer,
  options: readonly { key: string; label?: string }[],
  charactersMap: Record<string, any> | undefined,
): string | null {
  return selectBestOverdriveOption(simEngine, player, opp, options, charactersMap);
}

function advanceTurnAfterSearchStrike(
  simEngine: Layer2EngineInstance,
  nextId: 'p1' | 'p2',
  charactersMap?: Record<string, any>,
): void {
  const engAny = simEngine as Record<string, any>;
  if (typeof engAny.beginTurn === 'function') engAny.beginTurn(nextId);
  if (typeof engAny.checkStartOfTurnExpiry === 'function') engAny.checkStartOfTurnExpiry(simEngine.P(nextId));
  if (typeof engAny.beginOverdriveTick === 'function') {
    const tick = engAny.beginOverdriveTick(simEngine.P(nextId));
    if (tick && typeof engAny.resolveOverdriveEffect === 'function') {
      const nextP = simEngine.P(nextId);
      const otherP = simEngine.P(simEngine.other(nextId));
      const optKey = pickBestOverdriveKeyForSearch(simEngine, nextP, otherP, tick.options || [], charactersMap);
      engAny.resolveOverdriveEffect(nextP, otherP, optKey, tick.card);
    }
  }
}

function runFastRolloutStrike(
  simEngine: Layer2EngineInstance,
  initiatorId: 'p1' | 'p2',
  freeCritical: boolean,
  globals: EngineGlobals,
  rng: () => number,
  archetypeTable?: RolloutArchetypeTable,
): boolean {
  const defenderId = simEngine.other(initiatorId);
  const initiator = simEngine.P(initiatorId);
  const defender = simEngine.P(defenderId);
  const aSel = pickFastRolloutStrikeSelection(simEngine, initiator, defender, true, freeCritical, globals.CHARACTERS, rng, archetypeTable);
  if (!aSel || simEngine.gameOver) return false;
  const dSel = pickFastRolloutStrikeSelection(simEngine, defender, initiator, false, false, globals.CHARACTERS, rng, archetypeTable);
  if (!dSel || simEngine.gameOver) return false;

  initiator.turnState.strikeThisTurn = true;
  const res = simEngine.runStrikeAuto(
    {
      initiator: initiatorId,
      attackerSel: aSel,
      defenderSel: dSel,
      gaugePay: { [initiatorId]: !!aSel.criticalPaid, [defenderId]: !!dSel.criticalPaid },
    },
    (req) => resolveStrikeYield(simEngine, req, globals.CHARACTERS),
  );
  if (simEngine.gameOver || simEngine.winner || !res) return false;
  advanceTurnAfterSearchStrike(simEngine, res.nextActive || defenderId, globals.CHARACTERS);
  return true;
}

/**
 * Executes a sampled Strike inside a search determinization `simEngine` double-blind:
 *   - AI (`rootActorId`) samples from its own InfoSet equilibrium `eq.strategy` (never peeking at opp hand)
 *   - Opponent (`oppId`) picks from their concrete determinized hand using public state only (never peeking at AI hand)
 */
function executeSampledStrikeInSearch(
  simEngine: Layer2EngineInstance,
  rootActorId: 'p1' | 'p2',
  initiatorId: 'p1' | 'p2',
  eq: EquilibriumResult,
  freeCritical: boolean,
  globals: EngineGlobals,
  rng: () => number,
  archetypeTable?: RolloutArchetypeTable,
): boolean {
  const oppId = simEngine.other(rootActorId);
  const defenderId = simEngine.other(initiatorId);
  const rootPlayer = simEngine.P(rootActorId);
  const oppPlayer = simEngine.P(oppId);
  const initiator = simEngine.P(initiatorId);

  const rootIdx = sampleCategorical(eq.strategy, rng);
  const rootAct = eq.actions[rootIdx] || eq.chosenAction;

  const rootIsInitiator = initiatorId === rootActorId;
  let oppSel: Record<string, any> | null;
  if (!oppPlayer.chargedCard && eq.opponentActions.length > 0) {
    const oppAct = sampleLegalDefenderAction(eq, oppPlayer, rng);
    oppSel = materializeConcreteStrikeSelection(
      simEngine,
      oppPlayer,
      rootPlayer,
      oppAct,
      !rootIsInitiator,
      !rootIsInitiator && freeCritical,
    );
  } else {
    oppSel = pickFastRolloutStrikeSelection(
      simEngine,
      oppPlayer,
      rootPlayer,
      !rootIsInitiator,
      !rootIsInitiator && freeCritical,
      globals.CHARACTERS,
      rng,
      archetypeTable,
    );
  }
  if (!oppSel || simEngine.gameOver) return false;

  const rootSel = materializeConcreteStrikeSelection(
    simEngine,
    rootPlayer,
    oppPlayer,
    rootAct,
    rootIsInitiator,
    rootIsInitiator && freeCritical,
  );
  if (!rootSel || simEngine.gameOver) return false;

  const aSel = rootIsInitiator ? rootSel : oppSel;
  const dSel = rootIsInitiator ? oppSel : rootSel;

  initiator.turnState.strikeThisTurn = true;
  const gaugePay = {
    [initiatorId]: !!aSel.criticalPaid,
    [defenderId]: !!dSel.criticalPaid,
  };

  const res = simEngine.runStrikeAuto(
    { initiator: initiatorId, attackerSel: aSel, defenderSel: dSel, gaugePay },
    (req) => resolveStrikeYield(simEngine, req, globals.CHARACTERS),
  );

  if (simEngine.gameOver || simEngine.winner || !res) {
    return false;
  }

  advanceTurnAfterSearchStrike(simEngine, res.nextActive || defenderId, globals.CHARACTERS);
  return true;
}

/**
 * Re-binds a NeutralMacroAction's `forceCardKeys` / `cardKey` onto actual `uid`s in the
 * current determinized `simEngine` so cross-determinization actions execute cleanly.
 */
function bindPayloadToDeterminization(
  simEngine: Layer2EngineInstance,
  actorId: 'p1' | 'p2',
  payload: NeutralActionPayload,
): NeutralActionPayload {
  const player = simEngine.P(actorId);
  const opp = simEngine.P(simEngine.other(actorId));
  const out: Record<string, any> = { ...payload };

  if (payload.cardKey && payload.type === 'boost') {
    const found = player.hand.find((c) => c.key === payload.cardKey);
    if (found) out.uid = found.uid;
    else delete out.uid;
  }
  if (payload.cardKey && payload.type === 'burst') {
    const found = player.boostsInPlay.find((b) => b.card && b.card.key === payload.cardKey);
    if (found) out.boostUid = found.card.uid;
    else delete out.boostUid;
  }
  if (payload.type === 'discard_opp_boost') {
    const found = [...opp.boostsInPlay, ...player.boostsInPlay].find(
      (b) =>
        b &&
        b.card &&
        (b as Record<string, any>).ownerId !== actorId &&
        ((payload.cardKey && b.card.key === payload.cardKey) || (payload.boostUid && b.card.uid === payload.boostUid)),
    );
    if (found) out.boostUid = found.card.uid;
    else delete out.boostUid;
  }

  if (Array.isArray(payload.forceCardKeys) && payload.forceCardKeys.length > 0) {
    const usedUids = new Set<string>();
    if (out.uid) usedUids.add(out.uid);
    const resolvedUids: string[] = [];
    for (const entry of payload.forceCardKeys) {
      const key = typeof entry === 'string' ? entry : entry.key;
      const zone = typeof entry === 'string' ? 'hand' : (entry.zone || 'hand');
      const arr = zone === 'gauge' ? player.gauge : player.hand;
      const match = arr.find((c) => c.key === key && !usedUids.has(c.uid));
      if (match) {
        usedUids.add(match.uid);
        resolvedUids.push(match.uid);
      }
    }
    out.forceUids = resolvedUids;
  }

  if (payload.boostChoice && typeof payload.boostChoice === 'object') {
    const srcBc = payload.boostChoice as Record<string, any>;
    const bc: Record<string, any> = { ...srcBc };
    let changed = false;
    if (Array.isArray(srcBc.bonusForceKeys)) {
      const usedUids = new Set<string>();
      if (out.uid) usedUids.add(out.uid);
      if (Array.isArray(out.forceUids)) {
        for (const u of out.forceUids) usedUids.add(u);
      }
      const resolvedBonus: string[] = [];
      for (const key of srcBc.bonusForceKeys as string[]) {
        const inHand = player.hand.find((c) => c.key === key && !usedUids.has(c.uid));
        if (inHand) { usedUids.add(inHand.uid); resolvedBonus.push(inHand.uid); continue; }
        const inGauge = player.gauge.find((c) => c.key === key && !usedUids.has(c.uid));
        if (inGauge) { usedUids.add(inGauge.uid); resolvedBonus.push(inGauge.uid); }
      }
      bc.bonusForceUids = resolvedBonus;
      changed = true;
    }
    if (srcBc.handToGaugeUid !== null && srcBc.handToGaugeKey && typeof srcBc.handToGaugeKey === 'string') {
      const usedUids = new Set<string>();
      if (out.uid) usedUids.add(out.uid);
      if (Array.isArray(out.forceUids)) {
        for (const u of out.forceUids) usedUids.add(u);
      }
      const match = player.hand.find((c) => c.key === srcBc.handToGaugeKey && !usedUids.has(c.uid));
      bc.handToGaugeUid = match ? match.uid : null;
      changed = true;
    }
    if (srcBc.targetBoostKey && typeof srcBc.targetBoostKey === 'string') {
      const oppMatch = opp.boostsInPlay.find((b) => b.card && b.card.key === srcBc.targetBoostKey);
      const selfMatch = player.boostsInPlay.find((b) => b.card && b.card.key === srcBc.targetBoostKey);
      const match = oppMatch || selfMatch;
      if (match) {
        bc.targetBoostUid = match.card.uid;
        changed = true;
      }
    }
    if (changed) {
      out.boostChoice = bc;
    }
  }

  return out as NeutralActionPayload;
}

/**
 * Main Layer 3 Entry Point: Single-Observer IS-MCTS Neutral Planner.
 */
export function planNeutralTurn(
  infoSet: InformationSetSnapshot,
  globals: EngineGlobals,
  opts: NeutralPlanOptions = {},
): NeutralPlanResult {
  const tier: DifficultyTier = opts.tier || 'champion';
  const cfg = resolveTierConfig(tier);
  const rolloutsRequested = Math.max(1, opts.rollouts ?? cfg.rollouts);
  const maxDepth = Math.max(1, opts.maxDepth ?? cfg.maxDepth);
  const strikeSampleDepth = Math.max(0, opts.strikeSampleDepth ?? cfg.strikeSampleDepth);
  const beliefMode: BeliefMode = opts.beliefMode ?? cfg.beliefMode;
  const softmaxTau = opts.softmaxTau ?? cfg.softmaxTau;
  const cPuct = opts.cPuct ?? 1.35;
  const seed = opts.seed != null ? opts.seed >>> 0 : 1;
  const rng = globals.Engine.createRng(seed);
  const isCancelled = opts.isCancelled || (() => false);

  const rootActorId: 'p1' | 'p2' = infoSet.actor.id === 'p2' ? 'p2' : 'p1';
  const oppRootId: 'p1' | 'p2' = rootActorId === 'p1' ? 'p2' : 'p1';
  const strikeCache = opts.cache || new StrikeTranspositionCache();
  const archetypeTable = getOrCreateArchetypeTable(strikeCache);
  const compiledBelief = buildTierOpponentBelief(infoSet, globals, beliefMode);
  const onlineOppProfile =
    tier === 'champion' && opts.rnrLambda === undefined
      ? computeOnlineOpponentProfile(infoSet.opponent, compiledBelief.state.pool)
      : null;
  const rnrLambda =
    opts.rnrLambda ??
    (onlineOppProfile ? Math.min(0.22, Math.max(cfg.rnrLambda, onlineOppProfile.recommendedLambda)) : cfg.rnrLambda);
  const oppPriorByKey = onlineOppProfile?.priorByKey ?? undefined;

  const useAnalyticBaseline = !!opts.useAnalyticBaseline;
  const isLowHpLethalWindow = Math.min(infoSet.actor.life, infoSet.opponent.life) <= 10;

  // Fast per-search memoization for Layer 2 Water-Filling equilibria inside IS-MCTS rollouts
  const localStrikeEqMemo = new Map<string, EquilibriumResult>();

  const evalLeafState = (simEngine: Layer2EngineInstance): number => {
    const memoKey = buildStrikeMemoKey(simEngine, rootActorId, simEngine.active, false);
    const cachedEq = localStrikeEqMemo.get(memoKey);
    const vStrikeStar = cachedEq ? evaluateNormalizedUtility(cachedEq.gameValue, 14.0) : 0;
    return evaluateNeutralState(simEngine, rootActorId, globals.CHARACTERS, {
      vStrikeStar,
      useAnalyticBaseline,
    });
  };

  const solveStrikeCached = (
    simEngine: Layer2EngineInstance,
    initiatorId: 'p1' | 'p2',
    freeCritical: boolean,
    maxIterOverride?: number,
  ): EquilibriumResult => {
    const memoKey = buildStrikeMemoKey(simEngine, rootActorId, initiatorId, freeCritical);
    const hit = localStrikeEqMemo.get(memoKey);
    if (hit) return hit;

    const rawInfo = simEngine.getInformationSet(rootActorId);
    const rootInitiates = initiatorId === rootActorId;
    let strikeInfo = rawInfo;
    if (!rootInitiates && beliefMode === 'bayesian') {
      const branchDist = Math.max(1, Math.min(8, Math.abs(rawInfo.actor.pos - rawInfo.opponent.pos)));
      const prevObs = Array.isArray(rawInfo.opponent.observations) ? rawInfo.opponent.observations : [];
      const nextObs = [...prevObs.slice(-5), { type: 'strike', dist: branchDist, isWildSwing: false }];
      strikeInfo = {
        ...rawInfo,
        opponent: {
          ...rawInfo.opponent,
          observations: nextObs,
        },
      };
    }
    const maxIterations = maxIterOverride != null
      ? Math.max(8, Math.min(maxIterOverride, cfg.rolloutStrikeIterations))
      : cfg.rolloutStrikeIterations;
    const eq = solveStrike(strikeInfo, globals, {
      mode: 'waterfill',
      beliefMode,
      actorInitiates: rootInitiates,
      pendingFreeCritical: rootInitiates ? freeCritical : false,
      maxIterations,
      exploitLambda: rnrLambda,
      opponentPriorByKey: oppPriorByKey,
      fastWildSwing: true,
      useAnalyticBaseline,
      seed: ((rng() * 0x7fffffff) | 0) || 1,
      cache: strikeCache,
    });
    localStrikeEqMemo.set(memoKey, eq);
    const strikeDist = Math.max(1, Math.min(8, Math.abs(rawInfo.actor.pos - rawInfo.opponent.pos)));
    const rootCharDef = globals.CHARACTERS[rawInfo.actor.characterKey] as Record<string, any> | undefined;
    const oppCharDef = globals.CHARACTERS[rawInfo.opponent.characterKey] as Record<string, any> | undefined;
    recordEquilibriumArchetypePriors(
      archetypeTable,
      rootActorId,
      oppRootId,
      strikeDist,
      initiatorId,
      eq,
      rootCharDef,
      oppCharDef,
      globals,
    );
    return eq;
  };

  // Probe root engine to obtain initial root macro-actions & info key
  const probeEngine = globals.Engine.fromInformationSet(infoSet, null, { seed }) as unknown as Layer2EngineInstance;
  const rootKey = computeInfoSetKey(probeEngine, rootActorId, rootActorId, globals);
  const rootNode: InfoSetNode = {
    infoKey: rootKey,
    actingPlayer: rootActorId,
    edges: new Map(),
    children: new Map(),
    totalVisits: 0,
  };

  let silentClean = probeEngine.silent === true && probeEngine.log.length === 0 && probeEngine.events.length === 0;

  const isContestedRoot = (): boolean => {
    if (rootNode.totalVisits < 8 || rootNode.edges.size < 2) return false;
    let top1Q = -Infinity;
    let top2Q = -Infinity;
    for (const e of rootNode.edges.values()) {
      if (e.visits < 2) continue;
      const q = e.valueSum / e.visits;
      if (q > top1Q) {
        top2Q = top1Q;
        top1Q = q;
      } else if (q > top2Q) {
        top2Q = q;
      }
    }
    return top2Q > -Infinity && top1Q - top2Q <= 0.06;
  };

  const shouldPromoteDepth2Strike = (simEngine: Layer2EngineInstance): boolean => {
    if (isLowHpLethalWindow) return true;
    const p1Life = simEngine.P('p1').life;
    const p2Life = simEngine.P('p2').life;
    if (p1Life <= 10 || p2Life <= 10) return true;
    return isContestedRoot();
  };

  const heavyRollout = (simEngine: Layer2EngineInstance, startDepth: number, startSameTurnChain = 0): number => {
    let d = startDepth;
    let sameTurnChain = startSameTurnChain;
    let guard = 0;
    const maxLoopSteps = maxDepth + 4;
    while (!simEngine.gameOver && !simEngine.winner && d < maxDepth && guard < maxLoopSteps) {
      guard++;
      const actingId = simEngine.active;
      const legal = enumerateCanonicalNeutralMacros(simEngine, actingId, globals, {
        maxMacros: 12,
        includeCancelVariants: sameTurnChain === 0 && d <= 2,
      });
      if (legal.length === 0) break;

      const safe = legal.filter((m) => !isSuicidalNeutralAction(simEngine, actingId, m, globals));
      const pool = safe.length > 0 ? safe : legal;

      let picked: NeutralMacroAction;
      if (rng() < 0.12) {
        picked = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
      } else {
        let best = pool[0];
        let bestScore = -Infinity;
        for (let i = 0; i < pool.length; i++) {
          const s = scoreNeutralActionQuick(simEngine, actingId, pool[i], globals);
          if (s > bestScore) {
            bestScore = s;
            best = pool[i];
          }
        }
        picked = best;
      }

      if (picked.payload.type === 'strike') {
        const memoKey = buildStrikeMemoKey(simEngine, rootActorId, actingId, false);
        const cachedEq = localStrikeEqMemo.get(memoKey);
        if (cachedEq) {
          return evaluateNormalizedUtility(cachedEq.gameValue, 14.0);
        }
        if (d <= 1) {
          const eq = solveStrikeCached(simEngine, actingId, false);
          return evaluateNormalizedUtility(eq.gameValue, 14.0);
        }
        if (d === 2 && shouldPromoteDepth2Strike(simEngine)) {
          const eq = solveStrikeCached(simEngine, actingId, false, 16);
          return evaluateNormalizedUtility(eq.gameValue, 14.0);
        }
        runFastRolloutStrike(simEngine, actingId, false, globals, rng, archetypeTable);
        return evalLeafState(simEngine);
      }

      const bound = bindPayloadToDeterminization(simEngine, actingId, picked.payload);
      const step = simEngine.applyNeutralStep(actingId, bound);
      if (step.gameOver || simEngine.gameOver) break;

      if (step.needsStrike) {
        const memoKey = buildStrikeMemoKey(simEngine, rootActorId, actingId, !!step.freeCritical);
        const cachedEq = localStrikeEqMemo.get(memoKey);
        if (cachedEq) {
          return evaluateNormalizedUtility(cachedEq.gameValue, 14.0);
        }
        if (d <= 1) {
          const eq = solveStrikeCached(simEngine, actingId, !!step.freeCritical);
          return evaluateNormalizedUtility(eq.gameValue, 14.0);
        }
        if (d === 2 && shouldPromoteDepth2Strike(simEngine)) {
          const eq = solveStrikeCached(simEngine, actingId, !!step.freeCritical, 16);
          return evaluateNormalizedUtility(eq.gameValue, 14.0);
        }
        runFastRolloutStrike(simEngine, actingId, !!step.freeCritical, globals, rng, archetypeTable);
        return evalLeafState(simEngine);
      }

      if (simEngine.active === actingId && sameTurnChain < 2) {
        sameTurnChain++;
      } else {
        d++;
        sameTurnChain = 0;
      }
    }

    return evalLeafState(simEngine);
  };

  const simulate = (
    node: InfoSetNode,
    simEngine: Layer2EngineInstance,
    depth: number,
    sameTurnChain = 0,
  ): number => {
    if (simEngine.gameOver || simEngine.winner) {
      return evalLeafState(simEngine);
    }
    if (depth >= maxDepth) {
      return evalLeafState(simEngine);
    }

    const actingId = simEngine.active;
    const legal = enumerateCanonicalNeutralMacros(simEngine, actingId, globals, {
      maxMacros: 16,
      includeCancelVariants: depth <= 2,
    });
    if (legal.length === 0) {
      return evalLeafState(simEngine);
    }

    // Compute fast heuristic prior distribution P_prior(u, a)
    const rawScores = new Array<number>(legal.length);
    for (let i = 0; i < legal.length; i++) {
      rawScores[i] = scoreNeutralActionQuick(simEngine, actingId, legal[i], globals);
    }
    const priors = softmax(rawScores, 1.35);

    // Ensure edges exist & increment availability count N_avail(u, a)
    for (let i = 0; i < legal.length; i++) {
      const m = legal[i];
      let edge = node.edges.get(m.actionId);
      if (!edge) {
        edge = {
          visits: 0,
          valueSum: 0,
          availVisits: 0,
          prior: priors[i],
          action: m,
        };
        node.edges.set(m.actionId, edge);
      }
      edge.availVisits += 1;
      if (edge.availVisits > 1) {
        edge.prior += (priors[i] - edge.prior) / edge.availVisits;
      }
    }

    // Selection via Availability-Normalized PUCT (sign flipped when opponent acts)
    const sign = actingId === rootActorId ? 1.0 : -1.0;
    let priorSum = 0;
    for (let i = 0; i < legal.length; i++) {
      priorSum += node.edges.get(legal[i].actionId)!.prior;
    }
    if (priorSum <= 0) priorSum = 1.0;

    let parentValueSum = 0;
    for (const e of node.edges.values()) parentValueSum += e.valueSum;
    const parentMean = node.totalVisits > 0 ? parentValueSum / node.totalVisits : 0;
    const fpu = sign * parentMean - 0.15;

    // Use Layer 2's canonical selectPuct kernel over masked legal actions
    const puctEdges = legal.map((m) => {
      const e = node.edges.get(m.actionId)!;
      const qSigned = e.visits > 0 ? sign * (e.valueSum / e.visits) : fpu;
      return {
        prior: e.prior / priorSum,
        visits: e.visits,
        valueSum: e.visits > 0 ? qSigned * e.visits : 0,
        availability: e.availVisits,
      };
    });

    // Manual FPU-aware selection using availability-normalized PUCT formula
    let bestIdx = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < puctEdges.length; i++) {
      const pe = puctEdges[i];
      const q = pe.visits > 0 ? pe.valueSum / pe.visits : fpu;
      const u = cPuct * pe.prior * (Math.sqrt(Math.max(1, pe.availability)) / (1 + pe.visits));
      const score = q + u;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) {
      bestIdx = selectPuct(puctEdges, cPuct) ?? 0;
    }

    const chosen = legal[bestIdx];
    const edge = node.edges.get(chosen.actionId)!;

    let val: number;

    const descendOrRollout = (nextDepth: number, nextSameTurnChain = 0): number => {
      if (simEngine.gameOver || simEngine.winner) {
        return evalLeafState(simEngine);
      }
      const childActor = simEngine.active;
      const childKey = computeInfoSetKey(simEngine, childActor, rootActorId, globals);
      const childEdgeKey = `${chosen.actionId}>>${childKey}`;
      let child = node.children.get(childEdgeKey);
      if (!child) {
        child = {
          infoKey: childKey,
          actingPlayer: childActor,
          edges: new Map(),
          children: new Map(),
          totalVisits: 0,
        };
        node.children.set(childEdgeKey, child);
        return heavyRollout(simEngine, nextDepth, nextSameTurnChain);
      }
      return simulate(child, simEngine, nextDepth, nextSameTurnChain);
    };

    if (chosen.payload.type === 'strike') {
      if (depth > 0 || strikeSampleDepth === 0) {
        if (depth <= 1) {
          const eq = solveStrikeCached(simEngine, actingId, false);
          val = evaluateNormalizedUtility(eq.gameValue, 14.0);
        } else {
          const memoKey = buildStrikeMemoKey(simEngine, rootActorId, actingId, false);
          const cachedEq = localStrikeEqMemo.get(memoKey);
          if (cachedEq) {
            val = evaluateNormalizedUtility(cachedEq.gameValue, 14.0);
          } else if (depth === 2 && shouldPromoteDepth2Strike(simEngine)) {
            const eq = solveStrikeCached(simEngine, actingId, false, 16);
            val = evaluateNormalizedUtility(eq.gameValue, 14.0);
          } else {
            runFastRolloutStrike(simEngine, actingId, false, globals, rng, archetypeTable);
            val = evalLeafState(simEngine);
          }
        }
      } else {
        // Anchor root Strike evaluation on Layer 2's exact minimax value while blending in one
        // equilibrium-sampled continuation to prevent noisy rollouts from overpowering the solver.
        const eq = solveStrikeCached(simEngine, actingId, false);
        const vEq = evaluateNormalizedUtility(eq.gameValue, 14.0);
        const continued = executeSampledStrikeInSearch(simEngine, rootActorId, actingId, eq, false, globals, rng, archetypeTable);
        const vCont = !continued || simEngine.gameOver || simEngine.winner
          ? evalLeafState(simEngine)
          : descendOrRollout(depth + 1, 0);
        val = 0.75 * vEq + 0.25 * vCont;
      }
    } else {
      const bound = bindPayloadToDeterminization(simEngine, actingId, chosen.payload);
      const step = simEngine.applyNeutralStep(actingId, bound);
      if (!step.ok) {
        // Rare illegal fallback in divergent determinization -> slight penalty
        val = evalLeafState(simEngine) - 0.1 * sign;
      } else if (step.gameOver || simEngine.gameOver || simEngine.winner) {
        val = evalLeafState(simEngine);
      } else if (step.needsStrike) {
        if (depth > 0 || strikeSampleDepth === 0) {
          if (depth <= 1) {
            const eq = solveStrikeCached(simEngine, actingId, !!step.freeCritical);
            val = evaluateNormalizedUtility(eq.gameValue, 14.0);
          } else if (depth === 2 && shouldPromoteDepth2Strike(simEngine)) {
            const eq = solveStrikeCached(simEngine, actingId, !!step.freeCritical, 16);
            val = evaluateNormalizedUtility(eq.gameValue, 14.0);
          } else {
            runFastRolloutStrike(simEngine, actingId, !!step.freeCritical, globals, rng, archetypeTable);
            val = evalLeafState(simEngine);
          }
        } else {
          const eq = solveStrikeCached(simEngine, actingId, !!step.freeCritical);
          const vEq = evaluateNormalizedUtility(eq.gameValue, 14.0);
          const continued = executeSampledStrikeInSearch(
            simEngine,
            rootActorId,
            actingId,
            eq,
            !!step.freeCritical,
            globals,
            rng,
            archetypeTable,
          );
          const vCont = !continued || simEngine.gameOver || simEngine.winner
            ? evalLeafState(simEngine)
            : descendOrRollout(depth + 1, 0);
          val = 0.75 * vEq + 0.25 * vCont;
        }
      } else {
        // Same-turn combo continuation (Bonus Action / Cancel / Burst / non-ending Exceed):
        // do not burn an opponent ply so a 2-step combo reaches its Strike at depth <= 1.
        if (simEngine.active === actingId && sameTurnChain < 2) {
          val = descendOrRollout(depth, sameTurnChain + 1);
        } else {
          val = descendOrRollout(depth + 1, 0);
        }
      }
    }

    node.totalVisits += 1;
    edge.visits += 1;
    edge.valueSum += val;
    return val;
  };

  let rolloutsCompleted = 0;
  let cancelled = false;
  const allowEarlyStop = opts.earlyStop !== false && (opts.earlyStop === true || rolloutsRequested >= 32);
  const minEarlyStopRollouts = Math.max(12, Math.floor(rolloutsRequested / 3));

  for (let k = 0; k < rolloutsRequested; k++) {
    if (k > 0 && (k & 7) === 0 && isCancelled()) {
      cancelled = true;
      break;
    }
    const det = compiledBelief.sampleDeterminization(rng);
    const iterSeed = ((seed + (k + 1) * 2654435761) >>> 0) || 1;
    let oppChargedKey: string | undefined;
    let oppHandKeys = det.handKeys;
    if (infoSet.opponent.hasChargedCard && det.handKeys.length > infoSet.opponent.handCount) {
      const oppCharDef = globals.CHARACTERS ? globals.CHARACTERS[infoSet.opponent.characterKey] : undefined;
      const oppGauge = infoSet.opponent.gaugeKeys.length;
      const oppChargeDist = Math.abs(infoSet.actor.pos - infoSet.opponent.pos);
      const chargedIdx = sampleWeightedChargedIndex(det.handKeys, oppCharDef, oppGauge, rng, oppChargeDist);
      oppChargedKey = det.handKeys[chargedIdx];
      oppHandKeys = det.handKeys.filter((_, i) => i !== chargedIdx);
    }
    const simEngine = globals.Engine.fromInformationSet(
      infoSet,
      {
        opponent: {
          handKeys: oppHandKeys,
          ...(oppChargedKey ? { chargedCardKey: oppChargedKey } : {}),
          // Layer 1 top-to-bottom -> Engine bottom-to-top (pop draws top)
          deckKeys: [...det.deckTopToBottomKeys].reverse(),
        },
        seed: iterSeed,
      },
      { seed: iterSeed },
    ) as unknown as Layer2EngineInstance;

    simulate(rootNode, simEngine, 0, 0);
    if (simEngine.log.length > 0 || simEngine.events.length > 0) {
      silentClean = false;
    }
    rolloutsCompleted++;

    // Entropy-gated early stopping on clear-cut roots (preserves small/student rollout budgets)
    if (
      allowEarlyStop &&
      rolloutsCompleted >= minEarlyStopRollouts &&
      (rolloutsCompleted & 3) === 0 &&
      rootNode.edges.size >= 2
    ) {
      let top1Q = -Infinity;
      let top1Visits = 0;
      let top2Q = -Infinity;
      let top2Visits = 0;
      for (const e of rootNode.edges.values()) {
        if (e.visits < 2) continue;
        const q = e.valueSum / e.visits;
        if (q > top1Q) {
          top2Q = top1Q;
          top2Visits = top1Visits;
          top1Q = q;
          top1Visits = e.visits;
        } else if (q > top2Q) {
          top2Q = q;
          top2Visits = e.visits;
        }
      }
      if (
        top1Visits >= 3 &&
        top2Visits >= 2 &&
        top1Q - top2Q > 0.35 &&
        top1Visits / Math.max(1, rootNode.totalVisits) > 0.60
      ) {
        break;
      }
    }
  }

  // Build sorted root action summaries (with Character Persona bias on lower tiers)
  const totalRootVisits = Math.max(1, rootNode.totalVisits);
  const probeActor = probeEngine.P(rootActorId);
  const probeOpp = probeEngine.P(probeEngine.other(rootActorId));
  const probeChar = globals.CHARACTERS[probeActor.characterKey] as Record<string, any> | undefined;
  const personaWeight = cfg.personaWeight;
  const rootActions: RootActionSummary[] = [];
  for (const e of rootNode.edges.values()) {
    const rawQ = e.visits > 0 ? e.valueSum / e.visits : 0;
    const pBias = personaWeight > 0 ? scorePersonaNeutralBias(e.action, probeEngine, probeActor, probeOpp, probeChar, personaWeight) : 0;
    const q = rawQ + pBias * 0.25;
    rootActions.push({
      actionId: e.action.actionId,
      label: e.action.label,
      payload: e.action.payload,
      visits: e.visits,
      visitShare: e.visits / totalRootVisits,
      qValue: q,
      prior: e.prior,
      winEstimate: 0.5 + 0.5 * Math.max(-1, Math.min(1, q)),
    });
  }

  // Fallback if cancelled before 1 rollout or no legal edges
  if (rootActions.length === 0) {
    const fallbackMacro: NeutralMacroAction = {
      actionId: 'prepare',
      label: 'Prepare (Draw 1)',
      payload: { type: 'prepare' },
      forceCost: 0,
    };
    return {
      tier,
      chosenMacro: fallbackMacro,
      chosenAction: fallbackMacro.payload,
      value: 0,
      winEstimate: 0.5,
      rolloutsRequested,
      rolloutsCompleted,
      cancelled,
      rootActions: [],
      strikeCellCacheSize: strikeCache.cellSize,
      strikeEqCacheSize: strikeCache.eqSize,
      silentClean,
    };
  }

  // Deterministic root selection: Student/Warrior pick argmax over persona-tilted Q-values;
  // Champion picks highest Q-value among well-explored edges (preventing prior-driven suboptimal picks
  // while filtering out noisy 1-visit flukes).
  if (personaWeight > 0) {
    rootActions.sort((a, b) => {
      if (Math.abs(b.qValue - a.qValue) > 1e-6) return b.qValue - a.qValue;
      return b.visits - a.visits;
    });
  } else {
    const maxVisits = rootActions.reduce((m, r) => (r.visits > m ? r.visits : m), 0);
    const minStableVisits = Math.max(2, Math.floor(maxVisits * 0.3));
    rootActions.sort((a, b) => {
      const aStable = a.visits >= minStableVisits ? 1 : 0;
      const bStable = b.visits >= minStableVisits ? 1 : 0;
      if (bStable !== aStable) return bStable - aStable;
      if (Math.abs(b.qValue - a.qValue) > 1e-6) return b.qValue - a.qValue;
      return b.visits - a.visits;
    });
  }

  let chosenSummary = rootActions[0];
  if (softmaxTau > 0 && rootActions.length > 1) {
    const visited = rootActions.filter((r) => r.visits > 0);
    const cand = visited.length > 0 ? visited : rootActions;
    const qScores = cand.map((r) => r.qValue);
    const probs = softmax(qScores, softmaxTau);
    chosenSummary = cand[sampleCategorical(probs, rng)];
  }

  const chosenEdge = rootNode.edges.get(chosenSummary.actionId)!;

  return {
    tier,
    chosenMacro: chosenEdge.action,
    chosenAction: chosenEdge.action.payload,
    value: chosenSummary.qValue,
    winEstimate: chosenSummary.winEstimate,
    rolloutsRequested,
    rolloutsCompleted,
    cancelled,
    rootActions,
    strikeCellCacheSize: strikeCache.cellSize,
    strikeEqCacheSize: strikeCache.eqSize,
    silentClean,
  };
}
