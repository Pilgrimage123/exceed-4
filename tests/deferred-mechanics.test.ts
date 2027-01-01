import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const HTML_PATH = path.join(ROOT, 'exceed_poc.html');

function loadGameSandbox() {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  const code = scriptMatches.map((m) => m[1]).join('\n;\n');
  const sandbox: Record<string, unknown> = {
    console,
    Math,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Set,
    Map,
    JSON,
    Date,
    RegExp,
    Error,
    setTimeout,
    clearTimeout,
    document: {
      getElementById: () => ({ innerHTML: '', textContent: '', style: {}, classList: { add: () => {}, remove: () => {} } }),
      querySelector: () => null,
      querySelectorAll: () => [],
    },
    window: undefined,
    localStorage: undefined,
  };
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx);
  return ctx;
}

test('Deferred mechanics - Card definitions exist and have required hooks', () => {
  const ctx = loadGameSandbox();
  vm.runInContext(`(() => {
    const ALL_CARDS = {};
    for (const c of [...NORMALS, ...GG_NORMALS]) ALL_CARDS[c.key] = c;
    for (const ch of Object.values(CHARACTERS)) {
      for (const c of (ch.specials || [])) ALL_CARDS[c.key] = c;
      for (const c of (ch.normals || [])) ALL_CARDS[c.key] = c;
    }
    const assertEq = (a, b, msg) => {
      if (a !== b) throw new Error((msg || 'assertEq failed') + ': got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b));
    };
    const assertOk = (v, msg) => {
      if (!v) throw new Error(msg || 'assertOk failed');
    };
    const assertDeep = (a, b, msg) => {
      if (JSON.stringify(a) !== JSON.stringify(b)) {
        throw new Error((msg || 'assertDeep failed') + ': got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b));
      }
    };

    // Chun-Li
    assertOk(ALL_CARDS.kikoken.hooks.afterLoseAllArmor, 'kikoken has afterLoseAllArmor');
    assertOk(ALL_CARDS.kikoken.hooks.afterSelfMove, 'kikoken has afterSelfMove hook');
    assertOk(ALL_CARDS.lightning_legs.critical.onHitReturnAttackToDeckTop, 'lightning_legs crit returns to deck top');
    assertOk(ALL_CARDS.lightning_legs.boost.onHitReturnAttackToDeckTopAndSelfToGauge, 'lightning_legs boost onHit returns');
    assertDeep(ALL_CARDS.hosenka.boost.choice, { kind: 'opp_hand_normals_discard', count: 3 }, 'hosenka boost choice');

    // Dan
    assertOk(ALL_CARDS.gadouken.hooks.onHitOptionalReturnToDeckTopAndHandToGauge, 'gadouken onHitOptionalReturnToDeckTopAndHandToGauge');
    assertDeep(ALL_CARDS.gadouken.boost.choice, { kind: 'hand_multi_discard', revealOppHand: true }, 'gadouken boost choice');
    assertOk(ALL_CARDS.gadouken.boost.triggersStrike, 'gadouken triggersStrike');
    assertDeep(ALL_CARDS.saikyo_haraigoshi.boost.choice, { kind: 'deck_peek_choice', mayStrikeOrGauge: true }, 'saikyo_haraigoshi boost choice');
    assertOk(ALL_CARDS.legendary_taunt.hooks.beforeInteractiveMove, 'legendary_taunt beforeInteractiveMove');
    assertOk(ALL_CARDS.legendary_taunt.hooks.beforeInteractiveDraw, 'legendary_taunt beforeInteractiveDraw');
    assertOk(ALL_CARDS.legendary_taunt.hooks.beforePlayNestedAttack, 'legendary_taunt beforePlayNestedAttack');
    assertDeep(ALL_CARDS.legendary_taunt.boost.choice, { kind: 'deck_search', discardDownTo: 1, maySkipDraw: true }, 'legendary_taunt boost choice');
    assertDeep(ALL_CARDS.shisso_buraiken.boost.choice, { kind: 'hand_to_deck_top', maySkipDraw: true }, 'shisso_buraiken boost choice');

    // Testament
    assertOk(ALL_CARDS.scythe_swing.boost.onCleanupReturnAttackToHandAndGauge, 'scythe_swing boost cleanup');
    assertDeep(ALL_CARDS.arbiter_sign_falling.boost.choice, { kind: 'opp_deck_peek', mayDiscard: true }, 'arbiter_sign_falling choice');
    assertDeep(ALL_CARDS.arbiter_sign_rising.boost.choice, { kind: 'zone_to_hand', zone: 'gauge', count: 1 }, 'arbiter_sign_rising choice');
    assertOk(ALL_CARDS.arbiter_sign_rising.boost.toGaugeInstead, 'arbiter_sign_rising toGaugeInstead');

    // Potemkin & Millia
    assertEq(ALL_CARDS.hammer_fall.boost.onHitChoice, 'push_pull_1', 'hammer_fall onHitChoice');
    assertDeep(ALL_CARDS.tandem_top.hooks.afterSelfMove, { mode: 'advance_or_retreat', amount: 2 }, 'tandem_top afterSelfMove');
    assertEq(ALL_CARDS.winger.boost.hitChoice, 'draw_or_advantage', 'winger hitChoice');
    assertEq(ALL_CARDS.septem_voices.hooks.interactiveHit, 'grasp_move', 'septem_voices interactiveHit');

    // Nagoriyuki
    assertDeep(ALL_CARDS.nago_bloodsucking_universe.boost.choice, { kind: 'discard_continuous_boost', payCost: 1 }, 'nago_bloodsucking_universe');
    assertDeep(ALL_CARDS.nago_kirioroshi.hooks.beforeOptionalForceSpend, { max: 2, min: 2, powBonus: 3, ignoreArmor: true }, 'nago_kirioroshi');
    assertOk(ALL_CARDS.nago_kirioroshi.boost.forcedFaceUp, 'nago_kirioroshi forcedFaceUp');
    assertDeep(ALL_CARDS.nago_shizuriyuki.hooks.hitOptionalForceSpend, { max: 2, min: 2, powBonus: 3, drawBonus: 2 }, 'nago_shizuriyuki');
    assertDeep(ALL_CARDS.nago_zarameyuki.hooks.afterOptionalForceSpend, { max: 2, min: 2, armBonus: 3, closeBonus: 2 }, 'nago_zarameyuki');

    // Baiken & I-No
    assertEq(ALL_CARDS.baiken_tsurane_sanzu_watashi.boost.powPerDamageTakenThisStrike, 1, 'baiken_tsurane_sanzu_watashi');
    assertDeep(ALL_CARDS.ino_antidepressant_scale.hooks.beforeIfInitiatorMovedMinSpacesPow, { minSpaces: 2, powBonus: 2 }, 'ino_antidepressant_scale');
    assertEq(ALL_CARDS.ino_stroke_the_big_tree.boost.discardOppRandomIfOppStunnedThisStrike, 2, 'ino_stroke_the_big_tree');

    // Faust
    assertEq(ALL_CARDS.faust_love.boost.oppSpendForceToDiscard, 2, 'faust_love');
    assertEq(ALL_CARDS.faust_mix_mix_mix.boost.sharedAfterDamageAndDiscard, 3, 'faust_mix_mix_mix');
    assertEq(ALL_CARDS.faust_snip_snip_snip.boost.targetPlayer, 'opponent', 'faust_snip_snip_snip');
    assertEq(ALL_CARDS.faust_thrust.boost.sharedBeforeAdvance, 1, 'faust_thrust adv');
    assertOk(ALL_CARDS.faust_thrust.boost.sharedAfterDiscard, 'faust_thrust discard');

    // Happy Chaos & Goldlewis
    assertDeep(ALL_CARDS.hc_at_the_ready.boost.choice, { kind: 'discard_continuous_boost', payCost: 1 }, 'hc_at_the_ready');
    assertEq(ALL_CARDS.gold_bt_drop.boost.startOfTurnCloseAndDiscard, 2, 'gold_bt_drop');

    // Noel
    assertDeep(ALL_CARDS.noel_muzzle_filter.hooks.hitOptionalForceSpend, { max: 1, min: 1, ignoreGuard: true }, 'noel_muzzle_filter');
    assertDeep(ALL_CARDS.noel_optic_barrel.hooks.beforeOptionalForceSpend, { max: 1, min: 1, rangeMaxPerForce: 2 }, 'noel_optic_barrel');

    // Taokaka
    assertDeep(ALL_CARDS.tao_slashy_slashy.boost.choice, { kind: 'deck_peek_choice', mayDiscard: true }, 'tao_slashy_slashy');
    assertOk(ALL_CARDS.tao_slashy_slashy.boost.forcedWildSwing, 'tao_slashy_slashy forcedWildSwing');
    assertDeep(ALL_CARDS.tao_hexa_edge.boost.choice, { kind: 'hand_to_deck_top', forcedWildSwing: true }, 'tao_hexa_edge');
    assertOk(ALL_CARDS.tao_hexa_edge.boost.triggersStrike, 'tao_hexa_edge triggersStrike');
    assertEq(typeof CHARACTERS.taokaka.attackBeforeHook, 'function', 'taokaka attackBeforeHook');

    // Iron Tager, Nu-13, Bang, Platinum, Hakumen
    assertEq(ALL_CARDS.tager_king_of_tager.hooks.reactiveArmPerGauge, 3, 'tager_king_of_tager arm');
    assertDeep(ALL_CARDS.tager_king_of_tager.hooks.beforeInteractiveMove, { kind: 'self_pull', min: 1, max: 2 }, 'tager_king_of_tager move');
    assertDeep(ALL_CARDS.nu_spike_chaser.hooks.beforeOptionalForceSpend, { max: 3, rangeMaxPerForce: 1 }, 'nu_spike_chaser');
    assertDeep(ALL_CARDS.bang_shuriken.boost.choice, { kind: 'boost_target_bounce', drawOrAction: true }, 'bang_shuriken');
    assertEq(ALL_CARDS.bang_palm_thrust.boost.nowDraw, 1, 'bang_palm_thrust draw');
    assertDeep(ALL_CARDS.bang_palm_thrust.boost.afterSelfMove, { amount: 1 }, 'bang_palm_thrust move');
    assertOk(ALL_CARDS.plat_dream_sally.boost.onEndOfStrikeReturnAttackToDeckTop, 'plat_dream_sally');
    assertDeep(ALL_CARDS.haku_enma.boost.sustainAtRangeIfCost, { minRange: 4, maxRange: 5, cost: 1 }, 'haku_enma');
    assertDeep(ALL_CARDS.haku_guren.boost.beforeOptionalGaugeSpend, { max: 3, powPerGauge: 1 }, 'haku_guren');
    assertEq(ALL_CARDS.haku_kokuujin_shippu.boost.beforeIfWasHitPow, 3, 'haku_kokuujin_shippu pow');
    assertOk(ALL_CARDS.haku_kokuujin_shippu.boost.beforeIfWasHitToGauge, 'haku_kokuujin_shippu gauge');
    assertEq(ALL_CARDS.haku_kokuujin_yukikaze.hooks.lifeFloor, 1, 'haku_kokuujin_yukikaze lifeFloor');
  })()`, ctx);
});

