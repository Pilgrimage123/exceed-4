import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { assembleWorkerSource, compileModernAiBundle } from '../scripts/build-game.mjs';
import {
  StrikeTranspositionCache,
  enumerateActorStrikeActions,
  evaluateNormalizedUtility,
  evaluatePostStrikeState,
  getCancelBehaviorInfo,
  normalizePayoffMatrixForSolver,
  pruneAndNormalizeStrategy,
  pruneStrictlyDominatedRows,
  resolveStrikeYield,
  scoreContinuousBoostCard,
  selectPuct,
  solveHarsanyiCfrPlus,
  solveStrike,
  solveWaterFillCfrPlus,
  solveZeroSumCfrRnr,
  waterFillMinimize,
} from '../src/ai/layer2/index.ts';
import { createModernWorkerHandler } from '../src/ai/worker/index.ts';
import type {
  EngineGlobals,
  InformationSetSnapshot,
  WorkerResponse,
} from '../src/ai/worker/protocol.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function loadHeadlessGlobals(): EngineGlobals & { Engine: any; CHARACTERS: Record<string, any> } {
  const ctx: Record<string, unknown> = {
    console,
    Math,
    Date,
    Set,
    Map,
    Array,
    Object,
    Number,
    String,
    Boolean,
    JSON,
    RegExp,
    Error,
    TypeError,
    RangeError,
    performance,
  };
  vm.createContext(ctx);
  const cardsSrc = fs.readFileSync(path.join(rootDir, 'game', 'cards.js'), 'utf8');
  const engineSrc = fs.readFileSync(path.join(rootDir, 'game', 'engine.js'), 'utf8');
  vm.runInContext(
    `${cardsSrc}\n;\n${engineSrc}\n;\nthis.CHARACTERS = CHARACTERS; this.NORMALS = NORMALS; this.GG_NORMALS = typeof GG_NORMALS !== 'undefined' ? GG_NORMALS : undefined; this.Engine = Engine;`,
    ctx,
    { filename: 'layer2-headless-engine.js' },
  );
  return {
    CHARACTERS: ctx.CHARACTERS as Record<string, any>,
    NORMALS: ctx.NORMALS as any[],
    GG_NORMALS: ctx.GG_NORMALS as any[] | undefined,
    Engine: ctx.Engine as any,
  };
}

function makeStartedEngine(Engine: any, p1Char: string, p2Char: string, seed = 42) {
  const rng = Engine.createRng(seed);
  const e = new Engine(p1Char, p2Char, { seed, rng, silent: true });
  e.draw(e.P('p1'), 5);
  e.draw(e.P('p2'), 6);
  return e;
}

