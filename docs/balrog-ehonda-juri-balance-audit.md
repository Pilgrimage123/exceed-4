# Balrog, E. Honda & Juri Balance & Enemy CPU Attribution Audit

**Date:** 2026-12-15  
**Scope:** Diagnostic study of **Balrog**, **E. Honda**, and **Juri Han** under the **Modern Planner** at `Champion` **Difficulty Tier**, separating **Enemy CPU Blind Spots**, **Rules Oracle Bugs**, and **Kit / Mechanic Design Defects** (mirroring [`docs/blanka-dhalsim-balance-audit.md`](./blanka-dhalsim-balance-audit.md)). No card stats or fighter kits were modified during this audit; one Layer 1 stale `revealedHand` zone-conservation crash uncovered during the Balrog vs. Ramlethal benchmark was fixed (`src/ai/layer1/roster-adapter.ts`, `src/ai/worker/protocol.ts`, `game/engine.js`) so the suite could complete cleanly.

---

## 1. Executive Summary

Across **168** full-budget `Champion` vs. `Champion` gauntlet games (`72` Balrog, `72` E. Honda, `24` Juri at `rollouts: 64`, `rootStrikeSamples: 24`, `rootStrikeIterations: 80`, `maxTurns: 100`; `0` illegal fallbacks, `0` turn-cap draws, `0` deck-outs — all 168 decided by KO), supplemented by a **24-game** kit-specific telemetry & H2H probe (`rollouts: 24`, `6` games per fighter vs. `ryu/potemkin/guile` + `2` games per H2H pair):

| Fighter | Gauntlet Record (W–L–D) | Win Rate | 95% Wilson CI | P1 / P2 Split | Mean Turns | Avg Life Diff | Exceed Rate (Avg Turn) | Verdict |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Balrog** | `69–3–0` (`72`g) | **95.8%** | `[88.5%, 98.6%]` | `97.2% / 94.4%` | `24.9` | **`+14.82`** | `76.4%` (`15.6`) | **Severely Over-Tuned (`>> 55%`).** Pure kit-math dominance: `0F` card-positive *Charge Punch* (`+2/+3 POW, +1/+2 GRD`) double-stacks with `fromChargedCardStatMods` and universal `Close 2–4` Specials to produce un-stunnable `8–11 POW` Strikes for `0` Gauge. |
| **E. Honda** | `59–13–0` (`72`g) | **81.9%** | `[71.5%, 89.1%]` | `77.8% / 86.1%` | `30.9` | **`+10.57`** | `86.1%` (`13.5`) | **Strongly Over-Tuned (`>> 55%`).** Cheap `2G` Exceed (`86.1%` rate by Turn 13.5), universal `1–2` Special Armor, `+3.69/game` un-armorable *Edge of the Dohyo* **Life Loss** (`266` total), healing Boosts, and `1F` free-Critical *Sumo Spirit* overwhelm attrition races. |
| **Juri Han** | `13–11–0` (`24`g) | **54.2%** | `[35.1%, 72.1%]` | `41.7% / 66.7%` | `34.1` | `+0.79` | `29.2%` (`24.1`) | **On-Target (`45%–55%`), AI-Suppressed in Exceed.** Currently balanced on paper, but hiding a **major Enemy CPU Blind Spot**: Layer 2 (`strike-resolver.ts:296,544`) blocks Exceeded Juri from spending Fuha for `+1 POW / +1 SPD`, depressing Exceed rate to `29.2%`. |

### Top-Line Attribution Verdict
1. **Balrog's `95.8%` WR (`+14.82` avg life diff) is overwhelmingly a Kit / Mechanic Design Defect (Severe Over-Tuning).** Opponents already model his Charged Card in Layer 2 (`strike-resolver.ts:462,568,693`), yet Balrog goes `6–0` against **9 of 12** gauntlet fighters and `5–1` against the other 3 (`0` matchups under `83%`). `Charge Punch` gives Prepare's exact `+2` card economy for `0` Force *plus* `+2/+3 POW, +1/+2 GRD` *plus* per-card Charged bonuses (`9–10 POW, 5–6 GRD` *Turn Punch*; `7–8 POW, 7–8 GRD, 1 ARM, Ignore Guard` *Dash Swing Blow*), while universal `Before: Close 2–4` erases the intended spacing counterplay against a telegraphed Charged card.
2. **E. Honda's `81.9%` WR (`+10.57` avg life diff) is primarily a Kit / Mechanic Design Defect (Over-Tuned Attrition & Exceed Value).** E. Honda posts **zero losing matchups** (`50%` floor vs. `ryu`/`taokaka`, `100%` vs. `giovanna`, `cammy`, `ramlethal`, `guile`). Stacking universal Special Armor (`1–2 ARM` on all 5 Specials), `2`-Gauge Exceed (`Hit: Push 1`), `266` total *Edge of the Dohyo* **Life Loss** (`3.69/game`), healing Boosts (*Oicho Throw*, *Bathhouse Hospitality*), and `1F` *Sumo Spirit* (`+2 POW, +2 ARM, free Critical`) creates an overwhelming effective-life advantage.
3. **Juri's `54.2%` WR (`+0.79` avg life diff) masks a major Enemy CPU Blind Spot in Exceed.** `src/ai/layer2/strike-resolver.ts:296` and `:544` (and fallback `game/engine.js:5933`) gate 1-Fuha Strike spends behind `else if (!player.exceeded)`, locking Exceeded Juri out of her Exceed passive (*"discard a Fuha for +1 POW and +1 SPD"*) on every card except *Kaisen Dankairaku*. Because of that blind spot, she Exceeds in only `29.2%` of games (`avg turn 24.1`) and spams `2G` *Sakkai Fuhazan* (`21/21 = 100%` hit). Fix this AI bug **before** making any Juri balance adjustments, then re-benchmark (`5` runs/seat).
4. **Zero Rules Oracle Bugs on Fighter Kits; One Layer 1 Belief Conservation Bug Fixed.** All 21 Balrog/E. Honda/Juri cards match their printed text in `game/cards.js` and `game/engine.js`. During Balrog's Ramlethal gauntlet run, we discovered and fixed a Layer 1 bug where `createBeliefStateFromPublicSnapshot` (`src/ai/layer1/roster-adapter.ts:284`) trusted stale `revealedHand` snapshots whenever 7 zone counts collided without checking `fuhaCount`, `revealedStrike`, or exact card-copy conservation (`Zone conservation violated for "ram_dauro": remaining=-1`).

---

## 2. Methodology & Stratified Gauntlet

### Test Configuration
- **Planner & Difficulty Tier:** **Modern Planner** at `Champion` **Difficulty Tier** (`Character Persona` bias = `0.0`) for both `p1` and `p2`, using the exact same full search budgets as [`docs/blanka-dhalsim-balance-audit.md`](./blanka-dhalsim-balance-audit.md) (`rollouts: 64`, `rootStrikeSamples: 24`, `rootStrikeIterations: 80`, `maxTurns: 100`).
- **Stratified 12-Fighter Gauntlet (`BALANCE_GAUNTLET`):**
  - *All-Rounder / Footsies:* `ryu`, `ky`
  - *Rushdown:* `giovanna`, `ken`
  - *Grappler / Armored Brawler:* `potemkin`, `zangief`
  - *Zoner / Long-Range Cousins:* `guile`, `axl`
  - *Cross-Up / Mobility Cousins:* `cammy`, `taokaka`
  - *High-Value / Counterplay:* `faust`, `ramlethal`
