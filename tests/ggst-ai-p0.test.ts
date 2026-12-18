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
  return { sandbox, evalExpr };
}

test('Sol Badguy fixed Continuous boosts (Bandit Revolver, Smell of the Game, Find Your One Way) execute faithfully in Engine', () => {
  const { evalExpr } = loadGameSandbox();
  const result = evalExpr<{
    vvContinuous: boolean;
    vvDistAfter: number;
    vvHandDelta: number;
    vvInPlay: boolean;
    vvOppDiscarded: boolean;
    wtContinuous: boolean;
    wtPowBonus: number;
    wtMovedToGauge: boolean;
    hmcContinuous: boolean;
    hmcPowBonus: number;
    hmcHandDeltaOnHit: number;
  }>(`(() => {
    function runStrike(engine, initiator, attackerCard, defenderCard) {
      const gen = engine.resolveStrikeSteps({
        initiator,
        attackerSel: { card: attackerCard, ex: false, fromWildSwing: false },
        defenderSel: { card: defenderCard, ex: false, fromWildSwing: false },
      });
      let step = gen.next();
      while (!step.done) step = gen.next(null);
      return step.value;
    }

    // 1. Volcanic Viper -> Bandit Revolver (Close 1, Draw 1, Continuous, Hit: Opp discards 1 at random)
    const e1 = new Engine('sol', 'ky');
    const p1 = e1.P('p1'), p2 = e1.P('p2');
    p1.pos = 3; p2.pos = 7; // dist 4
    const vv = p1.deck.find(c => c.key === 'volcanic_viper');
    p1.deck = p1.deck.filter(c => c.uid !== vv.uid);
    p1.hand = [vv];
    p2.hand = p2.deck.splice(0, 3);
    const handBefore = p1.hand.length;
    const res1 = e1.playBoost(p1, p2, vv.uid, [], {});
    if (!res1.ok) throw new Error('volcanic_viper playBoost failed');
    const vvDistAfter = e1.range(p1, p2); // 4 -> 3
    const vvHandDelta = p1.hand.length - (handBefore - 1); // +1 draw
    const vvInPlay = p1.boostsInPlay.some(b => b.card.key === 'volcanic_viper');
    // Now resolve a Strike where Sol hits Ky at range 1 (gg_grasp SPD 7 vs gg_sweep SPD 2)
    p1.pos = 4; p2.pos = 5;
    const solAtk = p1.deck.find(c => c.key === 'gg_grasp');
    p1.deck = p1.deck.filter(c => c.uid !== solAtk.uid);
    const kyAtk = p2.deck.find(c => c.key === 'gg_sweep');
    p2.deck = p2.deck.filter(c => c.uid !== kyAtk.uid);
    const oppHandBeforeHit = p2.hand.length;
    runStrike(e1, 'p1', solAtk, kyAtk);
    const vvOppDiscarded = p2.hand.length === oppHandBeforeHit - 1;

    // 2. Wild Throw -> Smell of the Game (Continuous, +1 POW, toGaugeIfHitThisStrike)
    const e2 = new Engine('sol', 'ky');
    const s2 = e2.P('p1'), k2 = e2.P('p2');
    s2.pos = 4; k2.pos = 5;
    const wt = s2.deck.find(c => c.key === 'wild_throw');
    s2.deck = s2.deck.filter(c => c.uid !== wt.uid);
    s2.hand = [wt];
    const res2 = e2.playBoost(s2, k2, wt.uid, [], {});
    if (!res2.ok) throw new Error('wild_throw playBoost failed');
    const wtPowBonus = e2.activeBoostMods(s2).pow;
    const s2Atk = s2.deck.find(c => c.key === 'gg_grasp');
    s2.deck = s2.deck.filter(c => c.uid !== s2Atk.uid);
    const k2Atk = k2.deck.find(c => c.key === 'gg_sweep');
    k2.deck = k2.deck.filter(c => c.uid !== k2Atk.uid);
    runStrike(e2, 'p1', s2Atk, k2Atk);
    const wtMovedToGauge = s2.gauge.some(c => c.key === 'wild_throw') && !s2.boostsInPlay.some(b => b.card.key === 'wild_throw');

    // 3. Heavy Mob Cemetery -> Find Your One Way (Continuous, +1 POW, Hit: Draw 2)
    const e3 = new Engine('sol', 'ky');
    const s3 = e3.P('p1'), k3 = e3.P('p2');
    s3.pos = 4; k3.pos = 5;
    const hmc = s3.deck.find(c => c.key === 'heavy_mob_cemetery');
    s3.deck = s3.deck.filter(c => c.uid !== hmc.uid);
    s3.hand = [hmc];
    const res3 = e3.playBoost(s3, k3, hmc.uid, [], {});
    if (!res3.ok) throw new Error('heavy_mob_cemetery playBoost failed');
    const hmcPowBonus = e3.activeBoostMods(s3).pow;
    const s3HandBeforeHit = s3.hand.length;
    const s3Atk = s3.deck.find(c => c.key === 'gg_grasp');
    s3.deck = s3.deck.filter(c => c.uid !== s3Atk.uid);
    const k3Atk = k3.deck.find(c => c.key === 'gg_slash');
    k3.deck = k3.deck.filter(c => c.uid !== k3Atk.uid);
    runStrike(e3, 'p1', s3Atk, k3Atk);
    const hmcHandDeltaOnHit = s3.hand.length - s3HandBeforeHit;

    return {
      vvContinuous: !!vv.boost.continuous,
      vvDistAfter,
      vvHandDelta,
      vvInPlay,
      vvOppDiscarded,
      wtContinuous: !!wt.boost.continuous,
      wtPowBonus,
      wtMovedToGauge,
      hmcContinuous: !!hmc.boost.continuous,
      hmcPowBonus,
      hmcHandDeltaOnHit,
    };
  })()`);

  assert.equal(result.vvContinuous, true);
  assert.equal(result.vvDistAfter, 3);
  assert.equal(result.vvHandDelta, 1);
  assert.equal(result.vvInPlay, true);
  assert.equal(result.vvOppDiscarded, true);
  assert.equal(result.wtContinuous, true);
  assert.equal(result.wtPowBonus, 1);
  assert.equal(result.wtMovedToGauge, true);
  assert.equal(result.hmcContinuous, true);
  assert.equal(result.hmcPowBonus, 1);
  assert.equal(result.hmcHandDeltaOnHit, 2);
});

