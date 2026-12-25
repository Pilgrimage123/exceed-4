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
    Math: Object.create(Math),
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

test('knownHandKeys tracks partial revealed hand accurately across zone exits and feeds Belief Engine & naming', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    initialKnown: string[];
    afterPlay: string[];
    afterDiscard: string[];
    afterDrawStillKnown: string[];
    sampledContainsRemaining: boolean;
    namedSnipedKey: string;
    zeroCopySkipped: boolean;
  }>(`(() => {
    const e = new Engine('ryu', 'ken');
    const p2 = e.P('p2');
    const c1 = cardByKey('ken', 'grasp');
    const c2 = cardByKey('ken', 'sweep');
    const c3 = cardByKey('ken', 'shoryuken_ken');
    c1.uid = 'k1'; c2.uid = 'k2'; c3.uid = 'k3';
    p2.hand = [c1, c2, c3];
    e.recordHandReveal(p2);
    const initialKnown = [...publicInfoOf(p2).knownHandKeys];

    // Play shoryuken_ken as a Strike -> removed from knownHandKeys
    e.resolveStrikeCardSelection(p2, { type: 'hand', uid: 'k3' });
    const afterPlay = [...publicInfoOf(p2).knownHandKeys];

    // Discard sweep -> removed from knownHandKeys
    e.discardFromHand(p2, 'k2');
    const afterDiscard = [...publicInfoOf(p2).knownHandKeys];

    // Drawing new unknown card keeps only grasp known
    e.draw(p2, 1);
    const pubNow = publicInfoOf(p2);
    const afterDrawStillKnown = [...pubNow.knownHandKeys];
    let seed = 1337;
    const detRng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const sampled = sampleOpponentHand(pubNow, detRng);
    const sampledContainsRemaining = sampled.some(c => c.key === 'grasp');

    // chooseNamedCardKey prioritizes known card still in hand when it's in the candidate pool
    const namedSnipedKey = chooseNamedCardKey({ oppPublic: pubNow, pool: ['sweep', 'grasp', 'spike'], rng: () => 0.1 });

    // chooseNamedCardKey skips cards with 0 unseen copies left when hand is unknown
    const p1b = new Engine('ryu', 'ken').P('p1');
    const sweeps = [...p1b.hand, ...p1b.deck].filter(c => c.key === 'sweep');
    for (const sc of sweeps) {
      p1b.hand = p1b.hand.filter(x => x.uid !== sc.uid);
      p1b.deck = p1b.deck.filter(x => x.uid !== sc.uid);
      p1b.discard.push(sc);
    }
    const pubZeroAfter = publicInfoOf(p1b);
    const zeroPick = chooseNamedCardKey({ oppPublic: pubZeroAfter, pool: ['sweep', 'cross'], rng: () => 0.1 });

    return {
      initialKnown,
      afterPlay,
      afterDiscard,
      afterDrawStillKnown,
      sampledContainsRemaining,
      namedSnipedKey,
      zeroCopySkipped: zeroPick === 'cross',
    };
  })()`);

  assert.equal(res.initialKnown.length, 3);
  assert.equal(res.afterPlay.includes('shoryuken_ken'), false);
  assert.equal(res.afterDiscard.includes('sweep'), false);
  assert.deepEqual(Array.from(res.afterDrawStillKnown), ['grasp']);
  assert.equal(res.sampledContainsRemaining, true);
  assert.equal(res.namedSnipedKey, 'grasp');
  assert.equal(res.zeroCopySkipped, true);
});

test('Face-up strike visibility lets AI defender deterministically counter Sagat / Steady Aim with zero-cost precision', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    answerCount: number;
    baseSpd: number;
    faceUpSpd: number;
    exceededFaceUpPowDelta: number;
    gambitWasChosen: boolean;
  }>(`(() => {
    const e = new Engine('sagat', 'ryu');
    const sagat = e.P('p1'), ryu = e.P('p2');
    sagat.pos = 4; ryu.pos = 6; // dist 2
    const tk = cardByKey('sagat', 'tiger_knee');
    const oppStrike = { card: tk, faceUp: true, fromWildSwing: false, criticalPaid: false };
    let seed = 4242;
    const detRng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const answers = buildOpponentAnswerSet(publicInfoOf(sagat), detRng, 32, 12, oppStrike);

    sagat.exceeded = true;
    const answersExc = buildOpponentAnswerSet(publicInfoOf(sagat), detRng, 32, 12, oppStrike);

    // Also test GameController.aiChooseDefense forwarding oppStrikeSel
    const g = new GameController('sagat', 'ryu', 'champion');
    g.confirmMulligan();
    g.human().pos = 4; g.ai().pos = 6;
    const aiResp = g.aiChooseDefense(g.ai(), g.human(), { card: Object.assign({}, tk), faceUp: true, fromWildSwing: false, criticalPaid: false });

    return {
      answerCount: answers.length,
      baseSpd: tk.spd,
      faceUpSpd: answers[0].card.spd,
      exceededFaceUpPowDelta: answersExc[0].card.pow - tk.pow,
      gambitWasChosen: Boolean(aiResp && aiResp.card),
    };
  })()`);

  assert.equal(res.answerCount, 1);
  assert.equal(res.faceUpSpd, res.baseSpd + 1);
  assert.equal(res.exceededFaceUpPowDelta, 1);
  assert.equal(res.gambitWasChosen, true);
});

test('S5 Overdrive curation preserves Continuous Boosts for Platinum, unique Specials for Bang, and high-value Specials for Hakumen', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    platOdHasContinuous: boolean;
    platGaugeSparedCont: boolean;
    bangOdKeys: string[];
    hakumenOdKeys: string[];
  }>(`(() => {
    // Platinum (exceedCost 3): Continuous Boost must be curated into Overdrive ahead of Normals
    const ep = new Engine('platinum', 'ragna');
    const plat = ep.P('p1');
    const cCont = cardByKey('platinum', 'plat_mami_circular'); cCont.uid = 'p_cont';
    const cCont2 = cardByKey('platinum', 'plat_happy_magicka'); cCont2.uid = 'p_cont2';
    const cNorm1 = cardByKey('platinum', 'sweep'); cNorm1.uid = 'p_n1';
    const cNorm2 = cardByKey('platinum', 'assault'); cNorm2.uid = 'p_n2';
    plat.gauge = [cNorm1, cCont, cNorm2, cCont2];
    ep.doExceed(plat);
    const platOdHasContinuous = plat.overdrive.some(c => c.uid === 'p_cont') && plat.overdrive.some(c => c.uid === 'p_cont2');
    const platGaugeSparedCont = plat.gauge.some(c => c.uid === 'p_n1' || c.uid === 'p_n2');

    // Bang: discard_match puts discard-matching/unique specials into Overdrive
    const eb = new Engine('bang', 'ragna');
    const bang = eb.P('p1');
    const bSpecMatch = cardByKey('bang', 'bang_palm_thrust'); bSpecMatch.uid = 'b_sm';
    const bDiscCopy = cardByKey('bang', 'bang_palm_thrust'); bDiscCopy.uid = 'b_disc';
    const bNorm = cardByKey('bang', 'assault'); bNorm.uid = 'b_n';
    const bNorm2 = cardByKey('bang', 'sweep'); bNorm2.uid = 'b_n2';
    bang.discard.push(bDiscCopy);
    bang.gauge = [bNorm, bSpecMatch, bNorm2];
    eb.doExceed(bang);

    // Hakumen (exceedCost 8): value_mix puts high-value Specials/Ultras into Overdrive
    const eh = new Engine('hakumen', 'ragna');
    const haku = eh.P('p1');
    const hUltra = cardByKey('hakumen', 'haku_akumetsu'); hUltra.uid = 'h_u';
    const hSpec = cardByKey('hakumen', 'haku_zantetsu'); hSpec.uid = 'h_s';
    haku.gauge = [
      cardByKey('hakumen', 'grasp'), cardByKey('hakumen', 'cross'),
      cardByKey('hakumen', 'sweep'), cardByKey('hakumen', 'assault'),
      cardByKey('hakumen', 'dive'), cardByKey('hakumen', 'spike'),
      hUltra, hSpec,
    ];
    eh.doExceed(haku);

    return {
      platOdHasContinuous,
      platGaugeSparedCont,
      bangOdKeys: bang.overdrive.map(c => c.key),
      hakumenOdKeys: haku.overdrive.map(c => c.key),
    };
  })()`);

  assert.equal(res.platOdHasContinuous, true);
  assert.equal(res.platGaugeSparedCont, true);
  assert.equal(res.bangOdKeys.includes('bang_palm_thrust'), true);
  assert.equal(res.hakumenOdKeys.includes('haku_akumetsu') && res.hakumenOdKeys.includes('haku_zantetsu'), true);
});

test('Anji planner sync, Noel +1 SPD gauge spend, Baiken lowHandThreshold & post-move range gates work properly', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    noelPaidSpd: boolean;
    baikenSuppressedDraw: boolean;
    baikenActsWhenLowHand: boolean;
    baikenNoBlindWhiff: boolean;
    anjiGuardTracked: boolean;
  }>(`(() => {
    // 1. Noel (< exceedCost) pays 1 Gauge for +1 SPD when defending against known faster SPD 4 Assault
    const en = new Engine('noel', 'ky');
    const noel = en.P('p1'), ky = en.P('p2');
    noel.pos = 3; ky.pos = 5; // dist 2
    noel.gauge = [cardByKey('noel', 'grasp')]; // 1 gauge (< exceedCost 4)
    ky.hand = [cardByKey('ky', 'cross'), cardByKey('ky', 'cross'), cardByKey('ky', 'cross')];
    en.recordHandReveal(ky);
    const noelFast = { uid: 'nf1', key: 'nf1', name: 'TestShot', type: 'special', range: [1, 3], pow: 5, spd: 5, arm: 0, grd: 0 };
    const noelDecision = shouldPaySetTimeOption({
      player: noel, oppPublic: publicInfoOf(ky), card: noelFast, isInitiator: true,
      boostMods: en.activeBoostMods(noel), rng: () => 0.1,
    });

    // 2. Baiken: lowHandThreshold (4) suppresses Prepare/ChangeCards when holding >= 4 cards
    const eb = new Engine('baiken', 'ryu');
    const baiken = eb.P('p1'), ryu = eb.P('p2');
    baiken.pos = 2; ryu.pos = 7; // dist 5
    baiken.hand = [cardByKey('baiken', 'sweep'), cardByKey('baiken', 'sweep'), cardByKey('baiken', 'grasp'), cardByKey('baiken', 'cross')];
    const ctx = buildPlanContext({
      mePublicFull: baiken, oppPublic: publicInfoOf(ryu), myBoostMods: eb.activeBoostMods(baiken), rng: () => 0.5,
    });
    const root = {
      myPos: baiken.pos, oppPos: ryu.pos, dist: 5, hand: baiken.hand.length, gauge: 0, exceeded: false,
      boostMods: eb.activeBoostMods(baiken), continuousCount: 0, myLife: 30, oppLife: 30,
      deckSize: 18, reshuffleUsed: false, astralState: null, advantage: false, myDmgDealt: 0, oppDmgDealt: 0,
      lowHandThreshold: CHARACTERS.baiken.lowHandThreshold || 0,
    };
    const candsFull = planCandidateActions(root, ctx, baiken, false, []);
    const baikenSuppressedDraw = !candsFull.some(a => a.type === 'prepare' || a.type === 'changecards');

    const baikenSmall = Object.assign({}, baiken, { hand: [cardByKey('baiken', 'tatami_gaeshi'), cardByKey('baiken', 'grasp')] });
    const scoreBaikenLow = scoreCharacterAction('baiken', {
      mePublicFull: baikenSmall, oppPublic: publicInfoOf(ryu), dist: 3, life: 30, maxLife: 30, oppLife: 30, oppMaxLife: 30,
      handCount: 2, inRangeCount: 0, boostMods: eb.activeBoostMods(baiken),
    });

    const closeOnlyDist6 = Object.assign({}, baiken, { pos: 1, hand: [cardByKey('baiken', 'grasp'), cardByKey('baiken', 'spike')] });
    const scoreBaikenWhiff = scoreCharacterAction('baiken', {
      mePublicFull: closeOnlyDist6, oppPublic: publicInfoOf(ryu), dist: 6, life: 30, maxLife: 30, oppLife: 30, oppMaxLife: 30,
      handCount: 2, inRangeCount: 0, boostMods: eb.activeBoostMods(baiken),
    });

    // 3. Anji Force setTimeForceCost tracked when +2 GRD flips stun against faster attacker
    const aDetail = evalMatchupDetail({
      myCard: { key: 'a1', type: 'normal', range: [1, 2], pow: 6, spd: 3, arm: 0, grd: 3 }, myPos: 4, myBoostMods: boostModsFromKeys([]),
      oppCard: { key: 'r1', type: 'normal', range: [1, 2], pow: 5, spd: 6, arm: 0, grd: 0 }, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myExceeded: false, oppExceeded: false,
      myCharacterKey: 'anji', oppCharacterKey: 'ryu',
      myGaugeCount: 0, oppGaugeCount: 0, myForceAvailable: 4, mySetTimeForcePrice: 0.45,
    });

    return {
      noelPaidSpd: !!(noelDecision && noelDecision.pay),
      baikenSuppressedDraw,
      baikenActsWhenLowHand: scoreBaikenLow > 0,
      baikenNoBlindWhiff: scoreBaikenWhiff === -Infinity,
      anjiGuardTracked: aDetail.setTimeOptionRecommended && aDetail.setTimeForceCost === 1,
    };
  })()`);

  assert.equal(res.noelPaidSpd, true);
  assert.equal(res.baikenSuppressedDraw, true);
  assert.equal(res.baikenActsWhenLowHand, true);
  assert.equal(res.baikenNoBlindWhiff, true);
  assert.equal(res.anjiGuardTracked, true);
});

test('Evaluator captures stunGatedPayoff (Millia/Leo), corner payoff, Akuma mutual Critical, and Cammy wall-clamping', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    milliaUnstunBonus: boolean;
    cornerBonusApplied: boolean;
    cammyOpenCrosses: boolean;
    cammyCornerBlocked: boolean;
    nonVegaPenalizesCorner: boolean;
    akumaMutualCritPow: boolean;
  }>(`(() => {
    const fast = { key: 't1', name: 'Fast', type: 'normal', range: [1, 2], pow: 4, spd: 6, arm: 0, grd: 0 };
    const slow = { key: 't2', name: 'Slow', type: 'normal', range: [1, 2], pow: 6, spd: 2, arm: 0, grd: 2 };
    const dGeneric = evalMatchupDetail({
      myCard: fast, myPos: 4, myBoostMods: boostModsFromKeys([]),
      oppCard: slow, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'ryu', oppCharacterKey: 'ken',
    });
    const dMillia = evalMatchupDetail({
      myCard: fast, myPos: 4, myBoostMods: boostModsFromKeys([]),
      oppCard: slow, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'millia', oppCharacterKey: 'ken',
    });

    // Corner payoff card ("edge of the arena")
    const cornerCard = { key: 'kc', name: 'Wall', type: 'special', range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 0, text: 'Hit: Push 1. If your opponent is pushed into the edge of the arena, +2 POW.' };
    const dOpen = evalMatchupDetail({
      myCard: cornerCard, myPos: 4, myBoostMods: boostModsFromKeys([]),
      oppCard: slow, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'ryu', oppCharacterKey: 'ken',
    });
    const dWall = evalMatchupDetail({
      myCard: cornerCard, myPos: 7, myBoostMods: boostModsFromKeys([]),
      oppCard: slow, oppPos: 8, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'ryu', oppCharacterKey: 'ken',
    });

    // Cammy cross-up at corner wall
    const spiral = { key: 'sp', owner: 'cammy', name: 'Spiral', type: 'special', range: [1, 1], pow: 4, spd: 4, text: 'Before: Advance 2.' };
    const cammyOpenCrosses = cammyCrossesOpponent(spiral, 1, 4, 5);
    const cammyCornerBlocked = cammyCrossesOpponent(spiral, 1, 7, 8);

    // non-Vega bestMoveTarget steps OUT of corner (target 2) instead of staying cornered at pos 0 (dist 1)
    const universalHand = [{ key: 'u', type: 'normal', range: [1, 8], pow: 4, spd: 4 }];
    const mt = bestMoveTarget(universalHand, 1, boostModsFromKeys([]), 'ryu', 0, 1);

    // Akuma Exceed mutual critical grants +3 POW to my attack
    const dAkumaNoCrit = evalMatchupDetail({
      myCard: fast, myPos: 4, myBoostMods: boostModsFromKeys([]),
      oppCard: slow, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myExceeded: true, myCharacterKey: 'akuma', oppCharacterKey: 'ryu',
      myGaugeCount: 0, _forceMyCritical: false,
    });
    const dAkumaCrit = evalMatchupDetail({
      myCard: fast, myPos: 4, myBoostMods: boostModsFromKeys([]),
      oppCard: slow, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myExceeded: true, myCharacterKey: 'akuma', oppCharacterKey: 'ryu',
      myGaugeCount: 2, _forceMyCritical: true,
    });

    return {
      milliaUnstunBonus: dMillia.value > dGeneric.value + 0.5,
      cornerBonusApplied: dWall.value >= dOpen.value + 1.2,
      cammyOpenCrosses,
      cammyCornerBlocked,
      nonVegaPenalizesCorner: mt.target === 2,
      akumaMutualCritPow: dAkumaCrit.myDmg === dAkumaNoCrit.myDmg + 3,
    };
  })()`);

  assert.equal(res.milliaUnstunBonus, true);
  assert.equal(res.cornerBonusApplied, true);
  assert.equal(res.cammyOpenCrosses, true);
  assert.equal(res.cammyCornerBlocked, false);
  assert.equal(res.nonVegaPenalizesCorner, true);
  assert.equal(res.akumaMutualCritPow, true);
});

