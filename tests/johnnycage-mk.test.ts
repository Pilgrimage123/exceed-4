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
import { scoreNeutralActionQuick } from '../src/ai/layer3/neutral-evaluator.ts';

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

test('Johnny Cage registration, MK metadata, 30-card deck + Set-Aside Head Uppercut, portraits, ratings, Czech locale, and schema', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const keys = Object.keys(CHARACTERS);
    const deck = buildDeck('johnnycage', Engine.createRng(19));
    const stats = FighterPreview.computeFighterStats('johnnycage');
    const cplxRanks = new Set(keys.map(k => FighterPreview.computeFighterStats(k).complexity.rank));
    const diffRanks = new Set(keys.map(k => FighterPreview.computeFighterStats(k).difficulty.rank));
    const csData = I18n.getLocaleData('cs');
    const csChar = csData?.characters?.johnnycage;
    const allCardKeys = CHARACTERS.johnnycage.specials.map(c => c.key);
    const missingCsCards = allCardKeys.filter(k => !(csData?.cards?.[k]?.text && csData?.cards?.[k]?.boostText));
    return {
      total: keys.length,
      uniqueCplx: cplxRanks.size,
      uniqueDiff: diffRanks.size,
      exists: !!CHARACTERS.johnnycage,
      name: CHARACTERS.johnnycage.name,
      exceedCost: CHARACTERS.johnnycage.exceedCost,
      isCustom: !!CHARACTERS.johnnycage.isCustom,
      isMK: !!CHARACTERS.johnnycage.isMortalKombat,
      isSF: !!CHARACTERS.johnnycage.isStreetFighter,
      deckLen: deck.length,
      hasFatalityInDeck: deck.some(c => c.key === 'johnnycage_head_uppercut'),
      deckNormalsCount: deck.filter(c => c.type === 'normal').length,
      deckSpecialsCount: deck.filter(c => c.type === 'special').length,
      deckUltrasCount: deck.filter(c => c.type === 'ultra').length,
      hasPhoto: !!FIGHTER_PHOTOS.johnnycage,
      hasHeadshot: !!FIGHTER_HEADSHOTS.johnnycage,
      hasPopout: !!(FIGHTER_POPOUTS.johnnycage && FIGHTER_POPOUTS.johnnycage.base && FIGHTER_POPOUTS.johnnycage.overhang),
      seasonKey: stats.seasonKey,
      hasFatality: !!stats.hasFatality,
      fatalitiesCopies: stats.fatalitiesCopies,
      cplxRank: stats.complexity.rank,
      diffRank: stats.difficulty.rank,
      hasCsChar: !!(csChar && csChar.blurb && csChar.innateText && csChar.exceedText),
      missingCsCards,
    };
  })()`);

  assert.ok(res.total >= 57);
  assert.equal(res.uniqueCplx, res.total);
  assert.equal(res.uniqueDiff, res.total);
  assert.equal(res.exists, true);
  assert.equal(res.name, 'Johnny Cage');
  assert.equal(res.exceedCost, 3);
  assert.equal(res.isCustom, true);
  assert.equal(res.isMK, true);
  assert.equal(res.isSF, false);
  assert.equal(res.deckLen, 30);
  assert.equal(res.hasFatalityInDeck, false);
  assert.equal(res.deckNormalsCount, 16);
  assert.equal(res.deckSpecialsCount, 10);
  assert.equal(res.deckUltrasCount, 4);
  assert.equal(res.hasPhoto, true);
  assert.equal(res.hasHeadshot, true);
  assert.equal(res.hasPopout, true);
  assert.equal(res.seasonKey, 'mk');
  assert.equal(res.hasFatality, true);
  assert.equal(res.fatalitiesCopies, 1);
  assert.ok(res.cplxRank >= 1 && res.cplxRank <= res.total);
  assert.ok(res.diffRank >= 1 && res.diffRank <= res.total);
  assert.equal(res.hasCsChar, true);
  assert.deepEqual(JSON.parse(JSON.stringify(res.missingCsCards)), []);

  execFileSync('node', ['scripts/validate-card-schema.mjs'], { cwd: ROOT, stdio: 'pipe' });
});

test('Johnny Cage Spotlight Face-Up mechanics, initiator-only restriction, Exceed Green Shadow, and Strike Preview parity', () => {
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

    const e = new Engine('johnnycage', 'ryu', { silent: true, seed: 201 });
    const jc = e.P('p1'), ryu = e.P('p2');
    e.draw(jc, 5); e.draw(ryu, 5);
    jc.pos = 3; ryu.pos = 6; // Range 3

    const sk = pullCard(jc, 'johnnycage_shadow_kick');
    const sr = pullCard(jc, 'johnnycage_shadow_rush');
    const sw = pullCard(jc, 'sweep');
    const fat = CHARACTERS.johnnycage.specials.find(c => c.key === 'johnnycage_head_uppercut');

    const canSpecial = CHARACTERS.johnnycage.canGoFaceUp(sk);
    const canUltra = CHARACTERS.johnnycage.canGoFaceUp(sr);
    const canNormal = CHARACTERS.johnnycage.canGoFaceUp(sw);
    const canFatality = CHARACTERS.johnnycage.canGoFaceUp(fat);

    // Classic AI policy must never choose Face Up when defending
    const policy = Engine.createClassicAiPolicy('champion', Engine.createRng(7));
    const aiDefFaceUp = policy.chooseFaceUp(e, jc, ryu, sk, false, false);

    // Strike Preview parity: Normal face-up adds +1 POW and +1 Gauge; Exceed face-up adds +1 POW/+1 SPD/+1 Gauge/+Advantage
    const pvNormDown = SimulateStrikePreview.run(e.getInformationSet('p1'), sk, { isEX: false, isInitiator: true, faceUp: false });
    const pvNormUp = SimulateStrikePreview.run(e.getInformationSet('p1'), sk, { isEX: false, isInitiator: true, faceUp: true });
    const pvDefUp = SimulateStrikePreview.run(e.getInformationSet('p1'), sk, { isEX: false, isInitiator: false, faceUp: true });

    // Live Normal Face-Up Strike: Shadow Kick (4 + 1 = 5 POW) vs Ryu Spike (0 ARM), gains 1 Spotlight Gauge + 1 cleanup = +2 Gauge
    const ryuSpike = pullCard(ryu, 'spike');
    const gBeforeNorm = jc.gauge.length;
    e.setFaceUpThisStrike(jc, true);
    const sel1 = e.resolveStrikeCardSelection(jc, { type: 'hand', uid: sk.uid });
    const sel2 = e.resolveStrikeCardSelection(ryu, { type: 'hand', uid: ryuSpike.uid });
    const normRes = e.runStrikeAuto({ initiator: 'p1', attackerSel: sel1, defenderSel: sel2, gaugePay: {} }, () => false);
    const normDmg = 30 - ryu.life;
    const normGaugeDelta = jc.gauge.length - gBeforeNorm;
    const normPushPos = ryu.pos; // 6 -> 7

    // Exceed: onExceed draws 1, Face-Up gives +1 POW, +1 SPD, Hit +1 Gauge & Advantage
    const e2 = new Engine('johnnycage', 'ryu', { silent: true, seed: 202 });
    const jc2 = e2.P('p1'), ryu2 = e2.P('p2');
    e2.draw(jc2, 5); e2.draw(ryu2, 5);
    while (jc2.gauge.length < 3) jc2.gauge.push(jc2.deck.pop());
    const handBeforeEx = jc2.hand.length;
    e2.doExceed(jc2);
    const exDrawDelta = jc2.hand.length - handBeforeEx;

    // Defending Counter mechanics: +1 GRD innate (+1 ARM/+1 GRD Exceed), Nut Punch +2 SPD defending, defending Hit grants Spotlight Gauge (+Advantage in Exceed)
    const eDef = new Engine('johnnycage', 'ryu', { silent: true, seed: 203 });
    const jcD = eDef.P('p1'), ryuD = eDef.P('p2');
    eDef.draw(jcD, 5); eDef.draw(ryuD, 5);
    jcD.pos = 4; ryuD.pos = 5;
    const npD = pullCard(jcD, 'johnnycage_nut_punch'); // 3/4/0/2 (+2 SPD defending)
    const pvDefNp = SimulateStrikePreview.run(eDef.getInformationSet('p1'), npD, { isEX: false, isInitiator: false });
    if (pvDefNp.effectiveStats.spd !== 6 || pvDefNp.effectiveStats.grd !== 3) {
      throw new Error('Expected defending Nut Punch SPD 6 / GRD 3, got ' + JSON.stringify(pvDefNp.effectiveStats));
    }
    const ryuSweepD = pullCard(ryuD, 'sweep'); // 6/2/0/0 — slower than defending Nut Punch SPD 6
    const gBeforeDef = jcD.gauge.length;
    eDef.runStrikeAuto({
      initiator: 'p2',
      attackerSel: eDef.resolveStrikeCardSelection(ryuD, { type: 'hand', uid: ryuSweepD.uid }),
      defenderSel: eDef.resolveStrikeCardSelection(jcD, { type: 'hand', uid: npD.uid }),
      gaugePay: {},
    }, () => false);
    if (jcD.gauge.length !== gBeforeDef + 2) {
      throw new Error('Expected defending Johnny Cage Nut Punch hit to grant Spotlight +1 Gauge + 1 cleanup = +2 Gauge, got ' + (jcD.gauge.length - gBeforeDef));
    }

    jc2.pos = 3; ryu2.pos = 6;
    const sk2 = pullCard(jc2, 'johnnycage_shadow_kick');
    const pvExUp = SimulateStrikePreview.run(e2.getInformationSet('p1'), sk2, { isEX: false, isInitiator: true, faceUp: true });

    const ryuSpike2 = pullCard(ryu2, 'spike');
    const gBeforeEx = jc2.gauge.length;
    e2.setFaceUpThisStrike(jc2, true);
    const s1 = e2.resolveStrikeCardSelection(jc2, { type: 'hand', uid: sk2.uid });
    const s2 = e2.resolveStrikeCardSelection(ryu2, { type: 'hand', uid: ryuSpike2.uid });
    const exRes = e2.runStrikeAuto({ initiator: 'p1', attackerSel: s1, defenderSel: s2, gaugePay: {} }, () => false);

    return {
      canSpecial, canUltra, canNormal, canFatality,
      aiDefFaceUp,
      pvNormDownPow: pvNormDown.effectiveStats.pow,
      pvNormUpPow: pvNormUp.effectiveStats.pow,
      pvNormUpSpd: pvNormUp.effectiveStats.spd,
      pvNormUpEffects: pvNormUp.effectsSummary,
      pvDefUpPow: pvDefUp.effectiveStats.pow,
      normDmg,
      normGaugeDelta,
      normPushPos,
      normNextActive: normRes.nextActive,
      exDrawDelta,
      pvExUpPow: pvExUp.effectiveStats.pow,
      pvExUpSpd: pvExUp.effectiveStats.spd,
      pvExUpEffects: pvExUp.effectsSummary,
      exDmg: 30 - ryu2.life,
      exGaugeDelta: jc2.gauge.length - gBeforeEx,
      exNextActive: exRes.nextActive,
    };
  })()`);

  assert.equal(res.canSpecial, true);
  assert.equal(res.canUltra, true);
  assert.equal(res.canNormal, false);
  assert.equal(res.canFatality, false);
  assert.equal(res.aiDefFaceUp, false);
  assert.equal(res.pvNormDownPow, 4);
  assert.equal(res.pvNormUpPow, 5);
  assert.equal(res.pvNormUpSpd, 4);
  assert.ok(res.pvNormUpEffects.includes('+1 Gauge'));
  assert.equal(res.pvDefUpPow, 4);
  assert.equal(res.normDmg, 5);
  assert.equal(res.normGaugeDelta, 2);
  assert.equal(res.normPushPos, 7);
  assert.equal(res.exDrawDelta, 1);
  assert.equal(res.pvExUpPow, 5);
  assert.equal(res.pvExUpSpd, 5);
  assert.ok(res.pvExUpEffects.includes('+1 Gauge'));
  assert.ok(res.pvExUpEffects.includes('+Advantage'));
  assert.equal(res.exDmg, 5);
  assert.equal(res.exGaugeDelta, 2);
  assert.equal(res.exNextActive, 'p1');
});

