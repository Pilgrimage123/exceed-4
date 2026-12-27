import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { canCardReachAtDist, getBoostEffectSummary, getCancelBehaviorInfo } from '../src/ai/calibration/features.ts';
import { buildCardPoolFromRawData } from '../src/ai/layer1/roster-adapter.ts';
import { resolveCharacterPersona } from '../src/ai/layer3/persona.ts';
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
    'game/locales/cs-cards-ga.js',
    'game/locales/cs-cards-ff.js',
    'game/locales/cs-cards-sor.js',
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
  assert.match(htmlRes.setAsideModal, /≤7/);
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

  // Spinning Mixer at (2,3) with Whirlwind on 3 -> overshoots to 5 (dist 2, NOW hits widened Range 1-2!)
  p1.pos = 2; p2.pos = 3; p1.whirlwindPos = 3;
  assert.equal(canCardReachAtDist(mixer, 1, p1, p2, sb.CHARACTERS.rashid, 0, true), true);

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

test('Wave 4 Custom SF regressions (A1-A5, B1-B6, B8, B11): Laura, Rose, Birdie, Rashid, FANG, Blanka, Dhalsim, Juri, Ibuki, Kimberly', () => {
  const sb = loadGameContext(false);
  const { Engine, CHARACTERS, NORMALS } = sb;
  const blockCard = NORMALS.find((c: any) => c.key === 'block');

  // A2: Rose & Birdie keep defensive ARM/GRD on Block (alwaysMiss: true)
  const roseModDef = CHARACTERS.rose.attackStatMods({ exceeded: true }, blockCard, { initiator: false, dist: 1 });
  assert.equal(roseModDef.arm, 1);
  assert.equal(roseModDef.grd, 1);
  assert.equal(roseModDef.pow ?? 0, 0);
  const birdieModBlock = CHARACTERS.birdie.attackStatMods({ exceeded: true }, blockCard, { initiator: false, dist: 2 });
  assert.equal(birdieModBlock.arm, 1);
  assert.equal(birdieModBlock.pow ?? 0, 0);

  // A3: Birdie onExceed preserves Range 2-3 sweet spot ("Pull up to 2")
  const eBirdie = new Engine('birdie', 'ryu', { silent: true, seed: 101 });
  const bp1 = eBirdie.P('p1'); const bp2 = eBirdie.P('p2');
  bp1.pos = 1; bp2.pos = 4; // dist 3
  bp1.life = 20;
  CHARACTERS.birdie.onExceed(eBirdie, bp1, bp2, {});
  assert.equal(Math.abs(bp2.pos - bp1.pos), 3, 'Birdie Exceed at Range 3 must not pull opponent to Range 1');
  assert.equal(bp1.life, 22);

  // A4: Rashid Altair at <=8 Life still requires Whirlwind on attacker/defender space
  const eRashid = new Engine('rashid', 'ryu', { silent: true, seed: 102 });
  const rp1 = eRashid.P('p1'); const rp2 = eRashid.P('p2');
  rp1.pos = 2; rp2.pos = 4; rp1.life = 6; rp1.whirlwindPos = null;
  rp1.gauge = [{ uid: 'rg1', key: 'cross', type: 'normal' }, { uid: 'rg2', key: 'cross', type: 'normal' }, { uid: 'rg3', key: 'cross', type: 'normal' }];
  const altair = CHARACTERS.rashid.specials.find((c: any) => c.key === 'rashid_altair');
  const genNoWW = eRashid.resolveStrikeSteps({
    initiator: 'p1',
    attackerSel: { card: altair, fromWildSwing: false, isEX: false },
    defenderSel: { card: blockCard, fromWildSwing: false, isEX: false },
  });
  let sr = genNoWW.next();
  while (!sr.done) sr = genNoWW.next({});
  // Base POW 6 - Block ARM 2 = 4 (NOT +2 POW from <=8 Life bypass)
  assert.equal(30 - rp2.life, 4, 'Altair at <=8 Life without Whirlwind must NOT gain +2 POW');

  // A4: getAdvanceSpaces includes Rashid Tailwind +1
  const eTw = new Engine('rashid', 'ryu', { silent: true, seed: 103 });
  eTw.P('p1').pos = 0; eTw.P('p2').pos = 6; eTw.P('p1').whirlwindPos = 1;
  const advRes = eTw.getAdvanceSpaces(eTw.P('p1'), eTw.P('p2'), 1, 2);
  assert.ok(advRes.spaces.includes(3), `Tailwind getAdvanceSpaces must include landing space 3 (got ${advRes.spaces})`);

  // B1: critical.rangeMaxBonus & freeCriticalMinRange across features.ts and Layer 1
  const eBlanka = new Engine('blanka', 'ryu', { silent: true, seed: 104 });
  eBlanka.P('p1').pos = 0; eBlanka.P('p2').pos = 2;
  eBlanka.P('p1').gauge = [{ uid: 'bg1', key: 'cross', type: 'normal' }];
  const elec = CHARACTERS.blanka.specials.find((c: any) => c.key === 'blanka_electric_thunder');
  assert.equal(canCardReachAtDist(elec, 2, eBlanka.P('p1'), eBlanka.P('p2'), CHARACTERS.blanka, 0, true), true);

  const eSim = new Engine('dhalsim', 'ryu', { silent: true, seed: 105 });
  eSim.P('p1').pos = 0; eSim.P('p2').pos = 6; eSim.P('p1').exceeded = true;
  const yogaFire = CHARACTERS.dhalsim.specials.find((c: any) => c.key === 'dhalsim_yoga_fire');
  assert.equal(canCardReachAtDist(yogaFire, 6, eSim.P('p1'), eSim.P('p2'), CHARACTERS.dhalsim, 0, true), true);

  // B1: Kimberly Shuriken Bomb reachable at Range 2 (base) AND Range 5 (Critical)
  const eKim = new Engine('kimberly', 'ryu', { silent: true, seed: 106 });
  eKim.P('p1').pos = 0; eKim.P('p2').pos = 5;
  eKim.P('p1').gauge = [{ uid: 'kg1', key: 'cross', type: 'normal' }];
  const shuriken = CHARACTERS.kimberly.specials.find((c: any) => c.key === 'kimberly_shuriken_bomb');
  assert.equal(canCardReachAtDist(shuriken, 5, eKim.P('p1'), eKim.P('p2'), CHARACTERS.kimberly, 0, true), true);
  assert.equal(canCardReachAtDist(shuriken, 2, eKim.P('p1'), eKim.P('p2'), CHARACTERS.kimberly, 0, true), true);

  // B2: juri_shikusen no longer gives opponent a draw
  const shikusen = CHARACTERS.juri.specials.find((c: any) => c.key === 'juri_shikusen');
  const shikSum = getBoostEffectSummary(shikusen, 2);
  assert.equal(shikSum.draw, 0);
  assert.equal(shikSum.oppDraw, 0);

  // B3: Exceeded Juri at 0 Fuha reaches Range 6 with Saihasho in Layer 1
  const juriPool = buildCardPoolFromRawData(CHARACTERS.juri, NORMALS);
  assert.equal(juriPool.canReach(juriPool.cards.find((c) => c.key === 'juri_saihasho')!, 6, { oppExceeded: true, oppFuhaCount: 0, isInitiating: true }), true);

  // B3: Wall-clamp on Before: Retreat in Layer 1 (ibuki_kasumi_suzaku at (0,1) false; rose_soul_piede at (0,3) true)
  const ibukiPool = buildCardPoolFromRawData(CHARACTERS.ibuki, NORMALS);
  assert.equal(ibukiPool.canReach(ibukiPool.cards.find((c) => c.key === 'ibuki_kasumi_suzaku')!, 1, { oppPos: 0, ourPos: 1, isInitiating: true }), false);
  const rosePool = buildCardPoolFromRawData(CHARACTERS.rose, NORMALS);
  assert.equal(rosePool.canReach(rosePool.cards.find((c) => c.key === 'rose_soul_piede')!, 3, { oppPos: 0, ourPos: 3, isInitiating: true }), true);

  // B4: F.A.N.G persona preferredRanges accepted as [2, 4] (not fallback [1, 2])
  const fangPersona = resolveCharacterPersona(CHARACTERS.fang);
  assert.equal(fangPersona.preferredRanges[0], 2);
  assert.equal(fangPersona.preferredRanges[1], 4);

  // B5: Ibuki Kunai reaches Range 6 with 2 Kunai
  const eIbuki = new Engine('ibuki', 'ryu', { silent: true, seed: 107 });
  eIbuki.P('p1').pos = 0; eIbuki.P('p2').pos = 6; eIbuki.P('p1').kunai = 2;
  const kunaiCard = CHARACTERS.ibuki.specials.find((c: any) => c.key === 'ibuki_kunai');
  assert.equal(canCardReachAtDist(kunaiCard, 6, eIbuki.P('p1'), eIbuki.P('p2'), CHARACTERS.ibuki, 0, true), true);

  // B6: Rashid Ysaar After moves Whirlwind toward opponent instead of declining
  const eYs = new Engine('rashid', 'ryu', { silent: true, seed: 108 });
  eYs.P('p1').pos = 1; eYs.P('p2').pos = 4; eYs.P('p1').whirlwindPos = 2;
  const ysChoice = resolveStrikeYield(
    eYs,
    {
      type: 'named_choice_effect',
      playerId: 'p1',
      promptText: 'Ysaar — Move Whirlwind toward opponent:',
      options: [{ key: 'move_1', label: 'Move Whirlwind 1' }, { key: 'move_2', label: 'Move Whirlwind 2' }],
      allowDecline: true,
    },
    CHARACTERS,
  );
  assert.equal(ysChoice, 'move_2');

  // B8: Dhalsim Yoga Teleport bypasses opponent rangeImmuneRanges by landing closer
  const eTele = new Engine('dhalsim', 'balrog', { silent: true, seed: 109 });
  eTele.P('p1').pos = 1; eTele.P('p2').pos = 5;
  eTele.P('p2').boostsInPlay = [{ card: CHARACTERS.balrog.specials.find((c: any) => c.key === 'balrog_turn_punch') }];
  const tele = CHARACTERS.dhalsim.specials.find((c: any) => c.key === 'dhalsim_yoga_teleport');
  assert.equal(canCardReachAtDist(tele, 4, eTele.P('p1'), eTele.P('p2'), CHARACTERS.dhalsim, 0, true), true);

  // B11: Birdie Banana Break summarizes gainLife: 2 and Balrog Dash Straight summarizes drawIfCharged: 1
  const banana = CHARACTERS.birdie.specials.find((c: any) => c.key === 'birdie_banana_break');
  assert.equal(getBoostEffectSummary(banana, 3).gainLife, 2);
  const dashStraight = CHARACTERS.balrog.specials.find((c: any) => c.key === 'balrog_dash_straight');
  assert.equal(getBoostEffectSummary(dashStraight, 2).drawIfCharged, 1);

  // A12: Laura attackStatMods requires hadAdvantageThisTurn, not loose player.advantage
  assert.equal(CHARACTERS.laura.attackStatMods({ exceeded: false, advantage: true, turnState: {} }, blockCard.alwaysMiss ? NORMALS.find((c: any) => c.key === 'sweep') : blockCard, { initiator: true }).spd ?? 0, 0);
  assert.equal(CHARACTERS.laura.attackStatMods({ exceeded: true, turnState: { hadAdvantageThisTurn: true } }, NORMALS.find((c: any) => c.key === 'sweep'), { initiator: true }).grd, 1);
  assert.equal(CHARACTERS.laura.attackStatMods({ exceeded: true, turnState: { hadAdvantageThisTurn: true } }, NORMALS.find((c: any) => c.key === 'sweep'), { initiator: true }).spd, 1);
  assert.equal(CHARACTERS.laura.attackStatMods({ exceeded: true, turnState: {} }, CHARACTERS.laura.specials[0], { initiator: false, dist: 1 }).pow, 1);
});