- **Sample Size:**
  - **Main Gauntlet (`rollouts=64`):** `72` games for Balrog (`3` seeds × `2` seats × `12` opponents), `72` games for E. Honda (`3` seeds × `2` seats × `12` opponents), `24` games for Juri (`1` seed × `2` seats × `12` opponents) = **`168` total games** (`0` draws, `0` illegal fallbacks).
  - **Kit-Telemetry & H2H Probe (`rollouts=24`, updated `scripts/benchmark-ai.mjs`):** `6` games per fighter (`ryu`, `potemkin`, `guile`, both seats) + `2` games per H2H pair (`balrog vs ehonda`: `1–1`, `balrog vs juri`: `1–1`, `ehonda vs juri`: `0–2`) = **`24` additional games** capturing exact Charge Punch, Edge of the Dohyo / Ozeki, Hundred Hand Slap Force spends, and Fuha store/spend telemetry.
  - *Telemetry Note:* In the `168`-game gauntlet chunks, pre-fix `benchmark-ai.mjs` counted continuous Boosts twice (`boosts with` + `is now in play (continuous)`). Continuous Boost counts in Sections 4–6 below are normalized (`÷ 2`) and cross-checked against the exact post-fix telemetry probe.
- **Full Reproduction Command:**
  ```bash
  node scripts/benchmark-ai.mjs --mode=balance --fighters=balrog,ehonda,juri --runs=5 --rollouts=64 --workers=3
  ```

---

## 3. Quantitative Matchup Results

### Per-Matchup Breakdown (`168` Full-Budget `Champion` Gauntlet Games)

| Opponent | Archetype | Balrog (`6`g/opp) | E. Honda (`6`g/opp) | Juri (`2`g/opp) | Notes |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `ryu` | All-Rounder | `6–0` (`100%`, `+14.3`) | `3–3` (`50%`, `+1.3`) | `1–1` (`50%`, `-1.0`) | Ryu's honest shoto tools trade evenly with E. Honda & Juri, but get steamrolled by Balrog's Charged damage. |
| `ky` | Footsies | `5–1` (`83%`, `+9.5`) | `5–1` (`83%`, `+9.7`) | `0–2` (`0%`, `-16.5`) | Ky's Cancel spacing & Range-2 spikes punish Juri's setup turns, while Balrog/Honda power through. |
| `giovanna` | Rushdown | `6–0` (`100%`, `+17.7`) | `6–0` (`100%`, `+19.0`) | `2–0` (`100%`, `+15.5`) | Range-1 rushdown feeds straight into Balrog's Charged bombs, E. Honda's Armor/throws, and Juri's speed. |
| `ken` | Rushdown | `6–0` (`100%`, `+8.5`) | `4–2` (`67%`, `+7.0`) | `2–0` (`100%`, `+17.5`) | Ken keeps games closer in life diff against Balrog (`+8.5`) & Honda (`+7.0`), still loses cleanly. |
| `potemkin` | Grappler | `5–1` (`83%`, `+11.5`) | `5–1` (`83%`, `+13.2`) | `1–1` (`50%`, `+0.5`) | Balrog's `Ignore Guard` *Dash Swing Blow* and Honda's *Oicho Throw* / *Edge* damage out-brawl Potemkin. |
| `zangief` | Grappler | `6–0` (`100%`, `+17.3`) | `5–1` (`83%`, `+11.2`) | `0–2` (`0%`, `-18.5`) | Zangief's Range-1 Criticals punish Juri's `0`-Armor kit; Balrog/Honda out-stat him up close. |
| `guile` | Zoner | `6–0` (`100%`, `+17.7`) | `6–0` (`100%`, `+13.0`) | `1–1` (`50%`, `+1.5`) | Balrog's `Close 2–4` + *Turn Punch* Range 3+ immunity and Honda's *Neko Damashi* completely nullify Guile's zoning. |
| `axl` | Zoner Cousin | `6–0` (`100%`, `+15.7`) | `5–1` (`83%`, `+10.0`) | `1–1` (`50%`, `+0.5`) | Balrog (`19.0` avg turns) & Honda (`19.7` avg turns) blow through Axl's Range 1–2 blindspot immediately. |
| `cammy` | Cross-Up | `6–0` (`100%`, `+15.5`) | `6–0` (`100%`, `+14.5`) | `2–0` (`100%`, `+14.5`) | All three SF challengers crush Cammy (`14–0` combined). |
| `taokaka` | Mobility | `6–0` (`100%`, `+20.3`) | `3–3` (`50%`, `+3.5`) | `1–1` (`50%`, `-3.0`) | Taokaka's mandatory lunges feed Balrog's worst blowout (`+20.3` life diff), but side-swaps escape Honda's corner pins (`3–3`). |
| `faust` | High-Value | `6–0` (`100%`, `+17.0`) | `5–1` (`83%`, `+10.3`) | `1–1` (`50%`, `0.0`) | Even `85.7%`-baseline Faust gets blown out by Balrog (`6–0`) and E. Honda (`5–1`). |
| `ramlethal` | Counterplay | `5–1` (`83%`, `+12.8`) | `6–0` (`100%`, `+14.2`) | `1–1` (`50%`, `-1.5`) | Ramlethal's corner pressure can't race Balrog's Charged output or Honda's Armor + Edge pushback. |
| **Gauntlet Total** | **12 Fighters** | **`69–3` (`95.8%`)** | **`59–13` (`81.9%`)** | **`13–11` (`54.2%`)** | **All `168` games ended by KO (`0` draws, `0` illegal fallbacks).** |

---

## 4. Balrog Deep Dive

### 4.1 Card & Mechanic Telemetry (`72` Gauntlet Games + `6`-Game Kit Probe)

| Card / Mechanic | Strikes | Hits (Hit %) | Whiffs | Boosts (Est. Plays) | Criticals | Key Observation |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `balrog_turn_punch` | `77` | `65` (`84.4%`) | `12` | `~5` | `17` | Primary Charged bomb: **`9–10 POW, 5–6 GRD, 1 ARM, Close 3, Range 3+ Immune`** for `0G`. |
| `balrog_dash_swing_blow` | `71` | `56` (`78.9%`) | `15` | `~3` | `28` | Un-stunnable wall-breaker: **`7–8 POW, 7–8 GRD, 1 ARM, Ignore Guard, Close 2`** for `0G`. |
| `balrog_buffalo_headbutt` | `59` | `40` (`67.8%`) | `19` | `~12` | `8` | Range-1 anti-rushdown staple (`5–8 POW, 2 ARM, 4–6 GRD`). |
| `balrog_dash_straight` | `47` | `44` (**`93.6%`**) | `3` | `16` | `27` | Speed `6` (Charged), `Close 3`, `8–9 POW` w/ Crit; `93.6%` hit rate. |
| `balrog_crazy_buffalo` | `42` | `42` (**`100.0%`**) | `0` | `18` | `0` | **`2G` Ultra with `Close 4`, `S6`, `7–8 POW` (Charged) + `Advantage`** — never missed once in 42 uses! |
| `balrog_dash_low` | `21` | `20` (`95.2%`) | `1` | `27` | `4` | Played heavily as `0F` *Close 2 + Immediate Strike (if Charged)* Boost (`27` uses) and `95.2%`-hit Strike. |
| `balrog_dirty_bull` | **`2`** | `2` (`100.0%`) | `0` | **`~37`** | `0` | **`18.5:1` Boost-to-Strike skew:** `1F Continuous: +3 POW, Close 2, Strike` stacks onto Charged Specials for `11–13 POW`! |
| **Non-Block Normals (7)** | `218` | `155` (`71.1%`) | `63` | `~105` | `2` | Clean `71.1%` non-Block Normal hit rate (`gg_block` only needed `23` times in `72` games!). |

