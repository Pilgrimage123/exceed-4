# Guilty Gear Strive AI — Post-P0 Findings & Prioritized Improvement Suggestions

> **Historical Note ([ADR-0014](./adr/0014-modern-js-ts-planner-on-headless-rules-oracle.md)):** Empirical P0–P2 audit of legacy **Classic JS** (`game/ai.js`) and early `native/` Rust primitives. `game/ai.js` is now frozen as a benchmark baseline and `native/` is deprecated in favor of the JS/TS **Modern Planner** in [cpu-ai-core-architectural-analysis.md](./cpu-ai-core-architectural-analysis.md).  
> **Companion Reference:** [`docs/guilty-gear-strive-strategy-guides.md`](./guilty-gear-strive-strategy-guides.md) (full 20-fighter guides, Boost-to-Strike tables, and initial strategy audit)  
> **Scope:** Exact codebase findings observed during P0 implementation + concrete, prioritized suggestions across Classic JS AI (`game/ai.js`, `game/ui.js`), Card Catalog (`game/cards.js`), Layer 1 Belief Engine (`src/ai/layer1/*`), and Native Rust/WASM AI (`native/src/lib.rs`, `game/native-ai.js`).

---

## 1. Executive Summary & Current Baseline

All **P0** GGST engine and Classic AI fixes have been implemented and verified (`88/88` tests passing, clean `tsc --noEmit`, bundled `exceed_poc.html` live check with `0` console errors):
- **Fixed Sol Badguy Boosts (`game/cards.js`):** `volcanic_viper` (*Bandit Revolver*), `wild_throw` (*Smell of the Game*), and `heavy_mob_cemetery` (*Find Your One Way*) are now `continuous: true` with working `nowClose`, `nowDraw`, `statMods`, `toGaugeIfHitThisStrike`, and `onHit` hooks.
- **Declarative Metadata (`game/cards.js`, `scripts/validate-card-schema.mjs`):** Added `moveSpec`, `discardsOppBoost`, `gaugeBattery`, and character-level flags (`wildSwingDeckPurge`, `multiCancelBurst`, `preferredExceedReserveGauge`, `sealsUltras`, `gaugeIsBoostArmory`, `exceedIsPenalty`, `lowHandThreshold`, `optionalExceedLifeThreshold`, `prefersRangeDiversity`).
- **Classic AI Upgrades (`game/ai.js`, `game/ui.js`):**
  - Data-driven GGST/Special movement, Tech (*Ukemi*), Scramble, and Gauge-battery boost valuation.
  - Ply-1 `boost_cancel` macro actions in `planThreeTurns` (with ply-1 KO short-circuiting and queued `pendingAICancelPlan` execution in `GameController.runAITurn`) + `shouldAICancel` evaluator.
  - True remaining-deck & `knownTopCard` `wildSwingExpectedValue`.
  - Reverse Mulligan, key-piece retention, and range-diversity scoring in `chooseMulliganSetAside`.
  - 0/1 knapsack MRV Force/Gauge selector (`pickForceCardsMRV` + `computeForceDiscardCost`) wired into `GameController.pickForceUidsForTarget`.
  - Character-profile Exceed timing (Nagoriyuki, Sol/Happy Chaos `4G` rule, optional Exceeds), Baiken hand-size feathering, and dynamic Faust Character Action scoring.

Auditing the remaining AI paths uncovered **concrete P1–P3 gaps** where the UI controller, Strike evaluator, Bayesian belief updater, and Native/IS-MCTS bridge still fall back to naive heuristics.

### Implementation Progress (`2026-12-08`)

- **P1 — Complete (`game/engine.js`, `game/ai.js`, `game/ui.js`):**
  - **Exceed Gauge Armory Order & Set-Time Force Selection (`game/engine.js`):** `spendGauge` checks `CHARACTERS[player.characterKey].gaugeIsBoostArmory` and spends non-continuous Gauge cards before consuming `boost.continuous` cards; `applySetTimeOption` accepts `chosenForceUids` and falls back to `pickForceCardsMRV` before `pickExactForceCards`.
  - **Strike Evaluator & Set-Time Option Modeling (`game/ai.js`):** `evalMatchupDetail` adds non-damage setup credit (intentional whiff/dodge via range immunity or `Before` movement, Zato-1 Eddie placement when off-board, `selfBoostAndSustainAfterHit` installation, and `dist >= 3` pull/close setups) and declaratively models `CHARACTERS[key].setTimeOption` via `simulateSetTimeOptionEffects` (zero `characterKey === ...` branching).
  - **Secondary AI Choosers (`game/ai.js`, `game/ui.js`):** Added `pickForceCardsMRVWithCost`, `shouldPaySetTimeOption`, `chooseBoostPushPullDirection` (reading `moveSpec` + declarative *Area Shift* pass-through Gauge detection), `chooseBoostMoveDirection`, `chooseOptionalBoostForceSpend` (declarative `boostText` draw/close/recursion parsing vs. MRV cost and `maxHandSize` cap), and `chooseDeckLookAction` (*Sickle Storm* matchup EV + contextual boost scoring), and wired all secondary UI hooks in `game/ui.js`.