test('Wave 4 Custom SF 72-position reachability parity sweep (Engine vs features.ts)', () => {
  const sb = loadGameContext(false);
  const { Engine, CHARACTERS, NORMALS } = sb;
  const wave4Keys = ['blanka', 'dhalsim', 'balrog', 'juri', 'ehonda', 'ibuki', 'rashid', 'fang', 'kimberly', 'rose', 'laura', 'birdie'];
  const blockCard = NORMALS.find((c: any) => c.key === 'block');
  const mismatches: string[] = [];

  for (const ck of wave4Keys) {
    const ch = CHARACTERS[ck];
    assert.ok(ch.persona, `${ck} must have explicit persona`);
    const resolved = resolveCharacterPersona(ch);
    assert.equal(resolved.preferredRanges.length, 2, `${ck} persona preferredRanges must have length 2`);
    const allCards = (ch.specials || []).filter((c: any) => c && !c.alwaysMiss && c.range);

    for (const card of allCards) {
      for (const exceeded of [false, true]) {
        for (const isInit of [true, false]) {
          for (let p1Pos = 0; p1Pos <= 8; p1Pos++) {
            for (let p2Pos = 0; p2Pos <= 8; p2Pos++) {
              if (p1Pos === p2Pos) continue;
              const eng = new Engine(ck, 'ryu', { silent: true, seed: 7 });
              const p1 = eng.P('p1');
              const p2 = eng.P('p2');
              p1.pos = p1Pos;
              p2.pos = p2Pos;
              p1.exceeded = exceeded;
              p1.gauge = [{ uid: 'g1', key: 'cross', type: 'normal' }, { uid: 'g2', key: 'cross', type: 'normal' }, { uid: 'g3', key: 'cross', type: 'normal' }];
              const dist = Math.abs(p1Pos - p2Pos);
              const featReach = canCardReachAtDist(card, dist, p1, p2, ch, 0, isInit);
              if (featReach) continue;

              // Only check false-negatives: if Engine actually lands a hit from card when features says false.
              let hitOccurred = false;
              const initId = isInit ? 'p1' : 'p2';
              const aSel = isInit ? { card, fromWildSwing: false, isEX: false } : { card: blockCard, fromWildSwing: false, isEX: false };
              const dSel = isInit ? { card: blockCard, fromWildSwing: false, isEX: false } : { card, fromWildSwing: false, isEX: false };
              const startLife = p2.life;
              const gen = eng.resolveStrikeSteps({ initiator: initId, attackerSel: aSel, defenderSel: dSel });
              let step = gen.next();
              let guard = 0;
              while (!step.done && guard++ < 40) {
                const req = step.value;
                if (req && req.type === 'self_move' && Array.isArray(req.spaces) && req.spaces.length > 0) {
                  step = gen.next(req.defaultSpace != null ? req.defaultSpace : req.spaces[0]);
                } else {
                  step = gen.next({});
                }
              }
              const res = step.value;
              if (res && res.hits && res.hits.p1) hitOccurred = true;
              else if (!res && p2.life < startLife && !p2.poisoned) hitOccurred = true;
              if (hitOccurred) {
                mismatches.push(`${ck}.${card.key} ${exceeded ? 'EX' : 'IN'}/${isInit ? 'I' : 'D'}@(${p1Pos},${p2Pos}) eng=true feat=false`);
                if (mismatches.length >= 20) break;
              }
            }
          }
        }
      }
    }
  }
  assert.deepEqual(mismatches, [], `Wave 4 false-negative mismatches:\n${mismatches.join('\n')}`);
});

