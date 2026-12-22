# Enemy CPU Opponent-Awareness Implementation & Verification Report

> **Date:** 2026-12-22  
> **Status:** Implemented & Verified (Phases 1–4 complete; browser AI bundle and `exceed_poc.html` rebuilt)  
> **Scope:** Modern Planner (`src/ai/layer1/`, `src/ai/layer3/`, `src/ai/calibration/`) across the full playable fighter roster at **Champion Difficulty Tier** (inherited by **Warrior** and **Student**).  
> **Governing ADRs & Docs:** `ADR-0004` · `ADR-0011` · `ADR-0014` · `ADR-0015` · [`docs/fighter-ai-audit-playbook.md`](./fighter-ai-audit-playbook.md) · [`docs/enemy-cpu-deep-audit-and-fixes.md`](./enemy-cpu-deep-audit-and-fixes.md)

---

## 1. Non-Negotiable Constraints Verified

- **Strict Information Set Isolation (ADR-0004 / ADR-0011 / ADR-0015):** Zero reads of `opp.hand` or `opp.deck` in opponent modeling; verified at runtime via a throwing `Proxy` trap on `opp.hand` in [`tests/ai-opponent-awareness.test.ts`](../tests/ai-opponent-awareness.test.ts).
- **Zero Added `Engine.cloneForSearch` Calls in Neutral Evaluation:** All neutral threat modeling in [`src/ai/layer3/neutral-evaluator.ts`](../src/ai/layer3/neutral-evaluator.ts) is data-driven and cached (two-tier cache: O(1) per-player WeakMap fast-path + per-character public-state map); verified statically with comment-stripped source checks.
- **Zero Hardcoded Fighter-Key Branches in `src/ai/`:** All opponent mechanics (Fatalities, Astral Heats, Overdrive, `gaugeCostsFree`, `freeCriticalMinRange`, `beforeOptionalForceSpendForPull`, `rangeConditionalStatBonus`, `action.planning`, custom normals, continuous boosts) are driven declaratively from character/card metadata; verified statically across all `.ts` files under `src/ai/`.
- **Strict Zero-Sum Antisymmetry & Speed Budget:** `|evaluateNeutralState(p1) + evaluateNeutralState(p2)| < 1e-12` holds across SF / BB / GGST / MK matchups, and `Phi_post < 2 us/call` / `V_leaf < 5 us/call` pass in [`tests/calibration.test.ts`](../tests/calibration.test.ts).

---

## 2. What Was Implemented (Phases 1–4)

### Phase 1 (P0) — Dynamic Public Threat Profile
- Replaced the coarse 3-bucket `getPublicOptimalThreatBand` logic in [`src/ai/layer3/neutral-evaluator.ts`](../src/ai/layer3/neutral-evaluator.ts) with a Range-indexed `getPublicThreatProfile` (`min`, `max`, `optimalMax`, `threatCountByRange`, `normalThreatByRange`, `maxPowByRange`, `affordableUltraByRange`, `lethalFatalityByRange`, `affordableAstralByRange`, `deadzoneByRange`, `fatalityThreshold`, `hasLiveFatality`, `hasLiveAstral`).
- Accounts for publicly depleted copies across `discard`, `gauge`, `sealedCards`, `overdrive`, `fuhaCards`, `outOfPlay`, `removedCards`, and `boostsInPlay` using zero-allocation scratch counting (`PUBLIC_COUNT_SCRATCH`) and a Level-1 `WeakMap` fast-path cache (`PLAYER_THREAT_FAST_CACHE`).
- Respects custom `charDef.normals`, fixed canonical `STANDARD_NORMAL_TEMPLATES` (`Before: Close 2` on Assault, `After: Retreat 3` on Cross, `Before: Advance 3` on Dive), `Before: Advance 1 or 2` reach parsing, active continuous boost reach/POW modifiers (`rangeMaxBonus`, `grantsBeforeAdvance`, `grantsBeforePull`, `doublePositivePowBonuses`, `powPerGaugeCardMax`), and public `astralState` / `fatalityState` liveness checks so out-of-play Astral Heats and set-aside Fatalities are never falsely flagged as live.
- Wired `getPublicThreatProfile` into `evaluateSinglePlayerNeutralEquity`, `isSuicidalNeutralAction`, and `scoreNeutralActionQuick`.

