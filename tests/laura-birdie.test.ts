import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { solveStrike } from '../src/ai/layer2/strike-resolver.ts';
import { planNeutralTurn } from '../src/ai/layer3/ismcts.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const HTML_PATH = path.join(ROOT, 'exceed_poc.html');

function loadGameSandbox() {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  const inlineCode = scriptMatches.map((m) => m[1]).join('\n;\n');

  const noop = () => {};
  const fakeEl = () => ({
    style: {},
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    setAttribute: noop,
    getAttribute: () => null,
    appendChild: noop,
    addEventListener: noop,
    removeEventListener: noop,
    querySelector: () => null,
    querySelectorAll: () => [],
    innerHTML: '',
    textContent: '',
  });
  const ctx: Record<string, any> = {
    console,
    Math,
    Object,
    Array,
    Map,
    Set,
    Number,
    String,
    Boolean,
    RegExp,
    Date,
    Error,
    setTimeout: () => 0,
    clearTimeout: noop,
    requestAnimationFrame: noop,
    cancelAnimationFrame: noop,
    performance: { now: () => 0 },
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    navigator: { userAgent: 'node-test', language: 'en-US' },
    location: { search: '', hash: '', href: 'http://localhost/', reload: noop },
    history: { replaceState: noop },
    alert: noop,
    document: {
      getElementById: () => fakeEl(),
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => fakeEl(),
      body: fakeEl(),
      documentElement: fakeEl(),
      addEventListener: noop,
    },
  };
  ctx.window = ctx;
  ctx.self = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(inlineCode, ctx, { filename: 'exceed_poc.html' });
  const evalExpr = <T = any>(expr: string): T => vm.runInContext(expr, ctx);
  return { ctx, evalExpr };
}