test('Wave 5 Custom MK/BB/GGST regressions (B1, B3-B10): Fatality in_hand, Retreat minAmount, boostClose, Scorpion, Sub-Zero, Raiden, Makoto, Slayer', () => {
  const sb = loadGameContext(false);
  const { Engine, CHARACTERS, NORMALS, GG_NORMALS } = sb;
  const g = makeGlobals(sb);

  // B1: In-hand Fatality reads threshold from player.hand (not fallback 8) and gates proactive Strike on reachability
  const eSub = new Engine('subzero', 'ryu', { silent: true, seed: 201 });
  const sp1 = eSub.P('p1'); const sp2 = eSub.P('p2');
  const spineRip = CHARACTERS.subzero.specials.find((c: any) => c.key === 'subzero_spine_rip'); // threshold 6, range [1,2]
  sp1.fatalityCard = null;
  sp1.fatalityState = 'in_hand';
  sp1.hand = [{ ...spineRip, uid: 'fat1' }];
  sp1.gauge = [{ uid: 'g1', key: 'cross', type: 'normal' }, { uid: 'g2', key: 'cross', type: 'normal' }];
  sp1.pos = 0; sp2.pos = 7; sp2.life = 8; // over threshold 6 AND out of range!
  const outOfRangeScore = scoreNeutralActionQuick(eSub, 'p1', { actionId: 'strike', label: 'Strike', forceCost: 0, payload: { type: 'strike' } }, g);
  assert.equal(outOfRangeScore, -2.6, 'Over-threshold out-of-range in-hand Fatality must NOT score as live Strike');

  // B3: Sonya Tactical Roll (Range 2-4, Retreat 1 or 2) reaches dist 2 against wall (pos 0 vs 2 -> dist 2..3)
  const sonyaPool = buildCardPoolFromRawData(CHARACTERS.sonya, NORMALS);
  const tactRoll = sonyaPool.cards.find((c) => c.key === 'sonya_tactical_roll')!;
  assert.equal(sonyaPool.canReach(tactRoll, 2, { oppPos: 2, ourPos: 0, isInitiating: true }), true);

  const subPool = buildCardPoolFromRawData(CHARACTERS.subzero, NORMALS);
  const iceKlone = subPool.cards.find((c) => c.key === 'subzero_ice_klone')!;
  assert.equal(subPool.canReach(iceKlone, 3, { oppPos: 1, ourPos: 4, isInitiating: true }), false);

  // B4: Layer 1 grantsBeforeClose applied on Before: Advance & Before: Retreat (makoto, slayer)
  const makotoPool = buildCardPoolFromRawData(CHARACTERS.makoto, NORMALS);
  const asteroid = makotoPool.cards.find((c) => c.key === 'makoto_asteroid_vision')!;
  assert.equal(makotoPool.canReach(asteroid, 6, { oppPos: 1, ourPos: 7, isInitiating: true, boostMods: { grantsBeforeClose: 2 } }), true);
  const slayerPool = buildCardPoolFromRawData(CHARACTERS.slayer, GG_NORMALS);
  const dandy = slayerPool.cards.find((c) => c.key === 'slayer_dandy_step')!;
  assert.equal(slayerPool.canReach(dandy, 3, { oppPos: 1, ourPos: 4, isInitiating: true, boostMods: { grantsBeforeClose: 1 } }), true);
  assert.equal(slayerPool.canReach(dandy, 5, { oppPos: 1, ourPos: 6, isInitiating: true, boostMods: { grantsBeforeClose: 1 } }), false);

  // B5: Scorpion Exceed Pull after Before: Advance on scorpion_hellport at (0,1)
  const eScorp = new Engine('scorpion', 'ryu', { silent: true, seed: 202 });
  eScorp.P('p1').pos = 0; eScorp.P('p2').pos = 1; eScorp.P('p1').exceeded = true;
  eScorp.P('p1').hand = [{ ...NORMALS.find((c: any) => c.key === 'cross'), uid: 'h1' }];
  const hellport = CHARACTERS.scorpion.specials.find((c: any) => c.key === 'scorpion_hellport');
  assert.equal(canCardReachAtDist(hellport, 1, eScorp.P('p1'), eScorp.P('p2'), CHARACTERS.scorpion, 0, true), true);
  const scorpPool = buildCardPoolFromRawData(CHARACTERS.scorpion, NORMALS);
  const scorpSpear = scorpPool.cards.find((c) => c.key === 'scorpion_spear')!;
  assert.equal(scorpPool.canReach(scorpSpear, 5, { oppExceeded: true, oppPos: 0, ourPos: 5, isInitiating: true }), true);

  // B7: Sub-Zero Ice Klone Boost grantsBeforeRetreat back-wall clamp at (0,3)
  const eSubWall = new Engine('subzero', 'ryu', { silent: true, seed: 203 });
  eSubWall.P('p1').pos = 0; eSubWall.P('p2').pos = 3;
  eSubWall.P('p1').boostsInPlay = [{ card: CHARACTERS.subzero.specials.find((c: any) => c.key === 'subzero_ice_klone') }];
  const sweep = NORMALS.find((c: any) => c.key === 'sweep');
  assert.equal(canCardReachAtDist(sweep, 3, eSubWall.P('p1'), eSubWall.P('p2'), CHARACTERS.subzero, 0, true), true);

  // B8: Scorpion Persona style is valid ('footsies', not rejected 'midrange')
  assert.equal(resolveCharacterPersona(CHARACTERS.scorpion).style, 'footsies');

  // B9: teleport_adjacent scores higher at dist >= 3 than dist <= 2 (raiden_sparkport)
  const eRaid = new Engine('raiden', 'ryu', { silent: true, seed: 204 });
  const spark = CHARACTERS.raiden.specials.find((c: any) => c.key === 'raiden_sparkport');
  const qvFar = estimateQuickBoostValue(spark, eRaid.P('p1'), eRaid.P('p2'), 6, eRaid, CHARACTERS.raiden);
  const qvNear = estimateQuickBoostValue(spark, eRaid.P('p1'), eRaid.P('p2'), 1, eRaid, CHARACTERS.raiden);
  assert.ok(qvFar > qvNear, `teleport_adjacent should score higher far (${qvFar}) than near (${qvNear})`);

  // B10: Exceeded Makoto and Counter-redesign Slayer have 0 false Cancel powBonus credit (Sol still has Cancel powBonus)
  assert.equal(getCancelBehaviorInfo(CHARACTERS.makoto, true).powBonus, 0);
  assert.equal(getCancelBehaviorInfo(CHARACTERS.slayer, true).powBonus, 0);
  assert.ok(getCancelBehaviorInfo(CHARACTERS.sol, true).powBonus > 0);
});

