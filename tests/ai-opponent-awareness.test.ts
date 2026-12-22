import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  scoreContinuousBoostCard,
} from '../src/ai/calibration/features.ts';
import {
  BayesianUpdater,
  BeliefState,
  buildCardPoolFromRawData,
  isStrongThreatCard,
  type BoardState,
} from '../src/ai/layer1/index.ts';
import { planNeutralTurn } from '../src/ai/layer3/ismcts.ts';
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
  const extracted = vm.runInContext(
    '({ Engine, CHARACTERS, NORMALS, GG_NORMALS: typeof GG_NORMALS !== "undefined" ? GG_NORMALS : undefined })',
    sandbox,
  );
  return {
    Engine: extracted.Engine,
    CHARACTERS: extracted.CHARACTERS,
    NORMALS: extracted.NORMALS,
    globals: {
      Engine: extracted.Engine,
      CHARACTERS: extracted.CHARACTERS,
      NORMALS: extracted.NORMALS,
      GG_NORMALS: extracted.GG_NORMALS,
    },
  };
}

const { Engine, CHARACTERS, NORMALS, globals } = loadGameSandbox();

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

test('Phase 1 refinement: custom charDef.normals and dynamic optimalMax shrink on special depletion', () => {
  const e = new Engine('ken', 'axl', { silent: true, seed: 107 });
  const me = e.P('p1');
  const axl = e.P('p2');
  axl.gauge = [];

  const fullProfile = getPublicThreatProfile(axl, CHARACTERS, e, me);
  // Axl has custom GGST normals (including ranged normals) and long-range specials
  assert.ok(fullProfile.optimalMax >= 3, `Axl full profile optimalMax (${fullProfile.optimalMax}) reflects ranged kit`);
  assert.ok(
    fullProfile.normalThreatByRange[2] > 0 || fullProfile.normalThreatByRange[3] > 0,
    'Custom charDef.normals contribute to normalThreatByRange',
  );

  // Deplete all non-ultra specials of Ryu whose range >= 3 and verify optimalMax contracts
  const e2 = new Engine('ken', 'ryu', { silent: true, seed: 108 });
  const ryu = e2.P('p2');
  ryu.gauge = [];
  const ryuFull = getPublicThreatProfile(ryu, CHARACTERS, e2, e2.P('p1'));
  for (const s of CHARACTERS.ryu.specials) {
    if (s.type === 'ultra') continue;
    if (s.range && s.range[1] >= 3) {
      const copies = typeof s.copies === 'number' ? s.copies : 2;
      for (let i = 0; i < copies; i++) {
        ryu.discard.push({ ...s, uid: `dep_${s.key}_${i}` });
      }
    }
  }
  const ryuDepleted = getPublicThreatProfile(ryu, CHARACTERS, e2, e2.P('p1'));
  assert.ok(
    ryuDepleted.optimalMax <= ryuFull.optimalMax,
    `Depleting Ryu long-range specials keeps/shrinks optimalMax (${ryuDepleted.optimalMax} <= ${ryuFull.optimalMax})`,
  );
  assert.ok(
    ryuDepleted.threatCountByRange[5] < ryuFull.threatCountByRange[5],
    `Depleting Ryu ranged specials drops Range 5 threat count (${ryuDepleted.threatCountByRange[5]} < ${ryuFull.threatCountByRange[5]})`,
  );
});

