import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const HTML_PATH = path.join(ROOT, 'exceed_poc.html');

function createDomStub() {
  const elements = new Map<string, { innerHTML: string; textContent: string; style: Record<string, string>; classList: { add: () => void; remove: () => void } }>();
  const getOrCreate = (id: string) => {
    let el = elements.get(id);
    if (!el) {
      el = {
        innerHTML: '',
        textContent: '',
        style: {},
        classList: { add: () => {}, remove: () => {} },
      };
      elements.set(id, el);
    }
    return el;
  };
  return {
    elements,
    document: {
      getElementById: (id: string) => getOrCreate(id),
      querySelector: () => null,
      querySelectorAll: () => [],
    },
  };
}

function loadGameSandbox() {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  const code = scriptMatches.map((m) => m[1]).join('\n;\n');
  const dom = createDomStub();

  const sandbox: Record<string, unknown> = {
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
    clearTimeout: () => {},
    document: dom.document,
    window: {},
    location: { reload: () => {} },
    alert: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'exceed_poc.html' });

  const evalExpr = <T = unknown>(expr: string): T =>
    vm.runInContext(expr, sandbox) as T;

  return { sandbox, dom, evalExpr };
}

test('Kimberly roster metadata, 30-card deck composition, ratings, and Czech locale', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    exists: boolean;
    isSF: boolean;
    isCustom: boolean;
    exceedCost: number;
    specialCount: number;
    ultraCount: number;
    totalDeckCards: number;
    hasRatings: boolean;
    hasCzechChar: boolean;
    hasAllCzechCards: boolean;
  }>(`
    (() => {
      const ch = CHARACTERS.kimberly;
      const e = new Engine('kimberly', 'ryu', () => 0.5);
      const p1 = e.P('p1');
      const allCards = [...p1.hand, ...p1.deck];
      const specials = (ch.specials || []).filter(c => c.type === 'special');
      const ultras = (ch.specials || []).filter(c => c.type === 'ultra');
      const stats = FighterPreview.computeFighterStats('kimberly');
      I18n.setLang('cs');
      const csBlurb = I18n.charField('kimberly', 'blurb', '');
      const allCsCards = (ch.specials || []).every(c => I18n.cardField(c, 'text', c.text) !== c.text);
      I18n.setLang('en');
      return {
        exists: !!ch,
        isSF: !!ch.isStreetFighter,
        isCustom: !!ch.isCustom,
        exceedCost: ch.exceedCost,
        specialCount: specials.length,
        ultraCount: ultras.length,
        totalDeckCards: allCards.length,
        hasRatings: !!(stats && stats.complexity && stats.difficulty && stats.complexity.score === 3.0 && stats.difficulty.score === 3.0),
        hasCzechChar: csBlurb.length > 10 && csBlurb !== ch.blurb,
        hasAllCzechCards: allCsCards,
      };
    })()
  `);

  assert.equal(res.exists, true);
  assert.equal(res.isSF, true);
  assert.equal(res.isCustom, true);
  assert.equal(res.exceedCost, 4);
  assert.equal(res.specialCount, 5);
  assert.equal(res.ultraCount, 2);
  assert.equal(res.totalDeckCards, 30);
  assert.equal(res.hasRatings, true);
  assert.equal(res.hasCzechChar, true);
  assert.equal(res.hasAllCzechCards, true);
});

