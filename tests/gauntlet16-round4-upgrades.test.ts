import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import {
  buildCardPoolFromRawData,
  computeOnlineOpponentProfile,
} from '../src/ai/layer1/index.ts';
import {
  StrikeTranspositionCache,
  evaluatePostStrikeState,
  evaluateSinglePlayerPotential,
  resolveStrikeYield,
  solveStrike,
} from '../src/ai/layer2/index.ts';
import {
  buildCanonicalBoostChoice,
  enumerateCanonicalNeutralMacros,
  estimateQuickBoostValue,
  evaluateNeutralState,
  isSuicidalNeutralAction,
  pickFastRolloutStrikeSelection,
  planNeutralTurn,
  scoreNeutralActionQuick,
  scoreOpponentBoostCounterplay,
} from '../src/ai/layer3/index.ts';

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

function makeSilentEngine(globals: ReturnType<typeof loadHeadlessGlobals>, p1Key: string, p2Key: string, seed = 42) {
  const rng = globals.Engine.createRng(seed);
  const eng = new globals.Engine(p1Key, p2Key, { seed, rng, silent: true });
  eng.draw(eng.P('p1'), 5);
  eng.draw(eng.P('p2'), 6);
  return eng;
}

function drawCardByKey(eng: any, pid: 'p1' | 'p2', key: string) {
  const p = eng.P(pid);
  for (const zone of [p.hand, p.deck, p.discard]) {
    const idx = zone.findIndex((c: any) => c && c.key === key);
    if (idx !== -1) return zone.splice(idx, 1)[0];
  }
  return null;
}

// ---------------------------------------------------------------------------
// 1. Combo-Turn Macros: boost+cancel followUp & maxMacros preservation
// ---------------------------------------------------------------------------
test('Combo macros: boost+cancel sets followUp and survives maxMacros=12 cap when unlocking strike', () => {
  const globals = loadHeadlessGlobals();
  const eng = makeSilentEngine(globals, 'millia', 'ino', 101);
  const p1 = eng.P('p1');
  const p2 = eng.P('p2');
  p1.pos = 1;
  p2.pos = 4; // Distance 3 -> out of Range 1-2 close normals
  const allCards = [...p1.hand, ...p1.deck, ...p1.discard];
  // GG normals like gg_assault (Advance 3) / gg_cross are cancelable: true
  const cancelAdv =
    allCards.find((c: any) => c?.boost?.cancelable && !c.boost.continuous && !c.boost.bonusAction) ||
    allCards.find((c: any) => c?.boost?.cancelable && !c.boost.bonusAction);
  assert.ok(cancelAdv, 'Expected Guilty Gear Millia to have cancelable boost');
  for (const z of [p1.hand, p1.deck, p1.discard]) {
    const i = z.indexOf(cancelAdv);
    if (i !== -1) { z.splice(i, 1); break; }
  }
  const grasp = drawCardByKey(eng, 'p1', 'gg_grasp') || drawCardByKey(eng, 'p1', 'grasp');
  const slash = drawCardByKey(eng, 'p1', 'gg_slash') || drawCardByKey(eng, 'p1', 'slash');
  const sweep = drawCardByKey(eng, 'p1', 'gg_sweep') || drawCardByKey(eng, 'p1', 'sweep');
  const focus = drawCardByKey(eng, 'p1', 'gg_focus') || drawCardByKey(eng, 'p1', 'focus');
  p1.hand = [cancelAdv, grasp, slash, sweep, focus].filter(Boolean);
  p1.gauge = p1.deck.splice(0, 4); // > exceedCost (3) so Cancel is legally considered

  const macros = enumerateCanonicalNeutralMacros(eng, 'p1', globals, {
    maxMacros: 12,
    includeCancelVariants: true,
  });
  const cancelMacro = macros.find((m) => m.payload.type === 'boost' && m.cancelPlan?.cancel);
  assert.ok(cancelMacro, 'Cancel combo macro must survive maxMacros=12 cap');
  assert.ok(
    cancelMacro!.cancelPlan!.followUp === 'strike' || cancelMacro!.cancelPlan!.followUp === 'exceed',
    `Expected cancelPlan.followUp populated, got ${cancelMacro!.cancelPlan!.followUp}`,
  );
});

// ---------------------------------------------------------------------------
// 2. Zangief Defense Stack Redundancy & High Ground Strike Urgency
// ---------------------------------------------------------------------------
test('Passive defense stacking: prunes duplicate stunImmune continuous boost and prefers Strike', () => {
  const globals = loadHeadlessGlobals();
  const eng = makeSilentEngine(globals, 'zangief', 'ragna', 202);
  const p1 = eng.P('p1');
  const p2 = eng.P('p2');
  p1.pos = 3;
  p2.pos = 4; // Distance 1

  const allZ = [...p1.hand, ...p1.deck];
  const stunBoosts = allZ.filter((c: any) => c?.boost?.continuous && c?.boost?.stunImmune && !c?.boost?.triggersStrike && !c?.boost?.bonusAction);
  assert.ok(stunBoosts.length >= 2, 'Expected Zangief to have >= 2 stunImmune continuous boosts');
  p1.boostsInPlay = [{ card: stunBoosts[0] }];
  const strikeAtk = drawCardByKey(eng, 'p1', 'grasp') || drawCardByKey(eng, 'p1', 'cross') || allZ.find((c: any) => c.type === 'normal' && !c.alwaysMiss);
  const extras = allZ.filter((c: any) => c !== stunBoosts[0] && c !== stunBoosts[1] && c !== strikeAtk).slice(0, 2);
  p1.hand = [stunBoosts[1], strikeAtk, ...extras].filter(Boolean);

  const macros = enumerateCanonicalNeutralMacros(eng, 'p1', globals, {
    maxMacros: 16,
    includeCancelVariants: false,
  });
  const dupStunBoost = macros.find(
    (m) => m.payload.type === 'boost' && m.cardKey === stunBoosts[1].key && !m.cancelPlan?.cancel,
  );
  assert.equal(dupStunBoost, undefined, 'Duplicate non-cancel stunImmune passive boost must be pruned when already active');

  const strikeMacro = { actionId: 'strike', label: 'Strike', payload: { type: 'strike' as const }, forceCost: 0, cancelPlan: null };
  const prepMacro = { actionId: 'prepare', label: 'Prepare', payload: { type: 'prepare' as const }, forceCost: 0, cancelPlan: null };
  const strikeScore = scoreNeutralActionQuick(eng, 'p1', strikeMacro, globals);
  const prepScore = scoreNeutralActionQuick(eng, 'p1', prepMacro, globals);
  assert.ok(strikeScore > prepScore + 0.5, `Expected Strike (${strikeScore.toFixed(2)}) >> Prepare (${prepScore.toFixed(2)}) with active buff`);
});

