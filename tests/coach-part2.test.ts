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

test('Part 2: Coach advice is strictly fair (never inspects opp.hand)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    readA: string;
    readB: string;
    turnA: string;
    turnB: string;
    strikeA: string;
    strikeB: string;
  }>(`(() => {
    const e = new Engine('ryu', 'ken');
    const ryu = e.P('p1'), ken = e.P('p2');
    ryu.pos = 2; ken.pos = 5;
    ryu.hand = ryu.deck.splice(0, 5);
    ken.hand = ken.deck.splice(0, 4);
    const kenPub = publicInfoOf(ken, e);
    const mb = e.activeBoostMods(ryu);

    const readA = JSON.stringify(computeBoardTacticalRead({ mePublicFull: ryu, oppPublic: kenPub, dist: 3, myBoostMods: mb }));
    const turnA = JSON.stringify(adviseClassicTurn({ mePublicFull: ryu, oppPublic: kenPub, canExceed: false, myBoostMods: mb, rng: () => 0.42 }));
    const strikeA = JSON.stringify(adviseClassicStrike({ meFull: ryu, oppPublic: kenPub, isDefense: false, myBoostMods: mb, buildExCardFn: (a, b) => e.buildExCard(a, b), rng: () => 0.42 }));

    // Replace Ken's entire private hand while keeping publicInfoOf identical
    ken.deck.push(...ken.hand);
    ken.hand = ken.deck.splice(0, kenPub.handCount);
    const kenPub2 = publicInfoOf(ken, e);

    const readB = JSON.stringify(computeBoardTacticalRead({ mePublicFull: ryu, oppPublic: kenPub2, dist: 3, myBoostMods: mb }));
    const turnB = JSON.stringify(adviseClassicTurn({ mePublicFull: ryu, oppPublic: kenPub2, canExceed: false, myBoostMods: mb, rng: () => 0.42 }));
    const strikeB = JSON.stringify(adviseClassicStrike({ meFull: ryu, oppPublic: kenPub2, isDefense: false, myBoostMods: mb, buildExCardFn: (a, b) => e.buildExCard(a, b), rng: () => 0.42 }));

    return { readA, readB, turnA, turnB, strikeA, strikeB };
  })()`);

  assert.equal(res.readA, res.readB);
  assert.equal(res.turnA, res.turnB);
  assert.equal(res.strikeA, res.strikeB);
});

test('Part 2: Board Tactical Read identifies Sequencing chains, Danger Levels, Zoner lens, and Liberated zones', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    seqChains: string[];
    zonerLabel: string;
    hasZonerCue: boolean;
    lowDanger: string;
    criticalDanger: string;
    liberatedNames: string[];
  }>(`(() => {
    const e = new Engine('ryu', 'axl');
    const ryu = e.P('p1'), axl = e.P('p2');
    ryu.pos = 1; axl.pos = 5; // dist 4
    ryu.deck.push(...ryu.hand);
    const pull = (p, k) => {
      const idx = p.deck.findIndex(c => c.key === k);
      return idx >= 0 ? p.deck.splice(idx, 1)[0] : null;
    };
    ryu.hand = [pull(ryu, 'dive'), pull(ryu, 'grasp'), pull(ryu, 'assault')].filter(Boolean);
    axl.hand = axl.deck.splice(0, 4);

    // Exhaust both copies of gg_sweep from Axl into discard so liberatedZones spots it
    for (const src of [axl.hand, axl.deck]) {
      for (let i = src.length - 1; i >= 0; i--) {
        if (src[i].key === 'gg_sweep') axl.discard.push(src.splice(i, 1)[0]);
      }
    }

    const mb = boostModsFromKeys([]);
    const read = computeBoardTacticalRead({ mePublicFull: ryu, oppPublic: publicInfoOf(axl, e), dist: 4, myBoostMods: mb });

    // Contrast Low vs Critical danger
    const e2 = new Engine('ryu', 'ken');
    const p1 = e2.P('p1'), p2 = e2.P('p2');
    p1.pos = 0; p2.pos = 8; // dist 8 -> Low danger
    p1.hand = p1.deck.splice(0, 4);
    p2.hand = p2.deck.splice(0, 2);
    const lowRead = computeBoardTacticalRead({ mePublicFull: p1, oppPublic: publicInfoOf(p2, e2), dist: 8, myBoostMods: mb });

    p1.life = 6; p1.pos = 3; p2.pos = 4; // dist 1, low HP + 3G + big hand
    p2.hand = p2.deck.splice(0, 6);
    p2.gauge = p2.deck.splice(0, 4);
    const critRead = computeBoardTacticalRead({ mePublicFull: p1, oppPublic: publicInfoOf(p2, e2), dist: 1, myBoostMods: mb });

    return {
      seqChains: read.sequencingChains,
      zonerLabel: read.matchupLabel,
      hasZonerCue: read.cues.some(c => /Zoner Spacing/i.test(c)),
      lowDanger: lowRead.dangerLevel,
      criticalDanger: critRead.dangerLevel,
      liberatedNames: read.liberatedZones.map(z => z.name),
    };
  })()`);

  assert.ok(res.seqChains.some(s => s.includes('Dive') && s.includes('Grasp')), `Expected Dive -> Grasp sequencing chain, got ${JSON.stringify(res.seqChains)}`);
  assert.equal(res.zonerLabel, 'vs Zoner / Teleporter');
  assert.equal(res.hasZonerCue, true);
  assert.equal(res.lowDanger, 'Low');
  assert.equal(res.criticalDanger, 'Critical');
  assert.ok(res.liberatedNames.length >= 1, 'Expected depleted card to register in liberatedZones');
});

