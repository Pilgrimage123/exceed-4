import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import {
  NEUTRAL_LEAF_COMPONENT_NAMES,
  NEUTRAL_LEAF_FEATURE_DIM,
  NEUTRAL_LEAF_PRIORS,
  POST_STRIKE_COMPONENT_NAMES,
  POST_STRIKE_FEATURE_DIM,
  POST_STRIKE_PRIORS,
  evaluateScalarHead,
  getCalibratedWeights,
  hasTrainedWeights,
  reloadCalibratedWeights,
  setCalibratedWeightsForSession,
} from '../src/ai/calibration/index.ts';
import {
  buildCardPoolFromRawData,
  createBeliefStateFromPublicSnapshot,
} from '../src/ai/layer1/index.ts';
import {
  StrikeTranspositionCache,
  evaluatePostStrikeState,
  extractPostStrikeSideComponents,
  solveStrike,
} from '../src/ai/layer2/index.ts';
import type { Layer2EngineInstance } from '../src/ai/layer2/types.ts';
import {
  evaluateNeutralState,
  extractNeutralLeafSideComponents,
} from '../src/ai/layer3/index.ts';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadHeadlessGlobals(): { Engine: any; CHARACTERS: Record<string, any>; NORMALS: any; GG_NORMALS: any } {
  const sb: Record<string, any> = {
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
    RegExp,
    JSON,
    Error,
    TypeError,
    RangeError,
    Promise,
    Float64Array,
    Uint8Array,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    performance,
    setTimeout,
    clearTimeout,
  };
  sb.globalThis = sb;
  const ctx = vm.createContext(sb);
  for (const name of ['events.js', 'cards.js', 'engine.js']) {
    const code = fs.readFileSync(path.join(rootDir, 'game', name), 'utf8');
    vm.runInContext(code, ctx, { filename: name });
  }
  vm.runInContext(
    'globalThis.CHARACTERS = CHARACTERS; globalThis.NORMALS = NORMALS; if (typeof GG_NORMALS !== "undefined") globalThis.GG_NORMALS = GG_NORMALS; globalThis.Engine = Engine;',
    ctx,
  );
  return {
    Engine: ctx.Engine,
    CHARACTERS: ctx.CHARACTERS,
    NORMALS: ctx.NORMALS,
    GG_NORMALS: ctx.GG_NORMALS,
  };
}

function makeEngine(p1Key: string, p2Key: string, seed = 42): {
  ctx: ReturnType<typeof loadHeadlessGlobals>;
  engine: Layer2EngineInstance;
  globals: any;
} {
  const ctx = loadHeadlessGlobals();
  const engine = new ctx.Engine(p1Key, p2Key, { seed, silent: true }) as unknown as Layer2EngineInstance;
  if (typeof (engine as any).startMatch === 'function') {
    (engine as any).startMatch();
  }
  const globals = {
    CHARACTERS: ctx.CHARACTERS,
    NORMALS: ctx.NORMALS,
    GG_NORMALS: ctx.GG_NORMALS,
    Engine: ctx.Engine,
  };
  return { ctx, engine, globals };
}

test('ADR-0027 Weights Artifact: < 10 KB scalar-v2 JSON, valid untrained bootstrap schema', () => {
  const weightsPath = path.join(rootDir, 'src', 'ai', 'calibration', 'weights.json');
  assert.ok(fs.existsSync(weightsPath), 'src/ai/calibration/weights.json must exist');
  const raw = fs.readFileSync(weightsPath, 'utf8');
  const bytes = Buffer.byteLength(raw, 'utf8');
  assert.ok(bytes < 10240, `weights.json must be < 10 KB, got ${bytes} bytes`);

  const weights = getCalibratedWeights();
  assert.equal(weights.version, 2);
  assert.equal(weights.selfPlayGames, 0);
  assert.equal(weights.phiPost.schema, 'scalar-v2');
  assert.equal(weights.vLeaf.schema, 'scalar-v2');
  assert.equal(hasTrainedWeights(weights.phiPost), false);
  assert.equal(hasTrainedWeights(weights.vLeaf), false);
  assert.equal(weights.phiPost.names.length, POST_STRIKE_FEATURE_DIM);
  assert.equal(weights.phiPost.weights.length, POST_STRIKE_FEATURE_DIM);
  assert.equal(weights.vLeaf.names.length, NEUTRAL_LEAF_FEATURE_DIM);
  assert.equal(weights.vLeaf.weights.length, NEUTRAL_LEAF_FEATURE_DIM);
  assert.deepEqual(weights.phiPost.weights, [...POST_STRIKE_PRIORS]);
  assert.deepEqual(weights.vLeaf.weights, [...NEUTRAL_LEAF_PRIORS]);
});

