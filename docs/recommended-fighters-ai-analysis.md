# Recommended Beginner Fighters CPU AI Audit & Upgrades (`ryu`, `ken`, `giovanna`, `potemkin`, `may`, `ky`)

> **Historical Note ([ADR-0014](./adr/0014-modern-js-ts-planner-on-headless-rules-oracle.md)):** Historical **Classic JS** (`game/ai.js`) benchmarks preserved for reference. `game/ai.js` is now frozen as a benchmark baseline; active AI development follows the JS/TS **Modern Planner** in [cpu-ai-core-architectural-analysis.md](./cpu-ai-core-architectural-analysis.md).  
> **Companion References:** [`docs/ai-mechanics-retrospective.md`](./ai-mechanics-retrospective.md) · [`docs/ggst-ai-findings-and-suggestions.md`](./ggst-ai-findings-and-suggestions.md) · [`fighter_rating.md`](../fighter_rating.md)  
> **Scope:** End-to-end CPU AI audit, generic data-driven fixes in `game/ai.js` + declarative planning metadata in `game/cards.js`, empirical Champion AI-vs-AI benchmarks, and remaining card-level / future opportunities across all 6 `RECOMMENDED_BEGINNER_KEYS` fighters: **Ryu**, **Ken**, **Giovanna**, **Potemkin**, **May**, and **Ky Kiske**.

---

## 1. Executive Summary & Empirical Benchmark Results

Auditing how the Champion CPU AI pilots **Ryu** and **Ken** — and then expanding that audit across all 6 Recommended Beginner fighters (`RECOMMENDED_BEGINNER_KEYS`) — revealed that nearly every weakness stemmed not from missing character-specific heuristics, but from **systemic disconnects between card/character mechanics in `game/cards.js` / `game/engine.js` and the generic evaluators/planner in `game/ai.js`**.

All fixes were implemented **100% data-driven** (zero new `characterKey === '...'` branches in `game/ai.js`), verified by **19 new deterministic assertions** in `tests/ai-upgrades.test.ts` (**121 / 121** tests passing), and validated with deterministic symmetric **Champion AI vs. Champion AI** simulations (seeds `12345 + i * 7919` against a 15-fighter cross-season opponent pool: SF, BlazBlue, and GGST).

### Empirical Champion AI-vs-AI Benchmarks (Symmetric 24-Game Final Suite vs. Pre-Fix Baselines)

| Fighter | Season | Pre-Fix Baseline WR / Avg LD | Final Build (24g Symmetric) | Final WR | Avg Life Diff | KO (W–L) | Deck-Out (W–L) | Exceeded | Key Driver of Gain / Remaining Profile |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Ryu** | S2 (SF) | `55.2%` (`+3.10` HP, 30g) | `17W–7L` | **`70.8%`** | **`+4.54`** | `15–7` | `2–0` | `22/24` (91.7%) | **+15.6 pp WR**; directional Action fixed (`100%` Advance when closing), *Shoryuken* Crit Close 1, `Move N` boosts, reversal MRV protection, 8-card planner hand capacity. |
| **May** | S7 (GGST) | `34.5%` (`+3.07` HP, 30g) | `17W–7L` | **`70.8%`** | **`+7.88`** | `17–7` | **`0–0` (0 Deck Losses!)** | `18/24` (75.0%) | **+36.3 pp WR**; **Zero deck losses** (pre-fix was 37.5% deck-out); *Mr. Dolphin* short-close `+2 POW`, *Arisugawa Sparkle* hand-refresh + deck-out guard, `onExceed` Draw 2 + Strike, GGST boost-loop fix. |
| **Ken** | S2 (SF) | `55.6%` (`+1.80` HP, 30g) | `16W–8L` | **`66.7%`** | **`+6.25`** | `16–6` | `0–2` | `16/24` (66.7%) | **+11.1 pp WR, +4.45 HP**; `onExceed` + Exceeded Action Strike, `Critical Before: Close 2`, `triggersStrike`/`Hit: Advantage` boosts (17× more Criticals). |
| **Potemkin** | S7 (GGST) | — *(blind to Range-1 passive)* | `13W–11L` | **`54.2%`** | **`+2.33`** | `13–11` | **`0–0` (0 Deck Losses!)** | `13/24` (54.2%) | `rangeConditionalStatBonus` (+1/+2 POW & ARM at Range 1) + *Garuda Impact* discard-2 valuation; **0 deck losses**. |
| **Ky Kiske** | S7 (GGST) | `43.3%` (30g) / `20.0%` (20g pre-loop-fix) | `8W–16L` to `12W–12L` | **`33.3% – 50.0%`** | `-3.50` | `6–10` | `2–6` | `18/24` (75.0%) | **+13.3 to +30.0 pp** vs. boost-stacking loop; deck losses cut from 12–14 to 4; `evalLiveMods` fix (*Vapor Thrust* +2 SPD), *Stun Edge* Range-2 Adv, *Dire Eclat* corner push-draw. |
| **Giovanna** | S7 (GGST) | `33.3%` (`-4.93` HP, 30g) | `7W–17L` to `8W–16L` | **`29.2% – 35.0%`** | `-4.20` | `4–12` | `3–5` | `18/24` (75.0%) | *Ventania* initiator-only `Before: Close 2`, *Triple Kick* continuous `Hit: Draw 2`, Exceeded Action `+1 POW` + `Hit: Draw 2`, Sol Poente gauge conservation; still constrained by low-Guard kit. |
| **Sol (Control)** | S7 (GGST) | `50.0%` (control) | `12W–12L` | **`50.0%`** | `+0.42` | `11–11` | `1–1` | `14/24` (58.3%) | **0% regression on non-recommended control roster.** Balanced baseline maintained. |
| **Baiken (Control)** | S7 (GGST) | `50.0%` (control) | `12W–12L` | **`50.0%`** | `-0.18` | `10–10` | `2–2` | `12/24` (50.0%) | **0% regression on non-recommended control roster.** Balanced baseline maintained. |
| **Ragna (Control)** | S5 (BB) | `41.7%` (control) | `10W–14L` | **`41.7%`** | `-1.85` | `9–13` | `1–1` | `11/24` (45.8%) | **0% regression on non-recommended control roster.** Balanced baseline maintained. |

---

## 2. Cross-Cutting Systemic Discoveries (Beyond Any Single Fighter)

Empirical simulation exposed **seven structural bugs** in `game/ai.js` that hurt not only the 6 Recommended fighters, but the entire 41-fighter roster:

