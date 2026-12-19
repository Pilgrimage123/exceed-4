import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { assembleWorkerSource, compileModernAiBundle } from '../scripts/build-game.mjs';
import { createModernWorkerHandler } from '../src/ai/worker/index.ts';
import type {
  EngineGlobals,
  InformationSetSnapshot,
  WorkerResponse,
} from '../src/ai/worker/protocol.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function loadHeadlessEngineContext() {
  let eventBusCalls = 0;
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
    EventBus: {
      emit() {
        eventBusCalls += 1;
      },
      on() {
        return () => {};
      },
      clear() {},
    },
  };
  vm.createContext(ctx);
  const cardsSrc = fs.readFileSync(path.join(rootDir, 'game', 'cards.js'), 'utf8');
  const engineSrc = fs.readFileSync(path.join(rootDir, 'game', 'engine.js'), 'utf8');
  vm.runInContext(
    `${cardsSrc}\n;\n${engineSrc}\n;\nthis.CHARACTERS = CHARACTERS; this.NORMALS = NORMALS; this.GG_NORMALS = typeof GG_NORMALS !== 'undefined' ? GG_NORMALS : undefined; this.Engine = Engine;`,
    ctx,
    { filename: 'headless-engine.js' },
  );
  return {
    CHARACTERS: ctx.CHARACTERS as Record<string, any>,
    NORMALS: ctx.NORMALS as any[],
    GG_NORMALS: ctx.GG_NORMALS as any[] | undefined,
    Engine: ctx.Engine as any,
    getEventBusCalls: () => eventBusCalls,
    resetEventBusCalls: () => {
      eventBusCalls = 0;
    },
  };
}

function makeStartedEngine(Engine: any, p1Char: string, p2Char: string, opts: Record<string, unknown> = {}) {
  const seed = typeof opts.seed === 'number' ? opts.seed : 42;
  const rng = Engine.createRng(seed);
  const e = new Engine(p1Char, p2Char, { seed, rng, ...opts });
  e.draw(e.P('p1'), 5);
  e.draw(e.P('p2'), 6);
  return e;
}

test('Milestone 1: silent mode suppresses logs, match events, lastStrikeInfo, and EventBus emissions', () => {
  const { Engine, getEventBusCalls, resetEventBusCalls } = loadHeadlessEngineContext();
  resetEventBusCalls();

  const e = makeStartedEngine(Engine, 'ryu', 'ken', { silent: true, seed: 101 });
  assert.equal(e.silent, true);
  assert.equal(e.log.length, 0);
  assert.equal(e.events.length, 0);
  assert.equal(e.lastStrikeInfo, null);
  assert.equal(getEventBusCalls(), 0);

  // Neutral steps: prepare, move, changecards, reshuffle
  const prepRes = e.applyNeutralStep('p1', { type: 'prepare' });
  assert.equal(prepRes.ok, true);

  const moveRes = e.applyNeutralStep('p2', { type: 'move', direction: 'advance', steps: 1 });
  assert.equal(moveRes.ok, true);

  const ccRes = e.applyNeutralStep('p1', { type: 'changecards', count: 1 });
  assert.equal(ccRes.ok, true);

  const reshRes = e.applyNeutralStep('p2', { type: 'reshuffle' });
  assert.equal(reshRes.ok, true);

  // Full strike resolution in silent mode
  const p1Card = e.P('p1').hand[0];
  const p2Card = e.P('p2').hand[0];
  const aSel = e.resolveStrikeCardSelection(e.P('p1'), { type: 'hand', uid: p1Card.uid });
  const dSel = e.resolveStrikeCardSelection(e.P('p2'), { type: 'hand', uid: p2Card.uid });
  e.runStrikeAuto({ initiator: 'p1', attackerSel: aSel, defenderSel: dSel, gaugePay: { p1: false, p2: false } }, (req: any) => {
    if (req.type === 'pushpull') return { direction: 'push', amount: 1 };
    if (req.type === 'choice' && Array.isArray(req.options) && req.options.length > 0) return req.options[0].key;
    return {};
  });

  assert.equal(e.log.length, 0, 'silent Engine must not accumulate log entries');
  assert.equal(e.events.length, 0, 'silent Engine must not accumulate match events');
  assert.equal(e.lastStrikeInfo, null, 'silent Engine must skip lastStrikeInfo timeline assembly');
  assert.equal(getEventBusCalls(), 0, 'silent Engine must never call EventBus.emit');
});