test('Wave 5 Custom MK/BB/GGST 72-position reachability parity sweep (Engine vs features.ts)', () => {
  const sb = loadGameContext(false);
  const { Engine, CHARACTERS, NORMALS } = sb;
  const wave5Keys = ['scorpion', 'subzero', 'raiden', 'goro', 'johnnycage', 'sonya', 'liukang', 'baraka', 'makoto', 'slayer'];
  const blockCard = NORMALS.find((c: any) => c.key === 'block');
  const mismatches: string[] = [];

  for (const ck of wave5Keys) {
    const ch = CHARACTERS[ck];
    assert.ok(ch.persona, `${ck} must have explicit persona`);
    const resolved = resolveCharacterPersona(ch);
    assert.equal(resolved.preferredRanges.length, 2, `${ck} persona preferredRanges must have length 2`);
    const allCards = (ch.specials || []).filter((c: any) => c && !c.alwaysMiss && c.range && !c.isFatality);

    for (const card of allCards) {
      for (const exceeded of [false, true]) {
        for (const isInit of [true, false]) {
          for (let p1Pos = 0; p1Pos <= 8; p1Pos++) {
            for (let p2Pos = 0; p2Pos <= 8; p2Pos++) {
              if (p1Pos === p2Pos) continue;
              const eng = new Engine(ck, 'ryu', { silent: true, seed: 7 });
              const p1 = eng.P('p1'); const p2 = eng.P('p2');
              p1.pos = p1Pos; p2.pos = p2Pos; p1.exceeded = exceeded;
              p1.gauge = [{ uid: 'g1', key: 'cross', type: 'normal' }, { uid: 'g2', key: 'cross', type: 'normal' }, { uid: 'g3', key: 'cross', type: 'normal' }];
              p1.hand = p1.deck.splice(0, 4);
              const dist = Math.abs(p1Pos - p2Pos);
              const featReach = canCardReachAtDist(card, dist, p1, p2, ch, 0, isInit);
              if (featReach) continue;

              const initId = isInit ? 'p1' : 'p2';
              const aSel = isInit ? { card, fromWildSwing: false, isEX: false } : { card: blockCard, fromWildSwing: false, isEX: false };
              const dSel = isInit ? { card: blockCard, fromWildSwing: false, isEX: false } : { card, fromWildSwing: false, isEX: false };
              const startLife = p2.life;
              const gen = eng.resolveStrikeSteps({ initiator: initId, attackerSel: aSel, defenderSel: dSel });
              let step = gen.next();
              let guard = 0;
              while (!step.done && guard++ < 40) {
                const req = step.value;
                if (req && req.type === 'self_move' && Array.isArray(req.spaces) && req.spaces.length > 0) {
                  step = gen.next(req.defaultSpace != null ? req.defaultSpace : req.spaces[0]);
                } else if (req && req.type === 'scorpion_exceed_pull_choice') {
                  step = gen.next({ uids: p1.hand.length > 0 ? [p1.hand[0].uid] : [] });
                } else {
                  step = gen.next({});
                }
              }
              const res = step.value;
              const myCtx = isInit ? (res && res.ctxA) : (res && res.ctxD);
              const hitOccurred = !!(myCtx && myCtx.hit) || p2.life < startLife;
              if (hitOccurred) {
                mismatches.push(`${ck}.${card.key} ${exceeded ? 'EX' : 'IN'}/${isInit ? 'I' : 'D'}@(${p1Pos},${p2Pos}) eng=true feat=false`);
                if (mismatches.length >= 20) break;
              }
            }
          }
        }
      }
    }
  }
  assert.deepEqual(mismatches, [], `Wave 5 false-negative mismatches:\n${mismatches.join('\n')}`);
});