test('Part 2: Strike Coach detects breakpoints, sole copy alerts, and Taking-an-L defensive Wild Swing', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    hasHeadline: boolean;
    hasWhy: boolean;
    breakpointsCount: number;
    soleAlert: string | null;
    defHeadline: string;
    defWhy: string;
  }>(`(() => {
    const e = new Engine('ryu', 'ken');
    const ryu = e.P('p1'), ken = e.P('p2');
    ryu.pos = 3; ken.pos = 4; // dist 1
    ryu.deck.push(...ryu.hand);
    // Keep only 1 copy of sweep + 1 block, put other sweep in discard -> sole live copy!
    const allCards = [...ryu.deck, ...ryu.discard];
    const sweep1 = allCards.find(c => c.key === 'sweep');
    ryu.hand = [sweep1];
    ryu.deck = allCards.filter(c => c.uid !== sweep1.uid && c.key !== 'sweep');
    ryu.discard = allCards.filter(c => c.uid !== sweep1.uid && c.key === 'sweep');

    const atkAdvice = adviseClassicStrike({
      meFull: ryu,
      oppPublic: publicInfoOf(ken, e),
      isDefense: false,
      myBoostMods: boostModsFromKeys(['grasp']), // +2 POW => Sweep hits 8 POW (breaks Sweep/Focus)
      buildExCardFn: (a, b) => e.buildExCard(a, b),
      rng: () => 0.5,
    });

    // Defense Take-an-L check: low-value card facing stacked opponent boosts
    const e2 = new Engine('ryu', 'sol');
    const defP = e2.P('p1'), sol = e2.P('p2');
    defP.pos = 3; sol.pos = 4;
    defP.deck.push(...defP.hand); defP.hand = [];
    sol.deck.push(...sol.hand); sol.hand = [];
    const grasp2 = sol.deck.find(c => c.key === 'gg_grasp');
    const sweep2 = sol.deck.find(c => c.key === 'gg_sweep');
    const spike2 = sol.deck.find(c => c.key === 'gg_spike');
    sol.deck = sol.deck.filter(c => c !== grasp2 && c !== sweep2 && c !== spike2);
    sol.hand = sol.deck.splice(0, 6);
    const diveIdx = defP.deck.findIndex(c => c.key === 'dive');
    defP.hand = diveIdx >= 0 ? [defP.deck.splice(diveIdx, 1)[0]] : defP.deck.splice(0, 1);
    if (grasp2) sol.boostsInPlay.push({ card: grasp2, ownerId: 'p2' });
    if (sweep2) sol.boostsInPlay.push({ card: sweep2, ownerId: 'p2' });
    if (spike2) sol.boostsInPlay.push({ card: spike2, ownerId: 'p2' });
    const defAdvice = adviseClassicStrike({
      meFull: defP,
      oppPublic: publicInfoOf(sol, e2),
      isDefense: true,
      myBoostMods: boostModsFromKeys([]),
      buildExCardFn: (a, b) => e2.buildExCard(a, b),
      rng: () => 0.5,
    });

    return {
      hasHeadline: typeof atkAdvice.headline === 'string' && atkAdvice.headline.length > 0,
      hasWhy: typeof atkAdvice.why === 'string' && atkAdvice.why.length > 0,
      breakpointsCount: atkAdvice.breakpoints.length,
      soleAlert: atkAdvice.soleCopyAlert,
      defHeadline: defAdvice.headline,
      defWhy: defAdvice.why,
    };
  })()`);

  assert.equal(res.hasHeadline, true);
  assert.equal(res.hasWhy, true);
  assert.ok(res.breakpointsCount >= 1, 'Expected Power/Guard breakpoints on boosted Sweep');
  assert.ok(res.soleAlert && res.soleAlert.includes('last live copy'), `Expected sole copy alert, got ${res.soleAlert}`);
  assert.equal(res.defHeadline.includes('Wild Swing'), true);
  assert.ok(/Take an L|Wild Swing/i.test(res.defWhy));
});