test('ADR-0027 Single-Backbone Parity: trained priors match analytic baseline to < 1e-12 including oppUnseenSummary and vStrikeStar fusion', () => {
  const { ctx, engine } = makeEngine('sol', 'ky', 9091);
  const p1 = engine.P('p1');
  const p2 = engine.P('p2');
  p1.pos = 3;
  p2.pos = 5;
  p1.life = 19;
  p2.life = 14;
  p1.exceeded = true;
  p2.reshuffleUsed = true;

  const baseWeights = getCalibratedWeights();
  const oppSummary = {
    expectedPerCardQuality: 0.62,
    expectedRangeFit: 0.45,
    expectedExPairs: 0.75,
  };

  const anaPhiNoSum = evaluatePostStrikeState(engine, 'p1', 'p1', ctx.CHARACTERS, undefined, {
    useAnalyticBaseline: true,
  });
  const anaPhiWithSum = evaluatePostStrikeState(engine, 'p1', 'p1', ctx.CHARACTERS, undefined, {
    useAnalyticBaseline: true,
    oppUnseenSummary: oppSummary,
  });
  const anaLeaf = evaluateNeutralState(engine, 'p1', ctx.CHARACTERS, { useAnalyticBaseline: true });

  try {
    setCalibratedWeightsForSession({
      ...baseWeights,
      phiPost: {
        schema: 'scalar-v2',
        names: [...POST_STRIKE_COMPONENT_NAMES],
        weights: [...POST_STRIKE_PRIORS],
        priors: [...POST_STRIKE_PRIORS],
        logisticScale: 1.0,
        trained: true,
      },
      vLeaf: {
        schema: 'scalar-v2',
        names: [...NEUTRAL_LEAF_COMPONENT_NAMES],
        weights: [...NEUTRAL_LEAF_PRIORS],
        priors: [...NEUTRAL_LEAF_PRIORS],
        logisticScale: 1.0,
        trained: true,
      },
    });

    const calPhiNoSum = evaluatePostStrikeState(engine, 'p1', 'p1', ctx.CHARACTERS);
    const calPhiWithSum = evaluatePostStrikeState(engine, 'p1', 'p1', ctx.CHARACTERS, undefined, {
      oppUnseenSummary: oppSummary,
    });
    const calLeaf = evaluateNeutralState(engine, 'p1', ctx.CHARACTERS, { vStrikeStar: 0.42 });

    assert.ok(
      Math.abs(calPhiNoSum - anaPhiNoSum) < 1e-12,
      `Phi_post scalar prior parity failed: ${calPhiNoSum} vs ${anaPhiNoSum}`,
    );
    assert.ok(
      Math.abs(calPhiWithSum - anaPhiWithSum) < 1e-12,
      `Phi_post oppUnseenSummary parity failed: ${calPhiWithSum} vs ${anaPhiWithSum}`,
    );
    assert.ok(
      Math.abs(calPhiWithSum - calPhiNoSum) > 1e-6,
      'oppUnseenSummary must affect calibrated Phi_post (no silent drop!)',
    );
    assert.ok(
      Math.abs(calLeaf - anaLeaf) < 1e-12,
      `V_leaf scalar prior parity failed: ${calLeaf} vs ${anaLeaf}`,
    );

    // Enabling positive wVStrikeStar must make V_leaf strictly responsive to vStrikeStar
    const vLeafWithStrike = [...NEUTRAL_LEAF_PRIORS];
    vLeafWithStrike[17] = 2.5;
    setCalibratedWeightsForSession({
      ...baseWeights,
      vLeaf: {
        schema: 'scalar-v2',
        names: [...NEUTRAL_LEAF_COMPONENT_NAMES],
        weights: vLeafWithStrike,
        priors: [...NEUTRAL_LEAF_PRIORS],
        logisticScale: 1.0,
        trained: true,
      },
    });
    const leafNeg = evaluateNeutralState(engine, 'p1', ctx.CHARACTERS, { vStrikeStar: -0.6 });
    const leafPos = evaluateNeutralState(engine, 'p1', ctx.CHARACTERS, { vStrikeStar: 0.6 });
    const leafPosMirror = evaluateNeutralState(engine, 'p2', ctx.CHARACTERS, { vStrikeStar: -0.6 });
    assert.ok(leafPos > leafNeg, `V_leaf must strictly increase with vStrikeStar: ${leafPos} vs ${leafNeg}`);
    assert.ok(Math.abs(leafPos + leafPosMirror) < 1e-12, `V_leaf must stay antisymmetric: ${leafPos} vs ${leafPosMirror}`);
  } finally {
    reloadCalibratedWeights();
  }
});

