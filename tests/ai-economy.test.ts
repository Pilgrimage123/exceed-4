import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const HTML_PATH = path.join(ROOT, 'exceed_poc.html');

function createDomStub() {
  const elements = new Map<string, Record<string, unknown>>();
  const makeEl = (id = ''): Record<string, unknown> => ({
    id,
    innerHTML: '',
    textContent: '',
    value: '',
    disabled: false,
    open: false,
    className: '',
    dataset: {},
    style: {},
    children: [],
    classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
    appendChild: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    setAttribute: () => {},
    getAttribute: () => null,
    removeAttribute: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    focus: () => {},
    blur: () => {},
    click: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 40, right: 100, bottom: 40 }),
  });
  const getOrCreate = (id: string) => {
    let el = elements.get(id);
    if (!el) {
      el = makeEl(id);
      elements.set(id, el);
    }
    return el;
  };
  return {
    window: {
      addEventListener: () => {},
      removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      requestAnimationFrame: (fn: () => void) => setTimeout(fn, 0),
      cancelAnimationFrame: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
      innerWidth: 1440,
      innerHeight: 900,
    },
    document: {
      body: makeEl('body'),
      documentElement: makeEl('html'),
      getElementById: (id: string) => getOrCreate(id),
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: (tag: string) => makeEl(tag),
      addEventListener: () => {},
      removeEventListener: () => {},
    },
  };
}

function loadGameSandbox() {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const scriptMatches = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
  const bundleCode = scriptMatches.map(m => m[1]).join('\n;\n');
  const dom = createDomStub();
  const sandbox: Record<string, unknown> = {
    console,
    Math,
    Date,
    JSON,
    Array,
    Object,
    Map,
    Set,
    Number,
    String,
    Boolean,
    RegExp,
    Error,
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    window: dom.window,
    document: dom.document,
    localStorage: dom.window.localStorage,
    navigator: { userAgent: 'node-test' },
    location: { search: '', href: 'http://localhost/' },
    HTMLElement: class {},
    performance: { now: () => Date.now() },
  };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(bundleCode, ctx);
  return {
    evalExpr<T>(expr: string): T {
      return vm.runInContext(expr, ctx) as T;
    },
  };
}

