// ===== cards.js =====
// ============================================================
// CARD DATA — Exceed POC (Ryu vs Ken, base S1 ruleset + Criticals)
// ============================================================
// Simplifications remaining from the full rulebook (documented for the player too):
//  - "Up to X" self-movement effects that are NOT core strategic decisions
//    (e.g. Metsu Hadoken's "After: Move up to 2") resolve to the max amount
//    toward the opponent, to avoid a UI pause for a low-stakes choice.
// Everything else — Grasp's push, Block's reactive Force-for-Armor, Focus's
// Reading, Knee Bash's initiator range bonus, EX Strikes, and Criticals (see
// below) — is fully implemented, including pausing strike resolution for real
// decisions.
//
// CRITICALS: when setting ANY attack card during a Strike (attacker's card,
// defender's card, whether from hand, EX, or Wild Swing), a "Street Fighter"
// character (CHARACTERS[key].isStreetFighter === true) may pay 1 Gauge. If paid,
// ALL "Critical:" text on that card — and on the character's own ability, if it
// has any — applies for that one Strike only. If not paid, any Critical text on
// the card simply does nothing. You may pay even on a card with no Critical text
// at all (bluffing is legal and, per the rules, indistinguishable from a real
// Critical from the opponent's point of view until it resolves).
//
// A card's Critical effect lives in its own `critical` field, structurally
// parallel to `hooks` (statMods/before/hit/after/ignoreArmor/ignoreGuard), gated
// in engine.js's resolveStrikeSteps/activateStep by whether that side actually
// paid this Strike. `criticalText` is the display string shown as "Critical: ..."
// under the card's normal text.
//
// CONFIRMED (read directly from the project's Exceed_Frame_Data_card_reference.xlsx
// this session — every Ryu/Ken card's "Attack Effect" column, plus the Normals sheet
// and both characters' Innate/Exceed ability text):
//   - Ryu's Hadoken:              Critical: +2 Speed.
//   - Ryu's One Inch Punch:       Critical: +2 Armor.
//   - Ryu's Shoryuken:            Critical, Before: Close 1.
//   - Ryu's Donkey Kick, Tatsumaki Senpukyaku, Metsu Hadoken, Metsu Shoryuken:
//     no Critical text.
//   - Ken's Axe Kick:             Critical: +2 Speed. (base card separately also has
//     an always-on, non-Critical "Before: Close 1" — see the fix note on that card
//     below; don't confuse the two, they're on separate un-joined lines in the source.)
//   - Ken's Hadoken:              Critical: +2 Power.
//   - Ken's Knee Bash:            Critical, Before: Close 2.
//   - Ken's Shoryuken:            Critical, Before: Close 1.
//   - Ken's Tatsumaki Senpukyaku, Guren Senpukyaku, Shinryuken: no Critical text.
//   - Neither character's shared Normals pool has any Critical text on any card.
//   - Neither Ryu's nor Ken's own Innate/Exceeded character-ability text has a
//     Critical component ("...and on your character's ability, if it has any" in the
//     rule — confirmed: neither does, for this pair).
// This is now the FULL roster (Ryu + Ken + every shared Normal) — nothing left
// unconfirmed for the characters currently in the game. If a new character is added
// later, re-check the same three things (Specials, Ultras, and Innate/Exceed text)
// for them specifically before assuming they have no Criticals.
//
// CAMMY (added this session): Critical text confirmed from the same spreadsheet —
//   Cannonball: Critical Ignore Guard. Razor's Edge Slicer: Critical, attacks at
//   range 4-5 don't hit you. Spiral Arrow: Critical +1 Armor, +4 Guard. Cannon
//   Spike, Dive Kick, CQC, Gyro Drive Smasher: no Critical text. Her own
//   Innate/Exceeded ability text has no Critical component either.
//
// ZANGIEF (added this session): Critical text confirmed from the same
//   spreadsheet — Atomic Suplex: Critical, After: Close 3. Banishing Flat:
//   Critical, attacks at range 4+ don't hit you. Flying Power Bomb: Critical
//   Stun Immunity. Double Lariat: Critical, After: Move 1 or 2. Spinning
//   Piledriver, Siberian Blizzard, Ultimate Atomic Buster: no Critical text on
//   the card itself. His own Innate/Exceeded ability text IS itself a Critical
//   mechanic — unlike every other character so far, his passive GRANTS an extra
//   Critical clause onto whatever card he sets (see
//   CHARACTERS.zangief.extraCriticalStatsIfOpponentAtRange1 in this file and the
//   liveStats computation in engine.js) rather than just having ordinary
//   Critical text of its own.
// ============================================================

// A "hook" receives a `ctx` (see engine.js) and may read/mutate it.
// All numeric base stats are plain numbers; range is [min,max] or null.
// interactiveHit: 'grasp_move' marks a card whose Hit effect requires a
// yielded decision (amount + direction) rather than a plain function — see
// activateStep() in engine.js, which is the ONLY place that yields.

const NORMALS = [
  {
    key: 'assault', name: 'Assault', type: 'normal', owner: 'shared',
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 2. Hit: Advantage.',
    boostText: 'Retreat up to 4.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Assault'); },
    },
    boost: { force: 0, continuous: false, moveSpec: { kind: 'retreat', min: 0, max: 4 },
      choice: { kind: 'self_retreat', min: 0, max: 4 },
      resolve(ctx) {
        const st = ctx.advanceSteps != null ? Math.max(0, Math.min(4, ctx.advanceSteps)) : 4;
        if (st > 0) ctx.engine.retreatSelf(ctx.player, ctx.opponent, st);
      } }
  },
  {
    key: 'block', name: 'Block', type: 'normal', owner: 'shared',
    range: null, pow: 0, spd: 0, arm: 2, grd: 3, alwaysMiss: true,
    // Card text kept to the source spreadsheet's Attack/Boost Effect wording only
    // (Range shows as N/A via the stats row itself, so "Can't hit" doesn't need to
    // be spelled out in the text too; the UI-prompt aside likewise belongs in code,
    // not on the card).
    text: 'When hit, spend any amount of Force for +2 ARM for each Force.\nAfter: Add to Gauge at end of Strike.',
    boostText: 'Name a card. Opponent must discard that card or reveal hand without it.',
    hooks: { goesToGaugeEvenOnMiss: true },
    // Block's reactive Force-for-Armor is handled centrally in engine.activateStep
    // (keyed off defCard.key === 'block'), not here — it happens on the OPPONENT's
    // activation, not this card's own before/hit/after.
    boost: { force: 0, continuous: false, choice: { kind: 'card_name' },
      resolve(ctx) {
        const name = ctx.namedCardKey;
        const idx = ctx.opponent.hand.findIndex(c => c.key === name);
        if (idx !== -1) {
          const [c] = ctx.opponent.hand.splice(idx, 1);
          ctx.engine.consumeKnownHandKey(ctx.opponent, c.key);
          ctx.opponent.discard.push(c);
          ctx.engine.logMsg(`${ctx.opponent.name} discards their ${c.name} (named by Block).`);
        } else {
          ctx.engine.logMsg(`${ctx.opponent.name} reveals their hand: ${ctx.opponent.hand.map(c => c.name).join(', ') || '(empty)'} — no copy of the named card.`);
          ctx.engine.recordHandReveal(ctx.opponent);
        }
      } }
  },
  {
    key: 'cross', name: 'Cross', type: 'normal', owner: 'shared',
    range: [1, 2], pow: 3, spd: 6, arm: 0, grd: 0,
    text: 'After: Retreat 3.',
    boostText: 'Advance up to 3.',
    hooks: { after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 3); ctx.engine.logMsg(`${ctx.attacker.name} retreats ${ctx.engine.spaceWord(3)} (Cross).`); } },
    boost: { force: 0, continuous: false, moveSpec: { kind: 'advance', min: 0, max: 3 },
      choice: { kind: 'self_advance', min: 0, max: 3 },
      resolve(ctx) {
        const st = ctx.advanceSteps != null ? Math.max(0, Math.min(3, ctx.advanceSteps)) : 3;
        if (st > 0) ctx.engine.advanceSelf(ctx.player, ctx.opponent, st, true);
      } }
  },
  {
    key: 'dive', name: 'Dive', type: 'normal', owner: 'shared',
    range: [1, 1], pow: 5, spd: 4, arm: 0, grd: 0,
    // Text matches the source spreadsheet verbatim ("If side swap, cannot be hit");
    // the implementation detail of exactly how the engine tracks that (ctx.sideSwapped,
    // checked when resolving the hit) lives in the hooks below, not in this string.
    text: 'Before: Advance 3. If side swap, cannot be hit.',
    boostText: 'Discard target Boost.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true);
        const after = ctx.attacker.pos < ctx.defender.pos;
        if (before !== after) { ctx.sideSwapped = true; ctx.attacker.strikeState.unhittable = true; }
        ctx.engine.logMsg(`${ctx.attacker.name}'s Dive advances ${ctx.engine.spaceWord(3)}.${ctx.sideSwapped ? ' [Side swap detected — cannot be hit this Strike]' : ''}`);
      },
    },
    boost: { force: 0, continuous: false, choice: { kind: 'boost_target' }, discardsOppBoost: true,
      resolve(ctx) { ctx.engine.discardOpponentContinuousBoost(ctx.opponent, ctx.targetBoostUid); } }
  },
  {
    key: 'focus', name: 'Focus', type: 'normal', owner: 'shared',
    range: [1, 2], pow: 4, spd: 1, arm: 2, grd: 5,
    // Fix (found while generalizing this mechanic for Zangief's Double Lariat,
    // which has the identical property with EXPLICIT card text): Focus's
    // engine-enforced movement immunity (`_focusActive`, now driven by the
    // generic `movementImmune` field below instead of a hardcoded key check) was
    // never actually mentioned in this card's displayed `text` — a pre-existing
    // documentation gap, now fixed alongside the generalization.
    text: "Opponents can't move you. After: Draw 1.",
    boostText: 'Name a Normal and Strike. Opponent must Strike with that card or reveal their hand without it.',
    hooks: { after(ctx) { ctx.engine.draw(ctx.attacker, 1); ctx.engine.logMsg(`${ctx.attacker.name} draws 1 (Focus).`); } , movementImmune: true },
    boost: { force: 0, continuous: false, choice: { kind: 'normal_name' }, triggersStrike: true,
      resolve(ctx) { ctx.engine.setReading(ctx.player, ctx.namedCardKey); } }
  },
  {
    key: 'grasp', name: 'Grasp', type: 'normal', owner: 'shared',
    range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0,
    text: 'Hit: Move opponent 1-2.',
    boostText: '[+] +2 POW.',
    hooks: { interactiveHit: 'grasp_move' },
    boost: { force: 0, continuous: true, statMods: { pow: 2 } }
  },
  {
    key: 'spike', name: 'Spike', type: 'normal', owner: 'shared',
    range: [2, 3], pow: 5, spd: 3, arm: 0, grd: 4,
    text: 'Ignore Guard, Armor.',
    boostText: '[+] +1 ARM, +3 GRD.',
    hooks: { ignoreArmor: true, ignoreGuard: true },
    boost: { force: 0, continuous: true, statMods: { arm: 1, grd: 3 } }
  },
  {
    key: 'sweep', name: 'Sweep', type: 'normal', owner: 'shared',
    range: [1, 3], pow: 6, spd: 2, arm: 0, grd: 6,
    text: 'Hit: Opponent discards 1 at random.',
    boostText: '[+] +2 SPD.',
    hooks: { hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); } },
    boost: { force: 0, continuous: true, statMods: { spd: 2 } }
  },
];

// ================= GG NORMALS (Guilty Gear Strive season) =================
// A SEPARATE shared 8-card Normals pool from NORMALS (S1-5) above — Axl (added
// this session) is from a different season/set with its own baseline Normals,
// not just a character added to the existing S1-5 roster. See
// CHARACTERS.axl.normals below and buildDeck() in engine.js, which now picks
// whichever pool a character's CHARACTERS entry points to instead of always
// using NORMALS. Source: EXdata.xlsx's "Normals (GG)" sheet, whose header
// carries two season-wide rules baked into every card below:
//   - "All boosts in the GGST set cost {0}" — every GG_NORMALS boost.force is 0.
//   - Cancel ("After resolving a cancellable Boost, you may spend [1] to take
//     another action") — explicitly OUT OF SCOPE per this session's instruction.
//     Several cards carry a 'C' tag in the source sheet marking Cancel
//     eligibility; since Cancel itself isn't implemented, that tag simply isn't
//     represented here at all — not a field quietly doing nothing, it doesn't
//     exist in this data. If Cancel is ever built, re-check the source sheet for
//     which cards carry 'C' (Cross/Dive/Dust/Focus/Slash/Sweep all do; Block and
//     Grasp don't) and wire it in then.
//
// Judgment calls made transcribing these (flagged per this project's established
// practice, not silently decided):
//   - Cross (GG)'s boost ("Push or Pull 2; if the opponent was Pulled past you,
//     add this to your Gauge") needs a direction choice — new
//     `needsPushPullChoice` boost flag + `extra.pushPullDirection`.
//   - Dive (GG)'s boost ("Discard a Continuous Boost [+] in play") doesn't say
//     whose — matched to the S1 Dive boost's identical shape/precedent (targets
//     the OPPONENT's continuous boost), reusing needsBoostTargetChoice/
//     discardOpponentContinuousBoost as-is.
//   - Dust (GG)'s boost ("+4GRD. At the start of your turn, add this to your
//     Gauge") is a genuinely new expiry timing — every other turn-counted expiry
//     already in this codebase (Cammy's Cannonball/CQC) fires at the END of a
//     turn, not the start. New `expireToGaugeAtStartOfNextTurn` flag + engine
//     support (see engine.checkStartOfTurnExpiry).
//   - Focus (GG)'s boost ("When you initiate a Strike, the opponent must
//     respond with a Wild Swing") is a new forced-defense mechanic — new
//     `forcesOpponentWildSwingOnInitiate` continuous-boost flag.
//   - Grasp (GG)'s boost ("Now: Draw 1. Hit: +1POW. Add this to your Gauge")
//     conditions "+1POW" on landing a Hit; simplified to a flat continuous
//     `statMods.pow` (applies whether or not the strike this boost is active
//     for actually hits — same treatment every OTHER continuous statMods boost
//     in this codebase already gets) rather than building a new hit-conditional
//     damage-math path for one card. `toGaugeIfHitThisStrike` (already existing,
//     used by Zangief's Spinning Piledriver/Ultimate Atomic Buster) covers the
//     Gauge part, which genuinely IS hit-conditional in the source text.
//   - Sweep (GG)'s boost ("Your attack is considered to be an EX Attack: +1 to
//     all four stats") is mechanically identical in OUTCOME to a real EX pair
//     (buildExCard also does flat +1/+1/+1/+1) — implemented as a flat
//     continuous `statMods` of +1 to all four rather than literally flagging the
//     card `isEX` (which would additionally require discarding a paired second
//     copy, which doesn't apply here — the whole point of this boost is getting
//     the bonus without that cost).
const GG_NORMALS = [
  {
    key: 'gg_block', name: 'Block', type: 'normal', owner: 'shared',
    range: null, pow: 0, spd: 0, arm: 2, grd: 3, alwaysMiss: true,
    text: 'When hit, spend any amount of Force for +2 ARM for each Force.\nAfter: Add to Gauge at end of Strike.',
    boostText: 'Name a card. The opponent must discard a copy of that card or reveal a hand with none.',
    hooks: { goesToGaugeEvenOnMiss: true },
    boost: { force: 0, continuous: false, choice: { kind: 'card_name' },
      resolve(ctx) {
        const name = ctx.namedCardKey;
        const idx = ctx.opponent.hand.findIndex(c => c.key === name);
        if (idx !== -1) {
          const [c] = ctx.opponent.hand.splice(idx, 1);
          ctx.engine.consumeKnownHandKey(ctx.opponent, c.key);
          ctx.opponent.discard.push(c);
          ctx.engine.logMsg(`${ctx.opponent.name} discards their ${c.name} (named by Block).`);
        } else {
          ctx.engine.logMsg(`${ctx.opponent.name} reveals their hand: ${ctx.opponent.hand.map(c => c.name).join(', ') || '(empty)'} — no copy of the named card.`);
          ctx.engine.recordHandReveal(ctx.opponent);
        }
      } }
  },
  {
    key: 'gg_cross', name: 'Cross', type: 'normal', owner: 'shared',
    range: [1, 2], pow: 3, spd: 6, arm: 0, grd: 0,
    text: 'After: Retreat 3.',
    boostText: 'Push or Pull 2. If the opponent was Pulled past you, add this card to your Gauge.',
    hooks: { after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 3); ctx.engine.logMsg(`${ctx.attacker.name} retreats ${ctx.engine.spaceWord(3)} (Cross).`); } },
    boost: { force: 0, continuous: false, choice: { kind: 'push_pull' }, cancelable: true, moveSpec: { kind: 'push_pull', min: 2, max: 2 },
      resolve(ctx) {
        const opp = ctx.opponent, player = ctx.player;
        if (ctx.pushPullDirection === 'pull') {
          const before = player.pos < opp.pos;
          ctx.engine.pushToward(opp, player, 2);
          const after = player.pos < opp.pos;
          if (before !== after) {
            ctx.gaugeInsteadOfDiscard = true;
          }
        } else {
          ctx.engine.pushAway(opp, player, 2);
        }
      } }
  },
  {
    key: 'gg_dive', name: 'Dive', type: 'normal', owner: 'shared',
    range: [1, 1], pow: 5, spd: 4, arm: 0, grd: 0,
    // Text matches the source spreadsheet verbatim, same as S1 Dive above. "If
    // side swap, cannot be hit" is enforced via `_unhittableThisStrike` (see the
    // S1 Dive comment and engine.js's resolveStrikeSteps hit-check for detail).
    text: 'Before: Advance 3. If side swap, cannot be hit.',
    boostText: 'Discard a Continuous Boost in play.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true);
        const after = ctx.attacker.pos < ctx.defender.pos;
        if (before !== after) { ctx.sideSwapped = true; ctx.attacker.strikeState.unhittable = true; }
      },
    },
    boost: { force: 0, continuous: false, choice: { kind: 'boost_target', includeSelf: true }, cancelable: true, discardsAnyContinuousBoost: true,
      resolve(ctx) { ctx.engine.discardContinuousBoostInPlay(ctx.player, ctx.opponent, ctx.targetBoostUid); } }
  },
  {
    key: 'gg_dust', name: 'Dust', type: 'normal', owner: 'shared',
    range: [2, 3], pow: 5, spd: 3, arm: 0, grd: 4,
    text: 'Ignore Guard, Armor.',
    boostText: '[+] +4 GRD. At the start of your turn, add this card to your Gauge.',
    hooks: { ignoreArmor: true, ignoreGuard: true },
    boost: { force: 0, continuous: true, statMods: { grd: 4 }, expireToGaugeAtStartOfNextTurn: true, gaugeBattery: 'start_of_turn', cancelable: true }
  },
  {
    key: 'gg_focus', name: 'Focus', type: 'normal', owner: 'shared',
    range: [1, 2], pow: 4, spd: 1, arm: 2, grd: 5,
    text: "Opponents can't Push or Pull you. After: Draw 1.",
    boostText: '[+] When you initiate a Strike, the opponent must respond with a Wild Swing.',
    hooks: { after(ctx) { ctx.engine.draw(ctx.attacker, 1); ctx.engine.logMsg(`${ctx.attacker.name} draws 1 (Focus).`); } , movementImmune: true },
    boost: { force: 0, continuous: true, forcesOpponentWildSwingOnInitiate: true, cancelable: true }
  },
  {
    key: 'gg_grasp', name: 'Grasp', type: 'normal', owner: 'shared',
    range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0,
    text: 'Hit: Push or Pull opponent 1-2.',
    boostText: '[+] Now: Draw 1. Hit: +1 POW. Add this card to your Gauge.',
    hooks: { interactiveHit: 'grasp_move' },
    boost: { force: 0, continuous: true, nowDraw: 1, statMods: { pow: 1 }, toGaugeIfHitThisStrike: true, gaugeBattery: 'on_hit' }
  },
  {
    key: 'gg_slash', name: 'Slash', type: 'normal', owner: 'shared',
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 2. Hit: Advantage.',
    boostText: 'Advance 3.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Slash'); },
    },
    boost: { force: 0, continuous: false, cancelable: true, moveSpec: { kind: 'advance', min: 3, max: 3 },
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 3, true); } }
  },
  {
    key: 'gg_sweep', name: 'Sweep', type: 'normal', owner: 'shared',
    range: [1, 3], pow: 6, spd: 2, arm: 0, grd: 6,
    text: 'Hit: Opponent discards 1 at random.',
    boostText: '[+] Your attack is considered to be an EX Attack: +1 POW, +1 SPD, +1 ARM, +1 GRD.',
    hooks: { hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); } },
    boost: { force: 0, continuous: true, statMods: { pow: 1, spd: 1, arm: 1, grd: 1 }, cancelable: true }
  },
];

const RYU = [
  {
    key: 'donkey_kick', name: 'Donkey Kick', type: 'special', owner: 'ryu',
    range: [1, 2], pow: 6, spd: 4, arm: 0, grd: 4,
    text: 'Hit: Push 2, Advantage.',
    boostText: 'Add this card to your Gauge.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Donkey Kick');
      },
    },
    boost: { force: 0, continuous: false, toGaugeInstead: true, resolve() {} }
  },
  {
    key: 'hadoken_ryu', name: 'Hadoken', type: 'special', owner: 'ryu',
    range: [3, 6], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'After: If you hit, you may return this card to the top of your Deck; if you do, put the top card of your discard into your Gauge.',
    boostText: '[+] +2 POW, +1 ARM.',
    criticalText: 'Critical: +2 SPD.',
    hooks: {
      // Real decision (yielded) — see interactiveAfter === 'hadoken_recycle' handling in
      // engine.js's activateStep. The attacker is asked whether to recycle.
      interactiveAfter: 'hadoken_recycle',
    },
    critical: { statMods: { spd: 2 } },
    boost: { force: 0, continuous: true, statMods: { pow: 2, arm: 1 } }
  },
  {
    key: 'one_inch_punch', name: 'One Inch Punch', type: 'special', owner: 'ryu',
    range: [1, 1], pow: 5, spd: 3, arm: 0, grd: 6,
    text: 'Ignore Armor. Hit: Push 3.',
    boostText: 'Move 1, then take another action.',
    criticalText: 'Critical: +2 ARM.',
    hooks: { hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); ctx.engine.logMsg(`${ctx.defender.name} is pushed ${ctx.engine.spaceWord(3)} (One Inch Punch).`); } , ignoreArmor: true },
    critical: { statMods: { arm: 2 } },
    boost: { force: 0, continuous: false, bonusAction: true, choice: { kind: 'direction', amount: 1 },
      resolve(ctx) {
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
        else if (ctx.moveDirection === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true);
        else ctx.engine.moveChoice(ctx.player, 1);
      } }
  },
  {
    key: 'shoryuken_ryu', name: 'Shoryuken', type: 'special', owner: 'ryu',
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'If opponent initiated the Strike, +2 SPD.',
    boostText: '[+] Ignore Armor. Now: Strike. Hit: this card goes to Gauge.',
    criticalText: 'Critical, Before: Close 1.',
    hooks: {
      spdBonusIfDefending: 2,
    },
    critical: { before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); } },
    boost: { force: 0, continuous: true, statMods: {}, ignoreArmor: true,
      triggersStrike: true, toGaugeIfHitThisStrike: true }
  },
  {
    key: 'tatsumaki_ryu', name: 'Tatsumaki Senpukyaku', type: 'special', owner: 'ryu',
    range: [1, 2], pow: 5, spd: 3, arm: 0, grd: 4,
    text: 'Before: Advance 2. Hit: If you moved past the opponent this strike, Advantage.',
    boostText: '[+] +1 POW, +1 SPD.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        const after = ctx.attacker.pos < ctx.defender.pos;
        if (before !== after) ctx.sideSwapped = true;
      },
      hit(ctx) { if (ctx.sideSwapped) ctx.engine.grantAdvantage(ctx.attacker, 'Tatsumaki'); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, spd: 1 } }
  },
  {
    key: 'metsu_hadoken', name: 'Metsu Hadoken', type: 'ultra', owner: 'ryu', gaugeCost: 3,
    range: [3, 5], pow: 7, spd: 5, arm: 0, grd: 0,
    text: 'After: Move up to 2.',
    boostText: '[+] +2 POW, +2 SPD.',
    hooks: { afterSelfMove: { min: 0, max: 2 } },
    boost: { force: 1, continuous: true, statMods: { pow: 2, spd: 2 } }
  },
  {
    key: 'metsu_shoryuken', name: 'Metsu Shoryuken', type: 'ultra', owner: 'ryu', gaugeCost: 4,
    range: [1, 1], pow: 7, spd: 5, arm: 0, grd: 0,
    text: 'If opponent initiated the Strike, +3 SPD.',
    boostText: 'Move 2, then Strike.',
    hooks: { spdBonusIfDefending: 3 },
    boost: { force: 1, continuous: false, triggersStrike: true, choice: { kind: 'direction', amount: 2 },
      resolve(ctx) {
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true);
      } }
  },
];

const KEN = [
  {
    key: 'axe_kick', name: 'Axe Kick', type: 'special', owner: 'ken',
    range: [1, 1], pow: 5, spd: 4, arm: 0, grd: 0,
    // Fix (this session, cross-checked against the frame-data spreadsheet): base
    // text is "Ignore Armor" AND "Before: Close 1" as two SEPARATE, always-on
    // effects (un-joined lines in the source — same pattern as Hadoken's separate
    // Critical/After lines below) — the Before was previously missing entirely.
    // "Critical: +2SPD." is its own third line, gated independently.
    text: 'Ignore Armor. Before: Close 1.',
    boostText: 'Add this card to your Gauge.',
    criticalText: 'Critical: +2 SPD.',
    hooks: { before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); ctx.engine.logMsg(`${ctx.attacker.name}'s Axe Kick closes 1 space.`); } , ignoreArmor: true },
    critical: { statMods: { spd: 2 } },
    boost: { force: 0, continuous: false, toGaugeInstead: true, resolve() {} }
  },
  {
    key: 'hadoken_ken', name: 'Hadoken', type: 'special', owner: 'ken',
    range: [3, 6], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'After: If you hit, you may return this card to the top of your Deck; if you do, put the top card of your discard into your Gauge.',
    boostText: '[+] +1 POW. Now: Strike.',
    criticalText: 'Critical: +2 POW.',
    hooks: {
      // Real decision (yielded) — see interactiveAfter === 'hadoken_recycle' handling in
      // engine.js's activateStep. The attacker is asked whether to recycle.
      interactiveAfter: 'hadoken_recycle',
    },
    critical: { statMods: { pow: 2 } },
    boost: { force: 0, continuous: true, statMods: { pow: 1 }, triggersStrike: true }
  },
  {
    key: 'knee_bash', name: 'Knee Bash', type: 'special', owner: 'ken',
    range: [1, 2], pow: 5, spd: 2, arm: 0, grd: 5,
    text: 'If you initiated this Strike, +0~1 RNG.',
    boostText: '[+] Now: Draw 2. Hit: Advantage.',
    criticalText: 'Critical, Before: Close 2.',
    hooks: { rangeMaxBonusIfInitiating: 1 },
    critical: { before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); } },
    boost: { force: 0, continuous: true, nowDraw: 2, onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Knee Bash boost'); } }
  },
  {
    key: 'shoryuken_ken', name: 'Shoryuken', type: 'special', owner: 'ken',
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 4,
    text: 'If you initiated this Strike, +2 SPD.',
    boostText: '[+] +1 SPD. Now: Draw 1.',
    criticalText: 'Critical, Before: Close 1.',
    hooks: { spdBonusIfInitiating: 2 },
    critical: { before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); } },
    boost: { force: 0, continuous: true, statMods: { spd: 1 }, nowDraw: 1 }
  },
  {
    key: 'tatsumaki_ken', name: 'Tatsumaki Senpukyaku', type: 'special', owner: 'ken',
    range: [1, 2], pow: 5, spd: 3, arm: 0, grd: 0,
    text: 'Before: Advance 2. Hit: If you moved past the opponent this strike, Ignore Guard.',
    boostText: '[+] +1 SPD. Now: Strike.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        const after = ctx.attacker.pos < ctx.defender.pos;
        if (before !== after) ctx.sideSwapped = true;
      },
      hit(ctx) { if (ctx.sideSwapped) ctx.ignoreGuardThisHit = true; },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1 }, triggersStrike: true }
  },
  {
    key: 'guren_senpukyaku', name: 'Guren Senpukyaku', type: 'ultra', owner: 'ken', gaugeCost: 3,
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 4,
    text: 'Before: Advance 2. If you did NOT pass the opponent, +3 POW.',
    boostText: '[+] +2 POW, +2 SPD.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        const after = ctx.attacker.pos < ctx.defender.pos;
        const swapped = before !== after;
        ctx.sideSwapped = swapped;
        if (!swapped) ctx.powBonus = (ctx.powBonus || 0) + 3;
      },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2, spd: 2 } }
  },
  {
    key: 'shinryuken', name: 'Shinryuken', type: 'ultra', owner: 'ken', gaugeCost: 4,
    range: [1, 1], pow: 7, spd: 6, arm: 0, grd: 0,
    text: 'If you initiated this Strike, +4 POW.',
    boostText: 'Close 3, then Strike.',
    hooks: { powBonusIfInitiating: 4 },
    boost: { force: 1, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 3); } }
  },
];

// Shared by several of Cammy's cards below: "Before: Advance N" + side-swap
// detection (needed for her Innate/Exceeded passive — see CHARACTERS.cammy).
// Ryu/Ken's existing side-swapping cards (Dive, Tatsumaki, Guren) already have
// their own inline copies of this exact three-line pattern; not refactored to
// share this helper, to avoid touching already-working code — scoped to Cammy's
// new cards only.
function beforeAdvance(amount) {
  return (ctx) => {
    const before = ctx.attacker.pos < ctx.defender.pos;
    ctx.engine.advanceSelf(ctx.attacker, ctx.defender, amount, true);
    const after = ctx.attacker.pos < ctx.defender.pos;
    if (before !== after) ctx.sideSwapped = true;
  };
}

const CAMMY = [
  {
    key: 'cannonball', name: 'Cannonball', type: 'special', owner: 'cammy',
    range: [1, 1], pow: 5, spd: 3, arm: 0, grd: 0,
    text: 'Before: Advance 3. Hit: Pull 3, Advantage.',
    boostText: '[+] +2 SPD. At the end of your next turn, add this card to your Gauge.',
    criticalText: 'Critical: Ignore Guard.',
    hooks: {
      before: beforeAdvance(3),
      hit(ctx) { ctx.engine.pushToward(ctx.defender, ctx.attacker, 3); ctx.engine.grantAdvantage(ctx.attacker, 'Cannonball'); },
    },
    critical: { ignoreGuard: true },
    boost: { force: 0, continuous: true, statMods: { spd: 2 }, expireToGaugeAfterTurns: 1 }
  },
  {
    key: 'cannon_spike', name: 'Cannon Spike', type: 'special', owner: 'cammy',
    range: [1, 1], pow: 2, spd: 7, arm: 0, grd: 0,
    text: 'Hit: Push or Pull 3 (your choice of direction).',
    boostText: 'Retreat up to 4.',
    // Reuses the same interactive move machinery as Grasp (see engine.js's
    // activateStep) with a fixed amount (min===max===3) so only direction is
    // actually a choice — no new yield type needed for a fixed-distance push/pull.
    hooks: { interactiveHit: 'grasp_move', moveMin: 3, moveMax: 3 },
    boost: { force: 0, continuous: false, choice: { kind: 'self_retreat', min: 0, max: 4 },
      resolve(ctx) {
        const st = ctx.advanceSteps != null ? Math.max(0, Math.min(4, ctx.advanceSteps | 0)) : 4;
        if (st > 0) ctx.engine.retreatSelf(ctx.player, ctx.opponent, st);
      } }
  },
  {
    key: 'dive_kick', name: 'Dive Kick', type: 'special', owner: 'cammy',
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 0,
    text: "Before: Advance 2. After: Attacks at range 1 don't hit you.",
    // (Bug fix: boostText previously had an implementation-detail aside — "a real
    // yes/no prompt, see engine.js's cleanupBoosts..." — baked directly into this
    // player-facing string. Moved here as a real comment instead; the sustain
    // choice itself is still a genuine yielded decision, not auto-resolved — see
    // engine.js's cleanupBoosts, a generator specifically because of that.)
    boostText: "[+] Your Normals have \"Before: Advance 3.\" Cleanup: If you didn't use a Normal, you may sustain this card.",
    hooks: {
      before: beforeAdvance(2),
      // Order-dependent (this card's OWN activation must actually resolve its
      // After step) — see the range-immunity comment in engine.js's
      // resolveStrikeSteps for why this is handled differently from CQC/Gyro
      // Drive Smasher/Razor's Edge Slicer's set-time immunity.
      after(ctx) { ctx.attacker.strikeState.rangeImmune.push(1); },
    },
    boost: { force: 0, continuous: true, grantsNormalsBeforeAdvance: 3, sustainIfNoNormalUsed: true }
  },
  {
    key: 'razors_edge_slicer', name: "Razor's Edge Slicer", type: 'special', owner: 'cammy',
    range: [1, 1], pow: 4, spd: 1, arm: 0, grd: 0,
    text: 'Before: Advance 4. Hit: If the opponent is at the edge of the arena, +2 POW.',
    boostText: 'Move 3.',
    criticalText: "Critical: Attacks at range 4 or 5 don't hit you.",
    hooks: {
      before: beforeAdvance(4),
      hit(ctx) { if (ctx.engine.isAtEdge(ctx.defender)) ctx.powBonus = (ctx.powBonus || 0) + 2; },
    },
    critical: { rangeImmuneRanges: [4, 5] },
    boost: { force: 0, continuous: false, choice: { kind: 'direction', amount: 3 },
      resolve(ctx) {
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 3);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, 3, true);
      } }
  },
  {
    key: 'spiral_arrow', name: 'Spiral Arrow', type: 'special', owner: 'cammy',
    range: [1, 1], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'Before: Advance 4.',
    boostText: 'If the opponent is at range 1, Push 3.',
    criticalText: 'Critical: +1 ARM, +4 GRD.',
    hooks: { before: beforeAdvance(4) },
    critical: { statMods: { arm: 1, grd: 4 } },
    boost: { force: 0, continuous: false,
      resolve(ctx) { if (ctx.engine.range(ctx.player, ctx.opponent) === 1) ctx.engine.pushAway(ctx.opponent, ctx.player, 3); } }
  },
  {
    key: 'cqc', name: 'CQC', type: 'ultra', owner: 'cammy', gaugeCost: 3,
    range: [1, 1], pow: 6, spd: 2, arm: 0, grd: 0,
    text: "Attacks at range 1 don't hit you. Hit: Push or Pull any number of spaces.",
    boostText: "[+] Attacks at range 1 don't hit you. At the end of your next turn, add this card to your Gauge.",
    hooks: { interactiveHit: 'grasp_move', moveMin: 0, moveMax: 8 , rangeImmuneRanges: [1] },
    boost: { force: 0, continuous: true, rangeImmuneRanges: [1], expireToGaugeAfterTurns: 1 }
  },
  {
    key: 'gyro_drive_smasher', name: 'Gyro Drive Smasher', type: 'ultra', owner: 'cammy', gaugeCost: 2,
    range: [1, 1], pow: 5, spd: 2, arm: 0, grd: 0,
    text: "Attacks at range 4 or 5 don't hit you. Before: Advance as far as possible. Hit: Pull any number of spaces; +1 POW for each space pulled this way.",
    boostText: 'Retreat up to 3, then Strike.',
    hooks: {
      rangeImmuneRanges: [4, 5],
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceAsFarAsPossible(ctx.attacker, ctx.defender);
        const after = ctx.attacker.pos < ctx.defender.pos;
        if (before !== after) ctx.sideSwapped = true;
      },
      interactiveHit: 'grasp_move', moveMin: 0, moveMax: 8, moveForceDirection: 'advance',
      // Pull-only ('advance' direction — see engine.js's activateStep comment on
      // the push/pull direction-label convention). The scaling POW bonus needs the
      // ACTUAL distance moved (may be clamped by the board edge), not the
      // requested amount — see engine.js's afterInteractiveMove wiring.
      afterInteractiveMove(ctx, actualMoved) { ctx.powBonus = (ctx.powBonus || 0) + actualMoved; },
    },
    boost: { force: 1, continuous: false, triggersStrike: true, choice: { kind: 'self_retreat', min: 0, max: 3 },
      resolve(ctx) {
        const st = ctx.advanceSteps != null ? Math.max(0, Math.min(3, ctx.advanceSteps | 0)) : 3;
        if (st > 0) ctx.engine.retreatSelf(ctx.player, ctx.opponent, st);
      } }
  },
];

const ZANGIEF = [
  {
    key: 'atomic_suplex', name: 'Atomic Suplex', type: 'special', owner: 'zangief',
    range: [1, 1], pow: 4, spd: 6, arm: 0, grd: 0,
    text: 'Hit: Push 3.',
    boostText: '[+] +2 ARM. Now: Close 2.',
    criticalText: 'Critical, After: Close 3.',
    hooks: { hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); ctx.engine.logMsg(`${ctx.defender.name} is pushed ${ctx.engine.spaceWord(3)} (Atomic Suplex).`); } },
    critical: { after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); ctx.engine.logMsg(`${ctx.attacker.name} closes ${ctx.engine.spaceWord(3)} (Atomic Suplex Critical).`); } },
    boost: { force: 1, continuous: true, statMods: { arm: 2 }, nowClose: 2 }
  },
  {
    key: 'banishing_flat', name: 'Banishing Flat', type: 'special', owner: 'zangief',
    range: [2, 3], pow: 4, spd: 4, arm: 0, grd: 5,
    text: 'After: Close 2.',
    // "+0~1 Range" is auto-resolved to +1 per the header comment's "up to X" rule —
    // that's an implementation note, not player-facing text, so it stays out of boostText.
    boostText: "[+] +0~1 RNG. Now: Strike.",
    criticalText: "Critical: Attacks at range 4 or more don't hit you.",
    hooks: { after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); ctx.engine.logMsg(`${ctx.attacker.name} closes ${ctx.engine.spaceWord(2)} (Banishing Flat).`); } },
    critical: { rangeImmuneRanges: [4, 5, 6, 7, 8] },
    boost: { force: 1, continuous: true, rangeMaxBonus: 1, triggersStrike: true }
  },
  {
    key: 'double_lariat', name: 'Double Lariat', type: 'special', owner: 'zangief',
    range: [1, 2], pow: 5, spd: 2, arm: 1, grd: 6,
    text: "Opponents can't move you.",
    boostText: 'Add this card to your Gauge.',
    // Interactive "Move 1 or 2" choice so Zangief can stay at Range 1 instead of overshooting to Range 2.
    criticalText: 'Critical, After: Move 1 or 2.',
    critical: { afterSelfMove: { min: 1, max: 2 } },
    hooks: { movementImmune: true },
    boost: { force: 0, continuous: false, toGaugeInstead: true, resolve() {} }
  },
  {
    key: 'flying_power_bomb', name: 'Flying Power Bomb', type: 'special', owner: 'zangief',
    range: [1, 1], pow: 6, spd: 2, arm: 0, grd: 0,
    text: 'Before: Close 2.',
    // If more than one card in hand matches the named Range, the OPPONENT chooses
    // which to discard (see resolve() below / engine.resolvePendingRangeDiscard) —
    // an implementation detail, not spelled out in the player-facing boostText.
    boostText: "Name a Range. The opponent must discard a card that includes that Range, or reveal a hand with none.",
    criticalText: 'Critical: Stun Immunity.',
    hooks: { before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); ctx.engine.logMsg(`${ctx.attacker.name}'s Flying Power Bomb closes ${ctx.engine.spaceWord(2)}.`); } },
    critical: { stunImmune: true },
    boost: { force: 0, continuous: false, choice: { kind: 'range_name' },
      resolve(ctx) {
        const N = ctx.namedRange;
        const matches = ctx.opponent.hand.filter(c => c.range && N >= c.range[0] && N <= c.range[1]);
        if (matches.length === 0) {
          ctx.engine.logMsg(`${ctx.opponent.name} reveals their hand: ${ctx.opponent.hand.map(c => c.name).join(', ') || '(empty)'} \u2014 no card includes Range ${N}.`);
          ctx.engine.recordHandReveal(ctx.opponent);
        } else if (matches.length === 1) {
          const c = ctx.engine.discardFromHand(ctx.opponent, matches[0].uid);
          if (c) ctx.engine.logMsg(`${ctx.opponent.name} discards their ${c.name} (only card matching Range ${N}, named by Flying Power Bomb).`);
        } else {
          // 2+ matches — the OPPONENT chooses which one (confirmed with the user).
          // Boosts aren't set up to yield mid-resolve like Strikes are, so this
          // defers to a follow-up UI step — see engine.resolvePendingRangeDiscard.
          ctx.engine.pendingRangeDiscard = { playerId: ctx.opponent.id, matchingUids: matches.map(c => c.uid), namedRange: N };
          ctx.engine.logMsg(`${ctx.opponent.name} has multiple cards matching Range ${N} and must choose one to discard.`);
        }
      } }
  },
  {
    key: 'spinning_piledriver', name: 'Spinning Piledriver', type: 'special', owner: 'zangief',
    range: [1, 1], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'Ignore Armor, Guard. Hit: The opponent must discard a card at random.',
    boostText: '[+] +2 ARM. After: If you were hit this Strike, add this card to your Gauge.',
    hooks: { hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); } , ignoreArmor: true, ignoreGuard: true },
    boost: { force: 0, continuous: true, statMods: { arm: 2 }, toGaugeIfWasHitThisStrike: true }
  },
  {
    key: 'siberian_blizzard', name: 'Siberian Blizzard', type: 'ultra', owner: 'zangief', gaugeCost: 3,
    range: [1, 1], pow: 8, spd: 2, arm: 0, grd: 6,
    text: "Opponents can't move past you. Before: Close 1. Hit: Draw 2.",
    boostText: 'Advance 1 and draw 3.',
    hooks: {
      blocksOpponentPassThrough: true,
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); ctx.engine.logMsg(`${ctx.attacker.name}'s Siberian Blizzard closes 1 space.`); },
      hit(ctx) { ctx.engine.draw(ctx.attacker, 2); ctx.engine.logMsg(`${ctx.attacker.name} draws 2 (Siberian Blizzard).`); },
    },
    boost: { force: 0, continuous: false,
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true); ctx.engine.draw(ctx.player, 3); } }
  },
  {
    key: 'ultimate_atomic_buster', name: 'Ultimate Atomic Buster', type: 'ultra', owner: 'zangief', gaugeCost: 4,
    range: [1, 1], pow: 11, spd: 5, arm: 0, grd: 0,
    text: 'Hit: You and the opponent discard all cards.',
    boostText: '[+] +1 POW, Stun Immunity. After: If you were hit this Strike, add this card to your Gauge.',
    hooks: { hit(ctx) { ctx.engine.discardAllHand(ctx.attacker); ctx.engine.discardAllHand(ctx.defender); ctx.engine.logMsg(`${ctx.attacker.name} and ${ctx.defender.name} discard all cards.`); } },
    boost: { force: 0, continuous: true, statMods: { pow: 1 }, stunImmune: true, toGaugeIfWasHitThisStrike: true }
  },
];

// === NEW SF CHARACTERS (9 chars, 40+ cards) ===
const SOL_BADGUY = [
  {
    key: 'bandit_bringer', name: 'Bandit Bringer', type: 'special', owner: 'sol',
    range: [1, 1], pow: 4, spd: 3, arm: 0, grd: 4,
    text: 'Ignore Guard.\nBefore: Advance 2.',
    boostText: 'Advance or Retreat up to 2.',
    hooks: {
      ignoreGuard: true,
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
    },
    boost: { force: 0, continuous: false, cancelable: true, choice: { kind: 'self_move_up_to', max: 2 },
      resolve(ctx) {
        const steps = ctx.advanceSteps != null ? ctx.advanceSteps : 2;
        if (steps <= 0) return;
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
      } }
  },
  {
    key: 'fafnir', name: 'Fafnir', type: 'special', owner: 'sol',
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'Before: Close 1.\nHit: Push 1, Close 1.',
    boostText: 'Add a card from your hand to your Gauge.\nTake another action.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1);
      },
    },
    boost: { force: 0, continuous: false, cancelable: false, bonusAction: true, choice: { kind: 'optional_hand_to_gauge' },
      resolve(ctx) {
        if (ctx.handToGaugeUid === null) return;
        if (ctx.handToGaugeUid !== undefined) {
          const idx = ctx.player.hand.findIndex(c => c.uid === ctx.handToGaugeUid);
          if (idx !== -1) {
            const [c] = ctx.player.hand.splice(idx, 1);
            ctx.player.gauge.push(c);
            ctx.engine.consumeKnownHandKey(ctx.player, c.key);
            ctx.engine.logMsg(`${ctx.player.name} adds ${c.name} to Gauge (Fafnir boost).`, 'gauge', ctx.player.id);
          }
        } else {
          ctx.engine.addLowestCardFromHandToGauge(ctx.player, 'Fafnir boost');
        }
      } }
  },
  {
    key: 'gun_flame', name: 'Gun Flame', type: 'special', owner: 'sol',
    range: [1, 3], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Hit: Advantage.\nAfter: +2 ARM, Close 2.',
    boostText: '[+] Hit: +1 POW.\nDraw 1.\nAfter: If opponent is stunned, Advantage.',
    hooks: {
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Gun Flame'); },
      after(ctx) {
        if (ctx.attStats) ctx.attStats.arm += 2;
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
    },
    boost: { force: 0, continuous: true, cancelable: true,
      statMods: { pow: 1 },
      nowDraw: 1,
      advantageIfOpponentStunnedThisStrike: true,
    }
  },
  {
    key: 'night_raid_vortex', name: 'Night Raid Vortex', type: 'special', owner: 'sol',
    range: [1, 1], pow: 4, spd: 2, arm: 0, grd: 6,
    text: 'Before: Close 3; if closed fewer than 3, draw 1.',
    boostText: '[+] +2 ARM. Now: Draw 2.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos;
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3);
        const moved = Math.abs(ctx.attacker.pos - before);
        if (moved < 3) ctx.engine.draw(ctx.attacker, 1);
      },
    },
    boost: { force: 0, continuous: true, cancelable: true, statMods: { arm: 2 }, nowDraw: 2 }
  },
  {
    key: 'volcanic_viper', name: 'Volcanic Viper', type: 'special', owner: 'sol',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 3,
    text: 'If you initiated, +2 POW.\nOtherwise, +2 ARM.',
    boostText: '[+] Now: Close 1, Draw 1.\nHit: Opponent discards a random card.',
    hooks: {
      powBonusIfInitiating: 2,
      armBonusIfDefending: 2, // Added to engine.js in activateStep
    },
    boost: { force: 0, continuous: true, cancelable: true,
      nowClose: 1, nowDraw: 1, moveSpec: { kind: 'close', min: 1, max: 1 },
      onHit(ctx) { ctx.engine.randomDiscardFromHand(ctx.opponent, 1); }
    }
  },
  {
    key: 'wild_throw', name: 'Wild Throw', type: 'special', owner: 'sol',
    range: [1, 1], pow: 5, spd: 3, arm: 0, grd: 3,
    text: 'Ignore Armor.\nYou cannot be Pushed or Pulled.\nHit: Pull 1, Advantage.',
    boostText: '[+] Hit: +1 POW.\nAdd this to your Gauge.',
    hooks: {
      ignoreArmor: true,
      movementImmune: true,
      hit(ctx) { 
        ctx.engine.pushToward(ctx.defender, ctx.attacker, 1);
        ctx.engine.logMsg(`${ctx.defender.name} is pulled 1 space (Wild Throw).`);
        ctx.engine.grantAdvantage(ctx.attacker, 'Wild Throw');
      }
    },
    // Continuous boost matching gg_grasp (Let's Rock): grants +1 POW during the Strike
    // and banks itself to Gauge when the Strike lands a hit.
    boost: { force: 0, continuous: true, cancelable: true,
      statMods: { pow: 1 }, toGaugeIfHitThisStrike: true, gaugeBattery: 'on_hit'
    }
  },
  {
    key: 'heavy_mob_cemetery', name: 'Heavy Mob Cemetery', type: 'ultra', owner: 'sol', gaugeCost: 3,
    range: [1, 1], pow: 5, spd: 3, arm: 0, grd: 3,
    text: 'Before: If you initiated, Close 3.\nHit: Draw 4.',
    boostText: '[+] Hit: +1 POW, Draw 2.',
    hooks: {
      before(ctx) {
        if (ctx.strikeInitiator.id === ctx.attacker.id) {
          ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3);
          ctx.engine.logMsg(`${ctx.attacker.name}'s Heavy Mob Cemetery closes ${ctx.engine.spaceWord(3)}.`);
        }
      },
      hit(ctx) { ctx.engine.draw(ctx.attacker, 4); ctx.engine.logMsg(`${ctx.attacker.name} draws 4 (Heavy Mob Cemetery).`); },
    },
    boost: { force: 0, continuous: true, cancelable: true,
      statMods: { pow: 1 },
      onHit(ctx) { ctx.engine.draw(ctx.player, 2); }
    }
  },
  {
    key: 'tyrant_rave', name: 'Tyrant Rave', type: 'ultra', owner: 'sol', gaugeCost: 2,
    range: [1, 2], pow: 3, spd: 7, arm: 0, grd: 0,
    text: 'Hit: Push 2; if pushed fewer than 2, +2 POW.',
    boostText: '[+] Before: Close 1; if closed fewer than 1, +2 POW.',
    hooks: {
      hit(ctx) {
        const before = ctx.defender.pos;
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        const moved = Math.abs(ctx.defender.pos - before);
        ctx.engine.logMsg(`${ctx.defender.name} is pushed ${ctx.engine.spaceWord(moved)} (Tyrant Rave).${moved < 2 ? ' Incomplete push: +2 POW.' : ''}`);
        if (moved < 2) ctx.powBonus = (ctx.powBonus || 0) + 2;
      },
    },
    boost: { force: 0, continuous: true, cancelable: true,
      // grantsBeforeCloseWithBonus is wired in engine.js's activateStep,
      // runs before the card's own before hook
      grantsBeforeCloseWithBonus: { amount: 1, pow: 2 }
    }
  },
];

// === C. VIPER (Street Fighter set) ===
const CVIPER = [
  {
    key: 'burning_kick', name: 'Burning Kick', type: 'special', owner: 'cviper',
    range: [2, 3], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'After: Close 1.',
    criticalText: 'Critical, Hit: Opponent has -2 POW, Advantage.',
    boostText: '[+] +1 POW, Ignore Armor.',
    hooks: {
      after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); ctx.engine.logMsg(`${ctx.attacker.name}'s Burning Kick closes 1 space.`); }
    },
    critical: {
      hit(ctx) {
        ctx.defStats.pow -= 2;
        ctx.engine.grantAdvantage(ctx.attacker, 'Burning Kick');
      },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1 }, ignoreArmor: true }
  },
  {
    key: 'emergency_combination', name: 'Emergency Combination', type: 'special', owner: 'cviper',
    range: [2, 3], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: If you have a Continuous Boost in play, +2 POW.',
    boostText: 'Draw 2 cards.\nAdd this card to your Gauge.',
    hooks: {
      powBonusIfOwnContinuousBoost: 2, // Checked in ai.js evalMatchup
      before(ctx) {
        if (ctx.attacker.boostsInPlay.some(b => !b.ownerId || b.ownerId === ctx.attacker.id)) {
          ctx.powBonus = (ctx.powBonus || 0) + 2;
        }
      },
    },
    boost: { force: 1, continuous: false, toGaugeInstead: true,
      resolve(ctx) { ctx.engine.draw(ctx.player, 2); }
    }
  },
  {
    key: 'seismic_hammer', name: 'Seismic Hammer', type: 'special', owner: 'cviper',
    range: [2, 5], pow: 5, spd: 1, arm: 0, grd: 0,
    text: 'After: Move up to 2.',
    criticalText: 'Critical: +3 SPD.',
    boostText: '[+] +1 POW, +5 GRD.',
    hooks: {
      afterSelfMove: { min: 0, max: 2 },
    },
    critical: { statMods: { spd: 3 } },
    boost: { force: 1, continuous: true, statMods: { pow: 1, grd: 5 } }
  },
  {
    key: 'temple_massage', name: 'Temple Massage', type: 'special', owner: 'cviper',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Spend up to {4}; +1 POW each.',
    criticalText: 'Critical, Hit: Draw 3 cards.',
    boostText: 'Search discard for a Continuous Boost.\nYou may play it, paying costs.',
    hooks: {
      optionalForceSpendForPow: { max: 4, powPerForce: 1 }
    },
    critical: {
      hit(ctx) { ctx.engine.draw(ctx.attacker, 3); ctx.engine.logMsg(`${ctx.attacker.name} draws 3 (Temple Massage).`); }
    },
    boost: { force: 0, continuous: false, choice: { kind: 'discard_boost' } }
  },
  {
    key: 'thunder_knuckle', name: 'Thunder Knuckle', type: 'special', owner: 'cviper',
    range: [1, 1], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 1.',
    criticalText: 'Critical: Ignore Guard.',
    boostText: '[+] Hit: Spend up to {4}; +1 POW each.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); }
    },
    critical: { ignoreGuard: true },
    boost: { force: 0, continuous: true,
      optionalForceSpendForPowOnHit: { max: 4, powPerForce: 1 }
    }
  },
  {
    key: 'burning_dance', name: 'Burning Dance', type: 'ultra', owner: 'cviper', gaugeCost: 3,
    range: [1, 3], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'Ignore Armor.\nHit: Push 8.\nAfter: Close 8.',
    boostText: '[+] Opponent has +3 POW.\nNow: Draw 3.\nTake another action.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 8); },
      after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 8); }
    },
    boost: { force: 0, continuous: true, bonusAction: true, nowDraw: 3,
      opponentPowMod: 3 // Debuffs opponent; checked in liveStats for opponent
    }
  },
  {
    key: 'burst_time', name: 'Burst Time', type: 'ultra', owner: 'cviper', gaugeCost: 4,
    range: [1, 2], pow: 10, spd: 2, arm: 0, grd: 0,
    text: 'Stun Immunity.\nIf you do not have any Continuous Boosts in play,\nyour attack does not hit.',
    boostText: '[+] +3 ARM, +1 GRD.',
    noHitWithoutContinuousBoost: true, // Checked in engine.js's inRange gate
    hooks: { stunImmune: true },
    boost: { force: 0, continuous: true, statMods: { arm: 3, grd: 1 } }
  },
];

// === VEGA (Street Fighter set) ===
const VEGA = [
  {
    key: 'flying_barcelona_attack', name: 'Flying Barcelona Attack', type: 'special', owner: 'vega',
    range: [1, 2], pow: 5, spd: 3, arm: 0, grd: 0,
    text: 'Before: Advance as far as possible, then Close 1.',
    criticalText: 'Critical: +2 POW.',
    boostText: 'Advance as far as possible.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceAsFarAsPossible(ctx.attacker, ctx.defender);
        if ((ctx.attacker.pos < ctx.defender.pos) !== before) ctx.sideSwapped = true;
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1);
      }
    },
    critical: { statMods: { pow: 2 } },
    boost: { force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.advanceAsFarAsPossible(ctx.player, ctx.opponent);
      }
    }
  },
  {
    key: 'pounce', name: 'Pounce', type: 'special', owner: 'vega',
    range: [1, 2], pow: 5, spd: 2, arm: 0, grd: 4,
    text: 'Before: Close 2.\nHit: Opponent discards a random card.',
    criticalText: 'Critical: +2 ARM.',
    boostText: 'Retreat up to 2, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); }
    },
    critical: { statMods: { arm: 2 } },
    boost: { force: 1, continuous: false, triggersStrike: true, choice: { kind: 'self_retreat', min: 0, max: 2 },
      resolve(ctx) {
        const st = ctx.advanceSteps != null ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 2;
        if (st > 0) ctx.engine.retreatSelf(ctx.player, ctx.opponent, st);
      } }
  },
  {
    key: 'rolling_crystal_flash', name: 'Rolling Crystal Flash', type: 'special', owner: 'vega',
    range: [1, 1], pow: 3, spd: 2, arm: 0, grd: 0,
    text: 'For each space between you and opponent, +1 SPD.\nBefore: Close 5.\nHit: Push 3.',
    boostText: 'Move 3.\nIf you moved past the opponent,\nadd this card to your Gauge.',
    hooks: {
      spdBonusPerRangeAtSetTime: 1, // +1SPD per range (checked in liveStats)
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 5); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    boost: { force: 0, continuous: false, choice: { kind: 'direction', amount: 3 },
      resolve(ctx) {
        const before = ctx.player.pos < ctx.opponent.pos;
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 3);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, 3, true);
        const after = ctx.player.pos < ctx.opponent.pos;
        if (before !== after) ctx.gaugeInsteadOfDiscard = true;
      }
    }
  },
  {
    key: 'scarlet_terror', name: 'Scarlet Terror', type: 'special', owner: 'vega',
    range: [1, 2], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Before: Close 2.',
    criticalText: 'Critical: +2 SPD.',
    boostText: 'If at edge of arena, move to any space and Strike.\nYou get innate bonuses during this Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); }
    },
    critical: { statMods: { spd: 2 } },
    boost: { force: 2, continuous: false,
      choice: { kind: 'teleport_space', maxDist: 8, requiresEdge: true },
      resolve(ctx) {
        if (!ctx.engine.isAtEdge(ctx.player)) return;
        const legal = ctx.engine.getTeleportSpaces(ctx.player, ctx.opponent, 8);
        const dest = ctx.teleportSpace;
        const target = (Number.isInteger(dest) && legal.includes(dest))
          ? dest
          : ctx.engine.chooseDefaultTeleportSpace(ctx.player, ctx.opponent, legal);
        if (Number.isInteger(target) && target !== ctx.player.pos) {
          ctx.engine.placeSelf(ctx.player, ctx.opponent, target, 'Scarlet Terror');
        }
        if (ctx.player.turnState) ctx.player.turnState.forceEdgeInnateBonusThisTurn = true;
        ctx.grantTriggersStrike = true;
      }
    }
  },
  {
    key: 'sky_high_claw', name: 'Sky High Claw', type: 'special', owner: 'vega',
    range: [1, 1], pow: 4, spd: 3, arm: 0, grd: 0,
    text: 'Before: Close 3.',
    criticalText: 'Critical: +2 POW.',
    boostText: 'Move 3.\nIf moved past opponent,\nput a Continuous Boost from discard into play.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); }
    },
    critical: { statMods: { pow: 2 } },
    // `force: 1` is this card's printed FRC cost on the Vega sheet; it was 0 here
    // (card-data audit, 2026-08-17).
    boost: { force: 1, continuous: false, choice: { kind: 'direction', amount: 3 },
      resolve(ctx) {
        const before = ctx.player.pos < ctx.opponent.pos;
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 3);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, 3, true);
        const after = ctx.player.pos < ctx.opponent.pos;
        if (before !== after) ctx.engine.reviveBestContinuousBoostFromDiscard(ctx.player);
      }
    }
  },
  {
    key: 'bloody_high_claw', name: 'Bloody High Claw', type: 'ultra', owner: 'vega', gaugeCost: 3,
    range: [1, 2], pow: 4, spd: 6, arm: 0, grd: 0,
    text: 'Before: If 3+ spaces behind opponent, +3 POW.\nHit: Move up to 8.',
    boostText: '[+] +0~1 RNG and your attacks are Critical.\nCleanup: If not stunned, spend {1} to sustain.',
    hooks: {
      before(ctx) {
        const behind = ctx.engine.spacesBehindAwayFrom(ctx.defender, ctx.attacker);
        if (behind >= 3) ctx.powBonus = (ctx.powBonus || 0) + 3;
      },
      hitSelfMove: { min: 0, max: 8 },
    },
    boost: { force: 1, continuous: true,
      rangeMaxBonus: 1,
      forcesFreeCritical: true, // Checked in engine.js; all attacks are Critical free
      sustainIfNotStunnedCost: 1
    }
  },
  {
    key: 'splendid_claw', name: 'Splendid Claw', type: 'ultra', owner: 'vega', gaugeCost: 3,
    range: [1, 2], pow: 7, spd: 4, arm: 0, grd: 0,
    text: 'Before: Close 3.\nHit: Opponent discards 3 at random.',
    boostText: '[+] +1 POW, +1 ARM.\nCleanup: If not stunned, spend {1} to sustain.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); },
      hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 3); },
    },
    boost: { force: 0, continuous: true,
      statMods: { pow: 1, arm: 1 },
      sustainIfNotStunnedCost: 1
    }
  },
];

// === AKUMA (Street Fighter set) ===
// === AKUMA (owner: 'akuma') === Source: EXdata.xlsx "Akuma" sheet, verified 2026-08-13
const AKUMA = [
  {
    key: 'gohadoken', name: 'Gohadoken', type: 'special', owner: 'akuma',
    range: [2, 6], pow: 5, spd: 4, arm: 0, grd: 0,
    text: '',
    criticalText: 'Critical: +1 SPD, -2 POW.',
    boostText: '[+] +1 POW.\nNow: Spend up to 5 life to draw that many cards.',
    critical: { statMods: { spd: 1, pow: -2 } },
    boost: {
      force: 0, continuous: true, statMods: { pow: 1 },
      choice: { kind: 'life_for_draw', max: 5, lifePerDraw: 1 },
      resolve(ctx) {
        const spend = ctx.engine.spendLife(ctx.player, ctx.lifeSpendForDraw || 0, 5, 'Gohadoken');
        if (spend > 0) ctx.engine.draw(ctx.player, spend);
      },
    }
  },
  {
    key: 'goshoryuken', name: 'Goshoryuken', type: 'special', owner: 'akuma',
    range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0,
    text: 'Before: Close 1.\nHit: Push 2.',
    boostText: 'Add this card to your Gauge or Move 1. Then, take another action.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 1, continuous: false, bonusAction: true,
      choice: { kind: 'gauge_or_move', amount: 1 },
      resolve(ctx) {
        const pick = ctx.gaugeOrMoveChoice || 'gauge';
        if (pick === 'advance') {
          ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true);
        } else if (pick === 'retreat') {
          ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
        } else {
          ctx.gaugeInsteadOfDiscard = true;
          ctx.engine.logMsg(`Goshoryuken is added directly to ${ctx.player.name}'s Gauge.`, 'gauge', ctx.player.id);
        }
      },
    }
  },
  {
    key: 'hyakkishu', name: 'Hyakkishu', type: 'special', owner: 'akuma',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 0,
    text: "Before: Close 2.\nAfter: For the rest of the Strike, attacks at range 1 don't hit you.",
    criticalText: "Critical: Ignore Armor.",
    boostText: '[+] Now: Strike. The opponent sets their card first.\nAfter: Add this card to your Gauge.',
    notes: 'You still win SPD ties.',
    critical: { ignoreArmor: true },
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      after(ctx) { ctx.attacker.strikeState.rangeImmune.push(1); },
    },
    boost: { force: 0, continuous: true, triggersStrike: true, toGaugeAfterStrike: true, opponentSetsFirst: true }
  },
  {
    key: 'tatsumaki_zankukyaku', name: 'Tatsumaki Zankukyaku', type: 'special', owner: 'akuma',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before: Advance 2.\nHit: If you moved past the opponent during this Strike, they discard a card at random.',
    boostText: '[+] +1 SPD.\nHit: Add this card to your Gauge.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        const after = ctx.attacker.pos < ctx.defender.pos;
        if (before !== after) ctx.sideSwapped = true;
      },
      hit(ctx) {
        if (ctx.sideSwapped || (ctx.attacker.strikeState && ctx.attacker.strikeState.movedPastOpponent)) {
          ctx.engine.randomDiscardFromHand(ctx.defender, 1);
        }
      },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1 }, toGaugeIfHitThisStrike: true }
  },
  {
    key: 'zugaihasatsu', name: 'Zugaihasatsu', type: 'special', owner: 'akuma',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Hit: If the opponent has 4+ Guard, +2 POW.',
    criticalText: 'Critical, Hit: Advantage.',
    boostText: '[+] +2 POW.\nHit: Add this card to your Gauge.',
    critical: { hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Zugaihasatsu'); } },
    hooks: {
      hit(ctx) {
        const defGrd = ctx.defStats ? ctx.defStats.grd : (ctx.defenderCard.grd || 0);
        if (defGrd >= 4) ctx.powBonus = (ctx.powBonus || 0) + 2;
      },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 2 }, toGaugeIfHitThisStrike: true }
  },
  {
    key: 'demon_armageddon', name: 'Demon Armageddon', type: 'ultra', owner: 'akuma', gaugeCost: 4,
    range: [1, 1], pow: 6, spd: 5, arm: 0, grd: 0,
    text: 'All positive POW bonuses applied to you are doubled.',
    boostText: '[+] All positive POW bonuses applied to you are doubled.',
    notes: "Errata: no [+] symbol on first-print copies. It's still a Continuous Boost.",
    hooks: { doublePositivePowBonuses: true },
    boost: { force: 0, continuous: true, doublePositivePowBonuses: true }
  },
  {
    key: 'wrath_of_the_raging_demon', name: 'Wrath of the Raging Demon', type: 'ultra', owner: 'akuma', gaugeCost: 3,
    range: [1, 1], pow: 11, spd: 3, arm: 0, grd: 0,
    text: 'Ignore Armor.\nBefore: Close 2.',
    boostText: '[+] If you have 3 or more bonus POW, +3 SPD.',
    notes: "Errata: no [+] symbol on first-print copies. It's still a Continuous Boost.",
    hooks: {
      ignoreArmor: true,
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 0, continuous: true, spdBonusIfBonusPowAtLeast: { threshold: 3, spd: 3 } }
  },
];

// === GUILE (owner: 'guile') === Source: EXdata.xlsx "Guile" sheet, verified 2026-08-13
const GUILE = [
  {
    key: 'double_sweep_kick', name: 'Double Sweep Kick', type: 'special', owner: 'guile',
    range: [1, 1], pow: 2, spd: 6, arm: 0, grd: 0,
    text: 'Before: Advance 2.\nHit: Advantage.',
    boostText: '[+] +0~1 RNG.\nAt the end of your next turn, add this card to your Gauge.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Double Sweep Kick'); },
    },
    // "+0~1RNG" auto-resolves to +1 per this codebase's "up to X" convention.
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, expireToGaugeAfterTurns: 1 }
  },
  {
    key: 'flash_kick', name: 'Flash Kick', type: 'special', owner: 'guile',
    range: [1, 2], pow: 4, spd: 3, arm: 1, grd: 4,
    text: 'Hit: Push 2.\nAfter: Move 1.',
    criticalText: 'Critical: +2 POW.',
    boostText: '[+] +2 POW.\nAt the end of your next turn, add this card to your Gauge.',
    critical: { statMods: { pow: 2 } },
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
      afterSelfMove: { amount: 1 },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 2 }, expireToGaugeAfterTurns: 1 }
  },
  {
    key: 'reverse_spin_kick', name: 'Reverse Spin Kick', type: 'special', owner: 'guile',
    range: [1, 2], pow: 5, spd: 3, arm: 0, grd: 0,
    text: 'Ignore Guard.',
    criticalText: 'Critical, Hit: The opponent must discard 2 cards at random.',
    boostText: '[+] +1 ARM, +3 GRD.\nAt the end of your next turn, add this card to your Gauge.',
    critical: { hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 2); } },
    hooks: { ignoreGuard: true },
    boost: { force: 0, continuous: true, statMods: { arm: 1, grd: 3 }, expireToGaugeAfterTurns: 1 }
  },
  {
    key: 'sonic_boom', name: 'Sonic Boom', type: 'special', owner: 'guile',
    range: [3, 8], pow: 4, spd: 3, arm: 0, grd: 5,
    text: 'After: Move 1 or 2.',
    criticalText: 'Critical: +2 POW.',
    boostText: '[+] +2 SPD.\nAt the end of your next turn, add this card to your Gauge.',
    critical: { statMods: { pow: 2 } },
    hooks: { afterSelfMove: { min: 1, max: 2 } },
    boost: { force: 0, continuous: true, statMods: { spd: 2 }, expireToGaugeAfterTurns: 1 }
  },
  {
    key: 'spinning_back_knuckle', name: 'Spinning Back Knuckle', type: 'special', owner: 'guile',
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Move 1. The opponent must discard 1 card at random.',
    criticalText: 'Critical: +2 POW.',
    boostText: 'Close 2. If you are not at range 1 after this, you may take another action.',
    critical: { statMods: { pow: 2 } },
    hooks: {
      hitSelfMove: { amount: 1 },
      hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); },
    },
    boost: { force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.closeSelf(ctx.player, ctx.opponent, 2);
        if (ctx.engine.range(ctx.player, ctx.opponent) !== 1) ctx.grantBonusAction = true;
      }
    }
  },
  {
    key: 'flash_explosion', name: 'Flash Explosion', type: 'ultra', owner: 'guile', gaugeCost: 4,
    range: [1, 2], pow: 9, spd: 3, arm: 2, grd: 5,
    text: 'Hit: Push 3.\nAfter: Move 2.',
    boostText: '[+] +2 GRD and your attacks are Critical.\nCleanup: If you were not stunned, you may sustain this boost.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
      afterSelfMove: { amount: 2 },
    },
    // `sustainIfNotStunned`, not `sustainIfNoNormalUsed`: the printed Cleanup clause
    // is "If you were not stunned, you may sustain this boost" — a Stun gate, not a
    // card-type gate. It used to carry the card-type flag, which got the rule wrong
    // in both directions (sustain offered after a Stun, refused after a Normal).
    boost: { force: 0, continuous: true, statMods: { grd: 2 }, forcesFreeCritical: true, sustainIfNotStunned: true }
  },
  {
    key: 'sonic_hurricane', name: 'Sonic Hurricane', type: 'ultra', owner: 'guile', gaugeCost: 3,
    range: [2, 5], pow: 8, spd: 4, arm: 0, grd: 5,
    text: 'After: Move up to 3.',
    boostText: '[+] +2 SPD.\nNow: Strike.',
    hooks: {
      after(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true); },
    },
    boost: { force: 1, continuous: true, statMods: { spd: 2 }, triggersStrike: true }
  },
];

// === CHUN-LI (owner: 'chunli') === Source: EXdata.xlsx "Chun-Li" sheet, verified 2026-08-13
const CHUNLI = [
  {
    key: 'flipping_axe_kick', name: 'Flipping Axe Kick', type: 'special', owner: 'chunli',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: Advance 2.',
    criticalText: 'Critical: +2 POW.',
    boostText: '[+] +1 POW.\nHit: Advantage and add this card to your Gauge.',
    critical: { statMods: { pow: 2 } },
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1 }, toGaugeIfHitThisStrike: true, onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Flipping Axe Kick boost'); } }
  },
  {
    key: 'head_stomp_chunli', name: 'Head Stomp', type: 'special', owner: 'chunli',
    // RNG is printed as "X" on the sheet — this card has NO numeric range band; the
    // only way it connects is the side-swap clause below (rangeIncludeIfSideSwapped).
    // It previously carried an invented `range: [1,1]`, which let it hit at range 1
    // without ever moving past the opponent — a stat that does not exist on the card.
    range: null, rangeIncludeIfSideSwapped: true, pow: 5, spd: 5, arm: 0, grd: 0,
    text: "Before: Advance 3. If you moved past the opponent with this movement, your attack's range includes them.",
    criticalText: "Critical, Hit: +1 POW and draw 1.",
    boostText: '[+] +1 SPD.\nHit: Advantage and add this card to your Gauge.',
    critical: { hit(ctx) { ctx.powBonus = (ctx.powBonus || 0) + 1; ctx.engine.draw(ctx.attacker, 1); } },
    hooks: {
      // Side-swap detection follows the same before/after position comparison every
      // other "did I move past them" card uses (Tatsumaki, Dive); the engine turns
      // ctx.sideSwapped plus this card's rangeIncludeIfSideSwapped into the range
      // exception. No longer deferred.
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true);
        const after = ctx.attacker.pos < ctx.defender.pos;
        if (before !== after) ctx.sideSwapped = true;
      },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1 }, toGaugeIfHitThisStrike: true, onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Head Stomp boost'); } }
  },
  {
    key: 'kikoken', name: 'Kikoken', type: 'special', owner: 'chunli',
    range: [3, 5], pow: 4, spd: 2, arm: 0, grd: 4,
    text: 'After: Lose all Armor, then Move 1.',
    criticalText: 'Critical: +4 ARM.',
    boostText: '[+] Ignore Armor\nNow: Strike.\nHit: Add this card to your Gauge.',
    critical: { statMods: { arm: 4 } },
    hooks: {
      afterLoseAllArmor: true,
      afterSelfMove: { amount: 1 },
    },
    boost: { force: 0, continuous: true, ignoreArmor: true, triggersStrike: true, toGaugeIfHitThisStrike: true }
  },
  {
    key: 'lightning_legs', name: 'Lightning Legs', type: 'special', owner: 'chunli',
    range: [1, 2], pow: 3, spd: 6, arm: 0, grd: 0,
    text: '',
    criticalText: 'Critical, After: If you hit, you may return this card to the top of your deck. If you do, sustain one of your Boosts.',
    boostText: '[+] After: If you hit, return your attack to the top of your deck and add this card to your Gauge.',
    critical: { onHitReturnAttackToDeckTop: true, sustainBoostIfReturned: true },
    boost: { force: 0, continuous: true, onHitReturnAttackToDeckTopAndSelfToGauge: true }
  },
  {
    key: 'spinning_bird_kick', name: 'Spinning Bird Kick', type: 'special', owner: 'chunli',
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 4,
    text: 'Before: Advance 3.\nHit: If you moved past the opponent during this Strike, Push or Pull 2.',
    boostText: '[+] Ignore Guard\nNow: Strike.\nHit: Add this card to your Gauge.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true);
        const after = ctx.attacker.pos < ctx.defender.pos;
        if (before !== after) ctx.sideSwapped = true;
      },
      interactiveHit: 'grasp_move', moveMin: 2, moveMax: 2, interactiveHitOnlyIfSideSwapped: true,
    },
    boost: { force: 1, continuous: true, ignoreGuard: true, triggersStrike: true, toGaugeIfHitThisStrike: true }
  },
  {
    key: 'hosenka', name: 'Hosenka', type: 'ultra', owner: 'chunli', gaugeCost: 4,
    range: [1, 2], pow: 9, spd: 4, arm: 0, grd: 0,
    text: 'Before: Close 2.',
    criticalText: 'Critical: +2 POW.',
    boostText: 'The opponent must discard 3 Normals, or reveal their hand and discard all Normals.',
    critical: { statMods: { pow: 2 } },
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 2, continuous: false, choice: { kind: 'opp_hand_normals_discard', count: 3 } }
  },
  {
    key: 'kikousho', name: 'Kikousho', type: 'ultra', owner: 'chunli', gaugeCost: 2,
    range: [1, 3], pow: 7, spd: 2, arm: 0, grd: 0,
    text: "Attacks at range 4+ don't hit you.\nAfter: If this attack did not hit the opponent, draw a card and add the top 2 cards of your discard pile to Gauge.",
    boostText: '[+] Stun Immunity\nNow: Strike.\nHit: Add this card to your Gauge.',
    hooks: {
      rangeImmuneRanges: [4, 5, 6, 7, 8],
      after(ctx) {
        if (!ctx.hitLanded) {
          ctx.engine.draw(ctx.attacker, 1);
          const n = Math.min(2, ctx.attacker.discard.length);
          for (let i = 0; i < n; i++) ctx.attacker.gauge.push(ctx.attacker.discard.pop());
        }
      },
    },
    boost: { force: 1, continuous: true, stunImmune: true, triggersStrike: true, toGaugeIfHitThisStrike: true }
  },
];

// === DAN (owner: 'dan') === Source: EXdata.xlsx "Dan" sheet, verified 2026-08-13
const DAN = [
  {
    key: 'dankukyaku', name: 'Dankukyaku', type: 'special', owner: 'dan',
    range: [1, 2], pow: 3, spd: 6, arm: 0, grd: 0,
    text: 'Before: Advance 3. If you moved past the opponent during this movement, this attack does not hit.\nAfter: Place a card from your hand on top of your deck.',
    boostText: 'Move 3, then add a card from hand to Gauge.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true);
        if ((ctx.attacker.pos < ctx.defender.pos) !== before) {
          ctx.sideSwapped = true;
          ctx.selfCannotHit = true;
        }
      },
      afterZonePick: { from: 'hand', to: 'deck_top', count: 1 },
    },
    boost: { force: 1, continuous: false, choice: { kind: 'direction', amount: 3, thenHandToGauge: true },
      resolve(ctx) {
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 3);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, 3, true);
      }
    }
  },
  {
    key: 'gadouken', name: 'Gadouken', type: 'special', owner: 'dan',
    range: [1, 4], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'After: If you hit, you may return this card to the top of your deck. If you do, add a card from hand to Gauge.',
    boostText: "Look at the opponent's hand. Discard any number of cards from your hand, then Strike.",
    hooks: {
      onHitOptionalReturnToDeckTopAndHandToGauge: true,
    },
    boost: { force: 1, continuous: false, choice: { kind: 'hand_multi_discard', revealOppHand: true }, triggersStrike: true }
  },
  {
    key: 'koryuken', name: 'Koryuken', type: 'special', owner: 'dan',
    range: [1, 2], pow: 0, spd: 6, arm: 0, grd: 0,
    text: "Hit: Discard the top card of your deck. This attack has +X POW, where X is the discarded card's printed POW.",
    boostText: '[+] Your attacks are Critical.\nCleanup: If you are not stunned, you may sustain this boost.',
    hooks: {
      hit(ctx) {
        const top = ctx.attacker.deck[ctx.attacker.deck.length - 1];
        if (top) {
          ctx.attacker.deck.pop();
          if (ctx.attacker.knownDeckTop && ctx.attacker.knownDeckTop.length > 0) ctx.attacker.knownDeckTop.pop();
          if (ctx.attacker.publicKnownDeckTop && ctx.attacker.publicKnownDeckTop.length > 0) ctx.attacker.publicKnownDeckTop.pop();
          ctx.attacker.discard.push(top);
          ctx.powBonus = (ctx.powBonus || 0) + (top.pow || 0);
          ctx.engine.logMsg(`${ctx.attacker.name}'s Koryuken discards ${top.name} from the deck for +${top.pow || 0} POW.`);
        }
      },
    },
    boost: { force: 0, continuous: true, forcesFreeCritical: true, sustainIfNotStunned: true }
  },
  {
    key: 'saikyo_haraigoshi', name: 'Saikyo Haraigoshi', type: 'special', owner: 'dan',
    range: [1, 1], pow: 2, spd: 7, arm: 0, grd: 0,
    text: 'Hit: Discard up to 3 cards at random from your hand. For each card discarded, Pull 1 and +1 POW.',
    boostText: 'Look at the top card of your deck. You may Strike. If you do not, add that card to your gauge.',
    hooks: {
      hitChoice: {
        allowDecline: true,
        options(ctx) {
          const maxN = Math.min(3, ctx.attacker.hand.length);
          const out = [];
          for (let k = maxN; k >= 1; k--) {
            out.push({ key: `saikyo_discard_${k}`, label: `Discard ${k} random (${k} Pull, +${k} POW)` });
          }
          return out;
        },
        resolve(ctx, choice) {
          if (typeof choice !== 'string' || !choice.startsWith('saikyo_discard_')) return;
          const req = parseInt(choice.slice('saikyo_discard_'.length), 10) || 0;
          const n = Math.max(0, Math.min(3, Math.min(req, ctx.attacker.hand.length)));
          if (n > 0) {
            for (let i = 0; i < n; i++) {
              const rFn = (ctx.engine && typeof ctx.engine.rng === 'function') ? ctx.engine.rng : Math.random;
              const c = ctx.attacker.hand[Math.floor(rFn() * ctx.attacker.hand.length)];
              ctx.engine.discardFromHand(ctx.attacker, c.uid);
            }
            ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, n);
            ctx.powBonus = (ctx.powBonus || 0) + n;
          }
        },
      },
    },
    boost: { force: 0, continuous: false, choice: { kind: 'deck_peek_choice', mayStrikeOrGauge: true } }
  },
  {
    key: 'legendary_taunt', name: 'Legendary Taunt', type: 'ultra', owner: 'dan', gaugeCost: 2,
    range: null, pow: 0, spd: 4, arm: 1, grd: 5, alwaysMiss: true,
    text: 'Before: Advance up to 3. You may draw a card. Then, you may play and execute another attack from your hand (carrying out all its Before, Hit, and After triggers).',
    boostText: 'Search your deck for any card and add it to your hand. Discard until you have one card in hand. You may skip your draw step this turn.',
    hooks: {
      beforeInteractiveMove: { kind: 'advance', min: 0, max: 3 },
      beforeInteractiveDraw: true,
      beforePlayNestedAttack: true,
    },
    boost: { force: 0, continuous: false, choice: { kind: 'deck_search', discardDownTo: 1, maySkipDraw: true } }
  },
  {
    key: 'haoh_gadouken', name: 'Haoh Gadouken', type: 'ultra', owner: 'dan', gaugeCost: 3, freeIfEmptyHand: true,
    range: [1, 4], pow: 7, spd: 1, arm: 0, grd: 0,
    text: "If you have no cards in hand, ignore this card's Gauge cost.\nAttacks at range 2~5 don't hit you.",
    boostText: '[+] Hit: If you have no cards in hand, +4 POW.',
    notes: "Errata: no [+] symbol on first-print copies. It's still a Continuous Boost.",
    hooks: { rangeImmuneRanges: [2, 3, 4, 5] },
    boost: { force: 0, continuous: true,
      onHit(ctx) { if (ctx.player.hand.length === 0) ctx.powBonus = (ctx.powBonus || 0) + 4; }
    }
  },
  {
    key: 'shisso_buraiken', name: 'Shisso Buraiken', type: 'ultra', owner: 'dan', gaugeCost: 3, freeIfEmptyHand: true,
    range: [1, 1], pow: 7, spd: 5, arm: 0, grd: 0,
    text: "If you have no cards in hand, ignore this card's Gauge cost.\nBefore: Close 2.\nHit: Advantage.",
    boostText: 'Place a card from your hand on top of your deck. You may skip your draw step this turn.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Shisso Buraiken'); },
    },
    boost: { force: 0, continuous: false, choice: { kind: 'hand_to_deck_top', maySkipDraw: true } }
  },
];

// === M. BISON (owner: 'mbison') === Source: EXdata.xlsx "M. Bison" sheet, verified 2026-08-13
const MBISON = [
  {
    key: 'devil_reverse', name: 'Devil Reverse', type: 'special', owner: 'mbison',
    range: [1, 2], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'After: Retreat up to 2.',
    criticalText: 'Critical, Hit: Advance or Retreat 3.',
    boostText: 'If the opponent has more cards in hand than you, draw 3. Add this card to your Gauge.',
    notes: "It's called Bison Dollars.",
    critical: {
      hitSelfMove: { amount: 3 },
    },
    hooks: {
      afterSelfMove: { mode: 'retreat_up_to', min: 0, max: 2 },
    },
    boost: { force: 0, continuous: false, toGaugeInstead: true,
      resolve(ctx) { if (ctx.opponent.hand.length > ctx.player.hand.length) ctx.engine.draw(ctx.player, 3); }
    }
  },
  {
    key: 'head_stomp_mbison', name: 'Head Stomp', type: 'special', owner: 'mbison',
    range: [2, 3], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'After: Close 2. If the opponent is stunned, Push or Pull up to 2.',
    criticalText: 'Critical: +1 POW, +1 SPD.',
    boostText: '[+] Stun Immunity\nYour attacks are Critical.',
    critical: { statMods: { pow: 1, spd: 1 } },
    hooks: {
      after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      afterStunPushPull: { min: 0, max: 2 },
    },
    boost: { force: 1, continuous: true, stunImmune: true, forcesFreeCritical: true }
  },
  {
    key: 'psycho_crusher', name: 'Psycho Crusher', type: 'special', owner: 'mbison',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before: Advance 3.',
    criticalText: 'Critical, Hit: Advance or Retreat 3, then draw.',
    boostText: '[+] +1 POW for each card in your Gauge (max 5)',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true); },
    },
    critical: {
      hitSelfMove: { amount: 3, drawAfter: 1 },
    },
    boost: { force: 1, continuous: true, powPerGaugeCardMax: 5 }
  },
  {
    key: 'sliding_kick', name: 'Sliding Kick', type: 'special', owner: 'mbison',
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 3,
    text: 'Before: Close 2.',
    criticalText: 'Critical, Hit: +2 POW, Push 2.',
    boostText: 'Retreat 2. If you are at range 3, take another action.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    critical: { hit(ctx) { ctx.powBonus = (ctx.powBonus || 0) + 2; ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); } },
    boost: { force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
        if (ctx.engine.range(ctx.player, ctx.opponent) === 3) ctx.grantBonusAction = true;
      }
    }
  },
  {
    key: 'somersault_skull_diver', name: 'Somersault Skull Diver', type: 'special', owner: 'mbison',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before: Advance 1 or 2.\nHit: Push 2.',
    criticalText: 'Critical: +1 POW, +6 GRD and Ignore Armor.',
    boostText: 'Name a card. Opponent must discard that card or reveal a hand with none.\nIf a card was discarded this way, Strike.',
    critical: { statMods: { pow: 1, grd: 6 }, ignoreArmor: true },
    hooks: {
      beforeInteractiveMove: { kind: 'advance', min: 1, max: 2 },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 0, continuous: false, choice: { kind: 'card_name' },
      resolve(ctx) {
        const name = ctx.namedCardKey;
        const idx = ctx.opponent.hand.findIndex(c => c.key === name);
        if (idx !== -1) {
          const [c] = ctx.opponent.hand.splice(idx, 1);
          ctx.engine.consumeKnownHandKey(ctx.opponent, c.key);
          ctx.opponent.discard.push(c);
          ctx.engine.logMsg(`${ctx.opponent.name} discards their ${c.name} (named by Somersault Skull Diver).`);
          ctx.grantTriggersStrike = true;
        } else {
          ctx.engine.logMsg(`${ctx.opponent.name} reveals their hand: ${ctx.opponent.hand.map(c => c.name).join(', ') || '(empty)'} — no copy of the named card.`);
          ctx.engine.recordHandReveal(ctx.opponent);
        }
      } }
  },
  {
    key: 'nightmare_booster', name: 'Nightmare Booster', type: 'ultra', owner: 'mbison', gaugeCost: 3,
    range: [2, 3], pow: 6, spd: 6, arm: 0, grd: 0,
    text: "After: Close 1 or 2.",
    criticalText: "Critical, Hit: Opponent's attack doesn't hit, Advantage.",
    boostText: 'Reveal your hand. Add the top 3 cards of discard to Gauge.',
    critical: {
      hit(ctx) {
        ctx.attacker.strikeState.unhittable = true;
        ctx.engine.grantAdvantage(ctx.attacker, 'Nightmare Booster');
      }
    },
    hooks: {
      afterSelfMove: { mode: 'close_up_to', min: 1, max: 2 },
    },
    boost: { force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.recordHandReveal(ctx.player);
        const n = Math.min(3, ctx.player.discard.length);
        for (let i = 0; i < n; i++) { ctx.player.gauge.push(ctx.player.discard.pop()); }
      }
    }
  },
  {
    key: 'psycho_punisher', name: 'Psycho Punisher', type: 'ultra', owner: 'mbison', gaugeCost: 3,
    range: [1, 2], pow: 7, spd: 4, arm: 0, grd: 4,
    text: 'Before: Close 2.\nAfter: Advance 1 or 2.',
    criticalText: 'Critical, Hit: +2 POW, Advantage.',
    boostText: 'Move up to 5.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      afterSelfMove: { mode: 'advance_up_to', min: 1, max: 2 },
    },
    critical: { hit(ctx) { ctx.powBonus = (ctx.powBonus || 0) + 2; ctx.engine.grantAdvantage(ctx.attacker, 'Psycho Punisher'); } },
    boost: { force: 0, continuous: false, choice: { kind: 'self_move_up_to', min: 0, max: 5 },
      resolve(ctx) {
        const steps = ctx.advanceSteps != null ? Math.max(0, Math.min(5, ctx.advanceSteps | 0)) : 5;
        if (steps <= 0) return;
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
      }
    }
  },
];

// === SAGAT (owner: 'sagat') === Source: EXdata.xlsx "Sagat" sheet, verified 2026-08-13
const SAGAT = [
  {
    key: 'low_step_kick', name: 'Low Step Kick', type: 'special', owner: 'sagat',
    range: [1, 2], pow: 2, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 1.',
    criticalText: 'Critical: Ignore Guard.',
    boostText: '[+] If your next attack is "Tiger Uppercut", it has +2 POW, +2 SPD, +2 GRD, and is Critical.',
    critical: { ignoreGuard: true },
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: {
      force: 0,
      continuous: true,
      conditionalAttackBuff: {
        targetKey: 'tiger_uppercut',
        statMods: { pow: 2, spd: 2, grd: 2 },
        grantsFreeCritical: true,
      },
    }
  },
  {
    key: 'low_tiger_shot', name: 'Low Tiger Shot', type: 'special', owner: 'sagat',
    range: [3, 8], pow: 5, spd: 2, arm: 0, grd: 5,
    text: 'Hit: Push 1.\nAfter: If you hit, you may return this card to the top of your deck. If you do, add top of discard to Gauge.',
    criticalText: 'Critical, Hit: +1 POW, draw 1.',
    boostText: 'Retreat 2. If you are at range 3, take another action.',
    critical: { hit(ctx) { ctx.powBonus = (ctx.powBonus || 0) + 1; ctx.engine.draw(ctx.attacker, 1); } },
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
      interactiveAfter: 'hadoken_recycle',
    },
    boost: { force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
        if (ctx.engine.range(ctx.player, ctx.opponent) === 3) ctx.grantBonusAction = true;
      }
    }
  },
  {
    key: 'tiger_knee', name: 'Tiger Knee', type: 'special', owner: 'sagat',
    range: [1, 1], pow: 5, spd: 3, arm: 0, grd: 4,
    text: 'Before: Close 2.\nHit: Advantage.',
    criticalText: 'Critical, After: If the opponent is stunned, Push 3.',
    boostText: '[+] +1 SPD.\nHit: Add this card to your Gauge.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Tiger Knee'); },
      // "Critical, After: if the opponent is stunned, Push 3" — can only
      // ever be caused by whichever card acts FIRST this exchange (see
      // engine.js's own afterStunCheck comment), and only applies when
      // Critical was paid (ctx.criticalPaid), checked inline here rather
      // than via the `critical` field since afterStunCheck fires from a
      // different point in resolveStrikeSteps than critical.after would.
      afterStunCheck(ctx, opponentWasStunned) {
        if (opponentWasStunned && ctx.criticalPaid) ctx.engine.pushAway(ctx.defender, ctx.attacker, 3);
      },
    },
    critical: { inlineEffect: true },
    boost: { force: 0, continuous: true, statMods: { spd: 1 }, toGaugeIfHitThisStrike: true }
  },
  {
    key: 'tiger_shot', name: 'Tiger Shot', type: 'special', owner: 'sagat',
    range: [2, 5], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Push 1. Add the top card of your discard to Gauge, then draw 1.',
    criticalText: 'Critical, Hit: Draw 1, then opponent must discard 1.',
    boostText: '[+] +0~1 RNG.\nNow: Strike.',
    critical: { hit(ctx) { ctx.engine.draw(ctx.attacker, 1); ctx.engine.randomDiscardFromHand(ctx.defender, 1); } },
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        const top = ctx.attacker.discard[ctx.attacker.discard.length - 1];
        if (top) { ctx.attacker.discard.pop(); ctx.attacker.gauge.push(top); }
        ctx.engine.draw(ctx.attacker, 1);
      },
    },
    // "+0~1RNG" auto-resolves to +1 per this codebase's convention.
    boost: { force: 1, continuous: true, rangeMaxBonus: 1, triggersStrike: true }
  },
  {
    key: 'tiger_uppercut', name: 'Tiger Uppercut', type: 'special', owner: 'sagat',
    range: [1, 1], pow: 4, spd: 4, arm: 3, grd: 3,
    text: 'Before: Close 1.\nAfter: Lose all Armor.',
    criticalText: 'Critical, Hit: Push 2.',
    boostText: 'If the opponent is at range 1, they must discard 2 cards at random. Then, Strike.',
    critical: { hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); } },
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      afterLoseAllArmor: true,
    },
    // "If opponent at range 1, discard 2, then Strike" — the discard is
    // conditional on live board position at boost-play time, which IS safe
    // to check directly (no ordering hazard, unlike the Armor-loss above).
    // `force: 1` is this card's printed FRC cost on the Sagat sheet; it was 0 here,
    // i.e. a hand-stripping Boost that also Strikes was free (card-data audit,
    // 2026-08-17).
    boost: { force: 1, continuous: false, triggersStrike: true,
      resolve(ctx) { if (ctx.engine.range(ctx.player, ctx.opponent) === 1) ctx.engine.randomDiscardFromHand(ctx.opponent, 2); }
    }
  },
  {
    key: 'tiger_cannon', name: 'Tiger Cannon', type: 'ultra', owner: 'sagat', gaugeCost: 4,
    range: [2, 5], pow: 4, spd: 6, arm: 0, grd: 0,
    text: 'Hit: Push 3, Advantage.',
    boostText: '[+] +4 SPD.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); ctx.engine.grantAdvantage(ctx.attacker, 'Tiger Cannon'); },
    },
    boost: { force: 1, continuous: true, statMods: { spd: 4 } }
  },
  {
    key: 'tiger_destruction', name: 'Tiger Destruction', type: 'ultra', owner: 'sagat', gaugeCost: 2,
    range: [1, 1], pow: 7, spd: 5, arm: 0, grd: 0,
    text: 'Before: Advance 3.',
    boostText: '[+] +0~1 RNG, +2 ARM, +2 GRD.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true); },
    },
    boost: { force: 0, continuous: true, statMods: { arm: 2, grd: 2 }, rangeMaxBonus: 1 }
  },
];

// === BLANKA (owner: 'blanka') === Source: docs/blanka-character-design.md (v2.2)
const BLANKA = [
  {
    key: 'blanka_rolling_attack', name: 'Rolling Attack', type: 'special', owner: 'blanka',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before: Advance up to 3.\nHit: Retreat 2.',
    boostText: '[+] If the opponent\'s attack has a Max Range of 3 or greater, +2 ARM and +2 GRD.',
    criticalText: 'Critical: +2 POW. If you moved past your opponent during this Strike, After: Retreat 2.',
    hooks: {
      beforeInteractiveMove: { kind: 'advance', min: 0, max: 3 },
      hit(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
    },
    critical: {
      statMods: { pow: 2 },
      after(ctx) {
        if (ctx.sideSwapped || (ctx.attacker.strikeState && ctx.attacker.strikeState.movedPastOpponent)) {
          ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2);
        }
      },
    },
    boost: {
      force: 0, continuous: true,
      liveStatModsVsOpponentAttack(info) {
        return (info && info.oppMaxRange != null && info.oppMaxRange >= 3) ? { arm: 2, grd: 2 } : {};
      },
    },
  },
  {
    key: 'blanka_electric_thunder', name: 'Electric Thunder', type: 'special', owner: 'blanka',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 5,
    text: 'Whenever your opponent hits you at Range 1 during this Strike, they lose 2 Life.\nHit: You may Push 1.',
    boostText: '[+] +2 POW, +2 GRD. Whenever your opponent hits you at Range 1 during this Strike, add the top card of your deck to your Gauge and draw 1 card.',
    criticalText: 'Critical: +0~1 RNG and +2 GRD.',
    hooks: {
      onWasHitAtRange1(ctx) {
        ctx.engine.loseLife(ctx.attacker, 2, `${ctx.defender.name}'s Electric Thunder`);
      },
      interactiveHit: 'grasp_move', moveMin: 0, moveMax: 1, moveForceDirection: 'retreat',
    },
    critical: { statMods: { grd: 2 }, rangeMaxBonus: 1 },
    boost: {
      force: 1, continuous: true, statMods: { pow: 2, grd: 2 },
      onWasHitAtRange1(ctx) {
        ctx.engine.addTopDeckToGauge(ctx.defender, 'Static Charge');
        ctx.engine.draw(ctx.defender, 1);
      },
    },
  },
  {
    key: 'blanka_vertical_roll', name: 'Vertical Roll', type: 'special', owner: 'blanka',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 4,
    text: 'If the opponent\'s attack has Speed 5 or greater, +3 GRD.\nAfter: Retreat 1.',
    boostText: 'Retreat 1, then Advance up to 3.',
    criticalText: 'Critical: +2 POW and Ignore Armor.',
    hooks: {
      statModsVsOpponentAttack(info) {
        return (info && info.oppSpd != null && info.oppSpd >= 5) ? { grd: 3 } : {};
      },
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1); },
    },
    critical: { statMods: { pow: 2 }, ignoreArmor: true },
    boost: {
      force: 0, continuous: false,
      choice: { kind: 'self_advance', retreatFirst: 1, min: 0, max: 3 },
      resolve(ctx) {
        ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
        const steps = (ctx.advanceSteps != null) ? Math.max(0, Math.min(3, ctx.advanceSteps | 0)) : 3;
        if (steps > 0) ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
      },
    },
  },
  {
    key: 'blanka_wild_fang', name: 'Wild Fang', type: 'special', owner: 'blanka',
    range: [1, 1], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Ignore Guard.\nBefore: You may spend up to {2}. This attack gains +2 POW for each Force spent.\nHit: Retreat 2, then Pull 1.',
    boostText: '[+] +1 POW. At the end of the Strike, if your opponent is at Range 1~2, they lose 2 Life.',
    criticalText: 'Critical: +1 SPD. Hit: Gain Advantage.',
    hooks: {
      ignoreGuard: true,
      beforeOptionalForceSpendForPow: { max: 2, powPerForce: 2 },
      hit(ctx) {
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2);
        ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 1);
      },
    },
    critical: {
      statMods: { spd: 1 },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Wild Fang Critical'); },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 1 },
      onEndOfStrikeMaxRange: 2,
      onEndOfStrike(engine, owner, opponent) {
        const d = engine.range(owner, opponent);
        if (d >= 1 && d <= 2 && opponent.life > 0) {
          engine.loseLife(opponent, 2, `${owner.name}'s Overcharge`);
        }
      },
    },
  },
  {
    key: 'blanka_amazon_river_run', name: 'Amazon River Run', type: 'special', owner: 'blanka',
    range: [1, 1], pow: 4, spd: 3, arm: 0, grd: 4,
    text: 'If the opponent\'s attack has a Min Range of 2 or greater, +2 SPD and +2 GRD.\nBefore: Close 2.\nHit: Gain Advantage.',
    boostText: 'Advance up to 2, then Strike.',
    criticalText: 'Critical: +1 POW. Opponent\'s attacks with a Min Range of 2 or greater do not hit you.',
    hooks: {
      statModsVsOpponentAttack(info) {
        return (info && info.oppMinRange != null && info.oppMinRange >= 2) ? { spd: 2, grd: 2 } : {};
      },
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Amazon River Run'); },
    },
    critical: { statMods: { pow: 1 }, immuneToMinRangeAtLeast: 2 },
    boost: {
      force: 1, continuous: false,
      choice: { kind: 'self_advance', min: 0, max: 2 },
      triggersStrike: true,
      resolve(ctx) {
        const steps = (ctx.advanceSteps != null) ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 2;
        if (steps > 0) ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
      },
    },
  },
  {
    key: 'blanka_ground_shave_rolling', name: 'Ground Shave Rolling', type: 'ultra', owner: 'blanka', gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 2,
    text: 'Before: Advance up to 3.\nIf you moved past your opponent during this Strike, +2 POW and Ignore Guard.\nAfter: Retreat 1.',
    boostText: '[+] +2 POW and +1 SPD.',
    hooks: {
      beforeInteractiveMove: { kind: 'advance', min: 0, max: 3 },
      bonusIfSideSwapped: { pow: 2, ignoreGuard: true },
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 2, spd: 1 } },
  },
  {
    key: 'blanka_shout_of_earth', name: 'Shout of Earth', type: 'ultra', owner: 'blanka', gaugeCost: 3,
    range: [1, 3], pow: 7, spd: 3, arm: 0, grd: 0,
    text: 'Stun Immunity and Ignore Armor.\nWhile at Range 1, +2 POW.\nHit: You may Push 2.',
    boostText: '[+] +1 POW, Ignore Armor, and Stun Immunity.',
    hooks: {
      stunImmune: true,
      ignoreArmor: true,
      liveRangePowBonus: { range: 1, pow: 2 },
      interactiveHit: 'grasp_move', moveMin: 0, moveMax: 2, moveForceDirection: 'retreat',
    },
    boost: { force: 1, continuous: true, statMods: { pow: 1 }, ignoreArmor: true, stunImmune: true },
  },
];

// === DHALSIM (owner: 'dhalsim') === Source: docs/dhalsim-character-design.md (v2)
const DHALSIM = [
  {
    key: 'dhalsim_yoga_fire', name: 'Yoga Fire', type: 'special', owner: 'dhalsim',
    range: [2, 5], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Hit: Push 1.',
    boostText: 'Look at the top 4 cards of your deck. Put 1 into your hand and the rest on the top or bottom of your deck in any order.\nTake another action.',
    criticalText: 'Critical: +1 POW and +0~1 RNG.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    critical: { statMods: { pow: 1 }, rangeMaxBonus: 1 },
    boost: {
      force: 0, continuous: false, bonusAction: true,
      choice: { kind: 'deck_arrange', count: 4, pickToHand: 1 },
    },
  },
  {
    key: 'dhalsim_yoga_flame', name: 'Yoga Flame', type: 'special', owner: 'dhalsim',
    range: [1, 2], pow: 5, spd: 3, arm: 0, grd: 4,
    text: 'Hit: Push 2.',
    boostText: '[+] +2 POW and Ignore Guard.',
    criticalText: 'Critical: +1 POW, Ignore Armor, and Ignore Guard.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    critical: { statMods: { pow: 1 }, ignoreArmor: true, ignoreGuard: true },
    boost: { force: 1, continuous: true, statMods: { pow: 2 }, ignoreGuard: true },
  },
  {
    key: 'dhalsim_yoga_blast', name: 'Yoga Blast', type: 'special', owner: 'dhalsim',
    range: [1, 3], pow: 4, spd: 3, arm: 0, grd: 3,
    text: 'If the opponent moved at least 1 space during this Strike, this attack has +2 POW and +3 GRD.\nHit: Push 2.',
    boostText: '[+] Now: Look at the top 3 cards of your deck. Put 1 into your hand and the rest on the top or bottom of your deck in any order.\n+1 SPD. Hit: Push 1.',
    criticalText: 'Critical: +1 POW and +2 GRD.',
    hooks: {
      powAndGuardBonusIfOppMoved: { pow: 2, grd: 3 },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    critical: { statMods: { pow: 1, grd: 2 } },
    boost: {
      force: 1, continuous: true,
      statMods: { spd: 1 },
      choice: { kind: 'deck_arrange', count: 3, pickToHand: 1 },
      onHit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
  },
  {
    key: 'dhalsim_yoga_mummy', name: 'Yoga Mummy', type: 'special', owner: 'dhalsim',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 2.\nHit: Push 1.',
    boostText: 'Move up to 2, then Strike.',
    criticalText: 'Critical: +1 POW. Hit: Gain Advantage.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    critical: {
      statMods: { pow: 1 },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Yoga Mummy Critical'); },
    },
    boost: {
      force: 0, continuous: false,
      choice: { kind: 'self_move_up_to', max: 2 },
      triggersStrike: true,
      resolve(ctx) {
        const steps = (ctx.advanceSteps != null) ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 2;
        const dir = ctx.moveDirection || 'retreat';
        if (steps > 0) {
          if (dir === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
          else ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
        }
      },
    },
  },
  {
    key: 'dhalsim_yoga_teleport', name: 'Yoga Teleport', type: 'special', owner: 'dhalsim',
    range: [1, 2], pow: 2, spd: 5, arm: 0, grd: 0,
    text: 'Before: Place yourself in any unoccupied space up to 3 spaces away (counting occupied spaces).',
    boostText: 'Place yourself in any unoccupied space up to 3 spaces away (counting occupied spaces). Take another action.',
    criticalText: 'Critical: +2 POW. Hit: Gain Advantage.',
    hooks: {
      beforeInteractiveMove: { kind: 'teleport', maxDist: 3 },
    },
    critical: {
      statMods: { pow: 2 },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Yoga Teleport Critical'); },
    },
    boost: {
      force: 2, continuous: false, bonusAction: true,
      choice: { kind: 'teleport_space', maxDist: 3 },
      resolve(ctx) {
        const dest = ctx.teleportSpace;
        const legal = ctx.engine.getTeleportSpaces(ctx.player, ctx.opponent, 3);
        const target = (Number.isInteger(dest) && legal.includes(dest)) ? dest : ctx.engine.chooseDefaultTeleportSpace(ctx.player, ctx.opponent, legal);
        if (target != null && target !== ctx.player.pos) {
          ctx.engine.placeSelf(ctx.player, ctx.opponent, target, 'Yoga Illusion');
        }
      },
    },
  },
  {
    key: 'dhalsim_yoga_inferno', name: 'Yoga Inferno', type: 'ultra', owner: 'dhalsim', gaugeCost: 2,
    range: [1, 4], pow: 6, spd: 4, arm: 0, grd: 3,
    text: 'While at Range 3 or greater, this attack has +1 SPD.\nIgnore Armor.\nHit: Push 3.',
    boostText: '[+] +3 POW and Ignore Armor.',
    hooks: {
      liveStatMods(owner, opponent, engine) {
        return engine.range(owner, opponent) >= 3 ? { spd: 1 } : {};
      },
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 3 }, ignoreArmor: true },
  },
  {
    key: 'dhalsim_yoga_catastrophe', name: 'Yoga Catastrophe', type: 'ultra', owner: 'dhalsim', gaugeCost: 2,
    range: [2, 6], pow: 5, spd: 2, arm: 0, grd: 0,
    text: 'Stun Immunity.\nHit: Push 2 and gain Advantage.\nAfter: Move up to 2.',
    boostText: '[+] +2 POW, +0~1 RNG, and Stun Immunity.',
    hooks: {
      stunImmune: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Yoga Catastrophe');
      },
      afterSelfMove: { kind: 'move', min: 0, max: 2 },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2 }, rangeMaxBonus: 1, stunImmune: true },
  },
];

// === BALROG (owner: 'balrog') === Custom SF3: Charge Rushdown / High-Low Bruiser
const BALROG = [
  {
    key: 'balrog_dash_straight', name: 'Dash Straight', type: 'special', owner: 'balrog',
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 2.\nHit: Push 2.\nIf used from your Character Card, +1 SPD.',
    criticalText: 'Critical: +2 POW.',
    boostText: 'Add this to your Gauge. If you have a card set on your Character Card, draw 1.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
      fromChargedCardStatMods: { spd: 1 },
    },
    critical: { statMods: { pow: 2 } },
    boost: {
      force: 0, continuous: false, toGaugeInstead: true,
      resolve(ctx) {
        if (ctx.player.chargedCard) ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'balrog_dash_low', name: 'Dash Low', type: 'special', owner: 'balrog',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 2.\nHit: Gain Advantage.',
    criticalText: 'Critical: Hit: Opponent discards a random card.',
    boostText: 'Close 2. If you have a card set on your Character Card, Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Dash Low'); },
    },
    critical: {
      hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); },
    },
    boost: {
      force: 1, continuous: false, conditionalTriggersStrikeIfCharged: true,
      resolve(ctx) {
        ctx.engine.closeSelf(ctx.player, ctx.opponent, 2);
        if (ctx.player.chargedCard) ctx.grantTriggersStrike = true;
      },
    },
  },
  {
    key: 'balrog_dash_swing_blow', name: 'Dash Swing Blow', type: 'special', owner: 'balrog',
    range: [1, 1], pow: 4, spd: 3, arm: 0, grd: 2,
    text: 'Ignore Guard.\nBefore: Close 2.\nIf used from your Character Card, +1 ARM and +1 GRD.',
    criticalText: 'Critical: +1 SPD.',
    boostText: '[+] +2 POW and Ignore Armor.',
    hooks: {
      ignoreGuard: true,
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      fromChargedCardStatMods: { arm: 1, grd: 1 },
    },
    critical: { statMods: { spd: 1 } },
    boost: { force: 1, continuous: true, statMods: { pow: 2 }, ignoreArmor: true },
  },
  {
    key: 'balrog_buffalo_headbutt', name: 'Buffalo Headbutt', type: 'special', owner: 'balrog',
    range: [1, 1], pow: 4, spd: 4, arm: 1, grd: 3,
    text: 'Hit: Push 3.',
    criticalText: 'Critical: Stun Immunity.',
    boostText: '[+] +2 ARM. Hit: Push 2.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    critical: { stunImmune: true },
    boost: {
      force: 0, continuous: true, statMods: { arm: 2 },
      onHit(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 2); },
    },
  },
  {
    key: 'balrog_turn_punch', name: 'Turn Punch', type: 'special', owner: 'balrog',
    range: [1, 2], pow: 5, spd: 2, arm: 1, grd: 2,
    text: 'Attacks at Range 4+ do not hit you.\nBefore: Close 2.\nIf used from your Character Card, +1 POW.',
    criticalText: 'Critical: Stun Immunity.',
    boostText: '[+] Attacks at Range 4+ do not hit you. Now: Close 2.',
    hooks: {
      rangeImmuneRanges: [4, 5, 6, 7, 8],
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      fromChargedCardStatMods: { pow: 1 },
    },
    critical: { stunImmune: true },
    boost: {
      force: 1, continuous: true,
      rangeImmuneRanges: [4, 5, 6, 7, 8],
      nowClose: 2,
    },
  },
  {
    key: 'balrog_crazy_buffalo', name: 'Crazy Buffalo', type: 'ultra', owner: 'balrog', gaugeCost: 3,
    range: [1, 1], pow: 5, spd: 6, arm: 0, grd: 2,
    text: 'Before: Close 3.\nHit: Push 2 and gain Advantage.',
    boostText: 'Add this to your Gauge and draw 2.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Crazy Buffalo');
      },
    },
    boost: {
      force: 1, continuous: false, toGaugeInstead: true,
      resolve(ctx) { ctx.engine.draw(ctx.player, 2); },
    },
  },
  {
    key: 'balrog_dirty_bull', name: 'Dirty Bull', type: 'ultra', owner: 'balrog', gaugeCost: 3,
    range: [1, 1], pow: 6, spd: 5, arm: 0, grd: 2,
    text: 'Ignore Armor and Ignore Guard.\nHit: Push 3 and opponent discards a random card.',
    boostText: '[+] +2 POW. Now: Close 2, then Strike.',
    hooks: {
      ignoreArmor: true,
      ignoreGuard: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 3);
        ctx.engine.randomDiscardFromHand(ctx.defender, 1);
      },
    },
    boost: { force: 2, continuous: true, statMods: { pow: 2 }, nowClose: 2, triggersStrike: true },
  },
];

// === JURI HAN (owner: 'juri') === Custom SF3: Fuha Setup / Feng Shui Install
const JURI = [
  {
    key: 'juri_fuhajin', name: 'Fuhajin', type: 'special', owner: 'juri',
    range: [1, 2], pow: 3, spd: 4, arm: 0, grd: 2,
    text: 'After: Place the top card of your discard pile onto your Character Card as Fuha (max 3).',
    criticalText: 'Critical: +2 POW.',
    boostText: 'Place this card onto your Character Card as Fuha (max 3) and draw 1.',
    hooks: {
      after(ctx) {
        if (ctx.attacker.life > 0 && ctx.defender.life > 0) {
          ctx.engine.addTopDiscardToFuha(ctx.attacker, 'Fuhajin');
        }
      },
    },
    critical: { statMods: { pow: 2 } },
    boost: {
      force: 0, continuous: false, toFuhaInstead: true,
      resolve(ctx) { ctx.engine.draw(ctx.player, 1); },
    },
  },
  {
    key: 'juri_saihasho', name: 'Saihasho', type: 'special', owner: 'juri',
    range: [2, 4], pow: 3, spd: 4, arm: 0, grd: 1,
    text: 'Fuha: +0~2 RNG and +1 POW.\nAfter: Close 2.',
    boostText: '[+] +1 SPD. Hit: Opponent discards a random card.',
    hooks: {
      after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    fuha: { rangeMaxBonus: 2, statMods: { pow: 1 } },
    boost: {
      force: 0, continuous: true, statMods: { spd: 1 },
      onHit(ctx) { ctx.engine.randomDiscardFromHand(ctx.opponent, 1); },
    },
  },
  {
    key: 'juri_ankensatsu', name: 'Ankensatsu', type: 'special', owner: 'juri',
    range: [1, 2], pow: 4, spd: 3, arm: 0, grd: 3,
    text: 'Ignore Guard.\nBefore: Close 1.\nFuha: +2 POW.',
    criticalText: 'Critical: Hit: Gain Advantage.',
    boostText: '[+] Cleanup: If you were hit, Advance 2 and gain Advantage.',
    hooks: {
      ignoreGuard: true,
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
    },
    fuha: { statMods: { pow: 2 } },
    critical: {
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Ankensatsu Critical'); },
    },
    boost: {
      force: 0, continuous: true,
      onCleanupIfWasHit(engine, owner, opponent) {
        if (owner.life > 0 && opponent && opponent.life > 0) {
          engine.advanceSelf(owner, opponent, 2, true);
          engine.grantAdvantage(owner, 'Kasatsushu');
        }
      },
    },
  },
  {
    key: 'juri_tensenrin', name: 'Tensenrin', type: 'special', owner: 'juri',
    range: [1, 1], pow: 3, spd: 5, arm: 0, grd: 3,
    text: 'Fuha: +1 POW and +1 GRD.\nHit: Push 2.',
    boostText: '[+] +1 POW. Hit: Close 1 and draw 1.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    fuha: { statMods: { pow: 1, grd: 1 } },
    boost: {
      force: 0, continuous: true, statMods: { pow: 1 },
      onHit(ctx) {
        ctx.engine.closeSelf(ctx.player, ctx.opponent, 1);
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'juri_shikusen', name: 'Shikusen', type: 'special', owner: 'juri',
    range: [1, 1], pow: 3, spd: 4, arm: 0, grd: 1,
    text: 'Before: Close 3.\nFuha: +1 POW and After: Retreat 2.',
    boostText: 'Advance or Retreat up to 2, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); },
    },
    fuha: {
      statMods: { pow: 1 },
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: {
      force: 1, continuous: false,
      choice: { kind: 'self_move_up_to', max: 2 },
      triggersStrike: true,
      resolve(ctx) {
        const steps = (ctx.advanceSteps != null) ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 2;
        const dir = ctx.moveDirection || 'advance';
        if (steps > 0) {
          if (dir === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
          else ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
        }
      },
    },
  },
  {
    key: 'juri_sakkai_fuhazan', name: 'Sakkai Fuhazan', type: 'ultra', owner: 'juri', gaugeCost: 3,
    range: [1, 4], pow: 5, spd: 4, arm: 0, grd: 3,
    text: 'Fuha: +0~1 RNG and Ignore Armor.\nHit: Push 3.',
    boostText: '[+] +2 SPD. Now: Strike.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    fuha: { rangeMaxBonus: 1, ignoreArmor: true },
    boost: { force: 1, continuous: true, statMods: { spd: 2 }, triggersStrike: true },
  },
  {
    key: 'juri_kaisen_dankairaku', name: 'Kaisen Dankairaku', type: 'ultra', owner: 'juri', gaugeCost: 3,
    range: [1, 1], pow: 6, spd: 5, arm: 0, grd: 4,
    text: 'Ignore Guard.\nBefore: Close 2. When setting this attack, you may discard any number of additional Fuha for +1 POW each.\nHit: Push 2.',
    boostText: 'Look at the opponent\'s hand and discard 1 card from it.',
    allowsExtraFuhaSpend: true,
    hooks: {
      ignoreGuard: true,
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 1, continuous: false,
      choice: { kind: 'opp_hand_discard' },
      resolve(ctx) {
        if (ctx.deferOppHandDiscard) return;
        ctx.engine.resolveOppHandDiscard(ctx.player, ctx.opponent, ctx.oppDiscardUid);
      },
    },
  },
];

// Custom Fighter 3/1 Normal Splits (16 Normals total each: 2x3 + 4x2 + 2x1)
function makeCustomNormals(threeKeys, oneKeys) {
  const threes = new Set(threeKeys);
  const ones = new Set(oneKeys);
  return NORMALS.map(c => {
    if (threes.has(c.key)) return { ...c, copies: 3 };
    if (ones.has(c.key)) return { ...c, copies: 1 };
    return c;
  });
}

const EHONDA_NORMALS   = makeCustomNormals(['focus', 'grasp'],   ['cross', 'dive']);
const DHALSIM_NORMALS  = makeCustomNormals(['cross', 'sweep'],   ['assault', 'grasp']);
const FANG_NORMALS     = makeCustomNormals(['cross', 'focus'],   ['grasp', 'assault']);
const KIMBERLY_NORMALS = makeCustomNormals(['assault', 'dive'],  ['block', 'focus']);
const BLANKA_NORMALS   = makeCustomNormals(['dive', 'cross'],    ['block', 'spike']);
const BALROG_NORMALS   = makeCustomNormals(['assault', 'focus'], ['sweep', 'dive']);
const JURI_NORMALS     = makeCustomNormals(['cross', 'sweep'],   ['assault', 'grasp']);
const IBUKI_NORMALS    = makeCustomNormals(['cross', 'dive'],    ['block', 'focus']);
const RASHID_NORMALS   = makeCustomNormals(['assault', 'cross'], ['block', 'focus']);
const RAIDEN_NORMALS   = makeCustomNormals(['assault', 'grasp'], ['block', 'focus']);
const GORO_NORMALS     = makeCustomNormals(['focus', 'grasp'],   ['cross', 'dive']);
const JOHNNY_NORMALS   = makeCustomNormals(['focus', 'sweep'],   ['dive', 'grasp']);
const SONYA_NORMALS    = makeCustomNormals(['assault', 'spike'], ['block', 'sweep']);
const LIUKANG_NORMALS  = makeCustomNormals(['dive', 'sweep'],    ['block', 'focus']);
const ROSE_NORMALS     = makeCustomNormals(['focus', 'cross'],   ['dive', 'grasp']);
const MAKOTO_NORMALS   = makeCustomNormals(['focus', 'sweep'],   ['cross', 'dive']);
const BARAKA_NORMALS   = makeCustomNormals(['assault', 'grasp'], ['block', 'focus']);
const LAURA_NORMALS    = makeCustomNormals(['grasp', 'assault'], ['block', 'spike']);
const BIRDIE_NORMALS   = makeCustomNormals(['spike', 'sweep'],   ['cross', 'dive']);
const GOUKEN_NORMALS   = makeCustomNormals(['focus', 'block'],   ['dive', 'assault']);
const KENSHI_NORMALS   = makeCustomNormals(['focus', 'spike'],   ['dive', 'grasp']);
const KITANA_NORMALS   = makeCustomNormals(['spike', 'cross'],   ['grasp', 'focus']);
const MAI_NORMALS      = makeCustomNormals(['cross', 'sweep'],   ['block', 'grasp']);
const URIEN_NORMALS    = makeCustomNormals(['focus', 'sweep'],   ['cross', 'dive']);
const RACHEL_NORMALS   = makeCustomNormals(['cross', 'spike'],   ['grasp', 'dive']);
const HAGGAR_NORMALS   = makeCustomNormals(['focus', 'grasp'],   ['cross', 'dive']);
const GUY_NORMALS      = makeCustomNormals(['assault', 'cross'], ['block', 'focus']);
const MAKI_NORMALS     = makeCustomNormals(['cross', 'dive'],    ['block', 'focus']);
const POISON_NORMALS   = makeCustomNormals(['cross', 'spike'],   ['block', 'grasp']);
const HUGO_NORMALS     = makeCustomNormals(['focus', 'grasp'],   ['cross', 'block']);
const ABIGAIL_NORMALS  = makeCustomNormals(['focus', 'sweep'],   ['cross', 'dive']);
const BELGER_NORMALS   = makeCustomNormals(['cross', 'spike'],   ['dive', 'grasp']);
const ROLENTO_NORMALS    = makeCustomNormals(['cross', 'focus'],   ['block', 'grasp']);
const AXEL_NORMALS       = makeCustomNormals(['assault', 'sweep'], ['block', 'cross']);
const ADAM_NORMALS       = makeCustomNormals(['focus', 'sweep'],   ['assault', 'dive']);
const MAXTHUNDER_NORMALS = makeCustomNormals(['focus', 'grasp'],   ['cross', 'dive']);
const SKATE_NORMALS      = makeCustomNormals(['cross', 'dive'],    ['block', 'focus']);
const ROO_NORMALS        = makeCustomNormals(['assault', 'cross'], ['block', 'spike']);
const ASH_NORMALS        = makeCustomNormals(['assault', 'grasp'], ['block', 'focus']);
const MRX_NORMALS        = makeCustomNormals(['spike', 'sweep'],   ['assault', 'dive']);
const SHIVA_NORMALS      = makeCustomNormals(['focus', 'cross'],   ['dive', 'grasp']);
const NORA_NORMALS       = makeCustomNormals(['spike', 'cross'],   ['grasp', 'block']);
const JET_NORMALS        = makeCustomNormals(['cross', 'spike'],   ['block', 'grasp']);

function makeCustomGGNormals(threeKeys, oneKeys) {
  const threes = new Set(threeKeys);
  const ones = new Set(oneKeys);
  return GG_NORMALS.map(c => {
    if (threes.has(c.key)) return { ...c, copies: 3 };
    if (ones.has(c.key)) return { ...c, copies: 1 };
    return c;
  });
}

const SLAYER_NORMALS   = makeCustomGGNormals(['gg_focus', 'gg_sweep'], ['gg_cross', 'gg_dive']);

const IBUKI = [
  {
    key: 'ibuki_kunai', name: 'Kunai', type: 'special', owner: 'ibuki',
    range: [2, 4], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: You may spend up to 2 Kunai for +1 POW and +0~1 RNG each.',
    boostText: 'Gain 2 Kunai, then draw 1.',
    hooks: {
      beforeOptionalKunaiSpend: { max: 2, powPer: 1, rangeMaxPer: 1 },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.gainKunai(ctx.player, 2, 'Kunai Hoju');
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'ibuki_kazekiri', name: 'Kazekiri', type: 'special', owner: 'ibuki',
    range: [1, 1], pow: 4, spd: 6, arm: 0, grd: 0,
    text: 'Hit: Push 2.',
    criticalText: 'Critical: +1 POW, +1 SPD.',
    boostText: '[+] Now: Advance 2. +1 SPD.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    critical: { statMods: { pow: 1, spd: 1 } },
    boost: {
      force: 1, continuous: true, statMods: { spd: 1 },
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true); },
    },
  },
  {
    key: 'ibuki_tsumuji', name: 'Tsumuji', type: 'special', owner: 'ibuki',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Hit: You may spend 1 Kunai to gain Advantage.',
    boostText: '[+] Now: Retreat 2. +2 GRD.',
    hooks: {
      hitOptionalKunaiSpend: { max: 1, grantsAdvantage: true },
    },
    boost: {
      force: 1, continuous: true, statMods: { grd: 2 },
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'ibuki_neck_breaker', name: 'Neck Breaker', type: 'special', owner: 'ibuki',
    range: [1, 1], pow: 5, spd: 4, arm: 0, grd: 2,
    text: 'Before: Close 2.\nHit: Opponent discards 1 card at random.',
    criticalText: 'Critical: Ignore Guard.',
    boostText: '[+] +2 POW. Hit: Push 2.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); },
    },
    critical: { ignoreGuard: true },
    boost: {
      force: 1, continuous: true, statMods: { pow: 2 },
      onHit(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 2); },
    },
  },
  {
    key: 'ibuki_rokushaku_horokudama', name: 'Rokushaku Horokudama', type: 'special', owner: 'ibuki',
    range: [2, 3], pow: 4, spd: 3, arm: 0, grd: 3,
    text: 'After: If the opponent was not stunned during this Strike, gain 2 Kunai.',
    criticalText: 'Critical: +2 GRD.',
    boostText: '[+] +1 GRD. Cleanup: If the opponent is at Range 1~2, they lose 2 Life.',
    hooks: {
      after(ctx) {
        if (!ctx.opponentStunned && ctx.attacker.life > 0 && ctx.defender.life > 0) {
          ctx.engine.gainKunai(ctx.attacker, 2, 'Rokushaku Horokudama');
        }
      },
    },
    critical: { statMods: { grd: 2 } },
    boost: {
      force: 1, continuous: true, statMods: { grd: 1 },
      onEndOfStrikeMaxRange: 2,
      onEndOfStrike(engine, owner, opp) {
        if (owner.life > 0 && opp.life > 0 && engine.range(owner, opp) <= 2) {
          engine.loseLife(opp, 2, 'Horokudama');
        }
      },
    },
  },
  {
    key: 'ibuki_hashinsho', name: 'Hashinsho', type: 'ultra', owner: 'ibuki', gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 5, arm: 0, grd: 2,
    text: 'Before: Close 2. You may spend up to 2 Kunai for +1 POW each.\nHit: Push 2.',
    boostText: '[+] +1 POW, +1 SPD. Cleanup: Gain 2 Kunai.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      beforeOptionalKunaiSpend: { max: 2, powPer: 1 },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 1, spd: 1 },
      onEndOfStrike(engine, owner, opp) {
        if (owner.life > 0 && opp.life > 0) {
          engine.gainKunai(owner, 2, 'Shinobi Ambush');
        }
      },
    },
  },
  {
    key: 'ibuki_kasumi_suzaku', name: 'Kasumi Suzaku', type: 'ultra', owner: 'ibuki', gaugeCost: 3,
    range: [2, 4], pow: 5, spd: 5, arm: 0, grd: 2,
    text: 'Before: You may Retreat 1.\nHit: You may spend up to 4 Kunai; opponent loses 1 Life for each Kunai spent.',
    boostText: 'Refill your Kunai to 6, then draw 1.',
    hooks: {
      optionalRetreat: 1,
      hitOptionalKunaiSpend: { max: 4, lifeLossPer: 1 },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.refillKunai(ctx.player, 6, 'Full Stockpile');
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
];

// === E. HONDA (owner: 'ehonda') === Custom SF3: Armored Brawler / Corner-Carry Grappler
const EHONDA = [
  {
    key: 'ehonda_hundred_hand_slap', name: 'Hundred Hand Slap', type: 'special', owner: 'ehonda',
    range: [1, 2], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Before: Spend up to {2} for +1 POW each.\nHit: Push 1 (+1 for each Force spent). Gain Advantage.',
    criticalText: 'Critical: +1 POW and Ignore Armor.',
    boostText: '[+] +1 POW, +1 ARM, and "Hit: Push 1."',
    hooks: {
      beforeOptionalForceSpendForPow: { max: 2, powPerForce: 1, pushPerForce: 1 },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1 + (ctx.beforeForceSpent || 0));
        ctx.engine.grantAdvantage(ctx.attacker, 'Hundred Hand Slap');
      },
    },
    critical: { statMods: { pow: 1 }, ignoreArmor: true },
    boost: {
      force: 0, continuous: true, statMods: { pow: 1, arm: 1 },
      onHit(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 1); },
    },
  },
  {
    key: 'ehonda_sumo_headbutt', name: 'Sumo Headbutt', type: 'special', owner: 'ehonda',
    range: [1, 1], pow: 4, spd: 4, arm: 1, grd: 3,
    text: 'Before: Close 2.\nHit: Push 2.',
    criticalText: 'Critical: +1 SPD, +1 POW, and +1 ARM.',
    boostText: 'Close 2, then draw 1.\nIf you are at Range 1, you may Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    critical: { statMods: { spd: 1, pow: 1, arm: 1 } },
    boost: {
      force: 1, continuous: false, conditionalMayTriggerStrike: true,
      resolve(ctx) {
        ctx.engine.closeSelf(ctx.player, ctx.opponent, 2);
        ctx.engine.draw(ctx.player, 1);
        if (ctx.engine.range(ctx.player, ctx.opponent) === 1) {
          ctx.grantMayTriggerStrike = true;
        }
      },
    },
  },
  {
    key: 'ehonda_sumo_smash', name: 'Sumo Smash', type: 'special', owner: 'ehonda',
    range: [1, 2], pow: 4, spd: 3, arm: 1, grd: 3,
    text: 'Before: Advance 2 (you may move past the opponent). If you moved past them, +2 POW.\nHit: Push 2.',
    criticalText: 'Critical: +1 ARM and +2 GRD.',
    boostText: '[+] +1 ARM and +1 GRD. Opponents cannot Push or Pull you.',
    hooks: {
      before(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
      bonusIfSideSwapped: { pow: 2 },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    critical: { statMods: { arm: 1, grd: 2 } },
    boost: { force: 0, continuous: true, statMods: { arm: 1, grd: 1 }, movementImmune: true },
  },
  {
    key: 'ehonda_oicho_throw', name: 'Oicho Throw', type: 'special', owner: 'ehonda',
    range: [1, 1], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'Ignore Guard.\nHit: You may Pull 1, then Push 2.',
    criticalText: 'Critical: +1 SPD and +2 POW.',
    boostText: 'Gain 1 Life and draw 1.',
    hooks: {
      ignoreGuard: true,
      interactiveHit: 'grasp_move', moveMin: 0, moveMax: 1, moveForceDirection: 'advance', thenPush: 2,
      afterInteractiveMove(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    critical: { statMods: { spd: 1, pow: 2 } },
    boost: {
      force: 1, continuous: false,
      resolve(ctx) {
        ctx.engine.gainLife(ctx.player, 1);
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'ehonda_neko_damashi', name: 'Neko Damashi', type: 'special', owner: 'ehonda',
    range: [1, 2], pow: 4, spd: 3, arm: 1, grd: 3,
    text: 'Against attacks with a printed maximum Range of 4+, +1 ARM and +2 GRD.\nAfter: Close 1.',
    criticalText: 'Critical: Before: Close 1 and +2 POW.',
    boostText: 'Discard all Continuous Boosts in play. Advance up to 2, then draw 1.',
    hooks: {
      statModsVsOpponentAttack(info) {
        if (info && info.oppPrintedMaxRange != null && info.oppPrintedMaxRange >= 4) {
          return { arm: 1, grd: 2 };
        }
        return null;
      },
      after(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1);
      },
    },
    critical: {
      statMods: { pow: 2 },
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: {
      force: 1, continuous: false, discardsAllContinuousBoosts: true,
      choice: { kind: 'self_advance', min: 0, max: 2 },
      resolve(ctx) {
        ctx.engine.discardAllContinuousBoosts(ctx.player, ctx.opponent);
        const steps = ctx.advanceSteps != null ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 2;
        if (steps > 0) ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'ehonda_ultimate_killer_head_ram', name: 'Ultimate Killer Head Ram', type: 'ultra', owner: 'ehonda', gaugeCost: 3,
    range: [1, 1], pow: 7, spd: 4, arm: 1, grd: 3,
    text: 'Before: Close 3.\nHit: Push 3.',
    criticalText: 'Critical: +1 SPD, +1 ARM, and +1 GRD.',
    boostText: '[+] +1 POW, +1 ARM, and your attacks are Critical.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    critical: { statMods: { spd: 1, arm: 1, grd: 1 } },
    boost: { force: 2, continuous: true, statMods: { pow: 1, arm: 1 }, forcesFreeCritical: true },
  },
  {
    key: 'ehonda_the_final_bout', name: 'The Final Bout', type: 'ultra', owner: 'ehonda', gaugeCost: 3,
    range: [1, 1], pow: 8, spd: 3, arm: 3, grd: 4,
    text: 'Ignore Guard.\nBefore: Close 1.\nHit: Push 4.',
    criticalText: 'Critical: Ignore Armor.',
    boostText: 'Spend up to {1}. For each Force spent, add the top card of your discard pile to your Gauge and gain 1 Life.',
    hooks: {
      ignoreGuard: true,
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 4); },
    },
    critical: { ignoreArmor: true },
    boost: {
      force: 0, continuous: false,
      optionalForceSpend: { max: 1, min: 0, healPerForce: 1, discardToGaugePerForce: 1 },
      resolve(ctx) {
        const spent = Math.max(0, Math.min(1, ctx.bonusForceSpent || 0));
        // Only retrieve cards that were already in the discard pile BEFORE paying
        // this boost's optional Force cost (prevents recycling paid Force/Gauge cards
        // straight back into Gauge).
        let availablePreDiscard = Math.min(
          ctx.preOptionalForceDiscardLen != null ? ctx.preOptionalForceDiscardLen : ctx.player.discard.length,
          ctx.player.discard.length,
        );
        for (let i = 0; i < spent; i++) {
          if (availablePreDiscard > 0) {
            const [top] = ctx.player.discard.splice(availablePreDiscard - 1, 1);
            availablePreDiscard--;
            ctx.player.gauge.push(top);
            ctx.engine.logMsg(`${ctx.player.name} adds ${top.name} from discard to Gauge (The Final Bout).`, 'gauge', ctx.player.id);
          }
        }
        if (spent > 0) ctx.engine.gainLife(ctx.player, spent);
      },
    },
  },
];

// === RASHID (owner: 'rashid') === Custom SF3: High-Mobility Wind Rushdown / Cross-Up Mix-Up
const RASHID = [
  {
    key: 'rashid_spinning_mixer', name: 'Spinning Mixer', type: 'special', owner: 'rashid',
    range: [1, 2], pow: 3, spd: 6, arm: 0, grd: 0,
    text: 'Before: Advance 1.\nHit: Push 1, then Advance 1.',
    criticalText: '+1 POW.\nHit: Advantage.',
    boostText: 'Advance 2. Place Whirlwind in the space you started in. Take another action.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 1, true); },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 1, true);
      },
    },
    critical: {
      statMods: { pow: 1 },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Spinning Mixer'); },
    },
    boost: {
      force: 1, continuous: false, bonusAction: true,
      resolve(ctx) {
        const startPos = ctx.player.pos;
        ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true);
        ctx.engine.placeWhirlwind(ctx.player, startPos, 'Rolling Assault');
      },
    },
  },
  {
    key: 'rashid_eagle_spike', name: 'Eagle Spike', type: 'special', owner: 'rashid',
    range: [1, 1], pow: 5, spd: 3, arm: 0, grd: 2,
    text: 'Before: Close 3.\nHit: Push 2.',
    criticalText: '+2 SPD.\nBefore: Close 2.',
    boostText: '[+] +1 SPD.\nIf at the edge of the arena on Reveal, +2 POW and Before: Advance 2.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    critical: {
      statMods: { spd: 2 },
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: {
      force: 0, continuous: true, statMods: { spd: 1 }, wallJumpEdgeBonus: true,
    },
  },
  {
    key: 'rashid_whirlwind_shot', name: 'Whirlwind Shot', type: 'special', owner: 'rashid',
    range: [2, 4], pow: 3, spd: 4, arm: 0, grd: 2,
    text: 'Before: Place Whirlwind between you and opponent (or in your space if adjacent).\nHit: Pull 1.\nAfter: Move Whirlwind 1 toward opponent.',
    criticalText: '+2 Max RNG, +1 SPD.\nAfter: You may Advance 2.',
    boostText: "Look at opponent's hand. Place Whirlwind in your space or move it up to 2. Take another action.",
    hooks: {
      // Before placement (interactive at Range 3+) is handled in Engine.resolveStrikeSteps.
      hit(ctx) { ctx.engine.pushToward(ctx.defender, ctx.attacker, 1); },
      after(ctx) { ctx.engine.moveWhirlwindToward(ctx.attacker, ctx.defender, 1, 'Whirlwind Shot'); },
    },
    critical: {
      rangeMaxBonus: 2, statMods: { spd: 1 },
      // Critical After: "You may Advance 2" is handled in Engine.resolveStrikeSteps.
    },
    boost: {
      force: 1, continuous: false, bonusAction: true,
      choice: { kind: 'whirlwind_scouter' },
      resolve(ctx) {
        ctx.engine.recordHandReveal(ctx.opponent);
        if (ctx.whirlwindChoice === 'place') {
          ctx.engine.placeWhirlwind(ctx.player, ctx.player.pos, 'Scouter Scan');
        } else if (typeof ctx.whirlwindDelta === 'number' && ctx.whirlwindDelta !== 0) {
          ctx.engine.moveWhirlwindSigned(ctx.player, ctx.whirlwindDelta, 'Scouter Scan');
        } else {
          ctx.engine.placeWhirlwind(ctx.player, ctx.player.pos, 'Scouter Scan');
        }
      },
    },
  },
  {
    key: 'rashid_arabian_cyclone', name: 'Arabian Cyclone', type: 'special', owner: 'rashid',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 2,
    text: "Hit: Place Whirlwind in opponent's space.\nAfter: You may Advance 2 or Retreat 2.",
    criticalText: '+1 POW, +1 SPD.\nHit: Advantage.',
    boostText: '[+] +1 POW, +1 GRD.\nNow: Advance 1 or Retreat 1, then place Whirlwind in the space you started in.',
    hooks: {
      hit(ctx) { ctx.engine.placeWhirlwind(ctx.attacker, ctx.defender.pos, 'Arabian Cyclone'); },
      // After: "You may Advance 2 or Retreat 2" is handled in Engine.resolveStrikeSteps.
    },
    critical: {
      statMods: { pow: 1, spd: 1 },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Arabian Cyclone'); },
    },
    boost: {
      force: 0, continuous: true, statMods: { pow: 1, grd: 1 },
      choice: { kind: 'direction', amount: 1 },
      resolve(ctx) {
        const startPos = ctx.player.pos;
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true);
        ctx.engine.placeWhirlwind(ctx.player, startPos, 'Wing Stroke');
      },
    },
  },
  {
    key: 'rashid_arabian_skyhigh', name: 'Arabian Skyhigh', type: 'special', owner: 'rashid',
    range: [1, 2], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Before: Advance 1 or 2. If you passed through opponent, +2 POW and +2 GRD.\nHit: Push 1.',
    criticalText: '+1 SPD.\nAfter: You may Retreat 2.',
    boostText: 'Advance 2 or 3. If you passed through opponent, draw 1 and take another action.',
    hooks: {
      beforeInteractiveMove: { kind: 'advance', min: 1, max: 2 },
      bonusIfSideSwapped: { pow: 2, grd: 2 },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    critical: {
      statMods: { spd: 1 },
      // Critical After: "You may Retreat 2" is handled in Engine.resolveStrikeSteps.
    },
    boost: {
      force: 1, continuous: false,
      choice: { kind: 'self_advance', min: 2, max: 3 },
      resolve(ctx) {
        const beforeSide = ctx.player.pos < ctx.opponent.pos;
        const steps = ctx.advanceSteps != null ? Math.max(2, Math.min(3, ctx.advanceSteps | 0)) : 2;
        ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
        if ((ctx.player.pos < ctx.opponent.pos) !== beforeSide) {
          ctx.engine.draw(ctx.player, 1);
          ctx.grantBonusAction = true;
        }
      },
    },
  },
  {
    key: 'rashid_ysaar', name: 'Ysaar', type: 'ultra', owner: 'rashid', gaugeCost: 2,
    range: [1, 4], pow: 4, spd: 3, arm: 0, grd: 4,
    text: "Before: Place Whirlwind in your space, then move it 2 toward opponent; if it enters opponent's space, Push 1.\nHit: Push 1 and Advantage.\nAfter: Move Whirlwind up to 2 toward opponent, then you may Advance up to 2.",
    boostText: '[+] After: If you passed through opponent this Strike, draw 1.\nCleanup: If not stunned, sustain.',
    hooks: {
      before(ctx) {
        ctx.engine.placeWhirlwind(ctx.attacker, ctx.attacker.pos, 'Ysaar');
        const mv = ctx.engine.moveWhirlwindToward(ctx.attacker, ctx.defender, 2, 'Ysaar');
        if (mv.enteredOpponentSpace) {
          ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        }
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        ctx.engine.grantAdvantage(ctx.attacker, 'Ysaar');
      },
      // After: "Move Whirlwind up to 2 toward opponent, then you may Advance up to 2" is handled in Engine.resolveStrikeSteps.
    },
    boost: {
      force: 1, continuous: true, drawOnPassThrough: 1, sustainIfNotStunned: true,
    },
  },
  {
    key: 'rashid_altair', name: 'Altair', type: 'ultra', owner: 'rashid', gaugeCost: 3,
    range: [1, 2], pow: 6, spd: 5, arm: 0, grd: 2,
    text: "Before: Advance 1. If Whirlwind is in your or opponent's space, you may remove it for +2 POW and Ignore Guard (at <=8 Life, gain this without removing Whirlwind).\nHit: Push 2.",
    boostText: '[+] +2 ARM, +3 GRD.',
    hooks: {
      // Before: Advance 1 + Whirlwind/<=8 Life bonus is handled in Engine.resolveStrikeSteps.
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: true, statMods: { arm: 2, grd: 3 },
    },
  },
];

// === F.A.N.G (owner: 'fang') === Street Fighter V custom Zoner / Trap / Damage-Over-Time kit
// 7 Specials x 2 (14) + 2 Ultras x 2 (4) + 16 standard Normals = 34-card deck.
const FANG = [
  {
    key: 'fang_nishikyu', name: 'Nishikyu', type: 'special', owner: 'fang',
    range: [2, 5], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Inflict Poisoned.\nAfter: Place 1 Poison Cloud on the opponent\'s space.',
    criticalText: 'Critical: +1 POW, +0~1 RNG.',
    boostText: 'Place up to 2 Poison Clouds on empty spaces at Range 2~4.',
    hooks: {
      hit(ctx) {
        ctx.engine.inflictPoison(ctx.attacker, ctx.defender, 'Nishikyu');
      },
      after(ctx) {
        if (ctx.attacker.life > 0 && ctx.defender.life > 0 && !ctx.engine.gameOver) {
          ctx.engine.placePoisonCloud(ctx.attacker, ctx.defender.pos, 'Nishikyu');
        }
      },
    },
    critical: { statMods: { pow: 1 }, rangeMaxBonus: 1 },
    boost: {
      force: 1, continuous: false,
      choice: { kind: 'poison_clouds', minRange: 2, maxRange: 4, maxCount: 2 },
      resolve(ctx) {
        const valid = ctx.engine.getEmptyPoisonCloudSpaces(ctx.player, ctx.opponent, 2, 4);
        let chosen = Array.isArray(ctx.poisonCloudSpaces)
          ? ctx.poisonCloudSpaces.filter((sp, idx, arr) => Number.isInteger(sp) && valid.includes(sp) && arr.indexOf(sp) === idx).slice(0, 2)
          : null;
        if (!chosen) {
          chosen = ctx.engine.chooseDefaultPoisonCloudSpaces(ctx.player, ctx.opponent, valid, 2);
        }
        for (const sp of chosen) {
          ctx.engine.placePoisonCloud(ctx.player, sp, 'Nishikyu boost');
        }
      },
    },
  },
  {
    key: 'fang_ryobenda', name: 'Ryobenda', type: 'special', owner: 'fang',
    range: [1, 3], pow: 2, spd: 5, arm: 0, grd: 2,
    text: 'Before: Place 1 Poison Cloud on an empty space between you and the opponent (if none, place it on the opponent\'s space).\nHit: Push 2.',
    criticalText: 'Critical: +2 GRD.',
    boostText: '[+] +2 GRD. After: If you were not Hit and the opponent is at Range 1~3, inflict Poisoned.',
    hooks: {
      // Before: Poison Cloud placement between attacker and defender is handled in Engine.resolveStrikeSteps.
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    critical: { statMods: { grd: 2 } },
    boost: {
      force: 0, continuous: true,
      statMods: { grd: 2 },
      afterPoisonIfNotHit: true,
    },
  },
  {
    key: 'fang_sotoja', name: 'Sotoja', type: 'special', owner: 'fang',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 2.\nHit: If the opponent is Poisoned, +2 POW; otherwise, inflict Poisoned.',
    criticalText: 'Critical: +1 SPD and Ignore Guard.',
    boostText: '[+] Before: Close 2. While the opponent is Poisoned, +1 POW.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        if (ctx.defender.poisoned) {
          ctx.powBonus += 2;
          ctx.engine.logMsg(`${ctx.attacker.name}'s Sotoja surges for +2POW against Poisoned ${ctx.defender.name}!`, 'hit', ctx.attacker.id);
        } else {
          ctx.engine.inflictPoison(ctx.attacker, ctx.defender, 'Sotoja');
        }
      },
    },
    critical: { statMods: { spd: 1 }, ignoreGuard: true },
    boost: {
      force: 0, continuous: true,
      grantsBeforeClose: 2,
      statModsIfOppPoisoned: { pow: 1 },
    },
  },
  {
    key: 'fang_senpukuga', name: 'Senpukuga', type: 'special', owner: 'fang',
    range: [1, 2], pow: 3, spd: 3, arm: 2, grd: 0,
    text: 'Before: If the opponent\'s attack has Speed 5 or higher, +2 ARM and +1 POW.\nHit: Push 1 and inflict Poisoned.',
    criticalText: 'Critical: +2 POW.',
    boostText: '[+] +2 ARM. After: Retreat 2.',
    hooks: {
      statModsVsOpponentAttack(info) {
        return (info && info.oppSpd != null && info.oppSpd >= 5) ? { arm: 2, pow: 1 } : null;
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        ctx.engine.inflictPoison(ctx.attacker, ctx.defender, 'Senpukuga');
      },
    },
    critical: { statMods: { pow: 2 } },
    boost: {
      force: 1, continuous: true,
      statMods: { arm: 2 },
      afterRetreat: 2,
    },
  },
  {
    key: 'fang_sodokuja', name: 'Sodokuja', type: 'special', owner: 'fang',
    range: [1, 2], pow: 4, spd: 2, arm: 0, grd: 4,
    text: 'Hit: Inflict Poisoned and Push 2.',
    boostText: '[+] +2 POW. Hit: If the opponent is Poisoned, you may remove Poisoned to cause the opponent to lose 2 life.',
    hooks: {
      hit(ctx) {
        ctx.engine.inflictPoison(ctx.attacker, ctx.defender, 'Sodokuja');
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    boost: {
      force: 1, continuous: true,
      statMods: { pow: 2 },
      hitOptionalDetonatePoison: 2,
    },
  },
  {
    key: 'fang_shishiruirui', name: 'Shishiruirui', type: 'ultra', owner: 'fang', gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 3.\nHit: If the opponent is Poisoned, +2 POW and Push 2; otherwise, inflict Poisoned.',
    boostText: 'Advance 2 or Retreat 2, place 1 Poison Cloud on the space you left, then Strike.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3);
      },
      hit(ctx) {
        if (ctx.defender.poisoned) {
          ctx.powBonus += 2;
          ctx.engine.logMsg(`${ctx.attacker.name}'s Shishiruirui surges for +2POW against Poisoned ${ctx.defender.name}!`, 'hit', ctx.attacker.id);
          ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        } else {
          ctx.engine.inflictPoison(ctx.attacker, ctx.defender, 'Shishiruirui');
        }
      },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      choice: { kind: 'direction', amount: 2 },
      resolve(ctx) {
        const startPos = ctx.player.pos;
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true);
        ctx.engine.placePoisonCloud(ctx.player, startPos, 'Shishiruirui boost');
      },
    },
  },
  {
    key: 'fang_dokunomu', name: 'Dokunomu', type: 'ultra', owner: 'fang', gaugeCost: 3,
    range: [1, 2], pow: 5, spd: 5, arm: 0, grd: 2,
    text: 'Before: Inflict Poisoned.\nHit: Place 1 Poison Cloud on each empty space adjacent to the opponent.\nAfter: Retreat 2.',
    boostText: '[+] +1 SPD, +1 POW. After: Place 1 Poison Cloud on your current space, then Retreat 2.',
    hooks: {
      before(ctx) {
        const wasPoisoned = !!ctx.defender.poisoned;
        ctx.engine.inflictPoison(ctx.attacker, ctx.defender, 'Dokunomu');
        if (!wasPoisoned && ctx.defender.poisoned && !(ctx.defender.strikeState && ctx.defender.strikeState.poisonedAtReveal)) {
          const attChar = CHARACTERS[ctx.attacker.characterKey];
          if (attChar && attChar.usesPoison && ctx.attacker.exceeded) ctx.powBonus += 1;
          for (const b of ctx.attacker.boostsInPlay) {
            if (b.card && b.card.boost && b.card.boost.statModsIfOppPoisoned && b.card.boost.statModsIfOppPoisoned.pow) {
              ctx.powBonus += b.card.boost.statModsIfOppPoisoned.pow;
            }
          }
        }
      },
      hit(ctx) {
        const adj = [ctx.defender.pos - 1, ctx.defender.pos + 1].filter(sp =>
          sp >= 0 && sp < BOARD_SIZE &&
          sp !== ctx.attacker.pos && sp !== ctx.defender.pos &&
          !(ctx.attacker.poisonClouds || []).includes(sp) &&
          !(ctx.defender.poisonClouds || []).includes(sp)
        );
        for (const sp of adj) {
          ctx.engine.placePoisonCloud(ctx.attacker, sp, 'Dokunomu');
        }
      },
      after(ctx) {
        if (ctx.attacker.life > 0 && !ctx.engine.gameOver) {
          ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2);
        }
      },
    },
    boost: {
      force: 0, continuous: true,
      statMods: { spd: 1, pow: 1 },
      afterPlacePoisonCloudOnSelf: true,
      afterRetreat: 2,
    },
  },
];

// === KIMBERLY (owner: 'kimberly', Street Fighter 6 Custom Fighter) ===
// Bushinryu ninja rushdown specialist. Standard Normals trade -1 POW for +1 SPD;
// Exceed (4) Advances up to 2, removes the -1 POW penalty, and grants +1 POW on
// every attack she initiates. All 5 Specials carry Criticals and tactical Bushinryu
// boosts; both Ultras reward setup (Genius at Play discard / cross-up).
const KIMBERLY = [
  {
    key: 'kimberly_vagabond_edge', name: 'Vagabond Edge', type: 'special', owner: 'kimberly',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before: Close 1.\nHit: If you are at Range 1, gain Advantage.',
    criticalText: 'Critical: +2 POW and Ignore Armor.',
    boostText: '[+] Your Normal Attacks have +1 POW and Ignore Guard.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1);
      },
      hit(ctx) {
        if (ctx.engine.range(ctx.attacker, ctx.defender) === 1) {
          ctx.engine.grantAdvantage(ctx.attacker, 'Vagabond Edge');
        }
      },
    },
    critical: { statMods: { pow: 2 }, ignoreArmor: true },
    boost: {
      force: 0, continuous: true,
      normalsStatMods: { pow: 1 },
      normalsIgnoreGuard: true,
    },
  },
  {
    key: 'kimberly_sprint', name: 'Sprint', type: 'special', owner: 'kimberly',
    range: [1, 1], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 3.\nAfter: Retreat 2.',
    criticalText: 'Critical: +1 SPD and Ignore Guard.',
    boostText: 'Move 1, then draw a card.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3);
      },
      after(ctx) {
        if (ctx.attacker.life > 0 && !ctx.engine.gameOver) {
          ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2);
        }
      },
    },
    critical: { statMods: { spd: 1 }, ignoreGuard: true },
    boost: {
      force: 0, continuous: false,
      choice: { kind: 'direction', amount: 1 },
      resolve(ctx) {
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true);
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'kimberly_bushin_senpukyaku', name: 'Bushin Senpukyaku', type: 'special', owner: 'kimberly',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 2,
    text: 'Before: Close 1.\nHit: Push 2. If the opponent is at the edge of the arena, +2 POW.',
    criticalText: 'Critical: +1 SPD and +2 GRD.',
    boostText: '[+] +1 SPD\nBefore: Advance 2.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        if (ctx.engine.isAtEdge(ctx.defender)) {
          ctx.powBonus += 2;
          ctx.engine.logMsg(`${ctx.attacker.name}'s Bushin Senpukyaku corners ${ctx.defender.name} (+2 POW)!`, 'hit', ctx.attacker.id);
        }
      },
    },
    critical: { statMods: { spd: 1, grd: 2 } },
    boost: {
      force: 1, continuous: true,
      statMods: { spd: 1 },
      grantsBeforeAdvance: 2,
    },
  },
  {
    key: 'kimberly_hidden_variable', name: 'Hidden Variable', type: 'special', owner: 'kimberly',
    range: [1, 1], pow: 3, spd: 3, arm: 0, grd: 0,
    text: 'Attacks at Range 3+ do not hit you.\nBefore: Move to an open space adjacent to the opponent.\nHit: Gain Advantage.',
    criticalText: 'Critical: +2 SPD.',
    boostText: '[+] +2 GRD\nAfter: Move 2.',
    hooks: {
      rangeImmuneRanges: [3, 4, 5, 6, 7, 8],
      beforeInteractiveMove: { kind: 'move_adjacent' },
      hit(ctx) {
        ctx.engine.grantAdvantage(ctx.attacker, 'Hidden Variable');
      },
    },
    critical: { statMods: { spd: 2 } },
    boost: {
      force: 0, continuous: true,
      statMods: { grd: 2 },
      afterMove: 2,
    },
  },
  {
    key: 'kimberly_shuriken_bomb', name: 'Shuriken Bomb', type: 'special', owner: 'kimberly',
    range: [2, 4], pow: 2, spd: 5, arm: 0, grd: 0,
    text: 'Hit: Gain Advantage.\nAfter: If this attack did not hit, Retreat 1.',
    criticalText: 'Critical: +1~1 RNG and +2 POW.',
    boostText: '[+] Your Normal Attacks have "Hit: +2 POW and gain Advantage."\nCleanup: If you did not use a Normal Attack, you may sustain this card.',
    hooks: {
      hit(ctx) {
        ctx.engine.grantAdvantage(ctx.attacker, 'Shuriken Bomb');
      },
      after(ctx) {
        if (!ctx.hitLanded && ctx.attacker.life > 0 && !ctx.engine.gameOver) {
          ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
        }
      },
    },
    critical: { statMods: { pow: 2 }, rangeMinBonus: 1, rangeMaxBonus: 1 },
    boost: {
      force: 0, continuous: true,
      sustainIfNoNormalUsed: true,
      onHit(ctx) {
        if (ctx.attackerCard && ctx.attackerCard.type === 'normal') {
          ctx.powBonus += 2;
          ctx.engine.grantAdvantage(ctx.attacker, 'Genius at Play');
          ctx.engine.logMsg(`${ctx.attacker.name}'s Genius at Play empowers ${ctx.attackerCard.name} (+2 POW & Advantage)!`, 'buff', ctx.attacker.id);
        }
      },
    },
  },
  {
    key: 'kimberly_bushin_beats', name: 'Bushin Beats', type: 'ultra', owner: 'kimberly', gaugeCost: 2,
    range: [1, 1], pow: 5, spd: 6, arm: 0, grd: 0,
    text: 'Before: Close 2.\nHit: Push 1. You may discard a Shuriken Bomb boost (Genius at Play) from play. If you do, +3 POW and Ignore Armor.',
    boostText: 'Close up to 2, then add this card to your Gauge.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      },
      optionalDiscardBoost: {
        cardKey: 'kimberly_shuriken_bomb',
        label: 'Genius at Play',
        pow: 3,
        ignoreArmor: true,
      },
    },
    boost: {
      force: 0, continuous: false, toGaugeInstead: true,
      choice: { kind: 'self_close', min: 0, max: 2 },
      resolve(ctx) {
        const steps = ctx.advanceSteps != null ? ctx.advanceSteps : 2;
        if (steps > 0) ctx.engine.closeSelf(ctx.player, ctx.opponent, steps);
      },
    },
  },
  {
    key: 'kimberly_bushin_scramble', name: 'Bushin Scramble', type: 'ultra', owner: 'kimberly', gaugeCost: 3,
    range: [1, 2], pow: 6, spd: 5, arm: 0, grd: 3,
    text: 'Before: Advance 2 or 3.\nHit: Push or Pull 2. If you moved past the opponent during this Strike, +2 POW.',
    boostText: 'Advance up to 3, then Strike.',
    hooks: {
      beforeInteractiveMove: { kind: 'self_advance', min: 2, max: 3 },
      interactiveHit: 'grasp_move', moveMin: 2, moveMax: 2,
      bonusIfSideSwapped: { pow: 2 },
    },
    boost: {
      force: 1, continuous: false, triggersStrike: true,
      choice: { kind: 'self_advance', min: 0, max: 3 },
      resolve(ctx) {
        const steps = ctx.advanceSteps != null ? ctx.advanceSteps : 3;
        if (steps > 0) ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
      },
    },
  },
];

// === SCORPION (owner: 'scorpion', Mortal Kombat Custom Season) ===
// Shirai Ryu spectre: Pull-combo control, teleport cross-ups, armor-piercing Hellfire,
// and the Mortal Kombat season FINISH HIM! Fatality ("Toasty!").
const SCORPION = [
  {
    key: 'scorpion_spear', name: 'Spear', type: 'special', owner: 'scorpion',
    range: [2, 4], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Pull 3.',
    boostText: '[+] +0~1 RNG. Hit: Pull 2.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushToward(ctx.defender, ctx.attacker, 3);
      },
    },
    boost: {
      force: 0, continuous: true, rangeMaxBonus: 1,
      onHit(ctx) {
        ctx.engine.pushToward(ctx.defender, ctx.attacker, 2);
      },
    },
  },
  {
    key: 'scorpion_hellport', name: 'Hellport', type: 'special', owner: 'scorpion',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before: Advance 3. If you moved past the opponent, +1 POW.',
    boostText: 'Move to the space directly behind the opponent, then Strike.',
    hooks: {
      before(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
      bonusIfSideSwapped: { pow: 1 },
    },
    boost: {
      force: 1, continuous: false,
      resolve(ctx) {
        const dir = ctx.opponent.pos > ctx.player.pos ? 1 : -1;
        const behind = ctx.opponent.pos + dir;
        if (behind >= 0 && behind < BOARD_SIZE) {
          if (ctx.engine.cappedSelfMove(ctx.player, 1) > 0) {
            ctx.engine.placeSelf(ctx.player, ctx.opponent, behind, 'Hellport');
            ctx.grantTriggersStrike = true;
          }
        } else {
          ctx.engine.logMsg(`${ctx.player.name}'s Hellport finds no space behind ${ctx.opponent.name} (arena edge).`, 'move', ctx.player.id);
        }
      },
    },
  },
  {
    key: 'scorpion_hellfire', name: 'Hellfire', type: 'special', owner: 'scorpion',
    range: [3, 5], pow: 4, spd: 3, arm: 0, grd: 0,
    text: 'Before: Ignore Armor.',
    boostText: '[+] +2 POW. Ignore Armor.',
    hooks: {
      ignoreArmor: true,
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 2 }, ignoreArmor: true,
    },
  },
  {
    key: 'scorpion_leg_takedown', name: 'Leg Takedown', type: 'special', owner: 'scorpion',
    range: [1, 2], pow: 3, spd: 6, arm: 0, grd: 0,
    text: 'Hit: Push 1. Gain Advantage.',
    boostText: '[+] +1 SPD, +2 GRD.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        ctx.engine.grantAdvantage(ctx.attacker, 'Leg Takedown');
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { spd: 1, grd: 2 },
    },
  },
  {
    key: 'scorpion_demon_breath', name: 'Demon Breath', type: 'special', owner: 'scorpion',
    range: [1, 3], pow: 5, spd: 3, arm: 0, grd: 4,
    text: 'Before: Retreat 1.',
    boostText: 'Add the top card of your deck to your Gauge.',
    hooks: {
      before(ctx) {
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
      },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.addTopDeckToGauge(ctx.player, 'Demon Breath');
      },
    },
  },
  {
    key: 'scorpion_netherrealm_chains', name: 'Netherrealm Chains', type: 'ultra', owner: 'scorpion', gaugeCost: 2,
    range: [2, 5], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'Hit: Pull 3. Gain Advantage.',
    boostText: '[+] +2 POW, +1 SPD.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushToward(ctx.defender, ctx.attacker, 3);
        ctx.engine.grantAdvantage(ctx.attacker, 'Netherrealm Chains');
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { pow: 2, spd: 1 },
    },
  },
  {
    key: 'scorpion_inferno_slam', name: 'Inferno Slam', type: 'ultra', owner: 'scorpion', gaugeCost: 3,
    range: [1, 2], pow: 7, spd: 4, arm: 1, grd: 4,
    text: 'Before: Advance 2.\nHit: Push 2.',
    boostText: '[+] +3 POW, +2 ARM.',
    hooks: {
      before(ctx) {
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 3, arm: 2 },
    },
  },
  {
    key: 'scorpion_toasty', name: 'Toasty!', type: 'fatality', owner: 'scorpion',
    copies: 1, isFatality: true, fatalityThreshold: 7, gaugeCost: 2,
    range: [2, 4], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'FINISH HIM! (Unlock when Exceeded and opponent is at 7 or less Life. Initiate only.)\nHit: If this deals damage, you win the game.\nCleanup: Remove this card from the game.',
    boostText: 'Fatality: Cannot be played as a Boost, spent for Force, or discarded.',
    hooks: {
      winIfDealsDamage: true,
    },
  },
];

// === SUB-ZERO (KUAI LIANG) (owner: 'subzero') ===
// Lin Kuei Grandmaster: Continuous Boost chill (-1 SPD to opp, +1 ARM & Move 1 on Continuous Boost in Exceed),
// Ice Ball freeze-into-kombo cleanup boost, Ice Klone decoy trap, Ground Freeze lockdown, Kori Blade,
// and the Mortal Kombat season FINISH HIM! Fatality ("Spine Rip").
const SUBZERO = [
  {
    key: 'subzero_ice_ball', name: 'Ice Ball', type: 'special', owner: 'subzero',
    range: [2, 4], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Gain Advantage. If this would go to Gauge during Cleanup, you may put it into play as its Boost instead.',
    boostText: '[+] +2 POW, +1 GRD.',
    hooks: {
      hit(ctx) {
        ctx.engine.grantAdvantage(ctx.attacker, 'Ice Ball');
      },
      mayPutIntoPlayAsBoostOnCleanup: true,
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 2, grd: 1 },
    },
  },
  {
    key: 'subzero_ice_slide', name: 'Ice Slide', type: 'special', owner: 'subzero',
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 3. If you moved 2 or more spaces, +1 POW.\nHit: Push 1.',
    boostText: '[+] Before: Close 2.',
    hooks: {
      before(ctx) {
        const startPos = ctx.attacker.pos;
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3);
        const moved = Math.abs(ctx.attacker.pos - startPos);
        if (moved >= 2) {
          ctx.powBonus = (ctx.powBonus || 0) + 1;
          ctx.engine.logMsg(`${ctx.attacker.name}'s Ice Slide moved ${moved} spaces (+1 POW)!`, 'buff', ctx.attacker.id);
        }
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      },
    },
    boost: {
      force: 0, continuous: true, grantsBeforeClose: 2,
    },
  },
  {
    key: 'subzero_ice_klone', name: 'Ice Klone', type: 'special', owner: 'subzero',
    range: [2, 3], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: Retreat 1 or 2.',
    boostText: '[+] Before: Retreat 1. If the opponent\'s attack misses, Gain Advantage.',
    hooks: {
      beforeInteractiveMove: { kind: 'retreat', min: 1, max: 2 },
    },
    boost: {
      force: 1, continuous: true, grantsBeforeRetreat: 1, advantageIfOpponentMisses: true,
    },
  },
  {
    key: 'subzero_ground_freeze', name: 'Ground Freeze', type: 'special', owner: 'subzero',
    range: [2, 3], pow: 4, spd: 3, arm: 0, grd: 4,
    text: 'During this Strike, the opponent cannot Advance or Retreat.\nHit: Push 1 or Pull 1.',
    boostText: '[+] The opponent cannot Advance or Retreat.',
    hooks: {
      opponentCannotMoveDuringStrike: true,
      interactiveHit: 'grasp_move', moveMin: 1, moveMax: 1,
    },
    boost: {
      force: 1, continuous: true, opponentCannotMove: true,
    },
  },
  {
    key: 'subzero_kori_blade', name: 'Kori Blade', type: 'special', owner: 'subzero',
    range: [1, 2], pow: 6, spd: 3, arm: 0, grd: 5,
    text: 'This attack ignores Armor.',
    boostText: '[+] +1 POW. Your attacks ignore Armor.',
    hooks: {
      ignoreArmor: true,
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 1 }, ignoreArmor: true,
    },
  },
  {
    key: 'subzero_deep_freeze', name: 'Deep Freeze', type: 'ultra', owner: 'subzero', gaugeCost: 2,
    range: [1, 1], pow: 6, spd: 4, arm: 2, grd: 4,
    text: 'Before: Close 2.\nHit: Push 1.',
    boostText: '[+] +2 ARM, +2 GRD.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { arm: 2, grd: 2 },
    },
  },
  {
    key: 'subzero_ice_shower', name: 'Ice Shower', type: 'ultra', owner: 'subzero', gaugeCost: 2,
    range: [2, 4], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'Hit: Gain Advantage.',
    boostText: 'Move up to 2, then Strike.',
    hooks: {
      hit(ctx) {
        ctx.engine.grantAdvantage(ctx.attacker, 'Ice Shower');
      },
    },
    boost: {
      force: 0, continuous: false,
      choice: { kind: 'self_move_up_to', max: 2 },
      triggersStrike: true,
      resolve(ctx) {
        const steps = (ctx.advanceSteps != null) ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 2;
        const dir = ctx.moveDirection || 'advance';
        if (steps > 0) {
          if (dir === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
          else ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
        }
      },
    },
  },
  {
    key: 'subzero_spine_rip', name: 'Spine Rip', type: 'fatality', owner: 'subzero',
    copies: 1, isFatality: true, fatalityThreshold: 6, gaugeCost: 2,
    range: [1, 2], pow: 6, spd: 3, arm: 1, grd: 4,
    text: 'FINISH HIM! (Unlock when Exceeded and opponent is at 6 or less Life. Initiate only.)\nHit: You win the game.\nCleanup: Remove this card from the game.',
    boostText: 'Fatality: Cannot be played as a Boost, spent for Force, or discarded.',
    hooks: {
      winOnHit: true,
    },
  },
];

// === RAIDEN (owner: 'raiden') ===
// Earthrealm's Thunder God: 1 Force Normal-side Action to teleport adjacent (and draw 1 on cross-up),
// Exceed passive allowing {1} Push 2 on Hit plus 2 Life loss once per Strike on short Push,
// high-velocity corner-pushing Specials/Ultras, and the Mortal Kombat season FINISH HIM! Fatality ("Electric Decapitation").
const RAIDEN = [
  {
    key: 'raiden_electric_fly', name: 'Electric Fly', type: 'special', owner: 'raiden',
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 3.\nHit: Push 2.',
    boostText: '[+] Before: Close 2. Hit: Push 2.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    boost: {
      force: 0, continuous: true, grantsBeforeClose: 2,
      onHit(ctx) {
        ctx.engine.pushAway(ctx.opponent, ctx.player, 2);
      },
    },
  },
  {
    key: 'raiden_lightning_bolt', name: 'Lightning Bolt', type: 'special', owner: 'raiden',
    range: [2, 6], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Before: If the opponent is at the edge of the arena, +2 POW.\nHit: Push 1.',
    boostText: '[+] +1 RNG, +1 SPD.',
    hooks: {
      before(ctx) {
        if (ctx.engine.isAtEdge(ctx.defender)) {
          ctx.powBonus = (ctx.powBonus || 0) + 2;
          ctx.engine.logMsg(`${ctx.attacker.name}'s Lightning Bolt traps ${ctx.defender.name} at the edge (+2 POW)!`, 'buff', ctx.attacker.id);
        }
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      },
    },
    boost: {
      force: 0, continuous: true, rangeMaxBonus: 1, statMods: { spd: 1 },
    },
  },
  {
    key: 'raiden_shocker', name: 'Shocker', type: 'special', owner: 'raiden',
    range: [1, 1], pow: 3, spd: 6, arm: 0, grd: 0,
    text: 'Before: Ignore Armor.\nHit: Add the top card of your deck to your Gauge.',
    boostText: '[+] +1 POW. Ignore Guard.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) {
        ctx.engine.addTopDeckToGauge(ctx.attacker, 'Shocker');
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 1 }, ignoreGuard: true,
    },
  },
  {
    key: 'raiden_storm_cell', name: 'Storm Cell', type: 'special', owner: 'raiden',
    range: [1, 2], pow: 5, spd: 3, arm: 1, grd: 5,
    text: 'Hit: Push 2.',
    boostText: '[+] +2 ARM, +1 GRD.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { arm: 2, grd: 1 },
    },
  },
  {
    key: 'raiden_sparkport', name: 'Sparkport', type: 'special', owner: 'raiden',
    range: [1, 3], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before: Advance 2 or Retreat 2.\nHit: Gain Advantage.',
    boostText: 'Place yourself on an empty space adjacent to the opponent.',
    hooks: {
      beforeInteractiveMove: { kind: 'advance_or_retreat', amount: 2 },
      hit(ctx) {
        ctx.engine.grantAdvantage(ctx.attacker, 'Sparkport');
      },
    },
    boost: {
      force: 0, continuous: false,
      choice: { kind: 'teleport_adjacent' },
      resolve(ctx) {
        const legal = ctx.engine.getAdjacentEmptySpaces(ctx.player, ctx.opponent);
        const dest = ctx.teleportSpace;
        const target = (Number.isInteger(dest) && legal.includes(dest))
          ? dest
          : ctx.engine.chooseDefaultAdjacentTeleportSpace(ctx.player, ctx.opponent, legal);
        if (target != null && target !== ctx.player.pos) {
          ctx.engine.placeSelf(ctx.player, ctx.opponent, target, 'Sparkport');
        }
      },
    },
  },
  {
    key: 'raiden_shock_therapy', name: 'Shock Therapy', type: 'ultra', owner: 'raiden', gaugeCost: 2,
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before: Place yourself on an empty space adjacent to the opponent.\nHit: Push 2. Gain Advantage.',
    boostText: '[+] +1 POW, +1 SPD.',
    hooks: {
      beforeInteractiveMove: { kind: 'move_adjacent', isPlace: true },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Shock Therapy');
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { pow: 1, spd: 1 },
    },
  },
  {
    key: 'raiden_wrath_of_the_elder_gods', name: 'Wrath of the Elder Gods', type: 'ultra', owner: 'raiden', gaugeCost: 3,
    range: [1, 4], pow: 7, spd: 3, arm: 2, grd: 5,
    text: 'Before: Ignore Armor.\nHit: Push 3.',
    boostText: '[+] +3 POW. Hit: Push 3.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 3);
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 3 },
      onHit(ctx) {
        ctx.engine.pushAway(ctx.opponent, ctx.player, 3);
      },
    },
  },
  {
    key: 'raiden_electric_decapitation', name: 'Electric Decapitation', type: 'fatality', owner: 'raiden',
    copies: 1, isFatality: true, fatalityThreshold: 7, gaugeCost: 2,
    range: [1, 1], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'FINISH HIM! (Unlock when Exceeded and opponent is at 7 or less Life. Initiate only.)\nBefore: Close 1.\nHit: If this deals damage, you win the game.\nCleanup: Remove this card from the game.',
    boostText: 'Fatality: Cannot be played as a Boost, spent for Force, or discarded.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1);
      },
      winIfDealsDamage: true,
    },
  },
];

// === GORO (owner: 'goro') ===
// Prince of the Shokan: four-armed heavyweight grappler with +1 ARM Normals,
// 1-Force Close 2 + Strike action (+1 POW in Exceed), armor-breaking throws,
// Stun-immune Shokan Slam, and the Mortal Kombat season FINISH HIM! Fatality ("Torso Rip").
const GORO = [
  {
    key: 'goro_shokan_grab', name: 'Shokan Grab', type: 'special', owner: 'goro',
    range: [1, 1], pow: 5, spd: 3, arm: 1, grd: 4,
    text: 'Before: Ignore Guard.\nHit: Push 2.',
    boostText: '[+] +1 POW, +1 ARM.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { pow: 1, arm: 1 },
    },
  },
  {
    key: 'goro_green_fireball', name: 'Green Fireball', type: 'special', owner: 'goro',
    range: [2, 6], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Before: If the opponent is at Range 4 or more, +1 POW.\nHit: Add the top card of your deck to your Gauge.',
    boostText: '[+] +1 RNG, +1 SPD.',
    hooks: {
      before(ctx) {
        if (ctx.engine.range(ctx.attacker, ctx.defender) >= 4) {
          ctx.powBonus = (ctx.powBonus || 0) + 1;
          ctx.engine.logMsg(`${ctx.attacker.name}'s Green Fireball burns from afar (+1 POW)!`, 'buff', ctx.attacker.id);
        }
      },
      hit(ctx) {
        ctx.engine.addTopDeckToGauge(ctx.attacker, 'Green Fireball');
      },
    },
    boost: {
      force: 0, continuous: true, rangeMaxBonus: 1, statMods: { spd: 1 },
    },
  },
  {
    key: 'goro_punch_walk', name: 'Punch Walk', type: 'special', owner: 'goro',
    range: [1, 2], pow: 4, spd: 3, arm: 0, grd: 0,
    text: 'Before: Advance 2. Ignore Armor.\nHit: Advance 1.',
    boostText: '[+] Before: Close 2. +1 POW.',
    hooks: {
      ignoreArmor: true,
      before(ctx) {
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
      },
      hit(ctx) {
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 1, true);
      },
    },
    boost: {
      force: 0, continuous: true, grantsBeforeClose: 2, statMods: { pow: 1 },
    },
  },
  {
    key: 'goro_telestomp', name: 'Leaping Stomp', type: 'special', owner: 'goro',
    range: [1, 2], pow: 4, spd: 2, arm: 1, grd: 2,
    text: 'Before: Place yourself on an empty space adjacent to the opponent.',
    boostText: 'Place yourself on an empty space adjacent to the opponent.',
    hooks: {
      beforeInteractiveMove: { kind: 'move_adjacent', isPlace: true },
    },
    boost: {
      force: 0, continuous: false,
      choice: { kind: 'teleport_adjacent' },
      resolve(ctx) {
        const legal = ctx.engine.getAdjacentEmptySpaces(ctx.player, ctx.opponent);
        const dest = ctx.teleportSpace;
        const target = (Number.isInteger(dest) && legal.includes(dest))
          ? dest
          : ctx.engine.chooseDefaultAdjacentTeleportSpace(ctx.player, ctx.opponent, legal);
        if (target != null && target !== ctx.player.pos) {
          ctx.engine.placeSelf(ctx.player, ctx.opponent, target, 'Leaping Stomp');
        }
      },
    },
  },
  {
    key: 'goro_chest_lunge', name: 'Chest Lunge', type: 'special', owner: 'goro',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before: Close 2.\nHit: Push 1. Gain Advantage.',
    boostText: 'Draw 2. Close 1.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        ctx.engine.grantAdvantage(ctx.attacker, 'Chest Lunge');
      },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.draw(ctx.player, 2);
        ctx.engine.closeSelf(ctx.player, ctx.opponent, 1);
      },
    },
  },
  {
    key: 'goro_dragon_fangs', name: 'Dragon Fangs', type: 'ultra', owner: 'goro', gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 3, arm: 1, grd: 4,
    text: 'Before: Close 2. Ignore Armor.\nHit: Push 2. Gain Advantage.',
    boostText: '[+] +2 POW.',
    hooks: {
      ignoreArmor: true,
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Dragon Fangs');
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { pow: 2 },
    },
  },
  {
    key: 'goro_shokan_slam', name: 'Shokan Slam', type: 'ultra', owner: 'goro', gaugeCost: 3,
    range: [1, 1], pow: 7, spd: 2, arm: 2, grd: 5,
    text: 'Before: Ignore Guard. You cannot be Stunned or moved during this Strike.\nHit: Push 3.',
    boostText: '[+] +3 POW. You cannot be Stunned.',
    hooks: {
      ignoreGuard: true,
      stunImmune: true,
      movementImmune: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 3);
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 3 }, stunImmune: true,
    },
  },
  {
    key: 'goro_torso_rip', name: 'Torso Rip', type: 'fatality', owner: 'goro',
    copies: 1, isFatality: true, fatalityThreshold: 7, gaugeCost: 2,
    range: [1, 1], pow: 6, spd: 3, arm: 1, grd: 4,
    text: 'FINISH HIM! (Unlock when Exceeded and opponent is at 7 or less Life. Initiate only.)\nBefore: Close 1. Ignore Guard.\nHit: If this deals damage, you win the game.\nCleanup: Remove this card from the game.',
    boostText: 'Fatality: Cannot be played as a Boost, spent for Force, or discarded.',
    hooks: {
      ignoreGuard: true,
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1);
      },
      winIfDealsDamage: true,
    },
  },
];

// === JOHNNY CAGE (owner: 'johnnycage') — Custom Mortal Kombat Season Fighter ===
// Hollywood action star & Earthrealm martial artist.
// Showman counter-puncher. Defending Specials/Ultras gain Guard (+1 GRD; +1 ARM/+1 GRD in Exceed)
// and trigger Spotlight Hit rewards (Gain 1 Gauge; plus Gain Advantage in Exceed), while Specials and
// Ultras may also be initiated face up for Spotlight stats (+1 POW; +1 POW/+1 SPD in Exceed) and the
// same Hit rewards, culminating in his classic MK1 FINISH HIM! Fatality ("Head Uppercut").
const JOHNNY_CAGE = [
  {
    key: 'johnnycage_shadow_kick', name: 'Shadow Kick', type: 'special', owner: 'johnnycage',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 1,
    text: 'Before: Close 3.\nHit: Push 1.',
    boostText: '[+] Before: Close 2. +1 SPD.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      },
    },
    boost: {
      force: 0, continuous: true, grantsBeforeClose: 2, statMods: { spd: 1 },
    },
  },
  {
    key: 'johnnycage_nut_punch', name: 'Nut Punch', type: 'special', owner: 'johnnycage',
    range: [1, 1], pow: 3, spd: 4, arm: 0, grd: 2,
    text: 'If the opponent initiated, +2 SPD.\nIgnore Guard.\nHit: Push 1. Opponent discards 1 card.',
    boostText: '[+] +1 POW. Ignore Guard.',
    hooks: {
      spdBonusIfDefending: 2,
      ignoreGuard: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        ctx.engine.randomDiscardFromHand(ctx.defender, 1);
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 1 }, ignoreGuard: true,
    },
  },
  {
    key: 'johnnycage_forceball', name: 'Forceball', type: 'special', owner: 'johnnycage',
    range: [2, 5], pow: 3, spd: 4, arm: 0, grd: 1,
    text: 'Before: Retreat 1.\nHit: Add the top card of your deck to your Gauge.',
    boostText: '[+] +0~1 RNG, +1 POW.',
    hooks: {
      before(ctx) {
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
      },
      hit(ctx) {
        ctx.engine.addTopDeckToGauge(ctx.attacker, 'Forceball');
      },
    },
    boost: {
      force: 0, continuous: true, rangeMaxBonus: 1, statMods: { pow: 1 },
    },
  },
  {
    key: 'johnnycage_rising_shadow', name: 'Rising Shadow', type: 'special', owner: 'johnnycage',
    range: [1, 2], pow: 5, spd: 3, arm: 1, grd: 4,
    text: 'Before: Ignore Armor.\nHit: Push 2.',
    boostText: '[+] +2 GRD. When defending, +1 ARM, +1 POW.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { grd: 2 }, defenderStatMods: { arm: 1, pow: 1 },
    },
  },
  {
    key: 'johnnycage_flip_kick', name: 'Flip Kick', type: 'special', owner: 'johnnycage',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Before: Advance 2 or Retreat 2.\nHit: Push 1.',
    boostText: 'Move up to 2. Draw 1 card.',
    hooks: {
      beforeInteractiveMove: { kind: 'advance_or_retreat', amount: 2 },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      },
    },
    boost: {
      force: 0, continuous: false,
      choice: { kind: 'self_move_up_to', max: 2 },
      resolve(ctx) {
        const steps = (ctx.advanceSteps != null) ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 2;
        const dir = ctx.moveDirection || 'advance';
        if (steps > 0) {
          if (dir === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
          else ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
        }
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'johnnycage_shadow_rush', name: 'Shadow Rush', type: 'ultra', owner: 'johnnycage', gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 3,
    text: 'Before: Close 2.\nHit: Push 1. Draw 1 card.',
    boostText: 'Move up to 2, then Strike.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        ctx.engine.draw(ctx.attacker, 1);
      },
    },
    boost: {
      force: 0, continuous: false,
      choice: { kind: 'self_move_up_to', max: 2 },
      triggersStrike: true,
      resolve(ctx) {
        const steps = (ctx.advanceSteps != null) ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 2;
        const dir = ctx.moveDirection || 'advance';
        if (steps > 0) {
          if (dir === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
          else ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
        }
      },
    },
  },
  {
    key: 'johnnycage_showstopper', name: 'Showstopper', type: 'ultra', owner: 'johnnycage', gaugeCost: 3,
    range: [1, 2], pow: 6, spd: 3, arm: 1, grd: 5,
    text: 'Before: Advance 2. Ignore Armor.\nHit: Push 2.',
    boostText: '[+] +2 POW, +1 GRD.',
    hooks: {
      ignoreArmor: true,
      before(ctx) {
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 2, grd: 1 },
    },
  },
  {
    key: 'johnnycage_head_uppercut', name: 'Head Uppercut', type: 'fatality', owner: 'johnnycage',
    copies: 1, isFatality: true, fatalityThreshold: 6, gaugeCost: 2,
    range: [1, 1], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'FINISH HIM! (Unlock when Exceeded and opponent is at 6 or less Life. Initiate only.)\nBefore: Close 1.\nHit: If this deals damage, you win the game.\nCleanup: Remove this card from the game.',
    boostText: 'Fatality: Cannot be played as a Boost, spent for Force, or discarded.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1);
      },
      winIfDealsDamage: true,
    },
  },
];

// === SONYA BLADE (owner: 'sonya') — Custom Mortal Kombat Season Fighter ===
// Earthrealm Special Forces lieutenant.
// Dominates midrange spacing via Range 2+ Initiator Precision (+1 SPD; +1 POW/+1 SPD in Exceed
// with onExceed Retreat 1 & Draw 1), culminating in her classic MK1 Fatality ("Kiss of Death").
const SONYA = [
  {
    key: 'sonya_energy_ring', name: 'Energy Ring', type: 'special', owner: 'sonya',
    range: [2, 6], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before: Retreat 1.\nHit: Push 1.',
    boostText: '[+] +0~1 RNG, +1 SPD.',
    hooks: {
      before(ctx) {
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      },
    },
    boost: {
      force: 0, continuous: true, rangeMaxBonus: 1, statMods: { spd: 1 },
    },
  },
  {
    key: 'sonya_leg_grab', name: 'Leg Grab', type: 'special', owner: 'sonya',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before: Ignore Guard.\nHit: Advance 2.',
    boostText: '[+] +1 POW. Ignore Guard.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) {
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 1 }, ignoreGuard: true,
    },
  },
  {
    key: 'sonya_square_wave', name: 'Square Wave Flight', type: 'special', owner: 'sonya',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before: Advance 3. If you moved past the opponent, +1 POW.\nHit: Push 1.',
    boostText: 'Advance 2, then Strike.',
    hooks: {
      bonusIfSideSwapped: { pow: 1 },
      before(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) {
        ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true);
      },
    },
  },
  {
    key: 'sonya_arc_kick', name: 'Arc Kick', type: 'special', owner: 'sonya',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 4,
    text: 'Before: Ignore Armor.\nHit: Push 2.',
    boostText: '[+] +1 ARM. After: Retreat 1.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { arm: 1 }, afterRetreat: 1,
    },
  },
  {
    key: 'sonya_tactical_roll', name: 'Tactical Roll', type: 'special', owner: 'sonya',
    range: [2, 4], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before: Retreat 1 or 2.\nHit: Gain Advantage.',
    boostText: 'Move up to 2. Draw 1 card.',
    hooks: {
      beforeInteractiveMove: { kind: 'self_retreat', min: 1, max: 2 },
      hit(ctx) {
        ctx.engine.grantAdvantage(ctx.attacker, 'Tactical Roll');
      },
    },
    boost: {
      force: 0, continuous: false,
      choice: { kind: 'self_move_up_to', max: 2 },
      resolve(ctx) {
        const steps = (ctx.advanceSteps != null) ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 2;
        const dir = ctx.moveDirection || 'advance';
        if (steps > 0) {
          if (dir === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
          else ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
        }
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'sonya_ring_barrage', name: 'Ring Barrage', type: 'ultra', owner: 'sonya', gaugeCost: 2,
    range: [2, 5], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'Before: Retreat 1. Ignore Armor.\nHit: Push 2. Gain Advantage.',
    boostText: '[+] +1 POW, +1 SPD, +0~1 RNG.',
    hooks: {
      ignoreArmor: true,
      before(ctx) {
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Ring Barrage');
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { pow: 1, spd: 1 }, rangeMaxBonus: 1,
    },
  },
  {
    key: 'sonya_special_forces_assault', name: 'Special Forces Assault', type: 'ultra', owner: 'sonya', gaugeCost: 3,
    range: [1, 3], pow: 7, spd: 4, arm: 1, grd: 4,
    text: 'Before: Close 2. Ignore Guard.\nHit: Push 2.',
    boostText: 'Retreat 1. Draw 1 card, then Strike.',
    hooks: {
      ignoreGuard: true,
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) {
        ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'sonya_kiss_of_death', name: 'Kiss of Death', type: 'fatality', owner: 'sonya',
    copies: 1, isFatality: true, fatalityThreshold: 6, gaugeCost: 2,
    range: [1, 3], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'FINISH HIM! (Unlock when Exceeded and opponent is at 6 or less Life. Initiate only.)\nHit: If this deals damage, you win the game.\nCleanup: Remove this card from the game.',
    boostText: 'Fatality: Cannot be played as a Boost, spent for Force, or discarded.',
    hooks: {
      winIfDealsDamage: true,
    },
  },
];

// === LIU KANG (owner: 'liukang') — Custom Mortal Kombat Season Fighter ===
// Chosen Champion of Earthrealm and Shaolin Monk.
// Masters disciplined Normal Attack initiation (+1 POW; +1 POW/+1 SPD in Exceed with
// onExceed Close 2 & Draw 1, plus Dragon Spirit +1 Life on Special/Ultra hit in Exceed),
// culminating in his iconic Fatality ("Dragon Transformation").
const LIUKANG = [
  {
    key: 'liukang_flying_dragon_kick', name: 'Flying Dragon Kick', type: 'special', owner: 'liukang',
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 3.\nHit: Push 2.',
    boostText: '[+] Before: Close 2. +1 POW.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    boost: {
      force: 0, continuous: true, grantsBeforeClose: 2, statMods: { pow: 1 },
    },
  },
  {
    key: 'liukang_dragon_fireball', name: 'Dragon Fireball', type: 'special', owner: 'liukang',
    range: [2, 5], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Add the top card of your deck to your Gauge.',
    boostText: '[+] +0~1 RNG, +1 SPD.',
    hooks: {
      hit(ctx) {
        ctx.engine.addTopDeckToGauge(ctx.attacker, 'Dragon Fireball');
      },
    },
    boost: {
      force: 0, continuous: true, rangeMaxBonus: 1, statMods: { spd: 1 },
    },
  },
  {
    key: 'liukang_low_fireball', name: 'Low Fireball', type: 'special', owner: 'liukang',
    range: [2, 5], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Before: Retreat 1. Ignore Guard.',
    boostText: '[+] +1 POW. Ignore Guard.',
    hooks: {
      ignoreGuard: true,
      before(ctx) {
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 1 }, ignoreGuard: true,
    },
  },
  {
    key: 'liukang_bicycle_kick', name: 'Bicycle Kick', type: 'special', owner: 'liukang',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before: Advance 2.\nHit: Push 2. Gain Advantage. Gain 1 Life.',
    boostText: '[+] Your Normal Attacks have "Hit: Push 1."',
    hooks: {
      before(ctx) {
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Bicycle Kick');
        ctx.engine.gainLife(ctx.attacker, 1, 'Bicycle Kick');
      },
    },
    boost: {
      force: 0, continuous: true,
      onHit(ctx) {
        if (ctx.attackerCard && ctx.attackerCard.type === 'normal') {
          ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        }
      },
    },
  },
  {
    key: 'liukang_shaolin_stance', name: 'Shaolin Stance', type: 'special', owner: 'liukang',
    range: [1, 2], pow: 4, spd: 3, arm: 1, grd: 4,
    text: 'Before: Ignore Armor.\nHit: Push 1.',
    boostText: '[+] +1 ARM, +2 GRD. When defending, +1 SPD.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { arm: 1, grd: 2 }, defenderStatMods: { spd: 1 },
    },
  },
  {
    key: 'liukang_flaming_bicycle', name: 'Flaming Bicycle Kick', type: 'ultra', owner: 'liukang', gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 3.\nHit: Push 3. Gain Advantage.',
    boostText: 'Gain 2 Life. Close 1.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 3);
        ctx.engine.grantAdvantage(ctx.attacker, 'Flaming Bicycle Kick');
      },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.gainLife(ctx.player, 2, 'Flaming Bicycle Kick');
        ctx.engine.closeSelf(ctx.player, ctx.opponent, 1);
      },
    },
  },
  {
    key: 'liukang_dragons_wrath', name: "Dragon's Wrath", type: 'ultra', owner: 'liukang', gaugeCost: 3,
    range: [1, 3], pow: 7, spd: 4, arm: 1, grd: 4,
    text: 'Before: Advance 2. Ignore Armor.\nHit: Push 2.',
    boostText: '[+] +2 POW, +1 SPD.',
    hooks: {
      ignoreArmor: true,
      before(ctx) {
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 2, spd: 1 },
    },
  },
  {
    key: 'liukang_dragon_fatality', name: 'Dragon Transformation', type: 'fatality', owner: 'liukang',
    copies: 1, isFatality: true, fatalityThreshold: 6, gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'FINISH HIM! (Unlock when Exceeded and opponent is at 6 or less Life. Initiate only.)\nBefore: Close 1.\nHit: If this deals damage, you win the game.\nCleanup: Remove this card from the game.',
    boostText: 'Fatality: Cannot be played as a Boost, spent for Force, or discarded.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1);
      },
      winIfDealsDamage: true,
    },
  },
];

// === ROSE (owner: 'rose') — Custom Street Fighter Season Fighter ===
// Italian fortune teller and wielder of Soul Power.
// Thrives on reactive defense (+1 ARM when defending; +1 ARM/+1 GRD & Range 3+ +1 POW
// in Exceed), Range 4+ Soul Reflect projectile negation, and sustained Soul Satellite orbs.
const ROSE = [
  {
    key: 'rose_soul_spark', name: 'Soul Spark', type: 'special', owner: 'rose',
    range: [2, 5], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Push 1.',
    criticalText: '+2 SPD.',
    boostText: '[+] +0~1 RNG, +1 POW.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      },
    },
    critical: { statMods: { spd: 2 } },
    boost: {
      force: 0, continuous: true, rangeMaxBonus: 1, statMods: { pow: 1 },
    },
  },
  {
    key: 'rose_soul_spiral', name: 'Soul Spiral', type: 'special', owner: 'rose',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Before: Close 2.\nHit: Push 2.',
    criticalText: 'Ignore Guard.',
    boostText: 'Close 2. Draw 1.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    critical: { ignoreGuard: true },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.closeSelf(ctx.player, ctx.opponent, 2);
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'rose_soul_reflect', name: 'Soul Reflect', type: 'special', owner: 'rose',
    range: [1, 3], pow: 3, spd: 3, arm: 1, grd: 3,
    text: 'Attacks at Range 4+ do not hit you.\nHit: Add the top card of your deck to your Gauge.',
    criticalText: '+2 POW.',
    boostText: '[+] Attacks at Range 4+ do not hit you. +1 GRD.',
    hooks: {
      rangeImmuneRanges: [4, 5, 6, 7, 8],
      hit(ctx) {
        ctx.engine.addTopDeckToGauge(ctx.attacker, 'Soul Reflect');
      },
    },
    critical: { statMods: { pow: 2 } },
    boost: {
      force: 0, continuous: true, rangeImmuneRanges: [4, 5, 6, 7, 8], statMods: { grd: 1 },
    },
  },
  {
    key: 'rose_soul_throw', name: 'Soul Throw', type: 'special', owner: 'rose',
    range: [1, 2], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Ignore Armor.\nHit: Push 2. Gain Advantage.',
    criticalText: '+1 POW, +2 GRD.',
    boostText: '[+] +1 POW. Ignore Armor.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Soul Throw');
      },
    },
    critical: { statMods: { pow: 1, grd: 2 } },
    boost: {
      force: 1, continuous: true, statMods: { pow: 1 }, ignoreArmor: true,
    },
  },
  {
    key: 'rose_soul_piede', name: 'Soul Piede', type: 'special', owner: 'rose',
    range: [1, 3], pow: 3, spd: 4, arm: 0, grd: 2,
    text: 'Before: Retreat 1.\nHit: Draw 1.',
    criticalText: '+1 POW, +1 SPD.',
    boostText: 'Move up to 2, then Strike.',
    hooks: {
      before(ctx) {
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
      },
      hit(ctx) {
        ctx.engine.draw(ctx.attacker, 1);
      },
    },
    critical: { statMods: { pow: 1, spd: 1 } },
    boost: {
      force: 0, continuous: false,
      choice: { kind: 'self_move_up_to', max: 2 },
      triggersStrike: true,
      resolve(ctx) {
        const steps = (ctx.advanceSteps != null) ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 2;
        const dir = ctx.moveDirection || 'advance';
        if (steps > 0) {
          if (dir === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
          else ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
        }
      },
    },
  },
  {
    key: 'rose_aura_soul_spark', name: 'Aura Soul Spark', type: 'ultra', owner: 'rose', gaugeCost: 2,
    range: [2, 6], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Ignore Armor.\nHit: Push 3.',
    boostText: '[+] +2 POW, +1 GRD.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 3);
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 2, grd: 1 },
    },
  },
  {
    key: 'rose_soul_satellite', name: 'Soul Satellite', type: 'ultra', owner: 'rose', gaugeCost: 3,
    range: [1, 3], pow: 5, spd: 4, arm: 0, grd: 4,
    text: 'Before: Close 1.\nHit: Gain Advantage. Draw 1.',
    boostText: '[+] +1 POW, +1 SPD, +1 GRD. Sustain: If you were not Stunned.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1);
      },
      hit(ctx) {
        ctx.engine.grantAdvantage(ctx.attacker, 'Soul Satellite');
        ctx.engine.draw(ctx.attacker, 1);
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 1, spd: 1, grd: 1 }, sustainIfNotStunned: true,
    },
  },
];

// === LAURA MATSUDA (owner: 'laura') — Custom Street Fighter Season Fighter ===
// Brazilian Matsuda Jiu-Jitsu clinch grappler. Drags rivals into Range 1 behind slow Thunder Clap
// fireballs and Pull hooks, empowers Range 1 Specials/Ultras (+1 POW, +1 GRD; plus Ignore Armor
// in Exceed), and chains Advantage turns into guard-breaking Sunset Wheel command throws.
const LAURA = [
  {
    key: 'laura_bolt_charge', name: 'Bolt Charge', type: 'special', owner: 'laura',
    range: [1, 2], pow: 3, spd: 4, arm: 0, grd: 2,
    text: 'Before: Close 2.\nHit: Gain Advantage.',
    criticalText: '+2 POW.',
    boostText: '[+] +1 SPD. Before: Advance 1.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.grantAdvantage(ctx.attacker, 'Bolt Charge');
      },
    },
    critical: { statMods: { pow: 2 } },
    boost: {
      force: 0, continuous: true, statMods: { spd: 1 }, grantsBeforeAdvance: 1,
    },
  },
  {
    key: 'laura_thunder_clap', name: 'Thunder Clap', type: 'special', owner: 'laura',
    range: [2, 4], pow: 3, spd: 3, arm: 0, grd: 2,
    text: 'Hit: Pull 2. Gain Advantage.',
    criticalText: '+1 POW, +2 SPD.',
    boostText: '[+] +0~1 RNG. Hit: Pull 1. Gain Advantage.',
    hooks: {
      hit(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Thunder Clap');
      },
    },
    critical: { statMods: { pow: 1, spd: 2 } },
    boost: {
      force: 1, continuous: true, rangeMaxBonus: 1,
      onHit(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.opponent, ctx.player, 1);
        ctx.engine.grantAdvantage(ctx.player, 'Thunder Clap boost');
      },
    },
  },
  {
    key: 'laura_sunset_wheel', name: 'Sunset Wheel', type: 'special', owner: 'laura',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Ignore Guard.\nHit: Gain Advantage.',
    criticalText: '+2 POW.',
    boostText: 'Close 2. Draw 1.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) {
        ctx.engine.grantAdvantage(ctx.attacker, 'Sunset Wheel');
      },
    },
    critical: { statMods: { pow: 2 } },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.closeSelf(ctx.player, ctx.opponent, 2);
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'laura_split_river', name: 'Split River', type: 'special', owner: 'laura',
    range: [1, 2], pow: 4, spd: 3, arm: 0, grd: 3,
    text: 'Before: Advance 2. If you moved past the opponent, +1 POW.\nHit: Pull 1.',
    criticalText: 'Ignore Guard.',
    boostText: 'Move up to 2, then Strike.',
    hooks: {
      bonusIfSideSwapped: { pow: 1 },
      before(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
      hit(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 1);
      },
    },
    critical: { ignoreGuard: true },
    boost: {
      force: 0, continuous: false,
      choice: { kind: 'self_move_up_to', max: 2 },
      triggersStrike: true,
      resolve(ctx) {
        const steps = (ctx.advanceSteps != null) ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 2;
        const dir = ctx.moveDirection || 'advance';
        if (steps > 0) {
          if (dir === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
          else ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
        }
      },
    },
  },
  {
    key: 'laura_linear_movement', name: 'Linear Movement', type: 'special', owner: 'laura',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 1,
    text: 'Before: Close 1.\nHit: Pull 1.',
    criticalText: '+1 POW, +1 SPD.',
    boostText: 'Draw 1. Advance 2 or Retreat 2.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1);
      },
      hit(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 1);
      },
    },
    critical: { statMods: { pow: 1, spd: 1 } },
    boost: {
      force: 0, continuous: false,
      choice: { kind: 'direction', amount: 2 },
      resolve(ctx) {
        ctx.engine.draw(ctx.player, 1);
        const dir = ctx.moveDirection || 'advance';
        if (dir === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true);
        else ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
      },
    },
  },
  {
    key: 'laura_inazuma_spin_hold', name: 'Inazuma Spin Hold', type: 'ultra', owner: 'laura', gaugeCost: 3,
    range: [1, 1], pow: 6, spd: 4, arm: 0, grd: 3,
    text: 'Before: Close 2.\nIgnore Armor.\nHit: Gain Advantage.',
    boostText: '[+] +1 POW, +1 SPD. Ignore Armor.',
    hooks: {
      ignoreArmor: true,
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.grantAdvantage(ctx.attacker, 'Inazuma Spin Hold');
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 1, spd: 1 }, ignoreArmor: true,
    },
  },
  {
    key: 'laura_shock_stance', name: 'Shock Stance', type: 'ultra', owner: 'laura', gaugeCost: 3,
    range: [1, 3], pow: 6, spd: 3, arm: 1, grd: 4,
    text: 'Before: Close 2.\nHit: Pull 2. Draw 1.',
    boostText: '[+] +1 POW, +1 GRD. Sustain: If you were not Stunned.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 2);
        ctx.engine.draw(ctx.attacker, 1);
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 1, grd: 1 }, sustainIfNotStunned: true,
    },
  },
];

// === BIRDIE (owner: 'birdie') — Custom Street Fighter Season Fighter ===
// Massive British punk heavyweight wielding forged iron chains. Owns the Range 2–3 sweet spot
// (+1 ARM at Range 2–3; +1 POW/+1 ARM in Exceed), yanks foes off-balance with Pull chains,
// and refuels stamina with punk snacks.
const BIRDIE = [
  {
    key: 'birdie_hanging_chain', name: 'Hanging Chain', type: 'special', owner: 'birdie',
    range: [2, 4], pow: 3, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Pull 2.',
    criticalText: '+2 POW.',
    boostText: '[+] +0~1 RNG, +1 ARM.',
    hooks: {
      hit(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 2);
      },
    },
    critical: { statMods: { pow: 2 } },
    boost: {
      force: 0, continuous: true, rangeMaxBonus: 1, statMods: { arm: 1 },
    },
  },
  {
    key: 'birdie_bull_head', name: 'Bull Head', type: 'special', owner: 'birdie',
    range: [1, 2], pow: 5, spd: 3, arm: 1, grd: 3,
    text: 'Before: Close up to 2.\nHit: Push 1.',
    criticalText: 'Ignore Armor.',
    boostText: '[+] +2 ARM, +1 GRD.',
    hooks: {
      beforeInteractiveMove: { kind: 'self_close', min: 0, max: 2 },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      },
    },
    critical: { ignoreArmor: true },
    boost: {
      force: 0, continuous: true, statMods: { arm: 2, grd: 1 },
    },
  },
  {
    key: 'birdie_bull_horn', name: 'Bull Horn', type: 'special', owner: 'birdie',
    range: [1, 2], pow: 4, spd: 3, arm: 1, grd: 2,
    text: 'Before: Advance 2.\nHit: Push 2.',
    criticalText: '+2 SPD.',
    boostText: 'Close 2. Draw 1.',
    hooks: {
      before(ctx) {
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    critical: { statMods: { spd: 2 } },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.closeSelf(ctx.player, ctx.opponent, 2);
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'birdie_bull_revenger', name: 'Bull Revenger', type: 'special', owner: 'birdie',
    range: [1, 2], pow: 5, spd: 2, arm: 0, grd: 1,
    text: 'Ignore Armor.\nHit: Pull 1. Gain 1 Life.',
    criticalText: '+1 POW, +2 GRD.',
    boostText: 'Pull 2. Draw 1.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 1);
        ctx.engine.gainLife(ctx.attacker, 1, 'Bull Revenger');
      },
    },
    critical: { statMods: { pow: 1, grd: 2 } },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.opponent, ctx.player, 2);
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'birdie_banana_break', name: 'Banana Break', type: 'special', owner: 'birdie',
    range: [2, 4], pow: 3, spd: 3, arm: 0, grd: 2,
    text: 'Hit: Add the top card of your deck to your Gauge. Push 1.',
    criticalText: '+1 POW, +2 SPD.',
    boostText: 'Gain 2 Life. Draw 1.',
    hooks: {
      hit(ctx) {
        ctx.engine.addTopDeckToGauge(ctx.attacker, 'Banana Break');
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      },
    },
    critical: { statMods: { pow: 1, spd: 2 } },
    boost: {
      force: 1, continuous: false,
      resolve(ctx) {
        ctx.engine.gainLife(ctx.player, 2, 'Banana Break');
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'birdie_killing_head', name: 'Killing Head', type: 'ultra', owner: 'birdie', gaugeCost: 2,
    range: [1, 3], pow: 6, spd: 3, arm: 1, grd: 3,
    text: 'Ignore Armor.\nHit: Pull 2.',
    boostText: '[+] +2 POW, +1 ARM.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 2);
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 2, arm: 1 },
    },
  },
  {
    key: 'birdie_skip_to_my_chain', name: 'Skip to My Chain', type: 'ultra', owner: 'birdie', gaugeCost: 3,
    range: [1, 3], pow: 7, spd: 4, arm: 1, grd: 4,
    text: 'Hit: Pull 2. Gain 2 Life.',
    boostText: '[+] +1 POW, +1 SPD, +1 ARM. Sustain: If you were not Stunned.',
    hooks: {
      hit(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 2);
        ctx.engine.gainLife(ctx.attacker, 2, 'Skip to My Chain');
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 1, spd: 1, arm: 1 }, sustainIfNotStunned: true,
    },
  },
];

// === SLAYER (owner: 'slayer') — Custom Guilty Gear Strive Season Fighter ===
// Immortal gentleman vampire and founder of the Assassin's Guild.
// Dandy counter-puncher who baits aggression behind Cancelable GGST boosts, answers opponent Strikes
// with +1 GRD & Ignore Armor (+1 POW & lifesteal in Exceed), and punishes openings with Pilebunker.
const SLAYER = [
  {
    key: 'slayer_mappa_hunch', name: 'Mappa Hunch', type: 'special', owner: 'slayer',
    range: [1, 2], pow: 3, spd: 4, arm: 0, grd: 3,
    text: 'Before: Close 2.\nHit: Gain Advantage.',
    boostText: '[+] Before: Close 1. +1 POW.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.grantAdvantage(ctx.attacker, 'Mappa Hunch');
      },
    },
    boost: {
      force: 0, continuous: true, cancelable: true, grantsBeforeClose: 1, statMods: { pow: 1 },
    },
  },
  {
    key: 'slayer_pilebunker', name: 'Pilebunker', type: 'special', owner: 'slayer',
    range: [1, 1], pow: 6, spd: 2, arm: 1, grd: 4,
    text: 'Before: Advance 1.\nHit: Push 3.',
    boostText: '[+] +2 POW, +1 GRD.',
    hooks: {
      before(ctx) {
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 1, true);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 3);
      },
    },
    boost: {
      force: 1, continuous: true, cancelable: true, statMods: { pow: 2, grd: 1 },
    },
  },
  {
    key: 'slayer_dandy_step', name: 'Dandy Step', type: 'special', owner: 'slayer',
    range: [1, 3], pow: 3, spd: 4, arm: 0, grd: 2,
    text: 'Before: Retreat 1. If the opponent initiated, +2 SPD.\nHit: Advance 2. Draw 1.',
    boostText: 'Move up to 2.',
    hooks: {
      spdBonusIfDefending: 2,
      before(ctx) {
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
      },
      hit(ctx) {
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        ctx.engine.draw(ctx.attacker, 1);
      },
    },
    boost: {
      force: 0, continuous: false, cancelable: true,
      choice: { kind: 'self_move_up_to', max: 2 },
      resolve(ctx) {
        const steps = (ctx.advanceSteps != null) ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 2;
        const dir = ctx.moveDirection || 'advance';
        if (steps > 0) {
          if (dir === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
          else ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
        }
      },
    },
  },
  {
    key: 'slayer_bloodsucking_universe', name: 'Bloodsucking Universe', type: 'special', owner: 'slayer',
    range: [1, 1], pow: 3, spd: 5, arm: 0, grd: 1,
    text: 'Ignore Guard.\nHit: Gain 2 Life.',
    boostText: '[+] +1 ARM, +1 GRD. Hit: Gain 1 Life.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) {
        ctx.engine.gainLife(ctx.attacker, 2, 'Bloodsucking Universe');
      },
    },
    boost: {
      force: 0, continuous: true, cancelable: true, statMods: { arm: 1, grd: 1 },
      onHit(ctx) {
        ctx.engine.gainLife(ctx.player || ctx.attacker, 1, 'Bloodsucking Universe');
      },
    },
  },
  {
    key: 'slayer_masters_hammer', name: "Master's Hammer", type: 'special', owner: 'slayer',
    range: [1, 2], pow: 4, spd: 3, arm: 1, grd: 3,
    text: 'Before: Close 1.\nHit: Push 1. Opponent discards 1 card at random.',
    boostText: '[+] +1 ARM, +2 GRD.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        ctx.engine.randomDiscardFromHand(ctx.defender, 1);
      },
    },
    boost: {
      force: 0, continuous: true, cancelable: true, statMods: { arm: 1, grd: 2 },
    },
  },
  {
    key: 'slayer_super_mappa_hunch', name: 'Super Mappa Hunch', type: 'ultra', owner: 'slayer', gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 4,
    text: 'Before: Close 3.\nHit: Push 3.',
    boostText: 'Close 2. Draw 1.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 3);
      },
    },
    boost: {
      force: 0, continuous: false, cancelable: true,
      resolve(ctx) {
        ctx.engine.closeSelf(ctx.player, ctx.opponent, 2);
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'slayer_last_horizon', name: 'Last Horizon', type: 'ultra', owner: 'slayer', gaugeCost: 3,
    range: [1, 2], pow: 6, spd: 3, arm: 1, grd: 5,
    text: 'Before: Close 2. Ignore Guard.\nHit: Push 3. Gain Advantage.',
    boostText: '[+] +2 POW, +1 ARM. Now: Strike.',
    hooks: {
      ignoreGuard: true,
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 3);
        ctx.engine.grantAdvantage(ctx.attacker, 'Last Horizon');
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 2, arm: 1 }, triggersStrike: true,
    },
  },
];

// === MAKOTO NANAYA (owner: 'makoto') — Custom BlazBlue Season Fighter ===
// High-energy beastkin squirrel counter-brawler armed with heavy brass tonfas.
// Stands firm on defense (+1 ARM, +1 GRD on defending Specials/Ultras; +2 POW counter-hits when
// struck and not Stunned in Exceed), converting 5+ damage impacts into Gauge, Overdrive, and Planet Crusher.
const MAKOTO = [
  {
    key: 'makoto_comet_cannon', name: 'Comet Cannon', type: 'special', owner: 'makoto',
    range: [2, 4], pow: 3, spd: 4, arm: 0, grd: 1,
    text: 'After: Close 2.',
    boostText: '[+] +1 SPD, +0~1 RNG.',
    hooks: {
      after(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { spd: 1 }, rangeMaxBonus: 1,
    },
  },
  {
    key: 'makoto_asteroid_vision', name: 'Asteroid Vision', type: 'special', owner: 'makoto',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 1,
    text: 'Before: Advance 2. If you moved past the opponent, +1 POW.',
    boostText: 'Advance 2, then Strike.',
    hooks: {
      bonusIfSideSwapped: { pow: 1 },
      before(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) {
        ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true);
      },
    },
  },
  {
    key: 'makoto_lightning_arrow', name: 'Lightning Arrow', type: 'special', owner: 'makoto',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 3,
    text: 'Before: Close 2.\nHit: Push 2. Gain Advantage.',
    boostText: '[+] Before: Close 2. +1 POW.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Lightning Arrow');
      },
    },
    boost: {
      force: 0, continuous: true, grantsBeforeClose: 2, statMods: { pow: 1 },
    },
  },
  {
    key: 'makoto_lunatic_upper', name: 'Lunatic Upper', type: 'special', owner: 'makoto',
    range: [1, 2], pow: 5, spd: 3, arm: 0, grd: 3,
    text: 'If the opponent initiated, +1 SPD.\nIgnore Armor.\nHit: Push 2.',
    boostText: '[+] +2 GRD. When defending, +1 ARM, +1 POW.',
    hooks: {
      spdBonusIfDefending: 1,
      ignoreArmor: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { grd: 2 }, defenderStatMods: { arm: 1, pow: 1 },
    },
  },
  {
    key: 'makoto_mars_chopper', name: 'Mars Chopper', type: 'special', owner: 'makoto',
    range: [1, 2], pow: 5, spd: 3, arm: 1, grd: 3,
    text: 'Before: Close 1. Ignore Guard.',
    boostText: '[+] +1 POW, +2 GRD.',
    hooks: {
      ignoreGuard: true,
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1);
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { pow: 1, grd: 2 },
    },
  },
  {
    key: 'makoto_big_bang_smash', name: 'Big Bang Smash', type: 'ultra', owner: 'makoto', gaugeCost: 2,
    range: [1, 1], pow: 6, spd: 3, arm: 1, grd: 4,
    text: 'Before: Close 2.\nHit: Push 3. Gain Advantage.',
    boostText: 'Close 2. Draw 1.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 3);
        ctx.engine.grantAdvantage(ctx.attacker, 'Big Bang Smash');
      },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.closeSelf(ctx.player, ctx.opponent, 2);
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'makoto_particle_flare', name: 'Particle Flare', type: 'ultra', owner: 'makoto', gaugeCost: 3,
    range: [1, 3], pow: 6, spd: 4, arm: 0, grd: 4,
    text: 'Before: Close 2. Ignore Armor.\nHit: Push 3.',
    boostText: 'Move up to 2, then Strike.',
    hooks: {
      ignoreArmor: true,
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 3);
      },
    },
    boost: {
      force: 0, continuous: false,
      choice: { kind: 'self_move_up_to', max: 2 },
      triggersStrike: true,
      resolve(ctx) {
        const steps = (ctx.advanceSteps != null) ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 2;
        const dir = ctx.moveDirection || 'advance';
        if (steps > 0) {
          if (dir === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
          else ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
        }
      },
    },
  },
  {
    key: 'makoto_planet_crusher', name: 'Planet Crusher', type: 'ultra', owner: 'makoto', gaugeCost: 4,
    isAstral: true, copies: 1,
    range: [1, 2], pow: 10, spd: 5, arm: 2, grd: 4,
    text: 'Before: Close 2. Ignore Armor.\nHit: Push 4.',
    boostText: 'Close 3. Draw 2. Seal this card and take another action.',
    hooks: {
      ignoreArmor: true,
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 4);
      },
    },
    boost: {
      force: 0, continuous: false, bonusAction: true, sealAfterUse: true,
      resolve(ctx) {
        ctx.engine.closeSelf(ctx.player, ctx.opponent, 3);
        ctx.engine.draw(ctx.player, 2);
      },
    },
  },
];

// === BARAKA (owner: 'baraka') — Custom Mortal Kombat Season Fighter ===
// Ferocious Tarkatan mutant warlord armed with twin retractable forearm blades.
// Shreds defensive guards with Range 1 armor-piercing initiation (Range 1–2 with +1 POW in Exceed),
// bleeding slashes, and finishes weakened prey with Blade Impale.
const BARAKA = [
  {
    key: 'baraka_chop_chop', name: 'Chop Chop', type: 'special', owner: 'baraka',
    range: [1, 1], pow: 5, spd: 4, arm: 0, grd: 2,
    text: 'Before: Close 1.\nHit: Push 1.',
    boostText: '[+] +2 POW, +1 SPD.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 2, spd: 1 },
    },
  },
  {
    key: 'baraka_blade_spark', name: 'Blade Spark', type: 'special', owner: 'baraka',
    range: [2, 5], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Push 1.',
    boostText: '[+] +0~1 RNG, +1 SPD.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      },
    },
    boost: {
      force: 0, continuous: true, rangeMaxBonus: 1, statMods: { spd: 1 },
    },
  },
  {
    key: 'baraka_blade_charge', name: 'Blade Charge', type: 'special', owner: 'baraka',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 2.\nHit: Push 2.',
    boostText: 'Close 2, then Strike.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) {
        ctx.engine.closeSelf(ctx.player, ctx.opponent, 2);
      },
    },
  },
  {
    key: 'baraka_blade_spin', name: 'Blade Spin', type: 'special', owner: 'baraka',
    range: [1, 2], pow: 4, spd: 3, arm: 1, grd: 4,
    text: 'Hit: Push 2. Gain Advantage.',
    boostText: '[+] Hit: Opponent loses 1 Life.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Blade Spin');
      },
    },
    boost: {
      force: 0, continuous: true,
      onHit(ctx) {
        ctx.engine.loseLife(ctx.defender, 1, 'Blade Spin');
      },
    },
  },
  {
    key: 'baraka_gutted', name: 'Gutted', type: 'special', owner: 'baraka',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Ignore Guard.\nHit: Opponent loses 1 Life.',
    boostText: '[+] +1 POW. Ignore Guard.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) {
        ctx.engine.loseLife(ctx.defender, 1, 'Gutted');
      },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 1 }, ignoreGuard: true,
    },
  },
  {
    key: 'baraka_tarkatan_rush', name: 'Tarkatan Rush', type: 'ultra', owner: 'baraka', gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 2.\nHit: Push 2. Gain Advantage.',
    boostText: 'Opponent loses 1 Life. Close 2.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Tarkatan Rush');
      },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.loseLife(ctx.opponent, 1, 'Tarkatan Rush');
        ctx.engine.closeSelf(ctx.player, ctx.opponent, 2);
      },
    },
  },
  {
    key: 'baraka_severed_fury', name: 'Severed Fury', type: 'ultra', owner: 'baraka', gaugeCost: 3,
    range: [1, 2], pow: 6, spd: 4, arm: 1, grd: 3,
    text: 'Before: Close 2. Ignore Guard.\nHit: Push 3.',
    boostText: '[+] +2 POW, +1 SPD.',
    hooks: {
      ignoreGuard: true,
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 3);
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { pow: 2, spd: 1 },
    },
  },
  {
    key: 'baraka_blade_impale', name: 'Blade Impale', type: 'fatality', owner: 'baraka',
    copies: 1, isFatality: true, fatalityThreshold: 7, gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'FINISH HIM! (Unlock when Exceeded and opponent is at 7 or less Life. Initiate only.)\nBefore: Close 1.\nHit: If this deals damage, you win the game.\nCleanup: Remove this card from the game.',
    boostText: 'Fatality: Cannot be played as a Boost, spent for Force, or discarded.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1);
      },
      winIfDealsDamage: true,
    },
  },
];

// === GOUKEN (owner: 'gouken') — Custom Street Fighter Season Fighter ===
// Master of the Fist of Nothingness. Punishes reckless aggression from defense:
// surviving a hit without getting Stunned turns the opponent's momentum into Gauge
// and direct Life Loss, crowned by Kongoshin counter-armor and Denjin Hadoken.
const GOUKEN = [
  {
    key: 'gouken_gohadoken', name: 'Gohadoken', type: 'special', owner: 'gouken',
    range: [2, 5], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Push 1.',
    criticalText: '+1 POW, +1 SPD.',
    boostText: '[+] +0~1 RNG, +1 ARM.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    critical: { statMods: { pow: 1, spd: 1 } },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { arm: 1 } },
  },
  {
    key: 'gouken_kongoshin', name: 'Kongoshin', type: 'special', owner: 'gouken',
    range: [1, 2], pow: 3, spd: 2, arm: 2, grd: 4,
    text: 'Before: If you were hit this Strike, +2 POW and Ignore Guard.\nHit: Push 2.',
    criticalText: '+1 ARM, +2 GRD.',
    boostText: '[+] +1 ARM, +2 GRD. When defending, +1 POW.',
    hooks: {
      before(ctx) {
        if (ctx.attacker.strikeState && ctx.attacker.strikeState.wasHit) {
          ctx.powBonus = (ctx.powBonus || 0) + 2;
          ctx.ignoreGuardThisHit = true;
        }
      },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    critical: { statMods: { arm: 1, grd: 2 } },
    boost: { force: 0, continuous: true, statMods: { arm: 1, grd: 2 }, defenderStatMods: { pow: 1 } },
  },
  {
    key: 'gouken_tatsumaki_gorasen', name: 'Tatsumaki Gorasen', type: 'special', owner: 'gouken',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Push 2. Draw 1.',
    criticalText: '+1 POW, +1 ARM.',
    boostText: '[+] +1 ARM. Stun Immunity.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.draw(ctx.attacker, 1);
      },
    },
    critical: { statMods: { pow: 1, arm: 1 } },
    boost: { force: 1, continuous: true, statMods: { arm: 1 }, stunImmune: true },
  },
  {
    key: 'gouken_senkugoshoha', name: 'Senkugoshoha', type: 'special', owner: 'gouken',
    range: [1, 2], pow: 5, spd: 3, arm: 1, grd: 3,
    text: 'Before: Close 2.\nHit: Push 2.',
    criticalText: '+2 POW.',
    boostText: 'Close 2, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    critical: { statMods: { pow: 2 } },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'gouken_hyakkishu', name: 'Hyakkishu', type: 'special', owner: 'gouken',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: Advance 2. Ignore Armor.',
    criticalText: 'Hit: Gain Advantage.',
    boostText: 'Retreat 2. Draw 1.',
    hooks: {
      ignoreArmor: true,
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
    },
    critical: {
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Hyakkishu (Critical)'); },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'gouken_forbidden_shoryuken', name: 'Forbidden Shoryuken', type: 'ultra', owner: 'gouken', gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 3, arm: 1, grd: 3,
    text: 'When defending, +2 SPD.\nHit: Push 2.',
    boostText: 'Gain 2 Life. Draw 1.',
    hooks: {
      spdBonusIfDefending: 2,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 1, continuous: false,
      resolve(ctx) {
        ctx.engine.gainLife(ctx.player, 2, 'Forbidden Shoryuken');
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'gouken_denjin_hadoken', name: 'Denjin Hadoken', type: 'ultra', owner: 'gouken', gaugeCost: 4,
    range: [2, 6], pow: 6, spd: 5, arm: 0, grd: 2,
    text: 'Ignore Guard.\nHit: Push 3.',
    boostText: '[+] +2 POW, +1 ARM.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2, arm: 1 } },
  },
];

// === KENSHI (owner: 'kenshi') — Custom Mortal Kombat Season Fighter ===
// Blind telekinetic swordsman wielding the ancestral katana Sento.
// Dominates midrange defense (Range 2–4) with reactive +1 SPD/+1 ARM, reflects long-range
// fireballs into direct Life Loss and Gauge with Blade Reflect, and executes with Telekinetic Shred.
const KENSHI = [
  {
    key: 'kenshi_spirit_charge', name: 'Spirit Charge', type: 'special', owner: 'kenshi',
    range: [2, 4], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Push 2.',
    boostText: '[+] +1 SPD, +0~1 RNG.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1 }, rangeMaxBonus: 1 },
  },
  {
    key: 'kenshi_blade_reflect', name: 'Blade Reflect', type: 'special', owner: 'kenshi',
    range: [1, 3], pow: 3, spd: 3, arm: 0, grd: 4,
    text: 'Attacks at Range 4 or greater do not hit you. When the opponent\'s attack misses, they lose 1 Life and add the top card of your deck to your Gauge.',
    boostText: '[+] +2 ARM, +1 GRD.',
    hooks: {
      rangeImmuneRanges: [4, 5, 6, 7, 8],
      onOpponentMiss(engine, defender, attacker) {
        engine.loseLife(attacker, 1, 'Blade Reflect');
        engine.addTopDeckToGauge(defender, 'Blade Reflect');
      },
    },
    boost: { force: 0, continuous: true, statMods: { arm: 2, grd: 1 } },
  },
  {
    key: 'kenshi_tele_flurry', name: 'Tele-Flurry', type: 'special', owner: 'kenshi',
    range: [2, 4], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Ignore Armor.\nHit: Push 1.',
    boostText: '[+] +2 POW. Ignore Armor.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2 }, ignoreArmor: true },
  },
  {
    key: 'kenshi_rising_karma', name: 'Rising Karma', type: 'special', owner: 'kenshi',
    range: [1, 2], pow: 4, spd: 3, arm: 1, grd: 3,
    text: 'When defending, +1 SPD.\nHit: Push 2. Gain Advantage.',
    boostText: '[+] When defending, +1 POW, +1 SPD, +1 ARM.',
    hooks: {
      spdBonusIfDefending: 1,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Rising Karma');
      },
    },
    boost: { force: 1, continuous: true, defenderStatMods: { pow: 1, spd: 1, arm: 1 } },
  },
  {
    key: 'kenshi_telekinetic_push', name: 'Telekinetic Push', type: 'special', owner: 'kenshi',
    range: [2, 5], pow: 3, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Push 3. Draw 1.',
    boostText: 'Retreat 1, then Strike.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 3);
        ctx.engine.draw(ctx.attacker, 1);
      },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1); },
    },
  },
  {
    key: 'kenshi_sento_slash', name: 'Sento Slash', type: 'ultra', owner: 'kenshi', gaugeCost: 2,
    range: [2, 4], pow: 5, spd: 5, arm: 1, grd: 3,
    text: 'Ignore Guard.\nHit: Push 2. Gain Advantage.',
    boostText: 'Retreat 2. Draw 1.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Sento Slash');
      },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'kenshi_spectral_tempest', name: 'Spectral Tempest', type: 'ultra', owner: 'kenshi', gaugeCost: 3,
    range: [2, 5], pow: 7, spd: 4, arm: 0, grd: 2,
    text: 'Ignore Armor.\nHit: Push 3.',
    boostText: '[+] +2 POW, +1 SPD.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 2, spd: 1 } },
  },
  {
    key: 'kenshi_telekinetic_shred', name: 'Telekinetic Shred', type: 'fatality', owner: 'kenshi',
    copies: 1, isFatality: true, fatalityThreshold: 7, gaugeCost: 2,
    range: [2, 4], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'FINISH HIM! (Unlock when Exceeded and opponent is at 7 or less Life. Initiate only.)\nHit: If this deals damage, you win the game.\nCleanup: Remove this card from the game.',
    boostText: 'Fatality: Cannot be played as a Boost, spent for Force, or discarded.',
    hooks: {
      winIfDealsDamage: true,
    },
  },
];

// === KITANA (owner: 'kitana') — Custom Mortal Kombat Season Fighter ===
// Princess of Edenia wielding twin razor-edged steel war fans.
// Controls long range with Range 3+ initiation speed, suspends rushers in place with
// Fan Lift, retreats out of danger with Square Boost, and executes with Royal Decapitation.
const KITANA = [
  {
    key: 'kitana_fan_toss', name: 'Fan Toss', type: 'special', owner: 'kitana',
    range: [2, 6], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Push 1.',
    boostText: '[+] +0~1 RNG, +1 SPD.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      },
    },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { spd: 1 } },
  },
  {
    key: 'kitana_fan_lift', name: 'Fan Lift', type: 'special', owner: 'kitana',
    range: [2, 4], pow: 3, spd: 4, arm: 0, grd: 2,
    text: 'Opponent cannot move during this Strike.\nHit: Gain Advantage.',
    boostText: '[+] Opponent cannot move during this Strike. +1 POW.',
    hooks: {
      opponentCannotMoveDuringStrike: true,
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Fan Lift'); },
    },
    boost: { force: 1, continuous: true, opponentCannotMove: true, statMods: { pow: 1 } },
  },
  {
    key: 'kitana_square_boost', name: 'Square Boost', type: 'special', owner: 'kitana',
    range: [1, 3], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Before: Retreat 1 or 2.\nHit: Push 2.',
    boostText: 'Retreat 2, then Strike.',
    hooks: {
      beforeInteractiveMove: { kind: 'self_retreat', min: 1, max: 2 },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'kitana_throat_slice', name: 'Throat Slice', type: 'special', owner: 'kitana',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before: Advance 2. Ignore Armor.\nAfter: Retreat 2.',
    boostText: '[+] +2 POW, +1 SPD.',
    hooks: {
      ignoreArmor: true,
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2, spd: 1 } },
  },
  {
    key: 'kitana_edenian_razors', name: 'Edenian Razors', type: 'special', owner: 'kitana',
    range: [1, 3], pow: 3, spd: 3, arm: 1, grd: 4,
    text: 'Hit: Push 2.\nAfter: Retreat 1.',
    boostText: '[+] +1 ARM, +2 GRD. After: Retreat 1.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { arm: 1, grd: 2 }, afterRetreat: 1 },
  },
  {
    key: 'kitana_fan_nado', name: 'Fan-Nado', type: 'ultra', owner: 'kitana', gaugeCost: 2,
    range: [2, 5], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Push 2. Gain Advantage.',
    boostText: 'Retreat 2. Draw 1.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Fan-Nado');
      },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'kitana_royal_storm', name: 'Royal Storm', type: 'ultra', owner: 'kitana', gaugeCost: 3,
    range: [3, 6], pow: 7, spd: 4, arm: 0, grd: 0,
    text: 'Ignore Guard.\nHit: Push 3.',
    boostText: '[+] +2 POW, +0~1 RNG.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 2 }, rangeMaxBonus: 1 },
  },
  {
    key: 'kitana_royal_decapitation', name: 'Royal Decapitation', type: 'fatality', owner: 'kitana',
    copies: 1, isFatality: true, fatalityThreshold: 6, gaugeCost: 2,
    range: [2, 4], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'FINISH HIM! (Unlock when Exceeded and opponent is at 6 or less Life. Initiate only.)\nHit: If this deals damage, you win the game.\nCleanup: Remove this card from the game.',
    boostText: 'Fatality: Cannot be played as a Boost, spent for Force, or discarded.',
    hooks: {
      winIfDealsDamage: true,
    },
  },
];

// === MAI NATSUME (owner: 'mai') — Custom BlazBlue Season Fighter ===
// Agile Variable-Arts lancer wielding the spear Gallia Sphyra.
// Excels at exact Range 2–3 spear-tip spacing, slides into her sweet spot mid-Strike
// with Tsukihana and Suzuran, and controls micro-spacing with Overdrive and Exceed Push/Pull.
const MAI = [
  {
    key: 'mai_outseal', name: 'Outseal', type: 'special', owner: 'mai',
    range: [2, 4], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Push 1.\nAfter: Retreat 1.',
    boostText: '[+] +1 SPD, +0~1 RNG.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1 }, rangeMaxBonus: 1 },
  },
  {
    key: 'mai_suzuran', name: 'Suzuran', type: 'special', owner: 'mai',
    range: [2, 3], pow: 4, spd: 5, arm: 0, grd: 2,
    text: 'Before: Close up to 1.\nHit: Gain Advantage.',
    boostText: 'Move up to 2, then Strike.',
    hooks: {
      beforeInteractiveMove: { kind: 'self_close', min: 0, max: 1 },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Suzuran'); },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      choice: { kind: 'self_move_up_to', max: 2 },
      resolve(ctx) {
        const steps = (ctx.advanceSteps != null) ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 1;
        const dir = ctx.moveDirection || 'advance';
        if (steps > 0) {
          if (dir === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
          else ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
        }
      },
    },
  },
  {
    key: 'mai_gallia_sphyra', name: 'Gallia Sphyra', type: 'special', owner: 'mai',
    range: [2, 5], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Ignore Armor.\nHit: Pull 2. Draw 1.',
    boostText: '[+] +1 POW, +0~1 RNG.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 2);
        ctx.engine.draw(ctx.attacker, 1);
      },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1 }, rangeMaxBonus: 1 },
  },
  {
    key: 'mai_tsukihana', name: 'Tsukihana', type: 'special', owner: 'mai',
    range: [1, 3], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Before: You may Retreat 1.\nHit: Push 1.',
    boostText: '[+] +1 POW, +1 SPD.',
    hooks: {
      optionalRetreat: 1,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, spd: 1 } },
  },
  {
    key: 'mai_kagetsu', name: 'Kagetsu', type: 'special', owner: 'mai',
    range: [1, 2], pow: 4, spd: 3, arm: 1, grd: 3,
    text: 'Hit: Push 2.\nAfter: Retreat 1.',
    boostText: '[+] +2 ARM, +1 GRD.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { arm: 2, grd: 1 } },
  },
  {
    key: 'mai_shikizakura', name: 'Shikizakura', type: 'ultra', owner: 'mai', gaugeCost: 2,
    range: [2, 4], pow: 5, spd: 4, arm: 0, grd: 2,
    text: 'Ignore Guard.\nHit: Push 2. Gain Advantage.',
    boostText: 'Move up to 2. Draw 1.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Shikizakura');
      },
    },
    boost: {
      force: 0, continuous: false,
      choice: { kind: 'self_move_up_to', max: 2 },
      resolve(ctx) {
        const steps = (ctx.advanceSteps != null) ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 1;
        const dir = ctx.moveDirection || 'advance';
        if (steps > 0) {
          if (dir === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
          else ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
        }
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'mai_senhime', name: 'Senhime', type: 'ultra', owner: 'mai', gaugeCost: 3,
    range: [1, 4], pow: 7, spd: 5, arm: 1, grd: 3,
    text: 'Before: Close 1. Ignore Armor.\nHit: Push 2.',
    boostText: '[+] +2 POW, +1 SPD.',
    hooks: {
      ignoreArmor: true,
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 2, spd: 1 } },
  },
  {
    key: 'mai_himeyuri', name: 'Himeyuri', type: 'ultra', owner: 'mai', gaugeCost: 4,
    isAstral: true, copies: 1,
    range: [2, 4], pow: 9, spd: 5, arm: 0, grd: 2,
    text: 'Ignore Armor.\nHit: Push 3.',
    boostText: 'Move up to 2. Draw 2. Seal this card and take another action.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    boost: {
      force: 0, continuous: false, bonusAction: true, sealAfterUse: true,
      choice: { kind: 'self_move_up_to', max: 2 },
      resolve(ctx) {
        const steps = (ctx.advanceSteps != null) ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 1;
        const dir = ctx.moveDirection || 'advance';
        if (steps > 0) {
          if (dir === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
          else ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
        }
        ctx.engine.draw(ctx.player, 2);
      },
    },
  },
];

// === URIEN (owner: 'urien') — Custom Street Fighter Season Fighter ===
// Illuminati vice-president and Aegis Reflector setup bruiser.
// Plants sustained Continuous Boosts that turn every Push or Pull into extra mirror-bounce
// Life Loss, locks foes inside Aegis Reflector, and crushes defenses with Chariot Tackle.
const URIEN = [
  {
    key: 'urien_metallic_sphere', name: 'Metallic Sphere', type: 'special', owner: 'urien',
    range: [2, 5], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Push 1.',
    criticalText: '+1 POW, +1 SPD.',
    boostText: '[+] +0~1 RNG, +1 SPD.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    critical: { statMods: { pow: 1, spd: 1 } },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { spd: 1 } },
  },
  {
    key: 'urien_chariot_tackle', name: 'Chariot Tackle', type: 'special', owner: 'urien',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 1,
    text: 'Before: Close 2.\nHit: Push 2.',
    criticalText: 'Ignore Guard.',
    boostText: 'Close 2, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    critical: { ignoreGuard: true },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'urien_dangerous_headbutt', name: 'Dangerous Headbutt', type: 'special', owner: 'urien',
    range: [1, 2], pow: 3, spd: 4, arm: 0, grd: 3,
    text: 'Hit: Push 2. Gain Advantage.',
    criticalText: '+2 POW.',
    boostText: '[+] +1 ARM, +2 GRD. Sustain: If you were not Stunned.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Dangerous Headbutt');
      },
    },
    critical: { statMods: { pow: 2 } },
    boost: { force: 1, continuous: true, statMods: { arm: 1, grd: 2 }, sustainIfNotStunned: true },
  },
  {
    key: 'urien_violence_knee_drop', name: 'Violence Knee Drop', type: 'special', owner: 'urien',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 1,
    text: 'Before: Advance 1 or 2. Ignore Armor.\nHit: Push 1.',
    criticalText: '+1 POW, +1 SPD.',
    boostText: 'Push 1. Draw 1.',
    hooks: {
      ignoreArmor: true,
      beforeInteractiveMove: { kind: 'self_advance', min: 1, max: 2 },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    critical: { statMods: { pow: 1, spd: 1 } },
    boost: {
      force: 0, continuous: false, nowDraw: 1,
      resolve(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 1); },
    },
  },
  {
    key: 'urien_temporal_thunder', name: 'Temporal Thunder', type: 'special', owner: 'urien',
    range: [2, 4], pow: 4, spd: 3, arm: 1, grd: 2,
    text: 'Hit: Pull 2.',
    criticalText: 'Ignore Armor.',
    boostText: 'Draw 1. Add the top card of your deck to your Gauge.',
    hooks: {
      hit(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 2); },
    },
    critical: { ignoreArmor: true },
    boost: {
      force: 1, continuous: false,
      resolve(ctx) {
        ctx.engine.draw(ctx.player, 1);
        ctx.engine.addTopDeckToGauge(ctx.player, 'Temporal Thunder');
      },
    },
  },
  {
    key: 'urien_aegis_reflector', name: 'Aegis Reflector', type: 'ultra', owner: 'urien', gaugeCost: 2,
    range: [1, 3], pow: 5, spd: 4, arm: 1, grd: 4,
    text: 'Opponent cannot move during this Strike.\nHit: Push 2. Gain Advantage.',
    boostText: '[+] Opponent cannot move during this Strike. +1 ARM. Sustain: If you were not Stunned.',
    hooks: {
      opponentCannotMoveDuringStrike: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Aegis Reflector');
      },
    },
    boost: { force: 1, continuous: true, opponentCannotMove: true, statMods: { arm: 1 }, sustainIfNotStunned: true },
  },
  {
    key: 'urien_tyrant_slaughter', name: 'Tyrant Slaughter', type: 'ultra', owner: 'urien', gaugeCost: 4,
    range: [1, 2], pow: 6, spd: 4, arm: 0, grd: 2,
    text: 'Before: Close 2. Ignore Guard.\nHit: Push 3.',
    boostText: 'Close 2. Draw 1.',
    hooks: {
      ignoreGuard: true,
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.closeSelf(ctx.player, ctx.opponent, 2);
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
];

// === RACHEL ALUCARD (owner: 'rachel') — Custom BlazBlue Season Fighter ===
// Aristocratic vampire mistress of Silpheed wind and lightning-rod traps.
// Repositions the opponent every turn with Silpheed Wind (Push 1 or Pull 1), shocks foes
// inside Range 2–4 with sustained Tiny Lobelia traps, and traps movement with George XIII.
const RACHEL = [
  {
    key: 'rachel_tiny_lobelia', name: 'Tiny Lobelia', type: 'special', owner: 'rachel',
    range: [2, 5], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Push 1.',
    boostText: '[+] End of Strike: If the opponent is at Range 2-4, they lose 1 Life. Sustain: If you were not Stunned.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: {
      force: 1, continuous: true,
      onEndOfStrikeMinRange: 2, onEndOfStrikeMaxRange: 4, onEndOfStrikeLifeLoss: 1,
      sustainIfNotStunned: true,
      onEndOfStrike(engine, owner, opp) {
        const d = engine.range(owner, opp);
        if (d >= 2 && d <= 4 && opp.life > 0 && !engine.gameOver) {
          engine.loseLife(opp, 1, 'Tiny Lobelia');
        }
      },
    },
  },
  {
    key: 'rachel_george_xiii', name: 'George XIII', type: 'special', owner: 'rachel',
    range: [2, 4], pow: 4, spd: 3, arm: 1, grd: 3,
    text: 'Opponent cannot move during this Strike.\nHit: Push 1.',
    boostText: '[+] Opponent cannot move during this Strike.',
    hooks: {
      opponentCannotMoveDuringStrike: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, opponentCannotMove: true },
  },
  {
    key: 'rachel_sword_iris', name: 'Sword Iris', type: 'special', owner: 'rachel',
    range: [2, 5], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Ignore Armor.\nHit: Push 1.',
    boostText: 'Push 1. Draw 1.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: {
      force: 0, continuous: false, nowDraw: 1,
      resolve(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 1); },
    },
  },
  {
    key: 'rachel_impish_gypsophila', name: 'Impish Gypsophila', type: 'special', owner: 'rachel',
    range: [1, 3], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Push 2. Gain Advantage.',
    boostText: 'Retreat 1, then Strike.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Impish Gypsophila');
      },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1); },
    },
  },
  {
    key: 'rachel_pumpkin', name: 'Pumpkin', type: 'special', owner: 'rachel',
    range: [2, 4], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Pull 2. Draw 1.',
    boostText: '[+] +1 POW, +1 SPD.',
    hooks: {
      hit(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 2);
        ctx.engine.draw(ctx.attacker, 1);
      },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, spd: 1 } },
  },
  {
    key: 'rachel_baden_baden_lily', name: 'Baden-Baden Lily', type: 'ultra', owner: 'rachel', gaugeCost: 2,
    range: [2, 5], pow: 5, spd: 4, arm: 0, grd: 2,
    text: 'Ignore Guard.\nHit: Push 2. Gain Advantage.',
    boostText: 'Push 2. Draw 1.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Baden-Baden Lily');
      },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.pushAway(ctx.opponent, ctx.player, 2);
        ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'rachel_tempest_dahlia', name: 'Tempest Dahlia', type: 'ultra', owner: 'rachel', gaugeCost: 3,
    range: [2, 6], pow: 6, spd: 4, arm: 0, grd: 2,
    text: 'Ignore Armor.\nHit: Push 3.',
    boostText: '[+] +2 POW, +1 SPD.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 2, spd: 1 } },
  },
  {
    key: 'rachel_clownish_calendula', name: 'Clownish Calendula', type: 'ultra', owner: 'rachel', gaugeCost: 4,
    isAstral: true, copies: 1,
    range: [2, 5], pow: 8, spd: 4, arm: 0, grd: 2,
    text: 'Ignore Armor.\nHit: Push 4.',
    boostText: 'Push 2. Draw 2. Seal this card and take another action.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 4); },
    },
    boost: {
      force: 0, continuous: false, bonusAction: true, sealAfterUse: true,
      resolve(ctx) {
        ctx.engine.pushAway(ctx.opponent, ctx.player, 2);
        ctx.engine.draw(ctx.player, 2);
      },
    },
  },
];

// ============================================================
// GOLDEN AXE — STANDALONE CORE RULES QUARTET
// ============================================================

// === AX BATTLER (owner: 'axbattler') === GOLDEN AXE v2
const AX_BATTLER = [
  {
    key: 'ax_broadsword_slash', name: 'Broadsword Slash', type: 'special', owner: 'axbattler',
    range: [2, 3], pow: 4, spd: 4, arm: 0, grd: 3,
    text: 'Hit: Push 1.',
    boostText: '[+] +1 POW, +1 SPD.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, spd: 1 } },
  },
  {
    key: 'ax_flying_tackle', name: 'Flying Tackle', type: 'special', owner: 'axbattler',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 1,
    text: 'Before: Close 2.\nHit: Push 1.',
    boostText: 'Advance 1 or Retreat 1. Draw 1.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: {
      force: 0, continuous: false, nowDraw: 1, choice: { kind: 'direction', amount: 1 },
      resolve(ctx) {
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true);
      },
    },
  },
  {
    key: 'ax_chicken_leg_bizarrian', name: 'Chicken Leg Bizarrian', type: 'special', owner: 'axbattler',
    range: [1, 3], pow: 5, spd: 3, arm: 1, grd: 3,
    text: 'Before: Close 1.\nHit: Push 2.',
    boostText: '[+] Now: Retreat 2. +1 POW.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: true, statMods: { pow: 1 },
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'ax_earth_tremor', name: 'Earth Tremor', type: 'special', owner: 'axbattler',
    range: [2, 4], pow: 4, spd: 4, arm: 0, grd: 1,
    text: 'Ignore Armor.\nHit: Push 1.',
    boostText: '[+] +0~1 RNG, +1 SPD.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { spd: 1 } },
  },
  {
    key: 'ax_barbarian_parry', name: 'Barbarian Parry', type: 'special', owner: 'axbattler',
    range: [1, 3], pow: 4, spd: 3, arm: 1, grd: 4,
    text: 'If the opponent initiated, +2 SPD.\nHit: Push 1.',
    boostText: 'Retreat 1. Add this card to your Gauge.',
    hooks: {
      spdBonusIfDefending: 2,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: {
      force: 0, continuous: false, toGaugeInstead: true,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1); },
    },
  },
  {
    key: 'ax_volcano_eruption', name: 'Volcano Eruption', type: 'ultra', owner: 'axbattler', gaugeCost: 2,
    range: [2, 4], pow: 6, spd: 4, arm: 0, grd: 3,
    text: 'Hit: Push 2.',
    boostText: 'Push 2. Draw 1.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: false, nowDraw: 1,
      resolve(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 2); },
    },
  },
  {
    key: 'ax_earthshaker', name: 'Earthshaker', type: 'ultra', owner: 'axbattler', gaugeCost: 3,
    range: [1, 3], pow: 6, spd: 4, arm: 1, grd: 4,
    text: 'Ignore Guard.\nHit: Push 2.',
    boostText: '[+] +2 POW, +2 SPD.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2, spd: 2 } },
  },
];

// === TYRIS FLARE (owner: 'tyris') === GOLDEN AXE v2
const TYRIS = [
  {
    key: 'tyris_amazon_saber', name: 'Amazon Saber', type: 'special', owner: 'tyris',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 1,
    text: 'Before: Close 1.\nHit: Gain Advantage.',
    boostText: '[+] +1 POW. Sustain: If you were not Stunned.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Amazon Saber'); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 1 }, sustainIfNotStunned: true },
  },
  {
    key: 'tyris_red_dragon_mount', name: 'Red Dragon Mount', type: 'special', owner: 'tyris',
    range: [1, 3], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Before: Advance 2.\nHit: Push 1.',
    boostText: '[+] Now: Advance 2 or Retreat 2. +1 POW.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        if (before !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: {
      force: 0, continuous: true, statMods: { pow: 1 }, choice: { kind: 'direction', amount: 2 },
      resolve(ctx) {
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true);
      },
    },
  },
  {
    key: 'tyris_ember_bolt', name: 'Ember Bolt', type: 'special', owner: 'tyris',
    range: [2, 5], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Push 1.',
    boostText: '[+] +0~1 RNG, +1 POW. Sustain: If you were not Stunned.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 1, continuous: true, rangeMaxBonus: 1, statMods: { pow: 1 }, sustainIfNotStunned: true },
  },
  {
    key: 'tyris_flame_ward', name: 'Flame Ward', type: 'special', owner: 'tyris',
    range: [1, 3], pow: 4, spd: 3, arm: 1, grd: 4,
    text: 'Hit: Draw 1.',
    boostText: '[+] +1 ARM, +2 GRD. Sustain: If you were not Stunned.',
    hooks: {
      hit(ctx) { ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: { force: 1, continuous: true, statMods: { arm: 1, grd: 2 }, sustainIfNotStunned: true },
  },
  {
    key: 'tyris_magic_potion', name: 'Magic Potion', type: 'special', owner: 'tyris',
    range: [2, 4], pow: 4, spd: 3, arm: 0, grd: 3,
    text: 'Ignore Armor.\nHit: Add the top card of your deck to your Gauge.',
    boostText: '[+] +1 SPD, +2 GRD. At the start of your next turn, add this to your Gauge.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.addTopDeckToGauge(ctx.attacker, 'Magic Potion'); },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1, grd: 2 }, expireToGaugeAtStartOfNextTurn: true },
  },
  {
    key: 'tyris_fire_pillars', name: 'Fire Pillars', type: 'ultra', owner: 'tyris', gaugeCost: 2,
    range: [2, 4], pow: 6, spd: 4, arm: 0, grd: 3,
    text: 'Hit: Push 2.',
    boostText: '[+] Now: Draw 1. +1 POW, +1 SPD.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 0, continuous: true, nowDraw: 1, statMods: { pow: 1, spd: 1 } },
  },
  {
    key: 'tyris_dragons_breath', name: "Dragon's Breath", type: 'ultra', owner: 'tyris', gaugeCost: 4,
    range: [1, 5], pow: 8, spd: 4, arm: 0, grd: 4,
    text: 'Ignore Guard.\nHit: Push 3.',
    boostText: '[+] +3 POW.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 3 } },
  },
];

// === GILIUS THUNDERHEAD (owner: 'gilius') === GOLDEN AXE v2
const GILIUS = [
  {
    key: 'gilius_battle_axe_cleave', name: 'Battle-Axe Cleave', type: 'special', owner: 'gilius',
    range: [1, 2], pow: 4, spd: 2, arm: 1, grd: 5,
    text: 'You cannot be Pushed or Pulled.',
    boostText: '[+] +2 ARM, +1 GRD.',
    hooks: { movementImmune: true },
    boost: { force: 0, continuous: true, statMods: { arm: 2, grd: 1 } },
  },
  {
    key: 'gilius_dwarven_headbutt', name: 'Dwarven Headbutt', type: 'special', owner: 'gilius',
    range: [1, 1], pow: 4, spd: 4, arm: 1, grd: 3,
    text: 'Before: Close 2.\nHit: Push 1.',
    boostText: 'Close 2, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: false, nowClose: 2, triggersStrike: true },
  },
  {
    key: 'gilius_iron_beard_overhead', name: 'Iron-Beard Overhead', type: 'special', owner: 'gilius',
    range: [1, 2], pow: 4, spd: 3, arm: 0, grd: 4,
    text: 'Ignore Armor.\nHit: Push 1.',
    boostText: '[+] +1 POW, +2 GRD.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, grd: 2 } },
  },
  {
    key: 'gilius_dwarven_tackle', name: 'Dwarven Tackle', type: 'special', owner: 'gilius',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 3,
    text: 'Before: Advance 1.\nHit: Gain Advantage.',
    boostText: '[+] +1 SPD, +2 GRD.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 1, true);
        if (before !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Dwarven Tackle'); },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1, grd: 2 } },
  },
  {
    key: 'gilius_storm_brace', name: 'Storm Brace', type: 'special', owner: 'gilius',
    range: [1, 3], pow: 3, spd: 2, arm: 2, grd: 4,
    text: 'Hit: Draw 1.',
    boostText: '[+] +2 ARM. If you were hit this Strike, add this to your Gauge.',
    hooks: {
      hit(ctx) { ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { arm: 2 }, toGaugeIfWasHitThisStrike: true },
  },
  {
    key: 'gilius_thunder_bolt', name: 'Thunder Bolt', type: 'ultra', owner: 'gilius', gaugeCost: 1,
    range: [1, 4], pow: 4, spd: 4, arm: 0, grd: 4,
    text: 'Hit: Push 1. Gain Advantage.',
    boostText: '[+] +1 POW, +1 ARM, +2 GRD.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        ctx.engine.grantAdvantage(ctx.attacker, 'Thunder Bolt');
      },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, arm: 1, grd: 2 } },
  },
  {
    key: 'gilius_thunderheads_wrath', name: "Thunderhead's Wrath", type: 'ultra', owner: 'gilius', gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 3, arm: 2, grd: 5,
    text: 'Ignore Guard.\nHit: Push 1.',
    boostText: '[+] +2 POW, +2 ARM.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2, arm: 2 } },
  },
];

// === DEATH ADDER (owner: 'deathadder') === GOLDEN AXE v2
const DEATH_ADDER = [
  {
    key: 'deathadder_golden_axe_overhead', name: 'Golden Axe Overhead', type: 'special', owner: 'deathadder',
    range: [1, 2], pow: 6, spd: 2, arm: 1, grd: 4,
    text: 'Hit: Pull 1 (not past you).',
    boostText: '[+] +1 POW, +1 ARM.',
    hooks: {
      hit(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, arm: 1 } },
  },
  {
    key: 'deathadder_tyrants_choke_slam', name: "Tyrant's Choke Slam", type: 'special', owner: 'deathadder',
    range: [1, 1], pow: 5, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Gain Advantage.',
    boostText: 'Pull 2 (not past you). Draw 1.',
    hooks: {
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, "Tyrant's Choke Slam"); },
    },
    boost: {
      force: 0, continuous: false, nowDraw: 1,
      resolve(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.opponent, ctx.player, 2); },
    },
  },
  {
    key: 'deathadder_axe_shoulder_charge', name: 'Axe Shoulder Charge', type: 'special', owner: 'deathadder',
    range: [1, 2], pow: 4, spd: 3, arm: 2, grd: 4,
    text: 'Before: Close 2.',
    boostText: '[+] Now: Close 1. +1 ARM, +2 GRD.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 0, continuous: true, nowClose: 1, statMods: { arm: 1, grd: 2 } },
  },
  {
    key: 'deathadder_golden_axe_shockwave', name: 'Golden Axe Shockwave', type: 'special', owner: 'deathadder',
    range: [2, 5], pow: 4, spd: 3, arm: 0, grd: 2,
    text: 'Hit: Pull 2 (not past you).',
    boostText: '[+] Now: Pull 1 (not past you). +1 POW.',
    hooks: {
      hit(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: true, statMods: { pow: 1 },
      resolve(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.opponent, ctx.player, 1); },
    },
  },
  {
    key: 'deathadder_iron_march', name: 'Iron March', type: 'special', owner: 'deathadder',
    range: [1, 2], pow: 5, spd: 2, arm: 1, grd: 5,
    text: 'Before: Close 2. You cannot be Pushed or Pulled.',
    boostText: 'Close 1. Add this card to your Gauge.',
    hooks: {
      movementImmune: true,
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 0, continuous: false, toGaugeInstead: true, nowClose: 1 },
  },
  {
    key: 'deathadder_crushing_judgment', name: 'Crushing Judgment', type: 'ultra', owner: 'deathadder', gaugeCost: 2,
    range: [1, 2], pow: 7, spd: 3, arm: 1, grd: 5,
    text: 'Before: Close 2.\nHit: Pull 1 (not past you).',
    boostText: 'Close 2, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 1, continuous: false, nowClose: 2, triggersStrike: true },
  },
  {
    key: 'deathadder_wrath_of_the_golden_axe', name: 'Wrath of the Golden Axe', type: 'ultra', owner: 'deathadder', gaugeCost: 4,
    range: [1, 1], pow: 9, spd: 2, arm: 2, grd: 6,
    text: 'Ignore Guard.',
    boostText: '[+] +3 POW, +1 ARM.',
    hooks: { ignoreGuard: true },
    boost: { force: 1, continuous: true, statMods: { pow: 3, arm: 1 } },
  },
];

// ============================================================
// FINAL FIGHT — 10 STANDALONE CORE RULES FIGHTERS
// ============================================================

// === MIKE HAGGAR (owner: 'haggar') ===
const HAGGAR = [
  {
    key: 'haggar_double_lariat', name: 'Double Lariat', type: 'special', owner: 'haggar',
    range: [1, 1], pow: 4, spd: 5, arm: 1, grd: 3,
    text: 'At set time, you may lose 2 Life for +2 ARM and Stun Immunity.\nIf the opponent initiated, +2 SPD.',
    boostText: '[+] +1 POW, +1 ARM.',
    hooks: { spdBonusIfDefending: 2 },
    setTimeOption: {
      text: 'Lose 2 Life for +2 ARM & Stun Immunity',
      cost: { life: 2 },
      available(_engine, player) {
        return !!(player && player.life > 2);
      },
      apply(engine, player) {
        player.strikeState.setOptionStatMods = {
          ...(player.strikeState.setOptionStatMods || {}),
          arm: ((player.strikeState.setOptionStatMods && player.strikeState.setOptionStatMods.arm) || 0) + 2,
        };
        player.strikeState.setOptionStunImmune = true;
        engine.logMsg(`${player.name} spins up Double Lariat (+2 ARM, Stun Immunity).`, 'armor', player.id);
      },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, arm: 1 } },
  },
  {
    key: 'haggar_giant_haggar_press', name: 'Giant Haggar Press', type: 'special', owner: 'haggar',
    range: [1, 2], pow: 5, spd: 3, arm: 1, grd: 4,
    text: 'Before: Close 2.\nHit: Move opponent 2.',
    boostText: '[+] Now: Close 2. +1 POW.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      interactiveHit: 'grasp_move', moveMin: 2, moveMax: 2,
    },
    boost: { force: 0, continuous: true, nowClose: 2, statMods: { pow: 1 } },
  },
  {
    key: 'haggar_violent_axe', name: 'Violent Axe', type: 'special', owner: 'haggar',
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 3,
    text: 'Ignore Armor.\nHit: Push 2.',
    boostText: '[+] +1 POW, +1 SPD.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, spd: 1 } },
  },
  {
    key: 'haggar_backbreaker', name: 'Backbreaker', type: 'special', owner: 'haggar',
    range: [1, 1], pow: 5, spd: 3, arm: 0, grd: 2,
    text: 'Hit: Push 1. Gain Advantage.',
    boostText: 'Pull 2 (not past you).',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        ctx.engine.grantAdvantage(ctx.attacker, 'Backbreaker');
      },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.opponent, ctx.player, 2); },
    },
  },
  {
    key: 'haggar_mega_crash', name: 'Mega Crash', type: 'special', owner: 'haggar',
    range: [1, 2], pow: 3, spd: 6, arm: 1, grd: 2,
    text: 'Before: Lose 1 Life.\nHit: Push 2.',
    boostText: 'Lose 1 Life. Retreat up to 3. Draw 1.',
    hooks: {
      before(ctx) { ctx.engine.loseLife(ctx.attacker, 1, 'Mega Crash'); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: false, nowDraw: 1,
      choice: { kind: 'self_retreat', min: 0, max: 3 },
      resolve(ctx) {
        ctx.engine.loseLife(ctx.player, 1, 'Mega Crash boost');
        const st = ctx.advanceSteps != null ? Math.max(0, Math.min(3, ctx.advanceSteps)) : 0;
        if (st > 0) ctx.engine.retreatSelf(ctx.player, ctx.opponent, st);
      },
    },
  },
  {
    key: 'haggar_spinning_piledriver', name: 'Spinning Piledriver', type: 'ultra', owner: 'haggar', gaugeCost: 2,
    range: [1, 2], pow: 6, spd: 4, arm: 1, grd: 4,
    text: 'Before: Close 1.\nHit: Advance 1 (may move past) and Push 2.',
    boostText: 'Close 2, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      hit(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 1, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    boost: { force: 1, continuous: false, nowClose: 2, triggersStrike: true },
  },
  {
    key: 'haggar_final_haggar_buster', name: 'Final Haggar Buster', type: 'ultra', owner: 'haggar', gaugeCost: 3,
    range: [1, 1], pow: 8, spd: 3, arm: 1, grd: 5,
    text: 'Ignore Guard.\nHit: Push 2.',
    boostText: '[+] +3 POW, +1 GRD.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 3, grd: 1 } },
  },
];

// === CODY TRAVERS (owner: 'cody') ===
const CODY = [
  {
    key: 'cody_rock_toss', name: 'Rock Toss', type: 'special', owner: 'cody',
    range: [2, 5], pow: 3, spd: 4, arm: 0, grd: 1,
    text: 'Hit: Push 1.',
    boostText: '[+] +0~1 RNG, +1 POW.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { pow: 1 } },
  },
  {
    key: 'cody_criminal_upper', name: 'Criminal Upper', type: 'special', owner: 'cody',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 2,
    text: 'If the opponent initiated, +2 SPD.',
    boostText: '[+] Now: Close 1. +1 SPD.',
    hooks: { spdBonusIfDefending: 2 },
    boost: { force: 0, continuous: true, nowClose: 1, statMods: { spd: 1 } },
  },
  {
    key: 'cody_ruffian_kick', name: 'Ruffian Kick', type: 'special', owner: 'cody',
    range: [1, 3], pow: 5, spd: 3, arm: 0, grd: 3,
    text: 'Before: Advance 1.\nHit: Push 2.',
    boostText: '[+] Now: Advance 1. +1 POW.',
    hooks: {
      before(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 1, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: true, statMods: { pow: 1 },
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true); },
    },
  },
  {
    key: 'cody_bad_spray', name: 'Bad Spray', type: 'special', owner: 'cody',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 3,
    text: 'Ignore Armor.\nHit: Opponent discards 1 card at random.',
    boostText: '[+] +1 SPD, +2 GRD.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1, grd: 2 } },
  },
  {
    key: 'cody_combat_knife', name: 'Combat Knife', type: 'special', owner: 'cody',
    range: [1, 3], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Draw 1.',
    boostText: '[+] +1 POW, +1 GRD.',
    hooks: {
      hit(ctx) { ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, grd: 1 } },
  },
  {
    key: 'cody_dead_end_irony', name: 'Dead End Irony', type: 'ultra', owner: 'cody', gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 5, arm: 0, grd: 3,
    text: 'Before: Close 2.\nHit: Gain Advantage.',
    boostText: 'Move 1, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Dead End Irony'); },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      choice: { kind: 'direction', amount: 1 },
      resolve(ctx) {
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true);
      },
    },
  },
  {
    key: 'cody_final_destruction', name: 'Final Destruction', type: 'ultra', owner: 'cody', gaugeCost: 3,
    range: [1, 3], pow: 6, spd: 4, arm: 1, grd: 4,
    text: 'Ignore Guard.\nHit: Push 2.',
    boostText: '[+] +2 POW, +2 SPD.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2, spd: 2 } },
  },
];

// === GUY (owner: 'guy') ===
const GUY = [
  {
    key: 'guy_bushin_flip', name: 'Bushin Flip', type: 'special', owner: 'guy',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 1,
    text: 'Before: Advance 3 (may move past).',
    boostText: 'Advance up to 2. Draw 1.',
    hooks: {
      before(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
    },
    boost: {
      force: 0, continuous: false, nowDraw: 1,
      choice: { kind: 'self_advance', min: 0, max: 2 },
      resolve(ctx) {
        const st = ctx.advanceSteps != null ? Math.max(0, Math.min(2, ctx.advanceSteps)) : 0;
        if (st > 0) ctx.engine.advanceSelf(ctx.player, ctx.opponent, st, true);
      },
    },
  },
  {
    key: 'guy_hayagake', name: 'Hayagake', type: 'special', owner: 'guy',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Before: Close 2.\nHit: Gain Advantage.',
    boostText: 'Close 1, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Hayagake'); },
    },
    boost: { force: 0, continuous: false, nowClose: 1, triggersStrike: true },
  },
  {
    key: 'guy_hozanto', name: 'Hozanto', type: 'special', owner: 'guy',
    range: [1, 2], pow: 5, spd: 3, arm: 0, grd: 3,
    text: 'Ignore Armor.\nHit: Push 1.',
    boostText: '[+] +1 POW, +1 SPD.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, spd: 1 } },
  },
  {
    key: 'guy_bushin_izuna_otoshi', name: 'Bushin Izuna Otoshi', type: 'special', owner: 'guy',
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 2,
    text: 'Hit: Advance 1 (may move past) and draw 1.',
    boostText: '[+] +1 POW. Hit: Gain Advantage.',
    hooks: {
      hit(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 1, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
        ctx.engine.draw(ctx.attacker, 1);
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { pow: 1 },
      onHit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Bushin Izuna Otoshi'); },
    },
  },
  {
    key: 'guy_tornado_sweep', name: 'Tornado Sweep', type: 'special', owner: 'guy',
    range: [1, 2], pow: 3, spd: 6, arm: 0, grd: 1,
    text: 'If you moved past the opponent this Strike, +2 POW.',
    boostText: '[+] +1 SPD. Hit: Draw 1.',
    hooks: { bonusIfSideSwapped: { pow: 2 } },
    boost: {
      force: 0, continuous: true, statMods: { spd: 1 },
      onHit(ctx) { ctx.engine.draw(ctx.attacker, 1); },
    },
  },
  {
    key: 'guy_bushin_gokusaiken', name: 'Bushin Gokusaiken', type: 'ultra', owner: 'guy', gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 5, arm: 0, grd: 3,
    text: 'Before: Advance 2.\nHit: Draw 1. Gain Advantage.',
    boostText: 'Advance 2 (may move past), then Strike.',
    hooks: {
      before(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
      hit(ctx) {
        ctx.engine.draw(ctx.attacker, 1);
        ctx.engine.grantAdvantage(ctx.attacker, 'Bushin Gokusaiken');
      },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true); },
    },
  },
  {
    key: 'guy_bushin_hasoken', name: 'Bushin Hasoken', type: 'ultra', owner: 'guy', gaugeCost: 3,
    range: [1, 2], pow: 6, spd: 5, arm: 0, grd: 3,
    text: 'Before: Close 1. Ignore Guard.',
    boostText: '[+] +2 POW, +2 SPD.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      ignoreGuard: true,
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2, spd: 2 } },
  },
];

// === MAKI GENRYUSAI (owner: 'maki') ===
const MAKI = [
  {
    key: 'maki_genko', name: 'Genko', type: 'special', owner: 'maki',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 1,
    text: 'Before: Advance 2 (may move past).\nHit: Push 1.',
    boostText: '[+] Now: Advance 1. +1 SPD.',
    hooks: {
      before(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: {
      force: 0, continuous: true, statMods: { spd: 1 },
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true); },
    },
  },
  {
    key: 'maki_reppukyaku', name: 'Reppukyaku', type: 'special', owner: 'maki',
    range: [1, 2], pow: 3, spd: 6, arm: 0, grd: 0,
    text: 'Before: Close 1.\nHit: Retreat 2.',
    boostText: '[+] +1 SPD. After: Retreat 2.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      hit(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1 }, afterRetreat: 2 },
  },
  {
    key: 'maki_tengu_daoshi', name: 'Tengu Daoshi', type: 'special', owner: 'maki',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Move opponent 2 (Push or Pull).',
    boostText: 'Push or Pull 1.',
    hooks: { interactiveHit: 'grasp_move', moveMin: 2, moveMax: 2 },
    boost: {
      force: 0, continuous: false, choice: { kind: 'push_pull', amount: 1 },
      resolve(ctx) {
        if (ctx.pushPullDirection === 'pull') ctx.engine.pushToward(ctx.opponent, ctx.player, 1);
        else ctx.engine.pushAway(ctx.opponent, ctx.player, 1);
      },
    },
  },
  {
    key: 'maki_hassoukyaku', name: 'Hassoukyaku', type: 'special', owner: 'maki',
    range: [2, 3], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Ignore Armor.\nAfter: Retreat 1.',
    boostText: '[+] +0~1 RNG, +1 SPD.',
    hooks: {
      ignoreArmor: true,
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { spd: 1 } },
  },
  {
    key: 'maki_tonfa_spin', name: 'Tonfa Spin', type: 'special', owner: 'maki',
    range: [1, 3], pow: 3, spd: 5, arm: 0, grd: 2,
    text: 'If the opponent initiated, +2 SPD.',
    boostText: 'Retreat 1. Add this card to your Gauge.',
    hooks: { spdBonusIfDefending: 2 },
    boost: {
      force: 0, continuous: false, toGaugeInstead: true,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1); },
    },
  },
  {
    key: 'maki_bushin_gouraiha', name: 'Bushin Gouraiha', type: 'ultra', owner: 'maki', gaugeCost: 2,
    range: [1, 3], pow: 5, spd: 5, arm: 0, grd: 2,
    text: 'Before: Advance 2.\nHit: Push 2.',
    boostText: '[+] Now: Draw 1. +1 POW, +1 SPD.',
    hooks: {
      before(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 0, continuous: true, nowDraw: 1, statMods: { pow: 1, spd: 1 } },
  },
  {
    key: 'maki_ajaratengu', name: 'Ajaratengu', type: 'ultra', owner: 'maki', gaugeCost: 3,
    range: [1, 2], pow: 6, spd: 5, arm: 0, grd: 2,
    text: 'Before: Close 2. Ignore Guard.\nHit: Retreat 2.',
    boostText: 'Retreat 1, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      ignoreGuard: true,
      hit(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: {
      force: 1, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1); },
    },
  },
];

// === POISON (owner: 'poison') ===
const POISON = [
  {
    key: 'poison_aeolus_edge', name: 'Aeolus Edge', type: 'special', owner: 'poison',
    range: [2, 5], pow: 3, spd: 4, arm: 0, grd: 1,
    text: 'Hit: Push 1.',
    boostText: '[+] +0~1 RNG, +1 POW.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { pow: 1 } },
  },
  {
    key: 'poison_whip_of_love', name: 'Whip of Love', type: 'special', owner: 'poison',
    range: [2, 4], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Push 2.',
    boostText: 'Push 1. Retreat 1.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.pushAway(ctx.opponent, ctx.player, 1);
        ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
      },
    },
  },
  {
    key: 'poison_love_me_tender', name: 'Love Me Tender', type: 'special', owner: 'poison',
    range: [1, 3], pow: 4, spd: 5, arm: 0, grd: 1,
    text: 'Before: Advance 1.\nHit: Retreat 2.',
    boostText: '[+] Now: Retreat 2. +1 SPD.',
    hooks: {
      before(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 1, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
      hit(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: {
      force: 0, continuous: true, statMods: { spd: 1 },
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'poison_kissed_by_a_goddess', name: 'Kissed by a Goddess', type: 'special', owner: 'poison',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 3,
    text: 'If the opponent initiated, +2 SPD.\nHit: Push 2.',
    boostText: '[+] +1 ARM, +2 GRD. Hit: Push 1.',
    hooks: {
      spdBonusIfDefending: 2,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: true, statMods: { arm: 1, grd: 2 },
      onHit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
  },
  {
    key: 'poison_shocking_heel', name: 'Shocking Heel', type: 'special', owner: 'poison',
    range: [2, 4], pow: 4, spd: 3, arm: 0, grd: 3,
    text: 'Ignore Armor.\nHit: Draw 1.',
    boostText: '[+] +1 POW, +1 GRD.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, grd: 1 } },
  },
  {
    key: 'poison_love_storm', name: 'Love Storm', type: 'ultra', owner: 'poison', gaugeCost: 2,
    range: [2, 4], pow: 5, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Push 2. Retreat 1.',
    boostText: 'Retreat 2. Draw 1.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
      },
    },
    boost: {
      force: 0, continuous: false, nowDraw: 1,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'poison_kiss', name: 'Poison Kiss', type: 'ultra', owner: 'poison', gaugeCost: 3,
    range: [2, 5], pow: 6, spd: 4, arm: 0, grd: 3,
    text: 'Ignore Guard.\nHit: Push 3.',
    boostText: '[+] +2 POW, +0~1 RNG.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    boost: { force: 1, continuous: true, rangeMaxBonus: 1, statMods: { pow: 2 } },
  },
];

// === ANDORE (HUGO) (owner: 'hugo') ===
const HUGO = [
  {
    key: 'hugo_meat_squasher', name: 'Meat Squasher', type: 'special', owner: 'hugo',
    range: [1, 2], pow: 5, spd: 2, arm: 1, grd: 4,
    text: 'Before: Advance 3.\nHit: Push 1.',
    boostText: '[+] Now: Close 1. +1 ARM, +2 GRD.',
    hooks: {
      before(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, nowClose: 1, statMods: { arm: 1, grd: 2 } },
  },
  {
    key: 'hugo_monster_lariat', name: 'Monster Lariat', type: 'special', owner: 'hugo',
    range: [1, 2], pow: 5, spd: 3, arm: 1, grd: 3,
    text: 'Before: Close 2.',
    boostText: '[+] +1 POW, +1 ARM.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, arm: 1 } },
  },
  {
    key: 'hugo_palm_bomber', name: 'Palm Bomber', type: 'special', owner: 'hugo',
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 4,
    text: 'Ignore Armor.\nHit: Push 2.',
    boostText: 'Push 1. Draw 1.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: false, nowDraw: 1,
      resolve(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 1); },
    },
  },
  {
    key: 'hugo_shootdown_backbreaker', name: 'Shootdown Backbreaker', type: 'special', owner: 'hugo',
    range: [1, 1], pow: 4, spd: 4, arm: 1, grd: 3,
    text: 'If the opponent initiated, +2 SPD.\nHit: Gain Advantage.',
    boostText: '[+] +2 ARM. Hit: Push 1.',
    hooks: {
      spdBonusIfDefending: 2,
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Shootdown Backbreaker'); },
    },
    boost: {
      force: 0, continuous: true, statMods: { arm: 2 },
      onHit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
  },
  {
    key: 'hugo_moonsault_press', name: 'Moonsault Press', type: 'special', owner: 'hugo',
    range: [1, 2], pow: 6, spd: 2, arm: 0, grd: 5,
    text: 'You cannot be Pushed or Pulled.',
    boostText: 'Add this card to your Gauge.',
    hooks: { movementImmune: true },
    boost: { force: 0, continuous: false, toGaugeInstead: true },
  },
  {
    key: 'hugo_gigas_breaker', name: 'Gigas Breaker', type: 'ultra', owner: 'hugo', gaugeCost: 2,
    range: [1, 1], pow: 8, spd: 3, arm: 1, grd: 4,
    text: 'Before: Close 1.\nHit: Push 2.',
    boostText: 'Close 2, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 1, continuous: false, nowClose: 2, triggersStrike: true },
  },
  {
    key: 'hugo_hammer_frenzy', name: 'Hammer Frenzy', type: 'ultra', owner: 'hugo', gaugeCost: 3,
    range: [1, 2], pow: 7, spd: 3, arm: 2, grd: 5,
    text: 'Ignore Guard.\nHit: Gain Advantage.',
    boostText: '[+] +3 POW, +1 ARM.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Hammer Frenzy'); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 3, arm: 1 } },
  },
];

// === ABIGAIL (owner: 'abigail') ===
const ABIGAIL = [
  {
    key: 'abigail_nitro_charge', name: 'Nitro Charge', type: 'special', owner: 'abigail',
    range: [1, 2], pow: 5, spd: 2, arm: 1, grd: 4,
    text: 'Before: Close 2.',
    boostText: '[+] +1 ARM. Before: Close 1.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 0, continuous: true, statMods: { arm: 1 }, grantsBeforeClose: 1 },
  },
  {
    key: 'abigail_bay_area_sunrise', name: 'Bay Area Sunrise', type: 'special', owner: 'abigail',
    range: [1, 1], pow: 5, spd: 3, arm: 0, grd: 3,
    text: 'Hit: Push 2.',
    boostText: '[+] +1 POW, +1 GRD.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, grd: 1 } },
  },
  {
    key: 'abigail_hungabee', name: 'Hungabee', type: 'special', owner: 'abigail',
    range: [1, 2], pow: 4, spd: 3, arm: 1, grd: 4,
    text: 'If the opponent initiated, +1 SPD and +1 ARM.',
    boostText: '[+] +1 ARM, +2 GRD. Hit: Push 1.',
    hooks: { spdBonusIfDefending: 1, armBonusIfDefending: 1 },
    boost: {
      force: 0, continuous: true, statMods: { arm: 1, grd: 2 },
      onHit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
  },
  {
    key: 'abigail_tire_toss', name: 'Tire Toss', type: 'special', owner: 'abigail',
    range: [2, 4], pow: 4, spd: 2, arm: 0, grd: 2,
    text: 'Ignore Armor.\nHit: Push 2.',
    boostText: '[+] +0~1 RNG, +1 POW.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { pow: 1 } },
  },
  {
    key: 'abigail_abigail_punch', name: 'Abigail Punch', type: 'special', owner: 'abigail',
    range: [1, 2], pow: 6, spd: 1, arm: 1, grd: 5,
    text: 'Hit: Opponent discards 1 card at random.',
    boostText: '[+] +1 SPD, +1 GRD.',
    hooks: {
      hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1, grd: 1 } },
  },
  {
    key: 'abigail_abigail_smasher', name: 'Abigail Smasher', type: 'ultra', owner: 'abigail', gaugeCost: 2,
    range: [1, 2], pow: 6, spd: 2, arm: 1, grd: 4,
    text: 'Before: Close 2.\nHit: Push 2.',
    boostText: '[+] +2 POW. Now: Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2 }, triggersStrike: true },
  },
  {
    key: 'abigail_metro_city_express', name: 'Metro City Express', type: 'ultra', owner: 'abigail', gaugeCost: 4,
    range: [1, 2], pow: 8, spd: 2, arm: 2, grd: 6,
    text: 'Before: Advance 2. Ignore Guard.\nHit: Push 3.',
    boostText: '[+] +3 POW, +1 ARM.',
    hooks: {
      before(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
      ignoreGuard: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 3, arm: 1 } },
  },
];

// === SODOM (owner: 'sodom') ===
const SODOM = [
  {
    key: 'sodom_jigoku_scrape', name: 'Jigoku Scrape', type: 'special', owner: 'sodom',
    range: [2, 3], pow: 4, spd: 4, arm: 0, grd: 3,
    text: 'Hit: Pull 1 (not past you).',
    boostText: '[+] Now: Pull 1 (not past you). +1 SPD.',
    hooks: {
      hit(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 1); },
    },
    boost: {
      force: 0, continuous: true, statMods: { spd: 1 },
      resolve(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.opponent, ctx.player, 1); },
    },
  },
  {
    key: 'sodom_shiraha_catch', name: 'Shiraha Catch', type: 'special', owner: 'sodom',
    range: [1, 3], pow: 3, spd: 4, arm: 1, grd: 4,
    text: 'If the opponent initiated, +2 SPD.',
    boostText: '[+] +1 ARM, +2 GRD. Hit: Draw 1.',
    hooks: { spdBonusIfDefending: 2 },
    boost: {
      force: 0, continuous: true, statMods: { arm: 1, grd: 2 },
      onHit(ctx) { ctx.engine.draw(ctx.attacker, 1); },
    },
  },
  {
    key: 'sodom_kouten_oki', name: 'Kouten Oki', type: 'special', owner: 'sodom',
    range: [2, 3], pow: 4, spd: 5, arm: 0, grd: 2,
    text: 'Ignore Armor.\nAfter: Retreat 1.',
    boostText: '[+] +0~1 RNG, +1 POW.',
    hooks: {
      ignoreArmor: true,
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { pow: 1 } },
  },
  {
    key: 'sodom_butsumetsu_buster', name: 'Butsumetsu Buster', type: 'special', owner: 'sodom',
    range: [1, 1], pow: 5, spd: 3, arm: 0, grd: 3,
    text: 'Before: Close 2.\nHit: Move opponent 1.',
    boostText: '[+] Now: Close 1. +1 POW, +1 GRD.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      interactiveHit: 'grasp_move', moveMin: 1, moveMax: 1,
    },
    boost: { force: 0, continuous: true, nowClose: 1, statMods: { pow: 1, grd: 1 } },
  },
  {
    key: 'sodom_daikyou_burning', name: 'Daikyou Burning', type: 'special', owner: 'sodom',
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 2,
    text: 'Before: Advance 3 (may move past).',
    boostText: 'Advance 1. Add this card to your Gauge.',
    hooks: {
      before(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
    },
    boost: {
      force: 0, continuous: false, toGaugeInstead: true,
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true); },
    },
  },
  {
    key: 'sodom_meido_no_miyage', name: 'Meido no Miyage', type: 'ultra', owner: 'sodom', gaugeCost: 2,
    range: [1, 3], pow: 5, spd: 5, arm: 0, grd: 3,
    text: 'Before: Close 1.\nHit: Push 2.',
    boostText: 'Move 1, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      choice: { kind: 'direction', amount: 1 },
      resolve(ctx) {
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true);
      },
    },
  },
  {
    key: 'sodom_tenchuu_satsu', name: 'Tenchuu Satsu', type: 'ultra', owner: 'sodom', gaugeCost: 3,
    range: [1, 2], pow: 7, spd: 4, arm: 1, grd: 4,
    text: 'Before: Close 2. Ignore Guard.',
    boostText: '[+] +2 POW, +1 ARM.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      ignoreGuard: true,
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2, arm: 1 } },
  },
];

// === BELGER (owner: 'belger') ===
const BELGER = [
  {
    key: 'belger_repeating_crossbow', name: 'Repeating Crossbow', type: 'special', owner: 'belger',
    range: [3, 6], pow: 3, spd: 4, arm: 0, grd: 1,
    text: 'Hit: Push 1.',
    boostText: '[+] +0~2 RNG.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, rangeMaxBonus: 2 },
  },
  {
    key: 'belger_tri_bolt_volley', name: 'Tri-Bolt Volley', type: 'special', owner: 'belger',
    range: [4, 8], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Ignore Armor.',
    boostText: '[+] +1 POW, +0~1 RNG.',
    hooks: { ignoreArmor: true },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { pow: 1 } },
  },
  {
    key: 'belger_executive_retreat', name: 'Executive Retreat', type: 'special', owner: 'belger',
    range: [2, 5], pow: 3, spd: 5, arm: 0, grd: 2,
    text: 'After: Retreat 2.',
    boostText: 'Push 2.',
    hooks: {
      afterSelfMove: { mode: 'retreat_up_to', min: 0, max: 2 },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 2); },
    },
  },
  {
    key: 'belger_bodyguard_ambush', name: 'Bodyguard Ambush', type: 'special', owner: 'belger',
    range: [1, 3], pow: 3, spd: 4, arm: 0, grd: 3,
    text: 'If the opponent initiated, +2 SPD.\nHit: Push 2.',
    boostText: '[+] +2 GRD. Hit: Push 2.',
    hooks: {
      spdBonusIfDefending: 2,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: true, statMods: { grd: 2 },
      onHit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
  },
  {
    key: 'belger_bribe_and_extort', name: 'Bribe & Extort', type: 'special', owner: 'belger',
    range: [3, 6], pow: 4, spd: 3, arm: 0, grd: 2,
    text: 'Hit: Opponent discards 1 card at random.',
    boostText: 'Push 1. Add this card to your Gauge.',
    hooks: {
      hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); },
    },
    boost: {
      force: 0, continuous: false, toGaugeInstead: true,
      resolve(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 1); },
    },
  },
  {
    key: 'belger_mad_gear_crossfire', name: 'Mad Gear Crossfire', type: 'ultra', owner: 'belger', gaugeCost: 2,
    range: [3, 7], pow: 5, spd: 5, arm: 0, grd: 1,
    text: 'Hit: Push 2. Retreat 1.',
    boostText: 'Retreat 2, then Strike.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
      },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'belger_penthouse_escape', name: 'Penthouse Escape', type: 'ultra', owner: 'belger', gaugeCost: 3,
    range: [3, 6], pow: 6, spd: 4, arm: 0, grd: 3,
    text: 'Ignore Guard.\nHit: Push 3.',
    boostText: '[+] +2 POW, +0~1 RNG.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    boost: { force: 1, continuous: true, rangeMaxBonus: 1, statMods: { pow: 2 } },
  },
];

// === ROLENTO (owner: 'rolento') ===
const ROLENTO = [
  {
    key: 'rolento_patriot_circle', name: 'Patriot Circle', type: 'special', owner: 'rolento',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 3,
    text: 'Hit: Push 1. Retreat 1.',
    boostText: '[+] +1 POW, +1 SPD.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
      },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, spd: 1 } },
  },
  {
    key: 'rolento_stinger', name: 'Stinger', type: 'special', owner: 'rolento',
    range: [2, 4], pow: 4, spd: 4, arm: 0, grd: 1,
    text: 'Before: Retreat 1.\nHit: Push 2.',
    boostText: '[+] +0~1 RNG, +1 POW.',
    hooks: {
      before(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { pow: 1 } },
  },
  {
    key: 'rolento_mekong_delta_escape', name: 'Mekong Delta Escape', type: 'special', owner: 'rolento',
    range: [1, 3], pow: 3, spd: 5, arm: 0, grd: 2,
    text: 'Before: Retreat 2.\nIf the opponent initiated, +1 SPD.',
    boostText: 'Retreat 2. Draw 1.',
    hooks: {
      before(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
      spdBonusIfDefending: 1,
    },
    boost: {
      force: 0, continuous: false, nowDraw: 1,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'rolento_mekong_delta_attack', name: 'Mekong Delta Attack', type: 'special', owner: 'rolento',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 2,
    text: 'Before: Advance 2.\nHit: Push 1.',
    boostText: '[+] Now: Advance 1. +1 SPD.',
    hooks: {
      before(ctx) {
        const beforeSide = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        if (beforeSide !== (ctx.attacker.pos < ctx.defender.pos)) ctx.sideSwapped = true;
      },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: {
      force: 0, continuous: true, statMods: { spd: 1 },
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true); },
    },
  },
  {
    key: 'rolento_trick_landing_wire', name: 'Trick Landing Wire', type: 'special', owner: 'rolento',
    range: [1, 3], pow: 3, spd: 4, arm: 0, grd: 3,
    text: 'Ignore Armor.\nHit: Pull 1 (not past you).',
    boostText: '[+] +1 ARM, +2 GRD. Hit: Push 1.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 1); },
    },
    boost: {
      force: 0, continuous: true, statMods: { arm: 1, grd: 2 },
      onHit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
  },
  {
    key: 'rolento_take_no_prisoners', name: 'Take No Prisoners', type: 'ultra', owner: 'rolento', gaugeCost: 2,
    range: [2, 4], pow: 5, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Pull 2 (not past you).',
    boostText: 'Push or Pull 2.',
    hooks: {
      hit(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: false, choice: { kind: 'push_pull', amount: 2 },
      resolve(ctx) {
        if (ctx.pushPullDirection === 'pull') ctx.engine.pushToward(ctx.opponent, ctx.player, 2);
        else ctx.engine.pushAway(ctx.opponent, ctx.player, 2);
      },
    },
  },
  {
    key: 'rolento_steel_rain', name: 'Steel Rain', type: 'ultra', owner: 'rolento', gaugeCost: 3,
    range: [1, 4], pow: 6, spd: 4, arm: 0, grd: 3,
    text: 'Ignore Guard.\nHit: Push 2. Retreat 1.',
    boostText: '[+] +2 POW, +0~1 RNG.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
      },
    },
    boost: { force: 1, continuous: true, rangeMaxBonus: 1, statMods: { pow: 2 } },
  },
];

// ============================================================
// STREETS OF RAGE (isStreetsOfRage: true, isCustom: true)
// ============================================================
const AXEL = [
  {
    key: 'axel_grand_upper', name: 'Grand Upper', type: 'special', owner: 'axel',
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 2,
    text: 'Before: Advance 2.\nHit: Push 1.',
    boostText: '[+] Now: Advance 1. +1 POW.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: {
      force: 0, continuous: true, statMods: { pow: 1 },
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true); },
    },
  },
  {
    key: 'axel_dragon_smash', name: 'Dragon Smash', type: 'special', owner: 'axel',
    range: [1, 1], pow: 5, spd: 4, arm: 0, grd: 3,
    text: 'Hit: Gain Advantage.',
    boostText: '[+] +1 POW, +1 SPD.',
    hooks: {
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Dragon Smash'); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, spd: 1 } },
  },
  {
    key: 'axel_bare_knuckle_combo', name: 'Bare Knuckle Combo', type: 'special', owner: 'axel',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 2,
    text: 'Hit: Draw 1.',
    boostText: 'Advance 1, then Strike.',
    hooks: {
      hit(ctx) { ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true); },
    },
  },
  {
    key: 'axel_dragon_kick', name: 'Dragon Kick', type: 'special', owner: 'axel',
    range: [1, 3], pow: 4, spd: 4, arm: 1, grd: 3,
    text: 'Ignore Armor.\nHit: Push 2.',
    boostText: '[+] +1 POW, +1 ARM.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, arm: 1 } },
  },
  {
    key: 'axel_spinning_backfist', name: 'Spinning Backfist', type: 'special', owner: 'axel',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 3,
    text: 'If the opponent initiated, +2 SPD.',
    boostText: '[+] +1 SPD, +2 GRD.',
    hooks: { spdBonusIfDefending: 2 },
    boost: { force: 0, continuous: true, statMods: { spd: 1, grd: 2 } },
  },
  {
    key: 'axel_dragon_wing', name: 'Dragon Wing', type: 'ultra', owner: 'axel', gaugeCost: 2,
    range: [1, 2], pow: 6, spd: 5, arm: 0, grd: 3,
    text: 'Before: Close 2.\nHit: Push 2.',
    boostText: 'Close 2, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'axel_grand_fire_upper', name: 'Grand Fire Upper', type: 'ultra', owner: 'axel', gaugeCost: 3,
    range: [1, 2], pow: 7, spd: 4, arm: 1, grd: 4,
    text: 'Before: Advance 2. Ignore Guard.\nHit: Push 2.',
    boostText: '[+] +2 POW, +2 SPD.',
    hooks: {
      ignoreGuard: true,
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2, spd: 2 } },
  },
];

const BLAZE = [
  {
    key: 'blaze_kikou_shou', name: 'Kikou Shou', type: 'special', owner: 'blaze',
    range: [2, 4], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Push 1.',
    boostText: '[+] +0~1 RNG, +1 SPD.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { spd: 1 } },
  },
  {
    key: 'blaze_embukyaku', name: 'Embukyaku', type: 'special', owner: 'blaze',
    range: [1, 3], pow: 4, spd: 5, arm: 0, grd: 2,
    text: 'Before: Advance 2.\nHit: Retreat 1.',
    boostText: '[+] Now: Advance 1. +1 SPD.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
      hit(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: {
      force: 0, continuous: true, statMods: { spd: 1 },
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true); },
    },
  },
  {
    key: 'blaze_hishou_souzan', name: 'Hishou Souzan', type: 'special', owner: 'blaze',
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 3,
    text: 'Ignore Armor.\nHit: Push 1.',
    boostText: '[+] +1 POW, +1 GRD.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, grd: 1 } },
  },
  {
    key: 'blaze_judo_shoulder_throw', name: 'Judo Shoulder Throw', type: 'special', owner: 'blaze',
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 2,
    text: 'Hit: Move opponent 2 (Push or Pull).',
    boostText: 'Push or Pull 2.',
    hooks: {
      interactiveHit: 'grasp_move', moveMin: 2, moveMax: 2,
    },
    boost: {
      force: 0, continuous: false, choice: { kind: 'push_pull', amount: 2 },
      resolve(ctx) {
        if (ctx.pushPullDirection === 'pull') ctx.engine.pushToward(ctx.opponent, ctx.player, 2);
        else ctx.engine.pushAway(ctx.opponent, ctx.player, 2);
      },
    },
  },
  {
    key: 'blaze_uraken_back_attack', name: 'Uraken Back-Attack', type: 'special', owner: 'blaze',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 3,
    text: 'If the opponent initiated, +2 SPD.\nHit: Gain Advantage.',
    boostText: '[+] +1 SPD, +2 GRD.',
    hooks: {
      spdBonusIfDefending: 2,
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Uraken Back-Attack'); },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1, grd: 2 } },
  },
  {
    key: 'blaze_shinryu_dance', name: 'Shinryu Dance', type: 'ultra', owner: 'blaze', gaugeCost: 2,
    range: [1, 3], pow: 5, spd: 5, arm: 0, grd: 3,
    text: 'Before: Close 2.\nHit: Draw 1. Gain Advantage.',
    boostText: 'Move up to 2, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) {
        ctx.engine.draw(ctx.attacker, 1);
        ctx.engine.grantAdvantage(ctx.attacker, 'Shinryu Dance');
      },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true, choice: { kind: 'self_move_up_to', min: 0, max: 2 },
      resolve(ctx) {
        const steps = ctx.advanceSteps != null ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 0;
        if (steps > 0) {
          if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
          else ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
        }
      },
    },
  },
  {
    key: 'blaze_uranage_tempest', name: 'Uranage Tempest', type: 'ultra', owner: 'blaze', gaugeCost: 3,
    range: [1, 2], pow: 6, spd: 4, arm: 1, grd: 4,
    text: 'Before: Close 1. Ignore Guard.\nHit: Move opponent 2.',
    boostText: '[+] +2 POW, +1 ARM.',
    hooks: {
      ignoreGuard: true,
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      interactiveHit: 'grasp_move', moveMin: 2, moveMax: 2,
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2, arm: 1 } },
  },
];

const ADAM = [
  {
    key: 'adam_sword_upper', name: 'Sword Upper', type: 'special', owner: 'adam',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 3,
    text: 'If the opponent initiated, +2 SPD.\nHit: Push 1.',
    boostText: '[+] +1 SPD, +2 GRD.',
    hooks: {
      spdBonusIfDefending: 2,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1, grd: 2 } },
  },
  {
    key: 'adam_chopper_overhead', name: 'Chopper Overhead', type: 'special', owner: 'adam',
    range: [1, 3], pow: 5, spd: 3, arm: 1, grd: 3,
    text: 'Ignore Armor.',
    boostText: '[+] +1 POW, +1 ARM.',
    hooks: { ignoreArmor: true },
    boost: { force: 0, continuous: true, statMods: { pow: 1, arm: 1 } },
  },
  {
    key: 'adam_howl_fang', name: 'Howl Fang', type: 'special', owner: 'adam',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 2,
    text: 'Before: Close 2.\nHit: Gain Advantage.',
    boostText: '[+] Now: Close 1. +1 GRD.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Howl Fang'); },
    },
    boost: {
      force: 0, continuous: true, statMods: { grd: 1 },
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 1); },
    },
  },
  {
    key: 'adam_police_stance_guard', name: 'Police Stance Guard', type: 'special', owner: 'adam',
    range: [1, 2], pow: 3, spd: 2, arm: 2, grd: 5,
    text: 'You cannot be Pushed or Pulled.\nAfter: Draw 1.',
    boostText: '[+] +2 ARM, +2 GRD. Sustain: If you were not Stunned.',
    hooks: {
      movementImmune: true,
      after(ctx) { ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: { force: 1, continuous: true, statMods: { arm: 2, grd: 2 }, sustainIfNotStunned: true },
  },
  {
    key: 'adam_back_fist_counter', name: 'Back-Fist Counter', type: 'special', owner: 'adam',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 4,
    text: 'Hit: Opponent discards 1 at random.',
    boostText: 'Now: Push 1. Add this card to your Gauge.',
    hooks: {
      hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); },
    },
    boost: {
      force: 0, continuous: false, toGaugeInstead: true,
      resolve(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 1); },
    },
  },
  {
    key: 'adam_air_raid_upper', name: 'Air-Raid Upper', type: 'ultra', owner: 'adam', gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 4, arm: 1, grd: 4,
    text: 'If the opponent initiated, +1 POW and +2 SPD.\nHit: Push 2.',
    boostText: 'Push 2. Draw 1.',
    hooks: {
      powBonusIfDefending: 1,
      spdBonusIfDefending: 2,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: false, nowDraw: 1,
      resolve(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 2); },
    },
  },
  {
    key: 'adam_absolute_justice', name: 'Absolute Justice', type: 'ultra', owner: 'adam', gaugeCost: 3,
    range: [1, 3], pow: 6, spd: 4, arm: 1, grd: 5,
    text: 'Ignore Guard.\nHit: Push 2.',
    boostText: '[+] +2 POW, +2 GRD.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2, grd: 2 } },
  },
];

const MAXTHUNDER = [
  {
    key: 'maxthunder_thunder_tackle', name: 'Thunder Tackle', type: 'special', owner: 'maxthunder',
    range: [1, 3], pow: 5, spd: 4, arm: 2, grd: 3,
    text: 'At set time, you may lose 2 Life to Close 3 and gain +2 ARM.',
    boostText: '[+] Now: Close 2. +1 ARM.',
    setTimeOption: {
      text: 'Lose 2 Life: Close 3 & +2 ARM',
      cost: { life: 2 },
      available(_engine, player) {
        return !!(player && player.life > 2);
      },
      apply(engine, player, opponent) {
        engine.closeSelf(player, opponent, 3);
        player.strikeState.setOptionStatMods = {
          ...(player.strikeState.setOptionStatMods || {}),
          arm: ((player.strikeState.setOptionStatMods && player.strikeState.setOptionStatMods.arm) || 0) + 2,
        };
        engine.logMsg(`${player.name} charges Thunder Tackle (Close 3, +2 ARM).`, 'armor', player.id);
      },
    },
    boost: { force: 0, continuous: true, nowClose: 2, statMods: { arm: 1 } },
  },
  {
    key: 'maxthunder_atomic_drop', name: 'Atomic Drop', type: 'special', owner: 'maxthunder',
    range: [1, 1], pow: 7, spd: 4, arm: 0, grd: 3,
    text: 'Ignore Armor.',
    boostText: '[+] +1 POW, +1 ARM.',
    hooks: { ignoreArmor: true },
    boost: { force: 0, continuous: true, statMods: { pow: 1, arm: 1 } },
  },
  {
    key: 'maxthunder_german_suplex', name: 'German Suplex', type: 'special', owner: 'maxthunder',
    range: [1, 1], pow: 5, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Move opponent 2 (Push or Pull). Gain Advantage.',
    boostText: 'Pull 2 (not past you).',
    hooks: {
      interactiveHit: 'grasp_move', moveMin: 2, moveMax: 2,
      afterInteractiveMove(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'German Suplex'); },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.opponent, ctx.player, 2); },
    },
  },
  {
    key: 'maxthunder_spinning_knuckle_bomb', name: 'Spinning Knuckle Bomb', type: 'special', owner: 'maxthunder',
    range: [1, 2], pow: 5, spd: 4, arm: 1, grd: 4,
    text: 'If the opponent initiated, +2 SPD.\nHit: Push 2.',
    boostText: '[+] +2 ARM, +1 GRD.',
    hooks: {
      spdBonusIfDefending: 2,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 0, continuous: true, statMods: { arm: 2, grd: 1 } },
  },
  {
    key: 'maxthunder_iron_body', name: 'Iron Body', type: 'special', owner: 'maxthunder',
    range: [1, 2], pow: 4, spd: 2, arm: 2, grd: 5,
    text: 'You cannot be Pushed or Pulled.\nHit: Draw 1.',
    boostText: '[+] Lose 1 Life. +2 ARM, +2 GRD. Sustain: If you were not Stunned.',
    hooks: {
      movementImmune: true,
      hit(ctx) { ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: {
      force: 1, continuous: true, statMods: { arm: 2, grd: 2 }, sustainIfNotStunned: true,
      resolve(ctx) { ctx.engine.loseLife(ctx.player, 1, 'Iron Body boost', { isSelfCost: true }); },
    },
  },
  {
    key: 'maxthunder_power_bomb', name: 'Power Bomb', type: 'ultra', owner: 'maxthunder', gaugeCost: 2,
    range: [1, 1], pow: 7, spd: 3, arm: 1, grd: 4,
    text: 'Before: Close 1.\nHit: Move opponent 2.',
    boostText: 'Close 2, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      interactiveHit: 'grasp_move', moveMin: 2, moveMax: 2,
    },
    boost: {
      force: 1, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'maxthunder_max_overdrive', name: 'Max Overdrive', type: 'ultra', owner: 'maxthunder', gaugeCost: 3,
    range: [1, 2], pow: 8, spd: 3, arm: 1, grd: 5,
    text: 'Before: Close 2. Ignore Guard.',
    boostText: '[+] +3 POW, +1 ARM.',
    hooks: {
      ignoreGuard: true,
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 3, arm: 1 } },
  },
];

const SKATE = [
  {
    key: 'skate_inline_rush', name: 'Inline Rush', type: 'special', owner: 'skate',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 1,
    text: 'Before: Advance 3 (may move past).\nAfter: Retreat 1.',
    boostText: 'Move up to 3.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true); },
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: {
      force: 0, continuous: false, choice: { kind: 'self_move_up_to', min: 0, max: 3 },
      resolve(ctx) {
        const steps = ctx.advanceSteps != null ? Math.max(0, Math.min(3, ctx.advanceSteps | 0)) : 0;
        if (steps > 0) {
          if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
          else ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
        }
      },
    },
  },
  {
    key: 'skate_corkscrew_kick', name: 'Corkscrew Kick', type: 'special', owner: 'skate',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: Advance 2 (may move past).\nHit: Draw 1.',
    boostText: '[+] +1 SPD. Hit: Draw 1.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
      hit(ctx) { ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: {
      force: 0, continuous: true, statMods: { spd: 1 },
      onHit(ctx) { ctx.engine.draw(ctx.player, 1); },
    },
  },
  {
    key: 'skate_headbutt_mount', name: 'Headbutt Mount', type: 'special', owner: 'skate',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Advance 1 (may move past) and Gain Advantage.',
    boostText: 'Advance 2 (may move past), then Strike.',
    hooks: {
      hit(ctx) {
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 1, true);
        ctx.engine.grantAdvantage(ctx.attacker, 'Headbutt Mount');
      },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true); },
    },
  },
  {
    key: 'skate_dynamite_headbutt', name: 'Dynamite Headbutt', type: 'special', owner: 'skate',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 1,
    text: 'Before: Close 2. Ignore Armor.',
    boostText: '[+] +1 POW, +1 SPD.',
    hooks: {
      ignoreArmor: true,
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, spd: 1 } },
  },
  {
    key: 'skate_breakdance_spin', name: 'Breakdance Spin', type: 'special', owner: 'skate',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 2,
    text: 'If the opponent initiated, +2 SPD.\nAfter: Retreat 2.',
    boostText: '[+] Now: Retreat 2. +1 SPD.',
    hooks: {
      spdBonusIfDefending: 2,
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: {
      force: 0, continuous: true, statMods: { spd: 1 },
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'skate_double_tempest', name: 'Double Tempest', type: 'ultra', owner: 'skate', gaugeCost: 2,
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Before: Advance 3 (may move past).\nHit: Push 1. Gain Advantage.',
    boostText: '[+] Now: Draw 1. +2 SPD.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true); },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        ctx.engine.grantAdvantage(ctx.attacker, 'Double Tempest');
      },
    },
    boost: { force: 0, continuous: true, nowDraw: 1, statMods: { spd: 2 } },
  },
  {
    key: 'skate_ground_shaker', name: 'Ground Shaker', type: 'ultra', owner: 'skate', gaugeCost: 3,
    range: [1, 2], pow: 6, spd: 5, arm: 0, grd: 3,
    text: 'Before: Advance 2. Ignore Guard.\nHit: Retreat 2.',
    boostText: 'Move up to 2, then Strike.',
    hooks: {
      ignoreGuard: true,
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
      hit(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: {
      force: 1, continuous: false, triggersStrike: true, choice: { kind: 'self_move_up_to', min: 0, max: 2 },
      resolve(ctx) {
        const steps = ctx.advanceSteps != null ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 0;
        if (steps > 0) {
          if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
          else ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
        }
      },
    },
  },
];

const ROO = [
  {
    key: 'roo_rolling_kangaroo_kick', name: 'Rolling Kangaroo Kick', type: 'special', owner: 'roo',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 1,
    text: 'Before: Advance 2.\nAfter: Retreat 2.',
    boostText: 'Advance 1 or Retreat 2.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: {
      force: 0, continuous: false, choice: { kind: 'direction', amount: 1 },
      resolve(ctx) {
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true);
      },
    },
  },
  {
    key: 'roo_tail_whip_back_attack', name: 'Tail Whip Back-Attack', type: 'special', owner: 'roo',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 2,
    text: 'When defending, +2 SPD and +1 POW.\nIf the opponent moved past you, +1 POW.',
    boostText: '[+] +1 SPD, +1 GRD. Hit: Draw 1.',
    hooks: {
      powBonusIfDefending: 1,
      spdBonusIfDefending: 2,
      bonusIfSideSwapped: { pow: 1 },
    },
    boost: {
      force: 0, continuous: true, statMods: { spd: 1, grd: 1 },
      onHit(ctx) { ctx.engine.draw(ctx.player, 1); },
    },
  },
  {
    key: 'roo_spring_bounce', name: 'Spring Bounce', type: 'special', owner: 'roo',
    range: [1, 3], rangeExclude: [2], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Range 1 or 3 (skips 2).\nBefore: Advance 2 (may move past).\nHit: Push 1.',
    boostText: '[+] +0~1 RNG, +1 SPD.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { spd: 1 } },
  },
  {
    key: 'roo_pouch_fake_out', name: 'Pouch Fake-Out', type: 'special', owner: 'roo',
    range: [1, 2], pow: 3, spd: 4, arm: 0, grd: 3,
    text: 'Ignore Armor.\nAfter: Reveal the top card of your deck; if it is a Special or Ultra, draw it.',
    boostText: '[+] +1 POW. Now: Wild Swing.',
    hooks: {
      ignoreArmor: true,
      after(ctx) {
        const p = ctx.attacker;
        if (!p || !Array.isArray(p.deck) || p.deck.length === 0) return;
        const top = p.deck[p.deck.length - 1];
        if (!top) return;
        if (!Array.isArray(p.knownDeckTop)) p.knownDeckTop = [];
        if (p.knownDeckTop[p.knownDeckTop.length - 1] !== top.key) p.knownDeckTop.push(top.key);
        if (!Array.isArray(p.publicKnownDeckTop)) p.publicKnownDeckTop = [];
        if (p.publicKnownDeckTop[p.publicKnownDeckTop.length - 1] !== top.key) p.publicKnownDeckTop.push(top.key);
        if (top.type === 'special' || top.type === 'ultra') {
          ctx.engine.draw(p, 1);
          ctx.engine.logMsg(`${p.name} reveals ${top.name} (Pouch Fake-Out) and draws it!`, 'draw', p.id);
        } else {
          ctx.engine.logMsg(`${p.name} reveals ${top.name} on top of their deck (Pouch Fake-Out).`, 'draw', p.id);
        }
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { pow: 1 }, forcedWildSwing: true, triggersStrike: true,
    },
  },
  {
    key: 'roo_bruces_whip_assist', name: "Bruce's Whip Assist", type: 'special', owner: 'roo',
    range: [2, 4], pow: 4, spd: 3, arm: 0, grd: 2,
    text: 'Hit: Pull 1 (not past you). Opponent discards 1 at random.',
    boostText: 'Pull 1. Retreat 1.',
    hooks: {
      hit(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 1);
        ctx.engine.randomDiscardFromHand(ctx.defender, 1);
      },
    },
    boost: {
      force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.opponent, ctx.player, 1);
        ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
      },
    },
  },
  {
    key: 'roo_kangaroo_dropkick', name: 'Kangaroo Dropkick', type: 'ultra', owner: 'roo', gaugeCost: 2,
    range: [1, 3], pow: 5, spd: 5, arm: 0, grd: 2,
    text: 'Before: Advance 2.\nHit: Push 2. Retreat 1.',
    boostText: 'Move 2, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
      },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true, choice: { kind: 'self_move_up_to', min: 0, max: 2 },
      resolve(ctx) {
        const steps = ctx.advanceSteps != null ? Math.max(0, Math.min(2, ctx.advanceSteps | 0)) : 2;
        if (steps > 0) {
          if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
          else ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
        }
      },
    },
  },
  {
    key: 'roo_marsupial_mania', name: 'Marsupial Mania', type: 'ultra', owner: 'roo', gaugeCost: 3,
    range: [1, 2], pow: 6, spd: 5, arm: 0, grd: 3,
    text: 'Before: Close 2. Ignore Guard.\nHit: Gain Advantage.',
    boostText: '[+] +2 POW, +2 SPD.',
    hooks: {
      ignoreGuard: true,
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Marsupial Mania'); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2, spd: 2 } },
  },
];

const ASH = [
  {
    key: 'ash_rushing_claw', name: 'Rushing Claw', type: 'special', owner: 'ash',
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 1,
    text: 'Before: Close 2.',
    boostText: '[+] Now: Close 2. +1 POW.',
    hooks: { before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); } },
    boost: { force: 0, continuous: true, nowClose: 2, statMods: { pow: 1 } },
  },
  {
    key: 'ash_spinning_backhand', name: 'Spinning Backhand', type: 'special', owner: 'ash',
    range: [1, 1], pow: 3, spd: 6, arm: 0, grd: 1,
    text: 'Hit: Gain Advantage.',
    boostText: '[+] +1 POW, +1 SPD.',
    hooks: { hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Spinning Backhand'); } },
    boost: { force: 0, continuous: true, statMods: { pow: 1, spd: 1 } },
  },
  {
    key: 'ash_psychic_grab', name: 'Psychic Grab', type: 'special', owner: 'ash',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Move opponent 1. Opponent discards 1 at random.',
    boostText: 'Pull 1 (not past you), then Strike.',
    hooks: {
      interactiveHit: 'grasp_move', moveMin: 1, moveMax: 1,
      afterInteractiveMove(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.opponent, ctx.player, 1); },
    },
  },
  {
    key: 'ash_overcharge_blitz', name: 'Overcharge Blitz', type: 'special', owner: 'ash',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 1,
    text: 'At set time, you may lose 1 Life for +2 POW.',
    boostText: '[+] Lose 1 Life. +3 POW.',
    setTimeOption: {
      text: 'Lose 1 Life for +2 POW',
      cost: { life: 1 },
      available(_engine, player) {
        return !!(player && player.life > 1);
      },
      apply(engine, player) {
        player.strikeState.setOptionStatMods = {
          ...(player.strikeState.setOptionStatMods || {}),
          pow: ((player.strikeState.setOptionStatMods && player.strikeState.setOptionStatMods.pow) || 0) + 2,
        };
        engine.logMsg(`${player.name} overcharges Overcharge Blitz (+2 POW).`, 'buff', player.id);
      },
    },
    boost: {
      force: 0, continuous: true, statMods: { pow: 3 },
      resolve(ctx) { ctx.engine.loseLife(ctx.player, 1, 'Overcharge Blitz boost', { isSelfCost: true }); },
    },
  },
  {
    key: 'ash_stage_1_ambush', name: 'Stage-1 Ambush', type: 'special', owner: 'ash',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 2,
    text: 'Before: Advance 2 (may move past).',
    boostText: '[+] Now: Advance 2 (may move past). +1 SPD.',
    hooks: { before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); } },
    boost: {
      force: 0, continuous: true, statMods: { spd: 1 },
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true); },
    },
  },
  {
    key: 'ash_crimson_cyclone', name: 'Crimson Cyclone', type: 'ultra', owner: 'ash', gaugeCost: 2,
    range: [1, 1], pow: 5, spd: 5, arm: 0, grd: 2,
    text: 'Before: Close 2.\nHit: Gain Advantage.',
    boostText: 'Close 2, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Crimson Cyclone'); },
    },
    boost: {
      force: 1, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'ash_forbidden_rush', name: 'Forbidden Rush', type: 'ultra', owner: 'ash', gaugeCost: 3,
    range: [1, 1], pow: 6, spd: 5, arm: 0, grd: 2,
    text: 'Before: Close 1.',
    boostText: '[+] Lose 1 Life. +4 POW.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: {
      force: 1, continuous: true, statMods: { pow: 4 },
      resolve(ctx) { ctx.engine.loseLife(ctx.player, 1, 'Forbidden Rush boost', { isSelfCost: true }); },
    },
  },
];

const MRX = [
  {
    key: 'mrx_tommy_gun_burst', name: 'Tommy Gun Burst', type: 'special', owner: 'mrx',
    range: [3, 6], pow: 4, spd: 4, arm: 0, grd: 1,
    text: 'Hit: Push 1.',
    boostText: '[+] +0~2 RNG, +1 POW.',
    hooks: { hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); } },
    boost: { force: 0, continuous: true, rangeMaxBonus: 2, statMods: { pow: 1 } },
  },
  {
    key: 'mrx_donovan_squad', name: 'Donovan Squad', type: 'special', owner: 'mrx',
    range: [2, 4], pow: 3, spd: 4, arm: 0, grd: 2,
    text: 'After: Place 1 Syndicate Mook adjacent to the opponent.',
    boostText: '[+] If opponent moved during this Strike, +2 GRD. Sustain: If you were not Stunned.',
    hooks: {
      after(ctx) {
        if (!ctx.engine || typeof ctx.engine.placeMook !== 'function') return;
        const opp = ctx.defender;
        const atk = ctx.attacker;
        const dir = atk.pos < opp.pos ? -1 : 1;
        const candidates = [opp.pos + dir, opp.pos - dir]
          .filter(s => s >= 0 && s < 9 && s !== opp.pos && !(Array.isArray(atk.mooks) && atk.mooks.includes(s)));
        if (candidates.length === 0) return;
        ctx.engine.placeMook(atk, candidates[0], 'Donovan Squad');
      },
    },
    boost: {
      force: 1, continuous: true, sustainIfNotStunned: true,
      liveStatModsVsOpponentAttack(info) {
        if (info && info.oppMovedThisStrike) {
          return { grd: 2 };
        }
        return {};
      },
    },
  },
  {
    key: 'mrx_signal_slide', name: 'Signal Slide', type: 'special', owner: 'mrx',
    range: [1, 3], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Before: Advance 2.\nHit: Push 1.',
    boostText: '[+] Hit: Push 1. Sustain: If you were not Stunned.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: {
      force: 1, continuous: true, sustainIfNotStunned: true,
      onHit(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 1); },
    },
  },
  {
    key: 'mrx_cigar_smoke_screen', name: 'Cigar Smoke Screen', type: 'special', owner: 'mrx',
    range: [1, 3], pow: 3, spd: 5, arm: 0, grd: 3,
    text: 'Before: Retreat 2. If the opponent initiated, +1 SPD.',
    boostText: 'Retreat 2. Add this card to your Gauge.',
    hooks: {
      before(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
      spdBonusIfDefending: 1,
    },
    boost: {
      force: 0, continuous: false, toGaugeInstead: true,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'mrx_galsia_bodyguard', name: 'Galsia Bodyguard', type: 'special', owner: 'mrx',
    range: [1, 2], pow: 4, spd: 3, arm: 1, grd: 4,
    text: 'Hit: Push 2.',
    boostText: '[+] +1 ARM, +2 GRD. Place 1 Mook adjacent to you.',
    hooks: { hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); } },
    boost: {
      force: 0, continuous: true, statMods: { arm: 1, grd: 2 },
      resolve(ctx) {
        if (!ctx.engine || typeof ctx.engine.placeMook !== 'function') return;
        const dir = ctx.player.pos < ctx.opponent.pos ? 1 : -1;
        const preferred = ctx.engine.clampPos(ctx.player.pos + dir);
        const fallback = ctx.engine.clampPos(ctx.player.pos - dir);
        const sp = !ctx.player.mooks.includes(preferred) ? preferred : fallback;
        ctx.engine.placeMook(ctx.player, sp, 'Galsia Bodyguard');
      },
    },
  },
  {
    key: 'mrx_executive_leadstorm', name: 'Executive Leadstorm', type: 'ultra', owner: 'mrx', gaugeCost: 2,
    range: [3, 6], pow: 5, spd: 5, arm: 0, grd: 2,
    text: 'Hit: Push 2. Opponent discards 1 at random.',
    boostText: 'Retreat 2. Draw 1.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.randomDiscardFromHand(ctx.defender, 1);
      },
    },
    boost: {
      force: 0, continuous: false, nowDraw: 1,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'mrx_syndicate_takedown', name: 'Syndicate Takedown', type: 'ultra', owner: 'mrx', gaugeCost: 3,
    range: [1, 5], pow: 6, spd: 4, arm: 0, grd: 3,
    text: 'Ignore Guard.\nHit: Push 3.',
    boostText: '[+] +2 POW, +0~1 RNG.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    boost: { force: 1, continuous: true, rangeMaxBonus: 1, statMods: { pow: 2 } },
  },
];

const SHIVA = [
  {
    key: 'shiva_final_crash', name: 'Final Crash', type: 'special', owner: 'shiva',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 2,
    text: 'Before: Advance 2.',
    boostText: '[+] Now: Advance 2. +1 POW.',
    hooks: { before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); } },
    boost: {
      force: 0, continuous: true, statMods: { pow: 1 },
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true); },
    },
  },
  {
    key: 'shiva_atemi_parry', name: 'Atemi Parry', type: 'special', owner: 'shiva',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 3,
    text: 'If the opponent initiated, +2 SPD and +1 ARM.',
    boostText: '[+] +1 SPD, +2 GRD.',
    hooks: { spdBonusIfDefending: 2, armBonusIfDefending: 1 },
    boost: { force: 0, continuous: true, statMods: { spd: 1, grd: 2 } },
  },
  {
    key: 'shiva_spirit_palm', name: 'Spirit Palm', type: 'special', owner: 'shiva',
    range: [1, 3], pow: 4, spd: 4, arm: 0, grd: 3,
    text: 'Ignore Armor.\nHit: Push 1.',
    boostText: '[+] +1 POW, +1 GRD.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, grd: 1 } },
  },
  {
    key: 'shiva_kuchuu_tenkyaku', name: 'Kuchuu Tenkyaku', type: 'special', owner: 'shiva',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 2,
    text: 'Before: Close 1.\nHit: Draw 1.',
    boostText: 'Close 1, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      hit(ctx) { ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 1); },
    },
  },
  {
    key: 'shiva_shadow_clone_mirage', name: 'Shadow Clone Mirage', type: 'special', owner: 'shiva',
    range: [1, 3], pow: 3, spd: 6, arm: 0, grd: 1,
    text: 'After: Retreat 1.',
    boostText: 'Retreat 1. Add this card to your Gauge.',
    hooks: { after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1); } },
    boost: {
      force: 0, continuous: false, toGaugeInstead: true,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1); },
    },
  },
  {
    key: 'shiva_shin_final_crash', name: 'Shin Final Crash', type: 'ultra', owner: 'shiva', gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 5, arm: 0, grd: 3,
    text: 'Before: Advance 2.\nHit: Push 2.',
    boostText: '[+] +2 SPD. Hit: Gain Advantage.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: true, statMods: { spd: 2 },
      onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Shin Final Crash boost'); },
    },
  },
  {
    key: 'shiva_senretsu_spirit_dance', name: 'Senretsu Spirit Dance', type: 'ultra', owner: 'shiva', gaugeCost: 3,
    range: [1, 2], pow: 6, spd: 5, arm: 0, grd: 4,
    text: 'Before: Close 1. Ignore Guard.',
    boostText: '[+] +2 POW, +2 SPD.',
    hooks: {
      ignoreGuard: true,
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2, spd: 2 } },
  },
];

const NORA = [
  {
    key: 'nora_electric_lash', name: 'Electric Lash', type: 'special', owner: 'nora',
    range: [2, 4], pow: 4, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Push 1.',
    boostText: '[+] +0~1 RNG, +1 GRD.',
    hooks: { hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); } },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { grd: 1 } },
  },
  {
    key: 'nora_leather_snare', name: 'Leather Snare', type: 'special', owner: 'nora',
    range: [2, 4], pow: 3, spd: 4, arm: 0, grd: 3,
    text: 'Hit: Push 2 or Pull 1 (not past you).',
    boostText: 'Push 2 or Pull 1.',
    hooks: {
      hitChoice: {
        promptText: 'Leather Snare — Hit:',
        options: [
          { key: 'push2', label: 'Push 2' },
          { key: 'pull1', label: 'Pull 1' },
        ],
        resolve(ctx, choiceKey) {
          if (choiceKey === 'pull1') ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 1);
          else ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        },
      },
    },
    boost: {
      force: 0, continuous: false, choice: { kind: 'push_pull', amount: 2, pullAmount: 1 },
      resolve(ctx) {
        if (ctx.pushPullDirection === 'pull') ctx.engine.pullTowardWithoutPassing(ctx.opponent, ctx.player, 1);
        else ctx.engine.pushAway(ctx.opponent, ctx.player, 2);
      },
    },
  },
  {
    key: 'nora_crack_the_whip', name: 'Crack the Whip', type: 'special', owner: 'nora',
    range: [2, 5], pow: 3, spd: 3, arm: 0, grd: 2,
    text: 'Ignore Armor.\nAfter: Upgrade 1 Galsia to Galsiaaaaa! (or place 1 Galsia adjacent to you if you have none).',
    boostText: '[+] +0~1 RNG, +1 POW. Sustain: If you were not Stunned.',
    hooks: {
      ignoreArmor: true,
      after(ctx) {
        if (!ctx.engine || typeof ctx.engine.upgradeGalsia !== 'function') return;
        const upgraded = ctx.engine.upgradeGalsia(ctx.attacker, 1, 'Crack the Whip');
        if (upgraded === 0 && (!Array.isArray(ctx.attacker.galsias) || ctx.attacker.galsias.length === 0)) {
          const dir = ctx.attacker.pos < ctx.defender.pos ? 1 : -1;
          const sp = ctx.engine.clampPos(ctx.attacker.pos + dir);
          const fallback = ctx.engine.clampPos(ctx.attacker.pos - dir);
          const target = sp !== ctx.defender.pos ? sp : fallback;
          ctx.engine.placeGalsia(ctx.attacker, target, false, 'Crack the Whip');
        }
      },
    },
    boost: { force: 1, continuous: true, rangeMaxBonus: 1, statMods: { pow: 1 }, sustainIfNotStunned: true },
  },
  {
    key: 'nora_armored_rise', name: 'Armored Rise', type: 'special', owner: 'nora',
    range: [1, 2], pow: 4, spd: 3, arm: 1, grd: 3,
    text: 'If the opponent initiated, +2 ARM and +2 GRD.\nHit: Push 2.',
    boostText: '[+] Now: Retreat 2. +1 GRD.',
    hooks: {
      armBonusIfDefending: 2,
      grdBonusIfDefending: 2,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: {
      force: 0, continuous: true, statMods: { grd: 1 },
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'nora_galsia_ambush', name: 'Galsia Ambush', type: 'special', owner: 'nora',
    range: [1, 3], pow: 3, spd: 5, arm: 0, grd: 2,
    text: 'Before: Retreat 1.\nAfter: Place 1 Galsia on the space you left (or adjacent to the opponent).',
    boostText: 'Place 1 Galsia within Range 1-3 of you, then Strike.',
    hooks: {
      before(ctx) {
        if (ctx.attacker.strikeState) ctx.attacker.strikeState._noraRetreatedFrom = ctx.attacker.pos;
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
      },
      after(ctx) {
        if (!ctx.engine || typeof ctx.engine.placeGalsia !== 'function') return;
        const left = ctx.attacker.strikeState ? ctx.attacker.strikeState._noraRetreatedFrom : null;
        if (left != null && left !== ctx.defender.pos && (!Array.isArray(ctx.attacker.galsias) || !ctx.attacker.galsias.some(g => g.pos === left))) {
          ctx.engine.placeGalsia(ctx.attacker, left, false, 'Galsia Ambush');
          return;
        }
        const dir = ctx.attacker.pos < ctx.defender.pos ? -1 : 1;
        const cands = [ctx.defender.pos + dir, ctx.defender.pos - dir]
          .filter(s => s >= 0 && s < 9 && s !== ctx.defender.pos && (!Array.isArray(ctx.attacker.galsias) || !ctx.attacker.galsias.some(g => g.pos === s)));
        if (cands.length > 0) ctx.engine.placeGalsia(ctx.attacker, cands[0], false, 'Galsia Ambush');
      },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      choice: { kind: 'galsia_space', minRange: 1, maxRange: 3 },
      resolve(ctx) {
        if (!ctx.engine || typeof ctx.engine.placeGalsia !== 'function') return;
        let sp = ctx.galsiaSpace;
        if (sp == null) {
          const valid = ctx.engine.getValidGalsiaSpaces(ctx.player, ctx.opponent, 1, 3);
          if (valid.length > 0) {
            valid.sort((a, b) => Math.abs(a - ctx.opponent.pos) - Math.abs(b - ctx.opponent.pos));
            sp = valid[0];
          }
        }
        if (sp != null) ctx.engine.placeGalsia(ctx.player, sp, false, 'Galsia Ambush');
      },
    },
  },
  {
    key: 'nora_lightning_barrage', name: 'Lightning Barrage', type: 'ultra', owner: 'nora', gaugeCost: 2,
    range: [2, 5], pow: 5, spd: 4, arm: 0, grd: 2,
    text: 'Hit: Push 2. Draw 1.',
    boostText: 'Retreat 2. Add this card to your Gauge.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.draw(ctx.attacker, 1);
      },
    },
    boost: {
      force: 0, continuous: false, toGaugeInstead: true,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'nora_galsiaaaaa_riot', name: 'Galsiaaaaa! Riot', type: 'ultra', owner: 'nora', gaugeCost: 3,
    range: [2, 5], pow: 6, spd: 4, arm: 0, grd: 2,
    text: 'Before: Upgrade all Galsias to Galsiaaaaa!.\nIf a Galsiaaaaa! is on or adjacent to the opponent, +2 POW and Ignore Armor.\nHit: Push 3.',
    boostText: '[+] Now: Place 1 Galsiaaaaa! adjacent to the opponent. +1 POW, +0~1 RNG.',
    hooks: {
      before(ctx) {
        if (ctx.engine && typeof ctx.engine.upgradeGalsia === 'function') {
          ctx.engine.upgradeGalsia(ctx.attacker, 2, 'Galsiaaaaa! Riot');
        }
        if (ctx.attacker && ctx.defender && Array.isArray(ctx.attacker.galsias) && ctx.attacker.galsias.some(g => g.buffed && Math.abs(g.pos - ctx.defender.pos) <= 1)) {
          if (ctx.attStats) {
            ctx.attStats.pow = (ctx.attStats.pow || 0) + 2;
            ctx.attStats.ignoreArmor = true;
          }
        }
      },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    boost: {
      force: 1, continuous: true, rangeMaxBonus: 1, statMods: { pow: 1 },
      resolve(ctx) {
        if (!ctx.engine || typeof ctx.engine.placeGalsia !== 'function') return;
        const dir = ctx.player.pos < ctx.opponent.pos ? -1 : 1;
        const cands = [ctx.opponent.pos + dir, ctx.opponent.pos - dir]
          .filter(s => s >= 0 && s < 9 && s !== ctx.opponent.pos && (!Array.isArray(ctx.player.galsias) || !ctx.player.galsias.some(g => g.pos === s)));
        if (cands.length > 0) ctx.engine.placeGalsia(ctx.player, cands[0], true, 'Galsiaaaaa! Riot');
        else ctx.engine.upgradeGalsia(ctx.player, 1, 'Galsiaaaaa! Riot');
      },
    },
  },
];

const JET = [
  {
    key: 'jet_jet_swoop', name: 'Jet Swoop', type: 'special', owner: 'jet',
    range: [2, 5], pow: 3, spd: 4, arm: 0, grd: 1,
    text: 'Before: Close 2.\nAfter: Retreat 2.',
    boostText: 'Retreat 2. Draw 1.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: {
      force: 0, continuous: false, nowDraw: 1,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'jet_hover_tackle', name: 'Hover Tackle', type: 'special', owner: 'jet',
    range: [2, 4], pow: 4, spd: 4, arm: 0, grd: 1,
    text: 'Before: Advance 2.\nHit: Push 1.\nAfter: Retreat 1.',
    boostText: '[+] Now: Retreat 2. +1 SPD.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: {
      force: 0, continuous: true, statMods: { spd: 1 },
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'jet_thruster_backdraft', name: 'Thruster Backdraft', type: 'special', owner: 'jet',
    range: [1, 3], pow: 3, spd: 5, arm: 0, grd: 2,
    text: 'If the opponent initiated, +2 SPD.\nHit: Push 2. Retreat 1.',
    boostText: '[+] +1 SPD, +2 GRD.',
    hooks: {
      spdBonusIfDefending: 2,
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
      },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1, grd: 2 } },
  },
  {
    key: 'jet_rocket_grab', name: 'Rocket Grab', type: 'special', owner: 'jet',
    range: [2, 4], pow: 3, spd: 4, arm: 0, grd: 2,
    text: 'Ignore Armor.\nHit: Pull 1 (not past you), then Retreat 2.',
    boostText: '[+] +0~1 RNG, +1 POW.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 1);
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2);
      },
    },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { pow: 1 } },
  },
  {
    key: 'jet_afterburner_flare', name: 'Afterburner Flare', type: 'special', owner: 'jet',
    range: [3, 6], pow: 3, spd: 4, arm: 0, grd: 1,
    text: 'After: Retreat 2.',
    boostText: '[+] +1 SPD, +0~1 RNG. Sustain: If you were not Stunned.',
    hooks: {
      afterSelfMove: { mode: 'retreat_up_to', min: 0, max: 2 },
    },
    boost: { force: 1, continuous: true, statMods: { spd: 1 }, rangeMaxBonus: 1, sustainIfNotStunned: true },
  },
  {
    key: 'jet_mach_divebomb', name: 'Mach Divebomb', type: 'ultra', owner: 'jet', gaugeCost: 2,
    range: [2, 5], pow: 4, spd: 5, arm: 0, grd: 2,
    text: 'Before: Close 3.\nHit: Retreat 3.',
    boostText: 'Retreat 3, then Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); },
      hit(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 3); },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 3); },
    },
  },
  {
    key: 'jet_supersonic_blitz', name: 'Supersonic Blitz', type: 'ultra', owner: 'jet', gaugeCost: 3,
    range: [3, 6], pow: 5, spd: 5, arm: 0, grd: 2,
    text: 'Before: Close 2. Ignore Guard.\nAfter: Retreat 2.',
    boostText: '[+] +2 POW, +2 SPD.',
    hooks: {
      ignoreGuard: true,
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2, spd: 2 } },
  },
];

// === AXL LOW (owner: 'axl') === RECOVERED from EXdata.xlsx "Axl Low" sheet
// after this array was accidentally lost during an earlier merge step this
// session. Verified 2026-08-13. Note: this is a base-game character (was
// already in the POC before the SF/GG work began) — several engine.js hooks
// (pullTowardWithoutPassing, selfBoostAndSustainAfterHit, grantsBurstAction,
// afterStunCheck) were originally BUILT for these exact cards, per their own
// comments, so this reconstruction uses those same hooks as designed.
const AXL = [
  {
    key: 'axl_bomber', name: 'Axl Bomber', type: 'special', owner: 'axl',
    range: [1, 2], pow: 4, spd: 3, arm: 0, grd: 5,
    text: 'If you initiated, +2 POW.\nHit: Advance 2. You may spend [1]. If you do, Advantage.',
    boostText: '[+] +1 POW\nAfter: If the opponent is stunned, draw 1.',
    notes: 'Opponents can still be stunned if you go second.',
    hooks: {
      powBonusIfInitiating: 2,
      hit(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
      optionalGaugeSpend: { amount: 1, grantsAdvantage: true },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { pow: 1 }, drawIfOpponentStunnedThisStrike: 1 }
  },
  {
    key: 'rainwater', name: 'Rainwater', type: 'special', owner: 'axl',
    range: [2, 4], pow: 4, spd: 4, arm: 0, grd: 3,
    text: 'Before: You may Retreat 1.\nHit: Retreat 1.',
    boostText: '[+] +1 SPD. Now: Advance or Retreat 1.',
    hooks: {
      optionalRetreat: 1,
      hit(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { spd: 1 }, choice: { kind: 'direction', amount: 1 },
      resolve(ctx) {
        if (ctx.moveDirection === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true);
        else ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
      } }
  },
  {
    key: 'sickle_flash', name: 'Sickle Flash', type: 'special', owner: 'axl', copies: 4,
    range: [3, 8], pow: 2, spd: 5, arm: 0, grd: 0,
    text: 'Hit: Push 1. If the opponent was Pushed fewer than 1 space, +2 POW.',
    boostText: 'Retreat 2 or 3.',
    hooks: {
      hit(ctx) {
        const before = ctx.defender.pos;
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        const moved = Math.abs(ctx.defender.pos - before);
        if (moved < 1) ctx.powBonus = (ctx.powBonus || 0) + 2;
      },
    },
    // Interactive "Retreat 2 or 3" choice so Axl can choose exact spacing.
    boost: { cancelable: true, force: 0, continuous: false, choice: { kind: 'self_retreat', min: 2, max: 3 },
      resolve(ctx) {
        const steps = ctx.advanceSteps != null ? Math.max(2, Math.min(3, ctx.advanceSteps)) : 3;
        ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
      }
    }
  },
  {
    key: 'snail', name: 'Snail', type: 'special', owner: 'axl',
    range: [2, 3], pow: 3, spd: 6, arm: 0, grd: 0,
    text: 'Hit: Push 1. Draw 1.',
    boostText: 'Advance 2 or 3.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); ctx.engine.draw(ctx.attacker, 1); },
    },
    // Interactive "Advance 2 or 3" choice so Axl doesn't overshoot into Range 1.
    boost: { cancelable: true, force: 0, continuous: false, choice: { kind: 'self_advance', min: 2, max: 3 },
      resolve(ctx) {
        const steps = ctx.advanceSteps != null ? Math.max(2, Math.min(3, ctx.advanceSteps)) : 3;
        ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
      }
    }
  },
  {
    key: 'winter_mantis', name: 'Winter Mantis', type: 'special', owner: 'axl',
    range: [1, 2], pow: 5, spd: 2, arm: 0, grd: 0,
    text: 'Ignore Guard, Armor.\nBefore: Pull 8 without pulling past yourself.\nHit: Advance 2.',
    boostText: 'Spend up to {2}. For each spent, Push 1 and draw 2.',
    hooks: {
      ignoreGuard: true, ignoreArmor: true,
      before(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 8); },
      hit(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
    },
    boost: { force: 0, continuous: false, optionalForceSpend: { max: 2 },
      resolve(ctx) {
        const n = ctx.bonusForceSpent || 0;
        if (n > 0) { ctx.engine.pushAway(ctx.opponent, ctx.player, n); ctx.engine.draw(ctx.player, n * 2); }
      }
    }
  },
  {
    key: 'one_vision', name: 'One Vision', type: 'ultra', owner: 'axl', gaugeCost: 4,
    range: [1, 2], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'Hit: Draw 4, Advantage.\nAfter: Play this as its Boost and sustain it.',
    boostText: '[+] Action: Discard this from play and take 3 actions; you cannot Cancel them.',
    notes: 'Striking will still end your turn, regardless of how many actions you have remaining.',
    hooks: {
      hit(ctx) { ctx.engine.draw(ctx.attacker, 4); ctx.engine.grantAdvantage(ctx.attacker, 'One Vision'); },
      selfBoostAndSustainAfterHit: true,
    },
    boost: { force: 0, continuous: true, grantsBurstAction: { extraActions: 3 } }
  },
  {
    key: 'sickle_storm', name: 'Sickle Storm', type: 'ultra', owner: 'axl', gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 4, arm: 3, grd: 3,
    text: 'Before: Close 1. Lose all Armor.\nAfter: If the opponent is stunned, Push 2.',
    boostText: 'Look at the top 3 cards of your deck. You may Boost or Strike with one of them (you cannot Cancel it). Discard the rest.',
    hooks: {
      selfArmorZero: true,
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      afterStunCheck(ctx, opponentWasStunned) {
        if (opponentWasStunned) ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
      },
    },
    boost: { force: 0, continuous: false, choice: { kind: 'deck_look' } }
  },
];

// === TESTAMENT (owner: 'testament') === Source: EXdata.xlsx "Testament" sheet, verified 2026-08-13
// INNATE/EXCEED STATUS: implemented 2026-08-16 via CHARACTERS.testament.normalsHitHook
// (generic "Normals gain an on-Hit effect" primitive, engine.js's activateStep).
// Innate: Your Normals have "Hit: You may Push or Pull 1."
// Exceed: Your Normals have "Hit: Draw 1. You may Push or Pull 1."

const TESTAMENT = [
  {
    key: 'grave_reaper', name: 'Grave Reaper', type: 'special', owner: 'testament',
    range: [1, 5], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before, Range 1: Push 3.\nHit: Draw 2. Add a card from your hand to your Gauge.',
    boostText: '[+] +4 GRD.\nNow: Retreat up to 2.',
    hooks: {
      before(ctx) {
        if (ctx.engine.range(ctx.attacker, ctx.defender) === 1) {
          ctx.engine.pushAway(ctx.defender, ctx.attacker, 3);
        }
      },
      hit(ctx) {
        ctx.engine.draw(ctx.attacker, 2);
        ctx.engine.addLowestCardFromHandToGauge(ctx.attacker, 'Grave Reaper');
      },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { grd: 4 }, choice: { kind: 'self_retreat', min: 0, max: 2 },
      resolve(ctx) {
        const steps = ctx.advanceSteps != null ? ctx.advanceSteps : 2;
        if (steps > 0) ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
      }
    }
  },
  {
    key: 'scythe_swing', name: 'Scythe Swing', type: 'special', owner: 'testament',
    range: [2, 4], pow: 5, spd: 2, arm: 0, grd: 5,
    text: 'Hit: Push or Pull 1.\nAfter: Close or Retreat 1.',
    boostText: '[+] Cleanup: If you were not stunned, you may return your attack to your hand. If you do, add this to your Gauge.',
    hooks: {
      interactiveHit: 'grasp_move', moveMin: 1, moveMax: 1,
      afterSelfMove: { mode: 'close_or_retreat', amount: 1 },
    },
    boost: { cancelable: true, force: 0, continuous: true, onCleanupReturnAttackToHandAndGauge: true }
  },
  {
    key: 'unholy_diver', name: 'Unholy Diver', type: 'special', owner: 'testament',
    range: [2, 3], pow: 1, spd: 6, arm: 0, grd: 0,
    text: 'After: If you hit, you may play this as its Boost and sustain it (performing its Now effect).',
    boostText: '[+] Now: Advance or Retreat 1.\nHit: +1 POW. Advantage.',
    hooks: {
      selfBoostAndSustainAfterHit: true,
    },
    boost: { force: 0, continuous: true, choice: { kind: 'direction', amount: 1 },
      resolve(ctx) {
        if (ctx.moveDirection === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true);
        else ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
      },
      onHit(ctx) { ctx.powBonus = (ctx.powBonus || 0) + 1; ctx.engine.grantAdvantage(ctx.player, 'Unholy Diver boost'); }
    }
  },
  {
    key: 'arbiter_sign_falling', name: 'Arbiter Sign - Falling', type: 'special', owner: 'testament',
    range: [3, 6], pow: 5, spd: 3, arm: 0, grd: 3,
    text: 'Ignore Armor.\nHit: The opponent must discard a random card.',
    boostText: '[+] +1 SPD.\nNow: Look at the top card of your opponent\'s deck. You may discard it.',
    hooks: {
      ignoreArmor: true,
      hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { spd: 1 }, choice: { kind: 'opp_deck_peek', mayDiscard: true } }
  },
  {
    key: 'arbiter_sign_rising', name: 'Arbiter Sign - Rising', type: 'special', owner: 'testament',
    range: [3, 6], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Hit: Draw 1.\nAfter: If the opponent is stunned, Advantage.',
    boostText: 'Return a card from your Gauge to your hand. Add this to your Gauge.',
    hooks: {
      hit(ctx) { ctx.engine.draw(ctx.attacker, 1); },
      afterStunCheck(ctx, opponentWasStunned) {
        if (opponentWasStunned) ctx.engine.grantAdvantage(ctx.attacker, 'Arbiter Sign - Rising');
      },
    },
    boost: { cancelable: true, force: 0, continuous: false, choice: { kind: 'zone_to_hand', zone: 'gauge', count: 1 }, toGaugeInstead: true }
  },
  {
    key: 'calamity_one', name: 'Calamity One', type: 'ultra', owner: 'testament', gaugeCost: 2,
    range: [1, 2], pow: 5, spd: 3, arm: 0, grd: 4,
    text: 'Before: You may return a card from your Gauge to your hand. If you do, +2 POW.',
    boostText: 'Strike; after the opponent sets their attack (but before reveal), you may draw 1 or Advance 2.',
    hooks: {
      beforeZonePick: { from: 'gauge', to: 'hand', count: 1, optional: true, powBonusIfMoved: 2 },
    },
    boost: {
      force: 0, continuous: false, triggersStrike: true,
      *postDefenderSetTrigger(engine, player, opponent) {
        const choice = yield {
          type: 'named_choice_effect',
          playerId: player.id,
          promptText: 'Calamity One (before reveal) — Choose:',
          options: [
            { key: 'draw', label: 'Draw 1' },
            { key: 'advance', label: 'Advance 2' },
          ],
          allowDecline: true,
        };
        if (choice === 'draw') {
          engine.draw(player, 1);
          engine.logMsg(`${player.name} draws 1 (Calamity One boost).`, 'draw', player.id);
        } else if (choice === 'advance') {
          engine.advanceSelf(player, opponent, 2, true);
          engine.logMsg(`${player.name} advances 2 (Calamity One boost).`, 'move', player.id);
        }
      },
    }
  },
  {
    key: 'nostrovia', name: 'Nostrovia', type: 'ultra', owner: 'testament', gaugeCost: 4,
    range: [3, 3], pow: 6, spd: 5, arm: 0, grd: 0,
    text: 'Hit: Push 2; if the opponent was Pushed fewer than 2 spaces, +2 POW.',
    boostText: '[+] +0~1 RNG.\nNow: Add the top card of your deck to your Gauge. Retreat 1.',
    hooks: {
      hit(ctx) {
        const before = ctx.defender.pos;
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        const moved = Math.abs(ctx.defender.pos - before);
        if (moved < 2) ctx.powBonus = (ctx.powBonus || 0) + 2;
      },
    },
    // "+0~1RNG" auto-resolves to +1 per this codebase's convention.
    boost: { force: 0, continuous: true, rangeMaxBonus: 1,
      resolve(ctx) {
        ctx.engine.addTopDeckToGauge(ctx.player, 'Nostrovia');
        ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
      }
    }
  },
];

// === POTEMKIN (owner: 'potemkin') === Source: EXdata.xlsx "Potemkin" sheet, verified 2026-08-13
// INNATE/EXCEED STATUS: implemented 2026-08-16 via CHARACTERS.potemkin.rangeConditionalStatBonus
// (generic "range-conditional stat bonus on ALL attacks, not just Criticals" primitive,
// engine.js's liveStats) + the pre-existing onExceed(engine, player, opponent) Close 2.

const POTEMKIN = [
  {
    key: 'garuda_impact', name: 'Garuda Impact', type: 'special', owner: 'potemkin',
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Advantage. The opponent must discard 2 cards.',
    boostText: 'Close 1. Draw 1.',
    hooks: {
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Garuda Impact'); ctx.engine.randomDiscardFromHand(ctx.defender, 2); },
    },
    boost: { cancelable: true, force: 0, continuous: false,
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 1); ctx.engine.draw(ctx.player, 1); }
    }
  },
  {
    key: 'hammer_fall', name: 'Hammer Fall', type: 'special', owner: 'potemkin',
    range: [1, 1], pow: 2, spd: 3, arm: 1, grd: 3,
    text: 'Before: Close 3.',
    boostText: '[+] +0~1 RNG.\nHit: Push or Pull 1.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); },
    },
    boost: { cancelable: true, force: 0, continuous: true, rangeMaxBonus: 1, onHitChoice: 'push_pull_1' }
  },
  {
    key: 'heat_knuckle', name: 'Heat Knuckle', type: 'special', owner: 'potemkin',
    range: [1, 2], pow: 5, spd: 1, arm: 0, grd: 5,
    text: 'Before: If you were hit, Pull 2 without pulling past yourself.\nHit: Push 3.',
    boostText: '[+] Now: Close 1.\nAt the start of your turn, add this to your Gauge.',
    hooks: {
      before(ctx) {
        if (!ctx.attacker.strikeState.wasHit) return;
        ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 2);
      },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); },
    },
    boost: { force: 0, continuous: true, expireToGaugeAtStartOfNextTurn: true,
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 1); }
    }
  },
  {
    key: 'mega_fist', name: 'Mega Fist', type: 'special', owner: 'potemkin',
    range: [1, 1], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: Advance 1 or 2.\nHit: Draw 2.',
    boostText: '[+] +1 POW and Ignore Armor.',
    hooks: {
      beforeInteractiveMove: { kind: 'advance', min: 1, max: 2 },
      hit(ctx) { ctx.engine.draw(ctx.attacker, 2); },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { pow: 1 }, ignoreArmor: true }
  },
  {
    key: 'potemkin_buster', name: 'Potemkin Buster', type: 'special', owner: 'potemkin',
    range: [1, 2], pow: 6, spd: 3, arm: 0, grd: 3,
    text: 'You cannot be Pushed or Pulled.\nHit: The opponent must discard a random card.',
    boostText: '[+] Attacks at Range 4+ do not hit you.\nAt the start of your turn, add this to your Gauge.',
    hooks: {
      movementImmune: true,
      hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); },
    },
    boost: { cancelable: true, force: 0, continuous: true, rangeImmuneRanges: [4, 5, 6, 7, 8], expireToGaugeAtStartOfNextTurn: true }
  },
  {
    key: 'slide_head', name: 'Slide Head', type: 'special', owner: 'potemkin',
    range: [1, 8], pow: 0, spd: 2, arm: 1, grd: 4,
    text: 'Hit: The opponent must discard a random card.\nAfter: Close 2.',
    boostText: '[+] If you initiated, +1 SPD. Otherwise, +4 GRD.\nNow: Close 1.',
    hooks: {
      hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); },
      after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 0, continuous: true, initiatorStatMods: { spd: 1 }, defenderStatMods: { grd: 4 },
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 1); }
    }
  },
  {
    key: 'giganter_kai', name: 'Giganter Kai', type: 'ultra', owner: 'potemkin', gaugeCost: 2,
    range: [2, 4], pow: 4, spd: 1, arm: 3, grd: 4,
    text: 'Attacks at Range 4+ do not hit you.\nAfter: Close 3, Advantage.',
    boostText: '[+] +4 ARM.\nNow: Close 1.',
    hooks: {
      rangeImmuneRanges: [4, 5, 6, 7, 8],
      after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); ctx.engine.grantAdvantage(ctx.attacker, 'Giganter Kai'); },
    },
    boost: { force: 0, continuous: true, statMods: { arm: 4 },
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 1); }
    }
  },
  {
    key: 'heavenly_potemkin_buster', name: 'Heavenly Potemkin Buster', type: 'ultra', owner: 'potemkin', gaugeCost: 4,
    range: [1, 1], pow: 11, spd: 0, arm: 0, grd: 7,
    text: 'Before: Advance 3.',
    boostText: '[+] If you initiated, +2 POW. Otherwise, +3 ARM.\nNow: Close 1.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true); },
    },
    boost: { force: 0, continuous: true, initiatorStatMods: { pow: 2 }, defenderStatMods: { arm: 3 },
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 1); }
    }
  },
];

// === LEO WHITEFANG (owner: 'leo') === Source: EXdata.xlsx "Leo Whitefang" sheet, verified 2026-08-13
// INNATE/EXCEED STATUS: implemented via CHARACTERS.leo (may_exceed_choice, cardCleanupFor Revert, revertOnNonStrikeTurn).

const LEO = [
  {
    key: 'blitzschlag', name: 'Blitzschlag', type: 'special', owner: 'leo',
    range: [1, 3], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'If this was a Wild Swing, double its Speed bonuses.\nHit: Advantage.',
    boostText: 'Advance or Retreat 1 or 2.',
    hooks: {
      spdBonusMultiplier(_owner, _card, info) { return (info && info.fromWildSwing) ? 2 : 1; },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Blitzschlag'); },
    },
    boost: { cancelable: true, force: 0, continuous: false, choice: { kind: 'self_move_up_to', min: 1, max: 2 },
      resolve(ctx) {
        const steps = ctx.advanceSteps != null ? ctx.advanceSteps : 2;
        if (ctx.moveDirection === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, steps, true);
        else ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
      }
    }
  },
  {
    key: 'eisensturm', name: 'Eisensturm', type: 'special', owner: 'leo',
    range: [1, 2], pow: 5, spd: 3, arm: 1, grd: 4,
    text: 'After: Close 1.\nCleanup, Exceed Mode: Draw 1. Revert.',
    boostText: 'Draw 2. You may place a card from your hand on top of your deck.',
    hooks: {
      after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: { cancelable: true, force: 0, continuous: false, nowDraw: 2, choice: { kind: 'hand_to_deck_top', optional: true } }
  },
  {
    key: 'gravierte_würde', name: 'Gravierte Würde', type: 'special', owner: 'leo',
    range: [2, 6], pow: 5, spd: 2, arm: 0, grd: 5,
    text: 'After: Close 2.\nCleanup, Exceed Mode: Draw 1. Revert.',
    boostText: 'Exceed (at no cost). Add this to your Gauge and take another action.',
    hooks: {
      after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 0, continuous: false, bonusAction: true, toGaugeInstead: true,
      resolve(ctx) { ctx.engine.forceExceed(ctx.player); } }
  },
  {
    key: 'kahn_schild', name: 'Kahn Schild', type: 'special', owner: 'leo',
    range: [1, 2], pow: 3, spd: 1, arm: 0, grd: 6,
    text: 'Exceed Mode: -2SPD, +2ARM\nBefore: If you were hit, Close up to 2.',
    boostText: '[+] Stun Immunity.\nNow: Draw 2.',
    hooks: {
      liveStatMods(owner) { return owner.exceeded ? { spd: -2, arm: 2 } : {}; },
      before(ctx) {
        if (!ctx.attacker.strikeState.wasHit) return;
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
      },
    },
    boost: { cancelable: true, force: 0, continuous: true, stunImmune: true, nowDraw: 2 }
  },
  {
    key: 'zweites_kaltes_gestöber', name: 'Zweites Kaltes Gestöber', type: 'special', owner: 'leo',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: Advance 2. If you Advanced past the opponent, Exceed (at no cost).\nHit: Advantage.',
    boostText: '[+] +1 POW, +1 SPD.\nNow: Reveal your hand.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        const after = ctx.attacker.pos < ctx.defender.pos;
        if (before !== after) {
          ctx.sideSwapped = true;
          ctx.engine.forceExceed(ctx.attacker);
        }
      },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Zweites Kaltes Gestöber'); },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { pow: 1, spd: 1 },
      resolve(ctx) { ctx.engine.recordHandReveal(ctx.player); } }
  },
  {
    key: 'leidenschaft_des_dirigenten', name: 'Leidenschaft des Dirigenten', type: 'ultra', owner: 'leo', gaugeCost: 3,
    range: [1, 2], pow: 6, spd: 0, arm: 0, grd: 0,
    text: 'Attacks at Range 2 do not hit you.',
    boostText: '[+] Your Wild Swings have +2 POW.\nNow: Strike.',
    hooks: { rangeImmuneRanges: [2] },
    boost: { force: 0, continuous: true, wildSwingStatMods: { pow: 2 }, triggersStrike: true }
  },
  {
    key: 'stahlwirbel', name: 'Stahlwirbel', type: 'ultra', owner: 'leo', gaugeCost: 4,
    range: [2, 8], pow: 6, spd: 0, arm: 0, grd: 0,
    text: 'If this is invalid, draw 1 (before replacing it).\nExceed Mode: Multiply this attack\'s Speed bonuses by 10.',
    boostText: '[+] Your Wild Swings have +2 SPD.\nNow: Strike.',
    hooks: {
      drawIfInvalid: 1,
      spdBonusMultiplier(owner) { return owner.exceeded ? 10 : 1; },
    },
    boost: { force: 0, continuous: true, wildSwingStatMods: { spd: 2 }, triggersStrike: true }
  },
];

// === MILLIA RAGE (owner: 'millia') === Source: EXdata.xlsx "Millia Rage" sheet, verified 2026-08-13
// INNATE/EXCEED STATUS: implemented 2026-08-16 via a new generic "pick one of N named
// effects" yield (`named_choice_effect`, CHARACTERS.millia.onAfterStrike) — see
// engine.js's onAfterStrike dispatch.

const MILLIA = [
  {
    key: 'bad_moon', name: 'Bad Moon', type: 'special', owner: 'millia',
    range: [1, 1], pow: 4, spd: 6, arm: 0, grd: 0,
    text: 'If you initiated, Ignore Armor.\nBefore: Advance 1 or 2.',
    boostText: '[+] Now: Draw 1.\nHit: Spend up to {3}. For each spent, +1 POW and Push 1.',
    hooks: {
      before(ctx) {
        if (ctx.attacker.id === ctx.strikeInitiator.id && ctx.attStats) {
          ctx.attStats.ignoreArmor = true;
        }
      },
      beforeInteractiveMove: { kind: 'advance', min: 1, max: 2 },
    },
    boost: { cancelable: true, force: 0, continuous: true, nowDraw: 1,
      optionalForceSpendForPowOnHit: { max: 3, powPerForce: 1, pushPerForce: 1 },
    }
  },
  {
    key: 'iron_savior', name: 'Iron Savior', type: 'special', owner: 'millia',
    range: [1, 2], pow: 5, spd: 2, arm: 0, grd: 5,
    text: 'Before: Close 3.\nAfter: If the opponent is stunned, they must discard a random card.',
    boostText: '[+] Before: Advance or Retreat 1.\nHit: Advantage.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); },
      afterStunCheck(ctx, opponentWasStunned) {
        if (opponentWasStunned) ctx.engine.randomDiscardFromHand(ctx.defender, 1);
      },
    },
    boost: { cancelable: true, force: 0, continuous: true,
      grantsBeforeInteractiveMove: { kind: 'advance_or_retreat', amount: 1, optional: false },
      onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Iron Savior boost'); }
    }
  },
  {
    key: 'low_kick', name: 'Low Kick', type: 'special', owner: 'millia',
    range: [1, 1], pow: 2, spd: 7, arm: 0, grd: 0,
    text: 'Hit: Advantage.',
    boostText: 'Advance 1. Draw 1. Take another action.',
    hooks: {
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Low Kick'); },
    },
    boost: { force: 0, continuous: false, bonusAction: true,
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true); ctx.engine.draw(ctx.player, 1); }
    }
  },
  {
    key: 'swing_braid', name: 'Swing Braid', type: 'special', owner: 'millia',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: Advance 2. If you Advanced past the opponent, Ignore Guard.',
    boostText: '[+] +1 SPD.\nNow: You may Pull 1.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        const after = ctx.attacker.pos < ctx.defender.pos;
        if (before !== after) {
          ctx.sideSwapped = true;
          ctx.ignoreGuardThisHit = true;
          if (ctx.attStats) ctx.attStats.ignoreGuard = true;
        }
      },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { spd: 1 },
      // Note: auto-pulls 1 (close-range rushdown convention for "Now: You may Pull 1").
      resolve(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.opponent, ctx.player, 1); } }
  },
  {
    key: 'tandem_top', name: 'Tandem Top', type: 'special', owner: 'millia',
    range: [2, 4], pow: 3, spd: 4, arm: 0, grd: 4,
    text: 'Hit: Draw 2.\nAfter: You may Advance or Retreat 2.',
    boostText: 'Advance or Retreat 2. If you Advanced past the opponent, draw 1 and return this to your hand.',
    hooks: {
      hit(ctx) { ctx.engine.draw(ctx.attacker, 2); },
      afterSelfMove: { mode: 'advance_or_retreat', amount: 2 },
    },
    boost: { cancelable: true, force: 0, continuous: false, choice: { kind: 'direction', amount: 2 },
      resolve(ctx) {
        const beforeSide = ctx.player.pos < ctx.opponent.pos;
        if (ctx.moveDirection === 'advance') {
          ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true);
          const afterSide = ctx.player.pos < ctx.opponent.pos;
          if (beforeSide !== afterSide) {
            ctx.engine.draw(ctx.player, 1);
            ctx.returnBoostToHand = true;
          }
        } else {
          ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
        }
      }
    }
  },
  {
    key: 'winger', name: 'Winger', type: 'ultra', owner: 'millia', gaugeCost: 3,
    range: [1, 2], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'Hit, Range 1: +2 POW.\nAfter: Advance 2.',
    boostText: '[+] +1 SPD.\nHit: You may draw 1 or gain Advantage.',
    hooks: {
      hit(ctx) {
        if (ctx.engine.range(ctx.attacker, ctx.defender) === 1) {
          ctx.powBonus = (ctx.powBonus || 0) + 2;
        }
      },
      after(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { spd: 1 }, hitChoice: 'draw_or_advantage' }
  },
  {
    key: 'septem_voices', name: 'Septem Voices', type: 'ultra', owner: 'millia', gaugeCost: 2,
    range: [2, 4], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Hit: Push or Pull 1. Draw 1. The opponent must discard a random card.',
    boostText: '[+] +1 POW.\nHit: Push or Pull 1. The opponent must discard a random card.',
    hooks: {
      interactiveHit: 'grasp_move', moveMin: 1, moveMax: 1,
      afterInteractiveMove(ctx) {
        ctx.engine.draw(ctx.attacker, 1);
        ctx.engine.randomDiscardFromHand(ctx.defender, 1);
      },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { pow: 1 },
      onHit(ctx) {
        ctx.engine.pushAway(ctx.opponent, ctx.player, 1);
        ctx.engine.randomDiscardFromHand(ctx.opponent, 1);
      }
    }
  },
];

// ============================================================
// SEASON 4 — GUILTY GEAR STRIVE (the rest of the cast)
// ============================================================
// Source: EXdata.xlsx, one sheet per fighter, transcribed 2026-08-17 — the same
// pass and the same rules the Season 5 block below documents: `text`/`boostText`
// are the workbook's own wording, and anything the engine can't express yet gets
// a `// DEFERRED:` comment on the card instead of being quietly dropped.
//
// This block REPLACED an earlier draft of Chipp/Ky/Anji/May/Ramlethal whose card
// names, stats and text were invented rather than transcribed (the workbook was
// not present in that session). Do not restore it; every card below is checked
// against its sheet.
//
// Set-wide conventions for the GGST cast, from the workbook's "Normals (GG)" sheet:
//   - every Boost in the set costs {0} Force, so `boost.force` is 0 throughout;
//   - a 'C' in the sheet's Cncl column becomes `cancelable: true` (see the Cancel
//     mechanic in HANDOFF.md §4b);
//   - a Boost whose text starts with "[+]" is a Continuous Boost.
// Cards with no Cost cell are Specials; a "[N]" Cost is an Ultra with `gaugeCost: N`.

const CHIPP = [
  {
    key: 'chipp_alpha_blade', name: 'Alpha Blade', type: 'special', owner: 'chipp',
    range: [1, 2], pow: 1, spd: 6, arm: 0, grd: 0,
    text: 'Before: Advance 3. If you Advanced past the opponent, +3 POW.',
    boostText: '[+] +1 SPD, +1 POW.\nThe opponent’s attack has +3 POW.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true);
        if ((ctx.attacker.pos < ctx.defender.pos) !== before) ctx.powBonus = (ctx.powBonus || 0) + 3;
      },
    },
    // `opponentPowMod` is read off the OPPONENT's boostsInPlay in liveStats — i.e. this
    // boost's drawback half, handing them +3 POW, is already a supported shape.
    boost: { cancelable: true, force: 0, continuous: true, statMods: { spd: 1, pow: 1 }, opponentPowMod: 3 },
  },
  {
    key: 'chipp_beta_blade', name: 'Beta Blade', type: 'special', owner: 'chipp',
    range: [1, 2], pow: 1, spd: 7, arm: 0, grd: 0,
    text: 'Hit: Draw 1.\nAfter: Close 1.',
    boostText: '[+] +1 SPD.\nHit: The opponent must discard a card.',
    hooks: {
      hit(ctx) { ctx.engine.draw(ctx.attacker, 1); },
      after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { spd: 1 },
      // "must discard a card" is the opponent's own pick; this codebase resolves every
      // opponent-discard the same way (at random) — see randomDiscardFromHand's users.
      onHit(ctx) { ctx.engine.randomDiscardFromHand(ctx.opponent, 1); } },
  },
  {
    key: 'chipp_gamma_blade', name: 'Gamma Blade', type: 'special', owner: 'chipp',
    range: [1, 5], pow: 3, spd: 3, arm: 0, grd: 0,
    text: 'Hit: Advantage.\nAfter: You may Advance 3.',
    boostText: '[+] Now: Retreat 2.\nBefore: If you are at the edge of the arena, Advance 3.',
    hooks: {
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Gamma Blade'); },
      // "You may Advance 3" auto-resolves to taking it, per this file's "up to X"
      // convention — advancing is never a cost here, the Strike is already resolved.
      after(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true); },
    },
    boost: { cancelable: true, force: 0, continuous: true, grantsBeforeAdvanceIfAtEdge: 3,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2); },
    },
  },
  {
    key: 'chipp_genrouzan', name: 'Genrouzan', type: 'special', owner: 'chipp',
    range: [1, 1], pow: 3, spd: 2, arm: 0, grd: 0,
    text: 'Ignore Guard.\nBefore: Close 2.',
    boostText: '[+] Attacks at Range 1 do not hit you.\nAfter: Add this to your Gauge.',
    hooks: { before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); } , ignoreGuard: true },
    boost: { cancelable: true, force: 0, continuous: true, rangeImmuneRanges: [1], toGaugeAfterStrike: true },
  },
  {
    key: 'chipp_resshou', name: 'Resshou', type: 'special', owner: 'chipp',
    range: [1, 2], pow: 2, spd: 5, arm: 0, grd: 0,
    text: 'Hit: Draw 2.\nAfter: You may gain Advantage or return this to your hand.',
    boostText: '[+] +1 SPD.\nNow: Advance 2, draw 1.',
    hooks: {
      hit(ctx) { ctx.engine.draw(ctx.attacker, 2); },
      // "gain Advantage or return this to your hand" — Advantage is taken; returning a
      // used attack card to hand has no primitive (cards go to discard/Gauge only).
      after(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Resshou'); },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { spd: 1 }, nowDraw: 1,
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true); } },
  },
  {
    key: 'chipp_banki_messai', name: 'Banki Messai', type: 'ultra', owner: 'chipp', gaugeCost: 1,
    range: [1, 1], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'Before: Close 3.\nHit: Push 2, draw 2.',
    boostText: 'Draw 3. Take another action.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); ctx.engine.draw(ctx.attacker, 2); },
    },
    boost: { force: 0, continuous: false, bonusAction: true,
      resolve(ctx) { ctx.engine.draw(ctx.player, 3); } },
  },
  {
    key: 'chipp_zansei_rouga', name: 'Zansei Rouga', type: 'ultra', owner: 'chipp', gaugeCost: 2,
    range: [1, 2], pow: 2, spd: 9, arm: 0, grd: 0,
    text: 'Before: Spend up to [4]. For each Gauge spent, +1 POW and Advance 3.',
    boostText: '[+] +2 SPD.\nThe opponent’s attack has +3 POW.',
    hooks: {
      beforeGaugeSpend: { max: 4, effect: 'advance', perGauge: 3, powPerGauge: 1 },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { spd: 2 }, opponentPowMod: 3 },
  },
];

const KY = [
  {
    key: 'ky_dire_eclat', name: 'Dire Eclat', type: 'special', owner: 'ky',
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 4,
    text: 'Hit: Push 2. If the opponent was Pushed fewer than 2 spaces, draw 2.',
    boostText: '[+] +1 SPD, +3 GRD.',
    hooks: {
      hit(ctx) {
        const before = ctx.defender.pos;
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        if (Math.abs(ctx.defender.pos - before) < 2) ctx.engine.draw(ctx.attacker, 2);
      },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1, grd: 3 } },
  },
  {
    key: 'ky_foudre_arc', name: 'Foudre Arc', type: 'special', owner: 'ky',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 3,
    text: 'Before: Advance 3. If you did not Advance past the opponent, draw 1.',
    boostText: '[+] Now: Draw 1.\nHit: +1 POW, Advantage.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true);
        if ((ctx.attacker.pos < ctx.defender.pos) === before) ctx.engine.draw(ctx.attacker, 1);
      },
    },
    boost: { force: 0, continuous: true, nowDraw: 1, statMods: { pow: 1 },
      onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Foudre Arc boost'); } },
  },
  {
    key: 'ky_stun_dipper', name: 'Stun Dipper', type: 'special', owner: 'ky',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 2.\nHit, Range 2: The opponent must discard a random card.',
    boostText: 'Add this to your Gauge.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { if (ctx.engine.range(ctx.attacker, ctx.defender) === 2) ctx.engine.randomDiscardFromHand(ctx.defender, 1); },
    },
    boost: { cancelable: true, force: 0, continuous: false, toGaugeInstead: true, resolve() {} },
  },
  {
    key: 'ky_stun_edge', name: 'Stun Edge', type: 'special', owner: 'ky',
    range: [2, 6], pow: 3, spd: 3, arm: 0, grd: 5,
    text: 'Hit, Range 2: +2 POW, Advantage.\nAfter: Advance up to 2.',
    boostText: '[+] +1 SPD.\nAfter: If the opponent is stunned, draw 1.',
    hooks: {
      hit(ctx) {
        if (ctx.engine.range(ctx.attacker, ctx.defender) === 2) {
          ctx.powBonus = (ctx.powBonus || 0) + 2;
          ctx.engine.grantAdvantage(ctx.attacker, 'Stun Edge');
        }
      },
      afterSelfMove: { mode: 'advance_up_to', min: 0, max: 2 },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { spd: 1 }, drawIfOpponentStunnedThisStrike: 1 },
  },
  {
    key: 'ky_vapor_thrust', name: 'Vapor Thrust', type: 'special', owner: 'ky',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Range 2: +2 SPD.\nAfter: Advance 3.',
    boostText: '[+] +1 SPD.\nHit: Advantage.',
    // "Range 2: +2SPD" is measured at set time like every other liveStats bonus —
    // `spdBonusPerRangeAtSetTime` is Vega's per-space version; this one is a flat
    // bonus at exactly Range 2, so it uses the generic conditional field below.
    hooks: { after(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true); } , liveStatMods(owner, opponent, engine) { return engine.range(owner, opponent) === 2 ? { spd: 2 } : {}; } },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { spd: 1 },
      onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Vapor Thrust boost'); } },
  },
  {
    key: 'ky_ride_the_lightning', name: 'Ride the Lightning', type: 'ultra', owner: 'ky', gaugeCost: 4,
    range: [1, 1], pow: 6, spd: 1, arm: 2, grd: 6,
    text: 'Before: Close 4.\nHit: Push 2, Advantage.',
    boostText: '[+] +0~1 RNG, +1 POW.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 4); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); ctx.engine.grantAdvantage(ctx.attacker, 'Ride the Lightning'); },
    },
    boost: { cancelable: true, force: 0, continuous: true, rangeMaxBonus: 1, statMods: { pow: 1 } },
  },
  {
    key: 'ky_sacred_edge', name: 'Sacred Edge', type: 'ultra', owner: 'ky', gaugeCost: 4,
    range: [2, 6], pow: 5, spd: 6, arm: 0, grd: 0,
    text: 'Hit: Close up to 4. Advantage.',
    boostText: 'Draw 2.',
    hooks: {
      hit(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 4); ctx.engine.grantAdvantage(ctx.attacker, 'Sacred Edge'); },
    },
    boost: { cancelable: true, force: 0, continuous: false, resolve(ctx) { ctx.engine.draw(ctx.player, 2); } },
  },
];

const ANJI = [
  {
    key: 'anji_fuujin', name: 'Fuujin', type: 'special', owner: 'anji',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 3,
    text: 'Before: Close 2. If you were hit, +2 POW.\nHit: Draw 1, Advantage.',
    boostText: '[+] +1 POW.\nNow: Push or Pull 1.',
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
        if (ctx.attacker.strikeState.wasHit) ctx.powBonus = (ctx.powBonus || 0) + 2;
      },
      hit(ctx) { ctx.engine.draw(ctx.attacker, 1); ctx.engine.grantAdvantage(ctx.attacker, 'Fuujin'); },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { pow: 1 }, choice: { kind: 'push_pull' },
      resolve(ctx) {
        if (ctx.pushPullDirection === 'pull') ctx.engine.pushToward(ctx.opponent, ctx.player, 1);
        else ctx.engine.pushAway(ctx.opponent, ctx.player, 1);
      } },
  },
  {
    key: 'anji_kou', name: 'Kou', type: 'special', owner: 'anji',
    range: [1, 2], pow: 4, spd: 3, arm: 0, grd: 4,
    text: 'Before: Advance 3. If you were hit, +2 POW.',
    boostText: '[+] +1 SPD.\nHit: Push 1 or 2.',
    hooks: {
      before(ctx) {
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true);
        if (ctx.attacker.strikeState.wasHit) ctx.powBonus = (ctx.powBonus || 0) + 2;
      },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1 },
      onHit(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 2); } },
  },
  {
    key: 'anji_nagiha', name: 'Nagiha', type: 'special', owner: 'anji',
    range: [1, 2], pow: 3, spd: 4, arm: 1, grd: 3,
    text: 'Hit: Retreat 2.\nAfter: Draw 2.',
    boostText: 'Close 1. You may draw 1 or Strike.',
    hooks: {
      hit(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
      after(ctx) { ctx.engine.draw(ctx.attacker, 2); },
    },
    boost: { force: 0, continuous: false, choice: { kind: 'draw_or_strike' },
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 1); } },
  },
  {
    key: 'anji_rin', name: 'Rin', type: 'special', owner: 'anji',
    range: [1, 2], pow: 4, spd: 3, arm: 0, grd: 3,
    text: 'Ignore Guard, Armor.\nHit: Push 1.',
    boostText: '[+] +1 ARM, +1 GRD.\nNow: Advance or Retreat 1.',
    hooks: { hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); } , ignoreArmor: true, ignoreGuard: true },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { arm: 1, grd: 1 }, choice: { kind: 'direction', amount: 1 },
      resolve(ctx) {
        if (ctx.moveDirection === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true);
        else ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
      } },
  },
  {
    key: 'anji_shitsu', name: 'Shitsu', type: 'special', owner: 'anji',
    range: [2, 4], pow: 3, spd: 2, arm: 0, grd: 3,
    text: 'Hit: Advantage.\nAfter: Draw 1. You may Advance or Retreat 1.',
    boostText: '[+] Now: Draw 2.\nAfter: Advantage.',
    hooks: {
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Shitsu'); },
      after(ctx) { ctx.engine.draw(ctx.attacker, 1); },
      afterSelfMove: { amount: 1, allowDecline: true },
    },
    boost: { cancelable: true, force: 0, continuous: true, nowDraw: 2, afterAdvantage: true },
  },
  {
    key: 'anji_issei_ougi_sai', name: 'Issei Ougi: Sai', type: 'ultra', owner: 'anji', gaugeCost: 3,
    range: [1, 3], pow: 3, spd: 3, arm: 3, grd: 3,
    text: 'Hit: Draw 3. The opponent must discard 3 cards.',
    boostText: '[+] Now: Look at the top card of your opponent’s deck.\nHit: Add this to your Gauge.',
    hooks: {
      hit(ctx) { ctx.engine.draw(ctx.attacker, 3); ctx.engine.randomDiscardFromHand(ctx.defender, 3); },
    },
    boost: { cancelable: true, force: 0, continuous: true, choice: { kind: 'opp_deck_peek', peekOnly: true }, toGaugeIfHitThisStrike: true },
  },
  {
    key: 'anji_kachofuugetsu_kai', name: 'Kachofuugetsu Kai', type: 'ultra', owner: 'anji', gaugeCost: 2,
    range: [1, 2], pow: 0, spd: 3, arm: 0, grd: 0,
    text: 'Stun Immunity.\nBefore: If you were hit, +6 POW and Close 3.',
    boostText: 'Name a Normal. Strike; the opponent must set that Normal or reveal a hand without it.',
    hooks: {
      stunImmune: true,
      before(ctx) {
        if (ctx.attacker.strikeState.wasHit) {
          ctx.powBonus = (ctx.powBonus || 0) + 6;
          ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3);
        }
      },
    },
    // Same mechanic as Focus's Reading (engine.setReading/mustWildSwing), reused here
    // rather than reimplemented — see the Focus entry in NORMALS/GG_NORMALS.
    boost: { force: 0, continuous: false, choice: { kind: 'normal_name' }, triggersStrike: true,
      resolve(ctx) { ctx.engine.setReading(ctx.player, ctx.namedCardKey); } },
  },
];

const MAY = [
  {
    key: 'may_anchor_swing', name: 'Anchor Swing', type: 'special', owner: 'may',
    range: [1, 2], pow: 5, spd: 2, arm: 0, grd: 6,
    text: 'Before: Close 1.\nHit: Add the top card of your deck to your Gauge.',
    boostText: '[+] +1 POW.\nNow: Advance or Retreat 2.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      hit(ctx) {
        const top = ctx.engine.peekTopN(ctx.attacker, 1)[0];
        if (top) { ctx.attacker.gauge.push(top); ctx.engine.logMsg(`${ctx.attacker.name} adds ${top.name} to Gauge (Anchor Swing).`); }
      },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { pow: 1 }, choice: { kind: 'direction', amount: 2 },
      resolve(ctx) {
        if (ctx.moveDirection === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true);
        else ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
      } },
  },
  {
    key: 'may_arisugawa_sparkle', name: 'Arisugawa Sparkle', type: 'special', owner: 'may',
    range: [2, 4], pow: 3, spd: 4, arm: 2, grd: 3,
    text: 'After: Close 1. Draw 1.',
    boostText: 'Discard your hand. Draw 4. Strike.',
    hooks: { after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); ctx.engine.draw(ctx.attacker, 1); } },
    boost: { force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.discardAllHand(ctx.player); ctx.engine.draw(ctx.player, 4); } },
  },
  {
    key: 'may_mr_dolphin', name: 'Mr. Dolphin', type: 'special', owner: 'may',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before: Close 2. If you Closed fewer than 2 spaces, +2 POW.',
    boostText: '[+] +1 SPD.\nNow: Advance 1.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos;
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
        if (Math.abs(ctx.attacker.pos - before) < 2) ctx.powBonus = (ctx.powBonus || 0) + 2;
      },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { spd: 1 },
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true); } },
  },
  {
    key: 'may_overhead_kiss', name: 'Overhead Kiss', type: 'special', owner: 'may',
    range: [1, 1], pow: 4, spd: 3, arm: 0, grd: 0,
    text: 'Ignore Armor, Guard.\nHit: Push 2. Advantage.',
    boostText: '[+] Now: Draw 2.\nHit: Advantage.',
    hooks: {
      ignoreArmor: true,
      ignoreGuard: true,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); ctx.engine.grantAdvantage(ctx.attacker, 'Overhead Kiss'); },
    },
    boost: { force: 0, continuous: true, nowDraw: 2,
      onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Overhead Kiss boost'); } },
  },
  {
    key: 'may_totsugeki', name: 'Totsugeki!', type: 'special', owner: 'may',
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 3.\nHit: Push 2. Advantage.',
    boostText: '[+] +1 POW, +4 GRD.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); ctx.engine.grantAdvantage(ctx.attacker, 'Totsugeki!'); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, grd: 4 } },
  },
  {
    key: 'may_great_yamada_attack', name: 'Great Yamada Attack', type: 'ultra', owner: 'may', gaugeCost: 3,
    range: [2, 4], pow: 6, spd: 1, arm: 0, grd: 0,
    text: 'Stun Immunity.\nAfter: Close 3.',
    boostText: 'Close 3. You may spend {1}. If you do, Strike.',
    hooks: { after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); } , stunImmune: true },
    // Optional paid Strike follow-up: Close 3 always resolves; spending {1} grants the Strike.
    boost: { force: 0, continuous: false, optionalForceSpend: { max: 1, triggersStrike: true },
      resolve(ctx) {
        ctx.engine.closeSelf(ctx.player, ctx.opponent, 3);
        if (ctx.bonusForceSpent >= 1) ctx.grantTriggersStrike = true;
      } },
  },
  {
    key: 'may_goshogawara', name: 'The Wonderful and Dynamic Goshogawara', type: 'ultra', owner: 'may', gaugeCost: 3,
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'If the opponent initiated, +3 SPD.\nHit: Push 1.',
    boostText: '[+] +1 POW, +1 SPD.\nNow: Draw 1.',
    hooks: {
      spdBonusIfDefending: 3,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, spd: 1 }, nowDraw: 1 },
  },
];

const RAMLETHAL = [
  {
    key: 'ram_agresa_ordono', name: 'Agresa Ordono', type: 'special', owner: 'ramlethal',
    range: [1, 4], pow: 4, spd: 3, arm: 0, grd: 3,
    text: 'Hit: Close or Retreat 1. Add the top card of your deck to your Gauge.',
    boostText: '[+] +4 GRD.\nNow: Spend up to {2}. For each spent, draw 2.',
    hooks: {
      hit(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1);
        const top = ctx.engine.peekTopN(ctx.attacker, 1)[0];
        if (top) { ctx.attacker.gauge.push(top); ctx.engine.logMsg(`${ctx.attacker.name} adds ${top.name} to Gauge (Agresa Ordono).`); }
      },
    },
    boost: { force: 0, continuous: true, statMods: { grd: 4 }, optionalForceSpend: { max: 2 },
      resolve(ctx) { if (ctx.bonusForceSpent) ctx.engine.draw(ctx.player, 2 * ctx.bonusForceSpent); } },
  },
  {
    key: 'ram_bajoneto', name: 'Bajoneto', type: 'special', owner: 'ramlethal',
    range: [2, 4], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Hit: Push 2; if the opponent was Pushed fewer than 2 spaces, +2 POW.\nAfter: Close 2, Advantage.',
    boostText: '[+] +0~1 RNG.\nHit: Add this to your Gauge.',
    hooks: {
      hit(ctx) {
        const before = ctx.defender.pos;
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        if (Math.abs(ctx.defender.pos - before) < 2) ctx.powBonus = (ctx.powBonus || 0) + 2;
      },
      after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); ctx.engine.grantAdvantage(ctx.attacker, 'Bajoneto'); },
    },
    boost: { cancelable: true, force: 0, continuous: true, rangeMaxBonus: 1, toGaugeIfHitThisStrike: true },
  },
  {
    key: 'ram_dauro', name: 'Dauro', type: 'special', owner: 'ramlethal',
    range: [1, 1], pow: 2, spd: 6, arm: 0, grd: 0,
    text: 'Before: Close 2.\nHit: Push 1.',
    boostText: 'Return a Special from your discard pile to your hand. Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) {
        const idx = ctx.player.discard.map(c => c.type).lastIndexOf('special');
        if (idx !== -1) {
          const [c] = ctx.player.discard.splice(idx, 1);
          ctx.player.hand.push(c);
          ctx.engine.logMsg(`${ctx.player.name} returns ${c.name} from discard to hand (Dauro).`);
        }
      } },
  },
  {
    key: 'ram_erarlumo', name: 'Erarlumo', type: 'special', owner: 'ramlethal',
    range: [1, 1], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 2.\nHit: Draw 2. Add a card from your hand to your Gauge.',
    boostText: '[+] Now: Draw 2.\nHit: Push 1; if the opponent was Pushed fewer than 1 space, +2 POW.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) {
        ctx.engine.draw(ctx.attacker, 2);
        ctx.engine.addLowestCardFromHandToGauge(ctx.attacker, 'Erarlumo');
      },
    },
    boost: { force: 0, continuous: true, nowDraw: 2,
      onHit(ctx) {
        const before = ctx.opponent.pos;
        ctx.engine.pushAway(ctx.opponent, ctx.player, 1);
        if (Math.abs(ctx.opponent.pos - before) < 1) ctx.powBonus = (ctx.powBonus || 0) + 2;
      } },
  },
  {
    key: 'ram_sabrobato', name: 'Sabrobato', type: 'special', owner: 'ramlethal',
    range: [1, 2], pow: 4, spd: 2, arm: 0, grd: 5,
    text: 'Hit: Push 1; if the opponent was Pushed fewer than 1 space, +2 POW and draw 1.',
    boostText: 'Close 1. Draw 2.',
    hooks: {
      hit(ctx) {
        const before = ctx.defender.pos;
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        if (Math.abs(ctx.defender.pos - before) < 1) { ctx.powBonus = (ctx.powBonus || 0) + 2; ctx.engine.draw(ctx.attacker, 1); }
      },
    },
    boost: { cancelable: true, force: 0, continuous: false,
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 1); ctx.engine.draw(ctx.player, 2); } },
  },
  {
    key: 'ram_calvados', name: 'Calvados', type: 'ultra', owner: 'ramlethal', gaugeCost: 1,
    range: [1, 5], pow: 4, spd: 1, arm: 1, grd: 5,
    text: 'Hit: Push 2.\nAfter: If you initiated, add a card from your discard pile to your Gauge.',
    boostText: '[+] Now, Range 1: Push 2.\nHit: Add this to your Gauge.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
      after(ctx) {
        if (ctx.attacker.id !== ctx.strikeInitiator.id) return;
        const c = ctx.attacker.discard.pop();
        if (c) { ctx.attacker.gauge.push(c); ctx.engine.logMsg(`${ctx.attacker.name} adds ${c.name} from discard to Gauge (Calvados).`); }
      },
    },
    boost: { cancelable: true, force: 0, continuous: true, toGaugeIfHitThisStrike: true,
      resolve(ctx) { if (ctx.engine.range(ctx.player, ctx.opponent) === 1) ctx.engine.pushAway(ctx.opponent, ctx.player, 2); } },
  },
  {
    key: 'ram_mortobato', name: 'Mortobato', type: 'ultra', owner: 'ramlethal', gaugeCost: 3,
    range: [1, 2], pow: 4, spd: 7, arm: 0, grd: 0,
    text: '',
    boostText: 'Return all cards from your Gauge to your hand. Take another action.',
    hooks: {},
    boost: { force: 0, continuous: false, bonusAction: true,
      resolve(ctx) {
        const n = ctx.player.gauge.length;
        if (n > 0) {
          ctx.player.hand.push(...ctx.player.gauge);
          ctx.player.gauge = [];
          ctx.engine.logMsg(`${ctx.player.name} returns ${n} card(s) from Gauge to hand (Mortobato).`);
        }
      } },
  },
];

const NAGORIYUKI = [
  {
    key: 'nago_bloodsucking_universe', name: 'Bloodsucking Universe', type: 'special', owner: 'nagoriyuki',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Ignore Guard.\nHit: Shuffle 2 cards from your discard pile into your deck.',
    boostText: '[+] +1 SPD.\nNow: You may spend {1}. If you do, discard another boost from play.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) {
        const moved = ctx.attacker.discard.splice(0, 2);
        if (moved.length) {
          ctx.attacker.deck.push(...moved);
          ctx.engine.shuffleDeck(ctx.attacker);
          ctx.engine.logMsg(`${ctx.attacker.name} shuffles ${moved.length} card(s) from discard into their deck (Bloodsucking Universe).`);
        }
      },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1 }, choice: { kind: 'discard_continuous_boost', payCost: 1 } },
  },
  {
    key: 'nago_kamuriyuki', name: 'Kamuriyuki', type: 'special', owner: 'nagoriyuki',
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 3.\nAfter: Advantage.',
    boostText: 'Return a card from your discard pile to your hand.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); },
      after(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Kamuriyuki'); },
    },
    boost: { force: 0, continuous: false,
      resolve(ctx) {
        const c = ctx.player.discard.pop();
        if (c) { ctx.player.hand.push(c); ctx.engine.logMsg(`${ctx.player.name} returns ${c.name} from discard to hand (Kamuriyuki).`); }
      } },
  },
  {
    key: 'nago_kirioroshi', name: 'Kirioroshi', type: 'special', owner: 'nagoriyuki',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before: You may spend {2}. If you do, +3 POW and Ignore Armor.',
    boostText: '[+] +1 POW and +1 ARM.\nNow: Strike; set your attack face-up.',
    hooks: {
      beforeOptionalForceSpend: { max: 2, min: 2, powBonus: 3, ignoreArmor: true },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, arm: 1 }, triggersStrike: true, forcedFaceUp: true },
  },
  {
    key: 'nago_shizuriyuki', name: 'Shizuriyuki', type: 'special', owner: 'nagoriyuki',
    range: [1, 3], pow: 3, spd: 3, arm: 0, grd: 5,
    text: 'Hit: You may spend {2}. If you do, +3 POW and draw 2.',
    boostText: 'Advance or Retreat 2. Draw 2. Discard a card.',
    hooks: {
      hitOptionalForceSpend: { max: 2, min: 2, powBonus: 3, drawBonus: 2 },
    },
    boost: { cancelable: true, force: 0, continuous: false, choice: { kind: 'direction', amount: 2 },
      resolve(ctx) {
        if (ctx.moveDirection === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true);
        else ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
        ctx.engine.draw(ctx.player, 2);
        if (ctx.player.hand.length > 0) {
          let worst = ctx.player.hand[0];
          for (const c of ctx.player.hand) {
            if ((c.pow || 0) < (worst.pow || 0)) worst = c;
          }
          ctx.engine.discardFromHand(ctx.player, worst.uid);
        }
      } },
  },
  {
    key: 'nago_zarameyuki', name: 'Zarameyuki', type: 'special', owner: 'nagoriyuki',
    range: [2, 5], pow: 5, spd: 2, arm: 0, grd: 6,
    text: 'After: You may spend {2}. If you do, +3 ARM and Close 2.',
    boostText: '[+] +0~2 RNG, -2 SPD.\nHit: Draw 1.',
    hooks: {
      afterOptionalForceSpend: { max: 2, min: 2, armBonus: 3, closeBonus: 2 },
    },
    boost: { cancelable: true, force: 0, continuous: true, rangeMaxBonus: 2, statMods: { spd: -2 },
      onHit(ctx) { ctx.engine.draw(ctx.player, 1); } },
  },
  {
    key: 'nago_wasureyuki', name: 'Wasureyuki', type: 'ultra', owner: 'nagoriyuki', gaugeCost: 3,
    range: [1, 2], pow: 5, spd: 6, arm: 0, grd: 4,
    text: 'Hit: Return a card from your discard pile to your hand.',
    boostText: 'Add up to 3 cards from your hand to your Gauge.',
    hooks: {
      hit(ctx) {
        const c = ctx.attacker.discard.pop();
        if (c) { ctx.attacker.hand.push(c); ctx.engine.logMsg(`${ctx.attacker.name} returns ${c.name} from discard to hand (Wasureyuki).`); }
      },
    },
    boost: { cancelable: true, force: 0, continuous: false,
      resolve(ctx) {
        const moved = ctx.player.hand.splice(0, 3);
        if (moved.length) {
          for (const c of moved) ctx.engine.consumeKnownHandKey(ctx.player, c.key);
          ctx.player.gauge.push(...moved);
          ctx.engine.logMsg(`${ctx.player.name} adds ${moved.length} card(s) from hand to Gauge (Wasureyuki).`);
        }
      } },
  },
  {
    key: 'nago_zansetsu', name: 'Zansetsu', type: 'ultra', owner: 'nagoriyuki', gaugeCost: 4,
    range: [3, 6], pow: 0, spd: 3, arm: 0, grd: 0,
    text: 'Before, Exceed Mode: +6 POW. Draw 2. Revert.',
    boostText: '[+] +0~1 RNG.\nHit: Advantage.',
    hooks: {
      before(ctx) {
        if (!ctx.attacker.exceeded) return;
        ctx.powBonus = (ctx.powBonus || 0) + 6;
        ctx.engine.draw(ctx.attacker, 2);
        // Revert is deferred to cleanup (the same place Leo's and Happy Chaos's
        // Reverts land) via the engine's own revertPending flag.
        ctx.attacker.revertPending = true;
      },
    },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1,
      onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Zansetsu boost'); } },
  },
];

const BAIKEN = [
  {
    key: 'baiken_hiiragi', name: 'Hiiragi', type: 'special', owner: 'baiken',
    range: [1, 2], pow: 1, spd: 3, arm: 0, grd: 6,
    text: 'If you have 3 or fewer cards in hand, +2 ARM.\nBefore: If you were hit, +6 POW and Close 2.',
    boostText: 'Retreat up to 2. Draw 1.',
    hooks: {
      liveStatMods(owner) { return owner.hand.length <= 3 ? { arm: 2 } : {}; },
      before(ctx) {
        if (ctx.attacker.strikeState.wasHit) {
          ctx.powBonus = (ctx.powBonus || 0) + 6;
          ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
        }
      },
    },
    boost: { cancelable: true, force: 0, continuous: false, choice: { kind: 'self_retreat', min: 0, max: 2 },
      resolve(ctx) {
        const steps = ctx.advanceSteps != null ? ctx.advanceSteps : 2;
        if (steps > 0) ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
        ctx.engine.draw(ctx.player, 1);
      } },
  },
  {
    key: 'baiken_kabari', name: 'Kabari', type: 'special', owner: 'baiken',
    range: [2, 4], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Hit: Pull 2 without Pulling past yourself. You may Advance 2 and gain Advantage; otherwise, +2 POW.',
    boostText: '[+] +1 SPD.\nNow: You may add a card from your hand to Gauge.',
    hooks: {
      hit(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 2);
        // The either/or resolves to the POW half: +2POW is unconditional value, while
        // "Advance 2 and gain Advantage" is only better when the follow-up matters —
        // and the engine has no yield for an in-Hit either/or that also moves.
        ctx.powBonus = (ctx.powBonus || 0) + 2;
      },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { spd: 1 }, choice: { kind: 'optional_hand_to_gauge' },
      resolve(ctx) {
        if (ctx.handToGaugeUid === null) return;
        if (ctx.handToGaugeUid !== undefined) {
          const idx = ctx.player.hand.findIndex(c => c.uid === ctx.handToGaugeUid);
          if (idx !== -1) {
            const [c] = ctx.player.hand.splice(idx, 1);
            ctx.player.gauge.push(c);
            ctx.engine.consumeKnownHandKey(ctx.player, c.key);
            ctx.engine.logMsg(`${ctx.player.name} adds ${c.name} to Gauge (Kabari boost).`, 'gauge', ctx.player.id);
          }
        } else {
          ctx.engine.addLowestCardFromHandToGauge(ctx.player, 'Kabari boost');
        }
      } },
  },
  {
    key: 'baiken_karatakewari', name: 'Karatakewari', type: 'special', owner: 'baiken',
    range: [1, 1], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Push 2. If you have 3 or fewer cards in hand, +2 POW.',
    boostText: 'Close up to 2. Draw 1.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        if (ctx.attacker.hand.length <= 3) ctx.powBonus = (ctx.powBonus || 0) + 2;
      },
    },
    boost: { cancelable: true, force: 0, continuous: false, choice: { kind: 'self_close', min: 0, max: 2 },
      resolve(ctx) {
        const steps = ctx.advanceSteps != null ? ctx.advanceSteps : 2;
        if (steps > 0) ctx.engine.closeSelf(ctx.player, ctx.opponent, steps);
        ctx.engine.draw(ctx.player, 1);
      } },
  },
  {
    key: 'baiken_tatami_gaeshi', name: 'Tatami Gaeshi', type: 'special', owner: 'baiken',
    range: [1, 3], pow: 4, spd: 4, arm: 1, grd: 4,
    text: 'Hit: Push 1. Draw 1.\nAfter: Close 2.',
    boostText: '[+] +1 POW.\nNow: If you have 3 or fewer cards in hand, draw 1 and take another action.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); ctx.engine.draw(ctx.attacker, 1); },
      after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1 },
      resolve(ctx) {
        if (ctx.player.hand.length <= 3) {
          ctx.engine.draw(ctx.player, 1);
          ctx.grantBonusAction = true;
        }
      } },
  },
  {
    key: 'baiken_youzansen', name: 'Youzansen', type: 'special', owner: 'baiken',
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'Ignore Armor.\nIf you have 3 or fewer cards in hand, +2 SPD.',
    boostText: '[+] +3 POW.\nNow: Draw 1. Take 3 non-lethal damage.',
    hooks: { ignoreArmor: true, liveStatMods(owner) { return owner.hand.length <= 3 ? { spd: 2 } : {}; } },
    boost: { force: 0, continuous: true, statMods: { pow: 3 },
      resolve(ctx) { ctx.engine.draw(ctx.player, 1); ctx.engine.takeDamageNonLethal(ctx.player, 3); } },
  },
  {
    key: 'baiken_tsurane_sanzu_watashi', name: 'Tsurane Sanzu-watashi', type: 'ultra', owner: 'baiken', gaugeCost: 3,
    range: [1, 1], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'If you have 3 or fewer cards in hand, +3 SPD.',
    boostText: '[+] Stun Immunity.\nBefore: For each point of damage taken this Strike, +1 POW.',
    hooks: { liveStatMods(owner) { return owner.hand.length <= 3 ? { spd: 3 } : {}; } },
    boost: { force: 0, continuous: true, stunImmune: true, powPerDamageTakenThisStrike: 1 },
  },
  {
    key: 'baiken_kenjyu', name: 'Kenjyu', type: 'ultra', owner: 'baiken', gaugeCost: 2,
    range: [2, 5], pow: 3, spd: 6, arm: 0, grd: 0,
    text: 'Hit: Advantage.\nAfter: Close 2.',
    boostText: '[+] +2 ARM.\nNow: You may add a card from your hand to your Gauge.',
    hooks: {
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Kenjyu'); },
      after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { arm: 2 }, choice: { kind: 'optional_hand_to_gauge' },
      resolve(ctx) {
        if (ctx.handToGaugeUid === null) return;
        if (ctx.handToGaugeUid !== undefined) {
          const idx = ctx.player.hand.findIndex(c => c.uid === ctx.handToGaugeUid);
          if (idx !== -1) {
            const [c] = ctx.player.hand.splice(idx, 1);
            ctx.player.gauge.push(c);
            ctx.engine.consumeKnownHandKey(ctx.player, c.key);
            ctx.engine.logMsg(`${ctx.player.name} adds ${c.name} to Gauge (Kenjyu boost).`, 'gauge', ctx.player.id);
          }
        } else {
          ctx.engine.addLowestCardFromHandToGauge(ctx.player, 'Kenjyu boost');
        }
      } },
  },
];

const INO = [
  {
    key: 'ino_antidepressant_scale', name: 'Antidepressant Scale', type: 'special', owner: 'ino',
    range: [2, 3], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: If you initiated after moving 2 or more spaces, +2 POW.\nHit: Retreat 1. Advantage.',
    boostText: '[+] +4 GRD.\nHit: Advantage.',
    hooks: {
      beforeIfInitiatorMovedMinSpacesPow: { minSpaces: 2, powBonus: 2 },
      hit(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1); ctx.engine.grantAdvantage(ctx.attacker, 'Antidepressant Scale'); },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { grd: 4 },
      onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Antidepressant Scale boost'); } },
  },
  {
    key: 'ino_chemical_love', name: 'Chemical Love', type: 'special', owner: 'ino',
    range: [2, 4], pow: 2, spd: 6, arm: 0, grd: 0,
    text: 'Hit: Pull 1. Draw 1.',
    boostText: 'Advance or Retreat 2. Draw 2.',
    hooks: {
      hit(ctx) { ctx.engine.pushToward(ctx.defender, ctx.attacker, 1); ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: { cancelable: true, force: 0, continuous: false, choice: { kind: 'direction', amount: 2 },
      resolve(ctx) {
        if (ctx.moveDirection === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true);
        else ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
        ctx.engine.draw(ctx.player, 2);
      } },
  },
  {
    key: 'ino_guitar_stamping', name: 'Guitar Stamping', type: 'special', owner: 'ino',
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'Before: Advance 1.\nHit: Retreat 3. Add the top card of your deck to your Gauge.',
    boostText: '[+] Now: Draw 2.\nHit: Advantage.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 1, true); },
      hit(ctx) {
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 3);
        const top = ctx.engine.peekTopN(ctx.attacker, 1)[0];
        if (top) { ctx.attacker.gauge.push(top); ctx.engine.logMsg(`${ctx.attacker.name} adds ${top.name} to Gauge (Guitar Stamping).`); }
      },
    },
    boost: { force: 0, continuous: true, nowDraw: 2,
      onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Guitar Stamping boost'); } },
  },
  {
    key: 'ino_stroke_the_big_tree', name: 'Stroke the Big Tree', type: 'special', owner: 'ino',
    range: [1, 1], pow: 3, spd: 5, arm: 0, grd: 3,
    text: 'Before: Close 2. If you Closed fewer than 2 spaces, Ignore Guard.\nHit: Advantage.',
    boostText: '[+] +2 POW.\nAfter: If the opponent is stunned, they must discard 2 random cards.',
    hooks: {
      before(ctx) {
        const from = ctx.attacker.pos;
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
        if (Math.abs(ctx.attacker.pos - from) < 2) ctx.attStats.ignoreGuard = true;
      },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Stroke the Big Tree'); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 2 }, discardOppRandomIfOppStunnedThisStrike: 2 },
  },
  {
    key: 'ino_sultry_performance', name: 'Sultry Performance', type: 'special', owner: 'ino',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before: Advance 3.\nHit: Draw 2. Advance or Retreat 1.',
    boostText: '[+] Hit: +1 POW. Add this to your Gauge.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true); },
      hit(ctx) { ctx.engine.draw(ctx.attacker, 2); ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 1, true); },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { pow: 1 }, toGaugeIfHitThisStrike: true },
  },
  {
    key: 'ino_megalomania', name: 'Megalomania', type: 'ultra', owner: 'ino', gaugeCost: 5,
    range: [2, 3], pow: 4, spd: 6, arm: 0, grd: 0,
    text: 'Hit: Advantage. The opponent must discard their hand.',
    boostText: '[+] Hit: You may discard a card from the opponent’s Gauge. Otherwise, draw 1 and add this to your Gauge.',
    hooks: {
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Megalomania'); ctx.engine.discardAllHand(ctx.defender); },
    },
    boost: { cancelable: true, force: 0, continuous: true,
      onHit(ctx) {
        const c = ctx.opponent.gauge.pop();
        if (c) {
          ctx.opponent.discard.push(c);
          ctx.engine.logMsg(`${ctx.opponent.name} discards ${c.name} from Gauge (Megalomania boost).`);
        } else {
          ctx.engine.draw(ctx.player, 1);
          const entry = ctx.player.boostsInPlay.find(b => b && b.card && b.card.key === 'ino_megalomania');
          if (entry) entry._toGaugeThisCleanup = true;
        }
      } },
  },
  {
    key: 'ino_ultimate_fortissimo', name: 'Ultimate Fortissimo', type: 'ultra', owner: 'ino', gaugeCost: 3,
    range: [1, 3], pow: 4, spd: 3, arm: 6, grd: 0,
    text: 'After: Lose all Armor.',
    boostText: '[+] +1 POW, +1 SPD.\nHit: You may spend [2]. If you do, sustain this.',
    hooks: {
      afterLoseAllArmor: true,
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { pow: 1, spd: 1 }, sustainOnHitGaugeCost: 2 },
  },
];

const FAUST = [
  {
    key: 'faust_love', name: 'Love', type: 'special', owner: 'faust',
    range: [2, 4], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before: You may discard a Boost from your Boost area. If you do, +2 POW.\nAfter: Retreat 1.',
    boostText: '[+] Your attack is EX.\nNow: The opponent may spend {2}. If they do, discard this (it is still Cancellable).',
    hooks: {
      beforeOptionalDiscardOwnBoost: { powBonus: 2 },
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { pow: 1, spd: 1, arm: 1, grd: 1 }, oppSpendForceToDiscard: 2 },
  },
  {
    key: 'faust_mix_mix_mix', name: 'Mix Mix Mix', type: 'special', owner: 'faust',
    range: [1, 2], pow: 4, spd: 2, arm: 0, grd: 5,
    text: 'Before: Advance or Retreat 2.\nAfter: Advance or Retreat 2.',
    boostText: '[+] Now: Draw 2.\nBoth players have "After: Take 3 non-lethal damage and discard this (the other player loses the effect)".',
    hooks: {
      beforeInteractiveMove: { kind: 'advance_or_retreat', amount: 2 },
      afterSelfMove: { amount: 2 },
    },
    boost: { force: 0, continuous: true, resolve(ctx) { ctx.engine.draw(ctx.player, 2); }, sharedAfterDamageAndDiscard: 3 },
  },
  {
    key: 'faust_scarecrow', name: 'Scarecrow', type: 'special', owner: 'faust',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'If you have a Boost in play, -2 SPD and "Hit: +2 POW."\nBefore: Close 8.',
    boostText: '[+] Now: Push 1. Retreat 1. Draw 1.\nHit: Add this to your Gauge.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 8); },
      liveStatMods(owner) { return (owner && owner.boostsInPlay && owner.boostsInPlay.length > 0) ? { spd: -2 } : {}; },
      hit(ctx) { if (ctx.hadBoostInPlayAtHitStart || (ctx.attacker && ctx.attacker.boostsInPlay && ctx.attacker.boostsInPlay.length > 0)) ctx.powBonus = (ctx.powBonus || 0) + 2; },
    },
    boost: { force: 0, continuous: true, toGaugeIfHitThisStrike: true,
      resolve(ctx) {
        ctx.engine.pushAway(ctx.opponent, ctx.player, 1);
        ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
        ctx.engine.draw(ctx.player, 1);
      } },
  },
  {
    key: 'faust_snip_snip_snip', name: 'Snip Snip Snip', type: 'special', owner: 'faust',
    range: [1, 1], pow: 3, spd: 6, arm: 0, grd: 0,
    text: 'Ignore Guard.\nAfter: If you hit, add this to the opponent’s Boost area, ignoring Now effects, and sustain it.',
    boostText: '[+] -6 GRD.\nNow: Draw 2.',
    hooks: {
      ignoreGuard: true,
      after(ctx) {
        if (ctx.hitLanded && ctx.defender && ctx.attackerCard) {
          const baseCard = ctx.attackerCard._baseCard || ctx.attackerCard;
          if (ctx.engine.playForcedBoost(ctx.attacker, ctx.defender, baseCard, { sustainOnce: true, fromZone: 'attack', continuousToOpponent: true, ignoreNow: true, ignoreCost: true })) {
            ctx.attackGoesToGauge = false;
          }
        }
      },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { grd: -6 }, nowDraw: 2, targetPlayer: 'opponent' },
  },
  {
    key: 'faust_thrust', name: 'Thrust', type: 'special', owner: 'faust',
    range: [1, 5], pow: 4, spd: 3, arm: 0, grd: 4,
    text: 'Hit: Pull 2. If the opponent is at Range 1, +3 POW and Push 2.',
    boostText: '[+] Both players have "Before: Advance 1." and "After: Discard this (the other player loses the effect)".',
    hooks: {
      hit(ctx) {
        ctx.engine.pushToward(ctx.defender, ctx.attacker, 2);
        if (ctx.engine.range(ctx.attacker, ctx.defender) === 1) {
          ctx.powBonus = (ctx.powBonus || 0) + 3;
          ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        }
      },
    },
    boost: { cancelable: true, force: 0, continuous: true, sharedBeforeAdvance: 1, sharedAfterDiscard: true },
  },
  {
    key: 'faust_bone_crushing_excitement', name: 'Bone-crushing Excitement', type: 'ultra', owner: 'faust', gaugeCost: 4,
    range: [1, 1], pow: 7, spd: 3, arm: 0, grd: 0,
    text: 'Attacks with higher Speed do not hit you.\nBefore: Advance 3.',
    boostText: '[+] +0~1 RNG.\nBoth players have "Before: +1 POW".',
    hooks: { before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true); } , hitImmuneToFasterAttacks: true },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { pow: 1 }, opponentPowMod: 1 },
  },
  {
    key: 'faust_what_could_this_be', name: 'W-W-What Could this Be?', type: 'ultra', owner: 'faust', gaugeCost: 2,
    range: [2, 5], pow: 3, spd: 6, arm: 0, grd: 0,
    text: 'Before: Boost and sustain the top 2 cards of your deck (one at a time).',
    boostText: 'Advance or Retreat 2. Draw 1.',
    hooks: {
      before(ctx) {
        // Same primitive Faust's own character action uses (playForcedBoost), run twice.
        for (const card of ctx.engine.peekTopN(ctx.attacker, 2)) {
          ctx.engine.playForcedBoost(ctx.attacker, ctx.defender, card, { sustainOnce: true, fromZone: 'deck' });
        }
      },
    },
    boost: { force: 0, continuous: false, choice: { kind: 'direction', amount: 2 },
      resolve(ctx) {
        if (ctx.moveDirection === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true);
        else ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
        ctx.engine.draw(ctx.player, 1);
      } },
  },
];

const GIOVANNA = [
  {
    key: 'gio_sepultura', name: 'Sepultura', type: 'special', owner: 'giovanna',
    range: [1, 3], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Hit: The opponent must discard a random card.\nAfter: Close or Retreat 1.',
    boostText: 'Advance or Retreat 1. Draw 1.',
    hooks: {
      hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); },
      afterSelfMove: { mode: 'close_or_retreat', amount: 1 },
    },
    boost: { cancelable: true, force: 0, continuous: false, choice: { kind: 'direction', amount: 1 },
      resolve(ctx) {
        if (ctx.moveDirection === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true);
        else ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
        ctx.engine.draw(ctx.player, 1);
      } },
  },
  {
    key: 'gio_sol_nascente', name: 'Sol Nascente', type: 'special', owner: 'giovanna',
    range: [1, 2], pow: 3, spd: 6, arm: 0, grd: 0,
    text: 'After: Advance or Retreat 1.',
    boostText: 'Now: Draw 1.\nBefore: Close 1.',
    hooks: { afterSelfMove: { amount: 1 } },
    boost: { cancelable: true, force: 0, continuous: false, nowDraw: 1, nowClose: 1, resolve() {} },
  },
  {
    key: 'gio_sol_poente', name: 'Sol Poente', type: 'special', owner: 'giovanna',
    range: [1, 2], pow: 4, spd: 3, arm: 0, grd: 0,
    text: 'Before: Advance 1. If you Advanced past the opponent, Ignore Guard.',
    boostText: '[+] +1 POW, +1 ARM.\nNow: You may add a card from hand to your Gauge.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 1, true);
        if ((ctx.attacker.pos < ctx.defender.pos) !== before) ctx.attStats.ignoreGuard = true;
      },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, arm: 1 }, choice: { kind: 'optional_hand_to_gauge' },
      resolve(ctx) {
        if (ctx.handToGaugeUid === null) return;
        let idx = -1;
        if (ctx.handToGaugeUid) {
          idx = ctx.player.hand.findIndex(c => c.uid === ctx.handToGaugeUid);
        } else if (ctx.handToGaugeUid === undefined && ctx.player.hand.length > 0) {
          idx = 0;
        }
        if (idx !== -1) {
          const [c] = ctx.player.hand.splice(idx, 1);
          ctx.player.gauge.push(c);
          ctx.engine.consumeKnownHandKey(ctx.player, c.key);
          ctx.engine.logMsg(`${ctx.player.name} adds ${c.name} to Gauge (Sol Poente boost).`, 'gauge', ctx.player.id);
        }
      } },
  },
  {
    key: 'gio_triple_kick', name: 'Triple Kick', type: 'special', owner: 'giovanna',
    range: [1, 3], pow: 2, spd: 5, arm: 0, grd: 0,
    text: 'Hit: Draw 2. Spend up to {3}; for each spent, +1 POW.',
    boostText: '[+] Hit: Draw 2.',
    hooks: {
      hit(ctx) { ctx.engine.draw(ctx.attacker, 2); },
      optionalForceSpendForPow: { max: 3, powPerForce: 1 },
    },
    boost: { cancelable: true, force: 0, continuous: true, onHit(ctx) { ctx.engine.draw(ctx.player, 2); } },
  },
  {
    key: 'gio_trovao', name: 'Trovão', type: 'special', owner: 'giovanna',
    range: [1, 1], pow: 4, spd: 2, arm: 0, grd: 5,
    text: 'Before: Close 3.',
    boostText: '[+] Now: Close 2.\nHit: Add this to your Gauge.',
    hooks: { before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); } },
    boost: { force: 0, continuous: true, nowClose: 2, toGaugeIfHitThisStrike: true },
  },
  {
    key: 'gio_tempestade', name: 'Tempestade', type: 'ultra', owner: 'giovanna', gaugeCost: 1,
    range: [1, 1], pow: 3, spd: 6, arm: 0, grd: 0,
    text: 'Before: Advance 3.\nHit: Advantage.',
    boostText: '[+] +1 SPD.\nHit: Advantage.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true); },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Tempestade'); },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { spd: 1 },
      onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Tempestade boost'); } },
  },
  {
    key: 'gio_ventania', name: 'Ventania', type: 'ultra', owner: 'giovanna', gaugeCost: 4,
    range: [1, 2], pow: 6, spd: 7, arm: 0, grd: 0,
    text: 'Before: If you initiated, Close 2.',
    boostText: 'Close 3.',
    hooks: {
      before(ctx) { if (ctx.attacker.id === ctx.strikeInitiator.id) ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { cancelable: true, force: 0, continuous: false, nowClose: 3, resolve() {} },
  },
];

const JACKO = [
  {
    key: 'jacko_chain_of_chiron', name: 'Chain of Chiron', type: 'special', owner: 'jacko',
    range: [2, 3], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'After: Advance or Retreat 1.',
    boostText: '[+] +1 POW, +2 ARM.\nAfter: Lose all Armor. You may add this to your Gauge.',
    hooks: { afterSelfMove: { amount: 1 } },
    boost: { force: 0, continuous: true, statMods: { pow: 1, arm: 2 }, toGaugeAfterStrike: true, afterLoseAllArmor: true },
  },
  {
    key: 'jacko_countdown', name: 'Countdown', type: 'special', owner: 'jacko',
    range: [0, 0], pow: 1, spd: 2, arm: 3, grd: 4,
    text: 'Before: For each Boost you have in play, +0~1 RNG and +1 POW.',
    boostText: 'Add a card from your discard pile to your Gauge.',
    hooks: {
      dynamicRangeMaxBonus(owner) { return owner.boostsInPlay.length; },
      before(ctx) { ctx.powBonus = (ctx.powBonus || 0) + ctx.attacker.boostsInPlay.length; },
    },
    boost: { cancelable: true, force: 0, continuous: false,
      resolve(ctx) {
        const c = ctx.player.discard.pop();
        if (c) { ctx.player.gauge.push(c); ctx.engine.logMsg(`${ctx.player.name} adds ${c.name} from discard to Gauge (Countdown boost).`); }
      } },
  },
  {
    key: 'jacko_iron_pumpkin', name: 'Iron Pumpkin', type: 'special', owner: 'jacko',
    range: [3, 4], pow: 2, spd: 6, arm: 0, grd: 0,
    text: 'Hit: Draw 1.',
    boostText: '[+] +1 SPD.\nHit: You may add this to your Gauge.',
    hooks: { hit(ctx) { ctx.engine.draw(ctx.attacker, 1); } },
    boost: { force: 0, continuous: true, statMods: { spd: 1 }, toGaugeIfHitThisStrike: true },
  },
  {
    key: 'jacko_servant_shout', name: 'Servant Shout', type: 'special', owner: 'jacko',
    range: [1, 1], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'Before: If you have a Boost in play, +0~3 RNG.',
    boostText: '[+] +0~1 RNG.\nNow: Draw 1.',
    hooks: { dynamicRangeMaxBonus(owner) { return owner.boostsInPlay.length > 0 ? 3 : 0; } },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, nowDraw: 1 },
  },
  {
    key: 'jacko_throw_servant', name: 'Throw Servant', type: 'special', owner: 'jacko',
    range: [2, 6], pow: 3, spd: 2, arm: 0, grd: 6,
    text: 'After: You may play and sustain a Continuous Boost from your hand or Gauge (you cannot Cancel it).',
    boostText: '[+] Now: Retreat 2.\nHit: Draw 1. Add a card from your hand to your Gauge.',
    hooks: {
      after(ctx) {
        // Same forced-Boost primitive his character action uses; hand first, then Gauge.
        const pool = [...ctx.attacker.hand, ...ctx.attacker.gauge];
        const pick = pool.find(c => c.boost && c.boost.continuous);
        if (!pick) return;
        const hi = ctx.attacker.hand.findIndex(c => c.uid === pick.uid);
        const fromZone = hi !== -1 ? 'hand' : 'gauge';
        if (hi !== -1) ctx.attacker.hand.splice(hi, 1);
        else ctx.attacker.gauge = ctx.attacker.gauge.filter(c => c.uid !== pick.uid);
        const ok = ctx.engine.playForcedBoost(ctx.attacker, ctx.defender, pick, { sustainOnce: true, fromZone });
        if (!ok) {
          if (hi !== -1) ctx.attacker.hand.splice(hi, 0, pick);
          else ctx.attacker.gauge.push(pick);
        }
      },
    },
    boost: { force: 0, continuous: true,
      resolve(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2); },
      onHit(ctx) {
        ctx.engine.draw(ctx.player, 1);
        ctx.engine.addLowestCardFromHandToGauge(ctx.player, 'Throw Servant boost');
      } },
  },
  {
    key: 'jacko_cheer_servant_on', name: 'Cheer Servant On', type: 'ultra', owner: 'jacko', gaugeCost: 3,
    range: [1, 2], pow: 4, spd: 6, arm: 0, grd: 0,
    text: 'Hit: You may sustain one of your Boosts. Advantage.',
    boostText: 'Add the top 2 cards of your deck to your Gauge.',
    hooks: {
      hit(ctx) {
        const b = ctx.attacker.boostsInPlay[0];
        if (b) { b._sustainOnce = true; ctx.engine.logMsg(`${ctx.attacker.name} sustains ${b.card.name} (Cheer Servant On).`); }
        ctx.engine.grantAdvantage(ctx.attacker, 'Cheer Servant On');
      },
    },
    boost: { force: 0, continuous: false,
      resolve(ctx) {
        const top = ctx.engine.peekTopN(ctx.player, 2);
        if (top.length) {
          ctx.player.gauge.push(...top);
          ctx.engine.logMsg(`${ctx.player.name} adds ${top.length} card(s) from the top of their deck to Gauge (Cheer Servant On boost).`);
        }
      } },
  },
  {
    key: 'jacko_forever_elysion_driver', name: 'Forever Elysion Driver', type: 'ultra', owner: 'jacko', gaugeCost: 2,
    range: [1, 1], pow: 6, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Draw 3.',
    boostText: '[+] +1 SPD.\nHit: Advantage.',
    hooks: { hit(ctx) { ctx.engine.draw(ctx.attacker, 3); } },
    boost: { force: 0, continuous: true, statMods: { spd: 1 },
      onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Forever Elysion Driver boost'); } },
  },
];

// Happy Chaos's Deus Ex Machina is not a deck card: it never shuffles in, never goes
// to Gauge, and is only ever set by his Exceed (see CHARACTERS.happychaos.onExceed).
// `copies: 0` keeps buildDeck from adding it while leaving it reachable by key.
const HAPPYCHAOS = [
  {
    key: 'hc_deus_ex_machina', name: 'Deus Ex Machina', type: 'unique', owner: 'happychaos', copies: 0, neverLeavesPlay: true,
    range: [1, 5], pow: 4, spd: 4, arm: 0, grd: 5,
    text: 'Hit: Shuffle your sealed area into your deck. Draw 3.',
    boostText: '',
    hooks: {
      hit(ctx) {
        const n = ctx.attacker.sealedCards.length;
        if (n > 0) {
          ctx.attacker.deck.push(...ctx.attacker.sealedCards.splice(0));
          ctx.engine.shuffleDeck(ctx.attacker);
          ctx.engine.logMsg(`${ctx.attacker.name} shuffles ${n} sealed card(s) into their deck (Deus Ex Machina).`);
        }
        ctx.engine.draw(ctx.attacker, 3);
      },
    },
    boost: { force: 0, continuous: false, resolve() {} },
  },
  {
    key: 'hc_at_the_ready', name: 'At the Ready', type: 'special', owner: 'happychaos',
    range: [1, 2], pow: 2, spd: 6, arm: 0, grd: 0,
    text: 'Hit: You may draw 2 or return a card from your sealed area to your hand.',
    boostText: '[+] +1 POW.\nNow: You may spend {1}. If you do, discard another Boost from play.',
    hooks: {
      hit(ctx) {
        // Returning a sealed card is only possible when something is sealed; when it
        // is, it is the stronger half (sealed cards are otherwise gone for good).
        const c = ctx.attacker.sealedCards.pop();
        if (c) { ctx.attacker.hand.push(c); ctx.engine.logMsg(`${ctx.attacker.name} returns sealed ${c.name} to hand (At the Ready).`); }
        else ctx.engine.draw(ctx.attacker, 2);
      },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1 }, choice: { kind: 'discard_continuous_boost', payCost: 1 } },
  },
  {
    key: 'hc_fire', name: 'Fire', type: 'special', owner: 'happychaos', copies: 3,
    range: [2, 5], pow: 2, spd: 4, arm: 0, grd: 0,
    text: 'Hit: Spend up to {3}. For each spent, +1 POW and draw 1.',
    boostText: '[+] +2 ARM.\nNow: Spend up to 3 life. For each life spent, draw 1.',
    hooks: {
      optionalForceSpendForPow: { max: 3, powPerForce: 1, drawPerForce: 1 },
    },
    boost: { force: 0, continuous: true, statMods: { arm: 2 }, choice: { kind: 'life_for_draw', max: 3, lifePerDraw: 1 },
      resolve(ctx) {
        const spend = Math.max(0, Math.min(3, ctx.lifeSpendForDraw || 0));
        if (spend > 0) {
          ctx.engine.takeDamageNonLethal(ctx.player, spend);
          ctx.engine.draw(ctx.player, spend);
        }
      } },
  },
  {
    key: 'hc_cheap_shot', name: 'Cheap Shot', type: 'ultra', owner: 'happychaos', gaugeCost: 1, copies: 3,
    range: [1, 4], pow: 0, spd: 6, arm: 0, grd: 0,
    text: 'Hit: Push or Pull 1.\nAfter: If the opponent is stunned, they must discard 2 cards.',
    boostText: 'Return a card from your sealed area to your hand. Add this to your Gauge.',
    hooks: {
      interactiveHit: 'grasp_move',
      moveMin: 1, moveMax: 1,
      afterStunCheck(ctx, opponentWasStunned) {
        if (opponentWasStunned) ctx.engine.randomDiscardFromHand(ctx.defender, 2);
      },
    },
    boost: { cancelable: true, force: 0, continuous: false, toGaugeInstead: true,
      resolve(ctx) {
        const c = ctx.player.sealedCards.pop();
        if (c) { ctx.player.hand.push(c); ctx.engine.logMsg(`${ctx.player.name} returns sealed ${c.name} to hand (Cheap Shot boost).`); }
      } },
  },
  {
    key: 'hc_gun_down', name: 'Gun Down', type: 'ultra', owner: 'happychaos', gaugeCost: 1, copies: 3,
    range: [2, 5], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Ignore Guard.\nHit: The opponent must discard a card.\nAfter: Seal this.',
    boostText: '[+] Now: Retreat 1 or 2. You may spend {1}. If you do, Strike.\nHit: Add this to your Gauge.',
    sealAfterUse: true,
    hooks: { hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); } , ignoreGuard: true },
    boost: { force: 0, continuous: true, toGaugeIfHitThisStrike: true, choice: { kind: 'self_retreat', min: 1, max: 2 }, optionalForceSpend: { max: 1, triggersStrike: true },
      resolve(ctx) {
        const steps = ctx.advanceSteps != null ? ctx.advanceSteps : 2;
        if (steps > 0) ctx.engine.retreatSelf(ctx.player, ctx.opponent, steps);
        if (ctx.bonusForceSpent >= 1) ctx.grantTriggersStrike = true;
      } },
  },
  {
    key: 'hc_steady_aim', name: 'Steady Aim', type: 'ultra', owner: 'happychaos', gaugeCost: 1, copies: 3,
    range: [3, 8], pow: 4, spd: 2, arm: 0, grd: 6,
    text: 'You may initiate with this face-up. If you do, it has +2 POW and Ignore Armor.\nAfter: Seal this.',
    boostText: 'Advance 3. If you Advanced past the opponent, take another action. Seal this.',
    sealAfterUse: true,
    // Face-up initiation is Sagat's mechanic (engine.setFaceUpThisStrike +
    // CHARACTERS[key].faceUpStatBonus); the Ignore Armor half rides along in
    // happychaos's own faceUpStatBonus in CHARACTERS.
    canInitiateFaceUp: true,
    hooks: {},
    boost: { force: 0, continuous: false, sealAfterUse: true,
      resolve(ctx) {
        const beforeSide = ctx.player.pos < ctx.opponent.pos;
        ctx.engine.advanceSelf(ctx.player, ctx.opponent, 3, true);
        if (beforeSide !== (ctx.player.pos < ctx.opponent.pos)) ctx.grantBonusAction = true;
      } },
  },
];

const GOLDLEWIS = [
  {
    key: 'gold_bt_crush', name: 'Behemoth Typhoon Crush', type: 'special', owner: 'goldlewis',
    range: [1, 2], pow: 5, spd: 2, arm: 0, grd: 6,
    text: 'Ignore Armor.\nAfter: Close 2.',
    boostText: '[+] +0~1 RNG.\nHit: Push or Pull 1.',
    hooks: { after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); } , ignoreArmor: true },
    boost: { cancelable: true, force: 0, continuous: true, rangeMaxBonus: 1,
      onHit(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 1); } },
  },
  {
    key: 'gold_bt_drop', name: 'Behemoth Typhoon Drop', type: 'special', owner: 'goldlewis',
    range: [1, 2], pow: 5, spd: 3, arm: 0, grd: 0,
    text: 'Ignore Guard.\nHit: The opponent must discard 2 random cards.',
    boostText: '[+] Attacks at Range 4+ do not hit you.\nAt the start of your turn, Close 2 and discard this.',
    hooks: { hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 2); } , ignoreGuard: true },
    // "Range 4+" spelled out to the board's maximum useful distance, the same way
    // Hakumen's Enma boost enumerates its own protected ranges.
    boost: { force: 0, continuous: true, rangeImmuneRanges: [4, 5, 6, 7, 8], startOfTurnCloseAndDiscard: 2 },
  },
  {
    key: 'gold_bt_hurl', name: 'Behemoth Typhoon Hurl', type: 'special', owner: 'goldlewis',
    range: [1, 1], pow: 6, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 1.\nHit: Pull 1.',
    boostText: '[+] +1 POW, +1 SPD.\nNow: You may spend {2}. If you do, Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      hit(ctx) { ctx.engine.pushToward(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, spd: 1 }, optionalForceSpend: { max: 2, min: 2, triggersStrike: true },
      resolve(ctx) { if (ctx.bonusForceSpent >= 2) ctx.grantTriggersStrike = true; } },
  },
  {
    key: 'gold_bt_rise', name: 'Behemoth Typhoon Rise', type: 'special', owner: 'goldlewis',
    range: [1, 3], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'If you initiated, +2 POW.\nHit: Push 2. Draw 1.',
    boostText: '[+] +6 GRD.\nNow: Draw 1.',
    hooks: {
      powBonusIfInitiating: 2,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { grd: 6 }, nowDraw: 1 },
  },
  {
    key: 'gold_bt_slam', name: 'Behemoth Typhoon Slam', type: 'special', owner: 'goldlewis',
    range: [2, 4], pow: 4, spd: 4, arm: 3, grd: 3,
    text: 'Hit: Push or Pull 1.\nAfter: Lose all Armor.',
    boostText: '[+] +1 POW.\nNow: Spend up to {5}. For each spent, draw 2.',
    hooks: {
      interactiveHit: 'grasp_move',
      moveMin: 1, moveMax: 1,
      afterLoseAllArmor: true,
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1 }, optionalForceSpend: { max: 5 },
      resolve(ctx) { if (ctx.bonusForceSpent) ctx.engine.draw(ctx.player, 2 * ctx.bonusForceSpent); } },
  },
  {
    key: 'gold_bt_smash', name: 'Behemoth Typhoon Smash', type: 'special', owner: 'goldlewis',
    range: [1, 2], pow: 4, spd: 3, arm: 0, grd: 3,
    text: 'If you initiated, +2 ARM.\nAfter: Draw 2.',
    boostText: '[+] +2 POW.\nHit: Advantage.',
    hooks: { after(ctx) { ctx.engine.draw(ctx.attacker, 2); } , liveStatMods(owner, opponent, engine, info) { return info.initiator ? { arm: 2 } : {}; } },
    // `armBonusIfDefending` is the existing defender-side twin of this; the initiator
    // side has no numeric ARM hook, so it rides on the generic set-time bonus below.
    boost: { force: 0, continuous: true, statMods: { pow: 2 },
      onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Behemoth Typhoon Smash boost'); } },
  },
  {
    key: 'gold_bt_spin', name: 'Behemoth Typhoon Spin', type: 'special', owner: 'goldlewis',
    range: [2, 3], pow: 6, spd: 2, arm: 1, grd: 4,
    text: 'If you initiated, +2 GRD.\nHit: Push or Pull 2, Advantage.',
    boostText: '[+] Opponents cannot Advance past you.\nAt the start of your turn, add this to your Gauge.',
    hooks: {
      liveStatMods(owner, opponent, engine, info) { return info.initiator ? { grd: 2 } : {}; },
      interactiveHit: 'grasp_move',
      moveMin: 2, moveMax: 2,
      afterInteractiveMove(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Behemoth Typhoon Spin'); },
    },
    boost: { cancelable: true, force: 0, continuous: true, blocksOpponentPassThrough: true, expireToGaugeAtStartOfNextTurn: true },
  },
  {
    key: 'gold_bt_swing', name: 'Behemoth Typhoon Swing', type: 'special', owner: 'goldlewis',
    range: [1, 2], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'If you initiated, +2 SPD.\nHit: Close 1, Advantage.',
    boostText: '[+] +1 POW.\nNow: Spend up to {3}. For each spent, Close 1.',
    hooks: {
      spdBonusIfInitiating: 2,
      hit(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); ctx.engine.grantAdvantage(ctx.attacker, 'Behemoth Typhoon Swing'); },
    },
    boost: { cancelable: true, force: 0, continuous: true, statMods: { pow: 1 }, optionalForceSpend: { max: 3 },
      resolve(ctx) { if (ctx.bonusForceSpent) ctx.engine.closeSelf(ctx.player, ctx.opponent, ctx.bonusForceSpent); } },
  },
  {
    key: 'gold_burn_it_down', name: 'Burn it Down', type: 'ultra', owner: 'goldlewis', gaugeCost: 3,
    range: [4, 8], pow: 5, spd: 3, arm: 0, grd: 6,
    text: 'Hit: Close 8.',
    boostText: 'Advance or Retreat 1. You may return a Special from your discard pile to your hand.',
    hooks: { hit(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 8); } },
    boost: { force: 0, continuous: false, choice: { kind: 'direction', amount: 1 },
      resolve(ctx) {
        if (ctx.moveDirection === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true);
        else ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
        const idx = ctx.player.discard.map(c => c.type).lastIndexOf('special');
        if (idx !== -1) {
          const [c] = ctx.player.discard.splice(idx, 1);
          ctx.player.hand.push(c);
          ctx.engine.logMsg(`${ctx.player.name} returns ${c.name} from discard to hand (Burn it Down boost).`);
        }
      } },
  },
  {
    key: 'gold_down_with_the_system', name: 'Down With the System', type: 'ultra', owner: 'goldlewis', gaugeCost: 2,
    exBonusPow: 4, exExtraGaugeCost: 2,
    range: [1, 2], pow: 3, spd: 7, arm: 0, grd: 0,
    text: 'When validating this, if it is EX, it gains +4 POW and costs [2] more.',
    boostText: '[+] +1 POW, +1 ARM.\nNow: You may return a Special from your discard pile to your hand.',
    hooks: {},
    boost: { force: 0, continuous: true, statMods: { pow: 1, arm: 1 },
      resolve(ctx) {
        const idx = ctx.player.discard.map(c => c.type).lastIndexOf('special');
        if (idx !== -1) {
          const [c] = ctx.player.discard.splice(idx, 1);
          ctx.player.hand.push(c);
          ctx.engine.logMsg(`${ctx.player.name} returns ${c.name} from discard to hand (Down With the System boost).`);
        }
      } },
  },
];

// Zato-1 — the one character in this project with a THIRD entity on the board.
// Eddie (see engine.js's Eddie section and CHARACTERS.zato1 below) starts out of
// play; Zato's Normals place him, and while he is in play every Special/Ultra here
// measures its Range FROM Eddie's space instead of Zato's, hits for Advantage, and
// sends Eddie away again at Cleanup — except the two cards that print "Do not remove
// Eddie from play during Cleanup" (`keepsEddieOnCleanup`). Card names are quoted in
// EXdata.xlsx (they are the summoning calls, printed with the quotes) and are
// transcribed with them.
const ZATO = [
  {
    key: 'zato_pierce', name: '"Pierce"', type: 'special', owner: 'zato1',
    range: [1, 1], pow: 3, spd: 6, arm: 0, grd: 0,
    text: 'Hit: Push or Pull 1.\nAfter: If the opponent is stunned, draw 2.',
    boostText: '[+] +1 POW.\nNow: You may Push 1.',
    hooks: {
      interactiveHit: 'grasp_move', moveMin: 1, moveMax: 1,
      afterStunCheck(ctx, opponentStunned) { if (opponentStunned) ctx.engine.draw(ctx.attacker, 2); },
    },
    // "You may Push 1" auto-resolves to taking it, per this file's "up to X"/"you may"
    // convention for effects with no cost attached.
    boost: { cancelable: true, force: 0, continuous: true, statMods: { pow: 1 },
      resolve(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 1); } },
  },
  {
    key: 'zato_thats_a_lot', name: '"That’s a lot!"', type: 'special', owner: 'zato1',
    range: [2, 4], pow: 5, spd: 3, arm: 0, grd: 4,
    text: 'After: Advance up to 2.',
    boostText: '[+] Now: You may spend {1}. If you do, Strike.\nAfter: Advance or Retreat 1 or 2.',
    hooks: { afterSelfMove: { mode: 'advance_up_to', min: 0, max: 2 } },
    boost: { force: 0, continuous: true, afterMove: { min: 1, max: 2 }, optionalForceSpend: { max: 1, triggersStrike: true },
      resolve(ctx) { if (ctx.bonusForceSpent >= 1) ctx.grantTriggersStrike = true; } },
  },
  {
    key: 'zato_leap', name: '"Leap"', type: 'special', owner: 'zato1',
    range: [1, 3], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Hit: Push 1 from the source of this attack. Draw 1.',
    boostText: '[+] +1 SPD.\nNow: Place Eddie into your space. Advance or Retreat 2.',
    hooks: {
      // "From the SOURCE of this attack" is the whole point of the clause: with Eddie
      // on the board this attack originates at Eddie, so the push is away from Eddie
      // (which can shove the opponent TOWARD Zato), not away from Zato.
      hit(ctx) {
        ctx.engine.pushAwayFromAttackSource(ctx.attacker, ctx.defender, ctx.attackerCard, 1);
        ctx.engine.draw(ctx.attacker, 1);
      },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1 }, choice: { kind: 'direction', amount: 2 },
      resolve(ctx) {
        ctx.engine.placeEddie(ctx.player, ctx.player.pos, 'Leap boost');
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true);
      } },
  },
  {
    key: 'zato_oppose', name: '"Oppose"', type: 'special', owner: 'zato1',
    range: [0, 1], pow: 0, spd: 2, arm: 2, grd: 5,
    keepsEddieOnCleanup: true,
    text: 'Do not remove Eddie from play during Cleanup.\nBefore: If you were hit, +3 POW.',
    boostText: 'Advance or Retreat 1. You may add a card from your hand to your Gauge.',
    hooks: {
      // `_wasHitThisStrike` is set by the OPPONENT's activation, so this only reads
      // true when their card was faster — exactly what "if you were hit" means here.
      before(ctx) { if (ctx.attacker.strikeState.wasHit) ctx.powBonus = (ctx.powBonus || 0) + 3; },
    },
    boost: { cancelable: true, force: 0, continuous: false, choice: { kind: 'direction', amount: 1 },
      resolve(ctx) {
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true);
        ctx.engine.addLowestCardFromHandToGauge(ctx.player, 'Oppose boost');
      } },
  },
  {
    key: 'zato_damned_fang', name: 'Damned Fang', type: 'special', owner: 'zato1',
    range: [1, 1], pow: 4, spd: 3, arm: 0, grd: 0,
    text: 'Ignore Guard.\nHit: Pull 2 (toward Zato-1). Draw 2.',
    boostText: '[+] Attacks at Range 4+ don’t hit you.\nAt the start of your turn, add this to your Gauge.',
    hooks: {
      ignoreGuard: true,
      // The sheet spells out "(toward Zato-1)" precisely because the attack itself may
      // have come from Eddie — the pull is toward the character, not the source.
      hit(ctx) {
        ctx.engine.pushToward(ctx.defender, ctx.attacker, 2);
        ctx.engine.draw(ctx.attacker, 2);
      },
    },
    boost: { cancelable: true, force: 0, continuous: true, rangeImmuneRanges: [4, 5, 6, 7, 8], expireToGaugeAtStartOfNextTurn: true },
  },
  {
    key: 'zato_invite_hell', name: 'Invite Hell', type: 'special', owner: 'zato1',
    range: [2, 5], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Before: If Eddie is in play, +2 POW and place Eddie in your space (before calculating Range).\nHit: Draw 1.',
    boostText: 'Place Eddie in any space.',
    hooks: {
      // Recalling Eddie to Zato's own space BEFORE the range check is what makes this
      // card work: it measures from Eddie (it is a Special), and this clause moves
      // Eddie onto Zato first, so the printed 2~5 band is measured from Zato after all.
      before(ctx) {
        if (ctx.engine.eddieInPlay(ctx.attacker)) {
          ctx.powBonus = (ctx.powBonus || 0) + 2;
          ctx.engine.placeEddie(ctx.attacker, ctx.attacker.pos, 'Invite Hell');
        }
      },
      hit(ctx) { ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: { cancelable: true, force: 0, continuous: false, choice: { kind: 'eddie_space' },
      resolve(ctx) {
        if (ctx.eddieSpace != null) ctx.engine.placeEddie(ctx.player, ctx.eddieSpace, 'Invite Hell boost');
      } },
  },
  {
    key: 'zato_amorphous', name: 'Amorphous', type: 'ultra', owner: 'zato1', gaugeCost: 4,
    range: [3, 3], pow: 6, spd: 1, arm: 2, grd: 0,
    text: 'Stun Immunity.\nAfter: Draw 3.',
    boostText: '[+] Now: Strike.\nHit: If the opponent is between you and Eddie, +3 POW.',
    hooks: { after(ctx) { ctx.engine.draw(ctx.attacker, 3); } , stunImmune: true },
    boost: { force: 0, continuous: true, triggersStrike: true,
      onHit(ctx) {
        const eddie = ctx.player.eddiePos;
        if (eddie == null) return;
        const lo = Math.min(ctx.player.pos, eddie), hi = Math.max(ctx.player.pos, eddie);
        if (ctx.opponent.pos > lo && ctx.opponent.pos < hi) ctx.powBonus = (ctx.powBonus || 0) + 3;
      } },
  },
  {
    key: 'zato_sun_void', name: 'Sun Void', type: 'ultra', owner: 'zato1', gaugeCost: 2,
    range: [0, 1], pow: 3, spd: 7, arm: 0, grd: 0,
    keepsEddieOnCleanup: true,
    text: 'Do not remove Eddie from play during Cleanup.',
    boostText: '[+] +1 POW.\nNow: You may spend {2}. If you do, return 2 Specials from your discard pile to your hand.',
    boost: { force: 0, continuous: true, statMods: { pow: 1 }, optionalForceSpend: { min: 2, max: 2 },
      resolve(ctx) {
        if ((ctx.bonusForceSpent || 0) < 2) return;
        const specials = ctx.player.discard.filter(c => c.type === 'special').slice(-2);
        for (const c of specials) {
          ctx.player.discard.splice(ctx.player.discard.findIndex(d => d.uid === c.uid), 1);
          ctx.player.hand.push(c);
        }
        if (specials.length) {
          ctx.engine.logMsg(`${ctx.player.name} returns ${specials.map(c => c.name).join(', ')} from discard to hand (Sun Void boost).`, 'draw', ctx.player.id);
        }
      } },
  },
];

// ============================================================
// SEASON 5 — BLAZBLUE
// ============================================================
// Source: EXdata.xlsx, one sheet per fighter, transcribed 2026-08-17. Card text in
// `text`/`boostText` is the workbook's wording; anything the engine can't express
// yet is called out in a `// DEFERRED:` comment on the card itself, never quietly
// dropped from the printed text.
//
// Two mechanics are shared by the whole season and live in engine.js rather than
// here (see its Overdrive section and the Astral Heat notes in buildDeck/
// manualReshuffle/endOfTurnDraw):
//   - OVERDRIVE: Exceeding sends the Gauge you paid to an Overdrive area instead of
//     the discard pile; one card leaves it at the start of each of your turns,
//     firing your character's Overdrive effect, and you Revert when it empties.
//     Declared per character as `overdrive: { text, options?, resolve }`.
//   - ASTRAL HEAT: each fighter's last card (`isAstral: true`) starts out of play and
//     comes to hand instead of the end-of-turn draw on the turn they take the
//     Reshuffle action.
// Season 5 fighters use the shared S1-5 NORMALS pool (confirmed against the
// workbook's "Normals (S1-5)" sheet), so none of them set a `normals` field.

const RAGNA = [
  {
    key: 'ragna_blood_scythe', name: 'Blood Scythe', type: 'special', owner: 'ragna',
    range: [1, 2], pow: 5, spd: 1, arm: 0, grd: 6,
    text: 'Before: Advance 1.\nHit: Add the top card of your discard to Gauge.',
    boostText: '[+] Now: Close 1 and draw 1.\nHit: Gain 2 life.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 1, true); },
      hit(ctx) {
        const top = ctx.attacker.discard.pop();
        if (top) {
          ctx.attacker.gauge.push(top);
          ctx.engine.logMsg(`${ctx.attacker.name} adds ${top.name} from their discard to Gauge (Blood Scythe).`);
        }
      },
    },
    boost: { force: 0, continuous: true,
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 1); ctx.engine.draw(ctx.player, 1); },
      onHit(ctx) { ctx.engine.gainLife(ctx.player, 2); },
    },
  },
  {
    key: 'ragna_dead_spike', name: 'Dead Spike', type: 'special', owner: 'ragna',
    range: [2, 4], pow: 5, spd: 3, arm: 0, grd: 4,
    text: 'Hit: Push 1.\nAfter: Close 1 or 2.',
    boostText: '[+] +1 SPD.\nHit: Push 1 or 2.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
      // "Close 1 or 2" auto-resolves to 2 (this codebase's "up to X" convention —
      // see the header comment at the top of this file); closing is always what
      // this card wants, so the choice is a formality rather than a real decision.
      after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1 },
      onHit(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 2); } },
  },
  {
    key: 'ragna_gauntlet_hades', name: 'Gauntlet Hades', type: 'special', owner: 'ragna',
    range: [1, 2], pow: 4, spd: 3, arm: 0, grd: 4,
    text: 'Ignore Armor.\nBefore: Advance 1 or 2. If you Advanced past the opponent, this attack does not hit.',
    boostText: '[+] Now: Draw 2.\nHit: Advantage.',
    hooks: {
      ignoreArmor: true,
      // This is a real choice: at Range 2, Advance 1 connects while Advance 2
      // crosses past and makes the attack miss.  Keeping it declarative routes both
      // a human prompt and the Modern Planner through the Rules Oracle.
      beforeInteractiveMove: { kind: 'advance', min: 1, max: 2 },
      selfCannotHitIfSideSwap: true,
    },
    boost: { force: 0, continuous: true,
      resolve(ctx) { ctx.engine.draw(ctx.player, 2); },
      onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Gauntlet Hades boost'); } },
  },
  {
    key: 'ragna_hells_fang', name: "Hell's Fang", type: 'special', owner: 'ragna',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before: Close 3.\nHit: Push 2 and Advantage.',
    boostText: '[+] +1 POW, +2 ARM.\nNow: You may spend 2 life to draw 1.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); },
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, "Hell's Fang");
      },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1, arm: 2 },
      choice: { kind: 'life_for_draw', max: 2, lifePerDraw: 0.5 },
      resolve(ctx) {
        // The generic life-for-draw picker expresses amounts in life; this card's
        // printed exchange is exactly two life for one card.
        if ((ctx.lifeSpendForDraw || 0) >= 2 && ctx.engine.spendLife(ctx.player, 2, 2, "Hell's Fang") === 2) ctx.engine.draw(ctx.player, 1);
      },
    },
  },
  {
    key: 'ragna_inferno_divider', name: 'Inferno Divider', type: 'special', owner: 'ragna', forceCost: 1,
    range: [1, 2], pow: 3, spd: 7, arm: 0, grd: 0,
    text: 'Hit: If you initiated this Strike, +2 POW and Push 1.',
    boostText: '[+] +1 POW and Stun Immunity.',
    hooks: {
      hit(ctx) {
        if (ctx.strikeInitiator === ctx.attacker) {
          ctx.powBonus = (ctx.powBonus || 0) + 2;
          ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
        }
      },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 1 }, stunImmune: true },
  },
  {
    key: 'ragna_carnage_scissors', name: 'Carnage Scissors', type: 'ultra', owner: 'ragna', gaugeCost: 2,
    range: [1, 1], pow: 5, spd: 3, arm: 0, grd: 0,
    text: "Attacks at Range 4-5 don't hit you.\nBefore: Close 4.",
    boostText: '[+] +2 POW.\nNow, Range 1: Push 2 and Strike.',
    hooks: { before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 4); } , rangeImmuneRanges: [4, 5] },
    boost: { force: 0, continuous: true, statMods: { pow: 2 },
      resolve(ctx) {
        if (ctx.engine.range(ctx.player, ctx.opponent) === 1) ctx.engine.pushAway(ctx.opponent, ctx.player, 2);
      },
      triggersStrike: true },
  },
  {
    key: 'ragna_devoured_by_darkness', name: 'Devoured By Darkness', type: 'ultra', owner: 'ragna', gaugeCost: 3,
    range: [1, 2], pow: 5, spd: 5, arm: 0, grd: 0,
    text: 'If in Exceed, +0~1 RNG and +1 SPD.\nHit: Gain 3 life.',
    boostText: 'Spend up to 5 life to draw that many cards. Take another action.',
    hooks: {
      // "+0~1RNG" auto-resolves to +1 (established convention); the Exceed gating is
      // the real condition, and it is checked live rather than at deck-build time.
      dynamicRangeMaxBonus(owner) { return owner && owner.exceeded ? 1 : 0; },
      liveStatMods(owner) { return owner && owner.exceeded ? { spd: 1 } : {}; },
      hit(ctx) { ctx.engine.gainLife(ctx.attacker, 3); },
    },
    boost: { force: 1, continuous: false, bonusAction: true,
      choice: { kind: 'life_for_draw', max: 5, lifePerDraw: 1 },
      resolve(ctx) {
        const spent = ctx.engine.spendLife(ctx.player, ctx.lifeSpendForDraw || 0, 5, 'Devoured By Darkness');
        if (spent > 0) ctx.engine.draw(ctx.player, spent);
      },
    },
  },
  {
    key: 'ragna_black_onslaught', name: 'Black Onslaught', type: 'ultra', owner: 'ragna', gaugeCost: 4,
    isAstral: true, copies: 1,
    range: [2, 3], pow: 6, spd: 6, arm: 0, grd: 0,
    text: 'Before: If you have exactly 1 life, +6 POW.',
    boostText: 'Draw 2. Seal this and take another action.',
    hooks: {
      before(ctx) { if (ctx.attacker.life === 1) ctx.powBonus = (ctx.powBonus || 0) + 6; },
    },
    boost: { force: 0, continuous: false, bonusAction: true, sealAfterUse: true,
      resolve(ctx) { ctx.engine.draw(ctx.player, 2); } },
  },
];

const JIN = [
  {
    key: 'jin_crystal_strike', name: 'Crystal Strike', type: 'special', owner: 'jin',
    range: [1, 1], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 3.\nHit: Push 1.',
    boostText: '[+] Ignore Armor.\nNow: Strike. Hit: Add this to your Gauge.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, ignoreArmor: true, triggersStrike: true, toGaugeIfHitThisStrike: true },
  },
  {
    key: 'jin_dual_ice_strike', name: 'Dual Ice Strike', type: 'special', owner: 'jin',
    range: [1, 2], pow: 3, spd: 3, arm: 3, grd: 3,
    text: 'Hit: Push 2. If the opponent is at the edge of the arena, Advantage.',
    boostText: '[+] The opponent cannot move.\nAt the end of your next turn, add this to your Gauge.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        if (ctx.engine.isAtEdge(ctx.defender)) ctx.engine.grantAdvantage(ctx.attacker, 'Dual Ice Strike');
      },
    },
    // "The opponent cannot move" = they can still be Pushed/Pulled, they just can't
    // move themselves (the workbook's own Notes column says exactly this), which is
    // what Nu-13's Sword Dance boost also grants — see opponentCannotMove in engine.js.
    boost: { force: 1, continuous: true, opponentCannotMove: true, expireToGaugeAfterTurns: 1 },
  },
  {
    key: 'jin_ice_blade', name: 'Ice Blade', type: 'special', owner: 'jin',
    range: [2, 5], pow: 4, spd: 3, arm: 0, grd: 5,
    text: 'Hit: Close up to 2, then draw 1.',
    boostText: 'Push 1, draw 1, take another action.',
    hooks: {
      hit(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: false, bonusAction: true,
      resolve(ctx) { ctx.engine.pushAway(ctx.opponent, ctx.player, 1); ctx.engine.draw(ctx.player, 1); } },
  },
  {
    key: 'jin_permafrost', name: 'Permafrost', type: 'special', owner: 'jin',
    range: [1, 2], pow: 5, spd: 4, arm: 0, grd: 0,
    text: 'Hit: If you have more cards in hand than the opponent, +2 POW.\nAfter: Close 1 and draw 1.',
    boostText: '[+] +4 GRD.\nNow: Draw 2.',
    hooks: {
      hit(ctx) { if (ctx.attacker.hand.length > ctx.defender.hand.length) ctx.powBonus = (ctx.powBonus || 0) + 2; },
      after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { grd: 4 }, resolve(ctx) { ctx.engine.draw(ctx.player, 2); } },
  },
  {
    key: 'jin_violent_ice', name: 'Violent Ice', type: 'special', owner: 'jin',
    range: [1, 2], pow: 2, spd: 7, arm: 0, grd: 0,
    text: 'Hit: If you initiated this Strike, +2 POW.',
    boostText: '[+] Now: Strike.\nHit: +1 POW. You may Advance or Retreat 1. Advantage.',
    hooks: {
      hit(ctx) { if (ctx.strikeInitiator === ctx.attacker) ctx.powBonus = (ctx.powBonus || 0) + 2; },
    },
    boost: { force: 1, continuous: true, triggersStrike: true,
      onHit(ctx) { ctx.powBonus = (ctx.powBonus || 0) + 1; ctx.engine.grantAdvantage(ctx.player, 'Violent Ice boost'); } },
  },
  {
    key: 'jin_ice_fang', name: 'Ice Fang', type: 'ultra', owner: 'jin', gaugeCost: 2,
    range: [4, 7], pow: 4, spd: 4, arm: 1, grd: 4,
    text: 'Exceed: +1 POW, +1 ARM.\nHit: Close 1-3.',
    boostText: 'Both players draw or discard until they have 4 cards in hand.',
    hooks: {
      hit(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); },
    },
    // "Exceed: +1POW/+1ARM" is a stat clause conditioned on its owner being Exceeded —
    // expressed through the character-level attackStatMods hook below rather than a
    // per-card one, since that hook already receives the card.
    boost: { force: 1, continuous: false,
      resolve(ctx) {
        for (const p of [ctx.player, ctx.opponent]) {
          const opp = p === ctx.player ? ctx.opponent : ctx.player;
          while (p.hand.length < 4) { const before = p.hand.length; ctx.engine.draw(p, 1); if (p.hand.length === before) break; }
          while (p.hand.length > 4) ctx.engine.discardFromHand(p, p.hand[p.hand.length - 1].uid);
          void opp;
        }
        ctx.engine.logMsg('Both players adjust to 4 cards in hand (Ice Fang).');
      } },
  },
  {
    key: 'jin_moonsong', name: 'Moonsong', type: 'ultra', owner: 'jin', gaugeCost: 3,
    range: [2, 3], pow: 6, spd: 6, arm: 0, grd: 0,
    text: 'Hit: Advantage.',
    boostText: '[+] +2 SPD.\nNow: Strike.',
    hooks: { hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Moonsong'); } },
    boost: { force: 1, continuous: true, statMods: { spd: 2 }, triggersStrike: true },
  },
  {
    key: 'jin_arctic_dungeon', name: 'Arctic Dungeon', type: 'ultra', owner: 'jin', gaugeCost: 4,
    isAstral: true, copies: 1,
    range: [1, 8], pow: 8, spd: 0, arm: 0, grd: 0,
    text: 'X = cards in your hand.\nHit: The opponent must discard their hand.',
    boostText: 'Draw 2. Seal this and take another action.',
    // The printed GRD is "X = cards in your hand" — a live value, so it is computed
    // through the character hook rather than baked in as a number here.
    guardEqualsHandSize: true,
    hooks: { hit(ctx) { ctx.engine.discardAllHand(ctx.defender); } },
    boost: { force: 0, continuous: false, bonusAction: true, sealAfterUse: true, resolve(ctx) { ctx.engine.draw(ctx.player, 2); } },
  },
];

const NOEL = [
  {
    key: 'noel_assault_through', name: 'Assault Through', type: 'special', owner: 'noel',
    range: [1, 1], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Before: Advance 1.\nHit: Push 3, Advantage.',
    boostText: 'Close 1 and Strike.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 1, true); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 3); ctx.engine.grantAdvantage(ctx.attacker, 'Assault Through'); },
    },
    boost: { force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 1); } },
  },
  {
    key: 'noel_muzzle_filter', name: 'Muzzle Filter', type: 'special', owner: 'noel',
    range: [1, 1], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: Close 1.\nHit: You may spend {1}. If you do, Ignore Guard.',
    boostText: 'Draw 3 and Strike.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      hitOptionalForceSpend: { max: 1, min: 1, ignoreGuard: true },
    },
    boost: { force: 1, continuous: false, triggersStrike: true, resolve(ctx) { ctx.engine.draw(ctx.player, 3); } },
  },
  {
    key: 'noel_optic_barrel', name: 'Optic Barrel', type: 'special', owner: 'noel',
    range: [2, 3], pow: 5, spd: 3, arm: 0, grd: 4,
    text: 'Before: You may spend {1} for +1~2 RNG.\nAfter: You may Advance 2.',
    boostText: '[+] +1 POW.\nNow: Strike.',
    hooks: {
      beforeOptionalForceSpend: { max: 1, min: 1, rangeMaxPerForce: 2 },
      after(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
    },
    boost: { force: 0, continuous: true, statMods: { pow: 1 }, triggersStrike: true },
  },
  {
    key: 'noel_spring_raid', name: 'Spring Raid', type: 'special', owner: 'noel',
    range: [1, 1], pow: 3, spd: 7, arm: 0, grd: 0,
    text: 'Before: Close 1.\nHit: Push 2.',
    boostText: '[+] Now: Close 2.\nHit: Add this to your Gauge and Advantage.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 0, continuous: true, toGaugeIfHitThisStrike: true,
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 2); },
      onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Spring Raid boost'); } },
  },
  {
    key: 'noel_type_one', name: 'Type One', type: 'special', owner: 'noel',
    range: [1, 2], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: Advance 2. If you Advanced past the opponent, their attacks do not hit you.',
    boostText: '[+] +1 SPD.\nHit: Add this to your Gauge and Advantage.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        const after = ctx.attacker.pos < ctx.defender.pos;
        if (before !== after) { ctx.sideSwapped = true; ctx.attacker.strikeState.unhittable = true; }
      },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1 }, toGaugeIfHitThisStrike: true,
      onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Type One boost'); } },
  },
  {
    key: 'noel_bullet_storm', name: 'Bullet Storm', type: 'ultra', owner: 'noel', gaugeCost: 3,
    range: [3, 4], pow: 6, spd: 4, arm: 0, grd: 0,
    text: 'Ignore Armor.',
    boostText: "Look at the opponent's hand, then Strike.",
    hooks: { ignoreArmor: true },
    boost: { force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.recordHandReveal(ctx.opponent); } },
  },
  {
    key: 'noel_zero_gun_fenrir', name: 'Zero Gun: Fenrir', type: 'ultra', owner: 'noel', gaugeCost: 2,
    range: [1, 1], pow: 5, spd: 7, arm: 0, grd: 0,
    text: 'Hit: Push 2, draw 2.',
    boostText: '[+] Now: Strike.\nBefore: Advance 2.',
    hooks: { hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); ctx.engine.draw(ctx.attacker, 2); } },
    boost: { force: 1, continuous: true, triggersStrike: true, grantsBeforeAdvance: 2 },
  },
  {
    key: 'noel_valkyrie_veil', name: 'Valkyrie Veil', type: 'ultra', owner: 'noel', gaugeCost: 3,
    isAstral: true, copies: 1,
    range: [1, 2], pow: 3, spd: 2, arm: 5, grd: 0,
    text: 'Stun Immunity.\nBefore: If you were hit, +4 POW and you may draw 1-4.',
    boostText: 'Draw 2. Seal this and take another action.',
    hooks: {
      stunImmune: true,
      // "If you were hit" reads the same wasHit state Hakumen's cards use — see the
      // ctx.defenderHitMe note in engine.js. Draw auto-resolves to the max of 4.
      before(ctx) {
        if (ctx.attacker.strikeState.wasHit) { ctx.powBonus = (ctx.powBonus || 0) + 4; ctx.engine.draw(ctx.attacker, 4); }
      },
    },
    boost: { force: 0, continuous: false, bonusAction: true, sealAfterUse: true, resolve(ctx) { ctx.engine.draw(ctx.player, 2); } },
  },
];

const TAOKAKA = [
  {
    key: 'tao_cat_spirit_one', name: 'Cat Spirit One!', type: 'special', owner: 'taokaka', forceCost: 1,
    range: [1, 2], pow: 2, spd: 6, arm: 0, grd: 0,
    text: 'Hit: Spend up to {2} for +1 POW each.\nAfter: Retreat 2.',
    boostText: '[+] Now: Strike.\nHit: Draw 2.',
    hooks: {
      optionalForceSpendForPow: { max: 2 },
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 0, continuous: true, triggersStrike: true,
      onHit(ctx) { ctx.engine.draw(ctx.player, 2); } },
  },
  {
    key: 'tao_double_paw_strike', name: 'Double Paw Strike!', type: 'special', owner: 'taokaka',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before, Range 1: +2 POW.\nHit: Push 1.',
    boostText: 'Advance 3.',
    hooks: {
      before(ctx) { if (ctx.engine.range(ctx.attacker, ctx.defender) === 1) ctx.powBonus = (ctx.powBonus || 0) + 2; },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: false, resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 3, true); } },
  },
  {
    key: 'tao_kitty_litter_special', name: 'Kitty Litter Special!', type: 'special', owner: 'taokaka',
    range: [3, 5], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Hit: Close 2, Advantage.\nAfter: Draw 1.',
    boostText: 'Advance or Retreat 1, then Strike.',
    hooks: {
      hit(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); ctx.engine.grantAdvantage(ctx.attacker, 'Kitty Litter Special!'); },
      after(ctx) { ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: false, triggersStrike: true, choice: { kind: 'direction', amount: 1 },
      resolve(ctx) {
        if (ctx.moveDirection === 'retreat') ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
        else ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true);
      } },
  },
  {
    key: 'tao_slashy_slashy', name: 'Slashy Slashy!', type: 'special', owner: 'taokaka',
    range: [1, 2], pow: 3, spd: 3, arm: 0, grd: 4,
    text: 'Hit: Spend up to {2}. For each, draw 1 and +1 POW.\nAfter: Push 2.',
    boostText: 'Look at the top card of your deck. You may discard it or put it back. Then, Strike with a Wild Swing.',
    hooks: {
      optionalForceSpendForPow: { max: 2, powPerForce: 1, drawPerForce: 1 },
      after(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 0, continuous: false, choice: { kind: 'deck_peek_choice', mayDiscard: true }, forcedWildSwing: true, triggersStrike: true },
  },
  {
    key: 'tao_trick_edge', name: 'Trick Edge!', type: 'special', owner: 'taokaka',
    range: [1, 1], pow: 4, spd: 3, arm: 0, grd: 0,
    text: 'Ignore Guard.\nBefore: If you are at the edge of the arena, Close 3.',
    boostText: 'If the opponent is at Range 1, Retreat 2 and Strike.',
    hooks: {
      ignoreGuard: true,
      before(ctx) { if (ctx.engine.isAtEdge(ctx.attacker)) ctx.engine.closeSelf(ctx.attacker, ctx.defender, 3); },
    },
    boost: { force: 1, continuous: false,
      resolve(ctx) {
        if (ctx.engine.range(ctx.player, ctx.opponent) === 1) {
          ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
          ctx.grantTriggersStrike = true;
        }
      } },
  },
  {
    key: 'tao_hexa_edge', name: 'Hexa Edge!', type: 'ultra', owner: 'taokaka', gaugeCost: 3,
    range: [1, 1], pow: 6, spd: 7, arm: 0, grd: 0,
    text: 'Hit: Push 2, Advantage.',
    boostText: '[+] Now: Place a card from your hand on top of your deck, then Strike with a Wild Swing. Hit: Advantage.',
    hooks: { hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); ctx.engine.grantAdvantage(ctx.attacker, 'Hexa Edge!'); } },
    boost: { force: 1, continuous: true, choice: { kind: 'hand_to_deck_top', forcedWildSwing: true }, triggersStrike: true,
      onHit(ctx) { ctx.engine.grantAdvantage(ctx.player, 'Hexa Edge! boost'); } },
  },
  {
    key: 'tao_imma_beat_the_crap_outta_you', name: 'Imma Beat the Crap Outta You!', type: 'ultra', owner: 'taokaka', gaugeCost: 2,
    range: [1, 1], pow: 7, spd: 4, arm: 0, grd: 0,
    text: 'Before: Close 2.',
    boostText: '[+] Now: Strike.\nHit: Advance or Retreat 3.',
    hooks: { before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); } },
    boost: { force: 1, continuous: true, triggersStrike: true,
      onHit(ctx) { ctx.engine.retreatSelf(ctx.player, ctx.opponent, 3); } },
  },
  {
    key: 'tao_attack_meow_pow', name: 'Attack Meow Pow!', type: 'ultra', owner: 'taokaka', gaugeCost: 4,
    isAstral: true, copies: 1,
    range: [1, 1], pow: 9, spd: 5, arm: 0, grd: 0,
    text: 'Before: Advance 4.',
    boostText: 'Draw 2. Seal this and take another action.',
    hooks: { before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 4, true); } },
    boost: { force: 0, continuous: false, bonusAction: true, sealAfterUse: true, resolve(ctx) { ctx.engine.draw(ctx.player, 2); } },
  },
];

const TAGER = [
  {
    key: 'tager_atomic_collider', name: 'Atomic Collider', type: 'special', owner: 'tager',
    range: [1, 2], pow: 6, spd: 3, arm: 0, grd: 3,
    text: 'Before: Pull 2.\nHit: Pull 1 or 2.',
    boostText: '[+] +2 POW.\nNow: Strike.',
    hooks: {
      before(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 2); },
      // "Pull 1 or 2" auto-resolves to 2 — pulling is the entire point of Tager's kit,
      // so the smaller option is never the interesting one ("up to X" convention).
      hit(ctx) { ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 2 }, triggersStrike: true },
  },
  {
    key: 'tager_crimson_punisher', name: 'Crimson Punisher', type: 'special', owner: 'tager',
    range: [1, 1], pow: 5, spd: 1, arm: 2, grd: 5,
    text: 'Ignore Armor.\nAfter: Close 1.',
    boostText: '[+] +0~1 RNG.\nNow: Strike.',
    hooks: { after(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); } , ignoreArmor: true },
    boost: { force: 1, continuous: true, rangeMaxBonus: 1, triggersStrike: true },
  },
  {
    key: 'tager_gigantic_tager_driver', name: 'Gigantic Tager Driver', type: 'special', owner: 'tager', forceCost: 1,
    range: [1, 1], pow: 7, spd: 5, arm: 0, grd: 0,
    text: 'Hit: The opponent must discard 1 card at random.',
    boostText: '[+] +3 ARM.',
    hooks: { hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); } },
    boost: { force: 0, continuous: true, statMods: { arm: 3 } },
  },
  {
    key: 'tager_sledgehammer', name: 'Sledgehammer', type: 'special', owner: 'tager',
    range: [1, 2], pow: 4, spd: 4, arm: 1, grd: 3,
    text: 'Before: Close 1.\nHit: Close 1.',
    boostText: 'If your opponent is at Range 1, add this to your Gauge and draw 1.',
    hooks: {
      before(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
      hit(ctx) { ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: { force: 0, continuous: false,
      resolve(ctx) {
        if (ctx.engine.range(ctx.player, ctx.opponent) === 1) {
          ctx.gaugeInsteadOfDiscard = true;
          ctx.engine.draw(ctx.player, 1);
        }
      } },
  },
  {
    key: 'tager_spark_bolt', name: 'Spark Bolt', type: 'special', owner: 'tager', forceCost: 1,
    range: [3, 8], pow: 4, spd: 1, arm: 0, grd: 0,
    text: 'For each card in Gauge, +1 SPD.\nHit: Pull 2, Advantage.',
    boostText: '[+] -2 SPD, +4 ARM.\nYou cannot be Pushed or Pulled.',
    spdPerGaugeCard: true,
    hooks: {
      hit(ctx) {
        ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 2);
        ctx.engine.grantAdvantage(ctx.attacker, 'Spark Bolt');
      },
    },
    // "You cannot be Pushed or Pulled" reuses the existing movement-immunity flag that
    // Focus and Double Lariat already set, granted from a boost instead of a card.
    boost: { force: 0, continuous: true, statMods: { spd: -2, arm: 4 }, movementImmune: true },
  },
  {
    key: 'tager_genesic_emerald_tager_buster', name: 'Genesic Emerald Tager Buster', type: 'ultra', owner: 'tager', gaugeCost: 4,
    range: [1, 1], pow: 10, spd: 6, arm: 0, grd: 0,
    text: 'Before: Spend up to [2] to Pull 1 for each Gauge spent.',
    boostText: 'Close 2, Strike.',
    hooks: { beforeGaugeSpend: { max: 2, effect: 'pull', perGauge: 1 } },
    boost: { force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { ctx.engine.closeSelf(ctx.player, ctx.opponent, 2); } },
  },
  {
    key: 'tager_magna_tech_wheel', name: 'Magna Tech Wheel', type: 'ultra', owner: 'tager', gaugeCost: 3,
    range: [1, 1], pow: 8, spd: 1, arm: 2, grd: 6,
    text: 'Before: Spend up to [2] to Close 1 per Gauge spent.\nHit, Exceed: +4 POW.',
    boostText: '[+] +2 POW, +2 ARM, +2 GRD.',
    hooks: { beforeGaugeSpend: { max: 2, effect: 'close', perGauge: 1 } },
    boost: { force: 1, continuous: true, statMods: { pow: 2, arm: 2, grd: 2 } },
  },
  {
    key: 'tager_king_of_tager', name: 'King of Tager', type: 'ultra', owner: 'tager', gaugeCost: 4,
    isAstral: true, copies: 1,
    range: [1, 1], pow: 16, spd: 0, arm: 0, grd: 3,
    text: 'When you are hit, after Hit effects, +3 ARM for each card in your Gauge.\nBefore: Pull 1 or 2.',
    hooks: {
      reactiveArmPerGauge: 3,
      beforeInteractiveMove: { kind: 'self_pull', min: 1, max: 2 },
    },
    boost: { force: 0, continuous: false, bonusAction: true, sealAfterUse: true, resolve(ctx) { ctx.engine.draw(ctx.player, 2); } },
  },
];

const NU13 = [
  {
    key: 'nu_sickle_storm', name: 'Sickle Storm', type: 'special', owner: 'nu13',
    range: [2, 4], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Hit: If you are at Range 5+, Advantage. Otherwise, Push or Pull 2.',
    boostText: '[+] +1 SPD.\nHit: You may Push or Pull 1.',
    hooks: {
      hit(ctx) {
        if (ctx.engine.range(ctx.attacker, ctx.defender) >= 5) {
          ctx.engine.grantAdvantage(ctx.attacker, 'Sickle Storm');
        } else {
          // Push/Pull choice auto-resolves to Push (Nu-13 wants distance — her whole
          // kit is long-range), same "not a real decision for this character" call
          // the file header describes.
          ctx.engine.pushAway(ctx.defender, ctx.attacker, 2);
        }
      },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 1 } },
  },
  {
    key: 'nu_spike_chaser', name: 'Spike Chaser', type: 'special', owner: 'nu13',
    range: [1, 1], pow: 5, spd: 3, arm: 0, grd: 0,
    text: 'Before: Spend up to {3} for +0~1 RNG each.\nAfter: Retreat 2.',
    boostText: '[+] -2~0 RNG.\nNow: Draw 1.',
    hooks: {
      beforeOptionalForceSpend: { max: 3, rangeMaxPerForce: 1 },
      after(ctx) { ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 0, continuous: true, rangeMinBonus: -2, resolve(ctx) { ctx.engine.draw(ctx.player, 1); } },
  },
  {
    key: 'nu_supra_rage', name: 'Supra Rage', type: 'special', owner: 'nu13',
    range: [2, 3], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Before: You may Retreat 1.\nHit: Push 1.',
    boostText: 'Advance or Retreat 3.',
    hooks: {
      // A real yielded choice (retreating changes whether this card's own 2-3 range
      // still reaches), same reasoning as Axl's Rainwater — see engine.js's
      // optionalRetreat handling.
      optionalRetreat: 1,
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: false, choice: { kind: 'direction', amount: 3 },
      resolve(ctx) {
        if (ctx.moveDirection === 'advance') ctx.engine.advanceSelf(ctx.player, ctx.opponent, 3, true);
        else ctx.engine.retreatSelf(ctx.player, ctx.opponent, 3);
      } },
  },
  {
    key: 'nu_sword_dance', name: 'Sword Dance', type: 'special', owner: 'nu13',
    range: [2, 2], pow: 3, spd: 4, arm: 0, grd: 4,
    text: 'Before: Draw 2.\nHit: Spend up to {4} for +1 POW each.',
    boostText: '[+] Opponents cannot move.\nAt the start of your next turn, add this to your Gauge.',
    hooks: {
      before(ctx) { ctx.engine.draw(ctx.attacker, 2); },
      optionalForceSpendForPow: { max: 4, powPerForce: 1 },
    },
    boost: { force: 1, continuous: true, opponentCannotMove: true, expireToGaugeAtStartOfNextTurn: true },
  },
  {
    key: 'nu_sword_summoner', name: 'Sword Summoner', type: 'special', owner: 'nu13',
    range: [1, 1], pow: 2, spd: 6, arm: 0, grd: 0,
    text: 'Hit, Range 4: +3 POW.\nAfter: If the opponent is stunned, draw 1.',
    boostText: 'Retreat 2. If you are at Range 4-5, Strike.',
    hooks: {
      hit(ctx) { if (ctx.engine.range(ctx.attacker, ctx.defender) === 4) ctx.powBonus = (ctx.powBonus || 0) + 3; },
      afterStunCheck(ctx, opponentWasStunned) { if (opponentWasStunned) ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: false,
      resolve(ctx) {
        ctx.engine.retreatSelf(ctx.player, ctx.opponent, 2);
        const r = ctx.engine.range(ctx.player, ctx.opponent);
        if (r >= 4 && r <= 5) ctx.grantTriggersStrike = true;
      } },
  },
  {
    key: 'nu_calamity_sword', name: 'Calamity Sword', type: 'ultra', owner: 'nu13', gaugeCost: 3,
    range: [2, 3], pow: 6, spd: 7, arm: 0, grd: 0,
    text: '',
    boostText: 'Shuffle your hand into your deck. Draw 5.',
    boost: { force: 2, continuous: false,
      resolve(ctx) {
        const n = ctx.player.hand.length;
        // Shuffling back in is modeled as discard-then-draw would NOT be: the cards
        // genuinely return to the deck, so they can come back later this game.
        ctx.player.deck = ctx.player.deck.concat(ctx.player.hand.splice(0));
        ctx.player.knownHandKeys = [];
        ctx.engine.shuffleDeck(ctx.player);
        ctx.engine.logMsg(`${ctx.player.name} shuffles ${n} cards from hand into their deck (Calamity Sword).`);
        ctx.engine.draw(ctx.player, 5);
      } },
  },
  {
    key: 'nu_legacy_edge', name: 'Legacy Edge', type: 'ultra', owner: 'nu13', gaugeCost: 3,
    range: [4, 8], pow: 7, spd: 3, arm: 0, grd: 0,
    text: "Attacks at Range 5+ don't hit you.\nHit: Advantage, then Advance or Retreat up to 8.",
    boostText: 'If the opponent is at Range 1, Push 3 and draw 2.',
    hooks: {
      rangeImmuneRanges: [5, 6, 7, 8],
      hit(ctx) {
        ctx.engine.grantAdvantage(ctx.attacker, 'Legacy Edge');
        // Nu-13 wants range, so the "up to 8" auto-resolves to a full retreat.
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 8);
      },
    },
    boost: { force: 2, continuous: false,
      resolve(ctx) {
        if (ctx.engine.range(ctx.player, ctx.opponent) === 1) {
          ctx.engine.pushAway(ctx.opponent, ctx.player, 3);
          ctx.engine.draw(ctx.player, 2);
        }
      } },
  },
  {
    key: 'nu_sword_of_destruction', name: 'Sword of Destruction', type: 'ultra', owner: 'nu13', gaugeCost: 3,
    isAstral: true, copies: 1,
    range: [1, 1], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Hit, Range 1: +10 POW.',
    boostText: 'Draw 2. Seal this and take another action.',
    hooks: {
      hit(ctx) { if (ctx.engine.range(ctx.attacker, ctx.defender) === 1) ctx.powBonus = (ctx.powBonus || 0) + 10; },
    },
    boost: { force: 0, continuous: false, bonusAction: true, sealAfterUse: true, resolve(ctx) { ctx.engine.draw(ctx.player, 2); } },
  },
];

const BANG = [
  {
    key: 'bang_shuriken', name: 'Bang-Style Shuriken', type: 'special', owner: 'bang', forceCost: 1,
    range: [1, 4], pow: 1, spd: 6, arm: 0, grd: 0,
    text: "Before: Draw 1, then you may play a Boost from hand, ignoring cost (don't Strike or take additional actions).",
    boostText: 'Return a Continuous Boost from play to its owner\'s hand.\nDraw 1 or take another action.',
    hooks: {
      before(ctx) { ctx.engine.draw(ctx.attacker, 1); },
      beforeOptionalFreeBoost: true,
    },
    boost: { force: 0, continuous: false, choice: { kind: 'boost_target_bounce', drawOrAction: true } },
  },
  {
    key: 'bang_pulverizing_blast', name: 'Pulverizing Blast Jutsu', type: 'special', owner: 'bang',
    range: [1, 2], pow: 5, spd: 2, arm: 1, grd: 5,
    text: 'Before: Advance 3.\nAfter: If you were hit, Advance or Retreat up to 2.',
    boostText: 'Advance 3. If you Advanced past the opponent this way, Advance or Retreat 1, then draw 1.',
    hooks: {
      before(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true); },
      after(ctx) { if (ctx.attacker.strikeState.wasHit) ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 0, continuous: false,
      resolve(ctx) {
        const before = ctx.player.pos < ctx.opponent.pos;
        ctx.engine.advanceSelf(ctx.player, ctx.opponent, 3, true);
        if ((ctx.player.pos < ctx.opponent.pos) !== before) {
          ctx.engine.retreatSelf(ctx.player, ctx.opponent, 1);
          ctx.engine.draw(ctx.player, 1);
        }
      } },
  },
  {
    key: 'bang_palm_thrust', name: 'Unstoppable Palm Thrust', type: 'special', owner: 'bang',
    range: [1, 2], pow: 4, spd: 5, arm: 0, grd: 4,
    text: 'Hit: Push 2, Advantage.\nAfter: If the opponent is Stunned, you may Close 2.',
    boostText: '[+] Now: Draw 1.\nAfter: Advance or Retreat 1.',
    hooks: {
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); ctx.engine.grantAdvantage(ctx.attacker, 'Unstoppable Palm Thrust'); },
      afterStunCheck(ctx, opponentWasStunned) { if (opponentWasStunned) ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
    },
    boost: { force: 0, continuous: true, nowDraw: 1, afterSelfMove: { amount: 1 } },
  },
  {
    key: 'bang_void_tempest_kick', name: 'Void Tempest Kick', type: 'special', owner: 'bang',
    range: [1, 2], pow: 4, spd: 4, arm: 0, grd: 0,
    text: 'Ignore Guard.\nHit: The opponent must discard a card at random.\nAfter: Draw 1.',
    boostText: '[+] Hit: +1 POW, Advantage. Then, add this card to your Gauge.',
    hooks: {
      ignoreGuard: true,
      hit(ctx) { ctx.engine.randomDiscardFromHand(ctx.defender, 1); },
      after(ctx) { ctx.engine.draw(ctx.attacker, 1); },
    },
    boost: { force: 0, continuous: true, toGaugeIfHitThisStrike: true,
      onHit(ctx) { ctx.powBonus = (ctx.powBonus || 0) + 1; ctx.engine.grantAdvantage(ctx.player, 'Void Tempest Kick boost'); } },
  },
  {
    key: 'bang_fatal_eruption', name: 'Fatal Eruption', type: 'ultra', owner: 'bang', gaugeCost: 1,
    range: [1, 2], pow: 5, spd: 5, arm: 0, grd: 4,
    text: 'Hit: Push 8, Close 4, and draw 1.',
    boostText: '[+] Before: You may Advance or Retreat 2.',
    hooks: {
      hit(ctx) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 8);
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 4);
        ctx.engine.draw(ctx.attacker, 1);
      },
    },
    boost: { force: 1, continuous: true, grantsBeforeInteractiveMove: { kind: 'advance_or_retreat', amount: 2 } },
  },
  {
    key: 'bang_hyper_shadowstep', name: 'Hyper Shadowstep Strike', type: 'ultra', owner: 'bang', gaugeCost: 8,
    range: [1, 1], pow: 8, spd: 7, arm: 0, grd: 0,
    text: 'Gauge cost is 0 if you have 4 unique specials in Overdrive.\nBefore: Close 8, then Advance 1.',
    boostText: '[+] +1 POW, +1 SPD.\nNow: Strike.',
    // The Overdrive-discount clause is live: see CHARACTERS.bang.ultraCostAdjust.
    hooks: {
      before(ctx) {
        ctx.engine.closeSelf(ctx.attacker, ctx.defender, 8);
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 1, true);
      },
    },
    boost: { force: 1, continuous: true, statMods: { pow: 1, spd: 1 }, triggersStrike: true },
  },
  {
    key: 'bang_infinite_chaos', name: 'Infinite Chaos-Fist of the Void', type: 'ultra', owner: 'bang', gaugeCost: 2,
    range: [1, 1], pow: 3, spd: 9, arm: 0, grd: 0,
    text: 'Hit: You may add any card from your discard pile to Gauge.',
    boostText: '[+] +1 SPD.\nNow: Advance 2, then Strike.\nAfter, Exceed: Return this to your hand.',
    hooks: {
      hitZonePick: { from: 'discard', to: 'gauge', count: 1, optional: true },
    },
    boost: { force: 1, continuous: true, statMods: { spd: 1 }, triggersStrike: true, returnToHandIfExceeded: true,
      resolve(ctx) { ctx.engine.advanceSelf(ctx.player, ctx.opponent, 2, true); } },
  },
  {
    key: 'bang_the_ultimate_bang', name: 'The Ultimate Bang', type: 'ultra', owner: 'bang', gaugeCost: 4,
    isAstral: true, copies: 1,
    range: [3, 3], pow: 2, spd: 1, arm: 0, grd: 30,
    text: 'Before: Retreat up to 1.\nHit: +1 POW for each card in your discard.',
    boostText: 'Draw 2. Seal this and take another action.',
    hooks: {
      optionalRetreat: 1,
      hit(ctx) { ctx.powBonus = (ctx.powBonus || 0) + ctx.attacker.discard.length; },
    },
    boost: { force: 0, continuous: false, bonusAction: true, sealAfterUse: true, resolve(ctx) { ctx.engine.draw(ctx.player, 2); } },
  },
];

const PLATINUM = [
  {
    key: 'plat_dramatic_sammy', name: 'Dramatic Sammy', type: 'special', owner: 'platinum',
    range: [1, 1], pow: 4, spd: 2, arm: 0, grd: 0,
    text: 'Ignore Armor, Guard.\nBefore: Advance 1-2.\nHit: Advantage. You may sustain one of your Continuous Boosts.',
    boostText: '[+] Hit, Range 2: +2 POW.',
    hooks: {
      ignoreArmor: true, ignoreGuard: true,
      beforeInteractiveMove: { kind: 'advance', min: 1, max: 2 },
      hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Dramatic Sammy'); },
      hitOptionalSustainBoost: true,
    },
    boost: { force: 0, continuous: true,
      onHit(ctx) { if (ctx.engine.range(ctx.player, ctx.opponent) === 2) ctx.powBonus = (ctx.powBonus || 0) + 2; } },
  },
  {
    key: 'plat_dream_sally', name: 'Dream Sally', type: 'special', owner: 'platinum',
    range: [1, 5], pow: 3, spd: 1, arm: 0, grd: 5,
    text: 'Hit: If the opponent moved or was moved during this Strike, +2 POW.',
    boostText: '[+] After: Draw 1, then return your attack to the top of your deck.',
    hooks: {
      hit(ctx) {
        // "Moved or was moved" is measured against the position the defender held when
        // the Strike began — engine.js records that on the player as _posAtStrikeStart.
        if (ctx.defender._posAtStrikeStart != null && ctx.defender._posAtStrikeStart !== ctx.defender.pos) {
          ctx.powBonus = (ctx.powBonus || 0) + 2;
        }
      },
    },
    boost: { force: 0, continuous: true, onEndOfStrike(engine, player) { engine.draw(player, 1); }, onEndOfStrikeReturnAttackToDeckTop: true },
  },
  {
    key: 'plat_happy_magicka', name: 'Happy Magicka', type: 'special', owner: 'platinum',
    range: [1, 3], pow: 3, spd: 1, arm: 2, grd: 4,
    text: 'Hit: If you were hit, the opponent must discard a card at random.',
    boostText: '[+] +2 SPD.\nBefore: Retreat 2.',
    hooks: {
      hit(ctx) { if (ctx.attacker.strikeState.wasHit) ctx.engine.randomDiscardFromHand(ctx.defender, 1); },
    },
    boost: { force: 0, continuous: true, statMods: { spd: 2 }, grantsBeforeRetreat: 2 },
  },
  {
    key: 'plat_mami_circular', name: 'Mami Circular', type: 'special', owner: 'platinum',
    range: [1, 1], pow: 4, spd: 5, arm: 0, grd: 0,
    text: 'Before: Advance 3. If you Advanced past the opponent, Ignore Armor.',
    boostText: '[+] -1 SPD, +5 GRD.',
    hooks: {
      before(ctx) {
        const before = ctx.attacker.pos < ctx.defender.pos;
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true);
        if ((ctx.attacker.pos < ctx.defender.pos) !== before) {
          ctx.sideSwapped = true;
          ctx.attStats.ignoreArmor = true;
        }
      },
    },
    boost: { force: 0, continuous: true, statMods: { spd: -1, grd: 5 } },
  },
  {
    key: 'plat_mystique_momo', name: 'Mystique Momo', type: 'special', owner: 'platinum',
    range: [2, 5], pow: 2, spd: 5, arm: 0, grd: 0,
    text: 'Before: You may discard one of your Continuous Boosts from play for +2 POW.',
    boostText: '[+] Before: Pull 2.',
    hooks: {
      beforeOptionalDiscardOwnBoost: { powBonus: 2 },
    },
    boost: { force: 0, continuous: true, grantsBeforePull: 2 },
  },
  {
    key: 'plat_cure_dot_typhoon', name: 'Cure Dot Typhoon', type: 'ultra', owner: 'platinum', gaugeCost: 2,
    range: [1, 1], pow: 4, spd: 6, arm: 0, grd: 0,
    text: 'Before: Advance 1 or 2.\nAfter: You may place a card from your discard pile on top of your deck.',
    boostText: '[+] +1~2 RNG, +1 SPD.',
    hooks: {
      beforeInteractiveMove: { kind: 'advance', min: 1, max: 2 },
      afterZonePick: { from: 'discard', to: 'deck_top', count: 1, optional: true },
    },
    boost: { force: 0, continuous: true, rangeMinBonus: 1, rangeMaxBonus: 2, statMods: { spd: 1 } },
  },
  {
    key: 'plat_miracle_jeanne', name: 'Miracle Jeanne', type: 'ultra', owner: 'platinum', gaugeCost: 4,
    range: [2, 3], pow: 3, spd: 4, arm: 0, grd: 0,
    text: 'Before: You may play up to 2 Continuous Boosts from your discard pile.\nAfter: Sustain all your Boosts.',
    boostText: '[+] +2 ARM.\nHit: If the opponent has 3 or more Guard, +2 POW. Otherwise, -1 POW.',
    hooks: {
      // reviveBestContinuousBoostFromDiscard already exists (built for another card's
      // "play a Continuous Boost from your discard"); called twice for "up to 2".
      before(ctx) {
        ctx.engine.reviveBestContinuousBoostFromDiscard(ctx.attacker, ctx.defender, 'Miracle Jeanne', { runImmediate: true, attackCard: ctx.attackerCard });
        ctx.engine.reviveBestContinuousBoostFromDiscard(ctx.attacker, ctx.defender, 'Miracle Jeanne', { runImmediate: true, attackCard: ctx.attackerCard });
      },
      after(ctx) {
        for (const b of ctx.attacker.boostsInPlay) b._sustainOnce = true;
      },
    },
    boost: { force: 0, continuous: true, statMods: { arm: 2 },
      onHit(ctx) {
        const grd = ctx.opponent && ctx.defStats ? ctx.defStats.grd : 0;
        ctx.powBonus = (ctx.powBonus || 0) + (grd >= 3 ? 2 : -1);
      } },
  },
  {
    key: 'plat_shining_layered_force', name: 'Shining Layered Force', type: 'ultra', owner: 'platinum', gaugeCost: 4,
    isAstral: true, copies: 1,
    range: [2, 2], pow: 9, spd: 5, arm: 3, grd: 0,
    text: 'Before: Push or Pull 2.\nHit: Push 8.',
    boostText: 'Draw 2. Seal this and take another action.',
    hooks: {
      beforeInteractiveMove: { kind: 'push_or_pull', amount: 2 },
      hit(ctx) { ctx.engine.pushAway(ctx.defender, ctx.attacker, 8); },
    },
    boost: { force: 0, continuous: false, bonusAction: true, sealAfterUse: true, resolve(ctx) { ctx.engine.draw(ctx.player, 2); } },
  },
];

const HAKUMEN = [
  {
    key: 'haku_enma', name: 'Enma', type: 'special', owner: 'hakumen',
    range: [1, 1], pow: 4, spd: 6, arm: 0, grd: 3,
    text: 'Before: You must spend [1] if able. If you do, Close 1.',
    boostText: '[+] Attacks at Range 4~5 do not hit you.\nCleanup: If the opponent is at Range 4 or 5, you may spend {1} to sustain this.',
    hooks: {
      // "You MUST spend if able" is mandatory, so it needs no prompt — spend and apply.
      before(ctx) { if (ctx.engine.spendGaugeIfAble(ctx.attacker, 1)) ctx.engine.closeSelf(ctx.attacker, ctx.defender, 1); },
    },
    boost: { force: 0, continuous: true, rangeImmuneRanges: [4, 5], sustainAtRangeIfCost: { minRange: 4, maxRange: 5, cost: 1 } },
  },
  {
    key: 'haku_guren', name: 'Guren', type: 'special', owner: 'hakumen',
    range: [1, 4], pow: 3, spd: 5, arm: 0, grd: 0,
    text: 'Hit: You must spend [1] if able. If you do, Close 1-2 and Advantage.',
    boostText: '[+] Before: Spend up to [3] for +1 POW each.',
    hooks: {
      hit(ctx) {
        if (ctx.engine.spendGaugeIfAble(ctx.attacker, 1)) {
          ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2);
          ctx.engine.grantAdvantage(ctx.attacker, 'Guren');
        }
      },
    },
    boost: { force: 0, continuous: true, beforeOptionalGaugeSpend: { max: 3, powPerGauge: 1 } },
  },
  {
    key: 'haku_renka', name: 'Renka', type: 'special', owner: 'hakumen',
    range: [1, 2], pow: 4, spd: 4, arm: 1, grd: 3,
    text: 'Hit: You must spend [1] if able. If you do, Push 1-2.',
    boostText: '[+] +0~1 RNG.\nNow: Strike.',
    hooks: {
      hit(ctx) { if (ctx.engine.spendGaugeIfAble(ctx.attacker, 1)) ctx.engine.pushAway(ctx.defender, ctx.attacker, 2); },
    },
    boost: { force: 1, continuous: true, rangeMaxBonus: 1, triggersStrike: true },
  },
  {
    key: 'haku_yanagi', name: 'Yanagi', type: 'special', owner: 'hakumen',
    range: [1, 2], pow: 3, spd: 3, arm: 0, grd: 5,
    text: 'Before: You must spend [1] if able. If you do, Close 2.\nHit: If you were hit, +2 POW.',
    boostText: '[+] Hit: Advance up to 1. The opponent must discard a card at random.',
    hooks: {
      before(ctx) { if (ctx.engine.spendGaugeIfAble(ctx.attacker, 1)) ctx.engine.closeSelf(ctx.attacker, ctx.defender, 2); },
      hit(ctx) { if (ctx.attacker.strikeState.wasHit) ctx.powBonus = (ctx.powBonus || 0) + 2; },
    },
    boost: { force: 0, continuous: true,
      onHit(ctx) {
        ctx.engine.advanceSelf(ctx.player, ctx.opponent, 1, true);
        ctx.engine.randomDiscardFromHand(ctx.opponent, 1);
      } },
  },
  {
    key: 'haku_zantetsu', name: 'Zantetsu', type: 'special', owner: 'hakumen',
    range: [1, 2], pow: 4, spd: 2, arm: 0, grd: 6,
    text: 'Before: You must spend [1] if able. If you do, Ignore Armor.\nHit: You must spend [1] if able. If you do, +3 POW.',
    boostText: 'If you are at Range 3, Close 2 and Strike.',
    hooks: {
      before(ctx) { if (ctx.engine.spendGaugeIfAble(ctx.attacker, 1)) ctx.attStats.ignoreArmor = true; },
      hit(ctx) { if (ctx.engine.spendGaugeIfAble(ctx.attacker, 1)) ctx.powBonus = (ctx.powBonus || 0) + 3; },
    },
    boost: { force: 0, continuous: false, triggersStrike: true,
      resolve(ctx) { if (ctx.engine.range(ctx.player, ctx.opponent) === 3) ctx.engine.closeSelf(ctx.player, ctx.opponent, 2); } },
  },
  {
    key: 'haku_kokuujin_shippu', name: 'Kokuujin: Shippu', type: 'ultra', owner: 'hakumen', gaugeCost: 4,
    range: [1, 6], pow: 4, spd: 1, arm: 2, grd: 5,
    text: 'Hit, Range 1~2: +4 POW.',
    boostText: '[+] Stun Immunity.\nBefore: If you were hit, +3 POW and add this to your Gauge.',
    hooks: {
      hit(ctx) { if (ctx.engine.range(ctx.attacker, ctx.defender) <= 2) ctx.powBonus = (ctx.powBonus || 0) + 4; },
    },
    boost: { force: 1, continuous: true, stunImmune: true, beforeIfWasHitPow: 3, beforeIfWasHitToGauge: true },
  },
  {
    key: 'haku_kokuujin_yukikaze', name: 'Kokuujin: Yukikaze', type: 'ultra', owner: 'hakumen', gaugeCost: 4,
    range: [1, 1], pow: 0, spd: 2, arm: 0, grd: 0,
    text: 'Stun Immunity. Your life cannot be reduced below 1 during this Strike.\nBefore: If you were hit, +6 POW and Close 8.\nHit: Advance 2.',
    boostText: '[+] +0~1 RNG, +2 ARM, +2 GRD.',
    hooks: {
      stunImmune: true,
      lifeFloor: 1,
      before(ctx) {
        if (ctx.attacker.strikeState.wasHit) {
          ctx.powBonus = (ctx.powBonus || 0) + 6;
          ctx.engine.closeSelf(ctx.attacker, ctx.defender, 8);
        }
      },
      hit(ctx) { ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true); },
    },
    boost: { force: 0, continuous: true, rangeMaxBonus: 1, statMods: { arm: 2, grd: 2 } },
  },
  {
    key: 'haku_akumetsu', name: 'Akumetsu', type: 'ultra', owner: 'hakumen', gaugeCost: 8,
    isAstral: true, copies: 1, sealAfterUse: true,
    range: [1, 1], pow: 10, spd: 0, arm: 0, grd: 0,
    text: 'Opponents cannot move. Attacks at Range 1 cannot hit you.\nCleanup: Seal this.',
    boostText: 'Draw 2. Seal this and take another action.',
    hooks: { rangeImmuneRanges: [1], opponentCannotMoveDuringStrike: true },
    boost: { force: 0, continuous: false, bonusAction: true, sealAfterUse: true, resolve(ctx) { ctx.engine.draw(ctx.player, 2); } },
  },
];

const CHARACTERS = {
  // ---------- Season 5: BlazBlue ----------
  ragna: {
    key: 'ragna', name: 'Ragna the Bloodedge', exceedCost: 4, isStreetFighter: false,
    specials: RAGNA,
    persona: { style: 'footsies', preferredRanges: [1, 3], aggression: 0.70, defensiveHabit: 0.42, signatureKeys: ['ragna_inferno_divider', 'ragna_dead_spike', 'ragna_hells_fang', 'ragna_carnage_scissors'] },
    innateText: 'Innate — Hit: Gain 1 life.',
    exceedText: 'Exceeded — When you Exceed, draw 1, Close up to 1, and Strike.\nHit: +1 POW and gain 2 life.',
    blurb: 'Lifesteal bruiser. Every hit heals, and Exceeding turns that into a real swing.',    overdrive: {
      text: 'Take 1 non-lethal damage, then you may Push 1.',
      options() {
        return [
          { key: 'push', label: 'Push 1', prefer: 'push' },
          { key: 'decline', label: "Don't Push", prefer: 'decline' },
        ];
      },
      resolve(engine, player, opponent, choiceKey) {
        engine.takeDamageNonLethal(player, 1);
        if (choiceKey === 'push') engine.pushAway(opponent, player, 1);
      },
    },
    // Innate "Hit: Gain 1 life" applies to every attack, and the Exceed side adds
    // "gain 2 life" on top of it (the printed Exceed text replaces the Innate's
    // wording, so Exceeded Ragna gains 2, not 3).
    *attackHitHook(ctx) {
      ctx.engine.gainLife(ctx.attacker, ctx.attacker.exceeded ? 2 : 1);
    },
    // Exceed's "+1POW" rider on his hits — POW only matters on a hit, so a flat
    // while-Exceeded bonus is equivalent to the printed Hit-conditional one.
    attackStatMods(player) { return player.exceeded ? { pow: 1 } : {}; },
    onExceed(engine, player, opponent) {
      engine.draw(player, 1);
      engine.closeSelf(player, opponent, 1);
      return { mayStrike: true };
    },
  },

  jin: {
    key: 'jin', name: 'Jin Kisaragi', exceedCost: 4, isStreetFighter: false,
    specials: JIN,
    persona: { style: 'zoner', preferredRanges: [2, 5], aggression: 0.52, defensiveHabit: 0.58, signatureKeys: ['jin_ice_blade', 'jin_dual_ice_strike', 'jin_moonsong'] },
    innateText: 'Innate — When you set your attack, you may spend [1] to gain "After: Draw 2."',
    exceedText: 'Exceeded — When you Exceed, draw 2.\nHit: The opponent must discard a card. After: Draw 1.',
    blurb: 'Card-advantage zoner. Pays Gauge to refill, freezes the opponent in place.',    overdrive: { text: 'Draw 1.', resolve(engine, player) { engine.draw(player, 1); } },
    setTimeOption: {
      text: 'Spend 1 Gauge for "After: Draw 2"',
      cost: { gauge: 1 },
      available(_engine, player) { return !player.exceeded; },
      apply(engine, player) {
        player.strikeState.setOptionAfter = (eng, p) => eng.draw(p, 2);
      },
    },
    *attackHitHook(ctx) {
      if (ctx.attacker.exceeded) ctx.engine.randomDiscardFromHand(ctx.defender, 1);
    },
    attackAfterHook(ctx) {
      if (ctx.attacker.exceeded) ctx.engine.draw(ctx.attacker, 1);
    },
    // Ice Fang's "Exceed: +1POW, +1ARM" — a per-card clause, so it is gated on the
    // card here rather than buffing everything he sets.
    attackStatMods(player, card) {
      return (player.exceeded && card.key === 'jin_ice_fang') ? { pow: 1, arm: 1 } : {};
    },
    onExceed(engine, player) { engine.draw(player, 2); return {}; },
  },

  noel: {
    key: 'noel', name: 'Noel Vermillion', exceedCost: 4, isStreetFighter: false,
    specials: NOEL,
    persona: { style: 'mixup', preferredRanges: [2, 4], aggression: 0.68, defensiveHabit: 0.4, signatureKeys: ['noel_optic_barrel', 'noel_type_one', 'noel_bullet_storm'] },
    innateText: 'Innate — When you initiate a Strike, you may spend [1] for +1 SPD.',
    exceedText: 'Exceeded — When you initiate a Strike, your attack has +1 SPD and "Hit: Advantage."',
    blurb: 'Speed-race gunner. Buys initiative with Gauge, then keeps the turn.',    overdrive: {
      text: 'Close or Retreat 1.',
      options() {
        return [
          { key: 'close', label: 'Close 1', prefer: 'close' },
          { key: 'retreat', label: 'Retreat 1', prefer: 'retreat' },
        ];
      },
      resolve(engine, player, opponent, choiceKey) {
        if (choiceKey === 'retreat') engine.retreatSelf(player, opponent, 1);
        else engine.closeSelf(player, opponent, 1);
      },
    },
    setTimeOption: {
      text: 'Spend 1 Gauge for +1 SPD',
      cost: { gauge: 1 },
      initiatorOnly: true,
      available(_engine, player) { return !player.exceeded; },
      apply(engine, player) { player.strikeState.setOptionStatMods = { spd: 1 }; },
    },
    attackStatMods(player, card, info) {
      return (player.exceeded && info.initiator) ? { spd: 1 } : {};
    },
    *attackHitHook(ctx) {
      if (ctx.attacker.exceeded && ctx.strikeInitiator === ctx.attacker) {
        ctx.engine.grantAdvantage(ctx.attacker, "Noel's Exceed");
      }
    },
  },

  taokaka: {
    key: 'taokaka', name: 'Taokaka', exceedCost: 3, isStreetFighter: false,
    specials: TAOKAKA,
    persona: { style: 'rushdown', preferredRanges: [1, 2], aggression: 0.80, defensiveHabit: 0.32, signatureKeys: ['tao_cat_spirit_one', 'tao_double_paw_strike', 'tao_imma_beat_the_crap_outta_you'] },
    innateText: 'Innate — When you initiate a Strike with a Wild Swing, your attack has "Before: Advance 2, then you may spend {1} to Retreat 2."',
    exceedText: 'Exceeded — When you initiate a Strike, your attack has "Before: Advance 2, then you may Retreat 2."',
    blurb: 'Chaotic rushdown. Wild Swings lunge in; Exceeding makes every attack lunge.',    overdrive: {
      text: 'Advance or Retreat 2.',
      options() {
        return [
          { key: 'advance', label: 'Advance 2', prefer: 'close' },
          { key: 'retreat', label: 'Retreat 2', prefer: 'retreat' },
        ];
      },
      resolve(engine, player, opponent, choiceKey) {
        if (choiceKey === 'retreat') engine.retreatSelf(player, opponent, 2);
        else engine.advanceSelf(player, opponent, 2, true);
      },
    },
    attackBeforeHook(ctx, info) {
      if (!info.initiator) return;
      const applies = ctx.attacker.exceeded || info.fromWildSwing;
      if (applies) {
        ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 2, true);
        ctx.engine.logMsg(`${ctx.attacker.name} advances 2 (Taokaka's ${ctx.attacker.exceeded ? 'Exceed' : 'Innate'}).`);
      }
    },
    *attackBeforeChoiceHook(ctx, info) {
      if (!info.initiator) return;
      const applies = ctx.attacker.exceeded || info.fromWildSwing;
      if (!applies) return;
      if (ctx.attacker.exceeded) {
        const choice = yield {
          type: 'named_choice_effect', playerId: ctx.attacker.id,
          promptText: "Taokaka Exceed — Retreat 2?",
          options: [{ key: 'retreat', label: 'Retreat 2' }],
          allowDecline: true,
        };
        if (choice === 'retreat') ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2);
      } else {
        const canPay = ctx.engine.sumForceValue(ctx.attacker) >= 1;
        if (canPay) {
          const choice = yield {
            type: 'named_choice_effect', playerId: ctx.attacker.id,
            promptText: "Taokaka Innate — Spend {1} to Retreat 2?",
            options: [{ key: 'spend_retreat', label: 'Spend {1} to Retreat 2' }],
            allowDecline: true,
          };
          if (choice === 'spend_retreat') {
            ctx.engine.randomDiscardFromHand(ctx.attacker, 1);
            ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 2);
          }
        }
      }
    },
  },

  tager: {
    key: 'tager', name: 'Iron Tager', exceedCost: 5, isStreetFighter: false,
    specials: TAGER,
    persona: { style: 'grappler', preferredRanges: [1, 2], aggression: 0.65, defensiveHabit: 0.52, signatureKeys: ['tager_gigantic_tager_driver', 'tager_atomic_collider', 'tager_genesic_emerald_tager_buster'] },
    innateText: 'Innate — When you would Advance or Retreat 3 or more, instead move only 2.\nWhen you initiate a Strike, you may spend [1] to Pull 2.',
    exceedText: 'Exceeded — When you would Advance or Retreat 3 or more, you may instead move only 2.\nYour attacks have +1 POW and +4 GRD.',
    blurb: 'Immovable magnet. Slow on his own feet, but drags the opponent into Range 1 and keeps them there.',
    silhouettePose: 'grounded_guard',
    overdrive: {
      text: 'You may Pull 2.',
      options() {
        return [
          { key: 'pull', label: 'Pull 2', prefer: 'close' },
          { key: 'decline', label: "Don't Pull", prefer: 'decline' },
        ];
      },
      resolve(engine, player, opponent, choiceKey) {
        if (choiceKey === 'pull') engine.pullTowardWithoutPassing(opponent, player, 2);
      },
    },
    // Innate imposes the movement cap unconditionally; Official Errata makes it optional while Exceeded.
    selfMoveCap(player) { return player.exceeded ? null : { threshold: 3, instead: 2 }; },
    setTimeOption: {
      text: 'Spend 1 Gauge to Pull 2',
      cost: { gauge: 1 },
      initiatorOnly: true,
      available(_engine, player) { return !player.exceeded; },
      apply(engine, player, opponent) { engine.pullTowardWithoutPassing(opponent, player, 2); },
    },
    attackStatMods(player, card) {
      const mods = player.exceeded ? { pow: 1, grd: 4 } : {};
      // Magna Tech Wheel's own "Hit, Exceed: +4POW" rider — a per-card clause, gated
      // on the card here the same way Jin's Ice Fang is, rather than buffing
      // everything he sets. POW only matters on a hit, so a flat while-Exceeded
      // bonus is equivalent to the printed Hit-conditional one (same reasoning as
      // Ragna's Exceed POW rider).
      if (player.exceeded && card && card.key === 'tager_magna_tech_wheel') {
        mods.pow = (mods.pow || 0) + 4;
      }
      return mods;
    },
  },

  nu13: {
    key: 'nu13', name: 'ν-No. 13', exceedCost: 3, isStreetFighter: false,
    specials: NU13,
    persona: { style: 'zoner', preferredRanges: [3, 6], aggression: 0.52, defensiveHabit: 0.55, signatureKeys: ['nu_sword_summoner', 'nu_spike_chaser', 'nu_legacy_edge'] },
    innateText: 'Innate — When you set your attack, you may spend {1} for +3~4 RNG.',
    exceedText: 'Exceeded — When you Exceed, draw 1.\nYour attacks have +0~4 RNG and have "Hit: You may Advance 3."',
    blurb: 'Sword-summoning zoner. Buys reach with Force, then Exceeds into hitting from almost anywhere.',
    silhouettePose: 'leaning_chamber',
    overdrive: { text: 'Retreat 1.', resolve(engine, player, opponent) { engine.retreatSelf(player, opponent, 1); } },
    setTimeOption: {
      text: 'Spend 1 Force for +3~4 RNG',
      cost: { force: 1 },
      available(_engine, player) { return !player.exceeded; },
      // "When you set your attack" — offered defending as well as initiating, unlike
      // Noel's initiator-only option. "+3~4 RNG" shifts both min and max range.
      apply(engine, player) {
        player.strikeState.setOptionRangeMinBonus = 3;
        player.strikeState.setOptionRangeBonus = 4;
      },
    },
    attackRangeBonus(player) { return player.exceeded ? 4 : 0; },
    *attackHitHook(ctx) {
      // "Hit: You may Advance 3" — auto-taken while Exceeded. Closing is what every
      // card in her Exceeded kit wants after a hit lands, so this is the same
      // formality-level "may" the "up to X" convention already covers.
      if (ctx.attacker.exceeded) ctx.engine.advanceSelf(ctx.attacker, ctx.defender, 3, true);
    },
    onExceed(engine, player) { engine.draw(player, 1); return {}; },
  },

  bang: {
    key: 'bang', name: 'Bang Shishigami', exceedCost: 3, isStreetFighter: false,
    specials: BANG,
    persona: { style: 'mixup', preferredRanges: [1, 3], aggression: 0.74, defensiveHabit: 0.36, signatureKeys: ['bang_palm_thrust', 'bang_void_tempest_kick', 'bang_shuriken', 'bang_fatal_eruption'] },
    overdrivePreference: 'discard_match',
    innateText: 'Innate — Action: Look at the top 2 cards of your deck, draw 1, and discard the other.',
    exceedText: 'Exceeded — When you Exceed, Strike.\nYour EX attacks have +1 POW.',
    blurb: 'Deck-sifting ninja. Digs for the card he needs every turn, then swings with reinforced EX attacks.',
    silhouettePose: 'leaning_chamber',
    overdrive: {
      text: 'Return all copies in your discard of the card discarded by the Overdrive effect (including that one) to your hand.',
      // `card` is the card beginOverdriveTick just moved from Overdrive to the
      // discard, which is why resolve() is handed it — see engine.resolveOverdriveEffect.
      resolve(engine, player, opponent, choiceKey, card) {
        if (!card) return;
        const returning = player.discard.filter(c => c.key === card.key);
        if (returning.length === 0) return;
        player.discard = player.discard.filter(c => c.key !== card.key);
        player.hand.push(...returning);
        engine.logMsg(`${player.name} returns ${returning.length} copy/copies of ${card.name} from the discard to hand (Overdrive).`);
      },
    },
    // ---- `action.planning` (first occurrence — shape documented here, used by every
    // `action` below) ----
    // Declarative description of WHAT an Innate/Exceeded action is worth, so that
    // ai.js's `scoreCharacterAction` can be ONE generic scorer instead of a chain of
    // `characterKey === '...'` branches (which both violated §4b's "never branch on
    // characterKey outside cards.js" rule and silently returned -Infinity — i.e. "never
    // take this action" — for any character it hadn't been taught about). Every field is
    // optional; omit what doesn't apply, and omit `planning` entirely for a character
    // with no `action` at all.
    //   base                        baseline value of spending the turn on it (~0..0.6)
    //   closes                      net spaces the two fighters end up CLOSER (negative = further apart)
    //   alwaysStrikes/mayStrike     the action ends in a Strike, unconditionally / conditionally
    //   draws / gauges              net cards drawn / net cards banked in own Gauge
    //   wantsInRange                worth MORE when something in hand already reaches (a pure Strike-enabler)
    //   wantsOutOfRange             worth MORE when NOTHING reaches (a repositioning fix) — exclusive with the above
    //   wantsThinHand               worth more with a small hand (card-economy actions)
    //   needsContinuousBoostInHand  dead unless a Continuous Boost is available to play
    //   needsDeck                   dead with an empty deck
    //   exceededBonus               extra value while Exceeded
    // A Force cost is NOT encoded here — `actionForceCost` stays the single source of
    // truth for cost and ai.js checks affordability separately; `planning` only ever
    // describes the benefit.
    action: {
      normalOnly: true,
      needsDirection: false,
      needsDeckLook: 2,
      label: 'Look at the top 2 cards of your deck, draw 1, discard the other',
      // "Look at the top 2, draw 1, discard the other" — a free filtered draw with no
      // downside beyond the turn; net +1 card, and the filtering is worth the most when
      // the hand is thin. Dead if the deck can't produce cards.
      planning: { base: 0.35, draws: 1, needsDeck: true, wantsThinHand: true },
    },
    // "Your EX attacks have +1POW" — engine.buildExCard stamps `isEX` on the combined
    // card, which is the only marker that survives into liveStats.
    attackStatMods(player, card) {
      return (player.exceeded && card && card.isEX) ? { pow: 1 } : {};
    },
    ultraCostAdjust(player, card) {
      if (card && card.key === 'bang_hyper_shadowstep') {
        const uniqueSpecials = new Set(
          (player.overdrive || []).filter(c => c.type === 'special').map(c => c.key)
        );
        if (uniqueSpecials.size >= 4) return 0;
      }
      return null;
    },
    onExceed() { return { mayStrike: true }; },
  },

  hakumen: {
    key: 'hakumen', name: 'Hakumen', exceedCost: 8, isStreetFighter: false,
    specials: HAKUMEN,
    persona: { style: 'counter', preferredRanges: [1, 3], aggression: 0.45, defensiveHabit: 0.78, signatureKeys: ['haku_zantetsu', 'haku_yanagi', 'haku_kokuujin_yukikaze'] },
    overdrivePreference: 'value_mix',
    innateText: 'Innate — After drawing at the end of your turn, add the top card of your deck to your Gauge (face-up).',
    exceedText: 'Exceeded — When you Exceed, shuffle your discard into your deck.\nAll Gauge costs are reduced to 0 and treated as fully paid.',
    blurb: 'Gauge engine with an enormous Exceed cost — bank eight cards, then every Ultra in the deck is free.',
    silhouettePose: 'grounded_guard',
    overdrive: {
      text: 'Return a card from your Overdrive to your hand.',
      // The tick has already moved one card out of Overdrive to the discard by the
      // time this runs, so the options are what's LEFT — on the final tick there is
      // nothing to return and the effect simply does nothing (and the empty Overdrive
      // Reverts him, per engine.resolveOverdriveEffect).
      options(engine, player) {
        return player.overdrive.map(c => ({ key: c.uid, label: `Return ${c.name} to hand` }));
      },
      resolve(engine, player, opponent, choiceKey) {
        const idx = player.overdrive.findIndex(c => c.uid === choiceKey);
        if (idx === -1) return;
        const [card] = player.overdrive.splice(idx, 1);
        player.hand.push(card);
        engine.logMsg(`${player.name} returns ${card.name} from Overdrive to hand.`);
      },
    },
    // His whole engine: one extra Gauge card per turn, which is how an Exceed cost of
    // 8 is ever payable. Face-up is the normal state of Gauge in this codebase (the
    // opponent already sees exact Gauge contents via publicInfoOf), so there is
    // nothing extra to model for that half of the text.
    onEndOfTurnDraw(engine, player) {
      const top = engine.peekTopN(player, 1)[0];
      if (!top) return;
      player.gauge.push(top);
      engine.logMsg(`${player.name} adds ${top.name} from the top of their deck to Gauge (Hakumen's Innate).`);
    },
    gaugeCostsFree(player) { return !!player.exceeded; },
    onExceed(engine, player) { engine.shuffleDiscardIntoDeck(player); return {}; },
  },

  platinum: {
    key: 'platinum', name: 'Platinum the Trinity', exceedCost: 3, isStreetFighter: false,
    specials: PLATINUM,
    persona: { style: 'setup', preferredRanges: [1, 3], aggression: 0.56, defensiveHabit: 0.50, signatureKeys: ['plat_dramatic_sammy', 'plat_mystique_momo', 'plat_miracle_jeanne'] },
    overdrivePreference: 'continuous_boost',
    innateText: 'Innate — Cleanup: You may reveal the top card of your deck. If it has a Continuous Boost, play that boost, then sustain it; otherwise, discard it.',
    exceedText: 'Exceeded — Cleanup: You may reveal the top card of your deck. If it has a Continuous Boost, play that boost; otherwise, discard it. In either case, you may sustain one of your Continuous Boosts.',
    blurb: 'Boost engine. Every exchange flips a free Continuous Boost off the top of her deck, and Exceeding lets her keep the one she already likes.',    overdrive: {
      text: 'If the discarded card has a Continuous Boost, play that boost.',
      // `card` is the card beginOverdriveTick just moved from Overdrive to the discard
      // — the same signature Bang's Overdrive uses; see engine.resolveOverdriveEffect.
      resolve(engine, player, opponent, choiceKey, card) {
        if (!card || !card.boost || !card.boost.continuous) return;
        const idx = player.discard.findIndex(c => c.uid === card.uid);
        if (idx === -1) return;
        player.discard.splice(idx, 1);
        engine.putContinuousBoostIntoPlay(player, card,
          `${player.name} plays ${card.name}'s Continuous Boost (Overdrive).`, { runImmediate: true, opponent });
      },
    },
    // Both halves of her identity are the SAME Cleanup effect with one difference: the
    // Innate sustains the boost it just played, while the Exceed lets her sustain any
    // one of her Continuous Boosts instead (which may be that same boost — so Exceeding
    // is never strictly worse — or the better one she already has on the table).
    // Reuses the generic `named_choice_effect` yield for both prompts rather than
    // adding UI modes; ai.js's fallback for that type takes options[0], so the options
    // are ordered best-first for the AI's benefit.
    *onStrikeCleanup(engine, player, opponent) {
      const canReveal = player.deck.length > 0;
      if (canReveal) {
        const wants = yield {
          type: 'named_choice_effect', playerId: player.id,
          promptText: "Platinum's Cleanup — reveal the top card of your deck?",
          options: [{ key: 'reveal', label: 'Reveal the top card' }],
          allowDecline: true,
        };
        if (wants === 'reveal') {
          const top = engine.peekTopN(player, 1)[0];
          if (top) {
            engine.logMsg(`${player.name} reveals ${top.name} from the top of their deck (Platinum's Cleanup).`, null, player.id);
            if (top.boost && top.boost.continuous) {
              const entry = engine.putContinuousBoostIntoPlay(player, top,
                `${player.name} plays ${top.name}'s Continuous Boost.`, { runImmediate: true, opponent });
              // Innate only: "play that boost, THEN SUSTAIN IT." The boost is already
              // safe from the sweep that just happened (this hook runs after it), so
              // the sustain is what buys it the exchange after that one.
              if (!player.exceeded) entry._sustainOnce = true;
            } else {
              player.discard.push(top);
              engine.logMsg(`${player.name} discards ${top.name} (no Continuous Boost).`, 'discard', player.id);
            }
          }
        }
      }
      if (!player.exceeded) return;
      // Exceeded: "In either case, you may sustain one of your Continuous Boosts" —
      // offered whether or not the reveal happened, and whatever it turned up.
      const sustainable = player.boostsInPlay.filter(b => !b.sustainedForever && !b._sustainOnce);
      if (sustainable.length === 0) return;
      const magnitude = (b) => {
        const sm = (b.card.boost && b.card.boost.statMods) || {};
        return Math.abs(sm.pow || 0) + Math.abs(sm.spd || 0) + Math.abs(sm.arm || 0) + Math.abs(sm.grd || 0);
      };
      const ordered = [...sustainable].sort((a, b) => magnitude(b) - magnitude(a));
      const choice = yield {
        type: 'named_choice_effect', playerId: player.id,
        promptText: "Platinum's Exceed — sustain one of your Continuous Boosts?",
        options: ordered.map(b => ({ key: b.card.uid, label: `Sustain ${b.card.name}` })),
        allowDecline: true,
      };
      const picked = sustainable.find(b => b.card.uid === choice);
      if (picked) {
        picked._sustainOnce = true;
        engine.logMsg(`${player.name} will sustain their ${picked.card.name} boost (Platinum's Exceed).`, 'sustain', player.id);
      }
    },
  },

  testament: {
    key: 'testament', name: 'Testament', exceedCost: 2, isStreetFighter: false,
    normals: GG_NORMALS, specials: TESTAMENT,
    persona: { style: 'zoner', preferredRanges: [3, 6], aggression: 0.50, defensiveHabit: 0.56, signatureKeys: ['grave_reaper', 'arbiter_sign_falling', 'nostrovia'] },
    innateText: 'Innate \u2014 Your Normals have "Hit: You may Push or Pull 1."',
    exceedText: 'Exceeded \u2014 Your Normals have "Hit: Draw 1. You may Push or Pull 1."',
    blurb: 'Zoning specialist. Normals threaten a free reposition on every hit.',
    // Reuses the same `grasp_move` yield Grasp itself uses (min:0 allows declining,
    // matching "you MAY Push or Pull 1"; forceDirection:null leaves the direction
    // choice to the player) \u2014 see engine.js's generic normalsHitHook dispatch.
    *normalsHitHook(ctx) {
      const engine = ctx.engine, attacker = ctx.attacker, defender = ctx.defender;
      if (attacker.exceeded) engine.draw(attacker, 1);
      const answer = yield { type: 'grasp_move', playerId: attacker.id, min: 0, max: 1, forceDirection: null };
      const amount = Math.max(0, Math.min(1, (answer && answer.amount != null) ? answer.amount : 0));
      if (amount > 0) {
        const direction = (answer && answer.direction) || 'retreat';
        const beforePos = defender.pos;
        if (direction === 'advance') engine.pushToward(defender, attacker, amount);
        else engine.pushAway(defender, attacker, amount);
        const actualMoved = Math.abs(defender.pos - beforePos);
        if (actualMoved > 0) {
          engine.logMsg(`${attacker.name}'s Normal moves ${defender.name} ${engine.spaceWord(actualMoved)} (${direction === 'advance' ? 'toward' : 'away from'} ${attacker.name}).`);
        }
      }
    },
  },
  potemkin: {
    key: 'potemkin', name: 'Potemkin', exceedCost: 4, isStreetFighter: false,
    attackStatModsDynamicRange: true,
    normals: GG_NORMALS, specials: POTEMKIN,
    persona: { style: 'grappler', preferredRanges: [1, 2], aggression: 0.62, defensiveHabit: 0.55, signatureKeys: ['potemkin_buster', 'hammer_fall', 'heavenly_potemkin_buster'] },
    innateText: 'Innate \u2014 When you initiate a Strike at Range 1, +1POW and +1ARM.',
    exceedText: 'Exceeded \u2014 When you Exceed, Close 2. When you initiate a Strike at Range 1, +2POW and +2ARM.',
    blurb: 'Grappler with heavy Range-1 payoff.',
    onExceed(engine, player, opponent) { engine.closeSelf(player, opponent, 2); },
    rangeConditionalStatBonus(player) {
      const n = player.exceeded ? 2 : 1;
      return { pow: n, arm: n };
    },
  },
  leo: {
    key: 'leo', name: 'Leo Whitefang', exceedCost: 0, canExceedAction: false, isStreetFighter: false,
    normals: GG_NORMALS, specials: LEO,
    persona: { style: 'rushdown', preferredRanges: [1, 3], aggression: 0.78, defensiveHabit: 0.36, signatureKeys: ['zweites_kaltes_gestöber', 'blitzschlag', 'eisensturm'] },
    revertOnNonStrikeTurn: true,
    wildSwingDeckPurge: true,
    multiCancelBurst: true,
    stunGatedPayoff: 1.35,
    innateText: 'Innate — After: If the opponent is stunned, you may Exceed (at no cost).',
    exceedText: 'Exceeded — Your Wild Swings have +1POW and +1SPD. When you end a turn without Striking, Revert.',
    blurb: 'Stance-rushdown bruiser built around free Exceed tempo and empowered Wild Swings.',
    cardCleanupFor(player, card) {
      if (player.exceeded && (card.key === 'eisensturm' || card.key === 'gravierte_würde')) {
        return { draw: 1, revert: true };
      }
      return null;
    },
    wildSwingStatMods(player) {
      // Exceed: Wild Swings get +1POW and +1SPD
      return { pow: 1, spd: 1 };
    },
    // Leo's Innate: "After: If the opponent is stunned, you may Exceed (at no cost)."
    // A genuine yes/no yield (`may_exceed_choice`), not an auto-yes — uses
    // `!player.exceeded` + `engine.forceExceed(player)` so it truly costs 0 Gauge.
    *onAfterStrike(engine, player, opponent, strikeContext) {
      if (strikeContext && strikeContext.opponentStunned && !player.exceeded) {
        const wantsExceed = yield { type: 'may_exceed_choice', playerId: player.id, promptText: 'The opponent is Stunned — use your Innate to Exceed at no cost?' };
        if (wantsExceed) {
          engine.forceExceed(player);
          engine.logMsg(`${player.name} uses their Innate to Exceed at no cost (opponent was Stunned).`);
        }
      }
    },
  },
  millia: {
    key: 'millia', name: 'Millia Rage', exceedCost: 3, isStreetFighter: false,
    normals: GG_NORMALS, specials: MILLIA,
    persona: { style: 'mixup', preferredRanges: [1, 2], aggression: 0.76, defensiveHabit: 0.35, signatureKeys: ['tandem_top', 'bad_moon', 'winger'] },
    stunGatedPayoff: 1.5,
    innateText: 'Innate \u2014 After: If the opponent is stunned, you may draw 1, Advance 2, or Retreat 2.',
    exceedText: 'Exceeded \u2014 After: If the opponent is stunned, you may draw 1, Advance 2, Retreat 2, or gain Advantage.',
    blurb: 'Mobile rushdown. Stunning the opponent opens a real choice of payoff.',
    // Generic "pick one of N named effects" yield (`named_choice`) \u2014 see engine.js's
    // onAfterStrike dispatch and HANDOFF.md \u00a77's former blocked primitive of the same name.
    *onAfterStrike(engine, player, opponent, strikeContext) {
      if (!strikeContext || !strikeContext.opponentStunned) return;
      const options = [
        { key: 'draw', label: 'Draw 1' },
        { key: 'advance', label: 'Advance 2' },
        { key: 'retreat', label: 'Retreat 2' },
      ];
      if (player.exceeded) options.push({ key: 'advantage', label: 'Gain Advantage' });
      const choice = yield {
        type: 'named_choice_effect', playerId: player.id,
        promptText: "The opponent is Stunned \u2014 Millia's Innate/Exceed:",
        options, allowDecline: true,
      };
      if (choice === 'draw') { engine.draw(player, 1); }
      else if (choice === 'advance') { engine.advanceSelf(player, opponent, 2, true); engine.logMsg(`${player.name} advances ${engine.spaceWord(2)} (Millia's Innate/Exceed).`); }
      else if (choice === 'retreat') { engine.retreatSelf(player, opponent, 2); engine.logMsg(`${player.name} retreats ${engine.spaceWord(2)} (Millia's Innate/Exceed).`); }
      else if (choice === 'advantage') { engine.grantAdvantage(player, "Millia's Exceed"); }
    },
  },

  ryu: {
    key: 'ryu', name: 'Ryu', exceedCost: 2, isStreetFighter: true,
    innateText: 'Innate — Action: Move 1.',
    exceedText: 'Exceeded — Action: Move 1 and draw 1.',
    blurb: 'Zoning-and-punish shoto. Hadoken threatens from range, Shoryuken punishes when you strike into him, Metsu Shoryuken closes games.',
    silhouettePose: 'grounded_guard',
    specials: RYU,
    persona: { style: 'footsies', preferredRanges: [1, 4], aggression: 0.58, defensiveHabit: 0.55, signatureKeys: ['hadoken_ryu', 'shoryuken_ryu', 'metsu_hadoken'] },
    action: {
      needsDirection: true,
      // "Move 1" in either direction (Exceeded: also draw 1). Free repositioning, no
      // Strike attached — its whole point is fixing a bad distance, hence
      // wantsOutOfRange and no fixed `closes` (the direction is chosen at use time).
      planning: { base: 0.3, wantsOutOfRange: true, exceededBonus: 0.15, moveAmount: 1, exceededDraws: 1 },
      resolve(engine, player, opponent, direction) {
        if (direction === 'advance') engine.advanceSelf(player, opponent, 1, true);
        else engine.retreatSelf(player, opponent, 1);
        if (player.exceeded) engine.draw(player, 1);
        return { mayStrike: false };
      },
    },
  },
  ken: {
    key: 'ken', name: 'Ken', exceedCost: 3, isStreetFighter: true,
    innateText: 'Innate — Action: Close 1, draw 1.',
    exceedText: 'Exceeded — When you Exceed, draw 1 and Close up to 2. Action: Close 1 and draw. Then, you may Strike.',
    blurb: 'Relentless rushdown. Innate Close+draw keeps him in your face, Tatsumaki and Shinryuken reward closing distance fast.',
    silhouettePose: 'leaning_chamber',
    specials: KEN,
    persona: { style: 'rushdown', preferredRanges: [1, 2], aggression: 0.82, defensiveHabit: 0.35, signatureKeys: ['shoryuken_ken', 'tatsumaki_ken', 'shinryuken'] },
    action: {
      needsDirection: false,
      // "Close 1, draw 1" (Exceeded: then you may Strike). Both halves are close to
      // strictly good; the Close is what fixes an out-of-range hand.
      planning: { base: 0.3, closes: 1, draws: 1, wantsOutOfRange: true, mayStrike: true, exceededBonus: 0.3 },
      resolve(engine, player, opponent) {
        engine.closeSelf(player, opponent, 1);
        engine.draw(player, 1);
        return { mayStrike: player.exceeded };
      },
    },
    // One-time trigger the moment Exceeding happens (distinct from the ongoing
    // Exceeded action above) — see engine.doExceed().
    onExceed(engine, player, opponent) {
      engine.draw(player, 1);
      engine.closeSelf(player, opponent, 2);
    },
  },
  cammy: {
    key: 'cammy', name: 'Cammy', exceedCost: 3, isStreetFighter: true,
    // No `action` field at all — Cammy's Innate is a pure passive Strike modifier,
    // not a per-turn button. This is the exact case the multi-fighter refactor's
    // comment on `action` above already anticipated ("A character can omit
    // `action` entirely... a real supported shape for a passive-only Innate").
    innateText: "Innate \u2014 If you move past the opponent during a Strike, your attack's range includes them.",
    exceedText: 'Exceeded \u2014 If you move past the opponent during a Strike, your attack\'s range includes them, and gains "Hit: +1 POW and Advantage."',
    blurb: "Mobile in-and-out striker built around blowing past the opponent \u2014 several of her cards Advance far enough to swap sides, and her passive turns that swap into a guaranteed-range attack (with a bonus hit once Exceeded).",
    // No bespoke silhouette pose was created for her this session (see HANDOFF) \u2014
    // falls back to Ryu's grounded_guard pose, a purely cosmetic simplification.
    silhouettePose: 'grounded_guard',
    specials: CAMMY,
    persona: { style: 'mixup', preferredRanges: [1, 2], aggression: 0.78, defensiveHabit: 0.32, signatureKeys: ['spiral_arrow', 'cannon_spike', 'gyro_drive_smasher'] },
    // Data-driven extension points consumed generically by engine.js's
    // resolveStrikeSteps/activateStep (search `sideSwapRangeInclude` and
    // `exceededSideSwapHit` there) \u2014 not a characterKey branch anywhere outside
    // this file, per Pitfall #7's rule.
    sideSwapRangeInclude: true,
    exceededSideSwapHit(ctx) {
      ctx.powBonus = (ctx.powBonus || 0) + 1;
      ctx.engine.grantAdvantage(ctx.attacker, "Cammy's Exceeded");
    },
  },
  zangief: {
    key: 'zangief', name: 'Zangief', exceedCost: 3, isStreetFighter: true,
    // Also no `action` field — like Cammy, his Innate/Exceed text is entirely
    // conditional/passive, no "Action:" verb anywhere in it.
    innateText: 'Innate \u2014 If the opponent is at range 1 when you set your attack, it gains Critical: +1 POW, +1 SPD.',
    exceedText: 'Exceeded \u2014 When you Exceed, pull up to 2. If the opponent is at range 1 when you set your attack, it gains Critical: +3 POW, +1 SPD.',
    blurb: "A grappler built around forcing and punishing Range 1 \u2014 several of his cards demand it, and his passive hands out free Critical stat bonuses for being there (still gated behind actually paying the 1 Gauge, same as any other Critical).",
    // No bespoke silhouette pose this session either \u2014 see HANDOFF.
    silhouettePose: 'grounded_guard',
    specials: ZANGIEF,
    persona: { style: 'grappler', preferredRanges: [1, 1], aggression: 0.72, defensiveHabit: 0.48, signatureKeys: ['spinning_piledriver', 'banishing_flat', 'ultimate_atomic_buster'] },
    // Data-driven extension point (see engine.js's liveStats) \u2014 a future
    // character could grant an analogous conditional Critical bonus the same way.
    extraCriticalStatsIfOpponentAtRange1(player) {
      return player.exceeded ? { pow: 3, spd: 1 } : { pow: 1, spd: 1 };
    },
    // "When you Exceed, pull up to 2" \u2014 auto-resolved to the max (2), toward
    // Zangief, per the established "up to X" simplification.
    onExceed(engine, player, opponent) {
      engine.pushToward(opponent, player, 2);
    },
  },
  axl: {
    key: 'axl', name: 'Axl Low', exceedCost: 3, isStreetFighter: false,
    // No `action` field — like Cammy/Zangief, his Innate/Exceed text has no
    // "Action:" verb, it's a pure passive stat modifier on his Normals.
    innateText: 'Innate \u2014 Your Normals have +0~2 RNG and -1 SPD.',
    exceedText: 'Exceeded \u2014 When you Exceed, draw 2 and Retreat up to 2. Your Normals have +0~2 RNG.',
    blurb: "A Guilty Gear zoner whose whole shared Normals pool runs on a different card set from the Street Fighter cast \u2014 his passive stretches their Range at the cost of Speed until he Exceeds, when the Speed cost goes away and the reach stays.",
    silhouettePose: 'grounded_guard',
    specials: AXL,
    persona: { style: 'zoner', preferredRanges: [3, 6], aggression: 0.48, defensiveHabit: 0.6, signatureKeys: ['sickle_flash', 'rainwater', 'sickle_storm'] },
    // Points buildDeck() at the separate GG_NORMALS pool instead of the default
    // NORMALS (S1-5) \u2014 see engine.js's buildDeck and the GG_NORMALS header
    // comment above. A character with no `normals` field just gets the default
    // NORMALS, same as Ryu/Ken/Cammy/Zangief today \u2014 this is additive, not a
    // breaking change to how those four build their decks.
    normals: GG_NORMALS,
    // Data-driven extension points for "this character's Innate/Exceed modifies
    // the stats of whatever Normal card they set" \u2014 checked generically in
    // engine.js's liveStats (statMods) and activateStep (range), off
    // CHARACTERS[key].normalsStatMods/normalsRangeBonus, the same
    // function-per-player-so-it-can-check-player.exceeded shape as Zangief's
    // extraCriticalStatsIfOpponentAtRange1 above. The "+0~2RNG" following this
    // codebase's "up to X" convention (auto-resolves to +2, not a real choice \u2014
    // more Range is never worse) is why normalsRangeBonus doesn't take a
    // decision/yield, unlike Axl Bomber's/Rainwater's OWN card-level "may"
    // choices (real trade-offs, implemented as genuine yields \u2014 see AXL above).
    normalsStatMods(player) {
      return player.exceeded ? {} : { spd: -1 };
    },
    normalsRangeBonus(player) {
      return 2;
    },
    onExceed(engine, player, opponent) {
      engine.draw(player, 2);
      engine.retreatSelf(player, opponent, 2);
    },
  },

  // === NEW SF CHARACTERS ===
  sol: {
    key: 'sol', name: 'Sol Badguy', exceedCost: 3, isStreetFighter: false,
    innateText: 'Innate — When you Strike, if you Canceled this turn, +1 POW.',
    exceedText: 'Exceeded — When you Exceed, Strike.\nWhen you Strike, if you Canceled this turn, +2 POW.',
    blurb: 'GGST rushdown with Cancel chains. Gun Flame and other Cancelable Boosts loop into each other.',    normals: GG_NORMALS, // Uses GG-set Normals, not base NORMALS
    specials: SOL_BADGUY,
    persona: { style: 'rushdown', preferredRanges: [1, 2], aggression: 0.84, defensiveHabit: 0.34, signatureKeys: ['volcanic_viper', 'bandit_bringer', 'tyrant_rave'] },
    // Innate: "if you Canceled this turn" is passive tracking via player.canceledThisTurn flag
    powBonusIfCanceledThisTurn(player) { return player.exceeded ? 2 : 1; },
    onExceed() { return { mayStrike: true }; },
    preferredExceedReserveGauge: 1,
  },

  cviper: {
    key: 'cviper', name: 'C. Viper', exceedCost: 3, isStreetFighter: true,
    innateText: 'Innate — After you resolve a Continuous Boost, you may Strike.',
    exceedText: 'Exceeded — When you Exceed, draw 5.\nAfter you resolve a Continuous Boost, you may Strike. If you do, your attack is Critical.',
    blurb: 'Continuous Boost engine. Play Boosts to unlock follow-up Strikes.',    specials: CVIPER,
    persona: { style: 'setup', preferredRanges: [1, 3], aggression: 0.62, defensiveHabit: 0.45, signatureKeys: ['burning_kick', 'thunder_knuckle', 'burst_time'] },
    mayStrikeAfterContinuousBoost: true, // Triggers maybeAskMayStrike in ui.js doBoost continuation
    onExceed(engine, player, opponent) { engine.draw(player, 5); },
  },

  vega: {
    key: 'vega', name: 'Vega', exceedCost: 3, isStreetFighter: true,
    innateText: 'Innate — If you are at the edge of the arena when you set your attack, your Specials and Ultras have +2 POW.',
    exceedText: 'Exceeded — If you are at the edge of the arena when you set your attack, your Specials and Ultras have +3 POW and +1 SPD.',
    blurb: 'Edge control. Specials gain bonuses at arena edges.',    specials: VEGA,
    persona: { style: 'mixup', preferredRanges: [1, 3], aggression: 0.72, defensiveHabit: 0.42, signatureKeys: ['flying_barcelona_attack', 'rolling_crystal_flash', 'splendid_claw'] },
    specialsUltrasStatModsIfAtEdge(player) {
      return player.exceeded ? { pow: 3, spd: 1 } : { pow: 2 };
    },
  },

  akuma: {
    // exceedCost corrected 3 -> 2 (2026-08-17): the workbook's "Akuma" sheet row 3
    // reads "Exceed [2]". Caught by a card-data audit against EXdata.xlsx.
    key: 'akuma', name: 'Akuma', exceedCost: 2, isStreetFighter: true,
    innateText: 'Innate — Your attacks have "Critical: Both players have +2 POW."',
    exceedText: 'Exceeded — Your attacks have "Critical: Both players have +3 POW."',
    blurb: 'Mutual damage scaling. Critical bonuses apply to both players.',    specials: AKUMA,
    persona: { style: 'rushdown', preferredRanges: [1, 3], aggression: 0.85, defensiveHabit: 0.3, signatureKeys: ['gohadoken', 'goshoryuken', 'wrath_of_the_raging_demon'] },
    // Data-driven extension point (see engine.js's liveStats) — same
    // function-per-player shape as Zangief's extraCriticalStatsIfOpponentAtRange1
    // and Vega's specialsUltrasStatModsIfAtEdge, but MUTUAL: unlike those two
    // (which only ever buff their own owner), this one is read once for
    // whichever side is Akuma and, if HIS card actually paid Critical, applied
    // to BOTH players' live POW — "Your attacks have Critical: Both players
    // have +2/+3 POW."
    grantsMutualCriticalPow(player) {
      return player.exceeded ? { pow: 3 } : { pow: 2 };
    },
  },

  guile: {
    key: 'guile', name: 'Guile', exceedCost: 2, isStreetFighter: true,
    innateText: 'Innate — When using a Change Cards action, the first Gauge spent generates an extra {2}.',
    exceedText: 'Exceeded — When using a Change Cards action, the first Gauge spent generates an extra {2}.\nIf you spent Gauge this way, you may then Strike (after drawing cards).',
    blurb: 'Resource generator. Change Cards grants bonus Force and post-Change Strike.',    specials: GUILE,
    persona: { style: 'zoner', preferredRanges: [2, 5], aggression: 0.42, defensiveHabit: 0.72, signatureKeys: ['sonic_boom', 'flash_kick', 'sonic_hurricane'] },
    // UNBLOCKED 2026-08-17 by the source rulebook (Exceed Comprehensive Rulebook —
    // the Actions table and "Force Generation"), which settles what the earlier
    // BLOCKED note here could not decide from the card text alone:
    //   * Change Cards is "spend Force to draw an equivalent number of cards", so it
    //     IS a paid action and there is a payment for this Innate to modify.
    //   * Force is generated by discarding — Normal/Special 1, Ultra 2, Gauge card 1 —
    //     so a Gauge card is a legal source, and "{2}" is just 2 more Force, which in
    //     this action converts 1:1 into 2 more cards drawn.
    // The engine's Change Cards was reworked to match the rulebook at the same time
    // (engine.performChangeCards); it used to discard from hand only, which is why
    // this mechanic previously looked like it had nothing to attach to.
    //
    // "the FIRST Gauge spent" — once per Change Cards action however many Gauge cards
    // are spent, hence a flat bonus rather than 2 per card.
    changeCardsForceBonus(player, { spentFromGauge }) { return spentFromGauge > 0 ? 2 : 0; },
    // Exceed adds: "If you spent Gauge this way, you may then Strike (after drawing
    // cards)." Gated on `player.exceeded` rather than swapping the hook out, so both
    // sides of the character card read off one definition.
    mayStrikeAfterChangeCards(player) { return !!player.exceeded; },
  },

  chunli: {
    key: 'chunli', name: 'Chun-Li', exceedCost: 3, isStreetFighter: true,
    innateText: 'Innate — After you resolve a Boost, you may Retreat 1.\n(If you would Strike, retreat first).',
    exceedText: 'Exceeded — (same)\nFor each Continuous Boost you have in play, your attacks have +0~1 RNG.',
    blurb: 'Boost momentum and Range scaling. Boosts grant positioning choices.',    specials: CHUNLI,
    persona: { style: 'footsies', preferredRanges: [1, 3], aggression: 0.66, defensiveHabit: 0.46, signatureKeys: ['head_stomp_chunli', 'spinning_bird_kick', 'kikousho'] },
    // "After you resolve a Boost, you may Retreat 1" — implemented 2026-08-16 via
    // ui.js's maybeAskRetreatAfterBoost (human) / AI heuristic in doBoost's AI path.
    mayRetreatAfterBoost: true,
    // Exceeded: "For each Continuous Boost you have in play, your attacks have +0~1 RNG."
    attackRangeBonus(player) {
      return player.exceeded ? (player.boostsInPlay || []).filter(b => !b.ownerId || b.ownerId === player.id).length : 0;
    },
  },

  dan: {
    key: 'dan', name: 'Dan', exceedCost: 2, isStreetFighter: true,
    innateText: 'Innate — Your Wild Swings have "Critical: +1 POW and +1 SPD."',
    exceedText: 'Exceeded — (same)\nWhen drawing a card at end of turn, you may draw from the bottom or top of your deck. You may then discard a card.',
    blurb: 'Wild Swing scaling and flexible deck draws. Goofy taunts.',    specials: DAN,
    persona: { style: 'mixup', preferredRanges: [1, 3], aggression: 0.74, defensiveHabit: 0.38, signatureKeys: ['koryuken', 'dankukyaku', 'shisso_buraiken'] },
    // "Your Wild Swings have 'Critical: +1POW and +1SPD'" — implemented 2026-08-16 via
    // engine.js's liveStats (gated on `fromWildSwing`, the same param Leo's
    // wildSwingStatMods already uses) + ai.js's hasRealCriticalValue/
    // criticalPayProbability (so the AI correctly values paying Critical on its own
    // Wild Swing instead of always bluffing at the low rate).
    wildSwingCriticalStatMods(player) {
      return { pow: 1, spd: 1 };
    },
    endOfTurnDrawChoice: true,
  },

  mbison: {
    key: 'mbison', name: 'M. Bison', exceedCost: 3, isStreetFighter: true,
    innateText: 'Innate — Action: Add a card from hand to Gauge and draw.',
    exceedText: 'Exceeded — Action: Add up to 3 cards from hand to Gauge and draw that many cards.\nWhen you Exceed, you may take this action immediately.',
    blurb: 'Custom resource action. Exceed grants immediate hand-to-Gauge conversion.',    specials: MBISON,
    persona: { style: 'rushdown', preferredRanges: [1, 3], aggression: 0.76, defensiveHabit: 0.40, signatureKeys: ['psycho_crusher', 'somersault_skull_diver', 'psycho_punisher'] },
    // "Add N cards from hand to Gauge, draw N" — a real multi-card-selection choice
    // the generic `action.resolve(engine, player, opponent, direction)` shape can't
    // express (no way to pass in which cards were picked). New `needsHandToGaugeChoice`
    // + `maxHandToGauge(player)` fields, dispatched via a dedicated UI flow
    // (`action_gauge_select` mode in ui.js/render.js) instead of `action.resolve`.
    action: {
      label: 'Hand to Gauge',
      needsDirection: false,
      needsHandToGaugeChoice: true,
      maxHandToGauge(player) { return player.exceeded ? 3 : 1; },
      // "Add 1 card from hand to Gauge and draw" (Exceeded: up to 3, draw that many).
      // Pure card-economy conversion: hand size is unchanged, Gauge grows — which is
      // what pays for Exceed/Ultras/Criticals. `wantsFullHand` is the mirror of Bang's
      // `wantsThinHand`: this action wants a FULL hand (spare cards to convert), and
      // matters most while Gauge is still short of the Exceed threshold — ai.js's
      // scoreCharacterAction reads both halves of that off this one flag.
      planning: { base: 0.15, gauges: 1, draws: 1, exceededGauges: 3, exceededDraws: 2, wantsFullHand: true, exceededBonus: 0.25 },
    },
    // Exceed: "you may take this action immediately" — offered right after Exceeding,
    // same shape as Ken/Anji/May's onExceed mayStrike (a real yes/no choice, not
    // automatic) but for the character action instead of a Strike.
    onExceed(engine, player, opponent) {
      return { mayAction: true };
    },
  },

  sagat: {
    key: 'sagat', name: 'Sagat', exceedCost: 3, isStreetFighter: true,
    innateText: 'Innate — When you initiate a Strike, you may place your attack face up for +1 SPD.',
    exceedText: 'Exceeded — When you Exceed, draw 2 and Retreat up to 2.\nWhen you initiate a Strike, you may place your attack face up for +1 POW and +1 SPD.',
    blurb: 'Face-up strike mechanic for stat bonuses. Exceeded boosts initiative.',    specials: SAGAT,
    persona: { style: 'zoner', preferredRanges: [2, 5], aggression: 0.55, defensiveHabit: 0.58, signatureKeys: ['tiger_shot', 'tiger_uppercut', 'tiger_cannon'] },
    canGoFaceUp() { return true; },
    faceUpStatBonus(player) {
      return player.exceeded ? { pow: 1, spd: 1 } : { spd: 1 };
    },
    onExceed(engine, player, opponent, opts = {}) {
      engine.draw(player, 2);
      if (opts && opts.deferExceedRetreat) {
        return { mayExceedRetreat: 2 };
      }
      const steps = (opts && opts.exceedRetreatSteps != null) ? Math.max(0, Math.min(2, opts.exceedRetreatSteps | 0)) : 2;
      if (steps > 0) engine.retreatSelf(player, opponent, steps);
      return {};
    },
  },

  blanka: {
    key: 'blanka', name: 'Blanka', exceedCost: 3, isStreetFighter: true, isCustom: true,
    innateText: 'Innate — {1} Action: Advance 1 or 2. If you moved past your opponent, Strike.',
    exceedText: 'Exceeded — Moving past your opponent costs no extra Force, and if you do so during a Move action, you may Strike. Whenever you move past your opponent or they hit you at Range 1, they lose 1 Life.',
    blurb: 'Cross-up trickster and electrified rushdown. Hops past foes into sudden Strikes, then punishes close-range brawlers with automatic bio-electric Life drain in Lightning Beast mode.',
    normals: BLANKA_NORMALS, specials: BLANKA,
    persona: { style: 'mixup', preferredRanges: [1, 3], aggression: 0.74, defensiveHabit: 0.42, signatureKeys: ['blanka_rolling_attack', 'blanka_electric_thunder', 'blanka_wild_fang'] },
    actionForceCost(player) { return player.exceeded ? 999 : 1; },
    freePassThroughMove(player) { return !!player.exceeded; },
    mayStrikeOnMovePassThrough(player) { return !!player.exceeded; },
    onPassThroughOpponent(engine, mover, opponent) {
      if (mover.exceeded && opponent && opponent.life > 0) {
        engine.loseLife(opponent, 1, `${mover.name}'s Lightning Beast`);
      }
    },
    onWasHitAtRange1(engine, attacker, defender) {
      if (defender.exceeded && attacker && attacker.life > 0) {
        engine.loseLife(attacker, 1, `${defender.name}'s Lightning Beast`);
      }
    },
    action: {
      label: 'Surprise Hop',
      normalOnly: true,
      needsDirection: false,
      needsAdvanceSteps: [1, 2],
      resolve(engine, player, opponent, stepChoice) {
        if (player.exceeded) return {};
        const dist = engine.range(player, opponent);
        let steps = (stepChoice === 1 || stepChoice === '1') ? 1
          : (stepChoice === 2 || stepChoice === '2') ? 2
          : (dist === 1 ? 1 : 2);
        const beforeSide = player.pos < opponent.pos;
        engine.advanceSelf(player, opponent, steps, true);
        const crossed = beforeSide !== (player.pos < opponent.pos);
        engine.logMsg(`${player.name} uses Surprise Hop (Advance ${steps})${crossed ? ' — crossed up into a Strike!' : '.'}`, 'move', player.id);
        return crossed ? { triggersStrike: true } : {};
      },
      planning: { base: 0.25, crossesUpToStrike: true },
    },
  },

  dhalsim: {
    key: 'dhalsim', name: 'Dhalsim', exceedCost: 2, isStreetFighter: true, isCustom: true,
    innateText: 'Innate — Your Normal Attacks have +1~1 RNG.',
    exceedText: 'Exceeded — Your Normal Attacks have +1~1 RNG. When you set an attack while at Range 3 or greater, you may activate its Critical effect without spending Gauge.',
    blurb: 'Long-range zoner and foresight master. Projects full-speed Normals outward at the cost of a strict Range 1 blindspot, stacking the top of his deck and firing free Criticals at Range 3+.',
    normals: DHALSIM_NORMALS, specials: DHALSIM,
    persona: { style: 'zoner', preferredRanges: [3, 6], aggression: 0.45, defensiveHabit: 0.62, signatureKeys: ['dhalsim_yoga_fire', 'dhalsim_yoga_flame', 'dhalsim_yoga_teleport'] },
    normalsRangeMinBonus() { return 1; },
    normalsRangeBonus() { return 1; },
    freeCriticalMinRange: 3,
  },

  balrog: {
    key: 'balrog', name: 'Balrog', exceedCost: 4, isStreetFighter: true, isCustom: true,
    innateText: 'Innate — Action: Set a card from your hand face-down on your Character Card (max 1). You must use it on your next Strike; if it is a Special or Ultra, it gains +1 POW and +1 GRD.',
    exceedText: 'Exceeded — When you Exceed, you may take this action.\nAction: Set a card from your hand face-down on your Character Card (max 1). You must use it on your next Strike; if it is a Special or Ultra, it gains +2 POW and +2 GRD.',
    blurb: 'Charge rushdown and high-low boxer. Commits punches face-down onto his Character Card to supercharge his next Strike, closing rapidly with Turn Punch range immunity and crushing finishers.',
    normals: BALROG_NORMALS, specials: BALROG,
    persona: { style: 'rushdown', preferredRanges: [1, 2], aggression: 0.80, defensiveHabit: 0.44, signatureKeys: ['balrog_dash_straight', 'balrog_dash_low', 'balrog_turn_punch'] },
    hasChargeZone: true,
    chargedStatBonus(player, card) {
      if (!card || (card.type !== 'special' && card.type !== 'ultra')) return {};
      return player.exceeded ? { pow: 2, grd: 2 } : { pow: 1, grd: 1 };
    },
    action: {
      label: 'Charge Punch',
      needsDirection: false,
      needsHandToChargeChoice: true,
      planning: { base: 0.42, draws: 0, chargesCard: true, exceededBonus: 0.25 },
    },
    onExceed(engine, player) {
      if (!player.chargedCard && player.hand.length > 0) return { mayAction: true };
      return {};
    },
  },

  juri: {
    key: 'juri', name: 'Juri Han', exceedCost: 4, isStreetFighter: true, isCustom: true,
    innateText: 'Innate — Action: Place a card from your hand onto your Character Card as Fuha (max 3). While you have at least 2 Fuha stored, your Special and Ultra Attacks have +1 GRD. When you set an attack, you may discard a Fuha for +1 SPD and its Fuha effect.',
    exceedText: 'Exceeded — When you Exceed, place up to 2 cards from your discard pile onto your Character Card as Fuha (max 3). Your Fuha effects are always active. While you have at least 2 Fuha stored, your Special and Ultra Attacks have +1 GRD. When you set an attack, you may discard a Fuha for +1 POW and +1 SPD.',
    blurb: 'Fuha stock setup specialist and Feng Shui Engine install striker. Banks up to 3 face-up Fuha stocks to fortify Special/Ultra Guard and supercharge martial kicks, then unlocks permanent Fuha clauses in Exceed.',
    normals: JURI_NORMALS, specials: JURI,
    persona: { style: 'setup', preferredRanges: [1, 3], aggression: 0.58, defensiveHabit: 0.46, signatureKeys: ['juri_fuhajin', 'juri_saihasho', 'juri_ankensatsu', 'juri_sakkai_fuhazan'] },
    hasFuha: true,
    attackStatMods(player, card) {
      if (!player || !card || card.alwaysMiss) return {};
      const isSpecOrUltra = card.type === 'special' || card.type === 'ultra';
      if (isSpecOrUltra && Array.isArray(player.fuhaCards) && player.fuhaCards.length >= 2) {
        return { grd: 1 };
      }
      return {};
    },
    action: {
      label: 'Store Fuha',
      normalOnly: true,
      needsDirection: false,
      needsHandToFuhaChoice: true,
      planning: { base: 0.32, storesFuha: true },
    },
    onExceed(engine, player) {
      const space = Math.max(0, 3 - (player.fuhaCards ? player.fuhaCards.length : 0));
      const count = Math.min(2, space, player.discard.length);
      return count > 0 ? { mayDiscardToFuha: count } : {};
    },
  },

  ehonda: {
    key: 'ehonda', name: 'E. Honda', exceedCost: 4, isStreetFighter: true, isCustom: true,
    innateText: 'Innate — Once per Strike, if you would Push the opponent past the edge of the arena, they lose 2 Life.',
    exceedText: 'Exceeded — Your attacks gain "Hit: You may Push 1." Once per Strike, if you would Push the opponent past the edge of the arena, they lose 2 Life.',
    blurb: 'Armored sumo brawler and corner-carry grappler. Soaks pokes with heavy Special Armor, drives foes to Spaces 1 and 9, and punishes wall pins with +2 Edge of the Dohyo Life loss.',
    normals: EHONDA_NORMALS, specials: EHONDA,
    persona: { style: 'grappler', preferredRanges: [1, 2], aggression: 0.76, defensiveHabit: 0.56, signatureKeys: ['ehonda_hundred_hand_slap', 'ehonda_sumo_headbutt', 'ehonda_oicho_throw'] },
    edgePushLifeLoss: 2,
    *attackHitHook(ctx) {
      if (!ctx.attacker.exceeded || ctx.defender.life <= 0) return;
      const srcChar = CHARACTERS[ctx.attacker.characterKey];
      const edgePushDamage = (srcChar && srcChar.edgePushLifeLoss && ctx.attacker.strikeState && !ctx.attacker.strikeState.edgePushTriggeredThisStrike)
        ? srcChar.edgePushLifeLoss : 0;
      const pinnedAtWall = (ctx.defender.pos === 0 && ctx.attacker.pos > 0) || (ctx.defender.pos === 8 && ctx.attacker.pos < 8);
      if (pinnedAtWall && edgePushDamage === 0) return;
      const answer = yield {
        type: 'grasp_move', playerId: ctx.attacker.id, min: 0, max: 1, forceDirection: 'retreat',
        cardName: `${ctx.attackerCard.name} (Ozeki of the Bathhouse)`, cardKey: ctx.attackerCard.key,
        edgePushDamage,
      };
      const amount = Math.max(0, Math.min(1, (answer && answer.amount != null) ? answer.amount : 0));
      if (amount > 0) {
        const beforePos = ctx.defender.pos;
        ctx.engine.pushAway(ctx.defender, ctx.attacker, amount);
        const actualMoved = Math.abs(ctx.defender.pos - beforePos);
        if (actualMoved > 0) {
          ctx.engine.logMsg(`${ctx.attacker.name}'s Ozeki of the Bathhouse pushes ${ctx.defender.name} ${ctx.engine.spaceWord(actualMoved)}.`, 'move', ctx.defender.id, { amount: actualMoved });
        }
      }
    },
  },

  ibuki: {
    key: 'ibuki', name: 'Ibuki', exceedCost: 3, isStreetFighter: true, isCustom: true,
    hasKunai: true, startingKunai: 3, maxKunai: 6,
    innateText: 'Innate — Start with 3 Kunai (max 6). When you set an attack, you may spend 1 Kunai for +1 POW or +1 SPD. When you take a Move or Change Cards action spending at least 1 Force, gain 1 Kunai.',
    exceedText: 'Exceeded — When you set an attack, you may spend 1 Kunai for +1 POW and +1 SPD. When you take a Move or Change Cards action spending at least 1 Force, gain 1 Kunai. After: If you spent at least 1 Kunai during this Strike, you may Advance 1 or Retreat 1.',
    blurb: 'High-speed kunoichi setplay and mix-up specialist. Stockpiles up to 6 Kunai through Shinobi Footwork to threaten secret Power/Speed spikes, cross-up Advantage, and un-armorable Life Loss bursts.',
    normals: IBUKI_NORMALS, specials: IBUKI,
    persona: { style: 'mixup', preferredRanges: [1, 3], aggression: 0.80, defensiveHabit: 0.30, signatureKeys: ['ibuki_kunai', 'ibuki_kazekiri', 'ibuki_tsumuji'] },
    *onAfterStrike(engine, player, opponent, info) {
      if (!player.exceeded || player.life <= 0 || opponent.life <= 0) return;
      if (info && info.wasStunned) return;
      if (!player.strikeState || (player.strikeState.kunaiSpentThisStrike || 0) < 1) return;
      const choice = yield {
        type: 'named_choice_effect', playerId: player.id,
        promptText: "Ibuki's Exceeded Afterimage — After:",
        options: [
          { key: 'advance', label: 'Advance 1' },
          { key: 'retreat', label: 'Retreat 1' },
        ],
        allowDecline: true,
      };
      if (choice === 'advance') {
        engine.advanceSelf(player, opponent, 1, true);
        engine.logMsg(`${player.name} advances 1 space (Afterimage).`, 'move', player.id, { amount: 1 });
      } else if (choice === 'retreat') {
        engine.retreatSelf(player, opponent, 1);
        engine.logMsg(`${player.name} retreats 1 space (Afterimage).`, 'move', player.id, { amount: 1 });
      }
    },
  },

  rashid: {
    key: 'rashid', name: 'Rashid', exceedCost: 3, isStreetFighter: true, isCustom: true,
    usesWhirlwind: true,
    innateText: 'Innate — Setup: Place Whirlwind 1 space ahead. After Prepare: place it 1 space ahead or move it 1 toward opponent.\nOnce per action, Moving/Advancing/Closing through Whirlwind grants +1 movement.\nOn Reveal, if Whirlwind is between you and opponent (or on them), you may remove it for Critical (+1 POW if none).\n+1 POW vs. opponent on Whirlwind.',
    exceedText: 'Exceeded — On Exceed: place Whirlwind within Range 2 or move it up to 2.\nAfter Prepare: place 1 space ahead or move up to 2 toward opponent.\nSurfing Whirlwind during a Strike also grants +1 POW.\nvs. opponent on Whirlwind: +1 POW and "Hit: You may Push 1."',
    blurb: 'High-mobility wind rushdown. Positions a movable Whirlwind launchpad ahead of him to surf for extended movement, threaten +1 POW space control, and burn on reveal for free Criticals.',
    normals: RASHID_NORMALS, specials: RASHID,
    persona: { style: 'rushdown', preferredRanges: [1, 2], aggression: 0.84, defensiveHabit: 0.25, signatureKeys: ['rashid_spinning_mixer', 'rashid_eagle_spike', 'rashid_arabian_skyhigh'] },
    *attackHitHook(ctx) {
      if (!ctx.attacker.exceeded || ctx.defender.life <= 0) return;
      if (ctx.attacker.whirlwindPos == null || ctx.attacker.whirlwindPos !== ctx.defender.pos) return;
      const answer = yield {
        type: 'grasp_move', playerId: ctx.attacker.id, min: 0, max: 1, forceDirection: 'retreat',
        cardName: `${ctx.attackerCard.name} (Updraft)`, cardKey: ctx.attackerCard.key,
      };
      const amount = Math.max(0, Math.min(1, (answer && answer.amount != null) ? answer.amount : 0));
      if (amount > 0) {
        const beforePos = ctx.defender.pos;
        ctx.engine.pushAway(ctx.defender, ctx.attacker, amount);
        const actualMoved = Math.abs(ctx.defender.pos - beforePos);
        if (actualMoved > 0) {
          ctx.engine.logMsg(`${ctx.attacker.name}'s Updraft pushes ${ctx.defender.name} ${ctx.engine.spaceWord(actualMoved)}.`, 'move', ctx.defender.id, { amount: actualMoved });
        }
      }
    },
  },

  fang: {
    key: 'fang', name: 'F.A.N.G', exceedCost: 3, isStreetFighter: true, isCustom: true,
    usesPoison: true,
    innateText: 'Innate — Poisoned: lose 1 life at end of their turn (min 1); cured if you are Hit. Clouds (max 2, 1/space) trigger on entry/Strike start: Poisoned & -1 life.\n1/turn after damaging Poisoned foe, may Retreat 1.\nAfter Strike if not Hit at Range 1~2, may pay 1 Force to Poison.',
    exceedText: 'Exceeded — When you Exceed, place 1 Poison Cloud on an empty space at Range 1~3.\nPoisoned is only removed when you are Stunned (instead of when Hit).\nWhile the opponent is Poisoned, your attacks have +1 POW.',
    blurb: 'Shadaloo\'s slippery poison assassin. Blankets the arena in toxic Poison Cloud traps and bleeds Poisoned foes down every turn while evading counter-hits.',
    normals: FANG_NORMALS, specials: FANG,
    persona: { style: 'zoner', preferredRanges: [2, 4], aggression: 0.56, defensiveHabit: 0.62, signatureKeys: ['fang_nishikyu', 'fang_ryobenda', 'fang_sotoja', 'fang_sodokuja'] },
    onExceed(engine, player, opponent, opts = {}) {
      const valid = engine.getEmptyPoisonCloudSpaces(player, opponent, 1, 3);
      if (valid.length === 0) return {};
      if (opts && opts.deferExceedPoisonCloud) {
        return { mayPlaceExceedPoisonCloud: true };
      }
      const best = engine.chooseDefaultPoisonCloudSpaces(player, opponent, valid, 1)[0];
      if (best != null) engine.placePoisonCloud(player, best, 'F.A.N.G Exceed');
      return {};
    },
    *onAfterStrike(engine, player, opponent, info = {}) {
      if (player.exceeded || player.life <= 0 || opponent.life <= 0 || engine.gameOver) return;
      if (info.dealtDamageToPoisoned && !player.turnState.fangRetreatUsedThisTurn) {
        const wantsRetreat = yield {
          type: 'optional_retreat',
          playerId: player.id,
          cardName: 'F.A.N.G',
          amount: 1,
        };
        if (wantsRetreat) {
          player.turnState.fangRetreatUsedThisTurn = true;
          engine.retreatSelf(player, opponent, 1);
          engine.logMsg(`${player.name} retreats 1 space (F.A.N.G).`, 'move', player.id, { amount: 1 });
        }
      }
      if (player.life <= 0 || opponent.life <= 0 || engine.gameOver) return;
      if (!info.wasHit && engine.range(player, opponent) <= 2 && !opponent.poisoned && engine.sumForceValue(player, [...player.hand, ...player.gauge].map(c => c.uid)) >= 1) {
        const choice = yield {
          type: 'named_choice_effect',
          playerId: player.id,
          promptText: 'F.A.N.G — Not Hit at Range 1~2: spend 1 Force to inflict Poisoned?',
          options: [
            { key: 'fang_poison_force', label: 'Spend 1 Force: Inflict Poisoned' },
          ],
          allowDecline: true,
        };
        if (choice === 'fang_poison_force') {
          let uids = engine.pickExactForceCards(player, 1);
          if (!uids) {
            const pool = [...player.hand, ...player.gauge].sort((a, b) =>
              (engine.forceValueOfCard(a) - engine.forceValueOfCard(b)) || ((a.pow || 0) - (b.pow || 0))
            );
            if (pool.length > 0) uids = [pool[0].uid];
          }
          if (uids && uids.length > 0) {
            engine.payForceFromHandOrGauge(player, uids, 'F.A.N.G Poison');
            engine.inflictPoison(player, opponent, 'F.A.N.G');
          }
        }
      }
    },
  },

  kimberly: {
    key: 'kimberly', name: 'Kimberly', exceedCost: 3, isStreetFighter: true, isCustom: true,
    innateText: 'Innate — Your Normal Attacks have +1 SPD and −1 POW.',
    exceedText: 'Exceeded — When you Exceed, Advance up to 2. Your Normal Attacks have +1 SPD. Your attacks have +1 POW if you initiated this Strike.',
    blurb: 'Unstoppable Bushinryu ninja prodigy. Outspeeds every Normal exchange with blistering +1 SPD, traps foes with Shuriken Bomb boosts, and detonates into high-speed Exceed rushdown.',
    normals: KIMBERLY_NORMALS, specials: KIMBERLY,
    persona: { style: 'rushdown', preferredRanges: [1, 2], aggression: 0.78, defensiveHabit: 0.34, signatureKeys: ['kimberly_vagabond_edge', 'kimberly_sprint', 'kimberly_bushin_senpukyaku', 'kimberly_shuriken_bomb'] },
    attackStatMods(player, card, info = {}) {
      const mods = {};
      if (card && card.type === 'normal') {
        mods.spd = (mods.spd || 0) + 1;
        if (!player.exceeded && !card.alwaysMiss) mods.pow = (mods.pow || 0) - 1;
      }
      if (player.exceeded && info && info.initiator && card && !card.alwaysMiss) {
        mods.pow = (mods.pow || 0) + 1;
      }
      return mods;
    },
    onExceed(engine, player, opponent, opts = {}) {
      if (opts && opts.deferExceedAdvance) {
        return { mayExceedAdvance: 2 };
      }
      let bestSteps = 0;
      let bestScore = -1e9;
      for (let st = 0; st <= 2; st++) {
        const endPos = st === 0 ? player.pos : engine.simulateAdvance(player.pos, opponent.pos, st, player).pos;
        const d = Math.abs(endPos - opponent.pos);
        const inRangeCount = player.hand.filter(c => c.range && d >= c.range[0] && d <= c.range[1]).length;
        const closeBonus = d === 1 ? 1.5 : (d === 2 ? 0.8 : -0.3 * d);
        const sc = inRangeCount * 2 + closeBonus;
        if (sc > bestScore) { bestScore = sc; bestSteps = st; }
      }
      if (bestSteps > 0) {
        engine.advanceSelf(player, opponent, bestSteps, true);
        engine.logMsg(`${player.name} advances ${engine.spaceWord(bestSteps)} on Exceed!`, 'move', player.id);
      }
      return {};
    },
  },

  chipp: {
    key: 'chipp', name: 'Chipp Zanuff', exceedCost: 2, isStreetFighter: false, normals: GG_NORMALS,
    multiCancelBurst: true,
    innateText: 'Innate — After: You may Advance or Retreat 1.',
    exceedText: 'Exceeded — When you Cancel, you may draw 1.\nAfter: You may Advance or Retreat 1.',
    blurb: 'Hit-and-run rushdown. Every exchange ends with him repositioning, and Cancels refill his hand.',    specials: CHIPP,
    persona: { style: 'mixup', preferredRanges: [1, 2], aggression: 0.86, defensiveHabit: 0.25, signatureKeys: ['chipp_alpha_blade', 'chipp_beta_blade', 'chipp_banki_messai'] },
    onCancel(engine, player, opponent) {
      // Chipp's Exceed: "When you Cancel, you may draw 1."
      if (player.exceeded) engine.draw(player, 1);
    },
    // His Innate rides on his own attacks' After step, i.e. once per exchange he
    // was part of — the same slot Millia's and Leo's after-strike hooks use.
    *onAfterStrike(engine, player, opponent, strikeContext) {
      if (strikeContext && strikeContext.wasStunned) return;
      const choice = yield {
        type: 'named_choice_effect', playerId: player.id,
        promptText: "Chipp's Innate — After:",
        options: [
          { key: 'advance', label: 'Advance 1' },
          { key: 'retreat', label: 'Retreat 1' },
        ],
        allowDecline: true,
      };
      if (choice === 'advance') { engine.advanceSelf(player, opponent, 1, true); engine.logMsg(`${player.name} advances 1 space (Chipp's Innate).`); }
      else if (choice === 'retreat') { engine.retreatSelf(player, opponent, 1); engine.logMsg(`${player.name} retreats 1 space (Chipp's Innate).`); }
    },
  },

  ky: {
    key: 'ky', name: 'Ky Kiske', exceedCost: 2, isStreetFighter: false, normals: GG_NORMALS,
    innateText: 'Innate — The first time each turn you Cancel, you may Advance or Retreat 1.',
    exceedText: 'Exceeded — The first time each turn you Cancel, draw 1, then you may Advance or Retreat 1.',
    blurb: 'Balanced zoning. Cancel draw reinforces action economy.',    specials: KY,
    persona: { style: 'footsies', preferredRanges: [1, 3], aggression: 0.6, defensiveHabit: 0.52, signatureKeys: ['ky_stun_edge', 'ky_vapor_thrust', 'ky_ride_the_lightning'] },
    onCancel(engine, player, opponent) {
      // Ky: first-time-per-turn gate on Cancel responses.
      if (!player.turnState.firstCancelThisTurn) return;
      player.turnState.firstCancelThisTurn = false;
      if (player.exceeded) {
        engine.draw(player, 1); // Exceed: draw 1 first
      }
      // Both Innate and Exceed: offer "may Advance or Retreat 1" choice
      // Signal that a movement choice is pending (UI layer will handle this)
      return { needsMovementChoice: true, moveAmount: 1 };
    },
  },

  anji: {
    key: 'anji', name: 'Anji Mito', exceedCost: 3, isStreetFighter: false, normals: GG_NORMALS,
    persona: { style: 'counter', preferredRanges: [1, 3], aggression: 0.52, defensiveHabit: 0.66, signatureKeys: ['anji_fuujin', 'anji_kou', 'anji_kachofuugetsu_kai'] },
    optionalExceedLifeThreshold: 10,
    innateText: 'Innate — After setting your attack, you may spend {1}. If you do, -1 SPD and +2 GRD.',
    exceedText: 'Exceeded — When you Exceed, draw 1 and Strike.\nAfter setting your attack, you may spend {1}. If you do, -1 SPD and +2 ARM.',
    blurb: 'Defensive counter-puncher. Every attack can buy Guard now and Armor once Exceeded.',    specials: ANJI,
    // Both halves of his Innate/Exceed are the same paid set-time decision; only the
    // payoff stat changes, so one setTimeOption covers both (see engine.applySetTimeOption).
    setTimeOption: {
      text(player) { return player && player.exceeded ? 'Spend 1 Force for -1 SPD and +2 ARM' : 'Spend 1 Force for -1 SPD and +2 GRD'; },
      cost: { force: 1 },
      apply(engine, player) {
        player.strikeState.setOptionStatMods = player.exceeded ? { spd: -1, arm: 2 } : { spd: -1, grd: 2 };
      },
    },
    onExceed(engine, player, opponent) {
      engine.draw(player, 1);
      return { mayStrike: true };
    },
  },

  may: {
    key: 'may', name: 'May', exceedCost: 3, isStreetFighter: false, normals: GG_NORMALS,
    innateText: 'Innate — When you initiate a Strike, you may spend {1}. If you do, +1 POW.',
    exceedText: 'Exceeded — When you Exceed, draw 2 and Strike.\nWhen you initiate a Strike, you may spend {1}. If you do, +2 POW.',
    blurb: 'Aggressive anchor-swinger. Initiating is always worth a Force for extra Power.',
    specials: MAY,
    persona: { style: 'rushdown', preferredRanges: [1, 2], aggression: 0.78, defensiveHabit: 0.36, signatureKeys: ['may_totsugeki', 'may_mr_dolphin', 'may_anchor_swing', 'may_goshogawara'] },
    setTimeOption: {
      text(player) { return player && player.exceeded ? 'Spend 1 Force for +2 POW' : 'Spend 1 Force for +1 POW'; },
      cost: { force: 1 },
      initiatorOnly: true,
      apply(engine, player) { player.strikeState.setOptionStatMods = { pow: player.exceeded ? 2 : 1 }; },
    },
    onExceed(engine, player, opponent) {
      engine.draw(player, 2);
      return { mayStrike: true };
    },
  },

  ramlethal: {
    key: 'ramlethal', name: 'Ramlethal Valentine', exceedCost: 3, isStreetFighter: false, normals: GG_NORMALS,
    innateText: 'Innate — After setting your attack, you may spend {2}. If you do, +0~1 RNG.',
    exceedText: 'Exceeded — When you Exceed, draw 3.\nAfter setting your attack, you may spend {2}. If you do, +0~1 RNG and +1 POW.',
    blurb: 'Range-adaptive swordfighter. Two Force stretches any attack a space further.',
    specials: RAMLETHAL,
    persona: { style: 'footsies', preferredRanges: [2, 4], aggression: 0.62, defensiveHabit: 0.46, signatureKeys: ['ram_bajoneto', 'ram_agresa_ordono', 'ram_sabrobato', 'ram_mortobato'] },
    setTimeOption: {
      text(player) { return player && player.exceeded ? 'Spend 2 Force for +0~1 RNG and +1 POW' : 'Spend 2 Force for +0~1 RNG'; },
      cost: { force: 2 },
      // "+0~1" auto-resolves to +1, per this codebase's "up to X" convention.
      apply(engine, player) {
        player.strikeState.setOptionRangeBonus = 1;
        if (player.exceeded) player.strikeState.setOptionStatMods = { pow: 1 };
      },
    },
    onExceed(engine, player, opponent) {
      engine.draw(player, 3);
    },
  },

  nagoriyuki: {
    key: 'nagoriyuki', name: 'Nagoriyuki', exceedCost: 0, isStreetFighter: false, normals: GG_NORMALS,
    specials: NAGORIYUKI,
    persona: { style: 'footsies', preferredRanges: [1, 3], aggression: 0.66, defensiveHabit: 0.45, signatureKeys: ['nago_kamuriyuki', 'nago_shizuriyuki', 'nago_wasureyuki'] },
    innateText: 'Innate — When you Reshuffle, Exceed at end of turn.\nYour Specials have "Cleanup: Draw 4. Discard 2."',
    exceedText: 'Exceeded — Your Specials are invalid. Your Normals have +1 POW and "Cleanup: Lose all Armor. Take 2 non-lethal damage."',
    blurb: 'Blood Rage samurai. Reshuffling forces him into an Exceed that locks out his own Specials.',    // He has no printed Exceed cost and cannot take the ordinary Exceed action — the
    // only way in is his own Reshuffle trigger below (the sheet's Notes column says so
    // explicitly). `canExceedAction: false` is read by engine.canExceed.
    canExceedAction: false,
    exceedIsPenalty: true,
    onReshuffle(engine, player) {
      player.turnState.exceedAtEndOfTurn = true;
      engine.logMsg(`${player.name} will Exceed at the end of this turn (Nagoriyuki's Innate).`);
    },
    // "Your Specials have Cleanup: ..." / "Your Normals have Cleanup: ..." — a
    // character-level version of the per-card `cleanup` field engine.triggerCardCleanup
    // already reads, so the same code path handles both.
    cardCleanupFor(player, card) {
      if (!player.exceeded) return card.type === 'special' ? { draw: 4, discard: 2 } : null;
      return card.type === 'normal' ? { loseArmor: true, nonLethalDamage: 2 } : null;
    },
    // "Your Specials are invalid" while Exceeded (engine.isValidStrikeCard).
    invalidStrikeCard(player, card) { return player.exceeded && card.type === 'special'; },
    normalsStatMods(player) { return player.exceeded ? { pow: 1 } : {}; },
  },

  baiken: {
    key: 'baiken', name: 'Baiken', exceedCost: 3, isStreetFighter: false, normals: GG_NORMALS,
    persona: { style: 'counter', preferredRanges: [1, 3], aggression: 0.66, defensiveHabit: 0.52, signatureKeys: ['baiken_hiiragi', 'baiken_tatami_gaeshi', 'baiken_youzansen'] },
    innateText: 'Innate — {1} Action: Pull 2 without Pulling past yourself. Strike.',
    exceedText: 'Exceeded — {1} Action: Pull 2. Strike. +1 POW.',
    blurb: 'Counter-attacking swordmaster. Drags the opponent into range, and thrives on an empty hand.',    specials: BAIKEN,
    actionStrikePowBonus: 1, // Exceed action Strike gets +1POW
    actionForceCost: 1,
    lowHandThreshold: 3,
    action: {
      needsDirection: false,
      // Planner metadata (ai.js's three-turn lookahead): declares what this action does
      // to the board so the search never has to call resolve(), which mutates real state.
      alwaysStrikes: true, planCloses: 2,
      // "Pull 2 (Innate: without passing yourself), then Strike (+1POW Exceeded)."
      // Commits the turn to a Strike, so it pays off most when the hand is otherwise
      // out of range — the Pull is what fixes that.
      planning: { base: 0.2, closes: 2, alwaysStrikes: true, wantsOutOfRange: true, exceededBonus: 0.1, exceededPowBonus: 1 },
      resolve(engine, player, opponent) {
        const pullAmount = 2;
        if (!player.exceeded) {
          // Innate: "Pull 2 without Pulling past yourself" — the opponent stops adjacent
          // instead of crossing past her.
          engine.pullTowardWithoutPassing(opponent, player, pullAmount);
        } else {
          // Exceed: ordinary Pull (may cross past). `pushToward` PULLS the target toward
          // the source despite its name — see its own comment in engine.js.
          engine.pushToward(opponent, player, pullAmount);
        }
        return { triggersStrike: true };
      },
    },
  },

  faust: {
    key: 'faust', name: 'Faust', exceedCost: 2, isStreetFighter: false, normals: GG_NORMALS,
    persona: { style: 'setup', preferredRanges: [1, 4], aggression: 0.56, defensiveHabit: 0.48, signatureKeys: ['faust_what_could_this_be', 'faust_scarecrow', 'faust_thrust'] },
    prefersRangeDiversity: true,
    innateText: 'Innate — Action: Boost with the top card of your deck (face up, cannot be Canceled). Strike.',
    exceedText: 'Exceeded — Action: Reveal the top 2 cards of your deck. Boost with one of them (cannot be Canceled). Strike.',
    blurb: 'Wildcard doctor. Every action throws whatever the deck hands him, then swings.',    specials: FAUST,
    action: {
      needsDirection: false,
      // "Boost with the top card of your deck (Exceeded: reveal 2, use one), then
      // Strike." A free Boost plus a Strike, but the AI can't see the deck's top card,
      // so the payoff is speculative — low base, same "no deeper lookahead" spirit as
      // the rest of the heuristic. Dead with an empty deck (nothing to reveal, and the
      // resolve() above then returns triggersStrike:false).
      planning: { base: 0.1, alwaysStrikes: true, needsDeck: true },
      resolve(engine, player, opponent) {
        // `peekTopN` removes the cards from the deck, so anything not boosted has to be
        // put back — the Exceed version reveals two and uses one.
        const revealed = engine.peekTopN(player, player.exceeded ? 2 : 1);
        if (revealed.length === 0) {
          engine.logMsg(`${player.name} has no cards left to Boost with.`);
          return { triggersStrike: false };
        }
        // Pick the strongest boost available among the revealed cards, preferring a
        // Continuous one (same shallow heuristic ai.js's scoreBoostCard family uses).
        const chosen = revealed.find(c => c.boost && c.boost.continuous) || revealed[0];
        for (const c of revealed) {
          if (c.uid !== chosen.uid) {
            player.deck.push(c);
            if (Array.isArray(player.knownDeckTop)) player.knownDeckTop.push(c.key);
            if (Array.isArray(player.publicKnownDeckTop)) player.publicKnownDeckTop.push(c.key);
          }
        }
        engine.logMsg(`${player.name} boosts with ${chosen.name} from the top of their deck (Faust's action).`);
        engine.playForcedBoost(player, opponent, chosen, { fromZone: 'deck' });
        return { triggersStrike: true };
      },
    },
  },

  giovanna: {
    key: 'giovanna', name: 'Giovanna', exceedCost: 3, isStreetFighter: false, normals: GG_NORMALS,
    persona: { style: 'rushdown', preferredRanges: [1, 2], aggression: 0.80, defensiveHabit: 0.34, signatureKeys: ['gio_sepultura', 'gio_sol_nascente', 'gio_sol_poente'] },
    optionalExceedLifeThreshold: 10,
    innateText: 'Innate — Action: Strike with "Hit: Draw 1."',
    exceedText: 'Exceeded — When you Exceed, you may add a card from your hand to your Gauge.\n{1} Action: Strike with +1 POW and "Hit: Draw 2."',
    blurb: 'Wind-spirit rushdown. Her action is a free Strike that always pays out on a hit.',    specials: GIOVANNA,
    actionStrikePowBonus: 1, // Exceed action Strike gets +1POW
    actionForceCost(player) { return player.exceeded ? 1 : 0; },
    action: {
      needsDirection: false,
      // Planner metadata (ai.js's three-turn lookahead): declares what this action does
      // to the board so the search never has to call resolve(), which mutates real state.
      alwaysStrikes: true,
      // "Strike with 'Hit: Draw 1'" (Exceeded: +1POW and Draw 2). No movement at all,
      // so it is only worth taking when something already reaches — otherwise it is a
      // guaranteed whiff that also spends the turn.
      planning: { base: 0.15, alwaysStrikes: true, wantsInRange: true, exceededBonus: 0.15, hitDraws: 1, exceededHitDraws: 2, exceededPowBonus: 1 },
      resolve(engine, player, opponent) {
        return { triggersStrike: true };
      },
    },
    // "Hit: Draw N" on the Strike her action triggers — see engine.js's generic
    // actionStrikeHitHook dispatch (gated on actionStrikeThisTurn).
    actionStrikeHitHook(ctx) {
      const n = ctx.attacker.exceeded ? 2 : 1;
      ctx.engine.draw(ctx.attacker, n);
      ctx.engine.logMsg(`${ctx.attacker.name} draws ${n} (Giovanna's action Strike).`);
    },
    onExceed(engine, player, opponent, opts = {}) {
      // "You may add a card from your hand to your Gauge" — UI/AI passes
      // `{ deferHandToGauge: true }` so the human chooses a card (or skips) and
      // the AI picks via MRV; direct headless engine calls fall back safely.
      if (opts && opts.deferHandToGauge) {
        return { mayHandToGauge: player.hand.length > 0 };
      }
      const c = player.hand[0];
      if (c) {
        player.hand.shift();
        player.gauge.push(c);
        engine.consumeKnownHandKey(player, c.key);
        engine.logMsg(`${player.name} adds ${c.name} to Gauge (Giovanna's Exceed).`, 'gauge', player.id);
      }
      return {};
    },
  },

  ino: {
    key: 'ino', name: 'I-No', exceedCost: 3, isStreetFighter: false, normals: GG_NORMALS,
    wildSwingDeckPurge: true,
    optionalExceedLifeThreshold: 10,
    persona: { style: 'mixup', preferredRanges: [1, 3], aggression: 0.78, defensiveHabit: 0.32, signatureKeys: ['ino_stroke_the_big_tree', 'ino_antidepressant_scale', 'ino_sultry_performance', 'ino_megalomania'] },
    innateText: 'Innate — {1} Action: Advance 2. Strike.',
    exceedText: 'Exceeded — {1} Action: Advance 2. Strike with +1 POW.',
    blurb: 'Guitar-wielding momentum striker. Closes two spaces and swings in one action.',    specials: INO,
    actionStrikePowBonus: 1, // Exceed action Strike gets +1POW
    actionForceCost: 1,
    action: {
      needsDirection: false,
      // Planner metadata (ai.js's three-turn lookahead): declares what this action does
      // to the board so the search never has to call resolve(), which mutates real state.
      alwaysStrikes: true, planCloses: 2,
      // "Advance 2, then Strike (+1POW Exceeded)" — same shape as Baiken's, Advance
      // instead of Pull.
      planning: { base: 0.2, closes: 2, alwaysStrikes: true, wantsOutOfRange: true, exceededBonus: 0.1, exceededPowBonus: 1 },
      resolve(engine, player, opponent) {
        engine.advanceSelf(player, opponent, 2, true);
        return { triggersStrike: true };
      },
    },
  },

  jacko: {
    key: 'jacko', name: 'Jack-O', exceedCost: 2, isStreetFighter: false, normals: GG_NORMALS,
    persona: { style: 'setup', preferredRanges: [1, 3], aggression: 0.58, defensiveHabit: 0.44, signatureKeys: ['jacko_chain_of_chiron', 'jacko_countdown', 'jacko_iron_pumpkin'] },
    innateText: 'Innate — {1} Action: Play a Continuous Boost from your hand (you cannot cancel it). Strike.',
    exceedText: 'Exceeded — When you Exceed, draw 3.\n{1} Action: Play a Continuous Boost from your hand or Gauge (you cannot cancel it). Strike.',
    blurb: 'Puppet master. Sets a servant down and attacks behind it; her cards scale off boosts in play.',    specials: JACKO,
    actionForceCost: 1,
    gaugeIsBoostArmory: true,
    onExceed(engine, player, opponent) {
      engine.draw(player, 3);
    },
    action: {
      needsDirection: false,
      // "Play a Continuous Boost from hand (Exceeded: hand or Gauge), uncancelable,
      // then Strike." No movement and no card draw — its entire value is getting a
      // Continuous Boost down for free, so it is a no-op (see resolve()'s own guard)
      // and a wasted [1] when none is available.
      planning: { base: 0.3, alwaysStrikes: true, needsContinuousBoostInHand: true },
      resolve(engine, player, opponent) {
        const sources = player.exceeded ? [...player.hand, ...player.gauge] : player.hand;
        const chosen = sources.find(c => c && c.boost && c.boost.continuous);
        if (!chosen) {
          engine.logMsg(`${player.name} has no Continuous Boost to play.`);
          return { triggersStrike: false };
        }
        const handIdx = player.hand.findIndex(c => c.uid === chosen.uid);
        const fromZone = handIdx !== -1 ? 'hand' : 'gauge';
        if (handIdx !== -1) player.hand.splice(handIdx, 1);
        else player.gauge = player.gauge.filter(c => c.uid !== chosen.uid);
        const ok = engine.playForcedBoost(player, opponent, chosen, { fromZone });
        if (!ok) {
          engine.logMsg(`${player.name} can't afford to boost with ${chosen.name}.`);
          if (handIdx !== -1) player.hand.splice(handIdx, 0, chosen); else player.gauge.push(chosen);
          return { triggersStrike: false };
        }
        return { triggersStrike: true };
      },
    },
  },

  happychaos: {
    key: 'happychaos', name: 'Happy Chaos', exceedCost: 3, isStreetFighter: false, normals: GG_NORMALS,
    persona: { style: 'zoner', preferredRanges: [2, 5], aggression: 0.62, defensiveHabit: 0.42, signatureKeys: ['hc_at_the_ready', 'hc_fire', 'hc_gun_down'] },
    sealsUltras: true,
    preferredExceedReserveGauge: 1,
    innateText: 'Innate — Hit: You may seal an Ultra from your hand. If you do, +1 POW and Advantage.',
    exceedText: 'Exceeded — When you Exceed, Strike with Deus Ex Machina. Revert during cleanup.',
    blurb: 'Gunslinger who spends his own deck as ammunition — sealed cards come back all at once.',    specials: HAPPYCHAOS,
    // Steady Aim is the one card whose text lets him initiate face up (Sagat's
    // mechanic); `canGoFaceUp` is checked per card so it doesn't offer on the rest.
    canGoFaceUp(card) { return !!(card && card.canInitiateFaceUp); },
    faceUpStatBonus(player) { return { pow: 2, ignoreArmor: true }; },
    *attackHitHook(ctx) {
      const player = ctx.attacker;
      if (player.exceeded) return;
      const ultra = player.hand.find(c => c.type === 'ultra');
      if (!ultra) return;
      const choice = yield {
        type: 'named_choice_effect', playerId: player.id,
        promptText: "Happy Chaos's Innate — seal an Ultra from your hand for +1 POW and Advantage?",
        options: [{ key: 'seal', label: `Seal ${ultra.name}` }],
        allowDecline: true,
      };
      if (choice !== 'seal') return;
      ctx.engine.sealCardFromHand(player, ultra.uid);
      ctx.powBonus = (ctx.powBonus || 0) + 1;
      ctx.engine.grantAdvantage(player, "Happy Chaos's Innate");
    },
    onExceed(engine, player) {
      // "Strike with Deus Ex Machina" — move the single copy into hand so it can be
      // set, force its selection, and `revertPending` Reverts him at the end of that Strike's cleanup.
      const key = 'hc_deus_ex_machina';
      let card = player.hand.find(c => c.key === key);
      if (!card) {
        for (const zone of ['discard', 'gauge', 'sealedCards', 'overdrive']) {
          const idx = (player[zone] || []).findIndex(c => c.key === key);
          if (idx !== -1) { [card] = player[zone].splice(idx, 1); break; }
        }
        if (!card) {
          const bIdx = player.boostsInPlay.findIndex(b => b.card && b.card.key === key);
          if (bIdx !== -1) card = player.boostsInPlay.splice(bIdx, 1)[0].card;
        }
        if (!card) {
          const dem = HAPPYCHAOS.find(c => c.key === key);
          card = { ...dem, uid: engine.nextUid() };
        }
        player.hand.push(card);
      }
      player._deusSummoned = true;
      player.revertPending = true;
      player.turnState.forcedStrikeCardKey = key;
      engine.logMsg(`${player.name} takes Deus Ex Machina in hand and will Revert after this Strike.`);
      return { mayStrike: true };
    },
  },

  // Zato-1 owns the only third entity on this board: Eddie. The engine side lives in
  // engine.js's Eddie section (`eddiePos`, placeEddie/removeEddie, attackSourcePos/
  // attackRange); everything character-specific is declared here.
  //   usesEddie              this character has an Eddie at all (every helper is gated
  //                          on it, so no other code path knows Zato-1 exists)
  //   specialsRangeFromEddie his Specials/Ultras measure Range from Eddie's space
  //   normalsAfterHook       his Normals' "After: you may place Eddie ..." clause
  //   attackHitHook          the "Hit: Advantage" his Specials/Ultras gain with Eddie out
  //   onStrikeCleanup        the matching "Cleanup: Remove Eddie from play"
  // Eddie is explicitly "not a character and is ignored when moving", so no movement
  // code touches him — he is a range origin and a card target, nothing more.
  zato1: {
    key: 'zato1', name: 'Zato-1', exceedCost: 2, isStreetFighter: false, normals: GG_NORMALS,
    innateText: 'Innate — Eddie begins out of play.\nYour Normals have "After: You may place Eddie in a space within this attack\'s Range."\nWhile Eddie is in play, your Specials and Ultras calculate Range from Eddie and have "Hit: Advantage." and "Cleanup: Remove Eddie from play."',
    exceedText: 'Exceeded — Your Normals have "After: You may place Eddie in any space."',
    blurb: 'Puppet zoner. Plant Eddie where the opponent is standing and every Special reaches from there instead of from Zato.',    specials: ZATO,
    persona: { style: 'setup', preferredRanges: [2, 4], aggression: 0.56, defensiveHabit: 0.45, signatureKeys: ['zato_pierce', 'zato_oppose', 'zato_invite_hell'] },
    usesEddie: true,
    specialsRangeFromEddie: true,
    optionalExceedLifeThreshold: 10,
    // "Your Normals have 'After: You may place Eddie in a space within this attack's
    // Range'" — Exceeded, the whole board is legal instead. A generator (see
    // engine.js's normalsAfterHook dispatch) because which space Eddie lands in is
    // the single most consequential decision this character makes.
    *normalsAfterHook(ctx) {
      const engine = ctx.engine, player = ctx.attacker;
      const spaces = engine.eddiePlacementSpaces(player, ctx.attackerCard, !!player.exceeded);
      if (spaces.length === 0) return;
      const answer = yield {
        type: 'place_eddie', playerId: player.id,
        cardName: ctx.attackerCard.name,
        anySpace: !!player.exceeded,
        spaces,
        currentPos: player.eddiePos,
        // Both the human panel and the AI heuristic need to reason about where the
        // opponent is standing relative to each candidate space, and neither has the
        // board otherwise (resolveAIStrikeRequest sees only distances), so it travels
        // with the request.
        selfPos: player.pos,
        opponentPos: ctx.defender.pos,
        handRanges: player.hand.filter(c => c.range).map(c => ({ name: c.name, min: c.range[0], max: c.range[1] })),
      };
      if (answer == null) return;
      if (!spaces.includes(answer)) return;
      engine.placeEddie(player, answer, `${ctx.attackerCard.name}'s After`);
    },
    // "While Eddie is in play, your Specials and Ultras ... have 'Hit: Advantage.'"
    *attackHitHook(ctx) {
      const card = ctx.attackerCard;
      if (!ctx.engine.eddieInPlay(ctx.attacker)) return;
      if (card.type !== 'special' && card.type !== 'ultra') return;
      ctx.engine.grantAdvantage(ctx.attacker, 'Eddie');
    },
    // "...and 'Cleanup: Remove Eddie from play.'" — except on the two cards that
    // print the opposite ("Oppose", "Sun Void" → `keepsEddieOnCleanup`).
    *onStrikeCleanup(engine, player, opponent, info) {
      const card = info && info.card;
      if (!engine.eddieInPlay(player) || !card) return;
      if (card.type !== 'special' && card.type !== 'ultra') return;
      if (card.keepsEddieOnCleanup) return;
      engine.removeEddie(player, `${card.name}'s Cleanup`);
    },
  },

  goldlewis: {
    key: 'goldlewis', name: 'Goldlewis Dickinson', exceedCost: 2, isStreetFighter: false, normals: GG_NORMALS,
    persona: { style: 'grappler', preferredRanges: [1, 3], aggression: 0.72, defensiveHabit: 0.48, signatureKeys: ['gold_bt_crush', 'gold_bt_spin', 'gold_down_with_the_system'] },
    maxHandSize: 9,
    innateText: 'Innate — Your maximum hand size is 9.\nDraw 2 additional cards in your starting hand (before mulligan).',
    exceedText: 'Exceeded — When you Exceed, draw 2.\nYour maximum hand size is 9.\nYour Specials have "Hit: Draw 2."',
    blurb: 'Coffin-swinging heavyweight. Holds nine cards, so every Behemoth Typhoon variant is always an option.',    specials: GOLDLEWIS,
    onStartingHand(engine, player) {
      engine.draw(player, 2);
    },
    onExceed(engine, player) { engine.draw(player, 2); return {}; },
    // Exceed: "Your Specials have 'Hit: Draw 2.'" — the ungated attackHitHook checks the
    // card type itself rather than adding a specials-only sibling of normalsHitHook.
    *attackHitHook(ctx) {
      if (ctx.attacker.exceeded && ctx.attackerCard.type === 'special') ctx.engine.draw(ctx.attacker, 2);
    },
  },

  scorpion: {
    key: 'scorpion', name: 'Scorpion', exceedCost: 3, isStreetFighter: false, isMortalKombat: true, isCustom: true, normals: NORMALS,
    innateText: 'Innate — Once per turn, when you Pull the opponent, draw 1 card.',
    exceedText: 'Exceeded — Once per turn, when you Pull the opponent, draw 1 card. Before: You may spend {1} to Pull 1.',
    blurb: 'Netherrealm spectre. Yanks foes into lethal range with chains, teleports behind their guard, and finishes weakened rivals with Toasty!.',
    specials: SCORPION,
    persona: { style: 'footsies', preferredRanges: [2, 4], aggression: 0.62, defensiveHabit: 0.38, signatureKeys: ['scorpion_spear', 'scorpion_hellport', 'scorpion_netherrealm_chains'] },
    preferredExceedReserveGauge: 2,
    beforeOptionalForceSpendForPull: 1,
    onPullOpponent(engine, source, target) {
      if (!source || source.life <= 0 || engine.gameOver) return;
      if (source.turnState && !source.turnState.scorpionPullDrawUsedThisTurn) {
        source.turnState.scorpionPullDrawUsedThisTurn = true;
        engine.logMsg(`${source.name}'s Innate triggers on Pull: draw 1 card.`, 'draw', source.id);
        engine.draw(source, 1);
      }
    },
  },

  subzero: {
    key: 'subzero', name: 'Sub-Zero', exceedCost: 3, isStreetFighter: false, isMortalKombat: true, isCustom: true, normals: NORMALS,
    innateText: 'Innate — While you have a Continuous Boost in play, the opponent has -1 SPD.',
    exceedText: 'Exceeded — While you have a Continuous Boost in play, the opponent has -1 SPD and you have +1 ARM. When you play a Continuous Boost, you may Move 1.',
    blurb: 'Lin Kuei Grandmaster Kuai Liang. Chills foes with Continuous Boosts, traps swings with Ice Klone, locks footing with Ground Freeze, and finishes battered rivals with Spine Rip.',
    specials: SUBZERO,
    persona: { style: 'setup', preferredRanges: [1, 3], aggression: 0.56, defensiveHabit: 0.44, signatureKeys: ['subzero_ice_ball', 'subzero_ice_slide', 'subzero_ice_klone', 'subzero_kori_blade'] },
    preferredExceedReserveGauge: 2,
    mayMove1AfterContinuousBoost: true,
    opponentStatModsIfOwnContinuousBoost(owner) {
      return (owner && owner.boostsInPlay && owner.boostsInPlay.length > 0) ? { spd: -1 } : null;
    },
    attackStatMods(owner) {
      return (owner && owner.exceeded && owner.boostsInPlay && owner.boostsInPlay.length > 0) ? { arm: 1 } : null;
    },
  },

  raiden: {
    key: 'raiden', name: 'Raiden', exceedCost: 3, isStreetFighter: false, isMortalKombat: true, isCustom: true, normals: RAIDEN_NORMALS,
    innateText: 'Innate — Action: Spend {1}. Place yourself on an empty space adjacent to the opponent. If you placed yourself on the opposite side of the opponent, draw 1 card.',
    exceedText: 'Exceeded — Hit: You may spend {1} to Push 2. Once per Strike, if the opponent cannot be Pushed the full distance, they lose 2 Life.',
    blurb: 'Thunder God and protector of Earthrealm. Teleports beside foes for cross-up pressure, batters them into the corner with crushing Pushes, and delivers Electric Decapitation.',
    specials: RAIDEN,
    persona: { style: 'mixup', preferredRanges: [1, 3], aggression: 0.64, defensiveHabit: 0.36, signatureKeys: ['raiden_electric_fly', 'raiden_sparkport', 'raiden_shock_therapy'] },
    preferredExceedReserveGauge: 2,
    shortPushLifeLoss: 2,
    actionForceCost(player) { return player.exceeded ? 0 : 1; },
    action: {
      label: 'Place adjacent (1 Force; Cross-up: Draw 1)',
      normalOnly: true,
      needsAdjacentSpace: true,
      planning: { base: 0.35, closes: 2, draws: 1, wantsOutOfRange: true },
      resolve(engine, player, opponent, targetPos) {
        const legal = engine.getAdjacentEmptySpaces(player, opponent);
        if (!legal.length) return {};
        const dest = (Number.isInteger(targetPos) && legal.includes(targetPos))
          ? targetPos
          : engine.chooseDefaultAdjacentTeleportSpace(player, opponent, legal, null, true);
        if (dest == null || dest === player.pos) return {};
        const beforeSide = player.pos < opponent.pos;
        const moved = engine.placeSelf(player, opponent, dest, "Raiden's Action");
        if (moved && beforeSide !== (player.pos < opponent.pos)) {
          engine.logMsg(`${player.name} placed on the opposite side of ${opponent.name} — draws 1 card!`, 'draw', player.id);
          engine.draw(player, 1);
        }
        return {};
      },
    },
    *attackHitHook(ctx) {
      const attacker = ctx.attacker;
      const defender = ctx.defender;
      if (!attacker || !attacker.exceeded || attacker.life <= 0 || defender.life <= 0 || ctx.engine.gameOver) return;
      const spendableHand = attacker.hand.filter(c => ctx.engine.canSpendForForce(c));
      const spendableGauge = attacker.gauge.filter(c => ctx.engine.canSpendForForce(c));
      const totalSpendable = [...spendableHand, ...spendableGauge].reduce((s, c) => s + ctx.engine.forceValueOfCard(c), 0);
      if (totalSpendable < 1) return;
      const shortPushTriggered = !!(attacker.strikeState && attacker.strikeState.shortPushTriggeredThisStrike);
      const defenderImmune = !!ctx.engine.isPushPullImmune(defender);
      const ans = yield {
        type: 'raiden_exceed_push_choice',
        playerId: attacker.id,
        cardName: ctx.attackerCard ? ctx.attackerCard.name : 'Attack',
        cardKey: ctx.attackerCard ? ctx.attackerCard.key : null,
        pushAmount: 2,
        defenderPos: defender.pos,
        attackerPos: attacker.pos,
        defenderLife: defender.life,
        defenderImmune,
        shortPushTriggered,
        shortPushDamage: shortPushTriggered ? 0 : 2,
        hand: spendableHand.map(c => ({ uid: c.uid, key: c.key, name: c.name, forceValue: ctx.engine.forceValueOfCard(c) })),
        gauge: spendableGauge.map(c => ({ uid: c.uid, key: c.key, name: c.name, forceValue: ctx.engine.forceValueOfCard(c) })),
      };
      let paidUids = null;
      if (ans && typeof ans === 'object' && Array.isArray(ans.uids) && ans.uids.length > 0) {
        const validUids = ans.uids.filter(u => {
          const c = ctx.engine.findCardInHandOrGauge(attacker, u);
          return c && ctx.engine.canSpendForForce(c);
        });
        if (ctx.engine.sumForceValue(attacker, validUids) >= 1) paidUids = validUids;
      } else if (ans === true || ans === 1) {
        paidUids = ctx.engine.pickExactForceCards(attacker, 1);
      }
      if (!paidUids || paidUids.length === 0) return;
      const paid = ctx.engine.payForceFromHandOrGauge(attacker, paidUids, "Thunder God's Push 2");
      if (!paid) return;
      const beforePos = defender.pos;
      ctx.engine.pushAway(defender, attacker, 2);
      const actualMoved = Math.abs(defender.pos - beforePos);
      ctx.engine.logMsg(`${attacker.name} spends {1} to Push ${defender.name} ${ctx.engine.spaceWord(actualMoved)} (Thunder God).`, 'move', attacker.id);
    },
  },

  goro: {
    key: 'goro', name: 'Goro', exceedCost: 3, isStreetFighter: false, isMortalKombat: true, isCustom: true, normals: GORO_NORMALS,
    innateText: 'Innate — Your Normals have +1 ARM. {1} Action: Close 2. Strike.',
    exceedText: 'Exceeded — When you Exceed, draw 1 card and Close 2. Your Normals have +1 ARM. {1} Action: Close 2. Strike with +1 POW.',
    blurb: 'Four-armed Prince of the Shokan. Shrugs off pokes with Armored Normals, barges straight into Range 1 with Close 2 + Strike, and finishes rivals with Torso Rip.',
    specials: GORO,
    persona: { style: 'grappler', preferredRanges: [1, 2], aggression: 0.72, defensiveHabit: 0.50, signatureKeys: ['goro_shokan_grab', 'goro_punch_walk', 'goro_telestomp', 'goro_dragon_fangs'] },
    preferredExceedReserveGauge: 2,
    actionForceCost: 1,
    actionStrikePowBonus: 1,
    normalsStatMods() { return { arm: 1 }; },
    onExceed(engine, player, opponent) {
      engine.draw(player, 1);
      engine.closeSelf(player, opponent, 2);
      return {};
    },
    action: {
      label: 'Close 2. Strike. (1 Force)',
      needsDirection: false,
      alwaysStrikes: true,
      planCloses: 2,
      planning: { base: 0.25, closes: 2, alwaysStrikes: true, wantsOutOfRange: true, exceededBonus: 0.15, exceededPowBonus: 1 },
      resolve(engine, player, opponent) {
        engine.closeSelf(player, opponent, 2);
        return { triggersStrike: true };
      },
    },
  },

  johnnycage: {
    key: 'johnnycage', name: 'Johnny Cage', exceedCost: 3, isStreetFighter: false, isMortalKombat: true, isCustom: true, normals: JOHNNY_NORMALS,
    innateText: 'Innate — When you defend with a Special or Ultra Attack, it has +1 GRD. When you initiate a Strike with a Special or Ultra, you may set it face up for +1 POW. Hit (Face Up or Defending): Add the top card of your deck to your Gauge.',
    exceedText: 'Exceeded — When you Exceed, draw 1 card. When you defend with a Special or Ultra Attack, it has +1 ARM and +1 GRD. When you initiate a Strike with a Special or Ultra, you may set it face up for +1 POW and +1 SPD. Hit (Face Up or Defending): Add the top card of your deck to your Gauge and Gain Advantage.',
    blurb: 'Hollywood showman and Earthrealm counter-puncher. Turns opponent aggression into emerald shadow Gauge behind fortified defensive Specials or calls his shot Face Up, ending bouts with Head Uppercut.',
    specials: JOHNNY_CAGE,
    persona: { style: 'counter', preferredRanges: [1, 3], aggression: 0.50, defensiveHabit: 0.66, signatureKeys: ['johnnycage_rising_shadow', 'johnnycage_nut_punch', 'johnnycage_forceball', 'johnnycage_showstopper'] },
    preferredExceedReserveGauge: 2,
    canGoFaceUp(card) {
      return !!(card && (card.type === 'special' || card.type === 'ultra'));
    },
    faceUpStatBonus(player) {
      return player && player.exceeded ? { pow: 1, spd: 1 } : { pow: 1 };
    },
    attackStatMods(player, card, info = {}) {
      if (!card || card.alwaysMiss) return {};
      const isSpecOrUltra = card.type === 'special' || card.type === 'ultra';
      if (info && info.initiator === false && isSpecOrUltra) {
        return player && player.exceeded ? { arm: 1, grd: 1 } : { grd: 1 };
      }
      return {};
    },
    onExceed(engine, player) {
      engine.draw(player, 1);
      return {};
    },
    *attackHitHook(ctx) {
      const attacker = ctx.attacker;
      const defender = ctx.defender;
      if (!attacker || !defender || attacker.life <= 0 || defender.life <= 0 || ctx.engine.gameOver) return;
      const isFaceUp = !!(attacker.strikeState && attacker.strikeState.faceUp);
      const isDefending = !!(ctx.strikeInitiator && ctx.strikeInitiator.id !== attacker.id);
      if (isFaceUp || isDefending) {
        ctx.engine.addTopDeckToGauge(attacker, "Johnny Cage's Spotlight");
        if (attacker.exceeded) {
          ctx.engine.grantAdvantage(attacker, "Johnny Cage's Green Shadow");
        }
      }
    },
  },

  sonya: {
    key: 'sonya', name: 'Sonya Blade', exceedCost: 3, isStreetFighter: false, isMortalKombat: true, isCustom: true, normals: SONYA_NORMALS,
    innateText: 'Innate — When you initiate a Strike at Range 2 or more, +1 SPD.',
    exceedText: 'Exceeded — When you Exceed, Retreat 1 and draw 1 card. When you initiate a Strike at Range 2 or more, +1 POW and +1 SPD.',
    blurb: 'Earthrealm Special Forces lieutenant. Controls midrange initiative with Range 2+ Precision, fires Energy Rings and acrobatic dives, and finishes targets with Kiss of Death.',
    specials: SONYA,
    persona: { style: 'footsies', preferredRanges: [2, 4], aggression: 0.64, defensiveHabit: 0.42, signatureKeys: ['sonya_energy_ring', 'sonya_square_wave', 'sonya_tactical_roll', 'sonya_ring_barrage'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (card && card.alwaysMiss) return {};
      if (info && info.initiator && info.dist != null && info.dist >= 2) {
        return player && player.exceeded ? { pow: 1, spd: 1 } : { spd: 1 };
      }
      return {};
    },
    onExceed(engine, player, opponent) {
      engine.retreatSelf(player, opponent, 1);
      engine.draw(player, 1);
      return {};
    },
  },

  liukang: {
    key: 'liukang', name: 'Liu Kang', exceedCost: 3, isStreetFighter: false, isMortalKombat: true, isCustom: true, normals: LIUKANG_NORMALS,
    innateText: 'Innate — When you initiate a Strike with a Normal Attack, +1 POW.',
    exceedText: 'Exceeded — When you Exceed, Close 2 and draw 1 card. When you initiate a Strike with a Normal Attack, +1 POW and +1 SPD. Hit (Special or Ultra): Gain 1 Life.',
    blurb: 'Shaolin Monk and Chosen Champion of Earthrealm. Punishes foes with empowered Normal Attacks, relentless Flying Dragon & Bicycle Kicks, and Dragon Transformation.',
    specials: LIUKANG,
    persona: { style: 'rushdown', preferredRanges: [1, 3], aggression: 0.72, defensiveHabit: 0.40, signatureKeys: ['liukang_flying_dragon_kick', 'liukang_bicycle_kick', 'liukang_dragon_fireball', 'liukang_flaming_bicycle'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (!card || card.type !== 'normal' || card.alwaysMiss) return {};
      if (info && info.initiator) {
        return player && player.exceeded ? { pow: 1, spd: 1 } : { pow: 1 };
      }
      return {};
    },
    onExceed(engine, player, opponent) {
      engine.closeSelf(player, opponent, 2);
      engine.draw(player, 1);
      return {};
    },
    *attackHitHook(ctx) {
      const attacker = ctx.attacker;
      const defender = ctx.defender;
      const card = ctx.attackerCard;
      if (!attacker || !defender || !attacker.exceeded || attacker.life <= 0 || defender.life <= 0 || ctx.engine.gameOver) return;
      if (card && (card.type === 'special' || card.type === 'ultra')) {
        ctx.engine.gainLife(attacker, 1, 'Dragon Spirit');
      }
    },
  },

  rose: {
    key: 'rose', name: 'Rose', exceedCost: 3, isStreetFighter: true, isCustom: true, normals: ROSE_NORMALS,
    attackStatModsDynamicRange: true,
    innateText: 'Innate — When you defend in a Strike, +1 ARM.',
    exceedText: 'Exceeded — When you Exceed, draw 1 card. When you defend in a Strike, +1 ARM and +1 GRD. While at Range 3 or more, your attacks have +1 POW.',
    blurb: 'Italian Soul Power mystic. Absorbs enemy offense with defensive Armor and Guard, negates long-range fireballs with Soul Reflect, and turns Exceed into lethal Range 3+ Soul Spark control.',
    specials: ROSE,
    persona: { style: 'counter', preferredRanges: [2, 5], aggression: 0.48, defensiveHabit: 0.64, signatureKeys: ['rose_soul_spark', 'rose_soul_reflect', 'rose_soul_spiral', 'rose_aura_soul_spark'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      const mods = {};
      if (info && info.initiator === false) {
        mods.arm = 1;
        if (player && player.exceeded) mods.grd = 1;
      }
      if (!(card && card.alwaysMiss) && player && player.exceeded && info && info.dist != null && info.dist >= 3) {
        mods.pow = 1;
      }
      return mods;
    },
    onExceed(engine, player) {
      engine.draw(player, 1);
      return {};
    },
  },

  slayer: {
    key: 'slayer', name: 'Slayer', exceedCost: 3, isStreetFighter: false, isCustom: true, normals: SLAYER_NORMALS,
    innateText: 'Innate — When you defend in a Strike, your Special and Ultra Attacks have +1 GRD and Ignore Armor. After a Strike in which you were defending, if you were not Stunned and dealt damage, gain 1 Life.',
    exceedText: 'Exceeded — When you Exceed, draw 1 card. When you defend in a Strike, your Special and Ultra Attacks have +1 POW, +1 GRD, and Ignore Armor. After a Strike, if you were not Stunned and dealt damage, gain 1 Life (2 Life if defending).',
    blurb: 'Aristocratic vampire founder of the Assassin’s Guild. Baits aggression behind Cancelable GGST boosts, shrugs off attacks with armor-piercing Pilebunker counters, and siphons Life when he stands unbroken.',
    specials: SLAYER,
    persona: { style: 'counter', preferredRanges: [1, 2], aggression: 0.54, defensiveHabit: 0.66, signatureKeys: ['slayer_pilebunker', 'slayer_dandy_step', 'slayer_masters_hammer', 'slayer_last_horizon'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (!card || card.alwaysMiss) return {};
      const isSpecOrUltra = card.type === 'special' || card.type === 'ultra';
      if (info && info.initiator === false && isSpecOrUltra) {
        return player && player.exceeded
          ? { pow: 1, grd: 1, ignoreArmor: true }
          : { grd: 1, ignoreArmor: true };
      }
      return {};
    },
    onExceed(engine, player) {
      engine.draw(player, 1);
      return {};
    },
    *onAfterStrike(engine, player, opponent, info) {
      if (!player || !info || info.wasStunned || (info.dealtDamage || 0) <= 0) return;
      const isDefending = info.wasInitiator === false;
      if (player.exceeded) {
        engine.gainLife(player, isDefending ? 2 : 1, 'Dandy Feast');
      } else if (isDefending) {
        engine.gainLife(player, 1, 'Dandy Counter');
      }
    },
  },

  makoto: {
    key: 'makoto', name: 'Makoto Nanaya', exceedCost: 4, isStreetFighter: false, isCustom: true, normals: MAKOTO_NORMALS,
    innateText: 'Innate — When you defend with a Special or Ultra Attack, it has +1 ARM and +1 GRD. After: If your attack dealt 5 or more damage, add the top card of your deck to your Gauge.',
    exceedText: 'Exceeded — When you Exceed, draw 1 card and gain 1 Life. When you defend with a Special or Ultra Attack, it has +1 ARM and +1 GRD. Whenever you are hit by an attack and not Stunned, your Special or Ultra Attack has +2 POW. After: If your attack dealt 5 or more damage, gain 1 Life and add the top card of your deck to your Gauge.',
    blurb: 'Exuberant beastkin squirrel counter-brawler armed with heavy brass tonfas. Absorbs opposing blows with armored Special counters, explodes back for 5+ damage Gauge snowballs, and finishes with Planet Crusher.',
    specials: MAKOTO,
    persona: { style: 'counter', preferredRanges: [1, 2], aggression: 0.52, defensiveHabit: 0.64, signatureKeys: ['makoto_lunatic_upper', 'makoto_lightning_arrow', 'makoto_big_bang_smash', 'makoto_particle_flare'] },
    preferredExceedReserveGauge: 2,
    overdrive: {
      text: 'Choose: Close 1 or Draw 1.',
      options() {
        return [
          { key: 'close', label: 'Close 1', prefer: 'close' },
          { key: 'draw', label: 'Draw 1', prefer: 'draw' },
        ];
      },
      resolve(engine, player, opponent, choiceKey) {
        if (choiceKey === 'close') engine.closeSelf(player, opponent, 1);
        else engine.draw(player, 1);
      },
    },
    attackStatMods(player, card, info = {}) {
      if (!card || card.alwaysMiss) return {};
      const isSpecOrUltra = card.type === 'special' || card.type === 'ultra';
      if (info && info.initiator === false && isSpecOrUltra) {
        return { arm: 1, grd: 1 };
      }
      return {};
    },
    attackBeforeHook(ctx) {
      if (!ctx || !ctx.attacker || !ctx.attacker.exceeded) return;
      if (!ctx.attacker.strikeState || !ctx.attacker.strikeState.wasHit) return;
      const card = ctx.attackerCard;
      if (!card || card.alwaysMiss || (card.type !== 'special' && card.type !== 'ultra')) return;
      ctx.powBonus = (ctx.powBonus || 0) + 2;
      ctx.engine.logMsg(`${ctx.attacker.name}'s Impact Counter answers the blow (+2 POW)!`, 'effect', ctx.attacker.id);
    },
    onExceed(engine, player) {
      engine.draw(player, 1);
      engine.gainLife(player, 1, 'Impact Drive Exceed');
      return {};
    },
    *onAfterStrike(engine, player, opponent, info) {
      if (!info || (info.dealtDamage || 0) < 5) return;
      if (player.exceeded) {
        engine.gainLife(player, 1, 'Impact Drive');
      }
      engine.addTopDeckToGauge(player, 'Impact Drive');
    },
  },

  baraka: {
    key: 'baraka', name: 'Baraka', exceedCost: 3, isStreetFighter: false, isMortalKombat: true, isCustom: true, normals: BARAKA_NORMALS,
    innateText: 'Innate — When you initiate a Special or Ultra Strike at Range 1, your attack has Ignore Armor.',
    exceedText: 'Exceeded — When you Exceed, Close 2 and draw 1 card. When you initiate a Strike at Range 1–2, your attack has +1 POW (Specials and Ultras also have Ignore Armor).',
    blurb: 'Ferocious Tarkatan warlord wielding twin retractable forearm blades. Shreds armored defenses at close range, inflicts direct bleed with Gutted, and finishes rivals with Blade Impale.',
    specials: BARAKA,
    persona: { style: 'rushdown', preferredRanges: [1, 2], aggression: 0.82, defensiveHabit: 0.30, signatureKeys: ['baraka_chop_chop', 'baraka_blade_charge', 'baraka_gutted', 'baraka_tarkatan_rush'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (card && card.alwaysMiss) return {};
      const isSpecOrUltra = !!(card && (card.type === 'special' || card.type === 'ultra'));
      if (info && info.initiator && info.dist != null) {
        if (player && player.exceeded && info.dist <= 2) {
          return isSpecOrUltra ? { pow: 1, ignoreArmor: true } : { pow: 1 };
        }
        if (!(player && player.exceeded) && info.dist === 1 && isSpecOrUltra) {
          return { ignoreArmor: true };
        }
      }
      return {};
    },
    onExceed(engine, player, opponent) {
      engine.closeSelf(player, opponent, 2);
      engine.draw(player, 1);
      return {};
    },
  },

  laura: {
    key: 'laura', name: 'Laura', exceedCost: 3, isStreetFighter: true, isCustom: true, normals: LAURA_NORMALS,
    attackStatModsDynamicRange: true,
    innateText: 'Innate — While at Range 1, your Special and Ultra Attacks have +1 POW and +1 GRD. When you initiate a Strike on a turn gained from Advantage, your attack has +1 SPD.',
    exceedText: 'Exceeded — When you Exceed, Pull 1 and draw 1 card. While at Range 1, your Special and Ultra Attacks have +1 POW, +1 GRD, and Ignore Armor. When you initiate a Strike on a turn gained from Advantage, your attack has +1 SPD and +1 GRD.',
    blurb: 'Brazilian Matsuda Jiu-Jitsu clinch grappler. Drags foes into Range 1 behind crackling Thunder Claps, chains Advantage into guard-breaking Sunset Wheel throws, and crushes armored defenders in Exceed.',
    specials: LAURA,
    persona: { style: 'grappler', preferredRanges: [1, 2], aggression: 0.68, defensiveHabit: 0.48, signatureKeys: ['laura_sunset_wheel', 'laura_thunder_clap', 'laura_bolt_charge', 'laura_inazuma_spin_hold'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (card && card.alwaysMiss) return {};
      const out = {};
      const isSpecOrUltra = !!(card && (card.type === 'special' || card.type === 'ultra'));
      if (isSpecOrUltra && info && info.dist === 1) {
        out.pow = (out.pow || 0) + 1;
        out.grd = (out.grd || 0) + 1;
        if (player && player.exceeded) out.ignoreArmor = true;
      }
      const onAdvTurn = !!(player && ((player.turnState && player.turnState.hadAdvantageThisTurn) || player.hadAdvantageThisTurn));
      if (onAdvTurn && info && info.initiator) {
        out.spd = (out.spd || 0) + 1;
        if (player && player.exceeded) out.grd = (out.grd || 0) + 1;
      }
      return out;
    },
    onExceed(engine, player, opponent) {
      engine.pullTowardWithoutPassing(opponent, player, 1);
      engine.draw(player, 1);
      return {};
    },
  },

  birdie: {
    key: 'birdie', name: 'Birdie', exceedCost: 3, isStreetFighter: true, isCustom: true, normals: BIRDIE_NORMALS,
    attackStatModsDynamicRange: true,
    innateText: 'Innate — While at Range 2 or 3, your attacks have +1 ARM.',
    exceedText: 'Exceeded — When you Exceed, Pull up to 2 and gain 2 Life. While at Range 2 or 3, your attacks have +1 POW and +1 ARM.',
    blurb: 'British punk heavyweight wielding heavy forged steel chains. Controls the Range 2–3 pocket with bonus Armor, drags rivals into armor-breaking throws, and sustains life with punk snacks.',
    specials: BIRDIE,
    persona: { style: 'grappler', preferredRanges: [2, 3], aggression: 0.64, defensiveHabit: 0.56, signatureKeys: ['birdie_hanging_chain', 'birdie_bull_head', 'birdie_bull_revenger', 'birdie_killing_head'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (!info || info.dist == null || info.dist < 2 || info.dist > 3) return {};
      if (card && card.alwaysMiss) return { arm: 1 };
      return player && player.exceeded ? { pow: 1, arm: 1 } : { arm: 1 };
    },
    onExceed(engine, player, opponent, opts = {}) {
      engine.gainLife(player, 2, 'Punk Refresh');
      if (opts && opts.deferExceedPull) {
        return { mayExceedPull: 2 };
      }
      const dist = engine.range(player, opponent);
      // Printed "Pull up to 2": preserve Birdie's Range 2–3 Innate/Exceed sweet spot.
      const pullAmt = dist >= 4 ? Math.min(2, dist - 2) : (dist === 3 ? 0 : 0);
      if (pullAmt > 0) {
        engine.pullTowardWithoutPassing(opponent, player, pullAmt);
      }
      return {};
    },
  },

  gouken: {
    key: 'gouken', name: 'Gouken', exceedCost: 4, isStreetFighter: true, isCustom: true, normals: GOUKEN_NORMALS,
    innateText: 'Innate — After a Strike in which you were defending, if you were hit and not Stunned, add the top card of your deck to your Gauge and the opponent loses 1 Life.',
    exceedText: 'Exceeded — When you Exceed, gain 1 Life and draw 1 card. While defending in a Strike, your attacks have +1 ARM. After a Strike in which you were defending, if you were hit and not Stunned, add the top card of your deck to your Gauge and the opponent loses 2 Life.',
    blurb: 'Grandmaster of the Fist of Nothingness. Absorbs hits on defense without flinching, turning every survived blow into Gauge and counter-chi Life Loss before unleashing Kongoshin and Denjin Hadoken.',
    specials: GOUKEN,
    silhouettePose: 'grounded_guard',
    persona: { style: 'counter', preferredRanges: [2, 4], aggression: 0.44, defensiveHabit: 0.72, signatureKeys: ['gouken_kongoshin', 'gouken_gohadoken', 'gouken_forbidden_shoryuken', 'gouken_denjin_hadoken'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, _card, info = {}) {
      if (player && player.exceeded && info && info.initiator === false) {
        return { arm: 1 };
      }
      return {};
    },
    *onAfterStrike(engine, player, opponent, info = {}) {
      if (player.life <= 0 || opponent.life <= 0 || engine.gameOver) return;
      if (info && info.wasInitiator === false && info.wasHit && !info.wasStunned) {
        const loss = player.exceeded ? 2 : 1;
        engine.addTopDeckToGauge(player, 'Power of Nothingness');
        engine.loseLife(opponent, loss, `${player.name}'s Power of Nothingness`);
      }
    },
    onExceed(engine, player) {
      engine.gainLife(player, 1, 'Power of Nothingness');
      engine.draw(player, 1);
      return {};
    },
  },

  kenshi: {
    key: 'kenshi', name: 'Kenshi', exceedCost: 3, isStreetFighter: false, isMortalKombat: true, isCustom: true, normals: KENSHI_NORMALS,
    attackStatModsDynamicRange: true,
    innateText: 'Innate — While defending in a Strike at Range 2-4, your attacks have +1 ARM.',
    exceedText: 'Exceeded — When you Exceed, draw 1 card and Retreat 1. While defending in a Strike at Range 2-4, your attacks have +1 POW and +1 ARM. Hit (Defending): Push 1.',
    blurb: 'Blind telekinetic swordsman wielding the ancestral blade Sento. Commands midrange defense at Range 2–4, reflects projectiles into Gauge and Life Loss with Blade Reflect, and finishes foes with Telekinetic Shred.',
    specials: KENSHI,
    silhouettePose: 'grounded_guard',
    persona: { style: 'counter', preferredRanges: [2, 4], aggression: 0.46, defensiveHabit: 0.70, signatureKeys: ['kenshi_blade_reflect', 'kenshi_spirit_charge', 'kenshi_sento_slash', 'kenshi_spectral_tempest'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (!info || info.initiator !== false || info.dist == null || info.dist < 2 || info.dist > 4) return {};
      if (card && card.alwaysMiss) return { arm: 1 };
      return player && player.exceeded ? { pow: 1, arm: 1 } : { arm: 1 };
    },
    *attackHitHook(ctx) {
      if (!ctx.attacker.exceeded || ctx.defender.life <= 0 || ctx.engine.gameOver) return;
      const isDefending = !!(ctx.strikeInitiator && ctx.strikeInitiator.id !== ctx.attacker.id);
      if (isDefending) {
        ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      }
    },
    onExceed(engine, player, opponent) {
      engine.draw(player, 1);
      engine.retreatSelf(player, opponent, 1);
      return {};
    },
  },

  kitana: {
    key: 'kitana', name: 'Kitana', exceedCost: 3, isStreetFighter: false, isMortalKombat: true, isCustom: true, normals: KITANA_NORMALS,
    innateText: 'Innate — When you initiate a Strike at Range 3 or greater, your attack has +1 SPD.',
    exceedText: 'Exceeded — When you Exceed, Retreat 1 and draw 1 card. When you initiate a Strike at Range 3 or greater, your attack has +1 POW and +1 SPD. Hit (Range 3+): You may Retreat 1.',
    blurb: 'Princess of Edenia wielding twin razor-edged war fans. Keeps rivals locked at Range 3–6 with blistering Fan Toss speed, traps approaches inside Fan Lift, and executes with Royal Decapitation.',
    specials: KITANA,
    silhouettePose: 'leaning_chamber',
    persona: { style: 'zoner', preferredRanges: [3, 6], aggression: 0.54, defensiveHabit: 0.58, signatureKeys: ['kitana_fan_toss', 'kitana_fan_lift', 'kitana_fan_nado', 'kitana_royal_storm'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (card && card.alwaysMiss) return {};
      if (!info || !info.initiator || info.dist == null || info.dist < 3) return {};
      return player && player.exceeded ? { pow: 1, spd: 1 } : { spd: 1 };
    },
    *attackHitHook(ctx) {
      if (!ctx.attacker.exceeded || ctx.defender.life <= 0 || ctx.engine.gameOver) return;
      const hitDist = ctx.hitRange != null ? ctx.hitRange : ctx.engine.range(ctx.attacker, ctx.defender);
      if (hitDist < 3) return;
      const atBackWall = (ctx.attacker.pos === 0 && ctx.defender.pos > 0) || (ctx.attacker.pos === 8 && ctx.defender.pos < 8);
      if (atBackWall || ctx.engine.cappedSelfMove(ctx.attacker, 1, false) <= 0) return;
      const wantsRetreat = yield {
        type: 'optional_retreat',
        playerId: ctx.attacker.id,
        cardName: `${ctx.attackerCard.name} (Royal Fanwork)`,
        amount: 1,
      };
      if (wantsRetreat) {
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
      }
    },
    onExceed(engine, player, opponent) {
      engine.retreatSelf(player, opponent, 1);
      engine.draw(player, 1);
      return {};
    },
  },

  mai: {
    key: 'mai', name: 'Mai Natsume', exceedCost: 3, isStreetFighter: false, isCustom: true, normals: MAI_NORMALS,
    innateText: 'Innate — When you initiate a Strike at Range 2 or 3, your attack has +1 POW.',
    exceedText: 'Exceeded — When you Exceed, draw 1 card. When you initiate a Strike at Range 2 or 3, your attack has +1 POW and +1 SPD. Hit (Range 2-3): You may Push 1 or Pull 1.',
    blurb: 'Precision BlazBlue lancer wielding Gallia Sphyra. Slices through midrange footsies at exact Range 2–3, glides into spear-tip sweet spots with Tsukihana and Suzuran, and controls spacing with Overdrive.',
    specials: MAI,
    silhouettePose: 'leaning_chamber',
    persona: { style: 'footsies', preferredRanges: [2, 3], aggression: 0.62, defensiveHabit: 0.48, signatureKeys: ['mai_gallia_sphyra', 'mai_suzuran', 'mai_shikizakura', 'mai_senhime'] },
    preferredExceedReserveGauge: 2,
    overdrive: {
      text: 'Choose one: Advance 1, Retreat 1, or Draw 1.',
      options() {
        return [
          { key: 'advance', label: 'Advance 1', prefer: 'advance' },
          { key: 'retreat', label: 'Retreat 1', prefer: 'retreat' },
          { key: 'draw', label: 'Draw 1', prefer: 'draw' },
        ];
      },
      resolve(engine, player, opponent, choiceKey) {
        if (choiceKey === 'advance') engine.advanceSelf(player, opponent, 1, true);
        else if (choiceKey === 'retreat') engine.retreatSelf(player, opponent, 1);
        else engine.draw(player, 1);
      },
    },
    attackStatMods(player, card, info = {}) {
      if (card && card.alwaysMiss) return {};
      if (!info || !info.initiator || info.dist == null || info.dist < 2 || info.dist > 3) return {};
      return player && player.exceeded ? { pow: 1, spd: 1 } : { pow: 1 };
    },
    *attackHitHook(ctx) {
      if (!ctx.attacker.exceeded || ctx.defender.life <= 0 || ctx.engine.gameOver) return;
      const dist = ctx.hitRange != null ? ctx.hitRange : ctx.engine.range(ctx.attacker, ctx.defender);
      if (dist < 2 || dist > 3) return;
      const answer = yield {
        type: 'grasp_move',
        playerId: ctx.attacker.id,
        min: 0,
        max: 1,
        cardName: `${ctx.attackerCard.name} (Gallia Sphyra)`,
        cardKey: ctx.attackerCard.key,
      };
      const amount = Math.max(0, Math.min(1, (answer && answer.amount != null) ? answer.amount : 0));
      if (amount > 0) {
        const dir = (answer && answer.direction) || 'retreat';
        if (dir === 'advance') ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, amount);
        else ctx.engine.pushAway(ctx.defender, ctx.attacker, amount);
      }
    },
    onExceed(engine, player) {
      engine.draw(player, 1);
      return {};
    },
  },

  urien: {
    key: 'urien', name: 'Urien', exceedCost: 4, isStreetFighter: true, isCustom: true, normals: URIEN_NORMALS,
    innateText: 'Innate — Once per Strike, when you Push or Pull the opponent while you have a Continuous Boost in play, they lose 1 Life.',
    exceedText: 'Exceeded — When you Exceed, draw 1 card and Push 2. While you have a Continuous Boost in play, your attacks have +1 ARM, and once per Strike when you Push or Pull the opponent, they lose 2 Life.',
    blurb: 'Illuminati powerhouse and Aegis Reflector setup bruiser. Plants sustained barriers that supercharge every Push and Pull into extra mirror-bounce Life Loss while locking rivals down.',
    specials: URIEN,
    silhouettePose: 'grounded_guard',
    persona: { style: 'setup', preferredRanges: [1, 4], aggression: 0.62, defensiveHabit: 0.50, signatureKeys: ['urien_aegis_reflector', 'urien_metallic_sphere', 'urien_chariot_tackle', 'urien_tyrant_slaughter'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player) {
      if (!player || !Array.isArray(player.boostsInPlay) || player.boostsInPlay.length === 0) return {};
      return player.exceeded ? { arm: 1 } : {};
    },
    pushPullBoostLifeLoss(player) {
      return player && player.exceeded ? 2 : 1;
    },
    onExceed(engine, player, opponent) {
      engine.draw(player, 1);
      engine.pushAway(opponent, player, 2);
      return {};
    },
  },

  rachel: {
    key: 'rachel', name: 'Rachel Alucard', exceedCost: 4, isStreetFighter: false, isCustom: true, normals: RACHEL_NORMALS,
    innateText: 'Innate — Action: Push 1 or Pull 1.',
    exceedText: 'Exceeded — When you Exceed, draw 1 card and Push 2. Action: Push 1 or Pull 1 and draw 1. While you have a Continuous Boost in play, your attacks have +1 SPD and +0~1 RNG.',
    blurb: 'Aristocratic BlazBlue vampire mistress of Silpheed wind and lightning-rod traps. Shifts rivals every turn with wind currents, sustains Tiny Lobelia shock zones at Range 2–4, and freezes escapes with George XIII.',
    specials: RACHEL,
    silhouettePose: 'leaning_chamber',
    persona: { style: 'setup', preferredRanges: [2, 5], aggression: 0.50, defensiveHabit: 0.62, signatureKeys: ['rachel_tiny_lobelia', 'rachel_george_xiii', 'rachel_baden_baden_lily', 'rachel_tempest_dahlia'] },
    preferredExceedReserveGauge: 2,
    overdrive: {
      text: 'Choose one: Push 1, Pull 1, or Draw 1.',
      options() {
        return [
          { key: 'push', label: 'Push 1', prefer: 'push' },
          { key: 'pull', label: 'Pull 1', prefer: 'pull' },
          { key: 'draw', label: 'Draw 1', prefer: 'draw' },
        ];
      },
      resolve(engine, player, opponent, choiceKey) {
        if (choiceKey === 'push') engine.pushAway(opponent, player, 1);
        else if (choiceKey === 'pull') engine.pullTowardWithoutPassing(opponent, player, 1);
        else engine.draw(player, 1);
      },
    },
    action: {
      needsDirection: true,
      directionPrompt: 'Push 1 or Pull 1',
      directionLabels: { advance: 'Pull 1', retreat: 'Push 1' },
      planning: { base: 0.35, wantsOutOfRange: true, exceededBonus: 0.2, moveAmount: 1, exceededDraws: 1 },
      resolve(engine, player, opponent, direction) {
        if (direction === 'advance') engine.pullTowardWithoutPassing(opponent, player, 1);
        else engine.pushAway(opponent, player, 1);
        if (player.exceeded) engine.draw(player, 1);
        return { mayStrike: false };
      },
    },
    attackStatMods(player, card) {
      if (card && card.alwaysMiss) return {};
      if (player && player.exceeded && Array.isArray(player.boostsInPlay) && player.boostsInPlay.length > 0) {
        return { spd: 1 };
      }
      return {};
    },
    attackRangeBonus(player) {
      return (player && player.exceeded && Array.isArray(player.boostsInPlay) && player.boostsInPlay.length > 0) ? 1 : 0;
    },
    onExceed(engine, player, opponent) {
      engine.draw(player, 1);
      engine.pushAway(opponent, player, 2);
      return {};
    },
  },

  axbattler: {
    key: 'axbattler', name: 'Ax Battler', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: true, isCustom: true, normals: NORMALS,
    innateText: 'Innate — Once per Strike, when your attack Pushes the opponent (even against the edge of the arena), draw 1 card.',
    exceedText: 'Exceeded — When you Exceed, Push 1 and draw 1 card. Your Special and Ultra Attacks at Range 2-4 have +1 POW and +1 GRD. Once per Strike, when your attack Pushes the opponent, draw 1 card.',
    blurb: 'Barbarian broadsword champion from Golden Axe. Turns every knockback Push into card draw and dominates midrange footsies at Range 2–4 once Exceeded.',
    specials: AX_BATTLER,
    silhouettePose: 'leaning_chamber',
    persona: { style: 'footsies', preferredRanges: [2, 3], aggression: 0.56, defensiveHabit: 0.52, signatureKeys: ['ax_broadsword_slash', 'ax_chicken_leg_bizarrian', 'ax_earth_tremor', 'ax_earthshaker'] },
    preferredExceedReserveGauge: 2,
    pushDrawCards: 1,
    attackStatModsDynamicRange: true,
    attackStatMods(player, card, info = {}) {
      if (!player || !player.exceeded || !card || card.alwaysMiss) return {};
      if (card.type !== 'special' && card.type !== 'ultra') return {};
      if (!info || info.dist == null || info.dist < 2 || info.dist > 4) return {};
      return { pow: 1, grd: 1 };
    },
    onExceed(engine, player, opponent) {
      engine.pushAway(opponent, player, 1);
      engine.draw(player, 1);
      return {};
    },
  },

  tyris: {
    key: 'tyris', name: 'Tyris Flare', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: true, isCustom: true, normals: NORMALS,
    innateText: 'Innate — At Cleanup, if you still have at least 1 Continuous Boost in play and were not Stunned this Strike, add the top card of your deck to your Gauge.',
    exceedText: 'Exceeded — When you Exceed, draw 1 card and Retreat 1. While you have at least 1 Continuous Boost in play, your Special and Ultra Attacks have +1 POW and +1 SPD. At Cleanup, if you still have at least 1 Continuous Boost in play and were not Stunned, add the top card of your deck to your Gauge.',
    blurb: 'Amazon swordswoman and flame mage holding supreme nine-potion fire magic. Sustains wards and Magic Potions through Cleanup to brew Gauge toward Dragon\'s Breath.',
    specials: TYRIS,
    silhouettePose: 'leaning_chamber',
    persona: { style: 'setup', preferredRanges: [2, 4], aggression: 0.54, defensiveHabit: 0.48, signatureKeys: ['tyris_ember_bolt', 'tyris_flame_ward', 'tyris_magic_potion', 'tyris_dragons_breath'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card) {
      if (!player || !player.exceeded || !card || card.alwaysMiss) return {};
      if (card.type !== 'special' && card.type !== 'ultra') return {};
      if (!Array.isArray(player.boostsInPlay) || !player.boostsInPlay.some(b => b && (!b.ownerId || b.ownerId === player.id))) return {};
      return { pow: 1, spd: 1 };
    },
    *onStrikeCleanup(engine, player, _opponent, ctx = {}) {
      if (!player || player.life <= 0 || engine.gameOver) return;
      if (!ctx.wasStunned && Array.isArray(player.boostsInPlay) && player.boostsInPlay.some(b => b && (!b.ownerId || b.ownerId === player.id))) {
        engine.addTopDeckToGauge(player, 'Dragon Kindle');
      }
    },
    onExceed(engine, player, opponent) {
      engine.draw(player, 1);
      engine.retreatSelf(player, opponent, 1);
      return {};
    },
  },

  gilius: {
    key: 'gilius', name: 'Gilius Thunderhead', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: true, isCustom: true, normals: NORMALS,
    innateText: 'Innate — Your Special and Ultra Attacks have +1 GRD (and +1 ARM when defending). Whenever you are hit by an attack and not Stunned, your Special or Ultra Attack has +2 POW.',
    exceedText: 'Exceeded — When you Exceed, Close 2 and draw 1 card. Your Special and Ultra Attacks have +1 ARM and +1 GRD. Whenever you are hit by an attack and not Stunned, your Special or Ultra Attack has +3 POW.',
    blurb: 'Stubborn veteran dwarf wielding his double-headed battle-axe and snapping thunderbolts. Fortifies defending Specials and Ultras with Guard and answers every survived blow with brutal counter-swings.',
    specials: GILIUS,
    silhouettePose: 'grounded_guard',
    persona: { style: 'counter', preferredRanges: [1, 2], aggression: 0.48, defensiveHabit: 0.68, signatureKeys: ['gilius_battle_axe_cleave', 'gilius_storm_brace', 'gilius_thunder_bolt', 'gilius_thunderheads_wrath'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (!card || (card.type !== 'special' && card.type !== 'ultra')) return {};
      if (player && player.exceeded) return { arm: 1, grd: 1 };
      return info && info.initiator === false ? { arm: 1, grd: 1 } : { grd: 1 };
    },
    attackBeforeHook(ctx) {
      if (!ctx || !ctx.attacker || !ctx.attacker.strikeState || !ctx.attacker.strikeState.wasHit) return;
      if (!ctx.attackerCard || (ctx.attackerCard.type !== 'special' && ctx.attackerCard.type !== 'ultra') || ctx.attackerCard.alwaysMiss) return;
      const bonus = ctx.attacker.exceeded ? 3 : 2;
      ctx.powBonus = (ctx.powBonus || 0) + bonus;
      ctx.engine.logMsg(`${ctx.attacker.name} answers the hit (+${bonus} POW, ${ctx.attacker.exceeded ? "Thunderhead's Stand" : 'Dwarven Grit'})!`, 'buff', ctx.attacker.id);
    },
    onExceed(engine, player, opponent) {
      engine.closeSelf(player, opponent, 2);
      engine.draw(player, 1);
      return {};
    },
  },

  deathadder: {
    key: 'deathadder', name: 'Death Adder', exceedCost: 4, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: true, isCustom: true, normals: NORMALS,
    attackStatModsDynamicRange: true,
    innateText: 'Innate — Your Special and Ultra Attacks at Range 1 have Ignore Armor.',
    exceedText: 'Exceeded — When you Exceed, Pull 2 (without pulling past you) and draw 1 card. Your Special and Ultra Attacks at Range 1 have Ignore Armor and +2 POW.',
    blurb: 'Obsidian-armored conqueror wielding the stolen Golden Axe. Reels foes into Range 1 where Specials and Ultras shear straight through Armor before bringing down Wrath of the Golden Axe.',
    specials: DEATH_ADDER,
    silhouettePose: 'grounded_guard',
    persona: { style: 'grappler', preferredRanges: [1, 1], aggression: 0.68, defensiveHabit: 0.50, signatureKeys: ['deathadder_tyrants_choke_slam', 'deathadder_golden_axe_overhead', 'deathadder_golden_axe_shockwave', 'deathadder_wrath_of_the_golden_axe'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (!card || (card.type !== 'special' && card.type !== 'ultra') || card.alwaysMiss) return {};
      if (!info || info.dist !== 1) return {};
      return player && player.exceeded ? { ignoreArmor: true, pow: 2 } : { ignoreArmor: true };
    },
    onExceed(engine, player, opponent) {
      engine.pullTowardWithoutPassing(opponent, player, 2);
      engine.draw(player, 1);
      return {};
    },
  },

  // ============================================================
  // FINAL FIGHT (isFinalFight: true, isCustom: true, Core Rules)
  // ============================================================
  haggar: {
    key: 'haggar', name: 'Mike Haggar', exceedCost: 4, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: true, isCustom: true, normals: HAGGAR_NORMALS,
    attackStatModsDynamicRange: true,
    specialHitBonusMoveTowardEdge: 1,
    innateText: 'Innate — Your Special and Ultra Attacks at Range 1 have +1 ARM. When your Special or Ultra Attack hits and Pushes or Pulls the opponent, move them 1 additional space toward Space 1 or Space 9 if moving in that direction.',
    exceedText: 'Exceeded — When you Exceed, Push or Pull the opponent 2 spaces and draw 1 card. Your Special and Ultra Attacks at Range 1 have +1 ARM and (if the opponent is on Space 1 or Space 9) +2 POW and Ignore Armor. Corner-Herding applies.',
    blurb: 'Metro City’s suplexing mayor and iron-willed grappler. Herds foes into Spaces 1 and 9 for +1 bonus Push/Pull carry before unleashing armor-piercing corner-crushing slams once Exceeded.',
    specials: HAGGAR,
    silhouettePose: 'grounded_guard',
    persona: { style: 'grappler', preferredRanges: [1, 2], aggression: 0.72, defensiveHabit: 0.56, signatureKeys: ['haggar_double_lariat', 'haggar_giant_haggar_press', 'haggar_spinning_piledriver', 'haggar_final_haggar_buster'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (!card || (card.type !== 'special' && card.type !== 'ultra') || card.alwaysMiss) return {};
      if (!info || info.dist !== 1) return {};
      const out = { arm: 1 };
      if (player && player.exceeded && info.oppAtEdge) {
        out.pow = 2;
        out.ignoreArmor = true;
      }
      return out;
    },
    onExceed(engine, player, opponent, opts = {}) {
      engine.draw(player, 1);
      if (opts.deferExceedPushOrPull) {
        return { mayExceedPushOrPull: 2 };
      }
      if (opts.exceedMoveDir === 'pull') {
        engine.pullTowardWithoutPassing(opponent, player, 2);
      } else if (opts.exceedMoveDir === 'push') {
        engine.pushAway(opponent, player, 2);
      } else {
        // Default headless/AI: push toward nearest edge unless already at edge and pull improves positioning
        const atEdge = opponent && (opponent.pos === 0 || opponent.pos === 8);
        if (atEdge && opponent && Math.abs(player.pos - opponent.pos) >= 3) {
          engine.pullTowardWithoutPassing(opponent, player, 2);
        } else {
          engine.pushAway(opponent, player, 2);
        }
      }
      return {};
    },
  },

  cody: {
    key: 'cody', name: 'Cody Travers', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: true, isCustom: true, normals: NORMALS,
    innateText: 'Innate — Action (1 Force): Move 1 (may move past), then Strike. Special and Ultra Attacks made during that Strike have +1 POW.',
    exceedText: 'Exceeded — When you Exceed, you may Move up to 1 space and draw 1 card. Action (1 Force): Move up to 2 (may move past), then Strike. Special and Ultra Attacks made during that Strike have +2 POW.',
    blurb: 'Streetwise brawler who turns simple footwork into knockout momentum. Pays 1 Force to step in or back directly into a supercharged Criminal Upper or Ruffian Kick.',
    specials: CODY,
    silhouettePose: 'balanced_shoto',
    persona: { style: 'footsies', preferredRanges: [1, 3], aggression: 0.62, defensiveHabit: 0.50, signatureKeys: ['cody_criminal_upper', 'cody_ruffian_kick', 'cody_combat_knife', 'cody_final_destruction'] },
    preferredExceedReserveGauge: 2,
    actionForceCost: 1,
    action: {
      label: (player) => (player && player.exceeded ? 'Move 2, then Strike (+2 POW)' : 'Move 1, then Strike (+1 POW)'),
      needsDirection: true,
      directionPrompt: 'Street Footwork — Move, then Strike:',
      directionLabels: { advance: 'Advance', retreat: 'Retreat' },
      allowPassThrough: true,
      planning: { base: 0.45, exceededBonus: 0.25, triggersStrike: true },
      resolve(engine, player, opponent, direction) {
        const amt = (player && player.exceeded) ? 2 : 1;
        if (direction === 'retreat') engine.retreatSelf(player, opponent, amt);
        else engine.advanceSelf(player, opponent, amt, true);
        engine.logMsg(`${player.name} steps ${direction === 'retreat' ? 'back' : 'forward'} (${amt}, Street Footwork).`, 'move', player.id);
        return { triggersStrike: true };
      },
    },
    attackStatMods(player, card) {
      if (!player || !card || (card.type !== 'special' && card.type !== 'ultra') || card.alwaysMiss) return {};
      const fromAction = Boolean(player.turnState && player.turnState.actionStrikeThisTurn);
      if (!fromAction) return {};
      return player.exceeded ? { pow: 2 } : { pow: 1 };
    },
    onExceed(engine, player, opponent, opts = {}) {
      engine.draw(player, 1);
      if (opts.deferExceedMove) {
        return { mayExceedMove: 1 };
      }
      const dir = opts.exceedMoveDir;
      if (dir === 'advance') engine.advanceSelf(player, opponent, 1, true);
      else if (dir === 'retreat') engine.retreatSelf(player, opponent, 1);
      else if (dir !== 'stay') {
        if (Math.abs(player.pos - opponent.pos) > 2) engine.advanceSelf(player, opponent, 1, true);
      }
      return {};
    },
  },

  guy: {
    key: 'guy', name: 'Guy', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: true, isCustom: true, normals: GUY_NORMALS,
    innateText: 'Innate — Once per Turn, when you move past the opponent, draw 1 card.\nAction (1 Force): Advance 1 (you may move past).',
    exceedText: 'Exceeded — When you Exceed, Advance 2 (you may move past) and draw 1 card. Once per Turn, when you move past the opponent, draw 1 card; during a Strike, this attack also gains +1 POW.\nAction (1 Force): Advance 2 (you may move past).',
    blurb: 'Bushin-ryu ninja master of high-speed cross-ups. Darts straight through foes via his Action: Advance to set up pass-through Strikes that refill his hand and overwhelm slower guards.',
    specials: GUY,
    silhouettePose: 'rushdown_tilt',
    persona: { style: 'rushdown', preferredRanges: [1, 2], aggression: 0.78, defensiveHabit: 0.36, signatureKeys: ['guy_bushin_flip', 'guy_bushin_izuna_otoshi', 'guy_tornado_sweep', 'guy_bushin_hasoken'] },
    preferredExceedReserveGauge: 2,
    actionForceCost: 1,
    action: {
      label: (player) => (player && player.exceeded ? 'Advance 2' : 'Advance 1'),
      needsDirection: false,
      allowPassThrough: true,
      resolve(engine, player, opponent) {
        const amt = (player && player.exceeded) ? 2 : 1;
        engine.advanceSelf(player, opponent, amt, true);
        engine.logMsg(`${player.name} darts forward (${amt}, Bushin Ninjutsu).`, 'move', player.id);
        return { mayStrike: false };
      },
      planning: { base: 0.35, exceededBonus: 0.25 },
    },
    onPassThroughOpponent(engine, mover) {
      if (mover && mover.turnState && !mover.turnState.guyPassThroughTriggered) {
        mover.turnState.guyPassThroughTriggered = true;
        engine.draw(mover, 1);
        engine.logMsg(`${mover.name} draws 1 card (Bushin Ninjutsu pass-through)!`, 'draw', mover.id);
      }
      if (mover && mover.exceeded && mover._inStrike && mover.strikeState) {
        mover.strikeState.guyExceedPassThroughPow = 1;
      }
    },
    onExceed(engine, player, opponent) {
      engine.advanceSelf(player, opponent, 2, true);
      engine.draw(player, 1);
      return {};
    },
  },

  maki: {
    key: 'maki', name: 'Maki Genryusai', exceedCost: 2, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: true, isCustom: true, normals: MAKI_NORMALS,
    innateText: 'Innate — After a Strike in which you moved (Advance or Retreat), you may Retreat 1.',
    exceedText: 'Exceeded — When you Exceed, you may Retreat up to 2 spaces and draw 1 card. When you initiate a Special or Ultra Attack at Range 2-3, it has +1 POW and +1 SPD. After a Strike in which you moved, you may Retreat 1.',
    blurb: 'Hit-and-run Bushin tonfa prodigy with a fast 2-Gauge Exceed. Punishes stiff openings at blazing Speed before slipping backward with Shadow Step retreats.',
    specials: MAKI,
    silhouettePose: 'rushdown_tilt',
    persona: { style: 'mixup', preferredRanges: [1, 3], aggression: 0.72, defensiveHabit: 0.40, signatureKeys: ['maki_genko', 'maki_reppukyaku', 'maki_hassoukyaku', 'maki_ajaratengu'] },
    preferredExceedReserveGauge: 1,
    attackStatMods(player, card, info = {}) {
      if (!player || !player.exceeded || !card || card.alwaysMiss) return {};
      if (!info || info.initiator === false) return {};
      if (card.type !== 'special' && card.type !== 'ultra') return {};
      if (info.dist == null || info.dist < 2 || info.dist > 3) return {};
      return { pow: 1, spd: 1 };
    },
    *attackAfterHook(ctx) {
      if (!ctx || !ctx.attacker || !ctx.attacker.strikeState || !ctx.attacker.strikeState.movedThisStrike) return;
      if (ctx.attacker.life <= 0 || ctx.defender.life <= 0 || ctx.engine.gameOver) return;
      const dist = ctx.engine.range(ctx.attacker, ctx.defender);
      const wantsRetreat = yield {
        type: 'optional_retreat',
        playerId: ctx.attacker.id,
        cardName: 'Maki Genryusai (Shadow Step)',
        cardKey: ctx.attackerCard ? ctx.attackerCard.key : null,
        amount: 1,
        timing: 'after',
        dist,
      };
      if (wantsRetreat) {
        ctx.engine.retreatSelf(ctx.attacker, ctx.defender, 1);
        ctx.engine.logMsg(`${ctx.attacker.name} Retreats 1 (Shadow Step).`, 'move', ctx.attacker.id);
      }
    },
    onExceed(engine, player, opponent, opts = {}) {
      engine.draw(player, 1);
      if (opts.deferExceedRetreat) {
        return { mayExceedRetreat: 2 };
      }
      const steps = opts.exceedRetreatSteps != null ? Math.max(0, Math.min(2, opts.exceedRetreatSteps | 0)) : 2;
      if (steps > 0) engine.retreatSelf(player, opponent, steps);
      return {};
    },
  },

  poison: {
    key: 'poison', name: 'Poison', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: true, isCustom: true, normals: POISON_NORMALS,
    innateText: 'Innate — When you initiate a Special or Ultra Attack at Range 2-4, it has +1 SPD.',
    exceedText: 'Exceeded — When you Exceed, Push 1, Retreat 1, and draw 1 card. When you initiate a Special or Ultra Attack at Range 2-4, it has +1 POW and +1 SPD. When you set an attack, you may spend 1 Force to increase or decrease its Minimum or Maximum Range by 1 (min 1).',
    blurb: 'Crowd-controlling whip zoner from Metro City. Controls the Range 2–4 midrange lane at high Speed, then spends 1 Force at set time in Exceed to warp attack Range bands on demand.',
    specials: POISON,
    silhouettePose: 'whip_coil',
    persona: { style: 'zoner', preferredRanges: [2, 4], aggression: 0.56, defensiveHabit: 0.50, signatureKeys: ['poison_whip_of_love', 'poison_love_me_tender', 'poison_shocking_heel', 'poison_kiss'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (!card || card.alwaysMiss || !info || info.initiator === false) return {};
      if (card.type !== 'special' && card.type !== 'ultra') return {};
      if (info.dist == null || info.dist < 2 || info.dist > 4) return {};
      return player && player.exceeded ? { pow: 1, spd: 1 } : { spd: 1 };
    },
    setTimeOption: {
      text: 'Spend 1 Force to shift Range ±1',
      cost: { force: 1 },
      available(_engine, player, card) {
        return !!(player && player.exceeded && card && !card.alwaysMiss && Array.isArray(card.range) && card.range.length === 2);
      },
      choices(_engine, _player, card) {
        if (!card || !Array.isArray(card.range) || card.range.length !== 2) return [];
        const [minR, maxR] = card.range;
        const out = [];
        if (minR > 1) out.push({ key: 'min_dec', label: `Min Range -1 (${minR - 1}~${maxR})`, deltaMin: -1, deltaMax: 0 });
        if (minR < maxR) out.push({ key: 'min_inc', label: `Min Range +1 (${minR + 1}~${maxR})`, deltaMin: 1, deltaMax: 0 });
        if (maxR > minR) out.push({ key: 'max_dec', label: `Max Range -1 (${minR}~${maxR - 1})`, deltaMin: 0, deltaMax: -1 });
        out.push({ key: 'max_inc', label: `Max Range +1 (${minR}~${maxR + 1})`, deltaMin: 0, deltaMax: 1 });
        return out;
      },
      apply(engine, player, opponent, card, choiceKey) {
        const range = card && Array.isArray(card.range) ? card.range : [1, 1];
        const dist = opponent && engine && typeof engine.range === 'function' ? engine.range(player, opponent) : 3;
        let pick = choiceKey;
        if (!pick) {
          if (dist < range[0] && range[0] > 1) pick = 'min_dec';
          else pick = 'max_inc';
        }
        if (pick === 'min_dec' && range[0] > 1) {
          player.strikeState.setOptionRangeMinBonus = (player.strikeState.setOptionRangeMinBonus || 0) - 1;
        } else if (pick === 'min_inc' && range[0] < range[1]) {
          player.strikeState.setOptionRangeMinBonus = (player.strikeState.setOptionRangeMinBonus || 0) + 1;
        } else if (pick === 'max_dec' && range[1] > range[0]) {
          player.strikeState.setOptionRangeBonus = (player.strikeState.setOptionRangeBonus || 0) - 1;
        } else {
          player.strikeState.setOptionRangeBonus = (player.strikeState.setOptionRangeBonus || 0) + 1;
        }
      },
    },
    onExceed(engine, player, opponent) {
      engine.pushAway(opponent, player, 1);
      engine.retreatSelf(player, opponent, 1);
      engine.draw(player, 1);
      return {};
    },
  },

  hugo: {
    key: 'hugo', name: 'Andore (Hugo)', exceedCost: 4, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: true, isCustom: true, normals: HUGO_NORMALS,
    attackStatModsDynamicRange: true,
    innateText: 'Innate — Your Special and Ultra Attacks at Range 1-2 have +1 ARM.',
    exceedText: 'Exceeded — When you Exceed, Close 2 and draw 1 card. Your Special and Ultra Attacks at Range 1-2 have +1 POW and +1 ARM.',
    blurb: 'Towering Metro City giant and immovable armored wall. Wades through light pokes inside Range 1–2 with stacked Armor and Guard before burying opponents with Gigas Breakers.',
    specials: HUGO,
    silhouettePose: 'heavy_armor',
    persona: { style: 'grappler', preferredRanges: [1, 2], aggression: 0.70, defensiveHabit: 0.62, signatureKeys: ['hugo_meat_squasher', 'hugo_moonsault_press', 'hugo_gigas_breaker', 'hugo_hammer_frenzy'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (!card || (card.type !== 'special' && card.type !== 'ultra') || card.alwaysMiss) return {};
      if (!info || info.dist == null || info.dist < 1 || info.dist > 2) return {};
      return player && player.exceeded ? { pow: 1, arm: 1 } : { arm: 1 };
    },
    onExceed(engine, player, opponent) {
      engine.closeSelf(player, opponent, 2);
      engine.draw(player, 1);
      return {};
    },
  },

  abigail: {
    key: 'abigail', name: 'Abigail', exceedCost: 4, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: true, isCustom: true, normals: ABIGAIL_NORMALS,
    innateText: 'Innate — While you have a Continuous Boost in play, your Special and Ultra Attacks have +2 POW and -1 SPD (min 0).',
    exceedText: 'Exceeded — When you Exceed, draw 1 card and Close 1. While you have a Continuous Boost in play, your Special and Ultra Attacks have +3 POW.',
    blurb: 'Revving engine brute with 7 Continuous Boosts and colossal armor stats. Idles slowly in Base mode (+2 POW / -1 SPD) until Overcharged Exceed sheds the Speed penalty for full-throttle mayhem.',
    specials: ABIGAIL,
    silhouettePose: 'heavy_armor',
    persona: { style: 'setup', preferredRanges: [1, 2], aggression: 0.76, defensiveHabit: 0.54, signatureKeys: ['abigail_nitro_charge', 'abigail_abigail_punch', 'abigail_abigail_smasher', 'abigail_metro_city_express'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card) {
      if (!player || !card || (card.type !== 'special' && card.type !== 'ultra') || card.alwaysMiss) return {};
      if (!Array.isArray(player.boostsInPlay) || player.boostsInPlay.length === 0) return {};
      if (player.exceeded) return { pow: 3 };
      const curSpd = card.spd || 0;
      return { pow: 2, spd: curSpd > 0 ? -1 : 0 };
    },
    onExceed(engine, player, opponent) {
      engine.draw(player, 1);
      engine.closeSelf(player, opponent, 1);
      return {};
    },
  },

  sodom: {
    key: 'sodom', name: 'Sodom', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: true, isCustom: true, normals: NORMALS,
    innateText: 'Innate — When you initiate a Special or Ultra Attack, it gains +1 SPD if at Range 2-3, or +1 POW if at Range 1.',
    exceedText: 'Exceeded — When you Exceed, you may Move up to 1 space and draw 1 card. When you initiate a Special or Ultra Attack, it gains +2 SPD if at Range 2-3, or +2 POW if at Range 1.',
    blurb: 'Katana-and-jitte Mad Gear sub-boss with dual spacing stances. Slices rapidly from Range 2–3 with boosted Speed, then shifts to Range 1 for heavy power-amped throws.',
    specials: SODOM,
    silhouettePose: 'katana_ias',
    persona: { style: 'footsies', preferredRanges: [1, 3], aggression: 0.64, defensiveHabit: 0.52, signatureKeys: ['sodom_jigoku_scrape', 'sodom_kouten_oki', 'sodom_daikyou_burning', 'sodom_tenchuu_satsu'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (!card || card.alwaysMiss || !info || info.initiator === false) return {};
      if (card.type !== 'special' && card.type !== 'ultra') return {};
      if (info.dist === 2 || info.dist === 3) return { spd: player && player.exceeded ? 2 : 1 };
      if (info.dist === 1) return { pow: player && player.exceeded ? 2 : 1 };
      return {};
    },
    onExceed(engine, player, opponent, opts = {}) {
      engine.draw(player, 1);
      if (opts.deferExceedMove) {
        return { mayExceedMove: 1 };
      }
      const dir = opts.exceedMoveDir;
      if (dir === 'advance') engine.advanceSelf(player, opponent, 1, true);
      else if (dir === 'retreat') engine.retreatSelf(player, opponent, 1);
      else if (dir !== 'stay') {
        const d = Math.abs(player.pos - opponent.pos);
        if (d > 3) engine.advanceSelf(player, opponent, 1, true);
      }
      return {};
    },
  },

  belger: {
    key: 'belger', name: 'Belger', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: true, isCustom: true, normals: BELGER_NORMALS,
    innateText: 'Innate — When you initiate a Special or Ultra Attack at Range 4 or greater, it has +1 POW.',
    exceedText: 'Exceeded — When you Exceed, Retreat 2 and draw 1 card. When you initiate a Special or Ultra Attack at Range 4 or greater, it has +1 POW and +1 SPD.',
    blurb: 'Mad Gear’s calculating penthouse mastermind armed with a long-range crossbow. Dominates Range 4–8 alleys with knockback bolts and bribed discards while keeping challengers outside Range 2.',
    specials: BELGER,
    silhouettePose: 'tall_cape',
    persona: { style: 'zoner', preferredRanges: [4, 7], aggression: 0.48, defensiveHabit: 0.60, signatureKeys: ['belger_repeating_crossbow', 'belger_tri_bolt_volley', 'belger_executive_retreat', 'belger_penthouse_escape'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (!card || card.alwaysMiss || !info || info.initiator === false) return {};
      if (card.type !== 'special' && card.type !== 'ultra') return {};
      if (info.dist == null || info.dist < 4) return {};
      return player && player.exceeded ? { pow: 1, spd: 1 } : { pow: 1 };
    },
    onExceed(engine, player, opponent) {
      engine.retreatSelf(player, opponent, 2);
      engine.draw(player, 1);
      return {};
    },
  },

  rolento: {
    key: 'rolento', name: 'Rolento', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: true, isCustom: true, normals: ROLENTO_NORMALS,
    usesMines: true,
    innateText: 'Innate — Whenever you play a Continuous Boost, place 1 Mine Token on the opponent\'s current Arena Space (max 2 non-blocking Mines on board). Whenever the opponent enters or ends a Strike on a Mine space, remove that Mine and the opponent loses 2 Life.',
    exceedText: 'Exceeded — When you Exceed, Retreat 2 and detonate all Mines (if any is within Range 1 of the opponent, deal 2 Life loss). Your Special and Ultra Attacks with Push or Pull have +1 POW. Mine placement applies.',
    blurb: 'Red Beret tactician who turns Metro City alleyways into minefields. Seeds Continuous Boosts to rig opponent tiles with 2-Life Mine explosions and corrals foes into detonations with Push/Pull wires.',
    specials: ROLENTO,
    silhouettePose: 'tall_cape',
    persona: { style: 'setup', preferredRanges: [2, 4], aggression: 0.60, defensiveHabit: 0.48, signatureKeys: ['rolento_patriot_circle', 'rolento_stinger', 'rolento_trick_landing_wire', 'rolento_steel_rain'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card) {
      if (!player || !player.exceeded || !card || card.alwaysMiss) return {};
      if (card.type !== 'special' && card.type !== 'ultra') return {};
      if (/\b(Push|Pull)\b/.test(card.text || '')) return { pow: 1 };
      return {};
    },
    onExceed(engine, player, opponent) {
      engine.retreatSelf(player, opponent, 2);
      if (typeof engine.detonateAllMines === 'function') {
        engine.detonateAllMines(player, opponent, "Rolento's Utopian Directive");
      }
      return {};
    },
  },

  // ============================================================
  // STREETS OF RAGE (isStreetsOfRage: true, isCustom: true)
  // ============================================================
  axel: {
    key: 'axel', name: 'Axel Stone', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: false, isStreetsOfRage: true, isCustom: true, normals: AXEL_NORMALS,
    actionStrikePowBonus: 1,
    innateText: 'Innate — Action: Advance 1, then Strike. After a Strike in which you hit with a Special or Ultra and took damage earlier in that Strike, gain 1 Life.',
    exceedText: 'Exceeded — When you Exceed, Close 2 and draw 1 card. Action: Advance 2, then Strike with +1 POW. After a Strike in which you hit with a Special or Ultra and took damage earlier in that Strike, gain 2 Life.',
    blurb: 'Former Wood Oak City detective and blazing blitz brawler. Chains Advance-into-Strike pressure while recovering Green Health whenever he trades through damage with a Special or Ultra.',
    specials: AXEL,
    silhouettePose: 'balanced_shoto',
    persona: { style: 'rushdown', preferredRanges: [1, 2], aggression: 0.80, defensiveHabit: 0.36, signatureKeys: ['axel_grand_upper', 'axel_dragon_smash', 'axel_dragon_wing', 'axel_grand_fire_upper'] },
    preferredExceedReserveGauge: 2,
    action: {
      label: (player) => (player && player.exceeded ? 'Advance 2, then Strike (+1 POW)' : 'Advance 1, then Strike'),
      alwaysStrikes: true,
      planning: { base: 0.35, closes: 1, alwaysStrikes: true, wantsOutOfRange: true, exceededBonus: 0.2, exceededPowBonus: 1 },
      resolve(engine, player, opponent) {
        const amt = (player && player.exceeded) ? 2 : 1;
        engine.advanceSelf(player, opponent, amt, true);
        engine.logMsg(`${player.name} lunges forward (${amt}, Blitz Strike).`, 'move', player.id);
        return { triggersStrike: true };
      },
    },
    *onAfterStrike(engine, player, _opponent, info) {
      if (info && info.hitWithSpecialOrUltra && (info.damageTaken || 0) > 0 && player.life > 0 && !engine.gameOver) {
        const healAmt = player.exceeded ? 2 : 1;
        engine.gainLife(player, healAmt, player.exceeded ? 'Grand Inferno recovery' : 'Blitz Green Health');
      }
    },
    onExceed(engine, player, opponent) {
      engine.closeSelf(player, opponent, 2);
      engine.draw(player, 1);
      return {};
    },
  },

  blaze: {
    key: 'blaze', name: 'Blaze Fielding', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: false, isStreetsOfRage: true, isCustom: true, normals: NORMALS,
    normalPushPullImmune: true,
    innateText: 'Innate — At set time when defending, you may spend {1} Force for +1 SPD and +1 GRD. Opponents\' Range 1 Attacks cannot Push or Pull you.',
    exceedText: 'Exceeded — When you Exceed, draw 1 card and Move up to 1 space. At set time when defending, you may spend {1} Force for +1 SPD and +2 GRD. Opponents\' Range 1 Attacks cannot Push or Pull you. After your Special or Ultra hits, you may Push 1 or Pull 1 (not past you).',
    blurb: 'Agile judo specialist built for neutral control and throw-breaks. Shrugs off Normal knockback, buys defensive Speed and Guard at set time, and repositions foes after every clean hit.',
    specials: BLAZE,
    silhouettePose: 'balanced_shoto',
    persona: { style: 'footsies', preferredRanges: [1, 3], aggression: 0.58, defensiveHabit: 0.54, signatureKeys: ['blaze_kikou_shou', 'blaze_embukyaku', 'blaze_judo_shoulder_throw', 'blaze_uranage_tempest'] },
    preferredExceedReserveGauge: 2,
    setTimeOption: {
      text: 'Spend 1 Force for +1 SPD & +1/+2 GRD (defending)',
      cost: { force: 1 },
      available(engine, player) {
        return !!(player && engine && engine.active !== player.id);
      },
      apply(engine, player) {
        const grdBonus = player.exceeded ? 2 : 1;
        const cur = player.strikeState.setOptionStatMods || {};
        player.strikeState.setOptionStatMods = {
          ...cur,
          spd: (cur.spd || 0) + 1,
          grd: (cur.grd || 0) + grdBonus,
        };
        engine.logMsg(`${player.name} readies Judo Throw-Tech (+1 SPD, +${grdBonus} GRD).`, 'buff', player.id);
      },
    },
    *attackHitHook(ctx) {
      if (!ctx || !ctx.attacker || !ctx.attacker.exceeded) return;
      const c = ctx.attackerCard;
      if (!c || (c.type !== 'special' && c.type !== 'ultra') || c.alwaysMiss) return;
      if (ctx.attacker.life <= 0 || ctx.defender.life <= 0 || ctx.engine.gameOver) return;
      const choice = yield {
        type: 'named_choice_effect',
        playerId: ctx.attacker.id,
        promptText: 'Kikou Mastery — Move opponent:',
        options: [
          { key: 'push', label: 'Push 1' },
          { key: 'pull', label: 'Pull 1' },
          { key: 'skip', label: 'Skip' },
        ],
      };
      if (choice === 'push') ctx.engine.pushAway(ctx.defender, ctx.attacker, 1);
      else if (choice === 'pull') ctx.engine.pullTowardWithoutPassing(ctx.defender, ctx.attacker, 1);
    },
    onExceed(engine, player, opponent, opts = {}) {
      engine.draw(player, 1);
      if (opts.deferExceedMove) return { mayExceedMove: 1 };
      const dir = opts.exceedMoveDir;
      if (dir === 'advance') engine.advanceSelf(player, opponent, 1, true);
      else if (dir === 'retreat') engine.retreatSelf(player, opponent, 1);
      else if (dir !== 'stay' && Math.abs(player.pos - opponent.pos) > 3) {
        engine.advanceSelf(player, opponent, 1, true);
      }
      return {};
    },
  },

  adam: {
    key: 'adam', name: 'Adam Hunter', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: false, isStreetsOfRage: true, isCustom: true, normals: ADAM_NORMALS,
    attackStatModsTracksOppMove: true,
    innateText: 'Innate — When you defend in a Strike, your Special and Ultra Attacks have +1 GRD. During a Strike, if the opponent moved earlier in that Strike, your Special and Ultra Attacks have +2 POW.',
    exceedText: 'Exceeded — When you Exceed, draw 1 card and Push 1. When you defend in a Strike, your Special and Ultra Attacks have +1 ARM and +1 GRD. During a Strike, if the opponent moved earlier in that Strike, your Special and Ultra Attacks have +2 POW and +2 GRD.',
    blurb: 'Disciplined veteran detective and textbook boxing counter-puncher. Absorbs lunging approaches behind heavy Guard and punishes any Before-movement with crushing +2 POW counters.',
    specials: ADAM,
    silhouettePose: 'grounded_guard',
    persona: { style: 'counter', preferredRanges: [1, 3], aggression: 0.48, defensiveHabit: 0.68, signatureKeys: ['adam_sword_upper', 'adam_chopper_overhead', 'adam_police_stance_guard', 'adam_absolute_justice'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (!card || (card.type !== 'special' && card.type !== 'ultra') || card.alwaysMiss) return {};
      const out = {};
      if (info && info.initiator === false) {
        out.grd = 1;
        if (player && player.exceeded) out.arm = 1;
      }
      if (info && info.oppMovedThisStrike) {
        out.pow = 2;
        if (player && player.exceeded) out.grd = (out.grd || 0) + 2;
      }
      return out;
    },
    onExceed(engine, player, opponent) {
      engine.draw(player, 1);
      engine.pushAway(opponent, player, 1);
      return {};
    },
  },

  maxthunder: {
    key: 'maxthunder', name: 'Max Thunder', exceedCost: 4, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: false, isStreetsOfRage: true, isCustom: true, normals: MAXTHUNDER_NORMALS,
    greenHealthBank: true,
    attackStatModsDynamicRange: true,
    innateText: 'Innate — Whenever you pay Life for your card or Boost effects, bank that amount as Green Health (max 4). When your Special or Ultra Attack hits at Range 1, heal all banked Green Health and you may Advance 1 past the opponent or Push 1. Whenever you are Stunned, lose all banked Green Health.',
    exceedText: 'Exceeded — When you Exceed, Close 2 and draw 1 card. Your Special and Ultra Attacks while at Range 1 have +1 POW and +1 ARM. Green Health remains active. After a Strike in which you took damage without being Stunned, Advance 1 and your next attack has +2 POW.',
    blurb: 'Powerhouse pro wrestler built around Green-Health momentum. Gambles his own Life bar to bull straight into Range 1, recovers it via vault-over slams, and snowballs trades in Iron Curtain.',
    specials: MAXTHUNDER,
    silhouettePose: 'heavy_armor',
    persona: { style: 'grappler', preferredRanges: [1, 2], aggression: 0.70, defensiveHabit: 0.54, signatureKeys: ['maxthunder_thunder_tackle', 'maxthunder_atomic_drop', 'maxthunder_german_suplex', 'maxthunder_max_overdrive'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (!player || !player.exceeded || !card || (card.type !== 'special' && card.type !== 'ultra') || card.alwaysMiss) return {};
      if (!info || info.dist !== 1) return {};
      return { pow: 1, arm: 1 };
    },
    *attackHitHook(ctx) {
      const atk = ctx.attacker;
      const def = ctx.defender;
      const c = ctx.attackerCard;
      if (!atk || !def || !c || (c.type !== 'special' && c.type !== 'ultra') || c.alwaysMiss) return;
      if (ctx.engine.attackRange(atk, def, c) !== 1) return;
      if ((atk.greenHealth || 0) > 0 && atk.life > 0 && !ctx.engine.gameOver) {
        const healAmt = atk.greenHealth;
        atk.greenHealth = 0;
        ctx.engine.gainLife(atk, healAmt, 'Green Health Momentum');
      }
      if (atk.life <= 0 || def.life <= 0 || ctx.engine.gameOver) return;
      const choice = yield {
        type: 'named_choice_effect',
        playerId: atk.id,
        promptText: 'Vault-Over Throw — Choose:',
        options: [
          { key: 'vault', label: 'Advance 1 past' },
          { key: 'push', label: 'Push 1' },
          { key: 'skip', label: 'Skip' },
        ],
      };
      if (choice === 'vault') ctx.engine.advanceSelf(atk, def, 1, true);
      else if (choice === 'push') ctx.engine.pushAway(def, atk, 1);
    },
    *onAfterStrike(engine, player, opponent, info) {
      if (player.exceeded && info && (info.damageTaken || 0) > 0 && !info.wasStunned && player.life > 0 && !engine.gameOver) {
        engine.advanceSelf(player, opponent, 1, true);
        if (player.turnState) {
          player.turnState.nextAttackPowBonus = (player.turnState.nextAttackPowBonus || 0) + 2;
        }
        engine.logMsg(`${player.name} activates Iron Curtain (Advance 1, next attack +2 POW)!`, 'buff', player.id);
      }
    },
    onExceed(engine, player, opponent) {
      engine.closeSelf(player, opponent, 2);
      engine.draw(player, 1);
      return {};
    },
  },

  skate: {
    key: 'skate', name: 'Eddie "Skate" Hunter', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: false, isStreetsOfRage: true, isCustom: true, normals: SKATE_NORMALS,
    attackStatModsTracksOppMove: true,
    innateText: 'Innate — Action (1 Force): Move up to 2 spaces (may move past). Whenever you move past the opponent during a Strike, your attack has +1 POW and +1 SPD.',
    exceedText: 'Exceeded — When you Exceed, Advance 2 (may move past) and draw 1 card. Action (1 Force): Move up to 2 spaces (may move past) and draw 1 card. Whenever you move past the opponent during a Strike, your attack has +2 POW and +1 SPD.',
    blurb: 'Blazing rollerblade trickster with unmatched 2-space directional mobility. Skates clean through defenders mid-Strike for +POW/+SPD cross-ups, though paper-thin Guard punishes misreads.',
    specials: SKATE,
    silhouettePose: 'rushdown_tilt',
    persona: { style: 'mixup', preferredRanges: [1, 2], aggression: 0.84, defensiveHabit: 0.26, signatureKeys: ['skate_inline_rush', 'skate_corkscrew_kick', 'skate_headbutt_mount', 'skate_ground_shaker'] },
    preferredExceedReserveGauge: 2,
    actionForceCost: 1,
    action: {
      label: (player) => (player && player.exceeded ? 'Move up to 2 & Draw 1' : 'Move up to 2'),
      needsDirection: true,
      directionPrompt: 'Rollerblade Blitz — Move up to 2:',
      directionLabels: { advance: 'Advance 2', retreat: 'Retreat 2' },
      allowPassThrough: true,
      planning: { base: 0.35, moveAmount: 2, exceededBonus: 0.25, exceededDraws: 1 },
      resolve(engine, player, opponent, direction) {
        if (direction === 'retreat') engine.retreatSelf(player, opponent, 2);
        else engine.advanceSelf(player, opponent, 2, true);
        if (player.exceeded) engine.draw(player, 1);
        engine.logMsg(`${player.name} skates ${direction === 'retreat' ? 'back' : 'forward'} up to 2.`, 'move', player.id);
        return { mayStrike: false };
      },
    },
    attackStatMods(player, card, info = {}) {
      if (!card || card.alwaysMiss) return {};
      const passed = !!(player && player.strikeState && player.strikeState.movedPastOpponent) || !!(info && info.movedPastOpponent);
      if (!passed) return {};
      return player && player.exceeded ? { pow: 2, spd: 1 } : { pow: 1, spd: 1 };
    },
    onExceed(engine, player, opponent) {
      engine.advanceSelf(player, opponent, 2, true);
      engine.draw(player, 1);
      return {};
    },
  },

  roo: {
    key: 'roo', name: 'Roo (Victy)', exceedCost: 2, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: false, isStreetsOfRage: true, isCustom: true, normals: ROO_NORMALS,
    attackStatModsTracksOppMove: true,
    innateText: 'Innate — At set time when initiating, you may spend {1} Force to Move 1 space before reveals. When you Wild Swing, your attack has +1 POW and +1 SPD.',
    exceedText: 'Exceeded — When you Exceed, draw 1 card and Move up to 2 spaces. At set time when initiating, you may spend {1} Force to Move 1 space before reveals. When you Wild Swing or moved past the opponent this Strike, your attack has +2 POW and +1 SPD.',
    blurb: 'Boxing kangaroo trickster with a fast 2-Gauge Exceed. Chains pre-reveal spacing feints, gap-range Spring Bounces, and deliberate Wild Swing gambles into unpredictable mixups.',
    specials: ROO,
    silhouettePose: 'rushdown_tilt',
    persona: { style: 'mixup', preferredRanges: [1, 3], aggression: 0.72, defensiveHabit: 0.34, signatureKeys: ['roo_rolling_kangaroo_kick', 'roo_spring_bounce', 'roo_pouch_fake_out', 'roo_marsupial_mania'] },
    preferredExceedReserveGauge: 1,
    setTimeOption: {
      text: 'Spend 1 Force to Move 1 before reveals (initiating)',
      cost: { force: 1 },
      available(engine, player) {
        return !!(player && engine && engine.active === player.id);
      },
      choices() {
        return [
          { key: 'advance', label: 'Advance 1' },
          { key: 'retreat', label: 'Retreat 1' },
        ];
      },
      apply(engine, player, opponent, _card, choiceKey) {
        if (choiceKey === 'retreat') engine.retreatSelf(player, opponent, 1);
        else engine.advanceSelf(player, opponent, 1, true);
        engine.logMsg(`${player.name} hops ${choiceKey === 'retreat' ? 'back' : 'in'} 1 (Marsupial Feint).`, 'move', player.id);
      },
    },
    attackStatMods(player, card, info = {}) {
      if (!card || card.alwaysMiss) return {};
      const fromWS = !!(info && info.fromWildSwing);
      const passed = !!(player && player.strikeState && player.strikeState.movedPastOpponent) || !!(info && info.movedPastOpponent);
      if (fromWS || (player && player.exceeded && passed)) {
        return player && player.exceeded ? { pow: 2, spd: 1 } : { pow: 1, spd: 1 };
      }
      return {};
    },
    onExceed(engine, player, opponent, opts = {}) {
      engine.draw(player, 1);
      if (opts.deferExceedMove) return { mayExceedMove: 2 };
      const dir = opts.exceedMoveDir;
      if (dir === 'retreat') engine.retreatSelf(player, opponent, 2);
      else engine.advanceSelf(player, opponent, 2, true);
      return {};
    },
  },

  ash: {
    key: 'ash', name: 'Ash', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: false, isStreetsOfRage: true, isCustom: true, normals: ASH_NORMALS,
    attackStatModsDynamicRange: true,
    innateText: 'Innate — Your Special and Ultra Attacks while at Range 1 have +1 POW, +1 SPD, and -1 GRD (min 0).',
    exceedText: 'Exceeded — When you Exceed, Close 2 and draw 1 card. Your Special and Ultra Attacks while at Range 1 have +2 POW, +1 SPD, and -1 GRD (min 0). After any Strike in which you missed or were Stunned, lose 1 Life.',
    blurb: 'Extreme point-blank glass cannon straight out of Bare Knuckle III. Nearly his entire kit fights at Range 1 with ferocious damage and Speed, risking self-burn and brittle Guard on every exchange.',
    specials: ASH,
    silhouettePose: 'rushdown_tilt',
    persona: { style: 'rushdown', preferredRanges: [1, 1], aggression: 0.90, defensiveHabit: 0.18, signatureKeys: ['ash_rushing_claw', 'ash_spinning_backhand', 'ash_overcharge_blitz', 'ash_forbidden_rush'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (!card || (card.type !== 'special' && card.type !== 'ultra') || card.alwaysMiss) return {};
      if (!info || info.dist !== 1) return {};
      const grdPen = (card.grd || 0) > 0 ? -1 : 0;
      if (player && player.exceeded) {
        return { pow: 2, spd: 1, grd: grdPen };
      }
      return { pow: 1, spd: 1, grd: grdPen };
    },
    *onAfterStrike(engine, player, _opponent, info) {
      if (player.exceeded && info && (!info.didHit || info.wasStunned) && player.life > 0 && !engine.gameOver) {
        engine.loseLife(player, 1, 'Forbidden Surge', { isSelfCost: true });
      }
    },
    onExceed(engine, player, opponent) {
      engine.closeSelf(player, opponent, 2);
      engine.draw(player, 1);
      return {};
    },
  },

  mrx: {
    key: 'mrx', name: 'Mr. X', exceedCost: 4, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: false, isStreetsOfRage: true, isCustom: true, normals: MRX_NORMALS,
    usesMooks: true,
    attackStatModsDynamicRange: true,
    innateText: 'Innate — Action: Place 1 Syndicate Mook token on an Arena Space within Range 2 of you (max 2 on board). When the opponent enters or is Pushed/Pulled onto a Mook, remove it and they discard 1 card (or lose 1 Life if empty).',
    exceedText: 'Exceeded — When you Exceed, discard all active Continuous Boosts in play and all Mooks; for each removed (up to 3), Close 2, draw 1 card, and you may Strike with +1 POW and +1 SPD per card removed. While Exceeded, your Special and Ultra Attacks at Range 1-4 gain +1 POW and +1 SPD.',
    blurb: 'Two-phase Syndicate boss: stalls behind Continuous Boost walls and disposable Mook traps early, then steps off the throne on Exceed to sacrifice his board for a lethal Tommy-gun burst turn.',
    specials: MRX,
    silhouettePose: 'tall_cape',
    persona: { style: 'setup', preferredRanges: [2, 6], aggression: 0.50, defensiveHabit: 0.56, signatureKeys: ['mrx_tommy_gun_burst', 'mrx_donovan_squad', 'mrx_signal_slide', 'mrx_syndicate_takedown'] },
    preferredExceedReserveGauge: 2,
    action: {
      label: 'Place Syndicate Mook (Range 2)',
      normalOnly: true,
      planning: { base: 0.32, wantsOutOfRange: true },
      resolve(engine, player, opponent) {
        const candidates = [];
        for (let s = 0; s < 9; s++) {
          if (Math.abs(s - player.pos) >= 1 && Math.abs(s - player.pos) <= 2 && s !== opponent.pos) {
            if (!Array.isArray(player.mooks) || !player.mooks.includes(s)) candidates.push(s);
          }
        }
        if (!candidates.length) return { mayStrike: false };
        candidates.sort((a, b) => Math.abs(a - opponent.pos) - Math.abs(b - opponent.pos));
        engine.placeMook(player, candidates[0], 'The Throne');
        return { mayStrike: false };
      },
    },
    attackStatMods(player, card, info = {}) {
      if (!player || !player.exceeded || !card || (card.type !== 'special' && card.type !== 'ultra') || card.alwaysMiss) return {};
      if (!info || info.dist == null || info.dist < 1 || info.dist > 4) return {};
      return { pow: 1, spd: 1 };
    },
    onExceed(engine, player, opponent) {
      let sacrificed = 0;
      for (const p of [player, opponent]) {
        if (Array.isArray(p.boostsInPlay) && p.boostsInPlay.length > 0) {
          while (p.boostsInPlay.length > 0) {
            const b = p.boostsInPlay.pop();
            if (b && b.card) p.discard.push(b.card);
            sacrificed += 1;
          }
        }
      }
      if (typeof engine.clearAllMooks === 'function') {
        sacrificed += engine.clearAllMooks(player);
      }
      const buff = Math.min(3, sacrificed);
      if (player.turnState && buff > 0) {
        player.turnState.mrxExceedBuffPowSpd = buff;
        engine.logMsg(`${player.name} steps Off the Throne (+${buff} POW, +${buff} SPD this turn)!`, 'buff', player.id);
      }
      engine.closeSelf(player, opponent, 2);
      engine.draw(player, 1);
      return { mayStrike: true };
    },
  },

  shiva: {
    key: 'shiva', name: 'Shiva', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: false, isStreetsOfRage: true, isCustom: true, normals: SHIVA_NORMALS,
    defendingSpeedWinBonus: true,
    innateText: 'Innate — When you defend in a Strike and your revealed Speed is strictly greater than the opponent\'s, your Special or Ultra Attack has +2 POW and Hit: Gain Advantage.',
    exceedText: 'Exceeded — When you Exceed, draw 1 card and Close 1. While you defend in a Strike, your Special and Ultra Attacks have +1 SPD and +1 GRD, and if your revealed Speed strictly beats the opponent\'s, they also gain +2 POW and Hit: Gain Advantage.',
    blurb: 'Disciplined martial-arts grandmaster who turns defensive Speed reads into devastating counter-strikes. Outspeeding an attacker triggers +2 POW and steals Advantage.',
    specials: SHIVA,
    silhouettePose: 'balanced_shoto',
    persona: { style: 'counter', preferredRanges: [1, 2], aggression: 0.56, defensiveHabit: 0.64, signatureKeys: ['shiva_final_crash', 'shiva_atemi_parry', 'shiva_spirit_palm', 'shiva_senretsu_spirit_dance'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (!player || !player.exceeded || !card || (card.type !== 'special' && card.type !== 'ultra') || card.alwaysMiss) return {};
      if (!info || info.initiator !== false) return {};
      return { spd: 1, grd: 1 };
    },
    onExceed(engine, player, opponent) {
      engine.draw(player, 1);
      engine.closeSelf(player, opponent, 1);
      return {};
    },
  },

  nora: {
    key: 'nora', name: 'Nora', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: false, isStreetsOfRage: true, isCustom: true, normals: NORA_NORMALS,
    usesGalsias: true,
    attackStatModsDynamicRange: true,
    innateText: 'Innate — Action: Place 1 Galsia within Range 1-3 of you, or upgrade 1 Galsia to Galsiaaaaa! and draw 1 card.',
    exceedText: 'Exceeded — When you Exceed, Push 2, place 1 Galsia adjacent to the opponent (or upgrade 1 to Galsiaaaaa!), and draw 1 card. Action: Place 1 Galsiaaaaa! within Range 1-4 of you, or upgrade all Galsias to Galsiaaaaa! and draw 1 card.',
    blurb: 'Cargo Ship whip dominatrix from SoR 4. Summons Galsia tokens to harass approaches, whips them into Super-Armored Galsiaaaaa! thugs, and punishes dives from Range 2-5.',
    specials: NORA,
    silhouettePose: 'whip_coil',
    persona: { style: 'setup', preferredRanges: [2, 4], aggression: 0.50, defensiveHabit: 0.56, signatureKeys: ['nora_electric_lash', 'nora_leather_snare', 'nora_galsia_ambush', 'nora_galsiaaaaa_riot'] },
    preferredExceedReserveGauge: 2,
    action: {
      label: (player) => (player && player.exceeded ? 'Place Galsiaaaaa! (Range 1-4) or Upgrade All + Draw 1' : 'Place Galsia (Range 1-3) or Upgrade + Draw 1'),
      needsGalsiaAction: true,
      planning: { base: 0.42, wantsOutOfRange: true },
      resolve(engine, player, opponent, arg) {
        if (arg === 'upgrade') {
          const count = player.exceeded ? 2 : 1;
          const up = engine.upgradeGalsia(player, count, player.exceeded ? 'Nora Exceed Action' : 'Nora Action');
          if (up > 0) engine.draw(player, 1);
          return { mayStrike: false };
        }
        const maxR = player.exceeded ? 4 : 3;
        const valid = engine.getValidGalsiaSpaces(player, opponent, 1, maxR);
        let sp = (typeof arg === 'number' && valid.includes(arg)) ? arg : null;
        if (sp == null && valid.length > 0) {
          valid.sort((a, b) => Math.abs(a - opponent.pos) - Math.abs(b - opponent.pos));
          sp = valid[0];
        }
        if (sp != null) {
          engine.placeGalsia(player, sp, !!player.exceeded, player.exceeded ? 'Nora Exceed Action' : 'Nora Action');
        } else if (Array.isArray(player.galsias) && player.galsias.some(g => !g.buffed)) {
          engine.upgradeGalsia(player, player.exceeded ? 2 : 1, 'Nora Action');
          engine.draw(player, 1);
        }
        return { mayStrike: false };
      },
    },
    attackStatMods(player, card, info = {}) {
      if (!player || !card || card.alwaysMiss) return {};
      const oppPos = info && info.oppPos != null ? info.oppPos : (info && info.opponent ? info.opponent.pos : null);
      if (oppPos == null || !Array.isArray(player.galsias) || player.galsias.length === 0) return {};
      let nearNormal = false;
      let nearBuffed = false;
      for (let i = 0; i < player.galsias.length; i++) {
        const g = player.galsias[i];
        if (Math.abs(g.pos - oppPos) <= 1) {
          if (g.buffed) nearBuffed = true;
          else nearNormal = true;
        }
      }
      if (nearBuffed) return { pow: 1, spd: 1 };
      if (nearNormal) return { pow: 1 };
      return {};
    },
    *onStrikeCleanup(engine, player, opponent, info) {
      if (info && info.wasStunned && player.life > 0 && !engine.gameOver) {
        engine.removeOneGalsia(player, opponent, 'Stunned');
      }
    },
    onExceed(engine, player, opponent) {
      engine.pushAway(opponent, player, 2);
      const dir = player.pos < opponent.pos ? -1 : 1;
      const cands = [opponent.pos + dir, opponent.pos - dir]
        .filter(s => s >= 0 && s < 9 && s !== opponent.pos && (!Array.isArray(player.galsias) || !player.galsias.some(g => g.pos === s)));
      if (cands.length > 0 && (!Array.isArray(player.galsias) || player.galsias.length < 2)) {
        engine.placeGalsia(player, cands[0], false, 'Nora Exceed');
      } else {
        const up = engine.upgradeGalsia(player, 1, 'Nora Exceed');
        if (up === 0 && cands.length > 0) engine.placeGalsia(player, cands[0], false, 'Nora Exceed');
      }
      engine.draw(player, 1);
      return {};
    },
  },

  jet: {
    key: 'jet', name: 'Jet', exceedCost: 3, isStreetFighter: false, isMortalKombat: false, isGoldenAxe: false, isFinalFight: false, isStreetsOfRage: true, isCustom: true, normals: JET_NORMALS,
    exceedCornerVault: true,
    attackStatModsTracksOppMove: true,
    innateText: 'Innate — Whenever you Retreat during a Strike, gain +1 ARM and +1 GRD for that Strike.',
    exceedText: 'Exceeded — When you Exceed, Retreat 2 and draw 1 card. Your Special and Ultra Attacks have +1 SPD. Whenever you Retreat during a Strike, gain +1 ARM and +1 GRD for that Strike, and whenever you would Retreat while cornered (Space 1 or 9), Advance past the opponent 3 spaces instead.',
    blurb: 'Jetpack-armored pendulum zoner from SoR 2. Loops swooping dive-ins with Retreat escapes that harden his Armor and Guard mid-Strike and automatically vault out of either corner in Exceed.',
    specials: JET,
    silhouettePose: 'rushdown_tilt',
    persona: { style: 'zoner', preferredRanges: [3, 6], aggression: 0.56, defensiveHabit: 0.54, signatureKeys: ['jet_jet_swoop', 'jet_hover_tackle', 'jet_mach_divebomb', 'jet_supersonic_blitz'] },
    preferredExceedReserveGauge: 2,
    attackStatMods(player, card, info = {}) {
      if (!card || card.alwaysMiss) return {};
      const out = {};
      if (player && player.exceeded && (card.type === 'special' || card.type === 'ultra')) out.spd = 1;
      if ((player && player.strikeState && player.strikeState.retreatedThisStrike) || (info && info.retreatedThisStrike)) {
        out.arm = (out.arm || 0) + 1;
        out.grd = (out.grd || 0) + 1;
      }
      return out;
    },
    onExceed(engine, player, opponent) {
      engine.retreatSelf(player, opponent, 2);
      engine.draw(player, 1);
      return {};
    },
  },
}

// Every card definition (Normals + every character's Specials/Ultras), for lookups
// that need to resolve a card by key without caring which character owns it (e.g.
// naming a card for Block/Focus, or valuing an opponent's public continuous boosts).
// Deriving this from CHARACTERS means adding a new fighter here is enough — nothing
// else needs to separately list their cards.
function allCardDefs() {
  return [...NORMALS, ...GG_NORMALS, ...Object.values(CHARACTERS).flatMap(c => c.specials)];
}