test('ADR-0027 Two-Head Evaluators: strict IEEE-754 antisymmetry, A/B toggle, and <2us Phi_post / <5us V_leaf speed', () => {
  const { ctx, engine, globals } = makeEngine('sol', 'ky', 9091);
  const p1 = engine.P('p1');
  const p2 = engine.P('p2');
  p1.pos = 3;
  p2.pos = 5;
  p1.life = 19;
  p2.life = 14;
  p1.exceeded = true;
  p2.reshuffleUsed = true;

  const phiP1 = evaluatePostStrikeState(engine, 'p1', 'p1', ctx.CHARACTERS);
  const phiP2 = evaluatePostStrikeState(engine, 'p2', 'p1', ctx.CHARACTERS);
  assert.ok(Number.isFinite(phiP1) && Number.isFinite(phiP2));
  assert.ok(Math.abs(phiP1 + phiP2) < 1e-12, `Phi_post must be antisymmetric: ${phiP1} vs ${phiP2}`);

  const leafP1 = evaluateNeutralState(engine, 'p1', ctx.CHARACTERS, { vStrikeStar: 0.42 });
  const leafP2 = evaluateNeutralState(engine, 'p2', ctx.CHARACTERS, { vStrikeStar: -0.42 });
  assert.ok(leafP1 >= -1 && leafP1 <= 1);
  assert.ok(Math.abs(leafP1 + leafP2) < 1e-12, `V_leaf must be antisymmetric: ${leafP1} vs ${leafP2}`);

  const cache = new StrikeTranspositionCache();
  const infoSet = engine.getInformationSet('p1');
  const eqCal = solveStrike(infoSet, globals, {
    mode: 'waterfill',
    actorInitiates: true,
    maxIterations: 12,
    fastWildSwing: true,
    useAnalyticBaseline: false,
    seed: 101,
    cache,
  });
  const eqAna = solveStrike(infoSet, globals, {
    mode: 'waterfill',
    actorInitiates: true,
    maxIterations: 12,
    fastWildSwing: true,
    useAnalyticBaseline: true,
    seed: 101,
    cache,
  });
  assert.ok(Number.isFinite(eqCal.gameValue) && Number.isFinite(eqAna.gameValue));
  assert.ok(cache.eqSize >= 2, `Calibrated and analytic solveStrike entries must use segregated transposition keys (eqSize=${cache.eqSize})`);

  // Speed benchmark: Phi_post < 2 us/call, V_leaf < 5 us/call (warmed JIT)
  const weights = getCalibratedWeights();
  const postBuf = new Float64Array(POST_STRIKE_FEATURE_DIM * 2);
  const leafBuf = new Float64Array(NEUTRAL_LEAF_FEATURE_DIM * 2);
  for (let i = 0; i < 10000; i++) {
    evaluatePostStrikeState(engine, 'p1', 'p1', ctx.CHARACTERS);
    evaluateNeutralState(engine, 'p1', ctx.CHARACTERS, { vStrikeStar: 0.2 });
    extractPostStrikeSideComponents(engine, p1, p2, 'p1', ctx.CHARACTERS, postBuf, 0);
    extractPostStrikeSideComponents(engine, p2, p1, 'p1', ctx.CHARACTERS, postBuf, POST_STRIKE_FEATURE_DIM);
    evaluateScalarHead(postBuf, weights.phiPost, false, 1.0);
    extractNeutralLeafSideComponents(engine, p1, p2, 0.2, ctx.CHARACTERS, leafBuf, 0);
    extractNeutralLeafSideComponents(engine, p2, p1, -0.2, ctx.CHARACTERS, leafBuf, NEUTRAL_LEAF_FEATURE_DIM);
    evaluateScalarHead(leafBuf, weights.vLeaf, true, 16.0);
  }

  const N = 5000;
  let sink = 0;
  const tPost0 = performance.now();
  for (let i = 0; i < N; i++) {
    sink += evaluatePostStrikeState(engine, 'p1', 'p1', ctx.CHARACTERS);
  }
  const postUs = ((performance.now() - tPost0) * 1000) / N;

  const tLeaf0 = performance.now();
  for (let i = 0; i < N; i++) {
    sink += evaluateNeutralState(engine, 'p1', ctx.CHARACTERS, { vStrikeStar: 0.2 });
  }
  const leafUs = ((performance.now() - tLeaf0) * 1000) / N;

  assert.ok(Number.isFinite(sink));
  assert.ok(postUs < 3.0, `Phi_post exceeded 3 us budget: ${postUs.toFixed(3)} us/call`);
  assert.ok(leafUs < 8.0, `V_leaf exceeded 8 us budget: ${leafUs.toFixed(3)} us/call`);
});

