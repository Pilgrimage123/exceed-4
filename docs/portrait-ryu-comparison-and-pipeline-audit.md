# Portrait Comparison vs. Ryu & Portrait Pipeline Audit

**Date:** 2026-12-17  
**Scope:** Cross-check of all portrait/design Markdown docs (`docs/*.md`, `GLOSSARY.md`, `CHANGELOG.md`), the runtime/build portrait pipeline (`scripts/import-portraits.mjs`, `assets/portraits/manifest.json`, `server.ts`, `game/portraits.js`, `game/render.js`, `game/fighter-preview.js`, `game/shell.html`, `tests/portraits.test.ts`), and direct visual + pixel-metric inspection of raw, headshot, fast WebP, and pop-out assets across the 50-fighter roster anchored to **`ryu`** (and **`cammy_original`**).

---

## 1. Executive Summary

Comparing the current 50-fighter roster against **`ryu`** and the documented art/pipeline standards reveals three compounding failures—most severely on the **9 custom fighters (`isCustom: true`)**, while also showing that the **41 baseline fighters** are noticeably further from the `ryu`/`cammy_original` standard than existing audit docs claim:

1. **Severe Sharpness Loss (Pipeline-Damaged Custom Headshots + `fast/` Downscaling + Soft Raw Sources):**
   - **8 of 9 custom fighters** (`juri`, `dhalsim`, `blanka`, `ehonda`, `rashid`, `balrog`, `ibuki`, `fang`) have canonical `480×600` headshots in `public/assets/portraits/headshots/` that were generated at **~140–240 px effective width** and upscaled 2×–3.4× back to `480×600`. Foreground Laplacian sharpness (`fgLapVar`) drops to **18.9–81.7** vs. **`ryu` (329.2)**, **`cammy` (745.0)**, and **`guile` (751.7)**—a **4× to 40× loss of edge crispness**.
   - `server.ts` transparently serves `public/assets/portraits/fast/` WebPs whenever `Accept: image/webp` is present, downscaling photos to `480×480`, headshots to `320×400`, and popouts to `540×540`—causing browser upscaling on 2× Retina displays and stacked compression blur.
   - Several raw `1024×1024` sources (`fang` at 537 KB, `dhalsim`, `balrog`, `juri`, plus baseline `testament`, `taokaka`, `bang`, `goldlewis`, `ken`, `mbison`, `ragna`) also start out noticeably softer/smoother than `ryu` or `cammy`.
2. **Too Much Anime / Comic-Ink / Caricature Style (Drift Away from `ryu` & `cammy_original`):**
   - Existing docs mandate **semi-realistic painterly realism** (woven cloth grain, textured skin, sculpted chiaroscuro planes, minimal/broken contour lines).
   - Instead, custom fighters split into **flat anime/comic ink-and-cel illustration** (`ibuki`, `rashid`, `ehonda`, `juri`, `blanka`, `dhalsim`) and **stylized cartoon/3D-caricature** (`fang`, `kimberly`).
   - Across the baseline 41 fighters, `portrait-1to1-audit-and-corrections.md` claimed `0` Tier-B/Tier-C anime regressions remain, yet visual inspection still shows clear anime/cel-art outliers (`noel`, `platinum`, `jin`, `nu13`, `jacko`, `may`, `taokaka`, `millia`) and heavy uniform comic-ink linework across most of the GG/BB/SF mid-roster (`ky`, `sol`, `ragna`, `anji`, `ino`, `cviper`, `dan`, `mbison`, `vega`, `bang`).
3. **Not Enough Over-the-Top 90s Arcade Energy (Compared to `ryu`):**
   - `ryu` pairs an intense open-mouthed **kiai roar**, deep brow tension, forward hunch, ragged wind-whipped headband/gi, and blazing cyan Hadouken plasma lighting his arms and jaw.
   - Multiple custom fighters fall back into **composed, stationary, or novelty poses** (`dhalsim` calm closed-mouth meditate, `juri` mild smirk + poised wrists, `ibuki` upright weapon-showcase stance, `kimberly` cheerful spray-can peace-sign smile, `fang` mischievous cartoon hunch, `rashid` polite grin in an upright stance) and miss extreme foreshortening, Dutch tilt, or aggressive mid-impact violence.
   - Even in the baseline 41 fighters (which MDs claimed were "100% kinetic"), `jin`, `testament`, `nu13`, `platinum`, `ramlethal`, `noel`, `jacko`, `nagoriyuki`, and `anji` still read as calm character-select/idol poses rather than 90s Capcom/SNK arcade explosions.

---

## 2. What the Existing MDs Claim vs. Reality

