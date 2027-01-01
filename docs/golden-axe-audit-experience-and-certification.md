# Golden Axe Quartet — Audit Experience & Level 1 Ready-to-Play Certification

**Date:** 2026-12-31  
**Fighters:** `axbattler` (**Ax Battler**), `tyris` (**Tyris Flare**), `gilius` (**Gilius Thunderhead**), `deathadder` (**Death Adder**)  
**Status:** **Level 1 (`Playable`) + `screened` Balance Status (4/4 ✅)**  
**Companion Docs:** [`./fighter-certification-registry.md`](./fighter-certification-registry.md) · [`./adr/0028-fighter-readiness-certification-and-balance-status.md`](./adr/0028-fighter-readiness-certification-and-balance-status.md) · [`./golden-axe-characters-design.md`](./golden-axe-characters-design.md) · [`./fighter-ai-audit-playbook.md`](./fighter-ai-audit-playbook.md) · [`./custom-fighter-wr-watchlist.md`](./custom-fighter-wr-watchlist.md) · [`../GLOSSARY.md`](../GLOSSARY.md)

---

## 1. Level 1 (`Playable`) Ready-to-Play Certification

**Level 1 (`Playable`)** is the baseline **Fighter Readiness Tier** certifying that a fighter is mechanically faithful, cross-layer consistent, localized, portrait-approved, and stable under **Enemy CPU** / **Modern Planner** play (`0` illegal fallbacks, `0` draws). Because Golden Axe are **Custom Fighters**, they also hold **`screened` Balance Status** inside the `40%–60%` **Balance Gauntlet** band (`n = 24` games/fighter, `rollouts=16`). Under [ADR-0028](./adr/0028-fighter-readiness-certification-and-balance-status.md), advancing them to **Level 2 (`Vetted`)** requires both the two-pass self-play & opponent-counterplay audit and **`balanced` Balance Status** (`runs=5, rollouts=64`, `n >= 72` games/fighter).

### Certification Gate Checklist

| Gate | Requirement | Result |
| :--- | :--- | :---: |
| **Rules Oracle & 6-Layer Parity** | `0` 72-position reachability mismatches (Innate/Exceed, Init/Def, Boost-in-Play); `0` Engine-vs-**Strike Preview** damage mismatches vs `Block`; **Hostile Boost** ownership parity; `ADR-0020` boost discipline; 30-card `2×8` Normal decks; `validate-card-schema.mjs`, `native:export-roster` (`94` fighters), `build:game` green | **PASS ✅** |
| **Strike Preview & Bilingual i18n** | Complete EN + CS **Locale Overlay** (`tests/i18n.test.ts` green); `effectiveStats.oppMovementImmune` parity; Ax Battler `pushDrawCards` & `Grasp` hints; Gilius `wasHit` conditional badge | **PASS ✅** |
| **Modern Planner & Budgets** | Declarative, `WeakMap`-cached hot paths (`Phi_post < 2 µs`, `V_leaf < 5 µs`); zero fighter-key hardcoding in `src/ai/`; `ADR-0004` `Proxy` isolation; strict zero-sum antisymmetry; `0` illegal fallbacks, `0` draws | **PASS ✅** |
| **Level 1 Screening Balance** | `n = 24` games/fighter vs 12-fighter **Balance Gauntlet** (`Modern Champion` vs `Modern Champion`, `runs=1/seat, rollouts=16`), all fighters within `40%–60%` WR | **PASS ✅** |

### Per-Fighter Level 1 Scorecard (`n = 24` games/fighter, `rollouts=16`, `workers=8`)

| Fighter (`key`) | Fighter Archetype | W–L–D | Win Rate | 95% Wilson CI | P1 / P2 WR | Avg Turns | Avg Life Diff | Illegal | Certification |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Ax Battler** (`axbattler`) | `footsies` | `10–14–0` | **41.7%** | `[24.5%, 61.2%]` | `25.0% / 58.3%` | `39.8` | `-2.25` | `0` | **Level 1 ✅** |
| **Tyris Flare** (`tyris`) | `setup` | `12–12–0` | **50.0%** | `[31.4%, 68.6%]` | `41.7% / 58.3%` | `33.4` | `+2.04` | `0` | **Level 1 ✅** |
| **Gilius Thunderhead** (`gilius`)* | `counter` | `13–11–0` | **54.2%** | `[35.1%, 72.1%]` | `58.3% / 50.0%` | `40.9` | `+0.21` | `0` | **Level 1 ✅** |
| **Death Adder** (`deathadder`) | `grappler` | `14–10–0` | **58.3%** | `[38.8%, 75.5%]` | `41.7% / 75.0%` | `35.1` | `+1.46` | `0` | **Level 1 ✅** |

_\*Gilius post-Option A ability tune; pre-tune baseline was `7–17–0` (**`29.2%` WR**, `P1 33.3% / P2 25.0%`, `avgLifeDiff -5.08`, `meanTurns 37.5`)._

