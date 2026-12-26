# 14-Fighter Balance Gauntlet Recalibration — Status & Findings

**Date:** 2026-12-26  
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

### 1.4 Cross-Owner Continuous Boost Fixes for `faust` (In Progress)
Testing `faust` (`faust_snip_snip_snip`, which attaches itself to the opponent's `boostsInPlay` with `ownerId !== recipient.id`) uncovered cross-owner snapshot/belief bugs. Two fixes were applied and verified against unit tests (`tests/belief-engine.test.ts` **12/12** and `tests/roster-consistency.test.ts` **7/7**, plus `node scripts/build-game.mjs`):
1. [`game/engine.js`](../game/engine.js):
   - Updated `buildPlayerFromSnapshot` (`Engine.fromInformationSet`) to resolve `boostEntries` card definitions via `charKeyForOwner(ownerId)` instead of always using `snap.characterKey`.
   - Updated `fullDeck` construction in `buildPlayerFromSnapshot` to subtract boosts owned by `pid` even when they reside in the opponent's `boostEntries`, while skipping foreign-owned boosts in `snap.boostEntries`.
2. [`src/ai/layer1/roster-adapter.ts`](../src/ai/layer1/roster-adapter.ts):
   - Updated `createBeliefStateFromPublicSnapshot` and `buildOpponentBeliefForTier` to filter `snapshot.boostKeys` by `pool.hasKey(k)` and include opponent-owned boosts sitting in `infoSet.actor.boostEntries` (`extraOppBoostKeys`).

---

## 2. Open Issue & Remaining Steps

1. **Remaining `faust` 1-card `BeliefState` mismatch:**
   - `node scripts/benchmark-ai.mjs --mode=gauntlet-rr --fighters=faust,platinum,zangief,baiken --runs=1 --rollouts=16 --workers=4` still fails with:
     `Error: Hidden zone mismatch: unknownHand (8) + unknownDeck (17) !== unknownPool (24)` (and `unknownHand (5) + unknownDeck (16) !== unknownPool (20)` in 1v1 `faust vs platinum`).
   - Next: finish isolating why `unknownPool` is 1 card smaller than `unknownHand + unknownDeck` during `faust vs platinum` `planNeutralTurn`, fix it, rebuild (`node scripts/build-game.mjs`), and verify the `faust` sanity probe passes with `0` errors.
2. **Switch `setup` candidate to `zato1` (`GGST`) & screen (`v1`):**
   - Run sanity probe on `zato1,platinum,zangief,baiken` (`runs=1, rollouts=16`).
   - Run Stage 1 `v1` screening (`182` games, `runs=1, rollouts=32, workers=8`) on:
     `ragna,ramlethal,akuma,ken,tager,zangief,axl,guile,bang,millia,hakumen,baiken,platinum,zato1`
3. **Stage 2 Full Certification (`546` games, `runs=3, rollouts=64, workers=8`):**
   - Target bar: all 14 fighters inside `[40.0%, 60.0%]`, `0` illegal fallbacks, `<= 5%` draws, zero 95% Wilson CIs wholly outside `[35%, 65%]`.
4. **Update Code & Docs after `CERTIFIED: YES`:**
   - Update `BALANCE_GAUNTLET` in [`scripts/benchmark-ai.mjs`](../scripts/benchmark-ai.mjs).
   - Create `docs/adr/0021-calibrated-14-fighter-balance-gauntlet.md` (superseding `ADR-0019`, noting `ADR-0020` is already used by `0020-custom-fighter-power-budget-and-counterplay-guardrails.md`, and updating the `--runs=5` acceptance gate from 120 to **140** games).
   - Update [`docs/balance-gauntlet-calibration.md`](./balance-gauntlet-calibration.md) with the certified `546`-game tables, archetype breakdown, and `14 × 14` matchup matrix.
