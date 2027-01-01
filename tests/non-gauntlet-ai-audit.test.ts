import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import {
  canCardReachAtDist,
  canCardReachAtDistWithSetOption,
  getBoostEffectSummary,
  scoreContinuousBoostCard,
} from '../src/ai/calibration/features.ts';
import { buildCardPoolFromRawData } from '../src/ai/layer1/roster-adapter.ts';
import { enumerateActorStrikeActions } from '../src/ai/layer2/strike-resolver.ts';
import { resolveStrikeYield } from '../src/ai/layer2/yield-policy.ts';
import {
  buildCanonicalBoostChoice,
  enumerateCanonicalNeutralMacros,
  estimateQuickBoostValue,
} from '../src/ai/layer3/force-pruner.ts';
import {
  evaluateNeutralState,
  getPositioningTextFlags,
  getPublicThreatProfile,
  scoreNeutralActionQuick,
  scoreOpponentBoostCounterplay,
} from '../src/ai/layer3/neutral-evaluator.ts';
import { evaluateRelativePosition } from '../src/ai/layer2/position-kernel.ts';
import { resolveCharacterPersona } from '../src/ai/layer3/persona.ts';
import { createModernAiPolicy } from '../src/ai/layer3/policy.ts';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadHeadlessGlobals() {
  const sb: Record<string, any> = {
    console, Math, Date, Set, Map, Array, Object, Number, String, Boolean, RegExp, JSON,
    Error, TypeError, RangeError, Promise, Float64Array, Uint8Array, parseInt, parseFloat, isNaN, isFinite,
    performance, setTimeout: () => 0, clearTimeout: () => {},
  };
  sb.globalThis = sb;
  const ctx = vm.createContext(sb);
  for (const mod of ['events.js', 'cards.js', 'engine.js', 'preview.js', 'native-ai.js', 'ai.js']) {
    const code = fs.readFileSync(path.join(rootDir, 'game', mod), 'utf8');
    vm.runInContext(code, ctx, { filename: mod });
  }
  vm.runInContext(
    'globalThis.CHARACTERS = CHARACTERS; globalThis.NORMALS = NORMALS; if (typeof GG_NORMALS !== "undefined") globalThis.GG_NORMALS = GG_NORMALS; globalThis.Engine = Engine; globalThis.SimulateStrikePreview = SimulateStrikePreview;',
    ctx,
  );
  return {
    Engine: ctx.Engine,
    CHARACTERS: ctx.CHARACTERS,
    NORMALS: ctx.NORMALS,
    GG_NORMALS: ctx.GG_NORMALS,
    SimulateStrikePreview: ctx.SimulateStrikePreview,
  };
}

function findCard(CHARACTERS: Record<string, any>, fighterKey: string, cardKey: string): any {
  const ch = CHARACTERS[fighterKey];
  assert.ok(ch, `Missing character ${fighterKey}`);
  const card = ch.specials.find((c: any) => c.key === cardKey);
  assert.ok(card, `Missing card ${fighterKey}.${cardKey}`);
  return card;
}

function makeGauge(NORMALS: any, count: number): any[] {
  return Array.from({ length: count }, (_, i) => ({ ...NORMALS[i % NORMALS.length], uid: `g_${i}` }));
}

function engineReaches(
  Engine: any,
  CHARACTERS: Record<string, any>,
  NORMALS: any,
  fighterKey: string,
  card: any,
  p1Pos: number,
  p2Pos: number,
  gaugeCount: number,
  exceeded: boolean,
  isInit: boolean,
): boolean {
  const optMoves = card.hooks?.beforeInteractiveMove;
  const trySpaces = optMoves?.kind === 'advance'
    ? Array.from({ length: (optMoves.max ?? 2) - (optMoves.min ?? 0) + 1 }, (_, i) => (optMoves.min ?? 0) + i)
    : [null];
  const tryRetreats = card.hooks?.optionalRetreat ? [false, true] : [false];
  const tryDirs = optMoves?.kind === 'push_or_pull' ? ['advance', 'retreat'] : [null];

  for (const advIdx of trySpaces) {
    for (const optRet of tryRetreats) {
      for (const graspDir of tryDirs) {
        const eng = new Engine(fighterKey, 'ryu', { silent: true, seed: 1 });
        const p1 = eng.P('p1');
        const p2 = eng.P('p2');
        p1.pos = p1Pos;
        p2.pos = p2Pos;
        p1.exceeded = exceeded;
        p1.gauge = makeGauge(NORMALS, gaugeCount);
        p1.hand = [{ ...NORMALS[0], uid: 'h0' }, { ...NORMALS[1], uid: 'h1' }];
        const atk = { ...card, uid: 'atk_1' };
        const dummyDef = { key: 'dummy_def', name: 'Dummy', type: 'normal', range: [8, 8], pow: 0, spd: -5, arm: 0, grd: 0, alwaysMiss: true, uid: 'def_1' };
        const gen = eng.resolveStrikeSteps({
          initiator: isInit ? 'p1' : 'p2',
          attackerSel: isInit ? { card: atk } : { card: dummyDef },
          defenderSel: isInit ? { card: dummyDef } : { card: atk },
        });
        let step = gen.next();
        while (!step.done) {
          const req = step.value;
          let ans: any = null;
          if (req && req.type === 'optional_retreat') ans = optRet;
          else if (req && req.type === 'self_move') {
            if (advIdx != null && req.stepBySpace) {
              const found = Object.entries(req.stepBySpace).find(([, s]) => s === advIdx);
              ans = found ? Number(found[0]) : req.defaultSpace;
            } else {
              ans = req.defaultSpace;
            }
          } else if (req && req.type === 'grasp_move') {
            ans = { direction: graspDir || 'advance', amount: req.max ?? 2 };
          } else if (req && req.type === 'optional_force_pow') {
            ans = [];
          } else if (req && req.type === 'named_choice_effect') {
            ans = null;
          }
          step = gen.next(ans);
        }
        if (p2.life < 30) return true;
      }
    }
  }
  return false;
}

