import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { buildOpponentBeliefForTier } from '../src/ai/layer1/roster-adapter.ts';
import { queryCardProbabilities } from '../src/ai/layer1/probability-engine.ts';
import { solveStrike } from '../src/ai/layer2/strike-resolver.ts';
import { planNeutralTurn } from '../src/ai/layer3/ismcts.ts';
import { enumerateCanonicalNeutralMacros } from '../src/ai/layer3/force-pruner.ts';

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
      el = { innerHTML: '', textContent: '', style: {}, classList: { add() {}, remove() {} }, dataset: {} };
      elements.set(id, el);
    }
    return el;
  };

  const sandbox: Record<string, any> = {
    console, Math, Object, Array, Map, Set, Number, String, Boolean, RegExp, Date, Error, JSON,
    setTimeout: () => 0,
    clearTimeout: () => {},
    document: {
      body: { classList: { add() {}, remove() {} }, dataset: {} },
      getElementById: getOrCreate,
      querySelector: () => null,
      querySelectorAll: () => [],
    },
    window: {},
    location: { reload: () => {} },
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'exceed_poc.html' });
  return {
    sandbox,
    evalExpr: <T = any>(expr: string): T => vm.runInContext(expr, sandbox) as T,
  };
}

test('Goro registration, Mortal Kombat season metadata, 30-card deck + Set-Aside Torso Rip, portraits, ratings, Czech locale, and schema', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const keys = Object.keys(CHARACTERS);
    const deck = buildDeck('goro', Engine.createRng(17));
    const stats = FighterPreview.computeFighterStats('goro');
    const cplxRanks = new Set(keys.map(k => FighterPreview.computeFighterStats(k).complexity.rank));
    const diffRanks = new Set(keys.map(k => FighterPreview.computeFighterStats(k).difficulty.rank));
    const hasFatalityInDeck = deck.some(c => c.key === 'goro_torso_rip');
    const deckNormalsCount = deck.filter(c => c.type === 'normal').length;
    const deckSpecialsCount = deck.filter(c => c.type === 'special').length;
    const deckUltrasCount = deck.filter(c => c.type === 'ultra').length;
    const normalKeys = new Set(deck.filter(c => c.type === 'normal').map(c => c.key));
    const csChar = I18n.getLocaleData('cs')?.characters?.goro;
    const csFatality = I18n.getLocaleData('cs')?.cards?.goro_torso_rip;
    const csStomp = I18n.getLocaleData('cs')?.cards?.goro_telestomp;
    const csLunge = I18n.getLocaleData('cs')?.cards?.goro_chest_lunge;
    return {
      total: keys.length,
      uniqueCplx: cplxRanks.size,
      uniqueDiff: diffRanks.size,
      exists: !!CHARACTERS.goro,
      name: CHARACTERS.goro.name,
      exceedCost: CHARACTERS.goro.exceedCost,
      isCustom: !!CHARACTERS.goro.isCustom,
      isMK: !!CHARACTERS.goro.isMortalKombat,
      isSF: !!CHARACTERS.goro.isStreetFighter,
      actionForceCost: CHARACTERS.goro.actionForceCost,
      actionStrikePowBonus: CHARACTERS.goro.actionStrikePowBonus,
      deckLen: deck.length,
      hasFatalityInDeck,
      deckNormalsCount,
      deckSpecialsCount,
      deckUltrasCount,
      usesStandardNormals: normalKeys.has('sweep') && normalKeys.has('focus') && normalKeys.has('block') && !normalKeys.has('gg_sweep'),
      hasPhoto: !!FIGHTER_PHOTOS.goro,
      hasHeadshot: !!FIGHTER_HEADSHOTS.goro,
      hasPopout: !!(FIGHTER_POPOUTS.goro && FIGHTER_POPOUTS.goro.base && FIGHTER_POPOUTS.goro.overhang),
      seasonKey: stats.seasonKey,
      hasFatality: !!stats.hasFatality,
      fatalitiesCopies: stats.fatalitiesCopies,
      cplxRank: stats.complexity.rank,
      diffRank: stats.difficulty.rank,
      hasCsLocale: !!(csChar && csChar.blurb && csChar.actionLabel && csFatality && csFatality.text && csStomp && csStomp.boostText && csLunge && csLunge.boostText),
    };
  })()`);

  assert.ok(res.total > 0);
  assert.equal(res.uniqueCplx, res.total);
  assert.equal(res.uniqueDiff, res.total);
  assert.equal(res.exists, true);
  assert.equal(res.name, 'Goro');
  assert.equal(res.exceedCost, 3);
  assert.equal(res.isCustom, true);
  assert.equal(res.isMK, true);
  assert.equal(res.isSF, false);
  assert.equal(res.actionForceCost, 1);
  assert.equal(res.actionStrikePowBonus, 1);
  assert.equal(res.deckLen, 30);
  assert.equal(res.hasFatalityInDeck, false);
  assert.equal(res.deckNormalsCount, 16);
  assert.equal(res.deckSpecialsCount, 10);
  assert.equal(res.deckUltrasCount, 4);
  assert.equal(res.usesStandardNormals, true);
  assert.equal(res.hasPhoto, true);
  assert.equal(res.hasHeadshot, true);
  assert.equal(res.hasPopout, true);
  assert.equal(res.seasonKey, 'mk');
  assert.equal(res.hasFatality, true);
  assert.equal(res.fatalitiesCopies, 1);
  assert.ok(res.cplxRank >= 1 && res.cplxRank <= res.total);
  assert.ok(res.diffRank >= 1 && res.diffRank <= res.total);
  assert.equal(res.hasCsLocale, true);

  execFileSync('node', ['scripts/validate-card-schema.mjs'], { cwd: ROOT, stdio: 'pipe' });
});

test('Goro passives (+1 ARM Normals), onExceed (Draw 1 + Close 2), and Shokan March action (1F Close 2 + Strike, +1 POW in Exceed)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const pullCard = (p, key) => {
      let i = p.hand.findIndex(c => c.key === key);
      if (i !== -1) return p.hand[i];
      i = p.deck.findIndex(c => c.key === key);
      if (i !== -1) { const [c] = p.deck.splice(i, 1); p.hand.push(c); return c; }
      i = p.discard.findIndex(c => c.key === key);
      const [c] = p.discard.splice(i, 1); p.hand.push(c); return c;
    };

    // 1. Normals +1 ARM passive (Sweep base ARM is 0 -> becomes 1; Focus base ARM is 2 -> becomes 3)
    const e1 = new Engine('goro', 'ryu', { silent: true, seed: 201 });
    const g1 = e1.P('p1'), r1 = e1.P('p2');
    e1.draw(g1, 5); e1.draw(r1, 5);
    const sweep1 = pullCard(g1, 'sweep');
    const focus1 = pullCard(g1, 'focus');
    const grab1 = pullCard(g1, 'goro_shokan_grab');
    const sweepStats = SimulateStrikePreview.run(e1.getInformationSet('p1'), sweep1, { isEX: false, isInitiator: true }).effectiveStats;
    const focusStats = SimulateStrikePreview.run(e1.getInformationSet('p1'), focus1, { isEX: false, isInitiator: true }).effectiveStats;
    const grabStats = SimulateStrikePreview.run(e1.getInformationSet('p1'), grab1, { isEX: false, isInitiator: true }).effectiveStats;

    // 2. onExceed: Draw 1 + Close 2
    g1.pos = 1; r1.pos = 6;
    while (g1.gauge.length < 3) g1.gauge.push(g1.deck.pop());
    const handBeforeEx = g1.hand.length;
    e1.doExceed(g1);
    const afterExPos = g1.pos;
    const afterExDrawDelta = g1.hand.length - handBeforeEx;
    const sweepStatsEx = SimulateStrikePreview.run(e1.getInformationSet('p1'), sweep1, { isEX: false, isInitiator: true }).effectiveStats;

    // 3. Shokan March action: Normal (Close 2 + Strike, no +1 POW) vs Exceed (Close 2 + Strike, +1 POW)
    const e2 = new Engine('goro', 'ryu', { silent: true, seed: 202 });
    const g2 = e2.P('p1'), r2 = e2.P('p2');
    e2.draw(g2, 5); e2.draw(r2, 5);
    g2.pos = 2; r2.pos = 6;
    const normalActionLegal = e2.getLegalNeutralActions('p1').some(a => a.type === 'action');
    const resNormal = CHARACTERS.goro.action.resolve(e2, g2, r2);
    const normalPosAfter = g2.pos;
    const normalTriggersStrike = !!resNormal.triggersStrike;

    g2.exceeded = true;
    g2.turnState.actionStrikeThisTurn = true;
    const grasp2 = pullCard(g2, 'grasp');
    const exActionGraspPow = SimulateStrikePreview.run(e2.getInformationSet('p1'), grasp2, { isEX: false, isInitiator: true }).effectiveStats.pow; // base 3 + 1 actionStrikePowBonus = 4

    return {
      sweepArm: sweepStats.arm,
      focusArm: focusStats.arm,
      grabArm: grabStats.arm,
      afterExPos,
      afterExDrawDelta,
      sweepArmEx: sweepStatsEx.arm,
      normalActionLegal,
      normalPosAfter,
      normalTriggersStrike,
      exActionGraspPow,
    };
  })()`);

  assert.equal(res.sweepArm, 1);
  assert.equal(res.focusArm, 3);
  assert.equal(res.grabArm, 1);
  assert.equal(res.afterExPos, 3);
  assert.equal(res.afterExDrawDelta, 1);
  assert.equal(res.sweepArmEx, 1);
  assert.equal(res.normalActionLegal, true);
  assert.equal(res.normalPosAfter, 4);
  assert.equal(res.normalTriggersStrike, true);
  assert.equal(res.exActionGraspPow, 4);
});