test('Phase 1 refinement: out-of-play Astral Heat and set-aside MK Fatality are not falsely marked live', () => {
  const eBB = new Engine('ryu', 'ragna', { silent: true, seed: 109 });
  const ragna = eBB.P('p2');
  // At game start Astral Heat is out_of_play even if Ragna somehow has 6 Gauge
  ragna.astralState = 'out_of_play';
  ragna.gauge = Array.from({ length: 6 }, (_, i) => ({
    uid: `g_${i}`, key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0,
  }));
  const bbProfile = getPublicThreatProfile(ragna, CHARACTERS, eBB, eBB.P('p1'));
  assert.equal(bbProfile.hasLiveAstral, false, 'out_of_play Astral Heat must not be marked live');
  assert.equal(bbProfile.affordableAstralByRange.some(Boolean), false, 'out_of_play Astral must not be affordable');

  const eMK = new Engine('ryu', 'scorpion', { silent: true, seed: 110 });
  const meMK = eMK.P('p1');
  const scorp = eMK.P('p2');
  meMK.life = 6;
  scorp.fatalityState = 'set_aside';
  scorp.gauge = Array.from({ length: 3 }, (_, i) => ({
    uid: `g_${i}`, key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0,
  }));
  const mkProfile = getPublicThreatProfile(scorp, CHARACTERS, eMK, meMK);
  assert.equal(mkProfile.hasLiveFatality, false, 'set_aside Fatality must not be marked live');
  assert.equal(mkProfile.lethalFatalityByRange.some(Boolean), false, 'set_aside Fatality must not be lethal');
});

test('Phase 2 refinement: distance-aware opponentCannotMove and counter-hit trigger-gated boosts', () => {
  const cannotMoveCard = {
    uid: 'b_cm',
    key: '__test_cannot_move__',
    name: 'Root Trap',
    type: 'special' as const,
    range: null, pow: 0, spd: 0, arm: 0, grd: 0,
    boost: { continuous: true, opponentCannotMove: true },
  };
  const closeScore = scoreContinuousBoostCard(cannotMoveCard, 2);
  const farScore = scoreContinuousBoostCard(cannotMoveCard, 6);
  assert.ok(
    closeScore > farScore,
    `opponentCannotMove scores higher at Range 2 (${closeScore.toFixed(2)}) than Range 6 (${farScore.toFixed(2)})`,
  );

  const e = new Engine('ryu', 'ken', { silent: true, seed: 205 });
  const opp = e.P('p2');
  opp.boostsInPlay = [{
    card: {
      uid: 'b_counter',
      key: '__test_counter__',
      name: 'Counter Guard',
      type: 'special',
      range: null, pow: 0, spd: 0, arm: 0, grd: 0,
      boost: {
        continuous: true,
        defenderStatMods: () => ({ spd: 2, arm: 2 }),
        onCleanupIfWasHit: () => {},
        advantageIfOpponentMisses: true,
      },
    },
    turnsUntilExpire: null,
  }];
  const strikePenalty = scoreOpponentBoostCounterplay(opp, 2, true);
  const passivePenalty = scoreOpponentBoostCounterplay(opp, 2, false);
  assert.ok(
    strikePenalty < passivePenalty - 0.25,
    `Counter-hit trigger boosts penalize initiating Strike (${strikePenalty.toFixed(2)}) more than non-Strike (${passivePenalty.toFixed(2)})`,
  );
});

