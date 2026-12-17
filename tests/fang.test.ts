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
    elements,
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

  return { sandbox, dom, evalExpr };
}

test('F.A.N.G roster metadata, 34-card deck composition, ratings, and Czech locale', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    exists: boolean;
    isSF: boolean;
    isCustom: boolean;
    usesPoison: boolean;
    exceedCost: number;
    specialCount: number;
    ultraCount: number;
    totalDeckCards: number;
    zeroArmorSpecials: boolean;
    hasRatings: boolean;
    hasCzechChar: boolean;
    hasAllCzechCards: boolean;
  }>(`
    (() => {
      const ch = CHARACTERS.fang;
      const e = new Engine('fang', 'ryu', () => 0.5);
      const p1 = e.P('p1');
      const allCards = [...p1.hand, ...p1.deck];
      const specials = (ch.specials || []).filter(c => c.type === 'special');
      const ultras = (ch.specials || []).filter(c => c.type === 'ultra');
      const stats = FighterPreview.computeFighterStats('fang');
      const csChar = I18n.t('cs') && true;
      I18n.setLang('cs');
      const csBlurb = I18n.charField('fang', 'blurb', '');
      const allCsCards = (ch.specials || []).every(c => I18n.cardField(c, 'text', c.text) !== c.text);
      I18n.setLang('en');
      return {
        exists: !!ch,
        isSF: !!ch.isStreetFighter,
        isCustom: !!ch.isCustom,
        usesPoison: !!ch.usesPoison,
        exceedCost: ch.exceedCost,
        specialCount: specials.length,
        ultraCount: ultras.length,
        totalDeckCards: allCards.length,
        zeroArmorSpecials: specials.every(c => (c.arm || 0) === 0 || c.key === 'fang_senpukuga'),
        hasRatings: !!(stats && stats.complexity && stats.difficulty && stats.complexity.score === 4.0 && stats.difficulty.score === 4.0),
        hasCzechChar: csChar && csBlurb.includes('jedový'),
        hasAllCzechCards: allCsCards,
      };
    })()
  `);

  assert.equal(res.exists, true);
  assert.equal(res.isSF, true);
  assert.equal(res.isCustom, true);
  assert.equal(res.usesPoison, true);
  assert.equal(res.exceedCost, 2);
  assert.equal(res.specialCount, 7);
  assert.equal(res.ultraCount, 2);
  assert.equal(res.totalDeckCards, 34);
  assert.equal(res.zeroArmorSpecials, true);
  assert.equal(res.hasRatings, true);
  assert.equal(res.hasCzechChar, true);
  assert.equal(res.hasAllCzechCards, true);
});