test('Audit §4 Vetted Resolutions applied (2027-01-01) and GG Grasp simplification preserved', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const ALL_CARDS = {};
    for (const c of [...NORMALS, ...GG_NORMALS]) ALL_CARDS[c.key] = c;
    for (const ch of Object.values(CHARACTERS)) {
      for (const c of (ch.specials || [])) ALL_CARDS[c.key] = c;
    }
    const ggGrasp = GG_NORMALS.find((c) => c.key === 'grasp' || c.key === 'gg_grasp');
    return {
      bangExceedCost: CHARACTERS.bang.exceedCost,
      kabariHitSrc: ALL_CARDS.baiken_kabari && ALL_CARDS.baiken_kabari.hooks && ALL_CARDS.baiken_kabari.hooks.hit ? ALL_CARDS.baiken_kabari.hooks.hit.toString() : '',
      kabariHasHitChoice: !!(ALL_CARDS.baiken_kabari && ALL_CARDS.baiken_kabari.hooks && ALL_CARDS.baiken_kabari.hooks.hitChoice),
      solNascente: ALL_CARDS.gio_sol_nascente,
      ggGraspBoost: ggGrasp && ggGrasp.boost,
      names: {
        noel: ALL_CARDS.noel_muzzle_filter && ALL_CARDS.noel_muzzle_filter.name,
        anji: ALL_CARDS.anji_kachofuugetsu_kai && ALL_CARDS.anji_kachofuugetsu_kai.name,
        jacko: ALL_CARDS.jacko_servant_shout && ALL_CARDS.jacko_servant_shout.name,
        chunli: ALL_CARDS.flipping_axe_kick && ALL_CARDS.flipping_axe_kick.name,
      },
    };
  })()`, ctx) as any;

  assert.equal(res.bangExceedCost, 4, 'Bang exceedCost updated to 4 per vetted §4');
  assert.match(res.kabariHitSrc, /pullTowardWithoutPassing\([^,]+,[^,]+,\s*3\)/, 'baiken_kabari hitPull updated to 3 per vetted §4');
  assert.equal(res.kabariHasHitChoice, true, 'baiken_kabari has interactive hitChoice');
  assert.ok(res.solNascente && res.solNascente.boost, 'gio_sol_nascente exists');
  assert.equal(res.solNascente.boost.continuous, true, 'gio_sol_nascente is continuous per vetted §4');
  assert.equal(res.solNascente.boost.cancelable, true, 'gio_sol_nascente is cancelable per vetted §4');
  assert.equal(res.solNascente.boost.nowDraw, 1, 'gio_sol_nascente has nowDraw 1');
  assert.equal(res.solNascente.boost.grantsBeforeClose, 1, 'gio_sol_nascente has grantsBeforeClose 1');
  assert.equal(res.names.noel, 'Muzzle Flitter');
  assert.equal(res.names.anji, 'Kachoufuugetsu Kai');
  assert.equal(res.names.jacko, 'Servant Shoot');
  assert.equal(res.names.chunli, 'Flipping Ax Kick');
  assert.ok(res.ggGraspBoost, 'gg_grasp boost exists');
  assert.equal(res.ggGraspBoost.statMods.pow, 1, 'gg_grasp boost statMods pow remains 1 per ADR-0029');
  assert.equal(Object.keys(res.ggGraspBoost.statMods).length, 1, 'gg_grasp boost statMods has only pow per ADR-0029');
});

test('Rules Engine - Hakumen lifeFloor preserves life at 1', () => {
  const ctx = loadGameSandbox();
  const lifeAfter = vm.runInContext(`(() => {
    const engine = new Engine('hakumen', 'ryu', () => 0.5);
    const p1 = engine.P('p1');
    const p2 = engine.P('p2');
    p1.life = 2;
    p1.strikeState.lifeFloor = 1;
    engine._inStrike = true;
    engine.loseLife(p1, 5, p2);
    engine._inStrike = false;
    return p1.life;
  })()`, ctx);

  assert.equal(lifeAfter, 1, 'Hakumen life floor prevents life from dropping below 1');
});

test('Rules Engine & Preview - Iron Tager reactiveArmPerGauge in preview', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const engine = new Engine('ryu', 'tager', () => 0.5);
    const p1 = engine.P('p1');
    const p2 = engine.P('p2');
    p1.pos = 2;
    p2.pos = 3;
    const attackCard = { ...SimulateStrikePreview.resolveCardByKey('strike'), pow: 6, spd: 4, arm: 0, grd: 0, range: [1, 1] };
    p1.hand = [attackCard];
    p2.gauge = [
      SimulateStrikePreview.resolveCardByKey('block'),
      SimulateStrikePreview.resolveCardByKey('block'),
      SimulateStrikePreview.resolveCardByKey('block'),
    ];
    const oppUltra = CHARACTERS.tager.specials.find((c) => c.key === 'tager_king_of_tager');
    const infoSet = engine.getInformationSet('p1');
    const preview = SimulateStrikePreview.run(infoSet, attackCard, {
      oppCard: oppUltra,
      isInitiator: true,
    });
    return {
      projectedDamage: preview.projectedDamage,
      damageFormula: preview.damageFormula,
    };
  })()`, ctx) as any;

  assert.equal(res.projectedDamage, 0, 'Reactive armor negates damage');
  assert.match(res.damageFormula || '', /9 ARM/, 'Damage formula reflects 9 ARM from 3 gauge * 3 reactive armor');
});

