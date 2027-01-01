# Fighter AI Audit Playbook

A practical checklist and lessons-learned guide from auditing Cammy and all 12 Balance Gauntlet fighters (`ragna`, `akuma`, `ken`, `ino`, `may`, `tager`, `axl`, `guile`, `bang`, `millia`, `ramlethal`, `hakumen`). Use this playbook whenever adding or auditing any fighter to catch the same classes of silent AI blind spots across `src/ai/` without overfitting to specific character names.

> For the end-to-end 6-layer methodology, approval workflow, tooling/probe gotchas, and consolidated patterns across Waves 1–4 (53 fighters), see [`./fighter-audit-experience-and-methodology.md`](./fighter-audit-experience-and-methodology.md).

---

## Core Principle

Every fix should be **data-driven from card properties, hooks, or card text** — never hardcoded fighter-key branches — and **never give AI credit for unimplemented or `// DEFERRED:` rules** in `game/cards.js`.

---

## 1. Twelve Failure Classes to Check for Every Fighter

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
   - `"Spend up to [K] to Pull/Close/Advance N (for each|per) Gauge spent"` (e.g., `tager.tager_genesic_emerald_tager_buster`, `tager.tager_magna_tech_wheel`): read `hooks.beforeGaugeSpend` declaratively instead of regex-parsing multi-sentence prose (`"Before: Spend up to [2]. Pull 1 for each Gauge spent."`), and compute `spareGauge = Math.max(0, availGauge - effCardCost)` so the card does not claim extra reach it cannot pay for.
   - `"You must spend [K] if able. If you do, Close/Advance/Pull ..."` (e.g., `hakumen.haku_enma`, `hakumen.haku_yanagi`): at 0 spare Gauge, movement is `0` **unless** `charDef.gaugeCostsFree(player)` is true (Exceeded Hakumen treats Gauge costs as `0` and fully paid in `Engine.spendGaugeIfAble`).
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
Always inspect the card's actual implementation in `game/cards.js` before blaming the AI or adding credit — **and always check whether an older `// DEFERRED:` comment has since been unblocked by a newer engine hook** (e.g., `hakumen.haku_akumetsu` was still marked `// DEFERRED` even after `hooks.opponentCannotMoveDuringStrike` existed in `game/engine.js`).
Examples we intentionally left untouched / uncredited:
- Explicit `// DEFERRED:` engine comments: `ino.ino_antidepressant_scale`, `ino.ino_stroke_the_big_tree` Boost, `bang.bang_shuriken`, `bang.bang_palm_thrust` Boost (`After: Advance or Retreat 1`), `guile` unqualified `Move` clauses, `tager.tager_king_of_tager` reactive ARM.
- Documented `// DEFERRED:` `boostText` halves with no runtime effect in `game/cards.js`: `hakumen.haku_enma` Boost conditional `{1}` sustain, `hakumen.haku_guren` Boost, `hakumen.haku_kokuujin_shippu` Boost, `akuma.gohadoken`, `millia.bad_moon` Boost, `millia.winger` Boost.
- Note: `millia.swing_braid` Boost (`Now: Pull 1`), `millia.tandem_top` Boost (conditional cross-up draw + return to hand), and `ino.ino_megalomania` Boost (`_toGaugeThisCleanup` on empty opponent Gauge) were unflagged omissions fixed during the Scope B Balance Gauntlet audit.

---

### G. Hot-Path Performance Budget (`V_leaf < 5 us` & `Phi_0 < 2 us`)
Never run regexes directly inside `evaluateSinglePlayerNeutralEquity`, `scoreNeutralActionQuick`, or `canCardReachAtDist`.
- Adding 3 inline regexes per hand card pushed `Calibrated V_leaf` over its `5 us/call` budget (`5.352 us/call`).
- **Fix:** Memoize parsed card-text flags in a `WeakMap<object, ...>` (matching `BEFORE_REACH_SPEC_CACHE` in `src/ai/calibration/features.ts` and `POSITIONING_FLAGS_CACHE` in `src/ai/layer3/neutral-evaluator.ts`), gated by cheap `text.includes(...)` checks.
- Also note: timing assertions like `2,000 Phi_0 evaluations` can flake under parallel multi-file test contention; if a timing test fails during a batched run, re-run that test file standalone before assuming a regression.

---

### H. `Critical, Before:` Movement & `setTimeOption` Pull Reach
- **Street Fighter `Critical, Before: Close/Advance N`:** `canCardReachAtDist` (`src/ai/calibration/features.ts`), Layer 1 `CardPool.canReach` (`src/ai/layer1/types.ts`), and fast rollout Strike selection (`src/ai/layer3/ismcts.ts`) must inspect `card.criticalText` / `card.critical.before` whenever `charDef.isStreetFighter` and the player has `1` spare Gauge (or a free Critical). Otherwise `force-pruner.ts` computes `curFit === 0` and prunes `{ type: 'strike' }` completely (`ken.knee_bash` at Range 5, `ken.shoryuken_ken` at Range 2).
- **`setTimeOption` Pull vs Range Bonus:** `getSetTimeOptionRangeInfo` must probe **both** `dummyPlayer.strikeState.setOptionRangeBonus` (Ramlethal, Nu-13) **and** `dummyEngine.pullTowardWithoutPassing` (Iron Tager `[1]` Pull 2). Gate pull-extended reach on the opponent not having a `movementImmune` boost in play.

---

### I. Raw `gaugeCost` vs Effective Cost (`gaugeCostsFree` / `ultraCostAdjust`)
Never check `(c.gaugeCost || 0) <= gaugeCount` directly in Layer 1 (`CardPool.isStrikeAffordableAndValid`), Layer 2 (`evaluator.ts`, `yield-policy.ts`), or `features.ts`.
- Fighters whose **Exceed** or **Overdrive** reduces Ultra cost to `0` (`hakumen` at `0` Gauge with all `8` cards in Overdrive, `bang.bang_hyper_shadowstep` with 4 unique Specials in Overdrive, `freeIfEmptyHand`) get scored as unaffordable (`0.22x` quality, `-1.65` Bayesian penalty) or pitched as Force during mid-Strike prompts.
- Always route affordability checks through `effectiveGaugeCostForCard` / `getEffectiveCardGaugeCost`, and forward `oppGaugeCount` and `oppExceeded` into Layer 1 `CardPool.canReach`.

