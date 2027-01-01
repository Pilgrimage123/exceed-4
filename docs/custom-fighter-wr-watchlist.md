# Custom Fighter Win-Rate Watchlist (Post-Mechanics & AI Fix Pass)

The following **Custom Fighters** (`isCustom: true`) have had **Rules Oracle**, UI, or **Modern Planner** mechanics/belief/policy fixes applied in this pass. Because these changes directly alter legal lines, card economy, or opponent belief/payoff modeling, their previously recorded `Champion` win rates are **suspect** and should be re-benchmarked with `npm run ai:benchmark`.

| Fighter | Prior Benchmark Reference | Changed Mechanics / AI Behavior | Expected Direction of WR Impact |
| :--- | :--- | :--- | :--- |
| **Balrog** | `69.4%` (`50–22`) in [`docs/balrog-ehonda-juri-next-fixes.md`](./balrog-ehonda-juri-next-fixes.md) | 1. Unified `Charge Punch` on **no draw** (`drawAfter: false`) across UI/engine/AI.<br>2. Fixed Water-Fill `familyCaps` vs. `colCaps` clamping in `strike-resolver.ts` so high-prior Charged Cards aren't under-weighted.<br>3. Fixed `createLegacyAiPolicy.chooseStrike` empty-hand Charged Card illegal `wildswing`.<br>4. Preserved `revealedHand` in Layer 1 when `hasChargedCard` is true. | **Mixed / Likely Slight Downward in Human vs. AI, Slight Upward for Enemy CPU:** Removing the stray human-UI draw removes an unfair +1 card advantage; fixing Water-Fill `familyCaps` and `revealedHand` improves Enemy CPU / opponent play. |
| **Juri Han** | `58.3%` (`42–30`) in [`docs/balrog-ehonda-juri-next-fixes.md`](./balrog-ehonda-juri-next-fixes.md) | 1. Fixed opponent Juri Wild Swing payoff in Harsanyi CFR+ (`strike-resolver.ts`) to use non-Fuha payoff instead of max-Fuha-spent hand column.<br>2. Added Juri `card.fuha.rangeMaxBonus` awareness to Layer 1 Bayesian `CardPool.canReach`.<br>3. Fixed `evaluatePostStrikeState` argument order in `balrog-juri.test.ts` (note: live evaluator already received `CHARACTERS` in `policy.ts`). | **Slight Shift (Opponent Model Accuracy):** Opponents will no longer over-respect Juri Wild Swings as Fuha-boosted, while Layer 1 beliefs accurately track Fuha range extensions. |
| **Blanka** | [`docs/blanka-dhalsim-balance-audit.md`](./blanka-dhalsim-balance-audit.md) | 1. Preserved `followUpStrike: false` in `src/ai/layer3/policy.ts` so Exceeded Blanka can cross over without being forced into a Strike.<br>2. Added KO early-return in `activateStep` after `onWasHitAtRange1` (no post-KO Stun or `after` hooks). | **Upward (Slight):** Exceeded Blanka IS-MCTS can now execute non-striking pass-throughs (`followUpStrike: false`) as intended, and Range-1 retaliation KOs no longer trigger spurious post-KO effects. |
| **Dhalsim** | [`docs/blanka-dhalsim-balance-audit.md`](./blanka-dhalsim-balance-audit.md) | 1. Switched `Yoga Mummy` boost from forced-2 `direction` to `self_move_up_to` (`max: 2`).<br>2. Preserved `act.boostChoice` in `src/ai/layer3/policy.ts` (e.g., `Yoga Float` direction).<br>3. Added `+1~1 RNG` Normals and `Yoga Teleport` awareness to Layer 1 Bayesian Updater.<br>4. Deduplicated `spendCrit` columns under free Critical (Exceeded Dhalsim at Range 3+).<br>5. Synced `knownDeckTop`/`knownDeckBottom` across `Yoga Meditation` / `Agni's Discipline` (`resolveDeckArrange`). | **Upward / Sharper:** `Yoga Mummy` gains 0/1/2 spacing flexibility, `Yoga Float` IS-MCTS direction choices are no longer overwritten, and CFR+ no longer splits probability mass on duplicate free-Critical columns. |
| **E. Honda** | `70.8%` (`51–21`) in [`docs/balrog-ehonda-juri-next-fixes.md`](./balrog-ehonda-juri-next-fixes.md) | 1. Added KO early-return in `activateStep` after `Edge of the Dohyo` Hit-phase Push KO.<br>2. Deduplicated `spendCrit` columns when `Yokozuna's Pride` grants free Critical. | **Neutral to Slight Upward (Opponent/CFR+ Accuracy):** Eliminating duplicate `spendCrit` columns tightens CFR+ convergence when `Yokozuna's Pride` is active. |

