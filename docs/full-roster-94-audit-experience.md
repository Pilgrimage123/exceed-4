# 94-Fighter Roster Audit Experience & Differential Methodology

Field report and reusable audit methodology from our **second-generation, automated full-roster audit** across all **94 fighters** (`701` Specials/Ultras/Fatalities, `675` playable Boosts, and `9,392` live Engine-vs-Preview strike executions) in *Exceed Revival* — covering Official BlazBlue, Official Street Fighter, Official Guilty Gear Strive, Custom Street Fighter, Mortal Kombat, Golden Axe, Final Fight, and Streets of Rage.

> **Companion Docs:**
> - Wave 1–4 53-fighter baseline methodology: [`./fighter-audit-experience-and-methodology.md`](./fighter-audit-experience-and-methodology.md)
> - Failure-class catalog: [`./fighter-ai-audit-playbook.md`](./fighter-ai-audit-playbook.md)
> - Custom Fighter Definition-of-Done: [`./custom-fighter-authoring-lessons.md`](./custom-fighter-authoring-lessons.md)
> - Core ADRs: [`./adr/0018-custom-fighter-cross-layer-contract.md`](./adr/0018-custom-fighter-cross-layer-contract.md) · [`./adr/0020-custom-fighter-balance-and-boost-discipline.md`](./adr/0020-custom-fighter-balance-and-boost-discipline.md)

---

## 1. Why a New Audit Method Was Needed at 94 Fighters

At 53 fighters, manual per-fighter code review paired with unit tests caught most seam failures. By **94 fighters** (adding Mortal Kombat, Golden Axe, Final Fight, and Streets of Rage), **three subtle bug classes systematically slipped past per-fighter hand review**:

1. **Silent cross-phase drift between `Engine` and `SimulateStrikePreview`:** A character passive (`onPassThroughOpponent`) worked in `Before:` and `After:` in `game/preview.js`, and worked in `Hit:` in `game/engine.js`, but nobody noticed `preview.js`'s `hitEngine.advanceSelf` omitted the `onPassThroughOpponent` trigger — creating a real projected-damage mismatch only on one fighter (`guy`), only when Exceeded, only on one card (`guy_bushin_izuna_otoshi`), only at Range 1.
2. **Silent text-vs-code & ADR-0020 drift accumulated across waves:** Editing card stats or Boosts during balance passes left `boostText` disagreeing with `statMods`, left `continuous: true` Boosts missing the `[+]` UI marker, or introduced `1F [+] +2 POW` / `0F [+] +1 ARM, +2 GRD` custom Boosts that were strictly dominated by shared `NORMALS` (`Grasp` / `Spike`).
3. **Hidden Information Set leaks inside card hooks:** One-off card hooks (`hooks.after` top-deck peeks, `boost.resolve` hand-to-deck shuffles) mutated `deck` or `hand` directly without keeping `knownDeckTop`, `publicKnownDeckTop`, and `knownHandKeys` synchronized — invisible in normal play, yet corrupting the Modern AI's public belief state.

Manual reading does not reliably spot a 1-line omission in a 14,600-line `game/cards.js` or a 2,400-line `game/preview.js`. **Differential execution and semantic static-vs-runtime invariants** caught every single one in under 15 seconds.

---

## 2. The Seven Automated Probes We Ran

Instead of reviewing fighter-by-fighter, we swept **the entire 94-fighter roster orthogonally** with seven purpose-built probes:

| # | Probe | Scope | What It Checks | Runtime |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **Live Engine vs. Strike Preview Differential Oracle** | 94 fighters × all Specials/Ultras × (Innate/Exceed) × (Init/Def) × (Dist 1–4) = **9,392 live strikes** | Runs `SimulateStrikePreview.run()` from `getInformationSet('p1')`, then executes the exact same strike in `Engine.resolveStrikeSteps()` vs. `Block`. Compares predicted reach/whiff and predicted damage against actual life lost, plus crash count. | ~8s |
| **2** | **Live Boost Execution & Card Conservation Sweep** | All **675** non-Fatality Boosts across 94 fighters | Executes `Engine.playBoost()` on every card from a real hand with funded Force/Gauge, asserting `0` crashes and exact card-count conservation across all zones (`hand + deck + discard + gauge + boostsInPlay + sealed + opp.boostsInPlay`). | ~2s |
| **3** | **`onExceed`, `action.resolve`, & `alwaysMiss` Safety Sweep** | All 94 fighters | Executes every `character.onExceed` and `character.action.resolve` checking crashes and card leaks, and verifies `alwaysMiss` cards never lose defensive `ARM`/`GRD` in `attackStatMods`. | ~1s |
| **4** | **Text-vs-Code Semantic & ADR-0020 Scanner** | All 701 cards across 94 fighters | Parses EN `boostText` vs `boost.statMods`, checks `continuous: true` ↔ `[+]` prefix parity, flags ADR-0020 #1 (`0F` `sustainIfNotStunned`), flags ADR-0020 #2 (pure stat Boosts strictly dominated by `Grasp` / `Spike` / `Sweep`), and checks EN ↔ CS numeric/keyword parity. | <1s |
| **5** | **Information Set Hygiene Static Scan** | All `.hand.splice`, `.deck[...length - 1]`, `.deck.pop`, `.deck.concat` sites in `game/cards.js` | Verifies every direct hand/deck mutation updates `consumeKnownHandKey`, `knownHandKeys`, `knownDeckTop`, or `publicKnownDeckTop` appropriately. | <1s |
| **6** | **Strict Worker TypeScript Check** | `src/ai/worker/index.ts` (full `src/ai/**` graph) | Runs `tsc --ignoreConfig --allowImportingTsExtensions --noEmit --strict` to catch strict type drift invisible to loose bundler builds. | ~2s |
| **7** | **Headless Modern/Hard AI Stress Sweep** | 16 newest custom fighters (8 full matches, up to 180 turns) | Runs full `Engine.runHeadlessMatch(..., { difficulty: 'hard' })` checking clean termination, zero errors, and realistic turn counts / KO endings. | ~60s |

---

## 3. Concrete Bugs Found & Fixed (Catalog)

### Class A: Engine-vs-Preview Phase Ordering Drift
- **`guy_bushin_izuna_otoshi` (Guy, Exceeded, Range 1):**
  - *Symptom:* Differential probe flagged `expectedDmg: 2` (`4 POW - 2 ARM`) in `SimulateStrikePreview` vs `actualDmg: 3` (`5 POW - 2 ARM`) in `Engine`.
  - *Root cause:* In Exceed's strike sequence, `Hit:` hooks run **before** damage is applied. `Bushin Izuna Otoshi`'s `Hit: Advance 1 (may move past)` crossed over the opponent at Range 1, firing `CHARACTERS.guy.onPassThroughOpponent` and setting `guyExceedPassThroughPow = 1`, which `game/engine.js:6388` added to `ctx.powBonus` before damage math. `game/preview.js` wired `onPassThroughOpponent` in `Before:` and `After:`, and read `guyExceedPassThroughPow` after `Before:`, **but forgot to fire `onPassThroughOpponent` inside `hitEngine.advanceSelf` and forgot to apply the post-`Hit:` delta**.
  - *Fix:* Wired `r.didCrossUp` → `char.onPassThroughOpponent` in `hitEngine.advanceSelf`, tracked `guyPassThroughPowApplied` so the bonus is never double-counted between `Before:` and `Hit:`, and added the post-`Hit:` delta before damage calculation.
- **`shiva` (`defendingSpeedWinBonus`) Conditional Preview Visibility:**
  - *Symptom:* Differential probe flagged `+2` damage across all 7 Shiva cards when defending against `Block` (`SPD 0`). This is legitimately opponent-Speed-dependent (Preview only knows public state), **but** defending Shiva players received no conditional hint in the Strike Preview panel.
  - *Fix:* Added an explicit conditional effect badge in `game/preview.js` when `!isInitiator && char.defendingSpeedWinBonus`: `If faster (Defending): +2 POW, Hit: Advantage`.

### Class B: Card Text vs. Executable Code Desync
- **`rashid_altair` (`game/cards.js` & `cs-cards-sf.js`):**
  - *Symptom:* `boostText` read `'[+] +1 ARM, +2 GRD.'` (and Czech `'[+] +1 Zbroj, +2 Obrana.'`) — which would also be strictly dominated by `Spike` (`0F [+] +1 ARM, +3 GRD.`) — while the executable code actually granted `statMods: { arm: 2, grd: 3 }`.
  - *Fix:* Aligned EN `boostText` to `'[+] +2 ARM, +3 GRD.'` and CS `boostText` to `'[+] +2 Zbroj, +3 Obrana.'`.
- **`roo_pouch_fake_out` (`game/cards.js` & `cs-cards-sor.js`):**
  - *Symptom:* `boost` had `continuous: true, statMods: { pow: 1 }, forcedWildSwing: true, triggersStrike: true`, yet `boostText` omitted the `[+]` continuous marker (`'Wild Swing now (+1 POW).'`).
  - *Fix:* Standardized EN to `'[+] +1 POW. Now: Wild Swing.'` and CS to `'[+] +1 Síla. Ihned: Wild Swing.'`.