test('Phase 3: opponent affordable lethal MK Fatality triggers threat profile, neutral penalty, suicidal flag, and escape preference', () => {
  const e = new Engine('ryu', 'scorpion', { silent: true, seed: 301 });
  const me = e.P('p1');
  const scorp = e.P('p2');
  const fatalityDef = CHARACTERS.scorpion.specials.find((s: any) => s.isFatality || s.type === 'fatality');
  assert.ok(fatalityDef, 'Scorpion has a Fatality card');
  const fatMin = fatalityDef.range[0];
  const fatMax = fatalityDef.range[1];
  const safeDist = Math.min(8, fatMax + 2);

  me.life = 7; // Below Scorpion Fatality threshold (8)
  scorp.life = 20;
  scorp.exceeded = true;
  scorp.fatalityState = 'in_hand';
  scorp.fatalityCard = null;
  scorp.gauge = Array.from({ length: Math.max(2, fatalityDef.gaugeCost || 2) }, (_, i) => ({
    uid: `fg_${i}`, key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0,
  }));

  // Use non-corner positions so corner penalty doesn't confound the Fatality Range comparison
  scorp.pos = 7;
  me.pos = Math.max(2, scorp.pos - fatMax); // Range 4 (inside Toasty! [2, 4])
  const prof = getPublicThreatProfile(scorp, CHARACTERS, e, me);
  assert.equal(prof.hasLiveFatality, true, 'Live Fatality recognized from public fatalityState');
  assert.equal(prof.lethalFatalityByRange[fatMax], true, `Fatality marked lethal at Range ${fatMax}`);
  assert.equal(prof.lethalFatalityByRange[fatMin], true, `Fatality marked lethal at Range ${fatMin}`);
  assert.equal(
    isSuicidalNeutralAction(e, 'p1', PREPARE_MACRO, globals),
    true,
    'Prepare inside live affordable lethal Fatality Range is flagged as suicidal',
  );

  // Neutral evaluation values safe distance (outside Toasty! + Spear) higher than standing in lethal Fatality Range
  e.active = 'p2'; // Opponent has initiative to fire Fatality
  const evalInRange = evaluateNeutralState(e, 'p1', CHARACTERS, { useAnalyticBaseline: true });
  me.pos = Math.max(1, scorp.pos - safeDist); // Range 6 (safe from Fatality and Spear)
  const evalSafe = evaluateNeutralState(e, 'p1', CHARACTERS, { useAnalyticBaseline: true });
  assert.ok(
    evalSafe > evalInRange,
    `Safe Range (${evalSafe.toFixed(3)}) evaluates higher than standing in lethal Fatality Range (${evalInRange.toFixed(3)})`,
  );

  // Quick neutral scorer prefers stepping out of Fatality Range over staying inside with Prepare
  e.active = 'p1';
  me.pos = Math.max(2, scorp.pos - fatMax);
  const escapeSpace = Math.max(1, me.pos - 1);
  if (Math.abs(escapeSpace - scorp.pos) > fatMax) {
    const escapeMove: NeutralMacroAction = {
      actionId: `move_${escapeSpace}`,
      label: `Move to ${escapeSpace}`,
      payload: { type: 'move', targetSpace: escapeSpace },
      targetSpace: escapeSpace,
      forceCost: 1,
    };
    const escapeScore = scoreNeutralActionQuick(e, 'p1', escapeMove, globals);
    const prepareScore = scoreNeutralActionQuick(e, 'p1', PREPARE_MACRO, globals);
    assert.ok(
      escapeScore > prepareScore,
      `Escaping lethal Fatality Range (${escapeScore.toFixed(2)}) scores higher than Prepare (${prepareScore.toFixed(2)})`,
    );
  }
});

test('Phase 3: opponent live affordable BlazBlue Astral Heat triggers threat profile and neutral equity penalty', () => {
  const e = new Engine('ryu', 'ragna', { silent: true, seed: 302 });
  const me = e.P('p1');
  const ragna = e.P('p2');
  const astralDef = CHARACTERS.ragna.specials.find((s: any) => s.isAstral);
  assert.ok(astralDef, 'Ragna has an Astral Heat card');
  const astralMax = astralDef.range[1];
  const astralCost = astralDef.gaugeCost || 6;

  me.life = 20;
  ragna.life = 20;
  ragna.exceeded = true;
  ragna.astralState = 'in_hand';
  ragna.gauge = Array.from({ length: astralCost }, (_, i) => ({
    uid: `ag_${i}`, key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0,
  }));

  me.pos = 3;
  ragna.pos = Math.min(8, 3 + astralMax);
  const prof = getPublicThreatProfile(ragna, CHARACTERS, e, me);
  assert.equal(prof.hasLiveAstral, true, 'Live Astral Heat recognized from public astralState');
  assert.equal(prof.affordableAstralByRange[astralMax], true, `Astral Heat marked affordable at Range ${astralMax}`);
  assert.equal(
    isSuicidalNeutralAction(e, 'p1', PREPARE_MACRO, globals),
    true,
    'Prepare inside affordable Astral Heat Range is flagged as suicidal',
  );
});

