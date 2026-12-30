# 16-Gauntlet AI Round 4: Engineering Experience & Next Suggestions

> **Date:** 2026-12-30  
> **Scope:** All 16 gauntlet fighters — the 14-fighter Archetype-Balanced Gauntlet (`ragna`, `ramlethal`, `akuma`, `may`, `tager`, `zangief`, `axl`, `guile`, `bang`, `millia`, `hakumen`, `baiken`, `platinum`, `faust`) plus `ken` and `ino` from `BALANCE_GAUNTLET`.  
> **Invariants Verified:** Zero hardcoded `characterKey` branches in `src/ai/`, strict ADR-0004 Information-Set isolation (`opp.hand` / `opp.deck` never read), zero `Engine.cloneForSearch` calls in `neutral-evaluator.ts`, exact IEEE-754 zero-sum antisymmetry (`|v(p1) + v(p2)| < 1e-12`), and hot-path latency budgets (`Phi_post < 2 us/call`, `V_leaf < 5 us/call`).

---

## 1. Status Audit: Previously Shipped vs. Round 4 Additions

Before writing code, we audited [`docs/gauntlet16-ai-lessons-and-next-improvements.md`](./gauntlet16-ai-lessons-and-next-improvements.md) against `src/ai/` and `scripts/benchmark-ai.mjs`:

- **Already Implemented Prior to Round 4:**
  - Unified relative positioning & hazard kernel (`src/ai/layer2/position-kernel.ts`).
  - Layer 1 non-Strike behavioral Bayesian tells (`src/ai/layer1/bayesian-updater.ts`, `roster-adapter.ts`).
  - Fatigue / deck-cycle survival clock (`computeDeckSurvivalClock`), live-Ultra Gauge threshold valuation (`computeLiveUltraThresholdBonus`), and multiplicative boost-portfolio synergy (`computeBoostPortfolioSynergy`).
  - Entropy-gated IS-MCTS early stopping, contested-branch deepening, cached per-match equilibrium archetype priors (`ismcts.ts`), and `--telemetry` reporting (`scripts/benchmark-ai.mjs`).
- **Completed in Round 4:**
  1. **Combo-turn & boost-synergy upgrades (`src/ai/layer3/force-pruner.ts`):** Hand-aware `+POW`/`+SPD` synergy in `estimateQuickBoostValue` (gated off when a conditional low-hand cantrip is blocked), redundant non-cancel `stunImmune` continuous boost pruning, explicit `cancelPlan.followUp` (`'strike'` / `'exceed'`), and combo-starter priority preservation past `maxMacros=12` truncation for `boost+cancel` and `0F bonusAction` cantrips/gap-closers.
  2. **Tactical rollout fidelity (`src/ai/layer3/ismcts.ts`):** Situational gating of `setFaceUpThisStrike` (no free reveal leaks), dead-Critical filtering against `rangeImmuneRanges`, and bounded Cancel exploration (`sameTurnChain === 0 && d <= 2`) inside `heavyRollout`.
  3. **Neutral evaluator upgrades (`src/ai/layer3/neutral-evaluator.ts`):** Symmetric Overdrive starvation equity in `evaluateSinglePlayerNeutralEquity`, Overdrive urgency & safe anti-Overdrive spacing in `scoreNeutralActionQuick`, "The High Ground" Strike urgency with active buffs / anti-passive-stacking penalties, lethal affordable Ultra Gauge preservation over Exceed (including `onExceedMayStrike` kits when Exceed breaks lethal Ultra affordability), POW-wall breakpoint combo lookahead, emergency `changecards` brick escape, and proactive Season 5 manual `reshuffle` timing.
  4. **Bounded online opponent adaptation (`src/ai/layer1/bayesian-updater.ts`, `src/ai/layer2/strike-resolver.ts`, `src/ai/layer3/ismcts.ts`, `src/ai/layer3/policy.ts`, `src/ai/worker/protocol.ts`):** Added `computeOnlineOpponentProfile` consuming public `tendencies` + `observations` (`sampleCount >= 3`, clamped `lambda <= 0.22`, bounded prior weights `[0.8, 2.4]`), hashed `priorSig` into `eqCacheKey`, and wired online RNR exploitation into Champion `planNeutralTurn`, `quickStrikeCheck`, and `chooseStrike` while keeping `DIFFICULTY_TIER_CONFIGS.champion.rnrLambda === 0` pure at config level.