test('Poisoned status: end-of-turn tick (min 1 non-lethal), Normal Hit cure vs Exceed Stun-only cure', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    nonStrikeTickLoss: number;
    nonLethalFloorLife: number;
    fangOwnTurnDoesNotTickOpp: number;
    normalSideCuredOnHit: boolean;
    normalSideNotCuredOnWhiff: boolean;
    exceedSideNotCuredOnNonStunHit: boolean;
    exceedSideCuredOnStun: boolean;
    strikeTurnTicksPoisonedInitiator: number;
  }>(`
    (() => {
      const card = (k) => {
        for (const arr of [NORMALS, GG_NORMALS, ...Object.values(CHARACTERS).map(c => c.specials || [])]) {
          const found = arr.find(x => x && x.key === k);
          if (found) return { ...found };
        }
        throw new Error('Missing card ' + k);
      };
      const runStrike = (eng, p1Card, p2Card, opts = {}) => {
        const gen = eng.resolveStrikeSteps({
          initiator: opts.initiator || 'p1',
          attackerSel: { type: 'decklook', card: p1Card },
          defenderSel: { type: 'decklook', card: p2Card },
          gaugePay: { p1: false, p2: false },
        });
        let s = gen.next();
        let guard = 0;
        while (!s.done) {
          if (++guard > 30) throw new Error('Infinite yield');
          const r = s.value;
          if (r && r.type === 'grasp_move') s = gen.next({ amount: 1, direction: 'retreat' });
          else s = gen.next(false);
        }
        return s.value;
      };

      // 1. End-of-turn tick & non-lethal floor at 1 life
      const e1 = new Engine('fang', 'ryu', () => 0.5);
      e1.inflictPoison(e1.P('p1'), e1.P('p2'), 'test');
      const lifeBefore = e1.P('p2').life;
      e1.tickEndOfTurnPoison(e1.P('p2'));
      const nonStrikeTickLoss = lifeBefore - e1.P('p2').life;

      e1.P('p2').life = 1;
      e1.tickEndOfTurnPoison(e1.P('p2'));
      const nonLethalFloorLife = e1.P('p2').life;

      e1.P('p2').life = 15;
      e1.tickEndOfTurnPoison(e1.P('p1')); // F.A.N.G's turn does NOT tick Ryu's poison
      const fangOwnTurnDoesNotTickOpp = e1.P('p2').life;

      // 2. Normal side: cured when F.A.N.G is Hit (even without Stun!)
      const e2 = new Engine('fang', 'ryu', () => 0.5);
      e2.P('p1').pos = 3; e2.P('p2').pos = 4;
      e2.inflictPoison(e2.P('p1'), e2.P('p2'), 'test');
      // F.A.N.G plays Block (GRD 99, ARM 2) vs Ryu Assault (R 1~1, POW 4, SPD 5) -> F.A.N.G is Hit for 2 (NOT Stunned), Poison still cured on Normal side
      runStrike(e2, { ...card('block'), uid: 'b1' }, { ...card('assault'), uid: 'sl1' });
      const normalSideCuredOnHit = e2.P('p2').poisoned === false;

      // 3. Normal side: NOT cured when Ryu Whiffs
      const e3 = new Engine('fang', 'ryu', () => 0.5);
      e3.P('p1').pos = 1; e3.P('p2').pos = 6; // dist 5
      e3.inflictPoison(e3.P('p1'), e3.P('p2'), 'test');
      runStrike(e3, { ...card('fang_nishodoku'), uid: 'ns1' }, { ...card('grasp'), uid: 'gr1' }); // Grasp whiffs at range 5
      const normalSideNotCuredOnWhiff = e3.P('p2').poisoned === true;

      // 4. Exceed side: NOT cured on Hit without Stun
      const e4 = new Engine('fang', 'ryu', () => 0.5);
      e4.forceExceed(e4.P('p1'));
      e4.P('p1').pos = 3; e4.P('p2').pos = 4;
      e4.inflictPoison(e4.P('p1'), e4.P('p2'), 'test');
      runStrike(e4, { ...card('block'), uid: 'b2' }, { ...card('assault'), uid: 'sl2' }); // F.A.N.G Hit for 2, NOT Stunned
      const exceedSideNotCuredOnNonStunHit = e4.P('p2').poisoned === true;

      // 5. Exceed side: CURED when F.A.N.G is Stunned
      const e5b = new Engine('fang', 'ryu', () => 0.5);
      e5b.forceExceed(e5b.P('p1'));
      e5b.P('p1').pos = 3; e5b.P('p2').pos = 4;
      e5b.inflictPoison(e5b.P('p1'), e5b.P('p2'), 'test');
      runStrike(e5b, { ...card('assault'), uid: 'as3' }, { ...card('grasp'), uid: 'gr3' }); // Grasp (SPD 7, POW 3) > Assault (SPD 5, GRD 0) -> Stuns F.A.N.G!
      const exceedSideCuredOnStun = e5b.P('p2').poisoned === false;

      // 6. Strike turn ticks poison for the Poisoned initiator at end of Strike
      const e6 = new Engine('fang', 'ryu', () => 0.5);
      e6.P('p1').pos = 1; e6.P('p2').pos = 7; // dist 6 (both whiff)
      e6.inflictPoison(e6.P('p1'), e6.P('p2'), 'test');
      const rLife0 = e6.P('p2').life;
      runStrike(e6, { ...card('grasp'), uid: 'gr4' }, { ...card('grasp'), uid: 'gr5' }, { initiator: 'p2' });
      const strikeTurnTicksPoisonedInitiator = rLife0 - e6.P('p2').life;

      return {
        nonStrikeTickLoss,
        nonLethalFloorLife,
        fangOwnTurnDoesNotTickOpp,
        normalSideCuredOnHit,
        normalSideNotCuredOnWhiff,
        exceedSideNotCuredOnNonStunHit,
        exceedSideCuredOnStun,
        strikeTurnTicksPoisonedInitiator,
      };
    })()
  `);

  assert.equal(res.nonStrikeTickLoss, 1);
  assert.equal(res.nonLethalFloorLife, 1);
  assert.equal(res.fangOwnTurnDoesNotTickOpp, 15);
  assert.equal(res.normalSideCuredOnHit, true);
  assert.equal(res.normalSideNotCuredOnWhiff, true);
  assert.equal(res.exceedSideNotCuredOnNonStunHit, true);
  assert.equal(res.exceedSideCuredOnStun, true);
  assert.equal(res.strikeTurnTicksPoisonedInitiator, 1);
});

