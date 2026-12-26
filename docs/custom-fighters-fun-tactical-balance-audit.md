# Custom Fighters Fun, Tactical Logic & Balance Audit (All 32)

**Date:** 2026-12-26  
**Scope:** Static + deterministic code audit of all **32 Custom Fighters** (`isCustom: true` in `game/cards.js`) evaluated against the 41 Official and 12 **Balance Gauntlet** fighters (no live Balance Gauntlet runs in this pass).  
**Companion Docs:** [`./adr/0020-custom-fighter-power-budget-and-counterplay-guardrails.md`](./adr/0020-custom-fighter-power-budget-and-counterplay-guardrails.md) · [`./adr/0018-custom-fighter-cross-layer-contract.md`](./adr/0018-custom-fighter-cross-layer-contract.md) · [`./custom-fighter-wr-watchlist.md`](./custom-fighter-wr-watchlist.md)

---

## 1. Systemic Custom-Fighter Drift (32 Custom vs. 41 Official & 12 Balance Gauntlet)

| Metric (Non-Finisher Signatures) | Official (41) | Balance Gauntlet (12) | **Custom ALL (32)** | Drift & Impact |
| :--- | :---: | :---: | :---: | :--- |
| **Ultra avg POW / GRD / Cost** | `5.34` / `1.15` / `2.94G` | `5.57` / `1.49` / `3.22G` | **`5.81` / `2.69` / `2.52G`** | Custom Ultras are cheaper, hit harder, and carry **`2.3×` Official Guard** (rarely stunnable). |
| **Keyword Stack (`SI + IA + IG`)** | `1.15` (`0.51 IA / 0.49 IG`) | `1.33` (`0.67 IA / 0.50 IG`) | **`2.72` (`1.41 IA / 1.19 IG`)** | **`2.4×` Official** (`3.21` in Custom SF). Erodes `Block`/`Focus`/Armor RPS counterplay. |
| **Non-Attack Life Loss Cards** | `0.00` | `0.00` | **`0.22`** (10+ kits incl. passives) | Un-armorable, un-stunnable burn stacks punish defensive reads (`urien`, `gouken`, `rachel`, `blanka`, `ibuki`). |
| **`0F` `Sustain: If not Stunned`** | Rare (`1` in all 9 BB) | Rare | **Widespread** (`urien` 3, `rachel` 3, `birdie`, `laura`, `kitana`, `tyris`) | Turns "setup" into free permanent stat/lockdown auras and creates repetitive Sustain prompt fatigue. |
| **Normal-Dominated & Cloned Boosts** | Almost none | None | **3+ Normal-dominated; 6 MK clones** | `1F [+] +2 POW` loses to `Grasp` (`0F +2 POW`); `0F +1 ARM/+2 GRD` loses to `Spike` (`0F +1 ARM/+3 GRD`). |

Two additional cross-roster drifts:
- **Finisher Counterplay Erosion:** `0/9` official BlazBlue **Astral Heats** have `Ignore Guard`, yet custom `mai_himeyuri` and `rachel_clownish_calendula` had both `Ignore Armor` and `Ignore Guard`. Newer MK **Fatalities** (`baraka`, `kenshi`, `kitana`) added `Ignore Armor` at `7 HP`, removing `Block` counterplay.
- **Street Fighter Ultra Critical Creep:** `gouken` and `urien` put full `+2 POW + Ignore Guard/Armor` **Criticals** on both `2G/3G` full-stat Ultras.

---

## 2. P0 Live Crashes, Rules/UI Bugs & Confirmed AI Blindspots