test('Wave 1 (A1): Innate-only setTimeOption is disabled while Exceeded on jin, noel, nu13, and tager', () => {
  const { Engine, CHARACTERS, NORMALS } = loadHeadlessGlobals();
  for (const fk of ['jin', 'noel', 'nu13', 'tager']) {
    const eng = new Engine(fk, 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1');
    p1.gauge = makeGauge(NORMALS, 4);
    p1.hand = [{ ...NORMALS[0], uid: 'h0' }, { ...NORMALS[1], uid: 'h1' }];
    const card = { ...NORMALS[0], uid: 'atk' };

    p1.exceeded = false;
    assert.ok(eng.setTimeOptionFor(p1, card, true), `${fk} Innate should offer setTimeOption`);
    p1.exceeded = true;
    assert.equal(eng.setTimeOptionFor(p1, card, true), null, `${fk} Exceeded must NOT offer Innate-only setTimeOption`);
  }

  // Dual-mode setTimeOption fighters remain active while Exceeded
  for (const fk of ['anji', 'may', 'ramlethal']) {
    const eng = new Engine(fk, 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1');
    p1.hand = [{ ...NORMALS[0], uid: 'h0' }, { ...NORMALS[1], uid: 'h1' }, { ...NORMALS[2], uid: 'h2' }];
    p1.exceeded = true;
    assert.ok(eng.setTimeOptionFor(p1, { ...NORMALS[0], uid: 'atk' }, true), `${fk} Exceeded must keep its dual-side setTimeOption`);
  }
});

test('Wave 1 (A2): rangeMinBonus and setOptionRangeMinBonus shift min range across Engine, Preview, and AI', () => {
  const { Engine, CHARACTERS, NORMALS, SimulateStrikePreview } = loadHeadlessGlobals();

  // Nu-13 Innate +3~4 RNG turns [1,1] into [4,5]
  {
    const eng = new Engine('nu13', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.exceeded = false;
    p1.hand = [{ ...NORMALS[0], uid: 'h0' }, { ...NORMALS[1], uid: 'h1' }];
    const sc = findCard(CHARACTERS, 'nu13', 'nu_spike_chaser'); // [1,1]
    assert.equal(canCardReachAtDistWithSetOption(sc, 4, p1, p2, CHARACTERS.nu13, 1, 0, true), true);
    assert.equal(canCardReachAtDistWithSetOption(sc, 5, p1, p2, CHARACTERS.nu13, 1, 0, true), true);
    assert.equal(canCardReachAtDistWithSetOption(sc, 2, p1, p2, CHARACTERS.nu13, 1, 0, true), false);
    assert.equal(canCardReachAtDistWithSetOption(sc, 3, p1, p2, CHARACTERS.nu13, 1, 0, true), false);

    // Engine enforcement at dist 2 (must miss with +3~4 RNG)
    p1.pos = 0; p2.pos = 2;
    eng.applySetTimeOption(p1, p2, sc, ['h0']);
    assert.equal(p1.strikeState.setOptionRangeMinBonus, 3);
    assert.equal(p1.strikeState.setOptionRangeBonus, 4);
    const dummyDef = { key: 'dummy_def', name: 'Dummy', type: 'normal', range: [8, 8], pow: 0, spd: -5, arm: 0, grd: 0, alwaysMiss: true, uid: 'd1' };
    const gen = eng.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: { ...sc, uid: 'a1' } }, defenderSel: { card: dummyDef } });
    let s = gen.next();
    while (!s.done) s = gen.next(null);
    assert.equal(p2.life, 30, 'Nu-13 Innate +3~4 RNG must miss at dist 2 on a [1,1] attack');
  }

  // nu_spike_chaser boost [-2~0 RNG] lets nu_legacy_edge ([4,8]) hit dist 2
  {
    const eng = new Engine('nu13', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 0; p2.pos = 2;
    p1.boostsInPlay = [{ card: findCard(CHARACTERS, 'nu13', 'nu_spike_chaser'), ownerId: 'p1' }];
    const legacy = findCard(CHARACTERS, 'nu13', 'nu_legacy_edge');
    assert.equal(canCardReachAtDist(legacy, 2, p1, p2, CHARACTERS.nu13, undefined, true), true);
    const prev = SimulateStrikePreview.run(eng.getInformationSet('p1'), legacy, { isInitiator: true });
    assert.equal(prev.willWhiff, false);
  }

  // plat_cure_dot_typhoon boost [+1~2 RNG] shifts [1,1] to [2,3]
  {
    const eng = new Engine('platinum', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    const cdt = findCard(CHARACTERS, 'platinum', 'plat_cure_dot_typhoon');
    const mami = { ...findCard(CHARACTERS, 'platinum', 'plat_happy_magicka'), range: [1, 1] };
    p1.pos = 0; p2.pos = 1;
    p1.boostsInPlay = [{ card: cdt, ownerId: 'p1' }];
    assert.equal(canCardReachAtDist(mami, 1, p1, p2, CHARACTERS.platinum, undefined, true), false);
    assert.equal(canCardReachAtDist(mami, 2, p1, p2, CHARACTERS.platinum, undefined, true), true);
    assert.equal(canCardReachAtDist(mami, 3, p1, p2, CHARACTERS.platinum, undefined, true), true);
  }
});

test('Wave 1 (A3, A4): conditional triggersStrike Boosts and nu_calamity_sword deck shuffle', () => {
  const { Engine, CHARACTERS, NORMALS } = loadHeadlessGlobals();

  // tao_trick_edge only triggersStrike at Range 1
  {
    const eng = new Engine('taokaka', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 0; p2.pos = 4;
    const te = { ...findCard(CHARACTERS, 'taokaka', 'tao_trick_edge'), uid: 'te1' };
    p1.hand = [te, { ...NORMALS[0], uid: 'f1' }];
    const rFar = eng.playBoost(p1, p2, 'te1', ['f1'], null);
    assert.equal(rFar.triggersStrike, false, 'Trick Edge boost at Range 4 must not trigger Strike');

    const te2 = { ...findCard(CHARACTERS, 'taokaka', 'tao_trick_edge'), uid: 'te2' };
    p1.pos = 3; p2.pos = 4;
    p1.hand = [te2, { ...NORMALS[0], uid: 'f2' }];
    const rClose = eng.playBoost(p1, p2, 'te2', ['f2'], null);
    assert.equal(rClose.triggersStrike, true, 'Trick Edge boost at Range 1 must trigger Strike');
  }

  // nu_sword_summoner only triggersStrike if post-retreat range is 4-5
  {
    const eng = new Engine('nu13', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 4; p2.pos = 5; // dist 1 -> retreats 2 -> dist 3 (no Strike)
    const ss1 = { ...findCard(CHARACTERS, 'nu13', 'nu_sword_summoner'), uid: 'ss1' };
    p1.hand = [ss1];
    assert.equal(eng.playBoost(p1, p2, 'ss1', [], null).triggersStrike, false);

    p1.pos = 4; p2.pos = 6; // dist 2 -> retreats 2 -> dist 4 (Strike!)
    const ss2 = { ...findCard(CHARACTERS, 'nu13', 'nu_sword_summoner'), uid: 'ss2' };
    p1.hand = [ss2];
    assert.equal(eng.playBoost(p1, p2, 'ss2', [], null).triggersStrike, true);
  }

  // nu_calamity_sword shuffles deck and clears knownDeckTop/knownDeckBottom
  {
    const eng = new Engine('nu13', 'ryu', { silent: true, seed: 7 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    const cs = { ...findCard(CHARACTERS, 'nu13', 'nu_calamity_sword'), uid: 'cs1' };
    const f1 = { ...NORMALS[0], uid: 'f1' };
    const f2 = { ...NORMALS[1], uid: 'f2' };
    p1.hand = [cs, f1, f2, ...Array.from({ length: 5 }, (_, i) => ({ ...NORMALS[i % NORMALS.length], uid: `oh_${i}` }))];
    p1.deck = Array.from({ length: 12 }, (_, i) => ({ ...NORMALS[i % NORMALS.length], uid: `od_${i}` }));
    p1.knownDeckTop = ['od_11'];
    p1.knownDeckBottom = ['od_0'];
    eng.playBoost(p1, p2, 'cs1', ['f1', 'f2'], null);
    assert.equal(p1.hand.length, 5);
    assert.equal(p1.knownDeckTop.length, 0);
    assert.equal(p1.knownDeckBottom.length, 0);
    const allReturned = p1.hand.every((c: any) => String(c.uid).startsWith('oh_'));
    assert.equal(allReturned, false, 'Calamity Sword must actually shuffle deck before drawing 5');
  }
});

test('Wave 1 (A5, A6, A7, A8): Platinum interactive Advance/Push-or-Pull, Boost timing, Miracle Jeanne, empty Cleanup, and Tao Slashy Slashy draw', () => {
  const { Engine, CHARACTERS, NORMALS, SimulateStrikePreview } = loadHeadlessGlobals();

  // A5: plat_dramatic_sammy & plat_cure_dot_typhoon offer Advance 1-2 and connect at Range 1
  for (const key of ['plat_dramatic_sammy', 'plat_cure_dot_typhoon']) {
    const eng = new Engine('platinum', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 0; p2.pos = 1;
    p1.gauge = makeGauge(NORMALS, 4);
    const card = { ...findCard(CHARACTERS, 'platinum', key), uid: 'c1' };
    const dummyDef = { key: 'dummy_def', name: 'Dummy', type: 'normal', range: [8, 8], pow: 0, spd: -5, arm: 0, grd: 0, alwaysMiss: true, uid: 'd1' };
    const gen = eng.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card }, defenderSel: { card: dummyDef } });
    let s = gen.next();
    assert.equal(s.value?.type, 'self_move', `${key} must yield self_move`);
    // Choose 1-space advance (crosses past 1 to space 2, keeping Range 1)
    s = gen.next(2);
    while (!s.done) s = gen.next(null);
    assert.ok(p2.life < 30, `${key} must hit at Range 1 with Advance 1`);
  }

  // A6: plat_mystique_momo pulls in Before (not on play); plat_dream_sally draws on onEndOfStrike (not on play)
  {
    const eng = new Engine('platinum', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 0; p2.pos = 5;
    const momo = { ...findCard(CHARACTERS, 'platinum', 'plat_mystique_momo'), uid: 'mm1' };
    p1.hand = [momo];
    eng.playBoost(p1, p2, 'mm1', [], null);
    assert.equal(p2.pos, 5, 'Mystique Momo boost must NOT pull immediately on play');
    assert.ok(scoreContinuousBoostCard(momo) > 0, 'Mystique Momo continuous boost must score > 0');

    const eng2 = new Engine('platinum', 'ryu', { silent: true, seed: 1 });
    const q1 = eng2.P('p1'), q2 = eng2.P('p2');
    const ds = { ...findCard(CHARACTERS, 'platinum', 'plat_dream_sally'), uid: 'ds1' };
    q1.hand = [ds];
    eng2.playBoost(q1, q2, 'ds1', [], null);
    assert.equal(q1.hand.length, 0, 'Dream Sally boost must NOT draw immediately on play');
    q1.boostsInPlay[0].card.boost.onEndOfStrike(eng2, q1, q2);
    assert.equal(q1.hand.length, 1, 'Dream Sally boost must draw on onEndOfStrike');
  }

  // A6: plat_miracle_jeanne sustains all boosts via _sustainOnce and logs (Miracle Jeanne)
  {
    const eng = new Engine('platinum', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 1; p2.pos = 3;
    p1.gauge = makeGauge(NORMALS, 4);
    p1.discard = [{ ...findCard(CHARACTERS, 'platinum', 'plat_happy_magicka'), uid: 'hm1' }];
    const mj = { ...findCard(CHARACTERS, 'platinum', 'plat_miracle_jeanne'), uid: 'mj1' };
    const dummyDef = { key: 'dummy_def', name: 'Dummy', type: 'normal', range: [8, 8], pow: 0, spd: -5, arm: 0, grd: 0, alwaysMiss: true, uid: 'd1' };
    const gen = eng.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: mj }, defenderSel: { card: dummyDef } });
    let s = gen.next();
    while (!s.done) s = gen.next(null);
    assert.equal(p1.boostsInPlay.length, 1, 'Miracle Jeanne must revive and sustain continuous boost through Cleanup');
  }

  // A6: platinum.onStrikeCleanup does not prompt when deck is empty
  {
    const eng = new Engine('platinum', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.deck = [];
    p1.discard = [{ ...NORMALS[0], uid: 'd1' }];
    p1.reshuffleUsed = false;
    const gen = CHARACTERS.platinum.onStrikeCleanup(eng, p1, p2);
    const step = gen.next();
    assert.equal(step.done, true, 'Platinum Cleanup must not yield reveal prompt on empty deck');
  }

  // A7: tao_slashy_slashy draws 1 per Force spent in spendForPow
  {
    const eng = new Engine('taokaka', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 2; p2.pos = 3;
    p1.hand = [{ ...NORMALS[0], uid: 'f1' }, { ...NORMALS[1], uid: 'f2' }];
    const ss = { ...findCard(CHARACTERS, 'taokaka', 'tao_slashy_slashy'), uid: 'ss1' };
    const dummyDef = { key: 'dummy_def', name: 'Dummy', type: 'normal', range: [8, 8], pow: 0, spd: -5, arm: 0, grd: 0, alwaysMiss: true, uid: 'd1' };
    const gen = eng.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: ss }, defenderSel: { card: dummyDef } });
    let s = gen.next();
    assert.equal(s.value?.type, 'optional_force_spend_pow');
    assert.equal(s.value?.drawPerForce, 1);
    s = gen.next({ uids: ['f1', 'f2'] });
    while (!s.done) s = gen.next(null);
    assert.equal(p1.hand.length, 2, 'Spending 2 Force on Slashy Slashy must draw 2 cards back');
    assert.equal(p2.life, 25, 'Spending 2 Force adds +2 POW (3 + 2 = 5 dmg)');
  }

  // A8: plat_shining_layered_force Push or Pull 2 via grasp_move (timing: 'before') + Preview parity
  {
    const eng = new Engine('platinum', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 6; p2.pos = 7; // dist 1 -> Push 2 wall-clamps to 8 (dist 2 -> HIT!)
    p1.gauge = makeGauge(NORMALS, 4);
    const slf = { ...findCard(CHARACTERS, 'platinum', 'plat_shining_layered_force'), uid: 'slf1' };
    const prev = SimulateStrikePreview.run(eng.getInformationSet('p1'), slf, { isInitiator: true });
    assert.equal(prev.willWhiff, false, 'Preview must detect Push 2 wall-clamp hit at (6,7)');

    const req = { type: 'grasp_move', timing: 'before', playerId: 'p1', min: 2, max: 2, forceDirection: null, cardKey: slf.key, cardRange: [2, 2] };
    const ans = resolveStrikeYield(eng, req as any, CHARACTERS) as { direction: string; amount: number };
    assert.equal(ans.direction, 'retreat', 'AI yield must pick Push (retreat) at (6,7) to hit Range 2');

    const dummyDef = { key: 'dummy_def', name: 'Dummy', type: 'normal', range: [8, 8], pow: 0, spd: -5, arm: 0, grd: 0, alwaysMiss: true, uid: 'd1' };
    const gen = eng.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: slf }, defenderSel: { card: dummyDef } });
    let s = gen.next();
    assert.equal(s.value?.type, 'grasp_move');
    assert.equal(s.value?.timing, 'before');
    s = gen.next({ direction: 'retreat', amount: 2 });
    while (!s.done) s = gen.next(null);
    assert.ok(p2.life < 30, 'Shining Layered Force Push 2 must hit at (6,7)');
  }
});