test('Laura and Birdie roster registration, 30-card decks, 3/1 Normal splits, and unique dossier ranks (62–63)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const allStats = Object.keys(CHARACTERS).map(k => FighterPreview.computeFighterStats(k));
    const cplxRanks = new Set(allStats.map(s => s.complexity.rank));
    const diffRanks = new Set(allStats.map(s => s.difficulty.rank));
    const out = {};
    for (const k of ['laura', 'birdie']) {
      const c = CHARACTERS[k];
      const e = new Engine(k, 'ryu', () => 0.5);
      const p1 = e.P('p1');
      const all = [...p1.hand, ...p1.deck];
      const st = FighterPreview.computeFighterStats(k);
      const counts = {};
      for (const card of all) {
        if (card.type === 'normal') counts[card.key] = (counts[card.key] || 0) + 1;
      }
      out[k] = {
        exists: !!c,
        isSF: !!c.isStreetFighter,
        isCustom: !!c.isCustom,
        exceedCost: c.exceedCost,
        deckLen: all.length,
        uniqueSpecials: c.specials.length,
        counts,
        cplxRank: st.complexity.rank,
        diffRank: st.difficulty.rank,
      };
    }
    return { total: allStats.length, uniqueCplx: cplxRanks.size, uniqueDiff: diffRanks.size, out };
  })()`);

  assert.equal(res.uniqueCplx, res.total, 'All Complexity ranks must be unique');
  assert.equal(res.uniqueDiff, res.total, 'All Difficulty ranks must be unique');
  assert.equal(res.out.laura.isSF, true);
  assert.equal(res.out.laura.isCustom, true);
  assert.equal(res.out.laura.exceedCost, 3);
  assert.equal(res.out.laura.deckLen, 30);
  assert.equal(res.out.laura.uniqueSpecials, 7);
  assert.equal(res.out.laura.counts.grasp, 3);
  assert.equal(res.out.laura.counts.assault, 3);
  assert.equal(res.out.laura.counts.block, 1);
  assert.equal(res.out.laura.counts.spike, 1);
  assert.equal(res.out.laura.cplxRank, 62);
  assert.equal(res.out.laura.diffRank, 62);

  assert.equal(res.out.birdie.isSF, true);
  assert.equal(res.out.birdie.isCustom, true);
  assert.equal(res.out.birdie.exceedCost, 3);
  assert.equal(res.out.birdie.deckLen, 30);
  assert.equal(res.out.birdie.uniqueSpecials, 7);
  assert.equal(res.out.birdie.counts.spike, 3);
  assert.equal(res.out.birdie.counts.sweep, 3);
  assert.equal(res.out.birdie.counts.cross, 1);
  assert.equal(res.out.birdie.counts.dive, 1);
  assert.equal(res.out.birdie.cplxRank, 63);
  assert.equal(res.out.birdie.diffRank, 63);
});

test('Laura: Grappler Range 1 clinch aura (+1 POW/+1 GRD; +Ignore Armor in Exceed), Advantage-turn passive, Exceed Pull 1, and Strike Preview parity', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('laura', 'ryu', () => 0.5);
    const p1 = e.P('p1');
    const p2 = e.P('p2');
    p1.pos = 3; p2.pos = 4; // dist 1
    p1.advantage = true;
    const endRes = e.finishNonStrikeTurn('p1');
    const flagAfterAdvantage = !!p1.turnState.hadAdvantageThisTurn;
    const card = Engine.createCardInstance('laura', 'laura_sunset_wheel', () => e.nextUid());
    const infoNorm = e.getInformationSet('p1');
    const prevNorm = SimulateStrikePreview.run(infoNorm, card, { isInitiator: true }).effectiveStats;
    p1.exceeded = true;
    const infoEx = e.getInformationSet('p1');
    const prevEx = SimulateStrikePreview.run(infoEx, card, { isInitiator: true }).effectiveStats;
    const normR1InitMods = CHARACTERS.laura.attackStatMods({ ...p1, exceeded: false }, card, { initiator: true, dist: 1 });
    const normR2InitMods = CHARACTERS.laura.attackStatMods({ ...p1, exceeded: false }, card, { initiator: true, dist: 2 });
    const exR1DefMods = CHARACTERS.laura.attackStatMods({ ...p1, exceeded: true }, card, { initiator: false, dist: 1 });
    const exR1InitMods = CHARACTERS.laura.attackStatMods(p1, card, { initiator: true, dist: 1 });
    // onExceed Pull 1 + Draw 1
    const eEx = new Engine('laura', 'ryu', () => 0.5);
    const l1 = eEx.P('p1'), l2 = eEx.P('p2');
    l1.pos = 2; l2.pos = 4; // dist 2
    const handBeforeEx = l1.hand.length;
    CHARACTERS.laura.onExceed(eEx, l1, l2);
    const distAfterExceed = eEx.range(l1, l2);
    const drawAfterExceed = l1.hand.length - handBeforeEx;
    // Bolt Charge Boost grantsBeforeAdvance: 1
    const bolt = Engine.createCardInstance('laura', 'laura_bolt_charge', () => e.nextUid());
    p1.hand = [bolt];
    const bRes = e.playBoost(p1, p2, bolt.uid, [], null);
    return {
      sameTurnContinue: !!endRes.sameTurnContinue,
      flagAfterAdvantage,
      normR1InitMods,
      normR2InitMods,
      exR1DefMods,
      exR1InitMods,
      prevNormSpd: prevNorm.spd,
      prevNormPow: prevNorm.pow,
      prevNormGrd: prevNorm.grd,
      prevNormIgnoreGuard: !!prevNorm.ignoreGuard,
      prevExSpd: prevEx.spd,
      prevExPow: prevEx.pow,
      prevExGrd: prevEx.grd,
      prevExIgnoreArmor: !!prevEx.ignoreArmor,
      distAfterExceed,
      drawAfterExceed,
      boltBoostOk: !!bRes && p1.boostsInPlay.some(b => b.card.key === 'laura_bolt_charge'),
    };
  })()`);

  assert.equal(res.sameTurnContinue, true);
  assert.equal(res.flagAfterAdvantage, true);
  assert.deepEqual(JSON.parse(JSON.stringify(res.normR1InitMods)), { pow: 1, grd: 1, spd: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(res.normR2InitMods)), { spd: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(res.exR1DefMods)), { pow: 1, grd: 1, ignoreArmor: true });
  assert.deepEqual(JSON.parse(JSON.stringify(res.exR1InitMods)), { pow: 1, grd: 2, ignoreArmor: true, spd: 1 });
  assert.equal(res.prevNormSpd, 5, 'Preview reflects +1 SPD on Advantage turn');
  assert.equal(res.prevNormPow, 5, 'Preview reflects +1 POW at Range 1');
  assert.equal(res.prevNormGrd, 3, 'Preview reflects +1 GRD at Range 1');
  assert.equal(res.prevNormIgnoreGuard, true, 'Sunset Wheel carries Ignore Guard');
  assert.equal(res.prevExSpd, 5, 'Preview reflects Exceed +1 SPD on Advantage turn');
  assert.equal(res.prevExPow, 5, 'Preview reflects Exceed +1 POW at Range 1');
  assert.equal(res.prevExGrd, 4, 'Preview reflects Exceed +2 GRD (Range 1 + Advantage)');
  assert.equal(res.prevExIgnoreArmor, true, 'Preview reflects Exceed Range 1 Ignore Armor');
  assert.equal(res.distAfterExceed, 1, 'Laura onExceed Pulls opponent 1 space into Range 1 clinch');
  assert.equal(res.drawAfterExceed, 1, 'Laura onExceed draws 1 card');
  assert.equal(res.boltBoostOk, true);
});

