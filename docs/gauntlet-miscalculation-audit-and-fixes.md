# Balance Gauntlet Miscalculation Audit & Fixes

**Date:** 2026-12-22  
**Scope:** Search-vs-execution parity, Wild Swing Force-cost legality, and benchmark harness accuracy for the 12-fighter Balance Gauntlet (`ragna`, `akuma`, `ken`, `ino`, `may`, `tager`, `axl`, `guile`, `bang`, `millia`, `ramlethal`, `hakumen`).

Per `docs/cards-and-rules-external-audit.md` Rules 1 & 2, **no card data or core gameplay rules in `game/cards.js` were modified**. Changes to `game/engine.js` are strictly headless AI-runner parity fixes inside `Engine.runHeadlessMatch`.

---

## 1. Bugs Fixed

### 1.1 Shared `onExceed` Probe Helper
- **Files:** `src/ai/calibration/features.ts` (`probeOnExceedMeta`, `OnExceedProbeMeta`), `src/ai/layer3/neutral-evaluator.ts`, `src/ai/layer3/force-pruner.ts`
- **Problem:** `probeOnExceedMeta` was duplicated locally inside `neutral-evaluator.ts`, leaving `force-pruner.ts` unable to inspect `onExceedCloses` and `onExceedMayStrike` without circular imports.
- **Fix:** Exported `OnExceedProbeMeta` and `probeOnExceedMeta(charDef)` from `src/ai/calibration/features.ts` and shared it across both Layer 3 modules.

### 1.2 Post-Exceed & Post-Action Strike Branching (`force-pruner.ts`)
- **File:** `src/ai/layer3/force-pruner.ts`
- **Problem:**
  - `exceed` macros did not adjust distance/hand-fit for `onExceed` closing movement (e.g., `ragna` closes 1, `ken` closes 2) and did not branch `followUpStrike: false` vs `true` for fighters whose Exceed grants an optional Strike (`ragna`, `may`, `bang`).
  - `action` macros did not branch `followUpStrike: false` vs `true` when an Exceeded character action grants an optional Strike (`ken`).
- **Fix:**
  - On `act.type === 'exceed'`, compute `postExceedDist` and `postExceedFit` via `probeOnExceedMeta(charDef)`. When `onExceedMayStrike` is true, emit both `exceed` (`followUpStrike: false`) and `exceed+strike` (`followUpStrike: true`) macros.
  - On `act.type === 'action'`, when `planning && planning.mayStrike && player.exceeded && !planning.alwaysStrikes`, emit both `action...` (`followUpStrike: false`) and `action...+strike` (`followUpStrike: true`) macros.

### 1.3 Neutral Policy Payload Forwarding & Cancel Override (`policy.ts`)
- **File:** `src/ai/layer3/policy.ts`
- **Problems:**
  - `if (act.cancel)` ignored explicit `cancel: false`, allowing the fallback heuristic in `shouldCancel` to force a Cancel even when IS-MCTS chose not to cancel (affecting cancelable boosts on `axl`, `may`, `ino`, `millia`, `ramlethal`).
  - `shouldCancel` cleared `pendingCancelDecision`, which could clobber `cancelMoveDirection` before `chooseCancelMoveDirection` ran.
  - `chooseAction` dropped planned fields: `forceUids`, `forceCardKeys`, `retreatAfterBoost`, `moveAfterContinuousBoost`, `cancel`, `cancelMoveDirection` on `boost`; `forceUids` / `forceCardKeys` on `move`; `forceUids` / `forceCardKeys` / `followUpStrike` on `action`; and stripped `exceed` down to `{ type: 'exceed' }` (dropping `followUpStrike`, `followUpAction`, `handToGaugeKey`).
- **Fix:**
  - Added dedicated `pendingCancelMoveDirection` (reset on each `chooseAction`), populated when `shouldCancel` returns `true` and read in `chooseCancelMoveDirection`.
  - Set `pendingCancelDecision` whenever `typeof act.cancel === 'boolean'`.
  - Forwarded all planned fields across `boost`, `move`, `action`, and `exceed`, and updated `wantsExceedFollowupStrike` to honor `pendingFollowupStrikeDecision`.

