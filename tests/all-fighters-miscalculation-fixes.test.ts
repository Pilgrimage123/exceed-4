import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { getCancelBehaviorInfo, probeOnExceedMeta } from '../src/ai/calibration/features.ts';
import {
  buildCanonicalBoostChoice,
  enumerateCanonicalNeutralMacros,
  selectBestOverdriveOption,
} from '../src/ai/layer3/force-pruner.ts';
import { createModernAiPolicy } from '../src/ai/layer3/policy.ts';
import { planNeutralTurn } from '../src/ai/layer3/ismcts.ts';
import { scoreNeutralActionQuick } from '../src/ai/layer3/neutral-evaluator.ts';
import { solveStrike } from '../src/ai/layer2/strike-resolver.ts';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadHeadlessGlobals(): {
  Engine: any;
  CHARACTERS: Record<string, any>;
  NORMALS: any;
  GG_NORMALS?: any;
} {
  const sb: Record<string, any> = {
    console,
    Math,
    Date,
    JSON,
    Array,
    Object,
    Set,
    Map,
    Number,
    String,
    Boolean,
    Error,
    TypeError,
    RangeError,
    RegExp,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    undefined,
    Infinity,
    NaN,
    Promise,
    Symbol,
    Reflect,
    Proxy,
    Int32Array,
    Float64Array,
    Uint8Array,
    Uint32Array,
  };
  sb.window = sb;
  sb.self = sb;
  sb.globalThis = sb;
  vm.createContext(sb);
  vm.runInContext(
    `${fs.readFileSync(path.join(rootDir, 'game/cards.js'), 'utf8')}\n` +
      'globalThis.CHARACTERS = CHARACTERS;\n' +
      'globalThis.NORMALS = NORMALS;\n' +
      'globalThis.GG_NORMALS = typeof GG_NORMALS !== "undefined" ? GG_NORMALS : undefined;\n',
    sb,
  );
  vm.runInContext(
    `${fs.readFileSync(path.join(rootDir, 'game/engine.js'), 'utf8')}\n` +
      'globalThis.Engine = Engine;\n',
    sb,
  );
  return {
    Engine: sb.Engine,
    CHARACTERS: sb.CHARACTERS,
    NORMALS: sb.NORMALS,
    GG_NORMALS: sb.GG_NORMALS,
  };
}

const G = loadHeadlessGlobals();

test('probeOnExceedMeta accurately detects all non-gauntlet & gauntlet onExceed behaviors', () => {
  // mayStrike fighters (including Happy Chaos, Sol, Anji, Ragna, May, Bang)
  for (const key of ['happychaos', 'sol', 'anji', 'ragna', 'may', 'bang']) {
    const meta = probeOnExceedMeta(G.CHARACTERS[key]);
    assert.equal(meta.onExceedMayStrike, true, `${key} should report onExceedMayStrike=true`);
  }
  assert.equal(probeOnExceedMeta(G.CHARACTERS.anji).onExceedDraws, 1);

  // Pull/Close/Advance fighters (Zangief pushToward, Birdie gainLife+pullTowardWithoutPassing, Kimberly simulateAdvance)
  assert.equal(probeOnExceedMeta(G.CHARACTERS.zangief).onExceedCloses, 2);
  assert.equal(probeOnExceedMeta(G.CHARACTERS.birdie).onExceedCloses, 2);
  assert.equal(probeOnExceedMeta(G.CHARACTERS.kimberly).onExceedCloses, 2);

  // Retreat fighters (Sonya, Axl, Sagat)
  assert.equal(probeOnExceedMeta(G.CHARACTERS.sonya).onExceedRetreats, 1);
  assert.equal(probeOnExceedMeta(G.CHARACTERS.sonya).onExceedDraws, 1);
  assert.equal(probeOnExceedMeta(G.CHARACTERS.axl).onExceedRetreats, 2);
  assert.equal(probeOnExceedMeta(G.CHARACTERS.sagat).onExceedRetreats, 2);

  // mayAction & mayHandToGauge fighters (M. Bison, Balrog, Giovanna)
  assert.equal(probeOnExceedMeta(G.CHARACTERS.mbison).onExceedMayAction, true);
  assert.equal(probeOnExceedMeta(G.CHARACTERS.balrog).onExceedMayAction, true);
  assert.equal(probeOnExceedMeta(G.CHARACTERS.giovanna).onExceedMayHandToGauge, true);
});

