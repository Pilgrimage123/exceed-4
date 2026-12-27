# 14-Fighter Balance Gauntlet Recalibration — Status & Findings

**Date:** 2026-12-27  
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

---

## 2. Remaining Benchmark & Certification Steps

Per [`docs/adr/0022-archetype-balanced-gauntlet-governance.md`](./adr/0022-archetype-balanced-gauntlet-governance.md) (`proposed`), `ken` is replaced by `may` (`GGST`, `rushdown`) to eliminate the double-SF `rushdown` pair (`akuma` [SF] + `may` [GGST], giving `3 SF / 5 BB / 6 GGST` and 2 distinct official seasons in every archetype pair).

1. **~~Stage 1 `v1` Screening (`182` games, `runs=1, rollouts=32`) with `faust` and `may`~~** — **Done (2026-12-27, see §1.6).** `CERTIFIED: NO` (`7/14` in-band, `meanTurns = 37.4`, `0` illegal fallbacks, `0` draws).
2. **~~Replay Audit~~** — **Done (2026-12-27, see §1.7).** Identified systemic neutral boost-ping-pong (`11–16` Boosts/game, `37.4` avg turns) and persistent `zangief` overperformance (`36–16` / `69.2%` across `v0`+`v1`).
3. **Neutral Tempo Tuning & Stage 1 Re-Screen:**
   - Investigate/tune neutral boost-ping-pong & proactive Strike gating in `src/ai/layer3/force-pruner.ts` and `src/ai/layer3/neutral-evaluator.ts` so games return toward `~24–28` turns before re-running Stage 1.
   - Re-evaluate `zangief`'s slot if he remains `> 60%` after neutral tempo tuning. Note: SF currently has exactly `3` representatives (`akuma`, `guile`, `zangief`), so replacing `zangief` with a GGST grappler (`potemkin` or `goldlewis`) would require shifting another slot to SF (e.g., `footsies` `chunli`/`ryu`, `zoner` `sagat`, or `mixup` `cammy`/`vega`/`dan`).
4. **Stage 2 Full Certification (`546` games, `runs=3, rollouts=64`):**
   ```bash
   node scripts/benchmark-ai.mjs --mode=gauntlet-rr \
     --fighters=ragna,ramlethal,akuma,may,tager,zangief,axl,guile,bang,millia,hakumen,baiken,platinum,faust \
     --runs=3 --rollouts=64 --workers=8 \
     --checkpoint=/tmp/gauntlet14_s2.jsonl \
     --out=/tmp/gauntlet14_s2.json
   ```
   - Target bar: all 14 fighters inside `[40.0%, 60.0%]`, **every archetype's 2-fighter mean inside `[45.0%, 55.0%]`**, **2 distinct official seasons per archetype pair**, `0` illegal fallbacks, `<= 5%` draws, zero 95% Wilson CIs wholly outside `[35%, 65%]`.
5. **Post-Certification External Probe:**
   - Run a held-out official-fighter probe across each **Fighter Archetype** against the certified 14-fighter pool to verify low external **Gauntlet Archetype Skew**.
6. **Update Code & Docs after `CERTIFIED: YES`:**
   - Update `BALANCE_GAUNTLET` in [`scripts/benchmark-ai.mjs`](../scripts/benchmark-ai.mjs).
   - Transition [`docs/adr/0022-archetype-balanced-gauntlet-governance.md`](./adr/0022-archetype-balanced-gauntlet-governance.md) from `proposed` to `accepted` (superseding `ADR-0019`, noting `ADR-0021` is already `0021-custom-fighter-mechanic-coherence-and-visibility-guardrails.md`, and updating the `--runs=5` acceptance gate from 120 to **140** games).
   - Update [`docs/balance-gauntlet-calibration.md`](./balance-gauntlet-calibration.md) with the certified `546`-game tables, archetype breakdown, and `14 × 14` matchup matrix.

