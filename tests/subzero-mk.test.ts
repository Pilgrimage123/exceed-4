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

test('Sub-Zero registration, Mortal Kombat season metadata, 30-card deck + Set-Aside Spine Rip, portraits, ratings, Czech locale, and schema', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const keys = Object.keys(CHARACTERS);
    const deck = buildDeck('subzero', Engine.createRng(11));
    const stats = FighterPreview.computeFighterStats('subzero');
    const cplxRanks = new Set(keys.map(k => FighterPreview.computeFighterStats(k).complexity.rank));
    const diffRanks = new Set(keys.map(k => FighterPreview.computeFighterStats(k).difficulty.rank));
    const hasSpineRipInDeck = deck.some(c => c.key === 'subzero_spine_rip');
    const deckNormalsCount = deck.filter(c => c.type === 'normal').length;
    const deckSpecialsCount = deck.filter(c => c.type === 'special').length;
    const deckUltrasCount = deck.filter(c => c.type === 'ultra').length;
    const normalKeys = new Set(deck.filter(c => c.type === 'normal').map(c => c.key));
    const csChar = I18n.getLocaleData('cs')?.characters?.subzero;
    const csSpineRip = I18n.getLocaleData('cs')?.cards?.subzero_spine_rip;
    const csIceBall = I18n.getLocaleData('cs')?.cards?.subzero_ice_ball;
    return {
      total: keys.length,
      uniqueCplx: cplxRanks.size,
      uniqueDiff: diffRanks.size,
      exists: !!CHARACTERS.subzero,
      name: CHARACTERS.subzero.name,
      exceedCost: CHARACTERS.subzero.exceedCost,
      isCustom: !!CHARACTERS.subzero.isCustom,
      isMK: !!CHARACTERS.subzero.isMortalKombat,
      deckLen: deck.length,
      hasSpineRipInDeck,
      deckNormalsCount,
      deckSpecialsCount,
      deckUltrasCount,
      usesStandardNormals: normalKeys.has('sweep') && normalKeys.has('focus') && normalKeys.has('block') && !normalKeys.has('gg_sweep'),
      hasPhoto: !!FIGHTER_PHOTOS.subzero,
      hasHeadshot: !!FIGHTER_HEADSHOTS.subzero,
      hasPopout: !!(FIGHTER_POPOUTS.subzero && FIGHTER_POPOUTS.subzero.base && FIGHTER_POPOUTS.subzero.overhang),
      seasonKey: stats.seasonKey,
      hasFatality: !!stats.hasFatality,
      fatalitiesCopies: stats.fatalitiesCopies,
      cplxRank: stats.complexity.rank,
      diffRank: stats.difficulty.rank,
      hasCsLocale: !!(csChar && csChar.blurb && csSpineRip && csSpineRip.text && csIceBall && csIceBall.boostText),
    };
  })()`);

  assert.ok(res.total > 0);
  assert.equal(res.uniqueCplx, res.total);
  assert.equal(res.uniqueDiff, res.total);
  assert.equal(res.exists, true);
  assert.equal(res.name, 'Sub-Zero');
  assert.equal(res.exceedCost, 3);
  assert.equal(res.isCustom, true);
  assert.equal(res.isMK, true);
  assert.equal(res.deckLen, 30);
  assert.equal(res.hasSpineRipInDeck, false);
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
  assert.equal(res.cplxRank, 52);
  assert.equal(res.diffRank, 52);
  assert.equal(res.hasCsLocale, true);

  execFileSync('node', ['scripts/validate-card-schema.mjs'], { cwd: ROOT, stdio: 'pipe' });
});

test('Sub-Zero Normal & Exceed passives: -1 opponent SPD chill, +1 ARM while Exceeded, and Move 1 after playing a Continuous Boost', () => {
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

    const e = new Engine('subzero', 'ryu', { silent: true, seed: 101 });
    const sz = e.P('p1'), ryu = e.P('p2');
    e.draw(sz, 5); e.draw(ryu, 5);
    sz.pos = 3; ryu.pos = 4;

    const szSweep = pullCard(sz, 'sweep');
    const ryuAssault = pullCard(ryu, 'assault'); // printed SPD 5
    const iceBall = pullCard(sz, 'subzero_ice_ball');

    // No Continuous Boost in play: Ryu has printed SPD 5, Sub-Zero has printed ARM 0
    const noBoostRyu = SimulateStrikePreview.run(e.getInformationSet('p2'), ryuAssault, { isEX: false, isInitiator: false });
    const noBoostSz = SimulateStrikePreview.run(e.getInformationSet('p1'), szSweep, { isEX: false, isInitiator: true });

    // Put a Continuous Boost into play (Normal side): Ryu SPD 5 -> 4, Sub-Zero ARM stays 0
    sz.boostsInPlay.push({ card: iceBall, sustained: false });
    const withBoostRyu = SimulateStrikePreview.run(e.getInformationSet('p2'), ryuAssault, { isEX: false, isInitiator: false });
    const withBoostSzNormal = SimulateStrikePreview.run(e.getInformationSet('p1'), szSweep, { isEX: false, isInitiator: true });

    // Exceed Sub-Zero: keeps -1 opp SPD and gains +1 ARM (verify in real combat too!)
    sz.exceeded = true;
    const withBoostRyuExceed = SimulateStrikePreview.run(e.getInformationSet('p2'), ryuAssault, { isEX: false, isInitiator: false });
    const withBoostSzExceed = SimulateStrikePreview.run(e.getInformationSet('p1'), szSweep, { isEX: false, isInitiator: true });

    // Real combat check: Ryu's Assault (POW 4, SPD 5 -> 4) vs Exceeded Sub-Zero's Focus (POW 4, SPD 1, ARM 2 -> 3 with Exceed +1 ARM):
    // Assault hits first for 4 - 3 = 1 dmg (NOT 2 dmg!), does NOT stun Focus (GRD 5)
    const szFocus = pullCard(sz, 'focus');
    const sel1 = e.resolveStrikeCardSelection(sz, { type: 'hand', uid: szFocus.uid });
    const sel2 = e.resolveStrikeCardSelection(ryu, { type: 'hand', uid: ryuAssault.uid });
    e.runStrikeAuto({ initiator: 'p1', attackerSel: sel1, defenderSel: sel2, gaugePay: {} }, () => false);
    const exceedArmDamageTaken = 30 - sz.life; // 1 dmg (4 POW - 3 ARM)

    // Exceed Move 1 after playing a Continuous Boost via applyNeutralStep (advance)
    const e2 = new Engine('subzero', 'ryu', { silent: true, seed: 102 });
    const sz2 = e2.P('p1'), ryu2 = e2.P('p2');
    e2.draw(sz2, 5); e2.draw(ryu2, 5);
    sz2.exceeded = true;
    sz2.pos = 2; ryu2.pos = 5;
    const deepFreeze = pullCard(sz2, 'subzero_deep_freeze'); // 0F Continuous Boost
    e2.applyNeutralStep('p1', {
      type: 'boost',
      uid: deepFreeze.uid,
      forceUids: [],
      moveAfterContinuousBoost: 'advance',
    });
    const posAfterAdvance = sz2.pos;

    // Exceed Move 1 after playing a Continuous Boost via applyNeutralStep (retreat)
    const e3 = new Engine('subzero', 'ryu', { silent: true, seed: 103 });
    const sz3 = e3.P('p1'), ryu3 = e3.P('p2');
    e3.draw(sz3, 5); e3.draw(ryu3, 5);
    sz3.exceeded = true;
    sz3.pos = 3; ryu3.pos = 5;
    const iceSlide = pullCard(sz3, 'subzero_ice_slide'); // 0F Continuous Boost
    e3.applyNeutralStep('p1', {
      type: 'boost',
      uid: iceSlide.uid,
      forceUids: [],
      moveAfterContinuousBoost: 'retreat',
    });
    const posAfterRetreat = sz3.pos;

    return {
      noBoostRyuSpd: noBoostRyu.effectiveStats.spd,
      noBoostSzArm: noBoostSz.effectiveStats.arm,
      withBoostRyuSpd: withBoostRyu.effectiveStats.spd,
      withBoostSzNormalArm: withBoostSzNormal.effectiveStats.arm,
      withBoostRyuExceedSpd: withBoostRyuExceed.effectiveStats.spd,
      withBoostSzExceedArm: withBoostSzExceed.effectiveStats.arm,
      exceedArmDamageTaken,
      posAfterAdvance,
      posAfterRetreat,
    };
  })()`);

  assert.equal(res.noBoostRyuSpd, 5);
  assert.equal(res.noBoostSzArm, 0);
  assert.equal(res.withBoostRyuSpd, 4);
  assert.equal(res.withBoostSzNormalArm, 0);
  assert.equal(res.withBoostRyuExceedSpd, 4);
  assert.equal(res.withBoostSzExceedArm, 1);
  assert.equal(res.exceedArmDamageTaken, 1);
  assert.equal(res.posAfterAdvance, 3);
  assert.equal(res.posAfterRetreat, 2);
});

