import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { assembleWorkerSource, compileModernAiBundle } from '../scripts/build-game.mjs';
import {
  DIFFICULTY_TIER_CONFIGS,
  advisePosition,
  chooseModernMulliganKeys,
  createModernAiPolicy,
  enumerateCanonicalNeutralMacros,
  evaluateNeutralState,
  isSuicidalNeutralAction,
  planNeutralTurn,
  resolveCharacterPersona,
  scoreNeutralActionQuick,
  selectBestOverdriveOption,
  selectCanonicalForce,
} from '../src/ai/layer3/index.ts';
import { canCardReachAtDist, computeDiminishingBoostSum, scoreContinuousBoostCard } from '../src/ai/calibration/features.ts';
import { createModernWorkerHandler } from '../src/ai/worker/index.ts';
import type { EngineGlobals, InformationSetSnapshot, WorkerResponse } from '../src/ai/worker/protocol.ts';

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
    { filename: 'layer3-headless-engine.js' },
  );
  return {
    CHARACTERS: ctx.CHARACTERS as Record<string, any>,
    NORMALS: ctx.NORMALS as any[],
    GG_NORMALS: ctx.GG_NORMALS as any[] | undefined,
    Engine: ctx.Engine as any,
  };
}

function makeEngine(globals: ReturnType<typeof loadHeadlessGlobals>, p1Char: string, p2Char: string, seed = 42) {
  const rng = globals.Engine.createRng(seed);
  const e = new globals.Engine(p1Char, p2Char, { seed, rng, silent: true });
  e.draw(e.P('p1'), 5);
  e.draw(e.P('p2'), 6);
  return e;
}

/** Moves specific card keys from deck/hand cleanly into player's hand while conserving full 30-card deck invariants. */
function setExactHandKeys(e: any, pid: 'p1' | 'p2', targetKeys: string[]) {
  const p = e.P(pid);
  // Put current hand back into deck first
  while (p.hand.length > 0) p.deck.push(p.hand.pop());
  for (const key of targetKeys) {
    const idx = p.deck.findIndex((c: any) => c.key === key);
    assert.ok(idx !== -1, `Expected card "${key}" in ${pid} deck`);
    p.hand.push(p.deck.splice(idx, 1)[0]);
  }
}

test('Milestone 3 ForcePruner: 2-Force Ultra pitching, EX pair preservation, overspend penalty, and <= 16 canonical macros', () => {
  const globals = loadHeadlessGlobals();
  const e = makeEngine(globals, 'ryu', 'ken', 101);
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  p1.pos = 3;
  p2.pos = 5; // Range 2
  setExactHandKeys(e, 'p1', ['focus', 'focus', 'cross', 'metsu_hadoken', 'spike']);

  // 1. Need 1 Force at Range 2: must NOT break 2x Focus EX pair and must NOT waste 2-Force Ultra when 1-Force Spike/Cross exists
  const plan1 = selectCanonicalForce(e, p1, p2, 1, {
    targetDist: 2,
    charDef: globals.CHARACTERS.ryu,
  });
  assert.ok(plan1, 'should find 1-Force payment');
  assert.equal(plan1.totalForce, 1, 'should prefer exact 1-Force payment over overspending 2-Force Ultra');
  assert.notEqual(plan1.forceCardKeys[0].key, 'focus', 'must preserve 2x Focus EX pair');

  // 2. Need 2 Force at Range 2 with 0 Gauge (Metsu Hadoken unaffordable): should pitch single 2-Force Ultra!
  const plan2 = selectCanonicalForce(e, p1, p2, 2, {
    targetDist: 2,
    charDef: globals.CHARACTERS.ryu,
  });
  assert.ok(plan2, 'should find 2-Force payment');
  assert.equal(plan2.forceCardKeys.length, 1, 'should pitch 1 single 2-Force unaffordable Ultra');
  assert.equal(plan2.forceCardKeys[0].key, 'metsu_hadoken');
  assert.equal(plan2.totalForce, 2);

  // 3. Canonical neutral macro enumeration caps <= 18 (with modal Boost branching) and binds forceCardKeys + targetSpace
  const macros = enumerateCanonicalNeutralMacros(e, 'p1', globals);
  assert.ok(macros.length >= 4 && macros.length <= 18, `expected 4..18 macros, got ${macros.length}`);
  assert.ok(macros.some((m) => m.payload.type === 'strike'));
  const moveMacros = macros.filter((m) => m.payload.type === 'move');
  assert.ok(moveMacros.length > 0);
  for (const mm of moveMacros) {
    assert.equal(typeof mm.payload.targetSpace, 'number');
    assert.ok(Array.isArray(mm.payload.forceCardKeys) && mm.payload.forceCardKeys.length > 0);
  }
});

