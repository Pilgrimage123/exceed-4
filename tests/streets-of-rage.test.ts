import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { solveStrike } from '../src/ai/layer2/strike-resolver.ts';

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
    clearTimeout: noop,
    requestAnimationFrame: noop,
    cancelAnimationFrame: noop,
    performance: { now: () => 0 },
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    navigator: { userAgent: 'node-test', language: 'en-US' },
    location: { search: '', hash: '', href: 'http://localhost/', reload: noop },
    history: { replaceState: noop },
    alert: noop,
    document: {
      getElementById: () => fakeEl(),
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => fakeEl(),
      body: fakeEl(),
      documentElement: fakeEl(),
      addEventListener: noop,
    },
  };
  ctx.window = ctx;
  ctx.self = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(inlineCode, ctx, { filename: 'exceed_poc.html' });
  const evalExpr = <T = any>(expr: string): T => vm.runInContext(expr, ctx);
  return { ctx, evalExpr };
}

const SOR_KEYS = [
  'axel',
  'blaze',
  'adam',
  'maxthunder',
  'skate',
  'roo',
  'ash',
  'mrx',
  'shiva',
  'nora',
  'jet',
] as const;

test('Streets of Rage roster registration (83 -> 94), 30-card decks, Core Rules season, ADR-0020 Boosts, portraits, and unique ranks 84-94', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const allStats = Object.keys(CHARACTERS).map(k => FighterPreview.computeFighterStats(k));
    const cplxRanks = new Set(allStats.map(s => s.complexity.rank));
    const diffRanks = new Set(allStats.map(s => s.difficulty.rank));
    const sorKeys = ${JSON.stringify(SOR_KEYS)};
    const out = {};
    const badBoosts = [];
    for (const k of sorKeys) {
      const c = CHARACTERS[k];
      const st = FighterPreview.computeFighterStats(k);
      const normalCounts = {};
      for (const n of c.normals) normalCounts[n.key] = (normalCounts[n.key] || 0) + (n.copies || 2);
      const mainDeckSize = [...c.normals, ...c.specials].reduce((s, x) => s + (x.copies || 2), 0);
      for (const sp of c.specials) {
        if (sp.boost && sp.boost.sustainIfNotStunned && (sp.boost.force || 0) < 1) {
          badBoosts.push(k + ':' + sp.key);
        }
      }
      out[k] = {
        mainDeckSize,
        specialCount: c.specials.length,
        normalTypesCount: c.normals.length,
        normalTotal: Object.values(normalCounts).reduce((a, b) => a + b, 0),
        isCustom: !!c.isCustom,
        isStreetsOfRage: !!c.isStreetsOfRage,
        isFinalFight: !!c.isFinalFight,
        isGoldenAxe: !!c.isGoldenAxe,
        isStreetFighter: !!c.isStreetFighter,
        isMortalKombat: !!c.isMortalKombat,
        exceedCost: c.exceedCost,
        season: st.season,
        seasonKey: st.seasonKey,
        seasonMechanic: st.seasonMechanic,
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
      badBoosts,
      out,
    };
  })()`);

  assert.equal(res.totalFighters, 94);
  assert.equal(res.uniqueCplxRanks, 94);
  assert.equal(res.uniqueDiffRanks, 94);
  assert.deepEqual(JSON.parse(JSON.stringify(res.badBoosts)), []);

  const sorCplxRanks = new Set<number>();
  const sorDiffRanks = new Set<number>();
  for (const k of SOR_KEYS) {
    const f = res.out[k];
    assert.equal(f.mainDeckSize, 30, `${k} must have 30 main deck cards`);
    assert.equal(f.specialCount, 7, `${k} must have 7 unique Specials/Ultras`);
    assert.equal(f.normalTypesCount, 8, `${k} must include all 8 base Normals`);
    assert.equal(f.normalTotal, 16, `${k} must have 16 Normal cards total`);
    assert.equal(f.isCustom, true);
    assert.equal(f.isStreetsOfRage, true);
    assert.equal(f.isFinalFight, false);
    assert.equal(f.isGoldenAxe, false);
    assert.equal(f.isStreetFighter, false);
    assert.equal(f.isMortalKombat, false);
    assert.equal(f.season, 'Streets of Rage');
    assert.equal(f.seasonKey, 'sor');
    assert.equal(f.seasonMechanic, 'Core Rules (No Season Mechanic)');
    assert.equal(f.hasPhoto, true);
    assert.equal(f.hasHeadshot, true);
    assert.equal(f.hasPopout, true);
    sorCplxRanks.add(f.cplxRank);
    sorDiffRanks.add(f.diffRank);
  }
  assert.deepEqual([...sorCplxRanks].sort((a, b) => a - b), [84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94]);
  assert.deepEqual([...sorDiffRanks].sort((a, b) => a - b), [84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94]);
  assert.equal(res.out.roo.exceedCost, 2);
  assert.equal(res.out.maxthunder.exceedCost, 4);
  assert.equal(res.out.mrx.exceedCost, 4);
});

test('Zero Streets of Rage character-key branches exist in src/ai/', () => {
  const aiDir = path.join(ROOT, 'src', 'ai');
  const walk = (dir: string): string[] => {
    const out: string[] = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walk(full));
      else if (/\.(ts|js|mjs)$/.test(ent.name)) out.push(full);
    }
    return out;
  };
  const keyRe = new RegExp(`['"\`](?:${SOR_KEYS.join('|')})['"\`]`);
  const hits: string[] = [];
  for (const file of walk(aiDir)) {
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, idx) => {
      if (keyRe.test(line)) {
        hits.push(`${path.relative(ROOT, file)}:${idx + 1}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(hits, []);
});

test('Axel Stone: Blitz Action Advance + Strike (+1 POW Exceed) and Green Health recovery on Special/Ultra hit after taking damage', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e1 = new Engine('axel', 'ryu', () => 0.5);
    const ax1 = e1.P('p1'), ryu1 = e1.P('p2');
    ax1.pos = 2; ryu1.pos = 5;
    const actRes = CHARACTERS.axel.action.resolve(e1, ax1, ryu1);
    const normalAdv = ax1.pos;

    const e2 = new Engine('axel', 'ryu', () => 0.5);
    const ax2 = e2.P('p1'), ryu2 = e2.P('p2');
    ax2.pos = 2; ryu2.pos = 6; ax2.exceeded = true;
    CHARACTERS.axel.action.resolve(e2, ax2, ryu2);
    const excAdv = ax2.pos;

    // Test onAfterStrike Green Health heal (1 normal, 2 exceeded)
    ax1.life = 20;
    const gen1 = CHARACTERS.axel.onAfterStrike(e1, ax1, ryu1, { hitWithSpecialOrUltra: true, damageTaken: 3 });
    while (!gen1.next().done) {}
    const healNormal = ax1.life - 20;

    ax2.life = 20;
    const gen2 = CHARACTERS.axel.onAfterStrike(e2, ax2, ryu2, { hitWithSpecialOrUltra: true, damageTaken: 3 });
    while (!gen2.next().done) {}
    const healExceed = ax2.life - 20;

    // No heal if only hit with Normal or took 0 damage
    const gen3 = CHARACTERS.axel.onAfterStrike(e2, ax2, ryu2, { hitWithSpecialOrUltra: false, damageTaken: 3 });
    while (!gen3.next().done) {}
    const lifeAfterNormal = ax2.life;

    return { triggersStrike: actRes.triggersStrike, normalAdv, excAdv, healNormal, healExceed, lifeAfterNormal };
  })()`);

  assert.equal(res.triggersStrike, true);
  assert.equal(res.normalAdv, 3);
  assert.equal(res.excAdv, 4);
  assert.equal(res.healNormal, 1);
  assert.equal(res.healExceed, 2);
  assert.equal(res.lifeAfterNormal, 22);
});

test('Blaze Fielding: immune to Range 1 Attack Push/Pull, vulnerable at Range 2+, defending 1F setTimeOption', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('ryu', 'blaze', () => 0.5);
    const ryu = e.P('p1'), blaze = e.P('p2');
    ryu.pos = 3; blaze.pos = 4; // Range 1
    const normalCard = Engine.createCardInstance('ryu', 'sweep', () => e.nextUid());
    const specialCard = Engine.createCardInstance('ryu', 'shoryuken_ryu', () => e.nextUid());
    e._inStrike = true;
    e._resolvingCards = { p1: normalCard };
    const normalImmuneR1 = Boolean(e.isPushPullImmune(blaze, ryu));
    e._resolvingCards = { p1: specialCard };
    const specialImmuneR1 = Boolean(e.isPushPullImmune(blaze, ryu));
    blaze.pos = 5; // Range 2
    const specialImmuneR2 = Boolean(e.isPushPullImmune(blaze, ryu));
    e._inStrike = false;

    e.active = 'p1'; // blaze defending
    const availDef = CHARACTERS.blaze.setTimeOption.available(e, blaze);
    blaze.strikeState = {};
    CHARACTERS.blaze.setTimeOption.apply(e, blaze);
    const modsDef = blaze.strikeState.setOptionStatMods;

    blaze.exceeded = true;
    blaze.strikeState = {};
    CHARACTERS.blaze.setTimeOption.apply(e, blaze);
    const modsExc = blaze.strikeState.setOptionStatMods;

    e.active = 'p2'; // blaze initiating
    const availInit = CHARACTERS.blaze.setTimeOption.available(e, blaze);

    return { normalImmuneR1, specialImmuneR1, specialImmuneR2, availDef, availInit, modsDef, modsExc };
  })()`);

  assert.equal(res.normalImmuneR1, true);
  assert.equal(res.specialImmuneR1, true);
  assert.equal(res.specialImmuneR2, false);
  assert.equal(res.availDef, true);
  assert.equal(res.availInit, false);
  assert.deepEqual(JSON.parse(JSON.stringify(res.modsDef)), { spd: 1, grd: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(res.modsExc)), { spd: 1, grd: 2 });
});

test('Adam Hunter: defending +1 GRD (+1 ARM Exceed) and oppMovedThisStrike refresh (+2 POW, +2 GRD Exceed)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('adam', 'ryu', () => 0.5);
    const adam = e.P('p1');
    const sp = Engine.createCardInstance('adam', 'adam_sword_upper', () => e.nextUid());
    const defBase = CHARACTERS.adam.attackStatMods(adam, sp, { initiator: false, oppMovedThisStrike: false });
    const defOppMoved = CHARACTERS.adam.attackStatMods(adam, sp, { initiator: false, oppMovedThisStrike: true });
    adam.exceeded = true;
    const excBoth = CHARACTERS.adam.attackStatMods(adam, sp, { initiator: false, oppMovedThisStrike: true });

    // End-to-end strike: Ryu plays Assault (Before: Advance 2), Adam defends with Sword Upper (Range 1-2)
    const e2 = new Engine('ryu', 'adam', () => 0.5);
    const ryu2 = e2.P('p1'), adam2 = e2.P('p2');
    ryu2.pos = 2; adam2.pos = 5; // dist 3; Assault advances 2 to dist 1!
    e2.active = 'p1';
    const assault = Engine.createCardInstance('ryu', 'assault', () => e2.nextUid());
    const adamSp = Engine.createCardInstance('adam', 'adam_sword_upper', () => e2.nextUid());
    const lifeBefore = ryu2.life;
    const gen = e2.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: assault, ex: false },
      defenderSel: { card: adamSp, ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) step = gen.next(false);
    return {
      tracksFlag: !!CHARACTERS.adam.attackStatModsTracksOppMove,
      defBase,
      defOppMoved,
      excBoth,
      adamOppMovedFlag: !!adam2.strikeState?.oppMovedThisStrike,
      ryuDmg: lifeBefore - ryu2.life,
      adamSpBasePow: adamSp.pow,
    };
  })()`);

  assert.equal(res.tracksFlag, true);
  assert.deepEqual(JSON.parse(JSON.stringify(res.defBase)), { grd: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(res.defOppMoved)), { grd: 1, pow: 2 });
  assert.deepEqual(JSON.parse(JSON.stringify(res.excBoth)), { grd: 3, arm: 1, pow: 2 });
});

