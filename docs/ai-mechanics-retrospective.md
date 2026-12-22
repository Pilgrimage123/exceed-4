# CPU AI Engineering Retrospective: Astral Heat, Overdrive, Card-Naming Boosts & 1D Spatial/Tactical Parity

> **Historical Note ([ADR-0014](./adr/0014-modern-js-ts-planner-on-headless-rules-oracle.md)):** Empirical post-mortem of legacy **Classic JS** (`game/ai.js`) mechanics disconnects. `game/ai.js` is now frozen as a benchmark baseline; active AI development follows the JS/TS **Modern Planner** in [cpu-ai-core-architectural-analysis.md](./cpu-ai-core-architectural-analysis.md).  
> **Companion References:** [`docs/ggst-ai-findings-and-suggestions.md`](./ggst-ai-findings-and-suggestions.md) · [`docs/cards-and-rules-external-audit.md`](./cards-and-rules-external-audit.md)  
> **Scope:** Engineering experience, root-cause diagnostics, mathematical models, and real-world failure modes solved while upgrading the Exceed CPU AI across Season 5 (*BlazBlue*), Season 2 (*Street Fighter*), and Season 7 (*Guilty Gear -Strive-*). Sections 1–5 document the legacy Classic JS engine (`game/ai.js`); Section 6 documents the **Modern Planner** (`src/ai/`) and `game/ui.js` worker bridge (`2026-12-20`).

---

## 1. First-Principles Decomposition: Why Heuristic AI Breaks on Asymmetric Tabletop Mechanics

Decomposing the CPU AI's decision pipeline into atomic layers exposed four structural disconnects between **engine execution (`game/engine.js`)** and **AI evaluation (`game/ai.js` / `game/ui.js`)**:

1. **Scalar Distance (`dist`) vs. 1D Arena Topology (`pos ∈ [0..8]`):**
   - Distance-only helpers (`distanceAfterFreeMove(dist, amount, kind)`) assume an unbounded line where `Advance 3` from Range 2 always lands at Range 2 on the far side (`3 - 2 + 1 = 2`).
   - In the actual 9-space arena (`0..8`), advancing past an opponent occupies the first empty space beyond them (`oppPos ± (amount - dist + 1)`) **unless clamped by a corner wall (`0` or `8`)**. Even more critically, whether the fighter **crossed over** the opponent (`didCrossUp`) flips card text outcomes by 180°:
     - *Dive* (`gg_dive`, `dive`) & *Type One* (`noel_type_one`): cross-up grants **total attack immunity** (`unhittable = true`).
     - *Gauntlet Hades* (`ragna_gauntlet_hades`) & *Dankukyaku*: cross-up **forces a self-miss** (`selfCannotHit = true`).
     - *Mami Circular* (`plat_mami_circular`): cross-up unlocks **Ignore Armor**; *Ken's Tatsumaki* unlocks **Ignore Guard**; *Ryu's Tatsumaki* unlocks **Advantage**; *Ken's Guren Senpukyaku* grants **`+3 POW` only if you did NOT cross over**.
2. **Creation-Time Boost Value vs. Ongoing Active Boost Value:**
   - A Continuous Boost has two distinct value phases: **play-time value** (which includes one-shot `Now: Draw N` and `bonusAction`) and **in-play retention value** (only its remaining continuous modifiers and on-hit triggers).
   - Evaluating an already-active boost with `scoreBoostCardContextual` caused the AI to overvalue spent boosts like C. Viper's *Burning Dance* (`Now: Draw 3, take another action; [+] Opponent has +3 POW`). Once *Burning Dance* is in play, its `Draw 3` and `bonusAction` are already consumed—its only remaining effect is giving the opponent `+3 POW`!
3. **Marginal Resource Thresholds vs. Linear Greedy Spending:**
   - In Exceed, combat damage is non-linear around two step-function thresholds: **Stun** ($\text{Damage} > \text{Guard}$) and **Lethal** ($\text{Damage} \ge \text{Life}$).
   - Spending `{1}` Force (1 card from hand/gauge $\approx 1.2\text{–}1.8$ EV) for $+1\text{ POW}$ that neither stuns the defender nor kills them trades a full card for $1$ non-stunning chip damage—a catastrophic negative-EV play. Conversely, declining to spend `{1}` Force on *Block* when that 1 Force prevents Stun forfeits both *Block*'s counter-hit and its `Hit: Draw 1` rider.
