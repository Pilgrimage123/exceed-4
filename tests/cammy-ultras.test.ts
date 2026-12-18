import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import {
  canCardReachAtDist,
  computeAdvanceAsFarLanding,
  computeAdvanceAsFarPullDistance,
  getCardBeforeMoveAmount,
  isAdvanceAsFarAsPossible,
  isPullScalingAdvanceAsFarCard,
  scoreContinuousBoostCard,
} from '../src/ai/calibration/features.ts';
import { resolveStrikeYield } from '../src/ai/layer2/yield-policy.ts';
import { computeHandCardMrv, enumerateCanonicalNeutralMacros } from '../src/ai/layer3/force-pruner.ts';
import {
  evaluateSinglePlayerNeutralEquity,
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

test('Advance-as-far-as-possible helpers match real Engine across all 72 board states', () => {
  const { Engine, CHARACTERS } = loadHeadlessGlobals();
  const cammy = CHARACTERS.cammy;
  const gyro = cammy.specials.find((c: any) => c.key === 'gyro_drive_smasher');

  assert.equal(isAdvanceAsFarAsPossible(gyro), true);
  assert.equal(isPullScalingAdvanceAsFarCard(gyro), true);
  assert.equal(getCardBeforeMoveAmount(gyro), 9);

  for (let cPos = 0; cPos <= 8; cPos++) {
    for (let oPos = 0; oPos <= 8; oPos++) {
      if (cPos === oPos) continue;
      const eng = new Engine('cammy', 'ryu', { seed: 1 });
      const c = eng.P('p1');
      const o = eng.P('p2');
      c.pos = cPos;
      o.pos = oPos;
      const beforeSide = c.pos < o.pos;
      eng.advanceAsFarAsPossible(c, o);
      const afterSide = c.pos < o.pos;
      const engSwap = beforeSide !== afterSide;
      const engLandedPos = c.pos;
      const engLandedDist = Math.abs(c.pos - o.pos);
      const oBefore = o.pos;
      eng.pushToward(o, c, 8);
      const engPulled = Math.abs(o.pos - oBefore);

      const land = computeAdvanceAsFarLanding(cPos, oPos);
      assert.equal(land.landedPos, engLandedPos, `landedPos mismatch at c=${cPos}, o=${oPos}`);
      assert.equal(land.landedDist, engLandedDist, `landedDist mismatch at c=${cPos}, o=${oPos}`);
      assert.equal(land.sideSwapped, engSwap, `sideSwapped mismatch at c=${cPos}, o=${oPos}`);

      const pull = computeAdvanceAsFarPullDistance(cPos, oPos);
      assert.equal(pull.pulledPos, o.pos, `pulledPos mismatch at c=${cPos}, o=${oPos}`);
      assert.equal(pull.actualMoved, engPulled, `actualMoved mismatch at c=${cPos}, o=${oPos}`);
    }
  }
});

test('canCardReachAtDist reaches at Ranges 1..8 and checks exact post-Before range immunity', () => {
  const { Engine, CHARACTERS } = loadHeadlessGlobals();
  const cammy = CHARACTERS.cammy;
  const gyro = cammy.specials.find((c: any) => c.key === 'gyro_drive_smasher');

  for (let d = 1; d <= 8; d++) {
    const eng = new Engine('cammy', 'ryu', { seed: 1 });
    eng.P('p1').pos = 0;
    eng.P('p2').pos = d;
    assert.equal(
      canCardReachAtDist(gyro, d, eng.P('p1'), eng.P('p2'), cammy),
      true,
      `Gyro should reach at dist=${d}`,
    );
  }

  // c=0, o=4 -> advances past to 8, landing dist is 4 (NOT max(1, 4-4)=1)
  const engImm4 = new Engine('cammy', 'ryu', { seed: 1 });
  engImm4.P('p1').pos = 0;
  engImm4.P('p2').pos = 4;
  engImm4.P('p2').boostsInPlay = [{ card: { boost: { rangeImmuneRanges: [4] } } }];
  assert.equal(canCardReachAtDist(gyro, 4, engImm4.P('p1'), engImm4.P('p2'), cammy), false);

  engImm4.P('p2').boostsInPlay = [{ card: { boost: { rangeImmuneRanges: [1] } } }];
  assert.equal(canCardReachAtDist(gyro, 4, engImm4.P('p1'), engImm4.P('p2'), cammy), true);

  // c=0, o=8 -> stops at 7, landing dist is 1 (blocked by rangeImmuneRanges: [1])
  const engImm1 = new Engine('cammy', 'ryu', { seed: 1 });
  engImm1.P('p1').pos = 0;
  engImm1.P('p2').pos = 8;
  engImm1.P('p2').boostsInPlay = [{ card: { boost: { rangeImmuneRanges: [1] } } }];
  assert.equal(canCardReachAtDist(gyro, 8, engImm1.P('p1'), engImm1.P('p2'), cammy), false);
});

test('scoreContinuousBoostCard credits expireToGaugeAfterTurns', () => {
  const { CHARACTERS } = loadHeadlessGlobals();
  const cqc = CHARACTERS.cammy.specials.find((c: any) => c.key === 'cqc');
  // 0.15 (off-range rangeImmuneRanges) + 0.25 (expireToGaugeAfterTurns) = 0.40
  assert.equal(Number(scoreContinuousBoostCard(cqc, 3).toFixed(2)), 0.4);
  // 0.95 (at-range rangeImmuneRanges) + 0.25 (expireToGaugeAfterTurns) = 1.20
  assert.equal(Number(scoreContinuousBoostCard(cqc, 1).toFixed(2)), 1.2);
});

test('chooseModernMulliganKeys uses boost.force instead of nonexistent boost.forceCost', () => {
  const { CHARACTERS, NORMALS } = loadHeadlessGlobals();
  const cammy = CHARACTERS.cammy;
  const freeBoostCard = {
    ...NORMALS[0],
    uid: 'free_b',
    range: null,
    alwaysMiss: false,
    gaugeCost: 1,
    boost: { force: 0, continuous: false },
  };
  const paidBoostCard = {
    ...NORMALS[0],
    uid: 'paid_b',
    range: null,
    alwaysMiss: false,
    gaugeCost: 1,
    boost: { force: 1, continuous: false },
  };
  // freeBoostCard gets +0.35 (>= 0.15 -> kept), paidBoostCard gets +0 (< 0.15 -> mulliganed)
  const dropped = chooseModernMulliganKeys([freeBoostCard, paidBoostCard] as any, cammy, CHARACTERS.ryu);
  assert.deepEqual(dropped, ['paid_b']);
});

test('Gyro Boost and Strike stay valid at Ranges 3..6 and MRV preserves affordable Gyro at Range 6..8', () => {
  const { Engine, CHARACTERS, NORMALS } = loadHeadlessGlobals();
  const globals = { Engine, CHARACTERS, NORMALS };
  const cammy = CHARACTERS.cammy;
  const gyro = cammy.specials.find((c: any) => c.key === 'gyro_drive_smasher');

  for (let d = 1; d <= 6; d++) {
    const eB = new Engine('cammy', 'ryu', { seed: 1 });
    eB.P('p1').pos = 0;
    eB.P('p2').pos = d;
    eB.P('p1').hand = [{ ...gyro, uid: 'g1' }, { ...gyro, uid: 'g2' }, { ...NORMALS[1], uid: 'blk1' }];
    eB.P('p1').gauge = [{ ...NORMALS[0], uid: 'ga1' }, { ...NORMALS[2], uid: 'ga2' }];
    const macros = enumerateCanonicalNeutralMacros(eB, 'p1', globals);
    const gBoost = macros.find((m) => m.payload?.cardKey === 'gyro_drive_smasher');
    const sMacro = macros.find((m) => m.payload?.type === 'strike');
    assert.ok(sMacro, `strike macro should exist at dist=${d}`);
    assert.ok(gBoost, `gyro boost macro should exist at dist=${d}`);
    const gSc = scoreNeutralActionQuick(eB, 'p1', gBoost, globals);
    assert.ok(gSc > 0, `gyro boost score should be positive at dist=${d} (got ${gSc})`);
  }

  const eM = new Engine('cammy', 'ryu', { seed: 1 });
  const p = eM.P('p1');
  const o = eM.P('p2');
  p.pos = 0;
  o.pos = 7;
  p.gauge = [{ ...NORMALS[0], uid: 'ga1' }, { ...NORMALS[0], uid: 'ga2' }];
  p.hand = [{ ...gyro, uid: 'g1' }, { ...NORMALS[5], uid: 'grp' }];
  const hc = new Map<string, number>([['gyro_drive_smasher', 1], ['grasp', 1]]);
  const mrvCtx = {
    engine: eM,
    player: p,
    opp: o,
    targetDist: 7,
    handCounts: hc,
    gaugeCount: 2,
    exceedCost: 3,
    maxHandSize: 7,
    afterEndTurnDraw: false,
    lethalDanger: false,
    charDef: cammy,
  };
  const gyroMrv = computeHandCardMrv(p.hand[0], mrvCtx);
  assert.ok(gyroMrv > 2.4, `affordable Gyro MRV at dist=7 should remain high (got ${gyroMrv})`);
});

test('CQC grasp_move favors setting up Gyro pull geometry and Gyro rewards high-pull positions in neutral', () => {
  const { Engine, CHARACTERS, NORMALS } = loadHeadlessGlobals();
  const cammy = CHARACTERS.cammy;
  const gyro = cammy.specials.find((c: any) => c.key === 'gyro_drive_smasher');

  // CQC at c=4, o=3 with Gyro in hand: pushing opp to 0 gives 8-space pull vs pulling opp past to 5 gives 3-space pull
  const eCqc = new Engine('cammy', 'ryu', { seed: 1 });
  eCqc.P('p1').pos = 4;
  eCqc.P('p2').pos = 3;
  eCqc.P('p1').hand = [{ ...gyro, uid: 'g1' }];
  eCqc.P('p1').gauge = [{ ...NORMALS[0], uid: 'ga1' }, { ...NORMALS[1], uid: 'ga2' }];
  const ans = resolveStrikeYield(
    eCqc,
    { type: 'grasp_move', playerId: 'p1', min: 0, max: 8, forceDirection: null, cardKey: 'cqc', cardName: 'CQC' },
    CHARACTERS,
  ) as { direction: string; amount: number };
  assert.equal(ans.direction, 'retreat');
  assert.equal(ans.amount, 3);

  // Neutral leaf equity prefers opponent in corner (pull=8) over 1 off corner (pull=0) when holding affordable Gyro
  const eCorner = new Engine('cammy', 'ryu', { seed: 1 });
  eCorner.P('p1').pos = 3;
  eCorner.P('p2').pos = 0;
  eCorner.P('p1').hand = [{ ...gyro, uid: 'g1' }];
  eCorner.P('p1').gauge = [{ ...NORMALS[0], uid: 'ga1' }, { ...NORMALS[1], uid: 'ga2' }];

  const eOffCorner = new Engine('cammy', 'ryu', { seed: 1 });
  eOffCorner.P('p1').pos = 3;
  eOffCorner.P('p2').pos = 1;
  eOffCorner.P('p1').hand = [{ ...gyro, uid: 'g1' }];
  eOffCorner.P('p1').gauge = [{ ...NORMALS[0], uid: 'ga1' }, { ...NORMALS[1], uid: 'ga2' }];

  const eqCorner = evaluateSinglePlayerNeutralEquity(eCorner, eCorner.P('p1'), eCorner.P('p2'), CHARACTERS);
  const eqOffCorner = evaluateSinglePlayerNeutralEquity(eOffCorner, eOffCorner.P('p1'), eOffCorner.P('p2'), CHARACTERS);
  assert.ok(
    eqCorner > eqOffCorner + 0.9,
    `Cornered opp (pull=8) should score clearly above near-corner (pull=0): ${eqCorner} vs ${eqOffCorner}`,
  );

  // Lethal check on Gyro Drive Smasher grasp_move: pulls enough to KO
  const eLethal = new Engine('cammy', 'ryu', { seed: 1 });
  eLethal.P('p1').pos = 8;
  eLethal.P('p2').pos = 1;
  eLethal.P('p2').life = 7;
  const lethalAns = resolveStrikeYield(
    eLethal,
    { type: 'grasp_move', playerId: 'p1', min: 0, max: 8, forceDirection: 'advance', cardKey: 'gyro_drive_smasher', cardName: 'Gyro Drive Smasher' },
    CHARACTERS,
  ) as { direction: string; amount: number };
  assert.equal(lethalAns.direction, 'advance');
  assert.ok(lethalAns.amount >= 2);
});