test('Fix 1: Hand-limit spillover discount, EX-pair protection, unaffordable Ultra 2-Force pitch, and Gauge arbitrage', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    spilloverPrefersHandOverScarceGauge: boolean;
    surplusGaugeBeatsThinLiveHand: boolean;
    exPairProtectedOverFiller: boolean;
    unaffordableUltraPitchedAsTwoForce: boolean;
    gaugeUltraWorthTwoForce: boolean;
    coachGaugeUltraWorthTwoForce: boolean;
  }>(`(() => {
    // 1. Hand-limit spillover: 7 cards in hand + 2 scarce Exceed Gauge -> prefer pitching hand spillover over Gauge
    const e1 = new Engine('ryu', 'ken');
    const p1 = e1.P('p1');
    const handCards = p1.deck.filter(c => c.type === 'normal').slice(0, 7);
    const gaugeCards = p1.deck.filter(c => c.type === 'normal' && !handCards.includes(c)).slice(0, 2);
    p1.hand = handCards;
    p1.gauge = gaugeCards;
    p1.exceeded = false;
    const pickSpill = pickForceCardsMRV(p1, 1, [], { dist: 6, afterEndTurnDraw: true });
    const spilloverPrefersHandOverScarceGauge = Array.isArray(pickSpill) && pickSpill.length === 1 &&
      p1.hand.some(c => c.uid === pickSpill[0]);

    // 2. Surplus Gauge vs thin live hand: Exceeded with 3 surplus Gauge + 3 in-range hand cards -> prefer Gauge
    const e2 = new Engine('ryu', 'ken');
    const p2 = e2.P('p1');
    p2.exceeded = true;
    const sweep1 = p2.deck.find(c => c.key === 'sweep');
    const cross1 = p2.deck.find(c => c.key === 'cross');
    const assault1 = p2.deck.find(c => c.key === 'assault');
    const gNorms = p2.deck.filter(c => c.type === 'normal' && ![sweep1, cross1, assault1].includes(c)).slice(0, 3);
    p2.hand = [sweep1, cross1, assault1];
    p2.gauge = gNorms;
    const pickSurplus = pickForceCardsMRV(p2, 1, [], { dist: 2, afterEndTurnDraw: true });
    const surplusGaugeBeatsThinLiveHand = Array.isArray(pickSurplus) && pickSurplus.length === 1 &&
      p2.gauge.some(c => c.uid === pickSurplus[0]);

    // 3. Live EX pair protection: holding 2x Cross + 1x Grasp at Range 5 (all out of range) -> pitch non-pair Grasp, keep EX Cross pair
    const e3 = new Engine('ryu', 'ken');
    const p3 = e3.P('p1');
    const crosses = p3.deck.filter(c => c.key === 'cross').slice(0, 2);
    const grasps = p3.deck.filter(c => c.key === 'grasp').slice(0, 2);
    p3.deck = p3.deck.filter(c => c.uid !== crosses[0].uid && c.uid !== crosses[1].uid && c.uid !== grasps[0].uid);
    p3.hand = [crosses[0], crosses[1], grasps[0]]; // grasp has 2nd copy in deck so not last-copy cornerstone
    p3.gauge = [];
    const pickEx = pickForceCardsMRV(p3, 1, [], { dist: 5 });
    const exPairProtectedOverFiller = Array.isArray(pickEx) && pickEx[0] === grasps[0].uid;

    // 4. Unaffordable 4G Ultra in hand at 0 Gauge: pitching it for 2 Force beats burning 2 playable Normals
    const e4 = new Engine('ryu', 'ken');
    const p4 = e4.P('p1');
    const ultra4g = p4.deck.find(c => c.type === 'ultra' && (c.gaugeCost || 0) >= 3);
    const nA = p4.deck.find(c => c.key === 'sweep');
    const nB = p4.deck.find(c => c.key === 'cross');
    p4.hand = [ultra4g, nA, nB];
    p4.gauge = [];
    const pickUltra = pickForceCardsMRVWithCost(p4, 2, [], { dist: 2, afterEndTurnDraw: true });
    const unaffordableUltraPitchedAsTwoForce = !!pickUltra && pickUltra.uids.length === 1 &&
      pickUltra.uids[0] === ultra4g.uid && pickUltra.totalForce === 2;

    // 5. Gauge Ultra accurately counts as 2 Force (matching engine.forceValueOfCard)
    const e5 = new Engine('ryu', 'ken');
    const p5 = e5.P('p1');
    p5.exceeded = true;
    const gUltra = p5.deck.find(c => c.type === 'ultra');
    p5.hand = [];
    p5.gauge = [gUltra];
    const pickGUltra = pickForceCardsMRVWithCost(p5, 2, [], { dist: 2 });
    const gaugeUltraWorthTwoForce = !!pickGUltra && pickGUltra.uids.length === 1 &&
      pickGUltra.uids[0] === gUltra.uid && pickGUltra.totalForce === 2;

    const coachPick = coachPickLowestCostCards(p5, 1, { pool: 'hand_and_gauge', dist: 2 });
    const coachGaugeUltraWorthTwoForce = coachPick.totalForce === 2;

    return {
      spilloverPrefersHandOverScarceGauge,
      surplusGaugeBeatsThinLiveHand,
      exPairProtectedOverFiller,
      unaffordableUltraPitchedAsTwoForce,
      gaugeUltraWorthTwoForce,
      coachGaugeUltraWorthTwoForce,
    };
  })()`);

  assert.equal(res.spilloverPrefersHandOverScarceGauge, true, 'At 7-card hand limit, should spend hand spillover over scarce Exceed Gauge');
  assert.equal(res.surplusGaugeBeatsThinLiveHand, true, 'With surplus Gauge and a thin live hand, should spend Gauge over live hand cards');
  assert.equal(res.exPairProtectedOverFiller, true, 'Live EX pair in hand should be protected over non-pair filler');
  assert.equal(res.unaffordableUltraPitchedAsTwoForce, true, 'Unaffordable 4G Ultra should be pitched as 2 Force instead of two playable Normals');
  assert.equal(res.gaugeUltraWorthTwoForce, true, 'Gauge Ultra should pay 2 Force in pickForceCardsMRVWithCost');
  assert.equal(res.coachGaugeUltraWorthTwoForce, true, 'Gauge Ultra should report 2 Force in coachPickLowestCostCards');
});

