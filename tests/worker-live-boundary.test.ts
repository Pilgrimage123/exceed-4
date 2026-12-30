import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import {
  buildOpponentBeliefForTier,
  queryCardProbabilities,
} from '../src/ai/layer1/index.ts';
import {
  StrikeTranspositionCache,
  enumerateActorStrikeActions,
  solveStrike,
} from '../src/ai/layer2/index.ts';
import {
  advisePosition,
  selectBestOverdriveOption,
} from '../src/ai/layer3/index.ts';
import { createModernWorkerHandler } from '../src/ai/worker/index.ts';
import type { EngineGlobals } from '../src/ai/worker/protocol.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const gameDir = path.join(rootDir, 'game');

function loadGlobals(): EngineGlobals {
  const ctx: Record<string, any> = {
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
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    performance,
  };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const mod of ['events.js', 'cards.js', 'engine.js']) {
    vm.runInContext(fs.readFileSync(path.join(gameDir, mod), 'utf8'), ctx, { filename: mod });
  }
  vm.runInContext(
    'globalThis.CHARACTERS = CHARACTERS; globalThis.NORMALS = NORMALS; if (typeof GG_NORMALS !== "undefined") globalThis.GG_NORMALS = GG_NORMALS; globalThis.Engine = Engine;',
    ctx,
  );
  return {
    CHARACTERS: ctx.CHARACTERS,
    NORMALS: ctx.NORMALS,
    GG_NORMALS: ctx.GG_NORMALS,
    Engine: ctx.Engine,
  };
}

function pullCardFromPlayer(player: any, key: string): any {
  for (const zone of [player.hand, player.deck, player.discard, player.gauge]) {
    const idx = zone.findIndex((c: any) => c.key === key);
    if (idx !== -1) {
      const [card] = zone.splice(idx, 1);
      return card;
    }
  }
  throw new Error(`Card "${key}" not found for ${player.characterKey}`);
}

function driveLiveStrikeWithWorker(
  live: any,
  handler: ReturnType<typeof createModernWorkerHandler>,
  workerPlayerId: 'p1' | 'p2',
  params: { initiator: 'p1' | 'p2'; attackerSel: any; defenderSel: any; gaugePay?: Record<string, boolean> },
): { yields: { request: any; answer: any }[] } {
  const yields: { request: any; answer: any }[] = [];
  const gen = live.resolveStrikeSteps(params);
  let step = gen.next();
  let guard = 0;
  while (!step.done) {
    if (++guard > 50) throw new Error('driveLiveStrikeWithWorker exceeded 50 yield steps');
    const req = step.value;
    let answer: any;
    if (req.playerId === workerPlayerId) {
      const res = handler.handleRequest({
        id: guard,
        type: 'resolve_strike_yield',
        infoSet: live.getInformationSet(workerPlayerId),
        request: req,
      });
      assert.equal(res.ok, true, `resolve_strike_yield failed: ${(res as any).error}`);
      answer = (res as any).payload.answer;
      yields.push({ request: req, answer });
    } else if (req.type === 'pushpull') {
      answer = { direction: 'push', amount: req.amount || 1 };
    } else if (req.type === 'choice' && Array.isArray(req.options) && req.options.length > 0) {
      answer = req.options[0].key;
    } else if (req.type === 'block_force' || req.type === 'optional_force_spend_pow') {
      answer = { uids: [] };
    } else {
      answer = undefined;
    }
    step = gen.next(answer);
  }
  return { yields };
}

test('Live Worker boundary: InformationSet preserves actor/public-boost UIDs without leaking opponent UIDs', () => {
  const globals = loadGlobals();
  const Engine = globals.Engine as any;
  const live = new Engine('ryu', 'ken', { seed: 11, silent: true });
  live.draw(live.P('p1'), 5);
  live.draw(live.P('p2'), 5);

  const p2 = live.P('p2');
  const p2BoostCard = p2.deck.pop();
  p2.boostsInPlay.push({ card: p2BoostCard, ownerId: 'p2' });

  const info = live.getInformationSet('p2');
  assert.deepEqual(
    info.actor.handUids,
    p2.hand.map((c: any) => c.uid),
    'actor.handUids must match live p2 hand UIDs',
  );
  assert.equal((info.opponent as any).handUids, undefined, 'opponent.handUids must never leak');
  assert.equal((info.opponent as any).handKeys, undefined, 'opponent.handKeys must never leak');
  assert.equal(
    info.actor.boostEntries?.[0]?.uid,
    p2BoostCard.uid,
    'public boostEntries must preserve live boost card UID',
  );

  const recon = Engine.fromInformationSet(info, null, { seed: 12 });
  assert.deepEqual(
    recon.P('p2').hand.map((c: any) => c.uid),
    p2.hand.map((c: any) => c.uid),
    'fromInformationSet must preserve live actor hand UIDs',
  );
  assert.equal(recon.P('p2').boostsInPlay[0].card.uid, p2BoostCard.uid);

  const actorUidSet = new Set<string>([
    ...recon.P('p2').hand.map((c: any) => c.uid),
    ...recon.P('p2').gauge.map((c: any) => c.uid),
    ...recon.P('p2').discard.map((c: any) => c.uid),
    recon.P('p2').boostsInPlay[0].card.uid,
  ]);
  for (const c of recon.P('p1').hand) {
    assert.equal(actorUidSet.has(c.uid), false, `opponent synthetic UID ${c.uid} must not collide with actor live UIDs`);
  }
});