test('Milestone 1: cloneForSearch isolates all mutable zones, special character state, and runs fast', () => {
  const { Engine } = loadHeadlessEngineContext();

  // Test Zato-1 (eddiePos), Ragna (overdrive/astralCard), Axl (extraActionsRemaining), Happy Chaos (sealedCards)
  const e = makeStartedEngine(Engine, 'zato1', 'ragna', { seed: 202 });
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  p1.eddiePos = 4;
  p1.extraActionsRemaining = 2;
  p1.boostsInPlay.push({
    card: p1.deck.pop(),
    turnsUntilExpire: 2,
    _skipNextExpiryCheck: true,
    turnsUntilStartExpire: 1,
  });
  p1.sealedCards.push(p1.deck.pop());
  p2.overdrive.push(p2.deck.pop());
  p1.knownDeckTop.push('sweep');
  p1.knownDeckBottom.push('grasp');

  const origP1HandLen = p1.hand.length;
  const origP2HandKeys = p2.hand.map((c: any) => c.key);
  const origBoostExpiry = p1.boostsInPlay[0].turnsUntilExpire;
  const origOverdriveLen = p2.overdrive.length;

  const clone = e.cloneForSearch({
    opponentId: 'p2',
    handKeys: ['sweep', 'grasp', 'focus'],
    seed: 999,
  });

  assert.equal(clone.silent, true);
  assert.equal(clone.log.length, 0);
  assert.equal(clone.events.length, 0);
  assert.equal(clone.P('p1').eddiePos, 4);
  assert.equal(clone.P('p1').extraActionsRemaining, 2);
  assert.equal(clone.P('p1').sealedCards.length, 1);
  assert.equal(clone.P('p2').overdrive.length, origOverdriveLen);
  assert.deepEqual(
    clone.P('p2').hand.map((c: any) => c.key),
    ['sweep', 'grasp', 'focus'],
    'determinization override should replace opponent hand cleanly in clone',
  );

  // Mutate clone aggressively
  clone.P('p1').pos = 0;
  clone.P('p1').life = 5;
  clone.P('p1').eddiePos = 8;
  clone.P('p1').extraActionsRemaining = 0;
  clone.P('p1').boostsInPlay[0].turnsUntilExpire = 99;
  clone.P('p1').hand.pop();
  clone.P('p1').sealedCards.pop();
  clone.P('p1').knownDeckTop.push('cross');
  clone.P('p2').overdrive.pop();

  // Original engine must be completely untouched
  assert.equal(p1.hand.length, origP1HandLen);
  assert.deepEqual(p2.hand.map((c: any) => c.key), origP2HandKeys);
  assert.equal(p1.eddiePos, 4);
  assert.equal(p1.extraActionsRemaining, 2);
  assert.equal(p1.boostsInPlay[0].turnsUntilExpire, origBoostExpiry);
  assert.equal(p1.sealedCards.length, 1);
  assert.equal(p1.knownDeckTop.length, 1);
  assert.equal(p2.overdrive.length, origOverdriveLen);

  // Speed sanity check: 500 search clones should complete rapidly
  const t0 = performance.now();
  for (let i = 0; i < 500; i++) {
    e.cloneForSearch({ seed: i + 1 });
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 500, `500 cloneForSearch calls took too long (${elapsedMs.toFixed(1)}ms)`);
});

