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
- [ ] Exactly 7 unique Special/Ultra definitions (2 copies each = 14 cards) + 16 Normals = **30-card deck** via `buildDeck(key, rng)`.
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

---

## 4. Lessons from Goro, MK Fatalities & Balance Gauntlet Tuning (2026-12-18)

Follow-up lessons learned from implementing **Goro** (54th fighter, 4th Mortal Kombat), fixing cross-roster inconsistencies, auditing the **Enemy CPU** (`src/ai/`), and tuning him inside the certified 12-fighter **Balance Gauntlet**:

1. **Test every `Engine.playBoost` branch, not just `resolve(ctx)`:**
   - `Engine.playBoost` previously executed `nowDraw` and `nowClose` only in the continuous branch, silently dropping those fields on three existing non-continuous boosts (`baiken_karatakewari`, `gio_sol_nascente`, `gio_ventania`). Exercise non-continuous instant fields through real `Engine.playBoost` calls.
2. **Never hardcode season thresholds or `buttonLabel` overrides:**
   - Mortal Kombat `fatalityThreshold` varies per fighter (`subzero: 6`, `goro: 7`, `scorpion`/`raiden: 8`). Hardcoded `<= 8` / `<= 10` checks in `src/ai/layer2/evaluator.ts`, `src/ai/layer2/yield-policy.ts`, and `src/ai/layer3/neutral-evaluator.ts` gave false Exceed urgency bonuses — always read `player.fatalityCard.fatalityThreshold` (with fallback `8`).
   - Hardcoding `action.buttonLabel` overrides `charActionLabel()`'s dynamic Normal/Exceeded text and breaks EN/CS parity. Leave it unset unless the label cannot be derived from `Action:`.
3. **Preserve new terminal `winReason` values end-to-end in headless harnesses:**
   - `Engine.runHeadlessMatch` mapped every life/KO ending to `'ko'`, hiding Fatality victories in `scripts/benchmark-ai.mjs`. Whenever adding a new win condition, propagate `e.winReason` through `runHeadlessMatch` and add it to benchmark `reasons` tallies.
4. **Audit keyword stacks & boost costs against season peers before trusting "looks reasonable":**
   - Goro's initial draft stacked `6` premium keywords (`2` `stunImmune`, `2` `ignoreGuard`, `2` `ignoreArmor`) vs. `1–2` on Scorpion, Sub-Zero, and Raiden, plus a `0`-Gauge adjacent-place attack (`Leaping Stomp`) and a `0`-Force `[+] +3 POW + stunImmune` boost (`Shokan Slam`). That combination invalidated zoners and mobile fighters (`axl`, `millia`, `ramlethal` all `6–0`), driving him to **`70.8%` WR (`51–21–0`)**.
5. **Separate overtuned cards from Enemy AI failures using telemetry & clean probes:**
   - Check `strike / boost / hit-rate` splits first: `goro_telestomp` showed **`92` strikes / `0` boosts (`95.7%` HR)**, an unmistakable autopilot button. After removing `stunImmune` and toning down stats, usage normalized to **`33` strikes / `15` boosts**.
   - Verify Layer 1/2/3 probes directly (`canCardReachAtDist(card, dist, player, opponent, charDef, boostRangeMaxBonus, isInitiating)`, `SimulateStrikePreview` differential parity, and `solveStrike` at `60` vs. `200` iterations) before blaming opponent AI for blowouts. Note that when replaying live matches, wrap policy callbacks instead of patching `Engine.prototype.logMsg` globally — IS-MCTS rollout clones fire `logMsg` thousands of times and drown/time out logs.