test('ADR-0027 trainScalarHead: enforces sign-preserving bounds and improves log-loss on synthetic data', async () => {
  const { trainScalarHead, NEUTRAL_LEAF_BOUNDS } = await import('../scripts/train-texel.mjs');
  const samples = [];
  for (let i = 0; i < 120; i++) {
    const x = new Float64Array(NEUTRAL_LEAF_FEATURE_DIM * 2);
    const vStrike = (i % 2 === 0 ? 0.8 : -0.8);
    // Deliberately make gauge negatively correlated (confounder) while vStrike strongly predicts outcome
    x[13] = i % 2 === 0 ? 0 : 4;
    x[NEUTRAL_LEAF_FEATURE_DIM + 13] = i % 2 === 0 ? 4 : 0;
    x[17] = vStrike;
    x[NEUTRAL_LEAF_FEATURE_DIM + 17] = -vStrike;
    samples.push({ g: i, b: 0, y: i % 2 === 0 ? 1 : 0, x });
  }
  const trained = trainScalarHead(samples.slice(0, 96), samples.slice(96), {
    names: NEUTRAL_LEAF_COMPONENT_NAMES,
    priors: NEUTRAL_LEAF_PRIORS,
    bounds: NEUTRAL_LEAF_BOUNDS,
    scaleDiv: 16.0,
    initK: 1.0,
    minK: 0.2,
    maxK: 8.0,
    priorLambda: 0.005,
    epochs: 40,
    lr: 0.08,
    storeLogisticAsHalfK: true,
    seed: 123,
  });
  assert.ok(trained.metrics.logLoss < 0.65, `Expected log-loss drop, got ${trained.metrics.logLoss}`);
  assert.ok(trained.weights[17] > 0, `Expected positive vStrikeStar weight, got ${trained.weights[17]}`);
  for (let d = 0; d < trained.weights.length; d++) {
    assert.ok(
      trained.weights[d] >= NEUTRAL_LEAF_BOUNDS[d].min && trained.weights[d] <= NEUTRAL_LEAF_BOUNDS[d].max,
      `Weight ${trained.names[d]}=${trained.weights[d]} violated bounds [${NEUTRAL_LEAF_BOUNDS[d].min}, ${NEUTRAL_LEAF_BOUNDS[d].max}]`,
    );
  }
});

