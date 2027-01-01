// ============================================================
// UI CONTROLLER — wires engine + ai to the DOM
// ============================================================
// `var` (not `let`) is deliberate: classic <script> tags share one global lexical
// scope in real browsers either way, but `var` also attaches to the global object,
// which matters for Node vm-based testing (see /docs/HANDOFF.md — Pitfall #1).
var G = null; // global game controller instance

function cardNameForKey(key) {
  const c = (typeof _cardByKeyMap !== 'undefined' && _cardByKeyMap.get(key)) || allCardDefs().find(x => x.key === key);
  return c ? c.name : key;
}

// Roster helper — every playable character key, in a stable order (object key order,
// which is insertion order for string keys). Used anywhere the code needs "the full
// roster" instead of assuming exactly two characters exist.
function rosterKeys() { return Object.keys(CHARACTERS); }

// Sagat's Innate/Exceed applies to any attack he sets; Happy Chaos's Steady Aim is the
// one card in the GG set whose own text grants it, so the character field may be a
// predicate instead of a boolean.
function canGoFaceUpWith(char, card) {
  return !!(char && typeof char.canGoFaceUp === 'function' && char.canGoFaceUp(card));
}

// ---------------- Coach tips: per-decision help, shown once ----------------
// Every human decision in this game is a named `G.mode` (see paint() in render.js),
// which makes the mode name the natural key for "explain this decision" help. These
// three functions own whether a given tip is currently expanded; render.js only reads
// coachExpanded() and calls toggleCoach() from a click, because render.js must stay
// pure (HANDOFF.md §3 — no state mutation inside paint).
//
// "Seen" is persisted in localStorage so the tips stop reappearing across sessions,
// with an in-memory mirror as the fallback: the headless test DOM stub has no
// localStorage at all, and a real browser can still throw on access to it (private
// mode, disabled storage), so every access is wrapped rather than feature-detected once.
const COACH_STORAGE_PREFIX = 'exceedCoachSeen:';
const _coachSeenMemory = {};
const _coachOverride = {};    // explicit player toggles this session; beats both rules below
let _coachActiveKey = null;   // the mode whose tip is currently on screen

function _coachStorage() {
  try { return (typeof localStorage !== 'undefined' && localStorage) ? localStorage : null; }
  catch (e) { return null; }
}
function coachSeen(key) {
  if (_coachSeenMemory[key]) return true;
  const store = _coachStorage();
  if (!store) return false;
  try { return !!store.getItem(COACH_STORAGE_PREFIX + key); } catch (e) { return false; }
}
function markCoachSeen(key) {
  if (!key) return;
  _coachSeenMemory[key] = true;
  const store = _coachStorage();
  if (!store) return;
  try { store.setItem(COACH_STORAGE_PREFIX + key, '1'); } catch (e) { /* storage full/blocked — memory mirror is enough */ }
}
// A tip is marked seen when the player LEAVES that mode, not when it is first painted.
// Painting is not reading: several modes repaint many times while the player is still
// deciding (selecting cards, stepping a stepper), and collapsing the explanation
// underneath them mid-decision is exactly the wrong moment.
function isCoachExpanded(key) {
  if (Object.prototype.hasOwnProperty.call(_coachOverride, key)) return _coachOverride[key];
  if (G && G.beginner) return true;
  return !coachSeen(key);
}
function coachExpanded(key) {
  if (_coachActiveKey !== key) {
    markCoachSeen(_coachActiveKey);
    _coachActiveKey = key;
  }
  return isCoachExpanded(key);
}
function toggleCoach(key) {
  const wasExpanded = isCoachExpanded(key);
  _coachOverride[key] = !wasExpanded;
  if (wasExpanded) markCoachSeen(key);
  if (typeof render === 'function') render();
}

const INTERACTION_MODES = new Set([
  'action_adjacent_space_choice', 'action_charge_select', 'action_force_select', 'action_fuha_select', 'action_galsia_choice', 'action_gauge_select', 'action_steps_choice', 'altair_consume_whirlwind_choice', 'awaiting_action',
  'block_force_choice', 'boost', 'boost_advance_choice', 'boost_bonus_force_select',
  'boost_force_select', 'boost_select', 'boost_self_move_up_to_choice', 'boost_target_choice',
  'cancel_choice', 'changecards_select', 'changecards_setup',
  'char_exceed_action_choice', 'char_exceed_strike_choice',
  'critical_choice', 'deck_arrange_choice', 'decklook_choice', 'defend_select',
  'discard_to_seven', 'eddie_space_choice', 'exceed_advance_choice', 'exceed_discard_fuha_select', 'exceed_move_choice', 'exceed_poison_cloud_choice', 'exceed_pull_choice', 'exceed_push_pull_choice', 'exceed_retreat_choice', 'exceed_whirlwind_choice', 'face_up_choice',
  'fuha_spend_choice', 'galsia_space_choice', 'game_over', 'gauge_or_move_choice', 'grasp_choice', 'hadoken_recycle_choice', 'ice_ball_cleanup_boost_choice',
  'kunai_spend_choice', 'life_for_draw_choice', 'may_exceed_choice', 'may_strike_choice', 'move_after_continuous_boost_choice', 'move_direction_choice',
  'move_force_select', 'move_setup', 'mulligan_select',
  'name_choice', 'name_range_choice', 'named_choice_effect',
  'opp_hand_discard_choice', 'optional_force_spend_pow_choice', 'optional_gauge_spend_choice', 'gauge_spend_scaling_choice',
  'optional_kunai_spend_choice', 'optional_retreat_choice', 'overdrive_choice', 'place_eddie_choice', 'place_whirlwind_choice', 'poison_clouds_choice',
  'push_pull_choice', 'raiden_exceed_push_choice', 'range_discard_choice', 'retreat_after_boost_choice',
  'scorpion_exceed_pull_choice', 'self_move_choice', 'set_time_option_choice', 'set_time_option_force_select', 'special_move1', 'strike',
  'strike_result', 'strike_select', 'sustain_choice',
  'sustain_choice_paid', 'teleport_space_choice', 'whirlwind_scouter_choice', 'wild_swing_validate_choice', 'wind_draft_choice', 'wind_enhanced_choice',
]);

class GameController {
  // aiChar: explicit opponent character key. If omitted, picks randomly from the rest
  // of the roster (excluding humanChar) — this is what makes adding a new playable
  // character to CHARACTERS "just work" as a CPU opponent with no ui.js changes.
  // opts: `{ beginner: true }` from shell.html's Quick Start. Defaulted, so every
  // pre-existing 3-argument call site (and HANDOFF.md §8's documented "3 args, in
  // this order" invariant) keeps working unchanged.
  constructor(humanChar, aiChar, difficultyKey, opts = {}) {
    this.humanId = 'p1';
    this.aiId = 'p2';
    this.seed = (opts && opts.seed !== undefined && opts.seed !== null) ? (opts.seed >>> 0) : null;
    this.rng = (opts && typeof opts.rng === 'function')
      ? opts.rng
      : (this.seed !== null ? Engine.createRng(this.seed) : () => Math.random());
    if (!aiChar) {
      const hideCustom = typeof UXSettings !== 'undefined' && typeof UXSettings.get === 'function' && !!UXSettings.get('hideCustomFighters');
      let others = rosterKeys().filter(k => k !== humanChar && (!hideCustom || !(CHARACTERS[k] && CHARACTERS[k].isCustom)));
      if (others.length === 0) others = rosterKeys().filter(k => k !== humanChar);
      aiChar = others.length ? others[Math.floor(this.rng() * others.length)] : humanChar;
    }
    this.difficultyKey = (difficultyKey && AI_DIFFICULTIES[difficultyKey]) ? difficultyKey : 'champion';
    this.difficulty = AI_DIFFICULTIES[this.difficultyKey] || AI_DIFFICULTIES.champion;
    this.randomness = this.difficulty.randomness;
    this.cpuThinking = false;
    this._cpuRequestGen = 0;
    this._cpuSeedCounter = 0;
    this.engine = new Engine(humanChar, aiChar, { p1Name: 'You', p2Name: 'CPU', seed: this.seed, rng: this.rng });
    this.engine.draw(this.engine.P('p1'), 5);
    this.engine.draw(this.engine.P('p2'), 6);
    this.pendingAICancelPlan = null;
    // Starting-hand bonuses (e.g., Goldlewis draws 2 extra before mulligan)
    const p1Char = CHARACTERS[humanChar];
    const p2Char = CHARACTERS[aiChar];
    if (p1Char && p1Char.onStartingHand) p1Char.onStartingHand(this.engine, this.engine.P('p1'));
    if (p2Char && p2Char.onStartingHand) p2Char.onStartingHand(this.engine, this.engine.P('p2'));
    // Opening-hand mulligan (see engine.performMulligan): human chooses first, via a
    // real UI step; the AI's own mulligan runs automatically right after, before the
    // game's first turn starts.
    this.mode = 'mulligan_select';
    this.sel = { chosen: [] };
    this.infoModal = null; // 'human' | 'ai' | null
    this.deckRefOpen = false;
    // Paced FX playback (see engine.js's fxQueue/FX_ICONS) — deliberately plain
    // fields, not a `G.mode`, so test_headless.js's driver switch (which throws
    // `Unhandled mode:` on anything it doesn't recognize — see HANDOFF.md §5)
    // stays untouched by this feature.
    this.fxPlaying = false;
    this.currentFx = null;
    this._fxTimer = null;
    // ---- Beginner onboarding state ----
    // `beginner` is set by shell.html's Quick Start (startGame's opts argument). It
    // only ever changes PRESENTATION and prompt gating, never a rule: the engine runs
    // the same game either way, so a beginner-mode game is still a real game and
    // nothing here can produce a state the normal path couldn't.
    this.beginner = !!opts.beginner;
    this.studyMode = !!opts.studyMode;
    this.autoCoach = !!opts.autoCoach;
    this.coachMathExpanded = false;
    this.hintText = null;   // filled by askCoach()/suggestMove()/suggestStrike(), shown by render.js
    this.trainerReport = null; // structured Coach & Study Mode payload
    this._liveReadCache = null;
    this._autoCoachSig = null;
    this.beatIndex = 0;     // how many strike-breakdown beats are revealed
    // Criticals are offered on EVERY set attack, which is one prompt too many before
    // a player has seen a hit land. In beginner mode the prompt is auto-declined
    // until they have both dealt and taken damage — at which point Power, Armor and
    // Guard mean something concrete and "pay 1 Gauge to unlock the red text" can
    // actually be understood. Both flags are needed, so the unlock happens after a
    // real exchange rather than a one-sided one.
    this.beginnerHasDealtDamage = false;
    this.beginnerHasTakenDamage = false;
    this.selectedActionCardUid = null;
    this.showNormalMatrix = false;
    this.rightRailTab = 'log'; // 'log' | 'normals' | 'coach'
    this.mobilePanelTab = 'inspector'; // 'inspector' | 'log' | 'normals' | 'coach' (portrait mobile dock)
    this.rightRailCollapsed = true;
    this.inspectorMinimized = false;
    this.inspectorTarget = null; // { kind: 'card' | 'innate' | 'boost', ... } | null
    this.cardModal = null; // { card, rawCard, isEX, uid, sourceLabel, canQuickPlay } | null
    this._lastCardTap = { uid: null, time: 0 };
    this._longPressTimer = null;
    this._suppressNextCardClickUid = null;
    this.coachUnreadDot = false;
    this.draggingCardUid = null;
    this.finishHimBanner = null;
    this._finishHimTimer = null;
  }

  consumeFinishHimEvents() {
    if (!this.engine || !Array.isArray(this.engine.finishHimEvents) || this.engine.finishHimEvents.length === 0) return;
    const latest = this.engine.finishHimEvents[this.engine.finishHimEvents.length - 1];
    this.engine.finishHimEvents.length = 0;
    if (!latest) return;
    const owner = this.engine.P(latest.playerId);
    const whoText = latest.playerId === this.humanId
      ? `${latest.cardName} added to your hand!`
      : `${(owner && owner.name) || 'Opponent'} unlocked ${latest.cardName}!`;
    this.finishHimBanner = {
      playerId: latest.playerId,
      cardName: latest.cardName,
      sub: whoText,
    };
    if (this._finishHimTimer) {
      clearTimeout(this._finishHimTimer);
      this._finishHimTimer = null;
    }
    if (typeof setTimeout === 'function') {
      this._finishHimTimer = setTimeout(() => {
        this._finishHimTimer = null;
        this.finishHimBanner = null;
        if (typeof render === 'function' && this.mode !== 'game_over') render();
      }, 3400);
    }
  }

  // True once the beginner-mode Critical prompt should start appearing (always true
  // outside beginner mode — an experienced player gets every prompt from turn one).
  criticalPromptUnlocked() {
    if (!this.beginner) return true;
    return this.beginnerHasDealtDamage && this.beginnerHasTakenDamage;
  }

  // Reads the exchange that just resolved (engine.lastStrikeInfo) to decide whether
  // the beginner has now both dealt and taken damage, which is what unlocks the
  // Critical prompt. Driven off the recorded damage events rather than comparing life
  // totals, because a life change can also come from a Boost or a card effect, and the
  // thing being taught here is specifically what a connecting attack does.
  noteBeginnerDamage() {
    if (!this.beginner) return;
    const info = this.engine.lastStrikeInfo;
    if (!info || !info.events) return;
    for (const evt of info.events) {
      if (evt.type !== 'damage' || !evt.dealt) continue;
      if (evt.attackerId === this.humanId) this.beginnerHasDealtDamage = true;
      if (evt.defenderId === this.humanId) this.beginnerHasTakenDamage = true;
    }
  }

  // ---- Beginner-mode strike breakdown pacing ----
  revealNextBeat() { this.beatIndex++; render(); }
  revealAllBeats() { this.beatIndex = Number.MAX_SAFE_INTEGER; render(); }

  // ---- Trainer & Study Mode ("Suggest a move" / "Suggest a card") ----
  // Runs on a strict human-perspective Information Set (never reading opp.hand).
  // Queries NativeCpuAI.advise() when a Modern Native backend is registered, and
  // otherwise falls back to Classic JS chooseAction/chooseStrikeSelection at randomness=0.
  toggleStudyMode() {
    this.studyMode = !this.studyMode;
    if (this.studyMode) {
      this.rightRailCollapsed = false;
      this.rightRailTab = 'coach';
      this.mobilePanelTab = 'coach';
      this.coachUnreadDot = false;
    }
    render();
  }

  toggleAutoCoach() {
    this.autoCoach = !this.autoCoach;
    if (this.autoCoach && this.isHumanCoachDecisionMode()) {
      this._autoCoachSig = null;
      this.askCoach({ background: true, noRender: true });
    }
    render();
  }

  toggleCoachMath() {
    this.coachMathExpanded = !this.coachMathExpanded;
    render();
  }

  toggleInspectorMinimized() {
    this.inspectorMinimized = !this.inspectorMinimized;
    render();
  }

  canExecuteCoachAdvice() {
    if (!this.isHumanCoachDecisionMode()) return false;
    const rep = this.trainerReport;
    if (!rep || !rep.coach || !rep.coach.exec) return false;
    if (rep.decisionSig && rep.decisionSig !== this.getCoachDecisionSig()) return false;
    return true;
  }

  _buildNativeActionExec(action, p, opp) {
    if (!action || !action.type) return null;
    const dist = this.engine.range(p, opp);
    const mb = this.engine.activeBoostMods(p);
    const oppPublic = publicInfoOf(opp, this.engine);
    const lethalEmergency = p.life <= 8 || oppPublic.life <= 6;
    if (action.type === 'prepare') return { kind: 'turn_prepare' };
    if (action.type === 'exceed') return { kind: 'turn_exceed' };
    if (action.type === 'reshuffle') return { kind: 'turn_reshuffle' };
    if (action.type === 'burst' && action.boostUid) return { kind: 'turn_burst', boostUid: action.boostUid };
    if (action.type === 'discard_opp_boost' && (action.boostUid || action.cardKey)) {
      const targetEntry = [...opp.boostsInPlay, ...p.boostsInPlay].find(b =>
        b && b.card && b.ownerId !== p.id &&
        (b.card.uid === action.boostUid || b.card.key === action.cardKey) &&
        b.card.boost && b.card.boost.oppSpendForceToDiscard
      );
      if (!targetEntry) return null;
      const need = targetEntry.card.boost.oppSpendForceToDiscard || 2;
      const pay = typeof coachExplainForcePayment === 'function'
        ? coachExplainForcePayment(p, need, null, { dist, mb, lethalEmergency })
        : { affordable: this.engine.canPayForce(p, need), uids: this.engine.pickExactForceCards(p, need) || [] };
      if (!pay.affordable) return null;
      return { kind: 'turn_discard_opp_boost', boostUid: targetEntry.card.uid, forceUids: [...pay.uids] };
    }
    if (action.type === 'strike') {
      const sa = typeof adviseClassicStrike === 'function'
        ? adviseClassicStrike({ meFull: p, oppPublic, isDefense: false, myBoostMods: mb, buildExCardFn: (a, b) => this.engine.buildExCard(a, b), turnNumber: this.engine.turn })
        : null;
      return { kind: 'turn_strike', selection: sa && sa.selection ? sa.selection : null };
    }
    if (action.type === 'move' && typeof coachResolveMoveSpec === 'function' && typeof coachExplainForcePayment === 'function') {
      const target = action.targetRange != null ? action.targetRange : Math.max(1, dist - 1);
      const spec = coachResolveMoveSpec(p, oppPublic, target, this.engine);
      if (!spec) return null;
      const pay = coachExplainForcePayment(p, spec.force, null, { dist, mb, lethalEmergency });
      if (!pay.affordable) return null;
      return { kind: 'turn_move', dir: spec.dir, spaces: spec.spaces, force: spec.force, forceUids: [...pay.uids] };
    }
    if (action.type === 'boost' && action.uid) {
      const card = p.hand.find(c => c.uid === action.uid);
      if (!card || !card.boost) return null;
      const need = this.engine.cardBoostForce(card);
      const pay = typeof coachExplainForcePayment === 'function'
        ? coachExplainForcePayment(p, need, [card.uid], { dist, mb, lethalEmergency })
        : { affordable: need === 0, uids: [] };
      if (!pay.affordable) return null;
      return { kind: 'turn_boost', cardUid: card.uid, need, forceUids: [...pay.uids] };
    }
    if (action.type === 'changecards' && typeof coachPickLowestCostCards === 'function') {
      const n = Math.max(1, Math.min(action.count || 1, p.hand.length + p.gauge.length));
      const picks = coachPickLowestCostCards(p, n, { pool: 'hand_and_gauge', dist, mb, lethalEmergency });
      if (!picks.uids.length) return null;
      return { kind: 'turn_changecards', uids: [...picks.uids] };
    }
    if (action.type === 'action') {
      const need = this.engine.actionForceCostFor(p);
      const pay = need > 0 && typeof coachExplainForcePayment === 'function'
        ? coachExplainForcePayment(p, need, null, { dist, mb, lethalEmergency })
        : { affordable: true, uids: [] };
      if (!pay.affordable) return null;
      return {
        kind: 'turn_action',
        direction: action.direction || null,
        need,
        forceUids: [...pay.uids],
        gaugeUids: [],
        chargeCardKey: action.chargeCardKey || action.chargeKey || null,
        fuhaCardKey: action.fuhaCardKey || action.fuhaKey || null,
      };
    }
    return null;
  }

  executeCoachAdvice() {
    if (!this.isHumanCoachDecisionMode()) return false;
    const sig = this.getCoachDecisionSig();
    if (!this.trainerReport || !this.trainerReport.coach || this.trainerReport.decisionSig !== sig) {
      this.askCoach({ background: true, noRender: true });
    }
    const exec = this.trainerReport && this.trainerReport.coach && this.trainerReport.coach.exec;
    if (!exec || !exec.kind) return false;

    const p = this.human(), opp = this.ai();
    switch (exec.kind) {
      case 'cancel_to_action':
        this.mode = 'awaiting_action';
        this.sel = {};
        render();
        return true;

      case 'turn_prepare':
        this.actionPrepare();
        return true;

      case 'turn_exceed':
        this.actionExceed();
        return true;

      case 'turn_reshuffle':
        this.actionReshuffle();
        return true;

      case 'turn_burst':
        if (!exec.boostUid) return false;
        this.actionBurst(exec.boostUid);
        return true;

      case 'turn_discard_opp_boost': {
        if (!exec.boostUid) return false;
        const uids = Array.isArray(exec.forceUids) ? exec.forceUids : [];
        return this.executeDiscardOppBoost(exec.boostUid, uids);
      }

      case 'turn_strike':
        if (exec.selection) {
          this.doHumanStrike(exec.selection);
          return true;
        }
        this.startStrike();
        return true;

      case 'turn_move': {
        const force = exec.force != null ? exec.force : this.forceForMove(p, opp, exec.dir, exec.spaces);
        const uids = Array.isArray(exec.forceUids) ? exec.forceUids : [];
        if (force > 0 && this.engine.sumForceValue(p, uids) < force) return false;
        this.sel = { dir: exec.dir, spaces: exec.spaces, force, chosen: [...uids] };
        this.executeMove();
        return true;
      }

      case 'turn_boost': {
        const card = p.hand.find(c => c.uid === exec.cardUid);
        if (!card || !card.boost) return false;
        const need = this.engine.cardBoostForce(card);
        const uids = Array.isArray(exec.forceUids) ? exec.forceUids : [];
        if (need > 0 && this.engine.sumForceValue(p, uids) < need) return false;
        this.sel = { cardUid: card.uid, need, chosen: [...uids] };
        this.afterBoostForcePaid();
        return true;
      }

      case 'turn_changecards': {
        const uids = Array.isArray(exec.uids) ? exec.uids : [];
        if (!uids.length) return false;
        this.sel = { n: uids.length, chosen: [...uids] };
        this.confirmChangeCardsSelect();
        return true;
      }

      case 'turn_action': {
        const char = CHARACTERS[p.characterKey];
        if (!char || !char.action) return false;
        if (char.action.needsHandToGaugeChoice) {
          const max = char.action.maxHandToGauge(p);
          const uids = (Array.isArray(exec.gaugeUids) ? exec.gaugeUids : []).slice(0, max);
          if (!uids.length) { this.actionSpecial(); return true; }
          this.sel = { max, chosen: [...uids] };
          this.confirmActionGaugeSelect();
          return true;
        }
        if (char.action.needsHandToChargeChoice) {
          if (p.chargedCard || p.hand.length === 0) return false;
          const byUid = exec.cardUid ? p.hand.find(c => c.uid === exec.cardUid) : null;
          const byKey = !byUid && exec.chargeCardKey ? p.hand.find(c => c.key === exec.chargeCardKey) : null;
          const uid = (byUid && byUid.uid) || (byKey && byKey.uid) || this.engine.chooseDefaultChargeCard(p, this.ai());
          if (!uid) { this.actionSpecial(); return true; }
          this.engine.startRound();
          this.engine.setCardAsCharge(p, uid);
          this.finishNonStrikeAction(p);
          return true;
        }
        if (char.action.needsHandToFuhaChoice) {
          if ((p.fuhaCards || []).length >= 3 || p.hand.length === 0) return false;
          const byUid = exec.cardUid ? p.hand.find(c => c.uid === exec.cardUid) : null;
          const byKey = !byUid && exec.fuhaCardKey ? p.hand.find(c => c.key === exec.fuhaCardKey) : null;
          const uid = (byUid && byUid.uid) || (byKey && byKey.uid) || this.engine.chooseDefaultFuhaCard(p, this.ai());
          if (!uid) { this.actionSpecial(); return true; }
          this.engine.startRound();
          this.engine.addCardFromHandToFuha(p, uid);
          this.finishNonStrikeAction(p);
          return true;
        }
        if (char.action.needsDeckLook) {
          this.actionSpecial();
          return true;
        }
        const actionArg = exec.targetSpace != null
          ? Number(exec.targetSpace)
          : (exec.steps != null ? Number(exec.steps) : (exec.direction || (char.action.needsDirection ? 'advance' : null)));
        const need = this.engine.actionForceCostFor(p);
        if (need > 0) {
          const uids = Array.isArray(exec.forceUids) ? exec.forceUids : [];
          if (this.engine.sumForceValue(p, uids) < need) return false;
          this.sel = { direction: actionArg, need, chosen: [...uids] };
          this.confirmActionForce();
          return true;
        }
        this.executeCharacterAction(actionArg);
        return true;
      }

      case 'strike':
        if (!exec.selection) return false;
        this.doHumanStrike(exec.selection);
        return true;

      case 'defend':
        if (!exec.selection) return false;
        this.humanDefend(exec.selection);
        return true;

      case 'mulligan':
        this.sel = { ...(this.sel || {}), chosen: [...(exec.uids || [])] };
        this.confirmMulligan();
        return true;

      case 'move_force':
        this.sel = { ...(this.sel || {}), chosen: [...(exec.uids || [])] };
        this.confirmMoveForce();
        return true;

      case 'boost_force':
        this.sel = { ...(this.sel || {}), chosen: [...(exec.uids || [])] };
        this.confirmBoostForce();
        return true;

      case 'action_force':
        this.sel = { ...(this.sel || {}), chosen: [...(exec.uids || [])] };
        this.confirmActionForce();
        return true;

      case 'set_time_force':
        this.sel = { ...(this.sel || {}), chosen: [...(exec.uids || [])] };
        this.confirmSetTimeOptionForce();
        return true;

      case 'set_time_force_skip':
        this.skipSetTimeOptionForce();
        return true;

      case 'boost_bonus_force':
        this.sel = { ...(this.sel || {}), bonusChosen: [...(exec.uids || [])] };
        this.confirmBonusForce();
        return true;

      case 'discard_to_seven':
        this.sel = { ...(this.sel || {}), chosen: [...(exec.uids || [])] };
        this.confirmDiscardToSeven();
        return true;

      case 'range_discard':
        if (!exec.uid) return false;
        this.resolveRangeDiscardChoice(exec.uid);
        return true;

      case 'action_gauge':
        if (exec.skip) {
          this.skipActionGaugeSelect();
          return true;
        }
        this.sel = { ...(this.sel || {}), chosen: [...(exec.uids || [])] };
        this.confirmActionGaugeSelect();
        return true;

      case 'critical':
        this.resolveCriticalChoice(!!exec.pay);
        return true;

      case 'cancel':
        this.resolveCancelChoice(!!exec.wantsCancel);
        return true;

      case 'face_up':
        this.resolveFaceUpChoice(!!exec.wantsFaceUp);
        return true;

      case 'set_time_option':
        this.resolveSetTimeOption(!!exec.accept, exec.choiceKey || null);
        if (exec.accept && this.mode === 'set_time_option_force_select' && Array.isArray(exec.forceUids) && exec.forceUids.length) {
          this.sel = { ...(this.sel || {}), chosen: [...exec.forceUids], choiceKey: exec.choiceKey || (this.sel && this.sel.choiceKey) || null };
          this.confirmSetTimeOptionForce();
        }
        return true;

      case 'overdrive':
        if (!exec.key) return false;
        this.resolveOverdriveChoice(exec.key);
        return true;

      case 'may_strike':
        this.resolveMayStrikeChoice(!!exec.wantsStrike);
        if (exec.wantsStrike && exec.strikeSelection && this.mode === 'strike_select') {
          this.doHumanStrike(exec.strikeSelection);
        }
        return true;

      case 'char_exceed_strike':
        if (exec.wantsStrike) {
          this.startStrike();
          if (exec.strikeSelection && this.mode === 'strike_select') {
            this.doHumanStrike(exec.strikeSelection);
          }
        } else {
          this.finishNonStrikeAction();
        }
        return true;

      case 'char_exceed_action':
        if (exec.take) this.actionSpecial();
        else this.finishNonStrikeAction();
        return true;

      case 'retreat_after_boost':
        this.resolveRetreatAfterBoostChoice(!!exec.wantsRetreat);
        return true;

      case 'name_card':
        if (!exec.key) return false;
        this.pickNamedKey(exec.key);
        return true;

      case 'name_range':
        if (exec.range == null) return false;
        this.pickNamedRange(exec.range);
        return true;

      case 'boost_target':
        if (!exec.uid) return false;
        this.pickBoostTarget(exec.uid);
        return true;

      case 'push_pull':
        if (!exec.dir) return false;
        this.pickPushPullDirection(exec.dir);
        return true;

      case 'move_direction':
        if (!exec.dir) return false;
        this.pickMoveDirection(exec.dir);
        return true;

      case 'special_move1':
        if (!exec.dir) return false;
        this.resolveSpecialMove1(exec.dir);
        return true;

      case 'eddie_space':
        if (exec.pos == null) return false;
        this.pickEddieSpace(exec.pos);
        return true;

      case 'place_eddie':
        this.resolvePlaceEddie(exec.pos);
        return true;

      case 'decklook':
        this.confirmDeckLookChoice(exec.uid != null ? exec.uid : null, exec.mode || null);
        return true;

      case 'mid_block_force':
        this.sel = { ...(this.sel || {}), chosen: [...(exec.uids || [])] };
        this.confirmBlockForce();
        return true;

      case 'mid_grasp_move':
        this.resolveGraspChoice(exec.amount || 1, exec.direction || 'retreat');
        return true;

      case 'mid_force_pow':
        if (Array.isArray(exec.uids)) {
          this.sel = { ...(this.sel || {}), chosen: [...exec.uids] };
          this.confirmForcePow();
        } else {
          this.resolveOptionalForceSpendPow(exec.amount || 0);
        }
        return true;

      case 'mid_kunai':
        this.resolveOptionalKunaiSpend(exec.amount || 0);
        return true;

      case 'mid_gauge_spend_scaling':
        this.resolveGaugeSpendScaling(exec.amount || 0);
        return true;

      case 'mid_wind_enhanced':
        this.resolveWindEnhanced(!!exec.wants);
        return true;

      case 'mid_place_whirlwind':
        this.resolvePlaceWhirlwind(exec.space != null ? exec.space : null);
        return true;

      case 'mid_altair_consume_whirlwind':
        this.resolveAltairConsumeWhirlwind(!!exec.wants);
        return true;

      case 'mid_scorpion_pull':
      case 'mid_scorpion_exceed_pull':
        if (Array.isArray(exec.uids) && exec.uids.length > 0) {
          this.sel = { ...(this.sel || {}), chosen: [...exec.uids] };
          this.confirmScorpionExceedPull();
        } else if (exec.doPull) {
          const p = this.human();
          const autoUids = this.engine.pickExactForceCards(p, 1);
          if (autoUids && autoUids.length > 0) {
            this.sel = { ...(this.sel || {}), chosen: [...autoUids] };
            this.confirmScorpionExceedPull();
          } else {
            this.skipScorpionExceedPull();
          }
        } else {
          this.skipScorpionExceedPull();
        }
        return true;

      case 'mid_raiden_exceed_push':
        if (Array.isArray(exec.uids) && exec.uids.length > 0) {
          this.sel = { ...(this.sel || {}), chosen: [...exec.uids] };
          this.confirmRaidenExceedPush();
        } else {
          this.skipRaidenExceedPush();
        }
        return true;

      case 'mid_self_move':
        this.resolveSelfMoveChoice(exec.space);
        return true;

      case 'mid_hadoken_recycle':
        this.resolveHadokenRecycle(!!exec.wants);
        return true;

      case 'mid_ice_ball_boost':
        this.resolveIceBallCleanupBoost(!!exec.wants);
        return true;

      case 'mid_sustain':
        this.resolveSustainChoice(!!exec.wants);
        return true;

      case 'mid_sustain_paid':
        this.resolveSustainChoicePaid(!!exec.wants);
        return true;

      case 'mid_gauge_spend':
        this.resolveOptionalGaugeSpend(!!exec.wants);
        return true;

      case 'mid_retreat':
        this.resolveOptionalRetreat(!!exec.wants);
        return true;

      case 'mid_may_exceed':
        this.resolveMayExceedChoice(!!exec.wants);
        return true;

      case 'mid_named_choice':
        this.resolveNamedChoiceEffect(exec.key != null ? exec.key : null);
        return true;

      default:
        return false;
    }
  }

  isHumanCoachDecisionMode() {
    if (!this.engine || this.engine.gameOver) return false;
    if (this.mode === 'game_over' || this.mode === 'strike_result') return false;
    if (this.mode === 'awaiting_action' && this.engine.active !== this.humanId) return false;
    return true;
  }

  getCoachDecisionSig() {
    const p = this.human(), opp = this.ai();
    const s = this.sel || {};
    const myB = (p.boostsInPlay || []).map(b => b && b.card ? b.card.key : '').join(',');
    const oppB = (opp.boostsInPlay || []).map(b => b && b.card ? b.card.key : '').join(',');
    const handSig = (p.hand || []).map(c => c.uid).join(',');
    const gaugeSig = (p.gauge || []).map(c => c.uid).join(',');
    const selSig = [
      s.dir || '', s.spaces || '', s.force || '', s.need || '', s.n || '', s.cardUid || '',
      s.request ? s.request.type : '', s.forcedKey || '', s.forcedWildSwingOnly ? 1 : 0,
      s.card ? s.card.uid : '', s.hideCardName ? 1 : 0, s.modeKind || '',
    ].join(':');
    return `${this.engine.turn}|${this.engine.active}|${this.mode}|${p.pos}|${opp.pos}|${p.life}|${opp.life}|${handSig}|${gaugeSig}|${p.discard.length}|${opp.discard.length}|${p.exceeded}|${opp.exceeded}|${myB}|${oppB}|${selSig}`;
  }

  syncAutoCoachIfNeeded() {
    if (!this.engine) return;
    const sig = this.getCoachDecisionSig();
    if (this.trainerReport && this.trainerReport.decisionSig && this.trainerReport.decisionSig !== sig) {
      if (typeof ModernTrainer !== 'undefined' && ModernTrainer.preempt) {
        ModernTrainer.preempt('decision_changed');
      }
      this.trainerReport = null;
      this.hintText = null;
    }
    if (!this.autoCoach) return;
    if (!this.isHumanCoachDecisionMode()) return;
    if (this._autoCoachSig === sig && this.trainerReport && this.trainerReport.decisionSig === sig) return;
    this.askCoach({ background: true, noRender: true });
  }

  getCoachBoardRead() {
    if (typeof computeBoardTacticalRead !== 'function') return null;
    const p = this.human(), opp = this.ai();
    const myB = (p.boostsInPlay || []).map(b => b.card ? b.card.key : '').join(',');
    const oppB = (opp.boostsInPlay || []).map(b => b.card ? b.card.key : '').join(',');
    const sig = `${this.engine.turn}|${this.engine.active}|${this.mode}|${p.pos}|${opp.pos}|${p.life}|${opp.life}|${p.hand.length}|${opp.hand.length}|${p.gauge.length}|${opp.gauge.length}|${p.discard.length}|${opp.discard.length}|${p.exceeded}|${opp.exceeded}|${myB}|${oppB}`;
    if (this._liveReadCache && this._liveReadCache.sig === sig) {
      return this._liveReadCache.value;
    }
    const oppPublic = publicInfoOf(opp, this.engine);
    const val = computeBoardTacticalRead({
      mePublicFull: p,
      oppPublic,
      dist: this.engine.range(p, opp),
      myBoostMods: this.engine.activeBoostMods(p),
      oppBoostMods: this.engine.activeBoostMods(opp),
      canExceed: this.engine.canExceed(p),
    });
    this._liveReadCache = { sig, value: val };
    return val;
  }

  askCoach(opts = {}) {
    const mode = opts.forceMode || this.mode;
    if (mode === 'awaiting_action') {
      return this.suggestMove(opts);
    }
    if (mode === 'strike_select') {
      return this.suggestStrike(false, opts);
    }
    if (mode === 'defend_select') {
      return this.suggestStrike(true, opts);
    }
    const p = this.human(), opp = this.ai();
    const oppPublic = publicInfoOf(opp, this.engine);
    const sig = this.getCoachDecisionSig();
    const advice = (typeof adviseCurrentDecision === 'function')
      ? adviseCurrentDecision({
          mode,
          meFull: p,
          oppPublic,
          engine: this.engine,
          sel: this.sel,
          pendingAiAttack: this.pendingAiAttack,
          canExceed: this.engine.canExceed(p),
          myBoostMods: this.engine.activeBoostMods(p),
          buildExCardFn: (a, b) => this.engine.buildExCard(a, b),
          turnNumber: this.engine.turn,
        })
      : null;
    const headline = (advice && advice.headline) || 'No Coach Advice Available';
    const why = (advice && advice.why) || '';
    this.hintText = why ? `${headline} — ${why}` : headline;
    this.trainerReport = {
      kind: mode,
      text: this.hintText,
      source: 'classic',
      diagnostics: null,
      note: null,
      turn: this.engine.turn,
      mode,
      decisionSig: sig,
      coach: advice ? {
        mode: advice.mode || mode,
        contextLabel: advice.contextLabel || 'Coach Advice',
        headline: advice.headline,
        exactPlay: advice.exactPlay || '',
        why: advice.why || '',
        reasons: advice.reasons || [],
        breakpoints: advice.breakpoints || [],
        soleCopyAlert: advice.soleCopyAlert || null,
        alternatives: advice.alternatives || [],
        math: advice.math || null,
        boardRead: advice.boardRead || this.getCoachBoardRead(),
        exec: advice.exec || null,
      } : { boardRead: this.getCoachBoardRead() },
    };
    this._autoCoachSig = sig;
    if (opts && opts.background) {
      if (this.rightRailTab !== 'coach') this.coachUnreadDot = true;
    } else {
      this.rightRailCollapsed = false;
      this.rightRailTab = 'coach';
      this.mobilePanelTab = 'coach';
      this.coachUnreadDot = false;
    }
    if (!opts || !opts.noRender) render();
  }

