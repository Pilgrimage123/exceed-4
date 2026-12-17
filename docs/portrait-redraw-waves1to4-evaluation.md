# Portrait Redraw Evaluation & Post-Mortem (Waves 1–4: 16 Fighters)

**Date:** 2026-12-17  
**Scope:** Full empirical and visual evaluation of all **16 redrawn fighters** across **Waves 1–4** (`ibuki`, `fang`, `dhalsim`, `juri`, `kimberly`, `blanka`, `ehonda`, `rashid`, `balrog`, `testament`, `noel`, `platinum`, `jin`, `nu13`, `jacko`, `nagoriyuki`) compared directly against **`ryu`** (`assets/portraits/raw/ryu.jpg`, `headshots/ryu.jpg`), **`cammy`**, the archived pre-redraw originals (`assets/portraits/archive/wave1..4-originals/`), and every guideline in `docs/character-portrait-creation-guide.md` and `docs/portrait-ryu-comparison-and-pipeline-audit.md`.

All four UI crops/surfaces were inspected directly on disk: `1024×1024` raw sources, `480×600` (`4:5`) headshots, simulated `552×720` (`3:4`) Fighter Select card crops, and `720×720` (`1:1`) `_overhang.webp` pop-out cutouts composited over `#0c1322`.

---

## 1. Executive Answers to Key Questions

### 1.1 Did We Correct All Originally Found Problems?
**Mostly yes — dramatically on sharpness, pop-out matting, and arcade energy; partially on complete elimination of anime/comic stylization.**