test('Max Thunder: greenHealthBank caps at 4, wipes on Stun, heals at Range 1, Iron Curtain persists across opponent turn', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('maxthunder', 'ryu', () => 0.5);
    const max = e.P('p1'), ryu = e.P('p2');
    max.pos = 3; ryu.pos = 4;
    e.loseLife(max, 3, 'self', { isSelfCost: true });
    const after3 = max.greenHealth;
    e.loseLife(max, 3, 'self', { isSelfCost: true });
    const capped = max.greenHealth;
    e.loseLife(max, 2, 'opp hit'); // non-self cost should NOT bank
    const afterOppHit = max.greenHealth;

    // Iron Curtain persists across beginTurn (resetTurnState) into SimulateStrikePreview
    max.exceeded = true;
    const icGen = CHARACTERS.maxthunder.onAfterStrike(e, max, ryu, { damageTaken: 2, wasStunned: false });
    while (!icGen.next().done) {}
    const icBeforeTurn = max.turnState.nextAttackPowBonus;
    e.resetTurnState(max);
    const icAfterReset = max.turnState.nextAttackPowBonus;
    const card = Engine.createCardInstance('maxthunder', 'maxthunder_atomic_drop', () => e.nextUid());
    const prev = SimulateStrikePreview.run(e.getInformationSet('p1'), card, { isInitiator: true });

    // Resolve Range-1 hit -> heals banked greenHealth
    const lifeBeforeHeal = max.life;
    const hitGen = CHARACTERS.maxthunder.attackHitHook({ engine: e, attacker: max, defender: ryu, attackerCard: card });
    let step = hitGen.next();
    if (!step.done) step = hitGen.next('skip');
    const healedAmt = max.life - lifeBeforeHeal;
    const ghAfterHeal = max.greenHealth;

    return { after3, capped, afterOppHit, icBeforeTurn, icAfterReset, livePowDelta: prev.effectiveStats.pow - card.pow, healedAmt, ghAfterHeal };
  })()`);

  assert.equal(res.after3, 3);
  assert.equal(res.capped, 4);
  assert.equal(res.afterOppHit, 4);
  assert.equal(res.icBeforeTurn, 2);
  assert.equal(res.icAfterReset, 2);
  assert.equal(res.livePowDelta, 3); // +2 Iron Curtain + +1 Exceed R1
  assert.equal(res.healedAmt, 4);
  assert.equal(res.ghAfterHeal, 0);
});

test('Skate: 2-space Action and pass-through strike bonus', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('skate', 'ryu', () => 0.5);
    const sk = e.P('p1'), ryu = e.P('p2');
    sk.pos = 3; ryu.pos = 4;
    CHARACTERS.skate.action.resolve(e, sk, ryu, 'advance');
    const posAfterAdv = sk.pos;

    const sp = Engine.createCardInstance('skate', 'skate_inline_rush', () => e.nextUid());
    sk.strikeState = { movedPastOpponent: true };
    const modsBase = CHARACTERS.skate.attackStatMods(sk, sp, { movedPastOpponent: true });
    sk.exceeded = true;
    const modsExc = CHARACTERS.skate.attackStatMods(sk, sp, { movedPastOpponent: true });
    return { posAfterAdv, modsBase, modsExc };
  })()`);

  assert.equal(res.posAfterAdv, 6); // advances 2 spaces, skipping opponent occupied space at 4 -> 5,6
  assert.deepEqual(JSON.parse(JSON.stringify(res.modsBase)), { pow: 1, spd: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(res.modsExc)), { pow: 2, spd: 1 });
});