---

### J. Boost Lifecycle, Step Quantization, & Immediate vs Next-Strike Movement
1. **Separate immediate neutral movement from next-Strike grants:**
   - Do **not** fold continuous next-Strike modifiers (`grantsBeforeAdvance`, `grantsBeforeInteractiveMove`) into `getBoostEffectSummary(...).advance` — `applyBoostDistDelta` will pretend playing the Boost moves the fighter immediately in neutral and double-count it against `canCardReachAtDist` (`bang.bang_fatal_eruption`).
2. **Quantize `life_for_draw` spends and macro labels:**
   - Compute `step = lifePerDraw > 0 && lifePerDraw < 1 ? Math.round(1 / lifePerDraw) : 1` and quantize `lifeSpendForDraw` to multiples of `step`. Without this, `ragna.ragna_hells_fang` (`lifePerDraw: 0.5`) emits a no-op `lifeSpendForDraw: 1` macro labeled `[Draw 1]` that spends `0` life and draws `0` cards.
3. **`deck_look` Boosts (`axl.sickle_storm`):**
   - Never let `chooseDeckLookAction` fall back to `mode: 'draw'` (which is only legal for Bang's Innate draw action and illegally pushes a card into hand on `Sickle Storm`). Return `{ chosenUid: null, mode: null }` to discard all peeked cards.
   - When card text specifies `"(you cannot Cancel it)"`, set `res.cannotCancel = true` and enforce `!bRes.cannotCancel` in **all 4** paths: `engine.js` (`applyNeutralStep` + `runHeadlessMatch`) and `ui.js` (human + AI handlers).
   - Score `choice.kind === 'deck_look'` in `estimateQuickBoostValue` (guarding on `deck.length >= 2` and post-reshuffle deck safety).
4. **Boost POW field names (`b.statMods.pow` vs `b.pow`):**
   - Continuous Boosts store flat Power modifiers on `boost.statMods.pow`, never `boost.pow`. Check `((b.statMods && b.statMods.pow) || b.pow || 0) > 0` across `force-pruner.ts` and `neutral-evaluator.ts` so `spdBonusIfBonusPowAtLeast` / `doublePositivePowBonuses` synergies (`akuma`) stay live.
5. **Public-zone counting for `card_name` / `normal_name` (`Block` / `Focus`):**
   - Include `opp.overdrive` (up to `8` public cards for BlazBlue fighters) in `publicCounts`, prioritize confirmed cards in `opp.revealedHand` / `opp.knownHandKeys`, and use `canCardReachAtDist` instead of raw `def.range`.

---

### K. Mechanical / Rules Oracle Drift Patterns to Audit on Every Fighter
1. **Comment-without-code omissions:**
   - Look for comments describing live behavior without matching hooks (`ragna.ragna_devoured_by_darkness` described live Exceed gating with no `dynamicRangeMaxBonus` or `liveStatMods`).
2. **Hardcoded `"up to / 1 or 2"` moves causing self-whiffs:**
   - Any mandatory `retreatSelf(1)` or `advanceSelf(2)` on a card whose printed text says `"Retreat up to 1"` or `"Advance 1 or 2"` can overshoot and whiff in legal board positions (`bang.bang_the_ultimate_bang` whiffing at Range 3 → use `optionalRetreat: 1`; `millia.bad_moon` whiffing from `p1=0, p2=1` → use `beforeInteractiveMove: { kind: 'advance', min: 1, max: 2 }`; shared `assault`/`cross` Boosts ignoring `moveSpec` → use `self_retreat`/`self_advance` with backwards-compatible max default).
3. **Unconditional draw / missing cleanup flags:**
   - Verify Boost draws/returns gated on cross-up actually check `beforeSide !== afterSide` (`millia.tandem_top`).
   - Verify conditional `"add this to your Gauge"` (`ino.ino_megalomania` via `_toGaugeThisCleanup`) and `"After, Exceed: Return this to your hand"` (`bang.bang_infinite_chaos` via `returnToHandIfExceeded`) actually execute during `cleanupBoosts`.
4. **Yield-policy target immunities & range bonuses:**
   - In `yield-policy.ts`, `gauge_spend_scaling` must include active `rangeMaxBonus` / `setOptionRangeBonus` and return `0` when the opponent has `movementImmune` (for `pull`) or `opponentCannotMove` (for `close`/`advance`).
5. **Strike Preview (`game/preview.js`) parity:**
   - Verify `SimulateStrikePreview` detects and simulates every `hooks.*` spend/move primitive (`beforeGaugeSpend`) and surfaces symmetric effects (`grantsMutualCriticalPow`) so hover telegraphs don't claim `0 (Miss)` on legal hits.

---

### L. Cross-Layer Plumbing & Verification Gotchas (ADR-0018 & Schema)
1. **4-way sync for any new `boost` key or `boost.choice.kind`:**
   - `scripts/validate-card-schema.mjs` (`ALLOWED_BOOST_KEYS` / `CHOICE_ALLOWED_FIELDS`)
   - `game/engine.js` (`playBoost` / `applyNeutralStep` / `createClassicAiPolicy.chooseBoostExtra`)
   - `game/ui.js` (human prompt + AI execution path)
   - `src/ai/layer3/force-pruner.ts` (`buildCanonicalBoostChoice`)
2. **Card DSL export freshness:**
   - Any edit to `game/cards.js` requires `npm run native:export-roster` (`native/generated/card-dsl.json`), or `tests/native-protocol.test.ts` fails on staleness.
3. **Empirical headless probes first (watch argument order!):**
   - Verify every suspected bug with a quick `tsx` probe against `Engine`, `SimulateStrikePreview`, `canCardReachAtDist`, and `enumerateCanonicalNeutralMacros` before reporting or fixing.
   - Watch parameter order on `canCardReachAtDist(card, dist, player, opponent, charDef, boostRangeMaxBonus, isInitiating)` — arg 6 is `boostRangeMaxBonus` (pass `undefined`), **not** `gaugeCount`! Passing a number there silently shifts range by `+gaugeCount` and causes false positives.
4. **Benchmark runtime reality:**
   - Full `gauntlet-rr` (`264` Modern Champion matches at `rollouts=64`) takes ~13+ minutes even on 8 workers (`~24s` per `millia vs bang` game). Run a single targeted matchup probe first to confirm zero infinite loops and `illegalFallbacks === 0` before launching a full round-robin.

---

## 2. Step-by-Step Audit Workflow for New Fighters

1. **Dump the fighter's full Special/Ultra list** (key, `range`, `gaugeCost`, `text`, `boostText`, serialized `boost` object + `boost.resolve.toString()`) using a quick Node VM script loading `events.js`, `cards.js`, and `engine.js` (remember to set `globalThis.CHARACTERS = CHARACTERS;` inside the VM sandbox).
2. **Flag every card with:**
   - `Before:` text (`Advance`, `Close`, `Pull`, `Retreat`, `as far as possible`, `up to`, `or`, `spend`, `if you were hit`, `past the opponent`).
   - `Critical, Before:` text on Street Fighter fighters and `setTimeOption` pulls/range bonuses.
   - `boost.resolve` referencing `ctx.engine.range()`, `ctx.bonusForceSpent`, `ctx.grantBonusAction`, `ctx.gaugeInsteadOfDiscard`, `ctx.returnBoostToHand`, `discardAllHand`, side-swap detection, `deck_look` (`cannotCancel`), `life_for_draw` (`lifePerDraw`), or `player.gauge`.
   - Continuous Boost fields not yet scored in `scoreContinuousBoostCard`, and any `boost.pow` vs `boost.statMods.pow` checks.
   - Conditional positioning/scaling bonuses (`Pushed fewer`, `Closed fewer`, `for each card in your discard`, `For each card in Gauge`, pull-distance scaling, edge/corner bonuses).
   - `gaugeCostsFree` / `ultraCostAdjust` / `freeIfEmptyHand` cost overrides (check Layer 1, Layer 2, and `features.ts`).
   - `// DEFERRED:` comments or stubbed `boostText` halves (verify each comment isn't stale against newer `engine.js` hooks; document real deferrals and do not add fake credit).
3. **Run empirical headless probes** checking `Engine.resolveStrikeSteps`, `SimulateStrikePreview.run`, `canCardReachAtDist` (with `boostRangeMaxBonus = undefined`), `canCardReachAtDistWithSetOption`, `enumerateCanonicalNeutralMacros`, and `estimateQuickBoostValue`.
4. **Double-check exact card numbers before writing assertions:**
   - Verify exact `gaugeCost`, `range`, and `X or Y` values from `cards.js` rather than memory (during our audit, `tager_genesic_emerald_tager_buster` required `gaugeCost: 4` plus spare Gauge for pulling, `tager_magna_tech_wheel` capped at Range 3, `ragna_gauntlet_hades` was `Advance 1 or 2`, and `haku_enma`/`haku_yanagi` had ranges `[1,1]+Close 1` and `[1,2]+Close 2`).
5. **Implement generic fixes** (keeping `src/ai/*` data-driven and caching any card-text parsing in a `WeakMap`; keeping `game/cards.js` / `game/engine.js` / `game/ui.js` changes vetted per `docs/cards-and-rules-external-audit.md` Rule 1).
6. **Add regression assertions** to `tests/gauntlet-ai-audit.test.ts` (or a new fighter test file following `tests/cammy-ultras.test.ts`).
7. **Verify thoroughly:**
   - If `game/cards.js` changed: `npm run native:export-roster`.
   - Run targeted suites:
     ```bash
     npx --yes tsx --test tests/gauntlet-ai-audit.test.ts tests/roster-consistency.test.ts tests/native-protocol.test.ts tests/cammy-ultras.test.ts tests/belief-engine.test.ts tests/layer2-strike.test.ts tests/layer3-ismcts.test.ts tests/calibration.test.ts
     ```
   - Re-run `layer2-strike.test.ts` or `calibration.test.ts` standalone if a micro-benchmark flakes under CPU contention.
   - Run strict worker TS check (if modifying `src/ai/*`):
     ```bash
     node node_modules/typescript/bin/tsc --noEmit --ignoreConfig --target ES2022 --module CommonJS --rewriteRelativeImportExtensions --skipLibCheck src/ai/worker/index.ts
     ```
   - Run project build, lint, and full tests (`npm run build`, `npm run lint`, `npm test`).
   - Run a fast single-game Modern Champion sanity probe (`illegalFallbacks === 0`, terminates cleanly) before any full `gauntlet-rr` benchmark.


---

## 3. Additional Failure Classes from Non-Gauntlet Wave 1 (Official BlazBlue)

1. **Innate-only `setTimeOption` missing `available(_engine, player) { return !player.exceeded; }`:**
   - Characters whose printed `setTimeOption` is on the Innate side only (`jin`, `noel`, `nu13`, `tager`) otherwise let Exceeded fighters stack Innate + Exceed effects. Always verify dual-side vs Innate-only before trusting `setTimeOption`.
2. **`+A~B RNG` / `-A~B RNG` min-range modifiers:**
   - Only setting `rangeMaxBonus` / `setOptionRangeBonus` turns `+3~4 RNG` into `+0~4 RNG` and silently drops `-2~0 RNG`. Always wire `rangeMinBonus` / `setOptionRangeMinBonus` with `minR = Math.max(1, minR)` clamping across `engine.js`, `preview.js`, `validate-card-schema.mjs`, `features.ts`, and `layer1/types.ts`.
3. **Range-gated Boosts with static `triggersStrike: true`:**
   - Check every Boost whose text says `"If at Range X, ... and Strike"`; replace static `triggersStrike: true` with `ctx.grantTriggersStrike = true` inside `resolve(ctx)` so out-of-range plays do not force a Strike, and surface `triggersStrike` in `getBoostEffectSummary(card, dist)`.
4. **Sequential `attackBeforeHook` → card `Before:` reachability:**
   - Never merge a character's initiating `attackBeforeHook` (`Advance 2`) with a card's own `Before:` move into one sum — simulate the hook sequentially first so edge checks (`tao_trick_edge`) and side-swaps (`tao_attack_meow_pow`) match `Engine`.
5. **Layer 2 `card.forceCost` & Layer 1 Exceed reach:**
   - `enumerateActorStrikeActions` and `enumerateOpponentActions` must enforce `effectiveStrikeForceCost` (and subtract it from `remForce` for `setTimeOption`). Layer 1 `CardPool.canReach` must read `exceedAttackRangeBonus` and `exceedInitiatingBeforeAdvance`.
6. **Hand-resetting / deck-shuffling Boosts:**
   - Verify `"Shuffle your hand into your deck"` Boosts actually call `engine.shuffleDeck(player)` (clearing `knownDeckTop`/`knownDeckBottom`), and discount hand-adjust/shuffle-draw Boosts in `estimateQuickBoostValue` when `player.hand.length` is already high.
7. **Strike Preview `beforeEngine` opponent-move stubs:**
   - `beforeEngine` in `game/preview.js` must wire `pushAway`/`pushToward`/`pullNoPass` to `applyOppHitMove` (respecting `movementImmune`) rather than no-ops.


---

## 4. Additional Failure Classes from Non-Gauntlet Wave 2 (Official Street Fighter)

1. **Side-swap-only (`range: null`) & `missOnSideSwap` in Layer 1 / `features.ts`:**
   - Never early-return `false` on `!card.range` when `card.rangeIncludeIfSideSwapped` is true (`chunli.head_stomp_chunli`). Layer 1 `CardPool.canReach` must propagate `sideSwapRangeInclude`, `rangeIncludeIfSideSwapped`, and `missOnSideSwap`.
2. **Boost dummy-engine wall-clamping (`startP = 0`):**
   - Placing `dummyPlayer` at `pos = 0` silently clamps `retreatSelf(N)` to `0` at `dist = 1..3`, dropping conditional `grantBonusAction` / `grantTriggersStrike` flags (`mbison.sliding_kick`, `sagat.low_tiger_shot`, `nu13.nu_sword_summoner`). Give `dummyPlayer` retreat room (`startP = Math.max(0, Math.min(4, ARENA_MAX_POS - d))`).
3. **Sentinel discard-to-Gauge, hand-advantage draw, & cross-up Boost revive:**
   - Probe `b.resolve` with sentinel discard objects counted separately into `discardToGaugeMax` (never folded into static `gainGauge`), detect conditional hand-advantage draws (`drawIfOppMoreHand`), track `revivesContinuousBoost`, and credit `card_name`/`range_name` Boosts when `opp.hand.length > 0`.
4. **Deferred Boost stubs with fake credit or static `triggersStrike: true`:**
   - Never award `estimateQuickBoostValue` points to unimplemented `choice` stubs (`cviper.temple_massage`), and never leave static `triggersStrike: true` on edge-gated Boosts (`vega.scarlet_terror`).
5. **`freeIfEmptyHand` & `knownDeckTop` sync on top-deck discard:**
   - Route `freeIfEmptyHand` through both `effectiveGaugeCostForCard` and Layer 1 `CardPool.isStrikeAffordableAndValid`. Whenever a card pops `attacker.deck` directly, also shift `knownDeckTop` and `publicKnownDeckTop`.


---

## 5. Additional Failure Classes from Non-Gauntlet Wave 3 (Official Guilty Gear Strive)

1. **Range `0` clamping across all 4 layers (`zato_oppose`, `zato_sun_void`):**
   - Clamping `minR = Math.max(1, minR)` unconditionally breaks Eddie-origin `[0, 1]` attacks when Eddie shares the opponent's space (`dist = 0`). Use `Math.max(card.range[0] === 0 ? 0 : 1, minR)` across `engine.js`, `preview.js`, `features.ts`, and Layer 1 `CardPool.canReach`.
2. **`interactiveHit: 'grasp_move'` shadowing `hooks.hit` (`gold_bt_spin`):**
   - `engine.js` and `preview.js` dispatch `interactiveHit === 'grasp_move'` and `hooks.hit` in an `if ... else if`. Any additional on-hit effect (e.g., `Advantage`) MUST live in `hooks.afterInteractiveMove`.
3. **`_sustainOnce` vs `sustainedForever` lifecycle:**
   - Reserve `sustainedForever: true` strictly for burst-action boosts (`one_vision`). Use `_sustainOnce: true` on `selfBoostAndSustainAfterHit` (`unholy_diver`), `jacko_throw_servant`, `jacko_cheer_servant_on`, and `faust_what_could_this_be` (and recompute `attStats` if `hooks.before` changes `boostsInPlay`).
4. **Automatic reshuffles, Strike-end `exceedAtEndOfTurn`, & `knownDeckTop` Card Keys:**
   - Call `char.onReshuffle` on automatic empty-deck reshuffles (`draw()`, Wild Swing) and flush `exceedAtEndOfTurn` at the end of Strike turns (`nagoriyuki`). Always push **Card Keys** (`c.key`), never runtime UIDs (`c.uid`), into `knownDeckTop`/`publicKnownDeckTop` (`faust.action.resolve`).
5. **`exceedIsPenalty`, `invalidStrikeCard`, `actionStrikeThisTurn` cache keys, `optionalForceSpend`, & `HAND_UTILITY_TABLE`:**
   - Propagate `charDef.exceedIsPenalty` and `charDef.invalidStrikeCard` across all 4 AI layers (`features.ts`, `layer1/roster-adapter.ts`, `layer2/evaluator.ts`, `layer2/yield-policy.ts`, `layer3/neutral-evaluator.ts`, `layer3/force-pruner.ts`, `layer3/ismcts.ts`).
   - Hash `turnState.actionStrikeThisTurn` in both `buildCombatPrefix` and `buildStrikeMemoKey`.
   - Populate `bonusForceUids` in `buildCanonicalBoostChoice` for `optionalForceSpend` Boosts (`hc_gun_down`, `gold_bt_hurl`, `gold_bt_slam`, `gold_bt_swing`, `zato_thats_a_lot`, `zato_sun_void`), and do not clamp `HAND_UTILITY_TABLE` at 7 for `maxHandSize > 7` fighters (`goldlewis`).

---

## 6. Additional Failure Classes from Non-Gauntlet Wave 4 (Custom Street Fighter)

1. **`card.alwaysMiss` short-circuiting defensive `attackStatMods` (`rose`, `birdie`):**
   - Returning `{}` early on `card.alwaysMiss` drops defensive `+1 ARM`/`+1 GRD` on `Block`. Only gate `mods.pow` on `!(card && card.alwaysMiss)`.
2. **UI turn-end state parity (`laura` `hadAdvantageThisTurn`):**
   - Any per-turn flag set when consuming `player.advantage` in `game/engine.js` must also be set in both human and AI turn-continuation branches in `game/ui.js`.
3. **Post-`Before:` distance re-evaluation (`rose`, `birdie`):**
   - Distance-sensitive `char.attackStatMods` evaluated only at Reveal miss `Before:` movement changes. Record `revealDist` in `liveStats` and apply `(newM - oldM)` deltas after `Before:` completes (leaving Speed order fixed) in both `game/engine.js` and `game/preview.js`.
4. **Critical range shifts (`critical.rangeMinBonus`/`rangeMaxBonus`) & self-whiff guard (`blanka`, `dhalsim`, `rashid`, `kimberly`):**
   - Test both base `[minR, maxR]` and critical-shifted `[critMinR, critMaxR]` bands in `features.ts` and Layer 1 `CardPool.canReach` (including free Exceed/Whirlwind Criticals). In `ismcts.ts`, never pay Critical when `range[0] + critical.rangeMinBonus > dist` (`kimberly_shuriken_bomb` at Range 2).
5. **Boost summary opponent-vs-self attribution & conditional probes (`juri`, `birdie`, `balrog`, `ibuki`, `rashid`):**
   - Inside `getBoostEffectSummary`, route `dummyEngine.draw(p, n)` to `oppDraw` when `p === dummyOpp` (`juri_shikusen` `"Opponent draws 1"`). Track `gainLife`, `gainKunai`, `drawIfCharged`, `placesWhirlwind`, and `mayTriggerStrike` explicitly instead of no-op stubs.
6. **Persona `preferredRanges` tuple length (`fang`):**
   - `persona.ts` enforces `preferredRanges.length === 2`; length-3 arrays like `[2, 3, 4]` are silently rejected and fall back to `[1, 2]`. Verify `resolveCharacterPersona(char).preferredRanges.length === 2` in audit tests.
7. **Charged-card rollout early return & `applyBoostDistDelta` choice order (`balrog`, `blanka`, `dhalsim`, `juri`):**
   - Let `player.chargedCard` fall through to paid-Critical evaluation in `ismcts.ts`, gate `liveReach` charged cards on Gauge affordability, restrict `chargedStatBonus` POW to `special`/`ultra`, and handle `self_advance` (`retreatFirst` order + `chosenSteps`) and `self_move_up_to` (`steps === 0`) in `applyBoostDistDelta`.

---

## 7. Additional Failure Classes from Non-Gauntlet Wave 5 (Custom MK / BB / GGST)

1. **In-hand Fatality threshold fallback & missing reachability gate (all 8 MK fighters):**
   - `game/engine.js` clears `player.fatalityCard = null` when moving a Fatality into `player.hand`. Always resolve `fatCard` from `player.hand.find(c => c.isFatality || c.type === 'fatality') || player.fatalityCard` to read its true `fatalityThreshold` (`6`/`7` instead of fallback `8`), and gate `hasLiveFatality` / `allowProactiveStrike` on `canCardReachAtDist`.
2. **ISMCTS rollout `{ isInitiator }` validation & `canGoFaceUp` opt-in (`johnnycage`, MK):**
   - Always pass `{ isInitiator }` to `simEngine.isValidStrikeCard(player, c, { isInitiator })` so defending Fatalities are not selected in rollouts. Opt into `simEngine.setFaceUpThisStrike(player, true)` for initiating `canGoFaceUp` cards.
3. **Layer 1 `Before: Retreat/Advance` `minAmount` & `boostClose` sequencing (`sonya`, `subzero`, `potemkin`, `makoto`, `slayer`):**
   - Set `upTo: minAmt === 0` and store `minAmount: minAmt` on `BeforeMoveSpec` so `"Retreat 1 or 2"` (`subzero_ice_klone`) doesn't allow `0`, mandatory `"Retreat 2"` (`sonya_tactical_roll`) tests `2`, and `"Advance 1 or 2"` (`potemkin.mega_fist`) tests `1` and `2`. Apply `grantsBeforeClose` sequentially before `spec` on `Before: Advance` and `Before: Retreat` cards, and populate all range/movement boost fields in `engine.activeBoostMods`.
4. **Persona `style` validity & `getCancelBehaviorInfo` baseline diff (`scorpion`, `makoto`):**
   - Verify `resolveCharacterPersona(charDef).style` matches the declared style (e.g., `'midrange'` silently fell back to `'rushdown'`). In `getCancelBehaviorInfo`, subtract uncanceled `attackStatMods` from canceled `attackStatMods` so Exceed-only bonuses (`makoto`) do not get false Cancel credit.
5. **Back-wall clamp on `grantsBeforeRetreat`, `teleport_adjacent` distance polarity, & `beforeOptionalForceSpendForPull`:**
   - Clamp `grantsBeforeRetreat` to the actual back wall (`oppPos` / `ARENA_MAX_POS - oppPos`), score gap-closing `teleport_adjacent` higher at `dist >= 3` than `dist <= 2`, and simulate Scorpion Exceed Pull both before and after `Before:` movement (and in Layer 1 `CardPool.canReach`).

---

## 8. Additional Failure Classes from 14-Fighter Balance Gauntlet Deep Audit (Unknown Boosts & Boost-in-Play Parity)

1. **Boost-in-Play × 72-Position Parity (`grantsBeforeInteractiveMove`, `sharedBeforeAdvance`, `grantsBeforePull`):**
   - Standard boost-free 72-position sweeps miss continuous boosts that alter reach *during* combat (`bang.bang_fatal_eruption` 44 mismatches, `millia.iron_savior` 28 mismatches, `faust.faust_thrust` 14 mismatches, Platinum boosts 67+ mismatches).
   - Always simulate `grantsBeforeRetreat` / `grantsBeforePull` → `grantsBeforeInteractiveMove` (respecting `optional: true` vs `optional: false` and `blocksOpponentPassThrough`) → `sharedBeforeAdvance` (checked on **both** `player.boostsInPlay` and `opponent.boostsInPlay`) sequentially BEFORE card `Before:` moves in `features.ts` (`canCardReachCore`), Layer 1 (`CardPool.canReachCore`), and `roster-adapter.ts` (`oppBoostMods` derivation from public `boostKeys`). Use zero-allocation inner closures on the hot path so `Phi_post < 2 us` and `V_leaf < 5 us` stay intact.
2. **Unknown-Boost & Information-Set Isolation Patterns (`platinum`, `ADR-0004`):**
   - Read `player.knownDeckTop` LIFO (`length - 1`, never `[0]`) and add a fallback lookup across `deck`/`discard`/`hand`/`gauge` when `charDef.normals` is `undefined` (shared `NORMALS` fighters).
   - When the top card is unknown, compute **order-independent** EV over the player's unordered `player.deck` (`0%` Continuous → decline; scale mill risk when `reshuffleUsed`; discount stacking at 2+ boosts in play).
   - Pair `scoreContinuousBoostCard` with `scoreBoostReachImpact` on `sustain_boost_*`, `discard_own_boost_*`, and Exceed UID sustain; rescue range-blocked attacks on `beforeOptionalDiscardOwnBoost` (`+6.0`) and value expiring non-sustained boosts (`!entry._sustainOnce && !entry.sustainedForever`) by remaining combat value rather than full sustained value.
   - Curate Gauge into Overdrive via `overdrivePreference: 'continuous_boost'` and protect pre-Exceed Continuous Boosts in Gauge from unnecessary Force spending.
3. **Opponent-Targeted Debuff Boosts (`faust.faust_snip_snip_snip`):**
   - In `computeDiminishingBoostSum`, accumulate negative boosts separately in `negSum` at full `1.0x` weight instead of folding them into the `0.15x` `rest` bucket.
   - Flip the sign of `staticCont` in `estimateQuickBoostValue` when `boost.targetPlayer === 'opponent'`, and route `simBoostParam` onto `opp` in `neutral-evaluator.ts`.
4. **Stale Deferral Pruners, Yield Fallbacks, & False-Positive Hooks:**
   - Check live `game/engine.js` execution before trusting dead-boost comments: `hakumen.haku_guren` (`beforeOptionalGaugeSpend`) and `faust.faust_thrust` (`sharedBeforeAdvance`) were silently pruned as empty Continuous Boosts in `force-pruner.ts` and scored `0.00` in `scoreContinuousBoostCard`.
   - `case 'gauge_spend_scaling'` in `yield-policy.ts` returned `0` whenever `req.cardKey` / `cardRange` was absent (breaking pure-POW boost prompts like `haku_guren`). Add a pure-POW branch that preserves Gauge before Exceed unless pushing lethal or spending spare Gauge above `exceedCost` (or already Exceeded).
   - `case 'named_choice_effect'` fell through to the Boost-UID sustain `else` branch for `free_boost_<uid>` (`bang.bang_shuriken`), blindly picking `options[0]`. Score `free_boost_<uid>` explicitly (accounting for `suppressBonusActionAndStrike: true`, draw/mill risk, burn cost, and self-harm).
   - Remove `onStrikeCleanup` from `hasBoostGatedCharPassive` (it disabled `isRedundantPassiveCont` for Platinum) and gate `onEndOfStrike` damage-trap logic in `neutral-evaluator.ts` on `typeof b.onEndOfStrikeMaxRange === 'number'` so non-trap boosts (`plat_dream_sally`) are not misclassified.
5. **Boost-Text Regex Drift, Bounce Selection, & Tempo Discipline:**
   - Generalize discard-on-hit regexes to cover both `"discard a random card"` (`millia.septem_voices`) and `"discard a card at random"` (`hakumen.haku_yanagi`).
   - For `boost_target_bounce` (`bang.bang_shuriken`), pick the **highest-scoring** opponent continuous boost (or lowest-scoring own boost / debuff when `opp.boostsInPlay` is empty) instead of blindly picking `[0]`, and credit `drawOrAction` (`draw` at `<= 3` hand when deck is safe, else `action`).
   - Cap 2nd-Cancel chaining in neutral/Force logic (`canceledThisTurn && !multiCancelBurst && opp.life > 8`), and score `alwaysStrikes && needsDeck` Character Actions (`faust`) as Strike-like.
6. **Category A Engine & Strike Preview Lessons:**
   - Run end-of-Strike continuous boost triggers (`onEndOfStrike`, `afterPoisonIfNotHit`, `triggerMineAt`) **before** `cleanupOne` so `plat_dream_sally` draws 1 before returning the attack to deck top; always mirror `knownDeckTop` updates to `publicKnownDeckTop`.
   - Score `reviveBestContinuousBoostFromDiscard` with signed stat weights (never `Math.abs`) and filter against `opts.attackCard` so reviving a `rangeMinBonus` boost never causes a self-whiff (`plat_miracle_jeanne` skipping `plat_cure_dot_typhoon` at Range 2).
   - Support mandatory `grantsBeforeInteractiveMove.optional === false` (`millia.iron_savior` *Turbo Fall*), excluding `stay` when legal move spaces exist.
   - Mirror every `beforeInteractiveMove.kind` used by the roster in `game/preview.js`: added `self_pull` (mirroring `game/engine.js:5923` for `tager.tager_king_of_tager`, respecting `oppMovementImmune` and `oppRangeImmune`) so Strike Preview no longer reports false whiffs at Ranges 2–3.
   - External Rule 2 check (`hakumen.haku_guren` Boost while Exceeded): Hakumen's Exceed (`gaugeCostsFree`) applies to required Gauge Costs (Ultras, mandatory `"You must spend [1]"`), NOT voluntary `"Spend up to [3]"` variable scaling; `game/engine.js:5669` confirmed accurate and left unchanged.

---

## 9. Additional Failure Classes from 14-Fighter Balance Gauntlet Deep Review (Self-Play & Enemy Counterplay Round 2)

1. **Yield-Policy Range-Modifier & Opponent Range-Immunity Parity (`optional_retreat`, `grasp_move`, `self_move`) & Sustain Context:**
   - `optional_retreat`, `grasp_move` (`timing === 'before'`), and `self_move` (`timing === 'before'`) must respect active `player.boostsInPlay` (`rangeMinBonus`/`rangeMaxBonus`), `setOptionRangeBonus`/`setOptionRangeMinBonus`, and character range passives (`normalsRangeBonus`/`attackRangeBonus`) whenever deriving range from raw `card.range` — **without** double-counting when `game/engine.js` already provides `getEffectiveRangeBand(...)` in `req.cardRange` — and must **always** check opponent `rangeImmuneRanges` (`haku_enma`), which `getEffectiveRangeBand` does not include.
   - `sustain_choice` and `sustain_choice_paid` called `scoreContinuousBoostCard(entry.card)` without `dist` or `scoreBoostReachImpact`, causing Hakumen to decline paying `{1}` to sustain `haku_enma` (`rangeImmuneRanges: [4,5]`) even at Range 4–5 vs zoners and causing self-whiffing `rangeMinBonus` boosts to be blindly sustained.
   - `named_choice_effect` (`hitChoice: 'draw_or_advantage'`) chose `'advantage'` even with `0` cards in hand (forcing a Wild Swing) or when `player.advantage` was already active.
2. **Continuous Boost Counterplay Gaps & Hostile Self-Debuff Cleansing:**
   - `scoreContinuousBoostCard` omitted `beforeIfWasHitPow`/`beforeIfWasHitToGauge` (`haku_kokuujin_shippu`), `powPerDamageTakenThisStrike` (`baiken_tsurane_sanzu_watashi`), `returnToHandIfExceeded` (`bang_infinite_chaos`), and `sharedAfterDamageAndDiscard` (`faust_mix_mix_mix`).
   - `scoreOpponentBoostCounterplay` missed initiating-Strike counterplay penalties against enemy counter-hit traps (`beforeIfWasHitPow`, `powPerDamageTakenThisStrike`), active POW/SPD engine stacks (`doublePositivePowBonuses`, `spdBonusIfBonusPowAtLeast`), `forcesFreeCritical`, `beforeOptionalGaugeSpend`, and `sharedAfterDamageAndDiscard` (and several `scoreNeutralActionQuick` call sites omitted the `oppCharDef` argument).
   - `discardsAnyContinuousBoost` (`gg_dive`) and `boost_target_bounce` (`bang_shuriken`) failed to value cleansing hostile opponent-owned debuffs attached to `player.boostsInPlay` (`faust_snip_snip_snip` `-6 GRD`) when `opp.boostsInPlay` was empty or held a weaker boost, and `keepsTurnOrStrikes` ignored `boost_target_bounce` when `drawOrActionChoice === 'action'`.
3. **Public-Pool `range_name` Optimization, `sharedBeforeAdvance` Threat Projection, & Low-Hand Conditional Boosts:**
   - `buildCanonicalBoostChoice` hardcoded `range_name` (`zangief.flying_power_bomb`) to `Math.max(1, Math.min(4, dist))`, failing vs long-range zoners at Range 5–6; scoring Ranges `1..8` from strictly public opponent zones + strongly weighted `revealedHand` (`24x` for 100%-confirmed cards) preserves ADR-0004 isolation while maximizing hit probability.
   - `getPublicThreatProfile` built `defView` with `boostsInPlay: []`, missing actor's `sharedBeforeAdvance` (`faust_thrust`) when computing opponent threat ranges. Propagating `defSharedAdv` into `defView` and the fast-path cache preserves O(1) lookup and antisymmetry.
   - `getBoostEffectSummary` probed `resolve()` only with `hand: []`, causing low-hand conditional boosts (`baiken_tatami_gaeshi`) to report unconditional Draw 1 + Bonus Action at 5+ cards in hand. Probing a high-hand control case exposes `lowHandThreshold` / `highHandDraw` / `highHandBonusAction` declaratively.
4. **Cycle-2 `onEndOfTurnDraw` Mill Guard, Wall-Clamped Exceed Pull-2, Change Cards Gauge Efficiency, & MCTS Fast Rollout Parity:**
   - `isSuicidalNeutralAction` must add `extraEotMill = 1` when `typeof charDef.onEndOfTurnDraw === 'function'` (`hakumen`), because every non-Strike end-of-turn mills an additional deck card.
   - Exceeded `pushToward` Pull actions (`baiken`) must clamp against arena walls (`0..8`) and honor opponent `movementImmune` in both `force-pruner.ts` and `neutral-evaluator.ts`.
   - `changeCardsForceBonus` (`guile`) should penalize wasting `+2` Gauge Force bonus on `cc:1` so the planner prefers `cc:3` when spending 1 Gauge.
   - `pickFastRolloutStrikeSelection` (`ismcts.ts`) must apply `charDef.normalsStatMods` (`axl` `-1 SPD`), evaluate in-range POW/SPD `setTimeOption` offers (`may`, Exceeded `ramlethal`), recognize high-guard `Before: If you were hit` counters (`baiken_hiiragi` `grd >= 5`), and credit `hitImmuneToFasterAttacks`, `beforeOptionalFreeBoost`, and `sharedAfterDamageAndDiscard`.
5. **Category A Engine + 6-Layer Parity Fix (`oppSpendForceToDiscard` / `discard_opp_boost` — FIXED):**
   - `game/engine.js` (`getLegalNeutralActions`, `applyNeutralStep`, `runHeadlessMatch`) previously searched only `player.boostsInPlay` for `oppSpendForceToDiscard`, preventing Faust's opponent from ever legally spending `{2}` to discard `faust_love` (which lives in `opp.boostsInPlay`). Fixed across all layers by scanning `[opp.boostsInPlay, player.boostsInPlay]` with `b.ownerId !== player.id` and wiring `discard_opp_boost` end-to-end across `game/engine.js`, `game/render.js`, `game/ui.js`, `src/ai/worker/protocol.ts`, `src/ai/layer3/force-pruner.ts`, `src/ai/layer3/neutral-evaluator.ts`, `src/ai/layer3/ismcts.ts`, and `src/ai/layer3/policy.ts`.
6. **Post-Implementation UI / Coach / Worker Seam Checks (Force Overpayment, Prompt Labels, Turn Guards, i18n, & Live UIDs):**
   - **`selectedValue >= need` across all Force pickers (`game/render.js`):** `move_force_select`, `boost_force_select`, and `action_force_select` previously gated Confirm on exact equality (`===`), trapping humans who overpay Force with a 2-Force Ultra (2/1 or 3/2) even though `canPayForce`, `pickExactForceCards`, `toggle*ForceCard`, and `confirm*Force` all allow `>=`. Always render-test Ultra overpayment on Force pickers.
   - **Shared UI mode & Coach parity (`game/render.js`, `game/ui.js`, `game/ai.js`, `game/locales/cs-ui.js`, `src/ai/layer3/force-pruner.ts`):** When reusing `action_force_select` for a new action (`discard_opp_boost`), branch both the prompt copy (`Pay N Force to discard <Card>`) and Coach Force context label (`Discard Boost Force Payment`), add the active-human-turn guard on the UI handler, wrap action bar copy with `_t(...)` + `_cardName(...)` (plus Czech keys in `cs-ui.js`), pass `cardName` from `getLegalNeutralActions` so IS-MCTS/Coach labels never leak raw `cardKey`s, wire `describeSuggestion`/`formatPlanActionLabel`/`coachVerifyNeutralAction`/`isLegalClassicAction`, and verify exact live `boostUid`/`forceUids` through a Worker `plan_neutral` -> `GameController._executeCpuAction` test.
   - **Full-hand `maxMacros` priority tier (`src/ai/layer3/force-pruner.ts`):** Any new `LegalNeutralAction` type MUST have an explicit tier in `priority(m)` (e.g., `discard_opp_boost: 86`) or it falls into default `10` and gets silently sliced out by `.slice(0, maxMacros)` on real full-hand states (`macros.length > 16`), passing small-hand unit tests while never appearing in live matches.

---

## 10. Additional Failure Classes from Golden Axe Quartet Audit (`axbattler`, `tyris`, `gilius`, `deathadder`)

1. **Hostile Boost Ownership (`ownerId !== player.id`) in Boost-Gated Passives & Preview:**
   - Checking `player.boostsInPlay.length > 0` lets opponent-attached **Hostile Boosts** (e.g., Faust's `faust_snip_snip_snip`) erroneously activate boost-gated passives (`tyris.attackStatMods` and *Dragon Kindle* `onStrikeCleanup`). Always filter own boosts with `!b.ownerId || b.ownerId === player.id`, and preserve `ownerId` from `pub.boostEntries` in `game/preview.js` (`makeSimPlayer`).
2. **`attackStatModsDynamicRange` Post-`Before:` Live Range in `PublicThreatProfile` & Fast Rollouts:**
   - Evaluating `charDef.attackStatMods` at Reveal-Locked Range misses `Before: Close/Advance/Retreat` spikes (`deathadder` Exceeded `Crushing Judgment` closing from Range 2–3 to Range 1: `7 → 9 POW` + `Ignore Armor`, and `axbattler` `Flying Tackle` losing R2–4 bonus after closing to Range 1). Evaluate `dist: evalDist` after `getCardBeforeMoveInfo(c)` in both `getPublicThreatProfile` (cache-miss path) and `pickFastRolloutStrikeSelection`, and read `charMod.ignoreArmor` / `charMod.ignoreGuard`.
3. **Push-Draw Engine (`pushDrawCards`), Character `wasHit` `attackBeforeHook`, & Cleanup Sustain Counterplay:**
   - Wire `pushDrawCards` into `yield-policy.ts` (`grasp_move` Push reward with `reshuffleUsed && deck.length <= 1` self-mill guard), `ismcts.ts` (`cardHasHitPush` + `movementImmune` counterplay), and `game/preview.js` (checking `!isPushPullImmune(simOpp)`, since `stats.oppMovementImmune` is undefined in `preview.js`!).
   - Probe character `attackBeforeHook` `wasHit` deltas (`gilius` `+2/+3 POW`) cleanly in `game/preview.js` and `ismcts.ts` (`WeakMap`-cached), add `toGaugeIfWasHitThisStrike` (`gilius_storm_brace`) and `sustainIfNotStunned` + `hasCleanupBoostEngine` (`tyris`) counterplay in `scoreOpponentBoostCounterplay` / `Dive` removal / rollout fast-Stun bonuses, and credit Range-1 passive grappler Pull/Close boost spikes via `getR1PassiveSpikeBonus` in `force-pruner.ts`.

---

## 11. Additional Failure Classes from Official Non-Gauntlet SF Deep Audit (`ryu`, `cammy`, `cviper`, `vega`, `chunli`, `dan`, `mbison`, `sagat`)

1. **Nested-Attack Stun Card Conservation (`executeNestedAttack`, `game/engine.js:5825`):**
   - When a nested attack (`dan.legendary_taunt`) Stuns the defender (`whoTag === first && ctx._nestedStunnedDefender`) and sets `secondHappens = false` before the defender's range check, mirror the main Strike path by discarding `defCard` immediately. Failing to discard vanishes 1 card from all zones and breaks `BeliefState.assertInvariants` (`unknownHand + unknownDeck !== unknownPool`) — caught by the 64-game `Modern Champion` telemetry probe even when isolated unit tests passed.
2. **`spdBonusPerRangeAtSetTime` Off-by-1 (`vega.rolling_crystal_flash`):**
   - `"For each space between you and opponent, +1 SPD"` is `Math.max(0, dist - 1)` (`0` at Range 1), not raw `dist`, in both `game/engine.js` and `game/preview.js`.
3. **`playForcedBoost` Trigger Propagation (`cviper.temple_massage`):**
   - Discarding a Continuous Boost to trigger its effect via `playForcedBoost` (`discard_boost`) must propagate `mayTriggerStrike`, `freeCriticalOnFollowupStrike`, and `bonusAction` via `opts.outFlags`, and UI handlers must expose Force-affordability filtering + Decline without overwriting an explicit CPU `null` decline.
4. **`bonusAction` vs. `mayTriggerStrike` Priority (`cviper.burning_dance`):**
   - Always check `if (bRes.mayTriggerStrike && action.followUpStrike === true)` **before** `if (bRes.bonusAction)` in `game/engine.js` (`applyNeutralStep`) and both human/CPU branches of `game/ui.js`, so Boosts with both flags do not suppress a free-Critical follow-up Strike.
5. **ADR-0004 `freeIfEmptyHand` Isolation in `getPublicThreatProfile` (`dan`):**
   - Never call `engine.effectiveUltraGaugeCost(opp, c)` inside `getPublicThreatProfile` (`src/ai/layer3/neutral-evaluator.ts`), because it inspects `opp.hand`. Derive `freeIfEmptyHand` strictly from public `oppHandCount <= 1` and include `oppAtEdgeNow` / `defOppPowMod` in `FastProfileEntry` cache keys.
6. **Sequential `grantsNormalsBeforeAdvance` Before `Before: Close` (`cammy.dive_kick`):**
   - In Layer 1 `CardPool.canReach` (`src/ai/layer1/types.ts`), simulate `boostAdvance` sequentially before `Before: Close` cards (tracking `preBoostSwapped`) instead of dropping `boostAdvance` when `spec.kind === 'close'` (which caused `24/72` reachability mismatches).

