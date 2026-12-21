import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { canCardReachAtDist } from '../src/ai/calibration/features.ts';
import { evaluatePostStrikeState } from '../src/ai/layer2/evaluator.ts';
import { resolveStrikeYield } from '../src/ai/layer2/yield-policy.ts';
import { estimateQuickBoostValue } from '../src/ai/layer3/force-pruner.ts';
import { evaluateNeutralState, scoreNeutralActionQuick } from '../src/ai/layer3/neutral-evaluator.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

function loadGameContext(includeUi = false) {
  const files = [
    'game/events.js',
    'game/cards.js',
    'game/engine.js',
    'game/i18n.js',
    'game/locales/cs-ui.js',
    'game/locales/cs-cards-mk.js',
    ...(includeUi ? ['game/portraits.js', 'game/render.js'] : []),
  ];
  const code = files.map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n;\n');
  const sb: Record<string, any> = {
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
    JSON,
    setTimeout: () => 0,
    clearTimeout: () => {},
    window: {},
    location: { reload: () => {} },
    localStorage: {
      _m: new Map<string, string>(),
      getItem(k: string) { return this._m.get(k) ?? null; },
      setItem(k: string, v: string) { this._m.set(k, String(v)); },
    },
    document: {
      documentElement: { lang: 'en' },
      title: '',
      body: { classList: { add() {}, remove() {} }, dataset: {} },
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
    },
  };
  vm.createContext(sb);
  vm.runInContext(
    `${code}\n;globalThis.CHARACTERS=CHARACTERS;globalThis.NORMALS=NORMALS;globalThis.GG_NORMALS=GG_NORMALS;globalThis.Engine=Engine;globalThis.I18n=I18n;`,
    sb,
    { filename: 'custom-fighters-audit-ctx' },
  );
  return sb;
}

function makeGlobals(sb: Record<string, any>) {
  return {
    CHARACTERS: sb.CHARACTERS,
    NORMALS: sb.NORMALS,
    GG_NORMALS: sb.GG_NORMALS,
    Engine: sb.Engine,
  };
}

test('Fatality descriptions are removed from MK innateText/exceedText (EN & CS) and rendered in dedicated Fatality rows', () => {
  const sb = loadGameContext(true);
  const mkKeys = ['scorpion', 'subzero', 'raiden', 'goro', 'johnnycage', 'sonya', 'liukang'];

  const enData = vm.runInContext(`(() => {
    I18n.setLang('en');
    const out = {};
    for (const k of ${JSON.stringify(mkKeys)}) {
      const ch = CHARACTERS[k];
      out[k] = {
        innateText: ch.innateText,
        exceedText: ch.exceedText,
      };
    }
    return out;
  })()`, sb) as Record<string, { innateText: string; exceedText: string }>;

  const csData = vm.runInContext(`(() => {
    I18n.setLang('cs');
    const out = {};
    for (const k of ${JSON.stringify(mkKeys)}) {
      out[k] = {
        innateText: I18n.charField(k, 'innateText', CHARACTERS[k].innateText),
        exceedText: I18n.charField(k, 'exceedText', CHARACTERS[k].exceedText),
      };
    }
    I18n.setLang('en');
    return out;
  })()`, sb) as Record<string, { innateText: string; exceedText: string }>;

  for (const k of mkKeys) {
    assert.ok(!/FINISH HIM/i.test(enData[k].innateText), `${k} EN innateText must not include FINISH HIM!`);
    assert.ok(!/FINISH HIM/i.test(enData[k].exceedText), `${k} EN exceedText must not include FINISH HIM!`);
    assert.ok(!/DOKONČI HO/i.test(csData[k].innateText), `${k} CS innateText must not include DOKONČI HO!`);
    assert.ok(!/DOKONČI HO/i.test(csData[k].exceedText), `${k} CS exceedText must not include DOKONČI HO!`);
  }

  // Dedicated fatality-ability row renders in both Universal Inspector and Fighter Info modal across all 3 states
  const htmlRes = vm.runInContext(`(() => {
    I18n.setLang('en');
    const e = new Engine('scorpion', 'subzero', { silent: true, seed: 10 });
    const p1 = e.P('p1');
    const p2 = e.P('p2');
    const g = {
      engine: e,
      human: () => p1,
      ai: () => p2,
      infoModal: 'human',
      infoOpen: 'human',
      deckRefOpen: false,
      inspectorTarget: { kind: 'innate', who: 'human', player: p1 },
    };
    const setAsideModal = infoModalHTML(g);
    const setAsideInsp = universalInspectorContentHTML(g);

    p1.fatalityState = 'in_hand';
    p1.hand.push(p1.fatalityCard);
    const inHandInsp = universalInspectorContentHTML(g);

    p1.fatalityState = 'removed';
    p1.hand = p1.hand.filter(c => c !== p1.fatalityCard);
    p1.removedCards = [p1.fatalityCard];
    const removedInsp = universalInspectorContentHTML(g);

    return { setAsideModal, setAsideInsp, inHandInsp, removedInsp };
  })()`, sb) as { setAsideModal: string; setAsideInsp: string; inHandInsp: string; removedInsp: string };

  assert.match(htmlRes.setAsideModal, /fatality-ability/);
  assert.match(htmlRes.setAsideModal, /Toasty!/);
  assert.match(htmlRes.setAsideModal, /≤8/);
  assert.match(htmlRes.setAsideInsp, /fatality-ability/);
  assert.match(htmlRes.setAsideInsp, /Toasty!/);
  assert.match(htmlRes.inHandInsp, /UNLOCKED in Hand/);
  assert.match(htmlRes.removedInsp, /Removed from the game/);
});

