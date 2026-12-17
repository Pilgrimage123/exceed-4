# Blanka & Dhalsim Balance & Enemy CPU Attribution Audit

**Date:** 2026-12-14  
**Scope:** Diagnostic study of **Blanka** and **Dhalsim** under the **Modern Planner** at `Champion` **Difficulty Tier**, separating **Enemy CPU Blind Spots**, **Rules Oracle Bugs**, and **Kit / Mechanic Design Defects**. No card, engine, or planner code was modified during this audit.

---

## 1. Executive Summary

Across **250** full-budget `Champion` vs. `Champion` games (`120` Blanka gauntlet games, `120` Dhalsim gauntlet games, `10` direct Blanka vs. Dhalsim games; `0` illegal fallbacks, `0` turn-cap draws, `0` deck-outs):

| Fighter | Record (W–L–D) | Win Rate | 95% Wilson CI | P1 / P2 Split | Mean Turns | Avg Life Diff | Verdict |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Blanka** | `53–67–0` | **44.2%** | `[35.6%, 53.1%]` | `41.7% / 46.7%` | `29.5` | `+0.30` | **Borderline / AI-depressed.** Near target `45%–55%` band with positive life differential, but severely dragged down by **Enemy CPU** misuse of *Surprise Hop* (`77.7%` non-cross-up whiffs) and *Overcharge* (`3` Boosts in `120` games). |
| **Dhalsim** | `33–87–0` | **27.5%** | `[20.3%, 36.1%]` | `26.7% / 28.3%` | `32.7` | `-4.08` | **Severely Underperforming (`< 35%`).** Compounded by **both** major **Enemy CPU** blind spots (*Yoga Meditation* / *Yoga Illusion* ignored) **and** genuine **Kit Design** fragility (`44.3%` non-Block Normal whiff rate from `+1~1` Range). |
| **Blanka vs. Dhalsim** | `7–3–0` (Blanka) | **70.0%** (Blanka) | `[39.7%, 89.2%]` | — | `28.1` | — | Blanka's cross-ups and close-range pressure exploit Dhalsim's Range-1 blindspot. |

### Top-Line Attribution Verdict
1. **Blanka's `44.2%` WR is primarily an Enemy CPU Blind Spot problem, not a weak kit.** When Blanka's kit connects, he maintains a `+0.30` average life differential even in a `53–67` sample, crushes Range-1 brawlers/rushdown (`8–2` vs. Giovanna, `8–2` vs. Potemkin), and closes games cleanly. Fixing the **Modern Planner**'s *Surprise Hop* cross-up modeling, *Lightning Beast* `Move + Strike` scoring, and *Overcharge* valuation is expected to push Blanka squarely into or above the `45%–55%` band before any card buffs are considered.
2. **Dhalsim's `27.5%` WR is a dual-cause failure (Enemy CPU Blind Spots + Kit Design Fragility).** The **Modern Planner** virtually ignores Dhalsim's signature 0-Force *Yoga Meditation* (`22` uses in `120` games) and *Yoga Illusion* (`9` uses in `120` games) while burning his Ultras as passive boosts (`96` *Yoga Inferno* boosts vs. `22` Strikes; `107` *Yoga Catastrophe* boosts vs. `36` Strikes). However, even with perfect AI, Dhalsim suffers a **structural Normal-suite deadzone**: shifting all 16 Normals by `+1~1` Range creates `207` Range-1 Normal whiffs (`44.3%` whiff rate across non-Block Normals, `72.3%` on *Assault*, `70.7%` on *Focus*) that leaves him unable to contest midrange/rushdown kits (`0–10` vs. Ky, `2–8` vs. Ryu, Ken, Potemkin, Ramlethal, Cammy).
3. **Zero Rules Oracle Bugs found.** Both kits in [cards.js](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/game/cards.js) and [engine.js](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/game/engine.js) match [blanka-character-design.md](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/docs/blanka-character-design.md) and [dhalsim-character-design.md](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/docs/dhalsim-character-design.md) 1:1.

---

## 2. Methodology & Stratified Gauntlet

### Test Configuration
- **Planner & Difficulty Tier:** **Modern Planner** at `Champion` **Difficulty Tier** (`Character Persona` bias = `0.0`) for both `p1` and `p2`, using full search budgets (`rollouts: 64`, `rootStrikeSamples: 24`, `rootStrikeIterations: 80`, `maxTurns: 100`).
- **Stratified 12-Fighter Gauntlet:**
  - *All-Rounder / Footsies:* `ryu`, `ky`
  - *Rushdown:* `giovanna`, `ken`
  - *Grappler / Armored Brawler:* `potemkin`, `zangief`
  - *Zoner / Long-Range Cousins:* `guile`, `axl`
  - *Cross-Up / Mobility Cousins:* `cammy`, `taokaka`
  - *High-Value / Counterplay:* `faust`, `ramlethal`
