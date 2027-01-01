// ===== engine.js =====
// ============================================================
// ENGINE — Exceed POC rules engine (pure logic, no rendering)
// ============================================================

const BOARD_SIZE = 9; // spaces 0..8

// Graphical-effects vocabulary (see HANDOFF.md's "graphical FX" section).
// One glyph per event kind, reused everywhere: prefixed onto the text log line
// AND carried on the parallel fxQueue entry render.js/ui.js consume for board
// badges + paced playback. Emoji picked with FE0F variation selectors where the
// glyph defaults to text presentation on Segoe UI Emoji (Windows) — see the
// render.js FX_CSS comment for the font-family fallback that makes them color.
const FX_ICONS = {
  hit: '\u{1F4A5}', miss: '❌', damage: '\u{1FA79}', armor: '\u{1F6E1}️',
  stun: '\u{1F4AB}', move: '➡️', critical: '⭐', ex: '✨',
  draw: '\u{1F0CF}', discard: '\u{1F5D1}️', gauge: '\u{1FAAB}', force: '⚡',
  boost: '⬆', boostexpire: '⌛', sustain: '\u{1F4CC}', seal: '\u{1F512}',
  reshuffle: '\u{1F500}', heal: '\u{1F49A}', exceed: '\u{1F525}', revert: '⤵️',
  overdrive: '\u{1F300}', advantage: '\u{1F501}', action: '➕', immune: '\u{1F6AB}',
  // Reserved extension points: defined here so a future card/hook can adopt them
  // with no plumbing change (see HOWTOPLAY_ICONS in shell.html, which lists only
  // the kinds actually passed to logMsg today) — no call site tags 'critical',
  // 'wildswing', or 'reveal' yet, so these three currently never appear in-game.
  wildswing: '\u{1F3B2}', reveal: '\u{1F441}️',
};

function fxIcon(kind) { return FX_ICONS[kind] || ''; }

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor((rng ? rng() : Math.random()) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function cloneCard(c, uid) {
  return {
    ...c,
    range: c.range ? [c.range[0], c.range[1]] : null,
    ...(uid !== undefined ? { uid } : {}),
  };
}

function buildDeck(characterKey, uidFn) {
  const char = CHARACTERS[characterKey];
  const cards = [];
  // A character's own `normals` field (see cards.js's GG_NORMALS/CHARACTERS.axl)
  // picks which shared Normals pool they draw from — defaults to the base
  // NORMALS (S1-5) set when omitted, so Ryu/Ken/Cammy/Zangief are unaffected by
  // this becoming per-character instead of hardcoded to NORMALS.
  const normalsPool = char.normals || NORMALS;
  for (const c of normalsPool) {
    const n = c.copies == null ? 2 : c.copies;
    for (let i = 0; i < n; i++) cards.push(cloneCard(c));
  }
  // `copies` on a card definition overrides the default 2-per-deck count (see
  // Axl's Sickle Flash, which the source spreadsheet explicitly calls out as
  // having four copies instead of the usual two) — everything else keeps
  // pushing exactly twice, same as before this field existed.
  for (const c of char.specials) {
    // Season 5 Astral Heat cards never start in the deck — they sit out of play
    // until their owner takes the Reshuffle action (see Engine's constructor, which
    // sets them aside, and manualReshuffle/endOfTurnDraw, which bring them in).
    if (c.isAstral || c.isFatality) continue;
    // `copies: 0` is a real value (Happy Chaos's Deus Ex Machina is never in the deck),
    // so this cannot use `||` — that would silently turn 0 back into the default 2.
    const n = c.copies == null ? 2 : c.copies;
    for (let i = 0; i < n; i++) cards.push(cloneCard(c));
  }
  let localUid = 1;
  const next = uidFn || (() => 'c' + (localUid++));
  return cards.map(c => ({ ...c, uid: next() }));
}

function makeStrikeState() {
  return {
    focusActive: false,
    rangeImmune: [],
    blocksOpponentPassThrough: false,
    unhittable: false,
    faceUp: false,
    setOptionStatMods: null,
    setOptionRangeMinBonus: 0,
    setOptionRangeBonus: 0,
    setOptionAfter: null,
    wasHit: false,
    movedThisStrike: false,
    movedPastOpponent: false,
    immuneToMinRangeAtLeast: null,
    edgePushTriggeredThisStrike: false,
    kunaiSpentThisStrike: 0,
    beforeKunaiPowBonus: 0,
    beforeKunaiRangeMaxBonus: 0,
    beforeForceRangeMinBonus: 0,
    beforeForceRangeMaxBonus: 0,
    dealtDamageThisStrike: 0,
    damageTakenThisStrike: 0,
    lifeFloor: null,
    dealtDamageToPoisonedThisStrike: false,
    shortPushTriggeredThisStrike: false,
    pushDrawTriggeredThisStrike: false,
    setOptionStunImmune: false,
    guyPassThroughTriggered: false,
    guyExceedPassThroughPow: 0,
    revealDist: null,
    revealOppAtEdge: false,
    hitWithSpecialOrUltraThisStrike: false,
    speedWinAdvantageOnHit: false,
    setOptionSelfLifeForPow: 0,
  };
}

function resetStrikeState(player) {
  const s = player.strikeState;
  s.focusActive = false;
  s.rangeImmune = [];
  s.blocksOpponentPassThrough = false;
  s.unhittable = false;
  s.faceUp = false;
  s.setOptionStatMods = null;
  s.setOptionRangeMinBonus = 0;
  s.setOptionRangeBonus = 0;
  s.setOptionAfter = null;
  s.wasHit = false;
  s.movedThisStrike = false;
  s.movedPastOpponent = false;
  s._prevOppMovedThisStrike = false;
  s._prevMovedPastOpponent = false;
  s.immuneToMinRangeAtLeast = null;
  s.edgePushTriggeredThisStrike = false;
  s.pushPullBoostLifeLossTriggered = false;
  s.pushDrawTriggeredThisStrike = false;
  s.kunaiSpentThisStrike = 0;
  s.beforeKunaiPowBonus = 0;
  s.beforeKunaiRangeMaxBonus = 0;
  s.beforeForceRangeMinBonus = 0;
  s.beforeForceRangeMaxBonus = 0;
  s.windEnhancedPowBonus = 0;
  s.wallJumpActive = false;
  s.tailwindPowBonus = 0;
  s.altairPowBonus = 0;
  s.altairIgnoreGuard = false;
  s.dealtDamageThisStrike = 0;
  s.damageTakenThisStrike = 0;
  s.lifeFloor = null;
  s.dealtDamageToPoisonedThisStrike = false;
  s.shortPushTriggeredThisStrike = false;
  s.setOptionStunImmune = false;
  s.guyPassThroughTriggered = false;
  s.guyExceedPassThroughPow = 0;
  s.revealDist = null;
  s.revealOppAtEdge = false;
  s.hitWithSpecialOrUltraThisStrike = false;
  s.speedWinAdvantageOnHit = false;
  s.setOptionSelfLifeForPow = 0;
}

function makeTurnState() {
  return {
    canceledThisTurn: false,
    firstCancelThisTurn: true,
    strikeThisTurn: false,
    actionStrikeThisTurn: false,
    hadAdvantageThisTurn: false,
    exceedAtEndOfTurn: false,
    fangRetreatUsedThisTurn: false,
    scorpionPullDrawUsedThisTurn: false,
    forceEdgeInnateBonusThisTurn: false,
    guyPassThroughTriggered: false,
    skipDrawStep: false,
    spacesMovedThisTurn: 0,
    forcedStrikeCardKey: null,
    forcedWildSwing: false,
    forcedFaceUp: false,
    postDefenderSetTrigger: null,
    nextAttackPowBonus: 0,
    mrxExceedBuffPowSpd: 0,
  };
}

function makePlayer(id, name, characterKey, startPos, isHuman = id === 'p1') {
  return {
    id, name, characterKey,
    isHuman: !!isHuman,
    life: 30, maxLife: 30,
    pos: startPos,
    hand: [],
    deck: [],
    discard: [],
    gauge: [],
    boostsInPlay: [], // continuous boosts {card, ownerId}
    exceeded: false,
    reshuffleUsed: false,
    advantage: false,
    sealedTopOfDeckNote: null,
    sealedCards: [], // cards sealed from hand (can't be played, but not discarded/gauged)
    strikeState: makeStrikeState(),
    turnState: makeTurnState(),
    // Axl's One Vision boost: "Action: Discard this from play and take 3
    // actions." See engine.useBurstAction and ui.js's finishNonStrikeAction/
    // aiFinishNonStrike (which check this instead of passing the turn when
    // it's > 0) and resolveStrikeSteps' end-of-strike reset above.
    extraActionsRemaining: 0,
    // Revert support (un-Exceeding): Exceed state that can be toggled mid-turn.
    // See doRevert().
    revertPending: false,
    // Overdrive area (Season 5 / BlazBlue). Empty and unused for every other
    // season's characters. See the Overdrive section further down for the rules.
    overdrive: [],
    // Season 5 Astral Heat: the single copy waiting out of play, and the flag saying
    // this turn's end-of-turn draw should hand it over instead (see endOfTurnDraw).
    astralCard: null,
    _astralPending: false,
    // Mortal Kombat Season Fatality: starts set aside face-up, unlocks to hand
    // when Exceeded and opponent is at or below its Life Threshold, and is
    // removed from the game whenever it leaves the Strike zone.
    fatalityCard: null,
    fatalityState: 'none', // 'none' | 'set_aside' | 'in_hand' | 'removed'
    removedCards: [],
    // Zato-1's Eddie (Season 4). A THIRD entity on the board, owned by a player but
    // not a character: `null` means "out of play" (where he starts and where his
    // owner's Specials/Ultras send him back at Cleanup), otherwise a board space.
    eddiePos: null,
    // Rashid's Whirlwind token (Season 3 Custom): `null` when removed, otherwise 0..8.
    whirlwindPos: null,
    _tailwindUsedThisAction: false,
    // F.A.N.G's Poison status (on any afflicted fighter) and Poison Cloud trap tokens (max 2, 1 per space).
    poisoned: false,
    poisonClouds: [],
    // Rolento's non-blocking Mine tokens (max 2 on board, public to both players).
    mines: [],
    // Mr. X's non-blocking Syndicate Mook tokens (max 2 on board, public to both players).
    mooks: [],
    // Nora's non-blocking two-state Galsia / Galsiaaaaa! tokens (max 2, public to both players).
    galsias: [],
    // Max Thunder's recoverable Green Health bank (max 4, public to both players).
    greenHealth: 0,
    // Balrog's face-down Charge card on his Character Card (max 1, private to owner).
    chargedCard: null,
    // Juri Han's face-up Fuha stocks on her Character Card (max 3, public to both players).
    fuhaCards: [],
    // Ibuki's Kunai stockpile (integer counter, public to both players).
    kunai: 0,
    // Belief / Information Set tracking (declared upfront rather than lazily attached)
    aiObs: [],
    revealedHand: null,
    knownHandKeys: [],
    excludedHandKeys: [],
    knownDeckTop: [],
    publicKnownDeckTop: [],
    knownDeckBottom: [],
    tendencies: {
      totalTurns: 0,
      initiateStrikes: 0,
      defendStrikes: 0,
      exStrikes: 0,
      wildSwingDefends: 0,
      crossAtClose: 0,
      blockOnDefend: 0,
      slowHeavyAtClose: 0,
      fastPokeAtClose: 0,
      closeStrikesTotal: 0,
      cardFreq: {},
    },
  };
}

class Engine {
  constructor(p1Char, p2Char, opts = {}) {
    this.silent = !!opts.silent;
    this.log = [];
    // Unified typed Match Event stream (ADR-0008): feeds combat log, FX playback,
    // and Strike breakdown while keeping lastStrikeInfo.timeline snapshots separate (ADR-0006).
    this.events = [];
    this._eventSeq = 0;
    this._fxCursor = 0;
    // Structured record of the most recent Strike, for the UI's step-by-step
    // breakdown (written in resolveStrikeSteps; never read by game logic). Declared
    // here so it is always a defined field — the UI reads it before any Strike has
    // happened, and `null` is a state it must handle, `undefined` is a bug.
    this.lastStrikeInfo = null;
    this.seed = (opts.seed !== undefined && opts.seed !== null) ? (opts.seed >>> 0) : null;
    this.rng = opts.rng || (this.seed !== null ? Engine.createRng(this.seed) : Math.random);
    this._nextUid = 1;
    this.turn = 1;
    this.roundNum = 0;
    this.gameOver = false;
    this.winner = null;
    this.winReason = null;
    this.winCardName = null;
    this.finishHimEvents = [];
    this._advantageOrder = null;
    this._resolvingCards = null;
    this._reading = null;
    this.pendingRangeDiscard = null;

    this.players = {
      p1: makePlayer('p1', opts.p1Name || CHARACTERS[p1Char].name, p1Char, 2, opts.p1IsHuman !== undefined ? !!opts.p1IsHuman : true),
      p2: makePlayer('p2', opts.p2Name || CHARACTERS[p2Char].name, p2Char, 6, opts.p2IsHuman !== undefined ? !!opts.p2IsHuman : false),
    };
    this.players.p1.deck = shuffle(buildDeck(p1Char, () => this.nextUid()), this.rng);
    this.players.p2.deck = shuffle(buildDeck(p2Char, () => this.nextUid()), this.rng);
    // Season 5 Astral Heat & Mortal Kombat Fatality: one copy, set aside out of deck.
    for (const pid of ['p1', 'p2']) {
      const p = this.players[pid];
      const char = CHARACTERS[p.characterKey];
      const astral = char.specials.find(c => c.isAstral);
      p.astralCard = astral ? cloneCard(astral, 'astral_' + pid) : null;
      const fatality = char.specials.find(c => c.isFatality);
      if (fatality) {
        p.fatalityCard = cloneCard(fatality, 'fatality_' + pid);
        p.fatalityState = 'set_aside';
      }
      p.kunai = char.startingKunai || 0;
      if (char.usesWhirlwind) {
        const opp = this.players[pid === 'p1' ? 'p2' : 'p1'];
        const dir = opp.pos >= p.pos ? 1 : -1;
        p.whirlwindPos = Math.max(0, Math.min(BOARD_SIZE - 1, p.pos + dir));
      }
    }

    this.active = 'p1'; // whose turn it is to choose an action
    this.pendingWinner = null;
  }

  nextUid() { return 'c' + (this._nextUid++); }

  other(pid) { return pid === 'p1' ? 'p2' : 'p1'; }
  P(pid) { return this.players[pid]; }

  emitMatchEvent({ kind = 'log', playerId = null, payload = null, text = null, isFx = false, i18n = null }) {
    if (this.silent) return null;
    const entry = {
      seq: ++this._eventSeq,
      turn: this.turn,
      roundNum: this.roundNum,
      kind,
      playerId,
      payload,
      text,
      isFx: !!isFx,
      ...(i18n ? { i18n } : {}),
    };
    this.events.push(entry);
    if (this.events.length > 400) {
      const drop = this.events.length - 400;
      this.events.splice(0, drop);
      this._fxCursor = Math.max(0, this._fxCursor - drop);
    }
    if (text != null) {
      this.log.push(text);
      if (this.log.length > 400) this.log.splice(0, this.log.length - 400);
    }
    return entry;
  }

  hasPendingFx() {
    for (let i = this._fxCursor; i < this.events.length; i++) {
      if (this.events[i].isFx) return true;
    }
    return false;
  }

  shiftPendingFx() {
    while (this._fxCursor < this.events.length) {
      const evt = this.events[this._fxCursor++];
      if (evt.isFx) {
        return { kind: evt.kind, who: evt.playerId, ...(evt.payload || {}) };
      }
    }
    return null;
  }

  clearPendingFx() {
    this._fxCursor = this.events.length;
  }

  // `kind` (optional) prefixes the matching FX_ICONS glyph onto the log line AND
  // records an FX Match Event for board-badge/paced-playback rendering.
  logMsg(msg, kind, who, extra) {
    if (this.silent) return;
    const text = kind ? `${fxIcon(kind)} ${msg}`.trim() : msg;
    const i18n = (extra && extra.i18n) || this._inferLogI18n(msg, kind, who, extra);
    this.emitMatchEvent({
      kind: kind || 'log',
      playerId: who || null,
      payload: extra || null,
      text,
      isFx: !!kind,
      i18n,
    });
  }

  _inferLogI18n(msg, kind, who, extra) {
    if (typeof msg !== 'string') return null;
    let m;
    if ((m = msg.match(/^\u2014{3} Round (\d+) \u2014{3}$/))) {
      return { key: 'log.round_header', params: { round: Number(m[1]) } };
    }
    if ((m = msg.match(/^HP \u2014 (.+?) (\d+), (.+?) (\d+) \(spaces (\d+) & (\d+), range (\d+)\)$/))) {
      return { key: 'log.hp_summary', params: { p1: m[1], hp1: m[2], p2: m[3], hp2: m[4], pos1: m[5], pos2: m[6], dist: m[7] } };
    }
    if ((m = msg.match(/^(.+?) keeps their opening hand\.$/))) {
      return { key: 'log.mulligan_keep', params: { player: m[1] } };
    }
    if ((m = msg.match(/^(.+?) mulligans (\d+) card\(s\): drew (\d+) new, shuffled (\d+) back\.$/))) {
      return { key: 'log.mulligan_swap', params: { player: m[1], count: Number(m[2]), drew: Number(m[3]), shuffled: Number(m[4]) } };
    }
    if ((m = msg.match(/^(.+?) Prepare: draws (.+?)\.$/))) {
      return { key: 'log.prepare_draw', params: { player: m[1], cards: m[2] } };
    }
    if ((m = msg.match(/^(.+?) draws (\d+) card\(s\): (.+?)\.$/))) {
      return { key: 'log.draw_n_named', params: { player: m[1], count: Number(m[2]), cards: m[3] } };
    }
    if ((m = msg.match(/^(.+?) draws (.+?) from the top of their deck\.$/))) {
      return { key: 'log.draw_top', params: { player: m[1], cardName: m[2] } };
    }
    if ((m = msg.match(/^(.+?) discards (.+?) at random\.$/))) {
      return { key: 'log.discard_random', params: { player: m[1], cardName: m[2] } };
    }
    if ((m = msg.match(/^(.+?) discards their entire hand: (.+?)\.$/))) {
      return { key: 'log.discard_hand', params: { player: m[1], cards: m[2] } };
    }
    if ((m = msg.match(/^(.+?) discards (.+?)\.$/))) {
      return { key: 'log.discard_card', params: { player: m[1], cardName: m[2] } };
    }
    if ((m = msg.match(/^(.+?)'s deck is empty \u2014 automatic reshuffle\.$/))) {
      return { key: 'log.auto_reshuffle', params: { player: m[1] } };
    }
    if ((m = msg.match(/^(.+?) reshuffles their discard into their deck\.$/))) {
      return { key: 'log.reshuffle', params: { player: m[1] } };
    }
    if ((m = msg.match(/^(.+?) shuffles (\d+) card\(s\) from their discard into their deck\.$/))) {
      return { key: 'log.shuffle_from_discard', params: { player: m[1], count: Number(m[2]) } };
    }
    if ((m = msg.match(/^(.+?) takes (.+?) \(Astral Heat\) into hand instead of drawing\.$/))) {
      return { key: 'log.astral_take', params: { player: m[1], cardName: m[2] } };
    }
    if ((m = msg.match(/^(.+?) has no cards (?:left to draw and no reshuffle left|anywhere left to draw) \u2014 LOSS\.$/))) {
      return { key: 'log.deckout_loss', params: { player: m[1] } };
    }
    if ((m = msg.match(/^(.+?) sets a Strike face-down(?:\.| \(from Character Card\)\.| \+1 Gauge for Critical\.)$/))) {
      if (msg.includes('Critical')) return { key: 'log.strike_set_crit', params: { player: m[1] } };
      if (msg.includes('Character Card')) return { key: 'log.strike_set_charged', params: { player: m[1] } };
      return { key: 'log.strike_set', params: { player: m[1] } };
    }
    if ((m = msg.match(/^(.+?) Wild Swings face-down!$/))) {
      return { key: 'log.wild_swing_set', params: { player: m[1] } };
    }
    if ((m = msg.match(/^(.+?) reveals (.+?)(?: \(EX\))?!$/))) {
      return { key: msg.includes('(EX)') ? 'log.reveal_ex' : 'log.reveal', params: { player: m[1], cardName: m[2] } };
    }
    if ((m = msg.match(/^(.+?) advances (\d+) space(?:s)?\.$/))) {
      return { key: 'log.advance', params: { player: m[1], count: Number(m[2]) } };
    }
    if ((m = msg.match(/^(.+?) retreats (\d+) space(?:s)?\.$/))) {
      return { key: 'log.retreat', params: { player: m[1], count: Number(m[2]) } };
    }
    if ((m = msg.match(/^(.+?) closes (\d+) space(?:s)?\.$/))) {
      return { key: 'log.close', params: { player: m[1], count: Number(m[2]) } };
    }
    if ((m = msg.match(/^(.+?) pushes (.+?) (\d+) space(?:s)?\.$/))) {
      return { key: 'log.push', params: { player: m[1], target: m[2], count: Number(m[3]) } };
    }
    if ((m = msg.match(/^(.+?) pulls (.+?) (\d+) space(?:s)?\.$/))) {
      return { key: 'log.pull', params: { player: m[1], target: m[2], count: Number(m[3]) } };
    }
    if ((m = msg.match(/^(.+?) teleports to space (\d+)(?: \((.+?)\))?\.$/))) {
      return { key: 'log.teleport', params: { player: m[1], space: m[2], reason: m[3] || '' } };
    }
    if ((m = msg.match(/^(.+?) plays Boost: (.+?)\.$/))) {
      return { key: 'log.boost_play', params: { player: m[1], cardName: m[2] } };
    }
    if ((m = msg.match(/^(.+?) EXCEEDS!$/))) {
      return { key: 'log.exceed', params: { player: m[1] } };
    }
    if ((m = msg.match(/^(.+?) reverts to Normal side\.$/))) {
      return { key: 'log.revert', params: { player: m[1] } };
    }
    if ((m = msg.match(/^(.+?) hits (.+?) for (\d+) damage(?: \((\d+) Armor\))?!$/))) {
      return { key: 'log.hit_damage', params: { player: m[1], target: m[2], dmg: Number(m[3]), arm: m[4] || '0' } };
    }
    if ((m = msg.match(/^(.+?)'s (.+?) misses \(range ([^,]+), distance (\d+)\)\.$/))) {
      return { key: 'log.miss_range', params: { player: m[1], cardName: m[2], range: m[3], dist: m[4] } };
    }
    if ((m = msg.match(/^(.+?) is STUNNED!$/))) {
      return { key: 'log.stunned', params: { player: m[1] } };
    }
    if ((m = msg.match(/^(.+?) gains Advantage!$/))) {
      return { key: 'log.advantage', params: { player: m[1] } };
    }
    if ((m = msg.match(/^(.+?) loses (\d+) life(?: \((.+?)\))?\.$/))) {
      return { key: 'log.lose_life', params: { player: m[1], count: Number(m[2]), reason: m[3] || '' } };
    }
    if ((m = msg.match(/^(.+?) gains (\d+) life(?: \((.+?)\))?\.$/))) {
      return { key: 'log.gain_life', params: { player: m[1], count: Number(m[2]), reason: m[3] || '' } };
    }
    if ((m = msg.match(/^(.+?) wins the match!$/))) {
      return { key: 'log.match_win', params: { player: m[1] } };
    }
    return { key: 'log.raw', params: { msg } };
  }

  // Pluralization helper for movement log messages — "1 space" vs "3 spaces" —
  // used everywhere a card/action logs a distance moved, instead of the
  // ungrammatical "space(s)" placeholder that was previously hardcoded at each
  // call site.
  spaceWord(n) { return `${n} space${n === 1 ? '' : 's'}`; }

  // Numbers EVERY round — strike exchanges number themselves inline (see
  // resolveStrikeSteps), but a "round" also covers single non-strike actions
  // (Prepare/Move/Boost/Change Cards/Exceed/character actions) so the fight log can
  // group and number them the same way. Call this once, before logging anything else
  // for that action.
  startRound() {
    this.roundNum = (this.roundNum || 0) + 1;
    if (!this.silent) {
      this.logMsg(`\u2014\u2014\u2014 Round ${this.roundNum} \u2014\u2014\u2014`, undefined, undefined, {
        i18n: { key: 'log.round_header', params: { round: this.roundNum } },
      });
    }
    return this.roundNum;
  }

  cancelRound() {
    if (this.roundNum > 0) this.roundNum--;
    if (this.silent) return;
    this.log.pop();
    if (this.events.length > 0 && this.events[this.events.length - 1].kind === 'log') {
      this.events.pop();
      if (this._fxCursor > this.events.length) this._fxCursor = this.events.length;
    }
  }

  // Axl's Sickle Storm boost & Bang's Innate: "Look at the top N cards of your deck..."
  // Official FAQ (L747): looking at the top cards of an empty deck sees 0 cards and
  // does NOT trigger Reshuffle (Reshuffle triggers only on draw or Wild Swing).
  peekTopN(player, n) {
    const peeked = [];
    for (let i = 0; i < n && player.deck.length > 0; i++) {
      peeked.push(player.deck.pop());
      if (Array.isArray(player.knownDeckTop) && player.knownDeckTop.length > 0) {
        player.knownDeckTop.pop();
      }
      if (Array.isArray(player.publicKnownDeckTop) && player.publicKnownDeckTop.length > 0) {
        player.publicKnownDeckTop.pop();
      }
    }
    return peeked;
  }

  // Default heuristic arrangement for deck_arrange boosts (Yoga Meditation / Agni's Discipline)
  // when invoked by AI or headless callers without an explicit deckArrange payload.
  chooseDefaultDeckArrange(player, opponent, peeked, spec = {}, afterArrange = null) {
    const dist = opponent ? this.range(player, opponent) : 3;
    const char = CHARACTERS[player.characterKey] || {};
    const gaugeLen = this.gaugeCount(player);
    const normalsMinBonus = char.normalsRangeMinBonus ? (char.normalsRangeMinBonus(player) || 0) : 0;
    const normalsMaxBonus = char.normalsRangeBonus ? (char.normalsRangeBonus(player) || 0) : 0;
    const isCardLiveAtDist = (c) => {
      if (!c) return false;
      if (c.type === 'ultra' && gaugeLen < (c.gaugeCost || 0)) return false;
      if (!c.range) return dist === 1; // Block is live at Range 1
      let minR = c.range[0] + (c.type === 'normal' ? normalsMinBonus : 0);
      let maxR = c.range[1] + (c.type === 'normal' ? normalsMaxBonus : 0);
      if (c.hooks && c.hooks.beforeInteractiveMove && c.hooks.beforeInteractiveMove.kind === 'teleport') {
        const md = Number(c.hooks.beforeInteractiveMove.maxDist) || 0;
        minR = Math.max(1, minR - md);
        maxR += md;
      }
      if (dist >= minR && dist <= maxR) return true;
      // Approximate Before: Close 2 (e.g., Assault, Yoga Mummy)
      if ((c.key === 'assault' || c.key === 'dhalsim_yoga_mummy') && dist > maxR && Math.max(1, dist - 2) >= minR && Math.max(1, dist - 2) <= maxR) {
        return true;
      }
      return false;
    };
    const scoreForHand = (c) => {
      const live = isCardLiveAtDist(c);
      let sc = (c.pow || 0) * 0.3 + (c.spd || 0) * 0.25;
      if (c.type === 'ultra') sc += gaugeLen >= (c.gaugeCost || 0) ? 3.0 : -2.0;
      else if (c.type === 'special') sc += 1.2;
      if (live) sc += 3.0;
      else if (c.type === 'normal' && normalsMinBonus > 0) sc -= 2.5; // Bury bricked Normals (assault, dive, etc.)
      if (!c.range && dist === 1) sc += 2.2; // Block is valuable at Range 1
      return sc;
    };
    const sorted = [...peeked].sort((a, b) => scoreForHand(b) - scoreForHand(a));
    let handUid = null;
    const remaining = [...sorted];
    if ((spec.pickToHand || 0) > 0 && remaining.length > 0) {
      handUid = remaining.shift().uid;
    }
    const willGaugeTop = !!(afterArrange && afterArrange.gaugeTopIfRangeAtLeast && opponent && dist >= afterArrange.gaugeTopIfRangeAtLeast);
    const topUids = [];
    const bottomUids = [];
    if (willGaugeTop && remaining.length > 0) {
      // Put the weakest remaining card on top so it converts into Gauge immediately
      const fodder = remaining.pop();
      topUids.push(fodder.uid);
    }
    for (const c of remaining) {
      const live = isCardLiveAtDist(c);
      const keepOnTop = live || (c.type === 'special') || (c.type === 'ultra' && gaugeLen >= (c.gaugeCost || 0));
      if (keepOnTop) topUids.push(c.uid);
      else bottomUids.push(c.uid);
    }
    return { handUid, topUids, bottomUids };
  }

  // Resolves a deck_arrange boost (Dhalsim's Yoga Meditation & Agni's Discipline):
  // takes `peeked` (already popped via peekTopN), moves optional handUid to hand,
  // places topUids back on top of deck (topUids[0] ends up topmost) and bottomUids
  // on bottom of deck, and applies any afterArrange bonus (e.g. Range 4+ top to Gauge).
  resolveDeckArrange(player, opponent, peeked, spec = {}, choice = null, afterArrange = null, label = 'Deck Arrange') {
    const resolved = choice || this.chooseDefaultDeckArrange(player, opponent, peeked, spec, afterArrange);
    const byUid = new Map(peeked.map(c => [c.uid, c]));
    const used = new Set();
    let addedToHand = null;
    if ((spec.pickToHand || 0) > 0 && peeked.length > 0) {
      const targetUid = (resolved.handUid && byUid.has(resolved.handUid)) ? resolved.handUid : peeked[0].uid;
      addedToHand = byUid.get(targetUid);
      used.add(targetUid);
      player.hand.push(addedToHand);
    }
    const topList = [];
    for (const u of (resolved.topUids || [])) {
      if (byUid.has(u) && !used.has(u)) { topList.push(byUid.get(u)); used.add(u); }
    }
    const bottomList = [];
    for (const u of (resolved.bottomUids || [])) {
      if (byUid.has(u) && !used.has(u)) { bottomList.push(byUid.get(u)); used.add(u); }
    }
    // Any unplaced card defaults to top of deck
    for (const c of peeked) {
      if (!used.has(c.uid)) { topList.push(c); used.add(c.uid); }
    }
    // Push topList in reverse so topList[0] is at deck[deck.length - 1] (topmost)
    if (!Array.isArray(player.knownDeckTop)) player.knownDeckTop = [];
    for (let i = topList.length - 1; i >= 0; i--) {
      player.deck.push(topList[i]);
      player.knownDeckTop.push(topList[i].key);
    }
    // Unshift bottomList so bottomList[0] is at the bottom
    if (!Array.isArray(player.knownDeckBottom)) player.knownDeckBottom = [];
    for (let i = bottomList.length - 1; i >= 0; i--) {
      player.deck.unshift(bottomList[i]);
      player.knownDeckBottom.unshift(bottomList[i].key);
    }
    this.logMsg(
      `${player.name} arranges the top ${peeked.length} cards (${label}): ` +
      `${addedToHand ? `took ${addedToHand.name} to hand, ` : ''}${topList.length} on top, ${bottomList.length} on bottom.`,
      'draw', player.id,
    );
    let gaugedCard = null;
    if (afterArrange && afterArrange.gaugeTopIfRangeAtLeast && opponent && this.range(player, opponent) >= afterArrange.gaugeTopIfRangeAtLeast) {
      gaugedCard = this.addTopDeckToGauge(player, label);
    }
    return { addedToHand, topCount: topList.length, bottomCount: bottomList.length, gaugedCard };
  }

  // Resolves what happens to the cards peekTopN returned: `chosenUid` (or null
  // for "discard all") picks one, `mode` is 'boost'|'strike'|null deciding what
  // to do with it. The other peeked cards are always discarded. Returns
  // `{ struckWith: card|null }` — if mode==='strike', the caller (ui.js) still
  // has to actually run the Strike using that card (via
  // resolveStrikeCardSelection's `{type:'decklook', card}`); this method only
  // handles the deck-look bookkeeping itself, same separation of concerns as
  // every other "resolve a boost, `triggersStrike` tells the caller to follow up
  // with an actual Strike" case already in this codebase (e.g. Focus).
  resolveDeckLookChoice(player, opponent, peekedCards, chosenUid, mode) {
    const chosen = chosenUid ? peekedCards.find(c => c.uid === chosenUid) : null;
    const rest = peekedCards.filter(c => !chosen || c.uid !== chosen.uid);
    for (const c of rest) player.discard.push(c);
    if (rest.length > 0) {
      this.logMsg(`${player.name} discards ${rest.map(c => c.name).join(', ')} (Sickle Storm).`, 'discard', player.id);
    }
    if (!chosen) return { struckWith: null };
    if (mode === 'strike') {
      this.logMsg(`${player.name} will Strike with ${chosen.name} (Sickle Storm).`);
      return { struckWith: chosen };
    }
    if (mode === 'boost') {
      // Reuses playBoost as-is by temporarily making the chosen card look like
      // it's "in hand" (playBoost's very first line is a hand lookup) — it never
      // actually WAS in hand, but playBoost's own splice() call removes it right
      // back out again immediately, so this is a one-tick detour, not a lasting
      // state change. Force cost (if any) is still paid normally from hand/gauge
      // — Axl's own deck only ever contains {0}-cost boosts (see cards.js's
      // GG_NORMALS header comment), so this is always free in practice today,
      // but isn't hardcoded to assume that for whatever a future character's
      // deck-peek card might cost.
      player.hand.push(chosen);
      const need = this.cardBoostForce(chosen);
      // No way to pause mid-resolution and ask the player how to pay a nonzero
      // Force cost here (this whole method is synchronous, not a generator) —
      // a real gap if a future character's deck-peek card ever has boost.force
      // > 0. Axl's own deck never does (see the comment above), so this always
      // resolves correctly today; if `need > 0` ever happens, playBoost's own
      // "incorrect force payment" check below will simply reject it as `!ok`
      // rather than silently doing something wrong.
      const uids = [];
      const res = this.playBoost(player, opponent, chosen.uid, uids, null);
      if (res) res.cannotCancel = true;
      return { struckWith: null, boostResult: res };
    }
    if (mode === 'draw') {
      // Bang's Innate action: "Look at the top 2 cards of your deck, draw 1, and
      // discard the other." Same peek-and-pick machinery, with the picked card going
      // to hand instead of being struck/boosted with.
      player.hand.push(chosen);
      this.logMsg(`${player.name} draws ${chosen.name} from the top of their deck.`, 'draw', player.id);
      return { struckWith: null };
    }
    // mode === null / anything else: chosen card just gets discarded like the rest.
    player.discard.push(chosen);
    this.logMsg(`${player.name} discards ${chosen.name}.`, 'discard', player.id);
    return { struckWith: null };
  }

  // ---------- deck / hand management ----------
  draw(player, n) {
    const drawn = [];
    for (let i = 0; i < n; i++) {
      if (player.deck.length === 0) {
        if (!player.reshuffleUsed && player.discard.length > 0) {
          this.logMsg(`${player.name}'s deck is empty — automatic reshuffle.`, 'reshuffle', player.id);
          player.deck = shuffle(player.discard, this.rng);
          player.discard = [];
          player.reshuffleUsed = true;
          player.knownDeckTop = [];
          player.publicKnownDeckTop = [];
          player.knownDeckBottom = [];
          const autoReshChar = CHARACTERS[player.characterKey];
          if (autoReshChar && autoReshChar.onReshuffle) autoReshChar.onReshuffle(this, player);
          if (!this.silent && typeof EventBus !== 'undefined') {
            EventBus.emit('OnDeckReshuffled', {
              playerId: player.id,
              auto: true,
              reshuffleUsed: true,
              deckCount: player.deck.length,
              discardCount: 0,
            });
          }
        } else if (player.discard.length > 0) {
          // already used the automatic reshuffle
          this.logMsg(`${player.name} has no cards left to draw and no reshuffle left — LOSS.`);
          this.gameOver = true;
          this.winner = this.other(player.id);
          return;
        } else {
          this.logMsg(`${player.name} has no cards anywhere left to draw — LOSS.`);
          this.gameOver = true;
          this.winner = this.other(player.id);
          return;
        }
      }
      if (player.deck.length === 0) continue;
      const card = player.deck.pop();
      player.hand.push(card);
      drawn.push(card);
      if (Array.isArray(player.publicKnownDeckTop) && player.publicKnownDeckTop.length > 0) {
        player.publicKnownDeckTop.pop();
      }
      if (Array.isArray(player.knownDeckTop) && player.knownDeckTop.length > 0) {
        const knownTopKey = player.knownDeckTop.pop();
        if (knownTopKey) {
          player.knownHandKeys.push(knownTopKey);
          if (Array.isArray(player.excludedHandKeys)) {
            const exIdx = player.excludedHandKeys.indexOf(knownTopKey);
            if (exIdx !== -1) player.excludedHandKeys.splice(exIdx, 1);
          }
        }
      } else {
        player.excludedHandKeys = [];
      }
    }
    // "Loud draw" (mirrors the "loud discard" invariant): the human player sees
    // their own drawn cards' names — this is their own deck, not hidden info, so
    // naming them isn't a no-cheating violation. Deliberately NOT done for the
    // opponent's draws (!player.isHuman), which would leak their hand.
    if (drawn.length > 0 && player.isHuman) {
      const prefix = player.name === 'You' ? 'You draw' : `${player.name} draws`;
      this.logMsg(`${prefix}: ${drawn.map(c => c.name).join(', ')}.`, 'draw', player.id);
    }
  }

  // Sagat's Innate/Exceed: "may place your attack face up for +SPD[/+POW]" — sets
  // the per-strike flag `liveStats` reads via CHARACTERS[key].faceUpStatBonus. Set
  // by ui.js at strike-commit time (human or AI), before resolveStrikeSteps runs.
  setFaceUpThisStrike(player, val) {
    player.strikeState.faceUp = !!val;
  }

  // Shuffle a player's discard pile back into their deck. The mechanical core of the
  // once-per-game Reshuffle action below, split out because Hakumen's Exceed ("When
  // you Exceed, shuffle your discard into your deck") does the same thing WITHOUT
  // consuming that once-per-game use, without the Astral Heat trigger, and without
  // the reshuffleUsed gate — so it cannot just call manualReshuffle.
  shuffleDeck(player) {
    shuffle(player.deck, this.rng);
    player.knownDeckTop = [];
    player.publicKnownDeckTop = [];
    player.knownDeckBottom = [];
  }

  shuffleDiscardIntoDeck(player) {
    if (player.discard.length === 0) return 0;
    const n = player.discard.length;
    player.deck = shuffle([...player.deck, ...player.discard], this.rng);
    player.discard = [];
    player.knownDeckTop = [];
    player.publicKnownDeckTop = [];
    player.knownDeckBottom = [];
    this.logMsg(`${player.name} shuffles ${n} card(s) from their discard into their deck.`, 'reshuffle', player.id);
    return n;
  }

  manualReshuffle(player) {
    if (player.reshuffleUsed) return false;
    player.deck = shuffle([...player.deck, ...player.discard], this.rng);
    player.discard = [];
    player.reshuffleUsed = true;
    player.knownDeckTop = [];
    player.publicKnownDeckTop = [];
    player.knownDeckBottom = [];
    this.logMsg(`${player.name} reshuffles their discard into their deck.`, 'reshuffle', player.id);
    if (!this.silent && typeof EventBus !== 'undefined') {
      EventBus.emit('OnDeckReshuffled', {
        playerId: player.id,
        auto: false,
        reshuffleUsed: true,
        deckCount: player.deck.length,
        discardCount: 0,
      });
      EventBus.emit('OnNeutralAction', {
        playerId: player.id,
        kind: 'reshuffle',
      });
    }
    // Season 5 Astral Heat: a BlazBlue fighter's Astral starts out of play entirely
    // and comes to hand instead of the end-of-turn draw on the turn they take the
    // Reshuffle ACTION. Deliberately here and not in draw()'s own empty-deck
    // reshuffle: the rule explicitly excludes automatic reshuffles.
    if (player.astralCard) player._astralPending = true;
    // Nagoriyuki's Innate ("When you Reshuffle, Exceed at end of turn") — a character
    // hook rather than a Season-5-style flag, since the effect is his alone.
    const char = CHARACTERS[player.characterKey];
    if (char && char.onReshuffle) char.onReshuffle(this, player);
    return true;
  }

  // The end-of-turn draw. Split out into its own method because two Season 5
  // mechanics change it: the Astral Heat swap above, and Hakumen's Innate ("After
  // drawing at the end of your turn, add the top card of your deck to your Gauge").
  // Every turn-ending path (ui.js's finishNonStrikeAction/aiFinishNonStrike and both
  // AI-only test harnesses) goes through here instead of calling draw(player, 1).
  endOfTurnDraw(player, opts = {}) {
    if (player.turnState && player.turnState.skipDrawStep) {
      player.turnState.skipDrawStep = false;
      this.logMsg(`${player.name}'s end-of-turn draw step is skipped.`, 'draw', player.id);
    } else if (player._astralPending && player.astralCard) {
      const card = player.astralCard;
      player.astralCard = null;
      player._astralPending = false;
      player.hand.push(card);
      this.logMsg(`${player.name} takes ${card.name} (Astral Heat) into hand instead of drawing.`, 'draw', player.id);
    } else {
      const charDef = CHARACTERS[player.characterKey];
      if (charDef && charDef.endOfTurnDrawChoice && player.exceeded && opts && opts.danDrawBottom) {
        if (player.deck.length === 0) {
          if (!player.reshuffleUsed && player.discard.length > 0) {
            this.logMsg(`${player.name}'s deck is empty — automatic reshuffle.`, 'reshuffle', player.id);
            player.deck = shuffle(player.discard, this.rng);
            player.discard = [];
            player.knownDeckTop = [];
            player.publicKnownDeckTop = [];
            player.knownDeckBottom = [];
            player.reshuffleUsed = true;
            const rChar = CHARACTERS[player.characterKey];
            if (rChar && rChar.onReshuffle) rChar.onReshuffle(this, player);
          }
        }
        if (player.deck.length > 0) {
          const card = player.deck.shift();
          player.hand.push(card);
          if (Array.isArray(player.knownDeckBottom) && player.knownDeckBottom.length > 0) {
            player.knownDeckBottom.shift();
          }
          this.logMsg(`${player.name} draws ${player.isHuman ? card.name : 'a card'} from the bottom of their deck (Saikyo).`, 'draw', player.id);
          if (opts.danDiscardUid) {
            this.discardFromHand(player, opts.danDiscardUid);
          }
        } else {
          this.draw(player, 1);
        }
      } else {
        this.draw(player, 1);
        if (charDef && charDef.endOfTurnDrawChoice && player.exceeded && opts && opts.danDiscardUid) {
          this.discardFromHand(player, opts.danDiscardUid);
        }
      }
    }
    const char = CHARACTERS[player.characterKey];
    if (char && char.onEndOfTurnDraw) char.onEndOfTurnDraw(this, player);
    // "Exceed at end of turn" (Nagoriyuki's Reshuffle trigger) — deferred to here so the
    // Reshuffle turn itself plays out un-Exceeded, exactly as the card text reads.
    if (player.turnState.exceedAtEndOfTurn) {
      player.turnState.exceedAtEndOfTurn = false;
      this.forceExceed(player);
    }
  }

  // ---------- opening-hand mulligan ----------
  // Once per game, before the first turn: set aside any number of opening-hand cards
  // face-down, draw that many new cards, then shuffle the set-aside cards back into the
  // deck. Free, no penalty, no limit on how many can be set aside (0 up to the whole
  // hand). Deliberately NOT built on manualReshuffle — that's the separate once-per-game
  // mid-game "reshuffle your discard into your deck" action; this is a same-count
  // hand-replacement that happens before the game's first turn and doesn't touch the
  // discard pile at all. `setAsideUids` may be empty (keeping the whole hand is legal).
  performMulligan(player, setAsideUids) {
    const uids = setAsideUids || [];
    if (uids.length === 0) {
      this.logMsg(`${player.name} keeps their opening hand.`);
      return;
    }
    const setAside = [];
    for (const uid of uids) {
      const idx = player.hand.findIndex(c => c.uid === uid);
      if (idx !== -1) {
        const [card] = player.hand.splice(idx, 1);
        setAside.push(card);
        this.consumeKnownHandKey(player, card.key);
      }
    }
    // Draw the replacements BEFORE shuffling the set-aside cards back in, so the new
    // draw can't immediately re-deal the exact cards just set aside.
    this.draw(player, setAside.length);
    player.deck = shuffle([...player.deck, ...setAside], this.rng);
    player.knownDeckTop = [];
    player.publicKnownDeckTop = [];
    player.knownDeckBottom = [];
    this.logMsg(`${player.name} mulligans ${setAside.length} card(s): drew ${setAside.length} new, shuffled the rest back into their deck.`, 'draw', player.id);
  }

  consumeKnownHandKey(player, key) {
    if (!player || !Array.isArray(player.knownHandKeys) || player.knownHandKeys.length === 0 || !key) return;
    const idx = player.knownHandKeys.indexOf(key);
    if (idx !== -1) player.knownHandKeys.splice(idx, 1);
  }

  isFatalityCard(card) {
    return !!(card && (card.isFatality || card.type === 'fatality'));
  }

  canSpendForForce(card) {
    return !!card && !this.isFatalityCard(card);
  }

  fatalityThresholdOf(card) {
    return (card && card.fatalityThreshold != null) ? card.fatalityThreshold : 8;
  }

  removeFatalityFromGame(player, card, reason = '') {
    if (!player || !card) return;
    const base = card._baseCard || card;
    if (!Array.isArray(player.removedCards)) player.removedCards = [];
    if (!player.removedCards.some(c => c && c.uid === base.uid)) {
      player.removedCards.push(base);
    }
    if (player.fatalityCard && player.fatalityCard.uid === base.uid) {
      player.fatalityCard = null;
    }
    player.fatalityState = 'removed';
    this.consumeKnownHandKey(player, base.key);
    this.logMsg(`${player.name}'s ${base.name} (Fatality) is removed from the game${reason ? ` (${reason})` : ''}.`, 'seal', player.id);
  }

  checkFatalityUnlock() {
    if (this.gameOver) return [];
    const unlocked = [];
    for (const pid of ['p1', 'p2']) {
      const p = this.P(pid);
      const opp = this.P(this.other(pid));
      if (!p || !opp) continue;
      if (p.exceeded && p.fatalityState === 'set_aside' && p.fatalityCard && opp.life > 0 && opp.life <= this.fatalityThresholdOf(p.fatalityCard)) {
        const card = p.fatalityCard;
        p.fatalityCard = null;
        p.fatalityState = 'in_hand';
        p.hand.push(card);
        if (Array.isArray(p.knownHandKeys) && !p.knownHandKeys.includes(card.key)) {
          p.knownHandKeys.push(card.key);
        }
        const threshold = this.fatalityThresholdOf(card);
        const evt = {
          playerId: p.id,
          targetId: opp.id,
          cardKey: card.key,
          cardName: card.name,
          threshold,
          opponentLife: opp.life,
        };
        if (!Array.isArray(this.finishHimEvents)) this.finishHimEvents = [];
        this.finishHimEvents.push(evt);
        unlocked.push(evt);
        this.logMsg(`FINISH HIM! ${p.name} unlocks ${card.name} (Fatality) to hand! (${opp.name} at ${opp.life}/${opp.maxLife} life)`, 'exceed', p.id);
        this.emitMatchEvent({
          kind: 'finish_him',
          playerId: p.id,
          payload: evt,
          text: `FINISH HIM! ${p.name} unlocks ${card.name}!`,
          isFx: true,
        });
        if (!this.silent && typeof EventBus !== 'undefined') {
          EventBus.emit('OnFatalityUnlocked', evt);
        }
      }
    }
    return unlocked;
  }

  discardFromHand(player, uid) {
    const idx = player.hand.findIndex(c => c.uid === uid);
    if (idx === -1) return null;
    if (this.isFatalityCard(player.hand[idx])) return null;
    const [card] = player.hand.splice(idx, 1);
    player.discard.push(card);
    this.consumeKnownHandKey(player, card.key);
    return card;
  }

  randomDiscardFromHand(player, n) {
    for (let i = 0; i < n; i++) {
      const eligible = [];
      for (let j = 0; j < player.hand.length; j++) {
        if (!this.isFatalityCard(player.hand[j])) eligible.push(j);
      }
      if (eligible.length === 0) break;
      const idx = eligible[Math.floor(this.rng() * eligible.length)];
      const [card] = player.hand.splice(idx, 1);
      player.discard.push(card);
      this.consumeKnownHandKey(player, card.key);
      this.logMsg(`${player.name} discards ${card.name} at random.`, 'discard', player.id);
    }
  }

  // Zangief's Ultimate Atomic Buster: "Hit: You and the opponent discard all
  // cards." Fatalities cannot be discarded by any effect and remain in hand.
  discardAllHand(player) {
    const discardable = player.hand.filter(c => !this.isFatalityCard(c));
    if (discardable.length === 0) return;
    const kept = player.hand.filter(c => this.isFatalityCard(c));
    this.logMsg(`${player.name} discards their hand: ${discardable.map(c => c.name).join(', ')}.`, 'discard', player.id);
    player.discard.push(...discardable);
    player.hand = kept;
    player.knownHandKeys = kept.map(c => c.key);
  }

  // ---------- movement helpers ----------
  clampPos(p) { return Math.max(0, Math.min(BOARD_SIZE - 1, p)); }

  // Pure movement path simulator shared with SimulateStrikePreview.
  // mode: 'advance' | 'close' | 'retreat'
  // Returns { path: number[], endSpace: number, didCrossUp: boolean, wallTruncated: boolean }
  static simulateMovementPath(fromSpace, oppSpace, amount, mode, opts = {}) {
    const n = Math.max(0, amount | 0);
    const blocksPassThrough = !!opts.blocksPassThrough;
    const allowPass = mode === 'advance' && !blocksPassThrough;
    const path = [fromSpace];
    if (n === 0) {
      return { path, endSpace: fromSpace, didCrossUp: false, wallTruncated: false };
    }
    const dirToOpp = fromSpace <= oppSpace ? 1 : -1;
    const dir = mode === 'retreat' ? -dirToOpp : dirToOpp;
    let pos = fromSpace;
    let remaining = n;
    let didCrossUp = false;
    let wallTruncated = false;

    while (remaining > 0) {
      const next = pos + dir;
      if (next < 0 || next >= BOARD_SIZE) {
        wallTruncated = true;
        break;
      }
      if (next === oppSpace && mode !== 'retreat') {
        if (!allowPass) {
          // Close stops adjacent; wall/pass-block also stops adjacent
          break;
        }
        const landing = next + dir;
        if (landing < 0 || landing >= BOARD_SIZE) {
          wallTruncated = true;
          break;
        }
        pos = landing;
        didCrossUp = true;
        path.push(pos);
        remaining -= 1;
        continue;
      }
      pos = next;
      path.push(pos);
      remaining -= 1;
    }

    return { path, endSpace: pos, didCrossUp, wallTruncated };
  }

  // Advance: move toward opponent, may pass through/switch sides. amount = max spaces.
  // `forced` = "this is the opponent Pulling the mover, not the mover moving under
  // their own power". Pull is implemented as an advance of the TARGET (pushToward /
  // pullTowardWithoutPassing below), so without this flag every self-movement
  // restriction — Iron Tager's cap, Jin's/Nu-13's "the opponent cannot move" — would
  // wrongly apply to being Pulled as well, which both of those cards' own text (and
  // cappedSelfMove's own comment) explicitly says it must not.
  opponentBlocksPassThrough(opponent) {
    if (!opponent) return false;
    if (opponent.strikeState && opponent.strikeState.blocksOpponentPassThrough) return true;
    if (Array.isArray(opponent.boostsInPlay) && opponent.boostsInPlay.some(b => b && b.card && b.card.boost && b.card.boost.blocksOpponentPassThrough)) return true;
    return false;
  }

  advanceSelf(mover, opponent, amount, allowPass, forced) {
    if (!forced) amount = this.cappedSelfMove(mover, amount); // Iron Tager's "move only 2 instead"
    const beforePos = mover.pos;
    const beforeSide = opponent ? (mover.pos < opponent.pos) : false;
    const mode = allowPass ? 'advance' : 'close';
    const blocksPass = this.opponentBlocksPassThrough(opponent);
    let effAmount = amount;
    if (!forced && effAmount > 0 && this.usesWhirlwind(mover) && mover.whirlwindPos != null && !mover._tailwindUsedThisAction && mover._tailwindOptOut !== true) {
      const probe = Engine.simulateMovementPath(mover.pos, opponent.pos, effAmount, mode, { blocksPassThrough: blocksPass });
      if (this.pathEntersOrCrosses(probe.path, mover.whirlwindPos)) {
        mover._tailwindUsedThisAction = true;
        effAmount += 1;
        if (mover.exceeded && mover._inStrike && mover.strikeState) {
          mover.strikeState.tailwindPowBonus = (mover.strikeState.tailwindPowBonus || 0) + 1;
        }
        this.logMsg(`${mover.name}'s Tailwind extends movement by 1${mover.exceeded && mover._inStrike ? ' (+1 POW)' : ''}!`, 'move', mover.id);
      }
    }
    const res = Engine.simulateMovementPath(mover.pos, opponent.pos, effAmount, mode, {
      blocksPassThrough: blocksPass,
    });
    mover.pos = res.endSpace;
    if (!forced && mover.pos !== beforePos) {
      if (mover.strikeState) mover.strikeState.movedThisStrike = true;
      if (mover.turnState) mover.turnState.spacesMovedThisTurn = (mover.turnState.spacesMovedThisTurn || 0) + Math.abs(mover.pos - beforePos);
    }
    if (!forced && allowPass && opponent && beforeSide !== (mover.pos < opponent.pos)) {
      if (mover.strikeState) mover.strikeState.movedPastOpponent = true;
      const char = CHARACTERS[mover.characterKey];
      if (char && char.onPassThroughOpponent) char.onPassThroughOpponent(this, mover, opponent);
    }
    if (res.path && res.path.length > 1) {
      const entered = res.path.slice(1);
      this.triggerPoisonCloudAlongPath(mover, entered);
      this.triggerMineAlongPath(mover, entered);
      this.triggerMookAlongPath(mover, entered);
      this.triggerGalsiaAlongPath(mover, entered);
    }
  }

  // Close: like advance but stops at range 1, never passes.
  closeSelf(mover, opponent, amount) {
    this.advanceSelf(mover, opponent, amount, false);
  }

  retreatSelf(mover, opponent, amount) {
    amount = this.cappedSelfMove(mover, amount); // Iron Tager's "move only 2 instead"
    const mChar = mover && CHARACTERS[mover.characterKey];
    const atCorner = mover && opponent && ((mover.pos === 0 && mover.pos < opponent.pos) || (mover.pos === BOARD_SIZE - 1 && mover.pos > opponent.pos));
    if (mChar && mChar.exceedCornerVault && mover.exceeded && atCorner && amount > 0) {
      if (this._inStrike && mover.strikeState) mover.strikeState.retreatedThisStrike = true;
      this.advanceSelf(mover, opponent, 3, true);
      this.logMsg(`${mover.name} vaults off the corner (Jetpack Overdrive)!`, 'move', mover.id);
      return;
    }
    const beforePos = mover.pos;
    const res = Engine.simulateMovementPath(mover.pos, opponent.pos, amount, 'retreat');
    mover.pos = res.endSpace;
    if (mover.pos !== beforePos) {
      if (mover.strikeState) {
        mover.strikeState.movedThisStrike = true;
        mover.strikeState.retreatedThisStrike = true;
      }
      if (mover.turnState) mover.turnState.spacesMovedThisTurn = (mover.turnState.spacesMovedThisTurn || 0) + Math.abs(mover.pos - beforePos);
    }
    if (res.path && res.path.length > 1) {
      const entered = res.path.slice(1);
      this.triggerPoisonCloudAlongPath(mover, entered);
      this.triggerMineAlongPath(mover, entered);
      this.triggerMookAlongPath(mover, entered);
      this.triggerGalsiaAlongPath(mover, entered);
    }
  }

  // Unoccupied spaces within `maxDist` arithmetic spaces of `player.pos` (counting occupied spaces).
  getTeleportSpaces(player, opponent, maxDist) {
    const out = [];
    for (let s = 0; s < BOARD_SIZE; s++) {
      if (opponent && s === opponent.pos) continue;
      if (Math.abs(s - player.pos) <= maxDist) out.push(s);
    }
    return out;
  }

  // Unique reachable landing spaces for "Advance min..max" (respecting pass-through block, Tailwind & caps).
  getAdvanceSpaces(player, opponent, minSteps = 0, maxSteps = 3) {
    const cappedMax = this.cappedSelfMove(player, maxSteps, true);
    const hasTailwind = !!(this.usesWhirlwind(player) && player.whirlwindPos != null && !player._tailwindUsedThisAction);
    const spaces = [];
    const stepBySpace = {};
    const seen = new Set();
    const lo = Math.max(0, minSteps | 0);
    const hi = Math.max(lo, cappedMax | 0);
    for (let st = lo; st <= hi; st++) {
      let effSt = st;
      if (st > 0 && hasTailwind) {
        const probe = Engine.simulateMovementPath(player.pos, opponent.pos, st, 'advance', {
          blocksPassThrough: this.opponentBlocksPassThrough(opponent),
        });
        if (this.pathEntersOrCrosses(probe.path, player.whirlwindPos)) effSt = st + 1;
      }
      const res = effSt === 0
        ? { endSpace: player.pos }
        : Engine.simulateMovementPath(player.pos, opponent.pos, effSt, 'advance', {
          blocksPassThrough: this.opponentBlocksPassThrough(opponent),
        });
      if (!seen.has(res.endSpace)) {
        seen.add(res.endSpace);
        spaces.push(res.endSpace);
        stepBySpace[res.endSpace] = st;
      }
    }
    return { spaces, stepBySpace };
  }

  // Unique reachable landing spaces for "Retreat min..max" (respecting caps and arena edge).
  getRetreatSpaces(player, opponent, minSteps = 1, maxSteps = 2) {
    const cappedMax = this.cappedSelfMove(player, maxSteps, true);
    const spaces = [];
    const stepBySpace = {};
    const seen = new Set();
    const lo = Math.max(0, Math.min(minSteps | 0, cappedMax | 0));
    const hi = Math.max(lo, cappedMax | 0);
    for (let st = lo; st <= hi; st++) {
      const res = st === 0
        ? { endSpace: player.pos }
        : Engine.simulateMovementPath(player.pos, opponent.pos, st, 'retreat');
      if (!seen.has(res.endSpace)) {
        seen.add(res.endSpace);
        spaces.push(res.endSpace);
        stepBySpace[res.endSpace] = st;
      }
    }
    return { spaces, stepBySpace };
  }

  // Unique reachable spaces for "Move up to maxSteps" (Retreat 0..max or Advance 0..max).
  getSelfMoveSpaces(player, opponent, minSteps = 0, maxSteps = 2) {
    const cappedMax = this.cappedSelfMove(player, maxSteps, true);
    const spaces = [];
    const moveBySpace = {};
    const seen = new Set();
    const add = (pos, info) => {
      if (pos < 0 || pos >= BOARD_SIZE || (opponent && pos === opponent.pos)) return;
      if (!seen.has(pos)) {
        seen.add(pos);
        spaces.push(pos);
        moveBySpace[pos] = info;
      }
    };
    if (minSteps <= 0) add(player.pos, { dir: 'stay', steps: 0 });
    for (let st = Math.max(1, minSteps); st <= cappedMax; st++) {
      const adv = Engine.simulateMovementPath(player.pos, opponent.pos, st, 'advance', {
        blocksPassThrough: this.opponentBlocksPassThrough(opponent),
      });
      add(adv.endSpace, { dir: 'advance', steps: st });
      const ret = Engine.simulateMovementPath(player.pos, opponent.pos, st, 'retreat');
      add(ret.endSpace, { dir: 'retreat', steps: st });
    }
    spaces.sort((a, b) => a - b);
    return { spaces, moveBySpace };
  }

  chooseDefaultTeleportSpace(player, opponent, spaces, card = null) {
    if (!spaces || spaces.length === 0) return player.pos;
    let best = spaces[0];
    let bestScore = -Infinity;
    for (const s of spaces) {
      const d = opponent ? Math.abs(s - opponent.pos) : 3;
      let sc = (s === 0 || s === BOARD_SIZE - 1) ? -1.2 : 0.4 * (1 - Math.abs(s - 4) / 4);
      if (card && card.range) {
        if (d >= card.range[0] && d <= card.range[1]) sc += 5.0;
        else sc -= Math.abs(d - card.range[0]);
      } else {
        // Default neutral spacing preference: Range 3-4 for zoners, Range 2 otherwise
        const char = CHARACTERS[player.characterKey] || {};
        const targetD = (char.normalsRangeMinBonus || char.normalsRangeBonus) ? 3.5 : 2;
        sc -= Math.abs(d - targetD) * 0.7;
      }
      if (sc > bestScore) { bestScore = sc; best = s; }
    }
    return best;
  }

  getAdjacentEmptySpaces(player, opponent) {
    if (!opponent) return [];
    const out = [];
    for (const sp of [opponent.pos - 1, opponent.pos + 1]) {
      if (sp >= 0 && sp < BOARD_SIZE && sp !== opponent.pos && (!player || sp !== player.pos)) {
        out.push(sp);
      }
    }
    return out;
  }

  chooseDefaultAdjacentTeleportSpace(player, opponent, spaces, card = null, preferCrossUpDraw = false) {
    const list = (spaces && spaces.length) ? spaces : this.getAdjacentEmptySpaces(player, opponent);
    if (!list.length) return player.pos;
    let best = list[0];
    let bestScore = -Infinity;
    for (const s of list) {
      let sc = (s === 0 || s === BOARD_SIZE - 1) ? -1.2 : 0.6 * (1 - Math.abs(s - 4) / 4);
      if (preferCrossUpDraw && opponent) {
        const crossed = (player.pos < opponent.pos && s > opponent.pos) || (player.pos > opponent.pos && s < opponent.pos);
        if (crossed) sc += 4.0;
      }
      if (card && card.range && opponent) {
        const d = Math.abs(s - opponent.pos);
        if (d >= card.range[0] && d <= card.range[1]) sc += 3.0;
      }
      if (sc > bestScore) { bestScore = sc; best = s; }
    }
    return best;
  }

  placeSelf(mover, opponent, targetPos, why) {
    if (!Number.isInteger(targetPos) || targetPos < 0 || targetPos >= BOARD_SIZE) return false;
    if (opponent && targetPos === opponent.pos) return false;
    const beforePos = mover.pos;
    mover.pos = targetPos;
    if (mover.pos !== beforePos) {
      if (mover.turnState) mover.turnState.spacesMovedThisTurn = (mover.turnState.spacesMovedThisTurn || 0) + Math.abs(mover.pos - beforePos);
      this.logMsg(`${mover.name} teleports to space ${targetPos + 1}${why ? ` (${why})` : ''}.`, 'move', mover.id);
      this.triggerPoisonCloudAt(mover, mover.pos, 'entered Poison Cloud');
      this.triggerMineAt(mover, mover.pos, 'entered Mine');
      this.triggerMookAt(mover, mover.pos, 'entered Syndicate Mook');
      this.triggerGalsiaAt(mover, mover.pos, 'entered Galsia');
    }
    return mover.pos !== beforePos;
  }

  // ---- PAID movement (the "Move" action) ----
  // Passing through the opponent's space costs 2 Force for that one space (or 1 Force
  // when `mover`'s character grants `freePassThroughMove`, e.g., Blanka's Lightning Beast);
  // all other space-transitions cost 1 Force. Free card-effect movement (advanceSelf/closeSelf/
  // retreatSelf above) does NOT have this extra pass cost, per the rulebook clarification.
  simulateAdvance(fromPos, oppPos, requestedSpaces, mover = null) {
    const char = mover ? CHARACTERS[mover.characterKey] : null;
    const freePass = !!(char && char.freePassThroughMove && char.freePassThroughMove(mover));
    const dir = fromPos <= oppPos ? 1 : -1;
    let pos = fromPos, spacesLeft = requestedSpaces, force = 0;
    while (spacesLeft > 0) {
      const next = pos + dir;
      if (next < 0 || next > BOARD_SIZE - 1) break;
      if (next === oppPos) {
        const landing = next + dir;
        if (landing < 0 || landing > BOARD_SIZE - 1) break;
        pos = landing; force += freePass ? 1 : 2; spacesLeft -= 1;
      } else { pos = next; force += 1; spacesLeft -= 1; }
    }
    return { pos, force };
  }

  // ---- Observable-behaviour log (opponent modelling, see ai.js's handLikelihood) ----
  // A short, rolling record of the PUBLICLY VISIBLE things a player chose to do. This
  // is not hidden information by any reading of it — anyone sitting at the table watches
  // their opponent walk to Range 4 and decline an exchange. The AI's hand sampler was
  // previously a uniform draw over everything not visibly out of the opponent's deck,
  // and nothing the opponent DID ever updated it; a human who has seen you retreat
  // twice and pass knows a great deal more than that.
  // Capped at the last few entries: the point is a read on the CURRENT hand, and a hand
  // from eight turns ago has been drawn and discarded past.
  recordObservation(player, obs) {
    if (!player) return;
    if (!player.aiObs) player.aiObs = [];
    this._obsSeq = (this._obsSeq || 0) + 1;
    if (obs && typeof obs === 'object') {
      obs._seq = this._obsSeq;
      if (!obs._board && this.players && (player.id === 'p1' || player.id === 'p2')) {
        const otherP = this.players[player.id === 'p1' ? 'p2' : 'p1'];
        obs._board = {
          dist: otherP ? Math.abs(player.pos - otherP.pos) : undefined,
          oppGaugeCount: this.gaugeCount ? this.gaugeCount(player) : (player.gauge ? player.gauge.length : 0),
          oppExceeded: !!player.exceeded,
          oppPos: player.pos,
          ourPos: otherP ? otherP.pos : undefined,
          oppFuhaCount: player.fuhaCards ? player.fuhaCards.length : 0,
        };
      }
    }
    player.aiObs.push(obs);
    if (player.aiObs.length > 6) player.aiObs.shift();
  }

  advanceSelfPaid(mover, opponent, requestedSpaces) {
    const allowed = this.cappedSelfMove(mover, requestedSpaces);
    if (allowed <= 0) { mover._lastPaidMoveCrossed = false; return 0; }
    const beforePos = mover.pos;
    const beforeSide = mover.pos < opponent.pos;
    const { pos, force } = this.simulateAdvance(mover.pos, opponent.pos, allowed, mover);
    mover.pos = pos;
    const crossed = beforeSide !== (mover.pos < opponent.pos);
    mover._lastPaidMoveCrossed = crossed;
    if (crossed) {
      const char = CHARACTERS[mover.characterKey];
      if (char && char.onPassThroughOpponent) char.onPassThroughOpponent(this, mover, opponent);
    }
    this.recordObservation(mover, {
      type: 'move',
      fromDist: Math.abs(beforePos - opponent.pos),
      dist: Math.abs(pos - opponent.pos),
      forceSpent: force,
    });
    if (force >= 1 && CHARACTERS[mover.characterKey]?.hasKunai) {
      this.gainKunai(mover, 1, 'Shinobi Footwork');
    }
    if (pos !== beforePos) {
      if (mover.turnState) mover.turnState.spacesMovedThisTurn = (mover.turnState.spacesMovedThisTurn || 0) + Math.abs(pos - beforePos);
      const stepDir = pos > beforePos ? 1 : -1;
      const entered = [];
      for (let s = beforePos + stepDir; stepDir > 0 ? s <= pos : s >= pos; s += stepDir) {
        if (s !== opponent.pos) entered.push(s);
      }
      this.triggerPoisonCloudAlongPath(mover, entered);
      this.triggerMineAlongPath(mover, entered);
      this.triggerMookAlongPath(mover, entered);
      this.triggerGalsiaAlongPath(mover, entered);
    }
    return force;
  }

  retreatSelfPaid(mover, opponent, requestedSpaces) {
    const allowed = this.cappedSelfMove(mover, requestedSpaces);
    mover._lastPaidMoveCrossed = false;
    if (allowed <= 0) return 0;
    const beforePos = mover.pos;
    const dir = mover.pos <= opponent.pos ? -1 : 1;
    const target = this.clampPos(mover.pos + dir * allowed);
    const force = Math.abs(target - mover.pos);
    mover.pos = target;
    this.recordObservation(mover, {
      type: 'move',
      fromDist: Math.abs(beforePos - opponent.pos),
      dist: Math.abs(target - opponent.pos),
      forceSpent: force,
    });
    if (force >= 1 && CHARACTERS[mover.characterKey]?.hasKunai) {
      this.gainKunai(mover, 1, 'Shinobi Footwork');
    }
    if (target !== beforePos) {
      if (mover.turnState) mover.turnState.spacesMovedThisTurn = (mover.turnState.spacesMovedThisTurn || 0) + Math.abs(target - beforePos);
      const entered = [];
      for (let s = beforePos + dir; dir > 0 ? s <= target : s >= target; s += dir) {
        entered.push(s);
      }
      this.triggerPoisonCloudAlongPath(mover, entered);
      this.triggerMineAlongPath(mover, entered);
      this.triggerMookAlongPath(mover, entered);
      this.triggerGalsiaAlongPath(mover, entered);
    }
    return force;
  }

  // Max spaces worth pursuing in a direction from the CURRENT state (for capping UI force selection
  // so the player physically cannot overspend Force beyond what's useful).
  // The paid Move action only ever offers Advance/Retreat (see the "Close removed from
  // Move" note where these lived before) — a paid "Close" direction was provably a
  // strict, degenerate subset of Advance: `simulateClose` and `simulateAdvance` computed
  // the exact same position and Force cost in every case where the requested spaces
  // didn't reach/cross the opponent, and Advance additionally supports actually crossing
  // (at extra Force) where Close simply refused. A player who wants to stop at range 1
  // gets identical cost and position by choosing Advance for that many spaces — Close
  // added a second UI button with zero reachable outcome Advance didn't already cover,
  // so it was removed rather than kept as a redundant third choice. (This is unrelated
  // to card-text "Close" — e.g. Ken's Innate action, Ryu's Shoryuken's Critical "Before:
  // Close 1" — which is FREE movement via `closeSelf`/`advanceSelf`, not this PAID
  // Move-action path, and is untouched: those are meaningful rules distinctions on
  // specific cards, not a redundant player-facing choice.)
  maxUsefulSpaces(mover, opponent, mode) {
    let n = 0;
    if (mode === 'advance') {
      for (let s = 1; s <= 8; s++) {
        const sim = this.simulateAdvance(mover.pos, opponent.pos, s, mover);
        if (sim.pos === mover.pos && s > 1) break;
        n = s;
        const check = this.simulateAdvance(mover.pos, opponent.pos, s + 1, mover);
        if (check.pos === sim.pos) break;
      }
    } else if (mode === 'retreat') {
      n = Math.abs(this.clampPos(mover.pos + (mover.pos <= opponent.pos ? -8 : 8)) - mover.pos);
    }
    return this.cappedSelfMove(mover, n, true);
  }

  // Iron Tager's Spark Bolt boost: "You cannot be Pushed or Pulled" (the boost's
  // `movementImmuneGrant` flag). Unlike Focus (`movementImmune`, a per-Strike property
  // of the attack card being resolved) this is a continuous boost, so it is read off
  // boostsInPlay and lasts as long as the boost does. Both are the same question at
  // every call site, so they share one check.
  isPushPullImmune(target, source = null) {
    if (target.strikeState.focusActive) return `${target.name}'s Focus prevents them from being moved.`;
    const tChar = target && CHARACTERS[target.characterKey];
    if (tChar && tChar.normalPushPullImmune && this._inStrike && source && source.id) {
      const resolving = this._resolvingCards && this._resolvingCards[source.id];
      const atkDist = this.attackRange(source, target, resolving);
      if (resolving && atkDist === 1) {
        return `${target.name} cannot be Pushed or Pulled by Range 1 Attacks (${tChar.name}).`;
      }
    }
    for (const b of target.boostsInPlay) {
      if (b.card.boost && b.card.boost.movementImmune) {
        return `${target.name} cannot be Pushed or Pulled (${b.card.name}).`;
      }
    }
    return null;
  }

  pushAway(target, source, amount) {
    if (this._inStrike && amount > 0 && source && source.characterKey) {
      const srcChar = CHARACTERS[source.characterKey];
      const resolving = this._resolvingCards && this._resolvingCards[source.id];
      if (srcChar && srcChar.specialHitBonusMoveTowardEdge && resolving && (resolving.type === 'special' || resolving.type === 'ultra')) {
        const pushDir = source.pos <= target.pos ? 1 : -1;
        const baseLand = this.clampPos(target.pos + pushDir * amount);
        if ((pushDir > 0 && baseLand > 4) || (pushDir < 0 && baseLand < 4)) {
          amount += srcChar.specialHitBonusMoveTowardEdge;
        }
      }
    }
    const immune = this.isPushPullImmune(target, source);
    let actualMoved = 0;
    let rawPos = target.pos;
    if (immune) {
      this.logMsg(immune);
    } else {
      const beforePos = target.pos;
      const dir = source.pos <= target.pos ? 1 : -1;
      rawPos = target.pos + dir * amount;
      target.pos = this.clampPos(rawPos);
      actualMoved = Math.abs(target.pos - beforePos);
      if (target.pos !== beforePos) {
        const entered = [];
        for (let s = beforePos + dir; dir > 0 ? s <= target.pos : s >= target.pos; s += dir) {
          entered.push(s);
        }
        this.triggerPoisonCloudAlongPath(target, entered);
        this.triggerMineAlongPath(target, entered);
        this.triggerMookAlongPath(target, entered);
        this.triggerGalsiaAlongPath(target, entered);
      }
      if ((rawPos < 0 || rawPos > BOARD_SIZE - 1) && this._inStrike && source && source.characterKey) {
        const srcChar = CHARACTERS[source.characterKey];
        if (srcChar && srcChar.edgePushLifeLoss && source.strikeState && !source.strikeState.edgePushTriggeredThisStrike && target.life > 0 && !this.gameOver) {
          source.strikeState.edgePushTriggeredThisStrike = true;
          this.loseLife(target, srcChar.edgePushLifeLoss, `${source.name}'s Edge of the Dohyo`);
        }
      }
      if (this._inStrike && !this.silent && amount > 0) {
        const isWallSlam = rawPos < 0 || rawPos > BOARD_SIZE - 1;
        if (actualMoved > 0 || isWallSlam) {
          if (!this._strikeStepTelemetry) this._strikeStepTelemetry = {};
          this._strikeStepTelemetry.repositioned = {
            targetId: target.id,
            kind: this._activeMoveTelemetryKind || 'push',
            spacesMoved: actualMoved,
            requestedSpaces: amount,
          };
          if (isWallSlam) {
            this._strikeStepTelemetry.wallSlammed = {
              targetId: target.id,
              edgeSpace: rawPos < 0 ? 0 : BOARD_SIZE - 1,
              excessSpaces: rawPos < 0 ? -rawPos : rawPos - (BOARD_SIZE - 1),
            };
          }
        }
      }
      if (this._inStrike && amount > 0 && source && source.characterKey && Array.isArray(source.boostsInPlay) && source.boostsInPlay.length > 0 && source.strikeState && !source.strikeState.pushPullBoostLifeLossTriggered && target.life > 0 && !this.gameOver) {
        const srcChar = CHARACTERS[source.characterKey];
        const loss = srcChar && typeof srcChar.pushPullBoostLifeLoss === 'function'
          ? srcChar.pushPullBoostLifeLoss(source)
          : (srcChar && typeof srcChar.pushPullBoostLifeLoss === 'number' ? srcChar.pushPullBoostLifeLoss : 0);
        if (loss > 0) {
          source.strikeState.pushPullBoostLifeLossTriggered = true;
          this.loseLife(target, loss, `${source.name}'s Aegis Reflector`);
        }
      }
      if (this._inStrike && amount > 0 && source && source.characterKey && target.life > 0 && !this.gameOver) {
        const srcChar = CHARACTERS[source.characterKey];
        if (srcChar && srcChar.pushDrawCards && source.strikeState && !source.strikeState.pushDrawTriggeredThisStrike) {
          source.strikeState.pushDrawTriggeredThisStrike = true;
          this.draw(source, srcChar.pushDrawCards);
          this.logMsg(`${source.name} draws ${srcChar.pushDrawCards} (${srcChar.name}).`, 'draw', source.id);
        }
      }
    }
    if (this._inStrike && source && source.exceeded && source.characterKey && amount > 0 && (immune || actualMoved < amount)) {
      const srcChar = CHARACTERS[source.characterKey];
      if (srcChar && srcChar.shortPushLifeLoss && source.strikeState && !source.strikeState.shortPushTriggeredThisStrike && target.life > 0 && !this.gameOver) {
        source.strikeState.shortPushTriggeredThisStrike = true;
        this.loseLife(target, srcChar.shortPushLifeLoss, `${source.name}'s Thunder God`);
      }
    }
  }

  // "Move up to N" self-movement effects that aren't core strategic decisions (e.g.
  // Metsu Hadoken's After, One Inch Punch's boost) — auto-resolve to the max amount
  // toward the opponent, per the conscious scope decision documented in cards.js's
  // header comment (avoids a UI pause for a low-stakes choice).
  moveChoice(mover, amount) {
    const opp = this.P(this.other(mover.id));
    this.advanceSelf(mover, opp, amount, true);
  }

  // Dive's Tech: discard one of the opponent's active continuous boosts. `targetUid`
  // (the card.uid of a specific boostsInPlay entry) lets the caller choose WHICH one
  // when 2+ are active — a player can genuinely have multiple continuous boosts in
  // play at once (nothing here auto-replaces an older one when a new one is played;
  // each just persists until consumed by that player's own next Strike or an expiry
  // clause), so "target a specific boost" is a real choice, not just theoretical.
  // Falls back to the most-recently-played one if no (or an unmatched) targetUid is
  // given — safe default for the common 0-or-1-boost case, where there's nothing to
  // actually choose between.
  discardOpponentContinuousBoost(opponent, targetUid) {
    if (opponent.boostsInPlay.length === 0) return;
    let idx = opponent.boostsInPlay.length - 1;
    if (targetUid) {
      const found = opponent.boostsInPlay.findIndex(b => b.card.uid === targetUid);
      if (found !== -1) idx = found;
    }
    const [b] = opponent.boostsInPlay.splice(idx, 1);
    const owner = this.P(b.ownerId || opponent.id);
    owner.discard.push(b.card);
    this.logMsg(`${opponent.name}'s ${b.card.name} boost is discarded.`, 'discard', opponent.id);
  }

  discardAllContinuousBoosts(player, opponent) {
    for (const p of [opponent, player]) {
      if (!p) continue;
      while (p.boostsInPlay.length > 0) {
        const [b] = p.boostsInPlay.splice(0, 1);
        const owner = this.P(b.ownerId || p.id);
        owner.discard.push(b.card);
        this.logMsg(`${p.name}'s ${b.card.name} boost is discarded.`, 'boost', p.id);
      }
    }
  }

  // GG Dive (Ukemi): "Discard a Continuous Boost in play" — allows targeting
  // either player's boostsInPlay. Defaults to opponent's latest boost first, then
  // player's own latest boost if opponent has none.
  discardContinuousBoostInPlay(player, opponent, targetUid) {
    if (targetUid) {
      const oppIdx = opponent.boostsInPlay.findIndex(b => b.card.uid === targetUid);
      if (oppIdx !== -1) {
        const [b] = opponent.boostsInPlay.splice(oppIdx, 1);
        const owner = this.P(b.ownerId || opponent.id);
        owner.discard.push(b.card);
        this.logMsg(`${opponent.name}'s ${b.card.name} boost is discarded.`, 'discard', opponent.id);
        return;
      }
      const ownIdx = player.boostsInPlay.findIndex(b => b.card.uid === targetUid);
      if (ownIdx !== -1) {
        const [b] = player.boostsInPlay.splice(ownIdx, 1);
        const owner = this.P(b.ownerId || player.id);
        owner.discard.push(b.card);
        this.logMsg(`${player.name}'s ${b.card.name} boost is discarded.`, 'discard', player.id);
        return;
      }
    }
    if (opponent.boostsInPlay.length > 0) {
      const [b] = opponent.boostsInPlay.splice(opponent.boostsInPlay.length - 1, 1);
      const owner = this.P(b.ownerId || opponent.id);
      owner.discard.push(b.card);
      this.logMsg(`${opponent.name}'s ${b.card.name} boost is discarded.`, 'discard', opponent.id);
    } else if (player.boostsInPlay.length > 0) {
      const [b] = player.boostsInPlay.splice(player.boostsInPlay.length - 1, 1);
      const owner = this.P(b.ownerId || player.id);
      owner.discard.push(b.card);
      this.logMsg(`${player.name}'s ${b.card.name} boost is discarded.`, 'discard', player.id);
    }
  }

  // Bang's Shuriken boost: "Return a Continuous Boost from play to its owner's hand."
  bounceContinuousBoostInPlay(player, opponent, targetUid) {
    if (targetUid) {
      const oppIdx = opponent ? opponent.boostsInPlay.findIndex(b => b.card.uid === targetUid) : -1;
      if (oppIdx !== -1) {
        const [b] = opponent.boostsInPlay.splice(oppIdx, 1);
        const owner = this.P(b.ownerId || opponent.id);
        owner.hand.push(b.card);
        this.logMsg(`${opponent.name}'s ${b.card.name} boost returns to ${owner.name}'s hand.`, 'boost', opponent.id);
        return;
      }
      const ownIdx = player.boostsInPlay.findIndex(b => b.card.uid === targetUid);
      if (ownIdx !== -1) {
        const [b] = player.boostsInPlay.splice(ownIdx, 1);
        const owner = this.P(b.ownerId || player.id);
        owner.hand.push(b.card);
        this.logMsg(`${player.name}'s ${b.card.name} boost returns to ${owner.name}'s hand.`, 'boost', player.id);
        return;
      }
    }
    if (opponent && opponent.boostsInPlay.length > 0) {
      const [b] = opponent.boostsInPlay.splice(opponent.boostsInPlay.length - 1, 1);
      const owner = this.P(b.ownerId || opponent.id);
      owner.hand.push(b.card);
      this.logMsg(`${opponent.name}'s ${b.card.name} boost returns to ${owner.name}'s hand.`, 'boost', opponent.id);
    } else if (player.boostsInPlay.length > 0) {
      const [b] = player.boostsInPlay.splice(player.boostsInPlay.length - 1, 1);
      const owner = this.P(b.ownerId || player.id);
      owner.hand.push(b.card);
      this.logMsg(`${player.name}'s ${b.card.name} boost returns to ${owner.name}'s hand.`, 'boost', player.id);
    }
  }

  // Axl's One Vision boost: "Action: Discard this from play and take 3
  // actions." A per-turn action (like Prepare/Move/Boost/etc.) generically
  // available whenever ANY of a player's own boostsInPlay has
  // `card.boost.grantsBurstAction` (see render.js's actionButtons(), which
  // shows a button for it the same data-driven way) — not hardcoded to Axl or
  // to One Vision by key. Discards that specific boost entry and grants its
  // `extraActions` count; ui.js's finishNonStrikeAction/aiFinishNonStrike
  // check `player.extraActionsRemaining` afterward and loop the SAME player
  // back to choosing another action instead of passing the turn, once per
  // remaining count.
  useBurstAction(player, boostUid) {
    const idx = player.boostsInPlay.findIndex(b => b.card.uid === boostUid && b.card.boost && b.card.boost.grantsBurstAction);
    if (idx === -1) return false;
    const [entry] = player.boostsInPlay.splice(idx, 1);
    const owner = this.P(entry.ownerId || player.id);
    owner.discard.push(entry.card);
    const extra = entry.card.boost.grantsBurstAction.extraActions || 0;
    player.extraActionsRemaining = (player.extraActionsRemaining || 0) + extra;
    this.logMsg(`${player.name} discards ${entry.card.name} from play to take ${extra} extra actions.`, 'action', player.id);
    return true;
  }

  range(a, b) { return Math.abs(a.pos - b.pos); }

  // "Advance as far as possible" (Cammy's Gyro Drive Smasher) — reuses advanceSelf
  // with an amount guaranteed to exceed the board's longest possible distance;
  // advanceSelf's own edge-clamping/jump-over logic naturally caps the real result,
  // so no new movement primitive is actually needed, just this thin named wrapper
  // (keeps BOARD_SIZE-derived magic numbers out of cards.js).
  advanceAsFarAsPossible(mover, opponent) {
    this.advanceSelf(mover, opponent, BOARD_SIZE, true);
  }

  // "At the edge of the arena" (Cammy's Razor's Edge Slicer) — kept as an engine
  // method rather than inlined in a cards.js hook so BOARD_SIZE stays owned by
  // engine.js, matching every other board-geometry concern in this codebase.
  isAtEdge(player) { return player.pos === 0 || player.pos === BOARD_SIZE - 1; }

  // ---------- Eddie (Zato-1's token) ----------
  // Eddie is a board position owned by a player, not a character: he never moves on
  // his own, never blocks anyone, and is only ever placed or removed by card text.
  // Everything below is data-driven off CHARACTERS[key].usesEddie, so no other code
  // path has to know Zato-1 exists.
  usesEddie(player) { return !!(CHARACTERS[player.characterKey] && CHARACTERS[player.characterKey].usesEddie); }
  eddieInPlay(player) { return this.usesEddie(player) && player.eddiePos != null; }
  placeEddie(player, pos, sourceName) {
    const clamped = Math.max(0, Math.min(BOARD_SIZE - 1, pos));
    const wasOut = player.eddiePos == null;
    player.eddiePos = clamped;
    this.logMsg(`${player.name} ${wasOut ? 'places' : 'moves'} Eddie ${wasOut ? 'into' : 'to'} space ${clamped + 1}${sourceName ? ` (${sourceName})` : ''}.`, 'boost', player.id);
    return clamped;
  }
  removeEddie(player, sourceName) {
    if (player.eddiePos == null) return false;
    player.eddiePos = null;
    this.logMsg(`Eddie is removed from play${sourceName ? ` (${sourceName})` : ''}.`, 'boostexpire', player.id);
    return true;
  }

  // ---- Rashid's Whirlwind Token (Season 3 Custom) ----
  usesWhirlwind(player) {
    return !!(player && CHARACTERS[player.characterKey] && CHARACTERS[player.characterKey].usesWhirlwind);
  }
  whirlwindInPlay(player) {
    return this.usesWhirlwind(player) && player.whirlwindPos != null;
  }
  placeWhirlwind(player, pos, sourceName) {
    if (!player) return null;
    const clamped = Math.max(0, Math.min(BOARD_SIZE - 1, pos | 0));
    const wasOut = player.whirlwindPos == null;
    player.whirlwindPos = clamped;
    this.logMsg(`${player.name} ${wasOut ? 'places' : 'moves'} Whirlwind ${wasOut ? 'into' : 'to'} space ${clamped + 1}${sourceName ? ` (${sourceName})` : ''}.`, 'boost', player.id);
    return clamped;
  }
  removeWhirlwind(player, sourceName) {
    if (!player || player.whirlwindPos == null) return false;
    player.whirlwindPos = null;
    this.logMsg(`Whirlwind is removed from play${sourceName ? ` (${sourceName})` : ''}.`, 'boostexpire', player.id);
    return true;
  }
  moveWhirlwindToward(player, opponent, steps, sourceName) {
    if (!player || player.whirlwindPos == null || !opponent || steps <= 0) {
      return { moved: 0, enteredOpponentSpace: false };
    }
    let pos = player.whirlwindPos;
    let moved = 0;
    let enteredOpponentSpace = false;
    for (let i = 0; i < steps; i++) {
      if (pos === opponent.pos) break; // stops at opponent's space
      pos += pos < opponent.pos ? 1 : -1;
      moved++;
      if (pos === opponent.pos) {
        enteredOpponentSpace = true;
        break;
      }
    }
    if (moved > 0) {
      player.whirlwindPos = pos;
      this.logMsg(`${player.name} moves Whirlwind ${this.spaceWord(moved)} toward ${opponent.name} to space ${pos + 1}${sourceName ? ` (${sourceName})` : ''}.`, 'boost', player.id);
    }
    return { moved, enteredOpponentSpace };
  }
  moveWhirlwindSigned(player, delta, sourceName) {
    if (!player || player.whirlwindPos == null || !delta) return 0;
    const before = player.whirlwindPos;
    const clamped = Math.max(0, Math.min(BOARD_SIZE - 1, before + (delta | 0)));
    const moved = Math.abs(clamped - before);
    if (moved > 0) {
      player.whirlwindPos = clamped;
      this.logMsg(`${player.name} moves Whirlwind to space ${clamped + 1}${sourceName ? ` (${sourceName})` : ''}.`, 'boost', player.id);
    }
    return moved;
  }
  isWhirlwindAhead(player, opponent) {
    if (!this.whirlwindInPlay(player) || !opponent) return false;
    const w = player.whirlwindPos;
    if (w === opponent.pos) return true;
    const lo = Math.min(player.pos, opponent.pos);
    const hi = Math.max(player.pos, opponent.pos);
    return w > lo && w < hi;
  }
  pathEntersOrCrosses(path, targetPos) {
    if (!Array.isArray(path) || path.length < 2 || targetPos == null) return false;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      if (b === targetPos) return true;
      if ((a < targetPos && targetPos < b) || (b < targetPos && targetPos < a)) return true;
    }
    return false;
  }
  paidMoveCostWithTailwind(player, opponent, dir, targetSteps) {
    if (!player || !opponent || targetSteps <= 0) return { force: 0, tailwind: false };
    let normalForce = targetSteps;
    if (dir === 'advance') {
      const sim = this.simulateAdvance(player.pos, opponent.pos, targetSteps, player);
      normalForce = sim.force;
    }
    if (this.usesWhirlwind(player) && player.whirlwindPos != null && !player._tailwindUsedThisAction && targetSteps >= 2) {
      const baseSteps = targetSteps - 1;
      if (dir === 'advance') {
        const simBase = this.simulateAdvance(player.pos, opponent.pos, baseSteps, player);
        const path = [player.pos];
        let p = player.pos;
        const stepDir = player.pos <= opponent.pos ? 1 : -1;
        for (let i = 0; i < baseSteps; i++) {
          let next = p + stepDir;
          if (next === opponent.pos) next += stepDir;
          if (next < 0 || next >= BOARD_SIZE) break;
          p = next;
          path.push(p);
        }
        if (this.pathEntersOrCrosses(path, player.whirlwindPos) && simBase.force > 0 && simBase.force < normalForce) {
          return { force: simBase.force, tailwind: true };
        }
      } else if (dir === 'retreat') {
        const retDir = player.pos <= opponent.pos ? -1 : 1;
        const path = [player.pos];
        for (let i = 1; i <= baseSteps; i++) {
          const np = this.clampPos(player.pos + retDir * i);
          path.push(np);
        }
        if (this.pathEntersOrCrosses(path, player.whirlwindPos)) {
          return { force: baseSteps, tailwind: true };
        }
      }
    }
    return { force: normalForce, tailwind: false };
  }
  applyWindDraft(player, opponent, choice) {
    if (!this.usesWhirlwind(player) || !opponent) return false;
    const mode = choice || 'place_ahead';
    if (mode === 'skip') return false;
    if (mode === 'move_1' && player.whirlwindPos != null && player.whirlwindPos !== opponent.pos) {
      this.moveWhirlwindToward(player, opponent, 1, 'Wind Draft');
      return true;
    }
    if (mode === 'move_2' && player.exceeded && player.whirlwindPos != null && player.whirlwindPos !== opponent.pos) {
      this.moveWhirlwindToward(player, opponent, 2, 'Wind Draft');
      return true;
    }
    if (mode === 'place_ahead') {
      const dir = opponent.pos >= player.pos ? 1 : -1;
      const ahead = this.clampPos(player.pos + dir);
      this.placeWhirlwind(player, ahead, 'Wind Draft');
      return true;
    }
    return false;
  }
  applyExceedWhirlwind(player, opponent, choice) {
    if (!this.usesWhirlwind(player) || !choice || choice === 'skip') return false;
    if (choice.kind === 'place' && Number.isInteger(choice.space)) {
      if (Math.abs(choice.space - player.pos) <= 2 && choice.space >= 0 && choice.space < BOARD_SIZE) {
        this.placeWhirlwind(player, choice.space, 'Easifa');
        return true;
      }
    } else if (choice.kind === 'move' && Number.isInteger(choice.delta) && player.whirlwindPos != null) {
      const d = Math.max(-2, Math.min(2, choice.delta));
      if (d !== 0) {
        this.moveWhirlwindSigned(player, d, 'Easifa');
        return true;
      }
    }
    return false;
  }

  // ---- F.A.N.G Poison & Poison Cloud helpers ----
  usesPoison(player) {
    const c = player && CHARACTERS[player.characterKey];
    return !!(c && c.usesPoison);
  }
  inflictPoison(source, target, why = '') {
    if (!target || target.life <= 0 || this.gameOver) return false;
    if (target.poisoned) return false;
    target.poisoned = true;
    this.logMsg(`${target.name} becomes Poisoned${why ? ` (${why})` : ''}!`, 'damage', target.id);
    return true;
  }
  removePoison(target, why = '') {
    if (!target || !target.poisoned) return false;
    target.poisoned = false;
    this.logMsg(`${target.name} is cured of Poison${why ? ` (${why})` : ''}.`, 'heal', target.id);
    return true;
  }
  placePoisonCloud(owner, space, why = '') {
    if (!owner || !Number.isInteger(space)) return false;
    const sp = this.clampPos(space);
    if (!Array.isArray(owner.poisonClouds)) owner.poisonClouds = [];
    const opp = this.P(this.other(owner.id));
    if (owner.poisonClouds.includes(sp) || (opp && Array.isArray(opp.poisonClouds) && opp.poisonClouds.includes(sp))) {
      return false;
    }
    if (owner.poisonClouds.length >= 2) {
      owner.poisonClouds.shift();
    }
    owner.poisonClouds.push(sp);
    this.logMsg(`${owner.name} places a Poison Cloud on space ${sp + 1}${why ? ` (${why})` : ''}.`, 'action', owner.id);
    return true;
  }
  getEmptyPoisonCloudSpaces(owner, opponent, minRange = 1, maxRange = 3) {
    const out = [];
    if (!owner) return out;
    const ownClouds = Array.isArray(owner.poisonClouds) ? owner.poisonClouds : [];
    const oppClouds = (opponent && Array.isArray(opponent.poisonClouds)) ? opponent.poisonClouds : [];
    for (let s = 0; s < BOARD_SIZE; s++) {
      if (s === owner.pos || (opponent && s === opponent.pos)) continue;
      if (ownClouds.includes(s) || oppClouds.includes(s)) continue;
      const d = Math.abs(s - owner.pos);
      if (d >= minRange && d <= maxRange) out.push(s);
    }
    return out;
  }
  chooseDefaultPoisonCloudSpaces(owner, opponent, validSpaces, maxCount = 1) {
    if (!Array.isArray(validSpaces) || validSpaces.length === 0 || maxCount <= 0) return [];
    const oppPos = opponent ? opponent.pos : owner.pos;
    const ranked = validSpaces.slice().sort((a, b) => {
      const da = Math.abs(a - oppPos);
      const db = Math.abs(b - oppPos);
      // Prefer spaces directly adjacent to the opponent (blocking approach/retreat), then between fighters
      const aBetween = (a > Math.min(owner.pos, oppPos) && a < Math.max(owner.pos, oppPos)) ? 1 : 0;
      const bBetween = (b > Math.min(owner.pos, oppPos) && b < Math.max(owner.pos, oppPos)) ? 1 : 0;
      if (da !== db) return da - db;
      if (bBetween !== aBetween) return bBetween - aBetween;
      return Math.abs(a - 4) - Math.abs(b - 4);
    });
    return ranked.slice(0, maxCount);
  }
  triggerPoisonCloudAt(mover, space, reason = 'entered Poison Cloud') {
    if (!mover || mover.life <= 0 || this.gameOver || !Number.isInteger(space)) return false;
    const opp = this.P(this.other(mover.id));
    if (!opp || !Array.isArray(opp.poisonClouds) || opp.poisonClouds.length === 0) return false;
    const idx = opp.poisonClouds.indexOf(space);
    if (idx === -1) return false;
    opp.poisonClouds.splice(idx, 1);
    this.logMsg(`${mover.name} triggers ${opp.name}'s Poison Cloud on space ${space + 1} (${reason})!`, 'damage', mover.id);
    this.inflictPoison(opp, mover, 'Poison Cloud');
    this.loseLife(mover, 1, 'Poison Cloud');
    return true;
  }
  triggerPoisonCloudAlongPath(mover, spaces) {
    if (!mover || !Array.isArray(spaces) || spaces.length === 0 || mover.life <= 0 || this.gameOver) return;
    for (const sp of spaces) {
      if (mover.life <= 0 || this.gameOver) break;
      this.triggerPoisonCloudAt(mover, sp, 'entered Poison Cloud');
    }
  }
  usesMines(player) {
    const char = player && CHARACTERS[player.characterKey];
    return !!(char && char.usesMines);
  }
  placeMine(owner, space, why = '') {
    if (!owner || !Number.isInteger(space)) return false;
    const sp = this.clampPos(space);
    if (!Array.isArray(owner.mines)) owner.mines = [];
    if (owner.mines.includes(sp)) return false;
    if (owner.mines.length >= 2) {
      owner.mines.shift();
    }
    owner.mines.push(sp);
    this.logMsg(`${owner.name} places a Mine on space ${sp + 1}${why ? ` (${why})` : ''}.`, 'action', owner.id);
    return true;
  }
  triggerMineAt(mover, space, reason = 'entered Mine') {
    if (!mover || mover.life <= 0 || this.gameOver || !Number.isInteger(space)) return false;
    const opp = this.P(this.other(mover.id));
    if (!opp || !Array.isArray(opp.mines) || opp.mines.length === 0) return false;
    const idx = opp.mines.indexOf(space);
    if (idx === -1) return false;
    opp.mines.splice(idx, 1);
    this.logMsg(`${mover.name} detonates ${opp.name}'s Mine on space ${space + 1} (${reason})!`, 'damage', mover.id);
    this.loseLife(mover, 2, 'Mine');
    return true;
  }
  triggerMineAlongPath(mover, spaces) {
    if (!mover || !Array.isArray(spaces) || spaces.length === 0 || mover.life <= 0 || this.gameOver) return;
    for (const sp of spaces) {
      if (mover.life <= 0 || this.gameOver) break;
      this.triggerMineAt(mover, sp, 'entered Mine');
    }
  }
  detonateAllMines(owner, opponent, why = '') {
    if (!owner || !Array.isArray(owner.mines) || owner.mines.length === 0) return false;
    const hadHit = !!(opponent && opponent.life > 0 && !this.gameOver && owner.mines.some(m => Math.abs(m - opponent.pos) <= 1));
    owner.mines = [];
    if (hadHit) {
      this.logMsg(`${owner.name} detonates Mines near ${opponent.name}${why ? ` (${why})` : ''}!`, 'damage', opponent.id);
      this.loseLife(opponent, 2, why || 'Mine Detonation');
    } else {
      this.logMsg(`${owner.name} detonates all Mines${why ? ` (${why})` : ''}.`, 'action', owner.id);
    }
    return hadHit;
  }
  usesMooks(player) {
    const char = player && CHARACTERS[player.characterKey];
    return !!(char && char.usesMooks);
  }
  placeMook(owner, space, why = '') {
    if (!owner || !Number.isInteger(space)) return false;
    const sp = this.clampPos(space);
    if (!Array.isArray(owner.mooks)) owner.mooks = [];
    if (owner.mooks.includes(sp)) return false;
    if (owner.mooks.length >= 2) {
      owner.mooks.shift();
    }
    owner.mooks.push(sp);
    this.logMsg(`${owner.name} places a Syndicate Mook on space ${sp + 1}${why ? ` (${why})` : ''}.`, 'action', owner.id);
    return true;
  }
  triggerMookAt(mover, space, reason = 'entered Syndicate Mook') {
    if (!mover || mover.life <= 0 || this.gameOver || !Number.isInteger(space)) return false;
    const opp = this.P(this.other(mover.id));
    if (!opp || !Array.isArray(opp.mooks) || opp.mooks.length === 0) return false;
    const idx = opp.mooks.indexOf(space);
    if (idx === -1) return false;
    opp.mooks.splice(idx, 1);
    if (mover.hand && mover.hand.length > 0) {
      const rIdx = Math.floor(this.rng() * mover.hand.length);
      const [lost] = mover.hand.splice(rIdx, 1);
      mover.discard.push(lost);
      this.logMsg(`${mover.name} triggers ${opp.name}'s Syndicate Mook on space ${space + 1} (${reason}) and discards ${lost.name}.`, 'discard', mover.id);
    } else {
      this.logMsg(`${mover.name} triggers ${opp.name}'s Syndicate Mook on space ${space + 1} (${reason}) with an empty hand!`, 'damage', mover.id);
      this.loseLife(mover, 1, 'Syndicate Mook');
    }
    return true;
  }
  triggerMookAlongPath(mover, spaces) {
    if (!mover || !Array.isArray(spaces) || spaces.length === 0 || mover.life <= 0 || this.gameOver) return;
    for (const sp of spaces) {
      if (mover.life <= 0 || this.gameOver) break;
      this.triggerMookAt(mover, sp, 'entered Syndicate Mook');
    }
  }
  clearAllMooks(owner) {
    if (!owner || !Array.isArray(owner.mooks)) return 0;
    const count = owner.mooks.length;
    owner.mooks = [];
    return count;
  }
  usesGalsias(player) {
    const char = player && CHARACTERS[player.characterKey];
    return !!(char && char.usesGalsias);
  }
  getValidGalsiaSpaces(owner, opponent, minRange = 1, maxRange = 3) {
    if (!owner) return [];
    const oppPos = opponent ? opponent.pos : -99;
    const existing = Array.isArray(owner.galsias) ? owner.galsias : [];
    const out = [];
    for (let s = 0; s < BOARD_SIZE; s++) {
      const d = Math.abs(s - owner.pos);
      if (d < minRange || d > maxRange) continue;
      if (s === oppPos) continue;
      if (existing.some(g => g.pos === s)) continue;
      out.push(s);
    }
    return out;
  }
  placeGalsia(owner, space, buffed = false, why = '') {
    if (!owner || !Number.isInteger(space)) return false;
    const sp = this.clampPos(space);
    if (!Array.isArray(owner.galsias)) owner.galsias = [];
    const existing = owner.galsias.find(g => g.pos === sp);
    if (existing) {
      if (buffed && !existing.buffed) {
        existing.buffed = true;
        this.logMsg(`${owner.name} whips Galsia on space ${sp + 1} into Galsiaaaaa!${why ? ` (${why})` : ''}`, 'buff', owner.id);
        return true;
      }
      return false;
    }
    if (owner.galsias.length >= 2) {
      owner.galsias.shift();
    }
    owner.galsias.push({ pos: sp, buffed: !!buffed });
    const label = buffed ? 'Galsiaaaaa!' : 'Galsia';
    this.logMsg(`${owner.name} places a ${label} on space ${sp + 1}${why ? ` (${why})` : ''}.`, 'action', owner.id);
    return true;
  }
  upgradeGalsia(owner, count = 1, why = '') {
    if (!owner || !Array.isArray(owner.galsias) || owner.galsias.length === 0 || count <= 0) return 0;
    const opp = this.P(this.other(owner.id));
    const oppPos = opp ? opp.pos : owner.pos;
    const unbuffed = owner.galsias
      .filter(g => !g.buffed)
      .sort((a, b) => Math.abs(a.pos - oppPos) - Math.abs(b.pos - oppPos));
    let upgraded = 0;
    for (let i = 0; i < Math.min(count, unbuffed.length); i++) {
      unbuffed[i].buffed = true;
      upgraded += 1;
      this.logMsg(`${owner.name} whips Galsia on space ${unbuffed[i].pos + 1} into Galsiaaaaa!${why ? ` (${why})` : ''}`, 'buff', owner.id);
    }
    return upgraded;
  }
  removeOneGalsia(owner, opponent = null, why = '') {
    if (!owner || !Array.isArray(owner.galsias) || owner.galsias.length === 0) return false;
    const oppPos = opponent ? opponent.pos : owner.pos;
    let bestIdx = 0;
    for (let i = 1; i < owner.galsias.length; i++) {
      const a = owner.galsias[bestIdx];
      const b = owner.galsias[i];
      if (a.buffed && !b.buffed) { bestIdx = i; continue; }
      if (a.buffed === b.buffed && Math.abs(b.pos - oppPos) < Math.abs(a.pos - oppPos)) bestIdx = i;
    }
    const [removed] = owner.galsias.splice(bestIdx, 1);
    const label = removed.buffed ? 'Galsiaaaaa!' : 'Galsia';
    this.logMsg(`${owner.name}'s ${label} on space ${removed.pos + 1} is removed${why ? ` (${why})` : ''}.`, 'discard', owner.id);
    return true;
  }
  hasGalsiaNear(owner, targetPos, maxDist = 1) {
    let normal = false;
    let buffed = false;
    if (!owner || !Array.isArray(owner.galsias) || targetPos == null) return { normal, buffed };
    for (let i = 0; i < owner.galsias.length; i++) {
      const g = owner.galsias[i];
      if (Math.abs(g.pos - targetPos) <= maxDist) {
        if (g.buffed) buffed = true;
        else normal = true;
      }
    }
    return { normal, buffed };
  }
  triggerGalsiaAt(mover, space, reason = 'entered Galsia') {
    if (!mover || mover.life <= 0 || this.gameOver || !Number.isInteger(space)) return false;
    const opp = this.P(this.other(mover.id));
    if (!opp || !Array.isArray(opp.galsias) || opp.galsias.length === 0) return false;
    const idx = opp.galsias.findIndex(g => g.pos === space);
    if (idx === -1) return false;
    const token = opp.galsias[idx];
    const wasBuffed = !!token.buffed;
    if (wasBuffed) {
      token.buffed = false;
    } else {
      opp.galsias.splice(idx, 1);
    }
    const label = wasBuffed ? 'Galsiaaaaa!' : 'Galsia';
    if (mover.hand && mover.hand.length > 0) {
      const rIdx = Math.floor(this.rng() * mover.hand.length);
      const [lost] = mover.hand.splice(rIdx, 1);
      mover.discard.push(lost);
      this.consumeKnownHandKey(mover, lost.key);
      this.logMsg(`${mover.name} triggers ${opp.name}'s ${label} on space ${space + 1} (${reason}) and discards ${lost.name}${wasBuffed ? ' (Super Armor: reverts to Galsia)' : ''}.`, 'discard', mover.id);
    } else {
      this.logMsg(`${mover.name} triggers ${opp.name}'s ${label} on space ${space + 1} (${reason}) with an empty hand — ${opp.name} draws 1!${wasBuffed ? ' (Super Armor: reverts to Galsia)' : ''}`, 'draw', opp.id);
      this.draw(opp, 1);
    }
    return true;
  }
  triggerGalsiaAlongPath(mover, spaces) {
    if (!mover || !Array.isArray(spaces) || spaces.length === 0 || mover.life <= 0 || this.gameOver) return;
    for (const sp of spaces) {
      if (mover.life <= 0 || this.gameOver) break;
      this.triggerGalsiaAt(mover, sp, 'entered Galsia');
    }
  }
  tickEndOfTurnPoison(player) {
    if (!player || !player.poisoned || this.gameOver || player.life <= 0) return 0;
    if (player.life <= 1) {
      this.logMsg(`${player.name} is Poisoned, but Poison cannot reduce life below 1.`, 'damage', player.id);
      return 0;
    }
    player.life = Math.max(1, player.life - 1);
    this.logMsg(`${player.name} loses 1 life from Poison (${player.life}/${player.maxLife}).`, 'damage', player.id, { amount: 1 });
    this.checkFatalityUnlock();
    return 1;
  }
  // Every space Eddie may legally be placed in for a given effect. "Any space" is the
  // whole board; "within this attack's Range" is measured from the ATTACKER (the
  // attack's own origin — Eddie is where the attack is being sent, not where it came
  // from), using the card's printed band, and can therefore be empty for a card with
  // no printed Range at all, in which case the placement simply isn't offered.
  eddiePlacementSpaces(player, card, anySpace) {
    const spaces = [];
    for (let i = 0; i < BOARD_SIZE; i++) {
      if (anySpace) { spaces.push(i); continue; }
      if (!card || !card.range) continue;
      const d = Math.abs(i - player.pos);
      if (d >= card.range[0] && d <= card.range[1]) spaces.push(i);
    }
    return spaces;
  }
  // Where an attack is measured FROM. Normally the attacker; for a character whose
  // Specials/Ultras "calculate Range from Eddie" (Zato-1's Innate) it is Eddie's
  // space while he is in play. Used both by the Strike's own range check and by
  // "from the source of this attack" card text (Zato's Leap).
  attackSourcePos(attacker, card) {
    const char = CHARACTERS[attacker.characterKey];
    if (char && char.specialsRangeFromEddie && this.eddieInPlay(attacker) &&
        card && (card.type === 'special' || card.type === 'ultra')) {
      return attacker.eddiePos;
    }
    return attacker.pos;
  }
  // Distance an attack actually has to cover — `range(attacker, defender)` for
  // everyone except a Zato-1 measuring a Special/Ultra from Eddie.
  attackRange(attacker, defender, card) {
    return Math.abs(this.attackSourcePos(attacker, card) - defender.pos);
  }

  // "Push N from the source of this attack" (Zato-1's Leap) — the push is measured
  // from wherever the attack came FROM, which for a Zato-1 Special/Ultra is Eddie,
  // not Zato himself. pushAway only ever reads `source.pos`, so a bare position
  // stand-in is all this needs.
  pushAwayFromAttackSource(attacker, defender, card, amount) {
    this.pushAway(defender, { pos: this.attackSourcePos(attacker, card) }, amount);
  }

  // "You may add a card from your hand to your Gauge" printed on a BOOST (Zato-1's
  // Oppose), where there is no picker to pause for — auto-takes it with the
  // lowest-POW card, the same convention the AI's hand-to-Gauge action uses, per this
  // codebase's "don't pause the UI for a low-stakes choice" rule. Banking Gauge is
  // never a cost here, so the "may" auto-resolves to yes.
  addLowestCardFromHandToGauge(player, sourceName) {
    const eligible = player.hand.filter(c => !this.isFatalityCard(c));
    if (eligible.length === 0) return null;
    const worst = eligible.reduce((a, b) => ((b.pow || 0) < (a.pow || 0) ? b : a));
    player.hand.splice(player.hand.findIndex(c => c.uid === worst.uid), 1);
    this.consumeKnownHandKey(player, worst.key);
    player.gauge.push(worst);
    this.logMsg(`${player.name} adds ${worst.name} from hand to Gauge${sourceName ? ` (${sourceName})` : ''}.`, 'gauge', player.id);
    return worst;
  }

  // Vega's Bloody High Claw: "if there are 3 or more spaces behind the
  // opponent" — spaces on the far side of `target`, away from `source`
  // (i.e. the room `target` would have to retreat into before hitting the
  // edge). Direction mirrors advanceSelf's own convention (source moves
  // toward target using this same sign).
  spacesBehindAwayFrom(target, source) {
    const dir = source.pos <= target.pos ? 1 : -1;
    return dir === 1 ? (BOARD_SIZE - 1 - target.pos) : target.pos;
  }

  // Vega's Bloody High Claw / Splendid Claw boosts: "Cleanup: If you weren't
  // stunned, you may spend {1} to sustain this card." A genuinely different
  // sustain shape from Cammy's Dive Kick (sustainIfNoNormalUsed, free) — this
  // one costs Force to take. Greedily prefers 1-Force-value cards first (so an
  // odd/small cost like 1 doesn't get forced to overpay with a 2-Force Ultra),
  // falling back to Ultras only if the remaining cost is still even. Returns
  // null if `cost` can't be paid exactly with what's on hand/gauge.
  pickExactForceCards(player, cost, excludeUid = null) {
    if (cost <= 0) return [];
    const excluded = excludeUid == null
      ? null
      : (excludeUid instanceof Set ? excludeUid : (Array.isArray(excludeUid) ? new Set(excludeUid) : null));
    const pool = [...player.hand, ...player.gauge].filter(c => this.canSpendForForce(c) && (excluded ? !excluded.has(c.uid) : c.uid !== excludeUid));
    const ones = pool.filter(c => this.forceValueOfCard(c) === 1);
    const twos = pool.filter(c => this.forceValueOfCard(c) === 2);
    // Prefer exact payment first (no wasted Force).
    let useOnes = Math.min(ones.length, cost);
    if ((cost - useOnes) % 2 !== 0) useOnes--;
    if (useOnes >= 0) {
      const needTwos = (cost - useOnes) / 2;
      if (needTwos <= twos.length) {
        return [
          ...ones.slice(0, useOnes).map(c => c.uid),
          ...twos.slice(0, needTwos).map(c => c.uid),
        ];
      }
    }
    // Official Exceed rules allow Force overpayment (excess Force is lost).
    const total = ones.length + 2 * twos.length;
    if (total < cost) return null;
    const needTwos = Math.min(twos.length, Math.ceil(Math.max(0, cost - ones.length) / 2));
    const remOnes = Math.max(0, cost - 2 * needTwos);
    return [
      ...ones.slice(0, remOnes).map(c => c.uid),
      ...twos.slice(0, needTwos).map(c => c.uid),
    ];
  }

  canPayForce(player, cost, excludeUid = null) {
    if (!player || cost <= 0) return true;
    return this.pickExactForceCards(player, cost, excludeUid) != null;
  }

  // Vega's Bloody High Claw boost: "your attacks are Critical" — a continuous
  // boost that makes EVERY attack card this player sets Critical for free
  // (no Gauge spent, no prompt). Checked by ui.js's maybeAskCritical/
  // resolveCriticalChoice and aiDecideCritical BEFORE the normal pay-1-Gauge
  // flow, so this bypasses that entirely rather than just changing its cost.
  hasFreeCriticalBoost(player, card = null) {
    const char = CHARACTERS[player.characterKey];
    if (char && char.freeCriticalMinRange && player.exceeded) {
      const opp = this.P(this.other(player.id));
      if (opp && this.range(player, opp) >= char.freeCriticalMinRange) return true;
    }
    const baseKey = card ? ((card._baseCard && card._baseCard.key) || card.key) : null;
    return player.boostsInPlay.some(b => {
      if (!b.card.boost) return false;
      if (b.card.boost.forcesFreeCritical) return true;
      const cab = b.card.boost.conditionalAttackBuff;
      return !!(cab && cab.grantsFreeCritical && baseKey && (!cab.targetKey || cab.targetKey === baseKey));
    });
  }

  // Vega's Sky High Claw boost: "put a Continuous Boost from your discard
  // into play" — no target is specified in the card text when multiple are
  // eligible, so (matching this codebase's "avoid a UI pause for a low-
  // stakes choice" convention already used for several "up to X" effects)
  // this auto-picks the one with the largest total |statMods|, a reasonable
  // proxy for "best," rather than prompting. Costs nothing to put into play
  // (the card doesn't say "paying its costs" the way Temple Massage's near-
  // identical effect does), so this bypasses playBoost entirely and pushes
  // straight into boostsInPlay.
  reviveBestContinuousBoostFromDiscard(player, opponent = null, sourceName = 'Sky High Claw', opts = {}) {
    let candidates = player.discard.filter(c => c.boost && c.boost.continuous);
    if (candidates.length === 0) return null;
    const score = (c) => {
      const b = c.boost || {};
      const sm = b.statMods || {};
      return (sm.pow || 0) * 1.5 + (sm.spd || 0) * 1.4 + (sm.arm || 0) * 1.1 + (sm.grd || 0) * 0.45 +
        (b.rangeMaxBonus || 0) * 1.5 + (b.ignoreArmor ? 2 : 0) + (b.ignoreGuard ? 2 : 0) +
        (b.stunImmune ? 2 : 0) + (b.grantsBeforeAdvance || b.grantsBeforeClose || b.grantsBeforePull || b.grantsBeforeRetreat ? 1.5 : 0) +
        (typeof b.onHit === 'function' ? 1 : 0) + (typeof b.onEndOfStrike === 'function' ? 1 : 0);
    };
    if (opts.attackCard && Array.isArray(opts.attackCard.range) && opponent) {
      const dist = this.range(player, opponent);
      const baseMin = opts.attackCard.range[0];
      const baseMax = opts.attackCard.range[1];
      let curMinR = baseMin;
      let curMaxR = baseMax;
      for (const bp of (player.boostsInPlay || [])) {
        const bb = bp && bp.card && bp.card.boost;
        if (!bb) continue;
        if (bb.rangeMinBonus) curMinR += bb.rangeMinBonus;
        if (bb.rangeMaxBonus) curMaxR += bb.rangeMaxBonus;
      }
      const clampMin = (v) => Math.max(baseMin === 0 ? 0 : 1, v);
      const currentlyInRange = dist >= clampMin(curMinR) && dist <= curMaxR;
      if (currentlyInRange) {
        candidates = candidates.filter(c => {
          const cb = c.boost || {};
          const newMinR = clampMin(curMinR + (cb.rangeMinBonus || 0));
          const newMaxR = curMaxR + (cb.rangeMaxBonus || 0);
          return dist >= newMinR && dist <= newMaxR;
        });
      }
      if (candidates.length === 0) return null;
    }
    const best = candidates.reduce((a, b) => (score(b) > score(a) ? b : a));
    if (opts.attackCard && opts.optional !== false && score(best) <= 0) return null;
    const idx = player.discard.findIndex(c => c.uid === best.uid);
    player.discard.splice(idx, 1);
    this.putContinuousBoostIntoPlay(player, best,
      `${player.name} puts their ${best.name} boost from discard back into play (${sourceName}).`,
      { runImmediate: !!opts.runImmediate, opponent });
    return best;
  }

  // Shared tail of every "a Continuous Boost enters play WITHOUT being played as a
  // Boost action" effect (Sky High Claw's revive above, Platinum's Cleanup reveal) —
  // no Force is paid and no `triggersStrike` follow-up is possible, so this
  // deliberately bypasses playBoost and just constructs the in-play entry, wiring up
  // the same expiry bookkeeping playBoost does. Returns the entry so the caller can
  // mark it (e.g. `_sustainOnce`).
  //
  // `opts.runImmediate` additionally fires the boost's one-off "Now:" clauses
  // (`nowDraw`/`nowClose`/`resolve`) — what "PLAY that boost" means (Platinum), as
  // opposed to "put it into play" (Sky High Claw, which is why that caller leaves it
  // off and keeps its long-standing behaviour). Only safe for boosts whose `resolve`
  // needs nothing but `{engine, player, opponent}`: a boost that asks the UI for a
  // target up front (`needsNameChoice`/`needsBoostTargetChoice`/`pushPullDirection`
  // and friends) has no one to ask from here, so its resolve is skipped rather than
  // run with an undefined target. None of them is continuous today.
  putContinuousBoostIntoPlay(player, card, logLine, opts = {}) {
    const entry = { card, ownerId: player.id };
    if (card.boost.expireToGaugeAfterTurns) { entry.turnsUntilExpire = card.boost.expireToGaugeAfterTurns; entry._skipNextExpiryCheck = true; }
    if (card.boost.expireToGaugeAtStartOfNextTurn) entry.turnsUntilStartExpire = 1;
    player.boostsInPlay.push(entry);
    if (logLine) this.logMsg(logLine, 'boost', player.id);
    if (opts.runImmediate) {
      const needsUiTarget = !!card.boost.choice || !!card.boost.optionalForceSpend;
      if (card.boost.nowDraw) this.draw(player, card.boost.nowDraw);
      if (card.boost.nowClose) this.closeSelf(player, opts.opponent, card.boost.nowClose);
      if (card.boost.resolve && !needsUiTarget) {
        card.boost.resolve({ engine: this, player, opponent: opts.opponent, gaugeInsteadOfDiscard: false });
      }
    }
    return entry;
  }

  // ---------- gauge / force ----------
  gaugeCount(player) { return player.gauge.length; }

  // Zangief's Flying Power Bomb boost ("Name a Range. The opponent must discard a
  // card that includes that Range, or reveal a hand with none — confirmed with the
  // user directly: if multiple cards match, the OPPONENT chooses which one"). When
  // exactly 0 or 1 opponent cards match the named Range, this resolves immediately
  // and deterministically inside the card's own `resolve(ctx)` (see cards.js) —
  // same pattern as Block's naming. When 2+ match, there's a genuine choice to make
  // that boosts aren't set up to yield for (unlike Strikes), so `resolve(ctx)`
  // instead stashes it here for the caller (ui.js) to resolve as a follow-up step,
  // the same "resolve now, finish via a follow-up UI mode" shape already used for
  // discard-to-seven.
  resolvePendingRangeDiscard(uid) {
    const pending = this.pendingRangeDiscard;
    if (!pending) return false;
    const player = this.P(pending.playerId);
    const card = this.discardFromHand(player, uid);
    if (card) this.logMsg(`${player.name} chooses to discard their ${card.name} (matched Range ${pending.namedRange}, named by Flying Power Bomb).`, 'discard', player.id);
    this.pendingRangeDiscard = null;
    return true;
  }

  // Critical eligibility (see cards.js's header comment for the full rule): only
  // "Street Fighter" characters can use Criticals at all, and only if they can
  // actually afford the 1 Gauge. Centralized here so ui.js (human prompt) and
  // ai.js (AI decision) agree on the same check.
  canPayCritical(player) {
    return !!CHARACTERS[player.characterKey].isStreetFighter && this.gaugeCount(player) >= 1;
  }

  // Hakumen's Exceed: "All Gauge costs are reduced to 0 and treated as fully paid."
  spendGaugeIfAble(player, n) {
    if (this.gaugeCostsAreFree(player)) {
      this.logMsg(`${player.name}'s Gauge cost (${n}) is reduced to 0 and treated as fully paid.`, 'gauge', player.id);
      return true;
    }
    if (this.gaugeCount(player) < n) return false;
    const spent = this.spendGauge(player, n);
    player.discard.push(...spent);
    this.logMsg(`${player.name} spends ${n} Gauge.`, 'gauge', player.id);
    return true;
  }

  spendGauge(player, n, purpose = null) {
    // gauge is unordered; discard any n cards from gauge (to the discard pile per rules
    // when spent as Force; when spent for costs like Exceed/Ultra they're just removed).
    // For characters whose Gauge doubles as a Continuous Boost armory (gaugeIsBoostArmory),
    // spend non-continuous Gauge cards first so live Continuous Boosts remain in Gauge.
    // When Exceeding with Season 5 Overdrive (`purpose === 'exceed'`), the spent cards
    // move into `player.overdrive` instead of discard — curate them per `overdrivePreference`.
    const char = CHARACTERS[player.characterKey];
    const preserveContinuous = !!(char && char.gaugeIsBoostArmory);
    const odPref = (purpose === 'exceed' && char && char.overdrive && char.overdrivePreference) || null;
    if (odPref && player.gauge.length > 0 && n > 0) {
      const discardCounts = {};
      for (const c of (player.discard || [])) {
        if (c && c.key) discardCounts[c.key] = (discardCounts[c.key] || 0) + 1;
      }
      const gaugeCounts = {};
      for (const c of player.gauge) {
        if (c && c.key) gaugeCounts[c.key] = (gaugeCounts[c.key] || 0) + 1;
      }
      const pickedSpecials = new Set();
      const scoreOdCard = (c) => {
        if (!c) return 0;
        if (odPref === 'continuous_boost') {
          const isCont = !!(c.boost && c.boost.continuous);
          return (isCont ? 100 : 0) + (c.type === 'ultra' ? 2 : 0) + (c.pow || 0) * 0.1;
        }
        if (odPref === 'discard_match') {
          const inDiscard = discardCounts[c.key] || 0;
          const dupInGauge = Math.max(0, (gaugeCounts[c.key] || 0) - 1);
          const uniqueSpecialBonus = (c.type === 'special' && !pickedSpecials.has(c.key)) ? 3.5 : 0;
          const typeVal = c.type === 'ultra' ? 2.5 : (c.type === 'special' ? 1.5 : 0.4);
          return inDiscard * 10 + dupInGauge * 3 + uniqueSpecialBonus + typeVal;
        }
        if (odPref === 'value_mix') {
          const typeVal = c.type === 'ultra' ? 8 : (c.type === 'special' ? 4 : 1);
          const statVal = (c.pow || 0) * 0.4 + (c.spd || 0) * 0.3;
          const contVal = (c.boost && c.boost.continuous) ? 1.5 : 0;
          return typeVal + statVal + contVal;
        }
        return 0;
      };
      const removed = [];
      for (let i = 0; i < n && player.gauge.length > 0; i++) {
        let bestIdx = 0;
        let bestScore = -Infinity;
        for (let j = 0; j < player.gauge.length; j++) {
          const s = scoreOdCard(player.gauge[j]);
          if (s > bestScore) { bestScore = s; bestIdx = j; }
        }
        const [chosen] = player.gauge.splice(bestIdx, 1);
        if (chosen && chosen.type === 'special') pickedSpecials.add(chosen.key);
        removed.push(chosen);
      }
      // Put highest-value cards on top of Overdrive (popped earliest) for continuous_boost & discard_match,
      // while for value_mix (Hakumen returns from what REMAINS) keep highest-value cards deeper so they stay available to pick.
      if (odPref === 'value_mix') {
        removed.sort((a, b) => scoreOdCard(b) - scoreOdCard(a));
      } else if (odPref === 'continuous_boost' || odPref === 'discard_match') {
        removed.sort((a, b) => scoreOdCard(a) - scoreOdCard(b));
      }
      return removed;
    }
    const removed = [];
    for (let i = 0; i < n && player.gauge.length > 0; i++) {
      if (preserveContinuous) {
        let nonContIdx = -1;
        for (let j = player.gauge.length - 1; j >= 0; j--) {
          const g = player.gauge[j];
          if (!(g && g.boost && g.boost.continuous)) {
            nonContIdx = j;
            break;
          }
        }
        if (nonContIdx !== -1) {
          removed.push(player.gauge.splice(nonContIdx, 1)[0]);
          continue;
        }
      }
      removed.push(player.gauge.pop());
    }
    return removed;
  }

  // ---------- Change Cards ----------
  // The rulebook defines this action as "spend Force to draw an equivalent number of
  // cards", and Force generation is per-card VALUE, not per card: Normal/Special 1,
  // Ultra 2, and a card taken from Gauge is a legal source (Comprehensive Rulebook,
  // "Force Generation"). Both call sites used to implement it separately as
  // "discard N cards from HAND, draw N (Ultras count 2)" — the Ultra half was right,
  // but Gauge could never be spent, which is not a simplification anyone chose; it is
  // simply a missing source. Routed through payForceFromHandOrGauge so this action
  // pays exactly the way Move, Boost and character actions already do.
  //
  // Returns `{ spent, forceValue, drawn, spentFromGauge }` so the caller can log it
  // and so a character whose Innate keys off Gauge spending (Guile) can see what
  // happened without re-deriving it.
  performChangeCards(player, uids) {
    const cards = (uids || []).map(uid => this.findCardInHandOrGauge(player, uid)).filter(Boolean);
    const spentFromGauge = cards.filter(c => player.gauge.some(g => g.uid === c.uid)).length;
    const spent = this.payForceFromHandOrGauge(player, uids, 'a Change Cards action');
    let forceValue = spent.reduce((s, c) => s + this.forceValueOfCard(c), 0);
    // Guile's Innate/Exceed: "When using a Change Cards action, the first Gauge spent
    // generates an extra {2}." Data-driven off the character rather than a key check,
    // per this file's established extension-point convention. It reads how many cards
    // came from Gauge (not how much Force they were worth) because the card text is
    // about the first Gauge CARD spent.
    const char = CHARACTERS[player.characterKey];
    if (char && char.changeCardsForceBonus) {
      const bonus = char.changeCardsForceBonus(player, { spent, spentFromGauge }) || 0;
      if (bonus > 0) {
        forceValue += bonus;
        this.logMsg(`${player.name}'s Innate generates an extra ${bonus} Force from the Gauge card spent.`, 'force', player.id);
      }
    }
    this.draw(player, forceValue);
    if (forceValue >= 1 && char && char.hasKunai) {
      this.gainKunai(player, 1, 'Shinobi Footwork');
    }
    this.recordObservation(player, {
      type: 'changecards',
      spentCount: spent.length,
      handAfter: player.hand.length,
    });
    if (!this.silent && typeof EventBus !== 'undefined') {
      EventBus.emit('OnNeutralAction', {
        playerId: player.id,
        kind: 'change_cards',
        drawn: forceValue,
      });
    }
    return { spent, forceValue, drawn: forceValue, spentFromGauge };
  }

  // ---------- Exceed ----------
  // A character's Exceed cost can be dynamic (Arakune's Innate reduces his by 1
  // for each card in his Overdrive), so read it through here rather than off
  // `char.exceedCost` directly — every caller that quotes or charges the cost
  // must agree on the same number.
  exceedCostFor(player) {
    const char = CHARACTERS[player.characterKey];
    const base = char.exceedCost;
    return char.exceedCostAdjust ? Math.max(0, char.exceedCostAdjust(this, player, base)) : base;
  }

  // `canExceed` gates the Exceed ACTION. A character can opt out of it entirely with
  // `CHARACTERS[key].canExceedAction: false` (Nagoriyuki, whose only route into Exceed
  // Mode is his own Reshuffle trigger) — `forceExceed` below is the internal path that
  // ignores that gate.
  canExceed(player) {
    const char = CHARACTERS[player.characterKey];
    if (char && char.canExceedAction === false) return false;
    return !player.exceeded && this.gaugeCount(player) >= this.exceedCostFor(player);
  }

  // Exceed without the action's cost or availability check — used by effects that say
  // "Exceed" rather than offering the Exceed action (Nagoriyuki's Innate).
  forceExceed(player) {
    if (player.exceeded) return;
    const char = CHARACTERS[player.characterKey];
    player.exceeded = true;
    this.logMsg(`${player.name} Exceeds! (${char.name} — ${char.exceedText})`, 'exceed', player.id);
    if (!this.silent && typeof EventBus !== 'undefined') {
      EventBus.emit('OnExceedActivated', { playerId: player.id, characterKey: player.characterKey });
    }
    if (char.onExceed) char.onExceed(this, player, this.P(this.other(player.id)));
    this.checkFatalityUnlock();
  }

  doExceed(player, opts = {}) {
    const char = CHARACTERS[player.characterKey];
    if (!this.canExceed(player)) return { mayStrike: false, mayAction: false, mayHandToGauge: false };
    const spent = this.spendGauge(player, this.exceedCostFor(player), 'exceed');
    // Season 5 (BlazBlue): the Gauge spent to Exceed goes to the Overdrive area
    // instead of the discard pile, and drains one card per turn from there —
    // see the Overdrive section below.
    if (this.usesOverdrive(player)) player.overdrive.push(...spent);
    else player.discard.push(...spent);
    player.exceeded = true;
    this.logMsg(`${player.name} Exceeds! (${char.name} — ${char.exceedText})`, 'exceed', player.id);
    if (!this.silent && typeof EventBus !== 'undefined') {
      EventBus.emit('OnExceedActivated', { playerId: player.id, characterKey: player.characterKey });
    }
    let mayStrike = false, mayAction = false, mayHandToGauge = false, mayDiscardToFuha = 0, mayPlaceExceedPoisonCloud = false, mayExceedAdvance = 0, mayExceedPull = 0, mayExceedPushOrPull = 0, mayExceedMove = 0, mayExceedRetreat = 0;
    if (char.onExceed) {
      const result = char.onExceed(this, player, this.P(this.other(player.id)), opts) || {};
      mayStrike = result.mayStrike || false;
      mayAction = result.mayAction || false;
      mayHandToGauge = result.mayHandToGauge || false;
      mayDiscardToFuha = result.mayDiscardToFuha || 0;
      mayPlaceExceedPoisonCloud = result.mayPlaceExceedPoisonCloud || false;
      mayExceedAdvance = result.mayExceedAdvance || 0;
      mayExceedPull = result.mayExceedPull || 0;
      mayExceedPushOrPull = result.mayExceedPushOrPull || 0;
      mayExceedMove = result.mayExceedMove || 0;
      mayExceedRetreat = result.mayExceedRetreat || 0;
    }
    this.checkFatalityUnlock();
    return { mayStrike, mayAction, mayHandToGauge, mayDiscardToFuha, mayPlaceExceedPoisonCloud, mayExceedAdvance, mayExceedPull, mayExceedPushOrPull, mayExceedMove, mayExceedRetreat };
  }

  // ---------- Balrog Charge Zone & Juri Han Fuha Stocks ----------
  setCardAsCharge(player, uid, opts = {}) {
    if (!player || player.chargedCard) return null;
    const idx = player.hand.findIndex(c => c.uid === uid);
    if (idx === -1 || this.isFatalityCard(player.hand[idx])) return null;
    const [card] = player.hand.splice(idx, 1);
    this.consumeKnownHandKey(player, card.key);
    player.chargedCard = card;
    const drawAfter = Boolean(opts && opts.drawAfter === true);
    if (drawAfter) {
      this.logMsg(`${player.name} sets a card face-down on their Character Card (Charge Punch) and draws 1.`, 'action', player.id);
      this.draw(player, 1);
    } else {
      this.logMsg(`${player.name} sets a card face-down on their Character Card (Charge Punch).`, 'action', player.id);
    }
    return card;
  }

  addCardFromHandToFuha(player, uid) {
    if (!player || !Array.isArray(player.fuhaCards) || player.fuhaCards.length >= 3) return null;
    const idx = player.hand.findIndex(c => c.uid === uid);
    if (idx === -1 || this.isFatalityCard(player.hand[idx])) return null;
    const [card] = player.hand.splice(idx, 1);
    this.consumeKnownHandKey(player, card.key);
    player.fuhaCards.push(card);
    this.logMsg(`${player.name} places ${card.name} onto their Character Card as Fuha (${player.fuhaCards.length}/3).`, 'action', player.id);
    return card;
  }

  addTopDiscardToFuha(player, why = '') {
    if (!player || !Array.isArray(player.fuhaCards) || player.fuhaCards.length >= 3 || player.discard.length === 0) return null;
    const top = player.discard.pop();
    player.fuhaCards.push(top);
    this.logMsg(`${player.name} places ${top.name} from discard as Fuha (${player.fuhaCards.length}/3)${why ? ` (${why})` : ''}.`, 'action', player.id);
    return top;
  }

  addDiscardCardsToFuha(player, uids = null) {
    if (!player || !Array.isArray(player.fuhaCards)) return [];
    const maxCanAdd = Math.min(2, Math.max(0, 3 - player.fuhaCards.length));
    if (maxCanAdd <= 0 || player.discard.length === 0) return [];
    const added = [];
    if (Array.isArray(uids)) {
      const seen = new Set();
      for (const uid of uids) {
        if (added.length >= maxCanAdd || seen.has(uid)) continue;
        const idx = player.discard.findIndex(c => c.uid === uid);
        if (idx === -1) continue;
        seen.add(uid);
        const [card] = player.discard.splice(idx, 1);
        player.fuhaCards.push(card);
        added.push(card);
      }
    } else {
      while (added.length < maxCanAdd && player.discard.length > 0) {
        const card = player.discard.pop();
        player.fuhaCards.push(card);
        added.push(card);
      }
    }
    if (added.length > 0) {
      this.logMsg(`${player.name} places ${added.map(c => c.name).join(', ')} from discard as Fuha (${player.fuhaCards.length}/3).`, 'action', player.id);
    }
    return added;
  }

  spendFuha(player, count = 1) {
    if (!player || !Array.isArray(player.fuhaCards) || count <= 0) return 0;
    const toSpend = Math.min(count | 0, player.fuhaCards.length);
    const spent = [];
    for (let i = 0; i < toSpend; i++) {
      const c = player.fuhaCards.pop();
      player.discard.push(c);
      spent.push(c);
    }
    if (spent.length > 0) {
      this.logMsg(`${player.name} discards ${spent.length} Fuha (${spent.map(c => c.name).join(', ')}).`, 'discard', player.id);
    }
    return spent.length;
  }

  maxKunai(player) {
    return (CHARACTERS[player.characterKey] && CHARACTERS[player.characterKey].maxKunai) || 6;
  }

  canSpendKunai(player) {
    const char = player && CHARACTERS[player.characterKey];
    return !!(char && char.hasKunai && (player.kunai || 0) >= 1);
  }

  gainKunai(player, n, reason = null) {
    if (!player || n <= 0) return 0;
    const max = this.maxKunai(player);
    const before = player.kunai || 0;
    player.kunai = Math.min(max, before + (n | 0));
    const gained = player.kunai - before;
    if (gained > 0) {
      this.logMsg(`${player.name} gains ${gained} Kunai${reason ? ` (${reason})` : ''} [${player.kunai}/${max}].`, 'force', player.id);
    }
    return gained;
  }

  refillKunai(player, target, reason = null) {
    if (!player) return 0;
    const max = this.maxKunai(player);
    const before = player.kunai || 0;
    const clampedTarget = Math.min(max, target | 0);
    if (clampedTarget <= before) return 0;
    player.kunai = clampedTarget;
    const gained = player.kunai - before;
    this.logMsg(`${player.name} refills Kunai to ${player.kunai}/${max}${reason ? ` (${reason})` : ''}.`, 'force', player.id);
    return gained;
  }

  spendKunai(player, n, reason = null) {
    if (!player || n <= 0) return 0;
    const avail = player.kunai || 0;
    const spent = Math.min(avail, n | 0);
    if (spent <= 0) return 0;
    player.kunai = avail - spent;
    if (this._inStrike && player.strikeState) {
      player.strikeState.kunaiSpentThisStrike = (player.strikeState.kunaiSpentThisStrike || 0) + spent;
    }
    this.logMsg(`${player.name} spends ${spent} Kunai${reason ? ` (${reason})` : ''} [${player.kunai}/${this.maxKunai(player)}].`, 'force', player.id);
    return spent;
  }

  spendSetTimeKunai(player) {
    if (!this.canSpendKunai(player)) return false;
    player.kunai -= 1;
    this.logMsg(`${player.name} spends 1 Kunai on set attack [${player.kunai}/${this.maxKunai(player)}].`, 'force', player.id);
    return true;
  }

  chooseDefaultChargeCard(player, opponent) {
    if (!player || !player.hand || player.hand.length === 0) return null;
    const gaugeAvail = this.gaugeCount(player);
    const dist = opponent ? this.range(player, opponent) : 2;
    let best = player.hand[0];
    let bestScore = -1e9;
    for (const c of player.hand) {
      let sc = 0;
      if (c.alwaysMiss) sc -= 12;
      if (c.type === 'ultra') {
        const cost = this.effectiveUltraGaugeCost(player, c);
        sc += gaugeAvail >= cost ? 5.5 : -15;
      } else if (c.type === 'special') {
        sc += 3.5;
      } else {
        sc -= 2.0;
      }
      sc += (c.pow || 0) * 0.7 + (c.spd || 0) * 0.55 + (c.grd || 0) * 0.25;
      const chargeMods = c.hooks && c.hooks.fromChargedCardStatMods;
      if (chargeMods) {
        sc += (chargeMods.pow || 0) * 1.1 + (chargeMods.spd || 0) * 1.3 + (chargeMods.arm || 0) * 0.7 + (chargeMods.grd || 0) * 0.5;
      }
      const exPartner = player.hand.find(other => other.uid !== c.uid && other.key === c.key);
      if (exPartner && !c.alwaysMiss && this.canPayStrikeCard(player, c, { isEX: true, secondCard: exPartner })) {
        sc += 1.5;
      }
      if (c.range && dist >= c.range[0] && dist <= c.range[1]) sc += 1.2;
      if (sc > bestScore) { bestScore = sc; best = c; }
    }
    return best ? best.uid : null;
  }

  chooseDefaultFuhaCard(player, opponent) {
    if (!player || !player.hand || player.hand.length === 0) return null;
    const dist = opponent ? this.range(player, opponent) : 2;
    const gaugeAvail = this.gaugeCount(player);
    let best = player.hand[0];
    let bestScore = -1e9;
    for (const c of player.hand) {
      // Higher score = better candidate to store as Fuha (we want to bank low-priority / duplicate / off-range cards).
      let sc = 0;
      if (c.type === 'normal') sc += 3.0;
      else if (c.type === 'special') sc += 0.5;
      else sc -= (gaugeAvail >= (c.gaugeCost || 2) ? 6.0 : 1.0);
      if (c.fuha) sc -= 2.4; // keep Fuha payoff attacks in hand when possible
      if (c.alwaysMiss) sc += 2.0;
      if (c.range && (dist < c.range[0] || dist > c.range[1])) sc += 1.2;
      sc -= (c.pow || 0) * 0.25 + (c.spd || 0) * 0.2;
      const copies = player.hand.filter(h => h.key === c.key).length;
      if (copies >= 2) sc += 1.0;
      if (sc > bestScore) { bestScore = sc; best = c; }
    }
    return best ? best.uid : null;
  }

  chooseDefaultOppHandDiscard(player, opponent) {
    if (!opponent || !opponent.hand || opponent.hand.length === 0) return null;
    const dist = player ? this.range(player, opponent) : 2;
    const oppGauge = this.gaugeCount(opponent);
    let best = opponent.hand[0];
    let bestScore = -1e9;
    for (const c of opponent.hand) {
      let sc = (c.pow || 0) * 0.8 + (c.spd || 0) * 0.5 + (c.grd || 0) * 0.2;
      if (c.type === 'ultra') sc += oppGauge >= (c.gaugeCost || 2) ? 6.0 : 1.5;
      else if (c.type === 'special') sc += 2.5;
      if (c.range && dist >= c.range[0] && dist <= c.range[1]) sc += 2.0;
      if (c.boost && c.boost.triggersStrike) sc += 1.5;
      if (c.alwaysMiss) sc -= 3.0;
      if (sc > bestScore) { bestScore = sc; best = c; }
    }
    return best ? best.uid : null;
  }

  resolveOppHandDiscard(player, opponent, targetUid = null) {
    if (!opponent) return null;
    this.recordHandReveal(opponent);
    if (opponent.hand.length === 0) {
      this.logMsg(`${opponent.name} has no cards in hand to discard.`, 'discard', opponent.id);
      return null;
    }
    let chosen = targetUid ? opponent.hand.find(c => c.uid === targetUid) : null;
    if (!chosen) {
      const defUid = this.chooseDefaultOppHandDiscard(player, opponent);
      chosen = opponent.hand.find(c => c.uid === defUid) || opponent.hand[0];
    }
    const discarded = this.discardFromHand(opponent, chosen.uid);
    if (discarded) {
      this.logMsg(`${player.name} looks at ${opponent.name}'s hand and discards ${discarded.name}!`, 'discard', opponent.id);
    }
    return discarded;
  }

  // Revert: un-Exceed the player, returning them to Innate mode. Note: cards
  // that are Exceed-only (type: 'ultra_exceeded' or similar) become unplayable.
  // Any Exceed-only continuous boosts in play stay in play but become
  // functionally unmanageable (can't be Canceled, cleanup may reference
  // non-existent effects). This is a design limitation of Phase 1 — a full
  // Revert would need to sweep boosts in play and handle them properly.
  // For now, revert is mostly used at cleanup time (Leo, Happy Chaos) to end
  // Exceed state, not mid-turn, so the dangling-boost issue is rare.
  doRevert(player) {
    if (!player.exceeded) return false;
    player.exceeded = false;
    player.revertPending = false;
    this.logMsg(`${player.name} Reverts to Innate mode.`, 'revert', player.id);
    return true;
  }

  // ---------- Overdrive (Season 5 / BlazBlue) ----------
  // Rules (confirmed against two independent public rules references, 2026-08-16):
  //   1. When a BlazBlue fighter Exceeds, the Gauge they spend goes to their
  //      Overdrive area instead of straight to the discard pile (doExceed above).
  //   2. At the start of each of their FOLLOWING turns, they discard 1 card from
  //      Overdrive and perform their character's Overdrive effect (the bottom
  //      section of the Exceed side of the character card).
  //   3. When the last card leaves Overdrive, they flip back — i.e. Revert.
  // The turn on which they Exceed does not tick: the tick fires at turn start,
  // and Exceeding happens as an action after that point.
  //
  // A character opts in by defining `CHARACTERS[key].overdrive = { text,
  // options?(engine, player, opponent), resolve(engine, player, opponent, choiceKey) }`.
  // `options` is what makes a directional Overdrive ("Close or Retreat 1") a real
  // choice: return `[{key, label}, ...]` and the caller pauses for it (ui.js's
  // `overdrive_choice` mode for a human, ai.js's chooseOverdriveOption for the CPU);
  // omit it and the effect resolves immediately with no prompt.
  usesOverdrive(player) {
    const char = CHARACTERS[player.characterKey];
    return !!(char && char.overdrive);
  }

  // Step 1 of the start-of-turn tick: discard one Overdrive card and report what
  // the effect needs. Returns null when there is nothing to tick, so the caller
  // can carry on with the turn unchanged.
  beginOverdriveTick(player) {
    if (!player.exceeded || !this.usesOverdrive(player) || player.overdrive.length === 0) return null;
    const char = CHARACTERS[player.characterKey];
    const card = player.overdrive.pop();
    player.discard.push(card);
    this.logMsg(`${player.name} discards ${card.name} from Overdrive (${player.overdrive.length} left) — Overdrive: ${char.overdrive.text}`, 'overdrive', player.id);
    const opponent = this.P(this.other(player.id));
    const options = char.overdrive.options ? char.overdrive.options(this, player, opponent) : null;
    return { card, options: (options && options.length) ? options : null };
  }

  // Step 2: run the effect, then Revert if that was the last Overdrive card.
  // `card` is the card the tick discarded — Bang's and Platinum's Overdrives both
  // read it ("the card discarded by the Overdrive effect"), so it is passed through.
  resolveOverdriveEffect(player, opponent, choiceKey, card) {
    const char = CHARACTERS[player.characterKey];
    if (char && char.overdrive && char.overdrive.resolve) {
      char.overdrive.resolve(this, player, opponent, choiceKey, card);
    }
    if (player.overdrive.length === 0 && player.exceeded) {
      this.doRevert(player);
      this.logMsg(`${player.name}'s Overdrive is empty.`, 'revert', player.id);
    }
  }

  // Seal a card from hand (remove from play but don't discard/gauge it).
  // Used by Happy Chaos's Innate.
  sealCardFromHand(player, uid) {
    const idx = player.hand.findIndex(c => c.uid === uid);
    if (idx === -1 || this.isFatalityCard(player.hand[idx])) return null;
    const [card] = player.hand.splice(idx, 1);
    player.sealedCards.push(card);
    this.consumeKnownHandKey(player, card.key);
    this.logMsg(`${player.name} seals ${card.name}.`, 'seal', player.id);
    return card;
  }

  // Gain life, capped at the character's starting maximum (Ragna's whole game plan
  // is built on this: "Innate — Hit: Gain 1 life", and more of it while Exceeded).
  gainLife(player, amount) {
    const before = player.life;
    player.life = Math.min(player.maxLife, player.life + amount);
    const gained = player.life - before;
    if (gained > 0) this.logMsg(`${player.name} gains ${gained} life (now ${player.life}/${player.maxLife}).`, 'heal', player.id, { amount: gained });
    return gained;
  }

  // Direct Life loss (non-attack-damage, bypasses Armor and does not Stun — e.g. Blanka's
  // Lightning Beast, Electric Thunder, Overcharge). Can still KO the target at 0 Life.
  loseLife(target, amount, why, opts = null) {
    if (!target || amount <= 0 || target.life <= 0) return 0;
    const floor = (this._inStrike && target.strikeState && target.strikeState.lifeFloor != null)
      ? target.strikeState.lifeFloor
      : 0;
    const before = target.life;
    target.life = Math.max(floor, target.life - amount);
    const lost = before - target.life;
    if (lost > 0) {
      if (opts && opts.isSelfCost && CHARACTERS[target.characterKey] && CHARACTERS[target.characterKey].greenHealthBank) {
        const beforeG = target.greenHealth || 0;
        target.greenHealth = Math.min(4, beforeG + lost);
        const banked = target.greenHealth - beforeG;
        if (banked > 0) {
          this.logMsg(`${target.name} banks ${banked} Green Health (${target.greenHealth}/4).`, 'heal', target.id);
        }
      }
      this.logMsg(`${target.name} loses ${lost} Life${why ? ` (${why})` : ''}. ${target.name}: ${target.life}/${target.maxLife} life.`, 'hit', target.id, { amount: lost });
    }
    if (target.life <= 0 && !this.gameOver) {
      this.gameOver = true;
      this.winner = this.other(target.id);
      const winPlayer = this.P(this.winner);
      this.logMsg(`${winPlayer.name} wins by KO!`, 'ko', this.winner);
    } else if (lost > 0 && !this.gameOver) {
      this.checkFatalityUnlock();
    }
    return lost;
  }

  addTopDeckToGauge(player, why) {
    if (!player || player.deck.length === 0) return null;
    const top = player.deck.pop();
    if (Array.isArray(player.knownDeckTop) && player.knownDeckTop.length > 0) {
      player.knownDeckTop.pop();
    }
    if (Array.isArray(player.publicKnownDeckTop) && player.publicKnownDeckTop.length > 0) {
      player.publicKnownDeckTop.pop();
    }
    player.gauge.push(top);
    this.logMsg(`${player.name} adds the top card of their deck to Gauge${why ? ` (${why})` : ''}.`, 'gauge', player.id);
    return top;
  }

  // Iron Tager's Innate AND Exceed: "When you would Advance or Retreat 3 or more,
  // instead move only 2." A blanket cap on this character's own self-movement,
  // applied inside advanceSelf/retreatSelf so it covers every source — card
  // Before/After movement, the Move action, boosts — without each of them knowing
  // about it. Does NOT cap being Pushed or Pulled by the opponent, which the card
  // text doesn't mention and which goes through pushAway/pullTowardWithoutPassing.
  cappedSelfMove(mover, amount, silent = false) {
    // Jin's Dual Ice Strike / Nu-13's Sword Dance boosts: "The opponent cannot move."
    // Per those cards' own Notes column they can still be Pushed or Pulled — which go
    // through pushAway/pushToward/pullTowardWithoutPassing and never reach here — but
    // they cannot move under their own power, which is exactly what this path is.
    const opp = this.P(this.other(mover.id));
    for (const b of opp.boostsInPlay) {
      if (b.card.boost && b.card.boost.opponentCannotMove) {
        if (!silent) this.logMsg(`${mover.name} cannot move (${b.card.name}).`, 'immune', mover.id);
        return 0;
      }
    }
    const oppResolving = this._resolvingCards && this._resolvingCards[opp.id];
    if (oppResolving && oppResolving.hooks && oppResolving.hooks.opponentCannotMoveDuringStrike) {
      if (!silent) this.logMsg(`${mover.name} cannot Advance or Retreat (${oppResolving.name}).`, 'immune', mover.id);
      return 0;
    }
    const char = CHARACTERS[mover.characterKey];
    if (!char || !char.selfMoveCap) return amount;
    const cap = char.selfMoveCap(mover);
    if (cap == null || amount < cap.threshold) return amount;
    return cap.instead;
  }

  // Set-time options (Season 5): "When you set your attack / initiate a Strike, you
  // may spend [1]/{1} to <effect>" — Jin, Noel, Nu-13 and Iron Tager all have one as
  // their Innate. Offered right after the attack card is chosen and before the
  // Critical prompt (the same slot Sagat's face-up choice uses), because that is when
  // the card text says the decision happens. The character defines the option in
  // cards.js; this just charges it and applies the effect, so the per-Strike state it
  // sets is swept with all the other per-Strike flags at the end of the Strike.
  setTimeOptionFor(player, card, isInitiator) {
    const char = CHARACTERS[player.characterKey];
    const opt = (card && card.setTimeOption) || (char && char.setTimeOption);
    if (!opt) return null;
    if (opt.initiatorOnly && !isInitiator) return null;
    if (opt.available && !opt.available(this, player, card)) return null;
    const cost = opt.cost || {};
    if (cost.life && player.life <= cost.life) return null;
    if (cost.gauge && this.gaugeCount(player) < cost.gauge) return null;
    if (cost.force && this.sumForceValue(player, [...player.hand, ...player.gauge].map(c => c.uid)) < cost.force) return null;
    const labelText = typeof opt.text === 'function' ? opt.text(player) : opt.text;
    const choices = typeof opt.choices === 'function' ? opt.choices(this, player, card) : (Array.isArray(opt.choices) ? opt.choices : null);
    return { text: labelText, cost, ...(choices && choices.length ? { choices } : {}) };
  }

  applySetTimeOption(player, opponent, card, chosenForceUids = null, choiceKey = null) {
    const char = CHARACTERS[player.characterKey];
    const opt = (card && card.setTimeOption) || (char && char.setTimeOption);
    if (!opt) return false;
    const labelText = typeof opt.text === 'function' ? opt.text(player) : opt.text;
    const cost = opt.cost || {};
    if (cost.life) {
      if (player.life <= cost.life) return false;
      this.loseLife(player, cost.life, labelText, { isSelfCost: true });
    }
    if (cost.gauge) {
      if (this.gaugeCount(player) < cost.gauge) return false;
      const spent = this.spendGauge(player, cost.gauge);
      player.discard.push(...spent);
      this.logMsg(`${player.name} spends ${cost.gauge} Gauge (${labelText}).`, 'gauge', player.id);
    }
    if (cost.force) {
      let uids = (Array.isArray(chosenForceUids) && this.sumForceValue(player, chosenForceUids) >= cost.force)
        ? chosenForceUids
        : null;
      if (!uids && typeof pickForceCardsMRV === 'function') {
        const picked = pickForceCardsMRV(
          player,
          cost.force,
          card && card.uid != null ? [card.uid] : [],
          { dist: opponent ? this.range(player, opponent) : 3 }
        );
        if (Array.isArray(picked) && this.sumForceValue(player, picked) >= cost.force) {
          uids = picked;
        }
      }
      if (!uids) uids = this.pickExactForceCards(player, cost.force);
      if (!uids) return false;
      this.payForceFromHandOrGauge(player, uids);
      this.logMsg(`${player.name} spends ${cost.force} Force (${labelText}).`, 'force', player.id);
    }
    opt.apply(this, player, opponent, card, choiceKey);
    return true;
  }

  // Hakumen's Exceed: "All Gauge costs are reduced to 0 and treated as fully paid."
  gaugeCostsAreFree(player) {
    const char = CHARACTERS[player.characterKey];
    return !!(char && char.gaugeCostsFree && char.gaugeCostsFree(player));
  }

  actionForceCostFor(player) {
    const char = player && CHARACTERS[player.characterKey];
    if (!char || !char.actionForceCost) return 0;
    return typeof char.actionForceCost === 'function' ? (char.actionForceCost(player) || 0) : (char.actionForceCost || 0);
  }

  effectiveUltraGaugeCost(player, card) {
    if (!card || (card.type !== 'ultra' && !this.isFatalityCard(card))) return 0;
    if (this.gaugeCostsAreFree(player)) return 0;
    const exDelta = (card.isEX && card.exExtraGaugeCost) ? card.exExtraGaugeCost : 0;
    const char = CHARACTERS[player.characterKey];
    if (char && char.ultraCostAdjust && card.type === 'ultra') {
      const adj = char.ultraCostAdjust(player, card);
      if (adj != null) return Math.max(0, adj + exDelta);
    }
    if (card.freeIfEmptyHand) {
      const baseRef = card._baseCard || card;
      const inHand = player.hand && player.hand.some(c => c === card || c === baseRef || (baseRef.uid != null && c.uid === baseRef.uid));
      const inCharged = !!(player.chargedCard && (player.chargedCard === baseRef || (baseRef.uid != null && player.chargedCard.uid === baseRef.uid)));
      const subtract = card.isEX ? ((inHand ? 1 : 0) + (inCharged ? 0 : (inHand ? 1 : 0))) : (inHand ? 1 : 0);
      const rem = (player.hand ? player.hand.length : 0) - subtract;
      if (rem <= 0) return 0;
    }
    return (card.gaugeCost || 0) + exDelta;
  }

  effectiveStrikeForceCost(player, card) {
    return (card && card.forceCost) || 0;
  }

  canPayUltra(player, card) {
    if (!card || (card.type !== 'ultra' && !this.isFatalityCard(card))) return true;
    const cost = this.effectiveUltraGaugeCost(player, card);
    return this.gaugeCount(player) >= cost;
  }

  canPayStrikeCard(player, card, opts = {}) {
    if (!player || !card) return false;
    if (!this.isValidStrikeCard(player, card, opts)) return false;
    const effectiveCard = (opts.isEX && !card.isEX) ? this.buildExCard(card, opts.secondCard || card) : card;
    if (this.isFatalityCard(effectiveCard)) {
      if (opts.isInitiator === false) return false;
      if (!this.canPayUltra(player, effectiveCard)) return false;
      return true;
    }
    if (effectiveCard.type === 'ultra' && !this.canPayUltra(player, effectiveCard)) return false;
    const fCost = this.effectiveStrikeForceCost(player, effectiveCard);
    if (fCost > 0) {
      const excl = [];
      if (card.uid != null) excl.push(card.uid);
      if (opts.secondCard && opts.secondCard.uid != null) excl.push(opts.secondCard.uid);
      if (!this.canPayForce(player, fCost, excl.length ? excl : null)) return false;
    }
    return true;
  }

  // Take non-lethal damage (damage that floors at 1 life, can't cause a loss).
  // Used by Nagoriyuki's Exceed Normals.
  takeDamageNonLethal(player, amount) {
    player.life = Math.max(1, player.life - amount);
    this.logMsg(`${player.name} takes ${amount} non-lethal damage (now ${player.life} life).`, 'damage', player.id, { amount });
  }

  // Spend life as a cost (cannot spend down to 0 life; does not trigger hit/damage hooks).
  // Used by "Spend up to N life to draw that many cards" boosts (e.g. Gohadoken).
  spendLife(player, requested, maxAllowed = 5, sourceName = 'Boost') {
    if (!player) return 0;
    const cap = Math.min(Math.max(0, maxAllowed | 0), Math.max(0, (player.life || 1) - 1));
    const spend = Math.max(0, Math.min(cap, Number(requested || 0) | 0));
    if (spend > 0) {
      player.life -= spend;
      this.logMsg(`${player.name} spends ${spend} life (${sourceName}, now ${player.life} life).`, 'action', player.id);
    }
    return spend;
  }

  // True when `player` has an active Continuous Boost that forces the defender
  // to set their Strike card before the initiator (e.g. Hyakkishu's Fakeout).
  hasOpponentSetsFirstBoost(player) {
    return !!(player && Array.isArray(player.boostsInPlay) &&
      player.boostsInPlay.some(b => b.card && b.card.boost && b.card.boost.opponentSetsFirst));
  }

  // Get a character's max hand size (default 7 for all base-game characters,
  // but Goldlewis uses 9). Read from character definition or default to 7.
  getMaxHandSize(characterKey) {
    const char = CHARACTERS[characterKey];
    return (char && char.maxHandSize) || 7;
  }

  // Trigger "on Cancel" hooks for a character's Innate/Exceed. Called by
  // ui.js whenever a Cancel action is taken (see resolveCancelChoice).
  // This allows characters like Chipp and Ky to respond to Cancels.
  triggerOnCancelHooks(player, opponent) {
    if (player && Array.isArray(player.aiObs) && player.aiObs.length > 0) {
      const lastObs = player.aiObs[player.aiObs.length - 1];
      if (lastObs && lastObs.type === 'boost') {
        lastObs.canceled = true;
        if (opponent) lastObs.postBoostDist = Math.abs(player.pos - opponent.pos);
      }
    }
    const char = CHARACTERS[player.characterKey];
    if (!char) return null;
    // Exceeded characters fall back to their ordinary onCancel when they don't declare a
    // separate onCancelExceed — Chipp and Ky both branch on `player.exceeded` INSIDE
    // onCancel, so picking onCancelExceed and finding nothing used to silently disable
    // both of their Exceeds.
    const hook = (player.exceeded && char.onCancelExceed) || char.onCancel;
    if (hook) return hook(this, player, opponent);
    return null;
  }

  // Reset per-turn one-shot flags (like firstCancelThisTurn) when a player
  // gains control of a turn.
  resetTurnState(player) {
    player.turnState.firstCancelThisTurn = true;
    player.turnState.canceledThisTurn = false; // Sol Badguy: fresh "this turn" starts now
    player.turnState.strikeThisTurn = false; // Reset for Leo's Exceed "Revert when you end a turn without Striking"
    player.turnState.actionStrikeThisTurn = false; // Reset for Baiken/I-No Exceed POW bonus
    player.turnState.hadAdvantageThisTurn = false; // Reset for Laura's Advantage-turn passive
    player.turnState.fangRetreatUsedThisTurn = false; // Reset for F.A.N.G Normal passive once-per-turn Retreat 1
    player.turnState.scorpionPullDrawUsedThisTurn = false; // Reset for Scorpion Normal passive once-per-turn Pull Draw 1
    player.turnState.forceEdgeInnateBonusThisTurn = false; // Reset for Vega Scarlet Terror edge-innate boost
    player.turnState.guyPassThroughTriggered = false;
    player.turnState.skipDrawStep = false;
    player.turnState.spacesMovedThisTurn = 0;
    player.turnState.forcedStrikeCardKey = null;
    player.turnState.forcedWildSwing = false;
    player.turnState.forcedFaceUp = false;
    player.turnState.postDefenderSetTrigger = null;
    player.turnState.mrxExceedBuffPowSpd = 0;
  }

  resetPerTurnFlags(player) {
    this.resetTurnState(player);
  }

  beginTurn(playerId) {
    this.turn += 1;
    this.active = playerId;
    const p = this.P(playerId);
    this.resetTurnState(p);
  }

  // Trigger card-level cleanup effects (distinct from boost cleanup). Called after
  // each Strike, for cards that were used in that Strike and have cleanup text.
  // Example: Nagoriyuki's Innate modifies Specials to have "Cleanup: Draw 4. Discard 2."
  triggerCardCleanup(player, card) {
    if (!card) return;
    // Run both character-granted cleanup (Nagoriyuki's Innate/Exceed) and any
    // printed card.cleanup clause without one silently shadowing the other.
    const char = CHARACTERS[player.characterKey];
    const cleanups = [
      char && char.cardCleanupFor && char.cardCleanupFor(player, card),
      card.cleanup,
    ].filter(Boolean);
    for (const cleanup of cleanups) {
      if (cleanup.draw) this.draw(player, cleanup.draw);
      if (cleanup.discard) {
        const discardable = player.hand.filter(c => !this.isFatalityCard(c));
        const toDiscard = Math.min(cleanup.discard, discardable.length);
        if (toDiscard > 0) {
          const discarding = discardable.slice(0, toDiscard);
          for (const c of discarding) {
            player.hand = player.hand.filter(x => x.uid !== c.uid);
            player.discard.push(c);
            this.consumeKnownHandKey(player, c.key);
          }
          this.logMsg(`${player.name} discards ${toDiscard} card(s) from hand (${card.name} cleanup).`, 'discard', player.id);
        }
      }
      if (cleanup.loseArmor) {
        // Armor is per-Strike in this engine (no persistent player.armor pool),
        // so log the clause without mutating an unused property on player state.
        this.logMsg(`${player.name} loses all Armor (${card.name} cleanup).`, 'armor', player.id);
      }
      if (cleanup.nonLethalDamage) {
        // Nagoriyuki Exceed Normals: "Take 2 non-lethal damage"
        this.takeDamageNonLethal(player, cleanup.nonLethalDamage);
      }
      if (cleanup.revert) {
        this.doRevert(player);
      }
    }
  }

  // ---------- boosts ----------
  cardBoostForce(card) { return (card.boost && card.boost.force) || 0; }

  // Ultras count as 2 Force when used to pay a Force cost (Move, Boost, etc.) — per the
  // rulebook, everything else is worth 1. Centralized here so every payment surface
  // (Move's force picker, Boost's force picker, the AI's equivalents) agrees.
  forceValueOfCard(card) {
    if (!card || this.isFatalityCard(card)) return 0;
    return card.type === 'ultra' ? 2 : 1;
  }

  findCardInHandOrGauge(player, uid) {
    return player.hand.find(c => c.uid === uid) || player.gauge.find(c => c.uid === uid) || null;
  }

  // Sum the Force value (see forceValueOfCard) of a set of hand/gauge uids — this is
  // what a Force cost is actually checked against now, not raw card count.
  sumForceValue(player, uids) {
    return (uids || []).reduce((s, uid) => {
      const c = this.findCardInHandOrGauge(player, uid);
      return s + (c ? this.forceValueOfCard(c) : 0);
    }, 0);
  }

  payForceFromHandOrGauge(player, uids, reason) {
    const spent = [];
    for (const fUid of (uids || [])) {
      let fIdx = player.hand.findIndex(c => c.uid === fUid);
      if (fIdx !== -1) {
        if (this.isFatalityCard(player.hand[fIdx])) continue;
        const [c] = player.hand.splice(fIdx, 1);
        player.discard.push(c);
        this.consumeKnownHandKey(player, c.key);
        spent.push(c);
        continue;
      }
      fIdx = player.gauge.findIndex(c => c.uid === fUid);
      if (fIdx !== -1) {
        if (this.isFatalityCard(player.gauge[fIdx])) continue;
        const [c] = player.gauge.splice(fIdx, 1);
        player.discard.push(c);
        spent.push(c);
      }
    }
    if (spent.length > 0) {
      // Force VALUE spent, not raw card count — an Ultra spent this way is worth 2
      // Force on its own (see forceValueOfCard), so a single Ultra correctly logs
      // as "2 Force", not "1 Force" (the bug this comment replaced: the log used to
      // report spent.length, silently under-counting whenever an Ultra was among
      // the cards paid).
      const forceValue = spent.reduce((s, c) => s + this.forceValueOfCard(c), 0);
      // "You" needs first-person grammar ("pay"); every other player.name (a CPU
      // or a character name) takes third-person ("pays"). `reason` is expected to
      // already be phrased correctly for whichever player is paying (see call
      // sites — e.g. ui.js passes "your Move" for the human, "CPU's Move" for AI).
      const verb = player.name === 'You' ? 'pay' : 'pays';
      this.logMsg(`${player.name} ${verb} ${forceValue} Force for ${reason || 'a cost'}: ${spent.map(c => c.name).join(', ')} discarded.`, 'force', player.id);
      if (!this.silent && typeof EventBus !== 'undefined') {
        EventBus.emit('OnForcePitched', {
          playerId: player.id,
          forceValue,
          hasUltra: spent.some(c => c && c.type === 'ultra'),
          reason: reason || 'cost',
        });
      }
    }
    return spent;
  }

  // Play a Boost card without UI interaction (for forced Boost plays in character actions).
  // Attempts to pay the Force cost from available hand/gauge. Returns success/failure.
  playForcedBoost(player, opponent, card, opts = {}) {
    if (!card || !card.boost || this.isFatalityCard(card)) return false;
    const need = opts.ignoreCost ? 0 : this.cardBoostForce(card);
    const chosen = Array.isArray(opts.forceUids)
      ? opts.forceUids
      : (need > 0 ? this.pickExactForceCards(player, need, card.uid) : []);
    if (!chosen || (need > 0 && this.sumForceValue(player, chosen) < need)) return false; // Can't afford the Boost
    // Play it
    const forceUids = chosen;
    player.hand = player.hand.filter(c => c.uid !== card.uid);
    if (opts.fromZone !== 'gauge' && opts.fromZone !== 'deck' && opts.fromZone !== 'discard' && opts.fromZone !== 'attack') {
      this.consumeKnownHandKey(player, card.key);
    }
    if (forceUids.length > 0) {
      this.payForceFromHandOrGauge(player, forceUids, `the ${card.name} boost`);
    }
    this.logMsg(`${player.name} boosts with ${card.name}.`, 'boost', player.id);
    const ctx = {
      engine: this, player, opponent,
      namedCardKey: null, namedRange: null,
      targetBoostUid: null,
      pushPullDirection: null,
      moveDirection: null,
      eddieSpace: null,
      advanceSteps: null,
      teleportSpace: null,
      poisonCloudSpaces: null,
      galsiaSpace: null,
      lifeSpendForDraw: 0,
      gaugeOrMoveChoice: 'gauge',
      extra: {},
      handToGaugeUid: undefined,
      oppDiscardUid: undefined,
      deferOppHandDiscard: false,
      gaugeInsteadOfDiscard: false,
      grantBonusAction: false,
      grantTriggersStrike: false,
      grantMayTriggerStrike: false,
    };
    if (card.boost.toGaugeInstead) {
      player.gauge.push(card);
      this.logMsg(`${card.name} is added directly to ${player.name}'s Gauge.`, 'gauge', player.id);
      if (!opts.ignoreNow && card.boost.resolve) card.boost.resolve(ctx);
    } else if (card.boost.toFuhaInstead) {
      if (Array.isArray(player.fuhaCards) && player.fuhaCards.length < 3) {
        player.fuhaCards.push(card);
        this.logMsg(`${card.name} is placed onto ${player.name}'s Character Card as Fuha (${player.fuhaCards.length}/3).`, 'action', player.id);
      } else {
        player.discard.push(card);
        this.logMsg(`${player.name}'s Fuha is full (3/3); ${card.name} is discarded.`, 'discard', player.id);
      }
      if (!opts.ignoreNow && card.boost.resolve) card.boost.resolve(ctx);
    } else if (card.boost.continuous) {
      const entry = { card, ownerId: player.id };
      if (opts.sustainOnce) {
        entry._sustainOnce = true;
      }
      if (card.boost.expireToGaugeAfterTurns) {
        entry.turnsUntilExpire = card.boost.expireToGaugeAfterTurns;
        entry._skipNextExpiryCheck = true;
      }
      if (card.boost.expireToGaugeAtStartOfNextTurn) {
        entry.turnsUntilStartExpire = 1;
      }
      const recipient = ((card.boost.targetPlayer === 'opponent' || card.boost.continuousToOpponent || opts.continuousToOpponent) && opponent)
        ? opponent : player;
      recipient.boostsInPlay.push(entry);
      if (recipient !== player) {
        this.logMsg(`${card.name} is added to ${recipient.name}'s Boost area (continuous${opts.sustainOnce ? ', sustained' : ''}).`, 'boost', player.id);
      } else {
        this.logMsg(`${card.name} is now in play (continuous).`, 'boost', player.id);
      }
      if (!opts.ignoreNow) {
        if (card.boost.nowDraw) this.draw(player, card.boost.nowDraw);
        if (card.boost.nowClose) this.closeSelf(player, opponent, card.boost.nowClose);
        if (card.boost.resolve) card.boost.resolve(ctx);
      }
    } else {
      if (!opts.ignoreNow) {
        if (card.boost.nowDraw) this.draw(player, card.boost.nowDraw);
        if (card.boost.nowClose) this.closeSelf(player, opponent, card.boost.nowClose);
        if (card.boost.resolve) card.boost.resolve(ctx);
      }
      if (ctx.gaugeInsteadOfDiscard) player.gauge.push(card);
      else player.discard.push(card);
    }
    if (opts.outFlags && !opts.suppressBonusActionAndStrike) {
      const charDef = CHARACTERS[player.characterKey];
      const mayStrike = !!(card.boost.continuous && charDef && charDef.mayStrikeAfterContinuousBoost) || !!card.boost.mayTriggerStrike || !!ctx.grantMayTriggerStrike;
      opts.outFlags.triggersStrike = !!opts.outFlags.triggersStrike || !!card.boost.triggersStrike || !!ctx.grantTriggersStrike;
      opts.outFlags.bonusAction = !!opts.outFlags.bonusAction || !!card.boost.bonusAction || !!ctx.grantBonusAction;
      opts.outFlags.mayTriggerStrike = !!opts.outFlags.mayTriggerStrike || mayStrike;
      opts.outFlags.freeCriticalOnFollowupStrike = !!opts.outFlags.freeCriticalOnFollowupStrike || !!(mayStrike && player.exceeded && charDef && charDef.mayStrikeAfterContinuousBoost);
    }
    return true;
  }

  playBoost(player, opponent, uid, forceCardsUids, extra) {
    player._tailwindUsedThisAction = false;
    const idx = player.hand.findIndex(c => c.uid === uid);
    if (idx === -1) return { ok: false, reason: 'not in hand' };
    const card = player.hand[idx];
    if (!card.boost || this.isFatalityCard(card)) return { ok: false, reason: 'cannot boost fatality' };
    const need = this.cardBoostForce(card);
    const paidValue = this.sumForceValue(player, forceCardsUids);
    if (paidValue < need) return { ok: false, reason: 'incorrect force payment' };
    // Boosting instead of attacking is itself a read: record cardKey and cancelability
    // so belief updates can distinguish passive batteries/traps, Cancel commits, and
    // declined Cancels (see handLikelihood and Layer 1 bayesian-updater).
    const boostObs = {
      type: 'boost',
      dist: Math.abs(player.pos - (opponent ? opponent.pos : player.pos)),
      cardKey: card.key,
      isCancelable: !!(card.boost && card.boost.cancelable),
      canceled: false,
      postBoostDist: null,
    };
    this.recordObservation(player, boostObs);
    // pay force (discard the extra cards, can come from hand or gauge)
    player.hand.splice(idx, 1);
    this.consumeKnownHandKey(player, card.key);
    this.payForceFromHandOrGauge(player, forceCardsUids, `the ${card.name} boost`);
    this.logMsg(`${player.name} boosts with ${card.name}.`, 'boost', player.id);
    if (!this.silent && typeof EventBus !== 'undefined') {
      EventBus.emit('OnNeutralAction', {
        playerId: player.id,
        kind: 'boost',
        cardKey: card.key,
        cardName: card.name,
      });
    }
    const ctx = {
      engine: this, player, opponent,
      namedCardKey: extra && extra.namedCardKey, namedRange: extra && extra.namedRange,
      targetBoostUid: extra && extra.targetBoostUid,
      // GG Cross's push/pull choice and Rainwater's advance/retreat choice — same
      // "UI resolves the choice up front, passes the answer through `extra`"
      // pattern already established for namedCardKey/namedRange/targetBoostUid
      // above, not a new mechanism.
      pushPullDirection: extra && extra.pushPullDirection,
      moveDirection: extra && extra.moveDirection,
      // Zato-1's Invite Hell boost ("Place Eddie in any space") — the space is chosen
      // up front by the UI/AI and passed through `extra`, same as every other
      // boost-time target above.
      eddieSpace: extra && extra.eddieSpace,
      advanceSteps: extra && extra.advanceSteps,
      teleportSpace: extra && extra.teleportSpace,
      whirlwindChoice: extra && extra.whirlwindChoice,
      whirlwindDelta: extra && extra.whirlwindDelta,
      poisonCloudSpaces: extra && extra.poisonCloudSpaces,
      galsiaSpace: extra && extra.galsiaSpace != null ? extra.galsiaSpace : null,
      lifeSpendForDraw: extra && extra.lifeSpendForDraw != null ? extra.lifeSpendForDraw : 0,
      gaugeOrMoveChoice: (extra && extra.gaugeOrMoveChoice) || 'gauge',
      extra: extra || {},
      handToGaugeUid: extra ? extra.handToGaugeUid : undefined,
      oppDiscardUid: extra ? extra.oppDiscardUid : undefined,
      deferOppHandDiscard: !!(extra && extra.deferOppHandDiscard),
      gaugeInsteadOfDiscard: false,
      grantBonusAction: false,
      grantTriggersStrike: false,
      grantMayTriggerStrike: false,
    };
    let triggersStrike = false;
    let bonusAction = false;
    let mayTriggerStrike = false;
    let freeCriticalOnFollowupStrike = false;

    // Winter Mantis's "Spend up to 2 Force. For each spent, Push 1 and draw 2." —
    // a SEPARATE, optional Force cost layered on top of (not instead of) the
    // card's own normal boost.force cost above — paid the same way (hand or
    // gauge), amount chosen by the UI ahead of time (`extra.bonusForceUids`,
    // capped server-side at optionalForceSpend.max regardless of what the UI
    // sends, so a compromised/buggy client can't overspend).
    if (card.boost.optionalForceSpend) {
      ctx.preOptionalForceDiscardLen = player.discard.length;
      const uids = (extra && extra.bonusForceUids) || [];
      const maxAllowed = card.boost.optionalForceSpend.max;
      const minRequired = card.boost.optionalForceSpend.min || 0;
      // Select only unique cards whose cumulative Force value stays within maxAllowed
      // (Ultras count as 2 Force, so slicing by card count would overspend).
      const toPay = [];
      let spend = 0;
      const seen = new Set();
      for (const fUid of uids) {
        if (seen.has(fUid)) continue;
        const c = this.findCardInHandOrGauge(player, fUid);
        if (!c) continue;
        const val = this.forceValueOfCard(c);
        if (spend + val <= maxAllowed) {
          seen.add(fUid);
          toPay.push(fUid);
          spend += val;
        }
      }
      if (toPay.length > 0 && spend >= minRequired) {
        this.payForceFromHandOrGauge(player, toPay, `the ${card.name} boost's optional spend`);
        ctx.bonusForceSpent = spend;
      } else {
        ctx.bonusForceSpent = 0;
      }
    }

    // Shared boost.choice handler used by toGaugeInstead, continuous, and one-shot boosts.
    const resolveBoostChoice = () => {
      let pendingChoiceResult = null;
      if (card.boost.forcedFaceUp && player.turnState) {
        player.turnState.forcedFaceUp = true;
      }
      if ((card.boost.forcedWildSwing || (card.boost.choice && card.boost.choice.forcedWildSwing)) && player.turnState) {
        player.turnState.forcedWildSwing = true;
      }
      if (card.boost.postDefenderSetTrigger && player.turnState) {
        player.turnState.postDefenderSetTrigger = card.boost.postDefenderSetTrigger;
      }
      if (!card.boost.choice) return null;
      const ch = card.boost.choice;
      switch (ch.kind) {
        case 'discard_continuous_boost': {
          const payNeed = ch.payCost || 0;
          let paid = payNeed === 0;
          if (payNeed > 0) {
            if (extra && extra.payChoiceCost === false) {
              paid = false;
            } else if (extra && Array.isArray(extra.choiceCostForceUids) && this.sumForceValue(player, extra.choiceCostForceUids) >= payNeed) {
              this.payForceFromHandOrGauge(player, extra.choiceCostForceUids, `the ${card.name} choice cost`);
              paid = true;
            } else if (extra && extra.payChoiceCost) {
              const autoUids = this.pickExactForceCards(player, payNeed);
              if (autoUids) {
                this.payForceFromHandOrGauge(player, autoUids, `the ${card.name} choice cost`);
                paid = true;
              }
            } else {
              // Only auto-pay if there is actually another boost in play to discard and caller did not decline
              const hasOtherTarget = (opponent && opponent.boostsInPlay.some(b => b.card && b.card.uid !== card.uid))
                || player.boostsInPlay.some(b => b.card && b.card.uid !== card.uid);
              if (hasOtherTarget) {
                const autoUids = this.pickExactForceCards(player, payNeed);
                if (autoUids) {
                  this.payForceFromHandOrGauge(player, autoUids, `the ${card.name} choice cost`);
                  paid = true;
                }
              }
            }
          }
          if (paid) {
            this.discardContinuousBoostInPlay(player, opponent, extra && extra.targetBoostUid);
          }
          break;
        }
        case 'discard_boost': {
          // Search discard for a Continuous Boost; you may play it, paying costs (C. Viper Temple Massage).
          const contInDiscard = player.discard.filter(c => c && c.boost && c.boost.continuous && !this.isFatalityCard(c));
          if (contInDiscard.length > 0 && !(extra && extra.targetBoostUid === null)) {
            const wantUid = extra && extra.targetBoostUid;
            let chosenCard = wantUid ? contInDiscard.find(c => c.uid === wantUid) : null;
            if (!chosenCard) {
              chosenCard = contInDiscard.find(c => this.pickExactForceCards(player, this.cardBoostForce(c), c.uid) != null) || null;
            }
            if (chosenCard) {
              const dIdx = player.discard.findIndex(c => c.uid === chosenCard.uid);
              if (dIdx !== -1) {
                player.discard.splice(dIdx, 1);
                const forcedFlags = {};
                const played = this.playForcedBoost(player, opponent, chosenCard, {
                  fromZone: 'discard',
                  forceUids: extra && Array.isArray(extra.discardBoostForceUids) ? extra.discardBoostForceUids : undefined,
                  outFlags: forcedFlags,
                });
                if (!played) {
                  player.discard.splice(dIdx, 0, chosenCard);
                } else {
                  if (forcedFlags.triggersStrike) triggersStrike = true;
                  if (forcedFlags.bonusAction) bonusAction = true;
                  if (forcedFlags.mayTriggerStrike) mayTriggerStrike = true;
                  if (forcedFlags.freeCriticalOnFollowupStrike) freeCriticalOnFollowupStrike = true;
                }
              }
            }
          }
          break;
        }
        case 'deck_arrange': {
          const peeked = this.peekTopN(player, ch.count || 3);
          if (extra && extra.deferDeckArrange && peeked.length > 0) {
            pendingChoiceResult = { pendingDeckArrange: true, peeked };
          } else {
            this.resolveDeckArrange(player, opponent, peeked, ch, extra && extra.deckArrange, card.boost.afterArrange, card.name);
          }
          break;
        }
        case 'opp_hand_discard': {
          if (extra && extra.deferOppHandDiscard && opponent && opponent.hand.length > 0) {
            this.recordHandReveal(opponent);
            pendingChoiceResult = { pendingOppHandDiscard: true };
          } else if (opponent && opponent.hand.length > 0) {
            const u = extra && extra.oppDiscardUid;
            if (u) this.discardFromHand(opponent, u);
            else this.randomDiscardFromHand(opponent, 1);
          }
          break;
        }
        case 'deck_search': {
          if (extra && extra.deferDeckSearch && player.deck.length > 0) {
            pendingChoiceResult = { pendingDeckSearch: true, discardDownTo: ch.discardDownTo, maySkipDraw: ch.maySkipDraw };
          } else {
            if (extra && extra.deckSearchCardUid) {
              const sIdx = player.deck.findIndex(c => c.uid === extra.deckSearchCardUid);
              if (sIdx !== -1) {
                const [c] = player.deck.splice(sIdx, 1);
                player.hand.push(c);
                this.logMsg(`${player.name} searches their deck for ${c.name} and adds it to hand.`, 'deck', player.id);
                this.shuffleDeck(player);
              }
            } else if (player.deck.length > 0) {
              const c = player.deck.pop();
              player.hand.push(c);
              this.logMsg(`${player.name} searches their deck for ${c.name} and adds it to hand.`, 'deck', player.id);
              this.shuffleDeck(player);
            }
            if (ch.discardDownTo != null && player.hand.length > ch.discardDownTo) {
              const needed = player.hand.length - ch.discardDownTo;
              const discUids = (extra && extra.discardUids) || [];
              let discCount = 0;
              for (const du of discUids) {
                if (discCount >= needed) break;
                if (this.discardFromHand(player, du)) discCount++;
              }
              while (player.hand.length > ch.discardDownTo) {
                this.randomDiscardFromHand(player, 1);
              }
            }
            if (ch.maySkipDraw && (!extra || extra.skipDrawStep !== false)) {
              player.turnState.skipDrawStep = true;
              this.logMsg(`${player.name} chooses to skip their draw step this turn.`, 'action', player.id);
            }
          }
          break;
        }
        case 'deck_peek_choice': {
          const topCard = player.deck.length > 0 ? player.deck[player.deck.length - 1] : null;
          if (topCard) {
            if (!Array.isArray(player.knownDeckTop)) player.knownDeckTop = [];
            if (player.knownDeckTop[player.knownDeckTop.length - 1] !== topCard.key) player.knownDeckTop.push(topCard.key);
          }
          if (extra && extra.deferDeckPeek && topCard) {
            pendingChoiceResult = { pendingDeckPeek: true, peeked: topCard };
          } else {
            if (ch.mayDiscard && extra && extra.discardDeckTop && topCard) {
              player.deck.pop();
              if (Array.isArray(player.knownDeckTop) && player.knownDeckTop.length > 0) player.knownDeckTop.pop();
              if (Array.isArray(player.publicKnownDeckTop) && player.publicKnownDeckTop.length > 0) player.publicKnownDeckTop.pop();
              player.discard.push(topCard);
              this.logMsg(`${player.name} discards ${topCard.name} from the top of their deck.`, 'discard', player.id);
            } else if (extra && extra.strikeOrGaugeChoice === 'strike') {
              triggersStrike = true;
            } else if (ch.mayStrikeOrGauge && topCard) {
              player.deck.pop();
              if (Array.isArray(player.knownDeckTop) && player.knownDeckTop.length > 0) player.knownDeckTop.pop();
              if (Array.isArray(player.publicKnownDeckTop) && player.publicKnownDeckTop.length > 0) player.publicKnownDeckTop.pop();
              player.gauge.push(topCard);
              this.logMsg(`${player.name} adds ${topCard.name} from top of deck to Gauge.`, 'gauge', player.id);
            }
          }
          break;
        }
        case 'opp_deck_peek': {
          const oppTop = opponent && opponent.deck.length > 0 ? opponent.deck[opponent.deck.length - 1] : null;
          if (oppTop) {
            if (!Array.isArray(opponent.knownDeckTop)) opponent.knownDeckTop = [];
            if (opponent.knownDeckTop[opponent.knownDeckTop.length - 1] !== oppTop.key) opponent.knownDeckTop.push(oppTop.key);
            if (!Array.isArray(opponent.publicKnownDeckTop)) opponent.publicKnownDeckTop = [];
            if (opponent.publicKnownDeckTop[opponent.publicKnownDeckTop.length - 1] !== oppTop.key) opponent.publicKnownDeckTop.push(oppTop.key);
            this.logMsg(`${player.name} looks at the top card of ${opponent.name}'s deck: ${oppTop.name}.`, 'deck', player.id);
          }
          if (extra && extra.deferOppDeckPeek && oppTop && !ch.peekOnly) {
            pendingChoiceResult = { pendingOppDeckPeek: true, peeked: oppTop };
          } else if (ch.mayDiscard && extra && extra.discardOppDeckTop && oppTop) {
            opponent.deck.pop();
            if (Array.isArray(opponent.knownDeckTop) && opponent.knownDeckTop.length > 0) opponent.knownDeckTop.pop();
            if (Array.isArray(opponent.publicKnownDeckTop) && opponent.publicKnownDeckTop.length > 0) opponent.publicKnownDeckTop.pop();
            opponent.discard.push(oppTop);
            this.logMsg(`${player.name} discards ${oppTop.name} from top of ${opponent.name}'s deck.`, 'discard', player.id);
          }
          break;
        }
        case 'hand_to_deck_top': {
          if (extra && extra.deferHandToDeckTop && player.hand.length > 0) {
            pendingChoiceResult = { pendingHandToDeckTop: true };
          } else if (!(ch.optional && extra && extra.handToDeckTopUid === null)) {
            const hUid = extra && extra.handToDeckTopUid;
            const hIdx = hUid ? player.hand.findIndex(c => c.uid === hUid) : 0;
            if (hIdx !== -1 && player.hand.length > 0) {
              const [c] = player.hand.splice(hIdx, 1);
              this.consumeKnownHandKey(player, c.key);
              player.deck.push(c);
              if (!Array.isArray(player.knownDeckTop)) player.knownDeckTop = [];
              player.knownDeckTop.push(c.key);
              this.logMsg(`${player.name} places ${c.name} from hand on top of deck.`, 'deck', player.id);
            }
          }
          if (ch.maySkipDraw && (!extra || extra.skipDrawStep !== false)) {
            player.turnState.skipDrawStep = true;
            this.logMsg(`${player.name} chooses to skip their draw step this turn.`, 'action', player.id);
          }
          break;
        }
        case 'hand_multi_discard': {
          if (ch.revealOppHand && opponent) {
            this.recordHandReveal(opponent);
          }
          if (extra && extra.deferHandMultiDiscard) {
            pendingChoiceResult = { pendingHandMultiDiscard: true };
          } else {
            const discUids = (extra && extra.discardUids) || [];
            for (const du of discUids) {
              this.discardFromHand(player, du);
            }
          }
          break;
        }
        case 'opp_hand_normals_discard': {
          if (opponent) {
            const normals = opponent.hand.filter(c => c.type === 'normal');
            const reqCount = ch.count || 3;
            if (normals.length >= reqCount) {
              if (extra && extra.deferOppHandNormalsDiscard) {
                pendingChoiceResult = { pendingOppHandNormalsDiscard: true, count: reqCount };
              } else if (extra && Array.isArray(extra.oppNormalDiscardUids) && extra.oppNormalDiscardUids.length === reqCount) {
                for (const du of extra.oppNormalDiscardUids) {
                  this.discardFromHand(opponent, du);
                }
              } else {
                const picked = normals
                  .slice()
                  .sort((a, b) => ((a.pow || 0) + (a.spd || 0) * 0.25) - ((b.pow || 0) + (b.spd || 0) * 0.25))
                  .slice(0, reqCount);
                for (const c of picked) {
                  this.discardFromHand(opponent, c.uid);
                }
                this.logMsg(`${opponent.name} discards ${picked.length} Normals (without revealing hand).`, 'discard', opponent.id);
              }
            } else {
              this.recordHandReveal(opponent);
              const toDisc = opponent.hand.filter(c => c.type === 'normal');
              for (const c of toDisc) {
                this.discardFromHand(opponent, c.uid);
              }
              this.logMsg(`${opponent.name} reveals hand and discards all Normals (${toDisc.length} discarded).`, 'discard', opponent.id);
            }
          }
          break;
        }
        case 'boost_target_bounce': {
          this.bounceContinuousBoostInPlay(player, opponent, extra && extra.targetBoostUid);
          if (ch.drawOrAction) {
            if (extra && extra.drawOrActionChoice === 'action') bonusAction = true;
            else this.draw(player, 1);
          }
          break;
        }
        case 'draw_or_strike': {
          if (extra && extra.drawOrStrikeChoice === 'draw') {
            this.draw(player, 1);
          } else if (extra && extra.drawOrStrikeChoice === 'decline') {
            // Optional "may draw 1 or Strike" declined
          } else {
            triggersStrike = true;
          }
          break;
        }
        case 'zone_to_hand': {
          const zoneName = ch.zone || 'gauge';
          const srcZone = player[zoneName] || [];
          if (extra && extra.deferZoneToHand && srcZone.length > 0) {
            pendingChoiceResult = { pendingZoneToHand: true, zone: zoneName };
          } else {
            const zUid = extra && extra.zoneCardUid;
            const zIdx = zUid ? srcZone.findIndex(c => c.uid === zUid) : (srcZone.length - 1);
            if (zIdx !== -1 && srcZone.length > 0) {
              const [c] = srcZone.splice(zIdx, 1);
              player.hand.push(c);
              this.logMsg(`${player.name} returns ${c.name} from ${zoneName} to hand.`, 'hand', player.id);
            }
            if (ch.maySkipDraw && (!extra || extra.skipDrawStep !== false)) {
              player.turnState.skipDrawStep = true;
              this.logMsg(`${player.name} chooses to skip their draw step this turn.`, 'action', player.id);
            }
          }
          break;
        }
        case 'optional_opp_move': {
          const dir = ch.direction || 'push';
          const amt = ch.amount || 1;
          const chosenDir = extra && extra.pushPullDirection;
          if (chosenDir !== 'skip' && chosenDir !== 'decline' && chosenDir !== null && opponent) {
            if (dir === 'pull') this.pullTowardWithoutPassing(opponent, player, amt);
            else this.pushAway(opponent, player, amt);
          }
          break;
        }
        case 'optional_hand_to_gauge': {
          if (extra && extra.handToGaugeUid) {
            const hIdx = player.hand.findIndex(c => c.uid === extra.handToGaugeUid);
            if (hIdx !== -1) {
              const [c] = player.hand.splice(hIdx, 1);
              this.consumeKnownHandKey(player, c.key);
              player.gauge.push(c);
              this.logMsg(`${player.name} adds ${c.name} from hand to Gauge.`, 'gauge', player.id);
            }
          }
          break;
        }
      }
      return pendingChoiceResult;
    };

    if (card.boost.toGaugeInstead) {
      if (card.boost.nowDraw) this.draw(player, card.boost.nowDraw);
      if (card.boost.nowClose) this.closeSelf(player, opponent, card.boost.nowClose);
      const pendingChoiceResult = resolveBoostChoice();
      player.gauge.push(card);
      this.logMsg(`${card.name} is added directly to ${player.name}'s Gauge.`, 'gauge', player.id);
      if (card.boost.resolve) card.boost.resolve(ctx);
      bonusAction = !!card.boost.bonusAction || !!ctx.grantBonusAction || bonusAction;
      triggersStrike = !!card.boost.triggersStrike || !!ctx.grantTriggersStrike || triggersStrike;
      mayTriggerStrike = !!card.boost.mayTriggerStrike || !!ctx.grantMayTriggerStrike || mayTriggerStrike;
      if (pendingChoiceResult) {
        return { ok: true, ...pendingChoiceResult, triggersStrike, bonusAction, card, mayTriggerStrike, freeCriticalOnFollowupStrike };
      }
    } else if (card.boost.toFuhaInstead) {
      if (Array.isArray(player.fuhaCards) && player.fuhaCards.length < 3) {
        player.fuhaCards.push(card);
        this.logMsg(`${card.name} is placed onto ${player.name}'s Character Card as Fuha (${player.fuhaCards.length}/3).`, 'action', player.id);
      } else {
        player.discard.push(card);
        this.logMsg(`${player.name}'s Fuha is full (3/3); ${card.name} is discarded.`, 'discard', player.id);
      }
      if (card.boost.resolve) card.boost.resolve(ctx);
      bonusAction = !!card.boost.bonusAction || !!ctx.grantBonusAction;
      triggersStrike = !!card.boost.triggersStrike || !!ctx.grantTriggersStrike;
      mayTriggerStrike = !!card.boost.mayTriggerStrike || !!ctx.grantMayTriggerStrike;
    } else if (card.boost.continuous) {
      const entry = { card, ownerId: player.id };
      if (card.boost.expireToGaugeAfterTurns) {
        entry.turnsUntilExpire = card.boost.expireToGaugeAfterTurns;
        entry._skipNextExpiryCheck = true;
      }
      if (card.boost.expireToGaugeAtStartOfNextTurn) {
        entry.turnsUntilStartExpire = 1;
      }
      const boostRecipient = ((card.boost.targetPlayer === 'opponent' || card.boost.continuousToOpponent) && opponent) ? opponent : player;
      boostRecipient.boostsInPlay.push(entry);
      if (boostRecipient !== player) {
        this.logMsg(`${card.name} attaches to ${opponent.name} as a Continuous Boost.`, 'boost', player.id);
      }
      if (this.usesMines(player) && opponent && !this.gameOver) {
        this.placeMine(player, opponent.pos, card.name);
      }
      mayTriggerStrike = !!CHARACTERS[player.characterKey].mayStrikeAfterContinuousBoost || !!card.boost.mayTriggerStrike;
      freeCriticalOnFollowupStrike = mayTriggerStrike && player.exceeded && !!CHARACTERS[player.characterKey].mayStrikeAfterContinuousBoost;
      if (card.boost.nowDraw) this.draw(player, card.boost.nowDraw);
      if (card.boost.nowClose) this.closeSelf(player, opponent, card.boost.nowClose);

      const pendingChoiceResult = resolveBoostChoice();

      if (card.boost.resolve) card.boost.resolve(ctx);
      triggersStrike = !!card.boost.triggersStrike || !!ctx.grantTriggersStrike || triggersStrike;
      bonusAction = !!card.boost.bonusAction || !!ctx.grantBonusAction || bonusAction;
      if (pendingChoiceResult) {
        return { ok: true, ...pendingChoiceResult, triggersStrike, bonusAction, card, mayTriggerStrike, freeCriticalOnFollowupStrike };
      }
    } else {
      if (card.boost.nowDraw) this.draw(player, card.boost.nowDraw);
      if (card.boost.nowClose) this.closeSelf(player, opponent, card.boost.nowClose);
      const pendingChoiceResult = resolveBoostChoice();
      if (card.boost.resolve) card.boost.resolve(ctx);
      if (card.boost.choice && card.boost.choice.thenHandToGauge && player.hand.length > 0) {
        const gUid = extra && extra.handToGaugeUid;
        const gIdx = gUid ? player.hand.findIndex(c => c.uid === gUid) : 0;
        if (gIdx !== -1) {
          const [gc] = player.hand.splice(gIdx, 1);
          this.consumeKnownHandKey(player, gc.key);
          player.gauge.push(gc);
          this.logMsg(`${player.name} adds ${gc.name} from hand to Gauge (${card.name}).`, 'gauge', player.id);
        }
      }
      if (ctx.gaugeInsteadOfDiscard) player.gauge.push(card);
      else if (ctx.returnBoostToHand) {
        player.hand.push(card);
        this.logMsg(`${player.name}'s ${card.name} returns to hand.`, 'boost', player.id);
      } else if (card.boost.sealAfterUse) {
        player.sealedCards.push(card);
        this.logMsg(`${player.name}'s ${card.name} is sealed.`, 'seal', player.id);
      } else player.discard.push(card);
      bonusAction = !!card.boost.bonusAction || !!ctx.grantBonusAction || bonusAction;
      triggersStrike = !!card.boost.triggersStrike || !!ctx.grantTriggersStrike || triggersStrike;
      mayTriggerStrike = !!card.boost.mayTriggerStrike || !!ctx.grantMayTriggerStrike || mayTriggerStrike;
      if (pendingChoiceResult) {
        return { ok: true, ...pendingChoiceResult, triggersStrike, bonusAction, card, mayTriggerStrike, freeCriticalOnFollowupStrike };
      }
    }
    boostObs.postBoostDist = Math.abs(player.pos - (opponent ? opponent.pos : player.pos));
    return { ok: true, triggersStrike, bonusAction, card, mayTriggerStrike, freeCriticalOnFollowupStrike };
  }

  // aggregate continuous-boost stat bonuses currently active for a player
  activeBoostMods(player) {
    const mods = {
      pow: 0, spd: 0, arm: 0, grd: 0, ignoreArmor: false, ignoreGuard: false, rangeImmuneRanges: [], stunImmune: false,
      initiatorStatMods: { pow: 0, spd: 0, arm: 0, grd: 0 },
      defenderStatMods: { pow: 0, spd: 0, arm: 0, grd: 0 },
      opponentPowMod: 0,
      doublePositivePowBonuses: false,
      spdBonusIfBonusPowAtLeast: null,
      conditionalAttackBuffs: [],
      afterLoseAllArmor: false,
      // boostsInPlay only ever holds continuous boosts, so checking own entries
      // excludes hostile opponent-attached debuffs (e.g., Faust's Snip Snip Snip).
      hasOwnContinuousBoost: (player.boostsInPlay || []).some(b => !b.ownerId || b.ownerId === player.id),
    };
    for (const b of player.boostsInPlay) {
      const sm = (b.card.boost && b.card.boost.statMods) || {};
      mods.pow += sm.pow || 0; mods.spd += sm.spd || 0;
      mods.arm += sm.arm || 0; mods.grd += sm.grd || 0;
      const ism = (b.card.boost && b.card.boost.initiatorStatMods) || null;
      if (ism) {
        mods.initiatorStatMods.pow += ism.pow || 0;
        mods.initiatorStatMods.spd += ism.spd || 0;
        mods.initiatorStatMods.arm += ism.arm || 0;
        mods.initiatorStatMods.grd += ism.grd || 0;
      }
      const dsm = (b.card.boost && b.card.boost.defenderStatMods) || null;
      if (dsm) {
        mods.defenderStatMods.pow += dsm.pow || 0;
        mods.defenderStatMods.spd += dsm.spd || 0;
        mods.defenderStatMods.arm += dsm.arm || 0;
        mods.defenderStatMods.grd += dsm.grd || 0;
      }
      if (b.card.boost.powPerGaugeCardMax) {
        mods.pow += Math.min(b.card.boost.powPerGaugeCardMax, this.gaugeCount(player));
      }
      if (b.card.boost.ignoreArmor) mods.ignoreArmor = true;
      if (b.card.boost.ignoreGuard) mods.ignoreGuard = true;
      if (b.card.boost.doublePositivePowBonuses) mods.doublePositivePowBonuses = true;
      if (b.card.boost.spdBonusIfBonusPowAtLeast) {
        mods.spdBonusIfBonusPowAtLeast = b.card.boost.spdBonusIfBonusPowAtLeast;
      }
      if (b.card.boost.conditionalAttackBuff) {
        mods.conditionalAttackBuffs.push(b.card.boost.conditionalAttackBuff);
      }
      if (b.card.boost.afterLoseAllArmor) {
        mods.afterLoseAllArmor = true;
      }
      // Mirrors ai.js's boostModsFromKeys (same shape, kept in sync deliberately) —
      // this is the AI's-own-boosts path (full info); that one is the public,
      // opponent-facing path (boost keys only). Cammy's CQC boost / Zangief's
      // Ultimate Atomic Buster boost are the current examples of each.
      if (b.card.boost.rangeImmuneRanges) mods.rangeImmuneRanges = mods.rangeImmuneRanges.concat(b.card.boost.rangeImmuneRanges);
      if (b.card.boost.stunImmune) mods.stunImmune = true;
      if (b.card.boost.grantsBeforeClose) mods.grantsBeforeClose = (mods.grantsBeforeClose || 0) + b.card.boost.grantsBeforeClose;
      if (b.card.boost.grantsBeforeCloseWithBonus) {
        const amt = typeof b.card.boost.grantsBeforeCloseWithBonus === 'number'
          ? b.card.boost.grantsBeforeCloseWithBonus
          : (b.card.boost.grantsBeforeCloseWithBonus.amount || 0);
        mods.grantsBeforeClose = (mods.grantsBeforeClose || 0) + amt;
      }
      if (b.card.boost.grantsBeforeAdvance) mods.grantsBeforeAdvance = (mods.grantsBeforeAdvance || 0) + b.card.boost.grantsBeforeAdvance;
      if (b.card.boost.grantsNormalsBeforeAdvance) mods.grantsNormalsBeforeAdvance = (mods.grantsNormalsBeforeAdvance || 0) + b.card.boost.grantsNormalsBeforeAdvance;
      if (b.card.boost.grantsBeforePull) mods.grantsBeforePull = (mods.grantsBeforePull || 0) + b.card.boost.grantsBeforePull;
      if (b.card.boost.grantsBeforeRetreat) mods.grantsBeforeRetreat = (mods.grantsBeforeRetreat || 0) + b.card.boost.grantsBeforeRetreat;
      if (b.card.boost.rangeMaxBonus) mods.rangeMaxBonus = (mods.rangeMaxBonus || 0) + b.card.boost.rangeMaxBonus;
      if (b.card.boost.rangeMinBonus) mods.rangeMinBonus = (mods.rangeMinBonus || 0) + b.card.boost.rangeMinBonus;
      if (b.card.boost.normalsRangeBonus) mods.normalsRangeBonus = (mods.normalsRangeBonus || 0) + b.card.boost.normalsRangeBonus;
      if (b.card.boost.normalsRangeMinBonus) mods.normalsRangeMinBonus = (mods.normalsRangeMinBonus || 0) + b.card.boost.normalsRangeMinBonus;
      if (b.card.boost.wallJumpEdgeBonus) mods.wallJumpEdgeBonus = true;
      // C. Viper's Burning Dance boost: "[+] Opponent has +3 POW" (see the
      // cross-player oppPowDebuff aggregation in liveStats above for the other
      // half of this field's usage).
      if (b.card.boost.opponentPowMod) mods.opponentPowMod += b.card.boost.opponentPowMod;
    }
    return mods;
  }

  // Turn-boundary boost expiry (see the `expireToGaugeAfterTurns` comment in
  // playBoost above) — call once at the end of THIS player's own non-strike turn
  // only (a Strike already ends every continuous boost's life via cleanupBoosts
  // before this would ever run for that boost). Decrements any boost carrying a
  // `turnsUntilExpire` counter; at 0, converts it straight to Gauge instead of
  // waiting for a Strike that may never come.
  // `_skipNextExpiryCheck` (set once, in playBoost, at creation time) absorbs the
  // very first call — the one that fires in the same action the boost was played
  // in — so the countdown genuinely starts on the NEXT turn, matching the card's
  // own "At the end of your next turn..." text rather than firing immediately.
  checkBoostExpiry(player) {
    const keep = [];
    for (const b of player.boostsInPlay) {
      if (b.turnsUntilExpire == null) { keep.push(b); continue; }
      if (b._skipNextExpiryCheck) { b._skipNextExpiryCheck = false; keep.push(b); continue; }
      b.turnsUntilExpire -= 1;
      if (b.turnsUntilExpire <= 0) {
        const owner = (b.ownerId && this.P(b.ownerId)) || player;
        owner.gauge.push(b.card);
        this.logMsg(`${owner.name}'s ${b.card.name} boost expires and goes to Gauge.`, 'boostexpire', owner.id);
      } else {
        keep.push(b);
      }
    }
    player.boostsInPlay = keep;
  }

  // GG Dust's boost: "At the start of your turn, add this card to your Gauge" —
  // the START-of-turn counterpart to checkBoostExpiry above (which only ever
  // fires at the END of a turn). Call once, right as a player's turn begins —
  // see ui.js's passOrContinue (human)/runAITurn (AI) — before that turn's
  // action is chosen, so a boost played on turn N is still fully active for the
  // entirety of turn N and expires right when turn N+1 (this same player's next
  // turn) starts, matching the card text precisely.
  checkStartOfTurnExpiry(player) {
    const keep = [];
    const opp = this.P(this.other(player.id));
    for (const b of player.boostsInPlay) {
      if (b.card.boost && b.card.boost.startOfTurnCloseAndDiscard) {
        const amt = b.card.boost.startOfTurnCloseAndDiscard;
        if (opp) this.closeSelf(player, opp, amt);
        const owner = (b.ownerId && this.P(b.ownerId)) || player;
        owner.discard.push(b.card);
        this.logMsg(`${player.name} closes ${amt} and discards ${b.card.name}.`, 'boost', player.id);
        continue;
      }
      if (b.turnsUntilStartExpire == null) { keep.push(b); continue; }
      b.turnsUntilStartExpire -= 1;
      if (b.turnsUntilStartExpire <= 0) {
        const owner = (b.ownerId && this.P(b.ownerId)) || player;
        owner.gauge.push(b.card);
        this.logMsg(`${owner.name}'s ${b.card.name} boost expires and goes to Gauge.`, 'boostexpire', owner.id);
      } else {
        keep.push(b);
      }
    }
    player.boostsInPlay = keep;
  }

  // `usedNormalCardType` — the type ('normal'/'special'/'ultra') of the card THIS
  // player set for the Strike that just resolved, or null if they didn't strike
  // this exchange at all (shouldn't happen — cleanupBoosts is only called from
  // resolveStrikeSteps — but guarded anyway). A generator (not a plain function)
  // because "sustain" (Cammy's Dive Kick boost: "Cleanup: If you didn't use a
  // Normal, you MAY sustain this card") is a real per-instance player choice, not
  // an auto-resolved one — confirmed with the user directly rather than assumed.
  // `wasHitThisStrike` — did this player get hit by the opponent this Strike (see
  // Zangief's Spinning Piledriver/Ultimate Atomic Buster boosts, both mandatory —
  // no "may" — so handled inline here, no yield needed).
  // `opponentWasStunned` — did the OPPONENT get Stunned this Strike (see Axl
  // Bomber's boost) — also mandatory, no yield needed, same shape as wasHitThisStrike.
  // `wasThisPlayerStunned` — was THIS player (the boost's owner) themselves
  // Stunned this Strike (see Vega's Bloody High Claw/Splendid Claw boosts'
  // "Cleanup: If you weren't stunned...") — distinct from opponentWasStunned,
  // which is about the OTHER player.
  *cleanupBoosts(player, usedNormalCardType, wasHitThisStrike, opponentWasStunned, wasThisPlayerStunned, didHitThisStrike = wasHitThisStrike) {
    const keep = [];
    const currentDist = Math.abs(player.pos - (this.P(this.other(player.id)) ? this.P(this.other(player.id)).pos : player.pos));
    for (const b of player.boostsInPlay) {
      const owner = (b.ownerId && this.P(b.ownerId)) || player;
      // Axl's One Vision: "Play this as its Boost and sustain it" — stays in
      // play indefinitely, immune to the normal end-of-strike sweep entirely,
      // until spent via its own granted action (see grantsBurstAction handling
      // in playBoost/ui.js). Checked FIRST, before sustainIfNoNormalUsed/
      // toGaugeIfHitThisStrike, since none of those should ever have a chance to
      // discard/gauge it out from under that action.
      if (b.sustainedForever) { keep.push(b); continue; }
      // One-shot sustain (Platinum the Trinity's Innate "play that boost, then sustain
      // it", and her Exceed's "you may sustain one of your Continuous Boosts"). Unlike
      // every sustain below, nothing about the BOOST decides this — an outside effect
      // marked this one instance to survive exactly one sweep — so the flag is consumed
      // here and the boost dies normally next Strike unless something marks it again.
      if (b._placedDuringThisCleanup) {
        b._placedDuringThisCleanup = false;
        keep.push(b);
        continue;
      }
      if (b._sustainOnce) {
        b._sustainOnce = false;
        keep.push(b);
        this.logMsg(`${player.name}'s ${b.card.name} boost is sustained.`, 'sustain', player.id);
        continue;
      }
      if (b._toGaugeThisCleanup) {
        delete b._toGaugeThisCleanup;
        owner.gauge.push(b.card);
        this.logMsg(`${owner.name}'s ${b.card.name} boost goes to Gauge.`, 'gauge', owner.id);
        continue;
      }
      if (b.card.boost.returnToHandIfExceeded && player.exceeded && !wasThisPlayerStunned) {
        owner.hand.push(b.card);
        this.logMsg(`${owner.name}'s ${b.card.name} boost returns to hand (Exceed).`, 'boost', owner.id);
        continue;
      }
      // Two different "may sustain" gates exist because two different card texts do:
      // Cammy's Dive Kick gates on whether a Normal was used this Strike, while
      // Guile's Flash Explosion gates on whether you were STUNNED ("Cleanup: If you
      // were not stunned, you may sustain this boost") and costs nothing.
      const sustainEligible = (b.card.boost.sustainIfNoNormalUsed && usedNormalCardType !== 'normal') ||
        (b.card.boost.sustainIfNotStunned && !wasThisPlayerStunned);
      const paidSustainEligible = !!(b.card.boost.sustainIfNotStunnedCost && !wasThisPlayerStunned);
      const paidGaugeSustainEligible = !!(b.card.boost.sustainOnHitGaugeCost && didHitThisStrike);
      const rangeSustainEligible = !!(b.card.boost.sustainAtRangeIfCost &&
        currentDist >= b.card.boost.sustainAtRangeIfCost.minRange &&
        currentDist <= b.card.boost.sustainAtRangeIfCost.maxRange);
      if (sustainEligible) {
        const wantsSustain = yield { type: 'sustain_choice', playerId: player.id, cardName: b.card.name, cardKey: b.card.key };
        if (wantsSustain) {
          keep.push(b);
          this.logMsg(`${player.name} sustains their ${b.card.name} boost.`, 'sustain', player.id);
          continue;
        }
      } else if (rangeSustainEligible) {
        const cost = b.card.boost.sustainAtRangeIfCost.cost || 1;
        const uids = this.pickExactForceCards(player, cost);
        if (uids) {
          const wantsSustain = yield { type: 'sustain_choice_paid', playerId: player.id, cardName: b.card.name, cardKey: b.card.key, cost, currency: 'force' };
          if (wantsSustain) {
            this.payForceFromHandOrGauge(player, uids, `sustaining ${b.card.name}`);
            keep.push(b);
            this.logMsg(`${player.name} sustains their ${b.card.name} boost at Range ${currentDist}.`, 'sustain', player.id);
            continue;
          }
        }
      } else if (paidGaugeSustainEligible) {
        const cost = b.card.boost.sustainOnHitGaugeCost;
        if (this.gaugeCount(player) >= cost) {
          const wantsSustain = yield { type: 'sustain_choice_paid', playerId: player.id, cardName: b.card.name, cardKey: b.card.key, cost, currency: 'gauge' };
          if (wantsSustain) {
            const spent = this.spendGauge(player, cost);
            owner.discard.push(...spent);
            this.logMsg(`${player.name} spends ${cost} Gauge to sustain ${b.card.name}.`, 'sustain', player.id);
            keep.push(b);
            continue;
          }
        }
      } else if (paidSustainEligible) {
        const cost = b.card.boost.sustainIfNotStunnedCost;
        const uids = this.pickExactForceCards(player, cost);
        if (uids) {
          const wantsSustain = yield { type: 'sustain_choice_paid', playerId: player.id, cardName: b.card.name, cardKey: b.card.key, cost, currency: 'force' };
          if (wantsSustain) {
            this.payForceFromHandOrGauge(player, uids, `sustaining ${b.card.name}`);
            keep.push(b);
            this.logMsg(`${player.name} sustains their ${b.card.name} boost.`, 'sustain', player.id);
            continue;
          }
        }
      } else if (b.card.boost.toGaugeIfHitThisStrike && didHitThisStrike) {
        owner.gauge.push(b.card);
        this.logMsg(`${owner.name}'s ${b.card.name} boost goes to Gauge (hit this Strike).`, 'gauge', owner.id);
        continue;
      } else if (b.card.boost.toGaugeIfWasHitThisStrike && wasHitThisStrike) {
        owner.gauge.push(b.card);
        this.logMsg(`${owner.name}'s ${b.card.name} boost goes to Gauge (was hit this Strike).`, 'gauge', owner.id);
        continue;
      } else if (b.card.boost.toGaugeAfterStrike && !wasThisPlayerStunned) {
        owner.gauge.push(b.card);
        this.logMsg(`${owner.name}'s ${b.card.name} boost goes to Gauge.`, 'gauge', owner.id);
        continue;
      } else if (b.card.boost.onHitReturnAttackToDeckTopAndSelfToGauge && didHitThisStrike) {
        owner.gauge.push(b.card);
        this.logMsg(`${owner.name}'s ${b.card.name} boost goes to Gauge (hit this Strike).`, 'gauge', owner.id);
        continue;
      } else if (b.card.boost.onCleanupReturnAttackToHandAndGauge && !wasThisPlayerStunned) {
        owner.gauge.push(b.card);
        if (player.strikeState) player.strikeState.returnAttackToHandOnCleanup = true;
        this.logMsg(`${owner.name}'s ${b.card.name} boost goes to Gauge and returns attack to hand.`, 'gauge', owner.id);
        continue;
      }
      if (b.card.boost.drawIfOpponentStunnedThisStrike && opponentWasStunned) {
        const drawN = b.card.boost.drawIfOpponentStunnedThisStrike;
        this.draw(player, drawN);
        this.logMsg(`${player.name}'s ${b.card.name} boost draws ${drawN} (opponent was Stunned this Strike).`, 'draw', player.id);
      }
      if (b.card.boost.discardOppRandomIfOppStunnedThisStrike && opponentWasStunned) {
        const opp = this.P(this.other(player.id));
        const discCount = typeof b.card.boost.discardOppRandomIfOppStunnedThisStrike === 'number'
          ? b.card.boost.discardOppRandomIfOppStunnedThisStrike : 1;
        for (let di = 0; di < discCount && opp && opp.hand.length > 0; di++) {
          const idx = Math.floor(this.rng() * opp.hand.length);
          const [disc] = opp.hand.splice(idx, 1);
          opp.discard.push(disc);
          this.consumeKnownHandKey(opp, disc.key);
          this.logMsg(`${opp.name} randomly discards ${disc.name} (${b.card.name} boost).`, 'discard', opp.id);
        }
      }
      // Sol Badguy's Gun Flame boost: "After: If your opponent is stunned, Advantage"
      if (b.card.boost.advantageIfOpponentStunnedThisStrike && opponentWasStunned) {
        this.grantAdvantage(player, `${b.card.name} boost`);
      }
      if (b.card.boost.onCleanupIfWasHit && wasHitThisStrike && player.life > 0 && !this.gameOver) {
        const opp = this.P(this.other(player.id));
        if (opp && opp.life > 0) b.card.boost.onCleanupIfWasHit(this, player, opp);
      }
      owner.discard.push(b.card);
    }
    player.boostsInPlay = keep;
  }

  recycleHadoken(player) {
    // the Hadoken itself is the current attack card, handled by caller (not in discard yet)
    if (player.discard.length > 0) {
      const top = player.discard.pop();
      player.gauge.push(top);
      this.logMsg(`${player.name} puts the top card of their discard (${top.name}) into Gauge.`, 'gauge', player.id);
    }
  }

  // ---------- strike ----------
  // cardChoice: {type:'hand', uid} | {type:'wildswing'} | {type:'ex', uid1, uid2}
  // Check if a card is a valid attack choice for the player's current state.
  // Returns false if the card is invalid (e.g., Nagoriyuki Exceeded and trying to use a Special).
  isValidStrikeCard(player, card, opts = {}) {
    if (!card) return false;
    if (this.isFatalityCard(card) && opts && opts.isInitiator === false) return false;
    // Data-driven off CHARACTERS[key].invalidStrikeCard(player, card) — Nagoriyuki's
    // Exceed ("Your Specials are invalid") is the only user today, but this is the same
    // no-character-identity-branches rule every other extension point here follows.
    const char = CHARACTERS[player.characterKey];
    if (char && char.invalidStrikeCard && char.invalidStrikeCard(player, card)) return false;
    return true;
  }

  resolveStrikeCardSelection(player, choice) {
    if (choice.type === 'wildswing') {
      if (player.deck.length === 0) {
        if (!player.reshuffleUsed && player.discard.length > 0) {
          player.deck = shuffle(player.discard, this.rng);
          player.discard = [];
          player.reshuffleUsed = true;
          player.knownDeckTop = [];
          player.publicKnownDeckTop = [];
          player.knownDeckBottom = [];
          const wsReshChar = CHARACTERS[player.characterKey];
          if (wsReshChar && wsReshChar.onReshuffle) wsReshChar.onReshuffle(this, player);
        } else {
          this.gameOver = true; this.winner = this.other(player.id);
          return null;
        }
      }
      let card = player.deck.pop();
      if (Array.isArray(player.knownDeckTop) && player.knownDeckTop.length > 0) {
        player.knownDeckTop.pop();
      }
      if (Array.isArray(player.publicKnownDeckTop) && player.publicKnownDeckTop.length > 0) {
        player.publicKnownDeckTop.pop();
      }
      if (!this.isValidStrikeCard(player, card)) {
        const skipped = [card];
        let found = null;
        while (player.deck.length > 0) {
          const cand = player.deck.pop();
          if (Array.isArray(player.knownDeckTop) && player.knownDeckTop.length > 0) {
            player.knownDeckTop.pop();
          }
          if (Array.isArray(player.publicKnownDeckTop) && player.publicKnownDeckTop.length > 0) {
            player.publicKnownDeckTop.pop();
          }
          if (this.isValidStrikeCard(player, cand)) { found = cand; break; }
          skipped.push(cand);
        }
        // Return skipped invalid cards and reshuffle deck so no cards are lost.
        if (skipped.length > 0) {
          player.deck.push(...skipped);
          player.deck = shuffle(player.deck, this.rng);
          player.knownDeckTop = [];
          player.publicKnownDeckTop = [];
          player.knownDeckBottom = [];
        }
        if (!found && !player.reshuffleUsed && player.discard.length > 0) {
          player.deck = shuffle([...player.deck, ...player.discard], this.rng);
          player.discard = [];
          player.reshuffleUsed = true;
          player.knownDeckTop = [];
          player.publicKnownDeckTop = [];
          player.knownDeckBottom = [];
          const wsReshChar2 = CHARACTERS[player.characterKey];
          if (wsReshChar2 && wsReshChar2.onReshuffle) wsReshChar2.onReshuffle(this, player);
          const validIdx = player.deck.findIndex(c => this.isValidStrikeCard(player, c));
          if (validIdx !== -1) [found] = player.deck.splice(validIdx, 1);
        }
        if (!found) {
          // Deck contains only invalid cards (e.g. Exceeded Nagoriyuki with only Specials left)
          found = player.deck.pop();
          if (!found) { this.gameOver = true; this.winner = this.other(player.id); return null; }
        }
        return { card: found, fromWildSwing: true };
      }
      return { card, fromWildSwing: true };
    } else if (choice.type === 'ex') {
      const idxA = player.hand.findIndex(c => c.uid === choice.uid1);
      if (idxA === -1) return null;
      const cardA = player.hand[idxA];
      const idxB = player.hand.findIndex(c => c.uid === choice.uid2 && c.uid !== cardA.uid && c.key === cardA.key);
      if (idxB === -1) return null;
      const cardB = player.hand[idxB];
      if (!this.isValidStrikeCard(player, cardA)) return null; // EX card invalid
      // remove both (careful with index shift)
      player.hand = player.hand.filter(c => c.uid !== cardA.uid && c.uid !== cardB.uid);
      this.consumeKnownHandKey(player, cardA.key);
      this.consumeKnownHandKey(player, cardB.key);
      const ex = this.buildExCard(cardA, cardB);
      return { card: ex, fromWildSwing: false, exSecondCard: cardB };
    } else if (choice.type === 'charged') {
      if (!player.chargedCard) return null;
      const card = player.chargedCard;
      player.chargedCard = null;
      return { card, fromWildSwing: false, fromChargedCard: true };
    } else if (choice.type === 'ex_charged') {
      if (!player.chargedCard) return null;
      const cardA = player.chargedCard;
      const idxB = player.hand.findIndex(c => c.uid === choice.uid2 && c.key === cardA.key);
      if (idxB === -1) return null;
      const cardB = player.hand[idxB];
      if (!this.isValidStrikeCard(player, cardA)) return null;
      player.chargedCard = null;
      player.hand.splice(idxB, 1);
      this.consumeKnownHandKey(player, cardB.key);
      const ex = this.buildExCard(cardA, cardB);
      return { card: ex, fromWildSwing: false, fromChargedCard: true, exSecondCard: cardB };
    } else if (choice.type === 'decklook') {
      // Axl's Sickle Storm boost: "...you may Boost or Strike with one of
      // them..." — the card was already removed from the deck by peekTopN, and
      // (unlike wildswing) is already fully REVEALED to its owner (they looked
      // at it on purpose) — but not to the opponent, same as any other hand
      // card, so `fromWildSwing` stays false (that flag specifically means
      // "hide the name from the owner too," which doesn't apply here).
      if (!this.isValidStrikeCard(player, choice.card)) return null;
      return { card: choice.card, fromWildSwing: false };
    } else {
      const idx = player.hand.findIndex(c => c.uid === choice.uid);
      if (idx === -1) return null;
      const [card] = player.hand.splice(idx, 1);
      if (!this.isValidStrikeCard(player, card)) {
        // Put the card back if it's invalid
        player.hand.push(card);
        return null;
      }
      this.consumeKnownHandKey(player, card.key);
      return { card, fromWildSwing: false };
    }
  }

  // GG Focus's boost: "When you initiate a Strike, the opponent must respond
  // with a Wild Swing." Checked at strike-initiation time (see ui.js's
  // doHumanStrike/aiInitiateStrike, which call this to decide whether the
  // DEFENDER's normal hand/EX/WildSwing choice gets bypassed entirely) —
  // `initiator` is whoever is ABOUT to Strike, `defender` is whoever would
  // otherwise be freely choosing how to respond.
  mustWildSwing(initiator, defender) {
    return initiator.boostsInPlay.some(b => b.card.boost && b.card.boost.forcesOpponentWildSwingOnInitiate);
  }

  // Full strike, step-based: returns a GENERATOR. It only yields for the two
  // decisions that actually require a choice (Grasp's push, Block's reactive
  // Force-for-Armor). Every other card resolves in the same synchronous tick —
  // driving the generator to the next yield (or to `done`) costs one JS
  // event-loop turn regardless of how many non-interactive cards are involved.
  //
  // Yielded requests: {type:'grasp_move', playerId, min:1, max:2}
  //                    {type:'block_force', playerId, maxForce, attackerPow, defenderArmBase,
  //                     defenderGuard, hand:[{uid,name,forceValue}]}
  // Resume with:       grasp_move  -> {amount, direction:'advance'|'retreat'}
  //                    block_force -> {uids:[...]} (the exact hand cards to spend — the
  //                                  human picker's answer), OR an integer N meaning
  //                                  "spend N Force worth, engine's choice" (kept for
  //                                  ai.js's resolveAIStrikeRequest and the test harnesses,
  //                                  which answer with a bare number).
  *resolveStrikeSteps({ initiator, attackerSel, defenderSel, gaugePay }) {
    const other = this.other(initiator);
    const A = this.P(initiator), D = this.P(other);
    if (A.strikeState) {
      A.strikeState.movedThisStrike = false; A.strikeState.movedPastOpponent = false; A.strikeState.edgePushTriggeredThisStrike = false; A.strikeState.shortPushTriggeredThisStrike = false; A.strikeState.pushPullBoostLifeLossTriggered = false; A.strikeState.pushDrawTriggeredThisStrike = false;
      A.strikeState.kunaiSpentThisStrike = 0; A.strikeState.beforeKunaiPowBonus = 0; A.strikeState.beforeKunaiRangeMaxBonus = 0;
      A.strikeState.guyPassThroughTriggered = false; A.strikeState.guyExceedPassThroughPow = 0; A.strikeState.revealDist = null; A.strikeState.revealOppAtEdge = false;
    }
    if (D.strikeState) {
      D.strikeState.movedThisStrike = false; D.strikeState.movedPastOpponent = false; D.strikeState.edgePushTriggeredThisStrike = false; D.strikeState.shortPushTriggeredThisStrike = false; D.strikeState.pushPullBoostLifeLossTriggered = false; D.strikeState.pushDrawTriggeredThisStrike = false;
      D.strikeState.kunaiSpentThisStrike = 0; D.strikeState.beforeKunaiPowBonus = 0; D.strikeState.beforeKunaiRangeMaxBonus = 0;
      D.strikeState.guyPassThroughTriggered = false; D.strikeState.guyExceedPassThroughPow = 0; D.strikeState.revealDist = null; D.strikeState.revealOppAtEdge = false;
    }
    if (attackerSel && attackerSel.kunaiMode && attackerSel.kunaiMode !== 'none' && A.strikeState) {
      A.strikeState.kunaiSpentThisStrike += 1;
    }
    if (defenderSel && defenderSel.kunaiMode && defenderSel.kunaiMode !== 'none' && D.strikeState) {
      D.strikeState.kunaiSpentThisStrike += 1;
    }
    this._inStrike = true;
    try {
    this.roundNum = (this.roundNum || 0) + 1;
    const roundNum = this.roundNum;
    // Who chose to start an exchange, and from how far away — the strongest public read
    // available on what a player is holding (see recordObservation).
    this.recordObservation(A, {
      type: 'strike',
      dist: Math.abs(A.pos - D.pos),
      isWildSwing: !!(attackerSel && attackerSel.fromWildSwing),
    });

    // Critical (see cards.js's header comment for the full rule): gaugePay is
    // `{ [playerId]: true|false }`, decided and already PAID (1 Gauge deducted to
    // discard) by the caller at card-setting time, before this generator even
    // starts — mirrors the real rule's timing ("when setting any attack ... you
    // may pay 1 Gauge"). This function only reads the flag to gate `critical.*`
    // hooks/statMods; it never spends Gauge itself. Edge case: if an Ultra later
    // turns out unaffordable and gets force-Wild-Swung below (see payUltra), the
    // already-spent Critical payment simply carries over to whatever card ends up
    // set instead (doing nothing if that card has no critical text) — the
    // Gauge was already spent at setting time and isn't refunded, same as a real
    // bluffed Critical would work.
    const gp = { ...(gaugePay || {}) };

    this._advantageOrder = [];
    let aCard = attackerSel.card, dCard = defenderSel.card;
    if (A.turnState && A.turnState.forcedFaceUp) A.strikeState.faceUp = true;
    if (D.turnState && D.turnState.forcedFaceUp) D.strikeState.faceUp = true;
    if (aCard && aCard.hooks && aCard.hooks.lifeFloor != null) {
      A.strikeState.lifeFloor = Math.max(A.strikeState.lifeFloor != null ? A.strikeState.lifeFloor : 0, aCard.hooks.lifeFloor);
    }
    if (dCard && dCard.hooks && dCard.hooks.lifeFloor != null) {
      D.strikeState.lifeFloor = Math.max(D.strikeState.lifeFloor != null ? D.strikeState.lifeFloor : 0, dCard.hooks.lifeFloor);
    }
    if (A.turnState && A.turnState.postDefenderSetTrigger) {
      const tr = A.turnState.postDefenderSetTrigger;
      A.turnState.postDefenderSetTrigger = null;
      yield* tr(this, A, D, { attackerSel, defenderSel });
    }
    if (D.turnState && D.turnState.postDefenderSetTrigger) {
      const tr = D.turnState.postDefenderSetTrigger;
      D.turnState.postDefenderSetTrigger = null;
      yield* tr(this, D, A, { attackerSel, defenderSel });
    }

    // EX: discard the paired second card immediately upon reveal.
    if (attackerSel.exSecondCard) { A.discard.push(attackerSel.exSecondCard); this.logMsg(`${A.name}'s paired EX card is discarded.`, 'ex', A.id); }
    if (defenderSel.exSecondCard) { D.discard.push(defenderSel.exSecondCard); this.logMsg(`${D.name}'s paired EX card is discarded.`, 'ex', D.id); }

    const hasConditionalFreeCrit = (owner, card) => {
      if (!card) return false;
      const baseKey = (card._baseCard && card._baseCard.key) || card.key;
      return owner.boostsInPlay.some(b => {
        const cab = b.card.boost && b.card.boost.conditionalAttackBuff;
        return cab && cab.grantsFreeCritical && (!cab.targetKey || cab.targetKey === baseKey);
      });
    };
    if (hasConditionalFreeCrit(A, aCard) || this.hasFreeCriticalBoost(A)) gp[A.id] = true;
    if (hasConditionalFreeCrit(D, dCard) || this.hasFreeCriticalBoost(D)) gp[D.id] = true;

    const kunaiTag = (sel) => {
      if (!sel || !sel.kunaiMode || sel.kunaiMode === 'none') return '';
      if (sel.kunaiMode === 'pow') return ' [Kunai: +1 POW]';
      if (sel.kunaiMode === 'spd') return ' [Kunai: +1 SPD]';
      if (sel.kunaiMode === 'both') return ' [Kunai: +1 POW/+1 SPD]';
      return '';
    };
    this.logMsg(`\u2014\u2014\u2014 Round ${roundNum}: ${A.name} plays ${aCard.name}${aCard.isEX ? ' (EX)' : ''}${attackerSel.fromWildSwing ? ' [Wild Swing]' : ''}${attackerSel.fromChargedCard ? ' [Charged]' : ''}${attackerSel.fuhaSpent ? ` [Fuha×${attackerSel.fuhaSpent}]` : ''}${kunaiTag(attackerSel)}${gp[A.id] ? ' [Critical]' : ''}, ${D.name} plays ${dCard.name}${dCard.isEX ? ' (EX)' : ''}${defenderSel.fromWildSwing ? ' [Wild Swing]' : ''}${defenderSel.fromChargedCard ? ' [Charged]' : ''}${defenderSel.fuhaSpent ? ` [Fuha×${defenderSel.fuhaSpent}]` : ''}${kunaiTag(defenderSel)}${gp[D.id] ? ' [Critical]' : ''} \u2014\u2014\u2014`);

    // Mortal Kombat Fatality Reveal Check:
    // Fatalities are Initiate-only and require the opponent to be at or below the
    // Fatality's Life Threshold (and the initiator to be able to pay its Gauge cost).
    // If the opponent healed above the Threshold before Reveal, the Strike is Cancelled:
    // the Fatality is removed from the game and the defender's set attack returns cleanly.
    if (this.isFatalityCard(dCard)) {
      this.logMsg(`${D.name}'s ${dCard.name} (Fatality) can only be played when Initiating — must Wild Swing.`, 'immune', D.id);
      D.hand.push(dCard._baseCard || dCard);
      const rs = this.resolveStrikeCardSelection(D, { type: 'wildswing' });
      if (!rs) {
        return { roundNum, nextActive: this.other(initiator), p1Life: this.players.p1.life, p2Life: this.players.p2.life, maxSingleHitDamage: 0 };
      }
      dCard = rs.card; defenderSel.card = rs.card; defenderSel.fromWildSwing = true; defenderSel.fromChargedCard = false;
    }
    if (this.isFatalityCard(aCard)) {
      const threshold = this.fatalityThresholdOf(aCard);
      const gCost = this.effectiveUltraGaugeCost(A, aCard);
      const overThreshold = D.life > threshold;
      const cantPayGauge = this.gaugeCount(A) < gCost;
      if (overThreshold || cantPayGauge) {
        const cancelWhy = overThreshold
          ? `${D.name} healed to ${D.life} Life (above ${threshold} Life threshold)`
          : `cannot pay ${gCost} Gauge`;
        this.logMsg(`STRIKE CANCELLED — ${A.name}'s ${aCard.name} (Fatality) fails on Reveal (${cancelWhy})!`, 'immune', A.id);
        this.removeFatalityFromGame(A, aCard._baseCard || aCard, 'Cancelled on Reveal');
        // Return defender's set attack cleanly to where it came from
        if (dCard) {
          const dBase = dCard._baseCard || dCard;
          if (defenderSel.fromWildSwing) {
            D.deck.push(dBase);
          } else if (defenderSel.fromChargedCard) {
            D.chargedCard = dBase;
            if (defenderSel.exSecondCard) {
              const exIdx = D.discard.findIndex(c => c.uid === defenderSel.exSecondCard.uid);
              if (exIdx !== -1) D.discard.splice(exIdx, 1);
              D.hand.push(defenderSel.exSecondCard);
            }
          } else {
            D.hand.push(dBase);
            if (defenderSel.exSecondCard) {
              const exIdx = D.discard.findIndex(c => c.uid === defenderSel.exSecondCard.uid);
              if (exIdx !== -1) D.discard.splice(exIdx, 1);
              D.hand.push(defenderSel.exSecondCard);
            }
          }
        }
        resetStrikeState(A);
        resetStrikeState(D);
        A._inStrike = false;
        D._inStrike = false;
        this._resolvingCards = null;
        return {
          roundNum,
          cancelled: true,
          cancelReason: overThreshold ? 'fatality_threshold' : 'fatality_gauge',
          nextActive: this.other(initiator),
          p1Life: this.players.p1.life, p2Life: this.players.p2.life,
          maxSingleHitDamage: 0,
        };
      }
    }

    // Validate Gauge cost for Ultras/Fatalities and Force cost for paid Specials (forced Wild Swing if unaffordable).
    // Official rule: when a Wild Swing reveals an affordable Force Special or Ultra, the player may decline
    // to validate it, discarding it (firing drawIfInvalid hooks) and Wild Swinging again.
    function* payAttackCosts(engineRef, player, card, sel) {
      const gCost = (card.type === 'ultra' || engineRef.isFatalityCard(card)) ? engineRef.effectiveUltraGaugeCost(player, card) : 0;
      const fCost = engineRef.effectiveStrikeForceCost(player, card);
      const gaugeAvail = engineRef.gaugeCount(player);
      const forceUids = fCost > 0 ? engineRef.pickExactForceCards(player, fCost) : [];
      const invalidateAndReswing = (reasonText) => {
        engineRef.logMsg(reasonText, 'immune', player.id);
        if (card.hooks && card.hooks.drawIfInvalid) {
          engineRef.draw(player, card.hooks.drawIfInvalid);
          engineRef.logMsg(`${player.name} draws ${card.hooks.drawIfInvalid} (${card.name} invalid).`, 'draw', player.id);
        }
        if (engineRef.isFatalityCard(card)) {
          engineRef.removeFatalityFromGame(player, card._baseCard || card, 'Invalid');
        } else if (card.neverLeavesPlay) {
          if (card.key === 'hc_deus_ex_machina') player._deusSummoned = false;
        } else {
          player.discard.push(card._baseCard || card);
        }
        const rs = engineRef.resolveStrikeCardSelection(player, { type: 'wildswing' });
        if (!rs) return false;
        if (player.id === A.id) { aCard = rs.card; attackerSel.card = rs.card; attackerSel.fromWildSwing = true; attackerSel.fromChargedCard = false; }
        else { dCard = rs.card; defenderSel.card = rs.card; defenderSel.fromWildSwing = true; defenderSel.fromChargedCard = false; }
        return true;
      };
      if (gaugeAvail < gCost || forceUids == null) {
        const reason = gaugeAvail < gCost ? `${gCost} Gauge` : `${fCost} Force`;
        if (!invalidateAndReswing(`${player.name}'s ${card.name} is INVALID (can't pay ${reason}) \u2014 must Wild Swing.`)) return false;
        return yield* payAttackCosts(engineRef, player, (player.id === A.id ? aCard : dCard), (player.id === A.id ? attackerSel : defenderSel));
      }
      if (sel && sel.fromWildSwing && (gCost > 0 || fCost > 0) && !engineRef.isFatalityCard(card)) {
        const keepWild = yield {
          type: 'wild_swing_validate',
          playerId: player.id,
          cardName: card.name,
          cardKey: card.key,
          gaugeCost: gCost,
          forceCost: fCost,
          drawIfInvalid: (card.hooks && card.hooks.drawIfInvalid) || 0,
          deckCount: player.deck.length,
          reshuffleUsed: !!player.reshuffleUsed,
        };
        if (keepWild === false) {
          if (!invalidateAndReswing(`${player.name} declines to validate ${card.name} \u2014 must Wild Swing again.`)) return false;
          return yield* payAttackCosts(engineRef, player, (player.id === A.id ? aCard : dCard), (player.id === A.id ? attackerSel : defenderSel));
        }
      }
      if (gCost > 0) {
        const spent = engineRef.spendGauge(player, gCost);
        player.discard.push(...spent);
        engineRef.logMsg(`${player.name} pays ${gCost} Gauge for ${card.name}.`, 'gauge', player.id);
      }
      if (fCost > 0 && forceUids.length > 0) {
        engineRef.payForceFromHandOrGauge(player, forceUids, card.name);
      }
      return true;
    }
    if (!(yield* payAttackCosts(this, A, aCard, attackerSel)) || !(yield* payAttackCosts(this, D, dCard, defenderSel))) {
      return {
        roundNum,
        nextActive: this.other(initiator),
        p1Life: this.players.p1.life, p2Life: this.players.p2.life,
        maxSingleHitDamage: 0,
      };
    }
    aCard = attackerSel.card; dCard = defenderSel.card;
    if (hasConditionalFreeCrit(A, aCard) || this.hasFreeCriticalBoost(A)) gp[A.id] = true;
    if (hasConditionalFreeCrit(D, dCard) || this.hasFreeCriticalBoost(D)) gp[D.id] = true;

    A._inStrike = true; D._inStrike = true;
    A._tailwindUsedThisAction = false; D._tailwindUsedThisAction = false;

    // Rashid's Wind-Enhanced (On-Reveal, before Speed comparison):
    // If Whirlwind is between Rashid and opponent or on opponent, and attack is not already Critical,
    // prompt to remove Whirlwind for free Critical (or +1 POW if card has no Critical).
    for (const [p, opp, pCard] of [[A, D, aCard], [D, A, dCard]]) {
      if (this.usesWhirlwind(p) && !gp[p.id] && pCard && !pCard.alwaysMiss && this.isWhirlwindAhead(p, opp)) {
        const hasCritical = !!(pCard && pCard.critical && Object.keys(pCard.critical).length > 0);
        const wantsWind = yield {
          type: 'wind_enhanced_choice',
          playerId: p.id,
          cardName: pCard.name,
          cardKey: pCard.key,
          hasCritical,
          whirlwindPos: p.whirlwindPos,
          isInitiator: p.id === initiator,
        };
        if (wantsWind) {
          this.removeWhirlwind(p, 'Wind-Enhanced');
          if (hasCritical) {
            gp[p.id] = true;
            this.logMsg(`${p.name} activates Wind-Enhanced Critical (${pCard.name})!`, 'critical', p.id);
          } else {
            p.strikeState.windEnhancedPowBonus = 1;
            this.logMsg(`${p.name} activates Wind-Enhanced (+1 POW on ${pCard.name})!`, 'buff', p.id);
          }
        }
      }
      if (p.boostsInPlay.some(b => b.card.boost && b.card.boost.wallJumpEdgeBonus) && (p.pos === 0 || p.pos === BOARD_SIZE - 1)) {
        p.strikeState.wallJumpActive = true;
        this.logMsg(`${p.name}'s Wall Jump activates at the arena edge (+2 POW, Before: Advance 2)!`, 'buff', p.id);
      }
    }

    // F.A.N.G Poison Cloud trigger at Strike start (for either fighter standing on opponent's Poison Cloud).
    this.triggerPoisonCloudAt(A, A.pos, 'began Strike on Poison Cloud');
    this.triggerPoisonCloudAt(D, D.pos, 'began Strike on Poison Cloud');
    if (A.life <= 0 || D.life <= 0 || this.gameOver) {
      const winnerId = (A.life <= 0) ? D.id : A.id;
      this.gameOver = true;
      this.winner = winnerId;
      resetStrikeState(A);
      resetStrikeState(D);
      A._inStrike = false;
      D._inStrike = false;
      this._resolvingCards = null;
      return {
        roundNum,
        nextActive: this.other(initiator),
        p1Life: this.players.p1.life, p2Life: this.players.p2.life,
        maxSingleHitDamage: 0,
      };
    }

    // Update public behavioral tendency profile from the revealed Strike cards.
    const setDist = Math.abs(A.pos - D.pos);
    const recordTendency = (p, card, sel, isInit) => {
      if (!p || !p.tendencies || !card) return;
      const t = p.tendencies;
      if (isInit) t.initiateStrikes += 1;
      else t.defendStrikes += 1;
      if (card.isEX) t.exStrikes += 1;
      if (!isInit && sel && sel.fromWildSwing) t.wildSwingDefends += 1;
      const baseKey = (card._baseCard && card._baseCard.key) || card.key;
      if (baseKey) t.cardFreq[baseKey] = (t.cardFreq[baseKey] || 0) + 1;
      if (!isInit && card.alwaysMiss) t.blockOnDefend += 1;
      if (setDist <= 2) {
        t.closeStrikesTotal += 1;
        if (baseKey === 'cross' || baseKey === 'gg_cross') t.crossAtClose += 1;
        if ((card.spd || 0) <= 2 && !card.alwaysMiss) t.slowHeavyAtClose += 1;
        if ((card.spd || 0) >= 5) t.fastPokeAtClose += 1;
      }
    };
    recordTendency(A, aCard, attackerSel, true);
    recordTendency(D, dCard, defenderSel, false);

    // Focus protects its player from being moved by the opponent's effects this
    // activation (Grasp's push, Donkey Kick's push, One Inch Punch's push, etc.) —
    // see pushAway()/pushToward() above, which check this flag. Generalized off
    // `card.movementImmune` (Focus and Zangief's Double Lariat both set it) rather
    // than hardcoded to Focus's key specifically.
    A.strikeState.focusActive = !!(aCard && aCard.hooks && aCard.hooks.movementImmune);
    D.strikeState.focusActive = !!(dCard && dCard.hooks && dCard.hooks.movementImmune);

    // Zangief's Siberian Blizzard: "Opponents can't move past you" — confirmed
    // with the user: scoped to the OPPONENT's own Before-movement during this
    // Strike only (not Zangief's own push/pull effects). See advanceSelf()'s
    // jump-over branch, which checks the TARGET's (not the mover's) flag.
    A.strikeState.blocksOpponentPassThrough = !!(aCard && aCard.hooks && aCard.hooks.blocksOpponentPassThrough);
    D.strikeState.blocksOpponentPassThrough = !!(dCard && dCard.hooks && dCard.hooks.blocksOpponentPassThrough);

    // Range immunity (Cammy's Dive Kick/CQC/Gyro Drive Smasher/Razor's Edge
    // Slicer — "Attacks at range X don't hit you"): computed once here from
    // whatever's SET this Strike (own card's base `hooks.rangeImmuneRanges`, the card's
    // `critical.rangeImmuneRanges` if Critical was paid, and any active
    // continuous boost's `rangeImmuneRanges`) — this is the "immune as soon as
    // revealed" family. A card whose immunity is instead worded as an "After:"
    // effect (Dive Kick) adds to this same array reactively from its own `after`
    // hook instead — see activateStep below — since that's order-dependent on the
    // card's own activation actually completing, unlike the set-time family here.
    const computeRangeImmunity = (owner, card, criticalPaid) => {
      const ranges = [];
      if (card.hooks && card.hooks.rangeImmuneRanges) ranges.push(...card.hooks.rangeImmuneRanges);
      if (criticalPaid && card.critical && card.critical.rangeImmuneRanges) ranges.push(...card.critical.rangeImmuneRanges);
      for (const b of owner.boostsInPlay) {
        if (b.card.boost && b.card.boost.rangeImmuneRanges) ranges.push(...b.card.boost.rangeImmuneRanges);
      }
      return ranges;
    };
    A.strikeState.rangeImmune = computeRangeImmunity(A, aCard, !!gp[A.id]);
    D.strikeState.rangeImmune = computeRangeImmunity(D, dCard, !!gp[D.id]);
    A.strikeState.immuneToMinRangeAtLeast = (gp[A.id] && aCard.critical && aCard.critical.immuneToMinRangeAtLeast) || null;
    D.strikeState.immuneToMinRangeAtLeast = (gp[D.id] && dCard.critical && dCard.critical.immuneToMinRangeAtLeast) || null;

    const isFuhaActive = (owner, card, sel) => !!(card && card.fuha && (owner.exceeded || (sel && sel.fuhaSpent > 0)));

    const getEffectiveRangeBand = (owner, opponent, card, criticalPaid, isInit, sel = null) => {
      if (!card || !card.range) return { minR: null, maxR: null };
      const ownerChar = CHARACTERS[owner.characterKey] || {};
      let minR = card.range[0];
      let maxR = card.range[1];
      if (card.type === 'normal' && ownerChar.normalsRangeMinBonus) {
        minR += ownerChar.normalsRangeMinBonus(owner) || 0;
      }
      if (card.hooks && card.hooks.rangeMaxBonusIfInitiating && isInit) {
        maxR += card.hooks.rangeMaxBonusIfInitiating;
      }
      for (const b of owner.boostsInPlay) {
        if (b.card.boost && b.card.boost.rangeMinBonus) minR += b.card.boost.rangeMinBonus;
        if (b.card.boost && b.card.boost.rangeMaxBonus) maxR += b.card.boost.rangeMaxBonus;
      }
      if (card.type === 'normal' && ownerChar.normalsRangeBonus) {
        maxR += ownerChar.normalsRangeBonus(owner) || 0;
      }
      if (ownerChar.attackRangeBonus) {
        maxR += ownerChar.attackRangeBonus(owner, card) || 0;
      }
      if (criticalPaid && card.critical && card.critical.rangeMinBonus) {
        minR += card.critical.rangeMinBonus;
      }
      if (criticalPaid && card.critical && card.critical.rangeMaxBonus) {
        maxR += card.critical.rangeMaxBonus;
      }
      if (isFuhaActive(owner, card, sel) && card.fuha.rangeMaxBonus) {
        maxR += card.fuha.rangeMaxBonus;
      }
      minR += owner.strikeState.setOptionRangeMinBonus || 0;
      maxR += owner.strikeState.setOptionRangeBonus || 0;
      minR += owner.strikeState.beforeForceRangeMinBonus || 0;
      maxR += owner.strikeState.beforeForceRangeMaxBonus || 0;
      maxR += owner.strikeState.beforeKunaiRangeMaxBonus || 0;
      if (card.hooks && card.hooks.dynamicRangeMaxBonus) {
        maxR += card.hooks.dynamicRangeMaxBonus(owner, opponent, this, isInit) || 0;
      }
      minR = Math.max((card.range && card.range[0] === 0) ? 0 : 1, minR);
      return { minR, maxR };
    };

    // Folds in `critical.statMods`/`critical.ignoreArmor`/`critical.ignoreGuard` when
    // that side actually paid — applied here (not deeper in activateStep) so a
    // Critical Speed bonus (e.g. Hadoken's) can still affect the first/second
    // determination just below, same as any other stat mod.
    const liveStats = (owner, opponent, card, criticalPaid, fromWildSwing, sel = null) => {
      const mods = this.activeBoostMods(owner);
      const cm = { ...((criticalPaid && card.critical && card.critical.statMods) || {}) };
      const char = CHARACTERS[owner.characterKey];
      // Dan's Innate: "Your Wild Swings have 'Critical: +1POW and +1SPD.'" — grants a
      // synthetic Critical clause onto a Wild Swing card the same way Zangief's grant
      // just below does for range-1, gated on `fromWildSwing` (already threaded through
      // this function for Leo's wildSwingStatMods) instead of range.
      if (criticalPaid && fromWildSwing && char.wildSwingCriticalStatMods) {
        const bonus = char.wildSwingCriticalStatMods(owner) || {};
        cm.pow = (cm.pow || 0) + (bonus.pow || 0);
        cm.spd = (cm.spd || 0) + (bonus.spd || 0);
      }
      // Zangief's Innate/Exceed: "If the opponent is at range 1 when you set your
      // attack, it gains Critical: +X Power, +Y Speed" — this GRANTS an extra
      // Critical clause onto whatever card he sets (still gated behind actually
      // paying the 1 Gauge, same as any other Critical text), conditioned on range
      // AT SET TIME — i.e. using positions as they are right now, before this
      // Strike's Before-movement has run (liveStats is computed before
      // activateStep). Data-driven off
      // CHARACTERS[key].extraCriticalStatsIfOpponentAtRange1(player) so a future
      // character could have an analogous "grants extra Critical text" passive
      // without engine changes.
      if (criticalPaid && char.extraCriticalStatsIfOpponentAtRange1 && this.range(owner, opponent) === 1) {
        const bonus = char.extraCriticalStatsIfOpponentAtRange1(owner) || {};
        cm.pow = (cm.pow || 0) + (bonus.pow || 0);
        cm.spd = (cm.spd || 0) + (bonus.spd || 0);
      }
      // Potemkin's Innate/Exceed: "When you initiate a Strike at Range 1,
      // +XPOW/+XARM" — unlike Zangief's grant just above, this is NOT gated
      // behind paying a Critical; it's a flat, always-on bonus whenever the
      // condition holds. Measured at the same SET-time range as every other
      // conditional bonus here. Data-driven off
      // CHARACTERS[key].rangeConditionalStatBonus(player) so a future character
      // could have an analogous non-Critical range-conditional bonus without
      // further engine changes.
      const rcb = (char.rangeConditionalStatBonus && owner.id === initiator && this.range(owner, opponent) === 1)
        ? (char.rangeConditionalStatBonus(owner) || {}) : {};
      // Sagat's Innate/Exceed: "may place your attack face up for +SPD[/+POW]" —
      // set via `owner.strikeState.faceUp` (see setFaceUpThisStrike above).
      const fub = (char.faceUpStatBonus && owner.strikeState.faceUp) ? (char.faceUpStatBonus(owner) || {}) : {};
      // Axl's Innate/Exceed: "Your Normals have +0~2 Range and -1 Speed" (the
      // Speed part lives here; the Range part is a maxR extension applied where
      // range is actually checked, further down in activateStep — see
      // normalsRangeBonus). Data-driven off CHARACTERS[key].normalsStatMods(player),
      // gated on card.type === 'normal' so it only ever touches this character's
      // shared Normals, never their own Specials/Ultras, matching the card text.
      const nsm = (card.type === 'normal' && char.normalsStatMods) ? (char.normalsStatMods(owner) || {}) : {};
      // Vega's Innate/Exceed: "If you are at the edge of the arena when you
      // set your attack, your Specials and Ultras have +X Power[, +Y Speed]."
      // Mirrors normalsStatMods's shape exactly but inverted (gated on
      // card.type !== 'normal' instead of === 'normal', and on board position
      // instead of the opponent's) — set-time (isAtEdge uses `owner.pos` as it
      // stands right now, before this Strike's own Before-movement), same
      // timing guarantee as every other liveStats-time bonus here.
      const esm = (card.type !== 'normal' && char.specialsUltrasStatModsIfAtEdge && (this.isAtEdge(owner) || !!(owner.turnState && owner.turnState.forceEdgeInnateBonusThisTurn)))
        ? (char.specialsUltrasStatModsIfAtEdge(owner) || {}) : {};
      // Leo's Exceed: "Your Wild Swings have +1POW and +1SPD"
      const wsm = (fromWildSwing && char.wildSwingStatMods && owner.exceeded)
        ? { ...(char.wildSwingStatMods(owner) || {}) } : {};
      if (fromWildSwing && Array.isArray(owner.boostsInPlay)) {
        for (const b of owner.boostsInPlay) {
          const bws = b && b.card && b.card.boost && b.card.boost.wildSwingStatMods;
          if (bws) {
            for (const k of ['pow', 'spd', 'arm', 'grd']) {
              if (bws[k]) wsm[k] = (wsm[k] || 0) + bws[k];
            }
          }
        }
      }
      // Sol Badguy's Innate/Exceed: "When you Strike, if you Canceled this
      // turn, +1/+2POW" — unconditional on card type (applies to ANY card he
      // sets), driven entirely by the `canceledThisTurn` state flag (already
      // fixed by the time a Strike happens — a Cancel chain always resolves
      // to completion before the eventual Strike/turn-pass), so this is safe
      // in the initial liveStats pass same as every other unconditional
      // modifier here.
      const cancelBonus = (char.powBonusIfCanceledThisTurn && owner.turnState.canceledThisTurn)
        ? (char.powBonusIfCanceledThisTurn(owner) || 0) : 0;
      // Character action POW bonus: Baiken/I-No Exceed "+1POW when you action Strike"
      const actionStrikeBonus = (char.actionStrikePowBonus && owner.turnState.actionStrikeThisTurn && owner.exceeded)
        ? (char.actionStrikePowBonus || 0) : 0;
      // C. Viper's Burning Dance boost: "The opponent has +3POW" — a
      // continuous boost that debuffs the OPPONENT's stats (the one
      // cross-player case in this codebase; every other continuous boost only
      // ever affects its own owner). Aggregated from `opponent`'s own
      // boostsInPlay here rather than `owner`'s.
      let oppPowDebuff = 0;
      for (const b of opponent.boostsInPlay) {
        if (b.card.boost && b.card.boost.opponentPowMod) oppPowDebuff += b.card.boost.opponentPowMod;
      }
      // Sub-Zero's Innate/Exceed: "While you have a Continuous Boost in play, the
      // opponent has -1 Speed." Applied symmetrically from opponent's character def.
      const oppChar = CHARACTERS[opponent.characterKey];
      const oppCharDebuff = (oppChar && oppChar.opponentStatModsIfOwnContinuousBoost && opponent.boostsInPlay.length > 0)
        ? (oppChar.opponentStatModsIfOwnContinuousBoost(opponent, owner, card) || {})
        : {};
      // Vega's Rolling Crystal Flash: "For each space between you and the
      // opponent, +1 Speed" — measured at SET time (before this Strike's own
      // Before-movement), same timing family as every other set-time bonus
      // above.
      const rangeSpdBonus = (card.hooks && card.hooks.spdBonusPerRangeAtSetTime) ? Math.max(0, this.range(owner, opponent) - 1) : 0;
      // Iron Tager's Spark Bolt: "For each card in Gauge, +1 SPD" — same live-value
      // shape as guardEqualsHandSize below, read here rather than baked into the
      // card's printed `spd`. A flat card-level flag (not a hook) so it is computed
      // in this one pass, before Speed order is decided, like every other stat mod.
      const gaugeSpdBonus = card.spdPerGaugeCard ? this.gaugeCount(owner) : 0;
      // General character-level stat modifier on ANY attack (Season 5 / BlazBlue
      // needed a shape the existing hooks couldn't express: Tager's Exceed buffs
      // every attack, Bang's Exceed buffs only EX ones, Noel's Exceed only the
      // ones she initiates). It receives the card and the context flags rather
      // than being gated by the engine, so each character decides its own
      // condition in cards.js instead of adding another narrow hook here.
      const revealDist = this.range(owner, opponent);
      const revealOppAtEdge = !!(opponent && (opponent.pos === 0 || opponent.pos === BOARD_SIZE - 1));
      if (owner.strikeState && owner.strikeState.revealDist == null) {
        owner.strikeState.revealDist = revealDist;
        owner.strikeState.revealOppAtEdge = revealOppAtEdge;
        owner.strikeState.revealOppPos = opponent ? opponent.pos : null;
      }
      const asm = char.attackStatMods
        ? (char.attackStatMods(owner, card, { initiator: owner.id === initiator, fromWildSwing: !!fromWildSwing, dist: revealDist, oppAtEdge: revealOppAtEdge, oppPos: opponent ? opponent.pos : null, opponent }) || {})
        : {};
      // Set-time option (Noel's "+1SPD for [1]" — see setTimeOption in cards.js and
      // applySetTimeOption below): a per-Strike stat grant the player paid for when
      // they set this attack.
      const sto = owner.strikeState.setOptionStatMods || {};
      // Per-card conditional stat modifier, the card-level sibling of char.attackStatMods
      // above: the card itself decides its own condition in cards.js (Baiken's hand-size
      // clauses, Ky's "Range 2: +2SPD", Faust's "if you have a Boost in play", Goldlewis's
      // "if you initiated"), so the engine keeps exactly one extension point for all of them.
      // Read here, in the same single pass, so it lands before Speed order is decided.
      const cdm = (card.hooks && card.hooks.liveStatMods)
        ? (card.hooks.liveStatMods(owner, opponent, this, { initiator: owner.id === initiator, fromWildSwing: !!fromWildSwing, dist: this.range(owner, opponent) }) || {})
        : {};
      const statTotal = { pow: card.pow, spd: card.spd, arm: card.arm, grd: card.guardEqualsHandSize ? owner.hand.length : card.grd };
      const printedBasePow = (card && card._baseCard ? card._baseCard.pow : (card && card.pow)) || 0;
      let positivePowBonus = Math.max(0, ((card && card.pow) || 0) - printedBasePow);
      const addStatMods = (m) => {
        if (!m) return;
        const dp = m.pow || 0;
        statTotal.pow += dp;
        if (dp > 0) positivePowBonus += dp;
        statTotal.spd += m.spd || 0;
        statTotal.arm += m.arm || 0;
        statTotal.grd += m.grd || 0;
      };
      const roleBoostMods = owner.id === initiator ? mods.initiatorStatMods : mods.defenderStatMods;
      const chb = (sel && sel.fromChargedCard && char.chargedStatBonus) ? (char.chargedStatBonus(owner, card) || {}) : {};
      const cardChargedMods = (sel && sel.fromChargedCard && card && card.hooks && card.hooks.fromChargedCardStatMods)
        ? card.hooks.fromChargedCardStatMods
        : {};
      const fuhaSpent = (sel && sel.fuhaSpent) ? sel.fuhaSpent : 0;
      const fuhaCharBonus = (char.hasFuha && fuhaSpent > 0)
        ? {
            pow: (owner.exceeded ? 1 : 0) + (card.allowsExtraFuhaSpend && fuhaSpent > 1 ? (fuhaSpent - 1) : 0),
            spd: 1,
          }
        : {};
      const fuhaCardActive = isFuhaActive(owner, card, sel);
      const fuhaCardMods = (fuhaCardActive && card.fuha.statMods) ? card.fuha.statMods : {};
      const kunaiMode = sel && sel.kunaiMode;
      const kunaiSetMods = (char.hasKunai && kunaiMode && kunaiMode !== 'none')
        ? {
            pow: (kunaiMode === 'pow' || kunaiMode === 'both') ? 1 : 0,
            spd: (kunaiMode === 'spd' || kunaiMode === 'both') ? 1 : 0,
          }
        : {};
      const beforeKunaiPowMods = (owner.strikeState && owner.strikeState.beforeKunaiPowBonus)
        ? { pow: owner.strikeState.beforeKunaiPowBonus }
        : {};
      const rashidRevealMods = {
        pow: ((owner.strikeState && owner.strikeState.windEnhancedPowBonus) || 0)
          + ((owner.strikeState && owner.strikeState.wallJumpActive) ? 2 : 0),
      };
      const poisonMods = { pow: 0, spd: 0, arm: 0, grd: 0 };
      if (opponent && opponent.poisoned) {
        if (char && char.usesPoison && owner.exceeded) poisonMods.pow += 1;
        for (const b of owner.boostsInPlay) {
          const sm = b.card && b.card.boost && b.card.boost.statModsIfOppPoisoned;
          if (sm) {
            poisonMods.pow += sm.pow || 0;
            poisonMods.spd += sm.spd || 0;
            poisonMods.arm += sm.arm || 0;
            poisonMods.grd += sm.grd || 0;
          }
        }
      }
      const normalsBoostMods = { pow: 0, spd: 0, arm: 0, grd: 0 };
      let normalsBoostIgnoreGuard = false;
      if (card.type === 'normal') {
        for (const b of owner.boostsInPlay) {
          const bo = b.card && b.card.boost;
          if (!bo) continue;
          if (bo.normalsStatMods) {
            if (!card.alwaysMiss) normalsBoostMods.pow += bo.normalsStatMods.pow || 0;
            normalsBoostMods.spd += bo.normalsStatMods.spd || 0;
            normalsBoostMods.arm += bo.normalsStatMods.arm || 0;
            normalsBoostMods.grd += bo.normalsStatMods.grd || 0;
          }
          if (bo.normalsIgnoreGuard) normalsBoostIgnoreGuard = true;
        }
      }
      for (const m of [cdm, mods, roleBoostMods, cm, nsm, esm, wsm, rcb, fub, asm, sto, chb, cardChargedMods, fuhaCharBonus, fuhaCardMods, kunaiSetMods, beforeKunaiPowMods, rashidRevealMods, poisonMods, normalsBoostMods, oppCharDebuff]) addStatMods(m);
      const baseKey = (card && card._baseCard && card._baseCard.key) || (card && card.key);
      if (mods.conditionalAttackBuffs) {
        for (const cab of mods.conditionalAttackBuffs) {
          if (!cab.targetKey || cab.targetKey === baseKey) {
            addStatMods(cab.statMods);
          }
        }
      }
      if (cancelBonus > 0) positivePowBonus += cancelBonus;
      if (actionStrikeBonus > 0) positivePowBonus += actionStrikeBonus;
      if (oppPowDebuff > 0) positivePowBonus += oppPowDebuff;
      const nextAtkPow = (owner.turnState && owner.turnState.nextAttackPowBonus) ? owner.turnState.nextAttackPowBonus : 0;
      const mrxBuff = (owner.turnState && owner.turnState.mrxExceedBuffPowSpd) ? owner.turnState.mrxExceedBuffPowSpd : 0;
      if (nextAtkPow > 0) positivePowBonus += nextAtkPow;
      if (mrxBuff > 0) positivePowBonus += mrxBuff;
      statTotal.pow += cancelBonus + actionStrikeBonus + oppPowDebuff + nextAtkPow + mrxBuff;
      statTotal.spd += rangeSpdBonus + gaugeSpdBonus + mrxBuff;
      if ((card.spd || 0) >= 0 && (asm.spd || 0) < 0 && statTotal.spd < 0) {
        statTotal.spd = 0;
      }
      if (card.hooks && typeof card.hooks.spdBonusMultiplier === 'function') {
        const spdMult = card.hooks.spdBonusMultiplier(owner, card, { fromWildSwing: !!fromWildSwing }) || 1;
        if (spdMult > 1) {
          const baseSpd = card.spd || 0;
          statTotal.spd = baseSpd + (statTotal.spd - baseSpd) * spdMult;
        }
      }
      if (card.hooks && card.hooks.selfArmorZero) statTotal.arm = 0;
      return {
        pow: statTotal.pow,
        positivePowBonus,
        spd: statTotal.spd,
        // Sickle Storm's "Lose all Armor" — an UNCONDITIONAL self-modifier (no
        // "if X" clause), so it belongs here in the initial liveStats pass,
        // computed once before speed order is even determined — same timing
        // guarantee ignoreArmor/ignoreGuard below already have. This was
        // originally built as a Before-hook (`ctx.selfArmorOverride`, still
        // present further down for any future CONDITIONAL case that genuinely
        // needs Before-movement to have already happened) but that turned out to
        // be a real bug for this card specifically: a before-hook only runs
        // during THAT card's own activateStep call, which — depending on
        // Speed — can happen AFTER the opponent's activation already checked
        // this card's Armor as the defender. Caught by direct testing (faster
        // opponent, e.g. Cross's SPD 6 vs Sickle Storm's SPD 4, dealt damage
        // using the un-reduced ARM 3 instead of the correct ARM 0). `selfArmorZero`
        // is a plain static field, not a hook, so it can't have that problem.
        arm: statTotal.arm,
        // Jin's Astral prints its Guard as "X = cards in your hand" — a live value,
        // read here rather than baked into the card's `grd` number.
        grd: statTotal.grd,
        // `fub` is the face-up bonus (Sagat's Innate; Happy Chaos's Steady Aim also
        // grants Ignore Armor there, so this reads a boolean out of it as well as stats).
        ignoreArmor: !!(card.hooks && card.hooks.ignoreArmor) || mods.ignoreArmor || !!fub.ignoreArmor || !!asm.ignoreArmor || !!(criticalPaid && card.critical && card.critical.ignoreArmor) || !!(fuhaCardActive && card.fuha.ignoreArmor),
        ignoreGuard: !!(card.hooks && card.hooks.ignoreGuard) || mods.ignoreGuard || normalsBoostIgnoreGuard || !!asm.ignoreGuard || !!(criticalPaid && card.critical && card.critical.ignoreGuard),
        _nonCharIgnoreArmor: !!(card.hooks && card.hooks.ignoreArmor) || mods.ignoreArmor || !!fub.ignoreArmor || !!(criticalPaid && card.critical && card.critical.ignoreArmor) || !!(fuhaCardActive && card.fuha.ignoreArmor),
        _nonCharIgnoreGuard: !!(card.hooks && card.hooks.ignoreGuard) || mods.ignoreGuard || normalsBoostIgnoreGuard || !!(criticalPaid && card.critical && card.critical.ignoreGuard),
      };
    };
    let aStats = liveStats(A, D, aCard, !!gp[A.id], attackerSel.fromWildSwing, attackerSel);
    let dStats = liveStats(D, A, dCard, !!gp[D.id], defenderSel.fromWildSwing, defenderSel);

    // Akuma's Innate/Exceed: "Your attacks have Critical: Both players have
    // +2/+3 POW." Unlike extraCriticalStatsIfOpponentAtRange1 (Zangief) and
    // specialsUltrasStatModsIfAtEdge (Vega), which only ever buff their own
    // owner, this one is MUTUAL — gated on it being AKUMA's own card that
    // actually paid Critical (attCriticalPaid for whichever side he is), but
    // applied to BOTH aStats and dStats. Folded in here, right after both
    // sides' liveStats are independently computed and still before Speed
    // order is determined just below, so it can affect the Speed order
    // exactly like every other liveStats-time bonus (it currently only
    // touches POW, but keeping this before the speed-order check matches the
    // established timing convention for all Critical/passive stat mods).
    // Data-driven off CHARACTERS[key].grantsMutualCriticalPow(player) so a
    // future character could grant an analogous mutual bonus without further
    // engine changes.
    const applyMutualCriticalGrant = (owner, ownerCriticalPaid) => {
      const ownerChar = CHARACTERS[owner.characterKey];
      if (ownerCriticalPaid && ownerChar.grantsMutualCriticalPow) {
        const bonus = ownerChar.grantsMutualCriticalPow(owner) || {};
        const dp = bonus.pow || 0;
        aStats.pow += dp;
        dStats.pow += dp;
        if (dp > 0) {
          aStats.positivePowBonus = (aStats.positivePowBonus || 0) + dp;
          dStats.positivePowBonus = (dStats.positivePowBonus || 0) + dp;
        }
      }
    };
    applyMutualCriticalGrant(A, !!gp[A.id]);
    applyMutualCriticalGrant(D, !!gp[D.id]);

    if (aCard.hooks) {
      if (aCard.hooks.spdBonusIfDefending && A.id !== initiator) aStats.spd += aCard.hooks.spdBonusIfDefending;
      if (aCard.hooks.spdBonusIfInitiating && A.id === initiator) aStats.spd += aCard.hooks.spdBonusIfInitiating;
      if (aCard.hooks.powBonusIfInitiating && A.id === initiator) {
        aStats.pow += aCard.hooks.powBonusIfInitiating;
        if (aCard.hooks.powBonusIfInitiating > 0) {
          aStats.positivePowBonus = (aStats.positivePowBonus || 0) + aCard.hooks.powBonusIfInitiating;
        }
      }
      // Sol Badguy's Volcanic Viper: "If you initiated, +2POW. Otherwise,
      // +2ARM." — the "otherwise" half, symmetric to spdBonusIfDefending's
      // existing shape but on Armor instead of Speed.
      if (aCard.hooks.armBonusIfDefending && A.id !== initiator) aStats.arm += aCard.hooks.armBonusIfDefending;
      if (aCard.hooks.grdBonusIfDefending && A.id !== initiator) aStats.grd += aCard.hooks.grdBonusIfDefending;
      if (aCard.hooks.powBonusIfDefending && A.id !== initiator) {
        aStats.pow += aCard.hooks.powBonusIfDefending;
        if (aCard.hooks.powBonusIfDefending > 0) {
          aStats.positivePowBonus = (aStats.positivePowBonus || 0) + aCard.hooks.powBonusIfDefending;
        }
      }
    }
    if (dCard.hooks) {
      if (dCard.hooks.spdBonusIfDefending && D.id !== initiator) dStats.spd += dCard.hooks.spdBonusIfDefending;
      if (dCard.hooks.spdBonusIfInitiating && D.id === initiator) dStats.spd += dCard.hooks.spdBonusIfInitiating;
      if (dCard.hooks.powBonusIfInitiating && D.id === initiator) {
        dStats.pow += dCard.hooks.powBonusIfInitiating;
        if (dCard.hooks.powBonusIfInitiating > 0) {
          dStats.positivePowBonus = (dStats.positivePowBonus || 0) + dCard.hooks.powBonusIfInitiating;
        }
      }
      if (dCard.hooks.armBonusIfDefending && D.id !== initiator) dStats.arm += dCard.hooks.armBonusIfDefending;
      if (dCard.hooks.grdBonusIfDefending && D.id !== initiator) dStats.grd += dCard.hooks.grdBonusIfDefending;
      if (dCard.hooks.powBonusIfDefending && D.id !== initiator) {
        dStats.pow += dCard.hooks.powBonusIfDefending;
        if (dCard.hooks.powBonusIfDefending > 0) {
          dStats.positivePowBonus = (dStats.positivePowBonus || 0) + dCard.hooks.powBonusIfDefending;
        }
      }
    }

    // Akuma's Demon Armageddon ("All positive POW bonuses applied to you are doubled")
    // and Wrath of the Raging Demon's Instant Hell Murder boost ("If you have 3 or more
    // bonus POW, +3 SPD") — evaluated after all set-time POW modifiers (including EX +1
    // POW) have landed and before Speed order is decided. Tracks positive POW bonuses
    // separately from negative POW debuffs (e.g. Gohadoken Critical -2 POW).
    const applyPowDoublingAndBonusPowSpd = (owner, card, stats) => {
      const doublePow = !!(card && card.hooks && card.hooks.doublePositivePowBonuses) ||
        owner.boostsInPlay.some(b => b.card.boost && b.card.boost.doublePositivePowBonuses);
      let posBonus = Math.max(0, stats.positivePowBonus || 0);
      if (doublePow && posBonus > 0) {
        stats.pow += posBonus;
        posBonus *= 2;
        stats.positivePowBonus = posBonus;
      }
      for (const b of owner.boostsInPlay) {
        const spec = b.card.boost && b.card.boost.spdBonusIfBonusPowAtLeast;
        if (spec && posBonus >= (spec.threshold || 3)) {
          stats.spd += (spec.spd || 0);
        }
      }
    };
    applyPowDoublingAndBonusPowSpd(A, aCard, aStats);
    applyPowDoublingAndBonusPowSpd(D, dCard, dStats);

    // Faust's Bone-crushing Excitement: "Attacks with higher Speed do not hit you."
    // Reuses the existing per-Strike `_unhittableThisStrike` flag (Dive's side-swap
    // protection) rather than adding a second miss condition to the range check — it is
    // decided here, right after both sides' Speed is final and before anything acts on it.
    // Opponent-attack conditional stat bonuses (Blanka's Amazon River Run, Vertical Roll, Coward Crouch).
    // Pass 1 evaluates opponent Range conditions (which can alter Speed, e.g. Amazon River Run +2 SPD
    // vs Min Range 2+); Pass 2 evaluates opponent Speed conditions (e.g. Vertical Roll +3 GRD vs SPD 5+).
    const aRangeSet = getEffectiveRangeBand(A, D, aCard, !!gp[A.id], A.id === initiator, attackerSel);
    const dRangeSet = getEffectiveRangeBand(D, A, dCard, !!gp[D.id], D.id === initiator, defenderSel);
    const applyVsOppMods = (owner, card, stats, info) => {
      const add = (m) => {
        if (!m) return;
        stats.pow += m.pow || 0;
        stats.spd += m.spd || 0;
        stats.arm += m.arm || 0;
        stats.grd += m.grd || 0;
      };
      if (card && card.hooks && card.hooks.statModsVsOpponentAttack) {
        add(card.hooks.statModsVsOpponentAttack(info));
      }
      for (const b of owner.boostsInPlay) {
        if (b.card && b.card.boost && b.card.boost.liveStatModsVsOpponentAttack) {
          add(b.card.boost.liveStatModsVsOpponentAttack(info));
        }
      }
    };
    applyVsOppMods(A, aCard, aStats, {
      oppMinRange: dRangeSet.minR,
      oppMaxRange: dRangeSet.maxR,
      oppPrintedMinRange: dCard && dCard.range ? dCard.range[0] : null,
      oppPrintedMaxRange: dCard && dCard.range ? dCard.range[1] : null,
      oppCardKey: dCard ? dCard.key : null,
      oppInitiated: D.id === initiator,
      oppSpd: null,
    });
    applyVsOppMods(D, dCard, dStats, {
      oppMinRange: aRangeSet.minR,
      oppMaxRange: aRangeSet.maxR,
      oppPrintedMinRange: aCard && aCard.range ? aCard.range[0] : null,
      oppPrintedMaxRange: aCard && aCard.range ? aCard.range[1] : null,
      oppCardKey: aCard ? aCard.key : null,
      oppInitiated: A.id === initiator,
      oppSpd: null,
    });
    const aSpdAfterRange = aStats.spd;
    const dSpdAfterRange = dStats.spd;
    applyVsOppMods(A, aCard, aStats, { oppMinRange: null, oppMaxRange: null, oppPrintedMinRange: null, oppPrintedMaxRange: null, oppSpd: dSpdAfterRange });
    applyVsOppMods(D, dCard, dStats, { oppMinRange: null, oppMaxRange: null, oppPrintedMinRange: null, oppPrintedMaxRange: null, oppSpd: aSpdAfterRange });

    if (aCard.hooks && aCard.hooks.hitImmuneToFasterAttacks && dStats.spd > aStats.spd) A.strikeState.unhittable = true;
    if (dCard.hooks && dCard.hooks.hitImmuneToFasterAttacks && aStats.spd > dStats.spd) D.strikeState.unhittable = true;

    // Shiva's Atemi Speed Parry: defending Special/Ultra with strictly higher revealed Speed gains +2 POW & Hit: Gain Advantage
    const defPlayerForParry = (A.id === initiator) ? D : A;
    const attPlayerForParry = (A.id === initiator) ? A : D;
    const defCardForParry = (A.id === initiator) ? dCard : aCard;
    const defStatsForParry = (A.id === initiator) ? dStats : aStats;
    const attStatsForParry = (A.id === initiator) ? aStats : dStats;
    const defCharForParry = CHARACTERS[defPlayerForParry.characterKey];
    if (defCharForParry && defCharForParry.defendingSpeedWinBonus &&
        defCardForParry && (defCardForParry.type === 'special' || defCardForParry.type === 'ultra') &&
        !defCardForParry.alwaysMiss && defStatsForParry.spd > attStatsForParry.spd) {
      defStatsForParry.pow += 2;
      defStatsForParry.positivePowBonus = (defStatsForParry.positivePowBonus || 0) + 2;
      defPlayerForParry.strikeState.speedWinAdvantageOnHit = true;
      this.logMsg(`${defPlayerForParry.name} parries with superior Speed (+2 POW, Hit: Advantage)!`, 'buff', defPlayerForParry.id);
    }

    let first = 'A', second = 'D';
    if (dStats.spd > aStats.spd) { first = 'D'; second = 'A'; }
    else if (dStats.spd === aStats.spd) { first = (A.id === initiator) ? 'A' : 'D'; second = first === 'A' ? 'D' : 'A'; }

    // ---- lastStrikeInfo: this exchange as DATA, for the UI to narrate ----
    // The fight log is prose; this is the same exchange structured, so render.js can
    // show the arithmetic the engine actually did (printed stat vs live stat, the
    // range check, POW-ARM, the Stun gate, where each card ended up) instead of
    // asking a new player to reverse-engineer it out of log sentences. Recorded
    // here rather than recomputed UI-side deliberately: every conditional modifier
    // above (Criticals, Boosts, character passives, EX, face-up, Wild Swing grants)
    // has already been folded into aStats/dStats at this point, and any second
    // implementation of that fold would immediately drift from this one.
    // Only ever appended to below, and read only after resolution finishes, so a
    // partially-filled record is never observable by the UI.
    this._resolvingCards = { [A.id]: aCard, [D.id]: dCard };
    let recordStrikeEvent = () => {};
    let pushTimeline = () => {};
    if (!this.silent) {
      const printedOf = (card, liveStats_) => ({
        range: card.range ? [card.range[0], card.range[1]] : [0, 0],
        pow: card.pow || 0,
        spd: card.spd || 0,
        arm: card.arm || 0,
        // Cards whose Guard is a formula ("X = cards in your hand") have no printed
        // number to show; echoing the live value in both columns is honest, where
        // printing 0 would read as a real stat the card doesn't have.
        grd: card.guardEqualsHandSize ? liveStats_.grd : (card.grd || 0),
      });
      const sideInfoOf = (player, card, stats, sel) => ({
        playerId: player.id,
        cardKey: card ? card.key : null,
        cardType: card ? (card.type || 'normal') : null,
        cardName: card ? card.name : '—',
        isEX: !!(card && card.isEX),
        fromWildSwing: !!(sel && sel.fromWildSwing),
        fromChargedCard: !!(sel && sel.fromChargedCard),
        fuhaSpent: (sel && sel.fuhaSpent) || 0,
        criticalPaid: !!gp[player.id],
        faceUp: !!player.strikeState.faceUp,
        printed: card ? printedOf(card, stats) : { range: [0, 0], pow: 0, spd: 0, arm: 0, grd: 0 },
        live: {
          pow: stats.pow, spd: stats.spd, arm: stats.arm, grd: stats.grd,
          ignoreArmor: !!stats.ignoreArmor, ignoreGuard: !!stats.ignoreGuard,
          movementImmune: !!(card && card.hooks && card.hooks.movementImmune),
          gainAdvantage: !!(card && card.hooks && (card.hooks.gainAdvantage || (card.text && /\bAdvantage\b/i.test(card.text)))),
        },
      });
      this.lastStrikeInfo = {
        roundNum,
        initiatorId: initiator,
        distanceAtSet: this.range(A, D),
        firstId: (first === 'A' ? A : D).id,
        secondId: (second === 'A' ? A : D).id,
        sides: {
          [A.id]: sideInfoOf(A, aCard, aStats, attackerSel),
          [D.id]: sideInfoOf(D, dCard, dStats, defenderSel),
        },
        events: [],
        timeline: [],
      };
      const strikeInfo = this.lastStrikeInfo;
      recordStrikeEvent = (evt) => {
        strikeInfo.events.push(evt);
        this.emitMatchEvent({
          kind: `strike_${evt.type}`,
          playerId: evt.playerId || evt.attackerId || null,
          payload: evt,
          text: null,
          isFx: false,
        });
      };
      pushTimeline = (step) => {
        const tel = this._strikeStepTelemetry;
        const extra = {};
        if (tel && (step.phase === 'before' || step.phase === 'hit' || step.phase === 'after')) {
          if (tel.repositioned) extra.repositioned = tel.repositioned;
          if (tel.wallSlammed) extra.wallSlammed = tel.wallSlammed;
          this._strikeStepTelemetry = null;
        }
        strikeInfo.timeline.push({
          p1Pos: this.P('p1').pos,
          p2Pos: this.P('p2').pos,
          p1Life: this.P('p1').life,
          p2Life: this.P('p2').life,
          ...extra,
          ...step,
        });
      };
      pushTimeline({
        phase: 'reveal',
        actor: strikeInfo.firstId,
        speedWinner: strikeInfo.firstId,
        speedTie: aStats.spd === dStats.spd,
      });
    } else {
      this.lastStrikeInfo = null;
    }

    const engine = this;
    function* activateStep(whoTag) {
      const attacker = whoTag === 'A' ? A : D;
      const defender = whoTag === 'A' ? D : A;
      const attCard = whoTag === 'A' ? aCard : dCard;
      const attBaseKey = (attCard && attCard._baseCard && attCard._baseCard.key) || (attCard && attCard.key);
      const defCard = whoTag === 'A' ? dCard : aCard;
      const attStats = whoTag === 'A' ? aStats : dStats;
      const defStats = whoTag === 'A' ? dStats : aStats;
      const attCriticalPaid = !!gp[attacker.id];
      // Hoisted up from further down this function (was previously declared
      // right before its one use, passiveRangeInclude) since normalsRangeBonus
      // below needs it too, earlier in this same function.
      const attChar = CHARACTERS[attacker.characterKey];
      const ctx = {
        engine, attacker, defender, player: attacker, opponent: defender,
        attackerCard: attCard, defenderCard: defCard,
        sideSwapped: false, powBonus: 0, ignoreGuardThisHit: false, hitLanded: false,
        strikeInitiator: A.id === initiator ? A : D, attackGoesToGauge: true,
        criticalPaid: attCriticalPaid,
        // C. Viper's Burning Kick: "Critical, Hit: The opponent has -2POW." —
        // needs to mutate the DEFENDER's own live stats object in place (not
        // just ctx.powBonus, which only affects THIS card's own damage) so
        // that when the opponent's card activates second, it reads the
        // reduced value as its own attStats. Safe to expose on every ctx —
        // `attStats`/`defStats` are the exact same outer-scope objects the
        // damage math below already reads from, just aliased for hooks.
        attStats, defStats,
      };
      if (attCard.alwaysMiss) engine.logMsg(`${attacker.name}'s ${attCard.name} cannot connect as an attack.`, 'miss', attacker.id);
      engine._strikeStepTelemetry = null;
      // Cammy's Dive Kick boost: "Your Normals have 'Before: Advance 3.'" — a blanket
      // rule modifier on OTHER cards, checked generically off an active continuous
      // boost's `grantsNormalsBeforeAdvance` field rather than special-cased per
      // character. Applies before the card's own `before` hook (order doesn't
      // functionally matter here since both are pure movement, but keeps this
      // consistently "first" for readability).
      for (const b of attacker.boostsInPlay) {
        const normalsAdv = b.card.boost && b.card.boost.grantsNormalsBeforeAdvance;
        if (normalsAdv && attCard.type === 'normal') {
          const before = attacker.pos < defender.pos;
          engine.advanceSelf(attacker, defender, normalsAdv, true);
          const after = attacker.pos < defender.pos;
          if (before !== after) ctx.sideSwapped = true;
        }
        const allAdv = b.card.boost && b.card.boost.grantsBeforeAdvance;
        if (allAdv) {
          const before = attacker.pos < defender.pos;
          engine.advanceSelf(attacker, defender, allAdv, true);
          const after = attacker.pos < defender.pos;
          if (before !== after) ctx.sideSwapped = true;
        }
        const edgeAdv = b.card.boost && b.card.boost.grantsBeforeAdvanceIfAtEdge;
        if (edgeAdv && engine.isAtEdge(attacker)) {
          const before = attacker.pos < defender.pos;
          engine.advanceSelf(attacker, defender, edgeAdv, true);
          const after = attacker.pos < defender.pos;
          if (before !== after) ctx.sideSwapped = true;
        }
        const allRet = b.card.boost && b.card.boost.grantsBeforeRetreat;
        if (allRet) {
          engine.retreatSelf(attacker, defender, allRet);
        }
        const allClose = b.card.boost && b.card.boost.grantsBeforeClose;
        if (allClose) {
          engine.closeSelf(attacker, defender, allClose);
        }
        const allPull = b.card.boost && b.card.boost.grantsBeforePull;
        if (allPull) {
          engine.pullTowardWithoutPassing(defender, attacker, allPull);
        }
        // Sol Badguy's Tyrant Rave boost: "[+] Before: Close 1; if you Closed
        // fewer than 1 space, +2POW" — same shape as grantsNormalsBeforeAdvance
        // above but applies to ANY card this player sets (not gated on
        // card.type === 'normal') and adds a shortfall-POW bonus, mirroring
        // Sickle Flash's "if Pushed fewer than 1, +2POW" measurement pattern.
        const closeBonus = b.card.boost && b.card.boost.grantsBeforeCloseWithBonus;
        if (closeBonus) {
          const beforePos = attacker.pos;
          engine.closeSelf(attacker, defender, closeBonus.amount);
          const moved = Math.abs(attacker.pos - beforePos);
          if (moved < closeBonus.amount) ctx.powBonus += closeBonus.pow;
        }
        const boostMoveSpec = b.card.boost && b.card.boost.grantsBeforeInteractiveMove;
        if (boostMoveSpec && boostMoveSpec.kind === 'advance_or_retreat') {
          const amt = boostMoveSpec.amount || 2;
          const cappedAmt = engine.cappedSelfMove(attacker, amt, false);
          if (cappedAmt > 0) {
            const blocksPass = engine.opponentBlocksPassThrough(defender);
            const adv = Engine.simulateMovementPath(attacker.pos, defender.pos, cappedAmt, 'advance', { blocksPassThrough: blocksPass });
            const ret = Engine.simulateMovementPath(attacker.pos, defender.pos, cappedAmt, 'retreat');
            const isOptional = boostMoveSpec.optional !== false;
            const moveBySpace = {};
            const spaces = [];
            const addOpt = (pos, dir) => {
              if (!moveBySpace[pos]) {
                moveBySpace[pos] = { dir, steps: dir === 'stay' ? 0 : cappedAmt };
                spaces.push(pos);
              }
            };
            if (isOptional) addOpt(attacker.pos, 'stay');
            if (adv.endSpace !== attacker.pos || isOptional) addOpt(adv.endSpace, 'advance');
            if (ret.endSpace !== attacker.pos || isOptional) addOpt(ret.endSpace, 'retreat');
            if (spaces.length === 0) addOpt(attacker.pos, 'stay');
            spaces.sort((a, b2) => a - b2);
            if (spaces.length > 1 || (spaces.length === 1 && spaces[0] !== attacker.pos)) {
              const effMoveBand = getEffectiveRangeBand(attacker, defender, attCard, attCriticalPaid, attacker.id === initiator, whoTag === 'A' ? attackerSel : defenderSel);
              const effRangeArr = effMoveBand.minR != null ? [effMoveBand.minR, effMoveBand.maxR] : null;
              const defaultSpace = engine.chooseDefaultTeleportSpace(attacker, defender, spaces, attCard);
              const answer = yield {
                type: 'self_move', timing: 'before', mode: 'advance_or_retreat',
                playerId: attacker.id, cardName: b.card.name, cardKey: b.card.key,
                spaces, moveBySpace, selfPos: attacker.pos, opponentPos: defender.pos, defaultSpace,
                cardRange: effRangeArr, amount: amt,
              };
              const targetPos = (Number.isInteger(answer) && spaces.includes(answer)) ? answer : defaultSpace;
              const chosen = moveBySpace[targetPos] || { dir: 'stay', steps: 0 };
              if (chosen.dir === 'retreat' && chosen.steps > 0) {
                engine.retreatSelf(attacker, defender, chosen.steps);
                engine.logMsg(`${attacker.name} retreats ${engine.spaceWord(chosen.steps)} (${b.card.name}).`, 'move', attacker.id);
              } else if (chosen.dir === 'advance' && chosen.steps > 0) {
                const beforeSide = attacker.pos < defender.pos;
                engine.advanceSelf(attacker, defender, chosen.steps, true);
                if (beforeSide !== (attacker.pos < defender.pos)) ctx.sideSwapped = true;
                engine.logMsg(`${attacker.name} advances ${engine.spaceWord(chosen.steps)} (${b.card.name}).`, 'move', attacker.id);
              }
            }
          }
        }
      }
      // Taokaka's Innate/Exceed grants a Before clause onto the attack she
      // initiates ("Before: Advance 2..."), so it has to run alongside the card's
      // own Before hook rather than as a stat modifier. Character-level sibling of
      // attackHitHook below; the flags it needs (is this her initiation? was it a
      // Wild Swing?) are passed in, since only she cares about them.
      for (const b of [...attacker.boostsInPlay, ...defender.boostsInPlay]) {
        if (b.card && b.card.boost && b.card.boost.sharedBeforeAdvance) {
          const beforeSide = attacker.pos < defender.pos;
          engine.advanceSelf(attacker, defender, b.card.boost.sharedBeforeAdvance, true);
          if (beforeSide !== (attacker.pos < defender.pos)) ctx.sideSwapped = true;
        }
      }
      // Taokaka's Innate/Exceed grants a Before clause onto the attack she
      // initiates ("Before: Advance 2..."), so it has to run alongside the card's
      // own Before hook rather than as a stat modifier. Character-level sibling of
      // attackHitHook below; the flags it needs (is this her initiation? was it a
      // Wild Swing?) are passed in, since only she cares about them.
      if (attChar.attackBeforeHook) {
        const abhInfo = {
          initiator: attacker.id === initiator,
          fromWildSwing: !!(whoTag === 'A' ? attackerSel.fromWildSwing : defenderSel.fromWildSwing),
        };
        const abh = attChar.attackBeforeHook(ctx, abhInfo);
        if (abh && typeof abh[Symbol.iterator] === 'function') yield* abh;
        if (attChar.attackBeforeChoiceHook) {
          yield* attChar.attackBeforeChoiceHook(ctx, abhInfo);
        }
      } else if (attChar.attackBeforeChoiceHook) {
        yield* attChar.attackBeforeChoiceHook(ctx, {
          initiator: attacker.id === initiator,
          fromWildSwing: !!(whoTag === 'A' ? attackerSel.fromWildSwing : defenderSel.fromWildSwing),
        });
      }
      function* spendForPow(spec, timing = 'hit') {
        if (timing === 'before') ctx.beforeForceSpent = 0;
        const byCost = [...attacker.hand, ...attacker.gauge]
          .filter(c => engine.canSpendForForce(c))
          .sort((a, b) => (engine.forceValueOfCard(a) - engine.forceValueOfCard(b)) || ((a.pow || 0) - (b.pow || 0)));
        const capacity = byCost.reduce((s, c) => s + engine.forceValueOfCard(c), 0);
        const maxForce = Math.min(spec.max, capacity);
        if (maxForce <= 0) return;
        const defCritPaid = !!gp[defender.id];
        const defStunImmune = !!(defCard && defCard.critical && defCard.critical.stunImmune && defCritPaid) ||
          !!(defCard && defCard.hooks && defCard.hooks.stunImmune) ||
          defender.boostsInPlay.some(b => b.card.boost && b.card.boost.stunImmune);
        const doublePos = !!(attCard.hooks && attCard.hooks.doublePositivePowBonuses) ||
          attacker.boostsInPlay.some(b => b.card.boost && b.card.boost.doublePositivePowBonuses);
        const effRangeBand = getEffectiveRangeBand(attacker, defender, attCard, attCriticalPaid, attacker.id === initiator, whoTag === 'A' ? attackerSel : defenderSel);
        const curDist = engine.range(attacker, defender);
        const curInRange = effRangeBand.minR != null && curDist >= effRangeBand.minR && curDist <= effRangeBand.maxR;
        const edgePushDamage = (attChar && attChar.edgePushLifeLoss && attacker.strikeState && !attacker.strikeState.edgePushTriggeredThisStrike)
          ? attChar.edgePushLifeLoss : 0;
        const ans = yield {
          type: 'optional_force_spend_pow', playerId: attacker.id, max: maxForce,
          timing,
          cardName: attCard.name, cardKey: attCard.key,
          inRange: curInRange,
          dist: curDist,
          cardRange: effRangeBand.minR != null ? [effRangeBand.minR, effRangeBand.maxR] : null,
          currentPow: (attStats.pow || 0) + (ctx.powBonus || 0),
          powPerForce: (spec.powPerForce || 1) * (doublePos ? 2 : 1),
          drawPerForce: spec.drawPerForce || 0,
          pushPerForce: spec.pushPerForce || 0,
          edgePushDamage,
          defenderArm: attStats.ignoreArmor ? 0 : (defStats.arm || 0),
          defenderGrd: (ctx.ignoreGuardThisHit || attStats.ignoreGuard) ? 0 : (defStats.grd || 0),
          defenderLife: defender.life,
          defenderStunImmune: defStunImmune,
          isFirstActivation: whoTag === first,
        };
        const handSpentKeys = [];
        const discardFromZone = (uid) => {
          const taken = engine.discardFromHand(attacker, uid);
          if (taken) { handSpentKeys.push(taken.key); return taken; }
          const gi = attacker.gauge.findIndex(c => c.uid === uid);
          if (gi !== -1) {
            const [gCard] = attacker.gauge.splice(gi, 1);
            attacker.discard.push(gCard);
            return gCard;
          }
          return null;
        };
        const spentCards = [];
        let spent = 0;
        if (ans && typeof ans === 'object' && Array.isArray(ans.uids)) {
          const seen = new Set();
          for (const uid of ans.uids) {
            if (seen.has(uid)) continue;
            seen.add(uid);
            const taken = discardFromZone(uid);
            if (taken) {
              spentCards.push(taken);
              spent += engine.forceValueOfCard(taken);
            }
          }
        } else {
          const want = Math.max(0, Math.min(maxForce, ans | 0));
          if (want > 0) {
            for (const c of byCost) {
              const v = engine.forceValueOfCard(c);
              if (spent + v > want) continue;
              const taken = discardFromZone(c.uid);
              if (taken) { spentCards.push(taken); spent += v; }
              if (spent >= want) break;
            }
            if (spent < want) {
              for (const c of byCost) {
                if (spentCards.some(sc => sc.uid === c.uid)) continue;
                const taken = discardFromZone(c.uid);
                if (taken) { spentCards.push(taken); spent += engine.forceValueOfCard(c); }
                if (spent >= want) break;
              }
            }
          }
        }
        if (spent > 0) {
          const cappedSpent = Math.min(spec.max, spent);
          const minReq = spec.min || 0;
          if (cappedSpent >= minReq) {
            const gained = spec.powBonus != null ? spec.powBonus : cappedSpent * (spec.powPerForce || (spec.armBonus || spec.drawBonus || spec.closeBonus || spec.rangeMaxPerForce || spec.ignoreGuard || spec.ignoreArmor ? 0 : 1));
            ctx.powBonus += gained;
            if (timing === 'before') ctx.beforeForceSpent = cappedSpent;
            const drawn = spec.drawBonus != null ? spec.drawBonus : (spec.drawPerForce ? cappedSpent * spec.drawPerForce : 0);
            if (drawn > 0) engine.draw(attacker, drawn);
            if (timing !== 'before') {
              if (spec.pushPerForce) engine.pushAway(defender, attacker, cappedSpent * spec.pushPerForce);
              if (spec.pullPerForce) engine.pushToward(defender, attacker, cappedSpent * spec.pullPerForce);
            }
            if (spec.closeBonus) engine.closeSelf(attacker, defender, spec.closeBonus);
            if (spec.rangeMinPerForce) attacker.strikeState.beforeForceRangeMinBonus = (attacker.strikeState.beforeForceRangeMinBonus || 0) + cappedSpent * spec.rangeMinPerForce;
            if (spec.rangeMaxPerForce) attacker.strikeState.beforeForceRangeMaxBonus = (attacker.strikeState.beforeForceRangeMaxBonus || 0) + cappedSpent * spec.rangeMaxPerForce;
            if (spec.armBonus) attStats.arm += spec.armBonus;
            if (spec.armPerForce) attStats.arm += cappedSpent * spec.armPerForce;
            if (spec.grdPerForce) attStats.grd += cappedSpent * spec.grdPerForce;
            if (spec.ignoreGuard) ctx.ignoreGuardThisHit = true;
            if (spec.ignoreArmor) attStats.ignoreArmor = true;
            const pushText = (timing !== 'before' && spec.pushPerForce) ? ` and +${cappedSpent * spec.pushPerForce} Push` : '';
            const drawText = drawn > 0 ? ` and draw ${drawn}` : '';
            engine.logMsg(`${attacker.name} spends ${spent} Force for +${gained}POW${pushText}${drawText} (${attCard.name}): discards ${spentCards.map(c => c.name).join(', ')}.`, 'force', attacker.id);
          } else {
            engine.logMsg(`${attacker.name} spends ${spent} Force (below ${minReq} threshold for ${attCard.name}): discards ${spentCards.map(c => c.name).join(', ')}.`, 'force', attacker.id);
          }
          if (handSpentKeys.length > 0 && typeof engine.recordObservation === 'function') {
            engine.recordObservation(attacker, {
              type: 'force_discard',
              discardedKey: handSpentKeys[0],
              purpose: 'character_action',
              forceNeeded: cappedSpent,
              targetDist: curDist,
            });
          }
        }
      }
      function* handleZonePick(player, spec, sourceName, targetCtx = null) {
        const fromZone = spec.from || spec.zone || 'hand';
        const toZone = spec.to || spec.targetZone || 'gauge';
        const count = spec.count || 1;
        const pool = fromZone === 'hand' ? player.hand : (fromZone === 'gauge' ? player.gauge : player.discard);
        if (pool.length === 0) return 0;
        const answer = yield {
          type: 'zone_card_pick',
          playerId: player.id,
          fromZone,
          toZone,
          count,
          allowDecline: !!spec.optional,
          sourceName,
          cards: pool.map(c => ({ uid: c.uid, key: c.key, name: c.name, type: c.type })),
        };
        const uids = Array.isArray(answer) ? answer : (answer && answer.uid ? [answer.uid] : (typeof answer === 'string' ? [answer] : []));
        let movedCount = 0;
        for (const uid of uids.slice(0, count)) {
          const idx = pool.findIndex(c => c.uid === uid);
          if (idx !== -1) {
            const [c] = pool.splice(idx, 1);
            if (fromZone === 'hand') engine.consumeKnownHandKey(player, c.key);
            if (toZone === 'gauge') player.gauge.push(c);
            else if (toZone === 'hand') player.hand.push(c);
            else if (toZone === 'deck_top') {
              player.deck.push(c);
              if (!Array.isArray(player.knownDeckTop)) player.knownDeckTop = [];
              player.knownDeckTop.push(c.key);
            } else player.discard.push(c);
            movedCount++;
            engine.logMsg(`${player.name} moves ${c.name} from ${fromZone} to ${toZone} (${sourceName}).`, 'move', player.id);
          }
        }
        if (movedCount > 0 && spec.powBonusIfMoved && targetCtx) {
          targetCtx.powBonus = (targetCtx.powBonus || 0) + spec.powBonusIfMoved;
          engine.logMsg(`${player.name} gains +${spec.powBonusIfMoved} POW (${sourceName}).`, 'buff', player.id);
        }
        return movedCount;
      }

      if (attacker.strikeState && attacker.strikeState.wallJumpActive) {
        engine.advanceSelf(attacker, defender, 2, true);
        engine.logMsg(`${attacker.name} advances 2 spaces (Wall Jump).`, 'move', attacker.id);
      }
      const preBeforeBoostSig = attacker.boostsInPlay.map(b => b.card && b.card.uid).join(',');
      if (attCard.hooks && attCard.hooks.before) {
        const bRes = attCard.hooks.before(ctx);
        if (bRes && typeof bRes[Symbol.iterator] === 'function') yield* bRes;
      }
      if (attCard.hooks && attCard.hooks.beforeOptionalForceSpend) {
        yield* spendForPow(attCard.hooks.beforeOptionalForceSpend, 'before');
      }
      if (attCard.hooks && attCard.hooks.beforeIfInitiatorMovedMinSpacesPow) {
        const spec = attCard.hooks.beforeIfInitiatorMovedMinSpacesPow;
        const pBonus = spec.powBonus != null ? spec.powBonus : (spec.pow || 0);
        if (attacker.id === initiator && (attacker.turnState.spacesMovedThisTurn || 0) >= spec.minSpaces) {
          ctx.powBonus += pBonus;
          engine.logMsg(`${attacker.name}'s ${attCard.name} gains +${pBonus} POW (moved ${attacker.turnState.spacesMovedThisTurn} spaces this turn).`, 'buff', attacker.id);
        }
      }
      for (const b of attacker.boostsInPlay) {
        const gSpec = b.card && b.card.boost && b.card.boost.beforeOptionalGaugeSpend;
        if (gSpec) {
          const maxG = Math.min(gSpec.max || 1, engine.gaugeCount(attacker));
          if (maxG > 0) {
            const amt = yield {
              type: 'gauge_spend_scaling', playerId: attacker.id,
              cardName: b.card.name, max: maxG,
              powPerGauge: gSpec.powPerGauge || 1,
              effect: `+${gSpec.powPerGauge || 1} POW per Gauge`,
            };
            const spendN = Math.max(0, Math.min(maxG, amt | 0));
            if (spendN > 0) {
              const spentCards = engine.spendGauge(attacker, spendN);
              attacker.discard.push(...spentCards);
              const powGain = spendN * (gSpec.powPerGauge || 1);
              ctx.powBonus += powGain;
              engine.logMsg(`${attacker.name} spends ${spendN} Gauge for +${powGain} POW (${b.card.name}).`, 'gauge', attacker.id);
            }
          }
        }
      }
      if (attacker.strikeState && attacker.strikeState.wasHit) {
        if (attCard.hooks && attCard.hooks.beforeIfWasHitPow) {
          ctx.powBonus += attCard.hooks.beforeIfWasHitPow;
        }
        if (attCard.hooks && attCard.hooks.beforeIfWasHitToGauge) {
          ctx.forceAttackToGauge = true;
        }
        for (const b of attacker.boostsInPlay) {
          if (b.card && b.card.boost && b.card.boost.beforeIfWasHitPow) {
            ctx.powBonus += b.card.boost.beforeIfWasHitPow;
          }
          if (b.card && b.card.boost && b.card.boost.beforeIfWasHitToGauge) {
            b._toGaugeThisCleanup = true;
          }
        }
      }
      if (attCard.hooks && attCard.hooks.powPerDamageTakenThisStrike) {
        const taken = (attacker.strikeState && attacker.strikeState.damageTakenThisStrike) || 0;
        if (taken > 0) ctx.powBonus += taken * attCard.hooks.powPerDamageTakenThisStrike;
      }
      for (const b of attacker.boostsInPlay) {
        if (b.card && b.card.boost && b.card.boost.powPerDamageTakenThisStrike) {
          const taken = (attacker.strikeState && attacker.strikeState.damageTakenThisStrike) || 0;
          if (taken > 0) ctx.powBonus += taken * b.card.boost.powPerDamageTakenThisStrike;
        }
      }
      if (attCard.hooks && attCard.hooks.beforeZonePick) {
        yield* handleZonePick(attacker, attCard.hooks.beforeZonePick, attCard.name, ctx);
      }
      if (attCard.hooks && attCard.hooks.beforeOptionalDiscardOwnBoost && attacker.boostsInPlay.length > 0) {
        const bSpec = attCard.hooks.beforeOptionalDiscardOwnBoost;
        const powGain = bSpec.powBonus != null ? bSpec.powBonus : 2;
        const boostOpts = attacker.boostsInPlay.map((b, idx) => ({
          key: `discard_own_boost_${idx}`,
          label: `Discard ${b.card.name} (+${powGain} POW)`,
        }));
        const bChoice = yield {
          type: 'named_choice_effect',
          playerId: attacker.id,
          promptText: `${attCard.name} — Before: Discard one of your Continuous Boosts for +${powGain} POW?`,
          options: boostOpts,
          allowDecline: true,
        };
        if (typeof bChoice === 'string' && bChoice.startsWith('discard_own_boost_')) {
          const idx = Number(bChoice.slice('discard_own_boost_'.length));
          if (Number.isInteger(idx) && idx >= 0 && idx < attacker.boostsInPlay.length) {
            const [removed] = attacker.boostsInPlay.splice(idx, 1);
            const owner = (removed.ownerId && engine.P(removed.ownerId)) || attacker;
            owner.discard.push(removed.card);
            ctx.powBonus = (ctx.powBonus || 0) + powGain;
            engine.logMsg(`${attacker.name} discards ${removed.card.name} from play for +${powGain} POW (${attCard.name}).`, 'buff', attacker.id);
          }
        }
      }
      if (attCard.hooks && attCard.hooks.beforeOptionalFreeBoost) {
        const boostable = attacker.hand.filter(c => c && c.boost && !engine.isFatalityCard(c));
        if (boostable.length > 0) {
          const bOpts = boostable.map(c => ({
            key: `free_boost_${c.uid}`,
            label: `Boost: ${c.name}`,
          }));
          const pick = yield {
            type: 'named_choice_effect',
            playerId: attacker.id,
            promptText: `${attCard.name} — Before: Play a Boost from hand, ignoring cost?`,
            options: bOpts,
            allowDecline: true,
          };
          if (typeof pick === 'string' && pick.startsWith('free_boost_')) {
            const uid = pick.slice('free_boost_'.length);
            const chosenBoost = attacker.hand.find(c => String(c.uid) === uid);
            if (chosenBoost) {
              engine.playForcedBoost(attacker, defender, chosenBoost, { ignoreCost: true, suppressBonusActionAndStrike: true });
            }
          }
        }
      }
      if (attCard.hooks && attCard.hooks.beforeInteractiveDraw) {
        const dSpec = attCard.hooks.beforeInteractiveDraw;
        if (dSpec && typeof dSpec === 'object') {
          if (!dSpec.ifWasHit || attacker.strikeState.wasHit) {
            const minD = dSpec.min != null ? dSpec.min : 0;
            const maxD = dSpec.max != null ? dSpec.max : 1;
            const opts = [];
            for (let k = Math.max(1, minD); k <= maxD; k++) {
              opts.push({ key: `draw_${k}`, label: `Draw ${k}` });
            }
            const pick = yield {
              type: 'named_choice_effect',
              playerId: attacker.id,
              promptText: `${attCard.name} — Before: You may draw ${minD === 0 ? `up to ${maxD}` : `${minD}–${maxD}`}:`,
              options: opts,
              allowDecline: minD === 0,
            };
            if (typeof pick === 'string' && pick.startsWith('draw_')) {
              const cnt = parseInt(pick.slice(5), 10) || 0;
              if (cnt > 0) engine.draw(attacker, cnt);
            } else if (pick === true) {
              engine.draw(attacker, maxD);
            }
          }
        } else {
          const wantsDraw = yield {
            type: 'named_choice_effect',
            playerId: attacker.id,
            promptText: `${attCard.name} — Before: You may draw a card:`,
            options: [{ key: 'draw_1', label: 'Draw 1 card' }],
            allowDecline: true,
          };
          if (wantsDraw === 'draw_1' || wantsDraw === true) {
            engine.draw(attacker, 1);
          }
        }
      }
      if (attCard.hooks && attCard.hooks.beforePlayNestedAttack) {
        yield* engine.executeNestedAttack(attacker, defender, ctx);
        if (ctx._nestedKoWinnerId) {
          koWinnerId = ctx._nestedKoWinnerId;
          if (whoTag === first) secondHappens = false;
          return;
        }
        if (ctx._nestedStunnedDefender) {
          stunnedPlayerId = defender.id;
          if (whoTag === first) {
            secondHappens = false;
            if (defCard) {
              if (engine.isFatalityCard(defCard)) {
                engine.removeFatalityFromGame(defender, defCard._baseCard || defCard, 'Stunned');
              } else if (defCard.neverLeavesPlay) {
                if (defCard.key === 'hc_deus_ex_machina') defender._deusSummoned = false;
              } else {
                defender.discard.push(defCard._baseCard || defCard);
              }
            }
          }
        }
      }
      const postBeforeBoostSig = attacker.boostsInPlay.map(b => b.card && b.card.uid).join(',');
      if (postBeforeBoostSig !== preBeforeBoostSig) {
        const refreshed = liveStats(attacker, defender, attCard, attCriticalPaid, whoTag === 'A' ? attackerSel.fromWildSwing : defenderSel.fromWildSwing, whoTag === 'A' ? attackerSel : defenderSel);
        attStats.pow = refreshed.pow;
        attStats.spd = refreshed.spd;
        attStats.arm = refreshed.arm;
        attStats.grd = refreshed.grd;
        attStats.ignoreArmor = refreshed.ignoreArmor;
        attStats.ignoreGuard = refreshed.ignoreGuard;
        if (engine.lastStrikeInfo && engine.lastStrikeInfo.sides && engine.lastStrikeInfo.sides[attacker.id]) {
          engine.lastStrikeInfo.sides[attacker.id].live = {
            pow: attStats.pow, spd: attStats.spd, arm: attStats.arm, grd: attStats.grd,
            ignoreArmor: !!attStats.ignoreArmor, ignoreGuard: !!attStats.ignoreGuard,
          };
        }
      }
      // A small declarative seam for effects such as Tager's Ultras: choose up
      // to N Gauge during Before, then scale a movement effect by the amount
      // actually paid.  The value is clamped server-side so UI/AI answers cannot
      // overspend or claim movement without payment.
      if (attCard.hooks && attCard.hooks.beforeGaugeSpend) {
        const spec = attCard.hooks.beforeGaugeSpend;
        const max = Math.min(spec.max || 0, engine.gaugeCount(attacker));
        if (max > 0) {
          const answer = yield {
            type: 'gauge_spend_scaling', playerId: attacker.id,
            cardName: attCard.name, cardKey: attCard.key, max,
            effect: spec.effect, perGauge: spec.perGauge || 1,
            powPerGauge: spec.powPerGauge || 0,
          };
          const wanted = Math.max(0, Math.min(max, Number(answer) || 0));
          if (wanted > 0) {
            const spent = engine.spendGauge(attacker, wanted);
            attacker.discard.push(...spent);
            const amount = spent.length * (spec.perGauge || 1);
            if (spec.powPerGauge) ctx.powBonus = (ctx.powBonus || 0) + spent.length * spec.powPerGauge;
            if (spec.effect === 'pull') engine.pullTowardWithoutPassing(defender, attacker, amount);
            else if (spec.effect === 'close') engine.closeSelf(attacker, defender, amount);
            else if (spec.effect === 'advance') engine.advanceSelf(attacker, defender, amount, true);
            engine.logMsg(`${attacker.name} spends ${spent.length} Gauge for ${attCard.name}'s Before effect.`, 'gauge', attacker.id);
          }
        }
      }
      if (attBaseKey === 'rashid_whirlwind_shot') {
        const lo = Math.min(attacker.pos, defender.pos);
        const hi = Math.max(attacker.pos, defender.pos);
        const between = [];
        for (let sp = lo + 1; sp < hi; sp++) between.push(sp);
        if (between.length === 0) {
          engine.placeWhirlwind(attacker, attacker.pos, 'Whirlwind Shot');
        } else if (between.length === 1) {
          engine.placeWhirlwind(attacker, between[0], 'Whirlwind Shot');
        } else {
          const chosen = yield {
            type: 'place_whirlwind',
            playerId: attacker.id,
            cardName: attCard.name,
            cardKey: attCard.key,
            validSpaces: between,
            currentPos: attacker.whirlwindPos,
            opponentPos: defender.pos,
          };
          const target = (Number.isInteger(chosen) && between.includes(chosen)) ? chosen : between[0];
          engine.placeWhirlwind(attacker, target, 'Whirlwind Shot');
        }
      }
      if (attBaseKey === 'fang_ryobenda') {
        const lo = Math.min(attacker.pos, defender.pos);
        const hi = Math.max(attacker.pos, defender.pos);
        const ownClouds = Array.isArray(attacker.poisonClouds) ? attacker.poisonClouds : [];
        const oppClouds = Array.isArray(defender.poisonClouds) ? defender.poisonClouds : [];
        const between = [];
        for (let sp = lo + 1; sp < hi; sp++) {
          if (!ownClouds.includes(sp) && !oppClouds.includes(sp)) between.push(sp);
        }
        if (between.length === 0) {
          engine.placePoisonCloud(attacker, defender.pos, 'Ryobenda');
        } else if (between.length === 1) {
          engine.placePoisonCloud(attacker, between[0], 'Ryobenda');
        } else {
          const chosenKey = yield {
            type: 'named_choice_effect',
            playerId: attacker.id,
            promptText: 'Ryobenda — Place 1 Poison Cloud on an empty space between you and opponent:',
            options: between.map(sp => ({ key: `poison_space_${sp}`, label: `Space ${sp + 1}` })),
            allowDecline: false,
          };
          const parsed = typeof chosenKey === 'string' && chosenKey.startsWith('poison_space_')
            ? Number(chosenKey.slice('poison_space_'.length))
            : NaN;
          const fallback = engine.chooseDefaultPoisonCloudSpaces(attacker, defender, between, 1)[0];
          const target = (Number.isInteger(parsed) && between.includes(parsed)) ? parsed : fallback;
          engine.placePoisonCloud(attacker, target, 'Ryobenda');
        }
      }
      if (attBaseKey === 'rashid_altair') {
        engine.advanceSelf(attacker, defender, 1, true);
        if (attacker.whirlwindPos != null && (attacker.whirlwindPos === attacker.pos || attacker.whirlwindPos === defender.pos)) {
          if (attacker.life <= 8) {
            ctx.powBonus += 2;
            ctx.ignoreGuardThisHit = true;
            engine.logMsg(`${attacker.name}'s Altair surges at ${attacker.life} Life (+2 POW, Ignore Guard)!`, 'buff', attacker.id);
          } else {
            const wantsConsume = yield {
              type: 'altair_consume_whirlwind',
              playerId: attacker.id,
              cardName: attCard.name,
              cardKey: attCard.key,
              whirlwindPos: attacker.whirlwindPos,
            };
            if (wantsConsume) {
              engine.removeWhirlwind(attacker, 'Altair');
              ctx.powBonus += 2;
              ctx.ignoreGuardThisHit = true;
              engine.logMsg(`${attacker.name} consumes Whirlwind for Altair (+2 POW, Ignore Guard)!`, 'buff', attacker.id);
            }
          }
        }
      }
      if (attCard.hooks && attCard.hooks.beforeInteractiveMove) {
        const spec = attCard.hooks.beforeInteractiveMove;
        const effMoveBand = getEffectiveRangeBand(attacker, defender, attCard, attCriticalPaid, attacker.id === initiator, whoTag === 'A' ? attackerSel : defenderSel);
        const effRangeArr = effMoveBand.minR != null ? [effMoveBand.minR, effMoveBand.maxR] : null;
        if (spec.kind === 'advance' || spec.kind === 'self_advance') {
          const { spaces, stepBySpace } = engine.getAdvanceSpaces(attacker, defender, spec.min || 0, spec.max || 3);
          const defaultSpace = engine.chooseDefaultTeleportSpace(attacker, defender, spaces, attCard);
          const answer = yield {
            type: 'self_move', timing: 'before', mode: 'advance',
            playerId: attacker.id, cardName: attCard.name, cardKey: attCard.key,
            spaces, stepBySpace, selfPos: attacker.pos, opponentPos: defender.pos, defaultSpace,
            cardRange: effRangeArr,
            prefersCrossUp: !!(attCard.hooks.bonusIfSideSwapped || (attCriticalPaid && attCard.key === 'blanka_rolling_attack') || attacker.exceeded),
          };
          const targetPos = (Number.isInteger(answer) && spaces.includes(answer)) ? answer : defaultSpace;
          const steps = stepBySpace[targetPos] != null ? stepBySpace[targetPos] : 0;
          if (steps > 0) {
            const beforeSide = attacker.pos < defender.pos;
            engine.advanceSelf(attacker, defender, steps, true);
            if (beforeSide !== (attacker.pos < defender.pos)) ctx.sideSwapped = true;
            engine.logMsg(`${attacker.name} advances ${engine.spaceWord(steps)} (${attCard.name}).`, 'move', attacker.id);
          }
        } else if (spec.kind === 'self_pull') {
          const minPull = spec.min != null ? spec.min : 1;
          const maxPull = spec.max != null ? spec.max : 2;
          const ans = yield {
            type: 'grasp_move', timing: 'before',
            playerId: attacker.id, min: minPull, max: maxPull, forceDirection: 'advance',
            cardKey: attCard.key, cardName: attCard.name, cardRange: effRangeArr,
          };
          const amt = Math.max(minPull, Math.min(maxPull, (ans && ans.amount != null) ? ans.amount : maxPull));
          if (amt > 0) {
            engine.pullTowardWithoutPassing(defender, attacker, amt);
          }
        } else if (spec.kind === 'retreat' || spec.kind === 'self_retreat') {
          const { spaces, stepBySpace } = engine.getRetreatSpaces(attacker, defender, spec.min || 1, spec.max || 2);
          if (spaces.length > 0) {
            let targetPos = spaces[0];
            if (spaces.length > 1) {
              const defaultSpace = engine.chooseDefaultTeleportSpace(attacker, defender, spaces, attCard);
              const answer = yield {
                type: 'self_move', timing: 'before', mode: 'retreat',
                playerId: attacker.id, cardName: attCard.name, cardKey: attCard.key,
                spaces, stepBySpace, selfPos: attacker.pos, opponentPos: defender.pos, defaultSpace,
                cardRange: effRangeArr,
              };
              targetPos = (Number.isInteger(answer) && spaces.includes(answer)) ? answer : defaultSpace;
            }
            const steps = stepBySpace[targetPos] != null ? stepBySpace[targetPos] : 0;
            if (steps > 0) {
              engine.retreatSelf(attacker, defender, steps);
              engine.logMsg(`${attacker.name} retreats ${engine.spaceWord(steps)} (${attCard.name}).`, 'move', attacker.id);
            }
          }
        } else if (spec.kind === 'teleport') {
          const spaces = engine.getTeleportSpaces(attacker, defender, spec.maxDist || 3);
          const defaultSpace = engine.chooseDefaultTeleportSpace(attacker, defender, spaces, attCard);
          const answer = yield {
            type: 'self_move', timing: 'before', mode: 'teleport',
            playerId: attacker.id, cardName: attCard.name, cardKey: attCard.key,
            spaces, selfPos: attacker.pos, opponentPos: defender.pos, defaultSpace,
            cardRange: effRangeArr,
          };
          const targetPos = (Number.isInteger(answer) && spaces.includes(answer)) ? answer : defaultSpace;
          if (targetPos !== attacker.pos) {
            engine.placeSelf(attacker, defender, targetPos, attCard.name);
          }
        } else if (spec.kind === 'move_adjacent') {
          const spaces = engine.getAdjacentEmptySpaces(attacker, defender);
          if (spaces.length > 0) {
            let targetPos = spaces[0];
            if (spaces.length > 1) {
              const defaultSpace = spec.isPlace
                ? engine.chooseDefaultAdjacentTeleportSpace(attacker, defender, spaces, attCard)
                : engine.chooseDefaultTeleportSpace(attacker, defender, spaces, attCard);
              const answer = yield {
                type: 'self_move', timing: 'before', mode: 'move_adjacent',
                playerId: attacker.id, cardName: attCard.name, cardKey: attCard.key,
                spaces, selfPos: attacker.pos, opponentPos: defender.pos, defaultSpace,
                cardRange: effRangeArr,
              };
              targetPos = (Number.isInteger(answer) && spaces.includes(answer)) ? answer : defaultSpace;
            }
            if (targetPos !== attacker.pos) {
              if (spec.isPlace) {
                engine.placeSelf(attacker, defender, targetPos, attCard.name);
              } else {
                const beforeSide = attacker.pos < defender.pos;
                attacker.pos = targetPos;
                if (attacker.strikeState) attacker.strikeState.movedThisStrike = true;
                if (beforeSide !== (attacker.pos < defender.pos)) {
                  ctx.sideSwapped = true;
                  if (attacker.strikeState) attacker.strikeState.movedPastOpponent = true;
                }
                engine.logMsg(`${attacker.name} moves to space ${targetPos + 1} (${attCard.name}).`, 'move', attacker.id);
                engine.triggerPoisonCloudAt(attacker, targetPos, 'entered Poison Cloud');
              }
            }
          }
        } else if (spec.kind === 'advance_or_retreat') {
          const amt = spec.amount || 2;
          const cappedAmt = engine.cappedSelfMove(attacker, amt, false);
          const blocksPass = !!(defender.strikeState && defender.strikeState.blocksOpponentPassThrough);
          const adv = Engine.simulateMovementPath(attacker.pos, defender.pos, cappedAmt, 'advance', { blocksPassThrough: blocksPass });
          const ret = Engine.simulateMovementPath(attacker.pos, defender.pos, cappedAmt, 'retreat');
          const moveBySpace = {};
          const spaces = [];
          const addOpt = (pos, dir) => {
            if (!moveBySpace[pos]) {
              moveBySpace[pos] = { dir, steps: cappedAmt };
              spaces.push(pos);
            }
          };
          addOpt(adv.endSpace, 'advance');
          addOpt(ret.endSpace, 'retreat');
          spaces.sort((a, b) => a - b);
          if (spaces.length > 0 && cappedAmt > 0) {
            let targetPos = spaces[0];
            if (spaces.length > 1) {
              const defaultSpace = engine.chooseDefaultTeleportSpace(attacker, defender, spaces, attCard);
              const answer = yield {
                type: 'self_move', timing: 'before', mode: 'advance_or_retreat',
                playerId: attacker.id, cardName: attCard.name, cardKey: attCard.key,
                spaces, moveBySpace, selfPos: attacker.pos, opponentPos: defender.pos, defaultSpace,
                cardRange: effRangeArr, amount: amt,
              };
              targetPos = (Number.isInteger(answer) && spaces.includes(answer)) ? answer : defaultSpace;
            }
            const chosen = moveBySpace[targetPos] || { dir: 'advance', steps: cappedAmt };
            if (chosen.dir === 'retreat') {
              engine.retreatSelf(attacker, defender, chosen.steps);
              engine.logMsg(`${attacker.name} retreats ${engine.spaceWord(chosen.steps)} (${attCard.name}).`, 'move', attacker.id);
            } else {
              const beforeSide = attacker.pos < defender.pos;
              engine.advanceSelf(attacker, defender, chosen.steps, true);
              if (beforeSide !== (attacker.pos < defender.pos)) ctx.sideSwapped = true;
              engine.logMsg(`${attacker.name} advances ${engine.spaceWord(chosen.steps)} (${attCard.name}).`, 'move', attacker.id);
            }
          }
        } else if (spec.kind === 'push_or_pull') {
          const amt = spec.amount || 2;
          const ans = yield {
            type: 'grasp_move', timing: 'before',
            playerId: attacker.id, min: amt, max: amt, forceDirection: null,
            cardKey: attCard.key, cardName: attCard.name, cardRange: effRangeArr,
          };
          const dir = (ans && ans.direction === 'retreat') ? 'retreat' : 'advance';
          if (dir === 'advance') {
            engine.pullTowardWithoutPassing(defender, attacker, amt);
          } else {
            engine.pushAway(defender, attacker, amt);
          }
        }
      }
      if (attCard.hooks && attCard.hooks.beforeOptionalForceSpendForPow) {
        yield* spendForPow(attCard.hooks.beforeOptionalForceSpendForPow, 'before');
      }
      // Scorpion Exceed: "Before: You may spend {1} to Pull 1."
      if (attacker.exceeded && attChar && attChar.beforeOptionalForceSpendForPull && !attCard.alwaysMiss && !defender.strikeState.movementImmune && attacker.life > 0 && defender.life > 0 && !engine.gameOver) {
        const pullAmt = attChar.beforeOptionalForceSpendForPull;
        const spendableHand = attacker.hand.filter(c => engine.canSpendForForce(c));
        const spendableGauge = attacker.gauge.filter(c => engine.canSpendForForce(c));
        const totalSpendable = [...spendableHand, ...spendableGauge].reduce((s, c) => s + engine.forceValueOfCard(c), 0);
        if (totalSpendable >= 1) {
          const effPullBand = getEffectiveRangeBand(attacker, defender, attCard, attCriticalPaid, attacker.id === initiator, whoTag === 'A' ? attackerSel : defenderSel);
          const curDist = engine.range(attacker, defender);
          const ans = yield {
            type: 'scorpion_exceed_pull_choice',
            playerId: attacker.id,
            cardName: attCard.name,
            cardKey: attCard.key,
            pullAmount: pullAmt,
            dist: curDist,
            cardRange: effPullBand.minR != null ? [effPullBand.minR, effPullBand.maxR] : null,
            inRange: effPullBand.minR != null && curDist >= effPullBand.minR && curDist <= effPullBand.maxR,
            isFatality: engine.isFatalityCard(attCard),
            defenderLife: defender.life,
            defenderImmune: !!engine.isPushPullImmune(defender),
            hand: spendableHand.map(c => ({ uid: c.uid, key: c.key, name: c.name, forceValue: engine.forceValueOfCard(c) })),
            gauge: spendableGauge.map(c => ({ uid: c.uid, key: c.key, name: c.name, forceValue: engine.forceValueOfCard(c) })),
          };
          let paidUids = null;
          if (ans && typeof ans === 'object' && Array.isArray(ans.uids) && ans.uids.length > 0) {
            const validUids = ans.uids.filter(u => {
              const c = engine.findCardInHandOrGauge(attacker, u);
              return c && engine.canSpendForForce(c);
            });
            if (engine.sumForceValue(attacker, validUids) >= 1) paidUids = validUids;
          } else if (ans === true || ans === 1) {
            paidUids = engine.pickExactForceCards(attacker, 1);
          }
          if (paidUids && paidUids.length > 0) {
            engine.payForceFromHandOrGauge(attacker, paidUids, `${attacker.name}'s Exceed Pull ${pullAmt}`);
            engine.pushToward(defender, attacker, pullAmt);
            engine.logMsg(`${attacker.name} spends Force to Pull ${defender.name} ${engine.spaceWord(pullAmt)} (Exceeded)!`, 'move', attacker.id);
          }
        }
      }
      if (attCard.hooks && attCard.hooks.beforeOptionalKunaiSpend && (attacker.kunai || 0) > 0) {
        const spec = attCard.hooks.beforeOptionalKunaiSpend;
        const max = Math.min(spec.max || 0, attacker.kunai || 0);
        if (max > 0) {
          const effRangeBand = getEffectiveRangeBand(attacker, defender, attCard, attCriticalPaid, attacker.id === initiator, whoTag === 'A' ? attackerSel : defenderSel);
          const curDist = engine.range(attacker, defender);
          const defCritPaid = !!gp[defender.id];
          const defStunImmune = !!(defCard && defCard.critical && defCard.critical.stunImmune && defCritPaid) ||
            !!(defCard && defCard.hooks && defCard.hooks.stunImmune) ||
            defender.boostsInPlay.some(b => b.card.boost && b.card.boost.stunImmune);
          const ans = yield {
            type: 'optional_kunai_spend', timing: 'before', playerId: attacker.id, max,
            powPer: spec.powPer || 0, rangeMaxPer: spec.rangeMaxPer || 0,
            cardName: attCard.name, cardKey: attCard.key,
            dist: curDist,
            cardRange: effRangeBand.minR != null ? [effRangeBand.minR, effRangeBand.maxR] : null,
            currentPow: (attStats.pow || 0) + (ctx.powBonus || 0),
            defenderArm: attStats.ignoreArmor ? 0 : (defStats.arm || 0),
            defenderGrd: (ctx.ignoreGuardThisHit || attStats.ignoreGuard) ? 0 : (defStats.grd || 0),
            defenderLife: defender.life,
            defenderStunImmune: defStunImmune,
            isFirstActivation: whoTag === first,
          };
          const want = Math.max(0, Math.min(max, (ans && typeof ans === 'object' ? ans.amount : ans) | 0));
          if (want > 0) {
            const spent = engine.spendKunai(attacker, want, attCard.name);
            if (spent > 0) {
              const pBonus = spent * (spec.powPer || 0);
              const rBonus = spent * (spec.rangeMaxPer || 0);
              ctx.powBonus += pBonus;
              attacker.strikeState.beforeKunaiPowBonus = (attacker.strikeState.beforeKunaiPowBonus || 0) + pBonus;
              attacker.strikeState.beforeKunaiRangeMaxBonus = (attacker.strikeState.beforeKunaiRangeMaxBonus || 0) + rBonus;
            }
          }
        }
      }
      if (attCard.hooks && attCard.hooks.selfCannotHitIfSideSwap && ctx.sideSwapped) {
        ctx.selfCannotHit = true;
      }
      if (attCard.hooks && attCard.hooks.bonusIfSideSwapped && (ctx.sideSwapped || attacker.strikeState.movedPastOpponent)) {
        const bsw = attCard.hooks.bonusIfSideSwapped;
        if (bsw.pow) ctx.powBonus += bsw.pow;
        if (bsw.grd) attStats.grd += bsw.grd;
        if (bsw.ignoreGuard) ctx.ignoreGuardThisHit = true;
      }
      if (attCriticalPaid && attCard.critical && attCard.critical.before) attCard.critical.before(ctx);
      // Rainwater's "Before: You may Retreat 1." — a real yielded choice, not
      // auto-resolved, since retreating changes whether THIS card's own Hit
      // (range 2-4) ends up in range at all — see cards.js's AXL header comment
      // for why this isn't treated as an "up to X" cosmetic auto-resolve.
      if (attCard.hooks && attCard.hooks.optionalRetreat) {
        const effOptRetBand = getEffectiveRangeBand(attacker, defender, attCard, attCriticalPaid, attacker.id === initiator, whoTag === 'A' ? attackerSel : defenderSel);
        const optRetRange = effOptRetBand.minR != null ? [effOptRetBand.minR, effOptRetBand.maxR] : (Array.isArray(attCard.range) ? attCard.range : null);
        const wantsRetreat = yield {
          type: 'optional_retreat', timing: 'before', playerId: attacker.id,
          cardName: attCard.name, cardKey: attCard.key, cardRange: optRetRange,
          amount: attCard.hooks.optionalRetreat,
        };
        if (wantsRetreat) {
          engine.retreatSelf(attacker, defender, attCard.hooks.optionalRetreat);
          engine.logMsg(`${attacker.name} retreats ${engine.spaceWord(attCard.hooks.optionalRetreat)} (${attCard.name}).`);
        }
      }
      // Refresh distance/edge/movement-sensitive character attackStatMods (e.g. Rose Range 3+, Haggar Range 1 + oppAtEdge, Adam oppMovedThisStrike, Skate/Roo movedPastOpponent)
      // when Before: movement changed the distance, edge state, or mid-Strike movement flags since Reveal.
      {
        const postDist = engine.range(attacker, defender);
        for (const [p, oppP, c, st, isInit, fromWS] of [
          [attacker, defender, attCard, attStats, attacker.id === initiator, whoTag === 'A' ? attackerSel.fromWildSwing : defenderSel.fromWildSwing],
          [defender, attacker, defCard, defStats, defender.id === initiator, whoTag === 'A' ? defenderSel.fromWildSwing : attackerSel.fromWildSwing],
        ]) {
          const pChar = CHARACTERS[p.characterKey];
          const prevDist = p && p.strikeState && p.strikeState.revealDist != null ? p.strikeState.revealDist : null;
          const prevOppAtEdge = !!(p && p.strikeState && p.strikeState.revealOppAtEdge);
          const prevOppPos = p && p.strikeState && p.strikeState.revealOppPos != null ? p.strikeState.revealOppPos : null;
          const postOppAtEdge = !!(oppP && (oppP.pos === 0 || oppP.pos === BOARD_SIZE - 1));
          const postOppPos = oppP ? oppP.pos : null;
          const prevOppMoved = !!(p && p.strikeState && p.strikeState._prevOppMovedThisStrike);
          const postOppMoved = !!(oppP && oppP.strikeState && oppP.strikeState.movedThisStrike);
          const prevPassed = !!(p && p.strikeState && p.strikeState._prevMovedPastOpponent);
          const postPassed = !!(p && p.strikeState && p.strikeState.movedPastOpponent);
          const prevRetreated = !!(p && p.strikeState && p.strikeState._prevRetreatedThisStrike);
          const postRetreated = !!(p && p.strikeState && p.strikeState.retreatedThisStrike);
          const tracksMove = !!(pChar && pChar.attackStatModsTracksOppMove);
          const dynamicRange = !!(pChar && pChar.attackStatModsDynamicRange === true);
          const changed = (dynamicRange && prevDist != null && (prevDist !== postDist || prevOppAtEdge !== postOppAtEdge || (prevOppPos != null && prevOppPos !== postOppPos))) ||
            (tracksMove && (prevOppMoved !== postOppMoved || prevPassed !== postPassed || prevRetreated !== postRetreated));
          if (pChar && pChar.attackStatMods && changed && c) {
            const oldM = pChar.attackStatMods(p, c, {
              initiator: isInit, fromWildSwing: !!fromWS,
              dist: prevDist != null ? prevDist : postDist,
              oppAtEdge: prevOppAtEdge,
              oppPos: prevOppPos != null ? prevOppPos : postOppPos,
              opponent: oppP,
              oppMovedThisStrike: prevOppMoved,
              movedPastOpponent: prevPassed,
              retreatedThisStrike: prevRetreated,
            }) || {};
            const newM = pChar.attackStatMods(p, c, {
              initiator: isInit, fromWildSwing: !!fromWS,
              dist: postDist,
              oppAtEdge: postOppAtEdge,
              oppPos: postOppPos,
              opponent: oppP,
              oppMovedThisStrike: postOppMoved,
              movedPastOpponent: postPassed,
              retreatedThisStrike: postRetreated,
            }) || {};
            st.pow += (newM.pow || 0) - (oldM.pow || 0);
            st.arm += (newM.arm || 0) - (oldM.arm || 0);
            st.grd += (newM.grd || 0) - (oldM.grd || 0);
            if (newM.ignoreArmor && !oldM.ignoreArmor) st.ignoreArmor = true;
            else if (!newM.ignoreArmor && oldM.ignoreArmor && !st._nonCharIgnoreArmor) st.ignoreArmor = false;
            if (newM.ignoreGuard && !oldM.ignoreGuard) st.ignoreGuard = true;
            else if (!newM.ignoreGuard && oldM.ignoreGuard && !st._nonCharIgnoreGuard) st.ignoreGuard = false;
            p.strikeState.revealDist = postDist;
            p.strikeState.revealOppAtEdge = postOppAtEdge;
            p.strikeState.revealOppPos = postOppPos;
            p.strikeState._prevOppMovedThisStrike = postOppMoved;
            p.strikeState._prevMovedPastOpponent = postPassed;
            p.strikeState._prevRetreatedThisStrike = postRetreated;
            if (engine.lastStrikeInfo && engine.lastStrikeInfo.sides && engine.lastStrikeInfo.sides[p.id]) {
              engine.lastStrikeInfo.sides[p.id].live = {
                pow: st.pow, spd: st.spd, arm: st.arm, grd: st.grd,
                ignoreArmor: !!st.ignoreArmor, ignoreGuard: !!st.ignoreGuard,
              };
            }
          }
          // Refresh boost liveStatModsVsOpponentAttack when oppMovedThisStrike flips during Before:
          if (prevOppMoved !== postOppMoved && Array.isArray(p.boostsInPlay)) {
            const oldInfo = { oppMovedThisStrike: prevOppMoved, oppInitiated: !isInit, oppCardKey: null };
            const newInfo = { oppMovedThisStrike: postOppMoved, oppInitiated: !isInit, oppCardKey: null };
            let boostChanged = false;
            for (const b of p.boostsInPlay) {
              if (b.card && b.card.boost && b.card.boost.liveStatModsVsOpponentAttack) {
                const om = b.card.boost.liveStatModsVsOpponentAttack(oldInfo) || {};
                const nm = b.card.boost.liveStatModsVsOpponentAttack(newInfo) || {};
                const dp = (nm.pow || 0) - (om.pow || 0);
                const da = (nm.arm || 0) - (om.arm || 0);
                const dg = (nm.grd || 0) - (om.grd || 0);
                if (dp || da || dg) {
                  st.pow += dp; st.arm += da; st.grd += dg;
                  boostChanged = true;
                }
              }
            }
            if (boostChanged) {
              p.strikeState._prevOppMovedThisStrike = postOppMoved;
              if (engine.lastStrikeInfo && engine.lastStrikeInfo.sides && engine.lastStrikeInfo.sides[p.id]) {
                engine.lastStrikeInfo.sides[p.id].live = {
                  pow: st.pow, spd: st.spd, arm: st.arm, grd: st.grd,
                  ignoreArmor: !!st.ignoreArmor, ignoreGuard: !!st.ignoreGuard,
                };
              }
            }
          }
        }
      }
      pushTimeline({ phase: 'before', actor: attacker.id, sideSwapped: !!ctx.sideSwapped });
      if (defender.life <= 0) {
        if (whoTag === first) secondHappens = false;
        koWinnerId = attacker.id;
        return ctx;
      }

      // range check (with Knee Bash-style initiator bonus, Dhalsim's +1~1 Normals,
      // and Critical +maxRange bonuses). `attackRange` is `range(attacker, defender)`
      // for everyone except Zato-1 measuring a Special/Ultra from Eddie.
      const rng = engine.attackRange(attacker, defender, attCard);
      const { minR, maxR } = getEffectiveRangeBand(attacker, defender, attCard, attCriticalPaid, attacker.id === initiator, whoTag === 'A' ? attackerSel : defenderSel);
      const minRangeImmune = !!(defender.strikeState.immuneToMinRangeAtLeast != null && minR != null && minR >= defender.strikeState.immuneToMinRangeAtLeast);
      const rangeImmune = minRangeImmune || !!(defender.strikeState.rangeImmune && defender.strikeState.rangeImmune.includes(rng));
      const passiveRangeInclude = !!(attChar.sideSwapRangeInclude && ctx.sideSwapped) ||
        !!(attCard.rangeIncludeIfSideSwapped && ctx.sideSwapped);
      const burstTimeBlocked = !!(attCard.noHitWithoutContinuousBoost && !(attacker.boostsInPlay || []).some(b => !b.ownerId || b.ownerId === attacker.id));
      const attHasRangeBoost = Array.isArray(attacker.boostsInPlay) && attacker.boostsInPlay.some(b =>
        b.card && b.card.boost && ((b.card.boost.rangeMaxBonus || 0) > 0 || (b.card.boost.rangeMinBonus || 0) < 0)
      );
      const excludedByRangeGap = !!(Array.isArray(attCard.rangeExclude) && attCard.rangeExclude.includes(rng) && !attHasRangeBoost && !(attacker.strikeState && attacker.strikeState.setOptionRangeBonus > 0));
      const inRange = !rangeImmune && !excludedByRangeGap && !attCard.alwaysMiss && !burstTimeBlocked && !ctx.selfCannotHit && !defender.strikeState.unhittable &&
        ((minR != null && maxR != null && rng >= minR && rng <= maxR) || passiveRangeInclude);
      pushTimeline({ phase: 'range', actor: attacker.id, hitLanded: !!inRange, range: rng });
      if (burstTimeBlocked) engine.logMsg(`${attacker.name}'s ${attCard.name} does not hit \u2014 no Continuous Boost in play.`, 'miss', defender.id, { attackerId: attacker.id });

      // Range check as data (see lastStrikeInfo above). Recorded HERE, not at
      // set time, because `rng` is the distance as it stands after this card's
      // own Before-movement has already run \u2014 which is exactly the point a
      // beginner misses when a card that looked out of range connects anyway.
      recordStrikeEvent({
        type: 'activate',
        attackerId: attacker.id, defenderId: defender.id,
        cardName: attCard.name, rng,
        bandMin: minR != null ? minR : 0,
        bandMax: maxR != null ? maxR : 0,
        inRange,
        missReason: inRange ? null : (rangeImmune ? 'range_immune'
          : (attCard.alwaysMiss || burstTimeBlocked || ctx.selfCannotHit || defender.strikeState.unhittable) ? 'cannot_hit'
            : 'out_of_range'),
      });

      if (inRange) {
        ctx.hitRange = rng;
        ctx.hadBoostInPlayAtHitStart = attacker.boostsInPlay.length > 0;
        const oppOnWhirlwindAtHitStart = !!(attChar.usesWhirlwind && attacker.whirlwindPos != null && defender.pos === attacker.whirlwindPos);
        const hitSelfMoveSpecs = [];
        if (attCard.hooks && attCard.hooks.hitSelfMove) hitSelfMoveSpecs.push(attCard.hooks.hitSelfMove);
        if (attCriticalPaid && attCard.critical && attCard.critical.hitSelfMove) hitSelfMoveSpecs.push(attCard.critical.hitSelfMove);
        for (const spec of hitSelfMoveSpecs) {
          if (attacker.life <= 0 || defender.life <= 0 || engine.gameOver) break;
          if (spec.mode === 'close_or_retreat') {
            const amt = spec.amount || 1;
            const choice = yield {
              type: 'named_choice_effect',
              playerId: attacker.id,
              promptText: `${attCard.name} — Hit:`,
              options: [
                { key: 'close', label: `Close ${amt}` },
                { key: 'retreat', label: `Retreat ${amt}` },
              ],
              allowDecline: !!spec.allowDecline,
            };
            if (choice === 'close') engine.closeSelf(attacker, defender, amt);
            else if (choice === 'retreat') engine.retreatSelf(attacker, defender, amt);
          } else if (spec.mode === 'retreat_up_to') {
            const { spaces, stepBySpace } = engine.getRetreatSpaces(attacker, defender, spec.min || 0, spec.max || 2);
            const defaultSpace = engine.chooseDefaultTeleportSpace(attacker, defender, spaces, null);
            const answer = yield {
              type: 'self_move', timing: 'hit', mode: 'retreat',
              playerId: attacker.id, cardName: attCard.name, cardKey: attCard.key,
              spaces, stepBySpace, selfPos: attacker.pos, opponentPos: defender.pos, defaultSpace,
            };
            const targetPos = (Number.isInteger(answer) && spaces.includes(answer)) ? answer : defaultSpace;
            const steps = stepBySpace[targetPos] != null ? stepBySpace[targetPos] : 0;
            if (steps > 0) engine.retreatSelf(attacker, defender, steps);
          } else if (spec.amount && !spec.max) {
            const amt = spec.amount;
            const choice = yield {
              type: 'named_choice_effect',
              playerId: attacker.id,
              promptText: `${attCard.name} — Hit:`,
              options: [
                { key: 'advance', label: `Advance ${amt}` },
                { key: 'retreat', label: `Retreat ${amt}` },
              ],
              allowDecline: !!spec.allowDecline,
            };
            if (choice === 'advance') engine.advanceSelf(attacker, defender, amt, true);
            else if (choice === 'retreat') engine.retreatSelf(attacker, defender, amt);
          } else {
            const { spaces, moveBySpace } = engine.getSelfMoveSpaces(attacker, defender, spec.min || 0, spec.max || 2);
            const defaultSpace = engine.chooseDefaultTeleportSpace(attacker, defender, spaces, null);
            const answer = yield {
              type: 'self_move', timing: 'hit', mode: 'move',
              playerId: attacker.id, cardName: attCard.name, cardKey: attCard.key,
              spaces, moveBySpace, selfPos: attacker.pos, opponentPos: defender.pos, defaultSpace,
            };
            const targetPos = (Number.isInteger(answer) && spaces.includes(answer)) ? answer : defaultSpace;
            const mv = moveBySpace[targetPos];
            if (mv && mv.steps > 0) {
              if (mv.dir === 'advance') engine.advanceSelf(attacker, defender, mv.steps, true);
              else if (mv.dir === 'retreat') engine.retreatSelf(attacker, defender, mv.steps);
              engine.logMsg(`${attacker.name} moves to space ${attacker.pos + 1} (${attCard.name}).`, 'move', attacker.id);
            }
          }
          if (spec.drawAfter) engine.draw(attacker, spec.drawAfter);
          if (defender.life <= 0 || engine.gameOver) {
            if (whoTag === first) secondHappens = false;
            if (!koWinnerId) koWinnerId = attacker.id;
            return ctx;
          }
        }
        if (attCard.hooks && attCard.hooks.hitOptionalSustainBoost && attacker.boostsInPlay.length > 0 && attacker.life > 0 && defender.life > 0 && !engine.gameOver) {
          const sOpts = attacker.boostsInPlay.map((b, idx) => ({
            key: `sustain_boost_${idx}`,
            label: `Sustain ${b.card.name}`,
          }));
          const sPick = yield {
            type: 'named_choice_effect',
            playerId: attacker.id,
            promptText: `${attCard.name} — Hit: Sustain one of your Continuous Boosts?`,
            options: sOpts,
            allowDecline: true,
          };
          if (typeof sPick === 'string' && sPick.startsWith('sustain_boost_')) {
            const sIdx = Number(sPick.slice('sustain_boost_'.length));
            if (Number.isInteger(sIdx) && sIdx >= 0 && sIdx < attacker.boostsInPlay.length) {
              attacker.boostsInPlay[sIdx]._sustainOnce = true;
              engine.logMsg(`${attacker.name} marks ${attacker.boostsInPlay[sIdx].card.name} to be sustained (${attCard.name}).`, 'sustain', attacker.id);
            }
          }
        }
        if (attCard.hooks && attCard.hooks.interactiveHit === 'grasp_move' && (!attCard.hooks.interactiveHitOnlyIfSideSwapped || ctx.sideSwapped)) {
          // Generalized: Grasp is min:1/max:2/either-direction (the original card),
          // but this same yield/UI machinery is reused as-is for any card needing an
          // interactive "move the defender N spaces, attacker's choice" Hit — e.g.
          // Cammy's Cannon Spike (fixed amount, direction-only choice: set
          // moveMin===moveMax) and her CQC/Gyro Drive Smasher (0..8 "any number of
          // spaces", optionally direction-locked via moveForceDirection). Defaults
          // preserve Grasp's exact original behavior when a card doesn't set them.
          const mMin = attCard.hooks.moveMin != null ? attCard.hooks.moveMin : 1;
          const mMax = attCard.hooks.moveMax != null ? attCard.hooks.moveMax : 2;
          const forceDir = attCard.hooks.moveForceDirection || null;
          const edgePushDamage = (attChar && attChar.edgePushLifeLoss && attacker.strikeState && !attacker.strikeState.edgePushTriggeredThisStrike)
            ? attChar.edgePushLifeLoss : 0;
          const answer = yield {
            type: 'grasp_move', playerId: attacker.id, min: mMin, max: mMax, forceDirection: forceDir,
            thenPush: attCard.hooks.thenPush || 0, edgePushDamage,
            cardName: attCard.name, cardKey: attCard.key,
          };
          const amount = Math.max(mMin, Math.min(mMax, (answer && answer.amount != null) ? answer.amount : mMax));
          const direction = forceDir || (answer && answer.direction) || 'retreat';
          const beforePos = defender.pos;
          const prevMoveKind = engine._activeMoveTelemetryKind;
          engine._activeMoveTelemetryKind = 'throw';
          try {
            if (direction === 'advance') engine.pushToward(defender, attacker, amount);
            else engine.pushAway(defender, attacker, amount);
          } finally {
            engine._activeMoveTelemetryKind = prevMoveKind || null;
          }
          const actualMoved = Math.abs(defender.pos - beforePos);
          if (actualMoved > 0) {
            engine.logMsg(`${attacker.name}'s ${attCard.name} moves ${defender.name} ${engine.spaceWord(actualMoved)} (${direction === 'advance' ? 'toward' : 'away from'} ${attacker.name}).`, 'move', defender.id, { amount: actualMoved });
          }
          // Optional per-card follow-up that needs to know the ACTUAL distance moved
          // (may be less than requested if clamped by the board edge) — e.g. Gyro
          // Drive Smasher's "+1POW for each space pulled this way."
          if (attCard.hooks.afterInteractiveMove) attCard.hooks.afterInteractiveMove(ctx, actualMoved);
        } else if (attCard.hooks && attCard.hooks.hit) {
          attCard.hooks.hit(ctx);
        }
        if (defender.life <= 0 || engine.gameOver) {
          if (whoTag === first) secondHappens = false;
          if (!koWinnerId) koWinnerId = attacker.id;
          return;
        }
        if (attCriticalPaid && attCard.critical && attCard.critical.hit) attCard.critical.hit(ctx);
        // Axl Bomber's "Hit: ... You may spend 1 Gauge. If you do, Advantage." —
        // a genuine cost/benefit yielded choice (see cards.js's AXL header
        // comment), same treatment as Block's reactive Force-for-Armor: a real
        // pause for player input, not an auto-resolve. Generalized off
        // `hooks.optionalGaugeSpend` (amount + whether it grants Advantage)
        // rather than hardcoded to this one card, in case a future card reuses
        // the same shape.
        if (defender.life > 0 && !engine.gameOver && attCard.hooks && attCard.hooks.optionalDiscardBoost) {
          const spec = attCard.hooks.optionalDiscardBoost;
          const matchIdx = attacker.boostsInPlay.findIndex(b => b && b.card && b.card.key === spec.cardKey);
          if (matchIdx !== -1) {
            const label = spec.label || attacker.boostsInPlay[matchIdx].card.name;
            const bonusParts = [];
            if (spec.pow) bonusParts.push(`+${spec.pow} POW`);
            if (spec.ignoreArmor) bonusParts.push('Ignore Armor');
            const bonusText = bonusParts.join(' and ');
            const choice = yield {
              type: 'named_choice_effect',
              playerId: attacker.id,
              promptText: `${attCard.name} — Discard ${label} boost from play for ${bonusText}?`,
              options: [
                { key: 'discard_boost_bonus', label: `Discard ${label} (${bonusText})` },
              ],
              allowDecline: true,
            };
            if (choice === 'discard_boost_bonus') {
              const idxNow = attacker.boostsInPlay.findIndex(b => b && b.card && b.card.key === spec.cardKey);
              if (idxNow !== -1) {
                const [removed] = attacker.boostsInPlay.splice(idxNow, 1);
                if (removed && removed.card) attacker.discard.push(removed.card);
                if (spec.pow) ctx.powBonus += spec.pow;
                if (spec.ignoreArmor) attStats.ignoreArmor = true;
                engine.logMsg(`${attacker.name} discards ${label} boost for ${attCard.name} (${bonusText})!`, 'buff', attacker.id);
              }
            }
          }
        }
        if (defender.life > 0 && attCard.hooks && attCard.hooks.optionalGaugeSpend) {
          const spec = attCard.hooks.optionalGaugeSpend;
          if (engine.gaugeCount(attacker) >= spec.amount) {
            const wantsSpend = yield {
              type: 'optional_gauge_spend', playerId: attacker.id, cardName: attCard.name, cardKey: attCard.key,
              amount: spec.amount, grantsAdvantage: !!spec.grantsAdvantage,
            };
            if (wantsSpend) {
              const spent = engine.spendGauge(attacker, spec.amount);
              attacker.discard.push(...spent);
              engine.logMsg(`${attacker.name} spends ${spec.amount} Gauge (${attCard.name}).`, 'gauge', attacker.id);
              if (spec.grantsAdvantage) engine.grantAdvantage(attacker, attCard.name);
            }
          }
        }
        // Cammy's Exceeded rider: "...and has 'Hit: +1POW and Advantage.'" — an
        // extra Hit-time effect layered onto ANY attack card she uses, but ONLY
        // when Exceeded AND the passive above actually triggered (moved past the
        // opponent this Strike). Data-driven off CHARACTERS[key].exceededSideSwapHit
        // (see cards.js) rather than a character-identity branch here.
        if (attacker.exceeded && ctx.sideSwapped && attChar.exceededSideSwapHit) attChar.exceededSideSwapHit(ctx);
        // Testament/Giovanna's Innate/Exceed: "Your Normals have 'Hit: ...'" — an extra
        // Hit-time effect layered onto any NORMAL (not Special/Ultra) this character
        // sets. Data-driven off CHARACTERS[key].normalsHitHook (mirrors
        // normalsStatMods/normalsRangeBonus's "gate on card.type === 'normal'" pattern
        // above) rather than a character-identity branch here. A generator (not a plain
        // function) so it can `yield` for a genuine choice (Testament's "may Push or
        // Pull 1") the same way Grasp does — see `attCard.hooks.interactiveHit` above.
        if (attCard.type === 'normal' && attChar.normalsHitHook) yield* attChar.normalsHitHook(ctx);
        // Season 5 / BlazBlue needed the ungated version of the same idea: a
        // character-level Hit effect on ANY attack ("Hit: Gain 1 life" is Ragna's
        // whole Innate; Noel's and Nu-13's Exceeds add one too). Also a generator,
        // for the same reason normalsHitHook is one.
        if (attChar.attackHitHook) yield* attChar.attackHitHook(ctx);
        if (defender.life <= 0 || engine.gameOver) {
          if (whoTag === first) secondHappens = false;
          if (!koWinnerId) koWinnerId = attacker.id;
          return;
        }
        // Giovanna's "[Action] Strike with 'Hit: Draw N'": an extra Hit-time effect
        // that only applies to the ONE Strike triggered by a character action (any
        // card, not just Normals) — gated on the same `actionStrikeThisTurn` flag
        // `liveStats`'s `actionStrikePowBonus` (Baiken/I-No/Giovanna's Exceed +POW)
        // already uses. Data-driven off CHARACTERS[key].actionStrikeHitHook.
        if (attacker.turnState.actionStrikeThisTurn && attChar.actionStrikeHitHook) attChar.actionStrikeHitHook(ctx);
        // C. Viper's Temple Massage ("Hit: Spend up to {4}. For each Force
        // spent, +1POW.") and Thunder Knuckle's boost (identical shape, but
        // from a continuous boost active on a LATER Strike rather than the
        // card's own text) — a genuine cost/benefit trade like Block's
        // reactive Force-for-Armor, so it's a real yield, not an auto-max.
        // One shared yield type reused for both sources.
        //
        // Force is counted by VALUE, not by card count (forceValueOfCard — an Ultra is
        // worth 2), matching every other Force payment in this engine, and the cards
        // spent are chosen cheapest-first instead of taken off the front of the hand.
        // The old version did neither: `maxForce` was `hand.length`, and it discarded
        // `hand[0]` repeatedly, so a player could lose an Ultra to buy +1POW. Those are
        // the same two bugs Block's reactive spend had. The comment here used to claim
        // "which specific cards isn't a strategically meaningful choice", which isn't
        // true once the cards differ in both Force value and play value.
        if (attCard.hooks && attCard.hooks.liveRangePowBonus && rng === attCard.hooks.liveRangePowBonus.range) {
          ctx.powBonus += attCard.hooks.liveRangePowBonus.pow || 0;
        }
        if (attCard.hooks && attCard.hooks.powAndGuardBonusIfOppMoved && defender.strikeState.movedThisStrike) {
          ctx.powBonus += attCard.hooks.powAndGuardBonusIfOppMoved.pow || 0;
        }
        if (defender.life > 0 && attCard.hooks && attCard.hooks.optionalForceSpendForPow) {
          yield* spendForPow(attCard.hooks.optionalForceSpendForPow, 'hit');
        }
        if (defender.life > 0 && attCard.hooks && attCard.hooks.hitOptionalForceSpend) {
          yield* spendForPow(attCard.hooks.hitOptionalForceSpend, 'hit');
        }
        if (defender.life > 0 && attCard.hooks && attCard.hooks.hitZonePick) {
          yield* handleZonePick(attacker, attCard.hooks.hitZonePick, attCard.name);
        }
        if (defender.life > 0 && attCard.hooks && attCard.hooks.hitChoice) {
          const spec = attCard.hooks.hitChoice;
          const opts = typeof spec.options === 'function' ? spec.options(ctx) : spec.options;
          if (Array.isArray(opts) && opts.length > 0) {
            const choice = yield {
              type: 'named_choice_effect',
              playerId: attacker.id,
              promptText: `${attCard.name} — Hit:`,
              options: opts,
              allowDecline: !!spec.allowDecline,
            };
            if (choice && spec.resolve) spec.resolve(ctx, choice);
          }
        }
        for (const b of attacker.boostsInPlay) {
          if (defender.life > 0 && b.card && b.card.boost && b.card.boost.onHitChoice === 'push_pull_1') {
            const mv = yield {
              type: 'grasp_move', playerId: attacker.id,
              min: 1, max: 1, cardName: b.card.name, cardKey: b.card.key,
            };
            const dir = (mv && mv.direction) || 'retreat';
            if (dir === 'advance') engine.pushToward(defender, attacker, 1);
            else engine.pushAway(defender, attacker, 1);
          }
          if (defender.life > 0 && b.card && b.card.boost && b.card.boost.onHitChoice === 'push_1_or_2') {
            const ch = yield {
              type: 'named_choice_effect', playerId: attacker.id,
              promptText: `${b.card.name} — Hit: Push 1 or 2:`,
              options: [
                { key: 'push_1', label: 'Push 1' },
                { key: 'push_2', label: 'Push 2' },
              ],
              allowDecline: false,
            };
            const pAmt = ch === 'push_1' ? 1 : 2;
            engine.pushAway(defender, attacker, pAmt);
          }
          if (defender.life > 0 && b.card && b.card.boost && b.card.boost.hitChoice === 'draw_or_advantage') {
            const ch = yield {
              type: 'named_choice_effect', playerId: attacker.id,
              promptText: `${b.card.name} — Hit:`,
              options: [
                { key: 'draw', label: 'Draw 1' },
                { key: 'advantage', label: 'Gain Advantage' },
              ],
              allowDecline: false,
            };
            if (ch === 'advantage') engine.grantAdvantage(attacker, b.card.name);
            else engine.draw(attacker, 1);
          }
          if (defender.life > 0 && b.card.boost.optionalForceSpendForPowOnHit) {
            yield* spendForPow(b.card.boost.optionalForceSpendForPowOnHit, 'hit');
          }
          if (b.card.boost.onHit) {
            b.card.boost.onHit(ctx);
            if (defender.life <= 0 || engine.gameOver) {
              if (whoTag === first) secondHappens = false;
              if (!koWinnerId) koWinnerId = attacker.id;
              return;
            }
          }
          if (defender.life > 0 && b.card.boost.onHitZonePick) {
            yield* handleZonePick(attacker, b.card.boost.onHitZonePick, b.card.name);
          }
          if (defender.life > 0 && defender.poisoned && !engine.gameOver && b.card.boost.hitOptionalDetonatePoison) {
            const lossAmt = b.card.boost.hitOptionalDetonatePoison;
            const detChoice = yield {
              type: 'named_choice_effect',
              playerId: attacker.id,
              promptText: `${b.card.name} Boost — Remove Poisoned from ${defender.name} to deal ${lossAmt} life loss?`,
              options: [
                { key: 'detonate_poison', label: `Remove Poisoned (${lossAmt} life loss)` },
              ],
              allowDecline: true,
            };
            if (detChoice === 'detonate_poison') {
              engine.removePoison(defender, `${b.card.name} boost`);
              engine.loseLife(defender, lossAmt, `${b.card.name} boost`);
              if (defender.life <= 0 || engine.gameOver) {
                if (whoTag === first) secondHappens = false;
                if (!koWinnerId) koWinnerId = attacker.id;
                return ctx;
              }
            }
          }
        }
        if (attChar.usesWhirlwind && (oppOnWhirlwindAtHitStart || (attacker.whirlwindPos != null && defender.pos === attacker.whirlwindPos))) {
          ctx.powBonus += 1;
        }
        if (attacker.strikeState && attacker.strikeState.tailwindPowBonus) {
          ctx.powBonus += attacker.strikeState.tailwindPowBonus;
        }
        if (attacker.strikeState && attacker.strikeState.guyExceedPassThroughPow) {
          ctx.powBonus += attacker.strikeState.guyExceedPassThroughPow;
        }
        ctx.hitLanded = true;
        if (attCard && (attCard.type === 'special' || attCard.type === 'ultra') && attacker.strikeState) {
          attacker.strikeState.hitWithSpecialOrUltraThisStrike = true;
        }
        if (attacker.strikeState && attacker.strikeState.speedWinAdvantageOnHit) {
          engine.grantAdvantage(attacker);
          engine.logMsg(`${attacker.name} gains Advantage (Atemi Speed Parry)!`, 'buff', attacker.id);
        }
        const rawHitPowBonus = ctx.powBonus || 0;
        const doublePosPow = !!(attCard.hooks && attCard.hooks.doublePositivePowBonuses) ||
          attacker.boostsInPlay.some(b => b.card.boost && b.card.boost.doublePositivePowBonuses);
        const effHitPowBonus = (doublePosPow && rawHitPowBonus > 0) ? rawHitPowBonus * 2 : rawHitPowBonus;
        const effPow = attStats.pow + effHitPowBonus;
        const defMovedGuardBonus = (defCard && defCard.hooks && defCard.hooks.powAndGuardBonusIfOppMoved && attacker.strikeState.movedThisStrike)
          ? (defCard.hooks.powAndGuardBonusIfOppMoved.grd || 0) : 0;
        const baseDef = { arm: defStats.arm, grd: defStats.grd + defMovedGuardBonus };
        let bonusArm = 0;
        // Block's reactive Force-for-Armor: only relevant if defender's set card is Block
        // Block's reactive Force-for-Armor — also matches GG Block ('gg_block',
        // Axl's version of this same card, identical mechanic per cards.js).
        if (defender.life > 0 && (defCard.key === 'block' || defCard.key === 'gg_block')) {
          const spendHand = defender.hand.filter(c => engine.canSpendForForce(c));
          const spendGauge = defender.gauge.filter(c => engine.canSpendForForce(c));
          const pool = [...spendHand, ...spendGauge];
          const maxForce = pool.reduce((s, c) => s + engine.forceValueOfCard(c), 0);
          if (maxForce > 0) {
            const rawPow = effPow;
            const ans = yield {
              type: 'block_force', playerId: defender.id, maxForce,
              cardName: defCard.name, cardKey: defCard.key,
              attackerPow: rawPow, defenderArmBase: baseDef.arm, defenderGuard: baseDef.grd,
              ignoreArmor: !!attStats.ignoreArmor,
              hand: spendHand.map(c => ({ uid: c.uid, name: c.name, forceValue: engine.forceValueOfCard(c) })),
              gauge: spendGauge.map(c => ({ uid: c.uid, name: c.name, forceValue: engine.forceValueOfCard(c) })),
            };
            const handSpentKeys = [];
            const discardFromZone = (uid) => {
              const c = engine.discardFromHand(defender, uid);
              if (c) { handSpentKeys.push(c.key); return c; }
              const gi = defender.gauge.findIndex(x => x.uid === uid);
              if (gi !== -1) {
                const [gCard] = defender.gauge.splice(gi, 1);
                defender.discard.push(gCard);
                return gCard;
              }
              return null;
            };
            const spentCards = [];
            if (ans && typeof ans === 'object' && Array.isArray(ans.uids)) {
              for (const uid of ans.uids) {
                const c = discardFromZone(uid);
                if (c) spentCards.push(c);
              }
            } else {
              let need = Math.max(0, Math.min(maxForce, ans | 0));
              const order = [...pool].sort((a, b) =>
                (engine.forceValueOfCard(a) - engine.forceValueOfCard(b)) || ((a.pow || 0) - (b.pow || 0)));
              for (const c of order) {
                const val = engine.forceValueOfCard(c);
                if (val > need) continue;
                const got = discardFromZone(c.uid);
                if (got) { spentCards.push(got); need -= val; }
                if (need <= 0) break;
              }
              if (need > 0) {
                for (const c of order) {
                  if (spentCards.some(sc => sc.uid === c.uid)) continue;
                  const got = discardFromZone(c.uid);
                  if (got) { spentCards.push(got); need -= engine.forceValueOfCard(c); }
                  if (need <= 0) break;
                }
              }
            }
            if (spentCards.length > 0) {
              const forceValue = spentCards.reduce((s, c) => s + engine.forceValueOfCard(c), 0);
              bonusArm = 2 * Math.min(forceValue, maxForce);
              engine.logMsg(`${defender.name} spends ${forceValue} Force from Block for +${bonusArm} Armor (discards ${spentCards.map(c => c.name).join(', ')}).`, 'armor', defender.id, { amount: bonusArm });
              if (handSpentKeys.length > 0 && typeof engine.recordObservation === 'function') {
                engine.recordObservation(defender, {
                  type: 'force_discard',
                  discardedKey: handSpentKeys[0],
                  purpose: 'block_armor',
                  forceNeeded: Math.max(1, forceValue),
                  targetDist: rng,
                });
              }
            }
          }
        }
        if (defCard && defCard.hooks && defCard.hooks.reactiveArmPerGauge) {
          const gCount = engine.gaugeCount(defender);
          const bonus = gCount * defCard.hooks.reactiveArmPerGauge;
          bonusArm += bonus;
          engine.logMsg(`${defender.name} gains +${bonus} Armor (+${defCard.hooks.reactiveArmPerGauge} per Gauge) from ${defCard.name}.`, 'armor', defender.id, { amount: bonus });
        }
        const effArm = (attStats.ignoreArmor) ? 0 : (baseDef.arm + bonusArm);
        const effGrd = (ctx.ignoreGuardThisHit || attStats.ignoreGuard) ? 0 : baseDef.grd;
        const dealt = Math.max(0, effPow - effArm);
        const floor = (defender.strikeState && defender.strikeState.lifeFloor != null) ? defender.strikeState.lifeFloor : 0;
        const newLife = Math.max(floor, defender.life - dealt);
        const actualDealt = defender.life - newLife;
        defender.life = newLife;
        if (actualDealt > 0 && attacker.strikeState) {
          attacker.strikeState.dealtDamageThisStrike = (attacker.strikeState.dealtDamageThisStrike || 0) + actualDealt;
          if (defender.poisoned) {
            attacker.strikeState.dealtDamageToPoisonedThisStrike = true;
          }
        }
        if (defender.strikeState) {
          defender.strikeState.damageTakenThisStrike = (defender.strikeState.damageTakenThisStrike || 0) + actualDealt;
        }
        // "If you were hit" (Noel's Astral, four of Hakumen's cards): readable during
        // the SECOND activation of a Strike, since the slower card resolves after this
        // damage has already been applied. Swept with the other per-Strike flags.
        defender.strikeState.wasHit = true;
        if (engine.usesPoison(defender) && !defender.exceeded && attacker.poisoned) {
          engine.removePoison(attacker, `Hit ${defender.name}`);
        }
        const defCritPaidForTel = !!gp[defender.id];
        const defStunImmuneForTel = !!(defCard && defCard.critical && defCard.critical.stunImmune && defCritPaidForTel) ||
          !!(defCard && defCard.hooks && defCard.hooks.stunImmune) ||
          !!(defender.strikeState && defender.strikeState.setOptionStunImmune) ||
          defender.boostsInPlay.some(b => b.card.boost && b.card.boost.stunImmune);
        const isStunnedOnHit = actualDealt > effGrd && !defStunImmuneForTel;
        const fatalityWinTriggered = !!(attCard.hooks && !engine.gameOver && (attCard.hooks.winOnHit || (attCard.hooks.winIfDealsDamage && actualDealt > 0)));
        engine.logMsg(`${attacker.name}'s ${attCard.name} HITS for ${actualDealt} damage (POW ${effPow} \u2212 ARM ${effArm}). ${defender.name}: ${defender.life}/${defender.maxLife} life.`, 'hit', defender.id, {
          amount: actualDealt,
          attackerId: attacker.id,
          defenderId: defender.id,
          cardName: attCard.name,
          cardType: attCard.type || 'normal',
          isEX: !!attCard.isEX,
          criticalPaid: !!attCriticalPaid,
          effPow,
          effArm,
          effGrd,
          guardBroken: actualDealt > effGrd,
          stunned: isStunnedOnHit,
          confirmedLethal: defender.life <= 0 || fatalityWinTriggered,
        });
        ctx._effGrd = effGrd; ctx._dealt = actualDealt;
        recordStrikeEvent({
          type: 'damage',
          attackerId: attacker.id, defenderId: defender.id, cardName: attCard.name,
          effPow, effArm, effGrd, dealt: actualDealt, defenderLifeAfter: defender.life,
        });
        pushTimeline({
          phase: 'hit',
          actor: attacker.id,
          defenderId: defender.id,
          damageDealt: actualDealt,
          effectivePower: effPow,
          effectiveArmor: effArm,
          effectiveGuard: effGrd,
          guardBroken: actualDealt > effGrd,
          stunned: isStunnedOnHit,
          confirmedLethal: defender.life <= 0 || fatalityWinTriggered,
          cardName: attCard.name,
          cardType: attCard.type || 'normal',
          isEX: !!attCard.isEX,
          criticalPaid: !!attCriticalPaid,
        });
        if (fatalityWinTriggered) {
          engine.gameOver = true;
          engine.winner = attacker.id;
          engine.winReason = 'fatality';
          engine.winCardName = attCard.name;
          koWinnerId = attacker.id;
          if (whoTag === first) secondHappens = false;
          engine.logMsg(`FATALITY! ${attacker.name} finishes ${defender.name} with ${attCard.name}!`, 'ko', attacker.id, { fatality: true, cardName: attCard.name });
          engine.emitMatchEvent({
            kind: 'fatality_win',
            playerId: attacker.id,
            payload: { winnerId: attacker.id, loserId: defender.id, cardKey: attCard.key, cardName: attCard.name, dealt },
            text: `FATALITY! ${attacker.name} wins with ${attCard.name}!`,
            isFx: true,
          });
          if (!engine.silent && typeof EventBus !== 'undefined') {
            EventBus.emit('OnFatalityWin', { winnerId: attacker.id, loserId: defender.id, cardKey: attCard.key, cardName: attCard.name, dealt });
          }
          return ctx;
        }
        if (defender.life > 0 && !engine.gameOver) {
          engine.checkFatalityUnlock();
        }
        // Range-1 defensive retaliation hooks (Blanka's Lightning Beast, Electric Thunder, Static Charge).
        if (rng === 1 && defender.life > 0 && !engine.gameOver) {
          const defChar = CHARACTERS[defender.characterKey];
          if (defChar && defChar.onWasHitAtRange1) {
            defChar.onWasHitAtRange1(engine, attacker, defender);
          }
          if (attacker.life > 0 && defCard && defCard.hooks && defCard.hooks.onWasHitAtRange1) {
            defCard.hooks.onWasHitAtRange1(ctx);
          }
          for (const b of defender.boostsInPlay) {
            if (attacker.life > 0 && b.card && b.card.boost && b.card.boost.onWasHitAtRange1) {
              b.card.boost.onWasHitAtRange1(ctx);
            }
          }
          if (attacker.life <= 0) {
            if (!koWinnerId) koWinnerId = defender.id;
            if (whoTag === first) secondHappens = false;
            return;
          }
        }
      } else {
        if (rangeImmune) {
          engine.logMsg(`${attacker.name}'s ${attCard.name} misses \u2014 ${defender.name} is immune to attacks at range ${rng} this Strike.`, 'miss', defender.id, { attackerId: attacker.id });
        } else {
          engine.logMsg(`${attacker.name}'s ${attCard.name} misses (range ${rng}, needs ${minR != null ? minR + '-' + maxR : 'N/A'}).`, 'miss', defender.id, { attackerId: attacker.id });
        }
        // Sub-Zero's Ice Klone Boost: "If the opponent's attack misses, Gain Advantage."
        if (!attCard.alwaysMiss && defender.life > 0 && !engine.gameOver) {
          for (const b of defender.boostsInPlay) {
            if (b.card && b.card.boost && b.card.boost.advantageIfOpponentMisses) {
              engine.grantAdvantage(defender, `${b.card.name} boost`);
            }
          }
          if (defCard && defCard.hooks && defCard.hooks.onOpponentMiss) {
            defCard.hooks.onOpponentMiss(engine, defender, attacker);
            if (attacker.life <= 0) {
              if (!koWinnerId) koWinnerId = defender.id;
              if (whoTag === first) secondHappens = false;
              return;
            }
          }
        }
      }
      // Check KO & Stun immediately after damage (for BOTH first and second activations;
      // a slower responder breaking the faster player's Guard still Stuns them per FAQ L983-984).
      if (defender.life <= 0) {
        if (whoTag === first) secondHappens = false;
        koWinnerId = attacker.id;
      } else if (ctx.hitLanded) {
        const dmg = ctx._dealt;
        const grd = ctx._effGrd;
        const defCritPaid = !!gp[defender.id];
        const stunImmune = !!(defCard && defCard.critical && defCard.critical.stunImmune && defCritPaid) ||
          !!(defCard && defCard.hooks && defCard.hooks.stunImmune) ||
          !!(defender.strikeState && defender.strikeState.setOptionStunImmune) ||
          defender.boostsInPlay.some(b => b.card.boost && b.card.boost.stunImmune);
        if (dmg > grd && !stunImmune) {
          stunnedPlayerId = defender.id;
          if (CHARACTERS[defender.characterKey] && CHARACTERS[defender.characterKey].greenHealthBank && (defender.greenHealth || 0) > 0) {
            defender.greenHealth = 0;
            engine.logMsg(`${defender.name} loses all banked Green Health (Stunned)!`, 'stun', defender.id);
          }
          if (engine.usesPoison(defender) && defender.exceeded && attacker.poisoned) {
            engine.removePoison(attacker, `Stunned Exceeded ${defender.name}`);
          }
          pushTimeline({
            phase: 'stunned',
            actor: defender.id,
            stunned: true,
            guardBroken: true,
            damageDealt: dmg,
            effectiveGuard: grd,
          });
          if (whoTag === first) {
            secondHappens = false;
            if (engine.isFatalityCard(defCard)) {
              engine.logMsg(`${defender.name} is STUNNED (took ${dmg} > Guard ${grd}) \u2014 their ${defCard.name} (Fatality) is removed from the game.`, 'stun', defender.id);
              engine.removeFatalityFromGame(defender, defCard._baseCard || defCard, 'Stunned');
            } else {
              engine.logMsg(`${defender.name} is STUNNED (took ${dmg} > Guard ${grd}) \u2014 their ${defCard.name} is discarded.`, 'stun', defender.id);
              if (defCard.neverLeavesPlay) { if (defCard.key === 'hc_deus_ex_machina') defender._deusSummoned = false; }
              else defender.discard.push(defCard._baseCard || defCard);
            }
          } else {
            engine.logMsg(`${defender.name} is STUNNED (took ${dmg} > Guard ${grd})!`, 'stun', defender.id);
          }
        } else if (dmg > grd && stunImmune) {
          engine.logMsg(`${defender.name} would be Stunned (took ${dmg} > Guard ${grd}) but is immune this Strike.`, 'immune', defender.id);
        }
        recordStrikeEvent({
          type: 'stun',
          playerId: defender.id,
          cardName: defCard ? defCard.name : '—',
          dmg, grd, immune: !!(dmg > grd && stunImmune),
        });
      }
      if (ctx.hitLanded && defender.life > 0 && attacker.life > 0 && !engine.gameOver &&
          attCard.hooks && attCard.hooks.hitOptionalKunaiSpend && (attacker.kunai || 0) > 0) {
        const spec = attCard.hooks.hitOptionalKunaiSpend;
        const max = Math.min(spec.max || 6, attacker.kunai || 0);
        if (max > 0) {
          const ans = yield {
            type: 'optional_kunai_spend', timing: 'hit', playerId: attacker.id, max,
            grantsAdvantage: !!spec.grantsAdvantage, lifeLossPer: spec.lifeLossPer || 0,
            cardName: attCard.name, cardKey: attCard.key,
            defenderLife: defender.life,
          };
          const want = Math.max(0, Math.min(max, (ans && typeof ans === 'object' ? ans.amount : ans) | 0));
          if (want > 0) {
            const spent = engine.spendKunai(attacker, want, attCard.name);
            if (spent > 0) {
              if (spec.grantsAdvantage) engine.grantAdvantage(attacker, attCard.name);
              if (spec.lifeLossPer) {
                engine.loseLife(defender, spent * spec.lifeLossPer, attCard.name);
                if (defender.life <= 0) {
                  if (whoTag === first) secondHappens = false;
                  koWinnerId = attacker.id;
                }
              }
            }
          }
        }
      }
      if (attCard.hooks && attCard.hooks.interactiveAfter === 'hadoken_recycle') {
        if (ctx.hitLanded && defender.life > 0) {
          const wantsRecycle = yield {
            type: 'hadoken_recycle', playerId: attacker.id,
            cardName: attCard.name, cardKey: attCard.key, discardCount: attacker.discard.length,
          };
          if (wantsRecycle) {
            const baseCard = attCard._baseCard || attCard;
            attacker.deck.push(baseCard);
            if (!Array.isArray(attacker.knownDeckTop)) attacker.knownDeckTop = [];
            attacker.knownDeckTop.push(baseCard.key);
            if (!Array.isArray(attacker.publicKnownDeckTop)) attacker.publicKnownDeckTop = [];
            attacker.publicKnownDeckTop.push(baseCard.key);
            engine.recycleHadoken(attacker);
            ctx.attackGoesToGauge = false; // returned to deck instead of gauge
          }
        }
      } else if (attCard.hooks && attCard.hooks.after) {
        ctx.opponentStunned = stunnedPlayerId === defender.id;
        attCard.hooks.after(ctx);
      }
      const attSelForFuha = whoTag === 'A' ? attackerSel : defenderSel;
      if (isFuhaActive(attacker, attCard, attSelForFuha) && attCard.fuha.after) {
        attCard.fuha.after(ctx);
      }
      const afterMoveSpecs = [];
      if (attCard.hooks && attCard.hooks.afterSelfMove) {
        afterMoveSpecs.push({ spec: attCard.hooks.afterSelfMove, cardName: attCard.name, cardKey: attCard.key });
      }
      if (attCriticalPaid && attCard.critical && attCard.critical.afterSelfMove) {
        afterMoveSpecs.push({ spec: attCard.critical.afterSelfMove, cardName: attCard.name, cardKey: attCard.key });
      }
      for (const b of attacker.boostsInPlay) {
        if (b.card && b.card.boost && b.card.boost.afterSelfMove) {
          afterMoveSpecs.push({ spec: b.card.boost.afterSelfMove, cardName: b.card.name, cardKey: b.card.key });
        }
      }
      for (const item of afterMoveSpecs) {
        if (attacker.life <= 0 || defender.life <= 0 || engine.gameOver) break;
        const spec = item.spec;
        if (spec.mode === 'close_or_retreat') {
          const amt = spec.amount || 1;
          const choice = yield {
            type: 'named_choice_effect',
            playerId: attacker.id,
            promptText: `${item.cardName} — After:`,
            options: [
              { key: 'close', label: `Close ${amt}` },
              { key: 'retreat', label: `Retreat ${amt}` },
            ],
            allowDecline: !!spec.allowDecline,
          };
          if (choice === 'close') engine.closeSelf(attacker, defender, amt);
          else if (choice === 'retreat') engine.retreatSelf(attacker, defender, amt);
        } else if (spec.mode === 'optional_advance') {
          const amt = spec.amount || 1;
          const choice = yield {
            type: 'named_choice_effect',
            playerId: attacker.id,
            promptText: `${item.cardName} — After: You may Advance ${amt}:`,
            options: [{ key: 'advance', label: `Advance ${amt}` }],
            allowDecline: true,
          };
          if (choice === 'advance') engine.advanceSelf(attacker, defender, amt, true);
        } else if (spec.mode === 'advance_up_to') {
          const { spaces, stepBySpace } = engine.getAdvanceSpaces(attacker, defender, spec.min || 0, spec.max || 2);
          const defaultSpace = engine.chooseDefaultTeleportSpace(attacker, defender, spaces, null);
          const answer = yield {
            type: 'self_move', timing: 'after', mode: 'advance',
            playerId: attacker.id, cardName: item.cardName, cardKey: item.cardKey,
            spaces, stepBySpace, selfPos: attacker.pos, opponentPos: defender.pos, defaultSpace,
          };
          const targetPos = (Number.isInteger(answer) && spaces.includes(answer)) ? answer : defaultSpace;
          const steps = stepBySpace[targetPos] != null ? stepBySpace[targetPos] : 0;
          if (steps > 0) engine.advanceSelf(attacker, defender, steps, true);
        } else if (spec.mode === 'retreat_up_to') {
          const { spaces, stepBySpace } = engine.getRetreatSpaces(attacker, defender, spec.min || 0, spec.max || 2);
          const defaultSpace = engine.chooseDefaultTeleportSpace(attacker, defender, spaces, null);
          const answer = yield {
            type: 'self_move', timing: 'after', mode: 'retreat',
            playerId: attacker.id, cardName: item.cardName, cardKey: item.cardKey,
            spaces, stepBySpace, selfPos: attacker.pos, opponentPos: defender.pos, defaultSpace,
          };
          const targetPos = (Number.isInteger(answer) && spaces.includes(answer)) ? answer : defaultSpace;
          const steps = stepBySpace[targetPos] != null ? stepBySpace[targetPos] : 0;
          if (steps > 0) engine.retreatSelf(attacker, defender, steps);
        } else if (spec.mode === 'close_up_to') {
          const maxClose = Math.min(spec.max || 2, Math.max(0, engine.range(attacker, defender) - 1));
          const minClose = Math.min(spec.min || 0, maxClose);
          const closeDir = attacker.pos < defender.pos ? 1 : -1;
          const spaces = [];
          const stepBySpace = {};
          for (let st = minClose; st <= maxClose; st++) {
            const p = attacker.pos + closeDir * st;
            if (p >= 0 && p < BOARD_SIZE && p !== defender.pos && !spaces.includes(p)) {
              spaces.push(p);
              stepBySpace[p] = st;
            }
          }
          if (spaces.length > 0) {
            const defaultSpace = engine.chooseDefaultTeleportSpace(attacker, defender, spaces, null);
            const answer = yield {
              type: 'self_move', timing: 'after', mode: 'close',
              playerId: attacker.id, cardName: item.cardName, cardKey: item.cardKey,
              spaces, stepBySpace, selfPos: attacker.pos, opponentPos: defender.pos, defaultSpace,
            };
            const targetPos = (Number.isInteger(answer) && spaces.includes(answer)) ? answer : defaultSpace;
            const steps = stepBySpace[targetPos] != null ? stepBySpace[targetPos] : 0;
            if (steps > 0) engine.closeSelf(attacker, defender, steps);
          }
        } else if (spec.amount && !spec.max) {
          const amt = spec.amount;
          const choice = yield {
            type: 'named_choice_effect',
            playerId: attacker.id,
            promptText: `${item.cardName} — After:`,
            options: [
              { key: 'advance', label: `Advance ${amt}` },
              { key: 'retreat', label: `Retreat ${amt}` },
            ],
            allowDecline: !!spec.allowDecline,
          };
          if (choice === 'advance') engine.advanceSelf(attacker, defender, amt, true);
          else if (choice === 'retreat') engine.retreatSelf(attacker, defender, amt);
        } else {
          const { spaces, moveBySpace } = engine.getSelfMoveSpaces(attacker, defender, spec.min || 0, spec.max || 2);
          const defaultSpace = engine.chooseDefaultTeleportSpace(attacker, defender, spaces, null);
          const answer = yield {
            type: 'self_move', timing: 'after', mode: 'move',
            playerId: attacker.id, cardName: item.cardName, cardKey: item.cardKey,
            spaces, moveBySpace, selfPos: attacker.pos, opponentPos: defender.pos, defaultSpace,
          };
          const targetPos = (Number.isInteger(answer) && spaces.includes(answer)) ? answer : defaultSpace;
          const mv = moveBySpace[targetPos];
          if (mv && mv.steps > 0) {
            if (mv.dir === 'advance') engine.advanceSelf(attacker, defender, mv.steps, true);
            else if (mv.dir === 'retreat') engine.retreatSelf(attacker, defender, mv.steps);
            engine.logMsg(`${attacker.name} moves to space ${attacker.pos + 1} (${item.cardName}).`, 'move', attacker.id);
          }
        }
      }
      if (attCard.hooks && attCard.hooks.afterStunPushPull && stunnedPlayerId === defender.id && attacker.life > 0 && defender.life > 0 && !engine.gameOver) {
        const ppSpec = attCard.hooks.afterStunPushPull;
        const mv = yield {
          type: 'grasp_move', timing: 'after',
          playerId: attacker.id,
          min: ppSpec.min != null ? ppSpec.min : 0,
          max: ppSpec.max != null ? ppSpec.max : 2,
          cardName: attCard.name, cardKey: attCard.key,
        };
        const amt = Math.max(ppSpec.min || 0, Math.min(ppSpec.max || 2, (mv && mv.amount != null) ? mv.amount : 0));
        if (amt > 0) {
          if (mv && mv.direction === 'advance') engine.pushToward(defender, attacker, amt);
          else engine.pushAway(defender, attacker, amt);
        }
      }
      if ((attCard.hooks && attCard.hooks.afterLoseAllArmor) ||
          attacker.boostsInPlay.some(b => b.card.boost && b.card.boost.afterLoseAllArmor)) {
        attStats.arm = 0;
      }
      if (attCriticalPaid && attCard.critical && attCard.critical.after) attCard.critical.after(ctx);
      if (attCard.hooks && attCard.hooks.afterOptionalForceSpend) {
        yield* spendForPow(attCard.hooks.afterOptionalForceSpend, 'after');
      }
      if (ctx && ctx.hitLanded && !koWinnerId && !engine.gameOver && attacker.life > 0 && defender.life > 0 &&
          attCard.hooks && attCard.hooks.onHitOptionalReturnToDeckTopAndHandToGauge) {
        const retPick = yield {
          type: 'named_choice_effect',
          playerId: attacker.id,
          promptText: `${attCard.name} — After: Return to top of deck & add a card from hand to Gauge?`,
          options: [{ key: 'return_and_gauge', label: 'Return to deck top & add hand card to Gauge' }],
          allowDecline: true,
        };
        if (retPick === 'return_and_gauge') {
          ctx._returnAttackToDeckTop = true;
          if (attacker.hand.length > 0) {
            yield* handleZonePick(attacker, { zone: 'hand', targetZone: 'gauge' }, attCard.name, ctx);
          }
        }
      }
      if (attCard.hooks && attCard.hooks.afterZonePick) {
        yield* handleZonePick(attacker, attCard.hooks.afterZonePick, attCard.name, ctx);
      }
      // Shared After boosts (Faust Thrust / Mix Mix Mix): active player resolves the After
      // effect and discards THIS boost from play so the other player loses the effect.
      for (const holder of [attacker, defender]) {
        if (engine.gameOver || attacker.life <= 0 || defender.life <= 0) break;
        const toRemove = [];
        for (const b of holder.boostsInPlay) {
          if (!b.card || !b.card.boost) continue;
          if (b.card.boost.sharedAfterDamageAndDiscard) {
            const dmgAmt = b.card.boost.sharedAfterDamageAndDiscard;
            engine.takeDamageNonLethal(attacker, dmgAmt);
            toRemove.push(b);
            engine.logMsg(`${attacker.name} takes ${dmgAmt} non-lethal damage and discards ${b.card.name} (other player loses the effect).`, 'discard', attacker.id);
          } else if (b.card.boost.sharedAfterDiscard) {
            toRemove.push(b);
            engine.logMsg(`${attacker.name} discards ${b.card.name} (other player loses the effect).`, 'discard', attacker.id);
          }
        }
        if (toRemove.length > 0) {
          holder.boostsInPlay = holder.boostsInPlay.filter(b => !toRemove.includes(b));
          for (const rem of toRemove) {
            const bOwner = (rem.ownerId && engine.P(rem.ownerId)) || holder;
            bOwner.discard.push(rem.card);
          }
        }
      }
      if (attacker.life > 0 && defender.life > 0 && !koWinnerId) {
        if (attBaseKey === 'rashid_arabian_cyclone') {
          const choice = yield {
            type: 'named_choice_effect',
            playerId: attacker.id,
            promptText: 'Arabian Cyclone — After:',
            options: [
              { key: 'advance', label: 'Advance 2' },
              { key: 'retreat', label: 'Retreat 2' },
            ],
            allowDecline: true,
          };
          if (choice === 'advance') engine.advanceSelf(attacker, defender, 2, true);
          else if (choice === 'retreat') engine.retreatSelf(attacker, defender, 2);
        } else if (attBaseKey === 'rashid_whirlwind_shot' && attCriticalPaid) {
          const { spaces, stepBySpace } = engine.getAdvanceSpaces(attacker, defender, 0, 2);
          const binarySpaces = spaces.filter((sp) => stepBySpace[sp] === 0 || stepBySpace[sp] === 2);
          const useSpaces = binarySpaces.length > 0 ? binarySpaces : spaces;
          const defaultSpace = engine.chooseDefaultTeleportSpace(attacker, defender, useSpaces, null);
          const answer = yield {
            type: 'self_move', timing: 'after', mode: 'advance',
            playerId: attacker.id, cardName: `${attCard.name} (Critical)`, cardKey: attCard.key,
            spaces: useSpaces, stepBySpace, selfPos: attacker.pos, opponentPos: defender.pos, defaultSpace,
          };
          const targetPos = (Number.isInteger(answer) && useSpaces.includes(answer)) ? answer : defaultSpace;
          const steps = stepBySpace[targetPos] != null ? stepBySpace[targetPos] : 0;
          if (steps > 0) engine.advanceSelf(attacker, defender, steps, true);
        } else if (attBaseKey === 'rashid_arabian_skyhigh' && attCriticalPaid) {
          const wantsRetreat = yield {
            type: 'optional_retreat', playerId: attacker.id, cardName: `${attCard.name} (Critical)`,
            amount: 2,
          };
          if (wantsRetreat) engine.retreatSelf(attacker, defender, 2);
        } else if (attBaseKey === 'rashid_ysaar') {
          if (attacker.whirlwindPos != null && attacker.whirlwindPos !== defender.pos) {
            const wwChoice = yield {
              type: 'named_choice_effect',
              playerId: attacker.id,
              promptText: 'Ysaar — Move Whirlwind toward opponent:',
              options: [
                { key: 'move_1', label: 'Move Whirlwind 1' },
                { key: 'move_2', label: 'Move Whirlwind 2' },
              ],
              allowDecline: true,
            };
            if (wwChoice === 'move_1') engine.moveWhirlwindToward(attacker, defender, 1, 'Ysaar');
            else if (wwChoice === 'move_2') engine.moveWhirlwindToward(attacker, defender, 2, 'Ysaar');
          }
          const { spaces, stepBySpace } = engine.getAdvanceSpaces(attacker, defender, 0, 2);
          const defaultSpace = engine.chooseDefaultTeleportSpace(attacker, defender, spaces, null);
          const answer = yield {
            type: 'self_move', timing: 'after', mode: 'advance',
            playerId: attacker.id, cardName: attCard.name, cardKey: attCard.key,
            spaces, stepBySpace, selfPos: attacker.pos, opponentPos: defender.pos, defaultSpace,
          };
          const targetPos = (Number.isInteger(answer) && spaces.includes(answer)) ? answer : defaultSpace;
          const steps = stepBySpace[targetPos] != null ? stepBySpace[targetPos] : 0;
          if (steps > 0) engine.advanceSelf(attacker, defender, steps, true);
        }
        if (attacker.strikeState && attacker.strikeState.movedPastOpponent) {
          for (const b of attacker.boostsInPlay) {
            if (b.card.boost && b.card.boost.drawOnPassThrough) {
              engine.draw(attacker, b.card.boost.drawOnPassThrough);
              engine.logMsg(`${attacker.name} draws ${b.card.boost.drawOnPassThrough} (${b.card.name})!`, 'draw', attacker.id);
            }
          }
        }
        // F.A.N.G Continuous Boost After triggers (Slow Seep, Shadaloo Science, Low Profile).
        for (const b of attacker.boostsInPlay) {
          if (!b.card || !b.card.boost || attacker.life <= 0 || defender.life <= 0 || engine.gameOver) break;
          if (b.card.boost.afterLifeLossIfOppPoisoned && defender.poisoned) {
            engine.loseLife(defender, b.card.boost.afterLifeLossIfOppPoisoned, `${b.card.name} boost`);
            if (defender.life <= 0) {
              if (whoTag === first) secondHappens = false;
              if (!koWinnerId) koWinnerId = attacker.id;
              break;
            }
          }
          if (b.card.boost.afterPlacePoisonCloudOnSelf) {
            engine.placePoisonCloud(attacker, attacker.pos, `${b.card.name} boost`);
          }
          if (b.card.boost.afterRetreat) {
            engine.retreatSelf(attacker, defender, b.card.boost.afterRetreat);
            engine.logMsg(`${attacker.name} retreats ${engine.spaceWord(b.card.boost.afterRetreat)} (${b.card.name} boost).`, 'move', attacker.id);
          }
          if (b.card.boost.afterAdvantage) {
            engine.grantAdvantage(attacker, b.card.name);
          }
          if (b.card.boost.afterMove) {
            const specMv = b.card.boost.afterMove;
            if (typeof specMv === 'object' && specMv !== null) {
              const { spaces, moveBySpace } = engine.getSelfMoveSpaces(attacker, defender, specMv.min || 0, specMv.max || 2);
              const defaultSpace = engine.chooseDefaultTeleportSpace(attacker, defender, spaces, null);
              const answer = yield {
                type: 'self_move', timing: 'after', mode: 'move',
                playerId: attacker.id, cardName: `${b.card.name} Boost`, cardKey: b.card.key,
                spaces, moveBySpace, selfPos: attacker.pos, opponentPos: defender.pos, defaultSpace,
              };
              const targetPos = (Number.isInteger(answer) && spaces.includes(answer)) ? answer : defaultSpace;
              const mv = moveBySpace[targetPos];
              if (mv && mv.steps > 0) {
                if (mv.dir === 'advance') engine.advanceSelf(attacker, defender, mv.steps, true);
                else if (mv.dir === 'retreat') engine.retreatSelf(attacker, defender, mv.steps);
                engine.logMsg(`${attacker.name} moves to space ${attacker.pos + 1} (${b.card.name} boost).`, 'move', attacker.id);
              }
            } else {
              const amt = specMv;
              const mvChoice = yield {
                type: 'named_choice_effect',
                playerId: attacker.id,
                promptText: `${b.card.name} Boost — After: Move ${amt}:`,
                options: [
                  { key: 'advance', label: `Advance ${amt}` },
                  { key: 'retreat', label: `Retreat ${amt}` },
                ],
                allowDecline: false,
              };
              if (mvChoice === 'retreat') {
                engine.retreatSelf(attacker, defender, amt);
                engine.logMsg(`${attacker.name} retreats ${engine.spaceWord(amt)} (${b.card.name} boost).`, 'move', attacker.id);
              } else {
                engine.advanceSelf(attacker, defender, amt, true);
                engine.logMsg(`${attacker.name} advances ${engine.spaceWord(amt)} (${b.card.name} boost).`, 'move', attacker.id);
              }
            }
          }
        }
      }
      // Character-level After clause (Jin's Exceed "After: Draw 1"), and the
      // After granted by a paid set-time option (Jin's Innate buys "After: Draw 2").
      // Both are ungated by card type, matching their printed text.
      if (attChar.attackAfterHook && !koWinnerId && A.life > 0 && D.life > 0) {
        const ah = attChar.attackAfterHook(ctx);
        if (ah && typeof ah[Symbol.iterator] === 'function') yield* ah;
      }
      // Zato-1's Innate/Exceed: "Your Normals have 'After: You may place Eddie in a
      // space within this attack's Range [in any space, while Exceeded].'" The
      // Normals-gated, generator sibling of attackAfterHook above — a generator
      // because choosing the space is a real decision, exactly like normalsHitHook's
      // Push/Pull choice.
      if (attCard.type === 'normal' && attChar.normalsAfterHook && !koWinnerId && A.life > 0 && D.life > 0) yield* attChar.normalsAfterHook(ctx);
      if (attacker.strikeState.setOptionAfter) { attacker.strikeState.setOptionAfter(engine, attacker, defender, ctx); }
      // One Vision's "After: Play this as its Boost and sustain it." — self-
      // applies its OWN boost effect immediately and for free (this is the
      // card's own printed effect, not a paid Boost action — no Force cost, no
      // separate player decision to play it), then keeps it in boostsInPlay
      // indefinitely (`sustainedForever` — see cleanupBoosts, which skips
      // discarding/gauging any entry with that flag during the normal
      // end-of-strike sweep) until spent via the action its boost text grants
      // (see grantsBurstAction, handled in ui.js/render.js). Mirrors playBoost's
      // own continuous-boost branch closely on purpose — same ctx shape, same
      // nowDraw/nowClose support if a future card like this needs them — but
      // duplicated rather than calling playBoost() itself, since this card was
      // never "in hand" to remove/pay Force for; it's already mid-resolution as
      // the current Strike's attack card.
      if (attCard.hooks && attCard.hooks.selfBoostAndSustainAfterHit &&
          (ctx.hitLanded || !/If you hit/i.test(attCard.text || ''))) {
        const boostCtx = { engine, player: attacker, opponent: defender, gaugeInsteadOfDiscard: false };
        if (attCard.boost.nowDraw) engine.draw(attacker, attCard.boost.nowDraw);
        if (attCard.boost.nowClose) engine.closeSelf(attacker, defender, attCard.boost.nowClose);
        if (attCard.boost.resolve) attCard.boost.resolve(boostCtx);
        const sustainFlag = (attCard.boost && attCard.boost.grantsBurstAction) ? { sustainedForever: true } : { _sustainOnce: true };
        attacker.boostsInPlay.push({ card: attCard._baseCard || attCard, ownerId: attacker.id, ...sustainFlag });
        engine.logMsg(`${attacker.name}'s ${attCard.name} is played as its own Boost and sustained.`, 'boost', attacker.id);
        ctx.attackGoesToGauge = false; // stays in boostsInPlay, not gauge/discard
      }
      pushTimeline({ phase: 'after', actor: attacker.id, hitLanded: !!ctx.hitLanded });
      return ctx;
    }

    let secondHappens = true;
    let stunnedPlayerId = null;
    let koWinnerId = null;
    const firstCtx = yield* activateStep(first);
    const firstCard = first === 'A' ? aCard : dCard;
    if (firstCard && firstCard.hooks && firstCard.hooks.afterStunCheck) {
      firstCard.hooks.afterStunCheck(firstCtx, stunnedPlayerId === (first === 'A' ? D.id : A.id));
    }
    let secondCtx = null;
    if (secondHappens) {
      secondCtx = yield* activateStep(second);
      const secondAttacker = second === 'A' ? A : D;
      const secondDefender = second === 'A' ? D : A;
      const secondCard = second === 'A' ? aCard : dCard;
      if (secondCard && secondCard.hooks && secondCard.hooks.afterStunCheck) {
        secondCard.hooks.afterStunCheck(secondCtx, stunnedPlayerId === secondDefender.id);
      }
      if (secondDefender.life <= 0) koWinnerId = secondAttacker.id;
    }

    function* cleanupOne(whoTag, ctx, card) {
      if (!card) return;
      const player = whoTag === 'A' ? A : D;
      const opponent = whoTag === 'A' ? D : A;
      // Where a used card ends up IS the game's central economy rule (hit -> Gauge,
      // miss -> discard), so every disposal branch below reports itself rather than
      // only the two common ones — a card vanishing to `sealed`/`inplay` with no
      // explanation is exactly the kind of thing that makes the loop look arbitrary.
      const recordDest = (dest) => recordStrikeEvent({
        type: 'cleanup', playerId: player.id, cardName: card.name, dest,
      });
      const baseCard = card._baseCard || card;
      // Mortal Kombat Fatality Cleanup: whenever a Fatality leaves the Strike zone
      // for ANY reason (hit, miss, stunned, KO), remove it from the game.
      if (engine.isFatalityCard(card)) {
        engine.removeFatalityFromGame(player, baseCard, ctx && ctx.hitLanded ? 'Cleanup' : 'Cleanup (missed)');
        recordDest('removed');
        return;
      }
      // Happy Chaos's "After: Seal this" cards go to his sealed area instead of the
      // discard/Gauge — the whole point of his deck is that they come back in bulk later.
      if (card.sealAfterUse) {
        player.sealedCards.push(baseCard);
        engine.logMsg(`${player.name}'s ${card.name} is sealed.`, 'seal', player.id);
        recordDest('sealed');
        return;
      }
      // Deus Ex Machina "never leaves play and cannot be added to your Gauge" — it is
      // not a deck card at all, so it simply ceases to exist after the Strike it was set in.
      if (card.neverLeavesPlay) { if (card.key === 'hc_deus_ex_machina') player._deusSummoned = false; recordDest('inplay'); return; }
      if (player.strikeState && player.strikeState.returnAttackToHandOnCleanup) {
        player.hand.push(baseCard);
        engine.logMsg(`${player.name}'s ${card.name} returns to hand.`, 'hand', player.id);
        recordDest('hand');
        return;
      }
      if ((card.hooks && card.hooks.onEndOfStrikeReturnAttackToDeckTop) ||
          player.boostsInPlay.some(b => b.card && b.card.boost && b.card.boost.onEndOfStrikeReturnAttackToDeckTop)) {
        player.deck.push(baseCard);
        if (!Array.isArray(player.knownDeckTop)) player.knownDeckTop = [];
        player.knownDeckTop.push(baseCard.key);
        if (!Array.isArray(player.publicKnownDeckTop)) player.publicKnownDeckTop = [];
        player.publicKnownDeckTop.push(baseCard.key);
        engine.logMsg(`${player.name}'s ${card.name} returns to top of deck.`, 'deck', player.id);
        recordDest('deck');
        return;
      }
      if (ctx && ctx.hitLanded && (
          ctx._returnAttackToDeckTop ||
          (card.hooks && (card.hooks.onHitReturnAttackToDeckTop || card.hooks.onHitReturnAttackToDeckTopAndSelfToGauge)) ||
          (ctx.criticalPaid && card.critical && card.critical.onHitReturnAttackToDeckTop) ||
          player.boostsInPlay.some(b => b.card && b.card.boost && b.card.boost.onHitReturnAttackToDeckTopAndSelfToGauge))) {
        let doReturnToDeckTop = true;
        if (ctx.criticalPaid && card.critical && card.critical.sustainBoostIfReturned) {
          const ownEntries = player.boostsInPlay
            .map((b, idx) => ({ b, idx }))
            .filter(({ b }) => !b.ownerId || b.ownerId === player.id);
          const retOpts = ownEntries.length > 0
            ? ownEntries.map(({ b, idx }) => ({ key: `return_and_sustain_${idx}`, label: `Return to deck top & sustain ${b.card.name}` }))
            : [{ key: 'return_only', label: 'Return to top of deck' }];
          const pick = yield {
            type: 'named_choice_effect',
            playerId: player.id,
            promptText: `${card.name} (Critical) — Return to top of deck${ownEntries.length > 0 ? ' and sustain a Boost' : ''}?`,
            options: retOpts,
            allowDecline: true,
          };
          if (!pick) {
            doReturnToDeckTop = false;
          } else if (typeof pick === 'string' && pick.startsWith('return_and_sustain_')) {
            const sIdx = Number(pick.slice('return_and_sustain_'.length));
            if (Number.isInteger(sIdx) && sIdx >= 0 && sIdx < player.boostsInPlay.length) {
              player.boostsInPlay[sIdx]._sustainOnce = true;
              engine.logMsg(`${player.name} marks ${player.boostsInPlay[sIdx].card.name} to be sustained (${card.name}).`, 'sustain', player.id);
            }
          }
        }
        if (doReturnToDeckTop) {
          player.deck.push(baseCard);
          if (!Array.isArray(player.knownDeckTop)) player.knownDeckTop = [];
          player.knownDeckTop.push(baseCard.key);
          if (!Array.isArray(player.publicKnownDeckTop)) player.publicKnownDeckTop = [];
          player.publicKnownDeckTop.push(baseCard.key);
          engine.logMsg(`${player.name}'s ${card.name} returns to top of deck.`, 'deck', player.id);
          recordDest('deck');
          return;
        }
      }
      if ((card.hooks && card.hooks.goesToGaugeEvenOnMiss) || (ctx && ctx.forceAttackToGauge)) { player.gauge.push(baseCard); recordDest('gauge'); return; }
      if (ctx && ctx.hitLanded && ctx.attackGoesToGauge !== false) {
        // Sub-Zero's Ice Ball: "If this would go to Gauge during Cleanup, you may
        // put it into play as its Boost instead."
        if (card.hooks && card.hooks.mayPutIntoPlayAsBoostOnCleanup && !koWinnerId && !engine.gameOver && player.life > 0 && opponent.life > 0) {
          const wantsBoost = yield {
            type: 'ice_ball_cleanup_boost_choice',
            playerId: player.id,
            cardName: card.name,
            cardKey: baseCard.key,
            boostText: card.boostText || '[+] +2 POW.',
          };
          if (wantsBoost) {
            player.boostsInPlay.push({ card: baseCard, ownerId: player.id, _placedDuringThisCleanup: true });
            engine.logMsg(`${player.name} puts ${card.name} into play as its Boost instead of Gauge.`, 'boost', player.id);
            recordDest('inplay');
            return;
          }
        }
        player.gauge.push(baseCard);
        recordDest('gauge');
      }
      else if (ctx && ctx.attackGoesToGauge === false) {
        // Two different cards clear attackGoesToGauge for two different reasons —
        // Hadoken recycles itself to the top of the deck, while a
        // selfBoostAndSustainAfterHit card stays on the table as its own Boost (even on miss!) —
        // so the destination is read off where the card actually is now, not assumed.
        recordDest(player.boostsInPlay.some(b => b.card === baseCard || b.card === card) ? 'inplay' : 'deck');
      }
      else {
        player.discard.push(baseCard);
        engine.logMsg(`${player.name}'s ${card.name} is discarded (missed).`, 'discard', player.id);
        recordDest('discard');
      }
    }
    // Zangief's Spinning Piledriver / Ultimate Atomic Buster boosts: "After: If you
    // were hit this Strike, add this card to your Gauge" (`toGaugeIfWasHitThisStrike`),
    // distinct from "Hit: Add this card to your Gauge" (`toGaugeIfHitThisStrike`),
    // which triggers when the boost owner's OWN attack hits (`didHit`).
    const wasHit = (player) => (firstCtx && firstCtx.hitLanded && firstCtx.defender.id === player.id) ||
      (secondCtx && secondCtx.hitLanded && secondCtx.defender.id === player.id);
    const didHit = (player) => (firstCtx && firstCtx.hitLanded && firstCtx.attacker.id === player.id) ||
      (secondCtx && secondCtx.hitLanded && secondCtx.attacker.id === player.id);
    // Run end-of-Strike continuous boost triggers BEFORE attack cleanupOne so
    // effects like Dream Sally ("After: Draw 1, then return your attack to the top
    // of your deck") draw from the deck before placing the attack card on top.
    if (!koWinnerId && !this.gameOver && A.life > 0 && D.life > 0) {
      for (const [owner, opp] of [[A, D], [D, A]]) {
        if (owner.life <= 0 || opp.life <= 0 || this.gameOver) continue;
        for (const b of owner.boostsInPlay) {
          if (b.card && b.card.boost && b.card.boost.onEndOfStrike) {
            b.card.boost.onEndOfStrike(this, owner, opp);
            if (opp.life <= 0 && !koWinnerId) koWinnerId = owner.id;
          }
          if (b.card && b.card.boost && b.card.boost.afterPoisonIfNotHit && !wasHit(owner) && this.range(owner, opp) <= 3 && opp.life > 0 && !this.gameOver) {
            this.inflictPoison(owner, opp, `${b.card.name} boost`);
          }
        }
      }
      if (!this.gameOver && A.life > 0 && D.life > 0) {
        if (this.triggerMineAt(A, A.pos, 'ended Strike on Mine') && A.life <= 0 && !koWinnerId) koWinnerId = D.id;
        if (this.triggerMineAt(D, D.pos, 'ended Strike on Mine') && D.life <= 0 && !koWinnerId) koWinnerId = A.id;
      }
    }
    yield* cleanupOne(first, firstCtx, first === 'A' ? aCard : dCard);
    if (secondHappens) yield* cleanupOne(second, secondCtx, second === 'A' ? aCard : dCard);
    else {
      const secondCard = second === 'A' ? aCard : dCard;
      const secondPlayer = second === 'A' ? A : D;
      if (this.isFatalityCard(secondCard) && secondPlayer.fatalityState !== 'removed') {
        this.removeFatalityFromGame(secondPlayer, secondCard._baseCard || secondCard, 'Strike ended');
      }
    }

    // Axl Bomber's boost: "After: If the opponent is stunned, draw 1" — unlike
    // Sickle Storm above (a card's OWN after-effect, conditioned on ITS causing a
    // stun), this is a continuous BOOST that cares whether the opponent got
    // stunned by ANYTHING this Strike, regardless of which cards were actually
    // set — so it's checked generically here in cleanupBoosts, the same place
    // toGaugeIfHitThisStrike already is, rather than tied to one card's hooks.
    if (!koWinnerId && !this.gameOver && A.life > 0 && D.life > 0) {
      yield* this.cleanupBoosts(A, aCard ? aCard.type : null, wasHit(A), stunnedPlayerId === D.id, stunnedPlayerId === A.id, didHit(A));
      yield* this.cleanupBoosts(D, dCard ? dCard.type : null, wasHit(D), stunnedPlayerId === A.id, stunnedPlayerId === D.id, didHit(D));
      // Card-level cleanup effects (Nagoriyuki's Specials have "Cleanup: Draw 4. Discard 2.")
      this.triggerCardCleanup(A, stunnedPlayerId === A.id ? null : aCard);
      this.triggerCardCleanup(D, stunnedPlayerId === D.id ? null : dCard);
    }
    pushTimeline({ phase: 'cleanup', actor: null, confirmedLethal: this.gameOver || this.P('p1').life <= 0 || this.P('p2').life <= 0 });
    const charCleanupA = CHARACTERS[A.characterKey];
    const charCleanupD = CHARACTERS[D.characterKey];
    if (!koWinnerId && !this.gameOver && A.life > 0 && D.life > 0) {
      if (charCleanupA && charCleanupA.onStrikeCleanup) {
        yield* charCleanupA.onStrikeCleanup(this, A, D, { card: aCard, opponentStunned: stunnedPlayerId === D.id, wasStunned: stunnedPlayerId === A.id });
      }
      if (charCleanupD && charCleanupD.onStrikeCleanup) {
        yield* charCleanupD.onStrikeCleanup(this, D, A, { card: dCard, opponentStunned: stunnedPlayerId === A.id, wasStunned: stunnedPlayerId === D.id });
      }
    }
    const charA = CHARACTERS[A.characterKey];
    const charD = CHARACTERS[D.characterKey];
    if (A.turnState && A.turnState.nextAttackPowBonus) A.turnState.nextAttackPowBonus = 0;
    if (D.turnState && D.turnState.nextAttackPowBonus) D.turnState.nextAttackPowBonus = 0;
    if (A.turnState && A.turnState.mrxExceedBuffPowSpd) A.turnState.mrxExceedBuffPowSpd = 0;
    if (D.turnState && D.turnState.mrxExceedBuffPowSpd) D.turnState.mrxExceedBuffPowSpd = 0;
    if (!koWinnerId && !this.gameOver && A.life > 0 && D.life > 0) {
      if (charA && charA.onAfterStrike) {
        yield* charA.onAfterStrike(this, A, D, {
          wasInitiator: A.id === initiator,
          opponentStunned: stunnedPlayerId === D.id,
          wasStunned: stunnedPlayerId === A.id,
          wasHit: wasHit(A),
          damageTaken: (A.strikeState && A.strikeState.damageTakenThisStrike) || 0,
          dealtDamage: (A.strikeState && A.strikeState.dealtDamageThisStrike) || 0,
          dealtDamageToPoisoned: !!(A.strikeState && A.strikeState.dealtDamageToPoisonedThisStrike),
          didHit: didHit(A),
          hitWithSpecialOrUltra: !!(A.strikeState && A.strikeState.hitWithSpecialOrUltraThisStrike),
        });
      }
      if (charD && charD.onAfterStrike) {
        yield* charD.onAfterStrike(this, D, A, {
          wasInitiator: D.id === initiator,
          opponentStunned: stunnedPlayerId === A.id,
          wasStunned: stunnedPlayerId === D.id,
          wasHit: wasHit(D),
          damageTaken: (D.strikeState && D.strikeState.damageTakenThisStrike) || 0,
          dealtDamage: (D.strikeState && D.strikeState.dealtDamageThisStrike) || 0,
          dealtDamageToPoisoned: !!(D.strikeState && D.strikeState.dealtDamageToPoisonedThisStrike),
          didHit: didHit(D),
          hitWithSpecialOrUltra: !!(D.strikeState && D.strikeState.hitWithSpecialOrUltraThisStrike),
        });
      }
    }
    resetStrikeState(A);
    resetStrikeState(D);
    A._inStrike = false;
    D._inStrike = false;
    // "Revert during cleanup" (Happy Chaos's Exceed, Nagoriyuki's Zansetsu): the effect
    // sets `revertPending` when it happens; the Revert itself lands here, once the Strike
    // is fully resolved, so nothing mid-Strike sees the Exceed state change under it.
    if (A.revertPending) this.doRevert(A);
    if (D.revertPending) this.doRevert(D);
    if (!koWinnerId && !this.gameOver) {
      if (A.life > 0 && A.turnState && A.turnState.exceedAtEndOfTurn) {
        A.turnState.exceedAtEndOfTurn = false;
        this.forceExceed(A);
      }
      if (D.life > 0 && D.turnState && D.turnState.exceedAtEndOfTurn) {
        D.turnState.exceedAtEndOfTurn = false;
        this.forceExceed(D);
      }
    }
    // One Vision's burst action ("take 3 actions"): per its own Notes column —
    // "Striking will still end your turn, regardless of how many actions you
    // have remaining" — any leftover extraActionsRemaining is forfeited the
    // instant a Strike happens, whether or not this Strike is what USED the
    // burst action in the first place. Reset unconditionally here rather than
    // only when it was actually nonzero, so a stale count can never survive
    // into a later, unrelated turn.
    A.extraActionsRemaining = 0;
    D.extraActionsRemaining = 0;

    if (koWinnerId || D.life <= 0 || A.life <= 0) {
      this.gameOver = true;
      this.winner = koWinnerId || ((A.life <= 0) ? D.id : A.id);
    } else {
      // End of the Strike initiator's turn: Poisoned tick (non-lethal, floored at 1 life).
      this.tickEndOfTurnPoison(this.P(initiator));
    }

    this.logMsg(`HP \u2014 ${this.players.p1.name}: ${this.players.p1.life}/${this.players.p1.maxLife}  |  ${this.players.p2.name}: ${this.players.p2.life}/${this.players.p2.maxLife}`);

    // Biggest single hit dealt this strike (either side) — used by the UI to trigger a
    // screenshake on big hits. Not "total damage this exchange" — a single card's hit.
    const dealtValues = [firstCtx, secondCtx].filter(c => c && c.hitLanded).map(c => c._dealt || 0);
    const maxSingleHitDamage = dealtValues.length ? Math.max(...dealtValues) : 0;

    this._resolvingCards = null;
    const viaAdvantage = this._advantageOrder.length > 0;
    const result = {
      roundNum,
      nextActive: viaAdvantage ? this._advantageOrder[this._advantageOrder.length - 1] : this.other(initiator),
      p1Life: this.players.p1.life, p2Life: this.players.p2.life,
      maxSingleHitDamage,
    };
    // Turn order is the one consequence of a Strike that isn't visible anywhere on
    // screen: normally the non-initiator acts next, but Advantage overrides that, and
    // a player who doesn't know the rule just sees the CPU take two turns in a row.
    recordStrikeEvent({ type: 'next', playerId: result.nextActive, viaAdvantage });
    this.players.p1.advantage = false;
    this.players.p2.advantage = false;
    return result;
    } finally {
      this._inStrike = false;
      this._resolvingCards = null;
    }
  }

  // convenience: run a strike generator to completion with an auto-resolver for both
  // sides (used by headless tests / AI-vs-AI). UI code drives the generator itself.
  runStrikeAuto(args, autoResolver) {
    const gen = this.resolveStrikeSteps(args);
    let res = gen.next();
    while (!res.done) { res = gen.next(autoResolver(res.value)); }
    return res.value;
  }

  *executeNestedAttack(attacker, defender, outerCtx) {
    const isInit = outerCtx.strikeInitiator === attacker;
    const validCards = attacker.hand.filter(c => this.isValidStrikeCard(attacker, c, { isInitiator: isInit }));
    if (validCards.length === 0) return;
    const answer = yield {
      type: 'nested_attack_select',
      playerId: attacker.id,
      cardName: outerCtx.attackerCard.name,
      cards: validCards.map(c => ({ uid: c.uid, key: c.key, name: c.name, type: c.type, range: c.range, pow: c.pow, spd: c.spd })),
      allowDecline: true,
    };
    const chosenUid = (answer && typeof answer === 'object') ? answer.uid : answer;
    if (!chosenUid) return;
    const idx = attacker.hand.findIndex(c => c.uid === chosenUid);
    if (idx === -1) return;
    const [nestedCard] = attacker.hand.splice(idx, 1);
    this.consumeKnownHandKey(attacker, nestedCard.key);
    const ultraCost = nestedCard.type === 'ultra' ? this.effectiveUltraGaugeCost(attacker, nestedCard) : 0;
    if (ultraCost > 0) {
      const spent = this.spendGauge(attacker, ultraCost);
      attacker.discard.push(...spent);
    }
    this.logMsg(`${attacker.name} plays and executes nested attack: ${nestedCard.name}!`, 'strike', attacker.id);
    const bMods = this.activeBoostMods(attacker);
    const attChar = CHARACTERS[attacker.characterKey] || {};
    const asm = attChar.attackStatMods
      ? (attChar.attackStatMods(attacker, nestedCard, { initiator: isInit, fromWildSwing: false, dist: this.range(attacker, defender), oppAtEdge: this.isAtEdge(defender), oppPos: defender.pos, opponent: defender }) || {})
      : {};
    const lsm = (nestedCard.hooks && nestedCard.hooks.liveStatMods)
      ? (nestedCard.hooks.liveStatMods(attacker, defender, this, { initiator: isInit, fromWildSwing: false, dist: this.range(attacker, defender) }) || {})
      : {};
    const nestedAttStats = {
      pow: (nestedCard.pow || 0) + (bMods.pow || 0) + (asm.pow || 0) + (lsm.pow || 0),
      spd: (nestedCard.spd || 0) + (bMods.spd || 0) + (asm.spd || 0) + (lsm.spd || 0),
      arm: (nestedCard.arm || 0) + (bMods.arm || 0) + (asm.arm || 0) + (lsm.arm || 0),
      grd: (nestedCard.grd || 0) + (bMods.grd || 0) + (asm.grd || 0) + (lsm.grd || 0),
      ignoreArmor: !!(bMods.ignoreArmor || asm.ignoreArmor || lsm.ignoreArmor || (nestedCard.hooks && nestedCard.hooks.ignoreArmor)),
      ignoreGuard: !!(bMods.ignoreGuard || asm.ignoreGuard || lsm.ignoreGuard || (nestedCard.hooks && nestedCard.hooks.ignoreGuard)),
    };
    const nestedCtx = {
      engine: this, attacker, defender, player: attacker, opponent: defender,
      attackerCard: nestedCard, defenderCard: outerCtx.defenderCard,
      sideSwapped: false, selfCannotHit: false, powBonus: 0, ignoreGuardThisHit: false, hitLanded: false,
      strikeInitiator: outerCtx.strikeInitiator, attackGoesToGauge: true,
      criticalPaid: false,
      attStats: nestedAttStats,
      defStats: outerCtx.defStats,
    };
    const beforePos = attacker.pos;
    if (nestedCard.hooks && nestedCard.hooks.before) {
      const bRes = nestedCard.hooks.before(nestedCtx);
      if (bRes && typeof bRes[Symbol.iterator] === 'function') yield* bRes;
    }
    if (nestedCard.hooks && nestedCard.hooks.beforeInteractiveMove) {
      const spec = nestedCard.hooks.beforeInteractiveMove;
      const moveSpacesObj = (spec.kind === 'retreat' || spec.kind === 'self_retreat')
        ? this.getRetreatSpaces(attacker, defender, spec.min != null ? spec.min : 0, spec.max || 2)
        : this.getAdvanceSpaces(attacker, defender, spec.min != null ? spec.min : 0, spec.max || 2);
      const { spaces, stepBySpace } = moveSpacesObj;
      if (spaces.length > 0) {
        const defaultSpace = this.chooseDefaultTeleportSpace(attacker, defender, spaces, null);
        const mAns = yield {
          type: 'self_move', timing: 'before', mode: spec.kind === 'retreat' || spec.kind === 'self_retreat' ? 'retreat' : 'advance',
          playerId: attacker.id, cardName: nestedCard.name, cardKey: nestedCard.key,
          spaces, stepBySpace, selfPos: attacker.pos, opponentPos: defender.pos, defaultSpace,
        };
        const targetPos = (Number.isInteger(mAns) && spaces.includes(mAns)) ? mAns : defaultSpace;
        const steps = stepBySpace[targetPos] != null ? stepBySpace[targetPos] : 0;
        if (steps > 0) {
          const prevSide = attacker.pos < defender.pos;
          if (spec.kind === 'retreat' || spec.kind === 'self_retreat') this.retreatSelf(attacker, defender, steps);
          else this.advanceSelf(attacker, defender, steps, true);
          if (prevSide !== (attacker.pos < defender.pos)) {
            nestedCtx.sideSwapped = true;
            if (nestedCard.hooks.selfCannotHitIfSideSwap) nestedCtx.selfCannotHit = true;
          }
        }
      }
    }
    if (nestedCard.hooks && nestedCard.hooks.optionalRetreat) {
      const wantsRet = yield {
        type: 'optional_retreat', timing: 'before', playerId: attacker.id,
        cardName: nestedCard.name, cardKey: nestedCard.key,
        cardRange: Array.isArray(nestedCard.range) ? nestedCard.range : null,
        amount: nestedCard.hooks.optionalRetreat,
      };
      if (wantsRet) this.retreatSelf(attacker, defender, nestedCard.hooks.optionalRetreat);
    }
    if (beforePos < defender.pos !== (attacker.pos < defender.pos)) nestedCtx.sideSwapped = true;
    const rng = this.attackRange(attacker, defender, nestedCard);
    let minR = nestedCard.range ? nestedCard.range[0] + (bMods.rangeMinBonus || 0) : null;
    let maxR = nestedCard.range ? nestedCard.range[1] + (bMods.rangeMaxBonus || 0) : null;
    if (minR != null && nestedCard.range) minR = Math.max(nestedCard.range[0] === 0 ? 0 : 1, minR);
    if (maxR != null && minR != null) maxR = Math.max(minR, maxR);
    const defMinImm = !!(defender.strikeState && defender.strikeState.immuneToMinRangeAtLeast != null && minR != null && minR >= defender.strikeState.immuneToMinRangeAtLeast);
    const defRngImm = defMinImm || !!(defender.strikeState && defender.strikeState.rangeImmune && defender.strikeState.rangeImmune.includes(rng));
    const inRange = !defRngImm && !nestedCard.alwaysMiss && !nestedCtx.selfCannotHit && !(defender.strikeState && defender.strikeState.unhittable) &&
      ((minR != null && maxR != null && rng >= minR && rng <= maxR) || (nestedCard.rangeIncludeIfSideSwapped && nestedCtx.sideSwapped));
    if (inRange) {
      nestedCtx.hitLanded = true;
      if (nestedCard.hooks && nestedCard.hooks.interactiveHit === 'grasp_move') {
        const minM = nestedCard.hooks.moveMin != null ? nestedCard.hooks.moveMin : 1;
        const maxM = nestedCard.hooks.moveMax != null ? nestedCard.hooks.moveMax : 2;
        const mv = yield {
          type: 'grasp_move', timing: 'hit', playerId: attacker.id,
          min: minM, max: maxM, forceDirection: nestedCard.hooks.moveForceDirection || null,
          cardName: nestedCard.name, cardKey: nestedCard.key,
        };
        const amt = Math.max(minM, Math.min(maxM, (mv && mv.amount != null) ? mv.amount : minM));
        const dir = nestedCard.hooks.moveForceDirection || (mv && mv.direction) || 'away';
        let moved = 0;
        if (amt > 0) {
          const prevOpp = defender.pos;
          if (dir === 'advance') this.pullTowardWithoutPassing(defender, attacker, amt);
          else this.pushAway(defender, attacker, amt);
          moved = Math.abs(defender.pos - prevOpp);
        }
        if (nestedCard.hooks.afterInteractiveMove) {
          nestedCard.hooks.afterInteractiveMove(nestedCtx, moved);
        }
      } else if (nestedCard.hooks && nestedCard.hooks.hit) {
        const hRes = nestedCard.hooks.hit(nestedCtx);
        if (hRes && typeof hRes[Symbol.iterator] === 'function') yield* hRes;
      }
      if (nestedCard.hooks && nestedCard.hooks.hitChoice && defender.life > 0) {
        const spec = nestedCard.hooks.hitChoice;
        const opts = typeof spec.options === 'function' ? spec.options(nestedCtx) : spec.options;
        if (Array.isArray(opts) && opts.length > 0) {
          const ch = yield {
            type: 'named_choice_effect', playerId: attacker.id,
            promptText: `${nestedCard.name} — Hit:`, options: opts, allowDecline: !!spec.allowDecline,
          };
          if (ch && spec.resolve) spec.resolve(nestedCtx, ch);
        }
      }
      for (const b of attacker.boostsInPlay) {
        if ((!b.ownerId || b.ownerId === attacker.id) && b.card && b.card.boost && b.card.boost.onHit) {
          b.card.boost.onHit(nestedCtx);
        }
      }
      const effPow = Math.max(0, nestedAttStats.pow + (nestedCtx.powBonus || 0));
      const ignoreArm = !!nestedAttStats.ignoreArmor;
      const effArm = ignoreArm ? 0 : (outerCtx.defStats.arm || 0);
      const rawDealt = Math.max(0, effPow - effArm);
      const lifeFloor = (defender.strikeState && defender.strikeState.lifeFloor != null) ? defender.strikeState.lifeFloor : 0;
      const newLife = Math.max(lifeFloor, defender.life - rawDealt);
      const dealt = defender.life - newLife;
      defender.life = newLife;
      if (defender.strikeState) defender.strikeState.wasHit = true;
      this.logMsg(`${attacker.name}'s ${nestedCard.name} HITS for ${dealt} damage! ${defender.name}: ${defender.life}/${defender.maxLife} life.`, 'hit', defender.id);
      if (defender.life <= 0) {
        outerCtx._nestedKoWinnerId = attacker.id;
      } else {
        const defGrd = (nestedAttStats.ignoreGuard || nestedCtx.ignoreGuardThisHit) ? 0 : (outerCtx.defStats.grd || 0);
        const defStunImm = !!(outerCtx.defenderCard && outerCtx.defenderCard.hooks && outerCtx.defenderCard.hooks.stunImmune) ||
          defender.boostsInPlay.some(b => b.card && b.card.boost && b.card.boost.stunImmune);
        if (dealt > defGrd && !defStunImm) {
          outerCtx._nestedStunnedDefender = true;
          this.logMsg(`${defender.name} is STUNNED (took ${dealt} > Guard ${defGrd})!`, 'stun', defender.id);
        }
      }
      if (nestedCard.hooks && nestedCard.hooks.after) {
        const aRes = nestedCard.hooks.after(nestedCtx);
        if (aRes && typeof aRes[Symbol.iterator] === 'function') yield* aRes;
      }
      if (nestedCard.hooks && nestedCard.hooks.onHitOptionalReturnToDeckTopAndHandToGauge && !outerCtx._nestedKoWinnerId && defender.life > 0) {
        const retPick = yield {
          type: 'named_choice_effect',
          playerId: attacker.id,
          promptText: `${nestedCard.name} — After: Return to top of deck & add a card from hand to Gauge?`,
          options: [{ key: 'return_and_gauge', label: 'Return to deck top & add hand card to Gauge' }],
          allowDecline: true,
        };
        if (retPick === 'return_and_gauge') {
          nestedCtx._returnAttackToDeckTop = true;
          if (attacker.hand.length > 0) {
            const zPick = yield {
              type: 'zone_card_pick', playerId: attacker.id,
              cardName: nestedCard.name, fromZone: 'hand', toZone: 'gauge',
              cards: attacker.hand.map(c => ({ uid: c.uid, key: c.key, name: c.name, type: c.type, pow: c.pow, spd: c.spd })),
            };
            const zUid = (zPick && typeof zPick === 'object') ? zPick.uid : zPick;
            const zIdx = zUid ? attacker.hand.findIndex(c => c.uid === zUid) : 0;
            if (zIdx !== -1 && attacker.hand.length > 0) {
              const [zc] = attacker.hand.splice(zIdx, 1);
              this.consumeKnownHandKey(attacker, zc.key);
              attacker.gauge.push(zc);
            }
          }
        }
      }
      if (nestedCard.hooks && nestedCard.hooks.afterZonePick) {
        const zSpec = nestedCard.hooks.afterZonePick;
        const pool = zSpec.zone === 'hand' ? attacker.hand : attacker.discard;
        if (pool.length > 0) {
          const zPick = yield {
            type: 'zone_card_pick', playerId: attacker.id,
            cardName: nestedCard.name, fromZone: zSpec.zone, toZone: zSpec.targetZone,
            cards: pool.map(c => ({ uid: c.uid, key: c.key, name: c.name, type: c.type, pow: c.pow, spd: c.spd })),
          };
          const zUid = (zPick && typeof zPick === 'object') ? zPick.uid : zPick;
          const zIdx = zUid ? pool.findIndex(c => c.uid === zUid) : 0;
          if (zIdx !== -1 && pool.length > 0) {
            const [zc] = pool.splice(zIdx, 1);
            if (zSpec.zone === 'hand') this.consumeKnownHandKey(attacker, zc.key);
            if (zSpec.targetZone === 'deck_top') {
              attacker.deck.push(zc);
              if (!Array.isArray(attacker.knownDeckTop)) attacker.knownDeckTop = [];
              attacker.knownDeckTop.push(zc.key);
            } else if (zSpec.targetZone === 'gauge') {
              attacker.gauge.push(zc);
            } else {
              attacker.discard.push(zc);
            }
          }
        }
      }
      if (nestedCtx._returnAttackToDeckTop) {
        attacker.deck.push(nestedCard);
        if (!Array.isArray(attacker.knownDeckTop)) attacker.knownDeckTop = [];
        attacker.knownDeckTop.push(nestedCard.key);
        if (!Array.isArray(attacker.publicKnownDeckTop)) attacker.publicKnownDeckTop = [];
        attacker.publicKnownDeckTop.push(nestedCard.key);
      } else if (nestedCtx.attackGoesToGauge) attacker.gauge.push(nestedCard);
      else attacker.discard.push(nestedCard);
    } else {
      this.logMsg(`${attacker.name}'s ${nestedCard.name} misses.`, 'miss', defender.id);
      if (nestedCard.hooks && nestedCard.hooks.after) {
        const aRes = nestedCard.hooks.after(nestedCtx);
        if (aRes && typeof aRes[Symbol.iterator] === 'function') yield* aRes;
      }
      attacker.discard.push(nestedCard);
    }
  }

  // Moving one character toward another via a card effect must never let them land on
  // the same square — reuse the same jump-over logic as advanceSelf (free movement,
  // no pass-through cost, matching the rulebook's "movement from effects" clarification).
  pushToward(target, source, amount) {
    if (this._inStrike && amount > 0 && source && source.characterKey) {
      const srcChar = CHARACTERS[source.characterKey];
      const resolving = this._resolvingCards && this._resolvingCards[source.id];
      if (srcChar && srcChar.specialHitBonusMoveTowardEdge && resolving && (resolving.type === 'special' || resolving.type === 'ultra')) {
        const sim = Engine.simulateMovementPath(target.pos, source.pos, amount, 'advance', {});
        const stepDir = sim.endSpace > target.pos ? 1 : (sim.endSpace < target.pos ? -1 : 0);
        if ((stepDir > 0 && sim.endSpace > 4) || (stepDir < 0 && sim.endSpace < 4)) {
          amount += srcChar.specialHitBonusMoveTowardEdge;
        }
      }
    }
    const immune = this.isPushPullImmune(target, source);
    if (immune) { this.logMsg(immune); return; }
    const posBefore = target.pos;
    this.advanceSelf(target, source, amount, true, true);
    if (this._inStrike && !this.silent && target.pos !== posBefore) {
      if (!this._strikeStepTelemetry) this._strikeStepTelemetry = {};
      this._strikeStepTelemetry.repositioned = {
        targetId: target.id,
        kind: this._activeMoveTelemetryKind || 'pull',
        spacesMoved: Math.abs(target.pos - posBefore),
        requestedSpaces: amount,
      };
    }
    if (target.pos !== posBefore && source && source.id && !this.gameOver && source.life > 0) {
      const srcChar = CHARACTERS[source.characterKey];
      if (srcChar && srcChar.onPullOpponent) {
        srcChar.onPullOpponent(this, source, target);
      }
    }
    if (this._inStrike && amount > 0 && source && source.characterKey && Array.isArray(source.boostsInPlay) && source.boostsInPlay.length > 0 && source.strikeState && !source.strikeState.pushPullBoostLifeLossTriggered && target.life > 0 && !this.gameOver) {
      const srcChar = CHARACTERS[source.characterKey];
      const loss = srcChar && typeof srcChar.pushPullBoostLifeLoss === 'function'
        ? srcChar.pushPullBoostLifeLoss(source)
        : (srcChar && typeof srcChar.pushPullBoostLifeLoss === 'number' ? srcChar.pushPullBoostLifeLoss : 0);
      if (loss > 0) {
        source.strikeState.pushPullBoostLifeLossTriggered = true;
        this.loseLife(target, loss, `${source.name}'s Aegis Reflector`);
      }
    }
  }

  pullTowardWithoutPassing(target, source, amount) {
    if (this._inStrike && amount > 0 && source && source.characterKey) {
      const srcChar = CHARACTERS[source.characterKey];
      const resolving = this._resolvingCards && this._resolvingCards[source.id];
      if (srcChar && srcChar.specialHitBonusMoveTowardEdge && resolving && (resolving.type === 'special' || resolving.type === 'ultra')) {
        const sim = Engine.simulateMovementPath(target.pos, source.pos, amount, 'close', {});
        const stepDir = sim.endSpace > target.pos ? 1 : (sim.endSpace < target.pos ? -1 : 0);
        if ((stepDir > 0 && sim.endSpace > 4) || (stepDir < 0 && sim.endSpace < 4)) {
          amount += srcChar.specialHitBonusMoveTowardEdge;
        }
      }
    }
    const immune = this.isPushPullImmune(target, source);
    if (immune) { this.logMsg(immune); return; }
    const posBefore = target.pos;
    this.advanceSelf(target, source, amount, false, true);
    if (this._inStrike && !this.silent && target.pos !== posBefore) {
      if (!this._strikeStepTelemetry) this._strikeStepTelemetry = {};
      this._strikeStepTelemetry.repositioned = {
        targetId: target.id,
        kind: this._activeMoveTelemetryKind || 'pull',
        spacesMoved: Math.abs(target.pos - posBefore),
        requestedSpaces: amount,
      };
    }
    if (target.pos !== posBefore && source && source.id && !this.gameOver && source.life > 0) {
      const srcChar = CHARACTERS[source.characterKey];
      if (srcChar && srcChar.onPullOpponent) {
        srcChar.onPullOpponent(this, source, target);
      }
    }
    if (this._inStrike && amount > 0 && source && source.characterKey && Array.isArray(source.boostsInPlay) && source.boostsInPlay.length > 0 && source.strikeState && !source.strikeState.pushPullBoostLifeLossTriggered && target.life > 0 && !this.gameOver) {
      const srcChar = CHARACTERS[source.characterKey];
      const loss = srcChar && typeof srcChar.pushPullBoostLifeLoss === 'function'
        ? srcChar.pushPullBoostLifeLoss(source)
        : (srcChar && typeof srcChar.pushPullBoostLifeLoss === 'number' ? srcChar.pushPullBoostLifeLoss : 0);
      if (loss > 0) {
        source.strikeState.pushPullBoostLifeLossTriggered = true;
        this.loseLife(target, loss, `${source.name}'s Aegis Reflector`);
      }
    }
  }

  setReading(player, normalCardKey) {
    this._reading = { boosterId: player.id, cardKey: normalCardKey };
  }
  consumeReading() { const r = this._reading; this._reading = null; return r; }

  // Records an exact, timestamped snapshot of a player's current hand — called
  // from the three "reveal your hand" resolution points (Focus's Reading, Block's
  // naming, Flying Power Bomb's Name-a-Range) whenever a name/range check comes up
  // with ZERO matches, which is the one case the rules actually force a full hand
  // reveal. ai.js's sampleOpponentHand() uses this to skip statistical sampling
  // entirely and use the real hand, for as long as nothing about the player's
  // public state has changed since (see that function's comment for why
  // "public counts unchanged" is treated as "the reveal is still valid" instead of
  // hooking every single hand-mutating call site directly to invalidate it).
  recordHandReveal(player) {
    const keys = player.hand.map(c => c.key);
    player.knownHandKeys = keys.slice();
    const char = CHARACTERS[player.characterKey];
    if (char) {
      const present = new Set(keys);
      const allKeys = new Set([
        ...((char.normals || NORMALS).map(c => c.key)),
        ...((char.specials || []).map(c => c.key)),
      ]);
      player.excludedHandKeys = Array.from(allKeys).filter(k => !present.has(k));
    }
    player.revealedHand = {
      keys,
      handCount: player.hand.length,
      deckCount: player.deck.length,
      discardCount: player.discard.length,
      gaugeCount: player.gauge.length,
      boostsCount: player.boostsInPlay.length,
      overdriveCount: (player.overdrive || []).length,
      sealedCount: (player.sealedCards || []).length,
      fuhaCount: (player.fuhaCards || []).length,
      obsSeq: this._obsSeq || 0,
    };
  }

  astralStateOf(player) {
    const char = CHARACTERS[player.characterKey];
    const astralDef = char && char.specials ? char.specials.find(c => c.isAstral) : null;
    if (!astralDef) return 'none';
    if (player._astralPending) return 'pending';
    if (player.astralCard) return 'out_of_play';
    const key = astralDef.key;
    if (
      player.discard.some(c => c.key === key) ||
      player.gauge.some(c => c.key === key) ||
      player.boostsInPlay.some(b => b.card && b.card.key === key) ||
      (player.overdrive || []).some(c => c.key === key) ||
      (player.sealedCards || []).some(c => c.key === key)
    ) {
      return 'public';
    }
    return 'in_hand';
  }

  fatalityStateOf(player) {
    const char = CHARACTERS[player.characterKey];
    const fatalityDef = char && char.specials ? char.specials.find(c => c.isFatality) : null;
    if (!fatalityDef) return 'none';
    if (player.fatalityState && player.fatalityState !== 'none') return player.fatalityState;
    if (player.fatalityCard) return 'set_aside';
    if ((player.removedCards || []).some(c => c && c.key === fatalityDef.key)) return 'removed';
    if ((player.hand || []).some(c => c && c.key === fatalityDef.key)) return 'in_hand';
    return 'removed';
  }

  static buildPublicPlayer(p, isActor, engineInstance = null) {
    const mapZoneKeys = (arr) => (arr || []).map(c => (typeof c === 'string' ? c : c.key));
    const mapZoneUids = (arr) => (
      Array.isArray(arr) && arr.every(c => c && typeof c === 'object' && typeof c.uid === 'string')
        ? arr.map(c => c.uid)
        : undefined
    );
    const astralState = p.astralState !== undefined
      ? p.astralState
      : (Array.isArray(p.discard)
          ? (engineInstance ? engineInstance.astralStateOf(p) : Engine.prototype.astralStateOf(p))
          : 'none');
    const fatalityState = p.fatalityState !== undefined && p.fatalityState !== 'none'
      ? p.fatalityState
      : (Array.isArray(p.discard)
          ? (engineInstance ? engineInstance.fatalityStateOf(p) : Engine.prototype.fatalityStateOf(p))
          : 'none');
    const activeBoostMods = p.activeBoostMods !== undefined
      ? p.activeBoostMods
      : (Array.isArray(p.boostsInPlay)
          ? (engineInstance ? engineInstance.activeBoostMods(p) : Engine.prototype.activeBoostMods(p))
          : undefined);
    const base = {
      id: p.id,
      characterKey: p.characterKey,
      life: p.life,
      maxLife: p.maxLife || 30,
      pos: p.pos,
      handCount: p.hand ? p.hand.length : (p.handCount || 0),
      deckCount: p.deck ? p.deck.length : (p.deckCount || 0),
      gaugeKeys: mapZoneKeys(p.gauge || p.gaugeKeys),
      discardKeys: mapZoneKeys(p.discard || p.discardKeys),
      boostKeys: p.boostKeys ? p.boostKeys.slice() : (p.boostsInPlay || []).map(b => (typeof b === 'string' ? b : b.card.key)),
      overdriveKeys: mapZoneKeys(p.overdrive || p.overdriveKeys),
      sealedKeys: mapZoneKeys(p.sealedCards || p.sealedKeys),
      removedKeys: mapZoneKeys(p.removedCards || p.removedKeys),
      exceeded: !!p.exceeded,
      deusSummoned: !!(p._deusSummoned || p.deusSummoned),
      reshuffleUsed: !!p.reshuffleUsed,
      advantage: !!p.advantage,
      extraActionsRemaining: p.extraActionsRemaining || 0,
      boostEntries: Array.isArray(p.boostsInPlay)
        ? p.boostsInPlay.map(b => ({
            key: b.card ? b.card.key : b.key,
            uid: b.card && typeof b.card.uid === 'string' ? b.card.uid : (typeof b.uid === 'string' ? b.uid : undefined),
            ownerId: b.ownerId || p.id,
            _sustainOnce: !!b._sustainOnce,
            turnsUntilExpire: b.turnsUntilExpire != null ? b.turnsUntilExpire : null,
            _skipNextExpiryCheck: !!b._skipNextExpiryCheck,
            turnsUntilStartExpire: b.turnsUntilStartExpire != null ? b.turnsUntilStartExpire : null,
          }))
        : (Array.isArray(p.boostEntries) ? p.boostEntries.map(e => ({ ...e })) : null),
      forcedStrikeCardKey: p.turnState ? (p.turnState.forcedStrikeCardKey || null) : null,
      forcedWildSwing: !!(p.turnState && p.turnState.forcedWildSwing),
      forcedFaceUp: !!(p.turnState && p.turnState.forcedFaceUp),
      astralState: p.astralState || astralState,
      fatalityState,
      eddiePos: p.eddiePos != null ? p.eddiePos : null,
      whirlwindPos: p.whirlwindPos != null ? p.whirlwindPos : null,
      poisoned: !!p.poisoned,
      poisonClouds: Array.isArray(p.poisonClouds) ? p.poisonClouds.slice() : [],
      mines: Array.isArray(p.mines) ? p.mines.slice() : [],
      mooks: Array.isArray(p.mooks) ? p.mooks.slice() : [],
      galsias: Array.isArray(p.galsias) ? p.galsias.map(g => ({ pos: g.pos, buffed: !!g.buffed })) : [],
      greenHealth: p.greenHealth || 0,
      revertPending: !!p.revertPending,
      strikeFocusActive: !!(p.strikeState && p.strikeState.focusActive),
      hasChargedCard: !!(p.chargedCard || p.hasChargedCard),
      fuhaKeys: mapZoneKeys(p.fuhaCards || p.fuhaKeys),
      kunai: p.kunai || 0,
      activeBoostMods: p.activeBoostMods || activeBoostMods,
      knownDeckTop: Array.isArray(p.publicKnownDeckTop) ? p.publicKnownDeckTop.slice() : [],
    };
    if (isActor) {
      base.handKeys = p.handKeys ? p.handKeys.slice() : mapZoneKeys(p.hand);
      base.handUids = Array.isArray(p.hand) ? mapZoneUids(p.hand) : (Array.isArray(p.handUids) ? p.handUids.slice() : undefined);
      base.gaugeUids = Array.isArray(p.gauge) ? mapZoneUids(p.gauge) : (Array.isArray(p.gaugeUids) ? p.gaugeUids.slice() : undefined);
      base.discardUids = Array.isArray(p.discard) ? mapZoneUids(p.discard) : (Array.isArray(p.discardUids) ? p.discardUids.slice() : undefined);
      base.overdriveUids = Array.isArray(p.overdrive) ? mapZoneUids(p.overdrive) : (Array.isArray(p.overdriveUids) ? p.overdriveUids.slice() : undefined);
      base.chargedCardKey = p.chargedCard ? p.chargedCard.key : (p.chargedCardKey || null);
      base.chargedCardUid = (p.chargedCard && typeof p.chargedCard.uid === 'string') ? p.chargedCard.uid : (typeof p.chargedCardUid === 'string' ? p.chargedCardUid : null);
      base.knownDeckTop = Array.isArray(p.knownDeckTop) ? p.knownDeckTop.slice() : [];
      base.knownDeckBottom = Array.isArray(p.knownDeckBottom) ? p.knownDeckBottom.slice() : [];
      base.canceledThisTurn = !!(p.turnState ? p.turnState.canceledThisTurn : p.canceledThisTurn);
      base.actionStrikeThisTurn = !!(p.turnState ? p.turnState.actionStrikeThisTurn : p.actionStrikeThisTurn);
      base.hadAdvantageThisTurn = !!(p.turnState ? p.turnState.hadAdvantageThisTurn : p.hadAdvantageThisTurn);
      base.fangRetreatUsedThisTurn = !!(p.turnState ? p.turnState.fangRetreatUsedThisTurn : p.fangRetreatUsedThisTurn);
      base.scorpionPullDrawUsedThisTurn = !!(p.turnState ? p.turnState.scorpionPullDrawUsedThisTurn : p.scorpionPullDrawUsedThisTurn);
      base.forceEdgeInnateBonusThisTurn = !!(p.turnState ? p.turnState.forceEdgeInnateBonusThisTurn : p.forceEdgeInnateBonusThisTurn);
      base.guyPassThroughTriggered = !!(p.turnState ? p.turnState.guyPassThroughTriggered : p.guyPassThroughTriggered);
      base.firstCancelThisTurn = p.turnState ? (p.turnState.firstCancelThisTurn !== undefined ? !!p.turnState.firstCancelThisTurn : true) : (p.firstCancelThisTurn !== undefined ? !!p.firstCancelThisTurn : true);
      base.exceedAtEndOfTurn = !!(p.turnState ? p.turnState.exceedAtEndOfTurn : p.exceedAtEndOfTurn);
      base.nextAttackPowBonus = (p.turnState ? p.turnState.nextAttackPowBonus : p.nextAttackPowBonus) || 0;
      base.mrxExceedBuffPowSpd = (p.turnState ? p.turnState.mrxExceedBuffPowSpd : p.mrxExceedBuffPowSpd) || 0;
      const countsMap = new Map();
      if (Array.isArray(p.deck)) {
        for (const c of p.deck) {
          const k = typeof c === 'string' ? c : c.key;
          countsMap.set(k, (countsMap.get(k) || 0) + 1);
        }
      } else if (Array.isArray(p.deckRemainingCounts)) {
        for (const [k, n] of p.deckRemainingCounts) countsMap.set(k, n);
      } else if (p.deckRemainingCounts && typeof p.deckRemainingCounts === 'object') {
        for (const [k, n] of Object.entries(p.deckRemainingCounts)) countsMap.set(k, n);
      }
      base.deckRemainingCounts = Array.from(countsMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
      base.deckRemainingKeys = Array.isArray(p.deck)
        ? p.deck.map(c => (typeof c === 'string' ? c : c.key)).sort()
        : (Array.isArray(p.deckRemainingKeys) ? p.deckRemainingKeys.slice().sort() : []);
    } else {
      const handLen = p.hand ? p.hand.length : (p.handCount || 0);
      const rawKnown = Array.isArray(p.knownHandKeys) ? p.knownHandKeys : [];
      base.revealedHand = p.revealedHand ? { ...p.revealedHand, keys: p.revealedHand.keys.slice() } : null;
      base.knownHandKeys = rawKnown.slice(0, handLen);
      base.excludedHandKeys = Array.isArray(p.excludedHandKeys) ? p.excludedHandKeys.slice() : [];
      base.observations = p.aiObs ? p.aiObs.slice() : (p.observations ? p.observations.slice() : null);
      base.tendencies = p.tendencies ? { ...p.tendencies, cardFreq: { ...(p.tendencies.cardFreq || {}) } } : null;
    }
    return base;
  }

  /**
   * Canonical Information Set for a player: public board/zone state for both players
   * plus the acting player's own private hand and known deck order, excluding all
   * hidden opponent cards.
   */
  getInformationSet(playerId) {
    const me = this.P(playerId);
    const opp = this.P(this.other(playerId));
    return {
      turnNumber: this.turn || 0,
      activePlayer: this.active === playerId ? 'actor' : 'opponent',
      actor: Engine.buildPublicPlayer(me, true, this),
      opponent: Engine.buildPublicPlayer(opp, false, this),
      canExceed: this.canExceed(me),
    };
  }

  // ---------- Headless Forward Model: fast cloning & Information-Set reconstruction ----------
  static _cardDefCache = null;

  static _getCardDefMap(characterKey) {
    if (!Engine._cardDefCache) Engine._cardDefCache = new Map();
    let map = Engine._cardDefCache.get(characterKey);
    if (map) return map;
    map = new Map();
    const char = CHARACTERS[characterKey];
    if (char) {
      const normalsPool = char.normals || NORMALS;
      for (const c of normalsPool) map.set(c.key, c);
      for (const c of (char.specials || [])) map.set(c.key, c);
    } else {
      for (const c of NORMALS) map.set(c.key, c);
    }
    Engine._cardDefCache.set(characterKey, map);
    return map;
  }

  static createCardInstance(characterKey, cardKey, uidFn) {
    const map = Engine._getCardDefMap(characterKey);
    const def = map.get(cardKey);
    if (!def) {
      throw new Error(`Unknown cardKey "${cardKey}" for character "${characterKey}"`);
    }
    const uid = typeof uidFn === 'function' ? uidFn() : ('c_' + cardKey);
    return cloneCard(def, uid);
  }

  static _clonePlayerForSearch(p) {
    const ss = p.strikeState;
    const ts = p.turnState;
    const boostsLen = p.boostsInPlay.length;
    const boostsCopy = new Array(boostsLen);
    for (let i = 0; i < boostsLen; i++) {
      const b = p.boostsInPlay[i];
      boostsCopy[i] = { ...b };
    }
    return {
      id: p.id,
      name: p.name,
      characterKey: p.characterKey,
      isHuman: p.isHuman,
      life: p.life,
      maxLife: p.maxLife,
      pos: p.pos,
      hand: p.hand.slice(),
      deck: p.deck.slice(),
      discard: p.discard.slice(),
      gauge: p.gauge.slice(),
      boostsInPlay: boostsCopy,
      exceeded: p.exceeded,
      reshuffleUsed: p.reshuffleUsed,
      advantage: p.advantage,
      sealedTopOfDeckNote: p.sealedTopOfDeckNote,
      sealedCards: p.sealedCards.slice(),
      strikeState: {
        focusActive: ss.focusActive,
        rangeImmune: ss.rangeImmune.length ? ss.rangeImmune.slice() : [],
        blocksOpponentPassThrough: ss.blocksOpponentPassThrough,
        unhittable: ss.unhittable,
        faceUp: ss.faceUp,
        setOptionStatMods: ss.setOptionStatMods ? { ...ss.setOptionStatMods } : null,
        setOptionRangeMinBonus: ss.setOptionRangeMinBonus || 0,
        setOptionRangeBonus: ss.setOptionRangeBonus,
        setOptionAfter: ss.setOptionAfter,
        wasHit: ss.wasHit,
        movedThisStrike: ss.movedThisStrike,
        movedPastOpponent: ss.movedPastOpponent,
        immuneToMinRangeAtLeast: ss.immuneToMinRangeAtLeast,
        edgePushTriggeredThisStrike: ss.edgePushTriggeredThisStrike,
        kunaiSpentThisStrike: ss.kunaiSpentThisStrike || 0,
        beforeKunaiPowBonus: ss.beforeKunaiPowBonus || 0,
        beforeKunaiRangeMaxBonus: ss.beforeKunaiRangeMaxBonus || 0,
        windEnhancedPowBonus: ss.windEnhancedPowBonus || 0,
        wallJumpActive: !!ss.wallJumpActive,
        tailwindPowBonus: ss.tailwindPowBonus || 0,
        altairPowBonus: ss.altairPowBonus || 0,
        altairIgnoreGuard: !!ss.altairIgnoreGuard,
        dealtDamageThisStrike: ss.dealtDamageThisStrike || 0,
        dealtDamageToPoisonedThisStrike: !!ss.dealtDamageToPoisonedThisStrike,
        shortPushTriggeredThisStrike: !!ss.shortPushTriggeredThisStrike,
        damageTakenThisStrike: ss.damageTakenThisStrike || 0,
        lifeFloor: ss.lifeFloor != null ? ss.lifeFloor : null,
        beforeForceRangeMinBonus: ss.beforeForceRangeMinBonus || 0,
        beforeForceRangeMaxBonus: ss.beforeForceRangeMaxBonus || 0,
        setOptionStunImmune: !!ss.setOptionStunImmune,
        guyPassThroughTriggered: !!ss.guyPassThroughTriggered,
        guyExceedPassThroughPow: ss.guyExceedPassThroughPow || 0,
        revealDist: ss.revealDist != null ? ss.revealDist : null,
        revealOppAtEdge: !!ss.revealOppAtEdge,
        hitWithSpecialOrUltraThisStrike: !!ss.hitWithSpecialOrUltraThisStrike,
        speedWinAdvantageOnHit: !!ss.speedWinAdvantageOnHit,
        setOptionSelfLifeForPow: ss.setOptionSelfLifeForPow || 0,
      },
      turnState: {
        canceledThisTurn: ts.canceledThisTurn,
        firstCancelThisTurn: ts.firstCancelThisTurn,
        strikeThisTurn: ts.strikeThisTurn,
        actionStrikeThisTurn: ts.actionStrikeThisTurn,
        hadAdvantageThisTurn: !!ts.hadAdvantageThisTurn,
        exceedAtEndOfTurn: ts.exceedAtEndOfTurn,
        fangRetreatUsedThisTurn: !!ts.fangRetreatUsedThisTurn,
        scorpionPullDrawUsedThisTurn: !!ts.scorpionPullDrawUsedThisTurn,
        forceEdgeInnateBonusThisTurn: !!ts.forceEdgeInnateBonusThisTurn,
        guyPassThroughTriggered: !!ts.guyPassThroughTriggered,
        skipDrawStep: !!ts.skipDrawStep,
        spacesMovedThisTurn: ts.spacesMovedThisTurn || 0,
        forcedStrikeCardKey: ts.forcedStrikeCardKey || null,
        forcedWildSwing: !!ts.forcedWildSwing,
        forcedFaceUp: !!ts.forcedFaceUp,
        postDefenderSetTrigger: ts.postDefenderSetTrigger || null,
        nextAttackPowBonus: ts.nextAttackPowBonus || 0,
        mrxExceedBuffPowSpd: ts.mrxExceedBuffPowSpd || 0,
      },
      extraActionsRemaining: p.extraActionsRemaining,
      revertPending: p.revertPending,
      _deusSummoned: !!p._deusSummoned,
      overdrive: p.overdrive.length ? p.overdrive.slice() : [],
      astralCard: p.astralCard,
      _astralPending: p._astralPending,
      fatalityCard: p.fatalityCard || null,
      fatalityState: p.fatalityState || 'none',
      removedCards: Array.isArray(p.removedCards) && p.removedCards.length ? p.removedCards.slice() : [],
      eddiePos: p.eddiePos,
      whirlwindPos: p.whirlwindPos,
      poisoned: !!p.poisoned,
      poisonClouds: Array.isArray(p.poisonClouds) ? p.poisonClouds.slice() : [],
      mines: Array.isArray(p.mines) ? p.mines.slice() : [],
      mooks: Array.isArray(p.mooks) ? p.mooks.slice() : [],
      galsias: Array.isArray(p.galsias) ? p.galsias.map(g => ({ pos: g.pos, buffed: !!g.buffed })) : [],
      greenHealth: p.greenHealth || 0,
      chargedCard: p.chargedCard || null,
      fuhaCards: p.fuhaCards && p.fuhaCards.length ? p.fuhaCards.slice() : [],
      kunai: p.kunai || 0,
      aiObs: [],
      revealedHand: null,
      knownHandKeys: p.knownHandKeys && p.knownHandKeys.length ? p.knownHandKeys.slice() : [],
      excludedHandKeys: p.excludedHandKeys && p.excludedHandKeys.length ? p.excludedHandKeys.slice() : [],
      knownDeckTop: p.knownDeckTop && p.knownDeckTop.length ? p.knownDeckTop.slice() : [],
      publicKnownDeckTop: p.publicKnownDeckTop && p.publicKnownDeckTop.length ? p.publicKnownDeckTop.slice() : [],
      knownDeckBottom: p.knownDeckBottom && p.knownDeckBottom.length ? p.knownDeckBottom.slice() : [],
      tendencies: null,
    };
  }

  static _applyDeterminizedZones(clone, player, override) {
    if (!override) return;
    if (!Array.isArray(override.handKeys) && !Array.isArray(override.deckKeys)) return;
    // Reuse existing card objects from hand+deck to preserve uid stability and avoid allocations.
    const poolByKey = new Map();
    const stash = (arr) => {
      for (let i = 0; i < arr.length; i++) {
        const c = arr[i];
        let bucket = poolByKey.get(c.key);
        if (!bucket) { bucket = []; poolByKey.set(c.key, bucket); }
        bucket.push(c);
      }
    };
    if (Array.isArray(override.handKeys)) stash(player.hand);
    if (Array.isArray(override.deckKeys)) stash(player.deck);

    const takeCard = (key) => {
      const bucket = poolByKey.get(key);
      if (bucket && bucket.length > 0) return bucket.pop();
      return Engine.createCardInstance(player.characterKey, key, () => clone.nextUid());
    };

    if (Array.isArray(override.handKeys)) {
      const nextHand = new Array(override.handKeys.length);
      for (let i = 0; i < override.handKeys.length; i++) nextHand[i] = takeCard(override.handKeys[i]);
      player.hand = nextHand;
    }
    if (Array.isArray(override.deckKeys)) {
      const nextDeck = new Array(override.deckKeys.length);
      for (let i = 0; i < override.deckKeys.length; i++) nextDeck[i] = takeCard(override.deckKeys[i]);
      player.deck = nextDeck;
    }
  }

  /**
   * Fast silent clone of the Engine for headless search (Layer 2 Strike matrix & Layer 3 IS-MCTS).
   * Never runs buildDeck/shuffle, emits zero logs/events/EventBus signals, and optionally injects
   * a sampled determinization `{ opponentId?, handKeys?, deckKeys?, p1?, p2?, rng?, seed? }`.
   */
  cloneForSearch(determinization = null) {
    const clone = Object.create(Engine.prototype);
    clone.silent = true;
    clone.log = [];
    clone.events = [];
    clone._eventSeq = 0;
    clone._fxCursor = 0;
    clone.lastStrikeInfo = null;
    clone.seed = (determinization && determinization.seed != null)
      ? (determinization.seed >>> 0)
      : this.seed;
    clone.rng = (determinization && typeof determinization.rng === 'function')
      ? determinization.rng
      : ((determinization && determinization.seed != null) ? Engine.createRng(determinization.seed) : this.rng);
    clone._nextUid = this._nextUid;
    clone.turn = this.turn;
    clone.roundNum = this.roundNum;
    clone.gameOver = this.gameOver;
    clone.winner = this.winner;
    clone.winReason = this.winReason || null;
    clone.winCardName = this.winCardName || null;
    clone.finishHimEvents = [];
    clone._advantageOrder = null;
    clone._resolvingCards = null;
    clone._reading = this._reading ? { ...this._reading } : null;
    clone.pendingRangeDiscard = this.pendingRangeDiscard
      ? { ...this.pendingRangeDiscard, matchingUids: this.pendingRangeDiscard.matchingUids.slice() }
      : null;
    clone.active = this.active;
    clone.pendingWinner = this.pendingWinner;
    clone.players = {
      p1: Engine._clonePlayerForSearch(this.players.p1),
      p2: Engine._clonePlayerForSearch(this.players.p2),
    };

    if (determinization) {
      if (determinization.p1) Engine._applyDeterminizedZones(clone, clone.players.p1, determinization.p1);
      if (determinization.p2) Engine._applyDeterminizedZones(clone, clone.players.p2, determinization.p2);
      if (Array.isArray(determinization.handKeys) || Array.isArray(determinization.deckKeys)) {
        const targetId = determinization.opponentId || determinization.playerId || this.other(this.active);
        const target = clone.players[targetId];
        if (target) Engine._applyDeterminizedZones(clone, target, determinization);
      }
      if (determinization.shuffleActorDeckFor) {
        const actor = clone.players[determinization.shuffleActorDeckFor];
        if (actor && actor.deck.length > 1) {
          const topCount = actor.knownDeckTop ? actor.knownDeckTop.length : 0;
          const bottomCount = actor.knownDeckBottom ? actor.knownDeckBottom.length : 0;
          const midStart = Math.min(bottomCount, actor.deck.length);
          const midEnd = Math.max(midStart, actor.deck.length - topCount);
          if (midEnd - midStart > 1) {
            const middle = actor.deck.slice(midStart, midEnd);
            shuffle(middle, clone.rng);
            for (let i = 0; i < middle.length; i++) actor.deck[midStart + i] = middle[i];
          }
        }
      }
    }
    return clone;
  }

  /**
   * Reconstruct a silent Engine solely from a canonical Information Set (`getInformationSet`)
   * plus an optional opponent determinization `{ handKeys, deckKeys }`.
   * Guarantees structural Information-Set isolation inside the Web Worker.
   */
  static fromInformationSet(infoSet, determinization = null, opts = {}) {
    if (!infoSet || !infoSet.actor || !infoSet.opponent) {
      throw new Error('Engine.fromInformationSet requires a canonical { actor, opponent } Information Set');
    }
    const seed = (opts.seed != null) ? (opts.seed >>> 0) : ((determinization && determinization.seed != null) ? (determinization.seed >>> 0) : 1);
    const rng = opts.rng || (determinization && typeof determinization.rng === 'function' ? determinization.rng : Engine.createRng(seed));

    const actorId = infoSet.actor.id === 'p2' ? 'p2' : 'p1';
    const oppId = actorId === 'p1' ? 'p2' : 'p1';

    const e = Object.create(Engine.prototype);
    e.silent = true;
    e.log = [];
    e.events = [];
    e._eventSeq = 0;
    e._fxCursor = 0;
    e.lastStrikeInfo = null;
    e.seed = seed;
    e.rng = rng;
    let maxUidNum = 0;
    const scanUid = (u) => {
      if (typeof u !== 'string') return;
      const m = /^c(\d+)$/.exec(u);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxUidNum) maxUidNum = n;
      }
    };
    const scanUidList = (arr) => {
      if (!Array.isArray(arr)) return;
      for (const u of arr) scanUid(u);
    };
    scanUidList(infoSet.actor.handUids);
    scanUidList(infoSet.actor.gaugeUids);
    scanUidList(infoSet.actor.discardUids);
    scanUidList(infoSet.actor.overdriveUids);
    scanUid(infoSet.actor.chargedCardUid);
    if (Array.isArray(infoSet.actor.boostEntries)) {
      for (const be of infoSet.actor.boostEntries) scanUid(be && be.uid);
    }
    if (Array.isArray(infoSet.opponent.boostEntries)) {
      for (const be of infoSet.opponent.boostEntries) scanUid(be && be.uid);
    }
    e._nextUid = maxUidNum + 1;
    e.turn = infoSet.turnNumber || 1;
    e.roundNum = 0;
    e.gameOver = false;
    e.winner = null;
    e.winReason = null;
    e.winCardName = null;
    e.finishHimEvents = [];
    e._advantageOrder = null;
    e._resolvingCards = null;
    e._reading = null;
    e.pendingRangeDiscard = null;
    e.active = infoSet.activePlayer === 'opponent' ? oppId : actorId;
    e.pendingWinner = null;

    const buildPlayerFromSnapshot = (snap, pid, isActorSide, det) => {
      const char = CHARACTERS[snap.characterKey];
      const p = makePlayer(pid, char ? char.name : snap.characterKey, snap.characterKey, snap.pos, false);
      p.life = snap.life;
      p.maxLife = snap.maxLife || 30;
      p.exceeded = !!snap.exceeded;
      p.reshuffleUsed = !!snap.reshuffleUsed;
      p.advantage = !!snap.advantage;
      p.extraActionsRemaining = snap.extraActionsRemaining || 0;
      p.eddiePos = snap.eddiePos != null ? snap.eddiePos : null;
      p.whirlwindPos = snap.whirlwindPos != null ? snap.whirlwindPos : null;
      p.poisoned = !!snap.poisoned;
      p.poisonClouds = Array.isArray(snap.poisonClouds) ? snap.poisonClouds.slice() : [];
      p.mines = Array.isArray(snap.mines) ? snap.mines.slice() : [];
      p.mooks = Array.isArray(snap.mooks) ? snap.mooks.slice() : [];
      p.galsias = Array.isArray(snap.galsias) ? snap.galsias.map(g => ({ pos: g.pos, buffed: !!g.buffed })) : [];
      p.greenHealth = snap.greenHealth || 0;
      p.revertPending = !!snap.revertPending;
      p._deusSummoned = !!snap.deusSummoned;
      if (snap.strikeFocusActive) {
        p.strikeState.focusActive = true;
      }
      if (isActorSide) {
        p.turnState.canceledThisTurn = !!snap.canceledThisTurn;
        p.turnState.actionStrikeThisTurn = !!snap.actionStrikeThisTurn;
        p.turnState.hadAdvantageThisTurn = !!snap.hadAdvantageThisTurn;
        p.turnState.fangRetreatUsedThisTurn = !!snap.fangRetreatUsedThisTurn;
        p.turnState.scorpionPullDrawUsedThisTurn = !!snap.scorpionPullDrawUsedThisTurn;
        p.turnState.forceEdgeInnateBonusThisTurn = !!snap.forceEdgeInnateBonusThisTurn;
        p.turnState.guyPassThroughTriggered = !!snap.guyPassThroughTriggered;
        p.turnState.firstCancelThisTurn = snap.firstCancelThisTurn !== undefined ? !!snap.firstCancelThisTurn : true;
        p.turnState.exceedAtEndOfTurn = !!snap.exceedAtEndOfTurn;
        p.turnState.forcedStrikeCardKey = snap.forcedStrikeCardKey || null;
        p.turnState.forcedWildSwing = !!snap.forcedWildSwing;
        p.turnState.forcedFaceUp = !!snap.forcedFaceUp;
        p.turnState.nextAttackPowBonus = snap.nextAttackPowBonus || 0;
        p.turnState.mrxExceedBuffPowSpd = snap.mrxExceedBuffPowSpd || 0;
      }
      const uidAt = (uids, idx) => (Array.isArray(uids) && typeof uids[idx] === 'string' && uids[idx]) ? () => uids[idx] : () => e.nextUid();
      p.gauge = (snap.gaugeKeys || []).map((k, idx) => Engine.createCardInstance(snap.characterKey, k, isActorSide ? uidAt(snap.gaugeUids, idx) : () => e.nextUid()));
      p.discard = (snap.discardKeys || []).map((k, idx) => Engine.createCardInstance(snap.characterKey, k, isActorSide ? uidAt(snap.discardUids, idx) : () => e.nextUid()));
      p.overdrive = (snap.overdriveKeys || []).map((k, idx) => Engine.createCardInstance(snap.characterKey, k, isActorSide ? uidAt(snap.overdriveUids, idx) : () => e.nextUid()));
      p.sealedCards = (snap.sealedKeys || []).map(k => Engine.createCardInstance(snap.characterKey, k, () => e.nextUid()));
      p.fuhaCards = (snap.fuhaKeys || []).map(k => Engine.createCardInstance(snap.characterKey, k, () => e.nextUid()));
      p.kunai = snap.kunai || 0;

      const charKeyForOwner = (ownerId) => {
        if (ownerId && ownerId !== pid) {
          return ownerId === actorId ? infoSet.actor.characterKey : infoSet.opponent.characterKey;
        }
        return snap.characterKey;
      };
      if (Array.isArray(snap.boostEntries) && snap.boostEntries.length > 0) {
        p.boostsInPlay = snap.boostEntries.map(be => {
          const ownerId = be.ownerId || pid;
          const entry = {
            card: Engine.createCardInstance(charKeyForOwner(ownerId), be.key, (typeof be.uid === 'string' && be.uid) ? () => be.uid : () => e.nextUid()),
            ownerId,
          };
          if (be._sustainOnce) entry._sustainOnce = true;
          if (be.turnsUntilExpire != null) entry.turnsUntilExpire = be.turnsUntilExpire;
          if (be._skipNextExpiryCheck) entry._skipNextExpiryCheck = true;
          if (be.turnsUntilStartExpire != null) entry.turnsUntilStartExpire = be.turnsUntilStartExpire;
          return entry;
        });
      } else {
        const otherId = pid === actorId ? oppId : actorId;
        const otherCharKey = pid === actorId ? infoSet.opponent.characterKey : infoSet.actor.characterKey;
        p.boostsInPlay = (snap.boostKeys || []).map(k => {
          const isOwn = Engine._getCardDefMap(snap.characterKey).has(k);
          return {
            card: Engine.createCardInstance(isOwn ? snap.characterKey : otherCharKey, k, () => e.nextUid()),
            ownerId: isOwn ? pid : otherId,
          };
        });
      }

      const astralDef = char && char.specials ? char.specials.find(c => c.isAstral) : null;
      if (astralDef && (snap.astralState === 'out_of_play' || snap.astralState === 'pending')) {
        p.astralCard = cloneCard(astralDef, 'astral_' + pid);
        p._astralPending = snap.astralState === 'pending';
      } else {
        p.astralCard = null;
        p._astralPending = false;
      }

      const fatalityDef = char && char.specials ? char.specials.find(c => c.isFatality) : null;
      p.removedCards = (snap.removedKeys || []).map(k => Engine.createCardInstance(snap.characterKey, k, () => e.nextUid()));
      if (fatalityDef) {
        if (snap.fatalityState === 'set_aside' || (!snap.fatalityState && !p.exceeded)) {
          p.fatalityCard = cloneCard(fatalityDef, 'fatality_' + pid);
          p.fatalityState = 'set_aside';
        } else if (snap.fatalityState === 'in_hand') {
          p.fatalityCard = null;
          p.fatalityState = 'in_hand';
        } else if (snap.fatalityState === 'removed') {
          p.fatalityCard = null;
          p.fatalityState = 'removed';
        } else {
          p.fatalityCard = cloneCard(fatalityDef, 'fatality_' + pid);
          p.fatalityState = 'set_aside';
        }
      }

      p.knownDeckTop = Array.isArray(snap.knownDeckTop) ? snap.knownDeckTop.slice() : [];
      p.publicKnownDeckTop = isActorSide ? [] : (Array.isArray(snap.knownDeckTop) ? snap.knownDeckTop.slice() : []);
      p.knownDeckBottom = Array.isArray(snap.knownDeckBottom) ? snap.knownDeckBottom.slice() : [];
      p.knownHandKeys = Array.isArray(snap.knownHandKeys) ? snap.knownHandKeys.slice() : [];
      p.excludedHandKeys = Array.isArray(snap.excludedHandKeys) ? snap.excludedHandKeys.slice() : [];

      if (isActorSide) {
        p.hand = (snap.handKeys || []).map((k, idx) => Engine.createCardInstance(snap.characterKey, k, uidAt(snap.handUids, idx)));
        p.chargedCard = snap.chargedCardKey ? Engine.createCardInstance(snap.characterKey, snap.chargedCardKey, (typeof snap.chargedCardUid === 'string' && snap.chargedCardUid) ? () => snap.chargedCardUid : () => e.nextUid()) : null;
        let deckKeys = [];
        if (det && Array.isArray(det.deckKeys)) {
          deckKeys = det.deckKeys.slice();
        } else if (Array.isArray(snap.deckRemainingKeys) && snap.deckRemainingKeys.length > 0) {
          deckKeys = snap.deckRemainingKeys.slice();
        } else if (Array.isArray(snap.deckRemainingCounts)) {
          for (const [k, cnt] of snap.deckRemainingCounts) {
            for (let i = 0; i < cnt; i++) deckKeys.push(k);
          }
        }
        // Respect knownDeckBottom (index 0..) and knownDeckTop (end.., popped by draw()).
        if (!det || !Array.isArray(det.deckKeys)) {
          const pool = deckKeys.slice();
          const takeFromPool = (key) => {
            const idx = pool.indexOf(key);
            if (idx !== -1) { pool.splice(idx, 1); return key; }
            return null;
          };
          const bottom = p.knownDeckBottom.map(takeFromPool).filter(Boolean);
          const top = p.knownDeckTop.map(takeFromPool).filter(Boolean);
          shuffle(pool, rng);
          deckKeys = [...bottom, ...pool, ...top];
        }
        p.deck = deckKeys.map(k => Engine.createCardInstance(snap.characterKey, k, () => e.nextUid()));
      } else if (det && Array.isArray(det.handKeys) && Array.isArray(det.deckKeys)) {
        p.hand = det.handKeys.map(k => Engine.createCardInstance(snap.characterKey, k, () => e.nextUid()));
        p.deck = det.deckKeys.map(k => Engine.createCardInstance(snap.characterKey, k, () => e.nextUid()));
        if (snap.hasChargedCard) {
          if (det.chargedCardKey) {
            p.chargedCard = Engine.createCardInstance(snap.characterKey, det.chargedCardKey, () => e.nextUid());
          } else if (p.deck.length > 0) {
            p.chargedCard = p.deck.pop();
          } else {
            const fallbackPool = buildDeck(snap.characterKey, () => e.nextUid());
            p.chargedCard = fallbackPool[0] || null;
          }
        }
      } else {
        // Construct remaining unseen deck+hand pool strictly from public zones (zero info leak).
        const fullDeck = buildDeck(snap.characterKey, () => e.nextUid());
        if (astralDef && snap.astralState === 'in_hand') {
          fullDeck.push(cloneCard(astralDef, 'astral_' + pid));
        }
        if (fatalityDef && snap.fatalityState === 'in_hand') {
          fullDeck.push(cloneCard(fatalityDef, 'fatality_' + pid));
        }
        const removeKey = (arr, k) => {
          const idx = arr.findIndex(c => c.key === k);
          if (idx !== -1) arr.splice(idx, 1);
        };
        for (const k of (snap.gaugeKeys || [])) removeKey(fullDeck, k);
        for (const k of (snap.discardKeys || [])) removeKey(fullDeck, k);
        if (Array.isArray(snap.boostEntries) && snap.boostEntries.length > 0) {
          for (const be of snap.boostEntries) {
            if (be && be.key && (!be.ownerId || be.ownerId === pid)) removeKey(fullDeck, be.key);
          }
        } else {
          for (const k of (snap.boostKeys || [])) removeKey(fullDeck, k);
        }
        const otherSnap = pid === actorId ? infoSet.opponent : infoSet.actor;
        if (otherSnap && Array.isArray(otherSnap.boostEntries)) {
          for (const be of otherSnap.boostEntries) {
            if (be && be.key && be.ownerId === pid) removeKey(fullDeck, be.key);
          }
        }
        for (const k of (snap.overdriveKeys || [])) removeKey(fullDeck, k);
        for (const k of (snap.sealedKeys || [])) removeKey(fullDeck, k);
        for (const k of (snap.fuhaKeys || [])) removeKey(fullDeck, k);

        const handCards = [];
        const handTarget = snap.handCount || 0;
        if (det && Array.isArray(det.handKeys)) {
          for (const k of det.handKeys) {
            const idx = fullDeck.findIndex(c => c.key === k);
            if (idx !== -1) handCards.push(fullDeck.splice(idx, 1)[0]);
            else handCards.push(Engine.createCardInstance(snap.characterKey, k, () => e.nextUid()));
          }
        } else {
          for (const k of p.knownHandKeys) {
            if (handCards.length >= handTarget) break;
            const idx = fullDeck.findIndex(c => c.key === k);
            if (idx !== -1) handCards.push(fullDeck.splice(idx, 1)[0]);
            else if (snap.characterKey === 'happychaos' && k === 'hc_deus_ex_machina') {
              handCards.push(Engine.createCardInstance(snap.characterKey, k, () => e.nextUid()));
            }
          }
          if (snap.characterKey === 'happychaos' && snap.deusSummoned && handCards.length < handTarget && !handCards.some(c => c.key === 'hc_deus_ex_machina')) {
            handCards.push(Engine.createCardInstance(snap.characterKey, 'hc_deus_ex_machina', () => e.nextUid()));
          }
        }
        const bottomCards = [];
        for (const k of p.knownDeckBottom) {
          const idx = fullDeck.findIndex(c => c.key === k);
          if (idx !== -1) bottomCards.push(fullDeck.splice(idx, 1)[0]);
        }
        const topCards = [];
        for (const k of p.knownDeckTop) {
          const idx = fullDeck.findIndex(c => c.key === k);
          if (idx !== -1) topCards.push(fullDeck.splice(idx, 1)[0]);
        }
        shuffle(fullDeck, rng);
        if (snap.hasChargedCard) {
          if (det && det.chargedCardKey) {
            const cIdx = fullDeck.findIndex(c => c.key === det.chargedCardKey);
            p.chargedCard = cIdx !== -1
              ? fullDeck.splice(cIdx, 1)[0]
              : Engine.createCardInstance(snap.characterKey, det.chargedCardKey, () => e.nextUid());
          } else if (fullDeck.length > 0) {
            p.chargedCard = fullDeck.pop();
          }
        }
        if (!det || !Array.isArray(det.handKeys)) {
          while (handCards.length < handTarget && fullDeck.length > 0) {
            handCards.push(fullDeck.pop());
          }
        }
        p.hand = handCards;
        p.deck = [...bottomCards, ...fullDeck, ...topCards];
      }
      return p;
    };

    const actorDet = determinization && determinization.actor ? determinization.actor : null;
    const oppDet = determinization
      ? (determinization.opponent || (Array.isArray(determinization.handKeys) ? determinization : null))
      : null;

    e.players = {
      [actorId]: buildPlayerFromSnapshot(infoSet.actor, actorId, true, actorDet),
      [oppId]: buildPlayerFromSnapshot(infoSet.opponent, oppId, false, oppDet),
    };
    return e;
  }

  // ---------- Pure Neutral Legality & Step Transitions (Rules Oracle) ----------

  _resolveForceUidsForNeutral(player, need, action, excludeUids = null, opts = {}) {
    if (need <= 0) return [];
    const excluded = excludeUids == null
      ? null
      : (excludeUids instanceof Set ? excludeUids : (Array.isArray(excludeUids) ? new Set(excludeUids) : new Set([excludeUids])));

    const validateUids = (uids) => {
      if (!Array.isArray(uids) || uids.length === 0) return null;
      const seen = new Set();
      const valid = [];
      for (const u of uids) {
        if (seen.has(u)) continue;
        if (excluded && excluded.has(u)) continue;
        if (!this.findCardInHandOrGauge(player, u)) continue;
        seen.add(u);
        valid.push(u);
      }
      return this.sumForceValue(player, valid) >= need ? valid : null;
    };

    if (action && Array.isArray(action.forceUids)) {
      return validateUids(action.forceUids);
    }

    if (action && Array.isArray(action.forceCardKeys)) {
      const used = new Set(excluded || []);
      const resolved = [];
      for (const entry of action.forceCardKeys) {
        const key = typeof entry === 'string' ? entry : (entry && entry.key);
        const preferredZone = typeof entry === 'object' && entry ? entry.zone : null;
        if (!key) continue;
        let match = null;
        if (preferredZone === 'gauge') {
          match = player.gauge.find(c => c.key === key && !used.has(c.uid))
            || player.hand.find(c => c.key === key && !used.has(c.uid));
        } else {
          match = player.hand.find(c => c.key === key && !used.has(c.uid))
            || player.gauge.find(c => c.key === key && !used.has(c.uid));
        }
        if (match) {
          used.add(match.uid);
          resolved.push(match.uid);
        }
      }
      return this.sumForceValue(player, resolved) >= need ? resolved : null;
    }

    if (opts && typeof opts.chooseForcePayment === 'function') {
      const opp = this.P(this.other(player.id));
      const picked = opts.chooseForcePayment(this, player, opp, need, excludeUids, opts);
      const checked = validateUids(picked);
      if (checked) return checked;
    }

    return this.pickExactForceCards(player, need, excluded);
  }

  /**
   * Enumerate all legal neutral actions for `playerId` from the current Engine state.
   * Covers all 41 fighters' movement caps, Force affordability, Boosts, Change Cards,
   * Exceed, Character Actions, Burst Actions, Prepare, Reshuffle, and Strike.
   */
  getLegalNeutralActions(playerId, opts = {}) {
    if (this.gameOver || this.winner) return [];
    const player = this.P(playerId);
    const opp = this.P(this.other(playerId));
    if (!player || !opp) return [];

    const actions = [{ type: 'strike' }];

    // 1. Paid Move actions (deduplicated by reachable targetSpace, minimum Force)
    const totalForce = this.sumForceValue(player, [...player.hand, ...player.gauge].map(c => c.uid));
    if (totalForce > 0) {
      const byTarget = new Map();
      const maxAdv = this.maxUsefulSpaces(player, opp, 'advance');
      for (let s = 1; s <= maxAdv; s++) {
        const sim = this.simulateAdvance(player.pos, opp.pos, s, player);
        if (sim.pos === player.pos || sim.pos === opp.pos) continue;
        const tw = this.paidMoveCostWithTailwind(player, opp, 'advance', s);
        const effForce = tw.force;
        if (effForce <= 0 || effForce > totalForce) continue;
        if (!this.canPayForce(player, effForce)) continue;
        const crossed = (player.pos < opp.pos && sim.pos > opp.pos) || (player.pos > opp.pos && sim.pos < opp.pos);
        const existing = byTarget.get(sim.pos);
        if (!existing || effForce < existing.forceCost) {
          byTarget.set(sim.pos, {
            type: 'move',
            targetSpace: sim.pos,
            direction: 'advance',
            steps: s,
            forceCost: effForce,
            crossedOpponent: crossed,
          });
        }
      }
      const maxRet = this.maxUsefulSpaces(player, opp, 'retreat');
      const retDir = player.pos <= opp.pos ? -1 : 1;
      for (let s = 1; s <= maxRet; s++) {
        const targetPos = this.clampPos(player.pos + retDir * s);
        const rawForce = Math.abs(targetPos - player.pos);
        const tw = this.paidMoveCostWithTailwind(player, opp, 'retreat', s);
        const force = rawForce > 0 ? tw.force : 0;
        if (targetPos === player.pos || targetPos === opp.pos) continue;
        if (force <= 0 || force > totalForce) continue;
        if (!this.canPayForce(player, force)) continue;
        const existing = byTarget.get(targetPos);
        if (!existing || force < existing.forceCost) {
          byTarget.set(targetPos, {
            type: 'move',
            targetSpace: targetPos,
            direction: 'retreat',
            steps: s,
            forceCost: force,
            crossedOpponent: false,
          });
        }
      }
      for (const act of byTarget.values()) actions.push(act);
    }

    // 2. Playable Boost cards in hand (deduplicated by cardKey; Fatalities cannot be Boosted)
    const seenBoostKeys = new Set();
    for (const card of player.hand) {
      if (!card.boost || this.isFatalityCard(card) || seenBoostKeys.has(card.key)) continue;
      const forceCost = this.cardBoostForce(card);
      if (!this.canPayForce(player, forceCost, card.uid)) continue;
      seenBoostKeys.add(card.key);
      actions.push({
        type: 'boost',
        cardKey: card.key,
        uid: card.uid,
        forceCost,
        cancelable: !!card.boost.cancelable,
        choiceKind: (card.boost.choice && card.boost.choice.kind) || null,
      });
    }

    // 3. Prepare
    actions.push({ type: 'prepare' });

    // 4. Change Cards (canonical spend counts 1..min(maxChangeCardsCount, spendable hand+gauge))
    const totalCards = player.hand.filter(c => this.canSpendForForce(c)).length + player.gauge.filter(c => this.canSpendForForce(c)).length;
    const maxChange = Math.min(opts.maxChangeCardsCount || 4, totalCards);
    for (let count = 1; count <= maxChange; count++) {
      actions.push({ type: 'changecards', count });
    }

    // 5. Exceed
    if (this.canExceed(player)) {
      actions.push({ type: 'exceed', gaugeCost: this.exceedCostFor(player) });
    }

    // 6. Character Innate / Exceed Action
    const char = CHARACTERS[player.characterKey];
    if (char && char.action && !(char.action.normalOnly && player.exceeded)) {
      const actionCost = this.actionForceCostFor(player);
      const canAfford = actionCost === 0 || this.canPayForce(player, actionCost);
      if (canAfford) {
        if (char.action.needsHandToGaugeChoice) {
          const maxH2G = char.action.maxHandToGauge ? char.action.maxHandToGauge(player) : 1;
          if (player.hand.length > 0 && maxH2G > 0) {
            actions.push({
              type: 'action',
              forceCost: actionCost,
              needsHandToGaugeChoice: true,
              maxHandToGauge: Math.min(maxH2G, player.hand.length),
            });
          }
        } else if (char.action.needsHandToChargeChoice) {
          if (!player.chargedCard && player.hand.length > 0) {
            actions.push({
              type: 'action',
              forceCost: actionCost,
              needsHandToChargeChoice: true,
            });
          }
        } else if (char.action.needsHandToFuhaChoice) {
          if ((player.fuhaCards || []).length < 3 && player.hand.length > 0) {
            actions.push({
              type: 'action',
              forceCost: actionCost,
              needsHandToFuhaChoice: true,
            });
          }
        } else if (char.action.needsAdvanceSteps) {
          for (const st of char.action.needsAdvanceSteps) {
            actions.push({ type: 'action', steps: st, forceCost: actionCost });
          }
        } else if (char.action.needsAdjacentSpace) {
          const adj = this.getAdjacentEmptySpaces(player, opp);
          for (const sp of adj) {
            actions.push({ type: 'action', targetSpace: sp, forceCost: actionCost });
          }
        } else if (char.action.needsGalsiaAction) {
          if (Array.isArray(player.galsias) && player.galsias.some(g => !g.buffed)) {
            actions.push({ type: 'action', galsiaAction: 'upgrade', forceCost: actionCost });
          }
          const maxR = player.exceeded ? 4 : 3;
          const valid = this.getValidGalsiaSpaces(player, opp, 1, maxR);
          valid.sort((a, b) => Math.abs(a - opp.pos) - Math.abs(b - opp.pos));
          for (const sp of valid.slice(0, 2)) {
            actions.push({ type: 'action', targetSpace: sp, forceCost: actionCost });
          }
        } else if (char.action.needsDirection) {
          actions.push({ type: 'action', direction: 'advance', forceCost: actionCost });
          actions.push({ type: 'action', direction: 'retreat', forceCost: actionCost });
        } else {
          actions.push({
            type: 'action',
            forceCost: actionCost,
            needsDeckLook: char.action.needsDeckLook || 0,
          });
        }
      }
    }

    // 7. Burst Actions from active Continuous Boosts (e.g., Axl's One Vision)
    for (const b of player.boostsInPlay) {
      if (b.card && b.card.boost && b.card.boost.grantsBurstAction) {
        actions.push({
          type: 'burst',
          boostUid: b.card.uid,
          cardKey: b.card.key,
          extraActions: b.card.boost.grantsBurstAction.extraActions || 1,
        });
      }
    }

    // 7b. Opponent-discardable Continuous Boosts (e.g., Faust's Love: oppSpendForceToDiscard)
    for (const list of [opp.boostsInPlay, player.boostsInPlay]) {
      for (const b of list) {
        if (b.card && b.card.boost && b.card.boost.oppSpendForceToDiscard && b.ownerId !== player.id) {
          const cost = b.card.boost.oppSpendForceToDiscard;
          if (this.canPayForce(player, cost)) {
            actions.push({
              type: 'discard_opp_boost',
              boostUid: b.card.uid,
              cardKey: b.card.key,
              cardName: b.card.name,
              forceCost: cost,
            });
          }
        }
      }
    }

    // 8. Manual Reshuffle (once per game)
    if (!player.reshuffleUsed) {
      actions.push({ type: 'reshuffle' });
    }

    return actions;
  }

  /**
   * Pure end-of-turn transition after any non-Strike neutral action:
   * Boost expiry -> endOfTurnDraw (Astral Heat / Hakumen / Nagoriyuki / Deck-Out)
   * -> discard-to-max-hand -> revertOnNonStrikeTurn -> extraActionsRemaining ->
   * Advantage -> turn handoff (beginTurn + start-of-turn expiry + Overdrive tick).
   */
  finishNonStrikeTurn(playerId, opts = {}) {
    const player = this.P(playerId);
    const opp = this.P(this.other(playerId));
    const maxHand = this.getMaxHandSize(player.characterKey);

    this.checkBoostExpiry(player);
    let eotDrawOpts = opts;
    if (CHARACTERS[player.characterKey] && CHARACTERS[player.characterKey].endOfTurnDrawChoice && player.exceeded &&
        !(player.turnState && player.turnState.skipDrawStep) && !player._astralPending &&
        opts && typeof opts.chooseDanEotDraw === 'function') {
      const picked = opts.chooseDanEotDraw(this, player, opp);
      if (picked && typeof picked === 'object') eotDrawOpts = { ...opts, ...picked };
    }
    this.endOfTurnDraw(player, eotDrawOpts);
    if (this.gameOver || this.winner) {
      return { nextActive: null, sameTurnContinue: false, gameOver: true, winner: this.winner };
    }

    if (player.hand.length > maxHand) {
      if (Array.isArray(opts.discardUids)) {
        for (const uid of opts.discardUids) {
          if (player.hand.length <= maxHand) break;
          this.discardFromHand(player, uid);
        }
      }
      if (player.hand.length > maxHand && typeof opts.chooseDiscardToMaxHand === 'function') {
        opts.chooseDiscardToMaxHand(this, player, opp);
      }
      while (player.hand.length > maxHand) {
        // Deterministic lowest-value fallback if no custom discard selector was supplied.
        // Fatalities can never be discarded by any effect, including hand-size limit.
        let worstIdx = -1;
        let worstScore = Infinity;
        for (let i = 0; i < player.hand.length; i++) {
          const c = player.hand[i];
          if (this.isFatalityCard(c)) continue;
          const sc = (c.pow || 0) + (c.spd || 0) * 0.25 + (c.type === 'ultra' ? 2 : 0);
          if (sc < worstScore) { worstScore = sc; worstIdx = i; }
        }
        if (worstIdx === -1) break;
        const victim = player.hand[worstIdx];
        if (!victim || !this.discardFromHand(player, victim.uid)) break;
      }
    }

    const char = CHARACTERS[player.characterKey];
    if (char && char.revertOnNonStrikeTurn && player.exceeded && !player.turnState.strikeThisTurn) {
      this.doRevert(player);
    }

    if (player.extraActionsRemaining > 0) {
      player.extraActionsRemaining -= 1;
      this.checkStartOfTurnExpiry(player);
      return { nextActive: playerId, sameTurnContinue: true, gameOver: this.gameOver, winner: this.winner };
    }

    this.tickEndOfTurnPoison(player);

    if (player.advantage) {
      player.advantage = false;
      if (player.turnState) player.turnState.hadAdvantageThisTurn = true;
      this.checkStartOfTurnExpiry(player);
      return { nextActive: playerId, sameTurnContinue: true, gameOver: this.gameOver, winner: this.winner };
    }

    this.clearAdvantage();
    const nextId = this.other(playerId);
    this.beginTurn(nextId);
    const nextPlayer = this.P(nextId);
    const nextOpp = this.P(playerId);
    this.checkStartOfTurnExpiry(nextPlayer);
    const tick = this.beginOverdriveTick(nextPlayer);
    if (tick) {
      const choiceKey = tick.options
        ? (typeof opts.chooseOverdrive === 'function'
            ? opts.chooseOverdrive(this, nextPlayer, nextOpp, tick.options)
            : (tick.options[0] ? tick.options[0].key : null))
        : null;
      this.resolveOverdriveEffect(nextPlayer, nextOpp, choiceKey, tick.card);
    }
    return { nextActive: nextId, sameTurnContinue: false, gameOver: this.gameOver, winner: this.winner };
  }

  /**
   * Pure headless neutral action transition on Engine (no UI / DOM dependencies).
   * Handles Move (including 1D pass-through), Boost (including deck_look, pendingRangeDiscard,
   * bonusAction, and Season 4 Cancel + onCancel hooks), Prepare, Change Cards, Exceed,
   * Character Actions, Burst Actions, Reshuffle, and Strike initiation handoff.
   */
  applyNeutralStep(playerId, action, opts = {}) {
    if (this.gameOver || this.winner) {
      return { ok: false, reason: 'game_over', gameOver: true, winner: this.winner };
    }
    if (!opts.ignoreActiveCheck && playerId !== this.active) {
      return { ok: false, reason: 'not_active_player', nextActive: this.active, gameOver: false, winner: null };
    }
    if (!action || !action.type) {
      return { ok: false, reason: 'missing_action', nextActive: this.active, gameOver: false, winner: null };
    }

    const player = this.P(playerId);
    const opp = this.P(this.other(playerId));
    const char = CHARACTERS[player.characterKey];

    const resolvePendingRangeDiscard = () => {
      const pending = this.pendingRangeDiscard;
      if (!pending) return;
      const targetPlayer = this.P(pending.playerId);
      const matchingCards = pending.matchingUids.map(u => targetPlayer.hand.find(c => c.uid === u)).filter(Boolean);
      let chosenUid = null;
      if (matchingCards.length > 0) {
        if (typeof opts.choosePendingRangeDiscard === 'function') {
          chosenUid = opts.choosePendingRangeDiscard(this, targetPlayer, matchingCards);
        } else {
          chosenUid = matchingCards[0].uid;
        }
      }
      if (chosenUid) this.resolvePendingRangeDiscard(chosenUid);
      else this.pendingRangeDiscard = null;
    };

    const runHandToGauge = (uidsOverride = null) => {
      const maxH2G = (char && char.action && char.action.maxHandToGauge) ? char.action.maxHandToGauge(player) : 1;
      let chosenUids = Array.isArray(uidsOverride) ? uidsOverride.slice(0, maxH2G) : null;
      if (!chosenUids && Array.isArray(action.handToGaugeKeys)) {
        const used = new Set();
        chosenUids = [];
        for (const k of action.handToGaugeKeys) {
          if (chosenUids.length >= maxH2G) break;
          const match = player.hand.find(c => c.key === k && !used.has(c.uid));
          if (match) { used.add(match.uid); chosenUids.push(match.uid); }
        }
      }
      if (!chosenUids && typeof opts.chooseHandToGaugeUids === 'function') {
        const count = typeof opts.chooseHandToGaugeCount === 'function'
          ? opts.chooseHandToGaugeCount(this, player, opp, maxH2G)
          : Math.min(maxH2G, player.hand.length);
        chosenUids = count > 0 ? opts.chooseHandToGaugeUids(this, player, opp, count) : [];
      }
      if (!chosenUids) {
        const count = Math.min(action.count || maxH2G, player.hand.length);
        chosenUids = player.hand.slice(0, count).map(c => c.uid);
      }
      if (chosenUids.length === 0) return { ok: false, reason: 'no_cards_for_hand_to_gauge' };
      this.startRound();
      let moved = 0;
      for (const uid of chosenUids) {
        const idx = player.hand.findIndex(c => c.uid === uid);
        if (idx === -1) continue;
        const [card] = player.hand.splice(idx, 1);
        player.gauge.push(card);
        this.consumeKnownHandKey(player, card.key);
        moved++;
      }
      if (moved > 0) this.draw(player, moved);
      const end = this.finishNonStrikeTurn(playerId, opts);
      return { ok: true, type: action.type, needsStrike: false, freeCritical: false, canceled: false, ...end };
    };

    if (action.type === 'strike') {
      return {
        ok: true,
        type: 'strike',
        needsStrike: true,
        freeCritical: false,
        canceled: false,
        sameTurnContinue: false,
        nextActive: playerId,
        gameOver: this.gameOver,
        winner: this.winner,
      };
    }

    if (action.type === 'prepare') {
      this.startRound();
      this.draw(player, 1);
      if (this.usesWhirlwind(player) && !this.gameOver) {
        const defaultWd = player.whirlwindPos != null && player.whirlwindPos !== opp.pos && Math.abs(player.whirlwindPos - player.pos) <= 2
          ? (player.exceeded ? 'move_2' : 'move_1')
          : 'place_ahead';
        const wd = action.windDraft != null
          ? action.windDraft
          : (typeof opts.chooseWindDraft === 'function' ? opts.chooseWindDraft(this, player, opp) : defaultWd);
        this.applyWindDraft(player, opp, wd);
      }
      this.recordObservation(player, {
        type: 'prepare',
        handAfter: player.hand.length,
        deckAfter: player.deck.length,
      });
      const end = this.finishNonStrikeTurn(playerId, opts);
      return { ok: true, type: 'prepare', needsStrike: false, freeCritical: false, canceled: false, ...end };
    }

    if (action.type === 'reshuffle') {
      if (player.reshuffleUsed) return { ok: false, reason: 'reshuffle_already_used' };
      this.startRound();
      this.manualReshuffle(player);
      const end = this.finishNonStrikeTurn(playerId, opts);
      return { ok: true, type: 'reshuffle', needsStrike: false, freeCritical: false, canceled: false, ...end };
    }

    if (action.type === 'exceed') {
      if (!this.canExceed(player)) return { ok: false, reason: 'cannot_exceed' };
      this.startRound();
      const res = this.doExceed(player, {
        deferHandToGauge: true,
        exceedMoveDir: action.exceedMoveDir,
        exceedRetreatSteps: action.exceedRetreatSteps,
      });
      if (this.usesWhirlwind(player) && !this.gameOver) {
        const exW = action.exceedWhirlwind !== undefined
          ? action.exceedWhirlwind
          : (typeof opts.chooseExceedWhirlwind === 'function'
            ? opts.chooseExceedWhirlwind(this, player, opp)
            : { kind: 'place', space: this.clampPos(player.pos + (opp.pos >= player.pos ? 1 : -1)) });
        this.applyExceedWhirlwind(player, opp, exW);
      }
      if (res.mayHandToGauge && player.hand.length > 0) {
        let pickUid = action.handToGaugeUid || null;
        if (!pickUid && action.handToGaugeKey) {
          const found = player.hand.find(c => c.key === action.handToGaugeKey);
          if (found) pickUid = found.uid;
        }
        if (!pickUid && action.handToGaugeUid !== null && action.handToGaugeKey !== null && typeof opts.chooseExceedHandToGaugeUid === 'function') {
          pickUid = opts.chooseExceedHandToGaugeUid(this, player, opp);
        }
        if (pickUid) {
          const idx = player.hand.findIndex(c => c.uid === pickUid);
          if (idx !== -1) {
            const [card] = player.hand.splice(idx, 1);
            player.gauge.push(card);
            this.consumeKnownHandKey(player, card.key);
          }
        }
      }
      if (res.mayStrike) {
        const wantsStrike = typeof action.followUpStrike === 'boolean'
          ? action.followUpStrike
          : (typeof opts.wantsExceedFollowupStrike === 'function' ? !!opts.wantsExceedFollowupStrike(this, player, opp) : false);
        if (wantsStrike) {
          return {
            ok: true,
            type: 'exceed',
            needsStrike: true,
            freeCritical: false,
            canceled: false,
            sameTurnContinue: false,
            nextActive: playerId,
            gameOver: this.gameOver,
            winner: this.winner,
          };
        }
      }
      if (res.mayDiscardToFuha > 0 && player.discard.length > 0) {
        const uids = Array.isArray(action.fuhaDiscardUids)
          ? action.fuhaDiscardUids
          : (typeof opts.chooseExceedDiscardToFuhaUids === 'function' ? opts.chooseExceedDiscardToFuhaUids(this, player, opp, res.mayDiscardToFuha) : null);
        this.addDiscardCardsToFuha(player, uids);
      }
      if (res.mayAction && player.hand.length > 0) {
        if (char && char.action && char.action.needsHandToChargeChoice) {
          const wantsCharge = typeof action.followUpAction === 'boolean' ? action.followUpAction : true;
          if (wantsCharge && !player.chargedCard) {
            let pickUid = action.chargeUid || null;
            const cKey = action.chargeCardKey || action.chargeKey || null;
            if (!pickUid && cKey) {
              const found = player.hand.find(c => c.key === cKey);
              if (found) pickUid = found.uid;
            }
            if (!pickUid && typeof opts.chooseChargeCardUid === 'function') {
              pickUid = opts.chooseChargeCardUid(this, player, opp);
            }
            if (!pickUid) pickUid = this.chooseDefaultChargeCard(player, opp);
            if (pickUid) this.setCardAsCharge(player, pickUid);
          }
        } else if (action.followUpAction) {
          const maxH2G = char.action && char.action.maxHandToGauge ? char.action.maxHandToGauge(player) : 1;
          let chosenUids = Array.isArray(action.handToGaugeUids) ? action.handToGaugeUids.slice(0, maxH2G) : [];
          if (chosenUids.length === 0 && Array.isArray(action.handToGaugeKeys)) {
            const used = new Set();
            for (const k of action.handToGaugeKeys) {
              if (chosenUids.length >= maxH2G) break;
              const found = player.hand.find(c => c.key === k && !used.has(c.uid));
              if (found) { used.add(found.uid); chosenUids.push(found.uid); }
            }
          }
          if (chosenUids.length === 0 && typeof opts.chooseHandToGaugeUids === 'function') {
            const cnt = typeof opts.chooseHandToGaugeCount === 'function'
              ? opts.chooseHandToGaugeCount(this, player, opp, maxH2G)
              : Math.min(maxH2G, player.hand.length);
            chosenUids = cnt > 0 ? opts.chooseHandToGaugeUids(this, player, opp, cnt) : [];
          }
          let moved = 0;
          for (const uid of chosenUids) {
            const hIdx = player.hand.findIndex(c => c.uid === uid);
            if (hIdx === -1) continue;
            const [c] = player.hand.splice(hIdx, 1);
            player.gauge.push(c);
            this.consumeKnownHandKey(player, c.key);
            moved++;
          }
          if (moved > 0) this.draw(player, moved);
        }
      }
      const end = this.finishNonStrikeTurn(playerId, opts);
      return { ok: true, type: 'exceed', needsStrike: false, freeCritical: false, canceled: false, ...end };
    }

    if (action.type === 'burst') {
      const boostUid = action.boostUid
        || ((player.boostsInPlay.find(b => b.card && b.card.key === action.cardKey && b.card.boost && b.card.boost.grantsBurstAction) || {}).card || {}).uid;
      if (!boostUid) return { ok: false, reason: 'burst_boost_not_found' };
      this.startRound();
      const ok = this.useBurstAction(player, boostUid);
      if (!ok) {
        this.cancelRound();
        return { ok: false, reason: 'burst_failed' };
      }
      const end = this.finishNonStrikeTurn(playerId, opts);
      return { ok: true, type: 'burst', needsStrike: false, freeCritical: false, canceled: false, ...end };
    }

    if (action.type === 'discard_opp_boost') {
      let targetList = null;
      let boostEntry = null;
      for (const list of [opp.boostsInPlay, player.boostsInPlay]) {
        const found = list.find(b =>
          b.card &&
          b.ownerId !== player.id &&
          (b.card.uid === action.boostUid || b.card.key === action.cardKey) &&
          b.card.boost &&
          b.card.boost.oppSpendForceToDiscard
        );
        if (found) {
          targetList = list;
          boostEntry = found;
          break;
        }
      }
      if (!boostEntry || !targetList) return { ok: false, reason: 'boost_not_found' };
      const cost = boostEntry.card.boost.oppSpendForceToDiscard || 2;
      const uids = this._resolveForceUidsForNeutral(player, cost, action, null, { ...opts, afterEndTurnDraw: true });
      if (!uids) return { ok: false, reason: 'insufficient_force' };
      this.startRound();
      this.payForceFromHandOrGauge(player, uids, `discarding ${boostEntry.card.name}`);
      const bIdx = targetList.findIndex(b => b === boostEntry);
      if (bIdx !== -1) {
        targetList.splice(bIdx, 1);
        const owner = (boostEntry.ownerId && this.P(boostEntry.ownerId)) || opp;
        owner.discard.push(boostEntry.card);
        this.logMsg(`${player.name} spends ${cost} Force to discard ${boostEntry.card.name}.`, 'boost', player.id);
      }
      const end = this.finishNonStrikeTurn(playerId, opts);
      return { ok: true, type: 'discard_opp_boost', needsStrike: false, freeCritical: false, canceled: false, ...end };
    }

    if (action.type === 'move') {
      player._tailwindUsedThisAction = false;
      let dir = action.direction || null;
      let steps = action.steps || 0;
      let force = 0;
      let usedTailwind = false;

      if (Number.isInteger(action.targetSpace)) {
        const ts = action.targetSpace;
        if (ts < 0 || ts >= BOARD_SIZE || ts === player.pos || ts === opp.pos) {
          return { ok: false, reason: 'illegal_move_target' };
        }
        const movingTowardOpp = (player.pos < opp.pos && ts > player.pos) || (player.pos > opp.pos && ts < player.pos);
        dir = movingTowardOpp ? 'advance' : 'retreat';
        const crossed = (player.pos < opp.pos && ts > opp.pos) || (player.pos > opp.pos && ts < opp.pos);
        steps = Math.abs(ts - player.pos) - (crossed ? 1 : 0);
        const maxAllowed = this.maxUsefulSpaces(player, opp, dir);
        if (steps <= 0 || steps > maxAllowed) {
          return { ok: false, reason: 'move_exceeds_cap' };
        }
        if (dir === 'advance') {
          const sim = this.simulateAdvance(player.pos, opp.pos, steps, player);
          if (sim.pos !== ts || sim.force <= 0) return { ok: false, reason: 'move_blocked' };
          const tw = this.paidMoveCostWithTailwind(player, opp, 'advance', steps);
          force = tw.force;
          usedTailwind = tw.tailwind;
        } else {
          const retDir = player.pos <= opp.pos ? -1 : 1;
          const targetPos = this.clampPos(player.pos + retDir * steps);
          if (targetPos !== ts) return { ok: false, reason: 'move_blocked' };
          const tw = this.paidMoveCostWithTailwind(player, opp, 'retreat', steps);
          force = tw.force;
          usedTailwind = tw.tailwind;
        }
      } else if (dir === 'advance' || dir === 'retreat') {
        const maxAllowed = this.maxUsefulSpaces(player, opp, dir);
        steps = Math.min(Math.max(1, steps | 0), maxAllowed);
        if (steps <= 0) return { ok: false, reason: 'move_blocked' };
        if (dir === 'advance') {
          const sim = this.simulateAdvance(player.pos, opp.pos, steps, player);
          if (sim.pos === player.pos || sim.force <= 0) return { ok: false, reason: 'move_blocked' };
          const tw = this.paidMoveCostWithTailwind(player, opp, 'advance', steps);
          force = tw.force;
          usedTailwind = tw.tailwind;
        } else {
          const tw = this.paidMoveCostWithTailwind(player, opp, 'retreat', steps);
          force = tw.force;
          usedTailwind = tw.tailwind;
        }
      } else {
        return { ok: false, reason: 'missing_move_spec' };
      }

      const uids = this._resolveForceUidsForNeutral(player, force, action, null, { ...opts, afterEndTurnDraw: true });
      if (!uids) return { ok: false, reason: 'insufficient_force_for_move' };
      this.startRound();
      this.payForceFromHandOrGauge(player, uids, 'move');
      if (usedTailwind) {
        player._tailwindUsedThisAction = true;
        this.logMsg(`${player.name}'s Tailwind extends Move by 1!`, 'move', player.id);
      }
      if (dir === 'advance') this.advanceSelfPaid(player, opp, steps);
      else this.retreatSelfPaid(player, opp, steps);
      if (dir === 'advance' && player._lastPaidMoveCrossed && !this.gameOver && char && char.mayStrikeOnMovePassThrough && char.mayStrikeOnMovePassThrough(player)) {
        const wantsStrike = typeof action.followUpStrike === 'boolean'
          ? action.followUpStrike
          : (typeof opts.wantsMovePassThroughStrike === 'function' ? !!opts.wantsMovePassThroughStrike(this, player, opp) : true);
        if (wantsStrike) {
          return {
            ok: true,
            type: 'move',
            needsStrike: true,
            freeCritical: false,
            canceled: false,
            sameTurnContinue: false,
            nextActive: playerId,
            gameOver: this.gameOver,
            winner: this.winner,
          };
        }
      }
      const end = this.finishNonStrikeTurn(playerId, opts);
      return { ok: true, type: 'move', needsStrike: false, freeCritical: false, canceled: false, ...end };
    }

    if (action.type === 'changecards') {
      const poolCount = player.hand.length + player.gauge.length;
      if (poolCount === 0) return { ok: false, reason: 'no_cards_for_changecards' };
      let uids = null;
      if (Array.isArray(action.uids) && action.uids.length > 0) {
        const seen = new Set();
        uids = [];
        for (const u of action.uids) {
          if (!seen.has(u) && this.findCardInHandOrGauge(player, u)) {
            seen.add(u);
            uids.push(u);
          }
        }
      } else if (Array.isArray(action.forceUids) && action.forceUids.length > 0) {
        uids = this._resolveForceUidsForNeutral(player, 1, action, null, opts);
      } else if (Array.isArray(action.forceCardKeys) && action.forceCardKeys.length > 0) {
        uids = this._resolveForceUidsForNeutral(player, 1, action, null, opts);
      } else {
        const count = Math.max(1, Math.min(action.count || action.n || 1, poolCount));
        if (typeof opts.chooseChangeCardsUids === 'function') {
          uids = opts.chooseChangeCardsUids(this, player, opp, count);
        }
        if (!Array.isArray(uids) || uids.length === 0) {
          const pool = [...player.hand, ...player.gauge];
          uids = pool.slice(0, count).map(c => c.uid);
        }
      }
      if (!uids || uids.length === 0) return { ok: false, reason: 'invalid_changecards_selection' };
      this.startRound();
      const res = this.performChangeCards(player, uids);
      if (res.spentFromGauge > 0 && char && char.mayStrikeAfterChangeCards && char.mayStrikeAfterChangeCards(player)) {
        const wantsStrike = typeof action.followUpStrike === 'boolean'
          ? action.followUpStrike
          : (typeof opts.wantsChangeCardsFollowupStrike === 'function' ? !!opts.wantsChangeCardsFollowupStrike(this, player, opp) : false);
        if (wantsStrike) {
          return {
            ok: true,
            type: 'changecards',
            needsStrike: true,
            freeCritical: false,
            canceled: false,
            sameTurnContinue: false,
            nextActive: playerId,
            gameOver: this.gameOver,
            winner: this.winner,
          };
        }
      }
      const end = this.finishNonStrikeTurn(playerId, opts);
      return { ok: true, type: 'changecards', needsStrike: false, freeCritical: false, canceled: false, ...end };
    }

    if (action.type === 'action') {
      if (!char || !char.action || (char.action.normalOnly && player.exceeded)) return { ok: false, reason: 'no_character_action' };
      if (char.action.needsHandToGaugeChoice) {
        return runHandToGauge(action.handToGaugeUids || null);
      }
      if (char.action.needsHandToChargeChoice) {
        if (player.chargedCard || player.hand.length === 0) return { ok: false, reason: 'cannot_charge' };
        let pickUid = action.chargeUid || action.uid || null;
        const chargeKey = action.chargeKey || action.chargeCardKey || null;
        if (!pickUid && chargeKey) {
          const found = player.hand.find(c => c.key === chargeKey);
          if (found) pickUid = found.uid;
        }
        if (!pickUid && typeof opts.chooseChargeCardUid === 'function') {
          pickUid = opts.chooseChargeCardUid(this, player, opp);
        }
        if (!pickUid) pickUid = this.chooseDefaultChargeCard(player, opp);
        if (!pickUid) return { ok: false, reason: 'no_card_to_charge' };
        this.startRound();
        this.setCardAsCharge(player, pickUid);
        const end = this.finishNonStrikeTurn(playerId, opts);
        return { ok: true, type: 'action', needsStrike: false, freeCritical: false, canceled: false, ...end };
      }
      if (char.action.needsHandToFuhaChoice) {
        if ((player.fuhaCards || []).length >= 3 || player.hand.length === 0) return { ok: false, reason: 'cannot_store_fuha' };
        let pickUid = action.fuhaUid || action.uid || null;
        const fuhaKey = action.fuhaKey || action.fuhaCardKey || null;
        if (!pickUid && fuhaKey) {
          const found = player.hand.find(c => c.key === fuhaKey);
          if (found) pickUid = found.uid;
        }
        if (!pickUid && typeof opts.chooseFuhaCardUid === 'function') {
          pickUid = opts.chooseFuhaCardUid(this, player, opp);
        }
        if (!pickUid) pickUid = this.chooseDefaultFuhaCard(player, opp);
        if (!pickUid) return { ok: false, reason: 'no_card_for_fuha' };
        this.startRound();
        this.addCardFromHandToFuha(player, pickUid);
        const end = this.finishNonStrikeTurn(playerId, opts);
        return { ok: true, type: 'action', needsStrike: false, freeCritical: false, canceled: false, ...end };
      }
      if (char.action.needsDeckLook) {
        this.startRound();
        const peeked = this.peekTopN(player, char.action.needsDeckLook);
        if (peeked.length > 0) {
          let chosenUid = action.deckLookUid || null;
          if (!chosenUid && action.deckLookKey) {
            const match = peeked.find(c => c.key === action.deckLookKey);
            if (match) chosenUid = match.uid;
          }
          if (!chosenUid && typeof opts.chooseDeckLookDraw === 'function') {
            const picked = opts.chooseDeckLookDraw(this, player, opp, peeked);
            chosenUid = picked ? picked.uid : null;
          }
          if (!chosenUid) chosenUid = peeked[0].uid;
          this.resolveDeckLookChoice(player, opp, peeked, chosenUid, 'draw');
        }
        const end = this.finishNonStrikeTurn(playerId, opts);
        return { ok: true, type: 'action', needsStrike: false, freeCritical: false, canceled: false, ...end };
      }
      const actionCost = this.actionForceCostFor(player);
      let paidUids = [];
      if (actionCost > 0) {
        paidUids = this._resolveForceUidsForNeutral(player, actionCost, action, null, { ...opts, afterEndTurnDraw: true });
        if (!paidUids) return { ok: false, reason: 'insufficient_force_for_action' };
      }
      this.startRound();
      if (actionCost > 0) this.payForceFromHandOrGauge(player, paidUids, 'character action');
      const actionArg = action.galsiaAction || (action.targetSpace != null ? action.targetSpace : (action.steps != null ? action.steps : action.direction));
      const res = char.action.resolve(this, player, opp, actionArg) || {};
      if (res.triggersStrike) {
        player.turnState.actionStrikeThisTurn = true;
        return {
          ok: true,
          type: 'action',
          needsStrike: true,
          freeCritical: false,
          canceled: false,
          sameTurnContinue: false,
          nextActive: playerId,
          gameOver: this.gameOver,
          winner: this.winner,
        };
      }
      if (res.mayStrike) {
        const wantsStrike = typeof action.followUpStrike === 'boolean'
          ? action.followUpStrike
          : (typeof opts.wantsExceedFollowupStrike === 'function' ? !!opts.wantsExceedFollowupStrike(this, player, opp) : false);
        if (wantsStrike) {
          return {
            ok: true,
            type: 'action',
            needsStrike: true,
            freeCritical: false,
            canceled: false,
            sameTurnContinue: false,
            nextActive: playerId,
            gameOver: this.gameOver,
            winner: this.winner,
          };
        }
      }
      const end = this.finishNonStrikeTurn(playerId, opts);
      return { ok: true, type: 'action', needsStrike: false, freeCritical: false, canceled: false, ...end };
    }

    if (action.type === 'boost') {
      const card = (action.uid && player.hand.find(c => c.uid === action.uid && c.boost))
        || (action.cardKey && player.hand.find(c => c.key === action.cardKey && c.boost))
        || null;
      if (!card) return { ok: false, reason: 'boost_card_not_in_hand' };

      const need = this.cardBoostForce(card);
      const excludeUids = [card.uid];
      if (action.cancelPlan && action.cancelPlan.secondBoostUid) {
        excludeUids.push(action.cancelPlan.secondBoostUid);
      }
      const forceUids = this._resolveForceUidsForNeutral(player, need, action, excludeUids, opts);
      if (!forceUids) return { ok: false, reason: 'insufficient_force_for_boost' };

      const handleBoostOutcome = (bRes) => {
        resolvePendingRangeDiscard();
        if (char && char.mayRetreatAfterBoost) {
          const willStrike = !!(bRes.triggersStrike || (bRes.mayTriggerStrike && action.followUpStrike));
          const wantsRetreat = typeof action.retreatAfterBoost === 'boolean'
            ? action.retreatAfterBoost
            : (typeof opts.shouldRetreatAfterBoost === 'function' ? !!opts.shouldRetreatAfterBoost(this, player, opp, willStrike) : false);
          if (wantsRetreat) this.retreatSelf(player, opp, 1);
        }
        if (char && char.mayMove1AfterContinuousBoost && player.exceeded && bRes.card && bRes.card.boost && bRes.card.boost.continuous) {
          const moveChoice = typeof action.moveAfterContinuousBoost === 'string'
            ? action.moveAfterContinuousBoost
            : (typeof opts.chooseMoveAfterContinuousBoost === 'function'
              ? opts.chooseMoveAfterContinuousBoost(this, player, opp, !!bRes.triggersStrike)
              : null);
          if (moveChoice === 'advance') this.advanceSelf(player, opp, 1, true);
          else if (moveChoice === 'retreat') this.retreatSelf(player, opp, 1);
        }
        if (bRes.triggersStrike) {
          return {
            ok: true,
            type: 'boost',
            needsStrike: true,
            freeCritical: false,
            canceled: false,
            sameTurnContinue: false,
            nextActive: playerId,
            gameOver: this.gameOver,
            winner: this.winner,
          };
        }
        if (bRes.mayTriggerStrike && action.followUpStrike === true) {
          return {
            ok: true,
            type: 'boost',
            needsStrike: true,
            freeCritical: !!bRes.freeCriticalOnFollowupStrike,
            canceled: false,
            sameTurnContinue: false,
            nextActive: playerId,
            gameOver: this.gameOver,
            winner: this.winner,
          };
        }
        if (bRes.bonusAction) {
          return {
            ok: true,
            type: 'boost',
            needsStrike: false,
            freeCritical: false,
            canceled: false,
            sameTurnContinue: true,
            nextActive: playerId,
            gameOver: this.gameOver,
            winner: this.winner,
          };
        }
        if (bRes.mayTriggerStrike) {
          const wantsStrike = typeof action.followUpStrike === 'boolean'
            ? action.followUpStrike
            : (typeof opts.wantsBoostFollowupStrike === 'function' ? !!opts.wantsBoostFollowupStrike(this, player, opp) : false);
          if (wantsStrike) {
            return {
              ok: true,
              type: 'boost',
              needsStrike: true,
              freeCritical: !!bRes.freeCriticalOnFollowupStrike,
              canceled: false,
              sameTurnContinue: false,
              nextActive: playerId,
              gameOver: this.gameOver,
              winner: this.winner,
            };
          }
        }
        const canCancel = !!(bRes.card && bRes.card.boost && bRes.card.boost.cancelable && !bRes.cannotCancel && this.gaugeCount(player) >= 1);
        let wantsCancel = false;
        if (canCancel) {
          if (typeof action.cancel === 'boolean') wantsCancel = action.cancel;
          else if (action.cancelPlan) wantsCancel = true;
          else if (typeof opts.shouldCancel === 'function') wantsCancel = !!opts.shouldCancel(this, player, opp, bRes.card, action.cancelPlan || null);
        }
        if (wantsCancel) {
          const spent = this.spendGauge(player, 1);
          player.discard.push(...spent);
          player.turnState.canceledThisTurn = true;
          const hookResult = this.triggerOnCancelHooks(player, opp);
          if (hookResult && hookResult.needsMovementChoice) {
            const dir = action.cancelMoveDirection
              || (typeof opts.chooseCancelMoveDirection === 'function'
                  ? opts.chooseCancelMoveDirection(this, player, opp, hookResult.moveAmount)
                  : 'stay');
            if (dir === 'advance') this.advanceSelf(player, opp, hookResult.moveAmount, true);
            else if (dir === 'retreat') this.retreatSelf(player, opp, hookResult.moveAmount);
          }
          return {
            ok: true,
            type: 'boost',
            needsStrike: false,
            freeCritical: false,
            canceled: true,
            sameTurnContinue: true,
            nextActive: playerId,
            gameOver: this.gameOver,
            winner: this.winner,
          };
        }
        const end = this.finishNonStrikeTurn(playerId, opts);
        return { ok: true, type: 'boost', needsStrike: false, freeCritical: false, canceled: false, ...end };
      };

      const choiceKind = card.boost && card.boost.choice && card.boost.choice.kind;
      if (choiceKind === 'deck_look') {
        this.startRound();
        const res = this.playBoost(player, opp, card.uid, forceUids, null);
        if (!res.ok) {
          this.cancelRound();
          return { ok: false, reason: res.reason || 'boost_failed' };
        }
        const peeked = this.peekTopN(player, card.boost.peekCount || 3);
        let chosenUid = null;
        let mode = null;
        if (action.deckLookChoice) {
          chosenUid = action.deckLookChoice.chosenUid || null;
          mode = action.deckLookChoice.mode || null;
          if (!chosenUid && action.deckLookChoice.cardKey) {
            const m = peeked.find(c => c.key === action.deckLookChoice.cardKey);
            if (m) chosenUid = m.uid;
          }
        } else if (typeof opts.chooseDeckLookAction === 'function') {
          const pick = opts.chooseDeckLookAction(this, player, opp, peeked) || {};
          chosenUid = pick.chosenUid || null;
          mode = pick.mode || null;
        } else if (peeked.length > 0) {
          chosenUid = peeked[0].uid;
          mode = 'strike';
        }
        const dlRes = this.resolveDeckLookChoice(player, opp, peeked, chosenUid, mode);
        if (dlRes.struckWith) {
          return {
            ok: true,
            type: 'boost',
            needsStrike: true,
            struckWithCard: dlRes.struckWith,
            freeCritical: false,
            canceled: false,
            sameTurnContinue: false,
            nextActive: playerId,
            gameOver: this.gameOver,
            winner: this.winner,
          };
        }
        if (dlRes.boostResult && dlRes.boostResult.ok) {
          return handleBoostOutcome(dlRes.boostResult);
        }
        const end = this.finishNonStrikeTurn(playerId, opts);
        return { ok: true, type: 'boost', needsStrike: false, freeCritical: false, canceled: false, ...end };
      }

      const extra = action.boostChoice || action.extra
        || (typeof opts.chooseBoostExtra === 'function' ? opts.chooseBoostExtra(this, player, opp, card, forceUids) : null);
      this.startRound();
      const res = this.playBoost(player, opp, card.uid, forceUids, extra);
      if (!res.ok) {
        this.cancelRound();
        return { ok: false, reason: res.reason || 'boost_failed' };
      }
      return handleBoostOutcome(res);
    }

    return { ok: false, reason: `unknown_action_type:${action.type}` };
  }

  buildExCard(cardA, cardB) {
    return {
      ...cardA,
      _baseCard: cardA._baseCard || cardA,
      uid: cardA.uid + '+' + cardB.uid,
      isEX: true,
      pow: cardA.pow + 1 + (cardA.exBonusPow || 0),
      spd: cardA.spd + 1,
      arm: cardA.arm + 1,
      grd: cardA.grd + 1,
    };
  }

  grantAdvantage(player, why) {
    player.advantage = true;
    if (this._advantageOrder) this._advantageOrder.push(player.id);
    this.logMsg(`${player.name} gains Advantage!${why ? ' (' + why + ')' : ''}`, 'advantage', player.id);
  }

  clearAdvantage() { this.players.p1.advantage = false; this.players.p2.advantage = false; }

  static createRng(seed = 1) {
    let s = (seed >>> 0);
    return () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  static createClassicAiPolicy(difficultyKey = 'champion', rng = null) {
    const diff = (typeof AI_DIFFICULTIES !== 'undefined' && AI_DIFFICULTIES[difficultyKey]) || { key: 'champion', randomness: 0 };
    const randomness = diff.randomness || 0;
    const effRng = typeof rng === 'function' ? rng : Engine.createRng(0x517cc1b7);

    const pickForceUids = (engine, player, opp, target, excludeUids, opts = {}) => {
      if (target <= 0) return [];
      if (typeof pickForceCardsMRV === 'function') {
        return pickForceCardsMRV(player, target, excludeUids, {
          dist: opp ? engine.range(player, opp) : 2,
          lethalEmergency: player.life <= 6 || (opp ? opp.life <= 6 : false),
          ...opts,
        });
      }
      return engine.pickExactForceCards(player, target, Array.isArray(excludeUids) ? excludeUids[0] : excludeUids);
    };

    const canGoFaceUp = (char, card) => !!(char && typeof char.canGoFaceUp === 'function' && char.canGoFaceUp(card));

    return {
      chooseMulligan(engine, player, opp) {
        if (typeof chooseMulliganSetAside === 'function') {
          return chooseMulliganSetAside(player.hand, effRng, randomness, player.characterKey, opp.characterKey);
        }
        return [];
      },
      chooseOverdrive(engine, player, opp, options) {
        if (typeof chooseOverdriveOption === 'function') {
          return chooseOverdriveOption({ options, me: player, oppPublic: publicInfoOf(opp, engine), engine, rng: effRng, randomness });
        }
        return options && options[0] ? options[0].key : null;
      },
      chooseAction(engine, player, opp) {
        const oppPublic = publicInfoOf(opp, engine);
        return chooseAction({
          me: player,
          mePublicFull: player,
          oppPublic,
          canExceed: engine.canExceed(player),
          rng: effRng,
          randomness,
          myBoostMods: engine.activeBoostMods(player),
          turnNumber: engine.turn,
        });
      },
      chooseHandToGaugeCount(engine, player, opp, max) {
        return Math.min(max, player.hand.length);
      },
      chooseHandToGaugeUids(engine, player, opp, count) {
        const dist = engine.range(player, opp);
        const sorted = [...player.hand].sort((a, b) => (
          computeForceDiscardCost(a, { player, zone: 'hand', dist, lethalEmergency: player.life <= 8 }) -
          computeForceDiscardCost(b, { player, zone: 'hand', dist, lethalEmergency: player.life <= 8 })
        ));
        return sorted.slice(0, count).map(c => c.uid);
      },
      chooseExceedHandToGaugeUid(engine, player, opp) {
        if (!(player.hand.length >= 4 || (player.hand.length >= 3 && (player.gauge || []).length === 0))) {
          return null;
        }
        const dist = engine.range(player, opp);
        if (typeof pickForceCardsMRV === 'function') {
          const picked = pickForceCardsMRV({ ...player, gauge: [] }, 1, [], { dist, lethalEmergency: player.life <= 6 });
          if (Array.isArray(picked) && picked.length > 0) return picked[0];
        }
        return player.hand[0] ? player.hand[0].uid : null;
      },
      wantsExceedFollowupStrike(engine, player, opp) {
        const dist = engine.range(player, opp);
        const mods = engine.activeBoostMods(player);
        const oppPublic = publicInfoOf(opp, engine);
        const inRangeCount = player.hand.filter(c => isEffectivelyInRange(c, dist, mods, player.characterKey, player.exceeded)).length;
        if (inRangeCount <= 0) return false;
        const strikeVal = quickBestStrikeValue({
          hand: player.hand, myPos: player.pos, oppPublic, rng: effRng,
          myBoostMods: mods, myExceeded: !!player.exceeded, myCharacterKey: player.characterKey, samples: 12,
        });
        return strikeVal > -0.25 || certainLethal({ mePublicFull: player, oppPublic, dist, myBoostMods: mods, rng: effRng });
      },
      wantsChangeCardsFollowupStrike(engine, player, opp) {
        const dist = engine.range(player, opp);
        const mods = engine.activeBoostMods(player);
        const oppPublic = publicInfoOf(opp, engine);
        const canReach = player.hand.some(c => isEffectivelyInRange(c, dist, mods, player.characterKey, player.exceeded));
        if (!canReach) return false;
        const strikeVal = quickBestStrikeValue({
          hand: player.hand, myPos: player.pos, oppPublic, rng: effRng,
          myBoostMods: mods, myExceeded: !!player.exceeded, myCharacterKey: player.characterKey, samples: 12,
        });
        return strikeVal > -0.25 || certainLethal({ mePublicFull: player, oppPublic, dist, myBoostMods: mods, rng: effRng });
      },
      wantsBoostFollowupStrike(engine, player, opp) {
        const dist = engine.range(player, opp);
        const boostMods = engine.activeBoostMods(player);
        return player.hand.some(c => isEffectivelyInRange(c, dist, boostMods) && (c.pow || 0) > 0);
      },
      chooseDeckLookDraw(engine, player, opp, peeked) {
        const mods = engine.activeBoostMods(player);
        const oppPublic = publicInfoOf(opp, engine);
        return (typeof chooseDeckLookDraw === 'function' ? chooseDeckLookDraw({ player, oppPublic, peeked, boostMods: mods }) : null) || peeked[0];
      },
      chooseDeckLookAction(engine, player, opp, peeked) {
        const mods = engine.activeBoostMods(player);
        const oppPublic = publicInfoOf(opp, engine);
        return chooseDeckLookAction({ player, oppPublic, peeked, boostMods: mods, rng: effRng });
      },
      chooseForcePayment(engine, player, opp, need, excludeUids, opts) {
        return pickForceUids(engine, player, opp, need, excludeUids, opts);
      },
      chooseChangeCardsUids(engine, player, opp, targetN) {
        const dist = engine.range(player, opp);
        const mods = engine.activeBoostMods(player);
        const oppPublic = publicInfoOf(opp, engine);
        if (typeof chooseChangeCardsUids === 'function') {
          return chooseChangeCardsUids(player, targetN, dist, mods, oppPublic);
        }
        const sorted = [...player.hand].sort((a, b) => (
          computeForceDiscardCost(a, { player, zone: 'hand', dist, lethalEmergency: player.life <= 8, afterEndTurnDraw: true }) -
          computeForceDiscardCost(b, { player, zone: 'hand', dist, lethalEmergency: player.life <= 8, afterEndTurnDraw: true })
        ));
        return sorted.slice(0, Math.min(targetN, player.hand.length)).map(c => c.uid);
      },
      chooseBoostExtra(engine, player, opp, card, baseForceUids) {
        const oppPublic = publicInfoOf(opp, engine);
        const mods = engine.activeBoostMods(player);
        const choiceKind = card.boost && card.boost.choice && card.boost.choice.kind;
        let namedKey = null, namedRange = null, targetBoostUid = null, pushPullDirection = null, moveDirection = null, bonusForceUids = null, eddieSpace = null, handToGaugeUid = undefined, advanceSteps = undefined, teleportSpace = undefined, oppDiscardUid = undefined, whirlwindChoice = undefined, whirlwindDelta = undefined, poisonCloudSpaces = undefined, galsiaSpace = undefined, lifeSpendForDraw = undefined, gaugeOrMoveChoice = undefined;
        if (choiceKind === 'card_name') {
          const oppPool = [];
          const seen = new Set();
          const oppChar = CHARACTERS[opp.characterKey];
          for (const c of [...(oppChar.normals || NORMALS), ...(oppChar.specials || [])]) {
            if (!c.isAstral && !c.isFatality && !seen.has(c.key)) { seen.add(c.key); oppPool.push(c.key); }
          }
          namedKey = chooseNamedCardKey({ oppPublic, pool: oppPool, rng: effRng, randomness, mode: 'discard', me: player, myBoostMods: mods, excludeUid: card.uid });
        } else if (choiceKind === 'normal_name') {
          namedKey = chooseNamedCardKey({ oppPublic, pool: (CHARACTERS[opp.characterKey].normals || NORMALS).map(c => c.key), rng: effRng, randomness, mode: 'force_normal', me: player, myBoostMods: mods, excludeUid: card.uid });
        } else if (choiceKind === 'range_name') {
          namedRange = chooseRangeToName({ rng: effRng, randomness, oppPublic });
        } else if (choiceKind === 'boost_target') {
          const boostCtx = { hand: player.hand, dist: engine.range(player, opp), boostMods: mods, myCharacterKey: player.characterKey, myExceeded: !!player.exceeded, oppPublic };
          const bestKey = chooseBoostTargetToDiscard({ oppBoostsInPlayKeys: oppPublic.boostKeys, rng: effRng, randomness, context: boostCtx });
          const entry = bestKey ? opp.boostsInPlay.find(b => b.card.key === bestKey) : null;
          if (entry) targetBoostUid = entry.card.uid;
          else if ((card.boost.discardsAnyContinuousBoost || (card.boost.choice && card.boost.choice.includeSelf)) && player.boostsInPlay.length > 0) {
            targetBoostUid = chooseSelfBoostToDiscard({ player, dist: boostCtx.dist, oppPublic, boostMods: mods });
          }
        } else if (choiceKind === 'push_pull') {
          pushPullDirection = chooseBoostPushPullDirection({ player, oppPublic, card, boostMods: mods });
        } else if (choiceKind === 'direction') {
          moveDirection = chooseBoostMoveDirection({ player, oppPublic, card, boostMods: mods });
        } else if (choiceKind === 'optional_hand_to_gauge') {
          const excludeSet = new Set([card.uid, ...baseForceUids]);
          const remaining = player.hand.filter(c => !excludeSet.has(c.uid));
          const needForExceed = !player.exceeded && player.gauge.length < engine.exceedCostFor(player);
          if (remaining.length >= 4 || (needForExceed && remaining.length >= 1) || (player.gauge.length === 0 && remaining.length >= 2)) {
            let pickUid = null;
            if (typeof pickForceCardsMRV === 'function') {
              const picked = pickForceCardsMRV({ ...player, gauge: [] }, 1, [...excludeSet], { dist: engine.range(player, opp) });
              if (Array.isArray(picked) && picked.length > 0) pickUid = picked[0];
            }
            handToGaugeUid = pickUid || remaining[0].uid;
          } else {
            handToGaugeUid = null;
          }
        } else if (choiceKind === 'eddie_space') {
          eddieSpace = chooseEddieSpace({
            spaces: engine.eddiePlacementSpaces(player, card, true),
            opponentPos: opp.pos,
            selfPos: player.pos,
            handRanges: player.hand.filter(c => c.range).map(c => ({ min: c.range[0], max: c.range[1] })),
            rng: effRng,
            randomness,
          });
        } else if (choiceKind === 'whirlwind_scouter') {
          const dirToOpp = opp.pos >= player.pos ? 1 : -1;
          if (player.whirlwindPos == null) {
            whirlwindChoice = 'place';
          } else {
            const targetAhead = engine.clampPos(player.pos + dirToOpp);
            const delta = Math.max(-2, Math.min(2, targetAhead - player.whirlwindPos));
            if (delta !== 0) {
              whirlwindChoice = 'move';
              whirlwindDelta = delta;
            } else {
              whirlwindChoice = 'place';
            }
          }
        } else if (choiceKind === 'self_advance') {
          const minSt = (card.boost.choice && card.boost.choice.min) || 0;
          const maxSt = (card.boost.choice && card.boost.choice.max) || 2;
          const retreatFirst = (card.boost.choice && card.boost.choice.retreatFirst) || 0;
          let basePos = player.pos;
          if (retreatFirst > 0) {
            const retDir = player.pos <= opp.pos ? -1 : 1;
            basePos = Math.max(0, Math.min(BOARD_SIZE - 1, player.pos + retDir * retreatFirst));
          }
          let bestSt = maxSt, bestScore = -1e9;
          for (let st = minSt; st <= maxSt; st++) {
            const endPos = st === 0 ? basePos : engine.simulateAdvance(basePos, opp.pos, st, player).pos;
            const d = Math.abs(endPos - opp.pos);
            const inRangeCount = player.hand.filter(c => c.uid !== card.uid && c.range && d >= c.range[0] && d <= c.range[1]).length;
            const crossed = (basePos < opp.pos && endPos > opp.pos) || (basePos > opp.pos && endPos < opp.pos);
            const sc = inRangeCount * 2 + (crossed && player.exceeded ? 1.5 : 0);
            if (sc > bestScore) { bestScore = sc; bestSt = st; }
          }
          advanceSteps = bestSt;
        } else if (choiceKind === 'self_close') {
          const minSt = (card.boost.choice && card.boost.choice.min) || 0;
          const maxSt = (card.boost.choice && card.boost.choice.max) || 2;
          const distNow = Math.abs(player.pos - opp.pos);
          const maxClose = Math.min(maxSt, Math.max(0, distNow - 1));
          let bestSt = Math.min(minSt, maxClose), bestScore = -1e9;
          for (let st = minSt; st <= maxClose; st++) {
            const d = Math.max(1, distNow - st);
            const inRangeCount = player.hand.filter(c => c.uid !== card.uid && c.range && d >= c.range[0] && d <= c.range[1]).length;
            const sc = inRangeCount * 2 + (d <= 2 ? 0.5 : 0);
            if (sc > bestScore) { bestScore = sc; bestSt = st; }
          }
          advanceSteps = bestSt;
        } else if (choiceKind === 'self_retreat') {
          const minSt = (card.boost.choice && card.boost.choice.min) || 0;
          const maxSt = (card.boost.choice && card.boost.choice.max) || 4;
          const retDir = player.pos <= opp.pos ? -1 : 1;
          let bestSt = minSt, bestScore = -1e9;
          for (let st = minSt; st <= maxSt; st++) {
            const endPos = Math.max(0, Math.min(BOARD_SIZE - 1, player.pos + retDir * st));
            const d = Math.abs(endPos - opp.pos);
            const inRangeCount = player.hand.filter(c => c.uid !== card.uid && c.range && d >= c.range[0] && d <= c.range[1]).length;
            const sc = inRangeCount * 2 - (endPos === 0 || endPos === BOARD_SIZE - 1 ? 0.5 : 0);
            if (sc > bestScore) { bestScore = sc; bestSt = st; }
          }
          advanceSteps = bestSt;
        } else if (choiceKind === 'self_move_up_to') {
          const minSt = (card.boost.choice && card.boost.choice.min) || 0;
          const maxSt = (card.boost.choice && card.boost.choice.max) || 2;
          const options = minSt <= 0 ? [{ dir: 'advance', steps: 0 }] : [];
          for (let st = Math.max(1, minSt); st <= maxSt; st++) {
            options.push({ dir: 'advance', steps: st });
            options.push({ dir: 'retreat', steps: st });
          }
          let bestOpt = options[0], bestScore = -1e9;
          for (const opt of options) {
            let endPos = player.pos;
            if (opt.steps > 0) {
              if (opt.dir === 'advance') endPos = engine.simulateAdvance(player.pos, opp.pos, opt.steps, player).pos;
              else {
                const retDir = player.pos <= opp.pos ? -1 : 1;
                endPos = Math.max(0, Math.min(BOARD_SIZE - 1, player.pos + retDir * opt.steps));
              }
            }
            const d = Math.abs(endPos - opp.pos);
            let sc = 0;
            for (const c of player.hand) {
              if (c.uid === card.uid || !c.range) continue;
              const maxR = c.range[1] + ((c.fuha && (player.exceeded || (player.fuhaCards || []).length > 0)) ? (c.fuha.rangeMaxBonus || 0) : 0);
              if (d >= c.range[0] && d <= maxR) sc += 2.0 + (c.pow || 0) * 0.2;
            }
            if (sc > bestScore) { bestScore = sc; bestOpt = opt; }
          }
          moveDirection = bestOpt.dir;
          advanceSteps = bestOpt.steps;
        } else if (choiceKind === 'opp_hand_discard') {
          oppDiscardUid = engine.chooseDefaultOppHandDiscard(player, opp);
        } else if (choiceKind === 'teleport_space') {
          const maxDist = (card.boost.choice && card.boost.choice.maxDist) || 3;
          const legal = engine.getTeleportSpaces(player, opp, maxDist);
          teleportSpace = engine.chooseDefaultTeleportSpace(player, opp, legal);
        } else if (choiceKind === 'teleport_adjacent') {
          const legal = engine.getAdjacentEmptySpaces(player, opp);
          teleportSpace = engine.chooseDefaultAdjacentTeleportSpace(player, opp, legal);
        } else if (choiceKind === 'poison_clouds') {
          const minR = (card.boost.choice && card.boost.choice.minRange) || 2;
          const maxR = (card.boost.choice && card.boost.choice.maxRange) || 4;
          const maxC = (card.boost.choice && card.boost.choice.maxCount) || 2;
          const valid = engine.getEmptyPoisonCloudSpaces(player, opp, minR, maxR);
          poisonCloudSpaces = engine.chooseDefaultPoisonCloudSpaces(player, opp, valid, maxC);
        } else if (choiceKind === 'galsia_space') {
          const minR = (card.boost.choice && card.boost.choice.minRange) || 1;
          const maxR = (card.boost.choice && card.boost.choice.maxRange) || 3;
          const valid = engine.getValidGalsiaSpaces(player, opp, minR, maxR);
          if (valid.length > 0) {
            valid.sort((a, b) => Math.abs(a - opp.pos) - Math.abs(b - opp.pos));
            galsiaSpace = valid[0];
          }
        } else if (choiceKind === 'life_for_draw') {
          const maxL = (card.boost.choice && card.boost.choice.max) || 5;
          const maxHand = engine.getMaxHandSize(player.characterKey);
          const handAfter = Math.max(0, player.hand.length - 1 - (baseForceUids ? baseForceUids.length : 0));
          const room = Math.max(0, maxHand - handAfter);
          const safeBudget = Math.max(0, player.life - 12);
          lifeSpendForDraw = Math.min(maxL, room, safeBudget, Math.max(0, player.life - 1));
          if (player.life >= 16 && handAfter <= 2) lifeSpendForDraw = Math.max(lifeSpendForDraw, Math.min(3, player.life - 10));
        } else if (choiceKind === 'gauge_or_move') {
          const distNow = engine.range(player, opp);
          const needExceed = !player.exceeded && player.gauge.length < engine.exceedCostFor(player);
          if (needExceed || player.gauge.length < 2) {
            gaugeOrMoveChoice = 'gauge';
          } else {
            const advPos = engine.simulateAdvance(player.pos, opp.pos, 1, player).pos;
            const advDist = Math.abs(advPos - opp.pos);
            const inRangeNow = player.hand.filter(c => c.uid !== card.uid && c.range && distNow >= c.range[0] && distNow <= c.range[1]).length;
            const inRangeAdv = player.hand.filter(c => c.uid !== card.uid && c.range && advDist >= c.range[0] && advDist <= c.range[1]).length;
            gaugeOrMoveChoice = inRangeAdv >= inRangeNow + 2 ? 'advance' : 'gauge';
          }
        }
        if (card.boost && card.boost.optionalForceSpend) {
          bonusForceUids = chooseOptionalBoostForceSpend({ player, oppPublic, card, baseForceUids });
        }
        return { namedCardKey: namedKey, namedRange, targetBoostUid, pushPullDirection, moveDirection, bonusForceUids, eddieSpace, handToGaugeUid, advanceSteps, teleportSpace, oppDiscardUid, whirlwindChoice, whirlwindDelta, poisonCloudSpaces, galsiaSpace, lifeSpendForDraw, gaugeOrMoveChoice };
      },
      chooseChargeCardUid(engine, player, opp) {
        return engine.chooseDefaultChargeCard(player, opp);
      },
      chooseFuhaCardUid(engine, player, opp) {
        return engine.chooseDefaultFuhaCard(player, opp);
      },
      chooseExceedDiscardToFuhaUids(engine, player, opp, maxCount) {
        return player.discard.slice(-maxCount).map(c => c.uid);
      },
      chooseFuhaSpend(engine, player, opp, card, isInitiator) {
        if (typeof chooseFuhaSpendCount === 'function') {
          return chooseFuhaSpendCount({
            player, card, isInitiator,
            dist: engine.range(player, opp),
            oppPublic: publicInfoOf(opp, engine),
            myBoostMods: engine.activeBoostMods(player),
            rng: effRng,
            randomness,
          });
        }
        const avail = (player.fuhaCards || []).length;
        if (avail <= 0 || !card || card.alwaysMiss) return 0;
        if (card.allowsExtraFuhaSpend) return avail;
        if (card.fuha && !player.exceeded) return 1;
        return player.exceeded ? 1 : 0;
      },
      choosePendingRangeDiscard(engine, player, matchingCards) {
        return chooseRangeDiscard(matchingCards, effRng);
      },
      shouldRetreatAfterBoost(engine, player, opp, willStrike) {
        return shouldRetreatAfterBoost({ player, oppPublic: publicInfoOf(opp, engine), willStrike, myBoostMods: engine.activeBoostMods(player) });
      },
      shouldCancel(engine, player, opp, boostCard, cancelPlan) {
        if (typeof shouldAICancel === 'function') {
          return shouldAICancel({
            player,
            oppPublic: publicInfoOf(opp, engine),
            boostCard,
            cancelPlan,
            dist: engine.range(player, opp),
            myBoostMods: engine.activeBoostMods(player),
            rng: effRng,
          });
        }
        return false;
      },
      chooseCancelMoveDirection(engine, player, opp, moveAmount) {
        const dist = engine.range(player, opp);
        const boostMods = engine.activeBoostMods(player);
        if (typeof bestMoveTarget === 'function') {
          const res = bestMoveTarget(player.hand, dist, boostMods, player.characterKey, player.pos, opp.pos);
          const target = res && res.target;
          if (target != null) {
            if (target === dist) return 'stay';
            return target < dist ? 'advance' : 'retreat';
          }
        }
        return dist > (moveAmount || 1) + 1 ? 'advance' : 'retreat';
      },
      chooseStrike(engine, player, opp, { iAmInitiator, handOverride = null, oppKnownStrike = null, activeReadingKey = null }) {
        const hand = handOverride || player.hand;
        if (!hand || hand.length === 0) {
          if (player.chargedCard) return { type: 'charged' };
          return { type: 'wildswing' };
        }
        const oppPublic = publicInfoOf(opp, engine);
        const { selection } = chooseStrikeSelection({
          hand,
          myPos: player.pos,
          oppPublic,
          iAmInitiator,
          rng: effRng,
          samples: iAmInitiator ? 100 : 80,
          buildExCardFn: (a, b) => engine.buildExCard(a, b),
          myBoostMods: engine.activeBoostMods(player),
          randomness,
          myGaugeCount: engine.gaugeCount(player),
          myExceeded: player.exceeded,
          myCharacterKey: player.characterKey,
          myEddiePos: player.eddiePos,
          meFull: player,
          turnNumber: engine.turn,
          oppKnownStrike,
          activeReadingKey,
        });
        return selection || { type: 'wildswing' };
      },
      shouldPaySetTimeOption(engine, player, opp, card, isInitiator) {
        if (typeof shouldPaySetTimeOption !== 'function') return null;
        return shouldPaySetTimeOption({
          player,
          oppPublic: publicInfoOf(opp, engine),
          card,
          isInitiator,
          boostMods: engine.activeBoostMods(player),
          rng: effRng,
        });
      },
      chooseFaceUp(engine, player, opp, card, isInitiator, preselectedFaceUp) {
        if (!isInitiator) return false;
        if (typeof preselectedFaceUp === 'boolean') return preselectedFaceUp;
        if (!canGoFaceUp(CHARACTERS[player.characterKey], card)) return false;
        return chooseFaceUp({
          card,
          rng: effRng,
          randomness,
          myPos: player.pos,
          oppPublic: publicInfoOf(opp, engine),
          myBoostMods: engine.activeBoostMods(player),
          myExceeded: !!player.exceeded,
          myCharacterKey: player.characterKey,
          myGaugeCount: engine.gaugeCount(player),
          myLife: player.life,
          iInitiated: isInitiator,
        });
      },
      chooseCritical(engine, player, opp, card, fromWildSwing, isInitiator, pendingFreeCritical) {
        if (pendingFreeCritical || engine.hasFreeCriticalBoost(player, card)) {
          return { pay: true, free: true };
        }
        if (!engine.canPayCritical(player)) return { pay: false, free: false };
        const char = CHARACTERS[player.characterKey];
        if (!player.exceeded && engine.gaugeCount(player) <= ((char && char.exceedCost) || 0) && opp.life > 6) {
          return { pay: false, free: false };
        }
        const pay = chooseCriticalPayment({
          card,
          rng: effRng,
          randomness,
          ownerCharacterKey: player.characterKey,
          dist: engine.range(player, opp),
          fromWildSwing: !!fromWildSwing,
          oppPublic: publicInfoOf(opp, engine),
          myBoostMods: engine.activeBoostMods(player),
          myExceeded: !!player.exceeded,
          myGaugeCount: engine.gaugeCount(player),
          myPos: player.pos,
          myLife: player.life,
          oppLife: opp.life,
          iInitiated: isInitiator,
          player,
        });
        return { pay: !!pay, free: false };
      },
      resolveStrikeRequest(engine, req) {
        const reqPlayer = engine.P(req.playerId);
        const reqOpp = engine.P(engine.other(req.playerId));
        const oppPublicForReq = publicInfoOf(reqOpp, engine);
        return resolveAIStrikeRequest(req, effRng, randomness, {
          player: reqPlayer,
          hand: reqPlayer.hand,
          gauge: reqPlayer.gauge,
          dist: engine.range(reqPlayer, reqOpp),
          myPos: reqPlayer.pos,
          oppPos: reqOpp.pos,
          boostMods: engine.activeBoostMods(reqPlayer),
          characterKey: reqPlayer.characterKey,
          myExceeded: !!reqPlayer.exceeded,
          exceedCost: (CHARACTERS[reqPlayer.characterKey] && CHARACTERS[reqPlayer.characterKey].exceedCost) || 2,
          gaugeCount: engine.gaugeCount(reqPlayer),
          myLife: reqPlayer.life,
          oppLife: reqOpp.life,
          lethalEmergency: reqPlayer.life <= 6 || reqOpp.life <= 6,
          cardPow: (engine._resolvingCards && engine._resolvingCards[reqPlayer.id] && engine._resolvingCards[reqPlayer.id].pow) || null,
          oppPublic: oppPublicForReq,
          oppBoostMods: boostModsFromKeys(oppPublicForReq.boostKeys),
          oppHandSample: sampleOpponentHand(oppPublicForReq, effRng),
          boostsInPlay: reqPlayer.boostsInPlay,
          deckCount: reqPlayer.deck.length,
          reshuffleUsed: !!reqPlayer.reshuffleUsed,
          handCount: reqPlayer.hand.length,
          maxHandSize: engine.getMaxHandSize(reqPlayer.characterKey),
        });
      },
      chooseDiscardToMaxHand(engine, player, opp) {
        const dist = engine.range(player, opp);
        const maxHand = engine.getMaxHandSize(player.characterKey);
        while (player.hand.length > maxHand) {
          const discardable = player.hand.filter(c => !engine.isFatalityCard(c));
          if (discardable.length === 0) break;
          let worst = discardable[0];
          let worstCost = Infinity;
          for (const c of discardable) {
            const cost = typeof computeForceDiscardCost === 'function'
              ? computeForceDiscardCost(c, { player, zone: 'hand', dist, lethalEmergency: player.life <= 8 })
              : ((c.pow || 0) + (c.spd || 0) * 0.25);
            if (cost < worstCost) { worstCost = cost; worst = c; }
          }
          if (!engine.discardFromHand(player, worst.uid)) break;
        }
      },
    };
  }

  static runHeadlessMatch(p1Char, p2Char, opts = {}) {
    const seed = (opts.seed !== undefined && opts.seed !== null) ? (opts.seed >>> 0) : 1;
    const rng = opts.rng || Engine.createRng(seed);
    const maxTurns = opts.maxTurns || 120;
    const e = new Engine(p1Char, p2Char, {
      seed,
      rng,
      p1IsHuman: false,
      p2IsHuman: false,
      ...(opts.engineOpts || {}),
    });

    const policies = {
      p1: opts.p1Policy || Engine.createClassicAiPolicy(opts.p1Difficulty || opts.difficulty || 'champion', rng),
      p2: opts.p2Policy || Engine.createClassicAiPolicy(opts.p2Difficulty || opts.difficulty || 'champion', rng),
    };
    const pendingFreeCritical = { p1: false, p2: false };
    const pendingCancelPlan = { p1: null, p2: null };
    const actionCounts = {
      p1: { strike: 0, boost: 0, move: 0, prepare: 0, changecards: 0, exceed: 0, reshuffle: 0, action: 0, burst: 0, discard_opp_boost: 0, cancel: 0 },
      p2: { strike: 0, boost: 0, move: 0, prepare: 0, changecards: 0, exceed: 0, reshuffle: 0, action: 0, burst: 0, discard_opp_boost: 0, cancel: 0 },
    };
    let illegalFallbacks = 0;

    // Opening draw + starting-hand hooks + opening Mulligan
    e.draw(e.P('p1'), 5);
    e.draw(e.P('p2'), 6);
    if (CHARACTERS[p1Char] && CHARACTERS[p1Char].onStartingHand) CHARACTERS[p1Char].onStartingHand(e, e.P('p1'));
    if (CHARACTERS[p2Char] && CHARACTERS[p2Char].onStartingHand) CHARACTERS[p2Char].onStartingHand(e, e.P('p2'));
    e.performMulligan(e.P('p1'), policies.p1.chooseMulligan(e, e.P('p1'), e.P('p2')) || []);
    e.performMulligan(e.P('p2'), policies.p2.chooseMulligan(e, e.P('p2'), e.P('p1')) || []);

    const canGoFaceUp = (char, card) => !!(char && typeof char.canGoFaceUp === 'function' && char.canGoFaceUp(card));

    const runOverdriveTick = (pid) => {
      const player = e.P(pid);
      const opp = e.P(e.other(pid));
      const tick = e.beginOverdriveTick(player);
      if (!tick) return;
      const choiceKey = tick.options ? policies[pid].chooseOverdrive(e, player, opp, tick.options) : null;
      e.resolveOverdriveEffect(player, opp, choiceKey, tick.card);
    };

    const prepareAttackSelection = (pid, rawChoice, isInitiator, preselectedFaceUp) => {
      const player = e.P(pid);
      const opp = e.P(e.other(pid));
      const policy = policies[pid];
      let sel = e.resolveStrikeCardSelection(player, rawChoice);
      if (!sel && !e.gameOver) {
        sel = e.resolveStrikeCardSelection(player, { type: 'wildswing' });
      }
      if (!sel) return null;

      const offer = e.setTimeOptionFor(player, sel.card, isInitiator);
      if (offer) {
        const decision = policy.shouldPaySetTimeOption(e, player, opp, sel.card, isInitiator);
        if (decision && decision.pay) {
          e.applySetTimeOption(player, opp, sel.card, decision.forceUids, decision.choiceKey);
        }
      }

      if (isInitiator && !sel.fromWildSwing && canGoFaceUp(CHARACTERS[player.characterKey], sel.card)) {
        const wantsFaceUp = policy.chooseFaceUp(e, player, opp, sel.card, isInitiator, preselectedFaceUp);
        if (wantsFaceUp) {
          sel.faceUp = true;
          e.setFaceUpThisStrike(player, true);
        }
      }

      const crit = policy.chooseCritical(e, player, opp, sel.card, sel.fromWildSwing, isInitiator, pendingFreeCritical[pid]);
      pendingFreeCritical[pid] = false;
      if (crit && crit.pay) {
        if (!crit.free && e.canPayCritical(player)) {
          const spent = e.spendGauge(player, 1);
          player.discard.push(...spent);
        }
        sel.criticalPaid = true;
      } else {
        sel.criticalPaid = false;
      }

      const pChar = CHARACTERS[player.characterKey];
      if (pChar && pChar.hasFuha && Array.isArray(player.fuhaCards) && player.fuhaCards.length > 0 && !sel.fromWildSwing) {
        let wantFuha = 0;
        if (rawChoice && rawChoice.fuhaSpent != null) {
          wantFuha = rawChoice.fuhaSpent | 0;
        } else if (typeof policy.chooseFuhaSpend === 'function') {
          wantFuha = policy.chooseFuhaSpend(e, player, opp, sel.card, isInitiator) | 0;
        }
        const maxSpend = sel.card && sel.card.allowsExtraFuhaSpend ? player.fuhaCards.length : Math.min(1, player.fuhaCards.length);
        const clamped = Math.max(0, Math.min(maxSpend, wantFuha));
        sel.fuhaSpent = clamped > 0 ? e.spendFuha(player, clamped) : 0;
      } else {
        sel.fuhaSpent = 0;
      }
      if (pChar && pChar.hasKunai && (player.kunai || 0) >= 1 && !sel.fromWildSwing && !sel.card.alwaysMiss) {
        let wantKunai = 'none';
        if (rawChoice && rawChoice.kunaiMode) {
          wantKunai = rawChoice.kunaiMode;
        } else if (typeof policy.chooseKunaiMode === 'function') {
          wantKunai = policy.chooseKunaiMode(e, player, opp, sel.card, isInitiator) || 'none';
        }
        const valid = player.exceeded ? (wantKunai === 'both' ? 'both' : 'none') : ((wantKunai === 'pow' || wantKunai === 'spd') ? wantKunai : 'none');
        if (valid !== 'none' && e.spendSetTimeKunai(player)) {
          sel.kunaiMode = valid;
        } else {
          sel.kunaiMode = 'none';
        }
      } else {
        sel.kunaiMode = 'none';
      }
      return sel;
    };

    const executeStrike = (initiatorId, preselectedAttackerSel = null) => {
      const defenderId = e.other(initiatorId);
      const initiator = e.P(initiatorId);
      const defender = e.P(defenderId);
      const initPolicy = policies[initiatorId];
      const defPolicy = policies[defenderId];

      const oppSetsFirst = !preselectedAttackerSel && e.hasOpponentSetsFirstBoost(initiator);
      const makeOppSetHint = (sel) => ({
        fromWildSwing: !!(sel && sel.fromWildSwing),
        isEX: !!(sel && sel.isEX),
        cardsCommitted: sel ? (sel.fromWildSwing ? 0 : (sel.isEX ? 2 : 1)) : 0,
        faceUpCardKey: (sel && sel.faceUp && !sel.fromWildSwing && sel.card) ? sel.card.key : null,
      });

      const resolveDefenderSel = (knownAttackerSel) => {
        const reading = e.consumeReading();
        const oppKnownStrike = (knownAttackerSel && knownAttackerSel.faceUp && !knownAttackerSel.fromWildSwing) ? knownAttackerSel : null;
        const oppSetHint = knownAttackerSel ? makeOppSetHint(knownAttackerSel) : null;
        let sel = null;
        if (defender.chargedCard) {
          const policyChoice = typeof defPolicy.chooseStrike === 'function'
            ? defPolicy.chooseStrike(e, defender, initiator, { iAmInitiator: false, oppKnownStrike, oppSetHint })
            : null;
          let rawD = null;
          if (policyChoice && (policyChoice.type === 'charged' || policyChoice.type === 'ex_charged')) {
            if (policyChoice.type === 'ex_charged') {
              const partner = defender.hand.find(c => c.uid === policyChoice.uid2 && c.key === defender.chargedCard.key);
              if (partner && e.canPayStrikeCard(defender, defender.chargedCard, { isEX: true, secondCard: partner })) {
                rawD = { type: 'ex_charged', uid2: partner.uid };
              }
            }
            if (!rawD) rawD = { type: 'charged' };
          } else {
            const matchInHand = defender.hand.find(c => c.key === defender.chargedCard.key);
            const canEx = !!(matchInHand && !defender.chargedCard.alwaysMiss && e.canPayStrikeCard(defender, defender.chargedCard, { isEX: true, secondCard: matchInHand }));
            rawD = canEx && defender.hand.length >= 2 ? { type: 'ex_charged', uid2: matchInHand.uid } : { type: 'charged' };
          }
          sel = prepareAttackSelection(defenderId, rawD, false, undefined);
        } else if (e.mustWildSwing(initiator, defender)) {
          sel = prepareAttackSelection(defenderId, { type: 'wildswing' }, false, false);
        } else if (reading && reading.boosterId === initiatorId) {
          const forcedCopies = defender.hand.filter(c => c.key === reading.cardKey);
          if (forcedCopies.length > 0) {
            if (forcedCopies.length >= 2 && defender.hand.length >= 3) {
              const rawD = defPolicy.chooseStrike(e, defender, initiator, { iAmInitiator: false, handOverride: forcedCopies, oppKnownStrike, oppSetHint });
              if (rawD && rawD.type === 'ex') {
                sel = prepareAttackSelection(defenderId, rawD, false, rawD.faceUp);
              }
            }
            if (!sel) {
              sel = prepareAttackSelection(defenderId, { type: 'hand', uid: forcedCopies[0].uid }, false, undefined);
            }
          } else {
            e.recordHandReveal(defender);
          }
        }
        if (!sel && !e.gameOver) {
          if (defender.hand.length === 0) {
            sel = prepareAttackSelection(defenderId, { type: 'wildswing' }, false, false);
          } else {
            const rawD = defPolicy.chooseStrike(e, defender, initiator, { iAmInitiator: false, oppKnownStrike, oppSetHint });
            sel = prepareAttackSelection(defenderId, rawD, false, rawD && rawD.faceUp);
          }
        }
        return sel;
      };

      const resolveInitiatorSel = (oppSetHint = null) => {
        if (initiator.chargedCard) {
          const activeReadingKey = (e._reading && e._reading.boosterId === initiatorId) ? e._reading.cardKey : null;
          const policyChoice = typeof initPolicy.chooseStrike === 'function'
            ? initPolicy.chooseStrike(e, initiator, defender, { iAmInitiator: true, activeReadingKey, oppSetHint })
            : null;
          let rawA = null;
          if (policyChoice && (policyChoice.type === 'charged' || policyChoice.type === 'ex_charged')) {
            if (policyChoice.type === 'ex_charged') {
              const partner = initiator.hand.find(c => c.uid === policyChoice.uid2 && c.key === initiator.chargedCard.key);
              if (partner && e.canPayStrikeCard(initiator, initiator.chargedCard, { isEX: true, secondCard: partner })) {
                rawA = { type: 'ex_charged', uid2: partner.uid };
              }
            }
            if (!rawA) rawA = { type: 'charged' };
          } else {
            const matchInHand = initiator.hand.find(c => c.key === initiator.chargedCard.key);
            const canEx = !!(matchInHand && !initiator.chargedCard.alwaysMiss && e.canPayStrikeCard(initiator, initiator.chargedCard, { isEX: true, secondCard: matchInHand }));
            rawA = canEx && initiator.hand.length >= 2 ? { type: 'ex_charged', uid2: matchInHand.uid } : { type: 'charged' };
          }
          return prepareAttackSelection(initiatorId, rawA, true, undefined);
        }
        if (initiator.hand.length === 0) {
          return prepareAttackSelection(initiatorId, { type: 'wildswing' }, true, undefined);
        }
        const activeReadingKey = (e._reading && e._reading.boosterId === initiatorId) ? e._reading.cardKey : null;
        const rawA = initPolicy.chooseStrike(e, initiator, defender, { iAmInitiator: true, activeReadingKey, oppSetHint });
        return prepareAttackSelection(initiatorId, rawA, true, rawA && rawA.faceUp);
      };

      let aSel = preselectedAttackerSel;
      let dSel = null;
      if (oppSetsFirst) {
        dSel = resolveDefenderSel(null);
        if (!dSel) return null;
        aSel = resolveInitiatorSel(makeOppSetHint(dSel));
        if (!aSel) return null;
      } else {
        if (!aSel) aSel = resolveInitiatorSel(null);
        if (!aSel) return null;
        dSel = resolveDefenderSel(aSel);
        if (!dSel) return null;
      }

      initiator.turnState.strikeThisTurn = true;
      const gaugePay = { [initiatorId]: !!aSel.criticalPaid, [defenderId]: !!dSel.criticalPaid };
      return e.runStrikeAuto({ initiator: initiatorId, attackerSel: aSel, defenderSel: dSel, gaugePay }, (req) => {
        return policies[req.playerId].resolveStrikeRequest(e, req);
      });
    };

    const finishNonStrikeTurn = (pid) => {
      pendingCancelPlan[pid] = null;
      const player = e.P(pid);
      const opp = e.P(e.other(pid));
      const maxHand = e.getMaxHandSize(player.characterKey);
      e.checkBoostExpiry(player);
      let eotDrawOpts = {};
      if (CHARACTERS[player.characterKey] && CHARACTERS[player.characterKey].endOfTurnDrawChoice && player.exceeded &&
          !(player.turnState && player.turnState.skipDrawStep) && !player._astralPending &&
          policies[pid] && typeof policies[pid].chooseDanEotDraw === 'function') {
        eotDrawOpts = policies[pid].chooseDanEotDraw(e, player, opp) || {};
      }
      e.endOfTurnDraw(player, eotDrawOpts);
      if (e.gameOver) return { nextActive: null, sameTurnContinue: false };
      if (player.hand.length > maxHand) {
        policies[pid].chooseDiscardToMaxHand(e, player, opp);
      }
      const char = CHARACTERS[player.characterKey];
      if (char && char.revertOnNonStrikeTurn && player.exceeded && !player.turnState.strikeThisTurn) {
        e.doRevert(player);
      }
      if (player.extraActionsRemaining > 0) {
        player.extraActionsRemaining -= 1;
        e.checkStartOfTurnExpiry(player);
        return { nextActive: pid, sameTurnContinue: true };
      }
      e.tickEndOfTurnPoison(player);
      if (player.advantage) {
        player.advantage = false;
        if (player.turnState) player.turnState.hadAdvantageThisTurn = true;
        e.checkStartOfTurnExpiry(player);
        return { nextActive: pid, sameTurnContinue: true };
      }
      e.clearAdvantage();
      const nextId = e.other(pid);
      e.beginTurn(nextId);
      e.checkStartOfTurnExpiry(e.P(nextId));
      runOverdriveTick(nextId);
      return { nextActive: nextId, sameTurnContinue: false };
    };

    const handlePendingRangeDiscard = () => {
      const pending = e.pendingRangeDiscard;
      if (!pending) return;
      const targetPlayer = e.P(pending.playerId);
      const matchingCards = pending.matchingUids.map(uid => targetPlayer.hand.find(c => c.uid === uid)).filter(Boolean);
      const uid = matchingCards.length > 0 ? policies[pending.playerId].choosePendingRangeDiscard(e, targetPlayer, matchingCards) : null;
      if (uid) e.resolvePendingRangeDiscard(uid);
      else e.pendingRangeDiscard = null;
    };

    const runHandToGaugeAction = (pid, plannedKeys = null) => {
      const player = e.P(pid);
      const opp = e.P(e.other(pid));
      const max = CHARACTERS[player.characterKey].action.maxHandToGauge(player);
      let uids = null;
      if (Array.isArray(plannedKeys) && plannedKeys.length > 0) {
        const used = new Set();
        uids = [];
        for (const k of plannedKeys) {
          if (uids.length >= max) break;
          const match = player.hand.find(c => c.key === k && !used.has(c.uid));
          if (match) { used.add(match.uid); uids.push(match.uid); }
        }
        if (uids.length === 0) uids = null;
      }
      if (!uids) {
        const n = policies[pid].chooseHandToGaugeCount(e, player, opp, max);
        if (!n || n <= 0) return finishNonStrikeTurn(pid);
        uids = policies[pid].chooseHandToGaugeUids(e, player, opp, n);
      }
      if (!uids || uids.length === 0) return finishNonStrikeTurn(pid);
      e.startRound();
      let moved = 0;
      for (const uid of uids) {
        const idx = player.hand.findIndex(c => c.uid === uid);
        if (idx === -1) continue;
        const [card] = player.hand.splice(idx, 1);
        player.gauge.push(card);
        e.consumeKnownHandKey(player, card.key);
        moved++;
      }
      if (moved > 0) e.draw(player, moved);
      return finishNonStrikeTurn(pid);
    };

    const resolveHeadlessForceUids = (pid, need, action, excludeUids = null, payOpts = {}) => {
      if (need <= 0) return [];
      const player = e.P(pid);
      const opp = e.P(e.other(pid));
      if (action && (Array.isArray(action.forceUids) || Array.isArray(action.forceCardKeys))) {
        const resolved = e._resolveForceUidsForNeutral(player, need, action, excludeUids, payOpts);
        if (resolved) return resolved;
      }
      return policies[pid].chooseForcePayment(e, player, opp, need, excludeUids, payOpts);
    };

    let turnsExecuted = 0;
    while (!e.gameOver && !e.winner && turnsExecuted < maxTurns) {
      turnsExecuted++;
      const pid = e.active;
      const player = e.P(pid);
      const opp = e.P(e.other(pid));
      const policy = policies[pid];

      let chainedSameTurn = true;
      let chainGuard = 0;
      while (chainedSameTurn && !e.gameOver && !e.winner && chainGuard++ < 16) {
        chainedSameTurn = false;
        let action = null;
        if (pendingCancelPlan[pid]) {
          const plan = pendingCancelPlan[pid];
          pendingCancelPlan[pid] = null;
          if (plan.secondBoostUid && player.hand.some(c => c.uid === plan.secondBoostUid)) {
            action = { type: 'boost', uid: plan.secondBoostUid, cancelPlan: plan.followUp ? { followUp: plan.followUp } : null };
          } else if (plan.followUp === 'strike') {
            action = { type: 'strike' };
          } else if (plan.followUp === 'exceed' && e.canExceed(player)) {
            action = { type: 'exceed' };
          }
        }
        if (!action) {
          action = policy.chooseAction(e, player, opp);
        }
        if (!action || !action.type) {
          action = { type: 'prepare' };
          illegalFallbacks++;
        }

        if (action.type === 'strike') {
          actionCounts[pid].strike++;
          const res = executeStrike(pid);
          if (e.gameOver || e.winner || !res) break;
          const nextId = res.nextActive;
          e.beginTurn(nextId);
          e.checkStartOfTurnExpiry(e.P(nextId));
          runOverdriveTick(nextId);
          break;
        }

        if (action.type === 'exceed') {
          if (!e.canExceed(player)) {
            illegalFallbacks++;
            e.startRound();
            e.draw(player, 1);
            finishNonStrikeTurn(pid);
            break;
          }
          actionCounts[pid].exceed++;
          e.startRound();
          const res = e.doExceed(player, {
            deferHandToGauge: true,
            exceedMoveDir: action.exceedMoveDir,
            exceedRetreatSteps: action.exceedRetreatSteps,
          });
          if (e.usesWhirlwind(player) && !e.gameOver) {
            const dir = opp.pos >= player.pos ? 1 : -1;
            e.applyExceedWhirlwind(player, opp, { kind: 'place', space: e.clampPos(player.pos + dir) });
          }
          if (res.mayHandToGauge && player.hand.length > 0) {
            let pickUid = action.handToGaugeUid || null;
            if (!pickUid && action.handToGaugeKey) {
              const found = player.hand.find(c => c.key === action.handToGaugeKey);
              if (found) pickUid = found.uid;
            }
            if (!pickUid && action.handToGaugeUid !== null && action.handToGaugeKey !== null) {
              pickUid = policy.chooseExceedHandToGaugeUid(e, player, opp);
            }
            const idx = pickUid ? player.hand.findIndex(c => c.uid === pickUid) : -1;
            if (idx !== -1) {
              const [card] = player.hand.splice(idx, 1);
              player.gauge.push(card);
              e.consumeKnownHandKey(player, card.key);
            }
          }
          if (res.mayStrike) {
            const wantsStrike = typeof action.followUpStrike === 'boolean'
              ? action.followUpStrike
              : !!policy.wantsExceedFollowupStrike(e, player, opp);
            if (wantsStrike) {
              const sRes = executeStrike(pid);
              if (!e.gameOver && !e.winner && sRes) {
                e.beginTurn(sRes.nextActive);
                e.checkStartOfTurnExpiry(e.P(sRes.nextActive));
                runOverdriveTick(sRes.nextActive);
              }
              break;
            }
          }
          if (res.mayDiscardToFuha > 0 && player.discard.length > 0) {
            const fUids = typeof policy.chooseExceedDiscardToFuhaUids === 'function'
              ? policy.chooseExceedDiscardToFuhaUids(e, player, opp, res.mayDiscardToFuha)
              : null;
            e.addDiscardCardsToFuha(player, fUids);
          }
          if (res.mayAction) {
            const exChar = CHARACTERS[player.characterKey];
            if (exChar && exChar.action && exChar.action.needsHandToChargeChoice) {
              const wantsCharge = typeof action.followUpAction === 'boolean' ? action.followUpAction : true;
              if (wantsCharge && !player.chargedCard && player.hand.length > 0) {
                const cKey = action.chargeCardKey || action.chargeKey || null;
                const byKey = cKey ? player.hand.find(c => c.key === cKey) : null;
                const cUid = byKey
                  ? byKey.uid
                  : (typeof policy.chooseChargeCardUid === 'function'
                    ? policy.chooseChargeCardUid(e, player, opp)
                    : e.chooseDefaultChargeCard(player, opp));
                if (cUid) e.setCardAsCharge(player, cUid);
              }
            } else if ((typeof action.followUpAction === 'boolean' ? action.followUpAction : true) && player.hand.length >= 1) {
              runHandToGaugeAction(pid, Array.isArray(action.handToGaugeKeys) ? action.handToGaugeKeys : null);
              break;
            }
          }
          finishNonStrikeTurn(pid);
          break;
        }

        if (action.type === 'burst') {
          const boostUid = action.boostUid || ((player.boostsInPlay.find(b => b.card && b.card.key === action.cardKey && b.card.boost && b.card.boost.grantsBurstAction) || {}).card || {}).uid;
          if (!boostUid) {
            illegalFallbacks++;
            e.startRound();
            e.draw(player, 1);
            finishNonStrikeTurn(pid);
            break;
          }
          actionCounts[pid].burst++;
          e.startRound();
          e.useBurstAction(player, boostUid);
          finishNonStrikeTurn(pid);
          break;
        }

        if (action.type === 'discard_opp_boost') {
          let targetList = null;
          let boostEntry = null;
          for (const list of [opp.boostsInPlay, player.boostsInPlay]) {
            const found = list.find(b =>
              b.card &&
              b.ownerId !== player.id &&
              (b.card.uid === action.boostUid || b.card.key === action.cardKey) &&
              b.card.boost &&
              b.card.boost.oppSpendForceToDiscard
            );
            if (found) {
              targetList = list;
              boostEntry = found;
              break;
            }
          }
          const cost = boostEntry ? (boostEntry.card.boost.oppSpendForceToDiscard || 2) : 2;
          const uids = boostEntry
            ? e._resolveForceUidsForNeutral(player, cost, action, null, { afterEndTurnDraw: true })
            : null;
          if (!boostEntry || !targetList || !uids) {
            illegalFallbacks++;
            e.startRound();
            e.draw(player, 1);
            finishNonStrikeTurn(pid);
            break;
          }
          actionCounts[pid].discard_opp_boost++;
          e.startRound();
          e.payForceFromHandOrGauge(player, uids, `discarding ${boostEntry.card.name}`);
          const bIdx = targetList.findIndex(b => b === boostEntry);
          if (bIdx !== -1) {
            targetList.splice(bIdx, 1);
            const owner = (boostEntry.ownerId && e.P(boostEntry.ownerId)) || opp;
            owner.discard.push(boostEntry.card);
            e.logMsg(`${player.name} spends ${cost} Force to discard ${boostEntry.card.name}.`, 'boost', player.id);
          }
          finishNonStrikeTurn(pid);
          break;
        }

        if (action.type === 'action') {
          const char = CHARACTERS[player.characterKey];
          if (!char || !char.action || (char.action.normalOnly && player.exceeded)) {
            illegalFallbacks++;
            e.startRound();
            e.draw(player, 1);
            finishNonStrikeTurn(pid);
            break;
          }
          actionCounts[pid].action++;
          if (char.action.needsHandToGaugeChoice) {
            runHandToGaugeAction(pid, Array.isArray(action.handToGaugeKeys) ? action.handToGaugeKeys : null);
            break;
          }
          if (char.action.needsHandToChargeChoice) {
            if (!player.chargedCard && player.hand.length > 0) {
              e.startRound();
              const byKey = action.chargeCardKey ? player.hand.find(c => c.key === action.chargeCardKey) : null;
              const cUid = byKey
                ? byKey.uid
                : (typeof policy.chooseChargeCardUid === 'function'
                  ? policy.chooseChargeCardUid(e, player, opp)
                  : e.chooseDefaultChargeCard(player, opp));
              if (cUid) e.setCardAsCharge(player, cUid);
            } else {
              illegalFallbacks++;
            }
            finishNonStrikeTurn(pid);
            break;
          }
          if (char.action.needsHandToFuhaChoice) {
            if ((player.fuhaCards || []).length < 3 && player.hand.length > 0) {
              e.startRound();
              const byKey = action.fuhaCardKey ? player.hand.find(c => c.key === action.fuhaCardKey) : null;
              const fUid = byKey
                ? byKey.uid
                : (typeof policy.chooseFuhaCardUid === 'function'
                  ? policy.chooseFuhaCardUid(e, player, opp)
                  : e.chooseDefaultFuhaCard(player, opp));
              if (fUid) e.addCardFromHandToFuha(player, fUid);
            } else {
              illegalFallbacks++;
            }
            finishNonStrikeTurn(pid);
            break;
          }
          if (char.action.needsDeckLook) {
            e.startRound();
            const peeked = e.peekTopN(player, char.action.needsDeckLook);
            if (peeked.length) {
              const best = policy.chooseDeckLookDraw(e, player, opp, peeked);
              e.resolveDeckLookChoice(player, opp, peeked, best ? best.uid : null, 'draw');
            }
            finishNonStrikeTurn(pid);
            break;
          }
          const actionCost = e.actionForceCostFor(player);
          if (actionCost > 0) {
            const uids = resolveHeadlessForceUids(pid, actionCost, action, null, { afterEndTurnDraw: true });
            if (!uids) {
              illegalFallbacks++;
              finishNonStrikeTurn(pid);
              break;
            }
            e.startRound();
            e.payForceFromHandOrGauge(player, uids, 'character action');
          } else {
            e.startRound();
          }
          const arg = action.galsiaAction || (action.targetSpace != null ? action.targetSpace : (action.steps != null ? action.steps : action.direction));
          const res = char.action.resolve(e, player, opp, arg) || {};
          const wantsActionStrike = res.triggersStrike || (
            res.mayStrike && (
              typeof action.followUpStrike === 'boolean'
                ? action.followUpStrike
                : !!policy.wantsExceedFollowupStrike(e, player, opp)
            )
          );
          if (wantsActionStrike) {
            if (res.triggersStrike) player.turnState.actionStrikeThisTurn = true;
            const sRes = executeStrike(pid);
            if (!e.gameOver && !e.winner && sRes) {
              e.beginTurn(sRes.nextActive);
              e.checkStartOfTurnExpiry(e.P(sRes.nextActive));
              runOverdriveTick(sRes.nextActive);
            }
            break;
          }
          finishNonStrikeTurn(pid);
          break;
        }

        if (action.type === 'changecards') {
          actionCounts[pid].changecards++;
          e.startRound();
          const char = CHARACTERS[player.characterKey];
          let uids = [];
          if (Array.isArray(action.uids) && action.uids.length > 0) {
            const seen = new Set();
            for (const u of action.uids) {
              if (!seen.has(u) && e.findCardInHandOrGauge(player, u)) {
                seen.add(u);
                uids.push(u);
              }
            }
          }
          if (uids.length === 0) {
            const targetN = Math.max(1, Math.min(action.n || 1, player.hand.length + player.gauge.length));
            uids = policy.chooseChangeCardsUids(e, player, opp, targetN);
          }
          const res = e.performChangeCards(player, uids);
          const wantsCcStrike = typeof action.followUpStrike === 'boolean'
            ? action.followUpStrike
            : !!policy.wantsChangeCardsFollowupStrike(e, player, opp);
          if (res.spentFromGauge > 0 && char && char.mayStrikeAfterChangeCards && char.mayStrikeAfterChangeCards(player) && wantsCcStrike) {
            const sRes = executeStrike(pid);
            if (!e.gameOver && !e.winner && sRes) {
              e.beginTurn(sRes.nextActive);
              e.checkStartOfTurnExpiry(e.P(sRes.nextActive));
              runOverdriveTick(sRes.nextActive);
            }
            break;
          }
          finishNonStrikeTurn(pid);
          break;
        }

        if (action.type === 'move') {
          actionCounts[pid].move++;
          const char = CHARACTERS[player.characterKey];
          player._lastPaidMoveCrossed = false;
          let moved = false;
          let moveDir = null;
          if (Number.isInteger(action.targetSpace) && action.targetSpace !== player.pos && action.targetSpace !== opp.pos) {
            const ts = action.targetSpace;
            const movingTowardOpp = (player.pos < opp.pos && ts > player.pos) || (player.pos > opp.pos && ts < player.pos);
            const dir = movingTowardOpp ? 'advance' : 'retreat';
            const crossed = (player.pos < opp.pos && ts > opp.pos) || (player.pos > opp.pos && ts < opp.pos);
            const steps = Math.abs(ts - player.pos) - (crossed ? 1 : 0);
            const tw = e.paidMoveCostWithTailwind(player, opp, dir, steps);
            const force = tw.force;
            const uids = steps > 0 ? resolveHeadlessForceUids(pid, force, action, null, { afterEndTurnDraw: true }) : null;
            if (uids && steps > 0) {
              e.startRound();
              e.payForceFromHandOrGauge(player, uids, 'move');
              if (tw.tailwind) player._tailwindUsedThisAction = true;
              if (dir === 'advance') e.advanceSelfPaid(player, opp, steps);
              else e.retreatSelfPaid(player, opp, steps);
              moved = true;
              moveDir = dir;
            }
          }
          if (!moved) {
            const dist = e.range(player, opp);
            let dir = dist > action.target ? 'advance' : (dist < action.target ? 'retreat' : null);
            let max = dir ? e.maxUsefulSpaces(player, opp, dir) : 0;
            if (dir && max === 0) {
              const oppDir = dir === 'advance' ? 'retreat' : 'advance';
              const oppMax = e.maxUsefulSpaces(player, opp, oppDir);
              if (oppMax > 0) {
                dir = oppDir;
                max = oppMax;
              }
            }
            if (dir && max > 0) {
              const pool = [...player.hand, ...player.gauge];
              const payCap = pool.reduce((s, c) => s + e.forceValueOfCard(c), 0);
              const desired = Math.min(max, Math.abs(dist - action.target) || 1);
              for (let d = desired; d > 0; d--) {
                const force = dir === 'advance' ? e.simulateAdvance(player.pos, opp.pos, d, player).force : d;
                if (force > payCap) continue;
                const uids = policy.chooseForcePayment(e, player, opp, force, null, { afterEndTurnDraw: true });
                if (uids) {
                  e.startRound();
                  e.payForceFromHandOrGauge(player, uids, 'move');
                  if (dir === 'advance') e.advanceSelfPaid(player, opp, d);
                  else e.retreatSelfPaid(player, opp, d);
                  moved = true;
                  moveDir = dir;
                  break;
                }
              }
            }
          }
          if (!moved) {
            illegalFallbacks++;
            e.startRound();
            e.draw(player, 1);
          }
          if (moveDir === 'advance' && player._lastPaidMoveCrossed && !e.gameOver && char && char.mayStrikeOnMovePassThrough && char.mayStrikeOnMovePassThrough(player)) {
            const wantsStrike = typeof action.followUpStrike === 'boolean'
              ? action.followUpStrike
              : (typeof policy.wantsMovePassThroughStrike === 'function' ? !!policy.wantsMovePassThroughStrike(e, player, opp) : true);
            if (wantsStrike) {
              const sRes = executeStrike(pid);
              if (!e.gameOver && !e.winner && sRes) {
                e.beginTurn(sRes.nextActive);
                e.checkStartOfTurnExpiry(e.P(sRes.nextActive));
                runOverdriveTick(sRes.nextActive);
              }
              break;
            }
          }
          finishNonStrikeTurn(pid);
          break;
        }

        if (action.type === 'boost' && player.hand.length > 0) {
          const card = player.hand.find(c => c.uid === action.uid) || (action.cardKey ? player.hand.find(c => c.key === action.cardKey && c.boost) : null) || player.hand[0];
          const need = e.cardBoostForce(card);
          const excludeBoostUids = action.cancelPlan && action.cancelPlan.secondBoostUid
            ? [card.uid, action.cancelPlan.secondBoostUid]
            : card.uid;
          const endsTurnWithDraw = !(card.boost && (card.boost.bonusAction || card.boost.triggersStrike)) && !action.cancelPlan;
          const uids = need > 0 ? resolveHeadlessForceUids(pid, need, action, excludeBoostUids, { afterEndTurnDraw: endsTurnWithDraw }) : [];
          if (uids) {
            const choiceKind = card.boost && card.boost.choice && card.boost.choice.kind;
            if (choiceKind === 'deck_look') {
              actionCounts[pid].boost++;
              e.startRound();
              const res = e.playBoost(player, opp, card.uid, uids, null);
              if (!res.ok) {
                e.cancelRound();
                illegalFallbacks++;
                finishNonStrikeTurn(pid);
                break;
              }
              const peeked = e.peekTopN(player, card.boost.peekCount || 3);
              const { chosenUid, mode } = policy.chooseDeckLookAction(e, player, opp, peeked);
              const result = e.resolveDeckLookChoice(player, opp, peeked, chosenUid, mode);
              if (result.struckWith) {
                const aSel = prepareAttackSelection(pid, { type: 'decklook', card: result.struckWith }, true, undefined);
                if (aSel) {
                  const sRes = executeStrike(pid, aSel);
                  if (!e.gameOver && !e.winner && sRes) {
                    e.beginTurn(sRes.nextActive);
                    e.checkStartOfTurnExpiry(e.P(sRes.nextActive));
                    runOverdriveTick(sRes.nextActive);
                  }
                }
                break;
              }
              const bRes = result.boostResult;
              if (bRes && bRes.ok) {
                handlePendingRangeDiscard();
                const wantsDeckLookFollowupStrike = !!(bRes.mayTriggerStrike && policy.wantsBoostFollowupStrike(e, player, opp));
                if (CHARACTERS[player.characterKey].mayRetreatAfterBoost) {
                  const willStrike = !!(bRes.triggersStrike || wantsDeckLookFollowupStrike);
                  if (policy.shouldRetreatAfterBoost(e, player, opp, willStrike)) e.retreatSelf(player, opp, 1);
                }
                if (bRes.triggersStrike) {
                  const sRes = executeStrike(pid);
                  if (!e.gameOver && !e.winner && sRes) {
                    e.beginTurn(sRes.nextActive);
                    e.checkStartOfTurnExpiry(e.P(sRes.nextActive));
                    runOverdriveTick(sRes.nextActive);
                  }
                  break;
                }
                if (bRes.bonusAction) { chainedSameTurn = true; continue; }
                if (wantsDeckLookFollowupStrike) {
                  if (bRes.freeCriticalOnFollowupStrike) pendingFreeCritical[pid] = true;
                  const sRes = executeStrike(pid);
                  if (!e.gameOver && !e.winner && sRes) {
                    e.beginTurn(sRes.nextActive);
                    e.checkStartOfTurnExpiry(e.P(sRes.nextActive));
                    runOverdriveTick(sRes.nextActive);
                  }
                  break;
                }
                if (bRes.card.boost.cancelable && !bRes.cannotCancel && e.gaugeCount(player) >= 1 && policy.shouldCancel(e, player, opp, bRes.card, null)) {
                  actionCounts[pid].cancel++;
                  const spent = e.spendGauge(player, 1);
                  player.discard.push(...spent);
                  player.turnState.canceledThisTurn = true;
                  const hookResult = e.triggerOnCancelHooks(player, opp);
                  if (hookResult && hookResult.needsMovementChoice) {
                    const dir = policy.chooseCancelMoveDirection(e, player, opp, hookResult.moveAmount);
                    if (dir === 'advance') e.advanceSelf(player, opp, hookResult.moveAmount, true);
                    else if (dir === 'retreat') e.retreatSelf(player, opp, hookResult.moveAmount);
                  }
                  chainedSameTurn = true;
                  continue;
                }
              }
              finishNonStrikeTurn(pid);
              break;
            }

            const extra = policy.chooseBoostExtra(e, player, opp, card, uids);
            e.startRound();
            const res = e.playBoost(player, opp, card.uid, uids, extra);
            if (!res.ok) {
              e.cancelRound();
              illegalFallbacks++;
              finishNonStrikeTurn(pid);
              break;
            }
            actionCounts[pid].boost++;
            handlePendingRangeDiscard();
            const wantsBoostFollowupStrike = !!(res.mayTriggerStrike && (
              typeof action.followUpStrike === 'boolean'
                ? action.followUpStrike
                : !!policy.wantsBoostFollowupStrike(e, player, opp)
            ));
            if (CHARACTERS[player.characterKey].mayRetreatAfterBoost) {
              const willStrike = !!(res.triggersStrike || wantsBoostFollowupStrike);
              const wantsRetreat = typeof action.retreatAfterBoost === 'boolean'
                ? action.retreatAfterBoost
                : policy.shouldRetreatAfterBoost(e, player, opp, willStrike);
              if (wantsRetreat) e.retreatSelf(player, opp, 1);
            }
            if (CHARACTERS[player.characterKey].mayMove1AfterContinuousBoost && player.exceeded && res.card && res.card.boost && res.card.boost.continuous) {
              const moveChoice = typeof action.moveAfterContinuousBoost === 'string'
                ? action.moveAfterContinuousBoost
                : (typeof policy.chooseMoveAfterContinuousBoost === 'function'
                  ? policy.chooseMoveAfterContinuousBoost(e, player, opp, !!res.triggersStrike)
                  : null);
              if (moveChoice === 'advance') e.advanceSelf(player, opp, 1, true);
              else if (moveChoice === 'retreat') e.retreatSelf(player, opp, 1);
            }
            if (res.triggersStrike) {
              const sRes = executeStrike(pid);
              if (!e.gameOver && !e.winner && sRes) {
                e.beginTurn(sRes.nextActive);
                e.checkStartOfTurnExpiry(e.P(sRes.nextActive));
                runOverdriveTick(sRes.nextActive);
              }
              break;
            }
            if (res.bonusAction) {
              chainedSameTurn = true;
              continue;
            }
            if (wantsBoostFollowupStrike) {
              if (res.freeCriticalOnFollowupStrike) pendingFreeCritical[pid] = true;
              const sRes = executeStrike(pid);
              if (!e.gameOver && !e.winner && sRes) {
                e.beginTurn(sRes.nextActive);
                e.checkStartOfTurnExpiry(e.P(sRes.nextActive));
                runOverdriveTick(sRes.nextActive);
              }
              break;
            }
            const canCancelBoost = !!(card.boost && card.boost.cancelable && !res.cannotCancel && e.gaugeCount(player) >= 1);
            const wantsCancelBoost = canCancelBoost && (
              typeof action.cancel === 'boolean'
                ? action.cancel
                : !!policy.shouldCancel(e, player, opp, card, action.cancelPlan || null)
            );
            if (wantsCancelBoost) {
              actionCounts[pid].cancel++;
              const spent = e.spendGauge(player, 1);
              player.discard.push(...spent);
              player.turnState.canceledThisTurn = true;
              const hookResult = e.triggerOnCancelHooks(player, opp);
              if (hookResult && hookResult.needsMovementChoice) {
                const dir = action.cancelMoveDirection || policy.chooseCancelMoveDirection(e, player, opp, hookResult.moveAmount);
                if (dir === 'advance') e.advanceSelf(player, opp, hookResult.moveAmount, true);
                else if (dir === 'retreat') e.retreatSelf(player, opp, hookResult.moveAmount);
              }
              pendingCancelPlan[pid] = action.cancelPlan || null;
              chainedSameTurn = true;
              continue;
            }
            finishNonStrikeTurn(pid);
            break;
          }
          illegalFallbacks++;
          e.startRound();
          e.draw(player, 1);
          finishNonStrikeTurn(pid);
          break;
        }

        if (action.type === 'reshuffle' && !player.reshuffleUsed) {
          actionCounts[pid].reshuffle++;
          e.startRound();
          e.manualReshuffle(player);
          finishNonStrikeTurn(pid);
          break;
        }

        if (action.type === 'prepare') {
          actionCounts[pid].prepare++;
          e.startRound();
          e.draw(player, 1);
          if (e.usesWhirlwind(player) && !e.gameOver) {
            const wd = action.windDraft != null
              ? action.windDraft
              : (player.whirlwindPos != null && player.whirlwindPos !== opp.pos && Math.abs(player.whirlwindPos - player.pos) <= 2
                ? (player.exceeded ? 'move_2' : 'move_1')
                : 'place_ahead');
            e.applyWindDraft(player, opp, wd);
          }
          e.recordObservation(player, {
            type: 'prepare',
            handAfter: player.hand.length,
            deckAfter: player.deck.length,
          });
          finishNonStrikeTurn(pid);
          break;
        }

        // Unrecognized or illegal action fallback
        illegalFallbacks++;
        e.startRound();
        e.draw(player, 1);
        finishNonStrikeTurn(pid);
        break;
      }
    }

    const p1 = e.P('p1'), p2 = e.P('p2');
    const reason = e.winner
      ? (e.winReason === 'fatality' ? 'fatality' : (p1.life <= 0 || p2.life <= 0) ? 'ko' : 'deckout')
      : 'turn_cap';

    return {
      seed,
      p1Char,
      p2Char,
      winner: e.winner || null,
      reason,
      turns: e.turn,
      rounds: e.roundNum,
      p1Life: p1.life,
      p2Life: p2.life,
      p1ReshuffleUsed: !!p1.reshuffleUsed,
      p2ReshuffleUsed: !!p2.reshuffleUsed,
      actionCounts,
      illegalFallbacks,
      engine: e,
    };
  }
}