test('Kimberly Standard & Exceed Normal Attacks table (including Block) matches spec in Strike Preview', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<Record<string, { base: [number, number, number, number]; excInit: [number, number, number, number]; excDef: [number, number, number, number] }>>(`
    (() => {
      const e = new Engine('kimberly', 'ryu', () => 0.5);
      const p1 = e.P('p1'), p2 = e.P('p2');
      p1.pos = 3; p2.pos = 4;
      const out = {};
      for (const n of NORMALS) {
        p1.exceeded = false;
        const infoBase = { actor: Engine.buildPublicPlayer(p1, true, e), opponent: Engine.buildPublicPlayer(p2, false, e) };
        const basePrev = SimulateStrikePreview.run(infoBase, n, { isInitiator: true });
        p1.exceeded = true;
        const infoExc = { actor: Engine.buildPublicPlayer(p1, true, e), opponent: Engine.buildPublicPlayer(p2, false, e) };
        const excInitPrev = SimulateStrikePreview.run(infoExc, n, { isInitiator: true });
        const excDefPrev = SimulateStrikePreview.run(infoExc, n, { isInitiator: false });
        out[n.key] = {
          base: [basePrev.effectiveStats.pow, basePrev.effectiveStats.spd, basePrev.effectiveStats.arm, basePrev.effectiveStats.grd],
          excInit: [excInitPrev.effectiveStats.pow, excInitPrev.effectiveStats.spd, excInitPrev.effectiveStats.arm, excInitPrev.effectiveStats.grd],
          excDef: [excDefPrev.effectiveStats.pow, excDefPrev.effectiveStats.spd, excDefPrev.effectiveStats.arm, excDefPrev.effectiveStats.grd],
        };
      }
      return out;
    })()
  `);

  assert.deepEqual([...res.grasp.base], [2, 8, 0, 0]);
  assert.deepEqual([...res.grasp.excInit], [4, 8, 0, 0]);
  assert.deepEqual([...res.grasp.excDef], [3, 8, 0, 0]);
  assert.deepEqual([...res.cross.base], [2, 7, 0, 0]);
  assert.deepEqual([...res.cross.excInit], [4, 7, 0, 0]);
  assert.deepEqual([...res.assault.base], [3, 6, 0, 0]);
  assert.deepEqual([...res.assault.excInit], [5, 6, 0, 0]);
  assert.deepEqual([...res.dive.base], [4, 5, 0, 0]);
  assert.deepEqual([...res.dive.excInit], [6, 5, 0, 0]);
  assert.deepEqual([...res.spike.base], [4, 4, 0, 4]);
  assert.deepEqual([...res.spike.excInit], [6, 4, 0, 4]);
  assert.deepEqual([...res.sweep.base], [5, 3, 0, 6]);
  assert.deepEqual([...res.sweep.excInit], [7, 3, 0, 6]);
  assert.deepEqual([...res.focus.base], [3, 2, 2, 5]);
  assert.deepEqual([...res.focus.excInit], [5, 2, 2, 5]);
  assert.deepEqual([...res.block.base], [0, 1, 2, 3]);
  assert.deepEqual([...res.block.excInit], [0, 1, 2, 3]);
  assert.deepEqual([...res.block.excDef], [0, 1, 2, 3]);
});

test('Kimberly Exceed costs 4 Gauge, defers Advance up to 2 in UI, and auto-Advances in headless mode', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    deferredFlag: number;
    headlessAdvanced: boolean;
    exceededFlag: boolean;
    specialInitPow: number;
    specialDefPow: number;
    uiExceedAdvanceMode: boolean;
    uiExceedMovedBy2: boolean;
  }>(`
    (() => {
      const e = new Engine('kimberly', 'ryu', () => 0.5);
      const p1 = e.P('p1'), p2 = e.P('p2');
      p1.pos = 1; p2.pos = 5;
      p1.gauge = p1.deck.splice(0, 4);
      const deferred = e.doExceed(p1, { deferExceedAdvance: true });

      const e2 = new Engine('kimberly', 'ryu', () => 0.5);
      const q1 = e2.P('p1'), q2 = e2.P('p2');
      q1.pos = 1; q2.pos = 5;
      q1.gauge = q1.deck.splice(0, 4);
      const startPos = q1.pos;
      e2.doExceed(q1);
      const vagabond = CHARACTERS.kimberly.specials.find(c => c.key === 'kimberly_vagabond_edge');
      const infoExc = { actor: Engine.buildPublicPlayer(q1, true, e2), opponent: Engine.buildPublicPlayer(q2, false, e2) };
      const initPrev = SimulateStrikePreview.run(infoExc, vagabond, { isInitiator: true });
      const defPrev = SimulateStrikePreview.run(infoExc, vagabond, { isInitiator: false });

      const g = new GameController('kimberly', 'ryu', 'champion', { seed: 42 });
      G = g;
      g.confirmMulligan();
      g.human().pos = 1; g.ai().pos = 5;
      g.human().gauge = g.human().deck.splice(0, 4);
      g.actionExceed();
      const uiExceedAdvanceMode = g.mode === 'exceed_advance_choice' && g.sel.options.length === 3;
      g.pickExceedAdvance(2);
      const uiExceedMovedBy2 = g.human().pos === 3;

      return {
        deferredFlag: deferred.mayExceedAdvance || 0,
        headlessAdvanced: q1.pos > startPos && q1.pos <= startPos + 2,
        exceededFlag: !!q1.exceeded,
        specialInitPow: initPrev.effectiveStats.pow,
        specialDefPow: defPrev.effectiveStats.pow,
        uiExceedAdvanceMode,
        uiExceedMovedBy2,
      };
    })()
  `);

  assert.equal(res.deferredFlag, 2);
  assert.equal(res.headlessAdvanced, true);
  assert.equal(res.exceededFlag, true);
  assert.equal(res.specialInitPow, 5);
  assert.equal(res.specialDefPow, 4);
  assert.equal(res.uiExceedAdvanceMode, true);
  assert.equal(res.uiExceedMovedBy2, true);
});