test('Part 2: GameController & Coach tab render structured advice, live Tactical Read, Auto-Coach, and zero undefined/NaN', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    idleCoachHtml: string;
    afterMoveCoachHtml: string;
    afterAutoToggle: boolean;
    hasUnreadAfterBg: boolean;
    hasAlternatives: boolean;
    hasBadStrings: boolean;
  }>(`(() => {
    G = new GameController('ryu', 'axl', 'champion');
    G.confirmMulligan();
    G.toggleRightRail();
    G.setRightRailTab('coach');
    const idleCoachHtml = document.getElementById('app').innerHTML;

    G.suggestMove();
    const afterMoveCoachHtml = document.getElementById('app').innerHTML;
    const hasAlternatives = !!(G.trainerReport && G.trainerReport.coach && Array.isArray(G.trainerReport.coach.alternatives) && G.trainerReport.coach.alternatives.length >= 2);

    // Test Auto-Coach toggle and background refresh on switching tabs
    G.setRightRailTab('log');
    G.toggleAutoCoach();
    const afterAutoToggle = G.autoCoach === true;
    const hasUnreadAfterBg = G.coachUnreadDot === true;

    const combined = idleCoachHtml + '\\n' + afterMoveCoachHtml;
    const hasBadStrings = combined.includes('undefined') || combined.includes('NaN');
    return { idleCoachHtml, afterMoveCoachHtml, afterAutoToggle, hasUnreadAfterBg, hasAlternatives, hasBadStrings };
  })()`);

  assert.ok(res.idleCoachHtml.includes('Tactical Read'), 'Coach tab should render live Tactical Read before Suggest click');
  assert.ok(res.idleCoachHtml.includes('Opp EX:'), 'Coach tab should display exact Opp EX metric');
  assert.ok(res.idleCoachHtml.includes('Danger:'), 'Coach tab should display Danger label');
  assert.ok(res.afterMoveCoachHtml.includes('coach-advice-card'), 'Suggest Move should render structured coach-advice-card');
  assert.equal(res.hasAlternatives, true, 'Suggest Move should include ranked alternative lines');
  assert.equal(res.afterAutoToggle, true);
  assert.equal(res.hasUnreadAfterBg, true);
  assert.equal(res.hasBadStrings, false, 'Rendered Coach HTML must never contain undefined or NaN');
});

