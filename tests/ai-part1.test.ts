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

test('Part 1: Engine and UI record prepare/changecards observations inside a 6-event window without breaking handLikelihood', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    obsTypes: string[];
    windowLen: number;
    changeObs: { type: string; spentCount: number; handAfter: number } | undefined;
    prepareObs: { type: string; handAfter: number; deckAfter: number } | undefined;
    likelihoodValid: boolean;
  }>(`(() => {
    const gc = new GameController('ryu', 'ken', 'champion');
    gc.turn = 'p1';
    gc.phase = 'action';
    const p1 = gc.engine.P('p1');
    const p2 = gc.engine.P('p2');
    // Prepare action records prepare observation
    gc.actionPrepare();
    // ChangeCards records changecards observation
    gc.turn = 'p1';
    gc.phase = 'action';
    const spendUids = p1.hand.slice(0, 2).map(c => c.uid);
    gc.engine.performChangeCards(p1, spendUids);
    // Sliding window cap is 6
    for (let i = 0; i < 6; i++) {
      gc.engine.recordObservation(p1, { type: 'strike', initiated: true, dist: 2, missed: false });
    }
    const pub = publicInfoOf(p1);
    const likelihood = handLikelihood(p2.hand, pub.observations, boostModsFromKeys([]), 'ryu');

    const gc2 = new GameController('ryu', 'ken', 'champion');
    gc2.turn = 'p1';
    gc2.phase = 'action';
    const p1b = gc2.engine.P('p1');
    gc2.actionPrepare();
    const prepObs = (p1b.aiObs || []).find(o => o.type === 'prepare');
    gc2.engine.performChangeCards(p1b, [p1b.hand[0].uid]);
    const chgObs = (p1b.aiObs || []).find(o => o.type === 'changecards');

    return {
      obsTypes: (p1b.aiObs || []).map(o => o.type),
      windowLen: p1.aiObs.length,
      changeObs: chgObs,
      prepareObs: prepObs,
      likelihoodValid: Number.isFinite(likelihood) && likelihood > 0,
    };
  })()`);

  assert.equal(res.windowLen, 6);
  assert.ok(res.obsTypes.includes('prepare'));
  assert.ok(res.obsTypes.includes('changecards'));
  assert.equal(res.prepareObs?.type, 'prepare');
  assert.equal(res.changeObs?.spentCount, 1);
  assert.equal(res.likelihoodValid, true);
});

test('Part 1: characterStrategicProfile classifies roster archetypes data-driven from card definitions', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    axl: Record<string, unknown>;
    testament: Record<string, unknown>;
    potemkin: Record<string, unknown>;
    zangief: Record<string, unknown>;
    chipp: Record<string, unknown>;
    baiken: Record<string, unknown>;
    anji: Record<string, unknown>;
  }>(`(() => ({
    axl: characterStrategicProfile('axl'),
    testament: characterStrategicProfile('testament'),
    potemkin: characterStrategicProfile('potemkin'),
    zangief: characterStrategicProfile('zangief'),
    chipp: characterStrategicProfile('chipp'),
    baiken: characterStrategicProfile('baiken'),
    anji: characterStrategicProfile('anji'),
  }))()`);

  assert.equal(res.axl.isZonerOrTeleporter, true);
  assert.equal(res.testament.isZonerOrTeleporter, true);
  assert.equal(res.potemkin.isArmoredBrawler, true);
  assert.equal(res.zangief.isArmoredBrawler, true);
  assert.equal(res.chipp.isFragileSpeedster, true);
  assert.equal(res.baiken.hasCounterThreat, true);
  assert.equal(res.anji.hasCounterThreat, true);
});

