# Enemy CPU Design Targets: Fair, Generic, Benchmark-Gated, and Frozen Classic Baseline

## Status
accepted (amended by [ADR-0014](./0014-modern-js-ts-planner-on-headless-rules-oracle.md): generic card understanding comes from direct **Headless Forward Model** execution of `game/engine.js` rather than **Effect IR**, and **Promotion Gate** adds `>= 55%` WR + Quadrant I/III recovery; amended by [ADR-0015](./0015-persona-driven-difficulty-and-modern-planner-core-fixes.md): QRE Softmax `τ` is superseded by **Character Persona** predictable **Difficulty Tiers**)

The **Enemy CPU** is primarily a fun, believable sparring partner across three **Difficulty Tiers** (`Student`, `Warrior`, `Champion`) whose top tier aims at expert play. It must strictly obey its own **Information Set** at every tier, understand cards generically through verified **Effect IR** execution rather than character-specific heuristics, evaluate all choices (including modal prompts and **Wild Swing**) on a single win-probability equity scale without coin flips or post-solve equilibrium hacks, and prove every change on a checked-in **Strength Benchmark** (`>= 52%` win rate, 95% confidence interval strictly above `50%`, and mean game length within `±10%` against frozen `ee69b4e` Classic Champion).

## Consequences

- Commit `ee69b4e` Classic `game/ai.js` is frozen as the benchmark baseline and fallback for `partial` fighters, receiving only strict **Information Set** isolation and seeded RNG fixes.
- A reproducible headless **Strength Benchmark** harness must exist before any **Enemy CPU** policy work begins.
- Lower **Difficulty Tiers** (`Warrior`, `Student`) scale down search budget, belief sophistication, and Quantal Response Softmax temperature `τ` on the same policy rather than injecting uniform-random blunders at each prompt.
- **Trainer**, **Beginner Coach**, and **Study Mode** must consume **Modern Native**'s `advise()` Worker boundary (`ADR-0003`, `ADR-0004`) over the human player's **Information Set**, decoupling the ~1,800-line `adviseCurrentDecision` bolt-on from `game/ai.js` so Classic JS can be deleted cleanly.