test('Milestone 3 NeutralEvaluator H_neutral(s): strict zero-sum antisymmetry, Cycle-1 fatigue cliff, Vega edge bonus, and survival filter', () => {
  const globals = loadHeadlessGlobals();
  const e = makeEngine(globals, 'ryu', 'ken', 202);
  const h1 = evaluateNeutralState(e, 'p1', globals.CHARACTERS);
  const h2 = evaluateNeutralState(e, 'p2', globals.CHARACTERS);
  assert.ok(Math.abs(h1 + h2) < 1e-12, `H_neutral must be strictly antisymmetric (h1=${h1}, h2=${h2})`);
  assert.ok(h1 >= -1 && h1 <= 1);

  // Cycle-1 deck fatigue cliff: deck=2 much worse than deck=6 when reshuffleUsed=true
  const eSafe = e.cloneForSearch({ seed: 1 });
  eSafe.P('p1').reshuffleUsed = true;
  while (eSafe.P('p1').deck.length > 6) eSafe.P('p1').discard.push(eSafe.P('p1').deck.pop());

  const eDanger = e.cloneForSearch({ seed: 1 });
  eDanger.P('p1').reshuffleUsed = true;
  while (eDanger.P('p1').deck.length > 2) eDanger.P('p1').discard.push(eDanger.P('p1').deck.pop());

  const vSafe = evaluateNeutralState(eSafe, 'p1', globals.CHARACTERS);
  const vDanger = evaluateNeutralState(eDanger, 'p1', globals.CHARACTERS);
  assert.ok(vDanger < vSafe - 0.1, `Cycle-1 deck=2 (${vDanger}) must score well below deck=6 (${vSafe})`);

  // Survival filter blocks self-mill Prepare at reshuffleUsed && deck <= 2
  const prepMacro = { actionId: 'prepare', label: 'Prepare', payload: { type: 'prepare' as const }, forceCost: 0 };
  assert.equal(isSuicidalNeutralAction(eDanger, 'p1', prepMacro, globals), true);
  assert.equal(isSuicidalNeutralAction(eSafe, 'p1', prepMacro, globals), false);

  // Vega edge bonus vs non-edge fighter corner penalty
  const eVegaEdge = makeEngine(globals, 'vega', 'ryu', 303);
  eVegaEdge.P('p1').pos = 0;
  eVegaEdge.P('p2').pos = 3;
  const eVegaMid = eVegaEdge.cloneForSearch({ seed: 2 });
  eVegaMid.P('p1').pos = 1;
  eVegaMid.P('p2').pos = 4;
  assert.ok(
    evaluateNeutralState(eVegaEdge, 'p1', globals.CHARACTERS) > evaluateNeutralState(eVegaMid, 'p1', globals.CHARACTERS),
    'Vega should value edge space 0 over space 1 at identical Range 3',
  );
});

