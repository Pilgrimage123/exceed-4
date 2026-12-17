# Czech Localization Glossary (`cs`)

Authoritative English ↔ Czech terminology table for **Exceed Revival**. All UI strings, card rules, **Beginner Coach**, **Study Mode**, in-app **How to Play**, and combat log entries must use these exact Czech terms to keep terminology consistent across all 46 fighters and 352 card templates.

---

## Conventions & Tone

- **Register & Address**: Natural, idiomatic gaming Czech using informal second-person singular (*tykání*, e.g. „Vyber kartu“, „Tvůj tah“, „Chceš aktivovat Exceed?“).
- **Pluralization**: Use proper Czech 3-form pluralization (`1` / `2–4` / `5+`), e.g.:
  - `1 karta` / `2 karty` / `5 karet`
  - `1 život` / `2 životy` / `5 životů`
  - `1 pole` / `2 pole` / `5 polí`
  - `1 poškození` / `2 poškození` / `5 poškození` *(invariable)*
  - `1 bod Energie` / `2 body Energie` / `5 bodů Energie` *(or `1 Energie` / `2 Energie` / `5 Energií` in compact costs)*
- **Naming Policy**:
  - **Universal & Guilty Gear Normals (16 cards)**: Translate both attack titles (see table below) and Boost titles into Czech.
  - **Character Specials, Ultras & Astral Heats (336 cards)**: Keep original move titles (e.g. `Hadoken`, `Shoryuken`, `Sonic Boom`, `Volcanic Viper`) and all licensed/custom character proper names unchanged; translate 100% of their attack, boost, critical, and notes text, plus descriptive English Boost titles (keeping proper-noun move/form names like `Satsui no Hado`, `Dragon Install`, `V-Trigger` unchanged).
  - **Fighters & Franchises (46 fighters)**: Translate fighter archetypes, roles, playstyles, bios, innate/exceed rules, Overdrive text, and character action labels into Czech; keep franchise/series names (`Street Fighter`, `Guilty Gear Strive`, `BlazBlue`) in English.

---

## Stats

| English | Czech (`cs`) | Notes |
| --- | --- | --- |
| Range | `Dosah` | Relative distance (`1–8`) |
| Power | `Síla` | Attack power (distinct from Force = `Energie`) |
| Speed | `Rychlost` | Strike initiative |
| Armor | `Zbroj` | Damage reduction |
| Guard | `Obrana` | Stun threshold |

---

## Resources & Zones

| English | Czech (`cs`) | Notes |
| --- | --- | --- |
| Force | `Energie` | Spendable discard resource (1 for Normal/Special, 2 for Ultra) |
| Gauge | `Ukazatel` | Face-up resource zone for Ultras, Exceed, Critical, Cancel |
| Hand | `Ruka` | |
| Deck | `Balíček` | |
| Discard | `Odkládací balíček` | Compact badge: `Odhoz` where space is tight |
| Sealed | `Zapečetěné` | Removed from match |
| Overdrive | `Přetížení` | BlazBlue Exceed stack mechanic |

---

## Core Actions & States

| English | Czech (`cs`) | Notes |
| --- | --- | --- |
| Strike | `Úder` | |
| Boost | `Posílení` | |
| Exceed | `Exceed` | Signature mechanic name; verb phrase: `aktivovat Exceed` |
| Revert | `Návrat` | Flipping back to Innate side |
| Move | `Pohyb` | |
| Advance | `Postup` | Move toward opponent |
| Retreat | `Ústup` | Move away from opponent |
| Push | `Odtlačení` | Push opponent away |
| Pull | `Přitažení` | Pull opponent closer |
| Place | `Umístění` | Direct placement onto an Arena Space |
| Prepare | `Příprava` | Draw 1 action |
| Change Cards | `Výměna karet` | |
| Reshuffle | `Zamíchání balíčku` | |
| Wild Swing | `Úder naslepo` | |
| EX Strike | `EX Úder` | |

---

## Combat & Keywords

| English | Czech (`cs`) | Notes |
| --- | --- | --- |
| Stun | `Omráčení` | Adjective/state: `Omráčený` |
| Advantage | `Výhoda` | Next turn priority |
| Critical | `Kritický` | Street Fighter 1-Gauge bonus |
| Cancel | `Zrušení` | Guilty Gear Strive 1-Gauge follow-up |
| Sustain | `Udržení` | Keep Continuous Boost in play |
| Seal | `Zapečetění` | Verb: `zapečetit` |
| Continuous | `Trvalé` | Boost duration |
| Immediate | `Okamžité` | Boost duration |
| Life Loss | `Ztráta života` | Non-attack life reduction |
| Arena Space | `Pole arény` | |

---

## Card Timing Prefixes

| English | Czech (`cs`) |
| --- | --- |
| `Before:` | `Před:` |
| `Hit:` | `Zásah:` |
| `After:` | `Po:` |
| `Now:` | `Ihned:` |
| `Cleanup:` | `Úklid:` |
| `Critical:` | `Kritický:` |

---

## Difficulty Tiers

| English | Czech (`cs`) |
| --- | --- |
| Student | `Žák` |
| Warrior | `Bojovník` |
| Champion | `Šampion` |

---

## Universal & Guilty Gear Normals (by `Card Key`)

| `Card Key` | English | Czech (`cs`) | Set |
| --- | --- | --- | --- |
| `assault` | Assault | `Výpad` | Universal |
| `block` | Block | `Blok` | Universal |
| `cross` | Cross | `Kříž` | Universal |
| `dive` | Dive | `Skok` | Universal |
| `focus` | Focus | `Soustředění` | Universal |
| `grasp` | Grasp | `Chvat` | Universal |
| `spike` | Spike | `Hrot` | Universal |
| `sweep` | Sweep | `Podmet` | Universal |
| `gg_block` | Block | `Blok` | Guilty Gear |
| `gg_cross` | Cross | `Kříž` | Guilty Gear |
| `gg_dive` | Dive | `Skok` | Guilty Gear |
| `gg_dust` | Dust | `Prach` | Guilty Gear |
| `gg_focus` | Focus | `Soustředění` | Guilty Gear |
| `gg_grasp` | Grasp | `Chvat` | Guilty Gear |
| `gg_slash` | Slash | `Sek` | Guilty Gear |
| `gg_sweep` | Sweep | `Podmet` | Guilty Gear |

---

## Compact HUD & Stat Badges

To preserve the compact horizontal gameplay stage (ADR-0007) without wrapping or clipping, tight HUD pills and stat badges use these abbreviated Czech forms while tooltips, cards, modals, and the Fight Log always use the full glossary terms above:

| English (Compact) | Czech (`cs`) Compact | Full Term | Context |
| --- | --- | --- | --- |
| `Deck` | `Balík` | `Balíček` | HUD pile badge |
| `Discard` | `Odhoz` | `Odkládací balíček` | HUD pile badge |
| `Sealed` | `Zapeč.` | `Zapečetěné` | HUD pile badge |
| `Gauge` | `Ukaz.` | `Ukazatel` | Tight HUD badge (when abbreviated) |
| `RNG` | `Dos.` | `Dosah` | Compact card/preview stat badge |
| `POW` | `Síl.` | `Síla` | Compact card/preview stat badge |
| `SPD` | `Rych.` | `Rychlost` | Compact card/preview stat badge |
| `ARM` | `Zbr.` | `Zbroj` | Compact card/preview stat badge |
| `GRD` | `Obr.` | `Obrana` | Compact card/preview stat badge |
