# Exceed Cards, Characters & Core Rules — Multi-Source External Audit

> ## MANDATORY AUDIT STATUS & CHANGE POLICY
>
> **Audit Completed & Vetted Batch 1 Applied (2026-12-09):** **All 41 playable fighters** (12 Season 3 *Street Fighter*, 9 Season 5 *BlazBlue*, 20 Season 7 *Guilty Gear -Strive-*), **16 Normals** (`NORMALS` S1–S5 and `GG_NORMALS` S7), **all 41 Character Innate / Exceed / Overdrive abilities**, and **core engine/UI/manual rules** (`game/engine.js`, `game/ui.js`, `HOW_TO_PLAY.md`) have been audited against multiple independent external sources. All multi-source confirmed fixes in Sections 2A and 3 have now been **implemented and regression-tested** following explicit user approval (`"go"`). All Section 4 source-conflict items remain **intentionally untouched**.
>
> **Rule 1 — User Vetting Required Before Any Further Revision:**
> **Do NOT modify `game/cards.js`, `game/engine.js`, `game/ui.js`, or `HOW_TO_PLAY.md` for card or rule changes without explicit user approval/vetting first.** Every finding is recorded for review, and Section 4 conflicts remain deferred until explicitly approved.
>
> **Rule 2 — Never Blindly Trust Any Single Source:**
> Do **NOT** blindly trust any single strategy guide, Wiki page, community spreadsheet (`EXdata`), or existing `game/cards.js` text string. Both external references and local transcriptions contain real errors (documented in Section 1). Always cross-verify every disputed card, cost, keyword, or rule against **at least two independent primary/authoritative sources** (e.g., official Level 99 previews/scans, *D/Tirankin's Exceed FAQ, Errata & Clarifications*, `Exceed Frame Data (EXdata)`, and *Excess Exceed* official guides) before proposing a fix.

---

## 1. Sources Cross-Checked & External Errors Found

| Source | Coverage | Verified Reliability Notes & Confirmed Source Errors Caught |
| :--- | :--- | :--- |
| **Exceed Frame Data (`EXdata` Google Sheet)** | All 41 local fighters, S1–S5 Normals, GG Normals, Changelog | Authoritative baseline for stats/costs, **but NOT infallible**: (1) Omitted `[+]` Continuous prefix on *Jin — Crystal Strike* (*Overhead*) and *Goldlewis — Behemoth Typhoon Spin* (*Absolute Defense*) despite Universal Errata confirming both are Continuous; (2) Used `[1]` Gauge-bracket notation instead of `{1}` Force on *Baiken*, *Giovanna* Exceed, and *I-No* character actions; (3) Omitted `[+]` on *Giovanna — Sol Nascente* (*Step Dash*) boost text (Wiki prints `Cancel 1 Continuous`); (4) Conflicts with printed previews/guides on *Bang* Exceed (`3G` vs `4G`) and *Baiken — Kabari* (`Pull 2` vs `Pull 3`). |
| **Exceed Fighting System Fandom Wiki** | Character pages, Special/Ultra tables, Boost names | Useful cross-check and Boost sub-name reference, **but contains multiple transcription errors & stale pre-errata text**: wrong *Tager — Magna Tech Wheel* Range (`3` vs official `1`), wrong *Potemkin* Exceed cost (`2G` vs `4G`), wrong *Ragna — Azure Grimoire* (`Continuous` vs Instant), wrong *Chun-Li — Kikoken* Range (`2–5` vs `3–5`), wrong *Guile — Sonic Boom* Range (`3–6` vs `3–8`), typo *Kiriarashi* vs *Kirioroshi*, and pre-errata text on *Hakumen* Exceed, *Jin — Flying Ice Strike*, *Nu-13 — Gravity Seed*, *Ramlethal — Ukemi*, and *M. Bison — Head Stomp*. |
| **D/Tirankin's *(Unofficial) Exceed FAQ, Errata & Clarifications*** | Comprehensive rules, Strike timing, S1–S7 official errata & card rulings | Primary rules authority covering Strike sequence, Stun on faster player, Wild Swing validation, empty-deck peek vs draw, hand-size check timing, and S3/S5/S7 errata (*Tager* optional move cap, *Faust — Scarecrow*, *Goldlewis — Down With the System*, *Happy Chaos — Deus Ex Machina*, S3–S5 *Dive* boost). |
| **Official `r/eXceed` Previews & *Excess Exceed* Guides (`playexceed.com`)** | S5/S7 official reveals & developer-hosted character guides | Confirms *Sol* Exceed `"When you Exceed, Strike."`, *Leo* `exceedCost: null` (`-`), *Faust — Mix Mix Mix* Continuous Boost, *Bang* Exceed `[4]` (`4G`), *Baiken — Kabari* `Pull 3`, *Tager — Magna Tech Wheel* Range `1`, and *I-No* `{1}` Force action. |
| **Repo Secondary Notes (`docs/guilty-gear-strive-strategy-guides.md`)** | Local GGST strategy summary | **Example of propagated error:** echoed `game/cards.js` mistakes verbatim (*Ky — Vapor Thrust* boost listed as `After: Advantage` instead of `Hit: Advantage`; *Faust — Mix Mix Mix* boost labeled `Inst` instead of `Continuous`). Do not treat internal docs as proof without external verification. |

---

## 2. Core Rules, Engine & UI Flow Audit (`engine.js`, `ui.js`, `HOW_TO_PLAY.md`)

### A. Confirmed Bugs & Divergences (Fixed & Regression-Tested 2026-12-09)

1. **[CRITICAL] Stun Check Skipped When the Slower Player Hits the Faster Player (`game/engine.js:2979–3012`)**
   - **What happens:** `if (whoTag === first)` wraps the entire Stun check and `stunnedPlayerId` assignment inside `resolveStrikeSteps`. When the **slower** attacker resolves second and deals `dmg > grd`, the faster player's attack already resolved so skipping their attack step is fine, **but `stunnedPlayerId` is never recorded**.
   - **Official Rule (`D/Tirankin FAQ:983–984`, `EXdata`):** A player whose Guard is broken is still **Stunned** even if they already attacked first.
   - **Impact:** Breaks every card/ability checking whether an opponent was stunned or whether you were stunned: *Millia* (Innate/Exceed), *Leo* (Innate free Exceed), *Ky — Stun Edge* boost (`After: If opponent is stunned, draw 1`), *Sol — Gun Flame* boost, *Axl — Axl Bomber* boost, *Bang — Unstoppable Palm Thrust*, *I-No — Stroke the Big Tree* boost, *Happy Chaos — Cheap Shot* boost, *M. Bison — Head Stomp*, and all `sustainIfNotStunned` / `toGaugeAfterStrike` triggers (*Vega* Mask/Claw, *Guile* Flash Explosion).

2. **Hand-Size Limit Checked After a Strike (`game/ui.js:681–694`)**
   - **What happens:** `afterStrike()` checks `if (player.hand.length > maxHand)` and forces `discard_to_seven` / `aiDiscardToSeven` immediately after a Strike finishes.
   - **Official Rule (`FAQ:794–796, 1243–1244`) & `HOW_TO_PLAY.md:25`:** *"If you Strike on your turn, you skip your draw step, so you do not check hand size."* Hand size (`7`, or `9` for *Goldlewis*) is only checked at the end of a **non-Strike** turn after the Draw Step. Cards drawn during a Strike (e.g., *Focus*, *Triple Kick*, *Megalomania*, *Chipp* Cancel, *Giovanna* action, *Platinum* cleanup) are legally kept past 7 until your next non-Strike Draw Step.

3. **`peekTopN` Triggers Automatic Reshuffle on Empty Deck (`game/engine.js:293–309`)**
   - **What happens:** `peekTopN()` (used by *Bang* Innate Action and *Axl — Sickle Storm* boost) runs the empty-deck Reshuffle logic and consumes `player.reshuffleUsed`.
   - **Official Rule (`FAQ:747`):** Automatic Reshuffle triggers **only** when drawing or setting a Wild Swing from an empty deck. Looking at the top cards of an empty deck simply causes you to **look at 0 cards** and does **not** trigger Reshuffle.

4. **GG *Dive* Boost (*Ukemi*) Restricted to Opponent Boosts (`game/engine.js:763`)**
   - **What happens:** Only targets opponent Continuous Boosts.
   - **Official Rule (`EXdata`, `Wiki`):** GGST *Ukemi* reads *"Discard a Continuous Boost [+] in play"*, allowing a player to discard their **own** Continuous Boost (relevant for *Faust — Mix Mix Mix* / *Scarecrow* / *Afro* or *Jack-O*). (S3–S5 *Dive* boost targeting Continuous Boosts only is verified accurate per `FAQ:1694`.)

5. **`HOW_TO_PLAY.md:39` Omits Paid Move Pass-Through Surcharge**
   - **What happens:** `game/engine.js:641–654` correctly charges `2 Force` (`1` base + `1` extra Force) to step past the opponent during a Move action (`FAQ:555–557, 1440`), whereas `HOW_TO_PLAY.md:39` currently states only `1 Force / space`.

### B. Verified-Correct Core Rules & Known Intentional Simplifications

- **Continuous Boost Placement Timing (`engine.js:1765–1777`):** Boost enters `boostsInPlay` *before* resolving `Now:` effects (matches S5 Errata `FAQ:562–564`) — **Verified Correct**.
- **Opening Hand, Goldlewis `+2`, & Mulligan Order (`ui.js:119–131, 586–595`):** P1 draws `5`, P2 draws `6`; Goldlewis `onStartingHand` draws `+2` **before** Mulligan; set-aside cards draw replacements before shuffling back — **Verified Correct**.
- **Illegal 0-Cost Move / Change Cards (`ui.js:948–951, 1003–1006`):** Steppers clamp minimum to `1` when legal pool/spaces exist — **Verified Correct** (`Move 0` / `Change Cards 0` disallowed).
- **`ResolveStep` Reactive Armor & `Hit` Ordering (`engine.js:2737–2867`):** `Block` Force-for-Armor triggers right before Damage; `Hit` effects resolve before Life Damage — **Verified Correct**.
- **Continuous Boost `After:` Triggers in Cleanup (`engine.js:1970–1981`):** Processed in Cleanup rather than inside faster/slower Attack `After`, avoiding premature Advantage/interleaving bugs — **Verified Reasonable**.
- **Mandatory Validation of Afforded Wild Swings (`engine.js:2143–2162`):** Official rules (`FAQ:815–816, 938–946`) allow a player who Wild Swings a Force Special or Ultra to *choose* not to validate it (invalidating into a replacement Wild Swing, e.g., to save Gauge or trigger *Leo — Stahlwirbel*). `engine.js` intentionally simplifies this to auto-validate whenever affordable.

---

## 3. Confirmed Bugs & Discrepancies in `game/cards.js` (Fixed & Regression-Tested 2026-12-09)

### A. Character & Card Logic Bugs

| Fighter / Card | Location (`game/cards.js`) | Current Codebase State | External Multi-Source Ground Truth |
| :--- | :--- | :--- | :--- |
| **Sol Badguy** *(Exceed)* | `sol` (`L5657–5666`) | `exceedText` lacks Strike clause; no `onExceed()` hook | **`EXdata` + `Wiki` + `doc_sol.txt`:** `"When you Exceed, Strike."` Missing completely. |
| **Leo Whitefang** *(Exceed Cost)* | `leo` (`L5475`) | `exceedCost: 2` (allows normal Exceed action) | **`EXdata` (`exceed [-]`) + `Wiki` + `doc_leo.txt:224,230`:** Leo **cannot take the normal Exceed action** (`exceedCost: null` / `canExceedAction: false`); can only Exceed via Innate or card effects. |
| **Iron Tager** *(Move Cap)* | `tager` (`L5185, 5204`) | `selfMoveCap()` enforces mandatory `instead move only 2` | **`EXdata` + `Wiki` + Official Errata (`FAQ:622`):** While **Exceeded**, the cap is optional: `"you may instead move only 2."` (Mandatory on Innate side.) |
| **C. Viper — *Burst Time*** *(Exoskeleton)* | `cviper` `burst_time` (`L975–978`) | Boost lacks `statMods`; `boostText` & code have `sustainIfNotStunnedCost: 1` (copied from *Vega*) | **`EXdata`:** Boost is strictly **`[+] +3ARM, +1GRD.`** — zero sustain/Cleanup clause, and `statMods: { arm: 3, grd: 1 }` is currently missing! |
| **C. Viper — *Temple Massage* & *Burning Kick*** | `cviper` (`L888–891, 936–941`) | `temple_massage` `draw(3)` and `burning_kick` `grantAdvantage` run on unconditional `hooks.hit` | **`EXdata` + `Wiki`:** Both `"Critical, Hit: ..."` effects are gated behind paying Critical (`critical.hit`), **not** base `hooks.hit` (note *Burning Kick* `-2 POW` is in `critical.hit`, leaving `Advantage` wrongly unconditional). |
| **Ky Kiske — *Vapor Thrust*** *(Holy Orders)* | `ky_vapor_thrust` (`L2615, 2620–2621`) | `boostText` prints `After: Advantage.`; `boost` has dead stub `advantageIfOpponentStunnedThisStrike: false, onHit() {}` | **`EXdata` + `Wiki`:** Boost is **`[+] +1SPD\nHit: Advantage.`** Currently grants **no Advantage at all**. |
| **Faust — *Mix Mix Mix*** *(Bomb)* | `faust_mix_mix_mix` (`L3327, 3336`) | `continuous: false` (Instant); `boostText` lacks `[+]` | **`EXdata` + `Wiki` + `doc_faust.txt`:** Boost is **Continuous (`continuous: true`, `[+]`)**, staying in play for its shared `After:` damage/discard effect. |
| **I-No — *Ultimate Fortissimo*** *(Requiem)* | `ino_ultimate_fortissimo` (`L3296`) | Uses `sustainIfNotStunnedCost: 2` (pays **Force**, requires not-stunned, runs even on whiff) | **`EXdata` + `Wiki`:** `"Hit: You may spend [2]. If you do, sustain this."` Requires **Hit** (not non-stun) and spends **2 Gauge (`[2]`)**, not Force. |
| **M. Bison — *Psycho Punisher*** | `psycho_punisher` (`L1667–1672`) | `hooks.after` auto-advances `2` on `"After: Advance 1 or 2."` | **`EXdata`:** Text is `"After: Advance 1 or 2."` (Intentional choice auto-max vs `Wiki` listing `"After: Advance 2."`). |

### B. Unimplemented Mechanics, Official Errata & `DEFERRED` Clauses

- **5 BlazBlue Specials Missing `{1}` Force Attack Cost (`engine.js:2144` only checks `type === 'ultra'`):**
  - `ragna_inferno_divider` (`L4091`), `tao_cat_spirit_one` (`L4363`), `tager_gigantic_tager_driver` (`L4487`), `tager_spark_bolt` (`L4513`), and `bang_shuriken` (`L4685`) all cost **`{1}` Force** when set as attacks (`EXdata` + `Wiki`), but currently play for free (`forceCost` unvalidated/uncharged).
- **Faust — *Scarecrow* Pre-Errata Implementation (`L3341–3343`):**
  - Uses printed pre-errata passive `If you have a Boost in play, +2 POW and -2 SPD`.
  - **Official S7 Errata (`FAQ:637–639, 1966–1968`):** Changed to **`-2 Speed and "Hit: +2 Power."`** (still grants `+2 POW` even if the Boost leaves play during Hit).
- **Goldlewis — *Down With the System* EX Rider (`L3821–3828`):**
  - Marked `DEFERRED`. Official Errata (`FAQ:640, 1973`) clarified: *"When validating this, if it is EX, it gains +4 Power and costs 2 additional Gauge."*
- **Happy Chaos — *Deus Ex Machina* Card Typing (`L3610`):**
  - Typed `type: 'special'`; Official FAQ (`L1984–1985`) explicitly clarifies *Deus Ex Machina* is **neither a Normal, Special, nor Ultra**.
- **Giovanna — Exceed Action `{1}` Force Cost (`L6022–6059`, `HANDOFF.md §6`):**
  - `Innate` Action is free, whereas `Exceed` Action costs **`{1}` Force** (`actionForceCost` is currently flat/omitted so Exceed action is free).
- **Other Explicitly Marked `DEFERRED` Clauses (Verified Accurate vs Source Text):**
  - `tager_king_of_tager` (`L4556`): Reactive `+3 ARM per Gauge when hit, after Hit effects`.
  - `gold_bt_slam` / `ino_ultimate_fortissimo` / `jacko` *Chain of Chiron*: `"After: Lose all Armor"` (Armor is already per-Strike, only affects simultaneous/slower-responder hit within the same Strike).
  - *Scaling Gauge spends*: `tager_genesic_emerald_tager_buster`, `tager_magna_tech_wheel`, `chipp` *Zansei Rouga*, `hakumen` *Guren*.
  - *Faust* shared Boost `After:` penalties (`faust_love` opponent `{2}` discard, `faust_mix_mix_mix` shared 3 damage).
  - *C. Viper* `temple_massage` (`optionalForceSpendForPow` UI yield), *Vega* *Scarlet Terror* boost (`needsAnySpaceChoice`), *Dan* Exceed bottom-deck draw, *Sol — Bandit Bringer* boost direction/distance (`L752`).

### C. Text & Notation Typos (Fixed 2026-12-09)

- **`sol` — *Bandit Bringer* (`L747`):** Fixed — removed erroneous `[+]` from Instant Boost `boostText`.
- **`ryu` — *Shoryuken* Boost:** Fixed — added `[+]` prefix to Continuous Boost `boostText`.
- **`ino` (`L6068–6069`):** Fixed — updated `innateText` and `exceedText` from `[1] Action` to `{1} Action` (matching `actionForceCost: 1` Force cost).

---

## 4. Source-Conflict Items Requiring User Vetting / Physical Card Check

Do **NOT** change these without explicit user confirmation (ideally checking physical card scans):

| Item | Local `cards.js` | `EXdata` Sheet | Fandom Wiki / Other Authoritative Sources |
| :--- | :--- | :--- | :--- |
| **Bang Shishigami `exceedCost`** (`L5252`) | `3G` | `[3]` (`3G`) | **`r/eXceed` official preview + Fandom Wiki:** **`4G`** (`Exceed [4]`). |
| **Baiken — *Kabari* Hit Pull** (`L3110`) | `Pull 2 without Pulling past yourself` | `Pull 2 without Pulling past yourself` | **Fandom Wiki + *Excess Exceed* Baiken guide (`doc_baiken.txt:239`):** **`Pull 3`** (explicitly used in guide's Range 4 math). |
| **Giovanna — *Sol Nascente* (*Step Dash*)** (`L3431–3433`) | `boostText`: `Now: Draw 1.\nBefore: Close 1.`; code has `continuous: false, nowClose: 1` (closes on Boost play, not `Before:`) | `Now: Draw 1.\nBefore: Close 1.` (no `[+]`) | **Fandom Wiki:** `Cancel 1 Continuous` with `NOW: Draw 1. BEFORE: Close 1.` (Needs physical scan/sheet color check to verify whether `continuous: true` vs lingering instant trigger; current `nowClose: 1` triggers at wrong timing either way.) |
| **Card Title Spelling Minor Variants** | `Muzzle Filter` (*Noel*), `Kachofuugetsu Kai` (*Anji*), `Servant Shout` (*Jack-O*), `Flipping Axe Kick` (*Chun-Li*) | Matches `cards.js` verbatim | **Wiki / BlazBlue / GGST / FAQ:** `Muzzle Flitter`, `Kachoufuugetsu Kai`, `Servant Shoot`, `Flipping Ax Kick`. |

---

## 5. Verified-Correct Local Implementations (Rejected Wiki / `EXdata` Errors)

These items were flagged during automated diffs and **verified correct in `game/cards.js`** against independent primary sources:

| Fighter / Card | Local Value (Verified Correct) | Erroneous External Claim Rejected |
| :--- | :--- | :--- |
| **Iron Tager — *Magna Tech Wheel*** | `range: [1, 1]` | Wiki listed `Range 3` (`EXdata` + `r/eXceed` official preview confirm `1`). |
| **Potemkin `exceedCost`** | `4G` | Wiki listed `2G` (`EXdata` + *Excess Exceed* Potemkin guide confirm `4G`). |
| **Ragna — *Azure Grimoire*** (`ragna_devoured_by_darkness`) | `continuous: false` (Instant) | Wiki listed `Continuous` (`EXdata` has no `[+]`). |
| **Chun-Li — *Kikoken*** / **Guile — *Sonic Boom*** | `[3, 5]` / `[3, 8]` | Wiki listed `2–5` / `3–6` (`EXdata` confirms `3~5` / `3~8`). |
| **Nagoriyuki — *Kirioroshi*** | `Kirioroshi` | Wiki misspelled `Kiriarashi`. |
| **Jin — *Crystal Strike*** & **Goldlewis — *Absolute Defense*** (*Spin*) | `continuous: true` (`[+]`) | `EXdata` omitted `[+]`; Wiki + Universal S1–S7 Errata confirm Continuous. |
| **Hakumen, Jin (*Flying Ice Strike*), Nu-13 (*Gravity Seed*), Ramlethal (*Ukemi*), M. Bison (*Head Stomp*)** | Post-errata card text & rules | Wiki still displays older pre-errata wording. |

---

## 6. Complete Audit Sign-Off Matrix (41/41 Fighters + 16/16 Normals + Core)

| Scope | Total Checked | Status Summary | Items Flagged for User Vetting |
| :--- | :---: | :--- | :--- |
| **Normals (`NORMALS` S1–S5)** | 8 / 8 | **Clean** | Core *Dive* boost matches S3–S5 Continuous-only errata (`FAQ:1694`). |
| **Normals (`GG_NORMALS` S7)** | 8 / 8 | **Clean (1 Engine Rule Gap)** | *Dive* (*Ukemi*) in `engine.js:763` should allow targeting own Continuous Boosts. |
| **Season 3: Street Fighter** (`ryu, ken, chunli, guile, zangief, cammy, vega, mbison, akuma, dan, sagat, cviper`) | 12 / 12 | **10 Clean · 2 Flagged** | **C. Viper:** `burst_time` stats/copy-pasted text, `temple_massage` & `burning_kick` Critical gating. **M. Bison:** `psycho_punisher` choice simplification. **Ryu:** *Shoryuken* `[+]` boostText. *(Dan/Vega/Akuma documented deferred items verified accurate.)* |
| **Season 5: BlazBlue** (`ragna, jin, noel, taokaka, tager, nu13, bang, hakumen, platinum`) | 9 / 9 | **4 Clean · 5 Flagged / Schema Gap** | **All 5 `{1}` Force Specials** (`ragna`, `taokaka`, `tager` ×2, `bang`) need attack Force cost validation. **Tager:** Exceed move cap optional. **Bang:** `exceedCost` `3G` vs `4G` conflict. **Noel:** `Muzzle Filter/Flitter`. |
| **Season 7: Guilty Gear -Strive-** (`axl, sol, leo, ky, millia, potemkin, testament, zato1, may, chipp, nagoriyuki, ramlethal, anji, baiken, faust, giovanna, goldlewis, happychaos, ino, jacko`) | 20 / 20 | **11 Clean · 9 Flagged / Conflicts** | **Sol:** Missing Exceed Strike + *Bandit Bringer* `[+]` typo. **Leo:** `exceedCost: null`. **Ky:** *Vapor Thrust* `Hit: Advantage` dead stub. **Faust:** *Mix Mix Mix* Continuous + *Scarecrow* errata. **I-No:** `[1]` text + *Requiem* Gauge/Hit sustain. **Giovanna:** *Step Dash* `Before: Close 1` + Exceed `{1}`. **Baiken:** *Kabari* `Pull 2` vs `3`. **Goldlewis / Happy Chaos:** EX / non-typed errata notes. **Anji / Jack-O:** Minor spelling variants. |
| **Core Engine, UI & Manual** | Complete | **Audited (3 Bugs · 1 Doc Omission)** | **Engine:** Slower-player Stun bug (`engine.js:2979`), empty-deck `peekTopN` reshuffle (`engine.js:297`). **UI:** Post-Strike hand-limit discard (`ui.js:681`). **Manual:** `HOW_TO_PLAY.md:39` `+1` Force pass-through note. |

*(Audit baseline generated against `game/cards.js`, `game/engine.js`, `game/ui.js`, `HOW_TO_PLAY.md`, `EXdata`, `Exceed Fandom Wiki`, `D/Tirankin FAQ & Errata`, `Excess Exceed`, and `r/eXceed` official reveals.)*