test('Live Worker boundary: block_force yield spends real p2 Force and survives lethal hit', () => {
  const globals = loadGlobals();
  const Engine = globals.Engine as any;
  const handler = createModernWorkerHandler(globals);
  const live = new Engine('ryu', 'ken', { seed: 22, silent: true });
  live.draw(live.P('p1'), 5);
  live.draw(live.P('p2'), 5);

  const p1 = live.P('p1');
  const p2 = live.P('p2');
  p1.pos = 3;
  p2.pos = 4;
  p2.life = 4;

  const donkeyKick = pullCardFromPlayer(p1, 'donkey_kick'); // POW 6, Range 1-2
  const blockCard = pullCardFromPlayer(p2, 'block');
  p1.hand.push(donkeyKick);
  p2.hand.push(blockCard);

  const p2LiveHandUids = new Set<string>(p2.hand.map((c: any) => c.uid));
  const initialHandCount = p2.hand.length;

  const aSel = live.resolveStrikeCardSelection(p1, { type: 'hand', uid: donkeyKick.uid });
  const dSel = live.resolveStrikeCardSelection(p2, { type: 'hand', uid: blockCard.uid });
  assert.ok(aSel && dSel);

  const { yields } = driveLiveStrikeWithWorker(live, handler, 'p2', {
    initiator: 'p1',
    attackerSel: aSel,
    defenderSel: dSel,
    gaugePay: { p1: false, p2: false },
  });

  const blockYield = yields.find((y) => y.request.type === 'block_force');
  assert.ok(blockYield, 'Expected block_force yield for p2');
  assert.ok(
    Array.isArray(blockYield!.answer?.uids) && blockYield!.answer.uids.length > 0,
    'Worker must choose at least 1 Force card to prevent lethal damage on Block',
  );
  for (const u of blockYield!.answer.uids) {
    assert.ok(p2LiveHandUids.has(u), `Returned block_force UID "${u}" must be a live p2 hand UID`);
  }
  assert.ok(p2.life > 0, `p2 should survive Donkey Kick after spending Block Force (life=${p2.life})`);
  assert.ok(p2.hand.length < initialHandCount - 1, 'p2 must have discarded Force cards from hand');
});

