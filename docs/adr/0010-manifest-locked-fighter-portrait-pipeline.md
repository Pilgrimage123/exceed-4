# Manifest-Locked Fighter Portrait Pipeline

## Status
accepted (amended 2026-12-27)

Image assets are served as single-source externalized WebP files from a **delivery-only** Git layout under `public/assets/` rather than Base64 data URIs or duplicated raw/optimized trees:
- `public/assets/portraits/` (`photos/`, `headshots/`, `popouts/`, `reference/`) for **Fighter Portraits**, locked by `assets/portraits/manifest.json` (`locked: true` + SHA-256 hashes).
- `public/assets/standees/` for pre-matted transparent alpha-WebP (`VP8X`) **Standees** with offline-computed calibration metadata embedded in `game/standees.js`.
- `public/assets/ui/` for shared semantic UI artwork (`arena-bg.webp`, `logo.webp`).

Raw **Source Art** is held off-repo during creation/ingest rather than committed in `assets/portraits/raw/`. Internal AI Studio design notes live under `docs/aistudio-notes/`, never under `public/`.

## Considered Options

- **Keep single-file Base64 embedding in `game/portraits.js`**: Preserves a single-file `exceed_poc.html` artifact, but bloats bundle size massively across 94 fighters and defeats browser caching.
- **Check in `raw/`, `fast/`, and `archive/` alongside canonical portraits**: Duplicates asset trees inside Git and inflated repo checkout size; later removed in favor of single-source WebP delivery.
- **Delivery-only single-source WebP layout with manifest SHA-256 locks and pre-matted standees (chosen)**: Keeps `public/assets/` well under the 30 MB budget, eliminates runtime `<canvas>` alpha-matting CPU work for standees, and serves every asset directory with build-time `?v=<rev>` immutable caching.

## Consequences

- `public/assets/portraits/` stores canonical `720×720` `photos/`, `480×600` `headshots/`, `720×720` alpha-WebP `popouts/` (`_base` + `_overhang`), and `reference/` portraits.
- `assets/portraits/raw/`, `assets/portraits/archive/`, `public/assets/portraits/fast/`, `public/assets/aistudio/`, and `src/assets/` must not exist in Git; `tests/portraits.test.ts` enforces this along with the `< 30 MB` total image budget and zero `.md` files under `public/assets/`.
- `scripts/prematte-standees.mjs` converts standee frames offline into `VP8X` alpha-WebPs (`matteMode: 'none'` in `game/standees.js`) and emits exact foot/VFX calibration objects.
- `scripts/build-game.mjs` injects both `PORTRAIT_ASSET_REV` (hash of `manifest.json`) and `STATIC_ASSET_REV` (hash of `public/assets/ui/` and `public/assets/standees/`) and substitutes `__EXCEED_ASSET_REV__` in `game/shell.html`.
- `server.ts` serves `/assets/portraits/*`, `/assets/standees/*`, and `/assets/ui/*` with `Cache-Control: public, max-age=31536000, immutable` when `?v=` is present (`max-age=3600` otherwise). Legacy `.jpg`/`.png` -> `.webp` fallback is kept only for `/assets/portraits/`.
- `scripts/optimize-portraits.mjs` optimizes `photos/`, `headshots/`, `popouts/`, `reference/`, `ui/`, and alpha-preserving `standees/`.
- **Art Style Rule:** All new fighters (#55+) must use strict semi-realistic painterly realism anchored to `ryu` and `cammy` (no caricature drift).
- `tests/portraits.test.ts` enforces the automated Portrait QA Gate in `npm test` using dynamic roster counts (`CHARACTERS` vs. `manifest.fighters`): valid WebP headers and dimensions, `VP8X` alpha flags on all standees, unit coverage for `applyOverhangMask`/`taperSquareEdgeEffects`/`analyzePortraitQuality`, zero `NaN`/`undefined` substrings, and zero SHA-256 drift on all locked `approved` fighters.
