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
  let alertCalled = false;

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
    alert: () => {
      alertCalled = true;
    },
  };

  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: 'exceed_poc.html' });

  const evalExpr = <T = unknown>(expr: string): T =>
    vm.runInContext(expr, sandbox) as T;

  return {
    sandbox,
    dom,
    evalExpr,
    wasAlertCalled: () => alertCalled,
  };
}

test('bundled exceed_poc.html contains no alert(), dead NORMAL_KEYS, Windows paths, or player.armor mutations', () => {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  assert.equal(/\balert\s*\(/.test(html), false, 'Should not call window.alert()');
  assert.equal(/\bconst NORMAL_KEYS\b/.test(html), false, 'Dead NORMAL_KEYS constant should be removed');
  assert.equal(/D:\\programy/.test(html), false, 'Machine-local Windows paths should be removed');
  assert.equal(/player\.armor\s*=/.test(html), false, 'Should not write non-existent player.armor property');
});

test('native CPU bridge is opt-in, validates its protocol, and falls back cleanly', () => {
  const { evalExpr } = loadGameSandbox();
  const result = evalExpr<{
    initiallyReady: boolean;
    fallbackWasNull: boolean;
    registeredAction: string;
    moveZeroLegal: boolean;
    snapshotSeed: number;
    hash: string;
    utf8Hash: string;
  }>(`
    (() => {
      const initiallyReady = NativeCpuAI.status().ready;
      NativeCpuAI.setMode('modern');
      const fallbackWasNull = NativeCpuAI.chooseNeutralAction({ protocolVersion: 1 }) === null;
      NativeCpuAI.registerBackend({ protocolVersion: 1, chooseNeutralAction: () => ({ type: 'prepare' }) });
      const registeredAction = NativeCpuAI.chooseNeutralAction({ protocolVersion: 1 }).type;
      const moveZeroLegal = isNativeActionLegal(
        { type: 'move', targetSpace: 0 },
        { characterKey: 'ryu', pos: 1, hand: [{ uid: 'c1', key: 'sweep', type: 'normal' }], gauge: [], boostsInPlay: [] },
        { pos: 6 },
        false
      );
      const snap = NativeCpuAI.decisionSnapshot(
        { characterKey: 'ryu', life: 30, pos: 2, hand: [], deck: [], gauge: [], discard: [], boostsInPlay: [] },
        { characterKey: 'ken', life: 30, pos: 6, handCount: 5, deckCount: 25, gauge: [], discard: [], boostsInPlay: [] },
        false,
        { seed: 42 }
      );
      return {
        initiallyReady,
        fallbackWasNull,
        registeredAction,
        moveZeroLegal,
        snapshotSeed: snap.seed,
        hash: NativeCpuAI.canonicalTraceHash({ a: 1 }),
        utf8Hash: NativeCpuAI.canonicalTraceHash({ name: 'Chun-Li—é' }),
      };
    })()
  `);
  assert.equal(result.initiallyReady, false);
  assert.equal(result.fallbackWasNull, true);
  assert.equal(result.registeredAction, 'prepare');
  assert.equal(result.moveZeroLegal, true);
  assert.equal(result.snapshotSeed, 42);
  assert.equal(result.hash, '9c3e82dd6fcae8b1');
  assert.equal(result.utf8Hash, '75575cda03f23a7c');
});

test('AI deckKeysForCharacter matches Engine buildDeck identically for all 41 fighters', () => {
  const { evalExpr } = loadGameSandbox();
  const mismatches = evalExpr<string[]>(`
    (() => {
      const bad = [];
      for (const k of Object.keys(CHARACTERS)) {
        const deckKeys = buildDeck(k).map(c => c.key).sort();
        const aiKeys = deckKeysForCharacter(k).slice().sort();
        if (deckKeys.length !== aiKeys.length || deckKeys.join(',') !== aiKeys.join(',')) {
          bad.push(k + ': buildDeck=' + deckKeys.length + ' vs ai=' + aiKeys.length);
        }
      }
      return bad;
    })()
  `);
  assert.deepEqual(Array.from(mismatches), []);
});

test('Exceed persists across non-Strike turns for standard and Overdrive fighters, and only reverts for Leo', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    ryuStaysExceeded: boolean;
    ragnaStaysExceeded: boolean;
    ragnaOverdriveTicked: boolean;
    leoRevertsHuman: boolean;
    leoRevertsAi: boolean;
  }>(`
    (() => {
      // 1. Standard fighter (Ryu) exceeds -> must stay Exceeded after finishNonStrikeAction
      const gRyu = new GameController('ryu', 'ken', 'champion');
      G = gRyu;
      gRyu.confirmMulligan();
      const ryu = gRyu.human();
      ryu.gauge.push(ryu.deck.pop(), ryu.deck.pop());
      gRyu.actionExceed();
      const ryuStaysExceeded = ryu.exceeded === true;

      // 2. BlazBlue Overdrive fighter (Ragna) exceeds -> stays Exceeded & ticks Overdrive
      const gRagna = new GameController('ragna', 'jin', 'champion');
      G = gRagna;
      gRagna.confirmMulligan();
      const ragna = gRagna.human();
      for (let i = 0; i < 4; i++) ragna.gauge.push(ragna.deck.pop());
      gRagna.actionExceed();
      const ragnaStaysExceeded = ragna.exceeded === true && ragna.overdrive.length === 4;
      const tick = gRagna.engine.beginOverdriveTick(ragna);
      const ragnaOverdriveTicked = !!tick && ragna.overdrive.length === 3;

      // 3. Leo reverts when ending a non-Strike turn without striking (human & AI)
      const gLeo = new GameController('leo', 'leo', 'champion');
      G = gLeo;
      gLeo.confirmMulligan();
      const leoH = gLeo.human();
      const leoA = gLeo.ai();
      gLeo.engine.forceExceed(leoH);
      leoH.turnState.strikeThisTurn = false;
      gLeo.finishNonStrikeAction();
      const leoRevertsHuman = leoH.exceeded === false;

      gLeo.engine.forceExceed(leoA);
      leoA.turnState.strikeThisTurn = false;
      gLeo.aiFinishNonStrike();
      const leoRevertsAi = leoA.exceeded === false;

      return { ryuStaysExceeded, ragnaStaysExceeded, ragnaOverdriveTicked, leoRevertsHuman, leoRevertsAi };
    })()
  `);
  assert.equal(res.ryuStaysExceeded, true);
  assert.equal(res.ragnaStaysExceeded, true);
  assert.equal(res.ragnaOverdriveTicked, true);
  assert.equal(res.leoRevertsHuman, true);
  assert.equal(res.leoRevertsAi, true);
});

test('Leo Innate allows zero-cost Exceed with 0 Gauge when opponent is Stunned', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{ yielded: boolean; exceeded: boolean; gaugeAfter: number }>(`
    (() => {
      const eng = new Engine('leo', 'ryu');
      const leo = eng.P('p1'), ryu = eng.P('p2');
      leo.gauge = [];
      const gen = CHARACTERS.leo.onAfterStrike(eng, leo, ryu, { opponentStunned: true });
      const first = gen.next();
      const yielded = !first.done && first.value && first.value.type === 'may_exceed_choice';
      gen.next(true);
      return { yielded, exceeded: leo.exceeded, gaugeAfter: leo.gauge.length };
    })()
  `);
  assert.equal(res.yielded, true);
  assert.equal(res.exceeded, true);
  assert.equal(res.gaugeAfter, 0);
});

test('Critical mechanic is restricted to Street Fighter in engine, AI probability, and How to Play copy', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    sfCanPay: boolean;
    ggCanPay: boolean;
    bbCanPay: boolean;
    sfProb: number;
    ggProb: number;
    bbProb: number;
    guideMentionsSfOnly: boolean;
  }>(`
    (() => {
      const eng = new Engine('ryu', 'sol');
      const ryu = eng.P('p1'), sol = eng.P('p2');
      ryu.gauge.push(ryu.deck.pop());
      sol.gauge.push(sol.deck.pop());
      const engBb = new Engine('ragna', 'jin');
      const ragna = engBb.P('p1');
      ragna.gauge.push(ragna.deck.pop());
      const normalCard = NORMALS[0];
      return {
        sfCanPay: eng.canPayCritical(ryu),
        ggCanPay: eng.canPayCritical(sol),
        bbCanPay: engBb.canPayCritical(ragna),
        sfProb: criticalPayProbability(normalCard, 'ryu', 1, false, 1),
        ggProb: criticalPayProbability(normalCard, 'sol', 1, false, 1),
        bbProb: criticalPayProbability(normalCard, 'ragna', 1, false, 1),
        guideMentionsSfOnly: (() => {
          const mech = JSON.stringify(HowToPlayLogic.MECHANICS_SECTIONS);
          return mech.includes('Street Fighter fighters can pay 1 Gauge')
            && mech.includes('Guilty Gear and BlazBlue fighters do not use the Critical mechanic');
        })(),
      };
    })()
  `);
  assert.equal(res.sfCanPay, true);
  assert.equal(res.ggCanPay, false);
  assert.equal(res.bbCanPay, false);
  assert.ok(res.sfProb > 0);
  assert.equal(res.ggProb, 0);
  assert.equal(res.bbProb, 0);
  assert.equal(res.guideMentionsSfOnly, true);
});