test('Data-driven GGST boost scoring recognizes Dash, Area Shift, Ukemi, Scramble, Faultless Defense, and Special movement boosts', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    dashDists: number[];
    areaShiftDists: number[];
    banditRevDists: number[];
    ukemiIsDiscard: boolean;
    ukemiWithOppBoost: number;
    ukemiNoOppBoost: number;
    dashScoreAtDist3: number;
    scrambleWithFullHand: number;
    scrambleWithEmptyHand: number;
    fdScore: number;
  }>(`(() => {
    const e = new Engine('sol', 'ky');
    const sol = e.P('p1'), ky = e.P('p2');
    const byKey = (k) => sol.deck.find(c => c.key === k);
    const dash = byKey('gg_slash');
    const areaShift = byKey('gg_cross');
    const ukemi = byKey('gg_dive');
    const scramble = byKey('gg_focus');
    const fd = byKey('gg_dust');
    const vv = byKey('volcanic_viper');
    const grasp = byKey('gg_grasp');
    const wildThrow = byKey('wild_throw');

    const handAtDist3 = [dash, grasp, wildThrow];
    const oppNoBoost = { ...publicInfoOf(ky), boostKeys: [], handCount: 5 };
    const oppWithBoost = { ...publicInfoOf(ky), boostKeys: ['gg_sweep'], handCount: 5 };
    const oppLowHand = { ...publicInfoOf(ky), boostKeys: [], handCount: 1 };

    return {
      dashDists: movementBoostReachableDist(dash, 3),
      areaShiftDists: movementBoostReachableDist(areaShift, 3),
      banditRevDists: movementBoostReachableDist(vv, 3),
      ukemiIsDiscard: isOppBoostDiscardBoost(ukemi),
      ukemiWithOppBoost: scoreBoostCardContextual(ukemi, { dist: 3, hand: handAtDist3, oppPublic: oppWithBoost, boostMods: null }),
      ukemiNoOppBoost: scoreBoostCardContextual(ukemi, { dist: 3, hand: handAtDist3, oppPublic: oppNoBoost, boostMods: null }),
      dashScoreAtDist3: scoreBoostCardContextual(dash, { dist: 3, hand: handAtDist3, oppPublic: oppNoBoost, boostMods: null }),
      scrambleWithFullHand: scoreBoostCardContextual(scramble, { dist: 1, hand: [scramble, grasp], oppPublic: oppNoBoost, boostMods: null }),
      scrambleWithEmptyHand: scoreBoostCardContextual(scramble, { dist: 1, hand: [scramble, grasp], oppPublic: oppLowHand, boostMods: null }),
      fdScore: scoreBoostCard(fd),
    };
  })()`);

  assert.ok(res.dashDists.includes(1), `Expected gg_slash Dash to reach dist 1 from 3, got ${JSON.stringify(res.dashDists)}`);
  assert.ok(res.areaShiftDists.includes(1), `Expected gg_cross Area Shift to reach dist 1 from 3, got ${JSON.stringify(res.areaShiftDists)}`);
  assert.ok(res.banditRevDists.includes(2), `Expected Sol Bandit Revolver (nowClose: 1) to reach dist 2 from 3, got ${JSON.stringify(res.banditRevDists)}`);
  assert.equal(res.ukemiIsDiscard, true);
  assert.ok(res.ukemiWithOppBoost > res.ukemiNoOppBoost + 2, `Ukemi should score much higher when opponent has a Continuous boost in play (${res.ukemiWithOppBoost} vs ${res.ukemiNoOppBoost})`);
  assert.ok(res.dashScoreAtDist3 >= 3, `Dash should score strongly when closing into range-1 attacks, got ${res.dashScoreAtDist3}`);
  assert.ok(res.scrambleWithFullHand > res.scrambleWithEmptyHand + 0.5, 'Scramble should score higher against a full opponent hand');
  assert.ok(res.fdScore > 2.5, `Faultless Defense (gaugeBattery) should have positive value, got ${res.fdScore}`);
});

test('Cancel-chain lookahead plans Dash -> Cancel -> Strike and shouldAICancel gates blind cancels', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    plannedActionType: string | null;
    hasCancelPlan: boolean;
    cancelFollowUp: string | null;
    smartCancelPlanned: boolean;
    smartCancelNoFollowUp: boolean;
    uiExecutedFollowUpStrike: boolean;
    uiClearedCancelPlan: boolean;
  }>(`(() => {
    const e = new Engine('sol', 'ky');
    const sol = e.P('p1'), ky = e.P('p2');
    sol.pos = 3; ky.pos = 6; // dist 3
    sol.life = 20; ky.life = 5; // clean Dash -> Cancel -> Strike lethal window!
    // Return initial dealt hand to deck so pull() always finds both copies of any card
    sol.deck.push(...sol.hand);
    sol.hand = [];
    const pull = (k) => {
      const idx = sol.deck.findIndex(c => c.key === k);
      return idx >= 0 ? sol.deck.splice(idx, 1)[0] : null;
    };
    const dash = pull('gg_slash');
    const wildThrow = pull('wild_throw');
    const grasp1 = pull('gg_grasp');
    const grasp2 = pull('gg_grasp');
    // Give Sol 3 Gauge + Dash (gg_slash) + high-POW close-range attacks
    sol.gauge = sol.deck.splice(0, 3);
    sol.hand = [dash, wildThrow, grasp1, grasp2].filter(Boolean);
    ky.hand = ky.deck.splice(0, 4);

    const oppPublic = publicInfoOf(ky);
    const myBoostMods = e.activeBoostMods(sol);
    const boosts = buildBoostCandidates(sol, e.range(sol, ky), oppPublic, myBoostMods, sol.hand);
    const planned = planThreeTurns({
      mePublicFull: sol,
      oppPublic,
      canExceed: false,
      myBoostMods,
      boosts,
      rng: () => 0.5,
      actionScore: -Infinity,
    });

    // After Dash resolves, dist becomes 1: planned cancel should return true
    const smartCancelPlanned = shouldAICancel({
      player: sol,
      oppPublic,
      boostCard: dash,
      cancelPlan: { followUp: 'strike' },
      dist: 1,
      myBoostMods,
      rng: () => 0.5,
    });

    // At dist 7 with 2 Gauge (below Sol's exceed reserve 3) and no in-range attacks, cancel must be false
    sol.gauge = sol.gauge.slice(0, 2);
    ky.life = 28;
    const smartCancelNoFollowUp = shouldAICancel({
      player: sol,
      oppPublic: publicInfoOf(ky),
      boostCard: dash,
      cancelPlan: null,
      dist: 7,
      myBoostMods,
      rng: () => 0.5,
    });

    // Verify GameController consumes queued pendingAICancelPlan on runAITurn
    const gc = new GameController('ky', 'sol', 'champion');
    gc.pendingAICancelPlan = { followUp: 'strike' };
    let strikeCalled = false;
    gc.aiInitiateStrike = () => { strikeCalled = true; };
    gc.runAITurn();
    const uiClearedCancelPlan = gc.pendingAICancelPlan === null;

    return {
      plannedActionType: (planned && planned.action && planned.action.type) || null,
      hasCancelPlan: !!(planned && planned.action && planned.action.cancelPlan),
      cancelFollowUp: (planned && planned.action && planned.action.cancelPlan && planned.action.cancelPlan.followUp) || null,
      smartCancelPlanned,
      smartCancelNoFollowUp,
      uiExecutedFollowUpStrike: strikeCalled,
      uiClearedCancelPlan,
    };
  })()`);

  assert.equal(res.plannedActionType, 'boost');
  assert.equal(res.hasCancelPlan, true);
  assert.equal(res.cancelFollowUp, 'strike');
  assert.equal(res.smartCancelPlanned, true);
  assert.equal(res.smartCancelNoFollowUp, false);
  assert.equal(res.uiExecutedFollowUpStrike, true);
  assert.equal(res.uiClearedCancelPlan, true);
});

