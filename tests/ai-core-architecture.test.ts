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
    document: {
      getElementById: (id: string) => getOrCreate(id),
      createElement: () => makeEl(),
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
      body: makeEl('body'),
      documentElement: { style: {} },
    },
  };
}

function loadGameSandbox() {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const scriptMatches = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter((m) => !/\bsrc=/i.test(m[1]));
  const code = scriptMatches.map((m) => m[2]).join('\n;\n');
  const dom = createDomStub();
  const storage = new Map<string, string>();
  const sandbox: Record<string, unknown> = {
    console,
    Math,
    JSON,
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
    Promise,
    setTimeout: () => 0,
    clearTimeout: () => {},
    document: dom.document,
    window: { addEventListener: () => {}, innerWidth: 1280, innerHeight: 800 },
    localStorage: {
      getItem: (k: string) => (storage.has(k) ? storage.get(k)! : null),
      setItem: (k: string, v: string) => { storage.set(k, String(v)); },
      removeItem: (k: string) => { storage.delete(k); },
    },
    navigator: {},
    location: { search: '', href: '', reload: () => {} },
    alert: () => {},
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'exceed_poc.html' });
  const evalExpr = <T = unknown>(expr: string): T =>
    vm.runInContext(expr, sandbox) as T;
  return { sandbox, evalExpr };
}

test('Core AI Architecture 1: Exact Noncentral Hypergeometric Marginals prevent Monte Carlo dropout & compute 1-known + 1-unseen EX pair probability', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    totalPoolSize: number;
    graspAvail: number;
    graspPairAvail: number;
    knownPlusUnseenPairAvail: number;
    expectedOneKnownPairProb: number;
    zeroDropoutOnOneSample: boolean;
    exProbWithKnownCopy: number;
  }>(`(() => {
    const e = new Engine('ryu', 'ken');
    const ken = e.P('p2');
    ken.hand = ken.deck.splice(0, 4);
    const pubBase = publicInfoOf(ken);
    const marginals = computeExactOpponentMarginals(pubBase);
    const graspM = marginals.get('grasp');

    // Now test 1 known copy of 'grasp' in hand + 1 unseen copy remaining in pool
    const pubOneKnown = Object.assign({}, pubBase, {
      knownHandKeys: ['grasp'],
      handCount: 4,
    });
    const mKnown = computeExactOpponentMarginals(pubOneKnown);
    const graspKnownM = mKnown.get('grasp');
    const poolLen = unseenPoolForOpponent(pubBase).length;
    // With 1 copy known in hand (knownCnt = 1) and 1 remaining in the (poolLen - 1)-card remaining unseen pool,
    // drawing 3 more unseen cards gives P(pair) = 1 - C(poolLen - 2, 3)/C(poolLen - 1, 3) = 3 / (poolLen - 1).
    const expectedOneKnownPairProb = 3 / (poolLen - 1);

    // Even with samples = 1, buildOpponentAnswerSet must include every affordable valid unseen card with > 0 exact probability
    let seed = 7;
    const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
    const answers1 = buildOpponentAnswerSet(pubBase, rng, 1, 50);
    let affordableMarginalCount = 0;
    for (const [k, m] of marginals) {
      if (m.avail <= 0) continue;
      const c = cardByKey(pubBase.characterKey, k);
      if (!c || !isCardValidForStrike(pubBase.characterKey, pubBase.exceeded, c)) continue;
      if (effectiveUltraGaugeCost(c, pubBase.characterKey, !!pubBase.exceeded, pubBase.overdriveKeys, pubBase.handCount) > (pubBase.gaugeKeys || []).length) continue;
      affordableMarginalCount++;
    }
    const baseAnswerCount = answers1.filter(a => !a.isExCol).length;

    const exProbWithKnownCopy = exactUnseenExProbability(pubOneKnown, 1, boostModsFromKeys([]));

    return {
      totalPoolSize: poolLen,
      graspAvail: graspM ? graspM.avail : 0,
      graspPairAvail: graspM ? graspM.pairAvail : 0,
      knownPlusUnseenPairAvail: graspKnownM ? graspKnownM.pairAvail : 0,
      expectedOneKnownPairProb,
      zeroDropoutOnOneSample: baseAnswerCount === affordableMarginalCount && affordableMarginalCount > 0,
      exProbWithKnownCopy,
    };
  })()`);

  assert.ok(res.graspAvail > 0.2 && res.graspAvail < 0.45, `Expected exact hypergeometric avail for 2-copy card, got ${res.graspAvail}`);
  assert.ok(res.graspPairAvail > 0.01 && res.graspPairAvail < 0.1, `Expected exact hypergeometric pairAvail for 2-copy card, got ${res.graspPairAvail}`);
  assert.ok(Math.abs(res.knownPlusUnseenPairAvail - res.expectedOneKnownPairProb) < 1e-6, `Expected 1-known + 1-unseen pair probability ${res.expectedOneKnownPairProb}, got ${res.knownPlusUnseenPairAvail}`);
  assert.equal(res.zeroDropoutOnOneSample, true, 'Exact hypergeometric marginals must prevent Monte Carlo dropout even at samples = 1');
  assert.ok(res.exProbWithKnownCopy > res.graspPairAvail, 'Having 1 known copy in hand must raise exact EX probability at that range');
});