test('Milestone 1: Engine.fromInformationSet guarantees Information-Set isolation and preserves deck order + boost expiry', () => {
  const { Engine } = loadHeadlessEngineContext();
  const real = makeStartedEngine(Engine, 'sol', 'ky', { seed: 303 });
  const p1 = real.P('p1');
  const p2 = real.P('p2');

  // Put a known card on top and bottom of p1's deck
  const topKey = p1.deck[p1.deck.length - 1].key;
  const bottomKey = p1.deck[0].key;
  p1.knownDeckTop = [topKey];
  p1.knownDeckBottom = [bottomKey];
  p1.extraActionsRemaining = 1;

  // Put a timed continuous boost in play
  const boostCard = p1.hand.find((c: any) => c.boost) || p1.deck[1];
  p1.boostsInPlay.push({
    card: boostCard,
    turnsUntilExpire: 3,
    _skipNextExpiryCheck: true,
    turnsUntilStartExpire: 2,
  });

  const infoSet: InformationSetSnapshot = real.getInformationSet('p1');
  assert.equal(infoSet.actor.id, 'p1');
  assert.equal(infoSet.opponent.id, 'p2');
  assert.equal(infoSet.opponent.handKeys, undefined, 'InformationSet must not leak hidden opponent handKeys');
  assert.equal(infoSet.actor.extraActionsRemaining, 1);
  assert.ok(Array.isArray(infoSet.actor.boostEntries) && infoSet.actor.boostEntries.length === 1);
  assert.equal(infoSet.actor.boostEntries![0].turnsUntilExpire, 3);

  // Reconstruct without determinization -> opponent hand sampled strictly from hidden remaining pool
  const recon = Engine.fromInformationSet(infoSet, null, { seed: 777 });
  assert.equal(recon.silent, true);
  assert.equal(recon.P('p1').pos, p1.pos);
  assert.equal(recon.P('p2').pos, p2.pos);
  assert.equal(recon.P('p1').hand.length, p1.hand.length);
  assert.equal(recon.P('p2').hand.length, p2.hand.length);
  assert.equal(recon.P('p1').deck.length, p1.deck.length);
  assert.equal(recon.P('p2').deck.length, p2.deck.length);
  assert.equal(recon.P('p1').deck[recon.P('p1').deck.length - 1].key, topKey, 'knownDeckTop must sit at pop end of deck');
  assert.equal(recon.P('p1').deck[0].key, bottomKey, 'knownDeckBottom must sit at bottom index 0');
  assert.equal(recon.P('p1').boostsInPlay[0].turnsUntilExpire, 3);
  assert.equal(recon.P('p1').boostsInPlay[0].turnsUntilStartExpire, 2);
  assert.equal(recon.P('p1').extraActionsRemaining, 1);

  // Explicit determinization places exact opponent hand keys (Ky uses GG_NORMALS)
  const detHand = ['gg_sweep', 'gg_grasp', 'gg_focus', 'gg_block', 'gg_dive', 'gg_cross'];
  const detRecon = Engine.fromInformationSet(infoSet, { handKeys: detHand }, { seed: 888 });
  assert.deepEqual(
    Array.from(detRecon.P('p2').hand, (c: any) => c.key),
    detHand,
  );
});

test('Milestone 1: getLegalNeutralActions enumerates valid actions across all fighters and respects special rules', () => {
  const { CHARACTERS, Engine } = loadHeadlessEngineContext();
  const keys = Object.keys(CHARACTERS);
  assert.ok(keys.length > 0, 'expected non-empty fighter roster');

  for (const key of keys) {
    const e = makeStartedEngine(Engine, key, 'ryu', { silent: true, seed: 500 + key.length });
    const actions = e.getLegalNeutralActions('p1');
    assert.ok(actions.some((a: any) => a.type === 'strike'), `${key}: must allow strike`);
    assert.ok(actions.some((a: any) => a.type === 'prepare'), `${key}: must allow prepare`);
    assert.ok(actions.some((a: any) => a.type === 'reshuffle'), `${key}: must allow manual reshuffle initially`);

    // Every enumerated move action must target an open space on [0..8]
    for (const a of actions) {
      if (a.type === 'move') {
        assert.ok(a.targetSpace >= 0 && a.targetSpace <= 8);
        assert.notEqual(a.targetSpace, e.P('p1').pos);
        assert.notEqual(a.targetSpace, e.P('p2').pos);
        assert.ok(a.forceCost >= 1);
      }
    }
  }

  // Nagoriyuki & Leo cannot use the manual Exceed action (canExceedAction === false)
  for (const noExceedKey of ['nagoriyuki', 'leo']) {
    const e = makeStartedEngine(Engine, noExceedKey, 'ryu', { silent: true, seed: 601 });
    while (e.P('p1').gauge.length < 6 && e.P('p1').deck.length > 0) {
      e.P('p1').gauge.push(e.P('p1').deck.pop());
    }
    const actions = e.getLegalNeutralActions('p1');
    assert.equal(
      actions.some((a: any) => a.type === 'exceed'),
      false,
      `${noExceedKey} must not enumerate manual exceed action`,
    );
  }

  // Iron Tager selfMoveCap restricts single-move advance/retreat distance to 2 when not exceeded
  const tager = makeStartedEngine(Engine, 'tager', 'ryu', { silent: true, seed: 602 });
  tager.P('p1').pos = 2;
  tager.P('p2').pos = 6;
  const tagerMoves = tager.getLegalNeutralActions('p1').filter((a: any) => a.type === 'move');
  assert.ok(tagerMoves.length > 0 && tagerMoves.every((m: any) => m.steps <= 2), 'Iron Tager move actions must obey selfMoveCap=2 when not exceeded');
  tager.P('p1').exceeded = true;
  const tagerExceededMoves = tager.getLegalNeutralActions('p1').filter((a: any) => a.type === 'move');
  assert.ok(tagerExceededMoves.some((m: any) => m.steps >= 3), 'Exceeded Iron Tager should be uncapped for 3+ step moves');

  // 1D pass-through move cost when adjacent
  const pass = makeStartedEngine(Engine, 'ryu', 'ken', { silent: true, seed: 603 });
  pass.P('p1').pos = 3;
  pass.P('p2').pos = 4;
  const passThrough = pass.getLegalNeutralActions('p1').find((a: any) => a.type === 'move' && a.targetSpace === 5);
  assert.ok(passThrough, 'should enumerate pass-through advance onto space 5');
  assert.equal(passThrough.crossedOpponent, true);
  assert.equal(passThrough.steps, 1);
  assert.equal(passThrough.forceCost, 2, 'passing through opponent incurs +1 Force tax');
});