test('Milestone 3 Strategic Validation Suite (3 scenarios from Layer 3 spec §6): Initiative discipline, EX Focus preservation, and Corner Escape vs Fatigue', () => {
  const globals = loadHeadlessGlobals();

  // Scenario 1: Initiative & Threat-Range Discipline (Range 3 Ryu vs Ken)
  const e1 = makeEngine(globals, 'ryu', 'ken', 401);
  e1.P('p1').pos = 2; // Space 3 (1-indexed)
  e1.P('p2').pos = 5; // Space 6 (Range 3)
  e1.P('p1').life = 20;
  e1.P('p2').life = 20;
  setExactHandKeys(e1, 'p1', ['grasp', 'shoryuken_ryu', 'cross', 'sweep', 'spike']);
  const ryuMacros = enumerateCanonicalNeutralMacros(e1, 'p1', globals);
  assert.equal(
    ryuMacros.some((m) => m.payload.type === 'move' && m.forceCost === 1 && m.payload.steps === 1),
    false,
    'Ryu must not emit strictly-dominated 1F Move 1 when 0F Action: Move 1 is legal',
  );
  const plan1 = planNeutralTurn(e1.getInformationSet('p1'), globals, { tier: 'champion', rollouts: 80, seed: 401 });
  assert.equal(plan1.silentClean, true);
  // Must NOT blindly walk into Ken's Range 2 optimal band and pass turn
  const naiveMoveIntoRange2 = plan1.chosenAction.type === 'move' && plan1.chosenAction.targetSpace === 3;
  assert.equal(naiveMoveIntoRange2, false, `Should not blindly walk into Range 2 and pass (chose ${plan1.chosenMacro.label})`);

  // Scenario 2: EX Pair Preservation vs Tempo Boost (Range 2 with 2x Focus + Boost)
  const e2 = makeEngine(globals, 'ryu', 'ken', 402);
  e2.P('p1').pos = 3;
  e2.P('p2').pos = 5; // Range 2
  e2.P('p1').life = 18;
  e2.P('p2').life = 18;
  setExactHandKeys(e2, 'p1', ['focus', 'focus', 'metsu_hadoken']);
  e2.P('p1').gauge.push(e2.P('p1').deck.pop());
  const plan2 = planNeutralTurn(e2.getInformationSet('p1'), globals, { tier: 'champion', rollouts: 80, seed: 402 });
  assert.equal(plan2.silentClean, true);
  assert.notEqual(
    plan2.chosenAction.type === 'boost' &&
      Array.isArray(plan2.chosenAction.forceCardKeys) &&
      plan2.chosenAction.forceCardKeys.some((k) => (typeof k === 'string' ? k : k.key) === 'focus'),
    true,
    'Should not break live EX Focus pair to play a 1-Force boost at Range 2',
  );

  // Scenario 3: Corner Escape vs Deck Fatigue (Space 0, Cycle 1, deck=5, unaffordable 2-Force Ultra)
  const e3 = makeEngine(globals, 'ryu', 'ken', 403);
  e3.P('p1').pos = 0; // Cornered at Space 1 (0-indexed 0)
  e3.P('p2').pos = 1; // Opponent at Space 2 (Range 1)
  e3.P('p1').life = 14;
  e3.P('p2').life = 14;
  e3.P('p1').reshuffleUsed = true;
  setExactHandKeys(e3, 'p1', ['hadoken_ryu', 'spike', 'metsu_hadoken', 'block', 'sweep']);
  while (e3.P('p1').deck.length > 5) e3.P('p1').discard.push(e3.P('p1').deck.pop());
  const plan3 = planNeutralTurn(e3.getInformationSet('p1'), globals, { tier: 'champion', rollouts: 80, seed: 403 });
  assert.equal(plan3.silentClean, true);
  assert.notEqual(plan3.chosenAction.type, 'changecards', 'Must reject suicidal Change Cards in Cycle 1 at deck=5');
  assert.notEqual(plan3.chosenAction.type, 'prepare', 'Must reject passive Prepare while cornered in Cycle 1 at deck=5');
});

test('Milestone 3 Difficulty Ladder, Strict Determinism, Information-Set Isolation & Trainer Cancellation', () => {
  const globals = loadHeadlessGlobals();
  const e = makeEngine(globals, 'ryu', 'ken', 505);
  e.P('p1').pos = 3;
  e.P('p2').pos = 5;
  const infoA = e.getInformationSet('p1');

  // Verify tier rollout counts strictly match ADR-0014 specs
  assert.equal(DIFFICULTY_TIER_CONFIGS.student.rollouts, 24);
  assert.equal(DIFFICULTY_TIER_CONFIGS.warrior.rollouts, 100);
  assert.equal(DIFFICULTY_TIER_CONFIGS.champion.rollouts, 250);
  assert.equal(DIFFICULTY_TIER_CONFIGS.champion.softmaxTau, 0);
  assert.equal(DIFFICULTY_TIER_CONFIGS.warrior.softmaxTau, 0);
  assert.equal(DIFFICULTY_TIER_CONFIGS.student.softmaxTau, 0);
  assert.ok(DIFFICULTY_TIER_CONFIGS.student.personaWeight > DIFFICULTY_TIER_CONFIGS.warrior.personaWeight);
  assert.equal(DIFFICULTY_TIER_CONFIGS.champion.personaWeight, 0);

  // Strict determinism across identical seeds
  const r1 = planNeutralTurn(infoA, globals, { tier: 'student', seed: 999 });
  const r2 = planNeutralTurn(infoA, globals, { tier: 'student', seed: 999 });
  assert.equal(r1.rolloutsCompleted, 24);
  assert.equal(r1.chosenMacro.actionId, r2.chosenMacro.actionId);
  assert.equal(r1.value, r2.value);

  // Information-Set Isolation: swap opponent's hidden hand & deck in source Engine while keeping public snapshot identical
  const eSwapped = e.cloneForSearch({ seed: 505 });
  const opp = eSwapped.P('p2');
  const tmp = opp.hand[0];
  opp.hand[0] = opp.deck[0];
  opp.deck[0] = tmp;
  const infoB = eSwapped.getInformationSet('p1');
  const advA = advisePosition(infoA, globals, { mode: 'awaiting_action', rollouts: 24 });
  const advB = advisePosition(infoB, globals, { mode: 'awaiting_action', rollouts: 24 });
  assert.equal(advA.headline, advB.headline, 'Trainer advice must be 100% invariant to opponent hidden hand swaps');
  assert.equal(advA.winEstimate, advB.winEstimate);

  // Trainer cancellation preemption
  let ticks = 0;
  const cancelledAdv = advisePosition(infoA, globals, {
    mode: 'awaiting_action',
    rollouts: 100,
    isCancelled: () => ++ticks >= 2,
  });
  assert.equal(cancelledAdv.cancelled, true);
  assert.ok((cancelledAdv.neutralPlan?.rolloutsCompleted || 0) < 100);

  // Trainer Strike + Post-Strike Review + Mulligan + Mid-Strike modes
  const strikeAdv = advisePosition(infoA, globals, { mode: 'strike_select', isInitiator: true });
  assert.equal(strikeAdv.source, 'modern_worker');
  assert.equal(strikeAdv.tier, 'champion');
  assert.ok(strikeAdv.alternatives.length > 0);
  assert.ok(strikeAdv.exec && strikeAdv.exec.kind === 'strike');

  const bestId = strikeAdv.strikeEquilibrium!.entries.slice().sort((a, b) => b.expectedValue - a.expectedValue)[0].action.id;
  const review = advisePosition(infoA, globals, {
    mode: 'post_strike_review',
    isInitiator: true,
    humanPlayedActionId: bestId,
  });
  assert.ok(review.postStrikeReview);
  assert.equal(review.postStrikeReview.grade, 'Optimal');

  const mullAdv = advisePosition(infoA, globals, { mode: 'mulligan_select' });
  assert.equal(mullAdv.exec?.kind, 'mulligan');
  assert.ok(Array.isArray(chooseModernMulliganKeys(e.P('p1').hand, globals.CHARACTERS.ryu, globals.CHARACTERS.ken)));

  const midAdv = advisePosition(infoA, globals, {
    mode: 'mid_strike_choice',
    midStrikeRequest: { type: 'block_force', maxForce: 2, armorPerForce: 2, incomingPow: 6, currentArm: 2, currentGrd: 2 },
  });
  assert.equal(midAdv.exec?.kind, 'mid_strike');
});