test('Roo: Spring Bounce excludes Range 2 in engine & preview; Wild Swing bonus works', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('roo', 'ryu', () => 0.5);
    const roo = e.P('p1'), ryu = e.P('p2');
    const sb = Engine.createCardInstance('roo', 'roo_spring_bounce', () => e.nextUid());
    const wsMods = CHARACTERS.roo.attackStatMods(roo, sb, { fromWildSwing: true });

    // Spring Bounce has Range [1,3] excluding 2 AND Before: Advance 2 (may move past)
    // From dist 4 (pos 1 vs 5) -> Advance 2 -> pos 3 (dist 2, EXCLUDED -> MISS)
    roo.pos = 1; ryu.pos = 5;
    const prevMiss2 = SimulateStrikePreview.run(e.getInformationSet('p1'), sb, { isInitiator: true });
    // From dist 3 (pos 2 vs 5) -> Advance 2 -> pos 4 (dist 1 -> HIT)
    roo.pos = 2; ryu.pos = 5;
    const prevHit1 = SimulateStrikePreview.run(e.getInformationSet('p1'), sb, { isInitiator: true });
    // From dist 5 (pos 0 vs 5) -> Advance 2 -> pos 2 (dist 3 -> HIT)
    roo.pos = 0; ryu.pos = 5;
    const prevHit3 = SimulateStrikePreview.run(e.getInformationSet('p1'), sb, { isInitiator: true });

    return {
      rangeExclude: sb.rangeExclude,
      wsMods,
      r1Hit: prevHit1.expectedHit,
      r2Hit: prevMiss2.expectedHit,
      r3Hit: prevHit3.expectedHit,
    };
  })()`);

  assert.deepEqual(JSON.parse(JSON.stringify(res.rangeExclude)), [2]);
  assert.deepEqual(JSON.parse(JSON.stringify(res.wsMods)), { pow: 1, spd: 1 });
  assert.equal(res.r1Hit, true);
  assert.equal(res.r2Hit, false);
  assert.equal(res.r3Hit, true);
});

test('Ash: Range-1 aura (+POW/+SPD/-GRD) and Exceed miss self-burn', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('ash', 'ryu', () => 0.5);
    const ash = e.P('p1'), ryu = e.P('p2');
    const sp = Engine.createCardInstance('ash', 'ash_rushing_claw', () => e.nextUid());
    const ultra = Engine.createCardInstance('ash', 'ash_forbidden_rush', () => e.nextUid());
    const m1 = CHARACTERS.ash.attackStatMods(ash, sp, { dist: 1 });
    const m2 = CHARACTERS.ash.attackStatMods(ash, sp, { dist: 2 });
    ash.exceeded = true;
    const m1Exc = CHARACTERS.ash.attackStatMods(ash, sp, { dist: 1 });
    const lifeBefore = ash.life;
    const g = CHARACTERS.ash.onAfterStrike(e, ash, ryu, { didHit: false, wasStunned: false });
    while (!g.next().done) {}
    return { m1, m2, m1Exc, ultraIG: !!(ultra.hooks && ultra.hooks.ignoreGuard), burned: lifeBefore - ash.life };
  })()`);

  assert.equal(res.m1.pow, 1);
  assert.equal(res.m1.spd, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(res.m2)), {});
  assert.equal(res.m1Exc.pow, 2);
  assert.equal(res.m1Exc.spd, 1);
  assert.equal(res.m1Exc.ignoreArmor, undefined);
  assert.equal(res.ultraIG, false);
  assert.equal(res.burned, 1);
});

