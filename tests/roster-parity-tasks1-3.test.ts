import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import {
  buildCardPoolFromRawData,
  buildOpponentBeliefForTier,
} from '../src/ai/layer1/index.ts';
import {
  canCardReachAtDist,
  enumerateActorStrikeActions,
  evaluatePostStrikeState,
  resolveStrikeYield,
  solveStrike,
} from '../src/ai/layer2/index.ts';
import type { EngineGlobals } from '../src/ai/worker/protocol.ts';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadFullGameSandbox(): {
  Engine: any;
  CHARACTERS: Record<string, any>;
  NORMALS: any[];
  GG_NORMALS?: any[];
  SimulateStrikePreview: any;
  PreviewMemo: any;
  resolveAIStrikeRequest: (...args: any[]) => any;
  adviseCurrentDecision: (...args: any[]) => any;
  evalCode: <T = any>(code: string) => T;
} {
  const sb: Record<string, any> = {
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
    RangeError,
    Promise,
    Float64Array,
    Int32Array,
    Uint8Array,
    Uint32Array,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    performance,
    setTimeout: () => 0,
    clearTimeout: () => {},
  };
  sb.window = sb;
  sb.self = sb;
  sb.globalThis = sb;
  const ctx = vm.createContext(sb);
  for (const mod of ['events.js', 'cards.js', 'engine.js', 'preview.js', 'native-ai.js', 'ai.js']) {
    const code = fs.readFileSync(path.join(rootDir, 'game', mod), 'utf8');
    vm.runInContext(code, ctx, { filename: mod });
  }
  vm.runInContext(
    `globalThis.CHARACTERS = CHARACTERS;
     globalThis.NORMALS = NORMALS;
     if (typeof GG_NORMALS !== "undefined") globalThis.GG_NORMALS = GG_NORMALS;
     globalThis.Engine = Engine;
     globalThis.SimulateStrikePreview = SimulateStrikePreview;
     globalThis.PreviewMemo = PreviewMemo;
     globalThis.findCharCard = function(charKey, cardKey) {
       const ch = CHARACTERS[charKey];
       const list = [...(ch.normals || NORMALS), ...(ch.specials || []), ...(ch.ultras || [])];
       return list.find(c => c && c.key === cardKey);
     };`,
    ctx,
  );
  return {
    Engine: ctx.Engine,
    CHARACTERS: ctx.CHARACTERS,
    NORMALS: ctx.NORMALS,
    GG_NORMALS: ctx.GG_NORMALS,
    SimulateStrikePreview: ctx.SimulateStrikePreview,
    PreviewMemo: ctx.PreviewMemo,
    resolveAIStrikeRequest: ctx.resolveAIStrikeRequest,
    adviseCurrentDecision: ctx.adviseCurrentDecision,
    evalCode: <T = any>(code: string): T => vm.runInContext(code, ctx) as T,
  };
}

function makeGauge(NORMALS: any[], count: number, prefix = 'g'): any[] {
  return Array.from({ length: count }, (_, i) => ({
    ...NORMALS[i % NORMALS.length],
    uid: `${prefix}_${i}`,
  }));
}

function makeCardByKey(CHARACTERS: Record<string, any>, NORMALS: any[], GG_NORMALS: any[] | undefined, charKey: string, cardKey: string, uid: string): any {
  const ch = CHARACTERS[charKey];
  const all = [...(ch.normals || NORMALS || GG_NORMALS || []), ...(ch.specials || []), ...(ch.ultras || [])];
  const found = all.find((c: any) => c && c.key === cardKey);
  assert.ok(found, `Card ${cardKey} must exist for ${charKey}`);
  return { ...found, uid };
}