test('Core AI Architecture 2: Declarative character strike hook simulator & C. Viper conditional free Critical in evalMatchupDetail', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    ragnaLifeGain: number;
    zatoAdvWithEddie: boolean;
    zatoAdvWithoutEddie: boolean;
    noelAdvExceededInit: boolean;
    taokakaBeforeAdvance: number;
    jinAfterDraw: number;
    jinOppDiscard: number;
    goldlewisSpecialHitDraw: number;
    ragnaEvalDiff: number;
    viperFreeCritPowBoost: number;
  }>(`(() => {
    const zatoKey = Object.keys(CHARACTERS).find(k => CHARACTERS[k].usesEddie) || 'zato1';
    const viperKey = Object.keys(CHARACTERS).find(k => CHARACTERS[k].mayStrikeAfterContinuousBoost) || 'cviper';
    const sweep = cardByKey('ragna', 'sweep');
    const ragnaHooks = simulateCharacterStrikeHooks('ragna', sweep, false, true, false);
    const ragnaExcHooks = simulateCharacterStrikeHooks('ragna', sweep, true, true, false);

    const zatoSpec = CHARACTERS[zatoKey].specials[0];
    const zatoWithEddie = simulateCharacterStrikeHooks(zatoKey, zatoSpec, false, true, true);
    const zatoNoEddie = simulateCharacterStrikeHooks(zatoKey, zatoSpec, false, true, false);

    const noelHooks = simulateCharacterStrikeHooks('noel', sweep, true, true, false);
    const taoHooks = simulateCharacterStrikeHooks('taokaka', sweep, true, true, false);
    const jinHooks = simulateCharacterStrikeHooks('jin', sweep, true, true, false);
    const glSpec = CHARACTERS['goldlewis'].specials[0];
    const glHooks = simulateCharacterStrikeHooks('goldlewis', glSpec, true, true, false);

    // Verify evalMatchupDetail credits Ragna's life gain on hit vs a baseline fighter with the same card
    const block = cardByKey('ryu', 'block');
    const mb = boostModsFromKeys([]);
    const ragnaEval = evalMatchupDetail({
      myCard: sweep, myPos: 2, myBoostMods: mb,
      oppCard: block, oppPos: 3, oppBoostMods: mb,
      iInitiated: true, myExceeded: true, oppExceeded: false,
      myCharacterKey: 'ragna', oppCharacterKey: 'ryu',
      myLife: 20, oppLife: 20,
    });
    const genericEval = evalMatchupDetail({
      myCard: sweep, myPos: 2, myBoostMods: mb,
      oppCard: block, oppPos: 3, oppBoostMods: mb,
      iInitiated: true, myExceeded: true, oppExceeded: false,
      myCharacterKey: 'ryu', oppCharacterKey: 'ryu',
      myLife: 20, oppLife: 20,
    });

    // Verify C. Viper Exceeded with active Continuous Boost gets free Critical (+3 SPD on Seismic Hammer vs Sweep)
    const viperCritCard = cardByKey(viperKey, 'seismic_hammer') || CHARACTERS[viperKey].specials.find(c => c && c.critical);
    const sweepRyu = cardByKey('ryu', 'sweep');
    const mbCont = Object.assign({}, boostModsFromKeys([]), { hasOwnContinuousBoost: true });
    const viperWithCont = evalMatchupDetail({
      myCard: viperCritCard, myPos: 2, myBoostMods: mbCont,
      oppCard: sweepRyu, oppPos: 4, oppBoostMods: mb,
      iInitiated: true, myExceeded: true, oppExceeded: false,
      myCharacterKey: viperKey, oppCharacterKey: 'ryu',
      myGaugeCount: 0, oppGaugeCount: 0,
    });
    const viperWithoutExceed = evalMatchupDetail({
      myCard: viperCritCard, myPos: 2, myBoostMods: mbCont,
      oppCard: sweepRyu, oppPos: 4, oppBoostMods: mb,
      iInitiated: true, myExceeded: false, oppExceeded: false,
      myCharacterKey: viperKey, oppCharacterKey: 'ryu',
      myGaugeCount: 0, oppGaugeCount: 0,
    });

    return {
      ragnaLifeGain: ragnaHooks.hitLifeGain + ragnaExcHooks.hitLifeGain,
      zatoAdvWithEddie: zatoWithEddie.hitGrantsAdvantage,
      zatoAdvWithoutEddie: zatoNoEddie.hitGrantsAdvantage,
      noelAdvExceededInit: noelHooks.hitGrantsAdvantage,
      taokakaBeforeAdvance: taoHooks.beforeAdvance,
      jinAfterDraw: jinHooks.afterDraws,
      jinOppDiscard: jinHooks.hitOppDiscards,
      goldlewisSpecialHitDraw: glHooks.hitDraws,
      ragnaEvalDiff: ragnaEval.value - genericEval.value,
      viperFreeCritPowBoost: viperWithCont.value - viperWithoutExceed.value,
    };
  })()`);

  assert.equal(res.ragnaLifeGain, 3, 'Ragna innate (1) + exceeded (2) life gain on hit must be simulated declaratively');
  assert.equal(res.zatoAdvWithEddie, true, 'Zato-1 Special with Eddie in play must grant Hit: Advantage');
  assert.equal(res.zatoAdvWithoutEddie, false, 'Zato-1 Special without Eddie in play must not grant Hit: Advantage');
  assert.equal(res.noelAdvExceededInit, true, 'Noel Exceeded initiator must grant Hit: Advantage');
  assert.equal(res.taokakaBeforeAdvance, 2, 'Taokaka Exceeded initiator must simulate Before: Advance 2');
  assert.equal(res.jinAfterDraw, 1, 'Jin Exceeded must simulate After: Draw 1');
  assert.equal(res.jinOppDiscard, 1, 'Jin Exceeded must simulate Hit: opponent discards 1');
  assert.equal(res.goldlewisSpecialHitDraw, 2, 'Goldlewis Exceeded Special must simulate Hit: Draw 2');
  assert.ok(res.ragnaEvalDiff > 1.0, `Ragna's life gain on hit must increase evalMatchupDetail value (diff=${res.ragnaEvalDiff})`);
  assert.ok(res.viperFreeCritPowBoost > 0, 'C. Viper Exceeded with Continuous Boost active must credit free Critical');
});