// ---------------------------------------------------------------------------
// 3. Overdrive Tempo Asymmetry + Strict Zero-Sum Antisymmetry
// ---------------------------------------------------------------------------
test('Overdrive clock urgency and strict IEEE-754 zero-sum antisymmetry', () => {
  const globals = loadHeadlessGlobals();
  const eng = makeSilentEngine(globals, 'platinum', 'zangief', 303);
  const p1 = eng.P('p1');
  const p2 = eng.P('p2');
  p1.pos = 3;
  p2.pos = 4; // Distance 1
  p1.exceeded = true;
  p1.overdrive = [p1.deck[0], p1.deck[1]];

  const v1 = evaluateNeutralState(eng, 'p1', globals.CHARACTERS);
  const v2 = evaluateNeutralState(eng, 'p2', globals.CHARACTERS);
  assert.ok(Math.abs(v1 + v2) < 1e-12, `Zero-sum violated during Overdrive: |${v1} + ${v2}| >= 1e-12`);

  const strikeAtk = p1.deck.concat(p1.hand).find((c: any) => !c.alwaysMiss && c.range && c.range[0] <= 1 && c.range[1] >= 1);
  if (strikeAtk) p1.hand.push(strikeAtk);

  const macrosP1 = enumerateCanonicalNeutralMacros(eng, 'p1', globals, { maxMacros: 16 });
  const p1Strike = macrosP1.find((m) => m.payload.type === 'strike');
  const p1Prep = macrosP1.find((m) => m.payload.type === 'prepare');
  assert.ok(p1Strike && p1Prep);
  assert.ok(
    scoreNeutralActionQuick(eng, 'p1', p1Strike!, globals) > scoreNeutralActionQuick(eng, 'p1', p1Prep!, globals) + 1.0,
    'Player with ticking Overdrive must strongly favor Striking over passive Prepare',
  );

  // Flip turn to p2 facing p1's active Overdrive: spacing away safely is rewarded
  eng.active = 'p2';
  const macrosP2 = enumerateCanonicalNeutralMacros(eng, 'p2', globals, { maxMacros: 16 });
  const p2Retreat = macrosP2.find((m) => m.payload.type === 'move' && typeof m.targetSpace === 'number' && Math.abs(m.targetSpace - p1.pos) >= 3);
  if (p2Retreat) {
    const retScore = scoreNeutralActionQuick(eng, 'p2', p2Retreat, globals);
    assert.ok(Number.isFinite(retScore), 'Retreat away from Overdrive must score cleanly');
  }
});

// ---------------------------------------------------------------------------
// 4. Optional Exceed Lethal Gauge Preservation & Season 5 Manual Reshuffle & Brick Escape
// ---------------------------------------------------------------------------
test('Lethal Ultra Gauge preservation vs Exceed, emergency Change Cards, and Season 5 Reshuffle', () => {
  const globals = loadHeadlessGlobals();
  const eng = makeSilentEngine(globals, 'ken', 'millia', 404);
  const p1 = eng.P('p1');
  const p2 = eng.P('p2');
  p1.pos = 3;
  p2.pos = 4; // Dist 1
  p2.life = 8;
  p1.exceeded = false;
  const ultra = p1.deck.concat(p1.hand).find((c: any) => c.type === 'ultra' && c.range && c.range[0] <= 1 && c.range[1] >= 1);
  assert.ok(ultra, 'Expected Ken to have Range-1 Ultra');
  const uCost = eng.effectiveCardGaugeCost ? eng.effectiveCardGaugeCost(p1, ultra) : (ultra.gaugeCost || 2);
  p1.hand = [ultra, p1.hand[0], p1.hand[1]];
  p1.gauge = p1.deck.splice(0, Math.max(uCost, eng.exceedCostFor(p1)));

  const macros = enumerateCanonicalNeutralMacros(eng, 'p1', globals, { maxMacros: 16 });
  const strikeM = macros.find((m) => m.payload.type === 'strike');
  const exceedM = macros.find((m) => m.payload.type === 'exceed');
  assert.ok(strikeM && exceedM);
  assert.ok(
    scoreNeutralActionQuick(eng, 'p1', strikeM!, globals) > scoreNeutralActionQuick(eng, 'p1', exceedM!, globals),
    'Lethal affordable Ultra must beat spending all Gauge to Exceed',
  );

  // Emergency Change Cards when completely out of range with 5 cards
  const engBrick = makeSilentEngine(globals, 'zangief', 'axl', 405);
  const b1 = engBrick.P('p1');
  const b2 = engBrick.P('p2');
  b1.pos = 0;
  b2.pos = 8; // Dist 8: Zangief has 0 attacks reaching Dist 8
  b1.hand = b1.deck.concat(b1.hand).filter((c: any) => !c.range || c.range[1] <= 3).slice(0, 5);
  const brickMacros = enumerateCanonicalNeutralMacros(engBrick, 'p1', globals, { maxMacros: 16 });
  const cc2 = brickMacros.find((m) => m.payload.type === 'changecards' && m.payload.count === 2);
  const prepBrick = brickMacros.find((m) => m.payload.type === 'prepare');
  if (cc2 && prepBrick) {
    assert.ok(
      scoreNeutralActionQuick(engBrick, 'p1', cc2, globals) > scoreNeutralActionQuick(engBrick, 'p1', prepBrick, globals),
      'Out-of-range bricked hand must prefer Change Cards cycling over empty Prepare',
    );
  }

  // Season 5 Manual Reshuffle timing (deck <= 6, discard >= 8, outside lethal range)
  const engS5 = makeSilentEngine(globals, 'platinum', 'zangief', 406);
  const s1 = engS5.P('p1');
  const s2 = engS5.P('p2');
  s1.pos = 0;
  s2.pos = 7; // Safe Dist 7
  s1.reshuffleUsed = false;
  s1.discard.push(...s1.deck.splice(0, Math.max(0, s1.deck.length - 4)));
  assert.ok(s1.deck.length <= 6 && s1.discard.length >= 8);
  const resScore = scoreNeutralActionQuick(
    engS5,
    'p1',
    { actionId: 'reshuffle', label: 'Reshuffle', payload: { type: 'reshuffle' }, forceCost: 0, cancelPlan: null },
    globals,
  );
  assert.ok(resScore > 0.5, `Expected positive Season 5 proactive Reshuffle score, got ${resScore.toFixed(2)}`);
});