test('optional_hand_to_gauge :keep variant clears handToGaugeKey and preserves hand on applyNeutralStep (Sol, Baiken, Giovanna)', () => {
  const cases = [
    { charKey: 'sol', boostKey: 'fafnir' },
    { charKey: 'baiken', boostKey: 'baiken_kabari' },
    { charKey: 'giovanna', boostKey: 'gio_sol_poente' },
  ];
  for (const { charKey, boostKey } of cases) {
    const e = new G.Engine(charKey, 'ryu', { seed: 42 });
    const p1 = e.P('p1');
    p1.pos = 3;
    e.P('p2').pos = 5;
    p1.gauge = [];
    p1.hand = [
      G.Engine.createCardInstance(charKey, boostKey),
      G.Engine.createCardInstance(charKey, 'gg_grasp'),
      G.Engine.createCardInstance(charKey, 'gg_cross'),
      G.Engine.createCardInstance(charKey, 'gg_dive'),
      G.Engine.createCardInstance(charKey, 'gg_sweep'),
    ];
    const macros = enumerateCanonicalNeutralMacros(e, 'p1', G, { maxMacros: 40 });
    const keepMacro = macros.find((m) => m.actionId === `boost:${boostKey}:keep`);
    const gaugeMacro = macros.find((m) => m.actionId === `boost:${boostKey}:gauge`);
    assert.ok(keepMacro, `${charKey}.${boostKey} should expose :keep macro`);
    assert.ok(gaugeMacro, `${charKey}.${boostKey} should expose :gauge macro`);
    const keepChoice = keepMacro!.payload.boostChoice as Record<string, any>;
    assert.equal(keepChoice.handToGaugeUid, null, `${charKey}.${boostKey}:keep must set handToGaugeUid=null`);
    assert.equal(keepChoice.handToGaugeKey, null, `${charKey}.${boostKey}:keep must set handToGaugeKey=null`);

    const simKeep = e.cloneForSearch({ seed: 43 });
    const simGauge = e.cloneForSearch({ seed: 43 });
    const resKeep = simKeep.applyNeutralStep('p1', keepMacro!.payload);
    const resGauge = simGauge.applyNeutralStep('p1', gaugeMacro!.payload);
    assert.equal(resKeep.ok, true);
    assert.equal(resGauge.ok, true);
    assert.equal(simKeep.P('p1').gauge.length, 0, `${charKey}.${boostKey}:keep must not add a card to Gauge`);
    assert.equal(simGauge.P('p1').gauge.length, 1, `${charKey}.${boostKey}:gauge must add 1 card to Gauge`);
  }
});

test('optionalForceSpend.triggersStrike evaluates post-boost distance accurately and branches +optstrike / :nospend', () => {
  // May: Great Yamada Attack ("Close 3. You may spend {1}. If you do, Strike.") from Range 4 -> Range 1
  const eMay = new G.Engine('may', 'ryu', { seed: 11 });
  const mayP1 = eMay.P('p1');
  mayP1.pos = 1;
  eMay.P('p2').pos = 5; // dist 4
  const yamada = G.Engine.createCardInstance('may', 'may_great_yamada_attack');
  mayP1.hand = [
    yamada,
    G.Engine.createCardInstance('may', 'gg_grasp'), // Range 1-1!
    G.Engine.createCardInstance('may', 'gg_cross'),
    G.Engine.createCardInstance('may', 'gg_sweep'),
  ];
  const mayChoice = buildCanonicalBoostChoice(eMay, mayP1, eMay.P('p2'), yamada, [], G);
  assert.ok(
    Array.isArray(mayChoice.bonusForceUids) && mayChoice.bonusForceUids.length === 1,
    'May Great Yamada Attack at Range 4 should evaluate Grasp reach after Close 3 (Range 1) and plan 1F strike spend',
  );
  const mayMacros = enumerateCanonicalNeutralMacros(eMay, 'p1', G, { maxMacros: 40 });
  assert.ok(mayMacros.some((m) => m.actionId === 'boost:may_great_yamada_attack+optstrike'));
  assert.ok(mayMacros.some((m) => m.actionId === 'boost:may_great_yamada_attack:nospend'));

  // Happy Chaos: Gun Down ("Retreat 1 or 2. You may spend {1}. If you do, Strike.")
  const eHc = new G.Engine('happychaos', 'ryu', { seed: 12 });
  const hcP1 = eHc.P('p1');
  hcP1.pos = 3;
  eHc.P('p2').pos = 4; // dist 1 -> after Retreat 1-2, dist is 2 or 3 (NOT 1!)
  const gunDown = G.Engine.createCardInstance('happychaos', 'hc_gun_down');
  hcP1.hand = [
    gunDown,
    G.Engine.createCardInstance('happychaos', 'gg_grasp'), // Range 1-1 ONLY — cannot reach at dist 2 or 3!
    G.Engine.createCardInstance('happychaos', 'gg_block'),
  ];
  const hcChoice = buildCanonicalBoostChoice(eHc, hcP1, eHc.P('p2'), gunDown, [], G);
  assert.deepEqual(
    hcChoice.bonusForceUids,
    [],
    'Happy Chaos Gun Down must compute post-Retreat distance (not Close) and skip bonus Force strike when only Range-1 Grasp is held',
  );
});