test('Wild Swing EV samples true remaining deck and respects knownTopCard', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    evPureOffenseDeck: number;
    evAllBlockDeck: number;
    evKnownTopSweep: number;
    evKnownTopBlock: number;
  }>(`(() => {
    const e = new Engine('leo', 'ky');
    const leo = e.P('p1'), ky = e.P('p2');
    leo.pos = 4; ky.pos = 5; // dist 1
    ky.hand = ky.deck.splice(0, 4);
    const oppPublic = publicInfoOf(ky);
    const mb = e.activeBoostMods(leo);
    const ob = boostModsFromKeys([]);
    const answers = ky.hand.map(c => ({ card: c }));
    const oppMix = answers.map(() => 1 / answers.length);
    const sweeps = leo.deck.filter(c => c.key === 'gg_sweep' || c.key === 'gg_grasp');
    const blocks = leo.deck.filter(c => c.key === 'gg_block');

    const evPureOffenseDeck = wildSwingExpectedValue({
      myCharacterKey: 'leo', myPos: leo.pos, mb, answers, oppMix, oppPublic, ob,
      iAmInitiator: true, myExceeded: false, oppExceeded: false, myGaugeCount: 0,
      rng: () => 0.5, meDeck: sweeps,
    });
    const evAllBlockDeck = wildSwingExpectedValue({
      myCharacterKey: 'leo', myPos: leo.pos, mb, answers, oppMix, oppPublic, ob,
      iAmInitiator: true, myExceeded: false, oppExceeded: false, myGaugeCount: 0,
      rng: () => 0.5, meDeck: blocks,
    });
    const evKnownTopSweep = wildSwingExpectedValue({
      myCharacterKey: 'leo', myPos: leo.pos, mb, answers, oppMix, oppPublic, ob,
      iAmInitiator: true, myExceeded: false, oppExceeded: false, myGaugeCount: 0,
      rng: () => 0.5, meDeck: blocks, knownTopCard: sweeps[0],
    });
    const evKnownTopBlock = wildSwingExpectedValue({
      myCharacterKey: 'leo', myPos: leo.pos, mb, answers, oppMix, oppPublic, ob,
      iAmInitiator: true, myExceeded: false, oppExceeded: false, myGaugeCount: 0,
      rng: () => 0.5, meDeck: sweeps, knownTopCard: blocks[0],
    });
    return { evPureOffenseDeck, evAllBlockDeck, evKnownTopSweep, evKnownTopBlock };
  })()`);

  assert.ok(res.evPureOffenseDeck > res.evAllBlockDeck + 1, `Purged offense deck (${res.evPureOffenseDeck}) should beat all-Block deck (${res.evAllBlockDeck})`);
  assert.ok(res.evKnownTopSweep > res.evKnownTopBlock + 1, `Known top offensive card (${res.evKnownTopSweep}) should beat known top Block (${res.evKnownTopBlock})`);
});