- **Sample Size:** `5` seeds × `2` seats (`P1` and `P2`) = `10` games per matchup (`120` gauntlet games per fighter + `10` head-to-head games = `250` total).
- **Reproduction Command:**
  ```bash
  node scripts/benchmark-ai.mjs --mode=balance --fighters=blanka,dhalsim --runs=5 --rollouts=64
  ```

### Three-Bucket Attribution Rubric
Every observed anomaly is classified into one of three buckets:
1. **Enemy CPU Blind Spot:** A legal, high-EV mechanic is ungenerated, pruned, or mis-scored by the **Modern Planner** (`src/ai/`).
2. **Rules Oracle Bug:** `game/engine.js` or `game/cards.js` diverges from the character design doc.
3. **Kit / Mechanic Design Defect:** Card math, deadzones, costs, or triggers produce dead cards, degenerate loops, or severe polarity even when played competently.

---

## 3. Quantitative Matchup Results

### Per-Matchup Breakdown

| Opponent | Archetype | Blanka W–L (WR) | Dhalsim W–L (WR) | Notes |
| :--- | :--- | :---: | :---: | :--- |
| `ryu` | All-Rounder | `4–6` (`40%`) | `2–8` (`20%`) | Ryu's clean Range 1–3 Normals & *Hadoken* punish Dhalsim's Range-1 blindspot. |
| `ky` | Footsies | `2–8` (`20%`) | `0–10` (`0%`) | Ky's Cancel spacing & Range-2 speed spikes shut down both kits (`0–10` vs. Dhalsim). |
| `giovanna` | Rushdown | `8–2` (`80%`) | `5–5` (`50%`) | Blanka's Range-1 **Life Loss** (*Lightning Beast* / *Electric Thunder*) farms Gio's Range-1 rushdown. |
| `ken` | Rushdown | `1–9` (`10%`) | `2–8` (`20%`) | Ken's `Close 1, draw 1` Action & Range-1/2 pressure exploit wasted *Surprise Hop* turns & Dhalsim's deadzone. |
| `potemkin` | Grappler | `8–2` (`80%`) | `2–8` (`20%`) | Blanka's *Wild Fang* (`Ignore Guard`) & Range-1 **Life Loss** beat Potemkin; Dhalsim gets cornered & crushed once Potemkin closes. |
| `zangief` | Grappler | `4–6` (`40%`) | `5–5` (`50%`) | Zangief's Range-1 Criticals punish Blanka's `0`-Armor kit; Dhalsim keeps Zangief out better than Potemkin. |
| `guile` | Zoner | `4–6` (`40%`) | `4–6` (`40%`) | Guile's `Change Cards` economy edges out both fighters slightly. |
| `axl` | Zoner Cousin | `4–6` (`40%`) | `3–7` (`30%`) | Axl's Range 3+ pressure out-trades Dhalsim in the long-range mirror. |
| `cammy` | Cross-Up Cousin | `3–7` (`30%`) | `2–8` (`20%`) | Cammy's range-immunity & cross-up Specials out-race Blanka and trap Dhalsim at Range 1. |
| `taokaka` | Mobility Cousin | `6–4` (`60%`) | `3–7` (`30%`) | Blanka out-scrambles Taokaka's mandatory lunges; Taokaka dives inside Dhalsim's deadzone. |
| `faust` | High-Value | `5–5` (`50%`) | `3–7` (`30%`) | Blanka trades evenly; Faust's free Action-Strike tempo overwhelms Dhalsim. |
| `ramlethal` | Counterplay | `4–6` (`40%`) | `2–8` (`20%`) | Ramlethal's `+1` Range & corner push-bonuses punish Dhalsim's lack of Range-1 answers. |
| **Gauntlet Total** | **12 Fighters** | **`53–67` (`44.2%`)** | **`33–87` (`27.5%`)** | **All `240` gauntlet games ended by KO (`0` draws, `0` illegal fallbacks).** |

---

## 4. Blanka Deep Dive

### 4.1 Card & Mechanic Telemetry (`120` Gauntlet Games)

| Card / Mechanic | Strikes | Hits (Hit %) | Whiffs | Boosts | Criticals | Key Observation |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `blanka_rolling_attack` | `47` | `46` (`97.9%`) | `1` | `6` | `23` | Hyper-reliable hit rate; *Coward Crouch* Boost rarely used (`6`). |
| `blanka_electric_thunder` | `61` | `29` (`47.5%`) | `32` | `49` | `9` | High whiff rate (Range `1` only, Speed `4`), but strong Boost (`49`) & `60` **Life Loss**. |
| `blanka_vertical_roll` | `77` | `51` (`66.2%`) | `26` | `18` | `34` | Solid all-around Special. |
| `blanka_wild_fang` | `96` | `77` (`80.2%`) | `19` | **`3`** | `48` | Workhorse (`Ignore Guard`, `70×` 2-Force spends), but **Overcharge Boost almost never played (`3`)**. |
| `blanka_amazon_river_run` | `69` | `56` (`81.2%`) | `13` | `15` | `22` | Strong anti-zoner Special (`Close 2`, `Advantage`). |
| `blanka_ground_shave_rolling` | `21` | `20` (`95.2%`) | `1` | **`106`** | `0` | *Primal Roar* (`0F: +2 POW, +1 SPD`) heavily spammed as a Boost (`106` vs. `21` Strikes). |
| `blanka_shout_of_earth` | `34` | `22` (`64.7%`) | `12` | `57` | `0` | Balanced Strike/Boost split. |
| **Normals (all 8)** | `590` | `350` (`59.3%`) | `240` | `239` | `0` | `82` of `240` whiffs are `gg_block` (`0` hits by design); non-Block Normal hit rate is `68.9%`. |