- **`roo_tail_whip_back_attack` (prior pass):**
  - *Symptom:* `bonusIfSideSwapped: { pow: 1, spd: 2 }` had an ignored `spd: 2` because Speed is reveal-locked before movement resolves.
  - *Fix:* Removed dead `spd: 2` and synced EN/CS card text.

### Class C: Information Set Hygiene Leaks
- **`roo_pouch_fake_out` (`hooks.after` top-deck reveal):**
  - *Symptom:* Peeked `p.deck[p.deck.length - 1]`. If the card was a Normal (left on top of the deck), it neither logged the revealed card nor updated `p.knownDeckTop` / `p.publicKnownDeckTop`. If it was a Special/Ultra (drawn), it did not propagate public hand knowledge.
  - *Fix:* Record `top.key` onto both `p.knownDeckTop` and `p.publicKnownDeckTop` **before** branching. When a Special/Ultra is drawn, `Engine.draw()` automatically pops both top-deck arrays and pushes `top.key` into `p.knownHandKeys`; when a Normal stays on top, both players' Information Sets accurately retain it and the log announces the reveal.
- **`nu_calamity_sword` (`boost.resolve` hand-to-deck shuffle):**
  - *Symptom:* `"Shuffle your hand into your deck. Draw 5."` moved `ctx.player.hand.splice(0)` into `ctx.player.deck` and called `shuffleDeck(ctx.player)`. `shuffleDeck` clears `knownDeckTop`/`publicKnownDeckTop`/`knownDeckBottom`, **but leaves stale card keys inside `ctx.player.knownHandKeys`**, causing the AI to believe previously revealed cards were still in Nu-13's newly drawn hand.
  - *Fix:* Explicitly reset `ctx.player.knownHandKeys = [];` when shuffling the hand into the deck.

### Class D: ADR-0020 Boost Discipline Violations
- **ADR-0020 #1 (`0F` `sustainIfNotStunned` Boosts):** Caught `rachel_tiny_lobelia`, `tyris_amazon_saber`, `tyris_ember_bolt`, `tyris_flame_ward`, and `rashid_ysaar` (caught automatically by our new regression gate!) costing `0F`; raised all five to `1F`.
- **ADR-0020 #2 (Custom Boosts Strictly Dominated by Shared `NORMALS`):**
  Caught **9** custom-fighter continuous stat Boosts strictly worse than `Spike` (`0F [+] +1 ARM, +3 GRD`) or `Grasp` (`0F [+] +2 POW`):
  - *5 dominated by `Spike` (`0F [+] +1 ARM, +2 GRD`):*
    - `raiden_storm_cell`, `birdie_bull_head`, `kenshi_blade_reflect` → `0F [+] +2 ARM, +1 GRD.` (trades 2 GRD for +1 ARM; incomparable with `Spike`).
    - `liukang_shaolin_stance` → `0F [+] +1 ARM, +2 GRD. When defending, +1 SPD.` (`defenderStatMods: { spd: 1 }`).
    - `kitana_edenian_razors` → `0F [+] +1 ARM, +2 GRD. After: Retreat 1.` (`afterRetreat: 1`).
  - *4 dominated by `Grasp` (`1F [+] +2 POW`):*
    - `baraka_chop_chop`, `kitana_throat_slice` → `1F [+] +2 POW, +1 SPD.`
    - `kenshi_tele_flurry` → `1F [+] +2 POW. Ignore Armor.` (`ignoreArmor: true`).
    - `subzero_ice_ball` → `1F [+] +2 POW, +1 GRD.`
  - Synced all 9 in both `game/cards.js` and Czech locale overlays (`cs-cards-sf.js`, `cs-cards-mk.js`).

### Class E: Cross-Layer AI Hook & Czech Locale Drift (Combined Audit Cycle)
- Added `powBonusIfDefending` and `grdBonusIfDefending` to `game/ai.js` and `src/ai/layer3/ismcts.ts`.
- Added `rangeExclude` filtering to both Layer 1 (`src/ai/layer1/types.ts`, `roster-adapter.ts`) and Layer 2 (`src/ai/calibration/features.ts`) — note how `tests/roster-parity-tasks1-3.test.ts` immediately caught an L1-vs-L2 discrepancy on `roo_spring_bounce` when we updated L2 first, proving the value of cross-layer parity tests.
- Fixed 25+ stale Czech card/character entries across `cs-cards-{sf,mk,bb,ga,sor}.js`.

