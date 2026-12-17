# Differential Promotion Gate Measures Rules and Belief Parity, Not Action Parity

## Status
accepted (amended by [ADR-0014](./0014-modern-js-ts-planner-on-headless-rules-oracle.md): per-fighter **DSL Parity** and differential engine fuzzing retired because **Modern Planner** executes the JS **Rules Oracle** directly; **Promotion Gate** now enforces **Information Set** isolation, zero illegal actions, `>= 55%` **Strength Benchmark** WR with `95% CI > 50%`, and Quadrant I/III archetype recovery)

Modern Native (IS-MCTS + CFR+) is intentionally stronger than Classic JS's 3-turn heuristic, so its chosen actions will legitimately differ from Classic JS. We therefore define the Differential Promotion Gate as zero mismatches against the JS **Rules Oracle** on rules transitions, action legality, Force payments, and belief probabilities, combined with zero illegal actions and passing the **Strength Benchmark** against frozen `ee69b4e` Classic Champion (`>= 52%` win rate, 95% confidence interval strictly above `50%`, and mean game length within `±10%`).

## Consequences

- Each fighter carries an explicit `dslParity` status (`verified` or `partial`) in the exported Card DSL manifest.
- In normal browser play, matchups involving any `partial` fighter automatically route to Classic JS until that fighter passes the differential suite.
- Action-level comparison against Classic JS is used only for strength benchmarking, never as a correctness failure.