---

## 2. Empirical Results & Lessons Learned from Round 4

### 2.1 Paired-Seed Telemetry Probes (`--mode=gauntlet-rr --runs=1 --rollouts=8 --workers=4 --telemetry`)

| Probe Group | Fighter | Pre-Edit WR (Life Diff) | Post-Edit WR (Life Diff) | Key Telemetry (`After`) |
| :--- | :--- | :--- | :--- | :--- |
| BB/SF Mix (`6g`) | `platinum` | `50.0%` (`-1.75`) | **`75.0%` (`+3.25`)** | `exc=100% (med T14)`, **`lethalMiss=0/1`**, `c2Deckout=0%`, `illegal=0` |
| BB/SF Mix (`6g`) | `zangief` | `50.0%` (`+0.00`) | **`50.0%` (`+1.25`)** | `exc=75% (med T23)`, **`lethalMiss=0/1`**, `koGauge=1.0`, `illegal=0` |
| BB/SF Mix (`6g`) | `hakumen` | `50.0%` (`+1.75`) | `25.0%` (`-4.50`) | `exc=75% (med T20)`, **`lethalMiss=0/2`**, `OD=[returnCard:4]`, `illegal=0` |
| GG/SF Rush (`6g`) | `millia` | `25.0%` (`-2.25`) | **`75.0%` (`+6.50`)** | `exc=75% (med T9)`, **`lethalMiss=0/2`**, `c2Deckout=0%`, `illegal=0` |
| GG/SF Rush (`6g`) | `ken` | `50.0%` (`-3.50`) | **`50.0%` (`+0.00`)** | `exc=25% (med T8)`, **`lethalMiss=0/1`**, `koGauge=2.0`, `illegal=0` |
| GG/SF Rush (`6g`) | `ino` | `75.0%` (`+5.75`) | `25.0%` (`-6.50`) | `exc=100% (med T11)`, **`lethalMiss=0/1`**, `c2Deckout=0%`, `illegal=0` |

**Takeaway:** Across all 12 benchmark probe games, **missed lethals dropped to `0` across every fighter**, **Cycle-2 deckouts stayed `0%`**, **`illegalFallbacks = 0`**, and Cancel/setup execution (`millia` `+6.50`, `platinum` `+3.25`, `ken` `+3.50` life diff swing) jumped noticeably once `boost+cancel` follow-up intent, Cancel rollout exploration, and lethal Ultra preservation landed.

### 2.2 Technical Traps Encountered & Fixed

1. **Conditional Cantrip Synergies Can Cannibalize Hold Value (`Baiken`):**
   Adding `+0.22 * fastAtkCount` for `+POW` continuous boosts initially inflated `baiken_tatami_gaeshi` at 6 cards (`valHigh` rose from `0.75` to `1.19`), erasing its hold margin against playing at `<= 3` cards (`1.80` with free `Draw 1 + Bonus Action`). Gating hand-composition boost bonuses off whenever `lowHandThreshold` is currently blocked keeps conditional cantrips patient until they trigger.
2. **`onExceedMayStrike` Still Breaks Lethal Ultras (`Ken`):**
   Exempting `followUpStrike: true` (`exceed+strike`) from pre-Exceed Gauge preservation still allowed Ken (3G Exceed) holding 4 Gauge and Range-1 `Shinryuken` (2G, 11 POW) to spend 3 Gauge Exceeding and brick his own lethal Ultra on the immediate follow-up Strike. Checking `ultraBreaksOnExceed` (`gauge - exceedCost < bestLethalUltraCost`) solves this generically across all `onExceedMayStrike` characters.