test('Milestone 3 Full Headless Match Policy & Inline Blob Web Worker Parity', () => {
  const globals = loadHeadlessGlobals();

  // 1. Run complete headless matches using Modern Policy on Quadrant I/III & core fighters with 0 illegal fallbacks
  for (const [f1, f2, seed] of [
    ['ryu', 'ken', 701],
    ['zato1', 'sol', 702],
    ['vega', 'anji', 703],
  ] as const) {
    const p1Pol = createModernAiPolicy('student', globals, { seed, rollouts: 16, rootStrikeSamples: 12 });
    const p2Pol = createModernAiPolicy('student', globals, { seed: seed + 50, rollouts: 16, rootStrikeSamples: 12 });
    const res = globals.Engine.runHeadlessMatch(f1, f2, {
      seed,
      maxTurns: 40,
      p1Policy: p1Pol,
      p2Policy: p2Pol,
    });
    assert.equal(res.illegalFallbacks, 0, `${f1} vs ${f2} must execute with 0 illegal fallbacks`);
    assert.ok(res.turns > 0);
  }

  // 2. Verify inline Blob Web Worker bundle executes ping (layer3Ready: true), plan_neutral, and advise bit-identically
  const compiledBundle = compileModernAiBundle();
  const workerSource = assembleWorkerSource(compiledBundle);
  const posted: WorkerResponse[] = [];
  const workerCtx: Record<string, unknown> = {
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
    postMessage: (msg: WorkerResponse) => posted.push(msg),
    onmessage: null,
  };
  workerCtx.globalThis = workerCtx;
  workerCtx.self = workerCtx;
  vm.createContext(workerCtx);
  vm.runInContext(workerSource, workerCtx, { filename: 'inline-blob-worker-m3.js' });

  const onmessage = workerCtx.onmessage as ((ev: { data: any }) => void) | null;
  assert.equal(typeof onmessage, 'function');

  // ping -> layer3Ready: true
  onmessage!({ data: { id: 1, type: 'ping' } });
  const pingResp = posted.pop()!;
  assert.equal(pingResp.ok, true);
  if (pingResp.ok && pingResp.type === 'ping') {
    assert.equal(pingResp.payload.layer1Ready, true);
    assert.equal(pingResp.payload.layer2Ready, true);
    assert.equal(pingResp.payload.layer3Ready, true);
  }

  // plan_neutral bit-identical parity between VM Worker and direct Node TS handler
  const e = makeEngine(globals, 'sol', 'ky', 808);
  e.P('p1').pos = 3;
  e.P('p2').pos = 5;
  const infoSet: InformationSetSnapshot = e.getInformationSet('p1');
  const directHandler = createModernWorkerHandler(globals);

  const planReq = { id: 2, type: 'plan_neutral' as const, infoSet, options: { tier: 'student' as const, seed: 808 } };
  const directPlan = directHandler.handleRequest(planReq);
  onmessage!({ data: planReq });
  const workerPlan = posted.pop()!;
  assert.equal(directPlan.ok, true);
  assert.equal(workerPlan.ok, true);
  if (directPlan.ok && directPlan.type === 'plan_neutral' && workerPlan.ok && workerPlan.type === 'plan_neutral') {
    assert.equal(workerPlan.payload.chosenMacro.actionId, directPlan.payload.chosenMacro.actionId);
    assert.equal(workerPlan.payload.value, directPlan.payload.value);
    assert.equal(workerPlan.payload.silentClean, true);
  }

  // advise bit-identical parity
  const advReq = { id: 3, type: 'advise' as const, infoSet, options: { mode: 'awaiting_action' as const, rollouts: 24, seed: 808 } };
  const directAdv = directHandler.handleRequest(advReq);
  onmessage!({ data: advReq });
  const workerAdv = posted.pop()!;
  assert.equal(directAdv.ok, true);
  assert.equal(workerAdv.ok, true);
  if (directAdv.ok && directAdv.type === 'advise' && workerAdv.ok && workerAdv.type === 'advise') {
    assert.equal(workerAdv.payload.headline, directAdv.payload.headline);
    assert.equal(workerAdv.payload.winEstimate, directAdv.payload.winEstimate);
  }
});

