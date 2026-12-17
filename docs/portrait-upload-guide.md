# AI Portrait Pipeline Playbook & Fighter Portrait Inventory

This document is an **operational playbook for the AI** when processing **Source Art** into **Fighter Portraits** (`FIGHTER_PHOTOS` **Full Portraits** and `480×600` `FIGHTER_HEADSHOTS` **Headshots** in `game/portraits.js`). For creating new or replacement **Source Art** (art direction, Cammy benchmark proportions, archetype scaling, AI prompt templates, and pre-ingestion QA), see [`docs/character-portrait-creation-guide.md`](./character-portrait-creation-guide.md). See `docs/adr/0010-manifest-locked-fighter-portrait-pipeline.md` for the architecture and `GLOSSARY.md` for canonical terminology.

---

## 1. Canonical Storage & Portrait Manifest

- **Immutable Source Art:** `assets/portraits/raw/<key>.<ext>` (all 48 fighters; runtime standees and UI art remain in `public/assets/aistudio/`).
- **Portrait Manifest:** `assets/portraits/manifest.json` (single source of truth for `sourcePath`, `status`, `locked`, `backdrop` controls, `fullCrop`/`crop` boxes, and SHA-256 `fullHash`/`headshotHash`).
- **Status lifecycle:**
  - `unaudited`: Not yet visually verified against **Source Art** (`locked: false`).
  - `approved`: Visually verified across all 4 UI aspect ratios (`3:4`, `4:5`, `1:1`, `5:6`) and locked (`locked: true` + SHA-256 hashes enforced by `npm test`).
  - `needs-source`: **Source-Damaged** fighter keeping its best available portrait while awaiting replacement **Source Art** (`locked: false`).

---

## 2. Pending Source Replacements

All **48 / 48** live fighters (including **`rashid`** and the **`ibuki`** 1:1 painterly redraw) are now **100% unified at `1:1` square `black-matte`** (`status: "approved"`, `locked: true`), pass automated QA with **`0` blocking errors**, and have their `4:5` `FIGHTER_HEADSHOTS` `crop` boxes calibrated to **Zangief's close-up face scale**. Original `2:3` `white-matte` Cammy is permanently preserved as the Universal Reference at `assets/portraits/reference/cammy_original.png` and Column 1 of `PortraitTester` (`game/portrait-tester.js`). No fighter is flagged `needs-source`.

| Key | Fighter | Issue Summary | Target Replacement |
| :--- | :--- | :--- | :--- |
| _(none — 48 / 48 locked)_ | — | — | — |

---

## 3. What Went Wrong & Lessons Learned

1. **Legacy `#FFFFFF` white mattes + baked checkerboards caused halos & white-cloth erosion:**
   - Global brightness keying eats white shirts, belts, gi fabric, and aura lightning. Legacy white-matte portraits (`#FFFFFF`) also trap tiny white triangles in blonde hair or glowing flames and erode bright white garments unless heavily ink-sealed. **New Source Art** must be drawn on a **pure solid flat `#000000` black studio background**, which `scripts/import-portraits.mjs` auto-detects as `'black-matte'`, clears safely without touching white garments or bright energy, and blends onto the `#1c2438 → #08090e` radial backdrop.
2. **Enclosed interior pockets (`white-matte` & `black-matte`):**
   - Outer-edge flood fill misses background islands sealed off by raised arms, fans, guitars, wings, or weapon loops. In `white-matte`, aggressive pocket passes can eat white clothes without `protectRects`; in `black-matte`, rim lighting and border-brightness guards (`avgBorderLum >= 52`, `litOrSatFrac >= 0.55`) prevent dark leather or shadow folds inside the character from ever being mistaken for `#000000` background pockets.
3. **Bottom-margin-only cropping in raw Source Art (`2–4%` top/left/right margins) & Same-Hue Hair Protection (`naturalEdgeCrop.protectRects`):**
   - **Never crop anything along the top, left, or right edges of raw Source Art.** Hats, hair peaks, shoulders, outstretched palms, cloaks, oversized weapons, and outer energy surges must stay completely unclipped inside the frame with `2–4%` clean `#000000` margins on top, left, and right — **only** the lower body (mid-thighs/hips) may naturally exit the bottom margin.
   - When an explosive energy storm touches `>= 5%` of the top/side border AND the fighter's hair/headgear shares the exact same hue/luminance near that border (e.g., Guile's golden flat-top next to his golden Sonic Boom vortex), shield the head/hair with `backdrop.naturalEdgeCrop.protectRects` (normalized `0..1` coordinates) so `taperSquareEdgeEffects()` tapers the aura without eroding the hair.