test('Rules Engine - Continuous boost opponent routing & bounce', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const engine = new Engine('faust', 'ryu', () => 0.5);
    const p1 = engine.P('p1');
    const p2 = engine.P('p2');
    const snip = SimulateStrikePreview.resolveCardByKey('faust_snip_snip_snip');
    snip.uid = 'test_snip_uid';
    p1.hand = [snip];
    const need = engine.cardBoostForce(snip);
    const forceUids = [];
    for (let i = 0; i < need; i++) {
      const f = { ...SimulateStrikePreview.resolveCardByKey('block'), uid: 'force_' + i };
      p1.hand.push(f);
      forceUids.push(f.uid);
    }
    const boostRes = engine.playBoost(p1, p2, snip.uid, forceUids);
    const ryuBoost = p2.boostsInPlay.find((b) => b.card && b.card.key === 'faust_snip_snip_snip');
    const attachedToOpp = !!ryuBoost;
    let bounced = false;
    let returnedToOwner = false;
    if (ryuBoost) {
      engine.bounceContinuousBoostInPlay(p2, p1, ryuBoost.card.uid);
      bounced = !p2.boostsInPlay.find((b) => b.card && b.card.key === 'faust_snip_snip_snip');
      returnedToOwner = p1.hand.some((c) => c.key === 'faust_snip_snip_snip');
    }
    return { ok: boostRes && boostRes.ok, attachedToOpp, bounced, returnedToOwner };
  })()`, ctx) as any;

  assert.equal(res.ok, true, 'playBoost succeeded');
  assert.equal(res.attachedToOpp, true, 'snip_snip_snip attached to opponent (Ryu)');
  assert.equal(res.bounced, true, 'Boost removed from Ryu');
  assert.equal(res.returnedToOwner, true, 'Returned to Faust hand');
});

test('Runtime fixes - beforeIfInitiatorMovedMinSpacesPow, discardOppRandomIfOppStunnedThisStrike, sharedAfterDiscard, and onHitReturnAttackToDeckTop', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    // 1. I-No Antidepressant Scale beforeIfInitiatorMovedMinSpacesPow does not produce NaN
    const e1 = new Engine('ino', 'ryu', { silent: true, seed: 10 });
    const ino = e1.P('p1'), ryu1 = e1.P('p2');
    ino.pos = 3; ryu1.pos = 5;
    ino.turnState.spacesMovedThisTurn = 2;
    const ads = CHARACTERS.ino.specials.find(c => c.key === 'ino_antidepressant_scale');
    const adsCard = { ...ads, uid: 'ads1' };
    const blk = { ...NORMALS.find(c => c.key === 'block'), uid: 'blk1' };
    ino.hand = [adsCard];
    ryu1.hand = [blk];
    e1.runStrikeAuto({
      initiator: 'p1',
      attackerSel: e1.resolveStrikeCardSelection(ino, { type: 'hand', uid: adsCard.uid }),
      defenderSel: e1.resolveStrikeCardSelection(ryu1, { type: 'hand', uid: blk.uid }),
      gaugePay: { p1: false, p2: false },
    }, () => null);
    const inoNoNaN = Number.isFinite(ryu1.life) && ryu1.life < 30;

    // 2. I-No Stroke the Big Tree boost discards 2 random cards when opponent stunned
    const e2 = new Engine('ino', 'ryu', { silent: true, seed: 11 });
    const ino2 = e2.P('p1'), ryu2 = e2.P('p2');
    const stbt = { ...CHARACTERS.ino.specials.find(c => c.key === 'ino_stroke_the_big_tree'), uid: 'stbt1' };
    ino2.boostsInPlay = [{ card: stbt, ownerId: 'p1' }];
    ryu2.hand = [
      { ...NORMALS[0], uid: 'r0' },
      { ...NORMALS[1], uid: 'r1' },
      { ...NORMALS[2], uid: 'r2' },
    ];
    const gen = e2.cleanupBoosts(ino2, 'normal', false, true, false, true);
    if (gen && typeof gen.next === 'function') { while (!gen.next().done) {} }
    const ryuAfterStunDisc = ryu2.hand.length;

    // 3. Chun-Li Lightning Legs critical: optional return to deck top + sustain boost
    const e3 = new Engine('chunli', 'ryu', { silent: true, seed: 12 });
    const cl = e3.P('p1'), ryu3 = e3.P('p2');
    cl.pos = 4; ryu3.pos = 5;
    cl.gauge = [{ ...NORMALS[0], uid: 'g1' }];
    const sustainTarget = { ...NORMALS.find(c => c.key === 'focus'), uid: 'sus1' };
    cl.boostsInPlay = [{ card: sustainTarget, ownerId: 'p1' }];
    const ll = { ...CHARACTERS.chunli.specials.find(c => c.key === 'lightning_legs'), uid: 'll1' };
    const sw = { ...NORMALS.find(c => c.key === 'sweep'), uid: 'sw1' };
    cl.hand = [ll];
    ryu3.hand = [sw];
    const deckBefore = cl.deck.length;
    e3.runStrikeAuto({
      initiator: 'p1',
      attackerSel: e3.resolveStrikeCardSelection(cl, { type: 'hand', uid: ll.uid }),
      defenderSel: e3.resolveStrikeCardSelection(ryu3, { type: 'hand', uid: sw.uid }),
      gaugePay: { p1: true, p2: false },
    }, (ev) => ev.type === 'named_choice_effect' && ev.options && ev.options[0] ? ev.options[0].key : null);
    const llReturnedToTop = cl.deck.length === deckBefore + 1 && cl.deck[cl.deck.length - 1].key === 'lightning_legs';
    const llSustainedBoost = cl.boostsInPlay.some(b => b.card && b.card.uid === 'sus1');

    // 4. Faust Thrust boost sharedAfterDiscard:true discards the boost itself on first player's After (no hand discard)
    const e4 = new Engine('faust', 'ryu', { silent: true, seed: 13 });
    const faust = e4.P('p1'), ryu4 = e4.P('p2');
    faust.pos = 3; ryu4.pos = 5;
    const thrust = { ...CHARACTERS.faust.specials.find(c => c.key === 'faust_thrust'), uid: 'ft1' };
    faust.boostsInPlay = [{ card: thrust, ownerId: 'p1' }];
    const fAtk = { ...NORMALS.find(c => c.key === 'focus'), uid: 'fsw' };
    const fKeep = { ...NORMALS.find(c => c.key === 'block'), uid: 'fbk' };
    const rAtk = { ...NORMALS.find(c => c.key === 'focus'), uid: 'rsw' };
    const rKeep = { ...NORMALS.find(c => c.key === 'block'), uid: 'rbk' };
    faust.hand = [fAtk, fKeep];
    ryu4.hand = [rAtk, rKeep];
    e4.runStrikeAuto({
      initiator: 'p1',
      attackerSel: e4.resolveStrikeCardSelection(faust, { type: 'hand', uid: fAtk.uid }),
      defenderSel: e4.resolveStrikeCardSelection(ryu4, { type: 'hand', uid: rAtk.uid }),
      gaugePay: { p1: false, p2: false },
    }, () => null);
    const sharedDiscOk =
      faust.pos === 4 &&
      ryu4.pos === 5 &&
      faust.hand.some(c => c.uid === 'fbk') &&
      ryu4.hand.some(c => c.uid === 'rbk') &&
      faust.boostsInPlay.length === 0 &&
      faust.discard.some(c => c.uid === 'ft1');

    return { inoNoNaN, ryuAfterStunDisc, llReturnedToTop, llSustainedBoost, sharedDiscOk };
  })()`, ctx) as any;

  assert.equal(res.inoNoNaN, true, 'ino_antidepressant_scale powBonus applies without NaN');
  assert.equal(res.ryuAfterStunDisc, 1, 'ino_stroke_the_big_tree discards 2 random cards when opponent stunned (3 -> 1)');
  assert.equal(res.llReturnedToTop, true, 'lightning_legs critical returns attack to deck top when accepted');
  assert.equal(res.llSustainedBoost, true, 'lightning_legs critical sustains chosen boost when returned');
  assert.equal(res.sharedDiscOk, true, 'faust_thrust sharedAfterDiscard discards the boost itself without discarding hands');
});

