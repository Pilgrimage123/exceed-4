# Fighter AI Audit Playbook

A practical checklist and lessons-learned guide from auditing Cammy and all 12 Balance Gauntlet fighters (`ragna`, `akuma`, `ken`, `ino`, `may`, `tager`, `axl`, `guile`, `bang`, `millia`, `ramlethal`, `hakumen`). Use this playbook whenever adding or auditing any fighter to catch the same classes of silent AI blind spots across `src/ai/` without overfitting to specific character names.

---

## Core Principle

Every fix should be **data-driven from card properties, hooks, or card text** — never hardcoded fighter-key branches — and **never give AI credit for unimplemented or `// DEFERRED:` rules** in `game/cards.js`.

---

## 1. Seven Failure Classes to Check for Every Fighter

### A. Reachability & `Before:` Movement Parsing
Compare `canCardReachAtDist` (`src/ai/calibration/features.ts`) and `parseBeforeMoveSpec` (`src/ai/layer1/types.ts`) against real `Engine` execution across `pos = 0..8` and relevant Gauge counts.

Common traps we hit:
1. **`Advance as far as possible` (e.g., Cammy `gyro_drive_smasher`)**
   - Naive subtraction (`dist - moveAmt`) produces the wrong landing distance after crossing past the opponent, which breaks both reach and `rangeImmuneRanges` checks.
   - Verify landing position and side-swap against `Engine.advanceAsFarAsPossible` across all 72 non-overlapping `(p1Pos, p2Pos)` pairs.
2. **`Before: Pull N`, `Close N`, `Retreat up to N`, and `X or Y` choices**
   - Missing `Pull` or `Retreat` keywords makes long-range grabs and step-back Attacks look unplayable (e.g., `axl.winter_mantis` `Pull 8`, `bang.bang_hyper_shadowstep` `Close 8`, `bang.bang_the_ultimate_bang` `Retreat up to 1`, `tager.tager_atomic_collider`, `tager.tager_king_of_tager`, `millia.bad_moon`).
   - Wall-clamp check: `Retreat up to 1` from `pos = 0` against `pos = 2` cannot reach Range 3.
3. **Gauge-gated `Before:` movement**
   - `"Spend up to [K] to Pull/Close/Advance N (for each|per) Gauge spent"` (e.g., `tager.tager_genesic_emerald_tager_buster`, `tager.tager_magna_tech_wheel`): compute `spareGauge = Math.max(0, availGauge - cardCost)` so the card does not claim extra reach it cannot pay for.
   - `"You must spend [K] if able. If you do, Close/Advance/Pull ..."` (e.g., `hakumen.haku_enma`, `hakumen.haku_yanagi`): at 0 spare Gauge, movement is `0`.
4. **Conditional `Before: If you were hit...`**
   - Must **not** grant proactive reach on initiation (e.g., `hakumen.haku_kokuujin_yukikaze` falsely appearing reachable at Ranges 2–7).
   - `parseBeforeMoveSpec` must return `null` when `Before:` is gated on `If you were hit`.
5. **Overshoot / Side-Swap Miss Rules**
   - `"If you Advanced past the opponent, this attack does not hit"` (e.g., `ragna.ragna_gauntlet_hades`): check **every** legal choice in `1 or 2`! At `dist = 1`, both Advance 1 and Advance 2 cross past (`false`); at `dist = 2`, Advance 1 lands without swapping (`true`).
   - Non-`sideSwapRangeInclude` `Advance 3` cards (`ino.ino_sultry_performance`, `guile.double_sweep_kick`, `bang.bang_pulverizing_blast`): verify `dist = 1` resolves to the exact post-advance landing (`0 -> 3`, landing `dist = 3`), not a false hit at Range 1.
6. **Post-`Before` Range Immunity**
   - Opponent `rangeImmuneRanges` must be tested against the **exact landed distance**, not the starting distance.

---

### B. Distance-Sensitive & Stateful `boost.resolve` Hooks
`getBoostEffectSummary(card, dist?)` and `applyBoostDistDelta` must pass the current distance `dist` (cached by `${card.key}|${distBucket}`).

Common traps we hit:
1. **Range-conditional instant Boosts**
   - `hakumen.haku_zantetsu` Boost closes 2 only at `range === 3`.
   - `ramlethal.ram_calvados` Boost pushes 2 only at `range === 1`.
   - `tager.tager_sledgehammer` Boost sets `gaugeInsteadOfDiscard` + draws 1 only at `range === 1`.
   - `guile.spinning_back_knuckle` Boost grants `bonusAction` only when `range !== 1`.
