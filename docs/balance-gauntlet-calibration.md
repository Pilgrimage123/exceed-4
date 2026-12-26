# Calibrated Balance Gauntlet â€” Certification Report

**Date:** 2026-12-18  
**Governance:** [ADR-0019](./adr/0019-calibrated-balance-gauntlet.md) Â· [`GLOSSARY.md`](../GLOSSARY.md) (`Balance Gauntlet`)  
**Engine / Planner:** **Modern Planner** at `Champion` **Difficulty Tier** (`Character Persona` bias = `0.0`), `rollouts: 64`, `rootStrikeSamples: 24`, `rootStrikeIterations: 80`, `maxTurns: 100`.

---

## 1. Executive Summary

We replaced the uncalibrated 12-fighter `BALANCE_GAUNTLET` in [`scripts/benchmark-ai.mjs`](../scripts/benchmark-ai.mjs) (which previously had 5 SF / 6 GGST / 1 BB and unverified mutual balance) with a **certified 12-fighter Balance Gauntlet** spanning **6 core archetypes Ă— 2 representatives**, restricted to **official published fighters** (excluding all **Custom Fighters** and `cviper`), with **`>= 3` fighters from each season** (`3` Street Fighter, `4` BlazBlue, `5` Guilty Gear Strive).

Across **396** full-budget `Champion` vs. `Champion` round-robin games (`runs=3` per seat-pair, `66` games per fighter, `6` games per pair) after both the **per-fighter AI audit** (`Â§3`) and the **match-replay AI refinements** (`Â§4`):
- **All 12 fighters sit inside `[40.9%, 59.1%]`** (strictly inside `[40%, 60%]`).
- **Zero 95% Wilson CIs** fall wholly outside `[35%, 65%]`.
- **`0` illegal fallbacks** and **`0` draws** (`0.0%`, `396/396` decided by KO).
- **Only `2/66` (`3.0%`) pairs** ended `6â€“0` / `0â€“6`.
- **Status:** **`CERTIFIED: YES`**.

### Certified 12-Fighter Balance Gauntlet (`396` Games, `66`g/Fighter)

| # | Fighter | Archetype | Season | Record (Wâ€“Lâ€“D) | Win Rate | 95% Wilson CI | P1 / P2 Split | Avg Life Diff | Mean Turns | Illegal |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | **Axl Low** (`axl`) | Zoner | GGST | `39â€“27â€“0` | **59.1%** | `[47.0%, 70.1%]` | `51.5% / 66.7%` | `+3.80` | `23.9` | `0` |
| 2 | **May** (`may`) | Grappler / Armored Brawler | GGST | `39â€“27â€“0` | **59.1%** | `[47.0%, 70.1%]` | `48.5% / 69.7%` | `+2.24` | `24.0` | `0` |
| 3 | **Ken** (`ken`) | Rushdown | SF | `38â€“28â€“0` | **57.6%** | `[45.6%, 68.8%]` | `57.6% / 57.6%` | `+1.30` | `23.8` | `0` |
| 4 | **Ragna the Bloodedge** (`ragna`) | All-Rounder / Footsies | BB | `36â€“30â€“0` | **54.5%** | `[42.6%, 66.0%]` | `39.4% / 69.7%` | `+3.59` | `24.9` | `0` |
| 5 | **Guile** (`guile`) | Zoner | SF | `36â€“30â€“0` | **54.5%** | `[42.6%, 66.0%]` | `30.3% / 78.8%` | `-1.64` | `26.3` | `0` |
| 6 | **Ramlethal Valentine** (`ramlethal`) | Setup / Resource / Value | GGST | `34â€“32â€“0` | **51.5%** | `[39.7%, 63.2%]` | `45.5% / 57.6%` | `+0.30` | `23.7` | `0` |
| 7 | **Millia Rage** (`millia`) | Cross-Up / Mobility | GGST | `32â€“34â€“0` | **48.5%** | `[36.8%, 60.3%]` | `36.4% / 60.6%` | `-1.70` | `24.6` | `0` |
| 8 | **Bang Shishigami** (`bang`) | Cross-Up / Mobility | BB | `30â€“36â€“0` | **45.5%** | `[34.0%, 57.4%]` | `51.5% / 39.4%` | `+1.11` | `23.4` | `0` |
| 9 | **I-No** (`ino`) | Rushdown | GGST | `30â€“36â€“0` | **45.5%** | `[34.0%, 57.4%]` | `48.5% / 42.4%` | `-1.55` | `25.1` | `0` |
| 10 | **Iron Tager** (`tager`) | Grappler / Armored Brawler | BB | `28â€“38â€“0` | **42.4%** | `[31.2%, 54.4%]` | `30.3% / 54.5%` | `-2.64` | `24.3` | `0` |
| 11 | **Akuma** (`akuma`) | All-Rounder / Footsies | SF | `27â€“39â€“0` | **40.9%** | `[29.9%, 53.0%]` | `33.3% / 48.5%` | `-2.06` | `27.4` | `0` |
| 12 | **Hakumen** (`hakumen`) | Setup / Resource / Value | BB | `27â€“39â€“0` | **40.9%** | `[29.9%, 53.0%]` | `27.3% / 54.5%` | `-2.77` | `26.0` | `0` |

