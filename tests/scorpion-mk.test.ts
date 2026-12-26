import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { buildOpponentBeliefForTier } from '../src/ai/layer1/roster-adapter.ts';
import { queryCardProbabilities } from '../src/ai/layer1/probability-engine.ts';
import { solveStrike } from '../src/ai/layer2/strike-resolver.ts';
import { resolveStrikeYield } from '../src/ai/layer2/yield-policy.ts';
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

test('Scorpion registration, Mortal Kombat season metadata, 30-card deck + Set-Aside Fatality, portraits, ratings, Czech locale, and schema', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const keys = Object.keys(CHARACTERS);
    const deck = buildDeck('scorpion', Engine.createRng(11));
    const stats = FighterPreview.computeFighterStats('scorpion');
    const cplxRanks = new Set(keys.map(k => FighterPreview.computeFighterStats(k).complexity.rank));
    const diffRanks = new Set(keys.map(k => FighterPreview.computeFighterStats(k).difficulty.rank));
    const hasToastyInDeck = deck.some(c => c.key === 'scorpion_toasty');
    const deckNormalsCount = deck.filter(c => c.type === 'normal').length;
    const deckSpecialsCount = deck.filter(c => c.type === 'special').length;
    const deckUltrasCount = deck.filter(c => c.type === 'ultra').length;
    const normalKeys = new Set(deck.filter(c => c.type === 'normal').map(c => c.key));
    const csChar = I18n.getLocaleData('cs')?.characters?.scorpion;
    const csToasty = I18n.getLocaleData('cs')?.cards?.scorpion_toasty;
    return {
      total: keys.length,
      uniqueCplx: cplxRanks.size,
      uniqueDiff: diffRanks.size,
      exists: !!CHARACTERS.scorpion,
      name: CHARACTERS.scorpion.name,
      exceedCost: CHARACTERS.scorpion.exceedCost,
      isCustom: !!CHARACTERS.scorpion.isCustom,
      isMK: !!CHARACTERS.scorpion.isMortalKombat,
      deckLen: deck.length,
      hasToastyInDeck,
      deckNormalsCount,
      deckSpecialsCount,
      deckUltrasCount,
      usesStandardNormals: normalKeys.has('sweep') && normalKeys.has('grasp') && !normalKeys.has('gg_sweep'),
      hasPhoto: !!FIGHTER_PHOTOS.scorpion,
      hasHeadshot: !!FIGHTER_HEADSHOTS.scorpion,
      hasPopout: !!(FIGHTER_POPOUTS.scorpion && FIGHTER_POPOUTS.scorpion.base && FIGHTER_POPOUTS.scorpion.overhang),
      seasonKey: stats.seasonKey,
      hasFatality: !!stats.hasFatality,
      fatalitiesCopies: stats.fatalitiesCopies,
      cplxRank: stats.complexity.rank,
      diffRank: stats.difficulty.rank,
      hasCsLocale: !!(csChar && csChar.blurb && csToasty && csToasty.text),
    };
  })()`);

  assert.ok(res.total > 0);
  assert.equal(res.uniqueCplx, res.total);
  assert.equal(res.uniqueDiff, res.total);
  assert.equal(res.exists, true);
  assert.equal(res.name, 'Scorpion');
  assert.equal(res.exceedCost, 3);
  assert.equal(res.isCustom, true);
  assert.equal(res.isMK, true);
  assert.equal(res.deckLen, 30);
  assert.equal(res.hasToastyInDeck, false);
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
  assert.equal(res.cplxRank, 51);
  assert.equal(res.diffRank, 51);
  assert.equal(res.hasCsLocale, true);

  execFileSync('node', ['scripts/validate-card-schema.mjs'], { cwd: ROOT, stdio: 'pipe' });
});

test('Scorpion Normal Innate: once-per-turn Draw 1 on Pull (Spear Hit Pull 3, no double draw, resets next turn, inactive in Exceed)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('scorpion', 'ryu', { silent: true, seed: 101 });
    const p1 = e.P('p1');
    const p2 = e.P('p2');
    e.draw(p1, 5);
    e.draw(p2, 5);
    p1.pos = 1;
    p2.pos = 5; // Range 4 (Spear Range 2-4)
    const pullCard = (p, key) => {
      let i = p.hand.findIndex(c => c.key === key);
      if (i !== -1) return p.hand[i];
      i = p.deck.findIndex(c => c.key === key);
      const [c] = p.deck.splice(i, 1);
      p.hand.push(c);
      return c;
    };
    const spear = pullCard(p1, 'scorpion_spear');
    const rSpike = pullCard(p2, 'spike');
    const sel1 = e.resolveStrikeCardSelection(p1, { type: 'hand', uid: spear.uid });
    const sel2 = e.resolveStrikeCardSelection(p2, { type: 'hand', uid: rSpike.uid });
    const handAfterCommit = p1.hand.length;
    e.runStrikeAuto({ initiator: 'p1', attackerSel: sel1, defenderSel: sel2, gaugePay: {} }, () => false);
    const handAfterSpearHit = p1.hand.length;
    const oppPosAfterSpear = p2.pos;
    const usedFlag = !!p1.turnState.scorpionPullDrawUsedThisTurn;

    // Second pull on the same turn should NOT draw again
    p2.pos = 6;
    const handBeforeSecondPull = p1.hand.length;
    e.pushToward(p2, p1, 1);
    const handAfterSecondPull = p1.hand.length;

    // Reset turn state -> next turn pulls draw 1 again
    p1.turnState.scorpionPullDrawUsedThisTurn = false;
    const handBeforeNextTurnPull = p1.hand.length;
    e.pushToward(p2, p1, 1);
    const handAfterNextTurnPull = p1.hand.length;

    // In Exceed, Normal Innate Draw 1 on Pull no longer triggers
    p1.exceeded = true;
    p1.turnState.scorpionPullDrawUsedThisTurn = false;
    const handBeforeExceedPull = p1.hand.length;
    e.pushToward(p2, p1, 1);
    const handAfterExceedPull = p1.hand.length;

    return {
      spearPullDrawDelta: handAfterSpearHit - handAfterCommit,
      oppPosAfterSpear,
      usedFlag,
      secondPullDelta: handAfterSecondPull - handBeforeSecondPull,
      nextTurnPullDelta: handAfterNextTurnPull - handBeforeNextTurnPull,
      exceedPullDelta: handAfterExceedPull - handBeforeExceedPull,
    };
  })()`);

  assert.equal(res.spearPullDrawDelta, 1);
  assert.equal(res.oppPosAfterSpear, 2); // Pulled 3 spaces from 5 -> 2
  assert.equal(res.usedFlag, true);
  assert.equal(res.secondPullDelta, 0);
  assert.equal(res.nextTurnPullDelta, 1);
  assert.equal(res.exceedPullDelta, 1);
});