test('Poison Cloud traps: max 2 replacement, 1-per-space, movement entry trigger, and lethal Strike-start trigger', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    maxTwoReplacesOldest: number[];
    duplicateSpaceBlocked: boolean;
    advanceEntryDetonates: boolean;
    pushEntryDetonates: boolean;
    strikeStartDetonatesAndKillsAt1Life: boolean;
  }>(`
    (() => {
      const card = (k) => {
        for (const arr of [NORMALS, GG_NORMALS, ...Object.values(CHARACTERS).map(c => c.specials || [])]) {
          const found = arr.find(x => x && x.key === k);
          if (found) return { ...found };
        }
        throw new Error('Missing card ' + k);
      };

      // 1. Max 2 & duplicate space rule
      const e1 = new Engine('fang', 'ryu', () => 0.5);
      e1.P('p1').pos = 0; e1.P('p2').pos = 8;
      e1.placePoisonCloud(e1.P('p1'), 2, 'c1');
      const dupOk = e1.placePoisonCloud(e1.P('p1'), 2, 'dup');
      e1.placePoisonCloud(e1.P('p1'), 4, 'c2');
      e1.placePoisonCloud(e1.P('p1'), 6, 'c3'); // should replace oldest (2) -> [4, 6]
      const maxTwoReplacesOldest = e1.P('p1').poisonClouds.slice();

      // 2. Opponent entering via Advance detonates cloud (Poisoned + 1 life loss + token discarded)
      const e2 = new Engine('fang', 'ryu', () => 0.5);
      e2.P('p1').pos = 1; e2.P('p2').pos = 6;
      e2.placePoisonCloud(e2.P('p1'), 4, 'trap');
      const l2 = e2.P('p2').life;
      e2.advanceSelf(e2.P('p2'), e2.P('p1'), 3, true); // moves 6 -> 5 -> 4 (trigger!) -> 3
      const advanceEntryDetonates = e2.P('p2').poisoned === true && (l2 - e2.P('p2').life) === 1 && e2.P('p1').poisonClouds.length === 0;

      // 3. Opponent pushed into Poison Cloud detonates it
      const e3 = new Engine('fang', 'ryu', () => 0.5);
      e3.P('p1').pos = 3; e3.P('p2').pos = 4;
      e3.placePoisonCloud(e3.P('p1'), 6, 'pushTrap');
      const l3 = e3.P('p2').life;
      e3.pushAway(e3.P('p2'), e3.P('p1'), 2); // pushes 4 -> 5 -> 6 (trigger!)
      const pushEntryDetonates = e3.P('p2').poisoned === true && (l3 - e3.P('p2').life) === 1 && e3.P('p1').poisonClouds.length === 0;

      // 4. Opponent beginning a Strike while standing on a Poison Cloud triggers it (and CAN KO at 1 life!)
      const e4 = new Engine('fang', 'ryu', () => 0.5);
      e4.P('p1').pos = 2; e4.P('p2').pos = 5;
      e4.P('p2').life = 1;
      e4.placePoisonCloud(e4.P('p1'), 5, 'nishikyu');
      const gen = e4.resolveStrikeSteps({
        initiator: 'p2',
        attackerSel: { type: 'decklook', card: { ...card('grasp'), uid: 'g1' } },
        defenderSel: { type: 'decklook', card: { ...card('grasp'), uid: 'g2' } },
        gaugePay: { p1: false, p2: false },
      });
      let s = gen.next();
      while (!s.done) s = gen.next(false);
      const strikeStartDetonatesAndKillsAt1Life = e4.P('p2').life === 0 && e4.gameOver === true && e4.winner === 'p1' && e4.P('p1').poisonClouds.length === 0;

      return {
        maxTwoReplacesOldest,
        duplicateSpaceBlocked: dupOk === false,
        advanceEntryDetonates,
        pushEntryDetonates,
        strikeStartDetonatesAndKillsAt1Life,
      };
    })()
  `);

  assert.deepEqual([...res.maxTwoReplacesOldest], [4, 6]);
  assert.equal(res.duplicateSpaceBlocked, true);
  assert.equal(res.advanceEntryDetonates, true);
  assert.equal(res.pushEntryDetonates, true);
  assert.equal(res.strikeStartDetonatesAndKillsAt1Life, true);
});

