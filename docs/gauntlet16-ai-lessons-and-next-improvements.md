# 16-Gauntlet Enemy AI Audit: Lessons Learned & Next Improvement Ideas

> **Scope:** All 16 gauntlet fighters — the 14-fighter Archetype-Balanced Gauntlet (`ragna`, `ramlethal`, `akuma`, `may`, `tager`, `zangief`, `axl`, `guile`, `bang`, `millia`, `hakumen`, `baiken`, `platinum`, `faust`) plus `ken` and `ino` from the frozen 12-fighter `BALANCE_GAUNTLET`.
>
> **Core Engineering Invariants Preserved Throughout:**
> - **Zero hardcoded `characterKey` branches** in `src/ai/` — every fix is driven by declarative character/card flags, function probes, or cached text parsing.
> - **Strict Information Set isolation** — opponent modeling never inspects `opp.hand` or `opp.deck`.
> - **Zero `Engine.cloneForSearch` calls** in `neutral-evaluator.ts`.
> - **Strict zero-sum antisymmetry** (`|v(p1) + v(p2)| < 1e-12`) and hot-path budgets (`Phi_post < 2 us/call`, `V_leaf < 5 us/call`).

---

## 1. What We Learned

### Lesson 1: Generic "Positive" Heuristics Silently Invert on Dual-Edged Mechanics
`scoreContinuousBoostCard` previously grouped `grantsBeforeRetreat` with closing moves (`grantsBeforeAdvance`, `grantsBeforeClose`) and awarded a flat `+0.35`. For Platinum's `Happy Magicka` (`+2 SPD, Before: Retreat 2`), that produced `+1.45`, overpowering the sustain reach-impact penalty and causing Platinum to sustain a boost that made her Range 1–2 kit whiff.

Equally important, the opposite extreme (always banning `grantsBeforeRetreat`) is *also* wrong:
- **Step-size matters:** A 1-step retreat (`Sub-Zero` `Ice Klone`, `+1 SPD, Before: Retreat 1`) rarely breaks midrange hands and must remain positive, whereas a 2-step retreat (`Happy Magicka`) severely disrupts close-range hands at Dist 1–2.
- **Combo physics matter:** At Dist 1, Platinum's `Mami Circular` (`Before: Advance 3`, Range `[1,1]`) *overshoots* without `Happy Magicka`, whereas `Before: Retreat 2` + `Before: Advance 3` lands cleanly at Dist 1. Checking actual hand reach before and after the boost (`scoreBoostReachImpact`) captures both failure and synergy cleanly.