test('Wave 1 (B1–B5): Layer 2 forceCost gating, Layer 1 Exceed reach, boost discounts, Range 1 flags, Persona', () => {
  const { Engine, CHARACTERS, NORMALS } = loadHeadlessGlobals();

  // B1: strike-resolver rejects unaffordable tao_cat_spirit_one (forceCost: 1)
  {
    const eng = new Engine('taokaka', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 0; p2.pos = 1;
    p1.gauge = [];
    const cso = { ...findCard(CHARACTERS, 'taokaka', 'tao_cat_spirit_one'), uid: 'cso1' };
    p1.hand = [cso]; // no extra card or gauge to pay forceCost: 1
    const acts = enumerateActorStrikeActions(eng, 'p1', 'p1', { Engine, CHARACTERS, NORMALS, GG_NORMALS: [] });
    assert.equal(acts.some((a) => a.cardKey === 'tao_cat_spirit_one'), false, 'Unaffordable forceCost: 1 Special must not be enumerated');
  }

  // B3: Layer 1 CardPool reflects Nu-13 Exceed +0~4 RNG and Taokaka Exceed initiating Advance 2
  {
    const nuPool = buildCardPoolFromRawData(CHARACTERS.nu13, NORMALS);
    const spike = nuPool.getByKey('nu_spike_chaser'); // [1,1]
    assert.equal(nuPool.canReach(spike, 5, { isInitiating: true, oppExceeded: false }), false);
    assert.equal(nuPool.canReach(spike, 5, { isInitiating: true, oppExceeded: true }), true);

    const taoPool = buildCardPoolFromRawData(CHARACTERS.taokaka, NORMALS);
    const cso = taoPool.getByKey('tao_cat_spirit_one'); // [1,2]
    assert.equal(taoPool.canReach(cso, 4, { isInitiating: true, oppExceeded: false }), false);
    assert.equal(taoPool.canReach(cso, 4, { isInitiating: true, oppExceeded: true }), true);
    assert.equal(taoPool.canReach(cso, 4, { isInitiating: false, oppExceeded: true }), false);
  }

  // B2: estimateQuickBoostValue discounts hand-resetting boosts on full hands & conditional triggersStrike
  {
    const eng = new Engine('jin', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    const iceFang = findCard(CHARACTERS, 'jin', 'jin_ice_fang');
    p1.hand = makeGauge(NORMALS, 7);
    const qFull = estimateQuickBoostValue(iceFang, p1, p2, 3, eng, CHARACTERS.jin);
    p1.hand = makeGauge(NORMALS, 2);
    const qLow = estimateQuickBoostValue(iceFang, p1, p2, 3, eng, CHARACTERS.jin);
    assert.ok(qLow > qFull, `Ice Fang boost must score higher with small hand (${qLow}) than full hand (${qFull})`);

    const engT = new Engine('taokaka', 'ryu', { silent: true, seed: 1 });
    const te = findCard(CHARACTERS, 'taokaka', 'tao_trick_edge');
    const sClose = getBoostEffectSummary(te, 1);
    const sFar = getBoostEffectSummary(te, 4);
    assert.equal(sClose.triggersStrike, true);
    assert.equal(sFar.triggersStrike, false);
  }

  // B4: Positioning flags recognize Before/Hit Range 1 bonuses
  {
    assert.equal(getPositioningTextFlags(findCard(CHARACTERS, 'taokaka', 'tao_double_paw_strike')).range1Bonus, true);
    assert.equal(getPositioningTextFlags(findCard(CHARACTERS, 'nu13', 'nu_sword_of_destruction')).range1Bonus, true);
  }

  // B5: Explicit personas
  assert.equal(resolveCharacterPersona(CHARACTERS.platinum).style, 'setup');
  assert.equal(resolveCharacterPersona(CHARACTERS.taokaka).style, 'rushdown');
});

test('Wave 1 exhaustive 72-position reachability parity (jin, noel, taokaka, nu13, platinum)', () => {
  const { Engine, CHARACTERS, NORMALS, SimulateStrikePreview } = loadHeadlessGlobals();
  const wave1 = ['jin', 'noel', 'taokaka', 'nu13', 'platinum'];

  for (const fk of wave1) {
    const ch = CHARACTERS[fk];
    for (const card of ch.specials) {
      for (const exceeded of [false, true]) {
        for (const isInit of [true, false]) {
          const g = Math.max(card.gaugeCost || 0, 2);
          for (let p1Pos = 0; p1Pos <= 8; p1Pos++) {
            for (let p2Pos = 0; p2Pos <= 8; p2Pos++) {
              if (p1Pos === p2Pos) continue;
              const eng = new Engine(fk, 'ryu', { silent: true, seed: 1 });
              const p1 = eng.P('p1'), p2 = eng.P('p2');
              p1.pos = p1Pos;
              p2.pos = p2Pos;
              p1.exceeded = exceeded;
              p1.gauge = makeGauge(NORMALS, g);
              p1.hand = [{ ...card, uid: 'hc' }, { ...NORMALS[0], uid: 'h0' }];
              const dist = Math.abs(p1Pos - p2Pos);
              const aiReach = canCardReachAtDist(card, dist, p1, p2, ch, undefined, isInit);
              const engReach = engineReaches(Engine, CHARACTERS, NORMALS, fk, card, p1Pos, p2Pos, g, exceeded, isInit);
              assert.equal(aiReach, engReach, `AI reach mismatch ${fk}.${card.key} exc=${exceeded} init=${isInit} (${p1Pos},${p2Pos})`);

              if (isInit && !card.hooks?.optionalRetreat) {
                const prev = SimulateStrikePreview.run(eng.getInformationSet('p1'), card, { isInitiator: true });
                assert.equal(!prev.willWhiff, engReach, `Preview mismatch ${fk}.${card.key} exc=${exceeded} (${p1Pos},${p2Pos})`);
              }
            }
          }
        }
      }
    }
  }
});

test('Wave 2 (A1–A6): Official Street Fighter mechanical fixes', () => {
  const { Engine, CHARACTERS, NORMALS, SimulateStrikePreview } = loadHeadlessGlobals();

  // A1: mbison.somersault_skull_diver yields self_move (Advance 1 or 2) and hits at Range 1
  {
    const eng = new Engine('mbison', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 0; p2.pos = 1;
    const ssd = { ...findCard(CHARACTERS, 'mbison', 'somersault_skull_diver'), uid: 'ssd1' };
    const dummyDef = { key: 'dummy_def', name: 'Dummy', type: 'normal', range: [8, 8], pow: 0, spd: -5, arm: 0, grd: 0, alwaysMiss: true, uid: 'd1' };
    const gen = eng.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: ssd }, defenderSel: { card: dummyDef } });
    let s = gen.next();
    assert.equal(s.value?.type, 'self_move');
    s = gen.next(2);
    while (!s.done) s = gen.next(null);
    assert.ok(p2.life < 30, 'Somersault Skull Diver Advance 1 must hit at (0,1)');
  }

  // A2: dan.koryuken Boost is free sustainIfNotStunned and pops knownDeckTop on Hit
  {
    const eng = new Engine('dan', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 1; p2.pos = 2;
    const koryu = { ...findCard(CHARACTERS, 'dan', 'koryuken'), uid: 'k1' };
    p1.boostsInPlay = [{ card: koryu, ownerId: 'p1' }];
    p1.deck = [{ ...NORMALS[0], uid: 'd_bot' }, { ...NORMALS[1], uid: 'd_top', pow: 4 }];
    p1.knownDeckTop = ['d_top'];
    p1.publicKnownDeckTop = ['d_top'];
    const dummyDef = { key: 'dummy_def', name: 'Dummy', type: 'normal', range: [8, 8], pow: 0, spd: -5, arm: 0, grd: 0, alwaysMiss: true, uid: 'd1' };
    const gen = eng.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: { ...koryu, uid: 'k2' } }, defenderSel: { card: dummyDef } });
    let s = gen.next();
    assert.equal(s.value?.type, 'sustain_choice', 'Koryuken boost must offer free sustain_choice, not sustain_choice_paid');
    s = gen.next(true);
    while (!s.done) s = gen.next(null);
    assert.equal(p1.boostsInPlay.length, 1);
    assert.equal(p1.knownDeckTop.length, 0, 'Koryuken hit must pop knownDeckTop');
  }

  // A3: mbison.nightmare_booster Boost records hand reveal and moves up to 3 discard to Gauge
  {
    const eng = new Engine('mbison', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    const nb = { ...findCard(CHARACTERS, 'mbison', 'nightmare_booster'), uid: 'nb1' };
    p1.hand = [nb, { ...NORMALS[0], uid: 'h0' }];
    p1.discard = [{ ...NORMALS[0], uid: 'd0' }, { ...NORMALS[1], uid: 'd1' }, { ...NORMALS[2], uid: 'd2' }, { ...NORMALS[3], uid: 'd3' }];
    let revealed = false;
    const origReveal = eng.recordHandReveal.bind(eng);
    eng.recordHandReveal = (pl: any) => { if (pl.id === 'p1') revealed = true; return origReveal(pl); };
    eng.playBoost(p1, p2, 'nb1', [], null);
    assert.equal(revealed, true, 'Nightmare Booster boost must reveal hand');
    assert.equal(p1.gauge.length, 3, 'Nightmare Booster boost must move up to 3 discard cards to Gauge');
  }

  // A4: chunli.spinning_bird_kick yields grasp_move only when sideSwapped
  {
    const eng1 = new Engine('chunli', 'ryu', { silent: true, seed: 1 });
    eng1.P('p1').pos = 0; eng1.P('p2').pos = 2; // Advance 3 crosses past 2 -> sideSwapped!
    const sbk1 = { ...findCard(CHARACTERS, 'chunli', 'spinning_bird_kick'), uid: 'sbk1' };
    const dummyDef = { key: 'dummy_def', name: 'Dummy', type: 'normal', range: [8, 8], pow: 0, spd: -5, arm: 0, grd: 0, alwaysMiss: true, uid: 'd1' };
    const gen1 = eng1.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: sbk1 }, defenderSel: { card: dummyDef } });
    let s1 = gen1.next();
    assert.equal(s1.value?.type, 'grasp_move', 'Spinning Bird Kick must yield grasp_move when sideSwapped');
    while (!s1.done) s1 = gen1.next({ direction: 'retreat', amount: 2 });

    const eng2 = new Engine('chunli', 'ryu', { silent: true, seed: 1 });
    eng2.P('p1').pos = 0; eng2.P('p2').pos = 4; // Advance 3 stops at 3 (dist 1) -> no sideSwap
    const sbk2 = { ...findCard(CHARACTERS, 'chunli', 'spinning_bird_kick'), uid: 'sbk2' };
    const gen2 = eng2.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: sbk2 }, defenderSel: { card: dummyDef } });
    let s2 = gen2.next();
    assert.equal(s2.done, true, 'Spinning Bird Kick must NOT yield grasp_move without sideSwap');
  }

  // A5: vega.scarlet_terror edge-gated teleport + Strike + edge bonus; cviper.temple_massage scores 0
  {
    const engEdge = new Engine('vega', 'ryu', { silent: true, seed: 1 });
    const vp1 = engEdge.P('p1'), vp2 = engEdge.P('p2');
    vp1.pos = 0; vp2.pos = 5;
    const st = { ...findCard(CHARACTERS, 'vega', 'scarlet_terror'), uid: 'st1' };
    vp1.hand = [st, { ...NORMALS[0], uid: 'f1' }, { ...NORMALS[1], uid: 'f2' }];
    const rEdge = engEdge.playBoost(vp1, vp2, 'st1', ['f1', 'f2'], { teleportSpace: 4 });
    assert.equal(rEdge.triggersStrike, true);
    assert.equal(vp1.pos, 4);
    assert.equal(vp1.turnState.forceEdgeInnateBonusThisTurn, true);
    const prev = SimulateStrikePreview.run(engEdge.getInformationSet('p1'), findCard(CHARACTERS, 'vega', 'pounce'), { isInitiator: true });
    assert.equal(prev.effectiveStats.pow, 7, 'Scarlet Terror must grant Vega edge +2 POW off-edge during the follow-up Strike');

    const engMid = new Engine('vega', 'ryu', { silent: true, seed: 1 });
    const mp1 = engMid.P('p1'), mp2 = engMid.P('p2');
    mp1.pos = 3; mp2.pos = 5;
    const st2 = { ...findCard(CHARACTERS, 'vega', 'scarlet_terror'), uid: 'st2' };
    mp1.hand = [st2, { ...NORMALS[0], uid: 'f1' }, { ...NORMALS[1], uid: 'f2' }];
    const rMid = engMid.playBoost(mp1, mp2, 'st2', ['f1', 'f2'], { teleportSpace: 1 });
    assert.equal(rMid.triggersStrike, false);
    assert.equal(mp1.pos, 3);
    assert.equal(estimateQuickBoostValue(st2, mp1, mp2, 2, engMid, CHARACTERS.vega), 0);
  }

  // A6: dan.dankukyaku boost supports retreat direction
  {
    const eng = new Engine('dan', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 4; p2.pos = 6;
    const dk = { ...findCard(CHARACTERS, 'dan', 'dankukyaku'), uid: 'dk1' };
    p1.hand = [dk, { ...NORMALS[0], uid: 'f1' }];
    eng.playBoost(p1, p2, 'dk1', ['f1'], { moveDirection: 'retreat' });
    assert.equal(p1.pos, 1, 'Dankukyaku boost with retreat must move away 3 spaces');
  }
});