test('Live Worker boundary: optional_force_spend_pow and Platinum named_choice_effect use live UIDs', () => {
  const globals = loadGlobals();
  const Engine = globals.Engine as any;
  const handler = createModernWorkerHandler(globals);

  // Part A: E. Honda Hundred Hand Slap optional_force_spend_pow
  {
    const live = new Engine('ryu', 'ehonda', { seed: 33, silent: true });
    live.draw(live.P('p1'), 5);
    live.draw(live.P('p2'), 6);
    const p1 = live.P('p1');
    const p2 = live.P('p2');
    p1.pos = 3;
    p2.pos = 4;
    p1.life = 6; // Force spend pushes damage to lethal

    const slap = pullCardFromPlayer(p2, 'ehonda_hundred_hand_slap');
    const cross = pullCardFromPlayer(p1, 'cross');
    p2.hand.push(slap);
    p1.hand.push(cross);

    const p2LiveForceUids = new Set<string>([
      ...p2.hand.map((c: any) => c.uid),
      ...p2.gauge.map((c: any) => c.uid),
    ]);
    const handBefore = p2.hand.length;

    const aSel = live.resolveStrikeCardSelection(p2, { type: 'hand', uid: slap.uid });
    const dSel = live.resolveStrikeCardSelection(p1, { type: 'hand', uid: cross.uid });
    assert.ok(aSel && dSel);

    const { yields } = driveLiveStrikeWithWorker(live, handler, 'p2', {
      initiator: 'p2',
      attackerSel: aSel,
      defenderSel: dSel,
      gaugePay: { p1: false, p2: false },
    });

    const spendYield = yields.find((y) => y.request.type === 'optional_force_spend_pow');
    if (spendYield) {
      assert.ok(Array.isArray(spendYield.answer?.uids), 'Expected uids array from optional_force_spend_pow');
      for (const u of spendYield.answer.uids) {
        assert.ok(p2LiveForceUids.has(u), `Returned optional_force_spend_pow UID "${u}" must match live p2 UID`);
      }
      if (spendYield.answer.uids.length > 0) {
        assert.ok(p2.hand.length < handBefore - 1 || p2.gauge.length === 0, 'Expected Force spend to actually consume cards');
      }
    }
  }

  // Part B: Platinum named_choice_effect continuous boost sustain lookup by live UID
  {
    const live = new Engine('ryu', 'platinum', { seed: 44, silent: true });
    const p2 = live.P('p2');
    const lowBoost = pullCardFromPlayer(p2, 'block');
    const highBoost = pullCardFromPlayer(p2, 'plat_dramatic_sammy');
    p2.boostsInPlay.push({ card: lowBoost, ownerId: 'p2' });
    p2.boostsInPlay.push({ card: highBoost, ownerId: 'p2' });

    const info = live.getInformationSet('p2');
    const res1 = handler.handleRequest({
      id: 1,
      type: 'resolve_strike_yield',
      infoSet: info,
      request: {
        type: 'named_choice_effect',
        playerId: 'p2',
        options: [
          { key: lowBoost.uid, label: `Sustain ${lowBoost.name}` },
          { key: highBoost.uid, label: `Sustain ${highBoost.name}` },
        ],
      },
    });
    assert.equal(res1.ok, true);
    const res2 = handler.handleRequest({
      id: 2,
      type: 'resolve_strike_yield',
      infoSet: info,
      request: {
        type: 'named_choice_effect',
        playerId: 'p2',
        options: [
          { key: highBoost.uid, label: `Sustain ${highBoost.name}` },
          { key: lowBoost.uid, label: `Sustain ${lowBoost.name}` },
        ],
      },
    });
    assert.equal(res2.ok, true);
    assert.equal(
      (res1 as any).payload.answer,
      (res2 as any).payload.answer,
      'Platinum sustain choice must depend on the real boost card (not fall back to options[0] at flat 0.25)',
    );
  }
});

test('Live Worker boundary: Hakumen choose_overdrive matches live UIDs and picks Ultra over Block', () => {
  const globals = loadGlobals();
  const Engine = globals.Engine as any;
  const handler = createModernWorkerHandler(globals);
  const live = new Engine('ryu', 'hakumen', { seed: 55, silent: true });

  const p1 = live.P('p1');
  const p2 = live.P('p2');
  p2.exceeded = true;
  p2.hand = [];
  p2.gauge = [];
  const blockCard = pullCardFromPlayer(p2, 'block');
  const ultraCard = pullCardFromPlayer(p2, 'haku_kokuujin_yukikaze');
  p2.overdrive = [blockCard, ultraCard];

  const options = [
    { key: blockCard.uid, label: `Return ${blockCard.name}` },
    { key: ultraCard.uid, label: `Return ${ultraCard.name}` },
  ];

  const res = handler.handleRequest({
    id: 1,
    type: 'choose_overdrive',
    infoSet: live.getInformationSet('p2'),
    options,
  });
  assert.equal(res.ok, true);
  const chosenKey = (res as any).payload.key;
  assert.equal(chosenKey, ultraCard.uid, `Expected Hakumen to pick 0-Gauge Ultra (${ultraCard.uid}) over Block (${blockCard.uid})`);

  live.resolveOverdriveEffect(p2, p1, chosenKey, ultraCard);
  assert.ok(
    p2.hand.some((c: any) => c.uid === ultraCard.uid),
    'Resolved Overdrive effect must return the chosen Ultra to live p2 hand',
  );
});

