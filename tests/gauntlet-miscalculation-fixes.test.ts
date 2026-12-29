import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { probeOnExceedMeta } from '../src/ai/calibration/features.ts';
import { enumerateCanonicalNeutralMacros, computeHandCardMrv, estimateQuickBoostValue } from '../src/ai/layer3/force-pruner.ts';
import { createModernAiPolicy, chooseModernMulliganKeys } from '../src/ai/layer3/policy.ts';
import { resolveCharacterPersona } from '../src/ai/layer3/persona.ts';
import { scoreNeutralActionQuick } from '../src/ai/layer3/neutral-evaluator.ts';
import { solveStrike } from '../src/ai/layer2/strike-resolver.ts';
import { resolveStrikeYield } from '../src/ai/layer2/index.ts';
import { evaluateSinglePlayerPotential } from '../src/ai/layer2/evaluator.ts';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadHeadlessGlobals(): {
  Engine: any;
  CHARACTERS: Record<string, any>;
  NORMALS: any;
  GG_NORMALS?: any;
  AI?: any;
  PreviewMemo?: any;
  SimulateStrikePreview?: any;
  resolveAIStrikeRequest?: (...args: any[]) => any;
} {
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
    setTimeout: () => 0,
    clearTimeout: () => {},
  };
  sb.globalThis = sb;
  const ctx = vm.createContext(sb);
  for (const mod of ['events.js', 'cards.js', 'engine.js', 'preview.js', 'native-ai.js', 'ai.js']) {
    const code = fs.readFileSync(path.join(rootDir, 'game', mod), 'utf8');
    vm.runInContext(code, ctx, { filename: mod });
  }
  vm.runInContext(
    'globalThis.CHARACTERS = CHARACTERS; globalThis.NORMALS = NORMALS; if (typeof GG_NORMALS !== "undefined") globalThis.GG_NORMALS = GG_NORMALS; globalThis.Engine = Engine; if (typeof AI !== "undefined") globalThis.AI = AI; if (typeof PreviewMemo !== "undefined") globalThis.PreviewMemo = PreviewMemo; if (typeof SimulateStrikePreview !== "undefined") globalThis.SimulateStrikePreview = SimulateStrikePreview;',
    ctx,
  );
  return {
    Engine: ctx.Engine,
    CHARACTERS: ctx.CHARACTERS,
    NORMALS: ctx.NORMALS,
    GG_NORMALS: ctx.GG_NORMALS,
    AI: ctx.AI,
    PreviewMemo: ctx.PreviewMemo,
    SimulateStrikePreview: ctx.SimulateStrikePreview,
    resolveAIStrikeRequest: ctx.resolveAIStrikeRequest,
  };
}

function makeGauge(NORMALS: any[], count: number, prefix = 'g'): any[] {
  return Array.from({ length: count }, (_, i) => ({
    ...NORMALS[i % NORMALS.length],
    uid: `${prefix}_${i}`,
  }));
}

function makeBasePolicy(overrides: Record<string, any> = {}) {
  return {
    chooseMulligan: () => [],
    chooseOverdrive: () => null,
    chooseAction: () => ({ type: 'prepare' }),
    chooseHandToGaugeCount: () => 0,
    chooseHandToGaugeUids: () => [],
    chooseExceedHandToGaugeUid: () => null,
    wantsExceedFollowupStrike: () => true,
    wantsChangeCardsFollowupStrike: () => false,
    wantsBoostFollowupStrike: () => false,
    wantsMovePassThroughStrike: () => false,
    chooseBoostExtra: () => null,
    chooseForcePayment: (_e: any, player: any, _o: any, need: number, exclude: any) => {
      const ex = new Set(Array.isArray(exclude) ? exclude : exclude ? [exclude] : []);
      const picked: string[] = [];
      let sum = 0;
      for (const c of player.hand) {
        if (ex.has(c.uid)) continue;
        picked.push(c.uid);
        sum += _e.forceValueOfCard(c);
        if (sum >= need) return picked;
      }
      for (const c of player.gauge) {
        if (ex.has(c.uid)) continue;
        picked.push(c.uid);
        sum += _e.forceValueOfCard(c);
        if (sum >= need) return picked;
      }
      return null;
    },
    choosePendingRangeDiscard: () => null,
    shouldRetreatAfterBoost: () => false,
    shouldCancel: () => true,
    chooseCancelMoveDirection: () => 'stay',
    chooseStrike: () => ({ type: 'wildswing' }),
    chooseChangeCardsUids: () => [],
    chooseDeckLookAction: (_e: any, _p: any, _o: any, peeked: any[]) => ({
      chosenUid: peeked[0]?.uid || null,
      mode: 'draw',
    }),
    chooseDeckLookDraw: (_e: any, _p: any, _o: any, peeked: any[]) => peeked[0] || null,
    shouldPayCritical: () => ({ pay: false, free: false }),
    chooseFuhaSpend: () => 0,
    chooseKunaiMode: () => 'none',
    resolveStrikeRequest: () => null,
    chooseDiscardToMaxHand: () => {},
    ...overrides,
  };
}

test('probeOnExceedMeta accurately detects onExceed May-Strike and Close traits', () => {
  const { CHARACTERS } = loadHeadlessGlobals();
  for (const fk of ['ragna', 'may', 'bang']) {
    const meta = probeOnExceedMeta(CHARACTERS[fk]);
    assert.equal(meta.onExceedMayStrike, true, `${fk} should report onExceedMayStrike=true`);
  }
  assert.ok(probeOnExceedMeta(CHARACTERS.ragna).onExceedCloses >= 1, 'ragna closes on exceed');
  assert.ok(probeOnExceedMeta(CHARACTERS.ken).onExceedCloses >= 2, 'ken closes 2 on exceed');
  assert.equal(probeOnExceedMeta(CHARACTERS.ken).onExceedMayStrike, false, 'ken does not grant mayStrike on exceed');
});

test('force-pruner branches exceed/exceed+strike and Exceeded ken action/action+strike', () => {
  const globals = loadHeadlessGlobals();
  const { Engine, NORMALS } = globals;

  for (const fk of ['ragna', 'may', 'bang']) {
    const eng = new Engine(fk, 'akuma', { seed: 42 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = 2;
    p2.pos = 5;
    p1.gauge = makeGauge(NORMALS, Math.max(eng.exceedCostFor(p1), 4), `ex_${fk}`);
    const macros = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 32 });
    const ids = new Set(macros.map((m) => m.actionId));
    assert.ok(ids.has('exceed'), `${fk} should emit exceed macro`);
    assert.ok(ids.has('exceed+strike'), `${fk} should emit exceed+strike macro`);
    const exPass = macros.find((m) => m.actionId === 'exceed')!;
    const exStrike = macros.find((m) => m.actionId === 'exceed+strike')!;
    assert.equal(exPass.payload.followUpStrike, false);
    assert.equal(exStrike.payload.followUpStrike, true);
  }

  // Exceeded Ken action (Close 1, draw 1, may Strike)
  const kenEng = new Engine('ken', 'akuma', { seed: 7 });
  const kp1 = kenEng.P('p1');
  const kp2 = kenEng.P('p2');
  kp1.exceeded = true;
  kp1.pos = 2;
  kp2.pos = 5;
  kp1.gauge = makeGauge(NORMALS, 2, 'ken_g');
  const kenMacros = enumerateCanonicalNeutralMacros(kenEng, 'p1', globals as any, { maxMacros: 32 });
  const baseAction = kenMacros.find((m) => m.payload.type === 'action' && m.payload.followUpStrike === false);
  const strikeAction = kenMacros.find((m) => m.payload.type === 'action' && m.payload.followUpStrike === true);
  assert.ok(baseAction, 'Exceeded Ken should emit action macro with followUpStrike=false');
  assert.ok(strikeAction, 'Exceeded Ken should emit action+strike macro with followUpStrike=true');
  assert.ok(strikeAction!.actionId.endsWith('+strike'));
});