test('Part 1: exactUnseenExProbability scales accurately with unseen copies, hand count, range, and knownHandKeys', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    earlyProb: number;
    lateProb: number;
    emptyHandProb: number;
    knownExProb: number;
    outOfRangeProb: number;
  }>(`(() => {
    const e = new Engine('ryu', 'ken');
    const ken = e.P('p2');
    // Early game: full 26-card deck, 4 cards in hand at dist 1
    ken.hand = ken.deck.splice(0, 4);
    const earlyProb = exactUnseenExProbability(publicInfoOf(ken), 1);

    // Late game: thin unseen deck (only 6 cards total between hand + deck, containing 2 copies of grasp + 2 sweep + 2 assault)
    const pool = [...ken.hand, ...ken.deck, ...ken.discard];
    const picks = [];
    for (const k of ['grasp', 'grasp', 'sweep', 'sweep', 'assault', 'assault']) {
      const idx = pool.findIndex(c => c.key === k);
      if (idx >= 0) picks.push(pool.splice(idx, 1)[0]);
    }
    ken.discard = pool;
    ken.hand = picks.slice(0, 4);
    ken.deck = picks.slice(4);
    const lateProb = exactUnseenExProbability(publicInfoOf(ken), 1);
    const outOfRangeProb = exactUnseenExProbability(publicInfoOf(ken), 7);

    ken.hand = [];
    const emptyHandProb = exactUnseenExProbability(publicInfoOf(ken), 1);

    ken.hand = picks.slice(0, 3);
    ken.knownHandKeys = ['grasp', 'grasp'];
    const knownExProb = exactUnseenExProbability(publicInfoOf(ken), 1);

    return { earlyProb, lateProb, emptyHandProb, knownExProb, outOfRangeProb };
  })()`);

  assert.equal(res.emptyHandProb, 0);
  assert.ok(res.earlyProb > 0 && res.earlyProb < 0.35, `Expected low early EX prob, got ${res.earlyProb}`);
  assert.ok(res.lateProb > res.earlyProb + 0.25, `Expected thin deck EX prob (${res.lateProb}) >> early (${res.earlyProb})`);
  assert.equal(res.outOfRangeProb, 0);
  assert.equal(res.knownExProb, 1);
});

test('Part 1: Strike-to-Strike sequencing tracks usedMask and post-strike end distances (Dive -> Grasp -> Assault)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    diveEndDist: number;
    graspPushDist: number;
    rootExKey: string;
    afterMaskExKey: string;
    afterRootDist: number;
    ply1ExDist: number;
    inRangeRoot: number;
    inRangeAfterMask: number;
  }>(`(() => {
    const e = new Engine('ryu', 'ken');
    const ryu = e.P('p1'), ken = e.P('p2');
    ryu.pos = 2; ken.pos = 5; // dist 3
    ryu.deck.push(...ryu.hand);
    const pull = (k) => {
      const idx = ryu.deck.findIndex(c => c.key === k);
      return idx >= 0 ? ryu.deck.splice(idx, 1)[0] : null;
    };
    const dive = pull('dive');     // range 1
    const grasp = pull('grasp');   // range 1
    const sweep = pull('sweep');   // range 1-3
    ryu.hand = [dive, grasp, sweep];
    ken.hand = ken.deck.splice(0, 4);

    const mb = boostModsFromKeys([]);
    const oppPublic = publicInfoOf(ken);
    const ctx = buildPlanContext({ mePublicFull: ryu, oppPublic, myBoostMods: mb, rng: () => 0.5 });
    const root = planRootState(ryu, oppPublic, mb);

    const exDive = ctx.exchangeDetail(1, mb, false, true, 0);
    const exNoDive = ctx.exchangeDetail(1, mb, false, true, exDive.playedBit);
    const r1Dive = planApplyMyAction(root, { type: 'strike' }, ctx, {});

    return {
      diveEndDist: estimateStrikeEndDist(dive, 4, mb),
      graspPushDist: estimateStrikeEndDist(grasp, 1, mb),
      rootExKey: (ryu.hand[Math.log2(exDive.playedBit)] || {}).key || '',
      afterMaskExKey: (ryu.hand[Math.log2(exNoDive.playedBit)] || {}).key || '',
      afterRootDist: r1Dive.st.dist,
      ply1ExDist: exDive.expectedEndDist,
      inRangeRoot: ctx.myInRangeFraction(3, 0),
      inRangeAfterMask: ctx.myInRangeFraction(3, 5), // dive + sweep masked -> only grasp (range 1) left
    };
  })()`);

  assert.equal(res.diveEndDist, 1);
  assert.ok(res.graspPushDist >= 2, `Expected Grasp Push/Pull to push dist >= 2 from range 1, got ${res.graspPushDist}`);
  assert.notEqual(res.rootExKey, res.afterMaskExKey);
  assert.ok(res.afterRootDist >= 1 && res.afterRootDist <= 8);
  assert.ok(res.inRangeRoot > res.inRangeAfterMask);
  assert.equal(res.inRangeAfterMask, 0);
});