test('Milestone 1: applyNeutralStep handles pass-through move, Season 4 cancel, Exceed + Overdrive tick, Burst, Leo revert, and Deck-Out', () => {
  const { Engine } = loadHeadlessEngineContext();

  // 1. 1D pass-through move
  const eMove = makeStartedEngine(Engine, 'ryu', 'ken', { silent: true, seed: 701 });
  eMove.P('p1').pos = 3;
  eMove.P('p2').pos = 4;
  const mRes = eMove.applyNeutralStep('p1', { type: 'move', targetSpace: 5 });
  assert.equal(mRes.ok, true);
  assert.equal(eMove.P('p1').pos, 5);
  assert.equal(mRes.nextActive, 'p2');

  // 2. Cancel on a cancelable boost (keeps same player active, spends 1 gauge, sets canceledThisTurn)
  const eCancel = makeStartedEngine(Engine, 'testament', 'ryu', { silent: true, seed: 702 });
  const p1c = eCancel.P('p1');
  p1c.gauge.push(p1c.deck.pop(), p1c.deck.pop());
  const cancelableCard = [...p1c.hand, ...p1c.deck].find((c: any) => c.boost && c.boost.cancelable && eCancel.cardBoostForce(c) === 0);
  assert.ok(cancelableCard, 'Testament should have a 0-force cancelable boost');
  if (!p1c.hand.includes(cancelableCard)) {
    p1c.deck.splice(p1c.deck.indexOf(cancelableCard), 1);
    p1c.hand.push(cancelableCard);
  }
  const gaugeBefore = p1c.gauge.length;
  const cRes = eCancel.applyNeutralStep('p1', { type: 'boost', uid: cancelableCard.uid, cancel: true });
  assert.equal(cRes.ok, true);
  assert.equal(cRes.canceled, true);
  assert.equal(cRes.sameTurnContinue, true);
  assert.equal(cRes.nextActive, 'p1');
  assert.equal(p1c.turnState.canceledThisTurn, true);
  assert.equal(p1c.gauge.length, gaugeBefore - 1);

  // 3. BlazBlue Exceed -> populates Overdrive and ticks cleanly when turn returns
  const eOd = makeStartedEngine(Engine, 'ragna', 'ryu', { silent: true, seed: 703 });
  const p1o = eOd.P('p1');
  while (p1o.gauge.length < 4 && p1o.deck.length > 0) p1o.gauge.push(p1o.deck.pop());
  const exRes = eOd.applyNeutralStep('p1', { type: 'exceed' });
  assert.equal(exRes.ok, true);
  assert.equal(p1o.exceeded, true);
  assert.ok(p1o.overdrive.length > 0, 'BlazBlue Exceed should move spent Gauge cards into Overdrive');
  const odCountAfterExceed = p1o.overdrive.length;
  // Opponent prepares -> turn returns to Ragna -> Overdrive ticks down by 1
  const oppPrep = eOd.applyNeutralStep('p2', { type: 'prepare' });
  assert.equal(oppPrep.ok, true);
  assert.equal(eOd.active, 'p1');
  assert.equal(p1o.overdrive.length, odCountAfterExceed - 1, 'Overdrive should tick at start of next turn');

  // 4. Leo revertOnNonStrikeTurn when exceeded and taking Prepare
  const eLeo = makeStartedEngine(Engine, 'leo', 'ryu', { silent: true, seed: 704 });
  eLeo.P('p1').exceeded = true;
  const leoPrep = eLeo.applyNeutralStep('p1', { type: 'prepare' });
  assert.equal(leoPrep.ok, true);
  assert.equal(eLeo.P('p1').exceeded, false, 'Leo should revert from Backturn after a non-Strike turn');

  // 5. Axl Burst Action (One Vision -> grants extraActionsRemaining and keeps same turn)
  const eAxl = makeStartedEngine(Engine, 'axl', 'ryu', { silent: true, seed: 705 });
  const axlP = eAxl.P('p1');
  const oneVision = [...axlP.hand, ...axlP.deck].find((c: any) => c.boost && c.boost.grantsBurstAction);
  assert.ok(oneVision, 'Axl should have One Vision burst-granting boost');
  axlP.boostsInPlay.push({ card: oneVision, turnsUntilExpire: null });
  const burstLegal = eAxl.getLegalNeutralActions('p1').find((a: any) => a.type === 'burst');
  assert.ok(burstLegal, 'Axl should enumerate burst action when One Vision is in play');
  const burstRes = eAxl.applyNeutralStep('p1', { type: 'burst', boostUid: oneVision.uid });
  assert.equal(burstRes.ok, true);
  assert.equal(burstRes.sameTurnContinue, true);
  assert.equal(burstRes.nextActive, 'p1');

  // 6. Deck-Out terminal condition on endOfTurnDraw when deck is empty and reshuffle already used
  const eDeck = makeStartedEngine(Engine, 'ryu', 'ken', { silent: true, seed: 706 });
  const p1d = eDeck.P('p1');
  p1d.reshuffleUsed = true;
  p1d.deck.length = 0;
  const deckOutRes = eDeck.applyNeutralStep('p1', { type: 'prepare' });
  assert.equal(deckOutRes.ok, true);
  assert.equal(deckOutRes.gameOver, true);
  assert.equal(deckOutRes.winner, 'p2');
});