test('Sub-Zero Special & Ultra kit: Ice Ball Cleanup Boost, Ice Slide Close 3/+1 POW, Ice Klone Retreat & Decoy Trap, Ground Freeze lock, Kori Blade Armor ignore, Deep Freeze, Ice Shower', () => {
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
      const yields = [];
      const res = e.runStrikeAuto({ initiator: 'p1', attackerSel: sel1, defenderSel: sel2, gaugePay: {} }, (req) => {
        yields.push(req.type);
        return responder ? responder(req) : false;
      });
      return { res, yields };
    };

    // 1a. Ice Ball: Hit -> Gain Advantage, Cleanup choice YES puts Ice Ball into boostsInPlay and survives cleanupBoosts!
    const e1 = new Engine('subzero', 'ryu', { silent: true, seed: 201 });
    const sz1 = e1.P('p1'), ryu1 = e1.P('p2');
    e1.draw(sz1, 5); e1.draw(ryu1, 5);
    sz1.pos = 2; ryu1.pos = 5; // Range 3 (Ice Ball Rng 2-4, POW 3, SPD 4)
    const iceBall1 = pullCard(sz1, 'subzero_ice_ball');
    const ryuSweep1 = pullCard(ryu1, 'sweep'); // SPD 2 -> stunned
    const r1 = runStrikeWith(e1, iceBall1, ryuSweep1, (req) => {
      if (req.type === 'ice_ball_cleanup_boost_choice') return true;
      return false;
    });
    const iceBallBoostInPlay = sz1.boostsInPlay.some(b => b.card.key === 'subzero_ice_ball');
    const iceBallNotInGauge = !sz1.gauge.some(c => c.key === 'subzero_ice_ball');
    const iceBallGaveAdv = r1.res.nextActive === 'p1';
    const iceBallYieldedPrompt = r1.yields.includes('ice_ball_cleanup_boost_choice');
    const nextRyuStats = SimulateStrikePreview.run(e1.getInformationSet('p2'), pullCard(ryu1, 'assault'), { isEX: false, isInitiator: false });
    const nextSzStats = SimulateStrikePreview.run(e1.getInformationSet('p1'), pullCard(sz1, 'cross'), { isEX: false, isInitiator: true });

    // 1b. Ice Ball: declining Cleanup prompt sends Ice Ball to Gauge normally
    const e1b = new Engine('subzero', 'ryu', { silent: true, seed: 202 });
    const sz1b = e1b.P('p1'), ryu1b = e1b.P('p2');
    e1b.draw(sz1b, 5); e1b.draw(ryu1b, 5);
    sz1b.pos = 2; ryu1b.pos = 5;
    const iceBall1b = pullCard(sz1b, 'subzero_ice_ball');
    const ryuSweep1b = pullCard(ryu1b, 'sweep');
    runStrikeWith(e1b, iceBall1b, ryuSweep1b, (req) => {
      if (req.type === 'ice_ball_cleanup_boost_choice') return false;
      return false;
    });
    const declinedWentToGauge = sz1b.gauge.some(c => c.key === 'subzero_ice_ball') && sz1b.boostsInPlay.length === 0;

    // 2a. Ice Slide from Range 4 (moves 3 spaces >= 2 -> +1 POW => 5 POW total, Hit: Push 1)
    const e2a = new Engine('subzero', 'ryu', { silent: true, seed: 203 });
    const sz2a = e2a.P('p1'), ryu2a = e2a.P('p2');
    e2a.draw(sz2a, 5); e2a.draw(ryu2a, 5);
    sz2a.pos = 1; ryu2a.pos = 5; // Dist 4 -> Close 3 moves sz2a to 4 (moved 3 >= 2 -> 5 dmg) and pushes ryu2a to 6
    runStrikeWith(e2a, pullCard(sz2a, 'subzero_ice_slide'), pullCard(ryu2a, 'sweep'));
    const slideFarDmg = 30 - ryu2a.life;
    const slideFarSzPos = sz2a.pos;
    const slideFarRyuPos = ryu2a.pos;

    // 2b. Ice Slide from Range 2 (moves only 1 space < 2 -> NO +1 POW => 4 POW total)
    const e2b = new Engine('subzero', 'ryu', { silent: true, seed: 204 });
    const sz2b = e2b.P('p1'), ryu2b = e2b.P('p2');
    e2b.draw(sz2b, 5); e2b.draw(ryu2b, 5);
    sz2b.pos = 3; ryu2b.pos = 5; // Dist 2 -> Close 3 moves sz2b to 4 (moved 1 < 2 -> 4 dmg)
    runStrikeWith(e2b, pullCard(sz2b, 'subzero_ice_slide'), pullCard(ryu2b, 'sweep'));
    const slideNearDmg = 30 - ryu2b.life;

    // 3a. Ice Klone attack: Before: Retreat 1 or 2
    const e3a = new Engine('subzero', 'ryu', { silent: true, seed: 205 });
    const sz3a = e3a.P('p1'), ryu3a = e3a.P('p2');
    e3a.draw(sz3a, 5); e3a.draw(ryu3a, 5);
    sz3a.pos = 4; ryu3a.pos = 5; // Dist 1 -> Retreat 2 to pos 2 (Dist 3, in Ice Klone's Range 2~3!)
    const r3a = runStrikeWith(e3a, pullCard(sz3a, 'subzero_ice_klone'), pullCard(ryu3a, 'sweep'), (req) => {
      if (req.type === 'self_move') return req.spaces.includes(2) ? 2 : req.spaces[0];
      return false;
    });
    const kloneRetreatedTo = sz3a.pos;
    const kloneHitDmg = 30 - ryu3a.life;
    const kloneYieldedSelfMove = r3a.yields.includes('self_move');

    // 3b. Ice Klone Boost: [+] Before: Retreat 1. If the opponent's attack misses, Gain Advantage.
    const e3b = new Engine('subzero', 'ryu', { silent: true, seed: 206 });
    const sz3b = e3b.P('p1'), ryu3b = e3b.P('p2');
    e3b.draw(sz3b, 5); e3b.draw(ryu3b, 5);
    sz3b.pos = 3; ryu3b.pos = 5; // Dist 2
    const kloneBoost3b = pullCard(sz3b, 'subzero_ice_klone');
    sz3b.hand.splice(sz3b.hand.indexOf(kloneBoost3b), 1);
    sz3b.boostsInPlay.push({ card: kloneBoost3b, sustained: false });
    // Grasp (SPD 7, Rng 1): retreats 1 to pos 2 (Dist 3) & misses -> Ryu's Focus (Rng 1-2) misses at Dist 3 -> Sub-Zero gains Advantage!
    const r3b = runStrikeWith(e3b, pullCard(sz3b, 'grasp'), pullCard(ryu3b, 'focus'));
    const kloneBoostRetreatedTo = sz3b.pos;
    const kloneBoostAdvOnOppMiss = r3b.res.nextActive === 'p1';

    // 4. Ground Freeze: opponent cannot Advance or Retreat during this Strike (even when opponent goes FIRST!) + Hit: Push 1 or Pull 1
    const e4 = new Engine('subzero', 'ryu', { silent: true, seed: 207 });
    const sz4 = e4.P('p1'), ryu4 = e4.P('p2');
    e4.draw(sz4, 5); e4.draw(ryu4, 5);
    sz4.pos = 2; ryu4.pos = 5; // Dist 3
    runStrikeWith(e4, pullCard(sz4, 'subzero_ground_freeze'), pullCard(ryu4, 'assault'), (req) => {
      if (req.type === 'grasp_move') return { amount: 1, direction: 'retreat' }; // Push 1
      return false;
    });
    const gfBlockedRyuAdvance = ryu4.pos === 6 && sz4.life === 30;
    const gfDealtDmg = 30 - ryu4.life;

    // 5. Kori Blade: ignores Armor on Attack
    const e5 = new Engine('subzero', 'ryu', { silent: true, seed: 208 });
    const sz5 = e5.P('p1'), ryu5 = e5.P('p2');
    e5.draw(sz5, 5); e5.draw(ryu5, 5);
    sz5.pos = 3; ryu5.pos = 5; // Dist 2
    runStrikeWith(e5, pullCard(sz5, 'subzero_kori_blade'), pullCard(ryu5, 'focus')); // Focus has ARM 2
    const koriDmgThroughArmor = 30 - ryu5.life; // 6 (ignores Focus's 2 ARM!)

    // 6. Deep Freeze (2G Ultra): Before: Close 2, Hit: Push 1
    const e6 = new Engine('subzero', 'ryu', { silent: true, seed: 209 });
    const sz6 = e6.P('p1'), ryu6 = e6.P('p2');
    e6.draw(sz6, 5); e6.draw(ryu6, 5);
    sz6.gauge.push(sz6.deck.pop(), sz6.deck.pop());
    sz6.pos = 2; ryu6.pos = 5; // Dist 3 -> Close 2 to pos 4 (Dist 1), hits for 6 POW, pushes Ryu to 6
    const df6 = pullCard(sz6, 'subzero_deep_freeze');
    const sw6 = pullCard(ryu6, 'sweep');
    const sel6a = e6.resolveStrikeCardSelection(sz6, { type: 'hand', uid: df6.uid });
    const sel6b = e6.resolveStrikeCardSelection(ryu6, { type: 'hand', uid: sw6.uid });
    e6.runStrikeAuto({ initiator: 'p1', attackerSel: sel6a, defenderSel: sel6b, gaugePay: { p1: 2 } }, () => false);
    const dfDmg = 30 - ryu6.life;
    const dfSzPos = sz6.pos;
    const dfRyuPos = ryu6.pos;

    // 7. Ice Shower Boost (0F Immediate): Move up to 2, then Strike
    const e7 = new Engine('subzero', 'ryu', { silent: true, seed: 210 });
    const sz7 = e7.P('p1'), ryu7 = e7.P('p2');
    e7.draw(sz7, 5); e7.draw(ryu7, 5);
    sz7.pos = 2; ryu7.pos = 5;
    const shower7 = pullCard(sz7, 'subzero_ice_shower');
    const showerBoostRes = e7.playBoost(sz7, ryu7, shower7.uid, [], { moveDirection: 'advance', advanceSteps: 2 });
    const showerMovedPos = sz7.pos;
    const showerTriggeredStrike = !!showerBoostRes.triggersStrike;

    return {
      iceBallBoostInPlay,
      iceBallNotInGauge,
      iceBallGaveAdv,
      iceBallYieldedPrompt,
      nextRyuSpd: nextRyuStats.effectiveStats.spd,
      nextSzPow: nextSzStats.effectiveStats.pow,
      declinedWentToGauge,
      slideFarDmg,
      slideFarSzPos,
      slideFarRyuPos,
      slideNearDmg,
      kloneRetreatedTo,
      kloneHitDmg,
      kloneYieldedSelfMove,
      kloneBoostRetreatedTo,
      kloneBoostAdvOnOppMiss,
      gfBlockedRyuAdvance,
      gfDealtDmg,
      koriDmgThroughArmor,
      dfDmg,
      dfSzPos,
      dfRyuPos,
      showerMovedPos,
      showerTriggeredStrike,
    };
  })()`);

  assert.equal(res.iceBallBoostInPlay, true);
  assert.equal(res.iceBallNotInGauge, true);
  assert.equal(res.iceBallGaveAdv, true);
  assert.equal(res.iceBallYieldedPrompt, true);
  assert.equal(res.nextRyuSpd, 4); // Assault SPD 5 - 1 from Sub-Zero's chill!
  assert.equal(res.nextSzPow, 5);  // Cross POW 3 + 2 from Ice Ball Boost!
  assert.equal(res.declinedWentToGauge, true);
  assert.equal(res.slideFarDmg, 5);
  assert.equal(res.slideFarSzPos, 4);
  assert.equal(res.slideFarRyuPos, 6);
  assert.equal(res.slideNearDmg, 4);
  assert.equal(res.kloneRetreatedTo, 2);
  assert.equal(res.kloneHitDmg, 3);
  assert.equal(res.kloneYieldedSelfMove, true);
  assert.equal(res.kloneBoostRetreatedTo, 2);
  assert.equal(res.kloneBoostAdvOnOppMiss, true);
  assert.equal(res.gfBlockedRyuAdvance, true);
  assert.equal(res.gfDealtDmg, 4);
  assert.equal(res.koriDmgThroughArmor, 6);
  assert.equal(res.dfDmg, 6);
  assert.equal(res.dfSzPos, 4);
  assert.equal(res.dfRyuPos, 6);
  assert.equal(res.showerMovedPos, 4);
  assert.equal(res.showerTriggeredStrike, true);
});

test('Sub-Zero Fatality (Spine Rip): unlocks at <=6 Life only, wins on Hit EVEN if Armor reduces damage to 0, removed on whiff/cancel, immune to Force/discard', () => {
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

    // A. Threshold check: does NOT unlock at 7 Life, DOES unlock at 6 Life when Exceeded
    const eA = new Engine('subzero', 'ryu', { silent: false, seed: 301 });
    const szA = eA.P('p1'), ryuA = eA.P('p2');
    eA.draw(szA, 5); eA.draw(ryuA, 5);
    szA.exceeded = true;
    ryuA.life = 7;
    const unlockAt7 = eA.checkFatalityUnlock().length;
    const stateAt7 = szA.fatalityState;
    ryuA.life = 6;
    const unlockAt6 = eA.checkFatalityUnlock().length;
    const stateAt6 = szA.fatalityState;
    const spineRipA = szA.hand.find(c => c.key === 'subzero_spine_rip');
    const forceVal = eA.forceValueOfCard(spineRipA);

    // B. Spine Rip wins on HIT even when opponent has 6+ Armor (0 damage dealt)!
    const eB = new Engine('subzero', 'ryu', { silent: false, seed: 302 });
    const szB = eB.P('p1'), ryuB = eB.P('p2');
    eB.draw(szB, 5); eB.draw(ryuB, 5);
    szB.gauge.push(szB.deck.pop(), szB.deck.pop());
    szB.exceeded = true;
    ryuB.life = 6;
    eB.checkFatalityUnlock();
    szB.pos = 3; ryuB.pos = 5; // Range 2 (Spine Rip Rng 1-2, POW 6, SPD 3)
    const spineRipB = szB.hand.find(c => c.key === 'subzero_spine_rip');
    const ryuBlockB = pullCard(ryuB, 'block'); // SPD 0, ARM 2
    ryuB.boostsInPlay.push({
      card: { key: 'test_mega_armor', name: 'Test Armor', boost: { continuous: true, statMods: { arm: 6 } } },
      sustained: false,
    });
    const selB1 = eB.resolveStrikeCardSelection(szB, { type: 'hand', uid: spineRipB.uid });
    const selB2 = eB.resolveStrikeCardSelection(ryuB, { type: 'hand', uid: ryuBlockB.uid });
    const rB = eB.runStrikeAuto({ initiator: 'p1', attackerSel: selB1, defenderSel: selB2, gaugePay: { p1: 2 } }, () => false);

    // C. Spine Rip whiffs out of range -> no win, removed from game
    const eC = new Engine('subzero', 'ryu', { silent: true, seed: 303 });
    const szC = eC.P('p1'), ryuC = eC.P('p2');
    eC.draw(szC, 5); eC.draw(ryuC, 5);
    szC.gauge.push(szC.deck.pop(), szC.deck.pop());
    szC.exceeded = true;
    ryuC.life = 6;
    eC.checkFatalityUnlock();
    szC.pos = 0; ryuC.pos = 6; // Range 6 -> whiffs
    const spineRipC = szC.hand.find(c => c.key === 'subzero_spine_rip');
    const ryuSweepC = pullCard(ryuC, 'sweep');
    const selC1 = eC.resolveStrikeCardSelection(szC, { type: 'hand', uid: spineRipC.uid });
    const selC2 = eC.resolveStrikeCardSelection(ryuC, { type: 'hand', uid: ryuSweepC.uid });
    eC.runStrikeAuto({ initiator: 'p1', attackerSel: selC1, defenderSel: selC2, gaugePay: { p1: 2 } }, () => false);

    return {
      unlockAt7,
      stateAt7,
      unlockAt6,
      stateAt6,
      forceVal,
      hitZeroDmgGameOver: eB.gameOver,
      hitZeroDmgWinner: eB.winner,
      hitZeroDmgWinReason: eB.winReason,
      hitZeroDmgWinCardName: eB.winCardName,
      whiffGameOver: eC.gameOver,
      whiffState: szC.fatalityState,
      whiffRemoved: szC.removedCards.some(c => c.key === 'subzero_spine_rip'),
    };
  })()`);

  assert.equal(res.unlockAt7, 0);
  assert.equal(res.stateAt7, 'set_aside');
  assert.equal(res.unlockAt6, 1);
  assert.equal(res.stateAt6, 'in_hand');
  assert.equal(res.forceVal, 0);
  assert.equal(res.hitZeroDmgGameOver, true);
  assert.equal(res.hitZeroDmgWinner, 'p1');
  assert.equal(res.hitZeroDmgWinReason, 'fatality');
  assert.equal(res.hitZeroDmgWinCardName, 'Spine Rip');
  assert.equal(res.whiffGameOver, false);
  assert.equal(res.whiffState, 'removed');
  assert.equal(res.whiffRemoved, true);
});