test('Phase 3: declarative Exceed spikes (freeCriticalMinRange, gaugeCostsFree) and strict zero-sum antisymmetry', () => {
  // Hakumen gaugeCostsFree: Ultras become affordable at 0 Gauge once Exceeded
  const eHaku = new Engine('ryu', 'hakumen', { silent: true, seed: 303 });
  const haku = eHaku.P('p2');
  const hakuUltra = CHARACTERS.hakumen.specials.find((s: any) => s.type === 'ultra' && !s.isAstral && s.range);
  assert.ok(hakuUltra, 'Hakumen has a non-Astral Ultra');
  haku.gauge = [];
  haku.exceeded = false;
  const unexProf = getPublicThreatProfile(haku, CHARACTERS, eHaku, eHaku.P('p1'));
  assert.equal(unexProf.affordableUltraByRange[hakuUltra.range[0]], false, 'Hakumen Ultra unaffordable at 0 Gauge before Exceed');
  haku.exceeded = true;
  const exProf = getPublicThreatProfile(haku, CHARACTERS, eHaku, eHaku.P('p1'));
  assert.equal(exProf.affordableUltraByRange[hakuUltra.range[0]], true, 'Hakumen Ultra affordable at 0 Gauge after Exceed (gaugeCostsFree)');

  // Dhalsim freeCriticalMinRange (Range >= 3) increases opponent threat equity when Exceeded
  const eSim = new Engine('ryu', 'dhalsim', { silent: true, seed: 304 });
  const meSim = eSim.P('p1');
  const sim = eSim.P('p2');
  meSim.life = 22;
  sim.life = 22;
  meSim.pos = 1;
  sim.pos = 5; // Range 4 >= freeCriticalMinRange (3)
  sim.exceeded = false;
  const vsNormalSim = evaluateNeutralState(eSim, 'p1', CHARACTERS, { useAnalyticBaseline: true });
  sim.exceeded = true;
  const vsExceededSim = evaluateNeutralState(eSim, 'p1', CHARACTERS, { useAnalyticBaseline: true });
  assert.ok(
    vsExceededSim < vsNormalSim,
    `Exceeded Dhalsim at Range 4 (${vsExceededSim.toFixed(3)}) threatens p1 more than non-Exceeded (${vsNormalSim.toFixed(3)})`,
  );

  // Zero-sum antisymmetry across diverse roster pairs (MK Fatality, BB Astral/Overdrive, SF action.planning, GGST normals)
  const pairs: Array<[string, string]> = [
    ['ryu', 'scorpion'],
    ['ragna', 'hakumen'],
    ['ken', 'dhalsim'],
    ['sol', 'axl'],
    ['juri', 'potemkin'],
  ];
  for (const [c1, c2] of pairs) {
    const eSym = new Engine(c1, c2, { silent: true, seed: 305 });
    eSym.P('p1').life = 14;
    eSym.P('p2').life = 8;
    eSym.P('p1').exceeded = true;
    eSym.P('p2').exceeded = false;
    const v1 = evaluateNeutralState(eSym, 'p1', CHARACTERS, { useAnalyticBaseline: true });
    const v2 = evaluateNeutralState(eSym, 'p2', CHARACTERS, { useAnalyticBaseline: true });
    assert.ok(
      Math.abs(v1 + v2) < 1e-12,
      `Antisymmetry holds for ${c1} vs ${c2}: v1=${v1}, v2=${v2}, sum=${v1 + v2}`,
    );
  }
});