test('ADR-0015 Layer 3: Character Persona resolution, zero Softmax/RNR, modal Boost branching, and new Worker endpoints', () => {
  const globals = loadHeadlessGlobals();

  // 1. Difficulty tiers have zero artificial Softmax randomness and zero RNR exploitability hack
  assert.equal(DIFFICULTY_TIER_CONFIGS.student.softmaxTau, 0);
  assert.equal(DIFFICULTY_TIER_CONFIGS.warrior.softmaxTau, 0);
  assert.equal(DIFFICULTY_TIER_CONFIGS.champion.softmaxTau, 0);
  assert.equal(DIFFICULTY_TIER_CONFIGS.champion.rnrLambda, 0);
  assert.ok(DIFFICULTY_TIER_CONFIGS.student.personaWeight > DIFFICULTY_TIER_CONFIGS.warrior.personaWeight);
  assert.equal(DIFFICULTY_TIER_CONFIGS.champion.personaWeight, 0);

  // 2. Character Persona resolves both explicit blocks and kit-derived fallbacks
  const ryuP = resolveCharacterPersona(globals.CHARACTERS.ryu);
  assert.equal(ryuP.style, 'footsies');
  assert.ok(ryuP.signatureKeys.includes('hadoken_ryu'));
  const zangiefP = resolveCharacterPersona(globals.CHARACTERS.zangief);
  assert.equal(zangiefP.style, 'grappler');
  const faustP = resolveCharacterPersona(globals.CHARACTERS.faust);
  assert.ok(faustP.preferredRanges[0] >= 1 && faustP.preferredRanges[1] <= 8);

  // 3. Modal Boost branching: gg_cross emits both :pull and :push macros
  const eGg = makeEngine(globals, 'sol', 'ky', 920);
  setExactHandKeys(eGg, 'p1', ['gg_cross', 'gg_focus', 'gg_sweep', 'gg_grasp', 'gg_dust']);
  const macros = enumerateCanonicalNeutralMacros(eGg, 'p1', globals);
  assert.ok(macros.some((m) => m.actionId === 'boost:gg_cross:pull'), 'must branch pull variant');
  assert.ok(macros.some((m) => m.actionId === 'boost:gg_cross:push'), 'must branch push variant');

  // 4. Worker endpoints for live Enemy CPU (choose_mulligan, choose_overdrive, resolve_strike_yield, choose_discard_to_max_hand)
  const handler = createModernWorkerHandler(globals);
  const infoSet = eGg.getInformationSet('p1');
  const mullRes = handler.handleRequest({ id: 10, type: 'choose_mulligan', infoSet });
  assert.equal(mullRes.ok, true);
  if (mullRes.ok && mullRes.type === 'choose_mulligan') {
    assert.ok(Array.isArray(mullRes.payload.cardKeys));
  }
  const odRes = handler.handleRequest({
    id: 11,
    type: 'choose_overdrive',
    infoSet,
    options: [
      { key: 'draw', label: 'Draw 1' },
      { key: 'heal', label: 'Heal 1' },
    ],
  });
  assert.equal(odRes.ok, true);
  const yieldRes = handler.handleRequest({
    id: 12,
    type: 'resolve_strike_yield',
    infoSet,
    request: { type: 'grasp_move', playerId: 'p1', min: 1, max: 2 },
  });
  assert.equal(yieldRes.ok, true);
  const discRes = handler.handleRequest({ id: 13, type: 'choose_discard_to_max_hand', infoSet });
  assert.equal(discRes.ok, true);
});