test('Strike Preview parity for Sub-Zero: chill aura, Ice Slide +1 POW, Ice Klone Retreat, and Spine Rip instant-win even vs high visible Armor', () => {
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

    const e = new Engine('subzero', 'ryu', { silent: true, seed: 401 });
    const sz = e.P('p1'), ryu = e.P('p2');
    e.draw(sz, 5); e.draw(ryu, 5);

    // Ice Slide from Dist 4 -> Close 3 moves 3 -> POW 5, hits at Dist 1
    sz.pos = 1; ryu.pos = 5;
    const iceSlide = pullCard(sz, 'subzero_ice_slide');
    const pSlide = SimulateStrikePreview.run(e.getInformationSet('p1'), iceSlide, { isEX: false, isInitiator: true });

    // Ice Klone from Dist 1 -> Retreats to Dist 2 or 3 and hits!
    sz.pos = 4; ryu.pos = 5;
    const iceKlone = pullCard(sz, 'subzero_ice_klone');
    const pKlone = SimulateStrikePreview.run(e.getInformationSet('p1'), iceKlone, { isEX: false, isInitiator: true });

    // Opponent preview when Sub-Zero has a Continuous Boost: Ryu's Assault SPD drops 5 -> 4
    const iceBall = pullCard(sz, 'subzero_ice_ball');
    sz.boostsInPlay.push({ card: iceBall, sustained: false });
    const ryuAssault = pullCard(ryu, 'assault');
    const pRyuChilled = SimulateStrikePreview.run(e.getInformationSet('p2'), ryuAssault, { isEX: false, isInitiator: false });

    // Spine Rip preview vs high visible Armor (0 projected dmg, still Fatality Instant Win!)
    sz.exceeded = true;
    ryu.life = 6;
    e.checkFatalityUnlock();
    sz.pos = 3; ryu.pos = 5;
    ryu.boostsInPlay.push({
      card: { key: 'subzero_deep_freeze', name: 'Deep Freeze', boost: { continuous: true, statMods: { arm: 6, grd: 6 } } },
      sustained: false,
    });
    const spineRip = sz.hand.find(c => c.key === 'subzero_spine_rip');
    const pSpineRip = SimulateStrikePreview.run(e.getInformationSet('p1'), spineRip, { isEX: false, isInitiator: true });

    return {
      slidePow: pSlide.effectiveStats.pow,
      slideWhiff: pSlide.willWhiff,
      slidePostPos: pSlide.postBeforeSpace,
      kloneWhiff: pKlone.willWhiff,
      klonePostPos: pKlone.postBeforeSpace,
      ryuChilledSpd: pRyuChilled.effectiveStats.spd,
      spineRipWhiff: pSpineRip.willWhiff,
      spineRipLethal: pSpineRip.isPublicStateLethal,
      spineRipFatalityWin: pSpineRip.isFatalityInstantWin,
    };
  })()`);

  assert.equal(res.slidePow, 5);
  assert.equal(res.slideWhiff, false);
  assert.equal(res.slidePostPos, 4);
  assert.equal(res.kloneWhiff, false);
  assert.ok(res.klonePostPos === 2 || res.klonePostPos === 3);
  assert.equal(res.ryuChilledSpd, 4);
  assert.equal(res.spineRipWhiff, false);
  assert.equal(res.spineRipLethal, true);
  assert.equal(res.spineRipFatalityWin, true);
});

test('Modern AI (Layer 1 Belief, Layer 2 Yield Policy & Strike Resolver, Layer 3 ForcePruner & IS-MCTS) + full headless Sub-Zero vs Scorpion match', () => {
  const { evalExpr } = loadGameSandbox();
  const globals = evalExpr('({ CHARACTERS, NORMALS, GG_NORMALS, Engine, SimulateStrikePreview })');
  const e = new globals.Engine('subzero', 'scorpion', { silent: true, seed: 505 });
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  e.draw(p1, 5);
  e.draw(p2, 5);
  p1.pos = 2;
  p2.pos = 5;

  // Layer 1 Belief: Spine Rip starts set_aside -> probability 0 until unlocked at <= 6 Life
  const info1 = e.getInformationSet('p2');
  const belief1 = buildOpponentBeliefForTier(info1, globals as any, 'bayesian');
  assert.equal(queryCardProbabilities(belief1.compiled.state, 'subzero_spine_rip', belief1.compiled).bayesian.probAtLeastOne, 0);

  for (let i = 0; i < 5; i++) p1.gauge.push(p1.deck.pop());
  e.doExceed(p1);
  p2.life = 6;
  e.checkFatalityUnlock();

  const info2 = e.getInformationSet('p2');
  const belief2 = buildOpponentBeliefForTier(info2, globals as any, 'bayesian');
  assert.equal(queryCardProbabilities(belief2.compiled.state, 'subzero_spine_rip', belief2.compiled).bayesian.probAtLeastOne, 1);

  const spineRip = p1.hand.find((c: any) => c.key === 'subzero_spine_rip');
  assert.ok(spineRip, 'Spine Rip must be in hand after unlock');

  // Layer 2 yield policy: ice_ball_cleanup_boost_choice returns true when no continuous boost is in play
  const iceBallAns = resolveStrikeYield(
    e,
    {
      type: 'ice_ball_cleanup_boost_choice',
      playerId: 'p1',
      cardKey: 'subzero_ice_ball',
      cardName: 'Ice Ball',
    },
    globals.CHARACTERS,
  );
  assert.equal(iceBallAns, true);

  // Layer 2 Strike Resolver: Sub-Zero initiating at Range 2 with Spine Rip ready enumerates Spine Rip
  p1.pos = 3;
  p2.pos = 5;
  const p1Info = e.getInformationSet('p1');
  const eq = solveStrike(p1Info, globals as any, {
    mode: 'waterfill',
    actorInitiates: true,
    seed: 77,
    maxIterations: 25,
  });
  assert.ok(eq.actions.some((a) => a.cardKey === 'subzero_spine_rip'), 'Spine Rip must be an enumerated legal initiator Strike action');

  const defEq = solveStrike(p1Info, globals as any, {
    mode: 'waterfill',
    actorInitiates: false,
    seed: 78,
    maxIterations: 20,
  });
  assert.ok(!defEq.actions.some((a) => a.cardKey === 'subzero_spine_rip'), 'Spine Rip must NEVER be legal when defending');

  // Layer 3 ForcePruner: never spends Spine Rip as Force, and enumerates moveAfterContinuousBoost variants for Exceeded Sub-Zero
  p1.pos = 1;
  p2.pos = 5; // Dist 4 so advancing 1 on Continuous Boost is high-value
  for (const z of [p1.deck, p1.gauge, p1.discard]) {
    const idx = z.findIndex((c: any) => c.key === 'subzero_ice_slide');
    if (idx !== -1) {
      p1.hand.push(z.splice(idx, 1)[0]);
      break;
    }
  }
  const macros = enumerateCanonicalNeutralMacros(e, 'p1', globals as any);
  for (const m of macros) {
    const uids: string[] = Array.isArray(m.payload.forceUids) ? m.payload.forceUids : [];
    assert.ok(!uids.includes(spineRip.uid), `Macro ${m.actionId} tried to spend Spine Rip as Force`);
  }
  assert.ok(
    macros.some((m) => m.payload.type === 'boost' && (m.payload.moveAfterContinuousBoost === 'advance' || m.payload.moveAfterContinuousBoost === 'retreat')),
    'Exceeded Sub-Zero must enumerate Move 1 variants for Continuous Boosts',
  );

  const plan = planNeutralTurn(p1Info, globals as any, {
    seed: 99,
    rollouts: 12,
  });
  assert.ok(plan && plan.chosenMacro && plan.chosenMacro.actionId, 'Layer 3 IS-MCTS must produce a valid neutral plan for Sub-Zero');

  // Full headless Sub-Zero vs Scorpion match to completion without errors
  const match = globals.Engine.runHeadlessMatch('subzero', 'scorpion', { seed: 777, maxTurns: 120 });
  assert.ok(match && match.turns > 0, 'Headless Sub-Zero vs Scorpion match must run cleanly');
});