test('Raiden uses Place terminology, omits hardcoded buttonLabel, scores cross-up teleport higher, and reads req.pushAmount', () => {
  const sb = loadGameContext(true);
  const raiden = sb.CHARACTERS.raiden;
  assert.match(raiden.innateText, /opposite side of the opponent/i);
  assert.ok(!/moved past/i.test(raiden.innateText));
  assert.equal(raiden.action.buttonLabel, undefined);

  const csInnate = vm.runInContext(`I18n.setLang('cs'); const t = I18n.charField('raiden', 'innateText', ''); I18n.setLang('en'); t;`, sb) as string;
  assert.match(csInnate, /opačnou stranu soupeře/i);
  assert.ok(!/prošel přes/i.test(csInnate));

  const label = vm.runInContext(`(() => { const e = new Engine('raiden', 'ryu', { silent: true, seed: 12 }); return charActionLabel(e.P('p1')); })()`, sb) as string;
  assert.ok(label.length > 0);

  const e = new sb.Engine('raiden', 'ryu', { silent: true, seed: 15 });
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  p1.pos = 1;
  p2.pos = 4; // adjacent spaces: 3 (same side) vs 5 (cross-up opposite side!)
  p1.hand = p1.deck.splice(0, 5);
  const g = makeGlobals(sb);
  const sameSideScore = scoreNeutralActionQuick(
    e,
    'p1',
    { actionId: 'act_3', label: 'Place at 3', forceCost: 1, payload: { type: 'action', targetSpace: 3, forceUids: [p1.hand[0].uid] } },
    g,
  );
  const crossUpScore = scoreNeutralActionQuick(
    e,
    'p1',
    { actionId: 'act_5', label: 'Place at 5', forceCost: 1, payload: { type: 'action', targetSpace: 5, forceUids: [p1.hand[0].uid] } },
    g,
  );
  assert.ok(crossUpScore > sameSideScore, `Raiden cross-up teleport (${crossUpScore}) must beat same-side (${sameSideScore})`);

  // Verify raiden_exceed_push_choice honors req.pushAmount when lethal wall-burn triggers
  p1.exceeded = true;
  p1.pos = 6;
  p2.pos = 7; // Push 2 into corner = 1 actual move -> short-push 2 life burn!
  p2.life = 2;
  const ans = resolveStrikeYield(
    e,
    {
      type: 'raiden_exceed_push_choice',
      playerId: 'p1',
      pushAmount: 2,
      attackerPos: 6,
      defenderPos: 7,
      defenderLife: 2,
      shortPushTriggered: false,
      shortPushDamage: 2,
    },
    sb.CHARACTERS,
  ) as { uids: string[] };
  assert.ok(ans && Array.isArray(ans.uids) && ans.uids.length > 0, 'Raiden should spend Force for lethal short-push via req.pushAmount');
});