test('Vagabond Edge (Close 1, Range 1 Advantage, Critical +2 POW & Ignore Armor) and Bushin Tiger Fangs boost (+1 POW & Ignore Guard for Normals)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    ryuLifeAfterCrit: number;
    gainedAdvantage: boolean;
    normalBrokeGuard: boolean;
    normalDamage: number;
  }>(`
    (() => {
      const runStrike = (eng, p1Card, p2Card, opts = {}) => {
        const gen = eng.resolveStrikeSteps({
          initiator: opts.initiator || 'p1',
          attackerSel: { type: 'decklook', card: p1Card },
          defenderSel: { type: 'decklook', card: p2Card },
          gaugePay: opts.gaugePay || { p1: false, p2: false },
        });
        let s = gen.next();
        while (!s.done) {
          const r = s.value;
          if (r && r.type === 'grasp_move') s = gen.next({ amount: 1, direction: 'retreat' });
          else s = gen.next(false);
        }
        return s.value;
      };

      // Part 1: Vagabond Edge Critical vs Focus (ARM 2, GRD 5) at start dist 2 -> Close 1 -> Range 1 -> 6 POW ignores ARM 2 -> 6 dmg + Advantage!
      const e = new Engine('kimberly', 'ryu', () => 0.5);
      const p1 = e.P('p1'), p2 = e.P('p2');
      p1.pos = 2; p2.pos = 4;
      const ve = [...p1.hand, ...p1.deck].find(c => c.key === 'kimberly_vagabond_edge');
      const focus = [...p2.hand, ...p2.deck].find(c => c.key === 'focus');
      p1.gauge = [p1.deck.pop()];
      const out1 = runStrike(e, ve, focus, { gaugePay: { p1: true, p2: false } });

      // Part 2: Bushin Tiger Fangs continuous boost on Kimberly Grasp (Standard 2/8 -> +1 POW = 3 POW, Ignores Guard!) vs Ryu Sweep (GRD 6, SPD 2)
      const e2 = new Engine('kimberly', 'ryu', () => 0.5);
      const k1 = e2.P('p1'), r2 = e2.P('p2');
      k1.pos = 3; r2.pos = 4;
      const ve2 = [...k1.hand, ...k1.deck].find(c => c.key === 'kimberly_vagabond_edge');
      const grasp = [...k1.hand, ...k1.deck].find(c => c.key === 'grasp');
      const sweep = [...r2.hand, ...r2.deck].find(c => c.key === 'sweep');
      k1.hand = [ve2, grasp]; r2.hand = [sweep];
      e2.playBoost(k1, r2, ve2.uid, []);
      runStrike(e2, grasp, sweep);

      return {
        ryuLifeAfterCrit: p2.life,
        gainedAdvantage: out1.nextActive === 'p1',
        normalBrokeGuard: k1.life === 30,
        normalDamage: 30 - r2.life,
      };
    })()
  `);

  assert.equal(res.ryuLifeAfterCrit, 24);
  assert.equal(res.gainedAdvantage, true);
  assert.equal(res.normalBrokeGuard, true);
  assert.equal(res.normalDamage, 3);
});

