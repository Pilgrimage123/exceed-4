import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { resolveStrikeYield } from '../src/ai/layer2/yield-policy.ts';
import { scoreNeutralActionQuick, evaluateSinglePlayerNeutralEquity } from '../src/ai/layer3/neutral-evaluator.ts';
import { canCardReachAtDist, getBoostEffectSummary, scoreContinuousBoostCard } from '../src/ai/calibration/features.ts';
import { estimateQuickBoostValue } from '../src/ai/layer3/force-pruner.ts';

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
    console, Math, Object, Array, Map, Set, Number, String, Boolean, RegExp, Date, Error,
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

test('Blanka and Dhalsim kits are registered in CHARACTERS with 30-card decks, portraits, pop-outs, and ratings', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const keys = Object.keys(CHARACTERS);
    const bDeck = buildDeck('blanka', Engine.createRng(1));
    const dDeck = buildDeck('dhalsim', Engine.createRng(2));
    const bStats = FighterPreview.computeFighterStats('blanka');
    const dStats = FighterPreview.computeFighterStats('dhalsim');
    return {
      total: keys.length,
      hasBlanka: !!CHARACTERS.blanka,
      hasDhalsim: !!CHARACTERS.dhalsim,
      bDeckLen: bDeck.length,
      dDeckLen: dDeck.length,
      bPhoto: !!FIGHTER_PHOTOS.blanka,
      dPhoto: !!FIGHTER_PHOTOS.dhalsim,
      bPopout: !!(FIGHTER_POPOUTS.blanka && FIGHTER_POPOUTS.blanka.base && FIGHTER_POPOUTS.blanka.overhang),
      dPopout: !!(FIGHTER_POPOUTS.dhalsim && FIGHTER_POPOUTS.dhalsim.base && FIGHTER_POPOUTS.dhalsim.overhang),
      bRankC: bStats.complexity.rank,
      bRankD: bStats.difficulty.rank,
      dRankC: dStats.complexity.rank,
      dRankD: dStats.difficulty.rank,
    };
  })()`);

  assert.ok(res.total > 0);
  assert.equal(res.hasBlanka, true);
  assert.equal(res.hasDhalsim, true);
  assert.equal(res.bDeckLen, 30);
  assert.equal(res.dDeckLen, 30);
  assert.equal(res.bPhoto, true);
  assert.equal(res.dPhoto, true);
  assert.equal(res.bPopout, true);
  assert.equal(res.dPopout, true);
  assert.equal(res.bRankC, 22);
  assert.equal(res.bRankD, 21);
  assert.equal(res.dRankC, 14);
  assert.equal(res.dRankD, 12);
});

test('Blanka Innate (Surprise Hop) and Exceed (Lightning Beast) pass-through, life loss, and Range-1 counter-shock', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine, CHARACTERS } = evalExpr('({ Engine, CHARACTERS })');
  const e = new Engine('blanka', 'ryu', { silent: true, seed: 101 });
  const p1 = e.P('p1'), p2 = e.P('p2');
  e.draw(p1, 5);
  e.draw(p2, 5);

  // Surprise Hop: Advance 2 across opponent triggers Strike
  p1.pos = 2; p2.pos = 3;
  const hopCross = CHARACTERS.blanka.action.resolve(e, p1, p2, 2);
  assert.equal(p1.pos, 5, 'Advance 2 from sp 2 past sp 3 lands on sp 5');
  assert.equal(hopCross.triggersStrike, true, 'Passing through opponent via Surprise Hop triggers Strike');

  // Surprise Hop without crossing does NOT trigger Strike
  p1.pos = 1; p2.pos = 5;
  const hopNoCross = CHARACTERS.blanka.action.resolve(e, p1, p2, 2);
  assert.equal(p1.pos, 3);
  assert.equal(!!hopNoCross.triggersStrike, false);

  // Exceed (Lightning Beast): Surprise Hop disabled, pass-through costs 1 Force (no +1 surcharge), drains 1 Life, and offers Strike
  p1.exceeded = true;
  assert.equal(e.getLegalNeutralActions('p1').some((a: any) => a.type === 'action'), false, 'Surprise Hop unavailable while Exceeded');

  p1.pos = 3; p2.pos = 4;
  const sim = e.simulateAdvance(p1.pos, p2.pos, 1, p1);
  assert.equal(sim.pos, 5);
  assert.equal(sim.force, 1, 'Lightning Beast removes +1 pass-through Force tax');

  const lifeBeforeCross = p2.life;
  e.advanceSelfPaid(p1, p2, 1);
  assert.equal(p1.pos, 5);
  assert.equal(p1._lastPaidMoveCrossed, true);
  assert.equal(p2.life, lifeBeforeCross - 1, 'Lightning Beast deals 1 Life loss when passing through opponent');

  // Lightning Beast Range-1 retaliation: when opponent hits Exceeded Blanka at Range 1, opponent loses 1 Life
  p1.pos = 4; p2.pos = 5;
  p1.life = 30; p2.life = 30;
  const blankaSweep = pullCardToHand(p1, 'sweep'); // SPD 2, Range 1-3, GRD 6 (slow, gets hit first)
  const ryuCross = pullCardToHand(p2, 'cross');    // SPD 6, Range 1-2, POW 3 (hits Blanka at Range 1)
  e.runStrikeAuto({
    initiator: 'p2',
    attackerSel: { card: ryuCross, fromWildSwing: false, criticalPaid: false },
    defenderSel: { card: blankaSweep, fromWildSwing: false, criticalPaid: false },
    gaugePay: { p1: false, p2: false },
  }, () => null);
  assert.ok(p2.life <= 29, `Expected Ryu to lose at least 1 Life from Lightning Beast retaliation (life=${p2.life})`);
});

test('Blanka specials & ultras: Rolling Attack, Electric Thunder, Vertical Roll, Wild Fang, Amazon River Run, Ground Shave Rolling, Shout of Earth', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine } = evalExpr('({ Engine })');

  // 1. Wild Fang: Ignore Guard + Before spend 2 Force for +4 POW (3+4=7) + Hit Retreat 2, Pull 1
  {
    const e = new Engine('blanka', 'ryu', { silent: true, seed: 201 });
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.pos = 4; p2.pos = 5;
    const wf = pullCardToHand(p1, 'blanka_wild_fang');
    const sweep = pullCardToHand(p2, 'sweep'); // SPD 2, GRD 6
    e.runStrikeAuto({
      initiator: 'p1',
      attackerSel: { card: wf, fromWildSwing: false, criticalPaid: false },
      defenderSel: { card: sweep, fromWildSwing: false, criticalPaid: false },
      gaugePay: { p1: false, p2: false },
    }, (req: any) => (req.type === 'optional_force_spend_pow' ? 2 : null));
    assert.equal(p2.life, 23, 'Wild Fang 3 base + 4 from 2 Force = 7 damage');
    assert.equal(p1.pos, 2, 'Wild Fang retreats 2 from sp 4 to sp 2');
    assert.equal(p2.pos, 4, 'Wild Fang pulls 1 from sp 5 to sp 4');
  }

  // 2. Amazon River Run vs Min Range 2+ attack: +2 SPD / +2 GRD, Critical grants immunity to Min Range 2+
  {
    const e = new Engine('blanka', 'dhalsim', { silent: true, seed: 202 });
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.gauge.push(p1.deck.pop());
    p1.pos = 2; p2.pos = 5; // Dist 3 -> Close 2 lands at sp 4 (Dist 1)
    const arr = pullCardToHand(p1, 'blanka_amazon_river_run'); // SPD 3 (+2=5), GRD 4 (+2=6), Crit +1 POW & immune Min Range 2+
    const yFire = pullCardToHand(p2, 'dhalsim_yoga_fire');     // Range 2-5 (Min Range 2 >= 2), SPD 5
    assert.equal(yFire.spd, 5, 'Yoga Fire has Speed 5');
    e.runStrikeAuto({
      initiator: 'p1',
      attackerSel: { card: arr, fromWildSwing: false, criticalPaid: true },
      defenderSel: { card: yFire, fromWildSwing: false, criticalPaid: false },
      gaugePay: { p1: true, p2: false },
    }, () => null);
    assert.equal(p2.life, 25, 'Amazon River Run Critical deals 5 damage (4+1)');
    assert.equal(p1.life, 30, 'Blanka takes 0 damage');
  }

  // 3. Ground Shave Rolling: Before Advance up to 3 cross-up -> +2 POW (5+2=7) and Ignore Guard
  {
    const e = new Engine('blanka', 'ryu', { silent: true, seed: 203 });
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.gauge.push(p1.deck.pop(), p1.deck.pop());
    p1.pos = 3; p2.pos = 4; // Advance 2 past p2 lands on sp 6 (Dist 2, in range 1-2!)
    const gsr = pullCardToHand(p1, 'blanka_ground_shave_rolling');
    const sweep = pullCardToHand(p2, 'sweep'); // SPD 2, GRD 6
    e.runStrikeAuto({
      initiator: 'p1',
      attackerSel: { card: gsr, fromWildSwing: false, criticalPaid: false },
      defenderSel: { card: sweep, fromWildSwing: false, criticalPaid: false },
      gaugePay: { p1: true, p2: false },
    }, (req: any) => (req.type === 'self_move' ? 6 : null));
    assert.equal(p2.life, 23, 'Ground Shave Rolling deals 7 damage after cross-up (stunning through GRD 6 via Ignore Guard)');
    assert.equal(p1.life, 30, 'Ryu is stunned because Ground Shave Rolling ignores Guard');
  }

  // 4. Shout of Earth: Range 1 grants +2 POW (6+2=8), Ignore Armor, Stun Immunity
  {
    const e = new Engine('blanka', 'ryu', { silent: true, seed: 204 });
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.gauge.push(p1.deck.pop(), p1.deck.pop(), p1.deck.pop());
    p1.pos = 4; p2.pos = 5;
    const soe = pullCardToHand(p1, 'blanka_shout_of_earth');
    const focus = pullCardToHand(p2, 'focus'); // ARM 2, SPD 1, movementImmune: true
    e.runStrikeAuto({
      initiator: 'p1',
      attackerSel: { card: soe, fromWildSwing: false, criticalPaid: false },
      defenderSel: { card: focus, fromWildSwing: false, criticalPaid: false },
      gaugePay: { p1: true, p2: false },
    }, (req: any) => (req.type === 'grasp_move' ? { direction: 'retreat', amount: 2 } : null));
    assert.equal(p2.life, 21, 'Shout of Earth at Range 1 deals 9 damage (7+2) ignoring Focus Armor');
    assert.equal(p2.pos, 5, 'Focus movement immunity prevents Shout of Earth Push 2');
  }

  // 5. Overcharge boost: +1 POW and at end of Strike deals 2 Life loss at Range 1-2
  {
    const e = new Engine('blanka', 'ryu', { silent: true, seed: 205 });
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.pos = 4; p2.pos = 5;
    const wf = pullCardToHand(p1, 'blanka_wild_fang');
    const payCard = p1.hand.find((c: any) => c.uid !== wf.uid);
    const boostRes = e.playBoost(p1, p2, wf.uid, [payCard.uid], {});
    assert.equal(boostRes.ok, true);
    const assault = pullCardToHand(p1, 'assault'); // POW 4 (+1 Overcharge = 5), SPD 5
    const block = pullCardToHand(p2, 'block');     // SPD 0, ARM 2
    e.runStrikeAuto({
      initiator: 'p1',
      attackerSel: { card: assault, fromWildSwing: false, criticalPaid: false },
      defenderSel: { card: block, fromWildSwing: false, criticalPaid: false },
      gaugePay: { p1: false, p2: false },
    }, () => ({ uids: [] }));
    // Assault deals 5 - 2 ARM = 3 dmg, then Overcharge end-of-strike drains 2 Life => 30 - 5 = 25
    assert.equal(p2.life, 25, 'Overcharge deals +1 POW and 2 end-of-strike Life loss at Range 1~2');
  }
});

test('Dhalsim Innate (Mysteries of Yoga), Exceed (Yoga Enlightenment), Deck Arrange, Yoga Blast, Yoga Teleport, Yoga Catastrophe', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine } = evalExpr('({ Engine })');

  // 1. Mysteries of Yoga: Normals gain +1~1 Range (Range 1 blind spot; Grasp becomes 2~2)
  {
    const e = new Engine('dhalsim', 'ryu', { silent: true, seed: 301 });
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.pos = 4; p2.pos = 5; // Dist 1 -> Grasp (printed 1~1, effective 2~2) must MISS!
    const grasp = pullCardToHand(p1, 'grasp');
    const block = pullCardToHand(p2, 'block');
    e.runStrikeAuto({
      initiator: 'p1',
      attackerSel: { card: grasp, fromWildSwing: false, criticalPaid: false },
      defenderSel: { card: block, fromWildSwing: false, criticalPaid: false },
      gaugePay: { p1: false, p2: false },
    }, () => ({ uids: [] }));
    assert.equal(p2.life, 30, 'Dhalsim Grasp misses at Range 1 due to +1~1 Range shift');

    // At Dist 2, Dhalsim Grasp hits!
    p1.pos = 3; p2.pos = 5;
    const grasp2 = pullCardToHand(p1, 'grasp');
    const block2 = pullCardToHand(p2, 'block');
    e.runStrikeAuto({
      initiator: 'p1',
      attackerSel: { card: grasp2, fromWildSwing: false, criticalPaid: false },
      defenderSel: { card: block2, fromWildSwing: false, criticalPaid: false },
      gaugePay: { p1: false, p2: false },
    }, (req: any) => (req.type === 'grasp_move' ? { direction: 'retreat', amount: 1 } : { uids: [] }));
    assert.equal(p2.life, 29, 'Dhalsim Grasp hits at Range 2 (3 POW - 2 ARM = 1 dmg)');
  }

  // 2. Yoga Enlightenment (Exceed): Attacks are automatically Critical at Range 3+ without spending Gauge
  {
    const e = new Engine('dhalsim', 'ryu', { silent: true, seed: 302 });
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.exceeded = true;
    p1.pos = 1; p2.pos = 4; // Dist 3 -> Free Critical!
    assert.equal(e.hasFreeCriticalBoost(p1), true, 'Exceeded Dhalsim has free Critical at Range 3+');
    p1.pos = 2; p2.pos = 4; // Dist 2 -> NOT free Critical!
    assert.equal(e.hasFreeCriticalBoost(p1), false, 'Exceeded Dhalsim does NOT get free Critical at Range 2');

    // Verify Yoga Fire Critical (+2 POW, +0~1 RNG -> Range 2~6!) hits at Dist 6 for 5 POW when Exceeded
    p1.pos = 0; p2.pos = 6; // Dist 6!
    const yFire = pullCardToHand(p1, 'dhalsim_yoga_fire'); // 2~5 printed, +1 max = 2~6 on Crit, POW 4+1=5
    const block = pullCardToHand(p2, 'block'); // ARM 2
    e.runStrikeAuto({
      initiator: 'p1',
      attackerSel: { card: yFire, fromWildSwing: false, criticalPaid: true },
      defenderSel: { card: block, fromWildSwing: false, criticalPaid: false },
      gaugePay: { p1: false, p2: false },
    }, () => ({ uids: [] }));
    assert.equal(p2.life, 27, 'Yoga Fire Critical extends to Range 6 and deals 5 - 2 ARM = 3 dmg');
  }

  // 3. Yoga Meditation (deck_arrange boost): peek top 4, put 1 in hand, arrange top/bottom, no Gauge gain, take another action
  {
    const e = new Engine('dhalsim', 'ryu', { silent: true, seed: 303 });
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.pos = 1; p2.pos = 6; // Dist 5 >= 4
    const yFire = pullCardToHand(p1, 'dhalsim_yoga_fire');
    const top3 = p1.deck.slice(-4).reverse(); // [0]=topmost, [1]=2nd, [2]=3rd, [3]=4th
    const handBefore = p1.hand.length;
    const gaugeBefore = p1.gauge.length;
    const res = e.playBoost(p1, p2, yFire.uid, [], {
      deckArrange: { handUid: top3[1].uid, topUids: [top3[0].uid], bottomUids: [top3[2].uid, top3[3].uid] },
    });
    assert.equal(res.ok, true);
    assert.equal(p1.hand.length, handBefore, 'Played 1 card as boost and took 1 card into hand');
    assert.equal(p1.hand.some((c: any) => c.uid === top3[1].uid), true, 'Chosen card moved to hand');
    assert.equal(p1.gauge.length, gaugeBefore, 'Yoga Meditation no longer gains Gauge');
    assert.equal(res.bonusAction, true, 'Yoga Meditation takes another action');
    assert.equal(p1.deck[p1.deck.length - 1].uid, top3[0].uid, 'Card placed on top stays on top');
    const bottom2 = p1.deck.slice(0, 2).map((c: any) => c.uid);
    assert.ok(bottom2.includes(top3[2].uid) && bottom2.includes(top3[3].uid), 'Cards placed on bottom are at the bottom');
  }

  // 4. Yoga Blast: +2 POW and +3 GRD if opponent moved during the Strike
  {
    const e = new Engine('dhalsim', 'ryu', { silent: true, seed: 304 });
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.pos = 2; p2.pos = 5; // Dist 3 -> Ryu Assault advances 2 to sp 3 (Dist 1), hits first (SPD 5 vs 4), Yoga Blast gets +3 GRD (2+3=5 >= 4 dmg, no stun!) and retaliates for 4+2=6 POW!
    const yBlast = pullCardToHand(p1, 'dhalsim_yoga_blast'); // Range 1-3, POW 4 (+2=6), SPD 4, GRD 2 (+3=5)
    const assault = pullCardToHand(p2, 'assault');           // Before Advance 2, POW 4, SPD 5
    e.runStrikeAuto({
      initiator: 'p2',
      attackerSel: { card: assault, fromWildSwing: false, criticalPaid: false },
      defenderSel: { card: yBlast, fromWildSwing: false, criticalPaid: false },
      gaugePay: { p1: false, p2: false },
    }, () => null);
    assert.equal(p1.life, 26, 'Dhalsim takes 4 from Assault without getting stunned (5 GRD >= 4 dmg)');
    assert.equal(p2.life, 24, 'Yoga Blast retaliates for 6 POW (4 base + 2 bonus because opponent moved)');
  }

  // 5. Yoga Teleport (Before teleport up to 3 spaces counting occupied) & Yoga Catastrophe (After move up to 2)
  {
    const e = new Engine('dhalsim', 'ryu', { silent: true, seed: 305 });
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.pos = 2; p2.pos = 3; // Teleport up to 3 from sp 2 => sp 0, 1, 2, 4, 5 (sp 3 occupied, counts toward distance 3!)
    const spaces = e.getTeleportSpaces(p1, p2, 3);
    assert.deepEqual([...spaces], [0, 1, 2, 4, 5], 'Teleport counts occupied opponent space and excludes landing on it');

    const yTele = pullCardToHand(p1, 'dhalsim_yoga_teleport'); // Range 1-2, POW 2, SPD 5
    const sweep = pullCardToHand(p2, 'sweep'); // SPD 2
    e.runStrikeAuto({
      initiator: 'p1',
      attackerSel: { card: yTele, fromWildSwing: false, criticalPaid: false },
      defenderSel: { card: sweep, fromWildSwing: false, criticalPaid: false },
      gaugePay: { p1: false, p2: false },
    }, (req: any) => (req.type === 'self_move' ? 5 : null)); // Teleport to sp 5 (Dist 2, in range 1-2)
    assert.equal(p1.pos, 5, 'Yoga Teleport placed Dhalsim on space 5');
    assert.equal(p2.life, 28, 'Yoga Teleport connected from sp 5 for 2 damage');

    // Yoga Catastrophe After: Move up to 2
    p1.gauge.push(p1.deck.pop(), p1.deck.pop());
    p1.pos = 3; p2.pos = 5; // Dist 2 (in range 2-3)
    const yCat = pullCardToHand(p1, 'dhalsim_yoga_catastrophe');
    const block = pullCardToHand(p2, 'block');
    e.runStrikeAuto({
      initiator: 'p1',
      attackerSel: { card: yCat, fromWildSwing: false, criticalPaid: false },
      defenderSel: { card: block, fromWildSwing: false, criticalPaid: false },
      gaugePay: { p1: true, p2: false },
    }, (req: any) => (req.type === 'self_move' ? 1 : { uids: [] })); // After move retreat 2 to sp 1
    assert.equal(p1.pos, 1, 'Yoga Catastrophe After: Move up to 2 moved Dhalsim to sp 1');
    assert.equal(p2.pos, 7, 'Yoga Catastrophe Hit: Push 2 pushed Ryu from sp 5 to sp 7');
  }
});

test('Strike Preview and Modern AI Layer 2 self_move yield policy work for Blanka and Dhalsim', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine, CHARACTERS, SimulateStrikePreview } = evalExpr('({ Engine, CHARACTERS, SimulateStrikePreview })');

  const e = new Engine('dhalsim', 'blanka', { silent: true, seed: 401 });
  const p1 = e.P('p1'), p2 = e.P('p2');
  e.draw(p1, 5); e.draw(p2, 5);

  // Strike Preview: Dhalsim Grasp misses at Dist 1, hits at Dist 2
  p1.pos = 4; p2.pos = 5;
  const grasp = pullCardToHand(p1, 'grasp');
  const pvDist1 = SimulateStrikePreview.run(e.getInformationSet('p1'), grasp, { isInitiator: true });
  assert.equal(pvDist1.effectiveStats.minRange, 2);
  assert.equal(pvDist1.effectiveStats.maxRange, 2);
  assert.equal(pvDist1.willWhiff, true, 'Dhalsim Grasp preview shows whiff at Dist 1');

  p1.pos = 3; p2.pos = 5;
  const pvDist2 = SimulateStrikePreview.run(e.getInformationSet('p1'), grasp, { isInitiator: true });
  assert.equal(pvDist2.willWhiff, false, 'Dhalsim Grasp preview shows hit at Dist 2');

  // Strike Preview: Exceeded Dhalsim gets free Critical at Range 3+
  p1.exceeded = true;
  p1.pos = 1; p2.pos = 5;
  const yFire = pullCardToHand(p1, 'dhalsim_yoga_fire');
  const pvCrit = SimulateStrikePreview.run(e.getInformationSet('p1'), yFire, { isInitiator: true });
  assert.equal(pvCrit.criticalFree, true, 'Exceeded Dhalsim Strike Preview marks Critical free at Range 4');
  assert.equal(pvCrit.effectiveStats.maxRange, 6, 'Yoga Fire Critical extends preview maxRange to 6');

  // Modern AI Layer 2 self_move yield picks an in-range cross-up space for Blanka Ground Shave Rolling
  p2.pos = 3; p1.pos = 4;
  const picked = resolveStrikeYield(e as any, {
    type: 'self_move',
    timing: 'before',
    mode: 'advance',
    playerId: 'p2',
    cardKey: 'blanka_ground_shave_rolling',
    cardName: 'Ground Shave Rolling',
    spaces: [3, 5, 6, 7],
    selfPos: 3,
    opponentPos: 4,
    defaultSpace: 5,
    cardRange: [1, 2],
    prefersCrossUp: true,
  }, CHARACTERS);
  assert.ok(picked === 5 || picked === 6, `Expected Layer 2 yield policy to pick cross-up in-range space 5 or 6 (got ${picked})`);
});

test('Regression: Boost choices (Backstep Roll, Jungle Stalker, Yoga Float, Yoga Illusion), KO guards, Yoga Blast movedThisStrike, Wild Fang card-picker & out-of-range AI, and card formatting', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine, CHARACTERS, NORMALS, resolveAIStrikeRequest, charActionLabel } = evalExpr(
    '({ Engine, CHARACTERS, NORMALS, resolveAIStrikeRequest, charActionLabel })',
  );

  // 1. Boost choices via ctx: Backstep Roll (advanceSteps), Jungle Stalker (advanceSteps), Yoga Float (moveDirection), Yoga Illusion (teleportSpace)
  {
    const e = new Engine('blanka', 'ryu', { silent: true, seed: 501 });
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.pos = 3; p2.pos = 5;
    const vRoll = pullCardToHand(p1, 'blanka_vertical_roll');
    e.playBoost(p1, p2, vRoll.uid, [], { advanceSteps: 1 }); // Retreat 1 (sp 3->2), then Advance 1 (sp 2->3)
    assert.equal(p1.pos, 3, 'Backstep Roll honors advanceSteps: 1 instead of defaulting to 3');

    p1.pos = 1; p2.pos = 5;
    const arr = pullCardToHand(p1, 'blanka_amazon_river_run');
    const pay = p1.hand.find((c: any) => c.uid !== arr.uid);
    e.playBoost(p1, p2, arr.uid, [pay.uid], { advanceSteps: 0 });
    assert.equal(p1.pos, 1, 'Jungle Stalker honors advanceSteps: 0 instead of defaulting to 2');
  }
  {
    const e = new Engine('dhalsim', 'ryu', { silent: true, seed: 502 });
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.pos = 2; p2.pos = 5;
    const yMum = pullCardToHand(p1, 'dhalsim_yoga_mummy');
    const pay = p1.hand.find((c: any) => c.uid !== yMum.uid);
    const floatRes = e.playBoost(p1, p2, yMum.uid, [], { moveDirection: 'advance' });
    assert.equal(p1.pos, 4, 'Yoga Float (0 Force) honors moveDirection: advance and moves up to 2');
    assert.equal(floatRes.triggersStrike, true, 'Yoga Float forces a Strike (triggersStrike: true)');
    assert.equal(floatRes.mayTriggerStrike, false, 'Yoga Float is no longer optional (mayTriggerStrike: false)');

    p1.pos = 3; p2.pos = 5;
    const yTele = pullCardToHand(p1, 'dhalsim_yoga_teleport');
    const pay2 = p1.hand.filter((c: any) => c.uid !== yTele.uid).slice(0, 2);
    const illusionRes = e.playBoost(p1, p2, yTele.uid, pay2.map((c: any) => c.uid), { teleportSpace: 0 });
    assert.equal(p1.pos, 0, 'Yoga Illusion honors teleportSpace: 0');
    assert.equal(illusionRes.bonusAction, true, 'Yoga Illusion grants another action (bonusAction: true)');
    assert.equal(p1.advantage, false, 'Yoga Illusion does not grant Advantage / another turn');
  }

  // 2. KO guards: Range-1 retaliation & Overcharge do NOT fire after Blanka is KO'd
  {
    const e = new Engine('blanka', 'ryu', { silent: true, seed: 503 });
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.exceeded = true;
    p1.life = 2; p2.life = 2;
    p1.pos = 4; p2.pos = 5;
    const wf = pullCardToHand(p1, 'blanka_wild_fang');
    const pay = p1.hand.find((c: any) => c.uid !== wf.uid);
    e.playBoost(p1, p2, wf.uid, [pay.uid], {}); // Overcharge active
    const eThunder = pullCardToHand(p1, 'blanka_electric_thunder');
    const ryuCross = pullCardToHand(p2, 'cross'); // SPD 6, POW 3 -> KOs 2-life Blanka at Range 1
    e.runStrikeAuto({
      initiator: 'p2',
      attackerSel: { card: ryuCross, fromWildSwing: false, criticalPaid: false },
      defenderSel: { card: eThunder, fromWildSwing: false, criticalPaid: false },
      gaugePay: { p1: false, p2: false },
    }, () => null);
    assert.equal(p1.life, 0);
    assert.equal(p2.life, 2, 'KOd Blanka does not trigger Lightning Beast, Electric Thunder, or Overcharge');
  }

  // 3. Yoga Blast movedThisStrike: forced Pull and Place/Teleport do NOT trigger Yoga Blast bonus
  {
    const e = new Engine('dhalsim', 'dhalsim', { silent: true, seed: 504 });
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.pos = 3; p2.pos = 5; // Dist 2
    const yBlast = pullCardToHand(p1, 'dhalsim_yoga_blast'); // SPD 3, POW 4
    const yTele = pullCardToHand(p2, 'dhalsim_yoga_teleport'); // Place to sp 4 (Dist 1), SPD 5
    e.runStrikeAuto({
      initiator: 'p2',
      attackerSel: { card: yTele, fromWildSwing: false, criticalPaid: false },
      defenderSel: { card: yBlast, fromWildSwing: false, criticalPaid: false },
      gaugePay: { p1: false, p2: false },
    }, (req: any) => (req.type === 'self_move' ? 4 : null));
    assert.equal(p2.life, 26, 'Place/Teleport does not trigger Yoga Blast +2 POW (deals base 4 dmg)');
  }

  // 4. Wild Fang direct { uids } Force-spend picker with Force Overpayment cap & out-of-range AI guard
  {
    const e = new Engine('blanka', 'ryu', { silent: true, seed: 505 });
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.pos = 4; p2.pos = 5;
    const wf = pullCardToHand(p1, 'blanka_wild_fang');
    const ultra = pullCardToHand(p1, 'blanka_ground_shave_rolling'); // 2 Force
    const normal = pullCardToHand(p1, 'cross'); // 1 Force (total 3F spent, capped at 2F => +4 POW)
    const sweep = pullCardToHand(p2, 'sweep');
    e.runStrikeAuto({
      initiator: 'p1',
      attackerSel: { card: wf, fromWildSwing: false, criticalPaid: false },
      defenderSel: { card: sweep, fromWildSwing: false, criticalPaid: false },
      gaugePay: { p1: false, p2: false },
    }, (req: any) => (req.type === 'optional_force_spend_pow' ? { uids: [normal.uid, ultra.uid] } : null));
    assert.equal(p2.life, 23, 'Wild Fang { uids } overpayment (3F) caps at 2F => 3 + 4 = 7 dmg');

    const aiOut = resolveAIStrikeRequest({
      type: 'optional_force_spend_pow',
      timing: 'before',
      inRange: false,
      max: 2,
      powPerForce: 2,
      currentPow: 3,
      defenderArm: 0,
      defenderGrd: 4,
      defenderLife: 30,
    }, () => 0.5, 0, { hand: [{ uid: 'x', type: 'normal' }, { uid: 'y', type: 'normal' }], gauge: [] });
    assert.equal(aiOut, 0, 'Classic AI returns 0 for out-of-range Wild Fang');

    const l2Out = resolveStrikeYield(e as any, {
      type: 'optional_force_spend_pow',
      playerId: 'p1',
      timing: 'before',
      inRange: false,
      max: 2,
      powPerForce: 2,
      currentPow: 3,
      defenderArm: 0,
      defenderGrd: 4,
      defenderLife: 30,
    }, CHARACTERS) as { uids: string[]; amount: number };
    assert.equal(l2Out.amount, 0, 'Layer 2 yield policy returns 0 amount for out-of-range Wild Fang');
    assert.deepEqual(l2Out.uids, [], 'Layer 2 yield policy returns empty uids for out-of-range Wild Fang');
  }

  // 5. Formatting & criticalText checks across roster + Blanka charActionLabel
  {
    const e = new Engine('blanka', 'dhalsim', { silent: true, seed: 506 });
    assert.equal(charActionLabel(e.P('p1')), 'Advance 1 or 2.');
    for (const c of [...NORMALS, ...CHARACTERS.blanka.specials, ...CHARACTERS.dhalsim.specials]) {
      assert.equal(/Critical/i.test(c.text || ''), false, `${c.key} must not embed Critical in text`);
      if (c.critical && Object.keys(c.critical).length > 0) {
        assert.ok(c.criticalText && c.criticalText.length > 0, `${c.key} must define criticalText`);
      }
    }
  }
});

test('Custom fighter differentiation, Fighter Select ordering (Set/Difficulty/Complexity), and Hide Custom Fighters toggle', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const allKeys = Object.keys(CHARACTERS);
    const customKeys = allKeys.filter(k => !!CHARACTERS[k].isCustom).sort();
    const bStats = FighterPreview.computeFighterStats('blanka');
    FighterPreview.open('blanka', 'human');
    const modalHTML = document.getElementById('fighterPreviewOverlay').innerHTML;
    FighterPreview.close();

    // Default + Hide Custom off
    setHideCustomFighters(false);
    setRosterSort('set');
    const setHtmlAll = document.getElementById('charCards').innerHTML;

    // Hide Custom on
    setHideCustomFighters(true);
    const hideFlag = UXSettings.get('hideCustomFighters');
    const setHtmlHidden = document.getElementById('charCards').innerHTML;
    const aiHtmlHidden = document.getElementById('aiCharCards').innerHTML;

    // Random CPU fallback must not pick custom fighters when hideCustomFighters is true
    const randomAiPicks = [];
    for (let seed = 1; seed <= 30; seed++) {
      const g = new GameController('ryu', null, 'student', { seed });
      randomAiPicks.push(g.engine.P('p2').characterKey);
    }

    // Difficulty & Complexity sorting (asc and desc)
    setHideCustomFighters(false);
    setRosterSort('difficulty');
    const diffAscNames = [...document.getElementById('aiCharCards').innerHTML.matchAll(/aria-label="([^"]+)"/g)].map(m => m[1].replace(/&quot;/g, '"'));
    toggleRosterSortDir();
    const diffDescNames = [...document.getElementById('aiCharCards').innerHTML.matchAll(/aria-label="([^"]+)"/g)].map(m => m[1].replace(/&quot;/g, '"'));
    setRosterSort('complexity');
    const cplxDescNames = [...document.getElementById('aiCharCards').innerHTML.matchAll(/aria-label="([^"]+)"/g)].map(m => m[1].replace(/&quot;/g, '"'));

    const nameToScore = (field) => {
      const m = new Map();
      for (const k of allKeys) m.set(CHARACTERS[k].name, FighterPreview.computeFighterStats(k)[field].score);
      return m;
    };
    const dMap = nameToScore('difficulty');
    const cMap = nameToScore('complexity');

    return {
      customKeys,
      bIsCustom: bStats.isCustom,
      modalHasCustomBadge: modalHTML.includes('fp-portrait-custom-badge') && modalHTML.includes('CUSTOM'),
      setHtmlAllHasSF26: setHtmlAll.includes('Street Fighter (26)'),
      setHtmlAllHasGG21: setHtmlAll.includes('Guilty Gear Strive (21)'),
      setHtmlAllHasBB12: setHtmlAll.includes('BlazBlue (12)'),
      setHtmlAllHasGA4: setHtmlAll.includes('Golden Axe (4)'),
      setHtmlAllHasFF10: setHtmlAll.includes('Final Fight (10)'),
      setHtmlAllHasSOR11: setHtmlAll.includes('Streets of Rage (11)'),
      setHtmlAllHasCustomCard: setHtmlAll.includes('fighter-card-custom-badge'),
      hideFlag,
      setHtmlHiddenHasSF12: setHtmlHidden.includes('Street Fighter (12)'),
      setHtmlHiddenHasBlanka: setHtmlHidden.includes('aria-label="Blanka"'),
      aiHtmlHiddenHasDhalsim: aiHtmlHidden.includes('aria-label="Dhalsim"'),
      randomPickedCustom: randomAiPicks.some(k => CHARACTERS[k] && CHARACTERS[k].isCustom),
      diffAscScores: diffAscNames.map(n => dMap.get(n)),
      diffDescScores: diffDescNames.map(n => dMap.get(n)),
      cplxDescScores: cplxDescNames.map(n => cMap.get(n)),
    };
  })()`);

  assert.deepEqual(JSON.parse(JSON.stringify(res.customKeys)), ['abigail', 'adam', 'ash', 'axbattler', 'axel', 'balrog', 'baraka', 'belger', 'birdie', 'blanka', 'blaze', 'cody', 'deathadder', 'dhalsim', 'ehonda', 'electra', 'fang', 'gilius', 'goro', 'gouken', 'guy', 'haggar', 'hugo', 'ibuki', 'jet', 'johnnycage', 'juri', 'kenshi', 'kimberly', 'kitana', 'laura', 'liukang', 'mai', 'maki', 'makoto', 'maxthunder', 'mrx', 'poison', 'rachel', 'raiden', 'rashid', 'rolento', 'roo', 'rose', 'scorpion', 'shiva', 'skate', 'slayer', 'sodom', 'sonya', 'subzero', 'tyris', 'urien']);
  assert.equal(res.bIsCustom, true);
  assert.equal(res.modalHasCustomBadge, true);
  assert.equal(res.setHtmlAllHasSF26, true);
  assert.equal(res.setHtmlAllHasGG21, true);
  assert.equal(res.setHtmlAllHasBB12, true);
  assert.equal(res.setHtmlAllHasGA4, true);
  assert.equal(res.setHtmlAllHasFF10, true);
  assert.equal(res.setHtmlAllHasSOR11, true);
  assert.equal(res.setHtmlAllHasCustomCard, true);
  assert.equal(res.hideFlag, true);
  assert.equal(res.setHtmlHiddenHasSF12, true);
  assert.equal(res.setHtmlHiddenHasBlanka, false);
  assert.equal(res.aiHtmlHiddenHasDhalsim, false);
  assert.equal(res.randomPickedCustom, false);
  assert.equal(res.diffAscScores.length, res.cplxDescScores.length);
  assert.ok(res.diffAscScores.length > 0);
  for (let i = 1; i < res.diffAscScores.length; i++) {
    assert.ok(res.diffAscScores[i] >= res.diffAscScores[i - 1], 'Difficulty asc must be monotonic');
    assert.ok(res.diffDescScores[i] <= res.diffDescScores[i - 1], 'Difficulty desc must be monotonic');
    assert.ok(res.cplxDescScores[i] <= res.cplxDescScores[i - 1], 'Complexity desc must be monotonic');
  }
});