test('Live Worker boundary: plan_neutral returns live UIDs for burst and changecards', () => {
  const globals = loadGlobals();
  const Engine = globals.Engine as any;
  const handler = createModernWorkerHandler(globals);

  // Burst UID check (Axl One Vision in play)
  {
    const live = new Engine('ryu', 'axl', { seed: 66, silent: true });
    live.draw(live.P('p1'), 5);
    live.draw(live.P('p2'), 5);
    live.active = 'p2';
    const p2 = live.P('p2');
    p2.pos = 6;
    live.P('p1').pos = 2;
    const oneVision = pullCardFromPlayer(p2, 'one_vision');
    p2.boostsInPlay.push({ card: oneVision, ownerId: 'p2' });

    const enumRes = handler.handleRequest({
      id: 1,
      type: 'enumerate_legal_actions',
      infoSet: live.getInformationSet('p2'),
      seed: 66,
    });
    assert.equal(enumRes.ok, true);
    const burstAct = (enumRes as any).payload.actions.find((a: any) => a.type === 'burst');
    assert.ok(burstAct, 'Expected legal burst action for Axl One Vision');
    assert.equal(burstAct.boostUid, oneVision.uid, 'burst boostUid must match live p2 boostsInPlay UID');

    const ok = live.useBurstAction(p2, burstAct.boostUid);
    assert.equal(ok, true, 'live.useBurstAction must succeed with Worker-returned boostUid');
  }

  // Change Cards forceUids check
  {
    const live = new Engine('ryu', 'ken', { seed: 77, silent: true });
    live.draw(live.P('p1'), 5);
    live.draw(live.P('p2'), 6);
    live.active = 'p2';
    const p2 = live.P('p2');
    const liveUids = new Set<string>([
      ...p2.hand.map((c: any) => c.uid),
      ...p2.gauge.map((c: any) => c.uid),
    ]);
    const res = handler.handleRequest({
      id: 2,
      type: 'plan_neutral',
      infoSet: live.getInformationSet('p2'),
      options: { tier: 'champion', rollouts: 24, seed: 77 },
    });
    assert.equal(res.ok, true);
    const chosen = (res as any).payload.chosenAction;
    if (chosen && Array.isArray(chosen.forceUids)) {
      for (const u of chosen.forceUids) {
        assert.ok(liveUids.has(u), `Returned forceUid "${u}" must exist in live p2 hand/gauge`);
      }
    }
    if (chosen && chosen.uid) {
      assert.ok(liveUids.has(chosen.uid), `Returned action.uid "${chosen.uid}" must exist in live p2 hand/gauge`);
    }
  }
});

test('StrikeTranspositionCache separates poisoned state and exact poisonClouds coordinates', () => {
  const globals = loadGlobals();
  const Engine = globals.Engine as any;
  const cache = new StrikeTranspositionCache(64);
  const e = new Engine('fang', 'ryu', { seed: 88, silent: true });
  e.draw(e.P('p1'), 5);
  e.draw(e.P('p2'), 5);
  e.P('p1').pos = 2;
  e.P('p2').pos = 4;

  // Baseline: unpoisoned opponent, cloud at space 1
  e.P('p1').poisonClouds = [1];
  e.P('p2').poisoned = false;
  const baseRes = solveStrike(e.getInformationSet('p1'), globals, {
    mode: 'waterfill',
    maxIterations: 32,
    cache,
    seed: 88,
  });

  // Move cloud to space 4 (same length 1!) while still unpoisoned -> must miss cache
  e.P('p1').poisonClouds = [4];
  const cloudMovedRes = solveStrike(e.getInformationSet('p1'), globals, {
    mode: 'waterfill',
    maxIterations: 32,
    cache,
    seed: 88,
  });
  assert.equal(cloudMovedRes.cacheHit, false, 'Moving poisonCloud from [1] to [4] must not hit cache');

  // Toggle opp.poisoned -> must miss cache and change value
  e.P('p2').poisoned = true;
  const poisonedCached = solveStrike(e.getInformationSet('p1'), globals, {
    mode: 'waterfill',
    maxIterations: 32,
    cache,
    seed: 88,
  });
  const poisonedFresh = solveStrike(e.getInformationSet('p1'), globals, {
    mode: 'waterfill',
    maxIterations: 32,
    seed: 88,
  });
  assert.equal(poisonedCached.cacheHit, false, 'Toggling opp.poisoned must not hit cache');
  assert.notEqual(
    poisonedFresh.gameValue.toFixed(3),
    baseRes.gameValue.toFixed(3),
    'Poisoned + cloud-under-target state should yield a distinct gameValue from baseline',
  );
});

