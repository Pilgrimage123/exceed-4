# Exceed Native CPU Core (Deprecated)

> **Deprecated by [ADR-0014](../docs/adr/0014-modern-js-ts-planner-on-headless-rules-oracle.md):** The Rust/WASM **Effect IR** rules engine and 10M-game Set-Transformer plan (`ADR-0002`, `ADR-0013`) have been retired in favor of the unified TypeScript/JavaScript **Modern Planner** running directly on `game/engine.js` (**Headless Forward Model**) inside an inline `Blob` Web Worker.

This crate is retained temporarily only until its ~300 lines of pure math primitives (`solve_zero_sum_cfr_rnr`, `select_puct`) are ported into `src/ai/` and the Milestone 3 **Promotion Gate** completes, after which `native/` will be removed. Do not add new rules, fighters, or **Effect IR** work here.
