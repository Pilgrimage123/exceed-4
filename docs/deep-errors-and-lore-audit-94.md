# Deep Roster Audit: Technical Errors, Calibration Defects & Lore Inconsistencies (`94 / 94`)

- **Date:** `2027-01-01`
- **Scope:** Full `94 / 94` fighter roster across all 7 franchises (`Street Fighter 26`, `Guilty Gear 21`, `BlazBlue 12`, `Streets of Rage 11`, `Mortal Kombat 10`, `Final Fight 10`, `Golden Axe 4`), all `109` standee WebP frames (`94` idle + `15` multi-frame action assets), `376` portrait assets (`94 × 4`), `game/cards.js`, `game/standees.js`, `game/standee-stage.js`, `game/locales/cs-*.js`, `docs/`, and all `53` automated test suites.
- **Verification Baseline:**
  - **Unit & Integration Tests:** `53 / 53` test files (`512 / 512` tests) **PASS** (`0` failures).
  - **Build & Typecheck:** `npm run build` (`exceed_poc.html`) & `tsc --noEmit` **PASS**.
  - **Asset & Schema Integrity:** `94 / 94` 1:1 parity across `CHARACTERS`, `FIGHTER_STANDEES`, and `FIGHTER_PHOTOS`; `0` missing disk files, `0` orphaned standees or portraits, `0` chroma-green spill pixels (`#00D856`), `0` excessive white fringe (`>15 px`), `0` stray detached blobs, `0` dimension/bounding-box mismatches, `100%` Czech (`cs`) localization coverage across all 94 fighters and card kits.

---

## 1. Technical, Asset & Calibration Errors

### 1.1 `uvSockets` Landing on Transparent Pixels (`19` Frames) — **High**

Per `ADR-0026` and `ADR-0025`, every socket in `uvSockets` must sit on opaque silhouette pixels (`alpha >= 180`, ideally `255`) so procedural VFX and **Socket-Targeted Lunges** attach to the body or weapon instead of empty air. Pixel-level verification across all `109` frames flagged `19` frames:

| Fighter | Frame | Flagged Socket(s) & Center Alpha | Likely Root Cause / Fix |
| :--- | :--- | :--- | :--- |
| `may` | `idle` | `weaponTip` (`a=0`) | Anchor tip coordinate slightly past outer rim; nudge inward onto metal anchor blade. |
| `hakumen` | `idle` | `weaponTip` (`a=0`) | *Ookami* tip sits just outside thin curved blade; snap to opaque steel tip. |
| `vega` | `idle` | `weaponTip` (`a=0`) | Claw tip coordinate lands in air between/beyond prongs; snap to center prong. |
| `ibuki` | `idle` | `weaponTip` (`a=0`) | Kunai point slightly past tip; nudge 1–2% toward blade. |
| `scorpion` | `idle` | `weaponTip` (`a=0`) | Kunai tip slightly past spearhead; nudge inward onto blade. |
| `baraka` | `idle` | `weaponTip` (`a=0`) | Tarkatan blade tip just past edge; nudge inward onto forearm blade. |
| `noel` | `idle` | `weaponPommel` (`a=0`) | Pistol grip/butt coordinate drifts into air; snap to *Bolverk* handle. |
| `platinum` | `idle` | `leadFoot` (`a=0`) | Lead shoe coordinate lands off-foot; re-anchor on opaque boot toe/sole. |
| `nu13` | `idle` | `leadFoot` (`a=169`) | Sits on semi-transparent anti-aliased edge; nudge 1% inward onto boot. |
| `tyris` | `spell_channel` | `head` (`a=0`), `weaponPommel` (`a=0`) | **Critical socket drift:** `head` misses her head completely; re-measure both sockets. |
| `tyris` | `coil_low` | `leadHand` (`a=0`), `weaponPommel` (`a=0`) | Hand & sword pommel coordinates outside silhouette; re-snap to opaque pixels. |
| `tyris` | `strike_extend` | `leadHand` (`a=0`), `weaponTip` (`a=0`) | Extended thrust hand/tip slightly off opaque body/blade; re-snap. |
| `tyris` | `recoil_guard` | `weaponTip` (`a=0`) | Raised saber tip coordinate in air; nudge onto blade tip. |
| `axbattler` | `spell_channel` | `weaponTip` (`a=89`) | Low-alpha edge of lowered sword tip; nudge slightly inward. |
| `gilius` | `spell_channel` | `weaponTip` (`a=0`) | Lowered axe blade tip coordinate misses axe head; re-snap. |
| `ken` | `sweep_windup` | `leadFoot` (`a=0`) | Lead foot socket misses foot during low coil; re-snap onto foot. |
| `ryu` | `hadoken_cast` | `leadHand` (`a=0`), `rearHand` (`a=0`) | Slightly forward of palms (muzzle offset); either snap onto palms or exempt cast muzzle sockets in QA gate. |
| `ryu` | `metsu_charge` | `leadHand` (`a=0`), `rearHand` (`a=0`) | Slightly forward of cupped palms; verify intentional muzzle offset vs. palm surface. |
| `ken` | `hadoken_cast` | `leadHand` (`a=0`), `rearHand` (`a=0`) | Same palm-muzzle offset as `ryu/hadoken_cast`. |

