// ============================================================
// STANDEE LAB — Dual-Mode Standee Choreography Sandbox &
// Action Frame / Breakout Frame / Standee Socket Inspector
// ============================================================

var StandeeLab = (() => {
  const BOARD_SIZE = 9;
  const SPEED_OPTIONS = [0.1, 0.25, 0.5, 1, 2];
  const ZOOM_OPTIONS = [1, 1.5, 2, 3];
  const MATTE_OPTIONS = [
    { key: 'stage', label: 'Stage Dark' },
    { key: 'black', label: 'Pitch Black' },
    { key: 'checker', label: 'Checkerboard' },
    { key: 'slate', label: 'Slate' },
  ];
  const TRACKED_EVENTS = [
    'OnStrikeReveal',
    'OnStrikeCast',
    'OnStrikeContact',
    'OnStrikeHit',
    'OnGuardBreak',
    'OnExceedActivated',
    'OnLethalDetected',
    'OnStrikePlaybackEnd',
  ];

  const QA_PRESETS = [
    {
      id: 'range3_sweep',
      label: 'Range 3 Sweep (Hit vs. Whiff)',
      description: 'Tests Breakout Frame, Socket-Targeted Lunge, and whiff cancellation at Range 3.',
      patch: {
        triggerMode: 'exchange',
        p1Char: 'ryu',
        p2Char: 'ken',
        p1Pos: 2,
        p2Pos: 5,
        p1Card: 'sweep',
        p2Card: 'block',
        actor: 'p1',
        singlePhase: 'hit_attack',
        hitLanded: true,
        guardOutcome: 'normal',
        isEX: false,
        criticalPaid: false,
        p1Exceeded: false,
        p2Exceeded: false,
        confirmedLethal: false,
      },
    },
    {
      id: 'cross_backdash',
      label: 'Cross Backdash Retreat',
      description: 'Tests After: Retreat 3 (Ryu hop vs. Ken backflip) with zero accidental facing flip.',
      patch: {
        triggerMode: 'exchange',
        p1Char: 'ryu',
        p2Char: 'ken',
        p1Pos: 4,
        p2Pos: 5,
        p1Card: 'cross',
        p2Card: 'cross',
        actor: 'p1',
        singlePhase: 'after',
        hitLanded: true,
        guardOutcome: 'normal',
        isEX: false,
        criticalPaid: false,
        p1Exceeded: false,
        p2Exceeded: false,
        confirmedLethal: false,
      },
    },
    {
      id: 'dive_crossup',
      label: 'Dive Cross-Up Side Swap',
      description: 'Tests midpoint X-crossover flip when advancing past the opponent.',
      patch: {
        triggerMode: 'exchange',
        p1Char: 'ken',
        p2Char: 'ryu',
        p1Pos: 3,
        p2Pos: 4,
        p1Card: 'dive',
        p2Card: 'block',
        actor: 'p1',
        singlePhase: 'before',
        hitLanded: true,
        guardOutcome: 'normal',
        isEX: false,
        criticalPaid: false,
        p1Exceeded: false,
        p2Exceeded: false,
        confirmedLethal: false,
      },
    },
    {
      id: 'ultra_superfreeze',
      label: 'Ultra Superfreeze & Contact-Locked Impact',
      description: 'Tests Superfreeze cut-in, Impact Frame, Battle Scar, and deferred knockback.',
      patch: {
        triggerMode: 'exchange',
        p1Char: 'ryu',
        p2Char: 'ken',
        p1Pos: 2,
        p2Pos: 5,
        p1Card: 'metsu_hadoken',
        p2Card: 'block',
        actor: 'p1',
        singlePhase: 'hit_attack',
        hitLanded: true,
        guardOutcome: 'stun',
        isEX: false,
        criticalPaid: true,
        p1Exceeded: true,
        p2Exceeded: false,
        confirmedLethal: true,
      },
    },
    {
      id: 'guard_vs_stun',
      label: 'Guard Held vs. Stun',
      description: 'Tests Track 2 additive flinch while holding startup pose vs. Track 1 Stun abort.',
      patch: {
        triggerMode: 'exchange',
        p1Char: 'ryu',
        p2Char: 'zangief',
        p1Pos: 3,
        p2Pos: 4,
        p1Card: 'assault',
        p2Card: 'sweep',
        actor: 'p1',
        singlePhase: 'hit_defend',
        hitLanded: true,
        guardOutcome: 'guard_held',
        isEX: false,
        criticalPaid: false,
        p1Exceeded: false,
        p2Exceeded: false,
        confirmedLethal: false,
      },
    },
    {
      id: 'exceed_escalation',
      label: 'Exceed Awakening & VFX Escalation',
      description: 'Compares Innate vs. Exceeded Fresnel rim, aura plumes, and VFX Escalation Law.',
      patch: {
        triggerMode: 'single',
        p1Char: 'ken',
        p2Char: 'ryu',
        p1Pos: 2,
        p2Pos: 6,
        p1Card: 'hadoken_ken',
        p2Card: 'hadoken_ryu',
        actor: 'p1',
        singlePhase: 'exceed',
        hitLanded: true,
        guardOutcome: 'normal',
        isEX: false,
        criticalPaid: true,
        p1Exceeded: true,
        p2Exceeded: true,
        confirmedLethal: false,
      },
    },
  ];

  const SINGLE_PHASES = [
    { key: 'hit_attack', label: 'Hit Attack' },
    { key: 'before', label: 'Before Move' },
    { key: 'range', label: 'Range Whiff' },
    { key: 'after', label: 'After Move' },
    { key: 'hit_defend', label: 'Hit Defend / Flinch' },
    { key: 'stunned', label: 'Stunned' },
    { key: 'exceed', label: 'Exceed Awakening' },
    { key: 'move_advance', label: 'Move: Advance 2' },
    { key: 'move_retreat', label: 'Move: Retreat 3' },
    { key: 'move_crossup', label: 'Move: Cross-Up' },
  ];

  const SOCKET_COLORS = {
    leadHand: '#f97316',
    rearHand: '#fb923c',
    leadFoot: '#22c55e',
    rearFoot: '#4ade80',
    chest: '#38bdf8',
    head: '#e879f9',
  };

  const state = {
    isOpen: false,
    activeTab: 'sandbox', // 'sandbox' | 'inspector'
    showAllRoster: false,
    p1Char: 'ryu',
    p2Char: 'ken',
    p1Pos: 2,
    p2Pos: 5,
    triggerMode: 'exchange', // 'single' | 'exchange'
    actor: 'p1',
    singlePhase: 'hit_attack',
    p1Card: 'sweep',
    p2Card: 'block',
    hitLanded: true,
    guardOutcome: 'normal', // 'normal' | 'guard_held' | 'stun'
    isEX: false,
    criticalPaid: false,
    p1Exceeded: false,
    p2Exceeded: false,
    confirmedLethal: false,
    activePresetId: null,
    // Playback
    paused: false,
    speed: 1,
    autoLoop: false,
    // Diagnostics
    overlays: {
      sockets: false,
      guides: false,
      mesh: false,
    },
    eventLog: [],
    // Tab 2: Frame & Socket Inspector
    inspChar: 'ryu',
    inspFrameKey: 'idle',
    inspZoom: 1,
    inspMatte: 'stage', // 'stage' | 'black' | 'checker' | 'slate'
    inspMirrored: false,
    inspShowSockets: true,
    inspShowGuides: true,
    inspDrafts: {}, // `${charKey}:${frameKey}` -> { uvSockets, calibration }
    inspCopyStatus: '',
  };

  let eventUnsubs = [];
  let telemetryTimer = null;
  let loopTimer = null;
  let keyListenerBound = false;
  let inspectorDragCleanup = null;
  let logStartMs = 0;

  function escHtml(str) {
    if (typeof esc === 'function') return esc(str);
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function cloneDeep(obj) {
    return obj ? JSON.parse(JSON.stringify(obj)) : obj;
  }

  function getStandeesMap() {
    return (typeof FIGHTER_STANDEES !== 'undefined' && FIGHTER_STANDEES) ? FIGHTER_STANDEES : {};
  }

  function getCharactersMap() {
    return (typeof CHARACTERS !== 'undefined' && CHARACTERS) ? CHARACTERS : {};
  }

  function getNormalsList() {
    return (typeof NORMALS !== 'undefined' && Array.isArray(NORMALS)) ? NORMALS : [];
  }

  function isStandeeFighter(key) {
    const map = getStandeesMap();
    return !!map[key];
  }

  function getFighterFrameCount(key) {
    const spec = getStandeesMap()[key];
    if (!spec) return 0;
    if (spec.frames && typeof spec.frames === 'object') {
      return Math.max(1, Object.keys(spec.frames).length);
    }
    return 1;
  }

  function getFighterChoices(includeAllRoster) {
    const standees = getStandeesMap();
    const chars = getCharactersMap();
    const useAll = includeAllRoster != null ? !!includeAllRoster : state.showAllRoster;
    const keys = useAll
      ? Array.from(new Set([...Object.keys(standees), ...Object.keys(chars)]))
      : Object.keys(standees);

    const out = keys.map((key) => {
      const c = chars[key];
      const hasStandee = !!standees[key];
      const frameCount = hasStandee ? getFighterFrameCount(key) : 0;
      const tier = !hasStandee ? 'plaque' : (frameCount > 1 ? 'multi' : 'single');
      return {
        key,
        name: (c && c.name) ? c.name : key,
        hasStandee,
        frameCount,
        tier,
      };
    });

    out.sort((a, b) => {
      const rank = (t) => (t === 'multi' ? 0 : (t === 'single' ? 1 : 2));
      const rd = rank(a.tier) - rank(b.tier);
      if (rd !== 0) return rd;
      return a.name.localeCompare(b.name);
    });
    return out;
  }

  function getCardsForFighter(charKey) {
    const out = [];
    const seen = new Set();
    const pushCard = (card, group) => {
      if (!card || !card.key || seen.has(card.key)) return;
      seen.add(card.key);
      out.push({
        key: card.key,
        name: card.name || card.key,
        type: card.type || group,
        range: Array.isArray(card.range) ? card.range : null,
        pow: card.pow != null ? card.pow : 0,
        spd: card.spd != null ? card.spd : 0,
        arm: card.arm != null ? card.arm : 0,
        grd: card.grd != null ? card.grd : 0,
      });
    };

    const chars = getCharactersMap();
    const c = chars[charKey];
    if (c && Array.isArray(c.specials)) {
      for (const s of c.specials) {
        if (s && s.type === 'ultra') pushCard(s, 'ultra');
      }
      for (const s of c.specials) {
        if (s && s.type !== 'ultra') pushCard(s, 'special');
      }
    }
    for (const n of getNormalsList()) {
      pushCard(n, 'normal');
    }
    return out;
  }

  function findCardMeta(charKey, cardKey) {
    const list = getCardsForFighter(charKey);
    const found = list.find((c) => c.key === cardKey);
    if (found) return found;
    return {
      key: cardKey || 'sweep',
      name: cardKey || 'Sweep',
      type: (String(cardKey || '').includes('metsu') || String(cardKey || '').includes('shinryu') || String(cardKey || '').includes('ultra')) ? 'ultra' : 'normal',
      range: [1, 3],
      pow: 4,
      spd: 4,
      arm: 0,
      grd: 3,
    };
  }

  function clampSpace(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return 0;
    return Math.max(0, Math.min(BOARD_SIZE - 1, Math.round(v)));
  }

  function moveTowards(from, target, steps) {
    const dir = from < target ? 1 : (from > target ? -1 : 1);
    let cur = from;
    for (let i = 0; i < steps; i++) {
      const next = cur + dir;
      if (next < 0 || next >= BOARD_SIZE) break;
      cur = next;
    }
    return cur;
  }

  function moveAway(from, other, steps) {
    const dir = from < other ? -1 : (from > other ? 1 : -1);
    let cur = from;
    for (let i = 0; i < steps; i++) {
      const next = cur + dir;
      if (next < 0 || next >= BOARD_SIZE) break;
      cur = next;
    }
    return cur;
  }

  function computeRange(p1Pos, p2Pos) {
    return Math.abs(clampSpace(p1Pos) - clampSpace(p2Pos));
  }

  function getSyntheticPlayers() {
    return {
      p1: {
        id: 'p1',
        charKey: state.p1Char,
        pos: state.p1Pos,
        exceeded: !!state.p1Exceeded,
        life: 30,
        boostsInPlay: [],
      },
      p2: {
        id: 'p2',
        charKey: state.p2Char,
        pos: state.p2Pos,
        exceeded: !!state.p2Exceeded,
        life: 30,
        boostsInPlay: [],
      },
    };
  }

  function buildSyntheticStrikeInfo(opts = {}) {
    const cfg = {
      p1Char: opts.p1Char || state.p1Char,
      p2Char: opts.p2Char || state.p2Char,
      p1Pos: opts.p1Pos != null ? clampSpace(opts.p1Pos) : state.p1Pos,
      p2Pos: opts.p2Pos != null ? clampSpace(opts.p2Pos) : state.p2Pos,
      p1Card: opts.p1Card || state.p1Card,
      p2Card: opts.p2Card || state.p2Card,
      hitLanded: opts.hitLanded != null ? !!opts.hitLanded : state.hitLanded,
      guardOutcome: opts.guardOutcome || state.guardOutcome,
      isEX: opts.isEX != null ? !!opts.isEX : state.isEX,
      criticalPaid: opts.criticalPaid != null ? !!opts.criticalPaid : state.criticalPaid,
      confirmedLethal: opts.confirmedLethal != null ? !!opts.confirmedLethal : state.confirmedLethal,
    };

    const c1 = findCardMeta(cfg.p1Char, cfg.p1Card);
    const c2 = findCardMeta(cfg.p2Char, cfg.p2Card);
    const spd1 = c1.spd + (cfg.isEX ? 1 : 0);
    const spd2 = c2.spd + (cfg.isEX ? 1 : 0);
    const firstId = spd1 >= spd2 ? 'p1' : 'p2';
    const secondId = firstId === 'p1' ? 'p2' : 'p1';
    const speedTie = spd1 === spd2;

    const cardFor = (pid) => (pid === 'p1' ? c1 : c2);
    const isUltraCard = (card) => String(card.type || '').toLowerCase() === 'ultra' || card.key === 'metsu_hadoken' || card.key === 'shinryuken';

    let p1Pos = cfg.p1Pos;
    let p2Pos = cfg.p2Pos;
    const timeline = [];

    const pushStep = (s) => timeline.push({ ...s, p1Pos, p2Pos });

    // Reveal
    pushStep({
      phase: 'reveal',
      actor: firstId,
      speedWinner: firstId,
      speedTie,
      cardKey: cardFor(firstId).key,
      cardName: cardFor(firstId).name,
      cardType: isUltraCard(cardFor(firstId)) ? 'ultra' : cardFor(firstId).type,
    });

    const resolveSide = (actorId, isFirst) => {
      const defId = actorId === 'p1' ? 'p2' : 'p1';
      const card = cardFor(actorId);
      const defCard = cardFor(defId);
      const cType = isUltraCard(card) ? 'ultra' : (card.type || 'normal');
      const cardKey = card.key;

      // Before movement (for Dive / Assault)
      let didBefore = false;
      if (cardKey === 'dive') {
        const cur = actorId === 'p1' ? p1Pos : p2Pos;
        const opp = actorId === 'p1' ? p2Pos : p1Pos;
        const next = moveTowards(cur, opp, 3);
        if (next !== cur) {
          if (actorId === 'p1') p1Pos = next;
          else p2Pos = next;
          didBefore = true;
        }
      } else if (cardKey === 'assault') {
        const cur = actorId === 'p1' ? p1Pos : p2Pos;
        const opp = actorId === 'p1' ? p2Pos : p1Pos;
        const next = moveTowards(cur, opp, 2);
        if (next !== cur && next !== opp) {
          if (actorId === 'p1') p1Pos = next;
          else p2Pos = next;
          didBefore = true;
        }
      }
      if (didBefore) {
        pushStep({
          phase: 'before',
          actor: actorId,
          defenderId: defId,
          cardKey,
          cardName: card.name,
          cardType: cType,
        });
      }

      // Range check
      const lands = isFirst ? cfg.hitLanded : (cfg.hitLanded && cfg.guardOutcome !== 'stun' && cardKey !== 'block');
      pushStep({
        phase: 'range',
        actor: actorId,
        defenderId: defId,
        hitLanded: lands,
        cardKey,
        cardName: card.name,
        cardType: cType,
      });

      if (!lands) return;

      // Hit resolution
      const effPow = Math.max(1, card.pow + (cfg.isEX ? 1 : 0) + (cfg.criticalPaid ? 2 : 0));
      const effArm = defCard.arm || 0;
      const effGrd = cfg.guardOutcome === 'guard_held'
        ? effPow + 4
        : (cfg.guardOutcome === 'stun' ? Math.max(0, effPow - 2) : (defCard.grd || 0));
      const damage = Math.max(0, effPow - effArm);
      const isStun = isFirst && cfg.guardOutcome === 'stun';
      const isGuardHeld = isFirst && cfg.guardOutcome === 'guard_held';
      const lethal = isFirst && cfg.confirmedLethal;

      pushStep({
        phase: 'hit',
        actor: actorId,
        defenderId: defId,
        damageDealt: isGuardHeld ? Math.min(damage, 1) : damage,
        effectivePower: effPow,
        effectiveArmor: effArm,
        effectiveGuard: isGuardHeld ? Math.max(effGrd, 9) : effGrd,
        guardBroken: isStun,
        stunned: isStun,
        confirmedLethal: lethal,
        cardKey,
        cardName: card.name,
        cardType: cType,
        isEX: cfg.isEX,
        criticalPaid: cfg.criticalPaid,
      });

      // After movement (Cross: Retreat 3)
      if (cardKey === 'cross') {
        const cur = actorId === 'p1' ? p1Pos : p2Pos;
        const opp = actorId === 'p1' ? p2Pos : p1Pos;
        const next = moveAway(cur, opp, 3);
        if (next !== cur) {
          if (actorId === 'p1') p1Pos = next;
          else p2Pos = next;
          pushStep({
            phase: 'after',
            actor: actorId,
            defenderId: defId,
            cardKey,
            cardName: card.name,
            cardType: cType,
          });
        }
      }
    };

    resolveSide(firstId, true);

    if (cfg.guardOutcome === 'stun' && cfg.hitLanded) {
      const defCard = cardFor(secondId);
      pushStep({
        phase: 'stunned',
        actor: secondId,
        defenderId: firstId,
        damageDealt: Math.max(1, cardFor(firstId).pow),
        effectiveGuard: defCard.grd || 0,
        stunned: true,
        guardBroken: true,
        cardKey: defCard.key,
        cardName: defCard.name,
        cardType: defCard.type || 'normal',
      });
    } else if (!cfg.confirmedLethal && cardFor(secondId).key !== 'block') {
      resolveSide(secondId, false);
    }

    pushStep({
      phase: 'cleanup',
      actor: firstId,
    });

    return {
      firstId,
      secondId,
      speedTie,
      sides: {
        p1: {
          cardKey: c1.key,
          cardName: c1.name,
          cardType: isUltraCard(c1) ? 'ultra' : c1.type,
          isEX: cfg.isEX,
          criticalPaid: cfg.criticalPaid,
        },
        p2: {
          cardKey: c2.key,
          cardName: c2.name,
          cardType: isUltraCard(c2) ? 'ultra' : c2.type,
          isEX: cfg.isEX,
          criticalPaid: cfg.criticalPaid,
        },
      },
      timeline,
    };
  }

  // ---- Frame & Socket Inspector Helpers ----

  function getFrameList(charKey) {
    const spec = getStandeesMap()[charKey];
    if (!spec) return [];
    if (spec.frames && typeof spec.frames === 'object') {
      return Object.keys(spec.frames).map((fk) => {
        const fs = spec.frames[fk] || {};
        const cal = fs.calibration || spec.calibration || { width: 480, height: 640, anchorXRatio: 0.5, footBottomRatio: 0.98, headTopRatio: 0.02, muzzleRel: { dx: 0.2, h: 0.56 }, impactRel: { dx: 0.02, h: 0.54 } };
        const w = cal.width || 480;
        const h = cal.height || 640;
        return {
          key: fk,
          src: fs.src || spec.src,
          width: w,
          height: h,
          heightScale: fs.heightScale != null ? fs.heightScale : (spec.heightScale != null ? spec.heightScale : 1),
          isBreakout: w > h,
          calibration: cloneDeep(cal),
          uvSockets: cloneDeep(fs.uvSockets || {}),
        };
      });
    }
    const cal = spec.calibration || { width: 480, height: 640, anchorXRatio: 0.5, footBottomRatio: 0.98, headTopRatio: 0.02, muzzleRel: { dx: 0.2, h: 0.56 }, impactRel: { dx: 0.02, h: 0.54 } };
    return [{
      key: 'idle',
      src: spec.src,
      width: cal.width || 480,
      height: cal.height || 640,
      heightScale: spec.heightScale != null ? spec.heightScale : 1,
      isBreakout: (cal.width || 480) > (cal.height || 640),
      calibration: cloneDeep(cal),
      uvSockets: {},
    }];
  }

  function draftKey(charKey, frameKey) {
    return `${charKey}:${frameKey}`;
  }

  function getFrameDraft(charKey, frameKey) {
    const dk = draftKey(charKey, frameKey);
    if (!state.inspDrafts[dk]) {
      const list = getFrameList(charKey);
      const item = list.find((f) => f.key === frameKey) || list[0];
      if (!item) return null;
      state.inspDrafts[dk] = {
        calibration: cloneDeep(item.calibration),
        uvSockets: cloneDeep(item.uvSockets),
      };
    }
    return state.inspDrafts[dk];
  }

  function updateDraftSocket(charKey, frameKey, socketName, normX, h) {
    const draft = getFrameDraft(charKey, frameKey);
    if (!draft) return null;
    if (!draft.uvSockets[socketName]) draft.uvSockets[socketName] = { normX: 0.5, h: 0.5 };
    draft.uvSockets[socketName].normX = round4(clamp01(normX));
    draft.uvSockets[socketName].h = round4(clamp01(h));
    state.inspCopyStatus = '';
    return draft.uvSockets[socketName];
  }

  function updateDraftCalibration(charKey, frameKey, field, value) {
    const draft = getFrameDraft(charKey, frameKey);
    if (!draft) return null;
    const cal = draft.calibration;
    if (field === 'anchorXRatio' || field === 'footBottomRatio' || field === 'headTopRatio') {
      cal[field] = round4(clamp01(value));
    } else if (field === 'muzzleDx') {
      if (!cal.muzzleRel) cal.muzzleRel = { dx: 0.2, h: 0.56 };
      cal.muzzleRel.dx = round4(Math.max(-0.5, Math.min(0.8, Number(value) || 0)));
    } else if (field === 'muzzleH') {
      if (!cal.muzzleRel) cal.muzzleRel = { dx: 0.2, h: 0.56 };
      cal.muzzleRel.h = round4(clamp01(value));
    } else if (field === 'impactDx') {
      if (!cal.impactRel) cal.impactRel = { dx: 0.02, h: 0.54 };
      cal.impactRel.dx = round4(Math.max(-0.5, Math.min(0.8, Number(value) || 0)));
    } else if (field === 'impactH') {
      if (!cal.impactRel) cal.impactRel = { dx: 0.02, h: 0.54 };
      cal.impactRel.h = round4(clamp01(value));
    }
    state.inspCopyStatus = '';
    return cal;
  }

  function resetFrameDraft(charKey = state.inspChar, frameKey = state.inspFrameKey) {
    delete state.inspDrafts[draftKey(charKey, frameKey)];
    state.inspCopyStatus = '';
    renderModal();
  }

  function exportFrameJson(charKey = state.inspChar, frameKey = state.inspFrameKey) {
    const draft = getFrameDraft(charKey, frameKey);
    if (!draft) return '{}';
    const list = getFrameList(charKey);
    const meta = list.find((f) => f.key === frameKey) || list[0];
    const out = {
      src: meta ? meta.src : '',
      calibration: draft.calibration,
      uvSockets: draft.uvSockets,
    };
    return JSON.stringify(out, null, 2);
  }

  function clamp01(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(1, n));
  }

  function round4(n) {
    return Math.round(n * 10000) / 10000;
  }

  // ---- Event Logging ----

  function pushLog(eventName, detail) {
    const elapsed = logStartMs > 0 && typeof performance !== 'undefined'
      ? Math.max(0, Math.round(performance.now() - logStartMs))
      : 0;
    state.eventLog.unshift({
      t: elapsed,
      event: eventName,
      detail: String(detail || ''),
    });
    if (state.eventLog.length > 60) state.eventLog.length = 60;
    updateLogDOM();
  }

  function formatEventDetail(name, p) {
    if (!p) return '';
    if (name === 'OnStrikeReveal') {
      const f = p.strikeInfo && p.strikeInfo.firstId;
      return f ? `first=${f}` : '';
    }
    if (name === 'OnStrikeHit') {
      return `${p.actor || p.playerId} -> ${p.defenderId} dmg=${p.damage} ${p.cardKey || ''}${p.guardBroken ? ' STUN' : ''}${p.confirmedLethal ? ' LETHAL' : ''}`;
    }
    if (name === 'OnGuardBreak') {
      return `stunned=${p.stunnedPlayerId || p.playerId}`;
    }
    if (name === 'OnExceedActivated') {
      return `pid=${p.playerId || p.pid || ''}`;
    }
    if (name === 'OnStrikeCast' || name === 'OnStrikeContact') {
      return `${p.pid || p.actor || ''} ${p.cardKey || ''}`;
    }
    if (name === 'OnStrikePlaybackEnd') {
      return p.skipped ? 'skipped' : 'complete';
    }
    return '';
  }

  function subscribeEvents() {
    unsubscribeEvents();
    if (typeof EventBus === 'undefined' || !EventBus.on) return;
    for (const evName of TRACKED_EVENTS) {
      const fn = (payload) => {
        if (!state.isOpen || state.activeTab !== 'sandbox') return;
        pushLog(evName, formatEventDetail(evName, payload));
      };
      EventBus.on(evName, fn);
      eventUnsubs.push({ evName, fn });
    }
  }

  function unsubscribeEvents() {
    if (typeof EventBus !== 'undefined' && EventBus.off) {
      for (const u of eventUnsubs) {
        EventBus.off(u.evName, u.fn);
      }
    }
    eventUnsubs = [];
  }

  // ---- Stage Attachment ----

  function attachStageToLab() {
    if (typeof document === 'undefined') return;
    const scopeEl = document.querySelector('#standeeLabOverlay .sl-stage-scope');
    if (!scopeEl) return;

    if (typeof StandeeAssets !== 'undefined' && StandeeAssets.ensureLoaded) {
      if (isStandeeFighter(state.p1Char)) StandeeAssets.ensureLoaded(state.p1Char);
      if (isStandeeFighter(state.p2Char)) StandeeAssets.ensureLoaded(state.p2Char);
    }

    if (typeof StandeeStage !== 'undefined' && StandeeStage.setLabContext) {
      StandeeStage.setLabContext({
        scopeEl,
        getPlayers: getSyntheticPlayers,
        zIndex: 1095,
      });
      if (StandeeStage.setLabTimeControl) {
        StandeeStage.setLabTimeControl({ speed: state.speed, paused: state.paused });
      }
      if (StandeeStage.setLabOverlays) {
        StandeeStage.setLabOverlays(state.overlays);
      }
    }
    if (typeof HitParticleEngine !== 'undefined' && HitParticleEngine.setBoardScope) {
      HitParticleEngine.setBoardScope(scopeEl);
    }
  }

  function detachStageFromLab() {
    clearLoopTimer();
    if (typeof StrikePlaybackController !== 'undefined' && StrikePlaybackController.stop) {
      StrikePlaybackController.stop();
    }
    if (typeof HitParticleEngine !== 'undefined') {
      if (HitParticleEngine.clear) HitParticleEngine.clear();
      if (HitParticleEngine.setBoardScope) HitParticleEngine.setBoardScope(null);
    }
    if (typeof StandeeStage !== 'undefined' && StandeeStage.setLabContext) {
      StandeeStage.setLabContext(null);
    }
  }

  function clearLoopTimer() {
    if (loopTimer) {
      clearTimeout(loopTimer);
      loopTimer = null;
    }
  }

  // ---- Choreography Triggers ----

  function runAction() {
    if (!state.isOpen || state.activeTab !== 'sandbox') return;
    clearLoopTimer();
    logStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (state.paused) {
      setPaused(false);
    }
    attachStageToLab();

    if (state.triggerMode === 'exchange') {
      const strikeInfo = buildSyntheticStrikeInfo();
      pushLog('LabExchange', `${state.p1Char}:${state.p1Card} vs ${state.p2Char}:${state.p2Card} (R${computeRange(state.p1Pos, state.p2Pos)})`);
      if (typeof StrikePlaybackController !== 'undefined' && StrikePlaybackController.start) {
        StrikePlaybackController.start(strikeInfo, () => {
          if (state.isOpen && state.activeTab === 'sandbox' && state.autoLoop) {
            loopTimer = setTimeout(runAction, 350);
          }
        });
      }
      return;
    }

    // Single Move / Phase trigger
    const actor = state.actor === 'p2' ? 'p2' : 'p1';
    const opp = actor === 'p1' ? 'p2' : 'p1';
    const actorChar = actor === 'p1' ? state.p1Char : state.p2Char;
    const cardKey = actor === 'p1' ? state.p1Card : state.p2Card;
    const phase = state.singlePhase;

    if (phase === 'move_advance' || phase === 'move_retreat' || phase === 'move_crossup') {
      const cur = actor === 'p1' ? state.p1Pos : state.p2Pos;
      const oppPos = actor === 'p1' ? state.p2Pos : state.p1Pos;
      let next = cur;
      if (phase === 'move_advance') next = moveTowards(cur, oppPos, 2);
      else if (phase === 'move_retreat') next = moveAway(cur, oppPos, 3);
      else {
        const dir = cur <= oppPos ? 1 : -1;
        next = clampSpace(oppPos + dir);
      }
      if (actor === 'p1') state.p1Pos = next;
      else state.p2Pos = next;
      const p1Pos = state.p1Pos;
      const p2Pos = state.p2Pos;
      pushLog('LabMove', `${actor} ${phase}: sp ${cur + 1} -> ${next + 1}`);
      if (typeof StandeeStage !== 'undefined' && StandeeStage.notifyBoardMove) {
        StandeeStage.notifyBoardMove({ pid: actor, nextSpace: next, p1Pos, p2Pos });
      }
      if (state.autoLoop) {
        loopTimer = setTimeout(() => {
          if (actor === 'p1') state.p1Pos = cur;
          else state.p2Pos = cur;
          attachStageToLab();
          loopTimer = setTimeout(runAction, 200);
        }, 900);
      }
      return;
    }

    if (phase === 'exceed') {
      if (actor === 'p1') state.p1Exceeded = true;
      else state.p2Exceeded = true;
      pushLog('OnExceedActivated', `pid=${actor} (${actorChar})`);
      if (typeof EventBus !== 'undefined' && EventBus.emit) {
        EventBus.emit('OnExceedActivated', { playerId: actor, pid: actor, charKey: actorChar });
      }
      if (typeof StandeeStage !== 'undefined' && StandeeStage.triggerChoreography) {
        StandeeStage.triggerChoreography(actor, cardKey, 'exceed', { exceeded: true });
      }
      if (state.autoLoop) loopTimer = setTimeout(runAction, 1600);
      return;
    }

    const card = findCardMeta(actorChar, cardKey);
    const ctx = {
      exceeded: actor === 'p1' ? state.p1Exceeded : state.p2Exceeded,
      rangeSpaces: Math.max(1, computeRange(state.p1Pos, state.p2Pos)),
      isEX: state.isEX,
      criticalPaid: state.criticalPaid,
      damageDealt: card.pow || 4,
      hitLanded: phase !== 'range',
      guardBroken: state.guardOutcome === 'stun',
      stunned: phase === 'stunned' || state.guardOutcome === 'stun',
    };
    pushLog('LabPhase', `${actor} ${phase} (${cardKey})`);
    if (typeof StandeeStage !== 'undefined' && StandeeStage.triggerChoreography) {
      const targetPid = phase === 'hit_defend' || phase === 'stunned' ? opp : actor;
      StandeeStage.triggerChoreography(targetPid, cardKey, phase, ctx);
    }
    if (phase === 'hit_attack' && typeof EventBus !== 'undefined' && EventBus.emit) {
      setTimeout(() => {
        if (!state.isOpen || state.activeTab !== 'sandbox') return;
        EventBus.emit('OnStrikeHit', {
          playerId: actor,
          actor,
          defenderId: opp,
          damage: card.pow || 4,
          effectivePower: card.pow || 4,
          effectiveArmor: 0,
          effectiveGuard: card.grd || 0,
          guardBroken: state.guardOutcome === 'stun',
          stunned: state.guardOutcome === 'stun',
          confirmedLethal: state.confirmedLethal,
          cardKey,
          cardName: card.name,
          cardType: card.type,
          isEX: state.isEX,
          criticalPaid: state.criticalPaid,
        });
      }, 180);
    }
    if (state.autoLoop) {
      loopTimer = setTimeout(runAction, 1400);
    }
  }

  function resetStage() {
    clearLoopTimer();
    if (typeof StrikePlaybackController !== 'undefined' && StrikePlaybackController.stop) {
      StrikePlaybackController.stop();
    }
    if (typeof HitParticleEngine !== 'undefined' && HitParticleEngine.clear) {
      HitParticleEngine.clear();
    }
    if (typeof StandeeStage !== 'undefined' && StandeeStage.resetLabStage) {
      StandeeStage.resetLabStage();
    }
    pushLog('LabReset', 'stage cleared');
  }

  function applyPreset(presetId) {
    const preset = QA_PRESETS.find((p) => p.id === presetId);
    if (!preset) return null;
    Object.assign(state, preset.patch);
    state.activePresetId = preset.id;
    state.activeTab = 'sandbox';
    if (state.isOpen) {
      renderModal();
      attachStageToLab();
    }
    return preset;
  }

  // ---- Controls ----

  function setActiveTab(tab) {
    const next = tab === 'inspector' ? 'inspector' : 'sandbox';
    if (state.activeTab === next && state.isOpen) return;
    state.activeTab = next;
    if (next === 'inspector') {
      detachStageFromLab();
      if (!isStandeeFighter(state.inspChar)) {
        state.inspChar = Object.keys(getStandeesMap())[0] || 'ryu';
      }
      const frames = getFrameList(state.inspChar);
      if (!frames.some((f) => f.key === state.inspFrameKey)) {
        state.inspFrameKey = frames[0] ? frames[0].key : 'idle';
      }
    }
    renderModal();
    if (next === 'sandbox') {
      attachStageToLab();
    }
  }

  function setPaused(val) {
    state.paused = !!val;
    if (typeof StandeeStage !== 'undefined' && StandeeStage.setLabTimeControl) {
      StandeeStage.setLabTimeControl({ paused: state.paused, speed: state.speed });
    }
    if (state.isOpen) updatePlaybackButtonsDOM();
  }

  function togglePaused() {
    setPaused(!state.paused);
  }

  function setSpeed(speed) {
    const n = Number(speed);
    if (!Number.isFinite(n)) return;
    state.speed = n;
    if (typeof StandeeStage !== 'undefined' && StandeeStage.setLabTimeControl) {
      StandeeStage.setLabTimeControl({ speed: state.speed, paused: state.paused });
    }
    if (state.isOpen) renderModal();
  }

  function stepFrame(ms) {
    if (!state.paused) setPaused(true);
    const dtSec = Math.max(0.001, (Number(ms) || 16.7) / 1000);
    if (typeof StandeeStage !== 'undefined' && StandeeStage.stepLabFrame) {
      StandeeStage.stepLabFrame(dtSec);
    }
    updateTelemetryDOM();
  }

  function toggleOverlay(key) {
    if (!(key in state.overlays)) return;
    state.overlays[key] = !state.overlays[key];
    if (typeof StandeeStage !== 'undefined' && StandeeStage.setLabOverlays) {
      StandeeStage.setLabOverlays(state.overlays);
    }
    if (state.isOpen) renderModal();
  }

  function setFighter(pid, charKey) {
    if (pid === 'p1') state.p1Char = charKey;
    else state.p2Char = charKey;
    const cards = getCardsForFighter(charKey);
    const current = pid === 'p1' ? state.p1Card : state.p2Card;
    if (!cards.some((c) => c.key === current) && cards[0]) {
      if (pid === 'p1') state.p1Card = cards[0].key;
      else state.p2Card = cards[0].key;
    }
    state.activePresetId = null;
    if (state.isOpen) {
      renderModal();
      attachStageToLab();
    }
  }

  function setSpace(pid, sp) {
    const val = clampSpace(sp);
    if (pid === 'p1') state.p1Pos = val;
    else state.p2Pos = val;
    state.activePresetId = null;
    if (state.isOpen) {
      renderModal();
      attachStageToLab();
    }
  }

  function swapSides() {
    const tmp = state.p1Pos;
    state.p1Pos = state.p2Pos;
    state.p2Pos = tmp;
    if (state.isOpen) {
      renderModal();
      attachStageToLab();
    }
  }

  function toggleReducedHitStop() {
    if (typeof UXSettings !== 'undefined' && UXSettings.get && UXSettings.set) {
      UXSettings.set('reducedHitStop', !UXSettings.get('reducedHitStop'));
    }
    if (state.isOpen) renderModal();
  }

  function toggleMuted() {
    if (typeof UXSettings !== 'undefined' && UXSettings.get && UXSettings.set) {
      UXSettings.set('muted', !UXSettings.get('muted'));
    }
    if (state.isOpen) renderModal();
  }

  function setPatch(patch) {
    Object.assign(state, patch || {});
    if (state.isOpen) {
      renderModal();
      if (state.activeTab === 'sandbox') attachStageToLab();
    }
  }

  function clearLog() {
    state.eventLog = [];
    updateLogDOM();
  }

  function copyFrameJson() {
    const json = exportFrameJson(state.inspChar, state.inspFrameKey);
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(json).then(() => {
        state.inspCopyStatus = 'Copied JSON!';
        renderModal();
      }).catch(() => {
        state.inspCopyStatus = 'Select JSON below';
        renderModal();
      });
    } else {
      state.inspCopyStatus = 'Ready in preview';
      renderModal();
    }
    return json;
  }

  // ---- Telemetry & Log DOM Updates ----

  function updatePlaybackButtonsDOM() {
    if (typeof document === 'undefined') return;
    const btn = document.getElementById('slPauseBtn');
    if (btn) btn.textContent = state.paused ? '▶ Resume' : '⏸ Pause';
  }

  function updateLogDOM() {
    if (typeof document === 'undefined') return;
    const el = document.getElementById('slEventLog');
    if (!el) return;
    if (!state.eventLog.length) {
      el.innerHTML = '<div class="sl-log-empty">No events yet. Trigger a move or exchange.</div>';
      return;
    }
    el.innerHTML = state.eventLog.slice(0, 30).map((e) => (
      `<div class="sl-log-row"><span class="sl-log-t">+${e.t}ms</span><span class="sl-log-ev">${escHtml(e.event)}</span><span class="sl-log-d">${escHtml(e.detail)}</span></div>`
    )).join('');
  }

  function updateTelemetryDOM() {
    if (typeof document === 'undefined') return;
    const el = document.getElementById('slTelemetry');
    if (!el || state.activeTab !== 'sandbox') return;
    const snap = (typeof StandeeStage !== 'undefined' && StandeeStage.getStateSnapshot)
      ? StandeeStage.getStateSnapshot()
      : null;
    if (!snap) {
      el.textContent = 'StandeeStage unavailable';
      return;
    }
    const distPx = (snap.p1.active && snap.p2.active) ? Math.round(Math.abs(snap.p2.x - snap.p1.x)) : 0;
    const p1Lunge = Math.round(snap.p1.lungeOffsetX || 0);
    const p2Lunge = Math.round(snap.p2.lungeOffsetX || 0);
    el.innerHTML = [
      `<span>FPS <b>${snap.fps || 0}</b></span>`,
      `<span>Dist <b>${distPx}px</b></span>`,
      `<span>P1 <b>${escHtml(snap.p1.activeFrameKey || '-')}</b> (${escHtml(snap.p1.pose || 'idle')}, lunge ${p1Lunge}px)</span>`,
      `<span>P2 <b>${escHtml(snap.p2.activeFrameKey || '-')}</b> (${escHtml(snap.p2.pose || 'idle')}, lunge ${p2Lunge}px)</span>`,
      `<span>FX <b>${snap.stageParticles || 0}</b>p / <b>${snap.projectiles || 0}</b>proj / <b>${snap.afterimages || 0}</b>ai</span>`,
      `<span>${snap.useWebGL2 ? 'WebGL2' : 'Canvas2D'}</span>`,
    ].join('');
  }

  // ---- HTML Rendering ----

  function renderBoardHTML() {
    const p1Standee = isStandeeFighter(state.p1Char);
    const p2Standee = isStandeeFighter(state.p2Char);
    const buildToken = (pid, charKey, isStandee, facing) => {
      const photos = (typeof FIGHTER_PHOTOS !== 'undefined' && FIGHTER_PHOTOS) ? FIGHTER_PHOTOS : {};
      if (isStandee) {
        const spec = getStandeesMap()[charKey] || {};
        const src = (typeof withStandeeRev === 'function') ? withStandeeRev(spec.src || '') : (spec.src || '');
        const flipCls = facing === 'left' ? ' standee-flipped' : '';
        return `
          <div class="token has-standee ${pid}" data-pid="${pid}" data-char="${escHtml(charKey)}" data-facing="${facing}">
            <div class="standee-anchor">
              <div class="standee-shadow"></div>
              <div class="standee-ground-ring"></div>
              <div class="standee-sprite${flipCls}">
                <img class="standee-img" src="${escHtml(src)}" alt="${escHtml(charKey)}" draggable="false"/>
              </div>
            </div>
          </div>`;
      }
      const pSrc = photos[charKey] || '';
      return `
        <div class="token has-plaque ${pid}" data-pid="${pid}" data-char="${escHtml(charKey)}" data-facing="${facing}">
          <div class="plaque-frame"><img src="${escHtml(pSrc)}" alt="${escHtml(charKey)}" draggable="false"/></div>
        </div>`;
    };

    const p1Facing = state.p1Pos <= state.p2Pos ? 'right' : 'left';
    const p2Facing = state.p2Pos < state.p1Pos ? 'right' : 'left';
    const cells = [];
    for (let sp = 0; sp < BOARD_SIZE; sp++) {
      const hasP1 = state.p1Pos === sp;
      const hasP2 = state.p2Pos === sp;
      const shared = hasP1 && hasP2 ? ' shared-space' : '';
      const toks = (hasP1 ? buildToken('p1', state.p1Char, p1Standee, p1Facing) : '')
        + (hasP2 ? buildToken('p2', state.p2Char, p2Standee, p2Facing) : '');
      cells.push(`
        <div class="cell${shared}" data-space="${sp}">
          <div class="cell-tokens">${toks}</div>
          <div class="cell-floor-pad">${sp + 1}</div>
        </div>`);
    }

    return `
      <div class="sl-stage-scope">
        <div class="arena-board-frame sl-arena-frame">
          <div class="board sl-board">${cells.join('')}</div>
        </div>
        <div id="trigger-timeline-slot" class="sl-timeline-slot"></div>
      </div>`;
  }

  function renderFighterOptions(selected) {
    return getFighterChoices().map((f) => {
      const badge = f.tier === 'multi'
        ? `[${f.frameCount}f]`
        : (f.tier === 'single' ? '[1f]' : '[plaque]');
      const sel = f.key === selected ? ' selected' : '';
      return `<option value="${escHtml(f.key)}"${sel}>${escHtml(f.name)} ${badge}</option>`;
    }).join('');
  }

  function renderCardOptions(charKey, selected) {
    return getCardsForFighter(charKey).map((c) => {
      const sel = c.key === selected ? ' selected' : '';
      const tag = c.type === 'ultra' ? '★' : (c.type === 'special' ? '◆' : '·');
      const rng = c.range ? `R${c.range[0]}-${c.range[1]}` : 'N/A';
      return `<option value="${escHtml(c.key)}"${sel}>${tag} ${escHtml(c.name)} (${rng} P${c.pow} S${c.spd})</option>`;
    }).join('');
  }

  function renderSpaceOptions(selected) {
    const out = [];
    for (let i = 0; i < BOARD_SIZE; i++) {
      out.push(`<option value="${i}"${i === selected ? ' selected' : ''}>${i + 1}</option>`);
    }
    return out.join('');
  }

  function renderSandboxHTML() {
    const reduced = typeof UXSettings !== 'undefined' && UXSettings.get && UXSettings.get('reducedHitStop');
    const muted = typeof UXSettings !== 'undefined' && UXSettings.get && UXSettings.get('muted');
    const rng = computeRange(state.p1Pos, state.p2Pos);

    const presetButtons = QA_PRESETS.map((p) => {
      const active = state.activePresetId === p.id ? ' active' : '';
      return `<button type="button" class="sl-chip${active}" title="${escHtml(p.description)}" onclick="StandeeLab.applyPreset('${p.id}')">${escHtml(p.label)}</button>`;
    }).join('');

    const speedButtons = SPEED_OPTIONS.map((sp) => (
      `<button type="button" class="sl-seg-btn${state.speed === sp ? ' active' : ''}" onclick="StandeeLab.setSpeed(${sp})">${sp}×</button>`
    )).join('');

    return `
      <div class="sl-presets-bar">
        <span class="sl-label">QA Presets</span>
        <div class="sl-chips">${presetButtons}</div>
      </div>

      <div class="sl-stage-wrap">
        ${renderBoardHTML()}
        <div id="slTelemetry" class="sl-telemetry"></div>
      </div>

      <div class="sl-controls-grid">
        <section class="sl-panel">
          <div class="sl-panel-hdr">
            <span>Fighters &amp; Arena Spaces</span>
            <label class="sl-check"><input type="checkbox"${state.showAllRoster ? ' checked' : ''} onchange="StandeeLab.setPatch({showAllRoster:this.checked})"/> Show all roster (plaques)</label>
          </div>
          <div class="sl-row">
            <span class="sl-badge p1">P1</span>
            <select class="sl-select" aria-label="P1 Fighter" onchange="StandeeLab.setFighter('p1', this.value)">${renderFighterOptions(state.p1Char)}</select>
            <label class="sl-mini-lbl">Space <select class="sl-select sm" aria-label="P1 Space" onchange="StandeeLab.setSpace('p1', this.value)">${renderSpaceOptions(state.p1Pos)}</select></label>
            <label class="sl-check"><input type="checkbox"${state.p1Exceeded ? ' checked' : ''} onchange="StandeeLab.setPatch({p1Exceeded:this.checked})"/> Exceeded</label>
          </div>
          <div class="sl-row">
            <span class="sl-badge p2">P2</span>
            <select class="sl-select" aria-label="P2 Fighter" onchange="StandeeLab.setFighter('p2', this.value)">${renderFighterOptions(state.p2Char)}</select>
            <label class="sl-mini-lbl">Space <select class="sl-select sm" aria-label="P2 Space" onchange="StandeeLab.setSpace('p2', this.value)">${renderSpaceOptions(state.p2Pos)}</select></label>
            <label class="sl-check"><input type="checkbox"${state.p2Exceeded ? ' checked' : ''} onchange="StandeeLab.setPatch({p2Exceeded:this.checked})"/> Exceeded</label>
          </div>
          <div class="sl-row sl-space-actions">
            <span class="sl-range-pill">Range <b>${rng}</b></span>
            <button type="button" class="sl-btn" onclick="StandeeLab.swapSides()">⇄ Swap Sides</button>
            <button type="button" class="sl-btn" onclick="StandeeLab.resetStage()">↺ Reset Stage</button>
          </div>
        </section>

        <section class="sl-panel">
          <div class="sl-panel-hdr">
            <span>Choreography &amp; Outcomes</span>
            <div class="sl-seg">
              <button type="button" class="sl-seg-btn${state.triggerMode === 'exchange' ? ' active' : ''}" onclick="StandeeLab.setPatch({triggerMode:'exchange'})">Full Exchange</button>
              <button type="button" class="sl-seg-btn${state.triggerMode === 'single' ? ' active' : ''}" onclick="StandeeLab.setPatch({triggerMode:'single'})">Single Phase</button>
            </div>
          </div>
          ${state.triggerMode === 'exchange' ? `
            <div class="sl-row">
              <span class="sl-badge p1">P1</span>
              <select class="sl-select" aria-label="P1 Card" onchange="StandeeLab.setPatch({p1Card:this.value})">${renderCardOptions(state.p1Char, state.p1Card)}</select>
            </div>
            <div class="sl-row">
              <span class="sl-badge p2">P2</span>
              <select class="sl-select" aria-label="P2 Card" onchange="StandeeLab.setPatch({p2Card:this.value})">${renderCardOptions(state.p2Char, state.p2Card)}</select>
            </div>
          ` : `
            <div class="sl-row">
              <div class="sl-seg">
                <button type="button" class="sl-seg-btn${state.actor === 'p1' ? ' active' : ''}" onclick="StandeeLab.setPatch({actor:'p1'})">P1</button>
                <button type="button" class="sl-seg-btn${state.actor === 'p2' ? ' active' : ''}" onclick="StandeeLab.setPatch({actor:'p2'})">P2</button>
              </div>
              <select class="sl-select" aria-label="Single Phase" onchange="StandeeLab.setPatch({singlePhase:this.value})">
                ${SINGLE_PHASES.map((ph) => `<option value="${ph.key}"${state.singlePhase === ph.key ? ' selected' : ''}>${escHtml(ph.label)}</option>`).join('')}
              </select>
            </div>
            <div class="sl-row">
              <span class="sl-mini-lbl">Card</span>
              <select class="sl-select" aria-label="Actor Card" onchange="StandeeLab.setPatch(StandeeLab.state.actor==='p1'?{p1Card:this.value}:{p2Card:this.value})">${renderCardOptions(state.actor === 'p1' ? state.p1Char : state.p2Char, state.actor === 'p1' ? state.p1Card : state.p2Card)}</select>
            </div>
          `}
          <div class="sl-row sl-toggles">
            <label class="sl-check"><input type="checkbox"${state.hitLanded ? ' checked' : ''} onchange="StandeeLab.setPatch({hitLanded:this.checked})"/> Hit Lands</label>
            <select class="sl-select sm" aria-label="Guard Outcome" onchange="StandeeLab.setPatch({guardOutcome:this.value})">
              <option value="normal"${state.guardOutcome === 'normal' ? ' selected' : ''}>Normal Hit</option>
              <option value="guard_held"${state.guardOutcome === 'guard_held' ? ' selected' : ''}>Guard Held</option>
              <option value="stun"${state.guardOutcome === 'stun' ? ' selected' : ''}>Stun Break</option>
            </select>
            <label class="sl-check"><input type="checkbox"${state.isEX ? ' checked' : ''} onchange="StandeeLab.setPatch({isEX:this.checked})"/> EX</label>
            <label class="sl-check"><input type="checkbox"${state.criticalPaid ? ' checked' : ''} onchange="StandeeLab.setPatch({criticalPaid:this.checked})"/> Critical</label>
            <label class="sl-check"><input type="checkbox"${state.confirmedLethal ? ' checked' : ''} onchange="StandeeLab.setPatch({confirmedLethal:this.checked})"/> Lethal</label>
          </div>
        </section>

        <section class="sl-panel">
          <div class="sl-panel-hdr">
            <span>Playback, Overlays &amp; Beat Log</span>
            <button type="button" class="sl-btn sm" onclick="StandeeLab.clearLog()">Clear</button>
          </div>
          <div class="sl-row">
            <button type="button" class="sl-btn primary" onclick="StandeeLab.runAction()">▶ Play / Replay (Space)</button>
            <button type="button" class="sl-btn" id="slPauseBtn" onclick="StandeeLab.togglePaused()">${state.paused ? '▶ Resume' : '⏸ Pause'}</button>
            <button type="button" class="sl-btn sm" onclick="StandeeLab.stepFrame(16.7)">+16.7ms</button>
            <button type="button" class="sl-btn sm" onclick="StandeeLab.stepFrame(33.3)">+33.3ms</button>
            <label class="sl-check"><input type="checkbox"${state.autoLoop ? ' checked' : ''} onchange="StandeeLab.setPatch({autoLoop:this.checked})"/> Loop</label>
          </div>
          <div class="sl-row">
            <span class="sl-mini-lbl">Speed</span>
            <div class="sl-seg">${speedButtons}</div>
          </div>
          <div class="sl-row sl-toggles">
            <button type="button" class="sl-chip${state.overlays.sockets ? ' active' : ''}" onclick="StandeeLab.toggleOverlay('sockets')">Sockets</button>
            <button type="button" class="sl-chip${state.overlays.guides ? ' active' : ''}" onclick="StandeeLab.toggleOverlay('guides')">Guides</button>
            <button type="button" class="sl-chip${state.overlays.mesh ? ' active' : ''}" onclick="StandeeLab.toggleOverlay('mesh')">Mesh</button>
            <button type="button" class="sl-chip${reduced ? ' active' : ''}" onclick="StandeeLab.toggleReducedHitStop()">Reduced FX</button>
            <button type="button" class="sl-chip${muted ? ' active' : ''}" onclick="StandeeLab.toggleMuted()">Mute</button>
          </div>
          <div id="slEventLog" class="sl-event-log"></div>
        </section>
      </div>
    `;
  }

  function renderInspectorHTML() {
    const standeeKeys = Object.keys(getStandeesMap());
    if (!standeeKeys.includes(state.inspChar)) state.inspChar = standeeKeys[0] || 'ryu';
    const frames = getFrameList(state.inspChar);
    const frameMeta = frames.find((f) => f.key === state.inspFrameKey) || frames[0];
    if (frameMeta && frameMeta.key !== state.inspFrameKey) state.inspFrameKey = frameMeta.key;
    const draft = frameMeta ? getFrameDraft(state.inspChar, frameMeta.key) : null;
    const cal = draft ? draft.calibration : {};
    const socks = draft ? draft.uvSockets : {};
    const sockNames = Object.keys(socks);
    const aspect = frameMeta ? (frameMeta.width / Math.max(1, frameMeta.height)) : 0.75;
    const imgSrc = frameMeta
      ? ((typeof withStandeeRev === 'function') ? withStandeeRev(frameMeta.src) : frameMeta.src)
      : '';

    const frameStrip = frames.map((f) => {
      const active = f.key === state.inspFrameKey ? ' active' : '';
      return `
        <button type="button" class="sl-frame-card${active}" onclick="StandeeLab.setPatch({inspFrameKey:'${escHtml(f.key)}', inspCopyStatus:''})">
          <div class="sl-frame-name">${escHtml(f.key)}${f.isBreakout ? ' <span class="sl-breakout-tag">Breakout</span>' : ''}</div>
          <div class="sl-frame-meta">${f.width}×${f.height} · h×${f.heightScale}</div>
        </button>`;
    }).join('');

    const socketHandles = state.inspShowSockets ? sockNames.map((name) => {
      const s = socks[name];
      const leftPct = (state.inspMirrored ? (1 - s.normX) : s.normX) * 100;
      const topPct = (1 - s.h) * 100;
      const color = SOCKET_COLORS[name] || '#4de6d1';
      return `
        <div class="sl-sock-handle" data-sl-socket="${escHtml(name)}" style="left:${leftPct.toFixed(2)}%;top:${topPct.toFixed(2)}%;--sock-color:${color};" title="Drag ${escHtml(name)} (${s.normX}, ${s.h})">
          <span class="sl-sock-dot"></span>
          <span class="sl-sock-lbl">${escHtml(name)}</span>
        </div>`;
    }).join('') : '';

    const guideLines = state.inspShowGuides ? (() => {
      const ax = (state.inspMirrored ? (1 - (cal.anchorXRatio != null ? cal.anchorXRatio : 0.5)) : (cal.anchorXRatio != null ? cal.anchorXRatio : 0.5)) * 100;
      const fb = (cal.footBottomRatio != null ? cal.footBottomRatio : 0.98) * 100;
      const ht = (cal.headTopRatio != null ? cal.headTopRatio : 0.02) * 100;
      return `
        <div class="sl-guide-v" data-sl-guide="anchorXRatio" style="left:${ax.toFixed(2)}%;" title="Drag anchorXRatio"><span>anchorX</span></div>
        <div class="sl-guide-h foot" data-sl-guide="footBottomRatio" style="top:${fb.toFixed(2)}%;" title="Drag footBottomRatio"><span>footBottom</span></div>
        <div class="sl-guide-h head" data-sl-guide="headTopRatio" style="top:${ht.toFixed(2)}%;" title="Drag headTopRatio"><span>headTop</span></div>
      `;
    })() : '';

    const socketInputs = sockNames.map((name) => {
      const s = socks[name];
      const color = SOCKET_COLORS[name] || '#4de6d1';
      return `
        <div class="sl-num-row">
          <span class="sl-sock-swatch" style="background:${color};"></span>
          <span class="sl-num-name">${escHtml(name)}</span>
          <label>x <input type="number" step="0.01" min="0" max="1" value="${s.normX}" onchange="StandeeLab.onInspectorSocketInput('${escHtml(name)}', 'normX', this.value)"/></label>
          <label>h <input type="number" step="0.01" min="0" max="1" value="${s.h}" onchange="StandeeLab.onInspectorSocketInput('${escHtml(name)}', 'h', this.value)"/></label>
        </div>`;
    }).join('');

    return `
      <div class="sl-insp-toolbar">
        <label class="sl-mini-lbl">Standee
          <select class="sl-select" aria-label="Inspector Standee" onchange="StandeeLab.setInspectorChar(this.value)">
            ${standeeKeys.map((k) => {
              const c = getCharactersMap()[k];
              const fc = getFighterFrameCount(k);
              return `<option value="${escHtml(k)}"${k === state.inspChar ? ' selected' : ''}>${escHtml(c ? c.name : k)} (${fc}f)</option>`;
            }).join('')}
          </select>
        </label>
        <div class="sl-seg">
          ${ZOOM_OPTIONS.map((z) => `<button type="button" class="sl-seg-btn${state.inspZoom === z ? ' active' : ''}" onclick="StandeeLab.setPatch({inspZoom:${z}})">${Math.round(z * 100)}%</button>`).join('')}
        </div>
        <div class="sl-seg">
          ${MATTE_OPTIONS.map((m) => `<button type="button" class="sl-seg-btn${state.inspMatte === m.key ? ' active' : ''}" onclick="StandeeLab.setPatch({inspMatte:'${m.key}'})">${m.label}</button>`).join('')}
        </div>
        <button type="button" class="sl-chip${state.inspMirrored ? ' active' : ''}" onclick="StandeeLab.setPatch({inspMirrored:!StandeeLab.state.inspMirrored})">Mirror</button>
        <button type="button" class="sl-chip${state.inspShowSockets ? ' active' : ''}" onclick="StandeeLab.setPatch({inspShowSockets:!StandeeLab.state.inspShowSockets})">Sockets</button>
        <button type="button" class="sl-chip${state.inspShowGuides ? ' active' : ''}" onclick="StandeeLab.setPatch({inspShowGuides:!StandeeLab.state.inspShowGuides})">Guides</button>
      </div>

      <div class="sl-insp-body">
        <aside class="sl-frame-strip">${frameStrip}</aside>

        <div class="sl-insp-viewport sl-matte-${state.inspMatte}">
          <div class="sl-insp-canvas" id="slInspCanvas" style="aspect-ratio:${aspect.toFixed(4)}; transform:scale(${state.inspZoom});">
            <img class="sl-insp-img${state.inspMirrored ? ' is-mirrored' : ''}" src="${escHtml(imgSrc)}" alt="${escHtml(state.inspChar)} ${escHtml(state.inspFrameKey)}" draggable="false"/>
            ${guideLines}
            ${socketHandles}
          </div>
        </div>

        <aside class="sl-insp-props">
          <div class="sl-panel-hdr">
            <span>Calibration</span>
            <button type="button" class="sl-btn sm" onclick="StandeeLab.resetFrameDraft()">Reset Frame</button>
          </div>
          <div class="sl-num-row"><span class="sl-num-name">anchorXRatio</span><input type="number" step="0.005" min="0" max="1" value="${cal.anchorXRatio != null ? cal.anchorXRatio : 0.5}" onchange="StandeeLab.onInspectorCalInput('anchorXRatio', this.value)"/></div>
          <div class="sl-num-row"><span class="sl-num-name">footBottomRatio</span><input type="number" step="0.005" min="0" max="1" value="${cal.footBottomRatio != null ? cal.footBottomRatio : 0.98}" onchange="StandeeLab.onInspectorCalInput('footBottomRatio', this.value)"/></div>
          <div class="sl-num-row"><span class="sl-num-name">headTopRatio</span><input type="number" step="0.005" min="0" max="1" value="${cal.headTopRatio != null ? cal.headTopRatio : 0.02}" onchange="StandeeLab.onInspectorCalInput('headTopRatio', this.value)"/></div>
          <div class="sl-num-row"><span class="sl-num-name">muzzleRel</span><label>dx <input type="number" step="0.01" min="-0.5" max="0.8" value="${cal.muzzleRel ? cal.muzzleRel.dx : 0.2}" onchange="StandeeLab.onInspectorCalInput('muzzleDx', this.value)"/></label><label>h <input type="number" step="0.01" min="0" max="1" value="${cal.muzzleRel ? cal.muzzleRel.h : 0.56}" onchange="StandeeLab.onInspectorCalInput('muzzleH', this.value)"/></label></div>
          <div class="sl-num-row"><span class="sl-num-name">impactRel</span><label>dx <input type="number" step="0.01" min="-0.5" max="0.8" value="${cal.impactRel ? cal.impactRel.dx : 0.02}" onchange="StandeeLab.onInspectorCalInput('impactDx', this.value)"/></label><label>h <input type="number" step="0.01" min="0" max="1" value="${cal.impactRel ? cal.impactRel.h : 0.54}" onchange="StandeeLab.onInspectorCalInput('impactH', this.value)"/></label></div>

          <div class="sl-panel-hdr" style="margin-top:8px;"><span>Standee Sockets (uvSockets)</span></div>
          <div class="sl-sock-list">${socketInputs || '<div class="sl-log-empty">No uvSockets defined for this frame.</div>'}</div>

          <div class="sl-panel-hdr" style="margin-top:8px;">
            <span>FIGHTER_STANDEES JSON</span>
            <button type="button" class="sl-btn primary sm" onclick="StandeeLab.copyFrameJson()">${escHtml(state.inspCopyStatus || 'Copy JSON')}</button>
          </div>
          <textarea class="sl-json-out" readonly>${escHtml(exportFrameJson(state.inspChar, state.inspFrameKey))}</textarea>
        </aside>
      </div>
    `;
  }

  function setInspectorChar(charKey) {
    state.inspChar = charKey;
    const frames = getFrameList(charKey);
    state.inspFrameKey = frames[0] ? frames[0].key : 'idle';
    state.inspCopyStatus = '';
    renderModal();
  }

  function onInspectorSocketInput(socketName, axis, value) {
    const draft = getFrameDraft(state.inspChar, state.inspFrameKey);
    if (!draft || !draft.uvSockets[socketName]) return;
    const s = draft.uvSockets[socketName];
    updateDraftSocket(state.inspChar, state.inspFrameKey, socketName, axis === 'normX' ? value : s.normX, axis === 'h' ? value : s.h);
    renderModal();
  }

  function onInspectorCalInput(field, value) {
    updateDraftCalibration(state.inspChar, state.inspFrameKey, field, value);
    renderModal();
  }

  function bindInspectorDragging() {
    if (inspectorDragCleanup) {
      inspectorDragCleanup();
      inspectorDragCleanup = null;
    }
    if (typeof document === 'undefined') return;
    const canvas = document.getElementById('slInspCanvas');
    if (!canvas) return;

    let dragTarget = null; // { kind: 'socket'|'guide', name }

    const onDown = (ev) => {
      const sockEl = ev.target && ev.target.closest ? ev.target.closest('[data-sl-socket]') : null;
      const guideEl = ev.target && ev.target.closest ? ev.target.closest('[data-sl-guide]') : null;
      if (sockEl) {
        dragTarget = { kind: 'socket', name: sockEl.getAttribute('data-sl-socket') };
        ev.preventDefault();
      } else if (guideEl) {
        dragTarget = { kind: 'guide', name: guideEl.getAttribute('data-sl-guide') };
        ev.preventDefault();
      }
    };

    const onMove = (ev) => {
      if (!dragTarget) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const rx = clamp01((ev.clientX - rect.left) / rect.width);
      const ry = clamp01((ev.clientY - rect.top) / rect.height);
      const normX = state.inspMirrored ? (1 - rx) : rx;
      if (dragTarget.kind === 'socket') {
        const h = 1 - ry;
        updateDraftSocket(state.inspChar, state.inspFrameKey, dragTarget.name, normX, h);
        const handle = canvas.querySelector(`[data-sl-socket="${dragTarget.name}"]`);
        if (handle) {
          handle.style.left = `${(rx * 100).toFixed(2)}%`;
          handle.style.top = `${(ry * 100).toFixed(2)}%`;
        }
      } else if (dragTarget.kind === 'guide') {
        if (dragTarget.name === 'anchorXRatio') {
          updateDraftCalibration(state.inspChar, state.inspFrameKey, 'anchorXRatio', normX);
          const g = canvas.querySelector('[data-sl-guide="anchorXRatio"]');
          if (g) g.style.left = `${(rx * 100).toFixed(2)}%`;
        } else {
          updateDraftCalibration(state.inspChar, state.inspFrameKey, dragTarget.name, ry);
          const g = canvas.querySelector(`[data-sl-guide="${dragTarget.name}"]`);
          if (g) g.style.top = `${(ry * 100).toFixed(2)}%`;
        }
      }
    };

    const onUp = () => {
      if (!dragTarget) return;
      dragTarget = null;
      renderModal();
    };

    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    inspectorDragCleanup = () => {
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }

  function buildHTML() {
    return `
      <div class="sl-modal" role="dialog" aria-modal="true" aria-labelledby="slModalTitle">
        <header class="sl-header">
          <div class="sl-title-group">
            <h2 class="sl-title" id="slModalTitle">Standee Lab</h2>
            <span class="sl-subtitle">Live StandeeStage choreography sandbox &amp; Action Frame / Socket calibrator</span>
          </div>
          <div class="sl-seg">
            <button type="button" class="sl-seg-btn${state.activeTab === 'sandbox' ? ' active' : ''}" onclick="StandeeLab.setActiveTab('sandbox')">Choreography Sandbox</button>
            <button type="button" class="sl-seg-btn${state.activeTab === 'inspector' ? ' active' : ''}" onclick="StandeeLab.setActiveTab('inspector')">Frame &amp; Socket Inspector</button>
          </div>
          <button type="button" class="sl-close-btn" onclick="closeStandeeLab()" aria-label="Close Standee Lab">✕ Close</button>
        </header>
        <div class="sl-body">
          ${state.activeTab === 'inspector' ? renderInspectorHTML() : renderSandboxHTML()}
        </div>
      </div>`;
  }

  function renderModal() {
    if (typeof document === 'undefined') return;
    const overlay = document.getElementById('standeeLabOverlay');
    if (!overlay) return;
    if (!state.isOpen) {
      if (inspectorDragCleanup) { inspectorDragCleanup(); inspectorDragCleanup = null; }
      overlay.style.display = 'none';
      overlay.setAttribute('aria-hidden', 'true');
      overlay.innerHTML = '';
      return;
    }
    overlay.style.display = 'flex';
    overlay.setAttribute('aria-hidden', 'false');
    overlay.innerHTML = buildHTML();
    if (state.activeTab === 'sandbox') {
      updateLogDOM();
      updateTelemetryDOM();
    } else {
      bindInspectorDragging();
    }
  }

  function onKeyDown(ev) {
    if (!state.isOpen) return;
    const tag = ev.target && ev.target.tagName ? ev.target.tagName.toLowerCase() : '';
    const inInput = tag === 'input' || tag === 'select' || tag === 'textarea';
    if (ev.key === 'Escape') {
      close();
      return;
    }
    if (inInput || state.activeTab !== 'sandbox') return;
    if (ev.code === 'Space') {
      ev.preventDefault();
      runAction();
    } else if (ev.key === '.') {
      ev.preventDefault();
      stepFrame(16.7);
    }
  }

  function open(opts) {
    if (opts && opts.tab) state.activeTab = opts.tab === 'inspector' ? 'inspector' : 'sandbox';
    state.isOpen = true;
    logStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    renderModal();
    subscribeEvents();
    if (state.activeTab === 'sandbox') {
      attachStageToLab();
    }
    if (typeof document !== 'undefined' && !keyListenerBound) {
      document.addEventListener('keydown', onKeyDown);
      keyListenerBound = true;
    }
    if (!telemetryTimer && typeof setInterval === 'function') {
      telemetryTimer = setInterval(updateTelemetryDOM, 100);
    }
  }

  function close() {
    if (!state.isOpen) return;
    state.isOpen = false;
    unsubscribeEvents();
    if (telemetryTimer) {
      clearInterval(telemetryTimer);
      telemetryTimer = null;
    }
    detachStageFromLab();
    renderModal();
    if (typeof StandeeStage !== 'undefined' && StandeeStage.syncAfterRender) {
      StandeeStage.syncAfterRender();
    }
  }

  return {
    state,
    QA_PRESETS,
    open,
    close,
    isOpen: () => state.isOpen,
    setActiveTab,
    setFighter,
    setSpace,
    swapSides,
    setPatch,
    applyPreset,
    runAction,
    resetStage,
    setPaused,
    togglePaused,
    setSpeed,
    stepFrame,
    toggleOverlay,
    toggleReducedHitStop,
    toggleMuted,
    clearLog,
    getFighterChoices,
    getCardsForFighter,
    buildSyntheticStrikeInfo,
    getFrameList,
    getFrameDraft,
    updateDraftSocket,
    updateDraftCalibration,
    resetFrameDraft,
    exportFrameJson,
    copyFrameJson,
    setInspectorChar,
    onInspectorSocketInput,
    onInspectorCalInput,
  };
})();

if (typeof window !== 'undefined') window.StandeeLab = StandeeLab;
if (typeof globalThis !== 'undefined') globalThis.StandeeLab = StandeeLab;

function openStandeeLab(opts) {
  return StandeeLab.open(opts);
}

function closeStandeeLab() {
  return StandeeLab.close();
}
