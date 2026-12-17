# Structured Localization Payloads for Match Events and AI Trainer

## Status
accepted (extends [ADR-0008](./0008-unified-match-event-stream.md))

Live mid-match language switching requires re-rendering historical Fight Log entries and the currently visible **Beginner Coach** / **Trainer** advice panel without resetting match state or re-running AI search, while keeping the **Rules Oracle**, **Headless Forward Model**, and Web Worker **Modern Planner** locale-agnostic and deterministic. We attach a **Structured Log Spec** (`{ key, params }`) alongside canonical English fallback text to engine and card `logMsg` **Match Events**, and return structured localization keys and parameters from **Trainer** (`src/ai/layer3/trainer.ts`) and **Beginner Coach** (`game/coach.js`, `game/ai.js`), resolving display prose strictly in the UI layer.

## Considered Options

- **Translate only future log entries after a language switch**: Avoids refactoring `logMsg` call sites, but leaves mixed-language Fight Logs after toggling mid-match.
- **Read global locale inside `engine.js` and `trainer.ts`**: Couples deterministic rules/search code to UI locale state and still cannot re-render previously emitted log entries.
- **Structured `{ key, params }` payloads resolved at render time (chosen)**: Keeps rules and AI search 100% locale-agnostic while enabling instant, lossless re-rendering of the entire Fight Log and active advice panel.

## Consequences

- Engine and card `logMsg` call sites and Coach/Trainer builders emit structured `{ key, params }` descriptors alongside canonical English fallback strings.
- Switching between `en` and `cs` mid-match re-renders all historical Fight Log entries and the active Coach/Trainer panel immediately with zero search recomputation.