### Archetype Splits (vs. 12-Fighter Balance Gauntlet)
- **Ax Battler:** `grappler 2–0 (100%)`, `counter 1–1`, `footsies 2–2`, `mixup 2–4 (33%)`, `rushdown 2–4 (33%)`, `zoner 1–3 (25%)`
- **Tyris Flare:** `footsies 3–1 (75%)`, `counter 1–1`, `grappler 1–1`, `mixup 3–3`, `zoner 2–2`, `rushdown 2–4 (33%)`
- **Gilius Thunderhead (post-Option A):** `zoner 4–0 (100%)`, `footsies 4–0 (100%)`, `counter 2–0 (100%)`, `mixup 2–4 (33%)`, `rushdown 1–5 (17%)`, `grappler 0–2 (0%)`
- **Death Adder:** `footsies 3–1 (75%)`, `mixup 4–2 (67%)`, `rushdown 4–2 (67%)`, `counter 1–1`, `zoner 2–2`, `grappler 0–2 (0%)`

### Golden Axe Head-to-Head (`12` games, pre-Option A)
- `axbattler vs tyris`: `1–1` · `tyris vs deathadder`: `1–1` · `gilius vs deathadder`: `1–1` · `axbattler vs deathadder`: `1–1` · `tyris vs gilius`: `1–1` · `axbattler vs gilius`: `0–2`

### Next Milestone: `balanced` Balance Status & Level 2 (`Vetted`)
Run high-sample **Balance Gauntlet** confirmation (`runs=5, rollouts=64`, `n = 120` games/fighter) to upgrade **Balance Status** from `screened` to `balanced` — which, alongside the two-pass self-play & opponent-counterplay audit, unlocks **Level 2 (`Vetted`)**:
```powershell
node scripts/benchmark-ai.mjs --mode=balance --fighters=axbattler,tyris,gilius,deathadder --runs=5 --rollouts=64
```
Watch items for Level 2: `axbattler` P1 seat split (`25.0%` vs `58.3%`), `deathadder` P2 seat split (`75.0%` vs `41.7%`), and `gilius` polarization spread (`100%` across `n=24` buckets).

---

## 2. Audit Experience & Reusable Engineering Lessons