- **P2 — Complete (`game/engine.js`, `game/ai.js`, `src/ai/layer1/*`):**
  - **Live Engine & Classic AI (`game/engine.js`, `game/ai.js`):** `playBoost` and `triggerOnCancelHooks` record structured `{ type: 'boost', dist, cardKey, isCancelable, canceled, postBoostDist }` observations; `handLikelihood`, `buildOpponentAnswerSet`, and `buildPlanContext` apply `wildSwingDeckPurge` `alwaysMiss` priors (`exp(0.6)`) and split boost tells (`cancel_committed`, `passive_battery_or_trap`, `cancel_declined`).
  - **Layer 1 TypeScript Belief Engine (`src/ai/layer1/types.ts`, `roster-adapter.ts`, `belief-state.ts`, `bayesian-updater.ts`):** Added declarative boost traits (`boostCancelable`, `boostGaugeBattery`, `boostIsDefensiveTrap`) and `wildSwingDeckPurge` / `exceedCost` pool metadata; `BeliefState` initializes and preserves the `+0.6` `alwaysMiss` prior on `wildSwingDeckPurge` fighters (including across `observeMulligan()`); `BayesianUpdater.applyBoostPlayedTell` splits into `cancel_committed`, `passive_battery_or_trap`, `cancel_declined`, and fallback with strict `|delta| <= 0.85` clamping and draw decay.
- **P3 — Complete (`src/ai/native-protocol.ts`, `game/native-ai.js`, `game/ai.js`, `native/src/lib.rs`):**
  - **Native Protocol & Bridge (`src/ai/native-protocol.ts`, `game/native-ai.js`, `game/ai.js`):** Backwards-compatible `v1` `NativeCancelPlan` (`followUp`, `secondBoostKey`) validated in `isNativeActionLegal` and preserved/resolved (`secondBoostKey -> secondBoostUid`) in `NativeCpuAI.resolveNativeActionToEngineAction`; `decisionSnapshot` emits frozen `lethalEmergency`, `lastCopyThreatKeys`, and actor-only `deckRemainingKeys` with strict opponent hidden-hand isolation.
  - **Rust/WASM Primitives (`native/src/lib.rs`):** Added `compute_force_discard_cost` (Jack-O Armory, Happy Chaos Seal, Leo/I-No `wild_swing_deck_purge`, Nagoriyuki Normals, last-copy cornerstone, and `lethal_emergency` override), 7-channel `GgstStateFeatures`, `CancelPlan` / `allow_cancel_chain_depth2` search gate, and Rust unit tests.
- **Verification & Build — Complete:**
  - Added deterministic P1–P3 regression tests across `tests/ggst-ai-p0.test.ts`, `tests/belief-engine.test.ts`, and `tests/native-protocol.test.ts`, rebuilt `exceed_poc.html` via `npm run build:game`, and verified `npm test`, `tsc --noEmit`, and production build.

---

## 2. Codebase Findings

### Finding 1 — Mid-Turn Boost & Post-Cancel Choice Handlers Still Use Coarse Heuristics (`game/ui.js`)
While top-level Boost selection and Canceling are now planned, several secondary UI decision hooks still bypass `ai.js` valuation:
1. **`pushPullDirection` (`game/ui.js:1969`):** Uses `this.engine.range(player, opp) > 3 ? 'pull' : 'push'`. For *Area Shift* (`gg_cross`), pulling an opponent **past** you adds the card directly to Gauge (`+1` Gauge swing) and puts close-range fighters (Sol, Giovanna, Potemkin) at R1; conversely, pushing at R2 for Testament/Axl opens R4+ fireball range even when `dist <= 3`.
2. **`moveDirection` (`game/ui.js:1975`):** Uses `dist <= 2 ? 'retreat' : 'advance'` instead of checking `bestMoveTarget(player.hand, dist, boostMods)`. A close-range hand at `dist === 2` (*Grasp*, *Wild Throw*, *Potemkin Buster*) wants to close to `1`, not retreat to `3+`.
3. **`optionalForceSpend` (`game/ui.js:1988–1997`):** Loops downward from `Math.min(maxAllowed, capacity)` and greedily pays the **maximum possible Force** even if it discards key Jack-O Gauge boosts, Happy Chaos `1G` Ultras, or last-copy mixup cards for diminishing returns (e.g., *Goldlewis Security Level Up* overdrawing past max hand size 7!).
4. **`aiRunHandToGaugeAction` (`game/ui.js:1765–1785`):** Picks cards from hand to move into Gauge by sorting raw `(a.pow || 0) - (b.pow || 0)` instead of `computeForceDiscardCost`. Low-POW cornerstones like `gg_block`, `gg_grasp` (`pow: 3, spd: 7`), or *Cheap Shot* (`pow: 0`) get pitched ahead of redundant `pow: 5` filler.
5. **`aiHandleDeckLook` (*Sickle Storm* / `game/ui.js:2084–2150`):** Chooses between Strike vs. Boost off raw `pow` only, ignoring range safety, Armor/Guard breakpoints, and `chooseStrikeSelection`-grade matchup EV.

