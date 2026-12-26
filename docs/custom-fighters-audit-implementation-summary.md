# Custom Fighters Fun, Tactical Logic & Balance Pass — Implementation Summary

**Date:** 2026-12-26
**Scope:** All 32 Custom Fighters (`isCustom: true`)
**Related docs:** [Audit report](./custom-fighters-fun-tactical-balance-audit.md) · [ADR-0020](./adr/0020-custom-fighter-power-budget-and-counterplay-guardrails.md) · [WR watchlist](./custom-fighter-wr-watchlist.md)

## Process

1. **Grilling session** settled scope: all 32 customs, audit-first, no live Balance Gauntlet runs (skipped by user), fun criteria A–E, kit design separated from Enemy CPU piloting, Tier 1–2 fixes by default.
2. **Audit:** 4 parallel read-only research subagents (SF classic, SF/BB/GG, MK, BB/Golden Axe) plus a stat/keyword budget comparison against 41 Official and 12 Gauntlet fighters and a Modern Planner boost-valuation sweep.
3. **Implementation:** all four approved bundles (docs, P0 bugs and AI, Tier A/B balance, Tier C polish).

## Key Audit Findings

- Custom Ultras: cheaper, ~2.3× Official Guard.
- Keyword stack (Ignore Armor/Guard/Stun Immunity): ~2.4× Official.
- Free (0F) `sustainIfNotStunned` boosts widespread; some boosts strictly dominated by shared Normals.
- BB Astrals with Ignore Guard and MK Fatalities with Ignore Armor eroded counterplay.
- Full Criticals on `gouken`/`urien` 2G/3G Ultras.

## Changes

### Docs
- Added audit report, **ADR-0020** (five custom-fighter guardrails), and GLOSSARY terms **Reveal-Locked Range** / **Live Range**.
- Retired F.A.N.G's 34-card exemption in ADR-0018; updated WR watchlist and CHANGELOG.

### P0 Bugs (Rules / UI / Preview)
- **Rashid:** human `Prepare` crash removed (`ui.js`); `Block` no longer prompts `wind_enhanced_choice`; `Spinning Mixer` widened to Range 1–2.
- **Birdie:** Exceed "Pull up to 2" prompt wired (`exceed_pull_choice`, `pickExceedPull`).
- **Mai:** Exceed hit hook now checks range at hit time (`ctx.hitRange`) in engine and preview.
- **Range semantics:** post-`Before:` stat refresh gated on `attackStatModsDynamicRange` (`rose`, `birdie`, `kenshi`, `deathadder`, `potemkin`); initiation-range passives stay Reveal-Locked.
- No-op prompts removed: Scorpion pull on `Block`/immune, Kitana at back wall, E. Honda wall-pinned push, F.A.N.G Critical prompt with no Criticals; F.A.N.G `Ryobenda` poison limited to Range ≤ 3.
- Preview badges for Ax Battler Push-draw and Gilius `wasHit` bonus.

### Modern Planner AI
- Fixed zero-value boosts: `scorpion_hellport`, `juri_shikusen`, `juri_kaisen_dankairaku`, `baraka_tarkatan_rush` (added opponent Life Loss tracking).
- Fixed `balrog_dash_low` double-counted Close, inverted retreat-boost distance polarity, Ibuki Kunai/Horokudama valuation, Rashid `Skyhigh`/`Wind Draft`/`Altair`, Johnny Cage Face-Up reach, Sub-Zero boost counterplay, `kimberly`/`laura` on-hit boosts, Mai/Rachel Overdrive scoring, and IS-MCTS rollout stat mods.
- Removed hardcoded `scorpion_hellport` key branch.

### Balance and Fun (`game/cards.js`)
- **Tier A:** `urien`, `gouken`, `rachel` (removed Ultra Criticals/free sustains, raised costs, trimmed stats, higher Exceed cost); `kitana`, `kenshi` (nerfed speed/armor/immunity, Fatality `Ignore Armor` removed); `sonya`, `tyris`, `rashid` (buffs and range/self-whiff fixes); `fang` (30-card deck, 4 Criticals, Exceed cost 3).
- **Tier B:** `mai`, `scorpion`, `baraka`, `ibuki`, `makoto`, `raiden`, `liukang`, `rose`, `kimberly`, `deathadder`.
- **Tier C:** `birdie`, `dhalsim`, `subzero`, `johnnycage`, `slayer`, `laura`, `axbattler`, `gilius`, `balrog`, `juri`, `ehonda`.
- **Frozen:** `goro` (certified 52.8%); `blanka` stats unchanged.
- Normal splits updated for Dhalsim, F.A.N.G, Makoto, Baraka, Birdie, Rachel, Slayer.

### Schema, Locale, DSL
- Validator allows `attackStatModsDynamicRange`; F.A.N.G grandfathering removed.
- Czech overlay synced for F.A.N.G; card DSL regenerated (73 fighters).

### Tests
- Updated assertions across ~15 fighter suites; added a 2026-12-26 regression test in `tests/custom-fighters-audit.test.ts` (Rashid, Birdie wiring, Mai hit range, Range flags, zero-value boosts, F.A.N.G deck).

## Verification

| Check | Result |
| :--- | :--- |
| `validate-card-schema.mjs` | 0 errors |
| `native:export-roster` | 73 fighters |
| Strict worker `tsc`, `lint`, `build` | 0 errors |
| `calibration` and `layer2-strike` (standalone) | pass |
| Touched fighter/core suites (20 + regression) | pass |

**Not run:** full `npm test` after the final edits, and Balance Gauntlet benchmarks.
**Known unrelated failure:** `tests/gauntlet-ai-audit.test.ts:675` (`parseBeforeMoveSpec` for Taokaka Trick Edge), pre-existing.

## Next Step

Run `npm run ai:benchmark -- --mode=balance --runs=5 --rollouts=64` on Tier A fighters first (`urien`, `gouken`, `rachel`, `kitana`, `kenshi`, `sonya`, `tyris`, `rashid`, `fang`), then Tier B/C.