**Kit-Specific Telemetry:**
- **Surprise Hop:** **`287` uses**, of which only **`64` (`22.3%`)** crossed up into a Strike (`223` uses paid `1` Force just to advance `1–2` spaces and pass the turn!).
- **Exceed (`Lightning Beast`):** Exceeded in `57/120` games (`47.5%`, avg turn `17.9`).
- **Life Loss Dealt:** **`172` total** (`1.43/game`): `110` from *Lightning Beast*, `60` from *Electric Thunder*, **`2`** from *Overcharge* (`Static Charge` triggered `13` times).
- **Wild Fang Force Spends:** `0F`: `0`, `1F`: `12`, `2F`: `70` (Layer 2 yield policy handles this well).

### 4.2 Bucket 1 — Enemy CPU Blind Spots (Blanka)
1. **Surprise Hop Mis-modeled as Pure Closing (`game/cards.js:6180` + `src/ai/layer3/neutral-evaluator.ts:591-600`):**
   - `CHARACTERS.blanka.action.planning` sets `{ base: 0.25, closes: 2 }`.
   - In `scoreNeutralActionQuick`, `planning.closes` computes `postDist = Math.max(1, dist - planning.closes)` and gives a Strike-action bonus whenever `postReach.count > 0`. It **never checks whether `Advance steps` actually crosses `opp.pos`**! As a result, the **Modern Planner** clicks *Surprise Hop* from Range 3–4 expecting a Strike, advances `2` spaces to Range 1–2 without crossing up, wastes `1` Force, and hands the turn to the opponent (`77.7%` non-cross-up rate across `287` uses!).
2. **Overcharge (`blanka_wild_fang` Boost) Blind Spot (`src/ai/calibration/features.ts:40-67`):**
   - *Overcharge* (`1 Force | Continuous: +1 POW; end of Strike at Range 1~2 -> opp loses 2 Life`) implements its **Life Loss** via `boost.onEndOfStrike`.
   - `scoreContinuousBoostCard` only scores `statMods`, `stunImmune`, `ignoreArmor`, `ignoreGuard`, `rangeMaxBonus`, `onHit`, etc., and **completely ignores `onEndOfStrike`**. It scores *Overcharge* at `0.45`, so the AI plays it only `3` times in `120` games (`2` total **Life Loss**).
3. **Lightning Beast `Move + Strike` Under-scored in Rollouts (`src/ai/layer3/neutral-evaluator.ts:514-539`):**
   - While `enumerateCanonicalNeutralMacros` (`force-pruner.ts:646-668`) correctly generates `move:<space>+strike`, `scoreNeutralActionQuick` has **no `followUpStrike` bonus** for `move` actions and still applies `-1.55` for entering `oppBand.optimalMax` (line 531) even when Blanka immediately Strikes instead of passing!

### 4.3 Bucket 2 — Rules Oracle Check (Blanka)
- **No bugs found.** All 7 Specials/Ultras, *Surprise Hop*, *Lightning Beast*, and *Wild Fang* match [blanka-character-design.md](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/docs/blanka-character-design.md) and pass all tests in `tests/blanka-dhalsim.test.ts`.

### 4.4 Bucket 3 — Kit / Mechanic Design Defects (Blanka)
1. **Primal Roar (`blanka_ground_shave_rolling` Boost) vs. Ultra Strike Skew:**
   - `0 Force | Continuous: +2 POW, +1 SPD` is so universally strong that the AI boosts *Ground Shave Rolling* **`106` times** and Strikes with it only **`21` times** (`5:1` Boost-to-Strike ratio). Worth monitoring once *Surprise Hop* and *Overcharge* AI fixes land, though `0F` Ultra boosts being high-priority is common in Exceed.
2. **Electric Thunder Whiff Rate (`52.5%`):**
   - At Range `1` only and Speed `4` with no `Before` movement, *Electric Thunder* whiffs over half the time when played proactively; its main value is reactive Range-1 deterrence (`60` **Life Loss**) and *Static Charge*. Not broken, but contributes to his polarity against midrange spacers (`ky`, `ken`).

---

## 5. Dhalsim Deep Dive

### 5.1 Card & Mechanic Telemetry (`120` Gauntlet Games)