test('F.A.N.G Normal passives, Exceed, Specials, Ultras, and Boosts all execute faithfully', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    normalPassiveRetreatUsed: boolean;
    normalPassiveRetreatOncePerTurn: boolean;
    normalPassiveForcePoison: boolean;
    exceedPlacesCloudAndAddsPow: boolean;
    nishikyuPoisonsAndDropsCloud: boolean;
    ryobendaPlacesBetweenAndPushes: boolean;
    sotojaBonusPowWhenPoisoned: number;
    senpukugaVsSpeed5Plus: { arm: number; pow: number; poisoned: boolean };
    nishodokuAlreadyPoisonedLoses2Life: number;
    shishiruiruiBonusWhenPoisoned: { dmg: number; pushed: boolean };
    dokunomuBeforePoisonExceedAndAdjClouds: { dmg: number; clouds: number[]; retreatedTo: number };
    twinOrbsPlaces2Clouds: number[];
    toxicBarrierPoisonsWhenNotHit: boolean;
    viperSlideCloseAndBonusPow: number;
    lowProfileArmorAndAfterRetreat: { arm: number; posAfter: number };
    slowSeepDrains1Life: number;
    koryoDokudaDetonatesPoison: { lifeLost: number; poisonedAfter: boolean };
    flightOfAssassinLeavesCloud: boolean;
    shadalooScienceDropsCloudAndRetreats: { clouds: number[]; posAfter: number };
  }>(`
    (() => {
      const card = (k) => {
        for (const arr of [NORMALS, GG_NORMALS, ...Object.values(CHARACTERS).map(c => c.specials || [])]) {
          const found = arr.find(x => x && x.key === k);
          if (found) return { ...found };
        }
        throw new Error('Missing card ' + k);
      };
      const runStrike = (eng, p1Card, p2Card, opts = {}) => {
        const gen = eng.resolveStrikeSteps({
          initiator: opts.initiator || 'p1',
          attackerSel: { type: 'decklook', card: p1Card },
          defenderSel: { type: 'decklook', card: p2Card },
          gaugePay: { p1: false, p2: false },
        });
        let s = gen.next();
        let guard = 0;
        while (!s.done) {
          if (++guard > 40) throw new Error('Infinite yield');
          const r = s.value;
          if (typeof opts.onRequest === 'function') {
            const ans = opts.onRequest(r);
            if (ans !== undefined) { s = gen.next(ans); continue; }
          }
          if (r && r.type === 'grasp_move') s = gen.next({ amount: 1, direction: 'retreat' });
          else s = gen.next(false);
        }
        return s.value;
      };

      // 1. Normal passive Retreat 1 once per turn after dealing dmg to Poisoned opp
      const eRet = new Engine('fang', 'ryu', () => 0.5);
      eRet.P('p1').pos = 3; eRet.P('p2').pos = 5; // dist 2
      eRet.inflictPoison(eRet.P('p1'), eRet.P('p2'), 'pre');
      let sawRetreat1 = false;
      runStrike(eRet, { ...card('fang_nishikyu'), uid: 'nk0' }, { ...card('grasp'), uid: 'gr0' }, {
        onRequest(r) {
          if (r && r.type === 'optional_retreat' && r.playerId === 'p1') { sawRetreat1 = true; return true; }
        }
      });
      const normalPassiveRetreatUsed = sawRetreat1 && eRet.P('p1').pos === 2;
      // Second strike in same turn should NOT re-prompt retreat
      let sawRetreat2 = false;
      eRet.P('p2').pos = 4;
      runStrike(eRet, { ...card('fang_nishikyu'), uid: 'nk0b' }, { ...card('grasp'), uid: 'gr0b' }, {
        onRequest(r) {
          if (r && r.type === 'optional_retreat' && r.playerId === 'p1') { sawRetreat2 = true; return true; }
        }
      });
      const normalPassiveRetreatOncePerTurn = !sawRetreat2;

      // 2. Normal passive: not Hit & Range 1~2 -> spend 1 Force to Poison
      const eFp = new Engine('fang', 'ryu', () => 0.5);
      eFp.P('p1').pos = 3; eFp.P('p2').pos = 5; // dist 2
      eFp.P('p1').hand = [{ ...card('grasp'), uid: 'payf1' }];
      runStrike(eFp, { ...card('block'), uid: 'blk_fp' }, { ...card('grasp'), uid: 'gr_fp' }, {
        onRequest(r) {
          if (r && r.type === 'named_choice_effect' && r.options.some(o => o.key === 'fang_poison_force')) {
            return 'fang_poison_force';
          }
        }
      });
      const normalPassiveForcePoison = eFp.P('p2').poisoned === true && eFp.P('p1').hand.length === 0;

      // 3. Exceed: costs 2 Gauge, places Poison Cloud at R 1~3, +1 POW vs Poisoned
      const eEx = new Engine('fang', 'ryu', () => 0.5);
      eEx.P('p1').pos = 3; eEx.P('p2').pos = 4;
      eEx.P('p1').gauge = [{ ...card('grasp'), uid: 'eg1' }, { ...card('sweep'), uid: 'eg2' }];
      eEx.doExceed(eEx.P('p1'));
      eEx.inflictPoison(eEx.P('p1'), eEx.P('p2'), 'test');
      const lEx0 = eEx.P('p2').life;
      runStrike(eEx, { ...card('assault'), uid: 'exa1' }, { ...card('sweep'), uid: 'exsw1' }); // Assault base 4 + 1 Exceed = 5 dmg!
      const exceedPlacesCloudAndAddsPow = eEx.P('p1').exceeded && eEx.P('p1').poisonClouds.length === 1 && (lEx0 - eEx.P('p2').life) === 5;

      // 4. Nishikyu: Hit poisons, After drops Cloud on opp space
      const eNk = new Engine('fang', 'ryu', () => 0.5);
      eNk.P('p1').pos = 2; eNk.P('p2').pos = 5; // dist 3
      runStrike(eNk, { ...card('fang_nishikyu'), uid: 'nk1' }, { ...card('grasp'), uid: 'gr1' });
      const nishikyuPoisonsAndDropsCloud = eNk.P('p2').poisoned && eNk.P('p1').poisonClouds.includes(5);

      // 5. Ryobenda: Before places Cloud between (spaces 3 or 4), Hit pushes 2
      const eRy = new Engine('fang', 'ryu', () => 0.5);
      eRy.P('p1').pos = 2; eRy.P('p2').pos = 5; // between: 3, 4
      runStrike(eRy, { ...card('fang_ryobenda'), uid: 'ry1' }, { ...card('grasp'), uid: 'gr2' }, {
        onRequest(r) {
          if (r && r.type === 'named_choice_effect' && r.options.some(o => o.key === 'poison_space_4')) return 'poison_space_4';
        }
      });
      const ryobendaPlacesBetweenAndPushes = eRy.P('p1').poisonClouds.includes(4) && eRy.P('p2').pos === 7;

      // 6. Sotoja: Before Close 2, Hit +2 POW when Poisoned (3 + 2 = 5 dmg)
      const eSo = new Engine('fang', 'ryu', () => 0.5);
      eSo.P('p1').pos = 1; eSo.P('p2').pos = 5; // dist 4 -> Close 2 -> pos 3 (dist 2)
      eSo.inflictPoison(eSo.P('p1'), eSo.P('p2'), 'pre');
      const lSo0 = eSo.P('p2').life;
      runStrike(eSo, { ...card('fang_sotoja'), uid: 'so1' }, { ...card('grasp'), uid: 'gr3' }); // Grasp whiffs at dist 2
      const sotojaBonusPowWhenPoisoned = lSo0 - eSo.P('p2').life;

      // 7. Senpukuga vs Speed 5+ (Cross SPD 6, POW 3): gains +2 ARM (total 4) & +1 POW (total 4), Hit Push 1 & Poison
      const eSe = new Engine('fang', 'ryu', () => 0.5);
      eSe.P('p1').pos = 3; eSe.P('p2').pos = 4; // dist 1
      const seCard = { ...card('fang_senpukuga'), uid: 'se1' };
      const rCross = { ...card('cross'), uid: 'cr1' }; // R 1-2, P 3, S 6, A 0, G 0 -> Cross hits first for 0 dmg (3 - 4 ARM = 0), Cross retreats 3 (Wait: use Grasp SPD 7 POW 3 -> pushes/pulls 1, still in R 1-2!)
      const lSeFang0 = eSe.P('p1').life;
      const lSeRyu0 = eSe.P('p2').life;
      runStrike(eSe, seCard, { ...card('grasp'), uid: 'gr4' });
      const senpukugaVsSpeed5Plus = {
        arm: lSeFang0 - eSe.P('p1').life === 0 ? 4 : -1, // 3 POW vs 4 ARM = 0 dmg!
        pow: lSeRyu0 - eSe.P('p2').life, // 3 base + 1 vs SPD 5+ = 4 dmg!
        poisoned: eSe.P('p2').poisoned,
      };

      // 8. Nishodoku: Hit deals 0 POW + 2 life loss when already Poisoned
      const eNd = new Engine('fang', 'ryu', () => 0.5);
      eNd.P('p1').pos = 1; eNd.P('p2').pos = 5; // dist 4
      eNd.inflictPoison(eNd.P('p1'), eNd.P('p2'), 'pre');
      const lNd0 = eNd.P('p2').life;
      runStrike(eNd, { ...card('fang_nishodoku'), uid: 'nd1' }, { ...card('grasp'), uid: 'gr5' });
      const nishodokuAlreadyPoisonedLoses2Life = lNd0 - eNd.P('p2').life;

      // 9. Shishiruirui: Before Close 3, Hit +2 POW (5+2=7) & Push 2 if Poisoned
      const eSh = new Engine('fang', 'ryu', () => 0.5);
      eSh.P('p1').pos = 1; eSh.P('p2').pos = 5; // Close 3 -> pos 4 (dist 1)
      eSh.P('p1').gauge = [{ ...card('grasp'), uid: 'sg1' }, { ...card('sweep'), uid: 'sg2' }];
      eSh.inflictPoison(eSh.P('p1'), eSh.P('p2'), 'pre');
      const lSh0 = eSh.P('p2').life;
      runStrike(eSh, { ...card('fang_shishiruirui'), uid: 'sh1' }, { ...card('sweep'), uid: 'sw2' });
      const shishiruiruiBonusWhenPoisoned = { dmg: lSh0 - eSh.P('p2').life, pushed: eSh.P('p2').pos === 7 };

      // 10. Dokunomu (Exceeded): Before inflicts Poison -> triggers Exceed +1 POW (5+1=6), Hit drops Clouds on empty adjacent spaces, After Retreats 2
      const eDk = new Engine('fang', 'ryu', () => 0.5);
      eDk.forceExceed(eDk.P('p1'));
      eDk.P('p1').poisonClouds = [];
      eDk.P('p1').pos = 3; eDk.P('p2').pos = 5; // dist 2, adj to opp: 4 & 6 (both empty!)
      eDk.P('p1').gauge = [{ ...card('grasp'), uid: 'dg1' }, { ...card('sweep'), uid: 'dg2' }];
      const lDk0 = eDk.P('p2').life;
      runStrike(eDk, { ...card('fang_dokunomu'), uid: 'dk1' }, { ...card('grasp'), uid: 'gr6' });
      const dokunomuBeforePoisonExceedAndAdjClouds = {
        dmg: lDk0 - eDk.P('p2').life,
        clouds: eDk.P('p1').poisonClouds.slice(),
        retreatedTo: eDk.P('p1').pos,
      };

      // 11. Twin Orbs boost: place up to 2 Poison Clouds at R 2~4
      const eTw = new Engine('fang', 'ryu', () => 0.5);
      eTw.P('p1').pos = 2; eTw.P('p2').pos = 8;
      const twCard = { ...card('fang_nishikyu'), uid: 'tw1' };
      const pay1 = { ...card('grasp'), uid: 'twp1' };
      eTw.P('p1').hand = [twCard, pay1];
      eTw.playBoost(eTw.P('p1'), eTw.P('p2'), 'tw1', ['twp1'], { poisonCloudSpaces: [4, 6] });
      const twinOrbsPlaces2Clouds = eTw.P('p1').poisonClouds.slice();

      // 12. Toxic Barrier boost: +2 GRD, After if not Hit inflict Poisoned
      const eTb = new Engine('fang', 'ryu', () => 0.5);
      eTb.P('p1').pos = 1; eTb.P('p2').pos = 6;
      eTb.P('p1').boostsInPlay = [{ card: { ...card('fang_ryobenda'), uid: 'tb1' }, owner: 'p1' }];
      runStrike(eTb, { ...card('grasp'), uid: 'gr7' }, { ...card('grasp'), uid: 'gr8' });
      const toxicBarrierPoisonsWhenNotHit = eTb.P('p2').poisoned === true;

      // 13. Viper Slide boost: Before Close 2, +1 POW while opp Poisoned
      const eVs = new Engine('fang', 'ryu', () => 0.5);
      eVs.P('p1').pos = 1; eVs.P('p2').pos = 4; // dist 3 -> Viper Slide Close 2 -> pos 3 (dist 1)
      eVs.inflictPoison(eVs.P('p1'), eVs.P('p2'), 'pre');
      eVs.P('p1').boostsInPlay = [{ card: { ...card('fang_sotoja'), uid: 'vs1' }, owner: 'p1' }];
      const lVs0 = eVs.P('p2').life;
      runStrike(eVs, { ...card('assault'), uid: 'sl1' }, { ...card('sweep'), uid: 'sw3' }); // Assault 4 + 1 Viper Slide = 5 dmg!
      const viperSlideCloseAndBonusPow = lVs0 - eVs.P('p2').life;

      // 14. Low Profile boost: +2 ARM, After Retreat 2
      const eLp = new Engine('fang', 'ryu', () => 0.5);
      eLp.P('p1').pos = 3; eLp.P('p2').pos = 4;
      eLp.P('p1').boostsInPlay = [{ card: { ...card('fang_senpukuga'), uid: 'lp1' }, owner: 'p1' }];
      const lpArm = eLp.activeBoostMods(eLp.P('p1')).arm;
      runStrike(eLp, { ...card('assault'), uid: 'sl2' }, { ...card('sweep'), uid: 'sw4' });
      const lowProfileArmorAndAfterRetreat = { arm: lpArm, posAfter: eLp.P('p1').pos };

      // 15. Slow Seep boost: After if opp Poisoned, opp loses 1 life
      const eSs = new Engine('fang', 'ryu', () => 0.5);
      eSs.P('p1').pos = 1; eSs.P('p2').pos = 7; // both whiff, After still runs!
      eSs.inflictPoison(eSs.P('p1'), eSs.P('p2'), 'pre');
      eSs.P('p1').boostsInPlay = [{ card: { ...card('fang_nishodoku'), uid: 'ss1' }, owner: 'p1' }];
      const lSs0 = eSs.P('p2').life;
      runStrike(eSs, { ...card('grasp'), uid: 'gr9' }, { ...card('grasp'), uid: 'gr10' });
      const slowSeepDrains1Life = lSs0 - eSs.P('p2').life;

      // 16. Koryo Dokuda boost: +2 POW, Hit optional remove Poisoned for 2 life loss
      const eKd = new Engine('fang', 'ryu', () => 0.5);
      eKd.P('p1').pos = 3; eKd.P('p2').pos = 4;
      eKd.inflictPoison(eKd.P('p1'), eKd.P('p2'), 'pre');
      eKd.P('p1').boostsInPlay = [{ card: { ...card('fang_sodokuja'), uid: 'kd1' }, owner: 'p1' }];
      const lKd0 = eKd.P('p2').life;
      runStrike(eKd, { ...card('assault'), uid: 'sl3' }, { ...card('sweep'), uid: 'sw5' }, {
        onRequest(r) {
          if (r && r.type === 'named_choice_effect' && r.options.some(o => o.key === 'detonate_poison')) return 'detonate_poison';
        }
      });
      // Slash 4 + 2 Koryo Dokuda = 6 dmg + 2 life loss = 8 total!
      const koryoDokudaDetonatesPoison = { lifeLost: lKd0 - eKd.P('p2').life, poisonedAfter: eKd.P('p2').poisoned };

      // 17. Flight of the Assassin boost: Advance/Retreat 2, Cloud on space left, triggersStrike
      const eFa = new Engine('fang', 'ryu', () => 0.5);
      eFa.P('p1').pos = 3; eFa.P('p2').pos = 6;
      const faCard = { ...card('fang_shishiruirui'), uid: 'fa1' };
      eFa.P('p1').hand = [faCard];
      const faRes = eFa.playBoost(eFa.P('p1'), eFa.P('p2'), 'fa1', [], { moveDirection: 'retreat' });
      const flightOfAssassinLeavesCloud = faRes.triggersStrike === true && eFa.P('p1').pos === 1 && eFa.P('p1').poisonClouds.includes(3);

      // 18. Shadaloo Science boost: +1 SPD, +1 POW, After Cloud on self space then Retreat 2
      const eSc = new Engine('fang', 'ryu', () => 0.5);
      eSc.P('p1').pos = 3; eSc.P('p2').pos = 6;
      eSc.P('p1').boostsInPlay = [{ card: { ...card('fang_dokunomu'), uid: 'sc1' }, owner: 'p1' }];
      runStrike(eSc, { ...card('grasp'), uid: 'gr11' }, { ...card('grasp'), uid: 'gr12' });
      const shadalooScienceDropsCloudAndRetreats = { clouds: eSc.P('p1').poisonClouds.slice(), posAfter: eSc.P('p1').pos };

      return {
        normalPassiveRetreatUsed,
        normalPassiveRetreatOncePerTurn,
        normalPassiveForcePoison,
        exceedPlacesCloudAndAddsPow,
        nishikyuPoisonsAndDropsCloud,
        ryobendaPlacesBetweenAndPushes,
        sotojaBonusPowWhenPoisoned,
        senpukugaVsSpeed5Plus,
        nishodokuAlreadyPoisonedLoses2Life,
        shishiruiruiBonusWhenPoisoned,
        dokunomuBeforePoisonExceedAndAdjClouds,
        twinOrbsPlaces2Clouds,
        toxicBarrierPoisonsWhenNotHit,
        viperSlideCloseAndBonusPow,
        lowProfileArmorAndAfterRetreat,
        slowSeepDrains1Life,
        koryoDokudaDetonatesPoison,
        flightOfAssassinLeavesCloud,
        shadalooScienceDropsCloudAndRetreats,
      };
    })()
  `);

  assert.equal(res.normalPassiveRetreatUsed, true);
  assert.equal(res.normalPassiveRetreatOncePerTurn, true);
  assert.equal(res.normalPassiveForcePoison, true);
  assert.equal(res.exceedPlacesCloudAndAddsPow, true);
  assert.equal(res.nishikyuPoisonsAndDropsCloud, true);
  assert.equal(res.ryobendaPlacesBetweenAndPushes, true);
  assert.equal(res.sotojaBonusPowWhenPoisoned, 5);
  assert.deepEqual({ ...res.senpukugaVsSpeed5Plus }, { arm: 4, pow: 4, poisoned: true });
  assert.equal(res.nishodokuAlreadyPoisonedLoses2Life, 2);
  assert.deepEqual({ ...res.shishiruiruiBonusWhenPoisoned }, { dmg: 7, pushed: true });
  assert.deepEqual({ dmg: res.dokunomuBeforePoisonExceedAndAdjClouds.dmg, clouds: [...res.dokunomuBeforePoisonExceedAndAdjClouds.clouds], retreatedTo: res.dokunomuBeforePoisonExceedAndAdjClouds.retreatedTo }, { dmg: 6, clouds: [4, 6], retreatedTo: 1 });
  assert.deepEqual([...res.twinOrbsPlaces2Clouds], [4, 6]);
  assert.equal(res.toxicBarrierPoisonsWhenNotHit, true);
  assert.equal(res.viperSlideCloseAndBonusPow, 5);
  assert.deepEqual({ ...res.lowProfileArmorAndAfterRetreat }, { arm: 2, posAfter: 1 });
  assert.equal(res.slowSeepDrains1Life, 1);
  assert.deepEqual({ ...res.koryoDokudaDetonatesPoison }, { lifeLost: 8, poisonedAfter: false });
  assert.equal(res.flightOfAssassinLeavesCloud, true);
  assert.deepEqual({ clouds: [...res.shadalooScienceDropsCloudAndRetreats.clouds], posAfter: res.shadalooScienceDropsCloudAndRetreats.posAfter }, { clouds: [3], posAfter: 1 });
});