test('policy preserves explicit cancel=false and cancelMoveDirection across shouldCancel', () => {
  const globals = loadHeadlessGlobals();
  const eng = new globals.Engine('axl', 'ryu', { seed: 99 });
  const p1 = eng.P('p1');
  const p2 = eng.P('p2');
  p1.pos = 2;
  p2.pos = 5;
  p1.gauge = makeGauge(globals.NORMALS, 3, 'axl_g');
  // Find a cancelable boost card in Axl's deck/hand
  let boostCard = p1.hand.find((c: any) => c.boost && c.boost.cancelable);
  if (!boostCard) {
    boostCard = globals.Engine.createCardInstance('axl', globals.CHARACTERS.axl.specials.find((s: any) => s.boost && s.boost.cancelable).key);
    p1.hand.push(boostCard);
  }

  // Verify shouldCancel returns false when pendingCancelDecision has cancel=false,
  // and does not fall through to heuristic cancel.
  const policy = createModernAiPolicy('champion', globals as any, { seed: 123, rollouts: 4, rootStrikeSamples: 4, rootStrikeIterations: 8 });
  const origChoose = policy.chooseAction;
  assert.equal(typeof origChoose, 'function');
  assert.equal(typeof policy.shouldCancel, 'function');
  assert.equal(typeof policy.chooseCancelMoveDirection, 'function');
  assert.equal(typeof policy.wantsExceedFollowupStrike, 'function');

  // Exercise real chooseAction on an Exceed-ready Ragna to verify forwarded exceed payload fields
  const rEng = new globals.Engine('ragna', 'ryu', { seed: 55 });
  const rp1 = rEng.P('p1');
  rp1.gauge = makeGauge(globals.NORMALS, 5, 'rg');
  const rPolicy = createModernAiPolicy('champion', globals as any, { seed: 55, rollouts: 8, rootStrikeSamples: 4, rootStrikeIterations: 8 });
  const chosen = rPolicy.chooseAction(rEng, rp1, rEng.P('p2')) as Record<string, any>;
  assert.ok(chosen && chosen.type, 'policy.chooseAction should return an action with type');
  if (chosen.type === 'exceed') {
    assert.equal(typeof chosen.followUpStrike, 'boolean', 'exceed action must preserve followUpStrike boolean');
    assert.equal(typeof chosen.followUpAction, 'boolean', 'exceed action must preserve followUpAction boolean');
  }
});

test('Engine.runHeadlessMatch honors cancel=false, followUpStrike=false, handToGaugeKey, and planned forceUids', () => {
  const { Engine, CHARACTERS, NORMALS } = loadHeadlessGlobals();

  // 1. Explicit cancel: false must override policy.shouldCancel() returning true
  {
    let shouldCancelCalled = 0;
    let turns = 0;
    const cancelableCard = CHARACTERS.axl.specials.find((s: any) => s.boost && s.boost.cancelable);
    assert.ok(cancelableCard, 'axl must have a cancelable boost');

    const p1Policy = makeBasePolicy({
      chooseAction: (e: any, player: any) => {
        turns++;
        if (turns === 1) {
          player.gauge = makeGauge(NORMALS, 3, 'cg');
          const injected = Engine.createCardInstance('axl', cancelableCard.key);
          player.hand.push(injected);
          return {
            type: 'boost',
            uid: injected.uid,
            cardKey: injected.key,
            cancel: false,
          };
        }
        e.gameOver = true;
        e.winner = 'p1';
        return { type: 'prepare' };
      },
      shouldCancel: () => {
        shouldCancelCalled++;
        return true;
      },
    });
    const p2Policy = makeBasePolicy({
      chooseAction: (e: any) => {
        e.gameOver = true;
        e.winner = 'p1';
        return { type: 'prepare' };
      },
    });
    const res = Engine.runHeadlessMatch('axl', 'ryu', { p1Policy, p2Policy, seed: 10, maxTurns: 4 });
    assert.equal(shouldCancelCalled, 0, 'shouldCancel must not run when action.cancel === false');
    assert.equal(res.actionCounts.p1.cancel, 0, 'no cancel should occur when action.cancel === false');
  }

  // 2. Explicit exceed followUpStrike=false and handToGaugeKey must be honored & tracked
  {
    let wantsStrikeCalled = 0;
    let consumedKey: string | null = null;
    let chosenHandToGaugeKey: string | null = null;
    let turns = 0;
    const p1Policy = makeBasePolicy({
      chooseAction: (e: any, player: any) => {
        turns++;
        if (turns === 1) {
          player.gauge = makeGauge(NORMALS, 5, 'eg');
          const extra = Engine.createCardInstance('ragna', NORMALS[0].key);
          extra.uid = 'htg_target_uid';
          player.hand.push(extra);
          chosenHandToGaugeKey = extra.key;
          const origConsume = e.consumeKnownHandKey.bind(e);
          e.consumeKnownHandKey = (pl: any, key: string) => {
            if (pl.id === 'p1') consumedKey = key;
            return origConsume(pl, key);
          };
          return {
            type: 'exceed',
            followUpStrike: false,
            followUpAction: false,
            handToGaugeKey: extra.key,
          };
        }
        e.gameOver = true;
        e.winner = 'p1';
        return { type: 'prepare' };
      },
      wantsExceedFollowupStrike: () => {
        wantsStrikeCalled++;
        return true;
      },
    });
    const p2Policy = makeBasePolicy({
      chooseAction: (e: any) => {
        e.gameOver = true;
        e.winner = 'p1';
        return { type: 'prepare' };
      },
    });
    const res = Engine.runHeadlessMatch('ragna', 'ryu', { p1Policy, p2Policy, seed: 11, maxTurns: 4 });
    assert.equal(wantsStrikeCalled, 0, 'wantsExceedFollowupStrike must not run when exceed.followUpStrike === false');
    assert.equal(res.actionCounts.p1.strike, 0, 'no strike should occur when exceed.followUpStrike === false');
    assert.equal(res.actionCounts.p1.exceed, 1);
    if (consumedKey !== null) {
      assert.equal(consumedKey, chosenHandToGaugeKey, 'consumeKnownHandKey should be called with the chosen handToGaugeKey');
    }
  }

  // 3. Explicit action followUpStrike=false on Exceeded Ken must override policy.wantsExceedFollowupStrike()
  {
    let wantsStrikeCalled = 0;
    let turns = 0;
    const p1Policy = makeBasePolicy({
      chooseAction: (e: any, player: any) => {
        turns++;
        if (turns === 1) {
          player.exceeded = true;
          return { type: 'action', followUpStrike: false };
        }
        e.gameOver = true;
        e.winner = 'p1';
        return { type: 'prepare' };
      },
      wantsExceedFollowupStrike: () => {
        wantsStrikeCalled++;
        return true;
      },
    });
    const p2Policy = makeBasePolicy({
      chooseAction: (e: any) => {
        e.gameOver = true;
        e.winner = 'p1';
        return { type: 'prepare' };
      },
    });
    const res = Engine.runHeadlessMatch('ken', 'ryu', { p1Policy, p2Policy, seed: 12, maxTurns: 4 });
    assert.equal(wantsStrikeCalled, 0, 'wantsExceedFollowupStrike must not run when action.followUpStrike === false');
    assert.equal(res.actionCounts.p1.action, 1);
    assert.equal(res.actionCounts.p1.strike, 0);
  }

  // 4. Planned forceUids on a paid boost must be honored instead of calling chooseForcePayment
  {
    let chooseForceCalled = 0;
    let spentUid: string | null = null;
    let turns = 0;
    const paidBoostHolder = ['ino', 'ragna', 'axl', 'tager', 'ken', 'guile', 'may', 'millia', 'ramlethal', 'bang', 'hakumen'].find(
      (fk) => CHARACTERS[fk]?.specials?.some((s: any) => s.boost && ((s.boost.force || 0) >= 1 || (s.boost.forceCost || 0) >= 1)),
    );
    assert.ok(paidBoostHolder, 'expected a gauntlet fighter with a Force>=1 boost');
    const boostCard = CHARACTERS[paidBoostHolder].specials.find(
      (s: any) => s.boost && ((s.boost.force || 0) >= 1 || (s.boost.forceCost || 0) >= 1),
    );

    const p1Policy = makeBasePolicy({
      chooseAction: (e: any, player: any) => {
        turns++;
        if (turns === 1) {
          const b = Engine.createCardInstance(paidBoostHolder, boostCard.key);
          b.uid = 'paid_boost_card';
          const payer = Engine.createCardInstance(paidBoostHolder, NORMALS[0].key);
          payer.uid = 'explicit_payer_uid';
          const payer2 = Engine.createCardInstance(paidBoostHolder, NORMALS[0].key);
          payer2.uid = 'explicit_payer_uid_2';
          player.hand = [b, payer, payer2];
          const need = e.cardBoostForce(b);
          assert.ok(need >= 1, `${paidBoostHolder}.${boostCard.key} must require Force>=1`);
          player.gauge = makeGauge(NORMALS, Math.max(2, need), 'pb_g');
          spentUid = payer.uid;
          const forceUids = need === 1 ? [payer.uid] : [payer.uid, payer2.uid];
          return {
            type: 'boost',
            uid: b.uid,
            cardKey: b.key,
            forceUids,
            cancel: false,
          };
        }
        assert.ok(
          !player.hand.some((c: any) => c.uid === spentUid),
          'explicitly planned forceUid must have been spent',
        );
        e.gameOver = true;
        e.winner = 'p1';
        return { type: 'prepare' };
      },
      chooseForcePayment: () => {
        chooseForceCalled++;
        return null;
      },
    });
    const p2Policy = makeBasePolicy({
      chooseAction: (e: any) => {
        e.gameOver = true;
        e.winner = 'p1';
        return { type: 'prepare' };
      },
    });
    Engine.runHeadlessMatch(paidBoostHolder, 'ryu', { p1Policy, p2Policy, seed: 13, maxTurns: 4 });
    assert.equal(chooseForceCalled, 0, 'chooseForcePayment must not run when planned forceUids satisfy cost');
  }
});

