# AI Portrait Pipeline Playbook & Fighter Portrait Inventory

This document is an **operational playbook for the AI** when processing **Source Art** into **Fighter Portraits** (`FIGHTER_PHOTOS` **Full Portraits** and `480×600` `FIGHTER_HEADSHOTS` **Headshots** in `game/portraits.js`). For creating new or replacement **Source Art** (art direction, Cammy benchmark proportions, archetype scaling, AI prompt templates, and pre-ingestion QA), see [`docs/character-portrait-creation-guide.md`](./character-portrait-creation-guide.md). See `docs/adr/0010-manifest-locked-fighter-portrait-pipeline.md` for the architecture and `GLOSSARY.md` for canonical terminology.

---

## 1. Canonical Storage & Portrait Manifest

- **Immutable Source Art:** `assets/portraits/raw/<key>.<ext>` (all 57 fighters; runtime UI art remains in `public/assets/aistudio/`).
- **Portrait Manifest:** `assets/portraits/manifest.json` (single source of truth for `sourcePath`, `status`, `locked`, `backdrop` controls, `fullCrop`/`crop` boxes, and SHA-256 `fullHash`/`headshotHash`/`baseHash`/`overhangHash`).
- **External Delivery & Retina `fast/` WebPs:** Canonical assets live under `public/assets/portraits/` (`720×720` `photos/`, `480×600` `headshots/`, `720×720` `popouts/`), paired with Retina `fast/` WebPs (`720×720` / `480×600` / `720×720`) served transparently by `server.ts`.
- **Status lifecycle:**
  - `unaudited`: Not yet visually verified against **Source Art** (`locked: false`).
  - `approved`: Visually verified across all 4 UI aspect ratios (`3:4`, `4:5`, `1:1`, `5:6`) and locked (`locked: true` + SHA-256 hashes enforced by `npm test`).
  - `needs-source`: **Source-Damaged** fighter keeping its best available portrait while awaiting replacement **Source Art** (`locked: false`).

---

## 2. Pending Source Replacements

All **57 / 57** live fighters are unified at `1:1` square `black-matte` (`status: "approved"`, `locked: true`), pass automated QA and the **Over-the-Top Action Energy Gate** with **`0` blocking errors**, and have their `4:5` `FIGHTER_HEADSHOTS` `crop` boxes calibrated to **Zangief's close-up face scale**. Original `2:3` `white-matte` Cammy is permanently preserved as the Universal Reference at `assets/portraits/reference/cammy_original.png` and Column 1 of `PortraitTester` (`game/portrait-tester.js`). No fighter is flagged `needs-source`.

| Key | Fighter | Issue Summary | Target Replacement |
| :--- | :--- | :--- | :--- |
| _(none — 57 / 57 locked)_ | — | — | — |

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

## 4. Automated Pipeline, Action-Energy Gate & Portrait QA SOP

> **2026-12-19 Hard Rules:** Every new/unlocked fighter (including all 7 MK fighters `#51–#57`) must use **strict `ryu`/`cammy` semi-realistic painterly realism** (no caricature drift), **pure `black-matte` + `seedBgPoints` with zero `unmultGlowRegions`**, **Over-the-Top 90s-Arcade Action Energy** (`analyzeActionEnergy`), and **Retina `fast/` WebPs (`720×720` / `480×600` / `720×720`)**.

1. **Print the Over-the-Top Action Energy Prompt Brief before generating art:**
   ```bash
   node scripts/import-portraits.mjs --prompt-brief <key>
   ```