4. **Sequential Decision Decoupling (Naming & Face-Up Commits):**
   - Naming a Normal with *Reading* (*Focus*) or *Matsuri* (*Kachofuugetsu Kai*) is not an isolated probability guess; it is a **two-step saddle-point problem**:
     $$\arg\max_{k \in \text{Normals}} \left( P(k \in \text{OppHand}) \cdot \max_{c \in \text{MyHand} \setminus \{c_{\text{boost}}\}} \text{EV}(c \text{ vs. } k) \right)$$
   - If the AI names the opponent's most probable Normal without checking whether its remaining hand beats that Normal—or forgets which Normal it just named when selecting its follow-up Strike card—the boost actively helps the opponent.

---

## 2. Architecture & Concrete Mechanisms Implemented

### 2.1 Season 5 Astral Heats & Zone-Transition Integrity
- **Burst Sealing (`sealAfterUse: true`):** All 9 BlazBlue Astral Heat **Burst** boosts (*"Draw 2. Seal this and take another action."*) and Hakumen's *Akumetsu* (*"Cleanup: Seal this."*) now transition directly into `player.sealedCards` instead of `player.discard`, preventing infinite recursion via discard-pile revival or reshuffling.
- **Public Astral State Tracking (`astralState === 'in_hand'`):** When a Season 5 fighter triggers a Manual Reshuffle, their Astral Heat enters their hand publicly (`astralState = 'in_hand'`). `unseenPoolForOpponent`, `sampleOpponentHand`, and `buildOpponentAnswerSet` now inject `astralKeyForCharacter(oppPublic.characterKey)` into the opponent's known/sampled pool until it is spent into `discard`, `gauge`, or `sealedCards`.
- **Planner & MRV Force Protection:**
  - `computeForceDiscardCost` applies a $+2.8$ retention premium to 0-Force `bonusAction` boosts that draw $\ge 2$ cards, ensuring the AI never pitches an Astral Heat as Force fodder before cashing in its free *Burst*.
  - `planApplyMyAction` models `bonusAction` boosts as **same-turn continuations** (`actor = 'me'`, `hand + drawCnt - 1 - forceCost`) rather than passing the turn to the opponent.

### 2.2 Overdrive Curation & Turn-Tick Chooser (`chooseOverdriveOption`)
- **Archetype-Driven Overdrive Curation (`doExceed`):** When moving cards from Gauge into Overdrive, `engine.js` curates cards by `CHARACTERS[key].overdrivePreference`:
  - `continuous_boost` (Platinum): prioritizes Continuous Boosts so her Overdrive can deploy them for free each turn.
  - `discard_match` (Bang): prioritizes unique Specials and cards matching `discard` copies to unlock his Overdrive triggers and 0-Gauge *Hyper Shadowstep Strike* (`4` unique Specials in Overdrive).
  - `value_mix` (Hakumen): prioritizes high-cost Ultras and premier Specials so his Overdrive returns them directly to hand while Exceeded makes his Ultras cost `0` Gauge (`effectiveUltraGaugeCost`).
- **Range-Simulated Overdrive Movement:** Directional Overdrives (Ragna's optional `Push 1`, Iron Tager's optional `Pull 1`, Noel's `Close or Retreat 1`, Taokaka's `Advance or Retreat 2`) compute post-move distance `simDist` via `Engine.simulateMovementPath` and compare `inRangeCount` and `bestMoveTarget` before and after the move, declining movement when it pushes the opponent out of the AI's hand range.

### 2.3 Card-Naming & Range-Naming Boosts (`chooseNamedCardKey`, `chooseRangeToName`)
- **Mode-Specific Target Selection:**
  - **`mode: 'discard'` (*Parry*, *Somersault Skull Diver / Shadaloo Intelligence*):** Weights candidate keys by unseen copy count ($1.65\times$ for 2+ unseen copies, $0$ for 0 unseen copies), current range reachability, and affordable Ultra Gauge cost. If `oppPublic.knownHandKeys` is non-empty, restricts directly to known cards in hand.
  - **`mode: 'force_normal'` (*Reading*, *Matsuri -Rock Parade-*):** Evaluates every Normal in the pool with $>0$ unseen copies against the AI's remaining hand (`me.hand` excluding the boost card itself) using `evalMatchup`, selecting the Normal that maximizes $\text{bestMyMatchupEV} + \text{copyWeight}$.
  - **Follow-Up Strike Binding (`activeReadingKey`):** `aiInitiateStrike` passes `activeReadingKey` into `chooseStrikeSelection` $\to$ `buildOpponentAnswerSet`, boosting the named Normal's prior weight in the opponent's answer set so the AI commits the exact counter-attack it planned for.

### 2.4 Mid-Strike Interactive Prompts (`resolveAIStrikeRequest`)
- **Enriched Engine Yields (`game/engine.js`):**
  - `optional_force_spend_pow` now yields `{ currentPow, powPerForce, defenderArm, defenderGrd, defenderLife, defenderStunImmune, isFirstActivation }`, automatically doubling `powPerForce` when `doublePositivePowBonuses` is active.
  - `sustain_choice` and `hadoken_recycle` now include `cardKey`.
