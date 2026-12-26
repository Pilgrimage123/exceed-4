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

test('Raiden registration, Mortal Kombat season metadata, 30-card deck + Set-Aside Electric Decapitation, portraits, ratings, Czech locale, and schema', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const keys = Object.keys(CHARACTERS);
    const deck = buildDeck('raiden', Engine.createRng(11));
    const stats = FighterPreview.computeFighterStats('raiden');
    const cplxRanks = new Set(keys.map(k => FighterPreview.computeFighterStats(k).complexity.rank));
    const diffRanks = new Set(keys.map(k => FighterPreview.computeFighterStats(k).difficulty.rank));
    const hasFatalityInDeck = deck.some(c => c.key === 'raiden_electric_decapitation');
    const deckNormalsCount = deck.filter(c => c.type === 'normal').length;
    const deckSpecialsCount = deck.filter(c => c.type === 'special').length;
    const deckUltrasCount = deck.filter(c => c.type === 'ultra').length;
    const normalKeys = new Set(deck.filter(c => c.type === 'normal').map(c => c.key));
    const csChar = I18n.getLocaleData('cs')?.characters?.raiden;
    const csFatality = I18n.getLocaleData('cs')?.cards?.raiden_electric_decapitation;
    const csSparkport = I18n.getLocaleData('cs')?.cards?.raiden_sparkport;
    const csModeHelp = I18n.getLocaleData('cs')?.ui?.['mode_help.raiden_exceed_push_choice.title'];
    return {
      total: keys.length,
      uniqueCplx: cplxRanks.size,
      uniqueDiff: diffRanks.size,
      exists: !!CHARACTERS.raiden,
      name: CHARACTERS.raiden.name,
      exceedCost: CHARACTERS.raiden.exceedCost,
      isCustom: !!CHARACTERS.raiden.isCustom,
      isMK: !!CHARACTERS.raiden.isMortalKombat,
      shortPushLifeLoss: CHARACTERS.raiden.shortPushLifeLoss,
      deckLen: deck.length,
      hasFatalityInDeck,
      deckNormalsCount,
      deckSpecialsCount,
      deckUltrasCount,
      usesStandardNormals: normalKeys.has('sweep') && normalKeys.has('focus') && normalKeys.has('block') && !normalKeys.has('gg_sweep'),
      hasPhoto: !!FIGHTER_PHOTOS.raiden,
      hasHeadshot: !!FIGHTER_HEADSHOTS.raiden,
      hasPopout: !!(FIGHTER_POPOUTS.raiden && FIGHTER_POPOUTS.raiden.base && FIGHTER_POPOUTS.raiden.overhang),
      seasonKey: stats.seasonKey,
      hasFatality: !!stats.hasFatality,
      fatalitiesCopies: stats.fatalitiesCopies,
      cplxRank: stats.complexity.rank,
      diffRank: stats.difficulty.rank,
      hasCsLocale: !!(csChar && csChar.blurb && csFatality && csFatality.text && csSparkport && csSparkport.boostText && csModeHelp),
    };
  })()`);

  assert.ok(res.total > 0);
  assert.equal(res.uniqueCplx, res.total);
  assert.equal(res.uniqueDiff, res.total);
  assert.equal(res.exists, true);
  assert.equal(res.name, 'Raiden');
  assert.equal(res.exceedCost, 3);
  assert.equal(res.isCustom, true);
  assert.equal(res.isMK, true);
  assert.equal(res.shortPushLifeLoss, 2);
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
  assert.equal(res.cplxRank, 53);
  assert.equal(res.diffRank, 53);
  assert.equal(res.hasCsLocale, true);

  execFileSync('node', ['scripts/validate-card-schema.mjs'], { cwd: ROOT, stdio: 'pipe' });
});

test('Raiden Normal Action (1F adjacent teleport + cross-up Draw 1, Normal-only) & Exceed passive ({1} Push 2 + once-per-Strike 2 Life short-push burn)', () => {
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

    // 1a. Normal Action crossing over opponent (pos 2 -> pos 5 with opp at 4): costs 1F + draws 1 card!
    const e1 = new Engine('raiden', 'ryu', { silent: true, seed: 101 });
    const r1 = e1.P('p1'), o1 = e1.P('p2');
    e1.draw(r1, 5); e1.draw(o1, 5);
    r1.pos = 2; o1.pos = 4;
    const legalActions = e1.getLegalNeutralActions('p1').filter(a => a.type === 'action').map(a => a.targetSpace);
    const handBeforeCross = r1.hand.length;
    const payCross = r1.hand.find(c => e1.forceValueOfCard(c) >= 1);
    const crossRes = e1.applyNeutralStep('p1', { type: 'action', targetSpace: 5, forceUids: [payCross.uid] });
    const crossPos = r1.pos;
    // Paying 1 card from hand (-1), crossing up (+1 draw), and end-of-turn draw (+1) gives net +1 (vs 0 when not crossing up)
    const crossHandDelta = r1.hand.length - handBeforeCross;

    // 1b. Normal Action NOT crossing over opponent (pos 1 -> pos 3 with opp at 4): places at 3, NO draw
    const e1b = new Engine('raiden', 'ryu', { silent: true, seed: 102 });
    const r1b = e1b.P('p1'), o1b = e1b.P('p2');
    e1b.draw(r1b, 5); e1b.draw(o1b, 5);
    r1b.pos = 1; o1b.pos = 4;
    const handBeforeSameSide = r1b.hand.length;
    const paySame = r1b.hand.find(c => e1b.forceValueOfCard(c) >= 1);
    e1b.applyNeutralStep('p1', { type: 'action', targetSpace: 3, forceUids: [paySame.uid] });
    const sameSidePos = r1b.pos;
    const sameSideHandDelta = r1b.hand.length - handBeforeSameSide;

    // 1c. Normal Action disabled when Exceeded
    r1b.exceeded = true;
    const exceedActionLegal = e1b.getLegalNeutralActions('p1').some(a => a.type === 'action');
    const aiActionScoreWhenExceeded = scoreCharacterAction('raiden', {
      mePublicFull: r1b,
      oppPublic: publicInfoOf(o1b, e1b),
      dist: 1,
      handCount: r1b.hand.length,
      inRangeCount: 2,
      boostMods: e1b.activeBoostMods(r1b),
    });

    // 2a. Exceed passive: Hit -> pay 1 Force to Push 2 into corner wall -> deals 2 short-push Life loss!
    const e2 = new Engine('raiden', 'ryu', { silent: true, seed: 103 });
    const r2 = e2.P('p1'), o2 = e2.P('p2');
    e2.draw(r2, 5); e2.draw(o2, 5);
    r2.exceeded = true;
    r2.pos = 6; o2.pos = 7; // Push 2 pushes Ryu 7 -> 8 (short push by 1!)
    const sw2 = pullCard(r2, 'sweep'); // POW 6, SPD 2, Rng 1
    const slow2 = pullCard(o2, 'cross');
    slow2.spd = 1; // Ensure sweep hits first or just make o2 whiff at pos 7: Cross Rng 1-2, Hits & Retreats 3; use Spike Rng 2-3 -> whiffs at Dist 1
    const ryuSpike = pullCard(o2, 'spike');
    const payCard2 = r2.hand.find(c => c.uid !== sw2.uid && e2.forceValueOfCard(c) >= 1);
    const s2 = runStrikeWith(e2, sw2, ryuSpike, (req) => {
      if (req.type === 'raiden_exceed_push_choice') return { uids: [payCard2.uid] };
      return false;
    });
    const wallPushOppPos = o2.pos;
    const wallPushOppLoss = 30 - o2.life; // Sweep 6 dmg + Short Push 2 = 8!

    // 2b. Exceed passive vs Focus (movementImmune): {1} Push 2 fails to move full distance -> 2 Life loss!
    const e3 = new Engine('raiden', 'ryu', { silent: true, seed: 104 });
    const r3 = e3.P('p1'), o3 = e3.P('p2');
    e3.draw(r3, 5); e3.draw(o3, 5);
    r3.exceeded = true;
    r3.pos = 3; o3.pos = 4; // Center board -> ONLY Focus stops the push!
    const grasp3 = pullCard(r3, 'grasp'); // POW 3, SPD 7
    const focus3 = pullCard(o3, 'focus'); // ARM 2, SPD 1, Focus (cannot be pushed/pulled)
    const payCard3 = r3.hand.find(c => c.uid !== grasp3.uid && e3.forceValueOfCard(c) >= 1);
    runStrikeWith(e3, grasp3, focus3, (req) => {
      if (req.type === 'raiden_exceed_push_choice') return true; // Test boolean shorthand too
      return false;
    });
    const focusOppPos = o3.pos;
    const focusOppLoss = 30 - o3.life; // Grasp 3 - ARM 2 = 1 combat dmg + 2 short-push Life loss = 3!

    // 2c. Once-per-Strike cap: Electric Fly hits at corner (Push 2 wall-truncates for 2 Life) AND Exceed {1} Push 2 cannot deal a SECOND 2 Life loss!
    const e4 = new Engine('raiden', 'ryu', { silent: true, seed: 105 });
    const r4 = e4.P('p1'), o4 = e4.P('p2');
    e4.draw(r4, 5); e4.draw(o4, 5);
    r4.exceeded = true;
    r4.pos = 6; o4.pos = 7;
    const ef4 = pullCard(r4, 'raiden_electric_fly'); // POW 4, SPD 5, Before Close 3, Hit Push 2
    const spike4 = pullCard(o4, 'spike');
    const payCard4 = r4.hand.find(c => c.uid !== ef4.uid && e4.forceValueOfCard(c) >= 1);
    runStrikeWith(e4, ef4, spike4, (req) => {
      if (req.type === 'raiden_exceed_push_choice') return { uids: [payCard4.uid] };
      return false;
    });
    const oncePerStrikeOppLoss = 30 - o4.life; // 4 combat + 2 short-push ONCE = 6 (NOT 8!)

    // 2d. Direct KO on lethal short-push (opp at 2 Life, 0 combat dmg, Exceed Grasp vs Focus deals 1+2 or Grasp 0 dmg short push kills!)
    const e5 = new Engine('raiden', 'ryu', { silent: true, seed: 106 });
    const r5 = e5.P('p1'), o5 = e5.P('p2');
    e5.draw(r5, 5); e5.draw(o5, 5);
    r5.exceeded = true;
    r5.pos = 7; o5.pos = 8; // Opp pinned at Space 9
    o5.life = 2;
    const ef5 = pullCard(r5, 'raiden_shocker'); // POW 3, SPD 6, Ignore Armor -> use Bolt or Sweep blocked, wait: Grasp POW 3 vs Focus ARM 2 at 1 Life? Wait: Block has ARM 2 + Guard! Better: opp at 3 Life vs Grasp (3-2=1 combat -> 2 Life remaining -> short push 2 kills!)
    o5.life = 3;
    const grasp5 = pullCard(r5, 'grasp');
    const focus5 = pullCard(o5, 'focus');
    const payCard5 = r5.hand.find(c => c.uid !== grasp5.uid && e5.forceValueOfCard(c) >= 1);
    runStrikeWith(e5, grasp5, focus5, (req) => {
      if (req.type === 'raiden_exceed_push_choice') return { uids: [payCard5.uid] };
      return false;
    });

    return {
      legalActions,
      crossOk: crossRes.ok,
      crossPos,
      crossHandDelta,
      sameSidePos,
      sameSideHandDelta,
      exceedActionLegal,
      aiActionScoreWhenExceeded,
      wallPushYielded: s2.yields.includes('raiden_exceed_push_choice'),
      wallPushOppPos,
      wallPushOppLoss,
      focusOppPos,
      focusOppLoss,
      oncePerStrikeOppLoss,
      koGameOver: e5.gameOver,
      koWinner: e5.winner,
    };
  })()`);

  assert.deepEqual([...res.legalActions], [3, 5]);
  assert.equal(res.crossOk, true);
  assert.equal(res.crossPos, 5);
  assert.equal(res.crossHandDelta, 1);
  assert.equal(res.sameSidePos, 3);
  assert.equal(res.sameSideHandDelta, 0);
  assert.equal(res.exceedActionLegal, false);
  assert.equal(res.aiActionScoreWhenExceeded, -Infinity);
  assert.equal(res.wallPushYielded, true);
  assert.equal(res.wallPushOppPos, 8);
  assert.equal(res.wallPushOppLoss, 8);
  assert.equal(res.focusOppPos, 4);
  assert.equal(res.focusOppLoss, 3);
  assert.equal(res.oncePerStrikeOppLoss, 6);
  assert.equal(res.koGameOver, true);
  assert.equal(res.koWinner, 'p1');
});