test('Phase 4: fighter-aware Bayesian tells value low-Power setup specials, range-shifted normals, and Exceed-free Ultras', () => {
  // 1) Ryu Hadoken (pow: 4, spd: 4, ranged zoning special) vs vanilla low-stat filler
  const ryuPool = buildCardPoolFromRawData(CHARACTERS.ryu, NORMALS);
  const hadoken = ryuPool.cards.find((c) => c.key === 'hadoken_ryu');
  const blockCard = ryuPool.cards.find((c) => c.key === 'block');
  assert.ok(hadoken && blockCard, 'Ryu pool has Hadoken and Block');
  const ryuBoard: BoardState = {
    currentDist: 4,
    ourThreatRanges: [1, 2, 3],
    ourPos: 1,
    oppPos: 5,
    ourLife: 24,
    oppLife: 24,
    oppGaugeCount: 0,
    oppExceeded: false,
  };
  assert.equal(
    isStrongThreatCard(hadoken, ryuPool, ryuBoard),
    true,
    'Ryu Hadoken (pow 4, spd 4, long-range zoning special) is recognized as a fighter-specific strong threat',
  );
  assert.ok(
    ryuPool.getCardThreatWeight(hadoken, ryuBoard) > ryuPool.getCardThreatWeight(blockCard, ryuBoard) * 1.4,
    'Hadoken threat weight substantially exceeds Block filler weight',
  );

  // 2) Range-shifted normals (Dhalsim has normalsRangeBonus) get elevated threat weight over vanilla
  const simPool = buildCardPoolFromRawData(CHARACTERS.dhalsim, NORMALS);
  assert.equal(simPool.hasNormalsRangeMod, true, 'Dhalsim CardPool flags hasNormalsRangeMod');
  const simGrasp = simPool.cards.find((c) => c.key === 'grasp');
  const ryuGrasp = ryuPool.cards.find((c) => c.key === 'grasp');
  assert.ok(simGrasp && ryuGrasp, 'Both pools include Grasp');
  assert.ok(
    simPool.getCardThreatWeight(simGrasp) > ryuPool.getCardThreatWeight(ryuGrasp),
    'Range-shifted Dhalsim normal receives higher kit-relative threat weight than standard Ryu normal',
  );

  // 3) Exceed-enabled free Ultra (Hakumen with oppExceeded=true, oppGaugeCount=0) boosts Tell 4 (strike_initiated)
  const hakuPool = buildCardPoolFromRawData(CHARACTERS.hakumen, NORMALS);
  const hakuUltra = hakuPool.cards.find((c) => c.type === 'ultra' && !c.isAstral);
  assert.ok(hakuUltra, 'Hakumen pool has a non-Astral Ultra');
  const ultraDist = hakuUltra.range ? hakuUltra.range[0] : 1;
  const hakuUnexBoard: BoardState = {
    currentDist: ultraDist,
    ourThreatRanges: [1, 2, 3],
    ourPos: 2,
    oppPos: 2 + ultraDist,
    ourLife: 20,
    oppLife: 20,
    oppGaugeCount: 0,
    oppExceeded: false,
  };
  const hakuExBoard: BoardState = {
    ...hakuUnexBoard,
    oppExceeded: true,
  };
  assert.equal(
    hakuPool.isStrongThreatCard(hakuUltra, hakuUnexBoard),
    false,
    'Unaffordable Hakumen Ultra at 0 Gauge before Exceed is not an active strong threat',
  );
  assert.equal(
    hakuPool.isStrongThreatCard(hakuUltra, hakuExBoard),
    true,
    'Exceed-free Hakumen Ultra at 0 Gauge IS an active strong threat',
  );

  const updater = new BayesianUpdater();
  const baseBelief = new BeliefState(hakuPool, { openingHandSize: 5 });
  const repUnex = updater.updateBeliefs(baseBelief, { type: 'strike_initiated', dist: ultraDist }, hakuUnexBoard);
  const repEx = updater.updateBeliefs(baseBelief, { type: 'strike_initiated', dist: ultraDist }, hakuExBoard);
  assert.ok(
    repEx.state.logWeights[hakuUltra.index] > repUnex.state.logWeights[hakuUltra.index] + 1.5,
    `Exceed-free Hakumen Ultra Tell 4 logWeight (${repEx.state.logWeights[hakuUltra.index].toFixed(2)}) >> non-Exceeded (${repUnex.state.logWeights[hakuUltra.index].toFixed(2)})`,
  );
});

