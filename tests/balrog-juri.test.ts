import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { buildOpponentBeliefForTier } from '../src/ai/layer1/roster-adapter.ts';
import { sampleWeightedChargedIndex, solveStrike } from '../src/ai/layer2/strike-resolver.ts';
import { evaluatePostStrikeState } from '../src/ai/layer2/evaluator.ts';
import {
  canCardReachAtDist,
  getBoostEffectSummary,
  scoreContinuousBoostCard,
} from '../src/ai/calibration/features.ts';
import { planNeutralTurn } from '../src/ai/layer3/ismcts.ts';
import { enumerateCanonicalNeutralMacros } from '../src/ai/layer3/force-pruner.ts';
import { evaluateSinglePlayerNeutralEquity, getPublicOptimalThreatBand } from '../src/ai/layer3/neutral-evaluator.ts';
import { createModernAiPolicy } from '../src/ai/layer3/policy.ts';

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

function pullCardToHand(p: any, key: string) {
  let idx = p.hand.findIndex((c: any) => c.key === key);
  if (idx !== -1) return p.hand[idx];
  idx = p.deck.findIndex((c: any) => c.key === key);
  if (idx !== -1) {
    const [c] = p.deck.splice(idx, 1);
    p.hand.push(c);
    return c;
  }
  idx = p.discard.findIndex((c: any) => c.key === key);
  if (idx !== -1) {
    const [c] = p.discard.splice(idx, 1);
    p.hand.push(c);
    return c;
  }
  throw new Error(`Card ${key} not found in deck/hand/discard for ${p.characterKey}`);
}

