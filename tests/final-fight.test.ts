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

const FF_KEYS = [
  'haggar',
  'cody',
  'guy',
  'maki',
  'poison',
  'hugo',
  'abigail',
  'sodom',
  'belger',
  'rolento',
] as const;

test('Final Fight roster registration (73 -> 83), 30-card decks, Core Rules season, portraits, and unique ranks 74-83', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const allStats = Object.keys(CHARACTERS).map(k => FighterPreview.computeFighterStats(k));
    const cplxRanks = new Set(allStats.map(s => s.complexity.rank));
    const diffRanks = new Set(allStats.map(s => s.difficulty.rank));
    const ffKeys = ['haggar', 'cody', 'guy', 'maki', 'poison', 'hugo', 'abigail', 'sodom', 'belger', 'rolento'];
    const out = {};
    for (const k of ffKeys) {
      const c = CHARACTERS[k];
      const e = new Engine(k, 'ryu', () => 0.5);
      const p1 = e.P('p1');
      const all = [...p1.hand, ...p1.deck];
      const st = FighterPreview.computeFighterStats(k);
      const normalCounts = {};
      for (const card of all) {
        if (card.type === 'normal') normalCounts[card.key] = (normalCounts[card.key] || 0) + 1;
      }
      out[k] = {
        mainDeckSize: all.length,
        isCustom: !!c.isCustom,
        isFinalFight: !!c.isFinalFight,
        isGoldenAxe: !!c.isGoldenAxe,
        isStreetFighter: !!c.isStreetFighter,
        isMortalKombat: !!c.isMortalKombat,
        season: st.season,
        seasonKey: st.seasonKey,
        seasonMechanic: st.seasonMechanic,
        exceedCost: c.exceedCost,
        specialCount: c.specials.length,
        normalTypesCount: Object.keys(normalCounts).length,
        normalTotal: Object.values(normalCounts).reduce((a, b) => a + b, 0),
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

  assert.equal(res.totalFighters, 94);
  assert.equal(res.uniqueCplxRanks, 94);
  assert.equal(res.uniqueDiffRanks, 94);

  const ffCplxRanks = new Set<number>();
  const ffDiffRanks = new Set<number>();
  for (const k of FF_KEYS) {
    const f = res.out[k];
    assert.equal(f.mainDeckSize, 30, `${k} must have 30 main deck cards`);
    assert.equal(f.specialCount, 7, `${k} must have 7 unique Specials/Ultras`);
    assert.equal(f.normalTypesCount, 8, `${k} must include all 8 base Normals`);
    assert.equal(f.normalTotal, 16, `${k} must have 16 Normal cards total`);
    assert.equal(f.isCustom, true);
    assert.equal(f.isFinalFight, true);
    assert.equal(f.isGoldenAxe, false);
    assert.equal(f.isStreetFighter, false);
    assert.equal(f.isMortalKombat, false);
    assert.equal(f.season, 'Final Fight');
    assert.equal(f.seasonKey, 'ff');
    assert.equal(f.seasonMechanic, 'Core Rules (No Season Mechanic)');
    assert.equal(f.hasPhoto, true);
    assert.equal(f.hasHeadshot, true);
    assert.equal(f.hasPopout, true);
    ffCplxRanks.add(f.cplxRank);
    ffDiffRanks.add(f.diffRank);
  }
  assert.deepEqual([...ffCplxRanks].sort((a, b) => a - b), [74, 75, 76, 77, 78, 79, 80, 81, 82, 83]);
  assert.deepEqual([...ffDiffRanks].sort((a, b) => a - b), [74, 75, 76, 77, 78, 79, 80, 81, 82, 83]);
  assert.equal(res.out.maki.exceedCost, 2);
  assert.equal(res.out.haggar.exceedCost, 4);
  assert.equal(res.out.hugo.exceedCost, 4);
  assert.equal(res.out.abigail.exceedCost, 4);
});

test('Mike Haggar: R1 ARM (+2 POW & Ignore Armor at edge in Exceed), edge-ward bonus Push/Pull, Double Lariat set-time option', () => {
  const { evalExpr } = loadGameSandbox();
  const globals = evalExpr('({ Engine, CHARACTERS, NORMALS, GG_NORMALS, SimulateStrikePreview })');
  const res = evalExpr(`(() => {
    // 1) Innate R1 Special +1 ARM, Exceed R1 at Space 9 (pos 8) +2 POW & Ignore Armor
    const e1 = new Engine('haggar', 'ryu', () => 0.5);
    const hag1 = e1.P('p1'), ryu1 = e1.P('p2');
    hag1.pos = 7; ryu1.pos = 8; // dist 1, opp at Space 9 (pos 8)
    const backbreaker = Engine.createCardInstance('haggar', 'haggar_backbreaker', () => e1.nextUid());
    const pBaseEdgeR1 = SimulateStrikePreview.run(e1.getInformationSet('p1'), backbreaker, { isInitiator: true });
    hag1.exceeded = true;
    const pExEdgeR1 = SimulateStrikePreview.run(e1.getInformationSet('p1'), backbreaker, { isInitiator: true });
    hag1.pos = 4; ryu1.pos = 5; // dist 1, NOT at edge
    const pExMidR1 = SimulateStrikePreview.run(e1.getInformationSet('p1'), backbreaker, { isInitiator: true });
    hag1.pos = 6; ryu1.pos = 8; // dist 2, opp at edge
    const axe = Engine.createCardInstance('haggar', 'haggar_violent_axe', () => e1.nextUid());
    const pExEdgeR2 = SimulateStrikePreview.run(e1.getInformationSet('p1'), axe, { isInitiator: true });

    // 2) specialHitBonusMoveTowardEdge: Backbreaker (Hit: Push 1) from pos 5 -> opp pos 6 pushes 1+1 = 2 toward pos 8 (Space 9)
    const e2 = new Engine('haggar', 'ryu', () => 0.5);
    const hag2 = e2.P('p1'), ryu2 = e2.P('p2');
    hag2.pos = 5; ryu2.pos = 6;
    const bb2 = Engine.createCardInstance('haggar', 'haggar_backbreaker', () => e2.nextUid());
    const ryuCross2 = Engine.createCardInstance('ryu', 'cross', () => e2.nextUid()); // R1-2, SPD 6? wait Backbreaker misses if Cross retreats! Use Grasp R1 SPD 3 vs BB SPD 3... wait initiate wins ties? No, tie is no-one stunned; use Sweep R1-3 SPD 2 GRD 2!
    const ryuSweep2 = Engine.createCardInstance('ryu', 'sweep', () => e2.nextUid());
    let gen = e2.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: bb2, ex: false },
      defenderSel: { card: ryuSweep2, ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) step = gen.next(false);
    const posAfterEdgePush = ryu2.pos;

    // 3) Double Lariat setTimeOption: lose 2 Life for +2 ARM (total 3+1=4 at R1) & Stun Immunity
    const e3 = new Engine('ryu', 'haggar', () => 0.5);
    const ryu3 = e3.P('p1'), hag3 = e3.P('p2');
    ryu3.pos = 3; hag3.pos = 4; // dist 1
    const dl = Engine.createCardInstance('haggar', 'haggar_double_lariat', () => e3.nextUid()); // POW 4, SPD 5 (+2 def = 7), GRD 3
    // Use Focus or Spike? Let's have Ryu attack faster with Assault? No, Assault SPD 5 < Double Lariat SPD 7.
    // Give Ryu Exceeded Spike or custom faster test attack POW 6 SPD 8 GRD 1 so Ryu hits first for 6 > GRD 3, testing Stun Immunity!
    const fastHeavy = {
      key: 'test_fast_heavy', name: 'Fast Heavy', type: 'normal', owner: 'ryu',
      range: [1, 2], pow: 6, spd: 8, arm: 0, grd: 1, hooks: {},
    };
    const hagLifeBefore = hag3.life;
    const ryuLifeBefore = ryu3.life;
    e3.applySetTimeOption(hag3, ryu3, dl);
    gen = e3.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: fastHeavy, ex: false },
      defenderSel: { card: dl, ex: false },
      gaugePay: {},
    });
    step = gen.next();
    while (!step.done) step = gen.next(false);

    return {
      baseEdgeArm: pBaseEdgeR1.effectiveStats.arm,
      baseEdgePow: pBaseEdgeR1.effectiveStats.pow,
      baseEdgeIgnoreArm: !!pBaseEdgeR1.effectiveStats.ignoreArmor,
      exEdgeArm: pExEdgeR1.effectiveStats.arm,
      exEdgePow: pExEdgeR1.effectiveStats.pow,
      exEdgeIgnoreArm: !!pExEdgeR1.effectiveStats.ignoreArmor,
      exMidPow: pExMidR1.effectiveStats.pow,
      exMidIgnoreArm: !!pExMidR1.effectiveStats.ignoreArmor,
      exEdgeR2Arm: pExEdgeR2.effectiveStats.arm,
      exEdgeR2Pow: pExEdgeR2.effectiveStats.pow,
      posAfterEdgePush,
      hagLifeLost: hagLifeBefore - hag3.life, // 2 cost + (6 POW - 4 ARM = 2 dmg) = 4
      ryuCounteredDmg: ryuLifeBefore - ryu3.life, // Double Lariat 4 POW hits back
    };
  })()`);

  assert.equal(res.baseEdgeArm, 1);
  assert.equal(res.baseEdgePow, 5);
  assert.equal(res.baseEdgeIgnoreArm, false);
  assert.equal(res.exEdgeArm, 1);
  assert.equal(res.exEdgePow, 7, 'Exceeded Haggar R1 at opp Space 9 gains +2 POW (5 -> 7)');
  assert.equal(res.exEdgeIgnoreArm, true, 'Exceeded Haggar R1 at opp Space 9 gains Ignore Armor');
  assert.equal(res.exMidPow, 5, 'No +2 POW when opponent is not at Space 1 or Space 9');
  assert.equal(res.exEdgeR2Arm, 0, 'Range 2 does not gain Haggar R1 +1 ARM');
  assert.equal(res.exEdgeR2Pow, 5, 'Range 2 does not gain Haggar R1 +2 POW');
  assert.equal(res.posAfterEdgePush, 8, 'Backbreaker Push 1 gets +1 toward Space 9 (pos 6 -> 8)');
  assert.equal(res.hagLifeLost, 4, 'Double Lariat pays 2 Life and gains +2 ARM (1 + 1 R1 + 2 = 4 ARM vs 6 POW = 2 dmg)');
  assert.equal(res.ryuCounteredDmg, 4);

  // Verify explicit Stun Immunity when netDamage >= GRD (POW 8 vs Double Lariat ARM 4 = 4 netDmg >= GRD 3) + Layer 2 availability
  const stunTest = evalExpr(`(() => {
    const e = new Engine('ryu', 'haggar', () => 0.5);
    const ryu = e.P('p1'), hag = e.P('p2');
    ryu.pos = 3; hag.pos = 4;
    const dl = Engine.createCardInstance('haggar', 'haggar_double_lariat', () => e.nextUid());
    const megaHit = {
      key: 'test_mega_hit', name: 'Mega Hit', type: 'normal', owner: 'ryu',
      range: [1, 2], pow: 8, spd: 9, arm: 0, grd: 0, hooks: {},
    };
    const ryuBefore = ryu.life;
    e.applySetTimeOption(hag, ryu, dl);
    const gen = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: megaHit, ex: false },
      defenderSel: { card: dl, ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) step = gen.next(false);
    const eLow = new Engine('haggar', 'ryu', () => 0.5);
    eLow.P('p1').life = 2;
    eLow.P('p1').pos = 4; eLow.P('p2').pos = 5;
    eLow.P('p1').hand.push(Engine.createCardInstance('haggar', 'haggar_double_lariat', () => eLow.nextUid()));
    const eHigh = new Engine('haggar', 'ryu', () => 0.5);
    eHigh.P('p1').life = 10;
    eHigh.P('p1').pos = 4; eHigh.P('p2').pos = 5;
    eHigh.P('p1').hand.push(Engine.createCardInstance('haggar', 'haggar_double_lariat', () => eHigh.nextUid()));
    return {
      ryuDamageTakenWithStunImmune: ryuBefore - ryu.life,
      infoLow: eLow.getInformationSet('p1'),
      infoHigh: eHigh.getInformationSet('p1'),
    };
  })()`);
  assert.equal(stunTest.ryuDamageTakenWithStunImmune, 4, 'Stun Immunity allows Double Lariat to strike back even after taking 4 net damage >= 3 GRD');

  const eqHigh = solveStrike(stunTest.infoHigh, globals as any, { mode: 'waterfill', actorInitiates: true, seed: 41, maxIterations: 15 });
  const eqLow = solveStrike(stunTest.infoLow, globals as any, { mode: 'waterfill', actorInitiates: true, seed: 42, maxIterations: 15 });
  assert.ok(eqHigh.actions.some((a) => a.id === 'single:haggar_double_lariat+o'), 'Layer 2 enumerates Double Lariat +o when life > 2');
  assert.ok(!eqLow.actions.some((a) => a.id === 'single:haggar_double_lariat+o'), 'Layer 2 omits Double Lariat +o when life <= 2');
});

test('Cody Travers: Action (1 Force) Move + Strike momentum bonus (Base & Exceed), excluded on Normals/without Action, Dead End Irony Boost', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('cody', 'ryu', () => 0.5);
    const cody = e.P('p1'), ryu = e.P('p2');
    cody.pos = 2; ryu.pos = 5;
    const ruffian = Engine.createCardInstance('cody', 'cody_ruffian_kick', () => e.nextUid());
    const sweep = Engine.createCardInstance('cody', 'sweep', () => e.nextUid());
    const beforeActSpecial = SimulateStrikePreview.run(e.getInformationSet('p1'), ruffian, { isInitiator: true });
    // Take Cody's Character Action (1 Force: Move 1, then Strike)
    const forceCard = Engine.createCardInstance('cody', 'cross', () => e.nextUid());
    cody.hand.push(forceCard);
    const actRes = e.applyNeutralStep('p1', { type: 'action', direction: 'advance', forceUids: [forceCard.uid], followUpStrike: true });
    const afterActBaseSpecial = SimulateStrikePreview.run(e.getInformationSet('p1'), ruffian, { isInitiator: true });
    const afterActNormal = SimulateStrikePreview.run(e.getInformationSet('p1'), sweep, { isInitiator: true });
    cody.exceeded = true;
    const afterActExSpecial = SimulateStrikePreview.run(e.getInformationSet('p1'), ruffian, { isInitiator: true });

    // Starting Cody's next turn resets actionStrikeThisTurn
    e.beginTurn('p1');
    const afterEndTurn = SimulateStrikePreview.run(e.getInformationSet('p1'), ruffian, { isInitiator: true });

    // Dead End Irony Boost: Move 1, then Strike
    const dei = Engine.createCardInstance('cody', 'cody_dead_end_irony', () => e.nextUid());
    cody.hand.push(dei);
    const bRes = e.playBoost(cody, ryu, dei.uid, [], { moveDirection: 'advance' });

    return {
      actOk: !!actRes.ok,
      actNeedsStrike: !!actRes.needsStrike,
      actionCost: CHARACTERS.cody.actionForceCost,
      beforePow: beforeActSpecial.effectiveStats.pow,
      afterBasePow: afterActBaseSpecial.effectiveStats.pow,
      afterBaseSpd: afterActBaseSpecial.effectiveStats.spd,
      normalPow: afterActNormal.effectiveStats.pow,
      afterExPow: afterActExSpecial.effectiveStats.pow,
      afterExSpd: afterActExSpecial.effectiveStats.spd,
      afterResetPow: afterEndTurn.effectiveStats.pow,
      deiTriggersStrike: !!(bRes && bRes.triggersStrike),
    };
  })()`);

  assert.equal(res.actOk, true);
  assert.equal(res.actNeedsStrike, true);
  assert.equal(res.actionCost, 1);
  assert.equal(res.beforePow, 5);
  assert.equal(res.afterBasePow, 6, 'Cody Base gains +1 POW on his Action Strike');
  assert.equal(res.afterBaseSpd, 3);
  assert.equal(res.normalPow, 6, 'Normals do not gain Cody Action-Strike bonus');
  assert.equal(res.afterExPow, 7, 'Cody Exceed gains +2 POW on his Action Strike');
  assert.equal(res.afterExSpd, 3);
  assert.equal(res.afterResetPow, 5, 'Turn end resets actionStrikeThisTurn');
  assert.equal(res.deiTriggersStrike, true);
});

test('Guy: once-per-Strike pass-through Draw 1 (+1 POW in Exceed), Tornado Sweep sideSwapped +2 POW, Action Advance 1/2', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    // 1) Action Advance 1 in Base passes opponent from pos 3 to 5, scales to Advance 2 in Exceed; Czech label Postup 1 / Postup 2
    const e1 = new Engine('guy', 'ryu', () => 0.5);
    const guy1 = e1.P('p1'), ryu1 = e1.P('p2');
    guy1.pos = 3; ryu1.pos = 4;
    const baseLabelEn = CHARACTERS.guy.action.label(guy1);
    I18n.setLang('cs');
    const baseLabelCs = I18n.charField('guy', 'actionLabel', baseLabelEn);
    I18n.setLang('en');
    CHARACTERS.guy.action.resolve(e1, guy1, ryu1);
    const posAfterBaseAct = guy1.pos; // 3 -> 5 (pass through 4)
    guy1.exceeded = true;
    const exLabelEn = CHARACTERS.guy.action.label(guy1);
    I18n.setLang('cs');
    const exLabelCs = I18n.charField('guy', 'actionLabelExceeded', '') || I18n.charField('guy', 'actionLabel', exLabelEn);
    I18n.setLang('en');
    guy1.pos = 3; ryu1.pos = 5; // dist 2 -> Advance 2 lands on 6 (pass through 5)
    CHARACTERS.guy.action.resolve(e1, guy1, ryu1);
    const posAfterExAct = guy1.pos;

    // 2) Pass-through Strike with Exceed + Tornado Sweep sideSwapped +2 POW + once-per-Strike cap
    const e2 = new Engine('guy', 'ryu', () => 0.5);
    const guy2 = e2.P('p1'), ryu2 = e2.P('p2');
    guy2.pos = 2; ryu2.pos = 4; // dist 2: Advance 3 crosses pos 4 and lands at pos 6 (dist 2, in range [1,2])
    guy2.exceeded = true;
    const handBefore = guy2.hand.length;
    const bushinFlip = Engine.createCardInstance('guy', 'guy_bushin_flip', () => e2.nextUid()); // Before: Advance 3 -> crosses ryu, SPD 5
    const oppDive = Engine.createCardInstance('ryu', 'dive', () => e2.nextUid()); // SPD 4, ARM 0, GRD 3
    const ryuLifeBefore = ryu2.life;
    let gen = e2.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: bushinFlip, ex: false },
      defenderSel: { card: oppDive, ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) step = gen.next(false);
    const handDeltaFlip = guy2.hand.length - handBefore;
    const flipDmg = ryuLifeBefore - ryu2.life; // 4 + 1 (Exceed pass-through) vs Block ARM? Block has 0 ARM -> 5 POW!

    // Tornado Sweep after manual pass-through in same Strike
    const e3 = new Engine('guy', 'ryu', () => 0.5);
    const guy3 = e3.P('p1'), ryu3 = e3.P('p2');
    guy3.pos = 3; ryu3.pos = 4;
    const handBefore3 = guy3.hand.length;
    const testPassTornado = {
      key: 'guy_tornado_sweep', name: 'Tornado Sweep', type: 'special', owner: 'guy',
      range: [1, 2], pow: 3, spd: 6, arm: 0, grd: 1,
      hooks: {
        before(ctx) {
          ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); // first pass
          ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); // shouldn't draw twice (cap = 1)
          ctx.sideSwapped = true;
        },
        bonusIfSideSwapped: { pow: 2 },
      },
    };
    const ryu3Before = ryu3.life;
    gen = e3.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: testPassTornado, ex: false },
      defenderSel: { card: Engine.createCardInstance('ryu', 'dive', () => e3.nextUid()), ex: false },
      gaugePay: {},
    });
    step = gen.next();
    while (!step.done) step = gen.next(false);

    return {
      baseLabelEn, baseLabelCs, posAfterBaseAct,
      exLabelEn, exLabelCs, posAfterExAct,
      handDeltaFlip, flipDmg,
      tornadoDrawDelta: guy3.hand.length - handBefore3,
      tornadoDmg: ryu3Before - ryu3.life, // 3 + 2 sideSwapped = 5!
    };
  })()`);

  assert.equal(res.baseLabelEn, 'Advance 1');
  assert.equal(res.baseLabelCs, 'Postup 1');
  assert.equal(res.posAfterBaseAct, 5, 'Base Advance 1 moves past adjacent opponent');
  assert.equal(res.exLabelEn, 'Advance 2');
  assert.equal(res.exLabelCs, 'Postup 2');
  assert.equal(res.posAfterExAct, 6, 'Exceeded Advance 2 moves 2 spaces past dist-2 opponent');
  assert.equal(res.handDeltaFlip, 1, 'Pass-through Strike draws 1 card');
  assert.equal(res.flipDmg, 5, 'Exceeded pass-through grants +1 POW (Bushin Flip 4 -> 5)');
  assert.equal(res.tornadoDrawDelta, 1, 'Multiple pass-throughs in a single Strike still draw only once');
  assert.equal(res.tornadoDmg, 5, 'Tornado Sweep deals 3 + 2 = 5 POW when sideSwapped');
});