test('solveMixedStrategy water-filling caps, chooseCriticalPayment EV discipline, Sol Cancel gating, and S5 Astral Heat reshuffle', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    cappedRespFreq: number;
    zeroBluffOnDeadCard: boolean;
    solRejectsBadCancel: boolean;
    astralReshuffleTriggered: boolean;
  }>(`(() => {
    const A = [[0, 10], [10, -5]];
    const B = [[10, -5], [-5, 10]];
    const eq = solveMixedStrategy(A, B, [0.85, 0.15], 300, [0.85, 0.2]);

    const e = new Engine('ryu', 'ken');
    const ryu = e.P('p1'), ken = e.P('p2');
    ryu.pos = 4; ken.pos = 5;
    const noCritCard = cardByKey('ryu', 'sweep');
    const zeroBluffOnDeadCard = !chooseCriticalPayment({
      card: noCritCard, rng: () => 0.5, randomness: 0,
      ownerCharacterKey: 'ryu', dist: 1, fromWildSwing: false,
      oppPublic: publicInfoOf(ken), myBoostMods: boostModsFromKeys([]),
      myExceeded: false, myGaugeCount: 3, myPos: 4, myLife: 25, oppLife: 25, iInitiated: true,
    });

    const es = new Engine('sol', 'axl');
    const sol = es.P('p1'), axl = es.P('p2');
    sol.pos = 2; axl.pos = 7;
    const weakR5 = { uid: 'w5', key: 'w5', name: 'WeakPoke', type: 'normal', range: [1, 5], pow: 1, spd: 1, arm: 0, grd: 0 };
    sol.hand = [weakR5];
    sol.gauge = [cardByKey('sol', 'grasp'), cardByKey('sol', 'sweep')];
    const boostCard = cardByKey('sol', 'sol_gun_flame') || cardByKey('sol', 'sweep');
    const solRejectsBadCancel = !shouldAICancel({
      player: sol, oppPublic: publicInfoOf(axl), boostCard, dist: 5, myBoostMods: boostModsFromKeys([]), rng: () => 0.1,
    });

    const er = new Engine('ragna', 'jin');
    const ragna = er.P('p1'), jin = er.P('p2');
    ragna.astralState = 'out_of_play';
    ragna.life = 20;
    ragna.deck = ragna.deck.slice(0, 4);
    ragna.discard = new Array(10).fill(null).map(() => cardByKey('ragna', 'sweep'));
    ragna.reshuffleUsed = false;
    const act = chooseAction({
      me: ragna, mePublicFull: ragna, oppPublic: publicInfoOf(jin),
      canExceed: false, rng: () => 0.1, randomness: 0, myBoostMods: boostModsFromKeys([]),
    });

    return {
      cappedRespFreq: eq.opp[1],
      zeroBluffOnDeadCard,
      solRejectsBadCancel,
      astralReshuffleTriggered: act && act.type === 'reshuffle',
    };
  })()`);

  assert.ok(res.cappedRespFreq <= 0.25, 'Rare answer must stay bounded near its availability cap');
  assert.equal(res.zeroBluffOnDeadCard, true);
  assert.equal(res.solRejectsBadCancel, true);
  assert.equal(res.astralReshuffleTriggered, true);
});

test('AI-vs-AI smoke simulation across upgraded roster archetypes completes cleanly without hangs or rule violations', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{ completed: number; total: number; violations: string[]; unfinished: string[] }>(`(() => {
    const origRandom = Math.random;
    let seed = 0x1a2b3c4d;
    Math.random = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const matchups = [
      ['millia', 'sol'],
      ['leo', 'anji'],
      ['noel', 'platinum'],
      ['baiken', 'hakumen'],
    ];
    const violations = [];
    const unfinished = [];
    let completed = 0;
    for (const [c1, c2] of matchups) {
      const g = new GameController(c1, c2, 'champion');
      G = g;
      g.confirmMulligan();
      let steps = 0;
      while (g.mode !== 'game_over' && !g.engine.winner && steps++ < 900) {
        if (g.engine.active === g.aiId && g.mode === 'awaiting_action') {
          g.runAITurn();
        } else if (g.engine.active === g.humanId && g.mode === 'awaiting_action') {
          const me = g.human(), opp = g.ai();
          const act = chooseAction({ me, mePublicFull: me, oppPublic: publicInfoOf(opp), canExceed: g.engine.canExceed(me), rng: Math.random, randomness: 0, myBoostMods: g.engine.activeBoostMods(me), turnNumber: g.engine.turn });
          if (act.type === 'strike') {
            const aSelRes = chooseStrikeSelection({
              hand: me.hand, myPos: me.pos, oppPublic: publicInfoOf(opp), iAmInitiator: true, rng: Math.random,
              samples: 32, buildExCardFn: (a, b) => g.engine.buildExCard(a, b),
              myBoostMods: g.engine.activeBoostMods(me), randomness: 0,
              myGaugeCount: g.engine.gaugeCount(me), myExceeded: me.exceeded,
              myCharacterKey: me.characterKey, myEddiePos: me.eddiePos, meFull: me, turnNumber: g.engine.turn,
            });
            const sel = aSelRes.selection;
            if (sel.type === 'wildswing') { g.startStrike(); g.pickWildSwing(); }
            else if (sel.type === 'ex') { g.startStrike(); g.pickExStrike(sel.uid1, sel.uid2); }
            else if (sel.type === 'hand') { g.startStrike(); g.pickStrikeCard(sel.uid); }
            else g.actionPrepare();
          } else if (act.type === 'move' && Number.isInteger(act.target)) {
            const dist = g.engine.range(me, opp);
            const dir = dist > act.target ? 'advance' : (dist < act.target ? 'retreat' : null);
            const amt = Math.min(3, Math.abs(dist - act.target));
            const maxUseful = dir ? g.engine.maxUsefulSpaces(me, opp, dir) : 0;
            const moveAmt = Math.min(amt || 1, maxUseful);
            const simForce = dir === 'advance' ? g.engine.simulateAdvance(me.pos, opp.pos, moveAmt).force : moveAmt;
            const totalForce = [...me.hand, ...me.gauge].reduce((s, c) => s + g.engine.forceValueOfCard(c), 0);
            if (dir && moveAmt > 0 && totalForce >= simForce && pickForceCardsMRV(me, simForce)) {
              g.startMove(); g.setMoveDir(dir);
              if (moveAmt > 1) g.adjustMoveSpaces(moveAmt - 1);
              g.confirmMove();
            } else g.actionPrepare();
          } else if (act.type === 'exceed' && g.engine.canExceed(me)) g.actionExceed();
          else if (act.type === 'reshuffle' && !me.reshuffleUsed) g.actionReshuffle();
          else if (act.type === 'action' && CHARACTERS[me.characterKey].action) g.actionSpecial();
          else if (act.type === 'boost' && act.uid) g.pickBoostCard(act.uid);
          else g.actionPrepare();
        } else if (g.mode === 'move_force_select') {
          const p = g.human(); const needed = g.sel.force != null ? g.sel.force : (g.sel.forceCost || 0);
          const uids = pickForceCardsMRV(p, needed) || [];
          g.sel.chosen = uids; g.confirmMoveForce();
        } else if (g.mode === 'boost_force_select') {
          const p = g.human(); const needed = g.sel.need != null ? g.sel.need : (g.sel.cost || 0);
          const uids = pickForceCardsMRV(p, needed, g.sel.cardUid) || [];
          g.sel.chosen = uids; g.confirmBoostForce();
        } else if (g.mode === 'boost_bonus_force_select') { g.sel.bonusChosen = []; g.confirmBonusForce(); }
        else if (g.mode === 'name_choice') { const opts = (g.sel && g.sel.namePool) || (g.sel && g.sel.pool) || []; if (opts.length) g.pickNamedKey(opts[0]); else { g.mode = 'awaiting_action'; g.actionPrepare(); } }
        else if (g.mode === 'name_range_choice' || g.mode === 'range_name_choice') g.pickNamedRange(1);
        else if (g.mode === 'boost_target_choice') { const t = (g.sel && g.sel.boostTargets && g.sel.boostTargets[0]); if (t) g.pickBoostTarget(t.uid); else { g.mode = 'awaiting_action'; g.actionPrepare(); } }
        else if (g.mode === 'decklook_choice') g.confirmDeckLookChoice('skip');
        else if (g.mode === 'strike_select') {
          const p = g.human();
          const valid = p.hand.find(c => g.engine.isValidStrikeCard(p, c) && (c.type !== 'ultra' || g.engine.gaugeCount(p) >= (c.gaugeCost || 0)));
          if (valid) g.pickStrikeCard(valid.uid); else g.pickWildSwing();
        } else if (g.mode === 'defend_select') {
          const p = g.human();
          if (g.sel && g.sel.forcedWildSwingOnly) g.humanDefend({ type: 'wildswing' });
          else if (g.sel && g.sel.forcedUid) g.humanDefend({ type: 'hand', uid: g.sel.forcedUid });
          else {
            const selRes = chooseStrikeSelection({
              hand: p.hand, myPos: p.pos, oppPublic: publicInfoOf(g.ai()), iAmInitiator: false, rng: Math.random,
              samples: 24, buildExCardFn: (a, b) => g.engine.buildExCard(a, b),
              myBoostMods: g.engine.activeBoostMods(p), randomness: 0,
              myGaugeCount: g.engine.gaugeCount(p), myExceeded: p.exceeded,
              myCharacterKey: p.characterKey, myEddiePos: p.eddiePos, meFull: p, turnNumber: g.engine.turn,
              oppKnownStrike: (g.pendingAiAttack && g.pendingAiAttack.faceUp && !g.pendingAiAttack.fromWildSwing) ? g.pendingAiAttack : null,
            });
            g.humanDefend(selRes.selection);
          }
        } else if (g.mode === 'critical_choice') g.resolveCriticalChoice(false);
        else if (g.mode === 'face_up_choice') g.resolveFaceUpChoice(false);
        else if (g.mode === 'set_time_option_choice') g.resolveSetTimeOption(false);
        else if (g.mode === 'strike_result') g.continueAfterStrikeResult();
        else if (g.mode === 'discard_to_seven') {
          const p = g.human(); const maxH = g.engine.getMaxHandSize(p.characterKey);
          g.sel.chosen = p.hand.slice(0, p.hand.length - maxH).map(c => c.uid); g.confirmDiscardToSeven();
        } else if (g.mode === 'overdrive_choice') g.resolveOverdriveChoice(((g.sel.options || [])[0] || {}).key || 'skip');
        else if (g.mode === 'grasp_choice') g.resolveGraspChoice(1, 'retreat');
        else if (g.mode === 'block_force_choice') { g.sel.chosen = []; g.confirmBlockForce(); }
        else if (g.mode === 'named_choice_effect') g.resolveNamedChoiceEffect(((g.sel.request.options || [])[0] || {}).key || null);
        else if (g.mode === 'may_exceed_choice') g.resolveMayExceedChoice(true);
        else if (g.mode === 'hadoken_recycle_choice') g.resolveHadokenRecycle(false);
        else if (g.mode === 'sustain_choice') g.resolveSustainChoice(true);
        else if (g.mode === 'sustain_choice_paid') g.resolveSustainChoicePaid(false);
        else if (g.mode === 'optional_force_spend_pow_choice') g.resolveOptionalForceSpendPow(0);
        else if (g.mode === 'optional_gauge_spend_choice') g.resolveOptionalGaugeSpend(false);
        else if (g.mode === 'optional_retreat_choice') g.resolveOptionalRetreat(false);
        else if (g.mode === 'push_pull_choice') g.pickPushPullDirection('push');
        else if (g.mode === 'move_direction_choice') g.pickMoveDirection('advance');
        else if (g.mode === 'place_eddie_choice') g.resolvePlaceEddie(null);
        else if (g.mode === 'eddie_space_choice') g.pickEddieSpace(g.sel.spaces[0]);
        else if (g.mode === 'cancel_choice') g.resolveCancelChoice(false);
        else if (g.mode === 'may_strike_choice') g.resolveMayStrikeChoice(false);
        else if (g.mode === 'retreat_after_boost_choice') g.resolveRetreatAfterBoostChoice(false);
        else if (g.mode === 'char_exceed_strike_choice' || g.mode === 'char_exceed_action_choice') g.finishNonStrikeAction();
        else if (g.mode === 'range_discard_choice') g.resolveRangeDiscardChoice(g.sel.matchingCards[0].uid);
        else if (g.mode === 'special_move1') g.resolveSpecialMove1('advance');
        else { g.mode = 'awaiting_action'; g.actionPrepare(); }

        const p1 = g.engine.P('p1'), p2 = g.engine.P('p2');
        if (Number.isNaN(p1.life) || Number.isNaN(p2.life)) violations.push(c1 + ' vs ' + c2 + ': NaN life');
        if (p1.pos === p2.pos) violations.push(c1 + ' vs ' + c2 + ': overlapping tokens');
        if (p1.pos < 0 || p1.pos >= BOARD_SIZE || p2.pos < 0 || p2.pos >= BOARD_SIZE) violations.push(c1 + ' vs ' + c2 + ': OOB pos');
      }
      if (g.engine.winner) completed++;
      else unfinished.push(c1 + ' vs ' + c2 + ' (mode=' + g.mode + ', life=' + g.engine.P('p1').life + '/' + g.engine.P('p2').life + ')');
    }
    Math.random = origRandom;
    return { completed, total: matchups.length, violations, unfinished };
  })()`);

  assert.deepEqual(Array.from(res.violations), []);
  assert.deepEqual(Array.from(res.unfinished), []);
  assert.equal(res.completed, res.total);
});

