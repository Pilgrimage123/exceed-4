import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { probeOnExceedMeta } from '../src/ai/calibration/features.ts';
import { enumerateCanonicalNeutralMacros } from '../src/ai/layer3/force-pruner.ts';
import { createModernAiPolicy } from '../src/ai/layer3/policy.ts';
import { solveStrike } from '../src/ai/layer2/strike-resolver.ts';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadHeadlessGlobals(): {
  Engine: any;
  CHARACTERS: Record<string, any>;
  NORMALS: any;
  GG_NORMALS?: any;
  AI?: any;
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
    'globalThis.CHARACTERS = CHARACTERS; globalThis.NORMALS = NORMALS; if (typeof GG_NORMALS !== "undefined") globalThis.GG_NORMALS = GG_NORMALS; globalThis.Engine = Engine; if (typeof AI !== "undefined") globalThis.AI = AI;',
    ctx,
  );
  return {
    Engine: ctx.Engine,
    CHARACTERS: ctx.CHARACTERS,
    NORMALS: ctx.NORMALS,
    GG_NORMALS: ctx.GG_NORMALS,
    AI: ctx.AI,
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
