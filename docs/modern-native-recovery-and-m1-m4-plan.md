# Modern Native Recovery & End-to-End Implementation Plan (Phase 0 → Milestone 4)

> **Status:** Approved Architecture & Execution Plan (No-Code Specification)
> **Governing ADRs:** [ADR-0001](./adr/0001-differential-promotion-gate.md) · [ADR-0002](./adr/0002-embedded-dependency-free-wasm.md) · [ADR-0003](./adr/0003-async-worker-and-sunset-lifecycle.md) · [ADR-0004 (Protocol)](./adr/0004-card-key-protocol-and-canonical-information-set.md) · [ADR-0004 (Trainer)](./adr/0004-trainer-information-set-isolation.md) · [ADR-0009](./adr/0009-canonical-card-schema-partition.md) · [ADR-0011](./adr/0011-rules-oracle-is-sole-rules-authority-for-cpu.md) · [ADR-0012](./adr/0012-enemy-cpu-design-targets.md) · [ADR-0013](./adr/0013-effect-ir-and-rust-engine-for-layer4-self-play.md)
> **Layer Specs:** [Layer 1: Belief Engine](./exceed-ai-layer1-belief-engine.md) → [Layer 2: Strike Resolver](./exceed-ai-layer2-strike-resolver.md) → [Layer 3: Neutral IS-MCTS](./exceed-ai-layer3-neutral-ismcts.md) → [Layer 4: Neural Adaptation & League Self-Play](./exceed-ai-layer4-meta-learning-roadmap.md)
> **Canonical Vocabulary:** [GLOSSARY.md](../GLOSSARY.md)

---

## 1. Executive Summary & Root-Cause Postmortem

### 1.1 Why Modern Native Was Conceived
**Modern Native** (`native/` Rust/WASM) was designed to replace **Classic JS** (`game/ai.js`) and power multi-million-game neural self-play ([Layer 4](./exceed-ai-layer4-meta-learning-roadmap.md)) because Classic JS suffers from core conceptual defects that tuning cannot fix:

1. **No shared value scale:** Turn planning (`PLAN_CONFIG.w` in `game/ai.js:4758–4792`), Strike scoring (`takeLMargin`, EX penalties, `wildSwingExpectedValue`), Boost scorers (`game/ai.js:3202–3831`), and coin-flip sub-prompts (`rng() < 0.5` on `sustain_choice`, `optional_gauge_spend`, `optional_retreat`, `may_exceed_choice` at `game/ai.js:2801–2807`) operate on incompatible magic-number scales rather than calibrated win probability.
2. **Unverified regex shadow rules engine:** `evalMatchup` / `evalMatchupDetail` (`game/ai.js:739–1070`) scrape English card prose with ~105 regexes instead of executing rules, silently misjudging multi-clause cards and custom hooks across ~350 literal name checks.
3. **Shallow, static 3-ply horizon:** `planThreeTurns` pre-tabulates exchange scores from the root hand only; future card draws never enter Ply-3 hands, Gauge/Exceed/Ultras are flat scalar bonuses rather than planned goals, and life-race lethal horizons are absent.
4. **Patched, non-equilibrium Strike solving:** `solveMixedStrategy` runs on a non-zero-sum matrix (`rowAzs + rowBzs = -0.5 * penalty ≠ 0`, `game/ai.js:2457–2485`), prunes dominated rows and rescales EX rows *after* solving (breaking equilibrium), evaluates **Wild Swing** via a deterministic threshold outside the matrix (`wsValue > bestScore + takeLMargin`, `game/ai.js:2697`), and disconnects Strike payoffs from neutral planner values.
5. **Unenforced Information Set boundary:** `game/ui.js` passes the raw mutable `Player` object (`meFull`, including the ordered `deck` array) into AI entry points rather than `Engine.getInformationSet(playerId)`.
6. **Zero reproducible evaluation harness:** No checked-in self-play runner exists, 3 AI test suites (`ai-core-architecture`, `ai-economy`, `ai-universal-mechanics`) are omitted from `npm test`, and `game/ai.js:4747` cites a non-existent `test_ai_planner.js`.

### 1.2 What Went Wrong in the Improper Rework (`ADR-0009` → Commit `ee69b4e`)