test('Sprint (Close 3, After Retreat 2, Emergency Stop Move 1 + Draw 1) and Bushin Senpukyaku (Push 2 corner +2 POW & Elbow Drop Before Advance 2)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    sprintFinalPos: number;
    emergencyStopMovedAndDrew: boolean;
    senpuCornerDmg: number;
    senpuMidDmg: number;
    elbowDropAdvancedAndSped: boolean;
  }>(`
    (() => {
      const runStrike = (eng, p1Card, p2Card, opts = {}) => {
        const gen = eng.resolveStrikeSteps({
          initiator: opts.initiator || 'p1',
          attackerSel: { type: 'decklook', card: p1Card },
          defenderSel: { type: 'decklook', card: p2Card },
          gaugePay: opts.gaugePay || { p1: false, p2: false },
        });
        let s = gen.next();
        while (!s.done) s = gen.next(false);
        return s.value;
      };

      // Sprint: p1 at 1, p2 at 5 -> Close 3 puts p1 at 4 (range 1), hits for 3, After Retreat 2 puts p1 at 2
      const e = new Engine('kimberly', 'ryu', () => 0.5);
      const p1 = e.P('p1'), p2 = e.P('p2');
      p1.pos = 1; p2.pos = 5;
      const sprint = [...p1.hand, ...p1.deck].find(c => c.key === 'kimberly_sprint');
      const sweep = [...p2.hand, ...p2.deck].find(c => c.key === 'sweep');
      runStrike(e, sprint, sweep);

      // Emergency Stop boost: Move 1 + Draw 1
      const e2 = new Engine('kimberly', 'ryu', () => 0.5);
      const k2 = e2.P('p1'), r2 = e2.P('p2');
      k2.pos = 2; r2.pos = 6;
      const sp2 = [...k2.hand, ...k2.deck].find(c => c.key === 'kimberly_sprint');
      k2.hand = [sp2];
      e2.playBoost(k2, r2, sp2.uid, [], { moveDirection: 'advance' });

      // Bushin Senpukyaku corner check: p1 at 5, p2 at 7 -> Close 1 (p1=6), Hit Push 2 (p2=8 edge!) -> +2 POW = 6 dmg!
      const e3 = new Engine('kimberly', 'ryu', () => 0.5);
      const k3 = e3.P('p1'), r3 = e3.P('p2');
      k3.pos = 5; r3.pos = 7;
      const senpu3 = [...k3.hand, ...k3.deck].find(c => c.key === 'kimberly_bushin_senpukyaku');
      const sweep3 = [...r3.hand, ...r3.deck].find(c => c.key === 'sweep');
      runStrike(e3, senpu3, sweep3);

      // Midscreen Senpukyaku: p1 at 2, p2 at 4 -> Close 1 (p1=3), Hit Push 2 (p2=6 not edge) -> 4 dmg
      const e4 = new Engine('kimberly', 'ryu', () => 0.5);
      const k4 = e4.P('p1'), r4 = e4.P('p2');
      k4.pos = 2; r4.pos = 4;
      const senpu4 = [...k4.hand, ...k4.deck].find(c => c.key === 'kimberly_bushin_senpukyaku');
      const sweep4 = [...r4.hand, ...r4.deck].find(c => c.key === 'sweep');
      runStrike(e4, senpu4, sweep4);

      // Elbow Drop boost: +1 SPD, Before: Advance 2
      const e5 = new Engine('kimberly', 'ryu', () => 0.5);
      const k5 = e5.P('p1'), r5 = e5.P('p2');
      k5.pos = 2; r5.pos = 5;
      const senpu5 = [...k5.hand, ...k5.deck].find(c => c.key === 'kimberly_bushin_senpukyaku');
      const pay5 = k5.deck.pop();
      const grasp5 = [...k5.hand, ...k5.deck].find(c => c.key === 'grasp');
      k5.hand = [senpu5, pay5, grasp5];
      e5.playBoost(k5, r5, senpu5.uid, [pay5.uid]);
      const info5 = { actor: Engine.buildPublicPlayer(k5, true, e5), opponent: Engine.buildPublicPlayer(r5, false, e5) };
      const prev5 = SimulateStrikePreview.run(info5, grasp5, { isInitiator: true });

      return {
        sprintFinalPos: p1.pos,
        emergencyStopMovedAndDrew: k2.pos === 3 && k2.hand.length === 1,
        senpuCornerDmg: 30 - r3.life,
        senpuMidDmg: 30 - r4.life,
        elbowDropAdvancedAndSped: prev5.effectiveStats.spd === 9 && prev5.postBeforeSpace === 4,
      };
    })()
  `);

  assert.equal(res.sprintFinalPos, 2);
  assert.equal(res.emergencyStopMovedAndDrew, true);
  assert.equal(res.senpuCornerDmg, 6);
  assert.equal(res.senpuMidDmg, 4);
  assert.equal(res.elbowDropAdvancedAndSped, true);
});