- **Exact Breakpoint Solver:**
  - For `optional_force_spend_pow` (*Temple Massage*, *Thunder Knuckle*, *Slashy Slashy!*):
    $$\text{needLethal} = \left\lceil \frac{\text{defLife} + \text{defArm} - \text{curPow}}{\text{powPerForce}} \right\rceil, \quad \text{needStun} = \left\lceil \frac{\text{defGrd} + 1 + \text{defArm} - \text{curPow}}{\text{powPerForce}} \right\rceil$$
    The AI pays `needLethal` if affordable, else `needStun` ($\le 3$, within hand reserve) if `canStun` is true and current damage does not already stun, and otherwise spends `0` (or `1` only when hand Force $\ge 6$).
  - For `block_force`: computes `toSurvive` and `toAvoidStun` against `+2 ARM` per Force, paying to prevent Lethal or Stun while refusing to burn cards for non-stunning chip damage.

### 2.5 Face-Up Attack Commits (`chooseFaceUp` — Sagat & Happy Chaos)
- Replaces the card-only coin flip with a two-distribution comparison over sampled opponent hands (`sampleOpponentHand`):
  - **Hidden EV (`evHidden`):** Average `evalMatchup` of the unboosted `card` across the sampled opponent hand (modeling a defender who does not know which attack is set).
  - **Revealed Counter EV (`evFaceUp`):** Average of $\min_{c_{\text{opp}} \in \text{SampledHand}} \text{evalMatchup}(\text{boostedCard}, c_{\text{opp}})$ (modeling a defender who sees the face-up attack and deterministically selects their strongest counter in hand).
  - Commits face-up if and only if $\text{evFaceUp} \ge \text{evHidden} - 0.15$.

### 2.6 Active Continuous Boost Valuation & Multi-Boost Tech (`scoreActiveContinuousBoostValue`, `scoreOppBoostThreat`)
- **Separating Play-Time vs. Active Boost Value:**
  $$\text{scoreActiveContinuousBoostValue}(c) = \text{scoreBoostCardContextual}(c) - 0.6 \cdot \text{getBoostDrawCount}(c) - 1.0 \cdot \mathbb{I}(\text{bonusAction})$$
  Used by `chooseSelfBoostToDiscard` and Platinum's Exceed sustain choice so spent economy boosts with negative ongoing modifiers (*Burning Dance*) are discarded first and never sustained over real combat boosts.
- **Threat-Aware Opponent Boost Stripping (`scoreOppBoostThreat`):**
  - Returns `0` for opponent boosts that buff our own POW (`tb.opponentPowMod > 0` without defensive/stat mods), preventing the AI from wasting *Dive* (*Ukemi*) to strip an opponent's *Burning Dance*.
  - Adds $+3.2$ urgency when an opponent's `opponentCannotMove` boost locks out an out-of-range hand, or when `rangeImmuneRanges` blanks the current engagement distance.
- **Self-Boost Preservation on `includeSelf` Tech (*GG Dive*):**
  - When `oppBoostsInPlay.length === 0` and `b.discardsAnyContinuousBoost` is true, `scoreBoostCardContextual` applies a $-1.5$ penalty if the AI holds a positive own Continuous Boost (or $+0.8$ bonus if its own active boost is a spent *Burning Dance* liability).

---

## 3. Edge Cases & Failure Modes Caught During Verification