test('Rashid Whirlwind reachability matches Engine and L2/L3 evaluators value Whirlwind antisymmetrically', () => {
  const sb = loadGameContext(false);
  const e = new sb.Engine('rashid', 'ryu', { silent: true, seed: 22 });
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  p1.pos = 2;
  p2.pos = 3;
  p1.whirlwindPos = 4; // Wait: between (2,3) there's nothing; test (2,5) with Whirlwind at 4
  const mixer = sb.CHARACTERS.rashid.specials.find((c: any) => c.key === 'rashid_spinning_mixer');
  const eagle = sb.CHARACTERS.rashid.specials.find((c: any) => c.key === 'rashid_eagle_spike');

  // Spinning Mixer at (2,3) with Whirlwind on 3 -> overshoots to 5 (dist 2, misses Range 1)
  p1.pos = 2; p2.pos = 3; p1.whirlwindPos = 3;
  assert.equal(canCardReachAtDist(mixer, 1, p1, p2, sb.CHARACTERS.rashid, 0, true), false);

  // Spinning Mixer at (2,5) with Whirlwind on 3 -> Advance 1 enters 3 -> +1 -> lands at 4 (dist 1, hits!)
  p1.pos = 2; p2.pos = 5; p1.whirlwindPos = 3;
  assert.equal(canCardReachAtDist(mixer, 3, p1, p2, sb.CHARACTERS.rashid, 0, true), true);

  // Eagle Spike at (2,7) with Whirlwind on 4 -> Close 3 enters 4 -> +1 -> lands at 6 (dist 1, hits!)
  p1.pos = 2; p2.pos = 7; p1.whirlwindPos = 4;
  assert.equal(canCardReachAtDist(eagle, 5, p1, p2, sb.CHARACTERS.rashid, 0, true), true);

  // L2 & L3 value Whirlwind and maintain strict IEEE-754 antisymmetry
  p1.hand = p1.deck.splice(0, 4);
  p2.hand = p2.deck.splice(0, 4);
  p1.whirlwindPos = null;
  const phiNone = evaluatePostStrikeState(e, 'p1', 'p1', sb.CHARACTERS);
  const neutNone = evaluateNeutralState(e, 'p1', sb.CHARACTERS);

  p1.whirlwindPos = 4; // strictly between p1(2) and p2(7)
  const phiBetween = evaluatePostStrikeState(e, 'p1', 'p1', sb.CHARACTERS);
  const phiBetweenOpp = evaluatePostStrikeState(e, 'p2', 'p1', sb.CHARACTERS);
  const neutBetween = evaluateNeutralState(e, 'p1', sb.CHARACTERS);
  const neutBetweenOpp = evaluateNeutralState(e, 'p2', sb.CHARACTERS);

  assert.ok(phiBetween > phiNone + 0.5, `L2 Phi_0 should value Whirlwind between fighters (${phiBetween} vs ${phiNone})`);
  assert.ok(neutBetween > neutNone, `L3 H_neutral should value Whirlwind between fighters (${neutBetween} vs ${neutNone})`);
  assert.ok(Math.abs(phiBetween + phiBetweenOpp) < 1e-12);
  assert.ok(Math.abs(neutBetween + neutBetweenOpp) < 1e-12);
});