### 1.2 Canvas Edge Clipping (`1` Frame) — **Medium**

- **`platinum` (`public/assets/standees/platinum_standee.webp`):** `8` opaque pixels touch the far-right canvas boundary (`x = width - 1`, `EDGE: L0 R8 T0 B0`) where the wing of her *Muchourin* magical staff is clipped. Needs either slight horizontal padding/re-centering on a `640×640` canvas or regeneration with extra right margin.

### 1.3 Foot-Offset Calibration Drift (`2` Fighters) — **Medium**

- **`ken` (`game/standees.js`):** `footOffsetPct: 2.2` vs. actual `(1 - footBottomRatio) * 100 = 1.25%` (`footBottomRatio: 0.9875`).
- **`zangief` (`game/standees.js`):** `footOffsetPct: 2.1` vs. actual `1.25%` (`footBottomRatio: 0.9875`).
- Both fighters sink ~1% lower into the stage shadow/baseline than calibrated peers.

### 1.4 Missing `weaponTip` on Armed Fighter (`1` Fighter) — **Low**

- **`birdie` (`game/standees.js`):** Birdie holds a heavy forged steel chain wrapped around his lead fist in his standee and uses it on `Hanging Chain` and `Skip to My Chain`, yet his `idle.uvSockets` omits `weaponTip`. Adding `weaponTip` on the dangling chain/fist improves weapon-VFX alignment.

### 1.5 Test Runner Coverage Gap (`package.json`) — **Medium**

- `package.json` `"test"` lists `48 / 53` test files. The following `5` passing test suites are omitted from `npm test`:
  1. `tests/deferred-mechanics.test.ts`
  2. `tests/gauntlet-governance.test.ts`
  3. `tests/gauntlet16-round4-upgrades.test.ts`
  4. `tests/ryu-hadoken-audio.test.ts`
  5. `tests/standee-lab.test.ts`

### 1.6 Card Text Punctuation & Stale Documentation Counts — **Low**

- **Double punctuation / missing spacing in `game/cards.js`:**
  - `scorpion.blurb`: `"...finishes weakened rivals with Toasty!."` → remove trailing period after `!`.
  - `nora` (`nora_galsiaaaaa_riot.text`): `"Before: Upgrade all Galsias to Galsiaaaaa!.If a Galsiaaaaa! is on or adjacent to the opponent, +2 POW and Ignore Armor.Hit: Push 3."` → fix `!.If` → `! If` and `Armor.Hit:` → `Armor. Hit:`.