test('Milestone 1: inline Blob Web Worker bundle executes in isolated VM Worker scope and matches direct Node.js TS handler', () => {
  const { CHARACTERS, NORMALS, GG_NORMALS, Engine } = loadHeadlessEngineContext();
  const real = makeStartedEngine(Engine, 'ryu', 'ken', { seed: 404 });
  const infoSet: InformationSetSnapshot = real.getInformationSet('p1');

  // 1. Direct synchronous Node.js TS invocation
  const directHandler = createModernWorkerHandler({
    CHARACTERS,
    NORMALS,
    GG_NORMALS,
    Engine,
  } as EngineGlobals);

  const directPing = directHandler.handleRequest({ id: 1, type: 'ping' });
  assert.equal(directPing.ok, true);
  if (directPing.ok && directPing.type === 'ping') {
    assert.equal(directPing.payload.ready, true);
    assert.equal(directPing.payload.rosterCount, Object.keys(CHARACTERS).length);
    assert.equal(directPing.payload.layer1Ready, true);
    assert.equal(directPing.payload.forwardModelReady, true);
  }

  const directBelief = directHandler.handleRequest({ id: 2, type: 'sample_belief', infoSet, seed: 1234, count: 3 });
  assert.equal(directBelief.ok, true);

  const directLegal = directHandler.handleRequest({ id: 3, type: 'enumerate_legal_actions', infoSet, seed: 1234 });
  assert.equal(directLegal.ok, true);

  const directSim = directHandler.handleRequest({
    id: 4,
    type: 'simulate_neutral_step',
    infoSet,
    action: { type: 'prepare' },
    seed: 1234,
  });
  assert.equal(directSim.ok, true);
  if (directSim.ok && directSim.type === 'simulate_neutral_step') {
    assert.equal(directSim.payload.silentClean, true);
    assert.equal(directSim.payload.step.ok, true);
    assert.equal(directSim.payload.step.nextActive, 'p2');
  }

  const directInspect = directHandler.handleRequest({ id: 5, type: 'inspect_forward_model', infoSet, seed: 1234 });
  assert.equal(directInspect.ok, true);
  if (directInspect.ok && directInspect.type === 'inspect_forward_model') {
    assert.equal(directInspect.payload.silentClean, true);
    assert.equal(directInspect.payload.cloneIsolated, true);
    assert.ok(directInspect.payload.legalActionCount >= 4);
  }

  // 2. Compiled inline Blob Web Worker bundle in an isolated Dedicated Web Worker VM (no window, no EventBus)
  const compiledAiBundle = compileModernAiBundle();
  assert.ok(compiledAiBundle.length > 5_000, 'compiled TS Modern AI bundle should be non-trivial');
  const workerSource = assembleWorkerSource(compiledAiBundle);

  const posted: WorkerResponse[] = [];
  const workerScope: Record<string, unknown> = {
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
  workerScope.self = workerScope;
  workerScope.globalThis = workerScope;

  vm.createContext(workerScope);
  vm.runInContext(workerSource, workerScope, { filename: 'inline-blob-worker.js' });
  assert.equal(typeof workerScope.onmessage, 'function', 'Worker must auto-attach self.onmessage');

  const send = (req: any): WorkerResponse => {
    const before = posted.length;
    (workerScope.onmessage as (ev: { data: any }) => void)({ data: req });
    assert.equal(posted.length, before + 1, `expected single postMessage reply for ${req.type}`);
    return posted[posted.length - 1];
  };

  const normalize = <T>(v: T): T => JSON.parse(JSON.stringify(v));

  const wPing = send({ id: 10, type: 'ping' });
  assert.equal(wPing.ok, true);
  assert.deepEqual(normalize((wPing as any).payload), normalize((directPing as any).payload));

  const wBelief = send({ id: 11, type: 'sample_belief', infoSet, seed: 1234, count: 3 });
  assert.equal(wBelief.ok, true);
  assert.deepEqual(
    normalize((wBelief as any).payload.samples),
    normalize((directBelief as any).payload.samples),
    'Inline Blob Worker and direct Node.js TS runtime must produce bit-identical Layer 1 belief samples for the same seed',
  );
  assert.equal((wBelief as any).payload.samples[0].handKeys.length, infoSet.opponent.handCount);
  assert.equal((wBelief as any).payload.samples[0].deckKeys.length, infoSet.opponent.deckCount);

  const wLegal = send({ id: 12, type: 'enumerate_legal_actions', infoSet, seed: 1234 });
  assert.equal(wLegal.ok, true);
  assert.deepEqual(normalize((wLegal as any).payload), normalize((directLegal as any).payload));

  const wSim = send({ id: 13, type: 'simulate_neutral_step', infoSet, action: { type: 'prepare' }, seed: 1234 });
  assert.equal(wSim.ok, true);
  assert.equal((wSim as any).payload.silentClean, true);
  assert.deepEqual(normalize((wSim as any).payload.step), normalize((directSim as any).payload.step));

  const wInspect = send({ id: 14, type: 'inspect_forward_model', infoSet, seed: 1234 });
  assert.equal(wInspect.ok, true);
  assert.equal((wInspect as any).payload.cloneIsolated, true);
  assert.equal((wInspect as any).payload.silentClean, true);

  const wCancel = send({ id: 15, type: 'cancel', targetId: 99 });
  assert.equal(wCancel.ok, true);
  assert.equal((wCancel as any).payload.cancelled, true);

  const wErr = send({ id: 16, type: 'nonexistent_op' });
  assert.equal(wErr.ok, false);
});

test('Milestone 1: exceed_poc.html embeds Modern Worker markers, compiled TS bundle, and ModernWorkerBridge without breaking bare <script> tags', () => {
  const htmlPath = path.join(rootDir, 'exceed_poc.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('/* __EXCEED_WORKER_CARDS_START__ */'));
  assert.ok(html.includes('/* __EXCEED_WORKER_CARDS_END__ */'));
  assert.ok(html.includes('/* __EXCEED_WORKER_ENGINE_START__ */'));
  assert.ok(html.includes('/* __EXCEED_WORKER_ENGINE_END__ */'));
  assert.ok(html.includes('globalThis.__EXCEED_MODERN_AI_BUNDLE__ = '));
  assert.ok(html.includes('const ModernWorkerBridge = '));
});
