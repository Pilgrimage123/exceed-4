# Fighter Ready-to-Play Certification Registry

**Last Updated:** 2027-01-01  
**Source of Truth:** [`../game/certification-manifest.json`](../game/certification-manifest.json) (validated by `node scripts/validate-certification-manifest.mjs` and `tests/certification-manifest.test.ts`)  
**Current Calibration Epoch:** `gauntlet14-v1`  
**Roster Coverage:** **`18 / 94`** certified (**`0` Gold** · **`14` Vetted** · **`4` Playable** · `76` Unverified)  
**Balance Status Breakdown:** **`3` `balanced`** · **`4` `screened`** · **`3` `watchlist`** · **`8` `stale`** · `76` `unscreened`  
**Companion Docs:** [`./adr/0028-fighter-readiness-certification-and-balance-status.md`](./adr/0028-fighter-readiness-certification-and-balance-status.md) · [`../GLOSSARY.md`](../GLOSSARY.md) · [`./gauntlet14-recalibration-status.md`](./gauntlet14-recalibration-status.md) · [`./golden-axe-audit-experience-and-certification.md`](./golden-axe-audit-experience-and-certification.md) · [`./fighter-audit-experience-and-methodology.md`](./fighter-audit-experience-and-methodology.md) · [`./custom-fighter-wr-watchlist.md`](./custom-fighter-wr-watchlist.md)

> This registry mirrors the checked-in **Certification Manifest** (`game/certification-manifest.json`). Update the manifest first and run `npm.cmd run validate:certification` whenever promoting a fighter or re-running the **Balance Gauntlet**.

---

## 1. Fighter Readiness Tier Ladder (Monotonic)

Each **Fighter Readiness Tier** strictly subsumes the previous one and measures cross-layer rules, AI, localization, and presentation readiness independently of official fighter win-rate outliers (see [ADR-0028](./adr/0028-fighter-readiness-certification-and-balance-status.md)).

| Level | Fighter Readiness Tier | Criteria |
| :---: | :--- | :--- |
| **0** | **`Unverified`** | In-repo and passes build/schema, but not yet certified Ready-to-Play. |
| **1** | **`Playable`** *(Ready-to-Play)* | Full 6-layer parity (`0` 72-position & Boost-in-Play reachability mismatches, **Strike Preview** damage parity, **Information Set** hygiene, schema + DSL green); declarative **Modern Planner** checks (`0` illegal fallbacks, `0` draws, hot-path budgets green); `approved` **Fighter Portrait** in `assets/portraits/manifest.json`; complete EN/CS **Locale Overlay**. |
| **2** | **`Vetted`** | Everything in **`Playable`**, plus two-pass self-play & opponent-counterplay audit (**Hostile Boost** ownership, reactive counterplay, modal/turn-end/UI/Worker seams) and high-sample `Modern Champion` stability (`rollouts >= 64`, `n >= 72`, `0` illegal fallbacks, draw rate `<= 5%`). |
| **3** | **`Gold`** *(Future)* | Everything in **`Vetted`**, plus full **Standee** choreography sign-off (**Action Frames**, **Breakout Frames**, **Standee Sockets**, **VFX Escalation Law** in **Standee Lab**), live browser EN/CS spot-check, and `0` genuine `// DEFERRED:` clauses (excluding §4 external source-conflict notes). |

---

## 2. Balance Status (Orthogonal, Epoch-Stamped)

| Balance Status | Criteria | Official Fighters | Custom Fighters |
| :--- | :--- | :--- | :--- |
| **`unscreened`** | No valid **Balance Gauntlet** run recorded on the current **Calibration Epoch**. | Allowed at any tier | Blocked from `Playable+` |
| **`screened`** | `n >= 24`, `rollouts >= 16`, `40%–60%` WR, `0` illegal fallbacks, `0` draws. | Informational | Required (or `balanced`) for `Playable` |
| **`balanced`** | `n >= 72`, `rollouts >= 64`, `40%–60%` WR, `0` illegal fallbacks, draw rate `<= 5%`, no unaddressed `0–N` blowouts. | Informational | Required for `Vetted` / `Gold` |
| **`watchlist`** | Measured outside `40%–60%` WR, or **Matchup Polarization** `>= 50 pp` / seat skew `>= 25 pp` at `n >= 72`. | Never blocks Readiness Tier | Tuning trigger; blocks `Playable+` |
| **`stale`** | Previously measured, but invalidated by a `kitHash` change (`native/generated/card-dsl.json`) or **Calibration Epoch** bump. | Never blocks Readiness Tier | Flags warning until re-run |

**Deferral Ceiling:** Genuine documented `// DEFERRED:` clauses (uncredited in the **Modern Planner**) are permitted up to `Vetted` when explicitly listed in `deferredClauses` inside the **Certification Manifest**; `Gold` requires `deferredClauses.length === 0`.

---

## 3. `Vetted` — Level 2 (`14` Fighters — Official Balance Gauntlet Core)

Evidence: two-pass **Balance Gauntlet** audit ([`fighter-audit-experience-and-methodology.md`](./fighter-audit-experience-and-methodology.md) §6, [`fighter-ai-audit-playbook.md`](./fighter-ai-audit-playbook.md) §§8–9) and Stage 2 `546`-game round-robin (`runs=3, rollouts=64, n=78/fighter`, **`0` illegal fallbacks**, **`0` draws**, [`gauntlet14-recalibration-status.md`](./gauntlet14-recalibration-status.md) §1.11).