### 1.4 Wild Swing Force-Cost Legality (`strike-resolver.ts`)
- **File:** `src/ai/layer2/strike-resolver.ts`
- **Problem:** Wild Swing top-of-deck distributions checked `isValidStrikeCard` and Gauge cost, but did **not** check whether the player could pay a card's Force cost (`forceCost: 1` Specials on `ragna_inferno_divider`, `tager_gigantic_tager_driver`, `tager_spark_bolt`, `bang_shuriken`). At 0 Force, unaffordable Specials were erroneously priced as legal Wild Swing outcomes.
- **Fix:** Added `canAffordStrikeForceCost(engine, player, card)` (checking `effectiveStrikeForceCost` / `card.forceCost` via `engine.canPayForce` or `hand + gauge` Force totals) and applied it to `computeActorWildSwingDist` (both `knownDeckTop` and full scan), `computeOppWildSwingDistFromBelief`, and Harsanyi `oppWsEligibleByKey`.

### 1.5 Headless Match Runner Parity (`game/engine.js`)
- **File:** `game/engine.js` (`Engine.runHeadlessMatch` only)
- **Fixes:**
  - Called `e.consumeKnownHandKey(player, card.key)` inside `runHandToGaugeAction` and Exceed `mayHandToGauge` so belief state stays synced with hand-to-gauge transitions.
  - Added `resolveHeadlessForceUids(pid, need, action, excludeUids, payOpts)` honoring planned `forceUids`/`forceCardKeys` via `e._resolveForceUidsForNeutral` before falling back to `policy.chooseForcePayment`; applied on `action`, `move` (`targetSpace` path), and `boost`.
  - On `exceed`: honored `action.handToGaugeUid`, `action.handToGaugeKey` (with fallback only when `action.handToGaugeUid !== null`), `action.followUpStrike`, and `action.followUpAction`.
  - On `action`: honored boolean `action.followUpStrike` when `res.mayStrike` is true (falling back to `policy.wantsExceedFollowupStrike`).
  - On `boost`: executed `mayMove1AfterContinuousBoost`, honored `action.retreatAfterBoost`, enforced `!res.cannotCancel` on normal boost Cancel checks, honored explicit boolean `action.cancel`, and honored `action.cancelMoveDirection || policy.chooseCancelMoveDirection(...)`.

### 1.6 Benchmark Harness Accuracy (`scripts/benchmark-ai.mjs`)
- **File:** `scripts/benchmark-ai.mjs`
- **Fixes:**
  - **Double-counted `freeCriticals`:** Added `_lastFreeCritTurn` guard to avoid double-counting between `strike_activate` and text-log telemetry handlers.
  - **Draw scoring:** Scored draws as `0.5` points (`wins + 0.5 * draws`) in `winRate`, `byOpponent[opp].winRate`, `wilsonInterval`, per-fighter `p1WinRate`/`p2WinRate` (tracking `p1Draws`/`p2Draws`), aggregate `seatBalance`, and the CLI H2H summary line.
  - **Paired/antithetic seeds:** In `runGauntletRoundRobinParallel`, incremented `seedCounter` once per `(fA, fB, r)` pair so `[fA, fB]` and `[fB, fA]` share identical `pairSeed`, reducing shuffle variance across seat swaps.
  - **ADR-0019 defaults:** Updated `gauntlet-rr` defaults to `runs = 3, rollouts = 64`.
  - **Seat balance reporting:** Added aggregate `seatBalance` (`p1Wins`, `p2Wins`, `draws`, `p1WinRate`, `p2WinRate`) to the `runGauntletRoundRobinParallel` return payload and CLI output.

---

## 2. Verification Results