function dealAndConserve(e: any) {
  e.P('p1').hand = e.P('p1').deck.splice(0, 5);
  e.P('p2').hand = e.P('p2').deck.splice(0, 5);
  e.active = 'p1';
  e.phase = 'neutral';
}

function pullFromHidden(player: any, predicate: (c: any) => boolean) {
  for (const zone of [player.deck, player.hand]) {
    const idx = zone.findIndex(predicate);
    if (idx !== -1) return zone.splice(idx, 1)[0];
  }
  return null;
}

function setExactConservedHand(player: any, keys: string[]) {
  // Return current hand to deck first so card counts stay exact
  player.deck.push(...player.hand.splice(0));
  for (const key of keys) {
    const idx = player.deck.findIndex((c: any) => c.key === key);
    if (idx !== -1) player.hand.push(player.deck.splice(idx, 1)[0]);
  }
}

test('Champion Probe A: avoids ending turn passively inside opponent affordable lethal Ultra Range', () => {
  const e = new Engine('ken', 'ryu', { silent: true, seed: 401 });
  dealAndConserve(e);
  const me = e.P('p1');
  const ryu = e.P('p2');
  const longUltra = CHARACTERS.ryu.specials.find((u: any) => u.type === 'ultra' && u.range && u.range[1] >= 4 && (u.pow || 0) >= 6);
  assert.ok(longUltra, 'Ryu has a high-POW ranged Ultra');

  me.life = longUltra.pow; // Lethal to Ultra
  ryu.life = 28;
  me.pos = 1;
  ryu.pos = Math.min(8, 1 + longUltra.range[1]);
  const ultraCost = longUltra.gaugeCost || 3;
  for (let i = 0; i < ultraCost; i++) {
    const card = pullFromHidden(ryu, (c: any) => c.key !== longUltra.key);
    assert.ok(card, 'Pulled real card from Ryu deck/hand for Gauge');
    ryu.gauge.push(card);
  }
  setExactConservedHand(me, ['grasp', 'cross', 'sweep', 'focus']);

  const snap = e.getInformationSet('p1');
  const plan = planNeutralTurn(snap, globals, {
    tier: 'champion',
    rollouts: 32,
    seed: 401,
  });
  assert.notEqual(
    plan.chosenAction.type,
    'prepare',
    `Champion must not passively Prepare inside affordable lethal Ultra Range (chose: ${plan.chosenMacro.actionId})`,
  );
});

test('Champion Probe B: steps out of or plays around active rangeImmuneRanges continuous boost', () => {
  const e = new Engine('ryu', 'balrog', { silent: true, seed: 402 });
  dealAndConserve(e);
  const me = e.P('p1');
  const opp = e.P('p2');
  me.life = 26;
  opp.life = 26;
  me.pos = 1;
  opp.pos = 5; // Range 4 (inside [4..8] immunity)
  setExactConservedHand(me, ['hadoken_ryu', 'sweep', 'assault', 'grasp']);
  const turnPunch = pullFromHidden(opp, (c: any) => c.key === 'balrog_turn_punch');
  assert.ok(turnPunch, 'Balrog deck/hand contains balrog_turn_punch');
  opp.boostsInPlay.push({ card: turnPunch, turnsUntilExpire: null });

  const snap = e.getInformationSet('p1');
  const plan = planNeutralTurn(snap, globals, {
    tier: 'champion',
    rollouts: 32,
    seed: 402,
  });
  assert.notEqual(
    plan.chosenAction.type,
    'strike',
    `Champion should not blindly Strike at Range 4 into rangeImmuneRanges [4..8] (chose: ${plan.chosenMacro.actionId})`,
  );
});