### Rules Oracle & Human UI Fixes
1. **Rashid `Prepare` human crash (`game/ui.js:1668-1675`)**: Deleted stray pasted block referencing undefined `action.windDraft` and `opp`.
2. **Birdie `mayExceedPull` UI prompt (`game/engine.js:2352`, `game/ui.js`)**: Wired `deferExceedPull: true` and `exceed_pull_choice` interaction mode mirroring `exceed_advance_choice`.
3. **Mai Exceed `attackHitHook` (`game/cards.js`, `game/engine.js`, `game/preview.js`)**: Recorded `ctx.hitRange = rng` before `hooks.hit(ctx)` so Mai checks hit range rather than post-push distance.
4. **Reveal-Locked Range vs Live Range (`game/engine.js`, `game/preview.js`, `game/cards.js`)**: Gated post-`Before:` `attackStatMods` distance refresh on `attackStatModsDynamicRange: true` (`rose`, `birdie`, `kenshi`, `deathadder`, `potemkin`), keeping initiation-range passives (`sonya`, `baraka`, `kitana`, `mai`, `axbattler`) Reveal-locked.
5. **Rashid `Block` guard (`game/engine.js:4283`) & `Spinning Mixer` R1 self-whiff**: Guarded `wind_enhanced_choice` on `!pCard.alwaysMiss`; widened `rashid_spinning_mixer` to `range: [1, 2]`.
6. **Tyris `Magic Potion` Boost (`game/cards.js`)**: Added `grd: 2` (`statMods: { spd: 1, grd: 2 }`) so Strike deterrence protects the brew.
7. **Dead/No-Op Prompts**: Guarded `scorpion_hellport` Boost with dynamic `ctx.grantTriggersStrike`; gated `scorpion_exceed_pull_choice` on `!attCard.alwaysMiss && !defenderImmune`; gated `kitana.attackHitHook` `optional_retreat` on not being at the back wall; gated `ehonda.attackHitHook` `grasp_move` on not being a wall-pinned no-op; gated `maybeAskCritical` (`game/ui.js`) when a fighter has zero Critical effects.

### Confirmed Modern Planner & Strike Preview Blindspots
1. **Zero-value boosts (`features.ts`, `force-pruner.ts`)**: Credited `teleportsBehind` (`scorpion_hellport`), hand-discard (`juri_kaisen_dankairaku`), and bridge-Strike softening for `oppDraw` (`juri_shikusen`). Removed hardcoded `bCard.key === 'scorpion_hellport'` branch in `neutral-evaluator.ts`.
2. **Balrog `Dash Low` double-counted `close: 4` (`features.ts`)**: Made `chargedEngine` stub movement helpers as no-ops.
3. **Inverted retreat-boost polarity (`force-pruner.ts`)**: Scored pure retreat boosts higher when close (`dist <= 2`).
4. **Ibuki 4 Kunai/Boost blindspots**: Added `onEndOfStrikeMaxRange: 2` on `ibuki_rokushaku_horokudama`; separated Kunai-gain `onEndOfStrike` from damage burn in `features.ts`; raised Kunai boost cap in `force-pruner.ts` from `3` to `5`; credited `Shinobi Footwork` on paid `move`/`changecards` in `neutral-evaluator.ts`.
5. **Rashid 5 blindspots**: Probed `advanceSteps: b.choice.max` in `features.ts`; added cross-up boost preference in `force-pruner.ts`; credited Whirlwind repositioning/hand-reveal; gated `wallJumpEdgeBonus` in `features.ts`; credited `Wind Draft` on `prepare` in `neutral-evaluator.ts`; guarded `altair_consume_whirlwind` in `yield-policy.ts`.
6. **Neutral / Rollout / Overdrive / Preview**: Added `canGoFaceUp` + `faceUpStatBonus` to `liveReach` (`johnnycage`, `sagat`); added `opponentStatModsIfOwnContinuousBoost` to boost counterplay (`subzero`); credited `Hit: Gain Advantage` / `+N POW` on `boost.onHit` (`kimberly`, `laura`) and gated Poison-conditional terms on `opp?.poisoned` (`fang`); upgraded `selectBestOverdriveOption` (`mai`, `rachel`); wired `attackStatMods` & `armBonusIfDefending` in `ismcts.ts` fast rollout; added `axbattler` Push-draw & `gilius` `wasHit` badges in `preview.js`.

---

## 3. All 32 Custom Fighters — Triage & Applied Fixes

