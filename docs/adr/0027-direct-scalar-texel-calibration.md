# Direct Scalar Texel Calibration Over Single Live Analytic Backbone

## Status
accepted (amends [ADR-0014](./0014-modern-js-ts-planner-on-headless-rules-oracle.md) and [ADR-0015](./0015-persona-driven-difficulty-and-modern-planner-core-fixes.md) calibration clauses)

The **ADR-0014** Residual Tiny-MLP calibration path in `src/ai/calibration/features.ts` duplicated an older inline backbone that short-circuited *before* `evaluateSinglePlayerPotential` and `evaluateSinglePlayerNeutralEquity` whenever `weights.json` became non-zero. Turning trained weights back on would have silently dropped **ADR-0015**'s `oppUnseenSummary` unseen-pool conservation along with Rounds 2–4 evaluator upgrades (`computeLiveUltraThresholdBonus`, `computeBoostPortfolioSynergy`, `computeDeckSurvivalClock`, and Overdrive starvation equity). We replace the Residual Tiny-MLP with **Direct Scalar Texel Calibration** over the named component vectors of the single live analytic evaluators—including a `vStrikeStar` blend weight to fuse Layer 2 `V*_Strike(s)` into neutral leaves and a logistic temperature `logisticScale` for calibrated win probabilities.

## Considered Options

- **Re-anchor Residual Tiny-MLP onto the live evaluators**: Eliminates drift, but retains hidden-layer complexity, weaker interpretability, and higher overfitting risk across 40+ fighters for a residual that previously collapsed to rank-1.
- **Keep untuned analytic evaluators only**: Zero drift and zero training burden, but leaves resource exchange rates hand-guessed and leaves `vStrikeStar` ignored by the analytic neutral evaluator.
- **Direct Scalar Texel Calibration over single live evaluators (chosen)**: Guarantees one evaluator code path for both analytic and calibrated modes, keeps `< 2 KB` human-readable `weights.json` (`schema: 'scalar-v2'`), preserves `< 2 µs` `Phi_post` / `< 5 µs` `V_leaf` latency and exact IEEE-754 antisymmetry, and enables honest `V*_Strike(s)` leaf fusion.

## Consequences

- **Single Backbone Guarantee**: Both `evaluatePostStrikeState` and `evaluateNeutralState` extract named component vectors directly from the live evaluators (preserving `oppUnseenSummary` conservation and all kit/hazard terms), dotting them with either checked-in priors or calibrated scalar weights.
- **Confounder Guardrails**: `scripts/train-texel.mjs` applies prior-centered L2 regularization (`λ · (w - w₀)²`) and sign-preserving bounds so Exceed's damage-to-Gauge / losing-side-resource confounders cannot invert causal signs (such as penalizing life, hand, Gauge, EX pairs, Advantage, or `V*_Strike(s)`).
- **On-Policy Gauntlet Training & OOD Check**: `scripts/selfplay-generate.mjs` defaults to zero-persona `champion` self-play over the 14-fighter `ADR-0022` **Balance Gauntlet**, with optional `--pool=ood` generation for held-out out-of-distribution validation on non-Gauntlet official fighters.
- **Release Gate**: Checked-in `src/ai/calibration/weights.json` stays `trained: false` (priors) until a run passes held-out log-loss improvement on both heads, `>= 53%` paired-seed `Champion` head-to-head WR (`95% CI_low > 50%`), `< 2 µs`/`< 5 µs` latency, `< 1e-12` antisymmetry, and zero test regressions.
