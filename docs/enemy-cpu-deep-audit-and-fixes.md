# Enemy CPU Deep Audit & Remediation Report (Modern Planner & Live Worker Boundary)

> **Date:** 2026-12-21  
> **Scope:** Deep structural, game-theoretic, and live-execution audit across the **Modern Planner** ([`src/ai/`](../src/ai/)), Web Worker protocol ([`src/ai/worker/`](../src/ai/worker/)), **Rules Oracle** / **Headless Forward Model** ([`game/engine.js`](../game/engine.js)), live UI controller ([`game/ui.js`](../game/ui.js)), and **Trainer** bridge ([`game/coach.js`](../game/coach.js)).  
> **Governing Specs & ADRs:** [`GLOSSARY.md`](../GLOSSARY.md) · [`ADR-0004`](../docs/adr/0004-card-key-protocol-and-canonical-information-set.md) · [`ADR-0011`](../docs/adr/0011-rules-oracle-is-sole-rules-authority-for-cpu.md) · [`ADR-0012`](../docs/adr/0012-enemy-cpu-design-targets.md) · [`ADR-0014`](../docs/adr/0014-modern-js-ts-planner-on-headless-rules-oracle.md) · [`ADR-0015`](../docs/adr/0015-persona-driven-difficulty-and-modern-planner-core-fixes.md)  
> **Related Retrospectives:** [`docs/ai-mechanics-retrospective.md`](./ai-mechanics-retrospective.md) · [`docs/phase0-audit-and-error-fixes.md`](./phase0-audit-and-error-fixes.md)

---

## 1. Executive Summary: Why Benchmarks Missed Live Failures

Testing `Engine.runHeadlessMatch` executes policies **in-process on the live `Engine` instance**, where card runtime UIDs (`c1..c60`) match directly. By contrast, live browser gameplay and the Web Worker route every decision through `engine.getInformationSet(actorId)` → `Engine.fromInformationSet(infoSet, null)`.

Before this remediation pass, **14 deep defects** existed across that boundary and inside Layers 1–3—making the live **Enemy CPU** behave substantially worse than headless **Strength Benchmark** numbers suggested:

| Category | Defect Count | Headline Impact |
| :--- | :---: | :--- |
| **1. Worker UID Split-Brain & UI Payload Drop** | 5 | Live **Enemy CPU** spent **0 Force** on *Block* and died holding full hands; Hakumen Overdrive picked `Block` over 0-Gauge Ultras; `ui.js` ignored `burst`, multi-card `changecards`, Season 4 `Cancel`, and modal `boostChoice` payloads, silently reverting to frozen **Classic JS**. |
| **2. Layer 2 Strike Solver & State Caching** | 5 | Missing `poisoned` / `poisonClouds` coordinates caused F.A.N.G. transposition cache collisions (`0.566` cached vs `2.042` true); Goldlewis enumerated illegal 4-Gauge EX Ultras at 3 Gauge into forced **Wild Swings**; `oppUnseenSummary` ignored post-Strike range disruption; Harsanyi opponent **Wild Swing** copied `oFromWs = false` columns; **Trainer** could recommend 0%-support dominated rows over Nash equilibrium actions. |
| **3. Layer 3 SO-ISMCTS Search & Overdrive** | 4 | Dead `strikeSampleDepth` guard; opponent Strike selection bias erased at `depth = 1` by unconditional belief re-evaluation; Rollout-1 locked opponent priors; unrebound modal boost UIDs across determinizations + Ragna/Iron Tager Overdrive scoring bugs. |
| **4. Layer 1 Belief & `fromInformationSet` Fidelity** | 3 | Wild Swing Strike initiations spiked Bayesian *Hadoken* hand probability (`0.33 → 0.90`); `move` tells lacked `fromDist`/`forceSpent` and replayed against *today's* board state after hand reveals; Happy Chaos `deusSummoned` lost 1 deck card (`20` instead of `21`) + missing turn flags/`strikeFocusActive`. |