6. **Surgical nerfs hit the `[40%, 60%]` band fast without losing fighter identity:**
   - Four targeted adjustments (`Leaping Stomp` `POW 5→4`, `ARM 2→1`, `GRD 4→2`, no `stunImmune`; `Punch Walk` `ARM 1→0`; `Dragon Fangs` `POW 6→5`, boost dropped `+1 ARM`; `Shokan Slam` boost `force: 0→1`) moved Goro across 72 `Modern Champion` gauntlet games from **`51–21–0` (`70.8%`, `avgLifeDiff +7.42`, three `6–0` sweeps)** to **`38–34–0` (`52.8%`, CI `[41.4%, 63.9%]`, P1/P2 `52.8%/52.8%`, `avgLifeDiff +0.94`, `meanTurns 26.3`, `0` sweeps, `0` illegal fallbacks, `7` Fatality wins)**.
7. **Sync exports and Locale Overlays in lockstep after every card edit:**
   - Run `npm run native:export-roster` after modifying `game/cards.js` (stale `native/generated/card-dsl.json` fails `tests/native-protocol.test.ts`), sync Czech `actionLabel` / card text (`cs-cards-*.js`) whenever EN text changes, and keep roster-count comments in `game/fighter-preview.js` current.
   - Note on benchmark runtime: 72-game `--runs=3 --rollouts=64` gauntlet runs on 4 workers take ~6 minutes, which can brush HTTP exec timeouts even when the JSON output completes — pass `--out=/tmp/<name>.json` so results are always persisted and inspectable.

---

## 5. Custom Normal Splits: `2×8` vs. `3/1` vs. `0`-Copy Cuts (2026-12-19)

When evaluating whether extreme custom fighters should shift their Normal ratios past **Ibuki**'s `3/1` split—or drop a Normal type to `0` copies—we audited all **16** `isCustom: true` fighters (`game/cards.js`) against *Exceed*'s RPS triangle (`docs/exceed-strategy-guides-and-ai-analysis.md`) and live kit data.

### Key Design Lessons
1. **Avoid `0`-copy cuts — they create permanent Turn-1 "Liberated Zones":**
   - In *Exceed*, *"the threat is stronger than the execution."* Even a single hidden copy keeps the opponent respecting that option; starting at `0` solves a branch of the opponent's Normal Matrix before the game begins.
   - **`Dive: 0` is uniquely punishing:** among all 16 custom fighters, **only E. Honda** (`Salt Throw`) has a built-in opponent Continuous Boost wipe. Everyone else relies strictly on `Dive`'s `Tech` Boost as their pressure valve against stacked buffs.
   - **`Focus: 0`** permanently forfeits **`Reading`** (checkmate/initiative Boost) and the sole `2 ARM / 5 GRD` stall card for `0`-Armor fighters (**Rashid**, **Kimberly**).
   - **`Cross: 0`** gives up the Range-2 `SPD 6` check (especially dangerous on slow kits like **Goro** at `avgSpd: 3.00`).
   - **`Assault: 0`** sacrifices `0F: Retreat up to 4`, a top emergency escape button even on zoners (**Dhalsim**, **F.A.N.G**) whose attack half prefers mid-range.
   - **`Spike: 0`** removes the universal `Ignore Armor, Ignore Guard` poke, letting armored walls (**Focus**, **Potemkin**, **E. Honda**, **Goro**) stall until Special/Gauge pierce arrives.
   - **`Sweep: 0`** drops the `6 POW / 6 GRD` mid-range check (`7 POW` stun threshold) and `[+] +2 SPD` Boost.
2. **Treat Normals as abstract archetypes, not literal animations:**
   - Do not cut a Normal purely for literal visual wording. For example, **Balrog**'s `Sweep` reads cleanly as a slow, heavy looping haymaker/overhand punch that knocks a card out of the opponent's hand rather than a literal kick; **Dhalsim**'s `Grasp` is a stretchy-arm throw; **Goro**'s `Dive` is a leaping tackle.
3. **Remember `3` copies triples EX-pair combinations:**
   - Raising a Normal from `2 → 3` copies jumps from `C(2,2) = 1` pair combination to `C(3,2) = 3` (`3×` EX-pair odds), while dropping its counterpart to `1` makes the match swingier once that single copy enters Discard/Gauge.
