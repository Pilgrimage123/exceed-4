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

test('Sonya Blade & Liu Kang registration, MK metadata, 30-card decks + Set-Aside Fatalities, portraits, unique ranks, Czech locale, and schema', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const keys = Object.keys(CHARACTERS);
    const cplxRanks = new Set(keys.map(k => FighterPreview.computeFighterStats(k).complexity.rank));
    const diffRanks = new Set(keys.map(k => FighterPreview.computeFighterStats(k).difficulty.rank));
    const csData = I18n.getLocaleData('cs');
    const inspect = (key, fatKey) => {
      const ch = CHARACTERS[key];
      const deck = buildDeck(key, Engine.createRng(23));
      const stats = FighterPreview.computeFighterStats(key);
      const csChar = csData?.characters?.[key];
      const missingCsCards = ch.specials.map(c => c.key).filter(k => !(csData?.cards?.[k]?.text && csData?.cards?.[k]?.boostText));
      return {
        exists: !!ch,
        name: ch.name,
        exceedCost: ch.exceedCost,
        isCustom: !!ch.isCustom,
        isMK: !!ch.isMortalKombat,
        isSF: !!ch.isStreetFighter,
        deckLen: deck.length,
        hasFatalityInDeck: deck.some(c => c.key === fatKey),
        normals: deck.filter(c => c.type === 'normal').length,
        specials: deck.filter(c => c.type === 'special').length,
        ultras: deck.filter(c => c.type === 'ultra').length,
        hasPhoto: !!FIGHTER_PHOTOS[key],
        hasHeadshot: !!FIGHTER_HEADSHOTS[key],
        hasPopout: !!(FIGHTER_POPOUTS[key] && FIGHTER_POPOUTS[key].base && FIGHTER_POPOUTS[key].overhang),
        seasonKey: stats.seasonKey,
        hasFatality: !!stats.hasFatality,
        fatalitiesCopies: stats.fatalitiesCopies,
        cplxRank: stats.complexity.rank,
        diffRank: stats.difficulty.rank,
        hasCsChar: !!(csChar && csChar.blurb && csChar.innateText && csChar.exceedText),
        missingCsCards,
      };
    };
    return {
      total: keys.length,
      uniqueCplx: cplxRanks.size,
      uniqueDiff: diffRanks.size,
      sonya: inspect('sonya', 'sonya_kiss_of_death'),
      liukang: inspect('liukang', 'liukang_dragon_fatality'),
    };
  })()`);

  assert.ok(res.total >= 57);
  assert.equal(res.uniqueCplx, res.total);
  assert.equal(res.uniqueDiff, res.total);

  for (const [f, wantName] of [[res.sonya, 'Sonya Blade'], [res.liukang, 'Liu Kang']] as const) {
    assert.equal(f.exists, true);
    assert.equal(f.name, wantName);
    assert.equal(f.exceedCost, 3);
    assert.equal(f.isCustom, true);
    assert.equal(f.isMK, true);
    assert.equal(f.isSF, false);
    assert.equal(f.deckLen, 30);
    assert.equal(f.hasFatalityInDeck, false);
    assert.equal(f.normals, 16);
    assert.equal(f.specials, 10);
    assert.equal(f.ultras, 4);
    assert.equal(f.hasPhoto, true);
    assert.equal(f.hasHeadshot, true);
    assert.equal(f.hasPopout, true);
    assert.equal(f.seasonKey, 'mk');
    assert.equal(f.hasFatality, true);
    assert.equal(f.fatalitiesCopies, 1);
    assert.ok(f.cplxRank >= 1 && f.cplxRank <= res.total);
    assert.ok(f.diffRank >= 1 && f.diffRank <= res.total);
    assert.equal(f.hasCsChar, true);
    assert.deepEqual(JSON.parse(JSON.stringify(f.missingCsCards)), []);
  }

  execFileSync('node', ['scripts/validate-card-schema.mjs'], { cwd: ROOT, stdio: 'pipe' });
});

test('Sonya Blade Range 2+ passive, onExceed Retreat 1 + Draw 1, kit hooks, and Kiss of Death Fatality', () => {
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
    const runStrikeWith = (e, c1, c2) => {
      const p1 = e.P('p1'), p2 = e.P('p2');
      const sel1 = e.resolveStrikeCardSelection(p1, { type: 'hand', uid: c1.uid });
      const sel2 = e.resolveStrikeCardSelection(p2, { type: 'hand', uid: c2.uid });
      return e.runStrikeAuto({ initiator: 'p1', attackerSel: sel1, defenderSel: sel2, gaugePay: {} }, () => false);
    };

    // 1. Passive stat mods at Range 1 vs Range 2+ (Normal & Exceed)
    const e1 = new Engine('sonya', 'ryu', { silent: true, seed: 401 });
    const s1 = e1.P('p1'), r1 = e1.P('p2');
    e1.draw(s1, 5); e1.draw(r1, 5);
    const ring = pullCard(s1, 'sonya_energy_ring'); // base POW 3, SPD 4
    s1.pos = 4; r1.pos = 5; // Range 1
    const pvR1 = SimulateStrikePreview.run(e1.getInformationSet('p1'), ring, { isEX: false, isInitiator: true }).effectiveStats;
    s1.pos = 3; r1.pos = 5; // Range 2
    const pvR2Init = SimulateStrikePreview.run(e1.getInformationSet('p1'), ring, { isEX: false, isInitiator: true }).effectiveStats;
    const pvR2Def = SimulateStrikePreview.run(e1.getInformationSet('p1'), ring, { isEX: false, isInitiator: false }).effectiveStats;

    // onExceed: Retreat 1 + Draw 1, Range 2+ gains +1 POW, +1 SPD
    while (s1.gauge.length < 3) s1.gauge.push(s1.deck.pop());
    const handBeforeEx = s1.hand.length;
    e1.doExceed(s1);
    const exPos = s1.pos; // 3 -> 2 (Retreat 1)
    const exDrawDelta = s1.hand.length - handBeforeEx; // +1
    const pvR2Ex = SimulateStrikePreview.run(e1.getInformationSet('p1'), ring, { isEX: false, isInitiator: true }).effectiveStats;

    // 2. Square Wave Flight cross-up (+1 POW) + Push 1
    const e2 = new Engine('sonya', 'ryu', { silent: true, seed: 402 });
    const s2 = e2.P('p1'), r2 = e2.P('p2');
    e2.draw(s2, 5); e2.draw(r2, 5);
    s2.pos = 3; r2.pos = 5; // Range 2 -> Advance 3 crosses to 7 -> Range 2!
    const sw = pullCard(s2, 'sonya_square_wave'); // POW 4 + 1 cross-up = 5, SPD 5 + 1 passive = 6
    const sp2 = pullCard(r2, 'spike');
    runStrikeWith(e2, sw, sp2);
    const swOppLoss = 30 - r2.life;
    const swOppPos = r2.pos; // pushed left from 5 -> 4

    // 3. Leg Grab ignores Guard; Tactical Roll retreats 2 + grants Advantage
    const e3 = new Engine('sonya', 'ryu', { silent: true, seed: 403 });
    const s3 = e3.P('p1'), r3 = e3.P('p2');
    e3.draw(s3, 5); e3.draw(r3, 5);
    s3.pos = 4; r3.pos = 5;
    const lg = pullCard(s3, 'sonya_leg_grab');
    const blk3 = pullCard(r3, 'block');
    runStrikeWith(e3, lg, blk3);
    const lgOppLoss = 30 - r3.life; // 4 - 2 = 2

    const e4 = new Engine('sonya', 'ryu', { silent: true, seed: 404 });
    const s4 = e4.P('p1'), r4 = e4.P('p2');
    e4.draw(s4, 5); e4.draw(r4, 5);
    s4.pos = 4; r4.pos = 5;
    const tr = pullCard(s4, 'sonya_tactical_roll');
    const sp4 = pullCard(r4, 'spike');
    const r4Res = runStrikeWith(e4, tr, sp4);
    const trPos = s4.pos; // 4 -> 2
    const trNextActive = r4Res.nextActive;

    // 4. Kiss of Death Fatality: locked at 7 HP, unlocks <=6 HP in Exceed, connects at Range 3, wins game
    const e5 = new Engine('sonya', 'ryu', { silent: true, seed: 405 });
    const s5 = e5.P('p1'), r5 = e5.P('p2');
    e5.draw(s5, 5); e5.draw(r5, 5);
    s5.exceeded = true;
    r5.life = 7;
    e5.checkFatalityUnlock();
    const unlockedAt7 = s5.hand.some(c => c.key === 'sonya_kiss_of_death');
    r5.life = 6;
    e5.checkFatalityUnlock();
    const unlockedAt6 = s5.hand.some(c => c.key === 'sonya_kiss_of_death');
    const kod = s5.hand.find(c => c.key === 'sonya_kiss_of_death');
    while (s5.gauge.length < 2) s5.gauge.push(s5.deck.pop());
    s5.pos = 3; r5.pos = 6; // Range 3
    const sp5 = pullCard(r5, 'spike');
    runStrikeWith(e5, kod, sp5);

    return {
      pvR1Pow: pvR1.pow, pvR1Spd: pvR1.spd,
      pvR2InitPow: pvR2Init.pow, pvR2InitSpd: pvR2Init.spd,
      pvR2DefSpd: pvR2Def.spd,
      exPos, exDrawDelta,
      pvR2ExPow: pvR2Ex.pow, pvR2ExSpd: pvR2Ex.spd,
      swOppLoss, swOppPos,
      lgOppLoss,
      trPos, trNextActive,
      unlockedAt7, unlockedAt6,
      gameOver: e5.gameOver, winner: e5.winner, winReason: e5.winReason, winCardName: e5.winCardName,
    };
  })()`);

  assert.equal(res.pvR1Pow, 3);
  assert.equal(res.pvR1Spd, 4);
  assert.equal(res.pvR2InitPow, 3);
  assert.equal(res.pvR2InitSpd, 5);
  assert.equal(res.pvR2DefSpd, 4);
  assert.equal(res.exPos, 2);
  assert.equal(res.exDrawDelta, 1);
  assert.equal(res.pvR2ExPow, 4);
  assert.equal(res.pvR2ExSpd, 5);
  assert.equal(res.swOppLoss, 4);
  assert.equal(res.swOppPos, 4);
  assert.equal(res.lgOppLoss, 2);
  assert.equal(res.trPos, 2);
  assert.equal(res.trNextActive, 'p1');
  assert.equal(res.unlockedAt7, false);
  assert.equal(res.unlockedAt6, true);
  assert.equal(res.gameOver, true);
  assert.equal(res.winner, 'p1');
  assert.equal(res.winReason, 'fatality');
  assert.equal(res.winCardName, 'Kiss of Death');
});