test('Balance Gauntlet AI fixes: Chun-Li mayRetreatAfterBoost branching, Cammy Dive Kick/pass-through reach, and Range-1 brawler threat', () => {
  const globals = loadHeadlessGlobals();

  // 1. Chun-Li branches both retreatAfterBoost=false and :retreat1 (including triggersStrike Boosts like kikoken)
  const eChun = makeEngine(globals, 'chunli', 'ryu', 930);
  eChun.P('p1').pos = 3;
  eChun.P('p2').pos = 4; // Range 1
  setExactHandKeys(eChun, 'p1', ['kikoken', 'lightning_legs', 'grasp', 'sweep', 'block']);
  const chunMacros = enumerateCanonicalNeutralMacros(eChun, 'p1', globals);
  assert.ok(chunMacros.some((m) => m.actionId === 'boost:kikoken'), 'Chun-Li has non-retreat kikoken boost');
  assert.ok(chunMacros.some((m) => m.actionId === 'boost:kikoken:retreat1'), 'Chun-Li has :retreat1 kikoken boost');
  const stayLeg = chunMacros.find((m) => m.actionId === 'boost:lightning_legs')!;
  const retLeg = chunMacros.find((m) => m.actionId === 'boost:lightning_legs:retreat1')!;
  assert.ok(stayLeg && retLeg);
  // Against Potemkin (oppBand.optimalMax = 3), retreating from Range 3 -> 4 escapes optimalMax
  const eChunPot = makeEngine(globals, 'chunli', 'potemkin', 930);
  eChunPot.P('p1').pos = 1;
  eChunPot.P('p2').pos = 4; // Range 3
  setExactHandKeys(eChunPot, 'p1', ['kikoken', 'lightning_legs', 'grasp', 'sweep', 'block']);
  const potMacros = enumerateCanonicalNeutralMacros(eChunPot, 'p1', globals);
  const stayLegPot = potMacros.find((m) => m.actionId === 'boost:lightning_legs')!;
  const retLegPot = potMacros.find((m) => m.actionId === 'boost:lightning_legs:retreat1')!;
  const stayScore = scoreNeutralActionQuick(eChunPot, 'p1', stayLegPot, globals);
  const retScore = scoreNeutralActionQuick(eChunPot, 'p1', retLegPot, globals);
  assert.ok(retScore > stayScore, `Chun-Li retreating from Range 3 -> 4 out of Potemkin optimalMax should score higher (${retScore} > ${stayScore})`);

  // 2. Cammy: active Dive Kick boost grants Normals Before: Advance 1, extending Grasp (Range 1) to Range 2
  const eCam = makeEngine(globals, 'cammy', 'ryu', 931);
  eCam.P('p1').pos = 2;
  eCam.P('p2').pos = 4; // Range 2
  setExactHandKeys(eCam, 'p1', ['grasp', 'dive_kick', 'sweep', 'block']);
  const graspCard = eCam.P('p1').hand.find((c: any) => c.key === 'grasp')!;
  const diveBoost = eCam.P('p1').hand.find((c: any) => c.key === 'dive_kick')!;
  assert.equal(canCardReachAtDist(graspCard, 2, eCam.P('p1'), eCam.P('p2'), globals.CHARACTERS.cammy), false);
  eCam.P('p1').boostsInPlay.push({ card: diveBoost, sustained: false });
  assert.equal(canCardReachAtDist(graspCard, 2, eCam.P('p1'), eCam.P('p2'), globals.CHARACTERS.cammy), true);

  // 3. Zangief Range-1 threat: moving into Range 1 and passing scores lower vs Zangief than vs Ryu
  // (Use Guile rather than Ryu, since Ryu's 0F Action: Move 1 dominates the 1F Move 1 macro.)
  const eZan = makeEngine(globals, 'guile', 'zangief', 932);
  eZan.P('p1').pos = 2;
  eZan.P('p2').pos = 4; // Range 2
  setExactHandKeys(eZan, 'p1', ['sonic_boom', 'sweep', 'focus', 'block']);
  const moveR1Zan = enumerateCanonicalNeutralMacros(eZan, 'p1', globals).find(
    (m) => m.payload.type === 'move' && m.payload.targetSpace === 3 && !m.payload.followUpStrike,
  )!;
  const eRyu = makeEngine(globals, 'guile', 'ryu', 932);
  eRyu.P('p1').pos = 2;
  eRyu.P('p2').pos = 4;
  setExactHandKeys(eRyu, 'p1', ['sonic_boom', 'sweep', 'focus', 'block']);
  const moveR1Ryu = enumerateCanonicalNeutralMacros(eRyu, 'p1', globals).find(
    (m) => m.payload.type === 'move' && m.payload.targetSpace === 3 && !m.payload.followUpStrike,
  )!;
  assert.ok(moveR1Zan && moveR1Ryu);
  assert.ok(
    scoreNeutralActionQuick(eZan, 'p1', moveR1Zan, globals) < scoreNeutralActionQuick(eRyu, 'p1', moveR1Ryu, globals),
    'Walking into Range 1 and passing must be penalized more against Zangief than Ryu',
  );
});

