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
  const dom = createDomStub();
  const sandbox: Record<string, unknown> = {
    console,
    Math,
    Date,
    Set,
    Map,
    Array,
    Object,
    Number,
    String,
    Boolean,
    RegExp,
    JSON,
    Error,
    TypeError,
    Uint8Array,
    Int32Array,
    Float64Array,
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    performance: { now: () => 0 },
    navigator: { clipboard: { writeText: async () => {} } },
    window: dom.window,
    document: dom.document,
    globalThis: null,
  };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  for (const m of scriptMatches) {
    const code = m[1];
    if (!code || !code.trim()) continue;
    vm.runInContext(code, ctx);
  }
  const evalExpr = <T,>(expr: string): T => vm.runInContext(expr, ctx) as T;
  return { ctx, evalExpr };
}

test('Fix 2: Context-aware Mulligan (Range-4, EX pairs, Zoner vs Rushdown, severe bricks) & Strategic Planner Reshuffle', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    exPairBoosted: boolean;
    zonerPrefersApproachOverR1: boolean;
    severeBricksCanSetAsideMoreThanTwo: boolean;
    plannerOffersReshuffleWhenLowDeckRichDiscard: boolean;
    plannerAllowsStrikeAtDeckOneWhenStrong: boolean;
    oppPostReshuffleClockValued: boolean;
  }>(`(() => {
    const e = new Engine('ryu', 'guile');
    const ryu = e.P('p1');
    const allRyu = [...ryu.hand, ...ryu.deck];
    const graspA = allRyu.find(c => c.key === 'grasp');
    const graspB = allRyu.find(c => c.key === 'grasp' && c.uid !== graspA.uid);
    const crossA = allRyu.find(c => c.key === 'cross');
    const sweepA = allRyu.find(c => c.key === 'sweep');
    const focusA = allRyu.find(c => c.key === 'focus');
    const hadokenA = allRyu.find(c => c.key === 'hadoken_ryu');
    const ultra1 = allRyu.find(c => c.type === 'ultra');
    const ultra2 = allRyu.find(c => c.type === 'ultra' && c.uid !== ultra1.uid);
    const block1 = allRyu.find(c => c.key === 'block');
    const block2 = allRyu.find(c => c.key === 'block' && c.uid !== block1.uid);

    // 1. Opening EX pair raises card score vs singleton
    const pairHand = [graspA, graspB, sweepA, focusA, crossA];
    const singleHand = [graspA, hadokenA, sweepA, focusA, crossA];
    const exPairBoosted = scoreMulliganCard(graspA, 'ryu', pairHand, 'ken') > scoreMulliganCard(graspA, 'ryu', singleHand, 'ken') + 0.8;

    // 2. Vs Zoner (axl), Turn-1 Range-4 / approach tools (cross & hadoken) score higher than vs Rushdown (ken)
    const crossVsZoner = scoreMulliganCard(crossA, 'ryu', singleHand, 'axl');
    const crossVsRush = scoreMulliganCard(crossA, 'ryu', singleHand, 'ken');
    const hadokenVsZoner = scoreMulliganCard(hadokenA, 'ryu', singleHand, 'axl');
    const hadokenVsRush = scoreMulliganCard(hadokenA, 'ryu', singleHand, 'ken');
    const zonerPrefersApproachOverR1 = crossVsZoner > crossVsRush + 0.25 && hadokenVsZoner > hadokenVsRush + 0.8;

    // 3. Severe brick hand (2 expensive Ultras + 2 Blocks + 1 playable) can set aside > 2 cards
    const brickHand = [ultra1, ultra2, block1, block2, sweepA];
    const brickSetAside = chooseMulliganSetAside(brickHand, () => 0.5, 0, 'ryu', 'guile');
    const severeBricksCanSetAsideMoreThanTwo = brickSetAside.length >= 3 && !brickSetAside.includes(sweepA.uid);

    // 4. Planner evaluates { type: 'reshuffle' } on Ply 1 when deck <= 5 and discard >= 4
    const e2 = new Engine('ryu', 'ken');
    const p1 = e2.P('p1'), p2 = e2.P('p2');
    e2.draw(p1, 5); e2.draw(p2, 5);
    p1.pos = 3; p2.pos = 5;
    p1.reshuffleUsed = false;
    p1.discard = p1.deck.splice(0, 12);
    p1.deck = p1.deck.slice(0, 3);
    const ctx2 = buildPlanContext({ mePublicFull: p1, oppPublic: publicInfoOf(p2), myBoostMods: boostModsFromKeys([]), rng: () => 0.5 });
    const root2 = planRootState(p1, publicInfoOf(p2), boostModsFromKeys([]));
    const cands2 = planCandidateActions(root2, ctx2, p1, false, []);
    const plannerOffersReshuffleWhenLowDeckRichDiscard = cands2.some(a => a.type === 'reshuffle');

    // 5. At deck === 1 (not 0), chooseAction does NOT blindly override a lethal / crushing Strike with panic reshuffle
    const e3 = new Engine('ryu', 'ken');
    const r3 = e3.P('p1'), k3 = e3.P('p2');
    r3.pos = 3; k3.pos = 4; // dist 1
    k3.life = 5;
    r3.reshuffleUsed = false;
    const r3Pool = [...r3.hand, ...r3.deck];
    const r3Sweep = r3Pool.find(c => c.key === 'sweep');
    const r3Grasp = r3Pool.find(c => c.key === 'grasp');
    const r3Assault = r3Pool.find(c => c.key === 'assault');
    r3.hand = [r3Sweep, r3Grasp, r3Assault];
    r3.discard = r3Pool.filter(c => !r3.hand.includes(c)).slice(0, 10);
    r3.deck = r3Pool.filter(c => !r3.hand.includes(c) && !r3.discard.includes(c)).slice(0, 1);
    const actAtDeckOne = chooseAction({ me: r3, mePublicFull: r3, oppPublic: publicInfoOf(k3), canExceed: false, rng: () => 0.5, randomness: 0, myBoostMods: boostModsFromKeys([]), turnNumber: 8 });
    const plannerAllowsStrikeAtDeckOneWhenStrong = actAtDeckOne && actAtDeckOne.type === 'strike';

    // 6. Opponent post-reshuffle thin deck increases value of safe states in planEvaluate
    const evOppSafe = planEvaluate({ ...root2, oppReshuffleUsed: false, oppDeckCount: 15, myLife: 20, deck: 12 }, ctx2);
    const evOppDrying = planEvaluate({ ...root2, oppReshuffleUsed: true, oppDeckCount: 3, myLife: 20, deck: 12 }, ctx2);
    const oppPostReshuffleClockValued = evOppDrying > evOppSafe + 0.5;

    return {
      exPairBoosted,
      zonerPrefersApproachOverR1,
      severeBricksCanSetAsideMoreThanTwo,
      plannerOffersReshuffleWhenLowDeckRichDiscard,
      plannerAllowsStrikeAtDeckOneWhenStrong,
      oppPostReshuffleClockValued,
    };
  })()`);

  assert.equal(res.exPairBoosted, true, 'Mulligan should reward holding an opening EX pair');
  assert.equal(res.zonerPrefersApproachOverR1, true, 'Mulligan should value approach tools higher against Zoners');
  assert.equal(res.severeBricksCanSetAsideMoreThanTwo, true, 'Mulligan should allow setting aside 3+ severe bricks');
  assert.equal(res.plannerOffersReshuffleWhenLowDeckRichDiscard, true, 'Planner should generate strategic Reshuffle candidates when deck is low and discard is rich');
  assert.equal(res.plannerAllowsStrikeAtDeckOneWhenStrong, true, 'chooseAction should let planner take a lethal/strong Strike at deck === 1 instead of forced panic Reshuffle');
  assert.equal(res.oppPostReshuffleClockValued, true, 'planEvaluate should value opponent post-reshuffle deck exhaustion pressure');
});

