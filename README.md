# exceed-poc

Exceed Fighting System proof of concept — 2-player (human vs. CPU) single-bundle fighting card game.

- **[How to Play — Command Manual (Markdown)](./HOW_TO_PLAY.md)** — rules, card anatomy, Strike clash order, Speed ladder (`0–7`), season mechanics, combat symbols, and FGC glossary.
- **[Canonical Domain Glossary](./GLOSSARY.md)** — project-wide canonical vocabulary (**Rules Oracle**, **Modern Planner**, **Headless Forward Model**, **Information Set**, **Arena Space**, **Range**, **Promotion Gate**).
- **[CPU AI Core Architectural Analysis & Modern JS/TS Blueprint](./docs/cpu-ai-core-architectural-analysis.md)** — diagnosis of Classic JS flaws and the unified JS/TS **Modern Planner** architecture ([ADR-0014](./docs/adr/0014-modern-js-ts-planner-on-headless-rules-oracle.md), [Implementation Plan](./docs/modern-planner-js-ts-implementation-plan.md)).
- **[Strike Preview Architecture & Specification](./docs/strike-preview.md)** — fog-of-war-safe Information Set simulation (`game/preview.js`), full 46-fighter rules parity (effective range, Before/Hit/After movement, Critical/EX/Fuha/Charged/Optional branches, life loss), and live UI surfaces.
- **[Custom Fighter Design Docs (Street Fighter)](./docs/blanka-character-design.md)** — **[Blanka (v2.2)](./docs/blanka-character-design.md)** and **[Dhalsim (v2)](./docs/dhalsim-character-design.md)** full kit, Normal Range interactions, and design notes.
- **[Roster Archetype Balance Analysis & Custom Expansion Plan (CS)](./docs/roster-archetype-balance-analysis.md)** — full 73-fighter archetype audit (`100%` explicit `persona`, `χ² = 7.45`), `Season × Archetype` matrix across SF/GG/BB/MK/Golden Axe, and trimmed optional Wave 2 roadmap (`73 → 77`).
- **[Kael — Ultra-Simple Core Beginner Fighter Design (CS)](./docs/kael-character-design.md)** — standalone seasonless (`Core Exceed`, zero season mechanics, zero bespoke prompts) `1.0 ★ / 1.0 ★` beginner `Footsies` fighter specification.
- **[Golden Axe — 4-Fighter Beginner Quartet Design](./docs/golden-axe-characters-design.md)** — **Ax Battler** (`footsies`), **Tyris Flare** (`setup`), **Gilius Thunderhead** (`counter`), and **Death Adder** (`grappler`); all `1.0 ★` Mechanical Complexity (simpler than Ryu), zero season mechanics, zero bespoke prompts.
- **[Final Fight — 9-Fighter Core Exceed Design (+ Bonus Rolento & Street Drops)](./docs/final-fight-characters-design.md)** — **Mike Haggar**, **Cody Travers**, **Guy**, **Maki**, **Poison**, **Andore (Hugo)**, **Abigail**, **Sodom**, **Belger**, plus bonus **Rolento** (`1.5 ★½ – 2.0 ★★` Ryu-level complexity, space-denial Core rules, archetype-balanced).
- **[Streets of Rage — 10-Fighter Tactical Design (+ Bonus Jet)](./docs/streets-of-rage-characters-design.md)** — **Axel Stone**, **Blaze Fielding**, **Adam Hunter**, **Max Thunder**, **Skate**, **Roo**, **Ash**, **Mr. X**, **Shiva**, **Nora** (replaces Electra), plus bonus **Jet** (`2.0 ★★ – 3.5 ★★★½` complexity with *SoR 2–4* Green-Health, Airborne, & Two-Phase Boss mechanics, archetype-balanced).
- **[Character Portrait Creation Guide (Cammy Benchmark)](./docs/character-portrait-creation-guide.md)** — art direction bible, Cammy style & proportion blueprint, 4-surface UI safe zones, roster archetype scaling matrix, copy-paste AI prompt templates, and pre-ingestion QA scorecard (paired with [`docs/portrait-upload-guide.md`](./docs/portrait-upload-guide.md), [`docs/portrait-popout-guide.md`](./docs/portrait-popout-guide.md), and [`docs/portrait-1to1-audit-and-corrections.md`](./docs/portrait-1to1-audit-and-corrections.md)).
- **[Fighter Preview Out-of-Bounds Pop-Out Playbook (Ryu Benchmark)](./docs/portrait-popout-guide.md)** — Two-Layer Sandwich Stack frame-coordinate math, 5 Anti-Square Composition Rules, CSS `drop-shadow` interior-seam prevention, verified recipes (`ryu`, `ken`, `cammy`, `zangief`, `giovanna`), and rollout SOP.
- **[Standee Animation Architecture & Upgrade Pipeline](./docs/standee-animation-architecture.md)** — dual-paradigm standee kinematics, matting/calibration, WebGL2 `4×6` rig architecture, and Strike choreography mapped to `game/standees.js` and `game/playback.js`.
- **[Standee Animation Creation Experience — Pitfalls & Lessons Learned](./docs/standee-animation-lessons-learned.md)** — full engineering retrospective on the 10 pitfalls encountered while building the 60 FPS WebGL2 deformable standee and Exceed Mode aura engine, what we learned to do, and what to avoid next time.
- **Change History & Decisions:** see [`CHANGELOG.md`](./CHANGELOG.md) and [`docs/adr/`](./docs/adr/0014-modern-js-ts-planner-on-headless-rules-oracle.md).

## Commands

```bash
npm run dev          # Start local server on port 3000
npm run build:game   # Bundle game/* into exceed_poc.html
npm run build        # Rebuild exceed_poc.html + Vite production bundle
npm test             # Run all automated test suites
npm run lint         # Run TypeScript typecheck
```