test('Astral Heat (Burst sealAfterUse & riders), Overdrive AI (Hakumen & directional), and Card-Naming Boosts (Reading, Parry, Shadaloo Intelligence, Intimidate)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    astralBurstSeals: boolean;
    astralBurstDraws2AndBonus: boolean;
    akumetsuCleanupSeals: boolean;
    oppAstralTrackedInPoolAndSample: boolean;
    burstProtectedFromForcePitch: boolean;
    nuAstralPow13AtR1: boolean;
    ragnaAstralPow14At1Life: boolean;
    jinAstralGuardEqualsHand: boolean;
    bangAstralRetreatsAndScalesDiscard: boolean;
    tagerAstralPullsFromR3: boolean;
    hakumenFreeUltraInExceed: boolean;
    bangFreeHyperShadowstep: boolean;
    hakumenOdPicksUltraOverWeakNormal: boolean;
    ragnaOdDeclinesPushWithR1Hand: boolean;
    ragnaOdPushesWithR2Hand: boolean;
    tagerOdPullsAtR2WithR1Hand: boolean;
    anjiMatsuriUsesNormalName: boolean;
    skullDiverStrikesOnHitAndRevealsOnMiss: boolean;
    parryPrefers2CopyLiveOver1CopyOr0Copy: boolean;
    readingNamesNormalWeBeatAndFollowupSelectsCounter: boolean;
    intimidateTargetsHighValueKnownRange: boolean;
  }>(`(() => {
    // 1. Astral Heat Burst seals into sealedCards instead of discard, draws 2, and grants bonusAction
    const e1 = new Engine('ragna', 'jin');
    const ragna = e1.P('p1'), jin = e1.P('p2');
    e1.manualReshuffle(ragna);
    e1.endOfTurnDraw(ragna);
    const astralInHand = ragna.hand.find(c => c.key === 'ragna_black_onslaught');
    const handBeforeBurst = ragna.hand.length;
    const burstRes = e1.playBoost(ragna, jin, astralInHand.uid, []);
    const astralBurstSeals = ragna.sealedCards.some(c => c.key === 'ragna_black_onslaught') && !ragna.discard.some(c => c.key === 'ragna_black_onslaught');
    const astralBurstDraws2AndBonus = burstRes.ok && burstRes.bonusAction === true && ragna.hand.length === handBeforeBurst - 1 + 2;

    // 2. Hakumen's Akumetsu seals on Cleanup after a Strike
    const eH = new Engine('hakumen', 'jin');
    const haku = eH.P('p1'), jin2 = eH.P('p2');
    haku.exceeded = true;
    const akumetsu = Object.assign({}, cardByKey('hakumen', 'haku_akumetsu'), { uid: 'ak_1' });
    const focusDef = Object.assign({}, cardByKey('jin', 'focus'), { uid: 'fo_1' });
    haku.pos = 3; jin2.pos = 4;
    const gen = eH.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: akumetsu, ex: false }, defenderSel: { card: focusDef, ex: false } });
    while (!gen.next().done) {}
    const akumetsuCleanupSeals = haku.sealedCards.some(c => c.key === 'haku_akumetsu') && !haku.discard.some(c => c.key === 'haku_akumetsu');

    // 3. Opponent Astral Heat tracking after Manual Reshuffle (astralState === 'in_hand')
    e1.manualReshuffle(jin);
    e1.endOfTurnDraw(jin);
    const jinPub = publicInfoOf(jin);
    const jinPool = unseenPoolForOpponent(jinPub);
    const jinSample = sampleOpponentHand(jinPub, () => 0.5);
    const oppAstralTrackedInPoolAndSample = jinPub.astralState === 'in_hand' &&
      jinPool.includes('jin_arctic_dungeon') &&
      jinSample.some(c => c && c.key === 'jin_arctic_dungeon');

    // 4. Astral Burst is protected from being pitched as Force fodder
    const astralCard = cardByKey('ragna', 'ragna_black_onslaught');
    const normalUltra = cardByKey('ragna', 'ragna_carnage_scissors');
    const astralForceCost = computeForceDiscardCost(astralCard, { player: ragna, zone: 'hand', lethalEmergency: false, dist: 2 });
    const ultraForceCost = computeForceDiscardCost(normalUltra, { player: ragna, zone: 'hand', lethalEmergency: false, dist: 2 });
    const burstProtectedFromForcePitch = astralForceCost > ultraForceCost + 2.0;

    // 5. Astral Heat & Season 5 attack riders in evalMatchupDetail
    const blockDummy = cardByKey('ryu', 'focus');
    const nuAstral = cardByKey('nu13', 'nu_sword_of_destruction');
    const nuD = evalMatchupDetail({
      myCard: nuAstral, myPos: 3, myBoostMods: boostModsFromKeys([]),
      oppCard: blockDummy, oppPos: 4, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myExceeded: false, oppExceeded: false,
      myCharacterKey: 'nu13', oppCharacterKey: 'ryu', myGaugeCount: 3, oppGaugeCount: 0,
    });
    const nuAstralPow13AtR1 = nuD.myHits && nuD.myDmg === 11; // 3 base + 10 R1 bonus - 2 ARM on Focus = 11

    const ragnaAstralD = evalMatchupDetail({
      myCard: astralCard, myPos: 2, myBoostMods: boostModsFromKeys([]),
      oppCard: cardByKey('ryu', 'sweep'), oppPos: 4, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myExceeded: false, oppExceeded: false,
      myCharacterKey: 'ragna', oppCharacterKey: 'ryu', myGaugeCount: 4, oppGaugeCount: 0,
      myLife: 1, oppLife: 20,
    });
    const ragnaAstralPow14At1Life = ragnaAstralD.myHits && ragnaAstralD.myDmg === 12; // 6 base + 6 at 1 life = 12

    const jinAstral = cardByKey('jin', 'jin_arctic_dungeon');
    const jinAstralD = evalMatchupDetail({
      myCard: jinAstral, myPos: 2, myBoostMods: boostModsFromKeys([]),
      oppCard: cardByKey('ryu', 'assault'), oppPos: 3, oppBoostMods: boostModsFromKeys([]),
      iInitiated: false, myExceeded: false, oppExceeded: false,
      myCharacterKey: 'jin', oppCharacterKey: 'ryu', myGaugeCount: 4, oppGaugeCount: 0,
      myHandCount: 6, oppHandCount: 5,
    });
    const jinAstralGuardEqualsHand = !jinAstralD.iStunned && jinAstralD.myHits; // Assault deals 4 <= 6 Guard, so Jin is NOT stunned and hits back!

    const bangAstral = cardByKey('bang', 'bang_the_ultimate_bang');
    const bangAstralD = evalMatchupDetail({
      myCard: bangAstral, myPos: 2, myBoostMods: boostModsFromKeys([]),
      oppCard: cardByKey('ryu', 'sweep'), oppPos: 4, oppBoostMods: boostModsFromKeys([]), // start at dist 2, Before: Retreat 1 -> dist 3!
      iInitiated: true, myExceeded: false, oppExceeded: false,
      myCharacterKey: 'bang', oppCharacterKey: 'ryu', myGaugeCount: 4, oppGaugeCount: 0,
      myDiscardCount: 10,
    });
    const bangAstralRetreatsAndScalesDiscard = bangAstralD.myHits && bangAstralD.myDmg === 12; // 2 base + 10 discard = 12

    const tagerAstral = cardByKey('tager', 'tager_king_of_tager');
    const tagerAstralPullsFromR3 = isEffectivelyInRange(tagerAstral, 3, boostModsFromKeys([]), 'tager', false);

    const hakumenFreeUltraInExceed = effectiveUltraGaugeCost(cardByKey('hakumen', 'haku_kokuujin_shippu'), 'hakumen', true) === 0;
    const bang4SpecOd = ['bang_shuriken', 'bang_pulverizing_blast', 'bang_palm_thrust', 'bang_void_tempest_kick'];
    const bangFreeHyperShadowstep = effectiveUltraGaugeCost(cardByKey('bang', 'bang_hyper_shadowstep'), 'bang', true, bang4SpecOd) === 0;

    // 6. Overdrive AI: Hakumen picks his 0-cost Ultra over a weak Normal; Ragna & Tager respect hand ranges
    const hShippu = Object.assign({}, cardByKey('hakumen', 'haku_kokuujin_shippu'), { uid: 'od_shippu' });
    const hFocus = Object.assign({}, cardByKey('hakumen', 'focus'), { uid: 'od_focus' });
    haku.overdrive = [hFocus, hShippu];
    haku.hand = [cardByKey('hakumen', 'grasp')];
    haku.pos = 2; jin2.pos = 4;
    const hakuOdChoice = chooseOverdriveOption({
      options: CHARACTERS.hakumen.overdrive.options(eH, haku),
      me: haku, oppPublic: publicInfoOf(jin2), engine: eH, rng: () => 0.1, randomness: 0,
    });
    const hakumenOdPicksUltraOverWeakNormal = hakuOdChoice === 'od_shippu';

    ragna.pos = 3; jin.pos = 4; // dist 1
    ragna.hand = [cardByKey('ragna', 'grasp'), cardByKey('ragna', 'ragna_hells_fang')]; // R1-focused hand
    const ragnaOdR1 = chooseOverdriveOption({
      options: CHARACTERS.ragna.overdrive.options(ragna),
      me: ragna, oppPublic: publicInfoOf(jin), engine: e1, rng: () => 0.1, randomness: 0,
    });
    ragna.hand = [cardByKey('ragna', 'ragna_black_onslaught'), cardByKey('ragna', 'sweep')]; // R2-3 hand
    const ragnaOdR2 = chooseOverdriveOption({
      options: CHARACTERS.ragna.overdrive.options(ragna),
      me: ragna, oppPublic: publicInfoOf(jin), engine: e1, rng: () => 0.1, randomness: 0,
    });
    const ragnaOdDeclinesPushWithR1Hand = ragnaOdR1 === 'decline';
    const ragnaOdPushesWithR2Hand = ragnaOdR2 === 'push';

    const eT = new Engine('tager', 'jin');
    const tager = eT.P('p1'), jinT = eT.P('p2');
    tager.pos = 2; jinT.pos = 4; // dist 2
    tager.hand = [cardByKey('tager', 'tager_gigantic_tager_driver'), cardByKey('tager', 'grasp')]; // R1-only hand
    const tagerOdChoice = chooseOverdriveOption({
      options: CHARACTERS.tager.overdrive.options(tager),
      me: tager, oppPublic: publicInfoOf(jinT), engine: eT, rng: () => 0.1, randomness: 0,
    });
    const tagerOdPullsAtR2WithR1Hand = tagerOdChoice === 'pull';

    // 7. Card-Naming Boosts: Anji Matsuri uses normal_name; Somersault Skull Diver triggers Strike on hit
    const anjiMatsuri = cardByKey('anji', 'anji_kachofuugetsu_kai');
    const anjiMatsuriUsesNormalName = !!(anjiMatsuri.boost && anjiMatsuri.boost.choice && anjiMatsuri.boost.choice.kind === 'normal_name');

    const eB = new Engine('mbison', 'ryu');
    const bison = eB.P('p1'), ryuB = eB.P('p2');
    const skull1 = Object.assign({}, cardByKey('mbison', 'somersault_skull_diver'), { uid: 'sd_1' });
    const skull2 = Object.assign({}, cardByKey('mbison', 'somersault_skull_diver'), { uid: 'sd_2' });
    const fodder1 = Object.assign({}, cardByKey('mbison', 'grasp'), { uid: 'fod_1' });
    const fodder2 = Object.assign({}, cardByKey('mbison', 'grasp'), { uid: 'fod_2' });
    bison.hand = [skull1, skull2, fodder1, fodder2];
    ryuB.hand = [Object.assign({}, cardByKey('ryu', 'sweep'), { uid: 'ryu_sw' })];
    const missRes = eB.playBoost(bison, ryuB, 'sd_1', [], { namedCardKey: 'grasp' });
    const hitRes = eB.playBoost(bison, ryuB, 'sd_2', [], { namedCardKey: 'sweep' });
    const skullDiverStrikesOnHitAndRevealsOnMiss =
      missRes.ok && !missRes.triggersStrike && !!ryuB.revealedHand && ryuB.knownHandKeys.includes('sweep') &&
      hitRes.ok && hitRes.triggersStrike && ryuB.discard.some(c => c.key === 'sweep');

    // 8. chooseNamedCardKey copy-count weighting for Parry ('discard') and matchup-aware Reading ('force_normal')
    const eP = new Engine('ryu', 'ken');
    const ryuP = eP.P('p1'), kenP = eP.P('p2');
    ryuP.pos = 2; kenP.pos = 4; // dist 2 (both sweep and spike are in range)
    // Put 1 copy of sweep in discard so sweep has only 1 unseen copy left, while spike (5 POW, 2 unseen copies) has both copies unseen
    kenP.discard = [cardByKey('ken', 'sweep')];
    const parryPick = chooseNamedCardKey({
      oppPublic: publicInfoOf(kenP),
      pool: ['sweep', 'spike'],
      rng: () => 0.9,
      randomness: 0,
      mode: 'discard',
    });
    const parryPrefers2CopyLiveOver1CopyOr0Copy = parryPick === 'spike';

    // Reading: Ryu at dist 2 holds ONLY Spike (Range 2-3, 5 POW, 3 SPD, Ignore Armor/Guard) + Focus (to boost).
    // Against opponent's Focus (SPD 1, 2 ARM, 4 GRD) or Block (SPD 0, 2 ARM, 3 GRD), Spike ignores Armor/Guard and stuns for 5-0!
    // Against opponent's Cross (SPD 6, 3 POW, Retreat 3) or Dive (SPD 5, 5 POW), Spike (SPD 3) gets hit first!
    ryuP.pos = 2; kenP.pos = 4; // dist 2
    const focusBoostCard = Object.assign({}, cardByKey('ryu', 'focus'), { uid: 'f_boost' });
    const spikeAttackCard = Object.assign({}, cardByKey('ryu', 'spike'), { uid: 'sp_atk' });
    const graspWhiffCard = Object.assign({}, cardByKey('ryu', 'grasp'), { uid: 'gr_whiff' });
    ryuP.hand = [focusBoostCard, spikeAttackCard, graspWhiffCard];
    kenP.hand = [cardByKey('ken', 'focus'), cardByKey('ken', 'cross')];
    eP.recordHandReveal(kenP);
    const readingPick = chooseNamedCardKey({
      oppPublic: publicInfoOf(kenP),
      pool: ['cross', 'focus'],
      rng: () => 0.1,
      randomness: 0,
      mode: 'force_normal',
      me: ryuP,
      myBoostMods: eP.activeBoostMods(ryuP),
      excludeUid: 'f_boost',
    });
    // Now verify that when activeReadingKey === 'focus', chooseStrikeSelection picks Spike (which crushes Focus at dist 2)
    const readingFollowup = chooseStrikeSelection({
      hand: [spikeAttackCard, graspWhiffCard],
      myPos: ryuP.pos,
      oppPublic: publicInfoOf(kenP),
      iAmInitiator: true,
      rng: () => 0.1,
      samples: 48,
      buildExCardFn: (a, b) => eP.buildExCard(a, b),
      myBoostMods: eP.activeBoostMods(ryuP),
      randomness: 0,
      myGaugeCount: 0,
      myExceeded: false,
      myCharacterKey: 'ryu',
      meFull: ryuP,
      activeReadingKey: 'focus',
    });
    const readingNamesNormalWeBeatAndFollowupSelectsCounter =
      readingPick === 'focus' &&
      readingFollowup.selection.type === 'hand' &&
      readingFollowup.selection.uid === 'sp_atk';

    // 9. chooseRangeToName targets known high-value range when opponent hand is revealed
    kenP.hand = [cardByKey('ken', 'hadoken_ken')]; // Range 3-5
    eP.recordHandReveal(kenP);
    const namedRange = chooseRangeToName({ rng: () => 0.1, randomness: 0, oppPublic: publicInfoOf(kenP) });
    const intimidateTargetsHighValueKnownRange = namedRange >= 3 && namedRange <= 5;

    return {
      astralBurstSeals,
      astralBurstDraws2AndBonus,
      akumetsuCleanupSeals,
      oppAstralTrackedInPoolAndSample,
      burstProtectedFromForcePitch,
      nuAstralPow13AtR1,
      ragnaAstralPow14At1Life,
      jinAstralGuardEqualsHand,
      bangAstralRetreatsAndScalesDiscard,
      tagerAstralPullsFromR3,
      hakumenFreeUltraInExceed,
      bangFreeHyperShadowstep,
      hakumenOdPicksUltraOverWeakNormal,
      ragnaOdDeclinesPushWithR1Hand,
      ragnaOdPushesWithR2Hand,
      tagerOdPullsAtR2WithR1Hand,
      anjiMatsuriUsesNormalName,
      skullDiverStrikesOnHitAndRevealsOnMiss,
      parryPrefers2CopyLiveOver1CopyOr0Copy,
      readingNamesNormalWeBeatAndFollowupSelectsCounter,
      intimidateTargetsHighValueKnownRange,
    };
  })()`);

  assert.equal(res.astralBurstSeals, true);
  assert.equal(res.astralBurstDraws2AndBonus, true);
  assert.equal(res.akumetsuCleanupSeals, true);
  assert.equal(res.oppAstralTrackedInPoolAndSample, true);
  assert.equal(res.burstProtectedFromForcePitch, true);
  assert.equal(res.nuAstralPow13AtR1, true);
  assert.equal(res.ragnaAstralPow14At1Life, true);
  assert.equal(res.jinAstralGuardEqualsHand, true);
  assert.equal(res.bangAstralRetreatsAndScalesDiscard, true);
  assert.equal(res.tagerAstralPullsFromR3, true);
  assert.equal(res.hakumenFreeUltraInExceed, true);
  assert.equal(res.bangFreeHyperShadowstep, true);
  assert.equal(res.hakumenOdPicksUltraOverWeakNormal, true);
  assert.equal(res.ragnaOdDeclinesPushWithR1Hand, true);
  assert.equal(res.ragnaOdPushesWithR2Hand, true);
  assert.equal(res.tagerOdPullsAtR2WithR1Hand, true);
  assert.equal(res.anjiMatsuriUsesNormalName, true);
  assert.equal(res.skullDiverStrikesOnHitAndRevealsOnMiss, true);
  assert.equal(res.parryPrefers2CopyLiveOver1CopyOr0Copy, true);
  assert.equal(res.readingNamesNormalWeBeatAndFollowupSelectsCounter, true);
  assert.equal(res.intimidateTargetsHighValueKnownRange, true);
});

