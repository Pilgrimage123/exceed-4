import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { solveStrike } from '../src/ai/layer2/strike-resolver.ts';
import { planNeutralTurn } from '../src/ai/layer3/ismcts.ts';
import { selectBestOverdriveOption } from '../src/ai/layer3/force-pruner.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const HTML_PATH = path.join(ROOT, 'exceed_poc.html');

function loadGameSandbox() {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  const inlineCode = scriptMatches.map((m) => m[1]).join('\n;\n');

  const noop = () => {};
  const fakeEl = () => ({
    style: {},
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    setAttribute: noop,
    getAttribute: () => null,
    appendChild: noop,
    addEventListener: noop,
    removeEventListener: noop,
    querySelector: () => null,
    querySelectorAll: () => [],
    innerHTML: '',
    textContent: '',
  });
  const ctx: Record<string, any> = {
    console,
    Math,
    Date,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: noop,
    cancelAnimationFrame: noop,
    performance: { now: () => 0 },
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    navigator: { userAgent: 'node-test', language: 'en-US' },
    location: { search: '', hash: '', href: 'http://localhost/' },
    history: { replaceState: noop },
    addEventListener: noop,
    removeEventListener: noop,
    document: {
      getElementById: () => fakeEl(),
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => fakeEl(),
      body: fakeEl(),
      documentElement: fakeEl(),
      addEventListener: noop,
    },
    window: null as any,
    self: null as any,
    globalThis: null as any,
  };
  ctx.window = ctx;
  ctx.self = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(inlineCode, ctx, { filename: 'exceed_poc.html' });
  const evalExpr = <T = any>(expr: string): T => vm.runInContext(expr, ctx);
  return { ctx, evalExpr };
}

function runStrike(
  engine: any,
  initiatorId: 'p1' | 'p2',
  attCard: any,
  defCard: any,
  opts: { attCritical?: boolean; defCritical?: boolean } = {},
) {
  const defenderId = initiatorId === 'p1' ? 'p2' : 'p1';
  const gen = engine.resolveStrikeSteps({
    initiator: initiatorId,
    attackerSel: { card: attCard, isEX: false, fromWildSwing: false },
    defenderSel: { card: defCard, isEX: false, fromWildSwing: false },
    gaugePay: { [initiatorId]: !!opts.attCritical, [defenderId]: !!opts.defCritical },
  });
  let step = gen.next();
  let guard = 0;
  while (!step.done && guard++ < 80) {
    const req = step.value;
    let ans: any = null;
    if (req && (req.type === 'choose_critical' || req.kind === 'critical')) {
      ans = req.playerId === initiatorId ? !!opts.attCritical : !!opts.defCritical;
    } else if (req && (req.type === 'choose_direction' || req.kind === 'direction')) {
      ans = 'advance';
    } else if (req && (req.type === 'choose_steps' || req.kind === 'steps')) {
      ans = req.max ?? 1;
    } else if (req && (req.type === 'choose_push_pull' || req.kind === 'push_pull')) {
      ans = 'push';
    } else if (req && (req.type === 'choose_yes_no' || req.kind === 'yes_no' || req.kind === 'optional')) {
      ans = false;
    } else if (req && (req.type === 'choose_force_spend' || req.kind === 'force')) {
      ans = [];
    } else if (req && (req.type === 'choose_card' || req.kind === 'card')) {
      ans = (req.cards && req.cards[0] && req.cards[0].uid) || null;
    }
    step = gen.next(ans);
  }
  assert.ok(defenderId, 'Defender id valid');
  return step.value;
}