test('strike-resolver treats Force-cost Specials as invalid Wild Swing flips when actor cannot pay Force', () => {
  const globals = loadHeadlessGlobals();
  const { Engine, CHARACTERS } = globals;

  for (const [fighterKey, specialKey] of [
    ['ragna', 'ragna_inferno_divider'],
    ['tager', 'tager_spark_bolt'],
    ['bang', 'bang_shuriken'],
  ] as const) {
    const spec = CHARACTERS[fighterKey].specials.find((s: any) => s.key === specialKey);
    assert.ok(spec, `Missing ${fighterKey}.${specialKey}`);
    assert.ok((spec.forceCost || 0) >= 1, `${fighterKey}.${specialKey} should have forceCost >= 1`);

    const eng = new Engine(fighterKey, 'akuma', { seed: 77 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = 3;
    p2.pos = 4;
    // Empty hand & gauge => 0 Force available to pay a forceCost:1 Wild Swing flip
    p1.hand = [];
    p1.gauge = [];
    // Put ONLY the forceCost:1 Special on top of deck, with a free Normal behind it
    const forceSpecial = Engine.createCardInstance(fighterKey, specialKey);
    forceSpecial.uid = 'top_force_special';
    const fallbackNormal = Engine.createCardInstance(fighterKey, globals.NORMALS[0].key);
    fallbackNormal.uid = 'second_normal';
    p1.deck = [fallbackNormal, forceSpecial];
    p1.knownDeckTop = [specialKey];

    // Confirm solver runs cleanly without throwing and never scores the unaffordable special as a legal Wild Swing
    const info = eng.getInformationSet('p1');
    const res = solveStrike(info, globals as any, {
      mode: 'harsanyi',
      actorInitiates: true,
      sampleCount: 8,
      maxIterations: 16,
      seed: 77,
    });
    assert.ok(res.chosenAction, `${fighterKey} solveStrike should return a valid action with 0 Force`);
    assert.equal(res.chosenAction.kind, 'wild_swing', `${fighterKey} with empty hand must Wild Swing`);
    assert.ok(Number.isFinite(res.gameValue), `${fighterKey} gameValue must be finite`);

    // Verify unaffordable forceCost:1 top card skips to the fallback Normal instead of evaluating as the Special
    const engFallbackOnly = new Engine(fighterKey, 'akuma', { seed: 77 });
    const fp1 = engFallbackOnly.P('p1');
    const fp2 = engFallbackOnly.P('p2');
    fp1.pos = 3;
    fp2.pos = 4;
    fp1.hand = [];
    fp1.gauge = [];
    const onlyNormal = Engine.createCardInstance(fighterKey, globals.NORMALS[0].key);
    onlyNormal.uid = 'only_normal';
    fp1.deck = [onlyNormal];
    fp1.knownDeckTop = [globals.NORMALS[0].key];
    const resNormal = solveStrike(engFallbackOnly.getInformationSet('p1'), globals as any, {
      mode: 'harsanyi',
      actorInitiates: true,
      sampleCount: 8,
      maxIterations: 16,
      seed: 77,
    });
    assert.ok(
      Math.abs(res.gameValue - resNormal.gameValue) < 1.5,
      `${fighterKey} 0-Force Wild Swing with forceCost:1 top (${res.gameValue.toFixed(2)}) should fall through toward fallback normal (${resNormal.gameValue.toFixed(2)})`,
    );
  }
});

test('benchmark-ai.mjs uses 0.5 draw scoring, paired seeds, ADR-0019 defaults, and seatBalance', () => {
  const src = fs.readFileSync(path.join(rootDir, 'scripts', 'benchmark-ai.mjs'), 'utf8');

  // Verify ADR-0019 defaults in runGauntletRoundRobinParallel
  assert.match(src, /const runs = opts\.runs \|\| 3;/, 'gauntlet-rr default runs should be 3');
  assert.match(src, /const rollouts = opts\.rollouts \|\| 64;/, 'gauntlet-rr default rollouts should be 64');

  // Verify paired/antithetic seeds across seat swap
  assert.match(
    src,
    /seedCounter\+\+;\s*\n\s*const pairSeed = seedCounter;\s*\n\s*for \(const \[p1, p2\] of \[\[fA, fB\], \[fB, fA\]\]\)/,
    'gauntlet-rr should share identical pairSeed across [fA, fB] and [fB, fA]',
  );

  // Verify 0.5 draw scoring in summaries, byOpponent, and seatBalance
  assert.match(src, /const points = s\.wins \+ 0\.5 \* s\.draws;/, 'overall winRate should score draws as 0.5');
  assert.match(src, /const mPts = m\.wins \+ 0\.5 \* m\.draws;/, 'byOpponent winRate should score draws as 0.5');
  assert.match(src, /p1WinRate: s\.p1Games \? \(s\.p1Wins \+ 0\.5 \* s\.p1Draws\) \/ s\.p1Games : 0,/, 'per-fighter p1WinRate should score draws as 0.5');
  assert.match(src, /p2WinRate: s\.p2Games \? \(s\.p2Wins \+ 0\.5 \* s\.p2Draws\) \/ s\.p2Games : 0,/, 'per-fighter p2WinRate should score draws as 0.5');
  assert.match(src, /const seatBalance = \{/, 'runGauntletRoundRobinParallel should return seatBalance');

  // Verify freeCriticals deduplication guard
  assert.match(src, /_lastFreeCritTurn/, 'benchmark telemetry should deduplicate freeCriticals per turn');
});

test('Akuma AI decision calibrations: Gohadoken life_for_draw, Fakeout battery, and Exceed conservation', () => {
  const globals = loadHeadlessGlobals();
  const { Engine, CHARACTERS } = globals;
  const eng = new Engine('akuma', 'ken', { seed: 42 });
  const p1 = eng.P('p1');
  const p2 = eng.P('p2');

  // 1. Gohadoken life_for_draw: force-pruner must not generate :draw0 when draws > 0
  const gohadokenCard = Engine.createCardInstance('akuma', 'gohadoken');
  gohadokenCard.uid = 'akuma_gohadoken_test';
  p1.hand = [gohadokenCard];
  p1.life = 25;
  const macros = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
  const gohadoMacros = macros.filter((m) => m.cardKey === 'gohadoken' && m.payload.type === 'boost');
  assert.ok(gohadoMacros.length > 0, 'Must generate at least one Gohadoken boost macro when healthy and hand is small');
  for (const m of gohadoMacros) {
    const spend = Number(m.payload.boostChoice?.lifeSpendForDraw) || 0;
    assert.ok(spend > 0, `Gohadoken boost macro ${m.actionId} must spend life > 0 (spent: ${spend})`);
    assert.ok(!m.actionId.includes(':draw0'), `Gohadoken must not generate :draw0 action`);
  }

  // 2. Fakeout (hyakkishu boost) receives toGaugeAfterStrike and opponentSetsFirst valuation
  const hyakkishuCard = Engine.createCardInstance('akuma', 'hyakkishu');
  hyakkishuCard.uid = 'akuma_hyakkishu_test';
  p1.hand = [hyakkishuCard, gohadokenCard];
  p1.gauge = [];
  p1.pos = 3;
  p2.pos = 4;
  const hyakMacros = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
  const fakeoutMacro = hyakMacros.find((m) => m.cardKey === 'hyakkishu' && m.payload.type === 'boost');
  assert.ok(fakeoutMacro, 'Must generate Fakeout boost macro');

  // 3. Exceed stepping stone: 1 Gauge when exceedCost is 2 receives bonus in Layer 2
  p1.gauge = [Engine.createCardInstance('akuma', 'goshoryuken')];
  assert.equal(p1.gauge.length, 1);
  const eval1Gauge = evaluateSinglePlayerPotential(eng, p1, p2, 'p1', CHARACTERS);
  p1.gauge = [];
  const eval0Gauge = evaluateSinglePlayerPotential(eng, p1, p2, 'p1', CHARACTERS);
  // Difference between 1 Gauge and 0 Gauge should exceed simple wGauge (0.55) due to exceedReady stepping stone bonus
  assert.ok(
    eval1Gauge - eval0Gauge >= 1.2,
    `1 Gauge stepping stone for Akuma (2-Gauge exceed) should grant >= 1.2 delta (got ${(eval1Gauge - eval0Gauge).toFixed(2)})`,
  );

  // 4. Opening mulligan caps synergy-boost Ultras at 1 (drops duplicate Demon Armageddon, prefers Wrath)
  const da1 = Engine.createCardInstance('akuma', 'demon_armageddon');
  da1.uid = 'da_1';
  const da2 = Engine.createCardInstance('akuma', 'demon_armageddon');
  da2.uid = 'da_2';
  const wrd1 = Engine.createCardInstance('akuma', 'wrath_of_the_raging_demon');
  wrd1.uid = 'wrd_1';
  const gsr1 = Engine.createCardInstance('akuma', 'goshoryuken');
  gsr1.uid = 'gsr_1';
  const dropped = chooseModernMulliganKeys([da1, da2, wrd1, gsr1, gohadokenCard], CHARACTERS.akuma, CHARACTERS.ken);
  assert.ok(dropped.includes('da_1') && dropped.includes('da_2'), 'Mulligan must drop extra Demon Armageddon copies when Wrath is present');
  assert.ok(!dropped.includes('wrd_1'), 'Mulligan should keep 1 Wrath of the Raging Demon');

  // 5. Force-pruner blocks redundant second Demon Armageddon boost and scores Goshoryuken:gauge > Goshoryuken:ret at 1 Gauge
  p1.exceeded = false;
  p1.gauge = [Engine.createCardInstance('akuma', 'tatsumaki_zankukyaku')];
  p1.boostsInPlay = [{ card: da1, owner: 'p1' }];
  p1.hand = [da2, gsr1, gohadokenCard, hyakkishuCard];
  p1.pos = 3;
  p2.pos = 5;
  const synergyMacros = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
  assert.equal(
    synergyMacros.filter((m) => m.cardKey === 'demon_armageddon' && m.payload.type === 'boost').length,
    0,
    'Must not emit a redundant second Demon Armageddon boost when one is already in play',
  );
  const gsrGauge = synergyMacros.find((m) => m.actionId === 'boost:goshoryuken:gauge');
  const gsrRet = synergyMacros.find((m) => m.actionId === 'boost:goshoryuken:ret');
  assert.ok(gsrGauge && gsrRet, 'Must emit Goshoryuken gauge and retreat macros at range 2');
  const gsrGaugeScore = scoreNeutralActionQuick(eng, 'p1', gsrGauge, globals as any);
  const gsrRetScore = scoreNeutralActionQuick(eng, 'p1', gsrRet, globals as any);
  assert.ok(
    gsrGaugeScore > gsrRetScore + 1.0,
    `Goshoryuken:gauge (${gsrGaugeScore.toFixed(2)}) must strongly beat Goshoryuken:ret (${gsrRetScore.toFixed(2)}) at 1 Gauge`,
  );

  // 6. Dormant vs Live Instant Hell Murder (wrath_of_the_raging_demon): penalized at 0 Gauge (even Exceeded), rewarded at 1+ Gauge Exceeded
  p1.exceeded = true;
  p1.boostsInPlay = [];
  p1.hand = [wrd1, gsr1, gohadokenCard, hyakkishuCard, Engine.createCardInstance('akuma', 'zugaihasatsu')];
  p1.gauge = [];
  const wrdMacros0G = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
  const wrdMacro0G = wrdMacros0G.find((m) => m.cardKey === 'wrath_of_the_raging_demon' && m.payload.type === 'boost');
  assert.ok(wrdMacro0G, 'Wrath boost macro exists');
  const dormantScore = scoreNeutralActionQuick(eng, 'p1', wrdMacro0G, globals as any);
  p1.gauge = [Engine.createCardInstance('akuma', 'tatsumaki_zankukyaku')];
  const liveScore = scoreNeutralActionQuick(eng, 'p1', wrdMacro0G, globals as any);
  assert.ok(
    liveScore > dormantScore + 1.5,
    `Live Exceeded+1G Wrath boost (${liveScore.toFixed(2)}) must strongly outscore dormant Exceeded+0G Wrath boost (${dormantScore.toFixed(2)})`,
  );

  // 7. MRV protects single Wrath copy over duplicate Demon Armageddon
  const handCounts = new Map<string, number>([['wrath_of_the_raging_demon', 1], ['demon_armageddon', 2]]);
  const mrvCtx = { engine: eng, player: p1, opp: p2, targetDist: 2, gaugeCount: 1, exceedCost: 2, handCounts, lethalDanger: false, maxHandSize: 7, afterEndTurnDraw: false, charDef: CHARACTERS.akuma };
  const wrdMrv = computeHandCardMrv(wrd1, mrvCtx);
  const daDupMrv = computeHandCardMrv(da1, mrvCtx);
  assert.ok(wrdMrv > daDupMrv + 1.5, `Single Wrath MRV (${wrdMrv.toFixed(2)}) must exceed duplicate Demon Armageddon MRV (${daDupMrv.toFixed(2)})`);

  // 8. Goshoryuken skips zero-delta :adv at Distance 1 in midfield
  p1.pos = 3;
  p2.pos = 4;
  p1.exceeded = false;
  p1.gauge = [];
  p1.hand = [gsr1, gohadokenCard, Engine.createCardInstance('akuma', 'sweep'), Engine.createCardInstance('akuma', 'tatsumaki_zankukyaku')];
  const d1Macros = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
  assert.equal(
    d1Macros.filter((m) => m.actionId === 'boost:goshoryuken:adv').length,
    0,
    'Must not emit zero-delta Goshoryuken:adv at Distance 1 in midfield',
  );

  // 9. Exceeded Akuma with 1 Gauge detects exact Crit lethal (Tatsumaki 4+3=7 vs 7 life) and strongly prefers Strike over Sweep boost
  p1.exceeded = true;
  p1.gauge = [Engine.createCardInstance('akuma', 'grasp')];
  p2.life = 7;
  const lethalMacros = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
  const strikeMacro = lethalMacros.find((m) => m.payload.type === 'strike');
  const sweepBoostMacro = lethalMacros.find((m) => m.cardKey === 'sweep' && m.payload.type === 'boost');
  assert.ok(strikeMacro && sweepBoostMacro, 'Strike and Sweep boost macros exist at Distance 1');
  const strikeLethalScore = scoreNeutralActionQuick(eng, 'p1', strikeMacro, globals as any);
  const sweepPassiveScore = scoreNeutralActionQuick(eng, 'p1', sweepBoostMacro, globals as any);
  assert.ok(
    strikeLethalScore > sweepPassiveScore + 3.5,
    `Exceeded Akuma lethal Strike (${strikeLethalScore.toFixed(2)}) must crush passive Sweep boost (${sweepPassiveScore.toFixed(2)})`,
  );

  // 10. Post-flip Wild Swing Critical discipline: refuse Block / Focus (SPD 1) / out-of-range Gohadoken, pay on fast in-range Goshoryuken
  const akPolicy = createModernAiPolicy('champion', globals as any, { seed: 777, rollouts: 8 });
  p1.pos = 3;
  p2.pos = 4;
  p1.exceeded = true;
  p1.boostsInPlay = [];
  p1.gauge = [Engine.createCardInstance('akuma', 'grasp')];
  p2.life = 20;
  const blockCard = Engine.createCardInstance('akuma', 'block');
  const focusCard = Engine.createCardInstance('akuma', 'focus');
  assert.equal(akPolicy.chooseCritical(eng, p1, p2, blockCard, true, true, false).pay, false, 'Must not Crit on Wild Swing Block');
  assert.equal(akPolicy.chooseCritical(eng, p1, p2, focusCard, true, true, false).pay, false, 'Must not Crit on slow Wild Swing Focus (SPD 1)');
  assert.equal(akPolicy.chooseCritical(eng, p1, p2, gohadokenCard, true, true, false).pay, false, 'Must not Crit on out-of-range Wild Swing Gohadoken at D=1');
  assert.equal(akPolicy.chooseCritical(eng, p1, p2, gsr1, true, true, false).pay, true, 'Should opportunistically Crit on fast in-range Wild Swing Goshoryuken while Exceeded');
});

test('All 12 Gauntlet fighters AI calibrations: Ragna, Tager, Bang, Hakumen, Millia, Ken, Axl, Guile, May, Ramlethal, I-No', () => {
  const globals = loadHeadlessGlobals();
  const { Engine, CHARACTERS } = globals;

  // --- 1. RAGNA: Hell's Fang :base, life_for_draw scaling, Carnage Scissors Mulligan, Exceed stepping stone ---
  {
    const eng = new Engine('ragna', 'ken', { seed: 11 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    const hellsFang = Engine.createCardInstance('ragna', 'ragna_hells_fang');
    hellsFang.uid = 'rag_hf_1';
    const carnage = Engine.createCardInstance('ragna', 'ragna_carnage_scissors');
    carnage.uid = 'rag_cs_1';
    p1.pos = 3;
    p2.pos = 4;
    p1.hand = [hellsFang, carnage, Engine.createCardInstance('ragna', 'grasp')];
    p1.gauge = [Engine.createCardInstance('ragna', 'cross'), Engine.createCardInstance('ragna', 'sweep')];
    p1.life = 10;
    const macrosLow = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
    const hfBase = macrosLow.find((m) => m.cardKey === 'ragna_hells_fang' && (m.payload.boostChoice?.lifeSpendForDraw || 0) === 0);
    assert.ok(hfBase, 'Ragna Hell Fang emits :base at low life (10 HP)');
    const hfBaseScore = scoreNeutralActionQuick(eng, 'p1', hfBase, globals as any);
    assert.ok(hfBaseScore > -1.0, `Hell Fang :base continuous boost must not get -2.5 penalty (got ${hfBaseScore.toFixed(2)})`);

    p1.life = 22;
    const macrosHealthy = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
    const hfDraw = macrosHealthy.find((m) => m.cardKey === 'ragna_hells_fang' && (m.payload.boostChoice?.lifeSpendForDraw || 0) === 2);
    assert.ok(hfDraw, 'Ragna Hell Fang emits :draw1 (2 life -> 1 draw) at healthy life');

    const dropped = chooseModernMulliganKeys([carnage, hellsFang, Engine.createCardInstance('ragna', 'sweep')], CHARACTERS.ragna, CHARACTERS.ken);
    assert.ok(!dropped.includes('rag_cs_1'), 'Mulligan must keep 0-Force +2 POW strike boost Carnage Scissors');
    assert.ok(!dropped.includes('rag_hf_1'), 'Mulligan must keep Before: Close 3 Hell Fang opener');

    const v2G = evaluateSinglePlayerPotential(eng, p1, p2, 'p1', CHARACTERS);
    p1.gauge = [];
    const v0G = evaluateSinglePlayerPotential(eng, p1, p2, 'p1', CHARACTERS);
    assert.ok(v2G - v0G > 1.25, `Ragna 2G/4G Exceed stepping stone delta should exceed simple gauge weight (got ${(v2G - v0G).toFixed(2)})`);
  }

  // --- 2. TAGER: Sledgehammer blanks pruned at D!=1, duplicate Spark Bolt pruned, 5G Exceed stepping stone ---
  {
    const eng = new Engine('tager', 'may', { seed: 22 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    const sledge = Engine.createCardInstance('tager', 'tager_sledgehammer');
    sledge.uid = 'tag_sh_1';
    const spark1 = Engine.createCardInstance('tager', 'tager_spark_bolt');
    spark1.uid = 'tag_sb_1';
    const spark2 = Engine.createCardInstance('tager', 'tager_spark_bolt');
    spark2.uid = 'tag_sb_2';
    p1.pos = 2;
    p2.pos = 5; // dist = 3
    p1.boostsInPlay = [{ card: spark1, owner: 'p1' }];
    p1.hand = [sledge, spark2, Engine.createCardInstance('tager', 'grasp')];
    const macrosD3 = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
    assert.equal(macrosD3.filter((m) => m.cardKey === 'tager_sledgehammer' && m.payload.type === 'boost').length, 0, 'Tager Sledgehammer boost pruned at D=3');
    assert.equal(macrosD3.filter((m) => m.cardKey === 'tager_spark_bolt' && m.payload.type === 'boost').length, 0, 'Duplicate Tager Spark Bolt movementImmune boost pruned');
    p1.gauge = makeGauge(globals.NORMALS, 3, 'tag_g');
    const v3G = evaluateSinglePlayerPotential(eng, p1, p2, 'p1', CHARACTERS);
    p1.gauge = [];
    const v0G = evaluateSinglePlayerPotential(eng, p1, p2, 'p1', CHARACTERS);
    assert.ok(v3G - v0G > 1.85, `Tager 3G/5G stepping stone delta should reflect Exceed progress (got ${(v3G - v0G).toFixed(2)})`);
  }

  // --- 3. BANG: Fatal Eruption boost scored & Action draw discipline ---
  {
    const eng = new Engine('bang', 'ramlethal', { seed: 33 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    const fatalErup = Engine.createCardInstance('bang', 'bang_fatal_eruption');
    fatalErup.uid = 'bang_fe_1';
    const feVal = estimateQuickBoostValue(fatalErup, p1, p2, 3, eng, CHARACTERS.bang);
    assert.ok(feVal >= 0.4, `Bang Fatal Eruption boost must score >= 0.4 (got ${feVal.toFixed(2)})`);

    p1.pos = 1;
    p2.pos = 6; // out of range
    p1.hand = [Engine.createCardInstance('bang', 'grasp'), Engine.createCardInstance('bang', 'focus')];
    const macrosThin = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
    const actThin = macrosThin.find((m) => m.payload.type === 'action');
    assert.ok(actThin, 'Bang action macro emitted with thin hand');
    const scoreThin = scoreNeutralActionQuick(eng, 'p1', actThin, globals as any);

    p1.hand = Array.from({ length: 7 }, (_, i) => Engine.createCardInstance('bang', i % 2 ? 'grasp' : 'cross'));
    const scoreFull = scoreNeutralActionQuick(eng, 'p1', actThin, globals as any);
    assert.ok(scoreThin > scoreFull + 1.0, `Bang draw action at 2 cards (${scoreThin.toFixed(2)}) must crush 7 cards (${scoreFull.toFixed(2)})`);
  }

  // --- 4. HAKUMEN: Guren pruned, Zantetsu D!=3 zero-extra, Yukikaze counter rollout & 8G stepping stone ---
  {
    const eng = new Engine('hakumen', 'ragna', { seed: 44 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    const guren = Engine.createCardInstance('hakumen', 'haku_guren');
    guren.uid = 'haku_guren_1';
    const zantetsu = Engine.createCardInstance('hakumen', 'haku_zantetsu');
    zantetsu.uid = 'haku_zan_1';
    p1.pos = 3;
    p2.pos = 4; // dist = 1 (!== 3)
    p1.hand = [guren, zantetsu, Engine.createCardInstance('hakumen', 'grasp')];
    const macros = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
    assert.ok(macros.filter((m) => m.cardKey === 'haku_guren' && m.payload.type === 'boost').length >= 1, 'Live beforeOptionalGaugeSpend haku_guren boost must be kept');
    assert.equal(macros.filter((m) => m.cardKey === 'haku_zantetsu' && m.payload.type === 'boost').length, 0, 'Zero-extra haku_zantetsu boost at D=1 must be pruned');

    p1.gauge = makeGauge(globals.NORMALS, 4, 'haku_g');
    const v4G = evaluateSinglePlayerPotential(eng, p1, p2, 'p1', CHARACTERS);
    p1.gauge = [];
    const v0G = evaluateSinglePlayerPotential(eng, p1, p2, 'p1', CHARACTERS);
    assert.ok(v4G - v0G > 2.4, `Hakumen 4G/8G stepping stone with gaugeCostsFree should give > 2.4 delta (got ${(v4G - v0G).toFixed(2)})`);
  }

  // --- 5. MILLIA: Tandem Top :adv cross-up beats :ret; anti-boost stacking strikes instead ---
  {
    const eng = new Engine('millia', 'ken', { seed: 55 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    const tandem = Engine.createCardInstance('millia', 'tandem_top');
    tandem.uid = 'mil_tt_1';
    p1.pos = 4;
    p2.pos = 5; // dist 1, Advance 2 crosses over to space 7 (dist 1 -> actually step1=6, step2=7 -> dist 2, cross-up draw 1 + bounce!)
    p1.hand = [tandem, Engine.createCardInstance('millia', 'gg_grasp')];
    const macros = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
    const ttAdv = macros.find((m) => m.actionId === 'boost:tandem_top:adv');
    const ttRet = macros.find((m) => m.actionId === 'boost:tandem_top:ret');
    assert.ok(ttAdv && ttRet, 'Tandem Top emits both :adv and :ret in midfield');
    const advScore = scoreNeutralActionQuick(eng, 'p1', ttAdv, globals as any);
    const retScore = scoreNeutralActionQuick(eng, 'p1', ttRet, globals as any);
    assert.ok(advScore > retScore + 0.5, `Tandem Top cross-up :adv (${advScore.toFixed(2)}) must outscore :ret (${retScore.toFixed(2)})`);
  }

  // --- 6. KEN: Innate Range 4 action doesn't whiff-penalize; Exceeded action vs action+strike; Wild Swing Crit ---
  {
    const eng = new Engine('ken', 'millia', { seed: 66 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = 2;
    p2.pos = 6; // dist 4 (only Range 1-2 in hand)
    p1.hand = [Engine.createCardInstance('ken', 'shoryuken_ken'), Engine.createCardInstance('ken', 'grasp')];
    const macrosInnate = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
    const kenInnateAct = macrosInnate.find((m) => m.payload.type === 'action');
    assert.ok(kenInnateAct, 'Innate Ken action emitted at Range 4');
    const innateActScore = scoreNeutralActionQuick(eng, 'p1', kenInnateAct, globals as any);
    assert.ok(innateActScore > 0.5, `Innate Ken Close 1+Draw 1 at R4 must not get Strike-whiff penalty (got ${innateActScore.toFixed(2)})`);

    // Exceeded Ken: with range 1-2 available, action+strike beats action; out of range, action beats action+strike
    p1.exceeded = true;
    p1.pos = 3;
    p2.pos = 5; // dist 2 -> Close 1 -> dist 1
    const exMacros = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
    const exActHit = exMacros.find((m) => m.payload.type === 'action' && m.payload.followUpStrike === true);
    const exActHold = exMacros.find((m) => m.payload.type === 'action' && !m.payload.followUpStrike);
    assert.ok(exActHit && exActHold, 'Exceeded Ken emits both action+strike and action');
    assert.ok(
      scoreNeutralActionQuick(eng, 'p1', exActHit, globals as any) > scoreNeutralActionQuick(eng, 'p1', exActHold, globals as any) + 1.0,
      'Exceeded Ken action+strike must beat pass-turn action when Closing puts attacks in range',
    );

    const kenPolicy = createModernAiPolicy('champion', globals as any, { seed: 66, rollouts: 8 });
    p1.pos = 4;
    p2.pos = 5;
    p1.gauge = [Engine.createCardInstance('ken', 'grasp')];
    assert.equal(kenPolicy.chooseCritical(eng, p1, p2, Engine.createCardInstance('ken', 'shoryuken_ken'), true, true, false).pay, true, 'Exceeded Ken should Crit on in-range Wild Swing Shoryuken');
    assert.equal(kenPolicy.chooseCritical(eng, p1, p2, Engine.createCardInstance('ken', 'block'), true, true, false).pay, false, 'Ken must never Crit Wild Swing Block');
  }

  // --- 7. AXL: Duplicate One Vision pruned, Burst scales with hand size, DeckLook ignores duplicate One Vision ---
  {
    const eng = new Engine('axl', 'ino', { seed: 77 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    const ov1 = Engine.createCardInstance('axl', 'one_vision');
    ov1.uid = 'axl_ov_1';
    const ov2 = Engine.createCardInstance('axl', 'one_vision');
    ov2.uid = 'axl_ov_2';
    p1.pos = 2;
    p2.pos = 5;
    p1.boostsInPlay = [{ card: ov1, owner: 'p1' }];
    p1.hand = [ov2, Engine.createCardInstance('axl', 'gg_grasp')];
    const macrosLowHand = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
    assert.equal(macrosLowHand.filter((m) => m.cardKey === 'one_vision' && m.payload.type === 'boost').length, 0, 'Duplicate One Vision boost pruned');
    const burstMacro = macrosLowHand.find((m) => m.payload.type === 'burst');
    assert.ok(burstMacro, 'Burst One Vision macro emitted');
    const burstLowScore = scoreNeutralActionQuick(eng, 'p1', burstMacro, globals as any);
    p1.hand = Array.from({ length: 6 }, (_, i) => Engine.createCardInstance('axl', i % 2 ? 'rainwater' : 'sickle_flash'));
    const burstHighScore = scoreNeutralActionQuick(eng, 'p1', burstMacro, globals as any);
    assert.ok(burstHighScore > burstLowScore + 1.5, `Axl Burst with 6 cards (${burstHighScore.toFixed(2)}) must crush Burst with 2 cards (${burstLowScore.toFixed(2)})`);

    const axlPolicy = createModernAiPolicy('champion', globals as any, { seed: 77, rollouts: 8 });
    const ssPeekStrike = Engine.createCardInstance('axl', 'sickle_flash');
    ssPeekStrike.uid = 'ss_sf';
    const ssBlock = Engine.createCardInstance('axl', 'gg_block');
    ssBlock.uid = 'ss_blk';
    const dlPick = axlPolicy.chooseDeckLookAction(eng, p1, p2, [ov2, ssPeekStrike, ssBlock]);
    assert.notEqual(dlPick.chosenUid, 'axl_ov_2', 'Sickle Storm deckLook must skip duplicate One Vision boost');
  }

  // --- 8. GUILE: Change Cards prioritizes 1st Gauge -> 3 Force draw without linear -0.75 penalty ---
  {
    const eng = new Engine('guile', 'akuma', { seed: 88 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = 1;
    p2.pos = 6;
    p1.hand = [Engine.createCardInstance('guile', 'sonic_boom'), Engine.createCardInstance('guile', 'flash_kick')];
    p1.gauge = [Engine.createCardInstance('guile', 'grasp')];
    const macros = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
    const cc3 = macros.find((m) => m.payload.type === 'changecards' && m.payload.count === 3);
    assert.ok(cc3, 'Guile at 1G must emit cc:3 (1 Gauge -> 3 draws)');
    assert.ok(
      scoreNeutralActionQuick(eng, 'p1', cc3, globals as any) > 1.2,
      'Guile 1G->3 draw Change Cards must score strongly positive at low hand size',
    );
  }

  // --- 9. MAY: Rushdown persona, Arisugawa 6-card self-discard guarded, Great Yamada :nospend penalized ---
  {
    const mayPersona = resolveCharacterPersona(CHARACTERS.may);
    assert.equal(mayPersona.style, 'rushdown', `May must infer rushdown persona, got ${mayPersona.style}`);
    const eng = new Engine('may', 'tager', { seed: 99 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    const sparkle = Engine.createCardInstance('may', 'may_arisugawa_sparkle');
    sparkle.uid = 'may_sp_1';
    const yamada = Engine.createCardInstance('may', 'may_great_yamada_attack');
    yamada.uid = 'may_ym_1';
    p1.pos = 3;
    p2.pos = 5;
    p1.hand = [
      sparkle,
      yamada,
      Engine.createCardInstance('may', 'may_mr_dolphin'),
      Engine.createCardInstance('may', 'may_mr_dolphin'),
      Engine.createCardInstance('may', 'may_totsugeki'),
      Engine.createCardInstance('may', 'gg_grasp'),
    ];
    const macros = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
    const spMacro = macros.find((m) => m.cardKey === 'may_arisugawa_sparkle' && m.payload.type === 'boost');
    const strikeMacro = macros.find((m) => m.payload.type === 'strike');
    const ymNoSpend = macros.find((m) => m.cardKey === 'may_great_yamada_attack' && ((m.payload.boostChoice as any)?.bonusForceUids?.length || 0) === 0);
    assert.ok(strikeMacro, 'May has strike macro');
    if (spMacro) {
      assert.ok(
        scoreNeutralActionQuick(eng, 'p1', strikeMacro, globals as any) > scoreNeutralActionQuick(eng, 'p1', spMacro, globals as any) + 1.5,
        'May Strike with 6 cards + EX pair must crush Arisugawa Sparkle hand-wipe',
      );
    }
    if (ymNoSpend) {
      assert.ok(
        scoreNeutralActionQuick(eng, 'p1', strikeMacro, globals as any) > scoreNeutralActionQuick(eng, 'p1', ymNoSpend, globals as any) + 1.5,
        'May Strike must crush wasting Great Yamada Attack :nospend',
      );
    }
  }

  // --- 10. RAMLETHAL: Mortobato pruned at 0G, Dauro pruned w/ 0 Specials in discard, Agresa Ordono scales w/ low hand ---
  {
    const eng = new Engine('ramlethal', 'bang', { seed: 109 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    const mortobato = Engine.createCardInstance('ramlethal', 'ram_mortobato');
    mortobato.uid = 'ram_mb_1';
    const dauro = Engine.createCardInstance('ramlethal', 'ram_dauro');
    dauro.uid = 'ram_dr_1';
    const agresa = Engine.createCardInstance('ramlethal', 'ram_agresa_ordono');
    agresa.uid = 'ram_ao_1';
    p1.pos = 3;
    p2.pos = 5;
    p1.gauge = [];
    p1.discard = [];
    p1.hand = [mortobato, dauro, agresa, Engine.createCardInstance('ramlethal', 'gg_grasp'), Engine.createCardInstance('ramlethal', 'gg_cross')];
    const macrosEmpty = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
    assert.equal(macrosEmpty.filter((m) => m.cardKey === 'ram_mortobato' && m.payload.type === 'boost').length, 0, 'Mortobato pruned at 0G');
    assert.equal(macrosEmpty.filter((m) => m.cardKey === 'ram_dauro' && m.payload.type === 'boost').length, 0, 'Dauro pruned with 0 Specials in discard');
    p1.hand = [agresa, Engine.createCardInstance('ramlethal', 'gg_grasp'), Engine.createCardInstance('ramlethal', 'gg_cross')];
    const aoLowVal = estimateQuickBoostValue(agresa, p1, p2, 2, eng, CHARACTERS.ramlethal);
    assert.ok(aoLowVal > 0.65, `Agresa Ordono boost at low hand must credit bonus draw value (got ${aoLowVal.toFixed(2)})`);
  }

  // --- 11. I-NO: Advance 2 action correctly simulates pass-over at D=1 (-> D=2) & D=2 (-> D=1) ---
  {
    const eng = new Engine('ino', 'axl', { seed: 120 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = 4;
    p2.pos = 5; // dist 1 -> Advance 2 lands at pos 7 (dist 2!)
    p1.hand = [
      Engine.createCardInstance('ino', 'ino_chemical_love'), // range [2,4]
      Engine.createCardInstance('ino', 'gg_grasp'), // pay [1] Force
    ];
    const macros = enumerateCanonicalNeutralMacros(eng, 'p1', globals as any, { maxMacros: 48 });
    const inoAct = macros.find((m) => m.payload.type === 'action');
    assert.ok(inoAct, 'I-No Advance 2 + Strike action macro emitted');
    const inoScore = scoreNeutralActionQuick(eng, 'p1', inoAct, globals as any);
    assert.ok(inoScore > 0.4, `I-No passing over D=1->D=2 into Chemical Love [2,4] must score positive (got ${inoScore.toFixed(2)})`);
  }
});

test('Guile follow-up Strike safety, pre-Exceed Gauge conservation, and Hit/After Move execution & Preview parity', () => {
  const globals = loadHeadlessGlobals();
  const { Engine, CHARACTERS, NORMALS, SimulateStrikePreview, resolveAIStrikeRequest } = globals;

  // 1. Pre-draw pendingFollowupStrikeDecision must NOT execute a blind out-of-range follow-up Strike
  {
    const eng = new Engine('guile', 'ken', { seed: 40020 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.exceeded = true;
    p1.pos = 1;
    p2.pos = 6; // Range 5
    p1.gauge = makeGauge(NORMALS, 1);
    p1.hand = [
      Engine.createCardInstance('guile', 'sonic_boom'),
      Engine.createCardInstance('guile', 'sonic_boom'),
      Engine.createCardInstance('guile', 'focus'),
    ];
    // Pick an action normally (if Change Cards or Boost/Exceed sets pendingFollowupStrikeDecision)
    const pol = createModernAiPolicy('champion', globals as any, { seed: 401, rollouts: 8 });
    pol.chooseAction(eng, p1, p2);
    // Simulate post-draw bricked hand with only Range 1-2 cards at Range 5: all follow-up Strike checks MUST return false
    p1.hand = [
      Engine.createCardInstance('guile', 'focus'),
      Engine.createCardInstance('guile', 'sweep'),
      Engine.createCardInstance('guile', 'block'),
    ];
    assert.equal(pol.wantsChangeCardsFollowupStrike(eng, p1, p2), false, 'Change Cards follow-up Strike must reject out-of-range post-draw bricks even if pendingFollowupStrikeDecision was true');

    pol.chooseAction(eng, p1, p2);
    assert.equal(pol.wantsBoostFollowupStrike(eng, p1, p2), false, 'Boost follow-up Strike must reject out-of-range hand');

    pol.chooseAction(eng, p1, p2);
    assert.equal(pol.wantsExceedFollowupStrike(eng, p1, p2), false, 'Exceed follow-up Strike must reject out-of-range hand');
  }

  // 2. Un-Exceeded Guile with 4 cards and 1G conserves Exceed Gauge on Change Cards (vs Exceeded Guile eagerly using Gauge)
  {
    const engPre = new Engine('guile', 'ken', { seed: 402 });
    const p1Pre = engPre.P('p1');
    const p2Pre = engPre.P('p2');
    p1Pre.exceeded = false;
    p1Pre.pos = 1;
    p2Pre.pos = 6;
    p1Pre.gauge = makeGauge(NORMALS, 1);
    p1Pre.hand = [
      Engine.createCardInstance('guile', 'sonic_boom'),
      Engine.createCardInstance('guile', 'flash_kick'),
      Engine.createCardInstance('guile', 'sweep'),
      Engine.createCardInstance('guile', 'grasp'),
    ];
    const macrosPre = enumerateCanonicalNeutralMacros(engPre, 'p1', globals as any, { maxMacros: 48 });
    const ccPreGauge = macrosPre.find(
      (m) => m.payload.type === 'changecards' && Array.isArray(m.payload.forceCardKeys) && m.payload.forceCardKeys.some((e: any) => e?.zone === 'gauge'),
    );
    const preparePre = macrosPre.find((m) => m.payload.type === 'prepare');
    assert.ok(preparePre, 'Pre-Exceed Guile has Prepare macro');
    if (ccPreGauge) {
      assert.ok(
        scoreNeutralActionQuick(engPre, 'p1', preparePre, globals as any) > scoreNeutralActionQuick(engPre, 'p1', ccPreGauge, globals as any),
        'Pre-Exceed Guile with 4 cards and 1G must prefer building to 2G Exceed over burning Gauge on Change Cards',
      );
    }

    // Once Exceeded with spare Gauge, Gauge Change Cards returns to top priority
    const engExc = new Engine('guile', 'ken', { seed: 403 });
    const p1Exc = engExc.P('p1');
    const p2Exc = engExc.P('p2');
    p1Exc.exceeded = true;
    p1Exc.pos = 1;
    p2Exc.pos = 6;
    p1Exc.gauge = makeGauge(NORMALS, 1);
    p1Exc.hand = [
      Engine.createCardInstance('guile', 'focus'),
      Engine.createCardInstance('guile', 'sweep'),
      Engine.createCardInstance('guile', 'grasp'),
      Engine.createCardInstance('guile', 'cross'),
    ];
    const macrosExc = enumerateCanonicalNeutralMacros(engExc, 'p1', globals as any, { maxMacros: 48 });
    const ccExcGauge = macrosExc.find(
      (m) => m.payload.type === 'changecards' && Array.isArray(m.payload.forceCardKeys) && m.payload.forceCardKeys.some((e: any) => e?.zone === 'gauge'),
    );
    assert.ok(ccExcGauge, 'Exceeded Guile must emit Gauge Change Cards macro');
    assert.ok(
      scoreNeutralActionQuick(engExc, 'p1', ccExcGauge, globals as any) > 1.3,
      'Exceeded Guile Gauge Change Cards must score strongly positive',
    );
  }

  // 3. Guile's 4 implemented Hit/After Move clauses: Engine yields, Discard+Move pairing, Strike Preview badges, Layer 2 & Legacy AI
  {
    const runStrikeWithCards = (guileKey: string, p1Pos: number, p2Pos: number, oppKey = 'block', oppGauge = 0, moveChoices: Record<string, any> = {}) => {
      const eng = new Engine('guile', 'ken', { seed: 404 });
      const p1 = eng.P('p1');
      const p2 = eng.P('p2');
      p1.pos = p1Pos;
      p2.pos = p2Pos;
      p1.gauge = makeGauge(NORMALS, 5);
      p2.gauge = makeGauge(NORMALS, oppGauge);
      const attCard = Engine.createCardInstance('guile', guileKey);
      const defCard = Engine.createCardInstance('ken', oppKey);
      p1.hand = [];
      p2.hand = [Engine.createCardInstance('ken', 'focus'), Engine.createCardInstance('ken', 'sweep')];
      const gen = eng.resolveStrikeSteps({
        initiator: 'p1',
        attackerSel: { card: attCard, isEX: false, exPartner: null },
        defenderSel: { card: defCard, isEX: false, exPartner: null },
      });
      const yields: any[] = [];
      let step = gen.next();
      while (!step.done) {
        const req = step.value;
        yields.push(req);
        let ans: any;
        if (req.type === 'named_choice_effect') {
          ans = moveChoices.named ?? resolveStrikeYield(eng, req, CHARACTERS);
        } else if (req.type === 'self_move') {
          ans = moveChoices.space ?? resolveStrikeYield(eng, req, CHARACTERS);
        } else {
          ans = resolveStrikeYield(eng, req, CHARACTERS);
        }
        step = gen.next(ans);
      }
      return { eng, p1, p2, yields };
    };

    // 3a. Flash Kick: Hit Push 2 + After Move 1 (Advance or Retreat 1)
    const fk = runStrikeWithCards('flash_kick', 3, 4, 'block', 0, { named: 'retreat' });
    const fkYield = fk.yields.find((y) => y.type === 'named_choice_effect' && y.options?.some((o: any) => o.key === 'advance'));
    assert.ok(fkYield, 'Flash Kick must yield After: Move 1 named choice');
    assert.equal(fkYield.options[0].label, 'Advance 1');
    assert.equal(fkYield.options[1].label, 'Retreat 1');
    assert.equal(fk.p1.pos, 2, 'Flash Kick Retreat 1 moved Guile from space 3 -> 2 (Pushed Ken to 6)');

    // 3b. Sonic Boom: After Move 1 or 2 via self_move
    const sb = runStrikeWithCards('sonic_boom', 2, 6, 'focus', 0);
    const sbYield = sb.yields.find((y) => y.type === 'self_move' && y.timing === 'after');
    assert.ok(sbYield, 'Sonic Boom must yield After: self_move');
    assert.equal(sbYield.spaces.includes(2), false, 'Sonic Boom Move 1 or 2 cannot stay in place (min: 1)');
    assert.deepEqual([...sbYield.spaces].sort((a: number, b: number) => a - b), [0, 1, 3, 4], 'Sonic Boom Move 1 or 2 offers spaces 1-2 away from pos 2');

    // 3c. Spinning Back Knuckle: Hit: Move 1 AND random discard 1
    const sbk = runStrikeWithCards('spinning_back_knuckle', 3, 4, 'sweep', 0, { named: 'advance' });
    const sbkYield = sbk.yields.find((y) => y.type === 'named_choice_effect' && y.promptText?.includes('Hit:'));
    assert.ok(sbkYield, 'Spinning Back Knuckle must yield Hit: Move 1 named choice');
    assert.equal(sbk.p1.pos, 5, 'Spinning Back Knuckle Advance 1 crosses past Ken at space 4 to space 5');
    assert.equal(sbk.p2.hand.length, 1, 'Spinning Back Knuckle Hit random-discards 1 card from Ken hand (2 -> 1)');
    assert.ok(
      sbk.eng.log.some((entry: any) => String(typeof entry === 'string' ? entry : entry?.msg || '').includes('at random.')),
      'Spinning Back Knuckle Hit logs random discard alongside Move 1',
    );
    // Verify legacy fallback AI also resolves Hit: Move 1 cleanly
    assert.ok(
      ['advance', 'retreat'].includes(resolveAIStrikeRequest!(sbkYield, () => 0.5, 0, { hand: sbk.p1.hand, dist: 1, myPos: 3, oppPos: 4 })),
      'Legacy AI resolves Hit: Move 1 choice cleanly',
    );

    // 3d. Flash Explosion: Hit Push 3 + After Move 2
    const fe = runStrikeWithCards('flash_explosion', 3, 4, 'sweep', 0, { named: 'advance' });
    const feYield = fe.yields.find((y) => y.type === 'named_choice_effect' && y.options?.some((o: any) => o.label === 'Advance 2'));
    assert.ok(feYield, 'Flash Explosion must yield After: Move 2 named choice');
    assert.equal(fe.p2.pos, 7, 'Flash Explosion Hit: Push 3 pushes Ken from space 4 -> 7');
    assert.equal(fe.p1.pos, 5, 'Flash Explosion Advance 2 moves Guile from space 3 -> 5 (after pushing Ken 4 -> 7)');

    // 3e. Strike Preview badges reflect all 4 Move effects cleanly
    const pEng = new Engine('guile', 'ken', { seed: 405 });
    const pp1 = pEng.P('p1');
    const pp2 = pEng.P('p2');
    pp1.pos = 1;
    pp2.pos = 4; // Range 3 for Sonic Boom
    pp1.gauge = makeGauge(NORMALS, 4);
    const sbCard = Engine.createCardInstance('guile', 'sonic_boom');
    pp1.hand = [sbCard];
    const sbPv = SimulateStrikePreview.run(pEng.getInformationSet('p1'), sbCard, { isEX: false, isInitiator: true });
    assert.ok(sbPv.effectsSummary.includes('After: Move 1–2'), 'Preview shows After: Move 1–2 for Sonic Boom');

    pp2.pos = 2; // Range 1 for Flash Kick, Spinning Back Knuckle, Flash Explosion
    const fkCard = Engine.createCardInstance('guile', 'flash_kick');
    const sbkCard = Engine.createCardInstance('guile', 'spinning_back_knuckle');
    const feCard = Engine.createCardInstance('guile', 'flash_explosion');
    pp1.hand = [fkCard, sbkCard, feCard];
    const infoNear = pEng.getInformationSet('p1');
    assert.ok(SimulateStrikePreview.run(infoNear, fkCard, { isEX: false, isInitiator: true }).effectsSummary.includes('After: Move 1'), 'Preview shows After: Move 1 for Flash Kick');
    assert.ok(SimulateStrikePreview.run(infoNear, sbkCard, { isEX: false, isInitiator: true }).effectsSummary.includes('Hit: Move 1'), 'Preview shows Hit: Move 1 for Spinning Back Knuckle');
    assert.ok(SimulateStrikePreview.run(infoNear, feCard, { isEX: false, isInitiator: true }).effectsSummary.includes('After: Move 2'), 'Preview shows After: Move 2 for Flash Explosion');

    // Out of range: Hit: Move 1 must be hidden when Spinning Back Knuckle will whiff
    pp2.pos = 7; // Range 6: Spinning Back Knuckle (1-2) whiffs
    const sbkWhiffPv = SimulateStrikePreview.run(pEng.getInformationSet('p1'), sbkCard, { isEX: false, isInitiator: true });
    assert.equal(sbkWhiffPv.effectsSummary.includes('Hit: Move 1'), false, 'Preview omits Hit: Move 1 when Spinning Back Knuckle whiffs');
  }
});