test('Fix 3: Exact 1D pass-through Move cost & corner-escape candidates, targetSpace plumbing, 1D Push/Pull & Advantage scaling', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    passThroughCostMatchesEngine: boolean;
    cornerEscapePassThroughOffered: boolean;
    coachResolvesPassThroughMove: boolean;
    cornerPressureScalesByProximity: boolean;
    graspPrefersWallSlam: boolean;
    advantageScalesWithFollowUp: boolean;
  }>(`(() => {
    const e = new Engine('ryu', 'ken');
    const p1 = e.P('p1'), p2 = e.P('p2');
    e.draw(p1, 5); e.draw(p2, 5);
    p1.pos = 0; p2.pos = 1; // cornered at 0, opp at 1, dist 1
    const root = planRootState(p1, publicInfoOf(p2), boostModsFromKeys([]));
    const ctx = buildPlanContext({ mePublicFull: p1, oppPublic: publicInfoOf(p2), myBoostMods: boostModsFromKeys([]), rng: () => 0.5 });

    // 1. Exact Engine.simulateAdvance Force parity for pass-through squares
    const engForce1 = e.simulateAdvance(0, 1, 1).force; // pos 0 -> 2 passing 1 => 2 Force
    const planForce1 = planMoveCost(root, 1, 2);
    const engForce2 = e.simulateAdvance(0, 2, 3).force; // pos 0 -> 4 passing 2 => 4 Force
    const planForce2 = planMoveCost({ ...root, myPos: 0, oppPos: 2, dist: 2 }, 2, 4);
    const passThroughCostMatchesEngine = planForce1 === engForce1 && planForce2 === engForce2;

    // 2. Same-distance corner-escape pass-through (pos 0 -> targetSpace 2, dist 1) is offered on Ply 1
    const cands = planCandidateActions(root, ctx, p1, false, []);
    const cornerEscapePassThroughOffered = cands.some(a => a.type === 'move' && a.target === 1 && a.targetSpace === 2 && a._moveCost === 2);

    // 3. coachResolveMoveSpec supports targetSpace pass-through moves
    const spec = coachResolveMoveSpec(p1, publicInfoOf(p2), 1, e, 2);
    const coachResolvesPassThroughMove = !!(spec && spec.dir === 'advance' && spec.spaces === 1 && spec.force === 2 && spec.targetSpace === 2);

    // 4. Corner pressure in planEvaluate is stronger at close range (dist 1) than far range (dist 5)
    const closeCornerPenalty = planEvaluate({ ...root, myPos: 3, oppPos: 4, dist: 1 }, ctx) - planEvaluate({ ...root, myPos: 0, oppPos: 1, dist: 1 }, ctx);
    const farCornerPenalty = planEvaluate({ ...root, myPos: 2, oppPos: 7, dist: 5 }, ctx) - planEvaluate({ ...root, myPos: 0, oppPos: 5, dist: 5 }, ctx);
    const cornerPressureScalesByProximity = closeCornerPenalty > farCornerPenalty + 0.25;

    // 5. graspPositionScore rewards slamming opponent into corner 0/8 at equal distance
    const sweep = [...p1.hand, ...p1.deck].find(c => c.key === 'sweep');
    const gCtx = { hand: [sweep], characterKey: 'ryu', myExceeded: false, boostMods: boostModsFromKeys([]), oppPublic: publicInfoOf(p2) };
    const wallScore = graspPositionScore(gCtx, 2, 2, 0);
    const midScore = graspPositionScore(gCtx, 2, 4, 2);
    const graspPrefersWallSlam = wallScore > midScore + 0.2;

    // 6. Advantage value scales higher when hand has in-range follow-up cards vs empty hand
    const advReadyDelta = planEvaluate({ ...root, advantage: true, hand: 4, myPos: 3, oppPos: 4, dist: 1 }, ctx) -
                          planEvaluate({ ...root, advantage: false, hand: 4, myPos: 3, oppPos: 4, dist: 1 }, ctx);
    const advEmptyDelta = planEvaluate({ ...root, advantage: true, hand: 0, myPos: 3, oppPos: 4, dist: 1 }, ctx) -
                          planEvaluate({ ...root, advantage: false, hand: 0, myPos: 3, oppPos: 4, dist: 1 }, ctx);
    const advantageScalesWithFollowUp = advReadyDelta > advEmptyDelta + 0.35;

    return {
      passThroughCostMatchesEngine,
      cornerEscapePassThroughOffered,
      coachResolvesPassThroughMove,
      cornerPressureScalesByProximity,
      graspPrefersWallSlam,
      advantageScalesWithFollowUp,
    };
  })()`);

  assert.equal(res.passThroughCostMatchesEngine, true, 'planMoveCost must match Engine.simulateAdvance exact Force on pass-through moves');
  assert.equal(res.cornerEscapePassThroughOffered, true, 'Planner must offer same-distance corner-escape pass-through move with targetSpace');
  assert.equal(res.coachResolvesPassThroughMove, true, 'coachResolveMoveSpec should resolve targetSpace pass-through moves cleanly');
  assert.equal(res.cornerPressureScalesByProximity, true, 'Corner pressure should weigh much heavier at close range than long range');
  assert.equal(res.graspPrefersWallSlam, true, 'graspPositionScore should reward pinning the opponent in the corner');
  assert.equal(res.advantageScalesWithFollowUp, true, 'Advantage value should scale up when follow-up hand is ready vs empty');
});

