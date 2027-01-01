# Fighter Ready-to-Play Certification Registry

**Last Updated:** 2026-12-31  
**Roster Coverage:** **`18 / 94`** fighters certified (**`14` Level 2** · **`4` Level 1** · `76` uncertified)  
**Companion Docs:** [`./gauntlet14-recalibration-status.md`](./gauntlet14-recalibration-status.md) · [`./golden-axe-audit-experience-and-certification.md`](./golden-axe-audit-experience-and-certification.md) · [`./fighter-audit-experience-and-methodology.md`](./fighter-audit-experience-and-methodology.md) · [`./custom-fighter-wr-watchlist.md`](./custom-fighter-wr-watchlist.md)

---

## 1. Certification Ladder

| Tier | Name | Criteria |
| :---: | :--- | :--- |
| **Level 1** | **Ready-to-Play (Screened)** | 6-layer mechanics/**Strike Preview**/i18n parity (`0` reachability/damage mismatches, schema + DSL + EN/CS **Locale Overlay** green); declarative **Modern Planner** checks (`0` illegal fallbacks, `0` draws, `< 2 µs` / `< 5 µs` hot-path budgets); `n >= 24` **Balance Gauntlet** screen (`runs=1/seat, rollouts=16`) within `40%–60%` WR. |
| **Level 2** | **Ready-to-Play (Gauntlet-Vetted)** | Everything in **Level 1**, plus two-pass self-play & opponent-counterplay audit (72-position + Boost-in-Play parity, Round 2 counterplay/UI/Worker seam fixes) and high-sample (`546`-game `runs=3, rollouts=64` round-robin, `n = 78` games/fighter) `Modern Champion` verification with `0` illegal fallbacks and `0` draws. _(Note: individual fighter Level 2 readiness is distinct from full 14-pool **Balance Gauntlet** `CERTIFIED: YES` convergence.)_ |
| **Level 3** | **Gold / Full Certification** *(Future)* | Everything in **Level 2**, plus `CERTIFIED: YES` gauntlet balance convergence (zero blowouts, all fighters & **Fighter Archetypes** in-band at `rollouts=64`), live browser EN/CS spot-check, and visual/standee choreography sign-off. |

---

## 2. Level 2 — Ready-to-Play Certified (`14` Fighters — Balance Gauntlet Official Core)

Evidence: two-pass **Balance Gauntlet** audit ([`fighter-audit-experience-and-methodology.md`](./fighter-audit-experience-and-methodology.md) §6, [`fighter-ai-audit-playbook.md`](./fighter-ai-audit-playbook.md) §§8–9) and Stage 2 `546`-game round-robin (`runs=3, rollouts=64, n=78/fighter`, **`0` illegal fallbacks**, **`0` draws**, [`gauntlet14-recalibration-status.md`](./gauntlet14-recalibration-status.md) §1.11).