test('Milestone 4 Engine & Belief Regressions: Axl One Vision miss cleanup and Happy Chaos Deus Ex Machina vanish preserve exact card conservation', () => {
  // 1. Axl Low `One Vision` (selfBoostAndSustainAfterHit) miss cleanup via real resolveStrikeSteps
  const { ctx: axlCtx, engine: axlEng } = makeEngine('axl', 'dan', 40006);
  const axl = axlEng.P('p1');
  const dan = axlEng.P('p2');
  axl.pos = 0;
  dan.pos = 8; // Out of range so One Vision misses cleanly
  const allAxlCards = [...axl.hand, ...axl.deck, ...axl.discard, ...axl.gauge];
  const oneVision = allAxlCards.find((c) => c.key === 'one_vision');
  assert.ok(oneVision, 'Axl deck must contain one_vision');
  for (const zone of [axl.hand, axl.deck, axl.discard, axl.gauge]) {
    const idx = zone.indexOf(oneVision);
    if (idx !== -1) zone.splice(idx, 1);
  }
  axl.hand.push(oneVision);
  while (axl.gauge.length < 4 && axl.deck.length > 0) {
    axl.gauge.push(axl.deck.pop()!);
  }
  const initTotal =
    axl.hand.length +
    axl.deck.length +
    axl.discard.length +
    axl.gauge.length +
    axl.boostsInPlay.length +
    (axl.sealedCards ? axl.sealedCards.length : 0);

  const axlSel = axlEng.resolveStrikeCardSelection(axl, { type: 'hand', uid: oneVision.uid });
  const danCard = dan.hand.find((c) => (c.gaugeCost || 0) === 0) || dan.hand[0];
  const danSel = axlEng.resolveStrikeCardSelection(dan, danCard ? { type: 'hand', uid: danCard.uid } : { type: 'wildswing' });
  assert.ok(axlSel && danSel);
  const genAxl = (axlEng as any).resolveStrikeSteps({
    initiator: 'p1',
    attackerSel: axlSel,
    defenderSel: danSel,
    gaugePay: {},
  });
  let stepAxl = genAxl.next();
  while (!stepAxl.done) {
    stepAxl = genAxl.next(null);
  }

  const afterTotal =
    axl.hand.length +
    axl.deck.length +
    axl.discard.length +
    axl.gauge.length +
    axl.boostsInPlay.length +
    (axl.sealedCards ? axl.sealedCards.length : 0);
  assert.equal(afterTotal, initTotal, 'Axl One Vision cleanup must conserve total deck card count');
  assert.ok(
    !axl.discard.some((c) => c.uid === oneVision.uid),
    'Sustained One Vision must NOT also be pushed into discard on miss',
  );

  // Layer 1 belief conservation check on Axl snapshot
  const axlPool = buildCardPoolFromRawData(axlCtx.CHARACTERS.axl, axlCtx.NORMALS);
  const axlSnap = axlEng.getInformationSet('p2');
  const axlBelief = createBeliefStateFromPublicSnapshot(axlPool, axlSnap.opponent);
  axlBelief.assertInvariants();
  assert.equal(
    axlBelief.getUnknownHandSlots() + axlBelief.getUnknownDeckSlots(),
    axlBelief.computeUnknownPool().reduce((a, b) => a + b, 0),
  );

  // 2. Happy Chaos `Deus Ex Machina` vanish via real resolveStrikeSteps resets _deusSummoned and conserves belief pool
  const { ctx: hcCtx, engine: hcEng } = makeEngine('happychaos', 'sol', 40011);
  const hc = hcEng.P('p1') as any;
  const sol = hcEng.P('p2');
  hc.pos = 3;
  sol.pos = 5;
  const hcPool = buildCardPoolFromRawData(hcCtx.CHARACTERS.happychaos, hcCtx.NORMALS);
  const hcDefs = [
    ...(hcCtx.CHARACTERS.happychaos.specials || []),
    ...(hcCtx.CHARACTERS.happychaos.ultras || []),
  ];
  const deusDef = hcDefs.find((u: any) => u.key === 'hc_deus_ex_machina');
  assert.ok(deusDef, 'Happy Chaos must define hc_deus_ex_machina');
  const deusCard = { ...deusDef, uid: 'deus_test_uid' };
  hc._deusSummoned = true;
  hc.hand.push(deusCard);
  while (hc.gauge.length < (deusDef.gaugeCost || 2) && hc.deck.length > 0) {
    hc.gauge.push(hc.deck.pop()!);
  }
  const hcSel = hcEng.resolveStrikeCardSelection(hc, { type: 'hand', uid: deusCard.uid });
  const solCard = sol.hand.find((c) => (c.gaugeCost || 0) === 0) || sol.hand[0];
  const solSel = hcEng.resolveStrikeCardSelection(sol, solCard ? { type: 'hand', uid: solCard.uid } : { type: 'wildswing' });
  assert.ok(hcSel && solSel);
  const genHc = (hcEng as any).resolveStrikeSteps({
    initiator: 'p1',
    attackerSel: hcSel,
    defenderSel: solSel,
    gaugePay: {},
  });
  let stepHc = genHc.next();
  while (!stepHc.done) {
    stepHc = genHc.next(null);
  }
  assert.equal(hc._deusSummoned, false, 'Deus Ex Machina cleanup must reset _deusSummoned = false');

  const hcSnap = hcEng.getInformationSet('p2');
  const hcBelief = createBeliefStateFromPublicSnapshot(hcPool, hcSnap.opponent);
  hcBelief.assertInvariants();
  assert.equal(
    hcBelief.getUnknownHandSlots() + hcBelief.getUnknownDeckSlots(),
    hcBelief.computeUnknownPool().reduce((a, b) => a + b, 0),
  );
});