test('Mid-strike decisions (optional Force spend, Block Force, sustain, Platinum reveal, Hadoken recycle) & Face-up EV work accurately', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    forceSpendForStunExact: number;
    forceSpendSkippedChip: number;
    forceSpendExactLethal: number;
    blockPaysToAvoidStun: number;
    blockSkipsMinorChip: number;
    platDeclinesDeckOutReveal: boolean;
    platRevealsNormally: boolean;
    platSustainsBetterBoostUid: boolean;
    hadokenSkipsCloseDuplicate: boolean;
    hadokenRecyclesSingleCopy: boolean;
    faceUpRejectsVulnerableExpose: boolean;
    faceUpAcceptsWinningBoost: boolean;
  }>(`(() => {
    const detRng = () => 0.5;
    const fillerHand = [
      cardByKey('cviper', 'grasp'),
      cardByKey('cviper', 'sweep'),
      cardByKey('cviper', 'assault'),
      cardByKey('cviper', 'cross'),
    ];

    // 1. optional_force_spend_pow (Temple Massage / Thunder Knuckle)
    const forceSpendForStunExact = resolveAIStrikeRequest({
      type: 'optional_force_spend_pow', max: 4, powPerForce: 1,
      currentPow: 4, defenderArm: 0, defenderGrd: 5, defenderLife: 25,
      defenderStunImmune: false, isFirstActivation: true,
    }, detRng, 0, { hand: fillerHand, gauge: [], oppLife: 25 });

    const forceSpendSkippedChip = resolveAIStrikeRequest({
      type: 'optional_force_spend_pow', max: 4, powPerForce: 1,
      currentPow: 5, defenderArm: 0, defenderGrd: 3, defenderLife: 25,
      defenderStunImmune: false, isFirstActivation: true,
    }, detRng, 0, { hand: fillerHand, gauge: [], oppLife: 25 });

    const forceSpendExactLethal = resolveAIStrikeRequest({
      type: 'optional_force_spend_pow', max: 4, powPerForce: 1,
      currentPow: 4, defenderArm: 0, defenderGrd: 10, defenderLife: 6,
      defenderStunImmune: true, isFirstActivation: true,
    }, detRng, 0, { hand: fillerHand, gauge: [], oppLife: 6 });

    // 2. block_force: pay exact to avoid stun, skip minor chip
    const blockPaysToAvoidStun = resolveAIStrikeRequest({
      type: 'block_force', maxForce: 4, ignoreArmor: false,
      attackerPow: 7, defenderArmBase: 2, defenderGuard: 3,
    }, detRng, 0, { myLife: 25, lethalEmergency: false });

    const blockSkipsMinorChip = resolveAIStrikeRequest({
      type: 'block_force', maxForce: 4, ignoreArmor: false,
      attackerPow: 4, defenderArmBase: 2, defenderGuard: 3,
    }, detRng, 0, { myLife: 25, lethalEmergency: false });

    // 3. Platinum named_choice_effect: deck-out guard + sustain highest contextual boost UID
    const platDeclinesDeckOutReveal = resolveAIStrikeRequest({
      type: 'named_choice_effect', allowDecline: true,
      options: [{ key: 'reveal', label: 'Reveal top card' }],
    }, detRng, 0, { deckCount: 1, reshuffleUsed: true }) === null;

    const platRevealsNormally = resolveAIStrikeRequest({
      type: 'named_choice_effect', allowDecline: true,
      options: [{ key: 'reveal', label: 'Reveal top card' }],
    }, detRng, 0, { deckCount: 6, reshuffleUsed: false }) === 'reveal';

    const goodB = Object.assign({}, cardByKey('platinum', 'plat_happy_magicka'), { uid: 'b_good' });
    const badB = Object.assign({}, cardByKey('cviper', 'burning_dance'), { uid: 'b_bad' }); // negative oppPowMod boost
    const platSustained = resolveAIStrikeRequest({
      type: 'named_choice_effect', allowDecline: true,
      options: [{ key: 'b_bad', label: 'Bad' }, { key: 'b_good', label: 'Good' }],
    }, detRng, 0, {
      hand: [cardByKey('platinum', 'sweep')],
      dist: 2,
      boostsInPlay: [{ card: badB }, { card: goodB }],
      characterKey: 'platinum',
      myExceeded: true,
    });

    // 4. hadoken_recycle: skip duplicate at close range, recycle normal single copy
    const h1 = cardByKey('ryu', 'hadoken_ryu'), h2 = cardByKey('ryu', 'hadoken_ryu');
    const hadokenSkipsCloseDuplicate = resolveAIStrikeRequest({
      type: 'hadoken_recycle', discardCount: 3, cardKey: 'hadoken_ryu',
    }, detRng, 0, { hand: [h1, h2], dist: 1, deckCount: 10 }) === false;

    const hadokenRecyclesSingleCopy = resolveAIStrikeRequest({
      type: 'hadoken_recycle', discardCount: 3, cardKey: 'hadoken_ryu',
    }, detRng, 0, { hand: [cardByKey('ryu', 'grasp')], dist: 4, deckCount: 10 }) === true;

    // 5. chooseFaceUp context EV
    const eFu = new Engine('sagat', 'ryu');
    const sagat = eFu.P('p1'), ryu = eFu.P('p2');
    sagat.pos = 4; ryu.pos = 5; // dist 1
    // Opponent holds Spike & Cross (known): exposing Ultra/slow card vs Focus vs fast counter
    const slowBig = { uid: 'sb1', key: 'tiger_cannon', name: 'Tiger Cannon', type: 'ultra', range: [1, 3], pow: 6, spd: 2, arm: 0, grd: 0 };
    ryu.hand = [cardByKey('ryu', 'grasp'), cardByKey('ryu', 'dive')];
    eFu.recordHandReveal(ryu);
    // When opponent holds only Grasp (SPD 7, Range 1, POW 3) vs Tiger Cannon (SPD 2 -> face-up Sagat gives +1 SPD -> SPD 3, still loses to Grasp!)
    // Actually face-up makes opponent deterministically pick Grasp over slower cards if hand has mixed cards:
    ryu.hand = [cardByKey('ryu', 'focus'), cardByKey('ryu', 'grasp')];
    eFu.recordHandReveal(ryu);
    // Suppose Sagat sets Sweep (POW 5, SPD 2): hidden Ryu might play Dive/Sweep/etc.; revealed Sweep lets Ryu guarantee Grasp/Focus depending on matchup!
    // Conversely, Sagat Tiger Knee (SPD 4 -> face-up SPD 5) vs Ryu holding Assault (SPD 4): +1 SPD beats Assault cleanly!
    const atkKnee = Object.assign({}, cardByKey('sagat', 'sagat_tiger_knee') || { key: 'tk', type: 'special', range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 2 });
    ryu.hand = [cardByKey('ryu', 'assault')];
    eFu.recordHandReveal(ryu);
    const faceUpAcceptsWinningBoost = chooseFaceUp({
      card: atkKnee, rng: detRng, randomness: 0,
      myPos: 3, oppPublic: publicInfoOf(ryu),
      myCharacterKey: 'sagat', myExceeded: false, myGaugeCount: 0, myLife: 25, iInitiated: true,
    });
    const vulnerableCard = { uid: 'v1', key: 'v1', type: 'special', range: [1, 2], pow: 4, spd: 3, arm: 0, grd: 2 };
    ryu.hand = [cardByKey('ryu', 'grasp'), cardByKey('ryu', 'focus')];
    eFu.recordHandReveal(ryu);
    const faceUpRejectsVulnerableExpose = !chooseFaceUp({
      card: vulnerableCard, rng: detRng, randomness: 0,
      myPos: 4, oppPublic: publicInfoOf(ryu),
      myCharacterKey: 'sagat', myExceeded: false, myGaugeCount: 0, myLife: 25, iInitiated: true,
    });

    return {
      forceSpendForStunExact,
      forceSpendSkippedChip,
      forceSpendExactLethal,
      blockPaysToAvoidStun,
      blockSkipsMinorChip,
      platDeclinesDeckOutReveal,
      platRevealsNormally,
      platSustainsBetterBoostUid: platSustained === 'b_good',
      hadokenSkipsCloseDuplicate,
      hadokenRecyclesSingleCopy,
      faceUpRejectsVulnerableExpose,
      faceUpAcceptsWinningBoost,
    };
  })()`);

  assert.equal(res.forceSpendForStunExact, 2);
  assert.equal(res.forceSpendSkippedChip, 0);
  assert.equal(res.forceSpendExactLethal, 2);
  assert.equal(res.blockPaysToAvoidStun, 1);
  assert.equal(res.blockSkipsMinorChip, 0);
  assert.equal(res.platDeclinesDeckOutReveal, true);
  assert.equal(res.platRevealsNormally, true);
  assert.equal(res.platSustainsBetterBoostUid, true);
  assert.equal(res.hadokenSkipsCloseDuplicate, true);
  assert.equal(res.hadokenRecyclesSingleCopy, true);
  assert.equal(res.faceUpAcceptsWinningBoost, true);
  assert.equal(res.faceUpRejectsVulnerableExpose, true);
});

test('Evaluator models side-swap outcomes (Gauntlet Hades, Dive/Type One, Mami Circular, Guren) and Hit/After riders', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    gauntletMissesAtR1: boolean;
    gauntletHitsAtR3: boolean;
    diveDodgesSlowerAttack: boolean;
    typeOneDodgesSlowerAttack: boolean;
    mamiIgnoresArmorOnSwap: boolean;
    gurenNoSwapGetsPlus3: boolean;
    gurenSwapLosesPlus3: boolean;
    voidTempestGetsEconomyBonus: boolean;
  }>(`(() => {
    const focus = cardByKey('ryu', 'focus'); // ARM 2, GRD 4, SPD 1
    const slowSweep = cardByKey('ryu', 'sweep'); // SPD 2, POW 5
    const gh = cardByKey('ragna', 'ragna_gauntlet_hades'); // Range 1-2, Before: Advance 1 or 2 -> past opp does not hit

    const dGhR1 = evalMatchupDetail({
      myCard: gh, myPos: 4, myBoostMods: boostModsFromKeys([]),
      oppCard: slowSweep, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'ragna', oppCharacterKey: 'ryu',
    });
    const dGhR3 = evalMatchupDetail({
      myCard: gh, myPos: 2, myBoostMods: boostModsFromKeys([]),
      oppCard: slowSweep, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'ragna', oppCharacterKey: 'ryu',
    });

    const dive = cardByKey('ryu', 'gg_dive'); // SPD 4, Advance 3 -> side swap unhittable
    const dDive = evalMatchupDetail({
      myCard: dive, myPos: 4, myBoostMods: boostModsFromKeys([]),
      oppCard: slowSweep, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'ryu', oppCharacterKey: 'ryu',
    });

    const typeOne = cardByKey('noel', 'noel_type_one'); // Before: Advance 2 -> swap unhittable
    const dTypeOne = evalMatchupDetail({
      myCard: typeOne, myPos: 4, myBoostMods: boostModsFromKeys([]),
      oppCard: slowSweep, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'noel', oppCharacterKey: 'ryu',
    });

    const mami = cardByKey('platinum', 'plat_mami_circular'); // POW 4, SPD 5, Before: Advance 3 -> past opp: Ignore Armor
    const dMami = evalMatchupDetail({
      myCard: mami, myPos: 2, myBoostMods: boostModsFromKeys([]),
      oppCard: focus, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'platinum', oppCharacterKey: 'ryu',
    });

    const guren = cardByKey('ken', 'guren_senpukyaku'); // POW 5, Before: Advance 2, If did NOT pass opponent +3 POW
    const dGurenNoSwap = evalMatchupDetail({
      myCard: guren, myPos: 2, myBoostMods: boostModsFromKeys([]), // dist 3 -> Advance 2 stops at dist 1 (no pass) -> POW 8!
      oppCard: focus, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'ken', oppCharacterKey: 'ryu', myGaugeCount: 3,
    });
    const dGurenSwap = evalMatchupDetail({
      myCard: guren, myPos: 4, myBoostMods: boostModsFromKeys([]), // dist 1 -> Advance 2 passes -> base POW 5
      oppCard: focus, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'ken', oppCharacterKey: 'ryu', myGaugeCount: 3,
    });

    const vtk = cardByKey('bang', 'bang_void_tempest_kick');
    const plainSame = { key: 'plain', name: 'Plain', type: 'special', range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 0, hooks: { ignoreGuard: true } };
    const dVtk = evalMatchupDetail({
      myCard: vtk, myPos: 3, myBoostMods: boostModsFromKeys([]),
      oppCard: focus, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'bang', oppCharacterKey: 'ryu',
    });
    const dPlain = evalMatchupDetail({
      myCard: plainSame, myPos: 3, myBoostMods: boostModsFromKeys([]),
      oppCard: focus, oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'bang', oppCharacterKey: 'ryu',
    });

    return {
      gauntletMissesAtR1: !dGhR1.myHits,
      gauntletHitsAtR3: dGhR3.myHits && dGhR3.myDmg === 4,
      diveDodgesSlowerAttack: !dDive.oppHits && dDive.oppDmg === 0,
      typeOneDodgesSlowerAttack: !dTypeOne.oppHits && dTypeOne.oppDmg === 0,
      mamiIgnoresArmorOnSwap: dMami.myDmg === 4,
      gurenNoSwapGetsPlus3: dGurenNoSwap.myDmg === 6, // 5 + 3 - 2 ARM = 6
      gurenSwapLosesPlus3: dGurenSwap.myDmg === 3,   // 5 - 2 ARM = 3
      voidTempestGetsEconomyBonus: dVtk.value >= dPlain.value + 1.0,
    };
  })()`);

  assert.equal(res.gauntletMissesAtR1, true);
  assert.equal(res.gauntletHitsAtR3, true);
  assert.equal(res.diveDodgesSlowerAttack, true);
  assert.equal(res.typeOneDodgesSlowerAttack, true);
  assert.equal(res.mamiIgnoresArmorOnSwap, true);
  assert.equal(res.gurenNoSwapGetsPlus3, true);
  assert.equal(res.gurenSwapLosesPlus3, true);
  assert.equal(res.voidTempestGetsEconomyBonus, true);
});