### Tier A — Severe Balance / Broken-Kit Fixes (9)
- **`urien`**: Removed Ultra Criticals; `aegis_reflector` Boost `1F` (dropped `+1 POW`); `metallic_sphere` Boost dropped `sustainIfNotStunned`; `dangerous_headbutt` `3/4/0/3` & Boost `1F`; `chariot_tackle` `4/4/1/1`; `violence_knee_drop` `3/5/0/1` & Boost replaced (`0F Push 1. Draw 1.`); `tyrant_slaughter` `4G, 6/4/0/2`; `temporal_thunder` Boost `1F`; dropped flat `+1 POW` from passive (kept bounce Life Loss + Exceed `+1 ARM`).
- **`gouken`**: Removed Ultra Criticals; `forbidden_shoryuken` `5/3/1/3`, dropped `armBonusIfDefending`, Boost `1F`; `denjin_hadoken` `4G`, Boost `1F`; `tatsumaki_gorasen` `arm 0, grd 2`, Boost dropped `+1 POW`; `hyakkishu` `pow 3, grd 0`, Boost `Gain 1 Life` → `Draw 1`; `kongoshin` `pow 3, grd 4`; `onExceed` heal `2→1`, `exceedCost 3→4`.
- **`rachel`**: `exceedCost 3→4`; removed `sustainIfNotStunned` from `pumpkin` & `george_xiii` (dropped `+1 ARM` on `george_xiii`); `sword_iris` Boost replaced (`0F Push 1. Draw 1.`); `baden_baden_lily` `spd 4`; `tempest_dahlia` `pow 6, spd 4, arm 0`; `clownish_calendula` `8/4/0/2`, removed `ignoreGuard`; `RACHEL_NORMALS` → `3× cross, spike / 1× grasp, dive`.
- **`kitana`**: `fan_toss` `spd 4`, removed `Draw 1`; `fan_nado` & `royal_storm` `spd 4, grd 0`; `edenian_razors` Boost removed `sustainIfNotStunned`; `royal_decapitation` removed `ignoreArmor`, `spd 4, range [2,4], threshold 6`; `onExceed` `retreat 2→1`; guarded wall `optional_retreat`.
- **`kenshi`**: `attackStatModsDynamicRange: true`; defending passive `+1 ARM` Innate / `+1 POW, +1 ARM, Push 1` Exceed; `blade_reflect` `rangeImmuneRanges [4..8], arm 0`; `rising_karma` `spdBonusIfDefending 1`, Boost `1F`; `spectral_tempest` `spd 4, arm 0`; `telekinetic_shred` removed `ignoreArmor`.
- **`sonya`**: `special_forces_assault` `pow 7`; `ring_barrage` `pow 5, spd 5`; `tactical_roll` `range [2,4], pow 4, spd 5`, `beforeInteractiveMove: { kind: 'self_retreat', min: 1, max: 2 }`; `energy_ring` `range [2,6], pow 4`; `square_wave` `pow 4, spd 5`; `kiss_of_death` `pow 5, spd 5`; de-cloned Boosts (`arc_kick`, `ring_barrage`, `special_forces_assault`).
- **`tyris`** (`1.25★`): `magic_potion` Boost `+2 GRD`, Attack `pow 4, grd 3`; `ember_bolt` `pow 4`; `flame_ward` `pow 4`; `fire_pillars` `pow 6, grd 3`; `dragons_breath` `pow 8, spd 4, grd 4`.
- **`rashid`**: `spinning_mixer` `range [1,2], pow 3` (Crit `pow: 1`); `whirlwind_shot` `spd 4, grd 2`; `ysaar` `grd 4`; `eagle_spike` `grd 2`; `altair` Boost `arm 1, grd 2`.
- **`fang`**: Standardized to **30-card deck** (removed `fang_nikankyaku` & `fang_nishodoku`, widened `nishikyu` to `[2,5]`); added Criticals to 4 Specials (`nishikyu`, `ryobenda`, `sotoja`, `senpukuga`); `exceedCost 2→3`; `dokunomu` `2G→3G`; `FANG_NORMALS` → `3× cross, focus / 1× grasp, assault`.

