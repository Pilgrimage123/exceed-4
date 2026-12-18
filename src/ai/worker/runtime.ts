/**
 * Exceed Fighting System — Modern Planner Worker Runtime (Milestone 1)
 *
 * Pure synchronous request dispatcher wired over:
 *   - Rules Oracle (`Engine.fromInformationSet`, `cloneForSearch`, `getLegalNeutralActions`, `applyNeutralStep`)
 *   - Layer 1 Belief Engine (`buildCardPoolFromCharacter`, `createBeliefStateFromPublicSnapshot`, `compileBeliefModel`, `sampleDeterminization`)
 *
 * Runs identically inside:
 *   1. An inline `Blob` Web Worker in the browser (`file://` and `http://`)
 *   2. Direct synchronous invocation in Node.js (`npm test`, `scripts/benchmark-ai.mjs`)
 */

import { getCalibratedWeights, hasTrainedWeights } from '../calibration/index.ts';
import {
  CompiledBeliefModel,
  buildOpponentBeliefForTier,
  queryCardProbabilities,
} from '../layer1/index.ts';
import { StrikeTranspositionCache, resolveStrikeYield, solveStrike } from '../layer2/index.ts';
import type { Layer2EngineInstance, StrikeYieldRequest } from '../layer2/types.ts';
import { advisePosition, chooseModernMulliganKeys, planNeutralTurn, selectBestOverdriveOption, selectCanonicalForce } from '../layer3/index.ts';
import type {
  EngineGlobals,
  InformationSetSnapshot,
  ModernWorkerHandler,
  WorkerRequest,
  WorkerResponse,
} from './protocol.ts';

export const MODERN_WORKER_PROTOCOL_VERSION = 1;

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function resolveDefaultGlobals(): EngineGlobals {
  const g = globalThis as unknown as Partial<EngineGlobals>;
  if (!g.CHARACTERS || !g.NORMALS || !g.Engine) {
    throw new Error('Modern Worker runtime requires CHARACTERS, NORMALS, and Engine in scope');
  }
  return {
    CHARACTERS: g.CHARACTERS,
    NORMALS: g.NORMALS,
    GG_NORMALS: g.GG_NORMALS,
    Engine: g.Engine,
  };
}

function buildOpponentBelief(infoSet: InformationSetSnapshot, globals: EngineGlobals) {
  return buildOpponentBeliefForTier(infoSet, globals, 'bayesian');
}

