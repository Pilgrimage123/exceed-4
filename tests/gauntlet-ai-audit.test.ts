import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import {
  canCardReachAtDist,
  computeRange1BrawlerBonus,
  getBoostEffectSummary,
  scoreContinuousBoostCard,
} from '../src/ai/calibration/features.ts';
import { resolveStrikeYield } from '../src/ai/layer2/yield-policy.ts';
import { parseBeforeMoveSpec } from '../src/ai/layer1/types.ts';
import {
  buildCanonicalBoostChoice,
  computeHandCardMrv,
  enumerateCanonicalNeutralMacros,
  estimateQuickBoostValue,
} from '../src/ai/layer3/force-pruner.ts';
import {
  evaluateSinglePlayerNeutralEquity,
  getPositioningTextFlags,
  scoreNeutralActionQuick,
} from '../src/ai/layer3/neutral-evaluator.ts';
import { chooseModernMulliganKeys } from '../src/ai/layer3/policy.ts';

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

function findCard(CHARACTERS: Record<string, any>, fighterKey: string, cardKey: string): any {
  const ch = CHARACTERS[fighterKey];
  assert.ok(ch, `Missing character ${fighterKey}`);
  const card = ch.specials.find((c: any) => c.key === cardKey);
  assert.ok(card, `Missing card ${fighterKey}.${cardKey}`);
  return card;
}

function makeGauge(NORMALS: any, count: number): any[] {
  return Array.from({ length: count }, (_, i) => ({ ...NORMALS[i % NORMALS.length], uid: `g_${i}` }));
}

test('Gauntlet reachability: Pull/Close/Retreat/Advance/gauge-gated/if-hit/side-swap cards', () => {
  const { Engine, CHARACTERS, NORMALS } = loadHeadlessGlobals();

  const checkReach = (
    fighterKey: string,
    cardKey: string,
    p1Pos: number,
    p2Pos: number,
    gaugeCount: number,
    expected: boolean,
    label?: string,
  ) => {
    const eng = new Engine(fighterKey, 'ryu', { seed: 1 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = p1Pos;
    p2.pos = p2Pos;
    p1.gauge = makeGauge(NORMALS, gaugeCount);
    const card = findCard(CHARACTERS, fighterKey, cardKey);
    const dist = Math.abs(p1Pos - p2Pos);
    const got = canCardReachAtDist(card, dist, p1, p2, CHARACTERS[fighterKey]);
    assert.equal(got, expected, label || `${fighterKey}.${cardKey} at c=${p1Pos},o=${p2Pos},g=${gaugeCount}`);
  };

  // Axl Winter Mantis: Before: Pull 8
  for (let d = 1; d <= 8; d++) checkReach('axl', 'winter_mantis', 0, d, 3, true);

  // Tager Atomic Collider & King of Tager
  for (let d = 1; d <= 4; d++) checkReach('tager', 'tager_atomic_collider', 0, d, 0, true);
  for (let d = 1; d <= 3; d++) checkReach('tager', 'tager_king_of_tager', 0, d, 3, true);

  // Tager Genesic Emerald Tager Buster (gaugeCost 4; optional up-to-[2] Pull via beforeGaugeSpend is live)
  checkReach('tager', 'tager_genesic_emerald_tager_buster', 0, 1, 4, true);
  checkReach('tager', 'tager_genesic_emerald_tager_buster', 0, 2, 4, false);
  checkReach('tager', 'tager_genesic_emerald_tager_buster', 0, 2, 5, true, '1 spare Gauge Pull reaches dist 2');
  checkReach('tager', 'tager_genesic_emerald_tager_buster', 0, 3, 6, true, '2 spare Gauge Pull reaches dist 3');

  // Tager Magna Tech Wheel (range [1,1]; optional up-to-[2] Close via beforeGaugeSpend is live)
  const mtw = findCard(CHARACTERS, 'tager', 'tager_magna_tech_wheel');
  const mtwCost = mtw.gaugeCost || 0;
  checkReach('tager', 'tager_magna_tech_wheel', 0, 1, mtwCost, true);
  checkReach('tager', 'tager_magna_tech_wheel', 0, 2, mtwCost, false);
  checkReach('tager', 'tager_magna_tech_wheel', 0, 2, mtwCost + 1, true, '1 spare Gauge Close reaches dist 2');
  checkReach('tager', 'tager_magna_tech_wheel', 0, 3, mtwCost + 2, true, '2 spare Gauge Close reaches dist 3');

  // Bang Hyper Shadowstep: Before: Close 8
  checkReach('bang', 'bang_hyper_shadowstep', 0, 8, 3, true);

  // Bang The Ultimate Bang: range [3,3], Before: Retreat up to 1
  checkReach('bang', 'bang_the_ultimate_bang', 3, 5, 3, true, 'Retreat up to 1 reaches from dist 2 to 3');
  checkReach('bang', 'bang_the_ultimate_bang', 0, 2, 3, false, 'Wall-clamped Retreat at 0 cannot reach range 3 from dist 2');

  // Ragna Gauntlet Hades: Before: Advance 1 or 2, miss if advanced past
  checkReach('ragna', 'ragna_gauntlet_hades', 0, 4, 2, true, 'Gauntlet Hades reaches dist 4 via Advance 2');
  checkReach('ragna', 'ragna_gauntlet_hades', 3, 4, 2, false, 'Gauntlet Hades misses on side swap at dist 1 (Advance 1 or 2 both cross past)');
  checkReach('ragna', 'ragna_gauntlet_hades', 3, 5, 2, true, 'Gauntlet Hades hits at dist 2 by choosing Advance 1 without crossing past');

  // Hakumen Kokuujin Yukikaze: Before only when hit
  for (let d = 2; d <= 7; d++) {
    checkReach('hakumen', 'haku_kokuujin_yukikaze', 0, d, 4, false, `Yukikaze should not falsely reach at dist ${d} without being hit`);
  }

  // Non-side-swap-include Advance 3 cards miss at dist 1 when crossing past opponent
  checkReach('ino', 'ino_sultry_performance', 0, 1, 2, false, 'Sultry Performance crosses past at dist 1');
  checkReach('guile', 'double_sweep_kick', 0, 1, 2, false, 'Double Sweep Kick crosses past at dist 1');
  checkReach('bang', 'bang_pulverizing_blast', 0, 1, 2, false, 'Pulverizing Blast crosses past at dist 1');

  // Hakumen Enma (range [1,1], spend 1 Gauge to Close 1) & Yanagi (range [1,2], spend 1 Gauge to Close 2)
  checkReach('hakumen', 'haku_enma', 0, 2, 0, false, 'Enma at 0 Gauge cannot Close from dist 2');
  checkReach('hakumen', 'haku_enma', 0, 2, 1, true, 'Enma at 1 Gauge Closes 1 to reach from dist 2');
  checkReach('hakumen', 'haku_enma', 0, 3, 1, false, 'Enma at 1 Gauge cannot reach from dist 3');
  checkReach('hakumen', 'haku_yanagi', 0, 4, 0, false, 'Yanagi at 0 Gauge cannot Close from dist 4');
  checkReach('hakumen', 'haku_yanagi', 0, 4, 1, true, 'Yanagi at 1 Gauge Closes 2 to reach from dist 4');
  checkReach('hakumen', 'haku_yanagi', 0, 5, 1, false, 'Yanagi at 1 Gauge cannot reach from dist 5');

  // Millia Bad Moon
  checkReach('millia', 'bad_moon', 0, 3, 2, true, 'Bad Moon reaches at dist 3');
});

test('Gauntlet Hades offers its printed 1-or-2-space Before choice to the Rules Oracle', () => {
  const { Engine, CHARACTERS, NORMALS } = loadHeadlessGlobals();
  const eng = new Engine('ragna', 'ryu', { seed: 1 });
  const ragna = eng.P('p1');
  const ryu = eng.P('p2');
  ragna.pos = 3;
  ryu.pos = 5;
  const hades = { ...findCard(CHARACTERS, 'ragna', 'ragna_gauntlet_hades'), uid: 'hades' };
  const block = { ...NORMALS.find((card: any) => card.key === 'block'), uid: 'block' };

  const strike = eng.resolveStrikeSteps({
    initiator: 'p1',
    attackerSel: { card: hades },
    defenderSel: { card: block },
  });
  let step = strike.next();
  assert.equal(step.value?.type, 'self_move');
  assert.equal(step.value?.cardKey, 'ragna_gauntlet_hades');
  // Space 5 (zero-indexed 4) is the one-space advance that preserves Range 1.
  step = strike.next(4);
  while (!step.done) step = strike.next(null);

  assert.equal(ragna.pos, 4);
  assert.ok(ryu.life < 30, 'Hades must connect rather than self-whiff');
});

test('Tager may spend Gauge for each printed Before pull', () => {
  const { Engine, CHARACTERS, NORMALS } = loadHeadlessGlobals();
  const eng = new Engine('tager', 'ryu', { seed: 1 });
  const tager = eng.P('p1');
  const ryu = eng.P('p2');
  tager.pos = 0;
  ryu.pos = 4;
  tager.gauge = makeGauge(NORMALS, 6); // 4 to set the Ultra, then 2 for its Before.
  const buster = { ...findCard(CHARACTERS, 'tager', 'tager_genesic_emerald_tager_buster'), uid: 'buster' };
  const block = { ...NORMALS.find((card: any) => card.key === 'block'), uid: 'block' };

  const strike = eng.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: buster }, defenderSel: { card: block } });
  let step = strike.next();
  assert.equal(step.value?.type, 'gauge_spend_scaling');
  assert.equal(step.value?.max, 2);
  step = strike.next(2);
  while (!step.done) step = strike.next(null);

  assert.equal(ryu.pos, 2, 'Two Gauge pulls the opponent two Arena Spaces');
  assert.equal(tager.gauge.length, 0);
});