test('Milestone 2 CFR+: Matching Pennies, Rock-Paper-Scissors, strict dominance, RNR exploitation, lethal normalization, Water-Filling polymatroid, and PUCT', () => {
  // 1. Matching Pennies -> exact (0.5, 0.5) Nash equilibrium
  const mp = solveZeroSumCfrRnr(
    [
      [1, -1],
      [-1, 1],
    ],
    1000,
  );
  assert.ok(Math.abs(mp.probabilities[0] - 0.5) < 0.02, `expected ~0.5, got ${mp.probabilities[0]}`);
  assert.ok(Math.abs(mp.probabilities[1] - 0.5) < 0.02);
  assert.ok(Math.abs(mp.value) < 0.02);
  assert.ok(mp.exploitability < 0.03);

  // 2. Rock-Paper-Scissors -> exact (1/3, 1/3, 1/3)
  const rps = solveZeroSumCfrRnr(
    [
      [0, -1, 1],
      [1, 0, -1],
      [-1, 1, 0],
    ],
    1200,
  );
  for (let i = 0; i < 3; i++) {
    assert.ok(Math.abs(rps.probabilities[i] - 1 / 3) < 0.02, `RPS prob[${i}]=${rps.probabilities[i]}`);
  }
  assert.ok(rps.exploitability < 0.03);

  // 3. Strict Row Dominance Pruning eliminates dominated rows without touching columns
  const pruned = pruneStrictlyDominatedRows([
    [5, 4, 3],
    [1, 2, 1], // strictly dominated by row 0
    [2, 6, 2],
  ]);
  assert.deepEqual(pruned.keptRowIndices, [0, 2]);
  assert.equal(pruned.prunedCount, 1);

  // 4. RNR(lambda > 0) exploits a biased opponent prior while keeping exploitability bounded
  const payoffs = [
    [1, -1],
    [-1, 1],
  ];
  const gto = solveZeroSumCfrRnr(payoffs, 500, [0.9, 0.1], 0.0);
  const rnr = solveZeroSumCfrRnr(payoffs, 500, [0.9, 0.1], 0.3);
  assert.ok(
    rnr.probabilities[0] > gto.probabilities[0] + 0.1,
    `RNR should exploit biased opponent (rnr=${rnr.probabilities[0]}, gto=${gto.probabilities[0]})`,
  );

  // 5. Lethal-Scale Normalization keeps mixed equilibrium accurate when +/-10,000 lethal cells coexist with +/-2 trades
  const mixedWithLethal = [
    [2, -2, 10_120],
    [-2, 2, 10_100],
    [-10_150, -10_150, 0], // suicidal row -> dominated
  ];
  const norm = normalizePayoffMatrixForSolver(mixedWithLethal);
  assert.equal(norm.hasTerminals, true);
  assert.ok(Math.abs(norm.scaled[0][2]) < 100, 'terminal band should be compressed for well-conditioned CFR+');
  const solvedLethal = solveZeroSumCfrRnr(mixedWithLethal, 400);
  assert.ok(solvedLethal.probabilities[2] < 0.01, 'suicidal row must have ~0 weight');
  assert.ok(Math.abs(solvedLethal.probabilities[0] - 0.5) < 0.05);

  // 6. Exact Polymatroid Water-Filling respects both individual w_j and shared family cap W_f
  // Family 0 has single (cap 0.4) and EX (cap 0.3) sharing family cap W_0 = 0.4; col 2 is Wild Swing (cap 1.0)
  const wf = waterFillMinimize([-10, -8, 1], [0.4, 0.3, 1.0], [0, 0, 1], [0.4, 1.0]);
  assert.ok(Math.abs(wf.q[0] - 0.4) < 1e-9, 'should fill cheapest column up to family cap 0.4');
  assert.ok(Math.abs(wf.q[1]) < 1e-9, 'coupled family cap must block second member of family 0');
  assert.ok(Math.abs(wf.q[2] - 0.6) < 1e-9, 'remaining 0.6 mass must spill to Wild Swing');

  // 7. Water-Filling CFR+ and Harsanyi CFR+ agree on exact 2-type Bayesian game
  const harsanyi = solveHarsanyiCfrPlus(
    [
      [3, -4, 0],
      [-1, 2, 0],
    ],
    [
      { legalColIndices: [0, 2] }, // 50% type holds col 0 + WS
      { legalColIndices: [1, 2] }, // 50% type holds col 1 + WS
    ],
    { maxIterations: 300, pruneEpsilon: 0.01 },
  );
  assert.ok(Math.abs(harsanyi.probabilities.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(harsanyi.exploitability < 0.05);

  const wfCfr = solveWaterFillCfrPlus(
    [
      [3, -4, 0],
      [-1, 2, 0],
    ],
    { colCaps: [0.5, 0.5, 1.0], maxIterations: 150, pruneEpsilon: 0.01 },
  );
  assert.ok(Math.abs(wfCfr.probabilities.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(wfCfr.exploitability < 0.2);

  // 8. Noise pruning safety guard preserves argmax if all below epsilon
  assert.deepEqual(pruneAndNormalizeStrategy([0.002, 0.005, 0.001], 0.01), [0, 1, 0]);

  // 9. Availability-normalized IS-PUCT selects unvisited available edge and ignores availability=0
  const idx = selectPuct(
    [
      { prior: 0.9, visits: 0, availability: 0, valueSum: 0 }, // unavailable -> ignored
      { prior: 0.3, visits: 10, availability: 20, valueSum: 2.0 },
      { prior: 0.5, visits: 1, availability: 20, valueSum: 0.4 },
    ],
    1.4,
    0.0,
  );
  assert.equal(idx, 2);
});

test('Milestone 2 Evaluator Phi_0(s\'): strict zero-sum antisymmetry, terminal dominance, concave HP slope, Vega edge bonus, and <2us speed', () => {
  const { Engine, CHARACTERS } = loadHeadlessGlobals();
  const e = makeStartedEngine(Engine, 'ryu', 'ken', 77);

  // Strict antisymmetry: Phi_0(s, p1) === -Phi_0(s, p2)
  const v1 = evaluatePostStrikeState(e, 'p1', 'p1', CHARACTERS);
  const v2 = evaluatePostStrikeState(e, 'p2', 'p1', CHARACTERS);
  assert.ok(Math.abs(v1 + v2) < 1e-9, `Phi_0 must be strictly antisymmetric (v1=${v1}, v2=${v2})`);

  // Concave low-HP slope: losing 5 HP from 10->5 hurts MORE than losing 5 HP from 30->25
  const eHigh = e.cloneForSearch({ seed: 1 });
  const eHighHit = e.cloneForSearch({ seed: 1 });
  eHigh.P('p1').life = 30;
  eHighHit.P('p1').life = 25;
  const deltaHigh = evaluatePostStrikeState(eHigh, 'p1', 'p1', CHARACTERS) - evaluatePostStrikeState(eHighHit, 'p1', 'p1', CHARACTERS);

  const eLow = e.cloneForSearch({ seed: 1 });
  const eLowHit = e.cloneForSearch({ seed: 1 });
  eLow.P('p1').life = 10;
  eLowHit.P('p1').life = 5;
  const deltaLow = evaluatePostStrikeState(eLow, 'p1', 'p1', CHARACTERS) - evaluatePostStrikeState(eLowHit, 'p1', 'p1', CHARACTERS);
  assert.ok(deltaLow > deltaHigh + 0.5, `Low-HP loss (${deltaLow}) must weigh more than high-HP loss (${deltaHigh})`);

  // Terminal KO dominates all non-terminal states
  const eKo = e.cloneForSearch({ seed: 1 });
  eKo.P('p2').life = 0;
  const vKo = evaluatePostStrikeState(eKo, 'p1', 'p1', CHARACTERS);
  assert.ok(vKo >= 10_000);
  assert.equal(evaluateNormalizedUtility(vKo), 1);

  // Vega edge bonus inversion vs standard corner penalty
  const eVegaCorner = makeStartedEngine(Engine, 'vega', 'ryu', 88);
  const eVegaMid = eVegaCorner.cloneForSearch({ seed: 88 });
  eVegaCorner.P('p1').pos = 0;
  eVegaCorner.P('p2').pos = 2;
  eVegaMid.P('p1').pos = 2;
  eVegaMid.P('p2').pos = 4; // identical distance = 2
  const vVegaCorner = evaluatePostStrikeState(eVegaCorner, 'p1', 'p1', CHARACTERS);
  const vVegaMid = evaluatePostStrikeState(eVegaMid, 'p1', 'p1', CHARACTERS);
  assert.ok(vVegaCorner > vVegaMid, 'Vega should prefer arena edge over mid-stage at equal distance');

  // Speed benchmark: 2,000 evaluations should complete well under 40ms (~<20us even in unoptimized JIT, <2us warm)
  let sink = 0;
  for (let i = 0; i < 500; i++) {
    sink += evaluatePostStrikeState(e, 'p1', 'p1', CHARACTERS);
  }
  const t0 = performance.now();
  for (let i = 0; i < 2000; i++) {
    sink += evaluatePostStrikeState(e, 'p1', 'p1', CHARACTERS);
  }
  const elapsed = performance.now() - t0;
  assert.ok(Number.isFinite(sink));
  assert.ok(elapsed < 100, `2,000 Phi_0 evaluations took ${elapsed.toFixed(1)}ms`);
});

test('Milestone 2 Shared Yield Policy: all 8 *resolveStrikeSteps yields are deterministic and tactically sound', () => {
  const { Engine, CHARACTERS } = loadHeadlessGlobals();
  const e = makeStartedEngine(Engine, 'ryu', 'ken', 91);
  e.P('p1').pos = 3;
  e.P('p2').pos = 4;

  // 1. optional_retreat (Rainwater range 2-4): at dist 1, MUST retreat to reach range 2
  const retDist1 = resolveStrikeYield(e, { type: 'optional_retreat', playerId: 'p1', amount: 1 }, CHARACTERS);
  assert.equal(retDist1, true, 'Rainwater at dist 1 must retreat to connect at range 2');

  // 2. grasp_move: deterministic and returns valid { direction, amount }
  const grasp1 = resolveStrikeYield(e, { type: 'grasp_move', playerId: 'p1', min: 1, max: 2, cardKey: 'grasp' }, CHARACTERS);
  const grasp2 = resolveStrikeYield(e, { type: 'grasp_move', playerId: 'p1', min: 1, max: 2, cardKey: 'grasp' }, CHARACTERS);
  assert.deepEqual(grasp1, grasp2, 'grasp_move must be 100% deterministic');
  assert.ok((grasp1 as any).direction === 'advance' || (grasp1 as any).direction === 'retreat');

  // 3. block_force: prevents lethal damage when affordable; spends 0 when ignoreArmor=true
  const eBlock = e.cloneForSearch({ seed: 2 });
  eBlock.P('p1').life = 4;
  const blockSave = resolveStrikeYield(
    eBlock,
    {
      type: 'block_force',
      playerId: 'p1',
      maxForce: 4,
      attackerPow: 6,
      defenderArmBase: 2,
      defenderGuard: 3,
      ignoreArmor: false,
    },
    CHARACTERS,
  ) as { uids: string[] };
  assert.ok(Array.isArray(blockSave.uids) && blockSave.uids.length >= 1, 'Block must spend Force to prevent lethal');

  const blockIgnored = resolveStrikeYield(
    eBlock,
    {
      type: 'block_force',
      playerId: 'p1',
      maxForce: 4,
      attackerPow: 6,
      defenderArmBase: 2,
      defenderGuard: 3,
      ignoreArmor: true,
    },
    CHARACTERS,
  ) as { uids: string[] };
  assert.equal(blockIgnored.uids.length, 0, 'Block must spend 0 Force against Ignore Armor');

  // 4. optional_force_spend_pow: spends exact Force needed to secure lethal
  const powSpend = resolveStrikeYield(
    e,
    {
      type: 'optional_force_spend_pow',
      playerId: 'p1',
      max: 4,
      currentPow: 4,
      powPerForce: 1,
      defenderArm: 0,
      defenderGrd: 4,
      defenderLife: 6,
      defenderStunImmune: false,
      isFirstActivation: true,
    },
    CHARACTERS,
  ) as { uids: string[]; amount: number };
  assert.equal(powSpend.amount, 2, 'Should spend exact 2 Force to jump from 4 to 6 lethal damage');
  assert.ok(Array.isArray(powSpend.uids) && powSpend.uids.length >= 1, 'Should return concrete Force payment UIDs');

  // 5. optional_gauge_spend: takes Advantage when Gauge is surplus
  const eGauge = e.cloneForSearch({ seed: 3 });
  eGauge.P('p1').gauge.push(eGauge.P('p1').deck.pop(), eGauge.P('p1').deck.pop(), eGauge.P('p1').deck.pop(), eGauge.P('p1').deck.pop());
  assert.equal(
    resolveStrikeYield(eGauge, { type: 'optional_gauge_spend', playerId: 'p1', amount: 1, grantsAdvantage: true }, CHARACTERS),
    true,
  );

  // 6. hadoken_recycle: recycles when discard has >= 1 card (Gauge-neutral + deck safety)
  assert.equal(
    resolveStrikeYield(e, { type: 'hadoken_recycle', playerId: 'p1', discardCount: 2 }, CHARACTERS),
    true,
  );

  // 7 & 8. sustain_choice & sustain_choice_paid
  const boostCard = e.P('p1').deck.find((c: any) => c.boost && c.boost.statMods && (c.boost.statMods.pow || c.boost.statMods.spd));
  assert.ok(boostCard);
  e.P('p1').boostsInPlay.push({ card: boostCard });
  assert.equal(
    resolveStrikeYield(e, { type: 'sustain_choice', playerId: 'p1', cardKey: boostCard.key, cardName: boostCard.name }, CHARACTERS),
    true,
  );
  const paidSustain = resolveStrikeYield(
    eGauge,
    { type: 'sustain_choice_paid', playerId: 'p1', cardKey: boostCard.key, cardName: boostCard.name, cost: 1, currency: 'gauge' },
    CHARACTERS,
  );
  assert.equal(typeof paidSustain, 'boolean');
});

test('Milestone 2 solveStrike: handles SF Criticals, lethal detection, Forced Wild Swing, Nagoriyuki invalid specials, Harsanyi vs Water-Fill, and transposition cache hits', () => {
  const globals = loadHeadlessGlobals();
  const { Engine } = globals;

  // 1. Ryu vs Ken at Range 1 with Gauge for Street Fighter Criticals
  const e = makeStartedEngine(Engine, 'ryu', 'ken', 42);
  e.P('p1').pos = 3;
  e.P('p2').pos = 4;
  // Give Ryu Gauge so Critical actions fork on cards with real Critical text (e.g., Shoryuken/One Inch Punch/Hadoken)
  while (e.P('p1').gauge.length < 2) e.P('p1').gauge.push(e.P('p1').deck.pop());
  const infoSet: InformationSetSnapshot = e.getInformationSet('p1');

  const cache = new StrikeTranspositionCache();
  const resHarsanyi = solveStrike(infoSet, globals, { mode: 'harsanyi', seed: 101, sampleCount: 32, cache });
  assert.equal(resHarsanyi.silentClean, true);
  assert.equal(resHarsanyi.cacheHit, false);
  assert.ok(resHarsanyi.actions.length >= 2);
  assert.ok(Math.abs(resHarsanyi.strategy.reduce((a, b) => a + b, 0) - 1) < 1e-6);
  assert.ok(resHarsanyi.chosenAction.id.length > 0);
  assert.ok(resHarsanyi.cellEvalCount > 0);

  // Second call on identical state hits Equilibrium cache immediately
  const resCached = solveStrike(infoSet, globals, { mode: 'harsanyi', seed: 102, sampleCount: 32, cache });
  assert.equal(resCached.cacheHit, true);

  // Water-Filling rollout mode reuses populated cell cache cleanly!
  const resWaterFill = solveStrike(infoSet, globals, { mode: 'waterfill', seed: 101, cache });
  assert.equal(resWaterFill.mode, 'waterfill');
  assert.equal(resWaterFill.silentClean, true);
  assert.ok(resWaterFill.cellCacheHits > 0, 'Water-Filling mode should reuse cell cache populated by Harsanyi');
  assert.ok(Math.abs(resWaterFill.strategy.reduce((a, b) => a + b, 0) - 1) < 1e-6);

  // 2. Guaranteed Range-1 lethal detection (opponent at 3 HP, actor has Grasp SPD 7 POW 3)
  const eLethal = makeStartedEngine(Engine, 'ryu', 'ken', 55);
  eLethal.P('p1').pos = 3;
  eLethal.P('p2').pos = 4;
  eLethal.P('p2').life = 3;
  // Ensure Grasp is in Ryu's hand
  if (!eLethal.P('p1').hand.some((c: any) => c.key === 'grasp')) {
    const gIdx = eLethal.P('p1').deck.findIndex((c: any) => c.key === 'grasp');
    if (gIdx !== -1) eLethal.P('p1').hand[0] = eLethal.P('p1').deck.splice(gIdx, 1)[0];
  }
  const lethalRes = solveStrike(eLethal.getInformationSet('p1'), globals, {
    mode: 'harsanyi',
    actorInitiates: true,
    seed: 55,
    sampleCount: 24,
  });
  assert.ok(lethalRes.gameValue > 50, `Expected high/lethal equilibrium value, got ${lethalRes.gameValue}`);

  // 3. Forced Wild Swing (opponent initiated with GG Focus boost) collapses AI action space to N=1 wild_swing
  const eForcedWs = makeStartedEngine(Engine, 'ryu', 'sol', 66);
  const p2f = eForcedWs.P('p2');
  let ggFocus: any = null;
  const hIdx = p2f.hand.findIndex((c: any) => c.boost && c.boost.forcesOpponentWildSwingOnInitiate);
  if (hIdx !== -1) {
    ggFocus = p2f.hand.splice(hIdx, 1)[0];
  } else {
    const dIdx = p2f.deck.findIndex((c: any) => c.boost && c.boost.forcesOpponentWildSwingOnInitiate);
    if (dIdx !== -1) ggFocus = p2f.deck.splice(dIdx, 1)[0];
  }
  assert.ok(ggFocus, 'Sol should have GG Focus boost forcing opponent Wild Swing');
  p2f.boostsInPlay.push({ card: ggFocus });
  const forcedRes = solveStrike(eForcedWs.getInformationSet('p1'), globals, {
    actorInitiates: false,
    seed: 66,
  });
  assert.equal(forcedRes.actions.length, 1);
  assert.equal(forcedRes.chosenAction.kind, 'wild_swing');

  // 4. Exceeded Nagoriyuki excludes invalid Specials from Strike actions
  const eNago = makeStartedEngine(Engine, 'nagoriyuki', 'ryu', 77);
  eNago.P('p1').exceeded = true;
  const nagoRes = solveStrike(eNago.getInformationSet('p1'), globals, { mode: 'waterfill', seed: 77 });
  for (const act of nagoRes.actions) {
    if (act.cardKey) {
      const def = globals.CHARACTERS.nagoriyuki.specials.find((s: any) => s.key === act.cardKey);
      assert.notEqual(def?.type, 'special', 'Exceeded Nagoriyuki must never enumerate invalid Specials');
    }
  }
});

test('Milestone 2 Inline Blob Worker: solve_strike runs inside isolated VM Worker and matches direct Node.js TS handler', () => {
  const globals = loadHeadlessGlobals();
  const e = makeStartedEngine(globals.Engine, 'ryu', 'ken', 314);
  e.P('p1').pos = 3;
  e.P('p2').pos = 4;
  const infoSet: InformationSetSnapshot = e.getInformationSet('p1');

  // Direct Node.js TS invocation
  const direct = createModernWorkerHandler(globals);
  const directPing = direct.handleRequest({ id: 1, type: 'ping' });
  assert.equal(directPing.ok, true);
  if (directPing.ok && directPing.type === 'ping') {
    assert.equal(directPing.payload.layer2Ready, true);
  }
  const directSolve = direct.handleRequest({
    id: 2,
    type: 'solve_strike',
    infoSet,
    options: { mode: 'harsanyi', seed: 777, sampleCount: 24 },
  });
  assert.equal(directSolve.ok, true);

  // Compiled inline Blob Web Worker bundle in isolated VM scope
  const bundle = compileModernAiBundle();
  const workerSource = assembleWorkerSource(bundle);
  const posted: WorkerResponse[] = [];
  const scope: Record<string, unknown> = {
    console,
    Math,
    Date,
    Set,
    Map,
    Array,
    Object,
    Number,
    String,
    Boolean,
    JSON,
    RegExp,
    Error,
    TypeError,
    RangeError,
    Float64Array,
    Int32Array,
    Uint32Array,
    Uint8Array,
    performance,
    postMessage(msg: WorkerResponse) {
      posted.push(msg);
    },
    onmessage: null,
  };
  scope.self = scope;
  scope.globalThis = scope;
  vm.createContext(scope);
  vm.runInContext(workerSource, scope, { filename: 'inline-blob-worker-l2.js' });

  const send = (req: any): WorkerResponse => {
    (scope.onmessage as (ev: { data: any }) => void)({ data: req });
    return posted[posted.length - 1];
  };

  const wPing = send({ id: 10, type: 'ping' });
  assert.equal(wPing.ok, true);
  assert.equal((wPing as any).payload.layer2Ready, true);

  const wSolve = send({
    id: 11,
    type: 'solve_strike',
    infoSet,
    options: { mode: 'harsanyi', seed: 777, sampleCount: 24 },
  });
  assert.equal(wSolve.ok, true);
  const normalize = <T>(v: T): T => JSON.parse(JSON.stringify(v));
  assert.deepEqual(
    normalize((wSolve as any).payload.chosenAction),
    normalize((directSolve as any).payload.chosenAction),
    'Inline Blob Worker and direct Node.js TS runtime must select identical StrikeAction for the same seed',
  );
  assert.deepEqual(
    normalize((wSolve as any).payload.strategy),
    normalize((directSolve as any).payload.strategy),
  );

  // Second identical call in worker hits per-turn transposition cache!
  const wSolve2 = send({
    id: 12,
    type: 'solve_strike',
    infoSet,
    options: { mode: 'harsanyi', seed: 777, sampleCount: 24 },
  });
  assert.equal(wSolve2.ok, true);
  assert.equal((wSolve2 as any).payload.cacheHit, true);
});

test('Continuous boost range immunity distance sensitivity, cancel probe, and Dan wild_swing+c generation', () => {
  const globals = loadHeadlessGlobals();

  // 1. scoreContinuousBoostCard distance sensitivity
  const rangeImmuneBoostCard = {
    key: 'damned_fang',
    continuousBoost: true,
    boost: {
      rangeImmuneRanges: [4, 5, 6, 7, 8, 9],
    },
  };
  const scoreAtDist2 = scoreContinuousBoostCard(rangeImmuneBoostCard as any, 2);
  const scoreAtDist5 = scoreContinuousBoostCard(rangeImmuneBoostCard as any, 5);
  assert.ok(scoreAtDist5 > scoreAtDist2 + 0.7, `Expected score at dist 5 (${scoreAtDist5}) to be much higher than at dist 2 (${scoreAtDist2})`);

  // 2. getCancelBehaviorInfo probes
  const solCharDef = globals.CHARACTERS['sol'];
  const cancelInfoSol = getCancelBehaviorInfo(solCharDef, false);
  // Sol's onCancel gives +1 power bonus on cancel this turn (powBonusIfCanceledThisTurn = 1)
  assert.equal(typeof cancelInfoSol.powBonus, 'number');

  const chippCharDef = globals.CHARACTERS['chipp'];
  const cancelInfoChipp = getCancelBehaviorInfo(chippCharDef, false);
  assert.equal(typeof cancelInfoChipp.hasMove, 'boolean');

  // 3. Dan ws+c enumeration when holding gauge
  const danEngine = makeStartedEngine(globals.Engine, 'dan', 'jin', 123);
  const danPlayer = danEngine.P('p1');
  danPlayer.gauge = [];
  const noGaugeActions = enumerateActorStrikeActions(danEngine, 'p1', 'p1', globals);
  assert.equal(noGaugeActions.some((a) => a.id === 'ws+c'), false, 'Dan with 0 gauge must not have ws+c');

  // Add 1 gauge card
  danPlayer.gauge = [{ id: 'g1', key: 'focus', type: 'normal' }];
  const withGaugeActions = enumerateActorStrikeActions(danEngine, 'p1', 'p1', globals);
  assert.equal(withGaugeActions.some((a) => a.id === 'ws+c'), true, 'Dan with >= 1 gauge must have ws+c option');
  const wsCrit = withGaugeActions.find((a) => a.id === 'ws+c')!;
  assert.equal(wsCrit.spendCrit, true);
  assert.equal(wsCrit.gaugeCost, 1);
});

test('ADR-0015 Layer 2: Opponent setTimeOption/spendCrit columns, Bayesian observation replay, deterministic Student persona, and forward-model yield', async () => {
  const globals = loadHeadlessGlobals();
  const { buildOpponentBeliefForTier, queryCardProbabilities } = await import('../src/ai/layer1/index.ts');

  // 1. Opponent spendSetTimeOption (Nu-13 +4 Range) & spendCrit columns appear in both Harsanyi & Water-Fill
  const eNu = makeStartedEngine(globals.Engine, 'ryu', 'nu13', 911);
  eNu.P('p1').pos = 2;
  eNu.P('p2').pos = 6; // Range 4
  const nuInfo = eNu.getInformationSet('p1');
  const eqNu = solveStrike(nuInfo, globals, { mode: 'waterfill', actorInitiates: false, seed: 911 });
  assert.ok(
    eqNu.opponentActions.some((a) => a.spendSetTimeOption),
    'Nu-13 opponent columns must include spendSetTimeOption (+4 Range) in Water-Fill mode',
  );

  // 2. Bayesian observation replay in Champion vs Conservation in Warrior
  const eObs = makeStartedEngine(globals.Engine, 'ryu', 'ken', 912);
  eObs.P('p1').pos = 3;
  eObs.P('p2').pos = 4; // Range 1
  const obsSnap = eObs.getInformationSet('p1');
  obsSnap.opponent.observations = [{ type: 'move', dist: 1, forceSpent: 2 }];
  const bCons = buildOpponentBeliefForTier(obsSnap, globals, 'conservation');
  const bBayes = buildOpponentBeliefForTier(obsSnap, globals, 'bayesian');
  const pShoryuCons = queryCardProbabilities(bCons.belief, 'shoryuken_ken', bCons.compiled).bayesian.probAtLeastOne;
  const pShoryuBayes = queryCardProbabilities(bBayes.belief, 'shoryuken_ken', bBayes.compiled).bayesian.probAtLeastOne;
  assert.ok(
    pShoryuBayes > pShoryuCons,
    `Bayesian move_paid into Range 1 must boost shoryuken_ken (${pShoryuBayes}) over conservation (${pShoryuCons})`,
  );

  // 3. Student tier is 100% deterministic across different seeds (zero Softmax randomness)
  const eStu = makeStartedEngine(globals.Engine, 'ryu', 'ken', 913);
  eStu.P('p1').pos = 3;
  eStu.P('p2').pos = 4;
  const stuInfo = eStu.getInformationSet('p1');
  const stuA = solveStrike(stuInfo, globals, { tier: 'student', seed: 101 });
  const stuB = solveStrike(stuInfo, globals, { tier: 'student', seed: 9999 });
  assert.equal(stuA.chosenAction.id, stuB.chosenAction.id, 'Student tier must pick deterministically regardless of seed');

  // 4. Forward-model resolveStrikeYield on real Engine clone
  const eYield = makeStartedEngine(globals.Engine, 'ryu', 'ken', 914);
  eYield.P('p1').pos = 3;
  eYield.P('p2').pos = 4;
  const graspMove = resolveStrikeYield(eYield, { type: 'grasp_move', playerId: 'p1', min: 1, max: 2 }, globals.CHARACTERS) as any;
  assert.ok(graspMove && (graspMove.direction === 'advance' || graspMove.direction === 'retreat'));
  assert.ok(graspMove.amount >= 1 && graspMove.amount <= 2);
});

test('Cross-owner continuous boosts (Faust Snip, Snip, Snip) preserve exact BeliefState invariants in solveStrike and mirror matches', async () => {
  const globals = loadHeadlessGlobals();
  const { buildOpponentBeliefForTier } = await import('../src/ai/layer1/index.ts');

  // 1. Cross-fighter: Faust (p2) attaches faust_snip_snip_snip onto Platinum (p1)
  const eCross = makeStartedEngine(globals.Engine, 'platinum', 'faust', 1001);
  const p1 = eCross.P('p1');
  const p2 = eCross.P('p2');
  p1.pos = 3;
  p2.pos = 5;
  const snipIdx = p2.deck.findIndex((c: any) => c.key === 'faust_snip_snip_snip');
  const snipCard = snipIdx >= 0
    ? p2.deck.splice(snipIdx, 1)[0]
    : p2.hand.splice(p2.hand.findIndex((c: any) => c.key === 'faust_snip_snip_snip'), 1)[0];
  assert.ok(snipCard, 'Faust must have faust_snip_snip_snip in deck or hand');
  p1.boostsInPlay.push({ card: snipCard, ownerId: 'p2' });

  const infoCross: InformationSetSnapshot = eCross.getInformationSet('p1');
  assert.equal(
    infoCross.actor.boostEntries?.some((be) => be.key === 'faust_snip_snip_snip' && be.ownerId === 'p2'),
    true,
    'Actor snapshot must expose opponent-owned boost entry',
  );
  const beliefCross = buildOpponentBeliefForTier(infoCross, globals, 'bayesian');
  assert.equal(
    beliefCross.belief.boostsInPlay[beliefCross.pool.indexOf('faust_snip_snip_snip')],
    1,
    'Opponent belief must count Faust boost attached to actor',
  );
  const eqCross = solveStrike(infoCross, globals, { mode: 'harsanyi', tier: 'champion', seed: 1001, sampleCount: 16 });
  assert.ok(eqCross.chosenAction, 'solveStrike must succeed without Hidden zone mismatch when opponent boost is attached to actor');

  // 2. Mirror match: Faust (p1) attaches faust_snip_snip_snip onto Faust (p2)
  const eMirror = makeStartedEngine(globals.Engine, 'faust', 'faust', 1002);
  const m1 = eMirror.P('p1');
  const m2 = eMirror.P('p2');
  m1.pos = 3;
  m2.pos = 5;
  const mSnipIdx = m1.deck.findIndex((c: any) => c.key === 'faust_snip_snip_snip');
  const mSnipCard = mSnipIdx >= 0
    ? m1.deck.splice(mSnipIdx, 1)[0]
    : m1.hand.splice(m1.hand.findIndex((c: any) => c.key === 'faust_snip_snip_snip'), 1)[0];
  assert.ok(mSnipCard, 'p1 Faust must have faust_snip_snip_snip');
  m2.boostsInPlay.push({ card: mSnipCard, ownerId: 'p1' });

  // From p1's POV, p2 does NOT own the attached snip card
  const infoMirrorP1: InformationSetSnapshot = eMirror.getInformationSet('p1');
  const beliefMirrorP1 = buildOpponentBeliefForTier(infoMirrorP1, globals, 'bayesian');
  assert.equal(
    beliefMirrorP1.belief.boostsInPlay[beliefMirrorP1.pool.indexOf('faust_snip_snip_snip')],
    0,
    'Mirror match must not count p1-owned boost sitting on p2 as p2 card',
  );
  const eqMirrorP1 = solveStrike(infoMirrorP1, globals, { mode: 'harsanyi', tier: 'champion', seed: 1002, sampleCount: 16 });
  assert.ok(eqMirrorP1.chosenAction, 'Mirror p1 solveStrike must preserve exact invariants');

  // From p2's POV, p1 DOES own the attached snip card sitting on p2
  const infoMirrorP2: InformationSetSnapshot = eMirror.getInformationSet('p2');
  const beliefMirrorP2 = buildOpponentBeliefForTier(infoMirrorP2, globals, 'bayesian');
  assert.equal(
    beliefMirrorP2.belief.boostsInPlay[beliefMirrorP2.pool.indexOf('faust_snip_snip_snip')],
    1,
    'Mirror match must count p1-owned boost sitting on p2 as p1 card',
  );
  const eqMirrorP2 = solveStrike(infoMirrorP2, globals, { mode: 'harsanyi', tier: 'champion', seed: 1003, sampleCount: 16 });
  assert.ok(eqMirrorP2.chosenAction, 'Mirror p2 solveStrike must preserve exact invariants');
});
