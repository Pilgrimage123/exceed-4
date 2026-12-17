# Modern Planner JS/TS Implementation Plan (Phase 0 → Milestone 4)

> **Status:** Approved Architecture & Execution Plan (No-Code Specification)  
> **Governing ADRs:** [ADR-0001](./adr/0001-differential-promotion-gate.md) · [ADR-0003](./adr/0003-async-worker-and-sunset-lifecycle.md) · [ADR-0004 (Protocol)](./adr/0004-card-key-protocol-and-canonical-information-set.md) · [ADR-0004 (Trainer)](./adr/0004-trainer-information-set-isolation.md) · [ADR-0009](./adr/0009-canonical-card-schema-partition.md) · [ADR-0011](./adr/0011-rules-oracle-is-sole-rules-authority-for-cpu.md) · [ADR-0012](./adr/0012-enemy-cpu-design-targets.md) · [ADR-0014](./adr/0014-modern-js-ts-planner-on-headless-rules-oracle.md) *(supersedes ADR-0002 and ADR-0013)*  
> **Diagnostic Baseline:** [CPU AI Core Architectural Analysis](./cpu-ai-core-architectural-analysis.md)  
> **Layer Specs:** [Layer 1: Belief Engine](./exceed-ai-layer1-belief-engine.md) → [Layer 2: Strike Resolver](./exceed-ai-layer2-strike-resolver.md) → [Layer 3: Neutral IS-MCTS](./exceed-ai-layer3-neutral-ismcts.md) → [Milestone 4: Texel/MLP Calibration (§6)](#6-milestone-4--node-worker_threads-self-play--two-head-texel--tiny-mlp-calibration)  
> **Canonical Vocabulary:** [GLOSSARY.md](../GLOSSARY.md)

---

## 1. Architectural Direction

Per [ADR-0014](./adr/0014-modern-js-ts-planner-on-headless-rules-oracle.md), we abandon the 41-fighter Rust **Effect IR** rewrite and 10M-game Set-Transformer plan (`ADR-0002`, `ADR-0013`) and build the **Modern Planner** in TypeScript/JavaScript (`src/ai/*`) directly on a **Headless Forward Model** of `game/engine.js` inside an inline `Blob` Web Worker:

- **One Rules Authority:** `game/engine.js` + `game/cards.js` (validated by `ADR-0009`'s 3-bucket schema check) is executed directly by all 41 fighters on Day 1 via `Engine.cloneForSearch`. `game/preview.js` remains dedicated to single-sided fog-of-war UI hover previews.
- **One Runtime:** `src/ai/layer1/*` is promoted to production; pure math kernels (`solve_zero_sum_cfr_rnr`, `select_puct`) are ported from `native/src/lib.rs` to `src/ai/`; `native/` and the `"Classic JS vs. Modern native"` UI toggle are retired once the **Promotion Gate** passes.
- **Frozen Classic Baseline:** `ee69b4e` `game/ai.js` (9,339 lines) receives zero new heuristics or regexes — only seeded RNG and `Engine.getInformationSet(playerId)` containment — and serves as the reproducible **Strength Benchmark** opponent until deleted.

---

## 2. Phase 0 — Containment, Determinism & Strength Benchmark Harness `[COMPLETED]`

> **Status:** Completed & Verified (141/141 tests passing, 0 linter errors, 0 illegal fallbacks across benchmark matches).  
> **Audit & Error Remediation Report:** [Phase 0 Audit and Error Fixes](./phase0-audit-and-error-fixes.md)  
> **Benchmark Harness:** `scripts/benchmark-ai.mjs` (36 matches, 47.2% P1 WR, 50.0% Quadrant I/III WR, 0 illegal fallbacks).

1. **Seeded RNG & Headless Match Driver:** Implemented deterministic Mulberry32 PRNG (`Engine.createRng(seed)`) and canonical headless match runner (`Engine.runHeadlessMatch`). Removed all unseeded `Math.random` calls in `game/ai.js` (replaced with `_fallbackAiRng`) and `game/cards.js` (`Saikyo Haraigoshi`).
2. **Information-Set Boundary Enforcement:** Extended `Engine.buildPublicPlayer` with sorted `deckRemainingCounts` and `deckRemainingKeys` on `isActor = true` per ADR-0004.
3. **Test & UI Cleanup:** Wired all AI test suites into `package.json` (`test` and `ai:benchmark` scripts). Removed dead `"Modern native"` button and UI toggles from `game/shell.html`. Stabilized `tests/ai-universal-mechanics.test.ts` and `tests/ai-economy.test.ts` with seeded replays and canonical `Engine.runHeadlessMatch`.
4. **Checked-In Strength Benchmark (`scripts/benchmark-ai.mjs`):** Checked-in runner covering 8 archetype pairs and 10 Quadrant I/III fighters in both seats. Baseline results: 36 matches, P1 17W (47.2%), P2 19W, 95% Wilson CI `[32.0%, 63.0%]`, Quadrant I/III WR 50.0%, 0 illegal fallbacks.

---

## 3. Milestone 1 — Headless Forward Model & TypeScript Inline Worker Build Seam `[COMPLETED]`

> **Status:** Completed & Verified (`tests/forward-model.test.ts` + 56/56 core suite tests passing, `tsc --noEmit` clean, live Chromium inline `Blob` Web Worker E2E verified with 0 console errors).

1. **`Engine.cloneForSearch(determinization)`, `Engine.fromInformationSet(...)` & `silent: true`:**
   - Guarded `events`, `log`, `lastStrikeInfo`, and `EventBus.emit` emissions in `game/engine.js` behind `silent: true`.
   - Added fast `Object.create(Engine.prototype)` cloning (`cloneForSearch`) isolating player scalars (`pos`, `life`, `exceeded`, `reshuffleUsed`, `eddiePos`, `astralCard`, `overdrive`, `extraActionsRemaining`, `advantage`, `strikeState`, `turnState`, `knownDeckTop`/`Bottom`) and shallow-copied card arrays (`hand`, `deck`, `discard`, `gauge`, `boostsInPlay` with expiry metadata, `sealedCards`), plus strict Information-Set reconstruction (`Engine.fromInformationSet`) with optional determinization.
   - Implemented pure neutral legality enumeration (`getLegalNeutralActions`) and headless turn step transitions (`finishNonStrikeTurn`, `applyNeutralStep` covering Force payment, Move + 1D pass-through, Boosts + `deck_look` + `pendingRangeDiscard` + `bonusAction`, Cancels + `triggerOnCancelHooks`, `extraActionsRemaining`, `advantage`, `endOfTurnDraw`, discard-to-max-hand, `revertOnNonStrikeTurn`, Overdrive tick, and `beginTurn`) directly on `Engine` across all 41 fighters.
2. **Zero-Server `Blob` Web Worker in `scripts/build-game.mjs` + `src/ai/worker/*` + `game/modern-worker.js`:**
   - Compiled `src/ai/worker/index.ts` (and `src/ai/layer1/*`) via the project's TypeScript compiler (`tsc --ignoreConfig --target ES2022 --module CommonJS --rewriteRelativeImportExtensions`) into a deterministic self-contained IIFE embedded in `exceed_poc.html` (`globalThis.__EXCEED_MODERN_AI_BUNDLE__`), assembling the inline `Blob` Web Worker from `[cards.js, engine.js, compiled src/ai/*]` via source markers with zero byte duplication and 100% `file://` compatibility.
   - Exposed identical synchronous Node.js invocation (`createModernWorkerHandler`) for deterministic `npm test` and `scripts/benchmark-ai.mjs`, verified bit-identical with the compiled Worker bundle across seeds.

---

## 4. Milestone 2 — Layer 1 Integration, Zero-Sum Layer 2 CFR+ & Shared Yield Policy `[COMPLETED]`

> **Status:** Completed & Verified (`tests/layer2-strike.test.ts` + `153/153` full repository tests passing, `tsc --noEmit` clean, live Chromium inline `Blob` Web Worker `solve_strike` verified in both `harsanyi` and `waterfill` modes with `cacheHit` speedup and 0 console errors).

1. **Promote `src/ai/layer1/*` (`src/ai/layer2/strike-resolver.ts`, `src/ai/worker/runtime.ts`):** Wired `CompiledBeliefModel`, `createBeliefStateFromPublicSnapshot`, `queryCardProbabilities`, and `sampleDeterminization` directly into the Layer 2 Strike decision pipeline and Worker runtime (`ping` reports `layer1Ready: true, layer2Ready: true, forwardModelReady: true`).
2. **Non-Circular Post-Strike Potential `Φ_0(s')` & Shared Deterministic Yield Micro-Policy (`src/ai/layer2/evaluator.ts`, `src/ai/layer2/yield-policy.ts`):**
   - Implemented strictly antisymmetric post-Strike potential `evaluatePostStrikeState` (`< 2 µs`, zero recursive Strike matrix calls) combining concave life slope, diminishing hand/Force equity, Gauge/Exceed/EX-pair utility, deck-out danger, 1D corner/Vega-edge geometry, surviving continuous boost value, and Overdrive scaling.
   - Unified all **8 `*resolveStrikeSteps` generator yields** (`optional_retreat`, `grasp_move`, `block_force`, `optional_force_spend_pow`, `optional_gauge_spend`, `hadoken_recycle`, `sustain_choice`, `sustain_choice_paid`) inside deterministic, zero-coin-flip `resolveStrikeYield`.
3. **Zero-Sum CFR+ Kernels, Factored Strike Matrix & Transposition Cache (`src/ai/layer2/cfr.ts`, `src/ai/layer2/strike-resolver.ts`):**
   - Ported and upgraded pure math kernels (`solveZeroSumCfrRnr`, `solveHarsanyiCfrPlus`, `waterFillMinimize`, `solveWaterFillCfrPlus`, `pruneStrictlyDominatedRows`, `normalizePayoffMatrixForSolver`, `pruneAndNormalizeStrategy`, `selectPuct`).
   - Factored actor rows strictly as `(single | ex | wild_swing)` × binary pre-reveal commitments (`spendCrit`, `faceUp`, `spendSetTimeOption` when legal & non-no-op), computed exact stochastic Wild Swing expectations over remaining legal deck distributions, added per-turn LRU `StrikeTranspositionCache`, and exposed `solve_strike` over `ModernWorkerBridge`.

---

## 5. Milestone 3 — SO-ISMCTS, Async Trainer Decoupling & Promotion Gate `[IMPLEMENTED — SUNSET GATED ON FULL N≥160 CI]`

> **Status:** Core Layer 3 SO-ISMCTS, ForcePruner, Bounded-Rationality Ladder, Async Cancellable `Trainer` + `game/coach.js`, and inline `Blob` Web Worker `plan_neutral`/`advise` implemented & verified (`158 / 158` repository tests passing, `tsc --noEmit` clean, live Chromium `Blob` Web Worker + `ModernTrainer` UI verified with 0 console errors).
> **Empirical Benchmark Snapshot (`scripts/benchmark-ai.mjs`, analytic $\Phi_0$ pre-Milestone-4):**
> - **Promotion Gate Quick (`--mode=promotion --quick --rollouts=40`, 28 games across archetypes + all 10 Quadrant I/III fighters in both seats):** Overall Modern WR **`17/28 (60.7%)`** (95% Wilson CI `[42.4%, 76.4%]`), **Quadrant I/III WR `59.1%`** (`13/22`), **`0` fighters at `0%`** (`anji:1/2, sol:3/4, noel:1/2, baiken:1/2, chipp:2/2, jacko:1/2, cviper:1/2, millia:1/2, vega:1/2, zato1:1/2`), **`0` illegal fallbacks**, **`0` IS leaks**.
> - **Difficulty Ladder (`--mode=ladder`, 24 games):** `Champion vs Student 5/8 (62.5%)`, `Warrior vs Student 5/8 (62.5%)`, `Champion vs Warrior 3/8 (37.5% — 8-game variance)`, **`0` illegal fallbacks**.
> - **Classic JS Sunset Gate (ADR-0001):** Per ADR-0001, `game/ai.js` and `native/` remain intact until the full statistical sample (`N >= 160` games, Milestone 4 calibrated weights + legacy test migration) clears `95% CI_low > 50.0%` and full-sample `Champion > Warrior > Student` monotonicity.

1. **Deterministic SO-ISMCTS & Transposition Cache (`src/ai/layer3/force-pruner.ts`, `src/ai/layer3/neutral-evaluator.ts`, `src/ai/layer3/ismcts.ts`, `src/ai/layer3/policy.ts`):**
   - Implemented deterministic per-tier rollout counts (`Champion = 250`, `Warrior = 100`, `Student = 24`) with Single-Observer root-perspective Layer 2 Water-Filling CFR+ (`fastWildSwing: true`) at `Strike` edges/leaves (`depth <= 1`) and fast concrete Strikes in deep heavy playouts (`~12x` faster: `250` Champion rollouts in `~348 ms`, `32` rollouts in `~74 ms` inside Chromium `Blob` Worker).
   - Fixed in-flight Strike card conservation in `src/ai/layer2/strike-resolver.ts` (`normalizeOpponentSnapshotForStrike`) so `BeliefState` invariants hold during `defend_select` / `executeStrike` after initiator's card(s) are spliced from hand.
   - Added `ForcePruner` exact DP knapsack (`selectCanonicalForce`, 2-Force unaffordable Ultra pitching, EX pair preservation, hand-limit spillover discount, Gauge reserve protection, `+1.35` overspend penalty) and `<= 16` canonical macro-actions bound to `{ targetSpace, forceCardKeys, boostChoice, cancelPlan }`.
   - Added strictly antisymmetric `evaluateNeutralState` (`H_neutral(s) ∈ [-1, 1]`) with `specialsRangeFromEddie` and `mayStrikeAfterContinuousBoost` awareness, Cycle-1 deck fatigue cliff, Vega edge geometry, and hard survival filtering.
2. **Bounded-Rationality Difficulty Ladder (`src/ai/layer3/types.ts`, `src/ai/layer3/ismcts.ts`):** Scaled rollout count (`24 / 100 / 250`), Layer 1 belief mode (`flat` / `conservation` / `bayesian`), RNR $\lambda$ (`0 / 0.08 / 0.20`), and QRE Softmax $\tau$ (`0.35 / 0.12 / 0`).
3. **Async Cancellable `Trainer` & `game/coach.js` (`src/ai/layer3/trainer.ts`, `src/ai/worker/*`, `game/modern-worker.js`, `game/coach.js`, `game/ui.js`, `scripts/build-game.mjs`):** Added `plan_neutral`, `advise`, and `layer3Ready` to the inline `Blob` Web Worker; routed Beginner Coach, Study Mode, `"Execute Advice"`, and `Post-Strike Review` through cancellable `ModernWorkerBridge.advise(...)` at `Champion` ($\tau = 0$) with immediate preemption on human actions and Enemy CPU turns.
4. **Promotion Gate & Benchmark Harness (`scripts/benchmark-ai.mjs`, `tests/layer3-ismcts.test.ts`):** Added `--mode=promotion` and `--mode=ladder` benchmarks plus comprehensive Layer 3 strategic, determinism, IS-isolation, Trainer-cancellation, and headless-match/Worker-parity tests.

---

## 6. Milestone 4 — Node `worker_threads` Self-Play & Two-Head Texel / Tiny-MLP Calibration `[COMPLETED — CLASSIC SUNSET GATED ON PROMOTION CI]`

> **Status:** Completed & Verified (`tests/calibration.test.ts` + `162/162` full repository tests passing, `tsc --noEmit` clean, live Chromium inline `Blob` Web Worker `calibrationReady: true` verified with 0 console errors).
> **Calibrated Artifact (`src/ai/calibration/weights.json`):** **`2,588 bytes`** (`< 10 KB` budget), trained across **25,000** uniform-reservoir headless games spanning all **41 fighters** (`75,000` Post-Strike tuples, `24,999` Neutral Leaf tuples, `0` illegal fallbacks, `0` crashes).
> **Empirical Verification Metrics:**
> - **Held-Out Validation Log-Loss (`g % 7 === 0` split vs temperature-optimal analytic baselines):**
>   - `Phi_post` (`16 -> 12` Bounded Physics-Residual Tiny-MLP over `Phi_0`): **`0.5369` (`72.0%` acc)** strictly beats `Phi_0` **`0.5398` (`71.9%` acc)**.
>   - `V_leaf` (`18 -> 12` Bounded Physics-Residual + `V*_Strike(s)` Tiny-MLP over `H_neutral`): **`0.5735` (`68.1%` acc)** strictly beats `H_neutral` **`0.5755` (`67.9%` acc)**.
> - **Calibrated vs Analytic Head-to-Head (`--mode=calibrated --rollouts=24 --workers=4`, 82 games across all 41 fighters in both seats):** **`43W - 39L - 0D (52.4% WR)`**, `0` illegal fallbacks.
> - **Inference Latency:** Sparse compiled `Float64Array` + sign-symmetric neuron merging keeps `Phi_post` **`< 2.0 µs/call`** and `V_leaf` **`< 5.0 µs/call`**, with exact IEEE-754 zero-sum antisymmetry (`|eval(p1) + eval(p2)| < 1e-12`).
> - **Promotion Gate (`--mode=promotion --rollouts=48 --workers=4 --runs=2`, 72 full games):** Overall Modern WR **`32/72 (44.4%)`** (95% Wilson CI `[33.5%, 55.9%]`), Quadrant I/III WR **`38.6%`** (`sol: 6/8`, `baiken: 3/4`, `noel: 2/4`, `vega: 2/4`, `zato1: 0/4`, `jacko: 0/4`), `0` illegal fallbacks. Per ADR-0001, `game/ai.js` and `native/` remain intact pending fighter-specific neutral macro tuning (puppet/servant fighters) to clear `CI_low > 50%` and `0` fighters at `0%`.

1. **Headless Multi-Core Self-Play (`scripts/selfplay-generate.mjs`, `npm run ai:selfplay`):**
   - Runs **25,000+** balanced headless games across all 41 fighters in parallel via `node:worker_threads` (`~100–114 games/sec` on 4 workers, supporting `--start-idx`, `--append`, and `--out-dir` sharding).
   - Uses exact **uniform reservoir sampling** across full game turns (3 Post-Strike states + 1 Neutral Leaf state per game, solving Layer 2 `V*_Strike(s)` once post-game) to eliminate early-turn sampling bias.
   - Surfaced and fixed two real 41-fighter card-conservation bugs during full-roster self-play & IS-MCTS stress testing: Axl Low's `One Vision` (`selfBoostAndSustainAfterHit`) miss-cleanup duplication in `game/engine.js` (`cleanupOne`), and Happy Chaos's `Deus Ex Machina` (`neverLeavesPlay: true`) `_deusSummoned` reset + Layer 1 out-of-play belief accounting (`src/ai/layer1/roster-adapter.ts`).
2. **Non-Circular Two-Head Calibration (`scripts/train-texel.mjs`, `src/ai/calibration/*`, `npm run ai:train-texel`):**
   - **Post-Strike Potential `Φ_post(s')` (`D=16 -> H=12`, `< 2 µs`, zero Strike matrix calls):** Anchored Residual Tiny-MLP over `Phi_0` refining nonlinear survival/lethal proximity, Cycle-1 deck-out cliff (`deck <= 4`), 1D corner/range geometry, and boost value while preserving causal resource weights (`hand`, `EX`, `Gauge`, `Exceed`, `Advantage`).
   - **Neutral Leaf Evaluator `V_leaf(s)` (`D=18 -> H=12`, `< 5 µs` + cached `V*_Strike(s)`):** Anchored Residual Tiny-MLP over `H_neutral` fusing Layer 2 `V*_Strike(s)` (trained with feature dropout for uncached deep leaves) on exact `tanh(0.5 * logit) = 2*P(Win|s) - 1` Bayes win-advantage scale.
   - Embedded automatically into `exceed_poc.html` & the inline `Blob` Web Worker (`globalThis.__EXCEED_CALIBRATED_WEIGHTS__`, verified via `ping` returning `calibrationReady: true, calibrationGames: 25000`), with a clean `useAnalyticBaseline` A/B toggle and segregated `cal|`/`ana|` transposition cache keys.
3. **Verification Gate (`tests/calibration.test.ts`, `scripts/benchmark-ai.mjs --mode=calibrated`):**
   - Verified `< 10 KB` checked-in JSON, held-out validation log-loss dominance on both heads, `< 2 µs` `Phi_post` / `< 5 µs` `V_leaf` speed, exact zero-sum antisymmetry, 41-fighter Calibrated vs Analytic win-rate improvement (`43W-39L`, `52.4%`), Axl & Happy Chaos conservation regressions, multi-worker self-play/trainer round-trip, and live Chromium `Blob` Web Worker readiness.