test('Maki Genryusai: 2-Gauge Exceed, R2-3 Exceeded initiator +1/+1, Shadow Step after-Strike Retreat 1 prompt gating', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    // 1) Genko (Before: Advance 2) sets movedThisStrike = true -> yields optional_retreat (Shadow Step)
    const e1 = new Engine('maki', 'ryu', () => 0.5);
    const m1 = e1.P('p1'), r1 = e1.P('p2');
    m1.pos = 3; r1.pos = 5; // dist 2
    m1.exceeded = true;
    const hassou = Engine.createCardInstance('maki', 'maki_hassoukyaku', () => e1.nextUid()); // R2-3: 4 POW, 4 SPD
    const prevR2 = SimulateStrikePreview.run(e1.getInformationSet('p1'), hassou, { isInitiator: true });
    m1.pos = 4; r1.pos = 5; // dist 1 -> no Exceed R2-3 bonus
    const prevR1 = SimulateStrikePreview.run(e1.getInformationSet('p1'), hassou, { isInitiator: true });

    // 2) Strike with Reppukyaku (Before: Close 1 -> movedThisStrike = true) -> Shadow Step optional_retreat fires
    e1.pos = undefined; m1.pos = 2; r1.pos = 4;
    const reppu = Engine.createCardInstance('maki', 'maki_reppukyaku', () => e1.nextUid());
    const ryuBlock = Engine.createCardInstance('ryu', 'block', () => e1.nextUid());
    let sawShadowStep = false;
    let gen = e1.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: reppu, ex: false },
      defenderSel: { card: ryuBlock, ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) {
      if (step.value && step.value.type === 'optional_retreat' && /Shadow Step/.test(step.value.cardName || '')) {
        sawShadowStep = true;
        step = gen.next(true);
      } else {
        step = gen.next(false);
      }
    }
    const distAfterShadowStep = e1.range(m1, r1);

    // 3) Strike with Block (did NOT move) -> Shadow Step does NOT trigger
    const e2 = new Engine('maki', 'ryu', () => 0.5);
    e2.P('p1').pos = 3; e2.P('p2').pos = 5;
    let sawShadowStepNoMove = false;
    gen = e2.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: Engine.createCardInstance('maki', 'block', () => e2.nextUid()), ex: false },
      defenderSel: { card: Engine.createCardInstance('ryu', 'block', () => e2.nextUid()), ex: false },
      gaugePay: {},
    });
    step = gen.next();
    while (!step.done) {
      if (step.value && step.value.type === 'optional_retreat' && /Shadow Step/.test(step.value.cardName || '')) {
        sawShadowStepNoMove = true;
      }
      step = gen.next(false);
    }

    return {
      r2Pow: prevR2.effectiveStats.pow,
      r2Spd: prevR2.effectiveStats.spd,
      r1Pow: prevR1.effectiveStats.pow,
      r1Spd: prevR1.effectiveStats.spd,
      sawShadowStep,
      distAfterShadowStep,
      sawShadowStepNoMove,
    };
  })()`);

  assert.equal(res.r2Pow, 5);
  assert.equal(res.r2Spd, 5);
  assert.equal(res.r1Pow, 4);
  assert.equal(res.r1Spd, 4);
  assert.equal(res.sawShadowStep, true, 'Shadow Step optional_retreat offered when Maki moved during Strike');
  assert.equal(res.distAfterShadowStep, 4, 'Reppukyaku Close 1 (to dist 1) + Hit Retreat 2 (to dist 3) + Shadow Step Retreat 1 (to dist 4)');
  assert.equal(res.sawShadowStepNoMove, false, 'Shadow Step does not trigger if Maki did not move');
});

test('Poison: Range 2-4 initiator +1 SPD / Exceed +1/+1, Exceed set-time 1-Force 4-choice Range shift & Layer 2 enumeration', () => {
  const { evalExpr } = loadGameSandbox();
  const globals = evalExpr('({ Engine, CHARACTERS, NORMALS, GG_NORMALS, SimulateStrikePreview })');
  const res = evalExpr(`(() => {
    const e = new Engine('poison', 'ryu', () => 0.5);
    const p = e.P('p1'), ryu = e.P('p2');
    p.pos = 1; ryu.pos = 4; // dist 3
    const whip = Engine.createCardInstance('poison', 'poison_whip_of_love', () => e.nextUid()); // [2, 4], POW 4, SPD 4
    const baseInitR3 = SimulateStrikePreview.run(e.getInformationSet('p1'), whip, { isInitiator: true });
    const baseDefR3 = SimulateStrikePreview.run(e.getInformationSet('p1'), whip, { isInitiator: false });
    p.exceeded = true;
    const exInitR3 = SimulateStrikePreview.run(e.getInformationSet('p1'), whip, { isInitiator: true });

    // Choices check on Whip of Love [2,4] (all 4 choices: min_dec, min_inc, max_dec, max_inc)
    p.hand.push(whip, Engine.createCardInstance('poison', 'cross', () => e.nextUid()));
    const offerWhip = e.setTimeOptionFor(p, whip, true);

    // At dist 1, Whip of Love [2,4] only hits if min_dec shifts min range 2 -> 1!
    p.pos = 4; ryu.pos = 5; // dist 1
    const infoDist1 = e.getInformationSet('p1');
    const ryuLifeBefore = ryu.life;
    const whip2 = Engine.createCardInstance('poison', 'poison_whip_of_love', () => e.nextUid());
    const forceCard = Engine.createCardInstance('poison', 'focus', () => e.nextUid());
    p.hand.push(whip2, forceCard);
    e.applySetTimeOption(p, ryu, whip2, [forceCard.uid], 'min_dec');
    let gen = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: whip2, ex: false },
      defenderSel: { card: Engine.createCardInstance('ryu', 'sweep', () => e.nextUid()), ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) step = gen.next(false);

    return {
      baseInitSpd: baseInitR3.effectiveStats.spd,
      baseDefSpd: baseDefR3.effectiveStats.spd,
      exInitPow: exInitR3.effectiveStats.pow,
      exInitSpd: exInitR3.effectiveStats.spd,
      choiceKeys: (offerWhip && offerWhip.choices || []).map(c => c.key),
      whipHitAtDist1Dmg: ryuLifeBefore - ryu.life,
      infoDist1,
    };
  })()`);

  assert.equal(res.baseInitSpd, 5, 'Poison Base Range 2-4 initiator gains +1 SPD');
  assert.equal(res.baseDefSpd, 4, 'Defender does not gain Range 2-4 initiator +1 SPD');
  assert.equal(res.exInitPow, 5);
  assert.equal(res.exInitSpd, 5);
  assert.deepEqual(JSON.parse(JSON.stringify(res.choiceKeys)), ['min_dec', 'min_inc', 'max_dec', 'max_inc']);
  assert.equal(res.whipHitAtDist1Dmg, 4, 'min_dec shifts Whip of Love [2,4] to [1,4] so it connects at dist 1');

  const eq = solveStrike(res.infoDist1, globals as any, { mode: 'waterfill', actorInitiates: true, seed: 43, maxIterations: 15 });
  assert.ok(eq.actions.some((a) => a.id.includes('poison_whip_of_love') && a.id.includes('+o_min_dec')), 'Layer 2 enumerates +o_min_dec');
  assert.ok(eq.actions.some((a) => a.id.includes('poison_whip_of_love') && a.id.includes('+o_max_inc')), 'Layer 2 enumerates +o_max_inc');
});

test('Andore (Hugo): R1-2 ARM (+1 POW/+1 ARM in Exceed), Moonsault Press movementImmune, Exceed Close 2 & Draw 1', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('hugo', 'ryu', () => 0.5);
    const h = e.P('p1'), r = e.P('p2');
    h.pos = 1; r.pos = 3; // dist 2
    const palm = Engine.createCardInstance('hugo', 'hugo_palm_bomber', () => e.nextUid()); // 0 ARM base
    const baseR2 = SimulateStrikePreview.run(e.getInformationSet('p1'), palm, { isInitiator: true });
    h.pos = 0; r.pos = 3; // dist 3 -> no bonus
    const baseR3 = SimulateStrikePreview.run(e.getInformationSet('p1'), palm, { isInitiator: true });

    const handBeforeEx = h.hand.length;
    h.gauge.push(
      Engine.createCardInstance('hugo', 'cross', () => e.nextUid()),
      Engine.createCardInstance('hugo', 'dive', () => e.nextUid()),
      Engine.createCardInstance('hugo', 'focus', () => e.nextUid()),
      Engine.createCardInstance('hugo', 'sweep', () => e.nextUid())
    );
    e.doExceed(h);
    const distAfterEx = e.range(h, r); // Close 2 from dist 3 -> dist 1!
    const exHandDelta = h.hand.length - handBeforeEx;
    const exR1 = SimulateStrikePreview.run(e.getInformationSet('p1'), palm, { isInitiator: true });

    // Moonsault Press movementImmune blocks Push 2
    const moonsault = Engine.createCardInstance('hugo', 'hugo_moonsault_press', () => e.nextUid());
    const ryuHammer = Engine.createCardInstance('ryu', 'grasp', () => e.nextUid()); // Hit: Push 1..2? Test Ryu Rock Toss or direct push? Use Tyris ember_bolt!
    const posBeforePush = h.pos;
    e.pos = undefined; h.pos = 4; r.pos = 5;
    let gen = e.resolveStrikeSteps({
      initiator: 'p2',
      attackerSel: { card: Engine.createCardInstance('cody', 'cody_ruffian_kick', () => e.nextUid()), ex: false }, // SPD 3, Hit Push 2
      defenderSel: { card: moonsault, ex: false }, // SPD 2, movementImmune
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) step = gen.next(false);

    return {
      baseR2Arm: baseR2.effectiveStats.arm,
      baseR3Arm: baseR3.effectiveStats.arm,
      distAfterEx,
      exHandDelta,
      exR1Pow: exR1.effectiveStats.pow,
      exR1Arm: exR1.effectiveStats.arm,
      movedDespiteImmune: h.pos !== 4,
    };
  })()`);

  assert.equal(res.baseR2Arm, 1);
  assert.equal(res.baseR3Arm, 0);
  assert.equal(res.distAfterEx, 1, 'Hugo Exceed Closes 2 from dist 3 to dist 1');
  assert.equal(res.exHandDelta, 1, 'Hugo Exceed Draws 1');
  assert.equal(res.exR1Pow, 6);
  assert.equal(res.exR1Arm, 1);
  assert.equal(res.movedDespiteImmune, false, 'Moonsault Press prevents Push/Pull movement');
});

