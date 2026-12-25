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

const WAVE1_KEYS = ['gouken', 'kenshi', 'kitana', 'mai', 'urien', 'rachel'] as const;

test('Wave 1 roster registration, 30-card decks, 3/1 Normal splits, seasons, archetypes, and unique dossier ranks (64–69)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const allStats = Object.keys(CHARACTERS).map(k => FighterPreview.computeFighterStats(k));
    const cplxRanks = new Set(allStats.map(s => s.complexity.rank));
    const diffRanks = new Set(allStats.map(s => s.difficulty.rank));
    const out = {};
    for (const k of ['gouken', 'kenshi', 'kitana', 'mai', 'urien', 'rachel']) {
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
        mainDeckSize: all.length,
        isCustom: !!c.isCustom,
        style: c.persona && c.persona.style,
        exceedCost: c.exceedCost,
        isSF: !!c.isStreetFighter,
        isMK: !!c.isMortalKombat,
        hasOverdrive: !!c.overdrive,
        hasFatality: !!p1.fatalityCard,
        hasAstral: !!p1.astralCard,
        normalCounts: counts,
        cplxRank: st.complexity.rank,
        diffRank: st.difficulty.rank,
        hasPhoto: !!FIGHTER_PHOTOS[k],
        hasHeadshot: !!FIGHTER_HEADSHOTS[k],
        hasPopout: !!FIGHTER_POPOUTS[k],
      };
    }
    return {
      totalFighters: Object.keys(CHARACTERS).length,
      uniqueCplxRanks: cplxRanks.size,
      uniqueDiffRanks: diffRanks.size,
      out,
    };
  })()`);

  assert.equal(res.totalFighters, 73);
  assert.equal(res.uniqueCplxRanks, 73);
  assert.equal(res.uniqueDiffRanks, 73);

  for (const k of WAVE1_KEYS) {
    const f = res.out[k];
    assert.equal(f.mainDeckSize, 30, `${k} must have 30 main deck cards`);
    assert.equal(f.isCustom, true, `${k} must be custom`);
    assert.equal(f.hasPhoto, true);
    assert.equal(f.hasHeadshot, true);
    assert.equal(f.hasPopout, true);
    const vals = Object.values(f.normalCounts) as number[];
    assert.equal(vals.reduce((a, b) => a + b, 0), 16, `${k} must have 16 Normals`);
    assert.equal(vals.filter((v) => v === 3).length, 2, `${k} must have two 3x Normals`);
    assert.equal(vals.filter((v) => v === 1).length, 2, `${k} must have two 1x Normals`);
  }

  assert.equal(res.out.gouken.isSF, true);
  assert.equal(res.out.gouken.style, 'counter');
  assert.equal(res.out.kenshi.isMK, true);
  assert.equal(res.out.kenshi.style, 'counter');
  assert.equal(res.out.kenshi.hasFatality, true);
  assert.equal(res.out.kitana.isMK, true);
  assert.equal(res.out.kitana.style, 'zoner');
  assert.equal(res.out.kitana.hasFatality, true);
  assert.equal(res.out.mai.hasOverdrive, true);
  assert.equal(res.out.mai.hasAstral, true);
  assert.equal(res.out.mai.style, 'footsies');
  assert.equal(res.out.urien.isSF, true);
  assert.equal(res.out.urien.style, 'setup');
  assert.equal(res.out.urien.exceedCost, 4);
  assert.equal(res.out.rachel.hasOverdrive, true);
  assert.equal(res.out.rachel.hasAstral, true);
  assert.equal(res.out.rachel.style, 'setup');
});

test('Gouken: defensive Power of Nothingness triggers on survived hit (+1 Gauge & 1/2 Life Loss) and Kongoshin wasHit retaliation', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('ryu', 'gouken', () => 0.5);
    const ryu = e.P('p1'), gkn = e.P('p2');
    ryu.pos = 3; gkn.pos = 4; // dist 1
    const ryuSweep = Engine.createCardInstance('ryu', 'sweep', () => e.nextUid());
    const kongoshin = Engine.createCardInstance('gouken', 'gouken_kongoshin', () => e.nextUid());
    const ryuLifeBefore = ryu.life;
    const gknGaugeBefore = gkn.gauge.length;
    const gen = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: ryuSweep, ex: false },
      defenderSel: { card: kongoshin, ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) step = gen.next(false);
    return {
      ryuLifeLoss: ryuLifeBefore - ryu.life,
      gknGaugeGain: gkn.gauge.length - gknGaugeBefore,
      gknLife: gkn.life,
    };
  })()`);
  // Ryu Sweep (6 POW, 2 SPD, 6 GRD, no Retreat) hits Gouken Kongoshin (2 ARM, 5 GRD) for 4 damage -> not stunned!
  // Kongoshin retaliates with Before: wasHit -> +2 POW (6 POW total) + Ignore Guard (bypasses Sweep's 6 GRD)!
  // Then Gouken's Power of Nothingness triggers after Strike: +1 Gauge & 1 extra Life Loss (total 7)!
  assert.equal(res.gknLife, 26);
  assert.equal(res.ryuLifeLoss, 7);
  assert.ok(res.gknGaugeGain >= 2, 'Gouken gains Gauge from Kongoshin hit + Power of Nothingness');
});