4. **One asset must work cleanly across 4 UI aspect ratios — and `4:5` Headshots must be closely zoomed to Zangief's/Cammy's face scale (never a uniform `464×580` box or zoomed-out bust):**
   - `fighterSilhouette()` -> `fighterPhotoSrc()` feeds `3:4` Select cards (bottom ~23% darkened by `.fighter-card-scrim`), `5:6` Board tokens (mirrored via `scaleX(-1)`), `1:1` HUD thumbnails (`22–36px`, taking the top `480×480` slice of `480×600`), and `80px` Fighter Info modal busts.
   - Do **not** use a fixed `456×570` / `464×580` `4:5` `crop` box across all fighters: characters with wide action stances (`anji`, `noel`, `blanka`), tall/wide hats or hair buns (`ino`, `testament`, `millia`, `juri`, `fang`, `kimberly`), or broad shoulders (`potemkin`, `ehonda`, `dhalsim`, `rashid`) end up looking zoomed-out or off-center. Always calibrate explicit `crop` boxes in `assets/portraits/manifest.json` (`232×290`–`440×550` depending on source scale) against **Zangief (`304,14,440×550`)** and **Cammy (`352,14,384×480`)** so the face fills **`~46–52%` of the `4:5` width**, eyes sit centered (`48–52%` X, `36–45%` Y), and the chin stays above `y = 76%` inside the top-80% `1:1` HUD slice (allowing the extreme top/side tips of wide conical hats, twin buns, or keffiyehs to crop naturally at the outer edges of the `4:5` headshot). **Mandatory visual gate:** Before locking any new or custom fighter, visually inspect their `480×600` headshot side-by-side with Zangief/Cammy AND toggle **Zoomed Headshots** on Fighter Select to confirm faces are sufficiently zoomed in!
5. **Literal `"NaN"` / `"undefined"` substrings inside Base64 JPEGs:**
   - `tests/howtoplay.test.ts`, `tests/strike-preview.test.ts`, and `tests/portraits.test.ts` assert zero `'NaN'` or `'undefined'` strings in rendered output. Stepping JPEG quality (`[0.87, 0.86, 0.88, 0.85, ...]`) eliminates it deterministically.
6. **Unchecked global re-processing caused silent regressions:**
   - Tweaking `removeBackdrop` for one fighter previously re-encoded or damaged other fighters without detection. Locking `approved` fighters in `assets/portraits/manifest.json` + `tests/portraits.test.ts` prevents silent drift.

---

## 4. Automated Pipeline & Portrait QA Gate (SOP)