test('Abigail: Continuous Boost +2 POW / -1 SPD (min 0) in Base, sheds SPD penalty for +3 POW in Exceed', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('abigail', 'ryu', () => 0.5);
    const ab = e.P('p1'), ryu = e.P('p2');
    ab.pos = 3; ryu.pos = 4;
    const punch = Engine.createCardInstance('abigail', 'abigail_abigail_punch', () => e.nextUid()); // 6 POW, 1 SPD
    const bay = Engine.createCardInstance('abigail', 'abigail_bay_area_sunrise', () => e.nextUid()); // 5 POW, 3 SPD
    const baseNoBoost = SimulateStrikePreview.run(e.getInformationSet('p1'), bay, { isInitiator: true });

    // Place Continuous Boost (Tire Toss: +0~1 RNG, +1 POW -> bay gets +1 from boost + 2 from innate = +3 POW total, -1 SPD)
    const tire = Engine.createCardInstance('abigail', 'abigail_tire_toss', () => e.nextUid());
    ab.boostsInPlay.push({ card: tire });
    const baseBayBoosted = SimulateStrikePreview.run(e.getInformationSet('p1'), bay, { isInitiator: true });
    // Punch SPD 1 -> -1 => 0 (and verify 0-SPD card doesn't go negative)
    const basePunchBoosted = SimulateStrikePreview.run(e.getInformationSet('p1'), punch, { isInitiator: true });
    const zeroSpdTest = { ...punch, spd: 0, key: 'ab_zero_test' };
    const zeroSpdRes = CHARACTERS.abigail.attackStatMods(ab, zeroSpdTest);

    ab.exceeded = true;
    const exBayBoosted = SimulateStrikePreview.run(e.getInformationSet('p1'), bay, { isInitiator: true });
    return {
      noBoostPow: baseNoBoost.effectiveStats.pow,
      noBoostSpd: baseNoBoost.effectiveStats.spd,
      baseBayPow: baseBayBoosted.effectiveStats.pow,
      baseBaySpd: baseBayBoosted.effectiveStats.spd,
      basePunchSpd: basePunchBoosted.effectiveStats.spd,
      zeroSpdMod: zeroSpdRes.spd,
      exBayPow: exBayBoosted.effectiveStats.pow,
      exBaySpd: exBayBoosted.effectiveStats.spd,
    };
  })()`);

  assert.equal(res.noBoostPow, 5);
  assert.equal(res.noBoostSpd, 3);
  assert.equal(res.baseBayPow, 8, '5 base + 1 Tire Toss + 2 Abigail Base passive = 8 POW');
  assert.equal(res.baseBaySpd, 2, 'Abigail Base with Continuous Boost applies -1 SPD (3 -> 2)');
  assert.equal(res.basePunchSpd, 0, 'Abigail Punch SPD 1 -> 0');
  assert.equal(res.zeroSpdMod, 0, 'SPD penalty clamps at min 0');
  assert.equal(res.exBayPow, 9, '5 base + 1 Tire Toss + 3 Abigail Exceed passive = 9 POW');
  assert.equal(res.exBaySpd, 3, 'Abigail Exceed removes the -1 SPD penalty');
});

test('Sodom: Initiator Special/Ultra +1/+2 SPD at Range 2-3, +1/+2 POW at Range 1, 0 when defending or Range 4+', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('sodom', 'ryu', () => 0.5);
    const s = e.P('p1'), r = e.P('p2');
    const shiraha = Engine.createCardInstance('sodom', 'sodom_shiraha_catch', () => e.nextUid()); // 3 POW, 4 SPD, R1-3
    s.pos = 2; r.pos = 4; // dist 2
    const initR2Base = SimulateStrikePreview.run(e.getInformationSet('p1'), shiraha, { isInitiator: true });
    const defR2Base = SimulateStrikePreview.run(e.getInformationSet('p1'), shiraha, { isInitiator: false });
    s.pos = 3; r.pos = 4; // dist 1
    const initR1Base = SimulateStrikePreview.run(e.getInformationSet('p1'), shiraha, { isInitiator: true });
    s.exceeded = true;
    const initR1Ex = SimulateStrikePreview.run(e.getInformationSet('p1'), shiraha, { isInitiator: true });
    s.pos = 1; r.pos = 4; // dist 3
    const initR3Ex = SimulateStrikePreview.run(e.getInformationSet('p1'), shiraha, { isInitiator: true });
    s.pos = 0; r.pos = 4; // dist 4
    const initR4Ex = SimulateStrikePreview.run(e.getInformationSet('p1'), shiraha, { isInitiator: true });

    return {
      r2BaseSpd: initR2Base.effectiveStats.spd,
      r2BasePow: initR2Base.effectiveStats.pow,
      defR2Spd: defR2Base.effectiveStats.spd, // +2 from card hook only, 0 from Sodom innate
      r1BasePow: initR1Base.effectiveStats.pow,
      r1ExPow: initR1Ex.effectiveStats.pow,
      r3ExSpd: initR3Ex.effectiveStats.spd,
      r4ExPow: initR4Ex.effectiveStats.pow,
      r4ExSpd: initR4Ex.effectiveStats.spd,
    };
  })()`);

  assert.equal(res.r2BaseSpd, 5);
  assert.equal(res.r2BasePow, 3);
  assert.equal(res.defR2Spd, 6, 'Defending Shiraha Catch gets its own +2 SPD only, not Sodom initiator bonus');
  assert.equal(res.r1BasePow, 4);
  assert.equal(res.r1ExPow, 5);
  assert.equal(res.r3ExSpd, 6);
  assert.equal(res.r4ExPow, 3);
  assert.equal(res.r4ExSpd, 4);
});