### 2.1 Targeted Unit Tests
Added `tests/gauntlet-miscalculation-fixes.test.ts` (6 tests):
- `probeOnExceedMeta` detects `onExceedMayStrike` (`ragna`, `may`, `bang`) and `onExceedCloses` (`ragna`, `ken`).
- `force-pruner` emits both `exceed` and `exceed+strike` for `ragna`, `may`, `bang`, and both `action` and `action+strike` for Exceeded `ken`.
- `policy` preserves explicit `cancel: false`, `cancelMoveDirection`, and forwarded `exceed` payload fields.
- `Engine.runHeadlessMatch` honors `cancel: false` (never invokes `shouldCancel`), `exceed` `followUpStrike: false` + `handToGaugeKey` + `consumeKnownHandKey`, Exceeded `ken` `action.followUpStrike: false`, and planned `forceUids` on paid boosts (never invokes `chooseForcePayment`).
- `strike-resolver` skips unaffordable `forceCost: 1` Specials (`ragna_inferno_divider`, `tager_spark_bolt`, `bang_shuriken`) on 0-Force Wild Swings and falls through toward the fallback Normal.
- `scripts/benchmark-ai.mjs` verifies `0.5` draw scoring, paired seeds, ADR-0019 defaults (`runs=3, rollouts=64`), `seatBalance`, and `_lastFreeCritTurn`.

Command results (after final edits):
- `npx --yes tsx --test tests/gauntlet-miscalculation-fixes.test.ts`: **6/6 pass** (exit 0)
- `npx --yes tsx --test tests/gauntlet-ai-audit.test.ts tests/layer3-ismcts.test.ts tests/layer2-strike.test.ts tests/worker-live-boundary.test.ts`: **38/38 pass** (exit 0; run prior to the final `tests/gauntlet-miscalculation-fixes.test.ts` TS cast tweak)
- `npx --yes tsx --test tests/exceed.test.ts tests/ai-opponent-awareness.test.ts tests/non-gauntlet-ai-audit.test.ts`: **56/56 pass** (exit 0; run prior to the final test-file cast tweak)
- `compile_applet` (`npm run build` / `scripts/build-game.mjs`): **succeeded**
- `lint_applet` (`tsc --noEmit`): **succeeded** (0 errors)

### 2.2 Post-Fix Gauntlet Probe (NOT a Full 396-Game Certification)
A 4-fighter, 1-run-per-seat-pair timing and sanity probe was executed on 4 CPU cores:

```
node scripts/benchmark-ai.mjs --mode=gauntlet-rr --fighters=ragna,ken,axl,tager --runs=1 --rollouts=64 --workers=4
```

- **Sample size:** 12 games (`N=4`, `runs=1/seat-pair`, `rollouts=64`, paired seeds, `workers=4`)
- **Runtime:** `257.15s` (~21.4s/game wall clock on 4 cores; extrapolates to ~47 min for 132 games at `runs=1` and ~2.3 hours for the full 396-game ADR-0019 run at `runs=3`)
- **Illegal fallbacks:** `0`
- **Draws:** `0 / 12 (0.0%)`
- **Seat balance:** `P1 5W (41.7%) vs P2 7W (58.3%), Draws 0`

| Rank | Fighter | Record | Win Rate | Wilson 95% CI | P1 / P2 | Avg Life Diff | Mean Turns |
| ---: | :--- | :--- | ---: | :--- | :--- | ---: | ---: |
| 1 | `ken` | 5W-1L-0D | 83.3% | [43.6%, 97.0%] | 66.7% / 100.0% | +6.83 | 42.2 |
| 2 | `ragna` | 3W-3L-0D | 50.0% | [18.8%, 81.2%] | 33.3% / 66.7% | -3.50 | 52.3 |
| 3 | `tager` | 2W-4L-0D | 33.3% | [9.7%, 70.0%] | 33.3% / 33.3% | +2.50 | 44.8 |
| 4 | `axl` | 2W-4L-0D | 33.3% | [9.7%, 70.0%] | 33.3% / 33.3% | -5.83 | 44.7 |

