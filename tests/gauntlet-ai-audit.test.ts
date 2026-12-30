import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import {
  canCardReachAtDist,
  computeDiminishingBoostSum,
  computeRange1BrawlerBonus,
  getBoostEffectSummary,
  scoreContinuousBoostCard,
} from '../src/ai/calibration/features.ts';
import { buildCardPoolFromRawData } from '../src/ai/layer1/roster-adapter.ts';
import { resolveStrikeYield } from '../src/ai/layer2/yield-policy.ts';
import { enumerateActorStrikeActions } from '../src/ai/layer2/strike-resolver.ts';
import { parseBeforeMoveSpec } from '../src/ai/layer1/types.ts';
import {
  buildCanonicalBoostChoice,
  computeHandCardMrv,
  enumerateCanonicalNeutralMacros,
  estimateQuickBoostValue,
  selectBestOverdriveOption,
  selectCanonicalForce,
} from '../src/ai/layer3/force-pruner.ts';
import {
  evaluateSinglePlayerNeutralEquity,
  getPositioningTextFlags,
  getPublicThreatProfile,
  scoreNeutralActionQuick,
  scoreOpponentBoostCounterplay,
} from '../src/ai/layer3/neutral-evaluator.ts';
import { chooseModernMulliganKeys } from '../src/ai/layer3/policy.ts';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadHeadlessGlobals(): { Engine: any; CHARACTERS: Record<string, any>; NORMALS: any; GG_NORMALS: any; SimulateStrikePreview: any } {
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
    'globalThis.CHARACTERS = CHARACTERS; globalThis.NORMALS = NORMALS; if (typeof GG_NORMALS !== "undefined") globalThis.GG_NORMALS = GG_NORMALS; globalThis.Engine = Engine; if (typeof SimulateStrikePreview !== "undefined") globalThis.SimulateStrikePreview = SimulateStrikePreview;',
    ctx,
  );
  return {
    Engine: ctx.Engine,
    CHARACTERS: ctx.CHARACTERS,
    NORMALS: ctx.NORMALS,
    GG_NORMALS: ctx.GG_NORMALS,
    SimulateStrikePreview: ctx.SimulateStrikePreview,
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

test('14-gauntlet AI improvements: Platinum unknown boosts & reach parity, Millia kit/Cancel discipline, Faust debuff & action', () => {
  const globals = loadHeadlessGlobals();
  const { Engine, CHARACTERS, NORMALS, GG_NORMALS } = globals;
  const blk = NORMALS.find((c: any) => c.key === 'block');
  const grasp = NORMALS.find((c: any) => c.key === 'grasp');
  const sweep = NORMALS.find((c: any) => c.key === 'sweep');
  const cross = NORMALS.find((c: any) => c.key === 'cross');
  const ggBlk = GG_NORMALS.find((c: any) => c.key === 'gg_block');

  // 1. Platinum boost-reach parity (features.ts & Layer 1 CardPool.canReach vs Engine)
  {
    const ch = CHARACTERS.platinum;
    const pool = buildCardPoolFromRawData(ch, NORMALS);
    const combos = [
      ['plat_cure_dot_typhoon'],
      ['plat_happy_magicka'],
      ['plat_mystique_momo'],
      ['plat_cure_dot_typhoon', 'plat_happy_magicka'],
      ['plat_happy_magicka', 'plat_mystique_momo'],
    ];
    for (const boostKeys of combos) {
      for (const c of [...ch.specials, ...NORMALS]) {
        if (c.alwaysMiss || !c.range) continue;
        for (const [pos1, pos2] of [[0, 1], [2, 3], [2, 4], [2, 5], [3, 4], [4, 5], [7, 8]]) {
          const sim = new Engine('platinum', 'ragna', { silent: false, seed: 7 });
          const sp1 = sim.P('p1'), sp2 = sim.P('p2');
          sp1.pos = pos1; sp2.pos = pos2;
          sp1.boostsInPlay = boostKeys.map((bk) => ({
            card: Engine.createCardInstance('platinum', bk, () => sim.nextUid()),
            ownerId: 'p1',
          }));
          sp2.boostsInPlay = [];
          sp1.gauge = makeGauge(NORMALS, 4);
          sp1.discard = [];
          const dist = Math.abs(pos1 - pos2);
          const fReach = canCardReachAtDist(c, dist, sp1, sp2, ch, undefined, true);
          const desc = pool.cards.find((x: any) => x.key === c.key);
          const boostMods = {
            ...sim.activeBoostMods(sp1),
            grantsBeforePull: sp1.boostsInPlay.reduce((s: number, b: any) => s + (Number(b.card?.boost?.grantsBeforePull) || 0), 0),
          };
          const l1Reach = desc ? pool.canReach(desc, dist, {
            isInitiating: true,
            oppExceeded: false,
            oppGaugeCount: 4,
            attackerPos: pos1,
            defenderPos: pos2,
            boostMods,
            oppBoostCount: boostKeys.length,
          }) : fReach;
          const aCard = Engine.createCardInstance('platinum', c.key, () => sim.nextUid());
          const dCard = Engine.createCardInstance('ragna', 'block', () => sim.nextUid());
          sim.runStrikeAuto(
            { initiator: 'p1', attackerSel: { card: aCard, fromWildSwing: false, exBonus: false }, defenderSel: { card: dCard, fromWildSwing: false, exBonus: false } },
            (req: any) => resolveStrikeYield(sim, req, CHARACTERS),
          );
          const rangeEv = sim.lastStrikeInfo?.timeline?.find((t: any) => t.phase === 'range' && t.actor === 'p1');
          const engineReach = rangeEv ? !!rangeEv.hitLanded : false;
          assert.equal(fReach, engineReach, `features.ts mismatch: [${boostKeys.join('+')}] ${c.key} @ (${pos1},${pos2})`);
          assert.equal(l1Reach, engineReach, `L1 CardPool mismatch: [${boostKeys.join('+')}] ${c.key} @ (${pos1},${pos2})`);
        }
      }
    }
  }

  // 2. Platinum unknown-boost Cleanup (LIFO knownDeckTop, 0% vs high% unknown deck), Mystique Momo rescue, sustain decline, pre-Exceed Gauge preservation, Dream Sally non-trap
  {
    const e = new Engine('platinum', 'ragna', { seed: 1, silent: true });
    const p1 = e.P('p1'), p2 = e.P('p2');
    p1.pos = 3; p2.pos = 4; // dist 1
    p1.reshuffleUsed = false;

    // LIFO knownDeckTop: true top is 'cross' (non-continuous) -> decline
    p1.knownDeckTop = ['plat_dramatic_sammy', 'cross'];
    p1.deck = [{ ...findCard(CHARACTERS, 'platinum', 'plat_dramatic_sammy'), uid: 'd1' }, { ...cross, uid: 'd2' }];
    assert.equal(
      resolveStrikeYield(e, { type: 'named_choice_effect', playerId: 'p1', options: [{ key: 'reveal', label: 'Reveal' }], allowDecline: true } as any, CHARACTERS),
      null,
      'Platinum Cleanup must read LIFO top (last element) and decline non-continuous top card',
    );

    // LIFO knownDeckTop: true top is 'grasp' (continuous) -> reveal
    p1.knownDeckTop = ['cross', 'grasp'];
    p1.deck = [{ ...cross, uid: 'd1' }, { ...grasp, uid: 'd2' }];
    assert.equal(
      resolveStrikeYield(e, { type: 'named_choice_effect', playerId: 'p1', options: [{ key: 'reveal', label: 'Reveal' }], allowDecline: true } as any, CHARACTERS),
      'reveal',
      'Platinum Cleanup must reveal when LIFO top card is a beneficial Continuous Boost',
    );

    // Unknown deck with 0 Continuous Boosts -> decline
    p1.knownDeckTop = [];
    p1.deck = [{ ...cross, uid: 'd1' }, { ...blk, uid: 'd2' }, { ...cross, uid: 'd3' }];
    assert.equal(
      resolveStrikeYield(e, { type: 'named_choice_effect', playerId: 'p1', options: [{ key: 'reveal', label: 'Reveal' }], allowDecline: true } as any, CHARACTERS),
      null,
      'Platinum Cleanup must decline when 0 Continuous Boosts remain in unknown deck',
    );

    // Unknown deck with 100% beneficial Continuous Boosts -> reveal
    p1.deck = [
      { ...grasp, uid: 'd1' },
      { ...sweep, uid: 'd2' },
      { ...findCard(CHARACTERS, 'platinum', 'plat_mystique_momo'), uid: 'd3' },
    ];
    assert.equal(
      resolveStrikeYield(e, { type: 'named_choice_effect', playerId: 'p1', options: [{ key: 'reveal', label: 'Reveal' }], allowDecline: true } as any, CHARACTERS),
      'reveal',
      'Platinum Cleanup must reveal when unknown deck has high Continuous Boost ratio',
    );

    // Mystique Momo discard_own_boost rescues Range-2 attack blocked by Cure Dot Typhoon (+1~2 RNG)
    p1.pos = 2; p2.pos = 4; // dist 2
    const typhoon = { ...findCard(CHARACTERS, 'platinum', 'plat_cure_dot_typhoon'), uid: 'ct1' };
    const momo = { ...findCard(CHARACTERS, 'platinum', 'plat_mystique_momo'), uid: 'mm1' };
    (e as any)._resolvingCards = { p1: momo };
    p1.boostsInPlay = [{ card: typhoon, ownerId: 'p1', _sustainOnce: true }];
    assert.equal(
      resolveStrikeYield(e, {
        type: 'named_choice_effect',
        playerId: 'p1',
        options: [{ key: 'discard_own_boost_0', label: 'Discard Cure Dot Typhoon (+2 POW)' }],
        allowDecline: true,
      } as any, CHARACTERS),
      'discard_own_boost_0',
      'Mystique Momo must discard Cure Dot Typhoon to rescue an otherwise whiffing Range-2 attack',
    );
    delete (e as any)._resolvingCards;

    // Mystique Momo discards expiring non-sustained Sweep (+2 SPD already locked) for +2 POW
    p1.boostsInPlay = [{ card: { ...sweep, uid: 'sw1' }, ownerId: 'p1' }];
    assert.equal(
      resolveStrikeYield(e, {
        type: 'named_choice_effect',
        playerId: 'p1',
        options: [{ key: 'discard_own_boost_0', label: 'Discard Sweep (+2 POW)' }],
        allowDecline: true,
      } as any, CHARACTERS),
      'discard_own_boost_0',
      'Mystique Momo should sacrifice expiring non-sustained Sweep for +2 POW',
    );

    // Exceed sustain declines Cure Dot Typhoon at Range 1 when holding pure Range-1 attacks (Grasp + Assault)
    const assault = NORMALS.find((c: any) => c.key === 'assault');
    p1.pos = 3; p2.pos = 4; // dist 1
    p1.hand = [{ ...grasp, uid: 'g1' }, { ...assault, uid: 'as1' }];
    p1.boostsInPlay = [{ card: typhoon, ownerId: 'p1' }];
    assert.equal(
      resolveStrikeYield(e, {
        type: 'named_choice_effect',
        playerId: 'p1',
        options: [{ key: 'ct1', label: 'Sustain Cure Dot Typhoon' }],
        allowDecline: true,
      } as any, CHARACTERS),
      null,
      'Platinum must decline sustaining Cure Dot Typhoon when it locks out her Range-1 hand',
    );

    // Pre-Exceed Gauge preserves Continuous Boost for overdrivePreference: 'continuous_boost'
    p1.exceeded = false;
    p1.hand = [{ ...cross, uid: 'hx1' }];
    p1.gauge = [{ ...grasp, uid: 'gg_cont' }, { ...cross, uid: 'gg_inst' }];
    const fp = selectCanonicalForce(e, p1, p2, 1, { targetDist: 1, charDef: CHARACTERS.platinum });
    assert.ok(fp && !fp.forceUids.includes('gg_cont'), 'Platinum pre-Exceed Force selection must protect Continuous Boosts in Gauge');

    // Dream Sally onEndOfStrike (draw 1, no onEndOfStrikeMaxRange) must not trigger opponent damage-trap penalty
    p2.boostsInPlay = [{ card: findCard(CHARACTERS, 'platinum', 'plat_dream_sally'), ownerId: 'p2' }];
    assert.equal(scoreOpponentBoostCounterplay(p2, 2, true), 0, 'Dream Sally draw boost is not an opponent damage trap');

    // Platinum continuous boost score checks: Typhoon penalized at R1, Momo distance-aware, Sammy discounted off R2, Jeanne discounted
    const tyCard = findCard(CHARACTERS, 'platinum', 'plat_cure_dot_typhoon');
    assert.ok(scoreContinuousBoostCard(tyCard, 1) < scoreContinuousBoostCard(tyCard, 3), 'Cure Dot Typhoon must score lower at R1 than R3');
    const sammyCard = findCard(CHARACTERS, 'platinum', 'plat_dramatic_sammy');
    assert.ok(scoreContinuousBoostCard(sammyCard, 2) > scoreContinuousBoostCard(sammyCard, 1), 'Dramatic Sammy boost must score higher at R2 than R1');
    const momoCard = findCard(CHARACTERS, 'platinum', 'plat_mystique_momo');
    assert.ok(scoreContinuousBoostCard(momoCard, 3) > scoreContinuousBoostCard(momoCard, 1), 'Mystique Momo boost must score higher at R3 than R1');
  }

  // 3. Millia improvements: continuous boost scoring, Tandem Top returnsToHand, Cancel chaining cap
  {
    const ironSavior = findCard(CHARACTERS, 'millia', 'iron_savior');
    const winger = findCard(CHARACTERS, 'millia', 'winger');
    const septem = findCard(CHARACTERS, 'millia', 'septem_voices');
    const tandem = findCard(CHARACTERS, 'millia', 'tandem_top');
    assert.ok(scoreContinuousBoostCard(ironSavior, 1) >= 0.75, `Iron Savior boost should credit Hit: Advantage (got ${scoreContinuousBoostCard(ironSavior, 1)})`);
    assert.ok(scoreContinuousBoostCard(winger, 1) >= 1.1, `Winger boost should credit hitChoice draw_or_advantage (got ${scoreContinuousBoostCard(winger, 1)})`);
    assert.ok(scoreContinuousBoostCard(septem, 1) >= 1.1, `Septem Voices boost should credit random discard (got ${scoreContinuousBoostCard(septem, 1)})`);
    assert.equal(getBoostEffectSummary(tandem, 1).returnsToHand, true, 'Tandem Top boost at R1 must report returnsToHand');

    const e = new Engine('millia', 'ragna', { seed: 1, silent: true });
    const p1 = e.P('p1'), p2 = e.P('p2');
    p1.pos = 3; p2.pos = 4;
    p1.gauge = makeGauge(NORMALS, 4);
    p1.hand = [{ ...ironSavior, uid: 'is1' }, { ...ggBlk, uid: 'b1' }];
    p1.turnState.canceledThisTurn = true;
    const macros = enumerateCanonicalNeutralMacros(e, 'p1', globals);
    assert.equal(macros.some((m) => m.payload.cancel), false, 'Millia must not chain a 2nd Cancel in one turn when opp.life > 8');
  }

  // 4. Faust improvements: targetPlayer:'opponent' debuff valuation + Character Action Strike scoring
  {
    const snip = findCard(CHARACTERS, 'faust', 'faust_snip_snip_snip');
    const negBoostSum = computeDiminishingBoostSum([{ card: snip }], 2, false);
    assert.ok(negBoostSum <= -0.7, `Negative opponent debuff boost must keep full 1.0x weight (got ${negBoostSum})`);
    const e = new Engine('faust', 'ragna', { seed: 1, silent: true });
    const p1 = e.P('p1'), p2 = e.P('p2');
    p1.pos = 3; p2.pos = 4;
    p1.deck = [{ ...ggBlk, uid: 'd1' }, { ...ggBlk, uid: 'd2' }, { ...ggBlk, uid: 'd3' }, { ...ggBlk, uid: 'd4' }];
    p1.hand = [{ ...findCard(CHARACTERS, 'faust', 'faust_scarecrow'), uid: 'sc1' }, { ...GG_NORMALS.find((c: any) => c.key === 'gg_grasp'), uid: 'g1' }];
    const snipVal = estimateQuickBoostValue(snip, p1, p2, 1, e, CHARACTERS.faust);
    assert.ok(snipVal > 1.0, `Faust Snip Snip Snip debuff boost must score strongly positive (got ${snipVal})`);
    const actScore = scoreNeutralActionQuick(e, 'p1', {
      actionId: 'action', label: 'Action', payload: { type: 'action' }, forceCost: 0,
    }, globals);
    const strikeScore = scoreNeutralActionQuick(e, 'p1', {
      actionId: 'strike', label: 'Strike', payload: { type: 'strike' }, forceCost: 0,
    }, globals);
    assert.ok(actScore > strikeScore, `Faust free-boost Action (${actScore}) should outscore plain Strike (${strikeScore}) with healthy deck`);
  }
});

test('Category A fixes: Dream Sally order & publicKnownDeckTop, Miracle Jeanne range-safe revive, activeBoostMods.grantsBeforePull, and Iron Savior Before boost', () => {
  const globals = loadHeadlessGlobals();
  const { Engine, CHARACTERS, NORMALS, GG_NORMALS } = globals;
  const blk = NORMALS.find((c: any) => c.key === 'block');
  const grasp = NORMALS.find((c: any) => c.key === 'grasp');
  const cross = NORMALS.find((c: any) => c.key === 'cross');
  const ggBlk = GG_NORMALS.find((c: any) => c.key === 'gg_block');

  // 1. Dream Sally Boost: draws top of deck FIRST, then returns attack onto deck top and syncs both knownDeckTop & publicKnownDeckTop
  {
    const eng = new Engine('platinum', 'ragna', { silent: true, seed: 42 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 2; p2.pos = 4; // dist 2
    const sally = Engine.createCardInstance('platinum', 'plat_dream_sally', () => eng.nextUid());
    const strikeCard = Engine.createCardInstance('platinum', 'plat_mystique_momo', () => eng.nextUid());
    const topCard = Engine.createCardInstance('platinum', 'cross', () => eng.nextUid());
    const defCard = Engine.createCardInstance('ragna', 'block', () => eng.nextUid());
    p1.hand = [];
    p1.deck = [Engine.createCardInstance('platinum', 'spike', () => eng.nextUid()), topCard];
    p1.knownDeckTop = [];
    p1.publicKnownDeckTop = [];
    p1.boostsInPlay = [{ card: sally, ownerId: 'p1' }];
    p2.hand = [defCard];
    const gen = eng.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: strikeCard, fromWildSwing: false, exBonus: false },
      defenderSel: { card: defCard, fromWildSwing: false, exBonus: false },
    });
    let st = gen.next();
    while (!st.done) st = gen.next(null); // decline Cleanup reveal so returned attack stays on top
    assert.deepEqual(p1.hand.map((c: any) => c.key), ['cross'], 'Dream Sally must draw deck top BEFORE returning attack');
    assert.equal(p1.deck[p1.deck.length - 1]?.key, 'plat_mystique_momo', 'Returned attack must sit on top of deck after Dream Sally draw');
    assert.equal(p1.knownDeckTop[p1.knownDeckTop.length - 1], 'plat_mystique_momo', 'knownDeckTop must track returned attack');
    assert.equal(p1.publicKnownDeckTop[p1.publicKnownDeckTop.length - 1], 'plat_mystique_momo', 'publicKnownDeckTop must track returned attack');
  }

  // 2. Miracle Jeanne: signed scoring (Grasp +2 POW > Mami Circular -1 SPD/+5 GRD) & range-safe revive (skips Cure Dot Typhoon at R2)
  {
    const eng = new Engine('platinum', 'ragna', { silent: true, seed: 42 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 2; p2.pos = 4; // dist 2
    const jeanne = Engine.createCardInstance('platinum', 'plat_miracle_jeanne', () => eng.nextUid());
    const typhoon = Engine.createCardInstance('platinum', 'plat_cure_dot_typhoon', () => eng.nextUid());
    const mami = Engine.createCardInstance('platinum', 'plat_mami_circular', () => eng.nextUid());
    const graspInst = Engine.createCardInstance('platinum', 'grasp', () => eng.nextUid());
    p1.discard = [typhoon, mami, graspInst];
    p1.gauge = makeGauge(NORMALS, 4);
    p1.hand = [jeanne];
    p2.hand = [{ ...blk, uid: 'b1' }];
    const pv = (globals as any).SimulateStrikePreview.run(eng.getInformationSet('p1'), jeanne, { isEX: false, isInitiator: true });
    assert.equal(pv.willWhiff, false, 'Strike Preview must show Miracle Jeanne connects at Range 2 without self-whiffing');
    assert.ok(pv.effectiveStats.pow >= 5, `Strike Preview should reflect revived Grasp (+2 POW) (got ${pv.effectiveStats.pow})`);

    const gen = eng.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: jeanne, fromWildSwing: false, exBonus: false },
      defenderSel: { card: p2.hand[0], fromWildSwing: false, exBonus: false },
    });
    let st = gen.next();
    while (!st.done) st = gen.next(null);
    assert.ok(p2.life < 30, 'Miracle Jeanne at Range 2 must HIT instead of reviving Cure Dot Typhoon and self-whiffing');
    assert.equal(p1.boostsInPlay.some((b: any) => b.card.key === 'plat_cure_dot_typhoon'), false, 'Must skip range-breaking Cure Dot Typhoon');
    assert.equal(p1.boostsInPlay[0]?.card.key, 'grasp', 'Must revive Grasp (+2 POW) ahead of Mami Circular (-1 SPD, +5 GRD)');
  }

  // 3. engine.activeBoostMods exposes grantsBeforePull
  {
    const eng = new Engine('platinum', 'ragna', { silent: true, seed: 1 });
    const p1 = eng.P('p1');
    p1.boostsInPlay = [{ card: Engine.createCardInstance('platinum', 'plat_mystique_momo', () => eng.nextUid()), ownerId: 'p1' }];
    assert.equal(eng.activeBoostMods(p1).grantsBeforePull, 2, 'activeBoostMods must expose grantsBeforePull: 2 for Mystique Momo');
  }

  // 4. Millia Iron Savior Boost: continuous Before: Advance or Retreat 1 (mandatory, not on Now:)
  {
    const ggGrasp = GG_NORMALS.find((c: any) => c.key === 'gg_grasp');
    const eng = new Engine('millia', 'ragna', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 3; p2.pos = 5; // dist 2
    const iron = { ...findCard(CHARACTERS, 'millia', 'iron_savior'), uid: 'is1' };
    p1.hand = [iron, { ...ggGrasp, uid: 'g1' }];
    eng.playBoost(p1, p2, 'is1', [], null);
    assert.equal(p1.pos, 3, 'Iron Savior boost must NOT move Millia immediately on play');
    assert.equal(p1.boostsInPlay.length, 1, 'Iron Savior boost must enter boostsInPlay');
    p2.hand = [{ ...ggBlk, uid: 'b1' }];
    const gen = eng.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: p1.hand[0], fromWildSwing: false, exBonus: false },
      defenderSel: { card: p2.hand[0], fromWildSwing: false, exBonus: false },
    });
    const st = gen.next();
    assert.equal(st.value?.type, 'self_move', 'Iron Savior boost must yield Before self_move');
    assert.equal(st.value?.mode, 'advance_or_retreat', 'Iron Savior boost mode must be advance_or_retreat');
    assert.deepEqual(Array.from(st.value?.spaces || []), [2, 4], 'Mandatory Advance or Retreat 1 from space 3 must exclude stay (3)');
    let done = gen.next(4);
    while (!done.done) done = gen.next(null);
    assert.ok(p2.life < 30, 'Iron Savior boost advance to Range 1 must land GG Grasp');
    assert.equal(done.value?.nextActive, 'p1', 'Iron Savior boost must grant Advantage (p1 keeps next turn after initiating)');
  }
});