- **Stale fighter counts in comments/docs:**
  - `game/engine.js:8526`: comment says `"Covers all 41 fighters'..."` (actual: `94`).
  - `docs/standee-animation-architecture.md:50`: mentions `"across all 41 fighters"` (actual: `94`).
  - `game/locales/cs-cards-sf.js:1`: header says `17 fighters, 119 cards` (actual contents: `26` fighters).
  - `game/locales/cs-cards-bb.js:1`: header says `10 fighters, 80 cards` (actual contents: `12` fighters).
  - `game/locales/cs-cards-mk.js:1`: header omits Kenshi & Kitana and says `64 cards` (actual contents: `10` fighters).

---

## 2. Deep Lore & Visual Inconsistencies

### 2.1 High-Impact Visual / Prop Lore Mismatches

| Fighter | Assets Affected | Lore / Visual Discrepancy | Recommended Action |
| :--- | :--- | :--- | :--- |
| **Goldlewis Dickinson** | Standee vs. Portrait & GGST Canon | Portrait depicts his massive, hazard-striped **Area 51 UMA Coffin** slung over his shoulder on a heavy steel chain. The Wave 14 standee instead cradles a small, chest-wide silver metal toolbox/briefcase with both hands and no shoulder chain. | **Regenerate standee** (`1:1` zoomed-out full-body) with a properly scaled, man-sized hazard-striped UMA coffin & heavy chain matching `portraits/photos/goldlewis.webp`. |
| **Leo Whitefang** | Both Portrait & Standee vs. GGST Canon | Both portrait and standee arm Leo with two straight medieval knight longswords. In *Guilty Gear*, Leo wields **Bryskja** — dual cross-shaped tonfa/buckler blades strapped over his forearms (note: *Brynhildr* is his backturn stance name, mislabeled as his sword name in `docs/standee-audit-report.md` §§13, 15). | **Decision required:** Keep portrait parity, or regenerate both portrait & standee with canonical forearm cross-blades (*Bryskja*) and fix the weapon name in docs. |
| **Faust** | Both Portrait & Standee vs. GGST Canon | ~~Short ~10-inch surgical knife~~ → **FIXED (2027-01-01):** Upgraded both `portraits/{photos,headshots,popouts}/faust*.webp` and `faust_standee.webp` (`640×640`) to his canonical **oversized ~2-meter single-bladed polearm scalpel** with 100% portrait-standee parity (`ADR-0026`). | **Completed** (`locked: true` in `assets/portraits/manifest.json`, `alpha = 255` sockets). |
| **Baiken** | **False Positive** (Both Portrait & Standee are **100% canonical**) | Direct visual verification of `public/assets/portraits/photos/baiken.webp` confirmed her canonical **black right-eye patch with diagonal strap**, empty right kimono sleeve, and left-hand katana are **already present**. | **No action needed** (audit false positive corrected). |
| **Jack-O'** | Standee & Display Name vs. GGST Canon | **FIXED (2027-01-01):** Added canonical heavy iron ankle ball-and-chain to `jacko_standee.webp` and normalized display name in `game/cards.js` to **`Jack-O'`**. | **Completed.** |

### 2.2 Moderate / Stylistic Lore Drift (Portrait vs. Standee or Franchise Canon)

- **Happy Chaos (Standee vs. Portrait & GGST Canon):** Portrait shows his canonical single revolver (*Crescent Moon*) in his right hand and distinct red round glasses; standee dual-wields two silver revolvers with smaller dark glasses (he only dual-wields briefly during *Deus Ex Machina*).
- **Ramlethal Valentine (Portrait & Standee vs. GGST Canon):** Both assets depict her hand-gripping two medium blades instead of her colossal floating greatswords (*Velva* and *Venus*) carried by her twin familiars *Lucifero*. (Omitting floating familiars follows `ADR-0026`, though `docs/standee-audit-report.md` §14 also calls the swords *Lucifero* instead of *Velva & Venus*.)
- **Nagoriyuki (Portrait & Standee vs. GGST Default Idle):** Both depict him unmasked (his *Blood Rage* face rather than his default GGST white/black cyber-samurai mask). Internally consistent between portrait and standee.
- **Slayer (Portrait & Standee vs. GGST Styling):** Both depict Slayer in a floor-length Dracula cape with a high red collar rather than his GGST/Xrd dandy shoulder cloak/overcoat. Internally consistent between portrait and standee.
- **ν-No. 13 (Portrait vs. Standee):** Portrait has her Murakumo visor raised showing both eyes, while her standee wears her canonical closed glowing visor (standee matches BlazBlue combat idle better).
- **Belger (Final Fight Lore Note):** Both portrait and standee show Belger standing in his purple suit with repeating crossbow (matching his post-wheelchair standing boss phase in *Final Fight 1*, rather than his initial motorized wheelchair phase). Internally consistent.
- **Sub-Zero (Minor MK Lore Note):** `subzero.blurb` names **Kuai Liang** (Sub-Zero II) while pairing him with **Spine Rip** (originally Bi-Han's MK1 Fatality, though Kuai Liang also uses Spine Rip in later entries like MKX/MK11 — acceptable composite depiction).

### 2.3 Canonical Height Scale Inversions (`ADR-0026`) — **Medium**

Linear regression of effective rendered height (`effH = heightScale × (footBottomRatio - headTopRatio)`) against canonical lore heights (`cm`) across the 94-fighter roster (`effH ≈ 0.1846 + 0.00457 × cm`) flagged several clear visual scale inversions:

| Fighter | Canon Height | Current `heightScale` | Current `effH` | Expected `effH` | Observed Lore Inversion | Suggested `heightScale` |
| :--- | :---: | :---: | :---: | :---: | :--- | :---: |
| **`roo`** | ~155 cm | `1.03` | `0.998` | `~0.89–0.92` | Renders **taller than Ryu (`0.975`), Ken (`0.985`), Ky (`0.984`), Jin (`0.986`), and Liu Kang (`0.987`)** despite being a compact kangaroo shorter than Axel & Blaze in *SoR3*. | `0.92–0.95` (accounting for ears) |
| **`birdie`** | 216 cm | `1.29` | `1.256` | `~1.18–1.20` | Renders **taller than Sagat (`1.219`, 226 cm)** even though Sagat is **10 cm taller** in *Street Fighter* canon. | `1.21` (with `sagat` nudged to `1.31` → `effH ~1.24`) |
| **`potemkin`** vs. **`abigail`** / **`deathadder`** | 258 cm vs. 244 cm | `1.40` vs. `1.37` / `1.34` | `1.308` vs. `1.334` / `1.311` | `1.34+` vs. `1.30` | **Potemkin (258 cm)** renders **shorter** than Abigail (244 cm) and Death Adder because Potemkin's transparent padding (`span = 0.934`) reduces his effective height. | Lower `abigail` to `1.33` (`effH ~1.294`) and `deathadder` to `1.31` (`effH ~1.281`) so `faust > potemkin > goro > abigail ≈ hugo ≈ tager`. |
| **`fang`** | 212 cm | `1.20` | `1.146` | `~1.18–1.19` | Renders shorter than `maxthunder` (`1.155`, 200 cm), `nagoriyuki` (`1.156`, 205 cm), and `goldlewis` (`1.190`, 212 cm). | `1.24` (`effH ~1.184`) |
| **`nu13`** | 155 cm | `0.99` | `0.944` | `~0.88–0.90` | Renders **taller than Chun-Li (`0.922`, 169 cm), Cammy (`0.921`, 164 cm), Juri (`0.919`, 165 cm), and Noel (`0.872`, 157 cm)**. | `0.92–0.94` (`effH ~0.88–0.90`) |
| **`ino`** | 165 cm (+ tall hat) | `1.00` | `0.980` (hat tip) | Body ~`0.92`, hat tip ~`1.05` | Tall pointy witch hat consumes ~15% of vertical span, shrinking I-No's actual head/body visibly below other 165 cm fighters (`juri`, `jacko`, `cammy`). | `1.05–1.07` (so shoulder/eye level matches 165 cm peers while hat rises above) |

---

## 3. Remediation Status (Updated 2027-01-01)

1. **Wave A — Code, Calibration, Scale, Docs & QA Gate Fixes — COMPLETED:**
   - ✅ Snapped all `19` transparent/low-alpha `uvSockets` in `game/standees.js` to verified `alpha === 255` opaque pixels across all `116` frames (`94` idle + `22` action) and added `weaponTip` (`{ normX: 0.78, h: 0.54 }`) to `birdie`.
   - ✅ Fixed `ken` (`1.25`) & `zangief` (`1.25`) `footOffsetPct` calibration drift (`0` drift across all `94` idle standees).
   - ✅ Rebalanced all `6` canonical height inversions (`roo: 0.94`, `birdie: 1.21`, `sagat: 1.31`, `abigail: 1.33`, `deathadder: 1.32`, `fang: 1.24`, `nu13: 0.93`, `ino: 1.06`).
   - ✅ Fixed card text punctuation (`scorpion`, `nora`), stale fighter/card counts (`game/engine.js`, `game/locales/cs-cards-{sf,bb,mk}.js`, `docs/standee-animation-architecture.md`), weapon lore names (`docs/standee-audit-report.md`), and added the `5` missing test suites to `package.json` `"test"` (`53/53` suites).
   - ✅ Hardened `tests/standees.test.ts` QA Gate to assert VP8X dimension parity with `calibration`, `footOffsetPct` sync, `anchorXRatio` co-adjustment invariants, `birdie.weaponTip`, and canonical height ordering.
2. **Wave B — Targeted Standee, Portrait & Canon Polish — COMPLETED WITH STRICT QA (`5` standees + `1` portrait upgraded, `2` held back by QA):**
   - ✅ **`platinum_standee.webp`** (`640×640`, `aspectRatio: 1`): Eliminated 8 px right-edge *Muchourin* wing clip (`L=R=T=B=0`, `greenSpill = 0`) and recalibrated all 9 `uvSockets`.
   - ✅ **`jet_standee.webp`** (`478×640`): Replaced cloned canvas sneakers with metallic silver-and-crimson armored boots (`L=R=T=B=0`, `greenSpill = 0`).
   - ✅ **`jacko_standee.webp`** (`478×640`) + **`game/cards.js`**: Added canonical matte dark-iron ankle shackle, chain, and iron ball resting on the floor line (`L=R=T=B=0`, `greenSpill = 0`), and normalized display name to **`Jack-O'`**.
   - ✅ **`happychaos_standee.webp`** (`478×640`): Updated to portrait-faithful single *Crescent Moon* revolver in lead hand, open rear hand, and ruby-red round sunglasses (`L=R=T=B=0`, `greenSpill = 0`).
   - ✅ **`faust` Portrait + Standee (`public/assets/portraits/*/faust*.webp`, `public/assets/standees/faust_standee.webp` `640×640`, `assets/portraits/manifest.json`):** Upgraded both portrait (4 Retina WebPs baked & SHA-256 locked, `actionEnergy` 0 warnings) and `640×640` standee (`L=R=T=B=0`, `greenSpill = 0`, all 9 `uvSockets` at `alpha = 255`, `heightScale: 1.40`, `effH = 1.310 > potemkin 1.308`) to Faust's canonical oversized ~2-meter single-bladed surgical polearm scalpel.
   - ✅ **`baiken` Portrait Verified (False Positive):** Direct visual inspection confirmed `public/assets/portraits/photos/baiken.webp` already renders her canonical black right-eye patch; no regeneration required.
   - ⏸️ **`goldlewis` Standee & `leo` Portrait+Standee (Held Back by Strict QA):** Candidate `goldlewis_standee_v3` fixed leg proportions but produced a bent two-piece L-shaped coffin behind his torso; candidate `leo` v2 standee/portrait produced asymmetric mismatched weapons (one tonfa + one longsword / double-stacked crossguards). Both existing clean, internally consistent assets were kept intact.