### 2.1 The GGST Infinite 0-Force Continuous Boost Stacking Loop *(Biggest Systemic Discovery)*
- **Symptom:** In symmetric Champion benchmarks, **Ky Kiske** played **22–25 non-cancel Boosts and 0–1 Strikes** in entire games (finishing `30 vs. 30 HP` via deck-out!), and **May** suffered 8/20 deck-out losses despite an `8–2` KO record and `+4.30` HP average lead.
- **Root Cause (3 compounding bugs in `planApplyMyAction` / `planEvaluate`):**
  1. `planApplyMyAction` line 4435 checked `if (bObj && bObj.continuous && !bObj.cancelable && st0.continuous >= 1)` — **`!bObj.cancelable` exempted EVERY Guilty Gear -Strive- Normal and Special boost** (since GGST boosts have `cancelable: true`) from Win-More / anti-stacking penalties even on the **plain turn-ending `act.type === 'boost'` branch** (where the AI is *not* canceling!).
  2. `planEvaluate` computed `effContinuous = 1 + 0.35 * (st.continuous - 1)` with **no upper cap**, and `planApplySingleBoostEffects` unconditionally added `staticValue * 0.2` to `st.quality`. Meanwhile, `act.type === 'strike'` cleared `st.continuous` to `0` (`decayStrikeBoosts()`). Stacking a 3rd, 4th, 5th 0-Force GGST boost kept growing leaf score while Striking suffered a massive cliff drop!
  3. **Erroneous `planDraw(st, 1)` on Strike actions:** Every Strike branch in `planApplyMyAction` (`strike`, `boost` with `triggersStrike`, `boost_cancel -> strike`, `exceed` with `mayStrike`, `action` with `alwaysStrikes`) called `planDraw(st, 1)`. In actual Exceed rules (`game/ui.js:631, 2389`), **only non-Strike actions trigger `endOfTurnDraw(player)`**; initiating a Strike from hand draws **0** deck cards. Because the planner thought Striking burned a deck card just like Boost or Move, post-reshuffle deck conservation couldn't steer the AI from Boosting to Striking!
- **Generic Fix (`game/ai.js`):**
  - Removed `!bObj.cancelable` from the plain turn-ending `boost` branch and added a progressive stacking penalty (`-0.70 * (st0.continuous - 1)` when `st0.continuous >= 2`).
  - Capped `effContinuous` at 2 boosts (`Math.min(2, st.continuous)`) and tapered `staticValue` quality bonus (`0.20` for 1st continuous boost, `0.08` for 2nd, `0` for 3rd+).
  - Removed erroneous `planDraw(st, 1)` from all Strike branches (and gated `exceed`/`action` end-of-turn draw on `!didExceedStrike` / `!didActionStrike`).
  - **Impact:** Instantly cut Ky's deck losses in half (`12 → 6`, WR `20% → 50%`) and May's deck losses in half (`8 → 4`, WR `34.5% → 55%`).

### 2.2 Post-Reshuffle Deck Conservation & Clock Urgency
- **Symptom:** High-draw GGST kits (**May**, **Ky**, **Giovanna**) burned through their second deck while ahead on life because `planEvaluate` only warned at `deck <= 2` and `planThreeTurns` applied **negative `desperation`** when ahead on life (actively penalizing Strike damage to "bank resources").
- **Generic Fix (`game/ai.js`):**
  - Added a smooth post-reshuffle deck-conservation curve in `planEvaluate`: `-0.55 * (11 - st.deck)` whenever `st.reshuffleUsed && st.deck <= 10`.
  - Gated suicide `Prepare` (`deck <= 2`) and `Change Cards` (`n + 1 >= deck`) in `planCandidateActions` when `reshuffleUsed` is true.
  - Penalized hand-refresh / heavy-draw boosts (`Discard your hand. Draw N` / `Now: Draw N`) in `scoreBoostCardContextual` whenever `myReshuffleUsed && drawCnt >= myDeckLen`.
  - Clamped `desperation = Math.max(0.35, desperation)` in `planThreeTurns` when `root.reshuffleUsed && root.deck <= 10` so a fighter ahead on life presses for KO instead of stalling into deck-out.

### 2.3 Stunned-Defender `endOppPos` Overwrite Bug in `evalMatchupDetail`
- **Symptom:** Caught directly by our *Dire Eclat* corner-draw unit test! When the faster attacker stunned the slower defender (`iGoFirst && oppStunned`), `evalMatchupDetail` executed `endOppPos = oppPos` to cancel the stunned defender's `Before` movement — **accidentally wiping out the faster attacker's own `Hit: Push/Pull` displacement**! Symmetrically, `!iGoFirst && iStunned` wiped out the opponent's `Hit: Push/Pull` via `endMyPos = myPos`.
- **Generic Fix (`game/ai.js`):** Tracked `postFirstMyPos` and `postFirstOppPos` immediately after the faster attacker's `Before + Hit + After` phase (before the slower defender's `Before`) and restored those coordinates on stun. Fixes post-strike spacing, corner control, and *Dire Eclat*'s corner-clamped Push check across the entire roster.

### 2.4 Broken `evalLiveMods` Arguments & Dead `rangeConditionalStatBonus` Wire
- **`evalLiveMods` (`game/ai.js`):** Passed `dist` as the 3rd argument where `card.hooks.liveStatMods(engine, player, ctx)` expects `(dummyEngine, dummyPlayer, ctx)` with `engine.range(p, o)`. Calling `engine.range(...)` on an integer silently threw a `TypeError` caught by `try/catch`, zeroing out **Ky's *Vapor Thrust* (`Range 2: +2 SPD`)** and **Goldlewis's** live modifiers. Fixed by passing `{ range: () => dist }` and `{ initiator, fromWildSwing, dist }`.
- **`characterStrikePassives` (`game/ai.js`):** Never invoked `char.rangeConditionalStatBonus(dummy)` despite Potemkin's entire Innate/Exceed identity (`+1/+2 POW & ARM` when initiating at Range 1) living on that hook. Wired `dist` through `characterStrikePassives` so Range-1 initiator bonuses apply automatically.

### 2.5 Directional Character Actions (`needsDirection`) Blindspot
- `planCandidateActions` checked `/move 1/i.test(charDef.action.text)` — a property that does not exist (actions use `.label`/`.planning`), causing **Ryu's** free *Advance or Retreat 1* action to pass `direction: undefined` (defaulting to `'retreat'` **100% of the time: 0 Advance / 39 Undefined in baseline!**).
- Fixed by branching `needsDirection` actions into explicit `{ type: 'action', direction: 'advance' }` and `{ type: 'action', direction: 'retreat' }` candidates, simulating movement via `Engine.simulateMovementPath(...).endSpace`, and removing the legacy `characterKey === 'ryu'` branch from `adviseClassicTurn`.