| Fighter (`key`) | Fighter Archetype | Season | Stage 2 Record (`n=78`) | Stage 2 WR | Avg Life Diff | Balance Status | Readiness Tier | Note |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Ragna** (`ragna`) | `footsies` | BB | `32–46–0` | `41.0%` | `-0.97` | `stale` | **`Vetted` ✅** | Dead Spike interactive Close/Push; awaiting re-run |
| **Ramlethal** (`ramlethal`) | `footsies` | GGST | `38–40–0` | `48.7%` | `+0.14` | `stale` | **`Vetted` ✅** | Erarlumo interactive hand-to-Gauge; awaiting re-run |
| **Zangief** (`zangief`) | `grappler` | SF | `46–32–0` | `59.0%` | `+2.99` | `balanced` | **`Vetted` ✅** | In-band |
| **Axl Low** (`axl`) | `zoner` | GGST | `35–43–0` | `44.9%` | `-1.87` | `balanced` | **`Vetted` ✅** | In-band |
| **Guile** (`guile`) | `zoner` | SF | `35–43–0` | `44.9%` | `-2.42` | `balanced` | **`Vetted` ✅** | In-band |
| **Millia Rage** (`millia`) | `mixup` | GGST | `37–41–0` | `47.4%` | `-1.04` | `stale` | **`Vetted` ✅** | Swing Braid optional Pull 1; awaiting re-run |
| **Baiken** (`baiken`) | `counter` | GGST | `39–39–0` | `50.0%` | `-0.27` | `stale` | **`Vetted` ✅** | Kabari Pull 3 + interactive hitChoice (§4); awaiting re-run |
| **Akuma** (`akuma`) | `rushdown` | SF | `31–47–0` | `39.7%` | `-3.51` | `watchlist` | **`Vetted` ✅** | Borderline (`-0.2g` below `40%`) |
| **May** (`may`) | `rushdown` | GGST | `51–27–0` | `65.4%` | `+3.12` | `watchlist` | **`Vetted` ✅** | High outlier |
| **Bang Shishigami** (`bang`) | `mixup` | BB | `51–27–0` | `65.4%` | `+2.76` | `stale` | **`Vetted` ✅** | `exceedCost` 3→4 (§4); awaiting re-run |
| **Hakumen** (`hakumen`) | `counter` | BB | `47–31–0` | `60.3%` | `+4.10` | `watchlist` | **`Vetted` ✅** | Borderline (`+0.2g` above `60%`) |
| **Iron Tager** (`tager`) | `grappler` | BB | `25–53–0` | `32.1%` | `-4.47` | `stale` | **`Vetted` ✅** | Post-Stage-2 AI fix: `50.0%` (`13–13`) in 26-gm paired re-test; awaiting full re-run |
| **Platinum** (`platinum`) | `setup` | BB | `25–53–0` | `32.1%` | `-3.59` | `stale` | **`Vetted` ✅** | Post-Stage-2 outlier fix probe: `2–0` vs `faust`; awaiting full re-run |
| **Faust** (`faust`) | `setup` | GGST | `54–24–0` | `69.2%` | `+5.05` | `stale` | **`Vetted` ✅** | High outlier + post-Stage-2 `discard_opp_boost` fix; awaiting full re-run |

---

## 4. `Playable` — Level 1 (`4` Fighters — Golden Axe Custom Quartet)

Evidence: full 6-layer audit, **Hostile Boost** ownership parity, `effectiveStats.oppMovementImmune` **Strike Preview** fix, declarative **Modern Planner** updates, Gilius **Option A** tune, and `n=24`/fighter **Balance Gauntlet** screen (`runs=1/seat, rollouts=16`, **`0` illegal fallbacks**, **`0` draws**, [`golden-axe-audit-experience-and-certification.md`](./golden-axe-audit-experience-and-certification.md)).

| Fighter (`key`) | Fighter Archetype | Season | Screen Record (`n=24`) | Screen WR | P1 / P2 WR | Avg Life Diff | Balance Status | Readiness Tier |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Ax Battler** (`axbattler`) | `footsies` | GA | `10–14–0` | **`41.7%`** | `25.0% / 58.3%` | `-2.25` | `screened` | **`Playable` ✅** |
| **Tyris Flare** (`tyris`) | `setup` | GA | `12–12–0` | **`50.0%`** | `41.7% / 58.3%` | `+2.04` | `screened` | **`Playable` ✅** |
| **Gilius Thunderhead** (`gilius`) | `counter` | GA | `13–11–0` | **`54.2%`** | `58.3% / 50.0%` | `+0.21` | `screened` | **`Playable` ✅** |
| **Death Adder** (`deathadder`) | `grappler` | GA | `14–10–0` | **`58.3%`** | `41.7% / 75.0%` | `+1.46` | `screened` | **`Playable` ✅** |

---

## 5. Next Certification Queue (`76` `Unverified`)

- **Immediate (already deeply audited):** `goro` (frozen `52.8%`), Recent Wave 1 Custom 6 (`gouken`, `kenshi`, `kitana`, `mai`, `urien`, `rachel`).
- **Next clean Core Rules waves:** Streets of Rage Core 5 (`axel`, `blaze`, `adam`, `maxthunder`, `skate`), Final Fight Core 5 (`haggar`, `cody`, `guy`, `maki`, `poison`).
- **Follow-up waves:** Remaining Custom MK (`9`), Custom SF (`12`), Official Non-Gauntlet Core (`ryu`, `ken`, `chunli`, `cammy`, `sol`, `ky`, `potemkin`, etc.), and SoR/FF bosses & allies.