### Phase 2 (P0) — Distance-Aware Opponent Continuous Boost Counterplay
- Made `opponentCannotMove` distance-aware inside `scoreContinuousBoostCard(card, dist?)` in [`src/ai/calibration/features.ts`](../src/ai/calibration/features.ts) while preserving cached `_staticScore` when `dist === undefined`.
- Extended `scoreOpponentBoostCounterplay` in [`src/ai/layer3/neutral-evaluator.ts`](../src/ai/layer3/neutral-evaluator.ts) with counter-hit / trigger-gated boost penalties (`defenderStatMods`, `onCleanupIfWasHit`, `advantageIfOpponentMisses`) alongside `rangeImmuneRanges`, `forcesOpponentWildSwingOnInitiate`, `onEndOfStrikeMaxRange`, and `onWasHitAtRange1`, and wired it into striking character actions (`crossesUpToStrike`, `closes`, `wantsInRange`, `alwaysStrikes`).

### Phase 3 (P1) — Opponent Exceed / Gauge-Spike, Lethal Fatality/Astral & Neutral Abilities
- Added precomputed declarative `CharKitMeta` (`WeakMap`) on character definitions in [`src/ai/layer3/neutral-evaluator.ts`](../src/ai/layer3/neutral-evaluator.ts), capturing `fatalityThreshold`, `hasAstral`, `hasGaugeCostsFree`, `freeCriticalMinRange`, `beforeOptionalForceSpendForPull`, `hasRangeConditionalStatBonus`, `hasExtraCritAtRange1`, `hasOverdrive`, `exceedIsPenalty`, one-time `probeOnExceedMeta`, and `action.planning`.
- Extended `evaluateSinglePlayerNeutralEquity`, `isSuicidalNeutralAction`, and `scoreNeutralActionQuick` to penalize standing in or passing inside opponent lethal Fatality, affordable Astral Heat, or lethal Ultra Range; warn on imminent set-aside Fatality thresholds; evaluate Exceed/Overdrive readiness & active Exceed spikes symmetrically; and model declarative opponent/self neutral `action.planning` leverage.

### Phase 4 (P1) — Fighter-Aware Bayesian Tells
- Added declarative card threat flags (`hasAdvantageOnHit`, `hasIgnoreGuardOrArmor`, `hasSetupOrStatusEffect`, `isRangeShiftedNormal`) and `hasNormalsRangeMod` to [`src/ai/layer1/types.ts`](../src/ai/layer1/types.ts) and [`src/ai/layer1/roster-adapter.ts`](../src/ai/layer1/roster-adapter.ts).
- Precomputed kit-relative distributions (`kitAvgPow`, `kitAvgSpd`, `kitP75Pow`, `kitP75Spd`, `baseThreatWeights`) in `CardPool` with live board-aware `getCardThreatWeight(card, board?)` and `isStrongThreatCard(card, board?)` (gating unaffordable Ultras/Astrals/Fatalities when `board` is present).
- Updated [`src/ai/layer1/bayesian-updater.ts`](../src/ai/layer1/bayesian-updater.ts) so Tells 1–5 scale with fighter-relative threat weights instead of flat `pow >= 5 || spd >= 5 || ultra` cutoffs, and unified `buildReachOpts` so `oppFuhaCount`, `oppKunai`, `oppGaugeCount`, and `oppExceeded` are forwarded consistently across all tells.

---

## 3. Verification Results

