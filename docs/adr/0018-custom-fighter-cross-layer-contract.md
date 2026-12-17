# Custom Fighter Cross-Layer Contract

**Status:** accepted

Custom Fighters (`isCustom: true`) remain strictly repo-authored in `game/cards.js` using live JavaScript closures and generator hooks on the canonical **Rules Oracle** (`game/engine.js`) rather than introducing a runtime JSON importer/sandbox or gating Custom Fighters on declarative Effect IR / Rust engine parity. Build-time schema validation (`scripts/validate-card-schema.mjs`) and dynamic roster consistency tests enforce hook, choice, and cross-field contracts at build/test time.

Frozen **Classic JS** (`game/ai.js`) is retained strictly as a reproducible **Strength Benchmark** baseline until retired by the **Promotion Gate** and is explicitly exempt from new Custom Fighter feature wiring (only hard crashes or illegal-action bugs are fixed there). Full cross-layer parity is enforced across the **Rules Oracle**, Human UI & Renderer (`game/ui.js`, `game/render.js`), **Strike Preview** (`game/preview.js`), and the **Modern Planner** (`src/ai/`). Missing **Locale Overlay** entries for Custom Fighters emit non-blocking warnings and fall back cleanly to canonical English (ADR-0016).