test('Kenshi: Range 2-4 defensive stats and Blade Reflect onOpponentMiss punishment', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('ryu', 'kenshi', () => 0.5);
    const ryu = e.P('p1'), ken = e.P('p2');
    ryu.pos = 2; ken.pos = 5; // dist 3
    const hadoken = Engine.createCardInstance('ryu', 'hadoken_ryu', () => e.nextUid());
    const reflect = Engine.createCardInstance('kenshi', 'kenshi_blade_reflect', () => e.nextUid());
    const ryuLifeBefore = ryu.life;
    const kenGaugeBefore = ken.gauge.length;
    const gen = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: hadoken, ex: false },
      defenderSel: { card: reflect, ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) step = gen.next(false);
    return {
      ryuLifeLoss: ryuLifeBefore - ryu.life,
      kenLife: ken.life,
      kenGaugeGain: ken.gauge.length - kenGaugeBefore,
    };
  })()`);
  // Hadoken at Range 3 misses Blade Reflect (rangeImmuneRanges 3-8) -> Ryu loses 1 Life & Kenshi +1 Gauge,
  // then Blade Reflect hits at Range 3 for 3 POW -> total 4 Life Loss and 2 Gauge gain!
  assert.equal(res.kenLife, 30);
  assert.equal(res.ryuLifeLoss, 4);
  assert.equal(res.kenGaugeGain, 2);
});

test('Kitana: Range 3+ initiator Speed/Power scaling, Fan Lift movement lock, and Exceed optional Retreat 1', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('kitana', 'ryu', () => 0.5);
    const kit = e.P('p1'), ryu = e.P('p2');
    kit.pos = 1; ryu.pos = 5; // dist 4
    const fanToss = Engine.createCardInstance('kitana', 'kitana_fan_toss', () => e.nextUid());
    const previewInnate = SimulateStrikePreview.run(e.getInformationSet('p1'), fanToss, { isInitiator: true });
    kit.exceeded = true;
    const previewExceed = SimulateStrikePreview.run(e.getInformationSet('p1'), fanToss, { isInitiator: true });
    const fanLift = Engine.createCardInstance('kitana', 'kitana_fan_lift', () => e.nextUid());
    const sweep = Engine.createCardInstance('ryu', 'sweep', () => e.nextUid());
    const kitPosBefore = kit.pos;
    let sawRetreatPrompt = false;
    const gen = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: fanLift, ex: false },
      defenderSel: { card: sweep, ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) {
      if (step.value && step.value.type === 'optional_retreat') {
        sawRetreatPrompt = true;
        step = gen.next(true);
      } else {
        step = gen.next(false);
      }
    }
    return {
      innateSpd: previewInnate.effectiveStats.spd,
      exceedPow: previewExceed.effectiveStats.pow,
      exceedSpd: previewExceed.effectiveStats.spd,
      sawRetreatPrompt,
      kitRetreated: kit.pos < kitPosBefore,
    };
  })()`);
  assert.equal(res.innateSpd, 6);
  assert.equal(res.exceedPow, 4);
  assert.equal(res.exceedSpd, 6);
  assert.equal(res.sawRetreatPrompt, true);
  assert.equal(res.kitRetreated, true);
});