test('Core AI Architecture 3: Zero-Sum Antisymmetrized Strike Solver, Strict Dominance Pruning, and Joint Face-Up Macro Evaluation', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    defenderFaceUpSagat: boolean;
    chooseFaceUpDefending: boolean;
    dominatedWeightZero: boolean;
  }>(`(() => {
    const e = new Engine('sagat', 'ryu');
    const p1 = e.P('p1');
    const p2 = e.P('p2');
    p1.pos = 2;
    p2.pos = 4; // dist 2
    p2.hand = p2.deck.splice(0, 4);
    const oppPub = publicInfoOf(p2);
    const tigerKnee = cardByKey('sagat', 'tiger_knee');
    let seed = 42;
    const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };

    // 1. When defending (!iAmInitiator), Sagat's face-up stat bonus (+1 SPD)
    // leaks zero information because the initiator has already locked in their card.
    const defFaceUp = chooseFaceUp({
      card: tigerKnee,
      rng,
      randomness: 0,
      myPos: p1.pos,
      oppPublic: oppPub,
      myBoostMods: boostModsFromKeys([]),
      myExceeded: false,
      myCharacterKey: 'sagat',
      myGaugeCount: 0,
      myLife: 30,
      iInitiated: false,
    });

    p1.hand = [Object.assign({}, tigerKnee, { uid: 101 })];
    const defStrike = chooseStrikeSelection({
      hand: p1.hand,
      myPos: p1.pos,
      oppPublic: oppPub,
      iAmInitiator: false,
      rng,
      samples: 24,
      myBoostMods: boostModsFromKeys([]),
      randomness: 0,
      myGaugeCount: 0,
      myExceeded: false,
      myCharacterKey: 'sagat',
      meFull: p1,
    });

    // 2. Test strict dominance pruning: construct two synthetic cards in hand where Card A strictly dominates Card B
    const strongCard = {
      uid: 201, key: 'strong_custom', name: 'Strong', type: 'normal',
      range: [1, 3], pow: 7, spd: 7, arm: 2, grd: 6,
    };
    const dominatedCard = {
      uid: 202, key: 'weak_custom', name: 'Weak', type: 'normal',
      range: [1, 3], pow: 2, spd: 2, arm: 0, grd: 0,
    };
    let weakPicked = 0;
    for (let s = 0; s < 20; s++) {
      let sSeed = 100 + s;
      const sRng = () => { sSeed = (sSeed * 1664525 + 1013904223) >>> 0; return sSeed / 0x100000000; };
      const pick = chooseStrikeSelection({
        hand: [strongCard, dominatedCard],
        myPos: 2,
        oppPublic: oppPub,
        iAmInitiator: true,
        rng: sRng,
        samples: 20,
        myBoostMods: boostModsFromKeys([]),
        randomness: 0,
        myGaugeCount: 0,
        myExceeded: false,
        myCharacterKey: 'ryu',
      });
      if (pick.selection.type === 'hand' && pick.selection.uid === 202) weakPicked++;
    }

    return {
      defenderFaceUpSagat: !!defStrike.selection.faceUp,
      chooseFaceUpDefending: defFaceUp,
      dominatedWeightZero: weakPicked === 0,
    };
  })()`);

  assert.equal(res.chooseFaceUpDefending, true, 'chooseFaceUp must always accept positive faceUpStatBonus when defending (!iInitiated)');
  assert.equal(res.defenderFaceUpSagat, true, 'chooseStrikeSelection must jointly select faceUp: true for Sagat when defending in bonus range');
  assert.equal(res.dominatedWeightZero, true, 'Strict dominance pruning must eliminate strictly dominated cards from the mixed strategy');
});