test('Part 2+: Coach is strictly deterministic, matches #1 alternative, and chains exact card plays', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    turnStable: boolean;
    strikeStable: boolean;
    mulliganStable: boolean;
    bestAltMatchesHeadline: boolean;
    bestAltDeltaZero: boolean;
    strikeHasMath: boolean;
    turnHasExactPlay: boolean;
    turnReasonsCount: number;
    strikeReasonsCount: number;
    forcedWsIsWs: boolean;
    forcedKeyHonored: boolean;
  }>(`(() => {
    const e = new Engine('ryu', 'ken');
    const ryu = e.P('p1'), ken = e.P('p2');
    ryu.pos = 3; ken.pos = 4; // dist 1
    ryu.deck.push(...ryu.hand);
    const pull = (p, k) => {
      const idx = p.deck.findIndex(c => c.key === k);
      return idx >= 0 ? p.deck.splice(idx, 1)[0] : null;
    };
    ryu.hand = [pull(ryu, 'sweep'), pull(ryu, 'grasp'), pull(ryu, 'cross'), pull(ryu, 'focus'), pull(ryu, 'block')].filter(Boolean);
    ken.hand = ken.deck.splice(0, 5);
    const kenPub = publicInfoOf(ken, e);
    const mb = e.activeBoostMods(ryu);
    const buildEx = (a, b) => e.buildExCard(a, b);

    // Determinism without passing explicit rng
    const t1 = adviseClassicTurn({ mePublicFull: ryu, oppPublic: kenPub, canExceed: false, myBoostMods: mb, turnNumber: 2, engine: e, buildExCardFn: buildEx });
    const t2 = adviseClassicTurn({ mePublicFull: ryu, oppPublic: kenPub, canExceed: false, myBoostMods: mb, turnNumber: 2, engine: e, buildExCardFn: buildEx });
    const s1 = adviseClassicStrike({ meFull: ryu, oppPublic: kenPub, isDefense: false, myBoostMods: mb, buildExCardFn: buildEx, turnNumber: 2 });
    const s2 = adviseClassicStrike({ meFull: ryu, oppPublic: kenPub, isDefense: false, myBoostMods: mb, buildExCardFn: buildEx, turnNumber: 2 });
    const m1 = adviseCurrentDecision({ mode: 'mulligan_select', meFull: ryu, oppPublic: kenPub, engine: e, turnNumber: 0 });
    const m2 = adviseCurrentDecision({ mode: 'mulligan_select', meFull: ryu, oppPublic: kenPub, engine: e, turnNumber: 0 });

    const bestAlt = s1.alternatives && s1.alternatives[0];
    const bestAltMatchesHeadline = !!(bestAlt && bestAlt.isBest === true && (
      s1.headline.includes(bestAlt.label) || bestAlt.label.includes(s1.headline.replace(/^Set /, '').replace(/ \\(Face-Up\\)$/, ''))
    ));
    const bestAltDeltaZero = !!(bestAlt && bestAlt.delta === 0);

    // Defense constraints: forcedWildSwingOnly and forcedKey
    const fws = adviseClassicStrike({ meFull: ryu, oppPublic: kenPub, isDefense: true, myBoostMods: mb, buildExCardFn: buildEx, turnNumber: 2, forcedWildSwingOnly: true });
    const fkey = adviseClassicStrike({ meFull: ryu, oppPublic: kenPub, isDefense: true, myBoostMods: mb, buildExCardFn: buildEx, turnNumber: 2, forcedKey: 'focus' });

    return {
      turnStable: JSON.stringify(t1) === JSON.stringify(t2),
      strikeStable: JSON.stringify(s1) === JSON.stringify(s2),
      mulliganStable: JSON.stringify(m1) === JSON.stringify(m2),
      bestAltMatchesHeadline,
      bestAltDeltaZero,
      strikeHasMath: !!(s1.math && s1.math.expectedSummary && Array.isArray(s1.math.threatMatchups)),
      turnHasExactPlay: typeof t1.exactPlay === 'string' && t1.exactPlay.length > 0,
      turnReasonsCount: Array.isArray(t1.reasons) ? t1.reasons.length : 0,
      strikeReasonsCount: Array.isArray(s1.reasons) ? s1.reasons.length : 0,
      forcedWsIsWs: !!(fws.selection && fws.selection.type === 'wildswing' && /Wild Swing/i.test(fws.headline)),
      forcedKeyHonored: !!(fkey.selection && fkey.selection.type !== 'wildswing' && /Focus/i.test(fkey.headline)),
    };
  })()`);

  assert.equal(res.turnStable, true, 'adviseClassicTurn must be strictly deterministic');
  assert.equal(res.strikeStable, true, 'adviseClassicStrike must be strictly deterministic');
  assert.equal(res.mulliganStable, true, 'adviseCurrentDecision(mulligan_select) must be strictly deterministic');
  assert.equal(res.bestAltMatchesHeadline, true, 'Strike headline must match #1 Best alternative');
  assert.equal(res.bestAltDeltaZero, true, '#1 Best alternative must have delta === 0');
  assert.equal(res.strikeHasMath, true, 'Strike advice must include structured matchup math');
  assert.equal(res.turnHasExactPlay, true, 'Neutral turn advice must include an exactPlay line');
  assert.ok(res.turnReasonsCount >= 1, 'Neutral turn advice must include concise reasons');
  assert.ok(res.strikeReasonsCount >= 1, 'Strike advice must include concise reasons');
  assert.equal(res.forcedWsIsWs, true, 'forcedWildSwingOnly defense must recommend Wild Swing');
  assert.equal(res.forcedKeyHonored, true, 'forcedKey defense must restrict recommendation to the forced card');
});

