# 14-Fighter Balance Gauntlet Recalibration — Status & Findings

**Date:** 2026-12-28  
**Individual Readiness:** All 14 fighters listed in [`./fighter-certification-registry.md`](./fighter-certification-registry.md) as **Level 2 — Ready-to-Play (Gauntlet-Vetted)** (`2026-12-31`); Stage 2 pool-wide convergence remains `CERTIFIED: NO` below.  
**Goal:** Expand the certified **Balance Gauntlet** from 12 fighters (`0 setup`, `3 rushdown`, `3 mixup`) to a **14-fighter (`7 × 2`)** official-only pool covering all 7 canonical **Fighter Archetypes** (`GLOSSARY.md`) with `>= 3` representatives per official season (`SF`, `BB`, `GGST`).

---

## 1. Completed Work

### 1.1 Canonical Archetype Taxonomy & Roster Guardrails (Committed in `3cceced`)
- Added **Fighter Archetype** (`rushdown`, `zoner`, `mixup`, `grappler`, `footsies`, `setup`, `counter`) to [`GLOSSARY.md`](../GLOSSARY.md) and cross-referenced it from **Character Persona**.
- Reconciled [`docs/adr/0019-calibrated-balance-gauntlet.md`](./adr/0019-calibrated-balance-gauntlet.md), [`docs/balance-gauntlet-calibration.md`](./balance-gauntlet-calibration.md), and [`scripts/benchmark-ai.mjs`](../scripts/benchmark-ai.mjs) with the canonical **Fighter Archetype** breakdown of the frozen 12-fighter pool.
- Tightened [`tests/roster-consistency.test.ts`](../tests/roster-consistency.test.ts) with automated caps alongside `χ² < 12.59` and `9%–26%` per archetype:
  - Aggro cluster (`rushdown + mixup`) `<= 41%`
  - Custom Fighter `rushdown` share `<= 32%`

### 1.2 Sanity Probe (`platinum`, `jacko`, `zangief`, `baiken`)
- Command: `node scripts/benchmark-ai.mjs --mode=gauntlet-rr --fighters=platinum,jacko,zangief,baiken --runs=1 --rollouts=16 --workers=4`
- Result: **12/12 games completed in `89.47s`**, **`0` illegal fallbacks**, **`0/12` draws**.
  - `baiken`: `5W–1L` (`83.3%`)
  - `zangief`: `4W–2L` (`66.7%`)
  - `platinum`: `2W–4L` (`33.3%`)
  - `jacko`: `1W–5L` (`16.7%`)

### 1.3 Stage 1 Screening `v0` (`14` Fighters, `182` Games)
- Cut `may` (`rushdown`, `59.1%`, GGST) and `ino` (`mixup`, `45.5%`, GGST) from the 12-fighter pool; added `platinum` (`setup`, BB), `jacko` (`setup`, GGST), `zangief` (`grappler`, SF), and `baiken` (`counter`, GGST) (`4 SF / 5 BB / 5 GGST`).
- Command: `node scripts/benchmark-ai.mjs --mode=gauntlet-rr --fighters=ragna,ramlethal,akuma,ken,tager,zangief,axl,guile,bang,millia,hakumen,baiken,platinum,jacko --runs=1 --rollouts=32 --workers=8`
- Result: **`182` games completed in `2150.54s` (`35m 51s`)**, **`0` illegal fallbacks**, **`0/182` draws (`0.0%`)**, `P1 83W (45.6%) / P2 99W (54.4%)`:

| # | Fighter | Archetype | Season | Record | Win Rate | Notes |
| :---: | :--- | :--- | :---: | :---: | :---: | :--- |
| 1 | `ken` | `rushdown` | SF | `18–8–0` | `69.2%` | `[OUT-OF-BAND]` |
| 2 | `zangief` | `grappler` | SF | `16–10–0` | `61.5%` | `[OUT-OF-BAND]` |
| 3 | `hakumen` | `counter` | BB | `15–11–0` | `57.7%` | In-band |
| 4 | `akuma` | `rushdown` | SF | `15–11–0` | `57.7%` | In-band |
| 5 | `millia` | `mixup` | GGST | `15–11–0` | `57.7%` | In-band |
| 6 | `bang` | `mixup` | BB | `14–12–0` | `53.8%` | In-band |
| 7 | `axl` | `zoner` | GGST | `14–12–0` | `53.8%` | In-band |
| 8 | `guile` | `zoner` | SF | `14–12–0` | `53.8%` | In-band |
| 9 | `platinum` | `setup` | BB | `12–14–0` | `46.2%` | In-band |
| 10 | `baiken` | `counter` | GGST | `11–15–0` | `42.3%` | In-band |
| 11 | `tager` | `grappler` | BB | `11–15–0` | `42.3%` | In-band |
| 12 | `ragna` | `footsies` | BB | `10–16–0` | `38.5%` | `[OUT-OF-BAND]` |
| 13 | `ramlethal` | `footsies` | GGST | `10–16–0` | `38.5%` | `[OUT-OF-BAND]` |
| 14 | `jacko` | `setup` | GGST | `7–19–0` | **`26.9%`** | `[OUT-OF-BAND]` (`diff -4.27`, replaced for `v1`) |