// ---------------------------------------------------------------------------
// 5. Online Opponent Adaptation + InfoSet Isolation + Static Invariants
// ---------------------------------------------------------------------------
test('Online opponent adaptation respects sample threshold, lambda cap, and zero-leak InfoSet isolation', () => {
  const globals = loadHeadlessGlobals();
  const zPool = buildCardPoolFromRawData(globals.CHARACTERS.zangief, globals.NORMALS);

  // Under 3 strikes -> pure GTO (lambda = 0)
  const early = computeOnlineOpponentProfile(
    {
      tendencies: {
        initiateStrikes: 1,
        defendStrikes: 1,
        blockOnDefend: 1,
        closeStrikesTotal: 2,
        slowHeavyAtClose: 2,
        cardFreq: { block: 1 },
      },
      observations: [],
    },
    zPool,
  );
  assert.equal(early.recommendedLambda, 0);
  assert.equal(early.priorByKey, null);

  // Clear repeated close slow-heavy + defend block pattern (>= 4 strikes) -> bounded RNR lambda <= 0.22
  const adapted = computeOnlineOpponentProfile(
    {
      tendencies: {
        initiateStrikes: 2,
        defendStrikes: 3,
        blockOnDefend: 2,
        closeStrikesTotal: 4,
        slowHeavyAtClose: 3,
        fastPokeAtClose: 0,
        cardFreq: { block: 2, grasp: 2 },
      },
      observations: [
        { type: 'prepare' },
        { type: 'prepare' },
        { type: 'boost', canceled: false },
      ],
    },
    zPool,
  );
  assert.ok(adapted.recommendedLambda > 0 && adapted.recommendedLambda <= 0.22, `Lambda=${adapted.recommendedLambda}`);
  assert.ok(adapted.priorByKey && Object.keys(adapted.priorByKey).length === zPool.size);
  const vals = Object.values(adapted.priorByKey!);
  const minW = Math.min(...vals);
  const maxW = Math.max(...vals);
  assert.ok(maxW / minW <= 3.1, `Prior skew must remain bounded (ratio ${(maxW / minW).toFixed(2)})`);

  // InfoSet Isolation Proxy test with observations & tendencies populated
  const eng = makeSilentEngine(globals, 'platinum', 'ino', 505);
  const p2 = eng.P('p2');
  p2.tendencies = {
    totalTurns: 6,
    initiateStrikes: 2,
    defendStrikes: 2,
    exStrikes: 0,
    wildSwingDefends: 0,
    crossAtClose: 0,
    blockOnDefend: 2,
    slowHeavyAtClose: 0,
    fastPokeAtClose: 3,
    closeStrikesTotal: 3,
    cardFreq: { assault: 2, block: 2 },
  };
  const info = eng.getInformationSet('p1');
  const trapArrayElements = (arr: any[], zoneName: string) =>
    new Proxy(arr, {
      get(target, prop) {
        if (prop === 'length') return target.length;
        throw new Error(`ADR-0004 VIOLATION: Accessed hidden opponent ${zoneName}.${String(prop)}!`);
      },
    });
  const proxiedP2 = new Proxy(eng.P('p2'), {
    get(target, prop, receiver) {
      if (prop === 'hand') return trapArrayElements(target.hand, 'hand');
      if (prop === 'deck') return trapArrayElements(target.deck, 'deck');
      return Reflect.get(target, prop, receiver);
    },
  });
  const proxiedEng = new Proxy(eng, {
    get(target, prop, receiver) {
      if (prop === 'P') return (id: 'p1' | 'p2') => (id === 'p2' ? proxiedP2 : target.P(id));
      return Reflect.get(target, prop, receiver);
    },
  });

  const vSym1 = evaluateNeutralState(eng, 'p1', globals.CHARACTERS);
  const vSym2 = evaluateNeutralState(eng, 'p2', globals.CHARACTERS);
  assert.ok(Math.abs(vSym1 + vSym2) < 1e-12);

  const macros = enumerateCanonicalNeutralMacros(proxiedEng as any, 'p1', globals, { maxMacros: 12 });
  assert.ok(macros.length > 0);
  const q0 = scoreNeutralActionQuick(proxiedEng as any, 'p1', macros[0], globals);
  assert.ok(Number.isFinite(q0));

  const plan = planNeutralTurn(info, globals, {
    tier: 'champion',
    rollouts: 8,
    seed: 505,
    cache: new StrikeTranspositionCache(),
  });
  assert.ok(plan.chosenAction && plan.chosenAction.type);

  // Confirm no characterKey hardcoding introduced across src/ai
  const aiDir = path.join(rootDir, 'src/ai');
  const forbidden = /characterKey\s*===?\s*['"][a-z0-9_]+['"]/i;
  const walk = (dir: string) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name.endsWith('.ts')) {
        const src = fs.readFileSync(full, 'utf8');
        assert.equal(forbidden.test(src), false, `Hardcoded characterKey in ${path.relative(rootDir, full)}`);
      }
    }
  };
  walk(aiDir);
});