test('Fix 4: Legal-deck Wild Swing filtering (unaffordable Ultras & deck-out), EX spillover, Critical range & Cancel floor', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    unaffordableUltraDeckPenalized: boolean;
    allUnaffordableUltrasReturnsExhaustion: boolean;
    postReshuffleWildSwingPenalized: boolean;
    exSpilloverCheaperAtMaxHand: boolean;
    cancelProtectsGaugeFloorOnWeakStrike: boolean;
    criticalFiresOnLethalFlip: boolean;
  }>(`(() => {
    const e = new Engine('ryu', 'ken');
    const ryu = e.P('p1'), ken = e.P('p2');
    ryu.pos = 3; ken.pos = 4;
    const allRyu = [...ryu.hand, ...ryu.deck];
    const ultra = allRyu.find(c => c.key === 'metsu_shoryuken');
    const sweep = allRyu.find(c => c.key === 'sweep');
    const block = allRyu.find(c => c.key === 'block');
    const oppPub = publicInfoOf(ken);
    const answers = [{ card: sweep, prior: 1, availCap: 1 }];

    // 1. At 0 Gauge, unaffordable Ultra in deck is excluded (forces re-flip onto Block) instead of scoring like a 7-POW Ultra!
    const evMixed0G = wildSwingExpectedValue({
      myCharacterKey: 'ryu', myPos: 3, mb: boostModsFromKeys([]), answers, oppMix: [1],
      oppPublic: oppPub, ob: boostModsFromKeys([]), iAmInitiator: true, myExceeded: false, oppExceeded: false,
      myGaugeCount: 0, meDeck: [ultra, block], rng: () => 0.5,
    });
    const evMixed4G = wildSwingExpectedValue({
      myCharacterKey: 'ryu', myPos: 3, mb: boostModsFromKeys([]), answers, oppMix: [1],
      oppPublic: oppPub, ob: boostModsFromKeys([]), iAmInitiator: true, myExceeded: false, oppExceeded: false,
      myGaugeCount: 4, meDeck: [ultra, block], rng: () => 0.5,
    });
    const unaffordableUltraDeckPenalized = evMixed4G > evMixed0G + 1.5;

    // 2. Deck containing ONLY unaffordable Ultras yields exhaustion score (-8)
    const evOnlyUnaffordable = wildSwingExpectedValue({
      myCharacterKey: 'ryu', myPos: 3, mb: boostModsFromKeys([]), answers, oppMix: [1],
      oppPublic: oppPub, ob: boostModsFromKeys([]), iAmInitiator: true, myExceeded: false, oppExceeded: false,
      myGaugeCount: 0, meDeck: [ultra], rng: () => 0.5,
    });
    const allUnaffordableUltrasReturnsExhaustion = evOnlyUnaffordable <= -7.5;

    // 3. Post-reshuffle thin deck penalizes Wild Swing deck burn
    const evPreReshuffle = wildSwingExpectedValue({
      myCharacterKey: 'ryu', myPos: 3, mb: boostModsFromKeys([]), answers, oppMix: [1],
      oppPublic: oppPub, ob: boostModsFromKeys([]), iAmInitiator: true, myExceeded: false, oppExceeded: false,
      myGaugeCount: 0, meDeck: [sweep, sweep], meReshuffleUsed: false, rng: () => 0.5,
    });
    const evPostReshuffle = wildSwingExpectedValue({
      myCharacterKey: 'ryu', myPos: 3, mb: boostModsFromKeys([]), answers, oppMix: [1],
      oppPublic: oppPub, ob: boostModsFromKeys([]), iAmInitiator: true, myExceeded: false, oppExceeded: false,
      myGaugeCount: 0, meDeck: [sweep, sweep], meReshuffleUsed: true, rng: () => 0.5,
    });
    const postReshuffleWildSwingPenalized = evPreReshuffle > evPostReshuffle + 1.5;

    // 4. EX candidate discard cost is cheaper at maxHand (7) than at hand 5
    const exCand = { selection: { type: 'ex' }, displayCard: sweep };
    const costAt7 = candidateResourceCost(exCand, 7, 0, 'ryu', false, ryu, 0);
    const costAt5 = candidateResourceCost(exCand, 5, 0, 'ryu', false, ryu, 0);
    const exSpilloverCheaperAtMaxHand = costAt7 < costAt5 - 0.2;

    // 5. shouldAICancel protects Gauge floor on a weak spontaneous strike (e.g., Ky at 2 Gauge pre-Exceed with only weak poke)
    const eKy = new Engine('ky', 'potemkin');
    const ky = eKy.P('p1'), pot = eKy.P('p2');
    ky.pos = 3; pot.pos = 4;
    ky.exceeded = false;
    const allKy = [...ky.hand, ...ky.deck];
    const kyCancelBoost = allKy.find(c => c.boost && c.boost.cancelable);
    const kyWeak = allKy.find(c => c.key === 'gg_grasp' || c.key === 'gg_cross') || allKy[0];
    ky.hand = [kyWeak];
    ky.gauge = allKy.filter(c => c !== kyWeak && c !== kyCancelBoost).slice(0, 2); // exactly exceedCost (2)
    const cancelProtectsGaugeFloorOnWeakStrike = !shouldAICancel({
      player: ky, oppPublic: publicInfoOf(pot), boostCard: kyCancelBoost, dist: 1, myBoostMods: boostModsFromKeys([]), rng: () => 0.5,
    });

    // 6. chooseCriticalPayment fires on lethal flip (Shoryuken Critical Close 1 hits Range 2 opponent at 2 life vs Block)
    const shoryu = allRyu.find(c => c.key === 'shoryuken_ryu');
    ryu.pos = 2; ken.pos = 4; // dist 2 -> misses without Critical Close 1
    ken.life = 2;
    ken.hand = [block];
    const criticalFiresOnLethalFlip = chooseCriticalPayment({
      card: shoryu, rng: () => 0.5, randomness: 0, ownerCharacterKey: 'ryu', dist: 2,
      fromWildSwing: false, oppPublic: publicInfoOf(ken), myBoostMods: boostModsFromKeys([]),
      myExceeded: false, myGaugeCount: 2, myPos: 2, myLife: 20, oppLife: 2, iInitiated: true, player: ryu,
    });

    return {
      unaffordableUltraDeckPenalized,
      allUnaffordableUltrasReturnsExhaustion,
      postReshuffleWildSwingPenalized,
      exSpilloverCheaperAtMaxHand,
      cancelProtectsGaugeFloorOnWeakStrike,
      criticalFiresOnLethalFlip,
    };
  })()`);

  assert.equal(res.unaffordableUltraDeckPenalized, true, 'Wild Swing EV must exclude unaffordable Ultras from deck distribution');
  assert.equal(res.allUnaffordableUltrasReturnsExhaustion, true, 'Wild Swing into all-unaffordable-Ultra deck must score as exhaustion');
  assert.equal(res.postReshuffleWildSwingPenalized, true, 'Wild Swing EV should penalize post-reshuffle thin deck burn');
  assert.equal(res.exSpilloverCheaperAtMaxHand, true, 'EX pair cost should drop at hand-limit spillover');
  assert.equal(res.cancelProtectsGaugeFloorOnWeakStrike, true, 'shouldAICancel should protect Exceed/Ultra Gauge floor against weak spontaneous cancels');
  assert.equal(res.criticalFiresOnLethalFlip, true, 'chooseCriticalPayment should pay Critical when it flips a Strike into Lethal');
});

