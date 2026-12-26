# Custom Fighter Power-Budget and Counterplay Guardrails

## Status
accepted (2026-12-26)

To prevent systemic power creep, dead/trap cards, and uninteractive counterplay across the 32+ **Custom Fighters** (`isCustom: true`), we establish five review guardrails enforced whenever authoring or rebalancing custom kits:

1. **No `0`-Force `sustainIfNotStunned` Continuous Boosts:** Free, self-sustaining auras turn setup archetypes into zero-upkeep permanent stat/lockdown engines and create repetitive **Sustain** prompt fatigue. Any `sustainIfNotStunned` Continuous Boost must either cost `>= 1` **Force** or drop free **Sustain**.
2. **No Normal-Dominated Boosts:** A custom card's Boost must never be strictly dominated by a shared Normal Boost (e.g., `1F [+] +2 POW` loses to `Grasp`'s `0F [+] +2 POW`; `0F [+] +1 ARM, +2 GRD` loses to `Spike`'s `0F [+] +1 ARM, +3 GRD`).
3. **Preserve Finisher Counterplay:** BlazBlue **Astral Heats** do not carry `Ignore Guard` (matching `0/9` official BB Astrals), and Mortal Kombat **Fatalities** do not carry `Ignore Armor`, keeping `Block` and Guard-based reads live at endgame thresholds.
4. **No Full Criticals on Full-Stat Street Fighter `2G/3G` Ultras:** Street Fighter **Ultra** cards already buy high stat efficiency with **Gauge**; giving full `+2 POW + Ignore Guard/Armor` **Critical** riders to both `2G/3G` Ultras breaks SF Gauge-to-damage curves.
5. **Explicit Reveal-Locked Range vs. Live Range:** Character `attackStatMods` passives default to **Reveal-Locked Range** (`"When you initiate at Range X"`, evaluated once at Reveal). Only passives explicitly representing `"While at Range X"` / close-into-range conditions opt into **Live Range** re-evaluation after `Before:` movement via `attackStatModsDynamicRange: true`.

## Considered Options
- **Fix outliers ad hoc without shared guardrails:** Rejected because the 2026-12-26 audit showed identical power-creep patterns (`2.4×` official keyword stack, `2.3×` official Ultra Guard, `0F` Sustain spam, dominated Boosts, and cloned MK suites) repeating across independently authored waves.
- **Impose rigid stat caps identical to official fighters:** Rejected because **Custom Fighters** include intentionally diverse archetypes (including `1.0★` Golden Axe beginner fighters that lack season mechanics like **Critical**, **Cancel**, or **Overdrive** and rely on cleaner base stats).

## Consequences
- F.A.N.G's grandfather exemption for a `34`-card deck in `ADR-0018` is retired; all **Custom Fighters** now adhere strictly to a `30`-card main deck.
- Future custom fighter reviews check these five guardrails alongside `scripts/validate-card-schema.mjs` and the `ADR-0019` **Balance Gauntlet** gate.
- `attackStatModsDynamicRange` is recognized in both `scripts/validate-card-schema.mjs` and the **Rules Oracle** / **Strike Preview**.