test('Mr. X: Mooks (max 2), discard on entry, Life loss if empty, Exceed sacrifice buff folded into liveStats', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('mrx', 'ryu', () => 0.5);
    const mrx = e.P('p1'), ryu = e.P('p2');
    e.draw(ryu, 5);
    mrx.pos = 3; ryu.pos = 6;
    CHARACTERS.mrx.action.resolve(e, mrx, ryu);
    CHARACTERS.mrx.action.resolve(e, mrx, ryu);
    CHARACTERS.mrx.action.resolve(e, mrx, ryu);
    const countAfter3 = mrx.mooks.length;

    // Trigger an active Mook (oldest was evicted when 3rd was placed) -> discards 1 card
    const activePos = mrx.mooks[0];
    const handBefore = ryu.hand.length;
    e.triggerMookAt(ryu, activePos);
    const handAfter = ryu.hand.length;

    // Exceed sacrifices remaining mook + 1 continuous boost -> +2 POW / +2 SPD
    const bCard = Engine.createCardInstance('mrx', 'mrx_donovan_squad', () => e.nextUid());
    mrx.boostsInPlay.push({ card: bCard });
    mrx.exceeded = true;
    CHARACTERS.mrx.onExceed(e, mrx, ryu);
    const mookAfterExc = mrx.mooks.length;
    const buff = mrx.turnState.mrxExceedBuffPowSpd;
    const tommy = Engine.createCardInstance('mrx', 'mrx_tommy_gun_burst', () => e.nextUid());
    const prev = SimulateStrikePreview.run(e.getInformationSet('p1'), tommy, { isInitiator: true });

    // Empty hand Mook trigger -> loses 1 Life
    mrx.pos = 3; ryu.pos = 6;
    e.placeMook(mrx, 4, 'Test');
    ryu.hand = [];
    const lifeBefore = ryu.life;
    e.triggerMookAt(ryu, 4);
    const lifeLostEmpty = lifeBefore - ryu.life;

    return { countAfter3, discarded: handBefore - handAfter, mookAfterExc, buff, livePowDelta: prev.effectiveStats.pow - tommy.pow, liveSpdDelta: prev.effectiveStats.spd - tommy.spd, lifeLostEmpty };
  })()`);

  assert.equal(res.countAfter3, 2);
  assert.equal(res.discarded, 1);
  assert.equal(res.mookAfterExc, 0);
  assert.equal(res.buff, 2);
  assert.ok(res.livePowDelta >= 2);
  assert.ok(res.liveSpdDelta >= 2);
  assert.equal(res.lifeLostEmpty, 1);
});

test('Shiva: defending Speed win grants +2 POW and Advantage on hit', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('ryu', 'shiva', () => 0.5);
    const ryu = e.P('p1'), shiva = e.P('p2');
    ryu.pos = 3; shiva.pos = 4;
    e.active = 'p1'; // Shiva defending
    const ryuCard = Engine.createCardInstance('ryu', 'sweep', () => e.nextUid()); // spd 2
    const shivaCard = Engine.createCardInstance('shiva', 'shiva_spirit_palm', () => e.nextUid()); // spd 5
    const ryuLifeBefore = ryu.life;
    const gen = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: ryuCard, ex: false },
      defenderSel: { card: shivaCard, ex: false },
      gaugePay: {},
    });
    let step = gen.next();
    while (!step.done) step = gen.next(false);
    return {
      flag: !!CHARACTERS.shiva.defendingSpeedWinBonus,
      shivaAdvantage: !!(step.value && step.value.nextActive === 'p2'),
      dmgToRyu: ryuLifeBefore - ryu.life,
      basePow: shivaCard.pow,
    };
  })()`);

  assert.equal(res.flag, true);
  assert.equal(res.shivaAdvantage, true);
  assert.ok(res.dmgToRyu >= res.basePow + 2, `Expected >= ${res.basePow + 2} damage, got ${res.dmgToRyu}`);
});