test('CPU character actions with triggersStrike actually initiate a Strike (Baiken)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{ mode: string; actionStrikeThisTurn: boolean; hasPendingAttack: boolean }>(`
    (() => {
      const g = new GameController('ryu', 'baiken', 'champion');
      G = g;
      g.confirmMulligan();
      g.engine.active = g.aiId;
      g._executeCpuAction({ type: 'action' });
      return {
        mode: g.mode,
        actionStrikeThisTurn: g.ai().turnState.actionStrikeThisTurn,
        hasPendingAttack: !!g.pendingAiAttack,
      };
    })()
  `);
  assert.equal(res.mode, 'defend_select');
  assert.equal(res.actionStrikeThisTurn, true);
  assert.equal(res.hasPendingAttack, true);
});

test('playBoost optionalForceSpend never overspends Force when an Ultra (2 Force) is included', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{ ok: boolean; handRemaining: number; normalStillInHand: boolean }>(`
    (() => {
      const eng = new Engine('axl', 'ryu');
      const axl = eng.P('p1'), ryu = eng.P('p2');
      // Find Winter Mantis (optionalForceSpend max: 2, base force: 0)
      const mantis = axl.deck.find(c => c.boost && c.boost.optionalForceSpend);
      const ultra = axl.deck.find(c => c.type === 'ultra');
      const normal = axl.deck.find(c => c.type === 'normal');
      axl.deck = axl.deck.filter(c => c !== mantis && c !== ultra && c !== normal);
      axl.hand = [mantis, ultra, normal];
      const preDeckLen = axl.deck.length;
      // Pass [ultra (2 Force), normal (1 Force)] when maxAllowed is 2 -> must ONLY discard ultra!
      const out = eng.playBoost(axl, ryu, mantis.uid, [], { bonusForceUids: [ultra.uid, normal.uid] });
      const normalStillInHand = axl.hand.some(c => c.uid === normal.uid);
      return { ok: out.ok, handRemaining: axl.hand.length, normalStillInHand };
    })()
  `);
  assert.equal(res.ok, true);
  assert.equal(res.normalStillInHand, true);
});

test('Nagoriyuki Exceed cleanup deals non-lethal damage without writing bogus player.armor', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{ hasArmorProp: boolean; lifeAfter: number }>(`
    (() => {
      const eng = new Engine('nagoriyuki', 'ryu');
      const nago = eng.P('p1');
      eng.forceExceed(nago);
      const normal = nago.deck.find(c => c.type === 'normal');
      eng.triggerCardCleanup(nago, normal);
      return {
        hasArmorProp: Object.prototype.hasOwnProperty.call(nago, 'armor'),
        lifeAfter: nago.life,
      };
    })()
  `);
  assert.equal(res.hasArmorProp, false);
  assert.equal(res.lifeAfter, 28);
});

test('Renderer respects Goldlewis 9-card hand limit, deckReferenceHTML exact copy counts, and Exceed button labels', () => {
  const { evalExpr, dom, wasAlertCalled } = loadGameSandbox();
  const res = evalExpr<{
    goldlewisDiscardText: string;
    hcDeckRef: string;
    ragnaDeckRef: string;
    nagoButtons: string;
    ryuExceededButtons: string;
  }>(`
    (() => {
      const gGold = new GameController('goldlewis', 'ryu', 'champion');
      G = gGold;
      gGold.confirmMulligan();
      while (gGold.human().hand.length < 10) gGold.engine.draw(gGold.human(), 1);
      gGold.mode = 'discard_to_seven';
      gGold.sel = { chosen: [] };
      paint();
      const goldlewisDiscardText = document.getElementById('app').innerHTML;

      const hcDeckRef = deckReferenceHTML('happychaos');
      const ragnaDeckRef = deckReferenceHTML('ragna');

      const gNago = new GameController('nagoriyuki', 'ryu', 'champion');
      G = gNago;
      const nagoButtons = actionButtons(gNago);

      const gRyu = new GameController('ryu', 'ken', 'champion');
      G = gRyu;
      gRyu.engine.forceExceed(gRyu.human());
      const ryuExceededButtons = actionButtons(gRyu);

      return { goldlewisDiscardText, hcDeckRef, ragnaDeckRef, nagoButtons, ryuExceededButtons };
    })()
  `);

  assert.match(res.goldlewisDiscardText, /Hand size limit is 9 — discard 1 card\(s\)/);
  assert.match(res.hcDeckRef, /×0 \(starts in play\)/);
  assert.match(res.ragnaDeckRef, /×1 \(Astral Heat\)/);
  assert.match(res.nagoButtons, /Exceed \[—\]/);
  assert.match(res.nagoButtons, /Via Reshuffle only/);
  assert.match(res.ryuExceededButtons, /Already Exceeded/);
  assert.equal(wasAlertCalled(), false);
});

test('Headless full-match simulation across Street Fighter, Guilty Gear, and BlazBlue completes cleanly', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{ completed: number; total: number; violations: string[]; unfinished: string[] }>(`
    (() => {
      // Deterministic PRNG so test runs are 100% reproducible
      let seed = 0x517cc1b7;
      Math.random = () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      const matchups = [
        ['ryu', 'ken'],
        ['baiken', 'nagoriyuki'],
        ['leo', 'goldlewis'],
        ['ragna', 'hakumen'],
        ['zato1', 'happychaos'],
        ['axl', 'cviper'],
      ];
      const violations = [];
      const unfinished = [];
      let completed = 0;
      for (const [c1, c2] of matchups) {
        const g = new GameController(c1, c2, 'champion');
        G = g;
        g.confirmMulligan();
        let steps = 0;
        while (g.mode !== 'game_over' && !g.engine.winner && steps++ < 800) {
          if (g.engine.active === g.aiId && g.mode === 'awaiting_action') {
            g.runAITurn();
          } else if (g.engine.active === g.humanId && g.mode === 'awaiting_action') {
            g.suggestMove();
            const me = g.human(), opp = g.ai();
            const act = chooseAction({ me, mePublicFull: me, oppPublic: publicInfoOf(opp), canExceed: g.engine.canExceed(me), rng: Math.random, randomness: 0, myBoostMods: g.engine.activeBoostMods(me) });
            if (act.type === 'strike') g.startStrike();
            else if (act.type === 'move') {
              const sim = act.direction === 'retreat'
                ? g.engine.simulateRetreat(me, opp, act.amount || 1)
                : g.engine.simulateAdvance(me, opp, act.amount || 1);
              if (sim.moved > 0 && g.engine.totalForceInHandOrGauge(me) >= sim.forceCost) {
                g.startMove();
                g.pickMove(act.direction || 'advance', act.amount || 1);
              } else {
                g.actionPrepare();
              }
            }
            else if (act.type === 'exceed' && g.engine.canExceed(me)) g.actionExceed();
            else if (act.type === 'reshuffle' && !me.reshuffleUsed) g.actionReshuffle();
            else if (act.type === 'action' && CHARACTERS[me.characterKey].action) g.actionSpecial();
            else if (act.type === 'boost' && act.uid) g.pickBoostCard(act.uid);
            else g.actionPrepare();
          } else if (g.mode === 'move_force_select') {
            const p = g.human();
            const needed = g.sel.forceCost || 0;
            const pool = [...p.hand, ...p.gauge];
            const chosen = [];
            let sum = 0;
            for (const c of pool) {
              if (sum >= needed) break;
              chosen.push(c.uid);
              sum += g.engine.forceValueOfCard(c);
            }
            g.sel.chosen = chosen;
            g.confirmMove();
          } else if (g.mode === 'boost_force_select') {
            const p = g.human();
            const needed = g.sel.need != null ? g.sel.need : (g.sel.cost || 0);
            const exclude = g.sel.cardUid;
            const pool = [...p.hand.filter(c => c.uid !== exclude), ...p.gauge];
            const chosen = [];
            let sum = 0;
            for (const c of pool) {
              if (sum >= needed) break;
              chosen.push(c.uid);
              sum += g.engine.forceValueOfCard(c);
            }
            g.sel.chosen = chosen;
            g.confirmBoostForce();
          } else if (g.mode === 'boost_bonus_force_select') {
            g.sel.bonusChosen = [];
            g.confirmBonusForce();
          } else if (g.mode === 'name_choice') {
            const opts = (g.sel && g.sel.pool) || [];
            if (opts.length) g.pickNamedKey(opts[0]); else { g.mode = 'awaiting_action'; g.actionPrepare(); }
          } else if (g.mode === 'range_name_choice') {
            g.pickNamedRange(1);
          } else if (g.mode === 'boost_target_choice') {
            const t = (g.sel && g.sel.targets && g.sel.targets[0]);
            if (t) g.pickBoostTarget(t.uid); else { g.mode = 'awaiting_action'; g.actionPrepare(); }
          } else if (g.mode === 'decklook_choice') {
            g.confirmDeckLookChoice('skip');
          } else if (g.mode === 'strike_select') {
            const p = g.human();
            const valid = p.hand.find(c => g.engine.isValidStrikeCard(p, c) && (c.type !== 'ultra' || g.engine.gaugeCount(p) >= (c.gaugeCost || 0)));
            if (valid) g.pickStrikeCard(valid.uid); else g.pickWildSwing();
          } else if (g.mode === 'defend_select') {
            const p = g.human();
            const forcedUid = g.sel && g.sel.forcedUid;
            if (g.sel && g.sel.forcedWildSwingOnly) g.humanDefend({ type: 'wildswing' });
            else if (forcedUid) g.humanDefend({ type: 'hand', uid: forcedUid });
            else {
              const valid = p.hand.find(c => g.engine.isValidStrikeCard(p, c) && (c.type !== 'ultra' || g.engine.gaugeCount(p) >= (c.gaugeCost || 0)));
              if (valid) g.humanDefend({ type: 'hand', uid: valid.uid }); else g.humanDefend({ type: 'wildswing' });
            }
          } else if (g.mode === 'critical_choice') g.resolveCriticalChoice(false);
          else if (g.mode === 'face_up_choice') g.resolveFaceUpChoice(false);
          else if (g.mode === 'set_time_option_choice') g.resolveSetTimeOption(false);
          else if (g.mode === 'strike_result') g.continueAfterStrikeResult();
          else if (g.mode === 'discard_to_seven') {
            const p = g.human();
            const maxH = g.engine.getMaxHandSize(p.characterKey);
            g.sel.chosen = p.hand.slice(0, p.hand.length - maxH).map(c => c.uid);
            g.confirmDiscardToSeven();
          } else if (g.mode === 'overdrive_choice') g.resolveOverdriveChoice(((g.sel.options || [])[0] || {}).key || 'skip');
          else if (g.mode === 'grasp_choice') g.resolveGraspChoice(1, 'retreat');
          else if (g.mode === 'block_force_choice') { g.sel.chosen = []; g.confirmBlockForce(); }
          else if (g.mode === 'named_choice_effect') g.resolveNamedChoiceEffect(((g.sel.request.options || [])[0] || {}).key || null);
          else if (g.mode === 'may_exceed_choice') g.resolveMayExceedChoice(true);
          else if (g.mode === 'hadoken_recycle_choice') g.resolveHadokenRecycle(false);
          else if (g.mode === 'sustain_choice') g.resolveSustainChoice(true);
          else if (g.mode === 'sustain_choice_paid') g.resolveSustainChoicePaid(false);
          else if (g.mode === 'optional_force_spend_pow_choice') g.resolveOptionalForceSpendPow(0);
          else if (g.mode === 'optional_gauge_spend_choice') g.resolveOptionalGaugeSpend(false);
          else if (g.mode === 'optional_retreat_choice') g.resolveOptionalRetreat(false);
          else if (g.mode === 'push_pull_choice') g.pickPushPullDirection('push');
          else if (g.mode === 'move_direction_choice') g.pickMoveDirection('advance');
          else if (g.mode === 'place_eddie_choice') g.resolvePlaceEddie(null);
          else if (g.mode === 'eddie_space_choice') g.pickEddieSpace(g.sel.spaces[0]);
          else if (g.mode === 'cancel_choice') g.resolveCancelChoice(false);
          else if (g.mode === 'may_strike_choice') g.resolveMayStrikeChoice(false);
          else if (g.mode === 'retreat_after_boost_choice') g.resolveRetreatAfterBoostChoice(false);
          else if (g.mode === 'char_exceed_strike_choice' || g.mode === 'char_exceed_action_choice') g.finishNonStrikeAction();
          else if (g.mode === 'range_discard_choice') g.resolveRangeDiscardChoice(g.sel.matchingCards[0].uid);
          else if (g.mode === 'special_move1') g.resolveSpecialMove1('advance');
          else { g.mode = 'awaiting_action'; g.actionPrepare(); }

          const p1 = g.engine.P('p1'), p2 = g.engine.P('p2');
          if (Number.isNaN(p1.life) || Number.isNaN(p2.life)) violations.push(c1 + ' vs ' + c2 + ': NaN life');
          if (p1.pos === p2.pos) violations.push(c1 + ' vs ' + c2 + ': overlapping tokens');
          if (p1.pos < 0 || p1.pos >= BOARD_SIZE || p2.pos < 0 || p2.pos >= BOARD_SIZE) violations.push(c1 + ' vs ' + c2 + ': OOB pos');
        }
        if (g.engine.winner) completed++;
        else unfinished.push(c1 + ' vs ' + c2 + ' (mode=' + g.mode + ', life=' + g.engine.P('p1').life + '/' + g.engine.P('p2').life + ')');
      }
      return { completed, total: matchups.length, violations, unfinished };
    })()
  `);
  assert.deepEqual(Array.from(res.violations), []);
  assert.deepEqual(Array.from(res.unfinished), []);
  assert.equal(res.completed, res.total);
});

test('Core engine & card-rule regression fixes (Anji ARM/GRD, playForcedBoost, EX self-pair, payUltra, KO, One Vision, Vega/Ryu/Sol/HC)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    anjiArmDelta: number;
    anjiGrdDelta: number;
    forcedBoostDiscarded: boolean;
    exSelfPairRejected: boolean;
    emptyDeckWildSwingHandled: boolean;
    koStoppedDefender: boolean;
    oneVisionSustainedOnMiss: boolean;
    vegaFreeCrit: boolean;
    vegaRangeBonus: number;
    vegaSplendidPow: number;
    vegaSplendidArm: number;
    ryuShoryuToGauge: boolean;
    solGunFlameContinuous: boolean;
    solBanditIgnoreGuard: boolean;
    hcSingleDemCopy: boolean;
  }>(`
    (() => {
      // 1. Anji set-time +2 GRD (normal) and +2 ARM (exceeded)
      const eAnji = new Engine('anji', 'ryu');
      const p1 = eAnji.P('p1'), p2 = eAnji.P('p2');
      p1.pos = 2; p2.pos = 3;
      const sweep = p1.hand.find(c => c.key === 'gg_sweep') || { ...GG_NORMALS.find(c => c.key === 'gg_sweep'), uid: eAnji.nextUid() };
      const p2Sweep = { ...NORMALS.find(c => c.key === 'sweep'), uid: eAnji.nextUid() };
      p1.hand.push({ ...NORMALS[0], uid: eAnji.nextUid() });
      CHARACTERS.anji.setTimeOption.apply(eAnji, p1, true);
      eAnji.runStrikeAuto({
        initiator: 'p1',
        attackerSel: { card: sweep, fromWildSwing: false },
        defenderSel: { card: { ...p2Sweep, pow: 2 }, fromWildSwing: false },
        gaugePay: {},
      }, () => ({}));
      const anjiGrdDelta = eAnji.lastStrikeInfo.sides.p1.live.grd - sweep.grd;

      p1.exceeded = true;
      CHARACTERS.anji.setTimeOption.apply(eAnji, p1, true);
      eAnji.runStrikeAuto({
        initiator: 'p1',
        attackerSel: { card: { ...sweep, uid: eAnji.nextUid() }, fromWildSwing: false },
        defenderSel: { card: { ...p2Sweep, pow: 2 }, fromWildSwing: false },
        gaugePay: {},
      }, () => ({}));
      const anjiArmDelta = eAnji.lastStrikeInfo.sides.p1.live.arm - sweep.arm;

      // 2. playForcedBoost discards non-continuous boosts instead of deleting them
      const eFb = new Engine('ryu', 'ken');
      const fbP1 = eFb.P('p1'), fbP2 = eFb.P('p2');
      const oneShot = { ...NORMALS.find(c => c.key === 'cross'), uid: eFb.nextUid() };
      fbP1.hand.push(oneShot);
      const fbOk = eFb.playForcedBoost(fbP1, fbP2, oneShot);
      const forcedBoostDiscarded = fbOk && fbP1.discard.some(c => c.uid === oneShot.uid);

      // 3. EX Strike rejects pairing a card with itself
      const eEx = new Engine('ryu', 'ken');
      const exP1 = eEx.P('p1');
      const cA = { ...NORMALS[0], uid: 'dup1' };
      exP1.hand = [cA];
      const exSelfPairRejected = eEx.resolveStrikeCardSelection(exP1, { type: 'ex', uid1: 'dup1', uid2: 'dup1' }) === null;

      // 4. payUltra on empty deck+discard (reshuffle already used) sets gameOver cleanly without double-discarding
      const ePu = new Engine('ryu', 'ken');
      const puA = ePu.P('p1');
      puA.deck = []; puA.discard = []; puA.gauge = []; puA.reshuffleUsed = true;
      const ultra = { ...CHARACTERS.ryu.specials.find(c => c.type === 'ultra'), uid: 'u1' };
      ePu.runStrikeAuto({
        initiator: 'p1',
        attackerSel: { card: ultra, fromWildSwing: false },
        defenderSel: { card: { ...NORMALS[0], uid: 'd1' }, fromWildSwing: false },
        gaugePay: {},
      }, () => ({}));
      const emptyDeckWildSwingHandled = ePu.gameOver === true && puA.discard.filter(c => c.uid === 'u1').length === 1;

      // 5. Immediate 0-HP KO stops slower defender from activating
      const eKo = new Engine('ryu', 'ken');
      const koA = eKo.P('p1'), koD = eKo.P('p2');
      koA.pos = 2; koD.pos = 3;
      koA.life = 1; koD.life = 2;
      eKo.runStrikeAuto({
        initiator: 'p1',
        attackerSel: { card: { ...NORMALS[0], pow: 5, spd: 8, uid: 'koA' }, fromWildSwing: false },
        defenderSel: { card: { ...NORMALS[0], pow: 5, spd: 1, hooks: { ...(NORMALS[0].hooks || {}), stunImmune: true }, uid: 'koD' }, fromWildSwing: false },
        gaugePay: {},
      }, () => ({}));
      const koStoppedDefender = eKo.gameOver === true && eKo.winner === 'p1' && koA.life === 1;

      // 6. One Vision After: self-boost fires even when it misses
      const eOv = new Engine('axl', 'ryu');
      const ovA = eOv.P('p1'), ovD = eOv.P('p2');
      ovA.pos = 0; ovD.pos = 8; // out of range -> miss
      const ovCard = { ...CHARACTERS.axl.specials.find(c => c.key === 'one_vision'), uid: 'ov1' };
      ovA.gauge = [
        { ...NORMALS[0], uid: 'g1' }, { ...NORMALS[0], uid: 'g2' },
        { ...NORMALS[0], uid: 'g3' }, { ...NORMALS[0], uid: 'g4' },
      ];
      eOv.runStrikeAuto({
        initiator: 'p1',
        attackerSel: { card: ovCard, fromWildSwing: false },
        defenderSel: { card: { ...NORMALS[0], uid: 'ovD' }, fromWildSwing: false },
        gaugePay: {},
      }, () => ({}));
      const oneVisionSustainedOnMiss = ovA.boostsInPlay.some(b => b.card.uid === 'ov1' && b.sustainedForever);

      // 7. Card data fixes: Vega, Ryu, Sol, Happy Chaos
      const eVega = new Engine('vega', 'ryu');
      const bhc = CHARACTERS.vega.specials.find(c => c.key === 'bloody_high_claw');
      const sc = CHARACTERS.vega.specials.find(c => c.key === 'splendid_claw');
      eVega.P('p1').boostsInPlay.push({ card: bhc, ownerId: 'p1' });
      const vegaFreeCrit = eVega.hasFreeCriticalBoost(eVega.P('p1'));
      const vegaRangeBonus = bhc.boost.rangeMaxBonus || 0;
      const vegaSplendidPow = (sc.boost.statMods && sc.boost.statMods.pow) || 0;
      const vegaSplendidArm = (sc.boost.statMods && sc.boost.statMods.arm) || 0;
      const ryuShoryuToGauge = !!CHARACTERS.ryu.specials.find(c => c.key === 'shoryuken_ryu').boost.toGaugeIfHitThisStrike;
      const solGunFlame = CHARACTERS.sol.specials.find(c => c.key === 'gun_flame');
      const solBandit = CHARACTERS.sol.specials.find(c => c.key === 'bandit_bringer');

      const eHc = new Engine('happychaos', 'ryu');
      const hcP1 = eHc.P('p1');
      CHARACTERS.happychaos.onExceed(eHc, hcP1);
      CHARACTERS.happychaos.onExceed(eHc, hcP1);
      const hcSingleDemCopy = hcP1.hand.filter(c => c.key === 'hc_deus_ex_machina').length === 1;

      return {
        anjiArmDelta, anjiGrdDelta, forcedBoostDiscarded, exSelfPairRejected,
        emptyDeckWildSwingHandled, koStoppedDefender, oneVisionSustainedOnMiss,
        vegaFreeCrit, vegaRangeBonus, vegaSplendidPow, vegaSplendidArm,
        ryuShoryuToGauge,
        solGunFlameContinuous: !!solGunFlame.boost.continuous && !!solGunFlame.boost.advantageIfOpponentStunnedThisStrike,
        solBanditIgnoreGuard: !!(solBandit.hooks && solBandit.hooks.ignoreGuard),
        hcSingleDemCopy,
      };
    })()
  `);
  assert.equal(res.anjiGrdDelta, 2);
  assert.equal(res.anjiArmDelta, 2);
  assert.equal(res.forcedBoostDiscarded, true);
  assert.equal(res.exSelfPairRejected, true);
  assert.equal(res.emptyDeckWildSwingHandled, true);
  assert.equal(res.koStoppedDefender, true);
  assert.equal(res.oneVisionSustainedOnMiss, true);
  assert.equal(res.vegaFreeCrit, true);
  assert.equal(res.vegaRangeBonus, 1);
  assert.equal(res.vegaSplendidPow, 1);
  assert.equal(res.vegaSplendidArm, 1);
  assert.equal(res.ryuShoryuToGauge, true);
  assert.equal(res.solGunFlameContinuous, true);
  assert.equal(res.solBanditIgnoreGuard, true);
  assert.equal(res.hcSingleDemCopy, true);
});

test('Information Set, publicInfoOf overdrive/sealedCards exclusion, and Card-Key NativeCpuAI bridge', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    poolExcludesOverdrive: boolean;
    poolExcludesSealed: boolean;
    infoSetHasNoOppHand: boolean;
    snapPreservesFields: boolean;
    nativeEnvelopeAction: string;
    nativeBoostUid: string;
    nativeStrikeUid: string;
    nativeExUidsOk: boolean;
    illegalMoveRejected: boolean;
  }>(`
    (() => {
      // 1. Overdrive & sealedCards excluded from unseenPoolForOpponent
      const e1 = new Engine('ragna', 'happychaos');
      const ragna = e1.P('p1'), hc = e1.P('p2');
      const odCard = ragna.hand.pop() || ragna.deck.pop();
      ragna.overdrive.push(odCard);
      const sealCard = hc.hand.pop() || hc.deck.pop();
      hc.sealedCards.push(sealCard);
      const ragnaPub = publicInfoOf(ragna);
      const hcPub = publicInfoOf(hc);
      const ragnaPool = unseenPoolForOpponent(ragnaPub);
      const hcPool = unseenPoolForOpponent(hcPub);
      const totalRagnaOdCopies = deckKeysForCharacter('ragna').filter(k => k === odCard.key).length;
      const totalHcSealCopies = deckKeysForCharacter('happychaos').filter(k => k === sealCard.key).length;
      const poolExcludesOverdrive = ragnaPool.filter(k => k === odCard.key).length === totalRagnaOdCopies - 1;
      const poolExcludesSealed = hcPool.filter(k => k === sealCard.key).length === totalHcSealCopies - 1;

      const info = e1.getInformationSet('p1');
      const infoSetHasNoOppHand = info.opponent.handKeys === undefined && Array.isArray(info.actor.handKeys) &&
        info.opponent.sealedKeys.includes(sealCard.key);
      const frozenSnap = NativeCpuAI.decisionSnapshot(info, { seed: 7 });
      const snapPreservesFields = frozenSnap.actor.astralState === info.actor.astralState &&
        !!frozenSnap.actor.activeBoostMods &&
        Object.isFrozen(frozenSnap) &&
        Object.isFrozen(frozenSnap.actor) &&
        Object.isFrozen(frozenSnap.opponent);

      // 2. NativeCpuAI Card-Key + NativeDecisionResponse + tightened legality
      NativeCpuAI.setMode('modern');
      const e2 = new Engine('ryu', 'ken');
      const me = e2.P('p1'), opp = e2.P('p2');
      const boostCard = { ...NORMALS.find(c => c.key === 'focus'), uid: 'b_uid_1' };
      const sweep1 = { ...NORMALS.find(c => c.key === 'sweep'), uid: 's_uid_1' };
      const sweep2 = { ...NORMALS.find(c => c.key === 'sweep'), uid: 's_uid_2' };
      me.hand = [boostCard, sweep1, sweep2];
      NativeCpuAI.registerBackend({
        protocolVersion: 1,
        chooseNeutralAction: () => ({
          action: { type: 'boost', cardKey: 'focus' },
          diagnostics: { topLines: [{ label: 'boost focus', visits: 10, qValue: 0.5 }] },
        }),
        chooseStrikeAction: () => ({ action: { kind: 'single', cardKey: 'sweep' } }),
        chooseDefenseAction: () => ({ action: { kind: 'ex', cardKey: 'sweep' } }),
      });
      const chosen = chooseAction({
        me, mePublicFull: me, oppPublic: publicInfoOf(opp), canExceed: false, rng: () => 0.5, turnNumber: 3,
      });
      const strikeSel = chooseStrikeSelection({
        hand: me.hand, myPos: me.pos, oppPublic: publicInfoOf(opp), iAmInitiator: true,
        rng: () => 0.5, myBoostMods: e2.activeBoostMods(me), meFull: me, turnNumber: 3,
      });
      const defSel = chooseStrikeSelection({
        hand: me.hand, myPos: me.pos, oppPublic: publicInfoOf(opp), iAmInitiator: false,
        rng: () => 0.5, myBoostMods: e2.activeBoostMods(me), meFull: me, turnNumber: 3,
      });
      const illegalMoveRejected = isNativeActionLegal({ type: 'move', targetSpace: 6 }, me, opp, false);
      return {
        poolExcludesOverdrive,
        poolExcludesSealed,
        infoSetHasNoOppHand,
        snapPreservesFields,
        nativeEnvelopeAction: chosen.type,
        nativeBoostUid: chosen.uid,
        nativeStrikeUid: strikeSel.selection.uid,
        nativeExUidsOk: defSel.selection.type === 'ex' && defSel.selection.uid1 === 's_uid_1' && defSel.selection.uid2 === 's_uid_2',
        illegalMoveRejected,
      };
    })()
  `);
  assert.equal(res.poolExcludesOverdrive, true);
  assert.equal(res.poolExcludesSealed, true);
  assert.equal(res.infoSetHasNoOppHand, true);
  assert.equal(res.snapPreservesFields, true);
  assert.equal(res.nativeEnvelopeAction, 'boost');
  assert.equal(res.nativeBoostUid, 'b_uid_1');
  assert.equal(res.nativeStrikeUid, 's_uid_1');
  assert.equal(res.nativeExUidsOk, true);
  assert.equal(res.illegalMoveRejected, false);
});

test('Unified Match Event stream, EventBus registry, and StrikePlaybackController.skip() safety', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    knownHit: boolean;
    unknownBad: boolean;
    hasFxAfterDraw: boolean;
    hasFxAfterClear: boolean;
    eventsLogged: boolean;
    skipThrew: boolean;
  }>(`
    (() => {
      const e = new Engine('ryu', 'ken');
      e.draw(e.P('p1'), 2);
      const hasFxAfterDraw = e.hasPendingFx();
      e.clearPendingFx();
      const hasFxAfterClear = e.hasPendingFx();
      let skipThrew = false;
      try {
        StrikePlaybackController.start({
          firstId: 'p1',
          secondId: 'p2',
          timeline: [
            { phase: 'reveal', speedWinner: 'p1', speedTie: false },
            { phase: 'cleanup' },
          ],
        });
        StrikePlaybackController.skip();
      } catch (_err) {
        skipThrew = true;
      }
      return {
        knownHit: EventBus.isKnownEvent('OnStrikeHit'),
        unknownBad: EventBus.isKnownEvent('OnNonExistentEvent'),
        hasFxAfterDraw,
        hasFxAfterClear,
        eventsLogged: e.events.length > 0 && e.log.length > 0,
        skipThrew,
      };
    })()
  `);
  assert.equal(res.knownHit, true);
  assert.equal(res.unknownBad, false);
  assert.equal(res.hasFxAfterDraw, true);
  assert.equal(res.hasFxAfterClear, false);
  assert.equal(res.eventsLogged, true);
  assert.equal(res.skipThrew, false);
});

test('INTERACTION_MODES covers all MODE_HELP keys, setMode rejects unknown modes, and isCoachExpanded is pure', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    missingHelpModes: string[];
    invalidThrew: boolean;
    coachPure: boolean;
  }>(`
    (() => {
      const missingHelpModes = Object.keys(MODE_HELP).filter(k => !INTERACTION_MODES.has(k));
      const g = new GameController('ryu', 'ken', 'champion');
      G = g;
      let invalidThrew = false;
      try { g.setMode('invalid_mode_xyz'); } catch (_e) { invalidThrew = true; }
      const beforeKey = _coachActiveKey;
      isCoachExpanded('awaiting_action');
      const coachPure = _coachActiveKey === beforeKey;
      return { missingHelpModes, invalidThrew, coachPure };
    })()
  `);
  assert.deepEqual(res.missingHelpModes, []);
  assert.equal(res.invalidThrew, true);
  assert.equal(res.coachPure, true);
});

test('Trainer & Study Mode degrade cleanly on partial matchups and render NativeDiagnostics when advised', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    studyToggled: boolean;
    partialSource: string;
    partialHasNote: boolean;
    partialStrikeHintOk: boolean;
    modernSource: string;
    modernTopLinesCount: number;
    renderedHasDiagnostics: boolean;
    renderedHasUndefined: boolean;
  }>(`
    (() => {
      G = new GameController('ryu', 'ken', 'champion', {});
      G.mode = 'awaiting_action';
      G.engine.active = G.humanId;
      G.toggleStudyMode();
      const studyToggled = G.studyMode === true;

      // 1. Partial/classic fallback degrades cleanly with a status note
      G.suggestMove();
      const partialSource = G.trainerReport.source;
      const partialHasNote = typeof G.trainerReport.note === 'string' && G.trainerReport.note.length > 0;
      G.suggestStrike(false);
      const partialStrikeHintOk = typeof G.hintText === 'string' && G.hintText.length > 0 && G.trainerReport.kind === 'strike';

      // 2. Registered Modern Native backend with advise() populates NativeDiagnostics
      NativeCpuAI.registerBackend({
        protocolVersion: 1,
        chooseNeutralAction: () => ({ type: 'prepare' }),
        advise: (kind, snap) => ({
          action: { type: 'prepare' },
          diagnostics: {
            topLines: [{ label: 'Prepare', visits: 120, qValue: 0.42 }],
            nashMix: [{ label: 'Sweep', probability: 0.6 }, { label: 'Grasp', probability: 0.4 }],
            beliefThreats: [{ cardKey: 'hadoken', probAtLeastOne: 0.75, probExReady: 0.15 }],
          },
        }),
      });
      G.suggestMove();
      const modernSource = G.trainerReport.source;
      const modernTopLinesCount = G.trainerReport.diagnostics.topLines.length;
      const html = trainerPanelHTML(G);
      const renderedHasDiagnostics = html.includes('Top lines:') && html.includes('Nash mix:') && html.includes('Opponent threats:');
      const renderedHasUndefined = html.includes('undefined') || html.includes('NaN');
      return {
        studyToggled,
        partialSource,
        partialHasNote,
        partialStrikeHintOk,
        modernSource,
        modernTopLinesCount,
        renderedHasDiagnostics,
        renderedHasUndefined,
      };
    })()
  `);
  assert.equal(res.studyToggled, true);
  assert.equal(res.partialSource, 'classic');
  assert.equal(res.partialHasNote, true);
  assert.equal(res.partialStrikeHintOk, true);
  assert.equal(res.modernSource, 'modern');
  assert.equal(res.modernTopLinesCount, 1);
  assert.equal(res.renderedHasDiagnostics, true);
  assert.equal(res.renderedHasUndefined, false);
});

test('Recommended beginner roster includes 6 Low-Difficulty / Low-Complexity fighters (Ryu, Ken, Giovanna, Potemkin, May, Ky Kiske) in 3x2 grid and CPU select order', () => {
  const { evalExpr, dom } = loadGameSandbox();
  const res = evalExpr<{
    totalCount: number;
    recKeys: string[];
    allValid: boolean;
    allHavePhotos: boolean;
    allHaveHeadshots: boolean;
    allLowComplexityAndDifficulty: boolean;
    hasRecGridClass: boolean;
    recCardCount: number;
    collapsedToggleShows41: boolean;
    expandedCardCount: number;
    aiFirstSixKeys: string[];
    aiTotalCount: number;
  }>(`
    (() => {
      const recKeys = [...RECOMMENDED_BEGINNER_KEYS];
      const allValid = recKeys.every(k => Boolean(CHARACTERS[k]));
      const allHavePhotos = recKeys.every(k => Boolean(FIGHTER_PHOTOS[k]));
      const allHaveHeadshots = recKeys.every(k => Boolean(FIGHTER_HEADSHOTS[k]));
      const allLowComplexityAndDifficulty = recKeys.every(k => {
        const st = FighterPreview.computeFighterStats(k);
        return st && st.complexity.score <= 2.0 && st.difficulty.score <= 2.0 && st.difficulty.tier === 'Low';
      });

      rosterExpanded = false;
      renderCharSelect();
      const totalCount = Object.keys(CHARACTERS).length;
      const charCardsHtml = document.getElementById('charCards').innerHTML;
      const hasRecGridClass = charCardsHtml.includes('char-cards char-cards-recommended');
      const recCardCount = (charCardsHtml.match(/class="fighter-card[ "]/g) || []).length;
      const collapsedToggleShows46 = charCardsHtml.includes('Show all ' + totalCount + ' fighters');

      toggleRosterExpanded();
      const expandedHtml = document.getElementById('charCards').innerHTML;
      const expandedCardCount = (expandedHtml.match(/class="fighter-card[ "]/g) || []).length;

      renderAiCharSelect();
      const aiHtml = document.getElementById('aiCharCards').innerHTML;
      const aiPicks = [...aiHtml.matchAll(/selectAiCharacter\\('([^']+)'\\)/g)].map(m => m[1]);

      return {
        totalCount,
        recKeys,
        allValid,
        allHavePhotos,
        allHaveHeadshots,
        allLowComplexityAndDifficulty,
        hasRecGridClass,
        recCardCount,
        collapsedToggleShows41: collapsedToggleShows46,
        expandedCardCount,
        aiFirstSixKeys: aiPicks.slice(0, 6),
        aiTotalCount: aiPicks.length,
      };
    })()
  `);

  assert.deepEqual([...res.recKeys], ['ryu', 'ken', 'giovanna', 'potemkin', 'may', 'ky']);
  assert.equal(res.allValid, true);
  assert.equal(res.allHavePhotos, true);
  assert.equal(res.allHaveHeadshots, true);
  assert.equal(res.allLowComplexityAndDifficulty, true);
  assert.equal(res.hasRecGridClass, true);
  assert.equal(res.recCardCount, 6);
  assert.equal(res.collapsedToggleShows41, true);
  assert.equal(res.expandedCardCount, res.totalCount);
  assert.deepEqual([...res.aiFirstSixKeys], ['ryu', 'ken', 'giovanna', 'potemkin', 'may', 'ky']);
  assert.equal(res.aiTotalCount, res.totalCount);
  assert.ok(dom);
});

test('Selecting a fighter opens the Big Fighter Card with unzoomed full portrait, strategy, complexity, full stats, clickable deck review, and Prev/Next Fighter navigation', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    all41Clean: boolean;
    badFighters: string[];
    badCardKeys: string[];
    opensBeforeTransition: boolean;
    usesFullPortraitUnderHeadshotMode: boolean;
    ryuRendersPopoutSandwich: boolean;
    all41RenderPopoutSandwich: boolean;
    firstElevenRenderPopoutSandwich: boolean;
    hasStrategyAndAbilities: boolean;
    hasStatsAndRangeChart: boolean;
    hasComplexityAndVfx: boolean;
    prevNextFighterWorks: boolean;
    deckTabWorks: boolean;
    deckFilterCounts: { all: number; special: number; ultra: number; normal: number };
    cardDetailWorks: boolean;
    stepNextChangesCard: boolean;
    confirmAdvancesToAi: boolean;
    aiOpensBeforeDiff: boolean;
    aiConfirmAdvancesToDiff: boolean;
    noUndefinedOrNaN: boolean;
  }>(`
    (() => {
      // Enable zoomed headshots mode to prove the Big Fighter Card STILL renders the unzoomed full portrait.
      setHeadshotPortraits(true);

      const badFighters = [];
      const badCardKeys = [];
      for (const k of Object.keys(CHARACTERS)) {
        FighterPreview.open(k, 'human');
        const html = document.getElementById('fighterPreviewOverlay').innerHTML;
        const st = FighterPreview.computeFighterStats(k);
        const entries = FighterPreview.getDeckEntries(k);
        const seen = new Set();
        for (const e of entries) {
          if (!e.card.key || /["'\\\\<>]/.test(e.card.key) || seen.has(e.card.key)) {
            badCardKeys.push(k + ':' + e.card.key);
          }
          seen.add(e.card.key);
        }
        let detailOk = false;
        if (entries.length > 0) {
          FighterPreview.inspectCard(entries[0].card.key, 'all');
          const dHtml = document.getElementById('fighterPreviewOverlay').innerHTML;
          detailOk = dHtml.includes('fp-card-detail-backdrop') && !dHtml.includes('undefined') && !dHtml.includes('NaN');
          FighterPreview.closeCardDetail();
        }
        const totalRoster = Object.keys(CHARACTERS).length;
        const complexityOk = st && st.complexity && st.complexity.score >= 1.0 && st.complexity.score <= 5.0
          && !!st.complexity.stars && !!st.complexity.tier && !!st.complexity.hook
          && st.complexity.rank >= 1 && st.complexity.rank <= totalRoster;
        const difficultyOk = st && st.difficulty && st.difficulty.score >= 1.0 && st.difficulty.score <= 5.0
          && !!st.difficulty.stars && !!st.difficulty.tier && !!st.difficulty.hook
          && st.difficulty.rank >= 1 && st.difficulty.rank <= totalRoster
          && typeof st.difficulty.delta === 'number'
          && !!st.difficulty.divergenceLabel;
        const hasPortrait = html.includes('data-portrait-kind="full"');
        if (!st || !complexityOk || !difficultyOk || !html || html.includes('undefined') || html.includes('NaN') || !hasPortrait || !detailOk) {
          badFighters.push(k);
        }
      }
      const cplxRanks = new Set(Object.keys(CHARACTERS).map(k => FighterPreview.computeFighterStats(k).complexity.rank));
      const diffRanks = new Set(Object.keys(CHARACTERS).map(k => FighterPreview.computeFighterStats(k).difficulty.rank));
      const nagoStats = FighterPreview.computeFighterStats('nagoriyuki');
      const faustStats = FighterPreview.computeFighterStats('faust');
      const tagerStats = FighterPreview.computeFighterStats('tager');
      const platStats = FighterPreview.computeFighterStats('platinum');
      const separationValid = cplxRanks.size >= 46 && diffRanks.size >= 46
        && nagoStats.complexity.score === 2.5 && nagoStats.difficulty.score === 4.5 && nagoStats.difficulty.delta === 2.0
        && tagerStats.complexity.score === 2.0 && tagerStats.difficulty.score === 4.0 && tagerStats.difficulty.delta === 2.0
        && faustStats.complexity.score === 3.5 && faustStats.difficulty.score === 2.0 && faustStats.difficulty.delta === -1.5
        && platStats.complexity.score === 4.0 && platStats.difficulty.score === 2.5 && platStats.difficulty.delta === -1.5;
      if (!separationValid) badFighters.push('SEPARATION_INVARIANT_FAILED');
      FighterPreview.close();

      // Human fighter selection flow
      document.getElementById('charSelect').style.display = 'flex';
      document.getElementById('aiCharSelect').style.display = 'none';
      document.getElementById('diffSelect').style.display = 'none';

      selectCharacter('ryu');
      const overlay = document.getElementById('fighterPreviewOverlay');
      const profileHtml = overlay.innerHTML;
      const opensBeforeTransition = FighterPreview.isOpen()
        && overlay.style.display === 'flex'
        && document.getElementById('charSelect').style.display !== 'none'
        && document.getElementById('aiCharSelect').style.display === 'none';

      const usesFullPortraitUnderHeadshotMode = profileHtml.includes('data-portrait-kind="full"')
        && profileHtml.includes('fp-full-portrait');
      const ryuRendersPopoutSandwich = profileHtml.includes('fp-modal')
        && profileHtml.includes('has-popout')
        && profileHtml.includes('fp-portrait-stage has-popout')
        && profileHtml.includes('data-portrait-layer="base"')
        && profileHtml.includes('data-portrait-layer="overhang"');
      const hasStrategyAndAbilities = profileHtml.includes('Zoning-and-punish shoto')
        && profileHtml.includes('Innate Ability')
        && profileHtml.includes('Exceeded Ability');
      const hasStatsAndRangeChart = profileHtml.includes('Full Fighter Stats')
        && profileHtml.includes('Special &amp; Ultra Range Coverage')
        && profileHtml.includes('Deck Size');
      const hasComplexityAndVfx = profileHtml.includes('data-stat="complexity"')
        && profileHtml.includes('data-stat="difficulty"')
        && profileHtml.includes('data-rating-axis="complexity"')
        && profileHtml.includes('data-rating-axis="difficulty"')
        && profileHtml.includes('fp-divergence-bar')
        && profileHtml.includes('fp-complexity-meter')
        && profileHtml.includes('fp-complexity-banner')
        && profileHtml.includes('1.5')
        && profileHtml.includes('Low Rules Load')
        && profileHtml.includes('Low Pilot Load')
        && profileHtml.includes('fp-vfx-aura')
        && profileHtml.includes('fp-vfx-sparks')
        && profileHtml.includes('fp-top-energy-beam')
        && profileHtml.includes('data-action="prev-fighter"')
        && profileHtml.includes('data-action="next-fighter"');

      // Test Next Fighter and Previous Fighter buttons across all pop-out fighters in UI roster order (41 / 41)
      const isPopoutHtml = (h) => h.includes('has-popout')
        && h.includes('data-portrait-layer="base"')
        && h.includes('data-portrait-layer="overhang"');
      let all41RenderPopoutSandwich = true;
      for (const k of Object.keys(CHARACTERS)) {
        FighterPreview.open(k, 'human');
        const h = overlay.innerHTML;
        if (!isPopoutHtml(h) || !h.includes('fp-full-portrait') || !h.includes('data-portrait-kind="full"')) {
          all41RenderPopoutSandwich = false;
        }
      }
      const totalRoster = Object.keys(CHARACTERS).length;
      FighterPreview.open('ryu', 'human');
      FighterPreview.nextFighter();
      const kenHtml = overlay.innerHTML;
      const steppedToKen = FighterPreview.getState().charKey === 'ken'
        && kenHtml.includes('2 / ' + totalRoster)
        && kenHtml.includes('Ken');
      let firstElevenRenderPopoutSandwich = isPopoutHtml(kenHtml);
      for (const expectedKey of ['giovanna', 'potemkin', 'may', 'ky', 'akuma', 'anji', 'axbattler', 'axl', 'baiken']) {
        FighterPreview.nextFighter();
        const h = overlay.innerHTML;
        if (FighterPreview.getState().charKey !== expectedKey || !isPopoutHtml(h)) {
          firstElevenRenderPopoutSandwich = false;
        }
      }
      // Return to Ryu via prevFighter
      for (let i = 0; i < 10; i++) FighterPreview.prevFighter();
      const steppedBackToRyu = FighterPreview.getState().charKey === 'ryu'
        && overlay.innerHTML.includes('1 / ' + totalRoster);
      FighterPreview.prevFighter();
      const wrappedToLast = FighterPreview.getState().charKey !== 'ryu'
        && overlay.innerHTML.includes(totalRoster + ' / ' + totalRoster);
      FighterPreview.nextFighter();
      const wrappedBackToRyu = FighterPreview.getState().charKey === 'ryu';
      const prevNextFighterWorks = steppedToKen && steppedBackToRyu && wrappedToLast && wrappedBackToRyu;

      // Deck review tab + filters
      FighterPreview.setTab('deck');
      const deckHtmlAll = overlay.innerHTML;
      const deckTabWorks = deckHtmlAll.includes('fp-deck-grid') && deckHtmlAll.includes('Hadoken') && deckHtmlAll.includes('Metsu Shoryuken');
      const countCards = (h) => (h.match(/class="fp-deck-card /g) || []).length;
      const allCount = countCards(deckHtmlAll);
      FighterPreview.setDeckFilter('special');
      const specialCount = countCards(overlay.innerHTML);
      FighterPreview.setDeckFilter('ultra');
      const ultraCount = countCards(overlay.innerHTML);
      FighterPreview.setDeckFilter('normal');
      const normalCount = countCards(overlay.innerHTML);
      FighterPreview.setDeckFilter('all');

      // Click a card to inspect full card detail lightbox & step next
      FighterPreview.inspectCard('hadoken_ryu', 'all');
      const detailHtml1 = overlay.innerHTML;
      const cardDetailWorks = FighterPreview.isCardDetailOpen()
        && detailHtml1.includes('fp-card-detail-backdrop')
        && detailHtml1.includes('Hadoken')
        && detailHtml1.includes('BOOST HALF');
      FighterPreview.stepCardDetail(1);
      const detailHtml2 = overlay.innerHTML;
      const stepNextChangesCard = detailHtml2 !== detailHtml1 && FighterPreview.isCardDetailOpen();
      FighterPreview.closeCardDetail();

      // Confirm human fighter -> advances to AI select
      FighterPreview.confirm();
      const confirmAdvancesToAi = !FighterPreview.isOpen()
        && pendingChar === 'ryu'
        && document.getElementById('charSelect').style.display === 'none'
        && document.getElementById('aiCharSelect').style.display === 'flex';

      // Opponent fighter selection flow
      selectAiCharacter('zato1');
      const aiHtml = overlay.innerHTML;
      const aiOpensBeforeDiff = FighterPreview.isOpen()
        && aiHtml.includes('role-ai')
        && aiHtml.includes('Opponent vs. Ryu')
        && aiHtml.includes('Puppet Token (Eddie)')
        && aiHtml.includes('5.0')
        && aiHtml.includes('Master')
        && document.getElementById('diffSelect').style.display === 'none';

      FighterPreview.confirm();
      const aiConfirmAdvancesToDiff = !FighterPreview.isOpen()
        && pendingAiChar === 'zato1'
        && document.getElementById('aiCharSelect').style.display === 'none'
        && document.getElementById('diffSelect').style.display === 'flex';

      const noUndefinedOrNaN = ![profileHtml, deckHtmlAll, detailHtml1, aiHtml].some(h => h.includes('undefined') || h.includes('NaN'));

      return {
        all41Clean: badFighters.length === 0 && badCardKeys.length === 0,
        badFighters,
        badCardKeys,
        opensBeforeTransition,
        usesFullPortraitUnderHeadshotMode,
        ryuRendersPopoutSandwich,
        all41RenderPopoutSandwich,
        firstElevenRenderPopoutSandwich,
        hasStrategyAndAbilities,
        hasStatsAndRangeChart,
        hasComplexityAndVfx,
        prevNextFighterWorks,
        deckTabWorks,
        deckFilterCounts: { all: allCount, special: specialCount, ultra: ultraCount, normal: normalCount },
        cardDetailWorks,
        stepNextChangesCard,
        confirmAdvancesToAi,
        aiOpensBeforeDiff,
        aiConfirmAdvancesToDiff,
        noUndefinedOrNaN,
      };
    })()
  `);

  assert.deepEqual([...res.badFighters], []);
  assert.deepEqual([...res.badCardKeys], []);
  assert.equal(res.all41Clean, true);
  assert.equal(res.opensBeforeTransition, true);
  assert.equal(res.usesFullPortraitUnderHeadshotMode, true);
  assert.equal(res.ryuRendersPopoutSandwich, true);
  assert.equal(res.all41RenderPopoutSandwich, true);
  assert.equal(res.firstElevenRenderPopoutSandwich, true);
  assert.equal(res.hasStrategyAndAbilities, true);
  assert.equal(res.hasStatsAndRangeChart, true);
  assert.equal(res.hasComplexityAndVfx, true);
  assert.equal(res.prevNextFighterWorks, true);
  assert.equal(res.deckTabWorks, true);
  assert.equal(res.deckFilterCounts.special, 5);
  assert.equal(res.deckFilterCounts.ultra, 2);
  assert.equal(res.deckFilterCounts.normal, 8);
  assert.equal(res.deckFilterCounts.all, 15);
  assert.equal(res.cardDetailWorks, true);
  assert.equal(res.stepNextChangesCard, true);
  assert.equal(res.confirmAdvancesToAi, true);
  assert.equal(res.aiOpensBeforeDiff, true);
  assert.equal(res.aiConfirmAdvancesToDiff, true);
  assert.equal(res.noUndefinedOrNaN, true);
});

test('Global Exceed rules consistency: overpayment, paid move caps, Gauge Block/spendForPow, Stun timing, Hadoken recycle, and AI alignment', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<any>(`
    (() => {
      const card = (k) => SimulateStrikePreview.resolveCardByKey(k);
      // 1. Force overpayment: 2-Force Ultra pays 1-Force Boost & pickExactForceCards
      const e1 = new Engine('ryu', 'ken');
      const p1 = e1.P('p1'), p2 = e1.P('p2');
      const boost1 = { ...card('metsu_hadoken'), uid: 'b_1f', boost: { force: 1, continuous: true, statMods: { pow: 2 } } };
      const ultraPay = { ...card('metsu_shoryuken'), uid: 'u_pay' };
      p1.hand = [boost1, ultraPay];
      const pickOverpay = e1.pickExactForceCards(p1, 1, 'b_1f');
      const overpayBoost = e1.playBoost(p1, p2, 'b_1f', ['u_pay']);

      // 2. Paid Move respects selfMoveCap (Iron Tager) and opponentCannotMove (Jin Dual Ice Strike)
      const e2 = new Engine('tager', 'jin');
      const tager = e2.P('p1'), jin = e2.P('p2');
      tager.pos = 1; jin.pos = 7;
      const tagerMoved = e2.advanceSelfPaid(tager, jin, 4);
      const tagerPosAfterCap = tager.pos;
      jin.boostsInPlay.push({ card: card('jin_dual_ice_strike'), ownerId: 'p2' });
      const tagerBlocked = e2.advanceSelfPaid(tager, jin, 2);

      // 3. Block & spendForPow allow paying Force from Gauge (including Ultra overpayment)
      const e3 = new Engine('cviper', 'ryu');
      const v = e3.P('p1'), r = e3.P('p2');
      v.pos = 3; r.pos = 4;
      v.hand = [];
      v.deck = [];
      v.gauge = [{ ...card('burst_time'), uid: 'v_g_ultra' }];
      r.hand = [];
      r.gauge = [{ ...card('metsu_shoryuken'), uid: 'r_g_ultra' }];
      const powCard = { ...card('temple_massage'), uid: 'v_tm' };
      const blkCard = { ...card('block'), uid: 'r_blk' };
      const g3 = e3.resolveStrikeSteps({
        initiator: 'p1',
        attackerSel: { type: 'decklook', card: powCard },
        defenderSel: { type: 'decklook', card: blkCard },
        gaugePay: { p1: false, p2: false },
      });
      let step = g3.next();
      let sawGaugeInBlock = false;
      while (!step.done) {
        const req = step.value;
        if (req.type === 'optional_force_spend_pow') step = g3.next(1);
        else if (req.type === 'block_force') {
          sawGaugeInBlock = Array.isArray(req.gauge) && req.gauge.length === 1;
          step = g3.next(1);
        } else step = g3.next(null);
      }
      const viperSpentGauge = !v.gauge.some(c => c.uid === 'v_g_ultra');
      const ryuSpentGauge = !r.gauge.some(c => c.uid === 'r_g_ultra');

      // 4. Stun preserves card identity for sustainIfNoNormalUsed without double-discard
      const e4 = new Engine('ryu', 'cammy');
      const a4 = e4.P('p1'), c4 = e4.P('p2');
      a4.pos = 3; c4.pos = 4;
      c4.boostsInPlay.push({ card: card('dive_kick'), ownerId: 'p2' });
      const fastSweep = { ...card('sweep'), uid: 'a_swp', spd: 8 };
      const cammyNormal = { ...card('cross'), uid: 'c_crs' };
      const g4 = e4.resolveStrikeSteps({
        initiator: 'p1',
        attackerSel: { type: 'decklook', card: fastSweep },
        defenderSel: { type: 'decklook', card: cammyNormal },
        gaugePay: { p1: false, p2: false },
      });
      let s4 = g4.next();
      while (!s4.done) s4 = g4.next(true);
      const cammyDiscardCount = c4.discard.filter(c => c.uid === 'c_crs').length;
      const diveKickSustained = c4.boostsInPlay.some(b => b.card.key === 'dive_kick');

      // 5. Hadoken recycle: returns base (non-EX) card to top of deck, moves top discard to Gauge,
      //    skips prompt on lethal KO, AI declines on empty discard
      const e5 = new Engine('ryu', 'ken');
      const r5 = e5.P('p1'), k5 = e5.P('p2');
      r5.pos = 2; k5.pos = 6;
      r5.deck = [{ ...card('focus'), uid: 'd_bot' }];
      r5.discard = [{ ...card('cross'), uid: 'disc_top' }];
      const hadoA = { ...card('hadoken_ryu'), uid: 'h1' };
      const hadoB = { ...card('hadoken_ryu'), uid: 'h2' };
      const exHado = e5.buildExCard(hadoA, hadoB);
      const kenMiss = { ...card('grasp'), uid: 'k_gr' };
      const g5 = e5.resolveStrikeSteps({
        initiator: 'p1',
        attackerSel: { type: 'decklook', card: exHado },
        defenderSel: { type: 'decklook', card: kenMiss },
        gaugePay: { p1: false, p2: false },
      });
      let s5 = g5.next();
      let hadoPromptSeen = false;
      while (!s5.done) {
        if (s5.value.type === 'hadoken_recycle') { hadoPromptSeen = true; s5 = g5.next(true); }
        else s5 = g5.next(null);
      }
      const topDeckAfter = r5.deck[r5.deck.length - 1];
      const hadoBackOnTop = topDeckAfter && topDeckAfter.uid === 'h1' && !topDeckAfter.isEX;
      const discardTopToGauge = r5.gauge.some(c => c.uid === 'disc_top');

      // Lethal KO skips hadoken_recycle prompt
      k5.life = 2;
      const g5ko = e5.resolveStrikeSteps({
        initiator: 'p1',
        attackerSel: { type: 'decklook', card: { ...card('hadoken_ryu'), uid: 'h_ko' } },
        defenderSel: { type: 'decklook', card: { ...card('grasp'), uid: 'k_ko' } },
        gaugePay: { p1: false, p2: false },
      });
      let s5ko = g5ko.next();
      let sawPromptOnKO = false;
      while (!s5ko.done) {
        if (s5ko.value.type === 'hadoken_recycle') sawPromptOnKO = true;
        s5ko = g5ko.next(true);
      }

      // 6. AI rules fixes
      const aiBlockVsIgnore = resolveAIStrikeRequest({ type: 'block_force', maxForce: 4, attackerPow: 6, defenderArmBase: 2, defenderGuard: 3, ignoreArmor: true }, () => 0.9, 0);
      const aiHadoEmptyDiscard = resolveAIStrikeRequest({ type: 'hadoken_recycle', discardCount: 0 }, () => 0.9, 0);
      const aiCanOverpay = canPayExactForce([{ ...card('metsu_shoryuken'), uid: 'u1' }], 1);
      const aiPaidBoostCands = buildBoostCandidates(
        { hand: [{ ...card('metsu_hadoken'), uid: 'mh' }, { ...card('cross'), uid: 'cr' }], gauge: [] },
        3, { boostKeys: [] }, boostModsFromKeys([]),
        [{ ...card('metsu_hadoken'), uid: 'mh' }, { ...card('cross'), uid: 'cr' }]
      );
      const deadCounter = evalMatchupDetail({
        myCard: { ...card('sweep'), spd: 8, pow: 6, range: [1, 3], arm: 0, grd: 0 },
        myPos: 3, myBoostMods: boostModsFromKeys([]),
        oppCard: { ...card('focus'), spd: 1, pow: 4, range: [1, 2], arm: 0, grd: 0, hooks: { ...(card('focus').hooks || {}), stunImmune: true } },
        oppPos: 4, oppBoostMods: boostModsFromKeys([]),
        iInitiated: true, myExceeded: false, oppExceeded: false,
        myCharacterKey: 'ryu', oppCharacterKey: 'zangief',
        myLife: 30, oppLife: 5,
      });

      return {
        overpayOk: overpayBoost.ok,
        pickOverpay: pickOverpay ? [...pickOverpay] : null,
        tagerMoved, tagerPosAfterCap, tagerBlocked,
        sawGaugeInBlock, viperSpentGauge, ryuSpentGauge,
        cammyDiscardCount, diveKickSustained,
        hadoPromptSeen, hadoBackOnTop, discardTopToGauge, sawPromptOnKO,
        aiBlockVsIgnore, aiHadoEmptyDiscard, aiCanOverpay,
        hasPaidBoostCand: aiPaidBoostCands.some(b => b.card.uid === 'mh'),
        deadCounterOppDmg: deadCounter.oppDmg,
      };
    })()
  `);

  assert.equal(res.overpayOk, true);
  assert.deepEqual([...res.pickOverpay], ['u_pay']);
  assert.equal(res.tagerMoved, 2);
  assert.equal(res.tagerPosAfterCap, 3);
  assert.equal(res.tagerBlocked, 0);
  assert.equal(res.sawGaugeInBlock, true);
  assert.equal(res.viperSpentGauge, true);
  assert.equal(res.ryuSpentGauge, true);
  assert.equal(res.cammyDiscardCount, 1);
  assert.equal(res.diveKickSustained, false);
  assert.equal(res.hadoPromptSeen, true);
  assert.equal(res.hadoBackOnTop, true);
  assert.equal(res.discardTopToGauge, true);
  assert.equal(res.sawPromptOnKO, false);
  assert.equal(res.aiBlockVsIgnore, 0);
  assert.equal(res.aiHadoEmptyDiscard, false);
  assert.equal(res.aiCanOverpay, true);
  assert.equal(res.hasPaidBoostCand, true);
  assert.equal(res.deadCounterOppDmg, 0);
});

test('Official Exceed rule & card fixes: toGaugeIfHitThisStrike vs toGaugeIfWasHitThisStrike, continuous boosts, ignoreGuard grant, Before boost movement, Chun-Li Exceed range, and boost onHit timing', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    ryuBoostToGaugeOnOwnHit: boolean;
    ryuBoostDiscardedWhenOwnMissesEvenIfHitByOpp: boolean;
    zangiefBoostToGaugeWhenHitByOpp: boolean;
    zangiefBoostDiscardedWhenOppMissesEvenIfZangiefHits: boolean;
    viperBurningKickContinuous: boolean;
    viperSeismicHammerContinuous: boolean;
    chunliIgnoreGuardBoost: boolean;
    chunliUnexceededSpecialRangeMax: number;
    chunliExceededSpecialRangeMax: number;
    chunliExceededHitAndIgnoredGuard: boolean;
    noelFenrirMovesSpecialBefore: boolean;
    platMagickaRetreatsSpecialBefore: boolean;
    guileBoostExpireTurns: number;
    akumaDoublePositivePow: number;
    akumaRagingDemonSpdBoost: number;
    bisonPsychoCrusherPowCap: number;
    danEmptyHandFreeUltra: boolean;
    danNonEmptyHandPaidUltra: boolean;
    boostOnHitAppliesBeforeDamage: number;
  }>(`
    (() => {
      const card = (k) => SimulateStrikePreview.resolveCardByKey(k);
      const runStrike = (eng, initiator, p1Card, p2Card) => {
        const atkCard = initiator === 'p1' ? p1Card : p2Card;
        const defCard = initiator === 'p1' ? p2Card : p1Card;
        const g = eng.resolveStrikeSteps({
          initiator,
          attackerSel: { type: 'decklook', card: atkCard },
          defenderSel: { type: 'decklook', card: defCard },
          gaugePay: { p1: false, p2: false },
        });
        let s = g.next();
        while (!s.done) s = g.next(0);
      };

      // 1. toGaugeIfHitThisStrike (Ryu shoryuken_ryu boost: "After the next Strike, if your attack hit, add this card to your Gauge")
      const eRyu1 = new Engine('ryu', 'ken', () => 0.5);
      eRyu1.P('p1').pos = 3; eRyu1.P('p2').pos = 4; // dist 1
      eRyu1.P('p1').boostsInPlay = [{ card: { ...card('shoryuken_ryu'), uid: 'sr_hit' }, owner: 'p1' }];
      runStrike(eRyu1, 'p1', { ...card('grasp'), uid: 'g1' }, { ...card('focus'), uid: 'f1' });
      const ryuBoostToGaugeOnOwnHit = eRyu1.P('p1').gauge.some(c => c.uid === 'sr_hit');

      // When Ryu's attack misses (out of range) even though opponent hits Ryu -> should NOT go to Gauge
      const eRyu2 = new Engine('ryu', 'ken', () => 0.5);
      eRyu2.P('p1').pos = 2; eRyu2.P('p2').pos = 5; // dist 3
      eRyu2.P('p1').boostsInPlay = [{ card: { ...card('shoryuken_ryu'), uid: 'sr_miss' }, owner: 'p1' }];
      runStrike(eRyu2, 'p2', { ...card('grasp'), uid: 'g2' }, { ...card('sweep'), uid: 'sw2' });
      const ryuBoostDiscardedWhenOwnMissesEvenIfHitByOpp =
        !eRyu2.P('p1').gauge.some(c => c.uid === 'sr_miss') &&
        eRyu2.P('p1').discard.some(c => c.uid === 'sr_miss');

      // 2. toGaugeIfWasHitThisStrike (Zangief spinning_piledriver boost: "if your opponent's attack hits, add this card to your Gauge")
      const eZan1 = new Engine('zangief', 'ryu', () => 0.5);
      eZan1.P('p1').pos = 2; eZan1.P('p2').pos = 5; // dist 3
      eZan1.P('p1').boostsInPlay = [{ card: { ...card('spinning_piledriver'), uid: 'spd_washit' }, owner: 'p1' }];
      runStrike(eZan1, 'p2', { ...card('grasp'), uid: 'zg1' }, { ...card('sweep'), uid: 'rsw1' });
      const zangiefBoostToGaugeWhenHitByOpp = eZan1.P('p1').gauge.some(c => c.uid === 'spd_washit');

      // When opponent misses Zangief even though Zangief hits -> should NOT go to Gauge
      const eZan2 = new Engine('zangief', 'ryu', () => 0.5);
      eZan2.P('p1').pos = 3; eZan2.P('p2').pos = 4; // dist 1
      eZan2.P('p1').boostsInPlay = [{ card: { ...card('spinning_piledriver'), uid: 'spd_notwashit' }, owner: 'p1' }];
      runStrike(eZan2, 'p1', { ...card('grasp'), uid: 'zg2' }, { ...card('cross'), uid: 'rcr2' });
      const zangiefBoostDiscardedWhenOppMissesEvenIfZangiefHits =
        !eZan2.P('p1').gauge.some(c => c.uid === 'spd_notwashit') &&
        eZan2.P('p1').discard.some(c => c.uid === 'spd_notwashit');

      // 3. C. Viper burning_kick & seismic_hammer boosts are continuous
      const viperBurningKickContinuous = !!card('burning_kick').boost.continuous;
      const viperSeismicHammerContinuous = !!card('seismic_hammer').boost.continuous;

      // 4. Chun-Li spinning_bird_kick boost ignoreGuard + Chun-Li Exceed range bonus applies to Specials too
      const eChun1 = new Engine('chunli', 'ryu', () => 0.5);
      eChun1.P('p1').pos = 1; eChun1.P('p2').pos = 5; // dist 4 (lightning_legs base range [1, 2] + 2 from Exceed = [1, 4])
      eChun1.P('p1').boostsInPlay = [
        { card: { ...card('spinning_bird_kick'), uid: 'sbk_b1' }, owner: 'p1' },
        { card: { ...card('kikoken'), uid: 'kik_b1' }, owner: 'p1' },
      ];
      const chunliIgnoreGuardBoost = !!eChun1.activeBoostMods(eChun1.P('p1')).ignoreGuard;
      const chunliUnexceededSpecialRangeMax = 1 + (CHARACTERS.chunli.attackRangeBonus(eChun1.P('p1')) || 0);
      eChun1.P('p1').exceeded = true;
      const chunliExceededSpecialRangeMax = 1 + (CHARACTERS.chunli.attackRangeBonus(eChun1.P('p1')) || 0);
      const ryuStartLife = eChun1.P('p2').life;
      runStrike(eChun1, 'p1', { ...card('lightning_legs'), uid: 'll1' }, { ...card('focus'), uid: 'rf_grd' });
      // lightning_legs POW 3 hits at dist 4 (thanks to +2 range from Exceed) and ignores both Focus's ARM 2 (kikoken boost) and GRD 5 (spinning_bird_kick boost), dealing 3 damage!
      const chunliExceededHitAndIgnoredGuard = (ryuStartLife - eChun1.P('p2').life) === 3;

      // 5. Noel Fenrir (grantsBeforeAdvance: 2) and Platinum Happy Magicka (grantsBeforeRetreat: 2) work on non-Normals
      const eNoel = new Engine('noel', 'ragna', () => 0.5);
      eNoel.P('p1').pos = 2; eNoel.P('p2').pos = 6;
      eNoel.P('p1').gauge = eNoel.P('p1').deck.splice(0, 3);
      eNoel.P('p1').boostsInPlay = [{ card: { ...card('noel_zero_gun_fenrir'), uid: 'fen_b' }, owner: 'p1' }];
      runStrike(eNoel, 'p1', { ...card('noel_bullet_storm'), uid: 'bs1' }, { ...card('focus'), uid: 'rf1' });
      const noelFenrirMovesSpecialBefore = eNoel.P('p1').pos === 4;

      const ePlat = new Engine('platinum', 'ragna', () => 0.5);
      ePlat.P('p1').pos = 4; ePlat.P('p2').pos = 5;
      ePlat.P('p1').boostsInPlay = [{ card: { ...card('plat_happy_magicka'), uid: 'hm_b' }, owner: 'p1' }];
      runStrike(ePlat, 'p1', { ...card('plat_dream_sally'), uid: 'ds1' }, { ...card('focus'), uid: 'rf2' });
      const platMagickaRetreatsSpecialBefore = ePlat.P('p1').pos === 2;

      // 6. Guile boosts use expireToGaugeAfterTurns: 1
      const guileBoostExpireTurns = card('sonic_boom').boost.expireToGaugeAfterTurns;

      // 7. Akuma doublePositivePowBonuses & wrath_of_the_raging_demon boost +3 SPD at 3+ bonus POW
      const eAku = new Engine('akuma', 'ryu', () => 0.5);
      eAku.P('p1').pos = 3; eAku.P('p2').pos = 4; // dist 1
      eAku.P('p1').gauge = eAku.P('p1').deck.splice(0, 4);
      eAku.P('p1').boostsInPlay = [
        { card: { ...card('grasp'), uid: 'gr_b' }, owner: 'p1' }, // Fierce (+2 POW)
        { card: { ...card('wrath_of_the_raging_demon'), uid: 'wrd_b' }, owner: 'p1' },
      ];
      // demon_armageddon has base POW 6, base SPD 5; with Fierce (+2 POW) doubled to +4 POW -> total POW 10,
      // and bonusPow = 4 >= 3 triggers wrath_of_the_raging_demon's +3 SPD -> total SPD 8, beating SPD 7 grasp!
      const akuOppStartLife = eAku.P('p2').life;
      runStrike(eAku, 'p2', { ...card('demon_armageddon'), uid: 'da1' }, { ...card('grasp'), uid: 'gr_spd7' });
      const akumaDoublePositivePow = akuOppStartLife - eAku.P('p2').life;
      const akumaRagingDemonSpdBoost = eAku.P('p1').life === 30 ? 3 : 0; // outsped & stunned initiator's SPD 7 grasp!

      // 8. M. Bison psycho_crusher boost powPerGaugeCardMax: 5
      const eBis = new Engine('mbison', 'ryu', () => 0.5);
      eBis.P('p1').gauge = eBis.P('p1').deck.splice(0, 7);
      eBis.P('p1').boostsInPlay = [{ card: { ...card('psycho_crusher'), uid: 'pc_b' }, owner: 'p1' }];
      const bisonPsychoCrusherPowCap = eBis.activeBoostMods(eBis.P('p1')).pow;

      // 9. Dan haoh_gadouken freeIfEmptyHand & boost onHit +4 POW when hand is empty (applied before damage!)
      const eDan = new Engine('dan', 'ryu', () => 0.5);
      const haoh = { ...card('haoh_gadouken'), uid: 'hg1' };
      eDan.P('p1').gauge = [];
      eDan.P('p1').hand = [haoh]; // 1 card in hand -> 0 cards after setting
      const danEmptyHandFreeUltra = eDan.canPayUltra(eDan.P('p1'), haoh);
      eDan.P('p1').hand = [haoh, { ...card('grasp'), uid: 'extra1' }];
      const danNonEmptyHandPaidUltra = eDan.canPayUltra(eDan.P('p1'), haoh);

      // Verify boost onHit applies BEFORE damage calculation (Dan haoh_gadouken boost gives +4 POW on hit with empty hand)
      const eDanHit = new Engine('dan', 'ryu', () => 0.5);
      eDanHit.P('p1').pos = 3; eDanHit.P('p2').pos = 4;
      eDanHit.P('p1').hand = [];
      eDanHit.P('p1').boostsInPlay = [{ card: { ...card('haoh_gadouken'), uid: 'hg_b' }, owner: 'p1' }];
      const startLife = eDanHit.P('p2').life;
      runStrike(eDanHit, 'p1', { ...card('grasp'), uid: 'dg1' }, { ...card('sweep'), uid: 'rsw_slow' });
      const boostOnHitAppliesBeforeDamage = startLife - eDanHit.P('p2').life;

      return {
        ryuBoostToGaugeOnOwnHit,
        ryuBoostDiscardedWhenOwnMissesEvenIfHitByOpp,
        zangiefBoostToGaugeWhenHitByOpp,
        zangiefBoostDiscardedWhenOppMissesEvenIfZangiefHits,
        viperBurningKickContinuous,
        viperSeismicHammerContinuous,
        chunliIgnoreGuardBoost,
        chunliUnexceededSpecialRangeMax,
        chunliExceededSpecialRangeMax,
        chunliExceededHitAndIgnoredGuard,
        noelFenrirMovesSpecialBefore,
        platMagickaRetreatsSpecialBefore,
        guileBoostExpireTurns,
        akumaDoublePositivePow,
        akumaRagingDemonSpdBoost,
        bisonPsychoCrusherPowCap,
        danEmptyHandFreeUltra,
        danNonEmptyHandPaidUltra,
        boostOnHitAppliesBeforeDamage,
      };
    })()
  `);

  assert.equal(res.ryuBoostToGaugeOnOwnHit, true);
  assert.equal(res.ryuBoostDiscardedWhenOwnMissesEvenIfHitByOpp, true);
  assert.equal(res.zangiefBoostToGaugeWhenHitByOpp, true);
  assert.equal(res.zangiefBoostDiscardedWhenOppMissesEvenIfZangiefHits, true);
  assert.equal(res.viperBurningKickContinuous, true);
  assert.equal(res.viperSeismicHammerContinuous, true);
  assert.equal(res.chunliIgnoreGuardBoost, true);
  assert.equal(res.chunliUnexceededSpecialRangeMax, 1);
  assert.equal(res.chunliExceededSpecialRangeMax, 3);
  assert.equal(res.chunliExceededHitAndIgnoredGuard, true);
  assert.equal(res.noelFenrirMovesSpecialBefore, true);
  assert.equal(res.platMagickaRetreatsSpecialBefore, true);
  assert.equal(res.guileBoostExpireTurns, 1);
  assert.equal(res.akumaDoublePositivePow, 10);
  assert.equal(res.akumaRagingDemonSpdBoost, 3);
  assert.equal(res.bisonPsychoCrusherPowCap, 5);
  assert.equal(res.danEmptyHandFreeUltra, true);
  assert.equal(res.danNonEmptyHandPaidUltra, false);
  assert.equal(res.boostOnHitAppliesBeforeDamage, 7);
});

test('Confirmed multi-source rule, character, and card fixes (2026-12-09)', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    slowerHitStunsFasterPlayer: boolean;
    fasterCardStillMovesToGauge: boolean;
    fasterAfterStunCheckClearedOnSelfStun: boolean;
    leoInnateTriggeredOnSlowerGuardBreak: boolean;
    postStrikeHandOver7DoesNotForceDiscard: boolean;
    emptyDeckPeekDoesNotReshuffle: boolean;
    ggDiveDiscardsOwnContinuousBoost: boolean;
    solExceedReturnsMayStrike: boolean;
    banditBringerInstantNoPlus: boolean;
    shoryukenBoostHasPlus: boolean;
    leoCannotExceedAction: boolean;
    leoButtonSubtitle: string;
    leoPreviewLabel: string;
    tagerInnateCapsTo2: boolean;
    tagerExceededDoesNotForceCap2: boolean;
    viperBurstTimeArm: number;
    viperBurstTimeGrd: number;
    viperBurstTimeNoSustain: boolean;
    viperBurningKickNoAdvWhenNotCritical: boolean;
    viperBurningKickAdvWhenCritical: boolean;
    viperTempleMassageDraws0WhenNotCritical: number;
    viperTempleMassageDraws3WhenCritical: number;
    kyVaporThrustBoostGrantsHitAdvantage: boolean;
    faustMixMixMixContinuousDraws2: boolean;
    faustScarecrowMinus2Spd: number;
    faustScarecrowHitPlus2PowEvenIfBoostLeaves: number;
    inoReqPromptsGaugeOnHit: boolean;
    inoReqSpends2GaugeToDiscard: boolean;
    giovannaInnateActionCost: number;
    giovannaExceededActionCost: number;
    bbSpecialsForceCost1: boolean;
    bbSpecialValidatedPaysForceOrWildSwings: boolean;
    bbDeckRefShowsForceBadge: boolean;
    hcDeusExMachinaIsUnique: boolean;
    hcFighterPreviewShowsUnique: boolean;
    goldDwtsExPow: number;
    goldDwtsExTotalGauge: number;
    goldDwtsExRequires4Gauge: boolean;
  }>(`
    (() => {
      const card = (k) => {
        for (const arr of [NORMALS, GG_NORMALS, ...Object.values(CHARACTERS).map(c => c.specials || [])]) {
          const found = arr.find(x => x && x.key === k);
          if (found) return { ...found };
        }
        throw new Error('Missing card key: ' + k);
      };
      const runGen = (engine, p1Card, p2Card, opts = {}) => {
        const gen = engine.resolveStrikeSteps({
          initiator: opts.initiator || 'p1',
          attackerSel: { type: 'decklook', card: p1Card },
          defenderSel: { type: 'decklook', card: p2Card },
          gaugePay: opts.gaugePay || { p1: false, p2: false },
        });
        let s = gen.next();
        let safety = 0;
        while (!s.done) {
          if (++safety > 30) throw new Error('Infinite yield');
          const r = s.value;
          if (typeof opts.onRequest === 'function') {
            const custom = opts.onRequest(r);
            if (custom !== undefined) { s = gen.next(custom); continue; }
          }
          if (r && r.type === 'grasp_move') s = gen.next({ amount: r.min || 1, direction: r.forceDirection === 'retreat' ? 'retreat' : 'advance' });
          else if (r && (r.type === 'optional_force_spend_pow' || r.type === 'block_force')) s = gen.next(0);
          else s = gen.next(false);
        }
        return s.value;
      };

      // 1. Slower responder breaking faster player's Guard records Stun + fires afterStunCheck/onAfterStrike, while faster hit stays in Gauge
      const eStun3 = new Engine('ken', 'leo', () => 0.5);
      eStun3.P('p1').pos = 3; eStun3.P('p2').pos = 4; // dist 1
      const kenGrasp = { ...card('grasp'), uid: 'kg1' }; // Range 1, POW 3, SPD 7, ARM 0, GRD 0
      const leoFocus = { ...card('gg_focus'), uid: 'lf1' }; // Range 1-2, POW 4, SPD 1, ARM 2, GRD 4
      let sawLeoPrompt = false;
      runGen(eStun3, kenGrasp, leoFocus, {
        onRequest(r) {
          if (r && r.type === 'grasp_move') return { amount: 1, direction: 'retreat' };
          if (r && r.type === 'may_exceed_choice' && r.playerId === 'p2') {
            sawLeoPrompt = true;
            return true;
          }
        }
      });
      // Ken (faster, GRD 0) dealt 1 dmg to Leo (GRD 4 -> not stunned), then took 4 dmg from slower Leo -> Ken Stunned, Leo Exceeds! Faster Ken hit still moves to Gauge!
      const slowerHitStunsFasterPlayer = sawLeoPrompt && eStun3.P('p2').exceeded === true;
      const fasterCardStillMovesToGauge = eStun3.P('p1').gauge.some(c => c.uid === 'kg1');
      const leoInnateTriggeredOnSlowerGuardBreak = eStun3.P('p2').exceeded === true;

      // Test faster onAfterStrike does NOT fire when faster player itself gets stunned by slower hit (slower wasn't stunned)
      const eStun5 = new Engine('millia', 'ryu', () => 0.5);
      eStun5.P('p1').pos = 3; eStun5.P('p2').pos = 4;
      const mGrasp = { ...card('gg_grasp'), uid: 'mg1' }; // SPD 7 POW 3 GRD 0
      const rFocus = { ...card('focus'), uid: 'rf1' }; // SPD 1 POW 4 ARM 2 GRD 4
      let sawMilliaOppStunChoice = false;
      runGen(eStun5, mGrasp, rFocus, {
        onRequest(r) {
          if (r && r.type === 'named_choice' && r.playerId === 'p1') sawMilliaOppStunChoice = true;
        }
      });
      const fasterAfterStunCheckClearedOnSelfStun = !sawMilliaOppStunChoice;

      // 2. Post-Strike >7 cards does NOT trigger discard_to_seven
      const gPostStrike = new GameController('ryu', 'ken', 'champion');
      G = gPostStrike;
      gPostStrike.confirmMulligan();
      while (gPostStrike.human().hand.length < 9) gPostStrike.engine.draw(gPostStrike.human(), 1);
      gPostStrike.afterStrike({ advantage: false, nextActive: gPostStrike.aiId });
      const postStrikeHandOver7DoesNotForceDiscard = gPostStrike.mode !== 'discard_to_seven' && gPostStrike.human().hand.length >= 9;

      // 3. peekTopN on empty deck does NOT trigger reshuffle
      const ePeek = new Engine('bang', 'ryu', () => 0.5);
      ePeek.P('p1').deck = [];
      ePeek.P('p1').discard = [{ ...card('grasp'), uid: 'd1' }, { ...card('sweep'), uid: 'd2' }];
      const peeked = ePeek.peekTopN(ePeek.P('p1'), 3);
      const emptyDeckPeekDoesNotReshuffle = peeked.length === 0 && ePeek.P('p1').reshuffleUsed === false && ePeek.P('p1').deck.length === 0;

      // 4. GG Dive (Ukemi) can discard own Continuous Boost
      const gDive = new GameController('faust', 'ryu', 'champion');
      G = gDive;
      gDive.confirmMulligan();
      const ownCont = { ...card('faust_mix_mix_mix'), uid: 'own_c1' };
      const oppCont = { ...card('shoryuken_ryu'), uid: 'opp_c1' };
      const diveCard = { ...card('gg_dive'), uid: 'gg_d1' };
      gDive.human().boostsInPlay = [{ card: ownCont, owner: 'p1' }];
      gDive.ai().boostsInPlay = [{ card: oppCont, owner: 'p2' }];
      gDive.human().hand = [diveCard, { ...card('gg_grasp'), uid: 'pay1' }];
      gDive.pickBoostCard(diveCard.uid);
      let ggDiveDiscardsOwnContinuousBoost = false;
      if (gDive.mode === 'boost_target_choice' && gDive.sel.includeSelf) {
        gDive.pickBoostTarget(ownCont.uid);
        ggDiveDiscardsOwnContinuousBoost = gDive.human().boostsInPlay.length === 0 && gDive.human().discard.some(c => c.uid === 'own_c1');
      }

      // 5. Sol onExceed mayStrike & Boost texts
      const eSol = new Engine('sol', 'ryu', () => 0.5);
      eSol.P('p1').gauge = [{ ...card('gg_grasp'), uid: 'sg1' }, { ...card('gg_cross'), uid: 'sg2' }, { ...card('gg_sweep'), uid: 'sg3' }];
      const solExRes = eSol.doExceed(eSol.P('p1'));
      const solExceedReturnsMayStrike = !!(solExRes && solExRes.mayStrike && eSol.P('p1').exceeded);
      const banditBringerInstantNoPlus = !card('bandit_bringer').boost.continuous && !String(card('bandit_bringer').boostText || '').startsWith('[+]');
      const shoryukenBoostHasPlus = !!card('shoryuken_ryu').boost.continuous && String(card('shoryuken_ryu').boostText || '').startsWith('[+]');

      // 6. Leo cannot take normal Exceed action
      const eLeo = new Engine('leo', 'ryu', () => 0.5);
      eLeo.P('p1').gauge = Array.from({ length: 8 }, (_, i) => ({ ...card('gg_grasp'), uid: 'lg' + i }));
      const leoCannotExceedAction = eLeo.canExceed(eLeo.P('p1')) === false && eLeo.doExceed(eLeo.P('p1')).mayStrike === false;
      const gLeo = new GameController('leo', 'ryu', 'champion');
      G = gLeo;
      const leoButtonSubtitle = actionButtons(gLeo);
      const leoPreviewLabel = FighterPreview.computeFighterStats('leo').exceedCostLabel;

      // 7. Iron Tager selfMoveCap is Innate-only (optional when Exceeded)
      const tagerChar = CHARACTERS.tager;
      const eTager = new Engine('tager', 'ryu', () => 0.5);
      eTager.P('p1').pos = 0; eTager.P('p2').pos = 8;
      eTager.advanceSelf(eTager.P('p1'), eTager.P('p2'), 3, true);
      const tagerInnateCapsTo2 = (tagerChar.selfMoveCap({ exceeded: false }) || {}).instead === 2 && eTager.P('p1').pos === 2;
      eTager.forceExceed(eTager.P('p1'));
      eTager.advanceSelf(eTager.P('p1'), eTager.P('p2'), 3, true);
      const tagerExceededDoesNotForceCap2 = tagerChar.selfMoveCap({ exceeded: true }) == null && eTager.P('p1').pos === 5;

      // 8. C. Viper Burst Time, Burning Kick, Temple Massage
      const btMods = card('burst_time').boost.statMods;
      const viperBurstTimeArm = btMods ? btMods.arm : 0;
      const viperBurstTimeGrd = btMods ? btMods.grd : 0;
      const viperBurstTimeNoSustain = !card('burst_time').boost.sustainIfNotStunnedCost;

      const eBkNoCrit = new Engine('cviper', 'ryu', () => 0.5);
      eBkNoCrit.P('p1').pos = 3; eBkNoCrit.P('p2').pos = 5; // dist 2 (Burning Kick range [2, 3])
      const bk1 = { ...card('burning_kick'), uid: 'bk1' };
      const bkNoCritRes = runGen(eBkNoCrit, bk1, { ...card('focus'), uid: 'f1' }, { gaugePay: { p1: false, p2: false } });
      const viperBurningKickNoAdvWhenNotCritical = !!(bkNoCritRes && bkNoCritRes.nextActive === 'p2');

      const eBkCrit = new Engine('cviper', 'ryu', () => 0.5);
      eBkCrit.P('p1').pos = 3; eBkCrit.P('p2').pos = 5;
      const bk2 = { ...card('burning_kick'), uid: 'bk2' };
      const bkCritRes = runGen(eBkCrit, bk2, { ...card('focus'), uid: 'f2' }, { gaugePay: { p1: true, p2: false } });
      const viperBurningKickAdvWhenCritical = !!(bkCritRes && bkCritRes.nextActive === 'p1');

      const eTmNoCrit = new Engine('cviper', 'ryu', () => 0.5);
      eTmNoCrit.P('p1').pos = 3; eTmNoCrit.P('p2').pos = 4;
      eTmNoCrit.P('p1').hand = [];
      const tm1 = { ...card('temple_massage'), uid: 'tm1' };
      runGen(eTmNoCrit, tm1, { ...card('block'), uid: 'blk1' }, { gaugePay: { p1: false, p2: false } });
      const viperTempleMassageDraws0WhenNotCritical = eTmNoCrit.P('p1').hand.length;

      const eTmCrit = new Engine('cviper', 'ryu', () => 0.5);
      eTmCrit.P('p1').pos = 3; eTmCrit.P('p2').pos = 4;
      eTmCrit.P('p1').hand = [];
      const tm2 = { ...card('temple_massage'), uid: 'tm2' };
      runGen(eTmCrit, tm2, { ...card('block'), uid: 'blk2' }, { gaugePay: { p1: true, p2: false } });
      const viperTempleMassageDraws3WhenCritical = eTmCrit.P('p1').hand.length;

      // 9. Ky Vapor Thrust Boost Hit: Advantage
      const eKy = new Engine('ky', 'ryu', () => 0.5);
      eKy.P('p1').pos = 3; eKy.P('p2').pos = 4;
      eKy.P('p1').boostsInPlay = [{ card: { ...card('ky_vapor_thrust'), uid: 'kvt1' }, owner: 'p1' }];
      const kyRes = runGen(eKy, { ...card('gg_grasp'), uid: 'kgr1' }, { ...card('sweep'), uid: 'ksw1' });
      const kyVaporThrustBoostGrantsHitAdvantage = !!(kyRes && kyRes.nextActive === 'p1');

      // 10. Faust Mix Mix Mix Continuous + Scarecrow errata (-2 SPD + Hit: +2 POW)
      const eMix = new Engine('faust', 'ryu', () => 0.5);
      const mmm = { ...card('faust_mix_mix_mix'), uid: 'mmm1' };
      eMix.P('p1').hand = [mmm];
      eMix.playBoost(eMix.P('p1'), eMix.P('p2'), mmm.uid, [], null);
      const faustMixMixMixContinuousDraws2 = eMix.P('p1').boostsInPlay.some(b => b.card.uid === 'mmm1') && eMix.P('p1').hand.length === 2;

      const eScare = new Engine('faust', 'ryu', () => 0.5);
      eScare.P('p1').pos = 3; eScare.P('p2').pos = 4;
      eScare.P('p1').boostsInPlay = [{
        card: {
          uid: 'scare_b', key: 'faust_mix_mix_mix', name: 'Mix', type: 'special',
          boost: { continuous: true, statMods: {} }
        },
        owner: 'p1'
      }];
      const scareCard = { ...card('faust_scarecrow'), uid: 'sc1' };
      const scareMods = scareCard.hooks.liveStatMods(eScare.P('p1'));
      const faustScarecrowMinus2Spd = scareMods.spd || 0;
      const oppLifeBeforeScare = eScare.P('p2').life;
      const scareWrapped = {
        ...scareCard,
        hooks: {
          ...scareCard.hooks,
          hit(ctx) {
            ctx.attacker.boostsInPlay = [];
            if (scareCard.hooks && scareCard.hooks.hit) scareCard.hooks.hit(ctx);
          }
        }
      };
      // Opponent defends with Grasp (GRD 0, POW 3, SPD 7) vs Scarecrow (Before: Close 8 puts p1 past p2 at pos 5 or dist 1, Hit: +2 POW -> 4+2 = 6 dmg!)
      runGen(eScare, scareWrapped, { ...card('sweep'), uid: 'r_sw_s' });
      const faustScarecrowHitPlus2PowEvenIfBoostLeaves = oppLifeBeforeScare - eScare.P('p2').life;

      // 11. I-No Ultimate Fortissimo sustainOnHitGaugeCost: 2
      const eIno = new Engine('ino', 'ryu', () => 0.5);
      eIno.P('p1').pos = 3; eIno.P('p2').pos = 4;
      eIno.P('p1').boostsInPlay = [{ card: { ...card('ino_ultimate_fortissimo'), uid: 'uf_b' }, owner: 'p1' }];
      eIno.P('p1').gauge = [{ ...card('gg_grasp'), uid: 'ig1' }, { ...card('gg_cross'), uid: 'ig2' }];
      let sawGaugeSustain = false;
      runGen(eIno, { ...card('gg_grasp'), uid: 'igr1' }, { ...card('sweep'), uid: 'rsw_i' }, {
        onRequest(r) {
          if (r && r.type === 'sustain_choice_paid' && r.currency === 'gauge' && r.cost === 2) {
            sawGaugeSustain = true;
            return true;
          }
        }
      });
      const inoReqPromptsGaugeOnHit = sawGaugeSustain;
      // P1 gained igr1 into gauge (3 total), then spent 2 Gauge to sustain -> 1 left in gauge, boost stays in play
      const inoReqSpends2GaugeToDiscard = eIno.P('p1').boostsInPlay.some(b => b.card.uid === 'uf_b') && eIno.P('p1').gauge.length === 1;

      // 12. Giovanna dynamic actionForceCost
      const eGio = new Engine('giovanna', 'ryu', () => 0.5);
      const giovannaInnateActionCost = eGio.actionForceCostFor(eGio.P('p1'));
      eGio.forceExceed(eGio.P('p1'));
      const giovannaExceededActionCost = eGio.actionForceCostFor(eGio.P('p1'));

      // 13. BlazBlue {1} Force Specials
      const bbKeys = ['ragna_inferno_divider', 'tao_cat_spirit_one', 'tager_gigantic_tager_driver', 'tager_spark_bolt', 'bang_shuriken'];
      const bbSpecialsForceCost1 = bbKeys.every(k => card(k).forceCost === 1);
      const eBb = new Engine('ragna', 'ryu', () => 0.5);
      eBb.P('p1').pos = 3; eBb.P('p2').pos = 4;
      const bbInf = { ...card('ragna_inferno_divider'), uid: 'bb_inf1' };
      eBb.P('p1').hand = [bbInf]; // no Force to pay!
      const bbInvalidated = !eBb.canPayStrikeCard(eBb.P('p1'), bbInf, false);
      eBb.P('p1').hand = [bbInf, { ...card('grasp'), uid: 'bb_f1' }];
      const bbValid = eBb.canPayStrikeCard(eBb.P('p1'), bbInf, false);
      const bbRes = eBb.resolveStrikeCardSelection(eBb.P('p1'), { type: 'card', uid: 'bb_inf1' });
      eBb.P('p2').deck = [{ ...card('focus'), uid: 'rf_opp' }];
      runGen(eBb, bbRes.card, { ...card('focus'), uid: 'r_foc' });
      const bbSpecialValidatedPaysForceOrWildSwings = bbInvalidated && bbValid && bbRes.card.key === 'ragna_inferno_divider' && eBb.P('p1').discard.some(c => c.uid === 'bb_f1');
      const bbDeckRefShowsForceBadge = /1 Force/.test(deckReferenceHTML('ragna'));

      // 14. Happy Chaos Deus Ex Machina type: 'unique'
      const hcDeusExMachinaIsUnique = card('hc_deus_ex_machina').type === 'unique';
      const hcEntries = FighterPreview.getDeckEntries('happychaos');
      const hcDemEntry = hcEntries.find(e => e.card && e.card.key === 'hc_deus_ex_machina');
      const hcStats = FighterPreview.computeFighterStats('happychaos');
      const hcFighterPreviewShowsUnique = !!(
        hcDemEntry &&
        hcDemEntry.category === 'unique' &&
        hcStats.startsInPlay === 1 &&
        hcStats.specials.length === 2 &&
        hcStats.ultras.length === 3 &&
        hcStats.kit.length === 6 &&
        hcStats.kit.some(c => c.key === 'hc_deus_ex_machina') &&
        !hcStats.specials.some(c => c.key === 'hc_deus_ex_machina') &&
        !hcStats.ultras.some(c => c.key === 'hc_deus_ex_machina')
      );

      // 15. Goldlewis Down With the System EX rider (+4 POW, +2 Gauge = 4G total)
      const eGold = new Engine('goldlewis', 'ryu', () => 0.5);
      const dwts = { ...card('gold_down_with_the_system'), uid: 'dwts1' };
      const dwts2 = { ...card('gold_down_with_the_system'), uid: 'dwts2' };
      const exDwts = eGold.buildExCard(dwts, dwts2);
      const goldDwtsExPow = exDwts.pow; // 3 + 1 (EX) + 4 = 8
      const goldDwtsExTotalGauge = eGold.effectiveUltraGaugeCost(eGold.P('p1'), exDwts); // 2 + 2 = 4
      eGold.P('p1').gauge = [{ ...card('gg_grasp'), uid: 'gg1' }, { ...card('gg_cross'), uid: 'gg2' }, { ...card('gg_sweep'), uid: 'gg3' }];
      const canWith3 = eGold.canPayStrikeCard(eGold.P('p1'), dwts, { isEX: true, secondCard: dwts2 });
      eGold.P('p1').gauge.push({ ...card('gg_focus'), uid: 'gg4' });
      const canWith4 = eGold.canPayStrikeCard(eGold.P('p1'), dwts, { isEX: true, secondCard: dwts2 });
      const goldDwtsExRequires4Gauge = !canWith3 && canWith4;

      return {
        slowerHitStunsFasterPlayer,
        fasterCardStillMovesToGauge,
        fasterAfterStunCheckClearedOnSelfStun,
        leoInnateTriggeredOnSlowerGuardBreak,
        postStrikeHandOver7DoesNotForceDiscard,
        emptyDeckPeekDoesNotReshuffle,
        ggDiveDiscardsOwnContinuousBoost,
        solExceedReturnsMayStrike,
        banditBringerInstantNoPlus,
        shoryukenBoostHasPlus,
        leoCannotExceedAction,
        leoButtonSubtitle,
        leoPreviewLabel,
        tagerInnateCapsTo2,
        tagerExceededDoesNotForceCap2,
        viperBurstTimeArm,
        viperBurstTimeGrd,
        viperBurstTimeNoSustain,
        viperBurningKickNoAdvWhenNotCritical,
        viperBurningKickAdvWhenCritical,
        viperTempleMassageDraws0WhenNotCritical,
        viperTempleMassageDraws3WhenCritical,
        kyVaporThrustBoostGrantsHitAdvantage,
        faustMixMixMixContinuousDraws2,
        faustScarecrowMinus2Spd,
        faustScarecrowHitPlus2PowEvenIfBoostLeaves,
        inoReqPromptsGaugeOnHit,
        inoReqSpends2GaugeToDiscard,
        giovannaInnateActionCost,
        giovannaExceededActionCost,
        bbSpecialsForceCost1,
        bbSpecialValidatedPaysForceOrWildSwings,
        bbDeckRefShowsForceBadge,
        hcDeusExMachinaIsUnique,
        hcFighterPreviewShowsUnique,
        goldDwtsExPow,
        goldDwtsExTotalGauge,
        goldDwtsExRequires4Gauge,
      };
    })()
  `);

  assert.equal(res.slowerHitStunsFasterPlayer, true);
  assert.equal(res.fasterCardStillMovesToGauge, true);
  assert.equal(res.fasterAfterStunCheckClearedOnSelfStun, true);
  assert.equal(res.leoInnateTriggeredOnSlowerGuardBreak, true);
  assert.equal(res.postStrikeHandOver7DoesNotForceDiscard, true);
  assert.equal(res.emptyDeckPeekDoesNotReshuffle, true);
  assert.equal(res.ggDiveDiscardsOwnContinuousBoost, true);
  assert.equal(res.solExceedReturnsMayStrike, true);
  assert.equal(res.banditBringerInstantNoPlus, true);
  assert.equal(res.shoryukenBoostHasPlus, true);
  assert.equal(res.leoCannotExceedAction, true);
  assert.match(res.leoButtonSubtitle, /Via ability \/ card effect/);
  assert.equal(res.leoPreviewLabel, 'Passive / Card');
  assert.equal(res.tagerInnateCapsTo2, true);
  assert.equal(res.tagerExceededDoesNotForceCap2, true);
  assert.equal(res.viperBurstTimeArm, 3);
  assert.equal(res.viperBurstTimeGrd, 1);
  assert.equal(res.viperBurstTimeNoSustain, true);
  assert.equal(res.viperBurningKickNoAdvWhenNotCritical, true);
  assert.equal(res.viperBurningKickAdvWhenCritical, true);
  assert.equal(res.viperTempleMassageDraws0WhenNotCritical, 0);
  assert.equal(res.viperTempleMassageDraws3WhenCritical, 3);
  assert.equal(res.kyVaporThrustBoostGrantsHitAdvantage, true);
  assert.equal(res.faustMixMixMixContinuousDraws2, true);
  assert.equal(res.faustScarecrowMinus2Spd, -2);
  assert.equal(res.faustScarecrowHitPlus2PowEvenIfBoostLeaves, 6);
  assert.equal(res.inoReqPromptsGaugeOnHit, true);
  assert.equal(res.inoReqSpends2GaugeToDiscard, true);
  assert.equal(res.giovannaInnateActionCost, 0);
  assert.equal(res.giovannaExceededActionCost, 1);
  assert.equal(res.bbSpecialsForceCost1, true);
  assert.equal(res.bbSpecialValidatedPaysForceOrWildSwings, true);
  assert.equal(res.bbDeckRefShowsForceBadge, true);
  assert.equal(res.hcDeusExMachinaIsUnique, true);
  assert.equal(res.hcFighterPreviewShowsUnique, true);
  assert.equal(res.goldDwtsExPow, 8);
  assert.equal(res.goldDwtsExTotalGauge, 4);
  assert.equal(res.goldDwtsExRequires4Gauge, true);
});

test('Phase 0 deterministic seeded RNG, fallback AI purity, and canonical Engine.runHeadlessMatch across seasons', () => {
  const { evalExpr } = loadGameSandbox();
  const res = evalExpr<{
    sameSeedIdenticalSummary: boolean;
    sameSeedIdenticalHandsAndLogs: boolean;
    differentSeedDiverges: boolean;
    seededControllerDeterministic: boolean;
    fallbackAiDeterministicWithoutMathRandom: boolean;
    allMatchupsClean: boolean;
    matchupsRun: number;
  }>(`
    (() => {
      const m1 = Engine.runHeadlessMatch('ryu', 'ken', { seed: 4242, maxTurns: 90, difficulty: 'champion' });
      const m2 = Engine.runHeadlessMatch('ryu', 'ken', { seed: 4242, maxTurns: 90, difficulty: 'champion' });
      const m3 = Engine.runHeadlessMatch('ryu', 'ken', { seed: 9999, maxTurns: 90, difficulty: 'champion' });

      const summary = (m) => JSON.stringify({
        winner: m.winner,
        reason: m.reason,
        turns: m.turns,
        rounds: m.rounds,
        p1Life: m.p1Life,
        p2Life: m.p2Life,
        p1ReshuffleUsed: m.p1ReshuffleUsed,
        p2ReshuffleUsed: m.p2ReshuffleUsed,
        actionCounts: m.actionCounts,
        illegalFallbacks: m.illegalFallbacks,
      });

      const handsAndLogs = (m) => JSON.stringify({
        p1Hand: m.engine.P('p1').hand.map(c => c.uid),
        p2Hand: m.engine.P('p2').hand.map(c => c.uid),
        p1Pos: m.engine.P('p1').pos,
        p2Pos: m.engine.P('p2').pos,
        logs: m.engine.log.slice(0, 40).map(l => l.text || l),
      });

      const sameSeedIdenticalSummary = summary(m1) === summary(m2);
      const sameSeedIdenticalHandsAndLogs = handsAndLogs(m1) === handsAndLogs(m2);
      const differentSeedDiverges = summary(m1) !== summary(m3) || handsAndLogs(m1) !== handsAndLogs(m3);

      // Seeded GameController produces identical opening state & AI mulligan without touching Math.random
      const g1 = new GameController('sol', 'ky', 'warrior', { seed: 777 });
      const g2 = new GameController('sol', 'ky', 'warrior', { seed: 777 });
      g1.confirmMulligan();
      g2.confirmMulligan();
      const seededControllerDeterministic =
        JSON.stringify(g1.human().hand.map(c => c.uid)) === JSON.stringify(g2.human().hand.map(c => c.uid)) &&
        JSON.stringify(g1.ai().hand.map(c => c.uid)) === JSON.stringify(g2.ai().hand.map(c => c.uid));

      // Verify the 4 AI helpers that used to default rng = Math.random never call Math.random when rng is omitted
      const origRandom = Math.random;
      let mathRandomCalls = 0;
      Math.random = () => { mathRandomCalls++; return 0.123456; };
      let fallbackAiDeterministicWithoutMathRandom = false;
      try {
        const eTest = new Engine('zato1', 'ky', { seed: 31337 });
        const p = eTest.P('p1');
        const o = eTest.P('p2');
        const oppPub = publicInfoOf(o, eTest);
        const spaceA = chooseEddieSpace({ spaces: [1, 2, 3, 4], opponentPos: 6, selfPos: 3, handRanges: [{ min: 1, max: 2 }] });
        const spaceB = chooseEddieSpace({ spaces: [1, 2, 3, 4], opponentPos: 6, selfPos: 3, handRanges: [{ min: 1, max: 2 }] });
        const cancelA = shouldAICancel({ player: p, oppPublic: oppPub, dist: 2, myBoostMods: {} });
        const cancelB = shouldAICancel({ player: p, oppPublic: oppPub, dist: 2, myBoostMods: {} });
        const jinEng = new Engine('jin', 'ryu', { seed: 31337 });
        jinEng.draw(jinEng.P('p1'), 5);
        jinEng.P('p1').pos = 3;
        jinEng.P('p2').pos = 4;
        const setOptA = shouldPaySetTimeOption({ player: jinEng.P('p1'), oppPublic: publicInfoOf(jinEng.P('p2'), jinEng), card: jinEng.P('p1').hand[0], isInitiator: true, boostMods: {} });
        const setOptB = shouldPaySetTimeOption({ player: jinEng.P('p1'), oppPublic: publicInfoOf(jinEng.P('p2'), jinEng), card: jinEng.P('p1').hand[0], isInitiator: true, boostMods: {} });
        const peeked = eTest.peekTopN(p, 3);
        const dlA = chooseDeckLookAction({ player: p, oppPublic: oppPub, peeked, boostMods: {} });
        const dlB = chooseDeckLookAction({ player: p, oppPublic: oppPub, peeked, boostMods: {} });
        fallbackAiDeterministicWithoutMathRandom =
          mathRandomCalls === 0 &&
          spaceA === spaceB &&
          cancelA === cancelB &&
          JSON.stringify(setOptA) === JSON.stringify(setOptB) &&
          JSON.stringify(dlA) === JSON.stringify(dlB);
      } finally {
        Math.random = origRandom;
      }

      // Multi-season canonical headless matches across SF, GGST, and BlazBlue
      const matchups = [
        ['ryu', 'ken'],
        ['zato1', 'ky'],
        ['sol', 'nagoriyuki'],
        ['ragna', 'hakumen'],
        ['cviper', 'axl'],
        ['goldlewis', 'leo'],
      ];
      let allMatchupsClean = true;
      for (let i = 0; i < matchups.length; i++) {
        const [a, b] = matchups[i];
        const m = Engine.runHeadlessMatch(a, b, { seed: 2026 + i, maxTurns: 90, difficulty: 'champion' });
        if (!m || m.illegalFallbacks > 0 || !['ko', 'deckout', 'turn_cap'].includes(m.reason)) {
          allMatchupsClean = false;
        }
      }

      return {
        sameSeedIdenticalSummary,
        sameSeedIdenticalHandsAndLogs,
        differentSeedDiverges,
        seededControllerDeterministic,
        fallbackAiDeterministicWithoutMathRandom,
        allMatchupsClean,
        matchupsRun: matchups.length,
      };
    })()
  `);

  assert.equal(res.sameSeedIdenticalSummary, true, 'Identical seeds must produce identical match summary');
  assert.equal(res.sameSeedIdenticalHandsAndLogs, true, 'Identical seeds must produce identical final state and logs');
  assert.equal(res.differentSeedDiverges, true, 'Different seeds must diverge');
  assert.equal(res.seededControllerDeterministic, true, 'GameController with identical seeds must produce deterministic opening hands');
  assert.equal(res.fallbackAiDeterministicWithoutMathRandom, true, 'AI helpers with omitted rng must be deterministic and never call Math.random');
  assert.equal(res.allMatchupsClean, true, 'All multi-season Engine.runHeadlessMatch games should run with zero illegalFallbacks');
  assert.equal(res.matchupsRun, 6);
});