test('Phase 1 Slice 1: Blanka Surprise Hop scores positive only when crossing up into a Strike', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine, CHARACTERS, NORMALS, GG_NORMALS } = evalExpr('({ Engine, CHARACTERS, NORMALS, GG_NORMALS })');
  const globals = { CHARACTERS, NORMALS, GG_NORMALS, Engine };

  const e = new Engine('blanka', 'ryu', { silent: true, seed: 501 });
  const p1 = e.P('p1'), p2 = e.P('p2');
  e.draw(p1, 5);
  pullCardToHand(p1, 'grasp');

  // Range 1: Advance 1 crosses over Ryu -> triggers Strike into Grasp
  p1.pos = 3; p2.pos = 4;
  const crossMacro = {
    actionId: 'action:steps:1',
    label: 'Surprise Hop (1)',
    payload: { type: 'action' as const, steps: 1, forceCardKeys: [], forceUids: [] },
    forceCost: 1,
  };
  const scoreCross = scoreNeutralActionQuick(e, 'p1', crossMacro, globals);
  assert.ok(scoreCross > 0.5, `Expected Surprise Hop cross-up at Range 1 to score > 0.5, got ${scoreCross}`);

  // Range 4: Advance 2 lands at Range 2 WITHOUT crossing up -> does NOT trigger Strike
  p1.pos = 1; p2.pos = 5;
  const noCrossMacro = {
    actionId: 'action:steps:2',
    label: 'Surprise Hop (2)',
    payload: { type: 'action' as const, steps: 2, forceCardKeys: [], forceUids: [] },
    forceCost: 1,
  };
  const scoreNoCross = scoreNeutralActionQuick(e, 'p1', noCrossMacro, globals);
  assert.ok(scoreNoCross < 0, `Expected non-crossing Surprise Hop at Range 4 to score < 0, got ${scoreNoCross}`);
  assert.ok(scoreCross - scoreNoCross > 1.0, `Expected cross-up (${scoreCross}) to beat non-cross-up (${scoreNoCross}) by > 1.0`);
});