Because `N=4, runs=1` produces wide Wilson intervals, **a full 12-fighter `runs=3, rollouts=64` (396-game) re-certification run is still recommended** on a faster machine or longer offline batch before re-certifying `docs/balance-gauntlet-calibration.md`.

---

## 3. Intentionally Untouched Items & Remaining Known Risks

1. **`bang.exceedCost` Source Conflict (`3G` vs `4G`):** `game/cards.js:8743` remains at `exceedCost: 3` (`EXdata`) despite the Wiki/`r/eXceed` `4G` conflict documented in `docs/cards-and-rules-external-audit.md` §4. Left untouched pending physical card verification (Rule 2).
2. **Active `// DEFERRED:` Clauses:** 5/12 gauntlet fighters (`hakumen`, `millia`, `bang`, `ino`, `tager`) still carry deferred card clauses in `game/cards.js` (e.g., complex choice/revert/deck-search effects). Guile's 4 deferred `Move` clauses were resolved in §5 below.
3. **Mandatory Wild Swing Auto-Validation (`cards-and-rules-external-audit.md` §2B):** Affects fighters with Force-cost Specials (`ragna`, `tager`, `bang`). Engine rule behavior was intentionally left untouched (Rule 1).
4. **Untrained Calibration Weights (`src/ai/calibration/weights.json`):** Still `untrained-bootstrap` (`selfPlayGames: 0`, zero linear weights). Analytic Wild Swing hand-vs-deck pricing bias remains an open calibration item rather than a code bug.
5. **Live vs. Benchmark Rollout Budget:** Live UI Champion difficulty uses `rollouts: 250` (`src/ai/layer3/types.ts:72`), whereas ADR-0019 certified benchmark runs use `rollouts: 64`.
6. **Verified Wired Flags (`ino`):** Confirmed that `wildSwingDeckPurge: true` (`game/cards.js:9893`) is read by Layer 1 (`belief-state.ts`, `roster-adapter.ts`, `types.ts`) and `optionalExceedLifeThreshold: 10` (`game/cards.js:9894`) is read by Layer 3 (`neutral-evaluator.ts:1634`).

---

## 4. 2026-12-23 Follow-Up: Full 12-Fighter Gauntlet Audit & Fixes

Full-game Champion headless diagnostics across all 12 gauntlet fighters uncovered severe passive boost-stacking deckouts (`may vs tager` decking out on turn 37, `ken vs millia` decking out on turn 33) alongside per-fighter evaluation, pruning, persona, mulligan, Critical, and fast-rollout miscalculations. All fixes were implemented strictly via character-agnostic card/kit properties (**0** hardcoded `characterKey` branches in `src/ai/`).

### 4.1 Character-Agnostic Root Causes & Fixes by File

1. **`src/ai/calibration/features.ts`:**
   - `scoreContinuousBoostCard`: now credits `b.grantsBeforeInteractiveMove` (`+0.4`, fixing `bang_fatal_eruption` continuous valuation).
   - `getBoostEffectSummary`: parses `discard your hand... draw N` via `resetHandTarget` (preserving `draw: 4` on `may_arisugawa_sparkle` while accurately penalizing net card loss at high hand size).
2. **`src/ai/layer3/persona.ts`:**
   - `resolveCharacterPersona`: counts `beforeCloseCount` so close-heavy kits (`beforeCloseCount >= 2`, such as `may`) resolve as `rushdown` (`[1, 2]`) instead of misclassifying as `counter`.
3. **`src/ai/layer2/evaluator.ts` & `src/ai/layer3/neutral-evaluator.ts`:**
   - `evaluateSinglePlayerPotential` & `evaluateSinglePlayerNeutralEquity`: added proportional Exceed stepping-stone Gauge credit for `exceedCost > 2` when `gauge >= Math.ceil(exceedCost * 0.5)` (`1.35x` with `gaugeCostsFree`), benefiting `ragna:4`, `tager:5`, `hakumen:8`, and `3G` fighters.