test('Goro Specials, Ultras, Boosts, and Set-Aside Torso Rip Fatality (unlock ≤7, instant win, cleanup removal)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const pullCard = (p, key) => {
      let i = p.hand.findIndex(c => c.key === key);
      if (i !== -1) return p.hand[i];
      i = p.deck.findIndex(c => c.key === key);
      if (i !== -1) { const [c] = p.deck.splice(i, 1); p.hand.push(c); return c; }
      i = p.discard.findIndex(c => c.key === key);
      if (i !== -1) { const [c] = p.discard.splice(i, 1); p.hand.push(c); return c; }
      throw new Error('Missing card ' + key);
    };
    const runStrikeWith = (e, c1, c2, responder) => {
      const p1 = e.P('p1'), p2 = e.P('p2');
      const sel1 = e.resolveStrikeCardSelection(p1, { type: 'hand', uid: c1.uid });
      const sel2 = e.resolveStrikeCardSelection(p2, { type: 'hand', uid: c2.uid });
      return e.runStrikeAuto({ initiator: 'p1', attackerSel: sel1, defenderSel: sel2, gaugePay: {} }, (req) => responder ? responder(req) : false);
    };

    // 1. Shokan Grab ignores Guard and pushes 2
    const e1 = new Engine('goro', 'ryu', { silent: true, seed: 301 });
    const g1 = e1.P('p1'), r1 = e1.P('p2');
    e1.draw(g1, 5); e1.draw(r1, 5);
    g1.pos = 4; r1.pos = 5;
    const sg = pullCard(g1, 'goro_shokan_grab'); // POW 5, Ignore Guard, ARM 2, Push 2
    const blk = pullCard(r1, 'block'); // ARM 2, GRD 99 -> ignored by Ignore Guard!
    runStrikeWith(e1, sg, blk);
    const sgOppLoss = 30 - r1.life; // 5 - 2 = 3 (not stunned by Block!)
    const sgOppPos = r1.pos; // 5 -> 7

    // 2. Green Fireball at Range 4+: +1 POW and +1 Gauge on hit
    const e2 = new Engine('goro', 'ryu', { silent: true, seed: 302 });
    const g2 = e2.P('p1'), r2 = e2.P('p2');
    e2.draw(g2, 5); e2.draw(r2, 5);
    g2.pos = 2; r2.pos = 6; // Range 4
    const gf = pullCard(g2, 'goro_green_fireball');
    const gr2 = pullCard(r2, 'grasp'); // whiffs at Range 4
    const g2GaugeBefore = g2.gauge.length;
    runStrikeWith(e2, gf, gr2);
    const gfOppLoss = 30 - r2.life; // 4 + 1 = 5
    const gfGaugeGain = g2.gauge.length - g2GaugeBefore; // 1 from hit + 1 from card cleanup = 2

    // 3. Punch Walk ignores Armor, advances 2 before and 1 on hit
    const e3 = new Engine('goro', 'ryu', { silent: true, seed: 303 });
    const g3 = e3.P('p1'), r3 = e3.P('p2');
    e3.draw(g3, 5); e3.draw(r3, 5);
    g3.pos = 2; r3.pos = 5;
    const pw = pullCard(g3, 'goro_punch_walk'); // POW 4, SPD 4, Ignore Armor
    const foc3 = pullCard(r3, 'focus'); // ARM 2 ignored
    runStrikeWith(e3, pw, foc3);
    const pwOppLoss = 30 - r3.life; // 4
    const pwGoroPos = g3.pos; // 2 -> 4 (Before Adv 2, now adjacent so Hit Adv 1 stops/passes -> 4 or 6)

    // 4. Leaping Stomp: stunImmune + adjacent placement boost
    const e4 = new Engine('goro', 'ryu', { silent: true, seed: 304 });
    const g4 = e4.P('p1'), r4 = e4.P('p2');
    e4.draw(g4, 5); e4.draw(r4, 5);
    g4.pos = 2; r4.pos = 6;
    const stomp = pullCard(g4, 'goro_telestomp');
    e4.playBoost(g4, r4, stomp.uid, [], { teleportSpace: 7 });
    const stompBoostPos = g4.pos;

    // 5. Chest Lunge boost: nowDraw 2, nowClose 1
    const e5 = new Engine('goro', 'ryu', { silent: true, seed: 305 });
    const g5 = e5.P('p1'), r5 = e5.P('p2');
    e5.draw(g5, 5); e5.draw(r5, 5);
    g5.pos = 2; r5.pos = 6;
    const cl = pullCard(g5, 'goro_chest_lunge');
    const handBeforeCl = g5.hand.length;
    e5.playBoost(g5, r5, cl.uid, []);
    const clHandDelta = g5.hand.length - handBeforeCl; // -1 played + 2 drawn = +1
    const clPos = g5.pos; // 2 -> 3

    // 6. Torso Rip Fatality: locked at 8 HP, unlocked at ≤7 HP when Exceeded, wins game on hit dealing damage
    const e6 = new Engine('goro', 'ryu', { silent: true, seed: 306 });
    const g6 = e6.P('p1'), r6 = e6.P('p2');
    e6.draw(g6, 5); e6.draw(r6, 5);
    g6.exceeded = true;
    r6.life = 8;
    e6.checkFatalityUnlock();
    const unlockedAt8 = g6.hand.some(c => c.key === 'goro_torso_rip');
    r6.life = 7;
    e6.checkFatalityUnlock();
    const unlockedAt7 = g6.hand.some(c => c.key === 'goro_torso_rip');
    const tr = g6.hand.find(c => c.key === 'goro_torso_rip');
    while (g6.gauge.length < 2) g6.gauge.push(g6.deck.pop());
    g6.pos = 4; r6.pos = 6; // Range 2 -> Before Close 1 reaches Range 1!
    const ryuSpike6 = pullCard(r6, 'spike');
    runStrikeWith(e6, tr, ryuSpike6);

    return {
      sgOppLoss, sgOppPos,
      gfOppLoss, gfGaugeGain,
      pwOppLoss, pwGoroPos,
      stompBoostPos,
      clHandDelta, clPos,
      unlockedAt8, unlockedAt7,
      gameOver: e6.gameOver,
      winner: e6.winner,
      winReason: e6.winReason,
      winCardName: e6.winCardName,
    };
  })()`);

  assert.equal(res.sgOppLoss, 3);
  assert.equal(res.sgOppPos, 7);
  assert.equal(res.gfOppLoss, 4);
  assert.equal(res.gfGaugeGain, 2);
  assert.equal(res.pwOppLoss, 4);
  assert.equal(res.pwGoroPos >= 4, true);
  assert.equal(res.stompBoostPos, 7);
  assert.equal(res.clHandDelta, 1);
  assert.equal(res.clPos, 3);
  assert.equal(res.unlockedAt8, false);
  assert.equal(res.unlockedAt7, true);
  assert.equal(res.gameOver, true);
  assert.equal(res.winner, 'p1');
  assert.equal(res.winReason, 'fatality');
  assert.equal(res.winCardName, 'Torso Rip');
});

test('Goro Modern AI Layer 1/2/3 compatibility, Strike Preview parity, and full headless match vs Raiden', () => {
  const { evalExpr } = loadGameSandbox();
  const globals = evalExpr('({ CHARACTERS, NORMALS, GG_NORMALS, Engine, SimulateStrikePreview })');
  const e = new globals.Engine('goro', 'raiden', { silent: true, seed: 505 });
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  e.draw(p1, 5);
  e.draw(p2, 5);
  p1.pos = 3;
  p2.pos = 6;

  // Normal Goro enumerates Shokan March action macro when affordable
  const normMacros = enumerateCanonicalNeutralMacros(e, 'p1', globals as any);
  assert.ok(normMacros.length > 0, 'ForcePruner produces canonical macros for Goro');

  // Layer 1 Belief: Torso Rip starts set_aside -> prob 0 until unlocked at <=7 Life in Exceed
  const info1 = e.getInformationSet('p2');
  const belief1 = buildOpponentBeliefForTier(info1, globals as any, 'bayesian');
  assert.equal(queryCardProbabilities(belief1.compiled.state, 'goro_torso_rip', belief1.compiled).bayesian.probAtLeastOne, 0);

  for (let i = 0; i < 5; i++) p1.gauge.push(p1.deck.pop());
  e.doExceed(p1);
  p2.life = 7;
  e.checkFatalityUnlock();

  const info2 = e.getInformationSet('p2');
  const belief2 = buildOpponentBeliefForTier(info2, globals as any, 'bayesian');
  assert.equal(queryCardProbabilities(belief2.compiled.state, 'goro_torso_rip', belief2.compiled).bayesian.probAtLeastOne, 1);

  const fatalityCard = p1.hand.find((c: any) => c.key === 'goro_torso_rip');
  assert.ok(fatalityCard, 'Torso Rip must unlock to hand at <=7 Life in Exceed');

  // Strike Preview parity for Torso Rip (instant win vs 0 Armor at Range 2 via Before Close 1)
  p1.pos = 4;
  p2.pos = 6;
  const pv = globals.SimulateStrikePreview.run(e.getInformationSet('p1'), fatalityCard, { isEX: false, isInitiator: true });
  assert.equal(pv.isFatalityInstantWin, true);
  assert.equal(pv.isPublicStateLethal, true);

  // Layer 2 Strike Resolver: Torso Rip legal as initiator, never as defender
  p1.pos = 4;
  p2.pos = 5;
  const p1Info = e.getInformationSet('p1');
  const eq = solveStrike(p1Info, globals as any, {
    mode: 'waterfill',
    actorInitiates: true,
    seed: 77,
    maxIterations: 25,
  });
  assert.ok(eq.actions.some((a) => a.cardKey === 'goro_torso_rip'), 'Torso Rip must be legal when initiating');

  const defEq = solveStrike(p1Info, globals as any, {
    mode: 'waterfill',
    actorInitiates: false,
    seed: 78,
    maxIterations: 20,
  });
  assert.ok(!defEq.actions.some((a) => a.cardKey === 'goro_torso_rip'), 'Torso Rip must NEVER be legal when defending');

  // Layer 3 ForcePruner never spends Torso Rip as Force; IS-MCTS chooses a valid neutral plan
  const macros = enumerateCanonicalNeutralMacros(e, 'p1', globals as any);
  for (const m of macros) {
    const uids: string[] = Array.isArray(m.payload.forceUids) ? m.payload.forceUids : [];
    assert.ok(!uids.includes(fatalityCard.uid), `Macro ${m.actionId} tried to spend Torso Rip as Force`);
  }
  const plan = planNeutralTurn(p1Info, globals as any, { seed: 99, rollouts: 12 });
  assert.ok(plan && plan.chosenMacro && plan.chosenMacro.actionId, 'IS-MCTS must produce a valid neutral plan for Goro');

  // Full headless Goro vs Raiden match to completion without errors
  const match = globals.Engine.runHeadlessMatch('goro', 'raiden', { seed: 888, maxTurns: 120 });
  assert.ok(match && match.turns > 0, 'Headless Goro vs Raiden match must run cleanly');
});

test('Cross-roster fixes: non-continuous nowDraw/nowClose boosts, Goro MK stat band, dynamic action labels, and CS actionLabel parity', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const pullCard = (p, key) => {
      let i = p.hand.findIndex(c => c.key === key);
      if (i !== -1) return p.hand[i];
      i = p.deck.findIndex(c => c.key === key);
      if (i !== -1) { const [c] = p.deck.splice(i, 1); p.hand.push(c); return c; }
      i = p.discard.findIndex(c => c.key === key);
      if (i !== -1) { const [c] = p.discard.splice(i, 1); p.hand.push(c); return c; }
      throw new Error('Missing card ' + key);
    };

    // 1. Non-continuous boosts with nowDraw / nowClose must execute those fields
    const eb = new Engine('baiken', 'ryu', { silent: true, seed: 601 });
    const bk = eb.P('p1'), rb = eb.P('p2');
    eb.draw(bk, 5); eb.draw(rb, 5);
    bk.pos = 2; rb.pos = 6;
    const kara = pullCard(bk, 'baiken_karatakewari');
    const bkHandBefore = bk.hand.length;
    eb.playBoost(bk, rb, kara.uid, []);
    const karaPos = bk.pos;
    const karaHandDelta = bk.hand.length - bkHandBefore;

    const eg1 = new Engine('giovanna', 'ryu', { silent: true, seed: 602 });
    const g1 = eg1.P('p1'), rg1 = eg1.P('p2');
    eg1.draw(g1, 5); eg1.draw(rg1, 5);
    g1.pos = 2; rg1.pos = 6;
    const sol = pullCard(g1, 'gio_sol_nascente');
    const g1HandBefore = g1.hand.length;
    eg1.playBoost(g1, rg1, sol.uid, []);
    const solPos = g1.pos;
    const solHandDelta = g1.hand.length - g1HandBefore;

    const eg2 = new Engine('giovanna', 'ryu', { silent: true, seed: 603 });
    const g2 = eg2.P('p1'), rg2 = eg2.P('p2');
    eg2.draw(g2, 5); eg2.draw(rg2, 5);
    g2.pos = 2; rg2.pos = 6;
    const vent = pullCard(g2, 'gio_ventania');
    const g2HandBefore = g2.hand.length;
    eg2.playBoost(g2, rg2, vent.uid, []);
    const ventPos = g2.pos;
    const ventHandDelta = g2.hand.length - g2HandBefore;

    // 2. Goro stat band parity with MK fighters
    const goroSpecials = CHARACTERS.goro.specials.filter(c => !c.isFatality);
    const avg = (arr, k) => arr.reduce((s, c) => s + (c[k] || 0), 0) / arr.length;
    const avgPow = Number(avg(goroSpecials, 'pow').toFixed(2));
    const avgSpd = Number(avg(goroSpecials, 'spd').toFixed(2));
    const avgArm = Number(avg(goroSpecials, 'arm').toFixed(2));
    const avgGrd = Number(avg(goroSpecials, 'grd').toFixed(2));

    // 3. Dynamic charActionLabel for Goro Normal vs Exceeded
    const normalActionLabel = charActionLabel({ characterKey: 'goro', exceeded: false });
    const exceededActionLabel = charActionLabel({ characterKey: 'goro', exceeded: true });

    // 4. EN/CS text consistency on Leaping Stomp & complete CS actionLabel coverage
    const stompEn = CHARACTERS.goro.specials.find(c => c.key === 'goro_telestomp').text;
    const csData = I18n.getLocaleData('cs');
    const stompCs = csData.cards.goro_telestomp.text;
    const missingCsActionLabels = Object.keys(CHARACTERS)
      .filter(k => CHARACTERS[k].action && !(csData.characters[k] && csData.characters[k].actionLabel));
    const goroCsActionLabel = csData.characters.goro.actionLabel;
    const goroCsLungeBoost = csData.cards.goro_chest_lunge.boostText;

    return {
      karaPos, karaHandDelta,
      solPos, solHandDelta,
      ventPos, ventHandDelta,
      avgPow, avgSpd, avgArm, avgGrd,
      normalActionLabel, exceededActionLabel,
      stompEn, stompCs,
      missingCsActionLabels,
      goroCsActionLabel,
      goroCsLungeBoost,
    };
  })()`);

  assert.equal(res.karaPos, 4);
  assert.equal(res.karaHandDelta, 0);
  assert.equal(res.solPos, 3);
  assert.equal(res.solHandDelta, 0);
  assert.equal(res.ventPos, 5);
  assert.equal(res.ventHandDelta, -1);

  assert.equal(res.avgPow, 4.57);
  assert.equal(res.avgSpd, 3);
  assert.equal(res.avgArm, 0.71);
  assert.equal(res.avgGrd, 2.14);

  assert.equal(res.normalActionLabel, 'Close 2. Strike.');
  assert.equal(res.exceededActionLabel, 'Close 2. Strike with +1 POW.');
  assert.ok(res.stompEn.includes('Place yourself on an empty space adjacent to the opponent.'));
  assert.ok(!res.stompEn.includes('cannot be Stunned'));
  assert.ok(res.stompCs.includes('Umísti se na prázdné pole sousedící se soupeřem.'));
  assert.ok(!res.stompCs.includes('nemůže být Omráčen'));
  assert.deepEqual(res.missingCsActionLabels, []);
  assert.equal(res.goroCsActionLabel, 'Přiblížení 2, Úder');
  assert.equal(res.goroCsLungeBoost, 'Dober 2. Přiblížení 1.');
});