test('Fix 5: Opponent boost/lethal modeling, Match-Phase weights, Life-state priors & 6-matchup headless Champion smoke suite', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    oppBoostIncreasesExpectedDamage: boolean;
    matchPhaseShiftsFromOpeningToEndgame: boolean;
    endgamePrioritizesSetupOverSlowGauge: boolean;
    lifeStateTiltsOppPriors: boolean;
    headlessGamesClean: boolean;
    gamesPlayed: number;
  }>(`(() => {
    // 1. Opponent active Continuous Boost surges Turn-2 Strike threat in planApplyOppTurn
    const e1 = new Engine('ryu', 'ken', { seed: 12345 });
    const p1 = e1.P('p1'), p2 = e1.P('p2');
    const allR1 = [...p1.hand, ...p1.deck];
    p1.hand = [
      allR1.find(c => c.key === 'cross'),
      allR1.find(c => c.key === 'assault'),
      allR1.find(c => c.key === 'sweep'),
    ];
    p1.deck = allR1.filter(c => !p1.hand.includes(c));
    const allR2 = [...p2.hand, ...p2.deck];
    const kBoostCard = allR2.find(c => c.key === 'shoryuken_ken');
    const remR2 = allR2.filter(c => c !== kBoostCard);
    p2.deck = remR2.slice();
    p2.hand = p2.deck.splice(0, 5);
    p1.pos = 3; p2.pos = 4; // dist 1
    const ctxNoBoost = buildPlanContext({ mePublicFull: p1, oppPublic: publicInfoOf(p2), myBoostMods: boostModsFromKeys([]), rng: () => 0.5 });
    const root1 = planRootState(p1, publicInfoOf(p2), boostModsFromKeys([]));
    const afterNoBoost = planApplyOppTurn(root1, ctxNoBoost);

    p2.boostsInPlay = [{ card: kBoostCard }];
    const ctxWithBoost = buildPlanContext({ mePublicFull: p1, oppPublic: publicInfoOf(p2), myBoostMods: boostModsFromKeys([]), rng: () => 0.5 });
    const afterWithBoost = planApplyOppTurn(root1, ctxWithBoost);
    const oppBoostIncreasesExpectedDamage = afterWithBoost.st.myLife < afterNoBoost.st.myLife - 0.3;

    // 2. computeMatchPhaseWeights transitions cleanly across Opening, Midgame, and Endgame
    const openW = computeMatchPhaseWeights(28, 28);
    const midW = computeMatchPhaseWeights(16, 16);
    const endW = computeMatchPhaseWeights(8, 8);
    const matchPhaseShiftsFromOpeningToEndgame =
      openW.phase === 'opening' && midW.phase === 'midgame' && endW.phase === 'endgame' &&
      openW.gaugeScale > endW.gaugeScale && endW.setupScale > openW.setupScale;

    // 3. In Endgame, marginal value of hoarding extra Gauge is lower than in Opening
    const openGaugeDelta = planEvaluate({ ...root1, myLife: 28, oppLife: 28, gauge: 3 }, ctxNoBoost) -
                           planEvaluate({ ...root1, myLife: 28, oppLife: 28, gauge: 0 }, ctxNoBoost);
    const endGaugeDelta = planEvaluate({ ...root1, myLife: 8, oppLife: 8, gauge: 3 }, ctxNoBoost) -
                          planEvaluate({ ...root1, myLife: 8, oppLife: 8, gauge: 0 }, ctxNoBoost);
    const endgamePrioritizesSetupOverSlowGauge = openGaugeDelta > endGaugeDelta + 0.3;

    // 4. buildOpponentAnswerSet tilts priors when opponent is desperate vs ahead
    const e2 = new Engine('ryu', 'ken', { seed: 54321 });
    const a2 = e2.P('p1'), b2 = e2.P('p2');
    e2.draw(a2, 5); e2.draw(b2, 5);
    b2.life = 6;
    const ansOppBehind = buildOpponentAnswerSet(publicInfoOf(b2), () => 0.5, 24, 12, null, null, true, 1, 24);
    b2.life = 28;
    const ansOppAhead = buildOpponentAnswerSet(publicInfoOf(b2), () => 0.5, 24, 12, null, null, true, 1, 10);
    const sweepBehind = (ansOppBehind.find(x => x.card.key === 'sweep' && !x.isExCol) || { prior: 0 }).prior;
    const blockBehind = (ansOppBehind.find(x => x.card.key === 'block') || { prior: 0 }).prior;
    const sweepAhead = (ansOppAhead.find(x => x.card.key === 'sweep' && !x.isExCol) || { prior: 0 }).prior;
    const blockAhead = (ansOppAhead.find(x => x.card.key === 'block') || { prior: 0 }).prior;
    const lifeStateTiltsOppPriors = (sweepBehind / Math.max(1e-6, blockBehind)) > (sweepAhead / Math.max(1e-6, blockAhead));

    // 5. 6-matchup full headless Champion AI-vs-AI smoke suite covering S2, S5, and S7 (0 crashes)
    const matchups = [
      ['ryu', 'guile'],
      ['sol', 'ky'],
      ['ragna', 'hakumen'],
      ['potemkin', 'may'],
      ['zangief', 'ken'],
      ['giovanna', 'baiken'],
    ];
    let gamesPlayed = 0;
    let headlessGamesClean = true;
    for (let i = 0; i < matchups.length; i++) {
      const [c1, c2] = matchups[i];
      const match = Engine.runHeadlessMatch(c1, c2, {
        seed: 700 + i,
        maxTurns: 90,
        difficulty: 'champion',
      });
      if (!match || !['ko', 'deckout', 'turn_cap'].includes(match.reason) || match.illegalFallbacks > 0) {
        headlessGamesClean = false;
        break;
      }
      gamesPlayed++;
    }

    return {
      oppBoostIncreasesExpectedDamage,
      matchPhaseShiftsFromOpeningToEndgame,
      endgamePrioritizesSetupOverSlowGauge,
      lifeStateTiltsOppPriors,
      headlessGamesClean,
      gamesPlayed,
    };
  })()`);

  assert.equal(res.oppBoostIncreasesExpectedDamage, true, 'Opponent active Continuous Boost should increase expected Turn-2 Strike threat');
  assert.equal(res.matchPhaseShiftsFromOpeningToEndgame, true, 'computeMatchPhaseWeights should cleanly separate Opening, Midgame, and Endgame');
  assert.equal(res.endgamePrioritizesSetupOverSlowGauge, true, 'Endgame evaluation should scale down slow Gauge hoarding relative to Opening');
  assert.equal(res.lifeStateTiltsOppPriors, true, 'buildOpponentAnswerSet should tilt priors toward heavier swings when opponent is behind');
  assert.equal(res.headlessGamesClean, true, 'All 6 multi-season headless Champion matches should run cleanly');
  assert.equal(res.gamesPlayed, 6);
});