test('All custom fighters specify an explicit Gauge source (EN & CS) and addTopDeckToGauge conserves cards', () => {
  const files = [
    'game/events.js',
    'game/cards.js',
    'game/engine.js',
    'game/i18n.js',
    'game/locales/cs-ui.js',
    'game/locales/cs-cards-normals.js',
    'game/locales/cs-cards-sf.js',
    'game/locales/cs-cards-gg.js',
    'game/locales/cs-cards-bb.js',
    'game/locales/cs-cards-mk.js',
    'game/locales/cs-cards-ga.js',
    'game/locales/cs-cards-ff.js',
    'game/locales/cs-cards-sor.js',
  ];
  const code = files.map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n;\n');
  const sb: Record<string, any> = {
    console, Math, Object, Array, Map, Set, Number, String, Boolean, RegExp, Date, Error, JSON,
    setTimeout: () => 0, clearTimeout: () => {},
    window: {}, location: { reload: () => {} },
    localStorage: { _m: new Map<string, string>(), getItem(k: string) { return this._m.get(k) ?? null; }, setItem(k: string, v: string) { this._m.set(k, String(v)); } },
    document: { documentElement: { lang: 'en' }, title: '', body: { classList: { add() {}, remove() {} }, dataset: {} }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] },
  };
  vm.createContext(sb);
  vm.runInContext(`${code}\n;globalThis.CHARACTERS=CHARACTERS;globalThis.Engine=Engine;globalThis.I18n=I18n;`, sb);

  const violations: string[] = [];
  const customKeys = Object.keys(sb.CHARACTERS).filter((k) => sb.CHARACTERS[k].isCustom);
  assert.ok(customKeys.length >= 22, `Expected at least 22 custom fighters, got ${customKeys.length}`);

  const checkPair = (id: string, en: string, cs: string) => {
    if (/\bgain\s+(?:\d+|a|an)\s+(?:extra\s+)?gauge\b/i.test(en) || /\bgain\s+\d+\s+life\s+and\s+\d+\s+gauge\b/i.test(en)) {
      violations.push(`EN sourceless gain gauge: ${id} -> ${en}`);
    }
    if (/\bzísk(?:ej|á|áš|at)\s+(?:\d+|jednu|jeden)\s+(?:kartu\s+do\s+)?ukazatel/i.test(cs) || /\bzísk(?:ej|á|áš|at)\s+\d+\s+život\w*\s+a\s+\d+\s+ukazatel/i.test(cs)) {
      violations.push(`CS sourceless gain gauge: ${id} -> ${cs}`);
    }
    if (/top card of your deck to your Gauge/i.test(en) && !/vrchní kartu Balíčku do Ukazatele/i.test(cs)) {
      violations.push(`CS missing top-of-deck Gauge source: ${id} -> ${cs}`);
    }
  };

  for (const ck of customKeys) {
    const ch = sb.CHARACTERS[ck];
    vm.runInContext(`I18n.setLang('cs')`, sb);
    checkPair(`${ck}.innateText`, ch.innateText || '', sb.I18n.charField(ck, 'innateText', ch.innateText || ''));
    checkPair(`${ck}.exceedText`, ch.exceedText || '', sb.I18n.charField(ck, 'exceedText', ch.exceedText || ''));
    for (const sp of ch.specials || []) {
      checkPair(`${ck}.${sp.key}.text`, sp.text || '', sb.I18n.cardText(sp, sp.text || ''));
      checkPair(`${ck}.${sp.key}.boostText`, sp.boostText || '', sb.I18n.cardBoostText(sp, sp.boostText || ''));
    }
    vm.runInContext(`I18n.setLang('en')`, sb);
  }
  assert.deepEqual(violations, [], `Custom fighter Gauge source violations:\n${violations.join('\n')}`);

  // Verify addTopDeckToGauge moves the top card from deck -> gauge without minting cards
  const eng = new sb.Engine('scorpion', 'ryu', { silent: true, seed: 42 });
  const p1 = eng.P('p1');
  const deckBefore = p1.deck.length;
  const gaugeBefore = p1.gauge.length;
  const expectedTop = p1.deck[p1.deck.length - 1];
  const moved = eng.addTopDeckToGauge(p1, 'Demon Breath');
  assert.equal(moved, expectedTop);
  assert.equal(p1.deck.length, deckBefore - 1);
  assert.equal(p1.gauge.length, gaugeBefore + 1);
  assert.equal(p1.gauge[p1.gauge.length - 1], expectedTop);

  // When deck is empty, no card is fabricated out of thin air
  p1.deck = [];
  const gaugeAtEmpty = p1.gauge.length;
  assert.equal(eng.addTopDeckToGauge(p1, 'Demon Breath'), null);
  assert.equal(p1.gauge.length, gaugeAtEmpty);
});