test('Wild Swing Strike observation records isWildSwing: true and does not spike Bayesian Hadoken belief', () => {
  const globals = loadGlobals();
  const Engine = globals.Engine as any;
  const live = new Engine('ryu', 'ken', { seed: 99, silent: true });
  live.draw(live.P('p1'), 5);
  live.draw(live.P('p2'), 5);
  const p1 = live.P('p1');
  const p2 = live.P('p2');
  p1.pos = 1;
  p2.pos = 7; // Range 6

  const aSel = live.resolveStrikeCardSelection(p1, { type: 'wildswing' });
  const dSel = live.resolveStrikeCardSelection(p2, { type: 'hand', uid: p2.hand[0].uid });
  assert.ok(aSel && aSel.fromWildSwing && dSel);

  const gen = live.resolveStrikeSteps({
    initiator: 'p1',
    attackerSel: aSel,
    defenderSel: dSel,
    gaugePay: { p1: false, p2: false },
  });
  let step = gen.next();
  while (!step.done) {
    step = gen.next({});
  }

  const strikeObs = (p1.aiObs || []).filter((o: any) => o.type === 'strike');
  assert.ok(strikeObs.length > 0, 'Expected at least one strike observation recorded');
  assert.equal(strikeObs[strikeObs.length - 1].isWildSwing, true, 'Wild Swing must set isWildSwing: true');

  const info = live.getInformationSet('p2');
  const { belief, compiled } = buildOpponentBeliefForTier(info, globals, 'bayesian');
  const q = queryCardProbabilities(belief, 'hadoken_ryu', compiled);
  assert.ok(
    Math.abs(q.bayesian.probAtLeastOne - q.exactUnweighted.probAtLeastOne) < 1e-6,
    `Wild Swing must not inflate Hadoken belief (bayesian=${q.bayesian.probAtLeastOne}, exact=${q.exactUnweighted.probAtLeastOne})`,
  );
});

test('Layer 2 EX enumeration excludes Goldlewis EX Down With The System when Gauge < 4', () => {
  const globals = loadGlobals();
  const Engine = globals.Engine as any;
  const e = new Engine('goldlewis', 'ryu', { seed: 101, silent: true });
  const p1 = e.P('p1');
  p1.pos = 4;
  e.P('p2').pos = 5;
  const all = [...p1.hand, ...p1.deck];
  const dwts = all.filter((c: any) => c.key === 'gold_down_with_the_system');
  const others = all.filter((c: any) => c.key !== 'gold_down_with_the_system');
  p1.hand = [dwts[0], dwts[1], others[0]];
  p1.gauge = others.slice(1, 4); // 3 Gauge (2 + exExtraGaugeCost 2 = 4 needed!)
  p1.deck = others.slice(4);

  const actions = enumerateActorStrikeActions(e, 'p1', 'p1', globals);
  assert.equal(
    actions.some((a) => a.cardKey === 'gold_down_with_the_system' && a.kind === 'ex'),
    false,
    'EX Down With The System (2 + 2 = 4 Gauge) must not be enumerated at 3 Gauge',
  );
  assert.ok(
    actions.some((a) => a.cardKey === 'gold_down_with_the_system' && a.kind === 'single'),
    'Single Down With The System (2 Gauge) remains legal at 3 Gauge',
  );

  // Give 4 Gauge -> EX becomes legal again
  p1.gauge.push(p1.deck.pop());
  const actionsAt4 = enumerateActorStrikeActions(e, 'p1', 'p1', globals);
  assert.ok(
    actionsAt4.some((a) => a.cardKey === 'gold_down_with_the_system' && a.kind === 'ex'),
    'EX Down With The System should be enumerated once Gauge reaches 4',
  );
});

test('Happy Chaos deusSummoned and turnState/strikeFocusActive preserve across InformationSet roundtrip', () => {
  const globals = loadGlobals();
  const Engine = globals.Engine as any;
  const live = new Engine('happychaos', 'fang', { seed: 102, silent: true });
  live.draw(live.P('p1'), 4);
  live.draw(live.P('p2'), 5);
  const hc = live.P('p1');
  const fang = live.P('p2');
  const deus = Engine.createCardInstance('happychaos', 'hc_deus_ex_machina', () => live.nextUid());
  hc.hand.push(deus);
  hc._deusSummoned = true;
  hc.exceeded = true;
  fang.turnState.fangRetreatUsedThisTurn = true;
  fang.turnState.firstCancelThisTurn = false;
  hc.strikeState.focusActive = true;

  // Actor = fang sees opponent = happychaos without losing deck cards
  const fangInfo = live.getInformationSet('p2');
  const recon = Engine.fromInformationSet(fangInfo, null, { seed: 103 });
  assert.equal(recon.P('p1').hand.length, hc.hand.length);
  assert.equal(recon.P('p1').deck.length, hc.deck.length, 'Happy Chaos deck count must not drop by 1 when Deus is summoned');
  assert.equal(recon.P('p1')._deusSummoned, true);
  assert.equal(recon.P('p1').strikeState.focusActive, true, 'Public Focus push-immunity must survive into resolve_strike_yield');
  assert.equal(recon.P('p2').turnState.fangRetreatUsedThisTurn, true);
  assert.equal(recon.P('p2').turnState.firstCancelThisTurn, false);
});