test('Task 1: Strike Preview matches Engine resolution for Dan EX freeIfEmptyHand, Koryuken stochastic, Rashid Tailwind, Akuma POW, Platinum revive, and Tager gauge spend', () => {
  const G = loadFullGameSandbox();

  // 1. Dan EX haoh_gadouken freeIfEmptyHand with 2 copies in hand & 0 Gauge
  {
    const res = G.evalCode(`(() => {
      const e = new Engine('dan', 'ryu', { seed: 11 });
      const p1 = e.P('p1');
      const p2 = e.P('p2');
      p1.pos = 2; p2.pos = 4;
      p1.gauge = [];
      const h1 = findCharCard('dan', 'haoh_gadouken');
      const c1 = { ...h1, uid: 'h1' };
      const c2 = { ...h1, uid: 'h2' };
      p1.hand = [c1, c2];
      const exCard = e.buildExCard(c1, c2);
      const exGaugeCost = e.effectiveUltraGaugeCost(p1, exCard);
      const canPayEx = e.canPayStrikeCard(p1, c1, { isEX: true, secondCard: c2 });
      const infoSet = e.getInformationSet('p1');
      const evalMap = PreviewMemo.evaluateHand(infoSet, p1.hand, e, p1, { isInitiator: true });
      const entry = evalMap.get('h1');
      return { exGaugeCost, canPayEx, exPlayable: !!(entry && entry.exPlayable), exWillWhiff: entry && entry.ex ? entry.ex.willWhiff : null };
    })()`);
    assert.equal(res.exGaugeCost, 0);
    assert.equal(res.canPayEx, true);
    assert.equal(res.exPlayable, true);
    assert.equal(res.exWillWhiff, false);
  }

  // 2. Dan koryuken marks hasStochasticVariance when deck is empty/uncertain
  {
    const res = G.evalCode(`(() => {
      const e = new Engine('dan', 'ryu', { seed: 12 });
      const p1 = e.P('p1');
      p1.pos = 3; e.P('p2').pos = 4;
      p1.deck = [];
      p1.discard = [];
      const koryu = { ...findCharCard('dan', 'koryuken'), uid: 'k1' };
      p1.hand = [koryu];
      const infoSet = e.getInformationSet('p1');
      const pv = SimulateStrikePreview.run(infoSet, koryu, { isEX: false, isInitiator: true });
      return { hasStochasticVariance: pv.hasStochasticVariance, willWhiff: pv.willWhiff };
    })()`);
    assert.equal(res.hasStochasticVariance, true);
    assert.equal(res.willWhiff, false);
  }

  // 3. Rashid Tailwind pathEntersOrCrosses & post-hit push POW retention
  {
    const res = G.evalCode(`(() => {
      const e = new Engine('rashid', 'ryu', { seed: 13 });
      const p1 = e.P('p1');
      const p2 = e.P('p2');
      p1.pos = 1; p2.pos = 5;
      p1.whirlwindPos = 2; // P1 enters/crosses Whirlwind on Assault (Advance 2 -> pos 3 (+1 Tailwind))
      const assault = { ...NORMALS.find(c => c.key === 'assault'), uid: 'a1' };
      p1.hand = [assault];
      const pv = SimulateStrikePreview.run(e.getInformationSet('p1'), assault, { isEX: false, isInitiator: true });

      // Post-hit Whirlwind POW retention when Whirlwind starts on opponent's space before Hit push
      const e2 = new Engine('rashid', 'ryu', { seed: 14 });
      const q1 = e2.P('p1');
      const q2 = e2.P('p2');
      q1.pos = 2; q2.pos = 4;
      q1.whirlwindPos = 4; // Before: Advance 1 puts q1 at pos 3 (dist 1, no cross), Hit pushes q2 off pos 4
      const spin = { ...findCharCard('rashid', 'rashid_spinning_mixer'), uid: 'sm1' };
      q1.hand = [spin];
      const pvSpin = SimulateStrikePreview.run(e2.getInformationSet('p1'), spin, { isEX: false, isInitiator: true });
      return { assaultBeforeSpace: pv.postBeforeSpace, assaultWhiff: pv.willWhiff, spinPow: pvSpin.effectiveStats.pow, baseSpinPow: spin.pow };
    })()`);
    assert.equal(res.assaultBeforeSpace, 4);
    assert.equal(res.assaultWhiff, false);
    assert.equal(res.spinPow, res.baseSpinPow + 1);
  }

  // 4. Akuma Demon Armageddon doubles positive boost POW modifiers
  {
    const res = G.evalCode(`(() => {
      const e = new Engine('akuma', 'ryu', { seed: 15 });
      const p1 = e.P('p1');
      p1.pos = 3; e.P('p2').pos = 4;
      const zBoost = { ...findCharCard('akuma', 'zugaihasatsu'), uid: 'b1' };
      p1.boostsInPlay = [{ card: zBoost }]; // +2 POW
      const strike = { ...findCharCard('akuma', 'demon_armageddon'), uid: 'da1' };
      p1.hand = [strike];
      p1.gauge = Array.from({ length: 4 }, (_, i) => ({ ...NORMALS[0], uid: 'g' + i }));
      const pv = SimulateStrikePreview.run(e.getInformationSet('p1'), strike, { isEX: false, isInitiator: true });
      return { pow: pv.effectiveStats.pow, basePow: strike.pow };
    })()`);
    assert.equal(res.pow, res.basePow + 4);
  }

  // 5. Platinum Miracle Jeanne revives best continuous boost from discard BEFORE stats compute
  {
    const res = G.evalCode(`(() => {
      const e = new Engine('platinum', 'ryu', { seed: 16 });
      const p1 = e.P('p1');
      p1.pos = 3; e.P('p2').pos = 4;
      const ch = CHARACTERS.platinum;
      const powBoost = { ...[...(ch.specials || []), ...(ch.ultras || []), ...NORMALS].find(c => c.boost && c.boost.continuous && c.boost.statMods && c.boost.statMods.pow > 0), uid: 'sw1' };
      p1.discard = [powBoost];
      const mj = { ...findCharCard('platinum', 'plat_miracle_jeanne'), uid: 'mj1' };
      p1.gauge = [{ ...NORMALS[0], uid: 'g1' }, { ...NORMALS[1], uid: 'g2' }];
      p1.hand = [mj];
      const pv = SimulateStrikePreview.run(e.getInformationSet('p1'), mj, { isEX: false, isInitiator: true });
      return { pow: pv.effectiveStats.pow, basePow: mj.pow, boostPow: powBoost.boost.statMods.pow || 0 };
    })()`);
    assert.ok(res.pow >= res.basePow + res.boostPow, 'Miracle Jeanne preview should reflect revived boost stats');
  }

  // 6. Tager Genesic Emerald Tager Buster subtracts Ultra Gauge cost BEFORE computing spdPerGaugeCard
  {
    const res = G.evalCode(`(() => {
      const e = new Engine('tager', 'ryu', { seed: 17 });
      const p1 = e.P('p1');
      p1.pos = 3; e.P('p2').pos = 4;
      const ultra = { ...findCharCard('tager', 'tager_genesic_emerald_tager_buster'), uid: 'u1' };
      p1.hand = [ultra];
      p1.gauge = Array.from({ length: 4 }, (_, i) => ({ ...NORMALS[0], uid: 'g' + i }));
      const pv = SimulateStrikePreview.run(e.getInformationSet('p1'), ultra, { isEX: false, isInitiator: true });
      return { spd: pv.effectiveStats.spd, baseSpd: ultra.spd, ultraCost: ultra.gaugeCost };
    })()`);
    assert.equal(res.spd, res.baseSpd + (4 - res.ultraCost));
  }
});