  suggestMove(opts = {}) {
    const p = this.human(), opp = this.ai();
    const oppPublic = publicInfoOf(opp, this.engine);
    const sig = this.getCoachDecisionSig();
    const infoSet = this.engine.getInformationSet(p.id);
    const nativeAdvice = (typeof NativeCpuAI !== 'undefined' && NativeCpuAI.advise)
      ? NativeCpuAI.advise('neutral', NativeCpuAI.decisionSnapshot(infoSet))
      : null;
    let action = (nativeAdvice && nativeAdvice.available && nativeAdvice.action && NativeCpuAI.resolveNativeActionToEngineAction)
      ? NativeCpuAI.resolveNativeActionToEngineAction(nativeAdvice.action, p)
      : null;
    const activeReadingKey = (this.engine._reading && this.engine._reading.boosterId === p.id)
      ? this.engine._reading.cardKey
      : null;
    const classicAdvice = (typeof adviseClassicTurn === 'function')
      ? adviseClassicTurn({
          mePublicFull: p,
          oppPublic,
          canExceed: this.engine.canExceed(p),
          myBoostMods: this.engine.activeBoostMods(p),
          turnNumber: this.engine.turn,
          engine: this.engine,
          buildExCardFn: (a, b) => this.engine.buildExCard(a, b),
          activeReadingKey,
        })
      : null;
    if (!action) {
      action = (classicAdvice && classicAdvice.action) || chooseAction({
        me: p, mePublicFull: p, oppPublic,
        canExceed: this.engine.canExceed(p), rng: this.rng, randomness: 0,
        myBoostMods: this.engine.activeBoostMods(p),
      });
    }
    const useNative = !!(nativeAdvice && nativeAdvice.available && action);
    const nativeHeadline = useNative ? formatPlanActionLabel(action, p, this.engine.range(p, opp)) : null;
    const nativeWhy = useNative ? this.describeSuggestion(action, p, opp) : null;
    const headline = useNative ? nativeHeadline : (classicAdvice ? classicAdvice.headline : this.describeSuggestion(action, p, opp));
    const why = useNative ? nativeWhy : (classicAdvice ? classicAdvice.why : this.describeSuggestion(action, p, opp));
    this.hintText = why && why !== headline ? `${headline} — ${why}` : headline;
    this.trainerReport = {
      kind: 'neutral',
      text: this.hintText,
      source: (nativeAdvice && nativeAdvice.source) || 'classic',
      diagnostics: (nativeAdvice && nativeAdvice.diagnostics) || null,
      note: (nativeAdvice && nativeAdvice.note) || null,
      turn: this.engine.turn,
      mode: this.mode,
      decisionSig: sig,
      coach: classicAdvice ? {
        mode: 'awaiting_action',
        contextLabel: 'Turn Action',
        headline,
        exactPlay: useNative ? '' : (classicAdvice.exactPlay || ''),
        why,
        reasons: useNative ? [nativeWhy] : (classicAdvice.reasons || []),
        breakpoints: classicAdvice.breakpoints || [],
        soleCopyAlert: classicAdvice.soleCopyAlert || null,
        alternatives: classicAdvice.alternatives || [],
        math: classicAdvice.math || null,
        boardRead: classicAdvice.boardRead || this.getCoachBoardRead(),
        exec: useNative ? this._buildNativeActionExec(action, p, opp) : (classicAdvice.exec || null),
      } : { boardRead: this.getCoachBoardRead(), exec: this._buildNativeActionExec(action, p, opp) },
    };
    this._autoCoachSig = sig;
    if (opts && opts.background) {
      if (this.rightRailTab !== 'coach') this.coachUnreadDot = true;
    } else {
      this.rightRailCollapsed = false;
      this.rightRailTab = 'coach';
      this.mobilePanelTab = 'coach';
      this.coachUnreadDot = false;
    }
    if (!opts || !opts.noRender) render();
    if (!opts.syncOnly && typeof ModernTrainer !== 'undefined' && ModernTrainer.isAvailable && ModernTrainer.isAvailable()) {
      ModernTrainer.requestAsyncAdvice(this, 'awaiting_action', sig, {
        activeReadingKey,
        noRender: !!(opts && opts.noRender),
      });
    }
  }

  suggestStrike(isDefense, opts = {}) {
    const p = this.human(), opp = this.ai();
    const oppPublic = publicInfoOf(opp, this.engine);
    const sig = this.getCoachDecisionSig();
    const kind = isDefense ? 'defense' : 'strike';
    const forcedWildSwingOnly = !!(isDefense && this.sel && this.sel.forcedWildSwingOnly);
    const forcedUidCard = (isDefense && this.sel && this.sel.forcedUid) ? p.hand.find(c => c.uid === this.sel.forcedUid) : null;
    const forcedKey = (isDefense && this.sel && this.sel.forcedKey) || (forcedUidCard && forcedUidCard.key) || null;
    const oppKnownStrike = (isDefense && this.pendingAiAttack && this.pendingAiAttack.faceUp && this.pendingAiAttack.card)
      ? this.pendingAiAttack.card
      : null;
    const activeReadingKey = (!isDefense && this.engine._reading && this.engine._reading.boosterId === p.id)
      ? this.engine._reading.cardKey
      : null;

    const infoSet = this.engine.getInformationSet(p.id);
    const nativeAdvice = (!forcedWildSwingOnly && !forcedKey && typeof NativeCpuAI !== 'undefined' && NativeCpuAI.advise)
      ? NativeCpuAI.advise(kind, NativeCpuAI.decisionSnapshot({
          ...infoSet,
          activePlayer: isDefense ? 'opponent' : 'actor',
        }))
      : null;
    let selection = (nativeAdvice && nativeAdvice.available && nativeAdvice.action && NativeCpuAI.resolveNativeStrikeToEngineSelection)
      ? NativeCpuAI.resolveNativeStrikeToEngineSelection(nativeAdvice.action, p)
      : null;
    const classicAdvice = (typeof adviseClassicStrike === 'function')
      ? adviseClassicStrike({
          meFull: p,
          oppPublic,
          isDefense: !!isDefense,
          myBoostMods: this.engine.activeBoostMods(p),
          buildExCardFn: (a, b) => this.engine.buildExCard(a, b),
          turnNumber: this.engine.turn,
          oppKnownStrike,
          activeReadingKey,
          forcedWildSwingOnly,
          forcedKey,
        })
      : null;
    if (!selection) {
      if (p.hand.length === 0 || forcedWildSwingOnly) {
        selection = { type: 'wildswing' };
      } else if (classicAdvice && classicAdvice.selection) {
        selection = classicAdvice.selection;
      } else {
        const res = chooseStrikeSelection({
          hand: p.hand, myPos: p.pos, oppPublic, iAmInitiator: !isDefense, rng: this.rng,
          samples: 100, buildExCardFn: (a, b) => this.engine.buildExCard(a, b),
          myBoostMods: this.engine.activeBoostMods(p), randomness: 0,
          myGaugeCount: this.engine.gaugeCount(p), myExceeded: p.exceeded,
          myCharacterKey: p.characterKey, myEddiePos: p.eddiePos,
          meFull: p, turnNumber: this.engine.turn, coachDeterministic: true, forcedKey,
        });
        selection = res && res.selection;
      }
    }
    const useNative = !!(nativeAdvice && nativeAdvice.available && selection);
    let nativeHeadline = 'Wild Swing (Save Hand)';
    let nativeWhy = 'Your hand has no stronger Strike option right now.';
    if (useNative) {
      if (selection.type === 'ex') {
        const c = p.hand.find(x => x.uid === selection.uid1);
        nativeHeadline = `Set EX ${c ? c.name : 'pair'}`;
        nativeWhy = 'Committing two matching copies for +1 to all stats gives the strongest expected exchange.';
      } else if (selection.type === 'hand') {
        const c = p.hand.find(x => x.uid === selection.uid);
        nativeHeadline = `Set ${c ? c.name : 'card'}`;
        nativeWhy = "Best expected Strike value against the opponent's public range and Gauge.";
      }
    }
    const headline = useNative ? nativeHeadline : (classicAdvice ? classicAdvice.headline : nativeHeadline);
    const why = useNative ? nativeWhy : (classicAdvice ? classicAdvice.why : nativeWhy);
    const text = `${headline} — ${why}`;
    this.hintText = text;
    this.trainerReport = {
      kind,
      text,
      source: (nativeAdvice && nativeAdvice.source) || 'classic',
      diagnostics: (nativeAdvice && nativeAdvice.diagnostics) || null,
      note: (nativeAdvice && nativeAdvice.note) || null,
      turn: this.engine.turn,
      mode: this.mode,
      decisionSig: sig,
      coach: classicAdvice ? {
        mode: isDefense ? 'defend_select' : 'strike_select',
        contextLabel: isDefense ? 'Defense Strike' : 'Attack Strike',
        headline,
        exactPlay: useNative ? '' : (classicAdvice.exactPlay || ''),
        why,
        reasons: useNative ? [nativeWhy] : (classicAdvice.reasons || []),
        breakpoints: classicAdvice.breakpoints || [],
        soleCopyAlert: classicAdvice.soleCopyAlert || null,
        alternatives: classicAdvice.alternatives || [],
        math: classicAdvice.math || null,
        boardRead: classicAdvice.boardRead || this.getCoachBoardRead(),
        exec: selection ? { kind: isDefense ? 'defend' : 'strike', selection } : (classicAdvice.exec || null),
      } : { boardRead: this.getCoachBoardRead(), exec: selection ? { kind: isDefense ? 'defend' : 'strike', selection } : null },
    };
    this._autoCoachSig = sig;
    if (opts && opts.background) {
      if (this.rightRailTab !== 'coach') this.coachUnreadDot = true;
    } else {
      this.rightRailCollapsed = false;
      this.rightRailTab = 'coach';
      this.mobilePanelTab = 'coach';
      this.coachUnreadDot = false;
    }
    if (!opts || !opts.noRender) render();
    if (!opts.syncOnly && !forcedWildSwingOnly && !forcedKey && typeof ModernTrainer !== 'undefined' && ModernTrainer.isAvailable && ModernTrainer.isAvailable()) {
      ModernTrainer.requestAsyncAdvice(this, isDefense ? 'defend_select' : 'strike_select', sig, {
        activeReadingKey,
        oppKnownStrikeKey: oppKnownStrike ? oppKnownStrike.key : null,
        noRender: !!(opts && opts.noRender),
      });
    }
  }

  // Turns chooseAction's `{type, ...}` into a sentence that says WHY, not just what —
  // the reasons are read off the same live state the planner scored, so they stay true
  // as the position changes. Every branch must produce a string with no `undefined` in
  // it (test_headless.js fails the build on a literal "undefined" in rendered HTML).
  describeSuggestion(action, p, opp) {
    const dist = this.engine.range(p, opp);
    switch (action && action.type) {
      case 'strike': {
        const mods = this.engine.activeBoostMods(p);
        const inRange = p.hand.filter(c => isEffectivelyInRange(c, dist, mods)).length;
        return `Strike. At range ${dist} you have ${inRange} card${inRange === 1 ? '' : 's'} that can reach, and a card that hits goes to your Gauge.`;
      }
      case 'move': {
        const target = action.target != null ? action.target : dist;
        return `Move to range ${target} (you are at ${dist}). Moving costs Force — cards out of your hand — so it is buying a better attack, not a free reposition.`;
      }
      case 'boost': {
        const card = p.hand.find(c => c.uid === action.uid);
        const cancelNote = action.cancelPlan ? ' — then Cancel for 1 Gauge to keep the initiative and follow up immediately.' : '. Playing it face up for its Boost effect is worth more right now than setting it as an attack.';
        return `Boost${card ? ` with ${card.name}` : ''}${cancelNote}`;
      }
      case 'changecards': {
        const n = Math.min(action.n || 1, p.hand.length);
        return `Change Cards — discard ${n} and draw ${n}. Your hand has no strong answer at range ${dist}, so trade it for one that might.`;
      }
      case 'prepare':
        return `Prepare — just draw a card. Nothing here is worth committing at range ${dist}, and a bigger hand is more Force and more options.`;
      case 'exceed':
        return `Exceed. You can afford it, and your Exceeded ability is stronger for the rest of the game than the Gauge is.`;
      case 'reshuffle':
        return `Reshuffle — your deck is nearly out; shuffle your discard back in before you are forced to Wild Swing off an empty deck.`;
      case 'action':
        return `Use your character action (the ★ button)${action.direction ? ` — ${action.direction}` : ''}. It is free this turn and your other options are worse.`;
      case 'burst':
        return `Use your Burst action — it converts one card into several actions before the opponent moves again.`;
      case 'discard_opp_boost': {
        const target = [...opp.boostsInPlay, ...p.boostsInPlay].find(b =>
          b && b.card && b.ownerId !== p.id &&
          (b.card.uid === action.boostUid || b.card.key === action.cardKey) &&
          b.card.boost && b.card.boost.oppSpendForceToDiscard
        );
        const name = target ? target.card.name : (action.cardName || 'the opponent’s boost');
        const cost = target ? (target.card.boost.oppSpendForceToDiscard || 2) : (action.forceCost || 2);
        return `Spend ${cost} Force to discard ${name} from play before the opponent converts its continuous bonus.`;
      }
      default:
        return `No clear best move here — Prepare is the safe default.`;
    }
  }

  setMode(mode, payload) {
    if (!INTERACTION_MODES.has(mode)) {
      throw new Error(`Unknown interaction mode: ${mode}`);
    }
    if (this.mode && this.mode !== mode) {
      markCoachSeen(this.mode);
      _coachActiveKey = mode;
    }
    this.mode = mode;
    if (payload !== undefined) this.sel = payload;
    if (mode === 'awaiting_action' || mode === 'game_over') {
      this._graspAmount = null;
      this._graspDir = null;
      this._namedRange = null;
    }
  }

  consumeShakeOnRender() {
    const val = !!this.shakeOnRender;
    this.shakeOnRender = false;
    return val;
  }

  setNamedRange(r) {
    this._namedRange = Math.max(1, Math.min(8, r | 0));
    render();
  }

  setGraspAmount(n) {
    this._graspAmount = n;
    render();
  }

  setGraspDir(dir) {
    this._graspDir = dir;
    render();
  }

  setForcePowSpend(n) {
    this._forcePowSpend = Math.max(0, n | 0);
    render();
  }

  human() { return this.engine.P(this.humanId); }
  ai() { return this.engine.P(this.aiId); }
  log(msg, kind, who, extra) { this.engine.logMsg(msg, kind, who, extra); }
  emitActionCallout(playerId, kind, label, subline, extra = {}) {
    if (typeof HitParticleEngine !== 'undefined' && HitParticleEngine.triggerActionCallout) {
      HitParticleEngine.triggerActionCallout({
        playerId,
        kind,
        label,
        subline,
        roundNum: this.engine ? this.engine.roundNum : 0,
        ...extra,
      });
    }
  }

  // Steps through engine.fxQueue one event at a time, re-rendering (with the
  // board-badge + FLIP-move treatment) between each so the player has a beat to
  // see what happened rather than the whole exchange resolving to its final
  // state in one paint. Under the headless test DOM stub (no querySelectorAll —
  // see test_headless.js) this drains the whole queue synchronously in one
  // paint instead: 200+ scripted games waiting real setTimeout delays for every
  // Strike would make the suite unusably slow, and the stub can't render the
  // animation anyway (see render.js's captureFlipPositions guard).
  playFx() {
    if (typeof document === 'undefined' || !document.querySelectorAll) {
      this.engine.clearPendingFx();
      this.currentFx = null;
      render();
      return;
    }
    if (this.fxPlaying) return; // a step is already in flight; it will pick up the rest
    this.fxPlaying = true;
    const step = () => {
      const nextFx = this.engine.shiftPendingFx();
      if (!nextFx) {
        this.fxPlaying = false;
        this.currentFx = null;
        this._fxTimer = null;
        render();
        const stillPlayingStrike = typeof StrikePlaybackController !== 'undefined' &&
          typeof StrikePlaybackController.isPlaying === 'function' &&
          StrikePlaybackController.isPlaying();
        if (this._pendingAiCallback && !stillPlayingStrike) {
          const cb = this._pendingAiCallback;
          this._pendingAiCallback = null;
          cb();
        }
        return;
      }
      this.currentFx = nextFx;
      render();
      const strikeTimelineActive = typeof StrikePlaybackController !== 'undefined' &&
        (this.mode === 'strike_result' || (typeof StrikePlaybackController.isPlaying === 'function' && StrikePlaybackController.isPlaying()));
      const deferToStrikeTimeline = strikeTimelineActive &&
        (this.currentFx.kind === 'hit' || this.currentFx.kind === 'damage' || this.currentFx.kind === 'stun');
      if (!deferToStrikeTimeline && typeof HitParticleEngine !== 'undefined' && HitParticleEngine.triggerFromFx) {
        HitParticleEngine.triggerFromFx(this.currentFx, this.engine);
      }
      // Hits get a slightly longer beat than everything else — it's the
      // headline event of an exchange and deserves the extra hold.
      const dur = this.currentFx.kind === 'hit' ? 780 : 520;
      this._fxTimer = setTimeout(step, dur);
    };
    step();
  }

  // Drains the rest of the queue instantly — the "Skip" control render.js's
  // boardHTML shows while fxPlaying is true, for players who don't want to
  // wait out a long exchange's full step-by-step playback.
  skipFx() {
    if (this._fxTimer) { clearTimeout(this._fxTimer); this._fxTimer = null; }
    if (typeof HitParticleEngine !== 'undefined' && HitParticleEngine.clearCallouts) {
      HitParticleEngine.clearCallouts();
    }
    this.engine.clearPendingFx();
    this.fxPlaying = false;
    this.currentFx = null;
    render();
    if (this._pendingAiCallback) {
      const cb = this._pendingAiCallback;
      this._pendingAiCallback = null;
      cb();
    }
  }

  scheduleAITurn(delay) {
    if (this._aiTimer) { clearTimeout(this._aiTimer); this._aiTimer = null; }
    this._pendingAiCallback = null;
    this._aiTimer = setTimeout(() => {
      this._aiTimer = null;
      const isPlaybackRunning = (typeof StrikePlaybackController !== 'undefined' && StrikePlaybackController.isPlaying && StrikePlaybackController.isPlaying());
      if (this.fxPlaying || isPlaybackRunning) {
        this._pendingAiCallback = () => this.runAITurn();
        return;
      }
      this.runAITurn();
    }, delay);
  }

  getCpuTier() {
    return this.difficultyKey === 'student' || this.difficultyKey === 'warrior' ? this.difficultyKey : 'champion';
  }
  _hasModernBridge() {
    return typeof ModernWorkerBridge !== 'undefined' && ModernWorkerBridge.status && !!ModernWorkerBridge.status().hasBundle;
  }
  _isAsyncWorker() {
    return this._hasModernBridge() && typeof ModernWorkerBridge.status === 'function' && !!ModernWorkerBridge.status().workerSupported;
  }
  _nextCpuSeed() {
    this._cpuSeedCounter++;
    const base = this.seed != null ? this.seed : 1337;
    return ((base ^ (this._cpuSeedCounter * 2654435761)) >>> 0) || 1;
  }
  _resolveModernStrikeSelection(player, opp, chosen, isInitiator) {
    let sel = null;
    if (player.chargedCard) {
      if (chosen && chosen.kind === 'ex') {
        const match = player.hand.find(c => c.key === player.chargedCard.key);
        if (match) {
          sel = this.engine.resolveStrikeCardSelection(player, {
            type: 'ex_charged', uid2: match.uid, faceUp: !!chosen.faceUp,
          });
        }
      }
      if (!sel) {
        sel = this.engine.resolveStrikeCardSelection(player, {
          type: 'charged', faceUp: !!(chosen && chosen.faceUp),
        });
      }
    } else if (!chosen || chosen.kind === 'wild_swing' || !chosen.cardKey) {
      sel = this.engine.resolveStrikeCardSelection(player, { type: 'wildswing' });
    } else {
      const copies = player.hand.filter(c => c.key === chosen.cardKey);
      if (chosen.kind === 'ex' && copies.length >= 2) {
        sel = this.engine.resolveStrikeCardSelection(player, {
          type: 'ex', uid1: copies[0].uid, uid2: copies[1].uid, faceUp: !!chosen.faceUp,
        });
      } else if (copies.length >= 1) {
        sel = this.engine.resolveStrikeCardSelection(player, {
          type: 'hand', uid: copies[0].uid, faceUp: !!chosen.faceUp,
        });
      }
    }
    if (!sel && !this.engine.gameOver) {
      sel = this.engine.resolveStrikeCardSelection(player, { type: 'wildswing' });
    }
    if (!sel) return null;
    if (chosen && chosen.spendSetTimeOption) {
      const offer = this.engine.setTimeOptionFor(player, sel.card, isInitiator);
      if (offer) {
        const fCost = (offer.cost && offer.cost.force) || 0;
        const uids = fCost > 0 ? this.pickForceUidsForTarget(player, fCost, sel.card.uid) : null;
        this.engine.applySetTimeOption(player, opp, sel.card, uids, chosen.setTimeChoiceKey || null);
      }
    }
    if (chosen && chosen.faceUp && !sel.fromWildSwing) {
      sel.faceUp = true;
      this.engine.setFaceUpThisStrike(player, true);
    }
    const freeCrit = !!((isInitiator && this.pendingFreeCritical) || this.engine.hasFreeCriticalBoost(player, sel.card));
    if (freeCrit) {
      if (isInitiator && this.pendingFreeCritical) this.pendingFreeCritical = false;
      sel.criticalPaid = true;
    } else if (chosen && chosen.spendCrit && this.engine.canPayCritical(player)) {
      const spent = this.engine.spendGauge(player, 1);
      player.discard.push(...spent);
      sel.criticalPaid = true;
    } else {
      sel.criticalPaid = false;
    }
    const char = CHARACTERS[player.characterKey];
    if (char && char.hasFuha && (player.fuhaCards || []).length > 0 && !sel.fromWildSwing) {
      if (chosen && Number.isInteger(chosen.fuhaSpent)) {
        const maxSpend = (sel.card && sel.card.allowsExtraFuhaSpend) ? player.fuhaCards.length : 1;
        const spendCount = Math.max(0, Math.min(maxSpend, chosen.fuhaSpent, player.fuhaCards.length));
        if (spendCount > 0) {
          this.engine.spendFuha(player, spendCount);
          sel.fuhaSpent = spendCount;
        } else {
          sel.fuhaSpent = 0;
        }
      } else {
        sel.fuhaSpent = this.aiDecideFuhaSpend(player, opp, sel.card, sel.fromWildSwing, isInitiator);
      }
    }
    if (char && char.hasKunai && (player.kunai || 0) >= 1 && !sel.fromWildSwing && sel.card && !sel.card.alwaysMiss) {
      if (chosen && chosen.kunaiMode) {
        const valid = player.exceeded ? (chosen.kunaiMode === 'both' ? 'both' : 'none') : ((chosen.kunaiMode === 'pow' || chosen.kunaiMode === 'spd') ? chosen.kunaiMode : 'none');
        if (valid !== 'none' && this.engine.spendSetTimeKunai(player)) {
          sel.kunaiMode = valid;
        } else {
          sel.kunaiMode = 'none';
        }
      } else {
        sel.kunaiMode = this.aiDecideKunaiSpend(player, opp, sel.card, sel.fromWildSwing, isInitiator);
      }
    } else {
      sel.kunaiMode = 'none';
    }
    return sel;
  }

  // ----- opening-hand mulligan (human) -----
  toggleMulliganCard(uid) {
    this.sel.chosen = this.sel.chosen || [];
    const idx = this.sel.chosen.indexOf(uid);
    if (idx !== -1) this.sel.chosen.splice(idx, 1); else this.sel.chosen.push(uid);
    render();
  }
  confirmMulligan() {
    const uids = this.sel.chosen || [];
    this.engine.performMulligan(this.human(), uids);
    const aiHand = this.ai();
    if (this._hasModernBridge()) {
      const applyMulliganKeys = (keys) => {
        const used = new Set();
        const aiSetAside = [];
        for (const k of (keys || [])) {
          const match = aiHand.hand.find(c => c.key === k && !used.has(c.uid));
          if (match) { used.add(match.uid); aiSetAside.push(match.uid); }
        }
        this.engine.performMulligan(aiHand, aiSetAside);
        this.mode = 'awaiting_action';
        this.sel = {};
        render();
      };
      if (!this._isAsyncWorker() && typeof ModernWorkerBridge.resolveSync === 'function') {
        const res = ModernWorkerBridge.resolveSync({ type: 'choose_mulligan', infoSet: this.engine.getInformationSet(aiHand.id) });
        applyMulliganKeys(res && res.payload ? res.payload.cardKeys : []);
        return;
      }
      const gen = ++this._cpuRequestGen;
      this.cpuThinking = true;
      this.sel = {};
      render();
      ModernWorkerBridge.chooseMulligan(this.engine.getInformationSet(aiHand.id)).then((res) => {
        if (this._cpuRequestGen !== gen || this.engine.gameOver) return;
        this.cpuThinking = false;
        applyMulliganKeys(res && res.payload ? res.payload.cardKeys : []);
      }).catch((err) => {
        if (this._cpuRequestGen !== gen) return;
        console.error('[ModernWorkerBridge] chooseMulligan failed; using local fallback:', err);
        this.cpuThinking = false;
        const aiSetAside = chooseMulliganSetAside(aiHand.hand, this.rng, this.randomness, aiHand.characterKey, this.human().characterKey);
        this.engine.performMulligan(aiHand, aiSetAside);
        this.mode = 'awaiting_action';
        this.sel = {};
        render();
      });
      return;
    }
    const aiSetAside = chooseMulliganSetAside(aiHand.hand, this.rng, this.randomness, aiHand.characterKey, this.human().characterKey);
    this.engine.performMulligan(aiHand, aiSetAside);
    this.mode = 'awaiting_action';
    this.sel = {};
    render();
  }

  // Used for "name a card" prompts (Block/GG Block's "opponent must discard a
  // copy or reveal") — the pool of card KEYS the opponent could possibly have,
  // which is their own Normals pool (NOT always the base NORMAL_KEYS — Axl uses
  // a totally different set, GG_NORMALS, see cards.js) plus their own Specials/
  // Ultras.
  opponentUniqueKeys(charKey) {
    const char = CHARACTERS[charKey];
    const keys = (char.normals || NORMALS).map(c => c.key);
    for (const c of char.specials) if (!keys.includes(c.key)) keys.push(c.key);
    return keys;
  }

  // ----- fighter info modal -----
  openInfo(who) { this.infoModal = who; render(); }
  closeInfo() { this.infoModal = null; this.deckRefOpen = false; render(); }
  toggleDeckRef() { this.deckRefOpen = !this.deckRefOpen; render(); }

  // Data-driven end-of-turn Revert check (Leo's Exceed: "When you end a turn without Striking, Revert.")
  // Gated strictly on CHARACTERS[key].revertOnNonStrikeTurn so other fighters never revert on non-Strike turns.
  maybeRevertOnNonStrikeEnd(player, isHuman) {
    const char = CHARACTERS[player.characterKey];
    if (char && char.revertOnNonStrikeTurn && player.exceeded && !player.turnState.strikeThisTurn) {
      this.engine.doRevert(player);
      this.log(isHuman
        ? 'You Revert to Innate mode (ended turn without Striking).'
        : 'CPU Reverts to Innate mode (ended turn without Striking).');
    }
  }

  // ----- end-of-turn helpers (human) -----
  finishNonStrikeAction() {
    const player = this.human();
    const char = CHARACTERS[player.characterKey];
    if (char && char.endOfTurnDrawChoice && player.exceeded &&
        !(player.turnState && player.turnState.skipDrawStep) && !player._astralPending) {
      this.engine.checkBoostExpiry(player);
      this.mode = 'dan_eot_draw_choice';
      this.sel = { cardName: char.name };
      render();
      return;
    }
    const maxHand = this.engine.getMaxHandSize(player.characterKey);
    this.engine.checkBoostExpiry(player);
    this.engine.endOfTurnDraw(player); // Astral Heat swap / Hakumen's Gauge add live here
    this.log('You end your turn (draw a card).');
    if (player.hand.length > maxHand && player.hand.some(c => !this.engine.isFatalityCard(c))) {
      this.mode = 'discard_to_seven';
      this.sel = { who: 'human' };
      render();
      return;
    }
    this.maybeRevertOnNonStrikeEnd(player, true);
    this.passOrContinue();
  }
  resolveDanEotDraw(drawBottom) {
    const player = this.human();
    this.engine.endOfTurnDraw(player, { danDrawBottom: !!drawBottom });
    if (this.engine.gameOver) { this.mode = 'game_over'; render(); return; }
    if (player.hand.length > 0 && player.hand.some(c => !this.engine.isFatalityCard(c))) {
      this.mode = 'dan_eot_discard_choice';
      this.sel = {};
      render();
      return;
    }
    this._afterDanEotDiscard();
  }
  resolveDanEotDiscard(uid) {
    const player = this.human();
    if (uid != null) {
      this.engine.discardFromHand(player, Number(uid) || uid);
    }
    this._afterDanEotDiscard();
  }
  _afterDanEotDiscard() {
    const player = this.human();
    const maxHand = this.engine.getMaxHandSize(player.characterKey);
    this.log('You end your turn (draw a card).');
    if (player.hand.length > maxHand && player.hand.some(c => !this.engine.isFatalityCard(c))) {
      this.mode = 'discard_to_seven';
      this.sel = { who: 'human' };
      render();
      return;
    }
    this.maybeRevertOnNonStrikeEnd(player, true);
    this.passOrContinue();
  }

  passOrContinue() {
    const player = this.human();
    // Axl's One Vision burst action: "take 3 actions" — checked BEFORE advantage/
    // alternation, since it means "the SAME player keeps going," overriding
    // whatever would otherwise happen next. Consumed one at a time (not all at
    // once) so each of the 3 actions goes through the normal single-action flow,
    // including its own hand-size check, boost-expiry check, etc. — same as any
    // other turn.
    if (player.extraActionsRemaining > 0) {
      player.extraActionsRemaining -= 1;
      this.engine.checkStartOfTurnExpiry(player);
      this.hintText = null;
      this.trainerReport = null;
      this.mode = 'awaiting_action';
      if (this.autoCoach) this.suggestMove({ background: true, noRender: true });
      render();
      return;
    }
    this.engine.tickEndOfTurnPoison(player);
    if (player.advantage) {
      player.advantage = false;
      if (player.turnState) player.turnState.hadAdvantageThisTurn = true;
      this.engine.checkStartOfTurnExpiry(player);
      this.hintText = null;
      this.trainerReport = null;
      this.mode = 'awaiting_action';
      if (this.autoCoach) this.suggestMove({ background: true, noRender: true });
      render();
    } else {
      this.engine.clearAdvantage();
      this.engine.beginTurn(this.aiId);
      this.engine.checkStartOfTurnExpiry(this.ai());
      this.startTurnFor(this.aiId, () => {
        this.mode = 'awaiting_action';
        render();
        this.scheduleAITurn(500);
      });
    }
  }

  afterStrike(result) {
    if (this.engine.gameOver) { this.mode = 'game_over'; render(); return; }
    // Official Exceed rules: hand-size discard down to 7 (or character max) only
    // happens at the end of a turn in which you did NOT Strike.
    this.continueAfterStrikeDiscard(result.nextActive);
  }

  continueAfterStrikeDiscard(nextActive) {
    const player = this.engine.P(nextActive);
    this.engine.beginTurn(nextActive);
    this.engine.checkStartOfTurnExpiry(player);
    this.startTurnFor(nextActive, () => {
      this.mode = 'awaiting_action';
      if (nextActive === this.humanId && this.autoCoach) {
        this.suggestMove({ background: true, noRender: true });
      }
      render();
      if (nextActive === this.aiId) this.scheduleAITurn(500);
    });
  }

  // Season 5 Overdrive tick (see engine.js's Overdrive section): fires at the top of
  // a player's turn, before they choose an action. Only pauses when the effect is a
  // real choice AND it is the human's turn; every other case resolves inline, so the
  // continuation runs synchronously and the turn flow is unchanged for the other
  // ~20 non-BlazBlue characters.
  startTurnFor(playerId, cont) {
    const player = this.engine.P(playerId);
    const opp = this.engine.P(this.engine.other(playerId));
    const tick = this.engine.beginOverdriveTick(player);
    if (!tick) { cont(); return; }
    if (tick.options && playerId === this.humanId) {
      this.mode = 'overdrive_choice';
      this.sel = { options: tick.options, card: tick.card };
      this.pendingOverdriveDone = cont;
      render();
      return;
    }
    if (tick.options && this._hasModernBridge()) {
      if (!this._isAsyncWorker() && typeof ModernWorkerBridge.resolveSync === 'function') {
        const res = ModernWorkerBridge.resolveSync({ type: 'choose_overdrive', infoSet: this.engine.getInformationSet(player.id), options: tick.options });
        const choiceKey = (res && res.payload && res.payload.key !== undefined) ? res.payload.key : (tick.options[0] && tick.options[0].key);
        this.engine.resolveOverdriveEffect(player, opp, choiceKey, tick.card);
        this.log(`CPU's Overdrive: ${(tick.options.find(o => o.key === choiceKey) || {}).label || choiceKey}.`);
        cont();
        return;
      }
      const gen = ++this._cpuRequestGen;
      this.cpuThinking = true;
      ModernWorkerBridge.chooseOverdrive(this.engine.getInformationSet(player.id), tick.options).then((res) => {
        if (this._cpuRequestGen !== gen || this.engine.gameOver) return;
        this.cpuThinking = false;
        const choiceKey = (res && res.payload && res.payload.key !== undefined) ? res.payload.key : (tick.options[0] && tick.options[0].key);
        this.engine.resolveOverdriveEffect(player, opp, choiceKey, tick.card);
        this.log(`CPU's Overdrive: ${(tick.options.find(o => o.key === choiceKey) || {}).label || choiceKey}.`);
        cont();
      }).catch((err) => {
        if (this._cpuRequestGen !== gen) return;
        console.error('[ModernWorkerBridge] chooseOverdrive failed; using local fallback:', err);
        this.cpuThinking = false;
        const choiceKey = chooseOverdriveOption({ options: tick.options, me: player, oppPublic: publicInfoOf(opp), engine: this.engine, rng: this.rng });
        this.engine.resolveOverdriveEffect(player, opp, choiceKey, tick.card);
        this.log(`CPU's Overdrive: ${(tick.options.find(o => o.key === choiceKey) || {}).label || choiceKey}.`);
        cont();
      });
      return;
    }
    const choiceKey = tick.options
      ? chooseOverdriveOption({ options: tick.options, me: player, oppPublic: publicInfoOf(opp), engine: this.engine, rng: this.rng })
      : null;
    this.engine.resolveOverdriveEffect(player, opp, choiceKey, tick.card);
    if (tick.options) this.log(`CPU's Overdrive: ${(tick.options.find(o => o.key === choiceKey) || {}).label || choiceKey}.`);
    cont();
  }

  resolveOverdriveChoice(choiceKey) {
    const done = this.pendingOverdriveDone;
    this.pendingOverdriveDone = null;
    const card = this.sel && this.sel.card;
    this.engine.resolveOverdriveEffect(this.human(), this.ai(), choiceKey, card);
    this.sel = {};
    if (done) done();
    else { this.mode = 'awaiting_action'; render(); }
  }

  aiDiscardToSeven(cb) {
    const player = this.ai();
    const opp = this.human();
    const dist = this.engine.range(player, opp);
    const maxHand = this.engine.getMaxHandSize(player.characterKey);
    if (player.hand.length > maxHand && this._hasModernBridge()) {
      const applyDiscardKeys = (keys) => {
        const discarded = [];
        for (const k of (keys || [])) {
          if (player.hand.length <= maxHand) break;
          const match = player.hand.find(c => c.key === k);
          if (match) {
            const c = this.engine.discardFromHand(player, match.uid);
            if (c) discarded.push(c);
          }
        }
        while (player.hand.length > maxHand && player.hand.length > 0) {
          const c = this.engine.discardFromHand(player, player.hand[0].uid);
          if (c) discarded.push(c);
          else break;
        }
        if (discarded.length > 0) this.log(`CPU discards down to ${maxHand} cards: ${discarded.map(c => c.name).join(', ')}.`);
        cb && cb();
      };
      if (!this._isAsyncWorker() && typeof ModernWorkerBridge.resolveSync === 'function') {
        const res = ModernWorkerBridge.resolveSync({ type: 'choose_discard_to_max_hand', infoSet: this.engine.getInformationSet(player.id) });
        applyDiscardKeys(res && res.payload ? res.payload.discardKeys : []);
        return;
      }
      const gen = ++this._cpuRequestGen;
      this.cpuThinking = true;
      ModernWorkerBridge.chooseDiscardToMaxHand(this.engine.getInformationSet(player.id)).then((res) => {
        if (this._cpuRequestGen !== gen || this.engine.gameOver) return;
        this.cpuThinking = false;
        const keys = (res && res.payload && Array.isArray(res.payload.discardKeys)) ? res.payload.discardKeys : [];
        const discarded = [];
        for (const k of keys) {
          if (player.hand.length <= maxHand) break;
          const match = player.hand.find(c => c.key === k);
          if (match) {
            const c = this.engine.discardFromHand(player, match.uid);
            if (c) discarded.push(c);
          }
        }
        while (player.hand.length > maxHand && player.hand.length > 0) {
          const c = this.engine.discardFromHand(player, player.hand[0].uid);
          if (c) discarded.push(c);
          else break;
        }
        if (discarded.length > 0) this.log(`CPU discards down to ${maxHand} cards: ${discarded.map(c => c.name).join(', ')}.`);
        cb && cb();
      }).catch((err) => {
        if (this._cpuRequestGen !== gen) return;
        console.error('[ModernWorkerBridge] chooseDiscardToMaxHand failed; using local fallback:', err);
        this.cpuThinking = false;
        const discarded = [];
        while (player.hand.length > maxHand) {
          let worst = player.hand[0];
          let worstCost = Infinity;
          for (const c of player.hand) {
            const cost = typeof computeForceDiscardCost === 'function'
              ? computeForceDiscardCost(c, { player, zone: 'hand', dist, lethalEmergency: player.life <= 8 })
              : ((c.pow || 0) + (c.spd || 0) * 0.25);
            if (cost < worstCost) {
              worstCost = cost;
              worst = c;
            }
          }
          const c = this.engine.discardFromHand(player, worst.uid);
          if (c) discarded.push(c);
          else break;
        }
        if (discarded.length > 0) this.log(`CPU discards down to ${maxHand} cards: ${discarded.map(c => c.name).join(', ')}.`);
        cb && cb();
      });
      return;
    }
    const discarded = [];
    while (player.hand.length > maxHand) {
      let worst = player.hand[0];
      let worstCost = Infinity;
      for (const c of player.hand) {
        const cost = typeof computeForceDiscardCost === 'function'
          ? computeForceDiscardCost(c, { player, zone: 'hand', dist, lethalEmergency: player.life <= 8 })
          : ((c.pow || 0) + (c.spd || 0) * 0.25);
        if (cost < worstCost) {
          worstCost = cost;
          worst = c;
        }
      }
      const c = this.engine.discardFromHand(player, worst.uid);
      if (c) discarded.push(c);
    }
    if (discarded.length > 0) this.log(`CPU discards down to ${maxHand} cards: ${discarded.map(c => c.name).join(', ')}.`);
    cb && cb();
  }