test('Fix 1: Dynamic Change Cards plans (CC1-CC4, Ultra-pitch, Gauge-burn, & post-reshuffle deck safety)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    hasUltraPitchPlan: boolean;
    hasDeepDeadSculptCC3: boolean;
    hasSurplusGaugeBurn: boolean;
    blocksUnsafeReshuffleCC: boolean;
    guileGaugeBonusPlanCounted: boolean;
    plannerAppliesGaugeBurnCleanly: boolean;
  }>(`(() => {
    const emptyMods = boostModsFromKeys([]);

    // 1. Unaffordable Ultra + 3 dead short-range cards at Range 6 -> generates ultra_pitch AND deep CC3/CC4 sculpt
    const e1 = new Engine('ryu', 'ken');
    const p1 = e1.P('p1'), opp1 = e1.P('p2');
    p1.pos = 1; opp1.pos = 7; // dist 6
    const u4 = p1.deck.find(c => c.type === 'ultra' && (c.gaugeCost || 0) >= 3);
    const dead1 = p1.deck.find(c => c.key === 'grasp');
    const dead2 = p1.deck.find(c => c.key === 'assault');
    const dead3 = p1.deck.find(c => c.key === 'dive');
    p1.hand = [u4, dead1, dead2, dead3];
    p1.gauge = [];
    const plans1 = buildChangeCardsPlans(p1, 6, emptyMods, publicInfoOf(opp1));
    const hasUltraPitchPlan = plans1.some(p => p._tag === 'ultra_pitch' && p.n === 1 && p.forceValue === 2 && p.uids[0] === u4.uid);
    const hasDeepDeadSculptCC3 = plans1.some(p => p.n >= 3 && p.deadReplaced >= 3);

    // 2. Exceeded with 3 surplus Gauge & thin 3-card hand -> offers pure surplus gauge_burn plan (0 hand spent)
    const e2 = new Engine('ryu', 'ken');
    const p2 = e2.P('p1'), opp2 = e2.P('p2');
    p2.exceeded = true;
    p2.pos = 3; opp2.pos = 5; // dist 2
    const hCards = [
      p2.deck.find(c => c.key === 'sweep'),
      p2.deck.find(c => c.key === 'cross'),
      p2.deck.find(c => c.key === 'focus'),
    ];
    const gCards = p2.deck.filter(c => c.type === 'normal' && !hCards.includes(c)).slice(0, 3);
    p2.hand = hCards;
    p2.gauge = gCards;
    const plans2 = buildChangeCardsPlans(p2, 2, emptyMods, publicInfoOf(opp2));
    const gaugeBurn = plans2.find(p => p._tag === 'gauge_burn' && p.handSpent === 0 && p.gaugeSpent >= 1);
    const hasSurplusGaugeBurn = !!gaugeBurn;

    // Verify planApplyMyAction models the gauge_burn plan accurately (hand grows, gauge decreases)
    const ctx2 = buildPlanContext({ mePublicFull: p2, oppPublic: publicInfoOf(opp2), myBoostMods: emptyMods, rng: () => 0.5 });
    const root2 = planRootState(p2, publicInfoOf(opp2), emptyMods);
    const res2 = gaugeBurn ? planApplyMyAction(root2, gaugeBurn, ctx2, {}) : null;
    const plannerAppliesGaugeBurnCleanly = !!res2 &&
      res2.st.gauge === root2.gauge - gaugeBurn.gaugeSpent &&
      res2.st.hand === root2.hand + gaugeBurn.forceValue + 1;

    // 3. Post-reshuffle thin deck (3 cards left) -> must never generate a CC plan that decks out
    const e3 = new Engine('ryu', 'ken');
    const p3 = e3.P('p1'), opp3 = e3.P('p2');
    p3.reshuffleUsed = true;
    p3.deck = p3.deck.slice(0, 3);
    const plans3 = buildChangeCardsPlans(p3, 5, emptyMods, publicInfoOf(opp3));
    const blocksUnsafeReshuffleCC = plans3.every(p => (p.forceValue + (p.bonusDraw || 0) + 1) <= 1) && plans3.length === 0;

    // 4. Guile's changeCardsForceBonus (+2 Force on first Gauge spent) is included in Gauge-burn plans
    const e4 = new Engine('guile', 'ryu');
    const p4 = e4.P('p1'), opp4 = e4.P('p2');
    p4.hand = p4.deck.slice(0, 2);
    p4.gauge = [p4.deck[2]];
    p4.deck = p4.deck.slice(3);
    const plans4 = buildChangeCardsPlans(p4, 4, emptyMods, publicInfoOf(opp4));
    const guileGaugeBonusPlanCounted = plans4.some(p => p.gaugeSpent >= 1 && p.bonusDraw === 2);

    return {
      hasUltraPitchPlan,
      hasDeepDeadSculptCC3,
      hasSurplusGaugeBurn,
      blocksUnsafeReshuffleCC,
      guileGaugeBonusPlanCounted,
      plannerAppliesGaugeBurnCleanly,
    };
  })()`);

  assert.equal(res.hasUltraPitchPlan, true, 'Should generate standalone 2-Force Ultra pitch CC plan');
  assert.equal(res.hasDeepDeadSculptCC3, true, 'Should generate CC3+ deep sculpt when holding 3+ dead cards');
  assert.equal(res.hasSurplusGaugeBurn, true, 'Should generate 0-hand-loss surplus Gauge-burn CC plan when Exceeded with excess Gauge');
  assert.equal(res.plannerAppliesGaugeBurnCleanly, true, 'planApplyMyAction should model exact hand gain and Gauge spend for Gauge-burn CC');
  assert.equal(res.blocksUnsafeReshuffleCC, true, 'Should block Change Cards plans that risk instant post-reshuffle deck-out');
  assert.equal(res.guileGaugeBonusPlanCounted, true, 'Should include Guile changeCardsForceBonus in Gauge-burn CC plan');
});