### Canonical Fighter Archetype Breakdown (2026-12-25 Reconciliation)

Under the 7 canonical **Fighter Archetypes** (`GLOSSARY.md`), the certified 396-game `Champion` win rates group as follows (the 12-fighter pool stays intentionally frozen per [ADR-0019](./adr/0019-calibrated-balance-gauntlet.md) to preserve historical comparability):

| Fighter Archetype | Representatives | Combined Record (W–L) | Avg Win Rate | Status / Watchlist |
| :--- | :--- | :---: | :---: | :--- |
| **`zoner`** | `axl` (59.1%), `guile` (54.5%) | `75–57` | **56.8%** | Upper half of `[40%, 60%]` |
| **`footsies`** | `ragna` (54.5%), `ramlethal` (51.5%) | `70–62` | **53.0%** | Centered |
| **`rushdown`** | `may` (59.1%), `ken` (57.6%), `akuma` (40.9%) | `104–94` | **52.5%** | Over-represented (`3` fighters); wide internal spread |
| **`mixup`** | `millia` (48.5%), `bang` (45.5%), `ino` (45.5%) | `92–106` | **46.5%** | Over-represented (`3` fighters) |
| **`grappler`** | `tager` (42.4%) | `28–38` | **42.4%** | Watchlist: bottom of `[40%, 60%]` band (`1` fighter) |
| **`counter`** | `hakumen` (40.9%) | `27–39` | **40.9%** | Watchlist: bottom of `[40%, 60%]` band (`1` fighter) |
| **`setup`** | *(none)* | — | **Unmeasured** | Known gap (`0` fighters) to fix on next `gauntlet-rr` re-calibration |

---

## 2. Screening & Certification History

| Phase | Lineup / Change | Budget | In-Band (`40%â€“60%`) | Outcome |
| :--- | :--- | :---: | :---: | :--- |
| **Pre-AI Iter 1â€“6** | Screened initial 12 (`ryu, ky, ken, giovanna, potemkin, zangief, guile, nu13, cammy, taokaka, jin, ramlethal`), converging to `ryu, chunli, millia, ino, may, tager, guile, axl, cammy, bang, jin, ramlethal` | `132`g/iter (`runs=1, r=32`) | `5/12 â†’ 10/12` | `jin` (`66.7%`), `ryu` (`62.1%`), `cammy` (`34.8%`), `chunli` (`28.8%`) out-of-band in `396`g Stage 2 (`v0`). |
| **AI Audit (`Â§3`) + `v1`** | Applied 3 fighter-kit AI fixes (`mayRetreatAfterBoost`, `grantsNormalsBeforeAdvance` / `sideSwapRangeInclude`, Range-1 threat) + `jinâ†’hakumen`, `chunliâ†’kyâ†’akuma` | `396`g (`runs=3, r=64`) | **`12/12`** | `CERTIFIED: YES` (`42.4%â€“57.6%`, `cammy` lifted `34.8% â†’ 47.0%`). |
| **Replay AI Fixes (`Â§4`) + `v2`** | Applied 4 match-replay AI fixes (relative `quickStrikeDelta`, no blind Range-4 Wild Swings, no passive boost stalls, smart Overdrive picks) on `v1` lineup | `396`g (`runs=3, r=64`) | `8/12` | `guile` climbed `42.4% â†’ 47.0%`, while `axl` (`63.6%`), `ryu` (`63.6%`), `ramlethal` (`60.6%`) rose and `cammy` dropped to `36.4%`. |
| **Swap `cammyâ†’ken` (`v3`)** | Replaced `cammy` (`36.4%`) with `ken` (moving `millia` to Cross-Up / Mobility) | `396`g (`runs=3, r=64`) | `10/12` | `ryu` (`63.6%`) & `tager` (`39.4%`, `1` win shy) out-of-band. |
| **Swap `ryuâ†’ragna` (`v4`)** | Replaced `ryu` (`63.6%`) with `ragna` (All-Rounder / Footsies, BB) | `396`g (`runs=3, r=64`) | **`12/12`** | **`CERTIFIED: YES` (`40.9%â€“59.1%`, `0` illegal fallbacks, `0` draws).** |