## 2026-12-26 — Full 32-Custom-Fighter Fun, Tactical Logic & Balance Pass

All 32 **Custom Fighters** received P0 bugfixes, Modern Planner AI fixes, and Tier A–C balance/fun adjustments (see [`docs/custom-fighters-fun-tactical-balance-audit.md`](./custom-fighters-fun-tactical-balance-audit.md) and [`ADR-0020`](./adr/0020-custom-fighter-power-budget-and-counterplay-guardrails.md)). **Live Balance Gauntlet benchmarks were skipped in this pass** and should be run next to establish fresh `Champion` win-rate baselines:
- **Priority re-benchmark (Tier A):** `urien`, `gouken`, `rachel`, `kitana`, `kenshi`, `sonya`, `tyris`, `rashid`, `fang`
- **Secondary re-benchmark (Tier B):** `mai`, `scorpion`, `baraka`, `ibuki`, `makoto`, `raiden`, `liukang`, `rose`, `kimberly`, `deathadder`
- **Polish verification (Tier C):** `birdie`, `dhalsim`, `subzero`, `johnnycage`, `slayer`, `laura`, `axbattler`, `gilius`, `balrog`, `juri`, `ehonda` (`goro` remains frozen at `52.8%`; `blanka` stats unchanged)

## 2026-12-26 — Option B Archetype Rebalance (5 Custom Fighters Redesigned)

Five previously `rushdown` Custom Fighters were mechanically redesigned into less represented archetypes (`χ²: 7.45 → 0.93`, `R+M: 39.7% → 32.9%` across `N = 73`):
- **Priority re-benchmark (Full Archetype Redesign):** `slayer` (`rushdown → counter`), `laura` (`rushdown → grappler`, `attackStatModsDynamicRange: true`), `johnnycage` (`rushdown → counter`), `makoto` (`rushdown → counter`, plus ADR-0020 boost & Astral Heat fixes), `juri` (`rushdown → setup`, `≥ 2` Fuha `+1 GRD` threshold).

## 2026-12-31 — Golden Axe Quartet: Level 1 Ready-to-Play Certified (`4/4 ✅`)

All four Golden Axe fighters completed cross-layer parity audits, **Hostile Boost** ownership fixes, **Strike Preview** parity (`effectiveStats.oppMovementImmune`), declarative **Modern Planner** updates, and Gilius's **Option A** tune, then passed **Level 1** screening against the 12-fighter **Balance Gauntlet** (`runs=1/seat, rollouts=16, n=24/fighter, 0 illegal fallbacks, 0 draws`; see [`docs/golden-axe-audit-experience-and-certification.md`](./golden-axe-audit-experience-and-certification.md)):
- **`axbattler`** (`footsies`): `10–14–0` (**`41.7%`**, `P1 25.0% / P2 58.3%`, `avgLifeDiff -2.25`) — **Level 1 Certified ✅**
- **`tyris`** (`setup`): `12–12–0` (**`50.0%`**, `P1 41.7% / P2 58.3%`, `avgLifeDiff +2.04`) — **Level 1 Certified ✅**
- **`gilius`** (`counter`, post-Option A): `13–11–0` (**`54.2%`**, `P1 58.3% / P2 50.0%`, `avgLifeDiff +0.21`; up from `29.2%`) — **Level 1 Certified ✅**
- **`deathadder`** (`grappler`): `14–10–0` (**`58.3%`**, `P1 41.7% / P2 75.0%`, `avgLifeDiff +1.46`) — **Level 1 Certified ✅**

## Recommended Follow-Up
Run `npm run ai:benchmark` (`--mode=balance --runs=5 --rollouts=64`) once ready to establish fresh post-fix `Champion` win-rate baselines.