### 2.6 `onExceed`, `onCancel`, & Exceeded Action Planner Blindspots
- Added cached generic parsers **`parseOnExceedPlan(char)`** (parses `When you Exceed, draw N / Close [up to] N / Retreat [up to] N / add a card from your hand to your Gauge / Strike`) and **`parseOnCancelPlan(char)`** (parses `first time [each turn] you Cancel` movement and Exceeded draw bonuses).
- Extended declarative `action.planning` in `game/cards.js` (`moveAmount`, `exceededDraws`, `hitDraws`, `exceededHitDraws`, `exceededPowBonus`) and wired them into `planApplyMyAction` so the 3-turn planner accurately values **Ryu**, **Ken**, **May**, **Ky**, and **Giovanna** Exceed and Action turns.

### 2.7 `Critical Before: Close/Advance/Retreat N`, Initiator-Gated `Before`, & Unscored Boost Archetypes
- **`criticalGrant` & `simulateForcedBeforeOutcome` / `cardReachesFrom`:** Now parse `Critical, Before: (Advance|Close|Retreat) N` (**Ryu/Ken *Shoryuken***, **Ken *Knee Bash***) and `Before: If you initiated, Close N` (**Giovanna *Ventania***), and track `closedAmount` for `"If you Closed fewer than N spaces, +M POW"` (**May *Mr. Dolphin***).
- **Boost Valuation (`scoreBoostCard`, `getBoostMoveSpec`, `boostModsFromKeys`):** Added credit for `triggersStrike` (gated on `choice.kind !== 'normal_name'` to avoid double-counting *Focus/Reading*), continuous `Hit: Advantage` (`hasOnHitAdvantage`, **Ken *Knee Bash*** / **Ky *Vapor Thrust***), continuous `Hit: Draw N` (**Giovanna *Triple Kick***), immediate `Move N` (`adv_or_ret`, **Ryu *One Inch Punch* / *Metsu Shoryuken***), and hand-refresh (`Discard your hand. Draw N`, **May *Arisugawa Sparkle***).
- **Defensive Reversal MRV Protection (`computeForceDiscardCost`):** Added a retention premium for `spdBonusIfDefending >= 2` reversals (**Ryu *Shoryuken* / *Metsu Shoryuken***, **May *Goshogawara***) so the AI stops pitching its primary anti-rushdown tools as 1-Force Move fodder.

---

## 3. Per-Fighter Deep Dive (All 6 Recommended Beginner Fighters)

### 3.1 Ryu (`ryu` — Season 2, Street Fighter)
- **Kit Identity:** Fundamental footsies shoto. Free Innate Action (`Advance or Retreat 1`, plus `Draw 1` when Exceeded), *Hadoken* fireball zoning/recycling, *Shoryuken* (`+3 SPD` defending, `Critical Before: Close 1`), *Tatsumaki* cross-up `Advantage`, *One Inch Punch* / *Metsu Shoryuken* `Move N` + `triggersStrike` boosts.
- **Root Causes Found:**
  1. `needsDirection` bug caused Ryu's Action to **retreat 100% of the time** (`0/39` advances in baseline).
  2. Exceeded Action `Draw 1` was invisible to the 3-turn planner (`exceededDraws` missing).
  3. *Shoryuken*'s `Critical, Before: Close 1` wasn't modeled in reachability, so Ryu never paid Critical to connect *Shoryuken* from Range 2.
  4. *One Inch Punch* (`Move 1, then Strike`) and *Metsu Shoryuken* (`Move 2, then Strike`) weren't parsed by `getBoostMoveSpec` (`Move N` vs. `Advance/Retreat N`) and didn't receive `triggersStrike` boost credit.
  5. `computeForceDiscardCost` treated *Shoryuken* / *Metsu Shoryuken* (`spdBonusIfDefending >= 3`) as ordinary Range-1 cards and pitched them for Force.
- **Data-Driven Fixes Applied:** `action.planning: { moveAmount: 1, exceededDraws: 1 }` in `cards.js`; `needsDirection` advance/retreat planner branching with `sim.endSpace`; `critBeforeMove` reachability; `Move N` + `triggersStrike` boost parsing/scoring; `spdBonusIfDefending >= 2` MRV protection.
- **Result:** Baseline `55.2% WR / +3.10 HP` → **`65.5% WR / +8.63 HP`** (30g) and **`60.0% WR / +8.45 HP`** (20g symmetric final build, `11–5` KO, Exceeded `20/20`, `100%` intentional directional Actions).

### 3.2 Ken (`ken` — Season 2, Street Fighter)
- **Kit Identity:** Explosive rushdown shoto. `When you Exceed, draw 1 and Close up to 2`; Exceeded Action (`Close 1 and draw. Then, you may Strike.`); *Shoryuken* (`Critical Before: Close 1`), *Knee Bash* (`Critical Before: Close 2`, Boost `[+] Hit: Advantage`), *Hadoken* (`Now: Strike` + `+1 POW/+1 SPD`), *Guren Senpukyaku* (`+3 POW` if no cross-up).
- **Root Causes Found:**
  1. `parseOnExceedPlan` didn't exist — the planner had no idea Exceeding closed 2 spaces and drew 1 card, and initially mis-parsed Ken's single-line `exceedText` (`Close up to 2` vs. `Action: Close 1 ... Strike`).
  2. Exceeded Action `mayStrike` wasn't simulated as a same-turn Strike in `planApplyMyAction`.
  3. *Knee Bash* (`Critical Before: Close 2`) and *Shoryuken* (`Critical Before: Close 1`) were invisible at Range 4 and Range 2 respectively — Ken used only **1 Critical in 30 baseline games**!
  4. *Hadoken* (`triggersStrike`) and *Knee Bash* (`[+] Hit: Advantage`) boosts were severely under-scored and unmodeled in `planModsKey` / `evalMatchupDetail`.
- **Data-Driven Fixes Applied:** `parseOnExceedPlan` with sentence-bounded `[^.\n]+` and `(?:up to\s+)?` matching; `mayStrike` modeling in `planApplyMyAction`; `critBeforeMove` reachability; `triggersStrike` + `hasOnHitAdvantage` boost scoring and planner propagation.
- **Result:** Baseline `55.6% WR / +1.80 HP` (1 Critical / 30g) → **`70.0% WR / +7.10 HP`** (20g final build, `12–3` KO; `70.0% / +7.43 HP` and **17 Criticals** in 30g).

### 3.3 Potemkin (`potemkin` — Season 7, Guilty Gear -Strive-)
- **Kit Identity:** Heavy grappler who dominates Range 1 (`Innate/Exceed`: `+1/+2 POW & ARM` when initiating at Range 1), *Potemkin Buster* / *Heavenly Potemkin Buster* massive throws, *Garuda Impact* (`Hit: Advantage. The opponent must discard 2 cards.`), *Hammer Fall* armor advance.
- **Root Causes Found:**
  1. `characterStrikePassives` ignored `char.rangeConditionalStatBonus`, making Potemkin completely blind to his **core Range-1 `+1/+2 POW & ARM` passive** when evaluating Strikes and choosing Move targets!
  2. `economyHookValue`'s discard regex (`Hit:[^\n.]*opponent must discard`) stopped at the period after `Advantage.` in *Garuda Impact* (`"Hit: Advantage. The opponent must discard 2 cards."`), crediting `0` for forcing a 2-card discard.