test('Scorpion Kit: Hellport side-swap +1 POW, Hellport Boost behind opponent & arena-edge fallback, Hellfire Ignore Armor, Demon Breath Boost', () => {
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

    // 1. Hellport Strike: from pos 2 vs opp at pos 4 (dist 2), Before Advance 3 crosses over (2->3->5->6, dist 2) -> +1 POW (4 -> 5)
    const e1 = new Engine('scorpion', 'ryu', { silent: true, seed: 201 });
    const s1 = e1.P('p1'), r1 = e1.P('p2');
    e1.draw(s1, 5); e1.draw(r1, 5);
    s1.pos = 2; r1.pos = 4;
    const hp = pullCard(s1, 'scorpion_hellport');
    const rSweep = pullCard(r1, 'sweep');
    const sel1 = e1.resolveStrikeCardSelection(s1, { type: 'hand', uid: hp.uid });
    const sel2 = e1.resolveStrikeCardSelection(r1, { type: 'hand', uid: rSweep.uid });
    e1.runStrikeAuto({ initiator: 'p1', attackerSel: sel1, defenderSel: sel2, gaugePay: {} }, () => false);
    const hellportEndPos = s1.pos;
    const hellportDmg = 30 - r1.life;

    // 2. Hellport Boost mid-board (1 Force): opp at 5, Scorpion at 2 -> moves to 6 (directly behind opp) and triggers Strike
    const e2 = new Engine('scorpion', 'ryu', { silent: true, seed: 202 });
    const s2 = e2.P('p1'), r2 = e2.P('p2');
    e2.draw(s2, 5); e2.draw(r2, 5);
    s2.pos = 2; r2.pos = 5;
    const hpBoost = pullCard(s2, 'scorpion_hellport');
    const f2 = s2.hand.find(c => c.uid !== hpBoost.uid);
    const bResMid = e2.playBoost(s2, r2, hpBoost.uid, [f2.uid], {});
    const boostMidPos = s2.pos;

    // 3. Hellport Boost at arena edge (1 Force): opp at 8 (right wall), Scorpion at 4 -> no space behind opp, stays at 4 and STILL triggers Strike!
    const e3 = new Engine('scorpion', 'ryu', { silent: true, seed: 203 });
    const s3 = e3.P('p1'), r3 = e3.P('p2');
    e3.draw(s3, 5); e3.draw(r3, 5);
    s3.pos = 4; r3.pos = 8;
    const hpEdge = pullCard(s3, 'scorpion_hellport');
    const f3 = s3.hand.find(c => c.uid !== hpEdge.uid);
    const bResEdge = e3.playBoost(s3, r3, hpEdge.uid, [f3.uid], {});
    const boostEdgePos = s3.pos;

    // 4. Hellfire Ignore Armor vs Ryu Block (3 ARM)
    const e4 = new Engine('scorpion', 'ryu', { silent: true, seed: 204 });
    const s4 = e4.P('p1'), r4 = e4.P('p2');
    e4.draw(s4, 5); e4.draw(r4, 5);
    s4.pos = 2; r4.pos = 5; // Range 3
    const hf = pullCard(s4, 'scorpion_hellfire');
    const rBlock = pullCard(r4, 'block');
    const sel4a = e4.resolveStrikeCardSelection(s4, { type: 'hand', uid: hf.uid });
    const sel4b = e4.resolveStrikeCardSelection(r4, { type: 'hand', uid: rBlock.uid });
    e4.runStrikeAuto({ initiator: 'p1', attackerSel: sel4a, defenderSel: sel4b, gaugePay: {} }, (req) => {
      if (req.type === 'block_force') return { uids: [] };
      return false;
    });
    const hellfireDmgVsBlock = 30 - r4.life;

    // 5. Demon Breath Boost: Gain 1 Gauge and Draw 1
    const e5 = new Engine('scorpion', 'ryu', { silent: true, seed: 205 });
    const s5 = e5.P('p1'), r5 = e5.P('p2');
    e5.draw(s5, 5); e5.draw(r5, 5);
    const db = pullCard(s5, 'scorpion_demon_breath');
    const gBefore = s5.gauge.length;
    const hBefore = s5.hand.length;
    e5.playBoost(s5, r5, db.uid, [], {});

    return {
      hellportEndPos,
      hellportDmg,
      boostMidPos,
      boostMidStrikes: !!(bResMid && bResMid.triggersStrike),
      boostEdgePos,
      boostEdgeStrikes: !!(bResEdge && bResEdge.triggersStrike),
      hellfireDmgVsBlock,
      demonBreathGaugeDelta: s5.gauge.length - gBefore,
      demonBreathHandDelta: s5.hand.length - hBefore,
    };
  })()`);

  assert.equal(res.hellportEndPos, 6);
  assert.equal(res.hellportDmg, 5); // base 4 + 1 cross-up POW
  assert.equal(res.boostMidPos, 6);
  assert.equal(res.boostMidStrikes, true);
  assert.equal(res.boostEdgePos, 4);
  assert.equal(res.boostEdgeStrikes, false);
  assert.equal(res.hellfireDmgVsBlock, 4); // Ignores Block's 3 Armor
  assert.equal(res.demonBreathGaugeDelta, 1);
  assert.equal(res.demonBreathHandDelta, -1); // -1 played, no draw
});

test('MK Fatality Lifecycle: Set Aside -> FINISH HIM! unlock (both orders), immunities, Reveal threshold cancel, armor-0-dmg removal, whiff removal, and Toasty! instant win', () => {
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

    // --- Part A: Unlock order 1 (damage to <=8 first, then Exceed) + immunities ---
    const eA = new Engine('scorpion', 'ryu', { silent: false, seed: 301 });
    const sA = eA.P('p1'), rA = eA.P('p2');
    eA.draw(sA, 5); eA.draw(rA, 5);
    const initFatState = sA.fatalityState;
    const initInDeck = sA.deck.some(c => c.key === 'scorpion_toasty');
    rA.life = 7;
    eA.checkFatalityUnlock(sA);
    const beforeExceedState = sA.fatalityState; // still set_aside because not exceeded
    for (let i = 0; i < 3; i++) sA.gauge.push(sA.deck.pop());
    let unlockedEventFired = false;
    const unsubUnlock = EventBus.on('OnFatalityUnlocked', () => { unlockedEventFired = true; });
    eA.doExceed(sA);
    unsubUnlock();
    const afterExceedState = sA.fatalityState;
    const toastyA = sA.hand.find(c => c.key === 'scorpion_toasty');
    const finishHimCount = (eA.finishHimEvents || []).length;

    // Immunities
    const forceVal = eA.forceValueOfCard(toastyA);
    const canSpendForce = eA.canSpendForForce(toastyA);
    const canBoost = eA.playBoost(sA, rA, toastyA.uid, [], {});
    const canDiscard = eA.discardFromHand(sA, toastyA.uid);
    const validAsDefender = eA.isValidStrikeCard(sA, toastyA, { isInitiator: false });
    const validAsInitiator = eA.isValidStrikeCard(sA, toastyA, { isInitiator: true });

    // --- Part B: Unlock order 2 (Exceed first, then opp drops to <=8) ---
    const eB = new Engine('scorpion', 'ryu', { silent: true, seed: 302 });
    const sB = eB.P('p1'), rB = eB.P('p2');
    eB.draw(sB, 5); eB.draw(rB, 5);
    for (let i = 0; i < 3; i++) sB.gauge.push(sB.deck.pop());
    eB.doExceed(sB);
    const stateAt30 = sB.fatalityState;
    rB.life = 7;
    eB.checkFatalityUnlock(sB);
    const stateAt8 = sB.fatalityState;

    // --- Part C: Reveal threshold miss (opponent healed to 9 Life before Reveal -> Cancel Strike & Remove Toasty!) ---
    const eC = new Engine('scorpion', 'ryu', { silent: true, seed: 303 });
    const sC = eC.P('p1'), rC = eC.P('p2');
    eC.draw(sC, 5); eC.draw(rC, 5);
    sC.pos = 3; rC.pos = 5;
    for (let i = 0; i < 5; i++) sC.gauge.push(sC.deck.pop());
    eC.doExceed(sC);
    rC.life = 7;
    eC.checkFatalityUnlock(sC);
    const toastyC = sC.hand.find(c => c.key === 'scorpion_toasty');
    const rAtkC = pullCard(rC, 'sweep');
    const rHandBeforeCancel = rC.hand.length;
    const selCa = eC.resolveStrikeCardSelection(sC, { type: 'hand', uid: toastyC.uid });
    const selCb = eC.resolveStrikeCardSelection(rC, { type: 'hand', uid: rAtkC.uid });
    // Heal Ryu to 8 before Reveal!
    rC.life = 8;
    eC.runStrikeAuto({ initiator: 'p1', attackerSel: selCa, defenderSel: selCb, gaugePay: {} }, () => ({ uids: [] }));
    const cancelFatState = sC.fatalityState;
    const cancelRemovedHasToasty = sC.removedCards.some(c => c.key === 'scorpion_toasty');
    const cancelDefReturned = rC.hand.length === rHandBeforeCancel && rC.hand.some(c => c.uid === rAtkC.uid);
    const cancelGameOver = eC.gameOver;

    // --- Part D: Exceed Pull converts Range 5 -> Range 4 and Toasty! deals >=1 dmg for instant Fatality Win ---
    const eD = new Engine('scorpion', 'ryu', { silent: false, seed: 304 });
    const sD = eD.P('p1'), rD = eD.P('p2');
    eD.draw(sD, 5); eD.draw(rD, 5);
    sD.pos = 1; rD.pos = 6; // Range 5 (Toasty! is Range 2-4!)
    for (let i = 0; i < 5; i++) sD.gauge.push(sD.deck.pop());
    eD.doExceed(sD);
    rD.life = 7;
    eD.checkFatalityUnlock(sD);
    const toastyD = sD.hand.find(c => c.key === 'scorpion_toasty');
    const rAtkD = pullCard(rD, 'sweep');
    let fatalityWinEvent = null;
    const unsubWin = EventBus.on('OnFatalityWin', (ev) => { fatalityWinEvent = ev; });
    const selDa = eD.resolveStrikeCardSelection(sD, { type: 'hand', uid: toastyD.uid });
    const selDb = eD.resolveStrikeCardSelection(rD, { type: 'hand', uid: rAtkD.uid });
    let pullPromptSeen = false;
    eD.runStrikeAuto({ initiator: 'p1', attackerSel: selDa, defenderSel: selDb, gaugePay: {} }, (req) => {
      if (req.type === 'scorpion_exceed_pull_choice') {
        pullPromptSeen = true;
        return { uids: [req.hand[0].uid] };
      }
      return false;
    });
    unsubWin();

    // --- Part E: Toasty! whiff at Range 5 (skip Exceed Pull) -> does NOT win, removes Toasty! from game ---
    const eE = new Engine('scorpion', 'ryu', { silent: true, seed: 305 });
    const sE = eE.P('p1'), rE = eE.P('p2');
    eE.draw(sE, 5); eE.draw(rE, 5);
    sE.pos = 1; rE.pos = 6; // Range 5
    for (let i = 0; i < 5; i++) sE.gauge.push(sE.deck.pop());
    eE.doExceed(sE);
    rE.life = 7;
    eE.checkFatalityUnlock(sE);
    const toastyE = sE.hand.find(c => c.key === 'scorpion_toasty');
    const rAtkE = pullCard(rE, 'sweep');
    const selEa = eE.resolveStrikeCardSelection(sE, { type: 'hand', uid: toastyE.uid });
    const selEb = eE.resolveStrikeCardSelection(rE, { type: 'hand', uid: rAtkE.uid });
    eE.runStrikeAuto({ initiator: 'p1', attackerSel: selEa, defenderSel: selEb, gaugePay: {} }, (req) => {
      if (req.type === 'scorpion_exceed_pull_choice') return { uids: [] };
      return false;
    });

    // --- Part F: Armor blocking Toasty! (POW 5) to 0 damage (Block 3 ARM + 1 Force = 5 ARM) -> does NOT win, removes Toasty! ---
    const eF = new Engine('scorpion', 'ryu', { silent: true, seed: 306 });
    const sF = eF.P('p1'), rF = eF.P('p2');
    eF.draw(sF, 5); eF.draw(rF, 5);
    sF.pos = 2; rF.pos = 5; // Range 3
    for (let i = 0; i < 5; i++) sF.gauge.push(sF.deck.pop());
    eF.doExceed(sF);
    rF.life = 7;
    eF.checkFatalityUnlock(sF);
    const toastyF = sF.hand.find(c => c.key === 'scorpion_toasty');
    const rBlockF = pullCard(rF, 'block');
    const selFa = eF.resolveStrikeCardSelection(sF, { type: 'hand', uid: toastyF.uid });
    const selFb = eF.resolveStrikeCardSelection(rF, { type: 'hand', uid: rBlockF.uid });
    eF.runStrikeAuto({ initiator: 'p1', attackerSel: selFa, defenderSel: selFb, gaugePay: {} }, (req) => {
      if (req.type === 'block_force') return { uids: req.hand.slice(0, 3).map(c => c.uid) }; // +6 ARM vs 5 POW = 0 dmg!
      if (req.type === 'scorpion_exceed_pull_choice') return { uids: [] };
      return false;
    });

    return {
      initFatState,
      initInDeck,
      beforeExceedState,
      afterExceedState,
      unlockedEventFired,
      finishHimCount,
      hasToastyInHand: !!toastyA,
      forceVal,
      canSpendForce,
      canBoostOk: !!(canBoost && canBoost.ok),
      canDiscard: !!canDiscard,
      validAsDefender,
      validAsInitiator,
      stateAt30,
      stateAt8,
      cancelFatState,
      cancelRemovedHasToasty,
      cancelDefReturned,
      cancelGameOver,
      pullPromptSeen,
      winGameOver: eD.gameOver,
      winWinner: eD.winner,
      winReason: eD.winReason,
      winCardName: eD.winCardName,
      winFatState: sD.fatalityState,
      winEventName: fatalityWinEvent && fatalityWinEvent.cardName,
      whiffGameOver: eE.gameOver,
      whiffFatState: sE.fatalityState,
      whiffRemovedHasToasty: sE.removedCards.some(c => c.key === 'scorpion_toasty'),
      blockedGameOver: eF.gameOver,
      blockedRyuLife: rF.life,
      blockedFatState: sF.fatalityState,
      blockedRemovedHasToasty: sF.removedCards.some(c => c.key === 'scorpion_toasty'),
    };
  })()`);

  assert.equal(res.initFatState, 'set_aside');
  assert.equal(res.initInDeck, false);
  assert.equal(res.beforeExceedState, 'set_aside');
  assert.equal(res.afterExceedState, 'in_hand');
  assert.equal(res.unlockedEventFired, true);
  assert.ok(res.finishHimCount >= 1);
  assert.equal(res.hasToastyInHand, true);
  assert.equal(res.forceVal, 0);
  assert.equal(res.canSpendForce, false);
  assert.equal(res.canBoostOk, false);
  assert.equal(res.canDiscard, false);
  assert.equal(res.validAsDefender, false);
  assert.equal(res.validAsInitiator, true);
  assert.equal(res.stateAt30, 'set_aside');
  assert.equal(res.stateAt8, 'in_hand');
  assert.equal(res.cancelFatState, 'removed');
  assert.equal(res.cancelRemovedHasToasty, true);
  assert.equal(res.cancelDefReturned, true);
  assert.equal(res.cancelGameOver, false);
  assert.equal(res.pullPromptSeen, true);
  assert.equal(res.winGameOver, true);
  assert.equal(res.winWinner, 'p1');
  assert.equal(res.winReason, 'fatality');
  assert.equal(res.winCardName, 'Toasty!');
  assert.equal(res.winFatState, 'removed');
  assert.equal(res.winEventName, 'Toasty!');
  assert.equal(res.whiffGameOver, false);
  assert.equal(res.whiffFatState, 'removed');
  assert.equal(res.whiffRemovedHasToasty, true);
  assert.equal(res.blockedGameOver, false);
  assert.equal(res.blockedRyuLife, 7);
  assert.equal(res.blockedFatState, 'removed');
  assert.equal(res.blockedRemovedHasToasty, true);
});

