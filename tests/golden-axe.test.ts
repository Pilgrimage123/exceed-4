import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { solveStrike } from '../src/ai/layer2/strike-resolver.ts';
import { resolveStrikeYield } from '../src/ai/layer2/yield-policy.ts';
import { estimateQuickBoostValue, enumerateCanonicalNeutralMacros } from '../src/ai/layer3/force-pruner.ts';
import { planNeutralTurn } from '../src/ai/layer3/ismcts.ts';
import {
  evaluateNeutralState,
  getPublicThreatProfile,
  scoreNeutralActionQuick,
  scoreOpponentBoostCounterplay,
} from '../src/ai/layer3/neutral-evaluator.ts';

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

const GA_KEYS = ['axbattler', 'tyris', 'gilius', 'deathadder'] as const;

test('Golden Axe roster registration (69 -> 73), 30-card 2x8 Normal decks, Core Rules season, archetypes, portraits, and unique ranks 70-73', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const allStats = Object.keys(CHARACTERS).map(k => FighterPreview.computeFighterStats(k));
    const cplxRanks = new Set(allStats.map(s => s.complexity.rank));
    const diffRanks = new Set(allStats.map(s => s.difficulty.rank));
    const out = {};
    for (const k of ['axbattler', 'tyris', 'gilius', 'deathadder']) {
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
        isGoldenAxe: !!c.isGoldenAxe,
        isStreetFighter: !!c.isStreetFighter,
        isMortalKombat: !!c.isMortalKombat,
        season: st.season,
        seasonKey: st.seasonKey,
        seasonMechanic: st.seasonMechanic,
        style: c.persona && c.persona.style,
        exceedCost: c.exceedCost,
        normalCounts: counts,
        specialCount: c.specials.length,
        cplxScore: st.complexity.score,
        cplxRank: st.complexity.rank,
        diffScore: st.difficulty.score,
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

  assert.equal(res.totalFighters, 94);
  assert.equal(res.uniqueCplxRanks, 94);
  assert.equal(res.uniqueDiffRanks, 94);

  for (const k of GA_KEYS) {
    const f = res.out[k];
    assert.equal(f.mainDeckSize, 30, `${k} must have 30 main deck cards`);
    assert.equal(f.specialCount, 7, `${k} must have 7 unique Specials/Ultras`);
    assert.equal(f.isCustom, true);
    assert.equal(f.isGoldenAxe, true);
    assert.equal(f.isStreetFighter, false);
    assert.equal(f.isMortalKombat, false);
    assert.equal(f.season, 'Golden Axe');
    assert.equal(f.seasonKey, 'ga');
    assert.equal(f.seasonMechanic, 'Core Rules (No Season Mechanic)');
    assert.equal(f.hasPhoto, true);
    assert.equal(f.hasHeadshot, true);
    assert.equal(f.hasPopout, true);
    const vals = Object.values(f.normalCounts) as number[];
    assert.equal(vals.length, 8, `${k} must have all 8 standard Normals`);
    assert.ok(vals.every((v) => v === 2), `${k} must have uniform 2x8 Normals`);
  }

  assert.equal(res.out.axbattler.style, 'footsies');
  assert.equal(res.out.axbattler.exceedCost, 3);
  assert.equal(res.out.tyris.style, 'setup');
  assert.equal(res.out.tyris.exceedCost, 3);
  assert.equal(res.out.gilius.style, 'counter');
  assert.equal(res.out.gilius.exceedCost, 3);
  assert.equal(res.out.deathadder.style, 'grappler');
  assert.equal(res.out.deathadder.exceedCost, 4);
});