test('Dynamic MK fatalityThreshold in Modern AI Exceed urgency check (Goro triggers at ≤7 HP, not 8 HP)', async () => {
  const { evalExpr } = loadGameSandbox();
  const globals = evalExpr('({ CHARACTERS, NORMALS, GG_NORMALS, Engine, SimulateStrikePreview })');
  const { scoreNeutralActionQuick } = await import('../src/ai/layer3/neutral-evaluator.ts');
  const e = new globals.Engine('goro', 'axl', { silent: true, seed: 701 });
  const g = e.P('p1');
  const a = e.P('p2');
  e.draw(g, 5);
  e.draw(a, 5);
  while (g.gauge.length < 3) g.gauge.push(g.deck.pop());
  g.pos = 2;
  a.pos = 6;
  const exMacro = enumerateCanonicalNeutralMacros(e, 'p1', globals as any).find((m) => m.payload.type === 'exceed');
  assert.ok(exMacro, 'Goro must enumerate Exceed macro with 3 Gauge');

  a.life = 8;
  const scoreAt8 = scoreNeutralActionQuick(e, 'p1', exMacro, globals as any);
  a.life = 7;
  const scoreAt7 = scoreNeutralActionQuick(e, 'p1', exMacro, globals as any);
  assert.ok(scoreAt7 - scoreAt8 >= 2.0, `Expected Goro Exceed urgency jump at 7 HP vs 8 HP (got ${scoreAt8.toFixed(2)} -> ${scoreAt7.toFixed(2)})`);
});

