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
import { StrikeTranspositionCache } from '../src/ai/layer2/index.ts';
import {
  enumerateCanonicalNeutralMacros,
  evaluateNeutralState,
  planNeutralTurn,
  scoreNeutralActionQuick,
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
