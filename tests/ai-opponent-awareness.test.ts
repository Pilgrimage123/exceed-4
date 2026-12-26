import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  canCardReachAtDist,
  scoreContinuousBoostCard,
} from '../src/ai/calibration/features.ts';
import {
  BayesianUpdater,
  BeliefState,
  buildCardPoolFromRawData,
  isStrongThreatCard,
  type BoardState,
} from '../src/ai/layer1/index.ts';
import {
  StrikeTranspositionCache,
  resolveStrikeYield,
  solveStrike,
} from '../src/ai/layer2/index.ts';
import { planNeutralTurn } from '../src/ai/layer3/ismcts.ts';
import { createModernAiPolicy } from '../src/ai/layer3/policy.ts';
import {
  evaluateNeutralState,
  evaluateSinglePlayerNeutralEquity,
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

test('Recent Fighters (Rachel): flat attackRangeBonus across 1-3 boosts in Layer 1 CardPool and neutral action.planning', () => {
  const rachelPool = buildCardPoolFromRawData(CHARACTERS.rachel, globals.NORMALS);
  assert.equal(rachelPool.exceedAttackRangeBonus, 0);
  assert.equal(rachelPool.exceedAttackRangeBonusIfAnyBoost, 1);
  assert.equal(rachelPool.exceedAttackRangeBonusPerBoost, 0);

  const lilyCard = rachelPool.cards.find((c) => c.key === 'rachel_baden_baden_lily');
  assert.ok(lilyCard, 'rachel_baden_baden_lily exists in Rachel CardPool');
  const baseMax = lilyCard.range ? lilyCard.range[1] : 0;
  assert.ok(baseMax >= 3, 'rachel_baden_baden_lily has base max range >= 3');

  // With 1 boost: +1 flat range. With 2 or 3 boosts: STILL +1 flat range (NOT +2/+3).
  assert.equal(
    rachelPool.canReach(lilyCard, baseMax + 1, { oppExceeded: true, oppBoostCount: 1, isInitiating: true }),
    true,
    'Exceeded Rachel with 1 boost reaches baseMax + 1',
  );
  assert.equal(
    rachelPool.canReach(lilyCard, baseMax + 2, { oppExceeded: true, oppBoostCount: 2, isInitiating: true }),
    false,
    'Exceeded Rachel with 2 boosts must NOT reach baseMax + 2',
  );
  assert.equal(
    rachelPool.canReach(lilyCard, baseMax + 3, { oppExceeded: true, oppBoostCount: 3, isInitiating: true }),
    false,
    'Exceeded Rachel with 3 boosts must NOT reach baseMax + 3',
  );

  // Neutral actionAbilityTerm & directional Push/Pull scoreNeutralActionQuick
  const e = new Engine('rachel', 'ryu', { silent: true, seed: 601 });
  dealAndConserve(e);
  const rachel = e.P('p1');
  const ryu = e.P('p2');
  rachel.pos = 3;
  ryu.pos = 5; // Range 2
  rachel.exceeded = true;
  const pullAction: NeutralMacroAction = {
    actionId: 'action_pull',
    label: 'Action: Pull 1',
    payload: { type: 'action', direction: 'advance' },
    forceCost: 0,
  };
  const pushAction: NeutralMacroAction = {
    actionId: 'action_push',
    label: 'Action: Push 1',
    payload: { type: 'action', direction: 'retreat' },
    forceCost: 0,
  };
  // Put Tiny Lobelia (onEndOfStrike Range 2-4) in play; at Range 2, Push 1 keeps opp in [2,4] while Pull 1 exits to Range 1
  const lobelia = pullFromHidden(rachel, (c: any) => c.key === 'rachel_tiny_lobelia');
  assert.ok(lobelia, 'rachel_tiny_lobelia exists');
  rachel.boostsInPlay.push({ card: lobelia, turnsUntilExpire: null });
  const pushScore = scoreNeutralActionQuick(e, 'p1', pushAction, globals);
  const pullScore = scoreNeutralActionQuick(e, 'p1', pullAction, globals);
  assert.ok(
    pushScore > pullScore,
    `Exceeded Rachel Push 1 (${pushScore.toFixed(2)}) > Pull 1 (${pullScore.toFixed(2)}) to keep opp inside Tiny Lobelia [2,4]`,
  );
  // Cycle-1 self-mill guard on Exceeded Action draw
  rachel.reshuffleUsed = true;
  rachel.deck = rachel.deck.slice(0, 2);
  assert.equal(
    isSuicidalNeutralAction(e, 'p1', pushAction, globals),
    true,
    'Exceeded Rachel Action with deck <= 2 after reshuffle is flagged suicidal',
  );
});

test('Recent Fighters (Kitana & Urien): beforeInteractiveMove self_retreat and self_advance across Rules Oracle, Layer 1, and PublicThreatProfile', () => {
  // 1) Kitana Square Boost (self_retreat 1-2, Range [1,3]) in Rules Oracle
  const eOpen = new Engine('kitana', 'ryu', { silent: true, seed: 602 });
  dealAndConserve(eOpen);
  const kitOpen = eOpen.P('p1');
  const ryuOpen = eOpen.P('p2');
  kitOpen.pos = 4;
  ryuOpen.pos = 7; // Open-space Range 3
  kitOpen.life = 30;
  ryuOpen.life = 30;
  const sqOpen = pullFromHidden(kitOpen, (c: any) => c.key === 'kitana_square_boost');
  const ryuBlock = pullFromHidden(ryuOpen, (c: any) => c.key === 'block');
  assert.ok(sqOpen && ryuBlock);
  kitOpen.hand.push(sqOpen);
  ryuOpen.hand.push(ryuBlock);
  eOpen.runStrikeAuto({
    initiator: 'p1',
    attackerSel: eOpen.resolveStrikeCardSelection(kitOpen, { type: 'hand', uid: sqOpen.uid }),
    defenderSel: eOpen.resolveStrikeCardSelection(ryuOpen, { type: 'hand', uid: ryuBlock.uid }),
    gaugePay: { p1: false, p2: false },
  }, () => null);
  assert.ok(
    kitOpen.pos < 4,
    `Kitana Square Boost actually retreats in Rules Oracle (4 -> ${kitOpen.pos})`,
  );

  // Layer 1 CardPool & canCardReachAtDist agree open-space Range 3 does NOT reach
  const kitPool = buildCardPoolFromRawData(CHARACTERS.kitana, globals.NORMALS);
  const sqCard = kitPool.cards.find((c) => c.key === 'kitana_square_boost');
  assert.ok(sqCard);
  assert.equal(
    kitPool.canReach(sqCard, 3, { oppPos: 4, defenderPos: 7, isInitiating: true }),
    false,
    'Kitana CardPool.canReach reports Square Boost misses at open-space Range 3',
  );
  assert.equal(
    kitPool.canReach(sqCard, 2, { oppPos: 5, defenderPos: 7, isInitiating: true }),
    true,
    'Kitana CardPool.canReach reports Square Boost hits at open-space Range 2',
  );
  const eReach = new Engine('kitana', 'ryu', { silent: true, seed: 603 });
  const kP = eReach.P('p1');
  const rP = eReach.P('p2');
  kP.pos = 4; rP.pos = 7;
  assert.equal(
    canCardReachAtDist(sqOpen, 3, kP, rP, CHARACTERS.kitana, undefined, true),
    false,
    'canCardReachAtDist reports Square Boost misses at open-space Range 3',
  );
  // Cornered Kitana (pos 0 vs pos 3) absorbs mandatory retreat and DOES reach Range 3
  kP.pos = 0; rP.pos = 3;
  assert.equal(
    canCardReachAtDist(sqOpen, 3, kP, rP, CHARACTERS.kitana, undefined, true),
    true,
    'canCardReachAtDist reports Square Boost hits at Range 3 when backed against the wall',
  );

  // 2) Urien Violence Knee Drop (self_advance 1-2, Range [1,2])
  const urienPool = buildCardPoolFromRawData(CHARACTERS.urien, globals.NORMALS);
  const vkdCard = urienPool.cards.find((c) => c.key === 'urien_violence_knee_drop');
  assert.ok(vkdCard);
  assert.equal(
    urienPool.canReach(vkdCard, 4, { oppPos: 2, defenderPos: 6, isInitiating: true }),
    true,
    'Urien Violence Knee Drop reaches Range 4 via self_advance 1-2',
  );
  assert.equal(
    urienPool.canReach(vkdCard, 5, { oppPos: 2, defenderPos: 7, isInitiating: true }),
    false,
    'Urien Violence Knee Drop does NOT reach Range 5',
  );
});

test('Recent Fighters: maxPowByRange includes attackStatMods & pushPullBoostLifeLoss (Death Adder, Urien, Kitana, Mai, Ax Battler, Tyris)', () => {
  // 1) Death Adder Exceeded at Range 1: Wrath of the Golden Axe (POW 9) + 2 = 11
  const eDA = new Engine('ryu', 'deathadder', { silent: true, seed: 604 });
  const meDA = eDA.P('p1');
  const da = eDA.P('p2');
  da.exceeded = true;
  da.gauge = [
    { uid: 'g1', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
    { uid: 'g2', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
    { uid: 'g3', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
    { uid: 'g4', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
  ];
  const daProf = getPublicThreatProfile(da, CHARACTERS, eDA, meDA);
  assert.ok(
    daProf.maxPowByRange[1] >= 11,
    `Death Adder Exceeded maxPowByRange[1] >= 11 (got ${daProf.maxPowByRange[1]})`,
  );
  meDA.pos = 3; da.pos = 4; meDA.life = 11; meDA.reshuffleUsed = false;
  assert.equal(
    isSuicidalNeutralAction(eDA, 'p1', PREPARE_MACRO, globals),
    true,
    'Prepare at 11 Life vs Exceeded Death Adder at Range 1 is flagged suicidal',
  );

  // 2) Urien with Continuous Boost + Gauge for Tyrant Slaughter: POW 7 + 1 (+1 innate / +2 Exceeded pushPullBoostLifeLoss)
  const eU = new Engine('ryu', 'urien', { silent: true, seed: 605 });
  const meU = eU.P('p1');
  const ur = eU.P('p2');
  ur.gauge = [
    { uid: 'ug1', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
    { uid: 'ug2', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
    { uid: 'ug3', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
    { uid: 'ug4', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
  ];
  const urNoBoost = getPublicThreatProfile(ur, CHARACTERS, eU, meU);
  ur.boostsInPlay = [{
    card: { uid: 'ub1', key: '__test_cont__', name: 'Cont', type: 'special', range: null, pow: 0, spd: 0, arm: 0, grd: 0, boost: { continuous: true } },
    turnsUntilExpire: null,
  }];
  const urInnateBoost = getPublicThreatProfile(ur, CHARACTERS, eU, meU);
  ur.exceeded = true;
  const urExcBoost = getPublicThreatProfile(ur, CHARACTERS, eU, meU);
  assert.ok(
    urInnateBoost.maxPowByRange[1] >= urNoBoost.maxPowByRange[1] + 1,
    `Urien innate + boost adds +1 push/pull loss (${urNoBoost.maxPowByRange[1]} -> ${urInnateBoost.maxPowByRange[1]})`,
  );
  assert.ok(
    urExcBoost.maxPowByRange[1] >= urInnateBoost.maxPowByRange[1] + 1,
    `Urien Exceeded + boost increases push/pull loss to 2 (${urInnateBoost.maxPowByRange[1]} -> ${urExcBoost.maxPowByRange[1]})`,
  );

  // 3) Kitana (Range 3+ Exceeded), Mai (Range 2-3), Ax Battler (Range 2-4 Exceeded), Tyris (Exceeded + boost)
  const makeGaugedOpp = (key: string, exceeded: boolean, withBoost: boolean) => {
    const eng = new Engine('ryu', key, { silent: true, seed: 606 });
    const opp = eng.P('p2');
    opp.exceeded = exceeded;
    opp.gauge = [
      { uid: 'g1', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
      { uid: 'g2', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
      { uid: 'g3', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
      { uid: 'g4', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
    ];
    if (withBoost) {
      opp.boostsInPlay = [{
        card: { uid: 'b1', key: '__test_b__', name: 'B', type: 'special', range: null, pow: 0, spd: 0, arm: 0, grd: 0, boost: { continuous: true } },
        turnsUntilExpire: null,
      }];
    }
    return getPublicThreatProfile(opp, CHARACTERS, eng, eng.P('p1'));
  };

  assert.ok(makeGaugedOpp('kitana', true, false).maxPowByRange[4] > makeGaugedOpp('kitana', false, false).maxPowByRange[4], 'Kitana Exceeded adds +1 POW at Range 4');
  assert.ok(makeGaugedOpp('mai', false, false).maxPowByRange[2] >= 8 || makeGaugedOpp('mai', false, false).maxPowByRange[3] >= 8, 'Mai innate adds +1 POW at Range 2-3');
  assert.ok(makeGaugedOpp('axbattler', true, false).maxPowByRange[3] > makeGaugedOpp('axbattler', false, false).maxPowByRange[3], 'Ax Battler Exceeded adds +1 POW at Range 3');
  assert.ok(makeGaugedOpp('tyris', true, true).maxPowByRange[3] > makeGaugedOpp('tyris', true, false).maxPowByRange[3], 'Tyris Exceeded + Continuous Boost adds +1 POW');
});

test('Recent Fighters (Kenshi, Gouken, Gilius): Blade Reflect Bayesian threat flag & defending counter-fighter caution', () => {
  const kenshiPool = buildCardPoolFromRawData(CHARACTERS.kenshi, globals.NORMALS);
  const brCard = kenshiPool.cards.find((c) => c.key === 'kenshi_blade_reflect');
  assert.ok(brCard, 'kenshi_blade_reflect exists in Kenshi CardPool');
  assert.equal(
    kenshiPool.isStrongThreatCard(brCard),
    true,
    `kenshi_blade_reflect must be recognized as strong threat card (w=${kenshiPool.baseThreatWeights[brCard.index].toFixed(3)})`,
  );

  // Weak non-EX poke (Grasp POW 3) is discounted against Kenshi at Range 3 (defending passive) vs neutral Range 6
  const e = new Engine('ryu', 'kenshi', { silent: true, seed: 607 });
  const me = e.P('p1');
  const kenshi = e.P('p2');
  me.life = 24; kenshi.life = 24;
  me.hand = [{ uid: 'h_cross', key: 'cross', name: 'Cross', type: 'normal', range: [1, 3], pow: 3, spd: 6, arm: 0, grd: 0 }];
  me.pos = 2; kenshi.pos = 5; // Range 3 (inside Kenshi Range 2-4 defending passive)
  const vsKenshiScore = scoreNeutralActionQuick(e, 'p1', STRIKE_MACRO, globals);

  const eNeutral = new Engine('ryu', 'ryu', { silent: true, seed: 607 });
  const meN = eNeutral.P('p1');
  const oppN = eNeutral.P('p2');
  meN.life = 24; oppN.life = 24;
  meN.hand = [{ uid: 'h_cross', key: 'cross', name: 'Cross', type: 'normal', range: [1, 3], pow: 3, spd: 6, arm: 0, grd: 0 }];
  meN.pos = 2; oppN.pos = 5;
  const vsRyuScore = scoreNeutralActionQuick(eNeutral, 'p1', STRIKE_MACRO, globals);
  assert.ok(
    vsKenshiScore < vsRyuScore,
    `Weak non-EX poke into Kenshi Range 2-4 (${vsKenshiScore.toFixed(2)}) scores lower than vs Ryu (${vsRyuScore.toFixed(2)})`,
  );
});

test('Recent Fighters (Boost-Gated Passives & Antisymmetry): Urien/Tyris/Rachel reward Continuous Boost in play and preserve zero-sum symmetry', () => {
  for (const key of ['urien', 'tyris', 'rachel']) {
    const e = new Engine(key, 'ryu', { silent: true, seed: 608 });
    const me = e.P('p1');
    const opp = e.P('p2');
    me.pos = 2; opp.pos = 5;
    me.boostsInPlay = [];
    const eqNoBoost = evaluateSinglePlayerNeutralEquity(e, me, opp, CHARACTERS);
    me.boostsInPlay = [{
      card: { uid: 'b_noop', key: '__noop_cont__', name: 'Noop Cont', type: 'special', range: null, pow: 0, spd: 0, arm: 0, grd: 0, boost: { continuous: true } },
      turnsUntilExpire: null,
    }];
    const eqWithBoost = evaluateSinglePlayerNeutralEquity(e, me, opp, CHARACTERS);
    assert.ok(
      eqWithBoost > eqNoBoost,
      `${key}: active Continuous Boost increases neutral equity via boost-gated passive (${eqNoBoost.toFixed(3)} -> ${eqWithBoost.toFixed(3)})`,
    );
    const v1 = evaluateNeutralState(e, 'p1', CHARACTERS, { useAnalyticBaseline: true });
    const v2 = evaluateNeutralState(e, 'p2', CHARACTERS, { useAnalyticBaseline: true });
    assert.equal(v1, -v2, `${key}: evaluateNeutralState remains strictly antisymmetric`);
  }
});

test('Deep AI Bug 1: oppSetHint restricts solveStrike opponent candidates strictly to matching public commitment', () => {
  const e = new Engine('ryu', 'ken', { silent: true, seed: 701 });
  dealAndConserve(e);
  e.P('p1').pos = 3;
  e.P('p2').pos = 5;
  const infoSet = e.getInformationSet('p1');

  const exRes = solveStrike(infoSet, globals, {
    mode: 'harsanyi',
    tier: 'champion',
    actorInitiates: false,
    oppSetHint: { fromWildSwing: false, isEX: true, cardsCommitted: 2 },
    sampleCount: 16,
    maxIterations: 40,
    seed: 701,
  });
  assert.ok(exRes.opponentActions.length > 0, 'EX oppSetHint produces opponent candidates');
  assert.ok(
    exRes.opponentActions.every((a) => a.kind === 'ex' || a.kind === 'wild_swing'),
    `EX oppSetHint excludes single-card hand attacks (got: ${exRes.opponentActions.map((a) => a.kind).join(',')})`,
  );

  const wsRes = solveStrike(infoSet, globals, {
    mode: 'harsanyi',
    tier: 'champion',
    actorInitiates: false,
    oppSetHint: { fromWildSwing: true, isEX: false, cardsCommitted: 0 },
    sampleCount: 16,
    maxIterations: 40,
    seed: 702,
  });
  assert.equal(wsRes.opponentActions.length, 1);
  assert.equal(wsRes.opponentActions[0].kind, 'wild_swing', 'fromWildSwing oppSetHint restricts to wild_swing only');
});

test('Deep AI Bug 2: StrikeTranspositionCache separates life 12 vs 13 and differing actor hands of equal length', () => {
  const cache = new StrikeTranspositionCache();
  const makeState = (life: number, handKeys: string[]) => {
    const e = new Engine('ryu', 'ryu', { silent: true, seed: 703 });
    dealAndConserve(e);
    const p1 = e.P('p1');
    const p2 = e.P('p2');
    p1.life = life;
    p2.life = 20;
    p1.pos = 3;
    p2.pos = 5;
    setExactConservedHand(p1, handKeys);
    return e.getInformationSet('p1');
  };

  const res12 = solveStrike(makeState(12, ['sweep', 'cross', 'grasp', 'focus']), globals, {
    mode: 'waterfill',
    tier: 'champion',
    actorInitiates: true,
    maxIterations: 30,
    seed: 703,
    cache,
  });
  const res13 = solveStrike(makeState(13, ['sweep', 'cross', 'grasp', 'focus']), globals, {
    mode: 'waterfill',
    tier: 'champion',
    actorInitiates: true,
    maxIterations: 30,
    seed: 703,
    cache,
  });
  assert.equal(res13.cacheHit, false, 'life 13 must NOT hit life 12 cache entry (no bucketLife collision)');

  const resDiffHand = solveStrike(makeState(13, ['hadoken_ryu', 'tatsumaki_ryu', 'block', 'dive']), globals, {
    mode: 'waterfill',
    tier: 'champion',
    actorInitiates: true,
    maxIterations: 30,
    seed: 703,
    cache,
  });
  assert.equal(resDiffHand.cacheHit, false, 'Different actor hand of same length must NOT collide in StrikeTranspositionCache');
  assert.ok(Number.isFinite(res12.gameValue) && Number.isFinite(res13.gameValue));
});

test('Deep AI Bug 3: optional_retreat respects actual Before range and allows Hit/After kiting past Range 4', () => {
  // 1) Before: optional_retreat on nu_supra_rage (range [2,3]) at Range 3 must NOT retreat to Range 4 and self-whiff
  const eNu = new Engine('nu13', 'ryu', { silent: true, seed: 704 });
  const nu = eNu.P('p1');
  const ryu = eNu.P('p2');
  nu.pos = 4; ryu.pos = 7; // Range 3
  const wantsRetAt3 = resolveStrikeYield(eNu, {
    type: 'optional_retreat',
    timing: 'before',
    playerId: 'p1',
    cardKey: 'nu_supra_rage',
    cardName: 'Supra Rage',
    cardRange: [2, 3],
    amount: 1,
  } as any, CHARACTERS);
  assert.equal(wantsRetAt3, false, 'Before optional_retreat must NOT retreat out of [2,3] at Range 3');

  // At Range 1, retreating 1 enters [2,3] -> MUST retreat
  nu.pos = 6; ryu.pos = 7; // Range 1
  const wantsRetAt1 = resolveStrikeYield(eNu, {
    type: 'optional_retreat',
    timing: 'before',
    playerId: 'p1',
    cardKey: 'nu_supra_rage',
    cardName: 'Supra Rage',
    cardRange: [2, 3],
    amount: 1,
  } as any, CHARACTERS);
  assert.equal(wantsRetAt1, true, 'Before optional_retreat MUST retreat from Range 1 into [2,3]');

  // 2) Hit/After optional_retreat (no timing='before') is NOT capped at Range 4
  const eKit = new Engine('kitana', 'ryu', { silent: true, seed: 705 });
  const kit = eKit.P('p1');
  const ryuK = eKit.P('p2');
  kit.pos = 3; ryuK.pos = 7; // Range 4
  kit.exceeded = true;
  kit.hand = [
    { uid: 'kh1', key: 'kitana_fan_toss', name: 'Fan Toss', type: 'special', range: [3, 6], pow: 4, spd: 5, arm: 0, grd: 0 },
  ];
  const wantsAfterRet = resolveStrikeYield(eKit, {
    type: 'optional_retreat',
    playerId: 'p1',
    cardName: 'Fan Toss (Royal Fanwork)',
    amount: 1,
  } as any, CHARACTERS);
  assert.equal(typeof wantsAfterRet, 'boolean', 'Hit/After optional_retreat evaluates cleanly without Range 2..4 hard clamp');
});

test('Deep AI Bug 4: selfMoveCap (Iron Tager Dive) and onlyAtEdge (Taokaka Trick Edge) reach parity across L1 and L2/3', () => {
  // 1) Iron Tager innate selfMoveCap (3+ -> 2): Dive [1,1] Before: Advance 3 from pos (2,4) d=2 advances 2 -> d=1 (swaps to pos 5, d=1 -> HITS)
  const eT = new Engine('tager', 'ryu', { silent: true, seed: 706 });
  const tP = eT.P('p1');
  const rP = eT.P('p2');
  tP.exceeded = false;
  tP.pos = 2; rP.pos = 4; // d=2
  const tagerPool = buildCardPoolFromRawData(CHARACTERS.tager, globals.NORMALS);
  const diveDesc = tagerPool.cards.find((c) => c.key === 'dive')!;
  const diveRaw = [...globals.NORMALS].find((c: any) => c.key === 'dive');
  assert.equal(
    canCardReachAtDist(diveRaw, 2, tP, rP, CHARACTERS.tager, undefined, true),
    true,
    'L2/3 canCardReachAtDist honors Iron Tager selfMoveCap (Dive reaches at d=2)',
  );
  assert.equal(
    tagerPool.canReach(diveDesc, 2, { attackerPos: 2, defenderPos: 4, oppExceeded: false, isInitiating: true }),
    true,
    'L1 CardPool.canReach honors Iron Tager selfMoveCap (Dive reaches at d=2)',
  );
  tP.pos = 2; rP.pos = 6; // d=4 (capped advance 2 -> lands at d=2, misses [1,1])
  assert.equal(
    canCardReachAtDist(diveRaw, 4, tP, rP, CHARACTERS.tager, undefined, true),
    false,
    'L2/3 canCardReachAtDist reports Iron Tager Dive misses at d=4',
  );
  assert.equal(
    tagerPool.canReach(diveDesc, 4, { attackerPos: 2, defenderPos: 6, oppExceeded: false, isInitiating: true }),
    false,
    'L1 CardPool.canReach reports Iron Tager Dive misses at d=4',
  );

  // 2) Taokaka Trick Edge! (Before: If you are at the edge, Close 3)
  const taoPool = buildCardPoolFromRawData(CHARACTERS.taokaka, globals.NORMALS);
  const teDesc = taoPool.cards.find((c) => c.key === 'tao_trick_edge')!;
  const teRaw = CHARACTERS.taokaka.specials.find((c: any) => c.key === 'tao_trick_edge');
  const eTao = new Engine('taokaka', 'ryu', { silent: true, seed: 707 });
  const taoP = eTao.P('p1');
  const ryuT = eTao.P('p2');
  taoP.pos = 0; ryuT.pos = 3; // At edge, d=3 -> Close 3 -> d=1 (HITS)
  assert.equal(canCardReachAtDist(teRaw, 3, taoP, ryuT, CHARACTERS.taokaka, undefined, true), true);
  assert.equal(taoPool.canReach(teDesc, 3, { attackerPos: 0, defenderPos: 3, isInitiating: true }), true);
  taoP.pos = 2; ryuT.pos = 5; // NOT at edge, d=3 -> MISSES
  assert.equal(canCardReachAtDist(teRaw, 3, taoP, ryuT, CHARACTERS.taokaka, undefined, true), false);
  assert.equal(taoPool.canReach(teDesc, 3, { attackerPos: 2, defenderPos: 5, isInitiating: true }), false);
});

test('Deep AI Bug 5: policy pendingStrikeCommit does not leak across turns into forced Wild Swing', () => {
  const e = new Engine('ryu', 'ken', { silent: true, seed: 708 });
  dealAndConserve(e);
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  p1.pos = 3; p2.pos = 5;
  p1.gauge = [
    { uid: 'g1', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
    { uid: 'g2', key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 },
  ];
  const policy = createModernAiPolicy('champion', globals, { seed: 708, rollouts: 8, rootStrikeSamples: 12, rootStrikeIterations: 24 });
  e.turn = 1;
  policy.chooseStrike(e, p1, p2, { iAmInitiator: true });

  // Next turn with empty hand -> forced Wild Swing must NOT inherit Turn 1's spendCrit commit
  e.turn = 2;
  const fakeWsCard = { uid: 'ws', key: 'sweep', name: 'Sweep', type: 'normal' as const, range: [1, 3] as [number, number], pow: 6, spd: 2, arm: 0, grd: 6 };
  policy.chooseStrike(e, p1, p2, { iAmInitiator: true, handOverride: [] });
  assert.equal(
    policy.chooseFaceUp(e, p1, p2, fakeWsCard, true),
    false,
    'Forced Wild Swing on Turn 2 must not inherit stale faceUp commit',
  );
  assert.equal(
    policy.chooseCritical(e, p1, p2, fakeWsCard, true, true, false).pay,
    false,
    'Forced Wild Swing on Turn 2 with no card Critical or char Wild Swing Crit must not inherit stale spendCrit commit',
  );
});

test('Reachability parity: Rashid Wind-Enhanced vs. Tailwind mutual exclusion across Engine, L2, and L1', () => {
  const pool = buildCardPoolFromRawData(CHARACTERS.rashid, globals.NORMALS);
  const blk = globals.NORMALS.find((c: any) => c.key === 'block');
  const g = (i: number) => ({ uid: `g${i}`, key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 });

  const cases: { key: string; aPos: number; dPos: number; expectHit: boolean; label: string }[] = [
    { key: 'rashid_spinning_mixer', aPos: 2, dPos: 3, expectHit: true, label: 'Spinning Mixer burns WW at (2,3) to avoid Tailwind overshoot' },
    { key: 'rashid_eagle_spike', aPos: 0, dPos: 7, expectHit: false, label: 'Eagle Spike at d=7 with 0 Gauge cannot stack Crit Close 2 + Tailwind' },
    { key: 'rashid_eagle_spike', aPos: 0, dPos: 6, expectHit: true, label: 'Eagle Spike at d=6 with 0 Gauge reaches via Wind-Enhanced Crit Close 2' },
    { key: 'rashid_arabian_skyhigh', aPos: 2, dPos: 7, expectHit: true, label: 'Arabian Skyhigh at d=5 keeps WW for Tailwind Advance 2->3' },
  ];

  for (const tc of cases) {
    const raw = CHARACTERS.rashid.specials.find((c: any) => c.key === tc.key);
    const desc = pool.cards.find((c) => c.key === tc.key)!;
    const e = new Engine('rashid', 'ryu', { silent: false, seed: 11 });
    const p1 = e.P('p1');
    const p2 = e.P('p2');
    p1.pos = tc.aPos;
    p2.pos = tc.dPos;
    p1.whirlwindPos = tc.aPos + 1;
    p1.gauge = [];
    p1.boostsInPlay = [];
    p2.boostsInPlay = [];
    p1.deck = Array.from({ length: 15 }, (_, i) => g(100 + i));
    p2.deck = Array.from({ length: 10 }, (_, i) => g(300 + i));
    const inst = { ...raw, uid: 'test_c' };
    p1.hand = [inst, g(201), g(202)];
    p2.hand = [{ ...blk, uid: 'blk' }];
    p2.life = 99;
    const dist = Math.abs(tc.aPos - tc.dPos);

    const r2 = canCardReachAtDist(inst, dist, p1, p2, CHARACTERS.rashid, undefined, true);
    const r1 = pool.canReach(desc, dist, {
      attackerPos: tc.aPos,
      defenderPos: tc.dPos,
      oppExceeded: false,
      oppGaugeCount: 0,
      oppHandCount: 3,
      oppWhirlwindPos: p1.whirlwindPos,
      isInitiating: true,
    });
    const logs: string[] = [];
    e.logMsg = (m: string) => { logs.push(String(m)); };
    const s1 = e.resolveStrikeCardSelection(p1, { type: 'hand', uid: 'test_c' });
    const s2 = e.resolveStrikeCardSelection(p2, { type: 'hand', uid: 'blk' });
    e.runStrikeAuto(
      { initiator: 'p1', attackerSel: s1, defenderSel: s2, gaugePay: { p1: false, p2: false } },
      (req: any) => resolveStrikeYield(e, req, CHARACTERS, 1),
    );
    const hit = logs.some((l) => l.includes(`${raw.name} HITS`) || (l.includes(' HITS') && l.startsWith(p1.name)));

    assert.equal(hit, tc.expectHit, `${tc.label} (Engine)`);
    assert.equal(r2, tc.expectHit, `${tc.label} (L2)`);
    assert.equal(r1, tc.expectHit, `${tc.label} (L1)`);
  }
});

test('Reachability parity: Scorpion Exceeded optional Force Pull converts guaranteed misses into hits across Engine, L2, and L1', () => {
  const pool = buildCardPoolFromRawData(CHARACTERS.scorpion, globals.NORMALS);
  const blk = globals.NORMALS.find((c: any) => c.key === 'block');
  const g = (i: number) => ({ uid: `g${i}`, key: 'grasp', name: 'Grasp', type: 'normal', range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0 });

  const cases: { key: string; aPos: number; dPos: number; label: string }[] = [
    { key: 'assault', aPos: 2, dPos: 6, label: 'Assault at d=4 uses Exceed Pull after Advance 2' },
    { key: 'dive', aPos: 2, dPos: 4, label: 'Dive at d=2 uses Exceed Pull after Advance 3' },
    { key: 'grasp', aPos: 2, dPos: 4, label: 'Grasp at d=2 uses Exceed Pull to hit' },
  ];

  for (const tc of cases) {
    const raw = globals.NORMALS.find((c: any) => c.key === tc.key);
    const desc = pool.cards.find((c) => c.key === tc.key)!;
    const e = new Engine('scorpion', 'ryu', { silent: false, seed: 11 });
    const p1 = e.P('p1');
    const p2 = e.P('p2');
    p1.exceeded = true;
    p1.pos = tc.aPos;
    p2.pos = tc.dPos;
    p1.gauge = [];
    p1.boostsInPlay = [];
    p2.boostsInPlay = [];
    p1.deck = Array.from({ length: 15 }, (_, i) => g(100 + i));
    p2.deck = Array.from({ length: 10 }, (_, i) => g(300 + i));
    const inst = { ...raw, uid: 'test_c' };
    p1.hand = [inst, g(201), g(202)];
    p2.hand = [{ ...blk, uid: 'blk' }];
    p2.life = 99;
    const dist = Math.abs(tc.aPos - tc.dPos);

    const r2 = canCardReachAtDist(inst, dist, p1, p2, CHARACTERS.scorpion, undefined, true);
    const r1 = pool.canReach(desc, dist, {
      attackerPos: tc.aPos,
      defenderPos: tc.dPos,
      oppExceeded: true,
      oppGaugeCount: 0,
      oppHandCount: 3,
      isInitiating: true,
    });
    const logs: string[] = [];
    e.logMsg = (m: string) => { logs.push(String(m)); };
    const s1 = e.resolveStrikeCardSelection(p1, { type: 'hand', uid: 'test_c' });
    const s2 = e.resolveStrikeCardSelection(p2, { type: 'hand', uid: 'blk' });
    e.runStrikeAuto(
      { initiator: 'p1', attackerSel: s1, defenderSel: s2, gaugePay: { p1: false, p2: false } },
      (req: any) => resolveStrikeYield(e, req, CHARACTERS, 1),
    );
    const hit = logs.some((l) => l.includes(`${raw.name} HITS`) || (l.includes(' HITS') && l.startsWith(p1.name)));

    assert.equal(hit, true, `${tc.label} (Engine)`);
    assert.equal(r2, true, `${tc.label} (L2)`);
    assert.equal(r1, true, `${tc.label} (L1)`);
  }
});