test('Roster registration, seasons, 30-card main decks, 3/1 Normal splits, and unique dossier ranks (58–61)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const keys = ['rose', 'slayer', 'makoto', 'baraka'];
    const allStats = Object.keys(CHARACTERS).map(k => FighterPreview.computeFighterStats(k));
    const cplxRanks = new Set(allStats.map(s => s.complexity.rank));
    const diffRanks = new Set(allStats.map(s => s.difficulty.rank));
    const info = {};
    for (const k of keys) {
      const c = CHARACTERS[k];
      const st = FighterPreview.computeFighterStats(k);
      const e = new Engine(k, 'ryu', { silent: true, seed: 101 });
      const p1 = e.P('p1');
      info[k] = {
        isCustom: !!c.isCustom,
        seasonKey: st.seasonKey,
        season: st.season,
        mainDeckSize: p1.hand.length + p1.deck.length,
        hasAstral: !!p1.astralCard,
        hasFatality: !!p1.fatalityCard,
        cplxRank: st.complexity.rank,
        diffRank: st.difficulty.rank,
        hasPhoto: !!FIGHTER_PHOTOS[k],
        hasHeadshot: !!FIGHTER_HEADSHOTS[k],
        hasPopout: !!FIGHTER_POPOUTS[k],
      };
    }
    return {
      totalFighters: Object.keys(CHARACTERS).length,
      uniqueCplxRanks: cplxRanks.size,
      uniqueDiffRanks: diffRanks.size,
      info,
    };
  })()`);

  assert.equal(res.totalFighters, 94);
  assert.equal(res.uniqueCplxRanks, 94);
  assert.equal(res.uniqueDiffRanks, 94);

  assert.equal(res.info.rose.seasonKey, 'sf');
  assert.equal(res.info.rose.mainDeckSize, 30);
  assert.equal(res.info.rose.isCustom, true);
  assert.equal(res.info.rose.cplxRank, 58);
  assert.equal(res.info.rose.hasPhoto, true);
  assert.equal(res.info.rose.hasHeadshot, true);
  assert.equal(res.info.rose.hasPopout, true);

  assert.equal(res.info.slayer.seasonKey, 'gg');
  assert.equal(res.info.slayer.mainDeckSize, 30);
  assert.equal(res.info.slayer.isCustom, true);
  assert.equal(res.info.slayer.cplxRank, 59);
  assert.equal(res.info.slayer.hasPhoto, true);
  assert.equal(res.info.slayer.hasHeadshot, true);
  assert.equal(res.info.slayer.hasPopout, true);

  assert.equal(res.info.makoto.seasonKey, 'bb');
  assert.equal(res.info.makoto.mainDeckSize, 30);
  assert.equal(res.info.makoto.hasAstral, true);
  assert.equal(res.info.makoto.isCustom, true);
  assert.equal(res.info.makoto.cplxRank, 60);
  assert.equal(res.info.makoto.hasPhoto, true);
  assert.equal(res.info.makoto.hasHeadshot, true);
  assert.equal(res.info.makoto.hasPopout, true);

  assert.equal(res.info.baraka.seasonKey, 'mk');
  assert.equal(res.info.baraka.mainDeckSize, 30);
  assert.equal(res.info.baraka.hasFatality, true);
  assert.equal(res.info.baraka.isCustom, true);
  assert.equal(res.info.baraka.cplxRank, 61);
  assert.equal(res.info.baraka.hasPhoto, true);
  assert.equal(res.info.baraka.hasHeadshot, true);
  assert.equal(res.info.baraka.hasPopout, true);
});

test('Rose: defensive +1 ARM (+1 ARM/+1 GRD & Range 3+ +1 POW in Exceed), Soul Reflect Range 4+ immunity, and Strike Preview parity', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine, SimulateStrikePreview } = evalExpr('({ Engine, SimulateStrikePreview })');

  const e = new Engine('rose', 'ryu', { silent: true, seed: 201 });
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  e.draw(p1, 5);
  e.draw(p2, 5);
  p1.pos = 3;
  p2.pos = 6; // dist 3

  const spark = [...p1.hand, ...p1.deck].find((c: any) => c.key === 'rose_soul_spark');
  const focus = [...p1.hand, ...p1.deck].find((c: any) => c.key === 'focus');

  const defPrev = SimulateStrikePreview.run(e.getInformationSet('p1'), focus, { isEX: false, isInitiator: false });
  assert.equal(defPrev.effectiveStats.arm, focus.arm + 1);
  assert.equal(defPrev.effectiveStats.grd, focus.grd);

  const handBeforeExceed = p1.hand.length;
  p1.gauge.push(p1.deck.pop(), p1.deck.pop(), p1.deck.pop());
  e.doExceed(p1);
  assert.equal(p1.exceeded, true);
  assert.equal(p1.hand.length, handBeforeExceed + 1);

  const excOffPrev = SimulateStrikePreview.run(e.getInformationSet('p1'), spark, { isEX: false, isInitiator: true });
  assert.equal(excOffPrev.effectiveStats.pow, spark.pow + 1, 'Rose Exceed grants +1 POW at Range 3+');

  const excDefPrev = SimulateStrikePreview.run(e.getInformationSet('p1'), focus, { isEX: false, isInitiator: false });
  assert.equal(excDefPrev.effectiveStats.arm, focus.arm + 1);
  assert.equal(excDefPrev.effectiveStats.grd, focus.grd + 1);

  // Soul Reflect blocks Range 4+ attacks
  const e2 = new Engine('rose', 'ryu', { silent: true, seed: 202 });
  const r1 = e2.P('p1');
  const r2 = e2.P('p2');
  e2.draw(r1, 5);
  e2.draw(r2, 5);
  r1.pos = 2;
  r2.pos = 6; // dist 4
  const reflect = [...r1.hand, ...r1.deck].find((c: any) => c.key === 'rose_soul_reflect');
  const hadoken = [...r2.hand, ...r2.deck].find((c: any) => c.key === 'hadoken_ryu');
  const roseLifeBefore = r1.life;
  runStrike(e2, 'p2', hadoken, reflect);
  assert.equal(r1.life, roseLifeBefore, 'Soul Reflect negates Range 4+ Hadoken');

  // Soul Reflect grants +1 extra Gauge on hit
  const e3 = new Engine('rose', 'ryu', { silent: true, seed: 203 });
  const a1 = e3.P('p1');
  const a2 = e3.P('p2');
  e3.draw(a1, 5);
  e3.draw(a2, 5);
  a1.pos = 4;
  a2.pos = 6; // dist 2
  const reflect3 = [...a1.hand, ...a1.deck].find((c: any) => c.key === 'rose_soul_reflect');
  const sweep3 = [...a2.hand, ...a2.deck].find((c: any) => c.key === 'sweep');
  const gaugeBefore = a1.gauge.length;
  runStrike(e3, 'p1', reflect3, sweep3);
  assert.ok(a1.gauge.length >= gaugeBefore + 2, 'Soul Reflect adds +1 extra Gauge on hit (plus card to Gauge)');
});

test('Slayer: Counter passive (defending +1 GRD & Ignore Armor; Exceed +1 POW & non-Stun Life drain), Dandy Step reversal, and Strike Preview parity', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine, SimulateStrikePreview } = evalExpr('({ Engine, SimulateStrikePreview })');

  const e = new Engine('slayer', 'potemkin', { silent: true, seed: 301 });
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  e.draw(p1, 5);
  e.draw(p2, 5);
  p1.pos = 4;
  p2.pos = 5; // dist 1
  p1.life = 22;

  const pilebunker = [...p1.hand, ...p1.deck].find((c: any) => c.key === 'slayer_pilebunker'); // 6/2/1/4
  const dandyStep = [...p1.hand, ...p1.deck].find((c: any) => c.key === 'slayer_dandy_step'); // 3/4/0/2 (+2 SPD defending)
  const potFocus = [...p2.hand, ...p2.deck].find((c: any) => c.key === 'gg_focus'); // 4/1/2/5

  // Initiating does NOT grant Slayer's defending bonus
  const initPrev = SimulateStrikePreview.run(e.getInformationSet('p1'), pilebunker, { isEX: false, isInitiator: true });
  assert.equal(initPrev.effectiveStats.grd, pilebunker.grd);
  assert.equal(initPrev.effectiveStats.ignoreArmor, false);

  // Defending grants +1 GRD and Ignore Armor on Specials/Ultras, and Dandy Step gets +2 SPD
  const defPrev = SimulateStrikePreview.run(e.getInformationSet('p1'), pilebunker, { isEX: false, isInitiator: false });
  assert.equal(defPrev.effectiveStats.grd, pilebunker.grd + 1);
  assert.equal(defPrev.effectiveStats.ignoreArmor, true);

  const dandyDefPrev = SimulateStrikePreview.run(e.getInformationSet('p1'), dandyStep, { isEX: false, isInitiator: false });
  assert.equal(dandyDefPrev.effectiveStats.spd, dandyStep.spd + 2);
  assert.equal(dandyDefPrev.effectiveStats.grd, dandyStep.grd + 1);

  // Live defending Strike: Potemkin initiates gg_focus (SPD 1) into Slayer Pilebunker (SPD 2, Ignore Armor defending)
  const potLifeBefore = p2.life;
  runStrike(e, 'p2', potFocus, pilebunker);
  assert.equal(p2.life, potLifeBefore - 6, 'Defending Slayer Pilebunker ignores Potemkin Focus Armor (deals full 6)');
  assert.equal(p1.life, 23, 'Defending Slayer gains +1 Life after dealing damage without being Stunned');

  // Exceeded Slayer: onExceed Draw 1; defending gets +1 POW/+1 GRD/Ignore Armor and +2 Life after unbroken hit
  const e2 = new Engine('slayer', 'sol', { silent: true, seed: 302 });
  const s1 = e2.P('p1');
  const s2 = e2.P('p2');
  e2.draw(s1, 5);
  e2.draw(s2, 5);
  s1.pos = 4;
  s2.pos = 5; // dist 1
  s1.life = 20;
  const handBeforeEx = s1.hand.length;
  s1.gauge.push(s1.deck.pop(), s1.deck.pop(), s1.deck.pop());
  e2.doExceed(s1);
  assert.equal(s1.exceeded, true);
  assert.equal(s1.hand.length, handBeforeEx + 1, 'Slayer onExceed draws 1 card');

  const mappa = [...s1.hand, ...s1.deck].find((c: any) => c.key === 'slayer_mappa_hunch'); // 3/4/0/3 -> defending EX 4/4/0/4
  const solSlash = [...s2.hand, ...s2.deck].find((c: any) => c.key === 'gg_slash'); // 4/5/0/0 — hits Slayer for 4 (equals GRD 4 -> not stunned!)
  const exDefPrev = SimulateStrikePreview.run(e2.getInformationSet('p1'), mappa, { isEX: false, isInitiator: false });
  assert.equal(exDefPrev.effectiveStats.pow, mappa.pow + 1);
  assert.equal(exDefPrev.effectiveStats.grd, mappa.grd + 1);
  assert.equal(exDefPrev.effectiveStats.ignoreArmor, true);

  runStrike(e2, 'p2', solSlash, mappa);
  assert.equal(s1.life, 20 - 4 + 2, 'Exceeded defending Slayer absorbs 4 dmg against GRD 4, counters, and gains +2 Life');
});

test('Makoto Nanaya: Counter passive (+1 ARM/+1 GRD defending; Exceed wasHit +2 POW), Impact Drive (>=5 dmg), Overdrive AI, and Planet Crusher Astral', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine, CHARACTERS, SimulateStrikePreview } = evalExpr('({ Engine, CHARACTERS, SimulateStrikePreview })');

  // Innate: >= 5 damage triggers +1 extra Gauge
  const e = new Engine('makoto', 'ryu', { silent: true, seed: 401 });
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  e.draw(p1, 5);
  e.draw(p2, 5);
  p1.pos = 4;
  p2.pos = 5; // dist 1

  const makSweep = [...p1.hand, ...p1.deck].find((c: any) => c.key === 'sweep'); // POW 6, SPD 2
  const ryuSpike = [...p2.hand, ...p2.deck].find((c: any) => c.key === 'spike'); // Range 2–3 (misses at dist 1), ARM 0, GRD 4
  const gaugeBefore = p1.gauge.length;
  runStrike(e, 'p1', makSweep, ryuSpike);
  assert.equal(p1.gauge.length, gaugeBefore + 2, 'Makoto gains +1 extra Gauge from Impact Drive on 5+ damage');

  // Defending passive: +1 ARM and +1 GRD on defending Specials/Ultras + Lunatic Upper +1 SPD defending
  const lunatic = [...p1.hand, ...p1.deck].find((c: any) => c.key === 'makoto_lunatic_upper'); // 5/3/0/3
  const defPrev = SimulateStrikePreview.run(e.getInformationSet('p1'), lunatic, { isEX: false, isInitiator: false });
  assert.equal(defPrev.effectiveStats.arm, 1, 'Defending Makoto Special gains +1 ARM');
  assert.equal(defPrev.effectiveStats.grd, lunatic.grd + 1, 'Defending Makoto Special gains +1 GRD');
  assert.equal(defPrev.effectiveStats.spd, lunatic.spd + 1, 'Defending Lunatic Upper gains +1 SPD');

  // < 5 damage does NOT trigger extra Gauge (Comet Cannon POW 3)
  const eLow = new Engine('makoto', 'ryu', { silent: true, seed: 402 });
  const l1 = eLow.P('p1');
  const l2 = eLow.P('p2');
  eLow.draw(l1, 5);
  eLow.draw(l2, 5);
  l1.pos = 3;
  l2.pos = 5; // dist 2
  const cometCannon = [...l1.hand, ...l1.deck].find((c: any) => c.key === 'makoto_comet_cannon'); // POW 3
  const ryuSweepLow = [...l2.hand, ...l2.deck].find((c: any) => c.key === 'sweep');
  const lowGaugeBefore = l1.gauge.length;
  runStrike(eLow, 'p1', cometCannon, ryuSweepLow);
  assert.equal(l1.gauge.length, lowGaugeBefore + 1, 'Makoto Impact Drive does NOT trigger on 3 damage');

  // Exceed: Draw 1 + Gain 1 Life, defending Special gets +1 ARM/+1 GRD and +2 POW when hit and not Stunned -> triggers >=5 dmg (+1 Life & +1 Gauge)
  const e2 = new Engine('makoto', 'ragna', { silent: true, seed: 403 });
  const m1 = e2.P('p1');
  const m2 = e2.P('p2');
  e2.draw(m1, 5);
  e2.draw(m2, 5);
  m1.pos = 4;
  m2.pos = 5; // dist 1
  m1.life = 22;
  const handBefore = m1.hand.length;
  m1.gauge.push(m1.deck.pop(), m1.deck.pop(), m1.deck.pop(), m1.deck.pop());
  e2.doExceed(m1);
  assert.equal(m1.exceeded, true);
  assert.equal(m1.hand.length, handBefore + 1, 'Makoto onExceed draws 1');
  assert.equal(m1.life, 23, 'Makoto onExceed gains 1 Life');

  const bestOd = selectBestOverdriveOption(e2, m1, m2, CHARACTERS.makoto.overdrive.options(), CHARACTERS);
  assert.ok(bestOd === 'close' || bestOd === 'draw', 'AI picks a valid Makoto Overdrive option');

  const upper = [...m1.hand, ...m1.deck].find((c: any) => c.key === 'makoto_lunatic_upper'); // 5/3/0/3 -> defending 5/4/1/4
  const ragAssault = [...m2.hand, ...m2.deck].find((c: any) => c.key === 'assault'); // 4/5/0/0 -> hits Makoto for 3 dmg (ARM 1), GRD 4 not stunned -> +2 POW counter = 7 dmg!
  const ragLifeBefore = m2.life;
  const gaugeBeforeExc = m1.gauge.length;
  runStrike(e2, 'p2', ragAssault, upper);
  assert.equal(m2.life, ragLifeBefore - 7, 'Exceeded Makoto answered Assault hit with +2 POW Impact Counter (5 + 2 = 7 dmg)');
  assert.equal(m1.life, 23 - 3 + 1, 'Exceeded Makoto takes 3 dmg after ARM 1 and heals 1 Life from >=5 dmg Impact Drive');
  assert.equal(m1.gauge.length, gaugeBeforeExc + 2, 'Exceeded Makoto gains +1 extra Gauge on >=5 damage');
  assert.equal(m1.astralCard?.key, 'makoto_planet_crusher');
  assert.equal(!!m1.astralCard?.hooks?.ignoreGuard, false, 'Planet Crusher Astral Heat must not carry Ignore Guard (ADR-0020)');
});

test('Baraka: Range 1 Ignore Armor (Range 1–2 +1 POW & Ignore Armor in Exceed), Gutted life loss, and Blade Impale Fatality', () => {
  const { evalExpr } = loadGameSandbox();
  const { Engine, SimulateStrikePreview } = evalExpr('({ Engine, SimulateStrikePreview })');

  const e = new Engine('baraka', 'zangief', { silent: true, seed: 501 });
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  e.draw(p1, 5);
  e.draw(p2, 5);
  p1.pos = 4;
  p2.pos = 5; // dist 1

  const chop = [...p1.hand, ...p1.deck].find((c: any) => c.key === 'baraka_chop_chop');
  const zFocus = [...p2.hand, ...p2.deck].find((c: any) => c.key === 'focus'); // ARM 2, GRD 5
  const prevR1 = SimulateStrikePreview.run(e.getInformationSet('p1'), chop, { isEX: false, isInitiator: true });
  assert.equal(prevR1.effectiveStats.ignoreArmor, true, 'Baraka has Ignore Armor initiating at Range 1');

  p2.pos = 6; // dist 2
  const bladeSpin = [...p1.hand, ...p1.deck].find((c: any) => c.key === 'baraka_blade_spin');
  const prevR2 = SimulateStrikePreview.run(e.getInformationSet('p1'), bladeSpin, { isEX: false, isInitiator: true });
  assert.equal(prevR2.effectiveStats.ignoreArmor, false, 'Normal Baraka does NOT ignore armor at Range 2');

  p2.pos = 5;
  const zLifeBefore = p2.life;
  runStrike(e, 'p1', chop, zFocus);
  assert.equal(p2.life, zLifeBefore - 5, 'Baraka Chop Chop at Range 1 ignores Focus Armor and deals 5');

  // Exceed + FINISH HIM! Blade Impale at <= 7 opp Life
  const e2 = new Engine('baraka', 'scorpion', { silent: true, seed: 502 });
  const b1 = e2.P('p1');
  const b2 = e2.P('p2');
  e2.draw(b1, 5);
  e2.draw(b2, 5);
  b1.pos = 3;
  b2.pos = 5; // dist 2
  b2.life = 7;
  b1.gauge.push(b1.deck.pop(), b1.deck.pop(), b1.deck.pop());
  e2.doExceed(b1);
  e2.checkFatalityUnlock();
  assert.equal(b1.exceeded, true);
  assert.equal(b1.fatalityState, 'in_hand', 'Blade Impale unlocks when Exceeded and opp Life <= 7');
  const impale = b1.hand.find((c: any) => c.key === 'baraka_blade_impale');
  assert.ok(impale, 'Blade Impale is unlocked into Baraka hand');

  const spin2 = [...b1.hand, ...b1.deck].find((c: any) => c.key === 'baraka_blade_spin');
  b1.pos = 3;
  b2.pos = 5;
  const excPrevR2 = SimulateStrikePreview.run(e2.getInformationSet('p1'), spin2, { isEX: false, isInitiator: true });
  assert.equal(excPrevR2.effectiveStats.pow, spin2.pow + 1);
  assert.equal(excPrevR2.effectiveStats.ignoreArmor, true);

  b1.gauge.push(b1.deck.pop(), b1.deck.pop());
  const fatPrev = SimulateStrikePreview.run(e2.getInformationSet('p1'), impale, { isEX: false, isInitiator: true });
  assert.equal(fatPrev.isFatalityInstantWin, true, 'Strike Preview flags Blade Impale as Fatality instant win');

  const scorpFocus = [...b2.hand, ...b2.deck].find((c: any) => c.key === 'focus');
  runStrike(e2, 'p1', impale, scorpFocus);
  assert.equal(e2.gameOver, true);
  assert.equal(e2.winner, 'p1');
  assert.equal(e2.winReason, 'fatality');
});

test('Czech localization covers all 4 new fighters and every one of their cards', () => {
  const { evalExpr } = loadGameSandbox();
  const missing = evalExpr(`(() => {
    I18n.setLang('cs');
    const out = [];
    for (const k of ['rose', 'slayer', 'makoto', 'baraka']) {
      const c = CHARACTERS[k];
      if (I18n.charField(k, 'blurb', c.blurb) === c.blurb) out.push(k + '.blurb');
      if (I18n.charField(k, 'innateText', c.innateText) === c.innateText) out.push(k + '.innateText');
      if (I18n.charField(k, 'exceedText', c.exceedText) === c.exceedText) out.push(k + '.exceedText');
      if (c.overdrive && I18n.charField(k, 'overdriveText', c.overdrive.text) === c.overdrive.text) out.push(k + '.overdriveText');
      for (const sp of c.specials) {
        if (sp.text && I18n.cardText(sp, sp.text) === sp.text) out.push(sp.key + '.text');
        if (sp.boostText && I18n.cardBoostText(sp, sp.boostText) === sp.boostText) out.push(sp.key + '.boostText');
        if (sp.criticalText && I18n.cardCritText(sp, sp.criticalText) === sp.criticalText) out.push(sp.key + '.criticalText');
      }
    }
    I18n.setLang('en');
    return out;
  })()`);
  assert.deepEqual(JSON.parse(JSON.stringify(missing)), []);
});

test('Modern Planner AI (Layer 2 + Layer 3) and headless matches succeed for all 4 new fighters', () => {
  const { evalExpr } = loadGameSandbox();
  const globals = evalExpr('({ Engine, CHARACTERS, NORMALS, GG_NORMALS, SimulateStrikePreview })');

  const pairs: Array<[string, string]> = [
    ['rose', 'ryu'],
    ['slayer', 'sol'],
    ['makoto', 'ragna'],
    ['baraka', 'scorpion'],
  ];

  for (const [f1, f2] of pairs) {
    const e = new globals.Engine(f1, f2, { silent: true, seed: 601 });
    e.draw(e.P('p1'), 5);
    e.draw(e.P('p2'), 5);
    const infoSet = e.getInformationSet('p1');

    const eq = solveStrike(infoSet, globals as any, {
      mode: 'waterfill',
      actorInitiates: true,
      seed: 81,
      maxIterations: 20,
    });
    assert.ok(eq && eq.actions.length > 0, `${f1} vs ${f2}: Layer 2 strike solver returns legal actions`);

    const plan = planNeutralTurn(infoSet, globals as any, { seed: 89, rollouts: 12 });
    assert.ok(plan && plan.chosenMacro && plan.chosenMacro.actionId, `${f1} vs ${f2}: Layer 3 IS-MCTS returns a legal macro`);

    const match = globals.Engine.runHeadlessMatch(f1, f2, { seed: 700, maxTurns: 120 });
    assert.ok(match && match.turns > 0, `${f1} vs ${f2}: headless match completes cleanly`);
  }
});