// ---------------------------------------------------------------------------
// 6. Stage 2 Outlier AI Root-Cause Regression Tests (2026-12-31)
// ---------------------------------------------------------------------------
test('Hostile foreign debuff (faust_snip_snip_snip) penalizes Strike and does not fill victim boost cap', () => {
  const globals = loadHeadlessGlobals();
  const eng = makeSilentEngine(globals, 'platinum', 'faust', 601);
  const p1 = eng.P('p1');
  const p2 = eng.P('p2');
  p1.pos = 3;
  p2.pos = 4; // Distance 1

  const snip = [...p2.hand, ...p2.deck, ...p2.discard].find((c: any) => c.key === 'faust_snip_snip_snip');
  assert.ok(snip, 'Expected faust_snip_snip_snip');
  const strikeMacro = { actionId: 'strike', label: 'Strike', payload: { type: 'strike' as const }, forceCost: 0, cancelPlan: null };

  // Clean state baseline
  p1.boostsInPlay = [];
  p2.boostsInPlay = [];
  const cleanStrike = scoreNeutralActionQuick(eng, 'p1', strikeMacro, globals);

  // Attach foreign debuff (-6 GRD) to victim p1
  p1.boostsInPlay = [{ card: snip, ownerId: 'p2' }];
  const debuffedStrike = scoreNeutralActionQuick(eng, 'p1', strikeMacro, globals);
  assert.ok(
    debuffedStrike < cleanStrike - 0.3,
    `Hostile foreign debuff must penalize Strike (clean=${cleanStrike.toFixed(2)}, debuffed=${debuffedStrike.toFixed(2)})`,
  );

  // Confirm victim's own Continuous Boost is NOT pruned by isRedundantPassiveCont (1 foreign debuff = 0 helpful own boosts)
  // AND NOT pruned by isAtPassiveBoostCap (1 foreign debuff + 1 own boost = 1 helpful own boost < cap of 2)
  const engCap = makeSilentEngine(globals, 'zangief', 'faust', 602);
  const z1 = engCap.P('p1');
  const z2 = engCap.P('p2');
  z1.pos = 3;
  z2.pos = 4;
  const zPassive = [...z1.hand, ...z1.deck].filter(
    (c: any) => c?.boost?.continuous && c.boost.targetPlayer !== 'opponent' && !c.boost.triggersStrike && !c.boost.bonusAction && !c.boost.stunImmune && (c.boost.force || 0) === 0,
  );
  const zActive = [...z1.hand, ...z1.deck].filter(
    (c: any) => c?.boost?.continuous && c.boost.targetPlayer !== 'opponent' && !c.boost.triggersStrike && !c.boost.bonusAction && (c.boost.force || 0) === 0 && (c.boost.nowDraw > 0 || c.boost.resolve),
  );
  assert.ok(zPassive.length >= 1, 'Expected Zangief passive continuous boost');
  z1.boostsInPlay = [{ card: snip, ownerId: 'p2' }];
  z1.hand = [zPassive[0], ...z1.deck.filter((c: any) => c.type === 'normal' && !c.alwaysMiss && c !== zPassive[0]).slice(0, 3)];
  const zMacros1 = enumerateCanonicalNeutralMacros(engCap, 'p1', globals, { maxMacros: 20 });
  assert.ok(
    zMacros1.find((m) => m.payload.type === 'boost' && m.cardKey === zPassive[0].key),
    'Foreign debuff alone must not trigger isRedundantPassiveCont on victim own boost',
  );
  if (zActive.length >= 1) {
    const pickAct = zActive.find((c: any) => c !== zPassive[0]) || zActive[0];
    z1.boostsInPlay = [{ card: snip, ownerId: 'p2' }, { card: zPassive[0], ownerId: 'p1' }];
    z1.hand = [pickAct, ...z1.deck.filter((c: any) => c.type === 'normal' && !c.alwaysMiss && c !== pickAct).slice(0, 3)];
    const zMacros2 = enumerateCanonicalNeutralMacros(engCap, 'p1', globals, { maxMacros: 20 });
    assert.ok(
      zMacros2.find((m) => m.payload.type === 'boost' && m.cardKey === pickAct.key),
      'Foreign debuff + 1 own boost must not trigger passive boost cap of 2 on active continuous boost',
    );
  }

  // Zero-sum antisymmetry with foreign debuff + faust_love active
  const love = [...p2.hand, ...p2.deck, ...p2.discard].find((c: any) => c.key === 'faust_love');
  assert.ok(love);
  p2.boostsInPlay = [{ card: love, ownerId: 'p2' }];
  const v1 = evaluateNeutralState(eng, 'p1', globals.CHARACTERS);
  const v2 = evaluateNeutralState(eng, 'p2', globals.CHARACTERS);
  assert.ok(Math.abs(v1 + v2) < 1e-12, `Zero-sum violated with foreign debuff: |${v1} + ${v2}| >= 1e-12`);
});

test('Opponent boost counterplay deters b.statMods / b.onHit and discard_opp_boost values stripping faust_love', () => {
  const globals = loadHeadlessGlobals();
  const engF = makeSilentEngine(globals, 'platinum', 'faust', 603);
  const fOpp = engF.P('p2');
  const love = [...fOpp.hand, ...fOpp.deck].find((c: any) => c.key === 'faust_love');
  assert.ok(love);
  fOpp.boostsInPlay = [{ card: love, ownerId: 'p2' }];
  const penLove = scoreOpponentBoostCounterplay(fOpp, 2, true, globals.CHARACTERS.faust);
  assert.ok(penLove <= -0.7, `Expected strong deterrent vs faust_love statMods, got ${penLove.toFixed(2)}`);

  const engM = makeSilentEngine(globals, 'axl', 'may', 604);
  const mOpp = engM.P('p2');
  const totsu = [...mOpp.hand, ...mOpp.deck].find((c: any) => c.key === 'may_totsugeki');
  assert.ok(totsu);
  mOpp.boostsInPlay = [{ card: totsu, ownerId: 'p2' }];
  const penTotsu = scoreOpponentBoostCounterplay(mOpp, 1, true, globals.CHARACTERS.may);
  assert.ok(penTotsu <= -0.5, `Expected strong deterrent vs may_totsugeki statMods, got ${penTotsu.toFixed(2)}`);

  const engB = makeSilentEngine(globals, 'akuma', 'bang', 605);
  const bOpp = engB.P('p2');
  const vtk = [...bOpp.hand, ...bOpp.deck].find((c: any) => c.key === 'bang_void_tempest_kick');
  assert.ok(vtk);
  bOpp.boostsInPlay = [{ card: vtk, ownerId: 'p2' }];
  const penVtk = scoreOpponentBoostCounterplay(bOpp, 1, true, globals.CHARACTERS.bang);
  assert.ok(penVtk <= -0.3, `Expected deterrent vs bang_void_tempest_kick onHit Advantage, got ${penVtk.toFixed(2)}`);

  // discard_opp_boost against faust_love scores strongly positive with healthy hand
  const discMacro = {
    actionId: 'discard_opp_boost:faust_love',
    label: 'Discard Love (2F)',
    payload: { type: 'discard_opp_boost' as const, cardKey: 'faust_love', boostUid: love.uid },
    forceCost: 2,
    cancelPlan: null,
  };
  const discScore = scoreNeutralActionQuick(engF, 'p1', discMacro, globals);
  assert.ok(discScore >= 1.5, `Expected discard_opp_boost vs faust_love >= 1.5, got ${discScore.toFixed(2)}`);
});