test('Post-boost Retreat, Deck-Look Innate draw, Multi-boost Tech priority, and Self-Boost protection work cleanly', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    chunSkipsRetreatOutOfRange: boolean;
    chunRetreatsIntoMidRange: boolean;
    bangPrefersExPairInPeek: boolean;
    techPrioritizesCannotMoveOverMinorStat: boolean;
    techRefusesToStripBurningDance: boolean;
    selfBoostDiscardPicksLowestNotFirst: boolean;
    ggDiveBoostAvoidsDestroyingGoodOwnBoost: boolean;
  }>(`(() => {
    // 1. Chun-Li shouldRetreatAfterBoost
    const ec = new Engine('chunli', 'ryu');
    const chun = ec.P('p1'), ryuC = ec.P('p2');
    chun.pos = 4; ryuC.pos = 5; // dist 1
    chun.hand = [cardByKey('chunli', 'grasp')]; // Range 1-1 only!
    const chunSkipsRetreatOutOfRange = !shouldRetreatAfterBoost({
      player: chun, oppPublic: publicInfoOf(ryuC), willStrike: true, myBoostMods: boostModsFromKeys([]),
    });
    chun.hand = [cardByKey('chunli', 'sweep'), cardByKey('chunli', 'spike')]; // Range 1-3 + 2-3
    const chunRetreatsIntoMidRange = shouldRetreatAfterBoost({
      player: chun, oppPublic: publicInfoOf(ryuC), willStrike: true, myBoostMods: boostModsFromKeys([]),
    });

    // 2. Bang chooseDeckLookDraw prefers completing an EX pair when stats are equal
    const eb = new Engine('bang', 'ryu');
    const bang = eb.P('p1'), ryuB = eb.P('p2');
    bang.pos = 3; ryuB.pos = 5; // dist 2
    const cAssaultHand = Object.assign({}, cardByKey('bang', 'assault'), { uid: 'h_a' });
    bang.hand = [cAssaultHand];
    const peekSweep = Object.assign({}, cardByKey('bang', 'sweep'), { uid: 'pk_sw' }); // Range 1-3, POW 5, SPD 2
    const peekAssault = Object.assign({}, cardByKey('bang', 'assault'), { uid: 'pk_as' }); // Range 1-3, POW 4, SPD 4 + EX pair!
    const picked = chooseDeckLookDraw({
      player: bang, oppPublic: publicInfoOf(ryuB), peeked: [peekSweep, peekAssault], boostMods: boostModsFromKeys([]),
    });
    const bangPrefersExPairInPeek = picked && picked.uid === 'pk_as';

    // 3. Multi-boost threat scoring + Burning Dance trap avoidance + self-boost protection
    const techCtx = { hand: [cardByKey('ryu', 'grasp'), cardByKey('ryu', 'assault')], dist: 2, myCharacterKey: 'ryu' };
    const targetPick = bestOpponentBoostKey(['focus', 'jin_dual_ice_strike'], techCtx);
    const techPrioritizesCannotMoveOverMinorStat = targetPick === 'jin_dual_ice_strike';

    // Opponent has Burning Dance in play (gives US +3 POW): never prioritize stripping it!
    const burningScore = scoreTechBoostCard(['burning_dance'], techCtx);
    const techRefusesToStripBurningDance = burningScore === 0;

    // Self-boost protection: strong Assault boost at [0], negative Burning Dance at [1]
    const eSelf = new Engine('ryu', 'ken');
    const selfP = eSelf.P('p1'), kenS = eSelf.P('p2');
    selfP.pos = 4; kenS.pos = 5;
    selfP.hand = [cardByKey('ryu', 'grasp'), cardByKey('ryu', 'sweep')];
    const goodCont = Object.assign({}, cardByKey('ryu', 'focus'), { uid: 'sb_good' });
    const badCont = Object.assign({}, cardByKey('cviper', 'burning_dance'), { uid: 'sb_bad' });
    selfP.boostsInPlay = [{ card: goodCont }, { card: badCont }];
    const chosenSelfUid = chooseSelfBoostToDiscard({ player: selfP, dist: 1, oppPublic: publicInfoOf(kenS), boostMods: boostModsFromKeys([]) });
    const selfBoostDiscardPicksLowestNotFirst = chosenSelfUid === 'sb_bad';

    // gg_dive boost should score negatively when it would have to destroy our own Focus boost (and opp has no boosts)
    selfP.boostsInPlay = [{ card: goodCont }];
    const ggDiveCard = cardByKey('ryu', 'gg_dive');
    const diveBoostScore = scoreBoostCardContextual(ggDiveCard, {
      hand: selfP.hand, dist: 1, oppBoostsInPlay: [], oppPublic: publicInfoOf(kenS),
      boostMods: boostModsFromKeys(['focus']), myCharacterKey: 'ryu', myExceeded: false,
    });
    const ggDiveBoostAvoidsDestroyingGoodOwnBoost = diveBoostScore < 0;

    return {
      chunSkipsRetreatOutOfRange,
      chunRetreatsIntoMidRange,
      bangPrefersExPairInPeek,
      techPrioritizesCannotMoveOverMinorStat,
      techRefusesToStripBurningDance,
      selfBoostDiscardPicksLowestNotFirst,
      ggDiveBoostAvoidsDestroyingGoodOwnBoost,
    };
  })()`);

  assert.equal(res.chunSkipsRetreatOutOfRange, true);
  assert.equal(res.chunRetreatsIntoMidRange, true);
  assert.equal(res.bangPrefersExPairInPeek, true);
  assert.equal(res.techPrioritizesCannotMoveOverMinorStat, true);
  assert.equal(res.techRefusesToStripBurningDance, true);
  assert.equal(res.selfBoostDiscardPicksLowestNotFirst, true);
  assert.equal(res.ggDiveBoostAvoidsDestroyingGoodOwnBoost, true);
});

test('2-phase kinematic Strike simulation, Sagat Anger Charge & Low Tiger Shot, afterLoseAllArmor, Opponent EX synthesis, RNR exploitation & Tier 3 bug fixes', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    emptyCrossDodgesFocus: boolean;
    angerChargeBuffsTigerUppercut: boolean;
    angerChargeIgnoresSweep: boolean;
    angerChargeBoostScoreSynergy: boolean;
    lowTigerShotRecyclesToKnownTop: boolean;
    fasterAfterLoseAllArmorStripsArmor: boolean;
    slowerAfterLoseAllArmorKeepsArmor: boolean;
    chainOfChironBoostStripsArmorWhenFaster: boolean;
    oppAnswerSetSynthesizesExColumn: boolean;
    rnrShiftsStrategyAgainstBiasedPrior: boolean;
    preferChangeCardsWorksOnDeadHand: boolean;
    danEmptyHandUltraIsFree: boolean;
    exBlockPrunedFromStrikeCandidates: boolean;
    excludedHandKeysTrackedOnRevealDraw: boolean;
  }>(`(() => {
    // 1. 2-phase ordered kinematic simulation: Cross (SPD 6, After: Retreat 3) vs Focus (SPD 1, Range 1-2) at Range 1
    const cross = cardByKey('ryu', 'cross');
    const focus = cardByKey('ryu', 'focus');
    const dEmptyCross = evalMatchupDetail({
      myCard: cross, myPos: 3, myBoostMods: boostModsFromKeys([]),
      oppCard: focus, oppPos: 4, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'ryu', oppCharacterKey: 'ryu',
    });
    const emptyCrossDodgesFocus = dEmptyCross.myHits === true && dEmptyCross.oppHits === false;

    // 2. Sagat low_step_kick (Anger Charge) conditionalAttackBuff on tiger_uppercut
    const eSag = new Engine('sagat', 'ryu');
    const sagat = eSag.P('p1'), ryu = eSag.P('p2');
    sagat.pos = 3; ryu.pos = 4;
    const stepKick = Object.assign({}, cardByKey('sagat', 'low_step_kick'), { uid: 'sk_1' });
    const tuCard = Object.assign({}, cardByKey('sagat', 'tiger_uppercut'), { uid: 'tu_1' });
    const sweepCard = Object.assign({}, cardByKey('sagat', 'sweep'), { uid: 'sw_1' });
    sagat.hand = [stepKick, tuCard, sweepCard];
    const scoreWithTu = scoreBoostCardContextual(stepKick, {
      hand: [stepKick, tuCard], dist: 1, oppBoostsInPlay: [], oppPublic: publicInfoOf(ryu),
      boostMods: boostModsFromKeys([]), myCharacterKey: 'sagat', myExceeded: false,
    });
    const scoreWithoutTu = scoreBoostCardContextual(stepKick, {
      hand: [stepKick, sweepCard], dist: 1, oppBoostsInPlay: [], oppPublic: publicInfoOf(ryu),
      boostMods: boostModsFromKeys([]), myCharacterKey: 'sagat', myExceeded: false,
    });
    const angerChargeBoostScoreSynergy = scoreWithTu > scoreWithoutTu + 1.5;

    eSag.playBoost(sagat, ryu, 'sk_1', []);
    const angerChargeBuffsTigerUppercut = eSag.hasFreeCriticalBoost(sagat, tuCard) === true;
    const angerChargeIgnoresSweep = eSag.hasFreeCriticalBoost(sagat, sweepCard) === false;

    // Verify evalMatchupDetail applies +2 POW / +2 SPD / +2 GRD on tiger_uppercut:
    // Base Tiger Uppercut POW 4 + 2 = 6, SPD 4 + 2 = 6 vs Assault (SPD 4, GRD 3) -> strikes first for 6 damage and stuns!
    const sagMods = eSag.activeBoostMods(sagat);
    const assaultCard = cardByKey('ryu', 'assault');
    const dTuBuffed = evalMatchupDetail({
      myCard: tuCard, myPos: 3, myBoostMods: sagMods,
      oppCard: assaultCard, oppPos: 4, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'sagat', oppCharacterKey: 'ryu',
    });
    const angerChargeEvalApplies = dTuBuffed.myHits && dTuBuffed.myDmg === 6 && dTuBuffed.oppStunned && dTuBuffed.iGoFirst;

    // 3. Sagat low_tiger_shot interactiveAfter: 'hadoken_recycle' pushes to knownDeckTop
    const eLts = new Engine('sagat', 'ryu');
    const sag2 = eLts.P('p1'), ryu2 = eLts.P('p2');
    sag2.pos = 2; ryu2.pos = 5; // dist 3
    sag2.discard = [cardByKey('sagat', 'grasp')];
    const lts = Object.assign({}, cardByKey('sagat', 'low_tiger_shot'), { uid: 'lts_1' });
    const defSweep = Object.assign({}, cardByKey('ryu', 'sweep'), { uid: 'dsw_1' });
    const genLts = eLts.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: lts, ex: false },
      defenderSel: { card: defSweep, ex: false },
    });
    let step = genLts.next();
    let sawRecyclePrompt = false;
    while (!step.done) {
      if (step.value && step.value.type === 'hadoken_recycle') {
        sawRecyclePrompt = true;
        step = genLts.next(true);
      } else {
        step = genLts.next();
      }
    }
    const lowTigerShotRecyclesToKnownTop = sawRecyclePrompt && Array.isArray(sag2.knownDeckTop) && sag2.knownDeckTop.includes('low_tiger_shot');

    const fortissimo = cardByKey('ino', 'ino_ultimate_fortissimo'); // POW 4, SPD 3, ARM 6, GRD 0, After: Lose all Armor
    const slowHeavy = { key: 'sh', name: 'SlowHeavy', type: 'normal', range: [1, 2], pow: 4, spd: 2, arm: 0, grd: 6 };
    const fastPoke = { key: 'fp', name: 'FastPoke', type: 'normal', range: [1, 2], pow: 8, spd: 7, arm: 0, grd: 0 };
    const dFasterLoseArmor = evalMatchupDetail({
      myCard: fortissimo, myPos: 3, myBoostMods: boostModsFromKeys([]),
      oppCard: slowHeavy, oppPos: 4, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'ino', oppCharacterKey: 'ryu',
    });
    const dSlowerKeepArmor = evalMatchupDetail({
      myCard: fortissimo, myPos: 3, myBoostMods: boostModsFromKeys([]),
      oppCard: fastPoke, oppPos: 4, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'ino', oppCharacterKey: 'ryu',
    });
    // When fortissimo (SPD 3) is faster than slowHeavy (SPD 2, GRD 6 -> not stunned), fortissimo loses 6 ARM in After:, so slowHeavy deals full 4 dmg!
    const fasterAfterLoseAllArmorStripsArmor = dFasterLoseArmor.oppDmg === 4;
    // When fortissimo (SPD 3) is slower than fastPoke (SPD 7, POW 8), fortissimo still has 6 ARM when hit first, so fastPoke deals 8 - 6 = 2 dmg!
    const slowerAfterLoseAllArmorKeepsArmor = dSlowerKeepArmor.oppDmg === 2;

    // Also test Jack-O's Chain of Chiron boost (grants +2 ARM, +2 GRD, After: Lose all Armor)
    const chironMods = boostModsFromKeys(['jacko_chain_of_chiron']);
    const fastMid = { key: 'fm', name: 'FastMid', type: 'normal', range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 3 };
    const dChiron = evalMatchupDetail({
      myCard: fastMid, myPos: 3, myBoostMods: chironMods,
      oppCard: slowHeavy, oppPos: 4, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'jacko', oppCharacterKey: 'ryu',
    });
    const chainOfChironBoostStripsArmorWhenFaster = chironMods.afterLoseAllArmor === true && dChiron.oppDmg === 4;

    // 5. Opponent EX column synthesis & Restricted Nash Response (RNR)
    const eEx = new Engine('ryu', 'ken');
    const kenEx = eEx.P('p2');
    eEx.draw(kenEx, 5);
    kenEx.pos = 4;
    let seed = 9001;
    const detRng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const ansWithEx = buildOpponentAnswerSet(publicInfoOf(kenEx), detRng, 48, 12);
    const oppAnswerSetSynthesizesExColumn = ansWithEx.some(a => a.card && a.card.isEX === true);

    // RNR test: 2x2 RPS-like matrix where opponent prior strongly favors col 0 (85% col 0, 15% col 1)
    // Row 0 beats Col 0 (+6 vs -4), Row 1 beats Col 1 (-4 vs +6)
    const A_rnr = [[6, -4], [-4, 6]];
    const B_rnr = [[-6, 4], [4, -6]];
    const eqPureNash = solveMixedStrategy(A_rnr, B_rnr, [0.85, 0.15], 240, [1.0, 1.0], 0);
    const eqExploit = solveMixedStrategy(A_rnr, B_rnr, [0.85, 0.15], 240, [1.0, 1.0], 0.40);
    const rnrShiftsStrategyAgainstBiasedPrior = eqExploit.my[0] > eqPureNash.my[0] + 0.15;

    // 6. Tier 3 bug fixes: preferChangeCardsOverPrepare, Dan 0-hand free Ultra, EX Block pruning, excludedHandKeys
    const deadR1Hand = [cardByKey('ryu', 'grasp'), cardByKey('ryu', 'cross')]; // Range 1-1 and 1-2 at dist 5
    const preferChangeCardsWorksOnDeadHand = preferChangeCardsOverPrepare(deadR1Hand, 5, boostModsFromKeys([]), 'ryu') === true;

    const danUltra = cardByKey('dan', 'shisso_buraiken');
    const danEmptyHandUltraIsFree =
      effectiveUltraGaugeCost(danUltra, 'dan', false, [], 0) === 0 &&
      effectiveUltraGaugeCost(danUltra, 'dan', false, [], 2) > 0;

    const block1 = Object.assign({}, cardByKey('ryu', 'block'), { uid: 'blk_1' });
    const block2 = Object.assign({}, cardByKey('ryu', 'block'), { uid: 'blk_2' });
    const strikeCands = buildStrikeCandidates([block1, block2], (a, b) => eEx.buildExCard(a, b), 0, false, 'ryu');
    const exBlockPrunedFromStrikeCandidates = !strikeCands.some(c => c.isEX && c.card && c.card.key === 'block');

    // excludedHandKeys: reveal hand without shoryuken_ken, then draw 1 unknown card -> shoryuken_ken stays in excludedHandKeys until next draw
    const eRev = new Engine('ryu', 'ken');
    const pKen = eRev.P('p2');
    pKen.hand = [Object.assign({}, cardByKey('ken', 'grasp'), { uid: 'kr1' })];
    eRev.recordHandReveal(pKen);
    const excludedAfterReveal = publicInfoOf(pKen).excludedHandKeys.includes('shoryuken_ken');

    return {
      emptyCrossDodgesFocus,
      angerChargeBuffsTigerUppercut: angerChargeBuffsTigerUppercut && angerChargeEvalApplies,
      angerChargeIgnoresSweep,
      angerChargeBoostScoreSynergy,
      lowTigerShotRecyclesToKnownTop,
      fasterAfterLoseAllArmorStripsArmor,
      slowerAfterLoseAllArmorKeepsArmor,
      chainOfChironBoostStripsArmorWhenFaster,
      oppAnswerSetSynthesizesExColumn,
      rnrShiftsStrategyAgainstBiasedPrior,
      preferChangeCardsWorksOnDeadHand,
      danEmptyHandUltraIsFree,
      exBlockPrunedFromStrikeCandidates,
      excludedHandKeysTrackedOnRevealDraw: excludedAfterReveal,
    };
  })()`);

  assert.equal(res.emptyCrossDodgesFocus, true);
  assert.equal(res.angerChargeBuffsTigerUppercut, true);
  assert.equal(res.angerChargeIgnoresSweep, true);
  assert.equal(res.angerChargeBoostScoreSynergy, true);
  assert.equal(res.lowTigerShotRecyclesToKnownTop, true);
  assert.equal(res.fasterAfterLoseAllArmorStripsArmor, true);
  assert.equal(res.slowerAfterLoseAllArmorKeepsArmor, true);
  assert.equal(res.chainOfChironBoostStripsArmorWhenFaster, true);
  assert.equal(res.oppAnswerSetSynthesizesExColumn, true);
  assert.equal(res.rnrShiftsStrategyAgainstBiasedPrior, true);
  assert.equal(res.preferChangeCardsWorksOnDeadHand, true);
  assert.equal(res.danEmptyHandUltraIsFree, true);
  assert.equal(res.exBlockPrunedFromStrikeCandidates, true);
  assert.equal(res.excludedHandKeysTrackedOnRevealDraw, true);
});