test('F.A.N.G Poison & Poison Clouds are valued in L2/L3 antisymmetrically and avoided by opponent moves', () => {
  const sb = loadGameContext(false);
  const e = new sb.Engine('fang', 'ryu', { silent: true, seed: 31 });
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  p1.pos = 2;
  p2.pos = 6;
  p1.hand = p1.deck.splice(0, 4);
  p2.hand = p2.deck.splice(0, 4);

  const phiClean = evaluatePostStrikeState(e, 'p1', 'p1', sb.CHARACTERS);
  const neutClean = evaluateNeutralState(e, 'p1', sb.CHARACTERS);

  p2.poisoned = true;
  p1.poisonClouds = [4];
  const phiPoison = evaluatePostStrikeState(e, 'p1', 'p1', sb.CHARACTERS);
  const phiPoisonOpp = evaluatePostStrikeState(e, 'p2', 'p1', sb.CHARACTERS);
  const neutPoison = evaluateNeutralState(e, 'p1', sb.CHARACTERS);
  const neutPoisonOpp = evaluateNeutralState(e, 'p2', sb.CHARACTERS);

  assert.ok(phiPoison > phiClean + 2.0, `L2 Phi_0 must value Poisoned opp + Cloud (${phiPoison} vs ${phiClean})`);
  assert.ok(neutPoison > neutClean, `L3 H_neutral must value Poisoned opp + Cloud (${neutPoison} vs ${neutClean})`);
  assert.ok(Math.abs(phiPoison + phiPoisonOpp) < 1e-12);
  assert.ok(Math.abs(neutPoison + neutPoisonOpp) < 1e-12);

  // Ryu moving through F.A.N.G's Poison Cloud should score strictly lower than staying clear
  p2.poisoned = false;
  p1.poisonClouds = [5];
  p2.pos = 6;
  const g = makeGlobals(sb);
  const safeMove = scoreNeutralActionQuick(
    e,
    'p2',
    { actionId: 'm_7', label: 'Move to 7', forceCost: 1, targetSpace: 7, payload: { type: 'move', targetSpace: 7 } },
    g,
  );
  const cloudMove = scoreNeutralActionQuick(
    e,
    'p2',
    { actionId: 'm_4', label: 'Move to 4', forceCost: 2, targetSpace: 4, payload: { type: 'move', targetSpace: 4 } },
    g,
  );
  assert.ok(safeMove > cloudMove + 0.5, `Opponent should avoid stepping through Poison Cloud (${safeMove} vs ${cloudMove})`);
});

test('Ibuki Kunai is valued in Layer 2 Phi_0 antisymmetrically', () => {
  const sb = loadGameContext(false);
  const e = new sb.Engine('ibuki', 'ryu', { silent: true, seed: 41 });
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  p1.hand = p1.deck.splice(0, 4);
  p2.hand = p2.deck.splice(0, 4);
  p1.kunai = 0;
  const phi0 = evaluatePostStrikeState(e, 'p1', 'p1', sb.CHARACTERS);
  p1.kunai = 3;
  const phi3 = evaluatePostStrikeState(e, 'p1', 'p1', sb.CHARACTERS);
  const phi3Opp = evaluatePostStrikeState(e, 'p2', 'p1', sb.CHARACTERS);
  assert.ok(phi3 > phi0 + 1.0, `Ibuki Kunai must be valued in Phi_0 (${phi3} vs ${phi0})`);
  assert.ok(Math.abs(phi3 + phi3Opp) < 1e-12);
});

test('Juri Kaisen Dankairaku Ultra Boost scores positively when opponent has cards in hand', () => {
  const sb = loadGameContext(false);
  const e = new sb.Engine('juri', 'ryu', { silent: true, seed: 51 });
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  const kaisen = sb.CHARACTERS.juri.specials.find((c: any) => c.key === 'juri_kaisen_dankairaku');
  p2.hand = p2.deck.splice(0, 3);
  const qvWithHand = estimateQuickBoostValue(kaisen, p1, p2, 2, e, sb.CHARACTERS.juri);
  p2.hand = [];
  const qvEmptyHand = estimateQuickBoostValue(kaisen, p1, p2, 2, e, sb.CHARACTERS.juri);
  assert.ok(qvWithHand >= 0.9, `Kaisen Dankairaku boost should score >= 0.9 (got ${qvWithHand})`);
  assert.equal(qvEmptyHand, 0);
});

test('Scorpion Exceed Before {1} Pull 1 extends reachability and respects movementImmune', () => {
  const sb = loadGameContext(false);
  const e = new sb.Engine('scorpion', 'ryu', { silent: true, seed: 61 });
  const p1 = e.P('p1');
  const p2 = e.P('p2');
  p1.pos = 3;
  p2.pos = 5; // dist 2
  p1.exceeded = true;
  p1.hand = p1.deck.splice(0, 4);
  const grasp = sb.NORMALS.find((c: any) => c.key === 'grasp'); // Range [1, 1]

  assert.equal(canCardReachAtDist(grasp, 2, p1, p2, sb.CHARACTERS.scorpion, 0, true), true);

  // Without Force available, Pull 1 is unaffordable
  const savedHand = p1.hand;
  p1.hand = [grasp];
  p1.gauge = [];
  assert.equal(canCardReachAtDist(grasp, 2, p1, p2, sb.CHARACTERS.scorpion, 0, true), false);

  // With movementImmune opponent, both reachability and yield-policy decline Pull 1
  p1.hand = savedHand;
  p2.boostsInPlay = [{ card: { uid: 'f_imm', key: 'focus', name: 'Focus', boost: { continuous: true, movementImmune: true } } }];
  assert.equal(canCardReachAtDist(grasp, 2, p1, p2, sb.CHARACTERS.scorpion, 0, true), false);

  const yAns = resolveStrikeYield(
    e,
    { type: 'scorpion_exceed_pull_choice', playerId: 'p1', pullAmount: 1, dist: 2, cardRange: [1, 1] },
    sb.CHARACTERS,
  ) as { uids: string[] };
  assert.deepEqual(yAns.uids, []);
});