test('Platinum Cycle-2 reveal declines to avoid self-mill while Cycle-1 early reveals', () => {
  const globals = loadHeadlessGlobals();
  const eng = makeSilentEngine(globals, 'platinum', 'zangief', 606);
  const p1 = eng.P('p1');
  p1.pos = 2;
  eng.P('p2').pos = 4;
  p1.boostsInPlay = [];
  p1.knownDeckTop = [];

  // Cycle 2 with 7 cards left in deck (most with continuous boosts) -> must decline (null)
  p1.reshuffleUsed = true;
  p1.deck = p1.deck.slice(0, 7);
  const reqC2 = {
    type: 'named_choice_effect' as const,
    kind: 'named_choice_effect' as const,
    playerId: 'p1' as const,
    allowDecline: true,
    options: [{ key: 'reveal', label: 'Reveal top card' }],
  };
  const pickC2 = resolveStrikeYield(eng, reqC2, globals.CHARACTERS);
  assert.equal(pickC2, null, `Platinum must decline Cycle-2 reveal at deck=7, got ${String(pickC2)}`);

  // Cycle 1 with 16 cards left and 0 boosts in play -> reveals
  p1.reshuffleUsed = false;
  while (p1.deck.length < 16 && p1.discard.length > 0) p1.deck.push(p1.discard.pop());
  if (p1.deck.length < 16) {
    const extra = [...globals.NORMALS, ...globals.CHARACTERS.platinum.specials].slice(0, 16 - p1.deck.length);
    p1.deck.push(...extra.map((c: any, idx: number) => ({ ...c, uid: `pad_${idx}` })));
  }
  const pickC1 = resolveStrikeYield(eng, reqC2, globals.CHARACTERS);
  assert.equal(pickC1, 'reveal', `Platinum should still reveal early in Cycle 1 with 0 boosts, got ${String(pickC1)}`);
});

test('Cycle-2 Draw-2 Boost suicidal guard, life_for_draw hand cap, high-exceedCost readiness, and zoner disengage', () => {
  const globals = loadHeadlessGlobals();

  // 1. Cycle-2 Draw-2 boost at deck <= 2 is suicidal
  const engMill = makeSilentEngine(globals, 'faust', 'ragna', 607);
  const fm = engMill.P('p1');
  const mix = [...fm.hand, ...fm.deck].find((c: any) => c.key === 'faust_mix_mix_mix');
  assert.ok(mix);
  fm.hand = [mix];
  fm.reshuffleUsed = true;
  fm.deck = fm.deck.slice(0, 2);
  const millMacro = {
    actionId: `boost:${mix.key}`,
    label: 'Mix Mix Mix',
    cardKey: mix.key,
    payload: { type: 'boost' as const, uid: mix.uid, cardKey: mix.key },
    forceCost: 0,
    cancelPlan: null,
  };
  assert.equal(isSuicidalNeutralAction(engMill, 'p1', millMacro, globals), true, 'Cycle-2 Draw-2 boost at deck=2 must be flagged suicidal');

  // 2. life_for_draw caps at 0 when hand already holds 6 cards (5 post-boost)
  const engAk = makeSilentEngine(globals, 'akuma', 'bang', 608);
  const ak = engAk.P('p1');
  const goh = [...ak.hand, ...ak.deck].find((c: any) => c.key === 'gohadoken');
  assert.ok(goh);
  const fillers = ak.deck.filter((c: any) => c.uid !== goh.uid).slice(0, 5);
  ak.hand = [goh, ...fillers];
  ak.life = 30;
  const choice6 = buildCanonicalBoostChoice(engAk, ak, engAk.P('p2'), goh, [], globals);
  assert.equal(choice6.lifeSpendForDraw, 0, `life_for_draw must spend 0 when holding 6 cards, got ${choice6.lifeSpendForDraw}`);

  // 3. High-exceedCost (Tager 5G, Ragna 4G) gets positive exceedReadiness at 2 Gauge
  const engTg = makeSilentEngine(globals, 'tager', 'hakumen', 609);
  const tg = engTg.P('p1');
  tg.exceeded = false;
  tg.gauge = [];
  const phi0 = evaluateSinglePlayerPotential(engTg, tg, engTg.P('p2'), 'p1', globals.CHARACTERS);
  const moved2 = tg.deck.slice(0, 2);
  tg.gauge = moved2;
  const phi2KeepDeck = evaluateSinglePlayerPotential(engTg, tg, engTg.P('p2'), 'p1', globals.CHARACTERS);
  // 2 * wGauge (1.10) + exceedReadiness (0.85 * 0.58 * 2/5 = 0.197) > 1.25 when deckLen held constant
  assert.ok(phi2KeepDeck - phi0 > 1.25, `Expected strong 2G pre-Exceed credit for 5G Tager (delta=${(phi2KeepDeck - phi0).toFixed(2)})`);
  tg.deck.splice(0, 2);

  // 4. Tager -SPD boost penalized against Hakumen (Ignore Armor)
  const spark = [...tg.hand, ...tg.deck].find((c: any) => c.key === 'tager_spark_bolt');
  assert.ok(spark);
  const vVsHakumen = estimateQuickBoostValue(spark, tg, engTg.P('p2'), 2, engTg, globals.CHARACTERS.tager, globals.CHARACTERS.hakumen);
  const vVsNoIA = estimateQuickBoostValue(spark, tg, { ...engTg.P('p2'), characterKey: 'akuma' }, 2, engTg, globals.CHARACTERS.tager, { specials: [], ultras: [] });
  assert.ok(vVsHakumen < vVsNoIA - 0.3, `Expected -SPD armor boost penalized vs Ignore Armor (${vVsHakumen.toFixed(2)} vs ${vVsNoIA.toFixed(2)})`);

  // 5. Zoner disengage rewards Range-1 retreat for Guile ([2, 5])
  const engG = makeSilentEngine(globals, 'guile', 'baiken', 610);
  const g1 = engG.P('p1');
  const b2 = engG.P('p2');
  g1.pos = 3;
  b2.pos = 4; // Dist 1
  const sonic = [...g1.hand, ...g1.deck].find((c: any) => c.key === 'sonic_boom');
  const grasp = [...g1.hand, ...g1.deck].find((c: any) => c.key === 'grasp');
  const extras = g1.deck.filter((c: any) => c !== sonic && c !== grasp).slice(0, 2);
  g1.hand = [sonic, grasp, ...extras].filter(Boolean);
  const retMove = { actionId: 'move:1', label: 'Retreat 2', payload: { type: 'move' as const, targetSpace: 1, direction: 'retreat' as const, steps: 2 }, forceCost: 2, targetSpace: 1, cancelPlan: null };
  const retScore = scoreNeutralActionQuick(engG, 'p1', retMove, globals);
  assert.ok(Number.isFinite(retScore), 'Guile Range-1 retreat should score cleanly');
});