test('Phase 1 Slice 2: Exceeded Blanka Move+Strike outscores non-strike Move when crossing up', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine, CHARACTERS, NORMALS, GG_NORMALS } = evalExpr('({ Engine, CHARACTERS, NORMALS, GG_NORMALS })');
  const globals = { CHARACTERS, NORMALS, GG_NORMALS, Engine };

  const e = new Engine('blanka', 'ryu', { silent: true, seed: 502 });
  const p1 = e.P('p1'), p2 = e.P('p2');
  e.draw(p1, 5);
  p1.exceeded = true;
  pullCardToHand(p1, 'grasp');
  p1.pos = 1; p2.pos = 4; // Range 3 -> Move to space 5 crosses Ryu and lands at Range 1 (inside Ryu optimal band)

  const moveStrikeMacro = {
    actionId: 'move:5+strike',
    label: 'Move to Space 6 (Advance 4, 3F) + Strike',
    payload: { type: 'move' as const, targetSpace: 5, direction: 'advance' as const, steps: 4, followUpStrike: true },
    forceCost: 3,
    targetSpace: 5,
  };
  const movePassMacro = {
    actionId: 'move:5',
    label: 'Move to Space 6 (Advance 4, 3F)',
    payload: { type: 'move' as const, targetSpace: 5, direction: 'advance' as const, steps: 4, followUpStrike: false },
    forceCost: 3,
    targetSpace: 5,
  };

  const strikeScore = scoreNeutralActionQuick(e, 'p1', moveStrikeMacro, globals);
  const passScore = scoreNeutralActionQuick(e, 'p1', movePassMacro, globals);
  assert.ok(strikeScore > 0.8, `Expected Exceeded Blanka Move+Strike to score > 0.8, got ${strikeScore}`);
  assert.ok(strikeScore - passScore > 1.5, `Expected Move+Strike (${strikeScore}) to beat Move+Pass (${passScore}) by > 1.5`);
});