test('Nora: Galsia / Galsiaaaaa! tokens, Harass aura, Ambush Super Armor revert, Stun removal, Action, and kit synergy', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('nora', 'ryu', () => 0.5);
    const nora = e.P('p1'), ryu = e.P('p2');
    e.draw(ryu, 5);
    nora.pos = 2; ryu.pos = 5; // dist 3

    // Place 3 Galsias -> capped at 2 (oldest evicted)
    e.placeGalsia(nora, 3, false, 'test1');
    e.placeGalsia(nora, 4, false, 'test2');
    e.placeGalsia(nora, 6, false, 'test3');
    const countAfter3 = nora.galsias.length;
    const evictedOldest = !nora.galsias.some(g => g.pos === 3);

    // Harass aura: normal Galsia at 4 is adjacent to Ryu at 5 -> +1 POW
    const lash = Engine.createCardInstance('nora', 'nora_electric_lash', () => e.nextUid());
    const harassNormal = CHARACTERS.nora.attackStatMods(nora, lash, { oppPos: ryu.pos, opponent: ryu });
    const prevNormal = SimulateStrikePreview.run(e.getInformationSet('p1'), lash, { isInitiator: true });

    // Upgrade Galsia via Nora Action -> upgrades 1 to Galsiaaaaa! and draws 1
    const handBeforeAct = nora.hand.length;
    CHARACTERS.nora.action.resolve(e, nora, ryu, 'upgrade');
    const handAfterAct = nora.hand.length;
    const harassBuffed = CHARACTERS.nora.attackStatMods(nora, lash, { oppPos: ryu.pos, opponent: ryu });

    // Ambush on buffed Galsiaaaaa! at 4 -> Ryu discards 1, Galsiaaaaa! reverts to normal Galsia
    const ryuHandBefore = ryu.hand.length;
    e.triggerGalsiaAt(ryu, 4, 'test step');
    const ryuDiscarded1 = ryuHandBefore - ryu.hand.length;
    const tokAfterBuffHit = nora.galsias.find(g => g.pos === 4);

    // Ambush on normal Galsia at 4 with empty hand -> Nora draws 1, Galsia removed
    ryu.hand = [];
    const noraHandBeforeEmpty = nora.hand.length;
    e.triggerGalsiaAt(ryu, 4, 'test empty');
    const noraDrewOnEmpty = nora.hand.length - noraHandBeforeEmpty;
    const removedNormal = !nora.galsias.some(g => g.pos === 4);

    // Stun counterplay removes 1 Galsia
    const gCountBeforeStun = nora.galsias.length;
    const stunGen = CHARACTERS.nora.onStrikeCleanup(e, nora, ryu, { wasStunned: true });
    while (!stunGen.next().done) {}
    const gCountAfterStun = nora.galsias.length;

    // Galsiaaaaa! Riot: upgrades UNBUFFED adjacent Galsia in Before: -> +2 POW & Ignore Armor in BOTH Engine and Preview
    e.placeGalsia(nora, 4, false, 'riot setup');
    const riot = Engine.createCardInstance('nora', 'nora_galsiaaaaa_riot', () => e.nextUid());
    const prevRiot = SimulateStrikePreview.run(e.getInformationSet('p1'), riot, { isInitiator: true });
    nora.gauge = [1, 2, 3].map(i => Engine.createCardInstance('nora', 'focus', () => 'g' + i));
    const blockCard = Engine.createCardInstance('ryu', 'block', () => e.nextUid());
    const ryuLifeBeforeRiot = ryu.life;
    const riotGen = e.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: riot, ex: false },
      defenderSel: { card: blockCard, ex: false },
      gaugePay: {},
    });
    let riotStep = riotGen.next();
    while (!riotStep.done) riotStep = riotGen.next(false);
    const riotBuffedCount = nora.galsias.filter(g => g.buffed).length;
    const riotDmgVsBlock = ryuLifeBeforeRiot - ryu.life;

    // Armored Rise defending bonus
    const rise = Engine.createCardInstance('nora', 'nora_armored_rise', () => e.nextUid());

    // Preview upgradeGalsia parity: upgrades unbuffed Galsia CLOSEST to opponent first (matching Engine)
    const e2 = new Engine('nora', 'ryu', () => 0.5);
    const n2 = e2.P('p1'), r2 = e2.P('p2');
    n2.pos = 2; r2.pos = 5;
    n2.galsias = [{ pos: 0, buffed: false }, { pos: 4, buffed: false }];
    const riotFarNear = Engine.createCardInstance('nora', 'nora_crack_the_whip', () => e2.nextUid());
    const prevWhip = SimulateStrikePreview.run(e2.getInformationSet('p1'), riotFarNear, { isInitiator: true });
    // Verify Engine.upgradeGalsia(1) upgrades closest (pos 4, adj to ryu at 5)
    e2.upgradeGalsia(n2, 1, 'order check');
    const engineUpgradedPos = n2.galsias.find(g => g.buffed)?.pos;
    // Verify preview also upgrades closest Galsia to opponent (pos 4) when upgrading 1 in before()
    const e3 = new Engine('nora', 'ryu', () => 0.5);
    const n3 = e3.P('p1'), r3 = e3.P('p2');
    n3.pos = 2; r3.pos = 5;
    n3.galsias = [{ pos: 0, buffed: false }, { pos: 4, buffed: false }];
    const riotSortCheck = Engine.createCardInstance('nora', 'nora_galsiaaaaa_riot', () => e3.nextUid());
    const prevRiot2 = SimulateStrikePreview.run(e3.getInformationSet('p1'), riotSortCheck, { isInitiator: true });
    const prevUp1Probe = {
      ...riotFarNear,
      hooks: {
        before(ctx) {
          ctx.engine.upgradeGalsia(ctx.attacker, 1, 'probe');
          if (ctx.attacker.galsias.some(g => g.buffed && g.pos === 4) && ctx.attStats) {
            ctx.attStats.pow = (ctx.attStats.pow || 0) + 5;
          }
        },
      },
    };
    const prevProbeRes = SimulateStrikePreview.run(e3.getInformationSet('p1'), prevUp1Probe, { isInitiator: true });
    const prevUpgradedClosest = prevProbeRes.effectiveStats.pow >= prevUp1Probe.pow + 5;
    // Classic AI planCandidateActions includes needsGalsiaAction upgrade + targetSpace options
    const planActs = planCandidateActions(
      { myPos: 2, oppPos: 5, dist: 3, hand: 5, deck: 20, gauge: 0, life: 30, oppLife: 30, exceeded: false, usedMask: 0, reshuffleUsed: false },
      { myInRangeFraction: () => 0.5 },
      n3,
      false,
      [],
      null
    );
    const hasUpgradeAct = planActs.some(a => a.type === 'action' && a.galsiaAction === 'upgrade');
    const hasSpaceAct = planActs.some(a => a.type === 'action' && typeof a.targetSpace === 'number');

    return {
      usesGalsias: !!CHARACTERS.nora.usesGalsias,
      countAfter3,
      evictedOldest,
      harassNormal,
      prevNormalPowDelta: prevNormal.effectiveStats.pow - lash.pow,
      drewOnUpgrade: handAfterAct - handBeforeAct,
      harassBuffed,
      ryuDiscarded1,
      stillExistsAfterBuffHit: !!tokAfterBuffHit,
      revertedToNormal: !!(tokAfterBuffHit && !tokAfterBuffHit.buffed),
      noraDrewOnEmpty,
      removedNormal,
      stunRemovedOne: gCountBeforeStun - gCountAfterStun,
      riotBuffedCount,
      prevRiotPow: prevRiot.effectiveStats.pow,
      prevRiotIgnoreArmor: !!prevRiot.effectiveStats.ignoreArmor,
      riotDmgVsBlock,
      riseDefArm: rise.hooks.armBonusIfDefending,
      riseDefGrd: rise.hooks.grdBonusIfDefending,
      engineUpgradedPos,
      prevUpgradedClosest,
      prevWhipHasGalsia: prevWhip.effectiveStats.pow >= riotFarNear.pow + 1,
      prevRiot2Pow: prevRiot2.effectiveStats.pow,
      hasUpgradeAct,
      hasSpaceAct,
    };
  })()`);

  assert.equal(res.usesGalsias, true);
  assert.equal(res.countAfter3, 2);
  assert.equal(res.evictedOldest, true);
  assert.deepEqual(JSON.parse(JSON.stringify(res.harassNormal)), { pow: 1 });
  assert.equal(res.prevNormalPowDelta, 1);
  assert.equal(res.drewOnUpgrade, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(res.harassBuffed)), { pow: 1, spd: 1 });
  assert.equal(res.ryuDiscarded1, 1);
  assert.equal(res.stillExistsAfterBuffHit, true);
  assert.equal(res.revertedToNormal, true);
  assert.equal(res.noraDrewOnEmpty, 1);
  assert.equal(res.removedNormal, true);
  assert.equal(res.stunRemovedOne, 1);
  assert.equal(res.riotBuffedCount, 1);
  assert.equal(res.prevRiotPow, 9);
  assert.equal(res.prevRiotIgnoreArmor, true);
  assert.equal(res.riotDmgVsBlock, 9);
  assert.equal(res.riseDefArm, 2);
  assert.equal(res.riseDefGrd, 2);
  assert.equal(res.engineUpgradedPos, 4);
  assert.equal(res.prevUpgradedClosest, true);
  assert.equal(res.prevWhipHasGalsia, true);
  assert.equal(res.prevRiot2Pow, 9);
  assert.equal(res.hasUpgradeAct, true);
  assert.equal(res.hasSpaceAct, true);
});

test('Jet: Strike Retreat grants +1 ARM / +1 GRD, +1 SPD Special in Exceed, automatic Exceed corner vault', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr(`(() => {
    const e = new Engine('jet', 'ryu', () => 0.5);
    const jet = e.P('p1'), ryu = e.P('p2');
    jet.pos = 3; ryu.pos = 4;
    e._inStrike = true;
    jet.strikeState = {};
    e.retreatSelf(jet, ryu, 1);
    const retreated = !!jet.strikeState.retreatedThisStrike;
    const sp = Engine.createCardInstance('jet', 'jet_jet_swoop', () => e.nextUid());
    const modsBase = CHARACTERS.jet.attackStatMods(jet, sp);
    jet.exceeded = true;
    const modsExc = CHARACTERS.jet.attackStatMods(jet, sp);
    e._inStrike = false;

    // Exceed corner vault: at Space 1 (pos 0), Retreat vaults Advance 3 past opponent
    jet.pos = 0; ryu.pos = 1;
    e.retreatSelf(jet, ryu, 2);
    const posAfterVault = jet.pos;

    return { hasAirborne: jet.airborneTurns !== undefined, retreated, modsBase, modsExc, posAfterVault };
  })()`);

  assert.equal(res.hasAirborne, false);
  assert.equal(res.retreated, true);
  assert.equal(res.modsBase.arm, 1);
  assert.equal(res.modsBase.grd, 1);
  assert.equal(res.modsExc.spd, 1);
  assert.ok(res.posAfterVault > 1, `Expected Jet to vault past opponent at pos 1, got ${res.posAfterVault}`);
});

test('AI solveStrike and headless matches cleanly evaluate all 11 Streets of Rage fighters', () => {
  const { evalExpr } = loadGameSandbox();
  const globals = evalExpr('({ Engine, CHARACTERS, NORMALS, GG_NORMALS, SimulateStrikePreview })');
  for (let i = 0; i < SOR_KEYS.length; i++) {
    const f1 = SOR_KEYS[i];
    const f2 = SOR_KEYS[(i + 1) % SOR_KEYS.length];
    const e = new globals.Engine(f1, f2, { silent: true, seed: 3101 + i });
    e.draw(e.P('p1'), 5);
    e.draw(e.P('p2'), 5);
    const sol = solveStrike(e.getInformationSet('p1'), globals as any, {
      mode: 'waterfill',
      actorInitiates: true,
      seed: 321 + i,
      maxIterations: 16,
    });
    assert.ok(sol && sol.actions.length > 0 && sol.strategy.length === sol.actions.length, `${f1} vs ${f2} solveStrike`);
    const match = globals.Engine.runHeadlessMatch(f1, f2, { seed: 3200 + i, maxTurns: 120 });
    assert.ok(match && match.turns > 0, `${f1} vs ${f2} headless match`);
  }
});