// ---------------------------------------------------------------------------
// 7. Iron Tager Forensic Fixes & Strategy-Guide Regression Tests (2026-12-31)
// ---------------------------------------------------------------------------
test('Tager Exceed equity strictly beats holding 5G unspent in Phi_post and V_leaf with exact antisymmetry', () => {
  const globals = loadHeadlessGlobals();
  const engPre = makeSilentEngine(globals, 'tager', 'ramlethal', 701);
  const p1Pre = engPre.P('p1');
  const p2Pre = engPre.P('p2');
  p1Pre.pos = 3;
  p2Pre.pos = 4;
  p1Pre.life = 22;
  p2Pre.life = 13;
  p1Pre.exceeded = false;
  p1Pre.overdrive = [];
  const gauge5 = p1Pre.deck.splice(0, 5);
  p1Pre.gauge = gauge5;

  const phiPre1 = evaluatePostStrikeState(engPre, 'p1', 'p2', globals.CHARACTERS);
  const phiPre2 = evaluatePostStrikeState(engPre, 'p2', 'p2', globals.CHARACTERS);
  assert.ok(Math.abs(phiPre1 + phiPre2) < 1e-12, `Phi_post pre-Exceed antisymmetry violated: ${phiPre1} + ${phiPre2}`);
  const vPre1 = evaluateNeutralState(engPre, 'p1', globals.CHARACTERS);
  const vPre2 = evaluateNeutralState(engPre, 'p2', globals.CHARACTERS);
  assert.ok(Math.abs(vPre1 + vPre2) < 1e-12, `V_leaf pre-Exceed antisymmetry violated: ${vPre1} + ${vPre2}`);

  const engExc = makeSilentEngine(globals, 'tager', 'ramlethal', 701);
  const p1Exc = engExc.P('p1');
  const p2Exc = engExc.P('p2');
  p1Exc.pos = 3;
  p2Exc.pos = 4;
  p1Exc.life = 22;
  p2Exc.life = 13;
  p1Exc.exceeded = true;
  p1Exc.overdrive = p1Exc.deck.splice(0, 5);
  p1Exc.gauge = [];

  const phiExc1 = evaluatePostStrikeState(engExc, 'p1', 'p2', globals.CHARACTERS);
  const phiExc2 = evaluatePostStrikeState(engExc, 'p2', 'p2', globals.CHARACTERS);
  assert.ok(Math.abs(phiExc1 + phiExc2) < 1e-12, `Phi_post Exceeded antisymmetry violated: ${phiExc1} + ${phiExc2}`);
  const vExc1 = evaluateNeutralState(engExc, 'p1', globals.CHARACTERS);
  const vExc2 = evaluateNeutralState(engExc, 'p2', globals.CHARACTERS);
  assert.ok(Math.abs(vExc1 + vExc2) < 1e-12, `V_leaf Exceeded antisymmetry violated: ${vExc1} + ${vExc2}`);

  assert.ok(
    phiExc1 > phiPre1,
    `Exceeded Tager (G=0, OD=5) must strictly beat pre-Exceed (G=5) in Phi_post (${phiExc1.toFixed(3)} vs ${phiPre1.toFixed(3)})`,
  );
  assert.ok(
    vExc1 > vPre1,
    `Exceeded Tager (G=0, OD=5) must strictly beat pre-Exceed (G=5) in V_leaf (${vExc1.toFixed(4)} vs ${vPre1.toFixed(4)})`,
  );
});

test('Tager pull setTimeOption prunes self-whiffing dive+o at d=2 and retains atomic_collider+o at d=4', () => {
  const globals = loadHeadlessGlobals();

  // At d=2 with dive (Advance 3 capped to 2), pulling 2 moves opp to d=1 -> dive jumps past to d=2 and whiffs!
  const engDive = makeSilentEngine(globals, 'tager', 'hakumen', 702);
  const t1 = engDive.P('p1');
  const h2 = engDive.P('p2');
  t1.pos = 7;
  h2.pos = 5; // d=2
  t1.exceeded = false;
  t1.gauge = t1.deck.splice(0, 3);
  const dive = [...t1.hand, ...t1.deck].find((c: any) => c.key === 'dive' || c.key === 'gg_dive');
  assert.ok(dive, 'Expected dive card in Tager deck');
  t1.hand = [dive];
  engDive.active = 'p1';
  engDive.strikeState = null;
  const resDive = solveStrike(engDive.getInformationSet('p1'), globals, {
    maxIterations: 20,
    beliefMode: 'flat',
    sampleCount: 8,
    seed: 702,
  });
  const diveOpt = resDive.entries.find((e) => e.action.id.includes('dive+o'));
  assert.equal(diveOpt, undefined, `Expected self-whiffing dive+o to be pruned at d=2, found ${diveOpt?.action.id}`);

  // At d=4, Atomic Collider (Range 1-2, Before: Pull 2) already reaches -> pre-Exceed pull option pruned; at d=5 it unlocks reach -> retained!
  const engAtom = makeSilentEngine(globals, 'tager', 'hakumen', 703);
  const a1 = engAtom.P('p1');
  const a2 = engAtom.P('p2');
  a1.pos = 6;
  a2.pos = 2; // d=4
  a1.exceeded = false;
  const atomic = [...a1.hand, ...a1.deck].find((c: any) => c.key === 'tager_atomic_collider');
  assert.ok(atomic, 'Expected tager_atomic_collider');
  a1.gauge = [...a1.hand, ...a1.deck].filter((c: any) => c !== atomic).slice(0, 3);
  a1.deck = [...a1.hand, ...a1.deck].filter((c: any) => c !== atomic && !a1.gauge.includes(c));
  a1.hand = [atomic];
  engAtom.active = 'p1';
  engAtom.strikeState = null;
  const resAtom4 = solveStrike(engAtom.getInformationSet('p1'), globals, {
    maxIterations: 20,
    beliefMode: 'flat',
    sampleCount: 8,
    seed: 703,
  });
  assert.equal(
    resAtom4.entries.find((e) => e.action.id.includes('tager_atomic_collider+o')),
    undefined,
    'Expected pre-Exceed tager_atomic_collider+o to be pruned at d=4 where it already reaches',
  );
  a2.pos = 1; // d=5
  const resAtom = solveStrike(engAtom.getInformationSet('p1'), globals, {
    maxIterations: 20,
    beliefMode: 'flat',
    sampleCount: 8,
    seed: 703,
  });
  const atomOpt = resAtom.entries.find((e) => e.action.id.includes('tager_atomic_collider+o'));
  assert.ok(atomOpt, 'Expected reach-unlocking tager_atomic_collider+o to be retained at d=5');
});