test('Part 2+: Full-match Coach fairness, mode coverage, Matchup Math toggle, Auto-Coach sync, and zero card highlights', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    fairAllModes: boolean;
    modeHeadlines: Record<string, string>;
    collapsedHasDrawer: boolean;
    expandedHasDrawer: boolean;
    expandedHasMathToggle: boolean;
    autoRefreshedOnModeSwitch: boolean;
    hasBadStrings: boolean;
    hasHandHighlight: boolean;
    criticalBlindWhenHidden: boolean;
  }>(`(() => {
    const e = new Engine('ryu', 'ken');
    const ryu = e.P('p1'), ken = e.P('p2');
    ryu.pos = 2; ken.pos = 5;
    ryu.hand = ryu.deck.splice(0, 8);
    ryu.gauge = ryu.deck.splice(0, 2);
    ken.hand = ken.deck.splice(0, 4);
    const kenPubA = publicInfoOf(ken, e);

    const runModes = (oppPub) => ({
      mulligan: adviseCurrentDecision({ mode: 'mulligan_select', meFull: ryu, oppPublic: oppPub, engine: e, turnNumber: 0 }),
      moveForce: adviseCurrentDecision({ mode: 'move_force_select', meFull: ryu, oppPublic: oppPub, engine: e, sel: { dir: 'advance', spaces: 2, force: 2, chosen: [] }, turnNumber: 2 }),
      discard7: adviseCurrentDecision({ mode: 'discard_to_seven', meFull: ryu, oppPublic: oppPub, engine: e, turnNumber: 2 }),
      critical: adviseCurrentDecision({ mode: 'critical_choice', meFull: ryu, oppPublic: oppPub, engine: e, sel: { card: ryu.hand[0], hideCardName: true }, turnNumber: 2 }),
      blockForce: adviseCurrentDecision({ mode: 'mid_strike_choice', meFull: ryu, oppPublic: oppPub, engine: e, sel: { request: { type: 'block_force', maxForce: 2, armorPerForce: 2, incomingPow: 6, currentArm: 2, currentGrd: 2 } }, turnNumber: 2 }),
      graspMove: adviseCurrentDecision({ mode: 'mid_strike_choice', meFull: ryu, oppPublic: oppPub, engine: e, sel: { request: { type: 'grasp_move', maxAmount: 2 } }, turnNumber: 2 }),
    });

    const outA = runModes(kenPubA);
    // Swap Ken's private hand while preserving publicInfoOf
    ken.deck.push(...ken.hand);
    ken.hand = ken.deck.splice(0, kenPubA.handCount);
    const kenPubB = publicInfoOf(ken, e);
    const outB = runModes(kenPubB);
    const fairAllModes = JSON.stringify(outA) === JSON.stringify(outB);
    const criticalBlindWhenHidden = !outA.critical.headline.includes(ryu.hand[0].name) && !outA.critical.why.includes(ryu.hand[0].name);

    // Live controller test: mulligan -> awaiting_action -> strike_select, Matchup Math toggle, Auto-Coach sync
    G = new GameController('ryu', 'ken', 'champion');
    G.toggleRightRail();
    G.setRightRailTab('coach');
    G.askCoach();
    const mulliganHeadline = G.trainerReport && G.trainerReport.coach ? G.trainerReport.coach.headline : '';

    G.toggleAutoCoach(); // Auto ON
    G.confirmMulligan(); // transitions to awaiting_action -> render() -> syncAutoCoachIfNeeded()
    const autoTurnSig = G.trainerReport ? G.trainerReport.mode : '';
    const turnHeadline = G.trainerReport && G.trainerReport.coach ? G.trainerReport.coach.headline : '';

    G.startStrike(); // transitions to strike_select -> render() -> syncAutoCoachIfNeeded()
    const autoStrikeSig = G.trainerReport ? G.trainerReport.mode : '';
    const strikeHeadline = G.trainerReport && G.trainerReport.coach ? G.trainerReport.coach.headline : '';

    const collapsedHtml = document.getElementById('app').innerHTML;
    G.toggleCoachMath();
    const expandedHtml = document.getElementById('app').innerHTML;

    const combined = collapsedHtml + '\\n' + expandedHtml;
    const hasBadStrings = combined.includes('undefined') || combined.includes('NaN');
    const hasHandHighlight = /coach-highlight|coach-recommended-card|coach-badge-card/i.test(combined);

    return {
      fairAllModes,
      modeHeadlines: {
        mulligan: mulliganHeadline,
        turn: turnHeadline,
        strike: strikeHeadline,
        moveForce: outA.moveForce.headline,
        discard7: outA.discard7.headline,
        critical: outA.critical.headline,
        blockForce: outA.blockForce.headline,
        graspMove: outA.graspMove.headline,
      },
      collapsedHasDrawer: collapsedHtml.includes('coach-math-drawer'),
      expandedHasDrawer: expandedHtml.includes('coach-math-drawer'),
      expandedHasMathToggle: expandedHtml.includes('coach-math-toggle'),
      autoRefreshedOnModeSwitch: autoTurnSig === 'awaiting_action' && autoStrikeSig === 'strike_select',
      hasBadStrings,
      hasHandHighlight,
      criticalBlindWhenHidden,
    };
  })()`);

  assert.equal(res.fairAllModes, true, 'All full-match Coach modes must be strictly fair (never inspect opp.hand)');
  assert.equal(res.criticalBlindWhenHidden, true, 'Blind Critical advice must never leak hidden Wild Swing card name');
  for (const [k, v] of Object.entries(res.modeHeadlines)) {
    assert.ok(typeof v === 'string' && v.length > 0, `Expected non-empty Coach headline for mode ${k}`);
  }
  assert.equal(res.collapsedHasDrawer, false, 'Matchup Math drawer should start collapsed by default');
  assert.equal(res.expandedHasMathToggle, true, 'Matchup Math toggle button should render');
  assert.equal(res.expandedHasDrawer, true, 'Clicking toggleCoachMath() should expand Matchup Math drawer');
  assert.equal(res.autoRefreshedOnModeSwitch, true, 'Auto-Coach must automatically refresh across mode transitions');
  assert.equal(res.hasBadStrings, false, 'Collapsed and expanded Coach HTML must never contain undefined or NaN');
  assert.equal(res.hasHandHighlight, false, 'Coach must remain panel-text-only with zero card highlights on screen');
});