test('Ax Battler: once-per-Strike Push draw (works at wall, blocked by movementImmune), no Volcano Eruption double-draw, and Exceed R2-4 scaling', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    // 1) Strike Push triggers draw 1 at wall (opp at pos 8) and does NOT trigger twice if pushed again
    const e1 = new Engine('axbattler', 'ryu', () => 0.5);
    const ax1 = e1.P('p1'), ryu1 = e1.P('p2');
    ax1.pos = 6; ryu1.pos = 8; // dist 2 against right arena edge
    const slash = Engine.createCardInstance('axbattler', 'ax_broadsword_slash', () => e1.nextUid());
    const oppBlock = Engine.createCardInstance('ryu', 'block', () => e1.nextUid()); // alwaysMiss, doesn't discard Ax Battler's draw!
    const handBeforeWall = ax1.hand.length;
    let gen = e1.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: slash, ex: false },
      defenderSel: { card: oppBlock, ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) step = gen.next(false);
    const handAfterWall = ax1.hand.length;

    // Manually simulate two pushes within a single Strike -> draws 1 on 1st Push, 0 on 2nd Push (once per Strike cap)
    e1._inStrike = true;
    ax1.pos = 4; ryu1.pos = 6;
    ax1.strikeState.pushDrawTriggeredThisStrike = false;
    e1.pushAway(ryu1, ax1, 1);
    const handAfterFirstSynPush = ax1.hand.length;
    e1.pushAway(ryu1, ax1, 1);
    const handAfterCap = ax1.hand.length;
    e1._inStrike = false;

    // 2) Outside Strike: Volcano Eruption Boost (Push 2. Draw 1.) draws only 1 card, not 2
    const e2 = new Engine('axbattler', 'ryu', () => 0.5);
    const ax2 = e2.P('p1'), ryu2 = e2.P('p2');
    ax2.pos = 3; ryu2.pos = 5;
    const volcano = Engine.createCardInstance('axbattler', 'ax_volcano_eruption', () => e2.nextUid());
    ax2.hand.push(volcano);
    const handBeforeVolc = ax2.hand.length;
    e2.playBoost(ax2, ryu2, volcano.uid);
    const handDeltaVolc = ax2.hand.length - (handBeforeVolc - 1); // expect 1

    // 3) movementImmune (Focus) blocks Push and thus blocks Ax Battler Push draw
    const e3 = new Engine('axbattler', 'ryu', () => 0.5);
    const ax3 = e3.P('p1'), ryu3 = e3.P('p2');
    ax3.pos = 4; ryu3.pos = 6; // dist 2
    const slash3 = Engine.createCardInstance('axbattler', 'ax_broadsword_slash', () => e3.nextUid());
    const focus = Engine.createCardInstance('ryu', 'focus', () => e3.nextUid());
    const handBeforeFocus = ax3.hand.length;
    gen = e3.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: slash3, ex: false },
      defenderSel: { card: focus, ex: false },
      gaugePay: {},
    });
    step = gen.next();
    while (!step.done) step = gen.next(false);
    const handDeltaFocus = ax3.hand.length - handBeforeFocus;

    // 4) Exceed onExceed Push 1 + Draw 1 without double-draw, plus R2-4 Special/Ultra +1 POW/+1 GRD
    const e4 = new Engine('axbattler', 'ryu', () => 0.5);
    const ax4 = e4.P('p1'), ryu4 = e4.P('p2');
    ax4.pos = 3; ryu4.pos = 5; // dist 2
    const handBeforeEx = ax4.hand.length;
    ax4.gauge.push(
      Engine.createCardInstance('axbattler', 'focus', () => e4.nextUid()),
      Engine.createCardInstance('axbattler', 'sweep', () => e4.nextUid()),
      Engine.createCardInstance('axbattler', 'cross', () => e4.nextUid())
    );
    e4.doExceed(ax4);
    const exceedHandDelta = ax4.hand.length - handBeforeEx; // expect 1
    const exceedPushDist = e4.range(ax4, ryu4); // 2 -> 3

    const tremor = Engine.createCardInstance('axbattler', 'ax_earth_tremor', () => e4.nextUid());
    const normAssault = Engine.createCardInstance('axbattler', 'assault', () => e4.nextUid());
    const previewSpecialR3 = SimulateStrikePreview.run(e4.getInformationSet('p1'), tremor, { isInitiator: true });
    const previewNormalR3 = SimulateStrikePreview.run(e4.getInformationSet('p1'), normAssault, { isInitiator: true });
    ax4.pos = 5; ryu4.pos = 6; // dist 1
    const previewSpecialR1 = SimulateStrikePreview.run(e4.getInformationSet('p1'), tremor, { isInitiator: true });

    return {
      handDeltaWall: handAfterWall - handBeforeWall,
      synFirstPushDelta: handAfterFirstSynPush - handAfterWall,
      handDeltaAfterCap: handAfterCap - handAfterFirstSynPush,
      handDeltaVolc,
      handDeltaFocus,
      exceedHandDelta,
      exceedPushDist,
      specialR3Pow: previewSpecialR3.effectiveStats.pow,
      specialR3Grd: previewSpecialR3.effectiveStats.grd,
      normalR3Pow: previewNormalR3.effectiveStats.pow,
      specialR1Pow: previewSpecialR1.effectiveStats.pow,
    };
  })()`);

  assert.equal(res.handDeltaWall, 1, 'Edge Push against pos 8 still draws 1 during Strike');
  assert.equal(res.synFirstPushDelta, 1, 'Push draws 1 on first Push in a Strike');
  assert.equal(res.handDeltaAfterCap, 0, 'Push draw is capped at once per Strike');
  assert.equal(res.handDeltaVolc, 1, 'Volcano Eruption boost draws exactly 1 (no Push-draw double dip)');
  assert.equal(res.handDeltaFocus, 0, 'movementImmune Focus prevents Push and Push-draw');
  assert.equal(res.exceedHandDelta, 1, 'Ax Battler Exceed draws exactly 1');
  assert.equal(res.exceedPushDist, 3, 'Ax Battler Exceed Pushes 1 from dist 2 to 3');
  assert.equal(res.specialR3Pow, 5, 'Earth Tremor base 4 + Exceed R2-4 +1 POW');
  assert.equal(res.specialR3Grd, 2, 'Earth Tremor base 1 + Exceed R2-4 +1 GRD');
  assert.equal(res.normalR3Pow, 4, 'Assault Normal does not receive Exceed Special/Ultra +1 POW');
  assert.equal(res.specialR1Pow, 4, 'Earth Tremor at dist 1 does not receive R2-4 Exceed +1 POW');
});

test('Tyris Flare: Cleanup Dragon Kindle Gauge brew (sustained vs Stunned vs one-shot), Magic Potion expiry, and Exceed scaling', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    // 1) Sustained Ember Bolt boost + not stunned (both attacks whiff at dist 4) -> Dragon Kindle adds top deck to Gauge
    const e1 = new Engine('tyris', 'ryu', () => 0.5);
    const ty1 = e1.P('p1'), ryu1 = e1.P('p2');
    ty1.pos = 1; ryu1.pos = 5; // dist 4 (beyond Grasp R1-2 and Sweep R1-3)
    const ember = Engine.createCardInstance('tyris', 'tyris_ember_bolt', () => e1.nextUid());
    ty1.boostsInPlay.push({ card: ember });
    const tyGrasp = Engine.createCardInstance('tyris', 'grasp', () => e1.nextUid()); // R1-2 vs dist 4 -> misses
    const ryuSweep = Engine.createCardInstance('ryu', 'sweep', () => e1.nextUid()); // R1-3 vs dist 4 -> misses!
    const deckBefore1 = ty1.deck.length;
    const gaugeBefore1 = ty1.gauge.length;
    let gen = e1.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: tyGrasp, ex: false },
      defenderSel: { card: ryuSweep, ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) {
      step = gen.next(step.value && step.value.type === 'sustain_choice' ? true : false);
    }

    // 2) Stunned with Amazon Saber (sustainIfNotStunned): Amazon Saber drops before Cleanup -> NO Dragon Kindle!
    const e2 = new Engine('ryu', 'tyris', () => 0.5);
    const ryu2 = e2.P('p1'), ty2 = e2.P('p2');
    ryu2.pos = 3; ty2.pos = 4; // dist 1
    const saber = Engine.createCardInstance('tyris', 'tyris_amazon_saber', () => e2.nextUid());
    ty2.boostsInPlay.push({ card: saber });
    const ryuSweep2 = Engine.createCardInstance('ryu', 'sweep', () => e2.nextUid()); // SPD 2, POW 6 -> wait, cross is faster; use Assault SPD 5 vs Tyris Ember Bolt GRD 0
    const ryuAssault = Engine.createCardInstance('ryu', 'assault', () => e2.nextUid()); // SPD 5 POW 4
    const tyEmber2 = Engine.createCardInstance('tyris', 'tyris_ember_bolt', () => e2.nextUid()); // GRD 0 -> Stunned!
    const gaugeBefore2 = ty2.gauge.length;
    gen = e2.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: ryuAssault, ex: false },
      defenderSel: { card: tyEmber2, ex: false },
      gaugePay: {},
    });
    step = gen.next();
    while (!step.done) step = gen.next(false);

    // 3) Magic Potion Boost expires to Gauge at start of next turn + Exceed (+1 POW/+1 SPD when boost in play)
    const e3 = new Engine('tyris', 'ryu', () => 0.5);
    const ty3 = e3.P('p1'), ryu3 = e3.P('p2');
    ty3.pos = 2; ryu3.pos = 5;
    const potion = Engine.createCardInstance('tyris', 'tyris_magic_potion', () => e3.nextUid());
    ty3.hand.push(potion);
    ty3.exceeded = true;
    e3.playBoost(ty3, ryu3, potion.uid);
    const previewWithBoost = SimulateStrikePreview.run(e3.getInformationSet('p1'), Engine.createCardInstance('tyris', 'tyris_ember_bolt', () => e3.nextUid()), { isInitiator: true });
    // Advance to start of Tyris's next turn
    e3.beginTurn('p1');
    e3.checkStartOfTurnExpiry(ty3);
    const potionExpiredToGauge = ty3.gauge.some(c => c.key === 'tyris_magic_potion') && ty3.boostsInPlay.length === 0;

    return {
      brewedDeckDelta: deckBefore1 - ty1.deck.length,
      brewedGaugeGain: ty1.gauge.length - gaugeBefore1,
      boostKept: ty1.boostsInPlay.length === 1,
      stunnedBoostsLeft: ty2.boostsInPlay.length,
      stunnedGaugeGain: ty2.gauge.length - gaugeBefore2,
      exceedPowWithBoost: previewWithBoost.effectiveStats.pow,
      exceedSpdWithBoost: previewWithBoost.effectiveStats.spd,
      potionExpiredToGauge,
    };
  })()`);

  assert.equal(res.boostKept, true);
  assert.equal(res.brewedDeckDelta, 1, 'Dragon Kindle draws from deck into Gauge (conserving card count)');
  assert.equal(res.brewedGaugeGain, 1, 'Tyris gains 1 Gauge at Cleanup when sustained & not Stunned');
  assert.equal(res.stunnedBoostsLeft, 0);
  assert.equal(res.stunnedGaugeGain, 0, 'Stunned Tyris does not trigger Dragon Kindle');
  assert.equal(res.exceedPowWithBoost, 5, 'Ember Bolt 4 + Exceed +1 POW');
  assert.equal(res.exceedSpdWithBoost, 6, 'Ember Bolt 4 + Magic Potion +1 SPD + Exceed +1 SPD');
  assert.equal(res.potionExpiredToGauge, true, 'Magic Potion expires to Gauge at start of next turn');
});