test('Opening Mulligan implements Reverse Mulligan (Leo/I-No), Key Pieces (Happy Chaos/Leo), and Range Diversity (Faust)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    leoKeepsBlock: boolean;
    inoKeepsBlock: boolean;
    leoBlockScore: number;
    solBlockScore: number;
    hcKeepsCheapShot: boolean;
    leoKeepsGravierte: boolean;
    faustDiverseHigher: boolean;
  }>(`(() => {
    const eLeo = new Engine('leo', 'ky');
    const leo = eLeo.P('p1');
    const leoBlock = leo.deck.find(c => c.key === 'gg_block');
    const leoGrav = leo.deck.find(c => c.key === 'gravierte_würde');
    const leoSlash = leo.deck.find(c => c.key === 'gg_slash');
    const leoDust = leo.deck.find(c => c.key === 'gg_dust');
    const leoHand = [leoBlock, leoGrav, leoSlash, leoDust];
    const leoSetAside = chooseMulliganSetAside(leoHand, () => 0.5, 0, 'leo');

    const eIno = new Engine('ino', 'ky');
    const ino = eIno.P('p1');
    const inoBlock = ino.deck.find(c => c.key === 'gg_block');
    const inoHand = [inoBlock, ...ino.deck.filter(c => c.key !== 'gg_block').slice(0, 4)];
    const inoSetAside = chooseMulliganSetAside(inoHand, () => 0.5, 0, 'ino');

    const eHc = new Engine('happychaos', 'ky');
    const hc = eHc.P('p1');
    const cheapShot = hc.deck.find(c => c.key === 'hc_cheap_shot');
    const hcHand = [cheapShot, ...hc.deck.filter(c => c.key === 'gg_block' || c.key === 'gg_dust').slice(0, 4)];
    const hcSetAside = chooseMulliganSetAside(hcHand, () => 0.5, 0, 'happychaos');

    const eFaust = new Engine('faust', 'ky');
    const faust = eFaust.P('p1');
    const c1a = faust.deck.find(c => c.range && c.range[0] === 1 && c.range[1] === 1);
    const c1b = faust.deck.find(c => c.uid !== c1a.uid && c.range && c.range[0] === 1 && c.range[1] === 1);
    const cFar = faust.deck.find(c => c.range && c.range[1] >= 4);
    const dupHand = [c1a, c1b, cFar];
    const uniqueHand = [c1b, cFar];
    const scoreDupClose = scoreMulliganCard(c1b, 'faust', dupHand);
    const scoreUniqueClose = scoreMulliganCard(c1b, 'faust', uniqueHand);

    return {
      leoKeepsBlock: !leoSetAside.includes(leoBlock.uid),
      inoKeepsBlock: !inoSetAside.includes(inoBlock.uid),
      leoBlockScore: scoreMulliganCard(leoBlock, 'leo', leoHand),
      solBlockScore: scoreMulliganCard(leoBlock, 'sol', leoHand),
      hcKeepsCheapShot: !hcSetAside.includes(cheapShot.uid),
      leoKeepsGravierte: !leoSetAside.includes(leoGrav.uid),
      faustDiverseHigher: scoreUniqueClose > scoreDupClose,
    };
  })()`);

  assert.equal(res.leoKeepsBlock, true, 'Leo should keep Block via Reverse Mulligan');
  assert.equal(res.inoKeepsBlock, true, 'I-No should keep Block via Reverse Mulligan');
  assert.ok(res.leoBlockScore > res.solBlockScore + 1.5, 'Leo should value Block higher in mulligan than Sol');
  assert.equal(res.hcKeepsCheapShot, true, 'Happy Chaos should keep Cheap Shot');
  assert.equal(res.leoKeepsGravierte, true, 'Leo should keep Gravierte Wurde');
  assert.equal(res.faustDiverseHigher, true, 'Faust should prefer unique range-band coverage over duplicate range');
});

test('MRV Force picker protects Jack-O Gauge Armory, Happy Chaos 1G Ultras, Nagoriyuki Normals, and decays under lethal emergency', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    jackoKeptGaugeContinuous: boolean;
    hcProtectedUltraNormally: boolean;
    hcSpentUltraInEmergency: boolean;
    nagoKeptNormalPreReshuffle: boolean;
    lastCopyProtected: boolean;
  }>(`(() => {
    // 1. Jack-O: Gauge Continuous Boost should be protected over hand filler
    const eJ = new Engine('jacko', 'ky');
    const jacko = eJ.P('p1');
    const contCard = jacko.deck.find(c => c.boost && c.boost.continuous);
    const fillerCard = jacko.deck.find(c => c.uid !== contCard.uid && c.type === 'normal' && !(c.boost && c.boost.continuous));
    jacko.gauge = [contCard];
    jacko.hand = [fillerCard];
    const pickedJ = pickForceCardsMRV(jacko, 1, [], { dist: 3, lethalEmergency: false });
    const jackoKeptGaugeContinuous = Array.isArray(pickedJ) && !pickedJ.includes(contCard.uid) && pickedJ.includes(fillerCard.uid);

    // 2. Happy Chaos: Protect 1G Ultra normally, spend it in lethal emergency
    const eH = new Engine('happychaos', 'ky');
    const hc = eH.P('p1');
    const ultra1G = hc.deck.find(c => c.type === 'ultra' && (c.gaugeCost || 0) <= 1);
    const f1 = hc.deck.find(c => c.key === 'gg_block');
    const f2 = hc.deck.find(c => c.key === 'gg_dust');
    hc.hand = [ultra1G, f1, f2];
    hc.gauge = [];
    const pickedHcNormal = pickForceCardsMRV(hc, 2, [], { dist: 2, lethalEmergency: false });
    const pickedHcEmerg = pickForceCardsMRV(hc, 2, [], { dist: 2, lethalEmergency: true });
    const hcProtectedUltraNormally = Array.isArray(pickedHcNormal) && !pickedHcNormal.includes(ultra1G.uid);
    const hcSpentUltraInEmergency = Array.isArray(pickedHcEmerg) && pickedHcEmerg.includes(ultra1G.uid);

    // 3. Nagoriyuki: Protect Normals when deck is thinning pre-reshuffle
    const eN = new Engine('nagoriyuki', 'ky');
    const nago = eN.P('p1');
    nago.reshuffleUsed = false;
    const nagoNorm = nago.deck.find(c => c.type === 'normal' && c.key === 'gg_slash');
    const nagoSpec = nago.deck.find(c => c.type === 'special' && !(c.boost && c.boost.continuous));
    const nagoSpecDup = nago.deck.find(c => c.key === nagoSpec.key && c.uid !== nagoSpec.uid);
    nago.deck = [nagoSpecDup, ...nago.deck.filter(c => c.uid !== nagoNorm.uid && c.uid !== nagoSpec.uid && c.uid !== nagoSpecDup.uid).slice(0, 4)];
    nago.hand = [nagoNorm, nagoSpec];
    nago.gauge = [];
    const pickedN = pickForceCardsMRV(nago, 1, [], { dist: 6, lethalEmergency: false });
    const nagoKeptNormalPreReshuffle = Array.isArray(pickedN) && !pickedN.includes(nagoNorm.uid) && pickedN.includes(nagoSpec.uid);

    // 4. Last-copy cornerstone protection (gg_grasp SPD 7 is a cornerstone; gg_dust has duplicate in deck)
    const eS = new Engine('sol', 'ky');
    const sol = eS.P('p1');
    const dustCopies = sol.deck.filter(c => c.key === 'gg_dust');
    const graspCopies = sol.deck.filter(c => c.key === 'gg_grasp');
    sol.deck = sol.deck.filter(c => c.key !== 'gg_grasp' && c.uid !== dustCopies[0].uid);
    sol.hand = [graspCopies[0], dustCopies[0]];
    sol.gauge = [];
    const pickedS = pickForceCardsMRV(sol, 1, [], { dist: 6, lethalEmergency: false });
    const lastCopyProtected = Array.isArray(pickedS) && !pickedS.includes(graspCopies[0].uid) && pickedS.includes(dustCopies[0].uid);

    return {
      jackoKeptGaugeContinuous,
      hcProtectedUltraNormally,
      hcSpentUltraInEmergency,
      nagoKeptNormalPreReshuffle,
      lastCopyProtected,
    };
  })()`);

  assert.equal(res.jackoKeptGaugeContinuous, true, 'Jack-O should protect Continuous Boost in Gauge');
  assert.equal(res.hcProtectedUltraNormally, true, 'Happy Chaos should protect 1G Ultra normally');
  assert.equal(res.hcSpentUltraInEmergency, true, 'Happy Chaos should spend 2-Force Ultra in lethal emergency');
  assert.equal(res.nagoKeptNormalPreReshuffle, true, 'Nagoriyuki should protect Normals before reshuffle');
  assert.equal(res.lastCopyProtected, true, 'Last-copy speed/guard cornerstone should be protected');
});