test('Wave 2 (B1–B4): Layer 1 side-swap/miss, boost summaries, freeIfEmptyHand, and personas', () => {
  const { Engine, CHARACTERS, NORMALS } = loadHeadlessGlobals();

  // B1: Layer 1 CardPool reachability for head_stomp_chunli, cammy, dan.dankukyaku
  {
    const chunPool = buildCardPoolFromRawData(CHARACTERS.chunli, NORMALS);
    const hs = chunPool.getByKey('head_stomp_chunli');
    assert.equal(chunPool.canReach(hs, 1, { isInitiating: true }), true);
    assert.equal(chunPool.canReach(hs, 3, { isInitiating: true }), true);
    assert.equal(chunPool.canReach(hs, 4, { isInitiating: true }), false);

    const cammyPool = buildCardPoolFromRawData(CHARACTERS.cammy, NORMALS);
    assert.equal(cammyPool.canReach(cammyPool.getByKey('cannonball'), 2, { isInitiating: true }), true);
    assert.equal(cammyPool.canReach(cammyPool.getByKey('spiral_arrow'), 2, { isInitiating: true }), true);

    const danPool = buildCardPoolFromRawData(CHARACTERS.dan, NORMALS);
    assert.equal(danPool.canReach(danPool.getByKey('dankukyaku'), 2, { isInitiating: true }), false);
    assert.equal(danPool.canReach(danPool.getByKey('dankukyaku'), 3, { isInitiating: true }), false);
    assert.equal(danPool.canReach(danPool.getByKey('dankukyaku'), 4, { isInitiating: true }), true);
  }

  // B2: Boost summary retreat-room fix & boost valuation fixes
  {
    assert.equal(getBoostEffectSummary(findCard(CHARACTERS, 'mbison', 'sliding_kick'), 1).bonusAction, true);
    assert.equal(getBoostEffectSummary(findCard(CHARACTERS, 'sagat', 'low_tiger_shot'), 1).bonusAction, true);
    assert.equal(getBoostEffectSummary(findCard(CHARACTERS, 'nu13', 'nu_sword_summoner'), 2).triggersStrike, true);

    const engB = new Engine('mbison', 'ryu', { silent: true, seed: 1 });
    const bp1 = engB.P('p1'), bp2 = engB.P('p2');
    bp1.discard = makeGauge(NORMALS, 3);
    assert.ok(estimateQuickBoostValue(findCard(CHARACTERS, 'mbison', 'nightmare_booster'), bp1, bp2, 3, engB, CHARACTERS.mbison) > 0);
    bp1.hand = makeGauge(NORMALS, 2);
    bp2.hand = makeGauge(NORMALS, 5);
    assert.ok(estimateQuickBoostValue(findCard(CHARACTERS, 'mbison', 'devil_reverse'), bp1, bp2, 3, engB, CHARACTERS.mbison) > 0.5);
    assert.ok(estimateQuickBoostValue(findCard(CHARACTERS, 'mbison', 'somersault_skull_diver'), bp1, bp2, 3, engB, CHARACTERS.mbison) > 0);

    const engZ = new Engine('zangief', 'ryu', { silent: true, seed: 1 });
    engZ.P('p2').hand = makeGauge(NORMALS, 3);
    assert.ok(estimateQuickBoostValue(findCard(CHARACTERS, 'zangief', 'flying_power_bomb'), engZ.P('p1'), engZ.P('p2'), 3, engZ, CHARACTERS.zangief) > 0);

    const engV = new Engine('vega', 'ryu', { silent: true, seed: 1 });
    engV.P('p1').discard = [{ ...findCard(CHARACTERS, 'vega', 'splendid_claw'), uid: 'sc1' }];
    assert.ok(estimateQuickBoostValue(findCard(CHARACTERS, 'vega', 'sky_high_claw'), engV.P('p1'), engV.P('p2'), 2, engV, CHARACTERS.vega) > 0.5);
  }

  // B3: freeIfEmptyHand on Dan Haoh Gadouken in Layer 1
  {
    const danPool = buildCardPoolFromRawData(CHARACTERS.dan, NORMALS);
    const haoh = danPool.getByKey('haoh_gadouken');
    assert.equal(danPool.isStrikeAffordableAndValid(haoh, {
      currentDist: 2, ourThreatRanges: [], oppGaugeCount: 0, oppLife: 20, ourLife: 20, oppExceeded: false, oppHandCount: 1,
    }), true);
    assert.equal(danPool.isStrikeAffordableAndValid(haoh, {
      currentDist: 2, ourThreatRanges: [], oppGaugeCount: 0, oppLife: 20, ourLife: 20, oppExceeded: false, oppHandCount: 3,
    }), false);
  }

  // B4: Explicit Wave 2 personas
  assert.equal(resolveCharacterPersona(CHARACTERS.cviper).style, 'setup');
  assert.equal(resolveCharacterPersona(CHARACTERS.vega).style, 'mixup');
  assert.equal(resolveCharacterPersona(CHARACTERS.chunli).style, 'footsies');
  assert.equal(resolveCharacterPersona(CHARACTERS.dan).style, 'mixup');
  assert.equal(resolveCharacterPersona(CHARACTERS.mbison).style, 'rushdown');
});

test('Wave 2 exhaustive 72-position reachability parity (9 Official Street Fighter fighters)', () => {
  const { Engine, CHARACTERS, NORMALS, SimulateStrikePreview } = loadHeadlessGlobals();
  const wave2 = ['ryu', 'cammy', 'zangief', 'cviper', 'vega', 'chunli', 'dan', 'mbison', 'sagat'];

  for (const fk of wave2) {
    const ch = CHARACTERS[fk];
    for (const card of ch.specials) {
      const needsBoost = !!card.noHitWithoutContinuousBoost;
      for (const exceeded of [false, true]) {
        for (const isInit of [true, false]) {
          for (const payCrit of (card.critical?.before || card.critical?.rangeMaxBonus || card.critical?.rangeMinBonus ? [false, true] : [false])) {
            const g = payCrit ? (card.gaugeCost || 0) + 1 : (card.gaugeCost || 0);
            for (let p1Pos = 0; p1Pos <= 8; p1Pos++) {
              for (let p2Pos = 0; p2Pos <= 8; p2Pos++) {
                if (p1Pos === p2Pos) continue;
                const eng = new Engine(fk, 'ryu', { silent: true, seed: 1 });
                const p1 = eng.P('p1'), p2 = eng.P('p2');
                p1.pos = p1Pos;
                p2.pos = p2Pos;
                p1.exceeded = exceeded;
                p1.gauge = makeGauge(NORMALS, g);
                p1.hand = [{ ...card, uid: 'hc' }, { ...NORMALS[0], uid: 'h0' }];
                if (needsBoost) p1.boostsInPlay = [{ card: { key: 'dummy_b', name: 'DummyB', boost: { continuous: true } }, ownerId: 'p1' }];
                const dist = Math.abs(p1Pos - p2Pos);
                const aiReach = canCardReachAtDist(card, dist, p1, p2, ch, undefined, isInit);
                const engReach = (() => {
                  const optMoves = card.hooks?.beforeInteractiveMove;
                  const trySpaces = optMoves?.kind === 'advance'
                    ? Array.from({ length: (optMoves.max ?? 2) - (optMoves.min ?? 0) + 1 }, (_, i) => (optMoves.min ?? 0) + i)
                    : [null];
                  const tryCrits = payCrit ? [false, true] : [false];
                  for (const c of tryCrits) {
                    for (const advIdx of trySpaces) {
                      const e2 = new Engine(fk, 'ryu', { silent: true, seed: 1 });
                      const a = e2.P('p1'), d = e2.P('p2');
                      a.pos = p1Pos; d.pos = p2Pos; a.exceeded = exceeded; a.gauge = makeGauge(NORMALS, g);
                      a.hand = [{ ...NORMALS[0], uid: 'h0' }];
                      if (needsBoost) a.boostsInPlay = [{ card: { key: 'dummy_b', name: 'DummyB', boost: { continuous: true } }, ownerId: 'p1' }];
                      const dummyDef = { key: 'dummy_def', name: 'Dummy', type: 'normal', range: [8, 8], pow: 0, spd: -5, arm: 0, grd: 0, alwaysMiss: true, uid: 'def_1' };
                      const gen = e2.resolveStrikeSteps({
                        initiator: isInit ? 'p1' : 'p2',
                        attackerSel: isInit ? { card: { ...card, uid: 'a1' } } : { card: dummyDef },
                        defenderSel: isInit ? { card: dummyDef } : { card: { ...card, uid: 'a1' } },
                        gaugePay: { p1: c, p2: false },
                      });
                      let step = gen.next();
                      while (!step.done) {
                        const req = step.value;
                        let ans: any = null;
                        if (req && req.type === 'self_move' && advIdx != null && req.stepBySpace) {
                          const found = Object.entries(req.stepBySpace).find(([, s]) => s === advIdx);
                          ans = found ? Number(found[0]) : req.defaultSpace;
                        } else if (req && req.type === 'self_move') ans = req.defaultSpace;
                        else if (req && req.type === 'grasp_move') ans = { direction: 'retreat', amount: req.max ?? 2 };
                        else if (req && req.type === 'optional_force_spend_pow') ans = 0;
                        else if (req && req.type === 'hadoken_recycle') ans = false;
                        step = gen.next(ans);
                      }
                      if (d.life < 30) return true;
                    }
                  }
                  return false;
                })();
                assert.equal(aiReach, engReach, `AI reach mismatch ${fk}.${card.key} exc=${exceeded} init=${isInit} crit=${payCrit} (${p1Pos},${p2Pos})`);

                if (isInit && !payCrit) {
                  const prev = SimulateStrikePreview.run(eng.getInformationSet('p1'), card, { isInitiator: true });
                  assert.equal(!prev.willWhiff, engReach, `Preview mismatch ${fk}.${card.key} exc=${exceeded} (${p1Pos},${p2Pos})`);
                }
              }
            }
          }
        }
      }
    }
  }
});

