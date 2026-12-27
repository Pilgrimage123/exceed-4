# Archetype-Balanced 14-Fighter Gauntlet Governance

## Status
proposed (supersedes [ADR-0019](./0019-calibrated-balance-gauntlet.md) once the 14-fighter `546`-game Stage 2 round-robin certifies)

We expand the **Balance Gauntlet** from the frozen 12-fighter pool (`0 setup`, `3 rushdown`, `3 mixup`) to a `7 × 2` official-only pool (`14` fighters) with cross-season archetype pairs, an internal `45%–55%` archetype-mean certification band, replay-audit-before-swap discipline, a post-certification held-out official-fighter probe, and a flat `40%–60%` candidate gate paired with per-archetype **Matchup Polarization** diagnostics.

## Considered Options
- **Re-weight the frozen 12-fighter pool mathematically:** Rejected because `0 setup` cannot be re-weighted and `1`-fighter `grappler`/`counter` slots carry excessive single-kit variance.
- **Add per-archetype handicap win-rate gates for candidate fighters:** Rejected because shifted bands mask real balance defects or **Modern Planner** blind spots.
- **Allow same-season archetype pairs (e.g., `akuma` + `ken`, both SF):** Rejected because shared season mechanics (`Critical` / `Overdrive` / `Cancel`) confound **Fighter Archetype** strength readings.

## Consequences
1. **Pool composition:** `7` canonical **Fighter Archetypes** × `2` official published fighters (`14` total, no **Custom Fighters**, no `cviper`), `>= 3` fighters per official season (`SF`, `BB`, `GGST`), and **2 distinct official seasons per archetype pair**.
2. **Certification bar (`--mode=gauntlet-rr --runs=3 --rollouts=64`, `546` games):** every individual fighter in `[40.0%, 60.0%]`, zero 95% Wilson CIs wholly outside `[35%, 65%]`, `0` illegal fallbacks, `<= 5%` draws, **every archetype's 2-fighter mean in `[45.0%, 55.0%]`**, and zero same-season archetype pairs.
3. **Replay-audit-before-swap rule:** when any candidate fighter or archetype mean falls outside band, inspect `2–3` lost replays for **Modern Planner** blind spots before swapping the fighter or attributing the gap to intrinsic Exceed matchup asymmetry.
4. **Post-certification external probe:** after Stage 2 certifies, run a held-out official-fighter probe across each **Fighter Archetype** to confirm low external **Gauntlet Archetype Skew**.
5. **Candidate Acceptance Gate (`--mode=balance --runs=5 --rollouts=64`, `140` games once promoted):** keep a single flat **`40%–60%`** overall win-rate gate; report per-**Fighter Archetype** win rates and **Matchup Polarization** diagnostically, warning on `< 20%` or `> 80%` against an archetype pair or any `0–N` / `N–0` single-opponent sweep.