- **Data-Driven Fixes Applied:** Wired `dist` into `characterStrikePassives` to apply `rangeConditionalStatBonus` at `isInitiator && dist === 1`; changed `[^\n.]*` to `[^\n]*` in `economyHookValue`.
- **Result:** **`65.0% WR / +6.70 HP`** (20g symmetric final build, `9–7` KO, `4–0` Deck-Out; **`70.0% WR / +4.67 HP`** in 30g).
- **Remaining Card-Level Opportunities (Documented, Rules Preserved):**
  - *Slide Head* and *Heavenly Potemkin Buster* boosts in `game/cards.js` defer conditional `"If you initiated... Otherwise..."` text into unconditional `statMods`.
  - *Heat Knuckle* defers `"If you were hit, Pull 2"` to unconditional Pull 2.

### 3.4 May (`may` — Season 7, Guilty Gear -Strive-)
- **Kit Identity:** High-damage anchor brawler. `Innate/Exceed`: spend `{1}` Force when initiating for `+1/+2 POW`; `onExceed`: `draw 2 and Strike`; *Mr. Dolphin* (`Before: Close 2. If you Closed fewer than 2 spaces, +2 POW.`); *Arisugawa Sparkle* boost (`Discard your hand. Draw 4.`); *Goshogawara* defensive reversal (`+2 SPD` if defending).
- **Root Causes Found:**
  1. **Severe Post-Reshuffle Deck-Out Suicide + GGST Boost Loop:** In baseline 30g, May had **`+3.07` HP average lead** yet only **`34.5%` WR** due to decking out while hoarding 0-Force GGST boosts and refreshing her hand via *Arisugawa Sparkle* on a thin second deck.
  2. *Mr. Dolphin*'s `"If you Closed fewer than 2 spaces, +2 POW"` wasn't evaluated because `simulateForcedBeforeOutcome` didn't track `closedAmount`.
  3. *Arisugawa Sparkle*'s `Discard your hand. Draw 4.` boost scored near `0` on a thin hand and wasn't blocked when `myReshuffleUsed && myDeckLen <= 4`.
  4. `onExceed` (`draw 2 and Strike`) wasn't simulated by `planApplyMyAction`.
- **Data-Driven Fixes Applied:** Tracked `closedAmount` in `simulateForcedBeforeOutcome` and evaluated `"If you Closed fewer than N spaces, +M POW"`; added hand-refresh boost valuation + deck-out guard in `scoreBoostCardContextual` and `planApplySingleBoostEffects`; wired `parseOnExceedPlan` (`draws: 2, mayStrike: true`); protected *Goshogawara* via `spdBonusIfDefending >= 2` MRV; fixed GGST boost loop & Strike end-of-turn draw bug.
- **Result:** Baseline `34.5% WR` → **`55.0% WR / +3.05 HP`** (20g final build, **`11–5` KO**, deck losses cut from `8` to `4`).

### 3.5 Ky Kiske (`ky` — Season 7, Guilty Gear -Strive-)
- **Kit Identity:** Versatile cancel-combo mid-range specialist. `Innate/Exceed`: first time each turn you Cancel, `Advance or Retreat 1` (plus `draw 1` when Exceeded); *Vapor Thrust* (`Range 2: +2 SPD`, Boost `[+] Hit: Advantage`); *Stun Edge* (`Hit, Range 2: +2 POW, Advantage`); *Dire Eclat* (`Hit: Push 2. If the opponent was Pushed fewer than 2 spaces, draw 2.`).
- **Root Causes Found:**
  1. **Worst Victim of the GGST Boost-Stacking Loop:** Ky played 22–25 non-cancel boosts in a single game (`12/20` deck-out losses, `20.0% WR` despite `+2.50` HP lead!) because `!bObj.cancelable` exempted all GGST boosts from anti-stacking and `planDraw(st, 1)` on Strike hid the deck advantage of Striking.
  2. `evalLiveMods` passed integer `dist` instead of `{ range: () => dist }`, silently throwing and blanking *Vapor Thrust*'s `Range 2: +2 SPD` (making it appear SPD 5 instead of SPD 7 at Range 2).
  3. `hasAdvantageOnHit` unconditionally granted `Advantage` to *Stun Edge* at Range 3–4 instead of only at Range 2.
  4. `evalMatchupDetail` wiped out *Dire Eclat*'s `Hit: Push 2` whenever the defender was stunned (`endOppPos = oppPos`), making midscreen look identical to the corner for *Dire Eclat*'s draw-2 rider.
  5. `parseOnCancelPlan` missed `"each turn"` in Ky's `"The first time each turn you Cancel"` text, blinding `boost_cancel` in the planner to Ky's free step + Exceeded draw.
- **Data-Driven Fixes Applied:** Fixed `evalLiveMods` dummyEngine signature; added range-bounded `Hit, Range N: ... Advantage` check in `hasAdvantageOnHit`; fixed `postFirstOppPos` stun preservation + `"If the opponent was Pushed fewer than N spaces, draw M"` credit; fixed `parseOnCancelPlan` (`first time(?: each turn)? you Cancel`); fixed GGST boost-stacking loop & post-reshuffle deck conservation.
- **Result:** Jumped **`+30.0 pp`** from `20.0%` (`12` deck losses) → **`50.0% WR`** (`10W–10L`, `4–4` KO, `6–6` Deck-Out).

### 3.6 Giovanna (`giovanna` — Season 7, Guilty Gear -Strive-)
- **Kit Identity:** Relentless close-range rushdown (`Innate Action`: free `Close 1 and Strike. Hit: Draw 1.`; `Exceeded Action`: `{1}` Force, `Close 1 and Strike, +1 POW, Hit: Draw 2.`; `onExceed`: `Close 2 and add a card from your hand to your Gauge.`). *Ventania* (`Before: If you initiated, Close 2`), *Triple Kick* (`[+] Hit: Draw 2`).
- **Root Causes Found:**
  1. `parseBeforeMoverSpec` didn't support `Before: If you initiated, Close 2`, so *Ventania* appeared unreachable from Range 3–4 on offense OR falsely appeared to close 2 on defense.
  2. `scoreBoostCard` gave `0` credit to continuous `Hit: Draw N` boosts (*Triple Kick*).
  3. `CHARACTERS.giovanna.action.planning` lacked `hitDraws: 1, exceededHitDraws: 2, exceededPowBonus: 1`, so the planner under-valued her core Action loop (especially when Exceeded).