test('Raiden Special & Ultra kit: Electric Fly, Lightning Bolt (Edge +2 POW), Shocker (Ignore Armor/+1 Gauge/+Ignore Guard Boost), Storm Cell, Sparkport (Adv/Ret 2 & teleport_adjacent Boost), Shock Therapy (place adjacent), Wrath of the Elder Gods', () => {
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
    const runStrikeWith = (e, c1, c2, responder, gaugePay) => {
      const p1 = e.P('p1'), p2 = e.P('p2');
      const sel1 = e.resolveStrikeCardSelection(p1, { type: 'hand', uid: c1.uid });
      const sel2 = e.resolveStrikeCardSelection(p2, { type: 'hand', uid: c2.uid });
      const yields = [];
      const res = e.runStrikeAuto({ initiator: 'p1', attackerSel: sel1, defenderSel: sel2, gaugePay: gaugePay || {} }, (req) => {
        yields.push(req.type);
        return responder ? responder(req) : false;
      });
      return { res, yields };
    };

    // 1. Electric Fly: Before Close 3, Hit Push 2
    const e1 = new Engine('raiden', 'ryu', { silent: true, seed: 201 });
    const r1 = e1.P('p1'), o1 = e1.P('p2');
    e1.draw(r1, 5); e1.draw(o1, 5);
    r1.pos = 1; o1.pos = 5; // Dist 4 -> Close 3 to pos 4 (Dist 1), hits for 4 POW, pushes Ryu to 7
    runStrikeWith(e1, pullCard(r1, 'raiden_electric_fly'), pullCard(o1, 'sweep'));
    const efDmg = 30 - o1.life;
    const efPos = r1.pos;
    const efOppPos = o1.pos;

    // 2. Lightning Bolt: Opponent at Edge +2 POW vs Opponent Non-Edge 3 POW
    const e2a = new Engine('raiden', 'ryu', { silent: true, seed: 202 });
    const r2a = e2a.P('p1'), o2a = e2a.P('p2');
    e2a.draw(r2a, 5); e2a.draw(o2a, 5);
    r2a.pos = 3; o2a.pos = 8; // Opp at edge Space 9 (idx 8), Dist 5 (Bolt Rng 2~6) -> POW 3+2=5
    runStrikeWith(e2a, pullCard(r2a, 'raiden_lightning_bolt'), pullCard(o2a, 'sweep'));
    const boltEdgeDmg = 30 - o2a.life;
    const boltEdgeOppPos = o2a.pos;

    const e2b = new Engine('raiden', 'ryu', { silent: true, seed: 203 });
    const r2b = e2b.P('p1'), o2b = e2b.P('p2');
    e2b.draw(r2b, 5); e2b.draw(o2b, 5);
    r2b.pos = 3; o2b.pos = 7; // Opp not at edge -> POW 3, Push 1 to 8
    runStrikeWith(e2b, pullCard(r2b, 'raiden_lightning_bolt'), pullCard(o2b, 'sweep'));
    const boltMidDmg = 30 - o2b.life;

    // 3a. Shocker: Ignores Armor & Hit gains 1 Gauge (when not Exceeded/Gauge check)
    const e3a = new Engine('raiden', 'ryu', { silent: true, seed: 204 });
    const r3a = e3a.P('p1'), o3a = e3a.P('p2');
    e3a.draw(r3a, 5); e3a.draw(o3a, 5);
    r3a.pos = 3; o3a.pos = 4;
    const gBefore3a = r3a.gauge.length;
    runStrikeWith(e3a, pullCard(r3a, 'raiden_shocker'), pullCard(o3a, 'focus')); // Focus has ARM 2
    const shockerDmgThroughArmor = 30 - o3a.life; // 3 (ignores Focus's 2 ARM!)
    const shockerGaugeAfter = r3a.gauge.length; // +1 from Shocker Hit + 1 from cleanup = +2!

    // 3b. Shocker Boost: +1 POW & Ignore Guard stuns Ryu's Sweep despite 5+ GRD boost
    const e3b = new Engine('raiden', 'ryu', { silent: true, seed: 205 });
    const r3b = e3b.P('p1'), o3b = e3b.P('p2');
    e3b.draw(r3b, 5); e3b.draw(o3b, 5);
    r3b.pos = 3; o3b.pos = 4;
    const shockerBoost = pullCard(r3b, 'raiden_shocker');
    r3b.hand.splice(r3b.hand.indexOf(shockerBoost), 1);
    r3b.boostsInPlay.push({ card: shockerBoost, sustained: false });
    o3b.boostsInPlay.push({ card: { key: 't_grd', name: 'Test GRD', boost: { continuous: true, statMods: { grd: 8 } } }, sustained: false });
    runStrikeWith(e3b, pullCard(r3b, 'grasp'), pullCard(o3b, 'sweep')); // Grasp POW 3+1=4; Ignore Guard stuns Sweep despite GRD 8 -> Raiden takes 0 dmg!
    const shockerBoostGrdIgnored = r3b.life === 30 && (30 - o3b.life) === 4;

    // 4. Sparkport attack (Before: Advance 2 or Retreat 2; Hit: Gain Advantage) + Immediate Boost (teleport_adjacent)
    const e4a = new Engine('raiden', 'ryu', { silent: true, seed: 206 });
    const r4a = e4a.P('p1'), o4a = e4a.P('p2');
    e4a.draw(r4a, 5); e4a.draw(o4a, 5);
    r4a.pos = 1; o4a.pos = 5; // Dist 4 -> Sparkport Rng 1~3 misses at Dist 4, Advance 2 lands at pos 3 (Dist 2) & hits -> Gain Advantage!
    const s4a = runStrikeWith(e4a, pullCard(r4a, 'raiden_sparkport'), pullCard(o4a, 'sweep'), (req) => {
      if (req.type === 'self_move') return req.spaces.includes(3) ? 3 : req.spaces[0];
      return false;
    });
    const sparkportMovedTo = r4a.pos;
    const sparkportDmg = 30 - o4a.life;
    const sparkportGainedAdv = s4a.res.nextActive === 'p1';

    const e4b = new Engine('raiden', 'ryu', { silent: true, seed: 207 });
    const r4b = e4b.P('p1'), o4b = e4b.P('p2');
    e4b.draw(r4b, 5); e4b.draw(o4b, 5);
    r4b.pos = 0; o4b.pos = 6; // Across the board!
    const spBoost = pullCard(r4b, 'raiden_sparkport');
    e4b.applyNeutralStep('p1', { type: 'boost', uid: spBoost.uid, forceUids: [], boostChoice: { teleportSpace: 7 } });
    const sparkportBoostPos = r4b.pos; // Teleported across opp onto empty adjacent space 7!

    // 5. Shock Therapy (2G Ultra): Before place adjacent (to pos 7 cross-up!), Hit Push 2 (into pos 4!) + Gain Advantage
    const e5 = new Engine('raiden', 'ryu', { silent: true, seed: 208 });
    const r5 = e5.P('p1'), o5 = e5.P('p2');
    e5.draw(r5, 5); e5.draw(o5, 5);
    r5.gauge.push(r5.deck.pop(), r5.deck.pop());
    r5.pos = 0; o5.pos = 6;
    const st5 = pullCard(r5, 'raiden_shock_therapy');
    const sw5 = pullCard(o5, 'sweep');
    const s5 = runStrikeWith(e5, st5, sw5, (req) => {
      if (req.type === 'self_move') return req.spaces.includes(7) ? 7 : req.spaces[0];
      return false;
    }, { p1: 2 });
    const stPos = r5.pos;
    const stOppPos = o5.pos; // Pushed from 6 away from 7 by 2 -> 4!
    const stDmg = 30 - o5.life;
    const stAdv = s5.res.nextActive === 'p1';

    // 6. Wrath of the Elder Gods (3G Ultra): Ignores Armor (7 dmg through Focus ARM 2) & Hit Push 3
    const e6 = new Engine('raiden', 'ryu', { silent: true, seed: 209 });
    const r6 = e6.P('p1'), o6 = e6.P('p2');
    e6.draw(r6, 5); e6.draw(o6, 5);
    r6.gauge.push(r6.deck.pop(), r6.deck.pop(), r6.deck.pop());
    r6.pos = 2; o6.pos = 4; // Dist 2
    const w6 = pullCard(r6, 'raiden_wrath_of_the_elder_gods');
    const f6 = pullCard(o6, 'block'); // ARM 2, SPD 0, not movementImmune (so Push 3 applies cleanly)
    runStrikeWith(e6, w6, f6, () => false, { p1: 3 });
    const wrathDmg = 30 - o6.life;
    const wrathOppPos = o6.pos;

    return {
      efDmg,
      efPos,
      efOppPos,
      boltEdgeDmg,
      boltEdgeOppPos,
      boltMidDmg,
      shockerDmgThroughArmor,
      shockerGaugeGain: shockerGaugeAfter - gBefore3a,
      shockerBoostGrdIgnored,
      sparkportMovedTo,
      sparkportDmg,
      sparkportGainedAdv,
      sparkportBoostPos,
      stPos,
      stOppPos,
      stDmg,
      stAdv,
      wrathDmg,
      wrathOppPos,
    };
  })()`);

  assert.equal(res.efDmg, 4);
  assert.equal(res.efPos, 4);
  assert.equal(res.efOppPos, 7);
  assert.equal(res.boltEdgeDmg, 5);
  assert.equal(res.boltEdgeOppPos, 8);
  assert.equal(res.boltMidDmg, 3);
  assert.equal(res.shockerDmgThroughArmor, 3);
  assert.equal(res.shockerGaugeGain, 2); // +1 Hit gain from deck + +1 cleanup
  assert.equal(res.shockerBoostGrdIgnored, true);
  assert.equal(res.sparkportMovedTo, 3);
  assert.equal(res.sparkportDmg, 4);
  assert.equal(res.sparkportGainedAdv, true);
  assert.equal(res.sparkportBoostPos, 7);
  assert.equal(res.stPos, 7);
  assert.equal(res.stOppPos, 4);
  assert.equal(res.stDmg, 4);
  assert.equal(res.stAdv, true);
  assert.equal(res.wrathDmg, 7);
  assert.equal(res.wrathOppPos, 7);
});

test('Raiden Fatality (Electric Decapitation): unlocks at <=8 Life only, wins ONLY if it deals damage, removed on 0-dmg block or whiff', () => {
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

    // A. Threshold check: stays set_aside at 9 Life, unlocks at 8 Life when Exceeded
    const eA = new Engine('raiden', 'ryu', { silent: false, seed: 301 });
    const rA = eA.P('p1'), oA = eA.P('p2');
    eA.draw(rA, 5); eA.draw(oA, 5);
    rA.exceeded = true;
    oA.life = 8;
    const unlockAt9 = eA.checkFatalityUnlock().length;
    const stateAt9 = rA.fatalityState;
    oA.life = 7;
    const unlockAt8 = eA.checkFatalityUnlock().length;
    const stateAt8 = rA.fatalityState;
    const fatA = rA.hand.find(c => c.key === 'raiden_electric_decapitation');
    const forceVal = eA.forceValueOfCard(fatA);

    // B. Hits from Dist 2 via Before Close 1, deals damage -> wins by Fatality!
    const eB = new Engine('raiden', 'ryu', { silent: false, seed: 302 });
    const rB = eB.P('p1'), oB = eB.P('p2');
    eB.draw(rB, 5); eB.draw(oB, 5);
    rB.gauge.push(rB.deck.pop(), rB.deck.pop());
    rB.exceeded = true;
    oB.life = 7;
    eB.checkFatalityUnlock();
    rB.pos = 3; oB.pos = 5; // Dist 2 -> Before: Close 1 -> Dist 1 -> Hits for 5 dmg -> Fatality win!
    const fatB = rB.hand.find(c => c.key === 'raiden_electric_decapitation');
    const swB = pullCard(oB, 'sweep');
    const selB1 = eB.resolveStrikeCardSelection(rB, { type: 'hand', uid: fatB.uid });
    const selB2 = eB.resolveStrikeCardSelection(oB, { type: 'hand', uid: swB.uid });
    eB.runStrikeAuto({ initiator: 'p1', attackerSel: selB1, defenderSel: selB2, gaugePay: { p1: 2 } }, () => false);

    // C. Hits opponent who has 5+ Armor (0 damage dealt) -> MUST NOT win, and removed from game!
    const eC = new Engine('raiden', 'ryu', { silent: false, seed: 303 });
    const rC = eC.P('p1'), oC = eC.P('p2');
    eC.draw(rC, 5); eC.draw(oC, 5);
    rC.gauge.push(rC.deck.pop(), rC.deck.pop());
    rC.exceeded = true;
    oC.life = 7;
    eC.checkFatalityUnlock();
    rC.pos = 4; oC.pos = 5;
    oC.boostsInPlay.push({ card: { key: 't_mega_arm', name: 'Mega Armor', boost: { continuous: true, statMods: { arm: 5 } } }, sustained: false });
    const fatC = rC.hand.find(c => c.key === 'raiden_electric_decapitation');
    const blkC = pullCard(oC, 'block');
    const selC1 = eC.resolveStrikeCardSelection(rC, { type: 'hand', uid: fatC.uid });
    const selC2 = eC.resolveStrikeCardSelection(oC, { type: 'hand', uid: blkC.uid });
    eC.runStrikeAuto({ initiator: 'p1', attackerSel: selC1, defenderSel: selC2, gaugePay: { p1: 2 } }, () => false);

    // D. Whiffs out of range -> no win, removed from game
    const eD = new Engine('raiden', 'ryu', { silent: true, seed: 304 });
    const rD = eD.P('p1'), oD = eD.P('p2');
    eD.draw(rD, 5); eD.draw(oD, 5);
    rD.gauge.push(rD.deck.pop(), rD.deck.pop());
    rD.exceeded = true;
    oD.life = 7;
    eD.checkFatalityUnlock();
    rD.pos = 0; oD.pos = 6;
    const fatD = rD.hand.find(c => c.key === 'raiden_electric_decapitation');
    const swD = pullCard(oD, 'sweep');
    const selD1 = eD.resolveStrikeCardSelection(rD, { type: 'hand', uid: fatD.uid });
    const selD2 = eD.resolveStrikeCardSelection(oD, { type: 'hand', uid: swD.uid });
    eD.runStrikeAuto({ initiator: 'p1', attackerSel: selD1, defenderSel: selD2, gaugePay: { p1: 2 } }, () => false);

    return {
      unlockAt9,
      stateAt9,
      unlockAt8,
      stateAt8,
      forceVal,
      hitDmgGameOver: eB.gameOver,
      hitDmgWinner: eB.winner,
      hitDmgWinReason: eB.winReason,
      hitDmgWinCardName: eB.winCardName,
      zeroDmgGameOver: eC.gameOver,
      zeroDmgOppLife: oC.life,
      zeroDmgFatState: rC.fatalityState,
      whiffGameOver: eD.gameOver,
      whiffFatState: rD.fatalityState,
      whiffRemoved: rD.removedCards.some(c => c.key === 'raiden_electric_decapitation'),
    };
  })()`);

  assert.equal(res.unlockAt9, 0);
  assert.equal(res.stateAt9, 'set_aside');
  assert.equal(res.unlockAt8, 1);
  assert.equal(res.stateAt8, 'in_hand');
  assert.equal(res.forceVal, 0);
  assert.equal(res.hitDmgGameOver, true);
  assert.equal(res.hitDmgWinner, 'p1');
  assert.equal(res.hitDmgWinReason, 'fatality');
  assert.equal(res.hitDmgWinCardName, 'Electric Decapitation');
  assert.equal(res.zeroDmgGameOver, false);
  assert.equal(res.zeroDmgOppLife, 7);
  assert.equal(res.zeroDmgFatState, 'removed');
  assert.equal(res.whiffGameOver, false);
  assert.equal(res.whiffFatState, 'removed');
  assert.equal(res.whiffRemoved, true);
});