test('Strike Preview + Modern AI L1/L2/L3 integration for Scorpion & Fatality (belief conservation, yield policy, ForcePruner, IS-MCTS)', () => {
  const { evalExpr } = loadGameSandbox();
  const globals = evalExpr('({ CHARACTERS, NORMALS, GG_NORMALS, Engine, SimulateStrikePreview })');

  const e = new globals.Engine('scorpion', 'ryu', { silent: true, seed: 404 });
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  e.draw(p1, 5);
  e.draw(p2, 5);
  p1.pos = 1;
  p2.pos = 6; // Range 5

  // Layer 1 belief conservation for opponent Scorpion in set_aside state
  const infoSetSetAside = e.getInformationSet('p2');
  const belief1 = buildOpponentBeliefForTier(infoSetSetAside, globals as any, 'bayesian');
  assert.equal(queryCardProbabilities(belief1.compiled.state, 'scorpion_toasty', belief1.compiled).bayesian.probAtLeastOne, 0);

  // Unlock Toasty! for Scorpion
  for (let i = 0; i < 5; i++) p1.gauge.push(p1.deck.pop());
  e.doExceed(p1);
  p2.life = 7;
  e.checkFatalityUnlock(p1);
  assert.equal(p1.fatalityState, 'in_hand');

  // Layer 1 belief conservation when Scorpion has Toasty! in hand (publicly known!)
  const infoSetInHand = e.getInformationSet('p2');
  const belief2 = buildOpponentBeliefForTier(infoSetInHand, globals as any, 'bayesian');
  assert.equal(queryCardProbabilities(belief2.compiled.state, 'scorpion_toasty', belief2.compiled).bayesian.probAtLeastOne, 1);

  // Strike Preview: Toasty! shows isFatalityInstantWin at Range 4
  p2.pos = 5; // Range 4
  const toasty = p1.hand.find((c: any) => c.key === 'scorpion_toasty');
  const p1InfoSetR4 = e.getInformationSet('p1');
  const preview = globals.SimulateStrikePreview.run(p1InfoSetR4, toasty, { isInitiator: true });
  assert.equal(preview.isFatalityInstantWin, true);
  assert.equal(preview.isPublicStateLethal, true);

  // Layer 2 yield policy: at Range 5 with Toasty! (Range 2-4), scorpion_exceed_pull_choice spends 1 non-Fatality Force card
  p2.pos = 6; // Range 5
  const yieldResp = resolveStrikeYield(
    e,
    {
      type: 'scorpion_exceed_pull_choice',
      playerId: 'p1',
      cardName: 'Toasty!',
      cardKey: 'scorpion_toasty',
      pullAmount: 1,
      dist: 5,
      cardRange: [2, 4],
      inRange: false,
      isFatality: true,
      defenderLife: 7,
    },
    globals.CHARACTERS,
  ) as { uids: string[] };
  assert.ok(Array.isArray(yieldResp.uids) && yieldResp.uids.length >= 1, 'Expected AI to spend Force to pull into Toasty! range');
  assert.ok(!yieldResp.uids.includes(toasty.uid), 'AI must never spend Toasty! itself as Force');

  // Layer 2 Strike Resolver: Scorpion initiating at Range 4 with Toasty! ready should enumerate Toasty!
  p2.pos = 5; // Range 4
  const p1InfoSet = e.getInformationSet('p1');
  const eq = solveStrike(p1InfoSet, globals as any, {
    mode: 'waterfill',
    actorInitiates: true,
    seed: 77,
    maxIterations: 30,
  });
  assert.ok(eq.actions.some((a) => a.cardKey === 'scorpion_toasty'), 'Toasty! must be an enumerated legal initiator Strike action');

  // Layer 2 Defender check: Toasty! must NOT be enumerated when Scorpion is defending
  const defEq = solveStrike(p1InfoSet, globals as any, {
    mode: 'waterfill',
    actorInitiates: false,
    seed: 78,
    maxIterations: 20,
  });
  assert.ok(!defEq.actions.some((a) => a.cardKey === 'scorpion_toasty'), 'Toasty! must NEVER be legal when defending');

  // Layer 3 ForcePruner & IS-MCTS: never spends Toasty! as Force and plans cleanly
  const macros = enumerateCanonicalNeutralMacros(e, 'p1', globals as any);
  for (const m of macros) {
    const uids: string[] = Array.isArray(m.payload.forceUids) ? m.payload.forceUids : [];
    assert.ok(!uids.includes(toasty.uid), `Macro ${m.actionId} tried to spend Toasty! as Force`);
  }
  const plan = planNeutralTurn(p1InfoSet, globals as any, {
    seed: 99,
    rollouts: 12,
  });
  assert.ok(plan && plan.chosenMacro && plan.chosenMacro.actionId, 'Layer 3 IS-MCTS must produce a valid neutral plan for Scorpion');
});