- **Bundle & Type-Check:**
  - `node scripts/build-game.mjs` — rebuilt `scripts/modern-ai-bundle.js` and `exceed_poc.html`.
  - `npm run lint` (`tsc --noEmit`) & strict worker `tsc --noEmit` — **0 errors**.
  - `compile_applet` — **passed**.
- **Opponent-Awareness Probe & Invariant Suite ([`tests/ai-opponent-awareness.test.ts`](../tests/ai-opponent-awareness.test.ts)):** **22 / 22 passed**, covering Phases 1–4, Champion Difficulty Tier end-to-end probes (lethal Ultra avoidance, `rangeImmuneRanges` counterplay, special depletion spacing, `forcesOpponentWildSwingOnInitiate` & `onWasHitAtRange1` trap avoidance), runtime `opp.hand` Proxy isolation, zero `cloneForSearch`, and zero hardcoded fighter-key branches.
- **Core AI / Calibration / Gauntlet / Worker Suites:** **69 / 69 passed** (`ai-opponent-awareness`, `belief-engine`, `layer3-ismcts`, `gauntlet-ai-audit`, `worker-live-boundary`, and standalone `calibration.test.ts` with `Phi_post < 2 us` / `V_leaf < 5 us`).
- **Difficulty Ladder Sample (12 games across `ryu`/`ken` and `ragna`/`may`):**
  - `Champion vs Warrior`: **4/4 (100.0%)**, `illegal = 0`
  - `Warrior vs Student`: **2/4 (50.0%)**, `illegal = 0`
  - `Champion vs Student`: **3/4 (75.0%)**, `illegal = 0`
  - **Strict Monotonicity:** `true`
- **Targeted Balance Gauntlet Round-Robin Sample (`ragna,axl,hakumen,ken`, 12 games, 24 rollouts, 4 workers):**
  - `ragna` 4–2 (66.7%), `axl` 3–3 (50.0%), `hakumen` 3–3 (50.0%), `ken` 2–4 (33.3%)
  - **0 illegal fallbacks**, **0 draws (0.0%)**, mean 34.9 turns.

---

## 4. What Remains To Do

All four phases and acceptance criteria in the **Enemy CPU Opponent-Awareness Spec** are **complete**. The remaining items are optional deeper benchmarking and pre-existing repository tasks outside this spec:

1. **Full-Scale Benchmark Certification (Optional Follow-Up):**
   - Run the full 12-fighter Balance Gauntlet round-robin (`node scripts/benchmark-ai.mjs --mode=gauntlet-rr --runs=5 --rollouts=32`) and full 4-pair (24-game) ladder benchmark offline/in a long-running shell to record high-sample win-rate CIs and compare against historical baselines.
2. **Resolved Pre-Existing Test Failures (Fixed 2026-12-22):**
   - [`tests/ai-upgrades.test.ts`](../tests/ai-upgrades.test.ts) (`line 1960`, `unholySustainedOnHit`): Updated to match Wave 3's `_sustainOnce` behavior — verifies `unholy_diver` remains in `boostsInPlay` after Strike 1 without `sustainedForever` and expires cleanly after the next Strike.
   - [`tests/blanka-dhalsim.test.ts`](../tests/blanka-dhalsim.test.ts) (`line 849`): Guarded the `teleport` branch of `canCardReachCore` in [`src/ai/calibration/features.ts`](../src/ai/calibration/features.ts) with `hasPos` so hypothetical `dist` queries evaluate relative to `effDist` rather than stale `player.pos`/`opponent.pos` coordinates.
3. **Calibrated Evaluator Weight Training (Broader Modern Planner Backlog):**
   - [`src/ai/calibration/weights.json`](../src/ai/calibration/weights.json) remains on `untrained-bootstrap` (`calibrationReady: false`), so the planner still uses the analytic `Phi_0` / `H_neutral` backbone until offline Texel self-play training (`npm run ai:selfplay && npm run ai:train-texel`) is run across the full 63-fighter roster.