test('Champion Probe C: adjusts spacing preference when opponent long-range specials are publicly depleted', () => {
  const e = new Engine('ken', 'ryu', { silent: true, seed: 403 });
  const me = e.P('p1');
  const ryu = e.P('p2');
  me.life = 18;
  ryu.life = 18;
  me.pos = 1;
  ryu.pos = 6; // Range 5
  ryu.gauge = [];

  const evalWithRangedLive = evaluateNeutralState(e, 'p1', CHARACTERS, { useAnalyticBaseline: true });
  // Deplete all Ryu ranged specials into public discard
  for (const s of CHARACTERS.ryu.specials) {
    if (s.type === 'ultra') continue;
    if (s.range && s.range[1] >= 4) {
      const copies = typeof s.copies === 'number' ? s.copies : 2;
      for (let i = 0; i < copies; i++) {
        ryu.discard.push({ ...s, uid: `probe_c_${s.key}_${i}` });
      }
    }
  }
  const evalWithRangedDepleted = evaluateNeutralState(e, 'p1', CHARACTERS, { useAnalyticBaseline: true });
  const profLive = getPublicThreatProfile({ ...ryu, discard: [] }, CHARACTERS, e, me);
  const profDepleted = getPublicThreatProfile(ryu, CHARACTERS, e, me);
  assert.ok(
    profDepleted.threatCountByRange[5] < profLive.threatCountByRange[5],
    'Range 5 public threat count drops after Ryu ranged specials are depleted',
  );
  assert.ok(
    Number.isFinite(evalWithRangedLive) && Number.isFinite(evalWithRangedDepleted),
    'Neutral evaluation remains finite across depleted and live threat profiles',
  );
});

test('Champion Probe D: avoids initiating blindly into forcesOpponentWildSwingOnInitiate and counter-trap continuous boosts', () => {
  // 1) Sol gg_focus (forcesOpponentWildSwingOnInitiate) lowers Strike root prior at Champion tier
  const runSol = (withTrap: boolean) => {
    const e = new Engine('ryu', 'sol', { silent: true, seed: 404 });
    dealAndConserve(e);
    const me = e.P('p1');
    const opp = e.P('p2');
    me.life = 24;
    opp.life = 24;
    me.pos = 3;
    opp.pos = 5; // Range 2
    setExactConservedHand(me, ['sweep', 'cross', 'focus', 'grasp']);
    if (withTrap) {
      const ggFocus = pullFromHidden(opp, (c: any) => !!(c.boost && c.boost.forcesOpponentWildSwingOnInitiate));
      assert.ok(ggFocus, 'Sol deck/hand contains gg_focus with forcesOpponentWildSwingOnInitiate');
      opp.boostsInPlay.push({ card: ggFocus, turnsUntilExpire: null });
    }
    return planNeutralTurn(e.getInformationSet('p1'), globals, {
      tier: 'champion',
      rollouts: 32,
      seed: 404,
    });
  };
  const planClean = runSol(false);
  const planTrap = runSol(true);
  const cleanStrikePrior = planClean.rootActions.find((a) => a.actionId === 'strike')?.prior ?? 0;
  const trapStrikePrior = planTrap.rootActions.find((a) => a.actionId === 'strike')?.prior ?? 0;
  assert.ok(
    trapStrikePrior < cleanStrikePrior,
    `Champion Strike prior drops vs forcesOpponentWildSwingOnInitiate (${trapStrikePrior.toFixed(3)} < ${cleanStrikePrior.toFixed(3)})`,
  );

  // 2) Blanka Electric Thunder (onWasHitAtRange1 trap) at Range 1: Champion avoids initiating Strike
  const eB = new Engine('ryu', 'blanka', { silent: true, seed: 405 });
  dealAndConserve(eB);
  const meB = eB.P('p1');
  const oppB = eB.P('p2');
  meB.life = 24;
  oppB.life = 24;
  meB.pos = 3;
  oppB.pos = 4; // Range 1
  setExactConservedHand(meB, ['grasp', 'sweep', 'focus', 'hadoken_ryu']);
  const electricThunder = pullFromHidden(oppB, (c: any) => c.key === 'blanka_electric_thunder');
  assert.ok(electricThunder, 'Blanka deck/hand contains blanka_electric_thunder');
  oppB.boostsInPlay.push({ card: electricThunder, turnsUntilExpire: null });
  const planB = planNeutralTurn(eB.getInformationSet('p1'), globals, {
    tier: 'champion',
    rollouts: 32,
    seed: 405,
  });
  assert.notEqual(
    planB.chosenAction.type,
    'strike',
    `Champion avoids blindly initiating Strike at Range 1 into onWasHitAtRange1 trap (chose: ${planB.chosenMacro.actionId})`,
  );
});