test('Task 2: Mid-strike yield parity across resolveStrikeYield, resolveAIStrikeRequest, adviseCurrentDecision, and ui.js gating', () => {
  const G = loadFullGameSandbox();

  // 1. resolveStrikeYield: named_choice_effect handles 'close' movement when out of range
  {
    const e = new G.Engine('noel', 'ryu', { seed: 21 });
    const p1 = e.P('p1');
    const p2 = e.P('p2');
    p1.pos = 1;
    p2.pos = 6; // dist 5
    const ans = resolveStrikeYield(
      e,
      {
        type: 'named_choice_effect',
        playerId: 'p1',
        cardName: 'Assault Through',
        cardRange: [1, 2],
        timing: 'before',
        options: [
          { key: 'close', label: 'Close 3' },
          { key: 'retreat', label: 'Retreat 2' },
        ],
      },
      G.CHARACTERS,
    );
    assert.equal(ans, 'close');
  }

  // 2. resolveStrikeYield: self_move avoids rangeImmuneRanges and side-swap miss when hitting
  {
    const e = new G.Engine('raiden', 'ryu', { seed: 22 });
    const p1 = e.P('p1');
    const p2 = e.P('p2');
    p1.pos = 2;
    p2.pos = 4;
    p2.boostsInPlay = [{ card: { key: 'imm_test', name: 'Imm', boost: { rangeImmuneRanges: [1] } } }];
    const picked = resolveStrikeYield(
      e,
      {
        type: 'self_move',
        playerId: 'p1',
        timing: 'before',
        spaces: [2, 3, 5],
        defaultSpace: 2,
        selfPos: 2,
        opponentPos: 4,
        cardRange: [1, 2],
      },
      G.CHARACTERS,
    );
    assert.equal(picked, 2);

    p2.boostsInPlay = [];
    const noSwapPick = resolveStrikeYield(
      e,
      {
        type: 'self_move',
        playerId: 'p1',
        timing: 'before',
        spaces: [3, 5], // sp 3 = dist 1 (no swap); sp 5 = dist 1 (side swap!)
        defaultSpace: 3,
        selfPos: 2,
        opponentPos: 4,
        cardRange: [1, 2],
        selfCannotHitIfSideSwap: true,
      },
      G.CHARACTERS,
    );
    assert.equal(noSwapPick, 3);
  }

  // 3. resolveAIStrikeRequest + adviseCurrentDecision parity for the 5 newly covered yield types
  {
    const e = new G.Engine('rashid', 'ryu', { seed: 23 });
    const p1 = e.P('p1');
    const p2 = e.P('p2');
    p1.pos = 2; p2.pos = 4;
    p1.hand = [makeCardByKey(G.CHARACTERS, G.NORMALS, G.GG_NORMALS, 'rashid', 'assault', 'h1')];
    p1.gauge = makeGauge(G.NORMALS, 3, 'g');

    assert.equal(
      G.resolveAIStrikeRequest({ type: 'wind_enhanced_choice', hasCritical: true }, () => 0.5, 0, { dist: 2 }),
      true,
    );
    assert.equal(
      G.resolveAIStrikeRequest({ type: 'place_whirlwind', validSpaces: [0, 3, 4], opponentPos: 4 }, () => 0.5, 0, { myPos: 2, oppPos: 4 }),
      3,
    );
    assert.equal(
      G.resolveAIStrikeRequest({ type: 'altair_consume_whirlwind' }, () => 0.5, 0, { dist: 2 }),
      true,
    );
    const scorpImm = G.resolveAIStrikeRequest(
      { type: 'scorpion_exceed_pull_choice', defenderImmune: true, pullAmount: 1 },
      () => 0.5,
      0,
      { hand: p1.hand, gauge: p1.gauge, dist: 3 },
    );
    assert.equal(Array.isArray(scorpImm?.uids) && scorpImm.uids.length, 0);

    const gsAmt = G.resolveAIStrikeRequest(
      { type: 'gauge_spend_scaling', cardKey: 'chipp_zansei_rouga', max: 4, effect: 'advance', perGauge: 3, powPerGauge: 1 },
      () => 0.5,
      0,
      { hand: p1.hand, gauge: p1.gauge, gaugeCount: 3, dist: 5, myPos: 1, oppPos: 6, characterKey: 'chipp', myLife: 30, oppLife: 10 },
    );
    assert.ok(gsAmt >= 1, 'gauge_spend_scaling should spend Gauge to advance into range');

    const reqs: Array<[any, string]> = [
      [{ type: 'wind_enhanced_choice', hasCritical: true }, 'mid_wind_enhanced'],
      [{ type: 'place_whirlwind', validSpaces: [2, 3], opponentPos: 4 }, 'mid_place_whirlwind'],
      [{ type: 'altair_consume_whirlwind' }, 'mid_altair_consume_whirlwind'],
      [{ type: 'gauge_spend_scaling', cardKey: 'chipp_zansei_rouga', max: 4, effect: 'advance', perGauge: 3, powPerGauge: 1 }, 'mid_gauge_spend_scaling'],
      [{ type: 'scorpion_exceed_pull_choice', pullAmount: 1, cardName: 'Scorpion Spear' }, 'mid_scorpion_exceed_pull'],
    ];
    for (const [req, expectedExecKind] of reqs) {
      const advice = G.adviseCurrentDecision({
        mode: 'strike_request',
        meFull: p1,
        oppPublic: e.getInformationSet('p1').opponent,
        engine: e,
        sel: { request: req, resolvingCard: p1.hand[0] },
      });
      assert.equal(advice.exec.kind, expectedExecKind);
    }
  }

  // 4. Static regression guard in game/ui.js: pendingFreeCritical is gated on isInitiator / iInitiated
  {
    const uiSrc = fs.readFileSync(path.join(rootDir, 'game', 'ui.js'), 'utf8');
    assert.ok(uiSrc.includes('isInitiator && this.pendingFreeCritical'), 'Human confirmStrikeChoice must gate pendingFreeCritical on isInitiator');
    assert.ok(uiSrc.includes('iInitiated && this.pendingFreeCritical'), 'CPU confirmStrikeChoice must gate pendingFreeCritical on iInitiated');
    assert.ok(uiSrc.includes('oppBoostMods: boostModsFromKeys(oppPublicFallback.boostKeys)'), 'Worker resolveStrikeYield fallback must pass full ctx');
  }
});