### Lesson 2: Self-Rescuing Reach Hooks Can Mask Yield-Prompt Bugs
When checking whether discarding an active continuous boost (`Mystique Momo`'s `Before: discard own continuous boost for +2 POW`) rescues a whiffing attack, calling `canCardReachAtDist(rCard, dist, player, ...)` naively returned `true` even when `Cure Dot Typhoon` (`+1~2 RNG`) was blocking Range 2 — because `canCardReachAtDist` itself already accounts for `hooks.beforeOptionalDiscardOwnBoost`! Probing reach with that self-rescue hook temporarily stripped prevents the evaluator from assuming a rescue it is currently deciding whether to take.

### Lesson 3: Verify High Wild-Swing Rates Mathematically Before "Fixing" Them
Live telemetry initially flagged seemingly high Wild Swing rates for characters like Baiken (holding `[gg_cross, gg_slash, gg_block]` at Dist 2 vs Exceeded Axl) and Zangief under UAB. Direct Layer 2 CFR+ inspection proved these were **not bugs**: when hand attacks either whiff or die to 0-GRD blowouts, Wild Swing preserves hand equity and beats every deterministic hand card in expected value. Artificially penalizing Wild Swing in Layer 2 would *weaken* the solver rather than strengthen it.

### Lesson 4: Pruning Provably No-Op Strike Variants Improves Both Strength and Speed
`enumerateActorStrikeActions` previously emitted `{ spendSetTimeOption: true }` whenever the cost was affordable, even when the option had zero stat modifiers and could not change the outcome:
- **Tager (Innate `[1] Pull 2`):** Set-time Pull without passing at Dist 1 moves 0 spaces in all cases — pure matrix bloat and occasional CFR tie-break noise.
- **Ramlethal (Innate `{2}: +0~1 RNG`):** Paying 2 Force when the card *still* cannot reach (e.g., `gg_slash` at Dist 5 even after `Before: Close 2`) or *already* reaches against an opponent with no `Before: Retreat` wastes 2 Force cards.
- **Subtle physics check:** `gg_slash` has `Before: Close 2`, so at Dist 4 Innate `{2}: +0~1 RNG` *does* unlock reach (`4 -> 2` inside `[1,2]`). Using `canCardReachAtDistWithSetOption` rather than raw printed `card.range` avoids falsely pruning genuine reach unlocks.

### Lesson 5: Public Threat Profiles Must Model Actual Initiation Math, Not Static Printed Numbers
Auditing `getPublicThreatProfile` against all 16 fighters exposed five concrete blind spots that made the enemy AI walk into lethal hits or misread spacing:
1. **Initiator-only POW hooks (`hooks.powBonusIfInitiating`):** Ken's `Shinryuken` (`7 + 4 = 11 POW` at Range 1) was underreported as `7 POW`.
2. **Non-pass POW riders (`If you did NOT pass the opponent, +N POW`):** Ken's `Guren Senpukyaku` (`5 + 3 = 8 POW` at Range 3–4 after `Before: Advance 2`) was underreported as `5 POW`.
3. **Exceeded `setTimeOption` stat bonuses gated out when base range already connects:** Ramlethal's Exceeded `{2}: +1 POW, +0~1 RNG` was skipped at Ranges 1–3 whenever the base card reached, hiding `+1 POW` lethal breakpoints.
4. **Double-counted `Hit, Exceed: +N POW` riders:** Tager's `Magna Tech Wheel` applied `+4 POW` inside `attackStatMods` *and* again via regex `HIT_EXCEED_POW_RE`, reporting `17 POW` instead of the true `13 POW` (causing opponents to flee phantom lethals). Comparing `attackStatMods(exceeded, card)` against a generic special deduplicates this cleanly with zero hardcoding.
5. **Closing Action-Strike extensions:** Baiken (`{1} Pull 2, Strike [+1 POW Ex]`) and I-No (`{1} Advance 2, Strike [+1 POW Ex]`) project Range 1–2 Ultras out to Range 3–4 whenever public Force budget >= 1 and defender lacks `movementImmune`. Without propagating `postD` threats into `maxPowByRange` and `affordableUltraByRange`, opponents treated Range 3 as safe.

### Lesson 6: Economic & Resource Asymmetries Require Both Self-Play Mastery and Opponent Counterplay
- **EoT Gauge Ramp (`onEndOfTurnDraw`, e.g., Hakumen):** Non-Strike turns generate free Gauge toward an `8G` free-Ultras Exceed. Rewarding non-Strike ramp for the user (`gauge < exceedCost`) *and* penalizing passive `Prepare`/`Change Cards` while boosting Strike urgency for the opponent turns a previously flat neutral into a real tempo race.
- **Defending Reversal Ultras (`spdBonusIfDefending` / `wasHitCounterPow`):** May's `Goshogawara` (3G, 8-SPD defending reversal) and Hakumen's `Kokuujin Yukikaze` (4G / 0G Exceeded, survive at 1 HP + Close 8 + 6 POW counter) require explicit affordable-Gauge counter checks in `scoreNeutralActionQuick` so low-POW initiating pokes respect live reversal windows.
- **Stun-to-Advantage vs Draw Size (`named_choice_effect`):** At 0 cards in hand, `Draw 2` (Millia's Winger boost) is genuinely safer than forcing an empty-hand turn, whereas `Draw 1` (Exceeded Millia's Stun conversion) is strictly dominated by `Advantage` (an extra turn lets you `Prepare` for +3 cards total or reposition). Parsing draw count from the option label resolves both cases cleanly.
- **Archetype-Aware Overdrive Positioning:** Blindly adding a low-HP push/retreat bonus caused low-HP Ragna to push zoner Axl *out of Axl's Range-1 deadzone* into Range 2–3. Conditioning Overdrive push/pull on opponent archetype (zoner vs Range-1 brawler), corner-pinning, and quality-weighted hand reach fixed both Ragna and Tager Overdrive decisions.

### Lesson 7: Fast Rollouts Need Matchup-Aware Heuristics to Match Layer 2 Intuition
In `ismcts.ts`, `depth >= 2` rollouts use `pickFastRolloutStrikeSelection`. Adding lightweight declarative rollout biases against mutual-critical opponents (`grantsMutualCriticalPow` — reward Speed and Armor/Stun Immunity), stun-snowball opponents (`stunGatedPayoff` — reward Guard/Stun Immunity when defending), and discard-boost-reviving Ultras (`Miracle Jeanne`) prevents deep MCTS branches from misvaluing those matchups.

---

## 2. Summary of Fixes Implemented in This Pass

| Area | File(s) | Declarative Mechanism | Primary Beneficiaries |
| --- | --- | --- | --- |
| Mandatory Retreat Boosts & Range Rescue | `features.ts`, `yield-policy.ts` | Step-scaled `grantsBeforeRetreat` scoring, stronger `scoreBoostReachImpact`, hook-stripped `discard_own_boost` rescue | Platinum (safe vs Sub-Zero) |
| No-Op `setTimeOption` Pruning | `strike-resolver.ts` | Prune zero-stat-bonus Pull at Dist 1 / `movementImmune`, and Range-only options that still whiff or already reach | Ramlethal, Tager |
| `Advantage` vs `Draw 1` / `Draw 2` | `yield-policy.ts` | Parse draw count from option label; `Advantage` beats `Draw 1` at 0–1 cards while `Draw 2` still wins at 0 cards | Millia |
| Archetype-Aware Overdrive | `force-pruner.ts` | Zoner deadzone guard, Range-1 brawler escape, corner-pin bonus, POW-weighted hand reach | Ragna, Tager, Hakumen |
| Threat Profile Accuracy | `neutral-evaluator.ts` | `powBonusIfInitiating`, `NOT_PASS_POW_RE`, unconditional Exceeded `setOptPow`, `attackStatMods` deduplication, closing Action-Strike propagation | Ken, Ramlethal, Tager, Baiken, I-No |
| Defending Ultra Counters | `neutral-evaluator.ts` | `defendingUltraCounters` gated on live affordable opponent Gauge | May, Hakumen |
| EoT Gauge Tempo & Exceed Timing | `neutral-evaluator.ts` | `onEndOfTurnDraw` self-ramp + opponent anti-stall urgency, `gaugeCostsFree` + `exceedInitiatingBonusByRange` + `onExceedCloses` Exceed priority | Hakumen, Tager, Zangief, Ragna |
| Boost Counterplay Wiring | `neutral-evaluator.ts` | Pass `oppCharDefQuick` to all 3 previously missing `scoreOpponentBoostCounterplay` call sites | All fighters vs boost-synergy opponents |
| Rollout Matchup Fidelity | `ismcts.ts` | Mutual-crit opponent Speed/ARM bias, stun-payoff Guard bias, discard-continuous-boost Ultra revival credit | Akuma, Millia, Platinum |

---

## 3. Brainstorm: Further AI Improvement Suggestions

### Tier 1 — High-Impact Tactical & Character-Ability Upgrades (Near-Term)

#### 1. Two-Step Combo-Turn Macro Composer (`Bonus Action` / `Cancel` / `Exceed -> Strike`)
- **Current limitation:** `enumerateCanonicalNeutralMacros` evaluates single actions plus fixed 1-step hooks (`cancelPlan`, `followUpStrike`). Multi-step turns like `0-Force Bonus-Action Boost -> Move -> Strike`, `Boost -> Cancel (Draw/Move) -> Boost -> Strike`, or `Exceed (Pull 2) -> Boost -> Strike` only emerge if MCTS happens to expand the exact depth-2 sequence across rollouts.
- **Proposal:** Add a small bounded set (top 2–3 highest-synergy) of *composite turn macros* for `bonusAction` cantrips and `onExceed` non-ending transformations, scoring them with combined post-step reach and resource delta while keeping total macros `<= 16`.
- **Expected gain:** Huge spike in burst-turn execution for `Akuma`, `Millia`, `Bang`, `Platinum`, `Ken`, and `Ramlethal`.

#### 2. Unified Positioning & Hazard Kernel Across Neutral, Yield, and Overdrive
- **Current limitation:** Neutral `move` scoring (`neutral-evaluator.ts`), mid-Strike movement (`yield-policy.ts` `scoreBoardPosition`), and `selectBestOverdriveOption` (`force-pruner.ts`) each compute slightly different versions of spacing value, deadzones, corners, and lethal cliffs.
- **Proposal:** Extract a single zero-allocation `evaluateRelativePosition(pos1, pos2, player, opp, oppProfile, charDef, oppCharDef)` helper used by all three layers that jointly scores:
  1. Own hand reach quality (POW + EX pairs + affordable Ultras).
  2. Opponent `deadzoneByRange[d]` and `maxPowByRange[d]` lethal cliff avoidance.
  3. Corner-pin bonus vs `specialsUltrasStatModsIfAtEdge` reversal.
  4. Active board tokens/hazards (`whirlwind`, `eddie`, `mines`, `poisonClouds`, `galsias`).
- **Expected gain:** Eliminates inconsistent spacing behavior (e.g., retreating out of lethal on neutral Move, then stepping back into it on a Strike `After:` move or Overdrive tick).

#### 3. Layer 1 Non-Strike Behavioral Bayesian Updates
- **Current limitation:** Layer 1 (`CompiledBeliefModel`) updates opponent hand beliefs primarily from Strike reveals, Force pitches, and explicit move tells. It does not fully exploit *information leaked by passive neutral turns*.
- **Proposal:** Add soft, conservative Bayesian likelihood weights (bounded to prevent over-fitting/baiting) for public neutral signals:
  - Opponent `Prepare` inside Range 1–2 without lethal danger -> slight down-weight on high-impact close Specials/EX pairs, up-weight on ranged/Utility cards.
  - Opponent `Move` *away* from Range 1 to Range 3–4 (non-lethal) -> up-weight on Range 3–5 Specials / `Spike`.
  - Opponent *declining* `Exceed` when holding `>= exceedCost` Gauge and healthy -> up-weight on affordable high-Gauge Ultras (`3G–4G`).
- **Expected gain:** Sharper Layer 2 CFR+ defense (fewer wasted Blocks against non-threats, better reads against telegraphed Ultras).

#### 4. Explicit Fatigue / Deck-Cycle Clock in `evaluateNeutralState` & `scoreNeutralActionQuick`
- **Current limitation:** Cycle-2 self-mill guards trigger mostly when `player.deck.length <= 4–5`, which is often too late in slow matchups (`platinum vs hakumen`, `axl vs zangief`, `millia vs faust`).
- **Proposal:** Compute a symmetric **fatigue-clock differential** once either player enters Cycle 2 (or `deck.length <= 8` in Cycle 1): compare remaining cards + reshuffle availability adjusted by opponent's burn/draw tempo. When leading on the fatigue clock and healthy on life, discount extra draws and reward safe Strikes (which do not draw EoT); when losing the fatigue clock, increase aggression to force an HP finish before decking out.

#### 5. Defensive Ultra & Exceed-Cliff Gauge Valuation in `Phi_post`
- **Current limitation:** Post-Strike potential `Phi_post` values Gauge smoothly plus an `exceedReadyBonus`, so Layer 2 CFR+ sometimes spends the player's last Gauge on a marginal Critical when holding `3G`/`4G` would keep a game-saving reversal Ultra (`Goshogawara`, `Kokuujin Yukikaze`, `Shinryuken`) live on the opponent's next turn.
- **Proposal:** Add a small, strictly symmetric **live-Ultra threshold value** in `Phi_post` (and `V_leaf`) when a player's Gauge crosses the minimum affordable cost of an unseen/in-hand Ultra (capped and strictly zero-sum: `f(me) - f(opp)`).

#### 6. Multiplicative Boost-Portfolio Synergy Scoring
- **Current limitation:** `computeDiminishingBoostSum` scores each active continuous boost independently with diminishing weights, missing genuine multiplicative synergies:
  - `doublePositivePowBonuses` + `spdBonusIfBonusPowAtLeast` + `grantsMutualCriticalPow` (`Akuma` combo battery).
  - Discard continuous-boost count feeding `Miracle Jeanne` (`Platinum`).
  - Range-shifting boosts (`grantsBeforeRetreat`, `rangeMinBonus`, `sharedBeforeAdvance`) evaluated jointly against the *actual* current hand distribution rather than static distance buckets.
- **Proposal:** Add a fast, O(k) portfolio-interaction adjustment (for `k <= 3` boosts) in `estimateQuickBoostValue` and `evaluateNeutralState` so boost-engine fighters sequence setup turns cleanly without passive boost-spamming.

---

### Tier 2 — Search & Equilibrium Architecture Upgrades (Medium-Term)

#### 7. Entropy-Gated & Contested-Branch Search Allocation in IS-MCTS
- **Current limitation:** `planNeutralTurn` spends a fixed rollout count and solves Layer 2 at fixed depths regardless of whether the turn is trivial (forced lethal KO / forced `Exceed`) or razor-close (3 viable lines within `0.05` equity).
- **Proposal:**
  - **Early-stop trivial roots:** If after `max(6, rollouts/3)` rollouts the top macro leads the runner-up by `> 0.35` normalized Q-value with `> 60%` visit share, terminate early and bank the compute.
  - **Deepen contested roots:** On high-entropy roots (top-2 within `0.06` Q-value, or low-HP lethal windows), promote `depth === 2` Strike nodes from heuristic rollout to cached Layer 2 Water-Fill solves (`rolloutStrikeIterations: 16`).
- **Expected gain:** Noticeably stronger Champion decisions in clutch endgames at the *same or lower* average turn latency.

#### 8. Per-Match Cached Equilibrium Priors for Deep Rollouts (`depth >= 2`)
- **Current limitation:** `pickFastRolloutStrikeSelection` picks a single greedy card per side, which ignores mixed-strategy counterplay (`Block`/`Focus` vs fast low-GRD Rushdown, `Dive`/`Cross` sidesteps vs linear Specials).
- **Proposal:** Record lightweight empirical action-archetype response frequencies (`fast_attack`, `heavy_guard`, `block_focus`, `ultra`, `wild_swing`) from actual Layer 2 solves already executed during the match (keyed by `[distBucket, initiator]`). Use those cached frequencies to sample `depth >= 2` rollout Strikes via a fast weighted draw rather than pure argmax.
- **Expected gain:** Rollout values align much more closely with true minimax equilibrium values at negligible runtime cost (`< 5 us`).

#### 9. Bounded Online Opponent Adaptation (Optional "Adaptive / Sparring" Mode)
- **Current limitation:** Against human players, static `rnrLambda` never adapts if a human habitually over-Strikes at Dist 2, spams `Block` at low HP, or never pays Critical.
- **Proposal:** Maintain an exponentially decayed per-match human tendency profile (Strike rate at range, Block/Focus frequency, Critical spend frequency, Wild Swing tolerance) fed into Layer 1's belief prior and a *clamped* RNR exploit weight (`lambda <= 0.35`) so the CPU punishes predictable habits without becoming trivially exploitable by a single trap.

---

### Tier 3 — Calibration, Diagnostics & Player-Facing Tooling

#### 10. On-Policy Recalibration of Layer 4 Weights (ADR-0022 Gauntlet-14)
- **Why now:** Numerous structural fixes (threat profiles, Overdrive discipline, boost reach, EoT Gauge tempo, no-op pruning) have changed the on-policy state distribution since the initial bootstrap weights.
- **Proposal:** Run a fresh paired-seed Champion self-play corpus over the 14-fighter Archetype-Balanced Gauntlet (`scripts/calibrate-ai.mjs`) and validate against the analytic baseline on held-out seeds (`>= +3%` win-rate lift, `< 2 us Phi_post`, `< 5 us V_leaf`, strict antisymmetry).

#### 11. Automated Per-Fighter Tactical Telemetry in `scripts/benchmark-ai.mjs`
- **Proposal:** Add an optional `--telemetry` flag to `benchmark-ai.mjs` that outputs per-fighter health metrics across the entire roster:
  - Median turn of first Exceed & % games Exceeded
  - `setTimeOption` pay rate vs hit rate (flags wasted Force/Gauge immediately)
  - Overdrive option distribution (`push`/`pull`/`draw`/`decline`)
  - Lethal-miss detector (turns where `curReach.maxPow >= opp.life` and AI chose non-Strike)
  - Average unspent Gauge at KO & Cycle-2 deck-out loss rate
- **Expected gain:** Turns future 16-gauntlet and 94-fighter audits from manual replay reading into automated regression detection.

#### 12. Post-Match "Key Turning Points" AI Coach (Player-Facing Feature)
- **Proposal:** Since the Modern AI Worker already produces Layer 2 CFR+ expected values, `getPublicThreatProfile`, and Layer 3 macro Q-values, storing a compact ring buffer of the top 3 largest EV swings during a human-vs-CPU match enables an optional post-match review panel ("Turn 14: Moving to Range 3 walked into Ken's 8-POW `Guren Senpukyaku` — `Prepare` at Range 4 was +1.8 EV").

---

## 4. Recommended Next Execution Sequence

1. **Quick Win (1 pass):** Extract the unified positioning/hazard kernel (#2) + add automated `--telemetry` counters to `benchmark-ai.mjs` (#11) so every future change is immediately measurable across all 16 gauntlet fighters.
2. **Core Strength Lift (1–2 passes):** Implement fatigue-clock awareness (#4), live-Ultra Gauge retention in `Phi_post` (#5), and entropy-gated IS-MCTS rollout allocation (#7).
3. **Deep Tactical Mastery:** Add 2-step `bonusAction`/`Cancel` combo macros (#1), Layer 1 non-Strike Bayesian tells (#3), and boost-portfolio synergy scoring (#6).
4. **Lock In Gains:** Run on-policy Layer 4 recalibration over the 14-fighter Archetype-Balanced Gauntlet (#10) and verify with paired-seed ladder benchmarks.