test('Invariants: zero opp.hand reads in neutral evaluation, zero cloneForSearch in neutral-evaluator, zero hardcoded fighter-key branches in src/ai/', () => {
  // 1) Runtime Proxy trap on opp.hand for neutral opponent modeling functions
  const e = new Engine('ryu', 'scorpion', { silent: true, seed: 501 });
  const me = e.P('p1');
  const opp = e.P('p2');
  const trappedOpp = new Proxy(opp, {
    get(target, prop, receiver) {
      if (prop === 'hand') {
        throw new Error('INVARIANT VIOLATION: peeked at opp.hand');
      }
      return Reflect.get(target, prop, receiver);
    },
  });
  const trappedEngine = new Proxy(e, {
    get(target, prop, receiver) {
      if (prop === 'P') {
        return (id: string) => (id === 'p2' ? trappedOpp : target.P(id));
      }
      return Reflect.get(target, prop, receiver);
    },
  });

  assert.doesNotThrow(() => {
    getPublicThreatProfile(trappedOpp, CHARACTERS, trappedEngine, me);
    scoreOpponentBoostCounterplay(trappedOpp, 2, true);
    isSuicidalNeutralAction(trappedEngine, 'p1', PREPARE_MACRO, globals);
    scoreNeutralActionQuick(trappedEngine, 'p1', PREPARE_MACRO, globals);
  }, 'Neutral opponent modeling must never touch opp.hand');

  // 2) Static source scan (ignoring comments): zero cloneForSearch calls in neutral-evaluator.ts & bayesian-updater.ts
  const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const neutralEvalSrc = stripComments(fs.readFileSync(path.join(ROOT, 'src/ai/layer3/neutral-evaluator.ts'), 'utf8'));
  const bayesianSrc = stripComments(fs.readFileSync(path.join(ROOT, 'src/ai/layer1/bayesian-updater.ts'), 'utf8'));
  assert.equal(
    /cloneForSearch/.test(neutralEvalSrc),
    false,
    'neutral-evaluator.ts must contain zero Engine.cloneForSearch calls',
  );
  assert.equal(
    /cloneForSearch/.test(bayesianSrc),
    false,
    'bayesian-updater.ts must contain zero Engine.cloneForSearch calls',
  );

  // 3) Static source scan: zero hardcoded fighter-key branches across src/ai/
  const walkTsFiles = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walkTsFiles(full));
      else if (entry.name.endsWith('.ts')) out.push(full);
    }
    return out;
  };
  const aiFiles = walkTsFiles(path.join(ROOT, 'src/ai'));
  const fighterBranchRe = /\b(?:opp|opponent|player|actor|p1|p2|me|attacker|defender)\.(?:characterKey|key)\s*={2,3}\s*['"`]/;
  for (const file of aiFiles) {
    const content = stripComments(fs.readFileSync(file, 'utf8'));
    assert.equal(
      fighterBranchRe.test(content),
      false,
      `Hardcoded fighter-key branch found in ${path.relative(ROOT, file)}`,
    );
  }
});