---

## 4. Harness Gotchas & False-Positive Traps Learned

Building automated differential probes exposed **four classic false-positive traps** worth documenting so future audits don't waste time chasing ghosts:

1. **Insufficient Gauge in Differential Strike Harnesses:**
   - Funding test fighters with only `4` Gauge caused `5G` (`ino_megalomania`) and `8G` (`bang_hyper_shadowstep`, `haku_akumetsu`) Ultras to fall back to Wild Swings inside `resolveStrikeSteps`, masquerading as `expectedDmg` vs `actualDmg` bugs.
   - *Rule:* Always fund differential strike harnesses with **at least `8` Gauge** (or `card.gaugeCost || 0` + buffer) and check the actual card played.
2. **Parsing `"misses"` in Combat Logs Instead of Attacker-Scoped `"HITS"`:**
   - When the defender plays `Block` (`alwaysMiss: true`), the log always contains `"Ryu misses"` — so naive `/misses/` log matching falsely flagged every single hit against `Block` as an attacker miss!
   - *Rule:* Check `${card.name} HITS` (or track `ctx.hitLanded` / `p2.life` delta) rather than substring-matching `"misses"`.
3. **Guilty Gear Normals Without `isGuiltyGear: true`:**
   - `slayer` uses `normals: GG_NORMALS` (with `gg_block`, not `block`) without setting an `isGuiltyGear` flag.
   - *Rule:* Detect GG normals structurally via `normals.some(n => n.key.startsWith('gg_'))`, never via a season boolean.
4. **Cross-Owner Boost Card Conservation:**
   - Cards like `faust_snip_snip_snip` attach their Boost to `opponent.boostsInPlay`, so summing only `p1`'s zones reports a fake `-1` card leak.
   - *Rule:* Always measure card conservation across **both players' zones combined** (`total(p1) + total(p2)`).
5. **VM Sandbox `const` Visibility:**
   - Top-level `const CHARACTERS` / `const NORMALS` in `game/cards.js` live in the VM script lexical environment, not as own properties of the sandbox context object. Extract them via `vm.runInContext('({ Engine, CHARACTERS, NORMALS })', ctx)`.

---

## 5. Permanent Automated Regression Gate

Every invariant discovered in this audit is now enforced permanently in `tests/custom-fighters-audit.test.ts` (`'94-fighter differential, semantic, ADR-0020 #1/#2, and Information Set hygiene invariants'`):
- Zero `0F` `sustainIfNotStunned` Boosts on any custom fighter (`ADR-0020` #1).
- Zero pure stat-mod continuous Boosts on standard-Normals custom fighters strictly dominated by `Grasp`, `Spike`, or `Sweep` (`ADR-0020` #2).
- `100%` `[+]` prefix parity for `continuous: true` custom Boosts.
- Explicit regression assertions for `rashid_altair`, `roo_pouch_fake_out` (both Normal top-deck reveal and Special draw-to-hand InfoSet tracking), `nu_calamity_sword` (`knownHandKeys` reset), `guy_bushin_izuna_otoshi` (Exceeded Range-1 Preview-vs-Engine parity), and `shiva` defending Preview hint.

---

## 6. Updated 94-Fighter Pre-Commit Checklist

Run these gates after adding or tuning any fighter:

1. **Schema & Artifact Sync:** `node scripts/validate-card-schema.mjs && npm run native:export-roster && npm run build:game`
2. **Strict Worker Typecheck:** `./node_modules/.bin/tsc --ignoreConfig --allowImportingTsExtensions --noEmit --strict --target ES2022 --module ESNext --moduleResolution bundler --skipLibCheck src/ai/worker/index.ts`
3. **Differential & Semantic Sweep:** Run `tests/custom-fighters-audit.test.ts`, `tests/roster-parity-tasks1-3.test.ts`, `tests/roster-consistency.test.ts`, `tests/i18n.test.ts`, plus the touched wave's test suite (`streets-of-rage`, `final-fight`, `golden-axe`, `subzero-mk`, `raiden-mk`, `sonya-liukang-mk`, `laura-birdie`, `four-custom-fighters`, `wave1-fighters`, `exceed`).
4. **Build & Lint:** Co-verify `npm run build` and `npm run lint`.
5. **Live Browser Check:** Spot-check modified cards in Fighter Preview (both EN and CS) with `playwright-cli` and assert `0` console errors.