test('Turn 3 fixes - Faust Mix Mix Mix & Snip Snip Snip, C. Viper Temple Massage, Testament, Millia', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    // 1. Faust Mix Mix Mix: deals 3 non-lethal damage to first player on After and discards boost so 2nd player avoids it
    const e1 = new Engine('faust', 'ryu', { silent: true, seed: 21 });
    const f1 = e1.P('p1'), r1 = e1.P('p2');
    f1.pos = 1; r1.pos = 9; // miss both sides so only After triggers
    f1.life = 2; // non-lethal must clamp at 1
    r1.life = 20;
    const mmm = { ...CHARACTERS.faust.specials.find(c => c.key === 'faust_mix_mix_mix'), uid: 'mmm1' };
    f1.boostsInPlay = [{ card: mmm, ownerId: 'p1' }];
    const fa = { ...NORMALS.find(c => c.key === 'cross'), uid: 'fa1' };
    const ra = { ...NORMALS.find(c => c.key === 'sweep'), uid: 'ra1' };
    f1.hand = [fa]; r1.hand = [ra];
    e1.runStrikeAuto({
      initiator: 'p1',
      attackerSel: e1.resolveStrikeCardSelection(f1, { type: 'hand', uid: fa.uid }),
      defenderSel: e1.resolveStrikeCardSelection(r1, { type: 'hand', uid: ra.uid }),
      gaugePay: { p1: false, p2: false },
    }, () => null);
    const mmmNonLethalAndRemoved = f1.life === 1 && r1.life === 20 && f1.boostsInPlay.length === 0 && f1.discard.some(c => c.uid === 'mmm1');

    // 2. Faust Snip Snip Snip: on Hit attaches to opponent's boostsInPlay (ignoring nowDraw) and does not duplicate to Gauge
    const e2 = new Engine('faust', 'ryu', { silent: true, seed: 22 });
    const f2 = e2.P('p1'), r2 = e2.P('p2');
    f2.pos = 4; r2.pos = 5;
    const snip = { ...CHARACTERS.faust.specials.find(c => c.key === 'faust_snip_snip_snip'), uid: 'snip_hit_1' };
    const rb = { ...NORMALS.find(c => c.key === 'sweep'), uid: 'rb1' };
    f2.hand = [snip]; r2.hand = [rb];
    const r2HandBefore = r2.hand.length - 1;
    e2.runStrikeAuto({
      initiator: 'p1',
      attackerSel: e2.resolveStrikeCardSelection(f2, { type: 'hand', uid: snip.uid }),
      defenderSel: e2.resolveStrikeCardSelection(r2, { type: 'hand', uid: rb.uid }),
      gaugePay: { p1: false, p2: false },
    }, () => null);
    const snipAttachedToOpp = r2.boostsInPlay.some(b => b.card && b.card.uid === 'snip_hit_1');
    const snipNotInGauge = !f2.gauge.some(c => c.uid === 'snip_hit_1');
    const snipIgnoredNowDraw = r2.hand.length === r2HandBefore;

    // 3. C. Viper Temple Massage: discard_boost plays a Continuous Boost from discard pile, preserving existing in-play boosts
    const e3 = new Engine('cviper', 'ryu', { silent: true, seed: 23 });
    const cv = e3.P('p1'), r3 = e3.P('p2');
    const existingBoost = { ...NORMALS.find(c => c.key === 'focus'), uid: 'exist_b' };
    cv.boostsInPlay = [{ card: existingBoost, ownerId: 'p1' }];
    const discCont = { ...NORMALS.find(c => c.key === 'grasp'), uid: 'disc_cont_1' }; // Continuous boost, force cost 0
    cv.discard = [discCont];
    const tm = { ...CHARACTERS.cviper.specials.find(c => c.key === 'temple_massage'), uid: 'tm1' };
    cv.hand = [tm];
    const tmRes = e3.playBoost(cv, r3, tm.uid, [], { discardBoostUid: discCont.uid });
    const tmPlayedFromDiscard =
      tmRes.ok &&
      cv.boostsInPlay.some(b => b.card && b.card.uid === 'exist_b') &&
      cv.boostsInPlay.some(b => b.card && b.card.uid === 'disc_cont_1') &&
      !cv.discard.some(c => c.uid === 'disc_cont_1');

    // 4. Testament Arbiter Sign (Rising): toGaugeInstead + zone_to_hand returns Gauge card to hand and adds self to Gauge
    const e4 = new Engine('testament', 'ryu', { silent: true, seed: 24 });
    const t4 = e4.P('p1'), r4 = e4.P('p2');
    const gCard = { ...NORMALS.find(c => c.key === 'sweep'), uid: 'g_ret_1' };
    t4.gauge = [gCard];
    const asr = { ...CHARACTERS.testament.specials.find(c => c.key === 'arbiter_sign_rising'), uid: 'asr1' };
    t4.hand = [asr];
    const asrRes = e4.playBoost(t4, r4, asr.uid, [], { zonePickUid: gCard.uid });
    const arbiterSignRisingOk =
      asrRes.ok &&
      t4.hand.some(c => c.uid === 'g_ret_1') &&
      t4.gauge.some(c => c.uid === 'asr1') &&
      !t4.gauge.some(c => c.uid === 'g_ret_1');

    // 5. Testament Calamity One: attack beforeZonePick Gauge->hand grants +2 POW; boost postDefenderSetTrigger works
    const e5 = new Engine('testament', 'ryu', { silent: true, seed: 25 });
    const t5 = e5.P('p1'), r5 = e5.P('p2');
    t5.pos = 4; r5.pos = 5;
    const g1 = { ...NORMALS[0], uid: 't5g1' };
    const g2 = { ...NORMALS[1], uid: 't5g2' };
    const g3 = { ...NORMALS[2], uid: 't5g3' };
    const g4 = { ...NORMALS[3], uid: 't5g4' };
    t5.gauge = [g1, g2, g3, g4]; // 3 spent for Ultra cost, 1 left to return to hand
    const c1 = { ...CHARACTERS.testament.specials.find(c => c.key === 'calamity_one'), uid: 'c1_atk' };
    const r5Blk = { ...NORMALS.find(c => c.key === 'sweep'), uid: 'r5sw' };
    t5.hand = [c1]; r5.hand = [r5Blk];
    e5.runStrikeAuto({
      initiator: 'p1',
      attackerSel: e5.resolveStrikeCardSelection(t5, { type: 'hand', uid: c1.uid }),
      defenderSel: e5.resolveStrikeCardSelection(r5, { type: 'hand', uid: r5Blk.uid }),
      gaugePay: { p1: true, p2: false },
    }, (ev) => ev.type === 'zone_card_pick' && ev.cards && ev.cards.length > 0 ? [ev.cards[0].uid] : null);
    // Calamity One base POW 5 + 2 from gauge->hand = 7 damage
    const calamityOneAtkOk = r5.life === 30 - (c1.pow + 2) && t5.hand.length === 1;

    // Boost postDefenderSetTrigger: choose Advance 2
    const e5b = new Engine('testament', 'ryu', { silent: true, seed: 251 });
    const t5b = e5b.P('p1'), r5b = e5b.P('p2');
    t5b.pos = 2; r5b.pos = 6;
    const c1b = { ...CHARACTERS.testament.specials.find(c => c.key === 'calamity_one'), uid: 'c1_bst' };
    const t5bAtk = { ...NORMALS.find(c => c.key === 'cross'), uid: 't5b_c' };
    const r5bAtk = { ...NORMALS.find(c => c.key === 'sweep'), uid: 'r5b_s' };
    t5b.hand = [c1b, t5bAtk]; r5b.hand = [r5bAtk];
    e5b.playBoost(t5b, r5b, c1b.uid, []);
    let sawPostDefChoice = false;
    e5b.runStrikeAuto({
      initiator: 'p1',
      attackerSel: e5b.resolveStrikeCardSelection(t5b, { type: 'hand', uid: t5bAtk.uid }),
      defenderSel: e5b.resolveStrikeCardSelection(r5b, { type: 'hand', uid: r5bAtk.uid }),
      gaugePay: { p1: false, p2: false },
    }, (ev) => {
      if (ev.type === 'named_choice_effect') {
        sawPostDefChoice = true;
        return 'advance2';
      }
      return null;
    });
    const calamityOneBoostOk = sawPostDefChoice && t5b.pos !== 2;

    // 6. Millia Bad Moon boost: optionalForceSpendForPowOnHit (+1 POW & Push 1 per Force spent)
    const e6 = new Engine('millia', 'ryu', { silent: true, seed: 26 });
    const m6 = e6.P('p1'), r6 = e6.P('p2');
    m6.pos = 4; r6.pos = 5;
    const bm = { ...CHARACTERS.millia.specials.find(c => c.key === 'bad_moon'), uid: 'bm1' };
    m6.boostsInPlay = [{ card: bm, ownerId: 'p1' }];
    const mAtk = { ...NORMALS.find(c => c.key === 'cross'), uid: 'mg1' }; // POW 3, SPD 6, Range 1-2
    const mf1 = { ...NORMALS.find(c => c.key === 'block'), uid: 'mf1' };
    const mf2 = { ...NORMALS.find(c => c.key === 'focus'), uid: 'mf2' };
    const r6Atk = { ...NORMALS.find(c => c.key === 'sweep'), uid: 'r6s' };
    m6.hand = [mAtk, mf1, mf2]; r6.hand = [r6Atk];
    e6.runStrikeAuto({
      initiator: 'p1',
      attackerSel: e6.resolveStrikeCardSelection(m6, { type: 'hand', uid: mAtk.uid }),
      defenderSel: e6.resolveStrikeCardSelection(r6, { type: 'hand', uid: r6Atk.uid }),
      gaugePay: { p1: false, p2: false },
    }, (ev) => {
      if (ev.type === 'optional_force_spend_pow') return { uids: ['mf1', 'mf2'] };
      return null;
    });
    // Cross POW 3 + 2 (Bad Moon) = 5 dmg; Push 2 moves Ryu from 5 -> 7
    const badMoonBoostOk = r6.life === 30 - 5 && r6.pos === 7;

    return {
      mmmNonLethalAndRemoved,
      snipAttachedToOpp,
      snipNotInGauge,
      snipIgnoredNowDraw,
      tmPlayedFromDiscard,
      arbiterSignRisingOk,
      calamityOneAtkOk,
      calamityOneBoostOk,
      badMoonBoostOk,
    };
  })()`, ctx) as any;

  assert.equal(res.mmmNonLethalAndRemoved, true, 'faust_mix_mix_mix deals 3 non-lethal damage (clamped at 1) and discards boost so opponent is unaffected');
  assert.equal(res.snipAttachedToOpp, true, 'faust_snip_snip_snip attaches to opponent boostsInPlay on hit');
  assert.equal(res.snipNotInGauge, true, 'faust_snip_snip_snip does not duplicate into attacker Gauge');
  assert.equal(res.snipIgnoredNowDraw, true, 'faust_snip_snip_snip ignores nowDraw when played via Hit');
  assert.equal(res.tmPlayedFromDiscard, true, 'cviper:temple_massage plays Continuous Boost from discard without destroying in-play boosts');
  assert.equal(res.arbiterSignRisingOk, true, 'testament:arbiter_sign_rising returns Gauge card to hand and adds self to Gauge');
  assert.equal(res.calamityOneAtkOk, true, 'testament:calamity_one attack Gauge->hand grants +2 POW');
  assert.equal(res.calamityOneBoostOk, true, 'testament:calamity_one boost postDefenderSetTrigger executes after defender sets');
  assert.equal(res.badMoonBoostOk, true, 'millia:bad_moon boost adds +1 POW and Push 1 per Force spent on hit');
});

test('Turn 3 fixes - Tager, Dan, Bang, Platinum, Taokaka, Nagoriyuki, Anji, Leo, Vega, M.Bison, Hakumen', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    // 1. Iron Tager King of Tager: beforeInteractiveMove self_pull pulls 1-2
    const e1 = new Engine('tager', 'ryu', { silent: true, seed: 31 });
    const tg = e1.P('p1'), r1 = e1.P('p2');
    tg.pos = 3; r1.pos = 6; // dist 3; pull 2 brings Ryu to 4 (dist 1, in range 1-1)
    tg.gauge = [{ ...NORMALS[0], uid: 'tg1' }, { ...NORMALS[1], uid: 'tg2' }, { ...NORMALS[2], uid: 'tg3' }, { ...NORMALS[3], uid: 'tg4' }];
    const kot = { ...CHARACTERS.tager.specials.find(c => c.key === 'tager_king_of_tager'), uid: 'kot1' };
    const r1s = { ...NORMALS.find(c => c.key === 'block'), uid: 'r1s' }; // SPD 0 so initiator Tager acts first
    tg.hand = [kot]; r1.hand = [r1s];
    let sawSelfPull = false;
    e1.runStrikeAuto({
      initiator: 'p1',
      attackerSel: e1.resolveStrikeCardSelection(tg, { type: 'hand', uid: kot.uid }),
      defenderSel: e1.resolveStrikeCardSelection(r1, { type: 'hand', uid: r1s.uid }),
      gaugePay: { p1: true, p2: false },
    }, (ev) => {
      if (ev.type === 'grasp_move' && ev.min === 1 && ev.max === 2) {
        sawSelfPull = true;
        return { amount: 2, direction: 'advance' };
      }
      return null;
    });
    const tagerSelfPullOk = sawSelfPull && r1.pos === 4 && r1.life < 30;

    // 2. Dan Legendary Taunt: advances once (not twice), draws once, and nested attack respects ignoreArmor & lifeFloor
    const e2 = new Engine('dan', 'hakumen', { silent: true, seed: 32 });
    const dan = e2.P('p1'), hk = e2.P('p2');
    dan.pos = 2; hk.pos = 5;
    hk.life = 2;
    hk.strikeState.lifeFloor = 1; // verify nested attack respects lifeFloor
    dan.gauge = [{ ...NORMALS[0], uid: 'dg1' }, { ...NORMALS[1], uid: 'dg2' }, { ...NORMALS[2], uid: 'dg3' }];
    const lt = { ...CHARACTERS.dan.specials.find(c => c.key === 'legendary_taunt'), uid: 'lt1' };
    const nestedAtk = { ...NORMALS.find(c => c.key === 'assault'), uid: 'nest1' }; // POW 4
    const hkBlk = { ...NORMALS.find(c => c.key === 'block'), uid: 'hkb1' };
    dan.hand = [lt, nestedAtk];
    hk.hand = [hkBlk];
    let movePrompts = 0;
    let drawPrompts = 0;
    e2.runStrikeAuto({
      initiator: 'p1',
      attackerSel: e2.resolveStrikeCardSelection(dan, { type: 'hand', uid: lt.uid }),
      defenderSel: e2.resolveStrikeCardSelection(hk, { type: 'hand', uid: hkBlk.uid }),
      gaugePay: { p1: true, p2: false },
    }, (ev) => {
      if (ev.type === 'self_move') { movePrompts++; return 4; } // Dan 2 -> 4 (dist 1)
      if (ev.type === 'named_choice_effect' && ev.options && ev.options.some(o => o.key === 'draw_1')) { drawPrompts++; return 'draw_1'; }
      if (ev.type === 'nested_attack_pick') return { type: 'hand', uid: nestedAtk.uid };
      return null;
    });
    const danTauntOk = movePrompts === 1 && drawPrompts === 1 && dan.pos === 4 && hk.life >= 1;

    // 3. Bang Shuriken (beforeOptionalFreeBoost) & Bang Palm Thrust boost (afterSelfMove)
    const e3 = new Engine('bang', 'ryu', { silent: true, seed: 33 });
    const bg = e3.P('p1'), r3 = e3.P('p2');
    bg.pos = 3; r3.pos = 5;
    const bsh = { ...CHARACTERS.bang.specials.find(c => c.key === 'bang_shuriken'), uid: 'bsh1' };
    const bpt = { ...CHARACTERS.bang.specials.find(c => c.key === 'bang_palm_thrust'), uid: 'bpt1' }; // afterSelfMove 1
    const payCard = { ...NORMALS.find(c => c.key === 'block'), uid: 'bg_pay1' };
    const r3s = { ...NORMALS.find(c => c.key === 'sweep'), uid: 'r3s' };
    bg.hand = [bsh, payCard, bpt];
    r3.hand = [r3s];
    let freeBoostPlayed = false;
    let afterMoveRan = false;
    e3.runStrikeAuto({
      initiator: 'p1',
      attackerSel: e3.resolveStrikeCardSelection(bg, { type: 'hand', uid: bsh.uid }),
      defenderSel: e3.resolveStrikeCardSelection(r3, { type: 'hand', uid: r3s.uid }),
      gaugePay: { p1: false, p2: false },
    }, (ev) => {
      if (ev.type === 'named_choice_effect' && ev.options && ev.options.some(o => o.key === 'free_boost_' + bpt.uid)) {
        freeBoostPlayed = true;
        return 'free_boost_' + bpt.uid;
      }
      if (ev.type === 'named_choice_effect' && ev.options && ev.options.some(o => o.key === 'retreat')) {
        afterMoveRan = true;
        return 'retreat'; // retreat 1 (3 -> 2)
      }
      return null;
    });
    const bangOk = freeBoostPlayed && afterMoveRan && bg.pos === 2;

    // 4. Platinum Dramatic Sammy (hitOptionalSustainBoost) & Mystique Momo (beforeOptionalDiscardOwnBoost +2 POW)
    const e4 = new Engine('platinum', 'ryu', { silent: true, seed: 34 });
    const pl = e4.P('p1'), r4 = e4.P('p2');
    pl.pos = 4; r4.pos = 5;
    const keepBoost = { ...NORMALS.find(c => c.key === 'focus'), uid: 'pl_sus_b' };
    pl.boostsInPlay = [{ card: keepBoost, ownerId: 'p1' }];
    const dsam = { ...CHARACTERS.platinum.specials.find(c => c.key === 'plat_dramatic_sammy'), uid: 'dsam1' };
    const r4s = { ...NORMALS.find(c => c.key === 'sweep'), uid: 'r4s' };
    pl.hand = [dsam]; r4.hand = [r4s];
    e4.runStrikeAuto({
      initiator: 'p1',
      attackerSel: e4.resolveStrikeCardSelection(pl, { type: 'hand', uid: dsam.uid }),
      defenderSel: e4.resolveStrikeCardSelection(r4, { type: 'hand', uid: r4s.uid }),
      gaugePay: { p1: false, p2: false },
    }, (ev) => ev.type === 'named_choice_effect' && ev.options && ev.options[0] ? ev.options[0].key : null);
    const platSustainOk = pl.boostsInPlay.some(b => b.card && b.card.uid === 'pl_sus_b');

    const e4b = new Engine('platinum', 'ryu', { silent: true, seed: 341 });
    const plb = e4b.P('p1'), r4b = e4b.P('p2');
    plb.pos = 3; r4b.pos = 5; // dist 2, in range [2, 5]
    const sacBoost = { ...NORMALS.find(c => c.key === 'focus'), uid: 'pl_sac_b' };
    plb.boostsInPlay = [{ card: sacBoost, ownerId: 'p1' }];
    const mm = { ...CHARACTERS.platinum.specials.find(c => c.key === 'plat_mystique_momo'), uid: 'mm1' }; // POW 5 -> 7
    const r4bs = { ...NORMALS.find(c => c.key === 'sweep'), uid: 'r4bs' };
    plb.hand = [mm]; r4b.hand = [r4bs];
    e4b.runStrikeAuto({
      initiator: 'p1',
      attackerSel: e4b.resolveStrikeCardSelection(plb, { type: 'hand', uid: mm.uid }),
      defenderSel: e4b.resolveStrikeCardSelection(r4b, { type: 'hand', uid: r4bs.uid }),
      gaugePay: { p1: false, p2: false },
    }, (ev) => ev.type === 'named_choice_effect' && ev.options && ev.options[0] ? ev.options[0].key : null);
    const platMomoOk = plb.boostsInPlay.length === 0 && r4b.life === 30 - (mm.pow + 2);

    // 5. Taokaka Slashy Slashy & Hexa Edge + Nagoriyuki Kirioroshi forcedFaceUp
    const e5 = new Engine('taokaka', 'ryu', { silent: true, seed: 35 });
    const tao = e5.P('p1'), r5 = e5.P('p2');
    const tss = { ...CHARACTERS.taokaka.specials.find(c => c.key === 'tao_slashy_slashy'), uid: 'tss1' };
    const topBefore = tao.deck[tao.deck.length - 1];
    tao.hand = [tss];
    e5.playBoost(tao, r5, tss.uid, [], { discardDeckTop: true });
    const taoSlashyOk = tao.turnState.forcedWildSwing === true && tao.discard.some(c => c.uid === topBefore.uid);

    const e5b = new Engine('taokaka', 'ryu', { silent: true, seed: 351 });
    const taob = e5b.P('p1'), r5b = e5b.P('p2');
    const thex = { ...CHARACTERS.taokaka.specials.find(c => c.key === 'tao_hexa_edge'), uid: 'thex1' };
    const putCard = { ...NORMALS.find(c => c.key === 'sweep'), uid: 'put1' };
    const hexPay = { ...NORMALS.find(c => c.key === 'block'), uid: 'hex_pay1' };
    taob.hand = [thex, putCard, hexPay];
    const hexRes = e5b.playBoost(taob, r5b, thex.uid, [hexPay.uid], { handToDeckTopUid: putCard.uid });
    const taoHexaOk = hexRes.ok && hexRes.triggersStrike === true && taob.turnState.forcedWildSwing === true && taob.deck[taob.deck.length - 1].uid === 'put1';

    const e5c = new Engine('nagoriyuki', 'ryu', { silent: true, seed: 352 });
    const ng = e5c.P('p1'), r5c = e5c.P('p2');
    const kiri = { ...CHARACTERS.nagoriyuki.specials.find(c => c.key === 'nago_kirioroshi'), uid: 'kiri1' };
    const kiriPays = [];
    ng.hand = [kiri];
    for (let i = 0; i < e5c.cardBoostForce(kiri); i++) {
      const f = { ...NORMALS.find(c => c.key === 'block'), uid: 'kp_' + i };
      ng.hand.push(f);
      kiriPays.push(f.uid);
    }
    e5c.playBoost(ng, r5c, kiri.uid, kiriPays);
    const nagoFaceUpOk = ng.turnState.forcedFaceUp === true;

    // 6. Anji Nagiha (draw_or_strike) & Issei Ougi: Sai (opp_deck_peek peekOnly) & Leo Eisensturm (nowDraw 2 + optional hand_to_deck_top)
    const e6 = new Engine('anji', 'ryu', { silent: true, seed: 36 });
    const anj = e6.P('p1'), r6 = e6.P('p2');
    const nag1 = { ...CHARACTERS.anji.specials.find(c => c.key === 'anji_nagiha'), uid: 'nag1' };
    const nag2 = { ...CHARACTERS.anji.specials.find(c => c.key === 'anji_nagiha'), uid: 'nag2' };
    anj.hand = [nag1, nag2];
    const r1Draw = e6.playBoost(anj, r6, nag1.uid, [], { drawOrStrikeChoice: 'draw' });
    const anjiDrawOk = r1Draw.ok && !r1Draw.triggersStrike && anj.hand.length === 2; // lost nag1, drew 1
    const r2Strike = e6.playBoost(anj, r6, nag2.uid, [], { drawOrStrikeChoice: 'strike' });
    const anjiStrikeOk = r2Strike.ok && r2Strike.triggersStrike === true;

    const sai = { ...CHARACTERS.anji.specials.find(c => c.key === 'anji_issei_ougi_sai'), uid: 'sai1' };
    const oppTopBefore = r6.deck[r6.deck.length - 1];
    anj.hand = [sai];
    e6.playBoost(anj, r6, sai.uid, [], { discardOppDeckTop: true }); // peekOnly must NOT discard
    const anjiPeekOnlyOk = r6.deck[r6.deck.length - 1].uid === oppTopBefore.uid && r6.publicKnownDeckTop[r6.publicKnownDeckTop.length - 1] === oppTopBefore.key;

    const e6b = new Engine('leo', 'ryu', { silent: true, seed: 361 });
    const leo = e6b.P('p1'), r6b = e6b.P('p2');
    const eis = { ...CHARACTERS.leo.specials.find(c => c.key === 'eisensturm'), uid: 'eis1' };
    leo.hand = [eis];
    e6b.playBoost(leo, r6b, eis.uid, [], { handToDeckTopUid: null }); // decline optional hand_to_deck_top
    const leoOptionalOk = leo.hand.length === 2; // drew 2 and kept both

    // 7. Hakumen Kokuujin Shippu beforeIfWasHitToGauge sends attack to Gauge even on miss
    const e7 = new Engine('hakumen', 'ryu', { silent: true, seed: 37 });
    const hk7 = e7.P('p1'), r7 = e7.P('p2');
    hk7.pos = 1; r7.pos = 3; // dist 2: Ryu Sweep (range 1-3, spd 2) vs Hakumen Grasp (range 1, spd 7 - misses!)
    // Actually use Ryu Spike/Assault? Make Ryu faster & hit Hakumen while Hakumen misses:
    hk7.pos = 2; r7.pos = 4; // dist 2
    const shippu = { ...CHARACTERS.hakumen.specials.find(c => c.key === 'haku_kokuujin_shippu'), uid: 'shippu1' };
    hk7.boostsInPlay = [{ card: shippu, ownerId: 'p1' }];
    const hkMissAtk = { ...NORMALS.find(c => c.key === 'sweep'), uid: 'hk_sw', range: [1, 1], spd: 1 }; // slower & misses at dist 2
    const r7HitAtk = { ...NORMALS.find(c => c.key === 'cross'), uid: 'r7_cr', range: [1, 2], spd: 6, pow: 2 }; // hits first, doesn't stun Sweep (grd 6)
    hk7.hand = [hkMissAtk]; r7.hand = [r7HitAtk];
    e7.runStrikeAuto({
      initiator: 'p2',
      attackerSel: e7.resolveStrikeCardSelection(r7, { type: 'hand', uid: r7HitAtk.uid }),
      defenderSel: e7.resolveStrikeCardSelection(hk7, { type: 'hand', uid: hkMissAtk.uid }),
      gaugePay: { p1: false, p2: false },
    }, () => null);
    const shippuGaugeOnMissOk = hk7.gauge.some(c => c.uid === 'shippu1');

    // 8. Vega Bloody High Claw (hitSelfMove 0-8) & M. Bison Head Stomp (afterStunPushPull) & Psycho Crusher (critical.hitSelfMove + drawAfter)
    const e8 = new Engine('vega', 'ryu', { silent: true, seed: 38 });
    const vg = e8.P('p1'), r8 = e8.P('p2');
    vg.pos = 4; r8.pos = 5;
    vg.gauge = [{ ...NORMALS[0], uid: 'vg1' }, { ...NORMALS[1], uid: 'vg2' }, { ...NORMALS[2], uid: 'vg3' }];
    const bhc = { ...CHARACTERS.vega.specials.find(c => c.key === 'bloody_high_claw'), uid: 'bhc1' };
    const r8s = { ...NORMALS.find(c => c.key === 'sweep'), uid: 'r8s' };
    vg.hand = [bhc]; r8.hand = [r8s];
    e8.runStrikeAuto({
      initiator: 'p1',
      attackerSel: e8.resolveStrikeCardSelection(vg, { type: 'hand', uid: bhc.uid }),
      defenderSel: e8.resolveStrikeCardSelection(r8, { type: 'hand', uid: r8s.uid }),
      gaugePay: { p1: true, p2: false },
    }, (ev) => ev.type === 'self_move' ? 8 : null);
    const vegaMoveOk = vg.pos === 8;

    const e8b = new Engine('mbison', 'ryu', { silent: true, seed: 381 });
    const mb = e8b.P('p1'), r8b = e8b.P('p2');
    mb.pos = 3; r8b.pos = 5; // dist 2, in Head Stomp range [2, 3]
    const hs = { ...CHARACTERS.mbison.specials.find(c => c.key === 'head_stomp_mbison'), uid: 'hs1' };
    const r8ba = { ...NORMALS.find(c => c.key === 'assault'), uid: 'r8ba' }; // grd 0 so Head Stomp stuns
    mb.hand = [hs]; r8b.hand = [r8ba];
    let sawStunPush = false;
    e8b.runStrikeAuto({
      initiator: 'p1',
      attackerSel: e8b.resolveStrikeCardSelection(mb, { type: 'hand', uid: hs.uid }),
      defenderSel: e8b.resolveStrikeCardSelection(r8b, { type: 'hand', uid: r8ba.uid }),
      gaugePay: { p1: false, p2: false },
    }, (ev) => {
      if (ev.type === 'grasp_move') { sawStunPush = true; return { amount: 2, direction: 'retreat' }; } // push 2 -> 5 to 7
      return null;
    });
    const bisonStunPushOk = sawStunPush && r8b.pos === 7;

    const e8c = new Engine('mbison', 'ryu', { silent: true, seed: 382 });
    const mbc = e8c.P('p1'), r8c = e8c.P('p2');
    mbc.pos = 3; r8c.pos = 5;
    mbc.gauge = [{ ...NORMALS[0], uid: 'mg1' }];
    const pc = { ...CHARACTERS.mbison.specials.find(c => c.key === 'psycho_crusher'), uid: 'pc1' };
    const r8cs = { ...NORMALS.find(c => c.key === 'block'), uid: 'r8cs' };
    mbc.hand = [pc]; r8c.hand = [r8cs];
    e8c.runStrikeAuto({
      initiator: 'p1',
      attackerSel: e8c.resolveStrikeCardSelection(mbc, { type: 'hand', uid: pc.uid }),
      defenderSel: e8c.resolveStrikeCardSelection(r8c, { type: 'hand', uid: r8cs.uid }),
      gaugePay: { p1: true, p2: false },
    }, (ev) => ev.type === 'named_choice_effect' ? 'retreat' : null); // Before Advance 3 (3->7), Critical Hit Retreat 3 (7->8 wall) + draw 1
    const bisonPsychoCritOk = mbc.pos === 8 && mbc.hand.length === 1;

    // 9. Dan Exceed endOfTurnDrawChoice flag + Dankukyaku boost thenHandToGauge
    const danExceedFlagOk = CHARACTERS.dan.endOfTurnDrawChoice === true;
    const e9 = new Engine('dan', 'ryu', { silent: true, seed: 39 });
    const d9 = e9.P('p1'), r9 = e9.P('p2');
    const dk = { ...CHARACTERS.dan.specials.find(c => c.key === 'dankukyaku'), uid: 'dk1' };
    const dkPay = { ...NORMALS.find(c => c.key === 'sweep'), uid: 'dkpay1' };
    const hg = { ...NORMALS.find(c => c.key === 'block'), uid: 'hg1' };
    d9.hand = [dk, dkPay, hg];
    e9.playBoost(d9, r9, dk.uid, [dkPay.uid], { direction: 'advance', handToGaugeUid: hg.uid });
    const danDankukyakuOk = d9.gauge.some(c => c.uid === 'hg1');

    return {
      tagerSelfPullOk,
      danTauntOk,
      bangOk,
      platSustainOk,
      platMomoOk,
      taoSlashyOk,
      taoHexaOk,
      nagoFaceUpOk,
      anjiDrawOk,
      anjiStrikeOk,
      anjiPeekOnlyOk,
      leoOptionalOk,
      shippuGaugeOnMissOk,
      vegaMoveOk,
      bisonStunPushOk,
      bisonPsychoCritOk,
      danExceedFlagOk,
      danDankukyakuOk,
    };
  })()`, ctx) as any;

  assert.equal(res.tagerSelfPullOk, true, 'tager_king_of_tager pulls 1-2 via beforeInteractiveMove self_pull');
  assert.equal(res.danTauntOk, true, 'dan:legendary_taunt advances once, draws once, and nested attack respects lifeFloor');
  assert.equal(res.bangOk, true, 'bang_shuriken plays free boost and bang_palm_thrust boost moves on After');
  assert.equal(res.platSustainOk, true, 'plat_dramatic_sammy sustains chosen boost on Hit');
  assert.equal(res.platMomoOk, true, 'plat_mystique_momo discards chosen boost for +2 POW');
  assert.equal(res.taoSlashyOk, true, 'tao_slashy_slashy sets forcedWildSwing and supports discarding peeked top card');
  assert.equal(res.taoHexaOk, true, 'tao_hexa_edge continuous boost puts hand card on top of deck, sets forcedWildSwing, and triggers Strike');
  assert.equal(res.nagoFaceUpOk, true, 'nago_kirioroshi boost sets forcedFaceUp');
  assert.equal(res.anjiDrawOk, true, 'anji_nagiha draw_or_strike draw branch draws 1');
  assert.equal(res.anjiStrikeOk, true, 'anji_nagiha draw_or_strike strike branch triggers Strike');
  assert.equal(res.anjiPeekOnlyOk, true, 'anji_issei_ougi_sai peekOnly records opp top card without discarding');
  assert.equal(res.leoOptionalOk, true, 'leo:eisensturm draws 2 and supports declining optional hand_to_deck_top');
  assert.equal(res.shippuGaugeOnMissOk, true, 'haku_kokuujin_shippu beforeIfWasHitToGauge sends attack to Gauge even on miss');
  assert.equal(res.vegaMoveOk, true, 'vega:bloody_high_claw moves 0-8 via hitSelfMove');
  assert.equal(res.bisonStunPushOk, true, 'mbison:head_stomp_mbison pushes/pulls 0-2 when defender stunned');
  assert.equal(res.bisonPsychoCritOk, true, 'mbison:psycho_crusher critical advances/retreats 3 and draws 1');
  assert.equal(res.danExceedFlagOk, true, 'CHARACTERS.dan enables endOfTurnDrawChoice');
  assert.equal(res.danDankukyakuOk, true, 'dan:dankukyaku boost places chosen hand card into Gauge');
});