test('Gilius Thunderhead: Special/Ultra GRD/ARM (Option A), non-Stun wasHit +2/+3 POW (even on 0 dmg), Stun skips counter, Storm Brace -> Gauge', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    // 1) Innate defending Special gets +1 ARM/+1 GRD and initiating gets +1 GRD (+0 ARM); Normals unaffected.
    const e1 = new Engine('tyris', 'gilius', () => 0.5);
    const ty1 = e1.P('p1'), gil1 = e1.P('p2');
    ty1.pos = 2; gil1.pos = 4; // dist 2 (Battle-Axe Cleave has movementImmune + R1-2 + SPD 2)
    const stormBrace = Engine.createCardInstance('gilius', 'gilius_storm_brace', () => e1.nextUid());
    gil1.boostsInPlay.push({ card: stormBrace }); // +2 ARM -> defending Cleave has 1 + 2 + 1 = 4 ARM, 5 + 1 = 6 GRD
    const battleAxe = Engine.createCardInstance('gilius', 'gilius_battle_axe_cleave', () => e1.nextUid()); // base 4 POW, 2 SPD, 1 ARM, 5 GRD
    const previewDef = SimulateStrikePreview.run(e1.getInformationSet('p2'), battleAxe, { isInitiator: false });
    const previewDefFocus = SimulateStrikePreview.run(e1.getInformationSet('p2'), Engine.createCardInstance('gilius', 'focus', () => e1.nextUid()), { isInitiator: false });
    const previewInit = SimulateStrikePreview.run(e1.getInformationSet('p2'), battleAxe, { isInitiator: true });
    const previewInitFocus = SimulateStrikePreview.run(e1.getInformationSet('p2'), Engine.createCardInstance('gilius', 'focus', () => e1.nextUid()), { isInitiator: true });

    const tyEmber = Engine.createCardInstance('tyris', 'tyris_ember_bolt', () => e1.nextUid()); // R2-5, POW 4, SPD 4, Hit: Push 1 (blocked by movementImmune -> 0 dmg!)
    const oppLifeBefore = ty1.life;
    const gilLifeBefore = gil1.life;
    let gen = e1.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: tyEmber, ex: false },
      defenderSel: { card: battleAxe, ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) step = gen.next(false);

    // 2) Exceed Special gets +1 ARM/+1 GRD both initiating and defending; Stunned skips counter (+0 damage back)
    const e2 = new Engine('ryu', 'gilius', () => 0.5);
    const ryu2 = e2.P('p1'), gil2 = e2.P('p2');
    ryu2.pos = 2; gil2.pos = 4; // dist 2 (Spike R2-3)
    gil2.exceeded = true;
    const headbutt = Engine.createCardInstance('gilius', 'gilius_dwarven_headbutt', () => e2.nextUid()); // Exceed: 2 ARM, 4 GRD
    const previewExDef = SimulateStrikePreview.run(e2.getInformationSet('p2'), headbutt, { isInitiator: false });
    const previewExInit = SimulateStrikePreview.run(e2.getInformationSet('p2'), headbutt, { isInitiator: true });
    const previewExFocus = SimulateStrikePreview.run(e2.getInformationSet('p2'), Engine.createCardInstance('gilius', 'focus', () => e2.nextUid()), { isInitiator: true });
    const axeCleave = Engine.createCardInstance('gilius', 'gilius_battle_axe_cleave', () => e2.nextUid()); // SPD 2, R1-2
    const ryuSpike = Engine.createCardInstance('ryu', 'spike', () => e2.nextUid()); // R2-3, POW 5, SPD 3, Ignore Guard & Armor -> faster & Stuns Gilius!
    const ryu2LifeBefore = ryu2.life;
    gen = e2.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: ryuSpike, ex: false },
      defenderSel: { card: axeCleave, ex: false },
      gaugePay: {},
    });
    step = gen.next();
    while (!step.done) step = gen.next(false);

    return {
      defArm: previewDef.effectiveStats.arm,
      defGrd: previewDef.effectiveStats.grd,
      defFocusArm: previewDefFocus.effectiveStats.arm,
      defFocusGrd: previewDefFocus.effectiveStats.grd,
      initArm: previewInit.effectiveStats.arm,
      initGrd: previewInit.effectiveStats.grd,
      initFocusArm: previewInitFocus.effectiveStats.arm,
      initFocusGrd: previewInitFocus.effectiveStats.grd,
      gilDamageTaken: gilLifeBefore - gil1.life,
      oppDamageTakenFrom0DmgHit: oppLifeBefore - ty1.life, // Battle-Axe Cleave 4 + 2 (wasHit) = 6 POW!
      stormBraceToGauge: gil1.gauge.some(c => c.key === 'gilius_storm_brace'),
      exDefArm: previewExDef.effectiveStats.arm,
      exDefGrd: previewExDef.effectiveStats.grd,
      exInitArm: previewExInit.effectiveStats.arm,
      exInitGrd: previewExInit.effectiveStats.grd,
      exFocusArm: previewExFocus.effectiveStats.arm,
      exFocusGrd: previewExFocus.effectiveStats.grd,
      ryu2DamageWhenStunned: ryu2LifeBefore - ryu2.life,
    };
  })()`);

  assert.equal(res.defArm, 4, 'Defending Battle-Axe Cleave gets +1 ARM (1 + 2 Storm Brace + 1 Innate = 4)');
  assert.equal(res.defGrd, 6, 'Defending Battle-Axe Cleave gets +1 GRD (5 -> 6)');
  assert.equal(res.defFocusArm, 4, 'Defending Focus Normal (2 base + 2 Storm Brace = 4 ARM) gets +0 from Gilius passive');
  assert.equal(res.defFocusGrd, 5, 'Defending Focus Normal (base 5 GRD) unaffected');
  assert.equal(res.initArm, 3, 'Initiating Innate Battle-Axe Cleave gets +0 ARM (1 + 2 Storm Brace = 3)');
  assert.equal(res.initGrd, 6, 'Initiating Innate Battle-Axe Cleave gets +1 GRD (5 -> 6)');
  assert.equal(res.initFocusArm, 4, 'Initiating Focus Normal (2 base + 2 Storm Brace = 4 ARM) gets +0 from Gilius passive');
  assert.equal(res.initFocusGrd, 5, 'Initiating Focus Normal (base 5 GRD) unaffected');
  assert.equal(res.gilDamageTaken, 0, '4 ARM fully absorbs Tyris Ember Bolt 4 POW -> 0 damage');
  assert.equal(res.oppDamageTakenFrom0DmgHit, 6, 'Surviving 0-dmg hit still triggers Gilius +2 POW retaliation (4 -> 6)');
  assert.equal(res.stormBraceToGauge, true, 'Storm Brace boost goes to Gauge after being hit this Strike');
  assert.equal(res.exDefArm, 2, 'Exceeded defending Dwarven Headbutt gains +1 ARM (1 -> 2)');
  assert.equal(res.exDefGrd, 4, 'Exceeded defending Dwarven Headbutt gains +1 GRD (3 -> 4)');
  assert.equal(res.exInitArm, 2, 'Exceeded initiating Dwarven Headbutt gains +1 ARM (1 -> 2)');
  assert.equal(res.exInitGrd, 4, 'Exceeded initiating Dwarven Headbutt gains +1 GRD (3 -> 4)');
  assert.equal(res.exFocusArm, 2, 'Exceeded Focus Normal (base 2 ARM) unaffected');
  assert.equal(res.exFocusGrd, 5, 'Exceeded Focus Normal (base 5 GRD) unaffected');
  assert.equal(res.ryu2DamageWhenStunned, 0, 'Stunned Gilius skips counter-swing');
});

test('Death Adder: R1 Special/Ultra Ignore Armor (+2 POW Exceeded), Before: Close/Push dynamic grant & revocation parity in Engine & Preview, Pull never past', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    // 1) Engine + Preview dynamic Before: Close 2 from dist 3 -> dist 1 grants R1 Ignore Armor (and Exceed +2 POW)
    const e1 = new Engine('deathadder', 'ryu', () => 0.5);
    const da1 = e1.P('p1'), ryu1 = e1.P('p2');
    da1.pos = 2; ryu1.pos = 5; // dist 3
    da1.exceeded = true;
    const charge = Engine.createCardInstance('deathadder', 'deathadder_axe_shoulder_charge', () => e1.nextUid());
    const previewCharge = SimulateStrikePreview.run(e1.getInformationSet('p1'), charge, { isInitiator: true });
    const ryuFocus = Engine.createCardInstance('ryu', 'focus', () => e1.nextUid()); // 3 ARM!
    const ryuLifeBefore = ryu1.life;
    let gen = e1.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: charge, ex: false },
      defenderSel: { card: ryuFocus, ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) step = gen.next(false);

    // 2) Inverse revocation check: if opponent attacks at R1 with Assault (Before: Close 2 doesn't push, wait: test R1 -> R2 Before: Retreat!)
    // Use Death Adder at R1 vs Kenshi/Ryu? Or Death Adder holding Normal vs Special at R1:
    // Actually test Death Adder holding Assault Normal at R1 -> must NOT have Ignore Armor!
    const e2 = new Engine('deathadder', 'ryu', () => 0.5);
    const da2 = e2.P('p1'), ryu2 = e2.P('p2');
    da2.pos = 4; ryu2.pos = 5; // dist 1
    const normSweep = Engine.createCardInstance('deathadder', 'sweep', () => e2.nextUid());
    const overhead = Engine.createCardInstance('deathadder', 'deathadder_golden_axe_overhead', () => e2.nextUid());
    const previewNormR1 = SimulateStrikePreview.run(e2.getInformationSet('p1'), normSweep, { isInitiator: true });
    const previewSpecR1 = SimulateStrikePreview.run(e2.getInformationSet('p1'), overhead, { isInitiator: true });
    da2.pos = 3; ryu2.pos = 5; // dist 2
    const previewSpecR2 = SimulateStrikePreview.run(e2.getInformationSet('p1'), overhead, { isInitiator: true });

    // 3) Pull 2 (not past you): at dist 1, pulling 2 keeps opponent in front (dist 1), never crosses over
    const e3 = new Engine('deathadder', 'ryu', () => 0.5);
    const da3 = e3.P('p1'), ryu3 = e3.P('p2');
    da3.pos = 4; ryu3.pos = 5;
    e3.pullTowardWithoutPassing(ryu3, da3, 2);
    const ryu3PosAfter = ryu3.pos;

    return {
      previewChargeIgnoreArmor: !!previewCharge.effectiveStats.ignoreArmor,
      previewChargePow: previewCharge.effectiveStats.pow,
      actualDamageThroughFocusArmor: ryuLifeBefore - ryu1.life, // Base 4 + Exceed R1 +2 = 6 ignoring Focus 3 ARM!
      normIgnoreArmorR1: !!previewNormR1.effectiveStats.ignoreArmor,
      specIgnoreArmorR1: !!previewSpecR1.effectiveStats.ignoreArmor,
      specIgnoreArmorR2: !!previewSpecR2.effectiveStats.ignoreArmor,
      ryu3PosAfter,
    };
  })()`);

  assert.equal(res.previewChargeIgnoreArmor, true, 'Preview detects R1 Ignore Armor after Axe Shoulder Charge Before: Close 2');
  assert.equal(res.previewChargePow, 6, 'Preview detects Exceed R1 +2 POW after Axe Shoulder Charge Before: Close 2');
  assert.equal(res.actualDamageThroughFocusArmor, 6, 'Engine deals full 6 damage ignoring Focus 3 ARM after Before: Close 2');
  assert.equal(res.normIgnoreArmorR1, false, 'Normals do NOT receive Death Adder R1 Ignore Armor');
  assert.equal(res.specIgnoreArmorR1, true, 'Specials at R1 receive Ignore Armor');
  assert.equal(res.specIgnoreArmorR2, false, 'Specials at R2 do NOT receive Ignore Armor');
  assert.equal(res.ryu3PosAfter, 5, 'Pull toward without passing never pulls dist-1 foe past Death Adder');
});