test('Match-replay AI refinements: relative follow-up Strike EV, no blind out-of-range Wild Swing, no passive boost stall, and smart Overdrive card pick', () => {
  const globals = loadHeadlessGlobals();

  // Fix 1: Exceeded Guile behind in life (8 vs 20) with in-range Sonic Boom at Range 3 MUST take Change Cards follow-up Strike;
  // ahead in life (25 vs 10) with 0 in-range attacks MUST decline.
  const eGuileBehind = makeEngine(globals, 'guile', 'ryu', 940);
  eGuileBehind.P('p1').exceeded = true;
  eGuileBehind.P('p1').life = 8;
  eGuileBehind.P('p2').life = 20;
  eGuileBehind.P('p1').pos = 1;
  eGuileBehind.P('p2').pos = 4; // Range 3
  setExactHandKeys(eGuileBehind, 'p1', ['sonic_boom', 'grasp', 'block']);
  const polGuile = createModernAiPolicy('champion', globals, { seed: 940, rollouts: 16, rootStrikeSamples: 12 });
  assert.equal(
    polGuile.wantsChangeCardsFollowupStrike(eGuileBehind, eGuileBehind.P('p1'), eGuileBehind.P('p2')),
    true,
    'Exceeded Guile behind in life with in-range Sonic Boom must take Change Cards follow-up Strike',
  );

  const eGuileAhead = makeEngine(globals, 'guile', 'ryu', 941);
  eGuileAhead.P('p1').exceeded = true;
  eGuileAhead.P('p1').life = 25;
  eGuileAhead.P('p2').life = 10;
  eGuileAhead.P('p1').pos = 0;
  eGuileAhead.P('p2').pos = 6; // Range 6 (out of range for all cards)
  setExactHandKeys(eGuileAhead, 'p1', ['grasp', 'sweep', 'block']);
  assert.equal(
    polGuile.wantsChangeCardsFollowupStrike(eGuileAhead, eGuileAhead.P('p1'), eGuileAhead.P('p2')),
    false,
    'Exceeded Guile ahead in life with 0 in-range cards must decline Change Cards follow-up Strike',
  );

  // Fix 2: Proactive strike is omitted at Range 4 when curFit === 0 (holding only Range 1-2 cards),
  // but kept when holding Hadoken (in range) or empty hand.
  const eRyuOor = makeEngine(globals, 'ryu', 'guile', 942);
  eRyuOor.P('p1').pos = 1;
  eRyuOor.P('p2').pos = 5; // Range 4
  setExactHandKeys(eRyuOor, 'p1', ['grasp', 'shoryuken_ryu', 'donkey_kick', 'block']);
  const oorMacros = enumerateCanonicalNeutralMacros(eRyuOor, 'p1', globals);
  assert.equal(oorMacros.some((m) => m.payload.type === 'strike'), false, 'No blind out-of-range Strike at Range 4 when curFit === 0');

  setExactHandKeys(eRyuOor, 'p1', ['hadoken_ryu', 'shoryuken_ryu', 'block']);
  const inRangeMacros = enumerateCanonicalNeutralMacros(eRyuOor, 'p1', globals);
  assert.equal(inRangeMacros.some((m) => m.payload.type === 'strike'), true, 'Keep Strike when Hadoken reaches at Range 4');

  // Fix 3: Out-of-range redundant passive continuous boost is pruned when boostsInPlay >= 1
  const eMayStall = makeEngine(globals, 'may', 'ryu', 943);
  eMayStall.P('p1').pos = 0;
  eMayStall.P('p2').pos = 6; // Range 6 (curFit === 0)
  setExactHandKeys(eMayStall, 'p1', ['may_totsugeki', 'may_overhead_kiss', 'gg_grasp']);
  const totsugekiCard = eMayStall.P('p1').hand.find((c: any) => c.key === 'may_totsugeki')!;
  eMayStall.P('p1').boostsInPlay.push({ card: totsugekiCard, sustained: false });
  const mayMacros = enumerateCanonicalNeutralMacros(eMayStall, 'p1', globals);
  assert.equal(
    mayMacros.some((m) => m.actionId === 'boost:may_totsugeki'),
    false,
    'Out-of-range redundant passive continuous boost must be pruned when already holding a boost in play',
  );

  // Fix 4: Hakumen selectBestOverdriveOption prefers in-range / EX-pair card over weak out-of-range card
  const eHak = makeEngine(globals, 'hakumen', 'ryu', 944);
  eHak.P('p1').pos = 2;
  eHak.P('p2').pos = 4; // Range 2
  setExactHandKeys(eHak, 'p1', ['haku_zantetsu', 'block']);
  const odWeak = eHak.P('p1').deck.find((c: any) => c.key === 'grasp')!; // Range 1 only, not in hand
  const odPair = eHak.P('p1').deck.find((c: any) => c.key === 'haku_zantetsu')!; // Completes EX pair & reaches Range 2
  eHak.P('p1').overdrive = [odWeak, odPair];
  const pickedOd = selectBestOverdriveOption(
    eHak,
    eHak.P('p1'),
    eHak.P('p2'),
    [
      { key: odWeak.uid, label: 'Return Grasp' },
      { key: odPair.uid, label: 'Return Zantetsu' },
    ],
    globals.CHARACTERS,
  );
  assert.equal(pickedOd, odPair.uid, 'Hakumen Overdrive must prefer EX-pair / in-range Zantetsu over out-of-range Grasp');
});