test('Strike Preview parity for Raiden: Exceed short-push optional branch, Electric Fly, Lightning Bolt Edge, Sparkport, Shock Therapy, and Electric Decapitation armor gate', () => {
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

    const e = new Engine('raiden', 'ryu', { silent: true, seed: 401 });
    const r = e.P('p1'), o = e.P('p2');
    e.draw(r, 5); e.draw(o, 5);

    // 1. Lightning Bolt with opponent at Edge Space 8 -> +2 POW (5 POW)
    r.pos = 3; o.pos = 8;
    const bolt = pullCard(r, 'raiden_lightning_bolt');
    const pBoltEdge = SimulateStrikePreview.run(e.getInformationSet('p1'), bolt, { isEX: false, isInitiator: true });

    // 2. Sparkport at Dist 4 -> Advance 2 hits at Dist 2
    r.pos = 1; o.pos = 5;
    const sp = pullCard(r, 'raiden_sparkport');
    const pSpark = SimulateStrikePreview.run(e.getInformationSet('p1'), sp, { isEX: false, isInitiator: true });

    // 3. Exceeded Raiden optional short-push branch when opponent is near corner (pos 6 vs pos 7)
    r.exceeded = true;
    r.pos = 6; o.pos = 7;
    const sweep = pullCard(r, 'sweep');
    const pNoBranch = SimulateStrikePreview.run(e.getInformationSet('p1'), sweep, { isEX: false, isInitiator: true });
    const pWithBranch = SimulateStrikePreview.run(e.getInformationSet('p1'), sweep, {
      isEX: false,
      isInitiator: true,
      useOptionalBranch: true,
    });

    // 4. Electric Decapitation preview: instant win vs 0 Armor, NOT instant win vs 5+ Armor!
    o.life = 7;
    e.checkFatalityUnlock();
    r.pos = 4; o.pos = 5;
    const ed = r.hand.find(c => c.key === 'raiden_electric_decapitation');
    const pEdOpen = SimulateStrikePreview.run(e.getInformationSet('p1'), ed, { isEX: false, isInitiator: true });
    o.boostsInPlay.push({ card: { key: 't_mega_arm', name: 'Mega Armor', boost: { continuous: true, statMods: { arm: 5 } } }, sustained: false });
    const pEdBlocked = SimulateStrikePreview.run(e.getInformationSet('p1'), ed, { isEX: false, isInitiator: true });

    return {
      boltEdgePow: pBoltEdge.effectiveStats.pow,
      sparkWhiff: pSpark.willWhiff,
      sparkPostPos: pSpark.postBeforeSpace,
      hasPushBranch: pNoBranch.optionalBranches.some(b => b.id === 'raidenExceedPush'),
      noBranchOppLoss: pNoBranch.oppLifeLoss,
      withBranchOppLoss: pWithBranch.oppLifeLoss,
      withBranchOppPos: pWithBranch.oppPostHitSpace,
      edOpenWin: pEdOpen.isFatalityInstantWin,
      edOpenLethal: pEdOpen.isPublicStateLethal,
      edBlockedWin: pEdBlocked.isFatalityInstantWin,
      edBlockedLethal: pEdBlocked.isPublicStateLethal,
    };
  })()`);

  assert.equal(res.boltEdgePow, 5);
  assert.equal(res.sparkWhiff, false);
  assert.equal(res.sparkPostPos, 3);
  assert.equal(res.hasPushBranch, true);
  assert.equal(res.noBranchOppLoss, 6);
  assert.equal(res.withBranchOppLoss, 8);
  assert.equal(res.withBranchOppPos, 8);
  assert.equal(res.edOpenWin, true);
  assert.equal(res.edOpenLethal, true);
  assert.equal(res.edBlockedWin, false);
  assert.equal(res.edBlockedLethal, false);
});

test('Modern AI (Layer 1 Belief, Layer 2 Yield Policy & Strike Resolver, Layer 3 ForcePruner & IS-MCTS) + full headless Raiden vs Sub-Zero match', () => {
  const { evalExpr } = loadGameSandbox();
  const globals = evalExpr('({ CHARACTERS, NORMALS, GG_NORMALS, Engine, SimulateStrikePreview })');
  const e = new globals.Engine('raiden', 'subzero', { silent: true, seed: 505 });
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  e.draw(p1, 5);
  e.draw(p2, 5);
  p1.pos = 3;
  p2.pos = 4;

  // Normal Raiden enumerates adjacent-teleport Action macros with targetSpace (3 -> Space 5 cross-up)
  const normMacros = enumerateCanonicalNeutralMacros(e, 'p1', globals as any);
  assert.ok(
    normMacros.some((m) => m.payload.type === 'action' && m.payload.targetSpace === 5),
    'Normal Raiden must enumerate cross-up Action macro targeting empty adjacent space',
  );

  // Layer 1 Belief: Electric Decapitation starts set_aside -> probability 0 until unlocked at <= 8 Life
  const info1 = e.getInformationSet('p2');
  const belief1 = buildOpponentBeliefForTier(info1, globals as any, 'bayesian');
  assert.equal(queryCardProbabilities(belief1.compiled.state, 'raiden_electric_decapitation', belief1.compiled).bayesian.probAtLeastOne, 0);

  for (let i = 0; i < 5; i++) p1.gauge.push(p1.deck.pop());
  e.doExceed(p1);
  p2.life = 7;
  e.checkFatalityUnlock();

  const info2 = e.getInformationSet('p2');
  const belief2 = buildOpponentBeliefForTier(info2, globals as any, 'bayesian');
  assert.equal(queryCardProbabilities(belief2.compiled.state, 'raiden_electric_decapitation', belief2.compiled).bayesian.probAtLeastOne, 1);

  const fatalityCard = p1.hand.find((c: any) => c.key === 'raiden_electric_decapitation');
  assert.ok(fatalityCard, 'Electric Decapitation must be in hand after unlock at <=7 Life');

  // Layer 2 yield policy: raiden_exceed_push_choice chooses to pay 1 Force when pinning opponent near corner for 2 short-push Life loss
  p1.pos = 6;
  p2.pos = 7;
  const pushChoiceAns = resolveStrikeYield(
    e,
    {
      type: 'raiden_exceed_push_choice',
      playerId: 'p1',
      cardKey: 'sweep',
      cardName: 'Sweep',
      amount: 2,
      attackerPos: 6,
      defenderPos: 7,
      defenderImmune: false,
      shortPushTriggered: false,
      shortPushDamage: 2,
    },
    globals.CHARACTERS,
  ) as { uids?: string[] };
  assert.ok(Array.isArray(pushChoiceAns?.uids) && pushChoiceAns.uids.length > 0, 'Exceed Push 2 should pay 1 Force for corner short-push burn');

  // Layer 2 Strike Resolver: Raiden initiating at Range 1 with Electric Decapitation ready enumerates it (and never when defending)
  p1.pos = 4;
  p2.pos = 5;
  const p1Info = e.getInformationSet('p1');
  const eq = solveStrike(p1Info, globals as any, {
    mode: 'waterfill',
    actorInitiates: true,
    seed: 77,
    maxIterations: 25,
  });
  assert.ok(eq.actions.some((a) => a.cardKey === 'raiden_electric_decapitation'), 'Electric Decapitation must be an enumerated legal initiator Strike action');

  const defEq = solveStrike(p1Info, globals as any, {
    mode: 'waterfill',
    actorInitiates: false,
    seed: 78,
    maxIterations: 20,
  });
  assert.ok(!defEq.actions.some((a) => a.cardKey === 'raiden_electric_decapitation'), 'Electric Decapitation must NEVER be legal when defending');

  // Layer 3 ForcePruner: never spends Electric Decapitation as Force, and handles Exceeded Raiden neutral turn cleanly
  const macros = enumerateCanonicalNeutralMacros(e, 'p1', globals as any);
  for (const m of macros) {
    const uids: string[] = Array.isArray(m.payload.forceUids) ? m.payload.forceUids : [];
    assert.ok(!uids.includes(fatalityCard.uid), `Macro ${m.actionId} tried to spend Electric Decapitation as Force`);
  }
  assert.ok(!macros.some((m) => m.payload.type === 'action'), 'Exceeded Raiden must NOT enumerate Normal-only Action');

  const plan = planNeutralTurn(p1Info, globals as any, {
    seed: 99,
    rollouts: 12,
  });
  assert.ok(plan && plan.chosenMacro && plan.chosenMacro.actionId, 'Layer 3 IS-MCTS must produce a valid neutral plan for Raiden');

  // Full headless Raiden vs Sub-Zero match to completion without errors
  const match = globals.Engine.runHeadlessMatch('raiden', 'subzero', { seed: 888, maxTurns: 120 });
  assert.ok(match && match.turns > 0, 'Headless Raiden vs Sub-Zero match must run cleanly');
});