test('King of Tager uses post-cost remaining Gauge for reactiveArmPerGauge in fast rollouts', () => {
  const globals = loadHeadlessGlobals();
  const eng = makeSilentEngine(globals, 'tager', 'ramlethal', 704);
  const t1 = eng.P('p1');
  const r2 = eng.P('p2');
  t1.pos = 3;
  r2.pos = 4; // d=1
  t1.life = 20;
  r2.life = 22; // Non-lethal (KoT 16 POW < 22 HP)
  t1.exceeded = false;
  const pool = [...t1.hand, ...t1.deck];
  const kot = t1.astralCard || pool.find((c: any) => c.key === 'tager_king_of_tager');
  const gtd = pool.find((c: any) => c.key === 'tager_gigantic_tager_driver');
  const fodder = pool.find((c: any) => c.uid !== kot?.uid && c.uid !== gtd?.uid && c.type === 'normal');
  assert.ok(kot && gtd && fodder);
  t1.astralCard = null;
  t1.astralState = 'in_hand';
  t1.hand = [kot, gtd, fodder];
  const rest = pool.filter((c: any) => c !== kot && c !== gtd && c !== fodder);
  t1.gauge = rest.slice(0, 5); // 5G -> after paying 4G KoT, only 1G remains (+3 ARM, NOT +9!)
  t1.deck = rest.slice(5);

  const picked = pickFastRolloutStrikeSelection(
    eng,
    t1,
    r2,
    true,
    false,
    globals.CHARACTERS,
    () => 0.5,
  );
  assert.ok(picked, 'Expected valid rollout selection');
  assert.notEqual(
    picked.card?.key,
    'tager_king_of_tager',
    'At 5G pre-Exceed non-lethal, rollout must not blindly slam SPD 0 King of Tager using pre-cost Gauge ARM',
  );
});

test('Tager strategy-guide boosts: Gadget Finger, Charge In, and Spark Bolt Heavy discipline', () => {
  const globals = loadHeadlessGlobals();
  const eng = makeSilentEngine(globals, 'tager', 'hakumen', 705);
  const t1 = eng.P('p1');
  const h2 = eng.P('p2');
  t1.exceeded = false;
  t1.gauge = t1.deck.splice(0, 2);

  const sledge = [...t1.hand, ...t1.deck].find((c: any) => c.key === 'tager_sledgehammer');
  const genesic = [...t1.hand, ...t1.deck].find((c: any) => c.key === 'tager_genesic_emerald_tager_buster');
  const spark = [...t1.hand, ...t1.deck].find((c: any) => c.key === 'tager_spark_bolt');
  const gtd = [...t1.hand, ...t1.deck].find((c: any) => c.key === 'tager_gigantic_tager_driver');
  assert.ok(sledge && genesic && spark && gtd);

  // Gadget Finger: strong at d=1, zero at d=2
  t1.pos = 3;
  h2.pos = 4;
  const gfR1 = estimateQuickBoostValue(sledge, t1, h2, 1, eng, globals.CHARACTERS.tager, globals.CHARACTERS.hakumen);
  const gfR2 = estimateQuickBoostValue(sledge, t1, h2, 2, eng, globals.CHARACTERS.tager, globals.CHARACTERS.hakumen);
  assert.ok(gfR1 > 1.3, `Expected Gadget Finger at d=1 > 1.3, got ${gfR1.toFixed(2)}`);
  assert.equal(gfR2, 0, `Expected Gadget Finger at d=2 === 0, got ${gfR2.toFixed(2)}`);

  // Charge In: strong at d=3, heavily penalized as zero-delta Strike boost at d=1
  t1.hand = [genesic, gtd];
  const chargeMacro = {
    actionId: `boost:${genesic.key}`,
    label: 'Charge In',
    cardKey: genesic.key,
    payload: { type: 'boost' as const, uid: genesic.uid, cardKey: genesic.key },
    forceCost: 0,
    cancelPlan: null,
  };
  t1.pos = 3;
  h2.pos = 4; // d=1
  const chargeD1 = scoreNeutralActionQuick(eng, 'p1', chargeMacro, globals);
  t1.pos = 1;
  h2.pos = 4; // d=3
  const chargeD3 = scoreNeutralActionQuick(eng, 'p1', chargeMacro, globals);
  assert.ok(chargeD3 > 1.5, `Expected Charge In at d=3 > 1.5, got ${chargeD3.toFixed(2)}`);
  assert.ok(chargeD1 < 0, `Expected Charge In zero-delta at d=1 < 0, got ${chargeD1.toFixed(2)}`);

  // Spark Bolt (Heavy -2 SPD, +4 ARM) discounted heavily when in-range with >= 2 Gauge
  t1.gauge.push(t1.deck.pop()); // 3G
  t1.pos = 1;
  h2.pos = 5; // d=4 (Spark Bolt active at SPD 4!)
  const heavyInRange = estimateQuickBoostValue(spark, t1, h2, 4, eng, globals.CHARACTERS.tager, { specials: [], ultras: [] });
  const heavyOutRange = estimateQuickBoostValue(spark, t1, h2, 1, eng, globals.CHARACTERS.tager, { specials: [], ultras: [] });
  assert.ok(
    heavyInRange < heavyOutRange - 0.5,
    `Expected Heavy (Spark Bolt) discounted at d=4 with 3G (${heavyInRange.toFixed(2)} vs d=1 ${heavyOutRange.toFixed(2)})`,
  );
});