test('2026-12-26 Custom Fighter Audit Regressions: Rashid, Birdie, Mai ctx.hitRange, Reveal-Locked vs Live Range, AI boost valuations, and FANG 30-card deck', () => {
  const sb = loadGameContext(false);
  const { Engine, CHARACTERS, SimulateStrikePreview } = sb;

  // 1. Rashid: Block does not prompt wind_enhanced_choice; Spinning Mixer hits at R1 with Whirlwind on opp
  const eR = new Engine('rashid', 'ryu', { silent: true, seed: 701 });
  const rp1 = eR.P('p1'), rp2 = eR.P('p2');
  rp1.pos = 2; rp2.pos = 3; rp1.whirlwindPos = 3;
  const blk = Engine.createCardInstance('rashid', 'block', () => eR.nextUid());
  const sw = Engine.createCardInstance('ryu', 'sweep', () => eR.nextUid());
  let sawWindOnBlock = false;
  const gBlk = eR.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: blk, ex: false }, defenderSel: { card: sw, ex: false }, gaugePay: {} });
  let st = gBlk.next();
  while (!st.done) {
    if (st.value && st.value.type === 'wind_enhanced_choice') sawWindOnBlock = true;
    st = gBlk.next(false);
  }
  assert.equal(sawWindOnBlock, false, 'Block must not trigger wind_enhanced_choice');
  const mixer = Engine.createCardInstance('rashid', 'rashid_spinning_mixer', () => eR.nextUid());
  assert.equal(canCardReachAtDist(mixer, 1, rp1, rp2, CHARACTERS.rashid, 0, true), true, 'Spinning Mixer hits at R1 with Whirlwind on opp');

  // 2. Birdie UI wiring check
  const uiSrc = fs.readFileSync(path.resolve(process.cwd(), 'game/ui.js'), 'utf8');
  const renderSrc = fs.readFileSync(path.resolve(process.cwd(), 'game/render.js'), 'utf8');
  assert.ok(!/action\.windDraft/.test(uiSrc.slice(uiSrc.indexOf('actionPrepare()'), uiSrc.indexOf('pickWindDraft('))), 'Rashid actionPrepare crash removed');
  assert.ok(uiSrc.includes('deferExceedPull: true') && uiSrc.includes('pickExceedPull('), 'Birdie mayExceedPull wired in ui.js');
  assert.ok(renderSrc.includes('exceed_pull_choice'), 'Birdie exceed_pull_choice rendered in render.js');

  // 3. Mai ctx.hitRange fires Exceed attackHitHook even when Shikizakura Push 2 pushes out of R2-3
  const eM = new Engine('mai', 'ryu', { silent: true, seed: 702 });
  const mp1 = eM.P('p1'), mp2 = eM.P('p2');
  eM.active = 'p1';
  mp1.exceeded = true; mp1.pos = 2; mp2.pos = 5; // dist 3
  mp1.gauge = [Engine.createCardInstance('mai', 'cross', () => eM.nextUid()), Engine.createCardInstance('mai', 'cross', () => eM.nextUid())];
  const shiki = Engine.createCardInstance('mai', 'mai_shikizakura', () => eM.nextUid());
  const swM = Engine.createCardInstance('ryu', 'sweep', () => eM.nextUid());
  let sawMaiHitHook = false;
  const gM = eM.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: shiki, ex: false }, defenderSel: { card: swM, ex: false }, gaugePay: {} });
  let stm = gM.next();
  while (!stm.done) {
    if (stm.value && stm.value.type === 'grasp_move' && stm.value.cardKey === 'mai_shikizakura') {
      sawMaiHitHook = true;
      stm = gM.next({ amount: 0, direction: 'retreat' });
    } else {
      stm = gM.next(false);
    }
  }
  assert.equal(sawMaiHitHook, true, 'Mai Exceed attackHitHook uses ctx.hitRange even after Push 2');

  // 4. Reveal-Locked vs Live Range flags
  for (const k of ['rose', 'birdie', 'kenshi', 'deathadder', 'potemkin']) {
    assert.equal(CHARACTERS[k].attackStatModsDynamicRange, true, `${k} must opt into Live Range`);
  }
  for (const k of ['sonya', 'baraka', 'kitana', 'mai']) {
    assert.ok(!CHARACTERS[k].attackStatModsDynamicRange, `${k} must stay Reveal-Locked`);
  }

  // 5. Zero 0.00-value custom boosts across d=1..5, Balrog Dash Low close === 2, Kenshi/Kitana retreat polarity
  for (const [key, ch] of Object.entries<any>(CHARACTERS)) {
    if (!ch.isCustom) continue;
    const eng = new Engine(key, 'ryu', { silent: true, seed: 703 });
    const p1 = eng.P('p1'), p2 = eng.P('p2');
    eng.draw(p1, 4);
    eng.draw(p2, 4);
    for (const c of ch.specials || []) {
      if (!c.boost) continue;
      let maxV = 0;
      for (const d of [1, 2, 3, 4, 5]) {
        p1.pos = 2; p2.pos = 2 + d;
        maxV = Math.max(maxV, estimateQuickBoostValue(c, p1, p2, d, eng, ch));
      }
      assert.ok(maxV > 0, `${key}.${c.key} boost must not score 0.00 across d=1..5`);
    }
  }
  const dashLow = CHARACTERS.balrog.specials.find((c: any) => c.key === 'balrog_dash_low');
  assert.equal(getBoostEffectSummary(dashLow, 3).close, 2, 'balrog_dash_low boost close must not double-count');

  const eK = new Engine('kenshi', 'ryu', { silent: true, seed: 704 });
  const kp1 = eK.P('p1'), kp2 = eK.P('p2');
  const sentoSlash = CHARACTERS.kenshi.specials.find((c: any) => c.key === 'kenshi_sento_slash');
  kp1.pos = 2; kp2.pos = 3;
  const kClose = estimateQuickBoostValue(sentoSlash, kp1, kp2, 1, eK, CHARACTERS.kenshi);
  kp1.pos = 2; kp2.pos = 7;
  const kFar = estimateQuickBoostValue(sentoSlash, kp1, kp2, 5, eK, CHARACTERS.kenshi);
  assert.ok(kClose > kFar, `Kenshi retreat boost must score higher close (${kClose}) than far (${kFar})`);

  // 6. F.A.N.G standardized 30-card main deck + 4 Critical Specials
  const eF = new Engine('fang', 'ryu', { silent: true, seed: 705 });
  assert.equal(eF.P('p1').hand.length + eF.P('p1').deck.length, 30);
  const fangCrits = CHARACTERS.fang.specials.filter((c: any) => c.critical && Object.keys(c.critical).length > 0);
  assert.equal(fangCrits.length, 4);
  void SimulateStrikePreview;
});