### 1.4 Cross-Owner Continuous Boost Fixes for `faust` (Completed)
Testing `faust` (`faust_snip_snip_snip`, which attaches itself to the opponent's `boostsInPlay` with `ownerId !== recipient.id`) uncovered cross-owner snapshot/belief bugs. All three fixes are implemented, rebuilt (`node scripts/build-game.mjs`), and verified against unit tests (`tests/belief-engine.test.ts` **12/12**, `tests/layer2-strike.test.ts` **8/8**, `tests/roster-consistency.test.ts` **7/7**):
1. [`game/engine.js`](../game/engine.js):
   - Updated `buildPlayerFromSnapshot` (`Engine.fromInformationSet`) to resolve `boostEntries` card definitions via `charKeyForOwner(ownerId)` instead of always using `snap.characterKey`.
   - Updated `fullDeck` construction in `buildPlayerFromSnapshot` to subtract boosts owned by `pid` even when they reside in the opponent's `boostEntries`, while skipping foreign-owned boosts in `snap.boostEntries`.
2. [`src/ai/layer1/roster-adapter.ts`](../src/ai/layer1/roster-adapter.ts):
   - Added `id` and `boostEntries` to `EnginePublicSnapshot` and extracted shared owner-aware helpers `extractOwnPublicBoostKeys` and `extractExtraOppBoostKeys`.
   - Wired both helpers into `createBeliefStateFromPublicSnapshot` and `buildOpponentBeliefForTier` so foreign-owned boosts attached to `snapshot` are excluded (fixing mirror matches like `faust vs faust`) while opponent-owned boosts attached to `actor` are counted.
3. [`src/ai/layer2/strike-resolver.ts`](../src/ai/layer2/strike-resolver.ts) & [`tests/layer2-strike.test.ts`](../tests/layer2-strike.test.ts):
   - Fixed the remaining 1-card `BeliefState` mismatch (`unknownHand + unknownDeck !== unknownPool`): `normalizeOpponentSnapshotForStrike` previously counted only `oppSnap.boostKeys`, missing opponent boosts attached to `actor` and artificially inflating `handCount` by `+1` before `buildOpponentBeliefForTier` counted `extraOppBoostKeys`.
   - Wired `extractExtraOppBoostKeys` + `extractOwnPublicBoostKeys` into `normalizeOpponentSnapshotForStrike` and `solveStrike`, and added deterministic cross-fighter (`platinum vs faust`) and mirror (`faust vs faust`) regression tests in `tests/layer2-strike.test.ts`.

### 1.5 Post-Fix `faust` vs `zato1` Sanity Probes & Checkpointing Tooling
- **`faust` sanity probe** (`node scripts/benchmark-ai.mjs --mode=gauntlet-rr --fighters=faust,platinum,zangief,baiken --runs=1 --rollouts=16 --workers=4`):
  - **12/12 games completed in `108.25s`**, **`0` errors**, **`0` illegal fallbacks**, **`0/12` draws** (`P1 6W / P2 6W`).
  - `faust`: `4W–2L` (`66.7%`, `diff -0.83`), `zangief`: `4W–2L` (`66.7%`, `diff +3.83`), `platinum`: `2W–4L` (`33.3%`, `diff +2.33`), `baiken`: `2W–4L` (`33.3%`, `diff -5.33`).
- **`zato1` sanity probe** (`node scripts/benchmark-ai.mjs --mode=gauntlet-rr --fighters=zato1,platinum,zangief,baiken --runs=1 --rollouts=16 --workers=4`):
  - **12/12 games completed in `121.19s`**, **`0` errors**, **`0` illegal fallbacks**, **`0/12` draws**.
  - `zangief`: `5W–1L` (`83.3%`), `platinum`: `3W–3L` (`50.0%`), `baiken`: `3W–3L` (`50.0%`), **`zato1`: `1W–5L` (`16.7%`, `diff -5.5`)** — mirrors `jacko`'s weak sanity result (`1W–5L`), making **`faust`** the preferred `GGST` `setup` candidate for Stage 1 `v1`.
- **Checkpointing / Chunking in [`scripts/benchmark-ai.mjs`](../scripts/benchmark-ai.mjs):**
  - Added `--checkpoint=<path.jsonl>` (streams every completed game keyed by `p1|p2|seed` to disk and resumes cleanly) and `--batch=<N>` (runs up to `N` pending games per invocation) to `--mode=gauntlet-rr`.

### 1.6 Stage 1 Screening `v1` (`14` Fighters, `182` Games — `faust` + `may`)
- Replaced `jacko` (`setup`, GGST) with `faust` (`setup`, GGST) and `ken` (`rushdown`, SF) with `may` (`rushdown`, GGST) (`3 SF / 5 BB / 6 GGST`, 2 distinct official seasons in every archetype pair).
- Command: `node scripts/benchmark-ai.mjs --mode=gauntlet-rr --fighters=faust,ragna,ramlethal,akuma,may,tager,zangief,axl,guile,bang,millia,hakumen,baiken,platinum --runs=1 --rollouts=32 --workers=8`
- Result: **`182/182` games completed in `2651.29s` (`44m 12s`)**, **`0` illegal fallbacks**, **`0/182` draws (`0.0%`)**, `P1 95W (52.2%) / P2 87W (47.8%)`, average `meanTurns = 37.4` (`30.9–42.4`), **`CERTIFIED: NO`** (`7/14` fighters in-band, `3/7` archetype means in-band, `0` same-season pairs):

| # | Fighter | Archetype | Season | Record | Win Rate | Avg Life Diff | Mean Turns | Notes |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | `zangief` | `grappler` | SF | `20–6–0` | **`76.9%`** | `+6.00` | `42.4` | `[OUT-OF-BAND]` |
| 2 | `may` | `rushdown` | GGST | `17–9–0` | `65.4%` | `+5.27` | `30.9` | `[OUT-OF-BAND]` |
| 3 | `ragna` | `footsies` | BB | `17–9–0` | `65.4%` | `+5.12` | `37.6` | `[OUT-OF-BAND]` |
| 4 | `baiken` | `counter` | GGST | `15–11–0` | `57.7%` | `+2.27` | `37.6` | In-band |
| 5 | `ramlethal` | `footsies` | GGST | `15–11–0` | `57.7%` | `+1.96` | `37.1` | In-band |
| 6 | `faust` | `setup` | GGST | `14–12–0` | `53.8%` | `+0.00` | `38.0` | In-band (`diff +0.00`, validated) |
| 7 | `bang` | `mixup` | BB | `14–12–0` | `53.8%` | `-0.15` | `33.5` | In-band |
| 8 | `platinum` | `setup` | BB | `13–13–0` | `50.0%` | `-0.92` | `39.6` | In-band |
| 9 | `hakumen` | `counter` | BB | `12–14–0` | `46.2%` | `+0.31` | `36.2` | In-band |
| 10 | `guile` | `zoner` | SF | `11–15–0` | `42.3%` | `-1.92` | `39.8` | In-band |
| 11 | `tager` | `grappler` | BB | `10–16–0` | `38.5%` | `-4.19` | `37.6` | `[OUT-OF-BAND]` |
| 12 | `axl` | `zoner` | GGST | `10–16–0` | `38.5%` | `-4.31` | `38.2` | `[OUT-OF-BAND]` |
| 13 | `akuma` | `rushdown` | SF | `7–19–0` | **`26.9%`** | `-3.88` | `33.2` | `[OUT-OF-BAND]` |
| 14 | `millia` | `mixup` | GGST | `7–19–0` | **`26.9%`** | `-5.54` | `41.7` | `[OUT-OF-BAND]` |

| Archetype | Fighters | Seasons | Mean Win Rate | Status (`[45%–55%]`) |
| :--- | :--- | :---: | :---: | :--- |
| `counter` | `hakumen`, `baiken` | `BB/GGST` | **51.9%** | In-band |
| `setup` | `faust`, `platinum` | `BB/GGST` | **51.9%** | In-band |
| `rushdown` | `akuma`, `may` | `GGST/SF` | **46.2%** | In-band |
| `grappler` | `tager`, `zangief` | `BB/SF` | **57.7%** | `[OUT-OF-BAND]` (high) |
| `footsies` | `ragna`, `ramlethal` | `BB/GGST` | **61.5%** | `[OUT-OF-BAND]` (high) |
| `mixup` | `bang`, `millia` | `BB/GGST` | **40.4%** | `[OUT-OF-BAND]` (low) |
| `zoner` | `axl`, `guile` | `GGST/SF` | **40.4%** | `[OUT-OF-BAND]` (low) |

### 1.7 Stage 1 `v1` Replay Audit (`zangief`, `akuma`, `millia`)
Replayed 4 representative matches (`axl vs zangief` seed `40064`, `guile vs zangief` seed `40065`, `akuma vs ragna` seed `40015`, `ragna vs millia` seed `40022`) plus a 16-turn boost trace of `ragna vs millia`:
1. **Systemic boost-ping-pong / slow neutral:** Average match length climbed from `23.4–27.4` turns (certified 12-fighter pool) to **`37.4` turns** (`30.9–42.4`). Replayed fighters played **`11–16` Boosts per game**, delaying the first Strike by `8–17` turns:
   - `guile vs zangief`: `guile` initiated **`0` proactive Strikes** in 51 turns (`boost: 12, move: 7, changecards: 4, prepare: 2, exceed: 1`).
   - `ragna vs millia`: traded Boosts and `dive` Boost-discards for 15 turns straight before `millia` finally struck on T16.
   - Likely contributors in `src/ai/layer3/`: `isPurePassiveOutOfRangeCont` ([`force-pruner.ts`](../src/ai/layer3/force-pruner.ts)) only prunes passive continuous boosts when `curFit === 0`, while `scoreOpponentBoostCounterplay` ([`neutral-evaluator.ts`](../src/ai/layer3/neutral-evaluator.ts)) penalizes initiating Strikes into opponent continuous boosts.
2. **Persistent `zangief` overperformance:** `16–10 (61.5%)` in `v0` + `20–6 (76.9%)` in `v1` = **`36–16 (69.2%)` over 52 games**, sweeping both zoners (`axl 2–0`, `guile 2–0`) in `v1` and pulling `grappler` above band (`57.7%`).
3. **`faust` validated & `runs=1` variance:** `faust` finished `14–12 (53.8%, diff +0.00, illegal=0)`, centering `setup` at `51.9%`. Both `akuma` (`57.7% → 26.9%`) and `millia` (`57.7% → 26.9%`) showed large single-seed variance and won their replayed matches under alternate MCTS seeds (`akuma` beat `ragna` `1–0` in 46 turns; `millia` beat `ragna` `13–0` in 41 turns).

### 1.8 Neutral Tempo Fixes & Stage 1 Screening `v2` (`14` Fighters, `182` Games)
Applied three data-driven anti-boost-farming changes in `src/ai/`:
1. [`src/ai/calibration/features.ts`](../src/ai/calibration/features.ts): Added zero-allocation `computeDiminishingBoostSum(boostsInPlay, dist, isArmory)` (`top1 + 0.35*top2 + 0.15*rest` non-armory; `top1 + 0.65*top2 + 0.35*rest` armory) and wired it into `extractNeutralLeafSideFeatures` (capped `out[offset + 11] = Math.min(2.5, boostSum) / 2.5`; `Phi_post` left untouched).
2. [`src/ai/layer3/neutral-evaluator.ts`](../src/ai/layer3/neutral-evaluator.ts): Replaced linear `boostTerm` summation in `evaluateSinglePlayerNeutralEquity` with `computeDiminishingBoostSum`.
3. [`src/ai/layer3/force-pruner.ts`](../src/ai/layer3/force-pruner.ts): Broadened `isPurePassiveOutOfRangeCont` → `isRedundantPassiveCont` (removed `curFit === 0 &&` gate, exempting `!card.boost.sustainedForever`, `gaugeIsBoostArmory` with `< 3` boosts, and `usesMines` with `< 2` mines; `+strike` and Cancel variants remain available).

- **2-match tempo sanity probe (`rollouts=32`):**
  - `guile vs zangief` (`40065`): `51 → 36` turns (`guile` boosts `12 → 7`, strikes `0 → 7`, `zangief` boosts `12 → 8`), `illegal=0`, KO `21/0`.
  - `ragna vs millia` (`40022`): `41 → 31` turns (`ragna` boosts `11 → 5`, `millia` boosts `15 → 8`, strikes `6 → 8`), `illegal=0`, KO `0/5`.
- **Verification:** `npm.cmd run build`, strict worker `tsc`, `tests/layer3-ismcts.test.ts` (including new diminishing-returns + Cancel-retention regression test), `tests/gauntlet-ai-audit.test.ts`, `tests/roster-consistency.test.ts`, `tests/gauntlet-governance.test.ts`, and standalone `tests/calibration.test.ts` (`< 2us Phi_post` / `< 5us V_leaf`) all passed. *(Pre-existing TS errors remain in untracked `tests/gauntlet-governance.test.ts`.)*
- **Stage 1 `v2` result** (`182/182` games, resumed from `45/182` checkpoint, **`0` illegal fallbacks**, **`0/182` draws (`0.0%`)**, `P1 90W (49.5%) / P2 92W (50.5%)`, avg `meanTurns = 36.5` [`31.9–42.1`], overall spread compressed **`50.0 pp → 34.6 pp`**, **`CERTIFIED: NO`**):

| # | Fighter | Archetype | Season | Record (`v2`) | WR (`v2`) | `v1 → v2` | Avg Life Diff | Mean Turns | Combined `v1+v2` (52g) |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | `akuma` | `rushdown` | SF | `17–9–0` | `65.4%` | `26.9% → 65.4%` | `+4.46` | `33.6` | `24–28` (`46.2%`) |
| 2 | `may` | `rushdown` | GGST | `16–10–0` | `61.5%` | `65.4% → 61.5%` | `+2.31` | `31.9` | `33–19` (`63.5%`) |
| 3 | `hakumen` | `counter` | BB | `16–10–0` | `61.5%` | `46.2% → 61.5%` | `+1.85` | `36.9` | `28–24` (`53.8%`) |
| 4 | `faust` | `setup` | GGST | `15–11–0` | `57.7%` | `53.8% → 57.7%` | `-0.04` | `34.8` | `29–23` (`55.8%`) |
| 5 | `zangief` | `grappler` | SF | `15–11–0` | `57.7%` | `76.9% → 57.7%` | `-0.58` | `40.0` | `35–17` (`67.3%`) |
| 6 | `guile` | `zoner` | SF | `14–12–0` | `53.8%` | `42.3% → 53.8%` | `+3.35` | `38.3` | `25–27` (`48.1%`) |
| 7 | `ragna` | `footsies` | BB | `14–12–0` | `53.8%` | `65.4% → 53.8%` | `+2.50` | `37.3` | `31–21` (`59.6%`) |
| 8 | `baiken` | `counter` | GGST | `14–12–0` | `53.8%` | `57.7% → 53.8%` | `+0.23` | `35.3` | `29–23` (`55.8%`) |
| 9 | `bang` | `mixup` | BB | `13–13–0` | `50.0%` | `53.8% → 50.0%` | `-0.54` | `33.3` | `27–25` (`51.9%`) |
| 10 | `ramlethal` | `footsies` | GGST | `12–14–0` | `46.2%` | `57.7% → 46.2%` | `-1.81` | `34.4` | `27–25` (`51.9%`) |
| 11 | `axl` | `zoner` | GGST | `10–16–0` | `38.5%` | `38.5% → 38.5%` | `-0.81` | `38.3` | `20–32` (`38.5%`) |
| 12 | `tager` | `grappler` | BB | `9–17–0` | `34.6%` | `38.5% → 34.6%` | `-4.42` | `37.3` | `19–33` (`36.5%`) |
| 13 | `millia` | `mixup` | GGST | `9–17–0` | `34.6%` | `26.9% → 34.6%` | `-5.23` | `42.1` | `16–36` (`30.8%`) |
| 14 | `platinum` | `setup` | BB | `8–18–0` | `30.8%` | `50.0% → 30.8%` | `-1.27` | `37.8` | `21–31` (`40.4%`) |

| Archetype | Fighters | Seasons | Mean WR (`v2`) | `v1 → v2` | Status (`[45%–55%]`) |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `footsies` | `ragna`, `ramlethal` | `BB/GGST` | **50.0%** | `61.5% → 50.0%` | In-band |
| `grappler` | `tager`, `zangief` | `BB/SF` | **46.2%** | `57.7% → 46.2%` | In-band |
| `zoner` | `axl`, `guile` | `GGST/SF` | **46.2%** | `40.4% → 46.2%` | In-band |
| `counter` | `hakumen`, `baiken` | `BB/GGST` | **57.7%** | `51.9% → 57.7%` | `[OUT-OF-BAND]` (high) |
| `rushdown` | `akuma`, `may` | `GGST/SF` | **63.5%** | `46.2% → 63.5%` | `[OUT-OF-BAND]` (high) |
| `setup` | `faust`, `platinum` | `BB/GGST` | **44.2%** | `51.9% → 44.2%` | `[OUT-OF-BAND]` (low) |
| `mixup` | `bang`, `millia` | `BB/GGST` | **42.3%** | `40.4% → 42.3%` | `[OUT-OF-BAND]` (low) |

- **Key takeaways:** `zangief` normalized to `57.7%` (`diff -0.58`), `guile` rose to `53.8%`, `faust` remained solid (`53.8% → 57.7%`, `diff -0.04`), and `footsies`/`grappler`/`zoner` are all in-band. Across `v1 + v2` (`52` games/fighter), `10/14` fighters sit inside `[40%, 60%]`; persistent low outliers are **`millia` (`30.8%`)**, **`tager` (`36.5%`)**, and **`axl` (`38.5%`)**, while **`may` (`63.5%`)** is slightly high.

### 1.9 Anti-Zangief Spacing, Zangief Range-1, & Underperformer Fixes — Stage 1 Screening `v3` (`182` Games)
Applied Category A + B fixes across `game/cards.js`, `game/engine.js`, `game/preview.js`, `native/generated/card-dsl.json` (`94` fighters), and `src/ai/`:
- **Category A:** Fixed `interactiveHit: 'grasp_move'` shadowing `hooks.hit` on `millia.septem_voices`, `maxthunder.maxthunder_german_suplex`, and `ash.ash_psychic_grab` (moved to `afterInteractiveMove`); converted `zangief.double_lariat` Critical to interactive `afterSelfMove: { min: 1, max: 2 }`; converted `axl.sickle_flash` / `axl.snail` boosts to `self_retreat` / `self_advance` (`min: 2, max: 3`).
- **Category B:** Added zero-allocation symmetric `computeRange1BrawlerBonus` to `Phi_post` and `V_leaf`; added `extraCriticalStatsIfOpponentAtRange1` to `getPublicThreatProfile`, `initTerm` (including un-Exceeded Pull-2 threat), and `liveReach(1)`; enabled Force/boost disengages from Range-1 brawlers and zoner resets (`preferredRanges[0] >= 3`); added `rangeThreatAdjustment` to all modal boost choices; fixed `axl.winter_mantis` push spend + 0F prune; enabled `setTimeOption` inside `pickFastRolloutStrikeSelection` (`tager`) and Zangief `critical.after` Critical spend; fixed Platinum `discard_own_boost_${idx}`, `sustain_boost_${idx}`, `zone_card_pick` (`plat_cure_dot_typhoon`), and hardened Cleanup `'reveal'` (declines low Cycle-2 deck / known non-continuous top card).

- **Stage 1 `v3` result** (`182/182` games in `2142.08s`, **`0` illegal fallbacks**, **`0/182` draws (`0.0%`)**, `P1 98W (53.8%) / P2 84W (46.2%)`, avg `meanTurns = 37.5` [`33.3–42.1`], spread `34.6 pp`, **`9/14` fighters in-band** [up from `7/14`], **`CERTIFIED: NO`**):

| # | Fighter | Archetype | Season | Record (`v3`) | WR (`v3`) | `v2 → v3` | Avg Life Diff | Mean Turns | Status (`[40%–60%]`) |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | `hakumen` | `counter` | BB | `18–8–0` | `69.2%` | `61.5% → 69.2%` | `+2.85` | `37.0` | `[OUT-OF-BAND]` |
| 2 | `may` | `rushdown` | GGST | `16–10–0` | `61.5%` | `61.5% → 61.5%` | `+2.96` | `33.3` | `[OUT-OF-BAND]` (+0.4g) |
| 3 | `akuma` | `rushdown` | SF | `16–10–0` | `61.5%` | `65.4% → 61.5%` | `+2.50` | `33.4` | `[OUT-OF-BAND]` (+0.4g) |
| 4 | `guile` | `zoner` | SF | `14–12–0` | `53.8%` | `53.8% → 53.8%` | `+3.62` | `40.9` | In-band |
| 5 | `ragna` | `footsies` | BB | `14–12–0` | `53.8%` | `53.8% → 53.8%` | `+0.96` | `39.1` | In-band |
| 6 | `baiken` | `counter` | GGST | `13–13–0` | `50.0%` | `53.8% → 50.0%` | `+0.35` | `37.0` | In-band |
| 7 | `axl` | `zoner` | GGST | `13–13–0` | **`50.0%`** | `38.5% → 50.0%` | `-1.19` | `42.1` | In-band (exact center) |
| 8 | `tager` | `grappler` | BB | `13–13–0` | **`50.0%`** | `34.6% → 50.0%` | `-3.69` | `39.8` | In-band (exact center) |
| 9 | `ramlethal` | `footsies` | GGST | `12–14–0` | `46.2%` | `46.2% → 46.2%` | `+0.23` | `34.7` | In-band |
| 10 | `bang` | `mixup` | BB | `12–14–0` | `46.2%` | `50.0% → 46.2%` | `-0.62` | `35.5` | In-band |
| 11 | `faust` | `setup` | GGST | `11–15–0` | `42.3%` | `57.7% → 42.3%` | `-1.12` | `35.8` | In-band |
| 12 | `millia` | `mixup` | GGST | `11–15–0` | **`42.3%`** | `34.6% → 42.3%` | `-1.92` | `40.3` | In-band (`v1 26.9% → v3 42.3%`) |
| 13 | `zangief` | `grappler` | SF | `10–16–0` | **`38.5%`** | `57.7% → 38.5%` | `-1.77` | `38.7` | `[OUT-OF-BAND]` (`v1 76.9% → v3 38.5%`) |
| 14 | `platinum` | `setup` | BB | `9–17–0` | `34.6%` | `30.8% → 34.6%` | `-3.15` | `37.6` | `[OUT-OF-BAND]` (**0 deckouts**, down from 4) |

| Archetype | Fighters | Seasons | Mean WR (`v3`) | `v2 → v3` | Status (`[45%–55%]`) |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `footsies` | `ragna`, `ramlethal` | `BB/GGST` | **50.0%** | `50.0% → 50.0%` | In-band |
| `zoner` | `axl`, `guile` | `GGST/SF` | **51.9%** | `46.2% → 51.9%` | In-band |
| `grappler` | `tager`, `zangief` | `BB/SF` | **44.2%** | `46.2% → 44.2%` | `[OUT-OF-BAND]` (-0.8 pp) |
| `mixup` | `bang`, `millia` | `BB/GGST` | **44.2%** | `42.3% → 44.2%` | `[OUT-OF-BAND]` (-0.8 pp) |
| `counter` | `hakumen`, `baiken` | `BB/GGST` | **59.6%** | `57.7% → 59.6%` | `[OUT-OF-BAND]` (high) |
| `rushdown` | `akuma`, `may` | `GGST/SF` | **61.5%** | `63.5% → 61.5%` | `[OUT-OF-BAND]` (high) |
| `setup` | `faust`, `platinum` | `BB/GGST` | **38.5%** | `44.2% → 38.5%` | `[OUT-OF-BAND]` (low) |

- **Key takeaways:** All three underperformer fixes hit their exact targets — **`axl` (`38.5% → 50.0%`)**, **`tager` (`34.6% → 50.0%`)**, **`millia` (`26.9% → 34.6% → 42.3%`)**, and **`platinum` deckouts dropped `4 → 0`**. Meanwhile anti-Zangief spacing pulled `zangief` from **`76.9% → 57.7% → 38.5%`** (now just `0.4` wins below `[40%, 60%]`). Ready for **Stage 2 full certification (`546` games, `runs=3, rollouts=64`)** on this exact pool to separate true balance from `runs=1` noise.

### 1.10 Post-Round-4 Fast Screening (`14` Fighters, `182` Games — `rollouts=16`)
- Command: `node scripts/benchmark-ai.mjs --mode=gauntlet-rr --fighters=ragna,ramlethal,akuma,may,tager,zangief,axl,guile,bang,millia,hakumen,baiken,platinum,faust --runs=1 --rollouts=16 --workers=8`
- Result (`182/182` games in `1542.20s`, **`0` illegal fallbacks**, **`0/182` draws (`0.0%`)**, **`182` KOs / `0` deckouts**, exact seat balance `P1 91W (50.0%) / P2 91W (50.0%)`, avg `meanTurns = 31.8` [`28.5–37.0`, down from `37.5` in `v3`], spread `38.5 pp`, **`6/14` fighters in-band**, **`6/7` archetypes in-band**, `49` single-seed `2–0`/`0–2` pairs, **`CERTIFIED: NO`**):

| # | Fighter | Archetype | Season | Record (`r4`) | WR (`r4`) | `v3 → r4` | Avg Life Diff | Mean Turns | Status (`[40%–60%]`) |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | `ramlethal` | `footsies` | GGST | `19–7–0` | `73.1%` | `46.2% → 73.1%` | `+4.96` | `29.7` | `[OUT-OF-BAND]` |
| 2 | `faust` | `setup` | GGST | `18–8–0` | `69.2%` | `42.3% → 69.2%` | `+5.54` | `28.6` | `[OUT-OF-BAND]` |
| 3 | `zangief` | `grappler` | SF | `17–9–0` | `65.4%` | `38.5% → 65.4%` | `+3.00` | `36.7` | `[OUT-OF-BAND]` |
| 4 | `hakumen` | `counter` | BB | `15–11–0` | `57.7%` | `69.2% → 57.7%` | `+0.42` | `29.8` | In-band |
| 5 | `axl` | `zoner` | GGST | `14–12–0` | `53.8%` | `50.0% → 53.8%` | `+0.65` | `37.0` | In-band |
| 6 | `may` | `rushdown` | GGST | `14–12–0` | `53.8%` | `61.5% → 53.8%` | `+0.19` | `28.5` | In-band |
| 7 | `guile` | `zoner` | SF | `14–12–0` | `53.8%` | `53.8% → 53.8%` | `+0.00` | `34.3` | In-band |
| 8 | `bang` | `mixup` | BB | `13–13–0` | `50.0%` | `46.2% → 50.0%` | `-0.15` | `29.3` | In-band (exact center) |
| 9 | `millia` | `mixup` | GGST | `12–14–0` | `46.2%` | `42.3% → 46.2%` | `-0.77` | `34.7` | In-band |
| 10 | `platinum` | `setup` | BB | `10–16–0` | `38.5%` | `34.6% → 38.5%` | `-4.27` | `30.0` | `[OUT-OF-BAND]` (-0.4g) |
| 11 | `akuma` | `rushdown` | SF | `9–17–0` | `34.6%` | `61.5% → 34.6%` | `+0.19` | `32.3` | `[OUT-OF-BAND]` |
| 12 | `tager` | `grappler` | BB | `9–17–0` | `34.6%` | `50.0% → 34.6%` | `-1.77` | `32.0` | `[OUT-OF-BAND]` |
| 13 | `ragna` | `footsies` | BB | `9–17–0` | `34.6%` | `53.8% → 34.6%` | `-3.69` | `29.3` | `[OUT-OF-BAND]` |
| 14 | `baiken` | `counter` | GGST | `9–17–0` | `34.6%` | `50.0% → 34.6%` | `-4.31` | `32.7` | `[OUT-OF-BAND]` |

| Archetype | Fighters | Seasons | Mean WR (`r4`) | `v3 → r4` | Status (`[45%–55%]`) |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `counter` | `hakumen`, `baiken` | `BB/GGST` | **46.2%** | `59.6% → 46.2%` | In-band |
| `footsies` | `ragna`, `ramlethal` | `BB/GGST` | **53.8%** | `50.0% → 53.8%` | In-band |
| `grappler` | `tager`, `zangief` | `BB/SF` | **50.0%** | `44.2% → 50.0%` | In-band (exact center) |
| `mixup` | `bang`, `millia` | `BB/GGST` | **48.1%** | `44.2% → 48.1%` | In-band |
| `setup` | `faust`, `platinum` | `BB/GGST` | **53.8%** | `38.5% → 53.8%` | In-band |
| `zoner` | `axl`, `guile` | `GGST/SF` | **53.8%** | `51.9% → 53.8%` | In-band |
| `rushdown` | `akuma`, `may` | `GGST/SF` | **44.2%** | `61.5% → 44.2%` | `[OUT-OF-BAND]` (-0.8 pp) |

- **Key takeaways:** Round 4 tempo improvements cut average match length by **`5.7` turns (`37.5 → 31.8`)** with **`182/182` clean KOs**, **`0` deckouts**, **`0` draws**, **`0` illegal fallbacks**, and exact **`50.0% / 50.0%` seat balance**. Archetype balance jumped from `2/7` in-band (`v3`) to **`6/7` in-band** (`rushdown` just `0.8 pp` below `[45%–55%]`). Single-seed `runs=1, rollouts=16` swings remain large (`ramlethal`, `faust`, `zangief` up `+26.9 pp` vs `v3`; `akuma` down `-26.9 pp` despite `+0.19` avg life diff; `49` `2–0`/`0–2` pairs), confirming **Stage 2 (`runs=3, rollouts=64`, `546` games)** is needed to separate true post-Round-4 balance from `runs=1`/`rollouts=16` noise.

### 1.11 Stage 2 Full Certification (`14` Fighters, `546` Games — `runs=3, rollouts=64`)
- Command: `node scripts/benchmark-ai.mjs --mode=gauntlet-rr --fighters=ragna,ramlethal,akuma,may,tager,zangief,axl,guile,bang,millia,hakumen,baiken,platinum,faust --runs=3 --rollouts=64 --workers=8 --checkpoint=.../gauntlet14_s2_r4.jsonl --out=.../gauntlet14_s2_r4.json` (resumed from `304/546` checkpoint; final segment `6479.95s`).
- Result (`546/546` games `COMPLETE`, **`0` illegal fallbacks**, **`0/546` draws (`0.0%`)**, **`525` KOs / `21` deckouts** [losses: `platinum` 6, `zangief` 5, `tager` 3, `hakumen` 3, `ragna` 2, `akuma` 1, `may` 1], `P1 287W (52.6%) / P2 259W (47.4%)`, avg `meanTurns = 35.9` [`32.4–44.9`], spread `37.2 pp`, **`7/14` fighters in-band**, **`3/7` archetypes in-band**, `0` 95% Wilson CIs wholly outside `[35%, 65%]`, `0` same-season pairs, **`7` blowout pairs (`6–0`/`0–6`)**, **`CERTIFIED: NO`**):

| # | Fighter | Archetype | Season | Record (`s2`) | WR (`s2`) | 95% Wilson CI | `r4-fast → s2` | Avg Life Diff | Mean Turns | Status (`[40%–60%]`) |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | `faust` | `setup` | GGST | `54–24–0` | `69.2%` | `[58.3%, 78.4%]` | `69.2% → 69.2%` | `+5.05` | `33.0` | `[OUT-OF-BAND]` |
| 2 | `may` | `rushdown` | GGST | `51–27–0` | `65.4%` | `[54.3%, 75.0%]` | `53.8% → 65.4%` | `+3.12` | `32.4` | `[OUT-OF-BAND]` |
| 3 | `bang` | `mixup` | BB | `51–27–0` | `65.4%` | `[54.3%, 75.0%]` | `50.0% → 65.4%` | `+2.76` | `36.2` | `[OUT-OF-BAND]` |
| 4 | `hakumen` | `counter` | BB | `47–31–0` | `60.3%` | `[49.2%, 70.4%]` | `57.7% → 60.3%` | `+4.10` | `35.1` | `[OUT-OF-BAND]` (+0.2g) |
| 5 | `zangief` | `grappler` | SF | `46–32–0` | `59.0%` | `[47.9%, 69.2%]` | `65.4% → 59.0%` | `+2.99` | `44.9` | In-band |
| 6 | `baiken` | `counter` | GGST | `39–39–0` | `50.0%` | `[39.2%, 60.8%]` | `34.6% → 50.0%` | `-0.27` | `34.8` | In-band (exact center) |
| 7 | `ramlethal` | `footsies` | GGST | `38–40–0` | `48.7%` | `[37.9%, 59.6%]` | `73.1% → 48.7%` | `+0.14` | `33.9` | In-band |
| 8 | `millia` | `mixup` | GGST | `37–41–0` | `47.4%` | `[36.7%, 58.4%]` | `46.2% → 47.4%` | `-1.04` | `36.7` | In-band |
| 9 | `axl` | `zoner` | GGST | `35–43–0` | `44.9%` | `[34.3%, 55.9%]` | `53.8% → 44.9%` | `-1.87` | `37.7` | In-band |
| 10 | `guile` | `zoner` | SF | `35–43–0` | `44.9%` | `[34.3%, 55.9%]` | `53.8% → 44.9%` | `-2.42` | `37.5` | In-band |
| 11 | `ragna` | `footsies` | BB | `32–46–0` | `41.0%` | `[30.8%, 52.1%]` | `34.6% → 41.0%` | `-0.97` | `34.8` | In-band |
| 12 | `akuma` | `rushdown` | SF | `31–47–0` | `39.7%` | `[29.6%, 50.8%]` | `34.6% → 39.7%` | `-3.51` | `34.7` | `[OUT-OF-BAND]` (-0.2g) |
| 13 | `platinum` | `setup` | BB | `25–53–0` | `32.1%` | `[22.7%, 43.0%]` | `38.5% → 32.1%` | `-3.59` | `35.2` | `[OUT-OF-BAND]` |
| 14 | `tager` | `grappler` | BB | `25–53–0` | `32.1%` | `[22.7%, 43.0%]` | `34.6% → 32.1%` | `-4.47` | `35.7` | `[OUT-OF-BAND]` |

| Archetype | Fighters | Seasons | Mean WR (`s2`) | `r4-fast → s2` | Status (`[45%–55%]`) |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `rushdown` | `akuma`, `may` | `GGST/SF` | **52.6%** | `44.2% → 52.6%` | In-band |
| `setup` | `platinum`, `faust` | `BB/GGST` | **50.6%** | `53.8% → 50.6%` | In-band |
| `grappler` | `tager`, `zangief` | `BB/SF` | **45.5%** | `50.0% → 45.5%` | In-band |
| `counter` | `hakumen`, `baiken` | `BB/GGST` | **55.1%** | `46.2% → 55.1%` | `[OUT-OF-BAND]` (+0.1 pp) |
| `footsies` | `ragna`, `ramlethal` | `BB/GGST` | **44.9%** | `53.8% → 44.9%` | `[OUT-OF-BAND]` (-0.1 pp) |
| `zoner` | `axl`, `guile` | `GGST/SF` | **44.9%** | `53.8% → 44.9%` | `[OUT-OF-BAND]` (-0.1 pp) |
| `mixup` | `bang`, `millia` | `BB/GGST` | **56.4%** | `48.1% → 56.4%` | `[OUT-OF-BAND]` (+1.4 pp) |

- **Blowout pairs (`6–0` / `0–6`):** `ramlethal vs tager (6-0)`, `akuma vs bang (0-6)`, `may vs axl (6-0)`, `may vs baiken (6-0)`, `tager vs hakumen (0-6)`, `axl vs bang (0-6)`, `platinum vs faust (0-6)`.
- **Key takeaways:** At `n=78` games/fighter with `rollouts=64`, the true post-Round-4 gaps separate cleanly from `runs=1` variance: **`faust` (`69.2%`), `may` (`65.4%`), and `bang` (`65.4%`)** are genuine high outliers (with `hakumen` just over at `60.3%`), while **`platinum` (`32.1%`, `6` deckout losses) and `tager` (`32.1%`)** are genuine low outliers (with `akuma` just under at `39.7%`). Four of the `6` out-of-band/borderline signals on archetypes sit within **`0.1 pp`** of `[45%–55%]` (`counter 55.1%`, `footsies 44.9%`, `zoner 44.9%`). Note `ramlethal` regressed from its `r4-fast` spike (`73.1% → 48.7%`) and `baiken` stabilized at exact `50.0%`.

---

## 2. Remaining Benchmark & Certification Steps

Per [`docs/adr/0022-archetype-balanced-gauntlet-governance.md`](./adr/0022-archetype-balanced-gauntlet-governance.md) (`proposed`), `ken` is replaced by `may` (`GGST`, `rushdown`) to eliminate the double-SF `rushdown` pair (`akuma` [SF] + `may` [GGST], giving `3 SF / 5 BB / 6 GGST` and 2 distinct official seasons in every archetype pair).

1. **~~Stage 1 `v1` Screening (`182` games, `runs=1, rollouts=32`) with `faust` and `may`~~** — **Done (2026-12-27, see §1.6).** `CERTIFIED: NO` (`7/14` in-band, `meanTurns = 37.4`, `0` illegal fallbacks, `0` draws).
2. **~~Replay Audit~~** — **Done (2026-12-27, see §1.7).** Identified systemic neutral boost-ping-pong (`11–16` Boosts/game, `37.4` avg turns) and persistent `zangief` overperformance (`36–16` / `69.2%` across `v0`+`v1`).
3. **~~Neutral Tempo Tuning & Stage 1 Re-Screen (`v2`)~~** — **Done (2026-12-28, see §1.8).** Spread compressed `50.0 pp → 34.6 pp`, `zangief` normalized (`76.9% → 57.7%`, `diff -0.58`), `footsies`/`grappler`/`zoner` all in-band, `0` illegal fallbacks, `0` draws.
4. **~~Stage 2 Full Certification (`546` games, `runs=3, rollouts=64`)~~** — **Done (2026-12-30, see §1.11).** `CERTIFIED: NO` (`7/14` fighters in-band, `3/7` archetypes in-band [3 others within `0.1 pp`], `0` illegal fallbacks, `0` draws, `7` blowout pairs, `meanTurns = 35.9`). High outliers: `faust` (`69.2%`), `may` (`65.4%`), `bang` (`65.4%`), `hakumen` (`60.3%`); low outliers: `platinum` (`32.1%`), `tager` (`32.1%`), `akuma` (`39.7%`). Follow-up replay audit / AI or pool adjustment needed before re-running Stage 2.
5. **Post-Certification External Probe:**
   - Run a held-out official-fighter probe across each **Fighter Archetype** against the certified 14-fighter pool to verify low external **Gauntlet Archetype Skew**.
6. **Update Code & Docs after `CERTIFIED: YES`:**
   - Update `BALANCE_GAUNTLET` in [`scripts/benchmark-ai.mjs`](../scripts/benchmark-ai.mjs).
   - Transition [`docs/adr/0022-archetype-balanced-gauntlet-governance.md`](./adr/0022-archetype-balanced-gauntlet-governance.md) from `proposed` to `accepted` (superseding `ADR-0019`, noting `ADR-0021` is already `0021-custom-fighter-mechanic-coherence-and-visibility-guardrails.md`, and updating the `--runs=5` acceptance gate from 120 to **140** games).
   - Update [`docs/balance-gauntlet-calibration.md`](./balance-gauntlet-calibration.md) with the certified `546`-game tables, archetype breakdown, and `14 × 14` matchup matrix.