test('Birdie: Range 2–3 Armor pocket (+1 ARM; +1 POW/+1 ARM in Exceed), Exceed Pull + Heal, Banana Break heal cost, and Strike Preview parity', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('birdie', 'ryu', () => 0.5);
    const p1 = e.P('p1');
    const p2 = e.P('p2');
    p1.pos = 2; p2.pos = 4; // dist 2
    const chain = Engine.createCardInstance('birdie', 'birdie_hanging_chain', () => e.nextUid());
    const modsR1 = CHARACTERS.birdie.attackStatMods(p1, chain, { initiator: true, dist: 1 });
    const modsR2 = CHARACTERS.birdie.attackStatMods(p1, chain, { initiator: true, dist: 2 });
    const modsR4 = CHARACTERS.birdie.attackStatMods(p1, chain, { initiator: true, dist: 4 });
    const infoNorm = e.getInformationSet('p1');
    const prevNorm = SimulateStrikePreview.run(infoNorm, chain, { isInitiator: true }).effectiveStats;

    // Exceed triggers Pull up to 2 and Gain 2 Life
    p1.life = 24;
    p1.pos = 1; p2.pos = 5; // dist 4
    p1.gauge = [
      Engine.createCardInstance('birdie', 'grasp', () => e.nextUid()),
      Engine.createCardInstance('birdie', 'sweep', () => e.nextUid()),
      Engine.createCardInstance('birdie', 'focus', () => e.nextUid()),
    ];
    e.doExceed(p1);
    const distAfterExceed = e.range(p1, p2);
    const lifeAfterExceed = p1.life;
    const exModsR2 = CHARACTERS.birdie.attackStatMods(p1, chain, { initiator: true, dist: 2 });
    const infoEx = e.getInformationSet('p1');
    const prevEx = SimulateStrikePreview.run(infoEx, chain, { isInitiator: true }).effectiveStats;

    // Banana Break Boost costs 1 Force, heals 2 Life, draws 1
    p1.life = 20;
    const banana = Engine.createCardInstance('birdie', 'birdie_banana_break', () => e.nextUid());
    const payCard = Engine.createCardInstance('birdie', 'focus', () => e.nextUid());
    p1.hand = [banana, payCard];
    const handBefore = p1.hand.length;
    const bRes = e.playBoost(p1, p2, banana.uid, [payCard.uid], null);
    const lifeAfterBanana = p1.life;
    const handAfterBanana = p1.hand.length;

    return {
      modsR1, modsR2, modsR4, exModsR2,
      prevNormArm: prevNorm.arm,
      prevExArm: prevEx.arm,
      prevExPow: prevEx.pow,
      distAfterExceed,
      lifeAfterExceed,
      bananaOk: !!(bRes && bRes.ok !== false),
      lifeAfterBanana,
      handBefore,
      handAfterBanana,
    };
  })()`);

  assert.deepEqual(JSON.parse(JSON.stringify(res.modsR1)), {});
  assert.deepEqual(JSON.parse(JSON.stringify(res.modsR2)), { arm: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(res.modsR4)), {});
  assert.deepEqual(JSON.parse(JSON.stringify(res.exModsR2)), { pow: 1, arm: 1 });
  assert.equal(res.prevNormArm, 1);
  assert.equal(res.prevExArm, 1);
  assert.equal(res.prevExPow, 4);
  assert.equal(res.distAfterExceed, 2, 'Birdie Exceed pulls opponent 2 spaces closer');
  assert.equal(res.lifeAfterExceed, 26, 'Birdie Exceed restores 2 Life');
  assert.equal(res.bananaOk, true);
  assert.equal(res.lifeAfterBanana, 22, 'Banana Break heals 2 Life');
  assert.equal(res.handAfterBanana, 1, 'Banana Break spends 1 Force card and draws 1');
});

test('Czech localization covers Laura and Birdie and all 14 of their cards', () => {
  const { evalExpr } = loadGameSandbox();
  const missing = evalExpr(`(() => {
    I18n.setLang('cs');
    const out = [];
    for (const k of ['laura', 'birdie']) {
      const c = CHARACTERS[k];
      if (I18n.charField(k, 'blurb', c.blurb) === c.blurb) out.push(k + '.blurb');
      if (I18n.charField(k, 'innateText', c.innateText) === c.innateText) out.push(k + '.innateText');
      if (I18n.charField(k, 'exceedText', c.exceedText) === c.exceedText) out.push(k + '.exceedText');
      for (const sp of c.specials) {
        if (sp.text && I18n.cardText(sp, sp.text) === sp.text) out.push(sp.key + '.text');
        if (sp.boostText && I18n.cardBoostText(sp, sp.boostText) === sp.boostText) out.push(sp.key + '.boostText');
        if (sp.criticalText && I18n.cardCritText(sp, sp.criticalText) === sp.criticalText) out.push(sp.key + '.criticalText');
      }
    }
    I18n.setLang('en');
    return out;
  })()`);
  assert.deepEqual(JSON.parse(JSON.stringify(missing)), []);
});

test('Modern Planner AI (Layer 2 + Layer 3) and headless matches run cleanly for Laura and Birdie', () => {
  const { evalExpr } = loadGameSandbox();
  const globals = evalExpr('({ Engine, CHARACTERS, NORMALS, GG_NORMALS, SimulateStrikePreview })');

  for (const [f1, f2] of [['laura', 'ryu'], ['birdie', 'zangief'], ['laura', 'birdie']] as Array<[string, string]>) {
    const e = new globals.Engine(f1, f2, { silent: true, seed: 601 });
    e.draw(e.P('p1'), 5);
    e.draw(e.P('p2'), 5);
    const infoSet = e.getInformationSet('p1');

    const eq = solveStrike(infoSet, globals as any, {
      mode: 'waterfill',
      actorInitiates: true,
      seed: 81,
      maxIterations: 20,
    });
    assert.ok(eq && eq.actions.length > 0, `${f1} vs ${f2}: Layer 2 strike solver returns legal actions`);

    const plan = planNeutralTurn(infoSet, globals as any, { seed: 89, rollouts: 12 });
    assert.ok(plan && plan.chosenMacro && plan.chosenMacro.actionId, `${f1} vs ${f2}: Layer 3 IS-MCTS returns a legal macro`);

    const match = globals.Engine.runHeadlessMatch(f1, f2, { seed: 700, maxTurns: 120 });
    assert.ok(match && match.turns > 0, `${f1} vs ${f2}: headless match completes cleanly`);
  }
});