| Card / Mechanic | Strikes | Hits (Hit %) | Whiffs | Boosts | Criticals | Key Observation |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `dhalsim_yoga_fire` | `91` | `72` (`79.1%`) | `19` | **`22`** | `61` | Good projectile, but **0-Force *Yoga Meditation* Boost barely played (`22`)**. |
| `dhalsim_yoga_flame` | `67` | `46` (`68.7%`) | `21` | `65` | `47` | Solid close-range answer & *Breath of Agni* Boost. |
| `dhalsim_yoga_blast` | `116` | `94` (`81.0%`) | `22` | `23` | `71` | Reliable workhorse; *Agni's Discipline* Boost played `23` times. |
| `dhalsim_yoga_mummy` | `92` | `91` (`98.9%`) | `1` | `19` | `51` | `Before: Close 2` makes it nearly unwhiffable (`98.9%` hit). |
| `dhalsim_yoga_teleport` | `95` | `92` (`96.8%`) | `3` | **`9`** | `77` | Best Strike (`96.8%` hit), but ***Yoga Illusion* Boost almost ignored (`9`)**. |
| `dhalsim_yoga_inferno` | `22` | `21` (`95.5%`) | `1` | **`96`** | `9` | `4.4:1` Boost-to-Strike ratio (*Spirit of Agni* `0F: +3 POW, Ignore Armor`). |
| `dhalsim_yoga_catastrophe` | `36` | `23` (`63.9%`) | `13` | **`107`** | `6` | `3.0:1` Boost-to-Strike ratio (*Yoga Sunburst* `+2 POW, +1 RNG, Stun Immunity`). |
| `assault` (Normal) | `47` | `13` (`27.7%`) | **`34`** | `34` | `10` | **72.3% whiff rate** (only hits from exact Range `4`). |
| `gg_focus` (Normal) | `92` | `27` (`29.3%`) | **`65`** | `13` | `13` | **70.7% whiff rate** (Range `2~3` deadzone at Range `1`). |
| `spike` (Normal) | `52` | `20` (`38.5%`) | **`32`** | `36` | `13` | **61.5% whiff rate** (Range `3~4` deadzone at Range `1–2`). |
| `gg_dive` (Normal) | `53` | `30` (`56.6%`) | **`23`** | `30` | `6` | **43.4% whiff rate** (only hits from exact Range `2` or `5`). |
| `gg_sweep` / `gg_grasp` / `gg_cross` | `293` | `209` (`71.3%`) | `84` | `130` | `27` | Core playable Normals, still `28.7%` whiff rate. |
| `gg_block` (Normal) | `121` | `0` (`0.0%`) | `121` | `8` | `14` | Used `121` times to survive Range 1. |

**Kit-Specific Telemetry:**
- **Range-1 Deadzone:** `401` Range-1 Strike activations across `120` games; **`207` Range-1 Normal whiffs (`1.73/game`)**.
- **Non-Block Normal Whiff Rate:** `238` whiffs out of `537` non-Block Normal Strikes (**`44.3%`**).
- **Exceed (`Yoga Enlightenment`):** Exceeded in `68/120` games (`56.7%`, avg turn `18.9`). High Critical counts (`77` on *Yoga Teleport*, `71` on *Yoga Blast*, `61` on *Yoga Fire*) reflect automatic free Range 3+ Criticals.

### 5.2 Bucket 1 — Enemy CPU Blind Spots (Dhalsim)
1. **Yoga Meditation (`deck_arrange`) Scored as `0.0` (`src/ai/calibration/features.ts:282-325` + `src/ai/layer3/force-pruner.ts:55-89`):**
   - `getBoostEffectSummary` only inspects `b.draw`, `b.nowDraw`, `b.gainGauge`, and `b.resolve(...)`. Because *Yoga Meditation* uses `choice: { kind: 'deck_arrange', count: 3, pickToHand: 1 }` and `afterArrange: { gaugeTopIfRangeAtLeast: 4 }`, `getBoostEffectSummary` returns `{ draw: 0, gainGauge: 0 }`.
   - `estimateQuickBoostValue` therefore scores this **0-Force draw-1 + top-3 deck filter + conditional +1 Gauge** Boost at **`0.0`**, so Dhalsim plays it only `22` times in `120` games (`0.18/game`)!
2. **Yoga Illusion (`teleport_space`) Escape Unmodeled (`src/ai/layer3/neutral-evaluator.ts:421` + `src/ai/calibration/features.ts:282`):**
   - `applyBoostDistDelta` and `getBoostEffectSummary` do not model `teleport_space`. When Dhalsim is trapped at Range 1, the rollout evaluator does not see that *Yoga Illusion* (`2 Force | Place up to 3 + Extra Turn`) immediately escapes Range 1 into Range 2–4 while keeping the turn (`9` uses in `120` games).
3. **Public Threat Band Assumes Normals Threaten Range 1 (`src/ai/layer3/neutral-evaluator.ts:56`):**
   - `getPublicOptimalThreatBand` assumes every fighter threatens Range 1–3 via Normals, ignoring `normalsRangeMinBonus` (`+1`).

### 5.3 Bucket 2 — Rules Oracle Check (Dhalsim)
- **No bugs found.** All 7 Specials/Ultras, *Mysteries of Yoga*, *Yoga Enlightenment*, `deck_arrange`, and `teleport_space` match [dhalsim-character-design.md](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/docs/dhalsim-character-design.md) and pass `tests/blanka-dhalsim.test.ts`.

