# Fighter Readiness Certification and Orthogonal Balance Status

## Status
accepted

Previously, `docs/fighter-certification-registry.md` and `docs/golden-axe-audit-experience-and-certification.md` used a single linear Level 1 / 2 / 3 ladder that conflated cross-layer correctness, **Balance Gauntlet** win-rate bands, localization, and **Standee** polish. That caused real contradictions (deeply audited official fighters like `faust`, `tager`, and `platinum` failing Level 1's `40%–60%` WR rule while carrying Level 2, and conflicting definitions of Level 2 sample counts) and risked drifting from actual kit edits and portrait approval state. We split certification into two orthogonal axes stored in a single machine-readable **Certification Manifest** (`game/certification-manifest.json`): a strictly monotonic **Fighter Readiness Tier** (`Unverified` / `Playable` / `Vetted` / `Gold`, corresponding to Levels 0–3) and an epoch-stamped **Balance Status** (`unscreened` / `screened` / `balanced` / `watchlist` / `stale`).

## Considered Options

- **Single linear ladder requiring WR balance at every tier**: Forces a false choice between keeping faithful official top/bottom-tier kits out of higher readiness tiers or altering printed card stats to force `40%–60%` WR.
- **Fully independent multi-axis grades (Mechanics / AI / Balance / Visuals)**: Avoids conflation, but eliminates a single scannable headline readiness tier for players and release gates.
- **Docs-only markdown registry without manifest validation**: Lightweight initially, but drifts silently whenever kits change, portraits change approval state, or the **Balance Gauntlet** evolves.
- **Monotonic Readiness Tier + orthogonal Balance Status in a validated Certification Manifest (chosen)**: Keeps one unambiguous headline tier where each level strictly subsumes the previous one, separates empirical win-rate tracking from rules/AI correctness, differentiates official vs. **Custom Fighter** policy, and catches staleness automatically.

## Consequences

- **Official vs. Custom Fighter balance policy**: Official fighters have frozen printed stats and are judged on faithfulness and **Modern Planner** competence; `watchlist` and `stale` never block `Playable`, `Vetted`, or `Gold`. **Custom Fighters** are actively tunable, so they require at least `screened` (or `balanced`, or a previously valid `stale` stamp) for `Playable`, and `balanced` (or previously `balanced` `stale`) for `Vetted` and `Gold`.
- **Deferral ceiling**: Genuine documented `// DEFERRED:` clauses (uncredited in the **Modern Planner**) are permitted up to `Vetted` when explicitly recorded in the **Certification Manifest**. Reaching `Gold` requires `0` genuine deferrals (excluding external §4 source-conflict notes).
- **Presentation & localization placement**: Baseline `Playable` requires an `approved` **Fighter Portrait** in `assets/portraits/manifest.json` and complete EN/CS **Locale Overlay**. Full **Standee** choreography (**Action Frames**, **Breakout Frames**, **Standee Sockets**, **VFX Escalation Law** sign-off in **Standee Lab**) and live browser EN/CS spot-checks are reserved for `Gold`.
- **Automated staleness detection**: Each measured fighter records its `calibrationEpoch` and a SHA-256 `kitHash` of its exported slice in `native/generated/card-dsl.json`. `scripts/validate-certification-manifest.mjs` rejects any active `screened`, `balanced`, or `watchlist` entry whose `calibrationEpoch` or `kitHash` drifts until it is either re-measured or marked `stale`.
- **Single source of truth for CI and future UI**: `game/certification-manifest.json` drives CI validation (`scripts/validate-certification-manifest.mjs` and `tests/certification-manifest.test.ts`), backs `docs/fighter-certification-registry.md`, and is structured to power Fighter Select readiness badges and filters in a follow-up step.