test('Part 1: Boost contextual scoring dampens Win-More double continuous boosts and applies Threat-Relevance Tech & matchup traits', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    soloCont: number;
    stackedCont: number;
    inRangeCont: number;
    outRangeCont: number;
    techPurePowVsFastLowGrd: number;
    techPurePowVsHighGrd: number;
    techOutOfRange: number;
    techInRange: number;
    ignoreArmorVsPotemkin: number;
    ignoreArmorVsRyu: number;
  }>(`(() => {
    const e = new Engine('sol', 'potemkin');
    const sol = e.P('p1'), pot = e.P('p2');
    const ryuEngine = new Engine('ryu', 'ryu');
    const ryuOpp = ryuEngine.P('p2');
    ryuOpp.hand = ryuOpp.deck.splice(0, 4);
    pot.hand = pot.deck.splice(0, 4);

    sol.deck.push(...sol.hand);
    const pull = (k) => {
      const idx = sol.deck.findIndex(c => c.key === k);
      return idx >= 0 ? sol.deck.splice(idx, 1)[0] : null;
    };
    const wt = pull('wild_throw'); // continuous +1 POW
    const sweep = pull('gg_sweep');  // continuous +2 POW, +1 SPD, +2 ARM (cancelable)
    const grasp = pull('gg_grasp');  // range 1

    const emptyMods = boostModsFromKeys([]);
    const activeContMods = boostModsFromKeys(['wild_throw']);
    const oppRyu = publicInfoOf(ryuOpp);
    const oppPot = publicInfoOf(pot);

    // Win-More dampener: stacking a second continuous boost is discounted
    const soloCont = scoreBoostCardContextual(sweep, { hand: [sweep, grasp], dist: 1, oppPublic: oppRyu, boostMods: emptyMods, myCharacterKey: 'sol' });
    const stackedCont = scoreBoostCardContextual(sweep, { hand: [sweep, grasp], dist: 1, oppPublic: oppRyu, boostMods: activeContMods, myCharacterKey: 'sol' });

    // Out-of-range combat boost dampener
    const inRangeCont = scoreBoostCardContextual(wt, { hand: [wt, grasp], dist: 1, oppPublic: oppRyu, boostMods: emptyMods, myCharacterKey: 'sol' });
    const outRangeCont = scoreBoostCardContextual(wt, { hand: [wt, grasp], dist: 6, oppPublic: oppRyu, boostMods: emptyMods, myCharacterKey: 'sol' });

    // Threat-Relevance Tech check: pure +POW opponent boost (grasp: +2 POW) vs high-value fast/low-grd or armored/guard hand
    const techPurePowVsFastLowGrd = scoreTechBoostCard(['grasp'], { hand: [grasp], dist: 1, boostMods: emptyMods, myCharacterKey: 'sol', myExceeded: false });
    const techPurePowVsHighGrd = scoreTechBoostCard(['grasp'], { hand: [sweep], dist: 1, boostMods: emptyMods, myCharacterKey: 'sol', myExceeded: false });
    const techOutOfRange = scoreTechBoostCard(['sweep'], { hand: [grasp], dist: 6, boostMods: emptyMods, myCharacterKey: 'sol', myExceeded: false });
    const techInRange = scoreTechBoostCard(['sweep'], { hand: [grasp], dist: 1, boostMods: emptyMods, myCharacterKey: 'sol', myExceeded: false });

    // Matchup trait: ignoreArmor continuous boost vs Potemkin vs Ryu
    const igCard = { uid: 'test_ig', key: 'test_ig', type: 'special', pow: 3, spd: 4, arm: 0, grd: 2, range: [1, 2], boost: { continuous: true, force: 0, ignoreArmor: true, statMods: { pow: 1 } } };
    const ignoreArmorVsPotemkin = scoreBoostCardContextual(igCard, { hand: [igCard, grasp], dist: 1, oppPublic: oppPot, boostMods: emptyMods, myCharacterKey: 'sol' });
    const ignoreArmorVsRyu = scoreBoostCardContextual(igCard, { hand: [igCard, grasp], dist: 1, oppPublic: oppRyu, boostMods: emptyMods, myCharacterKey: 'sol' });

    return {
      soloCont, stackedCont, inRangeCont, outRangeCont,
      techPurePowVsFastLowGrd, techPurePowVsHighGrd, techOutOfRange, techInRange,
      ignoreArmorVsPotemkin, ignoreArmorVsRyu,
    };
  })()`);

  assert.ok(res.stackedCont < res.soloCont * 0.85, `Stacked continuous (${res.stackedCont}) should be damped vs solo (${res.soloCont})`);
  assert.ok(res.outRangeCont < res.inRangeCont, `Out-of-range boost (${res.outRangeCont}) should score lower than in-range (${res.inRangeCont})`);
  assert.ok(res.techPurePowVsFastLowGrd < res.techPurePowVsHighGrd, `Pure +POW Tech should discount against fast/low-Grd hand`);
  assert.ok(res.techOutOfRange < res.techInRange, `Tech with 0 cards in range should score lower than in-range Tech`);
  assert.ok(res.ignoreArmorVsPotemkin > res.ignoreArmorVsRyu + 0.8, `IgnoreArmor should get matchup bonus vs Potemkin`);
});