### 5.4 Bucket 3 — Kit / Mechanic Design Defects (Dhalsim)
1. **Severe `+1~1` Normal Range Deadzone (`44.3%` Non-Block Normal Whiff Rate):**
   - Compare Dhalsim to **Axl Low** (his closest mechanical cousin, `+0~2 RNG, -1 SPD` on Normals): Axl keeps Range `1`–`2` coverage on *Grasp* (`1~3`), *Cross* (`1~4`), *Sweep* (`1~5`), and *Focus* (`1~4`) — wait: Axl's *normalsRangeMinBonus* is `0` (`+0~2 RNG`), whereas Dhalsim's is `+1~1 RNG`!
   - By shifting **minimum** Normal range by `+1`, Dhalsim loses **every single Normal at Range 1** except *Block* (`alwaysMiss`), turns *Assault* (`Range 2`, `Close 2`) into an exact-Range-4-only card (`72.3%` whiff), and turns *Focus* (`Range 2~3`, `70.7%` whiff) and *Spike* (`Range 3~4`, `61.5%` whiff) into frequent bricks.
   - Because `16` of his `30` cards are Normals, **over half his deck cannot hit at Range 1**, and his only Range-1 Specials (*Yoga Flame* Speed `3`, *Yoga Blast* Speed `3`, *Yoga Teleport* Speed `5` / Power `2`, *Yoga Mummy* Speed `5` / Power `3` with `Close 2` which doesn't escape Range 1) lack a fast, high-Guard defensive reversal or reliable Range-1 pushback.
2. **Exceed (`Yoga Enlightenment`) Does Not Help When Trapped at Range 1–2:**
   - Free Criticals are gated on `Range >= 3` (`freeCriticalMinRange: 3`). Against rushdown/footsies opponents (`ky` `0–10`, `ryu` `2–8`, `ken` `2–8`, `cammy` `2–8`) who stay at Range 1–2, Dhalsim's Exceed passive is effectively **blanked** for most of the match.

---

## 6. Prioritized Action Plan

> **Rule:** Land and benchmark **Phase 1 (Enemy CPU fixes)** *before* making any Phase 2 card/kit balance changes, so we measure true kit strength without AI self-sabotage.

### Phase 1 — Enemy CPU Fixes (`src/ai/`) — Do First
1. **Fix Blanka *Surprise Hop* modeling** (`game/cards.js` + `src/ai/layer3/neutral-evaluator.ts`):
   - Replace `planning: { closes: 2 }` with a cross-up-aware check (`postDist` and `triggersStrike` only when `Advance steps` actually crosses `opp.pos`), so Blanka stops burning `1` Force to advance into Range 1–2 without crossing up (`77.7%` waste today).
2. **Score `onEndOfStrike` Continuous Boosts** (`src/ai/calibration/features.ts`):
   - Teach `scoreContinuousBoostCard` to value `b.onEndOfStrike` (e.g., Blanka's *Overcharge* `+1 POW` + `2 Life Loss` at Range 1–2).
3. **Add `followUpStrike` rollout bonus for `Move + Strike`** (`src/ai/layer3/neutral-evaluator.ts`):
   - Reward `macro.payload.followUpStrike` on `move` actions and suppress the `oppBand.optimalMax` pass-turn penalty when `followUpStrike` is true.
4. **Model `deck_arrange` and `teleport_space` in `getBoostEffectSummary` & `applyBoostDistDelta`** (`src/ai/calibration/features.ts`, `src/ai/layer3/neutral-evaluator.ts`):
   - Credit `choice.kind === 'deck_arrange'` with `draw += choice.pickToHand || 0` plus deck-filtering equity and `afterArrange.gaugeTopIfRangeAtLeast` when in range (fixes *Yoga Meditation* & *Agni's Discipline* scoring `0.0`).
   - Model `teleport_space` in `applyBoostDistDelta` using `handRangeFitAtDist` so *Yoga Illusion* is recognized as a Range-1 escape + extra turn.
5. **Re-run `node scripts/benchmark-ai.mjs --mode=balance --fighters=blanka,dhalsim --runs=5 --rollouts=64`** and measure the post-fix win rates.

### Phase 2 — Candidate Kit / Balance Adjustments (`game/cards.js`) — Evaluate Only After Phase 1
- **Blanka:** Likely **no buffs needed** once Phase 1 lands (already `44.2%` WR with `+0.30` life diff despite `223` wasted *Surprise Hop* turns). Monitor *Primal Roar* (`0F: +2 POW, +1 SPD`) boost spam if Blanka overshoots `55%+`.
- **Dhalsim:** If Dhalsim remains `< 40%` after Phase 1 *Yoga Meditation* and *Yoga Illusion* AI fixes:
  1. **Reduce Range-1 Normal bricking** — e.g., change *Mysteries of Yoga* from `+1~1 RNG` to **`+0~1 RNG`** on Normals (matching Axl's reach without deleting Range 1, or keeping `+1~1` only on non-`Close`/`Advance` Normals), OR give *Yoga Flame* / *Yoga Blast* stronger Range-1 defensive Guard (`+1 GRD` or Speed `4` on *Yoga Flame*) so Range 1 is a weakness rather than an instant `0–10` checkmate.
  2. **Lower `freeCriticalMinRange` from `3` to `2`** (or grant `+1` Push on *Yoga Teleport* hit) so Exceed remains live in midrange scrambles.

---

## 7. Phase 1 Post-Fix Verification Results

All four **Enemy CPU** fixes in Section 6 Phase 1 were implemented test-first in [cards.js](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/game/cards.js), [features.ts](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/src/ai/calibration/features.ts), [force-pruner.ts](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/src/ai/layer3/force-pruner.ts), and [neutral-evaluator.ts](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/src/ai/layer3/neutral-evaluator.ts), verified with `npm run lint` (`0` errors) and `npm test` (`181/181` passed), and re-benchmarked on the exact same 250-game `Champion` gauntlet (`--runs=5 --rollouts=64`, `0` illegal fallbacks, `0` draws).

### Before vs. After Win Rates

| Fighter / Metric | Before Phase 1 | After Phase 1 | Delta | Verdict |
| :--- | :---: | :---: | :---: | :--- |
| **Blanka Gauntlet WR** | `53–67` (**44.2%**, CI `[35.6%, 53.1%]`) | `63–57` (**52.5%**, CI `[43.6%, 61.2%]`) | **`+8.3 pp`** | **Balanced (`45%–55%` target achieved).** No kit buffs needed; monitor `giovanna` (`10–0`). |
| **Blanka Avg Life Diff** | `+0.30` | `+0.96` | `+0.66` | Healthy positive margin across 120 games. |
| **Dhalsim Gauntlet WR** | `33–87` (**27.5%**, CI `[20.3%, 36.1%]`) | `42–78` (**35.0%**, CI `[27.1%, 43.9%]`) | **`+7.5 pp`** | **Improved, still underperforming (`35.0%`).** Confirms Phase 2 Range-1 kit defect. |
| **Blanka vs. Dhalsim H2H** | `7–3` (`70.0%`) | `6–4` (`60.0%`) | `-10.0 pp` | Tighter head-to-head. |

### Telemetry Deltas Confirming Root-Cause Attribution

| Telemetry Signal | Before Phase 1 | After Phase 1 | Delta |
| :--- | :---: | :---: | :--- |
| **Blanka *Surprise Hop* Uses / Cross-Ups** | `287` uses / `64` cross-ups (**`22.3%`**) | `92` uses / `74` cross-ups (**`80.4%`**) | Non-cross-up waste dropped **`223 → 18` (`-91.9%`)** |
| **Blanka *Overcharge* Boosts / Life Loss** | `3` Boosts / `2` Life Loss | `25` Boosts / `16` Life Loss | **`8.3×`** Boost usage; total Life Loss `172 → 239` |
| **Dhalsim *Yoga Meditation* Uses** | `22` | `39` | **`+77.3%`** |
| **Dhalsim *Yoga Illusion* Boosts** | `9` | `17` | **`+88.9%`** |
| **Dhalsim *Agni's Discipline* Uses** | `23` | `28` | **`+21.7%`** |
| **Dhalsim Range-1 Normal Whiffs** | `207` (`1.73/game`) | `233` (`1.94/game`) | Structural `+1~1` Range deadzone persists despite smarter AI |

---

## 8. Revised Dhalsim Kit Verification Results

Following [dhalsim_exceed_character_design_revised.md](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/docs/dhalsim_exceed_character_design_revised.md) (synced to [dhalsim-character-design.md](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/docs/dhalsim-character-design.md)), four changes were implemented in [cards.js](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/game/cards.js):
1. **Yoga Fire:** `Speed 4` → **`Speed 5`**.
2. **Yoga Blast:** text clarified to `"moved at least 1 space during this Strike"` (already enforced by [engine.js](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/game/engine.js)).
3. **Yoga Float (`dhalsim_yoga_mummy` Boost):** `"Move up to 2, then Strike."` (`mayTriggerStrike: true` → mandatory `triggersStrike: true`).
4. **Yoga Illusion (`dhalsim_yoga_teleport` Boost):** `"Take another action."` (`grantsAnotherTurn: true` + `Advantage` → `bonusAction: true`).

Verified with `npm run lint` (`0` errors), `npm test` (`181/181` passed), `node scripts/validate-card-schema.mjs`, and the `Champion` vs. `Champion` benchmark (`--runs=5 --rollouts=64`, `0` illegal fallbacks, `0` draws, all KOs).

### Before vs. After Win Rates

| Metric | Baseline (Pre-Phase 1) | Phase 1 (AI Fixes) | Revised Kit (Post-Spec) | Delta vs. Phase 1 |
| :--- | :---: | :---: | :---: | :---: |
| **Dhalsim Gauntlet WR (`120` games)** | `33–87` (**27.5%**, CI `[20.3%, 36.1%]`) | `42–78` (**35.0%**, CI `[27.1%, 43.9%]`) | `46–74` (**38.3%**, CI `[30.1%, 47.3%]`) | **`+3.3 pp`** |
| **P1 / P2 Split** | `26.7% / 28.3%` | — | `41.7% / 35.0%` | — |
| **Mean Turns / Avg Life Diff** | `32.7` / `-4.08` | — | `33.0` / `-3.41` | `+0.67` life diff |
| **Blanka vs. Dhalsim H2H (`10` games)** | `7–3` Blanka (`30.0%` Dhalsim) | `6–4` Blanka (`40.0%` Dhalsim) | `7–3` Blanka (`30.0%` Dhalsim, `-6.0` life diff) | `-10.0 pp` (small-sample variance) |

### Per-Matchup Breakdown (`120` Gauntlet Games)

| Opponent | Archetype | Revised W–L (WR) | Notes |
| :--- | :--- | :---: | :--- |
| `ryu` | All-Rounder | `4–6` (`40%`) | Competitive midrange/projectile duel with Speed 5 *Yoga Fire*. |
| `ky` | Footsies | `4–6` (`40%`) | Up from `0–10` in baseline; still slightly unfavored at Range 1–2. |
| `giovanna` | Rushdown | `5–5` (`50%`) | Even. |
| `potemkin` | Grappler | `2–8` (`20%`) | Once Potemkin closes to Range 1, armor + throws still crush Dhalsim. |
| `zangief` | Grappler | `5–5` (`50%`) | Even. |
| `axl` | Zoner Cousin | `4–6` (`40%`) | Slightly unfavored in the long-range mirror. |
| `cammy` | Cross-Up Cousin | `5–5` (`50%`) | Even (up from `2–8` in baseline). |
| `taokaka` | Mobility Cousin | `5–5` (`50%`) | Even (up from `3–7` in baseline). |
| `ramlethal` | Counterplay | `3–7` (`30%`) | Corner pressure and `+1` Range punish Dhalsim's deadzone. |
| `ken` | Rushdown | `1–9` (`10%`) | *Close 1, draw 1* Action & sticky Range 1 pressure remain Dhalsim's worst matchup. |
| `faust` | High-Value | `4–6` (`40%`) | Slightly unfavored. |
| `guile` | Zoner | `4–6` (`40%`) | Slightly unfavored. |

### Card & Watchlist Telemetry (`120` Gauntlet Games)

| Card / Mechanic | Strikes | Hits (Hit %) | Whiffs | Boosts | Criticals (Paid / Free) | Watchlist Observation |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `dhalsim_yoga_fire` | `118` | `102` (**`86.4%`**) | `16` | `32` | `85` (`71` / `14`) | Speed 5 raised Strike share (`118` vs `32` *Yoga Meditation*, `3.7:1`); strong zoning check without erasing *Yoga Meditation*. |
| `dhalsim_yoga_flame` | `72` | `54` (`75.0%`) | `18` | `64` | `47` (`45` / `2`) | Clean Strike/Boost split. |
| `dhalsim_yoga_blast` | `101` | `85` (`84.2%`) | `16` | `57` | `68` (`61` / `7`) | *Agni's Discipline* usage rose (`23 → 28 → 57`), creating healthy tension against saving a Range-1 Guard-3 Special. |
| `dhalsim_yoga_mummy` | `81` | `75` (`92.6%`) | `6` | `43` | `32` (`32` / `0`) | Mandatory *Yoga Float* Strike (`triggersStrike: true`) used `43` times with `0` illegal fallbacks. |
| `dhalsim_yoga_teleport` | `85` | `82` (**`96.5%`**) | `3` | `26` | `66` (`66` / `0`) | *Yoga Illusion* (`bonusAction: true`) used `26` times; `96.5%` Strike hit rate, `0` free Crits on Teleport in this sample. |
| `dhalsim_yoga_inferno` | `16` | `12` (`75.0%`) | `4` | **`97`** | `7` (`6` / `1`) | Still heavily Boost-skewed (`6.1:1` *Spirit of Agni* vs. Strike). |
| `dhalsim_yoga_catastrophe` | `40` | `25` (`62.5%`) | `15` | **`102`** | `10` (`6` / `4`) | *Yoga Sunburst* remains Boost-skewed (`2.55:1`). |
| **Non-Block Normals (7)** | `555` | `303` (`54.6%`) | `252` | `255` | `66` (`43` / `23`) | **`45.4%`** non-Block Normal whiff rate (`219` Range-1 Normal whiffs across `415` Range-1 turns, `1.83/game`). |
| `gg_block` | `116` | `0` (`0.0%`) | `116` | `8` | `7` (`5` / `2`) | Essential Range-1 survival fallback. |

### Attribution Verdict
- **Improved, still below `45%–55%` (`38.3%` WR, `-3.41` avg life diff):** Speed 5 *Yoga Fire* and the revised *Yoga Float* / *Yoga Illusion* interactions lifted Dhalsim from `35.0%` to `38.3%` (`46–74`) and stabilized his rushdown/footsies matchups (`5–5` vs. Giovanna, Cammy, Taokaka; `4–6` vs. Ryu, Ky), with no signs of Watchlist over-tuning (`0` runaway matchups, `5–5` ceiling).
- **Remaining bottleneck is still the Range-1 Normal deadzone (`45.4%` non-Block Normal whiff rate, `219` Range-1 whiffs)** against sticky Range-1 pressure (`ken` `1–9`, `potemkin` `2–8`, `ramlethal` `3–7`).

---

## 9. Dhalsim AI Fixes + Targeted Kit Buffs Verification

Preserving the **Non-Negotiable Design Pillar** (`+1~1` Range-1 Normal blindspot), we combined four **Modern Planner** / engine heuristic fixes with targeted kit adjustments aimed at Dhalsim's hardest matchups (`ken`, `potemkin`, `ramlethal`):
- **Kit Buffs ([cards.js](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/game/cards.js)):** `exceedCost: 3 → 2`, *Yoga Fire* `P3 → P4` (Critical `+2P → +1P`, peak stays `P5`), *Yoga Flame* `G3 → G4` + Critical adds `Ignore Armor`, and *Yoga Inferno* `3G/P7 → 2G/P6`.
- **AI Fixes:**
  1. `chooseDefaultDeckArrange` ([engine.js](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/game/engine.js)) now buries out-of-range Normals to the bottom instead of stacking them back on top.
  2. `canCardReachAtDist` ([features.ts](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/src/ai/calibration/features.ts)) models `beforeInteractiveMove: { kind: 'teleport' }` (*Yoga Teleport* reaches `1~5`).
  3. `evaluateSinglePlayerNeutralEquity` & `hasCornerEscapeTool` ([neutral-evaluator.ts](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/src/ai/layer3/neutral-evaluator.ts)) penalize ending turns in the Range-1 deadzone and recognize teleport escapes.
  4. `estimateQuickBoostValue` ([force-pruner.ts](file:///c:/Users/kocnaro/.gemini/antigravity/scratch/exceed%20revival%202/src/ai/layer3/force-pruner.ts)) boosts free `bonusAction` `deck_arrange` digs (*Yoga Meditation*) when hand range-fit is low.

Verified with `npm run lint` (`0` errors), `npm test` (`182/182` passed), `node scripts/validate-card-schema.mjs`, and the `Champion` vs. `Champion` benchmark (`--runs=5 --rollouts=64`, `0` illegal fallbacks, `0` draws, all KOs).

### Progression Across All Four Passes

| Metric | Baseline | Phase 1 (AI) | Revised Spec | AI + Kit Pass | Delta vs. Revised |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Dhalsim Gauntlet WR (`120` games)** | `33–87` (`27.5%`) | `42–78` (`35.0%`) | `46–74` (`38.3%`) | **`51–69` (`42.5%`, CI `[34.0%, 51.4%]`)** | **`+4.2 pp`** |
| **Avg Life Diff / Mean Turns** | `-4.08` / `32.7` | — | `-3.41` / `33.0` | **`-2.66` / `29.4`** | `+0.75` life diff |
| **Blanka vs. Dhalsim H2H (`10` games)** | `3–7` (`30%`) | `4–6` (`40%`) | `3–7` (`30%`) | **`4–6` (`40%`)** | `+10.0 pp` |
| **Exceed Rate / Avg Turn** | `68/120` (`56.7%`, `18.9`) | — | `54/120` (`45.0%`, `22.1`) | **`97/120` (`80.8%`, `14.9`)** | `+35.8 pp` |
| **Free Criticals (`120` games)** | — | — | `53` (`0.44/g`) | **`122` (`1.02/g`)** | `2.3×` |
| **Range-1 Turns / Normal Whiffs** | `401` / `207` | — / `233` | `415` / `219` | **`377` / `214`** | `-9.2%` R1 turns |

### Hard-Matchup & Telemetry Highlights
- **Hard Matchups Improved Without Polarizing the Gauntlet:** `ken` jumped `1–9 → 4–6`, `potemkin` `2–8 → 3–7`, `ramlethal` `3–7 → 4–6`, `axl` `4–6 → 5–5`, and `giovanna` `5–5 → 6–4` (`0` matchups worse than `3–7`, `6–4` ceiling).
- **Range-1 & Armor Tools Landed:** *Yoga Flame* (`G4`, Critical `Ignore Armor`) rose from `72` Strikes (`75.0%` hit) to `88` Strikes (`75` hits = `85.2%`); `2G` *Yoga Inferno* Strikes rose from `16` (`75.0%`) to `28` (`25` hits = `89.3%`); *Yoga Meditation* rose `32 → 38`.
- **Verdict:** Dhalsim is now **within `2.5 pp` of the `45%–55%` target band (`42.5%` WR, 95% CI `[34.0%, 51.4%]`)** while strictly preserving his `+1~1` Range-1 blindspot identity and showing healthy `3–7` to `6–4` matchup parity.

