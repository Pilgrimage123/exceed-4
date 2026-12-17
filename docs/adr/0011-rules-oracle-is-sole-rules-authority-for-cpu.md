# Rules Oracle Is the Single Rules Authority; Secondary Engines Require Zero-Mismatch Differential Verification

## Status
accepted (amended by [ADR-0014](./0014-modern-js-ts-planner-on-headless-rules-oracle.md): secondary Rust **Effect IR** engine retired; `game/engine.js` is now executed directly via **Headless Forward Model** cloning)

Classic JS (`game/ai.js`) currently judges Strikes and neutral outcomes with an unverified shadow rules copy (`evalMatchup`, `evalMatchupDetail`, `simulateCharacterStrikeHooks`, and ~105 regexes scraping English card prose) that silently diverges from `game/engine.js`. We establish `game/engine.js` as the single canonical **Rules Oracle**: **Modern Native** may execute its own headless Rust **Effect IR** rules engine for high-throughput search and self-play, but *only* as a verified port that achieves zero transition, legality, Force-payment, and **Information Set** mismatches against the **Rules Oracle** through the **Differential Promotion Gate** (`ADR-0001`). Unverified heuristic rules copies are prohibited, and Classic JS's shadow evaluator is frozen for retirement.

## Considered Options

- **Keep Classic JS's regex shadow evaluator and patch drift as found**: Fast to tweak locally, but silently misjudges cards across 41 fighters and cannot support accurate tree search or self-play training.
- **Run search directly on `game/engine.js` in JS/TS without a Rust engine**: Eliminates rules drift immediately across all 41 fighters, but cannot reach the `> 15,000 transitions/sec/core` native throughput required for Milestone 4 multi-million-game neural self-play (`ADR-0013`).
- **Canonical JS Rules Oracle + differentially verified Rust Effect IR engine (chosen)**: Preserves one authoritative rules specification (`game/engine.js`) while giving **Modern Native** native multi-threaded throughput once each fighter passes zero-mismatch verification.

## Consequences

- No fighter may run on **Modern Native** (`dslParity: 'verified'`) until its **Effect IR** passes automated differential fuzzing with zero mismatches against `game/engine.js`.
- Zero regex parsing of `card.text` / `card.boostText` and zero fighter-name rules hacks are permitted inside **Modern Native**.