  // ----- human action handlers -----
  actionPrepare() {
    const player = this.human();
    this.engine.startRound();
    this.engine.draw(player, 1);
    this.engine.recordObservation(player, {
      type: 'prepare',
      handAfter: player.hand.length,
      deckAfter: player.deck.length,
    });
    this.log('You Prepare (draw a card).');
    if (typeof EventBus !== 'undefined') {
      EventBus.emit('OnNeutralAction', { playerId: player.id, kind: 'prepare' });
    }
    this.emitActionCallout(player.id, 'prepare', 'PREPARE!', '+1 CARD');
    if (this.engine.usesWhirlwind(player) && !this.engine.gameOver) {
      this.mode = 'wind_draft_choice';
      this.sel = {};
      render();
      return;
    }
    this.finishNonStrikeAction();
  }
  pickWindDraft(choice) {
    const player = this.human(), opp = this.ai();
    this.engine.applyWindDraft(player, opp, choice);
    this.finishNonStrikeAction();
  }

  actionReshuffle() {
    this.engine.startRound();
    this.engine.manualReshuffle(this.human());
    this.finishNonStrikeAction();
    this.emitActionCallout(this.humanId, 'reshuffle', 'RESHUFFLE!', 'DECK REBUILT');
  }

  actionExceed() {
    this.engine.startRound();
    const player = this.human();
    const res = this.engine.doExceed(player, {
      deferHandToGauge: true,
      deferExceedPoisonCloud: true,
      deferExceedAdvance: true,
      deferExceedPull: true,
      deferExceedPushOrPull: true,
      deferExceedMove: true,
      deferExceedRetreat: true,
    });
    const charName = (CHARACTERS[player.characterKey] && CHARACTERS[player.characterKey].name || '').toUpperCase();
    if (res.mayHandToGauge && player.hand.length > 0) {
      this.mode = 'action_gauge_select';
      this.sel = {
        max: 1,
        chosen: [],
        modeKind: 'exceed_hand_to_gauge',
        label: `Exceeded ${CHARACTERS[player.characterKey].name} — optionally add 1 card from hand to Gauge`,
      };
      render();
      this.emitActionCallout(this.humanId, 'exceed', 'EXCEED!', charName);
      return;
    }
    if (res.mayDiscardToFuha > 0 && player.discard.length > 0 && (player.fuhaCards || []).length < 3) {
      const cap = Math.min(res.mayDiscardToFuha, 3 - (player.fuhaCards || []).length);
      const defaultChosen = player.discard.slice(-cap).map(c => c.uid);
      this.mode = 'exceed_discard_fuha_select';
      this.sel = { max: cap, chosen: defaultChosen };
      render();
      this.emitActionCallout(this.humanId, 'exceed', 'EXCEED!', charName);
      return;
    }
    if (res.mayStrike) {
      this.mode = 'char_exceed_strike_choice';
      render();
      this.emitActionCallout(this.humanId, 'exceed', 'EXCEED!', charName);
      return;
    }
    // M. Bison / Balrog's Exceed: "you may take this action immediately" — same shape as
    // mayStrike above, but for the character action instead of a Strike.
    if (res.mayAction) {
      const char = CHARACTERS[player.characterKey];
      const canAct = !(char && char.action && char.action.needsHandToChargeChoice && (player.chargedCard || player.hand.length === 0));
      if (canAct) {
        this.mode = 'char_exceed_action_choice';
        this.sel = { fromExceed: true };
        render();
        this.emitActionCallout(this.humanId, 'exceed', 'EXCEED!', charName);
        return;
      }
    }
    if (this.engine.usesWhirlwind(player) && !this.engine.gameOver) {
      this.mode = 'exceed_whirlwind_choice';
      this.sel = {};
      render();
      this.emitActionCallout(this.humanId, 'exceed', 'EXCEED!', charName);
      return;
    }
    if (res.mayPlaceExceedPoisonCloud && !this.engine.gameOver) {
      const spaces = this.engine.getEmptyPoisonCloudSpaces(player, this.ai(), 1, 3);
      if (spaces.length > 0) {
        this.mode = 'exceed_poison_cloud_choice';
        this.sel = { spaces };
        render();
        this.emitActionCallout(this.humanId, 'exceed', 'EXCEED!', charName);
        return;
      }
    }
    if (res.mayExceedAdvance > 0 && !this.engine.gameOver) {
      const opp = this.ai();
      const maxSt = res.mayExceedAdvance;
      const options = [];
      for (let st = 0; st <= maxSt; st++) {
        const cappedSt = this.engine.cappedSelfMove(player, st, true);
        const endPos = cappedSt === 0 ? player.pos : this.engine.simulateAdvance(player.pos, opp.pos, cappedSt, player).pos;
        const crossed = (player.pos < opp.pos && endPos > opp.pos) || (player.pos > opp.pos && endPos < opp.pos);
        options.push({ steps: st, endPos, crossed });
      }
      this.mode = 'exceed_advance_choice';
      this.sel = { options, max: maxSt, promptText: `${CHARACTERS[player.characterKey].name} Exceed — Advance up to ${maxSt}:` };
      render();
      this.emitActionCallout(this.humanId, 'exceed', 'EXCEED!', charName);
      return;
    }
    if (res.mayExceedPull > 0 && !this.engine.gameOver) {
      const opp = this.ai();
      const maxSt = res.mayExceedPull;
      const curDist = this.engine.range(player, opp);
      const options = [];
      for (let st = 0; st <= maxSt; st++) {
        const actualPull = Math.min(st, Math.max(0, curDist - 1));
        const endRange = Math.max(1, curDist - actualPull);
        options.push({ steps: st, endRange });
      }
      this.mode = 'exceed_pull_choice';
      this.sel = { options, max: maxSt, promptText: `${CHARACTERS[player.characterKey].name} Exceed — Pull up to ${maxSt}:` };
      render();
      this.emitActionCallout(this.humanId, 'exceed', 'EXCEED!', charName);
      return;
    }
    if (res.mayExceedPushOrPull > 0 && !this.engine.gameOver) {
      const opp = this.ai();
      const amt = res.mayExceedPushOrPull;
      const curDist = this.engine.range(player, opp);
      const pushEnd = this.engine.clampPos(opp.pos + (player.pos <= opp.pos ? amt : -amt));
      const pullEnd = this.engine.simulateAdvance(opp.pos, player.pos, amt, opp).pos;
      this.mode = 'exceed_push_pull_choice';
      this.sel = {
        amount: amt,
        pushEnd,
        pullEnd,
        curDist,
        promptText: `${CHARACTERS[player.characterKey].name} Exceed — Push or Pull ${amt}:`,
      };
      render();
      this.emitActionCallout(this.humanId, 'exceed', 'EXCEED!', charName);
      return;
    }
    if (res.mayExceedMove > 0 && !this.engine.gameOver) {
      const opp = this.ai();
      const maxSt = res.mayExceedMove;
      const advEnd = this.engine.simulateAdvance(player.pos, opp.pos, maxSt, player).pos;
      const retEnd = this.engine.clampPos(player.pos + (player.pos <= opp.pos ? -maxSt : maxSt));
      this.mode = 'exceed_move_choice';
      this.sel = {
        max: maxSt,
        advEnd,
        retEnd,
        stayPos: player.pos,
        promptText: `${CHARACTERS[player.characterKey].name} Exceed — Move up to ${maxSt}:`,
      };
      render();
      this.emitActionCallout(this.humanId, 'exceed', 'EXCEED!', charName);
      return;
    }
    if (res.mayExceedRetreat > 0 && !this.engine.gameOver) {
      const opp = this.ai();
      const maxSt = res.mayExceedRetreat;
      const options = [];
      for (let st = 0; st <= maxSt; st++) {
        const endPos = this.engine.clampPos(player.pos + (player.pos <= opp.pos ? -st : st));
        options.push({ steps: st, endPos });
      }
      this.mode = 'exceed_retreat_choice';
      this.sel = {
        options,
        max: maxSt,
        promptText: `${CHARACTERS[player.characterKey].name} Exceed — Retreat up to ${maxSt}:`,
      };
      render();
      this.emitActionCallout(this.humanId, 'exceed', 'EXCEED!', charName);
      return;
    }
    this.finishNonStrikeAction();
    this.emitActionCallout(this.humanId, 'exceed', 'EXCEED!', charName);
  }
  toggleExceedDiscardFuha(uid) {
    if (!this.sel) return;
    const chosen = this.sel.chosen = this.sel.chosen || [];
    const idx = chosen.indexOf(uid);
    if (idx !== -1) { chosen.splice(idx, 1); render(); return; }
    if (chosen.length < (this.sel.max || 2)) chosen.push(uid);
    render();
  }
  confirmExceedDiscardFuha() {
    const player = this.human();
    const uids = (this.sel && this.sel.chosen) || [];
    if (uids.length > 0) {
      this.engine.addDiscardCardsToFuha(player, uids, this.sel.max || 2);
    }
    this.finishNonStrikeAction();
  }
  skipExceedDiscardFuha() {
    this.log('You skip loading Fuha cards from discard.');
    this.finishNonStrikeAction();
  }

  // Data-driven "burst" action — see cards.js's `grantsBurstAction` boost flag
  // (currently just Axl's One Vision) and render.js's actionButtons(), which
  // shows this button whenever ANY of the player's own boostsInPlay has it, not
  // hardcoded to Axl or One Vision by key. `boostUid` identifies WHICH boost
  // grants it, in case a player somehow ever had two such boosts active at once.
  actionBurst(boostUid) {
    this.engine.startRound();
    this.engine.useBurstAction(this.human(), boostUid);
    this.finishNonStrikeAction();
    this.emitActionCallout(this.humanId, 'burst', 'BURST!', 'EXTRA ACTIONS');
  }

  actionDiscardOppBoost(boostUid) {
    if (this.mode !== 'awaiting_action' || this.engine.active !== this.humanId || this.engine.gameOver) return;
    const player = this.human(), opp = this.ai();
    const target = [...opp.boostsInPlay, ...player.boostsInPlay].find(b =>
      b && b.card && b.ownerId !== player.id && b.card.uid === boostUid && b.card.boost && b.card.boost.oppSpendForceToDiscard
    );
    if (!target) { this.mode = 'awaiting_action'; render(); return; }
    const need = target.card.boost.oppSpendForceToDiscard || 2;
    if (!this.engine.canPayForce(player, need)) { this.mode = 'awaiting_action'; render(); return; }
    this.sel = { discardOppBoostUid: boostUid, discardOppBoostName: target.card.name, need, chosen: [] };
    this.mode = 'action_force_select';
    render();
  }

  executeDiscardOppBoost(boostUid, chosenUids) {
    const player = this.human(), opp = this.ai();
    let targetList = null, target = null;
    for (const list of [opp.boostsInPlay, player.boostsInPlay]) {
      const found = list.find(b =>
        b && b.card && b.ownerId !== player.id && b.card.uid === boostUid && b.card.boost && b.card.boost.oppSpendForceToDiscard
      );
      if (found) { targetList = list; target = found; break; }
    }
    if (!target || !targetList) return false;
    const cost = target.card.boost.oppSpendForceToDiscard || 2;
    const uids = (Array.isArray(chosenUids) && this.engine.sumForceValue(player, chosenUids) >= cost)
      ? chosenUids
      : this.engine.pickExactForceCards(player, cost);
    if (!uids) return false;
    this.engine.startRound();
    this.engine.payForceFromHandOrGauge(player, uids, `discarding ${target.card.name}`);
    const idx = targetList.indexOf(target);
    if (idx !== -1) {
      targetList.splice(idx, 1);
      const owner = (target.ownerId && this.engine.P(target.ownerId)) || opp;
      owner.discard.push(target.card);
      this.engine.logMsg(`${player.name} spends ${cost} Force to discard ${target.card.name}.`, 'boost', player.id);
    }
    this.finishNonStrikeAction();
    this.emitActionCallout(this.humanId, 'boost', 'DISCARD BOOST', target.card.name.toUpperCase());
    return true;
  }

  // ----- character action (fully data-driven — see CHARACTERS[key].action in cards.js) -----
  actionSpecial() {
    const player = this.human();
    const char = CHARACTERS[player.characterKey];
    if (!char.action || (char.action.normalOnly && player.exceeded)) { this.finishNonStrikeAction(); return; }
    if (char.action.needsHandToChargeChoice) {
      if (player.chargedCard || player.hand.length === 0) { this.mode = 'awaiting_action'; render(); return; }
      this.chargeSelectFromExceed = (this.mode === 'char_exceed_action_choice');
      this.mode = 'action_charge_select';
      this.sel = {};
      render();
      return;
    }
    if (char.action.needsHandToFuhaChoice) {
      if ((player.fuhaCards || []).length >= 3 || player.hand.length === 0) { this.mode = 'awaiting_action'; render(); return; }
      this.mode = 'action_fuha_select';
      this.sel = {};
      render();
      return;
    }
    if (char.action.needsDirection) {
      this.mode = 'special_move1';
      render();
      return;
    }
    if (char.action.needsAdvanceSteps) {
      const opp = this.ai();
      const options = char.action.needsAdvanceSteps.map((st) => {
        const sim = this.engine.simulateAdvance(player.pos, opp.pos, st, player);
        const crossed = (player.pos < opp.pos && sim.pos > opp.pos) || (player.pos > opp.pos && sim.pos < opp.pos);
        return { steps: st, endPos: sim.pos, crossed };
      });
      const actTitle = typeof char.action.label === 'function' ? char.action.label(player) : char.action.label;
      this.mode = 'action_steps_choice';
      this.sel = { options, title: actTitle || 'Choose Advance distance' };
      render();
      return;
    }
    if (char.action.needsAdjacentSpace) {
      const opp = this.ai();
      const spaces = this.engine.getAdjacentEmptySpaces(player, opp);
      if (spaces.length === 0) { this.mode = 'awaiting_action'; render(); return; }
      if (spaces.length === 1) {
        this.runCharacterAction(spaces[0]);
        return;
      }
      const actTitle = typeof char.action.label === 'function' ? char.action.label(player) : char.action.label;
      this.mode = 'action_adjacent_space_choice';
      this.sel = { spaces, title: actTitle || 'Place adjacent to opponent' };
      render();
      return;
    }
    if (char.action.needsGalsiaAction) {
      const opp = this.ai();
      const maxR = player.exceeded ? 4 : 3;
      const spaces = this.engine.getValidGalsiaSpaces(player, opp, 1, maxR);
      const canUpgrade = Array.isArray(player.galsias) && player.galsias.some(g => !g.buffed);
      if (spaces.length === 0 && !canUpgrade) { this.mode = 'awaiting_action'; render(); return; }
      const actTitle = typeof char.action.label === 'function' ? char.action.label(player) : char.action.label;
      this.mode = 'action_galsia_choice';
      this.sel = { spaces, canUpgrade, isExceeded: !!player.exceeded, title: actTitle || 'Galsia Action' };
      render();
      return;
    }
    if (char.action.needsHandToGaugeChoice) {
      const max = char.action.maxHandToGauge(player);
      const fromExceed = this.mode === 'char_exceed_action_choice' || !!(this.sel && this.sel.fromExceed);
      this.mode = 'action_gauge_select';
      this.sel = { max, chosen: [], actionGaugeFromExceed: fromExceed };
      render();
      return;
    }
    // Bang's Innate action: "Look at the top N cards of your deck, draw 1, and
    // discard the other." Reuses the existing deck-look panel in its draw variant
    // (see render.js's decklook_choice and engine.resolveDeckLookChoice's 'draw' mode).
    if (char.action.needsDeckLook) {
      this.engine.startRound();
      const peeked = this.engine.peekTopN(player, char.action.needsDeckLook);
      if (peeked.length === 0) { this.finishNonStrikeAction(); return; }
      if (peeked.length === 1) {
        this.engine.resolveDeckLookChoice(player, this.ai(), peeked, peeked[0].uid, 'draw');
        this.finishNonStrikeAction();
        return;
      }
      const actTitle = typeof char.action.label === 'function' ? char.action.label(player) : char.action.label;
      this.mode = 'decklook_choice';
      this.sel = { peeked, drawMode: true, title: actTitle || 'Look at the top cards of your deck', fromCharacterAction: true };
      render();
      return;
    }
    this.runCharacterAction(null);
  }
  cancelChargeSelect() {
    this.mode = this.chargeSelectFromExceed ? 'char_exceed_action_choice' : 'awaiting_action';
    this.chargeSelectFromExceed = false;
    render();
  }
  pickChargeCard(uid) {
    const player = this.human();
    this.chargeSelectFromExceed = false;
    if (player.chargedCard) { this.mode = 'awaiting_action'; render(); return; }
    this.engine.startRound();
    const card = this.engine.setCardAsCharge(player, uid);
    if (!card) { this.engine.cancelRound(); this.mode = 'awaiting_action'; render(); return; }
    this.finishNonStrikeAction();
    this.emitActionCallout(player.id, 'special', 'CHARGE PUNCH!', '1 CHARGED');
  }
  pickFuhaCard(uid) {
    const player = this.human();
    if ((player.fuhaCards || []).length >= 3) { this.mode = 'awaiting_action'; render(); return; }
    this.engine.startRound();
    const card = this.engine.addCardFromHandToFuha(player, uid);
    if (!card) { this.engine.cancelRound(); this.mode = 'awaiting_action'; render(); return; }
    this.finishNonStrikeAction();
    this.emitActionCallout(player.id, 'special', 'STORE FUHA!', `FUHA ${player.fuhaCards.length}/3`);
  }
  toggleActionGaugeCard(uid) {
    const idx = this.sel.chosen.indexOf(uid);
    if (idx !== -1) { this.sel.chosen.splice(idx, 1); render(); return; }
    if (this.sel.chosen.length < this.sel.max) this.sel.chosen.push(uid);
    render();
  }
  confirmActionGaugeSelect() {
    const player = this.human();
    const uids = this.sel.chosen || [];
    const modeKind = this.sel && this.sel.modeKind;
    const fromExceed = !!(this.sel && this.sel.actionGaugeFromExceed);
    if (modeKind === 'exceed_hand_to_gauge') {
      if (uids.length > 0) {
        const idx = player.hand.findIndex(c => c.uid === uids[0]);
        if (idx !== -1) {
          const [card] = player.hand.splice(idx, 1);
          this.engine.consumeKnownHandKey(player, card.key);
          player.gauge.push(card);
          this.log(`You add ${card.name} to Gauge (Exceeded ${CHARACTERS[player.characterKey].name}).`, 'gauge', player.id);
        }
      }
      this.finishNonStrikeAction();
      return;
    }
    if (modeKind === 'boost_hand_to_gauge') {
      const chosenUid = uids.length > 0 ? uids[0] : null;
      this.doBoost(this.sel.cardUid, this.sel.boostForceUids || [], null, null, null, null, this.sel.moveDirection || null, null, null, chosenUid);
      return;
    }
    if (uids.length === 0) {
      if (fromExceed) { this.finishNonStrikeAction(); return; }
      this.mode = 'awaiting_action';
      render();
      return;
    }
    this.engine.startRound();
    const moved = [];
    for (const uid of uids) {
      const idx = player.hand.findIndex(c => c.uid === uid);
      if (idx === -1) continue;
      const [card] = player.hand.splice(idx, 1);
      this.engine.consumeKnownHandKey(player, card.key);
      player.gauge.push(card);
      moved.push(card);
    }
    this.log(`You use your Innate/Exceed action: add ${moved.map(c => c.name).join(', ')} to Gauge, draw ${moved.length}.`);
    this.engine.draw(player, moved.length);
    this.finishNonStrikeAction();
    this.emitActionCallout(player.id, 'special', 'CHARACTER ACTION!', `+${moved.length} GAUGE · +${moved.length} CARD`);
  }
  cancelActionGaugeSelect() {
    if (this.sel && this.sel.actionGaugeFromExceed) {
      this.mode = 'char_exceed_action_choice';
      this.sel = { fromExceed: true };
      render();
      return;
    }
    this.mode = 'awaiting_action';
    render();
  }
  skipActionGaugeSelect() {
    const modeKind = this.sel && this.sel.modeKind;
    if (modeKind === 'exceed_hand_to_gauge') {
      this.log('You skip adding a card to Gauge.');
      this.finishNonStrikeAction();
      return;
    }
    if (modeKind === 'boost_hand_to_gauge') {
      this.doBoost(this.sel.cardUid, this.sel.boostForceUids || [], null, null, null, null, null, null, null, null);
      return;
    }
    this.mode = 'awaiting_action';
    render();
  }

  resolveSpecialMove1(direction) {
    this.runCharacterAction(direction);
  }
  resolveActionSteps(steps) {
    this.runCharacterAction(Number(steps));
  }
  pickActionAdjacentSpace(sp) {
    this.runCharacterAction(Number(sp));
  }

  // Some character actions (Baiken, I-No, Jack-O) cost Force to activate (see
  // `CHARACTERS[key].actionForceCost`, paid from hand or Gauge same as Boost/Move) —
  // pause for a picker before actually resolving the action, mirroring
  // pickBoostCard/confirmMove's force-select pattern.
  runCharacterAction(direction) {
    const player = this.human();
    const need = this.engine.actionForceCostFor(player);
    if (need > 0) {
      this.sel = { direction, need, chosen: [] };
      this.mode = 'action_force_select';
      render();
      return;
    }
    this.executeCharacterAction(direction);
  }
  toggleActionForceCard(uid) {
    const player = this.human();
    const idx = this.sel.chosen.indexOf(uid);
    if (idx !== -1) { this.sel.chosen.splice(idx, 1); render(); return; }
    const card = this.engine.findCardInHandOrGauge(player, uid);
    if (!card || this.engine.isFatalityCard(card)) return;
    const val = this.engine.forceValueOfCard(card);
    if (val <= 0) return;
    const current = this.engine.sumForceValue(player, this.sel.chosen);
    if (current < this.sel.need) this.sel.chosen.push(uid);
    render();
  }
  confirmActionForce() {
    const player = this.human();
    const chosen = this.sel.chosen || [];
    if (this.engine.sumForceValue(player, chosen) < this.sel.need) return;
    if (this.sel.discardOppBoostUid) {
      this.executeDiscardOppBoost(this.sel.discardOppBoostUid, chosen);
      return;
    }
    this.engine.startRound();
    this.engine.payForceFromHandOrGauge(player, chosen, 'your character action');
    this.executeCharacterAction(this.sel.direction, true);
  }
  executeCharacterAction(direction, roundAlreadyStarted) {
    const player = this.human(), opp = this.ai();
    const char = CHARACTERS[player.characterKey];
    if (!roundAlreadyStarted) this.engine.startRound();
    const res = char.action.resolve(this.engine, player, opp, direction) || {};
    const actionLbl = (typeof charActionLabel === 'function' ? charActionLabel(player) : 'Character Action').replace(/\.$/, '').toUpperCase();
    const dirLabels = char.action && char.action.directionLabels;
    const dirLabel = typeof direction === 'number'
      ? ((char.action && (char.action.needsAdjacentSpace || char.action.needsGalsiaAction)) ? `Space ${direction + 1}` : `Advance ${direction}`)
      : (direction === 'upgrade' && char.action && char.action.needsGalsiaAction
        ? 'Upgrade + Draw 1'
        : (direction ? ((dirLabels && dirLabels[direction]) || String(direction)) : ''));
    this.log(`You use ${player.exceeded ? 'Exceeded' : 'Innate'} action: ${charActionLabel(player)}${dirLabel ? ` (${dirLabel})` : ''}`);
    if (res.mayStrike) {
      this.mode = 'char_exceed_strike_choice';
      render();
      this.emitActionCallout(player.id, 'special', actionLbl, dirLabel ? dirLabel.toUpperCase() : 'CHARACTER ACTION');
      return;
    }
    if (res.triggersStrike) {
      player.turnState.actionStrikeThisTurn = true; // Mark that this Strike came from a character action
      this.startStrike();
      this.emitActionCallout(player.id, 'special', actionLbl, 'TRIGGERS STRIKE');
      return;
    }
    this.finishNonStrikeAction();
    this.emitActionCallout(player.id, 'special', actionLbl, dirLabel ? dirLabel.toUpperCase() : 'CHARACTER ACTION');
  }

  // ----- Move action -----
  startMove() { this.selectedActionCardUid = null; this.mode = 'move_setup'; this.sel = { dir: null, spaces: 0 }; render(); }
  setMoveDir(dir) {
    const player = this.human(), opp = this.ai();
    const maxSpaces = this.engine.maxUsefulSpaces(player, opp, dir);
    this.sel = { dir, spaces: Math.min(1, maxSpaces), maxSpaces };
    render();
  }
  adjustMoveSpaces(delta) {
    const player = this.human(), opp = this.ai();
    let s = this.sel.spaces + delta;
    s = Math.max(1, Math.min(this.sel.maxSpaces, s));
    const forceNeeded = this.forceForMove(player, opp, this.sel.dir, s);
    if (forceNeeded > player.hand.length + player.gauge.length) return;
    this.sel.spaces = s;
    render();
  }
  forceForMove(player, opp, dir, spaces) {
    return this.engine.paidMoveCostWithTailwind(player, opp, dir, spaces).force;
  }
  // Confirming direction+spaces moves into a force-payment picker (cards can come from
  // hand OR gauge, player's choice) rather than auto-discarding the first N hand cards.
  confirmMove() {
    const player = this.human(), opp = this.ai();
    const force = this.forceForMove(player, opp, this.sel.dir, this.sel.spaces);
    this.sel = { ...this.sel, force, chosen: [] };
    if (force > 0) { this.mode = 'move_force_select'; render(); return; }
    this.executeMove();
  }
  toggleMoveForceCard(uid) {
    const player = this.human();
    const idx = this.sel.chosen.indexOf(uid);
    if (idx !== -1) { this.sel.chosen.splice(idx, 1); render(); return; }
    const card = this.engine.findCardInHandOrGauge(player, uid);
    if (!card || this.engine.isFatalityCard(card)) return;
    const val = this.engine.forceValueOfCard(card);
    if (val <= 0) return;
    const current = this.engine.sumForceValue(player, this.sel.chosen);
    if (current < this.sel.force) this.sel.chosen.push(uid);
    render();
  }
  confirmMoveForce() { this.executeMove(); }
  executeMove() {
    const player = this.human(), opp = this.ai();
    const chosen = this.sel.chosen || [];
    if (this.engine.sumForceValue(player, chosen) < this.sel.force) { this.mode = 'awaiting_action'; render(); return; }
    const moveDir = this.sel.dir;
    const moveSpaces = this.sel.spaces;
    const moveForce = this.sel.force;
    this.engine.startRound();
    this.engine.payForceFromHandOrGauge(player, chosen, 'your Move');
    if (moveDir === 'advance') this.engine.advanceSelfPaid(player, opp, moveSpaces);
    else this.engine.retreatSelfPaid(player, opp, moveSpaces);
    this.log(`You ${moveDir} ${this.engine.spaceWord(moveSpaces)}, spending ${moveForce} Force.`, 'move', this.humanId, { amount: moveSpaces });
    const char = CHARACTERS[player.characterKey];
    if (moveDir === 'advance' && player._lastPaidMoveCrossed && !this.engine.gameOver && char && char.mayStrikeOnMovePassThrough && char.mayStrikeOnMovePassThrough(player)) {
      this.maybeAskMayStrike(false, () => this.finishNonStrikeAction());
      this.emitActionCallout(player.id, 'move', `ADVANCE ×${moveSpaces}`, 'PASS-THROUGH');
      return;
    }
    this.finishNonStrikeAction();
    this.emitActionCallout(player.id, 'move', `${moveDir === 'advance' ? 'ADVANCE' : 'RETREAT'} ×${moveSpaces}`, `${moveForce} FORCE`);
  }

  // ----- Change Cards -----
  // The pool is hand + Gauge, not hand alone: Change Cards pays Force, and Gauge is a
  // legal Force source (rulebook, "Force Generation"). `n` counts CARDS to spend; how
  // many are DRAWN is their Force value, which is not the same number once an Ultra
  // (worth 2) or Guile's Innate is involved — render.js shows the projected draw.
  changeCardsPoolSize() {
    const p = this.human();
    return p.hand.filter(c => !this.engine.isFatalityCard(c)).length + p.gauge.filter(c => !this.engine.isFatalityCard(c)).length;
  }
  startChangeCards() { this.selectedActionCardUid = null; this.mode = 'changecards_setup'; this.sel = { n: Math.min(1, this.changeCardsPoolSize()) }; render(); }
  adjustChangeCards(delta) {
    this.sel.n = Math.max(1, Math.min(this.changeCardsPoolSize(), this.sel.n + delta));
    render();
  }
  // Confirming the count moves into a picker (mirrors Move/Boost's force-select
  // pattern) rather than auto-discarding whichever n cards happen to be first in
  // hand-array order.
  confirmChangeCards() {
    this.sel = { n: this.sel.n, chosen: [] };
    this.mode = 'changecards_select';
    render();
  }
  toggleChangeCard(uid) {
    const player = this.human();
    const idx = this.sel.chosen.indexOf(uid);
    if (idx !== -1) { this.sel.chosen.splice(idx, 1); render(); return; }
    const card = this.engine.findCardInHandOrGauge(player, uid);
    if (!card || this.engine.isFatalityCard(card)) return;
    if (this.sel.chosen.length < this.sel.n) this.sel.chosen.push(uid);
    render();
  }
  confirmChangeCardsSelect() {
    const player = this.human();
    const n = this.sel.n;
    const uids = this.sel.chosen || [];
    if (uids.length !== n) return;
    this.engine.startRound();
    // Single shared implementation in the engine (see performChangeCards) — this used
    // to be duplicated here and in the AI branch, which is how the two drifted from
    // the rulebook in the same way twice.
    const res = this.engine.performChangeCards(player, uids);
    this.log(`You Change Cards: spend ${res.forceValue} Force (${res.spent.map(c => c.name).join(', ')}), draw ${res.drawn}.`);
    // Guile's Exceed: "If you spent Gauge this way, you may then Strike (after drawing
    // cards)." Offered as a real choice through the existing may_strike_choice mode
    // rather than auto-Striking, since Striking ends the turn and can be wrong.
    const char = CHARACTERS[player.characterKey];
    if (res.spentFromGauge > 0 && char && char.mayStrikeAfterChangeCards && char.mayStrikeAfterChangeCards(player)) {
      this.sel = {};
      this.mode = 'may_strike_choice';
      render();
      this.emitActionCallout(player.id, 'changecards', `CHANGE CARDS ×${res.drawn}`, `${res.forceValue} FORCE`);
      return;
    }
    this.finishNonStrikeAction();
    this.emitActionCallout(player.id, 'changecards', `CHANGE CARDS ×${res.drawn}`, `${res.forceValue} FORCE`);
  }

  // ----- Critical (see engine.canPayCritical / cards.js's header comment for the
  // full rule) — human-facing prompt. `hideCardName` is used for Wild Swing: the
  // player is committing to pay (or not) on an unrevealed top-of-deck card, exactly
  // as blind as the real rule requires, so the prompt must not name it.
  maybeAskCritical(player, card, hideCardName, onDone) {
    // Vega's Bloody High Claw boost ("your attacks are Critical", always-on
    // free) and C. Viper's Exceeded Innate rider ("If you [Strike after a
    // Continuous Boost], your attack is Critical", one-shot, set via
    // this.pendingFreeCritical right before the triggering startStrike()
    // call) both bypass the normal pay-1-Gauge prompt entirely.
    if (this.pendingFreeCritical || this.engine.hasFreeCriticalBoost(player, card)) {
      this.pendingFreeCritical = false;
      onDone(true);
      return;
    }
    if (!this.engine.canPayCritical(player)) { onDone(false); return; }
    // Skip prompting when the fighter has zero Critical effects anywhere in their kit or character card.
    const critChar = CHARACTERS[player.characterKey];
    const hasAnyCrit = !!(critChar && (
      critChar.wildSwingCriticalStatMods ||
      critChar.extraCriticalStatsIfOpponentAtRange1 ||
      critChar.grantsMutualCriticalPow ||
      (critChar.specials || []).some(c => c && c.critical && Object.keys(c.critical).length > 0)
    ));
    if (!hasAnyCrit) { onDone(false); return; }
    // Beginner mode: decline silently until the player has been through a real
    // exchange (see criticalPromptUnlocked). Declining is the no-op answer — not
    // paying is what "Critical" costs nothing and does nothing — so skipping the
    // prompt cannot change the game state, only how many questions turn 1 asks.
    if (!this.criticalPromptUnlocked()) { onDone(false); return; }
    this.mode = 'critical_choice';
    this.sel = { card, hideCardName: !!hideCardName };
    this.pendingCriticalDone = onDone;
    render();
  }
  resolveCriticalChoice(pay) {
    const done = this.pendingCriticalDone;
    this.pendingCriticalDone = null;
    if (pay) {
      const player = this.human();
      const spent = this.engine.spendGauge(player, 1);
      player.discard.push(...spent);
      const named = (this.sel && this.sel.card && !this.sel.hideCardName) ? ` on ${this.sel.card.name}` : '';
      this.log(`You pay 1 Gauge for Critical${named}.`);
    }
    if (done) done(!!pay);
  }

  // ----- Juri Han's Fuha spend prompt (set-time) -----
  maybeAskFuhaSpend(player, card, hideCardName, onDone) {
    const char = CHARACTERS[player.characterKey];
    const stored = (player.fuhaCards || []).length;
    if (!char || !char.hasFuha || stored <= 0 || hideCardName) {
      onDone(0);
      return;
    }
    const maxSpend = (card && card.allowsExtraFuhaSpend) ? stored : 1;
    this.mode = 'fuha_spend_choice';
    this.sel = { card, maxSpend, stored, exceeded: !!player.exceeded };
    this.pendingFuhaDone = onDone;
    render();
  }
  resolveFuhaSpendChoice(count) {
    const done = this.pendingFuhaDone;
    this.pendingFuhaDone = null;
    const player = this.human();
    const maxSpend = (this.sel && this.sel.maxSpend) || 1;
    const spendCount = Math.max(0, Math.min(maxSpend, Number(count) || 0, (player.fuhaCards || []).length));
    if (spendCount > 0) {
      this.engine.spendFuha(player, spendCount);
    }
    if (done) done(spendCount);
  }

  // ----- Ibuki's Kunai Stockpile / Mastery prompt (set-time) -----
  maybeAskKunaiSpend(player, card, hideCardName, onDone) {
    if (!this.engine.canSpendKunai(player) || hideCardName || (card && card.alwaysMiss)) {
      onDone('none');
      return;
    }
    this.mode = 'kunai_spend_choice';
    this.sel = { card, kunai: player.kunai || 0, maxKunai: this.engine.maxKunai(player), exceeded: !!player.exceeded };
    this.pendingKunaiDone = onDone;
    render();
  }
  resolveKunaiSpendChoice(mode) {
    const done = this.pendingKunaiDone;
    this.pendingKunaiDone = null;
    const player = this.human();
    const valid = player.exceeded ? (mode === 'both' ? 'both' : 'none') : ((mode === 'pow' || mode === 'spd') ? mode : 'none');
    if (valid !== 'none' && this.engine.spendSetTimeKunai(player)) {
      if (done) done(valid);
      return;
    }
    if (done) done('none');
  }

  // ----- Boost action (handles Block/Focus naming) -----
  startBoost() { this.selectedActionCardUid = null; this.mode = 'boost_select'; this.sel = {}; render(); }
  pickBoostCard(uid) {
    const player = this.human();
    const card = player.hand.find(c => c.uid === uid);
    if (!card || !card.boost || this.engine.isFatalityCard(card)) { this.mode = 'awaiting_action'; render(); return; }
    const need = this.engine.cardBoostForce(card);
    this.sel = { cardUid: uid, need, chosen: [] };
    if (need > 0) { this.mode = 'boost_force_select'; render(); return; }
    this.afterBoostForcePaid();
  }
  toggleForceCard(uid) {
    const player = this.human();
    const idx = this.sel.chosen.indexOf(uid);
    if (idx !== -1) { this.sel.chosen.splice(idx, 1); render(); return; }
    const card = this.engine.findCardInHandOrGauge(player, uid);
    if (!card || this.engine.isFatalityCard(card)) return;
    const val = this.engine.forceValueOfCard(card);
    if (val <= 0) return;
    const current = this.engine.sumForceValue(player, this.sel.chosen);
    if (current < this.sel.need) this.sel.chosen.push(uid);
    render();
  }
  confirmBoostForce() { this.afterBoostForcePaid(); }