test('Core AI Architecture 4: 1D Spatial Neutral Planner, Eddie State Propagation, and Deck-Draw Unbricking on Ply 3', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    zatoExchangeWithEddie: number;
    zatoExchangeWithoutEddie: number;
    eddieSummonedAfterNormalStrike: boolean;
    eddieClearedAfterSpecialStrike: boolean;
    deckDrawBoostPositiveWhenHandBricked: boolean;
  }>(`(() => {
    const zatoKey = Object.keys(CHARACTERS).find(k => CHARACTERS[k].usesEddie) || 'zato1';
    const e = new Engine(zatoKey, 'ryu');
    const p1 = e.P('p1');
    const p2 = e.P('p2');
    p1.pos = 1;
    p2.pos = 4; // dist 3 between Zato and Ryu
    p2.hand = p2.deck.splice(0, 4);
    // Give Zato a close-range Special that reaches Ryu from Eddie's square (pos 3), not Zato's square (pos 1)
    const zatoSpecials = CHARACTERS[zatoKey].specials || (CHARACTERS[zatoKey].cards || []).filter(c => c.type === 'special');
    const closeSpec = zatoSpecials.find(c => c.range && c.range[0] === 1 && c.range[1] <= 2) || zatoSpecials[0];
    const specCopy = Object.assign({}, closeSpec, { uid: 301 });
    p1.hand = [specCopy];
    p1.eddiePos = 3; // dist 1 from Ryu at pos 4!

    let seed = 11;
    const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
    const oppPub = publicInfoOf(p2);
    const ctx = buildPlanContext({
      mePublicFull: p1,
      oppPublic: oppPub,
      myBoostMods: boostModsFromKeys([]),
      rng,
    });

    const exWithEddie = ctx.exchangeDetail(3, boostModsFromKeys([]), false, true, 0, 1, 4, 3);
    const exWithoutEddie = ctx.exchangeDetail(3, boostModsFromKeys([]), false, true, 0, 1, 4, null);

    // Verify planApplyMyAction updates st.eddiePos after a Normal strike vs Special strike
    const rootSpecial = planRootState(p1, oppPub, boostModsFromKeys([]));
    const afterSpecial = planApplyMyAction(rootSpecial, { type: 'strike' }, ctx, {}).st;

    const graspCard = cardByKey(zatoKey, 'gg_grasp') || cardByKey(zatoKey, 'grasp');
    const p1Normal = Object.assign({}, p1, {
      pos: 3,
      eddiePos: null,
      hand: [Object.assign({}, graspCard, { uid: 302 })],
    });
    const ctxNormal = buildPlanContext({
      mePublicFull: p1Normal,
      oppPublic: oppPub,
      myBoostMods: boostModsFromKeys([]),
      rng,
    });
    const rootNormal = planRootState(p1Normal, oppPub, boostModsFromKeys([]));
    const afterNormal = planApplyMyAction(rootNormal, { type: 'strike' }, ctxNormal, {}).st;

    // Verify deckDrawExchangeBoost is positive when root hand has 0 in-range cards at dist 1 but deck has Range 1 cards
    const diveCard = cardByKey(zatoKey, 'gg_dive') || cardByKey(zatoKey, 'dive');
    const p1Bricked = Object.assign({}, p1, {
      pos: 3,
      eddiePos: null,
      hand: [Object.assign({}, diveCard, { uid: 303 })],
    });
    const ctxBricked = buildPlanContext({
      mePublicFull: p1Bricked,
      oppPublic: oppPub,
      myBoostMods: boostModsFromKeys([]),
      rng,
    });
    const drawBoost = ctxBricked.deckDrawExchangeBoost(1, boostModsFromKeys([]), false, 2, -2.0);

    return {
      zatoExchangeWithEddie: exWithEddie.value,
      zatoExchangeWithoutEddie: exWithoutEddie.value,
      eddieSummonedAfterNormalStrike: afterNormal.eddiePos != null,
      eddieClearedAfterSpecialStrike: afterSpecial.eddiePos === null,
      deckDrawBoostPositiveWhenHandBricked: drawBoost > 0.2,
    };
  })()`);

  assert.ok(res.zatoExchangeWithEddie > res.zatoExchangeWithoutEddie + 1.5, `Zato-1 planner exchangeDetail must use 1D eddiePos (${res.zatoExchangeWithEddie} vs ${res.zatoExchangeWithoutEddie})`);
  assert.equal(res.eddieSummonedAfterNormalStrike, true, 'Zato-1 planner state must summon eddiePos when landing a Normal strike');
  assert.equal(res.eddieClearedAfterSpecialStrike, true, 'Zato-1 planner state must clear eddiePos after a Special/Ultra strike');
  assert.equal(res.deckDrawBoostPositiveWhenHandBricked, true, 'deckDrawExchangeBoost must credit drawing into in-range deck cards when root hand is bricked');
});