test('Phase 1 Slice 3: Blanka Overcharge (onEndOfStrike) scores >= 1.1 at Range 1-2', () => {
  const { evalExpr } = loadGameSandbox();
  const { CHARACTERS } = evalExpr('({ CHARACTERS })');
  const wildFang = CHARACTERS.blanka.specials.find((c: any) => c.key === 'blanka_wild_fang');
  assert.ok(wildFang, 'blanka_wild_fang exists');

  const scoreClose = scoreContinuousBoostCard(wildFang, 1);
  const scoreFar = scoreContinuousBoostCard(wildFang, 5);
  assert.ok(scoreClose >= 1.1, `Expected Overcharge at Range 1 to score >= 1.1, got ${scoreClose}`);
  assert.ok(scoreClose > scoreFar, `Expected Overcharge at Range 1 (${scoreClose}) > Range 5 (${scoreFar})`);
});

test('Phase 1 Slice 4: Dhalsim Yoga Meditation, Agni Discipline, and Yoga Illusion are valued accurately', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine, CHARACTERS, NORMALS, GG_NORMALS } = evalExpr('({ Engine, CHARACTERS, NORMALS, GG_NORMALS })');
  const globals = { CHARACTERS, NORMALS, GG_NORMALS, Engine };

  const e = new Engine('dhalsim', 'ryu', { silent: true, seed: 504 });
  const p1 = e.P('p1'), p2 = e.P('p2');
  e.draw(p1, 5);
  const yFire = pullCardToHand(p1, 'dhalsim_yoga_fire');
  const yBlast = pullCardToHand(p1, 'dhalsim_yoga_blast');
  const yTele = pullCardToHand(p1, 'dhalsim_yoga_teleport');

  // 1. Yoga Meditation: deck_arrange pickToHand=1 + bonusAction
  const sumFire = getBoostEffectSummary(yFire);
  assert.ok(sumFire.draw >= 1, `Expected Yoga Meditation draw >= 1, got ${sumFire.draw}`);
  const valRange2 = estimateQuickBoostValue(yFire, p1, p2, 2, e, CHARACTERS.dhalsim);
  const valRange4 = estimateQuickBoostValue(yFire, p1, p2, 4, e, CHARACTERS.dhalsim);
  assert.ok(valRange2 > 0.5, `Expected Yoga Meditation at Range 2 > 0.5, got ${valRange2}`);
  assert.ok(valRange4 > 0.9 && valRange2 > 0.9, `Expected free bonus-action dig at Range 4 (${valRange4}) and Range 2 (${valRange2}) > 0.9`);

  // 2. Agni's Discipline: deck_arrange top-3 filtering adds value over plain statMods
  const valBlast = estimateQuickBoostValue(yBlast, p1, p2, 2, e, CHARACTERS.dhalsim);
  assert.ok(valBlast > 1.3, `Expected Agni's Discipline boost value > 1.3, got ${valBlast}`);

  // 3. Yoga Illusion: trapped at Range 1 with only Range 2-4 Normals in hand -> teleport to Range 3 scores > 0.8
  p1.hand = [yTele, pullCardToHand(p1, 'grasp'), pullCardToHand(p1, 'cross'), pullCardToHand(p1, 'sweep')];
  p1.pos = 4; p2.pos = 5; // Range 1 deadzone
  const teleMacro = {
    actionId: 'boost:dhalsim_yoga_teleport',
    label: 'Boost: Yoga Illusion (2F)',
    payload: {
      type: 'boost' as const,
      cardKey: 'dhalsim_yoga_teleport',
      uid: yTele.uid,
      forceCardKeys: [],
      forceUids: [],
      boostChoice: { teleportSpace: 2 },
      cancel: false,
      followUpStrike: false,
    },
    forceCost: 2,
    cardKey: 'dhalsim_yoga_teleport',
    cancelPlan: null,
  };
  const stayMacro = {
    ...teleMacro,
    payload: { ...teleMacro.payload, boostChoice: { teleportSpace: 4 } },
  };
  const scoreEscape = scoreNeutralActionQuick(e, 'p1', teleMacro, globals);
  const scoreStay = scoreNeutralActionQuick(e, 'p1', stayMacro, globals);
  assert.ok(scoreEscape > 0.8, `Expected Yoga Illusion escape from Range 1 to score > 0.8, got ${scoreEscape}`);
  assert.ok(scoreEscape > scoreStay + 0.8, `Expected escape (${scoreEscape}) > stay (${scoreStay}) + 0.8`);
});