| Stage | What Happened | Architectural Consequence |
| :--- | :--- | :--- |
| **1. Premature past-tense ADRs** | `ADR-0001`–`0004` documented embedded `.wasm`, an inline Blob Web Worker, and per-fighter **DSL Parity** before Milestone 1 existed. | Left docs claiming systems existed when `native/src/lib.rs` (654 lines) exported only `exceed_ai_protocol_version()`, `scripts/build-game.mjs` had zero `.wasm` steps, and `game/native-ai.js` was synchronous and unregistered in production. |
| **2. `ADR-0009` blocked Milestone 1** | Faced with 672 JS closures across 292 cards and 41 fighters in `game/cards.js`, `ADR-0009` rejected compiling fighters into **Effect IR**. `scripts/export-card-dsl.mjs` stripped all functions and hardcoded `41/41` fighters to `dslParity: 'partial'`. | Without **Effect IR**, Rust could not simulate a single turn or Strike. Clicking `"Modern native"` in `game/shell.html` became a 100% silent fallback to Classic JS. |
| **3. Commit `ee69b4e` bolted approximations onto Classic `game/ai.js`** | Instead of resolving the **Effect IR** blocker, `ee69b4e` re-implemented simplified approximations of Layers 1–3 and welded ~1,800 lines of synchronous Coach UI (`adviseCurrentDecision`, `game/ai.js:7235–8900`) directly into `game/ai.js`, growing it from 3,969 → **9,339 lines**. | Left **3 disconnected codebases**: unused TypeScript Fisher DP (`src/ai/layer1/*`, ~2,770 lines), unused Rust math primitives (`native/src/lib.rs`, 654 lines), and bloated Classic `game/ai.js` (with central instead of noncentral hypergeometric math, non-zero-sum matrices, regex rules evaluation, and coupled Coach UI blocking Classic retirement). |

---

## 2. Resolved Design Decisions & Non-Negotiable Guardrails

Every work item in Phase 0 and Milestones 1–4 is bound by these settled decisions:

1. **Full Rust/WASM Path to Milestone 4 ([ADR-0013](./adr/0013-effect-ir-and-rust-engine-for-layer4-self-play.md)):** We build the declarative **Effect IR** and headless Rust rules engine (`> 15,000 transitions/sec/core`) so Milestone 4 multi-million-game PFSP League self-play and the ~440K-parameter Set-Transformer neural evaluator run natively, while the exact same dependency-free core compiles to `.wasm` for standalone `exceed_poc.html` (`file://`).
2. **Immediate Freeze on Classic JS ([ADR-0012](./adr/0012-enemy-cpu-design-targets.md)):** `ee69b4e` `game/ai.js` receives **zero** new heuristics, regexes, fighter special cases, or Coach additions. Only two containment edits are permitted on `game/ai.js`:
   - Replace the 4 `Math.random()` calls with the injected seeded RNG.
   - Enforce `Engine.getInformationSet(playerId)` at every AI entry point (removing raw `meFull` access).