test('Core AI Architecture 5: Quantal Response Softmax bounded rationality prefers high-EV options over catastrophic blunders at 0 < randomness < 1', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    bestPickRateWarrior: number;
    blunderPickRateWarrior: number;
    bestPickRateStudent: number;
  }>(`(() => {
    const items = [
      { id: 'best', score: 4.5 },
      { id: 'decent', score: 3.2 },
      { id: 'blunder', score: -4.0 },
    ];
    let bestWarrior = 0;
    let blunderWarrior = 0;
    let bestStudent = 0;
    let s1 = 1234567;
    const rng1 = () => { s1 = (s1 * 1664525 + 1013904223) >>> 0; return s1 / 0x100000000; };
    let s2 = 7654321;
    const rng2 = () => { s2 = (s2 * 1664525 + 1013904223) >>> 0; return s2 / 0x100000000; };
    for (let i = 0; i < 400; i++) {
      const wPick = sampleQuantalSoftmax(items, x => x.score, 0.15, rng1);
      if (wPick.id === 'best') bestWarrior++;
      if (wPick.id === 'blunder') blunderWarrior++;

      const sPick = sampleQuantalSoftmax(items, x => x.score, 0.38, rng2);
      if (sPick.id === 'best') bestStudent++;
    }
    return {
      bestPickRateWarrior: bestWarrior / 400,
      blunderPickRateWarrior: blunderWarrior / 400,
      bestPickRateStudent: bestStudent / 400,
    };
  })()`);

  assert.ok(res.bestPickRateWarrior > res.bestPickRateStudent, `Warrior (r=0.15 -> ${res.bestPickRateWarrior}) must pick top-EV more frequently than Student (r=0.38 -> ${res.bestPickRateStudent})`);
  assert.ok(res.bestPickRateWarrior > 0.70, `Warrior QRE must strongly prefer the best action, got ${res.bestPickRateWarrior}`);
  assert.equal(res.blunderPickRateWarrior, 0, 'Warrior QRE must assign near-zero probability to -4.0 EV blunders');
});