test('Neutral boost-stacking discipline: diminishing returns aggregate and in-range passive pruning', () => {
  const globals = loadHeadlessGlobals();
  const e = makeEngine(globals, 'may', 'ryu', 955);
  e.P('p1').pos = 3;
  e.P('p2').pos = 4; // Range 1 (curFit > 0)
  setExactHandKeys(e, 'p1', ['may_totsugeki', 'may_overhead_kiss', 'gg_grasp']);
  const totsugekiCard = e.P('p1').hand.find((c: any) => c.key === 'may_totsugeki')!;
  const kissCard = e.P('p1').hand.find((c: any) => c.key === 'may_overhead_kiss')!;

  const s1 = scoreContinuousBoostCard(totsugekiCard, 1);
  const s2 = scoreContinuousBoostCard(kissCard, 1);
  const top1 = Math.max(s1, s2);
  const top2 = Math.min(s1, s2);

  assert.equal(
    computeDiminishingBoostSum([{ card: totsugekiCard }], 1, false),
    s1,
    'Single continuous boost keeps full weight',
  );
  const nonArmory2 = computeDiminishingBoostSum([{ card: totsugekiCard }, { card: kissCard }], 1, false);
  const armory2 = computeDiminishingBoostSum([{ card: totsugekiCard }, { card: kissCard }], 1, true);
  assert.ok(Math.abs(nonArmory2 - (top1 + 0.35 * top2)) < 1e-9, 'Non-armory 2nd boost uses 0.35x marginal weight');
  assert.ok(Math.abs(armory2 - (top1 + 0.65 * top2)) < 1e-9, 'Armory 2nd boost uses 0.65x marginal weight');

  // In-range redundant passive continuous boost is pruned when boostsInPlay >= 1 while Strike remains
  e.P('p1').boostsInPlay.push({ card: totsugekiCard, sustained: false });
  const macros = enumerateCanonicalNeutralMacros(e, 'p1', globals, { includeCancelVariants: true });
  assert.equal(
    macros.some((m) => m.actionId === 'boost:may_totsugeki'),
    false,
    'In-range redundant passive continuous boost must be pruned when already holding a boost in play',
  );
  assert.equal(
    macros.some((m) => m.payload.type === 'strike'),
    true,
    'Strike must remain available when redundant passive continuous boost is pruned',
  );

  // Cancel variant remains available on cancelable continuous boosts when gauge >= 1
  const eAxlCancel = makeEngine(globals, 'axl', 'ryu', 956);
  eAxlCancel.P('p1').pos = 3;
  eAxlCancel.P('p2').pos = 4; // Range 1
  setExactHandKeys(eAxlCancel, 'p1', ['axl_bomber', 'gg_block']);
  const bomberCard = eAxlCancel.P('p1').hand.find((c: any) => c.key === 'axl_bomber')!;
  eAxlCancel.P('p1').boostsInPlay.push({ card: bomberCard, sustained: false });
  eAxlCancel.P('p1').gauge = [eAxlCancel.P('p1').deck.pop()!];
  eAxlCancel.P('p1').exceeded = true;
  const cancelMacros = enumerateCanonicalNeutralMacros(eAxlCancel, 'p1', globals, { includeCancelVariants: true });
  assert.equal(
    cancelMacros.some((m) => m.cardKey === 'axl_bomber' && !m.cancelPlan?.cancel),
    false,
    'In-range redundant passive continuous boost must be pruned when already holding a boost in play',
  );
  assert.equal(
    cancelMacros.some((m) => m.cardKey === 'axl_bomber' && m.cancelPlan?.cancel),
    true,
    'Cancel variant must remain available for cancelable continuous boost when gauge >= 1',
  );
});