---

## 3. Per-Fighter Enemy AI Audit (12 Representatives + Ryu & Zangief)

### Ryu & Zangief Hypotheses
- **Ryu (`62.1%`â€“`63.6%` across `v0`/`v2`/`v3`):** Inspection of `src/ai/` and `game/cards.js` confirmed **zero preferential AI heuristics or special-cased tuning** for Ryu (`ryu` appears only as a Layer 1 unit-test fixture and for his `hadoken_recycle` yield handler). His high win rate reflects clean Range 1â€“3 Normals, `Action: Move 1` (`+ Draw 1` in Exceed), and zero decision traps; swapping `ryu â†’ ragna` (`54.5%`) removed his persistent `> 62%` skew without altering official cards.
- **Zangief (`72.7%` in Iter 1):** Confirmed an **opponent spacing blind spot** â€” `src/ai/calibration/features.ts` and `src/ai/layer3/neutral-evaluator.ts` did not penalize non-striking neutral `move` actions into Range 1 against `extraCriticalStatsIfOpponentAtRange1` (Zangief) or `rangeConditionalStatBonus` (Potemkin).

### Kit-Level AI Fixes Applied (`src/ai/`)
1. **Chun-Li (`mayRetreatAfterBoost`) â€” `src/ai/layer3/force-pruner.ts` & `src/ai/layer3/neutral-evaluator.ts`:** Branched both `retreatAfterBoost: false` and `:retreat1` (`true`) whenever `charDef.mayRetreatAfterBoost && curDist < 8` (including `triggersStrike` Boosts), and scored `postDist + 1` and spacing safety in `neutral-evaluator.ts`.
2. **Cammy (`grantsNormalsBeforeAdvance` & `sideSwapRangeInclude`) â€” `src/ai/calibration/features.ts`:** Updated `canCardReachAtDist` to sum `grantsNormalsBeforeAdvance` from active/simulated Continuous Boosts (*Dive Kick*) on Normals and model pass-through min-range coverage when `charDef.sideSwapRangeInclude && moveAmt > effDist`.
3. **Range-1 Brawler Threat Awareness â€” `src/ai/layer3/neutral-evaluator.ts`:** Non-striking neutral moves from `dist > 1` into `nextDist === 1` incur a `-0.75` penalty against opponents with `extraCriticalStatsIfOpponentAtRange1` or `rangeConditionalStatBonus`.

---

## 4. Match-Replay AI Refinements (`src/ai/`)

Replaying 12 certified matches (`ryu vs may`, `ryu vs guile`, `cammy vs ramlethal`, etc.) surfaced four concrete unsophisticated-play patterns, all fixed and verified in unit tests + replayed logs:

1. **Relative EV Delta for Follow-Up Strikes & Cancels (`src/ai/layer3/policy.ts`, `src/ai/layer3/force-pruner.ts`):**
   - `wantsExceedFollowupStrike`, `wantsChangeCardsFollowupStrike`, `wantsBoostFollowupStrike`, and `wantsCancel` previously compared **absolute** `eq.gameValue` (`Phi_post`, which shifts with life lead) against fixed constants â€” causing behind-in-life Exceeded Guile to pass `0/5` Gauge `Change Cards` follow-up Strikes in `ryu vs guile`.
   - Replaced with `hasInRangeFollowup` + `quickStrikeDelta` (`initV - defV`), branched `cc:N` vs `cc:N+strike` in `force-pruner.ts`, and wired `pendingFollowupStrikeDecision` for `changecards`. In the replayed `ryu vs guile` match, Guile took the `Change Cards` follow-up Strike with *Assault (EX)* for lethal in 29 turns.
2. **No Blind Out-of-Range Proactive Strikes (`src/ai/layer3/force-pruner.ts`):**
   - Gated proactive neutral `{ type: 'strike' }` when `curFit === 0` (preserving it for `chargedCard`, empty hand, `wildSwingCritical`, `revertOnNonStrikeTurn`, cycle-1 low deck, or single legal action), eliminating blind Range-4 Wild Swings and guaranteed-whiff hand strikes.
3. **No Out-of-Range Passive Continuous Boost Stacking Stalls (`src/ai/layer3/force-pruner.ts`):**
   - Pruned redundant non-Cancel passive continuous boosts when `curFit === 0` and `boostsInPlay.length >= 1` (excluding boost-scaling/armory kits), replacing 5-turn opening stalls with proactive approach/play.