test('Dhalsim kit buffs (exceedCost 2, Yoga Flame G4 + Crit Ignore Armor, 2G Yoga Inferno) & AI fixes', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine, CHARACTERS } = evalExpr('({ Engine, CHARACTERS })');

  // 1. Kit stats: exceedCost 2, Yoga Flame G4 + Critical Ignore Armor, Yoga Inferno 2G P6
  assert.equal(CHARACTERS.dhalsim.exceedCost, 2, 'Dhalsim exceedCost is 2');
  const e = new Engine('dhalsim', 'ryu', { silent: true, seed: 601 });
  const p1 = e.P('p1'), p2 = e.P('p2');
  e.draw(p1, 5); e.draw(p2, 5);
  const yFlame = pullCardToHand(p1, 'dhalsim_yoga_flame');
  const yInferno = pullCardToHand(p1, 'dhalsim_yoga_inferno');
  const yFire = pullCardToHand(p1, 'dhalsim_yoga_fire');
  const yTele = pullCardToHand(p1, 'dhalsim_yoga_teleport');
  assert.equal(yFlame.grd, 4, 'Yoga Flame has Guard 4');
  assert.equal(yFlame.critical.ignoreArmor, true, 'Yoga Flame Critical has Ignore Armor');
  assert.equal(yInferno.gaugeCost, 2, 'Yoga Inferno costs 2 Gauge');
  assert.equal(yInferno.pow, 6, 'Yoga Inferno has Power 6');
  assert.equal(yFire.pow, 4, 'Yoga Fire has Power 4');

  // Verify Yoga Flame Critical pierces Armor 2 (focus) at Range 1
  p1.pos = 4; p2.pos = 5;
  p1.gauge.push(p1.deck.pop());
  const focus = pullCardToHand(p2, 'focus'); // ARM 2, SPD 1
  e.runStrikeAuto({
    initiator: 'p1',
    attackerSel: { card: yFlame, fromWildSwing: false, criticalPaid: true },
    defenderSel: { card: focus, fromWildSwing: false, criticalPaid: false },
    gaugePay: { p1: true, p2: false },
  }, () => null);
  assert.equal(p2.life, 24, 'Yoga Flame Critical (5+1=6 POW, Ignore Armor) deals full 6 damage through Focus ARM 2');

  // 2. chooseDefaultDeckArrange buries out-of-range Normals at Range 1
  p1.pos = 4; p2.pos = 5;
  const assault = pullCardToHand(p1, 'assault');
  const spike = pullCardToHand(p1, 'spike');
  const grasp = pullCardToHand(p1, 'grasp');
  const yBlast = pullCardToHand(p1, 'dhalsim_yoga_blast');
  const arranged = e.chooseDefaultDeckArrange(p1, p2, [yBlast, assault, spike, grasp], { pickToHand: 1 }, null);
  assert.equal(arranged.handUid, yBlast.uid, 'chooseDefaultDeckArrange picks live Range-1 Special to hand');
  assert.ok(arranged.bottomUids.includes(assault.uid), 'chooseDefaultDeckArrange buries bricked Assault at Range 1');
  assert.ok(arranged.bottomUids.includes(spike.uid), 'chooseDefaultDeckArrange buries bricked Spike at Range 1');

  // 3. canCardReachAtDist recognizes Yoga Teleport (1~2 + teleport maxDist 3) at Ranges 3, 4, 5
  assert.equal(canCardReachAtDist(yTele, 3, p1, p2, CHARACTERS.dhalsim), true, 'Yoga Teleport reaches Range 3');
  assert.equal(canCardReachAtDist(yTele, 4, p1, p2, CHARACTERS.dhalsim), true, 'Yoga Teleport reaches Range 4');
  assert.equal(canCardReachAtDist(yTele, 5, p1, p2, CHARACTERS.dhalsim), true, 'Yoga Teleport reaches Range 5');
  assert.equal(canCardReachAtDist(yTele, 6, p1, p2, CHARACTERS.dhalsim), false, 'Yoga Teleport does not reach Range 6');

  // 4. evaluateSinglePlayerNeutralEquity prefers Range 2 over Range 1 for Dhalsim holding Normals
  p1.hand = [pullCardToHand(p1, 'grasp'), pullCardToHand(p1, 'cross'), pullCardToHand(p1, 'sweep')];
  p1.pos = 4; p2.pos = 5; // Range 1
  const eqR1 = evaluateSinglePlayerNeutralEquity(e, p1, p2, CHARACTERS);
  p1.pos = 3; p2.pos = 5; // Range 2
  const eqR2 = evaluateSinglePlayerNeutralEquity(e, p1, p2, CHARACTERS);
  assert.ok(eqR2 > eqR1 + 1.0, `Expected Range 2 equity (${eqR2}) > Range 1 equity (${eqR1}) + 1.0`);

  // 5. estimateQuickBoostValue values Yoga Meditation higher when hand has out-of-range Normals
  p1.pos = 4; p2.pos = 5; // Range 1: assault, spike, focus are all out of range
  const p1Focus = pullCardToHand(p1, 'focus');
  p1.hand = [yFire, assault, spike, p1Focus];
  const valBricked = estimateQuickBoostValue(yFire, p1, p2, 1, e, CHARACTERS.dhalsim);
  p1.pos = 2; p2.pos = 5; // Range 3: spike, focus, yFire are in range
  const valLive = estimateQuickBoostValue(yFire, p1, p2, 3, e, CHARACTERS.dhalsim);
  assert.ok(valBricked > valLive, `Expected Yoga Meditation value when bricked at R1 (${valBricked}) > live at R3 (${valLive})`);
});