### Tier B — Moderate Balance / Broken-Innate / Polarity Fixes (10)
- **`mai`**: Fixed `ctx.hitRange`; `himeyuri` `9/5/0/2`, removed `ignoreGuard`; `shikizakura` `pow 5, spd 4`; replaced `gallia_sphyra` (`0F +1 POW, +0~1 RNG`) & `kagetsu` (`0F +2 ARM, +1 GRD`) Boosts; `suzuran` optional `self_advance 0–1`; `senhime` `range [1,4]`; `tsukihana` `optionalRetreat: 1`.
- **`scorpion`**: `hellfire` Boost `1F`; `inferno_slam` `pow 7, arm 1`, Boost `1F`; `demon_breath` Boost dropped `Draw 1`; `toasty` `threshold 7`; `hellport` dynamic `grantTriggersStrike`; kept Pull-Draw active once per turn in Exceed.
- **`baraka`**: Scoped passive `Ignore Armor` to Specials & Ultras only; `blade_impale` removed `ignoreArmor`; `severed_fury` `pow 6`; `tarkatan_rush` `grd 0, Close 2`, Boost `0F Opp loses 1 Life. Close 2.`; `onExceed` `closeSelf(2)`; `BARAKA_NORMALS` → `3× assault, grasp / 1× block, focus`; `blade_spin` Boost `0F [+] Hit: Opp loses 1 Life.`.
- **`ibuki`**: `hashinsho` `beforeOptionalKunaiSpend.max 2, grd 2`; `kasumi_suzaku` `grd 2, hitOptionalKunaiSpend.max 4`; `rokushaku_horokudama` Boost added `onEndOfStrikeMaxRange: 2, grd: 1`.
- **`makoto`**: `lunatic_upper` `pow 5, arm 0`; `mars_chopper` `pow 5, spd 3`; `MAKOTO_NORMALS` → `3× dive, sweep / 1× block, cross`.
- **`raiden`**: `shocker` Boost `1F`; `storm_cell` Boost `arm 1`; `wrath_of_the_elder_gods` Boost `1F`; `electric_decapitation` `threshold 7`.
- **`liukang`**: `dragons_wrath` Boost `1F`; `low_fireball` `range [2,5]`; `bicycle_kick` added `Gain 1 Life` & Boost `0F [+] Normals have Hit: Push 1.`; `flaming_bicycle` Boost `0F Gain 2 Life. Close 1.`.
- **`rose`**: `attackStatModsDynamicRange: true`; `aura_soul_spark` Boost `1F`; `soul_reflect` & `soul_satellite` Boosts replaced `arm: 1` with `grd: 1`.
- **`kimberly`**: `exceedCost 4→3`; `bushin_scramble` `beforeInteractiveMove: { kind: 'self_advance', min: 2, max: 3 }`; `shuriken_bomb` Boost `force: 1→0`.
- **`deathadder`** (`1.5★`): `attackStatModsDynamicRange: true`; `golden_axe_shockwave` `grd 2`; `crushing_judgment` `pow 7, grd 5`; `tyrants_choke_slam` Boost added `nowDraw: 1`.

### Tier C — Targeted Polish (11; `goro` frozen as MK anchor, `blanka` AI-only)
- **`birdie`**: `attackStatModsDynamicRange: true`; `bull_head` optional `self_close 0–2`; `banana_break` `pow 3`; `skip_to_my_chain` Boost `1F`; `BIRDIE_NORMALS` → `3× spike, sweep / 1× cross, dive`; `hanging_chain` `range [2,4]`.
- **`dhalsim`**: `DHALSIM_NORMALS` → `3× cross, sweep / 1× assault, grasp`.
- **`subzero`**: `deep_freeze` `grd 4`; `spine_rip` `arm 1, grd 4`.
- **`johnnycage`**: Replaced redundant `Advantage` on `nut_punch` (`Push 1. Opp discards 1.`) & `shadow_rush` (`Draw 1.`); de-cloned `rising_shadow` Boost.
- **`slayer`**: `SLAYER_NORMALS` → `3× gg_slash, gg_dust / 1× gg_cross, gg_focus`; `pilebunker` `grd 4`, Boost `1F`; `bloodsucking_universe` `pow 3, spd 5`, Boost `grd 1`; `last_horizon` Boost `1F`.
- **`laura`**: `bolt_charge` `pow 3, grd 1`; `split_river` `pow 4` + cross-up `+1 POW`; `sunset_wheel` removed `Push 1`, `grd 1`; `inazuma_spin_hold` `3G`; `shock_stance` Boost `1F`.
- **`axbattler`** (`1.0★`): `volcano_eruption` `pow 6, grd 3`; `earth_tremor` `pow 4, grd 1`.
- **`gilius`** (`1.0★`): `iron_beard_overhead` & `thunderheads_wrath` `Push 2→1`; `thunder_bolt` `range [1,4]`.
- **`balrog`**: `dirty_bull` `pow 6, grd 2`.
- **`juri`**: `juri_shikusen` Boost dropped `opp draws 1` & set `1F`.
- **`ehonda`**: `the_final_bout` `3G, pow 8, grd 4`; skipped no-op wall-pin `grasp_move`.
- **`goro`**: Frozen at certified `52.8%` WR anchor.
- **`blanka`**: Stats unchanged (AI cross-up credit only).