1. **Stage candidates NON-DESTRUCTIVELY first (before modifying `assets/portraits/raw/` or `manifest.json`):**
   ```bash
   node scripts/import-portraits.mjs --stage-candidate <key> <candidateFilePath> --out .playwright-cli/portrait-batch --run-headless
   # Or multiple candidates at once:
   node scripts/import-portraits.mjs --stage-candidate k1=path1.jpg,k2=path2.jpg --out .playwright-cli/portrait-batch --run-headless
   ```
   - `--run-headless` runs `analyzePortraitQuality()` automatically and writes three artifacts: `results.json`, `contact-sheet.png` (4 UI ratios), and **`qa-zoom-sheet.png`** (2× zoomed tiles of **Face & Eyes**, **Left Arm/Hand/Weapon**, **Right Arm/Hand/Weapon**, and **Lower Torso/Belt/Crop**).
   - **Automated QA Blocking Errors (`FAIL`):** `non-black-backdrop` (any `1:1` square portrait not detected as `black-matte`), `edge-clip-top/left/right` (`>= 26%` solid border clipping), and `baked-guide-bars` (grey vertical framing bars in outer black wings).
   - **Automated QA Warnings (`WARN`):** `edge-clip-top/left/right` (`3%–26%` aura/foreground border touch) and `heavy-comic-ink` (`>= 8%` interior dark-valley comic ink density).
   - Visually inspect **BOTH** `contact-sheet.png` AND `qa-zoom-sheet.png` and complete the **8-Point Canon + Kinetic + Lore-VFX 2× Zoom Audit** (`docs/character-portrait-creation-guide.md` §7.2 #7/#8 — explicit `L:5 / R:5` digit count, shoulder-to-wrist limb trace, weapon/chain/scabbard physics, canon face/mask/headgear geometry, all 5 90s arcade kinetic hallmarks, `black-matte` `0`-error QA, `ink < 4.5%` painterly check, lore-authentic hand VFX with zero generic wrist rings, and the zero-rationalization rule). If a candidate fails, reject it right here — zero repo files were touched.
2. **Ingest approved Source Art (auto-archives previous raw to `assets/portraits/archive/` before overwriting `assets/portraits/raw/<key>.<ext>`):**
   ```bash
   node scripts/import-portraits.mjs --ingest <key> <approvedFilePath>
   ```
   - Whenever an existing raw portrait is replaced, `--ingest` automatically copies the previous file to `assets/portraits/archive/<key>.<timestamp>.<ext>` so it is never lost (even without git history).
   - **Instant Rollback:** If a newly ingested raw file needs to be reverted, run:
     ```bash
     node scripts/import-portraits.mjs --rollback <key>
     ```
     which restores the newest archived raw file back to `assets/portraits/raw/<key>.<ext>` and unlocks the fighter for re-staging.
3. **Unlock an existing `approved` fighter if repairing a Pipeline-Damaged portrait:**
   ```bash
   node scripts/import-portraits.mjs --unlock <key>
   ```
   Optionally tune per-fighter `backdrop` settings in `assets/portraits/manifest.json`:
   - `mode`: `'auto' | 'none' | 'alpha' | 'checkerboard' | 'white-matte' | 'black-matte'` (pure `#000000` new art auto-detects as `'black-matte'`)
   - `removeInteriorPockets`: `boolean`
   - `edgeDecontam`: `boolean`
   - `protectRects`: `[{ "x": 0, "y": 0, "w": 100, "h": 100 }]` (keep-foreground boxes never erased or edge-decontaminated — useful for shielding ultra-dark matte cloth near the border in `black-matte` or pure-white fabric in `white-matte`)
   - `extraSeeds`: `[{ "x": 120, "y": 400 }]` (manual pixel seeds for isolated enclosed `#FFFFFF` or `#000000` pockets)
   - `naturalEdgeCrop`: `boolean | object` (auto-enabled for `1:1` square / `popout.enabled` fighters via `taperSquareEdgeEffects()`; pass `false` to disable, or `{ depthFrac, leftDepthFrac, rightDepthFrac, topDepthFrac, outerPadFrac, cornerPullFrac, waveAmp, legGuardY, minEdgeCoverage, protectAnatomy, protectRects, edges }` to tune). Automatically detects left, right, or top borders where energy effects sit flush against the square canvas edge (`>= 5%` edge coverage) and dissolves them with multi-harmonic wavy luminance-guided needle wisps while protecting skin, neutral cloth, and opposing-hue gear.
4. **Stage ingested fighter(s), tune `4:5` headshot crop if needed, and re-inspect diff + zoom sheets:**
   ```bash
   node scripts/import-portraits.mjs --stage --only <key> --out .playwright-cli/portrait-batch --run-headless
   ```
   - `--stage` skips `locked: true` fighters by default (unless `--force-stage` is passed).
   - `--run-headless` launches headless Chromium automatically, writes `results.json`, `contact-sheet.png`, and `qa-zoom-sheet.png`, prints the per-fighter QA report, and exits cleanly. (Use `--serve --port 3099` instead if you want to inspect `processor.html` interactively.)
5. **Apply, lock, and verify:**
   ```bash
   node scripts/import-portraits.mjs --apply .playwright-cli/portrait-batch/results.json
   node scripts/import-portraits.mjs --lock <key>
   npm run build:game && npm test && npm run lint && npm run build
   ```
   - `--apply` **hard-fails** if `results.json` contains any `locked: true` fighter (unless `--unlock <keys>` is passed) **OR** if any affected fighter has blocking `qa.errors` from `analyzePortraitQuality()` (unless `--allow-qa-errors` is explicitly passed for an audited legacy asset).
   - `--lock <key>` records SHA-256 `fullHash`/`headshotHash` (and `popout.baseHash`/`popout.overhangHash` when `popout.enabled` is true) and sets `status: "approved"`, `locked: true`.
6. **Run a full 43-fighter audit against any git ref:**
   ```bash
   node scripts/import-portraits.mjs --audit --out ../.scratch/portrait-audit --compare-ref adc29ad~1
   ```

---

## 5. Opt-In Fighter Preview Out-of-Bounds Pop-Outs (`FIGHTER_POPOUTS`)

`1:1` square fighters with outstretched arms, weapons, energy, or headgear use the **Two-Layer Sandwich Stack** in the **Fighter Preview dossier modal** (`.fp-modal.has-popout` / `.fp-portrait-stage.has-popout`) without altering Character Select cards, HUD avatars, or board tokens. All **`48 / 48`** roster fighters are now enabled, live `2×`-zoom verified, and SHA-256 hash-locked (with **`ryu`** as the visual benchmark). See **[`docs/portrait-popout-guide.md`](./portrait-popout-guide.md)** for the full Ryu benchmark coordinate math, **5 Anti-Square Composition Rules**, CSS `drop-shadow` interior-seam rule, verified recipes, and maintenance SOP for future redraws.

- **Manifest recipe (`assets/portraits/manifest.json` -> `fighters.<key>.popout`):**
  ```json
  "popout": {
    "enabled": true,
    "panX": "-3%",
    "zoomHeight": "116%",
    "overhangMask": {
      "maxY": 0.8,
      "featherPx": 24,
      "edgeFeather": { "leftPx": 10, "rightPx": 10, "topPx": 0 },
      "excludeRects": [{ "x": 0, "y": 0.72, "w": 0.44, "h": 0.28, "featherTopPx": 38 }],
      "keepRects": [{ "x": 0.68, "y": 0.58, "w": 0.32, "h": 0.25, "featherBottomPx": 34 }]
    },
    "baseHash": "<sha256>",
    "overhangHash": "<sha256>"
  }
  ```
  - `excludePolys` *(preferred)* supports border-flush polygons with per-segment `edgeFeathers` (keeping `0px` crisp right at the `3:4` frame border and `4–12px` along silhouette-hugging diagonal edges) so zero mask boundaries ever cross inside the `3:4` frame to cause CSS `drop-shadow` color/brightness cliffs; legacy `excludeRects` also supports 4-directional edge feathering (`featherTopPx`, `featherBottomPx`, `featherLeftPx`, `featherRightPx`).
- **Natural Square-Edge Energy Cropping (`taperSquareEdgeEffects` + organic `applyOverhangMask`):**
  - When `1:1` square art pushes glowing energy/flames/lightning flush against the left, right, or top square edge (producing a flat boxy vertical or horizontal cutoff when popped out of the frame), `scripts/import-portraits.mjs` automatically detects covered edges (`>= 5%` boundary pixels) and tapers outer energy into curved, luminance-guided wispy tips before building Full Portraits, Headshots, `base`, and `overhang`.
  - Skin tones, neutral white/grey garments, and opposing-hue gear (such as red gloves/headband next to blue Hadouken energy) stay protected, while `applyOverhangMask()` also applies multi-harmonic organic wave + luminance feathering (default `organicFade: true`) along the lower thigh/skirt cutoff so no horizontal straight lines appear on the overhang layer.
- **Why two identical `720×720` alpha-WebP layers (`base` + `overhang`):**
  - `base` (`z-index: 3`, inside `.fp-portrait-frame-clip` with `overflow: hidden`) keeps wide lower-body stances/thighs anchored flush to `bottom: 0` inside the rounded picture frame with zero gaps.
  - `overhang` (`z-index: 10`, sibling above the frame border, `pointer-events: none`) is generated via `applyOverhangMask()` so arms, weapons, energy, hair, and headbands pop dramatically outside the left, right, and top frame edges while lower thighs are masked away cleanly.
  - Both layers share exact bottom-center positioning (`bottom: 0; left: 50%; height: var(--fp-pop-zoom); transform: translateX(calc(-50% + var(--fp-pop-pan-x)))`) and synchronized hover scale (`1.035`), with `.fp-portrait-hud` floating cleanly at `z-index: 20` and `prefers-reduced-motion` / `body.reduced-flash` disabling hover zoom.
- **Locking & QA Gate:** `scripts/import-portraits.mjs` encodes both layers via `encodeSafeWebp()` (deterministically avoiding `'NaN'`/`'undefined'` even in lossless `ALPH` chunks), embeds them under `FIGHTER_POPOUTS` in `game/portraits.js`, and locks `baseHash`/`overhangHash` verified by `tests/portraits.test.ts`.