test('F.A.N.G Strike Preview parity, UI Exceed/Boost flows, and full AI-vs-AI match smoke tests', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    previewSotojaPoisonedDmg: number;
    previewNishodokuPoisonedLoss: number;
    previewDokunomuExceedDmg: number;
    uiExceedOpensCloudChoice: boolean;
    uiTwinOrbsOpensChoice: boolean;
    aiMatch1Done: boolean;
    aiMatch2Done: boolean;
  }>(`
    (() => {
      const card = (k) => {
        for (const arr of [NORMALS, GG_NORMALS, ...Object.values(CHARACTERS).map(c => c.specials || [])]) {
          const found = arr.find(x => x && x.key === k);
          if (found) return { ...found };
        }
        throw new Error('Missing card ' + k);
      };

      // 1. Strike Preview parity
      const e = new Engine('fang', 'ryu', () => 0.5);
      e.P('p1').pos = 2; e.P('p2').pos = 4; // dist 2
      e.inflictPoison(e.P('p1'), e.P('p2'), 'test');
      const info1 = { actor: Engine.buildPublicPlayer(e.P('p1'), true, e), opponent: Engine.buildPublicPlayer(e.P('p2'), false, e) };
      const pvSotoja = SimulateStrikePreview.run(info1, card('fang_sotoja'), { isInitiator: true });
      const pvNishodoku = SimulateStrikePreview.run(info1, card('fang_nishodoku'), { isInitiator: true });

      e.P('p2').poisoned = false;
      e.forceExceed(e.P('p1'));
      e.P('p1').poisonClouds = [];
      const info2 = { actor: Engine.buildPublicPlayer(e.P('p1'), true, e), opponent: Engine.buildPublicPlayer(e.P('p2'), false, e) };
      const pvDokunomu = SimulateStrikePreview.run(info2, card('fang_dokunomu'), { isInitiator: true });

      // 2. UI Exceed + Twin Orbs choice flows
      const g = new GameController('fang', 'ryu', 'champion', { seed: 42 });
      G = g;
      g.confirmMulligan();
      g.human().gauge = [{ ...card('grasp'), uid: 'ug1' }, { ...card('sweep'), uid: 'ug2' }];
      g.actionExceed();
      const uiExceedOpensCloudChoice = g.mode === 'exceed_poison_cloud_choice' && Array.isArray(g.sel.spaces) && g.sel.spaces.length > 0;
      g.pickExceedPoisonCloud(g.sel.spaces[0]);

      const g2 = new GameController('fang', 'ryu', 'champion', { seed: 99 });
      G = g2;
      g2.confirmMulligan();
      const nkCard = { ...card('fang_nishikyu'), uid: 'unk1' };
      const payCard = { ...card('grasp'), uid: 'upay1' };
      g2.human().hand = [nkCard, payCard];
      g2.pickBoostCard('unk1');
      g2.toggleForceCard('upay1');
      g2.confirmBoostForce();
      const uiTwinOrbsOpensChoice = g2.mode === 'poison_clouds_choice' && g2.sel.spaces.length > 0;
      g2.confirmPoisonClouds();

      // 3. Headless AI-vs-AI smoke tests (both sides, zero illegal fallbacks)
      const sim1 = Engine.runHeadlessMatch('fang', 'ryu', { seed: 101, maxTurns: 120, difficulty: 'champion' });
      const sim2 = Engine.runHeadlessMatch('ryu', 'fang', { seed: 202, maxTurns: 120, difficulty: 'champion' });

      return {
        previewSotojaPoisonedDmg: pvSotoja.projectedDamage,
        previewNishodokuPoisonedLoss: pvNishodoku.oppLifeLoss,
        previewDokunomuExceedDmg: pvDokunomu.projectedDamage,
        uiExceedOpensCloudChoice,
        uiTwinOrbsOpensChoice,
        aiMatch1Done: sim1.turns > 0 && sim1.illegalFallbacks === 0,
        aiMatch2Done: sim2.turns > 0 && sim2.illegalFallbacks === 0,
      };
    })()
  `);

  assert.equal(res.previewSotojaPoisonedDmg, 5);
  assert.equal(res.previewNishodokuPoisonedLoss, 2);
  assert.equal(res.previewDokunomuExceedDmg, 6);
  assert.equal(res.uiExceedOpensCloudChoice, true);
  assert.equal(res.uiTwinOrbsOpensChoice, true);
  assert.equal(res.aiMatch1Done, true);
  assert.equal(res.aiMatch2Done, true);
});