| Audit Pillar | Status Across 16 Redrawn Fighters | Honest Verdict |
| :--- | :---: | :--- |
| **Sharpness & Pipeline Blur Bug** | **✅ 16 / 16 Fixed** | Eliminated the half-resolution (`140–240 px`) headshot crop bug completely. Redrawn headshots jump from `19.6–81.7` (custom) and `134.9–454.5` (baseline) up to **`811–1629` foreground Laplacian variance (`fgLapVar`)** vs. **`ryu` (`332`)** and **`cammy` (`748`)** — a **12×–68× crispness gain** on custom fighters and **2.2×–6.6×** on Wave 3–4 upgrades. |
| **Pop-Out Matting Destruction (`*_base/overhang.webp`)** | **✅ 16 / 16 Fixed** | Switched all 16 to clean **`black-matte`** with interior pocket flood (`seedBgPoints`) and zero destructive `unmultGlowRegions`. Completely fixed `blanka`'s swiss-cheese chest holes, `dhalsim`/`juri`/`ehonda` skin & hair bleaching, `ehonda`'s pixel-unit `protectRects`, `kimberly`'s chewed braids, `rashid`'s trapped black slabs, and `ibuki`'s cyan sticker outline. |
| **Over-the-Top 90s Arcade Energy** | **✅ 16 / 16 Fixed** | Zero calm/stationary mugshots remain among the 16. `dhalsim` (roaring *Yoga Flame*), `jin` (mid-Iaido katana unsheath), `nu13` (airborne saber plunge), `nagoriyuki` (Blood Rage fanged roar), `testament` (wicked smirk + sweeping scythe), `noel` (mid-spin *Bolverk* volley), `platinum` (leaping staff swing), and `kimberly` (lunging right cross) all read as peak combat impact frames. |
| **Rare Open-Hand / Splayed-Palm Cliché** | **✅ Fixed (Waves 2–4)** | After codifying the rare open-palm rule post-Wave 1, Waves 2–4 restrict splayed open palms to **strictly 1 of 12 (`ehonda`'s *Hundred Hand Slap*)**; the other 11 drive dynamism through clenched fists, gun/weapon grips, or orb holds. *(Wave 1 keeps 2 open-hand poses: `dhalsim` Yoga Fire channel and `juri` splayed claw.)* |
| **`fast/` WebP Resolution Deficit** | **⚠️ Partially Fixed** | `scripts/process-portraits.mjs` upgraded `fast/headshots` on all 16 redrawn fighters to **full `480×600`** (`40–59 KB`) and `fast/photos` to **`640×640`** (`61–93 KB`). However, **`fast/popouts` remain downscaled to `540×540`** (still upscaling on Retina modal stages), and un-redrawn baseline fighters (`ryu`, `cammy`, etc.) still serve `320×400` `fast/headshots` — creating an uneven two-tier `fast/` cache across the 50-fighter roster. |

---

### 1.2 Did We Reach "Zero Anime-Face Characters"?
**No — close (`12 / 16` cleanly semi-realistic), with `1` clear anime-proportioned face outlier (`platinum`) and `3` borderline stylized/comic-ink hybrids.**

Converting cel-shaded fighters away from flat anime rendering succeeded **100% on shading/surface texture** (zero flat cel-shaded skin or plastic cel hair remains), **but facial proportions and outline density still separate cleanly into three tiers relative to `ryu`:**

1. **True `ryu` / `cammy` Semi-Realistic Painterly Realism (`8` fighters — Strongest Match):**
   - **`balrog`**, **`testament`**, **`noel`**, **`nagoriyuki`** *(Waves 3–4 — closest match to `ryu`/`cammy` oil brushwork, natural `~1.05×` human eye proportions, realistic nose bridges, skin pores, and soft broken edges)*, plus **`dhalsim`**, **`blanka`**, **`ehonda`**, **`rashid`** *(strong semi-realistic male anatomy and chiseled facial structure, though `ehonda`, `blanka`, and `rashid` carry slightly crisper dark ink edge contours than `ryu`)*.
   - **`noel`** is the single biggest anime-to-realism turnaround in the project: her old `2–3 px` inked doll-eyes and tiny dot nose are gone, replaced by natural adult facial bones, sunlit skin texture, fierce shouting jaw, and zero wrist rings.
2. **Semi-Realistic Anatomy With Graphic Comic-Ink Contour Holdovers (`4` fighters):**
   - **`ibuki`**, **`juri`**, **`kimberly`** *(sculpted cheekbones, realistic skin highlights, fierce/athletic faces — yet clean `1–1.5 px` black comic outlines wrap eyes, clothing seams, and hair locks like polished Udon/Capcom comic cover art rather than `ryu`'s raw unpainted dry-brush edges)*, plus **`fang`** *(deliberately exaggerated cartoon/maniacal villain nose & teeth per character canon, now textured with crisp painterly wrinkles and glasses refraction instead of flat Disney cel paint)*.
3. **Clear Anime-Proportioned Survivor (`1`) + Borderline Stylized-Anime Hybrids (`3`):**
   - **`platinum` (Clear Outlier):** Painted in rich volumetric oil brushstrokes with zero cel-shading, **yet retains noticeably oversized wide-set anime eyes (`~1.25–1.3×` adult scale), tiny upturned button nose, and rounded young-anime jaw**. Even allowing for her canonical youth, next to `noel` and `cammy` she still reads as a *"painterly anime magical girl."*
   - **`jin` (Hybrid Borderline):** Sharp realistic skin texture, fierce clenched teeth, and textured wool coat, **yet retains a sleek bishōnen V-jaw, smooth hairline locks, and large luminous cyan irises** straddling the line between realistic painting and *Arcane*/anime stylization.
   - **`nu13` & `jacko` (Hybrid Stylized Fantasy):** Both gained aggressive open-mouthed shouts/manic grins, sculpted teeth, and lifelike dermis shine — **yet crisp dark lash/lip contour lines, large bright eyes (`jacko`), and sci-fi HUD lens framing (`nu13`)** still feel slightly more stylized comic/fantasy illustration than `ryu`.

> *(Roster Coverage Context: Waves 1–4 refreshed 16 high-priority fighters. Baseline anime/comic-ink and lower-energy outliers not yet touched — `may`, `taokaka`, `ramlethal`, `anji`, `millia`, `ky`, `sol`, `ragna`, `ino`, `cviper`, `dan`, `mbison`, `bang`, and `akuma_base.webp` — remain unchanged.)*

---

### 1.3 Were Any New Problems Created? (Top, Side & UI Crop Audit)
**Yes — pushing high-energy diagonal weapons, swirling energy arcs, and wide reach-out poses created several new pop-out edge clips, tighter headshot crown trims, and `3:4` Select-Card side-limb slices:**

1. **New Top & Side Pop-Out Edge Clipping (`popouts/*_overhang.webp`):**
   Whereas our guidelines target **`2–4%` clean `#000000` top/left/right margins**, **6 fighters clip noticeably** at the outer `1:1` borders (`> 10%` edge run) and **5 more brush side/top edges** (`1–10%`):
   - **High Top Clips (`y = 0`, `mT = 0%`):** **`ibuki`** (`21.9%` top — flying ponytail whips straight out top edge + `4.7%` right kunai/sparks), **`jacko`** (`18.2%` top — upper flame arc slices flat across `y = 0`), **`nu13`** (`13.3%` top — vertical wing blades & upper-left floating sword pommel slice across `y = 0`), **`juri`** (`11.8%` top — purple Feng Shui arc tips exit `y = 0`), and **`dhalsim`** (`10.3%` top / `7.3%` right — *Yoga Flame* blast hits upper-right corner).
   - **Wide Side Clips (`x = 0` or `x = W`):** **`noel`** (`12.0%` left, `20.3%` right — flying scarf ribbons exit both sides cleanly), **`ehonda`** (`12.5%` right slap blur + `1.4%` left), **`blanka`** (`11.0%` left mane/sparks), **`balrog`** (`10.3%` left *Turn Punch* fire), **`kimberly`** (`5.6%` right spray mist/braid), and **`rashid`** (`3.3%` top / `2.4%` left keffiyeh tail).
   - **Zero-Clip Margin Champions (`0/0/0%` clip, `1–5%` margins):** **`fang`**, **`testament`**, **`platinum`**, **`jin`**, and **`nagoriyuki`** stay 100% unclipped inside all three top/left/right borders.
2. **Tight `4:5` Headshot Framing (`headshots/*.jpg`) on Tall Crowns / Props:**
   - **`nu13` (`y: 96`):** Upper crown of her white ponytail dome is sliced slightly across the top edge of the `4:5` headshot (chosen to keep eyes near `~47%` instead of sinking below vertical center).
   - **`ibuki` (`y: 135`):** Headband ponytail wraps touch the top border (`y = 0` of headshot) and flow out of frame.
   - **`juri` (`y: 38`) & `platinum` (`y: 120`):** Right hair-bun horn tip (`juri`) and top-left ponytail ribbon (`platinum`) barely kiss the top border of the headshot.
   - **`jacko` (`x: 416, y: 65`):** Tilted pumpkin mask stem touches top edge and right ear edge of mask exits slightly at right border of the `4:5` bust.
3. **`3:4` Select Card (`552×720` Top-Center Cover Slice) Side-Limb Slicing:**
   - In the `3:4` Fighter Select grid, CSS crops ~`84 px` (`11.7%`) off both left and right sides of `720×720` `photos/*.jpg`. On wide action poses, that slices extended props/rear hands cleanly mid-limb: **`kimberly`** (spray can sliced vertically in half), **`fang`** (reaching left claw knuckles cut off), **`jin`** (raised katana pommel hand cut mid-grip on left), **`rashid`** (raised left fist clipped upper-right), **`blanka`** (left shackled fist sliced on right), and **`platinum`** (staff star tip & right pigtail tip sliced upper-right). Only **faces, torsos, and primary action vectors** remain intact inside the `2:3`/`3:4` center core.
4. **Prompted `"4% Pure Black Outer Margins"` Artifact & Minor Canon/Anatomy Quirks:**
   - Explicitly prompting *"keep 4% pure black outer margins"* on Wave 3–4 led the image generator to render a faint outer frame border of `rgb(0,0,0)` around `rgb(7..9,7..9,7..9)` inner background on `testament`, `platinum`, `jin`, `jacko`, and `nagoriyuki`. (`black-matte` floods both cleanly so runtime cards/popouts show zero seam, though `raw/*.jpg` histogram reveals the faint border.)
   - **Minor Visual/Canon Notes:** `kimberly` shows faint translucent sweat droplets on forehead/cheek (subtle rather than cartoon icons, though near the §2.2 guideline boundary); `nagoriyuki`'s odachi curves deeply like a saber below the guard; `nu13` physically holds one saber hilt rather than strictly hovering blades; `balrog`'s rear left boxing glove reads slightly small against his exaggerated 35mm *Turn Punch* foreground arm; `testament` is sharp (`895` HS) yet noticeably softer-grained than `nagoriyuki`/`rashid` (`967` raw `fgLapVar` vs `1207–1730`).

---

## 2. Quantitative Metrics & Visual Matrix (Waves 1–4 vs. `ryu` & Archived Originals)

*(Laplacian variance `fgLapVar` computed over foreground pixels `luma > 16`; Pop-Out `T/L/R` Clip `%` & Minimum Margin `%` measured from `_overhang.webp` alpha > 20 over top `82%` height.)*

| Wave | Fighter | Raw `fgLapVar` *(Old)* | HS Crop `w×h@(x,y)` | HS `fgLapVar` *(Old)* | `fast/` HS (`KB`) | PopOut Clip `T / L / R %` | Min Margin `T / L / R %` | Style vs. `ryu` | Energy & Pose Verdict | New / Remaining Flaws |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- | :--- | :--- |
| **Bench** | **`ryu`** | `1209` | `416×520@(348,36)` | **`332`** | `320×400` (`21K`) | `0 / 0 / 0%` | `4.7 / 3.5 / 0.4%` | **Painterly Dry-Brush Ref** | Kiai roar + Hadouken | Legacy `320×400` `fast/` HS |
| **Bench** | **`cammy`** | `2903` | `384×480@(352,14)` | **`748`** | `320×400` (`31K`) | `0 / 0 / 0%` | `0.3 / 0.3 / 8.1%` | **Painterly Ref (White Matte)** | Over-shoulder guard | Legacy `#FFFFFF` matte + `320×400` `fast/` |
| **W1** | **`ibuki`** | `4255` *(`1936`)* | `360×450@(260,135)` | **`1162`** *(`82`)* | `480×600` (`47K`) | **`21.9` / `0` / `4.7%`** | **`0` / `0.3` / `0.1%`** | Painterly + crisp comic ink | Kunai dash + smoke bomb | **High top ponytail clip** (`21.9%`) + right kunai edge touch; ponytail clips top of `4:5` HS |
| **W1** | **`fang`** | `2662` *(`1108`)* | `392×490@(424,72)` | **`1251`** *(`82`*)* | `480×600` (`56K`) | **`0 / 0 / 0%`** | `2.2 / 2.2 / 3.3%` | Textured theatrical caricature | Manic hunched poison claw | Left claw knuckles sliced on `3:4` Select card |
| **W1** | **`dhalsim`** | `941` *(`776`*)* | `384×480@(288,55)` | **`811`** *(`20`*)* | `480×600` (`42K`) | **`10.3` / `0` / `7.3%`** | **`0` / `4.4` / `0.1%`** | **True painterly realism** | Roaring Yoga Flame breath | Fire plume clips upper-right corner (`10.3%`/`7.3%`); open palm (early W1) |
| **W1** | **`juri`** | `1467` *(`1032`*)* | `400×500@(372,38)` | **`1361`** *(`20`)* | `480×600` (`40K`) | **`11.8` / `0` / `0%`** | **`0` / `1.3` / `1.3%`** | Semi-real + fine comic ink | Feral grin + Feng Shui kick prep | Purple energy tips clip top (`11.8%`); right bun touches HS top; open palm (early W1) |
| **W2** | **`kimberly`** | `1618` *(`1911`)* | `408×510@(406,85)` | **`1200`** *(`279`)* | `480×600` (`53K`) | `0 / 0 / 5.6%` | `1.1 / 0.3 / 0.1%` | Realistic bone + crisp ink | Shouting lunging right punch | Right mist touch (`5.6%`); spray-can sliced on `3:4` card; tiny forehead sweat drops |
| **W2** | **`blanka`** | `1789` *(`1612`)* | `408×510@(436,85)` | **`1013`** *(`28`)* | `480×600` (`56K`) | `0 / 11.0 / 0%` | `0.7 / 0.1 / 1.1%` | Realistic beast + comic ink | Fanged crouch + electric surge | Left mane/sparks hit border (`11.0%`); rear fist sliced on `3:4` card |
| **W2** | **`ehonda`** | `1458` *(`1153`)* | `416×520@(257,38)` | **`1230`** *(`40`)* | `480×600` (`49K`) | `0 / 1.4 / 12.5%` | `1.7 / 0.1 / 0.1%` | **Painterly sumo realism** | Roaring *Hundred Hand Slap* | Slap motion lines exit right (`12.5%`) & left (`1.4%`); fingertips enter lower-right HS |
| **W2** | **`rashid`** | `1730` *(`1281`)* | `400×500@(378,48)` | **`1629`** *(`59`)* | `480×600` (`59K`) | `3.3 / 2.4 / 0%` | `0 / 0.1 / 0.7%` | Realistic bone + comic ink | Roaring wind-cyclone rush | Keffiyeh tail kisses upper-left (`3.3%`/`2.4%`); rear fist clipped on `3:4` card |
| **W3** | **`balrog`** | `1343` *(`1023`)* | `408×510@(378,40)` | **`988`** *(`62`)* | `480×600` (`43K`) | `0 / 10.3 / 0%` | `6.0 / 0.1 / 1.8%` | **True `ryu` painterly match** | Roaring *Turn Punch* hook | Fire trail around glove hits left border (`10.3%`); rear glove slightly small |
| **W3** | **`testament`** | `967` *(`713`)* | `416×520@(332,36)` | **`895`** *(`135`)* | `480×600` (`42K`) | **`0 / 0 / 0%`** | **`4.9 / 4.9 / 4.9%`** | **True `ryu` painterly match** | Wicked grin + Blood Scythe | Slightly softer brushstroke grain (`967` raw); subtle `4%` double-black outer rim in raw |
| **W3** | **`noel`** | `1471` *(`2593`)* | `400×500@(348,28)` | **`1011`** *(`398`)* | `480×600` (`44K`) | `0 / 12.0 / 20.3%` | `3.6 / 0.1 / 0.1%` | **True `cammy` painterly match** | Shouting dual *Bolverk* Gun-Kata | White ribbons clip both left (`12%`) & right (`20.3%`) popout edges |
| **W3** | **`platinum`** | `1899` *(`1590`)* | `408×510@(405,120)` | **`1004`** *(`390`)* | `480×600` (`53K`) | **`0 / 0 / 0%`** | `1.1 / 1.8 / 3.8%` | Oil paint, **anime face ratios** | Exuberant leaping staff swing | **Remaining anime-proportioned face** (`~1.25–1.3×` eyes, button nose); staff/pigtail sliced on `3:4` |
| **W4** | **`jin`** | `1209` *(`1751`)* | `408×510@(378,40)` | **`997`** *(`375`)* | `480×600` (`48K`) | **`0 / 0 / 0%`** | `5.0 / 4.9 / 0.7%` | **Bishōnen painterly hybrid** | Mid-Iaido *Yukianesa* flash | Slightly sleek anime-ish jaw/eyes; raised pommel hand sliced on `3:4` card |
| **W4** | **`nu13`** | `1396` *(`2250`)* | `408×510@(320,96)` | **`1033`** *(`454`)* | `480×600` (`58K`) | **`13.3` / `0` / `0%`** | **`0` / `3.6` / `3.9%`** | Painterly + stylized visor | Airborne Murakumo saber plunge | **Wings/sword clip top (`13.3%`)** & crown clips HS top (`y:96`); holds saber hilt physically |
| **W4** | **`jacko`** | `1370` *(`1344`)* | `408×510@(416,65)` | **`1079`** *(`278`)* | `480×600` (`46K`) | **`18.2` / `0` / `0%`** | **`0` / `3.8` / `3.9%`** | Painterly + stylized glam eyes | Manic grin + *Servant* orb launch | **Top flame ribbon clips (`18.2%`)**; mask grazes top-right of `4:5` HS |
| **W4** | **`nagoriyuki`** | `1207` *(`1374`)* | `408×510@(196,40)` | **`1263`** *(`343`)* | `480×600` (`51K`) | **`0 / 0 / 0%`** | **`3.8 / 3.6 / 3.6%`** | **True `ryu` painterly match** | Fanged Blood Rage roar + slash | Deeply curved saber-like odachi blade; rear pommel sliced on `3:4` card |

*(Note: `oldHsLap` for `fang`, `dhalsim`, `ehonda` before archiving matched the pre-Wave-1 `81.7 / 19.6 / 39.0` numbers documented in §4.1.)*

---

## 3. Experiences & Key Lessons Learned (Waves 1–4)

1. **Separating "90s Arcade Framing & Lighting" from "Comic-Book Outline Rendering" Takes Iteration:**
   - In **Waves 1 & 2**, emphasizing high-octane arcade impact without hard-suppressing outlines produced hyper-detailed comic cover illustrations (`ibuki`, `kimberly`, `rashid`, `juri`) — huge upgrades over flat anime/3D caricature, yet still noticeably cleaner-inked than `ryu`.
   - In **Waves 3 & 4**, explicitly instructing *"painterly oil/gouache brushwork with broken/vanishing edges and ZERO comic outline cages"* around muscles, eyes, and garments produced **`balrog`, `testament`, `noel`, and `nagoriyuki`**, which sit virtually flush alongside `ryu` and `cammy`.
2. **Heavy-Anime Source Fighters (Especially *BlazBlue*) Require a Much Stronger Push Against Anime Faces:**
   - Characters from heavily stylized anime IPs (notably ***BlazBlue*** — `platinum`, `jin`, `nu13`, `noel`, plus youthful *Guilty Gear* like `jacko`, `may`) carry far stronger anime diffusion priors than *Street Fighter* fighters. Standard painterly prompting that cleanly grounds `balrog`, `dhalsim`, `ehonda`, or `nagoriyuki` is **not strong enough** on *BlazBlue* faces — left at default strength, the generator snaps back toward enlarged anime irises, tiny button noses, sharp V-chins, and sleek lined bangs (`platinum`, `jin`, and stylized eyes on `jacko`).
   - Eliminating the anime-face look on *BlazBlue*-tier fighters requires **deliberately stronger push on facial realism**: anchor prompts exclusively to realistic painterly adult bone references (`ryu`/`cammy`), strip anime IP/trope labels (`BlazBlue`, `magical girl`, `bishōnen`, `Murakumo anime`), explicitly demand `~1.0×–1.05×` human eye scale, sculpted orbital sockets, real nasal bridges/nostrils, broader grounded jawlines, and non-lined skin/hair — and accept tightening youthful age slightly (as worked brilliantly on `noel`) rather than letting chibi/anime eye scaling creep back in (`platinum`).
3. **Aggressive Action + Tight Framing Guarantees Top/Side Margin Clips Unless Explicitly Zoomed Back:**
   - Because `testament` roll #1 (`28.5%` top, `39.7%`/`40.4%` side clips) got caught early and re-rolled with tighter inner scythe bounds (`0/0/0%` clip!), **Testament, Nagoriyuki, Jin, Fang, and Platinum** cleared all borders cleanly.
   - Conversely, letting hair tails (`ibuki`), vertical back wings (`nu13`), sweeping ribbon halos (`noel`), or overhead fire arcs (`jacko`, `dhalsim`, `juri`) chase extreme frame energy without pulling the figure scale down ~10% inevitably causes them to slice across `y = 0` or `x = 0/W` in `1:1` Pop-Outs.
4. **Pure `#000000` + Interior `seedBgPoints` + Zero `unmultGlowRegions` Solves Matting Permanently:**
   - Replacing heuristic `unmultGlowRegions` with `mode: "black-matte"` and visual-grid-verified `#000000` `seedBgPoints` eliminated **100% of body/hair erosion**. Inspecting `#0c1322` composites after every run (`nu13`, `jacko`, `nagoriyuki`) immediately caught isolated dark pockets inside lightning/flame rings that automated border-flooding alone could never reach.
5. **The Rare Open-Palm Rule Instantly Multiplied Roster Variety:**
   - Enforcing *"open palm strictly when super-signature (e.g., E. Honda)"* pushed Waves 2–4 into weapon grips (`testament`, `noel`, `platinum`, `jin`, `nu13`, `nagoriyuki`), fists (`kimberly`, `blanka`, `rashid`, `balrog`), and orb holds (`jacko`). Visually, the 12 fighters look dramatically more distinct and canonically authentic than splayed-palm clones.
6. **Look Beyond `4:5` Headshots — Verify `3:4` Select Cards Simultaneously:**
   - Designing purely for `1:1` Pop-Out silhouettes caused wide horizontal action (`kimberly` spray can, `fang` left claw, `jin` sword hilt, `rashid` left fist) to collide with the `552×720` `3:4` center cover slice. Future wide poses need primary weapons/props pulled slightly closer toward the inner `16.7%–83.3%` vertical corridor (`noel`, `balrog`, `testament`, and `nagoriyuki`'s core torsos handle `3:4` much better).

---

## 4. Prioritized Follow-Up Recommendations

1. **Non-Redraw Pipeline / Framing Fixes (Fast Wins):**
   - **Unify `fast/` WebPs Across All 50 Fighters:** Rebuild `fast/headshots` (`480×600`) and `fast/photos` (`720×720` or `640×640`) across the untouched 34 baseline fighters (including `ryu` and `cammy`) and lift `fast/popouts` from `540×540` to `720×720` so Retina modals never upscale.
   - **Minor `manifest.json` Headshot Offset Tweaks:** Nudge `nu13` (`y: 96 → ~48` if scaling wider `w: 440, h: 550`), `ibuki`, and `jacko` slightly wider if testing cleaner crown/mask headroom in `4:5` headshots.
2. **Targeted Re-Rolls / Margin Pull-Backs (Only If Polishing Specific Outliers):**
   - **Worst New Top-Margin Clips:** `ibuki` (`21.9%` top ponytail), `jacko` (`18.2%` top fire arc), and `nu13` (`13.3%` top wings) would hit `0/0/0%` with a ~10% wider zoom-out (`noel` ribbon tips as optional).
   - **Last True Anime-Face Proportion Outlier:** **`platinum`** (optional adult-eye / semi-realistic redraw, though keep playful youthfulness intentional if desired); **`jin`** only if wanting grittier `ryu`-like facial roughness.
3. **Next Roster Wave Candidates (Baseline Fighters Still Behind Waves 1–4):**
   - **`may`, `taokaka`, `ramlethal`, `anji`** (highest remaining anime/calm or comic-ink drift) + **`akuma`** (`akuma_base.webp` `unmultGlowRegions` chest bleaching) + **`ky`, `sol`, `ragna`, `millia`, `ino`, `cviper`, `dan`, `mbison`, `bang`**.