test('Part 1: Concave hand curve, Zoner slow-walk Move targeting, and Taking-Ls Wild Swing threshold', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    ev0: number;
    ev1: number;
    ev3: number;
    ev5: number;
    ev7: number;
    delta1to3: number;
    delta5to7: number;
    moveVsAxl: number | null;
    prepareBeatsThinStrikeVsStockedOpp: boolean;
  }>(`(() => {
    const e = new Engine('sol', 'axl');
    const sol = e.P('p1'), axl = e.P('p2');
    sol.pos = 1; axl.pos = 6; // dist 5
    sol.deck.push(...sol.hand);
    const pull = (k) => {
      const idx = sol.deck.findIndex(c => c.key === k);
      return idx >= 0 ? sol.deck.splice(idx, 1)[0] : null;
    };
    const grasp = pull('gg_grasp'); // range 1
    const dust = pull('gg_dust');   // range 2-3
    const sweep = pull('gg_sweep'); // range 1-3
    const hand = [grasp, dust, sweep];
    sol.hand = hand;
    axl.hand = axl.deck.splice(0, 6);
    e.recordObservation(axl, { type: 'prepare', handAfter: 6, deckAfter: 20 });

    const mb = boostModsFromKeys([]);
    const moveVsAxl = bestMoveTarget(hand, 5, mb, 'sol', 1, 6, false, 'axl').target;

    const oppPublic = publicInfoOf(axl);
    const ctx = buildPlanContext({ mePublicFull: sol, oppPublic, myBoostMods: mb, rng: () => 0.5 });
    const root = planRootState(sol, oppPublic, mb);

    const ev0 = planEvaluate({ ...root, hand: 0 }, ctx);
    const ev1 = planEvaluate({ ...root, hand: 1 }, ctx);
    const ev3 = planEvaluate({ ...root, hand: 3 }, ctx);
    const ev5 = planEvaluate({ ...root, hand: 5 }, ctx);
    const ev7 = planEvaluate({ ...root, hand: 7 }, ctx);

    const rStrike = planApplyMyAction(root, { type: 'strike' }, ctx, {});
    const rPrep = planApplyMyAction(root, { type: 'prepare' }, ctx, {});

    return {
      ev0, ev1, ev3, ev5, ev7,
      delta1to3: ev3 - ev1,
      delta5to7: ev7 - ev5,
      moveVsAxl,
      prepareBeatsThinStrikeVsStockedOpp: (rPrep.st.quality || 0) > (rStrike.st.quality || 0),
    };
  })()`);

  assert.ok(res.ev1 > res.ev0 + 0.5);
  assert.ok(res.delta1to3 > res.delta5to7, `Hand curve should be concave: 1->3 (${res.delta1to3}) > 5->7 (${res.delta5to7})`);
  assert.equal(res.moveVsAxl, 3, `Expected Zoner slow-walk Move to choose dist 3 instead of rushing dist 1, got ${res.moveVsAxl}`);
  assert.equal(res.prepareBeatsThinStrikeVsStockedOpp, true);
});