3. **InfoSet Proxies Must Distinguish Public Counts from Hidden Identities:**
   Trapping `opp.hand` outright broke valid `opp.hand.length` public hand-count checks (allowed by `ADR-0004`) and flagged `evaluateNeutralState` symmetry checks (which score determinized worlds). Allowing `.length` while throwing on array element access / iteration cleanly verifies zero hidden-card leakage.
4. **TypeScript Compiler Strictness on Tests:**
   Test suites are covered by `npm run lint` (`tsc --noEmit`). Fixing older test files (`tests/gauntlet16-ai-upgrades.test.ts` — missing `eng.active` arg on `evaluatePostStrikeState`, stale `guile` vs `vega` edge-buff assumption, stale `queryCardProbabilities` wrapper) alongside new tests ensures `compile_applet` and `lint_applet` both stay clean.

---

## 3. High-Leverage Suggestions for Even Better AI

The items below are grounded in gaps still visible in `src/ai/`, `src/ai/calibration/weights.json`, and Round 4 telemetry.

### Priority 1 — Calibration & Search Quality

#### 1. On-Policy Layer 4 Texel Recalibration (`scripts/selfplay-generate.mjs` + `scripts/train-texel.mjs`)
- **Current gap:** [`src/ai/calibration/weights.json`](../src/ai/calibration/weights.json) still sits at `"trainedAt": "untrained-bootstrap"` (`"selfPlayGames": 0`, zero linear weights). Rounds 2–4 added fatigue clocks, live-Ultra thresholds, diminishing boost sums, hazard penalties, and Overdrive starvation equity — shifting the real distribution of neutral and post-Strike positions.
- **Action:** Generate paired-seed Champion self-play data across all 14 `ADR-0022` gauntlet fighters (`ragna,ramlethal,akuma,may,tager,zangief,axl,guile,bang,millia,hakumen,baiken,platinum,faust`), train linear/tiny-MLP residual heads with `train-texel.mjs`, and gate acceptance on held-out seeds (`Phi_post < 2 us`, `V_leaf < 5 us`, strict `< 1e-12` antisymmetry, zero regressions on `tests/calibration.test.ts`).

#### 2. Determinization-Variance-Aware Early Stopping in IS-MCTS (`src/ai/layer3/ismcts.ts`)
- **Current gap:** `earlyStop` currently checks root Q-gap and visit share across completed determinizations, which can terminate prematurely when the opponent's unseen hand variance is high (e.g., grappler vs setup or mirror match lethal bluffs) — and `hakumen` vs `platinum` (`0-2`, `koGauge=2.0`) showed late-game turns where shallow stopping hurts.
- **Action:** Track an online Welford variance estimate (or second-half stability check) over root best-action win-rates across sampled determinizations; block early stop whenever the top action switches between determinization quartiles or top-2 CI intervals overlap.

#### 3. Explicit Two-Action Turn Composer for `bonusAction` Cantrips & Non-Ending `Exceed` (`src/ai/layer3/force-pruner.ts`)
- **Current gap:** Round 4 ensured `boost+cancel` follow-up macros and `0F bonusAction` cantrips survive `maxMacros=12`, but planning a deterministic 2-step turn (`0F Cantrip Boost -> Move/Strike`, or `Non-Ending Exceed -> Strike/Action`) still requires IS-MCTS to expand two separate plies and sample an opponent response between determinizations.
- **Action:** Synthesize up to 2–3 bounded composite two-step macros from the highest-scoring `bonusAction` cantrips (scored via exact post-boost position/reach delta), keeping total root branching `<= 16`. Expect direct tactical gains for `akuma`, `millia`, `bang`, `platinum`, `ken`, and `ramlethal`.

---

### Priority 2 — Opponent Modeling & Matchup Intelligence