test('14-gauntlet Boost-in-Play x 72-position reach parity (features.ts & Layer 1 vs Engine)', () => {
  const { Engine, CHARACTERS, NORMALS } = loadHeadlessGlobals();
  const G14 = [
    'ragna', 'ramlethal', 'akuma', 'may', 'tager', 'zangief', 'axl',
    'guile', 'bang', 'millia', 'hakumen', 'baiken', 'platinum', 'faust',
  ];
  const dummyDefCard = () => ({
    ...Engine.createCardInstance('ragna', 'block'),
    spd: 0, pow: 0, grd: 0, arm: 0, stun: false, range: null, hooks: {},
  });

  let checkedBoosts = 0;
  for (const ck of G14) {
    const ch = CHARACTERS[ck];
    const pool = buildCardPoolFromRawData(ch, NORMALS);
    const modBoosts = ch.specials.filter((c: any) => {
      const b = c.boost;
      if (!b || !b.continuous) return false;
      return !!(
        b.rangeMinBonus || b.rangeMaxBonus || b.grantsBeforeAdvance || b.grantsBeforeClose ||
        b.grantsBeforeCloseWithBonus || b.grantsBeforeRetreat || b.grantsBeforePull ||
        b.grantsBeforeInteractiveMove || b.sharedBeforeAdvance || b.grantsNormalsBeforeAdvance ||
        b.grantsBeforeAdvanceIfAtEdge || b.wallJumpEdgeBonus
      );
    });
    const norm = ch.normals || NORMALS;
    for (const mb of modBoosts) {
      checkedBoosts++;
      const bMods: any = {
        rangeMinBonus: mb.boost.rangeMinBonus || 0,
        rangeMaxBonus: mb.boost.rangeMaxBonus || 0,
        grantsBeforeAdvance: mb.boost.grantsBeforeAdvance || 0,
        grantsBeforeClose: mb.boost.grantsBeforeClose || 0,
        grantsBeforeCloseWithBonus: mb.boost.grantsBeforeCloseWithBonus || 0,
        grantsBeforeRetreat: mb.boost.grantsBeforeRetreat || 0,
        grantsBeforePull: mb.boost.grantsBeforePull || 0,
        grantsNormalsBeforeAdvance: mb.boost.grantsNormalsBeforeAdvance || 0,
        wallJumpEdgeBonus: !!mb.boost.wallJumpEdgeBonus,
        grantsBeforeInteractiveMove: mb.boost.grantsBeforeInteractiveMove,
        sharedBeforeAdvance: mb.boost.sharedBeforeAdvance || 0,
      };
      for (const card of [...norm, ...ch.specials]) {
        if (!card.range || card.alwaysMiss || card.isFatality || card.key === 'faust_what_could_this_be') continue;
        if (card.hooks && (
          card.hooks.beforeInteractiveMove || card.hooks.beforeGaugeSpend ||
          card.hooks.optionalRetreat || card.hooks.beforeOptionalForceSpend ||
          card.hooks.beforeOptionalDiscardOwnBoost
        )) continue;
        const desc = pool.cards.find((c) => c.key === card.key);
        if (!desc) continue;
        for (let p1 = 0; p1 <= 8; p1++) {
          for (let p2 = 0; p2 <= 8; p2++) {
            if (p1 === p2) continue;
            const d = Math.abs(p1 - p2);
            const eng = new Engine(ck, 'ragna', { seed: 42, silent: false });
            const me = eng.P('p1'), opp = eng.P('p2');
            me.pos = p1; opp.pos = p2;
            me.gauge = makeGauge(norm, 8);
            me.boostsInPlay = [{ card: Engine.createCardInstance(ck, mb.key), sustained: true, ownerId: 'p1' }];
            const atk = Engine.createCardInstance(ck, card.key);
            const fReach = canCardReachAtDist(atk, d, me, opp, ch, undefined, true);
            const l1Reach = pool.canReach(desc, d, {
              isInitiating: true,
              boostMods: bMods,
              attackerPos: p1,
              defenderPos: p2,
              ourPos: p2,
              oppPos: p1,
              oppBoostCount: 1,
              oppGaugeCount: 8,
              oppHandCount: 6,
              oppExceeded: false,
            });
            const runEng = (preferMode?: 'stay' | 'advance' | 'retreat'): boolean => {
              const e2 = new Engine(ck, 'ragna', { seed: 42, silent: false });
              const a = e2.P('p1'), b = e2.P('p2');
              a.pos = p1; b.pos = p2;
              a.gauge = makeGauge(norm, 8);
              a.boostsInPlay = [{ card: Engine.createCardInstance(ck, mb.key), sustained: true, ownerId: 'p1' }];
              const gen = e2.resolveStrikeSteps({
                initiator: 'p1',
                attackerSel: { card: Engine.createCardInstance(ck, card.key) },
                defenderSel: { card: dummyDefCard() },
                gaugePay: { p1: false, p2: false },
              });
              let st = gen.next();
              let steps = 0;
              while (!st.done && steps++ < 40) {
                const v = st.value;
                let ans: any = null;
                if (v?.type === 'self_move' && v.mode === 'advance_or_retreat' && preferMode && v.moveBySpace) {
                  const found = Object.entries(v.moveBySpace).find(([, info]: any) => info.dir === preferMode);
                  ans = found ? Number(found[0]) : v.defaultSpace;
                } else {
                  ans = resolveStrikeYield(e2, v, CHARACTERS);
                }
                st = gen.next(ans);
              }
              return (e2.lastStrikeInfo?.timeline || []).some(
                (ev: any) => ev.phase === 'range' && ev.actor === 'p1' && ev.hitLanded === true,
              );
            };
            let engReach = false;
            if (mb.boost.grantsBeforeInteractiveMove?.kind === 'advance_or_retreat') {
              const modes: ('stay' | 'advance' | 'retreat')[] = mb.boost.grantsBeforeInteractiveMove.optional === false
                ? ['advance', 'retreat']
                : ['stay', 'advance', 'retreat'];
              for (const m of modes) {
                if (runEng(m)) { engReach = true; break; }
              }
            } else {
              engReach = runEng();
            }
            assert.equal(fReach, engReach, `features.ts mismatch: ${ck}.${mb.key} + ${card.key}@(${p1},${p2})`);
            assert.equal(l1Reach, engReach, `Layer1 mismatch: ${ck}.${mb.key} + ${card.key}@(${p1},${p2})`);
          }
        }
      }
    }
  }
  assert.ok(checkedBoosts >= 13, `Expected >= 13 continuous modifier boosts, got ${checkedBoosts}`);
});

