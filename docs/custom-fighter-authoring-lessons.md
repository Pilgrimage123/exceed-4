# Custom Fighter Authoring — Pitfalls, Lessons Learned & Definition-of-Done

This document captures the engineering retrospective from auditing and fixing **Blanka** and **Dhalsim** — and then broadening those same consistency checks across all **43 fighters** in *Exceed Revival* (`game/cards.js`, `game/engine.js`, `game/ui.js`, `game/render.js`, `game/preview.js`, `game/ai.js`, and `src/ai/`).

---

## 1. Executive Summary

Adding custom fighters in *Exceed Revival* is governed by **[ADR-0018](./adr/0018-custom-fighter-cross-layer-contract.md)** and touches **six active layers** that must stay in lockstep (frozen **Classic JS** `game/ai.js` is exempt from new feature parity per ADR-0018, with crash/illegal-action safety only; see also [`docs/custom-fighter-wr-watchlist.md`](./custom-fighter-wr-watchlist.md) for win-rate re-benchmarking after mechanic/AI fixes):
1. **Card Catalog (`game/cards.js`)**: stats, hooks, Critical definitions, Boost definitions, and UI-facing text (canonical JS hooks on the Rules Oracle).
2. **Rules Oracle (`game/engine.js`)**: neutral actions, Boost resolution, Strike phases, and headless `runGame` simulation.
3. **Human UI & Renderer (`game/ui.js`, `game/render.js`)**: card tiles, Critical boxes, Boost/mid-strike prompts, and `charActionLabel()`.
4. **Strike Preview (`game/preview.js`)**: range/damage/Critical projection from the active player's `Information Set`.
5. **Modern Planner (`src/ai/layer1..3`)**: `BoostModifiers`, Layer 1 belief updates, Layer 2 yield policy & CFR+, and Layer 3 `force-pruner.ts` / `neutral-evaluator.ts` / `policy.ts` macro enumeration and execution.
6. **Build & Test Gates (`scripts/validate-card-schema.mjs`, `tests/`)**: strict schema/cross-field validation and dynamic roster consistency coverage. (Missing **Locale Overlay** entries emit non-blocking warnings and fall back to canonical English.)

When Blanka and Dhalsim were authored, several mechanics worked in isolation in unit tests while silently breaking in live UI play, headless `runGame`, Strike Preview, or AI evaluation. Broadening those checks across all 43 fighters uncovered identical latent bugs on older fighters (`bang`, `sagat`, `leo`, `akuma`, `anji`, `zato1`, `nagoriyuki`, `axl`).

---

## 2. Major Pitfalls (And How We Fixed Them)

### Pitfall 1: `boost.resolve(ctx)` Reading Unpopulated `ctx.*` Fields & `toGaugeInstead` Dropping Flags
- **What Happened**:
  - Four Blanka/Dhalsim Boosts (`Backstep Roll`, `Jungle Stalker`, `Yoga Float`, `Yoga Illusion`) read `ctx.extra.advanceSteps`, `ctx.extra.moveDirection`, or `ctx.extra.teleportSpace`, but `Engine.playBoost` built `ctx` with explicit properties and never attached `ctx.extra`, `ctx.advanceSteps`, or `ctx.teleportSpace`. Every player and AI choice was silently ignored.
  - Across the rest of the roster, `Engine.playBoost`'s `if (card.boost.toGaugeInstead)` branch never read `bonusAction`, `triggersStrike`, or `mayTriggerStrike`, silently dropping "Take another action" on `leo:gravierte_würde` and `akuma:goshoryuken`.
- **What We Learned to Do**:
  - Always read boost choice fields directly from `ctx` (`ctx.advanceSteps`, `ctx.moveDirection`, `ctx.teleportSpace`, etc.) and populate them explicitly in `Engine.playBoost`.
  - Ensure every branch of `Engine.playBoost` (`toGaugeInstead`, `continuous`, and one-shot) propagates `bonusAction`, `triggersStrike`, and `mayTriggerStrike`.