test('Mai Natsume: Range 2-3 spear-tip scaling activates after Tsukihana Before: Retreat 1, plus 3-option Overdrive', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('mai', 'ryu', () => 0.5);
    const mai = e.P('p1'), ryu = e.P('p2');
    mai.pos = 3; ryu.pos = 4; // dist 1 -> Tsukihana Before: Retreat 1 moves to dist 2!
    const tsukihana = Engine.createCardInstance('mai', 'mai_tsukihana', () => e.nextUid());
    const preview = SimulateStrikePreview.run(e.getInformationSet('p1'), tsukihana, { isInitiator: true });
    const odOpts = CHARACTERS.mai.overdrive.options(e, mai, ryu).map(o => o.key);
    return {
      effPow: preview.effectiveStats.pow,
      odOpts,
    };
  })()`);
  // Tsukihana base 4 POW + 1 POW from Mai's Range 2-3 Innate after retreating from dist 1 -> dist 2!
  assert.equal(res.effPow, 5);
  assert.deepEqual([...res.odOpts], ['advance', 'retreat', 'draw']);
});

test('Urien: Continuous Boost + Aegis Reflector mirror-bounce pushPullBoostLifeLoss matches in Engine & Strike Preview', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('urien', 'ryu', () => 0.5);
    const uri = e.P('p1'), ryu = e.P('p2');
    uri.pos = 3; ryu.pos = 4; // dist 1
    const sphere = Engine.createCardInstance('urien', 'urien_metallic_sphere', () => e.nextUid());
    uri.boostsInPlay.push({ card: sphere });
    const headbutt = Engine.createCardInstance('urien', 'urien_dangerous_headbutt', () => e.nextUid());
    const preview = SimulateStrikePreview.run(e.getInformationSet('p1'), headbutt, { isInitiator: true });
    const ryuLifeBefore = ryu.life;
    const assault = Engine.createCardInstance('ryu', 'assault', () => e.nextUid());
    const gen = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: headbutt, ex: false },
      defenderSel: { card: assault, ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) {
      step = gen.next(step.value && step.value.type === 'sustain_choice' ? true : false);
    }
    return {
      previewEffPow: preview.effectiveStats.pow,
      previewOppLifeLoss: preview.oppLifeLoss,
      actualOppLifeLoss: ryuLifeBefore - ryu.life,
      boostSustained: uri.boostsInPlay.length === 1,
    };
  })()`);
  // Dangerous Headbutt (4 POW) + Urien Innate (+1 POW) = 5 POW + 1 Aegis Bounce Life Loss on Push 2 = 6 total!
  assert.equal(res.previewEffPow, 5);
  assert.equal(res.previewOppLifeLoss, 6);
  assert.equal(res.actualOppLifeLoss, 6);
  assert.equal(res.boostSustained, true);
});