export function createModernWorkerHandler(globalsArg?: EngineGlobals): ModernWorkerHandler {
  const cancelledIds = new Set<number>();
  const strikeCache = new StrikeTranspositionCache();
  let lastStrikeCacheTurn = -1;

  const getGlobals = (): EngineGlobals => globalsArg || resolveDefaultGlobals();

  const syncStrikeCacheTurn = (infoSet: InformationSetSnapshot) => {
    const turnNo = infoSet && typeof infoSet.turnNumber === 'number' ? infoSet.turnNumber : -1;
    if (turnNo !== lastStrikeCacheTurn) {
      strikeCache.clear();
      lastStrikeCacheTurn = turnNo;
    }
  };

  function handleRequest(req: WorkerRequest): WorkerResponse {
    const t0 = nowMs();
    try {
      if (!req || typeof req !== 'object' || typeof req.type !== 'string') {
        throw new Error('Invalid worker request envelope');
      }

      if (req.type === 'cancel') {
        cancelledIds.add(req.targetId);
        return {
          id: req.id,
          ok: true,
          type: 'cancel',
          payload: { cancelled: true },
          elapsedMs: nowMs() - t0,
        };
      }

      const globals = getGlobals();

      if (req.type === 'ping') {
        const rosterCount = Object.keys(globals.CHARACTERS || {}).length;
        const forwardModelReady =
          typeof globals.Engine.fromInformationSet === 'function' &&
          typeof globals.Engine.createRng === 'function';
        const cal = getCalibratedWeights();
        const calibrationReady = hasTrainedWeights(cal.phiPost) && hasTrainedWeights(cal.vLeaf);
        return {
          id: req.id,
          ok: true,
          type: 'ping',
          payload: {
            ready: rosterCount > 0 && forwardModelReady,
            protocolVersion: MODERN_WORKER_PROTOCOL_VERSION,
            rosterCount,
            layer1Ready: typeof CompiledBeliefModel === 'function',
            layer2Ready: typeof solveStrike === 'function',
            layer3Ready: typeof planNeutralTurn === 'function' && typeof advisePosition === 'function',
            forwardModelReady,
            calibrationReady,
            calibrationGames: cal.selfPlayGames,
          },
          elapsedMs: nowMs() - t0,
        };
      }

      if (req.type === 'sample_belief') {
        const seed = req.seed != null ? req.seed >>> 0 : 1;
        const count = Math.max(1, Math.min(64, req.count || 1));
        const rng = globals.Engine.createRng(seed);
        const { pool, belief, compiled } = buildOpponentBelief(req.infoSet, globals);
        const marginals = pool.cards.map((c) => queryCardProbabilities(belief, c.key, compiled));
        const samples: { handKeys: string[]; deckKeys: string[] }[] = [];
        for (let i = 0; i < count; i++) {
          const det = compiled.sampleDeterminization(rng);
          // Convert Layer 1 top-to-bottom deck into Engine bottom-to-top deck order (pop() draws top)
          samples.push({
            handKeys: [...det.handKeys],
            deckKeys: [...det.deckTopToBottomKeys].reverse(),
          });
        }
        return {
          id: req.id,
          ok: true,
          type: 'sample_belief',
          payload: {
            characterKey: req.infoSet.opponent.characterKey,
            handCount: req.infoSet.opponent.handCount,
            deckCount: req.infoSet.opponent.deckCount,
            marginals,
            samples,
          },
          elapsedMs: nowMs() - t0,
        };
      }

      if (req.type === 'enumerate_legal_actions') {
        const seed = req.seed != null ? req.seed >>> 0 : 1;
        const engine = globals.Engine.fromInformationSet(req.infoSet, null, { seed });
        const actorId = req.infoSet.actor.id === 'p2' ? 'p2' : 'p1';
        const actions = engine.getLegalNeutralActions(actorId);
        return {
          id: req.id,
          ok: true,
          type: 'enumerate_legal_actions',
          payload: { actorId, actions },
          elapsedMs: nowMs() - t0,
        };
      }

      if (req.type === 'simulate_neutral_step') {
        const seed = req.seed != null ? req.seed >>> 0 : 1;
        const engine = globals.Engine.fromInformationSet(req.infoSet, req.determinization || null, { seed });
        const actorId = req.infoSet.actor.id === 'p2' ? 'p2' : 'p1';
        const step = engine.applyNeutralStep(actorId, req.action);
        const nextInfoSet = engine.getInformationSet(actorId);
        const silentClean = engine.silent === true && engine.log.length === 0 && engine.events.length === 0;
        return {
          id: req.id,
          ok: true,
          type: 'simulate_neutral_step',
          payload: { step, nextInfoSet, silentClean },
          elapsedMs: nowMs() - t0,
        };
      }

      if (req.type === 'inspect_forward_model') {
        const seed = req.seed != null ? req.seed >>> 0 : 1;
        const engine = globals.Engine.fromInformationSet(req.infoSet, req.determinization || null, { seed });
        const actorId = req.infoSet.actor.id === 'p2' ? 'p2' : 'p1';
        const oppId = actorId === 'p1' ? 'p2' : 'p1';
        const clone = engine.cloneForSearch({ seed: seed + 1 });
        const origPos = engine.P(actorId).pos;
        const origLife = engine.P(actorId).life;
        // Mutate clone to prove strict isolation from source state
        clone.applyNeutralStep(actorId, { type: 'prepare' }, { ignoreActiveCheck: true });
        const cloneIsolated =
          engine.P(actorId).pos === origPos &&
          engine.P(actorId).life === origLife &&
          engine.log.length === 0 &&
          clone.log.length === 0;
        const actions = engine.getLegalNeutralActions(actorId);
        return {
          id: req.id,
          ok: true,
          type: 'inspect_forward_model',
          payload: {
            actorId,
            activeId: engine.active,
            legalActionCount: actions.length,
            silentClean: engine.silent === true && engine.log.length === 0 && engine.events.length === 0,
            cloneIsolated,
            actorPos: engine.P(actorId).pos,
            opponentPos: engine.P(oppId).pos,
            actorLife: engine.P(actorId).life,
            opponentLife: engine.P(oppId).life,
          },
          elapsedMs: nowMs() - t0,
        };
      }

      if (req.type === 'solve_strike') {
        syncStrikeCacheTurn(req.infoSet);
        const payload = solveStrike(req.infoSet, globals, {
          ...(req.options || {}),
          cache: strikeCache,
        });
        return {
          id: req.id,
          ok: true,
          type: 'solve_strike',
          payload,
          elapsedMs: nowMs() - t0,
        };
      }

      if (req.type === 'plan_neutral') {
        syncStrikeCacheTurn(req.infoSet);
        const payload = planNeutralTurn(req.infoSet, globals, {
          ...(req.options || {}),
          cache: strikeCache,
          isCancelled: () => cancelledIds.has(req.id),
        });
        cancelledIds.delete(req.id);
        return {
          id: req.id,
          ok: true,
          type: 'plan_neutral',
          payload,
          elapsedMs: nowMs() - t0,
        };
      }

      if (req.type === 'advise') {
        syncStrikeCacheTurn(req.infoSet);
        const payload = advisePosition(req.infoSet, globals, {
          ...req.options,
          cache: strikeCache,
          isCancelled: () => cancelledIds.has(req.id),
        });
        cancelledIds.delete(req.id);
        return {
          id: req.id,
          ok: true,
          type: 'advise',
          payload,
          elapsedMs: nowMs() - t0,
        };
      }

      if (req.type === 'choose_mulligan') {
        const eng = globals.Engine.fromInformationSet(req.infoSet, null, { seed: 1 }) as unknown as Layer2EngineInstance;
        const actorId = req.infoSet.actor.id === 'p2' ? 'p2' : 'p1';
        const oppId = actorId === 'p1' ? 'p2' : 'p1';
        const player = eng.P(actorId);
        const opp = eng.P(oppId);
        const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
        const oppCharDef = globals.CHARACTERS[opp.characterKey] as Record<string, any> | undefined;
        const uids = chooseModernMulliganKeys(player.hand, charDef, oppCharDef);
        const cardKeys = uids
          .map((u) => player.hand.find((c) => c.uid === u)?.key)
          .filter((k): k is string => typeof k === 'string');
        return {
          id: req.id,
          ok: true,
          type: 'choose_mulligan',
          payload: { cardKeys },
          elapsedMs: nowMs() - t0,
        };
      }

      if (req.type === 'choose_overdrive') {
        const eng = globals.Engine.fromInformationSet(req.infoSet, null, { seed: 1 }) as unknown as Layer2EngineInstance;
        const actorId = req.infoSet.actor.id === 'p2' ? 'p2' : 'p1';
        const player = eng.P(actorId);
        const opp = eng.P(eng.other(actorId));
        const options = Array.isArray(req.options) ? req.options : [];
        const bestKey = selectBestOverdriveOption(eng, player, opp, options, globals.CHARACTERS);
        return {
          id: req.id,
          ok: true,
          type: 'choose_overdrive',
          payload: { key: bestKey },
          elapsedMs: nowMs() - t0,
        };
      }

      if (req.type === 'resolve_strike_yield') {
        const eng = globals.Engine.fromInformationSet(req.infoSet, null, { seed: 1 }) as unknown as Layer2EngineInstance;
        const answer = resolveStrikeYield(eng, req.request as unknown as StrikeYieldRequest, globals.CHARACTERS);
        return {
          id: req.id,
          ok: true,
          type: 'resolve_strike_yield',
          payload: { answer },
          elapsedMs: nowMs() - t0,
        };
      }

      if (req.type === 'choose_discard_to_max_hand') {
        const eng = globals.Engine.fromInformationSet(req.infoSet, null, { seed: 1 }) as unknown as Layer2EngineInstance;
        const actorId = req.infoSet.actor.id === 'p2' ? 'p2' : 'p1';
        const player = eng.P(actorId);
        const opp = eng.P(eng.other(actorId));
        const maxHand = eng.getMaxHandSize(player.characterKey);
        const charDef = globals.CHARACTERS[player.characterKey] as Record<string, any> | undefined;
        const discardKeys: string[] = [];
        const excludeUids: string[] = [];
        let rem = player.hand.length;
        while (rem > maxHand) {
          const plan = selectCanonicalForce(eng, player, opp, 1, {
            targetDist: Math.abs(player.pos - opp.pos),
            allowGauge: false,
            excludeUids,
            charDef,
          });
          const uid = plan?.forceUids[0] || player.hand.find((c) => !excludeUids.includes(c.uid))?.uid;
          if (!uid) break;
          excludeUids.push(uid);
          const card = player.hand.find((c) => c.uid === uid);
          if (card) discardKeys.push(card.key);
          rem--;
        }
        return {
          id: req.id,
          ok: true,
          type: 'choose_discard_to_max_hand',
          payload: { discardKeys },
          elapsedMs: nowMs() - t0,
        };
      }

      throw new Error(`Unsupported worker request type: ${(req as { type: string }).type}`);
    } catch (err) {
      return {
        id: req && typeof req.id === 'number' ? req.id : -1,
        ok: false,
        type: req && typeof req.type === 'string' ? req.type : 'ping',
        error: err instanceof Error ? err.message : String(err),
        elapsedMs: nowMs() - t0,
      };
    }
  }

  return {
    handleRequest,
    isCancelled(id: number): boolean {
      return cancelledIds.has(id);
    },
    clearCancelled(id: number): void {
      cancelledIds.delete(id);
    },
  };
}

/**
 * Auto-wire Dedicated Web Worker `onmessage` listener when running inside a Blob Worker.
 * No-op in Node.js or main browser window contexts.
 */
export function attachWorkerGlobalListener(): boolean {
  const g = globalThis as unknown as {
    window?: unknown;
    postMessage?: (msg: unknown) => void;
    onmessage?: ((ev: { data: WorkerRequest }) => void) | null;
  };
  if (typeof g.window !== 'undefined' || typeof g.postMessage !== 'function') {
    return false;
  }
  const handler = createModernWorkerHandler();
  g.onmessage = (ev: { data: WorkerRequest }) => {
    const response = handler.handleRequest(ev.data);
    g.postMessage!(response);
  };
  return true;
}