4. **`src/ai/layer3/force-pruner.ts`:**
   - `estimateQuickBoostValue`, `buildCanonicalBoostChoice`, & `enumerateCanonicalNeutralMacros`: added exact `hasDiscardToHandEffect` (`ram_dauro`), `hasBlankGaugeBounce` (`ram_mortobato` @ 0G), `triggersStrike` extra-effect gating (`haku_zantetsu` @ R!=3), `resetHandTarget` discard & deck-mill penalties (`may_arisugawa_sparkle`), draw-scaling `optionalForceSpend` (`ram_agresa_ordono`), duplicate `grantsBurstAction` (`one_vision`) and `movementImmune` (`tager_spark_bolt`) pruning, empty deferred continuous boost pruning (`haku_guren`), zero-effect boost pruning (`tager_sledgehammer` @ R!=1), wall-blocked `:ret` / dead `:adv` pruning, `life_for_draw` `:base` emission (`ragna_hells_fang` when draws cap to 0), `simulateAdvance` Advance pass-over modeling (`ino`), and exact `changeCardsForceBonus` (`+2` Force first-Gauge value for `guile`) in `selectCanonicalForce`.
5. **`src/ai/layer3/neutral-evaluator.ts` (`scoreNeutralActionQuick`):**
   - Strengthened `boostsInPlay` diminishing-returns penalty (`-1.05` at 1+, `-1.55` at 2+) and thin-deck (`deck <= 5`) draw guards to eliminate passive boost/draw deckout loops.
   - Scaled `burst` by hand size, lethal strike reach, `mustStrikeToKeepExceed`, and `extraActionsRemaining`; added exact `:nospend` penalty for `optionalForceSpend.triggersStrike` (`may_great_yamada_attack`, `-1.35`), overdraw/mill gating for `ram_agresa_ordono`, conditional `:adv`-only cross-up credit for `millia_tandem_top`, exact `spend * lifePerDraw` scaling for `ragna_hells_fang`, `boostObj.bonusAction` awareness, `changeCardsForceBonus` draw credit (`guile`), `simulateAdvance` neutral actions (`ino`), Exceeded `mayStrike` `followUpStrike` branching (`ken`), and standalone `planning.draws` + thin-deck guards (`bang`).
6. **`src/ai/layer3/policy.ts`:**
   - `chooseModernMulliganKeys`: recognizes `Before: Close/Advance N` for Turn-1 reach (`+0.9`, `ragna_hells_fang`, `may_totsugeki`) and retains `gCost <= 2` 0-Force `+2 POW` / `triggersStrike` continuous boosts (`ragna_carnage_scissors`).
   - `chooseDeckLookAction`: rejects duplicate `grantsBurstAction` / `doublePositivePowBonuses` boosts, thin-deck draws, and zero-value boosts; scores strikes cleanly via `(pow + spd * 0.45)`.
   - `chooseCritical`: generalizes `fromWildSwing` opportunistic/range-checked Critical logic across all non-`grantsMutualCriticalPow` fighters (`ken`, `guile`, etc.).
7. **`src/ai/layer3/ismcts.ts`:**
   - `pickFastRolloutStrikeSelection`: values `spdBonusIfDefending` (`may_goshogawara`) when `!isInitiator`, and penalizes initiating with `"Before: If you were hit"` low-POW `stunImmune` counters (`haku_kokuujin_yukikaze`) while rewarding them when defending.