test('Character-profile Exceed, Baiken low-hand feathering, and Faust dynamic Character Action scoring', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    nagoActionNotExceed: boolean;
    solPrefersReserveAfterExceed: boolean;
    baikenCompactHandBetter: boolean;
    faustActionHighWhenLowDiversityRichDeck: boolean;
  }>(`(() => {
    // 1. Nagoriyuki never voluntarily Exceeds (exceedIsPenalty)
    const eN = new Engine('nagoriyuki', 'ky');
    const nago = eN.P('p1'), ky = eN.P('p2');
    nago.pos = 3; ky.pos = 7;
    nago.gauge = nago.deck.splice(0, 5);
    nago.hand = nago.deck.splice(0, 4);
    ky.hand = ky.deck.splice(0, 4);
    const nagoAct = chooseAction({
      me: nago, mePublicFull: nago, oppPublic: publicInfoOf(ky),
      canExceed: eN.canExceed(nago), rng: () => 0.5, randomness: 0,
      myBoostMods: eN.activeBoostMods(nago), turnNumber: 3,
    });

    // 2. Sol prefers Exceeding with >= 1 Gauge remaining over 0 Gauge remaining
    const eS = new Engine('sol', 'ky');
    const sol = eS.P('p1'), sOpp = eS.P('p2');
    sol.hand = sol.deck.splice(0, 4);
    sOpp.hand = sOpp.deck.splice(0, 4);
    const sOppPub = publicInfoOf(sOpp);
    const sMods = eS.activeBoostMods(sol);
    const sCtx = buildPlanContext({ mePublicFull: sol, oppPublic: sOppPub, myBoostMods: sMods, rng: () => 0.5 });
    const root3 = planRootState(sol, sOppPub, sMods);
    const evEx0 = planEvaluate({ ...root3, exceeded: true, gauge: 0, exceededWithZeroReserve: true }, sCtx);
    const evEx1 = planEvaluate({ ...root3, exceeded: true, gauge: 1, exceededWithZeroReserve: false }, sCtx);

    // 3. Baiken prefers compact hand (3 cards) over bloated hand (6 cards)
    const eB = new Engine('baiken', 'ky');
    const baiken = eB.P('p1'), bOpp = eB.P('p2');
    baiken.hand = baiken.deck.splice(0, 3);
    bOpp.hand = bOpp.deck.splice(0, 4);
    const bOppPub = publicInfoOf(bOpp);
    const bMods = eB.activeBoostMods(baiken);
    const bCtx = buildPlanContext({ mePublicFull: baiken, oppPublic: bOppPub, myBoostMods: bMods, rng: () => 0.5 });
    const rootB = planRootState(baiken, bOppPub, bMods);
    const evB3 = planEvaluate({ ...rootB, hand: 3 }, bCtx);
    const evB6 = planEvaluate({ ...rootB, hand: 6 }, bCtx);

    // 4. Faust dynamic Character Action scoring: higher with diverse range bands + rich boost deck + healthy HP vs single-range + empty boost deck + low HP Bomb risk
    const eF = new Engine('faust', 'ky');
    const faust = eF.P('p1'), fOpp = eF.P('p2');
    faust.pos = 3; fOpp.pos = 7;
    const diverseCards = [
      faust.deck.find(c => c.range && c.range[0] === 1 && c.range[1] === 1),
      faust.deck.find(c => c.range && c.range[0] <= 3 && c.range[1] >= 2 && c.range[1] < 4),
      faust.deck.find(c => c.range && c.range[1] >= 4),
    ].filter(Boolean);
    const richContDeck = faust.deck.filter(c => c.boost && c.boost.continuous);
    const scoreRich = scoreCharacterAction('faust', {
      mePublicFull: { ...faust, life: 26, hand: diverseCards, deck: richContDeck },
      dist: 4, life: 26, handCount: diverseCards.length, inRangeCount: 1,
    });
    const sameRangeCards = faust.deck.filter(c => c.range && c.range[0] === 1 && c.range[1] === 1).slice(0, 3);
    const nonContDeck = faust.deck.filter(c => !(c.boost && c.boost.continuous));
    const scorePoor = scoreCharacterAction('faust', {
      mePublicFull: { ...faust, life: 4, hand: sameRangeCards, deck: nonContDeck },
      dist: 4, life: 4, handCount: sameRangeCards.length, inRangeCount: 0,
    });

    return {
      nagoActionNotExceed: nagoAct.type !== 'exceed',
      solPrefersReserveAfterExceed: evEx1 > evEx0 + 1.0,
      baikenCompactHandBetter: evB3 > evB6,
      faustActionHighWhenLowDiversityRichDeck: scoreRich > scorePoor + 0.5,
    };
  })()`);

  assert.equal(res.nagoActionNotExceed, true);
  assert.equal(res.solPrefersReserveAfterExceed, true);
  assert.equal(res.baikenCompactHandBetter, true);
  assert.equal(res.faustActionHighWhenLowDiversityRichDeck, true);
});