test('Hidden Variable (Range 3+ immunity, Move to open adjacent space, Advantage, Shapeless State After Move 2)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    immuneToRange3Spike: boolean;
    movedAdjacentAndHit: boolean;
    gainedAdvantage: boolean;
    shapelessAfterMoved: boolean;
  }>(`
    (() => {
      // Hidden Variable (SPD 3) vs Ryu Spike (R2~3, SPD 3, P5) at distance 3 (p1=1, p2=4), Ryu initiates so Spike goes first at Range 3 -> Misses due to Range 3+ immunity! Then Kimberly moves to space 5 (adjacent, cross-up), hits for 3 and gains Advantage!
      const e = new Engine('kimberly', 'ryu', () => 0.5);
      const p1 = e.P('p1'), p2 = e.P('p2');
      p1.pos = 1; p2.pos = 4;
      const hv = [...p1.hand, ...p1.deck].find(c => c.key === 'kimberly_hidden_variable');
      const spike = [...p2.hand, ...p2.deck].find(c => c.key === 'spike');
      const gen = e.resolveStrikeSteps({
        initiator: 'p2',
        attackerSel: { type: 'decklook', card: spike },
        defenderSel: { type: 'decklook', card: hv },
        gaugePay: { p1: false, p2: false },
      });
      let step = gen.next();
      while (!step.done) {
        if (step.value && step.value.type === 'self_move' && step.value.mode === 'move_adjacent') {
          step = gen.next(5); // pick right adjacent space
        } else {
          step = gen.next(false);
        }
      }
      const out1 = step.value;

      // Shapeless State boost: +2 GRD, After: Move 2 (choose retreat)
      const e2 = new Engine('kimberly', 'ryu', () => 0.5);
      const k2 = e2.P('p1'), r2 = e2.P('p2');
      k2.pos = 3; r2.pos = 4;
      const hv2 = [...k2.hand, ...k2.deck].find(c => c.key === 'kimberly_hidden_variable');
      const assault2 = [...k2.hand, ...k2.deck].find(c => c.key === 'assault');
      const sweep2 = [...r2.hand, ...r2.deck].find(c => c.key === 'sweep');
      k2.hand = [hv2, assault2]; r2.hand = [sweep2];
      e2.playBoost(k2, r2, hv2.uid, []);
      const gen2 = e2.resolveStrikeSteps({
        initiator: 'p1',
        attackerSel: { type: 'decklook', card: assault2 },
        defenderSel: { type: 'decklook', card: sweep2 },
        gaugePay: { p1: false, p2: false },
      });
      let step2 = gen2.next();
      while (!step2.done) {
        if (step2.value && step2.value.type === 'named_choice_effect') step2 = gen2.next('retreat');
        else step2 = gen2.next(false);
      }

      return {
        immuneToRange3Spike: p1.life === 30,
        movedAdjacentAndHit: p1.pos === 5 && p2.life === 27,
        gainedAdvantage: out1.nextActive === 'p1',
        shapelessAfterMoved: k2.pos === 1,
      };
    })()
  `);

  assert.equal(res.immuneToRange3Spike, true);
  assert.equal(res.movedAdjacentAndHit, true);
  assert.equal(res.gainedAdvantage, true);
  assert.equal(res.shapelessAfterMoved, true);
});