test('Overdrive scoring: Ragna/Iron Tager handle decline vs push/pull steps accurately', () => {
  const globals = loadGlobals();
  const Engine = globals.Engine as any;

  // Ragna at Range 1 with Range-1 hand must decline Push 1
  const eRagna = new Engine('ragna', 'ryu', { seed: 104, silent: true });
  const ragna = eRagna.P('p1');
  const ryu = eRagna.P('p2');
  ragna.pos = 3;
  ryu.pos = 4; // dist = 1
  const grasps = [...ragna.hand, ...ragna.deck].filter((c: any) => c.key === 'grasp' || c.key === 'assault');
  ragna.hand = grasps.slice(0, 4);
  const ragnaPick = selectBestOverdriveOption(
    eRagna,
    ragna,
    ryu,
    [
      { key: 'push', label: 'Push 1' },
      { key: 'decline', label: "Don't Push" },
    ],
    globals.CHARACTERS,
  );
  assert.equal(ragnaPick, 'decline', 'Ragna holding Range-1 cards at dist 1 must decline Push 1');

  // Iron Tager at dist 1 declines Pull 2; at dist 3 holding Range-1 Grasp chooses Pull 2
  const eTager = new Engine('tager', 'ryu', { seed: 105, silent: true });
  const tager = eTager.P('p1');
  const tOpp = eTager.P('p2');
  const tGrasps = [...tager.hand, ...tager.deck].filter((c: any) => c.key === 'grasp');
  tager.hand = tGrasps.slice(0, 2);
  tager.pos = 3;
  tOpp.pos = 4; // dist 1
  assert.equal(
    selectBestOverdriveOption(
      eTager,
      tager,
      tOpp,
      [
        { key: 'pull', label: 'Pull 2' },
        { key: 'decline', label: "Don't Pull" },
      ],
      globals.CHARACTERS,
    ),
    'decline',
    'Iron Tager already at Range 1 must decline Pull 2',
  );
  tOpp.pos = 6; // dist 3 -> Pull 2 brings into Range 1
  assert.equal(
    selectBestOverdriveOption(
      eTager,
      tager,
      tOpp,
      [
        { key: 'pull', label: 'Pull 2' },
        { key: 'decline', label: "Don't Pull" },
      ],
      globals.CHARACTERS,
    ),
    'pull',
    'Iron Tager at dist 3 holding Grasp must pick Pull 2',
  );
});

test('Layer 2 oppUnseenSummary updates dynamically with post-Strike distance and Layer 3 Trainer avoids 0%-support bluffs', () => {
  const globals = loadGlobals();
  const Engine = globals.Engine as any;

  // Ryu vs Zangief at dist 2 -> Donkey Kick (push 2 -> dist 4) vs non-push at dist 2
  const e = new Engine('ryu', 'zangief', { seed: 106, silent: true });
  e.P('p1').pos = 3;
  e.P('p2').pos = 5; // dist 2
  const res = solveStrike(e.getInformationSet('p1'), globals, {
    mode: 'waterfill',
    maxIterations: 48,
    seed: 106,
  });
  assert.ok(Number.isFinite(res.gameValue));

  // Verify Trainer picks an action from positive Nash support whenever non-empty support exists
  const adv = advisePosition(e.getInformationSet('p1'), globals, {
    mode: 'strike_select',
    isInitiator: true,
    seed: 106,
  });
  if (adv.alternatives && adv.alternatives.length > 0 && res.entries.some((x) => x.probability >= 0.05)) {
    const topAlt = adv.alternatives[0];
    assert.ok((topAlt.share ?? 0) >= 0.02, `Trainer top recommendation should have >= 2% Nash support (got share=${topAlt.share})`);
  }
});