test('Recommended Beginner fighters (Ryu, Ken, Giovanna, Potemkin, May, Ky) & Post-Reshuffle Deck Conservation AI upgrades', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    ryuActionAdvancesNotRetreats: boolean;
    ryuBoostMoveSpecParsesMoveN: boolean;
    ryuShoryukenCritConnectsAtR2: boolean;
    ryuDefensiveReversalProtectedInMRV: boolean;
    kenOnExceedAndExceededActionModeled: boolean;
    kenKneeBashCritConnectsAtR4: boolean;
    kenTriggersStrikeAndOnHitAdvBoostScored: boolean;
    potemkinRange1PassiveApplied: boolean;
    potemkinGarudaDiscard2Credited: boolean;
    kyVaporThrustRange2SpdApplied: boolean;
    kyStunEdgeAdvOnlyAtRange2: boolean;
    kyDireEclatCornerDrawCredited: boolean;
    kyOnCancelPlanParsed: boolean;
    mayMrDolphinShortCloseBonusApplied: boolean;
    mayArisugawaBoostScoresOnThinHandAndAvoidsDeckOut: boolean;
    mayOnExceedDrawsAndStrikesInPlan: boolean;
    giovannaVentaniaInitOnlyBeforeClose: boolean;
    giovannaTripleKickBoostScored: boolean;
    postReshufflePenalizesDeckBurn: boolean;
  }>(`(() => {
    const detRng = () => 0.5;
    const emptyMods = boostModsFromKeys([]);

    // 1. RYU: directional action (advance vs retreat), Move N boost parsing, Shoryuken Critical Before: Close 1, defensive reversal MRV
    const eRyu = new Engine('ryu', 'ken');
    const ryu = eRyu.P('p1'), kenOpp = eRyu.P('p2');
    ryu.pos = 1; kenOpp.pos = 5; // dist 4
    ryu.hand = [
      Object.assign({}, cardByKey('ryu', 'grasp'), { uid: 'r_g1' }),
      Object.assign({}, cardByKey('ryu', 'shoryuken_ryu'), { uid: 'r_sh1' }),
    ];
    kenOpp.hand = [cardByKey('ken', 'grasp'), cardByKey('ken', 'sweep')];
    const ryuCtx = buildPlanContext({ mePublicFull: ryu, oppPublic: publicInfoOf(kenOpp), myBoostMods: emptyMods, rng: detRng });
    const ryuRoot = planRootState(ryu, publicInfoOf(kenOpp), emptyMods);
    const ryuCands = planCandidateActions(ryuRoot, ryuCtx, ryu, false, []);
    const advAct = ryuCands.find(a => a.type === 'action' && a.direction === 'advance');
    const retAct = ryuCands.find(a => a.type === 'action' && a.direction === 'retreat');
    const advRes = advAct ? planApplyMyAction(ryuRoot, advAct, ryuCtx, { actionScore: 0.4 }) : null;
    const retRes = retAct ? planApplyMyAction(ryuRoot, retAct, ryuCtx, { actionScore: 0.4 }) : null;
    const ryuActionAdvancesNotRetreats = !!(advAct && retAct && advRes && retRes && advRes.st.dist === 3 && retRes.st.dist === 5);

    const oipSpec = getBoostMoveSpec(cardByKey('ryu', 'one_inch_punch'));
    const metsuSpec = getBoostMoveSpec(cardByKey('ryu', 'metsu_shoryuken'));
    const ryuBoostMoveSpecParsesMoveN = !!(oipSpec && oipSpec.max === 1 && metsuSpec && metsuSpec.max === 2);

    const ryuShoryu = cardByKey('ryu', 'shoryuken_ryu');
    const sweepOpp = cardByKey('ken', 'sweep');
    const shoryuNoCrit = evalMatchupDetail({
      myCard: ryuShoryu, myPos: 3, myBoostMods: emptyMods,
      oppCard: sweepOpp, oppPos: 5, oppBoostMods: emptyMods,
      iInitiated: true, myCharacterKey: 'ryu', oppCharacterKey: 'ken',
      myGaugeCount: 1, _forceMyCritical: false,
    });
    const shoryuWithCrit = evalMatchupDetail({
      myCard: ryuShoryu, myPos: 3, myBoostMods: emptyMods,
      oppCard: sweepOpp, oppPos: 5, oppBoostMods: emptyMods,
      iInitiated: true, myCharacterKey: 'ryu', oppCharacterKey: 'ken',
      myGaugeCount: 1, _forceMyCritical: true,
    });
    const ryuShoryukenCritConnectsAtR2 = !shoryuNoCrit.myHits && shoryuWithCrit.myHits && shoryuWithCrit.myDmg > 0;

    ryu.deck = [];
    const shoryuCost = computeForceDiscardCost(ryuShoryu, { player: ryu, zone: 'hand', dist: 1 });
    const assaultCost = computeForceDiscardCost(cardByKey('ryu', 'assault'), { player: ryu, zone: 'hand', dist: 1 });
    const ryuDefensiveReversalProtectedInMRV = shoryuCost > assaultCost + 1.0;

    // 2. KEN: onExceed (Draw 1 + Close 2), Exceeded Action (mayStrike), Knee Bash Critical Close 2, triggersStrike/onHit Adv boosts
    const eKen = new Engine('ken', 'ryu');
    const ken = eKen.P('p1'), ryuOpp = eKen.P('p2');
    ken.pos = 1; ryuOpp.pos = 5; // dist 4
    ken.gauge = [cardByKey('ken', 'grasp'), cardByKey('ken', 'grasp'), cardByKey('ken', 'grasp')];
    ken.hand = [cardByKey('ken', 'shoryuken_ken'), cardByKey('ken', 'sweep'), cardByKey('ken', 'assault')];
    const kenCtx = buildPlanContext({ mePublicFull: ken, oppPublic: publicInfoOf(ryuOpp), myBoostMods: emptyMods, rng: detRng });
    const kenRoot = planRootState(ken, publicInfoOf(ryuOpp), emptyMods);
    const kenExcRes = planApplyMyAction(kenRoot, { type: 'exceed' }, kenCtx, {});
    ken.exceeded = true; ken.pos = 3; ryuOpp.pos = 5; // dist 2 -> Close 1 -> dist 1
    const kenExcRoot = planRootState(ken, publicInfoOf(ryuOpp), emptyMods);
    const kenExcCtx = buildPlanContext({ mePublicFull: ken, oppPublic: publicInfoOf(ryuOpp), myBoostMods: emptyMods, rng: detRng });
    const kenActRes = planApplyMyAction(kenExcRoot, { type: 'action', _spec: CHARACTERS.ken.action, _forceCost: 0 }, kenExcCtx, { actionScore: 0.4 });
    const kenOnExceedAndExceededActionModeled =
      kenExcRes.st.dist === 2 && kenExcRes.st.hand === kenRoot.hand + 2 &&
      kenActRes.st.dist === 1 && kenActRes.st.usedAttacks >= 1;

    const kneeBash = cardByKey('ken', 'knee_bash'); // Range 1-2 (+0~1 if init -> 1-3), Critical Before: Close 2
    const kbNoCrit = evalMatchupDetail({
      myCard: kneeBash, myPos: 1, myBoostMods: emptyMods,
      oppCard: sweepOpp, oppPos: 5, oppBoostMods: emptyMods, // dist 4
      iInitiated: true, myCharacterKey: 'ken', oppCharacterKey: 'ryu',
      myGaugeCount: 1, _forceMyCritical: false,
    });
    const kbWithCrit = evalMatchupDetail({
      myCard: kneeBash, myPos: 1, myBoostMods: emptyMods,
      oppCard: sweepOpp, oppPos: 5, oppBoostMods: emptyMods, // dist 4 -> Close 2 -> dist 2
      iInitiated: true, myCharacterKey: 'ken', oppCharacterKey: 'ryu',
      myGaugeCount: 1, _forceMyCritical: true,
    });
    const kenKneeBashCritConnectsAtR4 = !kbNoCrit.myHits && kbWithCrit.myHits && kbWithCrit.myDmg > 0;
    const kenTriggersStrikeAndOnHitAdvBoostScored =
      scoreBoostCard(cardByKey('ken', 'hadoken_ken')) > 1.0 &&
      scoreBoostCard(cardByKey('ken', 'knee_bash')) > 2.2;

    // 3. POTEMKIN: Range 1 initiating passive (+1/+2 POW & ARM) & Garuda Impact discard-2 economy credit
    const potGrasp = cardByKey('potemkin', 'gg_grasp'); // 3 POW, 7 SPD, 0 ARM
    const oppFocus = cardByKey('ryu', 'focus'); // 4 POW, 1 SPD, 2 ARM, 5 GRD
    const potInitR1 = evalMatchupDetail({
      myCard: potGrasp, myPos: 4, myBoostMods: emptyMods,
      oppCard: oppFocus, oppPos: 5, oppBoostMods: emptyMods,
      iInitiated: true, myExceeded: true, myCharacterKey: 'potemkin', oppCharacterKey: 'ryu',
    });
    const potDefR1 = evalMatchupDetail({
      myCard: potGrasp, myPos: 4, myBoostMods: emptyMods,
      oppCard: oppFocus, oppPos: 5, oppBoostMods: emptyMods,
      iInitiated: false, myExceeded: true, myCharacterKey: 'potemkin', oppCharacterKey: 'ryu',
    });
    // Initiating Exceeded Potemkin gets +2 POW (3+2=5 vs 2 ARM -> 3 dmg) vs defending (3 vs 2 ARM -> 1 dmg)
    const potemkinRange1PassiveApplied = potInitR1.myDmg === 3 && potDefR1.myDmg === 1;

    const garuda = cardByKey('potemkin', 'garuda_impact');
    const garudaVsFull = evalMatchupDetail({
      myCard: garuda, myPos: 3, myBoostMods: emptyMods,
      oppCard: oppFocus, oppPos: 5, oppBoostMods: emptyMods,
      iInitiated: true, myCharacterKey: 'potemkin', oppCharacterKey: 'ryu', oppHandCount: 4,
    });
    const garudaVsEmpty = evalMatchupDetail({
      myCard: garuda, myPos: 3, myBoostMods: emptyMods,
      oppCard: oppFocus, oppPos: 5, oppBoostMods: emptyMods,
      iInitiated: true, myCharacterKey: 'potemkin', oppCharacterKey: 'ryu', oppHandCount: 0,
    });
    const potemkinGarudaDiscard2Credited = garudaVsFull.value > garudaVsEmpty.value + 1.0;

    // 4. KY: Vapor Thrust Range 2 +2 SPD (evalLiveMods fix), Stun Edge Range 2 Advantage, Dire Eclat corner draw, onCancel plan
    const vaporThrust = cardByKey('ky', 'ky_vapor_thrust'); // Range 1-2, SPD 5 (+2 at Range 2 = SPD 7)
    const oppCross = cardByKey('ryu', 'cross'); // Range 1-2, SPD 6
    const vtAtR2 = evalMatchupDetail({
      myCard: vaporThrust, myPos: 3, myBoostMods: emptyMods,
      oppCard: oppCross, oppPos: 5, oppBoostMods: emptyMods,
      iInitiated: true, myCharacterKey: 'ky', oppCharacterKey: 'ryu',
    });
    const vtAtR1 = evalMatchupDetail({
      myCard: vaporThrust, myPos: 4, myBoostMods: emptyMods,
      oppCard: oppCross, oppPos: 5, oppBoostMods: emptyMods,
      iInitiated: true, myCharacterKey: 'ky', oppCharacterKey: 'ryu',
    });
    const kyVaporThrustRange2SpdApplied = vtAtR2.iGoFirst === true && vtAtR1.iGoFirst === false;

    const stunEdge = cardByKey('ky', 'ky_stun_edge'); // Hit, Range 2: +2 POW, Advantage
    const seAtR2 = evalMatchupDetail({
      myCard: stunEdge, myPos: 3, myBoostMods: emptyMods,
      oppCard: oppFocus, oppPos: 5, oppBoostMods: emptyMods,
      iInitiated: true, myCharacterKey: 'ky', oppCharacterKey: 'ryu',
    });
    const seAtR4 = evalMatchupDetail({
      myCard: stunEdge, myPos: 1, myBoostMods: emptyMods,
      oppCard: oppFocus, oppPos: 5, oppBoostMods: emptyMods,
      iInitiated: true, myCharacterKey: 'ky', oppCharacterKey: 'ryu',
    });
    const kyStunEdgeAdvOnlyAtRange2 = seAtR2.grantsAdvantage === true && seAtR4.grantsAdvantage === false;

    const direEclat = cardByKey('ky', 'ky_dire_eclat'); // Hit: Push 2. If pushed < 2, draw 2
    const spikeOpp = cardByKey('ken', 'spike'); // SPD 3, GRD 0 -> stunned by Dire Eclat in both mid and corner
    const deCorner = evalMatchupDetail({
      myCard: direEclat, myPos: 6, myBoostMods: emptyMods,
      oppCard: spikeOpp, oppPos: 8, oppBoostMods: emptyMods, // opp at wall 8 -> pushed 0 < 2
      iInitiated: true, myCharacterKey: 'ky', oppCharacterKey: 'ryu',
    });
    const deMid = evalMatchupDetail({
      myCard: direEclat, myPos: 3, myBoostMods: emptyMods,
      oppCard: spikeOpp, oppPos: 5, oppBoostMods: emptyMods, // opp at 5 -> pushed 2
      iInitiated: true, myCharacterKey: 'ky', oppCharacterKey: 'ryu',
    });
    const kyDireEclatCornerDrawCredited = deCorner.value > deMid.value + 0.5;
    const kyCancel = parseOnCancelPlan(CHARACTERS.ky);
    const kyOnCancelPlanParsed = !!(kyCancel && kyCancel.moveAmount === 1 && kyCancel.exceededDraws === 1);

    // 5. MAY: Mr. Dolphin short-close +2 POW, Arisugawa Sparkle boost thin-hand vs deck-out, onExceed Draw 2 + Strike
    const mrDolphin = cardByKey('may', 'may_mr_dolphin'); // Range 1-2, POW 4, Before: Close 2, if closed < 2 -> +2 POW
    const mdFromR2 = evalMatchupDetail({
      myCard: mrDolphin, myPos: 3, myBoostMods: emptyMods,
      oppCard: oppFocus, oppPos: 5, oppBoostMods: emptyMods, // closes 1 (<2) -> +2 POW (6 vs 2 ARM = 4 dmg)
      iInitiated: true, myCharacterKey: 'may', oppCharacterKey: 'ryu', myForceAvailable: 0,
    });
    const mdFromR4 = evalMatchupDetail({
      myCard: mrDolphin, myPos: 1, myBoostMods: emptyMods,
      oppCard: oppFocus, oppPos: 5, oppBoostMods: emptyMods, // closes 2 -> base 4 POW (4 vs 2 ARM = 2 dmg)
      iInitiated: true, myCharacterKey: 'may', oppCharacterKey: 'ryu', myForceAvailable: 0,
    });
    const mayMrDolphinShortCloseBonusApplied = mdFromR2.myDmg === 4 && mdFromR4.myDmg === 2;

    const arisugawa = cardByKey('may', 'may_arisugawa_sparkle');
    const ariThinScore = scoreBoostCardContextual(arisugawa, {
      hand: [arisugawa, cardByKey('may', 'gg_grasp')], dist: 3, oppBoostsInPlay: [], boostMods: emptyMods,
      myCharacterKey: 'may', myDeckLen: 15, myReshuffleUsed: false,
    });
    const ariDeckOutScore = scoreBoostCardContextual(arisugawa, {
      hand: [arisugawa, cardByKey('may', 'gg_grasp')], dist: 3, oppBoostsInPlay: [], boostMods: emptyMods,
      myCharacterKey: 'may', myDeckLen: 3, myReshuffleUsed: true,
    });
    const mayArisugawaBoostScoresOnThinHandAndAvoidsDeckOut = ariThinScore > 2.0 && ariDeckOutScore < -5.0;

    const eMay = new Engine('may', 'ryu');
    const mayP = eMay.P('p1'), ryuM = eMay.P('p2');
    mayP.pos = 3; ryuM.pos = 5;
    mayP.gauge = [cardByKey('may', 'gg_grasp'), cardByKey('may', 'gg_grasp'), cardByKey('may', 'gg_grasp')];
    mayP.hand = [cardByKey('may', 'may_mr_dolphin'), cardByKey('may', 'gg_slash')];
    const mayCtx = buildPlanContext({ mePublicFull: mayP, oppPublic: publicInfoOf(ryuM), myBoostMods: emptyMods, rng: detRng });
    const mayRoot = planRootState(mayP, publicInfoOf(ryuM), emptyMods);
    const mayExcRes = planApplyMyAction(mayRoot, { type: 'exceed' }, mayCtx, {});
    const mayOnExceedDrawsAndStrikesInPlan = mayExcRes.st.usedAttacks >= 1 && mayExcRes.st.hand >= mayRoot.hand + 1;

    // 6. GIOVANNA: Ventania initiator-gated Before: Close 2, Triple Kick continuous Hit: Draw 2 boost
    const ventania = cardByKey('giovanna', 'gio_ventania'); // Range 1-2, Before: If you initiated, Close 2
    const gioVentInit = cardReachesFrom(ventania, 4, emptyMods, 0, null, true);
    const gioVentDef = cardReachesFrom(ventania, 4, emptyMods, 0, null, false);
    const giovannaVentaniaInitOnlyBeforeClose = gioVentInit === true && gioVentDef === false;
    const giovannaTripleKickBoostScored = scoreBoostCard(cardByKey('giovanna', 'gio_triple_kick')) > 1.0;

    // 7. Post-Reshuffle Deck Conservation in planEvaluate
    const deckSafe = planEvaluate({ ...mayRoot, reshuffleUsed: true, deck: 9 }, mayCtx);
    const deckThin = planEvaluate({ ...mayRoot, reshuffleUsed: true, deck: 4 }, mayCtx);
    const postReshufflePenalizesDeckBurn = deckSafe > deckThin + 2.0;

    return {
      ryuActionAdvancesNotRetreats,
      ryuBoostMoveSpecParsesMoveN,
      ryuShoryukenCritConnectsAtR2,
      ryuDefensiveReversalProtectedInMRV,
      kenOnExceedAndExceededActionModeled,
      kenKneeBashCritConnectsAtR4,
      kenTriggersStrikeAndOnHitAdvBoostScored,
      potemkinRange1PassiveApplied,
      potemkinGarudaDiscard2Credited,
      kyVaporThrustRange2SpdApplied,
      kyStunEdgeAdvOnlyAtRange2,
      kyDireEclatCornerDrawCredited,
      kyOnCancelPlanParsed,
      mayMrDolphinShortCloseBonusApplied,
      mayArisugawaBoostScoresOnThinHandAndAvoidsDeckOut,
      mayOnExceedDrawsAndStrikesInPlan,
      giovannaVentaniaInitOnlyBeforeClose,
      giovannaTripleKickBoostScored,
      postReshufflePenalizesDeckBurn,
    };
  })()`);

  assert.equal(res.ryuActionAdvancesNotRetreats, true);
  assert.equal(res.ryuBoostMoveSpecParsesMoveN, true);
  assert.equal(res.ryuShoryukenCritConnectsAtR2, true);
  assert.equal(res.ryuDefensiveReversalProtectedInMRV, true);
  assert.equal(res.kenOnExceedAndExceededActionModeled, true);
  assert.equal(res.kenKneeBashCritConnectsAtR4, true);
  assert.equal(res.kenTriggersStrikeAndOnHitAdvBoostScored, true);
  assert.equal(res.potemkinRange1PassiveApplied, true);
  assert.equal(res.potemkinGarudaDiscard2Credited, true);
  assert.equal(res.kyVaporThrustRange2SpdApplied, true);
  assert.equal(res.kyStunEdgeAdvOnlyAtRange2, true);
  assert.equal(res.kyDireEclatCornerDrawCredited, true);
  assert.equal(res.kyOnCancelPlanParsed, true);
  assert.equal(res.mayMrDolphinShortCloseBonusApplied, true);
  assert.equal(res.mayArisugawaBoostScoresOnThinHandAndAvoidsDeckOut, true);
  assert.equal(res.mayOnExceedDrawsAndStrikesInPlan, true);
  assert.equal(res.giovannaVentaniaInitOnlyBeforeClose, true);
  assert.equal(res.giovannaTripleKickBoostScored, true);
  assert.equal(res.postReshufflePenalizesDeckBurn, true);
});

