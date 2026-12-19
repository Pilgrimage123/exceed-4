import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { buildOpponentBeliefForTier } from '../src/ai/layer1/roster-adapter.ts';
import { solveStrike } from '../src/ai/layer2/strike-resolver.ts';
import { evaluatePostStrikeState } from '../src/ai/layer2/evaluator.ts';
import { resolveStrikeYield } from '../src/ai/layer2/yield-policy.ts';
import { planNeutralTurn } from '../src/ai/layer3/ismcts.ts';
import { evaluateSinglePlayerNeutralEquity } from '../src/ai/layer3/neutral-evaluator.ts';
import { buildCanonicalBoostChoice, enumerateCanonicalNeutralMacros } from '../src/ai/layer3/force-pruner.ts';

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

test('E. Honda registration, Custom SF3 metadata, portraits, pop-outs, ratings, and card schema', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const keys = Object.keys(CHARACTERS);
    const deck = buildDeck('ehonda', Engine.createRng(7));
    const stats = FighterPreview.computeFighterStats('ehonda');
    const cplxRanks = new Set(keys.map(k => FighterPreview.computeFighterStats(k).complexity.rank));
    const diffRanks = new Set(keys.map(k => FighterPreview.computeFighterStats(k).difficulty.rank));
    return {
      total: keys.length,
      uniqueCplx: cplxRanks.size,
      uniqueDiff: diffRanks.size,
      exists: !!CHARACTERS.ehonda,
      name: CHARACTERS.ehonda.name,
      exceedCost: CHARACTERS.ehonda.exceedCost,
      isCustom: !!CHARACTERS.ehonda.isCustom,
      isSF: !!CHARACTERS.ehonda.isStreetFighter,
      edgePushLifeLoss: CHARACTERS.ehonda.edgePushLifeLoss,
      deckLen: deck.length,
      hasPhoto: !!FIGHTER_PHOTOS.ehonda,
      hasHeadshot: !!FIGHTER_HEADSHOTS.ehonda,
      hasPopout: !!(FIGHTER_POPOUTS.ehonda && FIGHTER_POPOUTS.ehonda.base && FIGHTER_POPOUTS.ehonda.overhang),
      cplx: stats.complexity.score,
      diff: stats.difficulty.score,
      cplxRank: stats.complexity.rank,
      diffRank: stats.difficulty.rank,
    };
  })()`);

  assert.ok(res.total > 0);
  assert.equal(res.uniqueCplx, res.total);
  assert.equal(res.uniqueDiff, res.total);
  assert.equal(res.exists, true);
  assert.equal(res.name, 'E. Honda');
  assert.equal(res.exceedCost, 4);
  assert.equal(res.isCustom, true);
  assert.equal(res.isSF, true);
  assert.equal(res.edgePushLifeLoss, 2);
  assert.equal(res.deckLen, 30);
  assert.equal(res.hasPhoto, true);
  assert.equal(res.hasHeadshot, true);
  assert.equal(res.hasPopout, true);
  assert.equal(res.cplx, 3.0);
  assert.equal(res.diff, 2.5);
  assert.equal(res.cplxRank, 24);
  assert.equal(res.diffRank, 33);

  execFileSync('node', ['scripts/validate-card-schema.mjs'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
});

test('E. Honda Innate (Edge of the Dohyo) & Exceed (Ozeki of the Bathhouse): non-stun wall burn, once-per-Strike cap, movement immunity, and direct KO', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine } = evalExpr('({ Engine })');

  // 1. Edge of the Dohyo triggers +2 direct non-stun Life loss once per Strike when pushing past edge
  const e1 = new Engine('ehonda', 'ryu', { silent: true, seed: 101 });
  const h1 = e1.P('p1'), r1 = e1.P('p2');
  e1.draw(h1, 5); e1.draw(r1, 5);
  h1.pos = 7; r1.pos = 8; // Ryu backed against right wall
  h1.life = 30; r1.life = 30;
  // Exceed Honda so both Sumo Headbutt Push 2 AND Ozeki of the Bathhouse Push 1 could fire in the same Strike
  h1.exceeded = true;
  const headbutt = pullCardToHand(h1, 'ehonda_sumo_headbutt'); // R1, POW 4, SPD 4, GRD 3, Hit: Push 2
  const ryuSweep = pullCardToHand(r1, 'sweep'); // SPD 2, POW 6, GRD 6 (NOT movement immune, NOT stunned by 4 POW!)
  const prompts: any[] = [];
  e1.runStrikeAuto({
    initiator: 'p1',
    attackerSel: e1.resolveStrikeCardSelection(h1, { type: 'hand', uid: headbutt.uid }),
    defenderSel: e1.resolveStrikeCardSelection(r1, { type: 'hand', uid: ryuSweep.uid }),
    gaugePay: { p1: false, p2: false },
  }, (req: any) => {
    prompts.push(req);
    if (req.type === 'grasp_move') return { amount: 1 };
    return null;
  });
  assert.ok(prompts.some((q) => q.type === 'grasp_move' && q.cardKey === 'ehonda_sumo_headbutt'), 'Ozeki of the Bathhouse prompts Hit: May Push 1');
  // 4 POW vs Sweep 0 ARM = 4 dmg, + 2 Edge of the Dohyo (once only!) = 6 total loss -> 24 Life, AND Sweep (GRD 6 >= 4) still hits back (non-stun)!
  assert.equal(r1.life, 24, `Expected 4 dmg + 2 Edge burn once = 24 (got ${r1.life})`);
  assert.equal(h1.life, 25, `Non-stun Edge burn does not stun Sweep (6 POW - 1 Headbutt ARM = 5 dmg -> 25, got ${h1.life})`);

  // 2. Ozeki of the Bathhouse triggers Edge of the Dohyo when initial Push stops ON the corner and Ozeki pushes 1 past it
  const e2 = new Engine('ehonda', 'ryu', { silent: true, seed: 102 });
  const h2 = e2.P('p1'), r2 = e2.P('p2');
  e2.draw(h2, 5); e2.draw(r2, 5);
  h2.exceeded = true;
  // Activate Hundred Hand Slap boost (+1 POW, +1 ARM, Hit: Push 1) so Assault pushes Ryu 7 -> 8 (on corner)
  const hhsBoost2 = pullCardToHand(h2, 'ehonda_hundred_hand_slap');
  e2.playBoost(h2, r2, hhsBoost2.uid, [], {});
  h2.pos = 6; r2.pos = 7;
  h2.life = 30; r2.life = 30;
  const hAssault = pullCardToHand(h2, 'assault'); // SPD 5, POW 4 (+1 boost = 5)
  const rSweep = pullCardToHand(r2, 'sweep'); // SPD 2, POW 6, GRD 6 -> NOT stunned by 5 POW!
  e2.runStrikeAuto({
    initiator: 'p1',
    attackerSel: e2.resolveStrikeCardSelection(h2, { type: 'hand', uid: hAssault.uid }),
    defenderSel: e2.resolveStrikeCardSelection(r2, { type: 'hand', uid: rSweep.uid }),
    gaugePay: { p1: false, p2: false },
  }, (req: any) => (req.type === 'grasp_move' ? { amount: 1 } : null));
  // Assault deals 5 dmg + HHS boost pushes 7->8 + Ozeki pushes past 8 -> +2 Edge burn = 7 loss -> 23 Life; Sweep (GRD 6 >= 5) hits back (6 - 1 ARM = 5 -> 25)!
  assert.equal(r2.life, 23, `Assault 5 dmg + Ozeki wall Push 2 Edge burn = 23 (got ${r2.life})`);
  assert.equal(h2.life, 25, 'Non-stun wall burn still lets Sweep retaliate (6 - 1 ARM = 5)');

  // 3. Movement immunity (Sumo Smash continuous boost) prevents Push past wall and blocks Edge of the Dohyo
  const e3 = new Engine('ehonda', 'ehonda', { silent: true, seed: 103 });
  const h3 = e3.P('p1'), h3Def = e3.P('p2');
  e3.draw(h3, 5); e3.draw(h3Def, 5);
  const smashBoost = pullCardToHand(h3Def, 'ehonda_sumo_smash');
  e3.playBoost(h3Def, h3, smashBoost.uid, [], {}); // +2 ARM, +1 GRD, movementImmune!
  h3.pos = 7; h3Def.pos = 8;
  h3.life = 30; h3Def.life = 30;
  const hHead = pullCardToHand(h3, 'ehonda_sumo_headbutt'); // Hit: Push 2, 4 POW
  const defSweep3 = pullCardToHand(h3Def, 'sweep');
  e3.runStrikeAuto({
    initiator: 'p1',
    attackerSel: e3.resolveStrikeCardSelection(h3, { type: 'hand', uid: hHead.uid }),
    defenderSel: e3.resolveStrikeCardSelection(h3Def, { type: 'hand', uid: defSweep3.uid }),
    gaugePay: { p1: false, p2: false },
  }, () => null);
  // Sumo Smash Boost gives +1 ARM & movementImmune -> 4 POW - 1 ARM = 3 dmg, 0 Edge burn -> 27 Life!
  assert.equal(h3Def.life, 27, 'Sumo Smash boost movementImmune stops Push past wall and deals 0 Edge burn (30 - (4-1) = 27)');

  // 4. Edge of the Dohyo KO ends Strike immediately with no dangling prompts
  const e4 = new Engine('ehonda', 'ryu', { silent: true, seed: 104 });
  const h4 = e4.P('p1'), r4 = e4.P('p2');
  e4.draw(h4, 5); e4.draw(r4, 5);
  h4.exceeded = true;
  h4.pos = 7; r4.pos = 8;
  h4.life = 30; r4.life = 5; // 4 dmg -> 1 Life, then Edge Push -2 -> KO (-1 <= 0)
  const hHead4 = pullCardToHand(h4, 'ehonda_sumo_headbutt');
  const rSweep4 = pullCardToHand(r4, 'sweep');
  let postKoPrompt = false;
  e4.runStrikeAuto({
    initiator: 'p1',
    attackerSel: e4.resolveStrikeCardSelection(h4, { type: 'hand', uid: hHead4.uid }),
    defenderSel: e4.resolveStrikeCardSelection(r4, { type: 'hand', uid: rSweep4.uid }),
    gaugePay: { p1: false, p2: false },
  }, (req: any) => {
    if (r4.life <= 0) postKoPrompt = true;
    return null;
  });
  assert.equal(e4.gameOver, true);
  assert.equal(e4.winner, 'p1');
  assert.equal(postKoPrompt, false, 'KO from Edge of the Dohyo emits zero post-KO prompts');
});

test('E. Honda Specials & Ultras: Hundred Hand Slap, Sumo Headbutt/Tachiai, Sumo Smash, Oicho Throw, Neko Damashi/Salt Throw, Killer Head Ram, Final Bout', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine } = evalExpr('({ Engine })');

  // 1. Hundred Hand Slap: Before spend {2} -> +2 POW, +2 Push (total Push 3), Advantage, Crit +1 POW & Ignore Armor
  const e1 = new Engine('ehonda', 'ryu', { silent: true, seed: 201 });
  const h1 = e1.P('p1'), r1 = e1.P('p2');
  e1.draw(h1, 6); e1.draw(r1, 5);
  h1.pos = 4; r1.pos = 5;
  h1.life = 30; r1.life = 30;
  h1.gauge.push(h1.deck.pop()); // 1G for Critical
  const hhs = pullCardToHand(h1, 'ehonda_hundred_hand_slap'); // R1-2, POW 3, SPD 5, ARM 1
  const spendCards = h1.hand.filter((c: any) => c.uid !== hhs.uid).slice(0, 2);
  const rFocus = pullCardToHand(r1, 'focus'); // ARM 2, SPD 1
  const hhsRes = e1.runStrikeAuto({
    initiator: 'p1',
    attackerSel: e1.resolveStrikeCardSelection(h1, { type: 'hand', uid: hhs.uid }),
    defenderSel: e1.resolveStrikeCardSelection(r1, { type: 'hand', uid: rFocus.uid }),
    gaugePay: { p1: true, p2: false }, // Crit!
  }, (req: any) => {
    if (req.type === 'optional_force_spend_pow') {
      assert.equal(req.pushPerForce, 1);
      return { uids: spendCards.map((c: any) => c.uid) };
    }
    return null;
  });
  // Base POW 3 + 2 Force + 1 Crit = 6 POW, Ignore Armor (focus ARM 2 ignored) -> 6 dmg (30 -> 24)
  assert.equal(r1.life, 24, 'Crit Hundred Hand Slap +2F ignores Focus 2 ARM and deals 6 dmg');
  assert.equal(hhsRes.nextActive, 'p1', 'Hundred Hand Slap Hit grants Advantage');

  // Check actual +3 Push distance against non-immune defender (Sweep, SPD 2)
  const e1b = new Engine('ehonda', 'ryu', { silent: true, seed: 202 });
  const h1b = e1b.P('p1'), r1b = e1b.P('p2');
  e1b.draw(h1b, 6); e1b.draw(r1b, 5);
  h1b.pos = 4; r1b.pos = 5;
  const hhsB = pullCardToHand(h1b, 'ehonda_hundred_hand_slap');
  const spendB = h1b.hand.filter((c: any) => c.uid !== hhsB.uid).slice(0, 2);
  const rSweepB = pullCardToHand(r1b, 'sweep');
  e1b.runStrikeAuto({
    initiator: 'p1',
    attackerSel: e1b.resolveStrikeCardSelection(h1b, { type: 'hand', uid: hhsB.uid }),
    defenderSel: e1b.resolveStrikeCardSelection(r1b, { type: 'hand', uid: rSweepB.uid }),
    gaugePay: { p1: false, p2: false },
  }, (req: any) => (req.type === 'optional_force_spend_pow' ? { uids: spendB.map((c: any) => c.uid) } : null));
  assert.equal(r1b.pos, 8, 'Hundred Hand Slap +2F pushes non-immune defender 1 + 2 = 3 spaces (5 -> 8)');

  // 2. Tachiai (Sumo Headbutt boost): Close 2, draw 1; may Strike ONLY if ending at Range 1
  const e2 = new Engine('ehonda', 'ryu', { silent: true, seed: 203 });
  const h2 = e2.P('p1'), r2 = e2.P('p2');
  e2.draw(h2, 5); e2.draw(r2, 5);
  h2.pos = 2; r2.pos = 5; // Dist 3 -> Close 2 ends at pos 4 (Range 1 -> triggers!)
  const tachiaiA = pullCardToHand(h2, 'ehonda_sumo_headbutt');
  const payA = h2.hand.find((c: any) => c.uid !== tachiaiA.uid);
  const resA = e2.playBoost(h2, r2, tachiaiA.uid, [payA.uid], {});
  assert.equal(h2.pos, 4);
  assert.equal(resA.mayTriggerStrike, true, 'Tachiai offers optional Strike when Close 2 ends at Range 1');

  const e2b = new Engine('ehonda', 'ryu', { silent: true, seed: 204 });
  const h2b = e2b.P('p1'), r2b = e2b.P('p2');
  e2b.draw(h2b, 5); e2b.draw(r2b, 5);
  h2b.pos = 1; r2b.pos = 6; // Dist 5 -> Close 2 ends at pos 3 (Range 3 -> NO Strike!)
  const tachiaiB = pullCardToHand(h2b, 'ehonda_sumo_headbutt');
  const payB = h2b.hand.find((c: any) => c.uid !== tachiaiB.uid);
  const resB = e2b.playBoost(h2b, r2b, tachiaiB.uid, [payB.uid], {});
  assert.equal(h2b.pos, 3);
  assert.equal(!!resB.mayTriggerStrike, false, 'Tachiai does NOT trigger Strike if not at Range 1 after Close 2');

  // 3. Sumo Smash: Advance 2 cross-up grants +2 POW (5 -> 7 POW)
  const e3 = new Engine('ehonda', 'ryu', { silent: true, seed: 205 });
  const h3 = e3.P('p1'), r3 = e3.P('p2');
  e3.draw(h3, 5); e3.draw(r3, 5);
  h3.pos = 4; r3.pos = 5;
  h3.life = 30; r3.life = 30;
  const smash = pullCardToHand(h3, 'ehonda_sumo_smash');
  const rSweep3 = pullCardToHand(r3, 'sweep'); // SPD 2 < 3
  e3.runStrikeAuto({
    initiator: 'p1',
    attackerSel: e3.resolveStrikeCardSelection(h3, { type: 'hand', uid: smash.uid }),
    defenderSel: e3.resolveStrikeCardSelection(r3, { type: 'hand', uid: rSweep3.uid }),
    gaugePay: { p1: false, p2: false },
  }, () => null);
  assert.equal(h3.pos, 7, 'Sumo Smash Advance 2 crossed over pos 5 to pos 7 (6->7)');
  assert.equal(r3.life, 24, 'Crossed-up Sumo Smash deals 4 + 2 = 6 dmg');
  assert.equal(r3.pos, 3, 'After cross-up, Hit: Push 2 pushes Ryu away toward left (5 -> 3)');

  // 4. Oicho Throw: Ignore Guard, Pull 1 cross-up then Push 2 onto corner -> +2 Edge of the Dohyo
  const e4 = new Engine('ehonda', 'ryu', { silent: true, seed: 206 });
  const h4 = e4.P('p1'), r4 = e4.P('p2');
  e4.draw(h4, 5); e4.draw(r4, 5);
  h4.pos = 1; r4.pos = 2; // Honda cornered on left! Pull 1 puts Ryu at pos 0, then Push 2 pushes past left wall -> +2 Edge!
  h4.life = 30; r4.life = 30;
  const oicho = pullCardToHand(h4, 'ehonda_oicho_throw'); // POW 5, SPD 4, Ignore GRD
  const rSweep4 = pullCardToHand(r4, 'sweep'); // ARM 0, GRD 6 (ignored by Oicho!)
  e4.runStrikeAuto({
    initiator: 'p1',
    attackerSel: e4.resolveStrikeCardSelection(h4, { type: 'hand', uid: oicho.uid }),
    defenderSel: e4.resolveStrikeCardSelection(r4, { type: 'hand', uid: rSweep4.uid }),
    gaugePay: { p1: false, p2: false },
  }, (req: any) => (req.type === 'grasp_move' ? { amount: 1 } : null));
  assert.equal(r4.pos, 0, 'Oicho Throw pulls Ryu onto pos 0 then pushes 2 against left edge -> lands at pos 0');
  assert.equal(r4.life, 23, `Oicho Throw 5 dmg (Ignore GRD) + 2 Edge of the Dohyo = 7 loss -> 23 (got ${r4.life})`);
  assert.equal(h4.life, 30, 'Ignore Guard stuns Sweep so Honda takes 0 retaliation damage');

  // 5. Neko Damashi: +1 ARM/+2 GRD ONLY vs printed max Range 4+, NOT vs Boost-extended Range 3->4; Salt Throw clears all continuous boosts
  const e5 = new Engine('ehonda', 'ryu', { silent: true, seed: 207 });
  const h5 = e5.P('p1'), r5 = e5.P('p2');
  e5.draw(h5, 5); e5.draw(r5, 5);
  h5.pos = 1; r5.pos = 5; // Dist 4
  h5.life = 30; r5.life = 30;
  const neko5 = pullCardToHand(h5, 'ehonda_neko_damashi'); // R1-2, ARM 1, GRD 3
  const hadoken5 = pullCardToHand(r5, 'hadoken_ryu'); // Printed Range [3, 6], POW 4, SPD 4
  const res5 = e5.runStrikeAuto({
    initiator: 'p1',
    attackerSel: e5.resolveStrikeCardSelection(h5, { type: 'hand', uid: neko5.uid }),
    defenderSel: e5.resolveStrikeCardSelection(r5, { type: 'hand', uid: hadoken5.uid }),
    gaugePay: { p1: false, p2: false },
  }, () => null);
  // Vs printed R[3,6]: Neko gets +1 ARM (1+1=2) & +2 GRD (3+2=5), so Hadoken 4 POW deals 2 dmg (30->28), doesn't stun, After: Close 1 (1->2)!
  assert.equal(h5.life, 28, 'Neko Damashi (1 base + 1 bonus = 2 ARM) reduces Hadoken 4 POW to 2 damage');
  assert.equal(h5.pos, 2, 'Neko Damashi After: Close 1 moves Honda 1 -> 2');
  assert.equal(res5.nextActive, 'p2', 'Neko Damashi no longer grants Advantage vs Range 4+ (turn passes to p2)');

  // Verify Boost-extended Range 3 normal (Sweep R[1,3] + Continuous +1 Max Range boost!) does NOT trigger Neko bonus
  const e5b = new Engine('ehonda', 'ryu', { silent: true, seed: 208 });
  const h5b = e5b.P('p1'), r5b = e5b.P('p2');
  e5b.draw(h5b, 5); e5b.draw(r5b, 5);
  const ryuRangeBoost = pullCardToHand(r5b, 'sweep');
  const fakeBoostCard = { ...ryuRangeBoost, key: 'test_range_boost', name: 'Test Range +1', boost: { force: 0, continuous: true, rangeMaxBonus: 1 } };
  r5b.boostsInPlay.push({ card: fakeBoostCard, turnsUntilExpire: null });
  h5b.pos = 1; r5b.pos = 5; // Dist 4
  h5b.life = 30; r5b.life = 30;
  const neko5b = pullCardToHand(h5b, 'ehonda_neko_damashi');
  const sweep5b = pullCardToHand(r5b, 'sweep'); // Printed [1,3], POW 6, SPD 2 (NO Ignore Armor!)
  const res5b = e5b.runStrikeAuto({
    initiator: 'p1',
    attackerSel: e5b.resolveStrikeCardSelection(h5b, { type: 'hand', uid: neko5b.uid }),
    defenderSel: e5b.resolveStrikeCardSelection(r5b, { type: 'hand', uid: sweep5b.uid }),
    gaugePay: { p1: false, p2: false },
  }, () => null);
  // Printed max range is 3 (< 4), so Neko only has base ARM 2 -> Sweep 6 POW deals 4 dmg (30->26) instead of 2 dmg, and does NOT gain After Advantage!
  assert.equal(h5b.life, 25, 'Neko Damashi bonus ignores Boost-extended Range 3->4 and takes 6-1=5 dmg');
  assert.equal(res5b.nextActive, 'p2', 'Neko Damashi vs Boost-extended R3->4 does not gain Advantage (turn passes to p2)');

  // Salt Throw (Neko Damashi boost): Discards ALL Continuous Boosts on BOTH sides, advances up to 2, draws 1
  const e5c = new Engine('ehonda', 'ryu', { silent: true, seed: 209 });
  const h5c = e5c.P('p1'), r5c = e5c.P('p2');
  e5c.draw(h5c, 5); e5c.draw(r5c, 5);
  const hhsOwnBoost = pullCardToHand(h5c, 'ehonda_hundred_hand_slap');
  e5c.playBoost(h5c, r5c, hhsOwnBoost.uid, [], {});
  const oppSpikeBoost = pullCardToHand(r5c, 'spike');
  e5c.playBoost(r5c, h5c, oppSpikeBoost.uid, [], {});
  assert.equal(h5c.boostsInPlay.length, 1);
  assert.equal(r5c.boostsInPlay.length, 1);
  const saltThrow = pullCardToHand(h5c, 'ehonda_neko_damashi');
  const paySalt = h5c.hand.find((c: any) => c.uid !== saltThrow.uid);
  h5c.pos = 2; r5c.pos = 6;
  const handBefore = h5c.hand.length;
  e5c.playBoost(h5c, r5c, saltThrow.uid, [paySalt.uid], { advanceSteps: 2 });
  assert.equal(h5c.boostsInPlay.length, 0, 'Salt Throw clears Honda own continuous boosts too');
  assert.equal(r5c.boostsInPlay.length, 0, 'Salt Throw clears opponent continuous boosts');
  assert.equal(h5c.pos, 4, 'Salt Throw advances 2');
  assert.equal(h5c.hand.length, handBefore - 2 + 1, 'Salt Throw draws 1 after resolving');

  // 6. Yokozuna's Pride (Ultimate Killer Head Ram boost): +1 POW, +1 ARM, attacks are Critical for FREE (0 Gauge spent)
  const e6 = new Engine('ehonda', 'ryu', { silent: true, seed: 210 });
  const h6 = e6.P('p1'), r6 = e6.P('p2');
  e6.draw(h6, 6); e6.draw(r6, 5);
  const yokozuna = pullCardToHand(h6, 'ehonda_ultimate_killer_head_ram');
  const payYoko = h6.hand.find((c: any) => c.uid !== yokozuna.uid);
  e6.playBoost(h6, r6, yokozuna.uid, [payYoko.uid], {});
  assert.equal(h6.gauge.length, 0, 'Honda has 0 Gauge');
  h6.pos = 4; r6.pos = 5;
  h6.life = 30; r6.life = 30;
  const oicho6 = pullCardToHand(h6, 'ehonda_oicho_throw'); // POW 5, SPD 4; Crit is +1 SPD (5), +2 POW (+1 Yokozuna = 8 POW!)
  const rCross6 = pullCardToHand(r6, 'cross'); // SPD 6? Wait Cross is SPD 6 so let's use Sweep (SPD 2) or Grasp (SPD 7? no Grasp SPD 7; Dive SPD 4 -> loses SPD 4 vs 5!)
  const rDive6 = pullCardToHand(r6, 'dive'); // SPD 4, GRD 2
  e6.runStrikeAuto({
    initiator: 'p1',
    attackerSel: e6.resolveStrikeCardSelection(h6, { type: 'hand', uid: oicho6.uid }),
    defenderSel: e6.resolveStrikeCardSelection(r6, { type: 'hand', uid: rDive6.uid }),
    gaugePay: { p1: false, p2: false }, // gaugePay false, yet Yokozuna makes it Critical for free!
  }, () => null);
  assert.equal(r6.life, 22, 'Yokozuna forces free Critical on Oicho Throw (5 + 1 Boost + 2 Crit = 8 POW -> 22 Life)');
  assert.equal(h6.life, 30, 'Critical +1 SPD beats Dive SPD 4 -> 5 and stuns Dive (Ignore GRD)');

  // 7. Bathhouse Hospitality (The Final Bout boost): spend 0..1 Force, adds top card of discard to Gauge + heals 1 Life per Force
  const e7 = new Engine('ehonda', 'ryu', { silent: true, seed: 211 });
  const h7 = e7.P('p1'), r7 = e7.P('p2');
  e7.draw(h7, 6); e7.draw(r7, 5);
  h7.discard.push(h7.deck.pop(), h7.deck.pop()); // 2 cards in discard
  h7.life = 22;
  const bathhouse = pullCardToHand(h7, 'ehonda_the_final_bout');
  const spend7 = h7.hand.filter((c: any) => c.uid !== bathhouse.uid && c.type !== 'ultra').slice(0, 1);
  e7.playBoost(h7, r7, bathhouse.uid, [], { bonusForceUids: spend7.map((c: any) => c.uid) });
  assert.equal(h7.gauge.length, 1, 'Bathhouse Hospitality moves 1 top discard card to Gauge');
  assert.equal(h7.life, 23, 'Bathhouse Hospitality heals 1 Life per Force spent (22 -> 23)');
  assert.equal(h7.discard.length, 3, '1 pre-existing discard card moved to Gauge, while 1 remaining + 1 paid Force card + 1 Boost remain in discard = 3');

  // Verify 0-Force spend works cleanly too
  const bathhouseZero = pullCardToHand(h7, 'ehonda_the_final_bout');
  const lifeBeforeZero = h7.life;
  const gaugeBeforeZero = h7.gauge.length;
  e7.playBoost(h7, r7, bathhouseZero.uid, [], {});
  assert.equal(h7.life, lifeBeforeZero);
  assert.equal(h7.gauge.length, gaugeBeforeZero);

  // Verify Bathhouse Hospitality CANNOT pop newly-paid Force/Gauge cards straight back into Gauge
  const e8 = new Engine('ehonda', 'ryu', { silent: true, seed: 212 });
  const h8 = e8.P('p1'), r8 = e8.P('p2');
  e8.draw(h8, 6); e8.draw(r8, 5);
  h8.discard = []; // Empty discard BEFORE playing Bathhouse Hospitality
  h8.life = 20;
  const bathEmpty = pullCardToHand(h8, 'ehonda_the_final_bout');
  const paidCards = h8.hand.filter((c: any) => c.uid !== bathEmpty.uid && c.type !== 'ultra').slice(0, 1);
  assert.equal(paidCards.length, 1, 'Need one 1-Force card to pay 1 Force');
  e8.playBoost(h8, r8, bathEmpty.uid, [], { bonusForceUids: paidCards.map((c: any) => c.uid) });
  assert.equal(h8.life, 21, 'Still heals 1 Life for 1 Force spent even with empty prior discard');
  assert.equal(h8.gauge.length, 0, 'Cannot pop newly-paid Force card straight back into Gauge when prior discard was empty');
  assert.equal(h8.discard.length, 2, '1 paid Force card + 1 Boost stay in discard');

  // Verify 1 pre-existing discard card + 1-Force payment only moves the 1 pre-existing card (and does not recycle the paid card)
  const e9 = new Engine('ehonda', 'ryu', { silent: true, seed: 213 });
  const h9 = e9.P('p1'), r9 = e9.P('p2');
  e9.draw(h9, 6); e9.draw(r9, 5);
  const preDiscardCard = h9.deck.pop();
  h9.discard = [preDiscardCard];
  h9.life = 20;
  const bathOne = pullCardToHand(h9, 'ehonda_the_final_bout');
  const paidCard = h9.hand.find((c: any) => c.uid !== bathOne.uid && c.type !== 'ultra');
  assert.ok(paidCard, 'Need a 1-Force card in hand');
  e9.playBoost(h9, r9, bathOne.uid, [], { bonusForceUids: [paidCard.uid] });
  assert.equal(h9.life, 21, 'Heals 1 Life for 1-Force spent');
  assert.equal(h9.gauge.length, 1, 'Only 1 pre-existing discard card moves to Gauge');
  assert.equal(h9.gauge[0].uid, preDiscardCard.uid, 'Pre-existing discard card moved to Gauge, not paid card');
  assert.ok(h9.discard.some((c: any) => c.uid === paidCard.uid), 'Paid card remains in discard');
});

test('E. Honda Strike Preview, Layer 1/2/3 Modern Planner, Classic AI, and full headless AI matches', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine, CHARACTERS, NORMALS, GG_NORMALS, SimulateStrikePreview, chooseOptionalBoostForceSpend, scoreBoostCardContextual } = evalExpr(
    '({ Engine, CHARACTERS, NORMALS, GG_NORMALS, SimulateStrikePreview, chooseOptionalBoostForceSpend, scoreBoostCardContextual })',
  );
  const globals = { Engine, CHARACTERS, NORMALS, GG_NORMALS };

  // 1. Strike Preview: Edge of the Dohyo shows wall-burn lethality without marking breaksVisibleGuard false positive
  const ep = new Engine('ehonda', 'ryu', { silent: true, seed: 301 });
  const h = ep.P('p1'), r = ep.P('p2');
  ep.draw(h, 6); ep.draw(r, 5);
  h.pos = 7; r.pos = 8;
  // Give Ryu visible continuous Spike boost (+1 ARM, +3 GRD): Headbutt (4 POW) deals 3 dmg <= 3 GRD, + 2 Edge = 5 lethal!
  const ryuSpikeBoost = pullCardToHand(r, 'spike');
  ep.playBoost(r, h, ryuSpikeBoost.uid, [], {});
  h.life = 30; r.life = 5;
  const hHead = pullCardToHand(h, 'ehonda_sumo_headbutt');
  const hhsCard = pullCardToHand(h, 'ehonda_hundred_hand_slap');
  const oichoCard = pullCardToHand(h, 'ehonda_oicho_throw');

  const prevWall = SimulateStrikePreview.run(ep.getInformationSet('p1'), hHead, {
    isInitiator: true,
  });
  assert.equal(prevWall.projectedDamage, 3, 'Attack damage stays 3 (non-stun Edge burn does not inflate attack damage)');
  assert.equal(prevWall.breaksVisibleGuard, false, '3 damage <= 3 visible GRD does not break visible guard even with Edge burn');
  assert.equal(prevWall.oppLifeAfter, 0, 'oppLifeAfter accounts for +2 Edge of the Dohyo burn -> 0 (lethal!)');
  assert.equal(prevWall.isPublicStateLethal, true);

  // Hundred Hand Slap optional Force branch shows +2 POW & +2 Push
  const prevHhs = SimulateStrikePreview.run(ep.getInformationSet('p1'), hhsCard, {
    isInitiator: true,
  });
  const spendBranch = (prevHhs.optionalBranches || []).find((b: any) => b.id === 'optionalForceSpendForPow');
  assert.ok(spendBranch, 'Hundred Hand Slap preview exposes optionalForceSpendForPow branch');
  assert.match(spendBranch.label, /\+2 Push/i, 'Branch label includes +2 Push');

  // Oicho Throw preview includes Pull + then Push 2 in effectsSummary
  const prevOicho = SimulateStrikePreview.run(ep.getInformationSet('p1'), oichoCard, {
    isInitiator: true,
  });
  assert.ok(
    (prevOicho.effectsSummary || []).some((s: string) => /Pull CPU 0–1, then Push 2/i.test(s)),
    'Oicho Throw preview exposes Pull CPU 0–1, then Push 2 in effectsSummary',
  );

  // 2. Classic AI helpers: Bathhouse Hospitality Force spend & Salt Throw contextual boost scoring
  h.discard.push(h.deck.pop(), h.deck.pop());
  h.life = 16;
  const bathhouse = pullCardToHand(h, 'ehonda_the_final_bout');
  const chosenSpend = chooseOptionalBoostForceSpend({
    player: h,
    oppPublic: ep.getInformationSet('p1').opponent,
    card: bathhouse,
    baseForceUids: [],
  });
  assert.ok(chosenSpend.length > 0 && chosenSpend.length <= 2, 'Classic AI spends Force on Bathhouse Hospitality when discard cards & Life value exist');

  const saltThrow = pullCardToHand(h, 'ehonda_neko_damashi');
  const oppFocusB = pullCardToHand(r, 'focus');
  const saltVs2Boosts = scoreBoostCardContextual(saltThrow, {
    hand: h.hand, dist: 3, oppBoostsInPlay: [oppFocusB.key, oppFocusB.key], boostMods: {}, myCharacterKey: 'ehonda', myExceeded: false,
  });
  const saltVsNone = scoreBoostCardContextual(saltThrow, {
    hand: h.hand, dist: 3, oppBoostsInPlay: [], boostMods: {}, myCharacterKey: 'ehonda', myExceeded: false,
  });
  assert.ok(saltVs2Boosts > saltVsNone + 2.0, 'Classic AI scores Salt Throw substantially higher when opponent has continuous boosts in play');

  // 3. Modern Planner Layer 1 / Layer 2 / Layer 3 integration
  const hInfo = ep.getInformationSet('p1');
  const belief = buildOpponentBeliefForTier(hInfo, globals, 'bayesian');
  assert.equal(belief.belief.handSize, r.hand.length);

  // Layer 2 Yield Policy: E. Honda uses +2 Force on Hundred Hand Slap or +1 on Ozeki when pushing past wall scores Edge burn
  const l2Strike = solveStrike(hInfo, globals, { tier: 'warrior', seed: 302, actorInitiates: true });
  assert.ok(l2Strike.actions.length >= 1, 'Layer 2 Strike Solver enumerates legal actions for E. Honda');

  // Layer 3 Neutral Macro: from Range 3 with Sumo Headbutt (Tachiai) in hand, enumerates boost:ehonda_sumo_headbutt+strike
  const em = new Engine('ehonda', 'ryu', { silent: true, seed: 303 });
  const hm = em.P('p1'), rm = em.P('p2');
  em.draw(hm, 6); em.draw(rm, 5);
  hm.pos = 2; rm.pos = 5; // Dist 3 -> Tachiai Close 2 reaches Dist 1 -> Strike!
  const tachCard = pullCardToHand(hm, 'ehonda_sumo_headbutt');
  const macros = enumerateCanonicalNeutralMacros(em, 'p1', globals);
  assert.ok(
    macros.some((m: any) => m.actionId === `boost:${tachCard.key}+strike` && m.payload && m.payload.followUpStrike === true),
    `Layer 3 ForcePruner enumerates boost:ehonda_sumo_headbutt+strike macro from Range 3 (got: ${macros.map((m: any) => m.actionId).join(', ')})`,
  );

  // Bathhouse Hospitality canonical boost choice populates bonusForceUids when discard & hand afford it
  hm.discard.push(hm.deck.pop(), hm.deck.pop());
  hm.life = 18;
  const bathCard = pullCardToHand(hm, 'ehonda_the_final_bout');
  const bathChoice = buildCanonicalBoostChoice(em, hm, rm, bathCard, [], globals);
  assert.ok(Array.isArray(bathChoice.bonusForceUids) && bathChoice.bonusForceUids.length >= 1, 'Modern Planner populates bonusForceUids for Bathhouse Hospitality');

  const plan = planNeutralTurn(em.getInformationSet('p1'), globals, { tier: 'warrior', seed: 304, rollouts: 12 });
  assert.ok(plan.chosenAction && plan.chosenAction.type, 'E. Honda planNeutralTurn produces a valid action');

  // 4. Full headless AI match stability (zero illegal fallbacks)
  for (const [f1, f2, seed] of [
    ['ehonda', 'ryu', 401],
    ['ryu', 'ehonda', 402],
  ] as const) {
    const res = Engine.runHeadlessMatch(f1, f2, { seed, maxTurns: 140 });
    assert.equal(res.illegalFallbacks || 0, 0, `${f1} vs ${f2} completed with 0 illegal fallbacks`);
    assert.ok(res.turns > 0, `${f1} vs ${f2} played > 0 turns`);
  }

  // 5. Audit regressions: schema hygiene, Gauge Force preview on Hundred Hand Slap, yield-policy UIDs, and antisymmetric corner-pin eval
  assert.match(CHARACTERS.ehonda.innateText, /^Innate — /);
  assert.match(CHARACTERS.ehonda.exceedText, /^Exceeded — /);
  assert.equal(/Edge of the Dohyo|Ozeki of the Bathhouse/i.test(CHARACTERS.ehonda.innateText + CHARACTERS.ehonda.exceedText), false, 'E. Honda innateText/exceedText omit flavor names');
  const finalBoutCard = CHARACTERS.ehonda.specials.find((c: any) => c.key === 'ehonda_the_final_bout');
  assert.equal(finalBoutCard.boost.optionalForceSpend.healPerForce, 1, 'Bathhouse Hospitality declares healPerForce');
  assert.equal(finalBoutCard.boost.optionalForceSpend.discardToGaugePerForce, 1, 'Bathhouse Hospitality declares discardToGaugePerForce');

  // Strike Preview: Hundred Hand Slap optional Force branch affordable via Gauge when hand only holds the Strike card
  const eg = new Engine('ehonda', 'ryu', { silent: true, seed: 405 });
  const hg = eg.P('p1'), rg = eg.P('p2');
  eg.draw(rg, 5);
  const onlyHhs = pullCardToHand(hg, 'ehonda_hundred_hand_slap');
  hg.hand = [onlyHhs];
  hg.gauge.push(hg.deck.pop(), hg.deck.pop()); // 2 Gauge Force
  hg.pos = 4; rg.pos = 5;
  const hhsGaugePrev = SimulateStrikePreview.run(eg.getInformationSet('p1'), onlyHhs, { isInitiator: true });
  const hhsGaugeBranch = (hhsGaugePrev.optionalBranches || []).find((b: any) => b.id === 'optionalForceSpendForPow');
  assert.ok(hhsGaugeBranch, 'Hundred Hand Slap optional Force branch is affordable when paid from Gauge');

  // Layer 2 yield-policy: optional_force_spend_pow returns { uids, amount } and avoids burning Gauge when hand suffices
  const ey = new Engine('ehonda', 'ryu', { silent: true, seed: 406 });
  const hy = ey.P('p1'), ry = ey.P('p2');
  ey.draw(hy, 5); ey.draw(ry, 5);
  hy.pos = 1; ry.pos = 7; // Out-of-range normals in hand are cheap Force vs protected Exceed-threshold Gauge
  for (let i = 0; i < 2; i++) {
    const idx = hy.deck.findIndex((c: any) => c.type !== 'ultra');
    hy.gauge.push(hy.deck.splice(idx, 1)[0]);
  }
  const yieldRes = resolveStrikeYield(
    ey,
    {
      type: 'optional_force_spend_pow',
      playerId: 'p1',
      max: 2,
      minSpend: 2,
      currentPow: 4,
      powPerForce: 1,
      defenderArm: 0,
      defenderGrd: 5,
      defenderLife: 6,
      defenderStunImmune: false,
      isFirstActivation: true,
    },
    CHARACTERS,
  ) as { uids: string[]; amount: number };
  assert.equal(yieldRes.amount, 2, 'Yield policy spends exact 2 Force for lethal');
  assert.ok(Array.isArray(yieldRes.uids) && yieldRes.uids.length >= 1, 'Yield policy returns concrete payment UIDs');
  const gaugeUids = new Set(hy.gauge.map((c: any) => c.uid));
  assert.ok(yieldRes.uids.every((uid) => !gaugeUids.has(uid)), 'Yield policy preserves protected Exceed-threshold Gauge when hand can pay Force');

  // Evaluator antisymmetry: E. Honda corner-pin edgePushLifeLoss penalty is strictly antisymmetric
  const es = new Engine('ehonda', 'ryu', { silent: true, seed: 407 });
  const hs = es.P('p1'), rs = es.P('p2');
  es.draw(hs, 5); es.draw(rs, 5);
  hs.pos = 7; rs.pos = 8; // Ryu pinned at edge vs E. Honda
  const p1Eval = evaluatePostStrikeState(es, 'p1', CHARACTERS);
  const p2Eval = evaluatePostStrikeState(es, 'p2', CHARACTERS);
  assert.ok(Math.abs(p1Eval + p2Eval) < 1e-9, `evaluatePostStrikeState must be strictly antisymmetric (${p1Eval} vs ${p2Eval})`);
  hs.pos = 3; rs.pos = 4; // Center arena (no corner pin)
  const p1Center = evaluatePostStrikeState(es, 'p1', CHARACTERS);
  assert.ok(p1Eval > p1Center, 'Pinning opponent on the arena edge as E. Honda evaluates higher than center spacing');

  // Layer 3 Edge of the Dohyo awareness: corner equity vs E. Honda is significantly lower than vs Ryu
  hs.pos = 4; rs.pos = 8;
  const eqVsHondaCorner = evaluateSinglePlayerNeutralEquity(es, rs, hs, CHARACTERS);
  const eRyu = new Engine('ryu', 'ryu', { silent: true, seed: 408 });
  eRyu.draw(eRyu.P('p1'), 5); eRyu.draw(eRyu.P('p2'), 5);
  eRyu.P('p1').pos = 4; eRyu.P('p2').pos = 8;
  const eqVsRyuCorner = evaluateSinglePlayerNeutralEquity(eRyu, eRyu.P('p2'), eRyu.P('p1'), CHARACTERS);
  assert.ok(eqVsHondaCorner < eqVsRyuCorner - 1.0, `Layer 3 corner equity vs E. Honda (${eqVsHondaCorner.toFixed(2)}) < vs Ryu (${eqVsRyuCorner.toFixed(2)})`);
});