test('Balrog and Juri Han are registered as Custom SF3 fighters with 30-card decks, portraits, pop-outs, and ratings', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const keys = Object.keys(CHARACTERS);
    const bDeck = buildDeck('balrog', Engine.createRng(1));
    const jDeck = buildDeck('juri', Engine.createRng(2));
    const bStats = FighterPreview.computeFighterStats('balrog');
    const jStats = FighterPreview.computeFighterStats('juri');
    return {
      total: keys.length,
      balrog: {
        exists: !!CHARACTERS.balrog,
        isCustom: !!CHARACTERS.balrog.isCustom,
        isSF: !!CHARACTERS.balrog.isStreetFighter,
        deckLen: bDeck.length,
        hasPhoto: !!FIGHTER_PHOTOS.balrog,
        hasHeadshot: !!FIGHTER_HEADSHOTS.balrog,
        hasPopout: !!(FIGHTER_POPOUTS.balrog && FIGHTER_POPOUTS.balrog.base && FIGHTER_POPOUTS.balrog.overhang),
        cplx: bStats.complexity.score,
        diff: bStats.difficulty.score,
      },
      juri: {
        exists: !!CHARACTERS.juri,
        isCustom: !!CHARACTERS.juri.isCustom,
        isSF: !!CHARACTERS.juri.isStreetFighter,
        deckLen: jDeck.length,
        hasPhoto: !!FIGHTER_PHOTOS.juri,
        hasHeadshot: !!FIGHTER_HEADSHOTS.juri,
        hasPopout: !!(FIGHTER_POPOUTS.juri && FIGHTER_POPOUTS.juri.base && FIGHTER_POPOUTS.juri.overhang),
        cplx: jStats.complexity.score,
        diff: jStats.difficulty.score,
      },
    };
  })()`);

  assert.ok(res.total > 0);
  assert.equal(res.balrog.exists, true);
  assert.equal(res.balrog.isCustom, true);
  assert.equal(res.balrog.isSF, true);
  assert.equal(res.balrog.deckLen, 30);
  assert.equal(res.balrog.hasPhoto, true);
  assert.equal(res.balrog.hasHeadshot, true);
  assert.equal(res.balrog.hasPopout, true);
  assert.equal(res.balrog.cplx, 3.0);
  assert.equal(res.balrog.diff, 3.0);

  assert.equal(res.juri.exists, true);
  assert.equal(res.juri.isCustom, true);
  assert.equal(res.juri.isSF, true);
  assert.equal(res.juri.deckLen, 30);
  assert.equal(res.juri.hasPhoto, true);
  assert.equal(res.juri.hasHeadshot, true);
  assert.equal(res.juri.hasPopout, true);
  assert.equal(res.juri.cplx, 3.5);
  assert.equal(res.juri.diff, 3.5);
});

test('Balrog Charge Punch: private face-down zone, max 1, Normal/Exceeded stat bonuses, EX pairing, and unpaid Ultra Wild Swing fallback', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine } = evalExpr('({ Engine })');

  // 1. Charge Punch sets card face-down, draws 1, enforces max 1, hides key from opponent InfoSet
  const e = new Engine('balrog', 'ryu', { silent: true, seed: 201 });
  const p1 = e.P('p1'), p2 = e.P('p2');
  e.draw(p1, 5);
  e.draw(p2, 5);
  const straight = pullCardToHand(p1, 'balrog_dash_straight'); // R1-1, POW 4, SPD 5, GRD 2
  const handBefore = p1.hand.length;
  const charged = e.setCardAsCharge(p1, straight.uid);
  assert.equal(charged.key, 'balrog_dash_straight');
  assert.equal(p1.chargedCard.uid, straight.uid);
  assert.equal(p1.hand.length, handBefore - 1, 'Charge Punch moves 1 card to Character Card without an extra draw');

  // Max 1 charged card: attempting to Charge again is illegal
  assert.equal(e.getLegalNeutralActions('p1').some((a: any) => a.type === 'action'), false, 'Cannot Charge Punch while a Charged card is already set');

  // InformationSet privacy: Balrog sees his own chargedCardKey; Ryu only sees hasChargedCard: true and no chargedCardKey
  const balrogInfo = e.getInformationSet('p1');
  const ryuInfo = e.getInformationSet('p2');
  assert.equal(balrogInfo.actor.hasChargedCard, true);
  assert.equal(balrogInfo.actor.chargedCardKey, 'balrog_dash_straight');
  assert.equal(ryuInfo.opponent.hasChargedCard, true);
  assert.equal(ryuInfo.opponent.chargedCardKey ?? null, null);

  // 2. Normal Charged Strike applies +1 POW, +2 GRD and card windup bonus (Dash Straight: 4+1=5 POW, 5+1=6 SPD, 2+2=4 GRD)
  p1.pos = 4; p2.pos = 5;
  p1.life = 30; p2.life = 30;
  const aSel1 = e.resolveStrikeCardSelection(p1, { type: 'charged' });
  assert.equal(aSel1.fromChargedCard, true);
  assert.equal(p1.chargedCard, null, 'Charged card is consumed by selection');
  const ryuSweep = pullCardToHand(p2, 'sweep'); // SPD 2, POW 6, GRD 6
  const dSel1 = e.resolveStrikeCardSelection(p2, { type: 'hand', uid: ryuSweep.uid });
  e.runStrikeAuto({
    initiator: 'p1',
    attackerSel: aSel1,
    defenderSel: dSel1,
    gaugePay: { p1: false, p2: false },
  }, () => null);
  assert.equal(p2.life, 25, 'Charged Dash Straight deals 4 + 1 = 5 damage (30 -> 25)');

  // 2b. Turn Punch and Dash Swing Blow windup bonuses when used from Character Card
  const tpCharged = pullCardToHand(p1, 'balrog_turn_punch'); // R1-2, base POW 5; +1 innate + 1 Turn Punch windup = 7 POW!
  e.setCardAsCharge(p1, tpCharged.uid, { drawAfter: false });
  p1.pos = 4; p2.pos = 5;
  const aSelTp = e.resolveStrikeCardSelection(p1, { type: 'charged' });
  const ryuSweepTp = pullCardToHand(p2, 'sweep');
  const dSelTp = e.resolveStrikeCardSelection(p2, { type: 'hand', uid: ryuSweepTp.uid });
  p2.life = 30;
  e.runStrikeAuto({
    initiator: 'p1',
    attackerSel: aSelTp,
    defenderSel: dSelTp,
    gaugePay: { p1: false, p2: false },
  }, () => null);
  assert.equal(p2.life, 23, 'Turn Punch from Character Card deals 5 + 1 (innate) + 1 (Turn Punch bonus) = 7 POW (30 -> 23)');

  // 2c. Normal Charged Strike receives NO Charge Punch stat bonus (+0 POW, +0 GRD)
  const normalCharged = pullCardToHand(p1, 'cross'); // R1-2, POW 3, SPD 6, GRD 1
  e.setCardAsCharge(p1, normalCharged.uid, { drawAfter: false });
  p1.pos = 4; p2.pos = 5;
  p2.life = 30;
  const aSelNorm = e.resolveStrikeCardSelection(p1, { type: 'charged' });
  const ryuSweepNorm = pullCardToHand(p2, 'sweep');
  const dSelNorm = e.resolveStrikeCardSelection(p2, { type: 'hand', uid: ryuSweepNorm.uid });
  e.runStrikeAuto({
    initiator: 'p1',
    attackerSel: aSelNorm,
    defenderSel: dSelNorm,
    gaugePay: { p1: false, p2: false },
  }, () => null);
  assert.equal(p2.life, 27, 'Charged Normal (Cross) receives +0 POW from Charge Punch (30 -> 27)');

  // 3. Exceeded Charged EX Strike applies EX (+1/+1/+1/+1) + Exceeded Charged (+2 POW, +2 GRD, no SPD bonus)
  const e2 = new Engine('balrog', 'ryu', { silent: true, seed: 202 });
  const b1 = e2.P('p1'), r2 = e2.P('p2');
  e2.draw(b1, 5); e2.draw(r2, 5);
  for (let i = 0; i < 4; i++) b1.gauge.push(b1.deck.pop());
  const exRes = e2.doExceed(b1);
  assert.equal(b1.exceeded, true);
  assert.equal(exRes.mayAction, true, 'Balrog Exceed grants mayAction when Charge zone is empty');

  const dashLow = pullCardToHand(b1, 'balrog_dash_low'); // R1-2, POW 3, SPD 5, GRD 0
  e2.setCardAsCharge(b1, dashLow.uid, { drawAfter: false });
  const dashLow2 = pullCardToHand(b1, 'balrog_dash_low');
  b1.pos = 4; r2.pos = 5;
  b1.life = 30; r2.life = 30;
  const aSel2 = e2.resolveStrikeCardSelection(b1, { type: 'ex_charged', uid2: dashLow2.uid });
  assert.equal(aSel2.fromChargedCard, true);
  assert.equal(aSel2.card.isEX, true);
  const ryuFocus = pullCardToHand(r2, 'focus'); // SPD 1, ARM 2, POW 4
  const dSel2 = e2.resolveStrikeCardSelection(r2, { type: 'hand', uid: ryuFocus.uid });
  e2.runStrikeAuto({
    initiator: 'p1',
    attackerSel: aSel2,
    defenderSel: dSel2,
    gaugePay: { p1: false, p2: false },
  }, () => null);
  // Dash Low EX (3+1=4) + Exceeded Charged (+2) = 6 POW vs Focus ARM 2 -> 4 damage (30 -> 26)
  assert.equal(b1.chargedCard, null);
  assert.equal(r2.life, 26, `EX Charged Dash Low deals 6 POW - 2 ARM = 4 damage (got ${30 - r2.life})`);

  // 4. Unpaid Charged Ultra -> discards Ultra and Wild Swings WITHOUT Charged bonus
  const e3 = new Engine('balrog', 'ryu', { silent: true, seed: 203 });
  const u1 = e3.P('p1'), u2 = e3.P('p2');
  e3.draw(u1, 5); e3.draw(u2, 5);
  const crazyBuff = pullCardToHand(u1, 'balrog_crazy_buffalo'); // Ultra, gaugeCost 2
  u1.gauge = []; // 0 Gauge: cannot pay!
  e3.setCardAsCharge(u1, crazyBuff.uid, { drawAfter: false });
  // Put Grasp (R1, POW 3, SPD 7) on top of Balrog's deck so Wild Swing flips Grasp
  const graspIdx = u1.deck.findIndex((c: any) => c.key === 'grasp');
  const [grasp] = u1.deck.splice(graspIdx, 1);
  u1.deck.push(grasp);
  u1.pos = 4; u2.pos = 5;
  u1.life = 30; u2.life = 30;
  const aSel3 = e3.resolveStrikeCardSelection(u1, { type: 'charged' });
  const ryuSweep3 = pullCardToHand(u2, 'sweep');
  const dSel3 = e3.resolveStrikeCardSelection(u2, { type: 'hand', uid: ryuSweep3.uid });
  e3.runStrikeAuto({
    initiator: 'p1',
    attackerSel: aSel3,
    defenderSel: dSel3,
    gaugePay: { p1: false, p2: false },
  }, () => ({ dir: 'push', amount: 1 }));
  assert.equal(u1.chargedCard, null, 'Unpaid Charged Ultra cleared');
  assert.ok(u1.discard.some((c: any) => c.uid === crazyBuff.uid), 'Unpaid Charged Ultra was discarded');
  assert.equal(u2.life, 27, 'Wild Swung Grasp deals base 3 POW WITHOUT +2 Charged bonus (30 -> 27)');
});

test('Balrog boosts and specials: Charge-gated boosts, Turn Punch Range 3+ immunity, Dirty Bull Ignore Armor/Guard + Push 3 + discard', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine } = evalExpr('({ Engine })');

  // 1. Dash Straight boost: toGaugeInstead + draw 1 ONLY if chargedCard is set
  const e = new Engine('balrog', 'ryu', { silent: true, seed: 210 });
  const p1 = e.P('p1'), p2 = e.P('p2');
  e.draw(p1, 5); e.draw(p2, 5);
  const chargeFodder = p1.hand[0];
  e.setCardAsCharge(p1, chargeFodder.uid, { drawAfter: false });
  const ds = pullCardToHand(p1, 'balrog_dash_straight');
  const handBefore = p1.hand.length;
  const gaugeBefore = p1.gauge.length;
  e.playBoost(p1, p2, ds.uid, [], {});
  assert.equal(p1.gauge.length, gaugeBefore + 1, 'Dash Straight boost goes to Gauge');
  assert.equal(p1.hand.length, handBefore, 'Dash Straight boost draws 1 when Charged card is set (net 0)');

  // 2. Dash Low boost (KKB): 1F, Close 2 + triggers Strike when chargedCard is set
  p1.pos = 2; p2.pos = 6;
  const dl = pullCardToHand(p1, 'balrog_dash_low');
  const dlPay = p1.hand.find((c: any) => c.uid !== dl.uid);
  const dlRes = e.playBoost(p1, p2, dl.uid, [dlPay.uid], {});
  assert.equal(p1.pos, 4, 'Dash Low boost (KKB) closes 2 spaces (2 -> 4)');
  assert.equal(dlRes.triggersStrike, true, 'Dash Low boost triggers Strike when Charged card is set');

  // 3. Turn Punch Range 4+ immunity blocks Hadoken at Range 4, and Before: Close 2
  const e2 = new Engine('balrog', 'ryu', { silent: true, seed: 211 });
  const b1 = e2.P('p1'), r2 = e2.P('p2');
  e2.draw(b1, 5); e2.draw(r2, 5);
  b1.pos = 1; r2.pos = 5; // Range 4
  b1.life = 30; r2.life = 30;
  const tpAtk = pullCardToHand(b1, 'balrog_turn_punch'); // R1-2, POW 5, SPD 2, Before: Close 2, Range 4+ immune, Crit: Stun Immune
  assert.equal(tpAtk.critical.stunImmune, true, 'Turn Punch Critical provides Stun Immunity');
  const hadoken = pullCardToHand(r2, 'hadoken_ryu');     // R3-6, POW 4, SPD 4 (fires at Range 4)
  e2.runStrikeAuto({
    initiator: 'p2',
    attackerSel: e2.resolveStrikeCardSelection(r2, { type: 'hand', uid: hadoken.uid }),
    defenderSel: e2.resolveStrikeCardSelection(b1, { type: 'hand', uid: tpAtk.uid }),
    gaugePay: { p1: false, p2: false },
  }, () => null);
  assert.equal(b1.life, 30, 'Turn Punch is immune to Hadoken fired from Range 4');
  assert.equal(b1.pos, 3, 'Turn Punch closes 2 spaces from pos 1 to pos 3');
  assert.equal(r2.life, 25, 'Turn Punch hits Ryu for 5 damage');

  // 3b. Crazy Buffalo Before: Close 3
  const crazyBuff = pullCardToHand(b1, 'balrog_crazy_buffalo');
  assert.equal(crazyBuff.text.includes('Before: Close 3.'), true, 'Crazy Buffalo closes 3');

  // 4. Dirty Bull: Ignore Armor & Ignore Guard, Push 3, opponent discards 1 at random
  const e3 = new Engine('balrog', 'ryu', { silent: true, seed: 212 });
  const d1 = e3.P('p1'), d2 = e3.P('p2');
  e3.draw(d1, 5); e3.draw(d2, 5);
  for (let i = 0; i < 3; i++) d1.gauge.push(d1.deck.pop()); // gaugeCost 3
  d1.pos = 4; d2.pos = 5;
  d1.life = 30; d2.life = 30;
  const dirtyBull = pullCardToHand(d1, 'balrog_dirty_bull'); // R1, POW 7, SPD 5, Ignore Armor/Guard, Hit: Push 3, opp discard 1
  const block = pullCardToHand(d2, 'block');                 // ARM 2, GRD 99
  const ryuHandBefore = d2.hand.length;
  e3.runStrikeAuto({
    initiator: 'p1',
    attackerSel: e3.resolveStrikeCardSelection(d1, { type: 'hand', uid: dirtyBull.uid }),
    defenderSel: e3.resolveStrikeCardSelection(d2, { type: 'hand', uid: block.uid }),
    gaugePay: { p1: false, p2: false },
  }, () => ({ uids: [] }));
  assert.equal(d2.life, 24, 'Dirty Bull (6 POW) ignores Block ARM 2 & GRD and deals full 6 damage');
  assert.equal(d2.pos, 8, 'Dirty Bull pushes Ryu 3 spaces (5 -> 8)');
  assert.equal(d2.hand.length, ryuHandBefore - 2, 'Dirty Bull forces Ryu to discard 1 random card in addition to set card');
});

test('Juri Han Fuha zone: Store Fuha (normalOnly, max 3), set-time spend, Exceed Feng Shui Engine auto-Fuha, and multi-Fuha Kaisen Dankairaku', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine } = evalExpr('({ Engine })');

  // 1. Store Fuha adds up to 3 face-up cards, visible in both players' InfoSets
  const e = new Engine('juri', 'ryu', { silent: true, seed: 301 });
  const p1 = e.P('p1'), p2 = e.P('p2');
  e.draw(p1, 5); e.draw(p2, 5);
  const f1 = p1.hand[0];
  e.addCardFromHandToFuha(p1, f1.uid);
  assert.equal(p1.fuhaCards.length, 1);
  assert.equal(e.getInformationSet('p1').actor.fuhaKeys.length, 1);
  assert.equal(e.getInformationSet('p2').opponent.fuhaKeys.length, 1);
  assert.equal(e.getInformationSet('p2').opponent.fuhaKeys[0], f1.key, 'Fuha cards are public');

  // Max 3 cap
  e.addCardFromHandToFuha(p1, p1.hand[0].uid);
  e.addCardFromHandToFuha(p1, p1.hand[0].uid);
  assert.equal(p1.fuhaCards.length, 3);
  assert.equal(e.getLegalNeutralActions('p1').some((a: any) => a.type === 'action'), false, 'Store Fuha illegal at 3 Fuha');

  // 2. Set-time Fuha spend on Saihasho (base R2-4 POW 3; Fuha: +0~2 RNG -> R2-6, +1 POW -> 4, plus +1 SPD)
  p1.pos = 1; p2.pos = 7; // Range 6 (out of base R2-4, IN range with Fuha!)
  p1.life = 30; p2.life = 30;
  const saihasho = pullCardToHand(p1, 'juri_saihasho');
  const ryuSweep = pullCardToHand(p2, 'sweep');
  const spent1 = e.spendFuha(p1, 1);
  assert.equal(spent1, 1);
  assert.equal(p1.fuhaCards.length, 2, '1 Fuha card was spent at set time');
  e.runStrikeAuto({
    initiator: 'p1',
    attackerSel: { ...e.resolveStrikeCardSelection(p1, { type: 'hand', uid: saihasho.uid }), fuhaSpent: spent1 },
    defenderSel: e.resolveStrikeCardSelection(p2, { type: 'hand', uid: ryuSweep.uid }),
    gaugePay: { p1: false, p2: false },
  }, () => null);
  assert.equal(p2.life, 26, 'Saihasho with Fuha spent reaches Range 6 and deals 3 + 1 = 4 damage');

  // 3. Exceed Feng Shui Engine: loads up to 2 from discard, auto-activates FUHA without spending, normalOnly blocks Store Fuha
  const e2 = new Engine('juri', 'ryu', { silent: true, seed: 302 });
  const j1 = e2.P('p1'), r2 = e2.P('p2');
  e2.draw(j1, 5); e2.draw(r2, 5);
  for (let i = 0; i < 4; i++) j1.gauge.push(j1.deck.pop());
  j1.discard.push(j1.deck.pop(), j1.deck.pop());
  const exRes = e2.doExceed(j1);
  assert.equal(j1.exceeded, true);
  assert.equal(exRes.mayDiscardToFuha, 2, 'Exceed Feng Shui Engine allows loading up to 2 cards from discard to Fuha');
  e2.addDiscardCardsToFuha(j1, j1.discard.slice(-2).map((c: any) => c.uid), 2);
  assert.equal(j1.fuhaCards.length, 2);
  assert.equal(e2.getLegalNeutralActions('p1').some((a: any) => a.type === 'action'), false, 'Store Fuha is normalOnly and illegal when Exceeded');

  // Auto-FUHA without spending on Ankensatsu (base POW 4, Fuha: +2 POW = 6 POW even with fuhaSpent: 0!)
  j1.pos = 4; r2.pos = 5;
  j1.life = 30; r2.life = 30;
  const ank = pullCardToHand(j1, 'juri_ankensatsu');
  const sweep2 = pullCardToHand(r2, 'sweep');
  e2.runStrikeAuto({
    initiator: 'p1',
    attackerSel: { ...e2.resolveStrikeCardSelection(j1, { type: 'hand', uid: ank.uid }), fuhaSpent: 0 },
    defenderSel: e2.resolveStrikeCardSelection(r2, { type: 'hand', uid: sweep2.uid }),
    gaugePay: { p1: false, p2: false },
  }, () => null);
  assert.equal(j1.fuhaCards.length, 2, 'Zero Fuha spent');
  assert.equal(r2.life, 24, 'Exceeded Juri auto-activates Ankensatsu Fuha +2 POW (4+2=6 damage)');

  // 4. Kaisen Dankairaku multi-Fuha spend: spending 3 Fuha while Exceeded -> base 6 + 1 (Exceed Fuha) + 2 (2 extra Fuha) = 9 POW
  const e3 = new Engine('juri', 'ryu', { silent: true, seed: 303 });
  const k1 = e3.P('p1'), k2 = e3.P('p2');
  e3.draw(k1, 5); e3.draw(k2, 5);
  k1.exceeded = true;
  for (let i = 0; i < 3; i++) k1.gauge.push(k1.deck.pop());
  for (let i = 0; i < 3; i++) k1.fuhaCards.push(k1.deck.pop());
  k1.pos = 4; k2.pos = 5;
  k1.life = 30; k2.life = 30;
  const kaisen = pullCardToHand(k1, 'juri_kaisen_dankairaku'); // R1-1, POW 6, SPD 6, multi-Fuha
  const sweep3 = pullCardToHand(k2, 'sweep');
  const spent3 = e3.spendFuha(k1, 3);
  assert.equal(spent3, 3);
  assert.equal(k1.fuhaCards.length, 0, 'All 3 Fuha cards spent');
  e3.runStrikeAuto({
    initiator: 'p1',
    attackerSel: { ...e3.resolveStrikeCardSelection(k1, { type: 'hand', uid: kaisen.uid }), fuhaSpent: spent3 },
    defenderSel: e3.resolveStrikeCardSelection(k2, { type: 'hand', uid: sweep3.uid }),
    gaugePay: { p1: false, p2: false },
  }, () => null);
  assert.equal(k2.life, 21, 'Kaisen Dankairaku with 3 Fuha spent while Exceeded deals 6 + 1 + 2 = 9 damage');
});

test('Juri Han hooks & boosts: Store Ki toFuhaInstead, Kasatsushu KO-guard, Taunt self_move_up_to, and Pure Sadism commit-before-reveal', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine } = evalExpr('({ Engine })');

  // 1. Store Ki (juri_fuhajin boost): toFuhaInstead draws 1 (not 2) and moves card to Fuha
  const e = new Engine('juri', 'ryu', { silent: true, seed: 310 });
  const p1 = e.P('p1'), p2 = e.P('p2');
  e.draw(p1, 5); e.draw(p2, 5);
  const fuhajin = pullCardToHand(p1, 'juri_fuhajin');
  const handBefore = p1.hand.length;
  e.playBoost(p1, p2, fuhajin.uid, [], {});
  assert.equal(p1.fuhaCards.length, 1, 'Store Ki moves itself into Fuha zone instead of discard');
  assert.equal(p1.fuhaCards[0].uid, fuhajin.uid);
  assert.equal(p1.hand.length, handBefore, 'Store Ki removes 1 card and draws 1 (net 0)');

  // 2. Kasatsushu (juri_ankensatsu boost): onCleanupIfWasHit advances 2 and grants Advantage when hit & alive, NOT when KO'd
  const e2 = new Engine('juri', 'ryu', { silent: true, seed: 311 });
  const j1 = e2.P('p1'), r2 = e2.P('p2');
  e2.draw(j1, 5); e2.draw(r2, 5);
  const ankBoost = pullCardToHand(j1, 'juri_ankensatsu');
  e2.playBoost(j1, r2, ankBoost.uid, [], {});
  j1.pos = 3; r2.pos = 5; // Range 2
  j1.life = 30; r2.life = 30;
  const jSweep = pullCardToHand(j1, 'sweep');   // SPD 2, GRD 6 (gets hit by Cross, survives)
  const rCross = pullCardToHand(r2, 'cross');   // SPD 6, POW 3, R1-2 (hits Juri, then Cross retreats 3 -> r2.pos = 8)
  const kasaRes = e2.runStrikeAuto({
    initiator: 'p1', // Juri initiates -> normally Ryu acts next, UNLESS Kasatsushu grants Juri Advantage!
    attackerSel: e2.resolveStrikeCardSelection(j1, { type: 'hand', uid: jSweep.uid }),
    defenderSel: e2.resolveStrikeCardSelection(r2, { type: 'hand', uid: rCross.uid }),
    gaugePay: { p1: false, p2: false },
  }, () => null);
  assert.equal(j1.pos, 5, 'Kasatsushu advanced Juri 2 spaces (3 -> 5) after being hit');
  assert.equal(kasaRes.nextActive, 'p1', 'Kasatsushu granted Juri Advantage so she keeps turn order');

  // KO-guard check: if Juri is KO'd, Kasatsushu does NOT fire
  const e3 = new Engine('juri', 'ryu', { silent: true, seed: 312 });
  const k1 = e3.P('p1'), k2 = e3.P('p2');
  e3.draw(k1, 5); e3.draw(k2, 5);
  const ankBoost2 = pullCardToHand(k1, 'juri_ankensatsu');
  e3.playBoost(k1, k2, ankBoost2.uid, [], {});
  k1.pos = 3; k2.pos = 5;
  k1.life = 2; k2.life = 30; // Cross (3 POW) KOs Juri
  const kSweep = pullCardToHand(k1, 'sweep');
  const kCross = pullCardToHand(k2, 'cross');
  e3.runStrikeAuto({
    initiator: 'p2',
    attackerSel: e3.resolveStrikeCardSelection(k2, { type: 'hand', uid: kCross.uid }),
    defenderSel: e3.resolveStrikeCardSelection(k1, { type: 'hand', uid: kSweep.uid }),
    gaugePay: { p1: false, p2: false },
  }, () => null);
  assert.equal(e3.gameOver, true);
  assert.equal(k1.pos, 3, 'Kasatsushu is KO-guarded and does not advance after Juri is KOed');
  assert.equal(k1.advantage, false, 'Kasatsushu is KO-guarded and does not grant Advantage after Juri is KOed');

  // 3. Taunt (juri_shikusen boost): self_move_up_to + opponent draws 1 + triggers Strike
  const e4 = new Engine('juri', 'ryu', { silent: true, seed: 313 });
  const t1 = e4.P('p1'), t2 = e4.P('p2');
  e4.draw(t1, 5); e4.draw(t2, 5);
  t1.pos = 2; t2.pos = 6;
  const taunt = pullCardToHand(t1, 'juri_shikusen');
  const tauntForce = t1.hand.find((c: any) => c.uid !== taunt.uid)!;
  const oppHandBefore = t2.hand.length;
  const tauntRes = e4.playBoost(t1, t2, taunt.uid, [tauntForce.uid], { moveDirection: 'advance', advanceSteps: 2 });
  assert.equal(t1.pos, 4, 'Taunt advances Juri 2 spaces');
  assert.equal(t2.hand.length, oppHandBefore, 'Taunt no longer makes opponent draw 1');
  assert.equal(tauntRes.triggersStrike, true, 'Taunt triggers a Strike');

  // 4. Pure Sadism (juri_kaisen_dankairaku boost): commit-before-reveal deferOppHandDiscard + resolveOppHandDiscard
  const e5 = new Engine('juri', 'ryu', { silent: true, seed: 314 });
  const s1 = e5.P('p1'), s2 = e5.P('p2');
  e5.draw(s1, 5); e5.draw(s2, 5);
  const pureSadism = pullCardToHand(s1, 'juri_kaisen_dankairaku');
  const forcePay = s1.hand.find((c: any) => c.uid !== pureSadism.uid);
  const targetCard = s2.hand[0];
  const psRes = e5.playBoost(s1, s2, pureSadism.uid, [forcePay.uid], { deferOppHandDiscard: true });
  assert.equal(psRes.pendingOppHandDiscard, true, 'Pure Sadism commits boost first before revealing opponent hand');
  assert.ok(s1.discard.some((c: any) => c.uid === pureSadism.uid), 'Pure Sadism already committed to discard');
  const discarded = e5.resolveOppHandDiscard(s1, s2, targetCard.uid);
  assert.equal(discarded.uid, targetCard.uid);
  assert.equal(s2.hand.some((c: any) => c.uid === targetCard.uid), false, 'Chosen opponent card discarded');
});

test('Strike Preview, Layer 1 belief conservation, Modern Planner Layer 2/3, and headless matches for Balrog & Juri', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine, CHARACTERS, NORMALS, GG_NORMALS, SimulateStrikePreview } = evalExpr(
    '({ Engine, CHARACTERS, NORMALS, GG_NORMALS, SimulateStrikePreview })',
  );
  const globals = { Engine, CHARACTERS, NORMALS, GG_NORMALS };

  // 1. Strike Preview reflects Balrog Charged bonus and Juri Fuha stats
  const ep = new Engine('balrog', 'juri', { silent: true, seed: 401 });
  const b = ep.P('p1'), j = ep.P('p2');
  ep.draw(b, 5); ep.draw(j, 5);
  b.pos = 4; j.pos = 5;
  const bCard = pullCardToHand(b, 'balrog_dash_straight');
  ep.setCardAsCharge(b, bCard.uid, { drawAfter: false });
  const bPrev = SimulateStrikePreview.run(ep.getInformationSet('p1'), bCard, { isInitiator: true, fromChargedCard: true });
  assert.equal(bPrev.effectiveStats.pow, 5, 'Strike Preview shows Balrog Charged +1 POW (4 -> 5)');
  assert.equal(bPrev.effectiveStats.spd, 6, 'Strike Preview shows Dash Straight +1 SPD when used from Character Card (5 -> 6)');
  assert.equal(bPrev.effectiveStats.grd, 1, 'Strike Preview shows Balrog Charged +1 GRD (0 -> 1)');

  j.fuhaCards.push(j.deck.pop());
  const jCard = pullCardToHand(j, 'juri_ankensatsu');
  const jPrev = SimulateStrikePreview.run(ep.getInformationSet('p2'), jCard, { isInitiator: true, fuhaSpent: 1 });
  assert.equal(jPrev.effectiveStats.pow, 6, 'Strike Preview shows Juri Ankensatsu Fuha +2 POW (4 -> 6)');
  assert.equal(jPrev.effectiveStats.spd, 4, 'Strike Preview shows Juri Ankensatsu Fuha +1 SPD (3 -> 4)');

  // 2. Layer 1 Belief conservation with Balrog face-down Charged Card & Juri public Fuha cards
  const bInfo = ep.getInformationSet('p1');
  const jInfo = ep.getInformationSet('p2');
  const bBelief = buildOpponentBeliefForTier(bInfo, globals, 'bayesian');
  const jBelief = buildOpponentBeliefForTier(jInfo, globals, 'bayesian');
  assert.equal(bBelief.belief.handSize, j.hand.length, 'Balrog belief of Juri hand size conserved with public Fuha');
  assert.equal(jBelief.belief.handSize, b.hand.length + 1, 'Juri belief folds Balrog hidden Charged card into unseen hand pool');

  // 3. Modern Planner Layer 2 & Layer 3 smoke tests on Balrog (with Charged Card) and Juri (with Fuha)
  const bStrike = solveStrike(bInfo, globals, { tier: 'warrior', seed: 403, actorInitiates: true });
  assert.ok(bStrike.actions.length >= 1, 'Balrog with Charged Card enumerates at least one charged Strike action');
  assert.ok(
    bStrike.actions.every((a: any) => a.fromChargedCard === true && a.cardKey === 'balrog_dash_straight'),
    `Balrog with Charged Card must only enumerate fromChargedCard actions (got ${bStrike.actions.map((a: any) => a.id).join(', ')})`,
  );

  const jPlan = planNeutralTurn(jInfo, globals, { tier: 'warrior', seed: 404, rollouts: 12 });
  assert.ok(jPlan.chosenAction && jPlan.chosenAction.type, 'Juri planNeutralTurn returns a valid legal action');

  // 4. Headless match stability across matchups (zero illegal fallbacks)
  for (const [f1, f2, seed] of [
    ['balrog', 'juri', 501],
    ['balrog', 'ryu', 502],
    ['juri', 'ryu', 503],
  ] as const) {
    const res = Engine.runHeadlessMatch(f1, f2, { seed, maxTurns: 140 });
    assert.equal(res.illegalFallbacks || 0, 0, `${f1} vs ${f2} completed with 0 illegal fallbacks`);
    assert.ok(res.turns > 0, `${f1} vs ${f2} played > 0 turns`);
  }
});

test('Balrog & Juri audit regressions: setCardAsCharge drawAfter, charge heuristic, draw summaries, features, preview, and Modern Planner AI', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine, CHARACTERS, NORMALS, GG_NORMALS, SimulateStrikePreview, PreviewMemo } = evalExpr(
    '({ Engine, CHARACTERS, NORMALS, GG_NORMALS, SimulateStrikePreview, PreviewMemo })',
  );
  const globals = { Engine, CHARACTERS, NORMALS, GG_NORMALS };

  // 1. Engine.setCardAsCharge honors { drawAfter: false }
  const e1 = new Engine('balrog', 'ryu', { silent: true, seed: 601 });
  const b1 = e1.P('p1'), r1 = e1.P('p2');
  e1.draw(b1, 5); e1.draw(r1, 5);
  const deckBefore = b1.deck.length;
  const handBefore = b1.hand.length;
  e1.setCardAsCharge(b1, b1.hand[0].uid, { drawAfter: false });
  assert.equal(b1.deck.length, deckBefore, 'setCardAsCharge({ drawAfter: false }) does not draw from deck');
  assert.equal(b1.hand.length, handBefore - 1, 'setCardAsCharge({ drawAfter: false }) shrinks hand by 1');

  // 2. Engine.chooseDefaultChargeCard prefers cards with fromChargedCardStatMods over plain specials like Dash Low
  const e2 = new Engine('balrog', 'ryu', { silent: true, seed: 602 });
  const b2 = e2.P('p1'), r2 = e2.P('p2');
  b2.hand = [];
  const dashLow = pullCardToHand(b2, 'balrog_dash_low');
  const dashStraight = pullCardToHand(b2, 'balrog_dash_straight');
  const chosenUid = e2.chooseDefaultChargeCard(b2, r2);
  assert.equal(chosenUid, dashStraight.uid, 'chooseDefaultChargeCard prefers Dash Straight (fromChargedCardStatMods) over Dash Low');
  assert.notEqual(chosenUid, dashLow.uid);

  // 3. No duplicate nowDraw counting on balrog_crazy_buffalo (2) or juri_fuhajin (1)
  const buffalo = CHARACTERS.balrog.specials.find((c: any) => c.key === 'balrog_crazy_buffalo');
  const fuhajin = CHARACTERS.juri.specials.find((c: any) => c.key === 'juri_fuhajin');
  assert.equal(buffalo.boost.nowDraw, undefined, 'balrog_crazy_buffalo has no redundant nowDraw');
  assert.equal(fuhajin.boost.nowDraw, undefined, 'juri_fuhajin has no redundant nowDraw');
  assert.equal(getBoostEffectSummary(buffalo).draw, 2, 'getBoostEffectSummary reports 2 draws for Crazy Buffalo');
  assert.equal(getBoostEffectSummary(fuhajin).draw, 1, 'getBoostEffectSummary reports 1 draw for Store Ki');

  // 4. Feature scoring: Kasatsushu (onCleanupIfWasHit) > 0 and Saihasho Fuha rangeMaxBonus reaches Dist 6
  const ankCard = CHARACTERS.juri.specials.find((c: any) => c.key === 'juri_ankensatsu');
  assert.ok(scoreContinuousBoostCard(ankCard, 2) > 0, 'scoreContinuousBoostCard values Kasatsushu onCleanupIfWasHit > 0');
  const saihasho = CHARACTERS.juri.specials.find((c: any) => c.key === 'juri_saihasho'); // printed R2-4, Fuha +2 Max RNG
  const eReach = new Engine('juri', 'ryu', { silent: true, seed: 608 });
  const jReach = eReach.P('p1'), rReach = eReach.P('p2');
  jReach.fuhaCards = [];
  assert.equal(canCardReachAtDist(saihasho, 6, jReach, rReach, CHARACTERS.juri), false, 'Saihasho cannot reach Dist 6 without Fuha');
  jReach.fuhaCards = [jReach.deck.pop()];
  assert.equal(canCardReachAtDist(saihasho, 6, jReach, rReach, CHARACTERS.juri), true, 'Saihasho reaches Dist 6 when Fuha is available');

  // 5. Strike Preview: Charged EX preview, Fuha preview, and PreviewMemo fingerprint sensitivity
  const ep = new Engine('balrog', 'juri', { silent: true, seed: 603 });
  const bp = ep.P('p1'), jp = ep.P('p2');
  ep.draw(bp, 5); ep.draw(jp, 5);
  bp.pos = 4; jp.pos = 5;
  const ds1 = pullCardToHand(bp, 'balrog_dash_straight');
  const ds2Idx = bp.deck.findIndex((c: any) => c.key === 'balrog_dash_straight');
  const ds2 = ds2Idx !== -1 ? bp.deck.splice(ds2Idx, 1)[0] : bp.hand.find((c: any) => c.key === 'balrog_dash_straight' && c.uid !== ds1.uid);
  if (ds2 && !bp.hand.includes(ds2)) bp.hand.push(ds2);
  const memoBeforeCharge = PreviewMemo.evaluateHand(ep.getInformationSet('p1'), bp.hand, ep, bp, { isInitiator: true });
  ep.setCardAsCharge(bp, ds1.uid, { drawAfter: false });
  const memoAfterCharge = PreviewMemo.evaluateHand(ep.getInformationSet('p1'), bp.hand, ep, bp, { isInitiator: true });
  assert.notEqual(memoBeforeCharge, memoAfterCharge, 'PreviewMemo invalidates when Balrog sets a Charged Card');
  const exChargedPrev = SimulateStrikePreview.run(ep.getInformationSet('p1'), ds1, { isInitiator: true, isEX: true });
  assert.equal(exChargedPrev.fromChargedCard, true, 'Preview auto-detects fromChargedCard');
  assert.equal(exChargedPrev.canPreviewEX, true, 'Preview allows EX toggle when Charged Card has 1 matching copy in hand');
  assert.equal(exChargedPrev.isEX, true, 'Preview computes EX stats for Charged Card + 1 hand copy');
  assert.ok(ds2 && bp.hand.some((c: any) => c.uid === ds2.uid));

  const memoBeforeFuha = PreviewMemo.evaluateHand(ep.getInformationSet('p2'), jp.hand, ep, jp, { isInitiator: true });
  jp.fuhaCards.push(jp.deck.pop());
  const memoAfterFuha = PreviewMemo.evaluateHand(ep.getInformationSet('p2'), jp.hand, ep, jp, { isInitiator: true });
  assert.notEqual(memoBeforeFuha, memoAfterFuha, 'PreviewMemo invalidates when Juri stores a Fuha card');
  const jPreview = SimulateStrikePreview.run(ep.getInformationSet('p2'), ankCard, { isInitiator: true, fuhaSpent: 1 });
  assert.equal(jPreview.canPreviewFuha, true, 'Preview exposes canPreviewFuha for Juri with Fuha stocked');
  assert.equal(jPreview.fuhaSpent, 1, 'Preview reflects requested fuhaSpent');

  // 6. Layer 2 Strike Solver: explicit integer fuhaSpent on Juri actions, no Fuha on Block, and opponent Charged Card modeling
  const jBlock = pullCardToHand(jp, 'block');
  const jAnk = pullCardToHand(jp, 'juri_ankensatsu');
  const jSolved = solveStrike(ep.getInformationSet('p2'), globals, { tier: 'warrior', seed: 604, actorInitiates: true });
  assert.ok(jSolved.actions.length >= 2);
  assert.ok(jSolved.actions.every((a: any) => Number.isInteger(a.fuhaSpent)), 'Every Juri Layer 2 strike action carries an explicit integer fuhaSpent');
  const blockActions = jSolved.actions.filter((a: any) => a.cardKey === jBlock.key);
  assert.ok(blockActions.every((a: any) => a.fuhaSpent === 0), 'Layer 2 skips Fuha spend on Block (alwaysMiss)');
  assert.ok(jSolved.actions.some((a: any) => a.cardKey === jAnk.key && a.fuhaSpent === 1), 'Layer 2 enumerates Fuha-spent Ankensatsu');
  assert.ok(jSolved.opponentActions.every((o: any) => o.fromChargedCard === true && o.kind !== 'wild_swing'), 'Layer 2 models opponent Balrog Charged Card without illegal wild_swing');

  // Evaluator values Balrog Charged Card and Juri Fuha stocks strictly antisymmetrically
  const evalP1 = evaluatePostStrikeState(ep, 'p1', CHARACTERS);
  const evalP2 = evaluatePostStrikeState(ep, 'p2', CHARACTERS);
  assert.ok(Math.abs(evalP1 + evalP2) < 1e-9, `evaluatePostStrikeState stays strictly antisymmetric with Charged + Fuha (${evalP1} vs ${evalP2})`);

  // 7. Modern Planner policy headless match: Balrog vs Juri runs cleanly with Modern policy
  const p1Modern = createModernAiPolicy('warrior', globals, { seed: 605, rollouts: 8 });
  const p2Modern = createModernAiPolicy('warrior', globals, { seed: 606, rollouts: 8 });
  const modRes = Engine.runHeadlessMatch('balrog', 'juri', { seed: 607, maxTurns: 80, p1Policy: p1Modern, p2Policy: p2Modern });
  assert.equal(modRes.illegalFallbacks || 0, 0, 'Modern Planner Balrog vs Juri headless match completes with 0 illegal fallbacks');
  assert.ok(modRes.turns > 0, 'Modern Planner Balrog vs Juri played > 0 turns');
});

test('Phase 1 AI regressions: Exceeded Juri Fuha spend in Layer 2/3, Balrog threat band, and Charged determinization', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine, CHARACTERS, NORMALS, GG_NORMALS } = evalExpr(
    '({ Engine, CHARACTERS, NORMALS, GG_NORMALS })',
  );
  const globals = { Engine, CHARACTERS, NORMALS, GG_NORMALS };

  // 1. Exceeded Juri enumerates fuhaSpent: 1 in Layer 2 (actor + opponent) and policy chooseFuhaSpend returns 1
  const eJ = new Engine('juri', 'ryu', { silent: true, seed: 701 });
  const jp = eJ.P('p1'), rp = eJ.P('p2');
  eJ.draw(jp, 5); eJ.draw(rp, 5);
  jp.exceeded = true;
  jp.pos = 4; rp.pos = 5;
  jp.fuhaCards.push(jp.deck.pop());
  const jSai = pullCardToHand(jp, 'juri_saihasho');
  const jActorSolved = solveStrike(eJ.getInformationSet('p1'), globals, { tier: 'champion', seed: 702, actorInitiates: true });
  assert.ok(
    jActorSolved.actions.some((a: any) => a.cardKey === jSai.key && a.fuhaSpent === 1),
    'Exceeded Juri actor enumerates fuhaSpent: 1 on Saihasho in Layer 2',
  );
  const rOppSolved = solveStrike(eJ.getInformationSet('p2'), globals, { tier: 'champion', seed: 703, actorInitiates: false });
  assert.ok(
    rOppSolved.opponentActions.some((o: any) => o.cardKey === jSai.key && o.fuhaSpent === 1),
    'Opponent Layer 2 enumerates fuhaSpent: 1 for Exceeded Juri',
  );
  const jPolicy = createModernAiPolicy('champion', globals, { seed: 704, rollouts: 8 });
  assert.equal(jPolicy.chooseFuhaSpend(eJ, jp, rp, jSai), 1, 'Policy chooseFuhaSpend returns 1 for Exceeded Juri');

  // 2. Balrog Before: Close threat band gives optimalMax >= 3 and max >= 5
  const eB = new Engine('ryu', 'balrog', { silent: true, seed: 705 });
  const balBand = getPublicOptimalThreatBand(eB.P('p2'), CHARACTERS);
  assert.ok(balBand.optimalMax >= 3 && balBand.max >= 5, `Balrog threat band reflects Before: Close (${JSON.stringify(balBand)})`);

  // 3. Layer 2 Harsanyi CFR+ with Charged Balrog completes cleanly and models Charged actions
  const bp = eB.P('p2');
  eB.draw(eB.P('p1'), 5); eB.draw(bp, 5);
  const tp = pullCardToHand(bp, 'balrog_turn_punch');
  eB.setCardAsCharge(bp, tp.uid, { drawAfter: false });
  const harsanyiRes = solveStrike(eB.getInformationSet('p1'), globals, {
    tier: 'champion',
    seed: 706,
    actorInitiates: true,
    mode: 'harsanyi',
    sampleCount: 24,
  });
  assert.ok(Number.isFinite(harsanyiRes.gameValue), 'Harsanyi CFR+ vs Charged Balrog returns finite value');
  assert.ok(harsanyiRes.opponentActions.every((o: any) => o.fromChargedCard === true), 'Harsanyi opponentActions all model Charged Card');

  // 4. Phase 2b regressions: canCardReachAtDist (Cammy Before: Advance & Turn Punch Boost rangeImmuneRanges), Juri threat band & Kaisen Ignore Guard
  const eC = new Engine('cammy', 'balrog', { silent: true, seed: 707 });
  const camP = eC.P('p1'), balP = eC.P('p2');
  eC.draw(camP, 5); eC.draw(balP, 5);
  const camArrow = pullCardToHand(camP, 'cannonball'); // [1,1] with Before: Advance 3
  assert.equal(canCardReachAtDist(camArrow, 3, camP, balP, CHARACTERS.cammy), true, 'canCardReachAtDist reaches at Range 3 via Before: Advance 3');
  const tpBoostCard = pullCardToHand(balP, 'balrog_turn_punch');
  balP.boostsInPlay.push({ card: tpBoostCard, turnsUntilExpire: null });
  const camSpike = pullCardToHand(camP, 'spike'); // [2,3]
  assert.equal(canCardReachAtDist(camSpike, 3, camP, balP, CHARACTERS.cammy), true, 'canCardReachAtDist allows Range 3 against Turn Punch Boost (Range 4+ immune)');
  const eR = new Engine('ryu', 'balrog', { silent: true, seed: 707 });
  const ryuP = eR.P('p1'), balR = eR.P('p2');
  eR.draw(ryuP, 5); eR.draw(balR, 5);
  const tpBoostR = pullCardToHand(balR, 'balrog_turn_punch');
  balR.boostsInPlay.push({ card: tpBoostR, turnsUntilExpire: null });
  const ryuHadoken = pullCardToHand(ryuP, 'hadoken_ryu'); // [3,6]
  assert.equal(canCardReachAtDist(ryuHadoken, 4, ryuP, balR, CHARACTERS.ryu), false, 'canCardReachAtDist respects opponent Turn Punch Boost rangeImmuneRanges at Range 4');

  // Juri Fuha threat band & Kaisen Dankairaku Ignore Guard
  const eJ2 = new Engine('juri', 'ryu', { silent: true, seed: 708 });
  const j2p = eJ2.P('p1'), r2p = eJ2.P('p2');
  eJ2.draw(j2p, 5); eJ2.draw(r2p, 5);
  j2p.fuhaCards.push(j2p.deck.pop());
  const juriBand = getPublicOptimalThreatBand(j2p, CHARACTERS);
  assert.ok(juriBand.max >= 5 && juriBand.optimalMax >= 3, `Juri Fuha threat band reflects extended reach (${JSON.stringify(juriBand)})`);

  for (let i = 0; i < 3; i++) j2p.gauge.push(j2p.deck.pop());
  j2p.pos = 3; r2p.pos = 5;
  j2p.life = 30; r2p.life = 30;
  const kaisen = pullCardToHand(j2p, 'juri_kaisen_dankairaku'); // Ignore Guard, Before: Close 2, POW 6, SPD 6
  const rBlock = pullCardToHand(r2p, 'block'); // GRD 99, ARM 2
  eJ2.runStrikeAuto({
    initiator: 'p1',
    attackerSel: eJ2.resolveStrikeCardSelection(j2p, { type: 'hand', uid: kaisen.uid }),
    defenderSel: eJ2.resolveStrikeCardSelection(r2p, { type: 'hand', uid: rBlock.uid }),
    gaugePay: { p1: false, p2: false },
  }, () => null);
  assert.equal(r2p.life, 26, 'Kaisen Dankairaku ignores Block Guard (6 POW - 2 ARM = 4 dmg -> 26)');

  // Juri Setup passive: >= 2 Fuha grants +1 GRD on Specials/Ultras, and Strike Preview accounts for fuhaSpent
  const SimPrev = evalExpr('SimulateStrikePreview');
  const eJf = new Engine('juri', 'ryu', { silent: true, seed: 709 });
  const jf1 = eJf.P('p1'), jf2 = eJf.P('p2');
  eJf.draw(jf1, 5); eJf.draw(jf2, 5);
  jf1.pos = 4; jf2.pos = 5;
  const fuhajinCard = pullCardToHand(jf1, 'juri_fuhajin'); // base GRD 2
  jf1.fuhaCards = [jf1.deck.pop()]; // 1 Fuha -> no +1 GRD
  const pv1Fuha = SimPrev.run(eJf.getInformationSet('p1'), fuhajinCard, { isInitiator: true, fuhaSpent: 0 });
  assert.equal(pv1Fuha.effectiveStats.grd, 2, 'Juri with 1 Fuha does NOT get +1 GRD');
  jf1.fuhaCards.push(jf1.deck.pop()); // 2 Fuha -> +1 GRD when keeping >=2, drops back if spending 1
  const pv2Keep = SimPrev.run(eJf.getInformationSet('p1'), fuhajinCard, { isInitiator: true, fuhaSpent: 0 });
  assert.equal(pv2Keep.effectiveStats.grd, 3, 'Juri with 2 Fuha keeping both gets +1 GRD on Specials/Ultras');
  const pv2Spend1 = SimPrev.run(eJf.getInformationSet('p1'), fuhajinCard, { isInitiator: true, fuhaSpent: 1 });
  assert.equal(pv2Spend1.effectiveStats.grd, 2, 'Juri spending from 2 -> 1 Fuha loses >=2 Fuha +1 GRD in Preview');
  jf1.fuhaCards.push(jf1.deck.pop()); // 3 Fuha -> spending 1 still leaves 2 -> keeps +1 GRD!
  const pv3Spend1 = SimPrev.run(eJf.getInformationSet('p1'), fuhajinCard, { isInitiator: true, fuhaSpent: 1 });
  assert.equal(pv3Spend1.effectiveStats.grd, 3, 'Juri spending from 3 -> 2 Fuha retains >=2 Fuha +1 GRD');

  // 5. Phase 3 regression: sampleWeightedChargedIndex strongly prefers Turn Punch over Block
  let tpPicks = 0;
  let blockPicks = 0;
  let state = 1337;
  const detRng = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  const pool = ['block', 'assault', 'balrog_turn_punch', 'balrog_dirty_bull'];
  for (let i = 0; i < 200; i++) {
    const idx = sampleWeightedChargedIndex(pool, CHARACTERS.balrog, 0, detRng);
    if (pool[idx] === 'balrog_turn_punch') tpPicks++;
    if (pool[idx] === 'block') blockPicks++;
  }
  assert.ok(tpPicks > 120 && blockPicks < 15, `Weighted Charged sampling prefers Turn Punch (${tpPicks}/200) over Block (${blockPicks}/200)`);

  // 6. Phase 5b regressions: Range-conditioned Charged sampling (dist=4) & Balrog Charge picker prefers Headbutt over Sweep
  let tpDist4Picks = 0;
  let hbDist4Picks = 0;
  const dist4Pool = ['sweep', 'balrog_buffalo_headbutt', 'balrog_turn_punch'];
  for (let i = 0; i < 200; i++) {
    const idx = sampleWeightedChargedIndex(dist4Pool, CHARACTERS.balrog, 0, detRng, 4);
    if (dist4Pool[idx] === 'balrog_turn_punch') tpDist4Picks++;
    if (dist4Pool[idx] === 'balrog_buffalo_headbutt') hbDist4Picks++;
  }
  assert.ok(tpDist4Picks > hbDist4Picks * 3, `At Range 4, Charged sampling weights Turn Punch (${tpDist4Picks}/200) sharply above Buffalo Headbutt (${hbDist4Picks}/200)`);

  const ePick = new Engine('balrog', 'ryu', { silent: true, seed: 808 });
  const bPick = ePick.P('p1'), rPick = ePick.P('p2');
  bPick.hand = [];
  pullCardToHand(bPick, 'sweep');
  pullCardToHand(bPick, 'balrog_buffalo_headbutt');
  bPick.pos = 4; rPick.pos = 5; // Range 1
  const macros = enumerateCanonicalNeutralMacros(ePick, 'p1', globals);
  const chargeMacro = macros.find((m: any) => m.actionId === 'action');
  assert.equal(chargeMacro?.payload?.chargeCardKey, 'balrog_buffalo_headbutt', 'Balrog Charge picker prefers Buffalo Headbutt over Sweep');
});