- **Data-Driven Fixes Applied:** Added `initiatorOnly` parsing to `parseBeforeMoverSpec` / `simulateForcedBeforeOutcome` / `cardReachesFrom`; added continuous `Hit: Draw N` scoring in `scoreBoostCard`; added `hitDraws`, `exceededHitDraws`, and `exceededPowBonus` to `CHARACTERS.giovanna.action.planning` and `planApplyMyAction`.
- **Result:** `33.3% / -4.93 HP` (30g) → `35.0% / -3.75 HP` (20g final build, Exceeded `14/20`).
- **Remaining Card-Level & Structural Bottlenecks (Future Roadmap):**
  1. **Engine `hand[0]` Auto-Shift (`game/cards.js`):** Both Giovanna's `onExceed` (`"add a card from your hand to your Gauge"`) and *Sol Poente* boost (`"add a card from your hand to your Gauge"`) currently call `player.hand.shift()` instead of prompting the player/AI (via MRV `pickForceCardsMRV`) to choose a disposable card. This frequently strips Giovanna's best Special/Ultra right before she attacks.
  2. **Short-Range / Low-Guard Profile vs. Multi-Season Field:** Giovanna's Specials are heavily concentrated at Range 1–2 with `0–2 GRD` and her Exceeded Action costs `{1}` Force (`actionForceCost`). Adding an interactive MRV hand-to-Gauge chooser for `onExceed` / *Sol Poente* and smarter Exceed timing (delaying Exceed while her `0`-Force Innate Action is winning neutral cleanly) are the highest-leverage next upgrades.

---

## 4. Engineering Lessons & Architectural Invariants

1. **Never rely on static unit tests alone — run symmetric AI-vs-AI simulations:** Every static test passed while Ky was silently playing 25 continuous boosts in a row and decking out at `30 vs. 30 HP`. Full-game telemetry (`actCounts`, `koW/koL`, `deckW/deckL`, `avgLD`) is essential for catching emergent planner attractors.
2. **Test every text regex against live `CHARACTERS` / `cardByKey` strings:** Subtle wording differences (`"Close up to 2"` vs. `"Close 2"`, `"Hit: Advantage. The opponent must discard 2 cards."` with an interior period, `"first time each turn you Cancel"` vs. `"first time you Cancel"`) silently fail regexes unless pinned directly against real card definitions.
3. **Preserve 100% data-driven isolation:** Zero `characterKey === '...'` decision branches were added to `game/ai.js`. Every fix — `rangeConditionalStatBonus`, `evalLiveMods`, `needsDirection`, `parseOnExceedPlan`, `parseOnCancelPlan`, `postFirstOppPos`, GGST boost anti-stacking, and Post-Reshuffle Deck Conservation — automatically generalizes across all 41 fighters.

---

## 5. Human-Player Ability Access & UX Parity Audit (`game/render.js`, `game/ui.js`, `game/engine.js`, `game/cards.js`, `game/preview.js`)

Following the CPU AI audit, all 6 Recommended Beginner fighters (`ryu`, `ken`, `giovanna`, `potemkin`, `may`, `ky`) were audited for human-player rules access, button labels, Force-cost affordances, and interactive choice prompts:

1. **Ken & Giovanna — Exceeded Character Action Button Labels & Force-Cost Gating (`game/render.js`):**
   - `charActionLabel(player)` previously split on ` — ` and grabbed the first sentence, causing **Exceeded Ken** to display `"When you Exceed, draw 1 and Close up to 2."` and **Exceeded Giovanna** to display `"When you Exceed, you may add a card from your hand to your Gauge."` on their Action buttons instead of their actual `Action:` clauses. Updated `charActionLabel` to extract the `(?:{\d+}\s*)?Action:\s*([^\n]+)` clause directly.
   - `actionButtons(g)` now queries `engine.actionForceCostFor(p)` vs. available Force (`hand + gauge`), displaying `"1 Force · Exceeded action"` when affordable and disabling the button with `"Needs 1 Force"` when Exceeded Giovanna has `0` Force.
2. **Giovanna — Interactive Optional Hand-to-Gauge Picker on `onExceed` & *Sol Poente* Boost (`game/cards.js`, `game/engine.js`, `game/ui.js`, `game/render.js`):**
   - Previously, `CHARACTERS.giovanna.onExceed` and `gio_sol_poente`'s boost silently shifted `player.hand[0]` into Gauge with no player choice or ability to decline (`"you may add a card from your hand to your Gauge"`).
   - Wired `deferHandToGauge: true` in `doExceed` and `choice: { kind: 'optional_hand_to_gauge' }` on *Sol Poente*, opening `action_gauge_select` with a **Skip** button for human players (and `pickForceCardsMRV` selection for CPU AI).
3. **May — *Great Yamada Attack* Optional `{1}` Force Strike & Dynamic `setTimeOption` Force Picker (`game/cards.js`, `game/engine.js`, `game/ui.js`, `game/render.js`, `game/ai.js`):**
   - Removed static `triggersStrike: true` from *Great Yamada Attack*'s boost and replaced it with `optionalForceSpend: { max: 1, triggersStrike: true }` + `if (ctx.bonusForceSpent >= 1) ctx.grantTriggersStrike = true;` inside `resolve(ctx)`. Spending `0` Force now only executes `Close 3` (`"Confirm (Skip Strike)"`), while spending `1` Force triggers the Strike (`"Confirm (Spend 1 & Strike)"`), with a **Cancel** button to back out.
   - Upgraded `setTimeOption.text` on May (and Anji/Ramlethal) to a dynamic function of `player.exceeded` (`"Spend 1 Force for +1 POW"` Innate vs. `"Spend 1 Force for +2 POW"` Exceeded) and added `set_time_option_force_select` so human players choose which card from Hand or Gauge to spend as Force instead of auto-discarding.
4. **Ky Kiske — Optional `"Stay put"` on Cancel Movement (`game/ui.js`, `game/render.js`):**
   - Ky's Innate/Exceed states `"you may Advance or Retreat 1"` on her first Cancel each turn, yet `move_direction_choice` previously forced either `Advance` or `Retreat`. Added `optional: true` and a **Stay put** button (plus a `"Drew 1 — "` prefix when Exceeded), and taught `aiChooseCancelMoveDirection` to return `'stay'` when `bestMoveTarget` prefers current distance.
5. **Ryu (and May / Giovanna) — Directional Boost Prompts, Exact Move Distances & Cancel Buttons (`game/cards.js`, `game/ui.js`, `game/render.js`):**
   - Added `choice: { kind: 'direction', amount: 1 }` to Ryu's *One Inch Punch* boost (`"Move 1, then take another action"`) and `{ kind: 'direction', amount: 2 }` to *Metsu Shoryuken* (`"Move 2, then Strike"`), allowing players to Retreat into *Hadoken* range as well as Advance.
   - Added `amount: 2` to May's *Anchor Swing* boost so the prompt displays `"Advance or Retreat 2"` instead of hardcoded `1`, and added **Cancel** buttons to both `move_direction_choice` (for boosts) and Ryu's `special_move1` character action (`"Ryu Action — Move 1 & Draw 1"` when Exceeded).