test('Wave 3 (A1–A16): Official Guilty Gear Strive mechanical fixes', () => {
  const { Engine, CHARACTERS, GG_NORMALS, SimulateStrikePreview } = loadHeadlessGlobals();

  // A1: Zato-1 Range 0 preserved when Eddie is on opponent's space
  {
    const eng = new Engine('zato1', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 1; p2.pos = 4; p1.eddiePos = 4;
    p1.gauge = makeGauge(GG_NORMALS, 4);
    const oppose = findCard(CHARACTERS, 'zato1', 'zato_oppose');
    assert.equal(canCardReachAtDist(oppose, 3, p1, p2, CHARACTERS.zato1, undefined, true), true);
    const prev = SimulateStrikePreview.run(eng.getInformationSet('p1'), { ...oppose, uid: 'op1' }, { isInitiator: true });
    assert.equal(prev.willWhiff, false, 'Zato Oppose must hit at Eddie dist 0 in preview');
    const zPool = buildCardPoolFromRawData(CHARACTERS.zato1, GG_NORMALS);
    assert.equal(zPool.canReach(zPool.getByKey('zato_oppose'), 3, { isInitiating: true, oppEddiePos: 4, ourPos: 4, oppPos: 1 }), true);
    // Invite Hell recalls Eddie to Zato's own space in preview
    p1.eddiePos = 5;
    const ih = findCard(CHARACTERS, 'zato1', 'zato_invite_hell');
    const ihPrev = SimulateStrikePreview.run(eng.getInformationSet('p1'), { ...ih, uid: 'ih1' }, { isInitiator: true });
    assert.equal(ihPrev.willWhiff, false, 'Zato Invite Hell must recall Eddie to Zato in preview');
    assert.equal(zPool.canReach(zPool.getByKey('zato_invite_hell'), 3, { isInitiating: true, oppEddiePos: 5, ourPos: 4, oppPos: 1 }), true);
  }

  // A2: Goldlewis Behemoth Typhoon Spin Attack grants Advantage & Boost blocks pass-through
  {
    const eng = new Engine('goldlewis', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 2; p2.pos = 4;
    const spin = { ...findCard(CHARACTERS, 'goldlewis', 'gold_bt_spin'), uid: 'sp1' };
    const dummyDef = { key: 'dummy_def', name: 'Dummy', type: 'normal', range: [8, 8], pow: 0, spd: -5, arm: 0, grd: 0, alwaysMiss: true, uid: 'd1' };
    const gen = eng.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: spin }, defenderSel: { card: dummyDef } });
    let s = gen.next();
    while (!s.done) s = gen.next(s.value?.type === 'grasp_move' ? { direction: 'retreat', amount: 2 } : null);
    assert.equal(s.value?.nextActive, 'p1', 'Goldlewis BT Spin must grant Advantage (nextActive p1) after grasp_move');

    const eng2 = new Engine('goldlewis', 'ryu', { silent: true, seed: 1 });
    eng2.P('p1').pos = 4; eng2.P('p2').pos = 5;
    eng2.P('p1').boostsInPlay = [{ card: findCard(CHARACTERS, 'goldlewis', 'gold_bt_spin'), ownerId: 'p1' }];
    eng2.advanceSelf(eng2.P('p2'), eng2.P('p1'), 2, true);
    assert.equal(eng2.P('p2').pos, 5, 'BT Spin boost must block opponent Advance pass-through');
  }

  // A3: Testament arbiter_sign_rising self-return loop & arbiter_sign_falling stray pull & nostrovia knownDeckTop
  {
    const eng = new Engine('testament', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 2; p2.pos = 5;
    const asf = { ...findCard(CHARACTERS, 'testament', 'arbiter_sign_falling'), uid: 'asf1' };
    p1.hand = [asf];
    eng.playBoost(p1, p2, 'asf1', [], null);
    assert.equal(p2.pos, 5, 'Arbiter Sign Falling boost must NOT pull opponent');

    const asr = { ...findCard(CHARACTERS, 'testament', 'arbiter_sign_rising'), uid: 'asr1' };
    p1.hand = [asr]; p1.gauge = [];
    eng.playBoost(p1, p2, 'asr1', [], null);
    assert.equal(p1.hand.length, 0, 'Arbiter Sign Rising must not return itself to hand at 0 Gauge');
    assert.equal(p1.gauge.length, 1);

    const nos = { ...findCard(CHARACTERS, 'testament', 'nostrovia'), uid: 'nos1' };
    p1.hand = [nos];
    p1.deck = [{ ...GG_NORMALS[0], uid: 'top1' }];
    p1.knownDeckTop = ['top1'];
    p1.publicKnownDeckTop = ['top1'];
    eng.playBoost(p1, p2, 'nos1', [], null);
    assert.equal(p1.knownDeckTop.length, 0, 'Nostrovia boost must sync knownDeckTop via addTopDeckToGauge');
    assert.equal(getBoostEffectSummary(nos, 3).gainGauge, 1);
  }

  // A5: Nagoriyuki auto-reshuffle triggers onReshuffle & flushes exceedAtEndOfTurn
  {
    const eng = new Engine('nagoriyuki', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1');
    p1.deck = [];
    p1.discard = [{ ...GG_NORMALS[0], uid: 'd1' }, { ...GG_NORMALS[1], uid: 'd2' }];
    eng.draw(p1, 1);
    assert.equal(p1.turnState.exceedAtEndOfTurn, true, 'Auto-reshuffle must trigger Nagoriyuki onReshuffle');
  }

  // A6: Happy Chaos hc_steady_aim cross-up gate & sealAfterUse
  {
    const eng = new Engine('happychaos', 'ryu', { silent: true, seed: 1 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 0; p2.pos = 8;
    const sa = { ...findCard(CHARACTERS, 'happychaos', 'hc_steady_aim'), uid: 'sa1' };
    p1.hand = [sa];
    const r = eng.playBoost(p1, p2, 'sa1', [], null);
    assert.equal(r.bonusAction, false, 'Steady Aim boost must not grant bonusAction without crossing past');
    assert.equal(p1.sealedCards.some((c: any) => c.uid === 'sa1'), true, 'Steady Aim boost must seal itself');
  }

  // A7 & A8: Potemkin heat_knuckle wasHit gate & mega_fist Range 1 Advance 1 choice; Leo kahn_schild Exceed stats
  {
    const engP = new Engine('potemkin', 'ryu', { silent: true, seed: 1 });
    engP.P('p1').pos = 0; engP.P('p2').pos = 1;
    const mf = { ...findCard(CHARACTERS, 'potemkin', 'mega_fist'), uid: 'mf1' };
    const dummyDef = { key: 'dummy_def', name: 'Dummy', type: 'normal', range: [8, 8], pow: 0, spd: -5, arm: 0, grd: 0, alwaysMiss: true, uid: 'd1' };
    const g = engP.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: mf }, defenderSel: { card: dummyDef } });
    let s = g.next();
    assert.equal(s.value?.type, 'self_move');
    s = g.next(2); // Advance 1 crosses past 1 to 2 (dist 1 -> HIT)
    while (!s.done) s = g.next(null);
    assert.ok(engP.P('p2').life < 30, 'Mega Fist Advance 1 must hit at Range 1');

    const ks = findCard(CHARACTERS, 'leo', 'kahn_schild');
    assert.deepEqual({ ...ks.hooks.liveStatMods({ exceeded: true }) }, { spd: -2, arm: 2 });
  }

  // A9, A10: Chipp genrouzan toGaugeAfterStrike & Baiken tatami_gaeshi conditional bonusAction
  {
    assert.equal(findCard(CHARACTERS, 'chipp', 'chipp_genrouzan').boost.toGaugeAfterStrike, true);
    const engB = new Engine('baiken', 'ryu', { silent: true, seed: 1 });
    const bp1 = engB.P('p1'), bp2 = engB.P('p2');
    const tg = { ...findCard(CHARACTERS, 'baiken', 'baiken_tatami_gaeshi'), uid: 'tg1' };
    bp1.hand = [tg, ...makeGauge(GG_NORMALS, 5)];
    assert.equal(engB.playBoost(bp1, bp2, 'tg1', [], null).bonusAction, false, 'Tatami Gaeshi boost must NOT grant bonusAction at 5 cards remaining');
  }

  // A12: Leo cardCleanupFor & wildSwingStatMods
  {
    assert.deepEqual({ ...CHARACTERS.leo.cardCleanupFor({ exceeded: true }, { key: 'eisensturm' }) }, { draw: 1, revert: true });
    assert.deepEqual({ ...findCard(CHARACTERS, 'leo', 'leidenschaft_des_dirigenten').boost.wildSwingStatMods }, { pow: 2 });
    assert.deepEqual({ ...findCard(CHARACTERS, 'leo', 'stahlwirbel').boost.wildSwingStatMods }, { spd: 2 });
  }
});

test('Wave 3 (B1–B10): GGST AI, personas, fake-credit cleanup, and parity', () => {
  const { Engine, CHARACTERS, GG_NORMALS } = loadHeadlessGlobals();

  // B6: Empty deferred continuous boosts score 0; live sharedBeforeAdvance boost (faust_thrust) scores > 0 at midrange
  {
    const engT = new Engine('testament', 'ryu', { silent: true, seed: 1 });
    assert.equal(estimateQuickBoostValue(findCard(CHARACTERS, 'testament', 'scythe_swing'), engT.P('p1'), engT.P('p2'), 3, engT, CHARACTERS.testament), 0);
    const engF = new Engine('faust', 'ryu', { silent: true, seed: 1 });
    assert.ok(estimateQuickBoostValue(findCard(CHARACTERS, 'faust', 'faust_thrust'), engF.P('p1'), engF.P('p2'), 3, engF, CHARACTERS.faust) > 0);
  }

  // B10: Explicit personas on all 9 previously unannotated GGST fighters
  const expected: Record<string, string> = {
    testament: 'zoner',
    leo: 'rushdown',
    anji: 'counter',
    baiken: 'counter',
    faust: 'setup',
    giovanna: 'rushdown',
    jacko: 'setup',
    happychaos: 'zoner',
    goldlewis: 'grappler',
  };
  for (const [fk, style] of Object.entries(expected)) {
    assert.ok(CHARACTERS[fk].persona, `${fk} must define explicit persona`);
    assert.equal(resolveCharacterPersona(CHARACTERS[fk]).style, style, `${fk} persona style mismatch`);
  }
});

