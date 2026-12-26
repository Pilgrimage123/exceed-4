# Calibrated 12-Fighter Official Balance Gauntlet

## Status
accepted

We adopted a calibrated 12-fighter **Balance Gauntlet** (`ragna`, `akuma`, `ken`, `ino`, `may`, `tager`, `axl`, `guile`, `bang`, `millia`, `ramlethal`, `hakumen`) in `scripts/benchmark-ai.mjs` to serve as the fixed opponent pool for `--mode=balance`, certified via `--mode=gauntlet-rr` (`396` full-budget `Champion` games after AI refinements: `40.9%â€“59.1%` win rates, `0` illegal fallbacks, `0` draws).

## Considered Options
- **Keep the uncalibrated 12-fighter `BALANCE_GAUNTLET`:** Rejected because it had lopsided season representation (`5` SF, `6` GGST, `1` BB) and had never been self-tested for mutual balance.
- **Tune official card stats to force fighters into `[40%, 60%]`:** Rejected to preserve fidelity to published Exceed sets; outliers are addressed only via generic **Enemy CPU** fixes in `src/ai/` or swapped for better-balanced official peers in the same archetype.
- **Include Custom Fighters or `cviper`:** Rejected so homebrew fighters are never measured circularly against each other and known-underpowered outliers (`cviper`) do not skew the baseline.

## Consequences
- **Balance Gauntlet** membership requires: (1) official published fighters only (no **Custom Fighters**, no `cviper`), (2) `6` archetypes × `2` representatives (`All-Rounder / Footsies`, `Rushdown`, `Grappler / Armored Brawler`, `Zoner`, `Cross-Up / Mobility`, `Setup / Resource / Value`), (3) `>= 3` fighters from each season (Street Fighter, BlazBlue, Guilty Gear Strive), and (4) Stage 2 `Champion` round-robin certification (`40%–60%` win rate per fighter, `0` illegal fallbacks, `<= 5%` draws).
- **Custom Fighter Acceptance Gate (2026-12-19):** Every new custom fighter (#55+) must pass a **`120`-game Balance Gauntlet (`node scripts/benchmark-ai.mjs --mode=balance --fighters=<key> --runs=5 --rollouts=64 --out=/tmp/<key>.json`)** with **`40%–60%` win rate**, `0` illegal fallbacks, and low draws. Automated tests must assert roster invariants dynamically against `Object.keys(CHARACTERS).length` rather than hardcoding a fixed roster count.
- Any future AI overhaul or roster addition that changes **Balance Gauntlet** membership must re-run `node scripts/benchmark-ai.mjs --mode=gauntlet-rr --runs=3 --rollouts=64` and update [`docs/balance-gauntlet-calibration.md`](../balance-gauntlet-calibration.md).

### Archetype Taxonomy Reconciliation (2026-12-25)

**Fighter Archetype** (defined in [`GLOSSARY.md`](../../GLOSSARY.md)) now standardizes on the 7 canonical `PersonaStyle` values (`rushdown`, `zoner`, `mixup`, `grappler`, `footsies`, `setup`, `counter`) rather than the original 6 informal gauntlet bucket names above. Under those canonical labels, the certified 12-fighter **Balance Gauntlet** maps to `3` `rushdown` (`akuma`, `ken`, `may`), `3` `mixup` (`ino`, `bang`, `millia`), `2` `zoner` (`axl`, `guile`), `2` `footsies` (`ragna`, `ramlethal`), `1` `grappler` (`tager`), `1` `counter` (`hakumen`), and `0` `setup`.

This pool remains **intentionally frozen** to preserve comparability with historical `Champion` win-rate baselines. The `0 setup` / `3 rushdown` / `3 mixup` skew is accepted as a known limitation until the next full AI overhaul triggers a `gauntlet-rr` re-calibration, at which point all 7 **Fighter Archetypes** (including `setup`) should be represented.