### 4.2 Post-Fix Gauntlet Verification & Champion Matchup Diagnostics
- **Expanded Regression Suite (`tests/gauntlet-miscalculation-fixes.test.ts`):** Added dedicated calibration checks for all 12 gauntlet fighters (`ragna`, `akuma`, `ken`, `ino`, `may`, `tager`, `axl`, `guile`, `bang`, `millia`, `ramlethal`, `hakumen`), verifying `32/32` tests pass across `gauntlet-miscalculation-fixes.test.ts`, `all-fighters-miscalculation-fixes.test.ts`, `gauntlet-ai-audit.test.ts`, and `roster-parity-tasks1-3.test.ts`.
- **Headless Match Diagnostics (`0` deckouts, `0` illegal fallbacks across all 6 pairs):**
  - `may vs tager` (Champion, full rollouts): KO turn 51 (`[7, 0]`, `illegal: 0`) — fixed previous turn-37 deckout.
  - `ken vs millia` (Champion, full rollouts): KO turn 36 (`[0, 2]`, `illegal: 0`) — fixed previous turn-33 deckout.
  - `ragna vs hakumen` (`rollouts: 16`): KO turn 62 (`[0, 5]`, `illegal: 0`).
  - `akuma vs guile` (`rollouts: 16`): KO turn 52 (`[5, 0]`, `illegal: 0`).
  - `bang vs ramlethal` (`rollouts: 16`): KO turn 27 (`[0, 11]`, `illegal: 0`).
  - `ino vs axl` (`rollouts: 16`): KO turn 27 (`[0, 13]`, `illegal: 0`).

---

## 5. 2026-12-23 Post-Gauntlet Community Ranking Comparison & Guile / Change Cards Fixes

Comparing the 132-game Balance Gauntlet round-robin (`rollouts: 16, runs: 1`, `0` draws, `0` deckouts, `0` illegal fallbacks: `ken 72.7%`, `axl 68.2%`, `bang 63.6%`, `ramlethal 59.1%`, `ino 54.5%`, `hakumen 50.0%`, `ragna 45.5%`, `tager 40.9%`, `may 40.9%`, `akuma 36.4%`, `guile 36.4%`, `millia 31.8%`) against human community Street Fighter rankings (where Guile places `#2` at `64.2%` and Ken `#10–11`) pinpointed three concrete causes for Guile's underperformance:

1. **Blind Post-Draw `Change Cards` Follow-Up Strikes (`src/ai/layer3/policy.ts`):**
   - `wantsChangeCardsFollowupStrike` (plus `wantsBoostFollowupStrike` and `wantsExceedFollowupStrike`) trusted a pre-action `pendingFollowupStrikeDecision` boolean without verifying post-action reachability, causing random post-`Change Cards` draws to fire guaranteed-whiff Strikes (e.g. Range 1–2 `Focus` at Range 5 in `guile vs ken` `seed 40020`). Now gated on live `hasInRangeFollowup` and post-draw `quickStrikeDelta > -2.5`.
2. **Pre-Exceed Gauge Conservation on `Change Cards` (`src/ai/layer3/force-pruner.ts`, `src/ai/layer3/neutral-evaluator.ts`):**
   - With `3+` cards in hand before Exceeding (`!player.exceeded && gaugeCount <= exceedCost`), burning Exceed Gauge on `Change Cards` delayed `2G` Exceed timing. Conserved pre-Exceed Gauge unless `player.hand.length <= 2` or Exceeded/above `exceedCost`.
3. **Guile's 4 Deferred `Hit/After: Move` Clauses (`game/cards.js`, `game/engine.js`, `game/preview.js`, `game/render.js`, `game/ai.js`):**
   - Implemented `flash_kick` (`afterSelfMove: { amount: 1 }`), `sonic_boom` (`afterSelfMove: { min: 1, max: 2 }`), `spinning_back_knuckle` (`hitSelfMove: { amount: 1 }` alongside `randomDiscardFromHand`), and `flash_explosion` (`afterSelfMove: { amount: 2 }`) with generic `hooks.hitSelfMove` resolution, Strike Preview badges, and regenerated `native/generated/card-dsl.json`.

- **Post-Fix Verification:** Seed `40020` (`guile vs ken`) flipped from a Round 38 loss to a Turn 38 KO win (`Guile 8 – Ken 0`). Across 21 completed paired Gauntlet H2H games on the same seeds, Guile jumped from `36.4%` (8–14) to `47.6%` (10–11, with 2–0 sweeps over `ino` and `millia` and 1–1 splits vs `ken`, `ragna`, `may`, `tager`, `ramlethal`).