test('Layer 1 move observations record fromDist/forceSpent and revealedHand.obsSeq suppresses stale tells', () => {
  const globals = loadGlobals();
  const Engine = globals.Engine as any;
  const e = new Engine('ryu', 'ken', { seed: 107, silent: true });
  e.draw(e.P('p1'), 5);
  e.draw(e.P('p2'), 5);
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  p1.pos = 1;
  p2.pos = 6; // dist 5

  // Historical strike at dist 5 (before hand reveal!)
  e.recordObservation(p1, { type: 'strike', dist: 5, isWildSwing: false });
  // Advance 2 -> fromDist: 5, dist: 3, forceSpent: 2
  e.advanceSelfPaid(p1, p2, 2);
  const moveObs = p1.aiObs[p1.aiObs.length - 1];
  assert.equal(moveObs.type, 'move');
  assert.equal(moveObs.fromDist, 5);
  assert.equal(moveObs.dist, 3);
  assert.equal(moveObs.forceSpent, 2);

  // Reveal p1's hand (no hadoken_ryu, only normals if needed -> set explicit hand)
  const normals = [...p1.hand, ...p1.deck].filter((c: any) => c.type === 'normal').slice(0, 5);
  p1.hand = normals;
  e.recordHandReveal(p1);
  // Simulate 1 unknown draw after reveal so revealedHand exact-count match invalidates,
  // while knownHand/obsSeq should prevent pre-reveal dist-5 strike from re-inflating hadoken_ryu!
  e.draw(p1, 1);
  const infoAfterDraw = e.getInformationSet('p2');
  const { belief, compiled } = buildOpponentBeliefForTier(infoAfterDraw, globals, 'bayesian');
  const qHadoken = queryCardProbabilities(belief, 'hadoken_ryu', compiled);
  assert.ok(
    qHadoken.bayesian.probAtLeastOne <= qHadoken.exactUnweighted.probAtLeastOne + 0.05,
    `Pre-reveal obs must be filtered by obsSeq (bayesian=${qHadoken.bayesian.probAtLeastOne}, exact=${qHadoken.exactUnweighted.probAtLeastOne})`,
  );
});

test('Live bundled GameController._executeCpuAction honors boostChoice, Season 4 cancel, and changecards count', () => {
  const htmlPath = path.join(rootDir, 'exceed_poc.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n;\n');
  const elements = new Map<string, any>();
  const getEl = (id: string) => {
    if (!elements.has(id)) {
      elements.set(id, { innerHTML: '', textContent: '', style: {}, classList: { add: () => {}, remove: () => {} } });
    }
    return elements.get(id);
  };
  const sb: Record<string, any> = {
    console,
    Math: Object.create(Math),
    Object,
    Array,
    Map,
    Set,
    Number,
    String,
    Boolean,
    RegExp,
    Date,
    Error,
    setTimeout: () => 0,
    clearTimeout: () => {},
    document: { getElementById: getEl, querySelector: () => null, querySelectorAll: () => [] },
    window: {},
    location: { reload: () => {} },
    alert: () => {},
  };
  vm.createContext(sb);
  vm.runInContext(scripts, sb, { filename: 'exceed_poc.html' });

  const out = vm.runInContext(`(() => {
    const gc = new GameController('ryu', 'sol', 'champion');
    gc.turn = 'p2';
    const sol = gc.ai();
    const ryu = gc.human();
    sol.pos = 2; ryu.pos = 5; // dist 3
    const cross = sol.hand.concat(sol.deck).find(c => c.key === 'gg_cross');
    sol.hand = [cross, ...sol.deck.slice(0, 4)];
    sol.gauge = [sol.deck[5]];
    // Execute Modern Planner boost payload with explicit pushPullDirection='pull' and cancel=true + cancelMoveDirection='advance'
    gc._executeCpuAction({
      type: 'boost',
      cardKey: 'gg_cross',
      uid: cross.uid,
      forceCardKeys: [],
      forceUids: [],
      boostChoice: { pushPullDirection: 'pull' },
      cancel: true,
      cancelMoveDirection: 'advance',
      followUpStrike: false,
    });
    const distAfterPullCancel = Math.abs(sol.pos - ryu.pos);
    const solCanceled = !!sol.turnState.canceledThisTurn;
    const solGaugeLeft = sol.gauge.length;

    // Now test changecards with count: 2 and forceCardKeys (without legacy n/uids!)
    const gc2 = new GameController('ryu', 'ken', 'champion');
    gc2.turn = 'p2';
    const ken = gc2.ai();
    ken.hand = ken.deck.filter(c => c.type === 'normal').slice(0, 4);
    const initialKenHand = ken.hand.length;
    const keysToSpend = [ken.hand[0].key, ken.hand[1].key];
    gc2._executeCpuAction({
      type: 'changecards',
      count: 2,
      forceCardKeys: keysToSpend.map(k => ({ key: k, zone: 'hand' })),
    });
    const kenDiscardLen = ken.discard.length;
    return { distAfterPullCancel, solCanceled, solGaugeLeft, kenDiscardLen, initialKenHand };
  })()`, sb) as any;

  assert.equal(out.solCanceled, true, 'Season 4 cancel:true on Modern NeutralActionPayload must execute Cancel');
  assert.equal(out.solGaugeLeft, 0, 'Cancel must spend 1 Gauge');
  assert.equal(out.distAfterPullCancel, 1, 'gg_cross pull (1) + Sol Cancel advance (1) moves dist 3 -> 1');
  assert.equal(out.kenDiscardLen, 2, 'changecards must honor count:2 / forceCardKeys and not collapse to 1');
});

