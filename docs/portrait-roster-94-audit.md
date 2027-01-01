# 94-Fighter Portrait Quality Audit & Triage Report

**Date:** 2026-12-27  
**Scope:** Full visual and manifest audit of all **94** fighters in `assets/portraits/manifest.json` across all three **Fighter Portrait** surfaces:
- **Full Portrait**: `public/assets/portraits/photos/<key>.webp` (`720×720`, plus `3:4` Fighter Select center-slice framing)
- **Headshot**: `public/assets/portraits/headshots/<key>.webp` (`480×600`, plus top-80% `1:1` HUD slice)
- **Pop-out**: `public/assets/portraits/popouts/<key>_base.webp` and `<key>_overhang.webp` (`720×720` alpha WebP)

*(Arena **Standees** are explicitly excluded. Raw **Source Art** is off-repo per [ADR-0010](./adr/0010-manifest-locked-fighter-portrait-pipeline.md), so **Pipeline-Damaged** fixes assume only the checked-in `720×720` **Full Portraits** exist on disk.)*

**Benchmarks Used:**
- Positive style/energy/scale benchmarks: **`ryu`** (#14) and **`cammy`** (#16)
- Negative zoom-out benchmark: **`rachel`** (#69 — tiny ~8–9% face in **Full Portrait** showing boots/parasol; ~28% face in **Headshot** showing full corset)

**Hard Stop Status:** Audit-only phase. Zero portrait assets, `manifest.json`, or `game/portraits.js` files have been modified pending user approval of the remediation queue.

---

## 1. Executive Summary & Roster Health Breakdown

Every single one of the **94** roster entries has all 4 canonical WebP assets present at exact target dimensions (`MISSING_FILES: 0`, `BAD_DIMS: 0`, `PIXEL_PROTECT_RECT: 0`). However, **80 of 94 fighters** carry at least one visual defect, heavily skewed toward **Pop-out** matting failures (**Pipeline-Damaged: 66 fighters**) rather than bad art (**Source-Damaged: 14 fighters**).

### 1.1 Severity × Damage Type Matrix

| Severity | Pipeline-Damaged (Quick Fix) | Source-Damaged (Redraw) | None (`PASS`) | Total | Share |
| :--- | ---: | ---: | ---: | ---: | ---: |
| **`P0` (Fix/Redraw Now)** | **24** | **7** | — | **31** | 33.0% |
| **`P1` (Next-Wave Polish)** | **27** | **5** | — | **32** | 34.0% |
| **`P2` (Minor Nitpick)** | **15** | **2** | — | **17** | 18.1% |
| **`PASS` (Meets Bar)** | — | — | **14** | **14** | 14.9% |
| **Total** | **66** | **14** | **14** | **94** | **100%** |

### 1.2 Pre-#55 vs. #55+ Breakdown (ADR-0010 Uniform Bar)

| Cohort | Fighters | `P0` | `P1` | `P2` | `PASS` | `LEGACY_STYLE_HOLDOVER` Tagged |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| **Pre-#55 (`#1–#54`)** | 54 | 24 | 17 | 9 | 4 | 19 |
| **Post-#55 (`#55–#94`, strict ADR-0010)** | 40 | 7 | 15 | 8 | 10 | 0 |
| **Total** | **94** | **31** | **32** | **17** | **14** | **19** |

*(Pre-#55 fighters tagged `LEGACY_STYLE_HOLDOVER`: `hakumen`, `platinum`, `millia`, `ken`, `zangief`, `axl`, `sol`, `cviper`, `vega`, `guile`, `dan`, `blanka`, `juri`, `ibuki`, `fang`, `faust`, `giovanna`, `zato1`, `goldlewis` — **19** total.)*

### 1.3 Systemic Findings & Top Priorities

1. **Widespread `black-matte` **Pop-out** Knockout Holes (`_base` + `_overhang`):** Spot-verification confirmed that **both** `<key>_base.webp` and `<key>_overhang.webp` share identical transparent alpha punch-throughs inside dark hair, coats, shirts, pants, gloves, and tires (e.g., `ragna` inner shirt, `balrog` hair crown, `kenshi` abs/pants, `abigail` hair spikes/tire pad, `raiden` cowl/neck, `kimberly` braids). Because both layers are affected, these holes are **live and player-visible** in the Fighter Preview modal — even when the **Full Portrait** and **Headshot** are benchmark quality.
2. **Legacy `unmultGlowRegions` Exposure:** `35` pre-#51 fighters still carry `unmultGlowRegions` in `manifest.json`, correlating strongly with bleached black gloves, hair streaks, and rectangular cutout seams (`mbison`, `chipp`, `leo`, `millia`, `zangief`, `cviper`, `zato1`, `goldlewis`, `happychaos`).
3. **True **Source-Damaged** Redraws Are Very Focused (`7` `P0` + `5` `P1` + `2` `P2`):**
   - **Canonical/Identity Errors:** `jin` (reads as silver-haired Vergil in dark coat instead of blonde royal-blue NOL Jin) and `testament` (manic vampire grin instead of composed/melancholic Testament).
   - **Baked-In Artifact / Anatomy Defects:** `potemkin` (vertical rectangular seam baked into chest of `photos/potemkin.webp`), `maki` (hallucinated double-shafted tonfa), `rolento` (two levitating grenades above open palm + stiff pose).
   - **Rachel Alucard Zoom-Out Cohort (`BAD_ZOOM_FULL` / `BAD_ZOOM_HEADSHOT`):** `rachel` (#69, `P0` — tiny ~8–9% face in Full Portrait, ~28% face in Headshot), `mai` (#67, `P1` — zoomed out to thighs/spear with anime outline drift), `urien` (#68, `P1` — slightly wide for Aegis Reflector), `deathadder` (#73, `P1` — zoomed-out Headshot from horns), and `poison` (#78, `P2` — tall cap lowering Headshot face scale).
   - **Strict ADR-0010 Style Drift on #55+:** `baraka` (#61, `P0` heavy comic-ink cross-hatching), `rachel` (#69, `P0`), `mai` (#67, `P1`), `skate` (#88, `P2` slightly older/comic-inked).
4. **Low-Action Cohort (`LOW_ACTION`):** `rolento` (#83, `P0`), `rose` (#58, `P2` calm expression), and `belger` (#82, `P2` upright crossbow stance).

---

## 2. Prioritized Action Queues

### 2.1 `P0` — Must Fix / Redraw Now (`31` fighters)

#### `P0` — Source-Damaged (Redraw) (`7` fighters)

| # | Key | Franchise | Tags | Evidence | Redraw / Fix Note |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 2 | `jin` | BB | `SOURCE_DISHARMONY`, `TECH_ANATOMY` | Spot-verified: reads as Vergil-like fighter (silver/white hair, dark charcoal double-breasted coat, white ascot) instead of canon blonde Jin Kisaragi in royal-blue NOL coat. Overhang also has white matte holes through coat/blade. | Redraw as canon Jin Kisaragi: blonde hair, royal-blue NOL military coat with gold trim/epaulets, Yukianesa ice slash, waist-up hero scale; regenerate Headshot and Pop-out. |
| 10 | `testament` | GG | `SOURCE_DISHARMONY`, `TECH_ANATOMY` | Spot-verified: expression drifts into a grinning vampire villain with bright red eyes rather than canon composed/melancholic Testament. Overhang punches out black top hat, hair, corset, and gloves. | Redraw with canon composed/grim expression and painterly shading; regenerate Headshot and Pop-out (protecting black leather/hair/hat). |
| 11 | `potemkin` | GG | `TECH_ANATOMY` | Spot-verified: baked-in semi-transparent rectangular seam runs vertically across the center of his chest/coat in `photos/potemkin.webp`. Overhang amplifies it into a dead-straight torso split. | Redraw or cleanly heal the baked-in chest rectangle in `photos/potemkin.webp`, then regenerate Pop-out. |
| 61 | `baraka` | MK | `TECH_ANATOMY`, `SOURCE_DISHARMONY` | Spot-verified: heavy black comic-ink outlines/cross-hatching violate ADR-0010 painterly realism bar. Overhang punches huge holes through waist, belt, lower torso, bicep, and spikes. | Redraw in `ryu`/`cammy` painterly realism without heavy comic cross-hatching; re-matte Pop-out preserving dark torso/armor. |
| 69 | `rachel` | BB | `BAD_ZOOM_FULL`, `BAD_ZOOM_HEADSHOT`, `SOURCE_DISHARMONY`, `TECH_ANATOMY` | Spot-verified negative zoom-out benchmark: Full Portrait shows tiny ~8–9% face to fit umbrella/skirt/legs; Headshot shows full corset (~28% face width); style leans anime/comic-ink; overhang traps black pockets in right lightning swirl. | Full redraw in `ryu`/`cammy` painterly realism at tight waist-to-mid-thigh hero framing (let umbrella/skirt exit frame edges), then regenerate ~40%+ face-width Headshot and clean Pop-out. |
| 77 | `maki` | Final Fight | `TECH_ANATOMY` | Spot-verified: viewer's-left hand hallucinates a malformed double-shafted/fused tonfa branching from one crossbar. Overhang has massive trapped black pockets behind left tonfa flame arc, ponytail, and forearm. | Redraw with properly structured twin single-shaft tonfa in natural grips; regenerate Headshot and clean-matte Pop-out. |
| 83 | `rolento` | Final Fight | `TECH_ANATOMY`, `LOW_ACTION` | Spot-verified: two flaming grenades levitate unnaturally above an open palm alongside a stiff baton stance. Overhang shreds left glove/wrist, gouges belt/crotch, and traps black pocket behind elbow. | Redraw with dynamic baton-slash or grenade-throw action (grenades physically gripped, no levitation); regenerate Headshot and clean-matte Pop-out. |

#### `P0` — Pipeline-Damaged (Quick Fix from `720×720` / manifest) (`24` fighters)

| # | Key | Franchise | Tags | Evidence | Quick Fix |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | `ragna` | BB | `TECH_ANATOMY` | Spot-verified (`_base` + `_overhang`): strong photo/headshot, but Pop-out punches out entire black inner shirt, belt gaps, and dark flame-fist wraps. | Re-extract `ragna` Pop-out protecting dark interior fabric/gloves; keep photo and headshot. |
| 12 | `leo` | GG | `TECH_ANATOMY` | Great dual-sword photo/headshot (tiny stray dot near far-right edge). Overhang has rectangular cutout seam bleaching viewer's-right coat sleeve and fur cape. | Clean stray right-edge dot in photo and re-extract Pop-out without rectangular mask seam. |
| 13 | `millia` | GG | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Clean photo/headshot (heavier comic ink, calmer smile). Overhang has severe rectangular seam bleaching viewer's-right black glove transparent. | Re-extract Pop-out fixing rectangular mask seam over dark glove. |
| 17 | `zangief` | SF | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Strong roaring pose and crisp 5-finger hands. Overhang has straight-edged rectangular box chopping bottom-right fire swirl + trapped black pocket. | Re-extract Pop-out without right-side rectangular crop; clear trapped fire-ring pocket. |
| 20 | `cviper` | SF | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Strong electric punch photo/headshot. Overhang bleaches foreground black fingerless glove and leaves dead-straight horizontal black bar behind waist. | Re-extract Pop-out protecting dark glove and clearing horizontal waist bar. |
| 22 | `akuma` | SF | `TECH_ANATOMY` | Fierce photo/headshot cohesive with `ryu`. Overhang punches huge holes straight through dark gi torso and prayer beads. | Re-extract Pop-out preserving dark interior gi and prayer beads. |
| 26 | `mbison` | SF | `TECH_ANATOMY` | Spot-verified: strong photo/headshot (faint seam near left elbow/cape). Overhang has giant rectangular cutout over raised left arm/glove/cape + sharp bottom-left notch. | Rebuild Pop-out from clean matte; blend faint elbow/cape seam in photo. |
| 28 | `blanka` | SF | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Fierce photo/headshot. Overhang carves large transparent hole through left forearm/bicep above shackle + white outline artifacts on wrist/fingers. | Re-matte Pop-out with dark-preservation mask to restore left arm and clean wrist fringe. |
| 30 | `balrog` | SF | `TECH_ANATOMY` | Spot-verified (`_base` + `_overhang`): benchmark photo/headshot, but Pop-out punches out entire dark hair crown to transparent. | Re-matte Pop-out protecting dark hair crown pixels. |
| 34 | `rashid` | SF | `TECH_ANATOMY` | Benchmark photo/headshot. Overhang severely punches out agal headband, chest armor, belt, pouches, and foreground glove. | Rebuild Pop-out using subject segmentation rather than aggressive luminance keying. |
| 36 | `kimberly` | SF | `TECH_ANATOMY` | Benchmark photo/headshot. Overhang punches all dark braids into severe Swiss-cheese transparent holes. | Rebuild Pop-out protecting dark braids from black-keying. |
| 37 | `chipp` | GG | `TECH_ANATOMY` | Benchmark photo/headshot. Overhang has razor-sharp vertical seam through waist/sash/leg, horizontal scarf seam, bleached gloves, and trapped shoulder blob. | Rebuild Pop-out cleanly preserving dark gloves with zero seam bands. |
| 39 | `anji` | GG | `TECH_ANATOMY` | Strong Strive photo/headshot. Overhang cuts large transparent streak through left hair and holes in lower dark hakama. | Re-matte Pop-out protecting dark hair and hakama shadows. |
| 40 | `may` | GG | `TECH_ANATOMY` | Vibrant photo/headshot. Overhang knocks out both black gloves, traps solid black circle in anchor ring, and traps right water-splash pockets. | Re-matte Pop-out restoring gloves and clearing anchor-ring/splash pockets. |
| 43 | `baiken` | GG | `TECH_ANATOMY` | Benchmark photo/headshot. Overhang knocks out dark katana hilt wrap, adds white tsuba fringe, and leaves ponytail speck. | Re-matte Pop-out protecting dark katana hilt wrap and tsuba. |
| 45 | `giovanna` | GG | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Stylish photo/headshot. Overhang punches out black gloves, tie, and belt/buckle area. | Rebuild Pop-out protecting dark clothing/gloves/tie/belt. |
| 46 | `ino` | GG | `TECH_ANATOMY` | Sharp high-energy photo/headshot. Overhang traps glaring black pocket behind guitar neck/midsection and bleaches right wrist/glove/guitar edge. | Rebuild Pop-out clearing trapped guitar pocket and restoring right wrist/glove. |
| 48 | `happychaos` | GG | `TECH_ANATOMY` | Dynamic photo/headshot (mild splayed open left hand). Overhang has sharp rectangular seams under coat tail/bottom, trapped coat/reticle pockets, bleached revolver edges. | Rebuild Pop-out without rectangular seams, clearing pockets and protecting revolver. |
| 49 | `zato1` | GG | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Good photo/headshot. Overhang has massive rectangular cutouts slicing right hand/forearm, left arm/sleeve, and Eddie's jaw, plus trapped black squares. | Re-run Pop-out matting preserving dark suit/gloves and Eddie's jaw. |
| 50 | `goldlewis` | GG | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Strong coffin-swing photo/headshot. Overhang has huge rectangular cutout slicing right arm/shirt/vest + hole in lower coffin corner. | Re-run Pop-out matting preserving vest/shirt and coffin corner. |
| 53 | `raiden` | MK | `TECH_ANATOMY` | Strong photo/headshot matching `ryu`/`cammy`. Overhang erases entire black cowl/neck/chin transparent, leaves ragged fringe under hat, and traps black pocket in right lightning orb. | Re-run Pop-out matting protecting black cowl/neck and clearing right lightning pocket. |
| 65 | `kenshi` | MK | `TECH_ANATOMY` | Spot-verified (`_base` + `_overhang`): strong katana photo/headshot, but Pop-out punches massive holes through abs, pants, and right shoulder + blocky vertical side fades. | Re-run Pop-out matting preserving dark armor/pants interior and smoothing side alpha edges. |
| 80 | `abigail` | Final Fight | `TECH_ANATOMY` | Spot-verified: strong photo/headshot. Overhang punches large holes through top spiky black hair, right tire shoulder pad, and crotch + stray right ribcage scraps. | Re-matte Pop-out with stronger dark-foreground protection for hair, vest, and tires. |
| 92 | `shiva` | SoR | `TECH_ANATOMY` | Spot-verified: crisp photo/headshot. Overhang traps sharp black L-block inside ponytail loop and huge solid black mass inside punch energy arc. | Re-matte Pop-out removing ponytail-loop block and punch-arc black mass. |

---

### 2.2 `P1` — Next-Wave Polish (`32` fighters)

#### `P1` — Source-Damaged (Redraw) (`5` fighters)

| # | Key | Franchise | Tags | Evidence | Redraw Note |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 9 | `platinum` | BB | `SOURCE_DISHARMONY`, `LEGACY_STYLE_HOLDOVER` | Energetic pose and clean overhang, but build reads slightly older/more muscular than canon Platinum with brighter cartoon-styled face. | Future redraw for canon youthful proportions and `ryu`/`cammy` painterly shading. |
| 15 | `ken` | SF | `SOURCE_DISHARMONY`, `LEGACY_STYLE_HOLDOVER` | Strong flaming Shoryuken energy, but heavier comic-ink outlines than `ryu` and bare fists instead of canon red fingerless gloves; tiny white wedge in overhang. | Redraw with canon red fingerless gloves and painterly shading aligned with `ryu`. |
| 23 | `guile` | SF | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | High-res check shows foreground knifehand chop appears to have 4 visible digits (missing/hidden pinky); heavier comic ink; trapped black halo in overhang behind hair/bicep. | Redraw fixing 5-finger knifehand anatomy and aligning shading with `ryu`. |
| 42 | `nagoriyuki` | GG | `TECH_ANATOMY` | Strong art, but `photos/nagoriyuki.webp` has a solid black rectangular margin border cropping red VFX into an inner box; blood-blade curve reads slightly awkward; small gaps in overhang hakama. | Extend/crop VFX past black border or redraw with cleaner blade perspective; re-matte overhang. |
| 67 | `mai` | BB | `SOURCE_DISHARMONY`, `BAD_ZOOM_FULL`, `TECH_ANATOMY` | Full Portrait zoomed out to thighs/spear (~10% face width) with smoother anime/cel outlines violating ADR-0010; overhang traps large black pocket inside ponytail loop + blocky left fade. | Redraw closer waist-to-mid-thigh hero scale in `ryu`/`cammy` painterly realism; re-matte overhang. |

#### `P1` — Pipeline-Damaged (Quick Fix from `720×720` / manifest) (`27` fighters)

| # | Key | Franchise | Tags | Evidence | Quick Fix |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 5 | `tager` | BB | `TECH_ANATOMY` | Strong photo/headshot. Overhang traps black halo between hair/tesla coils + white cutout gap along lower thigh armor. | Re-mask Pop-out clearing hair/coil halo and restoring thigh edge. |
| 7 | `bang` | BB | `TECH_ANATOMY` | Strong `ryu`-level art. Overhang traps black pocket inside right headband ribbon/upper flame loop. | Re-mask Pop-out clearing right headband/flame pocket. |
| 18 | `axl` | GG | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Energetic photo/headshot (heavier ink). Overhang bleaches both black gloves and traps lower-left jacket wedge. | Re-extract Pop-out restoring both gloves and clearing jacket wedge. |
| 19 | `sol` | GG | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Classic photo/headshot (heavier ink). Overhang bleaches sword-gripping glove and punches hole in black undershirt. | Re-extract Pop-out restoring dark glove and undershirt. |
| 21 | `vega` | SF | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Iconic photo/headshot (heavier ink). Overhang bleaches claw wrist cuff and traps black pockets in spark/braid loops. | Re-extract Pop-out restoring dark cuff and clearing spark/braid pockets. |
| 24 | `chunli` | SF | `TECH_ANATOMY` | Strong photo/headshot with clean 5-finger hands. Overhang traps black pockets inside blue Kikoken swirl behind shoulders/waist. | Re-mask Pop-out clearing swirl pockets. |
| 25 | `dan` | SF | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | High-energy photo/headshot. Overhang traps dark blobs behind torso/VFX and knocks out right black belt tail. | Re-key Pop-out restoring black belt tail and clearing VFX blobs. |
| 29 | `dhalsim` | SF | `TECH_ANATOMY` | Strong painterly art. Overhang has hard vertical clip slicing upper-right flame VFX + mild dark halo. | Feather vertical right-edge clip and clean dark halo in Pop-out. |
| 33 | `ibuki` | SF | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Energetic photo/headshot (slightly comic-inked). Overhang has white/cyan matte halos and knocked-out streaks in ponytail/belt wrap. | Re-matte Pop-out restoring hair/sash solidity and removing cyan fringe. |
| 35 | `fang` | SF | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Expressive on-model photo/headshot. Overhang has sharp horizontal notch under left sleeve/armpit + small hip knockout slit. | Re-matte Pop-out removing left notch and filling hip slit. |
| 38 | `ky` | GG | `TECH_ANATOMY` | Strong photo. `headshots/ky.webp` has blotchy brown/dark matte artifacts baked into crown of blonde hair; overhang traps dark patches behind back/lightning. | Re-derive `headshots/ky.webp` cleanly from `photos/ky.webp`; clean overhang lightning patches. |
| 44 | `faust` | GG | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Solid on-model photo/headshot. Overhang has flat horizontal seam slicing right green smoke wisp + dark halo around flame. | Re-matte Pop-out eliminating horizontal smoke seam and dark halo. |
| 52 | `subzero` | MK | `TECH_ANATOMY` | Sharp painterly photo/headshot. Overhang punches holes in top-right hair, left glove knuckles, and belt/waist. | Re-run Pop-out matting restoring hair, glove knuckles, and belt. |
| 59 | `slayer` | GG | `TECH_ANATOMY` | Dynamic photo/headshot. Overhang shows blocky vertical fade on right cape tip, cutout inside cape fold, and gray bat halos. | Re-export Pop-out without blocky fade, protecting cape interior and cleaning bat halos. |
| 64 | `gouken` | SF | `TECH_ANATOMY` | Strong painterly photo/headshot. Overhang traps large black pocket behind right palm/lightning, belt-knot hole, and blocky left alpha fade. | Re-run Pop-out clearing right pocket, restoring belt knot, smoothing left fade. |
| 68 | `urien` | SF | `TECH_ANATOMY`, `BAD_ZOOM_FULL` | Dynamic Aegis Reflector, slightly wide Full Portrait. Overhang traps large black pocket between raised left shoulder/arm and lightning + near mirror edge. | Re-run Pop-out clearing trapped pockets around shoulder/lightning/mirror; optional tighter redraw later. |
| 72 | `gilius` | Golden Axe | `TECH_ANATOMY` | Strong painterly photo/headshot. Overhang traps black pockets inside lightning arcs on both sides. | Re-matte Pop-out clearing lightning-arc pockets. |
| 73 | `deathadder` | Golden Axe | `BAD_ZOOM_HEADSHOT`, `TECH_ANATOMY` | Fierce photo. Headshot slightly zoomed out/low (~28–30% face width) due to huge horns; overhang traps black pocket in upper-right dark lightning. | Tighten Headshot crop around helm/eyes/mouth and re-matte upper-right lightning pocket. |
| 74 | `haggar` | Final Fight | `TECH_ANATOMY` | Dynamic pose (slightly zoomed out, boot tip peeking). Overhang has jagged matte erosion biting into inner green thighs/crotch and boot edge. | Re-matte Pop-out restoring inner-thigh and boot pixels; optional tighter framing later. |
| 84 | `axel` | SoR | `TECH_ANATOMY` | Iconic painterly photo/headshot. Overhang traps black pockets inside flame arc around left forearm/fist. | Re-matte Pop-out flame interior clearing trapped pockets. |
| 85 | `blaze` | SoR | `TECH_ANATOMY` | Dynamic photo/headshot. Overhang traps black pocket inside right blue swirl behind left fist + minor lower-left residue. | Re-matte Pop-out clearing swirl pocket and lower-left residue. |
| 87 | `maxthunder` | SoR | `TECH_ANATOMY` | Powerful photo/headshot. Overhang traps huge black pockets behind both arms/shoulders inside lightning arcs. | Re-matte Pop-out clearing both lightning-arc pockets. |
| 89 | `roo` | SoR | `TECH_ANATOMY` | Great boxing kangaroo photo/headshot. Overhang traps large dark pocket inside left golden punch impact ring. | Re-matte Pop-out clearing golden ring interior. |
| 90 | `ash` | SoR | `TECH_ANATOMY` | Strong canon photo/headshot. Overhang traps black pockets inside left-side lightning arcs. | Re-matte Pop-out clearing left lightning pockets. |
| 91 | `mrx` | SoR | `TECH_ANATOMY` | Strong Tommy-gun photo/headshot. Overhang slices into wooden rifle stock beside right wrist + dark residue around muzzle flash/smoke. | Re-matte Pop-out preserving rifle stock edge and feathering muzzle/smoke alpha. |
| 93 | `electra` | SoR | `TECH_ANATOMY` | Dynamic whip photo/headshot. Overhang traps prominent black halos/pockets inside upper-right and left electric whip curves. | Re-matte Pop-out clearing whip-curve pockets. |
| 94 | `jet` | SoR | `TECH_ANATOMY` | Dynamic rocket-punch photo/headshot. Overhang traps thick black fringes/pockets behind left orange thruster flames. | Re-matte Pop-out feathering thruster flame alpha. |

---

### 2.3 `P2` — Minor Cosmetic Polish (`17` fighters)

#### `P2` — Source-Damaged (Redraw) (`2` fighters)

| # | Key | Franchise | Tags | Evidence | Note |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 41 | `ramlethal` | GG | `SOURCE_DISHARMONY` | Clean across all 3 surfaces; minor temperament/weapon drift (screaming + smaller crossed swords vs. stoic + massive floating greatswords). | Optional future redraw if tightening canon fidelity. |
| 82 | `belger` | Final Fight | `LOW_ACTION` | Clean canon pinstripe suit and sharp headshot; slightly stiff/upright crossbow pose with minimal wind/momentum. | Optional redraw with stronger Dutch tilt and recoil VFX. |

#### `P2` — Pipeline-Damaged (Quick Fix from `720×720` / manifest) (`15` fighters)

| # | Key | Franchise | Tags | Evidence | Quick Fix |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 3 | `noel` | BB | `SOURCE_DISHARMONY` | Strong painterly dual-pistol art (loose hair instead of canon twin-tails); tiny dark smoke ring behind left muzzle flash in overhang. | Optional overhang cleanup on left smoke ring. |
| 4 | `taokaka` | BB | `SOURCE_DISHARMONY` | Great claw energy (quilted yellow puffer vs. canon cream Kaka coat); minor spark smudges in overhang. | Optional stray spark cleanup. |
| 6 | `nu13` | BB | `TECH_ANATOMY` | Dynamic pose and crisp headshot; faint white fringe on wing tips and slight bottom-left trim in overhang. | Optional overhang de-fringe. |
| 8 | `hakumen` | BB | `LEGACY_STYLE_HOLDOVER`, `TECH_ANATOMY` | Crisp white armor and katana spark; open-palm counter gesture and slightly heavier ink; overhang spotless. | No urgent fix needed. |
| 27 | `sagat` | SF | `TECH_ANATOMY` | Benchmark painterly photo/headshot; minor trapped dark strip above flaming tiger in overhang. | Trim dark strip above flame. |
| 31 | `juri` | SF | `LEGACY_STYLE_HOLDOVER` | Dynamic expressive art (slightly comic-shaded); minor hard bottom-left clip on purple sash tail in overhang. | Optional sash-edge feathering. |
| 32 | `ehonda` | SF | `TECH_ANATOMY` | Benchmark painterly art (legitimate sumo open palm); trapped dark pockets inside shockwave rings behind palm. | Clean ring pockets in overhang. |
| 51 | `scorpion` | MK | `TECH_ANATOMY` | Strong painterly art; minor broken chain-link tip dangling lower left and minor dark flame fringe in overhang. | Minor overhang chain/flame cleanup. |
| 56 | `sonya` | MK | `TECH_ANATOMY` | Strong classic MK energy-ring pose; minor dark fringe trapped inside pink ring arcs on left/bottom. | Feather inner ring fringe in overhang. |
| 58 | `rose` | SF | `LOW_ACTION`, `TECH_ANATOMY` | Gorgeous painterly art with calm expression; vertical fade-clip on scarf edges and tiny dark pocket behind card hand in overhang. | Clean scarf edge and card pocket. |
| 60 | `makoto` | BB | `TECH_ANATOMY` | Energetic tonfa strike; minor vertical fade-clip on far right tail edge in overhang. | Clean right tail-edge fade. |
| 62 | `laura` | SF | `TECH_ANATOMY` | Dynamic electric Jiu-Jitsu strike; tiny trapped black spot behind right wrist/sparks in overhang. | Remove tiny wrist spark pocket. |
| 66 | `kitana` | MK | `TECH_ANATOMY` | Dynamic twin steel fans; minor dark slivers trapped inside blue wind swirl arc in overhang. | Clean wind-swirl slivers. |
| 78 | `poison` | Final Fight | `BAD_ZOOM_HEADSHOT` | Strong painterly realism and clean overhang; Headshot slightly zoomed out/low (~30–32% face width) from tall cap. | Trim top headroom above cap in Headshot crop. |
| 88 | `skate` | SoR | `SOURCE_DISHARMONY` | Energetic spinning pose and clean overhang; reads slightly older (early 20s) and more comic-inked than teen SoR2 Skate. | Optional future style/age polish. |

---

## 3. Complete 94-Fighter Index Table

*(Prior Audit: `W1–4` = redrawn/audited in Waves 1–4; `B` = baseline pre-#55; `New` = post-#55 additions never previously audited.)*

| # | Key | Name | Franchise | Custom | Prior Audit | Severity | Damage Type | Tags | Summary |
| :---: | :--- | :--- | :--- | :---: | :---: | :---: | :--- | :--- | :--- |
| 1 | `ragna` | Ragna the Bloodedge | BB | No | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Pop-out punches out black inner shirt, belt gaps, flame-fist wraps |
| 2 | `jin` | Jin Kisaragi | BB | No | W1–4 | `P0` | Source-Damaged | `SOURCE_DISHARMONY`, `TECH_ANATOMY` | Vergil-like silver hair/dark coat vs canon blonde blue NOL Jin; overhang holes |
| 3 | `noel` | Noel Vermillion | BB | No | W1–4 | `P2` | Pipeline-Damaged | `SOURCE_DISHARMONY` | Strong painterly art (loose hair); tiny dark ring in overhang |
| 4 | `taokaka` | Taokaka | BB | No | B | `P2` | Pipeline-Damaged | `SOURCE_DISHARMONY` | Great energy (yellow puffer coat); minor spark flecks in overhang |
| 5 | `tager` | Iron Tager | BB | No | B | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Trapped black halo between hair/coils + thigh armor cutout gap |
| 6 | `nu13` | ν-No. 13 | BB | No | W1–4 | `P2` | Pipeline-Damaged | `TECH_ANATOMY` | Faint white wing-tip fringe and slight bottom-left trim in overhang |
| 7 | `bang` | Bang Shishigami | BB | No | B | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Trapped black pocket in right headband ribbon/upper flame loop |
| 8 | `hakumen` | Hakumen | BB | No | B | `P2` | Pipeline-Damaged | `LEGACY_STYLE_HOLDOVER`, `TECH_ANATOMY` | Slightly heavier ink + open-palm gesture; clean overhang |
| 9 | `platinum` | Platinum the Trinity | BB | No | W1–4 | `P1` | Source-Damaged | `SOURCE_DISHARMONY`, `LEGACY_STYLE_HOLDOVER` | Older/more muscular build and brighter cartoon face vs canon |
| 10 | `testament` | Testament | GG | No | W1–4 | `P0` | Source-Damaged | `SOURCE_DISHARMONY`, `TECH_ANATOMY` | Grinning vampire villain drift + overhang destroys black hat/corset |
| 11 | `potemkin` | Potemkin | GG | No | B | `P0` | Source-Damaged | `TECH_ANATOMY` | Baked-in vertical rectangular seam on chest of Full Portrait |
| 12 | `leo` | Leo Whitefang | GG | No | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Stray right-edge dot; rectangular seam bleaches sleeve/cape in overhang |
| 13 | `millia` | Millia Rage | GG | No | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Rectangular overhang seam bleaches right black glove |
| 14 | `ryu` | Ryu | SF | No | B | `PASS` | None | — | Positive benchmark |
| 15 | `ken` | Ken | SF | No | B | `P1` | Source-Damaged | `SOURCE_DISHARMONY`, `LEGACY_STYLE_HOLDOVER` | Bare fists (missing red gloves) + heavier comic-ink outlines |
| 16 | `cammy` | Cammy | SF | No | B | `PASS` | None | — | Positive benchmark |
| 17 | `zangief` | Zangief | SF | No | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Straight-edged rectangular box cuts right fire swirl in overhang |
| 18 | `axl` | Axl Low | GG | No | B | `P1` | Pipeline-Damaged | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Overhang bleaches both gloves + trapped lower-left wedge |
| 19 | `sol` | Sol Badguy | GG | No | B | `P1` | Pipeline-Damaged | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Overhang bleaches sword glove + undershirt hole |
| 20 | `cviper` | C. Viper | SF | No | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Overhang bleaches foreground glove + horizontal black waist bar |
| 21 | `vega` | Vega | SF | No | B | `P1` | Pipeline-Damaged | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Overhang bleaches wrist cuff + trapped spark/braid pockets |
| 22 | `akuma` | Akuma | SF | No | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Overhang punches huge holes through dark gi torso and beads |
| 23 | `guile` | Guile | SF | No | B | `P1` | Source-Damaged | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Knifehand chop appears 4-digit; overhang hair/bicep black halos |
| 24 | `chunli` | Chun-Li | SF | No | B | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Trapped black pockets inside blue Kikoken swirl in overhang |
| 25 | `dan` | Dan | SF | No | B | `P1` | Pipeline-Damaged | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Trapped VFX blobs + knocked-out right black belt tail in overhang |
| 26 | `mbison` | M. Bison | SF | No | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Faint photo seam; giant rectangular cutout on left arm/cape in overhang |
| 27 | `sagat` | Sagat | SF | No | B | `P2` | Pipeline-Damaged | `TECH_ANATOMY` | Minor trapped dark strip above tiger flame in overhang |
| 28 | `blanka` | Blanka | SF | Yes | W1–4 | `P0` | Pipeline-Damaged | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Large hole carved through left forearm/bicep + wrist fringe in overhang |
| 29 | `dhalsim` | Dhalsim | SF | Yes | W1–4 | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Hard vertical clip slicing upper-right flame VFX in overhang |
| 30 | `balrog` | Balrog | SF | Yes | W1–4 | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Pop-out knocks out entire dark hair crown to transparent |
| 31 | `juri` | Juri Han | SF | Yes | W1–4 | `P2` | Pipeline-Damaged | `LEGACY_STYLE_HOLDOVER` | Minor hard bottom-left sash clip in overhang; slightly comic-shaded |
| 32 | `ehonda` | E. Honda | SF | Yes | W1–4 | `P2` | Pipeline-Damaged | `TECH_ANATOMY` | Trapped dark pockets inside shockwave rings behind palm |
| 33 | `ibuki` | Ibuki | SF | Yes | W1–4 | `P1` | Pipeline-Damaged | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Cyan/white halos + knocked-out streaks in ponytail/belt |
| 34 | `rashid` | Rashid | SF | Yes | W1–4 | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Overhang punches out headband, chest armor, belt, pouches, glove |
| 35 | `fang` | F.A.N.G | SF | Yes | W1–4 | `P1` | Pipeline-Damaged | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Sharp horizontal notch under left armpit + hip knockout slit |
| 36 | `kimberly` | Kimberly | SF | Yes | W1–4 | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Overhang punches dark braids into Swiss-cheese holes |
| 37 | `chipp` | Chipp Zanuff | GG | No | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Vertical waist seam, horizontal scarf seam, bleached gloves, shoulder blob |
| 38 | `ky` | Ky Kiske | GG | No | B | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Blotchy matte artifacts on crown of `headshots/ky.webp` + overhang patches |
| 39 | `anji` | Anji Mito | GG | No | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Knockout streak through left hair + holes in dark hakama |
| 40 | `may` | May | GG | No | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Both black gloves knocked out + trapped anchor-ring/splash pockets |
| 41 | `ramlethal` | Ramlethal Valentine | GG | No | B | `P2` | Source-Damaged | `SOURCE_DISHARMONY` | Clean art; minor temperament/weapon drift (screaming, smaller swords) |
| 42 | `nagoriyuki` | Nagoriyuki | GG | No | W1–4 | `P1` | Source-Damaged | `TECH_ANATOMY` | Solid black outer border box around red VFX in photo; awkward blade curve |
| 43 | `baiken` | Baiken | GG | No | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Dark katana hilt wrap knocked out + white tsuba fringe |
| 44 | `faust` | Faust | GG | No | B | `P1` | Pipeline-Damaged | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Flat horizontal seam slicing right green smoke wisp + flame halo |
| 45 | `giovanna` | Giovanna | GG | No | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Black gloves, tie, and belt/buckle punched out in overhang |
| 46 | `ino` | I-No | GG | No | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Trapped black pocket behind guitar + bleached right wrist/glove |
| 47 | `jacko` | Jack-O | GG | No | W1–4 | `PASS` | None | — | Crisp, dynamic, canon-accurate, clean across all 3 surfaces |
| 48 | `happychaos` | Happy Chaos | GG | No | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Sharp rectangular coat seams, trapped pockets, bleached revolver edges |
| 49 | `zato1` | Zato-1 | GG | No | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Massive rectangular cutouts slicing arms and Eddie's jaw |
| 50 | `goldlewis` | Goldlewis Dickinson | GG | No | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY`, `LEGACY_STYLE_HOLDOVER` | Huge rectangular cutout slicing right arm/shirt/vest + coffin hole |
| 51 | `scorpion` | Scorpion | MK | Yes | B | `P2` | Pipeline-Damaged | `TECH_ANATOMY` | Minor broken chain-link end + dark flame fringe in overhang |
| 52 | `subzero` | Sub-Zero | MK | Yes | B | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Overhang holes in top-right hair, left glove knuckles, belt |
| 53 | `raiden` | Raiden | MK | Yes | B | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Entire black cowl/neck/chin erased transparent + right orb black pocket |
| 54 | `goro` | Goro | MK | Yes | B | `PASS` | None | — | Strong painterly realism, clean 4-arm anatomy and overhang |
| 55 | `johnnycage` | Johnny Cage | MK | Yes | New | `PASS` | None | — | Dynamic shadow-clone pose, tight headshot, clean overhang |
| 56 | `sonya` | Sonya Blade | MK | Yes | New | `P2` | Pipeline-Damaged | `TECH_ANATOMY` | Minor dark fringe inside pink energy ring arcs in overhang |
| 57 | `liukang` | Liu Kang | MK | Yes | New | `PASS` | None | — | Top-tier painterly realism, dragon aura, clean overhang |
| 58 | `rose` | Rose | SF | Yes | New | `P2` | Pipeline-Damaged | `LOW_ACTION`, `TECH_ANATOMY` | Calm expression; minor vertical scarf fade + dark card pocket |
| 59 | `slayer` | Slayer | GG | Yes | New | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Blocky vertical fade on right cape tip + cape cutout + bat halos |
| 60 | `makoto` | Makoto Nanaya | BB | Yes | New | `P2` | Pipeline-Damaged | `TECH_ANATOMY` | Minor vertical fade-clip on far right tail edge |
| 61 | `baraka` | Baraka | MK | Yes | New | `P0` | Source-Damaged | `TECH_ANATOMY`, `SOURCE_DISHARMONY` | Heavy comic-ink cross-hatching + massive overhang torso/belt holes |
| 62 | `laura` | Laura | SF | Yes | New | `P2` | Pipeline-Damaged | `TECH_ANATOMY` | Tiny trapped black spot behind right wrist/sparks |
| 63 | `birdie` | Birdie | SF | Yes | New | `PASS` | None | — | High-bar painterly realism, clean overhang |
| 64 | `gouken` | Gouken | SF | Yes | New | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Large right black pocket, belt-knot hole, blocky left alpha fade |
| 65 | `kenshi` | Kenshi | MK | Yes | New | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Pop-out punches massive holes in abs/pants/shoulder + blocky fades |
| 66 | `kitana` | Kitana | MK | Yes | New | `P2` | Pipeline-Damaged | `TECH_ANATOMY` | Minor dark slivers inside blue wind swirl arc |
| 67 | `mai` | Mai Natsume | BB | Yes | New | `P1` | Source-Damaged | `SOURCE_DISHARMONY`, `BAD_ZOOM_FULL`, `TECH_ANATOMY` | Zoomed out (~10% face) + anime outlines + ponytail loop pocket |
| 68 | `urien` | Urien | SF | Yes | New | `P1` | Pipeline-Damaged | `TECH_ANATOMY`, `BAD_ZOOM_FULL` | Slightly wide Full Portrait + large shoulder/lightning black pocket |
| 69 | `rachel` | Rachel Alucard | BB | Yes | New | `P0` | Source-Damaged | `BAD_ZOOM_FULL`, `BAD_ZOOM_HEADSHOT`, `SOURCE_DISHARMONY`, `TECH_ANATOMY` | Negative benchmark: ~8–9% full face, ~28% HS face, anime drift, overhang pocket |
| 70 | `axbattler` | Ax Battler | Golden Axe | Yes | New | `PASS` | None | — | Top-tier painterly realism, roaring swing, clean overhang |
| 71 | `tyris` | Tyris Flare | Golden Axe | Yes | New | `PASS` | None | — | Top-tier painterly realism, fire dragon, clean overhang |
| 72 | `gilius` | Gilius Thunderhead | Golden Axe | Yes | New | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Trapped black pockets inside lightning arcs on both sides |
| 73 | `deathadder` | Death Adder | Golden Axe | Yes | New | `P1` | Pipeline-Damaged | `BAD_ZOOM_HEADSHOT`, `TECH_ANATOMY` | HS zoomed out (~28–30% face) due to horns + upper-right pocket |
| 74 | `haggar` | Mike Haggar | Final Fight | Yes | New | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Jagged matte erosion into inner green thighs/crotch and boot |
| 75 | `cody` | Cody Travers | Final Fight | Yes | New | `PASS` | None | — | Dynamic punch, tight headshot, clean overhang |
| 76 | `guy` | Guy | Final Fight | Yes | New | `PASS` | None | — | Crisp Bushinryu stance, tight headshot, clean overhang |
| 77 | `maki` | Maki Genryusai | Final Fight | Yes | New | `P0` | Source-Damaged | `TECH_ANATOMY` | Hallucinated double-shafted tonfa + massive trapped black pockets |
| 78 | `poison` | Poison | Final Fight | Yes | New | `P2` | Pipeline-Damaged | `BAD_ZOOM_HEADSHOT` | HS slightly zoomed out (~30–32% face) from tall cap |
| 79 | `hugo` | Andore (Hugo) | Final Fight | Yes | New | `PASS` | None | — | Explosive charge, tight headshot, clean overhang |
| 80 | `abigail` | Abigail | Final Fight | Yes | New | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Overhang punches holes in hair spikes, tire pad, and crotch |
| 81 | `sodom` | Sodom | Final Fight | Yes | New | `PASS` | None | — | Detailed armor, tight headshot, clean overhang |
| 82 | `belger` | Belger | Final Fight | Yes | New | `P2` | Source-Damaged | `LOW_ACTION` | Stiff/upright crossbow pose with minimal wind/momentum |
| 83 | `rolento` | Rolento | Final Fight | Yes | New | `P0` | Source-Damaged | `TECH_ANATOMY`, `LOW_ACTION` | Levitating grenades + stiff pose + shredded overhang glove/belt |
| 84 | `axel` | Axel Stone | SoR | Yes | New | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Trapped black pockets inside left forearm/fist flame arc |
| 85 | `blaze` | Blaze Fielding | SoR | Yes | New | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Trapped black pocket inside right blue swirl behind left fist |
| 86 | `adam` | Adam Hunter | SoR | Yes | New | `PASS` | None | — | Fierce boxer stance, tight headshot, clean overhang |
| 87 | `maxthunder` | Max Thunder | SoR | Yes | New | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Huge trapped black pockets behind both shoulders in lightning arcs |
| 88 | `skate` | Eddie (Skate) | SoR | Yes | New | `P2` | Pipeline-Damaged | `SOURCE_DISHARMONY` | Slightly older/comic-inked than teen SoR2 Skate; clean overhang |
| 89 | `roo` | Roo (Victy) | SoR | Yes | New | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Large trapped dark pocket inside left golden punch impact ring |
| 90 | `ash` | Ash | SoR | Yes | New | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Trapped black pockets inside left lightning arcs |
| 91 | `mrx` | Mr. X | SoR | Yes | New | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | White slice into rifle stock + dark muzzle/smoke residue |
| 92 | `shiva` | Shiva | SoR | Yes | New | `P0` | Pipeline-Damaged | `TECH_ANATOMY` | Sharp black L-block in ponytail loop + huge punch-arc black mass |
| 93 | `electra` | Electra | SoR | Yes | New | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Prominent black halos/pockets inside electric whip curves |
| 94 | `jet` | Jet | SoR | Yes | New | `P1` | Pipeline-Damaged | `TECH_ANATOMY` | Thick black fringes/pockets behind left orange thruster flames |

## 4. Remediation Log (2026-12-27)

### Completed: All 7 `P0` Source-Damaged Redraws + All 24 `P0` Pipeline-Damaged Pop-outs
- **New Windows-native Headless Chrome `<canvas>` processor:** Added [reprocess-portraits-canvas.mjs](../scripts/reprocess-portraits-canvas.mjs) (modeled on `prematte-standees.mjs`) using a tight **corner-sampled `black-matte`** extractor (supports both pure `#000000` and dark navy-slate studio backdrops), **zero `unmultGlowRegions`**, and stale `excludeRects` clearing. Reuses `applyOverhangMask`, `taperSquareEdgeEffects`, and `computeAutoHeadshotCrop` directly from `import-portraits.mjs`.
- **All 7 `P0` Source-Damaged Redraws Ingested & Visually Verified (`photos/`, `headshots/`, `popouts/`, manifest hashes locked):**
  - `jin` (#2): Redrawn as canonical golden-blonde Jin Kisaragi in royal-blue NOL coat with gold epaulets and Yukianesa ice slash.
  - `testament` (#10): Redrawn with calm, composed, melancholic piercing gaze (no vampire grin) and crimson blood-scythe *Unholy Diver*.
  - `potemkin` (#11): Redrawn with seamless painterly olive-drab trench coat (zero chest rectangle seam) and foreshortened steel-gauntlet lunge.
  - `baraka` (#61): Redrawn in strict ADR-0010 oil-painterly realism (zero comic-ink cross-hatching) with crossed Tarkatan blades.
  - `rachel` (#69): Redrawn at tight waist-up hero scale (eliminating the zoomed-out boots/skirt/corset framing) with corkscrew twin-tails, bat-topped *Nago*, and violet lightning.
  - `maki` (#77): Redrawn with clean single-shaft twin wooden tonfas and recentered Headshot (`x:160, y:120, w:420, h:525`).
  - `rolento` (#83): Redrawn with dynamic foreshortened baton swing, physically gripped smoking grenade (zero levitation), and recentered Headshot (`x:465, y:12, w:420, h:525`).
- **All 24 `P0` Pipeline-Damaged Pop-outs Re-matted (`_base.webp` + `_overhang.webp`, `unmultGlowRegions` cleared, manifest hashes locked):**
  `ragna`, `leo`, `millia`, `zangief`, `cviper`, `akuma`, `mbison`, `blanka`, `balrog`, `rashid`, `kimberly`, `chipp`, `anji`, `may`, `baiken`, `giovanna`, `ino`, `happychaos`, `zato1`, `goldlewis`, `raiden`, `kenshi`, `abigail`, `shiva`.
  - Dark shirts, gi, hair crowns, braids, coats, gloves, cowls, tires, and armor are now solid with zero `unmultGlowRegions` rectangular cutouts.
  - *Minor follow-up polish items remaining (optional):* `raiden` hat-brim shadow speck, `kenshi` small crotch notch, `may` anchor-ring center dot, `shiva` punch-arc dark spot.
- **All 27 `P1` Pipeline-Damaged Pop-outs Re-matted & Spot-Checked (`_base.webp` + `_overhang.webp`, `unmultGlowRegions` cleared, manifest hashes locked):**
  `tager`, `bang`, `axl`, `sol`, `vega`, `chunli`, `dan`, `dhalsim`, `ibuki`, `fang`, `ky`, `faust`, `subzero`, `slayer`, `gouken`, `urien`, `gilius`, `deathadder`, `haggar`, `axel`, `blaze`, `maxthunder`, `roo`, `ash`, `mrx`, `electra`, `jet`.
  - All dark garments, gloves, belts, hair, armor, thighs (`haggar`), and rifle stock (`mrx`) are solid with zero `unmultGlowRegions` rectangular cutouts or new regressions.
  - *Note:* `ky` (`headshots/ky.webp` crown blotch), `deathadder` (Headshot zoom), and `urien` (wide Full Portrait) remain tracked as minor non-Pop-out polish items.
- **Remaining 20 Pop-outs Re-matted & Spot-Checked (with targeted `manifest.json` tweaks for `raiden`, `kenshi`, `may`, `shiva`):**
  `noel`, `taokaka`, `nu13`, `sagat`, `juri`, `ehonda`, `scorpion`, `sonya`, `rose`, `makoto`, `laura`, `kitana`, `ken`, `guile`, `nagoriyuki`, `mai`, `raiden`, `kenshi`, `may`, `shiva`.
  - Targeted fixes verified spotless: `raiden` hat-brim shadow protected (`{x:0.40, y:0.15, w:0.22, h:0.10}`), `kenshi` lower pants/crotch protected (`{x:0.40, y:0.72, w:0.22, h:0.18}`), `may` anchor-ring hole cleared (`[0.90, 0.12]`), `shiva` punch-arc seed added (`[0.80, 0.36]`).
- **All Pop-outs Fixed Across the 94-Fighter Roster (`71` re-matted + `7` redrawn = `78` updated, zero `unmultGlowRegions` remaining on updated fighters).**
- **2026-12-31 Targeted Redraws & Surgical Anatomy/Prop Fixes (`deathadder`, `nora`, `poison`):**
  - **`deathadder`** (#73, Golden Axe): Upgraded to semi-realistic painterly shading with clearly visible molten-amber eyes, roaring axe-cleave pose, strictly **2 arms / 2 five-fingered hands** gripping the Golden Axe shaft (phantom 3rd hand removed), tightened Zangief-scale Headshot (`312,50,392×490`), and spotless `black-matte` + `seedBgPoints` pop-out.
  - **`nora`** (#91, Streets of Rage 4): Upgraded to semi-realistic painterly shading with bright visible icy-blue eyes under her glossy crimson military cap, energetic action pose, and **100% logical single-strand braided bullwhip** (clean pommel butt cap with zero cord exiting the back of her grip, one unbroken overhead-to-right tapering lash, zero disconnected leg strands) + spotless `seedBgPoints` pop-out.
  - **`poison`** (#78, Final Fight): Upgraded for full classic *Final Fight* / *USF4* lore fidelity (cropped white sleeveless tank top with no non-canon vest, black studded choker/armbands/wristbands, bare uncuffed `5+5` hands, blue denim cutoffs with silver chain belt & dangling hip handcuffs, fitted black studded biker cap, **classic short rigid equestrian riding crop with flat leather slapper tip**), tightened Cammy-scale Headshot (`356,14,368×460`), and spotless `seedBgPoints` pop-out.
- **Remaining Non-Pop-out Items:** `5` `P1` Source-Damaged redraws (`platinum`, `ken`, `guile`, `nagoriyuki`, `mai`), `2` `P2` Source-Damaged redraws (`ramlethal`, `belger`), and `1` minor Headshot/crop item (`ky`).

---

## 5. What Is Left To Do

All `P0` defects (7 redraws + 24 Pop-outs), all roster Pop-out matting issues, and the `deathadder`/`poison`/`nora` portrait fixes are resolved. Only **8 non-Pop-out polish items** remain:

### 5.1 Quick Headshot Re-Crops (`1` Pipeline-Damaged remaining)
These can be fixed immediately from the existing `720×720` `photos/<key>.webp` using `scripts/reprocess-portraits-canvas.mjs` (or a small crop helper):
- [ ] **`ky`** (#38, `P1` — GG): Re-derive `headshots/ky.webp` cleanly from `photos/ky.webp` to eliminate the blotchy brown/dark matte artifacts baked into the top crown of his blonde hair.
- [x] **`deathadder`** (#73, `P1` — Golden Axe): Regenerated with semi-realistic painterly realism, visible molten-amber eyes, verified 2-hand axe grip, tightened Headshot (`312,50,392×490`), and rematted pop-out (`2026-12-31`).
- [x] **`poison`** (#78, `P2` — Final Fight): Regenerated for classic *Final Fight* / *USF4* lore accuracy (white cropped tank top, bare uncuffed hands, hip handcuffs, classic short rigid equestrian riding crop), tightened Headshot (`356,14,368×460`), and rematted pop-out (`2026-12-31`).

### 5.2 `P1` Source-Damaged Redraws (`5` fighters — waiting on image-generation quota reset)
Generate `1:1` painterly replacement art on `#000000` matching `ryu`/`cammy` and ingest via `node scripts/reprocess-portraits-canvas.mjs --ingest-raw ...`:
- [ ] **`platinum`** (#9, `P1` — BB, `LEGACY_STYLE_HOLDOVER`): Redraw to match canon youthful Platinum proportions and `ryu`/`cammy` painterly shading (current arms/build read slightly older/more muscular with a brighter cartoon-style face).
- [ ] **`ken`** (#15, `P1` — SF, `LEGACY_STYLE_HOLDOVER`): Redraw wearing canon **red fingerless gloves** (currently bare-fisted) and `ryu`-aligned painterly brushwork (reducing heavy comic-ink outlines).
- [ ] **`guile`** (#23, `P1` — SF, `LEGACY_STYLE_HOLDOVER`): Redraw to fix the **4-digit foreground knifehand chop** (ensure clear 5-finger anatomy) and align shading with `ryu`.
- [ ] **`nagoriyuki`** (#42, `P1` — GG): Redraw (or outpaint/crop) to remove the solid black outer rectangular border box around the red VFX in `photos/nagoriyuki.webp` and clean up the awkward blood-blade curve across his chest.
- [ ] **`mai`** (#67, `P1` — BB, strict ADR-0010): Redraw at **tighter waist-to-mid-thigh hero scale** (currently zoomed out to thighs/spear with ~10% face width) in `ryu`/`cammy` painterly realism (replacing smoother anime/cel outlines).

### 5.3 `P2` Source-Damaged Redraws (`2` fighters — optional / lowest priority)
- [ ] **`ramlethal`** (#41, `P2` — GG): Optional canon/temperament redraw (calm/stoic intense glare with massive floating greatswords behind her instead of screaming with smaller crossed swords).
- [ ] **`belger`** (#82, `P2` — Final Fight): Optional action redraw with stronger Dutch tilt, forward lean, and crossbow recoil VFX (current upright stance has low kinetic momentum).

### 5.4 Final Verification Pass (After Remaining Fixes)
- [ ] Run `npm.cmd run build:game` and `npx.cmd tsx --test tests/portraits.test.ts` (confirm 9/9 pass and `< 30 MB` asset budget).
- [ ] Run a live browser `2×` zoom visual check across **Fighter Select (`3:4` cards)**, **Fighter Preview modal (`_base` + `_overhang` Pop-out)**, **Match HUD (`1:1` avatar)**, and **mirrored Arena Plaque (`scaleX(-1)`)** for the 7 new `P0` redraws (`jin`, `testament`, `potemkin`, `baraka`, `rachel`, `maki`, `rolento`) and any newly added `P1` fixes.