4. **Smart Card Valuation in `chooseOverdrive` (`src/ai/layer3/force-pruner.ts`, `policy.ts`, `ismcts.ts`, `worker/runtime.ts`):**
   - Unified `selectBestOverdriveOption` across policy, IS-MCTS rollouts, and Worker runtime to score Hakumen Overdrive-to-hand and Bang Discard recursion using `computeHandCardMrv` + EX-pair (`+1.2`) + multi-copy (`+0.9 Ă— (copies - 1)`) bonuses instead of a flat `0.45`.

---

## 5. Final Certified 12Ă—12 Matchup Matrix (`6` Games per Pair)

| Fighter | `ragna` | `akuma` | `ken` | `ino` | `may` | `tager` | `axl` | `guile` | `bang` | `millia` | `ramlethal` | `hakumen` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`ragna`** | â€” | `4â€“2` | `4â€“2` | `5â€“1` | `3â€“3` | `3â€“3` | `2â€“4` | `2â€“4` | `1â€“5` | `4â€“2` | `4â€“2` | `4â€“2` |
| **`akuma`** | `2â€“4` | â€” | `1â€“5` | `4â€“2` | `4â€“2` | `2â€“4` | `0â€“6` | `4â€“2` | `5â€“1` | `1â€“5` | `2â€“4` | `2â€“4` |
| **`ken`** | `2â€“4` | `5â€“1` | â€” | `3â€“3` | `3â€“3` | `3â€“3` | `3â€“3` | `3â€“3` | `3â€“3` | `4â€“2` | `4â€“2` | `5â€“1` |
| **`ino`** | `1â€“5` | `2â€“4` | `3â€“3` | â€” | `1â€“5` | `3â€“3` | `3â€“3` | `3â€“3` | `6â€“0` | `2â€“4` | `2â€“4` | `4â€“2` |
| **`may`** | `3â€“3` | `2â€“4` | `3â€“3` | `5â€“1` | â€” | `4â€“2` | `5â€“1` | `2â€“4` | `4â€“2` | `5â€“1` | `2â€“4` | `4â€“2` |
| **`tager`** | `3â€“3` | `4â€“2` | `3â€“3` | `3â€“3` | `2â€“4` | â€” | `3â€“3` | `1â€“5` | `3â€“3` | `3â€“3` | `1â€“5` | `2â€“4` |
| **`axl`** | `4â€“2` | `6â€“0` | `3â€“3` | `3â€“3` | `1â€“5` | `3â€“3` | â€” | `3â€“3` | `5â€“1` | `2â€“4` | `5â€“1` | `4â€“2` |
| **`guile`** | `4â€“2` | `2â€“4` | `3â€“3` | `3â€“3` | `4â€“2` | `5â€“1` | `3â€“3` | â€” | `2â€“4` | `4â€“2` | `2â€“4` | `4â€“2` |
| **`bang`** | `5â€“1` | `1â€“5` | `3â€“3` | `0â€“6` | `2â€“4` | `3â€“3` | `1â€“5` | `4â€“2` | â€” | `5â€“1` | `1â€“5` | `5â€“1` |
| **`millia`** | `2â€“4` | `5â€“1` | `2â€“4` | `4â€“2` | `1â€“5` | `3â€“3` | `4â€“2` | `2â€“4` | `1â€“5` | â€” | `5â€“1` | `3â€“3` |
| **`ramlethal`** | `2â€“4` | `4â€“2` | `2â€“4` | `4â€“2` | `4â€“2` | `5â€“1` | `1â€“5` | `4â€“2` | `5â€“1` | `1â€“5` | â€” | `2â€“4` |
| **`hakumen`** | `2â€“4` | `4â€“2` | `1â€“5` | `2â€“4` | `2â€“4` | `4â€“2` | `2â€“4` | `2â€“4` | `1â€“5` | `3â€“3` | `4â€“2` | â€” |

### Blowout Pair Review (`2` of `66` Pairs at `6â€“0` / `0â€“6`)
- `axl 6â€“0 akuma`: Axl's Range 3+ zoning taxes Akuma's approach without feeding Akuma's mutual-Critical close-range spikes.
- `ino 6â€“0 bang`: I-No's `{1} Advance 2 + Strike` Action and Range 1â€“2 pressure punish Bang's fragile neutral before Overdrive recursion comes online.

---

## 6. Reproduction Commands

```bash
# Re-certify the 12-fighter Balance Gauntlet (396 games, ~24 min on 8 workers)
node scripts/benchmark-ai.mjs --mode=gauntlet-rr --runs=3 --rollouts=64

# Benchmark a custom/candidate fighter against the certified Balance Gauntlet
node scripts/benchmark-ai.mjs --mode=balance --fighters=<key> --runs=5 --rollouts=64
```