test('Wave 3 exhaustive 72-position reachability parity (15 Official GGST fighters)', () => {
  const { Engine, CHARACTERS, GG_NORMALS, SimulateStrikePreview } = loadHeadlessGlobals();
  const wave3 = ['testament', 'potemkin', 'leo', 'sol', 'chipp', 'ky', 'anji', 'nagoriyuki', 'baiken', 'faust', 'giovanna', 'jacko', 'happychaos', 'zato1', 'goldlewis'];

  for (const fk of wave3) {
    const ch = CHARACTERS[fk];
    const pool = buildCardPoolFromRawData(ch, GG_NORMALS);
    for (const card of ch.specials) {
      const gaugeCount = Math.max(4, (card.gaugeCost || 0) + 2);
      for (const exceeded of [false, true]) {
        if (fk === 'nagoriyuki' && exceeded && card.type === 'special') continue;
        for (const isInit of [true, false]) {
          for (let p1Pos = 0; p1Pos <= 8; p1Pos++) {
            for (let p2Pos = 0; p2Pos <= 8; p2Pos++) {
              if (p1Pos === p2Pos) continue;
              const dist = Math.abs(p1Pos - p2Pos);
              const eng = new Engine(fk, 'ryu', { silent: true, seed: 1 });
              const p1 = eng.P('p1'), p2 = eng.P('p2');
              p1.pos = p1Pos; p2.pos = p2Pos; p1.exceeded = exceeded;
              p1.gauge = makeGauge(GG_NORMALS, gaugeCount);
              p1.hand = [{ ...GG_NORMALS[0], uid: 'h0' }, { ...GG_NORMALS[1], uid: 'h1' }];

              const optMoves = card.hooks?.beforeInteractiveMove;
              const trySpaces = optMoves?.kind === 'advance'
                ? Array.from({ length: (optMoves.max ?? 2) - (optMoves.min ?? 0) + 1 }, (_, i) => (optMoves.min ?? 0) + i)
                : [null];
              const tryDirs = optMoves?.kind === 'advance_or_retreat' ? ['advance', 'retreat'] : [null];
              const bgsMax = card.hooks?.beforeGaugeSpend?.max || 0;
              const tryGaugeSpend = bgsMax > 0 ? Array.from({ length: bgsMax + 1 }, (_, i) => i) : [null];
              let engHit = false;
              outer: for (const advIdx of trySpaces) {
                for (const dirChoice of tryDirs) {
                  for (const gSpend of tryGaugeSpend) {
                    const e2 = new Engine(fk, 'ryu', { silent: true, seed: 1 });
                    const a = e2.P('p1'), d = e2.P('p2');
                    a.pos = p1Pos; d.pos = p2Pos; a.exceeded = exceeded;
                    a.gauge = makeGauge(GG_NORMALS, gaugeCount);
                    a.hand = [{ ...GG_NORMALS[0], uid: 'h0' }, { ...GG_NORMALS[1], uid: 'h1' }];
                    const atk = { ...card, pow: Math.max(1, card.pow || 0), uid: 'atk_1' };
                    const dummyDef = { key: 'dummy_def', name: 'Dummy', type: 'normal', range: [8, 8], pow: 0, spd: -5, arm: 0, grd: 0, alwaysMiss: true, uid: 'def_1' };
                    const gen = e2.resolveStrikeSteps({
                      initiator: isInit ? 'p1' : 'p2',
                      attackerSel: isInit ? { card: atk } : { card: dummyDef },
                      defenderSel: isInit ? { card: dummyDef } : { card: atk },
                    });
                    let step = gen.next();
                    while (!step.done) {
                      const req = step.value;
                      let ans: any = null;
                      if (req?.type === 'self_move') {
                        if (advIdx != null && req.stepBySpace) {
                          const found = Object.entries(req.stepBySpace).find(([, st]) => st === advIdx);
                          ans = found ? Number(found[0]) : req.defaultSpace;
                        } else if (dirChoice && req.moveBySpace) {
                          const found = Object.entries(req.moveBySpace).find(([, mv]: any) => mv?.dir === dirChoice);
                          ans = found ? Number(found[0]) : req.defaultSpace;
                        } else ans = req.defaultSpace;
                      } else if (req?.type === 'grasp_move') ans = { direction: 'advance', amount: req.max ?? 2 };
                      else if (req?.type === 'optional_force_spend_pow') ans = { uids: [] };
                      else if (req?.type === 'gauge_spend_scaling') ans = gSpend ?? 0;
                      else if (req?.type === 'named_choice_effect') ans = null;
                      else if (req?.type === 'choose_space' || req?.type === 'place_token' || req?.type === 'place_eddie') ans = req.defaultSpace ?? (req.spaces?.[0] ?? null);
                      else if (req?.type === 'sustain_choice' || req?.type === 'may_exceed_choice') ans = false;
                      step = gen.next(ans);
                    }
                    if (d.life < 30) { engHit = true; break outer; }
                  }
                }
              }

              assert.equal(
                canCardReachAtDist(card, dist, p1, p2, ch, undefined, isInit),
                engHit,
                `AI reach mismatch ${fk}.${card.key} exc=${exceeded} init=${isInit} (${p1Pos},${p2Pos})`,
              );
              const pc = pool.getByKey(card.key);
              assert.equal(
                pool.canReach(pc, dist, { isInitiating: isInit, oppExceeded: exceeded, oppGaugeCount: gaugeCount, attackerPos: p1Pos, defenderPos: p2Pos }),
                engHit,
                `Layer 1 reach mismatch ${fk}.${card.key} exc=${exceeded} init=${isInit} (${p1Pos},${p2Pos})`,
              );
              if (isInit && !bgsMax) {
                const prev = SimulateStrikePreview.run(eng.getInformationSet('p1'), { ...card, uid: 'atk_1' }, { isInitiator: true });
                assert.equal(!prev.willWhiff, engHit, `Preview mismatch ${fk}.${card.key} exc=${exceeded} (${p1Pos},${p2Pos})`);
              }
            }
          }
        }
      }
    }
  }
});