test('Belger: Initiator Special/Ultra at Range 4+ gets +1 POW (+1 POW, +1 SPD Exceed), 0 at Range <= 3 or defending', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('belger', 'ryu', () => 0.5);
    const b = e.P('p1'), r = e.P('p2');
    const crossbow = Engine.createCardInstance('belger', 'belger_repeating_crossbow', () => e.nextUid()); // R3-6, 3 POW, 4 SPD
    b.pos = 1; r.pos = 5; // dist 4
    const initR4Base = SimulateStrikePreview.run(e.getInformationSet('p1'), crossbow, { isInitiator: true });
    const defR4Base = SimulateStrikePreview.run(e.getInformationSet('p1'), crossbow, { isInitiator: false });
    b.pos = 2; r.pos = 5; // dist 3
    const initR3Base = SimulateStrikePreview.run(e.getInformationSet('p1'), crossbow, { isInitiator: true });
    b.exceeded = true;
    const initR3Ex = SimulateStrikePreview.run(e.getInformationSet('p1'), crossbow, { isInitiator: true });
    b.pos = 0; r.pos = 5; // dist 5
    const initR5Ex = SimulateStrikePreview.run(e.getInformationSet('p1'), crossbow, { isInitiator: true });
    return {
      r4BasePow: initR4Base.effectiveStats.pow,
      r4BaseSpd: initR4Base.effectiveStats.spd,
      defR4Pow: defR4Base.effectiveStats.pow,
      r3BasePow: initR3Base.effectiveStats.pow,
      r3ExSpd: initR3Ex.effectiveStats.spd,
      r5ExPow: initR5Ex.effectiveStats.pow,
      r5ExSpd: initR5Ex.effectiveStats.spd,
    };
  })()`);

  assert.equal(res.r4BasePow, 4);
  assert.equal(res.r4BaseSpd, 4);
  assert.equal(res.defR4Pow, 3);
  assert.equal(res.r3BasePow, 3);
  assert.equal(res.r3ExSpd, 4);
  assert.equal(res.r5ExPow, 4);
  assert.equal(res.r5ExSpd, 5);
});

test('Rolento: Continuous Boost Mine placement (max 2, FIFO eviction), entry & Strike-end 2-Life triggers, Exceed Retreat 2 + detonation, Exceed Push/Pull +1 POW', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    // 1) Continuous Boost places Mine on opp space; max 2 FIFO eviction
    const e1 = new Engine('rolento', 'ryu', () => 0.5);
    const rol = e1.P('p1'), ryu = e1.P('p2');
    rol.pos = 2; ryu.pos = 5;
    const patriot = Engine.createCardInstance('rolento', 'rolento_patriot_circle', () => e1.nextUid());
    rol.hand.push(patriot);
    e1.playBoost(rol, ryu, patriot.uid);
    const minesAfter1 = [...rol.mines]; // [5]

    // Opp moves to space 6, second Continuous Boost places Mine on 6; non-Continuous (Mekong Delta Escape) does NOT place Mine
    const mde = Engine.createCardInstance('rolento', 'rolento_mekong_delta_escape', () => e1.nextUid());
    rol.hand.push(mde);
    ryu.pos = 6;
    e1.playBoost(rol, ryu, mde.uid);
    const minesAfterNonCont = [...rol.mines];

    const stinger = Engine.createCardInstance('rolento', 'rolento_stinger', () => e1.nextUid());
    rol.hand.push(stinger);
    e1.playBoost(rol, ryu, stinger.uid);
    const minesAfter2 = [...rol.mines]; // [5, 6]

    // Opp moves to space 7, third Continuous Boost places Mine on 7 and evicts oldest (5)
    ryu.pos = 7;
    const tlw = Engine.createCardInstance('rolento', 'rolento_trick_landing_wire', () => e1.nextUid());
    rol.hand.push(tlw);
    e1.playBoost(rol, ryu, tlw.uid);
    const minesAfter3 = [...rol.mines]; // [6, 7]

    // 2) Opp entering Mine space triggers 2-Life loss and removes Mine
    const ryuLifeBeforeEntry = ryu.life;
    e1.advanceSelf(ryu, rol, 1, false); // moves from 7 -> 6 (enters Mine at 6!)
    const entryLifeLoss = ryuLifeBeforeEntry - ryu.life;
    const minesAfterEntry = [...rol.mines]; // [7]

    // 3) Ending Strike on a Mine space (mine placed on opp space before Strike where opp stays on space 7) removes Mine & loses 2 Life
    const e2 = new Engine('rolento', 'ryu', () => 0.5);
    const rol2 = e2.P('p1'), ryu2 = e2.P('p2');
    rol2.pos = 4; ryu2.pos = 6; // dist 2
    rol2.mines = [6]; // opp starts and ends Strike on space 6
    const ryu2LifeBefore = ryu2.life;
    let gen = e2.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: Engine.createCardInstance('rolento', 'block', () => e2.nextUid()), ex: false },
      defenderSel: { card: Engine.createCardInstance('ryu', 'block', () => e2.nextUid()), ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) step = gen.next(false);
    const strikeEndMineLoss = ryu2LifeBefore - ryu2.life;
    const minesAfterStrikeEnd = [...rol2.mines];

    // 4) Exceed: Retreat 2 & detonate all Mines (deals 2 Life loss if within Range 1 of opp), plus Push/Pull Special/Ultra +1 POW
    const e3 = new Engine('rolento', 'ryu', () => 0.5);
    const rol3 = e3.P('p1'), ryu3 = e3.P('p2');
    rol3.pos = 3; ryu3.pos = 6;
    rol3.mines = [5]; // within Range 1 of opp at 6
    rol3.gauge.push(
      Engine.createCardInstance('rolento', 'cross', () => e3.nextUid()),
      Engine.createCardInstance('rolento', 'focus', () => e3.nextUid()),
      Engine.createCardInstance('rolento', 'grasp', () => e3.nextUid())
    );
    const ryu3BeforeEx = ryu3.life;
    e3.doExceed(rol3);
    const exRetreatPos = rol3.pos; // 3 -> 1
    const exDetonateLoss = ryu3BeforeEx - ryu3.life; // 2
    const minesAfterDetonate = [...rol3.mines];

    const patrolWithPush = Engine.createCardInstance('rolento', 'rolento_patriot_circle', () => e3.nextUid()); // Hit: Push 1 -> +1 POW
    const mdeNoPushPull = Engine.createCardInstance('rolento', 'rolento_mekong_delta_escape', () => e3.nextUid()); // no Push/Pull -> +0 POW
    const prevPush = SimulateStrikePreview.run(e3.getInformationSet('p1'), patrolWithPush, { isInitiator: true });
    const prevNoPush = SimulateStrikePreview.run(e3.getInformationSet('p1'), mdeNoPushPull, { isInitiator: true });

    return {
      minesAfter1,
      minesAfterNonCont,
      minesAfter2,
      minesAfter3,
      entryLifeLoss,
      minesAfterEntry,
      strikeEndMineLoss,
      minesAfterStrikeEnd,
      exRetreatPos,
      exDetonateLoss,
      minesAfterDetonate,
      exPushPow: prevPush.effectiveStats.pow,
      exNoPushPow: prevNoPush.effectiveStats.pow,
    };
  })()`);

  const plain = JSON.parse(JSON.stringify(res));
  assert.deepEqual(plain.minesAfter1, [5]);
  assert.deepEqual(plain.minesAfterNonCont, [5]);
  assert.deepEqual(plain.minesAfter2, [5, 6]);
  assert.deepEqual(plain.minesAfter3, [6, 7], 'Max 2 Mines: 3rd Mine evicts oldest');
  assert.equal(plain.entryLifeLoss, 2, 'Entering Mine deals 2 Life loss');
  assert.deepEqual(plain.minesAfterEntry, [7]);
  assert.equal(plain.strikeEndMineLoss, 2, 'Ending Strike on a Mine deals 2 Life loss');
  assert.deepEqual(plain.minesAfterStrikeEnd, []);
  assert.equal(plain.exRetreatPos, 1, 'Rolento Exceed retreats 2');
  assert.equal(plain.exDetonateLoss, 2, 'Rolento Exceed detonates Mines within Range 1 for 2 Life loss');
  assert.deepEqual(plain.minesAfterDetonate, []);
  assert.equal(plain.exPushPow, 5, 'Exceeded Push/Pull Special gains +1 POW');
  assert.equal(plain.exNoPushPow, 3, 'Exceeded non-Push/Pull Special does not gain +1 POW');
});