- **What to Avoid Next Time**:
  - Never invent `ctx.extra.*` properties inside `game/cards.js` without verifying `Engine.playBoost` sets them (now enforced by `tests/roster-consistency.test.ts`).

### Pitfall 2: Card Text & `criticalText` Formatting Drift
- **What Happened**:
  - Blanka and Dhalsim embedded `Critical: ...` inside `text` instead of `criticalText` (alongside 32 other cards across the roster). As a result, `render.js` omitted the Critical box and Critical prompt modal, and `fighter-preview.js` counted `0` Critical cards.
  - Flavor names were placed inside `boostText` (`Coward Crouch — ...`) and `innateText`/`exceedText` (`Surprise Hop (Action): Spend 1 Force: ...`), breaking `charActionLabel()` in `render.js`.
  - `sagat:tiger_knee` had `criticalText` with no `critical` object on the card, causing `preview.js` and Classic AI to report it as having no Critical effect.
- **What We Learned to Do**:
  - Standardized the entire 43-fighter catalog on Expanded SF/GG formatting: `criticalText` separate from `text`, `[+]` prefix on continuous `boostText`, abbreviated stat modifiers (`POW`, `SPD`, `ARM`, `GRD`, `RNG`), `{N}` Force costs, and `{N} Action:` wording.
  - Added `critical: { inlineEffect: true }` on `sagat:tiger_knee`.
- **What to Avoid Next Time**:
  - Never embed `Critical:` inside `text` or put flavor names in `boostText`/`innateText`/`exceedText` (now enforced at build time by `scripts/validate-card-schema.mjs`).

### Pitfall 3: Strike-State Leakage (`movedThisStrike` / `movedPastOpponent`) & `Place` vs. `Move`
- **What Happened**:
  - `resetStrikeState()` only ran at the *end* of `resolveStrikeSteps`, never at the start. Neutral Boosts, Character Actions, Cancel moves, and `onExceed` moves all called `advanceSelf`/`retreatSelf`, setting `movedThisStrike` and `movedPastOpponent` before the next Strike even began — falsely triggering `Yoga Blast` and `bonusIfSideSwapped`.
  - `advanceSelf` also set `movedThisStrike = true` when `forced === true` (Pulls), and `placeSelf` (Teleport / **Place**) set `movedThisStrike = true` even though **Place** is not **Move** under Exceed rules.
- **What We Learned to Do**:
  - Clear `movedThisStrike` and `movedPastOpponent` at the *start* of `resolveStrikeSteps` (without clearing pre-set `faceUp` or `setOption*` flags).
  - Only set `movedThisStrike = true` on non-forced `advanceSelf` / `retreatSelf` (`!forced`), never on forced Push/Pull or `placeSelf`.
- **What to Avoid Next Time**:
  - Never confuse **Place** (direct repositioning to an Arena Space) with **Move** (`Advance`/`Retreat`/`Close`), and never assume `strikeState` starts clean without resetting per-Strike movement flags at Strike entry.

### Pitfall 4: Missing KO Guards on Reactive & Post-Strike Hooks
- **What Happened**:
  - Blanka's `onWasHitAtRange1` (`Lightning Beast`, `Electric Thunder`, `Static Charge`) and `Overcharge` (`onEndOfStrike`) fired even when Blanka was already at 0 Life, allowing a KO'd Blanka to deal lethal Life loss and desync `this.winner` vs. `koWinnerId`.
  - Broadening the check showed `normalsAfterHook` (Zato-1), `cleanupBoosts` (sustain prompts), `triggerCardCleanup` (Nagoriyuki `Draw 4`), `onStrikeCleanup` (Platinum/Zato-1), and `onAfterStrike` (Leo/Millia/Chipp) all still ran after `koWinnerId` was set — meaning Nagoriyuki could deck-out and lose after already winning by KO!