test('Official SF deep audit: Category A mechanics, hostile boost ownership, InfoSet hygiene, and C1/C2 promotions', () => {
  const globals = loadHeadlessGlobals();
  const { Engine, CHARACTERS, NORMALS, SimulateStrikePreview } = globals;

  // A1: Vega Rolling Crystal Flash adds dist - 1 SPD (0 at Range 1)
  {
    const eng = new Engine('vega', 'ryu', { silent: true, seed: 7 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 3; p2.pos = 4; // dist 1
    const rcf = { ...findCard(CHARACTERS, 'vega', 'rolling_crystal_flash'), uid: 'rcf_1' };
    const pv1 = SimulateStrikePreview.run(eng.getInformationSet('p1'), rcf, { isInitiator: true });
    assert.equal(pv1.effectiveStats.spd, rcf.spd, 'RCF at Range 1 must gain +0 SPD');
    p2.pos = 5; // dist 2
    const pv2 = SimulateStrikePreview.run(eng.getInformationSet('p1'), rcf, { isInitiator: true });
    assert.equal(pv2.effectiveStats.spd, rcf.spd + 1, 'RCF at Range 2 must gain +1 SPD');
  }

  // A2: Hostile boost (ownerId !== player.id) never activates C. Viper or Chun-Li boost-gated effects
  {
    const snip = findCard(CHARACTERS, 'faust', 'faust_snip_snip_snip');
    const eng = new Engine('cviper', 'faust', { silent: true, seed: 8 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 2; p2.pos = 4;
    p1.boostsInPlay = [{ card: { ...snip, uid: 'snip_1' }, ownerId: 'p2' }];
    assert.equal(eng.activeBoostMods(p1).hasOwnContinuousBoost, false, 'Hostile boost must not count as own Continuous Boost');
    const ec = { ...findCard(CHARACTERS, 'cviper', 'emergency_combination'), uid: 'ec_1' };
    const bt = { ...findCard(CHARACTERS, 'cviper', 'burst_time'), uid: 'bt_1' };
    assert.equal(canCardReachAtDist(bt, 2, p1, p2, CHARACTERS.cviper, undefined, true), false, 'Burst Time cannot hit with only hostile boost');
    const pvBt = SimulateStrikePreview.run(eng.getInformationSet('p1'), bt, { isInitiator: true });
    assert.equal(pvBt.willWhiff, true, 'Burst Time preview must whiff with only hostile boost');
    // Engine Emergency Combination deals base 3 POW (no +2 own-boost bonus)
    const dummy = { key: 'dummy', name: 'Dummy', type: 'normal', range: null, pow: 0, spd: 0, arm: 0, grd: 0, alwaysMiss: true, uid: 'd1' };
    const gen = eng.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: ec }, defenderSel: { card: dummy } });
    let st = gen.next();
    while (!st.done) st = gen.next(null);
    assert.equal(p2.life, 27, 'Emergency Combination must not gain +2 POW from hostile boost');

    const engC = new Engine('chunli', 'faust', { silent: true, seed: 9 });
    engC.P('p1').exceeded = true;
    engC.P('p1').boostsInPlay = [{ card: { ...snip, uid: 'snip_2' }, ownerId: 'p2' }];
    assert.equal(CHARACTERS.chunli.attackRangeBonus(engC.P('p1')), 0, 'Chun-Li Exceed range bonus must ignore hostile boosts');
  }

  // A3: C. Viper Temple Massage discard_boost propagates mayTriggerStrike & freeCriticalOnFollowupStrike
  {
    const eng = new Engine('cviper', 'ryu', { silent: true, seed: 10 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.exceeded = true;
    const tm = { ...findCard(CHARACTERS, 'cviper', 'temple_massage'), uid: 'tm_1' };
    const tk = { ...findCard(CHARACTERS, 'cviper', 'thunder_knuckle'), uid: 'tk_1' };
    p1.hand = [tm, { ...NORMALS[0], uid: 'f1' }];
    p1.discard = [tk];
    const res = eng.playBoost(p1, p2, 'tm_1', [], { targetBoostUid: 'tk_1' });
    assert.equal(res.ok, true);
    assert.equal(res.mayTriggerStrike, true, 'Temple Massage playing a Continuous Boost from discard must propagate mayTriggerStrike');
    assert.equal(res.freeCriticalOnFollowupStrike, true, 'Exceeded C. Viper must get freeCriticalOnFollowupStrike');
  }

  // A4: C. Viper Burning Dance Exceeded followUpStrike: true triggers free-Critical Strike before bonusAction
  {
    const eng = new Engine('cviper', 'ryu', { silent: true, seed: 11 });
    const p1 = eng.P('p1');
    p1.exceeded = true;
    const bd = { ...findCard(CHARACTERS, 'cviper', 'burning_dance'), uid: 'bd_1' };
    p1.hand = [bd];
    const stepStrike = eng.applyNeutralStep('p1', { type: 'boost', uid: 'bd_1', cardKey: 'burning_dance', forceUids: [], followUpStrike: true });
    assert.equal(stepStrike.needsStrike, true);
    assert.equal(stepStrike.freeCritical, true);
    const eng2 = new Engine('cviper', 'ryu', { silent: true, seed: 11 });
    eng2.P('p1').exceeded = true;
    eng2.P('p1').hand = [{ ...findCard(CHARACTERS, 'cviper', 'burning_dance'), uid: 'bd_2' }];
    const stepBonus = eng2.applyNeutralStep('p1', { type: 'boost', uid: 'bd_2', cardKey: 'burning_dance', forceUids: [], followUpStrike: false });
    assert.equal(stepBonus.sameTurnContinue, true);
    assert.equal(stepBonus.needsStrike, false);
  }

  // A5: Dan Gadouken optional After: return & hand-to-gauge (never empties hand prematurely before haoh_gadouken Boost onHit)
  {
    const eng = new Engine('dan', 'ryu', { silent: true, seed: 12 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 2; p2.pos = 4;
    const gad = { ...findCard(CHARACTERS, 'dan', 'gadouken'), uid: 'gad_1' };
    const hg = { ...findCard(CHARACTERS, 'dan', 'haoh_gadouken'), uid: 'hg_1' };
    p1.boostsInPlay = [{ card: hg, ownerId: 'p1' }];
    p1.hand = [gad, { ...NORMALS[0], uid: 'spare_1' }];
    const dummy = { key: 'dummy', name: 'Dummy', type: 'normal', range: null, pow: 0, spd: 0, arm: 0, grd: 0, alwaysMiss: true, uid: 'd1' };
    const gen = eng.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: gad }, defenderSel: { card: dummy } });
    let st = gen.next();
    let sawAfterPrompt = false;
    while (!st.done) {
      if (st.value?.type === 'named_choice_effect' && String(st.value.promptText || '').includes('Gadouken')) {
        sawAfterPrompt = true;
        st = gen.next('return_and_gauge');
      } else if (st.value?.type === 'zone_card_pick') {
        st = gen.next('spare_1');
      } else {
        st = gen.next(false);
      }
    }
    assert.equal(sawAfterPrompt, true, 'Gadouken must prompt optionally in After:');
    assert.equal(p2.life, 26, 'Gadouken must deal 4 dmg (no premature +4 POW from Haoh Gadouken boost)');
    assert.equal(p1.deck[p1.deck.length - 1].key, 'gadouken', 'Gadouken returns to deck top when accepted');
    assert.equal(p1.gauge.length, 1, 'Chosen hand card moves to Gauge when accepted');
  }

  // A6: Dan Legendary Taunt nested attack enforces KO, Ultra Gauge cost, and selfCannotHit
  {
    const eng = new Engine('dan', 'ryu', { silent: true, seed: 13 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 3; p2.pos = 4; p2.life = 4;
    p1.gauge = makeGauge(NORMALS, 2);
    const lt = { ...findCard(CHARACTERS, 'dan', 'legendary_taunt'), uid: 'lt_1' };
    const gad = { ...findCard(CHARACTERS, 'dan', 'gadouken'), uid: 'gad_n' };
    const fastCounter = { key: 'counter', name: 'Counter', type: 'normal', range: [1, 4], pow: 10, spd: 1, arm: 0, grd: 0, uid: 'ctr' };
    p1.hand = [lt, gad];
    const gen = eng.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: lt }, defenderSel: { card: fastCounter } });
    let st = gen.next();
    while (!st.done) {
      if (st.value?.type === 'self_move') st = gen.next(p1.pos);
      else if (st.value?.type === 'nested_attack_select') st = gen.next('gad_n');
      else st = gen.next(null);
    }
    assert.equal(p2.life, 0, 'Nested Gadouken must KO 4-HP defender');
    assert.equal(p1.life, 30, 'KOed defender must NOT counterattack after nested KO');

    // Card conservation check when Legendary Taunt nested attack STUNS (non-KO) faster defender
    const engSt = new Engine('dan', 'ryu', { silent: true, seed: 13 });
    const sp1 = engSt.P('p1'), sp2 = engSt.P('p2');
    sp1.pos = 3; sp2.pos = 4; sp2.life = 20;
    const sumZones = (p: any) => p.hand.length + p.deck.length + p.discard.length + p.gauge.length + p.boostsInPlay.length + (p.sealedCards?.length || 0);
    const lt2 = sp1.hand[0] || sp1.deck.pop();
    const ltCard = { ...findCard(CHARACTERS, 'dan', 'legendary_taunt'), uid: 'lt_st' };
    const gadCard = { ...findCard(CHARACTERS, 'dan', 'gadouken'), uid: 'gad_st' };
    const defCard = { key: 'sweep_st', name: 'Sweep', type: 'normal', range: [1, 4], pow: 2, spd: 1, arm: 0, grd: 0, uid: 'sw_st' };
    sp1.hand = [ltCard, gadCard];
    sp2.hand = [defCard];
    const beforeTotal = sumZones(sp1) + sumZones(sp2);
    sp1.hand.splice(0, 1); // commit ltCard
    sp2.hand.splice(0, 1); // commit defCard
    const genSt = engSt.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: ltCard }, defenderSel: { card: defCard } });
    let st2 = genSt.next();
    while (!st2.done) {
      if (st2.value?.type === 'self_move') st2 = genSt.next(sp1.pos);
      else if (st2.value?.type === 'nested_attack_select') st2 = genSt.next('gad_st');
      else st2 = genSt.next(null);
    }
    const afterTotal = sumZones(sp1) + sumZones(sp2);
    assert.equal(afterTotal, beforeTotal, 'Legendary Taunt nested Stun must conserve defender card (no zone leak)');
  }

  // A7: Chun-Li Hosenka discards 3 Normals without revealing hand when opp has >= 3 Normals
  {
    const eng = new Engine('chunli', 'ryu', { silent: true, seed: 14 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    const hos = { ...findCard(CHARACTERS, 'chunli', 'hosenka'), uid: 'hos_1' };
    const spec = { ...findCard(CHARACTERS, 'ryu', 'hadoken_ryu'), uid: 'spec_keep' };
    p1.hand = [hos, { ...NORMALS[0], uid: 'f1' }, { ...NORMALS[1], uid: 'f2' }];
    p2.hand = [
      { ...NORMALS[0], uid: 'n1' },
      { ...NORMALS[1], uid: 'n2' },
      { ...NORMALS[2], uid: 'n3' },
      { ...NORMALS[3], uid: 'n4' },
      spec,
    ];
    p2.revealedHand = [];
    eng.playBoost(p1, p2, 'hos_1', ['f1', 'f2'], {});
    assert.equal(p2.hand.length, 2, 'Hosenka must discard exactly 3 Normals when opp holds >= 3');
    assert.equal((p2.revealedHand || []).length, 0, 'Hosenka must NOT reveal opponent hand when opp has >= 3 Normals');
  }

  // A10 & A11: sustain_choice_paid cardKey + Dan koryuken LIFO pop + M. Bison consumeKnownHandKey
  {
    const eng = new Engine('dan', 'ryu', { silent: true, seed: 15 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.pos = 3; p2.pos = 4;
    const kor = { ...findCard(CHARACTERS, 'dan', 'koryuken'), uid: 'kor_1' };
    const d0 = { ...NORMALS[0], uid: 'd0', key: 'deep_key', pow: 2 };
    const d1 = { ...NORMALS[1], uid: 'd1', key: 'top_key', pow: 5 };
    p1.deck.push(d0, d1);
    p1.knownDeckTop = ['deep_key', 'top_key'];
    p1.publicKnownDeckTop = ['deep_key', 'top_key'];
    const dummy = { key: 'dummy', name: 'Dummy', type: 'normal', range: null, pow: 0, spd: 0, arm: 0, grd: 0, alwaysMiss: true, uid: 'd1' };
    const gen = eng.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: kor }, defenderSel: { card: dummy } });
    let st = gen.next();
    while (!st.done) st = gen.next(false);
    assert.equal(p1.knownDeckTop[p1.knownDeckTop.length - 1], 'deep_key', 'Koryuken must pop LIFO top key, preserving deeper key');
  }

  // A12: SimulateStrikePreview freeCritical, Chun-Li spinning_bird_kick cross-up gate, Sagat deferExceedRetreat
  {
    const eng = new Engine('cviper', 'ryu', { silent: true, seed: 16 });
    eng.P('p1').pos = 2; eng.P('p2').pos = 4;
    const sh = { ...findCard(CHARACTERS, 'cviper', 'seismic_hammer'), uid: 'sh_1' };
    const pv = SimulateStrikePreview.run(eng.getInformationSet('p1'), sh, { isInitiator: true, freeCritical: true });
    assert.equal(pv.effectiveStats.spd, sh.spd + 3, 'freeCritical must activate Seismic Hammer +3 SPD in preview');

    const engS = new Engine('sagat', 'ryu', { silent: true, seed: 17 });
    engS.P('p1').gauge = makeGauge(NORMALS, 3);
    const exRes = engS.doExceed(engS.P('p1'), { deferExceedRetreat: true });
    assert.equal(exRes.mayExceedRetreat, 2, 'Sagat Exceed with deferExceedRetreat must yield mayExceedRetreat: 2');
  }

  // C1: Dan endOfTurnDrawChoice top/bottom draw + auto-reshuffle cleanup + ADR-0004 policy helper
  {
    const eng = new Engine('dan', 'ryu', { silent: true, seed: 18 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    p1.exceeded = true;
    const botCard = { ...NORMALS[0], uid: 'bot_1', key: 'bot_key' };
    p1.deck = [botCard, { ...NORMALS[1], uid: 'top_1', key: 'top_key' }];
    p1.knownDeckBottom = ['bot_key'];
    eng.endOfTurnDraw(p1, { danDrawBottom: true });
    assert.ok(p1.hand.some((c: any) => c.uid === 'bot_1'), 'Exceeded Dan must draw bottom card when danDrawBottom=true');
    const pol = createModernAiPolicy('champion', globals);
    assert.equal(typeof pol.chooseDanEotDraw, 'function');
  }
});

test('Official SF deep audit: Modern Planner B1–B10 parity, ADR-0004 isolation, boost valuation, and antisymmetry', () => {
  const globals = loadHeadlessGlobals();
  const { Engine, CHARACTERS, NORMALS } = globals;

  // B1: Cammy + dive_kick Boost (grantsNormalsBeforeAdvance: 3) on assault (Before: Close 2) — 72-pos L1 parity
  {
    const pool = buildCardPoolFromRawData(CHARACTERS.cammy, NORMALS);
    const diveKick = findCard(CHARACTERS, 'cammy', 'dive_kick');
    const assaultDesc = pool.getByKey('assault');
    const assaultRaw = NORMALS.find((c: any) => c.key === 'assault');
    assert.ok(assaultDesc && assaultRaw);
    let mismatches = 0;
    for (let p1Pos = 0; p1Pos <= 8; p1Pos++) {
      for (let p2Pos = 0; p2Pos <= 8; p2Pos++) {
        if (p1Pos === p2Pos) continue;
        const dist = Math.abs(p1Pos - p2Pos);
        const eng = new Engine('cammy', 'ryu', { silent: true, seed: 21 });
        const p1 = eng.P('p1'), p2 = eng.P('p2');
        p1.pos = p1Pos; p2.pos = p2Pos;
        p1.boostsInPlay = [{ card: { ...diveKick, uid: 'dk_b' }, ownerId: 'p1' }];
        const fReach = canCardReachAtDist(assaultRaw, dist, p1, p2, CHARACTERS.cammy, undefined, true);
        const l1Reach = pool.canReach(assaultDesc, dist, {
          isInitiating: true,
          attackerPos: p1Pos,
          defenderPos: p2Pos,
          oppBoostCount: 1,
          boostMods: { grantsNormalsBeforeAdvance: 3 },
        });
        if (fReach !== l1Reach) mismatches++;
      }
    }
    assert.equal(mismatches, 0, 'Cammy dive_kick Boost + assault must have 0 L1 parity mismatches across all 72 positions');
  }

  // B2 & B3: ADR-0004 Proxy on getPublicThreatProfile for Dan + Vega edge + C. Viper burning_dance
  {
    const engDan = new Engine('ryu', 'dan', { silent: true, seed: 22 });
    const danOpp = engDan.P('p2');
    danOpp.gauge = [];
    const handProxy = new Proxy([] as any[], {
      get(target, prop) {
        if (prop === 'length') return 1;
        throw new Error(`ADR-0004 violation: read opp.hand.${String(prop)}`);
      },
    });
    const danProxy = { ...danOpp, hand: handProxy };
    const profDan1 = getPublicThreatProfile(danProxy, CHARACTERS, engDan, engDan.P('p1'), 1);
    assert.equal(profDan1.affordableUltraByRange[1], true, 'Dan with 0G and 1 public card must show freeIfEmptyHand Ultra threat');
    const profDan3 = getPublicThreatProfile(danProxy, CHARACTERS, engDan, engDan.P('p1'), 3);
    assert.equal(profDan3.affordableUltraByRange[1], false, 'Dan with 0G and 3 public cards must NOT show freeIfEmptyHand Ultra threat');

    const engVega = new Engine('ryu', 'vega', { silent: true, seed: 23 });
    engVega.P('p2').pos = 8;
    engVega.P('p2').exceeded = true;
    engVega.P('p2').gauge = makeGauge(NORMALS, 4);
    const profVegaEdge = getPublicThreatProfile(engVega.P('p2'), CHARACTERS, engVega, engVega.P('p1'));
    assert.ok(profVegaEdge.maxPowByRange[2] >= 10, `Exceeded Vega at edge must project >=10 POW (got ${profVegaEdge.maxPowByRange[2]})`);

    const engCv = new Engine('cviper', 'ryu', { silent: true, seed: 24 });
    engCv.P('p1').boostsInPlay = [{ card: { ...findCard(CHARACTERS, 'cviper', 'burning_dance'), uid: 'bd_b' }, ownerId: 'p1' }];
    const profRyuVsBd = getPublicThreatProfile(engCv.P('p2'), CHARACTERS, engCv, engCv.P('p1'));
    assert.ok(profRyuVsBd.maxPowByRange[2] >= 9, `Opponent threat vs Burning Dance (+3 POW) must include +3 (got ${profRyuVsBd.maxPowByRange[2]})`);
  }

  // B4: scoreOpponentBoostCounterplay covers Burning Dance (+), Dive Kick (-), Lightning Legs (-), Psycho Crusher (-)
  {
    const eng = new Engine('ryu', 'cviper', { silent: true, seed: 25 });
    eng.P('p2').boostsInPlay = [{ card: { ...findCard(CHARACTERS, 'cviper', 'burning_dance'), uid: 'bd' }, ownerId: 'p2' }];
    assert.ok(scoreOpponentBoostCounterplay(eng.P('p2'), 2, true, CHARACTERS.cviper) > 0, 'Initiating into Burning Dance must be positively rewarded');

    const engCam = new Engine('ryu', 'cammy', { silent: true, seed: 25 });
    engCam.P('p2').boostsInPlay = [{ card: { ...findCard(CHARACTERS, 'cammy', 'dive_kick'), uid: 'dk' }, ownerId: 'p2' }];
    assert.ok(scoreOpponentBoostCounterplay(engCam.P('p2'), 3, true, CHARACTERS.cammy) < 0, 'Dive Kick boost must impose initiating counterplay penalty');

    const engCl = new Engine('ryu', 'chunli', { silent: true, seed: 25 });
    engCl.P('p2').boostsInPlay = [{ card: { ...findCard(CHARACTERS, 'chunli', 'lightning_legs'), uid: 'll' }, ownerId: 'p2' }];
    assert.ok(scoreOpponentBoostCounterplay(engCl.P('p2'), 2, true, CHARACTERS.chunli) < 0, 'Lightning Legs boost must impose counterplay penalty');

    const engMb = new Engine('ryu', 'mbison', { silent: true, seed: 25 });
    engMb.P('p2').gauge = makeGauge(NORMALS, 4);
    engMb.P('p2').boostsInPlay = [{ card: { ...findCard(CHARACTERS, 'mbison', 'psycho_crusher'), uid: 'pc' }, ownerId: 'p2' }];
    assert.ok(scoreOpponentBoostCounterplay(engMb.P('p2'), 2, true, CHARACTERS.mbison) < -0.5, 'Psycho Crusher boost at 4G must penalize initiation');
  }

  // B5: position-kernel keeps chunli.head_stomp_chunli and respects freeIfEmptyHand
  {
    const eng = new Engine('chunli', 'ryu', { silent: true, seed: 26 });
    const hs = { ...findCard(CHARACTERS, 'chunli', 'head_stomp_chunli'), uid: 'hs_1' };
    eng.P('p1').pos = 2; eng.P('p2').pos = 4;
    eng.P('p1').hand = [hs];
    const sAt2 = evaluateRelativePosition(2, 4, eng.P('p1'), eng.P('p2'), CHARACTERS.chunli, CHARACTERS.ryu, { engine: eng });
    const sAt6 = evaluateRelativePosition(0, 6, eng.P('p1'), eng.P('p2'), CHARACTERS.chunli, CHARACTERS.ryu, { engine: eng });
    assert.ok(sAt2 > sAt6, 'Chun-Li Head Stomp (range:null side-swap) must boost close-range position score');
  }

  // B6: Previously 0.00 boosts now score honestly positive
  {
    const engS = new Engine('sagat', 'ryu', { silent: true, seed: 27 });
    engS.P('p1').pos = 3; engS.P('p2').pos = 4;
    engS.P('p2').hand = [{ ...NORMALS[0], uid: 'o1' }, { ...NORMALS[1], uid: 'o2' }];
    const tu = findCard(CHARACTERS, 'sagat', 'tiger_uppercut');
    assert.equal(getBoostEffectSummary(tu, 1).oppHandDiscard, true, 'Tiger Uppercut boost summary must detect oppHandDiscard at Range 1');
    assert.ok(estimateQuickBoostValue(tu, engS.P('p1'), engS.P('p2'), 1, engS, CHARACTERS.sagat) > 0, 'Tiger Uppercut boost must score > 0 at Range 1');
    assert.ok(scoreContinuousBoostCard(findCard(CHARACTERS, 'chunli', 'lightning_legs'), 2) > 0, 'Chun-Li Lightning Legs boost must score > 0');

    const engCl = new Engine('chunli', 'ryu', { silent: true, seed: 28 });
    engCl.P('p2').hand = [{ ...NORMALS[0], uid: 'n1' }, { ...NORMALS[1], uid: 'n2' }, { ...NORMALS[2], uid: 'n3' }];
    assert.ok(estimateQuickBoostValue(findCard(CHARACTERS, 'chunli', 'hosenka'), engCl.P('p1'), engCl.P('p2'), 2, engCl, CHARACTERS.chunli) > 1.0, 'Hosenka boost must score > 1.0');

    const engCv = new Engine('cviper', 'ryu', { silent: true, seed: 29 });
    engCv.P('p1').discard = [findCard(CHARACTERS, 'cviper', 'burst_time')];
    const tm = findCard(CHARACTERS, 'cviper', 'temple_massage');
    assert.ok(estimateQuickBoostValue(tm, engCv.P('p1'), engCv.P('p2'), 2, engCv, CHARACTERS.cviper) > 0.5, 'Temple Massage boost must score > 0.5 with valid discard boost');
    const bdChoice = buildCanonicalBoostChoice(engCv, engCv.P('p1'), engCv.P('p2'), tm, [], globals);
    assert.equal(bdChoice.targetBoostKey, 'burst_time', 'Temple Massage must pick positive affordable Continuous Boost');

    // A8: M. Bison Exceed follow-up action does not double-startRound and consumes knownHandKeys
    const engMb = new Engine('mbison', 'ryu', { silent: true, seed: 31 });
    engMb.P('p1').gauge = makeGauge(NORMALS, 3);
    const h0 = { ...NORMALS[0], uid: 'mb_h0', key: 'sweep' };
    engMb.P('p1').hand = [h0, { ...NORMALS[1], uid: 'mb_h1', key: 'strike' }];
    engMb.P('p1').knownHandKeys = ['sweep'];
    const exStep = engMb.applyNeutralStep('p1', { type: 'exceed', followUpAction: true, handToGaugeUids: ['mb_h0'] });
    assert.equal(exStep.ok, true);
    assert.equal((engMb.P('p1').knownHandKeys || []).includes('sweep'), false, 'M. Bison Exceed follow-up must consume knownHandKeys');

    // A13/C2: afterSelfMove retreat_up_to/close_up_to + saikyo_haraigoshi hitChoice
    const devRev = findCard(CHARACTERS, 'mbison', 'devil_reverse');
    assert.equal(devRev.hooks.afterSelfMove.mode, 'retreat_up_to');
    const nmBoost = findCard(CHARACTERS, 'mbison', 'nightmare_booster');
    assert.equal(nmBoost.hooks.afterSelfMove.mode, 'close_up_to');
    const saikyo = findCard(CHARACTERS, 'dan', 'saikyo_haraigoshi');
    assert.equal(typeof saikyo.hooks.hitChoice.options, 'function');

    // B8: card_name weights confirmed revealedHand card at 24x
    const engCn = new Engine('mbison', 'ryu', { silent: true, seed: 32 });
    engCn.P('p1').pos = 2; engCn.P('p2').pos = 4;
    const revKey = 'hadoken_ryu';
    engCn.P('p2').revealedHand = [{ key: revKey }];
    const ssd = findCard(CHARACTERS, 'mbison', 'somersault_skull_diver');
    const cnChoice = buildCanonicalBoostChoice(engCn, engCn.P('p1'), engCn.P('p2'), ssd, [], globals);
    assert.equal(cnChoice.namedCardKey, revKey, 'card_name must prefer confirmed revealedHand card');

    // B6: Dan boosts score > 0
    const engDanB = new Engine('dan', 'ryu', { silent: true, seed: 33 });
    engDanB.P('p1').pos = 3; engDanB.P('p2').pos = 4;
    engDanB.P('p1').hand = [{ ...NORMALS[0], uid: 'dh1' }, { ...findCard(CHARACTERS, 'dan', 'koryuken'), uid: 'dh2' }];
    assert.ok(estimateQuickBoostValue(findCard(CHARACTERS, 'dan', 'saikyo_haraigoshi'), engDanB.P('p1'), engDanB.P('p2'), 1, engDanB, CHARACTERS.dan) > 0);
    assert.ok(estimateQuickBoostValue(findCard(CHARACTERS, 'dan', 'legendary_taunt'), engDanB.P('p1'), engDanB.P('p2'), 1, engDanB, CHARACTERS.dan) > 0);
    assert.ok(estimateQuickBoostValue(findCard(CHARACTERS, 'dan', 'shisso_buraiken'), engDanB.P('p1'), engDanB.P('p2'), 1, engDanB, CHARACTERS.dan) > 0);

    // Antisymmetry check with active SF8 boosts
    const engSym = new Engine('cviper', 'vega', { silent: true, seed: 30 });
    engSym.P('p1').boostsInPlay = [{ card: { ...findCard(CHARACTERS, 'cviper', 'burning_dance'), uid: 'bd' }, ownerId: 'p1' }];
    engSym.P('p2').pos = 8;
    const v1 = evaluateNeutralState(engSym, 'p1', CHARACTERS);
    const v2 = evaluateNeutralState(engSym, 'p2', CHARACTERS);
    assert.ok(Math.abs(v1 + v2) < 1e-12, `Antisymmetry violated: v1=${v1}, v2=${v2}`);

    // Follow-up AI outlier fixes: cviper burning_dance+strike & vega scarlet_terror triggersStrike
    const engCvBd = new Engine('cviper', 'ragna', { silent: true, seed: 34 });
    engCvBd.P('p1').pos = 2;
    engCvBd.P('p2').pos = 4;
    engCvBd.P('p1').exceeded = true;
    engCvBd.P('p1').hand = [
      { ...findCard(CHARACTERS, 'cviper', 'burning_dance'), uid: 'cv_bd_1' },
      { ...findCard(CHARACTERS, 'cviper', 'burning_kick'), uid: 'cv_bk_1' },
    ];
    const cvMacros = enumerateCanonicalNeutralMacros(engCvBd, 'p1', globals, { maxMacros: 40 });
    const bdStrike = cvMacros.find((m) => m.actionId === 'boost:burning_dance+strike');
    assert.ok(bdStrike && bdStrike.payload.followUpStrike === true, 'Exceeded C. Viper must enumerate boost:burning_dance+strike macro');

    const stSummary = getBoostEffectSummary(findCard(CHARACTERS, 'vega', 'scarlet_terror'), 2);
    assert.equal(stSummary.triggersStrike, true, 'Vega Scarlet Terror boost summary must report triggersStrike=true at edge probe');
  }
});