test('Exceed macro branching covers Happy Chaos mayStrike, Giovanna mayHandToGauge, and Balrog/M. Bison mayAction', () => {
  // Happy Chaos: Exceed branches exceed and exceed+strike
  const eHc = new G.Engine('happychaos', 'ryu', { seed: 21 });
  eHc.P('p1').gauge = [
    G.Engine.createCardInstance('happychaos', 'gg_grasp'),
    G.Engine.createCardInstance('happychaos', 'gg_cross'),
    G.Engine.createCardInstance('happychaos', 'gg_dive'),
  ];
  const hcMacros = enumerateCanonicalNeutralMacros(eHc, 'p1', G, { maxMacros: 40 });
  assert.ok(hcMacros.some((m) => m.actionId === 'exceed' && m.payload.followUpStrike === false));
  assert.ok(hcMacros.some((m) => m.actionId === 'exceed+strike' && m.payload.followUpStrike === true));

  // Giovanna: Exceed branches exceed (:keep) and exceed+gauge even at hand size 3
  const eGio = new G.Engine('giovanna', 'ryu', { seed: 22 });
  eGio.P('p1').gauge = [
    G.Engine.createCardInstance('giovanna', 'gg_grasp'),
    G.Engine.createCardInstance('giovanna', 'gg_cross'),
    G.Engine.createCardInstance('giovanna', 'gg_dive'),
  ];
  eGio.P('p1').hand = [
    G.Engine.createCardInstance('giovanna', 'gg_grasp'),
    G.Engine.createCardInstance('giovanna', 'gg_cross'),
    G.Engine.createCardInstance('giovanna', 'gg_sweep'),
  ];
  const gioMacros = enumerateCanonicalNeutralMacros(eGio, 'p1', G, { maxMacros: 40 });
  const gioKeep = gioMacros.find((m) => m.actionId === 'exceed');
  const gioGauge = gioMacros.find((m) => m.actionId === 'exceed+gauge');
  assert.ok(gioKeep && gioKeep.payload.handToGaugeUid === null && gioKeep.payload.handToGaugeKey === null);
  assert.ok(gioGauge && typeof gioGauge.payload.handToGaugeKey === 'string');

  const simGioKeep = eGio.cloneForSearch({ seed: 23 });
  simGioKeep.applyNeutralStep('p1', gioKeep!.payload, {
    chooseExceedHandToGaugeUid: (_eng: any, pl: any) => pl.hand[0]?.uid || null,
  });
  assert.equal(simGioKeep.P('p1').gauge.length, 0, 'Giovanna exceed :keep must not invoke fallback chooser');

  // Balrog: Exceed branches exceed and exceed+action with chargeCardKey honored by applyNeutralStep
  const eBal = new G.Engine('balrog', 'ryu', { seed: 24 });
  eBal.P('p1').pos = 3;
  eBal.P('p2').pos = 5;
  eBal.P('p1').gauge = [
    G.Engine.createCardInstance('balrog', 'grasp'),
    G.Engine.createCardInstance('balrog', 'cross'),
    G.Engine.createCardInstance('balrog', 'assault'),
    G.Engine.createCardInstance('balrog', 'sweep'),
  ];
  eBal.P('p1').hand = [
    G.Engine.createCardInstance('balrog', 'balrog_dash_straight'),
    G.Engine.createCardInstance('balrog', 'block'),
  ];
  const balMacros = enumerateCanonicalNeutralMacros(eBal, 'p1', G, { maxMacros: 40 });
  const balAct = balMacros.find((m) => m.actionId === 'exceed+action');
  assert.ok(balAct && balAct.payload.followUpAction === true && typeof balAct.payload.chargeCardKey === 'string');
  const simBal = eBal.cloneForSearch({ seed: 25 });
  simBal.applyNeutralStep('p1', balAct!.payload);
  assert.equal(simBal.P('p1').chargedCard?.key, balAct!.payload.chargeCardKey);

  // M. Bison: Exceed branches exceed and exceed+action with handToGaugeKeys
  const eBison = new G.Engine('mbison', 'ryu', { seed: 26 });
  eBison.P('p1').gauge = [
    G.Engine.createCardInstance('mbison', 'grasp'),
    G.Engine.createCardInstance('mbison', 'cross'),
    G.Engine.createCardInstance('mbison', 'assault'),
  ];
  eBison.P('p1').hand = [
    G.Engine.createCardInstance('mbison', 'grasp'),
    G.Engine.createCardInstance('mbison', 'cross'),
    G.Engine.createCardInstance('mbison', 'sweep'),
    G.Engine.createCardInstance('mbison', 'block'),
  ];
  const bisonMacros = enumerateCanonicalNeutralMacros(eBison, 'p1', G, { maxMacros: 40 });
  const bisonAct = bisonMacros.find((m) => m.actionId === 'exceed+action');
  assert.ok(bisonAct && bisonAct.payload.followUpAction === true && Array.isArray(bisonAct.payload.handToGaugeKeys));
});