- **What We Learned to Do**:
  - Guard `onWasHitAtRange1`, `onEndOfStrike`, `normalsAfterHook`, `cleanupBoosts`, `triggerCardCleanup`, `onStrikeCleanup`, and `onAfterStrike` with `life > 0` / `!koWinnerId && !this.gameOver`.
- **What to Avoid Next Time**:
  - In Exceed, reaching 0 Life ends the game immediately. Every post-damage, post-hit, and cleanup hook must check that both fighters are still alive.

### Pitfall 5: UI / UX Exploits, Hardcoded Prompts & Stepper vs. Direct Card Pickers
- **What Happened**:
  - `deck_arrange_choice` (`Yoga Meditation`, `Agni's Discipline`) peeked the top 3 cards *before* committing the Boost and rendered a Cancel button — allowing infinite free deck-peeking — and lacked Top/Bottom ordering controls.
  - `optional_force_spend_pow_choice` (`Wild Fang`, `Temple Massage`, etc.) used a numeric `−/+` stepper that auto-picked cards instead of letting players select Hand/Gauge cards directly.
  - `Backstep Roll` (`self_advance`) UI preview ignored `cappedSelfMove`, `self_move_choice` used printed range instead of effective range, and `push_pull` UI hardcoded `2` instead of reading `choice.amount` (breaking Anji's `Fuujin` 1-space Push/Pull).
- **What We Learned to Do**:
  - Commit `deck_arrange` Boosts upfront (`deferDeckArrange: true`) before revealing cards, remove Cancel, and provide Top/Bottom ordering controls (`◀`/`▶`).
  - Use a direct Hand + Gauge card-picker for `optional_force_spend_pow_choice` with **Force Overpayment** allowed while `spentForce < max` plus a visible overpayment warning.
- **What to Avoid Next Time**:
  - Never reveal hidden deck information before committing the action that pays for it, and never hardcode numeric amounts in shared UI prompts.

### Pitfall 6: Cross-Layer AI, Preview & `runGame` Blindspots
- **What Happened**:
  - Classic AI (`game/ai.js`) omitted `normalsRangeMinBonus` (causing Dhalsim AI to whiff Normals at Range 1), ignored `action.normalOnly` (letting Exceeded Blanka and Bang use Normal-only actions), ignored `action.needsAdvanceSteps`, lacked `self_move` in `resolveAIStrikeRequest`'s random branch, lacked `place_eddie` in Coach, and spent Force on out-of-range `Wild Fang`.
  - `CHARACTERS.bang.action` was missing `normalOnly: true`, breaking Exceeded Bang's `charActionLabel()`.
  - `Engine.runGame` missed `action.steps` on `Surprise Hop`, `mayStrikeOnMovePassThrough` on Exceeded Blanka's Moves, and `self_advance`/`teleport_space` in `chooseBoostExtra`.
  - Modern Planner (`src/ai/`) missed `Surprise Hop` `steps`, `Yoga Float` `mayTriggerStrike`, `self_advance`/`teleport_space`, `deck_look`, `grantsAnotherTurn`, and out-of-range `Wild Fang` gating.
  - `game/preview.js` missed opponent Akuma's `grantsMutualCriticalPow`.
- **What We Learned to Do**:
  - Keep every character flag (`normalOnly`, `normalsRangeMinBonus`, `freeCriticalMinRange`, `mayStrikeOnMovePassThrough`) and every boost/yield type wired across **all active consumers** (`engine.js`, `ui.js`, `preview.js`, and `src/ai/`). Per **ADR-0018**, frozen **Classic JS** (`game/ai.js`) is exempt from new Custom Fighter feature wiring (crash/illegal-action safety only).

### Pitfall 7: Unwired & Stale Test Suites
- **What Happened**:
  - `tests/blanka-dhalsim.test.ts` was not wired into `package.json`'s `test` script, used broken VM `sandbox.Engine` destructuring, and asserted v1 stats that had drifted from the v2.2/v2 design docs.
- **What to Avoid Next Time**:
  - Always wire new test files into `package.json` `"test"` and run `npm run build:game`, `npm run lint`, and `npm test` before finishing.

---

## 3. New Fighter Definition-of-Done Checklist

Use this checklist whenever adding or updating a fighter:

### A. Card Data & Formatting (`game/cards.js`, `scripts/validate-card-schema.mjs`)
- [ ] If the fighter is a homebrew/custom creation (not an official published Exceed set fighter), set `isCustom: true` on `CHARACTERS[key]`.
- [ ] Exactly 14 unique Special/Ultra definitions (2 copies each = 14 cards) + 16 Normals = **30-card deck** via `buildDeck(key, rng)`.
- [ ] All Critical effects live in `criticalText` (never embedded inside `text`), and `criticalText` ↔ `critical` are in sync.
- [ ] Continuous boosts (`boost.continuous: true`) prefix `boostText` with `[+] `; non-continuous boosts do not.
- [ ] No flavor names in `boostText`, `innateText`, or `exceedText`.
- [ ] Stat modifiers use `POW`, `SPD`, `ARM`, `GRD`, `RNG`; Force costs use `{N}`; `Action:` clauses match `charActionLabel()` (and set `normalOnly: true` if Exceeded side has no Action).
- [ ] `npm run build:game` passes `validateCardCatalog` cleanly.

### B. Engine Rules & Invariants (`game/engine.js`)
- [ ] Every `ctx.<prop>` read in `boost.resolve(ctx)` is explicitly populated in `Engine.playBoost`.
- [ ] `toGaugeInstead`, `continuous`, and one-shot branches in `playBoost` all propagate `bonusAction`, `triggersStrike`, `mayTriggerStrike`.
- [ ] Every reactive, post-hit, and cleanup hook respects `life > 0` / `!koWinnerId` (no post-KO triggers or deck-outs).
- [ ] **Place** effects use `placeSelf` (never setting `movedThisStrike` or `movedPastOpponent`); forced Push/Pull never sets `movedThisStrike`.
- [ ] Headless `runGame` (`chooseBoostExtra`, `action`, `move`) supports any new `boost.choice.kind`, `action` parameter, or Move follow-up Strike.

### C. UI, Renderer & Strike Preview (`game/ui.js`, `game/render.js`, `game/preview.js`)
- [ ] Every `boost.choice.kind` and mid-strike `yield` type is handled in `ui.js` and `render.js` without revealing hidden info before commit.
- [ ] `charActionLabel()` renders a clean label on both Normal and Exceeded sides.
- [ ] `SimulateStrikePreview` models any new range, Critical, Before-move, or passive stat modifiers.

### D. Modern Planner (`src/ai/`)
- [ ] Modern Planner (`src/ai/layer1/`, `src/ai/layer2/yield-policy.ts`, `src/ai/layer3/force-pruner.ts`, `neutral-evaluator.ts`, `policy.ts`) handles every new yield type, `boost.choice.kind`, `action` variant, range/Critical modifier, and follow-up Strike macro.
- [ ] Frozen **Classic JS** (`game/ai.js`) is not required to mirror new Custom Fighter mechanics (ADR-0018), only to avoid crashes or illegal actions if invoked.

### E. Tests, Localization & Generated Artifacts
- [ ] Character portrait (`FIGHTER_PHOTOS`), closely zoomed headshot (`FIGHTER_HEADSHOTS` — verify face fills `~46–52%` of the `4:5` width, eyes at `36–45%` Y, chin `<= 76%` Y, matching Zangief/Cammy in Zoomed Headshots mode), and pop-out (`FIGHTER_POPOUTS`) registered and tested.
- [ ] Dedicated unit + regression tests added and wired into `package.json`'s `"test"` script (using dynamic `CHARACTERS` derivation rather than hardcoded roster counts).
- [ ] Missing **Locale Overlay** entries warn non-blockingly and fall back cleanly to canonical English (ADR-0016 / ADR-0018).
- [ ] `npm run build:game`, `npm run lint`, and `npm test` (including `tests/roster-consistency.test.ts`) all pass.