test('Part 2+: Minimizable Choose your action panel and one-click Follow Coach & Execute', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    initiallyMinimized: boolean;
    hasMinBtnExpanded: boolean;
    afterToggleMinimized: boolean;
    minimizedHasClass: boolean;
    minimizedHasExpandBtn: boolean;
    minimizedKeepsTitle: boolean;
    afterReExpand: boolean;
    mulliganCanExec: boolean;
    mulliganHasExecBtn: boolean;
    mulliganMovedToTurn: boolean;
    turnCanExec: boolean;
    turnExecutedCleanly: boolean;
    strikeCanExec: boolean;
    strikeExecutedCleanly: boolean;
    defendCanExec: boolean;
    defendExecutedCleanly: boolean;
    moveForceCanExec: boolean;
    moveForceExecutedCleanly: boolean;
    discardCanExec: boolean;
    discardExecutedCleanly: boolean;
    hasBadStrings: boolean;
    hasHandHighlight: boolean;
  }>(`(() => {
    G = new GameController('ryu', 'ken', 'champion');
    G.confirmMulligan();
    G.toggleRightRail();
    G.setRightRailTab('coach');

    const initiallyMinimized = G.inspectorMinimized === true;
    const expandedHtml = document.getElementById('app').innerHTML;
    const hasMinBtnExpanded = expandedHtml.includes('G.toggleInspectorMinimized()') && expandedHtml.includes('Minimize');

    G.toggleInspectorMinimized();
    const afterToggleMinimized = G.inspectorMinimized === true;
    const minimizedHtml = document.getElementById('app').innerHTML;
    const minimizedHasClass = minimizedHtml.includes('universal-inspector minimized');
    const minimizedHasExpandBtn = minimizedHtml.includes('Expand');
    const minimizedKeepsTitle = minimizedHtml.includes('Choose your action');

    G.toggleInspectorMinimized();
    const afterReExpand = G.inspectorMinimized === false;

    // 1. Mulligan one-click execution
    const G1 = new GameController('ryu', 'ken', 'champion');
    G = G1;
    G.toggleRightRail();
    G.setRightRailTab('coach');
    G.askCoach();
    const mulliganCanExec = G.canExecuteCoachAdvice();
    const mulliganHtml = document.getElementById('app').innerHTML;
    const mulliganHasExecBtn = mulliganHtml.includes('coach-exec-btn') && mulliganHtml.includes('Follow Coach');
    G.executeCoachAdvice();
    const mulliganMovedToTurn = G.mode === 'awaiting_action';

    // 2. Neutral turn one-click execution
    G.askCoach();
    const turnCanExec = G.canExecuteCoachAdvice();
    const turnSnapshotBefore = JSON.stringify({
      mode: G.mode,
      turn: G.engine.turnNumber,
      hand: G.engine.P('p1').hand.map(c => c.uid),
      pos: G.engine.P('p1').pos,
      boosts: G.engine.P('p1').boostsInPlay.length,
    });
    let turnExecutedCleanly = false;
    try {
      G.executeCoachAdvice();
      const turnSnapshotAfter = JSON.stringify({
        mode: G.mode,
        turn: G.engine.turnNumber,
        hand: G.engine.P('p1').hand.map(c => c.uid),
        pos: G.engine.P('p1').pos,
        boosts: G.engine.P('p1').boostsInPlay.length,
      });
      turnExecutedCleanly = turnSnapshotBefore !== turnSnapshotAfter || G.mode !== 'awaiting_action';
    } catch (_) {
      turnExecutedCleanly = false;
    }

    // 3. Attack Strike one-click execution
    const G2 = new GameController('ryu', 'ken', 'champion');
    G = G2;
    G.confirmMulligan();
    G.engine.P('p1').pos = 3;
    G.engine.P('p2').pos = 4;
    G.startStrike();
    G.askCoach();
    const strikeCanExec = G.canExecuteCoachAdvice();
    let strikeExecutedCleanly = false;
    try {
      G.executeCoachAdvice();
      strikeExecutedCleanly = G.mode !== 'strike_select';
    } catch (_) {
      strikeExecutedCleanly = false;
    }

    // 4. Defense Strike one-click execution
    const G3 = new GameController('ryu', 'ken', 'champion');
    G = G3;
    G.confirmMulligan();
    G.engine.P('p1').pos = 3;
    G.engine.P('p2').pos = 4;
    const oppAtk = G.engine.P('p2').hand[0];
    G.pendingAiAttack = G.engine.resolveStrikeCardSelection(G.engine.P('p2'), { type: 'hand', uid: oppAtk.uid });
    G.mode = 'defend_select';
    G.sel = {};
    G.askCoach();
    const defendCanExec = G.canExecuteCoachAdvice();
    let defendExecutedCleanly = false;
    try {
      G.executeCoachAdvice();
      defendExecutedCleanly = G.mode !== 'defend_select';
    } catch (_) {
      defendExecutedCleanly = false;
    }

    // 5. Move Force payment one-click execution
    const G4 = new GameController('ryu', 'ken', 'champion');
    G = G4;
    G.confirmMulligan();
    G.engine.P('p1').pos = 1;
    G.engine.P('p2').pos = 6;
    G.mode = 'move_force_select';
    G.sel = { dir: 'advance', spaces: 2, force: 2, chosen: [] };
    G.askCoach();
    const moveForceCanExec = G.canExecuteCoachAdvice();
    let moveForceExecutedCleanly = false;
    try {
      G.executeCoachAdvice();
      moveForceExecutedCleanly = G.mode !== 'move_force_select' && G.engine.P('p1').pos === 3;
    } catch (_) {
      moveForceExecutedCleanly = false;
    }

    // 6. Discard to 7 one-click execution
    const G5 = new GameController('ryu', 'ken', 'champion');
    G = G5;
    G.confirmMulligan();
    const p1 = G.engine.P('p1');
    while (p1.hand.length < 9 && p1.deck.length > 0) p1.hand.push(p1.deck.pop());
    G.mode = 'discard_to_seven';
    G.sel = { chosen: [] };
    G.askCoach();
    const discardCanExec = G.canExecuteCoachAdvice();
    let discardExecutedCleanly = false;
    try {
      G.executeCoachAdvice();
      discardExecutedCleanly = G.mode !== 'discard_to_seven' && p1.hand.length <= 7;
    } catch (_) {
      discardExecutedCleanly = false;
    }

    const combined = expandedHtml + '\\n' + minimizedHtml + '\\n' + mulliganHtml;
    const hasBadStrings = combined.includes('undefined') || combined.includes('NaN');
    const hasHandHighlight = /coach-highlight|coach-recommended-card|coach-badge-card/i.test(combined);

    return {
      initiallyMinimized,
      hasMinBtnExpanded,
      afterToggleMinimized,
      minimizedHasClass,
      minimizedHasExpandBtn,
      minimizedKeepsTitle,
      afterReExpand,
      mulliganCanExec,
      mulliganHasExecBtn,
      mulliganMovedToTurn,
      turnCanExec,
      turnExecutedCleanly,
      strikeCanExec,
      strikeExecutedCleanly,
      defendCanExec,
      defendExecutedCleanly,
      moveForceCanExec,
      moveForceExecutedCleanly,
      discardCanExec,
      discardExecutedCleanly,
      hasBadStrings,
      hasHandHighlight,
    };
  })()`);

  assert.equal(res.initiallyMinimized, false, 'Inspector should start expanded by default');
  assert.equal(res.hasMinBtnExpanded, true, 'Expanded inspector should display Minimize button');
  assert.equal(res.afterToggleMinimized, true, 'toggleInspectorMinimized() should set inspectorMinimized to true');
  assert.equal(res.minimizedHasClass, true, 'Minimized inspector should include .minimized class');
  assert.equal(res.minimizedHasExpandBtn, true, 'Minimized inspector should display Expand button');
  assert.equal(res.minimizedKeepsTitle, true, 'Minimized inspector should keep the Choose your action title');
  assert.equal(res.afterReExpand, true, 'Second toggleInspectorMinimized() should expand inspector back');
  assert.equal(res.mulliganCanExec, true, 'Mulligan Coach advice should be executable');
  assert.equal(res.mulliganHasExecBtn, true, 'Coach panel should render Follow Coach & Execute button');
  assert.equal(res.mulliganMovedToTurn, true, 'Executing Mulligan advice should advance to awaiting_action');
  assert.equal(res.turnCanExec, true, 'Neutral turn Coach advice should be executable');
  assert.equal(res.turnExecutedCleanly, true, 'Executing neutral turn Coach advice should advance state cleanly');
  assert.equal(res.strikeCanExec, true, 'Attack strike Coach advice should be executable');
  assert.equal(res.strikeExecutedCleanly, true, 'Executing attack strike advice should leave strike_select cleanly');
  assert.equal(res.defendCanExec, true, 'Defense strike Coach advice should be executable');
  assert.equal(res.defendExecutedCleanly, true, 'Executing defense strike advice should leave defend_select cleanly');
  assert.equal(res.moveForceCanExec, true, 'Move Force payment Coach advice should be executable');
  assert.equal(res.moveForceExecutedCleanly, true, 'Executing Move Force advice should pay Force and advance position');
  assert.equal(res.discardCanExec, true, 'Discard-to-7 Coach advice should be executable');
  assert.equal(res.discardExecutedCleanly, true, 'Executing Discard-to-7 advice should trim hand to <= 7 cards');
  assert.equal(res.hasBadStrings, false, 'Rendered HTML must never contain undefined or NaN');
  assert.equal(res.hasHandHighlight, false, 'Coach must remain panel-text-only with zero card highlights on screen');
});

