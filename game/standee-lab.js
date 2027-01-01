// ============================================================
// STANDEE LAB — Standee-Only Choreography Sandbox backed by
// Isolated Headless Rules Oracle (Engine.runStrikeAuto),
// Full 4-Category Animation Triggers, Move Catalog,
// Auto-Showcase & Action Frame / Socket Inspector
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
  const CUSTOM_CHOREO_FIGHTERS = new Set([
    'ryu',
    'ken',
    'cammy',
    'zangief',
    'axbattler',
    'tyris',
    'gilius',
    'deathadder',
  ]);
  const ROSTER_FILTERS = [
    { key: 'all', label: 'All Standees' },
    { key: 'multi', label: 'Multi-Frame' },
    { key: 'custom', label: 'Custom Choreo' },
    { key: 'generic', label: 'Generic Rig' },
  ];
  const OUTCOME_OVERRIDES = [
    { key: 'auto', label: 'Auto (Rules)' },
    { key: 'force_hit', label: 'Force Hit' },
    { key: 'force_whiff', label: 'Force Whiff' },
    { key: 'guard_held', label: 'Guard Held' },
    { key: 'stun', label: 'Force Stun' },
    { key: 'lethal', label: 'Force Lethal' },
  ];
  const CONTINUOUS_BOOST_OPTIONS = [
    { key: 'tyris_flame_ward', label: 'Flame Ward' },
    { key: 'tyris_magic_potion', label: 'Magic Potion' },
    { key: 'tyris_amazon_saber', label: 'Amazon Saber' },
    { key: 'generic_boost_aura', label: 'Generic Aura' },
  ];
  const TRACKED_EVENTS = [
    'OnStrikeReveal',
    'OnStrikeCast',
    'OnStrikeContact',
    'OnStrikeHit',
    'OnGuardBreak',
    'OnExceedActivated',
    'OnLethalDetected',
    'OnNeutralAction',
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
        outcomeOverride: 'auto',
        isEX: false,
        criticalPaid: false,
        p1Exceeded: false,
        p2Exceeded: false,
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
        outcomeOverride: 'auto',
        isEX: false,
        criticalPaid: false,
        p1Exceeded: false,
        p2Exceeded: false,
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
        outcomeOverride: 'auto',
        isEX: false,
        criticalPaid: false,
        p1Exceeded: false,
        p2Exceeded: false,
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
        outcomeOverride: 'lethal',
        isEX: false,
        criticalPaid: true,
        p1Exceeded: true,
        p2Exceeded: false,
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
        outcomeOverride: 'guard_held',
        isEX: false,
        criticalPaid: false,
        p1Exceeded: false,
        p2Exceeded: false,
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
        outcomeOverride: 'auto',
        isEX: false,
        criticalPaid: true,
        p1Exceeded: true,
        p2Exceeded: true,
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
    { key: 'boost', label: 'Boost Cast' },
    { key: 'prepare', label: 'Neutral: Prepare' },
    { key: 'change_cards', label: 'Neutral: Change Cards' },
    { key: 'reshuffle', label: 'Neutral: Reshuffle' },
    { key: 'move_advance', label: 'Move: Advance 2' },
    { key: 'move_retreat', label: 'Move: Retreat 3' },
    { key: 'move_crossup', label: 'Move: Cross-Up' },
    { key: 'move_push', label: 'Move: Push 2' },
    { key: 'move_pull', label: 'Move: Pull 2' },
    { key: 'cue_hover', label: 'Cue: Card Hover Glint' },
    { key: 'cue_critical', label: 'Cue: Critical Ring' },
    { key: 'cue_ex', label: 'Cue: EX Ghost' },
    { key: 'cue_force', label: 'Cue: Force Pitch' },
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
    rosterFilter: 'all', // 'all' | 'multi' | 'custom' | 'generic'
    p1Char: 'ryu',
    p2Char: 'ken',
    p1Pos: 2,
    p2Pos: 5,
    triggerMode: 'exchange', // 'single' | 'exchange'
    actor: 'p1',
    singlePhase: 'hit_attack',
    p1Card: 'sweep',
    p2Card: 'block',
    outcomeOverride: 'auto', // 'auto' | 'force_hit' | 'force_whiff' | 'guard_held' | 'stun' | 'lethal'
    isEX: false,
    criticalPaid: false,
    p1Exceeded: false,
    p2Exceeded: false,
    p1Boosts: [], // array of CONTINUOUS_BOOST_OPTIONS keys
    p2Boosts: [],
    activePresetId: null,
    activeCatalogId: null,
    catalogOpen: true,
    // Showcase
    showcaseRunning: false,
    showcaseScope: 'full', // 'full' | 'strikes'
    lockSpacing: false,
    showcaseQueue: [],
    showcaseIndex: -1,
    showcaseLabel: '',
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
    inspMatte: 'stage',
    inspMirrored: false,
    inspShowSockets: true,
    inspShowGuides: true,
    inspDrafts: {},
    inspCopyStatus: '',
  };

  let eventUnsubs = [];
  let telemetryTimer = null;
  let loopTimer = null;
  let showcaseTimer = null;
  let hoverClearTimer = null;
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

  function getNormalsList(charKey) {
    const c = charKey ? getCharactersMap()[charKey] : null;
    if (c && Array.isArray(c.normals) && c.normals.length > 0) return c.normals;
    return (typeof NORMALS !== 'undefined' && Array.isArray(NORMALS)) ? NORMALS : [];
  }

  function isStandeeFighter(key) {
    return !!getStandeesMap()[key];
  }

  function hasCustomChoreo(key) {
    return CUSTOM_CHOREO_FIGHTERS.has(key);
  }

  function getFighterFrameCount(key) {
    const spec = getStandeesMap()[key];
    if (!spec) return 0;
    if (spec.frames && typeof spec.frames === 'object') {
      return Math.max(1, Object.keys(spec.frames).length);
    }
    return 1;
  }

  function getFighterTierInfo(key) {
    const frameCount = getFighterFrameCount(key);
    const custom = hasCustomChoreo(key);
    const tier = frameCount > 1 ? 'multi' : (custom ? 'custom' : 'generic');
    const tierLabel = frameCount > 1 ? 'Multi-Frame' : (custom ? 'Custom Rig' : 'Generic Rig');
    return { frameCount, hasCustomChoreo: custom, tier, tierLabel };
  }

  function getFighterChoices(filter) {
    const standees = getStandeesMap();
    const chars = getCharactersMap();
    const activeFilter = filter || state.rosterFilter || 'all';
    const keys = Object.keys(standees);

    let out = keys.map((key) => {
      const c = chars[key];
      const info = getFighterTierInfo(key);
      return {
        key,
        name: (c && c.name) ? c.name : key,
        hasStandee: true,
        frameCount: info.frameCount,
        hasCustomChoreo: info.hasCustomChoreo,
        tier: info.tier,
        tierLabel: info.tierLabel,
      };
    });

    if (activeFilter === 'multi') {
      out = out.filter((f) => f.frameCount > 1);
    } else if (activeFilter === 'custom') {
      out = out.filter((f) => f.hasCustomChoreo);
    } else if (activeFilter === 'generic') {
      out = out.filter((f) => !f.hasCustomChoreo);
    }

    out.sort((a, b) => {
      const rank = (f) => (f.frameCount > 1 ? 0 : (f.hasCustomChoreo ? 1 : 2));
      const rd = rank(a) - rank(b);
      if (rd !== 0) return rd;
      return a.name.localeCompare(b.name);
    });
    return out;
  }

  function getRosterCounts() {
    const all = getFighterChoices('all');
    return {
      all: all.length,
      multi: all.filter((f) => f.frameCount > 1).length,
      custom: all.filter((f) => f.hasCustomChoreo).length,
      generic: all.filter((f) => !f.hasCustomChoreo).length,
    };
  }

  function getRawCardsForFighter(charKey) {
    const out = [];
    const seen = new Set();
    const pushCard = (card) => {
      if (!card || !card.key || seen.has(card.key)) return;
      seen.add(card.key);
      out.push(card);
    };
    const c = getCharactersMap()[charKey];
    if (c && Array.isArray(c.specials)) {
      for (const s of c.specials) {
        if (s && (s.type === 'ultra' || s.isAstral || s.isFatality)) pushCard(s);
      }
      for (const s of c.specials) {
        if (s && !(s.type === 'ultra' || s.isAstral || s.isFatality)) pushCard(s);
      }
    }
    for (const n of getNormalsList(charKey)) {
      pushCard(n);
    }
    return out;
  }

  function getCardsForFighter(charKey) {
    return getRawCardsForFighter(charKey).map((card) => ({
      key: card.key,
      name: card.name || card.key,
      type: card.type || 'normal',
      range: Array.isArray(card.range) ? card.range : null,
      pow: card.pow != null ? card.pow : 0,
      spd: card.spd != null ? card.spd : 0,
      arm: card.arm != null ? card.arm : 0,
      grd: card.grd != null ? card.grd : 0,
      hasBoost: !!(card.boost && (card.boost.resolve || card.boostText)),
      boostName: card.boostName || (card.name ? `${card.name} Boost` : 'Boost'),
      isAstral: !!card.isAstral,
      isFatality: !!card.isFatality,
      alwaysMiss: !!card.alwaysMiss,
    }));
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
      hasBoost: false,
      boostName: 'Boost',
      isAstral: false,
      isFatality: false,
      alwaysMiss: false,
    };
  }

  function findRawCard(charKey, cardKey) {
    const raw = getRawCardsForFighter(charKey);
    return raw.find((c) => c.key === cardKey) || raw[0] || null;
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

  function computeAutoRangePos(p1Pos, card) {
    if (!card || !Array.isArray(card.range) || card.range.length < 2) {
      return clampSpace(p1Pos < BOARD_SIZE - 2 ? p1Pos + 1 : p1Pos - 1);
    }
    const minR = Math.max(1, Number(card.range[0]) || 1);
    const maxR = Math.max(minR, Number(card.range[1]) || minR);
    const desired = Math.min(maxR, Math.max(minR, minR === 1 && maxR >= 2 ? 2 : minR));
    if (p1Pos + desired < BOARD_SIZE) return p1Pos + desired;
    if (p1Pos - desired >= 0) return p1Pos - desired;
    return clampSpace(p1Pos + 1 < BOARD_SIZE ? p1Pos + 1 : p1Pos - 1);
  }

  function buildBoostsInPlay(boostKeys) {
    if (!Array.isArray(boostKeys) || boostKeys.length === 0) return [];
    return boostKeys.map((k, idx) => {
      const opt = CONTINUOUS_BOOST_OPTIONS.find((b) => b.key === k);
      return {
        uid: `lab_boost_${k}_${idx}`,
        name: opt ? opt.label : k,
        boostName: opt ? opt.label : k,
        card: { key: k, name: opt ? opt.label : k },
      };
    });
  }

  function getSyntheticPlayers() {
    return {
      p1: {
        id: 'p1',
        charKey: state.p1Char,
        pos: state.p1Pos,
        exceeded: !!state.p1Exceeded,
        life: 30,
        boostsInPlay: buildBoostsInPlay(state.p1Boosts),
      },
      p2: {
        id: 'p2',
        charKey: state.p2Char,
        pos: state.p2Pos,
        exceeded: !!state.p2Exceeded,
        life: 30,
        boostsInPlay: buildBoostsInPlay(state.p2Boosts),
      },
    };
  }

  function cloneCardForEngine(card, uid) {
    if (!card) return null;
    if (typeof cloneCard === 'function') {
      const c = cloneCard(card);
      c.uid = uid;
      return c;
    }
    const c = { ...card, uid };
    if (Array.isArray(card.range)) c.range = [...card.range];
    return c;
  }

  function labAutoResolver(prompt, outcomeOverride) {
    if (!prompt || typeof prompt !== 'object') return {};
    switch (prompt.type) {
      case 'block_force':
        return { count: outcomeOverride === 'guard_held' ? 3 : 0 };
      case 'self_move':
        return { steps: prompt.max != null ? prompt.max : (prompt.steps || 1), dir: prompt.dir || 'forward' };
      case 'optional_retreat':
        return { steps: prompt.max != null ? prompt.max : 1 };
      case 'grasp_move':
        return { dir: 'push', steps: prompt.max != null ? prompt.max : 2 };
      case 'named_choice_effect':
        return prompt.options && prompt.options[0] ? { key: prompt.options[0].key || prompt.options[0] } : {};
      case 'wind_enhanced_choice':
      case 'scorpion_exceed_pull_choice':
      case 'sustain_choice':
        return { accept: true, choice: true };
      case 'sustain_choice_paid':
      case 'optional_force_spend_pow':
      case 'optional_gauge_spend':
      case 'optional_kunai_spend':
      case 'gauge_spend_scaling':
      case 'hadoken_recycle':
      case 'ice_ball_cleanup_boost_choice':
        return { accept: false, count: 0 };
      case 'nested_attack_select':
        return null;
      case 'place_whirlwind':
      case 'altair_consume_whirlwind':
        return { space: clampSpace(state.p2Pos) };
      case 'zone_card_pick':
        return prompt.cards && prompt.cards[0] ? { uid: prompt.cards[0].uid } : null;
      default:
        return {};
    }
  }

  function applyOutcomeOverride(strikeInfo, cfg) {
    const ov = cfg.outcomeOverride || 'auto';
    if (!strikeInfo || !Array.isArray(strikeInfo.timeline) || ov === 'auto') {
      return strikeInfo;
    }
    const tl = strikeInfo.timeline.map((s) => ({ ...s }));
    const firstId = strikeInfo.firstId || 'p1';
    const secondId = strikeInfo.secondId || (firstId === 'p1' ? 'p2' : 'p1');
    const firstSide = strikeInfo.sides && strikeInfo.sides[firstId] ? strikeInfo.sides[firstId] : { cardKey: cfg.p1Card, cardName: cfg.p1Card, cardType: 'normal' };
    const firstCard = findCardMeta(firstId === 'p1' ? cfg.p1Char : cfg.p2Char, firstSide.cardKey);

    if (ov === 'force_whiff') {
      const out = [];
      let whiffedFirst = false;
      for (const s of tl) {
        if (s.actor === firstId && s.phase === 'range') {
          out.push({ ...s, hitLanded: false });
          whiffedFirst = true;
          continue;
        }
        if (whiffedFirst && s.actor === firstId && (s.phase === 'hit' || s.phase === 'after')) continue;
        if (whiffedFirst && s.phase === 'stunned' && s.actor === secondId) continue;
        out.push(s);
      }
      return { ...strikeInfo, timeline: out };
    }

    if (ov === 'force_hit') {
      const hasFirstHit = tl.some((s) => s.actor === firstId && s.phase === 'hit');
      if (hasFirstHit) return { ...strikeInfo, timeline: tl };
      const out = [];
      let inserted = false;
      for (const s of tl) {
        if (s.actor === firstId && s.phase === 'range') {
          out.push({ ...s, hitLanded: true });
          out.push({
            phase: 'hit',
            actor: firstId,
            defenderId: secondId,
            damageDealt: Math.max(1, firstCard.pow + (cfg.isEX ? 1 : 0) + (cfg.criticalPaid ? 2 : 0)),
            effectivePower: Math.max(1, firstCard.pow + (cfg.isEX ? 1 : 0) + (cfg.criticalPaid ? 2 : 0)),
            effectiveArmor: 0,
            effectiveGuard: 0,
            guardBroken: false,
            stunned: false,
            confirmedLethal: false,
            cardKey: firstCard.key,
            cardName: firstCard.name,
            cardType: firstCard.type,
            isEX: !!cfg.isEX,
            criticalPaid: !!cfg.criticalPaid,
            p1Pos: s.p1Pos,
            p2Pos: s.p2Pos,
          });
          inserted = true;
          continue;
        }
        out.push(s);
      }
      if (!inserted) return { ...strikeInfo, timeline: tl };
      return { ...strikeInfo, timeline: out };
    }

    if (ov === 'guard_held') {
      const ensured = applyOutcomeOverride(strikeInfo, { ...cfg, outcomeOverride: 'force_hit' });
      const out = [];
      let patched = false;
      for (const s of ensured.timeline) {
        if (s.phase === 'stunned' && s.actor === secondId) continue;
        if (!patched && s.phase === 'hit' && s.actor === firstId) {
          out.push({
            ...s,
            damageDealt: Math.min(s.damageDealt || 1, 1),
            effectiveGuard: Math.max(9, (s.effectivePower || 4) + 4),
            guardBroken: false,
            stunned: false,
          });
          patched = true;
          continue;
        }
        out.push(s);
      }
      return { ...ensured, timeline: out };
    }

    if (ov === 'stun') {
      const ensured = applyOutcomeOverride(strikeInfo, { ...cfg, outcomeOverride: 'force_hit' });
      const out = [];
      let patched = false;
      let hasStunStep = false;
      for (const s of ensured.timeline) {
        if (s.phase === 'stunned' && s.actor === secondId) hasStunStep = true;
        if (!patched && s.phase === 'hit' && s.actor === firstId) {
          out.push({
            ...s,
            damageDealt: Math.max(4, s.damageDealt || 4),
            guardBroken: true,
            stunned: true,
          });
          patched = true;
          continue;
        }
        if (patched && s.actor === secondId && (s.phase === 'before' || s.phase === 'range' || s.phase === 'hit' || s.phase === 'after')) {
          continue;
        }
        out.push(s);
      }
      if (!hasStunStep) {
        const hitStep = out.find((s) => s.phase === 'hit' && s.actor === firstId) || out[0];
        const secSide = strikeInfo.sides && strikeInfo.sides[secondId] ? strikeInfo.sides[secondId] : { cardKey: cfg.p2Card, cardName: cfg.p2Card, cardType: 'normal' };
        const cleanIdx = out.findIndex((s) => s.phase === 'cleanup');
        const stunStep = {
          phase: 'stunned',
          actor: secondId,
          defenderId: firstId,
          damageDealt: hitStep ? hitStep.damageDealt : 4,
          effectiveGuard: 0,
          stunned: true,
          guardBroken: true,
          cardKey: secSide.cardKey,
          cardName: secSide.cardName,
          cardType: secSide.cardType || 'normal',
          p1Pos: hitStep ? hitStep.p1Pos : cfg.p1Pos,
          p2Pos: hitStep ? hitStep.p2Pos : cfg.p2Pos,
        };
        if (cleanIdx >= 0) out.splice(cleanIdx, 0, stunStep);
        else out.push(stunStep);
      }
      return { ...ensured, timeline: out };
    }

    if (ov === 'lethal') {
      const ensured = applyOutcomeOverride(strikeInfo, { ...cfg, outcomeOverride: 'force_hit' });
      let patched = false;
      const out = ensured.timeline.map((s) => {
        if (!patched && s.phase === 'hit' && s.actor === firstId) {
          patched = true;
          return { ...s, confirmedLethal: true, damageDealt: Math.max(6, s.damageDealt || 6) };
        }
        return s;
      });
      return { ...ensured, timeline: out };
    }

    return strikeInfo;
  }

  function resolveStrikeViaEngine(opts = {}) {
    const cfg = {
      p1Char: opts.p1Char || state.p1Char,
      p2Char: opts.p2Char || state.p2Char,
      p1Pos: opts.p1Pos != null ? clampSpace(opts.p1Pos) : state.p1Pos,
      p2Pos: opts.p2Pos != null ? clampSpace(opts.p2Pos) : state.p2Pos,
      p1Card: opts.p1Card || state.p1Card,
      p2Card: opts.p2Card || state.p2Card,
      outcomeOverride: opts.outcomeOverride || (opts.hitLanded === false ? 'force_whiff' : (opts.confirmedLethal ? 'lethal' : (opts.guardOutcome === 'stun' ? 'stun' : (opts.guardOutcome === 'guard_held' ? 'guard_held' : state.outcomeOverride || 'auto')))),
      isEX: opts.isEX != null ? !!opts.isEX : state.isEX,
      criticalPaid: opts.criticalPaid != null ? !!opts.criticalPaid : state.criticalPaid,
      p1Exceeded: opts.p1Exceeded != null ? !!opts.p1Exceeded : state.p1Exceeded,
      p2Exceeded: opts.p2Exceeded != null ? !!opts.p2Exceeded : state.p2Exceeded,
    };

    if (typeof Engine === 'function') {
      try {
        const eng = new Engine(cfg.p1Char, cfg.p2Char, { silent: false, seed: 1337 });
        const p1 = eng.P('p1');
        const p2 = eng.P('p2');
        p1.pos = cfg.p1Pos;
        p2.pos = cfg.p2Pos;
        p1.exceeded = !!cfg.p1Exceeded;
        p2.exceeded = !!cfg.p2Exceeded;
        p1.life = 30;
        p2.life = cfg.outcomeOverride === 'lethal' ? 1 : 30;
        p1.boostsInPlay = buildBoostsInPlay(state.p1Boosts);
        p2.boostsInPlay = buildBoostsInPlay(state.p2Boosts);

        const filler = getNormalsList(cfg.p1Char)[0] || { key: 'block', name: 'Block', type: 'normal', range: null, pow: 0, spd: 0, arm: 2, grd: 3 };
        for (let i = 0; i < 6; i++) {
          p1.gauge.push(cloneCardForEngine(filler, eng.nextUid()));
          p2.gauge.push(cloneCardForEngine(filler, eng.nextUid()));
        }
        while (p1.hand.length < 4) p1.hand.push(cloneCardForEngine(filler, eng.nextUid()));
        while (p2.hand.length < 4) p2.hand.push(cloneCardForEngine(filler, eng.nextUid()));

        const rawC1 = findRawCard(cfg.p1Char, cfg.p1Card);
        const rawC2 = findRawCard(cfg.p2Char, cfg.p2Card);
        if (rawC1 && rawC2) {
          const c1 = cloneCardForEngine(rawC1, eng.nextUid());
          const c2 = cloneCardForEngine(rawC2, eng.nextUid());
          eng.runStrikeAuto({
            initiator: 'p1',
            attackerSel: { card: c1, isEX: !!cfg.isEX, criticalPaid: !!cfg.criticalPaid, fromWildSwing: false },
            defenderSel: { card: c2, isEX: false, criticalPaid: false, fromWildSwing: false },
            gaugePay: {},
          }, (prompt) => labAutoResolver(prompt, cfg.outcomeOverride));

          if (eng.lastStrikeInfo && Array.isArray(eng.lastStrikeInfo.timeline) && eng.lastStrikeInfo.timeline.length > 0) {
            const info = cloneDeep(eng.lastStrikeInfo);
            if (!info.sides) info.sides = {};
            if (info.sides.p1 && !info.sides.p1.cardKey) info.sides.p1.cardKey = c1.key;
            if (info.sides.p2 && !info.sides.p2.cardKey) info.sides.p2.cardKey = c2.key;
            return applyOutcomeOverride(info, cfg);
          }
        }
      } catch (err) {
        if (typeof console !== 'undefined' && console.warn) {
          console.warn('[StandeeLab] Engine strike resolution fallback:', err);
        }
      }
    }

    // Minimal fallback when Engine is absent in isolated unit tests
    const c1 = findCardMeta(cfg.p1Char, cfg.p1Card);
    const c2 = findCardMeta(cfg.p2Char, cfg.p2Card);
    const firstId = c1.spd >= c2.spd ? 'p1' : 'p2';
    const secondId = firstId === 'p1' ? 'p2' : 'p1';
    const fallback = {
      firstId,
      secondId,
      speedTie: c1.spd === c2.spd,
      sides: {
        p1: { cardKey: c1.key, cardName: c1.name, cardType: c1.type, isEX: cfg.isEX, criticalPaid: cfg.criticalPaid },
        p2: { cardKey: c2.key, cardName: c2.name, cardType: c2.type, isEX: false, criticalPaid: false },
      },
      timeline: [
        { phase: 'reveal', actor: firstId, speedWinner: firstId, p1Pos: cfg.p1Pos, p2Pos: cfg.p2Pos, cardKey: c1.key, cardName: c1.name, cardType: c1.type },
        { phase: 'range', actor: firstId, defenderId: secondId, hitLanded: true, p1Pos: cfg.p1Pos, p2Pos: cfg.p2Pos, cardKey: c1.key, cardName: c1.name, cardType: c1.type },
        { phase: 'hit', actor: firstId, defenderId: secondId, damageDealt: c1.pow, effectivePower: c1.pow, effectiveArmor: 0, effectiveGuard: 0, guardBroken: false, stunned: false, p1Pos: cfg.p1Pos, p2Pos: cfg.p2Pos, cardKey: c1.key, cardName: c1.name, cardType: c1.type },
        { phase: 'cleanup', actor: firstId, p1Pos: cfg.p1Pos, p2Pos: cfg.p2Pos },
      ],
    };
    return applyOutcomeOverride(fallback, cfg);
  }

  // ---- Move Catalog & Auto-Showcase ----

  function getMoveCatalog(charKey) {
    const ck = charKey || state.p1Char;
    const custom = hasCustomChoreo(ck);
    const choreoTier = custom ? 'Custom Choreo' : 'Generic Rig';
    const cards = getCardsForFighter(ck);

    const strikes = cards.map((card) => ({
      id: `strike:${card.key}`,
      category: 'strike',
      cardKey: card.key,
      label: card.name,
      type: card.type,
      range: card.range,
      pow: card.pow,
      spd: card.spd,
      choreoTier,
      isAstral: card.isAstral,
      isFatality: card.isFatality,
      alwaysMiss: card.alwaysMiss,
    }));

    const boosts = cards.filter((c) => c.hasBoost).map((card) => ({
      id: `boost:${card.key}`,
      category: 'boost',
      cardKey: card.key,
      label: card.boostName || `${card.name} Boost`,
      choreoTier,
    }));

    const neutrals = [
      { id: 'neutral:prepare', category: 'neutral', kind: 'prepare', label: 'Prepare', choreoTier },
      { id: 'neutral:change_cards', category: 'neutral', kind: 'change_cards', label: 'Change Cards', choreoTier },
      { id: 'neutral:reshuffle', category: 'neutral', kind: 'reshuffle', label: 'Reshuffle', choreoTier },
      { id: 'neutral:exceed', category: 'neutral', kind: 'exceed', label: 'Exceed Awakening', choreoTier },
    ];

    const moves = [
      { id: 'move:advance', category: 'move', kind: 'move_advance', label: 'Advance 2', choreoTier },
      { id: 'move:retreat', category: 'move', kind: 'move_retreat', label: 'Retreat 3', choreoTier },
      { id: 'move:crossup', category: 'move', kind: 'move_crossup', label: 'Cross-Up', choreoTier },
      { id: 'move:push', category: 'move', kind: 'move_push', label: 'Push 2', choreoTier },
      { id: 'move:pull', category: 'move', kind: 'move_pull', label: 'Pull 2', choreoTier },
    ];

    const cues = [
      { id: 'cue:hover', category: 'cue', kind: 'cue_hover', label: 'Card Hover Glint', choreoTier: 'Stage Cue' },
      { id: 'cue:critical', category: 'cue', kind: 'cue_critical', label: 'Critical Ring', choreoTier: 'Stage Cue' },
      { id: 'cue:ex', category: 'cue', kind: 'cue_ex', label: 'EX Ghost', choreoTier: 'Stage Cue' },
      { id: 'cue:force', category: 'cue', kind: 'cue_force', label: 'Force Pitch', choreoTier: 'Stage Cue' },
    ];

    return { strikes, boosts, neutrals, moves, cues };
  }

  function buildShowcaseQueue(charKey, scope) {
    const cat = getMoveCatalog(charKey || state.p1Char);
    if ((scope || state.showcaseScope) === 'strikes') {
      return [...cat.strikes];
    }
    return [...cat.strikes, ...cat.boosts, ...cat.neutrals, ...cat.moves, ...cat.cues];
  }

  function playCatalogItem(item, fromShowcase = false) {
    if (!item) return;
    clearLoopTimer();
    state.activeCatalogId = item.id;

    if (item.category === 'strike') {
      state.triggerMode = 'exchange';
      state.p1Card = item.cardKey;
      state.p2Card = 'block';
      if (!state.lockSpacing) {
        const meta = findCardMeta(state.p1Char, item.cardKey);
        state.p2Pos = computeAutoRangePos(state.p1Pos, meta);
      }
      if (state.isOpen) {
        renderModal();
        attachStageToLab();
      }
      runAction({
        onComplete: fromShowcase ? () => scheduleNextShowcase(320) : null,
      });
      return;
    }

    if (item.category === 'boost') {
      state.triggerMode = 'single';
      state.actor = 'p1';
      state.p1Card = item.cardKey;
      state.singlePhase = 'boost';
      if (state.isOpen) {
        renderModal();
        attachStageToLab();
      }
      runAction();
      if (fromShowcase) scheduleNextShowcase(1100);
      return;
    }

    if (item.category === 'neutral' || item.category === 'move' || item.category === 'cue') {
      state.triggerMode = 'single';
      state.actor = 'p1';
      state.singlePhase = item.kind;
      if (state.isOpen) {
        renderModal();
        attachStageToLab();
      }
      runAction();
      if (fromShowcase) scheduleNextShowcase(item.kind === 'exceed' ? 1750 : 950);
    }
  }

  function playCatalogItemById(id) {
    const cat = getMoveCatalog(state.p1Char);
    const all = [...cat.strikes, ...cat.boosts, ...cat.neutrals, ...cat.moves, ...cat.cues];
    const item = all.find((x) => x.id === id);
    if (!item) return;
    stopShowcase();
    playCatalogItem(item, false);
  }

  function scheduleNextShowcase(delayMs) {
    if (showcaseTimer) { clearTimeout(showcaseTimer); showcaseTimer = null; }
    if (!state.showcaseRunning || !state.isOpen || state.activeTab !== 'sandbox') return;
    showcaseTimer = setTimeout(() => {
      advanceShowcase();
    }, delayMs || 350);
  }

  function advanceShowcase() {
    if (!state.showcaseRunning || !state.isOpen || state.activeTab !== 'sandbox') return;
    state.showcaseIndex += 1;
    if (state.showcaseIndex >= state.showcaseQueue.length) {
      stopShowcase();
      return;
    }
    const item = state.showcaseQueue[state.showcaseIndex];
    const fName = (getCharactersMap()[state.p1Char] && getCharactersMap()[state.p1Char].name) || state.p1Char;
    const rngText = item.range ? ` · R${item.range[0]}–${item.range[1]}` : '';
    state.showcaseLabel = `[${state.showcaseIndex + 1} / ${state.showcaseQueue.length}] ${fName} — ${item.label}${rngText} (${item.choreoTier})`;
    playCatalogItem(item, true);
  }

  function startShowcase(scope) {
    stopShowcase();
    if (scope === 'strikes' || scope === 'full') state.showcaseScope = scope;
    state.showcaseQueue = buildShowcaseQueue(state.p1Char, state.showcaseScope);
    if (state.showcaseQueue.length === 0) return;
    state.showcaseRunning = true;
    state.showcaseIndex = -1;
    state.autoLoop = false;
    advanceShowcase();
  }

  function stopShowcase() {
    if (showcaseTimer) { clearTimeout(showcaseTimer); showcaseTimer = null; }
    const was = state.showcaseRunning;
    state.showcaseRunning = false;
    state.showcaseIndex = -1;
    state.showcaseLabel = '';
    if (was && typeof StrikePlaybackController !== 'undefined' && StrikePlaybackController.stop) {
      StrikePlaybackController.stop();
    }
    if (was && state.isOpen) renderModal();
  }

  function skipShowcaseNext() {
    if (!state.showcaseRunning) return;
    if (showcaseTimer) { clearTimeout(showcaseTimer); showcaseTimer = null; }
    if (typeof StrikePlaybackController !== 'undefined' && StrikePlaybackController.stop) {
      StrikePlaybackController.stop();
    }
    advanceShowcase();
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
    return JSON.stringify({
      src: meta ? meta.src : '',
      calibration: draft.calibration,
      uvSockets: draft.uvSockets,
    }, null, 2);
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
    state.eventLog.unshift({ t: elapsed, event: eventName, detail: String(detail || '') });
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
    if (name === 'OnGuardBreak') return `stunned=${p.stunnedPlayerId || p.playerId}`;
    if (name === 'OnExceedActivated') return `pid=${p.playerId || p.pid || ''}`;
    if (name === 'OnNeutralAction') return `${p.playerId || ''} ${p.kind || ''} ${p.cardKey || ''}`.trim();
    if (name === 'OnStrikeCast' || name === 'OnStrikeContact') return `${p.pid || p.actor || ''} ${p.cardKey || ''}`;
    if (name === 'OnStrikePlaybackEnd') return p.skipped ? 'skipped' : 'complete';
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
      for (const u of eventUnsubs) EventBus.off(u.evName, u.fn);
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
      if (StandeeStage.setLabTimeControl) StandeeStage.setLabTimeControl({ speed: state.speed, paused: state.paused });
      if (StandeeStage.setLabOverlays) StandeeStage.setLabOverlays(state.overlays);
    }
    if (typeof HitParticleEngine !== 'undefined' && HitParticleEngine.setBoardScope) {
      HitParticleEngine.setBoardScope(scopeEl);
    }
  }

  function detachStageFromLab() {
    clearLoopTimer();
    stopShowcase();
    if (hoverClearTimer) { clearTimeout(hoverClearTimer); hoverClearTimer = null; }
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
    if (loopTimer) { clearTimeout(loopTimer); loopTimer = null; }
  }

  // ---- Choreography Triggers ----

  function runAction(opts = {}) {
    if (!state.isOpen || state.activeTab !== 'sandbox') return;
    clearLoopTimer();
    logStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (state.paused) setPaused(false);
    // Reset stage positions back to configured Arena Spaces before each replay
    attachStageToLab();

    if (state.triggerMode === 'exchange') {
      const strikeInfo = resolveStrikeViaEngine();
      pushLog('LabOracle', `${state.p1Char}:${state.p1Card} vs ${state.p2Char}:${state.p2Card} (R${computeRange(state.p1Pos, state.p2Pos)}, ${state.outcomeOverride})`);
      if (typeof StrikePlaybackController !== 'undefined' && StrikePlaybackController.start) {
        StrikePlaybackController.start(strikeInfo, () => {
          if (typeof opts.onComplete === 'function') {
            opts.onComplete();
          } else if (state.isOpen && state.activeTab === 'sandbox' && state.autoLoop) {
            loopTimer = setTimeout(() => runAction(), 350);
          }
        });
      }
      return;
    }

    const actor = state.actor === 'p2' ? 'p2' : 'p1';
    const opp = actor === 'p1' ? 'p2' : 'p1';
    const actorChar = actor === 'p1' ? state.p1Char : state.p2Char;
    const cardKey = actor === 'p1' ? state.p1Card : state.p2Card;
    const phase = state.singlePhase;

    // Telegraph & Input Cues
    if (phase === 'cue_hover' || phase === 'cue_critical' || phase === 'cue_ex' || phase === 'cue_force') {
      pushLog('LabCue', `${phase} (${actor})`);
      if (typeof EventBus !== 'undefined' && EventBus.emit) {
        if (phase === 'cue_hover') {
          EventBus.emit('OnCardHoverStart', { card: findCardMeta(actorChar, cardKey) });
          if (hoverClearTimer) clearTimeout(hoverClearTimer);
          hoverClearTimer = setTimeout(() => {
            if (typeof EventBus !== 'undefined' && EventBus.emit) EventBus.emit('OnCardHoverEnd', {});
          }, 700);
        } else if (phase === 'cue_critical') {
          EventBus.emit('OnToggleCriticalPreview', { active: true });
        } else if (phase === 'cue_ex') {
          EventBus.emit('OnToggleEXMode', { active: true });
        } else if (phase === 'cue_force') {
          EventBus.emit('OnForcePitched', { playerId: actor });
        }
      }
      if (state.autoLoop) loopTimer = setTimeout(() => runAction(), 1100);
      return;
    }

    // Neutral & Boost Actions
    if (phase === 'boost' || phase === 'prepare' || phase === 'change_cards' || phase === 'reshuffle') {
      pushLog('LabNeutral', `${actor} ${phase}${phase === 'boost' ? ` (${cardKey})` : ''}`);
      if (typeof EventBus !== 'undefined' && EventBus.emit) {
        EventBus.emit('OnNeutralAction', { playerId: actor, kind: phase, cardKey: phase === 'boost' ? cardKey : null });
      }
      if (state.autoLoop) loopTimer = setTimeout(() => runAction(), 1300);
      return;
    }

    // Board Moves (Advance / Retreat / Cross-Up / Push / Pull)
    if (phase === 'move_advance' || phase === 'move_retreat' || phase === 'move_crossup' || phase === 'move_push' || phase === 'move_pull') {
      const targetPid = (phase === 'move_push' || phase === 'move_pull') ? opp : actor;
      const cur = targetPid === 'p1' ? state.p1Pos : state.p2Pos;
      const otherPos = targetPid === 'p1' ? state.p2Pos : state.p1Pos;
      let next = cur;
      if (phase === 'move_advance') next = moveTowards(cur, otherPos, 2);
      else if (phase === 'move_retreat') next = moveAway(cur, otherPos, 3);
      else if (phase === 'move_crossup') next = clampSpace(otherPos + (cur <= otherPos ? 1 : -1));
      else if (phase === 'move_push') next = moveAway(cur, otherPos, 2);
      else if (phase === 'move_pull') next = moveTowards(cur, otherPos, 2);

      const prevP1 = state.p1Pos;
      const prevP2 = state.p2Pos;
      const p1Pos = targetPid === 'p1' ? next : state.p1Pos;
      const p2Pos = targetPid === 'p2' ? next : state.p2Pos;
      pushLog('LabMove', `${targetPid} ${phase}: sp ${cur + 1} -> ${next + 1}`);
      if (typeof StandeeStage !== 'undefined' && StandeeStage.notifyBoardMove) {
        StandeeStage.notifyBoardMove({
          pid: targetPid,
          nextSpace: next,
          p1Pos,
          p2Pos,
          fxKind: phase === 'move_push' ? 'push' : (phase === 'move_pull' ? 'pull' : undefined),
        });
      }
      if (state.autoLoop) {
        loopTimer = setTimeout(() => {
          state.p1Pos = prevP1;
          state.p2Pos = prevP2;
          attachStageToLab();
          loopTimer = setTimeout(() => runAction(), 200);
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
      if (state.autoLoop) loopTimer = setTimeout(() => runAction(), 1600);
      return;
    }

    const card = findCardMeta(actorChar, cardKey);
    const isStun = phase === 'stunned' || state.outcomeOverride === 'stun';
    const ctx = {
      exceeded: actor === 'p1' ? state.p1Exceeded : state.p2Exceeded,
      rangeSpaces: Math.max(1, computeRange(state.p1Pos, state.p2Pos)),
      isEX: state.isEX,
      criticalPaid: state.criticalPaid,
      damageDealt: card.pow || 4,
      hitLanded: phase !== 'range' && state.outcomeOverride !== 'force_whiff',
      guardBroken: isStun,
      stunned: isStun,
    };
    pushLog('LabPhase', `${actor} ${phase} (${cardKey})`);
    if (typeof StandeeStage !== 'undefined' && StandeeStage.triggerChoreography) {
      const targetPid = (phase === 'hit_defend' || phase === 'stunned') ? opp : actor;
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
          guardBroken: isStun,
          stunned: isStun,
          confirmedLethal: state.outcomeOverride === 'lethal',
          cardKey,
          cardName: card.name,
          cardType: card.type,
          isEX: state.isEX,
          criticalPaid: state.criticalPaid,
        });
      }, 180);
    }
    if (state.autoLoop) loopTimer = setTimeout(() => runAction(), 1400);
  }

  function resetStage() {
    clearLoopTimer();
    stopShowcase();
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
    stopShowcase();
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

  function setRosterFilter(filter) {
    const allowed = ['all', 'multi', 'custom', 'generic'];
    state.rosterFilter = allowed.includes(filter) ? filter : 'all';
    const choices = getFighterChoices(state.rosterFilter);
    if (choices.length > 0) {
      if (!choices.some((c) => c.key === state.p1Char)) setFighter('p1', choices[0].key);
      if (!choices.some((c) => c.key === state.p2Char)) setFighter('p2', choices[Math.min(1, choices.length - 1)].key);
    }
    if (state.isOpen) {
      renderModal();
      attachStageToLab();
    }
  }

  function toggleBoostAura(pid, boostKey) {
    const arr = pid === 'p1' ? state.p1Boosts : state.p2Boosts;
    const idx = arr.indexOf(boostKey);
    if (idx >= 0) arr.splice(idx, 1);
    else arr.push(boostKey);
    if (state.isOpen) {
      renderModal();
      if (typeof StandeeStage !== 'undefined' && StandeeStage.syncAfterRender) StandeeStage.syncAfterRender();
    }
  }

  function setActiveTab(tab) {
    const next = tab === 'inspector' ? 'inspector' : 'sandbox';
    if (state.activeTab === next && state.isOpen) return;
    state.activeTab = next;
    if (next === 'inspector') {
      detachStageFromLab();
      if (!isStandeeFighter(state.inspChar)) state.inspChar = Object.keys(getStandeesMap())[0] || 'ryu';
      const frames = getFrameList(state.inspChar);
      if (!frames.some((f) => f.key === state.inspFrameKey)) state.inspFrameKey = frames[0] ? frames[0].key : 'idle';
    }
    renderModal();
    if (next === 'sandbox') attachStageToLab();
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
    if (!isStandeeFighter(charKey)) return;
    if (pid === 'p1') state.p1Char = charKey;
    else state.p2Char = charKey;
    const cards = getCardsForFighter(charKey);
    const current = pid === 'p1' ? state.p1Card : state.p2Card;
    if (!cards.some((c) => c.key === current) && cards[0]) {
      if (pid === 'p1') state.p1Card = cards[0].key;
      else state.p2Card = cards[0].key;
    }
    state.activePresetId = null;
    state.activeCatalogId = null;
    if (typeof StandeeAssets !== 'undefined' && StandeeAssets.preloadForMatch) {
      StandeeAssets.preloadForMatch([state.p1Char, state.p2Char]);
    }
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
      el.innerHTML = '<div class="sl-log-empty">No events yet. Click any move chip or Play.</div>';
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
    const buildToken = (pid, charKey, facing) => {
      const spec = getStandeesMap()[charKey] || {};
      const src = (typeof withStandeeRev === 'function') ? withStandeeRev(spec.src || '') : (spec.src || '');
      const flipCls = facing === 'left' ? ' standee-flipped' : '';
      const styleVars = `--standee-scale:${spec.heightScale || 1};--standee-foot-offset:${spec.footOffsetPct || 0}%;--standee-shadow-w:${spec.shadowWidthPct || 70}%;`;
      return `
        <div class="token has-standee ${pid}" data-pid="${pid}" data-char="${escHtml(charKey)}" data-facing="${facing}">
          <div class="standee-anchor" style="${styleVars}">
            <div class="standee-shadow"></div>
            <div class="standee-ground-ring"></div>
            <div class="standee-sprite${flipCls}">
              <img class="standee-img" src="${escHtml(src)}" alt="${escHtml(charKey)}" draggable="false"/>
            </div>
          </div>
        </div>`;
    };

    const p1Facing = state.p1Pos <= state.p2Pos ? 'right' : 'left';
    const p2Facing = state.p2Pos < state.p1Pos ? 'right' : 'left';
    const cells = [];
    for (let sp = 0; sp < BOARD_SIZE; sp++) {
      const hasP1 = state.p1Pos === sp;
      const hasP2 = state.p2Pos === sp;
      const shared = hasP1 && hasP2 ? ' shared-space' : '';
      const toks = (hasP1 ? buildToken('p1', state.p1Char, p1Facing) : '')
        + (hasP2 ? buildToken('p2', state.p2Char, p2Facing) : '');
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
    const choices = getFighterChoices(state.rosterFilter);
    const list = choices.some((f) => f.key === selected) ? choices : getFighterChoices('all');
    return list.map((f) => {
      const sel = f.key === selected ? ' selected' : '';
      return `<option value="${escHtml(f.key)}"${sel}>${escHtml(f.name)} [${f.frameCount}f · ${f.tierLabel}]</option>`;
    }).join('');
  }

  function renderCardOptions(charKey, selected) {
    return getCardsForFighter(charKey).map((c) => {
      const sel = c.key === selected ? ' selected' : '';
      const tag = c.isAstral ? '✦' : (c.isFatality ? '☠' : (c.type === 'ultra' ? '★' : (c.type === 'special' ? '◆' : '·')));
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

  function renderMoveCatalogHTML() {
    const cat = getMoveCatalog(state.p1Char);
    const p1Name = (getCharactersMap()[state.p1Char] && getCharactersMap()[state.p1Char].name) || state.p1Char;
    const renderGroup = (title, items) => {
      if (!items.length) return '';
      const chips = items.map((it) => {
        const active = state.activeCatalogId === it.id ? ' active' : '';
        const meta = it.range ? `R${it.range[0]}-${it.range[1]} P${it.pow} S${it.spd}` : (it.type || '');
        const tagCls = it.isAstral || it.isFatality || it.type === 'ultra' ? ' is-ultra' : (it.type === 'special' ? ' is-special' : '');
        return `<button type="button" class="sl-move-chip${tagCls}${active}" onclick="StandeeLab.playCatalogItemById('${escHtml(it.id)}')" title="${escHtml(it.label)} (${escHtml(it.choreoTier)})"><span>${escHtml(it.label)}</span>${meta ? ` <em>${escHtml(meta)}</em>` : ''}</button>`;
      }).join('');
      return `<div class="sl-catalog-group"><span class="sl-cat-title">${escHtml(title)}</span><div class="sl-chips">${chips}</div></div>`;
    };

    return `
      <div class="sl-catalog-wrap">
        <div class="sl-panel-hdr">
          <span>Move Catalog — ${escHtml(p1Name)} <span class="sl-tier-badge">${hasCustomChoreo(state.p1Char) ? 'Custom Choreo' : 'Generic Rig'}</span></span>
          <div class="sl-row">
            <div class="sl-seg">
              <button type="button" class="sl-seg-btn${state.showcaseScope === 'full' ? ' active' : ''}" onclick="StandeeLab.setPatch({showcaseScope:'full'})">Full Kit</button>
              <button type="button" class="sl-seg-btn${state.showcaseScope === 'strikes' ? ' active' : ''}" onclick="StandeeLab.setPatch({showcaseScope:'strikes'})">Strikes Only</button>
            </div>
            <label class="sl-check"><input type="checkbox"${state.lockSpacing ? ' checked' : ''} onchange="StandeeLab.setPatch({lockSpacing:this.checked})"/> Lock Spacing</label>
            ${state.showcaseRunning ? `
              <button type="button" class="sl-btn sm" onclick="StandeeLab.skipShowcaseNext()">⏭ Skip Next</button>
              <button type="button" class="sl-btn sm" onclick="StandeeLab.stopShowcase()">■ Stop</button>
            ` : `
              <button type="button" class="sl-btn primary sm" onclick="StandeeLab.startShowcase()">▶ Play All Moves</button>
            `}
            <button type="button" class="sl-btn sm" onclick="StandeeLab.setPatch({catalogOpen:!StandeeLab.state.catalogOpen})">${state.catalogOpen ? 'Hide' : 'Show'}</button>
          </div>
        </div>
        ${state.showcaseRunning ? `<div class="sl-showcase-banner">${escHtml(state.showcaseLabel)}</div>` : ''}
        ${state.catalogOpen ? `
          <div class="sl-catalog-groups">
            ${renderGroup(`Strikes (${cat.strikes.length})`, cat.strikes)}
            ${renderGroup(`Boosts (${cat.boosts.length})`, cat.boosts)}
            ${renderGroup('Neutrals & Exceed', cat.neutrals)}
            ${renderGroup('Board Moves', cat.moves)}
            ${renderGroup('Telegraph Cues', cat.cues)}
          </div>` : ''}
      </div>`;
  }

  function renderSandboxHTML() {
    const reduced = typeof UXSettings !== 'undefined' && UXSettings.get && UXSettings.get('reducedHitStop');
    const muted = typeof UXSettings !== 'undefined' && UXSettings.get && UXSettings.get('muted');
    const rng = computeRange(state.p1Pos, state.p2Pos);
    const counts = getRosterCounts();

    const filterButtons = ROSTER_FILTERS.map((f) => (
      `<button type="button" class="sl-seg-btn${state.rosterFilter === f.key ? ' active' : ''}" onclick="StandeeLab.setRosterFilter('${f.key}')">${f.label} (${counts[f.key]})</button>`
    )).join('');

    const presetButtons = QA_PRESETS.map((p) => {
      const active = state.activePresetId === p.id ? ' active' : '';
      return `<button type="button" class="sl-chip${active}" title="${escHtml(p.description)}" onclick="StandeeLab.applyPreset('${p.id}')">${escHtml(p.label)}</button>`;
    }).join('');

    const speedButtons = SPEED_OPTIONS.map((sp) => (
      `<button type="button" class="sl-seg-btn${state.speed === sp ? ' active' : ''}" onclick="StandeeLab.setSpeed(${sp})">${sp}×</button>`
    )).join('');

    const boostChips = (pid, activeList) => CONTINUOUS_BOOST_OPTIONS.map((b) => (
      `<button type="button" class="sl-chip${activeList.includes(b.key) ? ' active' : ''}" onclick="StandeeLab.toggleBoostAura('${pid}', '${b.key}')">${escHtml(b.label)}</button>`
    )).join('');

    return `
      <div class="sl-filter-bar">
        <span class="sl-label">Standees</span>
        <div class="sl-seg">${filterButtons}</div>
        <span class="sl-label" style="margin-left:8px;">QA Presets</span>
        <div class="sl-chips">${presetButtons}</div>
      </div>

      <div class="sl-stage-wrap">
        ${renderBoardHTML()}
        <div id="slTelemetry" class="sl-telemetry"></div>
      </div>

      ${renderMoveCatalogHTML()}

      <div class="sl-controls-grid">
        <section class="sl-panel">
          <div class="sl-panel-hdr"><span>Fighters, Spaces &amp; Active Boost Auras</span></div>
          <div class="sl-row">
            <span class="sl-badge p1">P1</span>
            <select class="sl-select" aria-label="P1 Fighter" onchange="StandeeLab.setFighter('p1', this.value)">${renderFighterOptions(state.p1Char)}</select>
            <label class="sl-mini-lbl">Space <select class="sl-select sm" aria-label="P1 Space" onchange="StandeeLab.setSpace('p1', this.value)">${renderSpaceOptions(state.p1Pos)}</select></label>
            <label class="sl-check"><input type="checkbox"${state.p1Exceeded ? ' checked' : ''} onchange="StandeeLab.setPatch({p1Exceeded:this.checked})"/> Exceeded</label>
          </div>
          <div class="sl-row sl-toggles"><span class="sl-mini-lbl">P1 Auras:</span>${boostChips('p1', state.p1Boosts)}</div>
          <div class="sl-row">
            <span class="sl-badge p2">P2</span>
            <select class="sl-select" aria-label="P2 Fighter" onchange="StandeeLab.setFighter('p2', this.value)">${renderFighterOptions(state.p2Char)}</select>
            <label class="sl-mini-lbl">Space <select class="sl-select sm" aria-label="P2 Space" onchange="StandeeLab.setSpace('p2', this.value)">${renderSpaceOptions(state.p2Pos)}</select></label>
            <label class="sl-check"><input type="checkbox"${state.p2Exceeded ? ' checked' : ''} onchange="StandeeLab.setPatch({p2Exceeded:this.checked})"/> Exceeded</label>
          </div>
          <div class="sl-row sl-toggles"><span class="sl-mini-lbl">P2 Auras:</span>${boostChips('p2', state.p2Boosts)}</div>
          <div class="sl-row sl-space-actions">
            <span class="sl-range-pill">Range <b>${rng}</b></span>
            <button type="button" class="sl-btn" onclick="StandeeLab.swapSides()">⇄ Swap Sides</button>
            <button type="button" class="sl-btn" onclick="StandeeLab.resetStage()">↺ Reset Stage</button>
          </div>
        </section>

        <section class="sl-panel">
          <div class="sl-panel-hdr">
            <span>Rules Oracle &amp; Outcomes</span>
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
            ${OUTCOME_OVERRIDES.map((ov) => (
              `<button type="button" class="sl-chip${state.outcomeOverride === ov.key ? ' active' : ''}" onclick="StandeeLab.setPatch({outcomeOverride:'${ov.key}'})">${escHtml(ov.label)}</button>`
            )).join('')}
          </div>
          <div class="sl-row sl-toggles">
            <label class="sl-check"><input type="checkbox"${state.isEX ? ' checked' : ''} onchange="StandeeLab.setPatch({isEX:this.checked})"/> EX Strike</label>
            <label class="sl-check"><input type="checkbox"${state.criticalPaid ? ' checked' : ''} onchange="StandeeLab.setPatch({criticalPaid:this.checked})"/> Critical</label>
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
    if (inspectorDragCleanup) { inspectorDragCleanup(); inspectorDragCleanup = null; }
    if (typeof document === 'undefined') return;
    const canvas = document.getElementById('slInspCanvas');
    if (!canvas) return;

    let dragTarget = null;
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
        updateDraftSocket(state.inspChar, state.inspFrameKey, dragTarget.name, normX, 1 - ry);
        const handle = canvas.querySelector(`[data-sl-socket="${dragTarget.name}"]`);
        if (handle) { handle.style.left = `${(rx * 100).toFixed(2)}%`; handle.style.top = `${(ry * 100).toFixed(2)}%`; }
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
    const onUp = () => { if (!dragTarget) return; dragTarget = null; renderModal(); };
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
            <span class="sl-subtitle">All ${Object.keys(getStandeesMap()).length} Standee fighters · Headless Rules Oracle · Move Catalog &amp; Socket Calibrator</span>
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
    if (ev.key === 'Escape') { close(); return; }
    if (inInput || state.activeTab !== 'sandbox') return;
    if (ev.code === 'Space') { ev.preventDefault(); runAction(); }
    else if (ev.key === '.') { ev.preventDefault(); stepFrame(16.7); }
  }

  function open(opts) {
    if (opts && opts.tab) state.activeTab = opts.tab === 'inspector' ? 'inspector' : 'sandbox';
    state.isOpen = true;
    logStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    renderModal();
    subscribeEvents();
    if (state.activeTab === 'sandbox') attachStageToLab();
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
    if (telemetryTimer) { clearInterval(telemetryTimer); telemetryTimer = null; }
    detachStageFromLab();
    renderModal();
    if (typeof StandeeStage !== 'undefined' && StandeeStage.syncAfterRender) {
      StandeeStage.syncAfterRender();
    }
  }

  return {
    state,
    QA_PRESETS,
    CONTINUOUS_BOOST_OPTIONS,
    open,
    close,
    isOpen: () => state.isOpen,
    setActiveTab,
    setRosterFilter,
    setFighter,
    setSpace,
    swapSides,
    toggleBoostAura,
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
    getRosterCounts,
    getCardsForFighter,
    getMoveCatalog,
    buildShowcaseQueue,
    computeAutoRangePos,
    playCatalogItem,
    playCatalogItemById,
    startShowcase,
    stopShowcase,
    skipShowcaseNext,
    resolveStrikeViaEngine,
    buildSyntheticStrikeInfo: resolveStrikeViaEngine,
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