test('94-fighter differential, semantic, ADR-0020 #1/#2, and Information Set hygiene invariants', () => {
  const sb = loadGameContext(false);
  vm.runInContext(
    `${fs.readFileSync(path.join(ROOT, 'game/preview.js'), 'utf8')}\n;globalThis.SimulateStrikePreview=SimulateStrikePreview;`,
    sb,
    { filename: 'game/preview.js' },
  );
  const { Engine, CHARACTERS, NORMALS, SimulateStrikePreview } = sb;

  // 1. ADR-0020 #1 & #2 + [+] prefix parity on all custom fighters
  const pureStatBoostOnly = (b: any) => {
    const allowed = new Set(['force', 'continuous', 'statMods', 'cancelable']);
    return Object.keys(b).every((k) => allowed.has(k));
  };
  for (const [ck, ch] of Object.entries<any>(CHARACTERS)) {
    if (!ch.isCustom) continue;
    const usesStdNormals = !ch.normals || ch.normals === NORMALS || ch.normals.some((n: any) => n.key === 'grasp' && n.boost?.statMods?.pow === 2);
    for (const c of ch.specials || []) {
      if (!c.boost || c.isFatality) continue;
      // ADR-0020 #1: no 0F sustainIfNotStunned on custom fighters
      if (c.boost.sustainIfNotStunned) {
        assert.ok((c.boost.force || 0) >= 1, `${ck}.${c.key}: sustainIfNotStunned Boost must cost >= 1 Force (ADR-0020 #1)`);
      }
      // Continuous [+] prefix parity
      const hasBracketPlus = /^\[\+\]/.test((c.boostText || '').trim());
      if (c.boost.continuous) {
        assert.ok(hasBracketPlus, `${ck}.${c.key}: continuous: true Boost must start boostText with '[+]'`);
      }
      // ADR-0020 #2: pure stat-mod continuous Boost on standard-Normals fighter must not be strictly dominated by Grasp (0F +2 POW), Spike (0F +1 ARM +3 GRD), or Sweep (0F +2 SPD)
      if (usesStdNormals && c.boost.continuous && c.boost.statMods && pureStatBoostOnly(c.boost)) {
        const f = c.boost.force || 0;
        const sm = c.boost.statMods;
        const pow = sm.pow || 0, spd = sm.spd || 0, arm = sm.arm || 0, grd = sm.grd || 0;
        const domByGrasp = f >= 0 && spd <= 0 && arm <= 0 && grd <= 0 && pow <= 2 && (f > 0 || pow < 2);
        const domBySpike = f >= 0 && pow <= 0 && spd <= 0 && arm <= 1 && grd <= 3 && (f > 0 || arm < 1 || grd < 3);
        const domBySweep = f >= 0 && pow <= 0 && arm <= 0 && grd <= 0 && spd <= 2 && (f > 0 || spd < 2);
        assert.equal(domByGrasp, false, `${ck}.${c.key}: Boost strictly dominated by Grasp (ADR-0020 #2)`);
        assert.equal(domBySpike, false, `${ck}.${c.key}: Boost strictly dominated by Spike (ADR-0020 #2)`);
        assert.equal(domBySweep, false, `${ck}.${c.key}: Boost strictly dominated by Sweep (ADR-0020 #2)`);
      }
    }
  }

  // 2. Rashid Altair boostText matches statMods (+2 ARM, +3 GRD)
  const altair = CHARACTERS.rashid.specials.find((c: any) => c.key === 'rashid_altair');
  assert.equal(altair.boost.statMods.arm, 2);
  assert.equal(altair.boost.statMods.grd, 3);
  assert.ok(altair.boostText.includes('+2 ARM') && altair.boostText.includes('+3 GRD'), `Altair boostText mismatch: ${altair.boostText}`);

  // 3. Roo Pouch Fake-Out Information Set hygiene (both Normal reveal-on-top and Special draw-to-hand)
  const eRoo = new Engine('roo', 'ryu', { silent: true, seed: 801 });
  const rp1 = eRoo.P('p1'), rp2 = eRoo.P('p2');
  const pouch = CHARACTERS.roo.specials.find((c: any) => c.key === 'roo_pouch_fake_out');
  const normCard = Engine.createCardInstance('roo', 'cross', () => eRoo.nextUid());
  rp1.deck.push(normCard);
  pouch.hooks.after({ engine: eRoo, attacker: rp1, defender: rp2 });
  assert.equal(rp1.knownDeckTop[rp1.knownDeckTop.length - 1], 'cross', 'Pouch Fake-Out Normal reveal must record knownDeckTop');
  assert.equal(rp1.publicKnownDeckTop[rp1.publicKnownDeckTop.length - 1], 'cross', 'Pouch Fake-Out Normal reveal must record publicKnownDeckTop');

  const specCard = Engine.createCardInstance('roo', 'roo_spring_bounce', () => eRoo.nextUid());
  rp1.deck.push(specCard);
  const handBefore = rp1.hand.length;
  pouch.hooks.after({ engine: eRoo, attacker: rp1, defender: rp2 });
  assert.equal(rp1.hand.length, handBefore + 1, 'Pouch Fake-Out Special reveal must draw it');
  assert.ok(rp1.knownHandKeys.includes('roo_spring_bounce'), 'Pouch Fake-Out drawn Special must be publicly recorded in knownHandKeys');

  // 4. Nu-13 Calamity Sword clears stale knownHandKeys when shuffling hand into deck
  const eNu = new Engine('nu13', 'ryu', { silent: true, seed: 802 });
  const np1 = eNu.P('p1'), np2 = eNu.P('p2');
  eNu.draw(np1, 3);
  np1.knownHandKeys = np1.hand.map((c: any) => c.key);
  const calamity = CHARACTERS.nu13.specials.find((c: any) => c.key === 'nu_calamity_sword');
  calamity.boost.resolve({ engine: eNu, player: np1, opponent: np2 });
  assert.equal(np1.knownHandKeys.length, 0, 'Calamity Sword hand-to-deck shuffle must clear stale knownHandKeys');

  // 5. Guy Exceeded Bushin Izuna Otoshi at Range 1: Strike Preview matches Engine damage (5 POW - 2 ARM = 3)
  const eGuy = new Engine('guy', 'ryu', { silent: true, seed: 803 });
  const gp1 = eGuy.P('p1'), gp2 = eGuy.P('p2');
  gp1.exceeded = true; gp1.pos = 2; gp2.pos = 3;
  const izuna = Engine.createCardInstance('guy', 'guy_bushin_izuna_otoshi', () => eGuy.nextUid());
  const blockCard = Engine.createCardInstance('ryu', 'block', () => eGuy.nextUid());
  const guyPrev = SimulateStrikePreview.run(eGuy.getInformationSet('p1'), izuna, { isEX: false, isInitiator: true });
  assert.equal(guyPrev.effectiveStats.pow, 5, 'Guy Exceeded Bushin Izuna Otoshi Preview must include Hit pass-through +1 POW');
  const genGuy = eGuy.resolveStrikeSteps({
    initiator: 'p1',
    attackerSel: { card: izuna, fromWildSwing: false, isEX: false },
    defenderSel: { card: blockCard, fromWildSwing: false, isEX: false },
  });
  let gStep = genGuy.next();
  while (!gStep.done) gStep = genGuy.next({});
  assert.equal(30 - gp2.life, 3, 'Guy Exceeded Bushin Izuna Otoshi Engine damage vs Block must be 3');
  assert.equal(guyPrev.effectiveStats.pow - blockCard.arm, 30 - gp2.life, 'Preview and Engine damage must match');

  // 6. Shiva defending Strike Preview surfaces defendingSpeedWinBonus conditional note
  const eShiva = new Engine('shiva', 'ryu', { silent: true, seed: 804 });
  const sp1 = eShiva.P('p1'), sp2 = eShiva.P('p2');
  sp1.pos = 2; sp2.pos = 3;
  const finalCrash = Engine.createCardInstance('shiva', 'shiva_final_crash', () => eShiva.nextUid());
  const shivaDefPrev = SimulateStrikePreview.run(eShiva.getInformationSet('p1'), finalCrash, { isEX: false, isInitiator: false });
  assert.ok(
    shivaDefPrev.effectsSummary.some((ef: string) => ef.includes('If faster (Defending)') && ef.includes('+2 POW')),
    `Shiva defending preview must include conditional speed-win note (got ${JSON.stringify(shivaDefPrev.effectsSummary)})`,
  );
});