### 2.1 Hostile Boost Ownership (`ownerId !== player.id`)
- **Finding:** `tyris.attackStatMods` and `tyris.onStrikeCleanup` (*Dragon Kindle*) checked `player.boostsInPlay.length > 0`, letting an opponent-attached **Hostile Boost** (e.g., Faust's `faust_snip_snip_snip`) grant Tyris `+1 POW, +1 SPD` and free **Gauge** brewing. In `game/preview.js`, `makeSimPlayer` also dropped `ownerId` when rebuilding `boostsInPlay` from `pub.boostKeys`.
- **Fix:** Formalized **Hostile Boost** in [`GLOSSARY.md`](../GLOSSARY.md); filtered Tyris's passive checks to `!b.ownerId || b.ownerId === player.id` in `game/cards.js`; propagated `ownerId` from `pub.boostEntries` in `game/preview.js` (`makeSimPlayer`) and filtered `hasOwnContinuousBoost`.

### 2.2 `expireToGaugeAtStartOfNextTurn` Semantics vs. Design Doc Drift
- **Finding:** `docs/golden-axe-characters-design.md` described `Magic Potion` (`expireToGaugeAtStartOfNextTurn: true`) as fueling *Dragon Kindle* at Strike Cleanup, and lagged live `game/cards.js` stats after `ADR-0020` #1 (`0F → 1F` on Tyris's 3 `sustainIfNotStunned` Boosts) and post-v2 balance edits.
- **Fix:** Preserved standard `expireToGaugeAtStartOfNextTurn` rules (consistent with `gg_spike`: goes to **Gauge** at turn start only if no Strike happens first, discarded at Strike Cleanup) and synced all 4 kit tables, averages, and notes in `docs/golden-axe-characters-design.md`.

### 2.3 Latent `stats.oppMovementImmune` Bug in Strike Preview (`game/preview.js`)
- **Finding:** Writing a `movementImmune` test for Ax Battler's `Grasp` Push-draw hint uncovered that `stats.oppMovementImmune` was **never defined** anywhere in `game/preview.js` (leaving 6 guards on `pushAway`, `pushToward`, `pullNoPass`, `grantsBeforePull`, `push_or_pull`, and `self_pull` permanently falsy), and `computeVisibleStats` called `computeVisibleBoostMods(oppPub)` without passing `simOpp`.
- **Fix:** Added `movementImmune` to `computeBoostModsFromPlayer` and `computeVisibleBoostMods`, exposed `effectiveStats.oppMovementImmune`, passed `simOpp` at `computeVisibleStats`, and gated Ax Battler's `Grasp` hint on `!isPushPullImmune(simOpp)`.

### 2.4 Five Declarative Modern Planner Fixes (+ Strictly-Dominated Move Pruning)
All fixes kept zero fighter-key hardcoding, `WeakMap` hot-path caching, and strict `ADR-0004` isolation:
1. **`pushDrawCards` (Ax Battler):** Rewarded Push (`direction: 'retreat'`) in `yield-policy.ts` (`grasp_move`) with a `reshuffleUsed && deck.length <= 1` self-mill guard; added `cardHasHitPush` draw credit and `movementImmune` counterplay in `ismcts.ts` rollouts; added `movementImmune` boost bonus vs `pushDrawCards` in `neutral-evaluator.ts`; surfaced `Draw 1` (deduped) / `Push → Draw 1` in `game/preview.js`.
2. **`attackStatModsDynamicRange` Live Range:** Evaluated post-`Before:` **Live Range** (`getCardBeforeMoveInfo`) in `getPublicThreatProfile` (`neutral-evaluator.ts`) and `pickFastRolloutStrikeSelection` (`ismcts.ts`) plus `charMod.ignoreArmor`/`ignoreGuard`. Exceeded Death Adder's `Crushing Judgment` now accurately threatens `9 POW` at Ranges `2–3` instead of `7`.
3. **Gilius `wasHit` Counter-Swing & `Storm Brace` Counterplay:** Added `WeakMap`-cached `attackBeforeHook` `wasHit` probing in `game/preview.js` (`If hit & not Stunned: +2/+3 POW` badge) and `ismcts.ts` rollout credit; added `toGaugeIfWasHitThisStrike` deterrent in `scoreOpponentBoostCounterplay`.
4. **Tyris `sustainIfNotStunned` + `onStrikeCleanup` Counterplay:** Added `hasCleanupBoostEngine` (`neutral-evaluator.ts`), initiating deterrent in `scoreOpponentBoostCounterplay`, `+0.55` `Dive`/boost-removal priority vs sustained boost engines, and fast-Stun rollout bonus in `ismcts.ts`.
5. **Range-1 Passive Pull/Close Boost Valuation & Free-Move Dominance:** Added `getR1PassiveSpikeBonus` (`force-pruner.ts`) so Death Adder's `Tyrant's Choke Slam` and `Golden Axe Shockwave` boosts value pulling foes from Range `2–3` into Range `1`. Also pruned strictly-dominated paid `Move` macros in `force-pruner.ts` when a cheaper bidirectional self-move Character Action (`advanceSelf` + `retreatSelf`, mill-safe) is legal — fixing `tests/layer3-ismcts.test.ts:164` (Ryu's `1F` Move 1 vs `0F` `Action: Move 1`).

### 2.5 Forensic Telemetry-Driven Tuning (Gilius Option A)
- **Diagnostic Probe (6-game `Modern Champion` combat logs vs `akuma`, `guile`, `ragna`, `hakumen`, `ramlethal`, `tager`):**
  - Exceed conversion was healthy (`5/6`, `83%`), ruling out Exceed starvation.
  - Gilius was **Stunned `18` times (`3.0`/gm)** vs only **`8` *Dwarven Grit* triggers (`1.33`/gm)** (`Iron-Beard Overhead` struck `0` times vs `5` boosts; `Storm Brace` went to **Gauge** `1` time).
  - **Root cause:** Defending-only `+1 GRD` (Innate) / `+1 ARM, +1 GRD` (Exceeded) left Gilius completely unfortified when forced to initiate with slow `SPD 2–3` attacks, and Innate defense had `+0 ARM`.
- **Fix (Option A — Normal-safe, zero card stat edits):** Extended Special/Ultra `+1 GRD` (Innate) and `+1 ARM, +1 GRD` (Exceeded) to apply both initiating and defending, plus `+1 ARM` when defending while Innate. Synced EN/CS/DSL/docs.
- **Outcome:** `29.2% (7–17, avgLifeDiff -5.08)` → **`54.2% (13–11, P1 58.3% / P2 50.0%, avgLifeDiff +0.21, illegal 0)`** (`+25.0 pp`).

### 2.6 Verification Summary
- `node scripts/validate-card-schema.mjs`, `npm.cmd run native:export-roster` (`94` fighters), `npm.cmd run build:game` (`exceed_poc.html`, `5,233,129` bytes), strict worker `tsc`, `npm.cmd run lint`, `npm.cmd run build` → **PASS (`0` errors)**.
- Test suites: `golden-axe.test.ts` (**9/9**), `strike-preview.test.ts` (**29/29**), `layer3-ismcts.test.ts` (**9/9**), `ai-opponent-awareness.test.ts` + `custom-fighters-audit.test.ts` (**50/50**), `calibration.test.ts` (**6/6**, `<2 µs Phi_post` / `<5 µs V_leaf`), `layer2-strike.test.ts` (**8/8**), `i18n.test.ts`, `native-protocol.test.ts`, `roster-consistency.test.ts` → **ALL PASS**.