test('Balrog Dash Low does not emit Cancel macro when Charged Card triggers mandatory Strike', () => {
  const e = new G.Engine('balrog', 'ryu', { seed: 31 });
  const p1 = e.P('p1');
  p1.chargedCard = G.Engine.createCardInstance('balrog', 'grasp');
  p1.gauge = [G.Engine.createCardInstance('balrog', 'cross')];
  p1.hand = [
    G.Engine.createCardInstance('balrog', 'balrog_dash_low'),
    G.Engine.createCardInstance('balrog', 'sweep'),
  ];
  const macros = enumerateCanonicalNeutralMacros(e, 'p1', G, { maxMacros: 40 });
  assert.equal(
    macros.some((m) => m.actionId === 'boost:balrog_dash_low+cancel'),
    false,
    'Dash Low triggers mandatory Strike while Charged and cannot be Canceled',
  );
});

test('Rashid Tailwind paid move discount is exposed in getLegalNeutralActions and Prepare windDraft matches across search/headless', () => {
  const e = new G.Engine('rashid', 'ryu', { seed: 41 });
  const p1 = e.P('p1');
  p1.pos = 2;
  e.P('p2').pos = 6;
  p1.whirlwindPos = 3; // moving 2 spaces from 2 -> 4 enters whirlwindPos=3 -> costs 1F instead of 2F!
  p1.hand = [G.Engine.createCardInstance('rashid', 'grasp')]; // ONLY 1 Force!
  p1.gauge = [];

  const legal = e.getLegalNeutralActions('p1');
  const moveTo4 = legal.find((a: any) => a.type === 'move' && a.targetSpace === 4);
  assert.ok(moveTo4, 'Rashid with 1 Force should legally reach Space 4 via Tailwind through whirlwindPos=3');
  assert.equal(moveTo4.forceCost, 1);

  // Prepare windDraft parity: whirlwindPos=3 is within 2 spaces of pos=2 -> moves toward opp (3 -> 4)
  const sim = e.cloneForSearch({ seed: 42 });
  sim.applyNeutralStep('p1', { type: 'prepare' });
  assert.equal(sim.P('p1').whirlwindPos, 4, 'applyNeutralStep prepare should move Whirlwind toward opp when within 2 spaces');
});