### Finding 2 — `evalMatchupDetail` Under-Credits Intentional Whiff-Dodges & Conditional Mid-Strike Spends (`game/ai.js:381–577`)
1. **No Credit for Intentional Whiff / Setup Trades:** `evalMatchupDetail` computes `value = myDmg - oppDmg + (myHits ? 1.0 : 0) - (ultraMiss ? 3 : 0)`. Attacks that intentionally dodge or advance/retreat cleanly (`oppDmg === 0` against an opponent's committed Strike or spent Gauge Ultra!) while achieving high-value board effects receive zero positional credit:
   - **Zato-1** playing *Cross* or *Sweep* purely to **place Eddie** safely;
   - **Testament** defending with *Unholy Diver* to install *Bloodstained Lineage* (`continuous` boost directly into play);
   - **Ramlethal** dodging R4 projectiles with *Dauro* to avoid damage while preserving hand;
   - **Potemkin** intentional R5 *Heat Knuckle* whiff-pull or **Chipp** R1 evasion.
2. **Conditional Mid-Strike Resource Choices Are Static:**
   - **Anji** (`Spend {1} Force for -1 SPD, +2 GRD [+2 ARM if exceeded]`): needs explicit `EV(spent) - EV(base) > Force_MRV` comparison (never pay `{1}` on SPD 6–7 pokes where `-1 SPD` loses speed ties; pay when `+2 GRD` prevents Stun vs. SPD 4–6 threats).
   - **Ramlethal** (`Spend {1} Force for +1 RNG [+1 POW if exceeded]`): `evalMatchupDetail` evaluates printed stats without modeling the `{1}` Force-paid range extension that unlocks R2 *Grasp* or R4 *Sweep*.
   - **Critical Payment (`criticalPayProbability`, `game/ai.js:260`):** Currently uses static heuristics rather than `MRV(1 Gauge)` vs. `EV(Critical) - EV(Normal)` and lethal checks.

### Finding 3 — Subtle Edge Cases Discovered During P0 Planner & Schema Work (`game/ai.js`, `game/engine.js`)
1. **Ply-1 Lethal Must Short-Circuit Opponent Turn:** Before our fix, `planThreeTurns` unconditionally ran `planApplyOppTurn` after `a1` even when `r1.st.oppLife <= 0`. That let a dead opponent take a pseudo-turn (`oppTempo` penalty + distance drift) that made `boost_cancel` KOs (`Dash → Cancel → Strike` at `oppLife = 5`) score below raw `Strike`. Short-circuiting on `r1.st.oppLife <= 0` resolved this cleanly; **verify whether other immediate-KO Strike paths share a similar ply-3 asymmetry**.
2. **`planHandFactor` Double-Discounting Inside Combo Macros:** Because `planApplySingleBoostEffects` incremented `usedAttacks += 0.5`, calling it inside `boost_cancel` penalized the immediate follow-up `Strike` (`0.78 ** 0.5`), even though `Boost → Cancel → Strike` resolves using the current live hand. `boost_cancel` now passes `countAsUsedAttack = false`.
3. **Engine Hook Order Check on Sol/GGST Specials (`game/cards.js`):** Note that `heavy_mob_cemetery`'s opponent in tests (`gg_sweep`) has an **on-Hit** guard/boost check, while `onHit` continuous boosts fire in `engine.js:2857`. All 3 Sol Continuous boosts now conform to `engine.js:2857`, `1629`, `1627`, `1661`, `1799`. Remaining GGST Specials with complex Boost choices (e.g., *Giganter Kai*, *Out of the Box*, *Megalomania* optional Gauge sustain, *Let Me Carve Your Way* Gauge recursion) rely on `boost.resolve` / `boost.onHit` without planner modeling of their secondary payoffs.
4. **Excessive Force Overdraft Risk in `doExceed` / `aiChooseGaugeSpend`:** `pickForceCardsMRV` now protects Jack-O's Continuous Boosts in Gauge during Force payments, **but** when Exceeding (`engine.doExceed`), confirm whether Gauge-spending helpers prefer spending non-continuous Gauge cards first when `char.gaugeIsBoostArmory` and `gauge.length > exceedCost`.

### Finding 4 — Layer 1 Bayesian Updater Blind Spots (`src/ai/layer1/bayesian-updater.ts`)
1. **Flawed `boost_played` Tell (`bayesian-updater.ts:400–423`):** Every non-Strike Boost currently applies `boostPlayedCurrentRangePenalty` (`-0.35`) to all affordable in-range opponent attacks. Against GGST fighters, this is inverted in three common situations:
   - **Trap / Gauge-Battery Boost without Canceling** (*Faultless Defense*, *Let's Rock*, *Steadfast*, *Okizeme*, *Engage*): The opponent is often **baited** and holding high-value defensive counters (*Sweep*, *Focus*, *Mega Fist*, *Tempestade*) waiting for you to walk into them — penalizing all in-range cards blinds Layer 1 to defensive traps.
   - **Declined Cancel at `>= 1` Gauge:** If opponent resolves a `[Cancelable]` Boost (`Dash`, *Free*, *Badass*) with Gauge available and **does not Cancel**, they likely lack an immediate follow-up at the resulting distance OR are strictly holding Gauge for Exceed (`exceedCost`).
   - **Canceled Boost into Action:** Spending `1` Gauge to Cancel strongly upweights attacks matching the **post-boost** range and Speed/Power breakpoints.
2. **No Reverse-Mulligan / Deck-Purge Conditioning (`src/ai/layer1/belief-state.ts`):** For `wildSwingDeckPurge` archetypes (Leo, I-No), absence of *Block* in early Strikes does **not** imply *Block* is still in the deck — human players intentionally hold *Block* in hand all game so Wild Swings connect!
3. **Classic AI Does Not Consume Layer 1 (`game/ai.js`):** `game/ai.js`'s `buildOpponentAnswerSet` still builds opponent hand samples via uniform random draws over public zones instead of querying Layer 1's calibrated `BeliefState` probabilities.

### Finding 5 — Native CPU Protocol & Rust/WASM Crate Gaps (`game/native-ai.js`, `native/src/lib.rs`)
1. **Protocol v1 Lacks `cancelPlan` & Post-Boost Decision Fields (`game/native-ai.js:120–133`):** `resolveNativeActionToEngineAction` translates `{ type: 'boost', cardKey }` but drops any `cancelPlan` continuation, forcing Modern/Native backends into single-step heuristics when canceling.
2. **Rust Crate (`native/src/lib.rs`) Has Exact Primitives Without Strategy Glue:**
   - `choose_force_payment` (`lib.rs:184`) already mirrors the exact 0/1 knapsack DP we ported to `pickForceCardsMRV`, but the host side only gets strong choices if callers populate `ForceCard.discard_cost` with Jack-O Armory, Happy Chaos `1G` Ultra, Nagoriyuki Normal, and Last-Copy MRV weights (plus `lethalEmergency = true` override).
   - `select_puct` (`lib.rs:277`) has availability-normalized PUCT, but Layer 3 IS-MCTS still needs **atomic Cancel-chain edges** (`Boost → Cancel → FollowUp`), **true remaining-deck Wild Swing sampling**, and **Layer 4 StateEncoder GGST features** documented in `docs/exceed-ai-layer4-meta-learning-roadmap.md`.

---

## 3. Prioritized Improvement Suggestions

### Priority P1 — High Impact, Localized to `game/ui.js` & `game/ai.js`

1. **Upgrade Secondary Boost & Action Choosers in `game/ui.js` to Use `ai.js` Valuation:**
   - **`pushPullDirection` & `moveDirection`:** Replace `dist > 3` / `dist <= 2` rules with a shared helper evaluating `bestMoveTarget(player.hand, candidateDist, boostMods)` plus `1` Gauge bonus if *Area Shift* (`gg_cross`) pulls opponent past you.
   - **`optionalForceSpend`:** Compute marginal gain of each extra `{1}` Force (e.g., `+2` cards vs. `maxHandSize` clamp on *Efficient*/*Security Level Up*, or Close `1` gain vs. reachable hand cards on *Skyfish*) and stop paying once marginal gain falls below `computeForceDiscardCost` of the next cheapest card.
   - **`aiRunHandToGaugeAction`:** Replace `(a.pow || 0) - (b.pow || 0)` with `computeForceDiscardCost(c, { player, zone: 'hand', dist })` sorted ascending (keeping in mind Gauge is accessible if `gaugeIsBoostArmory`).
   - **`aiHandleDeckLook` (*Sickle Storm*):** Evaluate candidate peeked Strikes using `evalMatchupDetail` against `publicInfoOf(opp)` and `scoreBoostCardContextual` for candidate Continuous Boosts, instead of raw `pow`.

2. **Add Non-Damage Setup Credit & Mid-Strike Option Modeling to `evalMatchupDetail` (`game/ai.js`):**
   - Track post-strike expected state bonuses when `oppDmg === 0` or low damage:
     - Opponent forced to whiff against your range immunity / dodge movement (`+0.8` net tempo);
     - Zato-1 places Eddie into active attack range (`+1.2` when `!eddiePos`);
     - Defense installs a Continuous Boost directly into play (*Unholy Diver* → *Bloodstained Lineage*, `+scoreBoostCard(card) * 0.7`);
     - Potemkin *Heat Knuckle* / *Slide Head* intentional closing into R1 (`+0.6`).
   - Model Anji's `{1}` Force spend (`-1 SPD / +2 GRD [+2 ARM if exceeded]`) and Ramlethal's `{1}` Force `+1 RNG [+1 POW]` inside `buildStrikeCandidates` / `evalMatchupDetail` as explicit augmented candidate rows penalized by `MRV(1 Force)`.

3. **Data-Driven Exceed Gauge Payment Order for `gaugeIsBoostArmory` (`game/engine.js` / `game/ui.js`):**
   - When Jack-O has `gauge.length > exceedCost` and initiates Exceed (or AI `spendGauge`), spend **non-continuous** Gauge cards (*Countdown*, *Cheer Servant On*, *Slash*, *Dash*) first before consuming Continuous Boosts (*Attack/Defend Command*, *Let's Rock*, *Juno*) out of her Gauge armory.

---

### Priority P2 — Belief Calibration & Classic–Layer 1 Unification (`src/ai/layer1/*`, `game/ai.js`)

4. **Fix & Split `BayesianUpdater.applyBoostPlayedTell` (`src/ai/layer1/bayesian-updater.ts`):**
   - Replace the single generic `boostPlayedCurrentRangePenalty` with 3 context-aware tells driven by card/action properties:
     1. **`passive_battery_or_trap_boost` (`gaugeBattery` or high `grd`/`arm` boost played without Cancel):** Do **not** penalize defensive counters (`grd >= 4`, `arm >= 2`, `alwaysMiss`); mildly upweight counter-poke staples (`+0.25`).
     2. **`cancel_declined` (`boost.cancelable && gauge >= 1 && !canceled`):** Downweight immediate lethal finishers (`-0.35`) if opponent has Gauge well above `exceedCost`, and slightly upweight Exceed-preparation holds.
     3. **`cancel_committed` (`cancel_used` event):** Apply strong `+0.75` boost to cards matching **post-boost** effective range and Speed breakpoints, replacing stale pre-boost distance weights.
   - Clamped strictly to `|delta| <= 0.85` per tell and decay cleanly on card draw.

5. **Add `wildSwingDeckPurge` Priors to Layer 1 & Wire Layer 1 into Classic AI Sampling:**
   - In `BeliefState` / `BayesianUpdater`, allow archetype prior initialization (`logWeights` bonus `+0.6` on `alwaysMiss` for `wildSwingDeckPurge` fighters) so early absence of *Block* isn't misread as "all Blocks are still in deck".
   - Expose a lightweight helper from Layer 1 (or mirror its `P(>=1)` / `P(top)` weights in `game/ai.js`) so `buildOpponentAnswerSet` weights candidate opponent hands by actual zone-tracking + tells instead of uniform sampling.

---

### Priority P3 — Native Rust/WASM, IS-MCTS & Layer 4 Pipeline (`game/native-ai.js`, `native/src/lib.rs`, `docs/exceed-ai-layer*.md`)

6. **Extend Native AI Protocol (`PROTOCOL_VERSION = 2` or backwards-compatible optional fields in `v1`):**
   - Allow `{ type: 'boost', cardKey, cancelPlan?: { followUp: 'strike' | 'exceed', secondBoostKey?: string } }` in `resolveNativeActionToEngineAction` (`game/native-ai.js:120`) and extend `decisionSnapshot` with `lethalEmergency`, `lastCopyThreatKeys`, and `deckRemainingKeys` so the Rust/WASM engine runs on exact parity with Classic AI.

7. **Complete Layer 2–4 GGST Integration Milestones:**
   - **Layer 2 (`solve_zero_sum_cfr`):** Include `{Anji +1 Force}`, `{Ramlethal +1 RNG Force}`, and `{Zato After Eddie-space choice}` as separate strategy rows so CFR+ finds true mixed equilibria over Force-augmented attacks.
   - **Layer 3 (`select_puct` / `ForcePruner`):** Feed `computeForceDiscardCost`-equivalent weights into `native::ForceCard::discard_cost`, cap IS-MCTS Cancel macro edges at depth 1 (depth 2 only when `multiCancelBurst` or MoveBoost→StatBoost with marginal `ΔEV >= 0.75`), and sample Wild Swings from true remaining `me.deck`.
   - **Layer 4 (`StateEncoder`):** Include the 7 GGST state channels (`gauge_minus_exceed_cost`, `gauge_continuous_boost_count`, `sealed_ultras_count`, `hand_at_or_below_3_after_play`, `deck_remaining_move_boost_ratio`, `deck_remaining_normals_ratio`, `first_cancel_available_this_turn`) in the feature tensor before Phase 1 bootstrap training.

---

## 4. Recommended Validation Protocol for Future Changes

Every P1–P4 change should clear three gates before merging:
1. **Differential & Unit Regression (`npm test` + `cargo test --manifest-path native/Cargo.toml`):** Pin every fixed bug and new micro-policy with deterministic tests (`lethalEmergency` override test, Jack-O Gauge-order Exceed test, Anji `{1}` Force breakpoint test, Layer 1 tell bounds test).
2. **A/B Self-Play Benchmark (200+ Headless Mirrors & Cross-Matchups):** Measure win-rate delta across *Sol vs. Ky*, *Leo vs. I-No*, *Jack-O vs. Potemkin*, *Happy Chaos vs. Faust*, and *Nagoriyuki vs. Baiken* (ensuring latency stays `< 50 ms/turn` in Classic JS AI and no planner timeout regressions).
3. **Architecture & Schema Guardrails (`tsc --noEmit` + `npm run build`):** Keep all character/card traits declarative in `game/cards.js` and registered in `scripts/validate-card-schema.mjs`, with zero `characterKey === ...` branches in `game/ai.js` or `game/ui.js` (`HANDOFF.md` §4b).

---

## 5. Priority P4 — Lessons from Counterplay Asymmetry (`(!)`), Corner Geometry & Difficulty Tier Discrepancies

Cross-auditing the external *Season 7 Overview & Roster Guide* against [`fighter_rating.md`](../fighter_rating.md) and [`docs/guilty-gear-strive-strategy-guides.md`](./guilty-gear-strive-strategy-guides.md) surfaced two high-leverage families of AI improvements plus a mandatory rules-conundrum guardrail table.

### 5.1 What the CPU AI Learns from Counterplay Asymmetry (`(!)`) & Arena-Edge Geometry

1. **Opponent-Archetype Counter-Heuristics Against the `(!)` Quartet (`Axl, Ramlethal, Millia, Chipp`):**
   - **vs. Axl Low `(!)` (`normalsRangeBonus: 2` — Range 1–2 Normal Deadzone):** Because Axl's Innate/Exceed shifts all of his shared Normals by `+0~2 RNG` (turning `Range 1` Normals into `Range 1–3` and `Range 2–3` Normals into `Range 2–5`, while his long pokes start at `Range 2+` or `3+`), pressing into **Range 1–2** against Axl neutralizes his long-range zoning tools (*Sickle Flash*, *Rainwater* poke advantage) and forces him onto a narrow subset of close answers (*Axl Bomber*, *Winter Mantis*, *Sickle Storm*). `planEvaluate` should reward closing into `dist <= 2` when `oppChar.normalsRangeBonus > 0`.
   - **vs. Ramlethal Valentine `(!)` (`setTimeOption` `{2}` Force for `+0~1 RNG`):** Whenever Ramlethal has `hand.length + gauge.length >= 3` (an attack card plus `{2}` Force), her effective threat envelope on *every* attack extends by `+1 max Range` (plus `+1 POW` if Exceeded). `buildOpponentAnswerSet` / `evalMatchupDetail` already models `simulateSetTimeOptionEffects` when the opponent can afford `setTimeOption.cost`; ensure `planBuildTables` (`oppInitiateValue`) also credits affordable opponent `setTimeOption` range extensions so the planner doesn't stand 1 space outside Ramlethal's printed range believing it is safe.
   - **vs. Stun-Gated Snowballers (`Millia Rage (!)` & `Leo Whitefang`):** Both fighters have `onAfterStrike` passives gated strictly on `strikeContext.opponentStunned` (Millia's `Draw 1 / Advance 2 / Retreat 2 / Advantage` menu; Leo's free `0`-Gauge Exceed). In `evalMatchupDetail`:
     - **When Piloting a Stun-Gated Fighter (`myStunsOpp && myChar.stunGatedPayoff`):** Add `+1.35` EV (or `+1.8` if Leo is un-Exceeded / Millia is Exceeded) when the attack connects AND `myDmg > oppEffectiveGrd`, so the AI actively seeks Speed + Power combinations that cross the opponent's Guard threshold rather than settling for non-stunning chip.
     - **When Defending Against a Stun-Gated Fighter (`oppStunsMe && oppChar.stunGatedPayoff`):** Penalize getting Stunned by `-1.35` EV beyond raw damage taken, making the defender strongly prefer high-Guard/Armor survival cards (*Focus*, *Sweep*, *Block*, *Faultless Defense*) over fragile speed gambles.
   - **vs. Chipp Zanuff `(!)` (`±1` Post-Strike Drift & `+3 POW to Opponent` Boosts):** When an opponent has an active Continuous Boost with positive `opponentPowMod` (Chipp's *Daijoubu!* or *Suck A Sage*, or C. Viper's *Full Power!*), `evalMatchupDetail` already adds `opponentPowMod` to `myPow`; additionally, `chooseStrikeSelection` should upweight high-Guard/Armor survivals (`grd >= 4 || arm >= 2 || stunImmune`) because surviving Chipp's Speed-7–9 opener converts his own `+3 POW` downside into a one-shot counter-kill.

2. **1D Arena Corner-Carry & Anti-Self-Cornering Geometry (`pos === 0 || pos === 8`):**
   - Several Season 7 cards gain explicit `+2 POW` when an opponent cannot be pushed the full distance because their back is against arena space `0` or `8` (Ramlethal's *Bajoneto* and *Delayed Explosion*, Sol's *Tyrant Rave*), while Goldlewis's *Absolute Defense* (`blocksOpponentPassThrough`) traps cornered opponents from escaping via *Dive* / *Dash*.
   - Conversely, Retreat-reliant zoners (Axl Low's *A Slow Waker* / *Rainwater*, Testament's *Exe Beast*) lose their primary spacing escapes when self-cornered at `pos === 0 || pos === 8`.
   - **Declarative Fix:** In `planEvaluate`, add a lightweight board-edge term (`cornerGeometryScore`):
     - Penalize `myPos === 0 || myPos === 8` by `-0.45` for zoners whose optimal range is `dist >= 3` (except Vega, whose `specialsUltrasStatModsIfAtEdge` explicitly wants the edge).
     - Reward `oppPos === 0 || oppPos === 8` by `+0.50` when the active fighter holds corner-collision payoff cards (`pushBonusIfBlocked`) or `blocksOpponentPassThrough` boosts.

---

### 5.2 What the CPU AI Learns from Difficulty Tier Discrepancies (`Section 1.C`)

Comparing community **Difficulty Flights** (*Onboarding Floor*) against our 3-axis ratings in [`fighter_rating.md`](../fighter_rating.md) explains why four "Novice / Beginner-Friendly" fighters (*Sol Badguy, Baiken, Millia Rage, I-No*) previously posted `12.5%–28.6%` AI-vs-AI win rates while "Intermediate" fighters (*Faust, Goldlewis*) posted `75.0%–85.7%`:

| Discrepancy Case | Community Flight vs. AI Win Rate | Root Optimization Trap in Generic AI Heuristics | Concrete Declarative AI Lesson & Fix |
| :--- | :--- | :--- | :--- |
| **1. Sol Badguy** | **Novice** vs. `3.5` Play Diff (`12.5%` W/R) | **The Resource-Cannibalizing Cancel Trap:** A human novice intuitively Cancels **once** per turn to trigger Sol's `+1/+2 POW` passive on a real hit and saves `3G–4G` for Exceed or *Tyrant Rave*. A naive AI either hoards Gauge too strictly or spends `1G` on Cancels that don't flip a Speed/Stun/Hit breakpoint, starving its finishers. | **Single-Cancel Breakpoint Gating (`powBonusIfCanceledThisTurn`):** In `planApplyMyAction` and `shouldAICancel`, credit `char.powBonusIfCanceledThisTurn(player)` on the post-Cancel Strike and require `ΔEV(Cancel) >= MRV(1 Gauge)` (or `preferredExceedReserveGauge: 1` preservation at `3G`) before committing the Cancel. |
| **2. Baiken** | **Beginner-Friendly** vs. `4.5` Play Diff (`14.3%` W/R) | **The Card-Hoarding vs. Low-Hand-Threshold Paradox:** Human beginners spend cards freely on Boosts, movement, and Baiken's `{1}` Action (`Pull 2 + Strike`), naturally landing at `≤ 3 cards in hand` and activating her `liveStatMods` bonuses (*Tatami*, *Youzansen*, *Karatakewari*, *Kabari*, *Hidden Weapon*). Generic AI `planEvaluate` weights `w.hand = +0.55` linearly up to 7 cards—causing the AI to **Prepare/draw out of Baiken's `≤ 3` power spike**! | **Low-Hand-Threshold Curve Inversion (`lowHandThreshold: 3`):** When `char.lowHandThreshold` is set and the fighter holds `≤ 4` cards with at least one in-range attack, **suppress `Prepare` / `Change Cards`** in `chooseAction` / `planCandidateActions` and add a peak bonus at `st.hand === 3 || st.hand === 4` (since setting 1 card from a 4-card hand reveals at `3` cards!). |
| **3. Millia Rage `(!)` & Leo Whitefang** | **Beginner-Friendly / Intermediate** vs. `3.5` Play Diff (`25.0%–28.6%` W/R) | **Unpriced Stun-Gated Character Passives:** Both fighters' signature passives (`onAfterStrike`) fire **only when the opponent is Stunned** (`myDmg > oppGrd` when acting first). Because `evalMatchupDetail` previously scored Stun only by zeroing `oppDmg`, the AI treated a non-stunning trade and a Stun-confirming hit with identical net damage delta as equal—missing Millia's free Advantage/reposition vortex and Leo's free `0`-Gauge Exceed! | **Declarative `stunGatedPayoff` Valuation:** Add `stunGatedPayoff: true` on `CHARACTERS.millia` and `CHARACTERS.leo`, adding `+1.35` to `+1.80` EV in `evalMatchupDetail` whenever `myHits && oppStunned` (and mirror the penalty when defending *against* them). |
| **4. I-No** | **Beginner-Friendly** vs. `3.0` Play Diff (`28.6%` W/R) | **Unchecked Paid Dive Actions (`actionForceCost: 1, alwaysStrikes: true`):** Human beginners use I-No's `{1} Action: Advance 2, Strike` when holding a winning close-range attack (*Guitar Stamping*, *Stroke the Big Tree*, *Sultry Performance*). If the AI fires the action simply because `wantsOutOfRange` is true at Range 3–4 while holding low-Guard / losing close cards, I-No pays `{1}` Force just to lose a Range 1 trade. | **Post-Move Exchange Gate on `alwaysStrikes` Actions:** In `scoreCharacterAction` and `planApplyMyAction`, gate paid `alwaysStrikes` actions (`ino`, `baiken`) on `postMoveBestExchangeEV > -0.25`, refusing to spend `{1}` Force to dive into a negative expected exchange. |
| **5. Faust & Goldlewis** | **Intermediate** vs. `2.0` Play Diff (`75.0%–85.7%` W/R) | **Smooth Additive Value Landscapes (Quadrant II):** Both fighters have high Mechanical Complexity (`3.5`), but their bespoke rules (Faust's free top-deck Boost + Strike; Goldlewis's 9-card hand limit and `+2` opening draw) are **unconditionally additive**—proving that AI win rate tracks **Play Difficulty (error-margin tightness)** rather than rules count. | **Benchmark Baseline Anchor:** Use Quadrant II vs. Quadrant I win-rate spread as the primary regression diagnostic when tuning `planEvaluate` and `evalMatchupDetail` weights. |

---

### 5.3 Rules Conundrum & Video-Game Hallucination Guardrails

To prevent LLM-generated summaries or external video-game guides from introducing invalid rules assumptions into `game/cards.js`, `game/engine.js`, or `src/ai/*`, enforce these seven ground-truth Exceed Season 7 invariants:

| Conundrum / Video-Game Misconception | Authoritative Exceed Season 7 Rule (`EXdata.xlsx` & `game/engine.js`) |
| :--- | :--- |
| **1. "Can Eddie, Servants, or Succubi be attacked, blocked, or body-block movement?"** | **No.** Only **Zato-1** has a board token (**Eddie**, `player.eddiePos`), and Eddie is *"not a character and is ignored when moving"*—he has no HP, no Eddie Gauge, never blocks movement, and only shifts Zato's Special/Ultra range origin (`engine.attackRange`). **Jack-O'** and **Testament** have **zero** board tokens (`Servants` = Continuous Boosts in play/Gauge). |
| **2. "Does Happy Chaos track Bullets and Concentration meters?"** | **No.** Happy Chaos has **no numeric meters**. His resource loop uses Exceed's **Sealed Area** (`player.sealedCards`): his Innate seals an Ultra from hand on `Hit` for `+1 POW & Advantage`, and *Super Focus* (`Cheap Shot`) / Exceed (`Deus Ex Machina`) interact with Sealed cards. |
| **3. "Does Nagoriyuki's *Bloodsucking Universe* lower his Blood Gauge?"** | **No.** Nagoriyuki has no separate Blood Gauge—his **remaining deck before Reshuffle** is his clock. Every Special (including *Bloodsucking Universe*) triggers his mandatory `Cleanup: Draw 4, Discard 2`. Only **Normals** and his Ultra **Wasureyuki** avoid advancing his deck clock. |
| **4. "Does Baiken's *Kabari* tether the opponent and block Retreat/Move?"** | **No.** Exceed Season 7 has **no Tether mechanic**. Baiken's Character Action pays `{1}` Force to `Pull 2` and `Strike`, and her cards scale off `hand.length <= 3`. |
| **5. "Do Ky Kiske or Testament apply Shock State / Stain debuff tokens?"** | **No.** Neither fighter places status counters on the opponent. Ky's passive triggers on his **first Cancel each turn** (`Advance/Retreat 1`, plus `Draw 1` in Exceed), and Testament's passive adds `Hit: Push or Pull 1` (`+ Draw 1` in Exceed) to all Normals. |
| **6. "Does Leo enter Brynhildr Stance on *Zweites Kaltes Gestöber* cross-up?"** | **No.** Leo's free Innate Exceed triggers **only during `After` when the opponent was Stunned** (`strikeContext.opponentStunned`), or when he plays the *Brynhildr Stance* boost (*Gravierte Würde*). |
| **7. "Is Axl's *Winter Mantis* a full-screen command grab?"** | **No.** In Exceed, *Winter Mantis* is a **Range `1–2`** Special (`POW 5, SPD 2`). Axl's full-screen poke is *Sickle Flash* (`Range 3–8`), while *Winter Mantis* is his close-range punish and `{2}`-Force push/draw Boost (*The March of the Wicked King*). |