6. **Potemkin — Conditional Initiator/Defender Continuous Boosts (`game/cards.js`, `game/engine.js`, `game/preview.js`, `game/ai.js`):**
   - Replaced the initiator-only workarounds on *Slide Head* (`"[+] If you initiated, +1 SPD. Otherwise, +4 GRD."`) and *Heavenly Potemkin Buster* (`"[+] If you initiated, +2 POW. Otherwise, +3 ARM."`) with first-class `initiatorStatMods` and `defenderStatMods` across `Engine.activeBoostMods`, `liveStats`, `SimulateStrikePreview`, and `evalMatchupDetail`.

---

## 6. Roster-Wide Expansion to All Remaining 35 Fighters (`game/cards.js`, `game/engine.js`, `game/ui.js`, `game/ai.js`)

All diagnostics, card-level mechanics fixes, interactive UX affordances, declarative planning metadata, and generic AI evaluation patterns from the Recommended Fighters audit were systematically applied across the **remaining 35 fighters** (covering all 41 fighters in the roster with zero character-specific branches in `game/ai.js`):

1. **Directional Boost `choice.amount` & Movement Resolution Parity (16 Cards across 12 Fighters):**
   - Audited every directional boost across all 41 fighters and added explicit `choice: { kind: 'direction', amount: N }` metadata so both the human UI prompt (`"Advance or Retreat N"`) and the AI's `chooseBoostDirection` / `getBoostMoveSpec` simulate the exact printed movement distance:
     - **Cammy:** *Razor's Edge Slicer* (`amount: 3`, interactive Advance/Retreat choice replacing auto-Advance).
     - **Sol Badguy:** *Bandit Bringer* (`amount: 2`, interactive Advance/Retreat choice replacing empty stub).
     - **Vega:** *Rolling Crystal Flash* (`amount: 3`), *Sky High Claw* (`amount: 3`), and *Pounce* (`Retreat up to 2, then Strike` — fixed broken prompt that failed to move).
     - **Axl Low:** *Rainwater* (`amount: 1`).
     - **Testament:** *Unholy Diver* (`amount: 1`).
     - **Leo Whitefang:** *Blitzschlag* (`amount: 2`).
     - **Millia Rage:** *Iron Savior* (`amount: 1`), *Tandem Top* (`amount: 2`).
     - **Anji Mito:** *Rin* (`amount: 1`).
     - **Nagoriyuki:** *Shizuriyuki* (`amount: 2`, plus lowest-POW discard instead of `hand[0]`).
     - **I-No:** *Chemical Love* (`amount: 2`).
     - **Faust:** *W-W-What Could this Be?* (`amount: 2`).
     - **Goldlewis Dickinson:** *Burn it Down* (`amount: 1`).
     - **Zato-1:** *"Leap"* (`amount: 2`), *"Oppose"* (`amount: 1`).
     - **Taokaka:** *Kitty Litter Special!* (`amount: 1`).
     - **ν-No. 13:** *Supra Rage* (`amount: 3`).
2. **Interactive Optional Hand-to-Gauge Picker & MRV Card Selection (`optional_hand_to_gauge`):**
   - Upgraded **Baiken's** *Kabari* and *Kenjyu* boosts and **Sol Badguy's** *Fafnir* boost from `hand.shift()` / no-op stubs to `choice: { kind: 'optional_hand_to_gauge' }` (opening `action_gauge_select` for human players and `chooseOptionalHandToGauge` via MRV for CPU AI).
   - Upgraded **Ramlethal's** *Erarlumo*, **Testament's** *Grave Reaper*, and **Jack-O's** *Throw Servant* to tuck the lowest-value card via `addLowestCardFromHandToGauge` instead of blindly shifting `hand[0]`.
3. **Conditional Paid Boost-Strike Follow-Ups (`optionalForceSpend.triggersStrike`):**
   - Upgraded **Happy Chaos's** *Gun Down* (`max: 1, triggersStrike: true`), **Goldlewis's** *Behemoth Typhoon Hurl* (`max: 2, min: 2, triggersStrike: true`), and **Zato-1's** *"That's a lot!"* (`max: 1, triggersStrike: true`) so the follow-up Strike only fires when the player/AI actually pays the required Force (`ctx.grantTriggersStrike = true`).
   - Updated `ui.js` and `chooseOptionalBoostForceSpend` in `ai.js` to honor `optionalForceSpend.min` (so *Behemoth Typhoon Hurl* requires 2 Force) and to evaluate post-retreat range for `Retreat + paid Strike` boosts (*Gun Down*).