test('Part 1: Fairness check (opp.hand strictly ignored) and AI-vs-AI smoke simulations complete cleanly', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    actionSameA: string;
    actionSameB: string;
    matchupsOk: number;
  }>(`(() => {
    // 1. Fairness check: mutating opponent private hand while preserving publicInfoOf yields identical planner action
    const e = new Engine('ken', 'potemkin');
    const ken = e.P('p1'), pot = e.P('p2');
    ken.pos = 2; pot.pos = 6;
    const potPub = publicInfoOf(pot);
    const actA = chooseAction({
      me: ken, mePublicFull: ken, oppPublic: potPub,
      canExceed: false, rng: () => 0.42, myBoostMods: e.activeBoostMods(ken),
    });
    // Swap pot's entire private hand with cards from deck (same publicInfoOf)
    pot.deck.push(...pot.hand);
    pot.hand = pot.deck.splice(0, potPub.handCount);
    const actB = chooseAction({
      me: ken, mePublicFull: ken, oppPublic: potPub,
      canExceed: false, rng: () => 0.42, myBoostMods: e.activeBoostMods(ken),
    });

    // 2. AI-vs-AI smoke runs across Part 1 archetype pairings
    const pairs = [
      ['axl', 'potemkin'],
      ['chipp', 'ino'],
      ['zangief', 'testament'],
    ];
    let ok = 0;
    for (const [c1, c2] of pairs) {
      const gc = new GameController(c1, c2, 'champion');
      let turns = 0;
      while (!gc.engine.winner && turns < 70) {
        turns++;
        const actor = gc.engine.active === 'p1' ? gc.engine.P('p1') : gc.engine.P('p2');
        const foe = gc.engine.active === 'p1' ? gc.engine.P('p2') : gc.engine.P('p1');
        const act = chooseAction({
          me: actor,
          mePublicFull: actor,
          oppPublic: publicInfoOf(foe),
          canExceed: gc.engine.canExceed(actor),
          rng: () => 0.5,
          myBoostMods: gc.engine.activeBoostMods(actor),
          turnNumber: turns,
        });
        if (!act || !act.type) throw new Error('Illegal null AI action');
        if (act.type === 'strike') {
          const s1 = chooseStrikeSelection({
            hand: actor.hand, myPos: actor.pos, oppPublic: publicInfoOf(foe),
            iAmInitiator: true, rng: () => 0.5, buildExCardFn: (a, b) => gc.engine.buildExCard(a, b),
            myBoostMods: gc.engine.activeBoostMods(actor), myGaugeCount: actor.gauge.length,
            myExceeded: actor.exceeded, myCharacterKey: actor.characterKey, meFull: actor,
          });
          const s2 = chooseStrikeSelection({
            hand: foe.hand, myPos: foe.pos, oppPublic: publicInfoOf(actor),
            iAmInitiator: false, rng: () => 0.5, buildExCardFn: (a, b) => gc.engine.buildExCard(a, b),
            myBoostMods: gc.engine.activeBoostMods(foe), myGaugeCount: foe.gauge.length,
            myExceeded: foe.exceeded, myCharacterKey: foe.characterKey, meFull: foe,
          });
          const resolveSel = (p, s) => {
            if (!s || !s.selection || s.selection.type === 'wildswing') {
              const ws = p.deck.length ? p.deck.shift() : { key: 'ws_miss', name: 'Wild Miss', alwaysMiss: true, pow: 0, spd: 0, arm: 0, grd: 0 };
              return { card: ws, ex: false, fromWildSwing: true };
            }
            if (s.selection.type === 'ex') {
              const c1 = p.hand.find(c => c.uid === s.selection.uid1);
              const c2 = p.hand.find(c => c.uid === s.selection.uid2);
              if (c1 && c2) {
                p.hand = p.hand.filter(c => c.uid !== c1.uid && c.uid !== c2.uid);
                p.discard.push(c2);
                return { card: gc.engine.buildExCard(c1, c2), ex: true, fromWildSwing: false };
              }
            }
            const c = p.hand.find(x => x.uid === s.selection.uid) || p.hand[0];
            if (c) p.hand = p.hand.filter(x => x.uid !== c.uid);
            return c ? { card: c, ex: false, fromWildSwing: false } : { card: { key: 'miss', alwaysMiss: true, pow: 0, spd: 0, arm: 0, grd: 0 }, ex: false, fromWildSwing: true };
          };
          const gen = gc.engine.resolveStrikeSteps({
            initiator: gc.engine.active,
            attackerSel: resolveSel(actor, s1),
            defenderSel: resolveSel(foe, s2),
          });
          let step = gen.next();
          while (!step.done) step = gen.next(null);
        } else if (act.type === 'move') {
          const delta = act.target - Math.abs(actor.pos - foe.pos);
          if (delta < 0) gc.engine.advanceSelfPaid(actor, foe, -delta, []);
          else if (delta > 0) gc.engine.retreatSelfPaid(actor, foe, delta, []);
        } else if (act.type === 'exceed' && gc.engine.canExceed(actor)) {
          gc.engine.doExceed(actor);
        } else if (act.type === 'reshuffle') {
          gc.engine.manualReshuffle(actor);
        } else {
          gc.engine.draw(actor, 1);
        }
        gc.engine.draw(actor, 1);
        if (actor.life <= 0 || foe.life <= 0) break;
        if (!gc.engine.winner) gc.engine.active = gc.engine.active === 'p1' ? 'p2' : 'p1';
      }
      ok++;
    }

    return {
      actionSameA: JSON.stringify(actA),
      actionSameB: JSON.stringify(actB),
      matchupsOk: ok,
    };
  })()`);

  assert.equal(res.actionSameA, res.actionSameB);
  assert.equal(res.matchupsOk, 3);
});
