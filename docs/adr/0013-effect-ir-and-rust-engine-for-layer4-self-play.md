# Commit to Incremental 41-Fighter Effect IR and Headless Rust Engine for Milestone 4 Neural Self-Play

## Status
superseded by [ADR-0014](./0014-modern-js-ts-planner-on-headless-rules-oracle.md) (41-fighter **Effect IR** and 10M-game Rust self-play abandoned in favor of direct `Engine.cloneForSearch` and Node `worker_threads` Texel/tiny-MLP calibration)

`ADR-0009` previously deferred rewriting `game/cards.js`'s 672 closures into declarative **Effect IR**, which inadvertently blocked **Modern Native** Milestone 1 (leaving `scripts/export-card-dsl.mjs` stripping all functions and hardcoding `41/41` fighters to `partial`) and led to commit `ee69b4e` bolting approximations of Layers 1–3 and 1,800 lines of Coach onto Classic `game/ai.js`. Because we explicitly target Milestone 4 multi-million-game Prioritized Fictitious Self-Play (PFSP) League training (`> 15,000 transitions/sec/core`) and a character-agnostic Set-Transformer neural evaluator, we supersede `ADR-0009`'s deferral of **Effect IR** and commit to compiling all 41 fighters into typed, character-agnostic **Effect IR** opcodes executed by the headless Rust/WASM engine (`native/`).

## Considered Options

- **Abandon Rust/WASM and run Layers 1–3 in TypeScript/JS via `Engine.cloneForSearch`**: Avoids porting 672 closures, but caps single-core throughput far below the multi-million-game budget required for Milestone 4 League self-play.
- **Big-bang 41-fighter Effect IR rewrite before testing Layers 1–3**: Delays end-to-end search and Worker validation until every exotic fighter hook is ported.
- **Cohort-by-cohort Effect IR migration with `cards.js` kept as the JS Rules Oracle during rollout (chosen)**: Retains `ADR-0009`'s 3-bucket schema validator on `game/cards.js`, promotes fighters incrementally from `partial` to `verified` through the **Differential Promotion Gate** (`ADR-0001`), unlocks an end-to-end Rust M1–M3 vertical slice on Cohort A early, and scales to all 41 fighters for Milestone 4 League self-play.

## Consequences

- Card and fighter abilities in **Effect IR** must decompose into fixed, character-agnostic mechanic opcodes and typed choice points (matching Layer 4's zero-character-ID feature tensors `X_spatial`, `X_global`, `e(c)`, and `Fighter_Kit_Primitives`).
- `src/ai/layer1/*` remains strictly the TypeScript reference oracle until Rust Layer 1 passes `< 1e-12` parity across all 41 fighters, after which `src/ai/layer1/*` is deleted (`ADR-0003`).
- Once all 41 fighters reach `dslParity: 'verified'`, all modal prompts resolve natively, **Trainer** runs via `NativeCpuAI.advise()`, and **Modern Native** clears the **Strength Benchmark**, `game/ai.js` is deleted (`ADR-0003`).