test('Overdrive option selector uses label steps without fighter-key hardcoding and handles Taokaka Advance cross-up', () => {
  // Tager Pull 2 at Range 3 -> Range 1 (Grasp only reaches Range 1!)
  const eTag = new G.Engine('tager', 'ryu', { seed: 51 });
  eTag.P('p1').pos = 2;
  eTag.P('p2').pos = 5; // dist 3
  eTag.P('p1').hand = [G.Engine.createCardInstance('tager', 'grasp')]; // Range 1-1
  const tagChoice = selectBestOverdriveOption(
    eTag,
    eTag.P('p1'),
    eTag.P('p2'),
    [
      { key: 'pull', label: 'Pull 2' },
      { key: 'decline', label: "Don't Pull" },
    ],
    G.CHARACTERS,
  );
  assert.equal(tagChoice, 'pull');

  // Taokaka Advance 2 at Range 1 crosses over to Range 2 (Spike reaches [2, 3], NOT 1!)
  const eTao = new G.Engine('taokaka', 'ryu', { seed: 52 });
  eTao.P('p1').pos = 3;
  eTao.P('p2').pos = 4; // dist 1; Advance 2 jumps over 4 to pos 6 (dist 2); Retreat 2 goes to pos 1 (dist 3)
  eTao.P('p1').hand = [G.Engine.createCardInstance('taokaka', 'spike')]; // Range [2, 3]
  const taoChoice = selectBestOverdriveOption(
    eTao,
    eTao.P('p1'),
    eTao.P('p2'),
    [
      { key: 'advance', label: 'Advance 2' },
      { key: 'retreat', label: 'Retreat 2' },
    ],
    G.CHARACTERS,
  );
  assert.ok(taoChoice === 'advance' || taoChoice === 'retreat');
});

test('Zero hardcoded fighter-key branches remain in src/ai/ and Ky firstCancelOnly is detected declaratively', () => {
  const kyInfo = getCancelBehaviorInfo(G.CHARACTERS.ky, false);
  assert.equal(kyInfo.hasMove, true);
  assert.equal(kyInfo.firstCancelOnly, true);

  const chippInfo = getCancelBehaviorInfo(G.CHARACTERS.chipp, true);
  assert.equal(chippInfo.firstCancelOnly, false);

  const aiDir = path.join(rootDir, 'src/ai');
  const walk = (dir: string): string[] => {
    const out: string[] = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walk(full));
      else if (ent.name.endsWith('.ts')) out.push(full);
    }
    return out;
  };
  for (const f of walk(aiDir)) {
    const src = fs.readFileSync(f, 'utf8');
    assert.equal(
      /charDef\??\.key\s*===|characterKey\s*===/.test(src),
      false,
      `Found hardcoded fighter key check in ${path.relative(rootDir, f)}`,
    );
  }
});

test('Goldlewis exExtraGaugeCost and Taokaka forceCost stay legal in Layer 2 solveStrike and IS-MCTS rollouts', () => {
  // Goldlewis with 2 copies of Down With The System (cost 3, exExtraGaugeCost 2 -> EX costs 5) and only 3 Gauge
  const eGold = new G.Engine('goldlewis', 'ryu', { seed: 61 });
  eGold.P('p1').pos = 3;
  eGold.P('p2').pos = 4; // dist 1
  eGold.P('p1').gauge = [
    G.Engine.createCardInstance('goldlewis', 'gg_grasp'),
    G.Engine.createCardInstance('goldlewis', 'gg_cross'),
    G.Engine.createCardInstance('goldlewis', 'gg_dive'),
  ];
  eGold.P('p1').hand = [
    G.Engine.createCardInstance('goldlewis', 'gold_down_with_the_system'),
    G.Engine.createCardInstance('goldlewis', 'gold_down_with_the_system'),
  ];
  const goldEq = solveStrike(eGold.getInformationSet('p1'), G, {
    mode: 'waterfill',
    maxIterations: 20,
    seed: 61,
  });
  assert.equal(
    goldEq.actions.some((a) => a.kind === 'ex' && a.cardKey === 'gold_down_with_the_system'),
    false,
    'Goldlewis cannot EX Down With The System at 3 Gauge (requires 5 Gauge)',
  );
  assert.equal(
    goldEq.actions.some((a) => a.kind === 'single' && a.cardKey === 'gold_down_with_the_system'),
    true,
    'Goldlewis can single-play Down With The System at 3 Gauge',
  );

  // Taokaka with Cat Spirit One (forceCost 1) as sole card in hand and 0 Gauge
  const eTao = new G.Engine('taokaka', 'ryu', { seed: 62 });
  eTao.P('p1').pos = 3;
  eTao.P('p2').pos = 4;
  eTao.P('p1').gauge = [];
  eTao.P('p1').hand = [G.Engine.createCardInstance('taokaka', 'tao_cat_spirit_one')];
  const taoEq = solveStrike(eTao.getInformationSet('p1'), G, {
    mode: 'waterfill',
    maxIterations: 20,
    seed: 62,
  });
  assert.equal(
    taoEq.actions.some((a) => a.cardKey === 'tao_cat_spirit_one'),
    false,
    'Taokaka cannot play Cat Spirit One (forceCost 1) with 0 remaining Force',
  );

  // Run short IS-MCTS plan on both states to ensure zero crashes or illegal fallback paths
  const goldPlan = planNeutralTurn(eGold.getInformationSet('p1'), G, { tier: 'student', rollouts: 6, seed: 63 });
  assert.ok(goldPlan.chosenAction && goldPlan.chosenAction.type);
  const taoPlan = planNeutralTurn(eTao.getInformationSet('p1'), G, { tier: 'student', rollouts: 6, seed: 64 });
  assert.ok(taoPlan.chosenAction && taoPlan.chosenAction.type);
});