test('Czech localization covers all 10 Final Fight fighters and all 70 cards', () => {
  const { evalExpr } = loadGameSandbox();
  const missing = evalExpr(`(() => {
    I18n.setLang('cs');
    const out = [];
    const ffKeys = ['haggar', 'cody', 'guy', 'maki', 'poison', 'hugo', 'abigail', 'sodom', 'belger', 'rolento'];
    for (const k of ffKeys) {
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

test('Modern Planner AI (Layer 2 + Layer 3) and headless matches run cleanly for all 10 Final Fight fighters with zero character-key branches in src/ai/', () => {
  // Verify strictly zero Final Fight character-key branches in src/ai/
  const aiDir = path.join(ROOT, 'src', 'ai');
  const walkTs = (dir: string): string[] => {
    const res: string[] = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) res.push(...walkTs(p));
      else if (ent.name.endsWith('.ts') && !ent.name.endsWith('.test.ts')) res.push(p);
    }
    return res;
  };
  const keyPattern = new RegExp(`['"\`](${FF_KEYS.join('|')})['"\`]`);
  for (const file of walkTs(aiDir)) {
    const txt = fs.readFileSync(file, 'utf8');
    const hit = txt.match(keyPattern);
    assert.equal(hit, null, `${path.relative(ROOT, file)} must have zero Final Fight character-key branches (found ${hit?.[0]})`);
  }

  const { evalExpr } = loadGameSandbox();
  const globals = evalExpr('({ Engine, CHARACTERS, NORMALS, GG_NORMALS, SimulateStrikePreview })');

  for (let i = 0; i < FF_KEYS.length; i++) {
    const f1 = FF_KEYS[i];
    const f2 = FF_KEYS[(i + 1) % FF_KEYS.length];
    const e = new globals.Engine(f1, f2, { silent: true, seed: 2101 + i });
    e.draw(e.P('p1'), 5);
    e.draw(e.P('p2'), 5);
    const infoSet = e.getInformationSet('p1');

    const eq = solveStrike(infoSet, globals as any, {
      mode: 'waterfill',
      actorInitiates: true,
      seed: 221 + i,
      maxIterations: 20,
    });
    assert.ok(eq && eq.actions.length > 0, `${f1} vs ${f2}: Layer 2 strike solver returns legal actions`);

    const plan = planNeutralTurn(infoSet, globals as any, { seed: 231 + i, rollouts: 10 });
    assert.ok(plan && plan.chosenMacro && plan.chosenMacro.actionId, `${f1} vs ${f2}: Layer 3 IS-MCTS returns a legal macro`);

    const match = globals.Engine.runHeadlessMatch(f1, f2, { seed: 2200 + i, maxTurns: 120 });
    assert.ok(match && match.turns > 0, `${f1} vs ${f2}: headless match completes cleanly`);
  }
});
