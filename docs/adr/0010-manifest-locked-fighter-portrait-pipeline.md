# Manifest-Locked Fighter Portrait Pipeline

## Status
accepted (amended 2026-12-19)

Fighter portraits are served as externalized files from `/assets/portraits/` (`photos/`, `headshots/`, `popouts/`, plus Retina **`fast/` WebPs** served by `server.ts` when `Accept: image/webp` is present) rather than Base64 data URIs inside `game/portraits.js`. Every fighter is backed by immutable **Source Art** in `assets/portraits/raw/<key>.<ext>` and a checked-in **Portrait Manifest** at `assets/portraits/manifest.json` that enforces per-fighter approval locks (`locked: true` + SHA-256 `fullHash`/`headshotHash`/`baseHash`/`overhangHash`) and explicit per-fighter `backdrop` controls.

## Considered Options

- **Keep single-file Base64 embedding in `game/portraits.js`**: Preserves a single-file `exceed_poc.html` artifact, but bloats bundle size massively across 54+ fighters with full `720×720` pop-outs and prevents transparent WebP negotiation.
- **Load Fighter Portraits from external `/assets/portraits/` URLs with Retina `fast/` WebPs (chosen)**: Keeps `game/portraits.js` tiny (~14 KB), enables cache-busted (`?v=<rev>`) delivery and `Accept: image/webp` negotiation, and pairs cleanly with manifest SHA-256 locks.
- **Check in a Portrait Manifest with immutable Source Art, fail-closed hash locks, and a unified CLI**: Isolates each fighter's processing recipe and prevents unapproved overwrite drift.

## Consequences

- Canonical **Source Art** files live at `assets/portraits/raw/<key>.<ext>`, cleanly separated from runtime UI assets in `public/assets/aistudio/`.
- `public/assets/portraits/` stores canonical `720×720` `photos/`, `480×600` `headshots/` (cropped directly from native `1024×1024` raw sources), and `720×720` alpha-WebP `popouts/` (`_base` + `_overhang`).
- `public/assets/portraits/fast/` stores **Retina WebP delivery variants at `720×720` (`photos`), `480×600` (`headshots`), and `720×720` (`popouts`)**, keeping total suite size `> 55%` smaller than canonical assets.
- **Unified CLI (`scripts/import-portraits.mjs`)** handles `--stage-candidate`, `--ingest`, `--rollback`, `--unlock`, `--lock`, `--audit`, `--optimize-fast`, and `--list`: it refuses to overwrite `locked: true` fighters, archives previous assets under `assets/portraits/archive/` before ingesting, emits contact and `2×` QA zoom sheets, and **bans `backdrop.unmultGlowRegions` for new/unlocked fighters** (pure `black-matte` + `seedBgPoints` only; locked pre-existing entries remain grandfathered).
- **Art Style Rule:** All new fighters (#55+) must use strict semi-realistic painterly realism anchored to `ryu` and `cammy` (no caricature drift).
- `tests/portraits.test.ts` enforces the automated Portrait QA Gate in `npm test` using dynamic roster counts (`CHARACTERS` vs. `manifest.fighters`): valid JPEG/WebP headers and dimensions, unit coverage for `applyOverhangMask`/`taperSquareEdgeEffects`/`analyzePortraitQuality`, zero `NaN`/`undefined` substrings, `fast/` WebP savings `> 55%`, and zero SHA-256 drift on all locked `approved` fighters.