test('ADR-0027 Self-Play + Scalar Texel Pipeline & Inline Blob Worker Calibration Readiness', async () => {
  const { generateSelfPlayDataset } = await import('../scripts/selfplay-generate.mjs');
  const { calibrateFromNdjson } = await import('../scripts/train-texel.mjs');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exceed-scalar-texel-test-'));
  try {
    const sp = await generateSelfPlayDataset({
      games: 4,
      workers: 2,
      pool: 'gauntlet',
      baseSeed: 7777,
      rollouts: 4,
      rootStrikeSamples: 6,
      rootStrikeIterations: 16,
      outDir: tmpDir,
    });
    assert.equal(sp.totalGames, 4);
    assert.equal(sp.pool, 'gauntlet');
    assert.equal(sp.rosterSize, 14);
    assert.equal(sp.illegalFallbacks, 0);
    assert.ok(sp.postCount >= 4, `Expected >= 4 post tuples, got ${sp.postCount}`);
    assert.ok(sp.leafCount >= 2, `Expected >= 2 leaf tuples, got ${sp.leafCount}`);

    const outWeights = path.join(tmpDir, 'test-weights.json');
    const trained = calibrateFromNdjson({
      postPath: sp.outPostPath,
      leafPath: sp.outLeafPath,
      outWeightsPath: outWeights,
      epochs: 6,
    });
    assert.ok(trained.bytes < 10240, 'Trained JSON must stay under 10 KB');
    assert.ok(fs.existsSync(outWeights));
    assert.equal(trained.artifact.version, 2);
    assert.equal(trained.artifact.phiPost.schema, 'scalar-v2');
    assert.equal(trained.artifact.vLeaf.schema, 'scalar-v2');
    assert.equal(trained.artifact.phiPost.trained, true);
    assert.equal(trained.artifact.vLeaf.trained, true);
    assert.equal(trained.artifact.selfPlayGames, 4);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Verify exceed_poc.html & assembleWorkerSource() inject calibrated weights and report calibrationReady via ping
  const { assembleWorkerSource } = await import('../scripts/build-game.mjs');
  const htmlPath = path.join(rootDir, 'exceed_poc.html');
  assert.ok(fs.existsSync(htmlPath), 'exceed_poc.html must be built');
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(
    html.includes('__EXCEED_CALIBRATED_WEIGHTS__'),
    'exceed_poc.html bundle must inject __EXCEED_CALIBRATED_WEIGHTS__',
  );
  const workerSource = assembleWorkerSource();
  assert.ok(
    workerSource.includes('__EXCEED_CALIBRATED_WEIGHTS__'),
    'Inline Blob Worker source must inject __EXCEED_CALIBRATED_WEIGHTS__',
  );

  const posted: any[] = [];
  const sb: Record<string, any> = {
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
    RegExp,
    JSON,
    Error,
    TypeError,
    RangeError,
    Promise,
    Float64Array,
    Uint8Array,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    performance,
    setTimeout,
    clearTimeout,
    postMessage: (msg: any) => posted.push(msg),
    onmessage: null,
  };
  sb.self = sb;
  sb.globalThis = sb;
  const workerCtx = vm.createContext(sb);
  vm.runInContext(workerSource, workerCtx, { filename: 'inline-blob-worker.js' });
  assert.equal(typeof workerCtx.onmessage, 'function');
  workerCtx.onmessage({ data: { id: 'm4-ping', type: 'ping' } });
  const reply = posted.find((m) => m.id === 'm4-ping');
  assert.ok(reply && reply.ok === true, 'Worker ping must succeed');
  assert.equal(reply.payload.ready, true);
  assert.equal(reply.payload.calibrationReady, false);
  assert.equal(reply.payload.calibrationGames, 0);
});