| Failure Mode / Edge Case | Root Cause Discovered | Resolution Implemented |
| :--- | :--- | :--- |
| **`parseBeforeMoverSpec` treating *Gauntlet Hades* (`Advance 1 or 2`) as optional `upTo: true`** | Regex matched `(\d+) or (\d+)` and unconditionally set `upTo = true`, causing `reachableDistsForCard` to assume Ragna could choose `Advance 1` at Range 1 to avoid side-swapping. In `cards.js`, *Gauntlet Hades* purposefully advances the full `2` spaces (`upTo: false`). | Set `upTo: !hasSelfSwapMiss` whenever card text contains `"If you Advanced/moved past the opponent, this attack does not hit"`, aligning `parseBeforeMoverSpec`, `reachableDistsForCard`, and `simulateForcedBeforeOutcome`. |
| **1D Cross-Up Distance Mismatch in `evalMatchupDetail`** | `reachableDistsForCard` used `distanceAfterFreeMove` (`amount - dist + 1`), which assumes `Advance 3` from `dist = 2` lands at `dist = 2`. In reality, advancing 3 spaces across an opponent on a 1D board steps onto `oppPos ± 1` (`dist = 1`, `pos 4 -> 6`), and 2 more spaces reach `dist = 3` (`pos 7`). Meanwhile, `Advance 3` from `dist = 3` (`pos 2 -> 6` over `oppPos = 5`) lands at `dist = 1`! | Computed exact 1D post-Before positions (`myBeforeRes = simulateForcedBeforeOutcome(...)`) and checked `cardReachesAtPostDist(myCard, myPostBeforeDist, myExtraRange)` alongside `cardReachesFrom`. |
| **Mocking `oppPublic` in Tests via `Object.assign({}, player, { knownHandKeys })`** | `publicInfoOf(p)` derives `handCount` from `p.hand.length` and filters `p.knownHandKeys` against live `p.hand` copies. Overwriting `knownHandKeys` on a shallow clone without updating `p.hand` caused `publicInfoOf` to see a mismatched `hand.length`. | Mutate `p.hand` and call `engine.recordHandReveal(p)` before `publicInfoOf(p)` so zone invariants match real gameplay. |
| **Platinum Deck-Out on Optional Cleanup Reveal** | Platinum's Innate offers an optional `"Reveal top card of deck"` during Cleanup. When `deck.length === 1` and `reshuffleUsed === true`, revealing and discarding/placing that last card risks immediate deck-out exhaustion. | Added an explicit guard in `resolveAIStrikeRequest` (`ctx.deckCount === 1 && ctx.reshuffleUsed && request.allowDecline -> return null`). |
| **Bang `chooseDeckLookDraw` Picking Raw POW Over EX Pair Completion** | `Sweep` (`POW 5, SPD 2` + `0`-Force Boost score) slightly outscored `Assault` (`POW 4, SPD 4` + `1`-Force Boost score) even when Bang already held a copy of `Assault` in hand. | Weighted EX-pair completion at `+2.3` and scaled peeked boost value by Force cost (`0.55` for `0`-Force boosts vs. `0.25` for `1+`-Force boosts), properly valuing the immediate `+1 POW / +1 SPD / +1 ARM / +1 GRD` EX upgrade. |

---

## 4. Verification Summary

- **Automated Test Suite:** `121 / 121` tests passing across `tests/exceed.test.ts`, `tests/ai-upgrades.test.ts` (`13 / 13` specialized AI & mechanics suites including 4-archetype AI-vs-AI full-game simulations and the 19-assertion Recommended Beginner fighters & Post-Reshuffle Deck Conservation suite), `tests/ai-part1.test.ts`, `tests/coach-part2.test.ts`, `tests/ggst-ai-p0.test.ts`, `tests/belief-engine.test.ts`, `tests/native-protocol.test.ts`, and `tests/portraits.test.ts`.
- **Information-Set Isolation & Generic Architecture:** Zero `characterKey === '...'` decision branches added to `game/ai.js` or `game/ui.js`; all opponent queries strictly consume `publicInfoOf(opp)`.
- **Follow-Up Audit (2026-12-10):** See [`docs/recommended-fighters-ai-analysis.md`](./recommended-fighters-ai-analysis.md) for the complete 6-fighter Recommended Beginner audit (`ryu`, `ken`, `giovanna`, `potemkin`, `may`, `ky`), empirical Champion AI-vs-AI benchmarks, the GGST 0-Force continuous boost-stacking loop fix, Strike end-of-turn draw rules parity, and Post-Reshuffle Deck Conservation.

---

## 5. Core CPU AI Architectural Overhaul & Lessons to Be Better Next Time (2026-12-10)

> **Audit & Implementation Reference:** [`docs/cpu-ai-core-architectural-analysis.md`](./cpu-ai-core-architectural-analysis.md) · `tests/ai-core-architecture.test.ts`

Following the read-only architectural diagnosis (`docs/cpu-ai-core-architectural-analysis.md`), five foundational upgrades were shipped inside `game/ai.js` and verified against `128 / 128` automated tests (`123` existing + `5` new architecture tests) plus live headless Chromium gameplay. Below is the distillation of **what went wrong before, why the new core choices work, and the concrete engineering habits to enforce next time.**

### 5.1 Architectural Lessons Validated in Code

1. **Exact Combinatorial Marginals (`computeExactOpponentMarginals`) > Monte Carlo Sample Count Tuning:**
   - **What failed before:** Sampling opponent hands `1..N` times caused rare or single-copy threats to vanish completely from `buildOpponentAnswerSet` whenever sampling missed them (Monte Carlo dropout), and EX-pair probability broke whenever 1 copy of a card was already revealed/known in hand and the 2nd remained unseen in the pool.
   - **What worked:** Computing exact noncentral hypergeometric marginals ($P(\text{count} \ge 1) = 1 - \binom{U - k}{H} / \binom{U}{H}$) and conditioning EX pairs on `knownCnt` ($1$ known + $1$ unseen yields exact pair availability `avail1` from remaining unseen draws) eliminates dropout even at `samples = 1`.