test('Rachel Alucard: Silpheed Wind Push/Pull Action, Tiny Lobelia Range 2-4 shock trap, and Exceed Boost range/speed', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('rachel', 'ryu', () => 0.5);
    const rach = e.P('p1'), ryu = e.P('p2');
    rach.pos = 2; ryu.pos = 5; // dist 3
    // Action: Push 1 ('retreat') -> ryu moves from 5 to 6 (dist 4)
    CHARACTERS.rachel.action.resolve(e, rach, ryu, 'retreat');
    const afterPushDist = e.range(rach, ryu);
    // Action: Pull 1 ('advance') -> ryu moves back from 6 to 5 (dist 3)
    CHARACTERS.rachel.action.resolve(e, rach, ryu, 'advance');
    const afterPullDist = e.range(rach, ryu);

    // Plant Tiny Lobelia Continuous Boost and verify Range 2-4 End-of-Strike 1 Life Loss + Preview parity
    const lobelia = Engine.createCardInstance('rachel', 'rachel_tiny_lobelia', () => e.nextUid());
    rach.boostsInPlay.push({ card: lobelia });
    rach.exceeded = true;
    const swordIris = Engine.createCardInstance('rachel', 'rachel_sword_iris', () => e.nextUid());
    const preview = SimulateStrikePreview.run(e.getInformationSet('p1'), swordIris, { isInitiator: true });
    const ryuLifeBefore = ryu.life;
    const ryuGrasp = Engine.createCardInstance('ryu', 'grasp', () => e.nextUid());
    const gen = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: swordIris, ex: false },
      defenderSel: { card: ryuGrasp, ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) {
      step = gen.next(step.value && step.value.type === 'sustain_choice' ? true : false);
    }
    return {
      afterPushDist,
      afterPullDist,
      previewMaxRange: preview.effectiveStats.maxRange,
      previewEffSpd: preview.effectiveStats.spd,
      previewOppLifeLoss: preview.oppLifeLoss,
      actualOppLifeLoss: ryuLifeBefore - ryu.life,
      lobeliaSustained: rach.boostsInPlay.length === 1,
    };
  })()`);
  assert.equal(res.afterPushDist, 4);
  assert.equal(res.afterPullDist, 3);
  assert.equal(res.previewMaxRange, 6); // Sword Iris 2-5 + Exceed Boost +0~1 RNG
  assert.equal(res.previewEffSpd, 6);   // Sword Iris 5 SPD + Exceed Boost +1 SPD
  assert.equal(res.previewOppLifeLoss, 5); // 4 POW + 1 Tiny Lobelia End-of-Strike at dist 4!
  assert.equal(res.actualOppLifeLoss, 5);
  assert.equal(res.lobeliaSustained, true);
});

test('Czech localization covers all six Wave 1 fighters and every card', () => {
  const { evalExpr } = loadGameSandbox();
  const missing = evalExpr(`(() => {
    I18n.setLang('cs');
    const out = [];
    for (const k of ['gouken', 'kenshi', 'kitana', 'mai', 'urien', 'rachel']) {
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

test('Modern Planner AI (Layer 2 + Layer 3) and headless matches run cleanly for all six Wave 1 fighters', () => {
  const { evalExpr } = loadGameSandbox();
  const globals = evalExpr('({ Engine, CHARACTERS, NORMALS, GG_NORMALS, SimulateStrikePreview })');

  for (let i = 0; i < WAVE1_KEYS.length; i++) {
    const f1 = WAVE1_KEYS[i];
    const f2 = WAVE1_KEYS[(i + 1) % WAVE1_KEYS.length];
    const e = new globals.Engine(f1, f2, { silent: true, seed: 801 + i });
    e.draw(e.P('p1'), 5);
    e.draw(e.P('p2'), 5);
    const infoSet = e.getInformationSet('p1');

    const eq = solveStrike(infoSet, globals as any, {
      mode: 'waterfill',
      actorInitiates: true,
      seed: 91 + i,
      maxIterations: 20,
    });
    assert.ok(eq && eq.actions.length > 0, `${f1} vs ${f2}: Layer 2 strike solver returns legal actions`);

    const plan = planNeutralTurn(infoSet, globals as any, { seed: 99 + i, rollouts: 12 });
    assert.ok(plan && plan.chosenMacro && plan.chosenMacro.actionId, `${f1} vs ${f2}: Layer 3 IS-MCTS returns a legal macro`);

    const match = globals.Engine.runHeadlessMatch(f1, f2, { seed: 900 + i, maxTurns: 120 });
    assert.ok(match && match.turns > 0, `${f1} vs ${f2}: headless match completes cleanly`);
  }
});