test('Hakumen Guren/Yanagi, Bang Shuriken, and Faust Thrust AI fixes', () => {
  const globals = loadHeadlessGlobals();
  const { Engine, CHARACTERS, NORMALS } = globals;

  // 1. Hakumen Guren Boost: live beforeOptionalGaugeSpend not pruned, scored > 0.5, smart gauge_spend_scaling yield
  {
    const eng = new Engine('hakumen', 'ragna', { seed: 7 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    eng.draw(p1, 5); eng.draw(p2, 5);
    p1.pos = 3; p2.pos = 5;
    const guren = Engine.createCardInstance('hakumen', 'haku_guren');
    const yanagi = Engine.createCardInstance('hakumen', 'haku_yanagi');
    p1.hand = [guren, yanagi];
    p1.gauge = makeGauge(NORMALS, 3);
    assert.ok(scoreContinuousBoostCard(guren, 2) > 0.5, 'Guren boost must score > 0.5');
    assert.ok(scoreContinuousBoostCard(yanagi, 2) >= 0.7, 'Yanagi boost must credit "discard a card at random"');
    const macros = enumerateCanonicalNeutralMacros(eng, 'p1', globals);
    assert.ok(
      macros.some((m: any) => m.payload?.type === 'boost' && m.payload?.cardKey === 'haku_guren'),
      'Guren boost must not be pruned as an empty deferred boost',
    );
    const req = { type: 'gauge_spend_scaling', playerId: 'p1', cardName: 'Guren', max: 3, powPerGauge: 1, effect: '+1 POW per Gauge' } as any;
    assert.equal(resolveStrikeYield(eng, req, CHARACTERS), 0, 'Base Hakumen at 3G vs 30 HP saves Gauge for Exceed');
    p1.exceeded = true;
    assert.ok(Number(resolveStrikeYield(eng, req, CHARACTERS)) > 0, 'Exceeded Hakumen spends Gauge for POW on Guren');
    p1.exceeded = false; p2.life = 8;
    assert.equal(resolveStrikeYield(eng, req, CHARACTERS), 3, 'Base Hakumen spends max Gauge when opponent is at lethal (8 HP)');
  }

  // 2. Bang Shuriken Boost (bounce highest opp boost / cleanse own debuff / drawOrAction) & Attack free_boost_<uid> yield
  {
    const eng = new Engine('bang', 'ragna', { seed: 7 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    eng.draw(p1, 5); eng.draw(p2, 5);
    p1.pos = 3; p2.pos = 5;
    const shu = Engine.createCardInstance('bang', 'bang_shuriken');
    const b1 = Engine.createCardInstance('bang', 'bang_palm_thrust');
    const b2 = Engine.createCardInstance('bang', 'bang_the_ultimate_bang');
    const ragnaHigh = Engine.createCardInstance('ragna', 'ragna_hells_fang');
    const ragnaLow = Engine.createCardInstance('ragna', 'ragna_devoured_by_darkness');
    p1.hand = [shu, b1, b2];
    p2.boostsInPlay = [{ card: ragnaLow, sustained: true }, { card: ragnaHigh, sustained: true }];
    assert.ok(estimateQuickBoostValue(shu, p1, p2, 2, eng, CHARACTERS.bang) > 0.5, 'Bang Shuriken boost must value bouncing opp boost');
    const ch = buildCanonicalBoostChoice(eng, p1, p2, shu, [], globals);
    assert.equal(ch.targetBoostKey, 'ragna_hells_fang', 'Must bounce highest-scoring opponent boost, not blindly [0]');
    assert.equal(ch.drawOrActionChoice, 'draw', 'With 3 cards in hand, prefer draw on bounce');

    const pick = resolveStrikeYield(eng, {
      type: 'named_choice_effect',
      playerId: 'p1',
      promptText: 'Bang-Style Shuriken — Before: Play a Boost from hand, ignoring cost?',
      options: [
        { key: `free_boost_${b1.uid}`, label: `Boost: ${b1.name}` },
        { key: `free_boost_${b2.uid}`, label: `Boost: ${b2.name}` },
      ],
      allowDecline: true,
    } as any, CHARACTERS);
    assert.equal(pick, `free_boost_${b2.uid}`, 'free_boost_<uid> must pick Draw 2 (The Ultimate Bang) over Draw 1 (Palm Thrust)');

    // Self-cleanse own debuff when opponent has no boosts
    p2.boostsInPlay = [];
    const debuff = Engine.createCardInstance('faust', 'faust_snip_snip_snip');
    const goodOwn = Engine.createCardInstance('bang', 'bang_palm_thrust');
    p1.boostsInPlay = [{ card: goodOwn, sustained: true }, { card: debuff, sustained: true }];
    const chCleanse = buildCanonicalBoostChoice(eng, p1, p2, shu, [], globals);
    assert.equal(chCleanse.targetBoostKey, 'faust_snip_snip_snip', 'When opp has no boosts, bounce worst own boost (debuff)');
  }

  // 3. Faust Thrust Boost: live sharedBeforeAdvance not pruned, midrange > close score
  {
    const eng = new Engine('faust', 'ragna', { seed: 7 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    eng.draw(p1, 5); eng.draw(p2, 5);
    p1.pos = 2; p2.pos = 6;
    const thrust = Engine.createCardInstance('faust', 'faust_thrust');
    p1.hand = [thrust];
    assert.ok(scoreContinuousBoostCard(thrust, 4) > scoreContinuousBoostCard(thrust, 1), 'Faust Thrust should score higher at Range 4 than Range 1');
    const macros = enumerateCanonicalNeutralMacros(eng, 'p1', globals);
    assert.ok(
      macros.some((m: any) => m.payload?.type === 'boost' && m.payload?.cardKey === 'faust_thrust'),
      'Faust Thrust boost must not be pruned as an empty deferred boost',
    );
  }
});

test('Category A Strike Preview: Tager King of Tager beforeInteractiveMove self_pull', () => {
  const { Engine, NORMALS, SimulateStrikePreview } = loadHeadlessGlobals();
  const check = (p1Pos: number, p2Pos: number, oppMoveImmune: boolean, expectedWhiff: boolean, label: string) => {
    const eng = new Engine('tager', oppMoveImmune ? 'tager' : 'ragna', { seed: 42 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = p1Pos;
    p2.pos = p2Pos;
    p1.gauge = makeGauge(NORMALS, 4);
    if (oppMoveImmune) {
      p2.boostsInPlay = [{
        card: Engine.createCardInstance('tager', 'tager_spark_bolt'),
        sustained: true,
        ownerId: 'p2',
      }];
    }
    const kot = Engine.createCardInstance('tager', 'tager_king_of_tager');
    const pv = SimulateStrikePreview.run(eng.getInformationSet('p1'), kot, { isEX: false, isInitiator: true });
    assert.equal(pv.willWhiff, expectedWhiff, label);
  };

  check(2, 4, false, false, 'Range 2: Pull 1 brings opponent to Range 1 and connects');
  check(2, 5, false, false, 'Range 3: Pull 2 brings opponent to Range 1 and connects');
  check(2, 6, false, true, 'Range 4: Max Pull 2 leaves opponent at Range 2 (whiffs)');
  check(2, 4, true, true, 'Range 2 with opponent movementImmune: Pull blocked (whiffs)');
});

test('16-gauntlet deep enemy AI fixes: ability mastery, no-op setTimeOption pruning, Overdrive archetype discipline, and opponent threat/counterplay parity', () => {
  const globals = loadHeadlessGlobals();
  const { Engine, CHARACTERS, NORMALS, GG_NORMALS } = globals;
  const ggSlash = GG_NORMALS.find((c: any) => c.key === 'gg_slash');
  const ggBlock = GG_NORMALS.find((c: any) => c.key === 'gg_block');
  const sweep = NORMALS.find((c: any) => c.key === 'sweep');
  const grasp = NORMALS.find((c: any) => c.key === 'grasp');

  // 1. Platinum Happy Magicka (grantsBeforeRetreat: 2) is penalized at close range and NOT sustained when it breaks hand reach
  {
    const magicka = findCard(CHARACTERS, 'platinum', 'plat_happy_magicka');
    const cross = NORMALS.find((c: any) => c.key === 'cross');
    const focus = NORMALS.find((c: any) => c.key === 'focus');
    assert.ok(
      scoreContinuousBoostCard(magicka, 1) < scoreContinuousBoostCard(magicka, 4),
      'Happy Magicka mandatory Retreat 2 must score lower at Range 1 than Range 4',
    );
    const eng = new Engine('platinum', 'hakumen', { seed: 11, silent: true });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 3; p2.pos = 4; // dist 1
    p1.hand = [
      { ...grasp, uid: 'g_r1' },
      { ...cross, uid: 'c_r12' },
      { ...focus, uid: 'f_r12' },
    ];
    const hmInst = { ...magicka, uid: 'hm_live' };
    p1.boostsInPlay = [{ card: hmInst, ownerId: 'p1' }];
    const sustainDecision = resolveStrikeYield(eng, {
      type: 'named_choice_effect',
      playerId: 'p1',
      options: [{ key: 'sustain_boost_0', label: 'Sustain Happy Magicka' }],
      allowDecline: true,
    } as any, CHARACTERS);
    assert.equal(sustainDecision, null, 'Platinum must decline sustaining Happy Magicka at dist 1 when it breaks her Range 1-2 hand');
  }

  // 2. No-op setTimeOption pruning: Ramlethal skips {2} on guaranteed-whiffing gg_slash at dist 5 & already-reaching dist 1; keeps dist 4 where it unlocks reach; Tager skips [1] Pull 2 at dist 1
  {
    const engRam = new Engine('ramlethal', 'ken', { seed: 12, silent: true });
    const r1 = engRam.P('p1'), r2 = engRam.P('p2');
    r1.pos = 1; r2.pos = 6; // dist 5: gg_slash ([1,1] + Close 2 -> [1,3], with {2} -> [1,4]) still whiffs
    r1.exceeded = false;
    r1.hand = [
      { ...ggSlash, uid: 'sl1' },
      { ...ggBlock, uid: 'bl1' },
      { ...ggBlock, uid: 'bl2' },
    ];
    const ramActsDist5 = enumerateActorStrikeActions(engRam as any, 'p1', 'p1', globals as any);
    assert.equal(
      ramActsDist5.some((a) => a.cardKey === 'gg_slash' && a.spendSetTimeOption),
      false,
      'Innate Ramlethal must not enumerate {2} +0~1 RNG on gg_slash at dist 5 where it still whiffs',
    );
    // At dist 4, {2} +0~1 RNG unlocks gg_slash (Close 2 -> dist 2 in [1,2]) so it MUST be enumerated
    r1.pos = 2; r2.pos = 6; // dist 4
    const ramActsDist4 = enumerateActorStrikeActions(engRam as any, 'p1', 'p1', globals as any);
    assert.equal(
      ramActsDist4.some((a) => a.cardKey === 'gg_slash' && a.spendSetTimeOption),
      true,
      'Innate Ramlethal must enumerate {2} +0~1 RNG on gg_slash at dist 4 where it unlocks reach',
    );
    // At dist 1 vs Ken (no Before: Retreat), gg_slash already reaches -> skip redundant {2}
    r1.pos = 3; r2.pos = 4; // dist 1
    const ramActsDist1 = enumerateActorStrikeActions(engRam as any, 'p1', 'p1', globals as any);
    assert.equal(
      ramActsDist1.some((a) => a.cardKey === 'gg_slash' && a.spendSetTimeOption),
      false,
      'Innate Ramlethal must not enumerate redundant {2} +0~1 RNG on gg_slash at dist 1 when it already reaches',
    );

    const engTager = new Engine('tager', 'ragna', { seed: 13, silent: true });
    const t1 = engTager.P('p1'), t2 = engTager.P('p2');
    t1.pos = 3; t2.pos = 4; // dist 1
    t1.exceeded = false;
    t1.gauge = makeGauge(NORMALS, 3);
    t1.hand = [Engine.createCardInstance('tager', 'tager_gigantic_tager_driver')];
    const tagerActsDist1 = enumerateActorStrikeActions(engTager as any, 'p1', 'p1', globals as any);
    assert.equal(
      tagerActsDist1.some((a) => a.cardKey === 'tager_gigantic_tager_driver' && a.spendSetTimeOption),
      false,
      'Innate Tager must not enumerate [1] Pull 2 at dist 1 where Pull without passing is a no-op',
    );
    t1.pos = 2; t2.pos = 5; // dist 3
    const tagerActsDist3 = enumerateActorStrikeActions(engTager as any, 'p1', 'p1', globals as any);
    assert.equal(
      tagerActsDist3.some((a) => a.cardKey === 'tager_gigantic_tager_driver' && a.spendSetTimeOption),
      true,
      'Innate Tager must enumerate [1] Pull 2 at dist 3 where Pull unlocks Range 1',
    );
  }

  // 3. Exceeded Millia picks Advantage over Draw 1 even at 0-1 hand cards (while 0-card Winger Draw 2 still picks Draw 2)
  {
    const eng = new Engine('millia', 'ragna', { seed: 14, silent: true });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 3; p2.pos = 4;
    p1.exceeded = true;
    p1.advantage = false;
    p1.hand = [];
    const pick0 = resolveStrikeYield(eng, {
      type: 'named_choice_effect',
      playerId: 'p1',
      options: [
        { key: 'draw', label: 'Draw 1' },
        { key: 'advantage', label: 'Gain Advantage' },
      ],
    } as any, CHARACTERS);
    assert.equal(pick0, 'advantage', 'Exceeded Millia at 0 cards must pick Advantage over Draw 1');

    p1.hand = [{ ...ggBlock, uid: 'blk1' }];
    const pick1 = resolveStrikeYield(eng, {
      type: 'named_choice_effect',
      playerId: 'p1',
      options: [
        { key: 'draw', label: 'Draw 1' },
        { key: 'advantage', label: 'Gain Advantage' },
      ],
    } as any, CHARACTERS);
    assert.equal(pick1, 'advantage', 'Exceeded Millia at 1 non-reaching card must pick Advantage over Draw 1');
  }

  // 4. Overdrive archetype discipline: Ragna declines Push vs zoner Axl at low HP, but pushes Range-1 brawler Tager out of Range 1
  {
    const engAxl = new Engine('ragna', 'axl', { seed: 15, silent: true });
    const p1 = engAxl.P('p1'), p2 = engAxl.P('p2');
    p1.pos = 3; p2.pos = 4; // dist 1
    p1.life = 7;
    p1.exceeded = true;
    p1.hand = [
      Engine.createCardInstance('ragna', 'ragna_hells_fang'),
      Engine.createCardInstance('ragna', 'ragna_dead_spike'),
      { ...sweep, uid: 'sw_od' },
    ];
    const odVsAxl = selectBestOverdriveOption(
      engAxl as any,
      p1,
      p2,
      [
        { key: 'push', label: 'Push 1' },
        { key: 'decline', label: 'Decline' },
      ],
      CHARACTERS,
    );
    assert.equal(odVsAxl, 'decline', 'Low-HP Ragna must NOT push zoner Axl toward Range 2-3 via Overdrive');

    const engTager = new Engine('ragna', 'tager', { seed: 16, silent: true });
    const tp1 = engTager.P('p1'), tp2 = engTager.P('p2');
    tp1.pos = 3; tp2.pos = 4; // dist 1
    tp1.life = 7;
    tp1.exceeded = true;
    tp1.hand = [
      Engine.createCardInstance('ragna', 'ragna_dead_spike'),
      { ...sweep, uid: 'sw_od2' },
    ];
    const odVsTager = selectBestOverdriveOption(
      engTager as any,
      tp1,
      tp2,
      [
        { key: 'push', label: 'Push 1' },
        { key: 'decline', label: 'Decline' },
      ],
      CHARACTERS,
    );
    assert.equal(odVsTager, 'push', 'Low-HP Ragna should push Range-1 brawler Tager out of Range 1 via Overdrive');
  }

  // 5. PublicThreatProfile fixes: Ken Shinryuken/Guren, Ramlethal Ex setOpt POW, Tager Ex Magna Tech Wheel (no double count), Baiken/I-No Action-Strike threat extension
  {
    const eKen = new Engine('ryu', 'ken', { seed: 17, silent: true });
    const ken = eKen.P('p2');
    ken.gauge = makeGauge(NORMALS, 4);
    const kenProf = getPublicThreatProfile(ken, CHARACTERS, eKen as any, eKen.P('p1'));
    assert.ok(kenProf.maxPowByRange[1] >= 11, `Ken 4G Shinryuken must register >= 11 POW at R1 (got ${kenProf.maxPowByRange[1]})`);
    assert.ok(kenProf.maxPowByRange[3] >= 8, `Ken 4G Guren Senpukyaku non-pass must register >= 8 POW at R3 (got ${kenProf.maxPowByRange[3]})`);

    const eRam = new Engine('ken', 'ramlethal', { seed: 18, silent: true });
    const ram = eRam.P('p2');
    ram.exceeded = true;
    ram.gauge = [];
    ram.hand = [ggSlash, ggBlock, ggBlock, ggBlock];
    const ramProf = getPublicThreatProfile(ram, CHARACTERS, eRam as any, eRam.P('p1'), 4);
    assert.ok(ramProf.maxPowByRange[1] >= 7, `Exceeded Ramlethal with Force must include +1 POW setOpt at R1 (got ${ramProf.maxPowByRange[1]})`);
    assert.ok(ramProf.maxPowByRange[2] >= 7, `Exceeded Ramlethal with Force must include +1 POW setOpt at R2 (got ${ramProf.maxPowByRange[2]})`);

    const eTager = new Engine('ragna', 'tager', { seed: 19, silent: true });
    const tager = eTager.P('p2');
    tager.exceeded = true;
    tager.gauge = makeGauge(NORMALS, 5);
    const tagerProf = getPublicThreatProfile(tager, CHARACTERS, eTager as any, eTager.P('p1'));
    assert.equal(tagerProf.maxPowByRange[1], 13, `Exceeded Tager 5G Magna Tech Wheel must be exact 13 POW, not double-counted 17 (got ${tagerProf.maxPowByRange[1]})`);

    const eBaiken = new Engine('axl', 'baiken', { seed: 20, silent: true });
    const baiken = eBaiken.P('p2');
    baiken.exceeded = true;
    baiken.gauge = makeGauge(GG_NORMALS, 4);
    const baikenProf4 = getPublicThreatProfile(baiken, CHARACTERS, eBaiken as any, eBaiken.P('p1'), 4);
    assert.ok(baikenProf4.maxPowByRange[3] >= 7, `Exceeded Baiken {1} Pull 2 + Strike (+1 POW) must extend lethal threat to R3 (got ${baikenProf4.maxPowByRange[3]})`);
    assert.ok(baikenProf4.affordableUltraByRange[3], 'Exceeded Baiken Action-Strike must extend Ultra threat to R3');
    const baikenProfLow = getPublicThreatProfile(baiken, CHARACTERS, eBaiken as any, eBaiken.P('p1'), 3);
    assert.ok(baikenProfLow.maxPowByRange[3] >= 8, `Low-hand Exceeded Baiken Action-Strike must reach >= 8 POW at R3 (got ${baikenProfLow.maxPowByRange[3]})`);

    const eIno = new Engine('axl', 'ino', { seed: 21, silent: true });
    const ino = eIno.P('p2');
    ino.exceeded = true;
    ino.gauge = makeGauge(GG_NORMALS, 4);
    const inoProf = getPublicThreatProfile(ino, CHARACTERS, eIno as any, eIno.P('p1'), 4);
    assert.ok(inoProf.maxPowByRange[3] >= 7, `Exceeded I-No {1} Advance 2 + Strike (+1 POW) must extend threat to R3 (got ${inoProf.maxPowByRange[3]})`);
    assert.ok(inoProf.affordableUltraByRange[3], 'Exceeded I-No Action-Strike must extend Ultra threat to R3');
  }

  // 6. Hakumen EoT Gauge-ramp self-play, Exceed priority, anti-Hakumen tempo pressure, and defending Ultra counter awareness
  {
    const eHaku = new Engine('hakumen', 'ragna', { seed: 22, silent: true });
    const h1 = eHaku.P('p1'), r2 = eHaku.P('p2');
    h1.pos = 2; r2.pos = 5; // dist 3
    h1.hand = [Engine.createCardInstance('hakumen', 'haku_guren'), { ...grasp, uid: 'hg1' }];
    h1.gauge = makeGauge(NORMALS, 3);
    const hakuPrep = scoreNeutralActionQuick(
      eHaku as any,
      'p1',
      { actionId: 'prepare', payload: { type: 'prepare' }, forceCost: 0 } as any,
      globals as any,
    );
    // Exceed at 8G must score higher than baseline Exceed due to gaugeCostsFree
    h1.gauge = makeGauge(NORMALS, 8);
    const hakuExceed = scoreNeutralActionQuick(
      eHaku as any,
      'p1',
      { actionId: 'exceed', payload: { type: 'exceed' }, forceCost: 0 } as any,
      globals as any,
    );
    assert.ok(hakuExceed >= 3.5, `Hakumen 8G Exceed (gaugeCostsFree + Overdrive) must score >= 3.5 (got ${hakuExceed})`);
    assert.ok(Number.isFinite(hakuPrep));

    // Opponent facing un-Exceeded Hakumen penalizes passive Prepare more than facing Ragna
    const eVsHaku = new Engine('ken', 'hakumen', { seed: 23, silent: true });
    const eVsRagna = new Engine('ken', 'ragna', { seed: 23, silent: true });
    for (const e of [eVsHaku, eVsRagna]) {
      e.P('p1').pos = 2; e.P('p2').pos = 6; // dist 4
      e.P('p1').hand = [{ ...grasp, uid: 'k1' }, { ...sweep, uid: 'k2' }];
      e.P('p2').gauge = makeGauge(NORMALS, 5);
    }
    const prepVsHaku = scoreNeutralActionQuick(
      eVsHaku as any,
      'p1',
      { actionId: 'prepare', payload: { type: 'prepare' }, forceCost: 0 } as any,
      globals as any,
    );
    const prepVsRagna = scoreNeutralActionQuick(
      eVsRagna as any,
      'p1',
      { actionId: 'prepare', payload: { type: 'prepare' }, forceCost: 0 } as any,
      globals as any,
    );
    assert.ok(prepVsHaku < prepVsRagna - 0.3, `Passive Prepare must score lower vs un-Exceeded Hakumen (${prepVsHaku}) than vs Ragna (${prepVsRagna})`);

    // Defending Ultra counter awareness: low-POW Strike vs 3G May (8-SPD Goshogawara, cost 3G) scores lower than vs 2G May
    const eVsMay = new Engine('ragna', 'may', { seed: 24, silent: true });
    const m1 = eVsMay.P('p1'), m2 = eVsMay.P('p2');
    m1.pos = 3; m2.pos = 4; // dist 1
    m1.hand = [{ ...grasp, uid: 'r_grasp' }];
    m2.gauge = makeGauge(GG_NORMALS, 2);
    const strikeVsMay2G = scoreNeutralActionQuick(
      eVsMay as any,
      'p1',
      { actionId: 'strike', payload: { type: 'strike' }, forceCost: 0 } as any,
      globals as any,
    );
    m2.gauge = makeGauge(GG_NORMALS, 3);
    const strikeVsMay3G = scoreNeutralActionQuick(
      eVsMay as any,
      'p1',
      { actionId: 'strike', payload: { type: 'strike' }, forceCost: 0 } as any,
      globals as any,
    );
    assert.ok(strikeVsMay3G < strikeVsMay2G, `Low-POW Strike must respect 3G May defending reversal Goshogawara (${strikeVsMay3G} < ${strikeVsMay2G})`);
  }

  // 7. Structural purity: ZERO hardcoded characterKey branches across modified AI modules and ZERO cloneForSearch in neutral-evaluator.ts
  {
    const aiFiles = [
      'src/ai/calibration/features.ts',
      'src/ai/layer2/yield-policy.ts',
      'src/ai/layer2/strike-resolver.ts',
      'src/ai/layer3/force-pruner.ts',
      'src/ai/layer3/neutral-evaluator.ts',
      'src/ai/layer3/ismcts.ts',
    ];
    for (const rel of aiFiles) {
      const src = fs.readFileSync(path.join(rootDir, rel), 'utf8');
      assert.equal(
        /characterKey\s*===\s*['"]/.test(src),
        false,
        `${rel} must remain character-agnostic with zero hardcoded characterKey branches`,
      );
    }
    const neSrc = fs.readFileSync(path.join(rootDir, 'src/ai/layer3/neutral-evaluator.ts'), 'utf8');
    assert.equal(/\bcloneForSearch\s*\(/.test(neSrc), false, 'neutral-evaluator.ts must never invoke cloneForSearch');
  }
});