---

## 2. Detailed Root-Cause Analysis & Fixes Implemented

### 2.1 Live Worker UID Preservation & UI Payload Fidelity

1. **Worker UID Mismatch (`resolve_strike_yield`, `choose_overdrive`, `burst`, `coach.js`):**
   - *Root Cause:* `Engine.fromInformationSet` previously reset `e._nextUid = 1` when building the Worker engine (`c1..c30` for the actor), whereas in live human-vs-CPU matches `p2` (**Enemy CPU**) owns `c31..c60`. Returning Worker UIDs (`{ uids: ['c5', 'c2'] }`, Hakumen Overdrive card keys, Platinum sustain UIDs, or `burst` `boostUid`) caused `engine.js` UID lookups to match zero cards—spending 0 **Force** on `block_force` (KO'ing Ken at 4 Life through *Block* while holding 5 cards) and `optional_force_spend_pow`, failing Platinum's boost sustain lookup, returning `Block` for Hakumen's Overdrive, and failing `useBurstAction`.
   - *Fix:*
     - [`game/engine.js`](../game/engine.js) (`Engine.buildPublicPlayer` & `Engine.fromInformationSet`) and [`src/ai/worker/protocol.ts`](../src/ai/worker/protocol.ts): Preserved runtime `uid` strictly for the **actor's own zones** (`handUids`, `gaugeUids`, `discardUids`, `overdriveUids`, `chargedCardUid`) and **public `boostEntries`**, while seeding `e._nextUid` above the max live UID so synthetic opponent cards never collide with actor UIDs. Opponent private zones remain **100% hidden** (no opponent `handUids`/`handKeys` exposed).
     - [`game/coach.js`](../game/coach.js) (`mapExecToUiExec`): Verifies `mapped.uid` actually exists in `player.hand` before keeping it for `boost` execution.

2. **`game/ui.js` `_executeCpuAction` Silently Dropped **Modern Planner** Payloads:**
   - *Root Cause:* [`game/ui.js`](../game/ui.js) read legacy properties (`action.n`, `action.uids`, `action.cancelPlan`) instead of `NeutralActionPayload` fields (`count`, `forceUids`, `forceCardKeys`, `cancel`, `cancelMoveDirection`, `followUpStrike`, `followUpAction`, `retreatAfterBoost`, and all 16+ modal `boostChoice` keys), reverting live play to frozen **Classic JS** heuristics and unseeded randomness.
   - *Fix ([`game/ui.js`](../game/ui.js)):*
     - Added `_resolveActionForceUids(player, action, need, ...)` honoring `action.forceUids` → `action.forceCardKeys` before falling back to local Force picking across `action`, `move`, `changecards`, and `boost`.
     - Updated `burst` to fall back by `cardKey` if `boostUid` is absent; updated `changecards` to honor `forceUids` / `forceCardKeys` and `action.n || action.count || 1`.
     - Updated `exceed` (`handToGaugeKey`, `followUpStrike`, `followUpAction`), `action` (`handToGaugeKeys` in `aiRunHandToGaugeAction`, `deckLookKey`, `followUpStrike`), `move` (`followUpStrike`), and `boost` (complete `boostChoice` pass-through for `card_name`, `normal_name`, `range_name`, `boost_target`, `push_pull`, `direction`, `optional_hand_to_gauge`, `eddie_space`, `whirlwind_scouter`, `self_advance`, `self_close`, `self_move_up_to`, `opp_hand_discard`, `teleport_space`, `teleport_adjacent`, `poison_clouds`, `life_for_draw`, `gauge_or_move`, `bonusForceKeys`, plus `retreatAfterBoost`, `followUpStrike`, and Season 4 `cancel` / `cancelMoveDirection`).

3. **`fromInformationSet` State Completeness (Happy Chaos `deusSummoned`, Turn Flags, Mid-Strike *Focus*):**
   - *Root Cause:* Without a determinization override, `Engine.fromInformationSet` omitted Happy Chaos's outside-the-game `hc_deus_ex_machina` (`copies: 0`), rebuilding his opponent pool 1 card short (`deck = 20` instead of `21`). Public mid-Strike `strikeState.focusActive` and once-per-turn flags (`fangRetreatUsedThisTurn`, `scorpionPullDrawUsedThisTurn`, `firstCancelThisTurn`, `exceedAtEndOfTurn`, `revertPending`) were also omitted.
   - *Fix:* Propagated these flags cleanly through [`game/engine.js`](../game/engine.js) (`buildPublicPlayer`, `fromInformationSet`) and [`src/ai/worker/protocol.ts`](../src/ai/worker/protocol.ts), injecting `hc_deus_ex_machina` into Happy Chaos's reconstructed hand when `snap.deusSummoned` is true.

---

### 2.2 Layer 2 Strike Solver & State Caching

1. **Transposition Cache Collision on F.A.N.G. `poisoned` & `poisonClouds`:**
   - *Root Cause:* `buildCombatPrefix` ([`src/ai/layer2/strike-resolver.ts`](../src/ai/layer2/strike-resolver.ts)), `computeInfoSetKey`, and `buildStrikeMemoKey` ([`src/ai/layer3/ismcts.ts`](../src/ai/layer3/ismcts.ts)) hashed only `poisonClouds.length` and omitted `poisoned`, causing cached F.A.N.G. solves with cloud `[1]` (`poisoned = false`) to collide with cloud `[4]` under the opponent (`poisoned = true`) — returning `0.566` (`cacheHit = true`) instead of `2.042`.
   - *Fix:* Added `poisoned?: boolean` to `Layer2EnginePlayer` ([`src/ai/layer2/types.ts`](../src/ai/layer2/types.ts)) and hashed both `poisoned` states plus sorted `poisonClouds` Arena Space coordinates into all three cache/state keys.

2. **Illegal EX Enumeration Beyond Base Gauge Cost:**
   - *Root Cause:* `enumerateActorStrikeActions` ([`src/ai/layer2/strike-resolver.ts`](../src/ai/layer2/strike-resolver.ts)) checked `getEffectiveCardGaugeCost <= gaugeCount` without adding `exExtraGaugeCost`, causing fighters like Goldlewis at 3 Gauge (2 + 2 = 4 Gauge required for EX *Down With The System*) to enumerate and boost illegal EX Strikes that discarded both Ultras and forced a **Wild Swing**.
   - *Fix:* Added `exExtraGaugeCost` (when `kind === 'ex'` and `!gaugeCostsFree`) directly into `emitVariants` affordability gating.

3. **Frozen Pre-Strike `oppUnseenSummary` & Empty-Deck / Invalid-Flip Wild Swing Accounting:**
   - *Root Cause:* `oppUnseenSummary` was computed once at pre-Strike distance/Gauge, giving **zero range-disruption credit** when pushing a Grappler from Range 1 to Range 4 ($\approx 0.45$ HP-eq blind spot on sampled Zangief hands) or draining opponent Gauge. Meanwhile, `commitConcreteAction` for `fromWildSwing` failed to auto-reshuffle empty decks (`reshuffleUsed = false`), left `deck.length` un-decremented on synthetic keys, and ignored `expectedInvalidFlips` mill cost.
   - *Fix:* Extended `evaluatePostStrikeState` ([`src/ai/layer2/evaluator.ts`](../src/ai/layer2/evaluator.ts)) to accept a fast `(dist, oppGauge)` cached resolver (`computeOppUnseenSummaryAt` in [`src/ai/layer2/strike-resolver.ts`](../src/ai/layer2/strike-resolver.ts)), fixed empty-deck auto-reshuffle + deck consumption inside `commitConcreteAction`, and folded `expectedInvalidFlips * 0.18` into non-terminal Wild Swing expectations.

4. **Harsanyi Per-Type Opponent Wild Swing (`oFromWs = true` & Exact Legality):**
   - *Root Cause:* Root Harsanyi CFR+ types evaluated `topLegalKey` via `desc.gaugeCost <= oppGauge` (missing `effectiveUltraGaugeCost` & `isValidStrikeCard` for Exceeded Hakumen / Nagoriyuki) and copied `payoffs[origRow][singleCol]` — which had been simulated with `oFromWs = false` (hand card cost and skipped `fromWildSwing` hooks).
   - *Fix ([`src/ai/layer2/strike-resolver.ts`](../src/ai/layer2/strike-resolver.ts)):* Precomputed exact per-card `isValidStrikeCard` / `getEffectiveCardGaugeCost` eligibility and evaluated `wsPayoffs` with `oFromWs = true` memoized per `topLegalKey` (accounting for invalid flip milling).

5. **Trainer Indifference Ranking Noise:**
   - *Root Cause:* In a solved zero-sum Nash equilibrium, dominated rows outside support can register marginally higher `expectedValue` ($> 10^{-6}$) than primary Nash actions due to finite-iteration CFR+ noise, causing `advisePosition` ([`src/ai/layer3/trainer.ts`](../src/ai/layer3/trainer.ts)) to recommend `0%`-support plays.
   - *Fix:* Ranked Strike advice primarily by positive Nash support (`probability >= 0.02`, then probability separation $> 0.05$), using `expectedValue` to break genuine indifference ties.

---

### 2.3 Layer 3 SO-ISMCTS Search & Overdrive Chooser

1. **Overdrive `decline`, `push`, and `pull` Scoring Bugs (`selectBestOverdriveOption`):**
   - *Root Cause:* `'push'` and `'decline'` fell into the card-UID `else` branch (`score = 0.45`), making Ragna push at Range 1 and Tager prefer `'decline'` over `'pull'` at Range 1–2 (`pull` only simulated `dist - 1` instead of `Pull 2`).
   - *Fix ([`src/ai/layer3/force-pruner.ts`](../src/ai/layer3/force-pruner.ts)):* Added explicit `'push'` (`dist + steps`) and `'decline'` (`0` neutral baseline) branches, parsed numeric step amounts from `opt.label` (properly testing `Pull 2` for Tager and `Advance/Retreat 2` for Taokaka), and populated `targetBoostKey` / `handToGaugeKey` in `buildCanonicalBoostChoice` so cross-determinization UID rebinding always resolves.

2. **SO-ISMCTS Selection-Bias Conditioning, Prior Freezing, Dead `strikeSampleDepth`, & Modal Rebinding:**
   - *Fixes ([`src/ai/layer3/ismcts.ts`](../src/ai/layer3/ismcts.ts)):*
     - Appended the branch's observable `{ type: 'strike', dist, isWildSwing: false }` tell inside `solveStrikeCached` when the opponent initiates a Strike at `depth >= 1` (`beliefMode === 'bayesian'`), eliminating unconditional prior optimism without leaking hidden opponent hand cards.
     - Updated `InfoSetNode` edge priors using an online mean (`edge.prior += (priors[i] - edge.prior) / edge.availVisits`) rather than freezing Rollout 1's determinization.
     - Rebound modal `boostChoice.handToGaugeUid` and `boostChoice.targetBoostUid` across determinizations in `bindPayloadToDeterminization`, deleting stale unmatched UIDs.
     - Replaced the tautological `depth > 0 || depth > strikeSampleDepth` guard with `depth > 0 || strikeSampleDepth === 0` (preserving `docs/ai-mechanics-retrospective.md` §6.2.1's `0.75 * vEq + 0.25 * vCont` variance control at root while actually honoring `Student`'s `strikeSampleDepth = 0`).

---

### 2.4 Layer 1 Belief Engine & Observation Fidelity

1. **Wild Swing Hand-Intent Spike (`isWildSwing`):**
   - *Root Cause:* `engine.js` logged `{ type: 'strike', dist }` without `isWildSwing`, causing **Champion** `BayesianUpdater` to spike *Hadoken* probability from `0.331` to `0.903` immediately after a Range-6 **Wild Swing**.
   - *Fix:* Passed `isWildSwing: !!(attackerSel && attackerSel.fromWildSwing)` in [`game/engine.js`](../game/engine.js).

2. **`move` Kinematics, Strike-Yield `force_discard`, Historical Board Replay, & Reveal Expiration:**
   - *Root Cause:* `advanceSelfPaid` / `retreatSelfPaid` omitted `fromDist` and `forceSpent`; `force_discard` (`Tell 3`) was never recorded during combat; historical tells replayed against *today's* board/Gauge state and kept affecting beliefs even after a full hand reveal.
   - *Fix ([`game/engine.js`](../game/engine.js), [`src/ai/layer1/roster-adapter.ts`](../src/ai/layer1/roster-adapter.ts)):*
     - Recorded `fromDist` and `forceSpent` on `move` observations; recorded `force_discard` when Hand Force is pitched during `block_force` or `optional_force_spend_pow`.
     - Stamped `aiObs` entries with `_seq` and `_board` snapshot context plus `obsSeq` on `revealedHand`, allowing `buildOpponentBeliefForTier` to filter pre-reveal tells (`_seq <= obsSeq`), replay against historical board context, and gently decay older observations (`0.8^age`).

---

## 3. Verification Summary

- **Build & Type-Check:**
  - `node scripts/build-game.mjs` — **passed** (`Built exceed_poc.html (3,904,156 bytes)`).
  - `node .\node_modules\typescript\bin\tsc --noEmit` — **passed** (`0` errors).
- **Live-Boundary Regression Suite ([`tests/worker-live-boundary.test.ts`](../tests/worker-live-boundary.test.ts)):** **13 / 13 passed** (`0` failed).
- **Full Automated Test Suite (`npm.cmd test`):** **298 / 300 passed** during full parallel run; the 2 failures were micro-timing budget checks under 37-file parallel CPU contention (`calibration.test.ts:199` at `3.600 us/call` vs `2 us`, `layer2-strike.test.ts:242` at `136.9 ms` vs `100 ms`). Re-running `tests/calibration.test.ts` and `tests/layer2-strike.test.ts` without parallel contention passed **11 / 11** (`0` failed). All functional assertions across all 300 tests passed.
- **Difficulty Ladder Benchmark (`node .\node_modules\tsx\dist\cli.mjs scripts/benchmark-ai.mjs --mode=ladder --workers=2`):**
  - `Champion vs Warrior`: **`6/8 (75.0%)`**
  - `Warrior vs Student`: **`4/8 (50.0%)`**
  - `Champion vs Student`: **`7/8 (87.5%)`**
  - `Illegal Fallbacks`: **`0`**
  - `Strict Monotonicity`: **`YES`**

---

## 4. Remaining Scope & Explicit Non-Changes

- **Calibrated Weight Training (`src/ai/calibration/weights.json`):** The checked-in artifact remains `untrained-bootstrap` (`calibrationReady: false`), so evaluation continues on the analytic `Phi_0` / `H_neutral` backbone until offline Texel self-play training (`npm run ai:selfplay && npm run ai:train-texel`) is executed across the 63-fighter roster.
- **Hand-Card vs. Deck-Card Economic Slope (`evaluator.ts`):** `diminishingHandUtility` ($\approx 0.67\text{–}1.30$ HP-eq marginal hand cost) vs. $0.18\text{ HP-eq/card}$ deck cost was preserved intentionally rather than ad-hoc re-tuned, so **Strength Benchmark** balance baselines remain comparable until Texel recalibration.