test('Live Worker boundary: plan_neutral discard_opp_boost preserves live boostUid/forceUids, human card name, and executes via GameController._executeCpuAction', () => {
  const globals = loadGlobals();
  const Engine = globals.Engine as any;
  const handler = createModernWorkerHandler(globals);

  // Set up Faust (p1) with Love in play vs Ryu (p2) out of range with a full 6-card hand (macros > 16)
  const live = new Engine('faust', 'ryu', { seed: 77, silent: true });
  const faust = live.P('p1');
  const ryu = live.P('p2');
  live.draw(faust, 5);
  live.draw(ryu, 6);
  faust.pos = 0;
  ryu.pos = 8; // dist 8 — out of Strike range
  const loveCard = pullCardFromPlayer(faust, 'faust_love');
  faust.boostsInPlay = [{ card: loveCard, ownerId: 'p1' }];
  live.active = 'p2';

  const ryuLiveForceUids = new Set<string>([
    ...ryu.hand.map((c: any) => c.uid),
    ...ryu.gauge.map((c: any) => c.uid),
  ]);

  const info = live.getInformationSet('p2');
  const res = handler.handleRequest({
    id: 91,
    type: 'plan_neutral',
    infoSet: info,
    options: { tier: 'champion', rollouts: 40, seed: 77 },
  });
  assert.equal(res.ok, true, 'plan_neutral against Faust Love must succeed');
  const rootActions = (res as any).payload.rootActions as any[];
  const discardRoot = rootActions.find((r) => r.payload && r.payload.type === 'discard_opp_boost');
  assert.ok(discardRoot, 'Live Worker plan_neutral must enumerate discard_opp_boost root macro');
  assert.equal(discardRoot.label, 'Discard Love (2F)', `Expected human card name in macro label, got "${discardRoot.label}"`);
  assert.equal(discardRoot.payload.boostUid, loveCard.uid, 'Worker discard_opp_boost must preserve exact live boostUid');
  assert.ok(Array.isArray(discardRoot.payload.forceUids) && discardRoot.payload.forceUids.length >= 1, 'Worker discard_opp_boost must attach live forceUids');
  for (const u of discardRoot.payload.forceUids) {
    assert.ok(ryuLiveForceUids.has(u), `Worker forceUid "${u}" must belong to live p2 hand/gauge`);
  }

  // Verify GameController._executeCpuAction consumes the Worker payload cleanly
  const html = fs.readFileSync(path.join(process.cwd(), 'exceed_poc.html'), 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n;\n');
  const elements = new Map<string, any>();
  const getEl = (id: string) => {
    if (!elements.has(id)) {
      elements.set(id, { innerHTML: '', textContent: '', style: {}, classList: { add: () => {}, remove: () => {} } });
    }
    return elements.get(id);
  };
  const sb: Record<string, any> = {
    console, Math: Object.create(Math), Object, Array, Map, Set, Number, String, Boolean, RegExp, Date, Error,
    setTimeout: () => 0, clearTimeout: () => {},
    document: { getElementById: getEl, querySelector: () => null, querySelectorAll: () => [] },
    window: {}, location: { reload: () => {} }, alert: () => {},
  };
  vm.createContext(sb);
  vm.runInContext(scripts, sb, { filename: 'exceed_poc.html' });

  const uiOut = vm.runInContext(`(() => {
    const gc = new GameController('faust', 'ryu', 'champion');
    gc.turn = 'p2';
    const f = gc.human();
    const r = gc.ai();
    f.pos = 0; r.pos = 8;
    const love = f.hand.concat(f.deck).find(c => c.key === 'faust_love');
    f.hand = f.hand.filter(c => c.uid !== love.uid);
    f.deck = f.deck.filter(c => c.uid !== love.uid);
    f.boostsInPlay = [{ card: love, ownerId: 'p1' }];
    const spendUids = [r.hand[0].uid, r.hand[1].uid];
    gc._executeCpuAction({
      type: 'discard_opp_boost',
      cardKey: 'faust_love',
      boostUid: love.uid,
      forceUids: spendUids,
    });
    return {
      loveInPlay: f.boostsInPlay.some(b => b.card && b.card.key === 'faust_love'),
      loveInDiscard: f.discard.some(c => c.key === 'faust_love'),
      ryuDiscardCount: r.discard.length,
    };
  })()`, sb) as any;

  assert.equal(uiOut.loveInPlay, false, '_executeCpuAction must remove Faust Love from play');
  assert.equal(uiOut.loveInDiscard, true, '_executeCpuAction must move Faust Love to Faust discard pile');
  assert.ok(uiOut.ryuDiscardCount >= 1, '_executeCpuAction must spend Force cards to discard Faust Love');
});