3. **Rules Oracle & Zero-Mismatch Gate ([ADR-0001](./adr/0001-differential-promotion-gate.md), [ADR-0011](./adr/0011-rules-oracle-is-sole-rules-authority-for-cpu.md)):** `game/engine.js` + `game/cards.js` (validated by `ADR-0009`'s 3-bucket schema check) remains the canonical **Rules Oracle**. Rust executes **Effect IR** opcodes only — zero regexes on card text and zero character-ID rules branches. Each fighter unlocks in **Modern Native** (`dslParity: 'verified'`) only after zero mismatches in differential fuzzing.
4. **Strict Information-Set Isolation ([ADR-0004](./adr/0004-trainer-information-set-isolation.md)):** Both **Enemy CPU** and **Trainer** receive only canonical **Information Set** snapshots (`deckRemainingCounts` unordered multiset + `knownDeckTop`/`knownDeckBottom`, public zones, actor hand; zero opponent private state or own hidden deck order).
5. **Single Win-Probability Equity Scale & Zero Coin Flips:** Every decision — neutral macro-action, Strike row, **Wild Swing**, Force payment, Boost choice, and mid-strike/turn yield (`sustain_choice`, `may_exceed_choice`, `optional_gauge_spend`, `optional_retreat`) — evaluates on one zero-sum win-equity scale $v \in [-1, +1]$ ($v = 2 P(\text{win}) - 1$, terminal KO/second-reshuffle loss $= \pm 1$).
6. **Unpatched Zero-Sum Strike Equilibrium:** Layer 2 solves strictly antisymmetric payoff matrices ($U_{\text{opp}} = -U_{\text{ai}}$) with **Wild Swing** included directly as a candidate row (expected payoff integrated over `knownDeckTop` and remaining own-deck composition). Pre-solve strict row dominance pruning is permitted; **all post-solve row zeroing, EX rescaling, and external Wild Swing thresholds are banned**. Bounded Restricted Nash Response ($\lambda \le 0.25$) is the sole exploitation mechanism.
7. **Bounded-Rationality Difficulty Ladder ([ADR-0012](./adr/0012-enemy-cpu-design-targets.md)):** `Champion`, `Warrior`, and `Student` execute the same planner scaled by iteration budget, Layer 1 belief sophistication, and Quantal Response Softmax temperature $\tau$ — never uniform-random action picks (`rng() < randomness`).
8. **Async Web Worker & Decoupled Trainer ([ADR-0002](./adr/0002-embedded-dependency-free-wasm.md), [ADR-0003](./adr/0003-async-worker-and-sunset-lifecycle.md), [ADR-0004](./adr/0004-trainer-information-set-isolation.md)):** In the browser, **Modern Native** runs inside an inline Blob Web Worker backed by base64-embedded `.wasm` with an `aiThinking` UI lock and anytime millisecond budget. **Trainer**, **Beginner Coach**, and **Study Mode** UI decouple out of `game/ai.js` and call `NativeCpuAI.advise(humanInfoSet)`.
9. **Quantitative Promotion Gate ([ADR-0001](./adr/0001-differential-promotion-gate.md), [ADR-0012](./adr/0012-enemy-cpu-design-targets.md)):** Every promoted milestone and final Classic retirement must pass the checked-in **Strength Benchmark** against frozen `ee69b4e` Classic Champion: **win rate $\ge 52.0\%$, 95% confidence interval lower bound $> 50.0\%$, and mean game length within $\pm 10\%$**.

---

## 3. Phase 0 — Containment, Determinism & Strength Benchmark Harness

> **Goal:** Establish deterministic headless match execution, enforce the **Information Set** boundary, repair test coverage, freeze Classic JS as a reproducible baseline, and align UI honesty before writing any new AI logic.

### 3.1 Engine Determinism, State Hashing & Headless Step Driver
- **Seeded RNG Everywhere:** Audit `game/engine.js` and replace all 4 `Math.random()` calls in `game/ai.js` so a single 64-bit seed produces bit-identical full-game trajectories.
- **Canonical Headless Match Driver:** Extract a single deterministic headless game runner (`Engine.runHeadlessMatch` / `Engine.stepDecision`) driving `startRound`, mulligan/`performChangeCards`, neutral actions, `resolveStrikeSteps` generator yields, modal prompts, and `Reshuffle`/KO termination — replacing the duplicated ad-hoc loops in `tests/ai-economy.test.ts` and `tests/ai-universal-mechanics.test.ts`.
- **Canonical State & Legal-Action Serializer:** Emit deterministic canonical snapshots and FNV-1a 64-bit hashes after every atomic step (matching `native/src/lib.rs:canonical_hash`) to serve as the oracle side of Milestone 1's differential fuzzer.

### 3.2 Information-Set Boundary Enforcement
- Extend `Engine.getInformationSet(playerId)` (`game/engine.js:3584–3594`) so `actor` includes `deckRemainingCounts` (sorted `[cardKey, count]` derived strictly from public zones + actor hand + `knownDeckTop`/`knownDeckBottom`), eliminating the separate ad-hoc calculation in `game/native-ai.js:212–233`.
- Refactor `game/ui.js` (`L259, 646, 674, 740, 826`) and headless runners so neither Classic JS nor `NativeCpuAI` ever receives a raw `Player` instance (`meFull`).
- Add an automated boundary test wrapping AI inputs in revocable/trap `Proxy` assertions (or structural schema assertions) that fail `npm test` if `deck` (ordered array) or any hidden `opponent` field exists on an AI input.

### 3.3 Test Hygiene, UI Honesty & Strength Benchmark Runner
- **Repair `npm test`:** Wire `tests/ai-core-architecture.test.ts`, `tests/ai-economy.test.ts`, and `tests/ai-universal-mechanics.test.ts` into `package.json`'s `test` script; remove the stale `test_ai_planner.js` claim at `game/ai.js:4747`; reconcile `native/README.md` with `tests/native-protocol.test.ts` on tracked `native/generated/card-dsl.json`.
- **Honest Mode Toggle in UI:** In `game/shell.html` / `game/ui.js`, keep `"Modern native"` disabled (with explicit per-fighter `dslParity` status badge) whenever no WASM backend is registered or either selected fighter has `dslParity === 'partial'`.
- **Checked-In Strength Benchmark (`scripts/benchmark-ai.mjs`):**
  - Freeze a benchmark fixture set of **8 archetype-spanning fighter pairs** (Zoner, Rushdown, Grappler, Mix-Up, Setup/Token, Resource/Blood, Stance/Guard, Balanced Shoto) $\times$ **both seats (P1/P2)** $\times$ **200 seeded games per ordered pair** ($3{,}200$ games default; configurable full 41-fighter sweep mode).
  - Record and fail CI/promotion on:
    - Overall & per-archetype win rate + 95% Wilson confidence interval (`WR >= 52.0%`, `CI_low > 50.0%`).
    - Mean & p95 turn count (`within ±10%` of baseline) and Cycle-1 self-mill loss rate (`< 1%`).
    - Action-distribution telemetry (`Strike %`, `Boost %`, `Move %`, `Prepare %`, `ChangeCards %`, `Exceed %`, `WildSwing %`) to catch oscillation early.

---

## 4. Milestone 1 — Declarative Effect IR, Cohort Fighter Migration & Headless Rust Rules Engine

> **Goal:** Replace stripped `card-dsl.json` functions with a complete, character-agnostic **Effect IR** and build the headless Rust state machine in `native/` achieving $> 15{,}000$ transitions/sec/core and $0$ differential mismatches against `game/engine.js`.

### 4.1 Character-Agnostic Effect IR & Choice-Point Architecture
Audit of `game/cards.js` shows **672 closure slots** (568 card-level, 104 character-level; 482 unique bodies) across 317 cards and 41 fighters. To preserve Layer 4's **zero-character-ID** requirement ([Layer 4 §1](./exceed-ai-layer4-meta-learning-roadmap.md)), **Effect IR** decomposes every closure into three declarative layers:

1. **Primitive Effect Opcodes (~65% of closures):** Composable sequences of typed operations (`Advance`, `Close`, `Retreat`, `Push`, `Pull`, `MoveToSpace`, `Draw`, `DiscardFromHand`, `RandomDiscard`, `GainGauge`, `SpendGauge`, `AddToGaugeFromZone`, `GainLife`, `DealDirectDamage`, `GrantAdvantage`, `ModifyStrikeStats`, `GrantImmunity`, `SealCard`, `TransformExceed`, `RevertExceed`, `RevealHandOrTopDeck`) guarded by declarative predicates (`IfInitiating`, `IfExceeded`, `IfRangeWithin`, `IfHit`, `IfDamageDealtAtLeast`, `IfNotStunned`, `IfAtArenaEdge`, `IfGaugeAtLeast`, `IfHandSizeAtMost`, `IfSideSwapped`).
2. **Typed Interactive Choice Points (~20–25% of closures):** Mirroring `game/engine.js`'s `resolveStrikeSteps` generator `yield` points, the Rust state machine pauses cleanly at explicit `PendingChoice` variants (`ChooseForcePayment`, `ChooseMoveDestination`, `OptionalSpendGauge`, `OptionalSpendForce`, `ChooseCardInZone`, `SustainBoostChoice`, `MayExceedChoice`, `MayInitiateStrikeAfterBoost`, `ChooseDeckTopOrBottomOrder`). Every `PendingChoice` enumerates exact legal responses so Layer 2/Layer 3 evaluate them as first-class decision nodes without coin flips.
3. **Parameterized Mechanic Subsystems (~10–15% exotic closures):** Spatial board tokens (`TokenKind`: range-origin / hazard / blocker / collectible, mapping directly to Layer 4 `X_spatial` channels `7..14` for Zato-1 Eddie, Jack-O, Rachel, Shovel Knight, Faust/Platinum items), custom secondary counters (`Overdrive` / Blood / Drive / Astral readiness, mapping to `X_global` transform channels), and deck-purge Wild Swing modifiers (Leo / I-No) — all parameterized by data descriptors in `Fighter_Kit_Primitives` rather than `if fighter == "zato"`.

### 4.2 Dual-Source Migration & Schema Export (`scripts/export-card-dsl.mjs`)
- Keep `game/cards.js` as the live JS **Rules Oracle** during migration while attaching declarative `ir` blocks alongside (or compiling canonical builders into both JS closures and `card-dsl.json` opcodes) validated at build time by `scripts/validate-card-schema.mjs`.
- Update `scripts/export-card-dsl.mjs` so a fighter's `dslParity` flips from `'partial'` to `'verified'` **only** when:
  1. Every card and character hook on that fighter compiles to **Effect IR** with zero unrepresented closures, and
  2. The fighter passes the Milestone 1 differential fuzz suite with `0` mismatches.

### 4.3 Four-Cohort Fighter Verification Schedule (41 Fighters)

| Cohort | Target Fighters (~Count) | Mechanics Verified in Rust Engine | Unlock Milestone |
| :--- | :--- | :--- | :--- |
| **Cohort A: Core Fundamentals** | ~8 balanced fighters (e.g., Ryu, Ken, Luke, Ky, Giovanna, Cammy, Jin, Ragna-style fundamentals) | Full 9-space board, Force/Gauge economy, Boosts, Cancels, **Trigger Timeline** (`Reveal & Speed → Faster → Slower/Stun → Cleanup`), **Advantage**, **Reshuffle** loss rule, standard **Exceed**. | Unlocks end-to-end M2 + M3 vertical slice & WASM Worker proof early. |
| **Cohort B: Strike Modifiers & Stances** | ~14 fighters (e.g., Sol, Sagat, Noel, Vega, Ramlethal, May, Baiken, Potemkin, Zangief) | `Critical`, `canInitiateFaceUp` / `faceUp` bonuses, `setTimeOption`, edge/corner passives, `rangeImmuneRanges`, `blocksOpponentPassThrough`, `selfArmorZero`, `afterStunCheck`. | Validates Layer 2 factored Strike macro-rows. |
| **Cohort C: Deck Order & Custom Resources** | ~11 fighters (e.g., Anji, Nagoriyuki, Leo, I-No, Chipp, Millia, C. Viper, Testament) | `knownDeckTop`/`Bottom` stacking, Parry/hand-reveal exclusions (`knownHand`, `excludedFromHand`), `Overdrive`/Blood/revert triggers, modified **Wild Swing** pipelines. | Validates full Layer 1 hard-zone exclusions + deck-order fidelity. |
| **Cohort D: Spatial Tokens & Exotic Kits** | ~8 fighters (e.g., Zato-1/Eddie, Jack-O, Happy Chaos, Platinum/Faust-style item/trap/seal/Astral kits) | Multi-entity spatial tokens, remote range origin, `sealAfterUse` / `neverLeavesPlay`, Astral win conditions. | Completes `41/41` `verified` roster parity for M3 Classic sunset & M4 League training. |

### 4.4 Differential Promotion Fuzzer (`scripts/fuzz-differential.mjs`)
- Drives both `game/engine.js` and `native` (`exceed-ai-core` CLI / Node WASM harness) across **1,000,000 seeded transitions** per cohort promotion (mixing uniform-random legal moves, scripted edge-case micro-scenarios, and heuristic playouts).
- Asserts after every micro-step:
  1. Exact match on legal action set (`ActionLegality`),
  2. Exact canonical state hash equality across all 7 card zones, life, positions, tokens, Advantage, Gauge, Exceed/Overdrive state, and pending choice prompts,
  3. Exact `Engine.getInformationSet(p)` parity,
  4. Card-conservation invariant ($30$ deck cards + character state accounted for at every step),
  5. Single-core native Rust benchmark throughput **$> 15{,}000$ transitions/sec**.

---

## 5. Milestone 2 — Rust Layer 1 (Exact Belief Engine) & Layer 2 (Zero-Sum CFR+ Strike Resolver)

> **Goal:** Port the complete Fisher Noncentral Bayesian belief engine into Rust (sunsetting `src/ai/layer1/*`) and build a strictly zero-sum, unpatched game-theoretic Strike & Defense solver over real Rust rules transitions.

### 5.1 Rust Layer 1 Belief Engine & `src/ai/layer1/*` Sunset ([ADR-0003](./adr/0003-async-worker-and-sunset-lifecycle.md))
- Extend `native/src/lib.rs`'s uniform `BeliefState` into the full [Layer 1 specification](./exceed-ai-layer1-belief-engine.md):
  - Hard zone conservation (`knownHandKeys`, `excludedHandKeys`, `knownDeckTop`, `knownDeckBottom`, public `Discard`, `Gauge`, `Boosts`, `Sealed`).
  - Log-odds behavioral updater (`BayesianUpdater`: movement range tells, Boost/Prepare tells, Gauge-holding tells, designed to blend seamlessly with Milestone 4's neural Auxiliary Belief Head via $\gamma_{\text{NN}}$).
  - Exact $O(C \cdot H^2)$ **Fisher's Noncentral Hypergeometric Dynamic Programming** compiler computing exact marginals $P(c \in H_{\text{opp}})$, $P(\text{EX}(c) \subseteq H_{\text{opp}})$, and top-deck Wild Swing distributions.
  - Rejection-free `sample_determinization` ($< 2\ \mu\text{s}$/sample in Rust) sampling consistent `(OppHand, OppDeckOrder, OwnHiddenDeckOrder)` worlds while preserving `knownDeckTop`/`Bottom`.
- **Parity & Deletion Gate:** Run the existing `tests/belief-engine.test.ts` oracle suite differentially against Rust WASM (`< 1e-12` vs brute-force enumeration, 12,000-sample empirical convergence, 41-fighter pool conservation). Upon 100% pass, **delete `src/ai/layer1/*`**.

### 5.2 Rust Layer 2 Zero-Sum Strike & Defense Resolver
- **Factored Candidate Rows ($\mathcal{A}_{\text{AI}}$):**
  - Enumerate legal `(cardKey, isEX, spendCrit, spendSetTimeOption, faceUp, optionalBeforeMoveTarget)` macro-rows from the actor's hand **plus one explicit `WildSwing` row** (whose cell payoff is the exact probability-weighted expectation over `knownDeckTop[0]` if known, else remaining `deckRemainingCounts`, including reshuffle-trigger consequences).
- **Real Engine Payoff Construction ($U_{ij} \in [-1, +1]$):**
  - Resolve each `(row_i, opp_col_j)` pair directly through the Milestone 1 Rust **Effect IR** Strike state machine (resolving mid-strike `PendingChoice` yields with the shared win-equity micro-policy rather than coin flips) and evaluate the resulting post-cleanup state $s'_{ij}$ with the pluggable `Evaluator` trait ($v \in [-1, +1]$, terminal KO $= \pm 1$).
  - Enforce **strict antisymmetry**: $U_{\text{opp}}(i, j) = -U_{\text{ai}}(i, j)$.
- **Pre-Solve Pruning & Dual CFR+ Solver ([Layer 2](./exceed-ai-layer2-strike-resolver.md)):**
  - Apply **pre-solve** strict row dominance pruning ($U_{i', j} < U_{i, j} - \epsilon$ across all reachable columns $j$).
  - Solve via **Sampled-Type Harsanyi CFR+** (full real-time Strike decisions, $< 5\text{ ms}$ p99) and **Availability-Capped Water-Filling CFR+** ($< 0.2\text{ ms}$ inside Layer 3 IS-MCTS rollouts) constrained by Layer 1's exact marginal caps $w_j$.
  - Optional opponent exploitation enters *only* through Restricted Nash Response ($\lambda \in [0, 0.25]$ once sufficient opponent Strike reveals are observed) *inside* the solver — **zero post-solve row zeroing, EX rescaling, or external Wild Swing thresholds**.

---

## 6. Milestone 3 — Rust Layer 3 (SO-ISMCTS), Web Worker Runtime, Trainer Migration & Classic Sunset

> **Goal:** Build full neutral information-set search on one win-probability scale, embed the dependency-free `.wasm` inside an async Web Worker, decouple **Trainer / Coach** onto `NativeCpuAI.advise()`, verify across all 41 fighters, and delete `game/ai.js`.

### 6.1 Single-Observer IS-MCTS & Unified Choice-Point Policy ([Layer 3](./exceed-ai-layer3-neutral-ismcts.md))
- **SO-ISMCTS with Availability-Normalized PUCT:**
  - Each simulation samples a valid determinization $d_k \sim \text{BeliefState}$ at the root and traverses shared **Information Set** nodes tracking both visit count $N(u, a)$ and availability count $N_{\text{avail}}(u, a)$.
  - **Asymmetric Observability:** Opponent decision nodes inside the search tree observe only `publicInfoOf(AI)` — eliminating Strategy Fusion and Non-Locality.
- **Canonical Action Factoring (`ForcePruner`):**
  - Upgrade `native/src/lib.rs:choose_force_payment` into the full 0/1 knapsack `ForcePruner` over Hand + Gauge (preserving EX pairs, 2-Force Ultra efficiency, and reach coverage) so `Move`, `Boost`, and `ChangeCards` collapse from $2^{|H|}$ subsets to canonical macro-actions ($B_{\text{eff}} \le 16$).
- **Layer 2 Strike Coupling in Neutral:**
  - Evaluating `InitiateStrike` inside the neutral tree calls Layer 2 Water-Filling CFR+ to obtain the true simultaneous-reveal mixed game value $V^*_{\text{Strike}}$ rather than Classic JS's pessimistic $\max_i \min_j$, curing passive stalling on mix-up fighters.
- **Unified Win-Equity Evaluation Across All Prompts:**
  - Every `PendingChoice` (`MayExceedChoice`, `SustainBoostChoice`, `OptionalSpendGauge`, `OptionalRetreat`, `MayInitiateStrikeAfterBoost`, mulligan / `ChangeCards`) runs through the exact same `Evaluator` / search tree — **zero `rng() < 0.5` coin flips anywhere**.

### 6.2 Pluggable `Evaluator` Trait & Calibrated Bootstrap Evaluator
- Define `pub trait Evaluator { fn evaluate(&self, state: &PerspectiveState) -> EvalOutput; }` in Rust (`EvalOutput`: scalar win equity $v \in [-1, +1]$, neutral action prior logits, dynamic hand-card boost logits, optional soft belief log-odds).
- Implement `BootstrapEvaluator` for Milestone 3: a clean, character-agnostic potential function mapped to win equity $v = \tanh(\Delta \Phi / S(\text{life}_{\text{AI}}, \text{life}_{\text{Opp}})) \in [-1, +1]$ whose small parameter vector ($\le 24$ character-agnostic mechanic weights) is fitted by logistic regression on Phase 0/M2 self-play outcomes rather than hand-tuned by symptom.

### 6.3 Bounded-Rationality Difficulty Ladder (`Student` / `Warrior` / `Champion`)

| Parameter | **Student** | **Warrior** | **Champion** |
| :--- | :--- | :--- | :--- |
| **SO-ISMCTS Budget** | 1-ply / 48 iterations | 2-ply / 250 iterations | Full anytime budget (1,500–4,000 iterations, 50–120 ms) |
| **Layer 1 Belief Mode** | Unweighted unseen pool (no discard counting or soft tells) | Exact public card conservation ($\beta_{\text{tells}} = 0$) | Full Bayesian Fisher Noncentral DP + bounded RNR ($\lambda \le 0.25$) |
| **Selection Temperature ($\tau$)** | QRE Softmax $\tau = 0.35$ (human-like suboptimal picks, zero suicidal out-of-range Ultra whiffs) | QRE Softmax $\tau = 0.12$ | Exact Nash mix (Strikes) / max-visit or low-$\tau$ root policy (Neutral) |

### 6.4 Dependency-Free Embedded WASM & Async Inline Blob Web Worker ([ADR-0002](./adr/0002-embedded-dependency-free-wasm.md), [ADR-0003](./adr/0003-async-worker-and-sunset-lifecycle.md))
- Export the linear-memory C ABI from `native/src/lib.rs` (`exceed_ai_init_roster`, `exceed_ai_choose_action`, `exceed_ai_advise`, `exceed_ai_protocol_version`) with zero external crates (`no wasm-bindgen`, `no serde`).
- Update `scripts/build-game.mjs` to compile `wasm32-unknown-unknown --release` (or verify checked-in `.wasm` reproducibility), base64-encode the binary into `exceed_poc.html`, and bundle an inline `Blob` Web Worker.
- Refactor `game/native-ai.js` from synchronous calls to an async Worker request/cancel protocol with:
  - Priority preemption (**Enemy CPU** turn requests cancel background **Study Mode** jobs),
  - Strict `aiThinking` UI input lock in `game/ui.js` so human clicks never race animations,
  - Synchronous direct `.wasm` instantiation path preserved for deterministic Node tests, differential fuzzing, and `scripts/benchmark-ai.mjs`.

### 6.5 Trainer / Coach Decoupling & Classic `game/ai.js` Sunset ([ADR-0003](./adr/0003-async-worker-and-sunset-lifecycle.md), [ADR-0004](./adr/0004-trainer-information-set-isolation.md))
- Extract UI rendering and plain-language formatting for **Beginner Coach** and **Study Mode** out of `game/ai.js` (`L7235–8900`) into a pure presentation module (`game/coach.js`) driven exclusively by `NativeCpuAI.advise(Engine.getInformationSet(humanId))` evaluated at `Champion` ($\lambda = 0$) with strict human **Information Set** isolation (unlocking dual-perspective ground truth only after `game_over`).
- **Classic JS Retirement Gate:** Once all `41/41` fighters hold `dslParity: 'verified'`, every modal/strike/boost prompt resolves natively, `Champion > Warrior > Student` monotonicity holds, and Milestone 3 `Champion` passes the **Strength Benchmark** against frozen `ee69b4e` Classic Champion ($\ge 52\%$ WR, 95% CI $> 50\%$, turn count within $\pm 10\%$), **delete `game/ai.js`** (leaving only a tiny legal-action fallback guard if WebAssembly is disabled in a host browser).

---

## 7. Milestone 4 — Multi-Million-Game PFSP League Self-Play & Set-Transformer Neural Evaluator

> **Goal:** Train the character-agnostic ~440K-parameter Set-Transformer value/policy/belief network over millions of native Rust self-play games ([Layer 4 Specification](./exceed-ai-layer4-meta-learning-roadmap.md)) and deploy a quantized `NeuralEvaluator` behind the `Evaluator` trait.

### 7.1 High-Throughput Native Self-Play & Batched Inference Pipeline
- **Feature Encoder in Rust (`StateEncoder`):** Deterministically encode any `PerspectiveState` + Layer 1 `BeliefState` + **Effect IR** card descriptors into Layer 4's five character-agnostic tensors (horizontally mirrored so actor's corner is always **Arena Space** `0`):
  - `X_spatial` $\in \mathbb{R}^{9 \times 18}$ (occupancy, geometry, threat map, token slots A & B, space modifiers),
  - `X_global` $\in \mathbb{R}^{38}$ (life/lethal geometry, Force/Gauge/Reshuffle fatigue, tempo/cancel, Exceed/Overdrive/stance primitives),
  - `AI_Hand_Set` $\in \mathbb{R}^{\le 9 \times 48}$, `Opp_Belief_Set` $\in \mathbb{R}^{\le 18 \times 48}$, `Public_Zones_Set` $\in \mathbb{R}^{\le 32 \times 48}$,
  - `Fighter_Kit_Primitives` $\in \mathbb{R}^{2 \times 24}$.
  - **Architecture test:** Assert zero fighter-name / fighter-ID inputs anywhere in `StateEncoder`.
- **Multi-Threaded Actor + Batched GPU/ONNX Inference Loop:**
  - Native Rust multi-threaded SO-ISMCTS self-play actors accumulate $B = 32$ leaf states per worker via Virtual Loss ($N \leftarrow N + 3,\ W \leftarrow W - 3$), push packed `float32` tensors through a lock-free ring buffer to batched PyTorch/TensorRT/ONNX inference ($< 0.5\text{ ms}$ GPU / $< 1.2\text{ ms}$ INT8 CPU per batch), and stream completed trajectories to a **2M-transition stratified replay buffer** bucketed by `(archetype_pair, game_phase, is_exceeded)`.
  - Layer 2 CFR+ remains the exact tactical solver at `InitiateStrike` nodes — neural evaluation never replaces simultaneous-reveal Nash mixing, and $V_{\text{GTO}}$ anchors the value loss.

### 7.2 Three-Phase League Training Curriculum
1. **Phase 1 — Supervised Teacher Warm-Start (100K Games):** Train the ~440K-parameter Set-Transformer + 1D-ConvRes + Pointer-Attention Boost head on M3 (`BootstrapEvaluator` + Layer 2 CFR+) trajectories `(state → outcome z, π_MCTS, Layer 2 V_GTO, public-only opp hand y_hand)` to bypass cold-start deck-out stalls.
2. **Phase 2 — PFSP League Self-Play (2M–10M Games):**
   - Hold out **4 diverse fighters** across distinct archetypes strictly excluded from training to measure true zero-shot generalization; train across the remaining **37 verified fighters** (stage-ramped from 8 core fighters → 37 fighters).
   - Run a 6-agent StarCraft-style League (**2 Main Agents** with Prioritized Fictitious Self-Play $P(\text{opp}) \propto (1 - \text{WR})^2$, **2 Main Exploiters**, **2 League Exploiters**) to prevent rock-paper-scissors meta-cycling across Zoners, Rushdown, Grapplers, and Setup kits.
3. **Phase 3 — Public-Only Auxiliary Belief Distillation:** Train the Auxiliary Opponent Belief Head strictly on public trajectories (zero private-hand leakage) and blend its clipped log-odds ($\gamma_{\text{NN}}$) into Rust Layer 1's `logWeights` ahead of exact Fisher Noncentral DP conservation.

### 7.3 Standalone Quantized Deployment (`NeuralEvaluator`)
- Export trained weights as a compact quantized **INT8** binary (~450 KB) and implement pure dependency-free INT8 matrix/attention kernels (`NeuralEvaluator` implementing `Evaluator`) inside `exceed-ai-core` so standalone `exceed_poc.html` runs neural-guided SO-ISMCTS inside the existing inline Blob Web Worker with zero external runtime dependencies (plus optional full-batch ONNX CLI runner for heavy offline analysis).

---

## 8. Execution Dependency Graph & Acceptance Gates

```mermaid
flowchart TD
    P0["Phase 0: Containment & Harness<br/>- Freeze Classic ai.js (ee69b4e)<br/>- Seeded RNG + InfoSet Isolation<br/>- Repair npm test + Honest UI Toggle<br/>- Checked-in Strength Benchmark"]
    M1A["M1 (Cohort A: 8 Core Fighters)<br/>- Effect IR Opcodes + Choice Points<br/>- Rust Rules Core (>15k trans/s)<br/>- 1M-Step Differential Fuzzer (0 mismatches)"]
    M2["M2: Rust Layer 1 + Layer 2<br/>- Fisher Noncentral Bayesian DP in Rust<br/>- Delete src/ai/layer1/* (<1e-12 parity)<br/>- Zero-Sum Factored CFR+ incl. Wild Swing"]
    M3A["M3 Vertical Slice (Cohort A)<br/>- SO-ISMCTS + ForcePruner + BootstrapEvaluator<br/>- Embedded WASM + Async Blob Web Worker<br/>- Bounded-Rationality Tiers"]
    M1BCD["M1 (Cohorts B -> C -> D: All 41 Fighters)<br/>- Modifiers, Deck Order, Overdrive, Spatial Tokens<br/>- 41/41 dslParity = verified (0 mismatches)"]
    M3SUN["M3 Full Roster & Classic Sunset<br/>- Decouple Coach/Trainer -> NativeCpuAI.advise()<br/>- Beat Frozen ee69b4e Classic (>=52% WR, CI>50%)<br/>- Delete game/ai.js"]
    M4["M4: League Self-Play & Neural Evaluator<br/>- 100K Teacher Bootstrap -> 2M-10M PFSP League<br/>- ~440K Set-Transformer + Belief Distillation<br/>- INT8 Pure-Rust NeuralEvaluator in WASM"]

    P0 --> M1A
    M1A --> M2
    M1A --> M1BCD
    M2 --> M3A
    M3A --> M3SUN
    M1BCD --> M3SUN
    M3SUN --> M4
```

### Summary of Hard Promotion Gates

| Phase / Milestone | Hard Quantitative Acceptance Gate | Retired / Deleted Legacy Artifact |
| :--- | :--- | :--- |
| **Phase 0** | 100% deterministic seeded replays; `0` raw `Player` / ordered-deck leaks into AI; all 14 test files green in `npm test`; baseline `ee69b4e` tournament stats checked in. | Dead `"Modern native"` active toggle on unverified matchups; phantom `test_ai_planner.js` claim. |
| **Milestone 1** | **$0$** rules, legality, Force, or `InformationSet` mismatches across **$1\text{M}$** differential fuzz transitions per cohort; **$> 15{,}000$** transitions/sec/core in Rust; `41/41` fighters `verified` by Cohort D. | Stripped function-less `card-dsl.json` stubs (`partial` fallback path once `41/41` verified). |
| **Milestone 2** | Rust Layer 1 marginals within **$< 10^{-12}$** of brute force & 12,000-sample convergence across 41 fighters; Layer 2 p99 real-time Strike solve **$< 5\text{ ms}$** ($< 0.2\text{ ms}$ rollout), duality gap $\epsilon_{\text{Nash}} \le 10^{-3}$. | **`src/ai/layer1/*` deleted** ([ADR-0003](./adr/0003-async-worker-and-sunset-lifecycle.md)). |
| **Milestone 3** | Turn latency **$50\text{–}150\text{ ms}$** in Web Worker (`0` main-thread frame blocks); strict Elo ladder `Champion > Warrior > Student`; **Strength Benchmark** vs frozen `ee69b4e` Classic Champion **$\ge 52.0\%$ WR** (95% CI $> 50.0\%$, mean turns within $\pm 10\%$, self-mill $< 1\%$); all Coach/Study flows via `NativeCpuAI.advise()`. | **`game/ai.js` (9,339 lines) deleted** ([ADR-0003](./adr/0003-async-worker-and-sunset-lifecycle.md)). |
| **Milestone 4** | **$+200$ Elo** ($\ge 76\%$ WR) over M3 `BootstrapEvaluator` across 37 training fighters; **$< 15\%$** WR drop on **4 held-out fighters** (zero-shot transfer); **$\ge 12\%$** Strike-reveal cross-entropy gain from Auxiliary Belief Head; batched inference **$< 0.5\text{ ms}$** GPU / standalone INT8 WASM within Web Worker budget. | `BootstrapEvaluator` demoted from default to lightweight fallback/teacher baseline. |