| Fighter (`key`) | Fighter Archetype | Season | Stage 2 Record (`n=78`) | Stage 2 WR | Avg Life Diff | Post-Stage-2 Update | Certification |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- | :---: |
| **Ragna** (`ragna`) | `footsies` | BB | `32–46–0` | `41.0%` | `-0.97` | In-band | **Level 2 ✅** |
| **Ramlethal** (`ramlethal`) | `footsies` | GGST | `38–40–0` | `48.7%` | `+0.14` | In-band | **Level 2 ✅** |
| **Akuma** (`akuma`) | `rushdown` | SF | `31–47–0` | `39.7%` | `-3.51` | Borderline (`-0.2g` below `40%`) | **Level 2 ✅** |
| **May** (`may`) | `rushdown` | GGST | `51–27–0` | `65.4%` | `+3.12` | High outlier (Level 3 watch) | **Level 2 ✅** |
| **Iron Tager** (`tager`) | `grappler` | BB | `25–53–0` | `32.1%` | `-4.47` | Pass-2 AI fix: **`50.0%` (`13–13`)** in 26-gm paired re-test | **Level 2 ✅** |
| **Zangief** (`zangief`) | `grappler` | SF | `46–32–0` | `59.0%` | `+2.99` | In-band | **Level 2 ✅** |
| **Axl Low** (`axl`) | `zoner` | GGST | `35–43–0` | `44.9%` | `-1.87` | In-band | **Level 2 ✅** |
| **Guile** (`guile`) | `zoner` | SF | `35–43–0` | `44.9%` | `-2.42` | In-band | **Level 2 ✅** |
| **Bang Shishigami** (`bang`) | `mixup` | BB | `51–27–0` | `65.4%` | `+2.76` | High outlier (Level 3 watch) | **Level 2 ✅** |
| **Millia Rage** (`millia`) | `mixup` | GGST | `37–41–0` | `47.4%` | `-1.04` | In-band | **Level 2 ✅** |
| **Hakumen** (`hakumen`) | `counter` | BB | `47–31–0` | `60.3%` | `+4.10` | Borderline (`+0.2g` above `60%`) | **Level 2 ✅** |
| **Baiken** (`baiken`) | `counter` | GGST | `39–39–0` | `50.0%` | `-0.27` | In-band (exact center) | **Level 2 ✅** |
| **Platinum** (`platinum`) | `setup` | BB | `25–53–0` | `32.1%` | `-3.59` | Stage 2 outlier fix probe: `2–0` vs `faust` | **Level 2 ✅** |
| **Faust** (`faust`) | `setup` | GGST | `54–24–0` | `69.2%` | `+5.05` | High outlier + `discard_opp_boost` fixed (Level 3 watch) | **Level 2 ✅** |

---

## 3. Level 1 — Ready-to-Play Certified (`4` Fighters — Golden Axe Quartet)

Evidence: full 6-layer audit, **Hostile Boost** ownership parity, `effectiveStats.oppMovementImmune` **Strike Preview** fix, declarative **Modern Planner** updates, Gilius **Option A** tune, and `n=24`/fighter **Balance Gauntlet** screen (`runs=1/seat, rollouts=16`, **`0` illegal fallbacks**, **`0` draws**, [`golden-axe-audit-experience-and-certification.md`](./golden-axe-audit-experience-and-certification.md)).

| Fighter (`key`) | Fighter Archetype | Season | Screen Record (`n=24`) | Screen WR | P1 / P2 WR | Avg Life Diff | Certification |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Ax Battler** (`axbattler`) | `footsies` | GA | `10–14–0` | **`41.7%`** | `25.0% / 58.3%` | `-2.25` | **Level 1 ✅** |
| **Tyris Flare** (`tyris`) | `setup` | GA | `12–12–0` | **`50.0%`** | `41.7% / 58.3%` | `+2.04` | **Level 1 ✅** |
| **Gilius Thunderhead** (`gilius`) | `counter` | GA | `13–11–0` | **`54.2%`** | `58.3% / 50.0%` | `+0.21` | **Level 1 ✅** |
| **Death Adder** (`deathadder`) | `grappler` | GA | `14–10–0` | **`58.3%`** | `41.7% / 75.0%` | `+1.46` | **Level 1 ✅** |

---

## 4. Next Certification Queue (`76` Uncertified)

- **Immediate (already deeply audited):** `goro` (frozen `52.8%`), Recent Wave 1 Custom 6 (`gouken`, `kenshi`, `kitana`, `mai`, `urien`, `rachel`).
- **Next clean Core Rules waves:** Streets of Rage Core 5 (`axel`, `blaze`, `adam`, `maxthunder`, `skate`), Final Fight Core 5 (`haggar`, `cody`, `guy`, `maki`, `poison`).
- **Follow-up waves:** Remaining Custom MK (`9`), Custom SF (`12`), Official Non-Gauntlet Core (`ryu`, `ken`, `chunli`, `cammy`, `sol`, `ky`, `potemkin`, etc.), and SoR/FF bosses & allies.