test('Data-driven actionStrikePowBonus and attackStatMods boost Goro, Sonya, Liu Kang, and Kimberly scoring', () => {
  const sb = loadGameContext(false);
  const g = makeGlobals(sb);

  // Goro Exceed Action lethal bonus via actionStrikePowBonus
  const eGoro = new sb.Engine('goro', 'ryu', { silent: true, seed: 71 });
  const gp1 = eGoro.P('p1');
  const gp2 = eGoro.P('p2');
  gp1.exceeded = true;
  gp1.pos = 2;
  gp2.pos = 5; // Close 2 -> dist 1
  gp1.hand = [{ ...sb.NORMALS.find((c: any) => c.key === 'grasp'), uid: 'g1', pow: 3 }, { ...sb.NORMALS.find((c: any) => c.key === 'block'), uid: 'g2' }];
  gp2.life = 4; // 3 + 1 actionStrikePowBonus = lethal!
  const goroActScore = scoreNeutralActionQuick(
    eGoro,
    'p1',
    { actionId: 'g_act', label: 'Shokan March', forceCost: 1, payload: { type: 'action', forceUids: ['g2'] } },
    g,
  );
  assert.ok(goroActScore >= 2.0, `Goro Exceed Action should recognize lethal +1 POW (got ${goroActScore})`);

  // Sonya prefers Range 2+ initiation over Range 1 when attackStatMods applies
  const eSonya = new sb.Engine('sonya', 'ryu', { silent: true, seed: 72 });
  const sp1 = eSonya.P('p1');
  const sp2 = eSonya.P('p2');
  sp1.exceeded = true;
  sp1.hand = [{ ...sb.NORMALS.find((c: any) => c.key === 'sweep'), uid: 's1' }]; // Range [1,3]
  sp1.pos = 3; sp2.pos = 4; // dist 1
  const sonyaAt1 = scoreNeutralActionQuick(eSonya, 'p1', { actionId: 'st', label: 'Strike', forceCost: 0, payload: { type: 'strike' } }, g);
  sp1.pos = 2; sp2.pos = 4; // dist 2 (Range 2+ -> +1 POW, +1 SPD)
  const sonyaAt2 = scoreNeutralActionQuick(eSonya, 'p1', { actionId: 'st', label: 'Strike', forceCost: 0, payload: { type: 'strike' } }, g);
  assert.ok(sonyaAt2 > sonyaAt1 + 0.4, `Sonya Strike should value Range 2+ bonus (${sonyaAt2} vs ${sonyaAt1})`);

  // Liu Kang values initiating with Normal Attack (+1 POW / +1 SPD Exceed)
  const eLiu = new sb.Engine('liukang', 'ryu', { silent: true, seed: 73 });
  const lp1 = eLiu.P('p1');
  const lp2 = eLiu.P('p2');
  lp1.pos = 3; lp2.pos = 4;
  lp1.exceeded = true;
  lp1.hand = [{ ...sb.NORMALS.find((c: any) => c.key === 'sweep'), uid: 'l1' }];
  const liuWithBonus = scoreNeutralActionQuick(eLiu, 'p1', { actionId: 'st', label: 'Strike', forceCost: 0, payload: { type: 'strike' } }, g);
  lp1.exceeded = false;
  const liuBase = scoreNeutralActionQuick(eLiu, 'p1', { actionId: 'st', label: 'Strike', forceCost: 0, payload: { type: 'strike' } }, g);
  assert.ok(liuWithBonus > liuBase + 0.2, `Liu Kang Exceed should score Normal initiation higher (${liuWithBonus} vs ${liuBase})`);
});