test('Shuriken Bomb (Critical +1~1 RNG & +2 POW, Retreat 1 on miss, Genius at Play Normal hit +2 POW/Adv & non-Normal sustain) + Bushin Beats discard payoff & Hellchain UI', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    critRange5HitDmg: number;
    missRetreated: boolean;
    geniusNormalDmg: number;
    geniusNormalAdv: boolean;
    sustainedOnSpecial: boolean;
    beatsDiscardDmg: number;
    beatsDiscardedBoost: boolean;
    hellchainClosedAndGauged: boolean;
    uiHellchainShowsClose: boolean;
  }>(`
    (() => {
      // 1. Shuriken Bomb Critical at Range 5 (2~4 + 1~1 = 3~5, POW 2+2 = 4)
      const e = new Engine('kimberly', 'ryu', () => 0.5);
      const p1 = e.P('p1'), p2 = e.P('p2');
      p1.pos = 1; p2.pos = 6; // dist 5
      const sb = [...p1.hand, ...p1.deck].find(c => c.key === 'kimberly_shuriken_bomb');
      const focus = [...p2.hand, ...p2.deck].find(c => c.key === 'focus');
      p1.gauge = [p1.deck.pop()];
      const g1 = e.resolveStrikeSteps({
        initiator: 'p1',
        attackerSel: { type: 'decklook', card: sb },
        defenderSel: { type: 'decklook', card: focus },
        gaugePay: { p1: true, p2: false },
      });
      let s1 = g1.next();
      while (!s1.done) s1 = g1.next(false);

      // 2. Shuriken Bomb miss at Range 1 -> After Retreat 1
      const e2 = new Engine('kimberly', 'ryu', () => 0.5);
      const k2 = e2.P('p1'), r2 = e2.P('p2');
      k2.pos = 3; r2.pos = 4;
      const sb2 = [...k2.hand, ...k2.deck].find(c => c.key === 'kimberly_shuriken_bomb');
      const block2 = [...r2.hand, ...r2.deck].find(c => c.key === 'block');
      const g2 = e2.resolveStrikeSteps({
        initiator: 'p1',
        attackerSel: { type: 'decklook', card: sb2 },
        defenderSel: { type: 'decklook', card: block2 },
        gaugePay: { p1: false, p2: false },
      });
      let s2 = g2.next();
      while (!s2.done) s2 = g2.next(false);

      // 3. Genius at Play boost on Normal Attack (Cross: Standard 2 POW + 2 = 4 POW & Advantage)
      const e3 = new Engine('kimberly', 'ryu', () => 0.5);
      const k3 = e3.P('p1'), r3 = e3.P('p2');
      k3.pos = 3; r3.pos = 4;
      const sb3 = [...k3.hand, ...k3.deck].find(c => c.key === 'kimberly_shuriken_bomb');
      const pay3 = k3.deck.pop();
      const cross3 = [...k3.hand, ...k3.deck].find(c => c.key === 'cross');
      const sweep3 = [...r3.hand, ...r3.deck].find(c => c.key === 'sweep');
      k3.hand = [sb3, pay3, cross3]; r3.hand = [sweep3];
      e3.playBoost(k3, r3, sb3.uid, [pay3.uid]);
      const g3 = e3.resolveStrikeSteps({
        initiator: 'p1',
        attackerSel: { type: 'decklook', card: cross3 },
        defenderSel: { type: 'decklook', card: sweep3 },
        gaugePay: { p1: false, p2: false },
      });
      let s3 = g3.next();
      while (!s3.done) s3 = g3.next(false);
      const out3 = s3.value;

      // 4. Genius at Play sustained when Kimberly uses a Special (Vagabond Edge)
      const e4 = new Engine('kimberly', 'ryu', () => 0.5);
      const k4 = e4.P('p1'), r4 = e4.P('p2');
      k4.pos = 3; r4.pos = 4;
      const sb4 = [...k4.hand, ...k4.deck].find(c => c.key === 'kimberly_shuriken_bomb');
      const pay4 = k4.deck.pop();
      const ve4 = [...k4.hand, ...k4.deck].find(c => c.key === 'kimberly_vagabond_edge');
      const block4 = [...r4.hand, ...r4.deck].find(c => c.key === 'block');
      k4.hand = [sb4, pay4, ve4]; r4.hand = [block4];
      e4.playBoost(k4, r4, sb4.uid, [pay4.uid]);
      const g4 = e4.resolveStrikeSteps({
        initiator: 'p1',
        attackerSel: { type: 'decklook', card: ve4 },
        defenderSel: { type: 'decklook', card: block4 },
        gaugePay: { p1: false, p2: false },
      });
      let s4 = g4.next();
      while (!s4.done) {
        if (s4.value && s4.value.type === 'sustain_choice') s4 = g4.next(true);
        else s4 = g4.next(0);
      }

      // 5. Bushin Beats discards Genius at Play for +3 POW (5+3=8) and Ignore Armor vs Focus (ARM 2)
      const e5 = new Engine('kimberly', 'ryu', () => 0.5);
      const k5 = e5.P('p1'), r5 = e5.P('p2');
      k5.pos = 2; r5.pos = 5; // Close 2 -> pos 4 (range 1)
      const sb5 = [...k5.hand, ...k5.deck].find(c => c.key === 'kimberly_shuriken_bomb');
      const pay5 = k5.deck.pop();
      const beats5 = [...k5.hand, ...k5.deck].find(c => c.key === 'kimberly_bushin_beats');
      const focus5 = [...r5.hand, ...r5.deck].find(c => c.key === 'focus');
      k5.hand = [sb5, pay5, beats5]; r5.hand = [focus5];
      k5.gauge = k5.deck.splice(0, 2);
      e5.playBoost(k5, r5, sb5.uid, [pay5.uid]);
      const g5 = e5.resolveStrikeSteps({
        initiator: 'p1',
        attackerSel: { type: 'decklook', card: beats5 },
        defenderSel: { type: 'decklook', card: focus5 },
        gaugePay: { p1: false, p2: false },
      });
      let s5 = g5.next();
      while (!s5.done) {
        if (s5.value && s5.value.type === 'named_choice_effect') s5 = g5.next('discard_boost_bonus');
        else s5 = g5.next(false);
      }

      // 6. Bushin Hellchain boost: Close up to 2, add directly to Gauge (both engine + UI Close prompt)
      const e6 = new Engine('kimberly', 'ryu', () => 0.5);
      const k6 = e6.P('p1'), r6 = e6.P('p2');
      k6.pos = 1; r6.pos = 5;
      const beats6 = [...k6.hand, ...k6.deck].find(c => c.key === 'kimberly_bushin_beats');
      k6.hand = [beats6];
      e6.playBoost(k6, r6, beats6.uid, [], { advanceSteps: 2 });

      const gc = new GameController('kimberly', 'ryu', 'champion', { seed: 7 });
      G = gc;
      gc.confirmMulligan();
      gc.human().pos = 1; gc.ai().pos = 5;
      const uiBeats = { ...CHARACTERS.kimberly.specials.find(c => c.key === 'kimberly_bushin_beats'), uid: 'u_bb1' };
      gc.human().hand = [uiBeats];
      gc.pickBoostCard('u_bb1');
      const uiHellchainShowsClose = gc.mode === 'boost_advance_choice' && gc.sel.verb === 'Close' && gc.sel.options.length === 3;
      gc.pickBoostAdvanceSteps(2);

      return {
        critRange5HitDmg: 30 - p2.life, // 4 POW - 2 ARM = 2
        missRetreated: k2.pos === 2,
        geniusNormalDmg: 30 - r3.life,
        geniusNormalAdv: out3.nextActive === 'p1',
        sustainedOnSpecial: k4.boostsInPlay.some(b => b.card.key === 'kimberly_shuriken_bomb'),
        beatsDiscardDmg: 30 - r5.life,
        beatsDiscardedBoost: !k5.boostsInPlay.some(b => b.card.key === 'kimberly_shuriken_bomb'),
        hellchainClosedAndGauged: k6.pos === 3 && k6.gauge.some(c => c.key === 'kimberly_bushin_beats'),
        uiHellchainShowsClose,
      };
    })()
  `);

  assert.equal(res.critRange5HitDmg, 2);
  assert.equal(res.missRetreated, true);
  assert.equal(res.geniusNormalDmg, 4);
  assert.equal(res.geniusNormalAdv, true);
  assert.equal(res.sustainedOnSpecial, true);
  assert.equal(res.beatsDiscardDmg, 8);
  assert.equal(res.beatsDiscardedBoost, true);
  assert.equal(res.hellchainClosedAndGauged, true);
  assert.equal(res.uiHellchainShowsClose, true);
});