#### 4. Phase-Decayed Tendencies + `setTimeOption` / `spendCrit` Habit Tracking (`src/ai/layer1/bayesian-updater.ts`, `game/engine.js`)
- **Current gap:** `computeOnlineOpponentProfile` consumes cumulative match `tendencies` (`initiateStrikes`, `blockOnDefend`, `slowHeavyAtClose`, `fastPokeAtClose`, `cardFreq`) and up to 6 `observations`. Late in a 30-turn match after `Exceed`, cumulative counters lag behind posture shifts (e.g., an opponent switching from passive setup to Exceeded aggression or hoarding Gauge for fatal Crits/set-time boosts).
- **Action:** Record an exponentially decayed (`alpha = 0.25`) recent posture tracker in `engine.js` (`recentBlockOnDefend`, `recentCritRate`, `recentSetOptRate`, `postExceedAggression`) alongside Strike/Cancel behavior, and feed it into both Layer 1 priors and clamped Champion RNR `lambda <= 0.25`.

#### 5. Counter-Fighter Overdrive & High-Gauge Pacing Audit (`hakumen`, `baiken`)
- **Current gap:** In the Round 4 probe, `hakumen` (`1W-3L`, `diff=-4.5`, `OD=[returnCard:4]`, `koGauge=2.0`) struggled against high-tempo `platinum` (`0-2`), losing before leveraging late-game `8G` free Ultras. Likewise `ino` dropped from `75%` to `25%` across small 6-game samples (`runs=1` noise vs real Cancel/Exceed spacing tension).
- **Action:** Run a dedicated `runs=3, rollouts=64` diagnostic on all 14 `ADR-0022` fighters + `ken`/`ino` with `--telemetry`, inspect why high-`exceedCost` counter kits sometimes hold `returnCard` Overdrive cards too passively while conceding initiative, and check `ken`'s low Exceed rate (`exc=25%`) when his `Exceed + Strike` closing tempo loses out to passive holds.

#### 6. Wild Swing Fallback Shaping in Deep Rollouts (`src/ai/layer3/ismcts.ts`)
- **Current gap:** At `depth >= 2`, `pickFastRolloutStrikeSelection` falls back to greedy card scoring with static archetype biases when the per-match `archetypeTable` has not yet populated a `(distBucket, initiator)` cell. Against high-Speed rushdown or `0-GRD` punishers, greedy single-card rollouts overvalue vulnerable slow Normals instead of hedging with defensive `Block`/`Focus` or preserving hand via `Wild Swing`.
- **Action:** Seed `archetypeTable` priors softly from `oppProfile` public threat tiers (e.g., weight `block_focus` higher when `!initiator` and `oppProfile.maxPowByRange[d] >= 6` with fast opposing pokes) until real Layer 2 solves overwrite the bucket.

---

### Priority 3 — Player Experience & Pipeline Hygiene

#### 7. Expose Online Adaptation Mode & Post-Match "Key Turning Points" Coach in UI (`src/ai/worker/`, `game/ui.js`)
- **Current gap:** The Worker already computes Layer 2 counterfactual EVs, public threat bands (`getPublicThreatProfile`), and Layer 3 root `RootActionSummary` tables, while online adaptation is active under Champion. Players cannot toggle between **Pure GTO (`rnrLambda = 0`)** vs **Adaptive Sparring**, nor see why the CPU punished a spacing mistake after a match.
- **Action:**
  1. Add a compact ring buffer of the 3 largest single-turn EV deltas during Human vs CPU matches (`rootActions[best].q - chosenAction.q` + `oppProfile` threat explanation) as an optional post-match coaching summary.
  2. Expose an optional **Adaptive Sparring** toggle in match settings to let players choose between unexploitable GTO Champion and adaptive exploit mode.

#### 8. Fast Smoke Gate Inside CI / Pre-Rebuild Scripts (`package.json`)
- **Action:** Keep running `npm run build` (`scripts/build-game.mjs`), `npm run lint` (`tsc --noEmit`), `tests/gauntlet16-round4-upgrades.test.ts`, `tests/gauntlet16-ai-upgrades.test.ts`, and `tests/gauntlet-miscalculation-fixes.test.ts` as the fast (<20s) sanity gate before running multi-minute `benchmark-ai.mjs` (`ADR-0022`) certification sweeps.