4. **The sweet spot across the roster:**
   - **Standard `2×8`** for balanced all-rounders (**Sub-Zero**, **Scorpion**, and all official published fighters).
   - **`3/1` (`makeCustomNormals`, always `16` Normals total, every type `≥ 1`)** for strong archetypes—preserves character identity without creating Turn-1 deadzones.
   - *(Tech note: `buildDeck`, `FighterPreview`, `normalMatrixData`, and Layer 1 belief already support `copies: 0`, though `normalMatrixHTML` in `game/render.js` would need filtering if `0`-copy rows are ever introduced.)*

### Applied Custom Normal Splits (All 16 `isCustom: true` Fighters)

| Fighter | Set | Split | `3×` Normals | `1×` Normals | Rationale |
| :--- | :---: | :---: | :--- | :--- | :--- |
| **Ibuki** | SF | `3/1` | `Cross`, `Dive` | `Block`, `Focus` | Benchmark kunoichi hit-and-run & cross-up mix-up (`0` Armor). |
| **Blanka** | SF | `3/1` | `Dive`, `Cross` | `Block`, `Spike` | Cross-up trickster; keeps `Spike:1` as live armor-pierce threat. |
| **Dhalsim** | SF | `3/1` | `Spike`, `Sweep` | `Assault`, `Grasp` | Extreme zoner; keeps `Assault:1` (`Retreat ≤4`) & `Dive:2` (`Tech`). |
| **Balrog** | SF | `3/1` | `Assault`, `Focus` | `Sweep`, `Dive` | Charge boxer; `Sweep:1` reads as heavy haymaker, `Dive:1` keeps `Tech`. |
| **Juri Han** | SF | `3/1` | `Assault`, `Sweep` | `Block`, `Focus` | Fast Taekwondo rushdown (`avgSpd: 4.86`, `0` Armor). |
| **E. Honda** | SF | `3/1` | `Focus`, `Grasp` | `Cross`, `Dive` | Armored sumo grappler (`Focus`/`Grasp` wall & throws; `Salt Throw` covers extra Boost hate). |
| **F.A.N.G** | SF | `3/1` | `Cross`, `Spike` | `Focus`, `Assault` | Slippery trap zoner (`16/34 = 47%` Normal share). |
| **Kimberly** | SF | `3/1` | `Assault`, `Dive` | `Block`, `Focus` | Hyper-fast Bushinryu ninja (`+1 SPD / −1 POW` Normals, `0` Armor). |
| **Rashid** *(added 2026-12-19)* | SF | `3/1` | `Assault`, `Cross` | `Block`, `Focus` | Highest aggression (`0.84`), lowest defense (`0.25`); maximizes Whirlwind-surfing movement. |
| **Raiden** *(added 2026-12-19)* | MK | `3/1` | `Assault`, `Grasp` | `Block`, `Focus` | Teleport mix-up & corner push (`Grasp` sets up Exceeded short-push **2 Life Loss**). |
| **Goro** *(added 2026-12-19)* | MK | `3/1` | `Focus`, `Grasp` | `Cross`, `Dive` | Slowest brute (`avgSpd: 3.00`, `+1 ARM` Normals); keeps `Cross:1` & `Dive:1` live. |
| **Scorpion** | MK | `2×8` | — | — | Balanced midrange all-rounder (Pull-draw Innate benefits from keeping `Grasp:2`). |
| **Sub-Zero** | MK | `2×8` | — | — | Most balanced custom setup/control fighter. |
| **Johnny Cage** *(added 2026-12-19)* | MK | `3/1` | `Cross`, `Sweep` | `Block`, `Focus` | Face-Up pressure & rushdown striker (`Cross`/`Sweep` initiative checks). |
| **Sonya Blade** *(added 2026-12-19)* | MK | `3/1` | `Assault`, `Spike` | `Block`, `Sweep` | Range 2+ mobile initiator (`Assault`/`Spike` precision & pierce). |
| **Liu Kang** *(added 2026-12-19)* | MK | `3/1` | `Dive`, `Sweep` | `Block`, `Focus` | Normal-Attack initiation specialist (`Dive`/`Sweep` pressure with `+1 POW`). |