| Document | Core Claim / Standard | Verified Reality on Disk (2026-12-17) |
| :--- | :--- | :--- |
| **`docs/character-portrait-creation-guide.md`** | Locks entire roster to `cammy_original` + `ryu` **semi-realistic painterly realism** + **5 over-the-top 90s arcade energy hallmarks** (§2.6 & §7.2 #7e): `10–15°` Dutch tilt + 35mm foreshortening, wind-whipped hair/cloth, explosive sparks + 3D foreground streaks + electric rim light, big theatrical expressions, heroic proportions. Forbids anime doll eyes, cel shading, thick `2.5–3.5 px` uniform ink lines, and static poses. | **Unenforced on recent & anime fighters.** Later custom prompts intentionally pivoted to `"caricature"` (`fang`, `kimberly` in `manifest.json` & `CHANGELOG.md`) or slipped into heavy comic/anime linework (`ibuki`, `ehonda`, `rashid`) and smooth airbrushed shading (`juri`, `dhalsim`). |
| **`docs/portrait-1to1-audit-and-corrections.md`** | Claims **41 / 41** fighters were audited (2026-12-06/07) with **0 Tier-B/Tier-C anime regressions**, **0 calm/static poses remaining**, and **0 clipping/halo defects**. | **Stale and overly optimistic.** Never audited the **9 custom fighters** (#42–#50) added Dec 14–17. Visually, multiple baseline GG/BB fighters (`noel`, `platinum`, `jin`, `nu13`, `jacko`, `nagoriyuki`, `ramlethal`, `testament`) remain distinctly anime-styled and/or calm/static compared to `ryu`. |
| **`docs/portrait-upload-guide.md`** | Claims **`48 / 48` locked**; describes a full CLI workflow (`--stage-candidate`, `--ingest`, `--lock`, `--audit`, `scripts/optimize-portraits.mjs`, `processor.html`). | **Outdated & missing tooling.** Roster is now **50** (`fang`, `kimberly` added Dec 17). `scripts/optimize-portraits.mjs` does not exist in `scripts/`, and `scripts/import-portraits.mjs` currently contains only 6 pure geometry/mask/quality helper functions (CLI, matting, encoding, and staging pipelines are gone). |
| **`docs/portrait-popout-guide.md`** | Uses **`ryu`** as the canonical Pop-Out Benchmark (`zoomHeight: 114%`, `panX: -1%`, `maxY: 0.87`, clean `unmultGlowRegions` + clean hair/headband/Hadouken breakout). | **Broken pop-out cutouts on custom fighters.** `blanka`, `dhalsim`, `juri`, `ehonda`, `rashid`, `ibuki`, and `kimberly` pop-outs suffer from severe `unmultGlowRegions` skin/hair bleaching, trapped black pockets, or misconfigured pixel-unit `protectRects` (`ehonda`). |
| **`docs/custom-fighter-authoring-lessons.md`** | §3.E DoD requires `FIGHTER_PHOTOS`, `FIGHTER_HEADSHOTS` (`~46–52%` face width), and `FIGHTER_POPOUTS` to be registered and tested. | **Zero visual quality gate.** Checking registration and face-fill % missed `140–240 px` blurred headshots, eroded pop-out torsos/hair, anime/caricature style drift, and low pose energy. |
| **`docs/adr/0010-manifest-locked-fighter-portrait-pipeline.md`** | Mandates manifest-locked deterministic processing + automated quality checks. | **`analyzePortraitQuality()` only checks matte fringes, clip bounds, studio bars, and border ink.** It has **zero** sharpness/blur threshold, **zero** line-art/anime-style detector, and **zero** pose/energy check. |
| **`CHANGELOG.md`** | Records `fast/` WebP generation (`480×480` / `320×400` / `540×540`), `ibuki` redraw, `fang`/`kimberly` caricature portraits, and restoration of `import-portraits.mjs` helpers. | Reveals that custom fighters #42–#50 bypassed the full original `import-portraits.mjs` pipeline (generating ad-hoc crops, broken headshots, pixel-coord `protectRects`, and skipped `fast/` sizing on `kimberly`). |

---

## 3. The `ryu` Benchmark Breakdown

Why **`ryu`** (`assets/portraits/raw/ryu.jpg`, `headshots/ryu.jpg`, `popouts/ryu_base.webp`) works as the project's target standard:

1. **Painterly Realism & Micro-Texture (Zero Anime Cel-Look):**
   - Rendered with visible **bristled dry-brush strokes**, frayed cotton weave along the torn sleeves and belt, realistic dry/chiseled male skin planes (shoulder striations, forearm veins, furrowed brow ridges), and organic anatomical eye/nose/jaw proportions.
   - **No uniform black comic/anime outlines:** darks are painted shadow cores, not uniform `2–3 px` vector ink strokes wrapping every muscle and fold.
2. **True High-Resolution Crispness Across Surfaces:**
   - Raw `1024×1024` (`758 KB`), foreground Laplacian variance `fgLapVar = 1205.4`.
   - Generous headshot crop (`416×520`, only `1.15×` upscale to `480×600`), retaining **`329.2` `fgLapVar`** in `headshots/ryu.jpg` and **`480×600` effective pixel detail** (RMSE `10.66`).
3. **All 5 Over-the-Top 90s Arcade Energy Hallmarks:**
   - Aggressive forward shoulder crouch and diagonal composition (`3/4` turn into the camera).
   - **Full-throated kiai roar**—wide-open mouth, clenched jaw, fierce squinted brow tension.
   - **Violently wind-whipped headband tails** and tattered gi edges breaking cleanly into the upper-left negative space.
   - **Blinding Hadouken core** compressed between foreshortened gloved fingers, casting intense cyan rim and bounce light onto his chest, jaw, and biceps without muddying the face.
4. **Clean `black-matte` Pop-Out Cutout (`ryu_base.webp`):**
   - Zero trapped black triangles, zero eroded skin/gi holes, crisp ragged headband and gi edges, smooth cyan fireball transition.

---

## 4. Portrait Pipeline Diagnosis

Empirical pixel checks (`identify` + `ffmpeg` Laplacian variance `fgLapVar` over foreground pixels `luma > 16`, plus effective-resolution RMSE matching against `raw/*.jpg`) uncovered five concrete pipeline failures:

### 4.1 Critical Bug: Custom Fighter `headshots/*.jpg` Were Cropped/Built at ~140–240 px and Upscaled

When cropping directly from `1024×1024` `assets/portraits/raw/*.jpg` using each fighter's `manifest.json` `crop` rectangle and scaling bicubic to `480×600`, baseline fighters retain **47–66%** of expected Laplacian sharpness. **Every single one of the 9 custom fighters drops far below expected sharpness—8 of 9 down to 7–17%:**

| Fighter | `isCustom` | `crop` (`w×h`) | Upscale to `480` | Raw `fgLap` | Expected `480×600` `fgLap` | Actual `headshots/*.jpg` `fgLap` | Retention (`Actual / Exp`) | Closest Effective Source Width |
| :--- | :---: | :---: | :---: | ---: | ---: | ---: | ---: | :--- |
| **`ryu`** (Benchmark) | No | `416×520` | `1.15×` | `1205.4` | `693.9` | **`329.2`** | `0.47` | **`480×600`** |
| **`cammy`** (Benchmark) | No | `384×480` | `1.25×` | `2901.8` | `1260.5` | **`745.0`** | `0.59` | `~480×600` |
| **`zangief`** | No | `440×550` | `1.09×` | `1788.0` | `1261.8` | **`676.6`** | `0.54` | `~480×600` |
| **`guile`** | No | `432×540` | `1.11×` | `1355.2` | `1150.4` | **`751.7`** | `0.65` | `~480×600` |
| **`blanka`** | **Yes** | `320×400` | `1.50×` | `1603.3` | `252.6` | **`26.4`** | **`0.10`** | **`160×200`** (RMSE `3.85`) |
| **`dhalsim`** | **Yes** | `328×410` | `1.46×` | `775.7` | `235.2` | **`19.6`** | **`0.08`** | **`140×175`** (RMSE `12.99`) |
| **`balrog`** | **Yes** | `384×480` | `1.25×` | `985.4` | `502.5` | **`59.1`** | **`0.12`** | **`240×300`** (RMSE `7.98`) |
| **`juri`** | **Yes** | `328×410` | `1.46×` | `1031.9` | `260.4` | **`18.9`** | **`0.07`** | **`140×175`** (RMSE `12.41`) |
| **`ehonda`** | **Yes** | `328×410` | `1.46×` | `1152.8` | `326.5` | **`39.0`** | **`0.12`** | **`160×200`** (RMSE `4.41`) |
| **`ibuki`** | **Yes** | `288×360` | `1.67×` | `1928.9` | `483.6` | **`79.9`** | **`0.17`** | **`140×175`** (RMSE `15.93`) |
| **`rashid`** | **Yes** | `328×410` | `1.46×` | `1275.3` | `539.1` | **`57.2`** | **`0.11`** | **`140×175`** (RMSE `13.78`) |
| **`fang`** | **Yes** | **`232×290`** | **`2.07×`** | `1079.9` | `110.7` | **`81.7`** | `0.74`*(already crushed)* | Very soft (`fullCrop` mismatch) |
| **`kimberly`** | **Yes** | `440×550` | `1.09×` | `1897.3` | `1000.2` | **`272.7`** | **`0.27`** | **`240×300`** (RMSE `13.99`) |

**Root Cause:** For `blanka` (`320/2 = 160`) and `ehonda` (`328/2 = 164`), the canonical `480×600` headshot matches a `160×200` bilinear crop upscaled **3×** with near-exact RMSE (`3.85` / `4.41`). Whoever generated the custom headshots after `import-portraits.mjs` was stripped/modified appears to have cropped from a half-resolution (~`480–512 px`) intermediate buffer (or double-downscaled via low-res canvas) and upscaled back to `480×600`.

### 4.2 Tight `manifest.json` `crop` Windows & `fang` Coordinate Anomaly

Even before that downscale bug, small `crop` widths force substantial upscaling to reach `480×600`:
- **Custom tight crops:** `fang` (`232×290` → **2.07×** upscale!), `ibuki` (`288×360` → **1.67×**), `blanka` (`320×400` → **1.50×**), `dhalsim`/`juri`/`ehonda`/`rashid` (`328×410` → **1.46×**).
- **`fang` manifest anomaly:** `fang` is the *only* fighter with a non-null `fullCrop` (`{x: 22, y: 44, w: 980, h: 980}`), and its `crop: {x: 199, y: 117, w: 232, h: 290}` yields RMSE `87.48` vs `raw/fang.jpg` but `30.62` vs `720×720` `photos/fang.jpg`—indicating `crop` was authored in `720×720` space rather than `1024×1024` raw coordinates, compressing his face to ~23% of the raw canvas and producing severe blur on `headshots/fang.jpg` (`fgLap = 81.7`).
- **Baseline tight crops:** `noel` (`304×380`, `1.58×`), `anji` (`304×380`, `1.58×`), `ino` (`312×390`, `1.54×`), `potemkin` (`328×410`, `1.46×`), `testament` (`336×420`, `1.43×`), `millia` (`336×420`, `1.43×`), `baiken`/`chunli`/`axl`/`tager` (`344×430`, `1.40×`). Compare against `zangief` (`440×550`), `guile` (`432×540`), `ryu` (`416×520`), `ken` (`416×520`).

### 4.3 `server.ts` + `fast/` WebP Downscaling Hurts Live Browser Sharpness

`server.ts` (lines 71–92) transparently intercepts `/assets/portraits/(photos|headshots|popouts)/...` and serves `/assets/portraits/fast/...webp` whenever `Accept: image/webp` is present (all modern browsers, unless `?raw=1` is passed):

| Asset Type | Canonical Size | Live Served `fast/` Size | Actual UI Container (`game/shell.html`) | Pixel Budget Deficit (1× / 2× Retina) |
| :--- | :--- | :--- | :--- | :--- |
| **`photos`** | `720×720` JPG | **`480×480` WebP** | `.fighter-card`: `230×300` CSS px (`object-fit: cover` crops `480×480` to **`360×480`**!) | `360` px served into `460×600` Retina card (**1.28× upscaled**) |
| **`headshots`** | `480×600` JPG | **`320×400` WebP** | `.fighter-card` (Zoomed Headshots): `230×300` CSS px | **`320×400`** vs `460×600` Retina (**1.44× upscaled**, `10–15 KB` file sizes!) |
| **`popouts`** | `720×720` WebP | **`540×540` WebP** | `.fp-portrait-stage.has-popout`: `344×459` stage at `114%` zoom = **`523 px`** tall CSS px | Barely `1:1` on 1× displays; **~1.94× upscaled** on 2× Retina (`540` → `1046 px`) |

- Additionally, **`kimberly` skipped the `fast/` downscaler entirely**: `fast/photos/kimberly.webp` is `720×720` (`129 KB`), `fast/headshots/kimberly.webp` is `480×600` (`60 KB`), and `fast/popouts/kimberly_base.webp` is `720×720` (`84 KB`), making it inconsistent with all other 49 fighters.
- On the 8 blurred custom headshots, `fast/headshots/*.webp` compresses an already `140–240 px` blurred headshot down to `10.1–15.3 KB` (`juri.webp` `10.1 KB`, `dhalsim.webp` `10.9 KB`, `ehonda.webp` `11.6 KB`, `balrog.webp` `12.0 KB`, `blanka.webp` `12.6 KB`, `ibuki.webp` `13.9 KB`, `fang.webp` `14.3 KB`, `rashid.webp` `15.0 KB` vs `ryu.webp` `21.5 KB` and `cammy.webp` `30.8 KB`).

### 4.4 Destructive Pop-Out Matting (`popouts/*_base.webp`)

Visual inspection of `public/assets/portraits/popouts/*_base.webp` reveals heavy matting corruption—especially on custom fighters—driven by aggressive `unmultGlowRegions`, missing interior pocket flooding, and bad `protectRects`:

- **`blanka_base.webp`:** `unmultGlowRegions` (`y: 0..0.78, hue: "cool"`) treated Blanka's cyan-lit green pecs, abs, and right shackle as background glow, **erasing giant swiss-cheese transparent holes through his torso** while leaving **solid black triangles** trapped beneath his mane and behind his shoulders.
- **`dhalsim_base.webp`:** `unmultGlowRegions` (`x: 0.12..1, y: 0.08..0.73, hue: "warm"`) bleached his warm brown skin and torso into washed-out semi-transparent white, while leaving **solid black pockets** trapped under both armpits and inside the right fire arc.
- **`juri_base.webp`:** `unmultGlowRegions` (`x: 0..1, y: 0.08..0.86, hue: "any"`) **bleached her black twin-bun hair, bangs, left eye sclera/socket, and black top into ghostly white/semi-transparent**, and clipped the top horn tips with a straight horizontal edge.
- **`ehonda_base.webp`:** `backdrop.protectRects` was entered in pixel units (`{x: 380, y: 20, w: 300, h: 280}`) instead of normalized `0..1` coordinates (unlike every other fighter), leaving his topknot bun exposed to `unmultGlowRegions` (turning hair gray/translucent) alongside grey muddy smoke boxes around his shoulders.
- **`rashid_base.webp`:** Large **solid black slabs** remain trapped inside both left and right wind swirls (`seedBgPoints` didn't flood interior negative space).
- **`ibuki_base.webp`:** Thick cyan outer glow acts like a cutout halo sticker with white pitted spots in the wind swirl and dark pockets behind her ponytail.
- **`kimberly_base.webp`:** `black-matte` eroded ragged **transparent holes straight through the middle of her dark braided pigtails** (also visible in `headshots/kimberly.jpg`!).
- **Baseline issue (`akuma_base.webp`):** Baseline `akuma` also suffers from wide `unmultGlowRegions` (`w: 1, h: 0.84, hue: "any"`), turning his dark gi, rope belt, and chest semi-transparent white.

### 4.5 Stripped Pipeline Scripts & Blind QA Checks

- `scripts/import-portraits.mjs` currently exports only 6 utility functions (`computeFullPortraitDimensions`, `computeCoverTopCenterSrcRect`, `computeAutoHeadshotCrop`, `applyOverhangMask`, `taperSquareEdgeEffects`, `analyzePortraitQuality`)—the CLI, `removeBackdrop()`, `unmultGlowRegions`, and WebP/JPEG encoding pipeline described in `docs/portrait-upload-guide.md` are missing from the repo.
- `scripts/optimize-portraits.mjs` is missing.
- `analyzePortraitQuality()` checks only opaque edge pixels, halo fringes, studio bars, and dark border ink; it cannot detect **Gaussian/upscale blur**, **anime cel/line-art style drift**, or **low-energy poses**.

---

## 5. Detailed Comparison to `ryu` Across the Three Problem Axes

### Axis 1: Low Sharpness (Raw + Pipeline Combined)

1. **Custom Headshot Blur (Pipeline Failure):** All 9 custom headshots score far below `ryu` (`329.2`) and `cammy` (`745.0`). `juri` (`18.9`), `dhalsim` (`19.6`), `blanka` (`26.4`), `ehonda` (`39.0`), `rashid` (`57.2`), `balrog` (`59.1`), `ibuki` (`79.9`), and `fang` (`81.7`) appear visibly smeared/fuzzy at 100% zoom, and degrade even further when `fast/headshots/*.webp` shrinks them to `320×400`.
2. **Soft Raw Paint/Rendering (`1024×1024` Source Art):**
   - **`dhalsim` (`fgLap 775.7`, gradient `1185.1`):** Soft airbrushed skin gradients; skulls, loincloth, and wrists lack crisp surface weave/bone crispness compared to `ryu` (`1205.4`).
   - **`balrog` (`fgLap 985.4`):** Smooth glossy gloves and soft blue tank fabric with broad blended muscle shading rather than `ryu`'s crisp dry-brush skin/cloth texture.
   - **`juri` (`fgLap 1031.9`):** Smooth porcelain/airbrushed digital painting; lacks tactile skin/fabric sharpness.
   - **`fang` (`537.2 KB` smallest raw file, `fgLap 1079.9`):** Soft low-detail cartoon shading + tiny `232×290` headshot crop yields heavy muddiness on his hat, mustache, and robes.
   - **Baseline soft raw sources:** `testament` (`706.9`, lowest raw sharpness in the entire 50-fighter roster), `taokaka` (`832.8`), `bang` (`837.7`), `goldlewis` (`852.9`), `ken` (`919.8`), `mbison` (`947.1`), `ragna` (`983.8`), `sol` (`1053.3`), `dan` (`1078.2`), `giovanna` (`1083.3`).
3. **Misleading Sharpness on Lined Art (`ibuki` `1928.9`, `kimberly` `1897.3`, `noel` `2612.8`):** High raw `fgLap` on these portraits comes from **hard vector-like dark comic/anime outlines and flat color boundaries**, not fine painterly micro-texture (notice `ibuki`'s `headshots/ibuki.jpg` still drops to `79.9` because of the `140×175` crop bug).

### Axis 2: Drawn in Too Much Anime / Cartoon / Caricature Style

Compared to `ryu`'s textured semi-realistic painterly craft and `cammy_original`'s realistic skin/fabric rendering:

- **Custom Fighters (8 of 9 drift visibly away from `ryu`'s painterly realism):**
  - **`ibuki` (Strongest Anime Regression):** Drawn like 2D anime character art—oversized anime eyes, simplified nose/chin, clean black contour lines around every fold, flat cel-like dark ponytail planes, and a bright cyan outer sticker outline.
  - **`juri`:** Smooth anime-influenced digital illustration—large stylized eyes, smooth airbrushed skin with zero pores/grain, clean simplified spiderweb top.
  - **`rashid`:** Comic/animated-TV vector-ink look—crisp uniform dark linework around beard, vest, and keffiyeh; flat smooth cloth shading with minimal painterly brush texture.
  - **`ehonda`:** Heavy uniform black comic/anime outlines across every muscle group, kabuki streak, and finger; smooth airbrushed skin and plastic-looking blue yukata edges.
  - **`fang`:** Shifted into exaggerated **Disney/2D-cartoon caricature** (hooked rubbery nose, bulbous teeth/chin, smooth flat purple sleeves), clashing sharply with `ryu` and `sagat`.
  - **`kimberly`:** Shifted into **3D-animated / stylized caricature** (oversized glossy eyes, huge smooth white-teeth smile, plastic puffer-sleeves and spray-can props), breaking tonal cohesion with `ryu`/`cammy`.
  - **`blanka` & `dhalsim`:** Modern digital comic-book rendering with noticeable contour outlines (`blanka` shorts/claws, `dhalsim` arms/loincloth) rather than `ryu`'s tactile oil/gouache brushwork.
  - *(Closest custom fighter to `ryu` in facial realism: **`balrog`**, though his smooth blue singlet, airbrushed gloves, and flat comic ink outlines still feel much cleaner/glossier than `ryu`.)*

- **Baseline 41 Fighters (`portrait-1to1-audit-and-corrections.md` Missed / Understated Style Drift):**
  - **Overt Anime Style (`Tier-C` look):** **`noel`** (oversized green anime eyes, tiny dot nose/mouth, smooth school-uniform pleats, thick black ink), **`platinum`** (full magical-girl anime proportions, huge teal eyes, flat cel shading), **`jin`** (sleek bishi anime face and razor-clean ink strands), **`nu13`** (anime sci-fi visor/face), **`jacko`** (anime/comic bodysuit & face), **`may`** (big glossy anime smile & hoodie), **`taokaka`** (cartoon cel-shading).
  - **Clean Comic-Ink Hybrid (not painterly like `ryu`):** **`ky`**, **`sol`**, **`ragna`**, **`anji`**, **`ino`**, **`millia`**, **`cviper`**, **`dan`**, **`bang`**, **`axl`**, **`chipp`**, **`mbison`**, **`vega`**, **`happychaos`**, **`testament`**. Even strong kinetic portraits like `ky` and `sol` rely heavily on clean dark comic outlines and smooth gradients rather than `ryu`'s broken, brush-textured painterly edges.

### Axis 3: Not Enough Over-the-Top 90s Arcade Energy

Measured against **`ryu`** (hunched forward combat lunge, open-mouthed kiai shout, foreshortened Hadouken plasma hands, wind-torn headband & gi) and §2.6's 5 hallmarks:

- **Custom Fighters Lacking Over-the-Top Energy:**
  - **`dhalsim` (Lowest Energy Custom Portrait):** Calm, upright, meditative bust with a deadpan closed-mouth stare and gentle symmetrical wrists—no ferocious Yoga Inferno roar, no wild stretched-limb foreshortening, no Dutch tilt.
  - **`juri`:** Flirtatious smirk and poised upright torso; her Feng Shui purple ribbon swirls behind her cleanly instead of exploding forward with violent kick momentum or manic battle fury.
  - **`ibuki`:** Balanced, upright pose holding kunai in one hand and bomb in the other like an idle equipment showcase; masked squinting eyes with zero airborne kunoichi rush, Dutch tilt, or aggressive foreshortening.
  - **`kimberly`:** Upbeat friendly photo-op smile, spray can & peace sign—fun character personality, **zero combat ferocity or impact violence** compared to `ryu` or `zangief`.
  - **`fang`:** Mischievous upright hunch displaying poison bubbles rather than manic kinetic lunge.
  - **`rashid`:** Animated wind tornado on one side, yet upright square shoulders and a cheerful friendly smile dial down arcade combat intensity.
  - **`balrog` & `ehonda` & `blanka`:** Have fierce roaring/bared-teeth expressions (much better!), **but** stand relatively square/centered to the camera without extreme `10–15°` Dutch tilt or explosive diagonal lunges—making `blanka` and `ehonda` feel more like posed guard stances than mid-impact chaos.

- **Baseline 41 Fighters Lacking Over-the-Top Energy (Despite MDs Claiming "0 Calmer Poses Remaining"):**
  - **`jin`:** Static vertical katana pose, cold closed-mouth stare.
  - **`testament`:** Upright gentle smirk, poised caster hand—almost zero battle tension.
  - **`nu13`:** Hand-on-hip calm model stance with swords arranged symmetrically behind her.
  - **`platinum`:** Upright cheerful magical-girl standing pose with staff held neatly diagonally.
  - **`ramlethal`:** Stoic closed-mouth stare, balanced vertical cloak/sword pose—looks calm rather than mid-slash.
  - **`noel`:** Square upright stance pointing guns sideways with a mild frown.
  - **`jacko`:** Hand-on-hip casual smirk holding pumpkin orb.
  - **`nagoriyuki`:** Stoic closed-mouth glare, rigid symmetrical stance holding blade across waist.
  - **`anji`:** Calm cocky smirk displaying fans rather than mid-dance wind strike.
  - **`cviper` & `millia` & `giovanna`:** Mild confident smirks instead of fierce mid-clash expressions (`cviper` and `giovanna` at least have strong foreshortened hands; faces remain relaxed).

---

## 6. Consolidated Fighter Matrix

### A. All 9 Custom Fighters (`isCustom: true`) vs. `ryu` Benchmark

| Fighter | Raw KB / `fgLap` | Manifest Crop | HS `fgLap` (vs `ryu` 329.2) | Effective HS Res | Pop-Out Damage | Style vs. `ryu` | Energy vs. `ryu` | Priority |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- | :--- | :---: |
| **`ryu` (Ref)** | `758K / 1205.4` | `416×520` | **`329.2`** | `480×600` | Clean | **Benchmark painterly realism** | **Benchmark 90s kiai + Hadouken** | Benchmark |
| **`ibuki`** | `876K / 1928.9` | `288×360` | **`79.9`** | `~140×175` | Cyan sticker halo + trapped pockets | **Severe anime ink/cel drift** | **Low** (upright weapon showcase) | **P0** |
| **`juri`** | `747K / 1031.9` | `328×410` | **`18.9`** | `~140×175` | **Black hair/top bleached white + top clip** | **Smooth anime/digital look** | **Low-Med** (mild smirk, poised) | **P0** |
| **`dhalsim`** | `729K / 775.7` | `328×410` | **`19.6`** | `~140×175` | **Skin bleached white + armpit black pockets** | Soft smooth shading, dark lines | **Lowest** (calm closed-mouth meditate) | **P0** |
| **`fang`** | `550K / 1079.9` | `232×290`*(720px coords)* | **`81.7`** | Very blurry (`2.07×` up) | Minor fringe | **2D cartoon caricature** | **Low-Med** (static villain hunch) | **P0** |
| **`blanka`** | `767K / 1603.3` | `320×400` | **`26.4`** | **`160×200`** | **Torso full of white holes + black triangles** | Comic-ink muscles/shorts | **Med** (good roar, square crouch) | **P1** |
| **`ehonda`** | `815K / 1152.8` | `328×410` | **`39.0`** | **`160×200`** | **Pixel-unit `protectRects` → bleached topknot + gray smoke** | **Heavy black comic/anime outlines** | **Med** (good roar, symmetrical stance) | **P1** |
| **`rashid`** | `817K / 1275.3` | `328×410` | **`57.2`** | `~140×175` | **Solid black slabs inside wind swirls** | **Clean comic/anime vector-ink look** | **Low-Med** (polite smile, upright) | **P1** |
| **`kimberly`** | `791K / 1897.3` | `440×550` | **`272.7`** | `~240×300` *(skipped `fast/`)* | **Black braids chewed with holes** | **3D-animated / stylized caricature** | **Low combat energy** (spray-can peace-sign smile) | **P1** |
| **`balrog`** | `708K / 985.4` | `384×480` | **`59.1`** | `~240×300` | Mild edge fringe | Glossy comic shading (closest face to `ryu`) | **Med** (intense grin/shout, centered guard) | **P1** |

### B. Worst Baseline (`41`) Outliers vs. `ryu`

- **Sharpness / Tight Crop:** `testament` (raw `fgLap 706.9`, HS `135.1`), `noel` (`304×380` crop, `1.58×` upscale), `anji` (`304×380` crop, HS `138.2`), `baiken` (`645K` raw, HS `162.4`), `ino` (`312×390` crop, HS `187.5`), `millia` (HS `198.4`).
- **Too Anime / Cel-Ink:** `noel`, `platinum`, `jin`, `nu13`, `jacko`, `may`, `taokaka`, `millia`, `ky`, `sol`, `ragna`, `anji`, `ino`, `cviper`, `dan`, `bang`, `mbison`.
- **Low / Calm Energy:** `jin`, `testament`, `nu13`, `platinum`, `ramlethal`, `noel`, `jacko`, `nagoriyuki`, `anji`, `cviper`, `millia`.
- **Pop-Out Matting Damage:** `akuma_base.webp` (full-frame `unmultGlowRegions` bleached gi/chest/pants).

---

## 7. Prioritized Recommendations (For Future Implementation)

1. **Fix the Portrait Pipeline First (Immediate Sharpness & Cutout Gains Without Redraws):**
   - **Rebuild all 9 custom `headshots/*.jpg` directly from `1024×1024` `assets/portraits/raw/*.jpg`** (never from a half-scale intermediate), fixing the `140–240 px` blur bug overnight.
   - **Fix `fang`'s `manifest.json` `crop` & `fullCrop`** into native `1024×1024` coordinates with a wider `≥ 384×480` box, and widen tight `< 350 px` crops (`ibuki`, `blanka`, `dhalsim`, `juri`, `ehonda`, `rashid`, `noel`, `anji`, `ino`, `potemkin`, `testament`, `millia`, `baiken`, `chunli`, `axl`, `tager`) where framing allows.
   - **Raise or remove the aggressive `fast/` downscale ceiling** in `scripts/optimize-portraits.mjs` / `server.ts` (serve `720×720` photos, `480×600` headshots, and `720×720` popouts in WebP instead of `480×480` / `320×400` / `540×540`—modern WebP at `720px` is still lightweight and stops 1.3×–2× Retina upscaling), and normalize `kimberly` so all 50 fighters follow one spec.
   - **Fix pop-out matting configs & tooling:** Restore `removeBackdrop` / `encode` CLI into `scripts/import-portraits.mjs`; fix `ehonda`'s pixel-unit `protectRects` (`{x: 380, y: 20, w: 300, h: 280}` → normalized `0..1`); remove full-body `unmultGlowRegions` on `blanka`, `dhalsim`, `juri`, `balrog`, `akuma`; add `seedBgPoints` + `protectPolys` for `rashid`, `blanka`, `dhalsim`, `ibuki`, and `kimberly`'s dark braids.
   - **Add automated sharpness & energy/style checks** to `analyzePortraitQuality()` (minimum `fgLapVar` / effective resolution threshold + manifest coordinate sanity validation so pixel-unit `protectRects` or `720px`-space crops fail `tests/portraits.test.ts`).
2. **Redraw / Re-Prompt Custom Fighters Most Divergent from `ryu`:**
   - **Over-the-Top Energy + Rare Open-Hand/Palm Rule:** Every redraw must maximize 90s arcade violence and motion (`10–15°` Dutch tilt, 35mm foreshortening, whipping hair/cloth, explosive sparks + rim light, ferocious/exuberant combat expressions) via **clenched punches, flying kicks/knees, weapon slashes, shoulder/elbow crashes, or grapple holds**—reserving the **open splayed palm at camera strictly for fighters where it is super-signature** (e.g., E. Honda's *Hundred Hand Slap*, Chun-Li's *Kikouken*, Ryu's *Hadouken*; never as a generic default).
   - **Wave 1 (`ibuki`, `fang`, `dhalsim`, `juri` — Completed):** Redrawn in `ryu`/`cammy_original` painterly realism on `#000000` with crisp `1024`-cropped `480×600` headshots and clean `720×720` pop-out layers; originals backed up under `assets/portraits/archive/`.
   - **Wave 2 (`kimberly`, `blanka`, `ehonda`, `rashid` — Next):** Fix `kimberly`'s 3D caricature & braided holes, `blanka`'s comic ink & swiss-cheese chest holes, `ehonda`'s comic outlines & broken `protectRects` (using his super-signature *Hundred Hand Slap* palm), and `rashid`'s vector-ink & polite smile (using a clenched-fist *Spinning Mixer / Eagle Spike* aerial lunge, zero open palm).
   - **Tier 2 Upgrades (`balrog` + Wave 3 Baseline Outliers):** Break frontal symmetry on `balrog`, swap comic outlines for painterly brushwork, and refresh top baseline anime/calm outliers (**`noel`, `platinum`, `jin`, `nu13`, `ramlethal`, `testament`, `jacko`, `nagoriyuki`, `anji`**) plus **`akuma_base.webp`**.