test('Bushin Scramble (Advance 3 cross-up +2 POW, Push/Pull 2, Bushin Hojin Kick Advance up to 3 then Strike) and headless matches', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    crossUpDmg: number;
    pulledPos: number;
    hojinTriggeredStrike: boolean;
    hojinPos: number;
    p1Finished: boolean;
    p2Finished: boolean;
  }>(`
    (() => {
      // Bushin Scramble: p1 at 2, p2 at 4 -> Advance 3: 2->3->5->6 (dist 2, inside 1~2!) -> cross-up +2 POW = 8 POW!
      const e = new Engine('kimberly', 'ryu', () => 0.5);
      const p1 = e.P('p1'), p2 = e.P('p2');
      p1.pos = 2; p2.pos = 4;
      const scr = [...p1.hand, ...p1.deck].find(c => c.key === 'kimberly_bushin_scramble');
      const sweep = [...p2.hand, ...p2.deck].find(c => c.key === 'sweep');
      p1.gauge = p1.deck.splice(0, 3);
      const g1 = e.resolveStrikeSteps({
        initiator: 'p1',
        attackerSel: { type: 'decklook', card: scr },
        defenderSel: { type: 'decklook', card: sweep },
        gaugePay: { p1: false, p2: false },
      });
      let s1 = g1.next();
      while (!s1.done) {
        if (s1.value && s1.value.type === 'grasp_move') s1 = g1.next({ amount: 2, direction: 'advance' }); // Pull 2
        else s1 = g1.next(false);
      }

      // Bushin Hojin Kick boost: 1 Force, Advance up to 3, then Strike
      const e2 = new Engine('kimberly', 'ryu', () => 0.5);
      const k2 = e2.P('p1'), r2 = e2.P('p2');
      k2.pos = 1; r2.pos = 5;
      const scr2 = [...k2.hand, ...k2.deck].find(c => c.key === 'kimberly_bushin_scramble');
      const pay2 = k2.deck.pop();
      k2.hand = [scr2, pay2];
      const bRes = e2.playBoost(k2, r2, scr2.uid, [pay2.uid], { advanceSteps: 3 });

      // Full headless matches both sides (zero illegal fallbacks)
      const m1 = Engine.runHeadlessMatch('kimberly', 'ryu', { seed: 42, maxTurns: 120, difficulty: 'champion' });
      const m2 = Engine.runHeadlessMatch('fang', 'kimberly', { seed: 77, maxTurns: 120, difficulty: 'champion' });

      return {
        crossUpDmg: 30 - p2.life,
        pulledPos: p2.pos,
        hojinTriggeredStrike: !!bRes.triggersStrike,
        hojinPos: k2.pos,
        p1Finished: m1.turns > 0 && m1.illegalFallbacks === 0,
        p2Finished: m2.turns > 0 && m2.illegalFallbacks === 0,
      };
    })()
  `);

  assert.equal(res.crossUpDmg, 8);
  assert.equal(res.pulledPos, 7);
  assert.equal(res.hojinTriggeredStrike, true);
  assert.equal(res.hojinPos, 4);
  assert.equal(res.p1Finished, true);
  assert.equal(res.p2Finished, true);
});