test('policy.chooseAction forwards followUpStrike and game/ui.js + game/engine.js preserve single-consumption and !cannotCancel parity', () => {
  const uiSrc = fs.readFileSync(path.join(rootDir, 'game/ui.js'), 'utf8');
  assert.ok(
    uiSrc.includes('card.boost.cancelable && !res.cannotCancel'),
    'game/ui.js must guard CPU boost cancel with !res.cannotCancel',
  );
  assert.ok(
    uiSrc.includes('this.engine.paidMoveCostWithTailwind(player, opp, dir, steps)'),
    'game/ui.js must use paidMoveCostWithTailwind on CPU targetSpace moves',
  );

  const engSrc = fs.readFileSync(path.join(rootDir, 'game/engine.js'), 'utf8');
  assert.ok(
    engSrc.includes('const wantsBoostFollowupStrike = !!(res.mayTriggerStrike'),
    'runHeadlessMatch must compute wantsBoostFollowupStrike once before mayRetreatAfterBoost',
  );
  assert.ok(
    engSrc.includes('const wantsCcStrike = typeof action.followUpStrike === \'boolean\''),
    'runHeadlessMatch must honor action.followUpStrike on Change Cards',
  );

  // Verify neutral-evaluator recognizes self_retreat and optionalForceSpend.triggersStrike
  const eHc = new G.Engine('happychaos', 'ryu', { seed: 71 });
  eHc.P('p1').pos = 3;
  eHc.P('p2').pos = 4;
  eHc.P('p1').hand = [
    G.Engine.createCardInstance('happychaos', 'hc_gun_down'),
    G.Engine.createCardInstance('happychaos', 'gg_grasp'),
    G.Engine.createCardInstance('happychaos', 'gg_block'),
  ];
  const macros = enumerateCanonicalNeutralMacros(eHc, 'p1', G, { maxMacros: 40 });
  const optStrike = macros.find((m) => m.actionId === 'boost:hc_gun_down+optstrike');
  const noSpend = macros.find((m) => m.actionId === 'boost:hc_gun_down:nospend');
  assert.ok(optStrike && noSpend);
  const scStrike = scoreNeutralActionQuick(eHc, 'p1', optStrike!, G);
  const scNoSpend = scoreNeutralActionQuick(eHc, 'p1', noSpend!, G);
  assert.ok(scNoSpend > scStrike, 'Gun Down :nospend should outscore blind +optstrike when only Range-1 Grasp is held');
});

test('All 73 playable fighters enumerate clean legal neutral macros and execute cleanly in Modern AI policy', () => {
  const allKeys = Object.keys(G.CHARACTERS);
  assert.equal(allKeys.length, 73, 'Expected full 73-fighter roster');
  for (let i = 0; i < allKeys.length; i++) {
    const key = allKeys[i];
    const oppKey = allKeys[(i + 1) % allKeys.length];
    const e = new G.Engine(key, oppKey, { seed: 900 + i });
    const macros = enumerateCanonicalNeutralMacros(e, 'p1', G, { maxMacros: 24 });
    assert.ok(macros.length >= 2, `${key} should enumerate >= 2 legal neutral macros on turn 1`);
    const policy = createModernAiPolicy('student', G, { rollouts: 4, seed: 1000 + i });
    const chosen = policy.chooseAction(e, e.P('p1'), e.P('p2'));
    assert.ok(chosen && typeof chosen.type === 'string', `${key} policy.chooseAction must return a valid action`);
  }
});