test('Gauntlet Boost summaries and estimateQuickBoostValue credit real implemented effects', () => {
  const { Engine, CHARACTERS, NORMALS } = loadHeadlessGlobals();

  const quickVal = (fighterKey: string, cardKey: string, dist: number, gaugeCount = 0) => {
    const eng = new Engine(fighterKey, 'ryu', { seed: 1 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = 0;
    p2.pos = dist;
    p1.gauge = makeGauge(NORMALS, gaugeCount);
    const card = findCard(CHARACTERS, fighterKey, cardKey);
    return estimateQuickBoostValue(card, p1, p2, dist, eng, CHARACTERS[fighterKey]);
  };

  // Akuma continuous boosts
  assert.ok(scoreContinuousBoostCard(findCard(CHARACTERS, 'akuma', 'hyakkishu'), 2) > 0);
  assert.ok(scoreContinuousBoostCard(findCard(CHARACTERS, 'akuma', 'demon_armageddon'), 2) > 0.8);
  assert.ok(scoreContinuousBoostCard(findCard(CHARACTERS, 'akuma', 'wrath_of_the_raging_demon'), 2) > 0.4);

  // Ken Axe Kick: toGaugeInstead
  assert.equal(getBoostEffectSummary(findCard(CHARACTERS, 'ken', 'axe_kick'), 2).gainGauge, 1);

  // Tager Sledgehammer: range 1 -> gainGauge 1 & draw 1; range 3 -> 0
  const sledge = findCard(CHARACTERS, 'tager', 'tager_sledgehammer');
  const sledgeR1 = getBoostEffectSummary(sledge, 1);
  assert.equal(sledgeR1.gainGauge, 1);
  assert.equal(sledgeR1.draw, 1);
  const sledgeR3 = getBoostEffectSummary(sledge, 3);
  assert.equal(sledgeR3.gainGauge, 0);
  assert.equal(sledgeR3.draw, 0);

  // Axl Winter Mantis Boost: optionalForceSpend probe -> > 0.5
  assert.ok(quickVal('axl', 'winter_mantis', 3) > 0.5, 'Axl Winter Mantis Boost should be valued via optionalForceSpend probe');

  // Hakumen Zantetsu Boost: range 3 closes 2 and scores positively in neutral
  const zantetsu = findCard(CHARACTERS, 'hakumen', 'haku_zantetsu');
  assert.equal(getBoostEffectSummary(zantetsu, 3).close, 2);
  {
    const globals = { Engine, CHARACTERS, NORMALS };
    const eng = new Engine('hakumen', 'ryu', { seed: 1 });
    eng.P('p1').pos = 0;
    eng.P('p2').pos = 3;
    eng.P('p1').hand = [{ ...zantetsu, uid: 'z1' }, { ...NORMALS[0], uid: 'n1' }];
    eng.P('p1').gauge = makeGauge(NORMALS, 2);
    const macros = enumerateCanonicalNeutralMacros(eng, 'p1', globals);
    const zBoost = macros.find((m) => m.payload?.cardKey === 'haku_zantetsu');
    assert.ok(zBoost, 'Hakumen Zantetsu boost macro should exist at range 3');
    const zScore = scoreNeutralActionQuick(eng, 'p1', zBoost, globals);
    assert.ok(zScore > 0, `Hakumen Zantetsu boost score should be > 0 at range 3 (got ${zScore})`);
  }

  // May Arisugawa Sparkle: discardAllHand then draw(4)
  assert.equal(getBoostEffectSummary(findCard(CHARACTERS, 'may', 'may_arisugawa_sparkle'), 2).draw, 4);

  // Guile Spinning Back Knuckle: range 4 -> bonusAction true & qv > 0.7; range 1 -> bonusAction false
  const sbk = findCard(CHARACTERS, 'guile', 'spinning_back_knuckle');
  assert.equal(getBoostEffectSummary(sbk, 4).bonusAction, true);
  assert.ok(quickVal('guile', 'spinning_back_knuckle', 4) > 0.7);
  assert.equal(getBoostEffectSummary(sbk, 1).bonusAction, false);

  // Millia Tandem Top & Bang Pulverizing Blast: cross-up draw at range 2
  assert.equal(getBoostEffectSummary(findCard(CHARACTERS, 'millia', 'tandem_top'), 2).draw, 1);
  assert.equal(getBoostEffectSummary(findCard(CHARACTERS, 'bang', 'bang_pulverizing_blast'), 2).draw, 1);

  // Ramlethal Calvados: push 2 at range 1
  assert.equal(getBoostEffectSummary(findCard(CHARACTERS, 'ramlethal', 'ram_calvados'), 1).push, 2);

  // Ramlethal Mortobato: value scales with Gauge returned to hand
  assert.ok(
    quickVal('ramlethal', 'ram_mortobato', 3, 3) > quickVal('ramlethal', 'ram_mortobato', 3, 0),
    'Ramlethal Mortobato should score higher with 3 Gauge than 0 Gauge',
  );
});

test('Gauntlet positioning and MRV: corner-shortfall, discard-scaling, and Gauge-SPD scaling', () => {
  const { Engine, CHARACTERS, NORMALS } = loadHeadlessGlobals();

  const evalEq = (fighterKey: string, cardKey: string, p1Pos: number, p2Pos: number, gaugeCount: number, discardCount = 0) => {
    const eng = new Engine(fighterKey, 'ryu', { seed: 1 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = p1Pos;
    p2.pos = p2Pos;
    p1.gauge = makeGauge(NORMALS, gaugeCount);
    p1.hand = [{ ...findCard(CHARACTERS, fighterKey, cardKey), uid: 'c1' }];
    p1.discard = makeGauge(NORMALS, discardCount);
    return evaluateSinglePlayerNeutralEquity(eng, p1, p2, CHARACTERS);
  };

  // Push-shortfall: opponent cornered vs midscreen
  assert.ok(
    evalEq('ramlethal', 'ram_bajoneto', 2, 0, 2) > evalEq('ramlethal', 'ram_bajoneto', 4, 2, 2),
    'Ramlethal Bajoneto should prefer cornered opponent',
  );
  assert.ok(
    evalEq('axl', 'sickle_flash', 3, 0, 2) > evalEq('axl', 'sickle_flash', 5, 2, 2),
    'Axl Sickle Flash should prefer cornered opponent',
  );

  // Close-shortfall: dist 1 vs dist 3
  assert.ok(
    evalEq('may', 'may_mr_dolphin', 4, 3, 2) > evalEq('may', 'may_mr_dolphin', 4, 1, 2) ||
      evalEq('may', 'may_mr_dolphin', 4, 3, 2) > evalEq('may', 'may_mr_dolphin', 4, 7, 2),
    'May Mr. Dolphin should reward dist 1 over dist 3',
  );
  assert.ok(
    evalEq('ino', 'ino_stroke_the_big_tree', 4, 3, 2) > evalEq('ino', 'ino_stroke_the_big_tree', 4, 1, 2) ||
      evalEq('ino', 'ino_stroke_the_big_tree', 4, 3, 2) > evalEq('ino', 'ino_stroke_the_big_tree', 4, 7, 2),
    'I-No Stroke the Big Tree should reward dist 1 over dist 3',
  );

  // Discard-scaling: Bang Ultimate Bang at dist 3 with 10 discard vs dist 6
  assert.ok(
    evalEq('bang', 'bang_the_ultimate_bang', 2, 5, 3, 10) > evalEq('bang', 'bang_the_ultimate_bang', 1, 7, 3, 10),
    'Bang The Ultimate Bang with 10 discard should prefer dist 3 over dist 6',
  );

  // Tager Spark Bolt MRV with 4 Gauge > 0 Gauge
  const sparkBolt = findCard(CHARACTERS, 'tager', 'tager_spark_bolt');
  const mrvForGauge = (gCount: number) => {
    const eng = new Engine('tager', 'ryu', { seed: 1 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = 2;
    p2.pos = 5;
    p1.gauge = makeGauge(NORMALS, gCount);
    p1.hand = [{ ...sparkBolt, uid: 'sb1' }, { ...NORMALS[0], uid: 'n1' }];
    return computeHandCardMrv(p1.hand[0], {
      engine: eng,
      player: p1,
      opp: p2,
      targetDist: 3,
      handCounts: new Map([['tager_spark_bolt', 1], [NORMALS[0].key, 1]]),
      gaugeCount: gCount,
      exceedCost: 3,
      maxHandSize: 7,
      afterEndTurnDraw: false,
      lethalDanger: false,
      charDef: CHARACTERS.tager,
    });
  };
  assert.ok(mrvForGauge(4) > mrvForGauge(0), 'Tager Spark Bolt MRV should be higher with 4 Gauge than 0 Gauge');
});

test('Layer 1 parseBeforeMoveSpec handles Pull, Retreat, X-or-Y, and skips If-you-were-hit', () => {
  const { CHARACTERS } = loadHeadlessGlobals();

  assert.deepEqual(parseBeforeMoveSpec(findCard(CHARACTERS, 'axl', 'winter_mantis').text), {
    kind: 'close',
    amount: 8,
    upTo: false,
  });
  assert.deepEqual(parseBeforeMoveSpec(findCard(CHARACTERS, 'bang', 'bang_the_ultimate_bang').text), {
    kind: 'retreat',
    amount: 1,
    upTo: true,
  });
  assert.deepEqual(parseBeforeMoveSpec(findCard(CHARACTERS, 'ragna', 'ragna_gauntlet_hades').text), {
    kind: 'advance',
    amount: 2,
    upTo: true,
  });
  assert.equal(parseBeforeMoveSpec(findCard(CHARACTERS, 'hakumen', 'haku_kokuujin_yukikaze').text), null);

  // Anji Fuujin & Kou unconditional movement
  assert.deepEqual(parseBeforeMoveSpec(findCard(CHARACTERS, 'anji', 'anji_fuujin').text), {
    kind: 'close',
    amount: 2,
    upTo: false,
  });
  assert.deepEqual(parseBeforeMoveSpec(findCard(CHARACTERS, 'anji', 'anji_kou').text), {
    kind: 'advance',
    amount: 3,
    upTo: false,
  });

  // Deferred scaling spends return null
  assert.equal(parseBeforeMoveSpec(findCard(CHARACTERS, 'tager', 'tager_genesic_emerald_tager_buster').text), null);
  assert.equal(parseBeforeMoveSpec(findCard(CHARACTERS, 'tager', 'tager_magna_tech_wheel').text), null);
  assert.equal(parseBeforeMoveSpec(findCard(CHARACTERS, 'chipp', 'chipp_zansei_rouga').text), null);

  // Raiden Sparkport: Advance 2 or Retreat 2
  assert.deepEqual(parseBeforeMoveSpec(findCard(CHARACTERS, 'raiden', 'raiden_sparkport').text), {
    kind: 'advance_retreat',
    amount: 2,
    upTo: false,
  });

  // Optional "You may ..." moves
  assert.equal(parseBeforeMoveSpec(findCard(CHARACTERS, 'axl', 'rainwater').text)?.upTo, true);
  assert.equal(parseBeforeMoveSpec(findCard(CHARACTERS, 'nu13', 'nu_supra_rage').text)?.upTo, true);
  assert.equal(parseBeforeMoveSpec(findCard(CHARACTERS, 'ibuki', 'ibuki_kasumi_suzaku').text)?.upTo, true);
});

test('Audit regression: Vega Flying Barcelona Attack engine execution and reachability', () => {
  const { Engine, CHARACTERS } = loadHeadlessGlobals();
  const fba = findCard(CHARACTERS, 'vega', 'flying_barcelona_attack');

  // Engine hooks.before moves Vega across the board past the defender, then Closes 1
  {
    const eng = new Engine('vega', 'ryu', { seed: 1 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = 0;
    p2.pos = 4;
    const ctx: any = { engine: eng, attacker: p1, defender: p2, sideSwapped: false };
    fba.hooks.before(ctx);
    assert.ok(p1.pos > p2.pos, `Vega should advance past p2 (got p1=${p1.pos}, p2=${p2.pos})`);
    assert.equal(p1.pos, 7, `Vega should reach wall 8 then close 1 to 7 (got ${p1.pos})`);
    assert.equal(ctx.sideSwapped, true, 'sideSwapped should be tracked');
  }

  // Engine boost.resolve advances as far as possible across the 9-space board
  {
    const eng = new Engine('vega', 'ryu', { seed: 1 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = 0;
    p2.pos = 4;
    fba.boost.resolve({ engine: eng, player: p1, opponent: p2 });
    assert.equal(p1.pos, 8, `Boost resolve should advance Vega to wall 8 (got ${p1.pos})`);
  }

  // Reachability with thenClose: 1 (from 0 -> wall 8 -> close 1 -> pos 7; hits p2 at 5/6, misses p2 at 4)
  {
    const eng = new Engine('vega', 'ryu', { seed: 1 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = 0;
    p2.pos = 5;
    assert.equal(canCardReachAtDist(fba, 5, p1, p2, CHARACTERS.vega), true, 'FBA reaches p2 at 5 (7 vs 5 = range 2)');
    p2.pos = 4;
    assert.equal(canCardReachAtDist(fba, 4, p1, p2, CHARACTERS.vega), false, 'FBA misses p2 at 4 (7 vs 4 = range 3)');
    assert.ok(getBoostEffectSummary(fba, 4).advance >= 1, 'Boost summary should capture advance');
  }
});

test('Audit regression: reachability, boost summaries, continuous scoring, quick boost value, and mulligan', () => {
  const { Engine, CHARACTERS, NORMALS } = loadHeadlessGlobals();

  const checkReach = (
    fighterKey: string,
    cardKey: string,
    p1Pos: number,
    p2Pos: number,
    gaugeCount: number,
    expected: boolean,
    opts?: { isInitiating?: boolean; eddiePos?: number | null; boostsInPlay?: any[] },
  ) => {
    const eng = new Engine(fighterKey, 'ryu', { seed: 1 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = p1Pos;
    p2.pos = p2Pos;
    p1.gauge = makeGauge(NORMALS, gaugeCount);
    if (opts?.eddiePos !== undefined) p1.eddiePos = opts.eddiePos;
    if (opts?.boostsInPlay) p1.boostsInPlay = opts.boostsInPlay;
    const card = findCard(CHARACTERS, fighterKey, cardKey);
    const dist = Math.abs(p1Pos - p2Pos);
    const got = canCardReachAtDist(card, dist, p1, p2, CHARACTERS[fighterKey], undefined, opts?.isInitiating ?? false);
    assert.equal(got, expected, `${fighterKey}.${cardKey} at c=${p1Pos},o=${p2Pos},g=${gaugeCount}`);
  };

  // No double-counting base move + boostsInPlay advance
  const advBoost = { card: findCard(CHARACTERS, 'blanka', 'blanka_rolling_attack') };
  checkReach('blanka', 'blanka_rolling_attack', 0, 5, 0, true, { boostsInPlay: [advBoost] });
  checkReach('blanka', 'blanka_rolling_attack', 0, 8, 0, false, { boostsInPlay: [advBoost] });
  checkReach('blanka', 'blanka_ground_shave_rolling', 0, 5, 3, true, { boostsInPlay: [advBoost] });
  checkReach('blanka', 'blanka_ground_shave_rolling', 0, 8, 3, false, { boostsInPlay: [advBoost] });
  checkReach('rashid', 'rashid_arabian_skyhigh', 0, 4, 0, true, { boostsInPlay: [advBoost] });
  checkReach('rashid', 'rashid_arabian_skyhigh', 0, 6, 0, false, { boostsInPlay: [advBoost] });

  // Anji Fuujin & Kou
  checkReach('anji', 'anji_fuujin', 2, 6, 0, true);
  checkReach('anji', 'anji_kou', 3, 6, 0, true);

  // Faust Mix Mix Mix midscreen
  checkReach('faust', 'faust_mix_mix_mix', 2, 5, 0, true);

  // Optional You may Retreat 1 reachable at max range
  checkReach('axl', 'rainwater', 2, 6, 0, true);
  checkReach('nu13', 'nu_supra_rage', 2, 5, 3, true);
  checkReach('ibuki', 'ibuki_kasumi_suzaku', 2, 5, 3, true);

  // Dan Dankukyaku misses at dist 2 from 0 due to side-swap
  checkReach('dan', 'dankukyaku', 0, 2, 0, false);

  // Platinum Shining Layered Force (Pull 2 lands at dist 1 -> misses at dist 2 & 3, hits at 4)
  checkReach('platinum', 'plat_shining_layered_force', 0, 4, 3, true);
  checkReach('platinum', 'plat_shining_layered_force', 0, 3, 3, false);
  checkReach('platinum', 'plat_shining_layered_force', 0, 2, 3, false);

  // Sub-Zero Ice Klone wall-clamped at pos=0, opp=1
  const iceKloneBoost = { card: findCard(CHARACTERS, 'subzero', 'subzero_ice_klone') };
  checkReach('subzero', 'subzero_ice_klone', 0, 1, 0, false, { boostsInPlay: [iceKloneBoost] });

  // Ken Knee Bash: isInitiating extends max range to 3
  checkReach('ken', 'knee_bash', 0, 3, 0, true, { isInitiating: true });
  checkReach('ken', 'knee_bash', 0, 3, 0, false, { isInitiating: false });

  // Zato Invite Hell ignores stale eddiePos
  checkReach('zato1', 'zato_invite_hell', 0, 6, 0, false, { eddiePos: 5 });

  // Chipp Zansei Rouga (promoted beforeGaugeSpend: spend 1+ spare Gauge to Advance 3 per Gauge)
  checkReach('chipp', 'chipp_zansei_rouga', 0, 4, 4, true);
  checkReach('chipp', 'chipp_zansei_rouga', 0, 4, 2, false);

  // Boost summary fixes
  assert.equal(getBoostEffectSummary(findCard(CHARACTERS, 'ibuki', 'ibuki_kunai'), 3).draw, 1);
  assert.equal(getBoostEffectSummary(findCard(CHARACTERS, 'ibuki', 'ibuki_kasumi_suzaku'), 3).draw, 1);
  const demonBreathSum = getBoostEffectSummary(findCard(CHARACTERS, 'scorpion', 'scorpion_demon_breath'), 3);
  assert.equal(demonBreathSum.gainGauge, 1);
  assert.equal(demonBreathSum.draw, 0);
  assert.equal(getBoostEffectSummary(findCard(CHARACTERS, 'jacko', 'jacko_cheer_servant_on'), 3).gainGauge, 2);
  assert.equal(getBoostEffectSummary(findCard(CHARACTERS, 'zato1', 'zato_leap'), 3).advance, 2);
  assert.equal(getBoostEffectSummary(findCard(CHARACTERS, 'baiken', 'baiken_youzansen'), 3).draw, 1);

  // Continuous boost scoring > 0 for newly handled effects
  const positiveContinuous: [string, string][] = [
    ['jin', 'jin_dual_ice_strike'],
    ['nu13', 'nu_sword_dance'],
    ['subzero', 'subzero_ground_freeze'],
    ['potemkin', 'slide_head'],
    ['potemkin', 'heavenly_potemkin_buster'],
    ['mbison', 'psycho_crusher'],
    ['kimberly', 'kimberly_vagabond_edge'],
    ['subzero', 'subzero_ice_klone'],
    ['sagat', 'low_step_kick'],
    ['blanka', 'blanka_rolling_attack'],
    ['blanka', 'blanka_electric_thunder'],
    ['rashid', 'rashid_eagle_spike'],
    ['rashid', 'rashid_ysaar'],
    ['goldlewis', 'gold_bt_spin'],
    ['zangief', 'spinning_piledriver'],
  ];
  for (const [fKey, cKey] of positiveContinuous) {
    const score = scoreContinuousBoostCard(findCard(CHARACTERS, fKey, cKey), 2);
    assert.ok(score > 0, `Expected positive continuous boost score for ${fKey}.${cKey} (got ${score})`);
  }

  // estimateQuickBoostValue > 0 for utility boosts
  const quickValWithState = (
    fKey: string,
    cKey: string,
    dist: number,
    setup?: (p1: any, p2: any) => void,
  ) => {
    const eng = new Engine(fKey, 'ryu', { seed: 1 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = 0;
    p2.pos = dist;
    if (setup) setup(p1, p2);
    return estimateQuickBoostValue(findCard(CHARACTERS, fKey, cKey), p1, p2, dist, eng, CHARACTERS[fKey]);
  };
  assert.ok(quickValWithState('faust', 'faust_snip_snip_snip', 2) > 0, 'Snip Snip Snip should value Draw 2 > 0');
  assert.ok(quickValWithState('goldlewis', 'gold_bt_swing', 3) > 0, 'BT Swing should value Close spend');
  assert.ok(
    quickValWithState('zato1', 'zato_sun_void', 2, (p1) => {
      p1.discard = [{ uid: 'd1', type: 'special' }, { uid: 'd2', type: 'special' }];
    }) > 0,
    'Sun Void should value returning Specials from discard',
  );
  assert.ok(
    quickValWithState('mbison', 'nightmare_booster', 3, (p1) => {
      p1.discard = makeGauge(NORMALS, 3);
    }) > 0,
    'Nightmare Booster should value discard-to-Gauge',
  );
  assert.ok(
    quickValWithState('jacko', 'jacko_countdown', 3, (p1) => {
      p1.discard = makeGauge(NORMALS, 2);
    }) > 0,
    'Countdown should value discard-to-Gauge',
  );
  assert.ok(
    quickValWithState('nagoriyuki', 'nago_kamuriyuki', 3, (p1) => {
      p1.discard = makeGauge(NORMALS, 1);
    }) > 0,
    'Kamuriyuki should value discard-to-hand',
  );
  assert.ok(
    quickValWithState('nagoriyuki', 'nago_wasureyuki', 3, (p1) => {
      p1.hand = makeGauge(NORMALS, 5);
      p1.exceeded = false;
    }) > 0,
    'Wasureyuki should value hand-to-Gauge when hand >= 4 and unexceeded',
  );
  assert.ok(
    quickValWithState('juri', 'juri_kaisen_dankairaku', 3, (_p1, p2) => {
      p2.hand = makeGauge(NORMALS, 2);
    }) > 0,
    'Kaisen Dankairaku should value opponent hand discard',
  );
  assert.ok(
    quickValWithState('raiden', 'raiden_sparkport', 4) > 0,
    'Sparkport should value teleport_adjacent',
  );

  // chooseModernMulliganKeys keeps alwaysMiss Block card when its boost has real nowDraw economy
  const econBlock: any = {
    key: 'block_econ',
    uid: 'b1',
    type: 'normal',
    alwaysMiss: true,
    gaugeCost: 0,
    range: [0, 0],
    boost: { force: 0, continuous: false, nowDraw: 2 },
  };
  const bareBlock: any = {
    key: 'block_bare',
    uid: 'b2',
    type: 'normal',
    alwaysMiss: true,
    gaugeCost: 0,
    range: [0, 0],
    boost: { force: 1, continuous: false },
  };
  const keepProbe: any = {
    key: 'probe_keep',
    uid: 'k1',
    type: 'special',
    gaugeCost: 0,
    range: [1, 4],
    boost: { force: 0, continuous: true },
  };
  const setAside = chooseModernMulliganKeys([econBlock, bareBlock, keepProbe], CHARACTERS.ryu, CHARACTERS.ryu);
  assert.ok(setAside.includes('b2'), 'Bare Block should be mulliganed');
  assert.ok(!setAside.includes('b1'), 'Block with nowDraw: 2 should be kept');
});

test('Full-roster audit regressions: edge-gated Before, hyphen ranges, shortfall/SPD phrasing', () => {
  const { Engine, CHARACTERS, NORMALS } = loadHeadlessGlobals();

  const checkReach = (
    fighterKey: string,
    cardKey: string,
    p1Pos: number,
    p2Pos: number,
    gaugeCount: number,
    expected: boolean,
    label?: string,
  ) => {
    const eng = new Engine(fighterKey, 'ryu', { seed: 1 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = p1Pos;
    p2.pos = p2Pos;
    p1.gauge = makeGauge(NORMALS, gaugeCount);
    const card = findCard(CHARACTERS, fighterKey, cardKey);
    const dist = Math.abs(p1Pos - p2Pos);
    const got = canCardReachAtDist(card, dist, p1, p2, CHARACTERS[fighterKey]);
    assert.equal(got, expected, label || `${fighterKey}.${cardKey} at c=${p1Pos},o=${p2Pos},g=${gaugeCount}`);
  };

  // Taokaka Trick Edge: "Before: If you are at the edge of the arena, Close 3."
  const trickEdge = findCard(CHARACTERS, 'taokaka', 'tao_trick_edge');
  checkReach('taokaka', 'tao_trick_edge', 0, 3, 0, true, 'At left edge, Close 3 reaches dist 3');
  checkReach('taokaka', 'tao_trick_edge', 8, 5, 0, true, 'At right edge, Close 3 reaches dist 3');
  checkReach('taokaka', 'tao_trick_edge', 1, 4, 0, false, 'Not at edge, Close 3 must not apply');
  checkReach('taokaka', 'tao_trick_edge', 2, 6, 0, false, 'Not at edge, dist 4 out of range');
  checkReach('taokaka', 'tao_trick_edge', 1, 2, 0, true, 'Already at Range 1 regardless of edge');
  assert.deepEqual(parseBeforeMoveSpec(trickEdge.text), { kind: 'close', amount: 3, upTo: false, onlyAtEdge: true });

  // Platinum Dramatic Sammy: "Before: Advance 1-2."
  const sammy = findCard(CHARACTERS, 'platinum', 'plat_dramatic_sammy');
  checkReach('platinum', 'plat_dramatic_sammy', 0, 3, 0, true, 'Hyphen Advance 1-2 reaches dist 3');
  checkReach('platinum', 'plat_dramatic_sammy', 0, 4, 0, false, 'Hyphen Advance 1-2 does not reach dist 4');
  assert.deepEqual(parseBeforeMoveSpec(sammy.text), { kind: 'advance', amount: 2, upTo: true });

  // Positioning text flags: Sol shortfall wording (lowercase, no "space") and Vega reversed SPD-per-space
  assert.equal(getPositioningTextFlags(findCard(CHARACTERS, 'sol', 'tyrant_rave')).pushShortfall, 2);
  assert.equal(getPositioningTextFlags(findCard(CHARACTERS, 'sol', 'night_raid_vortex')).closeShortfall, 3);
  assert.equal(getPositioningTextFlags(findCard(CHARACTERS, 'vega', 'rolling_crystal_flash')).distSpdScale, true);
  // Regression guard for existing Ramlethal & May shortfall flags
  assert.equal(getPositioningTextFlags(findCard(CHARACTERS, 'ramlethal', 'ram_bajoneto')).pushShortfall, 2);
  assert.equal(getPositioningTextFlags(findCard(CHARACTERS, 'may', 'may_mr_dolphin')).closeShortfall, 2);

  // Confirm Class B gauge/draw boosts are already valued via getBoostTextFlags
  for (const [fighter, key] of [
    ['mbison', 'nightmare_booster'],
    ['jacko', 'jacko_countdown'],
    ['nagoriyuki', 'nago_kamuriyuki'],
    ['nagoriyuki', 'nago_wasureyuki'],
  ] as const) {
    const eng = new Engine(fighter, 'ryu', { seed: 1 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = 0;
    p2.pos = 4;
    p1.discard = makeGauge(NORMALS, 3);
    p1.hand = makeGauge(NORMALS, 4);
    p1.gauge = [];
    const card = findCard(CHARACTERS, fighter, key);
    const val = estimateQuickBoostValue(card, p1, p2, 4, eng, CHARACTERS[fighter]);
    assert.ok(val > 0, `${fighter}.${key} should already have positive quick boost value (got ${val})`);
  }

  // Initiation-gated Before moves: Sol Heavy Mob Cemetery (Close 3) & Giovanna Ventania (Close 2)
  const checkInitReach = (
    fighterKey: string,
    cardKey: string,
    dist: number,
    isInitiating: boolean,
    expected: boolean,
    label: string,
  ) => {
    const eng = new Engine(fighterKey, 'ryu', { seed: 1 });
    const p1 = eng.P('p1');
    const p2 = eng.P('p2');
    p1.pos = 0;
    p2.pos = dist;
    p1.gauge = makeGauge(NORMALS, 4);
    const card = findCard(CHARACTERS, fighterKey, cardKey);
    assert.equal(canCardReachAtDist(card, dist, p1, p2, CHARACTERS[fighterKey], undefined, isInitiating), expected, label);
  };
  checkInitReach('sol', 'heavy_mob_cemetery', 4, true, true, 'HMC reaches dist 4 when initiating');
  checkInitReach('sol', 'heavy_mob_cemetery', 4, false, false, 'HMC must not claim Close 3 when defending');
  checkInitReach('sol', 'heavy_mob_cemetery', 1, false, true, 'HMC still hits at dist 1 when defending');
  checkInitReach('giovanna', 'gio_ventania', 4, true, true, 'Ventania reaches dist 4 when initiating');
  checkInitReach('giovanna', 'gio_ventania', 4, false, false, 'Ventania must not claim Close 2 when defending');
  checkInitReach('giovanna', 'gio_ventania', 2, false, true, 'Ventania still hits at dist 2 when defending');
  assert.deepEqual(parseBeforeMoveSpec(findCard(CHARACTERS, 'sol', 'heavy_mob_cemetery').text), { kind: 'close', amount: 3, upTo: false, initiatingOnly: true });
  assert.deepEqual(parseBeforeMoveSpec(findCard(CHARACTERS, 'giovanna', 'gio_ventania').text), { kind: 'close', amount: 2, upTo: false, initiatingOnly: true });

  // Boost choices: poison_clouds, eddie_space, discard_boost
  {
    const engF = new Engine('fang', 'ryu', { seed: 1 });
    engF.P('p1').pos = 0;
    engF.P('p2').pos = 4;
    engF.P('p1').poisonClouds = [];
    const nishikyu = findCard(CHARACTERS, 'fang', 'fang_nishikyu');
    assert.ok(
      estimateQuickBoostValue(nishikyu, engF.P('p1'), engF.P('p2'), 4, engF, CHARACTERS.fang) > 0,
      'F.A.N.G Nishikyu boost should value placing Poison Clouds when < 2 in play',
    );
    engF.P('p1').poisonClouds = [1, 2];
    assert.equal(
      estimateQuickBoostValue(nishikyu, engF.P('p1'), engF.P('p2'), 4, engF, CHARACTERS.fang),
      0,
      'F.A.N.G Nishikyu boost should not add cloud value when 2 clouds are already in play',
    );

    const engZ = new Engine('zato1', 'ryu', { seed: 1 });
    engZ.P('p1').pos = 0;
    engZ.P('p2').pos = 4;
    assert.ok(
      estimateQuickBoostValue(
        findCard(CHARACTERS, 'zato1', 'zato_invite_hell'),
        engZ.P('p1'),
        engZ.P('p2'),
        4,
        engZ,
        CHARACTERS.zato1,
      ) > 0,
      'Zato Invite Hell boost should value eddie_space placement',
    );

    const engV = new Engine('cviper', 'ryu', { seed: 1 });
    engV.P('p1').pos = 0;
    engV.P('p2').pos = 4;
    engV.P('p1').discard = [{ uid: 'nc1', type: 'normal', boost: { continuous: false } }];
    const temple = findCard(CHARACTERS, 'cviper', 'temple_massage');
    assert.equal(
      estimateQuickBoostValue(temple, engV.P('p1'), engV.P('p2'), 4, engV, CHARACTERS.cviper),
      0,
      'Temple Massage should score 0 when discard has no Continuous Boost',
    );
    engV.P('p1').discard = [{ uid: 'cb1', type: 'special', boost: { continuous: true } }];
    assert.equal(
      estimateQuickBoostValue(temple, engV.P('p1'), engV.P('p2'), 4, engV, CHARACTERS.cviper),
      0,
      'Temple Massage boost remains DEFERRED/unimplemented and must not receive fake AI credit',
    );
  }

  // Gauge-scaling ARM MRV (Tager King of Tager)
  {
    const kot = findCard(CHARACTERS, 'tager', 'tager_king_of_tager');
    const kotMrv = (gCount: number) => {
      const eng = new Engine('tager', 'ryu', { seed: 1 });
      const p1 = eng.P('p1');
      const p2 = eng.P('p2');
      p1.pos = 2;
      p2.pos = 4;
      p1.gauge = makeGauge(NORMALS, gCount);
      p1.hand = [{ ...kot, uid: 'k1' }, { ...NORMALS[0], uid: 'n1' }];
      return computeHandCardMrv(p1.hand[0], {
        engine: eng,
        player: p1,
        opp: p2,
        targetDist: 2,
        handCounts: new Map([['tager_king_of_tager', 1], [NORMALS[0].key, 1]]),
        gaugeCount: gCount,
        exceedCost: 3,
        maxHandSize: 7,
        afterEndTurnDraw: false,
        lethalDanger: false,
        charDef: CHARACTERS.tager,
      });
    };
    assert.ok(kotMrv(4) > kotMrv(0), 'Tager King of Tager MRV should scale up with Gauge');
  }
});

test('Scope B regression: Ragna, Bang, Millia, I-No, Axl, Hakumen, Ken, Akuma, and Tager mechanical + AI parity', () => {
  const { Engine, CHARACTERS, NORMALS, GG_NORMALS } = loadHeadlessGlobals();
  const blk = NORMALS.find((c: any) => c.key === 'block');
  const ggBlk = GG_NORMALS.find((c: any) => c.key === 'gg_block');

  // 1. Ragna Devoured By Darkness Exceed (+0~1 RNG, +1 SPD)
  {
    const e = new Engine('ragna', 'ken', { seed: 1, silent: true });
    const p1 = e.P('p1'), p2 = e.P('p2');
    p1.exceeded = true;
    p1.pos = 2; p2.pos = 5;
    p1.hand = [{ ...findCard(CHARACTERS, 'ragna', 'ragna_devoured_by_darkness'), uid: 'd1' }];
    p1.gauge = makeGauge(NORMALS, 3);
    p2.hand = [{ ...blk, uid: 'b1' }];
    const s = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: e.resolveStrikeCardSelection(p1, { type: 'hand', uid: 'd1' }),
      defenderSel: e.resolveStrikeCardSelection(p2, { type: 'hand', uid: 'b1' }),
      gaugePay: {},
    });
    let st = s.next();
    while (!st.done) st = s.next(null);
    assert.ok(p2.life < 30, 'Exceeded Devoured By Darkness should hit at Range 3');
  }

  // 2. Bang The Ultimate Bang offers optional retreat at Range 3 (does not auto-whiff)
  {
    const e = new Engine('bang', 'ragna', { seed: 1, silent: true });
    const p1 = e.P('p1'), p2 = e.P('p2');
    p1.pos = 2; p2.pos = 5;
    p1.hand = [{ ...findCard(CHARACTERS, 'bang', 'bang_the_ultimate_bang'), uid: 'u1' }];
    p1.discard = makeGauge(NORMALS, 4);
    p1.gauge = makeGauge(NORMALS, 4);
    p2.hand = [{ ...blk, uid: 'b1' }];
    const s = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: e.resolveStrikeCardSelection(p1, { type: 'hand', uid: 'u1' }),
      defenderSel: e.resolveStrikeCardSelection(p2, { type: 'hand', uid: 'b1' }),
      gaugePay: {},
    });
    let st = s.next();
    assert.equal(st.value?.type, 'optional_retreat');
    st = s.next(false);
    while (!st.done) st = s.next(null);
    assert.equal(p1.pos, 2);
    assert.ok(p2.life < 30, 'Declining optional retreat at Range 3 lands The Ultimate Bang');
  }

  // 3. Millia Bad Moon interactive Advance 1 or 2 + Tandem Top conditional draw/return
  {
    const e = new Engine('millia', 'axl', { seed: 1, silent: true });
    const p1 = e.P('p1'), p2 = e.P('p2');
    p1.pos = 0; p2.pos = 1;
    p1.hand = [{ ...findCard(CHARACTERS, 'millia', 'bad_moon'), uid: 'bm1' }];
    p2.hand = [{ ...ggBlk, uid: 'b1' }];
    const s = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: e.resolveStrikeCardSelection(p1, { type: 'hand', uid: 'bm1' }),
      defenderSel: e.resolveStrikeCardSelection(p2, { type: 'hand', uid: 'b1' }),
      gaugePay: {},
    });
    let st = s.next();
    assert.equal(st.value?.type, 'self_move');
    st = s.next(2); // Advance 1 from 0 crosses p2=1 to pos 2 (Range 1!)
    while (!st.done) st = s.next(null);
    assert.equal(p1.pos, 2);
    assert.ok(p2.life < 30, 'Bad Moon choosing Advance 1 hits from p1=0, p2=1');

    // Tandem Top Retreat must NOT draw or return to hand; cross-up Advance DOES both
    p1.pos = 3; p2.pos = 5;
    p1.hand = [{ ...findCard(CHARACTERS, 'millia', 'tandem_top'), uid: 'tt1' }];
    e.playBoost(p1, p2, 'tt1', [], { moveDirection: 'retreat' });
    assert.equal(p1.hand.length, 0, 'Tandem Top Retreat must not draw or return to hand');

    p1.pos = 4; p2.pos = 5;
    p1.deck = [{ ...ggBlk, uid: 'd1' }];
    p1.hand = [{ ...findCard(CHARACTERS, 'millia', 'tandem_top'), uid: 'tt2' }];
    e.playBoost(p1, p2, 'tt2', [], { moveDirection: 'advance' });
    assert.ok(p1.hand.some((c: any) => c.key === 'tandem_top'), 'Tandem Top cross-up returns to hand');
    assert.equal(p1.hand.length, 2, 'Tandem Top cross-up draws 1 and returns itself');
  }

  // 4. I-No Megalomania Boost goes to Gauge when opp has 0 Gauge
  {
    const e = new Engine('ino', 'axl', { seed: 1, silent: true });
    const p1 = e.P('p1'), p2 = e.P('p2');
    p1.pos = 3; p2.pos = 4;
    p1.hand = [
      { ...findCard(CHARACTERS, 'ino', 'ino_megalomania'), uid: 'm1' },
      { ...GG_NORMALS.find((c: any) => c.key === 'gg_slash'), uid: 's1' },
    ];
    p2.hand = [{ ...ggBlk, uid: 'b1' }];
    e.playBoost(p1, p2, 'm1', [], {});
    const s = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: e.resolveStrikeCardSelection(p1, { type: 'hand', uid: 's1' }),
      defenderSel: e.resolveStrikeCardSelection(p2, { type: 'hand', uid: 'b1' }),
      gaugePay: {},
    });
    let st = s.next();
    while (!st.done) st = s.next(null);
    assert.ok(p1.gauge.some((c: any) => c.key === 'ino_megalomania'), 'Megalomania Boost goes to Gauge on empty opp Gauge');
  }

  // 5. Bang Infinite Chaos returns to hand when Exceeded + Fatal Eruption no immediate neutral advance
  {
    const e = new Engine('bang', 'ragna', { seed: 1, silent: true });
    const p1 = e.P('p1'), p2 = e.P('p2');
    p1.exceeded = true;
    p1.pos = 3; p2.pos = 4;
    p1.hand = [
      { ...findCard(CHARACTERS, 'bang', 'bang_infinite_chaos'), uid: 'ic1' },
      { ...NORMALS.find((c: any) => c.key === 'grasp'), uid: 'g1' },
      { ...blk, uid: 'f1' },
    ];
    p2.hand = [{ ...blk, uid: 'b1' }];
    e.playBoost(p1, p2, 'ic1', ['f1'], {});
    const s = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: e.resolveStrikeCardSelection(p1, { type: 'hand', uid: 'g1' }),
      defenderSel: e.resolveStrikeCardSelection(p2, { type: 'hand', uid: 'b1' }),
      gaugePay: {},
    });
    let st = s.next();
    while (!st.done) st = s.next({ amount: 1, direction: 'retreat' });
    assert.ok(p1.hand.some((c: any) => c.key === 'bang_infinite_chaos'), 'Exceeded Infinite Chaos Boost returns to hand');

    const feSummary = getBoostEffectSummary(findCard(CHARACTERS, 'bang', 'bang_fatal_eruption'));
    assert.equal(feSummary.advance, 0, 'Fatal Eruption must not credit immediate neutral advance');
  }

  // 6. Axl Sickle Storm enforces cannotCancel + positive estimateQuickBoostValue
  {
    const e = new Engine('axl', 'may', { seed: 1, silent: true });
    const p1 = e.P('p1'), p2 = e.P('p2');
    p1.pos = 2; p2.pos = 6;
    const ss = { ...findCard(CHARACTERS, 'axl', 'sickle_storm'), uid: 'ss1' };
    const sf = { ...findCard(CHARACTERS, 'axl', 'sickle_flash'), uid: 'sf1' };
    p1.hand = [ss];
    p1.gauge = [{ ...ggBlk, uid: 'g1' }];
    p1.deck = [{ ...ggBlk, uid: 'd1' }, { ...ggBlk, uid: 'd2' }, sf];
    assert.ok(estimateQuickBoostValue(ss, p1, p2, 4, e, CHARACTERS.axl) > 0, 'Sickle Storm boost has positive quick value');
    const stepRes = e.applyNeutralStep('p1', {
      type: 'boost',
      cardKey: 'sickle_storm',
      uid: 'ss1',
      deckLookChoice: { chosenUid: 'sf1', mode: 'boost' },
      cancel: true,
    });
    assert.equal(stepRes.canceled, false, 'Sickle Storm peeked boost cannot be Canceled');
  }

  // 7. Hakumen Exceed spendGaugeIfAble free + Akumetsu opponentCannotMoveDuringStrike
  {
    const e = new Engine('hakumen', 'ragna', { seed: 1, silent: true });
    const p1 = e.P('p1'), p2 = e.P('p2');
    p1.exceeded = true;
    p1.gauge = [];
    assert.equal(e.spendGaugeIfAble(p1, 1), true, 'Exceeded Hakumen treats spendGaugeIfAble as fully paid');
    assert.equal(findCard(CHARACTERS, 'hakumen', 'haku_akumetsu').hooks.opponentCannotMoveDuringStrike, true);
  }

  // 8. Ken Critical Before: Close 2 reaches Range 5 & Ragna Hell's Fang quantizes lifeSpendForDraw to even steps
  {
    const eKen = new Engine('ken', 'guile', { seed: 1, silent: true });
    const kp1 = eKen.P('p1'), kp2 = eKen.P('p2');
    kp1.pos = 1; kp2.pos = 6;
    const kb = { ...findCard(CHARACTERS, 'ken', 'knee_bash'), uid: 'kb1' };
    kp1.hand = [kb];
    kp1.gauge = [{ ...blk, uid: 'kg1' }];
    assert.equal(canCardReachAtDist(kb, 5, kp1, kp2, CHARACTERS.ken, undefined, true), true, 'Ken Knee Bash Critical reaches Range 5');

    const eRag = new Engine('ragna', 'ken', { seed: 1, silent: true });
    const rp1 = eRag.P('p1');
    rp1.life = 13;
    const hf = { ...findCard(CHARACTERS, 'ragna', 'ragna_hells_fang'), uid: 'hf1' };
    rp1.hand = [hf, { ...blk, uid: 'b1' }, { ...blk, uid: 'b2' }, { ...blk, uid: 'b3' }, { ...blk, uid: 'b4' }];
    const macros = enumerateCanonicalNeutralMacros(eRag, 'p1', { Engine, CHARACTERS, NORMALS, GG_NORMALS });
    const hfMacro = macros.find((m: any) => m.cardKey === 'ragna_hells_fang');
    assert.equal(
      ((hfMacro?.payload?.boostChoice as Record<string, any> | undefined)?.lifeSpendForDraw || 0) % 2,
      0,
      'Hell\'s Fang lifeSpendForDraw must be quantized to multiples of 2',
    );
  }
});

test('Zangief Range-1 efficiency, anti-Zangief spacing, and underperformer AI/cards fixes (Millia, Axl, Platinum)', () => {
  const globals = loadHeadlessGlobals();
  const { Engine, CHARACTERS, NORMALS, GG_NORMALS } = globals;
  const blk = NORMALS.find((c: any) => c.key === 'block');
  const ggBlk = GG_NORMALS.find((c: any) => c.key === 'gg_block');

  // 1. interactiveHit shadowing fixes: Millia Septem Voices, Max Thunder German Suplex, Ash Psychic Grab
  {
    const e = new Engine('millia', 'axl', { seed: 1, silent: true });
    const p1 = e.P('p1'), p2 = e.P('p2');
    p1.pos = 2; p2.pos = 5;
    p1.hand = [{ ...findCard(CHARACTERS, 'millia', 'septem_voices'), uid: 'sv1' }];
    p1.gauge = makeGauge(GG_NORMALS, 2);
    p1.deck = [{ ...ggBlk, uid: 'd1' }, { ...ggBlk, uid: 'd2' }];
    p2.hand = [{ ...ggBlk, uid: 'b1' }, { ...ggBlk, uid: 'b2' }];
    const s = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: e.resolveStrikeCardSelection(p1, { type: 'hand', uid: 'sv1' }),
      defenderSel: e.resolveStrikeCardSelection(p2, { type: 'hand', uid: 'b1' }),
      gaugePay: {},
    });
    let st = s.next();
    while (!st.done) st = s.next({ direction: 'retreat', amount: 1 });
    assert.equal(p1.hand.length, 1, 'Septem Voices must draw 1 on hit via afterInteractiveMove');
    assert.equal(p2.hand.length, 0, 'Septem Voices must discard 1 random opp card on hit');

    const german = findCard(CHARACTERS, 'maxthunder', 'maxthunder_german_suplex');
    assert.equal(typeof german.hooks.afterInteractiveMove, 'function', 'German Suplex Advantage moved to afterInteractiveMove');
    assert.equal(german.hooks.hit, undefined);
    const psychic = findCard(CHARACTERS, 'ash', 'ash_psychic_grab');
    assert.equal(typeof psychic.hooks.afterInteractiveMove, 'function', 'Psychic Grab discard moved to afterInteractiveMove');
    assert.equal(psychic.hooks.hit, undefined);
  }

  // 2. Zangief Double Lariat Critical offers afterSelfMove 1 or 2 and stays at Range 1
  {
    const e = new Engine('zangief', 'axl', { seed: 1, silent: true });
    const p1 = e.P('p1'), p2 = e.P('p2');
    p1.pos = 3; p2.pos = 4;
    p1.exceeded = true;
    p1.gauge = makeGauge(NORMALS, 2);
    p1.hand = [{ ...findCard(CHARACTERS, 'zangief', 'double_lariat'), uid: 'dl1' }];
    p2.hand = [{ ...ggBlk, uid: 'b1' }];
    const s = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: e.resolveStrikeCardSelection(p1, { type: 'hand', uid: 'dl1' }),
      defenderSel: e.resolveStrikeCardSelection(p2, { type: 'hand', uid: 'b1' }),
      gaugePay: { p1: true },
    });
    let st = s.next();
    let sawSelfMove = false;
    while (!st.done) {
      if (st.value?.type === 'self_move' && st.value?.timing === 'after') {
        sawSelfMove = true;
        const picked = resolveStrikeYield(e, st.value, CHARACTERS);
        assert.equal(Math.abs(Number(picked) - p2.pos), 1, 'Zangief AI must choose space keeping Range 1');
        st = s.next(picked);
      } else {
        st = s.next(null);
      }
    }
    assert.equal(sawSelfMove, true, 'Double Lariat Critical must yield interactive afterSelfMove');
    assert.equal(Math.abs(p1.pos - p2.pos), 1, 'Zangief must stay at Range 1 after Double Lariat Critical');
  }

  // 3. Axl Sickle Flash / Snail 2-or-3 boost choices + Winter Mantis push vs no-op prune
  {
    const e = new Engine('axl', 'zangief', { seed: 1, silent: true });
    const p1 = e.P('p1'), p2 = e.P('p2');
    p1.pos = 3; p2.pos = 7; // dist 4
    const snail = { ...findCard(CHARACTERS, 'axl', 'snail'), uid: 'sn1' };
    p1.hand = [snail];
    e.playBoost(p1, p2, 'sn1', [], { advanceSteps: 2 });
    assert.equal(p1.pos, 5, 'Snail boost must honor advanceSteps=2');

    p1.pos = 3; p2.pos = 4; // dist 1 vs Zangief
    const sf = { ...findCard(CHARACTERS, 'axl', 'sickle_flash'), uid: 'sf1' };
    p1.hand = [sf];
    e.playBoost(p1, p2, 'sf1', [], { advanceSteps: 2 });
    assert.equal(p1.pos, 1, 'Sickle Flash boost must honor advanceSteps=2');

    // Winter Mantis: Range 5 full hand -> pruned; Range 1 vs Zangief with Gauge -> spends Force to Push
    const wm = { ...findCard(CHARACTERS, 'axl', 'winter_mantis'), uid: 'wm1' };
    p1.pos = 0; p2.pos = 5;
    p1.hand = [wm, { ...ggBlk, uid: 'h1' }, { ...ggBlk, uid: 'h2' }, { ...ggBlk, uid: 'h3' }, { ...ggBlk, uid: 'h4' }, { ...ggBlk, uid: 'h5' }, { ...ggBlk, uid: 'h6' }];
    const farMacros = enumerateCanonicalNeutralMacros(e, 'p1', globals);
    assert.equal(farMacros.some((m) => m.cardKey === 'winter_mantis'), false, 'Winter Mantis no-op 0F boost must be pruned at Range 5 full hand');

    p1.pos = 3; p2.pos = 4;
    p2.gauge = makeGauge(NORMALS, 2);
    const wmChoice = buildCanonicalBoostChoice(e, p1, p2, wm, [], globals);
    assert.ok(Array.isArray(wmChoice.bonusForceUids) && wmChoice.bonusForceUids.length >= 1, 'Winter Mantis at Range 1 vs Zangief must spend Force to Push');
  }

  // 4. Anti-Zangief Range-1 brawler bonus & spacing score
  {
    const e = new Engine('millia', 'zangief', { seed: 1, silent: true });
    const p1 = e.P('p1'), p2 = e.P('p2');
    p1.pos = 3; p2.pos = 4; // Range 1
    p2.exceeded = true;
    p2.gauge = makeGauge(NORMALS, 2);
    assert.equal(computeRange1BrawlerBonus(p2, 1, CHARACTERS.zangief), 1.15);
    assert.equal(computeRange1BrawlerBonus(p2, 2, CHARACTERS.zangief), 0);
    p1.hand = [{ ...GG_NORMALS.find((c: any) => c.key === 'gg_grasp'), uid: 'g1' }, { ...ggBlk, uid: 'b1' }];
    const retScore = scoreNeutralActionQuick(e, 'p1', {
      actionId: 'move:2', label: 'Retreat 1', payload: { type: 'move', targetSpace: 2, direction: 'retreat', steps: 1, forceUids: ['b1'], forceCardKeys: [] }, forceCost: 1, targetSpace: 2,
    }, globals);
    assert.ok(retScore > 0, `Millia retreating from Exceeded Zangief at R1 should score positively (got ${retScore})`);
  }

  // 5. Platinum yields: zone_card_pick stacks Continuous Boost, sustain_boost skips sustained, Cleanup declines low deck/non-cont
  {
    const e = new Engine('platinum', 'ryu', { seed: 1, silent: true });
    const p1 = e.P('p1');
    const momo = { ...findCard(CHARACTERS, 'platinum', 'plat_mystique_momo'), uid: 'mm1' };
    const magicka = { ...findCard(CHARACTERS, 'platinum', 'plat_happy_magicka'), uid: 'hm1' };
    const instant = { ...blk, uid: 'in1', boost: { force: 0, continuous: false } };
    const pickTop = resolveStrikeYield(e, {
      type: 'zone_card_pick',
      playerId: 'p1',
      fromZone: 'discard',
      toZone: 'deck_top',
      count: 1,
      cards: [instant, magicka],
      allowDecline: true,
    } as any, CHARACTERS);
    assert.deepEqual(pickTop, ['hm1'], 'Platinum Cure.Typhoon must pick Continuous Boost over Instant for Cleanup');

    p1.boostsInPlay = [
      { card: momo, sustained: false, _sustainOnce: true },
      { card: magicka, sustained: false },
    ];
    const sustainPick = resolveStrikeYield(e, {
      type: 'named_choice_effect',
      playerId: 'p1',
      options: [
        { key: 'sustain_boost_0', label: 'Sustain Momo' },
        { key: 'sustain_boost_1', label: 'Sustain Magicka' },
      ],
      allowDecline: true,
    } as any, CHARACTERS);
    assert.equal(sustainPick, 'sustain_boost_1', 'Dramatic Sammy must skip already-sustained index 0');

    p1.reshuffleUsed = true;
    p1.deck = [{ ...blk, uid: 'd1' }, { ...blk, uid: 'd2' }, { ...blk, uid: 'd3' }, { ...blk, uid: 'd4' }];
    const revealLow = resolveStrikeYield(e, {
      type: 'named_choice_effect',
      playerId: 'p1',
      options: [{ key: 'reveal', label: 'Reveal' }],
      allowDecline: true,
    } as any, CHARACTERS);
    assert.equal(revealLow, null, 'Platinum Cleanup must decline reveal on low Cycle-2 deck');
  }
});