**Kit-Specific Telemetry (`6`-game post-fix probe, `6–0` record, `6/6` Exceeded):**
- **Charge Punch Uses:** `21` (`3.5/game`) → **`21` Charged Strikes** (`2` EX Charged, `13` hits / `5` whiffs / `3` stunned or KO'd before slow activation).
- **Exceed Rate (72g gauntlet):** `55/72` (`76.4%`, avg turn `15.6`).

### 4.2 Bucket 1 — Enemy CPU Blind Spots (Balrog)
1. **Stale `revealedHand` Zone-Conservation Crash (Fixed during audit):** `createBeliefStateFromPublicSnapshot` (`src/ai/layer1/roster-adapter.ts:284`) previously lacked `fuhaCount`, `revealedStrike`, and copy-conservation validation, crashing Balrog vs. Ramlethal (`seed 30123/30124`) inside IS-MCTS rollouts. Now fixed and regression-tested.
2. **No Major Opponent AI Blind Spot Explaining `95.8%` WR:** Opponents properly enumerate Balrog's Charged Card in Layer 2 (`strike-resolver.ts:462,568,693`) and penalize his Charge state in `evaluator.ts` / `features.ts`. The `95.8%` WR persists because Balrog's Charged stat numbers simply beat every legal opponent response in the zero-sum matrix.

### 4.3 Bucket 2 — Rules Oracle Check (Balrog)
- **No Rules Oracle bugs found.** `Charge Punch`, `chargedStatBonus`, `fromChargedCardStatMods`, EX Charged pairing, `Dash Low` conditional Strike Boost, and `Turn Punch` Range 3+ immunity all execute strictly as written in `game/cards.js` and `game/engine.js`.

### 4.4 Bucket 3 — Kit / Mechanic Design Defects (Balrog — PRIMARY CAUSE)
1. **`Charge Punch` Is Strictly Better Than `Prepare` (Zero-Cost Card-Positive Mega-Buff):**
   - `Charge Punch` costs `0` Force, sets 1 card face-down (`-1` hand), draws 1 (`+1` hand), and triggers the non-Strike end-of-turn draw (`+1` hand) = **exact same `+2` card economy as `Prepare`**, while adding **`+2 POW / +1 GRD`** (`+3 POW / +2 GRD` Exceeded) on top!
2. **Double-Stacking `fromChargedCardStatMods` Breaks Exceed's Stat Ceiling:**
   - Stacking Character Card bonuses (`+2/+3 POW, +1/+2 GRD`) *with* card-level `fromChargedCardStatMods` creates `0`-Gauge Specials stronger than most `3G`–`4G` Ultras:
     - Exceeded Charged *Turn Punch*: **`10 POW, 6 GRD, 1 ARM, Close 3, Range 3+ Immune`** (`11 POW / 7 GRD / 2 ARM` if EX!).
     - Exceeded Charged *Dash Swing Blow*: **`8 POW, 8 GRD, 1 ARM, Ignore Guard, Close 2`** (takes `10` Power just to stun!).
     - Exceeded Charged *Dash Straight* (+ Crit): **`9 POW, 6 SPD, 4 GRD, Close 3`**.
3. **Universal `Before: Close 2–4` Erases Charged-Card Spacing Counterplay:**
   - Five of Balrog's 7 kit cards have `Before: Close 2–4`, plus *Dash Low* Boost (`0F: Close 2, Strike`) and *Dirty Bull* Boost (`1F: +3 POW, Close 2, Strike`). Opponents cannot zone or space out a telegraphed Charged card (`6–0` vs. Guile, `6–0` vs. Axl).
4. **Snowball Loops (`Crazy Buffalo` `2G` + `Dirty Bull` Boost `1F: +3 POW, Close 2, Strike`):**
   - `2G` *Crazy Buffalo* (`100%` hit rate, `Close 4`, `S6`, `Hit: Advantage`) lets Balrog immediately reload `Charge Punch` with Advantage. Meanwhile *Dirty Bull* Boost (`~37` plays vs. `2` Strikes) converts `1 Force` into `+3 POW` + `Close 2` + immediate Strike on top of an already Charged bomb.

---

## 5. E. Honda Deep Dive

### 5.1 Card & Mechanic Telemetry (`72` Gauntlet Games + `6`-Game Kit Probe)

| Card / Mechanic | Strikes | Hits (Hit %) | Whiffs | Boosts (Est. Plays) | Criticals | Key Observation |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `ehonda_sumo_smash` | `81` | `68` (`84.0%`) | `13` | `~3` | `40` | Workhorse brawler: `P5 (7 cross-up), A2, G3, Advance 2, Push 2`; Crit reaches **`A3, G5`**. |
| `ehonda_sumo_headbutt` | `65` | `58` (**`89.2%`**) | `7` | `30` | `40` | `Close 3` + `Push 2`; Crit reaches **`P5, S5, A2, G3`**; strong `1F` gap-closer Boost (`30` uses). |
| `ehonda_neko_damashi` | `61` | `38` (`62.3%`) | `23` | `21` | `33` | Anti-zoner wall (`A4, G6 + Adv` vs. Range 4+) shutting down `guile` (`6–0`) & `axl` (`5–1`); `21` *Salt Throw* wipes. |
| `ehonda_hundred_hand_slap` | `54` | `45` (`83.3%`) | `9` | `~16` | `42` | Speed `5`, `1 ARM`, Force-for-POW/Push + **Advantage**; probe spends `2F` in `4/5` uses (`5–6 POW, Push 3`). |
| `ehonda_oicho_throw` | `43` | `33` (`76.7%`) | `10` | `22` | `25` | `Ignore Guard` throw (`7 POW, S5` w/ Crit) + `22` healing Boosts (`+2 Life, draw 1`). |
| `ehonda_ultimate_killer_head_ram` | `14` | `13` (`92.9%`) | `1` | **`~28`** | `5` | **`2:1` Boost skew (probe: `11:1`!):** `1F` *Sumo Spirit* (`+2 POW, +2 ARM, free Critical`) fuels `200` total Criticals (`2.78/game`). |
| `ehonda_the_final_bout` | **`0`** | `0` (`—`) | `0` | **`35`** | `3` | **Never struck once in `72` games (`0` vs. `35` Boosts):** strictly played as `0F` *Bathhouse Hospitality* (heal + Gauge). |
| **Non-Block Normals (7)** | `293` | `201` (`68.6%`) | `92` | `~135` | `20` | `20` Normal Criticals reflect *Sumo Spirit* free-Critical activations; `gg_block` used `35` times. |

**Kit-Specific Telemetry:**
- **Edge of the Dohyo Life Loss (`72`g gauntlet):** **`266` total Life Loss (`3.69/game` = `133` wall-push triggers, `1.85/game`)**!
- **Exceed Rate (`72`g gauntlet):** **`62/72` (`86.1%`, avg turn `13.5`)** — highest and earliest Exceed rate of the three fighters (`exceedCost: 2`).
- **`6`-game Post-Fix Probe:** `6` Edge triggers (`12` Life Loss), `9` *Ozeki* Exceed Pushes (`1.5/game`), *Hundred Hand Slap* Force spends `[0F: 0, 1F: 1, 2F: 4]`, `2` *Salt Throw* Boosts (`1` enemy Boost wiped), `7` *Bathhouse Hospitality* Boosts.

### 5.2 Bucket 1 — Enemy CPU Blind Spots (E. Honda)
1. **`ehonda_the_final_bout` Strike Ignored (`0` Strikes vs. `35` Boosts):** At `4G / S3 / Close 1`, the Modern Planner never holds `4` Gauge when `2G` Exceed + `1G` Criticals + `Bathhouse Hospitality` Boost produce higher EV.
2. **Moderate Opponent Corner Risk:** Opponents already evaluate `oppEdgePush` in `evaluator.ts` and `features.ts`, so E. Honda's `81.9%` WR is **not** caused by opponents ignoring Edge of the Dohyo — they simply cannot out-trade universal Armor + `Push 2–3` + `Ozeki Push 1`.

### 5.3 Bucket 2 — Rules Oracle Check (E. Honda)
- **No Rules Oracle bugs found.** *Edge of the Dohyo* (`once per Strike`, non-stun Life Loss), *Ozeki* (`Exceed` optional `Push 1`), *Bathhouse Hospitality* (`preOptionalForceDiscardLen` guard), *Oicho Throw* (`Pull 0–1 then Push 2`), and *Salt Throw* (`discardAllContinuousBoosts`) all work strictly as written.

### 5.4 Bucket 3 — Kit / Mechanic Design Defects (E. Honda — PRIMARY CAUSE)
1. **`exceedCost: 2` Unlocks Permanent Free Push/Edge Engine by Turn `13.5` (`86.1%` Exceed Rate):**
   - Paying only `2 Gauge` permanently grants `"Hit: You may Push 1"` on every attack, supercharging *Edge of the Dohyo* (`3.69` free Life Loss/game) for the entire second half of almost every match.
2. **Universal Special Armor + High Base Stats Across Every Range Band:**
   - Every single E. Honda Special carries `1–2` innate Armor (`1` on HHS/Headbutt/Oicho Throw, `2` on Sumo Smash/Neko Damashi) *and* strong Power/Guard/Close/Push simultaneously, making it nearly impossible for rushdown (`giovanna` `6–0`, `cammy` `6–0`), zoners (`guile` `6–0`, `axl` `5–1`), or even fellow grapplers (`potemkin` `5–1`, `zangief` `5–1`) to win damage races.
3. **Triple Life-Swing Economy (Armor + Un-Armorable Edge Life Loss + Healing):**
   - `3.69/game` Edge Life Loss + `22` *Oicho Throw* heals (`+2 Life`) + `35` *Bathhouse Hospitality* heals (`+1–2 Life` + Gauge) create a massive `+6` to `+10` effective HP swing every game (`+10.57` avg life diff).
4. **Over-Tuned *Sumo Spirit* (`ehonda_ultimate_killer_head_ram` Boost):**
   - `1 Force | Continuous: +2 POW, +2 ARM, and your attacks are Critical` is hugely above-rate when combined with E. Honda's multi-stat Special Criticals (e.g., `+3 POW, +3 ARM, +1 SPD` on *Sumo Headbutt*, or `+4 POW, +2 ARM, +1 SPD` on *Oicho Throw* for `1 Force` and `0 Gauge`).

---

## 6. Juri Han Deep Dive

### 6.1 Card & Mechanic Telemetry (`24` Gauntlet Games + `6`-Game Kit Probe)

| Card / Mechanic | Strikes | Hits (Hit %) | Whiffs | Boosts (Est. Plays) | Criticals | Key Observation |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `juri_sakkai_fuhazan` | **`21`** | **`21`** (**`100.0%`**) | `0` | `~1` | `0` | **`2G` Ultra (`R 1–6` w/ Fuha, `P5, S5–6, G3, Ignore Armor, Push 3`)** — never missed once (`21/21` gauntlet, `5/5` probe)! |
| `juri_tensenrin` | `16` | `9` (`56.3%`) | `7` | `~2` | `0` | Range `1`-only DP (`S6–7`); highest whiff rate among Specials (`43.8%`). |
| `juri_saihasho` | `15` | `11` (`73.3%`) | `4` | `~5` | `0` | `R 2–6` (w/ Fuha) projectile + `After: Close 2`; balanced Strike/Boost use. |
| `juri_ankensatsu` | `13` | `13` (**`100.0%`**) | `0` | `~3` | `8` | `Close 1`, `Ignore Guard`, `P6` (w/ Fuha), `100%` hit rate; *Kasatsushu* Boost triggered `2×` in probe. |
| `juri_fuhajin` | `12` | `9` (`75.0%`) | `3` | `16` | `9` | Healthy split between Strike (`After: discard→Fuha`) and `0F` Boost (`toFuha + draw 1`). |
| `juri_shikusen` | `11` | `9` (`81.8%`) | `2` | `13` | `0` | Solid `Close 3` divekick & `0F` *Advance/Retreat 2 + Strike* Boost (`13` uses). |
| `juri_kaisen_dankairaku` | `9` | `8` (`88.9%`) | `1` | **`1`** | `0` | Strong `3G` finisher (`88.9%` hit, multi-Fuha spends working in probe); *Pure Sadism* Boost rarely used (`1`). |
| **Non-Block Normals (7)** | `118` | `84` (`71.2%`) | `34` | `~50` | `0` | Healthy `71.2%` non-Block Normal hit rate (`gg_block` used `21` times). |

**Kit-Specific Telemetry (`6`-game post-fix probe, `3–3` record, `1/6` Exceeded):**
- **Fuha Generation:** `21` *Store Fuha* actions (`3.5/game`), `1` *Fuhajin* Boost Fuha, `0` *Fuhajin* After Fuha, `5` Exceed discard-to-Fuha.
- **Fuha Spending:** `20` Fuha-spent Strikes (`23` total Fuha tokens spent = `3.8/game`), including `2` multi-Fuha *Kaisen Dankairaku* Strikes (`3` extra Fuha spent).
- **Kasatsushu (`Ankensatsu` Boost):** `2` Advantage triggers in `6` games.
- **Exceed Rate (`24`g gauntlet):** Only **`7/24` (`29.2%`, avg turn `24.1`)**!

### 6.2 Bucket 1 — Enemy CPU Blind Spots (Juri — MAJOR BUG FOUND)
1. **EXCEEDED FUHA SPEND LOCKED OUT IN LAYER 2 (`src/ai/layer2/strike-resolver.ts:296 & 544` + `game/engine.js:5933`):**
   - Both `enumerateActorStrikeActions` (line `296`) and `enumerateOpponentCandidates` (line `544`) contain:
     ```ts
     if (card.allowsExtraFuhaSpend) {
       for (let f = 1; f <= fuhaStored; f++) fuhaOptions.push(f);
     } else if (!player.exceeded) {
       fuhaOptions.push(1);
     }
     ```
   - **Why this is wrong:** Juri's Exceed text states: *"Your Fuha effects are always active. **When you set an attack, you may discard a Fuha for `+1 POW` and `+1 SPD`.**"* (`game/engine.js:3128-3129` properly awards `{ pow: 1, spd: 1 }` when Exceeded!). Because of `else if (!player.exceeded)`, **Layer 2 NEVER enumerates `fuhaSpent: 1` while Juri is Exceeded** on any Normal, Special, or *Sakkai Fuhazan*!
   - **Impact:** Exceed looks dramatically weaker to IS-MCTS than it actually is, causing Juri to Exceed in only `29.2%` of games (avg turn `24.1`) and leaving `+1 POW / +1 SPD` on the table whenever she does Exceed.
   - *(The same `!player.exceeded` guard also exists in `game/engine.js:5933`'s default `chooseFuhaSpend` fallback.)*
2. **Under-Utilization of *Pure Sadism* (`juri_kaisen_dankairaku` Boost, `1` use in `24` games):**
   - `1F: Look at opponent's hand and discard 1` is valued at `0.95` in `force-pruner.ts:118`, which competes with holding the `3G` multi-Fuha finisher Strike. Monitor after fixing Exceeded Fuha spend.

### 6.3 Bucket 2 — Rules Oracle Check (Juri)
- **No Rules Oracle bugs found** in live Strike/Boost resolution (`game/engine.js:3126-3134` implements Exceeded `+1 POW / +1 SPD` Fuha spend, permanent Fuha effects, `Kaisen Dankairaku` extra Fuha spend, `Fuhajin`, and `Kasatsushu` accurately). Only the AI fallback helper at `game/engine.js:5933` shares the `!player.exceeded` omission.

### 6.4 Bucket 3 — Kit / Mechanic Assessment (Juri)
- **Wait for Phase 1 AI fix before tuning Juri:** At `54.2%` WR (`+0.79` avg life diff) *while handicapped by the Exceeded Fuha lockout*, Juri is already near the top of the `45%–55%` target band. Once `strike-resolver.ts:296,544` is fixed, Juri's Exceed rate and win rate will rise (likely into the **`58%–65%`** range).
- **Primary Post-Fix Watch Items for Juri:**
  1. **`juri_sakkai_fuhazan` (`2G` Ultra, `21/21 = 100%` hit rate):** `R 1–6` (w/ Fuha), `P5`, `S5` (`S6` w/ Fuha), `G3`, `Ignore Armor`, `Push 3` for only `2 Gauge` is exceptionally efficient — primary nerf candidate (`gaugeCost: 2 → 3` or `fuha.rangeMaxBonus: 2 → 1`) if Juri overshoots `55%` post-Phase-1.
  2. **`juri_ankensatsu` (`13/13 = 100%` hit rate):** `Close 1`, `Ignore Guard`, `P6` (w/ Fuha), `G3` is very clean; monitor alongside Exceeded `+1 POW / +1 SPD`.

---

## 7. Prioritized Action Plan

> **Rule (matching Dhalsim audit):** Fix **Phase 1 (Enemy CPU bugs)** first so we measure true kit strength, then apply **Phase 2 (Kit Rebalance)** for Balrog and E. Honda (and Juri only if she exceeds `55%` post-Phase-1).

### Phase 1 — Enemy CPU Fixes (`src/ai/` & `game/engine.js`)
1. **Fix Juri Exceeded Fuha spend lockout** (`src/ai/layer2/strike-resolver.ts:296,544` and `game/engine.js:5933`):
   - Remove the `!player.exceeded` / `!opp.exceeded` restriction so Exceeded Juri always considers `fuhaSpent: 1` (`+1 POW, +1 SPD`) on all non-`alwaysMiss` Strikes (and `1..fuhaStored` on `allowsExtraFuhaSpend`).
2. **Keep the Layer 1 stale `revealedHand` conservation fix** (`src/ai/layer1/roster-adapter.ts`, `src/ai/worker/protocol.ts`, `game/engine.js` — already applied & regression-tested in `tests/belief-engine.test.ts`).

### Phase 2 — Kit / Balance Nerf Candidates (`game/cards.js`)
1. **Balrog (Target: `95.8%` → `45%–55%` — Heavy Nerf Required):**
   - **Remove free draw from `Charge Punch` (or charge `1 Force`):** Changing `Charge Punch` from *"set face-down and draw 1"* to ***"set face-down (no extra draw; still gets end-of-turn draw 1)"*** stops it from being a strictly better `Prepare`.
   - **Trim `chargedStatBonus`:** Reduce Innate `+2 POW, +1 GRD` → **`+1 POW, +1 GRD`** and Exceeded `+3 POW, +2 GRD` → **`+2 POW, +1 GRD`** (so double-stacking with `fromChargedCardStatMods` caps Charged Specials at `7–8 POW` instead of `10–11 POW`, and *Dash Swing Blow* caps at `6–7 GRD` instead of `8 GRD`).
   - **Rebalance `Crazy Buffalo` & `Dirty Bull` Boost:** Raise *Crazy Buffalo* `gaugeCost: 2 → 3` (or drop `Close 4 → Close 3` / remove `Advantage`), and trim *Dirty Bull* Boost (`+3 POW, Close 2, Strike` → `+2 POW, Close 2, Strike` or `2 Force`).
   - **Create real spacing counterplay:** Trim `Close 3 → Close 2` on *Turn Punch* (or drop `fromChargedCardStatMods.pow: 2 → 1`).
2. **E. Honda (Target: `81.9%` → `45%–55%` — Moderate-to-Heavy Nerf Required):**
   - **Raise `exceedCost: 2 → 3`:** Delays his free `Hit: Push 1` engine from Turn `13.5` to a normal midgame curve instead of `86.1%` automatic uptime.
   - **Trim universal Special Armor & *Sumo Spirit* Boost:** Remove `1 ARM` from fast/offensive Specials (*Hundred Hand Slap* `A1 → A0`, *Oicho Throw* `A1 → A0`, or *Sumo Headbutt* `A1 → A0`) so E. Honda's Armor lives on his defensive/heavy moves (*Sumo Smash*, *Neko Damashi*, Ultras), and tone down *Sumo Spirit* (`+2 POW, +2 ARM, free Critical` → **`+1 POW, +1 ARM, free Critical`** or `2 Force`).
   - **Watch *Edge of the Dohyo*:** If still `> 55%` after `exceedCost: 3` + Armor/Boost trim, consider `edgePushLifeLoss: 2 → 1` (or keep `2` as his signature identity and trim *Bathhouse Hospitality* / *Oicho Throw* healing).
3. **Juri (Re-benchmark at `runs=5` after Phase 1 before touching cards):**
   - If post-Phase-1 WR exceeds `55%`, adjust `juri_sakkai_fuhazan` (`gaugeCost: 2 → 3` or `fuha.rangeMaxBonus: 2 → 1`).

---

## 8. Post-Phase-1 & Phase-2 Rebalance Verification (`234` Full-Budget `Champion` Games)

After applying **Phase 1** (fixing Juri's Exceeded Fuha spend lockout across `src/ai/layer2/strike-resolver.ts:296,544`, `src/ai/layer3/ismcts.ts:453`, and `src/ai/layer3/policy.ts:753`, plus fixing 3 Balrog-counterplay Enemy CPU blind spots: uniform Charged Card determinization in `ismcts.ts:1006`, single-Charged-Card Harsanyi/Water-Filling modeling in `strike-resolver.ts`, and `Before: Close` threat-band / `opp.chargedCard` / `balrog_dash_low` Strike awareness in `neutral-evaluator.ts`, `features.ts`, and `force-pruner.ts`) and **Phase 2** (Balrog: removed extra draw from `Charge Punch`, `chargedStatBonus` `{1/2 POW, 2/3 GRD}`, `Dash Swing Blow` `{1 ARM, 1 GRD}`, `Turn Punch` `Close 2`, `Crazy Buffalo` `3G`, `Dirty Bull` Boost `+2 POW`; E. Honda: `exceedCost: 4`, `Hundred Hand Slap` `0 ARM`, `Oicho Throw` `0 ARM` & `+1 Life` Boost, `Sumo Spirit` `+1 POW / +1 ARM`), we re-ran the full-budget `Champion` gauntlet (`--mode=balance --fighters=balrog,ehonda,juri --runs=3 --rollouts=64 --workers=3`; `234` games total, `0` illegal fallbacks, `0` draws):

| Fighter | Before WR (Avg Diff) | After WR (72g) | 95% Wilson CI | P1 / P2 Split | Mean Turns | Avg Life Diff | Status vs. `45%–55%` Target |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Balrog** | `95.8%` (`+14.82`) | **`75.0%`** (`54–18–0`) | `[63.9%, 83.6%]` | `75.0% / 75.0%` | `27.3` | **`+8.50`** | Improved (`-20.8%`), **still `> 65%`** (`ryu/ken/axl/ramlethal` dropped to `3–3`, but `ky/cammy/taokaka/faust` remain `6–0`). |
| **E. Honda** | `81.9%` (`+10.57`) | **`75.0%`** (`54–18–0`) | `[63.9%, 83.6%]` | `75.0% / 75.0%` | `33.9` | **`+7.32`** | Improved (`-6.9%`), **still `> 65%`** (`giovanna/ken` dropped to `3–3`, `0` losing matchups). |
| **Juri Han** | `54.2%` (`+0.79`) | **`56.9%`** (`41–31–0`) | `[45.4%, 67.7%]` | `52.8% / 61.1%` | `33.2` | **`+1.47`** | **Near target** (`+2.7%` after unlocking Exceeded Fuha; healthy `ky 2–4`, `potemkin 2–4`, `ramlethal 1–5`). |

**Head-to-Head (`6` games/pair):** `balrog vs ehonda` `4–2` (`+4.83`), `balrog vs juri` `3–3` (`+5.00`), `ehonda vs juri` `2–4` (`-4.50`).

---

## 9. Post-Phase-2b Verification (`234` Full-Budget `Champion` Games)

After applying **Phase 2b**:
- **5 Enemy CPU Fixes:**
  1. `canCardReachAtDist` (`src/ai/calibration/features.ts`) now honors `Before: Close/Advance` movement (plus Taokaka Exceeded `attackBeforeHook` Advance 2) and `opponent.boostsInPlay` `rangeImmuneRanges` (fixing Cammy's 7 `[1,1]` Specials and Range 3+ whiffs into `Turn Punch` Boost).
  2. Waterfill Charged-Balrog cap-deficit normalization (`src/ai/layer2/strike-resolver.ts`) prevents `waterFillMinimize` from dumping leftover probability mass onto Balrog's worst/whiffing card.
  3. Layer 3 `Edge of the Dohyo` awareness (`src/ai/layer3/neutral-evaluator.ts`, `src/ai/layer2/evaluator.ts`) penalizes corner (`0`/`8`), near-corner (`1`/`7`), and 2-from-edge (`2`/`6`) positions when facing `edgePushLifeLoss > 0`.
  4. Layer 3 Juri Fuha/Exceed threat-band (`neutral-evaluator.ts`) extends Juri's max threat range to `6`, bumps `lowHpThreshold`/`effOptimalMax` when Juri holds Fuha or is Exceeded, and discourages low-HP `Store Fuha` inside lethal range.
  5. Fixed stale `chBonusPow` (`3/2` → `2/1`) and guarded Faust's `alwaysStrikes` action when `curReach.count === 0` (`neutral-evaluator.ts`).
- **Kit Adjustments (`game/cards.js`):**
  - **Balrog:** `exceedCost: 3 → 4`, `Dash Straight` `grd: 2 → 0`, `Dash Low` Boost `force: 0 → 1`, `Dash Swing Blow` `grd: 4 → 2`, `Turn Punch` Boost `force: 0 → 1` & Charged `+2 POW → +1 POW`.
  - **E. Honda:** `Neko Damashi` `arm: 2 → 1, grd: 4 → 3`, `Sumo Smash` Boost `+2 ARM → +1 ARM`.
  - **Juri Han:** `Kaisen Dankairaku` gained `Ignore Guard`, `Sakkai Fuhazan` Fuha `rangeMaxBonus: 2 → 1`, `Tensenrin` Fuha `grd: +2 → +1`.

### 3-Stage Progression (`Champion` `rollouts=64`, `72`g/fighter per stage, `0` illegal fallbacks, `0` draws)

| Fighter | Baseline WR (Avg Diff) | Phase 1+2 WR (Avg Diff) | Phase 2b WR (`72`g) | 95% Wilson CI | P1 / P2 Split | Mean Turns | Avg Life Diff |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Balrog** | `95.8%` (`+14.82`) | `75.0%` (`+8.50`) | **`70.8%`** (`51–21–0`) | `[59.5%, 80.1%]` | `66.7% / 75.0%` | `24.7` | **`+5.65`** |
| **E. Honda** | `81.9%` (`+10.57`) | `75.0%` (`+7.32`) | **`58.3%`** (`42–30–0`) | `[46.8%, 69.0%]` | `58.3% / 58.3%` | `26.1` | **`+4.29`** |
| **Juri Han** | `54.2%` (`+0.79`) | `56.9%` (`+1.47`) | **`58.3%`** (`42–30–0`) | `[46.8%, 69.0%]` | `72.2% / 44.4%` | `25.8` | **`+1.67`** |

### Key Phase 2b Matchup Shifts
- **E. Honda (`58.3%`)** landed cleanly in the healthy band with balanced seats (`58.3% / 58.3%`): `axl` (`6–0 → 3–3`), `faust` (`5–1 → 3–3`), `ramlethal` (`5–1 → 2–4`), `cammy` (`6–0 → 4–2`), `ryu/ken/potemkin/taokaka` (`3–3`).
- **Juri Han (`58.3%`)** smoothed both extremes: favored rushdown `giovanna` (`6–0 → 4–2`) and `cammy` (`5–1 → 4–2`) tightened, while `Kaisen Dankairaku` `Ignore Guard` flipped `ramlethal` (`1–5 → 5–1`) and `ky` (`2–4 → 4–2`).
- **Balrog (`70.8%`)** dropped `-25.0%` overall from baseline (`+14.82 → +5.65` life diff), with `potemkin` (`1–5`) and `zangief` (`2–4`) now winning, `axl` (`3–3`), `ky` (`4–2`), and `faust` (`5–1`) taking games, and H2H `balrog vs ehonda` even at `3–3`; low-POW rushdown (`cammy 6–0`, `taokaka 6–0`) still struggles against `Charge Punch` `+2/+3 GRD` and `Buffalo Headbutt` (`2 ARM, 4 GRD`).

**Head-to-Head (`6` games/pair):** `balrog vs ehonda` `3–3` (`-0.33`), `balrog vs juri` `4–2` (`+3.17`), `ehonda vs juri` `3–3` (`+4.00`).

---

## 10. Post-Phase-3 Verification (`234` Full-Budget `Champion` Games)

After implementing **Phase 3** per [`docs/balrog-ehonda-juri-next-fixes.md`](./balrog-ehonda-juri-next-fixes.md):
- **Balrog (`game/cards.js`):** `Charge Punch` `chargedStatBonus` `{ pow: 1, grd: 1 }` Innate / `{ pow: 2, grd: 2 }` Exceeded; `balrog_buffalo_headbutt` `arm: 2 → 1, grd: 4 → 3`; `balrog_dirty_bull` Boost `force: 1 → 2`.
- **E. Honda (`game/cards.js`):** `ehonda_neko_damashi` anti-Range-4+ `statModsVsOpponentAttack` `{ arm: 2, grd: 2 } → { arm: 1, grd: 2 }`.
- **Enemy CPU (`src/ai/layer2/strike-resolver.ts`, `src/ai/layer3/ismcts.ts`):** Added `sampleWeightedChargedIndex` so Harsanyi CFR+ and IS-MCTS rollouts weight opponent Charged Card determinizations toward `fromChargedCardStatMods` / affordable Specials (`3.0` / `1.8`) instead of `Block` / unaffordable Ultras (`0.05`).

### 4-Stage Progression (`Champion` `rollouts=64`, `72`g/fighter per stage, `0` illegal fallbacks, `0` draws)

| Fighter | Baseline WR | Phase 1+2 WR | Phase 2b WR | Phase 3 WR (`72`g) | 95% Wilson CI | P1 / P2 Split | Mean Turns | Avg Life Diff |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Balrog** | `95.8%` (`+14.82`) | `75.0%` (`+8.50`) | `70.8%` (`+5.65`) | **`69.4%`** (`50–22–0`) | `[58.0%, 78.9%]` | `69.4% / 69.4%` | `25.8` | **`+5.99`** |
| **E. Honda** | `81.9%` (`+10.57`) | `75.0%` (`+7.32`) | `58.3%` (`+4.29`) | **`70.8%`** (`51–21–0`) | `[59.5%, 80.1%]` | `75.0% / 66.7%` | `26.7` | **`+5.86`** |
| **Juri Han** | `54.2%` (`+0.79`) | `56.9%` (`+1.47`) | `58.3%` (`+1.67`) | **`58.3%`** (`42–30–0`) | `[46.8%, 69.0%]` | `72.2% / 44.4%` | `25.8` | **`+1.67`** |

### Key Phase 3 Observations
- **Balrog (`69.4%`):** `taokaka` (`6–0 → 3–3`), `ken` (`5–1 → 2–4`), `potemkin` (`3–3`), `ramlethal` (`3–3`), and `faust` (`4–2`) all improved, and H2H flipped (`balrog vs ehonda` `0–6`, `balrog vs juri` `1–5`), while `cammy` (`6–0`) and `axl` (`6–0`) remain `6–0`.
- **E. Honda (`70.8%`):** `runs=3` variance + `Bathhouse Hospitality` (`0F` +2G/+2 Life) + `Edge of the Dohyo` (`2` Life Loss) pushed E. Honda back to `70.8%` (`guile 6–0`, `axl 6–0`, `taokaka/faust/ramlethal 5–1`), confirming `Bathhouse Hospitality` (`max: 2 → 1`) and/or `Edge of the Dohyo` (`2 → 1` Life Loss) are needed to keep him consistently inside `45%–55%`.
- **Juri Han (`58.3%`):** Unchanged at `58.3%` (`+1.67` avg life diff) and `5–1` vs Balrog H2H.

**Head-to-Head (`6` games/pair):** `balrog vs ehonda` `0–6` (`-5.17`), `balrog vs juri` `1–5` (`-4.17`), `ehonda vs juri` `5–1` (`+9.67`).

### Why E. Honda Jumped from `58.3%` (Phase 2b) to `70.8%` (Phase 3)
Because `scripts/benchmark-ai.mjs` uses deterministic fixed seeds (`baseSeed = 10000`), every E. Honda matchup without printed Range `4+` attacks stayed **100% identical** (`giovanna 4–2`, `ken 3–3`, `potemkin 3–3`, `zangief 4–2`, `cammy 4–2`, `ky 4–2`, `guile 6–0`), and all 72 Juri games repeated identically. Only matchups with printed Range `4+` attacks (where `ehonda_neko_damashi` changed from `+2 ARM` → `+1 ARM`) diverged: `axl` (`3–3 → 6–0`), `ramlethal` (`2–4 → 5–1`), `taokaka` (`3–3 → 5–1`), `faust` (`3–3 → 5–1`), and `ryu` (`3–3 → 2–4`).
1. **Small-sample (`72`g) variance around a `~64.6%` true WR (primary driver):** Phase 2b (`42/72 = 58.3%`, CI `[46.8%, 69.0%]`) and Phase 3 (`51/72 = 70.8%`, CI `[59.5%, 80.1%]`) have heavily overlapping 95% Wilson CIs (`z ≈ 1.57`, `p ≈ 0.12`). A 1-HP difference on an early `Neko Damashi` exchange flips leaf equity and IS-MCTS action choices, producing fresh deterministic trajectories on those seeds. Pooling both runs (`93/144 = 64.6%`, CI `[56.5%, 71.9%]`) shows E. Honda's true post-Phase-2b/3 WR is still **`~65%`**.
2. **CFR+ behavioral shift away from passive tanking:** With `+1 ARM` instead of `+2 ARM`, `Neko Damashi` is slightly less attractive as a zero-damage tanking play in Layer 2 CFR+, nudging Honda into more proactive `Sumo Headbutt` (`Close 3, Push 2`), `Sumo Smash` (`Advance 2, 7 POW`), and `Salt Throw` lines that snowball harder into `Edge of the Dohyo` and `Bathhouse Hospitality`.
3. **Next Verification:** Test future E. Honda adjustments (`Bathhouse Hospitality` `max: 2 → 1` and/or `Edge of the Dohyo` `2 → 1` Life Loss) at `runs=5` (`120` games/fighter) for tighter CIs.

---

## 11. Post-Phase-4 Verification (`360` Full-Budget `Champion` Games, `runs=5`, No H2H)

After applying **Phase 4**:
- **Balrog (`game/cards.js`, `game/engine.js`, `game/preview.js`):** Restricted `Charge Punch` `chargedStatBonus` (`+1/+1` Innate, `+2/+2` Exceeded) to **Specials and Ultras only** (`Normals` receive `+0/+0`), lowered `chooseDefaultChargeCard` Normal score (`+1.0 → -2.0`), trimmed `balrog_turn_punch` (`grd: 4 → 2`, `rangeImmuneRanges: [4..8]` on Strike & Boost), `balrog_dash_straight` (`Before: Close 3 → 2`), and `balrog_crazy_buffalo` (`Before: Close 4 → 3`, `grd: 4 → 2`).
- **E. Honda (`game/cards.js`):** Capped `ehonda_the_final_bout` Boost (*Bathhouse Hospitality*) `optionalForceSpend.max: 2 → 1`, removed `After: Gain Advantage` vs. Range `4+` and trimmed `After: Close 2 → 1` on `ehonda_neko_damashi`, trimmed `ehonda_sumo_headbutt` (`Before: Close 3 → 2`), and trimmed `ehonda_sumo_smash` (`pow: 5 → 4`) while preserving `Edge of the Dohyo` at `2` **Life Loss**.
- **Juri Han (`game/cards.js`):** Raised `juri_sakkai_fuhazan` `gaugeCost: 2 → 3` (leaving `juri_kaisen_dankairaku` `Ignore Guard` intact).
- **Enemy CPU (`src/ai/layer2/strike-resolver.ts`, `src/ai/calibration/features.ts`):** Lowered `sampleWeightedChargedIndex` Normal prior (`0.5 → 0.15`), and removed `card.type !== 'normal'` from Exceeded Taokaka's `Before: Advance 2` reach check in `canCardReachAtDist`.
- **Benchmark (`scripts/benchmark-ai.mjs`):** Added `--no-h2h` and ran `runs=5` (`120` games/fighter = `360` total games, `rollouts=64`, `workers=4`, `0` H2H, `0` illegal fallbacks, `0` draws, completed in `1184.34s`).

### 5-Stage Progression (`Champion` `rollouts=64`)

| Fighter | Baseline WR | Phase 1+2 WR | Phase 2b WR | Phase 3 WR | Phase 4 WR (`120`g) | 95% Wilson CI | P1 / P2 Split | Mean Turns | Avg Life Diff |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Balrog** | `95.8%` | `75.0%` | `70.8%` | `69.4%` | **`59.2%`** (`71–49–0`) | `[50.2%, 67.5%]` | `50.0% / 68.3%` | `26.3` | **`+1.96`** |
| **E. Honda** | `81.9%` | `75.0%` | `58.3%` | `70.8%` | **`64.2%`** (`77–43–0`) | `[55.3%, 72.2%]` | `58.3% / 70.0%` | `27.2` | **`+4.01`** |
| **Juri Han** | `54.2%` | `56.9%` | `58.3%` | `58.3%` | **`50.8%`** (`61–59–0`) | `[42.0%, 59.6%]` | `53.3% / 48.3%` | `29.6` | **`+0.84`** |

### Phase 4 Per-Matchup Breakdown (`10` Games / Opponent, `runs=5`, No H2H)

| Opponent | Archetype | Balrog (`10`g) | E. Honda (`10`g) | Juri (`10`g) |
| :--- | :--- | :---: | :---: | :---: |
| `ryu` | All-Rounder | `3–7` | `5–5` | `1–9` |
| `ky` | Footsies | `7–3` | `8–2` | `6–4` |
| `giovanna` | Rushdown | `8–2` | `6–4` | `9–1` |
| `ken` | Rushdown | `4–6` | `3–7` | `4–6` |
| `potemkin` | Grappler | `5–5` | `7–3` | `5–5` |
| `zangief` | Grappler | `8–2` | `6–4` | `5–5` |
| `guile` | Zoner | `6–4` | `5–5` | `6–4` |
| `axl` | Zoner Cousin | `4–6` | `5–5` | `4–6` |
| `cammy` | Cross-Up | `6–4` | `7–3` | `6–4` |
| `taokaka` | Mobility | `7–3` | `9–1` | `7–3` |
| `faust` | High-Value | `4–6` | `9–1` | `5–5` |
| `ramlethal` | Counterplay | `9–1` | `7–3` | `3–7` |
| **Total** | **12 Fighters** | **`71–49` (`59.2%`)** | **`77–43` (`64.2%`)** | **`61–59` (`50.8%`)** |

### Phase 4 Verdict
- **Zero `10–0` / `0–10` outliers** across all `36` fighter-vs-opponent pairs, `0` illegal fallbacks, and `0` draws.
- **Juri Han (`50.8%`, `+0.84` avg life diff, `53.3% / 48.3%` P1/P2)** is right in the center of the `45%–55%` target band (`taokaka 6–0 → 7–3`, `cammy 4–2 → 6–4`, though `ryu 1–9`, `giovanna 9–1`, and `ramlethal 3–7` remain on the wider side).
- **Balrog (`59.2%`, `+1.96` avg life diff)** dropped `-36.6%` from his `95.8%` baseline and `-12.86` in avg life diff; previously `6–0` `axl` flipped to `4–6` and `cammy` tightened to `6–4` (`ramlethal 9–1` is the widest remaining outlier).
- **E. Honda (`64.2%`, `+4.01` avg life diff)** broke both `6–0` zoner locks (`guile 5–5`, `axl 5–5`), but `9–1` vs. `taokaka` and `faust` plus `Edge of the Dohyo` (`2` **Life Loss**) still keep his overall WR above `55%` (consistent with the pooled Phase 2b/3 `64.6%` estimate; `Edge of the Dohyo` `2 → 1` **Life Loss** or `Oicho Throw` / `Sumo Smash` trims remain the cleanest Phase 5 lever if targeting `≤ 55%`).

---

## 12. Post-Phase-5 Verification (`240` Full-Budget `Champion` Games, Balrog & E. Honda Only, `runs=5`, No H2H)

After applying **Phase 5** (card trims + Balrog windup **Enemy CPU** counterplay; **Juri Han** finalized at Phase 4 `50.8%` and excluded from re-testing):
- **Balrog (`game/cards.js`):** `balrog_dash_swing_blow` `pow: 5 → 4`; `balrog_buffalo_headbutt` `pow: 5 → 4`.
- **E. Honda (`game/cards.js`):** `ehonda_sumo_smash` `arm: 2 → 1`; `ehonda_hundred_hand_slap` `spd: 5 → 4`; `ehonda_ultimate_killer_head_ram` Boost (*Sumo Spirit*) `force: 1 → 2`.
- **Enemy CPU & Charge Picker (`src/ai/`):**
  - Unified range-conditioned Charged Card prior (`getChargedCardPriorWeight` in `src/ai/layer2/strike-resolver.ts`, using exported `getCardBeforeMoveAmount` from `src/ai/calibration/features.ts`) across Harsanyi CFR+, Water-Filling cap weighting, and IS-MCTS rollouts (`src/ai/layer3/ismcts.ts`).
  - Neutral "strand & force-whiff" spacing bonuses at `Range 4–5` against `opp.chargedCard` (`src/ai/layer3/neutral-evaluator.ts`).
  - Fixed Balrog's Charge picker (`src/ai/layer3/force-pruner.ts`) to prefer Specials/Ultras over Normals (`+2.2 / +3.5` vs. `-1.5`).
- **Benchmark (`scripts/benchmark-ai.mjs`):** `node scripts/benchmark-ai.mjs --mode=balance --fighters=balrog,ehonda --runs=5 --rollouts=64 --workers=4 --no-h2h` (`240` games, `0` H2H, `0` illegal fallbacks, `0` draws, completed in `753.49s`).

### Final Progression (`Champion` `rollouts=64`)

| Fighter | Baseline WR | Phase 4 WR (`120`g) | Phase 5 WR (`120`g) | 95% Wilson CI | P1 / P2 Split | Mean Turns | Avg Life Diff | Verdict |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Balrog** | `95.8%` | `59.2%` | **`52.5%`** (`63–57–0`) | `[43.6%, 61.2%]` | `48.3% / 56.7%` | `27.4` | **`-0.07`** | **On-Target (`45%–55%`).** Every MU in `2–8` to `7–3`. |
| **E. Honda** | `81.9%` | `64.2%` | **`50.8%`** (`61–59–0`) | `[42.0%, 59.6%]` | `51.7% / 50.0%` | `26.1` | **`+1.13`** | **On-Target (`45%–55%`).** Every MU in `2–8` to `8–2`; `Edge` preserved at `2`. |
| **Juri Han** | `54.2%` | **`50.8%`** (`61–59–0`) | *(finalized Ph. 4)* | `[42.0%, 59.6%]` | `53.3% / 48.3%` | `29.6` | **`+0.84`** | **On-Target (`45%–55%`).** |

### Phase 5 Per-Matchup Breakdown (`10` Games / Opponent, `runs=5`, No H2H)

| Opponent | Archetype | Balrog (`10`g) | E. Honda (`10`g) |
| :--- | :--- | :---: | :---: |
| `ryu` | All-Rounder | `5–5` | `4–6` |
| `ky` | Footsies | `5–5` | `7–3` |
| `giovanna` | Rushdown | `6–4` | `5–5` |
| `ken` | Rushdown | `5–5` | `3–7` |
| `potemkin` | Grappler | `4–6` | `6–4` |
| `zangief` | Grappler | `6–4` | `8–2` |
| `guile` | Zoner | `7–3` | `4–6` |
| `axl` | Zoner Cousin | `6–4` | `2–8` |
| `cammy` | Cross-Up | `2–8` | `5–5` |
| `taokaka` | Mobility | `7–3` | `6–4` |
| `faust` | High-Value | `6–4` | `7–3` |
| `ramlethal` | Counterplay | `4–6` | `4–6` |
| **Total** | **12 Fighters** | **`63–57` (`52.5%`)** | **`61–59` (`50.8%`)** |

### Final Verdict
All three fighters now sit squarely inside the **`45%–55%`** target band (`52.5%` Balrog, `50.8%` E. Honda, `50.8%` Juri Han) with `0` illegal fallbacks, `0` draws, near-zero average life differentials (`-0.07`, `+1.13`, `+0.84`), and zero `9–1` or `10–0` outliers for Balrog or E. Honda.
