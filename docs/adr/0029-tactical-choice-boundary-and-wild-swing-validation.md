# Tactical Choice Boundary and Optional Wild Swing Validation

Status: accepted

In *Exceed Revival*, promoting every `"up to X"` or `"you may"` card clause to an interactive prompt would cause severe UI fatigue and **Modern Planner** branching bloat for strictly dominant formalities. We draw an explicit **tactical-only choice boundary**: clauses with genuine positional, directional, wall/spacing, card-selection, or deck-out trade-offs (e.g. `baiken_kabari` hit either/or, `nu_legacy_edge` retreat 0–8, `noel_valkyrie_veil` draw 0–4, `grave_reaper` / `ram_erarlumo` / `jacko_throw_servant` / `zato_oppose` hand-to-**Gauge** picks, `tager_atomic_collider` Pull 1 or 2, `ragna_dead_spike` Close 1 or 2 and Push 1 or 2, `nu_sickle_storm` Push/Pull 2, optional Boost push/pull, and `zangief` Exceed pull up to 2) become real **Interaction Modes** across all 6 parity layers. Strictly dominant zero-downside formalities (`+0~1`/`+0~2` max **Range**, and `GG Grasp`'s flat `+1 POW` Boost simplification) remain auto-resolved so future audits do not re-open them as missing prompts.

Additionally, **Wild Swing** now follows the official rule for **optional validation**: when a **Wild Swing** reveals an affordable **Force** Special or **Ultra**, the **Rules Oracle** yields `wild_swing_validate` allowing the player to decline paying its cost, discard it (firing `drawIfInvalid` hooks such as *Leo — Stahlwirbel*), and **Wild Swing** again. Unaffordable cards still auto-invalidate without prompting, **Fatalities** remain non-Wild-Swingable, and the **Modern Planner** never declines into a fatal second **Reshuffle**.

## Consequences

- **Modern Planner** yield policies (`src/ai/layer2/yield-policy.ts`) and Boost choice builders (`src/ai/layer3/force-pruner.ts`) must evaluate the newly exposed choices declaratively from yield/card properties without fighter-key branches.
- Frozen **Classic JS** (`game/ai.js`) remains untouched per [ADR-0018](./0018-custom-fighter-cross-layer-contract.md) and safely falls back on unknown prompts where needed.
- Card authors adding new `"up to X"` or `"you may"` effects should apply this same tactical-vs-formality test before adding a new **Interaction Mode**.