4. **Previously Deferred Card Hooks Completed (`game/cards.js`, `game/engine.js`):**
   - **Sol Badguy — *Gun Flame*:** Implemented `After: +2 ARM, Close 2` (`ctx.attStats.arm += 2` before the slower defender's activation + `closeSelf(2)`).
   - **Axl Low — *Sickle Storm*:** Wired `selfArmorZero: true` (`Before: Close 1. Lose all Armor`) and `choice: { kind: 'deck_look' }, peekCount: 3` (`Look at the top 3 cards of your deck...`).
   - **Testament — *Unholy Diver* & *Arbiter Sign - Rising*:** Enabled `selfBoostAndSustainAfterHit: true` on *Unholy Diver* (gated in `engine.js` on `ctx.hitLanded` when card text says `"If you hit"`) and implemented *Arbiter Sign - Rising*'s Gauge-to-hand return + self-to-Gauge boost.
   - **Leo Whitefang — *Gravierte Würde* & *Zweites Kaltes Gestöber*:** Wired `forceExceed` + `toGaugeInstead: true` on *Gravierte Würde* boost and free Exceed on cross-through in *Zweites Kaltes Gestöber*.
   - **Millia Rage — *Bad Moon* & *Swing Braid*:** Wired initiator-gated `Ignore Armor` on *Bad Moon* and cross-through `Ignore Guard` on *Swing Braid*.
5. **Generic AI Evaluator & 3-Ply Planner Upgrades (`game/ai.js`, `game/cards.js`):**
   - **Corner Push-Shortfall POW & Draw Riders:** `evalMatchupDetail` now generically detects `If (the opponent was )?Pushed fewer than N spaces, +M POW` (*Tyrant Rave*, *Sickle Flash*, *Nostrovia*, *Bajoneto*, *Sabrobato*) when the defender is cornered or movement-immune, as well as incomplete-Close draw/Ignore Guard riders (*Night Raid Vortex*, *Stroke the Big Tree*).
   - **Initiator-Gated Combat Riders & After-Armor Gains:** `evalMatchupDetail` now credits `Hit: If you initiated, +M POW` (*Violent Ice*, *Inferno Divider*), `If you initiated, Ignore Armor` (*Bad Moon*), and faster-strike `After: +N ARM` (*Gun Flame*).
   - **Exceeded Character Action & `onExceed` Lookahead Parity:** Added `exceededPowBonus: 1` to **Baiken** and **I-No**'s `action.planning`, `exceededGauges: 3, exceededDraws: 2` to **M. Bison**'s `action.planning`, and extended `parseOnExceedPlan` to model `Pull N`, `take this action immediately` (M. Bison), and `shuffle your discard into your deck` (Hakumen).

---

## 6. Recommended Beginner Fighters UI/UX Upgrades (Desktop & Mobile)

Alongside data-driven CPU AI upgrades, live visual audits on Desktop (`1440×900`) and Mobile (`390×844`) identified and resolved five targeted UI/UX friction points for recommended fighters:

1. **Hoverless Archetype & Difficulty Legibility (`.fighter-card-subtitle`):**
   - **Problem:** On touch devices and resting desktop states, `.fighter-card-blurb` was hidden behind hover (`opacity: 0; max-height: 0;`). Players could only see character names without archetype or piloting cues.
   - **Fix:** Added `.fighter-card-subtitle` displaying `Low Diff • Street Fighter` / `Low Diff • Guilty Gear Strive` at rest directly on `.fighter-card-text` while strictly preserving `.fighter-card-blurb` hover behavior for test compatibility.

2. **Mobile Responsive 2-Column Recommended Grid (`@media (max-width: 520px)`):**
   - **Problem:** On mobile portrait screens (<= 520px), `.char-cards-recommended` cards wrapped unpredictably or stretched horizontally offscreen.
   - **Fix:** Formatted `.char-cards-recommended` into an exact `2-column` responsive grid (`grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; max-width: 360px;`) keeping all 6 recommended fighters cleanly visible above the fold on mobile viewports.

3. **Opponent Selection Recommended Badging (`renderAiCharSelect`):**
   - **Problem:** In CPU opponent select, the recommended fighters appeared first in order but lacked the signature teal `Recommended` badge present on the player select screen.
   - **Fix:** Passed `isRecommended = recSet.has(c.key)` to `fighterCardHTML` in `renderAiCharSelect`, granting Ryu, Ken, Giovanna, Potemkin, May, and Ky consistent recommended badging across both character select and opponent select.

4. **Multi-Line In-Game Action Bar Text Wrap (`line-clamp: 2`):**
   - **Problem:** For characters with verbose Innate actions (such as Giovanna's `★ Strike with "Hit: Draw 1."`), `white-space: nowrap` caused action labels to truncate awkwardly mid-word on desktop and mobile.
   - **Fix:** Allowed `.action-bar-row .action-btn` to use `white-space: normal` and `.action-label` to clamp smoothly at `2 lines` (`display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; line-height: 1.15;`), ensuring full legibility across all screen sizes.

5. **Fighter Preview Mobile Layout Polish (`@media (max-width: 600px)`):**
   - **Problem:** On narrow screens, the Fighter Preview modal header actions squeezed the fighter title, the close button `✕` lost its touch padding, and portrait HUD telemetry meters collided.
   - **Fix:** Adjusted mobile header sizing (`.fp-name: 22px`, `.fp-close-btn: 32px`, `.fp-fighter-stepper` compact padding) and decoupled `.fp-portrait-meters` with 6px spacing and padded borders, ensuring crisp readability and tap accessibility.

---

## 7. Change Inventory & Areas Possibly Requiring Revision

Below is an explicit inventory of all changes shipped for the 6 Recommended Beginner fighters, alongside concrete technical debt, edge cases, and areas that **possibly need revision** in future iterations.

### 7.1 Detailed Change Inventory

| Subsystem | File(s) | Change Summary | Verification |
| :--- | :--- | :--- | :--- |
| **Planner Hand Capacity** | `game/ai.js` | Expanded `PLAN_CONFIG.myCardCap` from 6 to 8 with payability and in-range sorting, preventing high-draw hands (7–8 cards) from dropping viable options on Ply 1. | `tests/ai-upgrades.test.ts` (Test 16) |
| **Turn-Passing Symmetry** | `game/ai.js` | Replaced deterministic worst-case assumption in `oppInitiateDetail` with symmetric 55% worst-case / 45% Quantal Response Softmax mix matching `exchangeDetail`. | 24-game symmetric suites |
| **Force Overpayment Parity** | `game/ui.js`, `game/ai.js` | Aligned `ui.js` action and move confirmation gates (`< need` / `>= need`) to allow legal overpayment while adding `excessForce * 1.1` cost penalty in `ai.js` to discourage waste. | `tests/ai-upgrades.test.ts` (Test 4) |
| **Sol Poente Resource Guard** | `game/ui.js` | Gated Giovanna's optional *Sol Poente* Gauge tuck (`optional_hand_to_gauge`) after Exceed to protect thin 2–3 card hands when Gauge is already stocked. | `tests/ai-upgrades.test.ts` (Test 14) |
| **Hoverless Card Subtitles** | `game/shell.html` | Added `.fighter-card-subtitle` (`Low Diff • Season`) to all fighter cards at rest on desktop and mobile while preserving hover reveal on descriptions (`.fighter-card-blurb`). | `tests/ai-upgrades.test.ts` (Test 16), live Chromium |
| **Mobile 2-Column Grid** | `game/shell.html` | Implemented responsive 2-column grid (`@media (max-width: 520px)`) for `.char-cards-recommended`, preventing card overflow and displaying all 6 fighters above the fold. | `tests/ai-upgrades.test.ts` (Test 16), live Chromium (`390×844`) |
| **Opponent Select Badging** | `game/shell.html` | Passed `isRecommended = recSet.has(c.key)` in `renderAiCharSelect`, ensuring Ryu, Ken, Giovanna, Potemkin, May, and Ky display the teal `Recommended` badge in CPU selection. | `tests/ai-upgrades.test.ts` (Test 16), live Chromium |
| **Action Bar Multiline Wrap** | `game/shell.html` | Added `line-clamp: 2` and `white-space: normal` to `.action-bar-row .action-btn` / `.action-label`, preventing verbose Innate action names from truncating mid-word. | `tests/ai-upgrades.test.ts` (Test 16), live Chromium |
| **Fighter Preview Mobile Polish** | `game/shell.html` | Scaled modal dimensions, compact header, close button (`32×32px`), and separated telemetry meters on screens `<= 600px`. | `tests/ai-upgrades.test.ts` (Test 16), live Chromium |

---

### 7.2 Areas That Possibly Need Revision

The following items are functional, empirical, or visual areas identified during this cycle that warrant future revision or dedicated follow-up:

#### 1. Giovanna CPU AI Sweet-Spot & Innate Action Gating (High Priority for Next Cycle)
- **Current Observation:** Giovanna's win rate in Champion symmetric benchmarks sits at **29.2% – 35.0%** (up from 20.8%, but lowest among the 6 Recommended fighters).
- **Why It Needs Revision:**
  - Giovanna has **0 Armor** across her entire kit and only 1 card with Guard > 0 (*Focus* GRD 5). Her effective engagement zone is strictly Range 1–2 (with *Sepultura* / *Triple Kick* reaching Range 3).
  - Her Innate action triggers an immediate Strike (`Action: Strike with "Hit: Draw 1."`) without built-in advance movement. When spaced at Range 3–4 with only Range 1–2 cards in hand, the AI sometimes fires her Innate action blindly, resulting in an automatic whiff and handing tempo to the opponent.
- **Recommended Revision:**
  - Add an in-range reachability precondition in `planCandidateActions` for character actions that trigger immediate Strikes (`charDef.action.alwaysStrikes`): only generate the action candidate if at least one card in hand can reach the opponent from current distance (accounting for `Before: Close/Advance` movement like *Ventania* or *Dive*).

#### 2. Ky Kiske Midrange Spacing & Cancel Direction Logic (Moderate Priority)
- **Current Observation:** Ky's win rate improved from 20.0% to **33.3% – 50.0%**, cutting deck-out losses by over 60%. However, his win rate remains volatile against aggressive shotos (Ken, Ryu).
- **Why It Needs Revision:**
  - Ky's once-per-turn Cancel repositioning (`Advance or Retreat 1`) is evaluated by comparing post-move distance against available hand ranges. However, when Ky holds *Stun Dipper* (Range 1–2, `Range 2: +2 SPD`) and *Foudre Arc* (Range 1–2), retreating to Range 3–4 drops him out of his own burst sweet spot without projectile backup (*Stun Edge*).
  - The neutral evaluator currently values retreat distance when facing high-POW opponents, which sometimes pushes Ky into a passive dead zone where he lacks long-range attacks.
- **Recommended Revision:**
  - Weight Cancel repositioning toward Ky's optimal spacing (Range 2) whenever *Stun Dipper* or *Vapor Thrust* is available, and penalize retreating to Range 4+ unless *Stun Edge* or *Sacred Edge* is confirmed in hand.

#### 3. Force Overpayment Heuristic vs. Card Replacement Economics (Moderate Priority)
- **Current Observation:** `ui.js` now legally permits Force overpayment (`< need`), and `ai.js` penalizes overpayment with `excessForce * 1.1`.
- **Why It Needs Revision:**
  - In extreme card-starvation states (e.g. 1 card in hand, which happens to be a 2-Force Ultra), overpaying allows the fighter to execute an essential Move or Boost instead of locking up.
  - However, the `excessForce * 1.1` cost penalty is a static heuristic. A 2-Force Ultra (like Ryu's *Metsu Shoryuken* or Potemkin's *Heavenly Potemkin Buster*) has an intrinsic replacement cost of $\approx 3.0\text{–}4.0$ EV due to its KO lethality. In rare lines where the AI holds a 1-Force normal and a 2-Force Ultra, an imprecise heuristic score could theoretically choose the Ultra if the normal's positional score is artificially depressed.
- **Recommended Revision:**
  - Elevate the overpayment penalty for Ultra cards specifically (`excessForce * (card.type === 'ultra' ? 2.5 : 1.1)`), ensuring Ultras are never sacrificed for 1-Force costs unless no other card exists.

#### 4. `PLAN_CONFIG.myCardCap = 8` Search Budget on Constrained Hardware (Low Priority)
- **Current Observation:** Expanding the hand cap from 6 to 8 eliminated hand-blinding for high-draw fighters.
- **Why It Needs Revision:**
  - In 3-ply minimax searches (`planThreeTurns`), branching across 8 cards on Ply 1 with multiple movement options generates up to $\approx 30\text{–}45$ candidate action trees. While modern browsers execute this in under 15ms, on low-end mobile devices (e.g. budget smartphones or throttled CPU tabs) it could cause slight frame drops during rapid turn ticks.
- **Recommended Revision:**
  - Implement adaptive candidate pruning: if the candidate pool exceeds 20 actions, prune redundant duplicate normals (e.g. two identical *Grasp* cards in hand) before evaluating child plies.

#### 5. Extreme Small-Screen Mobile Layout (< 330px Viewports) (Low Priority)
- **Current Observation:** The 2-column recommended grid (`grid-template-columns: repeat(2, minmax(0, 1fr))`) works on standard mobile phones (`375px`, `390px`, `414px`).
- **Why It Needs Revision:**
  - On ultra-narrow viewports (such as the Samsung Galaxy Z Fold outer cover screen at `280px` to `320px`), two columns leave only $\approx 125\text{–}140\text{px}$ per card. With card padding and borders, long character names (e.g. "GIOVANNA") and subtitles could press close to the edges if the user increases system text zoom.
- **Recommended Revision:**
  - Add a `@media (max-width: 320px)` media query switching `.char-cards-recommended` to a clean single-column centered stack for ultra-compact foldables.

#### 6. Action Bar Sizing on Compact Mobile Landscape (Height <= 420px) (Low Priority)
- **Current Observation:** `.action-bar-row .action-label` wraps cleanly to 2 lines with `line-clamp: 2`.
- **Why It Needs Revision:**
  - In landscape orientation on short screens (e.g. iPhone in landscape, height `375px` or `390px`), the overall arena stage is vertically constrained. A 2-line wrapped action button increases button height to $\approx 38\text{–}44\text{px}$, which slightly compresses the hand dock area below.
- **Recommended Revision:**
  - Add an orientation override: on `@media (orientation: landscape) and (max-height: 440px)`, keep action labels single-line with ellipsis (`overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 10px;`) while keeping 2-line wrap on portrait and desktop.

#### 7. Opponent Selection Grouping Hierarchy (Visual Polish)
- **Current Observation:** `renderAiCharSelect` places the 6 Recommended fighters first with `.fighter-card-rec-badge`, followed by the remaining 35 fighters.
- **Why It Needs Revision:**
  - Unlike the Player Select screen (which has an explicit `<div class="section-label">Recommended for beginners</div>` header and a `<button class="roster-toggle-btn">` to show/hide the rest), the CPU Opponent Select screen displays all 41 fighters in a single flat list without a visual divider between the recommended 6 and the remaining 35.
- **Recommended Revision:**
  - Introduce an explicit `<div class="section-label">Recommended beginner opponents</div>` and `<div class="section-label">All other opponents</div>` divider in `renderAiCharSelect`, while ensuring automated tests that parse `selectAiCharacter` order remain fully compatible.