2. **Side-swap / direction-choice Boosts**
   - `millia.tandem_top` (`choice: { kind: 'direction', amount: 2 }`) and `bang.bang_pulverizing_blast` advance and draw 1 only if they cross past the opponent.
   - The dummy engine inside `getBoostEffectSummary` must update `dummyPlayer.pos` during `moveSim` and default direction-choice probing to `'advance'` so cross-up draws are detected.
3. **Discard-then-draw Boosts**
   - `may.may_arisugawa_sparkle` calls `discardAllHand` before `draw(4)`. Any dummy engine missing `discardAllHand` throws inside `try/catch` and silently drops the entire `draw(4)` credit.
4. **Dummy Engine Calling Convention (`ctx` Object)**
   - `boost.resolve` in `game/cards.js` expects a **single context object**:
     ```js
     b.resolve({ engine: dummyEngine, player: dummyPlayer, opponent: dummyOpp, bonusForceSpent: 1, bonusAction: false });
     ```
   - Positional arguments (`b.resolve(dummyEngine, dummyPlayer, ...)`) silently fail inside `try/catch` and return `0`! Always test the probed value directly (e.g., `axl.winter_mantis` `optionalForceSpend` Boost).
5. **Non-standard Instant Boost Fields**
   - `b.toGaugeInstead` -> credit `+1` `gainGauge` (e.g., `ken.axe_kick`).
   - `b.bonusAction` omitted statically but set via `ctx.grantBonusAction = true` inside `resolve` -> propagate `bSum.bonusAction` into `estimateQuickBoostValue` (e.g., `guile.spinning_back_knuckle` at Range 4).
   - Gauge-to-hand instant Boosts (`ramlethal.ram_mortobato`) -> value proportional to `player.gauge.length` (capped).

---

### C. Continuous Boost Valuation (`scoreContinuousBoostCard`)
Inspect every continuous Boost property actually read by `game/engine.js` and verify `scoreContinuousBoostCard` recognizes it:
- `expireToGaugeAfterTurns` (e.g., `cammy.cqc`)
- `toGaugeAfterStrike` (e.g., `akuma.hyakkishu`)
- `doublePositivePowBonuses` (e.g., `akuma.demon_armageddon`)
- `spdBonusIfBonusPowAtLeast` (e.g., `akuma.wrath_of_the_raging_demon`)

---

### D. Field-Name Mismatches & Silent Fallbacks
When reviewing AI heuristics, grep for property names that don't actually exist on `game/cards.js` objects or TypeScript types:
- `c.boost.forceCost` (nonexistent!) vs `c.boost.force ?? c.boost.forceCost ?? 0` — broke `chooseModernMulliganKeys` in `src/ai/layer3/policy.ts`.
- `opp.arm` vs `opp.strikeState.arm` / summing `opp.boostsInPlay` `statMods.arm` — caught by TypeScript in `src/ai/layer2/yield-policy.ts`.
- `Layer2CardInstance` missing optional `text?: string; boostText?: string;` — added in `src/ai/layer2/types.ts` so card-text scanners stay strictly typed.

---

### E. Positioning Synergy & Force-Retention (MRV)
Ask: *If a fighter holds this card and can afford it, does neutral equity (`evaluateSinglePlayerNeutralEquity`), move scoring (`scoreNeutralActionQuick`), yield choices (`resolveStrikeYield`), and Force selection (`computeHandCardMrv`) actually help set it up and avoid pitching it?*

Patterns we fixed generically:
- **Pull-scaling `Advance as far as possible` cards** (e.g., `cammy.gyro_drive_smasher`): reward positions that maximize pull distance, teach `grasp_move` yields (like `cqc`) to push the opponent toward a corner, and check lethal/armor-adjusted pull amounts.
- **Push-shortfall cards** (`Pushed fewer than N spaces`, e.g., `ramlethal.ram_bajoneto`, `ramlethal.ram_sabrobato`, `axl.sickle_flash`): reward opponent being within `N - 1` spaces of their back wall.
- **Close-shortfall cards** (`Closed fewer than N spaces`, e.g., `may.may_mr_dolphin`, `ino.ino_stroke_the_big_tree`): reward `dist < N`.
- **Discard-scaling POW cards** (`+1 POW for each card in your discard`, e.g., `bang.bang_the_ultimate_bang`): reward being in range when discard count is high, and increase MRV so the card isn't discarded as Force.
- **Gauge-scaling SPD cards** (`For each card in Gauge, +N SPD`, e.g., `tager.tager_spark_bolt`): increase MRV when affordable and holding >= 2 Gauge.