test('Tager pass-2 discipline: prunes pre-Exceed grasp+o poke, keeps special pulls, protects Magna Tech Wheel, and curbs d=4 passive boosts', () => {
  const globals = loadHeadlessGlobals();

  // 1. Pre-Exceed grasp+o (3 POW Normal) pruned at d=3, G=3
  const engGrasp = makeSilentEngine(globals, 'tager', 'bang', 710);
  const g1 = engGrasp.P('p1');
  const b2 = engGrasp.P('p2');
  g1.pos = 2; b2.pos = 5; // d=3
  g1.exceeded = false;
  const gPool = [...g1.hand, ...g1.deck];
  const grasp = gPool.find((c: any) => c.key === 'grasp' || c.key === 'gg_grasp');
  assert.ok(grasp);
  g1.hand = [grasp];
  const gRest = gPool.filter((c: any) => c !== grasp);
  g1.gauge = gRest.slice(0, 3);
  g1.deck = gRest.slice(3);
  engGrasp.active = 'p1'; engGrasp.strikeState = null;
  const resGrasp = solveStrike(engGrasp.getInformationSet('p1'), globals, { maxIterations: 20, beliefMode: 'flat', sampleCount: 8, seed: 710 });
  assert.equal(resGrasp.entries.find((e) => e.action.id.includes('grasp+o')), undefined, 'Pre-Exceed grasp+o (3 POW Normal) must be pruned at d=3, G=3');

  // 2. tager_atomic_collider+o retained at d=5, G=3 and tager_gigantic_tager_driver+o retained at d=3, G=3
  const engAtom = makeSilentEngine(globals, 'tager', 'bang', 711);
  const a1 = engAtom.P('p1');
  engAtom.P('p2').pos = 6; a1.pos = 1; // d=5
  a1.exceeded = false;
  const aPool = [...a1.hand, ...a1.deck];
  const atomic = aPool.find((c: any) => c.key === 'tager_atomic_collider');
  assert.ok(atomic);
  a1.hand = [atomic];
  const aRest = aPool.filter((c: any) => c !== atomic);
  a1.gauge = aRest.slice(0, 3); a1.deck = aRest.slice(3);
  engAtom.active = 'p1'; engAtom.strikeState = null;
  const resAtom = solveStrike(engAtom.getInformationSet('p1'), globals, { maxIterations: 20, beliefMode: 'flat', sampleCount: 8, seed: 711 });
  assert.ok(resAtom.entries.find((e) => e.action.id.includes('tager_atomic_collider+o')), 'tager_atomic_collider+o must be retained at d=5, G=3');

  const engGtd = makeSilentEngine(globals, 'tager', 'bang', 712);
  const d1 = engGtd.P('p1');
  engGtd.P('p2').pos = 5; d1.pos = 2; // d=3
  d1.exceeded = false;
  const dPool = [...d1.hand, ...d1.deck];
  const gtd = dPool.find((c: any) => c.key === 'tager_gigantic_tager_driver');
  assert.ok(gtd);
  d1.hand = [gtd];
  const dRest = dPool.filter((c: any) => c !== gtd);
  d1.gauge = dRest.slice(0, 3); d1.deck = dRest.slice(3);
  engGtd.active = 'p1'; engGtd.strikeState = null;
  const resGtd = solveStrike(engGtd.getInformationSet('p1'), globals, { maxIterations: 20, beliefMode: 'flat', sampleCount: 8, seed: 712 });
  assert.ok(resGtd.entries.find((e) => e.action.id.includes('tager_gigantic_tager_driver+o')), 'tager_gigantic_tager_driver+o must be retained at d=3, G=3');

  // 3. Demon Cells (tager_magna_tech_wheel boost) discounted at G=3 pre-Exceed and Exceeded G=2–3
  const engMtw = makeSilentEngine(globals, 'tager', 'bang', 713);
  const m1 = engMtw.P('p1');
  const m2 = engMtw.P('p2');
  m1.pos = 3; m2.pos = 4; // d=1
  const mPool = [...m1.hand, ...m1.deck];
  const mtw = mPool.find((c: any) => c.key === 'tager_magna_tech_wheel');
  const atom2 = mPool.find((c: any) => c.key === 'tager_atomic_collider');
  const gtd2 = mPool.find((c: any) => c.key === 'tager_gigantic_tager_driver');
  assert.ok(mtw && atom2 && gtd2);
  const mRest = mPool.filter((c: any) => c !== mtw && c !== atom2 && c !== gtd2);
  m1.hand = [mtw, atom2, gtd2];
  m1.exceeded = false;
  m1.gauge = mRest.slice(0, 0); m1.deck = mRest.slice(0);
  const mtwG0 = estimateQuickBoostValue(mtw, m1, m2, 1, engMtw, globals.CHARACTERS.tager, globals.CHARACTERS.bang);
  m1.gauge = mRest.slice(0, 3); m1.deck = mRest.slice(3);
  const mtwG3Pre = estimateQuickBoostValue(mtw, m1, m2, 1, engMtw, globals.CHARACTERS.tager, globals.CHARACTERS.bang);
  m1.exceeded = true;
  m1.gauge = mRest.slice(0, 2); m1.deck = mRest.slice(2);
  const mtwG2Exc = estimateQuickBoostValue(mtw, m1, m2, 1, engMtw, globals.CHARACTERS.tager, globals.CHARACTERS.bang);
  assert.ok(mtwG3Pre < mtwG0 - 0.6, `Demon Cells must be discounted at G=3 pre-Exceed (${mtwG3Pre.toFixed(2)} vs G=0 ${mtwG0.toFixed(2)})`);
  assert.ok(mtwG2Exc < mtwG0 - 0.6, `Demon Cells must be discounted while Exceeded G=2 (${mtwG2Exc.toFixed(2)} vs G=0 ${mtwG0.toFixed(2)})`);

  // 4. Voltic Charge (passive GTD boost) at d=4 scores clearly below Striking with Atomic Collider
  m1.exceeded = false;
  m1.gauge = [];
  m1.pos = 2; m2.pos = 6; // d=4
  const volticMacro = {
    actionId: `boost:${gtd2.key}`,
    label: 'Voltic Charge',
    cardKey: gtd2.key,
    payload: { type: 'boost' as const, uid: gtd2.uid, cardKey: gtd2.key },
    forceCost: 0,
    cancelPlan: null,
  };
  const strikeMacro = { actionId: 'strike', label: 'Strike', payload: { type: 'strike' as const }, forceCost: 0, cancelPlan: null };
  const sVoltic = scoreNeutralActionQuick(engMtw, 'p1', volticMacro, globals);
  const sStrike = scoreNeutralActionQuick(engMtw, 'p1', strikeMacro, globals);
  assert.ok(sStrike > sVoltic + 1.5, `At d=4, Striking (${sStrike.toFixed(2)}) must crush passive Voltic Charge (${sVoltic.toFixed(2)})`);

  // Antisymmetry check remains exact
  const v1 = evaluateNeutralState(engMtw, 'p1', globals.CHARACTERS);
  const v2 = evaluateNeutralState(engMtw, 'p2', globals.CHARACTERS);
  assert.ok(Math.abs(v1 + v2) < 1e-12, `Antisymmetry violated: |${v1} + ${v2}| >= 1e-12`);
});