test('ADR-0021 P0-P2 custom fighter mechanic coherence regressions', () => {
  const { Engine, CHARACTERS } = loadGameContext();

  // Mr. X: onExceed grants immediate mayStrike, Donovan Squad is season-agnostic, Signal Slide text cleaned
  const eMrx = new Engine('mrx', 'ryu', { silent: true, seed: 901 });
  const mrx = eMrx.P('p1'), opp = eMrx.P('p2');
  mrx.pos = 2; opp.pos = 5;
  eMrx.placeMook(mrx, 3, 'Test');
  mrx.exceeded = true;
  const exRes = CHARACTERS.mrx.onExceed(eMrx, mrx, opp);
  assert.equal(exRes.mayStrike, true, 'Mr. X onExceed must allow immediate Strike');
  const donovan = CHARACTERS.mrx.specials.find((c: any) => c.key === 'mrx_donovan_squad');
  assert.deepEqual(JSON.parse(JSON.stringify(donovan.boost.liveStatModsVsOpponentAttack({ oppMovedThisStrike: true, oppCardKey: 'gg_dive' }))), { grd: 2 });
  assert.deepEqual(JSON.parse(JSON.stringify(donovan.boost.liveStatModsVsOpponentAttack({ oppMovedThisStrike: false, oppCardKey: 'assault' }))), {});
  const signal = CHARACTERS.mrx.specials.find((c: any) => c.key === 'mrx_signal_slide');
  assert.ok(!signal.boostText.includes('even if opponent wins Speed'), 'Signal Slide boostText must drop nonsensical parenthetical');

  // Skate & Guy: 1 Force action cost; Guy draws once per Turn on pass-through (even outside Strike)
  assert.equal(CHARACTERS.skate.actionForceCost, 1, 'Skate action must cost 1 Force');
  assert.equal(CHARACTERS.guy.actionForceCost, 1, 'Guy action must cost 1 Force');
  const eGuy = new Engine('guy', 'ryu', { silent: true, seed: 902 });
  const guy = eGuy.P('p1'), gOpp = eGuy.P('p2');
  guy.pos = 3; gOpp.pos = 4;
  const handBefore = guy.hand.length;
  CHARACTERS.guy.action.resolve(eGuy, guy, gOpp);
  assert.equal(guy.hand.length, handBefore + 1, 'Guy Action pass-through must draw 1 card');
  // Second pass-through in the same turn does not draw again
  guy.pos = 3; gOpp.pos = 4;
  CHARACTERS.guy.action.resolve(eGuy, guy, gOpp);
  assert.equal(guy.hand.length, handBefore + 1, 'Guy pass-through draw is capped at once per Turn');

  // Ax Battler: dynamic Range 2-4
  assert.equal(CHARACTERS.axbattler.attackStatModsDynamicRange, true, 'Ax Battler must use Live Range for "at Range 2-4"');

  // Kitana: Exceed Hit (Range 3+) checks ctx.hitRange rather than post-Hit distance
  const eKit = new Engine('kitana', 'ryu', { silent: true, seed: 903 });
  const kit = eKit.P('p1'), kOpp = eKit.P('p2');
  kit.exceeded = true; kit.pos = 2; kOpp.pos = 6; // post-Hit range 4, but hitRange 2
  const kCard = Engine.createCardInstance('kitana', 'kitana_fan_toss', () => eKit.nextUid());
  const kGen = CHARACTERS.kitana.attackHitHook({ engine: eKit, attacker: kit, defender: kOpp, attackerCard: kCard, hitRange: 2 });
  assert.equal(kGen.next().done, true, 'Kitana Exceed Hit (Range 3+) must not trigger when hitRange is 2');

  // Electra Whip Snare: pullAmount matches printed Pull 1
  const whip = CHARACTERS.electra.specials.find((c: any) => c.key === 'electra_whip_snare');
  assert.equal(whip.boost.choice.amount, 2);
  assert.equal(whip.boost.choice.pullAmount, 1);

  // Mai Suzuran: non-passing self_close
  const suzuran = CHARACTERS.mai.specials.find((c: any) => c.key === 'mai_suzuran');
  assert.equal(suzuran.hooks.beforeInteractiveMove.kind, 'self_close');
});
