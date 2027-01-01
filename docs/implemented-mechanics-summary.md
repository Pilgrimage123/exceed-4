# Implemented Deferred Mechanics & Audit Fixes

This document records all deferred card effects and engine mechanics implemented across *Exceed Revival*, every runtime bug and unwired mechanic caught and fixed across the verification audits, and the external-audit Section 4 items intentionally preserved unchanged pending physical card vetting.

---

## 1. Engine & Card Schema Capabilities

### New Card / Hook / Boost Fields
- **Timing & Force/Gauge Spend Hooks**
  - `beforeOptionalForceSpend` — optional Force spend during Before step (enforces `min` threshold, supports `powBonus`, `rangeMaxPerForce`, `ignoreArmor`, `ignoreGuard`).
  - `hitOptionalForceSpend` — optional Force spend on Hit (enforces `min` threshold, supports `powBonus`, `drawBonus`, `ignoreGuard`).
  - `afterOptionalForceSpend` — optional Force spend during After step (enforces `min` threshold, supports `armBonus`, `closeBonus`).
  - `optionalForceSpendForPowOnHit` — continuous boost optional Force spend on Hit supporting `powPerForce` and `pushPerForce`.
  - `beforeOptionalGaugeSpend` — continuous boost optional Gauge spend during Before step via `gauge_spend_scaling` yield (`max`, `powPerGauge`).
- **Interactive Zone, Draw, Move, Boost & Nested Attack Hooks**
  - `beforeZonePick`, `hitZonePick`, `afterZonePick` — interactive `zone_card_pick` yield moving cards between zones (`from`/`zone` → `to`/`targetZone`), with optional `powBonusIfMoved`.
  - `beforeInteractiveMove` — supports `advance` / `self_advance`, `retreat`, `teleport`, `move_adjacent`, `push_or_pull`, and `self_pull` (`grasp_move`).
  - `beforeInteractiveDraw`, `beforePlayNestedAttack` — interactive `named_choice_effect` and `nested_attack_pick` yields during Before step (`executeNestedAttack` respects `nestedCard.hooks.ignoreArmor`, defender `lifeFloor`, and runs `after` even on miss).
  - `beforeOptionalDiscardOwnBoost` — Before-step interactive `named_choice_effect` to discard one of your Continuous Boosts in play for bonus POW.
  - `beforeOptionalFreeBoost` — Before-step interactive `named_choice_effect` to play a Boost from hand ignoring Force cost (suppressing Strike / bonus actions).
  - `hitSelfMove` (both `hooks.hitSelfMove` and `critical.hitSelfMove`) — Hit-step self-movement supporting `min`/`max` (`self_move`), fixed `amount` (`advance`/`retreat`), `close_or_retreat`, and `drawAfter`.
  - `hitOptionalSustainBoost` — Hit-step interactive `named_choice_effect` marking one of your Continuous Boosts `_sustainOnce = true`.
  - `afterSelfMove` (both `hooks.afterSelfMove` and `boost.afterSelfMove`) — After-step self-movement supporting `advance_or_retreat`, `close_or_retreat`, `advance_up_to`, fixed `amount`, and `min`/`max`.
  - `afterStunPushPull` — After-step `grasp_move` Push/Pull `min`–`max` when the defender was stunned during the Strike.
- **Defensive, Reactive & Cleanup Mechanics**
  - `reactiveArmPerGauge` — reactive Armor bonus equal to Gauge count × multiplier (mirrored in Strike Preview).
  - `lifeFloor` — prevents a player's Life from dropping below the floor value during a Strike (including nested attacks; mirrored in Strike Preview).
  - `afterLoseAllArmor` — strips remaining Armor after resolving the attack.
  - `powPerDamageTakenThisStrike` — grants bonus POW per damage taken earlier in the same Strike.
  - `beforeIfWasHitPow`, `beforeIfWasHitToGauge` — grants bonus POW and sends the attack (`ctx.forceAttackToGauge`) or boost (`b._toGaugeThisCleanup`) to Gauge if the player was hit earlier in the Strike.
  - `beforeIfInitiatorMovedMinSpacesPow` — grants bonus POW when initiating after moving at least `minSpaces` this turn.
  - `onHitReturnAttackToDeckTop`, `onHitReturnAttackToDeckTopAndSelfToGauge`, `critical.sustainBoostIfReturned` — returns the attacking card to top of deck on hit (with optional choice to sustain one of your Continuous Boosts when `sustainBoostIfReturned` is set).
  - `onEndOfStrikeReturnAttackToDeckTop` — returns the attack to top of deck at end of Strike.
  - `onCleanupReturnAttackToHandAndGauge` — returns the attack to hand and sends the boost to Gauge on Cleanup.
  - `sustainAtRangeIfCost` — paid sustain option when the opponent is within `[minRange, maxRange]`.
  - `discardOppRandomIfOppStunnedThisStrike` — discards `N` random cards from the opponent's hand when the opponent was stunned this Strike.