test('Optional Wild Swing decline (wild_swing_validate) & Bucket A 14 tactical choices + gio_sol_nascente 72-pos parity', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const mk = (charKey, cardKey, uid) => {
      const ch = CHARACTERS[charKey];
      const def = (ch.specials || []).find(c => c.key === cardKey)
        || (ch.normals || NORMALS).find(c => c.key === cardKey)
        || NORMALS.find(c => c.key === cardKey);
      return { ...def, uid: uid || (cardKey + '_' + Math.random()) };
    };
    const mkBlank = (id, key, uid) => ({ ...NORMALS.find(c => c.key === key), uid });

    // 1. wild_swing_validate: accept vs decline (firing drawIfInvalid)
    const eWS = new Engine('leo', 'ryu', () => 0.5);
    eWS.silent = true;
    const leo = eWS.P('p1'), ryu = eWS.P('p2');
    leo.pos = 1; ryu.pos = 6;
    leo.gauge = [mkBlank('p1', 'block', 'lg1'), mkBlank('p1', 'block', 'lg2'), mkBlank('p1', 'block', 'lg3'), mkBlank('p1', 'block', 'lg4')];
    const stahl = mk('leo', 'stahlwirbel', 'sw_u');
    const freeN = mkBlank('p1', 'sweep', 'sw_n');
    const extraDraw = mkBlank('p1', 'cross', 'sw_d');
    leo.deck = [extraDraw, freeN, stahl]; // top = stahl (pop)
    leo.hand = [mkBlank('p1', 'block', 'lh1')];
    ryu.hand = [mkBlank('p2', 'block', 'rh1')];
    const yieldedWS = [];
    eWS.runStrikeAuto({
      initiator: 'p1',
      attackerSel: eWS.resolveStrikeCardSelection(leo, { type: 'wildswing' }),
      defenderSel: eWS.resolveStrikeCardSelection(ryu, { type: 'hand', uid: 'rh1' }),
      gaugePay: { p1: false, p2: false },
    }, (req) => {
      if (req.type === 'wild_swing_validate') {
        yieldedWS.push({ key: req.cardKey, gCost: req.gaugeCost, draw: req.drawIfInvalid });
        return false; // Decline Stahlwirbel -> re-swing Sweep
      }
      return true;
    });
    const wsDeclineOk = yieldedWS.length === 1 && yieldedWS[0].key === 'stahlwirbel' &&
      leo.discard.some(c => c.uid === 'sw_u') &&
      leo.gauge.length === 4; // Saved all 4 Gauge!

    // 2. wild_swing_validate: accepting pays cost
    const eWS2 = new Engine('ryu', 'ken', () => 0.5);
    eWS2.silent = true;
    const r1 = eWS2.P('p1'), k1 = eWS2.P('p2');
    r1.pos = 2; k1.pos = 3;
    r1.gauge = [mkBlank('p1', 'block', 'rg1'), mkBlank('p1', 'block', 'rg2'), mkBlank('p1', 'block', 'rg3'), mkBlank('p1', 'block', 'rg4')];
    const metsu = mk('ryu', 'metsu_shoryuken', 'ms_u');
    r1.deck = [mkBlank('p1', 'block', 'rd1'), metsu];
    k1.hand = [mkBlank('p2', 'block', 'kh1')];
    let sawKeepPrompt = false;
    eWS2.runStrikeAuto({
      initiator: 'p1',
      attackerSel: eWS2.resolveStrikeCardSelection(r1, { type: 'wildswing' }),
      defenderSel: eWS2.resolveStrikeCardSelection(k1, { type: 'hand', uid: 'kh1' }),
      gaugePay: { p1: false, p2: false },
    }, (req) => {
      if (req.type === 'wild_swing_validate') { sawKeepPrompt = true; return true; }
      return null;
    });
    const wsAcceptOk = sawKeepPrompt && (r1.gauge.some(c => c.uid === 'ms_u') || r1.discard.some(c => c.uid === 'ms_u')) && r1.gauge.length <= 1;

    // 3. baiken_kabari: Pull 3 + both hitChoice branches
    const runKabari = (branch) => {
      const e = new Engine('baiken', 'ryu', () => 0.5);
      e.silent = true;
      const p1 = e.P('p1'), p2 = e.P('p2');
      p1.pos = 1; p2.pos = 5; // dist 4
      const kab = mk('baiken', 'baiken_kabari', 'kab1');
      p1.hand = [kab];
      p2.hand = [mkBlank('p2', 'block', 'rb1')];
      let sawChoice = false;
      const out = e.runStrikeAuto({
        initiator: 'p1',
        attackerSel: e.resolveStrikeCardSelection(p1, { type: 'hand', uid: 'kab1' }),
        defenderSel: e.resolveStrikeCardSelection(p2, { type: 'hand', uid: 'rb1' }),
        gaugePay: { p1: false, p2: false },
      }, (req) => {
        if (req.type === 'named_choice_effect' && req.options.some(o => o.key === 'advance_advantage')) {
          sawChoice = true;
          return branch;
        }
        return null;
      });
      return { sawChoice, p1Pos: p1.pos, p2Pos: p2.pos, p2Life: p2.life, nextActive: out && out.nextActive };
    };
    const kabAdv = runKabari('advance_advantage');
    const kabPow = runKabari('pow_bonus');
    // At dist 4: Pull 3 -> p2 moves 5->2; advance_advantage advances p1 1->4 and keeps turn (nextActive p1); pow_bonus deals 3+2-2(Block ARM)=3 dmg -> 27 life.
    const kabariOk = kabAdv.sawChoice && kabPow.sawChoice && kabAdv.p2Pos === 2 && kabAdv.p1Pos === 4 && kabAdv.nextActive === 'p1' && kabPow.p2Life === 27;

    // 4. noel_valkyrie_veil: Before interactive draw 0..4 (decline draws 0, draw_2 draws 2)
    const runValk = (pickKey) => {
      const e = new Engine('noel', 'ryu', () => 0.5);
      e.silent = true;
      const p1 = e.P('p1'), p2 = e.P('p2');
      p1.pos = 2; p2.pos = 3;
      const vv = mk('noel', 'noel_valkyrie_veil', 'vv1');
      const rFast = mkBlank('p2', 'cross', 'rc1'); // spd 6 > vv spd
      p1.hand = [vv];
      p1.gauge = [mkBlank('p1', 'block', 'ng1'), mkBlank('p1', 'block', 'ng2'), mkBlank('p1', 'block', 'ng3')];
      p1.deck = [mkBlank('p1','block','nd1'), mkBlank('p1','block','nd2'), mkBlank('p1','block','nd3'), mkBlank('p1','block','nd4'), mkBlank('p1','block','nd5')];
      p2.hand = [rFast];
      let sawDraw = false;
      e.runStrikeAuto({
        initiator: 'p2',
        attackerSel: e.resolveStrikeCardSelection(p2, { type: 'hand', uid: 'rc1' }),
        defenderSel: e.resolveStrikeCardSelection(p1, { type: 'hand', uid: 'vv1' }),
        gaugePay: { p1: false, p2: false },
      }, (req) => {
        if (req.type === 'named_choice_effect' && req.options.some(o => o.key === 'draw_4')) {
          sawDraw = true;
          return pickKey;
        }
        return null;
      });
      return { sawDraw, handLen: p1.hand.length };
    };
    const vv0 = runValk(null);
    const vv2 = runValk('draw_2');
    const noelValkOk = vv0.sawDraw && vv0.handLen === 0 && vv2.handLen === 2;

    // 5. nu_sickle_storm: push_2 vs pull_2 at range < 5
    const runSickle = (pickKey) => {
      const e = new Engine('nu13', 'ryu', () => 0.5);
      e.silent = true;
      const p1 = e.P('p1'), p2 = e.P('p2');
      p1.pos = 3; p2.pos = 6; // dist 3 (<5)
      const ss = mk('nu13', 'nu_sickle_storm', 'ss1');
      p1.hand = [ss];
      p2.hand = [mkBlank('p2', 'block', 'rb1')];
      let saw = false;
      e.runStrikeAuto({
        initiator: 'p1',
        attackerSel: e.resolveStrikeCardSelection(p1, { type: 'hand', uid: 'ss1' }),
        defenderSel: e.resolveStrikeCardSelection(p2, { type: 'hand', uid: 'rb1' }),
        gaugePay: { p1: false, p2: false },
      }, (req) => {
        if (req.type === 'named_choice_effect' && req.options.some(o => o.key === 'push_2')) { saw = true; return pickKey; }
        return null;
      });
      return { saw, p2Pos: p2.pos };
    };
    const ssPush = runSickle('push_2'), ssPull = runSickle('pull_2');
    const sickleOk = ssPush.saw && ssPush.p2Pos === 8 && ssPull.p2Pos === 4;

    // 6. nu_legacy_edge: hitSelfMove retreat_up_to 0..8
    const eLeg = new Engine('nu13', 'ryu', () => 0.5);
    eLeg.silent = true;
    const lp1 = eLeg.P('p1'), lp2 = eLeg.P('p2');
    lp1.pos = 4; lp2.pos = 8; // dist 4 (nu_legacy_edge range is [4, 8])
    const leg = mk('nu13', 'nu_legacy_edge', 'leg1');
    lp1.hand = [leg];
    lp1.gauge = [mkBlank('p1', 'block', 'lg1'), mkBlank('p1', 'block', 'lg2'), mkBlank('p1', 'block', 'lg3')];
    lp2.hand = [mkBlank('p2', 'block', 'rb1')];
    let sawLegMove = false;
    eLeg.runStrikeAuto({
      initiator: 'p1',
      attackerSel: eLeg.resolveStrikeCardSelection(lp1, { type: 'hand', uid: 'leg1' }),
      defenderSel: eLeg.resolveStrikeCardSelection(lp2, { type: 'hand', uid: 'rb1' }),
      gaugePay: { p1: false, p2: false },
    }, (req) => {
      if (req.type === 'self_move' && req.timing === 'hit' && req.mode === 'retreat') {
        sawLegMove = true;
        return 2; // Retreat only 2 spaces (4 -> 2), not all the way to 0
      }
      return null;
    });
    const legacyOk = sawLegMove && lp1.pos === 2;

    // 7. tager_atomic_collider: Pull 1 vs Pull 2
    const eTag = new Engine('tager', 'ryu', () => 0.5);
    eTag.silent = true;
    const tp1 = eTag.P('p1'), tp2 = eTag.P('p2');
    tp1.pos = 1; tp2.pos = 5; // dist 4 -> Before Pull 2 -> dist 2 (pos 3) -> Hit Pull 1 -> dist 1 (pos 2)
    const ac = mk('tager', 'tager_atomic_collider', 'ac1');
    tp1.hand = [ac];
    tp2.hand = [mkBlank('p2', 'block', 'rb1')];
    let sawPullChoice = false;
    eTag.runStrikeAuto({
      initiator: 'p1',
      attackerSel: eTag.resolveStrikeCardSelection(tp1, { type: 'hand', uid: 'ac1' }),
      defenderSel: eTag.resolveStrikeCardSelection(tp2, { type: 'hand', uid: 'rb1' }),
      gaugePay: { p1: false, p2: false },
    }, (req) => {
      if (req.type === 'named_choice_effect' && req.options.some(o => o.key === 'pull_1')) {
        sawPullChoice = true;
        return 'pull_1';
      }
      return null;
    });
    const tagerAcOk = sawPullChoice && tp2.pos === 2;

    // 8. ragna_dead_spike: After Close 1 or 2 + Boost Hit Push 1 or 2
    const eRag = new Engine('ragna', 'ryu', () => 0.5);
    eRag.silent = true;
    const rg1 = eRag.P('p1'), rg2 = eRag.P('p2');
    rg1.pos = 1; rg2.pos = 5;
    const ds = mk('ragna', 'ragna_dead_spike', 'ds1');
    const dsB = mk('ragna', 'ragna_dead_spike', 'dsb');
    rg1.boostsInPlay = [{ card: dsB, ownerId: 'p1' }];
    rg1.hand = [ds];
    rg2.hand = [mkBlank('p2', 'block', 'rb1')];
    let sawPush12 = false, sawClose12 = false;
    eRag.runStrikeAuto({
      initiator: 'p1',
      attackerSel: eRag.resolveStrikeCardSelection(rg1, { type: 'hand', uid: 'ds1' }),
      defenderSel: eRag.resolveStrikeCardSelection(rg2, { type: 'hand', uid: 'rb1' }),
      gaugePay: { p1: false, p2: false },
    }, (req) => {
      if (req.type === 'named_choice_effect' && req.options.some(o => o.key === 'push_1')) { sawPush12 = true; return 'push_1'; }
      if (req.type === 'self_move' && req.timing === 'after' && req.mode === 'close') { sawClose12 = true; return 2; }
      return null;
    });
    const ragnaDsOk = sawPush12 && sawClose12 && rg1.pos === 2;

    // 9. chipp_gamma_blade & nu13 Exceed optional Advance 3
    const eCh = new Engine('chipp', 'ryu', () => 0.5);
    eCh.silent = true;
    const cp1 = eCh.P('p1'), cp2 = eCh.P('p2');
    cp1.pos = 2; cp2.pos = 5;
    cp1.hand = [mk('chipp', 'chipp_gamma_blade', 'gb1')];
    cp2.hand = [mkBlank('p2', 'block', 'rb1')];
    let sawChippAdv = false;
    eCh.runStrikeAuto({
      initiator: 'p1',
      attackerSel: eCh.resolveStrikeCardSelection(cp1, { type: 'hand', uid: 'gb1' }),
      defenderSel: eCh.resolveStrikeCardSelection(cp2, { type: 'hand', uid: 'rb1' }),
      gaugePay: { p1: false, p2: false },
    }, (req) => {
      if (req.type === 'named_choice_effect' && req.options.some(o => o.key === 'advance')) { sawChippAdv = true; return null; }
      return null;
    });
    const chippOk = sawChippAdv && cp1.pos === 2;

    const eNu = new Engine('nu13', 'ryu', () => 0.5);
    eNu.silent = true;
    const np1 = eNu.P('p1'), np2 = eNu.P('p2');
    np1.exceeded = true; np1.pos = 2; np2.pos = 4;
    np1.hand = [mkBlank('p1', 'sweep', 'ns1')];
    np2.hand = [mkBlank('p2', 'block', 'rb1')];
    let sawNuAdv = false;
    eNu.runStrikeAuto({
      initiator: 'p1',
      attackerSel: eNu.resolveStrikeCardSelection(np1, { type: 'hand', uid: 'ns1' }),
      defenderSel: eNu.resolveStrikeCardSelection(np2, { type: 'hand', uid: 'rb1' }),
      gaugePay: { p1: false, p2: false },
    }, (req) => {
      if (req.type === 'named_choice_effect' && req.options.some(o => o.key === 'advance_3')) { sawNuAdv = true; return null; }
      return null;
    });
    const nuExceedOk = sawNuAdv && np1.pos === 2;

    // 10. hand-to-Gauge picks: grave_reaper, ram_erarlumo, jacko_throw_servant, zato_oppose
    const checkHitZone = (charKey, cardKey) => {
      const e = new Engine(charKey, 'ryu', () => 0.5);
      e.silent = true;
      const p1 = e.P('p1'), p2 = e.P('p2');
      p1.pos = 2; p2.pos = 3;
      const c = mk(charKey, cardKey, 'hc1');
      p1.hand = [c, mkBlank('p1', 'focus', 'pick_me')];
      p1.deck = [mkBlank('p1', 'block', 'd1'), mkBlank('p1', 'block', 'd2')];
      p2.hand = [mkBlank('p2', 'block', 'rb1')];
      let sawPick = false;
      e.runStrikeAuto({
        initiator: 'p1',
        attackerSel: e.resolveStrikeCardSelection(p1, { type: 'hand', uid: 'hc1' }),
        defenderSel: e.resolveStrikeCardSelection(p2, { type: 'hand', uid: 'rb1' }),
        gaugePay: { p1: false, p2: false },
      }, (req) => {
        if (req.type === 'zone_card_pick') { sawPick = true; return ['pick_me']; }
        return null;
      });
      return sawPick && p1.gauge.some(x => x.uid === 'pick_me');
    };
    const graveOk = checkHitZone('testament', 'grave_reaper');
    const ramOk = checkHitZone('ramlethal', 'ram_erarlumo');

    const eJo = new Engine('jacko', 'ryu', () => 0.5);
    eJo.silent = true;
    const jp1 = eJo.P('p1'), jp2 = eJo.P('p2');
    jp1.pos = 2; jp2.pos = 3;
    jp1.boostsInPlay = [{ card: mk('jacko', 'jacko_throw_servant', 'jts_b'), ownerId: 'p1' }];
    jp1.hand = [mkBlank('p1', 'cross', 'jc1'), mkBlank('p1', 'focus', 'j_pick')];
    jp1.deck = [mkBlank('p1', 'block', 'jd1')];
    jp2.hand = [mkBlank('p2', 'block', 'rb1')];
    let sawJackoPick = false;
    eJo.runStrikeAuto({
      initiator: 'p1',
      attackerSel: eJo.resolveStrikeCardSelection(jp1, { type: 'hand', uid: 'jc1' }),
      defenderSel: eJo.resolveStrikeCardSelection(jp2, { type: 'hand', uid: 'rb1' }),
      gaugePay: { p1: false, p2: false },
    }, (req) => {
      if (req.type === 'zone_card_pick') { sawJackoPick = true; return ['j_pick']; }
      return null;
    });
    const jackoOk = sawJackoPick && jp1.gauge.some(x => x.uid === 'j_pick');

    const eZo = new Engine('zato1', 'ryu', () => 0.5);
    eZo.silent = true;
    const zp1 = eZo.P('p1'), zp2 = eZo.P('p2');
    zp1.pos = 2; zp2.pos = 5;
    const zOppCard = mk('zato1', 'zato_oppose', 'zo1');
    const zGaugePick = mkBlank('p1', 'focus', 'z_pick');
    zp1.hand = [zOppCard, zGaugePick];
    eZo.playBoost(zp1, zp2, 'zo1', [], { direction: 'advance', handToGaugeUid: 'z_pick' });
    const zatoOpposeOk = zp1.gauge.some(x => x.uid === 'z_pick') && zp1.pos === 3;

    // 11. optional_opp_move: millia swing_braid & zato_pierce + zangief deferExceedPull
    const eSb = new Engine('millia', 'ryu', () => 0.5);
    eSb.silent = true;
    const mp1 = eSb.P('p1'), mp2 = eSb.P('p2');
    mp1.pos = 2; mp2.pos = 5;
    const sbCard = mk('millia', 'swing_braid', 'sb1');
    mp1.hand = [sbCard];
    eSb.playBoost(mp1, mp2, 'sb1', [], { pushPullDirection: 'skip' });
    const sbSkipOk = mp2.pos === 5;
    mp2.pos = 5;
    mp1.hand = [mk('millia', 'swing_braid', 'sb2')];
    eSb.playBoost(mp1, mp2, 'sb2', [], { pushPullDirection: 'pull' });
    const sbPullOk = mp2.pos === 4;

    const eZp = new Engine('zato1', 'ryu', () => 0.5);
    eZp.silent = true;
    const pp1 = eZp.P('p1'), pp2 = eZp.P('p2');
    pp1.pos = 2; pp2.pos = 3;
    pp1.hand = [mk('zato1', 'zato_pierce', 'zp1')];
    eZp.playBoost(pp1, pp2, 'zp1', [], { pushPullDirection: 'skip' });
    const zpSkipOk = pp2.pos === 3;
    pp1.hand = [mk('zato1', 'zato_pierce', 'zp2')];
    eZp.playBoost(pp1, pp2, 'zp2', [], { pushPullDirection: 'push' });
    const zpPushOk = pp2.pos === 4;

    const eZan = new Engine('zangief', 'ryu', () => 0.5);
    eZan.silent = true;
    const znRes = CHARACTERS.zangief.onExceed(eZan, eZan.P('p1'), eZan.P('p2'), { deferExceedPull: true });
    const zangiefOk = znRes && znRes.mayExceedPull === 2;

    // 12. 72-position Engine vs Preview reachability parity for gio_sol_nascente boost in play
    let gioMismatches = 0;
    const gioBoostCard = mk('giovanna', 'gio_sol_nascente', 'gsn_b');
    const gioStrikeCard = mk('giovanna', 'gg_grasp', 'gio_g'); // Range [1,1] -> with grantsBeforeClose:1 reaches dist 2
    for (let p1Pos = 0; p1Pos <= 8; p1Pos++) {
      for (let p2Pos = 0; p2Pos <= 8; p2Pos++) {
        if (p1Pos === p2Pos) continue;
        const eg = new Engine('giovanna', 'ryu', () => 0.5);
        eg.silent = true;
        const gp1 = eg.P('p1'), gp2 = eg.P('p2');
        gp1.pos = p1Pos; gp2.pos = p2Pos;
        gp1.boostsInPlay = [{ card: gioBoostCard, ownerId: 'p1' }];
        gp1.hand = [{ ...gioStrikeCard }];
        gp2.hand = [mkBlank('p2', 'block', 'rb1')];
        const info = eg.getInformationSet('p1');
        const prev = SimulateStrikePreview.run(info, gp1.hand[0], { oppCard: gp2.hand[0], isInitiator: true });
        const prevHits = !!(prev && prev.willWhiff === false);
        const startLife = gp2.life;
        eg.runStrikeAuto({
          initiator: 'p1',
          attackerSel: eg.resolveStrikeCardSelection(gp1, { type: 'hand', uid: 'gio_g' }),
          defenderSel: eg.resolveStrikeCardSelection(gp2, { type: 'hand', uid: 'rb1' }),
          gaugePay: { p1: false, p2: false },
        }, () => null);
        const engHits = gp2.life < startLife;
        if (prevHits !== engHits) gioMismatches++;
      }
    }

    return {
      wsDeclineOk, wsAcceptOk, kabariOk, noelValkOk, sickleOk, legacyOk,
      tagerAcOk, ragnaDsOk, chippOk, nuExceedOk, graveOk, ramOk, jackoOk,
      zatoOpposeOk, sbSkipOk, sbPullOk, zpSkipOk, zpPushOk, zangiefOk, gioMismatches,
    };
  })()`, ctx) as any;

  for (const [k, v] of Object.entries(res)) {
    if (k === 'gioMismatches') assert.equal(v, 0, 'gio_sol_nascente 72-position Preview vs Engine parity');
    else assert.equal(v, true, `Expected ${k} to be true`);
  }
});