test('Custom 3/1 Normal splits & MK 2x8: exact copy counts across buildDeck, FighterPreview, and Normal Matrix', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<Record<string, {
    total: number;
    normals: number;
    counts: Record<string, number>;
    fpTotal: number;
    fpNormals: number;
    matrixMax: number;
    matrixPips: Record<string, number>;
  }>>(`
    (() => {
      const keys = ['ehonda', 'dhalsim', 'fang', 'kimberly', 'blanka', 'balrog', 'juri', 'ibuki', 'rashid', 'raiden', 'goro', 'johnnycage', 'sonya', 'liukang', 'scorpion', 'subzero', 'rose', 'slayer', 'makoto', 'baraka', 'laura', 'birdie'];
      const out = {};
      for (const k of keys) {
        const e = new Engine(k, 'ryu', () => 0.5);
        const p1 = e.P('p1');
        const all = [...p1.hand, ...p1.deck];
        const counts = {};
        let normals = 0;
        for (const c of all) {
          if (c.type === 'normal') {
            normals++;
            counts[c.key] = (counts[c.key] || 0) + 1;
          }
        }
        const st = FighterPreview.computeFighterStats(k);
        const nm = normalMatrixData(p1);
        const matrixPips = {};
        for (const r of nm.rows) matrixPips[r.key] = r.maxCopies;
        out[k] = {
          total: all.length,
          normals,
          counts,
          fpTotal: st.totalCards,
          fpNormals: st.normalsCopies,
          matrixMax: nm.totalMax,
          matrixPips,
        };
      }
      return out;
    })()
  `);

  const expected: Record<string, { three: string[]; one: string[]; gg?: boolean; hasAstral?: boolean }> = {
    ehonda:     { three: ['focus', 'grasp'],         one: ['cross', 'dive'] },
    dhalsim:    { three: ['spike', 'sweep'],         one: ['assault', 'grasp'] },
    fang:       { three: ['cross', 'spike'],         one: ['focus', 'assault'] },
    kimberly:   { three: ['assault', 'dive'],        one: ['block', 'focus'] },
    blanka:     { three: ['dive', 'cross'],          one: ['block', 'spike'] },
    balrog:     { three: ['assault', 'focus'],       one: ['sweep', 'dive'] },
    juri:       { three: ['assault', 'sweep'],       one: ['block', 'focus'] },
    ibuki:      { three: ['cross', 'dive'],          one: ['block', 'focus'] },
    rashid:     { three: ['assault', 'cross'],       one: ['block', 'focus'] },
    raiden:     { three: ['assault', 'grasp'],       one: ['block', 'focus'] },
    goro:       { three: ['focus', 'grasp'],         one: ['cross', 'dive'] },
    johnnycage: { three: ['cross', 'sweep'],         one: ['block', 'focus'] },
    sonya:      { three: ['assault', 'spike'],       one: ['block', 'sweep'] },
    liukang:    { three: ['dive', 'sweep'],          one: ['block', 'focus'] },
    scorpion:   { three: [],                         one: [] },
    subzero:    { three: [],                         one: [] },
    rose:       { three: ['focus', 'cross'],         one: ['dive', 'grasp'] },
    slayer:     { three: ['gg_focus', 'gg_sweep'],   one: ['gg_cross', 'gg_dive'], gg: true },
    makoto:     { three: ['grasp', 'dive'],          one: ['block', 'spike'], hasAstral: true },
    baraka:     { three: ['spike', 'assault'],       one: ['block', 'focus'] },
    laura:      { three: ['grasp', 'assault'],       one: ['block', 'spike'] },
    birdie:     { three: ['grasp', 'sweep'],         one: ['cross', 'dive'] },
  };
  const stdNormalKeys = ['grasp', 'cross', 'assault', 'dive', 'spike', 'sweep', 'focus', 'block'];
  const ggNormalKeys  = ['gg_grasp', 'gg_cross', 'gg_slash', 'gg_dive', 'gg_dust', 'gg_sweep', 'gg_focus', 'gg_block'];

  for (const [fighter, spec] of Object.entries(expected)) {
    const got = res[fighter];
    const wantTotal = fighter === 'fang' ? 34 : 30;
    const wantFpTotal = spec.hasAstral ? 31 : wantTotal;
    assert.equal(got.total, wantTotal, `${fighter} total deck`);
    assert.equal(got.normals, 16, `${fighter} total normals`);
    assert.equal(got.fpTotal, wantFpTotal, `${fighter} FighterPreview total`);
    assert.equal(got.fpNormals, 16, `${fighter} FighterPreview normals`);
    assert.equal(got.matrixMax, 16, `${fighter} Normal Matrix totalMax`);
    const allNormalKeys = spec.gg ? ggNormalKeys : stdNormalKeys;
    for (const nk of allNormalKeys) {
      const want = spec.three.includes(nk) ? 3 : (spec.one.includes(nk) ? 1 : 2);
      assert.equal(got.counts[nk], want, `${fighter} ${nk} deck copies`);
      assert.equal(got.matrixPips[nk], want, `${fighter} ${nk} matrix maxCopies`);
    }
  }
});

