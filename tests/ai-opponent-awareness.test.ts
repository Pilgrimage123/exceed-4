import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  evaluateNeutralState,
  getPublicThreatProfile,
  isSuicidalNeutralAction,
  scoreNeutralActionQuick,
  scoreOpponentBoostCounterplay,
} from '../src/ai/layer3/neutral-evaluator.ts';
import type { NeutralMacroAction } from '../src/ai/layer3/types.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const HTML_PATH = path.join(ROOT, 'exceed_poc.html');

function loadGameSandbox() {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  const code = scriptMatches.map((m) => m[1]).join('\n;\n');

  const elements = new Map<string, any>();
  const getOrCreate = (id: string) => {
    let el = elements.get(id);
    if (!el) {
      el = {
        innerHTML: '',
        textContent: '',
        style: {},
        classList: { add() {}, remove() {} },
        dataset: {},
        addEventListener() {},
        setAttribute() {},
        appendChild() {},
        querySelector() { return null; },
        querySelectorAll() { return []; },
      };
      elements.set(id, el);
    }
    return el;
  };
  const sandbox: Record<string, any> = {
    console,
    Math,
    Date,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    JSON,
    Map,
    Set,
    WeakMap,
    Error,
    setTimeout: () => 0,
    clearTimeout() {},
    requestAnimationFrame: () => 0,
    performance: { now: () => 0 },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { language: 'en' },
    location: { search: '', hash: '', href: '' },
    document: {
      getElementById: getOrCreate,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => getOrCreate('__tmp__'),
      addEventListener() {},
      body: getOrCreate('body'),
      documentElement: { lang: 'en', dataset: {} },
    },
    window: null,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  const extracted = vm.runInContext('({ Engine, CHARACTERS, NORMALS })', sandbox);
  return {
    Engine: extracted.Engine,
    CHARACTERS: extracted.CHARACTERS,
    globals: {
      Engine: extracted.Engine,
      CHARACTERS: extracted.CHARACTERS,
      NORMALS: extracted.NORMALS,
    },
  };
}

const { Engine, CHARACTERS, globals } = loadGameSandbox();

const PREPARE_MACRO: NeutralMacroAction = {
  actionId: 'prepare',
  label: 'Prepare',
  payload: { type: 'prepare' },
  forceCost: 0,
};

test('Phase 1 PublicThreatProfile: strict Information Set isolation (ignores opp.hand)', () => {
  const e = new Engine('ryu', 'ryu', { silent: true, seed: 101 });
  const opp = e.P('p2');
  const me = e.P('p1');
  const baseProfile = getPublicThreatProfile(opp, CHARACTERS, e, me);

  // Mutate opponent hidden hand dramatically without touching public zones
  opp.hand = [
    { uid: 'h1', key: 'shinku_hadoken', name: 'Shinku Hadoken', type: 'ultra', range: [2, 6], pow: 8, spd: 5, arm: 0, grd: 0, gaugeCost: 3 },
    { uid: 'h2', key: 'hadoken_ryu', name: 'Hadoken', type: 'special', range: [3, 6], pow: 4, spd: 4, arm: 0, grd: 0 },
  ];
  const afterHandMutation = getPublicThreatProfile(opp, CHARACTERS, e, me);

  assert.deepEqual(afterHandMutation, baseProfile, 'PublicThreatProfile must not depend on opp.hand');
});

test('Phase 1 PublicThreatProfile: reflects affordable vs unaffordable Ultra by Gauge', () => {
  const e = new Engine('ken', 'ryu', { silent: true, seed: 102 });
  const me = e.P('p1');
  const ryu = e.P('p2');
  // Find Ryu's highest-range Ultra in CHARACTERS.ryu.ultras
  const longUltra = CHARACTERS.ryu.specials.find((u: any) => u.type === 'ultra' && u.range && u.range[1] >= 4);
  assert.ok(longUltra, 'Ryu has a long-range Ultra');
  const ultraCost = longUltra.gaugeCost || 3;
  const testRange = longUltra.range[1];

  // With 0 Gauge, no Ultra is affordable
  ryu.gauge = [];
  const lowGaugeProfile = getPublicThreatProfile(ryu, CHARACTERS, e, me);
  assert.equal(lowGaugeProfile.affordableUltraByRange[testRange], false, 'Ultra not affordable at 0 Gauge');

  // With enough Gauge, Ultra is affordable at its range and raises maxPowByRange
  ryu.gauge = [];
  for (let i = 0; i < ultraCost; i++) {
    ryu.gauge.push({ uid: `g_${i}`, key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 });
  }
  const highGaugeProfile = getPublicThreatProfile(ryu, CHARACTERS, e, me);
  assert.equal(highGaugeProfile.affordableUltraByRange[testRange], true, `Ultra affordable at Range ${testRange} with ${ultraCost} Gauge`);
  assert.ok(
    highGaugeProfile.maxPowByRange[testRange] >= (longUltra.pow || 0),
    `maxPowByRange[${testRange}] reflects affordable Ultra power`,
  );
});

test('Phase 1 PublicThreatProfile: respects publicly depleted specials in discard', () => {
  const e = new Engine('ken', 'ryu', { silent: true, seed: 103 });
  const me = e.P('p1');
  const ryu = e.P('p2');
  const hadoken = CHARACTERS.ryu.specials.find((s: any) => s.type !== 'ultra' && s.range && s.range[1] >= 4);
  assert.ok(hadoken, 'Ryu has a long-range special');
  const r = hadoken.range[1];

  const fullProfile = getPublicThreatProfile(ryu, CHARACTERS, e, me);
  const fullCount = fullProfile.threatCountByRange[r];
  assert.ok(fullCount >= 2, `Expected at least 2 threat copies at Range ${r}, got ${fullCount}`);

  // Discard all copies of that special
  const copies = typeof hadoken.copies === 'number' ? hadoken.copies : 2;
  for (let i = 0; i < copies; i++) {
    ryu.discard.push({ ...hadoken, uid: `disc_${i}` });
  }
  const depletedProfile = getPublicThreatProfile(ryu, CHARACTERS, e, me);
  assert.equal(
    depletedProfile.threatCountByRange[r],
    fullCount - copies,
    `Discarding all ${copies} copies reduces threatCountByRange[${r}]`,
  );
});

test('Phase 1 PublicThreatProfile: extends reach for active rangeMaxBonus continuous boost', () => {
  const e = new Engine('ken', 'ryu', { silent: true, seed: 104 });
  const me = e.P('p1');
  const ryu = e.P('p2');
  ryu.gauge = [];

  const baseProfile = getPublicThreatProfile(ryu, CHARACTERS, e, me);
  const syntheticBoostCard = {
    uid: 'b_range',
    key: '__test_range_boost__',
    name: 'Test Range Boost',
    type: 'special' as const,
    range: null,
    pow: 0,
    spd: 0,
    arm: 0,
    grd: 0,
    boost: { continuous: true, rangeMaxBonus: 2 },
  };
  ryu.boostsInPlay = [{ card: syntheticBoostCard, turnsUntilExpire: null }];
  const boostedProfile = getPublicThreatProfile(ryu, CHARACTERS, e, me);

  const extendedRange = Math.min(8, baseProfile.max + 1);
  assert.ok(
    boostedProfile.threatCountByRange[extendedRange] > baseProfile.threatCountByRange[extendedRange] ||
      boostedProfile.normalThreatByRange[extendedRange] > baseProfile.normalThreatByRange[extendedRange],
    `Active rangeMaxBonus boost extends opponent reach to Range ${extendedRange}`,
  );
});

test('Phase 1 PublicThreatProfile: detects Range 1 deadzone when opponent has no Range 1 threats', () => {
  const customChars: Record<string, any> = {
    ...CHARACTERS,
    __test_zoner__: {
      key: '__test_zoner__',
      name: 'Test Zoner',
      normalsRangeMinBonus: () => 2,
      specials: [
        { key: 'z_beam', name: 'Beam', type: 'special', range: [3, 6], pow: 5, spd: 4, arm: 0, grd: 0 },
      ],
      ultras: [],
    },
  };
  const e = new Engine('ryu', 'ryu', { silent: true, seed: 105 });
  const me = e.P('p1');
  const zoner = { ...e.P('p2'), characterKey: '__test_zoner__', gauge: [], discard: [], boostsInPlay: [] };

  const profile = getPublicThreatProfile(zoner, customChars, e, me);
  assert.equal(profile.deadzoneByRange[1], true, 'Pure zoner with normalsRangeMinBonus +2 has a Range 1 deadzone');
  assert.equal(profile.deadzoneByRange[4], false, 'Pure zoner threatens Range 4');
});

test('Phase 1 isSuicidalNeutralAction: flags passive Prepare in affordable lethal Ultra Range, safe at 0 Gauge', () => {
  const e = new Engine('ken', 'ryu', { silent: true, seed: 106 });
  const me = e.P('p1');
  const ryu = e.P('p2');
  const longUltra = CHARACTERS.ryu.specials.find((u: any) => u.type === 'ultra' && u.range && u.range[1] >= 4 && (u.pow || 0) >= 5);
  assert.ok(longUltra, 'Ryu has a high-POW long-range Ultra');
  const ultraCost = longUltra.gaugeCost || 3;
  const testRange = longUltra.range[1];

  me.pos = 1;
  ryu.pos = Math.min(8, 1 + testRange);
  me.life = longUltra.pow; // Lethal to the Ultra, but above generic lowHpThreshold (6)
  me.reshuffleUsed = false;

  // With 0 Gauge, Ultra is NOT affordable -> Prepare is NOT flagged as suicidal
  ryu.gauge = [];
  assert.equal(
    isSuicidalNeutralAction(e, 'p1', PREPARE_MACRO, globals),
    false,
    'Prepare at Ultra range is not suicidal when opponent has 0 Gauge',
  );

  // With enough Gauge, Ultra IS affordable and lethal -> Prepare IS flagged as suicidal
  for (let i = 0; i < ultraCost; i++) {
    ryu.gauge.push({ uid: `g_${i}`, key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 });
  }
  assert.equal(
    isSuicidalNeutralAction(e, 'p1', PREPARE_MACRO, globals),
    true,
    'Prepare inside affordable lethal Ultra range is flagged as suicidal',
  );
});

const STRIKE_MACRO: NeutralMacroAction = {
  actionId: 'strike',
  label: 'Strike',
  payload: { type: 'strike' },
  forceCost: 0,
};

test('Phase 2 boost counterplay: rangeImmuneRanges favors stepping into non-immune Range', () => {
  const e = new Engine('ryu', 'balrog', { silent: true, seed: 201 });
  const me = e.P('p1');
  const opp = e.P('p2');
  me.life = 30; opp.life = 30;
  me.pos = 1; opp.pos = 5; // Range 4
  me.hand = [
    { uid: 'h_sweep', key: 'sweep', name: 'Sweep', type: 'normal', range: [1, 3], pow: 6, spd: 2, arm: 0, grd: 6 },
    { uid: 'h_hado', key: 'hadoken_ryu', name: 'Hadoken', type: 'special', range: [3, 6], pow: 4, spd: 4, arm: 0, grd: 0 },
  ];
  opp.hand = [];
  opp.boostsInPlay = [{
    card: {
      uid: 'b_tp',
      key: '__test_range_immune__',
      name: 'Range Immune Boost',
      type: 'special',
      range: null, pow: 0, spd: 0, arm: 0, grd: 0,
      boost: { continuous: true, rangeImmuneRanges: [4, 5, 6, 7, 8] },
    },
    turnsUntilExpire: null,
  }];

  const moveInMacro: NeutralMacroAction = {
    actionId: 'move_2',
    label: 'Move to 2',
    payload: { type: 'move', targetSpace: 2 },
    targetSpace: 2,
    forceCost: 1,
  };
  const moveOutMacro: NeutralMacroAction = {
    actionId: 'move_0',
    label: 'Move to 0',
    payload: { type: 'move', targetSpace: 0 },
    targetSpace: 0,
    forceCost: 1,
  };

  assert.ok(
    scoreOpponentBoostCounterplay(opp, 3, false) > scoreOpponentBoostCounterplay(opp, 4, false),
    'Range 3 avoids rangeImmuneRanges [4..8] penalty',
  );
  assert.ok(
    scoreNeutralActionQuick(e, 'p1', moveInMacro, globals) > scoreNeutralActionQuick(e, 'p1', moveOutMacro, globals),
    'Moving Range 4 -> 3 scores higher than Range 4 -> 5 against Range 4+ immunity',
  );

  // Neutral state value also distinguishes Range 3 vs Range 4
  me.pos = 2; // Range 3
  const valRange3 = evaluateNeutralState(e, 'p1', CHARACTERS, { useAnalyticBaseline: true });
  me.pos = 1; // Range 4
  const valRange4 = evaluateNeutralState(e, 'p1', CHARACTERS, { useAnalyticBaseline: true });
  assert.ok(valRange3 > valRange4, `evaluateNeutralState values Range 3 (${valRange3.toFixed(3)}) > Range 4 (${valRange4.toFixed(3)}) vs Range 4+ immunity`);
});

test('Phase 2 boost counterplay: forcesOpponentWildSwingOnInitiate penalizes initiating Strike', () => {
  const e = new Engine('ryu', 'ken', { silent: true, seed: 202 });
  const me = e.P('p1');
  const opp = e.P('p2');
  me.life = 30; opp.life = 30;
  me.pos = 3; opp.pos = 4; // Range 1
  me.hand = [
    { uid: 'h_grasp', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
  ];
  opp.boostsInPlay = [];
  const baseStrikeScore = scoreNeutralActionQuick(e, 'p1', STRIKE_MACRO, globals);

  opp.boostsInPlay = [{
    card: {
      uid: 'b_ws',
      key: '__test_force_ws__',
      name: 'Forced Wild Swing Boost',
      type: 'special',
      range: null, pow: 0, spd: 0, arm: 0, grd: 0,
      boost: { continuous: true, forcesOpponentWildSwingOnInitiate: true },
    },
    turnsUntilExpire: null,
  }];
  const trapStrikeScore = scoreNeutralActionQuick(e, 'p1', STRIKE_MACRO, globals);

  assert.ok(
    trapStrikeScore < baseStrikeScore - 1.0,
    `Initiating into forcesOpponentWildSwingOnInitiate (${trapStrikeScore.toFixed(2)}) scores far below baseline (${baseStrikeScore.toFixed(2)})`,
  );
});

test('Phase 2 boost counterplay: onEndOfStrikeMaxRange rewards stepping out of trigger range', () => {
  const e = new Engine('ryu', 'ken', { silent: true, seed: 203 });
  const me = e.P('p1');
  const opp = e.P('p2');
  me.life = 30; opp.life = 30;
  me.pos = 3; opp.pos = 5; // Range 2
  me.hand = [
    { uid: 'h_sweep', key: 'sweep', name: 'Sweep', type: 'normal', range: [1, 3], pow: 6, spd: 2, arm: 0, grd: 6 },
  ];
  opp.boostsInPlay = [{
    card: {
      uid: 'b_eos',
      key: '__test_eos__',
      name: 'End-of-Strike Aura',
      type: 'special',
      range: null, pow: 0, spd: 0, arm: 0, grd: 0,
      boost: { continuous: true, onEndOfStrike: () => {}, onEndOfStrikeMaxRange: 2 },
    },
    turnsUntilExpire: null,
  }];

  const stepOutMacro: NeutralMacroAction = {
    actionId: 'move_2',
    label: 'Move to 2',
    payload: { type: 'move', targetSpace: 2 },
    targetSpace: 2,
    forceCost: 1,
  };
  const stepInMacro: NeutralMacroAction = {
    actionId: 'move_4',
    label: 'Move to 4',
    payload: { type: 'move', targetSpace: 4 },
    targetSpace: 4,
    forceCost: 1,
  };

  assert.ok(
    scoreOpponentBoostCounterplay(opp, 3, false) > scoreOpponentBoostCounterplay(opp, 1, false),
    'Range 3 escapes onEndOfStrikeMaxRange 2 penalty',
  );
  assert.ok(
    scoreNeutralActionQuick(e, 'p1', stepOutMacro, globals) > scoreNeutralActionQuick(e, 'p1', stepInMacro, globals),
    'Stepping out from Range 2 -> 3 scores higher than stepping in to Range 1 against onEndOfStrikeMaxRange 2',
  );
});

test('Phase 2 boost counterplay: onWasHitAtRange1 penalizes initiating Strike at Range 1 vs Range 2', () => {
  const e = new Engine('ryu', 'ken', { silent: true, seed: 204 });
  const me = e.P('p1');
  const opp = e.P('p2');
  me.life = 30; opp.life = 30;
  me.hand = [
    { uid: 'h_sweep', key: 'sweep', name: 'Sweep', type: 'normal', range: [1, 3], pow: 6, spd: 2, arm: 0, grd: 6 },
  ];
  opp.boostsInPlay = [{
    card: {
      uid: 'b_r1',
      key: '__test_r1__',
      name: 'Range 1 Retaliate',
      type: 'special',
      range: null, pow: 0, spd: 0, arm: 0, grd: 0,
      boost: { continuous: true, onWasHitAtRange1: true },
    },
    turnsUntilExpire: null,
  }];

  me.pos = 3; opp.pos = 4; // Range 1
  const scoreR1 = scoreNeutralActionQuick(e, 'p1', STRIKE_MACRO, globals);
  me.pos = 2; opp.pos = 4; // Range 2
  const scoreR2 = scoreNeutralActionQuick(e, 'p1', STRIKE_MACRO, globals);

  assert.ok(
    scoreR2 > scoreR1,
    `Initiating Strike at Range 2 (${scoreR2.toFixed(2)}) scores higher than Range 1 (${scoreR1.toFixed(2)}) against onWasHitAtRange1`,
  );
});