test('Liu Kang Normal-Attack passive, onExceed Close 2 + Draw 1, Exceed Dragon Spirit heal, kit hooks, and Dragon Transformation Fatality', () => {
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
    const runStrikeWith = (e, c1, c2) => {
      const p1 = e.P('p1'), p2 = e.P('p2');
      const sel1 = e.resolveStrikeCardSelection(p1, { type: 'hand', uid: c1.uid });
      const sel2 = e.resolveStrikeCardSelection(p2, { type: 'hand', uid: c2.uid });
      return e.runStrikeAuto({ initiator: 'p1', attackerSel: sel1, defenderSel: sel2, gaugePay: {} }, () => false);
    };

    // 1. Passive stat mods: Normal Attack initiator gets +1 POW (Normal) / +1 POW, +1 SPD (Exceed); Specials & defending get +0
    const e1 = new Engine('liukang', 'ryu', { silent: true, seed: 501 });
    const l1 = e1.P('p1'), r1 = e1.P('p2');
    e1.draw(l1, 5); e1.draw(r1, 5);
    l1.pos = 2; r1.pos = 6;
    const sweep = pullCard(l1, 'sweep'); // base POW 6, SPD 2
    const fdk = pullCard(l1, 'liukang_flying_dragon_kick'); // base POW 4, SPD 5
    const pvNormInit = SimulateStrikePreview.run(e1.getInformationSet('p1'), sweep, { isEX: false, isInitiator: true }).effectiveStats;
    const pvNormDef = SimulateStrikePreview.run(e1.getInformationSet('p1'), sweep, { isEX: false, isInitiator: false }).effectiveStats;
    const pvSpecInit = SimulateStrikePreview.run(e1.getInformationSet('p1'), fdk, { isEX: false, isInitiator: true }).effectiveStats;

    // onExceed: Close 2 + Draw 1
    while (l1.gauge.length < 3) l1.gauge.push(l1.deck.pop());
    const handBeforeEx = l1.hand.length;
    e1.doExceed(l1);
    const exPos = l1.pos; // 2 -> 4 (Close 2)
    const exDrawDelta = l1.hand.length - handBeforeEx; // +1
    const pvNormEx = SimulateStrikePreview.run(e1.getInformationSet('p1'), sweep, { isEX: false, isInitiator: true }).effectiveStats;

    // 2. Exceed Dragon Spirit: Special/Ultra hit heals +1 Life; Normal hit does NOT heal
    l1.life = 20;
    l1.pos = 3; r1.pos = 6; // Range 3 -> Flying Dragon Kick Close 3 reaches Range 1
    const gr1 = pullCard(r1, 'grasp'); // GRD 0 -> stunned by Flying Dragon Kick (4 POW)
    runStrikeWith(e1, fdk, gr1);
    const lifeAfterSpecial = l1.life; // 20 -> 21
    const fdkOppPos = r1.pos; // 6 -> 8 (Push 2)

    const e2 = new Engine('liukang', 'ryu', { silent: true, seed: 502 });
    const l2 = e2.P('p1'), r2 = e2.P('p2');
    e2.draw(l2, 5); e2.draw(r2, 5);
    l2.exceeded = true;
    l2.life = 20;
    l2.pos = 3; r2.pos = 5; // Range 2: Sweep hits (RNG 1~3), Grasp whiffs (RNG 1)
    const sw2 = pullCard(l2, 'sweep');
    const gr2 = pullCard(r2, 'grasp');
    runStrikeWith(e2, sw2, gr2);
    const lifeAfterNormal = l2.life; // stays 20 (no Dragon Spirit on Normal)
    const sw2OppLoss = 30 - r2.life; // 6 + 1 = 7

    // 3. Bicycle Kick advances 2, pushes 2, grants Advantage; Low Fireball ignores Guard
    const e3 = new Engine('liukang', 'ryu', { silent: true, seed: 503 });
    const l3 = e3.P('p1'), r3 = e3.P('p2');
    e3.draw(l3, 5); e3.draw(r3, 5);
    l3.pos = 3; r3.pos = 6;
    const bk = pullCard(l3, 'liukang_bicycle_kick');
    const sp3 = pullCard(r3, 'spike');
    const r3Res = runStrikeWith(e3, bk, sp3);
    const bkNextActive = r3Res.nextActive;
    const bkOppPos = r3.pos; // 6 -> 8

    // 4. Dragon Transformation Fatality: locked at 7 HP, unlocks <=6 HP in Exceed, Before Close 1 connects from Range 3, wins game
    const e4 = new Engine('liukang', 'ryu', { silent: true, seed: 504 });
    const l4 = e4.P('p1'), r4 = e4.P('p2');
    e4.draw(l4, 5); e4.draw(r4, 5);
    l4.exceeded = true;
    r4.life = 7;
    e4.checkFatalityUnlock();
    const unlockedAt7 = l4.hand.some(c => c.key === 'liukang_dragon_fatality');
    r4.life = 6;
    e4.checkFatalityUnlock();
    const unlockedAt6 = l4.hand.some(c => c.key === 'liukang_dragon_fatality');
    const dt = l4.hand.find(c => c.key === 'liukang_dragon_fatality');
    while (l4.gauge.length < 2) l4.gauge.push(l4.deck.pop());
    l4.pos = 3; r4.pos = 6; // Range 3 -> Before Close 1 reaches Range 2 (in [1, 2])!
    const gr4 = pullCard(r4, 'grasp');
    runStrikeWith(e4, dt, gr4);

    return {
      pvNormInitPow: pvNormInit.pow, pvNormInitSpd: pvNormInit.spd,
      pvNormDefPow: pvNormDef.pow,
      pvSpecInitPow: pvSpecInit.pow,
      exPos, exDrawDelta,
      pvNormExPow: pvNormEx.pow, pvNormExSpd: pvNormEx.spd,
      lifeAfterSpecial, fdkOppPos,
      lifeAfterNormal, sw2OppLoss,
      bkNextActive, bkOppPos,
      unlockedAt7, unlockedAt6,
      gameOver: e4.gameOver, winner: e4.winner, winReason: e4.winReason, winCardName: e4.winCardName,
    };
  })()`);

  assert.equal(res.pvNormInitPow, 7);
  assert.equal(res.pvNormInitSpd, 2);
  assert.equal(res.pvNormDefPow, 6);
  assert.equal(res.pvSpecInitPow, 4);
  assert.equal(res.exPos, 4);
  assert.equal(res.exDrawDelta, 1);
  assert.equal(res.pvNormExPow, 7);
  assert.equal(res.pvNormExSpd, 3);
  assert.equal(res.lifeAfterSpecial, 21);
  assert.equal(res.fdkOppPos, 8);
  assert.equal(res.lifeAfterNormal, 20);
  assert.equal(res.sw2OppLoss, 7);
  assert.equal(res.bkNextActive, 'p1');
  assert.equal(res.bkOppPos, 8);
  assert.equal(res.unlockedAt7, false);
  assert.equal(res.unlockedAt6, true);
  assert.equal(res.gameOver, true);
  assert.equal(res.winner, 'p1');
  assert.equal(res.winReason, 'fatality');
  assert.equal(res.winCardName, 'Dragon Transformation');
});

test('Sonya Blade & Liu Kang Modern AI Layer 1/2/3 compatibility, Exceed urgency, Fatality safety, and headless match', () => {
  const { evalExpr } = loadGameSandbox();
  const globals = evalExpr('({ CHARACTERS, NORMALS, GG_NORMALS, Engine, SimulateStrikePreview })');

  for (const [fighter, opp, fatKey, dist] of [
    ['sonya', 'johnnycage', 'sonya_kiss_of_death', 3],
    ['liukang', 'sonya', 'liukang_dragon_fatality', 2],
  ] as const) {
    const e = new globals.Engine(fighter, opp, { silent: true, seed: 601 });
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.pos = 3; p2.pos = 3 + dist;

    while (p1.gauge.length < 3) p1.gauge.push(p1.deck.pop());
    const exMacro = enumerateCanonicalNeutralMacros(e, 'p1', globals as any).find((m) => m.payload.type === 'exceed');
    assert.ok(exMacro, `${fighter} must enumerate Exceed macro`);
    p2.life = 7;
    const s7 = scoreNeutralActionQuick(e, 'p1', exMacro, globals as any);
    p2.life = 6;
    const s6 = scoreNeutralActionQuick(e, 'p1', exMacro, globals as any);
    assert.ok(s6 - s7 >= 2.0, `${fighter} Exceed urgency must jump at 6 HP vs 7 HP (${s7.toFixed(2)} -> ${s6.toFixed(2)})`);

    const b1 = buildOpponentBeliefForTier(e.getInformationSet('p2'), globals as any, 'bayesian');
    assert.equal(queryCardProbabilities(b1.compiled.state, fatKey, b1.compiled).bayesian.probAtLeastOne, 0);

    while (p1.gauge.length < 5) p1.gauge.push(p1.deck.pop());
    e.doExceed(p1);
    p2.life = 6;
    e.checkFatalityUnlock();

    const b2 = buildOpponentBeliefForTier(e.getInformationSet('p2'), globals as any, 'bayesian');
    assert.equal(queryCardProbabilities(b2.compiled.state, fatKey, b2.compiled).bayesian.probAtLeastOne, 1);

    const fatCard = p1.hand.find((c: any) => c.key === fatKey);
    assert.ok(fatCard, `${fighter} Fatality must unlock to hand`);

    p1.pos = 3; p2.pos = 3 + dist;
    const pv = globals.SimulateStrikePreview.run(e.getInformationSet('p1'), fatCard, { isEX: false, isInitiator: true });
    assert.equal(pv.isFatalityInstantWin, true, `${fighter} Strike Preview must detect instant-win Fatality`);

    const p1Info = e.getInformationSet('p1');
    const initEq = solveStrike(p1Info, globals as any, { mode: 'waterfill', actorInitiates: true, seed: 81, maxIterations: 25 });
    assert.ok(initEq.actions.some((a) => a.cardKey === fatKey), `${fighter} Fatality legal as initiator`);
    const defEq = solveStrike(p1Info, globals as any, { mode: 'waterfill', actorInitiates: false, seed: 82, maxIterations: 20 });
    assert.ok(!defEq.actions.some((a) => a.cardKey === fatKey), `${fighter} Fatality NEVER legal as defender`);

    const macros = enumerateCanonicalNeutralMacros(e, 'p1', globals as any);
    for (const m of macros) {
      const uids: string[] = Array.isArray(m.payload.forceUids) ? m.payload.forceUids : [];
      assert.ok(!uids.includes(fatCard.uid), `${fighter} macro ${m.actionId} tried to spend Fatality as Force`);
    }
    const plan = planNeutralTurn(p1Info, globals as any, { seed: 89, rollouts: 12 });
    assert.ok(plan && plan.chosenMacro && plan.chosenMacro.actionId, `${fighter} IS-MCTS plan must succeed`);
  }

  const match = globals.Engine.runHeadlessMatch('sonya', 'liukang', { seed: 999, maxTurns: 120 });
  assert.ok(match && match.turns > 0);
});