test('Engine & Preview parity: Before: Retreat out of R1 revokes Death Adder R1 Ignore Armor cleanly', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('deathadder', 'ryu', () => 0.5);
    const da = e.P('p1'), ryu = e.P('p2');
    da.pos = 4; ryu.pos = 5; // dist 1
    // Custom test special with Before: Retreat 1 to verify R1 -> R2 revocation in both Preview and Engine
    const testRetreatCard = {
      key: 'test_da_retreat',
      name: 'Test Retreat Strike',
      type: 'special',
      owner: 'deathadder',
      range: [1, 3],
      pow: 4,
      spd: 4,
      arm: 0,
      grd: 2,
      hooks: {
        before(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1); },
      },
    };
    const prev = SimulateStrikePreview.run(e.getInformationSet('p1'), testRetreatCard, { isInitiator: true });
    const focus = Engine.createCardInstance('ryu', 'focus', () => e.nextUid()); // 3 ARM
    const ryuLifeBefore = ryu.life;
    const gen = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: testRetreatCard, ex: false },
      defenderSel: { card: focus, ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) step = gen.next(false);
    return {
      previewIgnoreArmorAfterRetreat: !!prev.effectiveStats.ignoreArmor,
      actualDamageThroughFocusArmor: ryuLifeBefore - ryu.life, // 4 POW - 2 ARM (Focus) = 2 (not 4!)
    };
  })()`);

  assert.equal(res.previewIgnoreArmorAfterRetreat, false, 'Preview revokes R1 Ignore Armor after retreating to R2');
  assert.equal(res.actualDamageThroughFocusArmor, 2, 'Engine revokes R1 Ignore Armor after retreating to R2 (Focus 2 ARM blocks 2 of 4 POW)');
});

test('Czech localization covers all 4 Golden Axe fighters and all 28 cards', () => {
  const { evalExpr } = loadGameSandbox();
  const missing = evalExpr(`(() => {
    I18n.setLang('cs');
    const out = [];
    for (const k of ['axbattler', 'tyris', 'gilius', 'deathadder']) {
      const c = CHARACTERS[k];
      if (I18n.charField(k, 'blurb', c.blurb) === c.blurb) out.push(k + '.blurb');
      if (I18n.charField(k, 'innateText', c.innateText) === c.innateText) out.push(k + '.innateText');
      if (I18n.charField(k, 'exceedText', c.exceedText) === c.exceedText) out.push(k + '.exceedText');
      for (const sp of c.specials) {
        if (sp.text && I18n.cardText(sp, sp.text) === sp.text) out.push(sp.key + '.text');
        if (sp.boostText && I18n.cardBoostText(sp, sp.boostText) === sp.boostText) out.push(sp.key + '.boostText');
      }
    }
    I18n.setLang('en');
    return out;
  })()`);
  assert.deepEqual(JSON.parse(JSON.stringify(missing)), []);
});

test('Modern Planner AI (Layer 2 + Layer 3) and headless matches run cleanly for all 4 Golden Axe fighters', () => {
  const { evalExpr } = loadGameSandbox();
  const globals = evalExpr('({ Engine, CHARACTERS, NORMALS, GG_NORMALS, SimulateStrikePreview })');

  for (let i = 0; i < GA_KEYS.length; i++) {
    const f1 = GA_KEYS[i];
    const f2 = GA_KEYS[(i + 1) % GA_KEYS.length];
    const e = new globals.Engine(f1, f2, { silent: true, seed: 1101 + i });
    e.draw(e.P('p1'), 5);
    e.draw(e.P('p2'), 5);
    const infoSet = e.getInformationSet('p1');

    const eq = solveStrike(infoSet, globals as any, {
      mode: 'waterfill',
      actorInitiates: true,
      seed: 121 + i,
      maxIterations: 20,
    });
    assert.ok(eq && eq.actions.length > 0, `${f1} vs ${f2}: Layer 2 strike solver returns legal actions`);

    const plan = planNeutralTurn(infoSet, globals as any, { seed: 131 + i, rollouts: 12 });
    assert.ok(plan && plan.chosenMacro && plan.chosenMacro.actionId, `${f1} vs ${f2}: Layer 3 IS-MCTS returns a legal macro`);

    const match = globals.Engine.runHeadlessMatch(f1, f2, { seed: 1200 + i, maxTurns: 120 });
    assert.ok(match && match.turns > 0, `${f1} vs ${f2}: headless match completes cleanly`);
  }
});

test('Golden Axe mechanics, Preview hints, Hostile Boost ownership, and Modern Planner parity invariants', () => {
  const { evalExpr } = loadGameSandbox();
  const globals = evalExpr('({ Engine, CHARACTERS, NORMALS, GG_NORMALS, SimulateStrikePreview })');
  const { Engine, CHARACTERS, SimulateStrikePreview } = globals;

  // 1) Tyris Hostile Boost ownership parity (Faust Snip Snip Snip attached to Tyris)
  {
    const e = new Engine('faust', 'tyris', { silent: false, seed: 701 });
    const faust = e.P('p1'), ty = e.P('p2');
    faust.pos = 2; ty.pos = 6;
    ty.exceeded = true;
    const snip = Engine.createCardInstance('faust', 'faust_snip_snip_snip', () => e.nextUid());
    ty.boostsInPlay.push({ card: snip, ownerId: 'p1', _sustainOnce: true });
    const ember = Engine.createCardInstance('tyris', 'tyris_ember_bolt', () => e.nextUid());
    const prev = SimulateStrikePreview.run(e.getInformationSet('p2'), ember, { isInitiator: true });
    assert.equal(prev.effectiveStats.pow, 4, 'Hostile Boost must not grant Tyris Exceed +1 POW in Preview');
    assert.equal(prev.effectiveStats.spd, 4, 'Hostile Boost must not grant Tyris Exceed +1 SPD in Preview');
    const gaugeBefore = ty.gauge.length;
    const gen = e.resolveStrikeSteps({
      initiator: 'p2',
      attackerSel: { card: Engine.createCardInstance('tyris', 'grasp', () => e.nextUid()), ex: false },
      defenderSel: { card: Engine.createCardInstance('faust', 'gg_grasp', () => e.nextUid()), ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) step = gen.next(false);
    assert.equal(ty.gauge.length - gaugeBefore, 0, 'Hostile Boost must not trigger Dragon Kindle Gauge brew');
  }

  // 2) Strike Preview hints for Ax Battler (pushDrawCards) & Gilius (wasHit +2/+3 POW)
  {
    const eAx = new Engine('axbattler', 'ryu', { silent: true, seed: 702 });
    eAx.P('p1').pos = 3; eAx.P('p2').pos = 5;
    const slash = Engine.createCardInstance('axbattler', 'ax_broadsword_slash', () => eAx.nextUid());
    const pSlash = SimulateStrikePreview.run(eAx.getInformationSet('p1'), slash, { isInitiator: true });
    assert.ok(pSlash.effectsSummary.includes('Draw 1'), 'Broadsword Slash Preview shows Draw 1 from Broadsword Reach');
    assert.equal(pSlash.effectsSummary.filter((s: string) => s.includes('Draw 1')).length, 1, 'Draw 1 must not duplicate');

    eAx.P('p1').pos = 4; eAx.P('p2').pos = 5;
    const grasp = Engine.createCardInstance('axbattler', 'grasp', () => eAx.nextUid());
    const pGrasp = SimulateStrikePreview.run(eAx.getInformationSet('p1'), grasp, { isInitiator: true });
    assert.ok(pGrasp.effectsSummary.some((s: string) => s.includes('Push → Draw 1')), 'Ax Battler Grasp Preview hints Push -> Draw 1');

    const eAxImm = new Engine('axbattler', 'tager', { silent: true, seed: 702 });
    eAxImm.P('p1').pos = 4; eAxImm.P('p2').pos = 5;
    eAxImm.P('p2').boostsInPlay.push({ card: Engine.createCardInstance('tager', 'tager_spark_bolt', () => eAxImm.nextUid()), ownerId: 'p2' });
    const pGraspImm = SimulateStrikePreview.run(eAxImm.getInformationSet('p1'), Engine.createCardInstance('axbattler', 'grasp', () => eAxImm.nextUid()), { isInitiator: true });
    assert.equal(pGraspImm.effectiveStats.oppMovementImmune, true, 'effectiveStats.oppMovementImmune reflects active movementImmune boost');
    assert.ok(!pGraspImm.effectsSummary.some((s: string) => s.includes('Push → Draw 1')), 'movementImmune continuous boost suppresses Grasp Push -> Draw 1 hint');
    // Verify self_pull in Preview also respects oppMovementImmune
    const ePullImm = new Engine('tager', 'tager', { silent: true, seed: 702 });
    ePullImm.P('p1').pos = 2; ePullImm.P('p2').pos = 5; // dist 3
    ePullImm.P('p2').boostsInPlay.push({ card: Engine.createCardInstance('tager', 'tager_spark_bolt', () => ePullImm.nextUid()), ownerId: 'p2' });
    const pKot = SimulateStrikePreview.run(ePullImm.getInformationSet('p1'), Engine.createCardInstance('tager', 'tager_king_of_tager', () => ePullImm.nextUid()), { isInitiator: true });
    assert.equal(pKot.effectiveStats.oppMovementImmune, true, 'King of Tager Preview exposes oppMovementImmune');
    assert.equal(pKot.willWhiff, true, 'King of Tager self_pull cannot pull movementImmune opponent from Range 3');

    const eG = new Engine('gilius', 'ryu', { silent: true, seed: 703 });
    eG.P('p1').pos = 3; eG.P('p2').pos = 4;
    const cleave = Engine.createCardInstance('gilius', 'gilius_battle_axe_cleave', () => eG.nextUid());
    const pGInnInit = SimulateStrikePreview.run(eG.getInformationSet('p1'), cleave, { isInitiator: true });
    const pGInnDef = SimulateStrikePreview.run(eG.getInformationSet('p1'), cleave, { isInitiator: false });
    assert.ok(pGInnInit.effectsSummary.includes('If hit & not Stunned: +2 POW'), 'Gilius Innate initiating Preview shows +2 POW counter hint');
    assert.ok(pGInnDef.effectsSummary.includes('If hit & not Stunned: +2 POW'), 'Gilius Innate defending Preview shows +2 POW counter hint');
    const pGFocus = SimulateStrikePreview.run(eG.getInformationSet('p1'), Engine.createCardInstance('gilius', 'focus', () => eG.nextUid()), { isInitiator: false });
    assert.ok(!pGFocus.effectsSummary.some((s: string) => s.includes('If hit & not Stunned')), 'Gilius Normal Preview must not show +2 POW counter hint');
    eG.P('p1').exceeded = true;
    const pGExc = SimulateStrikePreview.run(eG.getInformationSet('p1'), cleave, { isInitiator: false });
    assert.ok(pGExc.effectsSummary.includes('If hit & not Stunned: +3 POW'), 'Gilius Exceeded Preview shows +3 POW counter hint');
  }

  // 3) Ax Battler grasp_move yield chooses Push for draw (+1) and avoids self-mill at deck=1
  {
    const e1 = new Engine('axbattler', 'ryu', { silent: true, seed: 704 });
    e1.P('p1').pos = 3; e1.P('p2').pos = 4;
    const req = { type: 'grasp_move', playerId: 'p1', min: 1, max: 2, forceDirection: null, thenPush: 0, edgePushDamage: 0, cardName: 'Grasp', cardKey: 'grasp' };
    const choiceSafe = resolveStrikeYield(e1, req as any, CHARACTERS) as any;
    assert.equal(choiceSafe.direction, 'retreat', 'Ax Battler Grasp chooses Push (retreat) for +1 card draw');

    const e2 = new Engine('axbattler', 'ryu', { silent: true, seed: 705 });
    e2.P('p1').pos = 3; e2.P('p2').pos = 4;
    e2.P('p1').reshuffleUsed = true;
    e2.P('p1').deck = [Engine.createCardInstance('axbattler', 'focus', () => e2.nextUid())];
    const choiceMill = resolveStrikeYield(e2, req as any, CHARACTERS) as any;
    assert.equal(choiceMill.direction, 'advance', 'Ax Battler avoids Push self-mill KO when reshuffleUsed && deck.length <= 1');
  }

  // 4) attackStatModsDynamicRange Live Range in PublicThreatProfile
  {
    const eDA = new Engine('ryu', 'deathadder', { silent: true, seed: 706 });
    const da = eDA.P('p2');
    da.exceeded = true;
    for (let g = 0; g < 6; g++) da.gauge.push(Engine.createCardInstance('deathadder', 'focus', () => eDA.nextUid()));
    const profDA = getPublicThreatProfile(da, CHARACTERS, eDA, eDA.P('p1'));
    assert.equal(profDA.maxPowByRange[2], 9, 'Exceeded Death Adder Crushing Judgment (7 + 2 after Close 2) threatens 9 POW at Range 2');
    assert.equal(profDA.maxPowByRange[3], 9, 'Exceeded Death Adder Crushing Judgment (7 + 2 after Close 2) threatens 9 POW at Range 3');
  }

  // 5) Gilius Storm Brace counterplay, Tyris Dive removal bonus, Death Adder Pull Boost R1 spike
  {
    const eG1 = new Engine('ryu', 'gilius', { silent: true, seed: 707 });
    eG1.P('p2').boostsInPlay.push({ card: Engine.createCardInstance('gilius', 'gilius_storm_brace', () => eG1.nextUid()), ownerId: 'p2' });
    const penStorm = scoreOpponentBoostCounterplay(eG1.P('p2'), 2, true, CHARACTERS.gilius);
    const eG2 = new Engine('ryu', 'gilius', { silent: true, seed: 708 });
    const plainArm = { key: '_plain_arm', name: 'Plain Arm', type: 'special', boost: { continuous: true, statMods: { arm: 2 } } };
    eG2.P('p2').boostsInPlay.push({ card: plainArm as any, ownerId: 'p2' });
    const penPlain = scoreOpponentBoostCounterplay(eG2.P('p2'), 2, true, CHARACTERS.gilius);
    assert.ok(penStorm < penPlain, `Storm Brace counterplay penalty (${penStorm}) must exceed plain +2 ARM (${penPlain})`);

    const eTy = new Engine('ryu', 'tyris', { silent: true, seed: 709 });
    eTy.P('p1').pos = 2; eTy.P('p2').pos = 4;
    const diveCard = Engine.createCardInstance('ryu', 'dive', () => eTy.nextUid());
    eTy.P('p1').hand = [diveCard, Engine.createCardInstance('ryu', 'assault', () => eTy.nextUid())];
    eTy.P('p2').boostsInPlay.push({ card: Engine.createCardInstance('tyris', 'tyris_amazon_saber', () => eTy.nextUid()), ownerId: 'p2' });
    const diveMacroTy = enumerateCanonicalNeutralMacros(eTy, 'p1', globals as any).find((m) => m.payload.type === 'boost' && m.payload.cardKey === 'dive');
    assert.ok(diveMacroTy, 'Dive macro must exist vs Tyris');
    const diveScoreTy = scoreNeutralActionQuick(eTy, 'p1', diveMacroTy!, globals as any);

    const ePlain = new Engine('ryu', 'axbattler', { silent: true, seed: 710 });
    ePlain.P('p1').pos = 2; ePlain.P('p2').pos = 4;
    const diveCard2 = Engine.createCardInstance('ryu', 'dive', () => ePlain.nextUid());
    ePlain.P('p1').hand = [diveCard2, Engine.createCardInstance('ryu', 'assault', () => ePlain.nextUid())];
    ePlain.P('p2').boostsInPlay.push({ card: Engine.createCardInstance('axbattler', 'ax_chicken_leg_bizarrian', () => ePlain.nextUid()), ownerId: 'p2' });
    const diveMacroAx = enumerateCanonicalNeutralMacros(ePlain, 'p1', globals as any).find((m) => m.payload.type === 'boost' && m.payload.cardKey === 'dive');
    assert.ok(diveMacroAx, 'Dive macro must exist vs Ax Battler');
    const diveScoreAx = scoreNeutralActionQuick(ePlain, 'p1', diveMacroAx!, globals as any);
    assert.ok(diveScoreTy > diveScoreAx, `Dive vs Tyris Sustained Boost (${diveScoreTy.toFixed(2)}) must outscore Dive vs plain +1 POW (${diveScoreAx.toFixed(2)})`);

    const eDA = new Engine('deathadder', 'ryu', { silent: true, seed: 711 });
    eDA.P('p1').exceeded = true;
    const chokeSlam = Engine.createCardInstance('deathadder', 'deathadder_tyrants_choke_slam', () => eDA.nextUid());
    const shockwave = Engine.createCardInstance('deathadder', 'deathadder_golden_axe_shockwave', () => eDA.nextUid());
    const vChokeDist1 = estimateQuickBoostValue(chokeSlam, eDA.P('p1'), eDA.P('p2'), 1, eDA, CHARACTERS.deathadder);
    const vChokeDist3 = estimateQuickBoostValue(chokeSlam, eDA.P('p1'), eDA.P('p2'), 3, eDA, CHARACTERS.deathadder);
    const vShockDist1 = estimateQuickBoostValue(shockwave, eDA.P('p1'), eDA.P('p2'), 1, eDA, CHARACTERS.deathadder);
    const vShockDist2 = estimateQuickBoostValue(shockwave, eDA.P('p1'), eDA.P('p2'), 2, eDA, CHARACTERS.deathadder);
    assert.ok(vChokeDist3 > vChokeDist1, `Choke Slam Pull-2 boost at Range 3 (${vChokeDist3}) must outscore Range 1 (${vChokeDist1})`);
    assert.ok(vShockDist2 > vShockDist1, `Shockwave Pull-1 boost at Range 2 (${vShockDist2}) must outscore Range 1 (${vShockDist1})`);
  }

  // 6) Zero-sum antisymmetry & ADR-0004 Information-Set Proxy isolation
  {
    const eSym = new Engine('axbattler', 'deathadder', { silent: true, seed: 712 });
    eSym.P('p1').pos = 2; eSym.P('p2').pos = 5;
    eSym.draw(eSym.P('p1'), 4);
    eSym.draw(eSym.P('p2'), 4);
    const v1 = evaluateNeutralState(eSym, 'p1', CHARACTERS);
    const v2 = evaluateNeutralState(eSym, 'p2', CHARACTERS);
    assert.ok(Math.abs(v1 + v2) < 1e-12, `Zero-sum antisymmetry violated: v1=${v1}, v2=${v2}`);

    const realOpp = eSym.P('p2');
    const guardedOpp = new Proxy(realOpp, {
      get(target, prop) {
        if (prop === 'hand' || prop === 'deck') {
          throw new Error(`ADR-0004 violation: read opp.${String(prop)} during getPublicThreatProfile`);
        }
        return (target as any)[prop];
      },
    });
    const prof = getPublicThreatProfile(guardedOpp as any, CHARACTERS, eSym, eSym.P('p1'));
    assert.ok(prof.maxPowByRange[1] >= 1, 'getPublicThreatProfile succeeded without reading opp.hand or opp.deck');
  }
});