test('Johnny Cage Specials, Ultras, Boosts, and Set-Aside Head Uppercut Fatality', () => {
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
    const runStrikeWith = (e, c1, c2, responder) => {
      const p1 = e.P('p1'), p2 = e.P('p2');
      const sel1 = e.resolveStrikeCardSelection(p1, { type: 'hand', uid: c1.uid });
      const sel2 = e.resolveStrikeCardSelection(p2, { type: 'hand', uid: c2.uid });
      return e.runStrikeAuto({ initiator: 'p1', attackerSel: sel1, defenderSel: sel2, gaugePay: {} }, (req) => responder ? responder(req) : false);
    };

    // 1. Nut Punch ignores Guard and grants Advantage
    const e1 = new Engine('johnnycage', 'ryu', { silent: true, seed: 301 });
    const j1 = e1.P('p1'), r1 = e1.P('p2');
    e1.draw(j1, 5); e1.draw(r1, 5);
    j1.pos = 4; r1.pos = 5;
    const np = pullCard(j1, 'johnnycage_nut_punch');
    const blk = pullCard(r1, 'block');
    const r1Res = runStrikeWith(e1, np, blk);
    const npOppLoss = 30 - r1.life; // 3 POW - 2 ARM = 1 (ignores Block GRD!)
    const npNextActive = r1Res.nextActive;
    const npOppPos = r1.pos; // pushed 5 -> 6

    // 2. Forceball retreats 1 and gains 1 Gauge on hit (+1 cleanup = 2)
    const e2 = new Engine('johnnycage', 'ryu', { silent: true, seed: 302 });
    const j2 = e2.P('p1'), r2 = e2.P('p2');
    e2.draw(j2, 5); e2.draw(r2, 5);
    j2.pos = 3; r2.pos = 6;
    const fb = pullCard(j2, 'johnnycage_forceball');
    const gr2 = pullCard(r2, 'grasp');
    const g2Before = j2.gauge.length;
    runStrikeWith(e2, fb, gr2);
    const fbPos = j2.pos; // 3 -> 2
    const fbOppLoss = 30 - r2.life; // 3
    const fbGaugeGain = j2.gauge.length - g2Before; // 2

    // 3. Rising Shadow ignores Armor and pushes 2
    const e3 = new Engine('johnnycage', 'ryu', { silent: true, seed: 303 });
    const j3 = e3.P('p1'), r3 = e3.P('p2');
    e3.draw(j3, 5); e3.draw(r3, 5);
    j3.pos = 4; r3.pos = 5;
    const rs = pullCard(j3, 'johnnycage_rising_shadow');
    const foc3 = pullCard(r3, 'focus'); // ARM 2 ignored
    runStrikeWith(e3, rs, foc3);
    const rsOppLoss = 30 - r3.life; // full 5

    // 4. Flip Kick boost moves up to 2 and draws 1
    const e4 = new Engine('johnnycage', 'ryu', { silent: true, seed: 304 });
    const j4 = e4.P('p1'), r4 = e4.P('p2');
    e4.draw(j4, 5); e4.draw(r4, 5);
    j4.pos = 2; r4.pos = 6;
    const fk = pullCard(j4, 'johnnycage_flip_kick');
    const handBeforeFk = j4.hand.length;
    e4.playBoost(j4, r4, fk.uid, [], { moveDirection: 'advance', advanceSteps: 2 });
    const fkPos = j4.pos; // 4
    const fkHandDelta = j4.hand.length - handBeforeFk; // -1 + 1 = 0

    // 5. Head Uppercut Fatality: locked at 7 HP, unlocks at <=6 HP in Exceed, Close 1 connects from Range 2, wins game
    const e5 = new Engine('johnnycage', 'ryu', { silent: true, seed: 305 });
    const j5 = e5.P('p1'), r5 = e5.P('p2');
    e5.draw(j5, 5); e5.draw(r5, 5);
    j5.exceeded = true;
    r5.life = 7;
    e5.checkFatalityUnlock();
    const unlockedAt7 = j5.hand.some(c => c.key === 'johnnycage_head_uppercut');
    r5.life = 6;
    e5.checkFatalityUnlock();
    const unlockedAt6 = j5.hand.some(c => c.key === 'johnnycage_head_uppercut');
    const hu = j5.hand.find(c => c.key === 'johnnycage_head_uppercut');
    while (j5.gauge.length < 2) j5.gauge.push(j5.deck.pop());
    j5.pos = 4; r5.pos = 6; // Range 2 -> Before Close 1 reaches Range 1!
    const sp5 = pullCard(r5, 'spike');
    runStrikeWith(e5, hu, sp5);

    return {
      npOppLoss, npNextActive, npOppPos,
      fbPos, fbOppLoss, fbGaugeGain,
      rsOppLoss,
      fkPos, fkHandDelta,
      unlockedAt7, unlockedAt6,
      gameOver: e5.gameOver,
      winner: e5.winner,
      winReason: e5.winReason,
      winCardName: e5.winCardName,
    };
  })()`);

  assert.equal(res.npOppLoss, 1);
  assert.equal(res.npOppPos, 6);
  assert.equal(res.fbPos, 2);
  assert.equal(res.fbOppLoss, 3);
  assert.equal(res.fbGaugeGain, 2);
  assert.equal(res.rsOppLoss, 5);
  assert.equal(res.fkPos, 4);
  assert.equal(res.fkHandDelta, 0);
  assert.equal(res.unlockedAt7, false);
  assert.equal(res.unlockedAt6, true);
  assert.equal(res.gameOver, true);
  assert.equal(res.winner, 'p1');
  assert.equal(res.winReason, 'fatality');
  assert.equal(res.winCardName, 'Head Uppercut');
});

test('Johnny Cage Modern AI Layer 1/2/3 compatibility, initiator-only Face-Up CFR+, Exceed urgency, and headless match', () => {
  const { evalExpr } = loadGameSandbox();
  const globals = evalExpr('({ CHARACTERS, NORMALS, GG_NORMALS, Engine, SimulateStrikePreview })');
  const e = new globals.Engine('johnnycage', 'scorpion', { silent: true, seed: 505 });
  const p1 = e.P('p1'), p2 = e.P('p2');
  e.draw(p1, 5); e.draw(p2, 5);
  p1.pos = 3; p2.pos = 5;

  // Exceed urgency jump at 6 HP vs 7 HP
  while (p1.gauge.length < 3) p1.gauge.push(p1.deck.pop());
  const exMacro = enumerateCanonicalNeutralMacros(e, 'p1', globals as any).find((m) => m.payload.type === 'exceed');
  assert.ok(exMacro, 'Johnny Cage must enumerate Exceed macro with 3 Gauge');
  p2.life = 7;
  const s7 = scoreNeutralActionQuick(e, 'p1', exMacro, globals as any);
  p2.life = 6;
  const s6 = scoreNeutralActionQuick(e, 'p1', exMacro, globals as any);
  assert.ok(s6 - s7 >= 2.0, `Expected Exceed urgency jump at 6 HP vs 7 HP (${s7.toFixed(2)} -> ${s6.toFixed(2)})`);

  // Layer 1 Belief: Head Uppercut starts at prob 0, flips to 1 after unlock
  const infoBefore = e.getInformationSet('p2');
  const beliefBefore = buildOpponentBeliefForTier(infoBefore, globals as any, 'bayesian');
  assert.equal(queryCardProbabilities(beliefBefore.compiled.state, 'johnnycage_head_uppercut', beliefBefore.compiled).bayesian.probAtLeastOne, 0);

  while (p1.gauge.length < 5) p1.gauge.push(p1.deck.pop());
  e.doExceed(p1);
  p2.life = 6;
  e.checkFatalityUnlock();

  const infoAfter = e.getInformationSet('p2');
  const beliefAfter = buildOpponentBeliefForTier(infoAfter, globals as any, 'bayesian');
  assert.equal(queryCardProbabilities(beliefAfter.compiled.state, 'johnnycage_head_uppercut', beliefAfter.compiled).bayesian.probAtLeastOne, 1);

  const fatalityCard = p1.hand.find((c: any) => c.key === 'johnnycage_head_uppercut');
  assert.ok(fatalityCard, 'Head Uppercut must unlock to hand');

  // Strike Preview instant-win check from Range 2 via Before Close 1
  const pv = globals.SimulateStrikePreview.run(e.getInformationSet('p1'), fatalityCard, { isEX: false, isInitiator: true });
  assert.equal(pv.isFatalityInstantWin, true);
  assert.equal(pv.isPublicStateLethal, true);

  // Layer 2 CFR+: Fatality and Face-Up legal when initiating, NEVER when defending
  const p1Info = e.getInformationSet('p1');
  const initEq = solveStrike(p1Info, globals as any, { mode: 'waterfill', actorInitiates: true, seed: 71, maxIterations: 25 });
  assert.ok(initEq.actions.some((a) => a.cardKey === 'johnnycage_head_uppercut'), 'Head Uppercut legal when initiating');

  const defEq = solveStrike(p1Info, globals as any, { mode: 'waterfill', actorInitiates: false, seed: 72, maxIterations: 20 });
  assert.ok(!defEq.actions.some((a) => a.cardKey === 'johnnycage_head_uppercut'), 'Head Uppercut NEVER legal when defending');
  assert.ok(!defEq.actions.some((a) => a.faceUp), 'Face-Up initiation NEVER legal when defending');

  // Layer 3 ForcePruner never spends Head Uppercut as Force; IS-MCTS returns valid plan
  const macros = enumerateCanonicalNeutralMacros(e, 'p1', globals as any);
  for (const m of macros) {
    const uids: string[] = Array.isArray(m.payload.forceUids) ? m.payload.forceUids : [];
    assert.ok(!uids.includes(fatalityCard.uid), `Macro ${m.actionId} tried to spend Head Uppercut as Force`);
  }
  const plan = planNeutralTurn(p1Info, globals as any, { seed: 99, rollouts: 12 });
  assert.ok(plan && plan.chosenMacro && plan.chosenMacro.actionId, 'IS-MCTS must produce a valid neutral plan for Johnny Cage');

  // Headless match completion
  const match = globals.Engine.runHeadlessMatch('johnnycage', 'scorpion', { seed: 888, maxTurns: 120 });
  assert.ok(match && match.turns > 0);
});