---

### F. Separate Real Code Gaps from `// DEFERRED:` Rules
Always inspect the card's actual implementation in `game/cards.js` before blaming the AI or adding credit.
Examples we intentionally left untouched / uncredited:
- Explicit `// DEFERRED:` engine comments: `ino.ino_antidepressant_scale`, `bang.bang_shuriken`.
- Stubbed `boostText` halves with no runtime effect in `game/cards.js`: `hakumen.haku_guren`, `hakumen.haku_kokuujin_shippu`, `akuma.gohadoken`, `millia.swing_braid`, `bang.bang_palm_thrust`, `ino.ino_megalomania`.

---

### G. Hot-Path Performance Budget (`V_leaf < 5 us` & `Phi_0 < 2 us`)
Never run regexes directly inside `evaluateSinglePlayerNeutralEquity`, `scoreNeutralActionQuick`, or `canCardReachAtDist`.
- Adding 3 inline regexes per hand card pushed `Calibrated V_leaf` over its `5 us/call` budget (`5.352 us/call`).
- **Fix:** Memoize parsed card-text flags in a `WeakMap<object, ...>` (matching `BEFORE_REACH_SPEC_CACHE` in `src/ai/calibration/features.ts` and `POSITIONING_FLAGS_CACHE` in `src/ai/layer3/neutral-evaluator.ts`), gated by cheap `text.includes(...)` checks.
- Also note: timing assertions like `2,000 Phi_0 evaluations` can flake under parallel multi-file test contention; if a timing test fails during a batched run, re-run that test file standalone before assuming a regression.

---

## 2. Step-by-Step Audit Workflow for New Fighters

1. **Dump the fighter's full Special/Ultra list** (key, `range`, `gaugeCost`, `text`, `boostText`, serialized `boost` object + `boost.resolve.toString()`) using a quick Node VM script loading `events.js`, `cards.js`, and `engine.js` (remember to set `globalThis.CHARACTERS = CHARACTERS;` inside the VM sandbox).
2. **Flag every card with:**
   - `Before:` text (`Advance`, `Close`, `Pull`, `Retreat`, `as far as possible`, `up to`, `or`, `spend`, `if you were hit`, `past the opponent`).
   - `boost.resolve` referencing `ctx.engine.range()`, `ctx.bonusForceSpent`, `ctx.grantBonusAction`, `ctx.gaugeInsteadOfDiscard`, `discardAllHand`, side-swap detection, or `player.gauge`.
   - Continuous Boost fields not yet scored in `scoreContinuousBoostCard`.
   - Conditional positioning/scaling bonuses (`Pushed fewer`, `Closed fewer`, `for each card in your discard`, `For each card in Gauge`, pull-distance scaling, edge/corner bonuses).
   - `// DEFERRED:` comments or stubbed `boostText` halves (document them; do not add fake credit).
3. **Double-check exact card numbers before writing assertions:**
   - Verify exact `gaugeCost`, `range`, and `X or Y` values from `cards.js` rather than memory (during our audit, `tager_genesic_emerald_tager_buster` required `gaugeCost: 4` plus spare Gauge for pulling, `tager_magna_tech_wheel` capped at Range 3, `ragna_gauntlet_hades` was `Advance 1 or 2`, and `haku_enma`/`haku_yanagi` had ranges `[1,1]+Close 1` and `[1,2]+Close 2`).
4. **Implement generic fixes in `src/ai/`** and cache any card-text parsing in a `WeakMap`.
5. **Add regression assertions** to `tests/gauntlet-ai-audit.test.ts` (or a new fighter test file following `tests/cammy-ultras.test.ts`).
6. **Verify thoroughly:**
   - Run targeted suites:
     ```bash
     npx --yes tsx --test tests/gauntlet-ai-audit.test.ts tests/cammy-ultras.test.ts tests/belief-engine.test.ts tests/layer2-strike.test.ts tests/layer3-ismcts.test.ts tests/calibration.test.ts
     ```
   - Re-run `layer2-strike.test.ts` or `calibration.test.ts` standalone if a micro-benchmark flakes under CPU contention.
   - Run strict worker TS check (if modifying `src/ai/*`):
     ```bash
     node node_modules/typescript/bin/tsc --noEmit --ignoreConfig --target ES2022 --module CommonJS --rewriteRelativeImportExtensions --skipLibCheck src/ai/worker/index.ts
     ```
   - Run project build & lint (`npm run build` / `npm run lint`).