test('Cancel move direction, opponentCannotMove planner/native gating, and driveStrikeGen oppBoostMods use valid shapes', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    cancelMoveDirAdvances: boolean;
    cancelMoveDirRetreats: boolean;
    planDetectsOppCannotMove: boolean;
    nativeMoveBlockedWhenRooted: boolean;
    fallbackSkipsMoveWhenRooted: boolean;
  }>(`(() => {
    const gc = new GameController('ky', 'ryu', 'champion');
    const cpu = gc.ai(), human = gc.human();
    // Distance 5, CPU holds only Range 1 cards -> bestMoveTarget is 1 (< 5) -> must 'advance'
    human.pos = 1; cpu.pos = 6;
    cpu.hand = cpu.deck.filter(c => c.range && c.range[0] === 1 && c.range[1] === 1).slice(0, 3);
    const cancelMoveDirAdvances = gc.aiChooseCancelMoveDirection(cpu, human, 1) === 'advance';

    // Distance 1, CPU holds only Range 4+ cards -> bestMoveTarget > 1 -> must 'retreat'
    human.pos = 4; cpu.pos = 5;
    cpu.hand = cpu.deck.filter(c => c.range && c.range[0] >= 3).slice(0, 3);
    const cancelMoveDirRetreats = gc.aiChooseCancelMoveDirection(cpu, human, 1) === 'retreat';

    // opponentCannotMove active on human (nu_sword_dance)
    const e = new Engine('nu13', 'ryu');
    const nu = e.P('p1'), ryu = e.P('p2');
    nu.pos = 1; ryu.pos = 7; // dist 6
    const sd = nu.deck.find(c => c.key === 'nu_sword_dance');
    nu.boostsInPlay.push({ card: sd, ownerId: nu.id });
    ryu.hand = ryu.deck.filter(c => c.range && c.range[1] <= 2).slice(0, 3);
    const oppPub = publicInfoOf(nu);
    const planCtx = buildPlanContext({ mePublicFull: ryu, oppPublic: oppPub, myBoostMods: e.activeBoostMods(ryu), rng: () => 0.5 });
    const nativeMoveBlockedWhenRooted = !isNativeActionLegal({ type: 'move', targetSpace: 5 }, ryu, oppPub, false);
    const fallbackAct = chooseAction({
      me: ryu, mePublicFull: ryu, oppPublic: oppPub, canExceed: false,
      rng: () => 0.5, randomness: 0, myBoostMods: e.activeBoostMods(ryu), usePlanner: false,
    });

    return {
      cancelMoveDirAdvances,
      cancelMoveDirRetreats,
      planDetectsOppCannotMove: planCtx.oppCannotMove === true,
      nativeMoveBlockedWhenRooted,
      fallbackSkipsMoveWhenRooted: fallbackAct.type !== 'move',
    };
  })()`);

  assert.equal(res.cancelMoveDirAdvances, true);
  assert.equal(res.cancelMoveDirRetreats, true);
  assert.equal(res.planDetectsOppCannotMove, true);
  assert.equal(res.nativeMoveBlockedWhenRooted, true);
  assert.equal(res.fallbackSkipsMoveWhenRooted, true);
});

test('P1: Jack-O Gauge Armory spend order, set-time Force breakpoints (Anji/Ramlethal), and non-damage setup credit', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    jackoSpentPlainFirst: boolean;
    jackoKeptContinuousInGauge: boolean;
    ramPaysForRangeHit: boolean;
    ramAppliedSetTimeOption: boolean;
    anjiPaysWhenHelpful: boolean;
    whiffDodgeBetterThanNoImmunity: boolean;
    eddiePlacementCreditHigher: boolean;
  }>(`(() => {
    // 1. Jack-O spendGauge: spends non-continuous Gauge cards before continuous boosts
    const eJ = new Engine('jacko', 'ky');
    const jacko = eJ.P('p1');
    const contCards = jacko.deck.filter(c => c.boost && c.boost.continuous).slice(0, 2);
    const plainCards = jacko.deck.filter(c => !(c.boost && c.boost.continuous)).slice(0, 2);
    // Put continuous cards at the end (where naive pop/slice would spend them first)
    jacko.gauge = [plainCards[0], plainCards[1], contCards[0], contCards[1]];
    const spent = eJ.spendGauge(jacko, 2);
    const jackoSpentPlainFirst = spent.every(c => !(c.boost && c.boost.continuous));
    const jackoKeptContinuousInGauge = jacko.gauge.length === 2 && jacko.gauge.every(c => !!(c.boost && c.boost.continuous));

    // 2. Ramlethal setTimeOption (+1 Max Range for 2 Force): turns a whiff at Range 4 (after Close 2 -> R2) into a hit
    const eR = new Engine('ramlethal', 'ky');
    const ram = eR.P('p1'), kyR = eR.P('p2');
    ram.pos = 1; kyR.pos = 5; // dist 4 -> gg_slash (Before: Close 2, Range [1, 1]) whiffs at R2 without +1 RNG
    ram.exceeded = true; // +1 RNG and +1 POW
    const r2Card = ram.deck.find(c => c.key === 'gg_slash');
    const fodder = ram.deck.filter(c => c.uid !== r2Card.uid && c.key === 'gg_dust').concat(
      ram.deck.filter(c => c.uid !== r2Card.uid && c.key === 'gg_block')
    ).slice(0, 3);
    ram.hand = [r2Card, ...fodder];
    ram.gauge = [];
    kyR.hand = kyR.deck.filter(c => c.key === 'gg_block').slice(0, 2);
    const ramDecision = shouldPaySetTimeOption({
      player: ram, oppPublic: publicInfoOf(kyR), card: r2Card, isInitiator: true,
      boostMods: eR.activeBoostMods(ram), rng: () => 0.5,
    });
    const ramAppliedSetTimeOption = ramDecision.pay
      ? eR.applySetTimeOption(ram, kyR, r2Card, ramDecision.forceUids)
      : false;

    // 3. Anji setTimeOption (+1 Force for -1 SPD and +2 GRD): turns stun (GRD 3 vs POW 4) into a +4 counter-hit
    const eA = new Engine('anji', 'ryu');
    const anji = eA.P('p1'), ryuA = eA.P('p2');
    anji.pos = 4; ryuA.pos = 5; // dist 1
    anji.life = 14;
    anji.exceeded = false;
    const anjiStrike = anji.deck.find(c => c.key === 'anji_rin'); // Range [1, 2], POW 4, SPD 3, GRD 3
    const anjiFodder = anji.deck.filter(c => c.uid !== anjiStrike.uid && c.key === 'gg_dust').slice(0, 2);
    anji.hand = [anjiStrike, ...anjiFodder];
    anji.gauge = [];
    // Narrow Ryu's unseen pool to shoryuken_ryu (POW 4, SPD 5, no push) so Anji's +2 GRD strictly prevents stun
    ryuA.discard = ryuA.deck.filter(c => c.key !== 'shoryuken_ryu');
    ryuA.deck = ryuA.deck.filter(c => c.key === 'shoryuken_ryu');
    ryuA.hand = ryuA.deck.splice(0, 1);
    const anjiDecision = shouldPaySetTimeOption({
      player: anji, oppPublic: publicInfoOf(ryuA), card: anjiStrike, isInitiator: false,
      boostMods: eA.activeBoostMods(anji), rng: () => 0.5,
    });

    // 4. Non-damage setup credit: range-immune whiff/dodge vs unprotected whiff
    const whiffCard = { key: 'test_whiff', name: 'Test Whiff', type: 'special', range: [5, 6], pow: 4, spd: 5, arm: 0, grd: 0 };
    const oppAtk = { key: 'gg_sweep', name: 'Sweep', type: 'normal', range: [1, 3], pow: 6, spd: 2, arm: 0, grd: 6 };
    const dNoImm = evalMatchupDetail({
      myCard: whiffCard, myPos: 4, myBoostMods: boostModsFromKeys([]),
      oppCard: oppAtk, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myExceeded: false, oppExceeded: false,
      myCharacterKey: 'ky', oppCharacterKey: 'sol',
    });
    const dWithImm = evalMatchupDetail({
      myCard: whiffCard, myPos: 4, myBoostMods: { ...boostModsFromKeys([]), rangeImmuneRanges: [1, 2, 3] },
      oppCard: oppAtk, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myExceeded: false, oppExceeded: false,
      myCharacterKey: 'ky', oppCharacterKey: 'sol',
    });

    // 5. Zato-1 Eddie placement credit: Normals place Eddie in the After step when Eddie is off-board
    const eZ = new Engine('zato1', 'ky');
    const zato = eZ.P('p1');
    const zatoNormal = zato.deck.find(c => c.key === 'gg_sweep');
    const zNoEddie = evalMatchupDetail({
      myCard: zatoNormal, myPos: 1, myBoostMods: boostModsFromKeys([]),
      oppCard: oppAtk, oppPos: 7, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myExceeded: false, oppExceeded: false,
      myCharacterKey: 'zato1', oppCharacterKey: 'ky',
      eddiePositions: { mine: null, theirs: null },
    });
    const zHasEddie = evalMatchupDetail({
      myCard: zatoNormal, myPos: 1, myBoostMods: boostModsFromKeys([]),
      oppCard: oppAtk, oppPos: 7, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myExceeded: false, oppExceeded: false,
      myCharacterKey: 'zato1', oppCharacterKey: 'ky',
      eddiePositions: { mine: 5, theirs: null },
    });

    return {
      jackoSpentPlainFirst,
      jackoKeptContinuousInGauge,
      ramPaysForRangeHit: ramDecision.pay === true && Array.isArray(ramDecision.forceUids) && ramDecision.forceUids.length === 2,
      ramAppliedSetTimeOption,
      anjiPaysWhenHelpful: anjiDecision.pay === true,
      whiffDodgeBetterThanNoImmunity: dWithImm.value > dNoImm.value + 1.0,
      eddiePlacementCreditHigher: zNoEddie.value > zHasEddie.value + 1.0,
    };
  })()`);

  assert.equal(res.jackoSpentPlainFirst, true);
  assert.equal(res.jackoKeptContinuousInGauge, true);
  assert.equal(res.ramPaysForRangeHit, true);
  assert.equal(res.ramAppliedSetTimeOption, true);
  assert.equal(res.anjiPaysWhenHelpful, true);
  assert.equal(res.whiffDodgeBetterThanNoImmunity, true);
  assert.equal(res.eddiePlacementCreditHigher, true);
});