test('Task 3: All 63 fighters pass Layer 1 CardPool.canReach vs Layer 2 canCardReachAtDist parity, Dan EX, MK/Astral beliefs, and solveStrike antisymmetry', () => {
  const G = loadFullGameSandbox();
  const globals: EngineGlobals = {
    Engine: G.Engine,
    CHARACTERS: G.CHARACTERS,
    NORMALS: G.NORMALS,
    GG_NORMALS: G.GG_NORMALS,
  };
  const charKeys = Object.keys(G.CHARACTERS);
  assert.equal(charKeys.length, 63, 'Expected full 63-fighter roster');

  const gaugeValues = [0, 1, 3];
  for (const ck of charKeys) {
    const ch = G.CHARACTERS[ck];
    const pool = buildCardPoolFromRawData(ch, G.NORMALS);
    const expectedDeckSize = 16 + [...(ch.specials || []), ...(ch.ultras || [])]
      .filter((c: any) => !c.isAstral && !c.isFatality && c.key !== 'hc_deus_ex_machina')
      .reduce((s: number, c: any) => s + (c.copies || 2), 0);
    assert.equal(pool.totalInitialDeckCopies, expectedDeckSize, `${ck} CardPool must have ${expectedDeckSize} main deck cards`);

    const normals = ch.normals || G.NORMALS;
    const allCards = [...normals, ...(ch.specials || []), ...(ch.ultras || [])];

    for (const exceeded of [false, true]) {
      const myPos = 3;
      for (const dist of [1, 2, 3, 4, 5, 6]) {
        const oppPos = myPos + dist <= 8 ? myPos + dist : myPos - dist;
        for (const gauge of gaugeValues) {
          for (const ex of [false, true]) {
            const pState: any = {
              pos: myPos,
              exceeded,
              gauge: makeGauge(normals, gauge, 'g'),
              boostsInPlay: [],
              fuhaCards: ch.hasFuha ? [{ ...normals[0], uid: 'f1' }] : [],
              kunai: ch.hasKunai ? 3 : 0,
              whirlwindPos: ch.key === 'rashid' ? myPos + 1 : null,
            };
            const oState: any = { pos: oppPos, boostsInPlay: [] };
            const reachOpts = {
              isInitiating: true,
              oppExceeded: exceeded,
              oppGaugeCount: gauge,
              oppHandCount: 1,
              attackerPos: myPos,
              defenderPos: oppPos,
              oppPos: myPos,
              ourPos: oppPos,
              oppFuhaCount: ch.hasFuha ? 1 : 0,
              oppKunai: ch.hasKunai ? 3 : 0,
              oppWhirlwindPos: pState.whirlwindPos,
              oppBoostCount: 0,
            };

            for (const c of allCards) {
              if (!pool.hasKey(c.key)) continue;
              const desc = pool.getByKey(c.key);
              const l1 = pool.canReach(desc, dist, reachOpts);
              const l2 = canCardReachAtDist(c, dist, pState, oState, ch, undefined, true);
              assert.equal(
                l1,
                l2,
                `Reach mismatch for ${ck}.${c.key} (exc=${exceeded}, dist=${dist}, gauge=${gauge}): L1=${l1} vs L2=${l2}`,
              );
            }
            if (ex) {
              // Ensure gauge loop covers ex variants only once
              break;
            }
          }
        }
      }
    }
  }

  // Verify Dan EX freeIfEmptyHand in enumerateActorStrikeActions
  {
    const e = new G.Engine('dan', 'ryu', { seed: 31 });
    const p1 = e.P('p1');
    const p2 = e.P('p2');
    p1.pos = 2; p2.pos = 4;
    p1.gauge = [];
    const h = makeCardByKey(G.CHARACTERS, G.NORMALS, G.GG_NORMALS, 'dan', 'haoh_gadouken', 'h1');
    const h2 = { ...h, uid: 'h2' };
    p1.hand = [h, h2];
    const actions = enumerateActorStrikeActions(e, 'p1', 'p1', globals);
    const danEx = actions.find((a) => a.kind === 'ex' && a.cardKey === 'haoh_gadouken');
    assert.ok(danEx, 'Dan should legally enumerate EX haoh_gadouken with 2 cards and 0 Gauge');
    assert.equal(danEx!.gaugeCost, 0);
  }

  // Verify Mortal Kombat Fatality & Happy Chaos Deus Ex Machina special zone conservation
  for (const state of ['removed', 'in_hand'] as const) {
    const e = new G.Engine('ryu', 'scorpion', { seed: 32 });
    const p2 = e.P('p2');
    p2.fatalityState = state;
    if (state === 'removed') {
      assert.ok(p2.fatalityCard, 'scorpion should start with a fatalityCard');
    } else {
      const f = p2.fatalityCard;
      p2.fatalityCard = null;
      p2.hand.push(f);
    }
    const { pool, belief } = buildOpponentBeliefForTier(e.getInformationSet('p1'), globals, 'bayesian');
    assert.equal(pool.totalInitialDeckCopies, 30);
    belief.assertInvariants();
  }
  {
    const e = new G.Engine('ryu', 'happychaos', { seed: 33 });
    const p2 = e.P('p2');
    const ch = G.CHARACTERS.happychaos;
    const deus = [...(ch.specials || []), ...(ch.ultras || [])].find((c: any) => c.key === 'hc_deus_ex_machina');
    if (deus) {
      p2.hand.push({ ...deus, uid: 'deus1' });
      const { pool, belief } = buildOpponentBeliefForTier(e.getInformationSet('p1'), globals, 'bayesian');
      assert.equal(pool.totalInitialDeckCopies, 30);
      belief.assertInvariants();
    }
  }

  // Verify solveStrike finite equilibrium and strict IEEE-754 antisymmetry across tricky characters
  for (const ck of ['taokaka', 'hakumen', 'tager', 'chipp', 'platinum', 'ragna', 'cviper', 'rashid', 'scorpion', 'axl', 'dhalsim', 'dan']) {
    const e = new G.Engine(ck, 'ryu', { seed: 41 });
    e.P('p1').pos = 2;
    e.P('p2').pos = 4;
    e.P('p1').hand = e.P('p1').deck.splice(0, 5);
    e.P('p1').gauge = e.P('p1').deck.splice(0, 2);
    e.P('p2').hand = e.P('p2').deck.splice(0, 5);
    e.P('p2').gauge = e.P('p2').deck.splice(0, 2);
    const info = e.getInformationSet('p1');
    const eq = solveStrike(info, globals, { maxIterations: 32, sampleCount: 2, beliefMode: 'bayesian' });
    assert.ok(Number.isFinite(eq.gameValue), `${ck} solveStrike value must be finite`);
    assert.ok(eq.actions.length > 0, `${ck} solveStrike actions must be non-empty`);

    const v1 = evaluatePostStrikeState(e, 'p1', 'p1', G.CHARACTERS);
    const v2 = evaluatePostStrikeState(e, 'p2', 'p1', G.CHARACTERS);
    assert.equal(v1 + v2, 0, `${ck} evaluatePostStrikeState must be strictly antisymmetric (${v1} vs ${v2})`);
  }
});
