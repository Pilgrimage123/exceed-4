# CPU AI Core Architectural Analysis & Modern JS/TS Blueprint

> **Scope & Mandate:** Architectural diagnosis of the Exceed Fighting System **Enemy CPU** (`game/ai.js`, `game/native-ai.js`, `src/ai/layer1/*`, `native/src/lib.rs`, and `docs/exceed-ai-layer1..4*.md`), cross-referenced against empirical benchmark data (`fighter_rating.md`), post-mortem retrospectives (`docs/ai-mechanics-retrospective.md`, `docs/recommended-fighters-ai-analysis.md`, `docs/ggst-ai-findings-and-suggestions.md`), the live **Rules Oracle** (`game/engine.js`, `game/cards.js`, `game/preview.js`), and [ADR-0014](./adr/0014-modern-js-ts-planner-on-headless-rules-oracle.md).  
> **Canonical Vocabulary:** [GLOSSARY.md](../GLOSSARY.md)

---

## Executive Verdict

**Yes — there are fundamental architectural flaws at the core of Classic JS (`game/ai.js`), AND the 41-fighter Rust Effect IR + 10M-game Set-Transformer plan (`ADR-0002`, `ADR-0013`) is the wrong cure.**

The codebase is not hitting a "heuristic ceiling" that requires a 41-fighter Rust rewrite or 10M games of deep RL. It is bleeding win rate from concrete architectural bugs in **Classic JS** (`game/ai.js`, now **9,339 lines** after commit `ee69b4e` welded ~1,800 lines of synchronous **Trainer**/**Beginner Coach** UI into it), while the hardest pieces — the authoritative generator **Rules Oracle** (`game/engine.js` + `game/cards.js`) and exact Fisher Noncentral Hypergeometric belief sampling (`src/ai/layer1/*` at `6.1 µs`/sample in V8) — are already sitting right here in JS/TS.

### Empirical Signature (`fighter_rating.md` §3 — 152 Games / 41 Fighters)

| Roster Quadrant (`fighter_rating.md` §3) | Example Fighters & Empirical Win Rates | Why Classic JS Produces This Outcome |
| :--- | :--- | :--- |
| **Quadrant II:** High Rules Complexity, Forgiving Execution *(Passive / Self-Contained Value)* | **Axl Low (`87.5%`)**, **Nagoriyuki (`87.5%`)**, **Fight (`87.5%`)**, **Nu-13 (`75.0%`)**, **Ragna (`75.0%`)**, **Leo (`75.0%`)** | Power budget lives in passive stat/range overrides or fat single-card numbers that fire at depth 1 without multi-turn setup, hand cycling, or resource-cannibalizing micro-choices. |
| **Quadrant I & III:** Setup-Dependent, Resource-Cannibalizing, or Breakpoint-Sensitive Kits | **Anji Mito (`0.0%`, 0–8)**, **Sol Badguy (`12.5%`, 1–7)**, **Noel Vermillion (`12.5%`, 1–7)**, **Baiken (`14.3%`, 1–6)**, **Chipp (`14.3%`, 1–6)**, **Jack-O (`14.3%`, 1–6)**, **C. Viper (`25.0%`, 2–6)**, **Millia (`25.0%`, 2–6)**, **Vega (`25.0%`, 2–6)**, **Zato-1 (`37.5%`, 3–5)** | Power budget requires state-conditioned multi-step planning (planting Eddie at $t$ to cash in at $t+1$, cycling bricked hands, or paying Force/Gauge only when an exact Speed/Guard/Stun breakpoint flips). **Classic JS** is structurally blind to these dependencies. |

### The False Dichotomy: Kill Both "Classic JS" and "Rust Effect IR"

Choosing between **Classic JS** and **Modern Native** (Rust **Effect IR**) is a false dichotomy. The algorithmic stack (Layer 1 Fisher DP beliefs, Layer 2 Zero-Sum Water-Filling CFR+, Layer 3 SO-ISMCTS, QRE Softmax difficulty) is sound; the Rust rules port + 10M-game Set-Transformer runtime is the bottleneck.

| Component | Verdict | Why |
| :--- | :--- | :--- |
| **Classic JS (`game/ai.js`, 9,339 lines)** | **Freeze as Benchmark Baseline, Then Delete** | Regex shadow evaluator, static root-hand table, pessimistic Max-Min in neutral, non-zero-sum regret matching, and welded synchronous **Trainer** UI. Keep frozen (`ee69b4e` + RNG/**Information Set** containment) solely as the **Strength Benchmark** opponent until the **Promotion Gate** passes. |
| **Rust Rules Engine (`native/` + Effect IR + 10M Set-Transformer)** | **Abandon & Retire** | `src/ai/layer1` already runs at `6.1 µs` in V8. Porting 41+ fighters and 672 imperative JS closures into Rust creates a duplicate rules engine sync nightmare for zero practical gain. Port the ~300 lines of pure CFR+/PUCT math from `native/src/lib.rs` into TypeScript and archive/remove `native/`. |
| **Modern Planner in JS/TS (`src/ai/*` + `Engine.cloneForSearch` in Inline `Blob` Web Worker)** | **Build This** | Runs all 41 fighters on Day 1 directly over `game/engine.js` (**Headless Forward Model**), preserves zero-server `file://` standalone `exceed_poc.html`, decouples **Trainer**/**Study Mode** via async `advise()`, and calibrates character-agnostic value weights via 25K–50K Node `worker_threads` self-play. |

---

## Part I: The 7 Fundamental Core Flaws in Classic JS

1. **The Shadow Rules Engine & Regex-Scraping Anti-Pattern:**
   - `game/engine.js` is the authoritative generator-based **Rules Oracle** (`*resolveStrikeSteps`), and `game/preview.js` (`SimulateStrikePreview`, 1,219 lines) is a separate **single-sided fog-of-war UI projection** (it builds `makeSimPlayer` / `fakeEngine` and never clones `Engine` or runs `*resolveStrikeSteps`).
   - Meanwhile, `game/ai.js` cannot execute `game/engine.js`. Its combat/action evaluators (`evalMatchupDetail`, `planApplyMyAction`, `parseBeforeMoverSpec`, `parseHitAndAfterSpecs`, `parseOnExceedPlan`, `parseOnCancelPlan`, `economyHookValue`) scrape English prose (`card.text`, `card.boostText`, `char.exceedText`) with ~105 regular expressions. Multi-sentence clauses after periods, custom `hooks.before`/`hit`/`after` closures, and display typos propagate directly into blind combat math.
2. **Static Root-Hand Pre-Tabulation (`buildPlanContext`) in the 3-Turn Planner:**
   - `planThreeTurns` precomputes a static `exchangeDetail(dist, mods, myExceeded, iInitiate, usedMask)` lookup table from the **root hand** and tracks `st.hand` and `st.gauge` as floats. Cards drawn at Ply 1 (`Prepare`, `Change Cards`, `Draw` Boosts) never enter the Ply-3 hand.
   - `exchangeDetail` also discards exact **Arena Space** coordinates `(myPos, oppPos)` and passes `eddiePositions: null`, fabricating `myPos = oppPublic.pos ± dist` against root `oppPublic.pos`. This blinds the planner to Zato-1's Eddie setups (`37.5%`), Vega's edge passives (`25.0%`), and corner-pin/cross-up geometry (Sol `12.5%`, Cammy).
3. **Pessimistic Pure Max-Min in Neutral vs. Simultaneous Mixed Nash in Strikes:**
   - `exchangeDetail` values neutral `Strike` initiation via pure Max-Min ($\max_{a} \mathbb{E}[\min_{b} U(a, b)]$), physically assuming the opponent sees the AI's card face-up and picks their hard counter. By Von Neumann's Minimax Theorem ($\max_a \min_b U < \max_\sigma \min_\tau \sigma^T U \tau$), mix-up/speedster fighters (**Chipp `14.3%`, Millia `25.0%`, Noel `12.5%`, C. Viper `25.0%`, Baiken `14.3%`**) score negative expected value for initiating Strikes and stall passively instead of cashing in on unreactable 50/50s.
4. **The Split-Brain 4-Stage Pipeline & Coin-Flip Yields:**
   - Neutral planning assumes float Force-per-card; a separate Stage-2 knapsack later picks Force discards; `chooseStrikeSelection` re-samples opponent hands and delegates `chooseFaceUp` (Sagat, Happy Chaos) and `shouldPaySetTimeOption` (Noel, Ramlethal) to post-hoc checks while evaluating **Wild Swing** via an outside-matrix threshold; and `*resolveStrikeSteps` generator yields (`grasp_move`, `block_force`, `sustain_choice`, `optional_gauge_spend`, `optional_retreat`) fall back to local greedy rules or `rng() < 0.5` coin flips.
5. **Non-Zero-Sum General-Sum Regret Matching & Uncalibrated Weight Soup:**
   - `solveMixedStrategy` runs simultaneous external regret matching on a general-sum bimatrix ($A + B \neq 0$ from asymmetric hit-tempo bonuses and unshared resource penalties), which converges only to Coarse Correlated Equilibria (CCE), not Nash equilibria. `planEvaluate` sums unanchored damage points alongside ad-hoc `st.quality` patches (`+0.55`, `-0.70`, etc.).
6. **Three-Runtime Fragmentation & 9,339-Line Monolith:**
   - `src/ai/layer1/*` (~1,200+ lines of tested TS Fisher DP) sits unused in live play; `native/src/lib.rs` (655 lines) implements only 5 isolated math functions with no rules engine; and commit `ee69b4e` welded ~1,800 lines of synchronous **Trainer**/**Beginner Coach** UI (`adviseCurrentDecision`) into `game/ai.js`, growing it to 9,339 lines.
7. **Uniform $\epsilon$-Random Blunders (`AI_DIFFICULTIES`):**
   - Injecting `rng() < randomness` (`Warrior 20%`, `Student 40%`) at every micro-prompt compounds to $(1 - 0.40)^5 = 7.7\%$ clean multi-step turns at `Student` and causes immersion-breaking blunders (Range-1 **Ultra** at Range 6, pitching Ultras for 1 Force).

---

## Part II: The 5 Core Choices & Guardrails Against the 2 Practical Traps

### Core Choice 1: True Headless Forward Model Directly on `game/engine.js`

1. **Silent `Engine` & Fast Struct Clone (`Engine.cloneForSearch(determinization)`):**
   - Add `silent: true` mode to `game/engine.js` (suppressing `this.events`, `this.log`, and global `EventBus` emissions) and a lightweight `Engine.cloneForSearch(determinization)` that copies player scalars (`pos`, `life`, `exceeded`, `reshuffleUsed`, `eddiePos`, `astralCard`, `overdrive`) and shallow-copies immutable card-reference arrays (`hand`, `deck`, `discard`, `gauge`, `boostsInPlay`, `sealedCards`).
   - Extract neutral action legality and step transitions (`getLegalNeutralActions`, `applyNeutralStep`, handling Force payments, Boosts, Cancels, `extraActionsRemaining`, and end-of-turn draw/discard-to-7) out of `game/ui.js` onto `Engine` itself so IS-MCTS steps real multi-turn neutral + Strike transitions.
   - Leave `game/preview.js` untouched for single-sided fog-of-war UI hover projections.
2. **One Shared Deterministic Yield Micro-Policy (`resolveStrikeYield`):**
   - `*resolveStrikeSteps` in `game/engine.js` yields **8 distinct prompt types**: `optional_retreat`, `grasp_move`, `block_force`, `optional_force_spend_pow`, `optional_gauge_spend`, `hadoken_recycle_choice`, `sustain_choice`, and `sustain_choice_paid`.
   - Handle all 8 yields with one shared, zero-coin-flip `resolveStrikeYield(yieldReq, engineState, perspective)` that evaluates discrete options (lethal/stun survival thresholds on `block_force`/`optional_force_spend_pow`, target **Arena Space** coverage on `grasp_move`, continuous retention on `sustain_choice_paid`) using the fast post-Strike potential `Φ_post(s')`. Use this exact same function inside headless matrix cells **and** when `GameController` resolves live **Enemy CPU** mid-strike prompts.

### Core Choice 2: Strictly Zero-Sum Factored Strike Matrix *(Guarding Against Trap 2)*

- **Trap 2 (Over-Factoring Strike Matrix Rows):** Expanding `(card, isEX, spendCrit, spendSetTimeOption, faceUp, beforeMoveTarget)` can balloon a 7-card hand into 40+ rows before dominance pruning, multiplying headless engine calls.
- **The Fix:**
  1. Factor **only** `(single | ex | wild_swing)` × **binary, high-impact pre-reveal commitments** when legal and non-no-op: `spendCrit` (Street Fighter `1` **Gauge** when card/character has a real Critical clause), `faceUp` (Sagat / Happy Chaos *Steady Aim*), and `spendSetTimeOption` (Noel Drive, Ramlethal, Giovanna, Nagoriyuki). Keep continuous movement (`Before: Move up to N`) inside `resolveStrikeYield` unless crossing a concrete range band or corner boundary.
  2. Include **Wild Swing** directly as a matrix row (integrating over `knownDeckTop[0]` if known, else expected value over `deckRemainingCounts` + reshuffle-loss risk), eliminating external `takeLMargin` thresholds.
  3. Apply **pre-solve strict row dominance pruning**, enforce strict antisymmetry ($U_{\text{opp}} = -U_{\text{ai}} \in [-1, +1]$), and solve via **Sampled-Type Harsanyi CFR+** ($K = 48$ hands at root Strike, `< 15–30 ms`) and **Availability-Capped Water-Filling CFR+** (inside neutral search).

### Core Choice 3: Single-Observer IS-MCTS in an Inline `Blob` Web Worker *(Guarding Against Trap 1)*

- **Trap 1 (The `IS-MCTS × Generator × Strike Matrix` Latency Cliff):** Stepping full JS generator coroutines for every `(myAction, oppAction)` cell across 800 rollouts would execute 40,000–80,000 generator runs per turn.
- **The Fix:**
  1. **Inline `Blob` Web Worker (`scripts/build-game.mjs`):** Compile `src/ai/*` via zero-runtime-dependency TypeScript compilation and construct an inline `Blob` Web Worker from `[cards.js, engine.js, compiled src/ai/*]` so search runs off the main thread while preserving zero-server `file://` standalone `exceed_poc.html`.
  2. **Split Simulation Fidelity & Deterministic Budgets:** Run full $K = 48$ Harsanyi CFR+ at root Strike (`chooseStrikeAction`). Inside neutral SO-ISMCTS, use **deterministic per-tier rollout counts** (`Champion = 250`, `Warrior = 100`, `Student = 1-ply / 24` — ensuring 100% seed reproducibility across fast/slow CPUs for tests and benchmarks) and only invoke Water-Filling CFR+ at `Strike` edges or terminal leaves.
  3. **Combat-Complete Per-Turn Strike Transposition Cache:** Cache `(myRow, oppCol)` generator results per turn keyed by the full combat-relevant tuple:
     `(initiator, myRowActionKey, oppColActionKey, myPos, oppPos, myEddiePos, oppEddiePos, myExceeded, oppExceeded, modSig, lifeAndResourceBucket)`
     where `lifeAndResourceBucket` captures exact life + spendable Force/Gauge caps for lethal and reactive-spend breakpoints.
  4. **Committed Neutral Payloads (`ForcePruner`):** Every neutral macro-action (`Move(targetSpace)`, `ChangeCards(count)`, `Boost(cardKey, choiceVariant)`, `Cancel`, `CharacterAction`, `Exceed`, `Prepare`, `Reshuffle`, `Strike`) binds its canonical Force card keys (`selectCanonicalForcePayment`) and Boost choice parameters upfront inside the Worker and returns `{ targetSpace, forceCardKeys, boostChoice, cancelPlan }`.

### Core Choice 4: Promote `src/ai/layer1`, Decouple `Trainer`, & Retire `native/` + `game/ai.js`

- **Promote `src/ai/layer1/*`:** Wire `src/ai/layer1` directly into the live JS/TS Worker runtime; port the ~300 lines of pure math (`solve_zero_sum_cfr_rnr`, `select_puct`) from `native/src/lib.rs` into `src/ai/`, and retire `native/`, **Effect IR**, per-fighter **DSL Parity**, and the `"Classic JS vs. Modern native"` UI toggle.
- **Async `Trainer` (`Beginner Coach` + `Study Mode` + `"Execute Advice"` + Post-Strike Review):** Support cancellable `Worker.advise(requestId, mode, humanInfoSet)` strictly at `Champion` ($\tau = 0$) over the human's **Information Set**, returning Layer 1/2/3 diagnostics + executable `cardKey` payloads rendered in a dedicated `game/coach.js` module (preempted immediately if the human acts or an **Enemy CPU** turn begins).
- **Retire `game/ai.js` at the Promotion Gate:** Keep `game/ai.js` frozen at `ee69b4e` (with seeded RNG + **Information Set** containment) solely as the headless **Strength Benchmark** opponent until the **Promotion Gate** passes, then delete `game/ai.js`.

### Core Choice 5: Bounded-Rationality Difficulty & Two-Head Texel / Tiny-MLP Calibration

1. **Bounded Rationality (`Difficulty Tier`):** Replace `rng() < randomness` with QRE Softmax temperature $\tau$ + deterministic rollout budget + Layer 1 belief sophistication:
   - **`Student`:** `1-ply / 24` rollouts, flat unseen-pool prior, QRE Softmax $\tau = 0.35$.
   - **`Warrior`:** `100` rollouts, public card counting ($\beta_{\text{tells}} = 0$), QRE Softmax $\tau = 0.12$.
   - **`Champion`:** `250` rollouts, full Bayesian Fisher Noncentral DP + bounded RNR ($\lambda \le 0.25$), exact Nash Strike mix / $\tau \to 0$ Neutral.
2. **Where Machine Learning Fits (Without Rust or 10M Games):**
   - Once Steps 1–3 run on a clean analytic bootstrap potential $\Phi_0(s)$, spin up **Node.js `worker_threads`** across CPU cores to run **25,000–50,000 headless self-play games** across all 41 fighters.
   - Train **two non-circular, character-agnostic Texel/tiny-MLP heads** (`< 10 KB` checked-in JSON weights, `< 5 µs` inference in JS — preventing the $O(N^2 M^2)$ recursive CFR+ trap of feeding $V^*_{\text{Strike}}$ into Strike matrix cell evaluation):
     - **Post-Strike Potential $\Phi_{\text{post}}(s')$ (`< 2 µs`, zero Strike matrix calls):** Evaluates post-Strike states inside matrix cells using fast state features (life & lethal proximity, hand/Force count, **Gauge**, deck/reshuffle margin, **Advantage**, Exceeded status, 1D corner/range geometry, active Boost stat sum, token-in-play indicator).
     - **Neutral Leaf Evaluator $V_{\text{leaf}}(s)$ (`< 5 µs` + cached $V^*_{\text{Strike}}$):** Combines the fast state features **plus** Layer 2 CFR+ Strike equity $V^*_{\text{Strike}}(s)$ at neutral IS-MCTS leaves to predict $P(\text{Win} \mid s)$.

---

## Part III: Side-by-Side Architectural Comparison

| Dimension | Classic JS (`game/ai.js`, 9,339 lines) | Abandoned Rust Effect IR (`ADR-0013`) | Modern Planner in JS/TS (`ADR-0014`) |
| :--- | :--- | :--- | :--- |
| **Rules Execution** | Regex shadow evaluator scraping English prose | Duplicate 41-fighter Rust Effect IR port | **Direct Headless Forward Model** (`Engine.cloneForSearch`) |
| **Neutral Search State** | Static root-hand table indexed by `dist` (`eddiePos: null`, float `hand`) | SO-ISMCTS in Rust/WASM (blocked on 41-fighter port) | **SO-ISMCTS in TS/JS Blob Worker** (`250 / 100 / 24` rollouts) with real zone & `0..8` space transitions |
| **Neutral Strike Value** | Pessimistic pure Max-Min ($\max_i \min_j$) | Water-Filling CFR+ | **Depth-Gated Water-Filling CFR+** + combat transposition cache |
| **Strike Matrix & Yields** | Split-brain 4-stage pipeline + coin-flip yields + general-sum CCE | Factored rows + Rust `PendingChoice` | **Zero-Sum Factored Matrix** (`single\|ex\|wild_swing` × binary commitments) + shared `resolveStrikeYield` |
| **Belief Engine** | Ad-hoc uniform sampler (`src/ai/layer1` unused) | Rewrite `src/ai/layer1` in Rust, then delete TS | **Promote `src/ai/layer1` directly** (`6.1 µs`/sample in V8) |
| **Value Calibration** | Unanchored weight soup + `st.quality` patches | 10M-game Set-Transformer | **25K–50K Node `worker_threads` self-play** fitting `< 10 KB` two-head Texel/MLP (`Φ_post` + `V_leaf`) |
| **Trainer / Study Mode** | 1,800-line sync `adviseCurrentDecision` inside `game/ai.js` | Async Worker `advise()` (`partial` fallback) | **Async Worker `advise()` across all 41 fighters** + `game/coach.js` |

---

## Part IV: 5-Phase Execution Plan & Promotion Gate

See [modern-planner-js-ts-implementation-plan.md](./modern-planner-js-ts-implementation-plan.md) for full milestone details:

1. **Phase 0 — Containment, Determinism & Benchmark Harness:** Freeze `ee69b4e` `game/ai.js` (seeded RNG + `Engine.getInformationSet(playerId)` isolation), repair `npm test`, remove dead `"Modern native"` UI split, and build `scripts/benchmark-ai.mjs`.
2. **Milestone 1 — Headless Forward Model & TypeScript Worker Build Seam:** Add `silent: true`, `Engine.cloneForSearch`, and neutral legality/step methods to `game/engine.js`; add zero-dependency TS bundling + inline `Blob` Web Worker assembly to `scripts/build-game.mjs`.
3. **Milestone 2 — Layer 1 + Zero-Sum Layer 2 CFR+ & Shared Yield Policy:** Wire `src/ai/layer1`, implement `resolveStrikeYield`, build the factored zero-sum Strike matrix (`single | ex | wild_swing` × binary commitments) with Sampled-Type Harsanyi CFR+ ($K=48$) and Water-Filling CFR+ on analytic bootstrap $\Phi_0$.
4. **Milestone 3 — SO-ISMCTS, Async Trainer Decoupling & Classic JS Sunset:** Implement SO-ISMCTS (`250 / 100 / 24` rollouts, combat transposition cache, `ForcePruner`, QRE Softmax $\tau$), extract `game/coach.js` onto Worker `advise()`, clear the **Promotion Gate** (zero **Information Set** leaks, zero illegal actions, `>= 55%` overall WR with `95% CI > 50%` vs frozen **Classic JS** Champion, and **Quadrant I/III Recovery**: `>= 55%` aggregate WR over the 10 collapsed fighters with zero fighters at `0%`), then delete `game/ai.js` and `native/`.
5. **Milestone 4 — Node `worker_threads` Self-Play & Two-Head Texel/MLP Calibration:** Run 25K–50K headless games across all 41 fighters, fit `< 10 KB` JSON weights for `Φ_post(s')` and `V_leaf(s)`, and verify Elo gain over $\Phi_0$.