test('Fix 1: planSpendForce arbitrage & UI Change Cards execution end-to-end across live matches', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    plannerUsesSpilloverFirst: boolean;
    plannerUsesSurplusGaugeOnThinHand: boolean;
    plannerProtectsScarceExceedGauge: boolean;
    plannerPitchesUnaffordableUltraForMove2: boolean;
    uiExecutesGaugeBurnCC: boolean;
    headlessGamesClean: boolean;
    gamesPlayed: number;
  }>(`(() => {
    // 1. planSpendForce unit scenarios
    const stSpill = { hand: 7, maxHand: 7, gauge: 2, exceeded: false, canExceedAction: true, exceedIsPenalty: false, exceedCost: 2, preferredExceedReserveGauge: 0, liveUltraGaugeNeed: 0, gaugeIsBoostArmory: false, unaffordableHandUltras: 0, forcePerCard: 1 };
    const sp1 = planSpendForce(stSpill, 1, { afterEndTurnDraw: true });
    const plannerUsesSpilloverFirst = sp1.fromHand === 1 && sp1.fromGauge === 0 && sp1.spilloverUsed === 1;

    const stSurplus = { hand: 3, maxHand: 7, gauge: 3, exceeded: true, canExceedAction: true, exceedIsPenalty: false, exceedCost: 2, preferredExceedReserveGauge: 0, liveUltraGaugeNeed: 0, gaugeIsBoostArmory: false, unaffordableHandUltras: 0, forcePerCard: 1 };
    const sp2 = planSpendForce(stSurplus, 2, { afterEndTurnDraw: true });
    const plannerUsesSurplusGaugeOnThinHand = sp2.fromGauge === 2 && sp2.fromHand === 0 && stSurplus.hand === 3 && stSurplus.gauge === 1;

    const stScarce = { hand: 3, maxHand: 7, gauge: 2, exceeded: false, canExceedAction: true, exceedIsPenalty: false, exceedCost: 2, preferredExceedReserveGauge: 0, liveUltraGaugeNeed: 0, gaugeIsBoostArmory: false, unaffordableHandUltras: 0, forcePerCard: 1 };
    const sp3 = planSpendForce(stScarce, 1, { afterEndTurnDraw: true });
    const plannerProtectsScarceExceedGauge = sp3.fromHand === 1 && sp3.fromGauge === 0 && stScarce.gauge === 2;

    const stUltra = { hand: 4, maxHand: 7, gauge: 0, exceeded: false, canExceedAction: true, exceedIsPenalty: false, exceedCost: 3, preferredExceedReserveGauge: 0, liveUltraGaugeNeed: 0, gaugeIsBoostArmory: false, unaffordableHandUltras: 1, forcePerCard: 1.25 };
    const sp4 = planSpendForce(stUltra, 2, { afterEndTurnDraw: true });
    const plannerPitchesUnaffordableUltraForMove2 = sp4.cardsSpent === 1 && stUltra.hand === 3 && stUltra.unaffordableHandUltras === 0;

    // 2. GameController.runAITurn honors action.uids for Gauge-burn Change Cards
    const ctrl = new GameController('ken', 'ryu', 'champion');
    const aiP = ctrl.ai();
    const humP = ctrl.human();
    aiP.exceeded = true;
    aiP.pos = 3; humP.pos = 5; // dist 2
    const allAiCards = [...aiP.hand, ...aiP.deck];
    const aiSweep = allAiCards.find(c => c.key === 'sweep');
    const aiCross = allAiCards.find(c => c.key === 'cross');
    const aiFocus = allAiCards.find(c => c.key === 'focus');
    const aiG = allAiCards.filter(c => c.type === 'normal' && ![aiSweep, aiCross, aiFocus].includes(c)).slice(0, 2);
    aiP.hand = [aiSweep, aiCross, aiFocus];
    aiP.gauge = aiG;
    aiP.deck = allAiCards.filter(c => !aiP.hand.includes(c) && !aiP.gauge.includes(c));
    const gaugeUidSet = new Set(aiP.gauge.map(c => c.uid));
    const handBefore = aiP.hand.length;
    const gaugeBefore = aiP.gauge.length;
    const chosen = chooseChangeCardsUids(aiP, 1, 2, ctrl.engine.activeBoostMods(aiP), publicInfoOf(humP));
    const chosenCard = ctrl.engine.findCardInHandOrGauge(aiP, chosen[0]);
    const gaugeCardForce = ctrl.engine.forceValueOfCard(chosenCard);
    const ccRes = ctrl.engine.performChangeCards(aiP, chosen);
    const uiExecutesGaugeBurnCC = chosen.length === 1 && gaugeUidSet.has(chosen[0]) &&
      aiP.gauge.length === gaugeBefore - 1 && aiP.hand.length === handBefore + gaugeCardForce && ccRes.spentFromGauge === 1;

    // 3. Full headless Champion AI-vs-AI smoke games across 4 matchups via canonical Engine.runHeadlessMatch
    const matchups = [['ryu', 'ken'], ['sol', 'ky'], ['guile', 'potemkin'], ['ragna', 'may']];
    let gamesPlayed = 0;
    let headlessGamesClean = true;
    for (let idx = 0; idx < matchups.length; idx++) {
      const [c1, c2] = matchups[idx];
      const match = Engine.runHeadlessMatch(c1, c2, { seed: 100 + idx, maxTurns: 90, difficulty: 'champion' });
      if (!match || !['ko', 'deckout', 'turn_cap'].includes(match.reason) || match.illegalFallbacks > 0) {
        headlessGamesClean = false;
      }
      gamesPlayed++;
    }

    return {
      plannerUsesSpilloverFirst,
      plannerUsesSurplusGaugeOnThinHand,
      plannerProtectsScarceExceedGauge,
      plannerPitchesUnaffordableUltraForMove2,
      uiExecutesGaugeBurnCC,
      headlessGamesClean,
      gamesPlayed,
    };
  })()`);

  assert.equal(res.plannerUsesSpilloverFirst, true, 'planSpendForce should spend hand-limit spillover first');
  assert.equal(res.plannerUsesSurplusGaugeOnThinHand, true, 'planSpendForce should spend surplus Gauge before cannibalizing a thin live hand');
  assert.equal(res.plannerProtectsScarceExceedGauge, true, 'planSpendForce should protect scarce Exceed Gauge');
  assert.equal(res.plannerPitchesUnaffordableUltraForMove2, true, 'planSpendForce should cover 2 Force with 1 unaffordable hand Ultra');
  assert.equal(res.uiExecutesGaugeBurnCC, true, 'chooseChangeCardsUids should pick surplus Gauge for pure card-advantage Change Cards');
  assert.equal(res.headlessGamesClean, true, 'Headless multi-fighter matches should execute cleanly with zero crashes');
  assert.equal(res.gamesPlayed, 4);
});