2. **Stage candidates NON-DESTRUCTIVELY first (before modifying `assets/portraits/raw/` or `manifest.json`):**
   ```bash
   node scripts/import-portraits.mjs --stage-candidate <key> [candidateFilePath] --out .playwright-cli/portrait-batch
   ```
   - Runs **both** `analyzePortraitQuality()` and **`analyzeActionEnergy()`** automatically and writes `results.json`, `<key>_contact-sheet.png`, and **`<key>_qa-zoom-sheet.png`**.
   - **Automated Quality Blocking Errors (`FAIL`):** `non-black-backdrop` (any `1:1` square portrait not detected as `black-matte`), `edge-clip-top/left/right` (`>= 26%` solid border clipping), and `baked-guide-bars` (grey vertical framing bars in outer black wings).
   - **Automated Over-the-Top Action Energy Blocking Errors (`FAIL`):** `static-narrow-silhouette` (`spanW < 76%`; roster minimum is `89.4%`) and `no-wing-breakout` (outer-wing foreground pixels `< 4%`; roster minimum is `10.8%`).
   - **Automated Warnings (`WARN`):** `edge-clip-top/left/right` (`3%–26%`), `heavy-comic-ink` (`>= 4.0%` interior dark-valley comic ink density), `low-action-reach` (`spanW < 84%`), `weak-wing-breakout` (`< 8%`), `low-kinetic-vfx` (`< 3%` high-chroma energy), and `weak-rim-separation` (`< 15%` lit perimeter).
   - Visually inspect **BOTH** sheets and complete the **5 Over-the-Top Action Energy Hallmarks** + **2× Zoom Canon & Anatomy Audit** (`L:5 / R:5`, zero wrist rings, rare open palm, zero-rationalization rule). Reject weak or static candidates right here — zero repo files were touched.
3. **Unlock (if updating an existing fighter), ingest, and verify:**
   ```bash
   node scripts/import-portraits.mjs --unlock <key>
   node scripts/import-portraits.mjs --ingest <key> [approvedFilePath] --stage .playwright-cli/portrait-batch
   npm run build:game
   ```
   - `--ingest` hard-fails if `locked: true`, if `backdrop.unmultGlowRegions` is present, if `analyzePortraitQuality()` has blocking errors, or if `analyzeActionEnergy()` fails (static/narrow pose). It automatically snapshots previous raw + canonical + `fast/` assets and `manifest-entry.json` into `assets/portraits/archive/<key>_<timestamp>/` before writing canonical assets and Retina `720/480/720` `fast/` WebPs.
   - **Instant Rollback:** `node scripts/import-portraits.mjs --rollback <key>` restores the newest archived snapshot (raw, canonical, `fast/`, and manifest entry).
4. **Inspect live at `2×` zoom, lock, and audit:**
   ```bash
   node scripts/import-portraits.mjs --lock <key>
   node scripts/import-portraits.mjs --audit
   npm run build:game && npm run lint && npm test
   ```
   - `--lock <key>` records SHA-256 `fullHash`/`headshotHash`/`popout.baseHash`/`popout.overhangHash` and sets `status: "approved"`, `locked: true`.
   - `--audit` checks all fighters for SHA-256 lock integrity, canonical dimensions, Retina `720/480/720` `fast/` WebPs, `unmultGlowRegions` ban on unlocked entries, and `analyzeActionEnergy()` compliance.
   - `--optimize-fast [<k1,k2>]` regenerates Retina `720/480/720` `fast/` WebPs from canonical assets.

---

## 5. Opt-In Fighter Preview Out-of-Bounds Pop-Outs (`FIGHTER_POPOUTS`)

`1:1` square fighters with outstretched arms, weapons, energy, or headgear use the **Two-Layer Sandwich Stack** in the **Fighter Preview dossier modal** (`.fp-modal.has-popout` / `.fp-portrait-stage.has-popout`) without altering Character Select cards, HUD avatars, or board tokens. All **`57 / 57`** roster fighters are enabled, live `2×`-zoom verified, and SHA-256 hash-locked (with **`ryu`** as the visual benchmark). See **[`docs/portrait-popout-guide.md`](./portrait-popout-guide.md)** for the full Ryu benchmark coordinate math, **5 Anti-Square Composition Rules**, CSS `drop-shadow` interior-seam rule, verified recipes, and maintenance SOP for future redraws.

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