test('Human player ability access & UX across all 6 Recommended fighters', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<Record<string, boolean>>(`(() => {
    const cardByKey = (charKey, key) => {
      const ch = CHARACTERS[charKey];
      const pool = [...(ch.normals || NORMALS), ...(ch.specials || [])];
      const c = pool.find(x => x.key === key);
      return c ? { ...c, uid: key + '_' + Math.random().toString(36).slice(2, 7) } : null;
    };

    // 1. charActionLabel extracts Action: clause for Exceeded Ken & Giovanna (not 'When you Exceed...')
    const kenLabel = charActionLabel({ characterKey: 'ken', exceeded: true });
    const gioLabel = charActionLabel({ characterKey: 'giovanna', exceeded: true });
    const ryuLabel = charActionLabel({ characterKey: 'ryu', exceeded: true });
    const kenLabelCorrect = kenLabel.includes('Close 1 and draw') && !kenLabel.includes('When you Exceed');
    const gioLabelCorrect = gioLabel.includes('Strike with +1 POW') && !gioLabel.includes('When you Exceed');
    const ryuLabelCorrect = ryuLabel.includes('Move 1 and draw 1');

    // 2. Exceeded Giovanna action button disables at 0 Force and labels 1 Force when affordable
    const gGio = new GameController('giovanna', 'ryu', 'champion');
    gGio.mode = 'awaiting_action';
    const gioP = gGio.human();
    gioP.exceeded = true;
    gioP.hand = [];
    gioP.gauge = [];
    const htmlNoForce = actionButtons(gGio);
    const gioDisabledAtZeroForce = htmlNoForce.includes('Needs 1 Force') && htmlNoForce.includes('G.actionSpecial()" disabled');
    gioP.hand = [cardByKey('giovanna', 'gg_slash')];
    const htmlWithForce = actionButtons(gGio);
    const gioEnabledWithForce = htmlWithForce.includes('1 Force') && htmlWithForce.includes('Exceeded action');

    // 3. Giovanna onExceed & Sol Poente let human pick a specific card OR Skip (never stealing hand[0])
    const gGioExc = new GameController('giovanna', 'ryu', 'champion');
    const geP = gGioExc.human();
    const keepCard = cardByKey('giovanna', 'gio_ventania');
    const tuckCard = cardByKey('giovanna', 'gg_sweep');
    geP.hand = [keepCard, tuckCard];
    geP.gauge = [cardByKey('giovanna', 'gg_grasp'), cardByKey('giovanna', 'gg_slash'), cardByKey('giovanna', 'gg_dust')];
    gGioExc.actionExceed();
    const gioExceedPromptsGaugeChoice = gGioExc.mode === 'action_gauge_select' && gGioExc.sel.modeKind === 'exceed_hand_to_gauge';
    gGioExc.toggleActionGaugeCard(tuckCard.uid);
    gGioExc.confirmActionGaugeSelect();
    const gioExceedTuckedChosenCard = geP.gauge.some(c => c.uid === tuckCard.uid) && geP.hand.some(c => c.uid === keepCard.uid);

    const gGioBoost = new GameController('giovanna', 'ryu', 'champion');
    const gbP = gGioBoost.human();
    const solPoente = cardByKey('giovanna', 'gio_sol_poente');
    const precious = cardByKey('giovanna', 'gio_tempestade');
    gbP.hand = [precious, solPoente];
    gbP.gauge = [];
    gGioBoost.pickBoostCard(solPoente.uid);
    const solPoentePromptsChoice = gGioBoost.mode === 'action_gauge_select' && gGioBoost.sel.modeKind === 'boost_hand_to_gauge';
    gGioBoost.skipActionGaugeSelect();
    const solPoenteSkipPreservedHand = gbP.hand.some(c => c.uid === precious.uid) && gbP.gauge.length === 0;

    // 4. May Great Yamada Attack: 0 Force = Close 3 only (NO Strike); 1 Force = Close 3 + Strike
    const eMay = new Engine('may', 'ryu');
    const mP = eMay.P('p1'), mOpp = eMay.P('p2');
    mP.pos = 1; mOpp.pos = 6;
    const gya0 = cardByKey('may', 'may_great_yamada_attack');
    const fodder = cardByKey('may', 'gg_slash');
    mP.hand = [gya0, fodder];
    const res0 = eMay.playBoost(mP, mOpp, gya0.uid, [], { bonusForceUids: [] });
    const mayYamadaZeroForceNoStrike = res0.ok && res0.triggersStrike === false && mP.pos === 4;
    const gya1 = cardByKey('may', 'may_great_yamada_attack');
    mP.pos = 1; mOpp.pos = 6;
    mP.hand = [gya1, fodder];
    const res1 = eMay.playBoost(mP, mOpp, gya1.uid, [], { bonusForceUids: [fodder.uid] });
    const mayYamadaOneForceTriggersStrike = res1.ok && res1.triggersStrike === true && mP.pos === 4;

    // 5. May setTimeOption dynamic text (+1 POW vs +2 POW) + interactive Force card picker
    mP.hand = [cardByKey('may', 'gg_slash')];
    const mayOfferInnate = eMay.setTimeOptionFor(mP, cardByKey('may', 'gg_slash'), true);
    mP.exceeded = true;
    const mayOfferExceeded = eMay.setTimeOptionFor(mP, cardByKey('may', 'gg_slash'), true);
    const mayDynamicSetTimeText = mayOfferInnate.text.includes('+1 POW') && mayOfferExceeded.text.includes('+2 POW');
    const gMaySto = new GameController('may', 'ryu', 'champion');
    const msP = gMaySto.human();
    const keepUltra = cardByKey('may', 'may_goshogawara');
    const spendSlash = cardByKey('may', 'gg_slash');
    msP.hand = [keepUltra, spendSlash];
    msP.gauge = [];
    let stoDone = false;
    gMaySto.maybeAskSetTimeOption(msP, gMaySto.ai(), cardByKey('may', 'may_mr_dolphin'), true, () => { stoDone = true; });
    gMaySto.resolveSetTimeOption(true);
    const mayOpensForcePicker = gMaySto.mode === 'set_time_option_force_select';
    gMaySto.toggleSetTimeOptionForceCard(spendSlash.uid);
    gMaySto.confirmSetTimeOptionForce();
    const maySpentChosenForceCard = stoDone && msP.hand.some(c => c.uid === keepUltra.uid) && !msP.hand.some(c => c.uid === spendSlash.uid) && msP.strikeState.setOptionStatMods.pow === 1;

    // 6. Ky Cancel movement prompt allows 'Stay put' (optional: true)
    const gKy = new GameController('ky', 'ryu', 'champion');
    const kyP = gKy.human();
    const kyPosBefore = kyP.pos;
    kyP.gauge = [cardByKey('ky', 'gg_slash')];
    kyP.turnState.firstCancelThisTurn = true;
    gKy.pendingCancelDone = () => {};
    gKy.resolveCancelChoice(true);
    const kyCancelPromptOptional = gKy.mode === 'move_direction_choice' && gKy.sel.optional === true;
    const kyPromptHtml = stagePromptBarHTML(gKy);
    const kyShowsStayPutBtn = /Stay put/.test(kyPromptHtml);
    gKy.pickMoveDirection('stay');
    const kyStayPutPreservesPos = kyP.pos === kyPosBefore && gKy.mode === 'awaiting_action';

    // 7. Ryu One Inch Punch & Metsu Shoryuken boosts support Retreat direction + special_move1 has Cancel
    const gRyu = new GameController('ryu', 'ken', 'champion');
    const rP = gRyu.human(), rOpp = gRyu.ai();
    rP.pos = 3; rOpp.pos = 5;
    const oip = cardByKey('ryu', 'one_inch_punch');
    rP.hand = [oip, cardByKey('ryu', 'hadoken_ryu')];
    gRyu.pickBoostCard(oip.uid);
    const ryuOipPromptsDirection = gRyu.mode === 'move_direction_choice' && gRyu.sel.amount === 1 && gRyu.sel.canCancel === true;
    gRyu.pickMoveDirection('retreat');
    const ryuOipCanRetreat = rP.pos === 2 && gRyu.mode === 'awaiting_action';
    gRyu.actionSpecial();
    const ryuSpecialHasCancel = gRyu.mode === 'special_move1' && /Cancel/.test(stagePromptBarHTML(gRyu));

    // 8. Potemkin Slide Head & HPB boosts apply defenderStatMods (+4 GRD / +3 ARM) when defending
    const ePot = new Engine('potemkin', 'ryu');
    const potP = ePot.P('p1'), potOpp = ePot.P('p2');
    potP.pos = 3; potOpp.pos = 4;
    const sh = cardByKey('potemkin', 'slide_head');
    const hpb = cardByKey('potemkin', 'heavenly_potemkin_buster');
    potP.boostsInPlay = [{ card: sh, ownerId: 'p1' }, { card: hpb, ownerId: 'p1' }];
    const potMods = ePot.activeBoostMods(potP);
    const potRoleModsSeparated = potMods.initiatorStatMods.spd === 1 && potMods.initiatorStatMods.pow === 2
      && potMods.defenderStatMods.grd === 4 && potMods.defenderStatMods.arm === 3
      && potMods.spd === 0 && potMods.pow === 0;
    const potAiDef = evalMatchupDetail({
      myCard: cardByKey('potemkin', 'gg_sweep'), myPos: 3, myBoostMods: potMods,
      oppCard: cardByKey('ryu', 'metsu_shoryuken'), oppPos: 4, oppBoostMods: boostModsFromKeys([]),
      iInitiated: false, myCharacterKey: 'potemkin', oppCharacterKey: 'ryu',
    });
    const potAiNoBoostDef = evalMatchupDetail({
      myCard: cardByKey('potemkin', 'gg_sweep'), myPos: 3, myBoostMods: boostModsFromKeys([]),
      oppCard: cardByKey('ryu', 'metsu_shoryuken'), oppPos: 4, oppBoostMods: boostModsFromKeys([]),
      iInitiated: false, myCharacterKey: 'potemkin', oppCharacterKey: 'ryu',
    });
    const potDefenderBoostsImproveDefense = potAiDef.value > potAiNoBoostDef.value && potAiDef.oppDmg < potAiNoBoostDef.oppDmg;

    return {
      kenLabelCorrect,
      gioLabelCorrect,
      ryuLabelCorrect,
      gioDisabledAtZeroForce,
      gioEnabledWithForce,
      gioExceedPromptsGaugeChoice,
      gioExceedTuckedChosenCard,
      solPoentePromptsChoice,
      solPoenteSkipPreservedHand,
      mayYamadaZeroForceNoStrike,
      mayYamadaOneForceTriggersStrike,
      mayDynamicSetTimeText,
      mayOpensForcePicker,
      maySpentChosenForceCard,
      kyCancelPromptOptional,
      kyShowsStayPutBtn,
      kyStayPutPreservesPos,
      ryuOipPromptsDirection,
      ryuOipCanRetreat,
      ryuSpecialHasCancel,
      potRoleModsSeparated,
      potDefenderBoostsImproveDefense,
    };
  })()`);

  assert.equal(res.kenLabelCorrect, true);
  assert.equal(res.gioLabelCorrect, true);
  assert.equal(res.ryuLabelCorrect, true);
  assert.equal(res.gioDisabledAtZeroForce, true);
  assert.equal(res.gioEnabledWithForce, true);
  assert.equal(res.gioExceedPromptsGaugeChoice, true);
  assert.equal(res.gioExceedTuckedChosenCard, true);
  assert.equal(res.solPoentePromptsChoice, true);
  assert.equal(res.solPoenteSkipPreservedHand, true);
  assert.equal(res.mayYamadaZeroForceNoStrike, true);
  assert.equal(res.mayYamadaOneForceTriggersStrike, true);
  assert.equal(res.mayDynamicSetTimeText, true);
  assert.equal(res.mayOpensForcePicker, true);
  assert.equal(res.maySpentChosenForceCard, true);
  assert.equal(res.kyCancelPromptOptional, true);
  assert.equal(res.kyShowsStayPutBtn, true);
  assert.equal(res.kyStayPutPreservesPos, true);
  assert.equal(res.ryuOipPromptsDirection, true);
  assert.equal(res.ryuOipCanRetreat, true);
  assert.equal(res.ryuSpecialHasCancel, true);
  assert.equal(res.potRoleModsSeparated, true);
  assert.equal(res.potDefenderBoostsImproveDefense, true);
});