2. **Execute Real Hooks Declaratively (`simulateCharacterStrikeHooks`) Instead of Scraping Prose:**
   - **What failed before:** `evalMatchupDetail` missed character-level `attackBeforeHook`, `attackHitHook`, and `attackAfterHook` payoffs (Ragna life gain, Zato-1 Eddie Advantage, Noel Exceeded Advantage, Taokaka Before Advance, Jin Exceeded discard+draw, Goldlewis Exceeded draw, and C. Viper's Exceeded free Critical with active Continuous Boost).
   - **What worked:** Executing those hooks directly against a lightweight `dummyEngine` (cached by `(characterKey, cardType, exceeded, isInitiator, eddieInPlay)`) yields exact rule outcomes without maintaining duplicate prose regexes.
3. **Strict Zero-Sum Antisymmetry + Dominance Pruning + Joint Macro Evaluation:**
   - **What failed before:** Independent regret matching on non-zero-sum matrices ($A + B \neq 0$, caused by positive mutual hit bonuses) converged only to Coarse Correlated Equilibria, kept strictly dominated cards alive, and chose a card *before* checking `chooseFaceUp`.
   - **What worked:** Feeding antisymmetrized $(A_{\text{zs}}, -A_{\text{zs}})$ into `solveMixedStrategy`, pruning strictly dominated rows upfront, and jointly evaluating `faceUp: true` inside `chooseStrikeSelection` (auto-accepting positive `faceUpStatBonus` when defending `!iAmInitiator` because the initiator is already committed, so there is zero information leakage).
4. **1D Spatial Continuity (`myPos`, `oppPos`, `eddiePos`), Soft-Min Mix-Up Blending & Turn-Level Chaining in Neutral Planning:**
   - **What failed before:** `exchangeDetail` discarded 1D board/Eddie coordinates and priced Strikes as pure $\max_i \min_j$ (treating hidden attacks as if the defender sees them face-up), starving simultaneous mix-up fighters and blinding Zato-1's planner to Eddie placement (`eddiePos`). Meanwhile, root-hand lookup gave zero credit for drawing into empty-reach hands on Ply 3 or C. Viper's free Strike after a Continuous Boost.
   - **What worked:** Preserving optional `(myPos, oppPos, myEddiePos)` coordinates, blending $55\%$ worst-case with $45\%$ Quantal Response Softmax expectation inside `exchangeDetail`, modeling `mayStrikeAfterContinuousBoost` continuations in `planApplyMyAction`, and adding `deckDrawExchangeBoost` when root hand has zero in-range reach.
5. **Bounded Rationality via Quantal Response Softmax (`sampleQuantalSoftmax`) > Uniform $\epsilon$-Randomness:**
   - **What failed before:** Uniform random overrides at every micro-prompt created compound multi-step turn failure ($(1 - 0.4)^5 = 7.7\%$ clean turns at `Student`) and rules-ignorant blunders (throwing Range-1 Ultras at Range 6).
   - **What worked:** Sampling actions and Strike rows proportional to $\exp((Q_i - Q_{\max}) / \tau)$ cleanly separates difficulty tiers (`Champion` > `Warrior` > `Student`) while keeping blunder rates on suicidal lines near zero.

### 5.2 Practical Engineering & Testing Lessons ("How to Be Better Next Time")

1. **Always Verify Roster Data Shapes Before Coding Cross-Character Logic or Tests:**
   - Several fighters (`goldlewis`, `zato1`, `cviper`) store their `'ultra'` cards inside `CHARACTERS[key].specials` (tagged `type: 'ultra'`) rather than a separate `.ultras` array, and core symbols inside `exceed_poc.html` (`CHARACTERS`, `publicInfoOf`) are top-level lexical bindings rather than properties on `engine`. Inspect `cards.js` / `engine.js` object shapes directly before writing generic helpers or test assertions.
2. **Bind Selection Side-Effects Directly on Returned Selection Objects (Never Metadata-Only Flags):**
   - When implementing joint `faceUp` evaluation in `chooseStrikeSelection`, setting only `candidates[i].faceUpRecommended = true` without also copying `{ faceUp: true }` onto `candidates[i].selection` caused callers consuming `result.selection` to drop the face-up flag silently. Any decision folded into matrix evaluation must mutate the exact payload the caller consumes.
3. **Keep Upgraded Internal Signatures Backward-Compatible During Incremental Refactors:**
   - Adding `(myPosArg = null, oppPosArg = null, myEddiePosArg = undefined)` as trailing optional parameters to `exchangeDetail` and `oppInitiateDetail` preserved 100% compatibility with existing Coach (`adviseClassicTurn`) and heuristic callers while letting `planApplyMyAction` / `planEvaluate` pass live 1D coordinates immediately.
4. **Never Test Stale Bundles, Unfiltered Opponent Answers, or Stale Dev Servers:**
   - All unit tests load `/exceed_poc.html` and the container runs with HMR disabled. Every change to `game/*.js` **must** run `node scripts/build-game.mjs` before `npm test` and restart the server before headless Chromium inspection.
   - When asserting combinatorial answer-set completeness (`buildOpponentAnswerSet`), filter the baseline expected set by actual Strike legality (`isCardValidForStrike`) and Gauge affordability (`effectiveUltraGaugeCost <= gauge`) — omitting unaffordable Ultras from the answer set is correct pruning, not sampling dropout.
5. **Drive Live UI via Accessibility Roles and Respect Modal/Drawer Layers:**
   - In headless browser checks (`playwright-cli`), inspect the accessibility snapshot before clicking: right-rail drawers (`rail-drawer-backdrop`) intentionally intercept board clicks until collapsed (`button[title='Collapse Right Rail']`), and hand cards expose accessible names (`button "Strike with ..."`) without guaranteed `title` prefixes or visible static card names across randomized hands.
6. **Keep Remaining Architectural Debt Honest:**
   - `game/ai.js` still retains legacy regex helpers inside `evalMatchupDetail` and does not yet wire `src/ai/layer1`'s full Fisher DP / SO-ISMCTS engine directly (`docs/cpu-ai-core-architectural-analysis.md` Part IV). When tackling the next major AI milestone, replace regex combat evaluation with a shared headless `Engine.cloneForSearch` forward model rather than adding more regex patches to `game/ai.js`.

### 5.3 Recommended Fighter Audit & UI/UX Lessons (2026-12-10)

1. **Planner Hand Capacity (`PLAN_CONFIG.myCardCap = 8`) Prevents Full-Hand Blinding:**
   - **What failed before:** `PLAN_CONFIG.myCardCap` was clamped to 6 cards. When high-draw fighters (Ken, May, Giovanna, and BlazBlue's Noel) held 7 or 8 cards, cards at the end of hand were completely blinded to the 3-ply planner.
   - **What worked:** Expanding the cap to 8 and sorting candidate hand cards by payability and current-range reachability ensures every card in hand is evaluated without combinatorial explosion.
2. **Symmetric Quantal Response in Turn-Passing Evaluation (`oppInitiateDetail`):**
   - **What failed before:** `oppInitiateDetail` assumed 100% deterministic worst-case defense on Turn 1 while `exchangeDetail` used 55/45 Softmax mix. This asymmetry made passing the turn look artificially terrifying or overly optimistic depending on range.
   - **What worked:** Aligning `oppInitiateDetail` with the identical 55% worst-case / 45% QR soft-min profile creates consistent risk calibration across initiating vs. waiting.
3. **Strict Force Overpayment Parity Across UI & AI:**
   - **What failed before:** `pickForceCardsMRV` occasionally returned a 2-Force Ultra when paying for a 1-Force action, but `ui.js` rejected overpayment with `sumForceValue !== 1`, causing AI loops.
   - **What worked:** Enforcing `< need` parity across all action and move confirmation gates in `ui.js` while penalizing overpayment waste in `ai.js` (`excessForce * 1.1`).
4. **Hoverless Mobile & Desktop Design Discipline:**
   - **What failed before:** Relying purely on `:hover` for fighter descriptions left mobile touchscreen players with zero archetype or piloting cues, and long Innate actions clipped awkwardly on narrow buttons.
   - **What worked:** Providing permanently visible subtitle badges (`Low Diff • Street Fighter`), a 2-column mobile grid on `<= 520px`, 2-line clamped action button labels, and responsive modal header controls.

---

## 6. Modern AI Difficulty-Ladder Inversion, Cache Isolation & Worker Fallback Retrospective (2026-12-20)

> **Scope:** Active **Modern Planner** (`src/ai/layer2/*`, `src/ai/layer3/ismcts.ts`), worker bridge (`game/ui.js`), and regression coverage (`tests/ai-error-and-ladder-fixes.test.ts`) across the **63-fighter** roster.

### 6.1 Benchmark Outcome (`npx tsx scripts/benchmark-ai.mjs --mode=ladder`)

| Matchup / Metric | Before Fix | After Fix |
| :--- | :--- | :--- |
| **Champion vs Warrior** | `2/8 (25.0%)` | **`7/8 (87.5%)`** |
| **Warrior vs Student** | `7/8 (87.5%)` | **`5/8 (62.5%)`** |
| **Champion vs Student** | `5/8 (62.5%)` | **`8/8 (100.0%)`** |
| **Illegal Fallbacks** | `0` | **`0`** |
| **Strict Monotonicity** | `NO` | **`YES`** |

### 6.2 Core Root-Cause Lessons

1. **Deeper Noisy Search Can Strictly *Lose* to Shallower Minimax Equilibrium:**
   - **What failed:** At `depth <= strikeSampleDepth` (`Champion: 2`, `Warrior: 1`, `Student: 0`), `src/ai/layer3/ismcts.ts` discarded Layer 2's exact zero-sum equilibrium (`eq.gameValue`) and ran a single noisy rollout using `pickFastRolloutStrikeSelection` (which also injected `(rng() - 0.5) * 0.4` jitter). Shallower tiers returned cleaner `eq.gameValue` estimates, so **Champion lost `2–6` (`25.0%`) to Warrior**.
   - **Fix & rule going forward:** Never overwrite an exact minimax/CFR value with a single sampled continuation without variance control. Anchor root/follow-up Strike evaluations at `0.75 * vEq + 0.25 * vCont`, return `eq.gameValue` directly at `depth > 0`, sample defender responses from the equilibrium (`sampleLegalDefenderAction`) rather than a greedy picker, and keep rollout strike scoring free of artificial jitter (with a defensive `Block` floor and `+2.0` lethal bonus).
2. **Root Edge Selection Asymmetry & Heuristic Prior Traps at Low Rollout Counts:**
   - **What failed:** `Warrior`/`Student` (`personaWeight > 0`) selected `argmax(qValue)`, while `Champion` (`personaWeight === 0`) selected `argmax(visits)`. Under the ladder benchmark's `rollouts=60` budget, `P_prior` dominated visit allocation and forced Champion onto suboptimal edges even when an alternative explored edge had strictly higher `qValue` (and an unreachable `if (node.totalVisits > legal.length * 2 && bestIdx < 0)` dead branch obscured fallback logic).
   - **Fix & rule going forward:** Pick the highest `qValue` among adequately visited root edges (`visits >= Math.max(2, Math.floor(maxVisits * 0.3))`) to avoid both prior-driven traps and lucky 1-visit outliers. Keep fallback guards reachable (`if (bestIdx < 0)`).
3. **Every New Fighter Resource or Turn Flag Must Enter *All Three* AI State Keys:**
   - **What failed:** Custom fighters added `turnState.hadAdvantageThisTurn` (Laura), `turnState.canceledThisTurn` (Slayer), `kunai` (Chipp/Ibuki), `poisonClouds` (F.A.N.G.), `sealedCards` (Happy Chaos), and `overdrive` (BlazBlue) — none of which were keyed in `computeInfoSetKey`, `buildStrikeMemoKey`, or `buildCombatPrefix`. That silently caused `StrikeTranspositionCache` collisions and merged tactically distinct IS-MCTS nodes.
   - **Fix & rule going forward:** Whenever adding a player or turn combat field to `game/engine.js`, update `Layer2EnginePlayer` (`src/ai/layer2/types.ts`), `buildCombatPrefix` (`src/ai/layer2/strike-resolver.ts`), `computeInfoSetKey`, and `buildStrikeMemoKey` (`src/ai/layer3/ismcts.ts`) in the same change.
4. **Silent `.catch(() => { ... })` Handlers Turn Worker Failures Into Rule Violations & Throwaway Turns:**
   - **What failed:** All **7** `ModernWorkerBridge` `.catch` handlers in `game/ui.js` (`chooseMulligan`, `chooseOverdrive`, `chooseDiscardToMaxHand`, `solveStrike` defense/initiate, `resolveStrikeYield`, `planNeutral`) swallowed errors silently and fell back to destructive defaults: skipping max-hand discard (breaking the hand-limit rule), skipping mulligan, blindly picking `options[0]` for Overdrive, returning `false` for *any* strike yield (including `self_move`/selection prompts), forcing `wildswing` on Strike initiate/defense, and passing with `prepare` on neutral turns. Sync `resolve_strike_yield` also coerced missing `payload` to `false`.
   - **Fix & rule going forward:** Never write empty `.catch(() => { ... })` around async/worker AI calls. Always `console.error('[ModernWorkerBridge] ... failed; using local fallback:', err)` and delegate to the real local fallback (`chooseAction`, `chooseStrikeSelection`, `resolveAIStrikeRequest`, `chooseMulliganSetAside`, `chooseOverdriveOption`, MRV discard loop). Check `answer !== undefined` on sync worker payloads, and hoist local fallback closures (`runLocalInitStrike`) *above* async branches so they never depend on TDZ timing.

### 6.3 Diagnostics, Tooling & Test Pitfalls Encountered

- **Importing `scripts/benchmark-ai.mjs` directly fails:** It uses top-level `await` (`ERR_REQUIRE_ASYNC_MODULE` under `npx tsx -e`) and does not export `createSandbox`. For ad-hoc diagnostics, construct a VM sandbox loading `compileModernAiBundle()` from `./scripts/build-game.mjs`.
- **Headless `Engine` initialization:** `Engine` has no `.setupMatch(...)` helper in tests — access fighters with `e.P('p1')` / `e.P('p2')` and deal opening hands with `e.draw(e.P('p1'), 5); e.draw(e.P('p2'), 5);`.
- **Live browser selectors (`playwright-cli`):** Action buttons include leading emoji and multiline labels (e.g., `"🃏\n Prepare\n Draw a card"`), so avoid `^` start anchors on button text regexes.
- **Benchmark resource contention:** Running `benchmark-ai.mjs` with default workers can starve the container; pass `--workers=2` for parallel runs, avoid running it alongside timing-sensitive tests (`tests/layer2-strike.test.ts`), and never run `pkill -f "benchmark-ai.mjs"` (it matches its own shell command).

### 6.4 Honest Open Debt (Next AI Milestones)

> **2026-12-21 Update:** Deep Worker-boundary UID/payload bugs, F.A.N.G. poison cache collisions, Goldlewis EX enumeration, post-Strike range-disruption `oppUnseenSummary`, Harsanyi `oFromWs = true`, SO-ISMCTS selection-bias conditioning, Overdrive scoring bugs, and Layer 1 `isWildSwing`/observation replay issues were diagnosed and resolved in [`docs/enemy-cpu-deep-audit-and-fixes.md`](./enemy-cpu-deep-audit-and-fixes.md) (`tests/worker-live-boundary.test.ts`).

- **Small ladder sample (`n = 8` per pair):** `--mode=ladder` runs only 8 games per tier pairing at reduced rollouts (`60/24/10`), leaving high variance on single-pair win rates. Increase sample count or pair with `--mode=promotion` (Champion vs frozen Classic JS baseline) after future search/value changes.
- **Untrained calibration weights:** `ModernWorkerBridge.ping()` currently reports `calibrationReady: false, calibrationGames: 0` (expected bootstrap schema per `tests/calibration.test.ts`). On-policy Texel recalibration has not yet been run across the 63-fighter roster.
- **Mixed-Nash Wild Swing rate (Structural Pricing Root Cause):** Beyond finite-sample CFR+ (`sampleCount: 28, maxIterations: 120`), `evaluator.ts` prices marginal hand cards at $\approx 0.85\text{–}1.30$ HP-eq vs. $0.18$ HP-eq per deck card, making **Wild Swing** an exact best-response mix against outranged/evasive lines. Address via Texel self-play calibration once weights are trained.
- **Minor `game/ui.js` cleanups:**
  - `aiFinishNonStrike` (`game/ui.js:4640`) invokes `this.aiDiscardToSeven()` without passing the `this.engine.beginTurn(this.humanId)` continuation callback — low risk while the worker is fast, but passing `cb` removes any async race.
  - The local discard loop inside `aiDiscardToSeven`'s `.catch` duplicates lines `1586–1603`; extract a shared local closure (matching `runLocalInitStrike`) next time `game/ui.js` is edited.
- **Missing `HANDOFF.md`:** Referenced at the top of `CHANGELOG.md`, not present at repo root.

### 6.5 Checklist for the Next AI or Custom-Fighter Change

1. Added any player/turn state field in `game/engine.js`? Update `Layer2EnginePlayer`, `buildCombatPrefix`, `computeInfoSetKey`, and `buildStrikeMemoKey` in the same PR.
2. Added any `ModernWorkerBridge` call in `game/ui.js`? Log the error via `console.error(...)`, fall back to the real local AI helper, check `!== undefined` on sync responses, and hoist fallback closures above async branches.
3. Changed search/rollout/selection logic in `src/ai/layer3/ismcts.ts` or `src/ai/layer2/`? Verify **both** unit tests (`tests/ai-error-and-ladder-fixes.test.ts`, `tests/layer2-strike.test.ts`, `tests/layer3-ismcts.test.ts`) **and** `npx tsx scripts/benchmark-ai.mjs --mode=ladder` for `Strict Monotonicity: YES` and `0` illegal fallbacks.
4. Changed `game/*.js` or `src/ai/*`? Run `npm run native:export-roster && npm run build:game && node scripts/validate-card-schema.mjs` before testing or inspecting the live app.