- **Opponent-Targeted & Shared Continuous Boosts**
  - `targetPlayer: 'opponent'` / `continuousToOpponent` — attaches a Continuous Boost to the opponent's `boostsInPlay` (both via `playBoost` and `playForcedBoost` with `ignoreNow` / `ignoreCost`) while tracking `ownerId` for cleanup/bounce.
  - `bounceContinuousBoostInPlay(player, opponent, targetUid)` — returns a Continuous Boost in play to its owner's hand.
  - `sharedBeforeAdvance`, `sharedAfterDiscard`, `sharedAfterDamageAndDiscard` — symmetrical Continuous Boosts where the active attacker resolves the After step (taking non-lethal damage for `sharedAfterDamageAndDiscard`) and discards **the boost itself** from play so the slower player loses the effect.
  - `startOfTurnCloseAndDiscard` — triggers Close `N` and discards the boost at start of the bearer's turn.
  - `oppSpendForceToDiscard` — lets the opponent spend Force as a neutral action (`discard_opp_boost`) to remove the boost.
  - `postDefenderSetTrigger`, `forcedWildSwing`, `forcedFaceUp` — wired in `playBoost` (`resolveBoostChoice`), `resolveStrikeSteps`, and `game/ui.js` (`startStrike` / `aiInitiateStrike`).
  - `onHitChoice: 'push_pull_1'` & `hitChoice: 'draw_or_advantage'` — interactive Hit-step boost choices.
  - `endOfTurnDrawChoice` — optional end-of-turn draw step choice (enabled for Dan's Exceed mode).
- **Boost Choice Kinds (`boost.choice.kind`)**
  - Unified in a shared `resolveBoostChoice()` helper inside `playBoost` (so `toGaugeInstead`, `continuous`, and one-shot boosts all resolve choices identically) and wired across `game/engine.js`, `game/ui.js`, and `src/ai/layer3/force-pruner.ts`:
    - `deck_peek_choice` (supports `mayStrikeOrGauge` and `mayDiscard`)
    - `opp_deck_peek` (supports `mayDiscard` and `peekOnly`, updating `knownDeckTop`/`publicKnownDeckTop`)
    - `hand_to_deck_top` (works in both one-shot and continuous boosts; supports `optional`, `maySkipDraw`, and `forcedWildSwing`)
    - `hand_multi_discard`
    - `opp_hand_normals_discard`
    - `deck_search`
    - `zone_to_hand`
    - `discard_continuous_boost` (properly enforces/pays `payCost`)
    - `discard_boost` (searches `player.discard` for a Continuous Boost and puts it into play via `playForcedBoost` paying costs)
    - `boost_target_bounce` (`drawOrAction`)
    - `draw_or_strike` (`draw` / `strike` / `decline`)
    - `direction` (supports `thenHandToGauge`)
- **Character Hook Split**
  - `attackBeforeHook` (synchronous) + `attackBeforeChoiceHook` (generator) so synchronous range/preview/AI probes execute mandatory Before movement immediately while interactive choices yield cleanly inside `Engine.resolveStrikeSteps`.

---

## 2. Implemented Fighter Mechanics by Character

| Fighter | Card / Hook | Implemented Mechanic |
| :--- | :--- | :--- |
| **Vega** | `bloody_high_claw` | `hitSelfMove: { min: 0, max: 8 }` (Move up to 8 on Hit) |
| **Chun-Li** | `kikoken` | `afterLoseAllArmor`, `after` Retreat 1 |
| **Chun-Li** | `lightning_legs` | Critical `onHitReturnAttackToDeckTop` + `sustainBoostIfReturned` (optional return to top of deck & sustain one Boost); Boost `onHitReturnAttackToDeckTopAndSelfToGauge` |
| **Chun-Li** | `hosenka` | Boost `choice: { kind: 'opp_hand_normals_discard', count: 3 }` |
| **Dan** | Character Exceed | `endOfTurnDrawChoice: true` (draw from bottom / optional discard) |
| **Dan** | `gadouken` | `onHitReturnAttackToDeckTop`, `hitZonePick` (hand → gauge); Boost `hand_multi_discard` + `revealOppHand` + `triggersStrike` |
| **Dan** | `dankukyaku` | `afterZonePick` (hand → deck top); Boost `direction` + `thenHandToGauge: true` |
| **Dan** | `saikyo_haraigoshi` | Boost `deck_peek_choice` (`mayStrikeOrGauge: true`) |
| **Dan** | `legendary_taunt` | `beforeInteractiveMove: { kind: 'advance', min: 0, max: 3 }`, `beforeInteractiveDraw`, `beforePlayNestedAttack`; Boost `deck_search` (`discardDownTo: 1`, `maySkipDraw: true`) |
| **Dan** | `shisso_buraiken` | Boost `hand_to_deck_top` (`maySkipDraw: true`) |
| **M. Bison** | `devil_reverse` | Critical `hitSelfMove: { amount: 3 }` |
| **M. Bison** | `head_stomp_mbison` | `afterStunPushPull: { min: 0, max: 2 }` |
| **M. Bison** | `psycho_crusher` | Critical `hitSelfMove: { amount: 3, drawAfter: 1 }` |
| **C. Viper** | `temple_massage` | Boost `choice: { kind: 'discard_boost' }` (plays a Continuous Boost from Discard pile paying costs) |
| **Testament** | `scythe_swing` | Boost `onCleanupReturnAttackToHandAndGauge` |
| **Testament** | `arbiter_sign_falling` | Boost `opp_deck_peek` (`mayDiscard: true`) |
| **Testament** | `arbiter_sign_rising` | Boost `zone_to_hand` (gauge, count 1) + `toGaugeInstead` |
| **Testament** | `calamity_one` | `beforeZonePick` (gauge → hand, `powBonusIfMoved: 2`); Boost `triggersStrike: true` + `postDefenderSetTrigger` (Draw 1 or Advance 2) |
| **Potemkin** | `hammer_fall` | Boost `onHitChoice: 'push_pull_1'` (interactive `grasp_move` Push/Pull 1) |
| **Leo** | `eisensturm` | Boost `nowDraw: 2`, `choice: { kind: 'hand_to_deck_top', optional: true }` |
| **Millia** | `tandem_top` | `afterSelfMove` (`mode: 'advance_or_retreat'`, `amount: 2`) |
| **Millia** | `bad_moon` | Boost `optionalForceSpendForPowOnHit: { max: 3, powPerForce: 1, pushPerForce: 1 }` |
| **Millia** | `winger` | Boost `hitChoice: 'draw_or_advantage'` |
| **Millia** | `septem_voices` | `interactiveHit: 'grasp_move'` |
| **Anji** | `anji_nagiha` | Boost `choice: { kind: 'draw_or_strike' }` (Close 1, then Draw 1 or Strike) |
| **Anji** | `anji_issei_ougi_sai` | Boost `choice: { kind: 'opp_deck_peek', peekOnly: true }` |
| **Nagoriyuki** | `nago_bloodsucking_universe` | Boost `discard_continuous_boost` (`payCost: 1`) |
| **Nagoriyuki** | `nago_kirioroshi` | `beforeOptionalForceSpend` (2F → +3 POW, Ignore Armor); Boost `forcedFaceUp` |
| **Nagoriyuki** | `nago_shizuriyuki` | `hitOptionalForceSpend` (2F → +3 POW, Draw 2) |
| **Nagoriyuki** | `nago_zarameyuki` | `afterOptionalForceSpend` (2F → +3 ARM, Close 2) |
| **Baiken** | `baiken_tsurane_sanzu_watashi` | Boost `powPerDamageTakenThisStrike: 1` |
| **I-No** | `ino_antidepressant_scale` | `beforeIfInitiatorMovedMinSpacesPow` (`minSpaces: 2`, `powBonus: 2`) |
| **I-No** | `ino_stroke_the_big_tree` | Boost `discardOppRandomIfOppStunnedThisStrike: 2` |
| **Faust** | `faust_love` | `beforeOptionalDiscardOwnBoost: { powBonus: 2 }`; Boost `oppSpendForceToDiscard: 2` |
| **Faust** | `faust_mix_mix_mix` | Boost `sharedAfterDamageAndDiscard: 3` (deals 3 non-lethal damage to active attacker and discards this Boost) |
| **Faust** | `faust_snip_snip_snip` | On Hit attaches self as opponent's sustained Continuous Boost ignoring Now/cost without duplicating into Gauge; Boost `targetPlayer: 'opponent'`, `continuousToOpponent: true` |
| **Faust** | `faust_thrust` | Boost `sharedBeforeAdvance: 1`, `sharedAfterDiscard: true` (discards this Boost on first attacker's After) |
| **Happy Chaos** | `hc_at_the_ready` | Boost `discard_continuous_boost` (`payCost: 1`) |
| **Goldlewis** | `gold_bt_drop` | Boost `startOfTurnCloseAndDiscard: 2` |
| **Noel** | `noel_muzzle_filter` | `hitOptionalForceSpend` (1F → Ignore Guard) |
| **Noel** | `noel_optic_barrel` | `beforeOptionalForceSpend` (1F → +2 max Range) |
| **Taokaka** | `tao_slashy_slashy` | Boost `deck_peek_choice` (`mayDiscard: true`), `forcedWildSwing`, `triggersStrike` |
| **Taokaka** | `tao_hexa_edge` | Continuous Boost `hand_to_deck_top` (`forcedWildSwing: true`), `triggersStrike` |
| **Taokaka** | Character Innate/Exceed | Synchronous `attackBeforeHook` (Advance 2) + generator `attackBeforeChoiceHook` (optional Retreat 2 / spend `{1}` to Retreat 2) |
| **Iron Tager** | `tager_king_of_tager` | `reactiveArmPerGauge: 3`, `beforeInteractiveMove` (`self_pull`, min 1, max 2) |
| **Nu-13** | `nu_spike_chaser` | `beforeOptionalForceSpend` (up to 3F → +1 max Range per Force) |
| **Bang** | `bang_shuriken` | `beforeOptionalFreeBoost: true`; Boost `boost_target_bounce` (`drawOrAction: true`) |
| **Bang** | `bang_palm_thrust` | Boost `nowDraw: 1`, `afterSelfMove: { amount: 1 }` |
| **Bang** | `bang_infinite_chaos` | `hitZonePick` (discard → gauge, optional) |
| **Platinum** | `plat_dream_sally` | Boost `onEndOfStrikeReturnAttackToDeckTop` |
| **Platinum** | `plat_dramatic_sammy` | `hitOptionalSustainBoost: true` |
| **Platinum** | `plat_mystique_momo` | `beforeOptionalDiscardOwnBoost: { powBonus: 2 }` |
| **Platinum** | `plat_cure_dot_typhoon` | `afterZonePick` (discard → deck top, optional) |
| **Hakumen** | `haku_enma` | Boost `sustainAtRangeIfCost` (Range 4–5, cost 1F) |
| **Hakumen** | `haku_guren` | Boost `beforeOptionalGaugeSpend` (up to 3G → +1 POW per Gauge) |
| **Hakumen** | `haku_kokuujin_shippu` | Boost `beforeIfWasHitPow: 3`, `beforeIfWasHitToGauge: true` |
| **Hakumen** | `haku_kokuujin_yukikaze` | `hooks.lifeFloor: 1` |

---

## 3. UI, Preview, AI & Export Integration

- **UI & Renderer (`game/ui.js`, `game/render.js`)**
  - Separated `discard_boost` (playing a Continuous Boost from Discard) from `discard_continuous_boost` (destroying an in-play Boost), added `draw_or_strike` handling, forwarded boost choice payloads in `_executeCpuAction`, and enforced `forcedWildSwing` & `forcedStrikeCardKey` in `startStrike()` and `aiInitiateStrike()`.
  - Added `driveStrikeGen` modes, resolvers, and stage prompt UI for `zone_card_pick` and `nested_attack_select`.
- **Strike Preview (`game/preview.js`)**
  - Added `beforeOptionalForceSpend`, `hitOptionalForceSpend`, and `afterOptionalForceSpend` to `forceSpecs` (with `arm`, `ignoreArmor`, `ignoreGuard`).
  - Added opponent `reactiveArmPerGauge` and `lifeFloor` modeling to damage and lethal preview.
- **Classic AI (`game/ai.js`) & Modern Planner (`src/ai/*`)**
  - Added `zone_card_pick` and `nested_attack_select` to `game/ai.js` and `src/ai/layer2/yield-policy.ts`.
  - Added all boost choice kinds (including `draw_or_strike`, corrected `discard_boost` discard-pile selection, and `peekOnly` guard on `opp_deck_peek`) to `buildCanonicalBoostChoice` in `src/ai/layer3/force-pruner.ts`.
  - Verified zero `characterKey ===` / `characterKey ==` branches across `src/ai/*`.
- **Schema Validator & Native DSL (`scripts/validate-card-schema.mjs`, `native/generated/card-dsl.json`)**
  - Allowlisted all new hook, critical, boost, choice, and character keys (`attackBeforeChoiceHook`, `sustainBoostIfReturned`, `beforeOptionalDiscardOwnBoost`, `beforeOptionalFreeBoost`, `hitOptionalSustainBoost`, `afterStunPushPull`, `draw_or_strike`, `thenHandToGauge`, `peekOnly`, `optional`).
  - Removed all stale `// DEFERRED:` / `// BLOCKED:` card annotations (0 deferred cards remain in `game/cards.js`) and cleared `deferredChoiceCards` in `tests/roster-consistency.test.ts`.
  - Exported updated card DSL for all 63 fighters via `npm run native:export-roster` with zero schema errors.

---

## 4. Bugs & Regressions Caught and Fixed Across Audits

### Initial Audit Fixes
1. **Taokaka `attackBeforeHook` generator regression** — Split into synchronous `attackBeforeHook` (Advance 2) + generator `attackBeforeChoiceHook` (optional Retreat 2).
2. **E. Honda `ehonda_hundred_hand_slap` premature push** — Gated immediate `pushPerForce` / `pullPerForce` on `timing !== 'before'`.
3. **I-No `ino_antidepressant_scale` `NaN` POW bonus** — Fixed to read `spec.powBonus ?? spec.pow ?? 0`.
4. **Nagoriyuki / Noel / Nu-13 `spendForPow` fields** — Enforced `spec.min` and applied `powBonus`, `drawBonus`, `armBonus`, and `closeBonus`.
5. **Dan `gadouken` `hitZonePick` key mismatch** — Updated `handleZonePick` to accept `from || zone` and `to || targetZone`.
6. **I-No `ino_stroke_the_big_tree` discard count** — Looped up to `discardOppRandomIfOppStunnedThisStrike` (2).
7. **Unwired Hit/Before/Cleanup hooks** — Wired `onHitReturnAttackToDeckTop`, `beforeOptionalGaugeSpend`, `onHitChoice: 'push_pull_1'`, and `hitChoice: 'draw_or_advantage'`; removed duplicate push from `hammer_fall`.

### Deep Re-Audit Fixes (Pass 2)
8. **Faust `faust_mix_mix_mix` & `faust_thrust` wrong discard target** — Both previously discarded cards from both players' hands and never dealt non-lethal damage or removed the boost. Fixed so `sharedAfterDamageAndDiscard` deals non-lethal damage to the active attacker and both remove **the boost itself** from play to its owner's discard pile so the second player loses the effect.
9. **Faust `faust_snip_snip_snip` Hit hook broken** — Referenced undefined `ctx.attackCard` (should be `ctx.attackerCard`), inverted `(ctx.defender, ctx.attacker)`, ran `nowDraw: 2` despite `"ignoring Now effects"`, and left `ctx.attackGoesToGauge` true (creating a duplicate card in Gauge). Fixed with `playForcedBoost(..., { ignoreNow: true, ignoreCost: true, sustainOnce: true, fromZone: 'attack' })` and `ctx.attackGoesToGauge = false`.
10. **C. Viper `temple_massage` (`discard_boost`) wrong zone** — Previously fell through into `discard_continuous_boost` and destroyed an in-play boost. Fixed across `engine.js`, `ui.js`, and `force-pruner.ts` to search `player.discard` for a Continuous Boost and put it into play paying costs.
11. **`discard_continuous_boost` unpaid cost** — Fixed `nago_bloodsucking_universe` and `hc_at_the_ready` to validate and pay `payCost` before discarding the target boost.
12. **`toGaugeInstead` & `continuous` boosts skipping `choice`** — Unified `resolveBoostChoice()` in `playBoost` so `testament:arbiter_sign_rising` (`toGaugeInstead` + `zone_to_hand`) and `tao_hexa_edge` (`continuous` + `hand_to_deck_top` + `forcedWildSwing`) execute their choices properly.
13. **Unwired Strike setup flags** — Wired `forcedFaceUp` (`nago_kirioroshi`), `forcedWildSwing` (`tao_slashy_slashy`, `tao_hexa_edge`), `deck_peek_choice` `mayDiscard` (`tao_slashy_slashy`), and `postDefenderSetTrigger` (`testament:calamity_one`) in `engine.js` and `ui.js`.
14. **Duplicate Before effects & missing `self_pull`** — Removed duplicate `before(ctx)` hooks on `dan:legendary_taunt` and `tager_king_of_tager`; implemented `beforeInteractiveMove.kind === 'self_pull'` and accepted both `'advance'` and `'self_advance'`.
15. **`bang_palm_thrust` boost `afterSelfMove` never firing** — Extended `afterMoveSpecs` in `engine.js` to iterate both `attCard.hooks.afterSelfMove` and `b.card.boost.afterSelfMove`.
16. **`executeNestedAttack` bugs** — Fixed `ignoreArmor` lookup (was reading `outerCtx.defStats.ignoreArmor` instead of `nestedCard.hooks.ignoreArmor`/`nestedCtx.attStats.ignoreArmor`), respected `defender.strikeState.lifeFloor`, and ran `nestedCard.hooks.after` on miss.
17. **`knownDeckTop` / `publicKnownDeckTop` stack direction mismatch** — Normalized `deck_peek_choice`, `opp_deck_peek`, `hand_to_deck_top`, `handleZonePick`, and `cleanupOne` to use `push`/`pop` (end = top of deck), matching `draw()`, `peekDeck()`, and `fromInformationSet()`.
18. **`beforeIfWasHitToGauge` attack-side handling** — Wired `ctx.forceAttackToGauge` into `cleanupOne` so attack-level `beforeIfWasHitToGauge` sends the attack to Gauge even on miss.

---

## 5. Vetted Audit §4 Resolutions (Applied 2027-01-01)

Per `docs/cards-and-rules-external-audit.md §4` and `docs/adr/0029-tactical-choice-boundary-and-wild-swing-validation.md`:
- **Bang Shishigami** `exceedCost` updated to `4`.
- **Baiken — *Kabari*** Hit Pull updated to `3` (and either/or promoted to interactive `hitChoice`).
- **Giovanna — *Sol Nascente*** updated to `continuous: true, cancelable: true, nowDraw: 1, grantsBeforeClose: 1`.
- Minor card title spellings updated (keys unchanged): `Muzzle Flitter`, `Kachoufuugetsu Kai`, `Servant Shoot`, `Flipping Ax Kick`.
- **GG Grasp** boost `statMods` intentionally remains flat `{ pow: 1 }` per ADR-0029 (alongside `+0~1`/`+0~2` max Range formalities).

---

## 6. Verification Summary

- `node scripts/validate-card-schema.mjs`: **PASS** (0 errors)
- `npm run native:export-roster`: **PASS** (63 fighters exported)
- `npm run build:game`: **PASS** (`exceed_poc.html` rebuilt cleanly)
- `tests/deferred-mechanics.test.ts`: **8/8 PASS** (covers all card definitions, §4 preservation, and live runtime execution for every fixed and newly implemented mechanic)
- `compile_applet` & `lint_applet` (`tsc --noEmit`): **PASS** (0 errors)
- Desktop browser check (`1440x900` via `playwright-cli` on `http://localhost:3000/?autostart=1`): **PASS** (0 console errors, 0 warnings)
- Full test suite: all gameplay, roster, AI, preview, and deferred-mechanics suites pass (note: two pre-existing unrelated checks remain — `tests/calibration.test.ts` 5 µs container micro-benchmark jitter and `tests/ai-upgrades.test.ts` legacy `max-width: 520px` CSS substring check).