test('Roster-wide AI & UX parity across all remaining 35 fighters (paid boost strikes, optional hand-to-gauge, directional amounts, corner/initiator riders)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<Record<string, unknown>>(`(() => {
    const cardByKey = (charKey, key) => {
      const ch = CHARACTERS[charKey];
      const pool = [...(ch.normals || NORMALS), ...(ch.specials || [])];
      const c = pool.find(x => x.key === key);
      return c ? { ...c, uid: key + '_' + Math.random().toString(36).slice(2, 7) } : null;
    };

    // 1. Every directional boost across all 41 characters specifies an explicit choice.amount
    const missingDirectionAmounts = [];
    for (const [charKey, ch] of Object.entries(CHARACTERS)) {
      const normals = ch.normals || NORMALS;
      for (const c of [...normals, ...(ch.specials || [])]) {
        if (c.boost && c.boost.choice && c.boost.choice.kind === 'direction' && !(c.boost.choice.amount >= 1)) {
          missingDirectionAmounts.push(charKey + ':' + c.key);
        }
      }
    }

    // 2. Paid optional boost-strike cards (Happy Chaos Gun Down, Goldlewis Hurl, Zato-1 That's a lot!)
    // only trigger a Strike when the required bonus Force is spent.
    const mkCard = (ch, key, uid) => Object.assign({}, cardByKey(ch, key), { uid });
    const engHc = new Engine('happychaos', 'ryu');
    const hcP = engHc.P('p1'), hcOpp = engHc.P('p2');
    const gunDown = mkCard('happychaos', 'hc_gun_down', 'hc_gd_1');
    hcP.hand = [gunDown, mkCard('happychaos', 'gg_slash', 'hc_f_1'), mkCard('happychaos', 'gg_dust', 'hc_f_2')];
    const hcRes0 = engHc.playBoost(hcP, hcOpp, gunDown.uid, [], { bonusForceUids: [] });
    const hcZeroForceNoStrike = hcRes0.ok && !hcRes0.triggersStrike;

    const engGold = new Engine('goldlewis', 'ryu');
    const goldP = engGold.P('p1'), goldOpp = engGold.P('p2');
    goldP.pos = 3; goldOpp.pos = 4; goldP.exceeded = true;
    const hurl = mkCard('goldlewis', 'gold_bt_hurl', 'gold_hurl_1');
    const f1 = mkCard('goldlewis', 'gg_block', 'gold_f_1');
    const f2 = mkCard('goldlewis', 'gg_block', 'gold_f_2');
    goldP.hand = [hurl, mkCard('goldlewis', 'gg_sweep', 'gold_atk_1'), mkCard('goldlewis', 'gg_slash', 'gold_atk_2')];
    goldP.gauge = [f1, f2];
    const aiHurlSpend = chooseOptionalBoostForceSpend({
      player: goldP,
      oppPublic: publicInfoOf(goldOpp),
      card: hurl,
      baseForceUids: [],
    });
    const goldPool = [...goldP.hand, ...goldP.gauge];
    const goldAiSpendsTwoForHurl = aiHurlSpend.length >= 1 &&
      aiHurlSpend.reduce((s, u) => s + engGold.forceValueOfCard(goldPool.find(c => c.uid === u)), 0) >= 2;
    const goldRes2 = engGold.playBoost(goldP, goldOpp, hurl.uid, [], { bonusForceUids: [f1.uid, f2.uid] });
    const goldTwoForceTriggersStrike = goldRes2.ok && !!goldRes2.triggersStrike;

    // 3. Baiken's Kabari / Kenjyu and Sol's Fafnir use optional_hand_to_gauge choice
    const kabariChoice = cardByKey('baiken', 'baiken_kabari').boost.choice;
    const kenjyuChoice = cardByKey('baiken', 'baiken_kenjyu').boost.choice;
    const fafnirChoice = cardByKey('sol', 'fafnir').boost.choice;
    const handToGaugeUpgraded = Boolean(
      kabariChoice && kabariChoice.kind === 'optional_hand_to_gauge' &&
      kenjyuChoice && kenjyuChoice.kind === 'optional_hand_to_gauge' &&
      fafnirChoice && fafnirChoice.kind === 'optional_hand_to_gauge'
    );

    // 4. Millia's Bad Moon (initiator Ignore Armor) & Sol's Gun Flame (After: +2 ARM, Close 2)
    const badMoonInit = evalMatchupDetail({
      myCard: cardByKey('millia', 'bad_moon'), myPos: 2, myBoostMods: boostModsFromKeys([]),
      oppCard: cardByKey('ryu', 'block'), oppPos: 4, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'millia', oppCharacterKey: 'ryu',
    });
    const badMoonDef = evalMatchupDetail({
      myCard: cardByKey('millia', 'bad_moon'), myPos: 2, myBoostMods: boostModsFromKeys([]),
      oppCard: cardByKey('ryu', 'block'), oppPos: 4, oppBoostMods: boostModsFromKeys([]),
      iInitiated: false, myCharacterKey: 'millia', oppCharacterKey: 'ryu',
    });
    const badMoonInitiatorIgnoresArmor = badMoonInit.myDmg === 4 && badMoonDef.myDmg === 2;

    const gunFlameFast = evalMatchupDetail({
      myCard: cardByKey('sol', 'gun_flame'), myPos: 2, myBoostMods: boostModsFromKeys([]),
      oppCard: cardByKey('ryu', 'sweep'), oppPos: 4, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'sol', oppCharacterKey: 'ryu',
    });
    const gunFlameAfterArmorApplied = gunFlameFast.oppDmg === 4;

    // 5. Corner push-shortfall POW riders (Axl's Sickle Flash, Testament's Nostrovia, Ramlethal's Bajoneto)
    const sickleMid = evalMatchupDetail({
      myCard: cardByKey('axl', 'sickle_flash'), myPos: 1, myBoostMods: boostModsFromKeys([]),
      oppCard: cardByKey('ryu', 'assault'), oppPos: 5, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'axl', oppCharacterKey: 'ryu',
    });
    const sickleCorner = evalMatchupDetail({
      myCard: cardByKey('axl', 'sickle_flash'), myPos: 4, myBoostMods: boostModsFromKeys([]),
      oppCard: cardByKey('ryu', 'assault'), oppPos: 8, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'axl', oppCharacterKey: 'ryu',
    });
    const cornerPushRiderBoostsDamage = sickleCorner.myDmg === sickleMid.myDmg + 2;

    // 6. Initiator-gated POW riders (Jin's Violent Ice, Ragna's Inferno Divider)
    const violentIceInit = evalMatchupDetail({
      myCard: cardByKey('jin', 'jin_violent_ice'), myPos: 3, myBoostMods: boostModsFromKeys([]),
      oppCard: cardByKey('ryu', 'sweep'), oppPos: 4, oppBoostMods: boostModsFromKeys([]),
      iInitiated: true, myCharacterKey: 'jin', oppCharacterKey: 'ryu',
    });
    const violentIceDef = evalMatchupDetail({
      myCard: cardByKey('jin', 'jin_violent_ice'), myPos: 3, myBoostMods: boostModsFromKeys([]),
      oppCard: cardByKey('ryu', 'sweep'), oppPos: 4, oppBoostMods: boostModsFromKeys([]),
      iInitiated: false, myCharacterKey: 'jin', oppCharacterKey: 'ryu',
    });
    const initiatorPowRiderApplied = violentIceInit.myDmg === violentIceDef.myDmg + 2;

    // 7. Testament's Unholy Diver only self-sustains as a Boost when it hits
    const engTestHit = new Engine('testament', 'ryu');
    engTestHit.P('p1').pos = 2;
    engTestHit.P('p2').pos = 4;
    const unholy1 = cardByKey('testament', 'unholy_diver');
    const slowSweep = cardByKey('ryu', 'sweep');
    engTestHit.P('p1').hand = [unholy1];
    engTestHit.P('p2').hand = [slowSweep];
    const genHit = engTestHit.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: unholy1 }, defenderSel: { card: slowSweep } });
    let step = genHit.next();
    while (!step.done) step = genHit.next();
    const unholyAfterHit = engTestHit.P('p1').boostsInPlay.find(b => b.card.key === 'unholy_diver');
    const g1 = cardByKey('testament', 'gg_grasp');
    const g2 = cardByKey('ryu', 'grasp');
    engTestHit.P('p1').hand = [g1];
    engTestHit.P('p2').hand = [g2];
    const genFollow = engTestHit.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: g1 }, defenderSel: { card: g2 } });
    let stepF = genFollow.next();
    while (!stepF.done) stepF = genFollow.next();
    const unholySustainedOnHit = Boolean(
      unholyAfterHit &&
      !unholyAfterHit.sustainedForever &&
      !engTestHit.P('p1').boostsInPlay.some(b => b.card.key === 'unholy_diver'),
    );

    const engTestWhiff = new Engine('testament', 'ryu');
    engTestWhiff.P('p1').pos = 1;
    engTestWhiff.P('p2').pos = 6;
    const unholy2 = cardByKey('testament', 'unholy_diver');
    const slowSweep2 = cardByKey('ryu', 'sweep');
    engTestWhiff.P('p1').hand = [unholy2];
    engTestWhiff.P('p2').hand = [slowSweep2];
    const genWhiff = engTestWhiff.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: unholy2 }, defenderSel: { card: slowSweep2 } });
    let stepW = genWhiff.next();
    while (!stepW.done) stepW = genWhiff.next();
    const unholyNotSustainedOnWhiff = !engTestWhiff.P('p1').boostsInPlay.some(b => b.card.key === 'unholy_diver');

    // 8. Baiken, I-No, and M. Bison Exceeded action planning metadata
    const baikenPlan = CHARACTERS.baiken.action.planning;
    const inoPlan = CHARACTERS.ino.action.planning;
    const mbisonPlan = CHARACTERS.mbison.action.planning;
    const actionPlanningComplete =
      baikenPlan.exceededPowBonus === 1 &&
      inoPlan.exceededPowBonus === 1 &&
      mbisonPlan.exceededGauges === 3 &&
      mbisonPlan.exceededDraws === 2;

    return {
      missingDirectionAmounts,
      hcZeroForceNoStrike,
      goldAiSpendsTwoForHurl,
      goldTwoForceTriggersStrike,
      handToGaugeUpgraded,
      badMoonInitiatorIgnoresArmor,
      gunFlameAfterArmorApplied,
      cornerPushRiderBoostsDamage,
      initiatorPowRiderApplied,
      unholySustainedOnHit,
      unholyNotSustainedOnWhiff,
      actionPlanningComplete,
    };
  })()`);

  assert.equal((res.missingDirectionAmounts as unknown[]).length, 0);
  assert.equal(res.hcZeroForceNoStrike, true);
  assert.equal(res.goldAiSpendsTwoForHurl, true);
  assert.equal(res.goldTwoForceTriggersStrike, true);
  assert.equal(res.handToGaugeUpgraded, true);
  assert.equal(res.badMoonInitiatorIgnoresArmor, true);
  assert.equal(res.gunFlameAfterArmorApplied, true);
  assert.equal(res.cornerPushRiderBoostsDamage, true);
  assert.equal(res.initiatorPowRiderApplied, true);
  assert.equal(res.unholySustainedOnHit, true);
  assert.equal(res.unholyNotSustainedOnWhiff, true);
  assert.equal(res.actionPlanningComplete, true);
});

test('Recommended Beginner Fighters: UI/UX responsiveness and enhanced AI mechanics work cleanly', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    cardCapAtLeast8: boolean;
    recCardsHaveSubtitles: boolean;
    aiCardsHaveRecBadges: boolean;
  }>(`
    (() => {
      const cardCapAtLeast8 = typeof PLAN_CONFIG !== 'undefined' && PLAN_CONFIG.myCardCap >= 8;

      const recKeys = [...RECOMMENDED_BEGINNER_KEYS];
      const recCardsHaveSubtitles = recKeys.every(k => {
        const c = CHARACTERS[k];
        const html = fighterCardHTML(c, 'void(0)', true);
        return html.includes('class="fighter-card-subtitle"') &&
               html.includes('Diff') &&
               html.includes('class="fighter-card-rec-badge"');
      });

      renderAiCharSelect();
      const aiHtml = document.getElementById('aiCharCards').innerHTML;
      const recBadgesInAi = (aiHtml.match(/class="fighter-card-rec-badge"/g) || []).length;
      const aiCardsHaveRecBadges = recBadgesInAi === 6;

      return {
        cardCapAtLeast8,
        recCardsHaveSubtitles,
        aiCardsHaveRecBadges,
      };
    })()
  `);

  assert.equal(res.cardCapAtLeast8, true, 'Planner hand cap is at least 8 to evaluate full 7-8 card hands');
  assert.equal(res.recCardsHaveSubtitles, true, 'All Recommended fighter cards render difficulty and season subtitles at rest');
  assert.equal(res.aiCardsHaveRecBadges, true, 'Opponent Select highlights all 6 Recommended beginner fighters with badges');

  const bundledHtml = fs.readFileSync(HTML_PATH, 'utf8');
  assert.ok(
    (bundledHtml.includes('max-width: 600px') || bundledHtml.includes('max-width: 520px')) && bundledHtml.includes('char-cards-recommended'),
    'Mobile CSS defines a 2-column grid for recommended fighters on small viewports'
  );
  assert.ok(
    bundledHtml.includes('action-bar-row .action-label') && bundledHtml.includes('line-clamp:2'),
    'Action bar labels wrap up to 2 lines for lengthy innate actions'
  );
  assert.ok(
    bundledHtml.includes('max-width: 600px') && bundledHtml.includes('.fp-close-btn'),
    'Fighter Preview responsive CSS scales modal, stepper, and close button for mobile'
  );
});