  afterBoostForcePaid() {
    const player = this.human();
    const card = player.hand.find(c => c.uid === this.sel.cardUid);
    const choiceKind = card.boost.choice && card.boost.choice.kind;
    if (choiceKind === 'card_name') {
      const pool = this.opponentUniqueKeys(this.ai().characterKey);
      this.mode = 'name_choice';
      this.sel = { ...this.sel, namePool: pool, promptText: `Name a card (Block): if ${this.ai().name} has it, it's discarded.` };
      return render();
    }
    if (choiceKind === 'normal_name') {
      // Named card must come from the DEFENDER's (the opponent, who'll be forced
      // to Strike with it) own Normals pool — not always the base NORMAL_KEYS;
      // see the opponentUniqueKeys comment above for why (Axl's is a completely
      // different set, GG_NORMALS).
      const pool = (CHARACTERS[this.ai().characterKey].normals || NORMALS).map(c => c.key);
      this.mode = 'name_choice';
      this.sel = { ...this.sel, namePool: pool, promptText: 'Name a Normal (Focus Reading): your opponent must defend with it, or reveal their hand.' };
      return render();
    }
    if (choiceKind === 'range_name') {
      this._namedRange = 1;
      this.mode = 'name_range_choice';
      this.sel = { ...this.sel, promptText: 'Name a Range (Flying Power Bomb): opponent must discard a card that includes it, or reveal their hand.' };
      return render();
    }
    if (choiceKind === 'boost_target') {
      const includeSelf = !!(card.boost.discardsAnyContinuousBoost || (card.boost.choice && card.boost.choice.includeSelf));
      const targets = [
        ...this.ai().boostsInPlay.map(b => ({ uid: b.card.uid, name: b.card.name, owner: 'opponent' })),
        ...(includeSelf ? player.boostsInPlay.map(b => ({ uid: b.card.uid, name: `${b.card.name} (Yours)`, owner: 'self' })) : []),
      ];
      if (targets.length > 1) {
        this.mode = 'boost_target_choice';
        this.sel = { ...this.sel, includeSelf, boostTargets: targets };
        return render();
      }
    }
    // GG Cross's boost: "Push or Pull 2..." — a genuine direction choice (unlike
    // most Push/Pull-2 effects elsewhere in this codebase, which are Hit-time and
    // already yield-based; this is a Boost-time choice, resolved up front via
    // `extra` the same way namedCardKey/namedRange/targetBoostUid above are).
    if (choiceKind === 'push_pull') {
      const amt = (card.boost.choice && card.boost.choice.amount) || 2;
      const pullAmt = (card.boost.choice && card.boost.choice.pullAmount) || amt;
      this.mode = 'push_pull_choice';
      this.sel = { ...this.sel, pushAmount: amt, pullAmount: pullAmt, promptText: `Push ${amt} or Pull ${pullAmt} (${card.name})?` };
      return render();
    }
    if (choiceKind === 'optional_opp_move') {
      const dir = (card.boost.choice && card.boost.choice.direction) || 'push';
      const amt = (card.boost.choice && card.boost.choice.amount) || 1;
      const label = dir === 'pull' ? 'Pull' : 'Push';
      this.mode = 'push_pull_choice';
      this.sel = { ...this.sel, optional: true, direction: dir, pushAmount: amt, pullAmount: amt, promptText: `${label} ${amt} (${card.name})?` };
      return render();
    }
    // Zato-1's Invite Hell boost: "Place Eddie in any space." — same up-front-choice
    // shape again, answered with a board space instead of a direction.
    if (choiceKind === 'eddie_space') {
      this.mode = 'eddie_space_choice';
      this.sel = { ...this.sel, spaces: this.engine.eddiePlacementSpaces(player, card, true), promptText: `Place Eddie (${card.name}).` };
      return render();
    }
    if (choiceKind === 'whirlwind_scouter') {
      this.mode = 'whirlwind_scouter_choice';
      this.sel = { ...this.sel, promptText: `Scouter Scan (${card.name}).` };
      return render();
    }
    if (choiceKind === 'poison_clouds') {
      const ch = card.boost.choice || {};
      const minR = ch.minRange != null ? ch.minRange : 2;
      const maxR = ch.maxRange != null ? ch.maxRange : 4;
      const maxC = ch.maxCount != null ? ch.maxCount : 2;
      const opp = this.ai();
      const valid = this.engine.getEmptyPoisonCloudSpaces(player, opp, minR, maxR);
      if (valid.length === 0) {
        return this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, null, undefined, { poisonCloudSpaces: [] });
      }
      this.mode = 'poison_clouds_choice';
      this.sel = {
        ...this.sel,
        spaces: valid,
        chosenSpaces: this.engine.chooseDefaultPoisonCloudSpaces(player, opp, valid, maxC),
        maxCount: maxC,
        promptText: `${card.boost.name || card.name} — Place up to ${maxC} Poison Clouds (Range ${minR}~${maxR})`,
      };
      return render();
    }
    if (choiceKind === 'galsia_space') {
      const ch = card.boost.choice || {};
      const minR = ch.minRange != null ? ch.minRange : 1;
      const maxR = ch.maxRange != null ? ch.maxRange : 3;
      const opp = this.ai();
      const valid = this.engine.getValidGalsiaSpaces(player, opp, minR, maxR);
      if (valid.length === 0) {
        return this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, null, undefined, { galsiaSpace: null });
      }
      this.mode = 'galsia_space_choice';
      this.sel = {
        ...this.sel,
        spaces: valid,
        promptText: `${card.name} — Place 1 Galsia (Range ${minR}~${maxR}), then Strike`,
      };
      return render();
    }
    // Directional boost choice ("Advance or Retreat N" / "Move N") — read exact
    // distance from `choice.amount` so Anchor Swing (2) and Metsu Shoryuken (2)
    // display the true distance and allow backing out before committing.
    if (choiceKind === 'direction') {
      const amt = (card.boost.choice && card.boost.choice.amount) || 1;
      this.mode = 'move_direction_choice';
      this.sel = { ...this.sel, amount: amt, canCancel: true, promptText: `Advance or Retreat ${amt} (${card.name})?` };
      return render();
    }
    if (choiceKind === 'life_for_draw') {
      const maxCfg = (card.boost.choice && card.boost.choice.max) || 5;
      const maxSpend = Math.min(maxCfg, Math.max(0, player.life - 1));
      if (maxSpend <= 0) {
        return this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, null, undefined, { lifeSpendForDraw: 0 });
      }
      this.mode = 'life_for_draw_choice';
      this.sel = { ...this.sel, maxSpend, canCancel: true, promptText: `${card.name} — Spend up to ${maxSpend} life to draw that many cards` };
      return render();
    }
    if (choiceKind === 'gauge_or_move') {
      const amt = (card.boost.choice && card.boost.choice.amount) || 1;
      this.mode = 'gauge_or_move_choice';
      this.sel = { ...this.sel, amount: amt, canCancel: true, promptText: `${card.name} — Add to Gauge or Move ${amt}?` };
      return render();
    }
    // Optional hand-to-Gauge choice (Giovanna's Sol Poente boost: "Now: You may
    // add a card from hand to your Gauge.") — lets the player choose which card
    // to tuck into Gauge or Skip, instead of silently consuming hand[0].
    if (choiceKind === 'optional_hand_to_gauge') {
      const boostForceUids = this.sel.chosen || [];
      const excludeUids = [this.sel.cardUid, ...boostForceUids];
      const candidates = player.hand.filter(c => !excludeUids.includes(c.uid));
      if (candidates.length > 0) {
        this.mode = 'action_gauge_select';
        this.sel = {
          ...this.sel,
          boostForceUids,
          excludeUids,
          max: 1,
          chosen: [],
          modeKind: 'boost_hand_to_gauge',
          label: `${card.name} — optionally add 1 card from hand to Gauge`,
        };
        return render();
      }
      return this.doBoost(this.sel.cardUid, boostForceUids, null, null, null, null, null, null, null, null);
    }
    // Winter Mantis's boost: "Spend up to 2 Force. For each spent, Push 1 and
    // draw 2." — a SEPARATE, optional force picker from the normal boost-cost
    // one above (which already ran, and for this card is always 0 — see
    // GG_NORMALS/AXL's header comments on the GGST set's {0}-cost boosts). Only
    // actually prompts if the player has any spendable Force at all; 0 available
    // just skips straight through with nothing spent, same "don't prompt for a
    // degenerate choice" precedent as boost_target above.
    if (card.boost.optionalForceSpend) {
      const maxAllowed = card.boost.optionalForceSpend.max;
      const minRequired = card.boost.optionalForceSpend.min != null ? card.boost.optionalForceSpend.min : 1;
      const pool = [...player.hand, ...player.gauge].filter(c => c.uid !== this.sel.cardUid);
      const capacity = pool.reduce((s, c) => s + this.engine.forceValueOfCard(c), 0);
      if (capacity >= Math.max(1, minRequired)) {
        this.mode = 'boost_bonus_force_select';
        this.sel = { ...this.sel, bonusMax: Math.min(maxAllowed, capacity), bonusMin: minRequired, bonusChosen: [] };
        return render();
      }
    }
    // Sickle Storm's boost: "Look at the top 3 cards of your deck..." — a whole
    // separate flow (see startDeckLookChoice) rather than the `extra`-param
    // pattern the others above use, since it needs to peek cards from the deck
    // BEFORE presenting any choice at all, and its resolution can lead to either
    // a Boost OR a Strike rather than always finishing the same way.
    if (choiceKind === 'deck_look') {
      return this.startDeckLookChoice(card.boost.peekCount || 3);
    }
    if (choiceKind === 'self_advance') {
      const opp = this.ai();
      const minSt = card.boost.choice.min || 0;
      const maxSt = card.boost.choice.max || 2;
      const retreatFirst = card.boost.choice.retreatFirst || 0;
      let basePos = player.pos;
      if (retreatFirst > 0) {
        const cappedRetreat = this.engine.cappedSelfMove(player, retreatFirst, true);
        if (cappedRetreat > 0) {
          const retDir = player.pos <= opp.pos ? -1 : 1;
          basePos = Math.max(0, Math.min(BOARD_SIZE - 1, player.pos + retDir * cappedRetreat));
        }
      }
      const options = [];
      for (let st = minSt; st <= maxSt; st++) {
        const cappedSt = this.engine.cappedSelfMove(player, st, true);
        const endPos = cappedSt === 0 ? basePos : this.engine.simulateAdvance(basePos, opp.pos, cappedSt, player).pos;
        const crossed = (basePos < opp.pos && endPos > opp.pos) || (basePos > opp.pos && endPos < opp.pos);
        options.push({ steps: st, endPos, crossed });
      }
      this.mode = 'boost_advance_choice';
      this.sel = {
        ...this.sel,
        options,
        retreatFirst,
        verb: 'Advance',
        promptText: `${card.name} — ${retreatFirst ? `Retreat ${retreatFirst}, then ` : ''}Advance up to ${maxSt}:`,
      };
      return render();
    }
    if (choiceKind === 'self_close') {
      const opp = this.ai();
      const minSt = card.boost.choice.min || 0;
      const maxSt = card.boost.choice.max || 2;
      const distNow = Math.abs(player.pos - opp.pos);
      const maxClose = Math.min(maxSt, Math.max(0, distNow - 1));
      const dir = player.pos <= opp.pos ? 1 : -1;
      const options = [];
      for (let st = minSt; st <= maxClose; st++) {
        const cappedSt = this.engine.cappedSelfMove(player, st, true);
        const effSt = Math.min(cappedSt, Math.max(0, distNow - 1));
        const endPos = player.pos + dir * effSt;
        options.push({ steps: st, endPos, crossed: false });
      }
      if (options.length === 0) options.push({ steps: 0, endPos: player.pos, crossed: false });
      this.mode = 'boost_advance_choice';
      this.sel = {
        ...this.sel,
        options,
        retreatFirst: 0,
        verb: 'Close',
        promptText: `${card.name} — Close up to ${maxSt}:`,
      };
      return render();
    }
    if (choiceKind === 'self_retreat') {
      const opp = this.ai();
      const minSt = card.boost.choice.min || 0;
      const maxSt = card.boost.choice.max || 4;
      const retDir = player.pos <= opp.pos ? -1 : 1;
      const options = [];
      for (let st = minSt; st <= maxSt; st++) {
        const cappedSt = this.engine.cappedSelfMove(player, st, true);
        const endPos = Math.max(0, Math.min(BOARD_SIZE - 1, player.pos + retDir * cappedSt));
        options.push({ steps: st, endPos, crossed: false });
      }
      this.mode = 'boost_advance_choice';
      this.sel = {
        ...this.sel,
        options,
        retreatFirst: 0,
        verb: 'Retreat',
        promptText: `${card.name} — Retreat up to ${maxSt}:`,
      };
      return render();
    }
    if (choiceKind === 'teleport_space') {
      if (card.boost.choice.requiresEdge && !this.engine.isAtEdge(player)) {
        this.doBoost(this.sel.cardUid, this.sel.chosen);
        return;
      }
      const opp = this.ai();
      const maxDist = card.boost.choice.maxDist || 3;
      const spaces = this.engine.getTeleportSpaces(player, opp, maxDist);
      this.mode = 'teleport_space_choice';
      this.sel = {
        ...this.sel,
        spaces,
        promptText: `${card.name} — Teleport up to ${maxDist} spaces:`,
      };
      return render();
    }
    if (choiceKind === 'teleport_adjacent') {
      const opp = this.ai();
      const spaces = this.engine.getAdjacentEmptySpaces(player, opp);
      if (spaces.length <= 1) {
        const dest = spaces.length === 1 ? spaces[0] : player.pos;
        this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, null, undefined, undefined, dest);
        return;
      }
      this.mode = 'teleport_space_choice';
      this.sel = {
        ...this.sel,
        spaces,
        promptText: `${card.name} — Place yourself adjacent to opponent:`,
      };
      return render();
    }
    if (choiceKind === 'deck_arrange') {
      const opp = this.ai();
      const pickToHand = card.boost.choice.pickToHand || 0;
      this.engine.startRound();
      const res = this.engine.playBoost(player, opp, this.sel.cardUid, this.sel.chosen, { deferDeckArrange: true });
      if (!res.ok) {
        this.engine.cancelRound();
        this.mode = 'awaiting_action';
        return render();
      }
      const peeked = res.peeked || [];
      if (peeked.length === 0) {
        return this.finishBoostContinuation(res);
      }
      const handUid = pickToHand > 0 ? peeked[0].uid : null;
      const topOrder = peeked.filter(c => c.uid !== handUid).map(c => c.uid);
      this.mode = 'deck_arrange_choice';
      this.sel = {
        ...this.sel,
        card,
        pendingBoostRes: res,
        peeked,
        pickToHand,
        handUid,
        topOrder,
        bottomOrder: [],
        promptText: pickToHand > 0
          ? `${card.name} — Take 1 to hand, order the rest on Top or Bottom:`
          : `${card.name} — Order the top ${peeked.length} cards on Top or Bottom:`,
      };
      return render();
    }
    if (choiceKind === 'self_move_up_to') {
      const opp = this.ai();
      const min = (card.boost.choice && card.boost.choice.min) || 0;
      const max = (card.boost.choice && card.boost.choice.max) || 2;
      const options = [];
      for (let st = max; st >= Math.max(1, min); st--) {
        const retDir = player.pos <= opp.pos ? -1 : 1;
        const endPos = Math.max(0, Math.min(BOARD_SIZE - 1, player.pos + retDir * st));
        options.push({ dir: 'retreat', steps: st, endPos, label: `Retreat ${st} → Sp.${endPos + 1}` });
      }
      if (min <= 0) {
        options.push({ dir: 'stay', steps: 0, endPos: player.pos, label: `Stay (Sp.${player.pos + 1})` });
      }
      for (let st = Math.max(1, min); st <= max; st++) {
        const sim = this.engine.simulateAdvance(player.pos, opp.pos, st, player);
        options.push({ dir: 'advance', steps: st, endPos: sim.pos, label: `Advance ${st} → Sp.${sim.pos + 1}` });
      }
      this.mode = 'boost_self_move_up_to_choice';
      this.sel = { ...this.sel, card, options, promptText: min > 0 ? `${card.name} — Move ${min}–${max} spaces:` : `${card.name} — Move up to ${max} spaces:` };
      return render();
    }
    if (choiceKind === 'opp_hand_discard') {
      const opp = this.ai();
      this.engine.startRound();
      const res = this.engine.playBoost(player, opp, this.sel.cardUid, this.sel.chosen, { deferOppHandDiscard: true });
      if (!res.ok) {
        this.engine.cancelRound();
        this.mode = 'awaiting_action';
        return render();
      }
      if (res.pendingOppHandDiscard && opp.hand.length > 0) {
        this.mode = 'opp_hand_discard_choice';
        this.sel = { ...this.sel, card, pendingBoostRes: res };
        return render();
      }
      return this.finishBoostContinuation(res);
    }
    if (choiceKind === 'discard_continuous_boost' || choiceKind === 'boost_target_bounce') {
      const opp = this.ai();
      const targets = [
        ...opp.boostsInPlay.map(b => ({ uid: b.card.uid, name: b.card.name, owner: 'opponent' })),
        ...player.boostsInPlay.map(b => ({ uid: b.card.uid, name: `${b.card.name} (Yours)`, owner: 'self' })),
      ];
      if (targets.length > 1) {
        this.mode = 'boost_target_choice';
        this.sel = { ...this.sel, includeSelf: true, boostTargets: targets };
        return render();
      }
      const targetUid = targets[0] ? targets[0].uid : null;
      return this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, targetUid);
    }
    if (choiceKind === 'discard_boost') {
      const paidSet = new Set([this.sel.cardUid, ...(this.sel.chosen || [])]);
      const availPool = [...player.hand, ...player.gauge].filter(c => c && !paidSet.has(c.uid));
      const availForce = availPool.reduce((s, c) => s + this.engine.forceValueOfCard(c), 0);
      const contInDiscard = player.discard.filter(c =>
        c && c.boost && c.boost.continuous && !this.engine.isFatalityCard(c) &&
        availForce >= this.engine.cardBoostForce(c)
      );
      if (contInDiscard.length > 0) {
        this.mode = 'boost_target_choice';
        this.sel = {
          ...this.sel,
          includeSelf: true,
          allowDecline: true,
          boostTargets: contInDiscard.map(c => ({ uid: c.uid, name: `${c.name} (Discard)`, owner: 'self' })),
        };
        return render();
      }
      return this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null);
    }
    if (choiceKind === 'draw_or_strike') {
      return this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, null, undefined, { drawOrStrikeChoice: 'strike' });
    }
    if (choiceKind === 'deck_peek_choice') {
      return this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, null, undefined, { deferDeckPeek: true });
    }
    if (choiceKind === 'hand_to_deck_top') {
      const remHand = player.hand.filter(c => c.uid !== this.sel.cardUid && !(this.sel.chosen || []).includes(c.uid));
      if (remHand.length > 0) {
        this.mode = 'boost_hand_to_deck_top_choice';
        this.sel = { ...this.sel, candidates: remHand, maySkipDraw: !!(card.boost.choice && card.boost.choice.maySkipDraw), optional: !!(card.boost.choice && card.boost.choice.optional) };
        return render();
      }
      return this.doBoost(this.sel.cardUid, this.sel.chosen, null);
    }
    if (choiceKind === 'hand_multi_discard') {
      const remHand = player.hand.filter(c => c.uid !== this.sel.cardUid && !(this.sel.chosen || []).includes(c.uid));
      this.mode = 'boost_multi_discard_choice';
      this.sel = { ...this.sel, candidates: remHand, chosenDiscards: [] };
      return render();
    }
    if (choiceKind === 'deck_search') {
      if (player.deck.length > 0) {
        this.mode = 'boost_deck_search_choice';
        this.sel = { ...this.sel, candidates: [...player.deck], discardDownTo: card.boost.choice.discardDownTo, maySkipDraw: !!card.boost.choice.maySkipDraw };
        return render();
      }
      return this.doBoost(this.sel.cardUid, this.sel.chosen, null);
    }
    if (
      choiceKind === 'opp_deck_peek' ||
      choiceKind === 'opp_hand_normals_discard' ||
      choiceKind === 'zone_to_hand'
    ) {
      return this.doBoost(this.sel.cardUid, this.sel.chosen, null);
    }
    this.doBoost(this.sel.cardUid, this.sel.chosen, null);
  }
  pickBoostSelfMoveUpTo(dir, steps) {
    this.doBoost(
      this.sel.cardUid, this.sel.chosen, null, null, null, null,
      dir === 'stay' ? null : dir, null, null, undefined,
      { advanceSteps: Number(steps) || 0 },
    );
  }
  pickOppHandDiscard(uid) {
    if (!this.sel || !this.sel.pendingBoostRes) { this.mode = 'awaiting_action'; render(); return; }
    const player = this.human(), opp = this.ai();
    const res = this.sel.pendingBoostRes;
    this.engine.resolveOppHandDiscard(player, opp, uid);
    this.finishBoostContinuation(res);
  }
  pickNamedKey(key) { this.doBoost(this.sel.cardUid, this.sel.chosen, key); }
  pickNamedRange(n) { this.doBoost(this.sel.cardUid, this.sel.chosen, null, n); }
  pickBoostTarget(uid) { this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, uid); }
  pickPushPullDirection(dir) { this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, dir); }
  pickMoveDirection(dir) {
    // Check if this is a Cancel-triggered movement (from Ky) or a boost movement
    if (this.sel.pendingCancelDone !== undefined) {
      const player = this.human(), opp = this.ai();
      const amt = this.sel.amount || 1;
      if (dir === 'stay' || !dir) {
        this.log('You stay put (Ky\'s Cancel).');
      } else {
        if (dir === 'advance') this.engine.advanceSelf(player, opp, amt, true);
        else this.engine.retreatSelf(player, opp, amt);
        this.log(`You ${dir} ${amt}.`, 'move', this.humanId, { amount: amt });
      }
      this.mode = 'awaiting_action';
      delete this.sel.pendingCancelDone;
      render();
      return;
    }
    // Normal boost case — if direction also requires thenHandToGauge, prompt for that card.
    const player = this.human();
    const boostCard = player.hand.find(c => c.uid === this.sel.cardUid);
    if (boostCard && boostCard.boost && boostCard.boost.choice && boostCard.boost.choice.thenHandToGauge) {
      const paidSet = new Set([this.sel.cardUid, ...(this.sel.chosen || [])]);
      const remHand = player.hand.filter(c => !paidSet.has(c.uid));
      if (remHand.length > 0) {
        this.mode = 'action_gauge_select';
        this.sel = {
          cardUid: this.sel.cardUid,
          boostForceUids: this.sel.chosen || [],
          moveDirection: dir,
          max: 1,
          chosen: [],
          modeKind: 'boost_hand_to_gauge',
          label: `${boostCard.name}: choose 1 card from hand to add to Gauge`,
        };
        render();
        return;
      }
    }
    this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, dir);
  }
  resolveBoostDeckPeek(choice) {
    const res = this.sel && this.sel.pendingBoostRes;
    const player = this.human();
    const peeked = this.sel && this.sel.peeked;
    if (!res || !peeked) { this.mode = 'awaiting_action'; render(); return; }
    if (choice === 'strike') {
      res.triggersStrike = true;
    } else if (choice === 'gauge') {
      const top = player.deck.pop();
      if (Array.isArray(player.knownDeckTop) && player.knownDeckTop.length > 0) player.knownDeckTop.pop();
      if (Array.isArray(player.publicKnownDeckTop) && player.publicKnownDeckTop.length > 0) player.publicKnownDeckTop.pop();
      if (top) player.gauge.push(top);
    }
    this.finishBoostContinuation(res);
  }
  pickBoostHandToDeckTop(uid, skipDraw) {
    this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, null, undefined, {
      handToDeckTopUid: uid != null ? Number(uid) : null,
      skipDrawStep: !!skipDraw,
    });
  }
  toggleBoostMultiDiscard(uid) {
    if (!this.sel) return;
    const arr = this.sel.chosenDiscards = this.sel.chosenDiscards || [];
    const nUid = Number(uid);
    const idx = arr.indexOf(nUid);
    if (idx !== -1) arr.splice(idx, 1);
    else arr.push(nUid);
    render();
  }
  confirmBoostMultiDiscard() {
    const discUids = [...((this.sel && this.sel.chosenDiscards) || [])];
    this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, null, undefined, {
      discardUids: discUids,
    });
  }
  pickBoostDeckSearch(uid, skipDraw) {
    this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, null, undefined, {
      deckSearchCardUid: uid != null ? Number(uid) : null,
      skipDrawStep: !!skipDraw,
    });
  }
  toggleOppNormalsDiscard(uid) {
    if (!this.sel) return;
    const arr = this.sel.chosen = this.sel.chosen || [];
    const nUid = Number(uid);
    const idx = arr.indexOf(nUid);
    if (idx !== -1) arr.splice(idx, 1);
    else if (arr.length < (this.sel.count || 3)) arr.push(nUid);
    render();
  }
  confirmOppNormalsDiscard() {
    const opp = this.human();
    const chosen = (this.sel && this.sel.chosen) || [];
    const reqCount = (this.sel && this.sel.count) || 3;
    if (chosen.length < reqCount) return;
    for (const u of chosen.slice(0, reqCount)) {
      this.engine.discardFromHand(opp, u);
    }
    const done = this.sel && this.sel.onDone;
    this.sel = null;
    if (done) done();
    else { this.mode = 'awaiting_action'; render(); }
  }
  toggleBonusForceCard(uid) {
    const player = this.human();
    const idx = this.sel.bonusChosen.indexOf(uid);
    if (idx !== -1) { this.sel.bonusChosen.splice(idx, 1); render(); return; }
    const card = player.hand.find(c => c.uid === uid) || player.gauge.find(c => c.uid === uid);
    if (!card || this.engine.isFatalityCard(card)) return;
    const val = this.engine.forceValueOfCard(card);
    if (val <= 0) return;
    const current = this.engine.sumForceValue(player, this.sel.bonusChosen);
    if (current + val <= this.sel.bonusMax) this.sel.bonusChosen.push(uid);
    render();
  }
  confirmBonusForce() { this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, this.sel.bonusChosen); }
  pickEddieSpace(pos) { this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, Number(pos)); }
  pickWhirlwindScouter(mode, delta) {
    this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, null, undefined, {
      whirlwindChoice: mode,
      whirlwindDelta: Number(delta || 0),
    });
  }
  pickExceedWhirlwind(choice) {
    const player = this.human(), opp = this.ai();
    this.engine.applyExceedWhirlwind(player, opp, choice);
    this.finishNonStrikeAction();
  }
  pickExceedPoisonCloud(space) {
    const player = this.human();
    if (space !== null && space !== undefined) {
      this.engine.placePoisonCloud(player, Number(space), 'Venomous F.A.N.G');
    }
    this.finishNonStrikeAction();
  }
  pickExceedAdvance(steps) {
    const player = this.human(), opp = this.ai();
    const st = Math.max(0, Number(steps || 0) | 0);
    if (st > 0) {
      this.engine.advanceSelf(player, opp, st, true);
      this.engine.logMsg(`${player.name} advances ${this.engine.spaceWord(st)} on Exceed!`, 'move', player.id);
    }
    this.finishNonStrikeAction();
  }
  pickExceedPull(steps) {
    const player = this.human(), opp = this.ai();
    const st = Math.max(0, Number(steps || 0) | 0);
    if (st > 0) {
      this.engine.pullTowardWithoutPassing(opp, player, st);
      this.engine.logMsg(`${player.name} pulls ${opp.name} ${this.engine.spaceWord(st)} on Exceed!`, 'move', player.id);
    }
    this.finishNonStrikeAction();
  }
  pickExceedPushPull(dir) {
    const player = this.human(), opp = this.ai();
    const amt = (this.sel && this.sel.amount) || 2;
    if (dir === 'push') {
      this.engine.pushAway(opp, player, amt);
      this.engine.logMsg(`${player.name} pushes ${opp.name} ${this.engine.spaceWord(amt)} on Exceed!`, 'move', player.id);
    } else if (dir === 'pull') {
      this.engine.pullTowardWithoutPassing(opp, player, amt);
      this.engine.logMsg(`${player.name} pulls ${opp.name} ${this.engine.spaceWord(amt)} on Exceed!`, 'move', player.id);
    }
    this.finishNonStrikeAction();
  }
  pickExceedMove(dir) {
    const player = this.human(), opp = this.ai();
    const maxSt = (this.sel && this.sel.max) || 1;
    if (dir === 'advance') {
      this.engine.advanceSelf(player, opp, maxSt, true);
      this.engine.logMsg(`${player.name} advances ${this.engine.spaceWord(maxSt)} on Exceed!`, 'move', player.id);
    } else if (dir === 'retreat') {
      this.engine.retreatSelf(player, opp, maxSt);
      this.engine.logMsg(`${player.name} retreats ${this.engine.spaceWord(maxSt)} on Exceed!`, 'move', player.id);
    }
    this.finishNonStrikeAction();
  }
  pickExceedRetreat(steps) {
    const player = this.human(), opp = this.ai();
    const st = Math.max(0, Number(steps || 0) | 0);
    if (st > 0) {
      this.engine.retreatSelf(player, opp, st);
      this.engine.logMsg(`${player.name} retreats ${this.engine.spaceWord(st)} on Exceed!`, 'move', player.id);
    }
    this.finishNonStrikeAction();
  }
  togglePoisonCloudSpace(space) {
    if (!this.sel) return;
    const sp = Number(space);
    const chosen = this.sel.chosenSpaces = this.sel.chosenSpaces || [];
    const idx = chosen.indexOf(sp);
    if (idx !== -1) { chosen.splice(idx, 1); render(); return; }
    const maxC = this.sel.maxCount || 2;
    if (chosen.length >= maxC) chosen.shift();
    chosen.push(sp);
    render();
  }
  confirmPoisonClouds() {
    const spaces = (this.sel && this.sel.chosenSpaces) ? [...this.sel.chosenSpaces] : [];
    this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, null, undefined, { poisonCloudSpaces: spaces });
  }
  pickGalsiaBoostSpace(space) {
    this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, null, undefined, { galsiaSpace: Number(space) });
  }
  pickGalsiaAction(arg) {
    this.runCharacterAction(arg === 'upgrade' ? 'upgrade' : Number(arg));
  }
  pickBoostAdvanceSteps(steps) {
    this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, null, undefined, { advanceSteps: Number(steps) });
  }
  pickTeleportSpace(pos) {
    this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, null, undefined, { teleportSpace: Number(pos) });
  }
  pickLifeForDraw(amount) {
    this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, null, undefined, { lifeSpendForDraw: Math.max(0, Number(amount || 0) | 0) });
  }
  pickGaugeOrMove(choice) {
    this.doBoost(this.sel.cardUid, this.sel.chosen, null, null, null, null, null, null, null, undefined, { gaugeOrMoveChoice: choice || 'gauge' });
  }
  setDeckArrangeHand(uid) {
    if (!this.sel || !this.sel.pickToHand) return;
    const prev = this.sel.handUid;
    if (prev === uid) return;
    this.sel.topOrder = (this.sel.topOrder || []).filter(u => u !== uid);
    this.sel.bottomOrder = (this.sel.bottomOrder || []).filter(u => u !== uid);
    if (prev && !this.sel.topOrder.includes(prev) && !this.sel.bottomOrder.includes(prev)) {
      this.sel.topOrder.push(prev);
    }
    this.sel.handUid = uid;
    render();
  }
  toggleDeckArrangePlacement(uid, where) {
    if (!this.sel) return;
    if (this.sel.handUid === uid) return;
    this.sel.topOrder = (this.sel.topOrder || []).filter(u => u !== uid);
    this.sel.bottomOrder = (this.sel.bottomOrder || []).filter(u => u !== uid);
    if (where === 'bottom') this.sel.bottomOrder.push(uid);
    else this.sel.topOrder.push(uid);
    render();
  }
  moveDeckArrangeOrder(uid, where, delta) {
    if (!this.sel) return;
    const list = where === 'bottom' ? (this.sel.bottomOrder || []) : (this.sel.topOrder || []);
    const idx = list.indexOf(uid);
    if (idx === -1) return;
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= list.length) return;
    const tmp = list[idx];
    list[idx] = list[nextIdx];
    list[nextIdx] = tmp;
    render();
  }
  confirmDeckArrange() {
    if (!this.sel || !this.sel.peeked) { this.mode = 'awaiting_action'; render(); return; }
    const player = this.human(), opp = this.ai();
    const card = this.sel.card;
    const res = this.sel.pendingBoostRes;
    const handUid = this.sel.pickToHand > 0 ? this.sel.handUid : null;
    const topUids = [...(this.sel.topOrder || [])];
    const bottomUids = [...(this.sel.bottomOrder || [])];
    this.engine.resolveDeckArrange(
      player, opp, this.sel.peeked,
      card && card.boost ? card.boost.choice : {},
      { handUid, topUids, bottomUids },
      card && card.boost ? card.boost.afterArrange : null,
      card ? card.name : 'Deck Arrange',
    );
    this.finishBoostContinuation(res);
  }

  finishBoostContinuation(res) {
    if (res && res.pendingDeckPeek) {
      this.mode = 'boost_deck_peek_choice';
      this.sel = { pendingBoostRes: res, peeked: res.peeked };
      render();
      return;
    }
    const player = this.human(), opp = this.ai();
    const boostCardName = res.card ? res.card.name.toUpperCase() : '';
    const afterRetreatChoice = () => {
      if (res.bonusAction && res.mayTriggerStrike) {
        this.maybeAskMayStrike(res.freeCriticalOnFollowupStrike, () => {
          this.log('You get to take another action.');
          this.mode = 'awaiting_action';
          render();
        });
        this.emitActionCallout(player.id, 'boost', 'BOOST!', boostCardName);
        return;
      }
      if (res.bonusAction) {
        this.log('You get to take another action.');
        this.mode = 'awaiting_action';
        render();
        this.emitActionCallout(player.id, 'boost', 'BOOST!', boostCardName);
        return;
      }
      if (res.triggersStrike) {
        this.startStrike();
        this.emitActionCallout(player.id, 'boost', 'BOOST!', boostCardName);
        return;
      }
      if (res.mayTriggerStrike) {
        this.maybeAskMayStrike(res.freeCriticalOnFollowupStrike, () => this.maybeAskCancel(player, res.card, () => this.finishNonStrikeAction()));
        this.emitActionCallout(player.id, 'boost', 'BOOST!', boostCardName);
        return;
      }
      this.maybeAskCancel(player, res.card, () => {
        this.finishNonStrikeAction();
        this.emitActionCallout(player.id, 'boost', 'BOOST!', boostCardName);
      });
    };
    const continuation = () => this.maybeAskRetreatAfterBoost(
      player,
      opp,
      () => this.maybeAskMoveAfterContinuousBoost(player, opp, res.card, afterRetreatChoice),
    );
    if (this.handlePendingRangeDiscard(continuation)) return;
    continuation();
  }

  doBoost(uid, forceUids, namedKey, namedRange, targetBoostUid, pushPullDirection, moveDirection, bonusForceUids, eddieSpace, handToGaugeUid = undefined, extraOverrides = null) {
    const player = this.human(), opp = this.ai();
    this.engine.startRound();
    const extra = { namedCardKey: namedKey, namedRange, targetBoostUid, pushPullDirection, moveDirection, bonusForceUids, eddieSpace, handToGaugeUid, ...(extraOverrides || {}) };
    const res = this.engine.playBoost(player, opp, uid, forceUids, extra);
    if (!res.ok) {
      // nothing actually happened — drop the empty round header we just logged.
      this.engine.cancelRound();
      this.mode = 'awaiting_action'; render(); return;
    }
    this.finishBoostContinuation(res);
  }
  maybeAskRetreatAfterBoost(player, opp, onDone) {
    const char = CHARACTERS[player.characterKey];
    if (!char.mayRetreatAfterBoost) { onDone(); return; }
    this.mode = 'retreat_after_boost_choice';
    this.pendingRetreatAfterBoostDone = onDone;
    render();
  }
  resolveRetreatAfterBoostChoice(wantsRetreat) {
    const done = this.pendingRetreatAfterBoostDone;
    this.pendingRetreatAfterBoostDone = null;
    if (wantsRetreat) {
      const player = this.human(), opp = this.ai();
      this.engine.retreatSelf(player, opp, 1);
      this.log('You retreat 1 (Innate).', 'move', this.humanId, { amount: 1 });
      this.emitActionCallout(player.id, 'move', 'RETREAT ×1', 'INNATE');
    }
    if (done) done();
  }
  maybeAskMoveAfterContinuousBoost(player, opp, boostCard, onDone) {
    const char = CHARACTERS[player.characterKey];
    if (!char || !char.mayMove1AfterContinuousBoost || !player.exceeded || !boostCard || !boostCard.boost || !boostCard.boost.continuous) {
      onDone();
      return;
    }
    if (this.engine.cappedSelfMove(player, 1, true) <= 0) {
      onDone();
      return;
    }
    this.mode = 'move_after_continuous_boost_choice';
    this.pendingMoveAfterContinuousBoostDone = onDone;
    render();
  }
  resolveMoveAfterContinuousBoostChoice(dir) {
    const done = this.pendingMoveAfterContinuousBoostDone;
    this.pendingMoveAfterContinuousBoostDone = null;
    const player = this.human(), opp = this.ai();
    if (dir === 'advance') {
      this.engine.advanceSelf(player, opp, 1, true);
      this.log('You advance 1 (Exceeded).', 'move', this.humanId, { amount: 1 });
      this.emitActionCallout(player.id, 'move', 'ADVANCE ×1', 'EXCEED');
    } else if (dir === 'retreat') {
      this.engine.retreatSelf(player, opp, 1);
      this.log('You retreat 1 (Exceeded).', 'move', this.humanId, { amount: 1 });
      this.emitActionCallout(player.id, 'move', 'RETREAT ×1', 'EXCEED');
    }
    if (done) done();
  }

  // ----- C. Viper's Innate/Exceed: "After you resolve a Continuous Boost,
  // you may Strike [; if Exceeded, that attack is Critical]." -----
  maybeAskMayStrike(freeCritical, onDecline) {
    this.mode = 'may_strike_choice';
    this.sel = { freeCritical };
    this.pendingMayStrikeDecline = onDecline;
    render();
  }
  resolveMayStrikeChoice(wantsStrike) {
    const decline = this.pendingMayStrikeDecline;
    this.pendingMayStrikeDecline = null;
    if (wantsStrike) {
      if (this.sel && this.sel.freeCritical) this.pendingFreeCritical = true;
      this.startStrike();
      return;
    }
    if (decline) decline(); else this.finishNonStrikeAction();
  }

  // ----- Cancel (GGST-set mechanic — see cards.js's GG_NORMALS/AXL header
  // comments for the exact source wording) — "After resolving a cancellable
  // Boost, you may spend 1 Gauge to take another action." Only offered when
  // `card.boost.cancelable` is set AND the player actually has Gauge to spend;
  // otherwise skips straight to `onDone` with no prompt, same "don't ask about
  // a choice that isn't really available" precedent as
  // needsBoostTargetChoice's 0/1-target skip elsewhere in this file. Modeled
  // directly on the pre-existing `bonusAction` mechanism (Ryu's One Inch Punch:
  // "Move 1, then take another action") — Cancel is the SAME "loop straight
  // back to awaiting_action, skip the normal end-of-turn draw/expiry-check/
  // hand-limit housekeeping for this hop" behavior, just gated behind paying
  // Gauge instead of being unconditional. Deliberately NOT built on the
  // `extraActionsRemaining` mechanism One Vision's burst action uses — that
  // one explicitly runs the normal single-action housekeeping between each of
  // its 3 chained actions (matching "take 3 actions" reading as 3 real turns'
  // worth), which is a different behavior from One Inch Punch's existing
  // precedent that Cancel is deliberately kept consistent with instead.
  // Because this just loops back to 'awaiting_action' without any counter, a
  // NEW cancelable Boost played next re-enters this same check on its own —
  // chaining an unlimited number of Cancels falls out for free, matching "no
  // hard limit... as long as you have Gauge for each one."
  maybeAskCancel(player, card, onDone) {
    if (!card.boost.cancelable || this.engine.gaugeCount(player) < 1) { onDone(); return; }
    this.mode = 'cancel_choice';
    this.sel = { cardName: card.name };
    this.pendingCancelDone = onDone;
    render();
  }
  resolveCancelChoice(wantsCancel) {
    const done = this.pendingCancelDone;
    this.pendingCancelDone = null;
    if (wantsCancel) {
      const player = this.human();
      const opponent = this.ai();
      const spent = this.engine.spendGauge(player, 1);
      player.discard.push(...spent);
      player.turnState.canceledThisTurn = true; // Sol Badguy's Innate/Exceed cares about this
      const hookResult = this.engine.triggerOnCancelHooks(player, opponent); // Chipp, Ky: respond to Cancel
      this.log('You spend 1 Gauge to Cancel \u2014 take another action.');
      // Ky's Cancel offers an optional movement choice ("you may Advance or Retreat 1")
      if (hookResult && hookResult.needsMovementChoice) {
        const amt = hookResult.moveAmount || 1;
        const drewNote = player.exceeded ? 'Drew 1 — ' : '';
        this.mode = 'move_direction_choice';
        this.sel = {
          ...this.sel,
          amount: amt,
          optional: true,
          promptText: `${drewNote}You may Advance or Retreat ${amt} (Ky's Cancel):`,
          pendingCancelDone: done,
        };
        render();
        this.emitActionCallout(player.id, 'cancel', 'CANCEL!', '1 GAUGE · EXTRA ACTION');
        return;
      }
      this.mode = 'awaiting_action';
      render();
      this.emitActionCallout(player.id, 'cancel', 'CANCEL!', '1 GAUGE · EXTRA ACTION');
      return;
    }
    if (done) done(); else this.finishNonStrikeAction();
  }

  // ----- Zangief's Flying Power Bomb: "Name a Range" boost follow-up -----
  // When 2+ opponent cards match the named Range, `engine.pendingRangeDiscard`
  // gets set (see engine.playBoost/cards.js's resolve()) instead of resolving
  // immediately, because boosts (unlike Strikes) aren't generator/yield-based.
  // This bridges that gap at the UI layer: if it's the AI's own hand to choose
  // from, resolve it immediately via a heuristic (no pause needed — the AI has no
  // "waiting for input" concept); if it's the HUMAN's hand, pause the flow (same
  // shape as the discard-to-seven follow-up) and show a real choice, resuming
  // `continuation` only after they pick. Returns true if the flow was paused.
  handlePendingRangeDiscard(continuation) {
    const pending = this.engine.pendingRangeDiscard;
    if (!pending) return false;
    if (pending.playerId === this.aiId) {
      const aiPlayer = this.ai();
      const matchingCards = pending.matchingUids.map(uid => aiPlayer.hand.find(c => c.uid === uid)).filter(Boolean);
      const uid = chooseRangeDiscard(matchingCards, this.rng);
      if (uid) this.engine.resolvePendingRangeDiscard(uid);
      else this.engine.pendingRangeDiscard = null; // matching card already gone somehow — don't get stuck
      return false;
    }
    const humanPlayer = this.human();
    const matchingCards = pending.matchingUids.map(uid => humanPlayer.hand.find(c => c.uid === uid)).filter(Boolean);
    this.mode = 'range_discard_choice';
    this.sel = { matchingCards, namedRange: pending.namedRange };
    this.pendingRangeDiscardContinuation = continuation;
    render();
    return true;
  }
  resolveRangeDiscardChoice(uid) {
    this.engine.resolvePendingRangeDiscard(uid);
    const cont = this.pendingRangeDiscardContinuation;
    this.pendingRangeDiscardContinuation = null;
    if (cont) cont(); else this.finishNonStrikeAction();
  }

  // ----- Sickle Storm's boost: deck-peek-and-choose -----
  // "Look at the top 3 cards of your deck. You may Boost or Strike with one of
  // them. Discard the rest." Sickle Storm ITSELF is played as a normal one-shot
  // boost first (its own `resolve()` doesn't exist — `needsDeckLookChoice` is
  // the whole effect — so this just pays its always-{0} Force cost and discards
  // the card, same as any other bare one-shot boost with nothing bespoke to do).
  // THEN the peek/choice happens as a follow-up, independent of that.
  startDeckLookChoice(n) {
    const player = this.human(), opp = this.ai();
    const res = this.engine.playBoost(player, opp, this.sel.cardUid, this.sel.chosen, null);
    if (!res.ok) {
      this.engine.cancelRound();
      this.mode = 'awaiting_action'; render(); return;
    }
    const peeked = this.engine.peekTopN(player, n);
    this.mode = 'decklook_choice';
    this.sel = { peeked };
    render();
  }
  // `chosenUid` null means "discard all"; `mode` is 'boost'|'strike'|null.
  confirmDeckLookChoice(chosenUid, mode) {
    const player = this.human(), opp = this.ai();
    const peeked = this.sel.peeked;
    const result = this.engine.resolveDeckLookChoice(player, opp, peeked, chosenUid, mode);
    if (result.struckWith) {
      // Reuses doHumanStrike as-is via the `{type:'decklook', card}` selection
      // shape resolveStrikeCardSelection already supports (see engine.js) — same
      // critical-payment prompt, same aiChooseDefense call, same everything a
      // normal hand-picked Strike gets.
      this.doHumanStrike({ type: 'decklook', card: result.struckWith });
      return;
    }
    const bRes = result.boostResult;
    if (bRes && bRes.ok) {
      // Mirror doBoost's full continuation order (range discard -> retreat -> bonusAction -> triggersStrike -> mayTriggerStrike -> cancel).
      const afterRetreatChoice = () => {
        if (bRes.bonusAction) { this.log('You get to take another action.'); this.mode = 'awaiting_action'; render(); return; }
        if (bRes.triggersStrike) { this.startStrike(); return; }
        if (bRes.mayTriggerStrike) { this.maybeAskMayStrike(bRes.freeCriticalOnFollowupStrike, () => (bRes.cannotCancel ? this.finishNonStrikeAction() : this.maybeAskCancel(player, bRes.card, () => this.finishNonStrikeAction()))); return; }
        if (bRes.cannotCancel) { this.finishNonStrikeAction(); return; }
        this.maybeAskCancel(player, bRes.card, () => this.finishNonStrikeAction());
      };
      const continuation = () => this.maybeAskRetreatAfterBoost(
        player,
        opp,
        () => this.maybeAskMoveAfterContinuousBoost(player, opp, bRes.card, afterRetreatChoice),
      );
      if (this.handlePendingRangeDiscard(continuation)) return;
      continuation();
      return;
    }
    this.finishNonStrikeAction();
  }

  // ----- Strike action (with EX support + Reading constraint) -----
  startStrike() {
    this.selectedActionCardUid = null;
    this.pendingOpponentFirstDefense = null;
    const human = this.human(), ai = this.ai();
    if (this.engine.hasOpponentSetsFirstBoost(human)) {
      const onOppSet = (dSel) => {
        if (!dSel) { this.mode = 'game_over'; render(); return; }
        this.pendingOpponentFirstDefense = dSel;
        const hint = {
          fromWildSwing: !!dSel.fromWildSwing,
          isEX: !!dSel.isEX,
          cardsCommitted: dSel.fromWildSwing ? 0 : (dSel.isEX ? 2 : 1),
        };
        const label = hint.fromWildSwing
          ? 'CPU Wild Swung (top of deck)'
          : (hint.isEX ? 'CPU set an EX attack (2 cards face down)' : 'CPU set 1 card face down');
        this.log(`Fakeout: ${label} before your Strike selection.`);
        this.mode = 'strike_select';
        this.sel = { oppSetHint: hint, oppSetLabel: label, lockedNoCancel: true };
        if (this.autoCoach) this.suggestStrike(false, { background: true, noRender: true });
        render();
      };
      if (this._hasModernBridge()) {
        this.aiChooseDefenseAsync(ai, human, null, onOppSet);
        return;
      }
      onOppSet(this.aiChooseDefense(ai, human, null));
      return;
    }
    if (human.turnState && human.turnState.forcedWildSwing) {
      this.doHumanStrike({ type: 'wildswing' });
      return;
    }
    const forcedKey = (human.turnState && human.turnState.forcedStrikeCardKey) || null;
    this.mode = 'strike_select';
    this.sel = forcedKey ? { forcedKey } : {};
    if (this.autoCoach) this.suggestStrike(false, { background: true, noRender: true });
    render();
  }
  pickStrikeCard(uid) { this.doHumanStrike({ type: 'hand', uid }); }
  pickExStrike(uid1, uid2) { this.doHumanStrike({ type: 'ex', uid1, uid2 }); }
  pickChargedStrike() { this.doHumanStrike({ type: 'charged' }); }
  pickExChargedStrike(uid2) { this.doHumanStrike({ type: 'ex_charged', uid2 }); }
  pickWildSwing() { this.doHumanStrike({ type: 'wildswing' }); }

  doHumanStrike(choice) {
    const human = this.human(), ai = this.ai();
    if (human.chargedCard && choice.type !== 'charged' && choice.type !== 'ex_charged') return;
    const aSel = this.engine.resolveStrikeCardSelection(human, choice);
    if (!aSel) {
      if (this.engine.gameOver) { this.mode = 'game_over'; render(); return; }
      this.mode = 'strike_select'; render(); return;
    }
    const hideCardName = choice.type === 'wildswing';
    const afterFaceUp = () => {
      this.maybeAskCritical(human, aSel.card, hideCardName, (paid) => {
        aSel.criticalPaid = paid;
        this.maybeAskFuhaSpend(human, aSel.card, hideCardName, (fuhaSpent) => {
          aSel.fuhaSpent = fuhaSpent;
          this.maybeAskKunaiSpend(human, aSel.card, hideCardName, (kunaiMode) => {
            aSel.kunaiMode = kunaiMode;
            const finishStrikeWithDefense = (dSel) => {
              if (!dSel) { this.mode = 'game_over'; render(); return; }
              const gaugePay = { [this.humanId]: !!aSel.criticalPaid, [this.aiId]: !!dSel.criticalPaid };
              human.turnState.strikeThisTurn = true; // Leo's Exceed: track that player struck this turn (for "Revert when you end a turn without Striking")
              const gen = this.engine.resolveStrikeSteps({ initiator: this.humanId, attackerSel: aSel, defenderSel: dSel, gaugePay });
              this.driveStrikeGen(gen, undefined);
            };
            if (this.pendingOpponentFirstDefense) {
              const preset = this.pendingOpponentFirstDefense;
              this.pendingOpponentFirstDefense = null;
              finishStrikeWithDefense(preset);
              return;
            }
            if (this._hasModernBridge()) {
              this.aiChooseDefenseAsync(ai, human, aSel, finishStrikeWithDefense);
              return;
            }
            const dSel = this.aiChooseDefense(ai, human, aSel);
            finishStrikeWithDefense(dSel);
          });
        });
      });
    };
    // Sagat's Innate/Exceed: "may place your attack face up for +SPD[/+POW]" — a
    // real choice made at strike-set time (before Critical, same ordering the AI
    // side uses in aiInitiateStrike). Skipped for a Wild Swing, same reasoning as
    // maybeAskCritical's hideCardName.
    const char = CHARACTERS[human.characterKey];
    const askFaceUp = () => {
      // `canGoFaceUp` is either a flat true (Sagat — any attack) or a predicate on the
      // card (Happy Chaos — only Steady Aim says you may initiate with it face up).
      if (canGoFaceUpWith(char, aSel.card) && !hideCardName) {
        this.mode = 'face_up_choice';
        this.sel = { card: aSel.card };
        this.pendingFaceUpDone = (wantsFaceUp) => {
          aSel.faceUp = !!wantsFaceUp;
          if (wantsFaceUp) {
            this.engine.setFaceUpThisStrike(human, true);
            this.log(`You set ${aSel.card.name} face up.`);
          }
          afterFaceUp();
        };
        render();
        return;
      }
      afterFaceUp();
    };
    // Season 5 set-time option (Jin/Noel/Nu-13/Iron Tager's Innates: "when you set
    // your attack / initiate a Strike, you may spend [1]/{1} to ..."). Offered first
    // in the set-time chain, then Sagat's face-up choice, then Critical — the order
    // those decisions are printed in.
    this.maybeAskSetTimeOption(human, ai, aSel.card, true, askFaceUp);
  }

  // Shared by the initiating and defending paths; `isInitiator` gates the options
  // whose text says "when you initiate".
  maybeAskSetTimeOption(player, opponent, card, isInitiator, onDone) {
    const offer = this.engine.setTimeOptionFor(player, card, isInitiator);
    if (!offer) { onDone(); return; }
    if (player.id === this.aiId) {
      const oppPublic = publicInfoOf(opponent);
      const boostMods = this.engine.activeBoostMods(player);
      const decision = typeof shouldPaySetTimeOption === 'function'
        ? shouldPaySetTimeOption({ player, oppPublic, card, isInitiator, boostMods, rng: this.rng })
        : null;
      if (decision && decision.pay) {
        this.engine.applySetTimeOption(player, opponent, card, decision.forceUids, decision.choiceKey);
        this.log(`CPU pays for its Innate: ${offer.text}.`);
      }
      onDone();
      return;
    }
    this.mode = 'set_time_option_choice';
    this.sel = { card, text: offer.text, cost: offer.cost, choices: offer.choices || null };
    this.pendingSetTimeDone = () => onDone();
    render();
  }

  resolveSetTimeOption(accept, choiceKey = null) {
    const done = this.pendingSetTimeDone;
    this.pendingSetTimeDone = null;
    if (accept) {
      const player = this.human();
      const card = this.sel && this.sel.card;
      const forceNeed = (this.sel && this.sel.cost && this.sel.cost.force) || 0;
      const chosenKey = choiceKey || (this.sel && this.sel.choiceKey) || null;
      const pool = [...player.hand, ...player.gauge];
      if (forceNeed > 0 && pool.length > 1) {
        this.mode = 'set_time_option_force_select';
        this.sel = { ...this.sel, need: forceNeed, chosen: [], choiceKey: chosenKey };
        this.pendingSetTimeDone = done;
        render();
        return;
      }
      if (this.engine.applySetTimeOption(player, this.ai(), card, null, chosenKey)) {
        const prefix = (card && card.setTimeOption) ? `${card.name}` : 'your Innate';
        this.log(`You use ${prefix}: ${this.sel.text}.`);
      }
    }
    if (done) done();
  }
  toggleSetTimeOptionForceCard(uid) {
    const player = this.human();
    const chosen = this.sel.chosen || [];
    const idx = chosen.indexOf(uid);
    if (idx !== -1) { chosen.splice(idx, 1); render(); return; }
    const card = this.engine.findCardInHandOrGauge(player, uid);
    if (!card || this.engine.isFatalityCard(card)) return;
    const current = this.engine.sumForceValue(player, chosen);
    if (current < this.sel.need) chosen.push(uid);
    render();
  }
  confirmSetTimeOptionForce() {
    const player = this.human();
    const chosen = (this.sel && this.sel.chosen) || [];
    if (this.engine.sumForceValue(player, chosen) < this.sel.need) return;
    const done = this.pendingSetTimeDone;
    this.pendingSetTimeDone = null;
    const card = this.sel && this.sel.card;
    const choiceKey = (this.sel && this.sel.choiceKey) || null;
    if (this.engine.applySetTimeOption(player, this.ai(), card, chosen, choiceKey)) {
      const prefix = (card && card.setTimeOption) ? `${card.name}` : 'your Innate';
      this.log(`You use ${prefix}: ${this.sel.text}.`);
    }
    if (done) done();
  }
  skipSetTimeOptionForce() {
    const done = this.pendingSetTimeDone;
    this.pendingSetTimeDone = null;
    if (done) done();
  }
  resolveFaceUpChoice(wantsFaceUp) {
    const done = this.pendingFaceUpDone;
    this.pendingFaceUpDone = null;
    if (done) done(!!wantsFaceUp);
  }

  aiChooseDefenseAsync(aiPlayer, humanPlayer, oppStrikeSel, onDone) {
    const reading = this.engine.consumeReading();
    if (!aiPlayer.chargedCard && this.engine.mustWildSwing(humanPlayer, aiPlayer)) {
      this.log(`Your Focus forces ${aiPlayer.name} to respond with a Wild Swing.`);
      const dSel = this.engine.resolveStrikeCardSelection(aiPlayer, { type: 'wildswing' });
      if (dSel) dSel.criticalPaid = this.aiDecideCritical(aiPlayer, humanPlayer, dSel.card, dSel.fromWildSwing, false);
      onDone(dSel);
      return;
    }
    let activeReadingKey = null;
    if (!aiPlayer.chargedCard && reading && reading.boosterId === this.humanId) {
      const forcedCopies = aiPlayer.hand.filter(c => c.key === reading.cardKey);
      if (forcedCopies.length > 0) {
        activeReadingKey = reading.cardKey;
        this.log(`${aiPlayer.name} is forced by Reading to defend with ${forcedCopies[0].name}.`);
      } else {
        this.log(`${aiPlayer.name} reveals their hand (no copy of the named card): ${aiPlayer.hand.map(c => c.name).join(', ') || '(empty)'}`);
        this.engine.recordHandReveal(aiPlayer);
      }
    }
    if (aiPlayer.hand.length === 0 && !aiPlayer.chargedCard) {
      const dSel = this.engine.resolveStrikeCardSelection(aiPlayer, { type: 'wildswing' });
      if (dSel) dSel.criticalPaid = this.aiDecideCritical(aiPlayer, humanPlayer, dSel.card, dSel.fromWildSwing, false);
      onDone(dSel);
      return;
    }
    const oppKnown = (oppStrikeSel && oppStrikeSel.faceUp && !oppStrikeSel.fromWildSwing && oppStrikeSel.card) ? oppStrikeSel : null;
    const oppSetHint = oppStrikeSel ? {
      fromWildSwing: !!oppStrikeSel.fromWildSwing,
      isEX: !!(oppStrikeSel.isEX || oppStrikeSel.exSecondCard),
      cardsCommitted: oppStrikeSel.fromWildSwing ? 0 : ((oppStrikeSel.isEX || oppStrikeSel.exSecondCard) ? 2 : 1),
      ...(oppKnown ? { faceUpCardKey: oppKnown.card.key } : {}),
    } : null;
    const reqPayload = {
      type: 'solve_strike',
      infoSet: this.engine.getInformationSet(aiPlayer.id),
      options: {
        mode: 'harsanyi',
        tier: this.getCpuTier(),
        actorInitiates: false,
        activeReadingKey,
        oppKnownFaceUpKey: oppKnown ? oppKnown.card.key : null,
        oppKnownFaceUpEx: !!(oppKnown && oppKnown.exSecondCard),
        oppSetHint,
        seed: this._nextCpuSeed(),
      },
    };
    if (!this._isAsyncWorker() && typeof ModernWorkerBridge.resolveSync === 'function') {
      const res = ModernWorkerBridge.resolveSync(reqPayload);
      const chosen = res && res.payload ? res.payload.chosenAction : null;
      const dSel = this._resolveModernStrikeSelection(aiPlayer, humanPlayer, chosen, false);
      onDone(dSel);
      return;
    }
    const gen = ++this._cpuRequestGen;
    this.cpuThinking = true;
    render();
    ModernWorkerBridge.solveStrike(reqPayload.infoSet, reqPayload.options).then((res) => {
      if (this._cpuRequestGen !== gen || this.engine.gameOver) return;
      this.cpuThinking = false;
      const chosen = res && res.payload ? res.payload.chosenAction : null;
      const dSel = this._resolveModernStrikeSelection(aiPlayer, humanPlayer, chosen, false);
      onDone(dSel);
    }).catch((err) => {
      if (this._cpuRequestGen !== gen) return;
      console.error('[ModernWorkerBridge] solveStrike (defense) failed; using local fallback:', err);
      this.cpuThinking = false;
      let dSel;
      if (aiPlayer.chargedCard) {
        const match = aiPlayer.hand.find(c => c.key === aiPlayer.chargedCard.key);
        if (match && aiPlayer.hand.length >= 3 && (aiPlayer.chargedCard.type !== 'ultra' || this.engine.canPayUltra(aiPlayer, aiPlayer.chargedCard))) {
          dSel = this.engine.resolveStrikeCardSelection(aiPlayer, { type: 'ex_charged', uid2: match.uid });
        }
        if (!dSel) dSel = this.engine.resolveStrikeCardSelection(aiPlayer, { type: 'charged' });
      } else if (aiPlayer.hand.length === 0) {
        dSel = this.engine.resolveStrikeCardSelection(aiPlayer, { type: 'wildswing' });
      } else {
        const oppPublic = publicInfoOf(humanPlayer);
        const readingPool = activeReadingKey ? aiPlayer.hand.filter(c => c.key === activeReadingKey) : [];
        const handPool = readingPool.length > 0 ? readingPool : aiPlayer.hand;
        const { selection } = chooseStrikeSelection({
          hand: handPool, myPos: aiPlayer.pos, oppPublic, iAmInitiator: false, rng: this.rng,
          samples: 100, buildExCardFn: (a, b) => this.engine.buildExCard(a, b),
          myBoostMods: this.engine.activeBoostMods(aiPlayer), randomness: this.randomness,
          myGaugeCount: this.engine.gaugeCount(aiPlayer), myExceeded: aiPlayer.exceeded,
          myCharacterKey: aiPlayer.characterKey, myEddiePos: aiPlayer.eddiePos,
          meFull: aiPlayer, turnNumber: this.engine.turn, oppKnownStrike: oppKnown,
        });
        dSel = this.engine.resolveStrikeCardSelection(aiPlayer, selection);
        if (!dSel && readingPool.length > 0) {
          dSel = this.engine.resolveStrikeCardSelection(aiPlayer, { type: 'hand', uid: readingPool[0].uid });
        }
      }
      if (!dSel && !this.engine.gameOver) {
        dSel = this.engine.resolveStrikeCardSelection(aiPlayer, { type: 'wildswing' });
      }
      if (dSel) {
        dSel.criticalPaid = this.aiDecideCritical(aiPlayer, humanPlayer, dSel.card, dSel.fromWildSwing, false);
        dSel.fuhaSpent = this.aiDecideFuhaSpend(aiPlayer, humanPlayer, dSel.card, dSel.fromWildSwing, false);
        dSel.kunaiMode = this.aiDecideKunaiSpend(aiPlayer, humanPlayer, dSel.card, dSel.fromWildSwing, false);
      }
      onDone(dSel);
    });
  }

  aiChooseDefense(aiPlayer, humanPlayer, oppStrikeSel = null) {
    const reading = this.engine.consumeReading();
    let dSel;
    if (aiPlayer.chargedCard) {
      const match = aiPlayer.hand.find(c => c.key === aiPlayer.chargedCard.key);
      if (match && aiPlayer.hand.length >= 3 && (aiPlayer.chargedCard.type !== 'ultra' || this.engine.canPayUltra(aiPlayer, aiPlayer.chargedCard))) {
        dSel = this.engine.resolveStrikeCardSelection(aiPlayer, { type: 'ex_charged', uid2: match.uid });
      }
      if (!dSel) dSel = this.engine.resolveStrikeCardSelection(aiPlayer, { type: 'charged' });
    } else if (this.engine.mustWildSwing(humanPlayer, aiPlayer)) {
      this.log(`Your Focus forces ${aiPlayer.name} to respond with a Wild Swing.`);
      dSel = this.engine.resolveStrikeCardSelection(aiPlayer, { type: 'wildswing' });
    } else if (reading && reading.boosterId === this.humanId) {
      const forcedCopies = aiPlayer.hand.filter(c => c.key === reading.cardKey);
      if (forcedCopies.length > 0) {
        const forced = forcedCopies[0];
        this.log(`${aiPlayer.name} is forced by Reading to defend with ${forced.name}.`);
        if (forcedCopies.length >= 2 && aiPlayer.hand.length >= 3) {
          const oppPublic = publicInfoOf(humanPlayer);
          const oppKnownStrike = (oppStrikeSel && oppStrikeSel.faceUp && !oppStrikeSel.fromWildSwing) ? oppStrikeSel : null;
          const { selection } = chooseStrikeSelection({
            hand: forcedCopies, myPos: aiPlayer.pos, oppPublic, iAmInitiator: false, rng: this.rng,
            samples: 64, buildExCardFn: (a, b) => this.engine.buildExCard(a, b),
            myBoostMods: this.engine.activeBoostMods(aiPlayer), randomness: this.randomness,
            myGaugeCount: this.engine.gaugeCount(aiPlayer), myExceeded: aiPlayer.exceeded,
            myCharacterKey: aiPlayer.characterKey, myEddiePos: aiPlayer.eddiePos,
            meFull: aiPlayer, turnNumber: this.engine.turn, oppKnownStrike,
          });
          if (selection && selection.type === 'ex') {
            dSel = this.engine.resolveStrikeCardSelection(aiPlayer, selection);
          }
        }
        if (!dSel) {
          dSel = this.engine.resolveStrikeCardSelection(aiPlayer, { type: 'hand', uid: forced.uid });
        }
      } else {
        this.log(`${aiPlayer.name} reveals their hand (no copy of the named card): ${aiPlayer.hand.map(c => c.name).join(', ') || '(empty)'}`);
        this.engine.recordHandReveal(aiPlayer);
      }
    }
    if (!dSel) {
      const oppPublic = publicInfoOf(humanPlayer);
      const oppKnownStrike = (oppStrikeSel && oppStrikeSel.faceUp && !oppStrikeSel.fromWildSwing) ? oppStrikeSel : null;
      if (aiPlayer.hand.length === 0) {
        dSel = this.engine.resolveStrikeCardSelection(aiPlayer, { type: 'wildswing' });
      } else {
        const { selection } = chooseStrikeSelection({
          hand: aiPlayer.hand, myPos: aiPlayer.pos, oppPublic, iAmInitiator: false, rng: this.rng,
          samples: 100, buildExCardFn: (a, b) => this.engine.buildExCard(a, b),
          myBoostMods: this.engine.activeBoostMods(aiPlayer), randomness: this.randomness,
          myGaugeCount: this.engine.gaugeCount(aiPlayer), myExceeded: aiPlayer.exceeded,
          myCharacterKey: aiPlayer.characterKey, myEddiePos: aiPlayer.eddiePos,
          meFull: aiPlayer, turnNumber: this.engine.turn, oppKnownStrike,
        });
        dSel = this.engine.resolveStrikeCardSelection(aiPlayer, selection);
      }
    }
    if (!dSel && !this.engine.gameOver) {
      // Selected card was rejected as invalid (e.g., Reading forced a Nagoriyuki
      // Special while Exceeded) — fall back to a legal Wild Swing rather than
      // treating a non-exhaustion null as game over.
      dSel = this.engine.resolveStrikeCardSelection(aiPlayer, { type: 'wildswing' });
    }
    if (!dSel) return null;
    // Season 5 set-time option on the CPU's defense (Jin's Innate is not
    // initiator-only) — resolves inline, see maybeAskSetTimeOption.
    this.maybeAskSetTimeOption(aiPlayer, humanPlayer, dSel.card, false, () => {});
    dSel.criticalPaid = this.aiDecideCritical(aiPlayer, humanPlayer, dSel.card, dSel.fromWildSwing, false);
    dSel.fuhaSpent = this.aiDecideFuhaSpend(aiPlayer, humanPlayer, dSel.card, dSel.fromWildSwing, false);
    dSel.kunaiMode = this.aiDecideKunaiSpend(aiPlayer, humanPlayer, dSel.card, dSel.fromWildSwing, false);
    return dSel;
  }

  aiDecideKunaiSpend(aiPlayer, opponent, card, fromWildSwing, iInitiated = true) {
    if (!this.engine.canSpendKunai(aiPlayer) || fromWildSwing || !card || card.alwaysMiss) return 'none';
    let mode = 'none';
    if (typeof chooseKunaiMode === 'function') {
      mode = chooseKunaiMode({
        player: aiPlayer,
        card,
        isInitiator: iInitiated,
        dist: this.engine.range(aiPlayer, opponent),
        oppPublic: publicInfoOf(opponent),
        myBoostMods: this.engine.activeBoostMods(aiPlayer),
        rng: this.rng,
        randomness: this.randomness,
      });
    } else {
      mode = aiPlayer.exceeded ? 'both' : ((aiPlayer.kunai || 0) >= 2 ? 'spd' : 'none');
    }
    const valid = aiPlayer.exceeded ? (mode === 'both' ? 'both' : 'none') : ((mode === 'pow' || mode === 'spd') ? mode : 'none');
    if (valid !== 'none' && this.engine.spendSetTimeKunai(aiPlayer)) return valid;
    return 'none';
  }

  aiDecideFuhaSpend(aiPlayer, opponent, card, fromWildSwing, iInitiated = true) {
    const char = CHARACTERS[aiPlayer.characterKey];
    const stored = (aiPlayer.fuhaCards || []).length;
    if (!char || !char.hasFuha || stored <= 0 || fromWildSwing || !card) return 0;
    const maxSpend = card.allowsExtraFuhaSpend ? stored : 1;
    let count = 0;
    if (typeof chooseFuhaSpendCount === 'function') {
      count = chooseFuhaSpendCount({
        player: aiPlayer,
        card,
        isInitiator: iInitiated,
        dist: this.engine.range(aiPlayer, opponent),
        oppPublic: publicInfoOf(opponent),
        myBoostMods: this.engine.activeBoostMods(aiPlayer),
        rng: this.rng,
        randomness: this.randomness,
      });
    } else if (card.allowsExtraFuhaSpend) {
      count = maxSpend;
    } else if (card.fuha || aiPlayer.exceeded || stored >= 2) {
      count = 1;
    }
    count = Math.max(0, Math.min(maxSpend, count | 0, stored));
    if (count > 0) this.engine.spendFuha(aiPlayer, count);
    return count;
  }

  aiDecideCritical(aiPlayer, opponent, card, fromWildSwing, iInitiated = true) {
    if ((iInitiated && this.pendingFreeCritical) || this.engine.hasFreeCriticalBoost(aiPlayer, card)) {
      if (iInitiated && this.pendingFreeCritical) this.pendingFreeCritical = false;
      return true;
    }
    if (!this.engine.canPayCritical(aiPlayer)) return false;
    const char = CHARACTERS[aiPlayer.characterKey];
    if (!aiPlayer.exceeded
        && this.engine.gaugeCount(aiPlayer) <= (char.exceedCost || 0)
        && opponent.life > 6) {
      return false;
    }
    const dist = this.engine.range(aiPlayer, opponent);
    const pay = chooseCriticalPayment({
      card, rng: this.rng, randomness: this.randomness,
      ownerCharacterKey: aiPlayer.characterKey, dist, fromWildSwing: !!fromWildSwing,
      oppPublic: publicInfoOf(opponent),
      myBoostMods: this.engine.activeBoostMods(aiPlayer),
      myExceeded: !!aiPlayer.exceeded,
      myGaugeCount: this.engine.gaugeCount(aiPlayer),
      myPos: aiPlayer.pos,
      myLife: aiPlayer.life,
      oppLife: opponent.life,
      iInitiated,
      player: aiPlayer,
    });
    if (pay) {
      const spent = this.engine.spendGauge(aiPlayer, 1);
      aiPlayer.discard.push(...spent);
    }
    return pay;
  }

  // ----- generator driver (Grasp / Block interactivity) -----
  driveStrikeGen(gen, sendVal) {
    let res = gen.next(sendVal);
    while (!res.done) {
      const req = res.value;
      if (req.playerId === this.humanId) {
        this.pendingGen = gen;
        const resolvingCard = (this.engine && this.engine._resolvingCards && this.engine._resolvingCards[req.playerId]) || null;
        // `chosen` is used by the yields that present a card picker (block_force);
        // harmless for the ones that don't.
        this.sel = { request: req, chosen: [], resolvingCard };
        if (req.type === 'grasp_move') {
          this._graspAmount = req.max != null ? req.max : 2;
          this._graspDir = req.forceDirection || 'retreat';
        }
        this.mode = req.type === 'grasp_move' ? 'grasp_choice'
          : req.type === 'hadoken_recycle' ? 'hadoken_recycle_choice'
          : req.type === 'ice_ball_cleanup_boost_choice' ? 'ice_ball_cleanup_boost_choice'
          : req.type === 'sustain_choice' ? 'sustain_choice'
          : req.type === 'sustain_choice_paid' ? 'sustain_choice_paid'
          : req.type === 'optional_gauge_spend' ? 'optional_gauge_spend_choice'
          : req.type === 'gauge_spend_scaling' ? 'gauge_spend_scaling_choice'
          : req.type === 'optional_retreat' ? 'optional_retreat_choice'
          : req.type === 'optional_force_spend_pow' ? 'optional_force_spend_pow_choice'
          : req.type === 'optional_kunai_spend' ? 'optional_kunai_spend_choice'
          : req.type === 'block_force' ? 'block_force_choice'
          : req.type === 'named_choice_effect' ? 'named_choice_effect'
          : req.type === 'may_exceed_choice' ? 'may_exceed_choice'
          : req.type === 'place_eddie' ? 'place_eddie_choice'
          : req.type === 'place_whirlwind' ? 'place_whirlwind_choice'
          : req.type === 'wind_enhanced_choice' ? 'wind_enhanced_choice'
          : req.type === 'altair_consume_whirlwind' ? 'altair_consume_whirlwind_choice'
          : req.type === 'scorpion_exceed_pull_choice' ? 'scorpion_exceed_pull_choice'
          : req.type === 'raiden_exceed_push_choice' ? 'raiden_exceed_push_choice'
          : req.type === 'self_move' ? 'self_move_choice'
          : req.type === 'zone_card_pick' ? 'zone_card_pick_choice'
          : req.type === 'nested_attack_select' ? 'nested_attack_select_choice'
          : req.type === 'wild_swing_validate' ? 'wild_swing_validate_choice'
          : (() => { throw new Error('driveStrikeGen: unhandled yield type ' + req.type); })();
        render();
        return;
      }
      // Board context for the AI's strike-resolution answers. Without it,
      // resolveAIStrikeRequest falls back to fixed constants (always push away at
      // maximum, always spend all the Force, always retreat) — answers that never look
      // at the board and are therefore a free read for a human who notices. The AI's
      // own hand is its own information; the opponent side is a publicInfoOf snapshot
      // and a sampled plausible hand, never their real cards (ai.js header invariant).
      const aiP = this.ai(), oppP = this.human();
      if (this._hasModernBridge()) {
        if (!this._isAsyncWorker() && typeof ModernWorkerBridge.resolveSync === 'function') {
          const wRes = ModernWorkerBridge.resolveSync({
            type: 'resolve_strike_yield',
            infoSet: this.engine.getInformationSet(aiP.id),
            request: req,
          });
          const answer = (wRes && wRes.payload && wRes.payload.answer !== undefined) ? wRes.payload.answer : undefined;
          res = gen.next(answer);
          continue;
        }
        const genId = ++this._cpuRequestGen;
        this.cpuThinking = true;
        ModernWorkerBridge.resolveStrikeYield(this.engine.getInformationSet(aiP.id), req).then((wRes) => {
          if (this._cpuRequestGen !== genId || this.engine.gameOver) return;
          this.cpuThinking = false;
          const answer = (wRes && wRes.payload && wRes.payload.answer !== undefined) ? wRes.payload.answer : undefined;
          this.driveStrikeGen(gen, answer);
        }).catch((err) => {
          if (this._cpuRequestGen !== genId) return;
          console.error('[ModernWorkerBridge] resolveStrikeYield failed; using local fallback:', err);
          this.cpuThinking = false;
          const oppPublicFallback = publicInfoOf(oppP, this.engine);
          const fallbackAnswer = req.type === 'self_move'
            ? this.aiChooseSelfMoveSpace(req, aiP, oppP)
            : resolveAIStrikeRequest(req, this.rng, this.randomness, {
                player: aiP,
                hand: aiP.hand,
                gauge: aiP.gauge,
                dist: this.engine.range(aiP, oppP),
                life: aiP.life,
                maxLife: aiP.maxLife,
                myPos: aiP.pos,
                oppPos: oppP.pos,
                boostMods: this.engine.activeBoostMods(aiP),
                characterKey: aiP.characterKey,
                myExceeded: !!aiP.exceeded,
                exceedCost: (CHARACTERS[aiP.characterKey] && CHARACTERS[aiP.characterKey].exceedCost) || 2,
                gaugeCount: this.engine.gaugeCount(aiP),
                myLife: aiP.life,
                oppLife: oppP.life,
                lethalEmergency: aiP.life <= 6 || oppP.life <= 6,
                cardPow: (this.engine._resolvingCards && this.engine._resolvingCards[aiP.id] && this.engine._resolvingCards[aiP.id].pow) || null,
                oppPublic: oppPublicFallback,
                oppBoostMods: boostModsFromKeys(oppPublicFallback.boostKeys),
                oppHandSample: sampleOpponentHand(oppPublicFallback, this.rng),
                boostsInPlay: aiP.boostsInPlay,
                deckCount: aiP.deck.length,
                reshuffleUsed: !!aiP.reshuffleUsed,
                handCount: aiP.hand.length,
                maxHandSize: this.engine.getMaxHandSize(aiP.characterKey),
                myBoostMods: this.engine.activeBoostMods(aiP),
                myCharacterKey: aiP.characterKey,
                myEddiePos: aiP.eddiePos,
                turnNumber: this.engine.turn,
              });
          this.driveStrikeGen(gen, fallbackAnswer);
        });
        return;
      }
      if (req.type === 'self_move') {
        const answer = this.aiChooseSelfMoveSpace(req, aiP, oppP);
        res = gen.next(answer);
        continue;
      }
      const oppPublicForReq = publicInfoOf(oppP);
      const answer = resolveAIStrikeRequest(req, this.rng, this.randomness, {
        hand: aiP.hand,
        gauge: aiP.gauge,
        dist: this.engine.range(aiP, oppP),
        myPos: aiP.pos,
        oppPos: oppP.pos,
        boostMods: this.engine.activeBoostMods(aiP),
        characterKey: aiP.characterKey,
        myExceeded: !!aiP.exceeded,
        exceedCost: (CHARACTERS[aiP.characterKey] && CHARACTERS[aiP.characterKey].exceedCost) || 2,
        gaugeCount: this.engine.gaugeCount(aiP),
        myLife: aiP.life,
        oppLife: oppP.life,
        lethalEmergency: aiP.life <= 6 || oppP.life <= 6,
        cardPow: (this.engine._resolvingCards && this.engine._resolvingCards[aiP.id] && this.engine._resolvingCards[aiP.id].pow) || null,
        oppPublic: oppPublicForReq,
        oppBoostMods: boostModsFromKeys(oppPublicForReq.boostKeys),
        oppHandSample: sampleOpponentHand(oppPublicForReq, this.rng),
        boostsInPlay: aiP.boostsInPlay,
        deckCount: aiP.deck.length,
        reshuffleUsed: !!aiP.reshuffleUsed,
        handCount: aiP.hand.length,
        maxHandSize: this.engine.getMaxHandSize(aiP.characterKey),
      });
      res = gen.next(answer);
    }
    this.pendingGen = null;
    this.pendingStrikeResult = res.value;
    this.hintText = null;  // a suggestion from before this exchange is stale now
    this.noteBeginnerDamage();
    // Screenshake trigger: a single hit landing for 5+ damage this exchange. Consumed
    // (and cleared) by render() the next time it runs, so it fires exactly once per
    // strike rather than replaying on every subsequent re-render while still on this
    // strike_result screen.
    this.shakeOnRender = !!(res.value && res.value.maxSingleHitDamage >= 5);
    const pauseAfter = (typeof UXSettings !== 'undefined' && !!UXSettings.get('pauseAfterStrike'));
    if (!pauseAfter) {
      this.beatIndex = Number.MAX_SAFE_INTEGER;
      if (typeof StrikePlaybackController !== 'undefined' && typeof document !== 'undefined') {
        if (this._aiTimer) {
          clearTimeout(this._aiTimer);
          this._aiTimer = null;
        }
        const shouldRunAiAfterPlayback = !this.engine.gameOver && this.engine.active === this.aiId;
        StrikePlaybackController.start(this.engine.lastStrikeInfo, () => {
          if (this._pendingAiCallback) {
            const cb = this._pendingAiCallback;
            this._pendingAiCallback = null;
            cb();
          } else if (shouldRunAiAfterPlayback && !this.engine.gameOver && this.mode === 'awaiting_action' && this.engine.active === this.aiId) {
            this.scheduleAITurn(180);
          }
        });
      } else if (typeof HitParticleEngine !== 'undefined' && HitParticleEngine.triggerStrikeReveal) {
        HitParticleEngine.triggerStrikeReveal(this.engine.lastStrikeInfo);
      }
      this.afterStrike(res.value);
      return;
    }
    this.mode = 'strike_result';
    this.mobilePanelTab = 'inspector';
    // Breakdown pacing: beginner mode reveals the resolution one beat at a time
    // (see render.js's `.breakdown`), so start from the first beat on every new
    // Strike; outside beginner mode render.js shows everything at once and this
    // index is simply ignored.
    this.beatIndex = this.beginner ? 1 : Number.MAX_SAFE_INTEGER;
    render();
    if (typeof StrikePlaybackController !== 'undefined' && typeof document !== 'undefined') {
      StrikePlaybackController.start(this.engine.lastStrikeInfo, null);
    }
  }
  resolveGraspChoice(amount, direction) { this.driveStrikeGen(this.pendingGen, { amount, direction }); }
  // Block's reactive Force-for-Armor now genuinely picks WHICH cards pay (same
  // shape as move_force_select/action_force_select) instead of taking hand[0]
  // repeatedly, which could silently eat the player's Ultra. Ultras count as 2
  // Force here like everywhere else.
  toggleBlockForceCard(uid) {
    const player = this.human();
    const chosen = this.sel.chosen = this.sel.chosen || [];
    const idx = chosen.indexOf(uid);
    if (idx !== -1) { chosen.splice(idx, 1); render(); return; }
    const card = player.hand.find(c => c.uid === uid);
    if (!card || this.engine.isFatalityCard(card)) return;
    chosen.push(uid);
    render();
  }
  confirmBlockForce() { this.driveStrikeGen(this.pendingGen, { uids: this.sel.chosen || [] }); }
  resolveHadokenRecycle(wantsRecycle) { this.driveStrikeGen(this.pendingGen, wantsRecycle); }
  resolveIceBallCleanupBoost(wantsBoost) { this.driveStrikeGen(this.pendingGen, !!wantsBoost); }
  resolveSustainChoice(wantsSustain) { this.driveStrikeGen(this.pendingGen, wantsSustain); }
  resolveSustainChoicePaid(wantsSustain) { this.driveStrikeGen(this.pendingGen, wantsSustain); }
  resolveOptionalGaugeSpend(wantsSpend) { this.driveStrikeGen(this.pendingGen, wantsSpend); }
  resolveGaugeSpendScaling(amount) { this.driveStrikeGen(this.pendingGen, amount); }
  resolveOptionalRetreat(wantsRetreat) { this.driveStrikeGen(this.pendingGen, wantsRetreat); }
  toggleForcePowCard(uid) {
    const req = this.sel && this.sel.request;
    if (!req) return;
    const player = this.human();
    const chosen = this.sel.chosen = this.sel.chosen || [];
    const idx = chosen.indexOf(uid);
    if (idx !== -1) {
      chosen.splice(idx, 1);
      render();
      return;
    }
    const card = this.engine.findCardInHandOrGauge(player, uid);
    if (!card || this.engine.isFatalityCard(card)) return;
    const currentForce = this.engine.sumForceValue(player, chosen);
    if (currentForce < (req.max || 0)) {
      chosen.push(uid);
    }
    render();
  }
  confirmForcePow() { this.driveStrikeGen(this.pendingGen, { uids: this.sel.chosen || [] }); }
  toggleScorpionPullCard(uid) {
    const player = this.human();
    const chosen = this.sel.chosen = this.sel.chosen || [];
    const idx = chosen.indexOf(uid);
    if (idx !== -1) {
      chosen.splice(idx, 1);
      render();
      return;
    }
    const card = this.engine.findCardInHandOrGauge(player, uid);
    if (!card || this.engine.isFatalityCard(card)) return;
    const currentForce = this.engine.sumForceValue(player, chosen);
    if (currentForce < 1) {
      chosen.push(uid);
    }
    render();
  }
  confirmScorpionExceedPull() {
    const player = this.human();
    const chosen = (this.sel && this.sel.chosen) || [];
    if (this.engine.sumForceValue(player, chosen) < 1) return;
    this.driveStrikeGen(this.pendingGen, { uids: chosen });
  }
  skipScorpionExceedPull() {
    this.driveStrikeGen(this.pendingGen, { uids: [] });
  }
  toggleRaidenPushCard(uid) {
    const player = this.human();
    const chosen = this.sel.chosen = this.sel.chosen || [];
    const idx = chosen.indexOf(uid);
    if (idx !== -1) {
      chosen.splice(idx, 1);
      render();
      return;
    }
    const card = this.engine.findCardInHandOrGauge(player, uid);
    if (!card || this.engine.isFatalityCard(card)) return;
    const currentForce = this.engine.sumForceValue(player, chosen);
    if (currentForce < 1) {
      chosen.push(uid);
    }
    render();
  }
  confirmRaidenExceedPush() {
    const player = this.human();
    const chosen = (this.sel && this.sel.chosen) || [];
    if (this.engine.sumForceValue(player, chosen) < 1) return;
    this.driveStrikeGen(this.pendingGen, { uids: chosen });
  }
  skipRaidenExceedPush() {
    this.driveStrikeGen(this.pendingGen, { uids: [] });
  }
  resolveOptionalForceSpendPow(n) { this.driveStrikeGen(this.pendingGen, n); }
  resolveOptionalKunaiSpend(n) { this.driveStrikeGen(this.pendingGen, Number(n) || 0); }
  resolveNamedChoiceEffect(key) { this.driveStrikeGen(this.pendingGen, key); }
  resolveMayExceedChoice(wantsExceed) { this.driveStrikeGen(this.pendingGen, wantsExceed); }
  // Zato-1's Normals: "After: You may place Eddie ..." — `pos` is a board space, or
  // null to decline (leaving Eddie exactly where he already was, in or out of play).
  resolvePlaceEddie(pos) { this.driveStrikeGen(this.pendingGen, pos == null ? null : Number(pos)); }
  resolvePlaceWhirlwind(pos) { this.driveStrikeGen(this.pendingGen, pos == null ? null : Number(pos)); }
  resolveWindEnhanced(wants) { this.driveStrikeGen(this.pendingGen, !!wants); }
  resolveAltairConsumeWhirlwind(wants) { this.driveStrikeGen(this.pendingGen, !!wants); }
  resolveSelfMoveChoice(pos) { this.driveStrikeGen(this.pendingGen, pos == null ? null : Number(pos)); }
  resolveZoneCardPick(uid) { this.driveStrikeGen(this.pendingGen, uid ? [uid] : []); }
  resolveNestedAttackSelect(uid) { this.driveStrikeGen(this.pendingGen, uid || null); }
  resolveWildSwingValidate(keep) { this.driveStrikeGen(this.pendingGen, keep !== false); }
  aiChooseSelfMoveSpace(req, aiP, oppP) {
    const spaces = Array.isArray(req.spaces) ? req.spaces : [];
    if (spaces.length === 0) return req.defaultSpace != null ? req.defaultSpace : aiP.pos;
    if (typeof ModernAI !== 'undefined' && ModernAI && typeof ModernAI.resolveStrikeYield === 'function') {
      try {
        const picked = ModernAI.resolveStrikeYield(this.engine, req, CHARACTERS);
        if (Number.isInteger(picked) && spaces.includes(picked)) return picked;
      } catch (_) {}
    }
    const startSide = aiP.pos < oppP.pos;
    const cardRange = req.cardRange;
    let best = req.defaultSpace != null && spaces.includes(req.defaultSpace) ? req.defaultSpace : spaces[0];
    let bestScore = -Infinity;
    for (const sp of spaces) {
      const dist = Math.abs(sp - oppP.pos);
      let sc = -Math.abs(sp - 4) * 0.25;
      if (req.timing === 'before' && cardRange) {
        sc += (dist >= cardRange[0] && dist <= cardRange[1]) ? 10 : -Math.abs(dist - cardRange[0]);
        if (req.prefersCrossUp && (sp < oppP.pos) !== startSide) sc += 3;
      } else {
        const char = CHARACTERS[aiP.characterKey] || {};
        const targetDist = (char.normalsRangeMinBonus || char.normalsRangeBonus) ? 3.5 : 1.5;
        sc -= Math.abs(dist - targetDist);
      }
      if (sc > bestScore) { bestScore = sc; best = sp; }
    }
    return best;
  }

  continueAfterStrikeResult() {
    if (this.mode !== 'strike_result') return;
    this.afterStrike(this.pendingStrikeResult);
  }

  toggleLastStrikeModal() {
    if (!this.engine || !this.engine.lastStrikeInfo) return;
    this.showLastStrikeModal = !this.showLastStrikeModal;
    render();
  }

  closeLastStrikeModal() {
    if (!this.showLastStrikeModal) return;
    this.showLastStrikeModal = false;
    render();
  }

  // ----- discard-to-7 (human) -----
  toggleDiscardChoice(uid) {
    const player = this.human();
    this.sel.chosen = this.sel.chosen || [];
    const idx = this.sel.chosen.indexOf(uid);
    if (idx !== -1) { this.sel.chosen.splice(idx, 1); render(); return; }
    const card = player.hand.find(c => c.uid === uid);
    if (!card || this.engine.isFatalityCard(card)) return;
    this.sel.chosen.push(uid);
    render();
  }
  confirmDiscardToSeven() {
    const player = this.human();
    const maxHand = this.engine.getMaxHandSize(player.characterKey);
    const discardableCount = player.hand.filter(c => !this.engine.isFatalityCard(c)).length;
    const need = Math.min(Math.max(0, player.hand.length - maxHand), discardableCount);
    const chosen = (this.sel.chosen || []).filter(uid => {
      const c = player.hand.find(x => x.uid === uid);
      return c && !this.engine.isFatalityCard(c);
    }).slice(0, need);
    const discarded = chosen.map(uid => this.engine.discardFromHand(player, uid)).filter(Boolean);
    if (discarded.length > 0) this.log(`You discard down to ${maxHand} cards: ${discarded.map(c => c.name).join(', ')}.`);
    if (player.hand.length > maxHand && player.hand.some(c => !this.engine.isFatalityCard(c))) { render(); return; }
    if (this.pendingNext !== undefined) { this.continueAfterStrikeDiscard(this.pendingNext); this.pendingNext = undefined; }
    else { this.maybeRevertOnNonStrikeEnd(player, true); this.passOrContinue(); }
  }

  // Cancel (see cards.js's GG_NORMALS/AXL header comments and maybeAskCancel's
  // comment for the full mechanic) — close to free value (another action for
  // 1 Gauge) but Gauge is also needed for Exceeding/Ultras/Criticals, so this
  // keeps a small reserve rather than blindly chaining away every point it
  // has. No richer resource-tradeoff lookahead here, same simplification
  // level as this file's other single-value heuristics.
  // C. Viper's Innate/Exceed, AI side: worth Striking right after a
  // Continuous Boost if the AI is actually holding something usable at the
  // current range — uses isEffectivelyInRange with activeBoostMods so Before-movers
  // and range-granting boosts are counted properly.
  aiWantsFollowupStrike(player, opp) {
    const dist = this.engine.range(player, opp);
    const boostMods = this.engine.activeBoostMods(player);
    return player.hand.some(c => isEffectivelyInRange(c, dist, boostMods) && (c.pow || 0) > 0);
  }

  aiShouldCancel(player, boostCard = null, cancelPlan = null) {
    if (typeof shouldAICancel === 'function') {
      return shouldAICancel({
        player,
        oppPublic: publicInfoOf(this.human()),
        boostCard,
        cancelPlan,
        dist: this.engine.range(player, this.human()),
        myBoostMods: this.engine.activeBoostMods(player),
        rng: this.rng,
      });
    }
    const char = CHARACTERS[player.characterKey];
    const reserve = player.exceeded ? 1 : Math.max(1, char.exceedCost);
    return this.engine.gaugeCount(player) > reserve;
  }

  aiChooseCancelMoveDirection(player, opp, moveAmount) {
    const dist = this.engine.range(player, opp);
    const boostMods = this.engine.activeBoostMods(player);
    if (typeof bestMoveTarget === 'function') {
      const res = bestMoveTarget(player.hand, dist, boostMods, player.characterKey, player.pos, opp.pos);
      const target = res && res.target;
      if (target != null) {
        if (target === dist) return 'stay';
        return target < dist ? 'advance' : 'retreat';
      }
    }
    return dist > (moveAmount || 1) + 1 ? 'advance' : 'retreat';
  }

  // Pick hand/gauge uids whose Force VALUE (Ultras = 2) covers `target`.
  // Delegates to pure MRV knapsack selector (pickForceCardsMRV in ai.js) so
  // Jack-O protects Gauge armory Continuous boosts, Happy Chaos protects 1G Ultras,
  // and last-copy cornerstones are preserved except in lethal emergencies.
  pickForceUidsForTarget(player, target, excludeUids, opts = {}) {
    if (target <= 0) return [];
    const opp = this.human();
    if (typeof pickForceCardsMRV === 'function') {
      return pickForceCardsMRV(player, target, excludeUids, {
        dist: opp ? this.engine.range(player, opp) : 2,
        lethalEmergency: player.life <= 6 || (opp ? opp.life <= 6 : false),
        ...opts,
      });
    }
    const excluded = excludeUids instanceof Set ? excludeUids
      : Array.isArray(excludeUids) ? new Set(excludeUids)
      : (excludeUids ? new Set([excludeUids]) : new Set());
    const pool = [...player.hand, ...player.gauge].filter(c => !excluded.has(c.uid));
    const twos = pool.filter(c => this.engine.forceValueOfCard(c) === 2);
    const ones = pool.filter(c => this.engine.forceValueOfCard(c) === 1);
    const chosen = [];
    const chosenSet = new Set();
    let remaining = target;
    for (const c of twos) { if (remaining >= 2) { chosen.push(c.uid); chosenSet.add(c.uid); remaining -= 2; } }
    for (const c of ones) { if (remaining >= 1) { chosen.push(c.uid); chosenSet.add(c.uid); remaining -= 1; } }
    if (remaining > 0) {
      for (const c of [...ones, ...twos]) {
        if (chosenSet.has(c.uid)) continue;
        chosen.push(c.uid);
        chosenSet.add(c.uid);
        remaining -= this.engine.forceValueOfCard(c);
        if (remaining <= 0) break;
      }
    }
    return remaining <= 0 ? chosen : null;
  }

  _resolveActionForceUids(player, action, need, excludeUids = null, opts = {}) {
    if (need <= 0) return [];
    const excluded = excludeUids instanceof Set ? excludeUids
      : Array.isArray(excludeUids) ? new Set(excludeUids)
      : (excludeUids ? new Set([excludeUids]) : new Set());
    if (action && Array.isArray(action.forceUids) && action.forceUids.length > 0) {
      const seen = new Set(excluded);
      const picked = [];
      let total = 0;
      for (const u of action.forceUids) {
        if (seen.has(u)) continue;
        const c = this.engine.findCardInHandOrGauge(player, u);
        if (c) {
          seen.add(u);
          picked.push(u);
          total += this.engine.forceValueOfCard(c);
        }
      }
      if (total >= need) return picked;
    }
    if (action && Array.isArray(action.forceCardKeys) && action.forceCardKeys.length > 0) {
      const seen = new Set(excluded);
      const picked = [];
      let total = 0;
      for (const entry of action.forceCardKeys) {
        const key = typeof entry === 'string' ? entry : entry.key;
        const zone = typeof entry === 'string' ? 'hand' : (entry.zone || 'hand');
        const arr = zone === 'gauge' ? player.gauge : player.hand;
        const match = arr && arr.find(c => c.key === key && !seen.has(c.uid));
        if (match) {
          seen.add(match.uid);
          picked.push(match.uid);
          total += this.engine.forceValueOfCard(match);
        }
      }
      if (total >= need) return picked;
    }
    return this.pickForceUidsForTarget(player, need, excludeUids, opts);
  }

  // M. Bison's action: "Add [up to N] card(s) from hand to Gauge, draw that many."
  // AI side of the needsHandToGaugeChoice flow — picks the lowest-POW cards (same
  // "weakest first" convention the AI's ChangeCards action already uses).
  aiRunHandToGaugeAction(player, preferredKeys = null) {
    const max = CHARACTERS[player.characterKey].action.maxHandToGauge(player);
    const n = Math.min(max, player.hand.length);
    if (n === 0) { this.aiFinishNonStrike(); return; }
    this.engine.startRound();
    const opp = this.human();
    const dist = this.engine.range(player, opp);
    const chosen = [];
    const usedUids = new Set();
    if (Array.isArray(preferredKeys) && preferredKeys.length > 0) {
      for (const k of preferredKeys) {
        if (chosen.length >= n) break;
        const match = player.hand.find(c => c.key === k && !usedUids.has(c.uid));
        if (match) {
          usedUids.add(match.uid);
          chosen.push(match);
        }
      }
    } else if (chosen.length < n) {
      const sorted = [...player.hand].filter(c => !usedUids.has(c.uid)).sort((a, b) => (
        computeForceDiscardCost(a, { player, zone: 'hand', dist, lethalEmergency: player.life <= 8 }) -
        computeForceDiscardCost(b, { player, zone: 'hand', dist, lethalEmergency: player.life <= 8 })
      ));
      for (const c of sorted) {
        if (chosen.length >= n) break;
        chosen.push(c);
      }
    }
    const moved = [];
    for (const targetCard of chosen) {
      const idx = player.hand.findIndex(c => c.uid === targetCard.uid);
      if (idx === -1) continue;
      const [card] = player.hand.splice(idx, 1);
      this.engine.consumeKnownHandKey(player, card.key);
      player.gauge.push(card);
      moved.push(card);
    }
    this.log(`CPU uses character action: adds ${moved.map(c => c.name).join(', ')} to Gauge, draws ${moved.length}.`);
    this.engine.draw(player, moved.length);
    this.aiFinishNonStrike();
    this.emitActionCallout(player.id, 'special', 'CHARACTER ACTION!', `+${moved.length} GAUGE · +${moved.length} CARD`);
  }

  aiRunHandToChargeAction(player, preferredUid = null) {
    if (player.chargedCard || player.hand.length === 0) { this.aiFinishNonStrike(); return; }
    const opp = this.human();
    const uid = (preferredUid && player.hand.some(c => c.uid === preferredUid))
      ? preferredUid
      : this.engine.chooseDefaultChargeCard(player, opp);
    if (!uid) { this.aiFinishNonStrike(); return; }
    this.engine.startRound();
    this.engine.setCardAsCharge(player, uid);
    this.aiFinishNonStrike();
    this.emitActionCallout(player.id, 'special', 'CHARGE PUNCH!', '1 CHARGED');
  }

  aiRunHandToFuhaAction(player, preferredUid = null) {
    if ((player.fuhaCards || []).length >= 3 || player.hand.length === 0) { this.aiFinishNonStrike(); return; }
    const opp = this.human();
    const uid = (preferredUid && player.hand.some(c => c.uid === preferredUid))
      ? preferredUid
      : this.engine.chooseDefaultFuhaCard(player, opp);
    if (!uid) { this.aiFinishNonStrike(); return; }
    this.engine.startRound();
    this.engine.addCardFromHandToFuha(player, uid);
    this.aiFinishNonStrike();
    this.emitActionCallout(player.id, 'special', 'STORE FUHA!', `FUHA ${player.fuhaCards.length}/3`);
  }

  // =================== AI TURN ===================
  runAITurn() {
    if (typeof ModernTrainer !== 'undefined' && ModernTrainer.preempt) {
      ModernTrainer.preempt('ai_turn');
    }
    if (this.engine.gameOver) { this.pendingAICancelPlan = null; this.mode = 'game_over'; render(); return; }
    const player = this.ai(), opp = this.human();
    const oppPublic = publicInfoOf(opp);
    let action = null;
    if (this.pendingAICancelPlan) {
      const plan = this.pendingAICancelPlan;
      this.pendingAICancelPlan = null;
      if (plan.secondBoostUid && player.hand.some(c => c.uid === plan.secondBoostUid)) {
        action = {
          type: 'boost',
          uid: plan.secondBoostUid,
          cancelPlan: plan.followUp ? { followUp: plan.followUp } : null,
        };
      } else if (plan.followUp === 'strike') {
        action = { type: 'strike' };
      } else if (plan.followUp === 'exceed' && this.engine.canExceed(player)) {
        action = { type: 'exceed' };
      }
    }
    if (!action && this._hasModernBridge()) {
      const reqPayload = {
        type: 'plan_neutral',
        infoSet: this.engine.getInformationSet(player.id),
        options: { tier: this.getCpuTier(), seed: this._nextCpuSeed() },
      };
      if (!this._isAsyncWorker() && typeof ModernWorkerBridge.resolveSync === 'function') {
        const res = ModernWorkerBridge.resolveSync(reqPayload);
        const chosen = (res && res.payload && res.payload.chosenAction) ? res.payload.chosenAction : { type: 'prepare' };
        this._executeCpuAction(chosen);
        return;
      }
      const gen = ++this._cpuRequestGen;
      this.cpuThinking = true;
      render();
      ModernWorkerBridge.planNeutral(reqPayload.infoSet, reqPayload.options).then((res) => {
        if (this._cpuRequestGen !== gen || this.engine.gameOver) return;
        this.cpuThinking = false;
        const chosen = (res && res.payload && res.payload.chosenAction) ? res.payload.chosenAction : { type: 'prepare' };
        this._executeCpuAction(chosen);
      }).catch((err) => {
        if (this._cpuRequestGen !== gen || this.engine.gameOver) return;
        console.error('[ModernWorkerBridge] planNeutral failed; using local fallback:', err);
        this.cpuThinking = false;
        const fallbackAct = chooseAction({ me: player, mePublicFull: player, oppPublic, canExceed: this.engine.canExceed(player), rng: this.rng, randomness: this.randomness, myBoostMods: this.engine.activeBoostMods(player), turnNumber: this.engine.turn });
        this._executeCpuAction(fallbackAct || { type: 'prepare' });
      });
      return;
    }
    if (!action) {
      action = chooseAction({ me: player, mePublicFull: player, oppPublic, canExceed: this.engine.canExceed(player), rng: this.rng, randomness: this.randomness, myBoostMods: this.engine.activeBoostMods(player), turnNumber: this.engine.turn });
    }
    this._executeCpuAction(action);
  }

  _executeCpuAction(action) {
    const player = this.ai(), opp = this.human();
    const oppPublic = publicInfoOf(opp);

    if (action.type === 'strike') { this.aiInitiateStrike(); return; }
    if (action.type === 'exceed') {
      this.engine.startRound();
      const res = this.engine.doExceed(player, { deferHandToGauge: true });
      if (this.engine.usesWhirlwind(player) && !this.engine.gameOver) {
        const dir = opp.pos >= player.pos ? 1 : -1;
        this.engine.applyExceedWhirlwind(player, opp, action.exceedWhirlwind || { kind: 'place', space: this.engine.clampPos(player.pos + dir) });
      }
      const charName = (CHARACTERS[player.characterKey] && CHARACTERS[player.characterKey].name || '').toUpperCase();
      if (res.mayHandToGauge && player.hand.length > 0) {
        let pickUid = null;
        if (action.handToGaugeKey) {
          const match = player.hand.find(c => c.key === action.handToGaugeKey);
          if (match) pickUid = match.uid;
        } else if (action.handToGaugeKey !== null && action.handToGaugeUid !== null && (player.hand.length >= 4 || (player.hand.length >= 3 && (player.gauge || []).length === 0))) {
          const dist = this.engine.range(player, opp);
          if (typeof pickForceCardsMRV === 'function') {
            const picked = pickForceCardsMRV({ ...player, gauge: [] }, 1, [], { dist, lethalEmergency: player.life <= 6 });
            if (Array.isArray(picked) && picked.length > 0) pickUid = picked[0];
          }
          if (!pickUid && player.hand[0]) pickUid = player.hand[0].uid;
        }
        const idx = pickUid ? player.hand.findIndex(c => c.uid === pickUid) : -1;
        if (idx !== -1) {
          const [card] = player.hand.splice(idx, 1);
          player.gauge.push(card);
          this.engine.consumeKnownHandKey(player, card.key);
          this.log(`CPU adds ${card.name} to Gauge (Exceeded ${CHARACTERS[player.characterKey].name}).`, 'gauge', player.id);
        }
      }
      // Follow through on a real "you may Strike/act immediately upon Exceeding"
      // bonus (Anji/May's onExceed mayStrike, M. Bison's onExceed mayAction) — a
      // pre-existing gap: this branch used to ignore doExceed's return value
      // entirely, so the AI never took this follow-up even though the human-side
      // actionExceed() already did.
      if (res.mayDiscardToFuha > 0 && player.discard.length > 0 && (player.fuhaCards || []).length < 3) {
        const cap = Math.min(res.mayDiscardToFuha, 3 - (player.fuhaCards || []).length);
        const uids = player.discard.slice(-cap).map(c => c.uid);
        this.engine.addDiscardCardsToFuha(player, uids, cap);
      }
      if (res.mayStrike) {
        let wantsExceedStrike;
        if (typeof action.followUpStrike === 'boolean') {
          wantsExceedStrike = action.followUpStrike;
        } else {
          const dist = this.engine.range(player, opp);
          const mods = this.engine.activeBoostMods(player);
          const inRangeCount = player.hand.filter(c => isEffectivelyInRange(c, dist, mods, player.characterKey, player.exceeded)).length;
          const strikeVal = inRangeCount > 0 ? quickBestStrikeValue({
            hand: player.hand, myPos: player.pos, oppPublic, rng: this.rng,
            myBoostMods: mods, myExceeded: !!player.exceeded, myCharacterKey: player.characterKey, samples: 12,
          }) : -1;
          wantsExceedStrike = inRangeCount > 0 && (strikeVal > -0.25 || certainLethal({ mePublicFull: player, oppPublic, dist, myBoostMods: mods, rng: this.rng }));
        }
        if (wantsExceedStrike) {
          this.emitActionCallout(player.id, 'exceed', 'EXCEED!', charName);
          this.aiInitiateStrike();
          return;
        }
      }
      if (res.mayAction && action.followUpAction !== false) {
        const char = CHARACTERS[player.characterKey];
        if (char && char.action && char.action.needsHandToChargeChoice && !player.chargedCard && player.hand.length > 0) {
          const cKey = action.chargeCardKey || action.chargeKey || null;
          const cUid = action.chargeUid || (cKey && (player.hand.find(c => c.key === cKey) || {}).uid) || null;
          this.emitActionCallout(player.id, 'exceed', 'EXCEED!', charName);
          this.aiRunHandToChargeAction(player, cUid);
          return;
        }
        if (char && char.action && char.action.needsHandToGaugeChoice && player.hand.length >= 1) {
          this.emitActionCallout(player.id, 'exceed', 'EXCEED!', charName);
          this.aiRunHandToGaugeAction(player, Array.isArray(action.handToGaugeKeys) ? action.handToGaugeKeys : null);
          return;
        }
      }
      this.aiFinishNonStrike();
      this.emitActionCallout(player.id, 'exceed', 'EXCEED!', charName);
      return;
    }
    if (action.type === 'burst') {
      this.engine.startRound();
      let targetBoostUid = action.boostUid;
      if (
        (!targetBoostUid || !player.boostsInPlay.some(b => b && b.card && b.card.uid === targetBoostUid)) &&
        action.cardKey
      ) {
        const match = player.boostsInPlay.find(b => b && b.card && b.card.key === action.cardKey);
        if (match && match.card) targetBoostUid = match.card.uid;
      }
      this.engine.useBurstAction(player, targetBoostUid);
      this.aiFinishNonStrike();
      this.emitActionCallout(player.id, 'burst', 'BURST!', 'EXTRA ACTIONS');
      return;
    }
    if (action.type === 'discard_opp_boost') {
      let targetList = null, target = null;
      for (const list of [opp.boostsInPlay, player.boostsInPlay]) {
        const found = list.find(b =>
          b && b.card && b.ownerId !== player.id &&
          (b.card.uid === action.boostUid || b.card.key === action.cardKey) &&
          b.card.boost && b.card.boost.oppSpendForceToDiscard
        );
        if (found) { targetList = list; target = found; break; }
      }
      const cost = target ? (target.card.boost.oppSpendForceToDiscard || 2) : 2;
      const uids = target ? this.engine._resolveForceUidsForNeutral(player, cost, action, null, { afterEndTurnDraw: true }) : null;
      if (target && targetList && uids) {
        this.engine.startRound();
        this.engine.payForceFromHandOrGauge(player, uids, `discarding ${target.card.name}`);
        const idx = targetList.indexOf(target);
        if (idx !== -1) {
          targetList.splice(idx, 1);
          const owner = (target.ownerId && this.engine.P(target.ownerId)) || opp;
          owner.discard.push(target.card);
          this.engine.logMsg(`${player.name} spends ${cost} Force to discard ${target.card.name}.`, 'boost', player.id);
        }
        this.aiFinishNonStrike();
        this.emitActionCallout(player.id, 'boost', 'DISCARD BOOST', target.card.name.toUpperCase());
        return;
      }
      this.engine.startRound();
      this.engine.draw(player, 1);
      this.aiFinishNonStrike();
      return;
    }
    if (action.type === 'action') {
      const char = CHARACTERS[player.characterKey];
      if (!char.action || (char.action.normalOnly && player.exceeded)) { this.aiFinishNonStrike(); return; }
      if (char.action.needsHandToChargeChoice) {
        const key = action.chargeCardKey || action.chargeKey || null;
        const uid = action.uid || action.chargeUid || (key && (player.hand.find(c => c.key === key) || {}).uid) || null;
        this.aiRunHandToChargeAction(player, uid);
        return;
      }
      if (char.action.needsHandToFuhaChoice) {
        const key = action.fuhaCardKey || action.fuhaKey || null;
        const uid = action.uid || action.fuhaUid || (key && (player.hand.find(c => c.key === key) || {}).uid) || null;
        this.aiRunHandToFuhaAction(player, uid);
        return;
      }
      if (char.action.needsHandToGaugeChoice) {
        this.aiRunHandToGaugeAction(player, Array.isArray(action.handToGaugeKeys) ? action.handToGaugeKeys : null);
        return;
      }
      if (char.action.needsDeckLook) {
        this.engine.startRound();
        const peeked = this.engine.peekTopN(player, char.action.needsDeckLook);
        if (peeked.length) {
          const mods = this.engine.activeBoostMods(player);
          const oppPublic = publicInfoOf(opp);
          const keyPick = action.deckLookKey ? peeked.find(c => c.key === action.deckLookKey) : null;
          const best = keyPick || chooseDeckLookDraw({ player, oppPublic, peeked, boostMods: mods }) || peeked[0];
          this.engine.resolveDeckLookChoice(player, opp, peeked, best.uid, 'draw');
          this.log(`CPU uses its Innate action: looks at the top ${peeked.length} cards and draws one.`);
        }
        this.aiFinishNonStrike();
        this.emitActionCallout(player.id, 'special', (typeof charActionLabel === 'function' ? charActionLabel(player) : 'CHARACTER ACTION').replace(/\.$/, '').toUpperCase(), 'INNATE ACTION');
        return;
      }
      const actionCost = this.engine.actionForceCostFor(player);
      if (actionCost > 0) {
        const uids = this._resolveActionForceUids(player, action, actionCost, null, { afterEndTurnDraw: true });
        if (!uids) { this.aiFinishNonStrike(); return; } // can't pay exactly — skip the action this turn
        this.engine.startRound();
        this.engine.payForceFromHandOrGauge(player, uids, "CPU's character action");
      } else {
        this.engine.startRound();
      }
      const actionParam = action.galsiaAction || (action.targetSpace != null ? action.targetSpace : (action.steps != null ? action.steps : action.direction));
      const res = char.action.resolve(this.engine, player, opp, actionParam) || {};
      const aiActionLbl = (typeof charActionLabel === 'function' ? charActionLabel(player) : 'CHARACTER ACTION').replace(/\.$/, '').toUpperCase();
      const paramLbl = typeof actionParam === 'number'
        ? ((char.action && (char.action.needsAdjacentSpace || char.action.needsGalsiaAction)) ? `SPACE ${actionParam + 1}` : `ADVANCE ${actionParam}`)
        : (actionParam === 'upgrade' && char.action && char.action.needsGalsiaAction
          ? 'UPGRADE + DRAW 1'
          : (actionParam ? String(actionParam).toUpperCase() : 'CHARACTER ACTION'));
      this.log(`CPU uses character action.`);
      // Mandatory Strike triggered by character actions (Baiken, Faust, Giovanna, I-No, Jack-O, Blanka cross-up):
      if (res && res.triggersStrike) {
        player.turnState.actionStrikeThisTurn = true;
        this.emitActionCallout(player.id, 'special', aiActionLbl, 'TRIGGERS STRIKE');
        this.aiInitiateStrike();
        return;
      }
      // Check if the action's result allows an optional follow-up Strike (Ken's Exceeded action).
      if (res && res.mayStrike) {
        let wantsActionStrike;
        if (typeof action.followUpStrike === 'boolean') {
          wantsActionStrike = action.followUpStrike;
        } else {
          const dist = this.engine.range(player, opp);
          const mods = this.engine.activeBoostMods(player);
          const inRangeCount = player.hand.filter(c => isEffectivelyInRange(c, dist, mods, player.characterKey, player.exceeded)).length;
          const strikeVal = inRangeCount > 0 ? quickBestStrikeValue({
            hand: player.hand, myPos: player.pos, oppPublic, rng: this.rng,
            myBoostMods: mods, myExceeded: !!player.exceeded, myCharacterKey: player.characterKey, samples: 12,
          }) : -1;
          wantsActionStrike = inRangeCount > 0 && (strikeVal > -0.25 || certainLethal({ mePublicFull: player, oppPublic, dist, myBoostMods: mods, rng: this.rng }));
        }
        if (wantsActionStrike) {
          this.emitActionCallout(player.id, 'special', aiActionLbl, paramLbl);
          this.aiInitiateStrike();
          return;
        }
      }
      this.aiFinishNonStrike();
      this.emitActionCallout(player.id, 'special', aiActionLbl, paramLbl);
      return;
    }
    if (action.type === 'changecards') {
      this.engine.startRound();
      const distForCC = this.engine.range(player, opp);
      const modsForCC = this.engine.activeBoostMods(player);
      const char = CHARACTERS[player.characterKey];
      let uids = [];
      const candidateUids = Array.isArray(action.uids) && action.uids.length > 0
        ? action.uids
        : (Array.isArray(action.forceUids) && action.forceUids.length > 0 ? action.forceUids : null);
      if (candidateUids) {
        const seen = new Set();
        for (const u of candidateUids) {
          if (seen.has(u)) continue;
          if (this.engine.findCardInHandOrGauge(player, u)) {
            seen.add(u);
            uids.push(u);
          }
        }
      }
      if (uids.length === 0 && Array.isArray(action.forceCardKeys) && action.forceCardKeys.length > 0) {
        const seen = new Set();
        for (const entry of action.forceCardKeys) {
          const key = typeof entry === 'string' ? entry : entry.key;
          const zone = typeof entry === 'string' ? 'hand' : (entry.zone || 'hand');
          const arr = zone === 'gauge' ? player.gauge : player.hand;
          const match = arr && arr.find(c => c.key === key && !seen.has(c.uid));
          if (match) {
            seen.add(match.uid);
            uids.push(match.uid);
          }
        }
      }
      if (uids.length === 0) {
        const targetN = Math.max(1, Math.min(action.n || action.count || 1, player.hand.length + player.gauge.length));
        if (typeof chooseChangeCardsUids === 'function') {
          uids = chooseChangeCardsUids(player, targetN, distForCC, modsForCC, oppPublic);
        } else {
          const sorted = [...player.hand].sort((a, b) => (
            computeForceDiscardCost(a, { player, zone: 'hand', dist: distForCC, lethalEmergency: player.life <= 8, afterEndTurnDraw: true }) -
            computeForceDiscardCost(b, { player, zone: 'hand', dist: distForCC, lethalEmergency: player.life <= 8, afterEndTurnDraw: true })
          ));
          uids = sorted.slice(0, Math.min(targetN, player.hand.length)).map(c => c.uid);
          if (char && char.changeCardsForceBonus && player.gauge.length > 0) uids.push(player.gauge[0].uid);
        }
      }
      const res = this.engine.performChangeCards(player, uids);
      this.log(`CPU changes cards: spends ${res.forceValue} Force (${res.spent.map(c => c.name).join(', ')}), draws ${res.drawn}.`);
      if (res.spentFromGauge > 0 && char && char.mayStrikeAfterChangeCards && char.mayStrikeAfterChangeCards(player)) {
        let wantsCcStrike;
        if (typeof action.followUpStrike === 'boolean') {
          wantsCcStrike = action.followUpStrike;
        } else {
          const dist = this.engine.range(player, opp);
          const mods = this.engine.activeBoostMods(player);
          const canReach = player.hand.some(c => isEffectivelyInRange(c, dist, mods, player.characterKey, player.exceeded));
          const strikeVal = canReach ? quickBestStrikeValue({
            hand: player.hand, myPos: player.pos, oppPublic, rng: this.rng,
            myBoostMods: mods, myExceeded: !!player.exceeded, myCharacterKey: player.characterKey, samples: 12,
          }) : -1;
          wantsCcStrike = canReach && (strikeVal > -0.25 || certainLethal({ mePublicFull: player, oppPublic, dist, myBoostMods: mods, rng: this.rng }));
        }
        if (wantsCcStrike) {
          this.emitActionCallout(player.id, 'changecards', `CHANGE CARDS ×${res.drawn}`, `${res.forceValue} FORCE`);
          this.aiInitiateStrike();
          return;
        }
      }
      this.aiFinishNonStrike();
      this.emitActionCallout(player.id, 'changecards', `CHANGE CARDS ×${res.drawn}`, `${res.forceValue} FORCE`);
      return;
    }
    if (action.type === 'move') {
      const char = CHARACTERS[player.characterKey];
      if (Number.isInteger(action.targetSpace)) {
        const targetSpace = action.targetSpace;
        const movingTowardOpp = (player.pos < opp.pos && targetSpace > player.pos) || (player.pos > opp.pos && targetSpace < player.pos);
        const dir = movingTowardOpp ? 'advance' : (targetSpace !== player.pos ? 'retreat' : null);
        if (dir) {
          const crossed = (player.pos < opp.pos && targetSpace > opp.pos) || (player.pos > opp.pos && targetSpace < opp.pos);
          const steps = Math.abs(targetSpace - player.pos) - (crossed ? 1 : 0);
          player._tailwindUsedThisAction = false;
          const tw = this.engine.paidMoveCostWithTailwind(player, opp, dir, steps);
          const force = tw.force;
          const uids = this._resolveActionForceUids(player, action, force, null, { afterEndTurnDraw: true });
          if (uids && steps > 0) {
            this.engine.startRound();
            this.engine.payForceFromHandOrGauge(player, uids, "CPU's Move");
            if (tw.tailwind) player._tailwindUsedThisAction = true;
            if (dir === 'advance') this.engine.advanceSelfPaid(player, opp, steps);
            else this.engine.retreatSelfPaid(player, opp, steps);
            this.log(`CPU moves (${dir}).`, 'move', this.aiId, { amount: steps });
            const wantsPassThrough = typeof action.followUpStrike === 'boolean'
              ? action.followUpStrike
              : this.aiWantsFollowupStrike(player, opp);
            if (dir === 'advance' && player._lastPaidMoveCrossed && !this.engine.gameOver && char && char.mayStrikeOnMovePassThrough && char.mayStrikeOnMovePassThrough(player) && wantsPassThrough) {
              this.emitActionCallout(player.id, 'move', `ADVANCE ×${steps}`, 'PASS-THROUGH STRIKE');
              this.aiInitiateStrike();
              return;
            }
            this.aiFinishNonStrike();
            this.emitActionCallout(player.id, 'move', `${dir === 'advance' ? 'ADVANCE' : 'RETREAT'} ×${steps}`, `${force} FORCE`);
            return;
          }
        }
      }
      const dist = this.engine.range(player, opp);
      const dir = dist > action.target ? 'advance' : (dist < action.target ? 'retreat' : null);
      let movedSteps = 0;
      let movedForce = 0;
      if (dir) {
        const max = this.engine.maxUsefulSpaces(player, opp, dir);
        const pool = [...player.hand, ...player.gauge];
        const payCapacity = pool.reduce((s, c) => s + this.engine.forceValueOfCard(c), 0);
        const desired = Math.min(max, Math.abs(dist - action.target));
        // Try the biggest distance first, backing off until we find one whose Force
        // cost can be paid EXACTLY (Ultras are worth 2, so not every total is reachable).
        for (let d = desired; d > 0; d--) {
          const force = dir === 'advance' ? this.engine.simulateAdvance(player.pos, opp.pos, d, player).force : d;
          if (force > payCapacity) continue;
          const uids = this.pickForceUidsForTarget(player, force, null, { afterEndTurnDraw: true });
          if (uids) {
            this.engine.startRound();
            this.engine.payForceFromHandOrGauge(player, uids, "CPU's Move");
            if (dir === 'advance') this.engine.advanceSelfPaid(player, opp, d);
            else this.engine.retreatSelfPaid(player, opp, d);
            this.log(`CPU moves (${dir}).`, 'move', this.aiId, { amount: d });
            movedSteps = d;
            movedForce = force;
            break;
          }
        }
      }
      if (dir === 'advance' && movedSteps > 0 && player._lastPaidMoveCrossed && !this.engine.gameOver && char && char.mayStrikeOnMovePassThrough && char.mayStrikeOnMovePassThrough(player) && this.aiWantsFollowupStrike(player, opp)) {
        this.emitActionCallout(player.id, 'move', `ADVANCE ×${movedSteps}`, 'PASS-THROUGH STRIKE');
        this.aiInitiateStrike();
        return;
      }
      this.aiFinishNonStrike();
      if (movedSteps > 0) {
        this.emitActionCallout(player.id, 'move', `${dir === 'advance' ? 'ADVANCE' : 'RETREAT'} ×${movedSteps}`, `${movedForce} FORCE`);
      }
      return;
    }
    if (action.type === 'boost' && player.hand.length > 0) {
      const card = (action.uid ? player.hand.find(c => c.uid === action.uid) : null)
        || (action.cardKey ? player.hand.find(c => c.key === action.cardKey) : null)
        || player.hand[0];
      const need = this.engine.cardBoostForce(card);
      const excludeBoostUids = action.cancelPlan && action.cancelPlan.secondBoostUid
        ? [card.uid, action.cancelPlan.secondBoostUid]
        : card.uid;
      const endsTurnWithDraw = !(card.boost && (card.boost.bonusAction || card.boost.triggersStrike)) && !action.cancel && !action.cancelPlan;
      const uids = need > 0 ? this._resolveActionForceUids(player, action, need, excludeBoostUids, { afterEndTurnDraw: endsTurnWithDraw }) : [];
      if (uids) {
        const bc = action.boostChoice && typeof action.boostChoice === 'object' ? action.boostChoice : null;
        let namedKey = null, namedRange = null, targetBoostUid = null, pushPullDirection = null, moveDirection = null, bonusForceUids = null, eddieSpace = null, handToGaugeUid = undefined, advanceSteps = undefined, teleportSpace = undefined, oppDiscardUid = null, poisonCloudSpaces = undefined, galsiaSpace = undefined, lifeSpendForDraw = undefined, gaugeOrMoveChoice = undefined, whirlwindChoice = undefined, whirlwindDelta = undefined;
        const choiceKind = card.boost.choice && card.boost.choice.kind;
        if (choiceKind === 'card_name') {
          namedKey = (bc && typeof bc.namedCardKey === 'string' && bc.namedCardKey)
            ? bc.namedCardKey
            : chooseNamedCardKey({
                oppPublic, pool: this.opponentUniqueKeys(opp.characterKey), rng: this.rng,
                randomness: this.randomness, mode: 'discard', me: player,
                myBoostMods: this.engine.activeBoostMods(player), excludeUid: card.uid,
              });
        } else if (choiceKind === 'normal_name') {
          namedKey = (bc && typeof bc.namedCardKey === 'string' && bc.namedCardKey)
            ? bc.namedCardKey
            : chooseNamedCardKey({
                oppPublic, pool: (CHARACTERS[opp.characterKey].normals || NORMALS).map(c => c.key), rng: this.rng,
                randomness: this.randomness, mode: 'force_normal', me: player,
                myBoostMods: this.engine.activeBoostMods(player), excludeUid: card.uid,
              });
        } else if (choiceKind === 'range_name') {
          namedRange = (bc && typeof bc.namedRange === 'number')
            ? bc.namedRange
            : chooseRangeToName({ rng: this.rng, randomness: this.randomness, oppPublic: publicInfoOf(opp) });
        }
        else if (choiceKind === 'boost_target') {
          if (bc && (bc.targetBoostUid || bc.targetBoostKey)) {
            const allowSelf = !!(card.boost.discardsAnyContinuousBoost || (card.boost.choice && card.boost.choice.includeSelf));
            const matchOpp = opp.boostsInPlay.find(b => b.card && (b.card.uid === bc.targetBoostUid || b.card.key === bc.targetBoostKey));
            const matchSelf = allowSelf ? player.boostsInPlay.find(b => b.card && (b.card.uid === bc.targetBoostUid || b.card.key === bc.targetBoostKey)) : null;
            if (matchOpp) targetBoostUid = matchOpp.card.uid;
            else if (matchSelf) targetBoostUid = matchSelf.card.uid;
          }
          if (!targetBoostUid) {
            const boostCtx = {
              hand: player.hand,
              dist: this.engine.range(player, opp),
              boostMods: this.engine.activeBoostMods(player),
              myCharacterKey: player.characterKey,
              myExceeded: !!player.exceeded,
              oppPublic,
            };
            const bestKey = chooseBoostTargetToDiscard({ oppBoostsInPlayKeys: oppPublic.boostKeys, rng: this.rng, randomness: this.randomness, context: boostCtx });
            const entry = bestKey ? opp.boostsInPlay.find(b => b.card.key === bestKey) : null;
            if (entry) targetBoostUid = entry.card.uid;
            else if ((card.boost.discardsAnyContinuousBoost || (card.boost.choice && card.boost.choice.includeSelf)) && player.boostsInPlay.length > 0) {
              targetBoostUid = chooseSelfBoostToDiscard({ player, dist: boostCtx.dist, oppPublic, boostMods: boostCtx.boostMods });
            }
          }
        } else if (choiceKind === 'push_pull') {
          pushPullDirection = (bc && (bc.pushPullDirection === 'push' || bc.pushPullDirection === 'pull'))
            ? bc.pushPullDirection
            : chooseBoostPushPullDirection({
                player,
                oppPublic,
                card,
                boostMods: this.engine.activeBoostMods(player),
              });
        } else if (choiceKind === 'optional_opp_move') {
          const dir = (card.boost.choice && card.boost.choice.direction) || 'push';
          pushPullDirection = (bc && (bc.pushPullDirection === 'skip' || bc.pushPullDirection === 'push' || bc.pushPullDirection === 'pull'))
            ? bc.pushPullDirection
            : dir;
        } else if (choiceKind === 'direction') {
          moveDirection = (bc && (bc.moveDirection === 'advance' || bc.moveDirection === 'retreat'))
            ? bc.moveDirection
            : chooseBoostMoveDirection({
                player,
                oppPublic,
                card,
                boostMods: this.engine.activeBoostMods(player),
              });
        } else if (choiceKind === 'optional_hand_to_gauge') {
          const excludeSet = new Set([card.uid, ...uids]);
          const remaining = player.hand.filter(c => !excludeSet.has(c.uid));
          if (bc && ('handToGaugeUid' in bc || 'handToGaugeKey' in bc)) {
            if (bc.handToGaugeUid === null && !bc.handToGaugeKey) {
              handToGaugeUid = null;
            } else {
              const match = remaining.find(c => c.uid === bc.handToGaugeUid || c.key === bc.handToGaugeKey);
              handToGaugeUid = match ? match.uid : null;
            }
          } else {
            const needForExceed = !player.exceeded && player.gauge.length < this.engine.exceedCostFor(player);
            if (remaining.length >= 4 || (needForExceed && remaining.length >= 1) || (player.gauge.length === 0 && remaining.length >= 2)) {
              let pickUid = null;
              if (typeof pickForceCardsMRV === 'function') {
                const picked = pickForceCardsMRV({ ...player, gauge: [] }, 1, [...excludeSet], { dist: this.engine.range(player, opp) });
                if (Array.isArray(picked) && picked.length > 0) pickUid = picked[0];
              }
              handToGaugeUid = pickUid || remaining[0].uid;
            } else {
              handToGaugeUid = null;
            }
          }
        } else if (choiceKind === 'eddie_space') {
          const validEddieSpaces = this.engine.eddiePlacementSpaces(player, card, true);
          if (bc && typeof bc.eddieSpace === 'number' && validEddieSpaces.includes(bc.eddieSpace)) {
            eddieSpace = bc.eddieSpace;
          } else {
            eddieSpace = chooseEddieSpace({
              spaces: validEddieSpaces,
              opponentPos: opp.pos, selfPos: player.pos,
              handRanges: player.hand.filter(c => c.range).map(c => ({ min: c.range[0], max: c.range[1] })),
              rng: this.rng, randomness: this.randomness,
            });
          }
        } else if (choiceKind === 'whirlwind_scouter') {
          if (bc && bc.whirlwindChoice) {
            whirlwindChoice = bc.whirlwindChoice;
            if (bc.whirlwindDelta != null) whirlwindDelta = bc.whirlwindDelta;
          } else {
            const dirToOpp = opp.pos >= player.pos ? 1 : -1;
            if (player.whirlwindPos == null) {
              whirlwindChoice = 'place';
            } else {
              const targetAhead = this.engine.clampPos(player.pos + dirToOpp);
              const delta = Math.max(-2, Math.min(2, targetAhead - player.whirlwindPos));
              if (delta !== 0) {
                whirlwindChoice = 'move';
                whirlwindDelta = delta;
              } else {
                whirlwindChoice = 'place';
              }
            }
          }
        } else if (choiceKind === 'self_advance') {
          if (bc && typeof bc.advanceSteps === 'number') {
            advanceSteps = Math.max(card.boost.choice.min || 0, Math.min(card.boost.choice.max || 2, bc.advanceSteps | 0));
          } else {
            const minSt = card.boost.choice.min || 0;
            const maxSt = card.boost.choice.max || 2;
            const retreatFirst = card.boost.choice.retreatFirst || 0;
            let basePos = player.pos;
            if (retreatFirst > 0) {
              const retDir = player.pos <= opp.pos ? -1 : 1;
              basePos = Math.max(0, Math.min(BOARD_SIZE - 1, player.pos + retDir * retreatFirst));
            }
            let bestSt = maxSt;
            let bestSc = -Infinity;
            for (let st = minSt; st <= maxSt; st++) {
              const endPos = st === 0 ? basePos : this.engine.simulateAdvance(basePos, opp.pos, st, player).pos;
              const d = Math.abs(endPos - opp.pos);
              const crossed = (basePos < opp.pos && endPos > opp.pos) || (basePos > opp.pos && endPos < opp.pos);
              const sc = (d === 1 ? 3 : (d === 2 ? 2 : -Math.abs(d - 1.5))) + (crossed && player.exceeded ? 2.5 : 0);
              if (sc > bestSc) { bestSc = sc; bestSt = st; }
            }
            advanceSteps = bestSt;
          }
        } else if (choiceKind === 'self_close') {
          const minSt = card.boost.choice.min || 0;
          const maxSt = card.boost.choice.max || 2;
          const distNow = Math.abs(player.pos - opp.pos);
          const maxClose = Math.min(maxSt, Math.max(0, distNow - 1));
          if (bc && typeof bc.advanceSteps === 'number') {
            advanceSteps = Math.max(Math.min(minSt, maxClose), Math.min(maxClose, bc.advanceSteps | 0));
          } else {
            let bestSt = Math.min(minSt, maxClose);
            let bestSc = -Infinity;
            for (let st = minSt; st <= maxClose; st++) {
              const d = Math.max(1, distNow - st);
              const inRangeCount = player.hand.filter(c => c.uid !== card.uid && c.range && d >= c.range[0] && d <= c.range[1]).length;
              const sc = inRangeCount * 2 + (d === 1 ? 1.5 : (d === 2 ? 0.8 : -Math.abs(d - 1.5)));
              if (sc > bestSc) { bestSc = sc; bestSt = st; }
            }
            advanceSteps = bestSt;
          }
        } else if (choiceKind === 'self_retreat') {
          const minSt = card.boost.choice.min || 0;
          const maxSt = card.boost.choice.max || 4;
          if (bc && typeof bc.advanceSteps === 'number') {
            advanceSteps = Math.max(minSt, Math.min(maxSt, bc.advanceSteps | 0));
          } else {
            const retDir = player.pos <= opp.pos ? -1 : 1;
            let bestSt = maxSt;
            let bestSc = -Infinity;
            for (let st = minSt; st <= maxSt; st++) {
              const endPos = Math.max(0, Math.min(BOARD_SIZE - 1, player.pos + retDir * st));
              const d = Math.abs(endPos - opp.pos);
              const inRangeCount = player.hand.filter(c => c.uid !== card.uid && c.range && d >= c.range[0] && d <= c.range[1]).length;
              const sc = inRangeCount * 2 - (endPos === 0 || endPos === BOARD_SIZE - 1 ? 0.5 : 0);
              if (sc > bestSc) { bestSc = sc; bestSt = st; }
            }
            advanceSteps = bestSt;
          }
        } else if (choiceKind === 'self_move_up_to') {
          if (bc && (bc.moveDirection !== undefined || bc.advanceSteps !== undefined)) {
            moveDirection = bc.moveDirection || null;
            const minSt = (card.boost.choice && card.boost.choice.min) || 0;
            advanceSteps = Math.max(minSt, Math.min(card.boost.choice.max || 2, bc.advanceSteps | 0));
          } else {
            const maxSt = card.boost.choice.max || 2;
            const excludeSet = new Set([card.uid, ...uids]);
            const remHand = player.hand.filter(c => !excludeSet.has(c.uid));
            const mods = this.engine.activeBoostMods(player);
            const cands = [{ dir: null, steps: 0, endPos: player.pos }];
            for (let st = 1; st <= maxSt; st++) {
              const sim = this.engine.simulateAdvance(player.pos, opp.pos, st, player);
              cands.push({ dir: 'advance', steps: st, endPos: sim.pos });
              const retDir = player.pos <= opp.pos ? -1 : 1;
              const retPos = Math.max(0, Math.min(BOARD_SIZE - 1, player.pos + retDir * st));
              cands.push({ dir: 'retreat', steps: st, endPos: retPos });
            }
            let best = cands[0], bestSc = -Infinity;
            for (const c of cands) {
              const d = Math.abs(c.endPos - opp.pos);
              const hits = remHand.filter(h => isEffectivelyInRange(h, d, mods, player.characterKey, player.exceeded)).length;
              const sc = hits * 3 - Math.abs(d - 2) * 0.4;
              if (sc > bestSc) { bestSc = sc; best = c; }
            }
            moveDirection = best.dir;
            advanceSteps = best.steps;
          }
        } else if (choiceKind === 'opp_hand_discard') {
          oppDiscardUid = (bc && bc.oppDiscardUid) ? bc.oppDiscardUid : this.engine.chooseDefaultOppHandDiscard(player, opp);
        } else if (choiceKind === 'teleport_space') {
          const legalSpaces = this.engine.getTeleportSpaces(player, opp, card.boost.choice.maxDist || 3);
          teleportSpace = (bc && typeof bc.teleportSpace === 'number' && legalSpaces.includes(bc.teleportSpace))
            ? bc.teleportSpace
            : this.engine.chooseDefaultTeleportSpace(player, opp, legalSpaces, null);
        } else if (choiceKind === 'teleport_adjacent') {
          const legalSpaces = this.engine.getAdjacentEmptySpaces(player, opp);
          teleportSpace = (bc && typeof bc.teleportSpace === 'number' && legalSpaces.includes(bc.teleportSpace))
            ? bc.teleportSpace
            : this.engine.chooseDefaultAdjacentTeleportSpace(player, opp, legalSpaces, null, false);
        } else if (choiceKind === 'poison_clouds') {
          const ch = card.boost.choice || {};
          if (action.boostChoice && Array.isArray(action.boostChoice.poisonCloudSpaces)) {
            poisonCloudSpaces = action.boostChoice.poisonCloudSpaces.slice();
          } else {
            const validSpaces = this.engine.getEmptyPoisonCloudSpaces(
              player, opp,
              ch.minRange != null ? ch.minRange : 2,
              ch.maxRange != null ? ch.maxRange : 4
            );
            poisonCloudSpaces = this.engine.chooseDefaultPoisonCloudSpaces(
              player, opp, validSpaces, ch.maxCount != null ? ch.maxCount : 2
            );
          }
        } else if (choiceKind === 'galsia_space') {
          const ch = card.boost.choice || {};
          if (action.boostChoice && action.boostChoice.galsiaSpace != null) {
            galsiaSpace = Number(action.boostChoice.galsiaSpace);
          } else {
            const validSpaces = this.engine.getValidGalsiaSpaces(
              player, opp,
              ch.minRange != null ? ch.minRange : 1,
              ch.maxRange != null ? ch.maxRange : 3
            );
            if (validSpaces.length > 0) {
              validSpaces.sort((a, b) => Math.abs(a - opp.pos) - Math.abs(b - opp.pos));
              galsiaSpace = validSpaces[0];
            }
          }
        } else if (choiceKind === 'life_for_draw') {
          if (action.boostChoice && action.boostChoice.lifeSpendForDraw != null) {
            lifeSpendForDraw = Math.max(0, Number(action.boostChoice.lifeSpendForDraw) | 0);
          } else {
            const maxL = (card.boost.choice && card.boost.choice.max) || 5;
            const maxHand = this.engine.getMaxHandSize(player.characterKey);
            const handAfter = Math.max(0, player.hand.length - 1 - uids.length);
            const room = Math.max(0, maxHand - handAfter);
            const safeBudget = Math.max(0, player.life - 12);
            lifeSpendForDraw = Math.min(maxL, room, safeBudget, Math.max(0, player.life - 1));
            if (player.life >= 16 && handAfter <= 2) lifeSpendForDraw = Math.max(lifeSpendForDraw, Math.min(3, player.life - 10));
          }
        } else if (choiceKind === 'gauge_or_move') {
          if (action.boostChoice && action.boostChoice.gaugeOrMoveChoice) {
            gaugeOrMoveChoice = action.boostChoice.gaugeOrMoveChoice;
          } else {
            const needExceed = !player.exceeded && player.gauge.length < this.engine.exceedCostFor(player);
            gaugeOrMoveChoice = (needExceed || player.gauge.length < 2) ? 'gauge' : 'gauge';
          }
        } else if (choiceKind === 'deck_look') {
          this.aiHandleDeckLook(card, uids);
          return;
        } else if (choiceKind === 'discard_continuous_boost' || choiceKind === 'boost_target_bounce') {
          if (bc && (bc.targetBoostUid || bc.targetBoostKey)) {
            const match = [...opp.boostsInPlay, ...player.boostsInPlay].find(b => b.card && (b.card.uid === bc.targetBoostUid || b.card.key === bc.targetBoostKey));
            if (match) targetBoostUid = match.card.uid;
          }
          if (!targetBoostUid) {
            const fallback = opp.boostsInPlay[0] || player.boostsInPlay[0];
            if (fallback) targetBoostUid = fallback.card.uid;
          }
        } else if (choiceKind === 'discard_boost') {
          const contInDiscard = player.discard.filter(c => c && c.boost && c.boost.continuous && !this.engine.isFatalityCard(c));
          if (bc && bc.targetBoostUid === null) {
            targetBoostUid = null;
          } else {
            if (bc && (bc.targetBoostUid || bc.targetBoostKey)) {
              const match = contInDiscard.find(c => c.uid === bc.targetBoostUid || c.key === bc.targetBoostKey);
              if (match) targetBoostUid = match.uid;
            }
            if (targetBoostUid == null && contInDiscard.length > 0 && !(bc && 'targetBoostUid' in bc)) {
              targetBoostUid = contInDiscard[contInDiscard.length - 1].uid;
            }
          }
        }
        if (card.boost.optionalForceSpend) {
          if (action.boostChoice && Array.isArray(action.boostChoice.bonusForceKeys)) {
            const used = new Set([card.uid, ...uids]);
            const resolvedBonus = [];
            for (const k of action.boostChoice.bonusForceKeys) {
              const inHand = player.hand.find(c => c.key === k && !used.has(c.uid));
              if (inHand) { used.add(inHand.uid); resolvedBonus.push(inHand.uid); continue; }
              const inGauge = player.gauge.find(c => c.key === k && !used.has(c.uid));
              if (inGauge) { used.add(inGauge.uid); resolvedBonus.push(inGauge.uid); }
            }
            bonusForceUids = resolvedBonus;
          } else {
            bonusForceUids = chooseOptionalBoostForceSpend({
              player,
              oppPublic,
              card,
              baseForceUids: uids,
            });
          }
        }
        this.engine.startRound();
        const extra = {
          ...(bc || {}),
          namedCardKey: namedKey, namedRange, targetBoostUid, pushPullDirection, moveDirection,
          bonusForceUids, eddieSpace, handToGaugeUid, advanceSteps, teleportSpace, oppDiscardUid,
          whirlwindChoice, whirlwindDelta, poisonCloudSpaces, galsiaSpace, lifeSpendForDraw, gaugeOrMoveChoice,
          deferOppHandNormalsDiscard: choiceKind === 'opp_hand_normals_discard' && opp.id === this.humanId,
        };
        const res = this.engine.playBoost(player, opp, card.uid, uids, extra);
        if (!res.ok) { this.engine.cancelRound(); this.aiFinishNonStrike(); return; }
        if (namedKey) this.log(`CPU's ${card.name} names ${cardNameForKey(namedKey)}.`);
        if (namedRange != null) this.log(`CPU's ${card.name} names Range ${namedRange}.`);
        // Chun-Li's Innate: "After you resolve a Boost, you may Retreat 1" — no real
        // downside identified (same shallow-heuristic level as this file's other
        // yes/no defaults), so the AI always takes it, before any follow-up Strike
        // per her own printed clarification.
        const wantsBoostFollowupStrike = !!(res.mayTriggerStrike && (
          typeof action.followUpStrike === 'boolean'
            ? action.followUpStrike
            : this.aiWantsFollowupStrike(player, opp)
        ));
        if (CHARACTERS[player.characterKey].mayRetreatAfterBoost) {
          const willStrike = !!(res.triggersStrike || wantsBoostFollowupStrike);
          const wantsRetreat = typeof action.retreatAfterBoost === 'boolean'
            ? action.retreatAfterBoost
            : shouldRetreatAfterBoost({ player, oppPublic, willStrike, myBoostMods: this.engine.activeBoostMods(player) });
          if (wantsRetreat) {
            this.engine.retreatSelf(player, opp, 1);
            this.log(`CPU retreats 1 (Innate).`, 'move', this.aiId, { amount: 1 });
          }
        }
        if (CHARACTERS[player.characterKey].mayMove1AfterContinuousBoost && player.exceeded && card.boost && card.boost.continuous) {
          const moveChoice = action.moveAfterContinuousBoost || (this.engine.range(player, opp) > 2 ? 'advance' : (this.engine.range(player, opp) === 1 ? 'stay' : 'advance'));
          if (moveChoice === 'advance') {
            this.engine.advanceSelf(player, opp, 1, true);
            this.log('CPU advances 1 (Exceeded).', 'move', this.aiId, { amount: 1 });
          } else if (moveChoice === 'retreat') {
            this.engine.retreatSelf(player, opp, 1);
            this.log('CPU retreats 1 (Exceeded).', 'move', this.aiId, { amount: 1 });
          }
        }
        const continuation = () => {
          if (wantsBoostFollowupStrike) {
            if (res.freeCriticalOnFollowupStrike) this.pendingFreeCritical = true;
            this.emitActionCallout(player.id, 'boost', 'BOOST!', card.name.toUpperCase());
            this.aiInitiateStrike();
            return;
          }
          if (res.triggersStrike) {
            this.emitActionCallout(player.id, 'boost', 'BOOST!', card.name.toUpperCase());
            this.aiInitiateStrike();
            return;
          }
          if (res.bonusAction) {
            this.scheduleAITurn(400);
            render();
            this.emitActionCallout(player.id, 'boost', 'BOOST!', card.name.toUpperCase());
            return;
          }
          const wantsCancel = card.boost.cancelable && !res.cannotCancel && this.engine.gaugeCount(player) >= 1 && (
            typeof action.cancel === 'boolean'
              ? action.cancel
              : this.aiShouldCancel(player, card, action.cancelPlan || null)
          );
          if (wantsCancel) {
            const spent = this.engine.spendGauge(player, 1);
            player.discard.push(...spent);
            player.turnState.canceledThisTurn = true; // Sol Badguy's Innate/Exceed cares about this
            const hookResult = this.engine.triggerOnCancelHooks(player, opp); // Chipp, Ky: respond to Cancel
            this.log(`CPU spends 1 Gauge to Cancel (${card.name}) \u2014 takes another action.`);
            if (hookResult && hookResult.needsMovementChoice) {
              const dir = action.cancelMoveDirection || this.aiChooseCancelMoveDirection(player, opp, hookResult.moveAmount);
              if (dir === 'stay') {
                this.log('CPU stays put (Ky\'s Cancel).');
              } else {
                if (dir === 'advance') this.engine.advanceSelf(player, opp, hookResult.moveAmount, true);
                else this.engine.retreatSelf(player, opp, hookResult.moveAmount);
                this.log(`CPU ${dir}s ${hookResult.moveAmount}.`, 'move', this.aiId, { amount: hookResult.moveAmount });
              }
            }
            this.pendingAICancelPlan = action.cancelPlan || null;
            render();
            this.emitActionCallout(player.id, 'cancel', 'CANCEL!', card.name.toUpperCase());
            this.scheduleAITurn(400);
            return;
          }
          this.aiFinishNonStrike();
          this.emitActionCallout(player.id, 'boost', 'BOOST!', card.name.toUpperCase());
        };
        if (res && res.pendingOppHandNormalsDiscard) {
        const normals = opp.hand.filter(c => c.type === 'normal');
        this.mode = 'opp_normals_discard_select';
        this.sel = { cards: normals, count: res.count || 3, chosen: [], onDone: continuation };
        render();
        return;
      }
      if (this.handlePendingRangeDiscard(continuation)) return; // paused, waiting on human choice
        continuation();
        return;
      }
      this.aiFinishNonStrike();
      return;
    }
    if (action.type === 'reshuffle') {
      this.engine.startRound();
      this.engine.manualReshuffle(player);
      this.aiFinishNonStrike();
      this.emitActionCallout(player.id, 'reshuffle', 'RESHUFFLE!', 'DECK REBUILT');
      return;
    }
    this.engine.startRound();
    this.engine.draw(player, 1);
    if (this.engine.usesWhirlwind(player) && !this.engine.gameOver) {
      const wd = action.windDraft != null
        ? action.windDraft
        : (player.whirlwindPos != null && player.whirlwindPos !== opp.pos && Math.abs(player.whirlwindPos - player.pos) <= 2
          ? (player.exceeded ? 'move_2' : 'move_1')
          : 'place_ahead');
      this.engine.applyWindDraft(player, opp, wd);
    }
    this.engine.recordObservation(player, {
      type: 'prepare',
      handAfter: player.hand.length,
      deckAfter: player.deck.length,
    });
    this.log('CPU prepares (draws a card).');
    if (typeof EventBus !== 'undefined') {
      EventBus.emit('OnNeutralAction', { playerId: player.id, kind: 'prepare' });
    }
    this.aiFinishNonStrike();
    this.emitActionCallout(player.id, 'prepare', 'PREPARE!', '+1 CARD');
  }

  // Axl's Sickle Storm boost, AI side. Plays Sickle Storm itself first (same as
  // the human path's startDeckLookChoice), then a simple heuristic over the
  // peeked cards: Strike with the best in-range attacker if one looks good
  // (POW-based, matching this file's other lightweight heuristics rather than a
  // full chooseStrikeSelection-style search — reusing that here would need
  // opponent public info threaded through differently than this call site has
  // it), else Boost with the best continuous stat-boost found, else discard all.
  aiHandleDeckLook(card, uids) {
    const player = this.ai(), opp = this.human();
    this.engine.startRound();
    const res = this.engine.playBoost(player, opp, card.uid, uids, null);
    if (!res.ok) { this.engine.cancelRound(); this.aiFinishNonStrike(); return; }
    const peeked = this.engine.peekTopN(player, card.boost.peekCount || 3);
    const boostMods = this.engine.activeBoostMods(player);
    const oppPublic = publicInfoOf(opp);
        const dlPick = this._hasModernBridge()
          ? (() => {
              const charDef = CHARACTERS[player.characterKey];
              const d = this.engine.range(player, opp);
              let bestStrike = null, bestStrikeScore = -1e9;
              let bestBoost = null, bestBoostScore = -1e9;
              for (const c of peeked) {
                if (!c.alwaysMiss && c.range && this.engine.canPayStrikeCard(player, c, { isInitiator: true })) {
                  const rngMax = c.range[1] + (c.type === 'normal' && charDef && charDef.normalsRangeBonus ? (charDef.normalsRangeBonus(player) || 0) : 0);
                  if (d >= c.range[0] && d <= rngMax) {
                    const s = (c.pow || 0) + (c.spd || 0) * 0.5;
                    if (s > bestStrikeScore) { bestStrikeScore = s; bestStrike = c; }
                  }
                }
                if (c.boost && (c.boost.force || 0) === 0) {
                  const sm = c.boost.statMods || {};
                  const b = (sm.pow || 0) * 0.6 + (sm.spd || 0) * 0.7 + (sm.arm || 0) * 0.4 + (sm.grd || 0) * 0.2 + (c.boost.continuous ? 0.35 : 0) + (c.boost.nowDraw ? c.boost.nowDraw * 0.4 : 0);
                  if (b > bestBoostScore) { bestBoostScore = b; bestBoost = c; }
                }
              }
              if (bestStrike && bestStrikeScore >= 5.0) return { chosenUid: bestStrike.uid, mode: 'strike' };
              if (bestBoost && bestBoostScore >= 0.4) return { chosenUid: bestBoost.uid, mode: 'boost' };
              if (bestStrike) return { chosenUid: bestStrike.uid, mode: 'strike' };
              return { chosenUid: null, mode: null };
            })()
          : chooseDeckLookAction({
              player,
              oppPublic,
              peeked,
              boostMods,
              rng: this.rng,
            });
    const { chosenUid, mode } = dlPick;
    const result = this.engine.resolveDeckLookChoice(player, opp, peeked, chosenUid, mode);
    if (result.struckWith) {
      const aSel = this.engine.resolveStrikeCardSelection(player, { type: 'decklook', card: result.struckWith });
      if (!aSel) { this.mode = 'game_over'; render(); return; }
      this.maybeAskSetTimeOption(player, opp, aSel.card, true, () => {});
      aSel.criticalPaid = this.aiDecideCritical(player, opp, aSel.card, false, true);
      const aiChar = CHARACTERS[player.characterKey];
      if (canGoFaceUpWith(aiChar, aSel.card)) {
        aSel.faceUp = chooseFaceUp({
          card: aSel.card,
          rng: this.rng,
          randomness: this.randomness,
          myPos: player.pos,
          oppPublic,
          myBoostMods: this.engine.activeBoostMods(player),
          myExceeded: !!player.exceeded,
          myCharacterKey: player.characterKey,
          myGaugeCount: this.engine.gaugeCount(player),
          myLife: player.life,
          iInitiated: true,
        });
        if (aSel.faceUp) this.engine.setFaceUpThisStrike(player, true);
      }
      this.pendingAiAttack = aSel;
      this.setupDefendConstraints(player, opp);
      this.mode = 'defend_select';
      render();
      return;
    }
    const bRes = result.boostResult;
    if (bRes && bRes.ok) {
      const wantsDeckLookFollowupStrike = !!(bRes.mayTriggerStrike && this.aiWantsFollowupStrike(player, opp));
      if (CHARACTERS[player.characterKey].mayRetreatAfterBoost) {
        const willStrike = !!(bRes.triggersStrike || wantsDeckLookFollowupStrike);
        if (shouldRetreatAfterBoost({ player, oppPublic, willStrike, myBoostMods: this.engine.activeBoostMods(player) })) {
          this.engine.retreatSelf(player, opp, 1);
          this.log('CPU retreats 1 (Innate).', 'move', this.aiId, { amount: 1 });
        }
      }
      if (CHARACTERS[player.characterKey].mayMove1AfterContinuousBoost && player.exceeded && bRes.card && bRes.card.boost && bRes.card.boost.continuous) {
        const moveChoice = this.engine.range(player, opp) > 2 ? 'advance' : 'stay';
        if (moveChoice === 'advance') {
          this.engine.advanceSelf(player, opp, 1, true);
          this.log('CPU advances 1 (Exceeded).', 'move', this.aiId, { amount: 1 });
        }
      }
      const continuation = () => {
        if (bRes.triggersStrike) { this.aiInitiateStrike(); return; }
        if (bRes.bonusAction) { this.scheduleAITurn(400); render(); return; }
        if (wantsDeckLookFollowupStrike) {
          if (bRes.freeCriticalOnFollowupStrike) this.pendingFreeCritical = true;
          this.aiInitiateStrike();
          return;
        }
        if (bRes.card.boost.cancelable && !bRes.cannotCancel && this.engine.gaugeCount(player) >= 1 && this.aiShouldCancel(player, bRes.card, null)) {
          const spent = this.engine.spendGauge(player, 1);
          player.discard.push(...spent);
          player.turnState.canceledThisTurn = true;
          const hookResult = this.engine.triggerOnCancelHooks(player, opp);
          this.log(`CPU spends 1 Gauge to Cancel (${bRes.card.name}) \u2014 takes another action.`);
          if (hookResult && hookResult.needsMovementChoice) {
            const dir = this.aiChooseCancelMoveDirection(player, opp, hookResult.moveAmount);
            if (dir === 'stay') {
              this.log("CPU stays put (Ky's Cancel).");
            } else {
              if (dir === 'advance') this.engine.advanceSelf(player, opp, hookResult.moveAmount, true);
              else this.engine.retreatSelf(player, opp, hookResult.moveAmount);
              this.log(`CPU ${dir}s ${hookResult.moveAmount}.`, 'move', this.aiId, { amount: hookResult.moveAmount });
            }
          }
          render();
          this.scheduleAITurn(400);
          return;
        }
        this.aiFinishNonStrike();
      };
      if (res && res.pendingOppHandNormalsDiscard) {
        const normals = opp.hand.filter(c => c.type === 'normal');
        this.mode = 'opp_normals_discard_select';
        this.sel = { cards: normals, count: res.count || 3, chosen: [], onDone: continuation };
        render();
        return;
      }
      if (this.handlePendingRangeDiscard(continuation)) return;
      continuation();
      return;
    }
    this.aiFinishNonStrike();
  }

  aiFinishNonStrike() {
    this.pendingAICancelPlan = null;
    const player = this.ai();
    const maxHand = this.engine.getMaxHandSize(player.characterKey);
    this.engine.checkBoostExpiry(player);
    let eotOpts = {};
    const eotChar = CHARACTERS[player.characterKey];
    if (eotChar && eotChar.endOfTurnDrawChoice && player.exceeded &&
        !(player.turnState && player.turnState.skipDrawStep) && !player._astralPending) {
      const opp = this.human();
      const dist = Math.abs(player.pos - opp.pos);
      const deck = Array.isArray(player.deck) ? player.deck : [];
      const knownTop = Array.isArray(player.knownDeckTop) && player.knownDeckTop.length > 0 ? player.knownDeckTop[player.knownDeckTop.length - 1] : null;
      const knownBot = Array.isArray(player.knownDeckBottom) && player.knownDeckBottom.length > 0 ? player.knownDeckBottom[0] : null;
      let danDrawBottom = false;
      if (deck.length > 1) {
        const topDef = knownTop ? deck[deck.length - 1] : null;
        const botDef = knownBot ? deck[0] : null;
        if (botDef && botDef.key === knownBot && botDef.freeIfEmptyHand) danDrawBottom = true;
        else if (topDef && topDef.key === knownTop && (topDef.pow || 0) <= 2 && !topDef.freeIfEmptyHand) danDrawBottom = true;
      }
      let danDiscardUid = null;
      const hand = Array.isArray(player.hand) ? player.hand : [];
      if (hand.length === 2) {
        const freeUltra = hand.find(c => c && c.freeIfEmptyHand && Array.isArray(c.range) && dist >= c.range[0] && dist <= c.range[1]);
        if (freeUltra) {
          const other = hand.find(c => c && c.uid !== freeUltra.uid && !this.engine.isFatalityCard(c));
          if (other) danDiscardUid = other.uid;
        }
      }
      eotOpts = { danDrawBottom, danDiscardUid };
    }
    this.engine.endOfTurnDraw(player, eotOpts); // Astral Heat swap / Hakumen's Gauge add live here
    this.log('CPU ends its turn (draws a card).');
    if (player.hand.length > maxHand) this.aiDiscardToSeven();
    this.maybeRevertOnNonStrikeEnd(player, false);
    // Same extraActionsRemaining precedence as passOrContinue's human side above.
    if (player.extraActionsRemaining > 0) {
      player.extraActionsRemaining -= 1;
      this.engine.checkStartOfTurnExpiry(player);
      render();
      this.scheduleAITurn(500);
      return;
    }
    this.engine.tickEndOfTurnPoison(player);
    if (player.advantage) {
      player.advantage = false;
      if (player.turnState) player.turnState.hadAdvantageThisTurn = true;
      this.engine.checkStartOfTurnExpiry(player);
      render();
      this.scheduleAITurn(500);
    } else {
      this.engine.clearAdvantage();
      this.engine.beginTurn(this.humanId);
      this.engine.checkStartOfTurnExpiry(this.human());
      // A suggestion is only valid for the position it was asked about, so it is
      // dropped at the start of each of the player's turns rather than lingering as
      // advice about a board state that no longer exists.
      this.hintText = null;
      this.trainerReport = null;
      this.startTurnFor(this.humanId, () => {
        this.mode = 'awaiting_action';
        if (this.autoCoach) this.suggestMove({ background: true, noRender: true });
        render();
      });
    }
  }

  aiInitiateStrike(presetHumanDefense = null) {
    const player = this.ai(), human = this.human();
    if (!presetHumanDefense && this.engine.hasOpponentSetsFirstBoost(player)) {
      this.pendingAiAttack = null;
      this.setupDefendConstraints(player, human);
      this.sel = { ...(this.sel || {}), humanSetsFirst: true };
      this.log(`CPU's Fakeout forces you to set your defense card first.`);
      this.mode = 'defend_select';
      if (this.autoCoach) this.suggestStrike(true, { background: true, noRender: true });
      render();
      return;
    }
    const oppPublic = publicInfoOf(human);
    const activeReadingKey = (this.engine._reading && this.engine._reading.boosterId === player.id)
      ? this.engine._reading.cardKey
      : null;
    const oppSetHint = presetHumanDefense ? {
      fromWildSwing: !!presetHumanDefense.fromWildSwing,
      isEX: !!presetHumanDefense.isEX,
      cardsCommitted: presetHumanDefense.fromWildSwing ? 0 : (presetHumanDefense.isEX ? 2 : 1),
    } : null;
    const finalizeAiStrike = (aSel) => {
      if (!aSel) { this.mode = 'game_over'; render(); return; }
      if (presetHumanDefense) {
        const gaugePay = { [this.aiId]: !!aSel.criticalPaid, [this.humanId]: !!presetHumanDefense.criticalPaid };
        player.turnState.strikeThisTurn = true;
        const gen = this.engine.resolveStrikeSteps({ initiator: this.aiId, attackerSel: aSel, defenderSel: presetHumanDefense, gaugePay });
        this.driveStrikeGen(gen, undefined);
        return;
      }
      this.pendingAiAttack = aSel;
      this.setupDefendConstraints(player, human);
      this.mode = 'defend_select';
      if (this.autoCoach) this.suggestStrike(true, { background: true, noRender: true });
      render();
    };
    const runLocalInitStrike = () => {
      let aSel;
      if (player.turnState && player.turnState.forcedWildSwing) {
        aSel = this.engine.resolveStrikeCardSelection(player, { type: 'wildswing' });
      } else if (player.turnState && player.turnState.forcedStrikeCardKey) {
        const fk = player.turnState.forcedStrikeCardKey;
        const fCard = player.hand.find(c => c.key === fk);
        aSel = fCard
          ? this.engine.resolveStrikeCardSelection(player, { type: 'hand', uid: fCard.uid })
          : this.engine.resolveStrikeCardSelection(player, { type: 'wildswing' });
      } else if (player.chargedCard) {
        const match = player.hand.find(c => c.key === player.chargedCard.key);
        if (match && player.hand.length >= 3 && (player.chargedCard.type !== 'ultra' || this.engine.canPayUltra(player, player.chargedCard))) {
          aSel = this.engine.resolveStrikeCardSelection(player, { type: 'ex_charged', uid2: match.uid });
        }
        if (!aSel) aSel = this.engine.resolveStrikeCardSelection(player, { type: 'charged' });
      } else if (player.hand.length === 0) {
        aSel = this.engine.resolveStrikeCardSelection(player, { type: 'wildswing' });
      } else {
        const { selection } = chooseStrikeSelection({
          hand: player.hand, myPos: player.pos, oppPublic, iAmInitiator: true, rng: this.rng,
          samples: 100, buildExCardFn: (a, b) => this.engine.buildExCard(a, b),
          myBoostMods: this.engine.activeBoostMods(player), randomness: this.randomness,
          myGaugeCount: this.engine.gaugeCount(player), myExceeded: player.exceeded,
          myCharacterKey: player.characterKey, myEddiePos: player.eddiePos,
          meFull: player, turnNumber: this.engine.turn, activeReadingKey,
        });
        aSel = this.engine.resolveStrikeCardSelection(player, selection);
      }
      if (!aSel && !this.engine.gameOver) {
        aSel = this.engine.resolveStrikeCardSelection(player, { type: 'wildswing' });
      }
      if (!aSel) { this.mode = 'game_over'; render(); return; }
      // Season 5 set-time option (see maybeAskSetTimeOption) — the CPU side resolves
      // inline, so the callback runs synchronously here.
      this.maybeAskSetTimeOption(player, human, aSel.card, true, () => {});
      aSel.criticalPaid = this.aiDecideCritical(player, human, aSel.card, aSel.fromWildSwing, true);
      aSel.fuhaSpent = this.aiDecideFuhaSpend(player, human, aSel.card, aSel.fromWildSwing, true);
      aSel.kunaiMode = this.aiDecideKunaiSpend(player, human, aSel.card, aSel.fromWildSwing, true);
      // Sagat's Innate/Exceed: "may place your attack face up for +SPD[/+POW]" —
      // a real information-for-stats trade, so skip it on a Wild Swing (the
      // engine treats even the owner as not knowing that card yet — see
      // maybeAskCritical's hideCardName precedent for the same reasoning).
      const char = CHARACTERS[player.characterKey];
      if (canGoFaceUpWith(char, aSel.card) && !aSel.fromWildSwing) {
        aSel.faceUp = chooseFaceUp({
          card: aSel.card,
          rng: this.rng,
          randomness: this.randomness,
          myPos: player.pos,
          oppPublic,
          myBoostMods: this.engine.activeBoostMods(player),
          myExceeded: !!player.exceeded,
          myCharacterKey: player.characterKey,
          myGaugeCount: this.engine.gaugeCount(player),
          myLife: player.life,
          iInitiated: true,
        });
        if (aSel.faceUp) this.engine.setFaceUpThisStrike(player, true);
      }
      finalizeAiStrike(aSel);
    };
    if ((player.hand.length > 0 || player.chargedCard) && this._hasModernBridge()) {
      const reqPayload = {
        type: 'solve_strike',
        infoSet: this.engine.getInformationSet(player.id),
        options: {
          mode: 'harsanyi',
          tier: this.getCpuTier(),
          actorInitiates: true,
          pendingFreeCritical: !!this.pendingFreeCritical,
          activeReadingKey,
          oppSetHint,
          seed: this._nextCpuSeed(),
        },
      };
      const finishInitStrike = (chosen) => {
        const aSel = this._resolveModernStrikeSelection(player, human, chosen, true);
        finalizeAiStrike(aSel);
      };
      if (!this._isAsyncWorker() && typeof ModernWorkerBridge.resolveSync === 'function') {
        const res = ModernWorkerBridge.resolveSync(reqPayload);
        finishInitStrike(res && res.payload ? res.payload.chosenAction : null);
        return;
      }
      const gen = ++this._cpuRequestGen;
      this.cpuThinking = true;
      render();
      ModernWorkerBridge.solveStrike(reqPayload.infoSet, reqPayload.options).then((res) => {
        if (this._cpuRequestGen !== gen || this.engine.gameOver) return;
        this.cpuThinking = false;
        finishInitStrike(res && res.payload ? res.payload.chosenAction : null);
      }).catch((err) => {
        if (this._cpuRequestGen !== gen) return;
        console.error('[ModernWorkerBridge] solveStrike (initiate) failed; using local fallback:', err);
        this.cpuThinking = false;
        runLocalInitStrike();
      });
      return;
    }
    runLocalInitStrike();
  }

  setupDefendConstraints(attacker, defender) {
    // Reading constraint on the HUMAN (defender) if the AI boosted Focus naming a card
    const reading = this.engine.consumeReading();
    this.sel = {};
    if (defender.chargedCard) {
      return;
    }
    // GG Focus's boost: "When you initiate a Strike, the opponent must respond
    // with a Wild Swing." Checked here (attacker = AI, defender = human) — if
    // active, this OVERRIDES the Reading branch below entirely: Reading forces
    // a specific HAND card, which is meaningless if hand cards aren't a legal
    // choice at all right now.
    if (this.engine.mustWildSwing(attacker, defender)) {
      this.log(`CPU's Focus forces you to respond with a Wild Swing.`);
      this.sel = { forcedWildSwingOnly: true };
    } else if (reading && reading.boosterId === this.aiId) {
      const matches = defender.hand.filter(c => c.key === reading.cardKey);
      if (matches.length > 0) {
        const forced = matches[0];
        this.log(`CPU's Reading names ${cardNameForKey(reading.cardKey)} — you must defend with it if you have it.`);
        this.sel = { forcedKey: reading.cardKey, forcedUid: forced.uid, forcedName: forced.name };
      } else {
        this.log(`CPU's Reading names ${cardNameForKey(reading.cardKey)} — you don't have it, your hand is revealed but you may defend freely.`);
        this.engine.recordHandReveal(defender);
      }
    }
  }

  humanDefend(choice) {
    const human = this.human(), aiP = this.ai();
    if (human.chargedCard) {
      if (choice.type !== 'charged' && choice.type !== 'ex_charged') return;
    } else if (this.sel && this.sel.forcedWildSwingOnly) {
      if (choice.type !== 'wildswing') return; // ignore illegal picks while forced
    } else if (this.sel && (this.sel.forcedKey || this.sel.forcedUid)) {
      const forcedCard = this.sel.forcedUid ? human.hand.find(c => c.uid === this.sel.forcedUid) : null;
      const forcedKey = this.sel.forcedKey || (forcedCard && forcedCard.key) || null;
      if (choice.type === 'hand') {
        const picked = human.hand.find(c => c.uid === choice.uid);
        if (!picked || (forcedKey ? picked.key !== forcedKey : picked.uid !== this.sel.forcedUid)) return;
      } else if (choice.type === 'ex') {
        const c1 = human.hand.find(c => c.uid === choice.uid1);
        const c2 = human.hand.find(c => c.uid === choice.uid2 && c.uid !== choice.uid1);
        if (!forcedKey || !c1 || !c2 || c1.key !== forcedKey || c2.key !== forcedKey) return;
      } else {
        return; // ignore illegal picks (e.g. Wild Swing) while forced
      }
    }
    const humanSetsFirst = !!(this.sel && this.sel.humanSetsFirst);
    const dSel = this.engine.resolveStrikeCardSelection(human, choice);
    if (!dSel) {
      if (this.engine.gameOver) { this.mode = 'game_over'; render(); return; }
      this.mode = 'defend_select'; render(); return;
    }
    const hideCardName = choice.type === 'wildswing';
    // Jin's Innate says "when you set your attack", which includes defending — so the
    // set-time option is offered here too (the initiator-only ones filter themselves
    // out via setTimeOptionFor's `initiatorOnly`).
    this.maybeAskSetTimeOption(human, aiP, dSel.card, false, () => {
      this.maybeAskCritical(human, dSel.card, hideCardName, (paid) => {
        dSel.criticalPaid = paid;
        this.maybeAskFuhaSpend(human, dSel.card, hideCardName, (fuhaSpent) => {
          dSel.fuhaSpent = fuhaSpent;
          this.maybeAskKunaiSpend(human, dSel.card, hideCardName, (kunaiMode) => {
            dSel.kunaiMode = kunaiMode;
            if (humanSetsFirst) {
              this.aiInitiateStrike(dSel);
              return;
            }
            const gaugePay = { [this.aiId]: !!this.pendingAiAttack.criticalPaid, [this.humanId]: !!dSel.criticalPaid };
            this.ai().turnState.strikeThisTurn = true; // Leo's Exceed: track that AI struck this turn
            const gen = this.engine.resolveStrikeSteps({ initiator: this.aiId, attackerSel: this.pendingAiAttack, defenderSel: dSel, gaugePay });
            this.driveStrikeGen(gen, undefined);
          });
        });
      });
    });
  }

  setRightRailTab(tab) {
    if (!['log', 'normals', 'coach'].includes(tab)) return;
    this.rightRailTab = tab;
    this.mobilePanelTab = tab;
    this.showNormalMatrix = (tab === 'normals');
    if (tab === 'coach') this.coachUnreadDot = false;
    render();
  }

  setMobilePanelTab(tab) {
    if (!['inspector', 'log', 'normals', 'coach'].includes(tab)) return;
    this.mobilePanelTab = tab;
    if (tab !== 'inspector') {
      this.rightRailTab = tab;
      this.showNormalMatrix = (tab === 'normals');
      if (tab === 'coach') this.coachUnreadDot = false;
    }
    render();
  }

  syncMobilePanelTabDOM() {
    if (typeof document === 'undefined' || !document.querySelector) return;
    const tab = this.mobilePanelTab || 'inspector';
    const stage = document.querySelector('.gameplay-stage');
    if (stage && stage.dataset) stage.dataset.mobileTab = tab;
    const rail = document.querySelector('.right-rail');
    if (rail && rail.dataset) rail.dataset.mobileTab = tab;
    if (document.querySelectorAll) {
      for (const btn of document.querySelectorAll('[data-mobile-tab-btn]')) {
        if (!btn.classList || !btn.setAttribute) continue;
        const isActive = btn.dataset && btn.dataset.mobileTabBtn === tab;
        btn.classList.toggle('active', !!isActive);
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      }
    }
  }

  toggleRightRail() {
    this.rightRailCollapsed = !this.rightRailCollapsed;
    render();
  }

  toggleMute() {
    if (typeof UXSettings !== 'undefined') {
      UXSettings.set('muted', !UXSettings.get('muted'));
    }
    render();
  }

  findInspectableCard(uid) {
    if (!uid) return null;
    const human = this.human();
    const ai = this.ai();
    const pools = [
      (human && human.hand) || [],
      (human && human.gauge) || [],
      (human && human.chargedCard) ? [human.chargedCard] : [],
      (human && human.fatalityCard) ? [human.fatalityCard] : [],
      (ai && ai.fatalityCard) ? [ai.fatalityCard] : [],
      (human && human.removedCards) || [],
      (ai && ai.removedCards) || [],
      (human && human.fuhaCards) || [],
      (ai && ai.fuhaCards) || [],
      (this.mode === 'exceed_discard_fuha_select' && human && human.discard) ? human.discard : [],
      (this.mode === 'opp_hand_discard_choice' && ai && ai.hand) ? ai.hand : [],
      (this.sel && this.sel.peeked) || [],
      (this.sel && this.sel.matchingCards) || [],
      ((human && human.boostsInPlay) || []).map(b => b.card).filter(Boolean),
      ((ai && ai.boostsInPlay) || []).map(b => b.card).filter(Boolean),
    ];
    for (const pool of pools) {
      const found = pool.find(c => c && (c.uid === uid || c.key === uid));
      if (found) return found;
    }
    return (typeof SimulateStrikePreview !== 'undefined' && SimulateStrikePreview.resolveCardByKey)
      ? SimulateStrikePreview.resolveCardByKey(uid)
      : null;
  }

  getCardViewMode() {
    const mode = (typeof UXSettings !== 'undefined' && UXSettings.get) ? UXSettings.get('cardViewMode') : 'auto';
    return ['auto', 'full', 'compact'].includes(mode) ? mode : 'auto';
  }

  setCardViewMode(mode) {
    if (!['auto', 'full', 'compact'].includes(mode)) return;
    if (typeof UXSettings !== 'undefined' && UXSettings.set) {
      UXSettings.set('cardViewMode', mode);
    }
    if (typeof document !== 'undefined') {
      if (document.body && document.body.dataset) document.body.dataset.cardView = mode;
      if (document.querySelector) {
        const stage = document.querySelector('.gameplay-stage');
        if (stage && stage.dataset) stage.dataset.cardView = mode;
      }
      const sel = document.getElementById('set-cardview');
      if (sel && sel.value !== undefined) sel.value = mode;
    }
    render();
  }

  cycleCardViewMode() {
    const order = ['auto', 'full', 'compact'];
    const cur = this.getCardViewMode();
    const next = order[(order.indexOf(cur) + 1) % order.length];
    this.setCardViewMode(next);
    return next;
  }

  isCardModalOpen() {
    return !!this.cardModal;
  }

  openCardModal(uidOrKey, opts = {}) {
    const baseCard = this.findInspectableCard(uidOrKey) || (typeof resolveCardDef === 'function' ? resolveCardDef(uidOrKey) : null);
    if (!baseCard) return false;
    const isEX = !!(opts.isEX || baseCard.isEX);
    const displayCard = isEX && !baseCard.isEX
      ? (this.engine ? this.engine.buildExCard(baseCard, baseCard) : { ...baseCard, isEX: true, pow: (baseCard.pow || 0) + 1 + (baseCard.exBonusPow || 0), spd: (baseCard.spd || 0) + 1, arm: (baseCard.arm || 0) + 1, grd: (baseCard.grd || 0) + 1 })
      : baseCard;
    const human = this.human();
    const inHand = !!(human && human.hand && human.hand.some(c => c && baseCard.uid && c.uid === baseCard.uid));
    const isHumanTurn = !!(this.engine && this.engine.active === this.humanId && !this.engine.gameOver);
    const canQuickPlay = !!(inHand && isHumanTurn && this.mode === 'awaiting_action');
    const isValidStrike = !!(this.engine && human && (typeof this.engine.isValidStrikeCard !== 'function' || this.engine.isValidStrikeCard(human, baseCard)));
    const canPayStrike = !!(this.engine && human && typeof this.engine.canPayStrikeCard === 'function'
      ? this.engine.canPayStrikeCard(human, baseCard)
      : (baseCard.type !== 'ultra' || (this.engine && human && this.engine.canPayUltra(human, baseCard))));
    const otherExCopy = inHand && human ? human.hand.find(c => c.key === baseCard.key && c.uid !== baseCard.uid) : null;
    const canPayEx = !!(otherExCopy && this.engine && human && (typeof this.engine.canPayStrikeCard === 'function'
      ? this.engine.canPayStrikeCard(human, baseCard, { isEX: true, secondCard: otherExCopy })
      : canPayStrike));
    const hasExPair = !!(otherExCopy && isValidStrike && canPayEx);
    const boostForce = (baseCard.boost && baseCard.boost.force) || 0;
    const canPayBoost = !!(baseCard.boost && (boostForce === 0 || (this.engine && human && this.engine.canPayForce(human, boostForce, baseCard.uid))));
    this.cardModal = {
      card: displayCard,
      rawCard: baseCard,
      isEX,
      uid: baseCard.uid || uidOrKey,
      sourceLabel: opts.sourceLabel || (inHand ? 'In Hand' : 'Card Reference'),
      canQuickPlay,
      canPayUltra: canPayStrike,
      isValidStrike,
      hasExPair,
      canPayBoost,
    };
    if (typeof renderCardLightboxModal === 'function') renderCardLightboxModal();
    return true;
  }

  closeCardModal() {
    this.cardModal = null;
    if (typeof renderCardLightboxModal === 'function') renderCardLightboxModal();
  }

  openActiveCardModal() {
    if (this.inspectorTarget) {
      if (this.inspectorTarget.kind === 'card' && this.inspectorTarget.card) {
        return this.openCardModal(this.inspectorTarget.uid || this.inspectorTarget.card.uid || this.inspectorTarget.card.key, {
          isEX: !!this.inspectorTarget.isEX,
        });
      }
      if (this.inspectorTarget.kind === 'boost' && this.inspectorTarget.card) {
        return this.openCardModal(this.inspectorTarget.card.uid || this.inspectorTarget.card.key, {
          sourceLabel: this.inspectorTarget.who === 'human' ? 'Your Active Boost' : 'CPU Active Boost',
        });
      }
    }
    if (this.selectedActionCardUid) {
      return this.openCardModal(this.selectedActionCardUid);
    }
    return false;
  }

  modalPlayCard(actionType) {
    const modal = this.cardModal;
    this.closeCardModal();
    if (!modal || !modal.rawCard || !modal.rawCard.uid) return;
    const uid = modal.rawCard.uid;
    const p = this.human();
    if (!p || !p.hand.some(c => c.uid === uid)) return;
    if (this.mode === 'awaiting_action') {
      this.selectedActionCardUid = uid;
      this.confirmActionCard(actionType);
      return;
    }
    if (this.mode === 'strike_select') {
      if (actionType === 'strike') {
        this.pickStrikeCard(uid);
      } else if (actionType === 'ex') {
        const other = p.hand.find(c => c.key === modal.rawCard.key && c.uid !== uid);
        if (other) this.pickExStrike(uid, other.uid);
      }
      return;
    }
    if (this.mode === 'defend_select') {
      if (actionType === 'strike') {
        this.humanDefend({ type: 'hand', uid });
      } else if (actionType === 'ex') {
        const other = p.hand.find(c => c.key === modal.rawCard.key && c.uid !== uid);
        if (other) this.humanDefend({ type: 'ex', uid1: uid, uid2: other.uid });
      }
      return;
    }
    if (this.mode === 'boost_select' && actionType === 'boost') {
      this.pickBoostCard(uid);
    }
  }

  onCardContextMenu(ev, uid, isEX) {
    if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
    if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
    this.openCardModal(uid, { isEX: !!isEX });
    return false;
  }

  onCardDoubleClick(ev, uid, isEX) {
    if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
    if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
    this._suppressNextCardClickUid = uid;
    this.openCardModal(uid, { isEX: !!isEX });
    setTimeout(() => {
      if (this._suppressNextCardClickUid === uid) this._suppressNextCardClickUid = null;
    }, 360);
    return false;
  }

  onCardPointerUp(ev, uid, isEX) {
    if (!ev || ev.pointerType !== 'touch') return;
    const now = Date.now();
    const prev = this._lastCardTap || { uid: null, time: 0 };
    if (prev.uid === uid && (now - prev.time) <= 320) {
      this._lastCardTap = { uid: null, time: 0 };
      this._suppressNextCardClickUid = uid;
      if (typeof ev.preventDefault === 'function') ev.preventDefault();
      this.openCardModal(uid, { isEX: !!isEX });
      setTimeout(() => {
        if (this._suppressNextCardClickUid === uid) this._suppressNextCardClickUid = null;
      }, 360);
      return;
    }
    this._lastCardTap = { uid, time: now };
  }

  onCardTouchStart(ev, uid, isEX) {
    if (this._longPressTimer) { clearTimeout(this._longPressTimer); this._longPressTimer = null; }
    this._longPressTimer = setTimeout(() => {
      this._longPressTimer = null;
      this._suppressNextCardClickUid = uid;
      this.openCardModal(uid, { isEX: !!isEX });
      setTimeout(() => {
        if (this._suppressNextCardClickUid === uid) this._suppressNextCardClickUid = null;
      }, 400);
    }, 450);
  }

  onCardTouchEnd() {
    if (this._longPressTimer) { clearTimeout(this._longPressTimer); this._longPressTimer = null; }
  }

  onCardHover(uid, isEX) {
    const baseCard = this.findInspectableCard(uid);
    if (!baseCard) return;
    const card = isEX
      ? (this.engine ? this.engine.buildExCard(baseCard, baseCard) : { ...baseCard, isEX: true, pow: (baseCard.pow || 0) + 1 + (baseCard.exBonusPow || 0), spd: (baseCard.spd || 0) + 1, arm: (baseCard.arm || 0) + 1, grd: (baseCard.grd || 0) + 1 })
      : baseCard;
    this.inspectorTarget = { kind: 'card', card, rawCard: baseCard, uid, isEX: !!isEX };
    if (typeof updateUniversalInspectorSlot === 'function') updateUniversalInspectorSlot();
    if (typeof EventBus !== 'undefined') {
      EventBus.emit('OnCardHoverStart', { card: baseCard, isEX: !!isEX });
    }
  }

  onCardHoverEnd() {
    this.inspectorTarget = null;
    if (typeof updateUniversalInspectorSlot === 'function') updateUniversalInspectorSlot();
    const selCard = (this.mode === 'awaiting_action' && this.selectedActionCardUid && this.human())
      ? this.human().hand.find(c => c.uid === this.selectedActionCardUid)
      : null;
    if (selCard) {
      if (typeof StrikePreviewController !== 'undefined' && StrikePreviewController.syncSelectedCard) {
        StrikePreviewController.syncSelectedCard(selCard, false);
      } else if (typeof EventBus !== 'undefined') {
        EventBus.emit('OnCardHoverStart', { card: selCard, isEX: false });
      }
      return;
    }
    if (typeof EventBus !== 'undefined') {
      EventBus.emit('OnCardHoverEnd', {});
    }
  }

  onHudPillHover(kind, who, boostUid) {
    const player = who === 'human' ? this.human() : this.ai();
    if (!player) return;
    if (kind === 'innate') {
      this.inspectorTarget = { kind: 'innate', who, player };
    } else if (kind === 'galsia') {
      this.inspectorTarget = { kind: 'galsia', who, player };
    } else if (kind === 'fatality') {
      const fCard = player.fatalityCard
        || (player.hand || []).find(c => this.engine.isFatalityCard(c))
        || (player.removedCards || []).find(c => this.engine.isFatalityCard(c))
        || (CHARACTERS[player.characterKey] && (CHARACTERS[player.characterKey].specials || []).find(c => c.isFatality || c.type === 'fatality'));
      if (!fCard) return;
      this.inspectorTarget = { kind: 'fatality', who, player, card: fCard };
    } else if (kind === 'boost') {
      const entry = (player.boostsInPlay || []).find(b => b.card && (b.card.uid === boostUid || b.card.key === boostUid));
      if (!entry) return;
      this.inspectorTarget = { kind: 'boost', who, player, boostEntry: entry, card: entry.card };
    }
    if (typeof updateUniversalInspectorSlot === 'function') updateUniversalInspectorSlot();
  }

  onHudPillClick(kind, who, boostUid) {
    this.mobilePanelTab = 'inspector';
    if (this.rightRailCollapsed) {
      this.rightRailCollapsed = false;
      this.onHudPillHover(kind, who, boostUid);
      render();
      return;
    }
    this.onHudPillHover(kind, who, boostUid);
    this.syncMobilePanelTabDOM();
  }

  onHudPillHoverEnd() {
    this.inspectorTarget = null;
    if (typeof updateUniversalInspectorSlot === 'function') updateUniversalInspectorSlot();
  }

  toggleNormalMatrix() {
    if (this.rightRailTab === 'normals' && !this.rightRailCollapsed) {
      this.rightRailTab = 'log';
      this.mobilePanelTab = 'log';
      this.showNormalMatrix = false;
    } else {
      this.rightRailCollapsed = false;
      this.rightRailTab = 'normals';
      this.mobilePanelTab = 'normals';
      this.showNormalMatrix = true;
    }
    render();
  }

  selectActionCard(uid) {
    if (this._suppressNextCardClickUid && this._suppressNextCardClickUid === uid) {
      this._suppressNextCardClickUid = null;
      return;
    }
    if (this.mode !== 'awaiting_action' || this.engine.active !== this.humanId || this.engine.gameOver) return;
    this.selectedActionCardUid = (this.selectedActionCardUid === uid) ? null : uid;
    if (this.selectedActionCardUid) this.mobilePanelTab = 'inspector';
    render();
  }

  cancelActionCard() {
    this.selectedActionCardUid = null;
    render();
  }

  confirmActionCard(actionType) {
    const uid = this.selectedActionCardUid;
    this.selectedActionCardUid = null;
    if (!uid || this.mode !== 'awaiting_action' || this.engine.active !== this.humanId || this.engine.gameOver) return;
    const p = this.human();
    const card = p.hand.find(c => c.uid === uid);
    if (!card) return;
    if (actionType === 'strike') {
      if (p.chargedCard) { this.startStrike(); return; }
      if (typeof this.engine.isValidStrikeCard === 'function' && !this.engine.isValidStrikeCard(p, card)) { render(); return; }
      this.mode = 'strike_select';
      this.pickStrikeCard(uid);
    } else if (actionType === 'boost') {
      if (!card.boost || this.engine.isFatalityCard(card)) { render(); return; }
      this.mode = 'boost_select';
      this.pickBoostCard(uid);
    } else if (actionType === 'ex') {
      if (p.chargedCard) {
        if (card.key === p.chargedCard.key) {
          this.mode = 'strike_select';
          this.pickExChargedStrike(uid);
        } else {
          this.startStrike();
        }
        return;
      }
      if (typeof this.engine.isValidStrikeCard === 'function' && !this.engine.isValidStrikeCard(p, card)) { render(); return; }
      const other = p.hand.find(c => c.key === card.key && c.uid !== uid);
      if (other) {
        if (typeof this.engine.canPayStrikeCard === 'function'
          ? !this.engine.canPayStrikeCard(p, card, { isEX: true, secondCard: other })
          : (card.type === 'ultra' && typeof this.engine.canPayUltra === 'function' && !this.engine.canPayUltra(p, card))) {
          render();
          return;
        }
        this.mode = 'strike_select';
        this.pickExStrike(uid, other.uid);
      }
    }
  }

  quickCommitCard(uid, actionType) {
    if (this._suppressNextCardClickUid && this._suppressNextCardClickUid === uid) {
      this._suppressNextCardClickUid = null;
      return;
    }
    if (!uid || this.mode !== 'awaiting_action' || this.engine.active !== this.humanId || this.engine.gameOver) return;
    const p = this.human();
    const card = p && p.hand.find(c => c.uid === uid);
    if (!card) return;
    if (actionType === 'boost' && (!card.boost || this.engine.isFatalityCard(card))) return;
    this.selectedActionCardUid = uid;
    this.confirmActionCard(actionType);
  }

  quickCommitEx(uid1, uid2) {
    if (this.mode !== 'awaiting_action' || this.engine.active !== this.humanId || this.engine.gameOver) return;
    const p = this.human();
    if (!p || p.chargedCard) return;
    const c1 = p.hand.find(c => c.uid === uid1);
    const c2 = uid2 ? p.hand.find(c => c.uid === uid2 && c.uid !== uid1) : p.hand.find(c => c.key === (c1 && c.key) && c.uid !== uid1);
    if (!c1 || !c2 || c1.key !== c2.key) return;
    if (typeof this.engine.isValidStrikeCard === 'function' && !this.engine.isValidStrikeCard(p, c1)) return;
    if (typeof this.engine.canPayStrikeCard === 'function'
      ? !this.engine.canPayStrikeCard(p, c1, { isEX: true, secondCard: c2 })
      : (c1.type === 'ultra' && typeof this.engine.canPayUltra === 'function' && !this.engine.canPayUltra(p, c1))) return;
    this.selectedActionCardUid = null;
    this.mode = 'strike_select';
    this.pickExStrike(c1.uid, c2.uid);
  }

  onCardDragStart(ev, uid) {
    if (this.mode !== 'awaiting_action' || this.engine.active !== this.humanId) return;
    this.draggingCardUid = uid;
    if (ev && ev.dataTransfer) {
      ev.dataTransfer.setData('text/plain', uid);
      ev.dataTransfer.effectAllowed = 'move';
    }
    if (typeof setDragZoneActive === 'function') setDragZoneActive(true);
  }

  onCardDragEnd() {
    this.draggingCardUid = null;
    if (typeof setDragZoneActive === 'function') setDragZoneActive(false);
  }

  onBoardDrop(ev) {
    this.draggingCardUid = null;
    if (typeof setDragZoneActive === 'function') setDragZoneActive(false);
    if (this.mode !== 'awaiting_action' || this.engine.active !== this.humanId || !ev || !ev.dataTransfer) return;
    ev.preventDefault();
    const uid = ev.dataTransfer.getData('text/plain');
    if (!uid) return;
    if (typeof UXSettings !== 'undefined' && UXSettings.get('quickCommit')) {
      this.selectedActionCardUid = uid;
      this.confirmActionCard('strike');
    } else {
      this.selectedActionCardUid = uid;
      render();
    }
  }

  onBoostDrop(ev) {
    this.draggingCardUid = null;
    if (typeof setDragZoneActive === 'function') setDragZoneActive(false);
    if (this.mode !== 'awaiting_action' || this.engine.active !== this.humanId || !ev || !ev.dataTransfer) return;
    ev.preventDefault();
    const uid = ev.dataTransfer.getData('text/plain');
    if (!uid) return;
    if (typeof UXSettings !== 'undefined' && UXSettings.get('quickCommit')) {
      this.selectedActionCardUid = uid;
      this.confirmActionCard('boost');
    } else {
      this.selectedActionCardUid = uid;
      render();
    }
  }

  clickBoardSpace(spaceIdx) {
    if (this.mode !== 'awaiting_action' || this.engine.active !== this.humanId || this.engine.gameOver) return;
    const player = this.human(), opp = this.ai();
    if (spaceIdx === player.pos || spaceIdx === opp.pos) return;

    const dirToOpp = player.pos < opp.pos ? 1 : -1;
    const delta = spaceIdx - player.pos;
    const isAdvance = (delta * dirToOpp) > 0;
    const dir = isAdvance ? 'advance' : 'retreat';
    let spaces = Math.abs(delta);

    if (isAdvance) {
      const crossedOpp = (opp.pos - player.pos) * dirToOpp > 0 && (spaceIdx - opp.pos) * dirToOpp > 0;
      if (crossedOpp) spaces = Math.abs(delta) - 1;
      const sim = this.engine.simulateAdvance(player.pos, opp.pos, spaces, player);
      if (sim.pos !== spaceIdx) return;
    }
    const force = this.forceForMove(player, opp, dir, spaces);
    if (force <= 0) return;
    const suggested = this.engine.pickExactForceCards(player, force);
    if (!suggested) return;

    this.selectedActionCardUid = null;
    this.sel = { dir, spaces, force, chosen: suggested };
    this.mode = 'move_force_select';
    render();
  }
}