test('P1/P2: Secondary boost choosers (Area Shift, Move, optionalForceSpend, Deck Look) and Classic handLikelihood tells', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    areaShiftPullsForGauge: boolean;
    zonerPushesAtDist2: boolean;
    moveDirAdvancesForRushdown: boolean;
    optSpendDrawsUnderCap: boolean;
    optSpendRespectsMaxHandCap: boolean;
    optSpendZeroOnUnconditionalTriggerStrike: boolean;
    deckLookPicksBestStrike: boolean;
    leoBlockHigherThanSol: boolean;
    cancelCommittedFavorsPostDist: boolean;
    passiveBatteryPreservesInRange: boolean;
    engineRecordsBoostAndCancelObs: boolean;
  }>(`(() => {
    // 1. Area Shift (gg_cross) at dist 1 with R1 hand -> pulls opponent past you for +1 Gauge
    const eS = new Engine('sol', 'ky');
    const sol = eS.P('p1'), ky = eS.P('p2');
    sol.pos = 4; ky.pos = 5; // dist 1
    const areaShift = sol.deck.find(c => c.key === 'gg_cross');
    const r1Cards = sol.deck.filter(c => c.uid !== areaShift.uid && c.key !== 'gg_dive' && c.range && c.range[0] === 1 && c.range[1] === 1).slice(0, 3);
    sol.hand = [areaShift, ...r1Cards];
    const areaShiftPullsForGauge = chooseBoostPushPullDirection({ player: sol, oppPublic: publicInfoOf(ky), card: areaShift }) === 'pull';

    // 2. Zoner (Axl) at dist 2 with Range 4+ cards -> pushes opponent away
    const eAxl = new Engine('axl', 'ky');
    const axl = eAxl.P('p1'), kyA = eAxl.P('p2');
    axl.pos = 2; kyA.pos = 4; // dist 2
    const axlCross = axl.deck.find(c => c.key === 'gg_cross');
    const farCards = axl.deck.filter(c => c.uid !== axlCross.uid && c.range && c.range[0] >= 3).slice(0, 3);
    axl.hand = [axlCross, ...farCards];
    const zonerPushesAtDist2 = chooseBoostPushPullDirection({ player: axl, oppPublic: publicInfoOf(kyA), card: axlCross }) === 'push';

    // 3. chooseBoostMoveDirection advances for rushdown at dist 5
    sol.pos = 1; ky.pos = 6;
    const moveDirAdvancesForRushdown = chooseBoostMoveDirection({ player: sol, oppPublic: publicInfoOf(ky), card: areaShift }) === 'advance';

    // 4. chooseOptionalBoostForceSpend: draw-2 boost spends under cap, stops at maxHandSize, and returns [] for unconditional triggersStrike
    const eRam = new Engine('ramlethal', 'ky');
    const ram = eRam.P('p1'), kyR = eRam.P('p2');
    const agresa = ram.deck.find(c => c.key === 'ram_agresa_ordono');
    const cheapNormals = [
      ram.deck.find(c => c.key === 'gg_dust'),
      ram.deck.find(c => c.key === 'gg_block'),
    ];
    ram.hand = [agresa, ...cheapNormals];
    ram.gauge = [];
    const spentUnderCap = chooseOptionalBoostForceSpend({ player: ram, oppPublic: publicInfoOf(kyR), card: agresa });
    const optSpendDrawsUnderCap = spentUnderCap.length >= 1;

    // Fill hand to maxHandSize (7 remaining after playing agresa) -> must return []
    const fullHandFiller = ram.deck.filter(c => c.uid !== agresa.uid).slice(0, 7);
    ram.hand = [agresa, ...fullHandFiller];
    const spentAtCap = chooseOptionalBoostForceSpend({ player: ram, oppPublic: publicInfoOf(kyR), card: agresa });
    const optSpendRespectsMaxHandCap = spentAtCap.length === 0;

    // Unconditional triggersStrike (gold_bt_hurl) -> zero extra spend
    const eGl = new Engine('goldlewis', 'ky');
    const gl = eGl.P('p1'), kyG = eGl.P('p2');
    const hurl = gl.deck.find(c => c.key === 'gold_bt_hurl');
    gl.hand = [hurl, ...gl.deck.filter(c => c.uid !== hurl.uid).slice(0, 3)];
    const optSpendZeroOnUnconditionalTriggerStrike = chooseOptionalBoostForceSpend({ player: gl, oppPublic: publicInfoOf(kyG), card: hurl }).length === 0;

    // 5. chooseDeckLookAction (Axl Sickle Storm) picks lethal/in-range Strike over alwaysMiss Block
    axl.pos = 1; kyA.pos = 5; // dist 4
    const blockCard = axl.deck.find(c => c.key === 'gg_block');
    const longStrike = axl.deck.find(c => c.range && c.range[0] <= 4 && c.range[1] >= 4 && (c.pow || 0) >= 4);
    const deckLook = chooseDeckLookAction({
      player: axl, oppPublic: publicInfoOf(kyA), peeked: [blockCard, longStrike], rng: () => 0.5,
    });
    const deckLookPicksBestStrike = deckLook.chosenUid === longStrike.uid && deckLook.mode === 'strike';

    // 6. Classic handLikelihood: wildSwingDeckPurge + split boost tells + live Engine observation wiring
    const blockHand = [blockCard];
    const leoBlockW = handLikelihood(blockHand, [], boostModsFromKeys([]), 'leo');
    const solBlockW = handLikelihood(blockHand, [], boostModsFromKeys([]), 'sol');
    const leoBlockHigherThanSol = leoBlockW > solBlockW * 1.5;

    const r1Hand = [sol.deck.find(c => c.key === 'gg_grasp')];
    const r5Hand = [axl.deck.find(c => c.range && c.range[0] >= 4)];
    const wCancelR1 = handLikelihood(r1Hand, [{ type: 'boost', dist: 4, postBoostDist: 1, cardKey: 'gg_dive', isCancelable: true, canceled: true }], boostModsFromKeys([]), 'sol');
    const wCancelR5 = handLikelihood(r5Hand, [{ type: 'boost', dist: 4, postBoostDist: 1, cardKey: 'gg_dive', isCancelable: true, canceled: true }], boostModsFromKeys([]), 'sol');
    const cancelCommittedFavorsPostDist = wCancelR1 > wCancelR5;

    const wBatteryR1 = handLikelihood(r1Hand, [{ type: 'boost', dist: 1, cardKey: 'gg_dust', isCancelable: true, canceled: false }], boostModsFromKeys([]), 'sol');
    const passiveBatteryPreservesInRange = wBatteryR1 >= 1.0;

    // Live Engine playBoost + triggerOnCancelHooks observation metadata (gg_slash = Dash: Advance 3)
    const eObs = new Engine('sol', 'ky');
    const p1 = eObs.P('p1'), p2 = eObs.P('p2');
    p1.pos = 2; p2.pos = 6;
    const dash = p1.deck.find(c => c.key === 'gg_slash');
    p1.hand = [dash];
    p1.gauge = p1.deck.splice(0, 2);
    eObs.playBoost(p1, p2, dash.uid, []);
    const obsBeforeCancel = { ...p1.aiObs[p1.aiObs.length - 1] };
    eObs.triggerOnCancelHooks(p1, p2);
    const obsAfterCancel = p1.aiObs[p1.aiObs.length - 1];
    const engineRecordsBoostAndCancelObs =
      obsBeforeCancel.type === 'boost' &&
      obsBeforeCancel.cardKey === 'gg_slash' &&
      obsBeforeCancel.isCancelable === true &&
      obsBeforeCancel.canceled === false &&
      obsBeforeCancel.postBoostDist === 1 &&
      obsAfterCancel.canceled === true;

    return {
      areaShiftPullsForGauge,
      zonerPushesAtDist2,
      moveDirAdvancesForRushdown,
      optSpendDrawsUnderCap,
      optSpendRespectsMaxHandCap,
      optSpendZeroOnUnconditionalTriggerStrike,
      deckLookPicksBestStrike,
      leoBlockHigherThanSol,
      cancelCommittedFavorsPostDist,
      passiveBatteryPreservesInRange,
      engineRecordsBoostAndCancelObs,
    };
  })()`);

  assert.equal(res.areaShiftPullsForGauge, true);
  assert.equal(res.zonerPushesAtDist2, true);
  assert.equal(res.moveDirAdvancesForRushdown, true);
  assert.equal(res.optSpendDrawsUnderCap, true);
  assert.equal(res.optSpendRespectsMaxHandCap, true);
  assert.equal(res.optSpendZeroOnUnconditionalTriggerStrike, true);
  assert.equal(res.deckLookPicksBestStrike, true);
  assert.equal(res.leoBlockHigherThanSol, true);
  assert.equal(res.cancelCommittedFavorsPostDist, true);
  assert.equal(res.passiveBatteryPreservesInRange, true);
  assert.equal(res.engineRecordsBoostAndCancelObs, true);
});


