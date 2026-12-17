# Exceed Strategy Guides Compilation (Non-GGST In-Game Roster), Boost-to-Strike Mappings, Rule Audit & CPU AI Analysis

> **Reference Scope Note:** Community Exceed strategy & Boost-to-Strike reference compilation. For authoritative card stats/rules see `game/cards.js` and [cards-and-rules-external-audit.md](./cards-and-rules-external-audit.md); for active AI architecture (superseding legacy `game/ai.js` notes below) see [ADR-0014](./adr/0014-modern-js-ts-planner-on-headless-rules-oracle.md).

> **Primary Index Source:** BoardGameGeek Thread `2124941` — *Compiled List of Strategy Guides* (maintained by Tirankin) and its synced community mirror at `https://www.playexceed.com/guides/main.html` (*Excess Exceed* / BGG / Reddit guide directory).
>
> **Scope & Filtering Applied (Per User Instructions):**
> 1. **Excluded Guilty Gear -Strive- (Season 7) guides** (already documented in [`docs/guilty-gear-strive-strategy-guides.md`](./guilty-gear-strive-strategy-guides.md) and [`docs/ggst-ai-findings-and-suggestions.md`](./ggst-ai-findings-and-suggestions.md)).
> 2. **Excluded guides for characters not present in this game:** `game/cards.js` contains **41 characters total**: 20 Season 7 (*Guilty Gear -Strive-*), **12 Season 3 (*Street Fighter*)**, and **9 Season 5 (*BlazBlue*)** (0 characters from Seasons 1, 2, 4, or 6, and 0 copies of S5 Arakune, Carl Clover, Hazama, Kokonoe, Litchi, Nine, or Rachel). All guides for non-present characters were filtered out.
> 3. **Excluded YouTube channels and video guides.**
>
> **Access & Provenance Note:** Direct requests to `boardgamegeek.com` returned HTTP `403` (Cloudflare bot protection) and the BGG XML API2 returned `401 Unauthorized` without a bearer token. All Google Docs strategy guides linked from the BGG thread / `playexceed.com/guides/main.html` index were fetched directly (`200 OK`), and the Reddit text guides linked from the index were retrieved via the Internet Archive Wayback Machine (`200 OK`). For the 3 Street Fighter characters whose standalone guide links on the index were either BGG-only (`Ken`) or video-only (`Zangief`, `Sagat`), their complete Boost-to-Strike mappings, FAQ rulings, and strategic notes from *EXCEED Theory*, *Unofficial Exceed FAQ/Errata*, and cross-matchup sections of the Season 3/Season 5 guides are compiled in full.

---

## Table of Contents

1. [Master Unfamiliar Boost Name → Strike Card Reference Tables](#1-master-unfamiliar-boost-name--strike-card-reference-tables)
   - [1.1 Shared Season 1–5 Normals (`NORMALS` in `game/cards.js`)](#11-shared-season-15-normals-normals-in-gamecardsjs)
   - [1.2 Season 3 (*Street Fighter*) Character Specials & Ultras Boost → Strike Table](#12-season-3-street-fighter-character-specials--ultras-boost--strike-table)
   - [1.3 Season 5 (*BlazBlue*) Character Specials, Ultras & Astral Heats Boost → Strike Table](#13-season-5-blazblue-character-specials-ultras--astral-heats-boost--strike-table)
2. [General Exceed Strategy & System Fundamentals Guides](#2-general-exceed-strategy--system-fundamentals-guides)
   - [2.1 *EXCEED Theory* (by Doesho — synthesizing D, Jay Green, Tirankin, et al.)](#21-exceed-theory-by-doesho--synthesizing-d-jay-green-tirankin-et-al)
   - [2.2 *How to ACTUALLY get good at Exceed* (by Marco)](#22-how-to-actually-get-good-at-exceed-by-marco)
   - [2.3 *Notes on Macro: Limited Options* (by normaltowel)](#23-notes-on-macro-limited-options-by-normaltowel)
   - [2.4 *To the Neutral Meta and Beyond* (by chucklyfun)](#24-to-the-neutral-meta-and-beyond-by-chucklyfun)
   - [2.5 *Unofficial Exceed FAQ, Errata & Clarifications* (by D / Tirankin)](#25-unofficial-exceed-faq-errata--clarifications-by-d--tirankin)
3. [Season 3 (*Street Fighter*) Character Strategy Guides](#3-season-3-street-fighter-character-strategy-guides)
   - [3.1 Akuma (`akuma`) — *Excess Exceed: Akuma Guide* (RegularGearface & D)](#31-akuma-akuma--excess-exceed-akuma-guide-regulargearface--d)
   - [3.2 C. Viper (`cviper`) — *Excess Exceed: C. Viper Guide* (RegularGearface & D)](#32-c-viper-cviper--excess-exceed-c-viper-guide-regulargearface--d)
   - [3.3 Cammy (`cammy`) — *A Guide to Cammy* (Viddie) & *Excess Exceed: Cammy Guide* (RegularGearface & Viddie)](#33-cammy-cammy--a-guide-to-cammy-viddie--excess-exceed-cammy-guide-regulargearface--viddie)
   - [3.4 Chun-Li (`chunli`) — *Excess Exceed: Chun-Li Guide* (RegularGearface & Chykka)](#34-chun-li-chunli--excess-exceed-chun-li-guide-regulargearface--chykka)
   - [3.5 Dan (`dan`) — *Excess Exceed: Dan Guide* (RegularGearface & Rose)](#35-dan-dan--excess-exceed-dan-guide-regulargearface--rose)
   - [3.6 Guile (`guile`) — *Excess Exceed: Guile Guide* (RegularGearface & D) & *Is Guile OP?* (aers_blue)](#36-guile-guile--excess-exceed-guile-guide-regulargearface--d--is-guile-op-aers_blue)
   - [3.7 M. Bison (`mbison`) — *M. Bison, the King of R3* (bitcoins)](#37-m-bison-mbison--m-bison-the-king-of-r3-bitcoins)
   - [3.8 Ryu (`ryu`) — *Excess Exceed: Ryu Guide* (RegularGearface & Snake)](#38-ryu-ryu--excess-exceed-ryu-guide-regulargearface--snake)
   - [3.9 Vega (`vega`) — *Excess Exceed: Vega Guide* (RegularGearface & Blue)](#39-vega-vega--excess-exceed-vega-guide-regulargearface--blue)
   - [3.10 Ken (`ken`), Zangief (`zangief`), and Sagat (`sagat`) — Synthesized Notes from *EXCEED Theory*, *FAQ/Errata*, and Cross-Matchup Guides](#310-ken-ken-zangief-zangief-and-sagat-sagat--synthesized-notes-from-exceed-theory-faqerrata-and-cross-matchup-guides)
4. [Season 5 (*BlazBlue*) Character Strategy Guides](#4-season-5-blazblue-character-strategy-guides)
   - [4.1 Bang Shishigami (`bang`) — *Excess Exceed: Bang Guide* (RegularGearface & Blue)](#41-bang-shishigami-bang--excess-exceed-bang-guide-regulargearface--blue)
   - [4.2 Hakumen (`hakumen`) — *Excess Exceed: Hakumen Guide* (RegularGearface & Banazama)](#42-hakumen-hakumen--excess-exceed-hakumen-guide-regulargearface--banazama)
   - [4.3 Jin Kisaragi (`jin`) — *Jin Kisaragi Guide* (migohunter) & *Excess Exceed: Jin Guide* (RegularGearface, Banazama & PolterGhost)](#43-jin-kisaragi-jin--jin-kisaragi-guide-migohunter--excess-exceed-jin-guide-regulargearface-banazama--polterghost)
   - [4.4 Noel Vermillion (`noel`) — *Excess Exceed: Noel Guide* (RegularGearface & Banazama)](#44-noel-vermillion-noel--excess-exceed-noel-guide-regulargearface--banazama)
   - [4.5 ν-No. 13 / Nu-13 (`nu13`) — *Excess Exceed: Nu-13 Guide* (RegularGearface & Petersonian)](#45-ν-no-13--nu-13-nu13--excess-exceed-nu-13-guide-regulargearface--petersonian)
   - [4.6 Platinum the Trinity (`platinum`) — *Excess Exceed: Platinum Guide* (RegularGearface & ReggiesWarOnEverything)](#46-platinum-the-trinity-platinum--excess-exceed-platinum-guide-regulargearface--reggieswaroneverything)
   - [4.7 Ragna the Bloodedge (`ragna`) — *Excess Exceed: Ragna Guide* (RegularGearface & Banazama)](#47-ragna-the-bloodedge-ragna--excess-exceed-ragna-guide-regulargearface--banazama)
   - [4.8 Iron Tager (`tager`) — *Excess Exceed: Tager Guide* (RegularGearface & D)](#48-iron-tager-tager--excess-exceed-tager-guide-regulargearface--d)
   - [4.9 Taokaka (`taokaka`) — *Excess Exceed: Taokaka Guide* (RegularGearface & DarkSightBlind)](#49-taokaka-taokaka--excess-exceed-taokaka-guide-regulargearface--darksightblind)
5. [Rule & Card Implementation Audit: What the Guides Imply We Got Wrong](#5-rule--card-implementation-audit-what-the-guides-imply-we-got-wrong)
6. [CPU AI Analysis: What `game/ai.js` & Layers 1–3 Can Learn from These Guides](#6-cpu-ai-analysis-what-gameaijs--layers-13-can-learn-from-these-guides)

---

## 1. Master Unfamiliar Boost Name → Strike Card Reference Tables

In physical Exceed cards, the bottom half of every Normal, Special, and Ultra has its own **Boost Name**, whereas `game/cards.js` stores only the top-half Strike card's `name`, `key`, and `boostText`. Community strategy guides refer to Boosts almost exclusively by their Boost Names (e.g., *"play Fierce"*, *"set up Parry Exodia"*, *"Reading into Tech"*, *"Instant Hell Murder"*, *"Stylish"*, *"Burst"*).

### 1.1 Shared Season 1–5 Normals (`NORMALS` in `game/cards.js`)

Used by all 12 Season 3 (*Street Fighter*) and all 9 Season 5 (*BlazBlue*) fighters (`game/cards.js:116–205`):

| Unfamiliar Boost Name | Strike Card Name (`key`) | Force Cost & Type | Printed Boost Effect (`boostText` in `game/cards.js`) |
| :--- | :--- | :---: | :--- |
| **Fierce** | **Grasp** (`grasp`) | `{0}` Continuous `[+]` | `+2 Power.` |
| **Run** | **Cross** (`cross`) | `{0}` Instant | `Advance 3.` |
| **Backstep** | **Assault** (`assault`) | `{0}` Instant | `Retreat 2.` |
| **Tech** | **Dive** (`dive`) | `{0}` Instant | `Discard a Continuous Boost in play.` |
| **Defend** | **Spike** (`spike`) | `{0}` Continuous `[+]` | `+2 Armor, +3 Guard.` |
| **Light** | **Sweep** (`sweep`) | `{0}` Continuous `[+]` | `+2 Speed.` |
| **Reading** | **Focus** (`focus`) | `{1}` Instant | `Name a Normal Attack. Strike. The opponent must respond with a copy of the named card, or reveal a hand without it.` |
| **Parry** | **Block** (`block`) | `{0}` Instant | `Name a card. The opponent must discard a copy of that card, or reveal a hand without it.` |

---

### 1.2 Season 3 (*Street Fighter*) Character Specials & Ultras Boost → Strike Table

| Fighter (`key`) | Unfamiliar Boost Name | Strike Card Name (`key`) | Card Type | Boost Cost & Type | Boost Effect (`boostText` in `game/cards.js`) |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Akuma** (`akuma`) | **Fakeout** | **Hyakkishu** (`hyakkishu`) | Special | `{1}` Continuous `[+]`* | `[+] Now: Strike. The opponent sets their card first. After: Add this card to your Gauge.` |
| **Akuma** (`akuma`) | **Ashura Senku** | **Goshoryuken** (`goshoryuken`) | Special | `{0}` Instant | `Add this card to your Gauge or Move 1.` |
| **Akuma** (`akuma`) | **Power of Hatred** | **Zanku Hadoken** (`zanku_hadoken`) | Special | `{0}` Continuous `[+]` | `[+] +1 POW. Hit: Add this card to your Gauge.` |
| **Akuma** (`akuma`) | **Demon Illusion** | **Gohadoken** (`gohadoken`) | Special | `{0}` Instant | `Spend up to 5 life. Draw 1 card for each life spent.` |
| **Akuma** (`akuma`) | **Spite** | **Tatsumaki Zankukyaku** (`tatsumaki_zankukyaku`) | Special | `{0}` Continuous `[+]` | `[+] +1 SPD. Hit: Add this card to your Gauge.` |
| **Akuma** (`akuma`) | **Instant Hell Murder** | **Wrath of the Raging Demon** (`wrath_of_the_raging_demon`) | Ultra (`3G`) | `{0}` Continuous `[+]` | `[+] If you have 3 or more bonus POW, +3 SPD.` |
| **Akuma** (`akuma`) | **Die One Thousand Deaths!** | **Demon Armageddon** (`demon_armageddon`) | Ultra (`3G`) | `{0}` Continuous `[+]` | `[+] Double any positive POW bonuses you have.` |
| **C. Viper** (`cviper`) | **Blazing** | **Burning Kick** (`burning_kick`) | Special | `{0}` Continuous `[+]`* | `[+] +1 POW, Ignore Armor.` |
| **C. Viper** (`cviper`) | **Cheater** | **Temple Massage** (`temple_massage`) | Special | `{0}` Instant | `Play a Continuous Boost from your discard pile.` |
| **C. Viper** (`cviper`) | **Blasting** | **Seismic Hammer** (`seismic_hammer`) | Special | `{1}` Continuous `[+]`* | `[+] +1 POW, +5 GRD.` |
| **C. Viper** (`cviper`) | **Thunderous** | **Thunder Knuckle** (`thunder_knuckle`) | Special | `{0}` Continuous `[+]` | `[+] +1 SPD, +2 ARM.` |
| **C. Viper** (`cviper`) | **Stylish** | **Emergency Combination** (`emergency_combination`) | Special | `{1}` Instant | `Draw 3 cards, then put this card into your Gauge and take another action.` |
| **C. Viper** (`cviper`) | **Full Power!** | **Burning Dance** (`burning_dance`) | Ultra (`2G`) | `{1}` Continuous `[+]` | `[+] +3 POW. The opponent has +3 POW. Now: Draw a card and take another action.` |
| **C. Viper** (`cviper`) | **High Jump** | **Burst Time** (`burst_time`) | Ultra (`3G`) | `{0}` Continuous `[+]` | `[+] Now: Move up to 4.` |
| **Cammy** (`cammy`) | **Slide** | **Dive Kick** (`dive_kick`) | Special | `{0}` Continuous `[+]` | `[+] Your Normals have "Before: Advance 3." Cleanup: If you didn't use a Normal, you may sustain this card.` |
| **Cammy** (`cammy`) | **Skip** | **Cannonball** (`cannonball`) | Special | `{0}` Continuous `[+]` | `[+] +2 Speed. At the end of your next turn, add this card to your Gauge.` |
| **Cammy** (`cammy`) | **Precision** | **Razor's Edge Slicer** (`razors_edge_slicer`) | Special | `{0}` Instant | `Move 3.` |
| **Cammy** (`cammy`) | **Wall Jump** | **Cannon Spike** (`cannon_spike`) | Special | `{0}` Instant | `Retreat up to 4.` |
| **Cammy** (`cammy`) | **Ejection Kick** | **Spiral Arrow** (`spiral_arrow`) | Special | `{0}` Instant | `If the opponent is at Range 1, Push 3.` |
| **Cammy** (`cammy`) | **Acrobatics** | **CQC** (`cqc`) | Ultra (`3G`) | `{0}` Continuous `[+]` | `[+] Attacks at Range 1 don't hit you. At the end of your next turn, add this card to your Gauge.` |
| **Cammy** (`cammy`) | **Backflip** | **Gyro Drive Smasher** (`gyro_drive_smasher`) | Ultra (`2G`) | `{1}` Instant | `Retreat up to 3, then Strike.` |
| **Chun-Li** (`chunli`) | **Nimble** | **Flipping Axe Kick** (`flipping_axe_kick`) | Special | `{0}` Instant | `Advance 2 or Retreat 1. Draw 1.` |
| **Chun-Li** (`chunli`) | **Inner Strength** | **Kikoken** (`kikoken`) | Special | `{0}` Continuous `[+]` | `[+] +1 POW, +2 ARM. Now: Draw 1.` |
| **Chun-Li** (`chunli`) | **Repeating Attack** | **Lightning Legs** (`lightning_legs`) | Special | `{0}` Continuous `[+]` | `[+] Your attacks are Critical. Hit: Add a copy of "Lightning Legs" from your discard pile to your hand.` |
| **Chun-Li** (`chunli`) | **Focused Power** | **Spinning Bird Kick** (`spinning_bird_kick`) | Special | `{0}` Continuous `[+]` | `[+] +1 POW, +1 SPD.` |
| **Chun-Li** (`chunli`) | **High Kick** | **Tenshokyaku** (`tenshokyaku`) | Special | `{0}` Instant | `If the opponent is at Range 1, Push 1. Strike.` |
| **Chun-Li** (`chunli`) | **Rushing Punches** | **Hosenka** (`hosenka`) | Ultra (`3G`) | `{0}` Continuous `[+]` | `[+] +1 SPD. Now: Close 2.` |
| **Chun-Li** (`chunli`) | **Guard Crush** | **Kikousho** (`kikousho`) | Ultra (`3G`) | `{0}` Continuous `[+]` | `[+] Ignore Guard. Hit: Add this card to your Gauge.` |
| **Dan** (`dan`) | **Encouragement** | **Dankukyaku** (`dankukyaku`) | Special | `{0}` Instant | `Wild Swing 2 times, adding the drawn cards to your Gauge instead.` |
| **Dan** (`dan`) | **Overconfidence** | **Gadouken** (`gadouken`) | Special | `{0}` Continuous `[+]` | `[+] +2 POW. The opponent has +2 SPD.` |
| **Dan** (`dan`) | **Saikyo Glory** | **Koryuken** (`koryuken`) | Special | `{0}` Continuous `[+]` | `[+] Now: Strike. Cleanup: If you were not stunned, draw 3 cards and take 3 non-lethal damage.` |
| **Dan** (`dan`) | **Blind Courage** | **Saikyo Roll** (`saikyo_roll`) | Special | `{0}` Continuous `[+]` | `[+] Before: Advance 1. Now: Strike with a Wild Swing.` |
| **Dan** (`dan`) | **Hype Up!** | **Legendary Taunt** (`legendary_taunt`) | Special | `{0}` Continuous `[+]` | `[+] Your attacks are Critical. Now: Draw 2.` |
| **Dan** (`dan`) | **Saikyo Power** | **Haoh Gadouken** (`haoh_gadouken`) | Ultra (`2G`) | `{0}` Continuous `[+]` | `[+] If you have no cards in hand, +4 POW.` |
| **Dan** (`dan`) | **Signature Pose** | **Shisso Buraiken** (`shisso_buraiken`) | Ultra (`3G`) | `{0}` Continuous `[+]` | `[+] +2 SPD. Now: Discard up to 2 cards.` |
| **Guile** (`guile`) | **Rationing** | **Double Sweep Kick** (`double_sweep_kick`) | Special | `{0}` Continuous `[+]` | `[+] +1 POW. Now: Draw 1. At the end of your next turn, add this card to your Gauge.` |
| **Guile** (`guile`) | **Patience** | **Flash Kick** (`flash_kick`) | Special | `{0}` Continuous `[+]` | `[+] +2 ARM. Now: Draw 1. At the end of your next turn, add this card to your Gauge.` |
| **Guile** (`guile`) | **Precision** | **Reverse Spin Kick** (`reverse_spin_kick`) | Special | `{0}` Continuous `[+]` | `[+] +1 SPD. Now: Draw 1. At the end of your next turn, add this card to your Gauge.` |
| **Guile** (`guile`) | **Vigilance** | **Sonic Boom** (`sonic_boom`) | Special | `{0}` Continuous `[+]` | `[+] +3 GRD. Now: Draw 1. At the end of your next turn, add this card to your Gauge.` |
| **Guile** (`guile`) | **Guile High Kick** | **Spinning Back Knuckle** (`spinning_back_knuckle`) | Special | `{0}` Instant | `If the opponent is at Range 1, Push 2. Strike.` |
| **Guile** (`guile`) | **Shades of Glory** | **Flash Explosion** (`flash_explosion`) | Ultra (`3G`) | `{1}` Continuous `[+]` | `[+] Your attacks are Critical. Cleanup: If you were not stunned, you may sustain this Boost.` |
| **Guile** (`guile`) | **Tactical Retreat** | **Sonic Hurricane** (`sonic_hurricane`) | Ultra (`2G`) | `{0}` Instant | `Retreat 1. Draw 2.` |
| **Ken** (`ken`) | **Ki Charge** | **Axe Kick** (`axe_kick`) | Special | `{0}` Instant | `Add this card to your Gauge.` |
| **Ken** (`ken`) | **Overpower** | **Hadoken** (`hadoken_ken`) | Special | `{0}` Continuous `[+]` | `[+] +1 Power. Now: Strike.` |
| **Ken** (`ken`) | **Custom Combo** | **Knee Bash** (`knee_bash`) | Special | `{0}` Continuous `[+]` | `[+] Now: Draw 2. Hit: Advantage.` |
| **Ken** (`ken`) | **Burning Passion** | **Shoryuken** (`shoryuken_ken`) | Special | `{0}` Continuous `[+]` | `[+] +1 Speed. Now: Draw 1.` |
| **Ken** (`ken`) | **Quick Attack** | **Tatsumaki Senpukyaku** (`tatsumaki_ken`) | Special | `{0}` Continuous `[+]` | `[+] +1 Speed. Now: Strike.` |
| **Ken** (`ken`) | **True Master** | **Guren Senpukyaku** (`guren_senpukyaku`) | Ultra (`3G`) | `{1}` Continuous `[+]` | `[+] +2 Power, +2 Speed.` |
| **Ken** (`ken`) | **Rushdown Style** | **Shinryuken** (`shinryuken`) | Ultra (`4G`) | `{1}` Instant | `Close 3, then Strike.` |
| **M. Bison** (`mbison`) | **Bison Dollars** | **Devil Reverse** (`devil_reverse`) | Special | `{0}` Instant | `If the opponent has more cards in hand than you, draw 4 cards.` |
| **M. Bison** (`mbison`) | **Unstoppable** | **Head Stomp** (`head_stomp`) | Special | `{1}` Continuous `[+]` | `[+] Stun Immunity. Your attacks are Critical.` |
| **M. Bison** (`mbison`) | **Psycho Power** | **Psycho Crusher** (`psycho_crusher`) | Special | `{1}` Continuous `[+]` | `[+] +1 POW for each card in your Gauge (max 5).` |
| **M. Bison** (`mbison`) | **Quick Backdash** | **Sliding Kick** (`sliding_kick`) | Special | `{0}` Instant | `Retreat 2. If you are at Range 3, take another action.` |
| **M. Bison** (`mbison`) | **Shadaloo Intelligence** | **Somersault Skull Diver** (`somersault_skull_diver`) | Special | `{0}` Instant | `Name a card. Opponent must discard that card or reveal a hand with none. If a card was discarded this way, Strike.` |
| **M. Bison** (`mbison`) | **Psycho Booster** | **Nightmare Booster** (`nightmare_booster`) | Ultra (`3G`) | `{0}` Instant | `Reveal your hand. Add the top 3 cards of discard to Gauge.` |
| **M. Bison** (`mbison`) | **Bison Teleport** | **Psycho Punisher** (`psycho_punisher`) | Ultra (`3G`) | `{0}` Instant | `Move up to 5.` |
| **Ryu** (`ryu`) | **Ki Charge** | **Donkey Kick** (`donkey_kick`) | Special | `{0}` Instant | `Add this card to your Gauge.` |
| **Ryu** (`ryu`) | **Relentless** | **Hadoken** (`hadoken_ryu`) | Special | `{0}` Continuous `[+]` | `[+] +2 Power, +1 Armor.` |
| **Ryu** (`ryu`) | **Footwork** | **One Inch Punch** (`one_inch_punch`) | Special | `{0}` Instant | `Move 1, then take another action.` |
| **Ryu** (`ryu`) | **Dragon Punch** | **Shoryuken** (`shoryuken_ryu`) | Special | `{0}` Continuous `[+]` | `[+] Ignore Armor. Now: Strike. Hit: This card goes to Gauge.` |
| **Ryu** (`ryu`) | **Hurricane** | **Tatsumaki Senpukyaku** (`tatsumaki_ryu`) | Special | `{0}` Continuous `[+]` | `[+] +1 Power, +1 Speed.` |
| **Ryu** (`ryu`) | **True Master** | **Metsu Hadoken** (`metsu_hadoken`) | Ultra (`3G`) | `{1}` Continuous `[+]` | `[+] +2 Power, +2 Speed.` |
| **Ryu** (`ryu`) | **Lightning Reflexes** | **Metsu Shoryuken** (`metsu_shoryuken`) | Ultra (`4G`) | `{1}` Instant | `Move 2, then Strike.` |
| **Sagat** (`sagat`) | **Anger Charge** | **Low Step Kick** (`low_step_kick`) | Special | `{0}` Continuous `[+]` | `[+] If your next attack is "Tiger Uppercut", it has +2 POW, +2 SPD, +2 GRD, and is Critical.` |
| **Sagat** (`sagat`) | **Quick Backdash** (*Long Legs*) | **Low Tiger Shot** (`low_tiger_shot`) | Special | `{0}` Instant | `Retreat 2. If you are at Range 3, take another action.` |
| **Sagat** (`sagat`) | **Spite** | **Tiger Knee** (`tiger_knee`) | Special | `{0}` Continuous `[+]` | `[+] +1 SPD. Hit: Add this card to your Gauge.` |
| **Sagat** (`sagat`) | **Reach** | **Tiger Shot** (`tiger_shot`) | Special | `{1}` Continuous `[+]` | `[+] +0~1 RNG. Now: Strike.` |
| **Sagat** (`sagat`) | **Terrifying** | **Tiger Uppercut** (`tiger_uppercut`) | Special | `{1}` Instant | `If the opponent is at Range 1, they must discard 2 cards at random. Then, Strike.` |
| **Sagat** (`sagat`) | **Swift Destruction** | **Tiger Cannon** (`tiger_cannon`) | Ultra (`4G`) | `{1}` Continuous `[+]` | `[+] +4 SPD.` |
| **Sagat** (`sagat`) | **Massive** | **Tiger Destruction** (`tiger_destruction`) | Ultra (`2G`) | `{0}` Continuous `[+]` | `[+] +0~1 RNG, +2 ARM, +2 GRD.` |
| **Vega** (`vega`) | **Acrobatic Assault** | **Flying Barcelona** (`flying_barcelona`) | Special | `{1}` Instant | `Move to the nearest edge of the arena and Strike.` |
| **Vega** (`vega`) | **Backlash** | **Matador Turn** (`matador_turn`) | Special | `{0}` Continuous `[+]` | `[+] If you were hit this Strike, +3 POW.` |
| **Vega** (`vega`) | **Matador Blitz** | **Rolling Crystal Flash** (`rolling_crystal_flash`) | Special | `{1}` Instant | `Advance 4 and Strike.` |
| **Vega** (`vega`) | **Repel Leap** | **Scarlet Terror** (`scarlet_terror`) | Special | `{1}` Continuous `[+]` | `[+] Now: If you are at the edge of the arena, move to any space, then Strike. Apply the bonuses from your character ability to this Strike.` |
| **Vega** (`vega`) | **Sadism** | **Sky High Claw** (`sky_high_claw`) | Special | `{0}` Continuous `[+]` | `[+] Now: Draw 2. Hit: If you are at the edge of the arena, +2 POW.` |
| **Vega** (`vega`) | **Claw** | **Bloody High Claw** (`bloody_high_claw`) | Ultra (`2G`) | `{0}` Continuous `[+]` | `[+] +1 POW, +1 SPD. Cleanup: If you weren't stunned, you may spend {1} to sustain this card.` |
| **Vega** (`vega`) | **Mask** | **Splendid Claw** (`splendid_claw`) | Ultra (`2G`) | `{0}` Continuous `[+]` | `[+] +1 ARM, +2 GRD. Cleanup: If you weren't stunned, you may spend {1} to sustain this card.` |
| **Zangief** (`zangief`) | **Siberian Fortitude** | **Atomic Suplex** (`atomic_suplex`) | Special | `{1}` Continuous `[+]` | `[+] +2 Armor. Now: Close 2.` |
| **Zangief** (`zangief`) | **Reach** | **Banishing Flat** (`banishing_flat`) | Special | `{1}` Continuous `[+]` | `[+] +0~1 Range. Now: Strike.` |
| **Zangief** (`zangief`) | **Ki Charge** | **Double Lariat** (`double_lariat`) | Special | `{0}` Instant | `Add this card to your Gauge.` |
| **Zangief** (`zangief`) | **Intimidate** | **Flying Power Bomb** (`flying_power_bomb`) | Special | `{0}` Instant | `Name a Range. The opponent must discard a card that includes that Range, or reveal a hand with none.` |
| **Zangief** (`zangief`) | **Thick Skinned** | **Spinning Piledriver** (`spinning_piledriver`) | Special | `{0}` Continuous `[+]` | `[+] +2 Armor. After: If you were hit this Strike, add this card to your Gauge.` |
| **Zangief** (`zangief`) | **Jump In** | **Siberian Blizzard** (`siberian_blizzard`) | Ultra (`3G`) | `{0}` Instant | `Advance 1 and draw 3.` |
| **Zangief** (`zangief`) | **Super Armor** | **Ultimate Atomic Buster** (`ultimate_atomic_buster`) | Ultra (`4G`) | `{0}` Continuous `[+]` | `[+] +1 Power, Stun Immunity. After: If you were hit this Strike, add this card to your Gauge.` |

*\*See [Section 5](#5-rule--card-implementation-audit-what-the-guides-imply-we-got-wrong) for bugs in `game/cards.js` where `continuous: false` was accidentally set on Continuous `[+]` boosts.*

---

### 1.3 Season 5 (*BlazBlue*) Character Specials, Ultras & Astral Heats Boost → Strike Table

> **Universal Season 5 Astral Heat Boost:** Every Season 5 character has a 1-copy Astral Heat Ultra that starts outside the deck, enters the hand in place of the end-of-turn draw when taking the manual **Reshuffle** action, and has the identical `{0}` Instant Boost named **Burst**:
> - **Burst** → `Draw 2. Seal this and take another action.` (on Ragna's **Black Onslaught**, Jin's **Arctic Dungeon**, Noel's **Valkyrie Veil**, Taokaka's **Attack Meow! Pow!**, Tager's **King of Tager**, Nu-13's **Sword of Destruction**, Bang's **Ultimate Ninja Art!**, Platinum's **Shining Layered Force**, and Hakumen's **Akumetsu**).

| Fighter (`key`) | Unfamiliar Boost Name | Strike Card Name (`key`) | Card Type | Boost Cost & Type | Boost Effect (`boostText` in `game/cards.js`) |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Bang** (`bang`) | **Instant Ninpo** | **Bang-Style Shuriken** (`bang_shuriken`) | Force Special (`{1}`) | `{0}` Instant | `Discard a Continuous Boost in play and draw 1.` |
| **Bang** (`bang`) | **Chaos Fist** | **Hyper Shadowstep Strike** (`bang_hyper_shadowstep`) | Special | `{0}` Instant | `Return 2 copies of the same card from your discard pile to your hand.` |
| **Bang** (`bang`) | **Shadow Step** | **Unstoppable Palm Thrust** (`bang_palm_thrust`) | Special | `{0}` Continuous `[+]` | `[+] Ignore Armor, Ignore Guard. Now: Draw 1.` |
| **Bang** (`bang`) | **Nail Guard** | **Void Tempest Kick** (`bang_void_tempest`) | Special | `{0}` Continuous `[+]` | `[+] Before: Place a card from your hand on top of your deck. Hit: Add this to your Gauge.` |
| **Bang** (`bang`) | **Set Nail** | **Fatal Eruption** (`bang_fatal_eruption`) | Special | `{1}` Continuous `[+]` | `[+] Before: You may Advance or Retreat 2.` |
| **Bang** (`bang`) | **Fu-Rin-Ka-Zan** | **Daifunka** (`bang_daifunka`) | Ultra (`3G`) | `{1}` Continuous `[+]` | `[+] +1 POW, +1 SPD. Now: Strike.` |
| **Bang** (`bang`) | **Puppet** | **Infinite Chaos** (`bang_infinite_chaos`) | Ultra (`2G`) | `{1}` Continuous `[+]` | `[+] +1 SPD. Now: Place a card from your discard on top of your deck, then Strike with a Wild Swing.` |
| **Bang** (`bang`) | **Burst** | **Ultimate Ninja Art!** (`bang_ultimate_ninja_art`) | Astral (`4G`) | `{0}` Instant | `Draw 2. Seal this and take another action.` |
| **Hakumen** (`hakumen`) | **Hotaru** | **Enma** (`haku_enma`) | Special | `{0}` Continuous `[+]` | `[+] Attacks at Range 4~5 do not hit you. Cleanup: If the opponent is at Range 4 or 5, you may spend {1} to sustain this.` |
| **Hakumen** (`hakumen`) | **Zanku** | **Guren** (`haku_guren`) | Special | `{0}` Continuous `[+]` | `[+] Before: Spend up to [3] Gauge for +1 POW each.` |
| **Hakumen** (`hakumen`) | **Kishuu** | **Renka** (`haku_renka`) | Special | `{1}` Continuous `[+]` | `[+] +0~1 RNG. Now: Strike.` |
| **Hakumen** (`hakumen`) | **Tsubaki** | **Yanagi** (`haku_yanagi`) | Special | `{0}` Continuous `[+]` | `[+] Hit: Advance up to 1. The opponent must discard a card at random.` |
| **Hakumen** (`hakumen`) | **Agito** | **Zantetsu** (`haku_zantetsu`) | Special | `{0}` Instant | `If you are at Range 3, Close 2 and Strike.` |
| **Hakumen** (`hakumen`) | **Kokuujin Ougi: Mugen** | **Kokuujin: Shippu** (`haku_kokuujin_shippu`) | Ultra (`4G`) | `{1}` Continuous `[+]` | `[+] Stun Immunity. Before: If you were hit, +3 POW and add this to your Gauge.` |
| **Hakumen** (`hakumen`) | **Kokuujin: Resshou** | **Kokuujin: Yukikaze** (`haku_kokuujin_yukikaze`) | Ultra (`4G`) | `{0}` Continuous `[+]` | `[+] +0~1 RNG, +2 ARM, +2 GRD.` |
| **Hakumen** (`hakumen`) | **Burst** | **Akumetsu** (`haku_akumetsu`) | Astral (`8G`) | `{0}` Instant | `Draw 2. Seal this and take another action.` |
| **Jin** (`jin`) | **Overhead** | **Crystal Strike** (`jin_crystal_strike`) | Special | `{0}` Continuous `[+]`* | `[+] Ignore Armor. Now: Strike. Hit: Add this to your Gauge.` |
| **Jin** (`jin`) | **Flying Ice Strike** | **Dual Ice Strike** (`jin_dual_ice_strike`) | Special | `{1}` Continuous `[+]` | `[+] The opponent cannot move. At the end of your next turn, add this to your Gauge.` |
| **Jin** (`jin`) | **Shattering Sublimation** | **Ice Blade** (`jin_ice_blade`) | Special | `{0}` Instant | `Push 1, draw 1, take another action.` |
| **Jin** (`jin`) | **Snow Flower Storm** | **Permafrost** (`jin_permafrost`) | Special | `{0}` Continuous `[+]` | `[+] +4 GRD. Now: Draw 2.` |
| **Jin** (`jin`) | **Blade Revolver** | **Violent Ice** (`jin_violent_ice`) | Special | `{1}` Continuous `[+]` | `[+] Now: Strike. Hit: +1 POW. You may Advance or Retreat 1. Advantage.` |
| **Jin** (`jin`) | **Bitter Cold** | **Ice Fang** (`jin_ice_fang`) | Ultra (`2G`) | `{1}` Instant | `Both players draw or discard until they have 4 cards in hand.` |
| **Jin** (`jin`) | **Frost Bite** | **Moonsong** (`jin_moonsong`) | Ultra (`3G`) | `{1}` Continuous `[+]` | `[+] +2 SPD. Now: Strike.` |
| **Jin** (`jin`) | **Burst** | **Arctic Dungeon** (`jin_arctic_dungeon`) | Astral (`4G`) | `{0}` Instant | `Draw 2. Seal this and take another action.` |
| **Noel** (`noel`) | **Silencer** | **Assault Through** (`noel_assault_through`) | Special | `{0}` Instant | `Close 1 and Strike.` |
| **Noel** (`noel`) | **Flash Hider** | **Muzzle Filter** (`noel_muzzle_filter`) | Special | `{1}` Instant | `Draw 3 and Strike.` |
| **Noel** (`noel`) | **Revolver Blast** | **Optic Barrel** (`noel_optic_barrel`) | Special | `{0}` Continuous `[+]` | `[+] +1 POW. Now: Strike.` |
| **Noel** (`noel`) | **Reload** | **Spring Raid** (`noel_spring_raid`) | Special | `{0}` Continuous `[+]` | `[+] Now: Close 2. Hit: Add this to your Gauge and Advantage.` |
| **Noel** (`noel`) | **Quick Shot** | **Type One** (`noel_type_one`) | Special | `{0}` Continuous `[+]` | `[+] +1 SPD. Hit: Add this to your Gauge and Advantage.` |
| **Noel** (`noel`) | **Chain Revolver** | **Bullet Storm** (`noel_bullet_storm`) | Ultra (`3G`) | `{0}` Instant | `Look at the opponent's hand, then Strike.` |
| **Noel** (`noel`) | **Drive Charge** | **Zero-Gun: Fenrir** (`noel_zero_gun_fenrir`) | Ultra (`2G`) | `{1}` Continuous `[+]` | `[+] Now: Strike. Before: Advance 2.` |
| **Noel** (`noel`) | **Burst** | **Valkyrie Veil** (`noel_valkyrie_veil`) | Astral (`4G`) | `{0}` Instant | `Draw 2. Seal this and take another action.` |
| **Nu-13** (`nu13`) | **Weiss Wind** | **Crescent Saber** (`nu13_crescent_saber`) | Special | `{1}` Continuous `[+]` | `[+] +0~2 RNG, -1 SPD. Now: Strike.` |
| **Nu-13** (`nu13`) | **Sublimation** | **Crossener** (`nu13_crossener`) | Special | `{0}` Instant | `Retreat 2, then draw 2.` |
| **Nu-13** (`nu13`) | **Lumina** | **Sickle Storm** (`nu13_sickle_storm`) | Special | `{0}` Instant | `If the opponent is at Range 4 or more, add the top card of your deck to your Gauge and take another action.` |
| **Nu-13** (`nu13`) | **Violation** | **Spike Chaser** (`nu13_spike_chaser`) | Special | `{0}` Instant | `If the opponent is at Range 1, Push 2 and Strike.` |
| **Nu-13** (`nu13`) | **Gravity Seed** | **Sword Dance** (`nu13_sword_dance`) | Special | `{0}` Continuous `[+]` | `[+] The opponent cannot move. Cleanup: If you are at Range 3 or more, add this to your Gauge.` |
| **Nu-13** (`nu13`) | **Aria** | **Calamity Sword** (`nu13_calamity_sword`) | Ultra (`3G`) | `{2}` Instant | `Push 4 and Strike.` |
| **Nu-13** (`nu13`) | **mosaic.mode** | **Legacy Edge** (`nu13_legacy_edge`) | Ultra (`2G`) | `{2}` Instant | `Move to an edge of the arena, then Strike.` |
| **Nu-13** (`nu13`) | **Burst** | **Sword of Destruction** (`nu13_sword_of_destruction`) | Astral (`4G`) | `{0}` Instant | `Draw 2. Seal this and take another action.` |
| **Platinum** (`platinum`) | **Magical Bat** | **Air Persia** (`plat_air_persia`) | Special | `{0}` Continuous `[+]` | `[+] Before: Close 1. Hit: Push 1.` |
| **Platinum** (`platinum`) | **Magical Boomerang** | **Dream Sally** (`plat_dream_sally`) | Special | `{0}` Continuous `[+]` | `[+] +1 POW. Now: Draw 1.` |
| **Platinum** (`platinum`) | **Magical Missile** | **Happy Magicka** (`plat_happy_magicka`) | Special | `{0}` Continuous `[+]` | `[+] +2 SPD. Before: Retreat 2.` |
| **Platinum** (`platinum`) | **Magical Bomb** | **Mami Circular** (`plat_mami_circular`) | Special | `{0}` Continuous `[+]` | `[+] -1 SPD, +5 GRD.` |
| **Platinum** (`platinum`) | **Magical Hammer** | **Mystique Momo** (`plat_mystique_momo`) | Special | `{0}` Continuous `[+]` | `[+] Before: Pull 2.` |
| **Platinum** (`platinum`) | **Magical Halberd** | **Cure Dot Typhoon** (`plat_cure_dot_typhoon`) | Ultra (`2G`) | `{0}` Continuous `[+]` | `[+] +1~2 RNG, +1 SPD.` |
| **Platinum** (`platinum`) | **Magical Frying Pan** | **Miracle Jeanne** (`plat_miracle_jeanne`) | Ultra (`4G`) | `{0}` Continuous `[+]` | `[+] +2 ARM. Hit: If the opponent has 3 or more Guard, +2 POW. Otherwise, -1 POW.` |
| **Platinum** (`platinum`) | **Burst** | **Shining Layered Force** (`plat_shining_layered_force`) | Astral (`4G`) | `{0}` Instant | `Draw 2. Seal this and take another action.` |
| **Ragna** (`ragna`) | **Belial Edge** | **Blood Scythe** (`ragna_blood_scythe`) | Special | `{0}` Continuous `[+]` | `[+] +1 POW. Before: Close 1.` |
| **Ragna** (`ragna`) | **Gauntlet Hades** | **Dead Spike** (`ragna_dead_spike`) | Special | `{1}` Instant | `Close 2 and Strike.` |
| **Ragna** (`ragna`) | **Not Over Yet** | **Hell's Fang** (`ragna_hells_fang`) | Special | `{1}` Continuous `[+]` | `[+] Before: Close 1. Hit: If the opponent is at Range 1, +2 POW.` |
| **Ragna** (`ragna`) | **Ragna the Bloodedge** | **Inferno Divider** (`ragna_inferno_divider`) | Force Special (`{1}`) | `{0}` Continuous `[+]` | `[+] +2 POW, +2 GRD. Now: Take 2 non-lethal damage.` |
| **Ragna** (`ragna`) | **Soul Eater** | **Nightmare Edge** (`ragna_nightmare_edge`) | Special | `{0}` Continuous `[+]` | `[+] Now: Draw 2. Hit: Gain 2 life.` |
| **Ragna** (`ragna`) | **Blood Kain Idea** | **Carnage Scissors** (`ragna_carnage_scissors`) | Ultra (`3G`) | `{0}` Continuous `[+]` | `[+] +1 POW, +2 SPD. Now: Take 3 non-lethal damage.` |
| **Ragna** (`ragna`) | **True Azure** | **Devoured by Darkness** (`ragna_devoured_by_darkness`) | Ultra (`3G`) | `{0}` Instant | `Spend up to 2 life. For each life spent, add the top card of your deck to your Gauge. Strike.` |
| **Ragna** (`ragna`) | **Burst** | **Black Onslaught** (`ragna_black_onslaught`) | Astral (`4G`) | `{0}` Instant | `Draw 2. Seal this and take another action.` |
| **Iron Tager** (`tager`) | **Gale Force** | **Atomic Collider** (`tager_atomic_collider`) | Special | `{0}` Continuous `[+]` | `[+] Attacks at Range 3 or more do not hit you.` |
| **Iron Tager** (`tager`) | **Electromagnetism** | **Gigantic Tager Driver** (`tager_gigantic_driver`) | Force Special (`{1}`) | `{1}` Instant | `Pull 1, draw 1, take another action.` |
| **Iron Tager** (`tager`) | **Sledge Hammer** | **Incorrectly Placed** (`tager_incorrectly_placed`) | Special | `{1}` Instant | `Close 1 and Strike.` |
| **Iron Tager** (`tager`) | **Voltic Charge** | **Spark Bolt** (`tager_spark_bolt`) | Force Special (`{1}`) | `{0}` Instant | `Add the top card of your deck to your Gauge and draw 1.` |
| **Iron Tager** (`tager`) | **Collider** | **Wedge Catapult** (`tager_wedge_catapult`) | Special | `{1}` Instant | `Swap a card from your hand with a card in your Gauge. Take another action.` |
| **Iron Tager** (`tager`) | **Repulsion Field** | **Genesic Emerald Tager Buster** (`tager_genesic_emerald`) | Ultra (`0G`+X) | `{0}` Instant | `If the opponent is at Range 1, Push 4.` |
| **Iron Tager** (`tager`) | **Magnetic Shockwave** | **Magna Tech Wheel** (`tager_magna_tech_wheel`) | Ultra (`0G`+X) | `{0}` Continuous `[+]` | `[+] +1 POW. Before: Pull 1.` |
| **Iron Tager** (`tager`) | **Burst** | **King of Tager** (`tager_king_of_tager`) | Astral (`4G`) | `{0}` Instant | `Draw 2. Seal this and take another action.` |
| **Taokaka** (`taokaka`) | **Cat Jump!** | **Bowling Goes Taokaka!** (`tao_bowling`) | Special | `{0}` Instant | `Advance 5. If you Advanced past the opponent, gain 2 life.` |
| **Taokaka** (`taokaka`) | **Make Friends!** | **Cat Spirit One!** (`tao_cat_spirit_one`) | Force Special (`{1}`) | `{0}` Instant | `Place a card from your hand on top of your deck, then move to any space.` |
| **Taokaka** (`taokaka`) | **Secret Edge** | **Cat Trigger!** (`tao_cat_trigger`) | Special | `{0}` Continuous `[+]` | `[+] Before: Close 2. Hit: Draw 1.` |
| **Taokaka** (`taokaka`) | **Kitty Litter** | **Kitty Attack: Halfway!** (`tao_kitty_halfway`) | Special | `{1}` Continuous `[+]` | `[+] +1 POW, +2 SPD. Hit: Draw 1.` |
| **Taokaka** (`taokaka`) | **Cat Nap** | **Slashy-Slashy!** (`tao_slashy_slashy`) | Special | `{0}` Instant | `Look at the top 3 cards of your deck; place 1 on top of your deck and 2 into your Gauge.` |
| **Taokaka** (`taokaka`) | **Imma Beat You Up!** | **Cat Dance!** (`tao_cat_dance`) | Ultra (`2G`) | `{0}` Continuous `[+]` | `[+] Now: Strike with a Wild Swing. Hit: Advantage.` |
| **Taokaka** (`taokaka`) | **Taokaka the Meowst!** | **Hexa-Edge!** (`tao_hexa_edge`) | Ultra (`2G`) | `{1}` Continuous `[+]` | `[+] +3 POW. Now: Strike with a Wild Swing.` |
| **Taokaka** (`taokaka`) | **Burst** | **Attack Meow! Pow!** (`tao_attack_meow_pow`) | Astral (`4G`) | `{0}` Instant | `Draw 2. Seal this and take another action.` |

---

## 2. General Exceed Strategy & System Fundamentals Guides

### 2.1 *EXCEED Theory* (by Doesho — synthesizing D, Jay Green, Tirankin, et al.)

#### 2.1.1 The Speed Curve & Range Archetypes
Community theory defines a baseline **Speed Curve** across ranges. A card is evaluated by how far above or below this curve its Speed and Power sit, plus its positional or card-economy riders:

| Range | Standard Speed Curve | Canonical Normals at Range | Archetype Triangle & Meta Role |
| :---: | :---: | :--- | :--- |
| **Range 1** | **Speed 7** (fast pokes) vs. **Speed 1–2** (Armored/Guarded heavies) | **Grasp** (`SPD 7, POW 3`), **Cross** (`SPD 6, POW 3`), **Sweep** (`SPD 2, POW 6, GRD 6`), **Focus** (`SPD 1, POW 4, ARM 2, GRD 5`), **Block** (`SPD 0, ARM 2, GRD 3`) | **Fast Poke** (*Grasp*/*Cross*) beats **Mid-Speed Guardless** (*Assault*/Specials), **Mid-Speed High-POW** (*Spike*/*Dive* from R2/3 or R1 heavy Specials) beats **Slow Guarded** (*Sweep*/*Focus*), and **Slow Guarded** (*Sweep*/*Focus*) tanks **Fast Poke** (*Grasp*/*Cross*) and hits back hard. |
| **Range 2** | **Speed 5–6** | **Cross** (`SPD 6, POW 3, After: Retreat 3`), **Assault** (`SPD 5, POW 4, Before: Close 2, Hit: Advantage`), **Spike** (`SPD 3, POW 5, GRD 4, Ignore ARM/GRD`), **Sweep** (`RNG 1~3, SPD 2`), **Focus** (`RNG 1~2, SPD 1`) | The **RPS Triangle of Range 2**: **Cross** outspeeds and stuns **Assault** (`4 POW`, `0 GRD`) while retreating out of range of **Focus** (`RNG 1~2`); **Assault** (`Before: Close 2` to R1) dodges **Spike** (`RNG 2~3`) and gains `Hit: Advantage`; **Spike** (`Ignore Armor, Ignore Guard`, `5 POW`) crushes **Sweep** and **Focus** and trades/beats **Cross** (if boosted or defending). |
| **Range 3** | **Speed 4–5** | **Assault** (`Before: Close 2` → R1, `SPD 5`), **Dive** (`Before: Advance 3` → R1, `SPD 4, POW 5`), **Spike** (`RNG 2~3, SPD 3, POW 5, GRD 4`), **Sweep** (`RNG 1~3, SPD 2, POW 6, GRD 6`) | **Assault** is the king of Range 3 initiation: it outspeeds **Dive** (`SPD 5 > 4`), closes to R1 to dodge **Spike** (`RNG 2~3`), and gains Advantage on hit. **Sweep** is the premier defensive call against **Assault**/**Dive** at R3 because neither has Guard and neither can cross through to dodge at R3. |
| **Range 4+** | **Speed 3–4** (Projectiles vs. Dives) | **Dive** (`Before: Advance 3` → R1 from R4, `SPD 4, POW 5`) vs. Character Projectiles (*Hadoken*, *Sonic Boom*, *Tiger Shot*) | At Range 4, **Dive** closes 3 spaces into R1 (`SPD 4, POW 5`), dodging Range 2–6 projectiles unless the projectile is `SPD 5+` (e.g., Critical *Hadoken* at `SPD 6`, *Guren* at `SPD 5`, *Metsu Hadoken* at `SPD 5`) or has `5+ Guard` (e.g., *Low Tiger Shot* with `5 GRD`). |

#### 2.1.2 Critical Stat Breakpoints
*EXCEED Theory* codifies the exact numeric breakpoints that change strike outcomes against the shared Normal deck:
- **Power Breakpoints:**
  - **4 POW:** Stuns 0-Guard mid-speeds and breaks **Block**'s `3 GRD` only after exceeding `2 ARM` (requires `6 POW` or `Ignore Armor` + `4 POW`).
  - **5 POW:** Breaks **Spike**'s `4 GRD` (`5 > 4`). This is why **Dive** (`5 POW`) stuns **Spike** (`4 GRD`) if Dive acts first, and why `+1 POW` on a `4 POW` attack (*Assault* + *Fierce* / `+1 POW`) is a major threshold.
  - **6 POW:** Breaks **Focus**'s `5 GRD` (`6 > 5`) if ignoring Armor, or requires **8 POW** (`8 - 2 ARM = 6 > 5 GRD`) to stun **Focus** through its `2 ARM + 5 GRD`!
  - **7 POW:** Breaks **Sweep**'s `6 GRD` (`7 > 6`). Any attack reaching `7 POW` (or `5 POW` + *Fierce* `+2 POW`) stuns **Sweep** outright on faster speed!
- **Speed Breakpoints:**
  - **Speed 5 (Initiating) / Speed 4 (Defending):** Beats **Dive** (`SPD 4`).
  - **Speed 6 (Initiating) / Speed 5 (Defending):** Beats **Assault** (`SPD 5`).
  - **Speed 7 (Initiating) / Speed 6 (Defending):** Beats **Cross** (`SPD 6`).
  - **Speed 8 (Initiating) / Speed 7 (Defending):** Beats **Grasp** (`SPD 7`).
- **Guard Breakpoints:**
  - **4 GRD:** Tanks unboosted **Grasp** (`3 POW`), **Cross** (`3 POW`), and **Assault** (`4 POW`) without stunning!
  - **5 GRD:** Tanks **Dive** (`5 POW`) and 5-POW Specials.
  - **6 GRD:** Tanks 6-POW Specials and **Sweep** (`6 POW`).

#### 2.1.3 Threat of Power & Respecting Options
- **"The Threat is Stronger Than the Execution":** An Ultra or high-impact Special in hand/deck forces the opponent to play around it on every turn it *could* be set. Once both copies of a key card (e.g., *Shoryuken*, *Spike*, *Focus*, *Kokuujin: Yukikaze*) are visible in Discard/Gauge/Overdrive, the opponent is **liberated** to play greedy options (*Assault*, *Dive*, *Sweep*) with zero fear.
- **Holding the 2nd Copy:** Never casually burn the second copy of a defining defensive or anti-meta answer (e.g., *Shoryuken*, *Focus*, *Spike*, *Dive*, *Block*) as Force or a low-value Boost when the first copy is already spent, unless doing so immediately wins the game or sets up a checkmate.

#### 2.1.4 Taximeta & The Defensive Setplay Loop
- **Taximeta ("Passing the Turn via Boosts"):** Because the **Defender wins Speed ties** and gets to see the board state after the Initiator commits to a Strike, initiating unboosted at neutral ranges is often disadvantageous. High-level Exceed revolves around playing **Continuous Boosts** (especially **Now: Draw 1** or **End-of-Next-Turn Gauge** boosts like Guile's *Patience*/*Vigilance*/*Precision*/*Rationing* or Cammy's *Skip*/*Acrobatics*) to **pass the turn** ("call a taxi") while improving your board/stats.
- **The Defensive Setplay Loop:**
  1. Player A plays a Continuous Boost (e.g., `+2 SPD` *Light* or `+2 POW` *Fierce* or a character boost).
  2. Player B now faces a dilemma:
     - **Strike into Player A's active boost:** Player A defends *with* their boost active AND wins Speed ties!
     - **Play **Tech** (*Dive* boost) to remove it:** Costs Player B their turn and a copy of *Dive* from hand, and if Player A has a Character Action or *Now: Strike* boost, Player A keeps tempo.
     - **Play a counter-Boost or Move away:** Enters a **Boost War**.
     - **Pass / Prepare / Change Cards:** Hands the turn back to Player A with the boost *still active* so Player A can now initiate a boosted Strike or play a second Continuous Boost!

#### 2.1.5 Poor Man's Tech & Parry Exodia
- **Poor Man's Tech:** When the opponent plays a high-investment Continuous Boost (or stacks two boosts), you don't always need **Tech** (*Dive* boost) to negate it. Moving to a range where they have no good strike, or **initiating a Strike and setting *Block* (or a Defensive Wild Swing)** forces all of the opponent's Continuous Boosts to be **discarded during Cleanup** while you absorb the hit on *Block* (gaining 1 Gauge and spending Force for `+2 ARM` per Force).
- **Parry Exodia:** Using **Parry** (*Block* boost: *"Name a card. The opponent must discard a copy of that card, or reveal a hand without it"*) not merely as a blind snipe, but as an **information lock**:
  - Even when **Parry** misses the named card, seeing the opponent's entire hand lets you calculate an **exact 100% deterministic checkmate** on your next turn (or with a **Reading** / *Focus* boost follow-up naming a Normal you just saw in their hand, or naming a Normal you saw they *don't* have so they cannot respond from hand!).

---

### 2.2 *How to ACTUALLY get good at Exceed* (by Marco)

Marco's guide is one of the most influential competitive texts in the Exceed community. It dismantles five common beginner/intermediate traps:

#### 2.2.1 Winning vs. Not Losing & Danger Levels
- Players lose games by trying to "not lose" (e.g., retreating to the corner, hoarding cards, playing *Block* when not threatened with lethal/stun-combo) instead of asking: **"What is my win condition from this life total and deck state?"**
- **Danger Levels (Evaluating Board Risk):** Every range/state has a **Danger Level** for each player based on:
  1. **Expected Damage Delta** of an exchange at that range;
  2. **Gauge/Exceed Thresholds** (does the opponent have 3G for an Ultra or Exceed right now?);
  3. **Live Copies** in the opponent's unseen pool (`Deck + Hand`).
- When you are at **Low Danger** (high life, opponent has 0–1 Gauge, or opponent's scary specials are in discard), you should **NOT** waste premium defensive cards (*Block*, *Focus*, *Defend*) or pay Force to escape; you should press your offense or take a low-cost trade.

#### 2.2.2 Taking Ls (Calculated Losses & Defensive Wild Swings)
- **"Learn to Take an L":** If the opponent invests 2–3 cards/Force into a massive boosted Strike (e.g., *True Master* `+2 POW, +2 SPD` into a Strike), trying to contest it from hand with a precious Special or EX Normal that *still loses* is a disaster: you lose the life **and** throw away your best hand card!
- **The Correct Response to an Unbeatable Initiated Strike:**
  1. **Defensive Wild Swing** from the top of your deck! You keep your entire hand intact for your counter-turn, and your deck has natural high-roll answers (*Block*, *Focus*, *Sweep*, *Shoryuken*, Armor/Guard specials) that might trade or mitigate damage for **0 hand cards spent**.
  2. Or set **Block** from hand if and only if the damage saved per Force spent + the guaranteed Gauge card outweighs keeping **Parry** (*Block*'s boost).

#### 2.2.3 The Myth of Card Advantage & How to Punish Prepare
- Marco proves mathematically why **Prepare** (spend your entire turn to draw 1 extra card at end of turn, netting +2 cards total instead of +1) is almost always a **terrible action** against a competent opponent, except when angling for EX pairs or specific combo pieces from a safe range.
- **Marco's EX Probability Table** (probability of holding at least one duplicate pair in hand by hand size, assuming a fresh/typical deck):
  - **2 cards:** ~4–7%
  - **3 cards:** ~13–20%
  - **4 cards:** ~27–38%
  - **5 cards:** ~45–58%
  - **6 cards:** ~65–76%
  - **7 cards:** ~82–90%
- **Why Card Advantage Is a Myth in Exceed:**
  - You only set **1 card per Strike** (or 2 for an EX). Having 7 cards in hand vs. 3 cards in hand does **not** give you more attacks per Strike; and because the **Initiator skips their end-of-turn draw** while the **Defender keeps drawing on their non-strike turns**, initiating Strikes naturally shrinks your hand while building **Gauge** and **Life lead**.
  - **How to Punish an Opponent Who Prepares:**
    1. **Do NOT initiate a half-baked Strike from a bad range** just because they Prepared — that lets them defend with a 7-card hand (where they win Speed ties and have an 80%+ chance of an EX pair!) while *you* skip your end-of-turn draw!
    2. Instead, **tax their hand-size limit (7 cards)**: play a Continuous Boost, take a Character Action, or Move to your optimal range and draw at end of turn. Because they are now at 7 cards, if they do not Strike on their turn, they will draw to 8 and be forced to **discard down to 7 for free**, negating their Prepare turn completely!

---

### 2.3 *Notes on Macro: Limited Options* (by normaltowel)

- **The 2-Copies-Per-Shuffle Rule:** Every Normal and Special exists in only **2 copies per deck cycle** (and at most **4 copies across an entire game** if both copies are played before the single Reshuffle and drawn again after).
- **Case Study — Why Defending with *Focus* at Range 4 on Turn 1 Is a Macro Mistake:**
  - Suppose the opponent initiates at Range 4 on Turn 1 (likely *Dive*). A beginner sets **Focus** from hand because *"Focus has 2 ARM, 5 GRD, tanks Dive for 3 damage, hits back for 4 damage, and draws 1 card — I won the trade!"*
  - **Why this loses games at high level:**
    1. You just spent **50% of your *Focus* copies for the entire deck cycle** (and lost access to **Reading**, one of the strongest checkmate/initiative boosts in the game) just to deal 4 damage and take 3 on Turn 1.
    2. Now the opponent knows you have at most **1 *Focus* left** in your remaining 23 cards (`Deck + Hand`), making your Range 1–2 defensive wall against *Assault*/*Cross*/*Grasp* paper-thin.
    3. **Alternative — Defensive Wild Swing:** At Range 4 on Turn 1, when your life is at 30 and the Danger Level is minimal, **Wild Swinging on defense** preserves all the high-value options in your hand while turning the top of your deck into either a free trade, a free Gauge card, or at worst a 4–5 life scratch with your entire hand intact.

---

### 2.4 *To the Neutral Meta and Beyond* (by chucklyfun)

- **The Neutral Meta Evolution:**
  1. **Level 1 (Beginner Meta):** Players walk to Range 2/3 and throw **Assault** or **Spike** or **Sweep** raw.
  2. **Level 2 (The Cross / Assault / Spike Triangle):** Players realize **Cross** at R1–2 is a free poke + retreat to R4–5 that invalidates slow retaliation; **Assault** at R3 punishes **Spike** and **Dive**; **Sweep** at R3 punishes **Assault** and **Dive**.
  3. **Level 3 (Counter-Cross & Focus Clones):** To beat **Cross** spam at R1–2, players use **Focus** (and character "Focus clones" like Zangief's *Double Lariat*, Jin's *Dual Ice Strike*, Nu-13's *Sickle Storm*, Tager's *Atomic Collider*): tank the 3 damage with Armor/Guard, hit back for 4–6 before Cross's `After: Retreat 3` triggers! To beat **Cross** on offense, players use **Speed 7** (*Grasp*, *Violent Ice*, *Cannon Spike*, *Spring Raid*, or `SPD 5 + Light`).
  4. **Level 4 (Boost-Driven Neutral & Reading/Parry):** Instead of guessing the R2/R3 RPS blind, players use **Continuous Boosts** (`+2 SPD` *Light*, `+2 POW` *Fierce*, `+2 ARM/+3 GRD` *Defend*) to warp the Speed/Power curve so that *one* attack beats two legs of the triangle at once, or use **Reading** (*Focus* boost) naming **Cross** or **Block** or **Focus** to force a known response.

---

### 2.5 *Unofficial Exceed FAQ, Errata & Clarifications* (by D / Tirankin)

Key rules clarifications from Tirankin's master FAQ that directly govern Season 3 and Season 5 interactions in this codebase:
1. **Wild Swing Validation & Optional Invalidation of Cards with a Cost (FAQ §Universal Clarifications — *Strikes Steps 13–14* & *FAQ: Dan*):**
   - When you reveal a card from **hand** that has a cost (an **Ultra** with a Gauge cost, or a **Season 5 Force Special** with a `{1}` Force cost), you **must** pay its cost if able; if you cannot afford it, it is invalid and replaced by a Wild Swing.
   - However, when you reveal a card with a cost **as a Wild Swing**, paying its cost is **strictly optional** (*"Each time you reveal a card with a Cost (a Force Special Attack or Ultra Attack) that is also a Wild Swing, you **may** pay its Cost. If you do not, it is invalid"* and is discarded and replaced with a new Wild Swing!).
   - Even if an effect reduces an Ultra's cost to `0` (e.g., Dan's *Haoh Gadouken* or *Shisso Buraiken* at 0 cards in hand, or Hakumen's Exceed mode), it is still a card with a cost, so when revealed on a Wild Swing, the player **may still choose not to pay 0 and intentionally invalidate it** to dig for another Wild Swing!
2. **Universal Errata on Continuous Boosts with Passive Effects + `"Hit: Add this to your Gauge"` (FAQ §Universal Errata — *Hit Effects*):**
   - Cards like Ryu's **Dragon Punch** (*Shoryuken* boost) and Jin's **Overhead** (*Crystal Strike* boost) are printed as: `Ignore Armor. Now: Strike. Hit: Add this to your Gauge.`
   - They are **Continuous Boosts** (`[+]`) that stay in the Boost area during the Strike, apply `Ignore Armor` to your attack's damage calculation, and go to your Gauge when **your attack hits** (instead of going to discard during Cleanup).
3. **"At the end of your next turn, add this card to your Gauge" (Guile's 4 stat boosts, Cammy's *Skip* & *Acrobatics*, Jin's *Flying Ice Strike*):**
   - These Continuous Boosts do **not** expire at the start of your next turn; they expire at the **end of your next turn** (if not already consumed by a Strike). This means if the opponent does not Strike into you on their turn, you still have the boost active for your entire next turn (and if you take a non-Strike action on your next turn, it converts to Gauge at the end of that turn!).
4. **Season 5 Errata on Iron Tager's Character Card:**
   - **Basic (Innate) Mode:** *"When you would Advance or Retreat 3 or more, instead move only 2."* (Mandatory cap of 2 on self-movement of 3+, including *Close* and the *Move* action).
   - **Exceed Mode:** *"When you would Advance or Retreat 3 or more, **you may** instead move only 2."* (Strictly **optional** in Exceed Mode! Exceeded Tager can choose whether *Dive* Advances 2 or 3!).
5. **Season 3 Errata on Missing `[+]` Continuous Icons in First Printings:**
   - Akuma's **Die One Thousand Deaths!** (*Demon Armageddon* boost) and **Instant Hell Murder** (*Wrath of the Raging Demon* boost), Dan's **Saikyo Power** (*Haoh Gadouken* boost), Sagat's **Swift Destruction** (*Tiger Cannon* boost), and Vega's **Mask** (*Splendid Claw* boost) are all **Continuous Boosts `[+]`**.
6. **Change Cards 0 (`CC0`) & Move 0:**
   - In early seasons (S1–S4), spending `0 Force` on Change Cards (`CC0`) to pass your turn and draw 1 at end of turn was legal; **as of Season 7 rules, both `Change Cards 0` and `Move 0` are illegal** (you must spend at least 1 Force).
7. **Hand Size Check Timing:**
   - Hand size (max 7, or 9 for Goldlewis) is checked **only** during the end-of-turn Draw Step after drawing your end-of-turn card. If you **Strike** on your turn, you skip your Draw Step and **do not check hand size** (so you can hold 8+ cards across a Strike turn!).

---

## 3. Season 3 (*Street Fighter*) Character Strategy Guides

### 3.1 Akuma (`akuma`) — *Excess Exceed: Akuma Guide* (RegularGearface & D)
- **Character Identity & Dual Gameplans:**
  - **Innate:** `Your attacks have "Critical: Both players have +2 POW."` | **Exceed (`2G`):** `Your attacks have "Critical: Both players have +3 POW."`
  - Akuma has a low Exceed cost (`2G`), symmetric high-lethality Critical scaling, and two completely distinct macro lines depending on the matchup and opening hand:
    1. **Line A — The Defensive Setplay Line (Primary / Signature Win Condition):**
       - Built around **Instant Hell Murder** (boost on **Wrath of the Raging Demon**: `[+] If you have 3 or more bonus POW, +3 SPD`).
       - How the combo works: Once Akuma **Exceeds** (`2G`), paying **1 Gauge for Critical** on *any* attack gives Akuma **+3 bonus POW** from his Exceed ability! That `+3 bonus POW` immediately satisfies **Instant Hell Murder**'s condition (`>= 3 bonus POW`), granting Akuma an additional **+3 SPD** on top of `+3 POW`!
       - Alternatively, before Exceeding, playing **Fierce** (`+2 POW`) + **Power of Hatred** (`+1 POW`) or **Die One Thousand Deaths!** (boost on **Demon Armageddon**: `[+] Double any positive POW bonuses you have`) + **Innate Critical** (`+2 POW` doubled to `+4 POW`) also triggers **Instant Hell Murder**!
       - **Why it's called "Defensive Setplay":** Akuma plays **Instant Hell Murder** (and optionally **Die One Thousand Deaths!** or **Spite**) and sits back. If the opponent initiates a Strike into him, Akuma pays `1G` for Critical and defends with **+3 POW and +3 SPD** (and wins Speed ties as defender!), turning **Sweep** into a `SPD 5, POW 9, GRD 6` monster, **Spike** into a `SPD 6, POW 8, Ignore ARM/GRD` nuke, or **Goshoryuken** into a `SPD 8, POW 9–12` counter! If the opponent refuses to Strike and passes, Akuma either uses **Demon Illusion** (*Gohadoken* boost: spend up to 5 life to draw 5 cards), **Ashura Senku** (*Goshoryuken* boost: goes straight to Gauge or Move 1), or initiates with a `Now: Strike` boost (**Fakeout** on *Hyakkishu*, **Reading** on *Focus*) so his existing Continuous Boosts carry directly into the Strike!
    2. **Line B — The Rushdown / Midrange Line:**
       - Uses **Zanku Hadoken** (`RNG 2~4, POW 3, SPD 5, Before: Advance 1` — effectively a fast dive/fireball hybrid that hits R1–3 after advancing 1) and **Tatsumaki Zankukyaku** (`RNG 1, POW 3, SPD 4, Before: Close 2, Hit: +2 POW if moved past`) alongside **Power of Hatred** (`+1 POW, Hit: to Gauge`) and **Spite** (`+1 SPD, Hit: to Gauge`).
       - Because **Power of Hatred** and **Spite** refund themselves to **Gauge on Hit**, Rushdown Akuma rapidly generates the `2G` needed to Exceed + `1G` for Criticals while pressuring the opponent's life total, and can seamlessly pivot into the **Instant Hell Murder** defensive setplay line once he draws *Wrath of the Raging Demon*!
- **Card-by-Card Highlights:**
  - **Gohadoken** (`RNG 2~5, POW 5, SPD 3, Crit: +1 POW, +1 SPD`): Solid midrange fireball, but its boost **Demon Illusion** (`Spend up to 5 life; draw 1 card per life spent`) is one of the most explosive reload buttons in Exceed. Spending 3–5 life to draw 3–5 cards digs immediately into *Instant Hell Murder*, *Die One Thousand Deaths!*, *Reading*, and EX pairs.
  - **Goshoryuken** (`RNG 1, POW 6, SPD 5, After: Take 2 non-lethal damage; Crit: +2 POW, +3 GRD`): Massive R1 dragon punch (`POW 10–11, SPD 5, GRD 3` when Crit in Innate/Exceed), and its boost **Ashura Senku** is a `0 Force` **Ki Charge** (`Add this card to your Gauge`) or `Move 1`.
  - **Hyakkishu** (`RNG 1~2, POW 4, SPD 2, Before: Advance 3, Crit: Ignore Guard`): Cross-up dive from R4/R5 (`POW 6–7, Ignore Guard` on Crit). Its boost **Fakeout** (`{1} [+] Now: Strike. The opponent sets their card first. After: Add this card to your Gauge`) is a cornerstone finisher for the Defensive Setplay line: it triggers a Strike *without ending your boost stack*, forces the opponent to set their card face-down *before* you choose your attack from hand, and refunds itself to Gauge after the Strike!

---

### 3.2 C. Viper (`cviper`) — *Excess Exceed: C. Viper Guide* (RegularGearface & D)
- **Character Identity & Engine:**
  - **Innate:** `After you resolve a Continuous Boost, you may Strike.`
  - **Exceed (`3G`):** `When you Exceed, draw 5. After you resolve a Continuous Boost, you may Strike. If you do, your attack is Critical.`
  - C. Viper is the quintessential **Continuous Boost Rushdown** fighter. Every Continuous Boost in her deck (including shared Normals **Fierce** on *Grasp*, **Defend** on *Spike*, and **Light** on *Sweep*) becomes a **`Now: You may Strike` boost** (and a **free Critical `Now: Strike` boost** once Exceeded!).
- **Core Combos & Strategy from the Guide:**
  1. **Blazing (`burning_kick` boost: `{0} [+] +1 POW, Ignore Armor`) + Strike:**
     - **Blazing** is a `0 Force` Continuous Boost that immediately lets C. Viper initiate a Strike with `+1 POW` and `Ignore Armor`.
     - **Blazing + Seismic Hammer (`seismic_hammer`):** *Seismic Hammer* is `RNG 2~3, POW 4, SPD 3` (`Crit: +1 POW, +1 SPD`; `Hit: Push 1; if opponent is at R3+, Advantage`). With **Blazing** (especially in Exceed Mode where the follow-up Strike is automatically Critical!), *Seismic Hammer* becomes a `POW 6, SPD 4, Ignore Armor` R2–3 strike that pushes to R3+ and **loops into Advantage**!
     - **Blazing + Sweep / Assault:** At R1–3, *Blazing* + *Sweep* is `7 POW, Ignore Armor, 6 GRD` (stunning *Focus* right through its `2 ARM + 5 GRD`!), and *Blazing* + *Assault* is `5 POW, SPD 5, Ignore Armor, Hit: Advantage`.
  2. **Thunderous (`thunder_knuckle` boost: `{0} [+] +1 SPD, +2 ARM`) + Strike:**
     - Turns any attack into a faster, 2-Armor trade killer (e.g., *Thunderous* + *Cross* at `SPD 7, ARM 2`, or *Thunderous* + *Burning Kick* / *Emergency Combination*).
  3. **Blasting (`seismic_hammer` boost: `{1} [+] +1 POW, +5 GRD`) + Strike:**
     - Gives `+1 POW` and `+5 GRD` on a Continuous Boost Strike, making guardless mid-speeds like *Assault*, *Dive*, *Burning Kick*, or *Emergency Combination* completely stun-proof against `5 POW` counters!
  4. **Stylish (`emergency_combination` boost: `{1} Draw 3 cards, put this card into your Gauge, and take another action`):**
     - One of the strongest economy cards in Season 3: spend 1 Force to draw 3 cards, gain +1 Gauge, and **keep your turn**! (Note from the FAQ: *Stylish* is an Instant Boost, not a Continuous Boost, so you take another action rather than triggering her Continuous Boost Strike).
  5. **Exceed Turn Explosion (`Draw 5`):**
     - Because Exceeding with C. Viper **draws 5 cards**, you want to Exceed when your hand is down to 1–2 cards (and ideally with a Continuous Boost already in play or in hand) so you don't discard excess cards at end of turn! Once Exceeded, every `0 Force` Continuous Boost (*Fierce*, *Light*, *Defend*, *Blazing*, *Thunderous*, *High Jump*) initiates a **free Critical Strike**.
  6. **Cheater (`temple_massage` boost: `{0} Play a Continuous Boost from your discard pile`):**
     - Putting a Continuous Boost from discard into play resolves that Continuous Boost, which **triggers C. Viper's Innate/Exceed `may Strike`** and replays *Full Power!* (`+3 POW` / opponent `+3 POW`, draw 1, bonus action), *Blazing*, *Thunderous*, or *Light* from the graveyard!

---

### 3.3 Cammy (`cammy`) — *A Guide to Cammy* (Viddie) & *Excess Exceed: Cammy Guide* (RegularGearface & Viddie)
- **Character Identity:**
  - **Innate:** `If you move past the opponent during a Strike, your attack's range includes them.`
  - **Exceed (`3G`):** `If you move past the opponent during a Strike, your attack's range includes them, and gains "Hit: +1 Power and Advantage."`
  - Almost all of Cammy's Specials have printed `Range 1`, `0 Guard`, and `Before: Advance N` (*Dive Kick* `Advance 2`, *Cannonball* `Advance 3`, *Spiral Arrow* `Advance 4`, *Razor's Edge Slicer* `Advance 4`, *Gyro Drive Smasher* `Advance as far as possible`, plus shared *Dive* `Advance 3`). Her passive turns any `Before: Advance N` that crosses over the opponent into a **guaranteed hit regardless of where she lands**!
- **Key Strategic Pillars:**
  1. **Range 2 & Range 3 Cross-Up Geometry (Never Get Corner-Trapped):**
     - Cammy's biggest enemy is an opponent standing with their back against the **corner (arena edge)**, because you **cannot move past an opponent who is on the edge space**!
     - At **Range 2** (with at least 1 open space behind the opponent):
       - **Dive Kick** (`Before: Advance 2`, `SPD 5, POW 4, After: Attacks at R1 don't hit you`) crosses over to **Range 1 on the other side**, hits via Cammy's passive, and its `After: Attacks at Range 1 don't hit you` **dodges the opponent's R1 counterattack** (*Sweep*, *Focus*, *Grasp*)!
       - **Cannonball** (`Before: Advance 3`, `SPD 3, POW 5, Crit: Ignore Guard, Hit: Pull 3, Advantage`) crosses over to **Range 2 on the other side** (dodging R1 attacks!), then **Pulls the opponent 3 spaces** back across you to R2 and grants **Advantage**!
       - **Spiral Arrow** (`Before: Advance 4`, `SPD 4, POW 5, Crit: +1 ARM, +4 GRD`) crosses over to **Range 3 on the other side** (completely dodging R1 and R2 attacks like *Focus* and *Cross*!).
  2. **Slide (`dive_kick` boost: `{0} [+] Your Normals have "Before: Advance 3." Cleanup: If you didn't use a Normal, you may sustain this card`):**
     - **Slide** is Cammy's scariest setup tool:
       - If she plays a Special/Ultra while **Slide** is in play, she **sustains Slide for free** across multiple Strikes!
       - Meanwhile, at Range 1 or Range 2, **Slide** threatens to give **Sweep**, **Focus**, **Spike**, or **Grasp** `"Before: Advance 3"`, crossing over the opponent so they hit from *any* landing distance (and in Exceed Mode gain `+1 POW and Advantage`) while dodging R1/R2 counters!
  3. **Skip (`cannonball` boost) & Acrobatics (`cqc` boost) — End-of-Next-Turn Gauge Batteries:**
     - **Skip** (`{0} [+] +2 SPD. At the end of your next turn, add this card to your Gauge`) and **Acrobatics** (`{0} [+] Attacks at Range 1 don't hit you. At the end of your next turn, add this card to your Gauge`) are win-win Taximeta plays:
       - If the opponent Strikes into you, you defend with `+2 SPD` or `Range 1 immunity`.
       - If the opponent respects the boost and moves/passes, you can take a non-Strike action on your next turn and **bank the card straight into Gauge at the end of your turn**!
  4. **Gyro Drive Smasher (`gyro_drive_smasher`, `2G Ultra`):**
     - `Attacks at Range 4 or 5 don't hit you. Before: Advance as far as possible. Hit: Pull any number of spaces; +1 POW for each space pulled this way.`
     - Because it advances to the far corner of the arena and pulls the opponent all the way across the board for `+1 POW` per space pulled, it regularly hits for **9 to 12 Power** for only `2 Gauge`!

---

### 3.4 Chun-Li (`chunli`) — *Excess Exceed: Chun-Li Guide* (RegularGearface & Chykka)
- **Character Identity:**
  - **Innate:** `After you resolve a Boost, you may Retreat 1. (If you would Strike, retreat first.)`
  - **Exceed (`3G`):** `After you resolve a Boost, you may Retreat 1. For each Continuous Boost you have in play, your attacks have +0~1 RNG.`
- **Key Strategic Pillars:**
  1. **Free Micro-Spacing on Every Boost:**
     - Every Boost Chun-Li plays (Continuous or Instant, including `Now: Strike` boosts like **High Kick**, **Reading**, or **Backstep**) lets her optionally **Retreat 1 space**.
     - Examples from the guide:
       - **Backstep** (*Assault* boost: `Retreat 2`) + Innate `Retreat 1` = **Retreat 3 for 0 Force**!
       - **Nimble** (*Flipping Axe Kick* boost: `Advance 2 or Retreat 1. Draw 1`) + Innate `Retreat 1` = **Advance 2, Advance 1 (Advance 2 + Retreat 1), Retreat 1, or Retreat 2 + Draw 1 for 0 Force**!
       - **High Kick** (*Tenshokyaku* boost: `If at R1, Push 1. Strike`) + Innate `Retreat 1` = at Range 1, Push 1 + Retreat 1 to initiate a Strike from **Range 3** (or Push 1 only to initiate from **Range 2**)!
  2. **The Lightning Legs / Repeating Attack Loop:**
     - **Lightning Legs** (`RNG 1, POW 3, SPD 5, Crit, Hit: Add a copy of "Lightning Legs" from your discard pile to your hand, Advantage`) and its boost **Repeating Attack** (`{0} [+] Your attacks are Critical. Hit: Add a copy of "Lightning Legs" from your discard pile to your hand`).
     - Once one copy of *Lightning Legs* is in discard (or played as **Repeating Attack**), hitting with the second copy of *Lightning Legs* (or any attack boosted by *Repeating Attack*) **returns the discarded *Lightning Legs* to hand and grants Advantage**, creating a self-recurring pressure loop!
  3. **Exceed Mode Range Stretching (`+0~1 RNG` per Continuous Boost):**
     - In Exceed Mode, having 1–2 Continuous Boosts in play (*Inner Strength* `+1 POW, +2 ARM, Draw 1`, *Focused Power* `+1 POW, +1 SPD`, *Guard Crush* `Ignore Guard, Hit: to Gauge`, *Light*, *Fierce*, *Defend*) stretches her R1/R2 attacks (*Lightning Legs*, *Spinning Bird Kick*, *Grasp*, *Focus*, *Sweep*) out to **Range 2–4**, letting her poke and punish from outside the opponent's R1/R2 zone!
  4. **Kikousho (`3G Ultra`) & Guard Crush:**
     - As an attack, **Kikousho** (`RNG 1~2, POW 7, SPD 6, After: If you did not hit, return this card to your hand`) is a zero-risk `7 POW, SPD 6` checkmate threat (if the opponent dodges it, it returns to hand!). As a boost, **Guard Crush** (`{0} [+] Ignore Guard. Hit: Add this card to your Gauge`) turns *Sweep* or *Flipping Axe Kick* into an unblockable stun-breaker that refunds itself to Gauge.

---

### 3.5 Dan (`dan`) — *Excess Exceed: Dan Guide* (RegularGearface & Rose)
- **Character Identity:**
  - **Innate:** `Your Wild Swings have "Critical: +1 POW and +1 SPD."`
  - **Exceed (`2G`):** `Your Wild Swings have "Critical: +1 POW and +1 SPD." When drawing a card at end of turn, you may draw from the bottom or top of your deck. You may then discard a card.`
- **Key Strategic Pillars:**
  1. **The Zero-Hand-Size Archetype ("Empty Hand Saikyo"):**
     - Unlike almost every other Exceed fighter, Dan actively **wants 0 cards in hand** (or 1–2 cards that empty to 0 when set):
       - **Haoh Gadouken** (`2G Ultra`, `RNG 1~3, POW 6, SPD 5`): *"If you have no cards in hand, this card's Gauge Cost is 0."* Boost **Saikyo Power**: `"[+] If you have no cards in hand, +4 POW."`
       - **Shisso Buraiken** (`3G Ultra`, `RNG 1, POW 4, SPD 4, Before: Close 1, Crit, Hit: +3 POW`): *"If you have no cards in hand, this card's Gauge Cost is 0."* Boost **Signature Pose**: `"[+] +2 SPD. Now: Discard up to 2 cards."`
     - **How Dan Empties His Hand:**
       - Use **Signature Pose** (`+2 SPD, Now: Discard up to 2 cards`) to dump 2 cards from hand while banking `+2 SPD`.
       - Spend hand cards as Force to Move or Boost instead of spending Gauge.
       - Set the **last card in your hand** (or set an EX pair when you have 2 cards in hand!): when **Haoh Gadouken** or **Shisso Buraiken** is revealed as your set attack, it is now in play (not in your hand!), so **if it was the last card in your hand (or an EX pair of your last 2 cards), your hand size is 0 at validation time and the Ultra costs 0 Gauge**!
  2. **Saikyo Glory (`koryuken` boost) — The 3-Card Reload Engine:**
     - **Saikyo Glory** (`{0} [+] Now: Strike. Cleanup: If you were not stunned, draw 3 cards and take 3 non-lethal damage`).
     - Whenever Dan runs out of cards after firing free Ultras, he plays **Saikyo Glory** and sets a high-Guard/Armor card (*Focus*, *Sweep*, *Block*, *Dankukyaku* with `5 GRD`, or *Koryuken* on defense at `SPD 6`) so he cannot be stunned, **drawing 3 cards during Cleanup**!
  3. **Encouragement (`dankukyaku` boost: `{0} Wild Swing 2 times, adding the drawn cards to your Gauge instead`) + Critical Wild Swings:**
     - **Encouragement** generates **2 Gauge for 0 Force in one action**!
     - Dan converts that Gauge into **1G Critical Wild Swings** (`+1 POW, +1 SPD` from his Innate PLUS the revealed card's own Critical effect if it has one!) or uses **Blind Courage** (*Saikyo Roll* boost: `Before: Advance 1. Now: Strike with a Wild Swing`) and **Hype Up!** (*Legendary Taunt* boost: `Your attacks are Critical. Now: Draw 2`).
  4. **Legendary Taunt (`RNG 1~4, POW 0, SPD 5, ARM 0, GRD 5`):**
     - `Hit: Gain 1 Gauge. Execute an additional attack from your hand. If that attack hits, gain Advantage.`
     - Because *Legendary Taunt* has `SPD 5` and `5 GRD`, it outspeeds and tanks mid-speed attacks at R1–4, generates 1 Gauge on Hit, and immediately executes a second attack from hand (which can be a **0-cost Haoh Gadouken / Shisso Buraiken** if that Ultra was the last card left in Dan's hand!).

---

### 3.6 Guile (`guile`) — *Excess Exceed: Guile Guide* (RegularGearface & D) & *Is Guile OP?* (aers_blue)
- **Character Identity:**
  - **Innate:** `When using a Change Cards action, the first Gauge spent generates an extra {2}.`
  - **Exceed (`2G`):** `When using a Change Cards action, the first Gauge spent generates an extra {2}. If you spent Gauge this way, you may then Strike (after drawing cards).`
- **Key Strategic Pillars:**
  1. **The "Big Hand Guile" / Change Cards Engine:**
     - Spending **1 Gauge** on **Change Cards** generates **3 Force (`1 + 2 bonus`)**, drawing **3 cards** (plus 1 more at end of turn in Innate mode = **+4 cards in hand for 1 Gauge**!).
     - Once Guile **Exceeds** (which only costs `2G`!), spending **1 Gauge** (plus any unwanted hand cards) on **Change Cards** draws **3+ fresh cards AND immediately lets Guile initiate a Strike** on the same turn!
     - Because you **do not check hand size on a turn where you Strike**, Exceeded Guile can sit at 6–7 cards, spend 1 Gauge to Change Cards into a **9–10 card hand** (digging into every EX pair and Special he wants), and immediately **Strike** without discarding down to 7!
  2. **The Four Self-Refunding Stat Boosts (*Rationing*, *Patience*, *Precision*, *Vigilance*):**
     - Four of Guile's five Specials have `{0}` Continuous Boosts with the exact same template:
       - **Rationing** (*Double Sweep Kick*): `+1 POW. Now: Draw 1. At the end of your next turn, add this card to your Gauge.`
       - **Patience** (*Flash Kick*): `+2 ARM. Now: Draw 1. At the end of your next turn, add this card to your Gauge.`
       - **Precision** (*Reverse Spin Kick*): `+1 SPD. Now: Draw 1. At the end of your next turn, add this card to your Gauge.`
       - **Vigilance** (*Sonic Boom*): `+3 GRD. Now: Draw 1. At the end of your next turn, add this card to your Gauge.`
     - **Why this loop dominates neutral (*Is Guile OP?* by aers_blue):**
       - Playing one of these boosts costs **0 Force**, **replaces itself immediately in hand (`Now: Draw 1`)**, plus you draw 1 at end of turn (net **+1 card in hand** while putting a stat boost on the board!).
       - Now the opponent is trapped:
         - If the opponent **Strikes into Guile**, Guile defends with extra stats AND wins Speed ties (and has **Flash Kick**: `RNG 1~2, POW 5, SPD 4, If opponent initiated: +2 SPD and Stun Immunity` = **SPD 6 with Stun Immunity**!).
         - If the opponent **does NOT Strike into Guile**, on Guile's next turn he can simply play *another* boost (or Change Cards / Move), and at the **end of that turn**, the first boost **automatically goes into his Gauge**, fueling his Innate/Exceed Change Cards engine!
  3. **Shades of Glory (`flash_explosion` boost: `{1} [+] Your attacks are Critical. Cleanup: If you were not stunned, you may sustain this Boost`):**
     - Guile's signature permanent enchantment. Once **Shades of Glory** is in play, **every single attack Guile plays is Critical for free** (`Sonic Boom` gets `After: Retreat 1 or 2`; `Reverse Spin Kick` gets `POW 7`; `Double Sweep Kick` gets `SPD 6`; `Spinning Back Knuckle` gets `POW 6, GRD 6`; `Sonic Hurricane` gets `POW 8` across `RNG 1~4`), and as long as Guile isn't stunned, he **sustains Shades of Glory indefinitely**!

---

### 3.7 M. Bison (`mbison`) — *M. Bison, the King of R3* (bitcoins)
- **Character Identity:**
  - **Innate:** `Action: Add a card from hand to Gauge and draw.`
  - **Exceed (`3G`):** `Action: Add up to 3 cards from hand to Gauge and draw that many cards. When you Exceed, you may take this action immediately.`
- **Key Strategic Pillars:**
  1. **Why Range 3 Is M. Bison's Kingdom:**
     - The guide breaks down Bison's hit coverage by range: he has **13 cards that hit Range 2** and **11 cards that hit Range 3**, and his signature Special **Head Stomp** (`RNG 2~3, POW 5, SPD 5, Crit: +1 POW, +1 SPD [6 POW, 6 SPD], After: Close 2; if opponent stunned, Push or Pull up to 2`) is arguably the strongest midrange card in Season 3.
     - At **Range 3**, **Critical Head Stomp** (`6 POW, 6 SPD`) outspeeds and stuns **Assault** (`5 SPD, 0 GRD`), **Dive** (`4 SPD, 0 GRD`), **Spike** (`3 SPD, 4 GRD` — `6 POW > 4 GRD`!), and **Focus** (out of range at R3, and `After: Close 2 + Push 2` returns to R3!). Even against **Sweep** (`6 GRD`), `6 POW` deals 6 damage (or `7 POW` with EX / *Fierce* / *Psycho Power* stuns **Sweep** too!).
     - **Quick Backdash** (boost on **Sliding Kick**: `{0} Retreat 2. If you are at Range 3, take another action`): Whenever the opponent closes to **Range 1**, Bison plays **Quick Backdash** for `0 Force`, retreats 2 spaces to **Range 3**, and **takes another action immediately** at his favorite range!
  2. **The Gauge Engine & Mandatory Criticals:**
     - Bison's Character Action converts dead/duplicate cards in hand directly into **Gauge** while drawing replacements (plus end-of-turn draw = net +1 Gauge and +1 hand card per action).
     - When Bison **Exceeds** (`3G`), his `onExceed` immediately triggers his Exceeded Action: he puts **up to 3 cards from hand straight into Gauge and draws 3 cards** (plus 1 at end of turn), meaning **Exceeding costs 0 net Gauge** (you spend 3G and immediately refill 3G while cycling 4 cards!).
     - With overflowing Gauge, Bison's **Psycho Power** (*Psycho Crusher* boost: `{1} [+] +1 POW for each card in your Gauge, max +5`) gives **+4 to +5 POW**, and he can pay `1G` Critical on every attack — especially **Nightmare Booster** (`3G Ultra`, `RNG 2~3, POW 6, SPD 6, Crit, Hit: Opponent's attack doesn't hit you and Advantage`) and **Psycho Punisher** (`3G Ultra`, `RNG 1~2, POW 7, SPD 4, GRD 4, Before: Close 2, Crit, Hit: +2 POW [9 POW] and Advantage`).
     - As the guide warns: **never fire *Nightmare Booster* or *Psycho Punisher* without paying `1G` Critical** (so you need `4G` total when setting them, or **Unstoppable** [*Head Stomp* boost: `{1} [+] Stun Immunity. Your attacks are Critical`] active in play).

---

### 3.8 Ryu (`ryu`) — *Excess Exceed: Ryu Guide* (RegularGearface & Snake)
- **Character Identity:**
  - **Innate:** `Action: Move 1.`
  - **Exceed (`2G`):** `Action: Move 1 and draw 1.`
- **Key Strategic Pillars:**
  1. **Footsies & The Free `Move 1` Character Action:**
     - Moving 1 space normally costs `1 Force` (discarding a card). Ryu's Character Action gives him `Move 1` for **0 Force** (net +1 card at end of turn in Innate mode, and **+2 cards** in Exceed mode!).
     - Because Exceeding only costs **2 Gauge** (and Ryu has **Ki Charge** on *Donkey Kick* + **Hadoken**'s discard-to-Gauge recycle + **Dragon Punch**'s hit-to-Gauge), Ryu should **Exceed as early as possible** so every micro-step draws him 2 cards (`1 action draw + 1 end-of-turn draw`).
  2. **The Defensive Shoryuken Threat (The Ultimate Deterrent):**
     - **Shoryuken** (`RNG 1, POW 4, SPD 5; if opponent initiated: +2 SPD [SPD 7]; Crit, Before: Close 1`) and **Metsu Shoryuken** (`4G Ultra`, `RNG 1, POW 7, SPD 5; if opponent initiated: +3 SPD [SPD 8]`).
     - Because the Defender wins Speed ties:
       - At Range 1, defensive **Shoryuken** is **Speed 7** (beating **Grasp** `SPD 7` on tie!) and at Range 2, **Critical Shoryuken** (`Before: Close 1`, `SPD 7`) beats **Cross** (`SPD 6`), **Assault** (`SPD 5`), and **Spike** (`SPD 3`)!
       - Defensive **Metsu Shoryuken** is **Speed 8, Power 7** (or **Range 2** if paired with a Close/Range boost), beating literally every unboosted Normal and Special in the game and stunning even **Sweep** (`7 POW > 6 GRD`)!
     - **Macro Lesson from the Guide:** Because the *threat* of defensive *Shoryuken* / *Metsu Shoryuken* paralyzes the opponent from initiating at R1–2, Ryu can sit at R2–4, step with his Character Action, and force the opponent to either walk into *Shoryuken* range or eat **Hadoken** (`RNG 3~6, POW 4, SPD 4, Crit: +2 SPD [SPD 6]`) / **Metsu Hadoken** (`3G Ultra`, `RNG 3~5, POW 7, SPD 5, After: Move up to 2`).
  3. **Dragon Punch (`shoryuken_ryu` boost: `{0} [+] Ignore Armor. Now: Strike. Hit: This card goes to Gauge`):**
     - Against *Focus* or *Block* or armored bruisers, playing **Dragon Punch** as a `0 Force` `Now: Strike` boost grants `Ignore Armor` and refunds *Shoryuken* directly into **Gauge** on hit!

---

### 3.9 Vega (`vega`) — *Excess Exceed: Vega Guide* (RegularGearface & Blue)
- **Character Identity:**
  - **Innate:** `If you are at the edge of the arena when you set your attack, your Specials and Ultras have +2 POW.`
  - **Exceed (`3G`):** `If you are at the edge of the arena when you set your attack, your Specials and Ultras have +3 POW and +1 SPD.`
- **Key Strategic Pillars:**
  1. **Corner Control ("The Cage Match"):**
     - In Exceed, "the edge of the arena" means **Spaces 1 and 9** (the two corner spaces). Note that Vega's passive checks whether **Vega himself is on Space 1 or Space 9 when he sets his attack** — regardless of where the opponent is!
     - When Vega sets a Special/Ultra from a corner space:
       - **Flying Barcelona** (`RNG 1~2, POW 4, SPD 4, Before: Advance 3, Crit: +1 SPD`) becomes **6 POW (7 POW, 5–6 SPD Exceeded)** hitting from up to Range 5!
       - **Rolling Crystal Flash** (`RNG 1, POW 3, SPD 5, Before: Close 3, Crit, Hit: +2 POW`) becomes **5–7 POW, SPD 5 (6–8 POW, SPD 6 Exceeded)** from Range 1–4!
       - **Scarlet Terror** (`RNG 1, POW 3, SPD 6, Crit: +1 SPD, Hit: Push 1, After: Retreat 1`) becomes a **5–6 POW, SPD 6–8 poke** that pushes the opponent away and **retreats Vega right back into the corner**!
       - **Sky High Claw** (`RNG 1~3, POW 4, SPD 3, GRD 5, Before: Move to the nearest edge of the arena`) moves Vega into the corner on `Before:` (setting up his *next* Strike) or, if already in the corner, hits for **6–7 POW with 5 GRD** across Range 1–3!
  2. **Acrobatic Assault (`flying_barcelona` boost) & Repel Leap (`scarlet_terror` boost):**
     - **Acrobatic Assault** (`{1} Move to the nearest edge of the arena and Strike`) teleports Vega straight into the nearest corner and initiates a Strike with his corner passive active!
     - **Repel Leap** (`{1} [+] Now: If you are at the edge of the arena, move to any space, then Strike. Apply the bonuses from your character ability to this Strike`) lets a cornered Vega teleport to **any space on the board**, initiate a Strike, and **still get his corner `+2 POW` / `+3 POW, +1 SPD` passive even on Normals**!
  3. **Claw (`bloody_high_claw` boost) & Mask (`splendid_claw` boost) — Sustainable Ultra Boosts:**
     - **Claw** (`{0} [+] +1 POW, +1 SPD. Cleanup: If you weren't stunned, you may spend {1} to sustain this card`) and **Mask** (`{0} [+] +1 ARM, +2 GRD. Cleanup: If you weren't stunned, you may spend {1} to sustain this card`).
     - Because both cost `0 Force` to play initially and only `1 Force` per Strike to sustain if not stunned, Vega frequently plays **Claw** and/or **Mask** early and keeps them active for 3–4 Strikes in a row!

---

### 3.10 Ken (`ken`), Zangief (`zangief`), and Sagat (`sagat`) — Synthesized Notes from *EXCEED Theory*, *FAQ/Errata*, and Cross-Matchup Guides
- **Ken (`ken`):**
  - **Innate:** `Action: Close 1, draw 1.` | **Exceed (`3G`):** `When you Exceed, draw 1 and Close up to 2. Action: Close 1 and draw. Then, you may Strike.`
  - **Core Gameplan:** Relentless initiator. Every turn Ken takes his Character Action, he closes 1 space and draws 2 cards (`1 action + 1 end-of-turn`), and per the FAQ, **Ken can use his Character Action even at Range 1** (`Close 1` moves 0 spaces and still draws!). Once Exceeded, his Character Action becomes a **0-Force `Close 1 + Draw 1 + You may Strike`** engine on every single turn!
  - **Initiation Payoffs:** Unlike Ryu (whose *Shoryuken* gets `+2 SPD` on **defense**), Ken's Specials get massive bonuses when **Ken initiates**:
    - **Shoryuken** (`RNG 1, POW 4, SPD 5, GRD 4; if you initiated: +2 SPD [SPD 7], Crit, Before: Close 1`).
    - **Knee Bash** (`RNG 1~2, POW 5, SPD 2, GRD 5; if you initiated: +0~1 RNG [RNG 1~3], Crit, Before: Close 2`).
    - **Guren Senpukyaku** (`3G Ultra`, `RNG 1~2, POW 5, SPD 4, GRD 4, Before: Advance 2; if you did NOT pass the opponent, +3 POW [8 POW]`).
    - **Shinryuken** (`4G Ultra`, `RNG 1, POW 7, SPD 6; if you initiated: +4 POW [11 POW!]`). Paired with **Rushdown Style** (`{1} Close 3, then Strike`) or his Exceeded Action (`Close 1, Draw 1, Strike`), *Shinryuken* threatens **11 damage at Speed 6** from Range 2–4!
- **Zangief (`zangief`):**
  - **Innate:** `If the opponent is at Range 1 when you set your attack, it gains "Critical: +1 POW, +1 SPD."` | **Exceed (`3G`):** `When you Exceed, Pull up to 2. If the opponent is at Range 1 when you set your attack, it gains "Critical: +3 POW, +1 SPD."`
  - **Core Gameplan:** Range 1 stat checkmate. Every Special in Zangief's kit either drags him into Range 1 (**Banishing Flat** `RNG 2~3, POW 4, SPD 4, GRD 5, After: Close 2, Crit: Immune to R4+`; **Flying Power Bomb** `RNG 1, POW 6, SPD 2, Before: Close 2, Crit: Stun Immunity`; **Siberian Fortitude** boost `+2 ARM, Now: Close 2`) or punishes the opponent at Range 1:
    - **Spinning Piledriver** (`RNG 1, POW 5, SPD 4, Ignore Armor, Ignore Guard, Hit: Random discard 1`): With Range 1 Critical (`+1 POW/+1 SPD` Innate, `+3 POW/+1 SPD` Exceeded), it becomes a **Speed 5, Power 6–8, Ignore Armor & Ignore Guard** command grab that beats *Focus*, *Sweep*, *Spike*, and *Block* simultaneously!
    - **Double Lariat** (`RNG 1~2, POW 5, SPD 2, ARM 1, GRD 6, Opponents can't move you, Crit, After: Move 1 or 2`): Counters *Cross* and *Grasp* at R1–2 while keeping Zangief glued to R1.
    - **Intimidate** (*Flying Power Bomb* boost: `{0} Name a Range. The opponent must discard a card that includes that Range, or reveal a hand with none`): Naming **Range 1** or **Range 2** strips the opponent's close-range counter or reveals their entire hand before Zangief strikes!
- **Sagat (`sagat`):**
  - **Innate:** `When you initiate a Strike, you may place your attack face up for +1 SPD.` | **Exceed (`3G`):** `When you Exceed, draw 2 and Retreat up to 2. When you initiate a Strike, you may place your attack face up for +1 POW and +1 SPD.`
  - **Core Gameplan (from *EXCEED Theory* & cross-matchup guides):**
    - **Do NOT blindly throw face-up attacks on Turn 1:** Setting your attack face-up gives the opponent **100% perfect information** before they choose their response from hand! You should only initiate **face-up** (`+1 SPD` / `+1 POW, +1 SPD`) when:
      1. Your face-up attack is an **unbeatable checkmate** against their known/possible hand (e.g., face-up **Low Tiger Shot** at Range 6–8, or face-up **Spike** / **Tiger Shot** boosted by **Spite** `+1 SPD` or **Swift Destruction** `+4 SPD`, or after seeing their hand via *Parry*); OR
      2. Your attack forces a lose-lose response even when seen face-up!
    - **Low Tiger Shot** (`RNG 3~8, POW 5, SPD 2, GRD 5, Hit: Push 1, Crit, Hit: +1 POW & draw 1, After: If you hit, may return to top of deck and put top of discard into Gauge`): Called by *EXCEED Theory* **"likely the single best projectile in the entire game"** because `5 POW, 5 GRD` across `Range 3~8` tanks fast dives/projectiles without stunning, hits back for 5–6, pushes 1, and recycles itself to the top of the deck while generating 1 Gauge every time it lands!
    - **Spite** (*Tiger Knee* boost: `{0} [+] +1 SPD. Hit: Add this card to your Gauge`) & **Swift Destruction** (*Tiger Cannon* boost: `{1} [+] +4 SPD`): Sagat's best boosts, pushing his normals and projectiles to unreachable Speeds.

---

## 4. Season 5 (*BlazBlue*) Character Strategy Guides

> **Season 5 Universal Mechanics Recap:**
> 1. **Overdrive:** When a Season 5 character Exceeds, the Gauge cards spent go to their **Overdrive area** instead of discard. At the start of each of their subsequent turns, they discard 1 card from Overdrive and trigger their **Overdrive Effect**. When Overdrive empties, they **Revert** to Basic/Innate mode.
> 2. **Force Specials (`{1}` Force Cost on Reveal):** Several Season 5 Specials cost `1 Force` when revealed in a Strike (*Inferno Divider*, *Cat Spirit One!*, *Gigantic Tager Driver*, *Spark Bolt*, *Bang-Style Shuriken*). Because they have a cost, when revealed on a **Wild Swing**, you may **choose not to pay the `{1}` Force to intentionally invalidate them** and draw a replacement Wild Swing!
> 3. **Astral Heats & Manual Reshuffle:** Every Season 5 character has a 1-copy Astral Heat Ultra that starts outside the deck and enters the hand **in place of the end-of-turn draw on the turn you take the Manual Reshuffle action** (automatic empty-deck reshuffles do *not* grant the Astral Heat!). In 95% of games, the Astral Heat is played for its `{0}` Instant Boost **Burst** (`Draw 2. Seal this and take another action`), making **Manual Reshuffle a net +2 card draw action**!

---

### 4.1 Bang Shishigami (`bang`) — *Excess Exceed: Bang Guide* (RegularGearface & Blue)
- **Character Identity:**
  - **Innate:** `Action: Look at the top 2 cards of your deck, draw 1, and discard the other.`
  - **Exceed (`3G`):** `When you Exceed, Strike. Your EX attacks have +1 POW.` | **Overdrive:** `Return all copies in your discard of the card discarded by the Overdrive effect (including that one) to your hand.`
- **Key Strategic Pillars:**
  1. **The Deck-Sifting & EX Assembly Engine:**
     - Bang's Character Action (`Look at top 2, draw 1, discard 1`, plus end-of-turn draw = **see 3 cards and add 2 to hand per turn while filling discard with selective pairs**) is both a card-quality engine and a setup for **Chaos Fist** (*Hyper Shadowstep Strike* boost: `{0} Return 2 copies of the same card from your discard pile to your hand`) and his **Overdrive**.
     - **How to Stack Overdrive for EX Attacks:** When Bang pays `3 Gauge` to Exceed, the **3 specific cards** he chooses from his Gauge to place into his Overdrive area matter enormously! At the start of each of his next turns, when a card is discarded from Overdrive, Bang's Overdrive trigger **returns that card AND its twin copy from his discard pile directly to his hand**!
     - Therefore:
       - When building Gauge on frontside, **put cards into Gauge whose second copy is in your discard pile** (or use your Character Action to pitch the second copy into discard!).
       - When you Exceed (`When you Exceed, Strike`), choose 3 Gauge cards that either have their twin in discard (giving you an **instant 2-card EX pair in hand at the start of your turn**, which also gets `+1 POW` from Bang's Exceed passive, making EX attacks **+2 POW, +1 SPD, +1 ARM, +1 GRD**!) or are high-value Specials/Normals you want back in hand!
  2. **Key Specials & Boosts:**
     - **Bang-Style Shuriken** (`Force Special {1}`, `RNG 2~4, POW 3, SPD 5, Hit: Opponent gets -1 POW and -2 SPD, After: Close 1`): A Speed 5 midrange poke that debuffs the opponent's counterattack by `-1 POW, -2 SPD` (turning opponent *SPD 4/5* responses into *SPD 2/3* so Bang outspeeds or avoids getting stunned!) and closes 1 after. Its boost **Instant Ninpo** (`{0} Discard a Continuous Boost in play and draw 1`) is a strictly upgraded **Tech** that also draws a card!
     - **Unstoppable Palm Thrust** (`RNG 1~2, POW 5, SPD 4, GRD 4, After: If you stunned the opponent, Push 2 and gain 1 Gauge`): Generates **2 Gauge on a stun-hit** (1 from hitting + 1 from the After trigger!). Its boost **Shadow Step** (`{0} [+] Ignore Armor, Ignore Guard. Now: Draw 1`) is a `0 Force` cantrip that grants **both `Ignore Armor` and `Ignore Guard`**, turning *Sweep*, *Assault*, or *EX Cross* into a guaranteed guard-crushing blow!
     - **Set Nail** (*Fatal Eruption* boost: `{1} [+] Before: You may Advance or Retreat 2`): Gives *any* attack an optional `Before: Advance or Retreat 2`, allowing Bang to either cross up / gap-close from R3–4 or retreat out of R1/R2 danger on `Before:` while still hitting with ranged attacks!
     - **Infinite Chaos** (`2G Ultra`, `RNG 1~3, POW 4, SPD 6, Hit: Push or Pull 1, then gain Advantage`): A `2G` `SPD 6` Advantage extender across `RNG 1~3`. Its boost **Puppet** (`{1} [+] +1 SPD. Now: Place a card from your discard on top of your deck, then Strike with a Wild Swing`) lets Bang pick *any* card in his discard pile (including a `3G` **Daifunka** Ultra or a Force Special!) and immediately fire it as a **free, 0-cost `+1 SPD` Wild Swing**!

---

### 4.2 Hakumen (`hakumen`) — *Excess Exceed: Hakumen Guide* (RegularGearface & Banazama)
- **Character Identity:**
  - **Innate:** `After drawing at the end of your turn, add the top card of your deck to your Gauge (face-up).`
  - **Exceed (`8G`):** `When you Exceed, shuffle your discard into your deck. All Gauge costs are reduced to 0 and treated as fully paid.` | **Overdrive:** `Return a card from your Overdrive to your hand.`
- **Key Strategic Pillars:**
  1. **Understanding Hakumen's Mandatory Gauge Tax (`You must spend [1] if able`):**
     - All 5 of Hakumen's Specials (*Enma*, *Guren*, *Renka*, *Yanagi*, *Zantetsu*) have mandatory `Before:` or `Hit:` effects that say **`"You must spend [1] Gauge if able. If you do, ..."`** (and *Zantetsu* spends `[1]` on `Before:` AND `[1]` on `Hit:` for `[2]` total!).
     - Because his Innate adds the top card of his deck to his Gauge at the end of every non-Strike turn, Hakumen passively generates Gauge every time he Moves, Boosts, Prepares, or Changes Cards — **but** every time he Strikes with a Special, he *burns* 1–2 Gauge (and only gets 1 Gauge back if the attack hits!).
     - **Crucial Early/Midgame Lesson:** If your goal is to reach **8 Gauge** to Exceed (or **4 Gauge** for *Kokuujin: Shippu* / *Kokuujin: Yukikaze*), **do NOT spam Specials early**! Striking with Normals (*Grasp*, *Cross*, *Assault*, *Spike*, *Sweep*, *Focus*) costs **0 Gauge** and banks **+1 Gauge on Hit**, whereas striking with *Zantetsu* or *Enma* drains the Gauge you need for your Ultras and Exceed!
     - Conversely, when you have **0 Gauge**, *Enma* (`RNG 1, POW 4, SPD 6, GRD 3`), *Guren* (`RNG 1~4, POW 3, SPD 5`), and *Renka* (`RNG 1~2, POW 4, SPD 4, ARM 1, GRD 3`) can be played for **0 Gauge** as solid vanilla stat sticks!
  2. **Curating the 8-Card Gauge Before Exceeding:**
     - When Hakumen pays `8 Gauge` to Exceed:
       1. His **discard pile is shuffled back into his deck** (without consuming his once-per-game Reshuffle!).
       2. All 8 Gauge cards go into his **Overdrive area**.
       3. At the start of each turn in Exceed Mode, Overdrive **discards 1 card** to the discard pile and **returns 1 card of Hakumen's choice from Overdrive to his hand** (removing **2 cards per turn** from Overdrive).
     - Therefore, the 8 cards in your Gauge when you Exceed should consist of:
       - **4 high-impact cards you want to return directly to your hand** over the 4 Overdrive triggers (specifically **Kokuujin: Shippu**, **Kokuujin: Yukikaze**, **Guren**, **Zantetsu**, or **Zanku**); AND
       - **4 "chaff" cards you are happy to throw into the discard pile** (where they will stay separated from your freshly-shuffled deck!).
  3. **The Two 4-Gauge Ultras (*Kokuujin: Shippu* & *Kokuujin: Yukikaze*):**
     - **Kokuujin: Shippu** (`4G Ultra`, `RNG 1~6, POW 4, SPD 1, ARM 2, GRD 5; Hit, Range 1~2: +4 POW [8 POW]`): Full-screen `2 ARM, 5 GRD` tank that hits for **8 POW at Range 1–2**. Its boost **Kokuujin Ougi: Mugen** (`{1} [+] Stun Immunity. Before: If you were hit, +3 POW and add this to your Gauge`) makes any slow attack completely un-stunnable, adds `+3 POW` when hit first, and **puts Shippu right back into Gauge**!
     - **Kokuujin: Yukikaze** (`4G Ultra`, `RNG 1, POW 0, SPD 2, Stun Immunity, Your life cannot be reduced below 1 during this Strike; Before: If you were hit, +6 POW and Close 8; Hit: Advance 2`): The ultimate counter-parry Ultra. If the opponent hits Hakumen anywhere on the board, *Yukikaze* cannot be stunned, cannot be killed, **teleports up to 8 spaces into Range 1 (`Close 8`), and hits back for 6+ POW**!
     - **Zanku** (*Guren* boost: `{0} [+] Before: Spend up to [3] Gauge for +1 POW each`): In Exceed Mode, because *"All Gauge costs are reduced to 0 and treated as fully paid"*, **Zanku gives +3 POW for 0 Gauge**!

---

### 4.3 Jin Kisaragi (`jin`) — *Jin Kisaragi Guide* (migohunter) & *Excess Exceed: Jin Guide* (RegularGearface, Banazama & PolterGhost)
- **Character Identity:**
  - **Innate:** `When you set your attack, you may spend [1] Gauge to gain "After: Draw 2."`
  - **Exceed (`4G`):** `When you Exceed, draw 2. Hit: The opponent must discard a card. After: Draw 1.` | **Overdrive:** `Draw 1.`
- **Three Distinct Community Playstyle Lines (from the Two Jin Guides):**
  1. **The Banazama Line ("Aggressive Midrange / Blade Revolver & EX Flood"):**
     - Focuses on Jin's Innate (`Spend 1G when setting an attack -> After: Draw 2`) and **Permafrost** (`RNG 1~2, POW 5, SPD 4, Hit: +2 POW if you have more cards in hand than opponent [7 POW!], After: Close 1 and draw 1` — or its boost **Snow Flower Storm**: `{0} [+] +4 GRD, Now: Draw 2`) to maintain a **massive hand size advantage**.
     - Every attack that hits returns 1 Gauge, which immediately pays for the next Strike's `Spend 1G -> After: Draw 2`! As long as Jin hits, he draws **2 cards per Strike** (3 cards on *Permafrost* or *Focus*!) while maintaining constant offensive pressure, flooding his hand with EX pairs and activating *Permafrost*'s `7 POW` condition.
  2. **The PolterGhost Line ("Movement Lock & Corner Trap"):**
     - Centers on **Dual Ice Strike** (`RNG 1~2, POW 3, SPD 3, ARM 3, GRD 3, Hit: Push 2; if opponent is at the edge of the arena, Advantage`) and its boost **Flying Ice Strike** (`{1} [+] The opponent cannot move. At the end of your next turn, add this to your Gauge`).
     - When Jin plays **Flying Ice Strike**, **"The opponent cannot move"** completely disables the opponent's *Move* action AND all self-movement on their attacks (`Before: Advance`, `Before: Close`, `After: Retreat` on *Assault*, *Dive*, *Cross*, *Spiral Arrow*, etc. all move **0 spaces**!).
     - If the opponent is stranded at Range 3–4 when Jin plays **Flying Ice Strike**, their R1/R2 gap-closers (*Assault*, *Dive*) will whiff in place! If they pass instead of striking, **Flying Ice Strike** stays in play through Jin's next turn and **goes into Jin's Gauge at the end of his turn**!
  3. **The migohunter Line ("Resource Denial & Timed Overdrive Snowball"):**
     - Emphasizes timing Jin's **Exceed (`4G`)** when Jin has a mid-sized hand and positional control:
       - Exceeding draws 2 immediately (+1 at end of turn = +3 cards), and at the start of every turn in Overdrive draws 1 more (`Overdrive: Draw 1`).
       - Every hit in Exceed Mode forces the **opponent to discard a card** AND draws Jin 1 card (`After: Draw 1`), which can be stacked with **Sweep** (`Hit: random discard 1`) or **Bitter Cold** (*Ice Fang* boost: `{1} Both players draw or discard until they have 4 cards in hand`) to starve the opponent's hand before locking them down with **Moonsong** (`3G Ultra`, `RNG 2~3, POW 6, SPD 6, Hit: Advantage`) or **Arctic Dungeon** (`4G Astral`, `RNG 1~8, POW 8, SPD 0, GRD = cards in hand, Hit: Opponent discards their entire hand`)!

---

### 4.4 Noel Vermillion (`noel`) — *Excess Exceed: Noel Guide* (RegularGearface & Banazama)
- **Character Identity:**
  - **Innate:** `When you initiate a Strike, you may spend [1] Gauge for +1 SPD.`
  - **Exceed (`4G`):** `When you initiate a Strike, your attack has +1 SPD and "Hit: Advantage."` | **Overdrive:** `Close or Retreat 1.`
- **Key Strategic Pillars:**
  1. **The Initiator-Only Speed & Advantage Machine:**
     - Noel gets **nothing** from her character card on defense: both her Innate (`Spend 1G for +1 SPD`) and her Exceed (`+1 SPD and Hit: Advantage`) trigger **only when Noel initiates a Strike**!
     - Because the Initiator loses Speed ties, Noel uses her `+1 SPD` (and her **6 different `Now: Strike` boosts**!) to break Speed tiers on offense.
     - **Crucial Rule Interaction:** Even while **Exceeded**, Noel provides `+1 SPD and Hit: Advantage` from her Exceed side, whereas in Basic Mode she spends `1G` for `+1 SPD`.
  2. **The "Reload" & "Quick Shot" Advantage Chain Loop:**
     - **Spring Raid** (`RNG 1, POW 3, SPD 7, Before: Close 1, Hit: Push 2`) has the boost **Reload** (`{0} [+] Now: Close 2. Hit: Add this to your Gauge and Advantage`).
     - **Type One** (`RNG 1~2, POW 3, SPD 5, Before: Advance 2; if you Advanced past the opponent, their attacks do not hit you`) has the boost **Quick Shot** (`{0} [+] +1 SPD. Hit: Add this to your Gauge and Advantage`).
     - Notice that **Reload** and **Quick Shot** do **not** say `Now: Strike` — they are `{0}` Continuous Boosts that wait until your next Strike, and when your attack hits, they **go to your Gauge AND grant Advantage** (so you immediately get another turn to play another boost or Strike again, while gaining **2 Gauge per hit**: 1 from the attack + 1 from the boost!).
  3. **Chain Revolver (`noel_bullet_storm` boost) & Exceed Turn-Lock:**
     - **Chain Revolver** (`{0} Look at the opponent's hand, then Strike`) is a **0-Force hand-peek + Strike** on her `3G` Ultra *Bullet Storm*!
     - Once Noel reaches `4 Gauge` and **Exceeds**, **every single initiated Strike that hits grants `Advantage`**! Because regaining your turn via `Advantage` happens during the **same turn** (you do *not* start a new turn and therefore **do NOT tick Overdrive** when you take an Advantage action!), an Exceeded Noel who chains 3–4 hits with Advantage (using *Assault Through*, *Spring Raid*, *Type One*, *Zero-Gun: Fenrir*, *Assault*, *Grasp*, and her `Now: Strike` boosts *Silencer*, *Flash Hider*, *Revolver Blast*, *Chain Revolver*, *Drive Charge*) can execute **an entire 4-Strike combo in a single Overdrive turn without losing a single card from Overdrive**!

---

### 4.5 ν-No. 13 / Nu-13 (`nu13`) — *Excess Exceed: Nu-13 Guide* (RegularGearface & Petersonian)
- **Character Identity:**
  - **Innate:** `When you set your attack, you may spend {1} Force for +3~4 RNG.`
  - **Exceed (`3G`):** `When you Exceed, draw 1. Your attacks have +0~4 RNG and have "Hit: You may Advance 3."` | **Overdrive:** `Retreat 1.`
- **Key Strategic Pillars:**
  1. **Understanding `+3~4 RNG` (Innate) vs. `+0~4 RNG` (Exceed):**
     - As clarified in the FAQ: `+X~Y Range` means **add `X` to Minimum Range and add `Y` to Maximum Range**.
     - Therefore, Nu-13's **Innate** (`Spend {1} Force for +3~4 RNG`) shifts her minimum range out by `+3` and her maximum range out by `+4`:
       - A `Range 1` card (**Grasp**, **Assault**, **Dive**) shifted by `+3~4 RNG` hits at **Range 4~5** (and **cannot** hit at Range 1–3 unless it moves on `Before:`)!
       - Wait: how do `Before: Close/Advance` cards work with `+3~4 RNG`?
         - **Assault** (`RNG 1, Before: Close 2, SPD 5, POW 4, Hit: Advantage`) with `+3~4 RNG` has **Range 4~5** *after* `Before: Close 2` resolves! That means if Nu-13 initiates with `+3~4 RNG` **Assault** from **Range 6 or Range 7**, she `Closes 2` to **Range 4 or Range 5**, hits at **Range 4~5 at Speed 5**, and gains **Advantage** from across the entire board!
         - **Focus** (`RNG 1~2`) with `+3~4 RNG` becomes **Range 4~6** (`SPD 1, POW 4, ARM 2, GRD 5, After: Draw 1`)!
         - **Sweep** (`RNG 1~3`) with `+3~4 RNG` becomes **Range 4~7** (`SPD 2, POW 6, GRD 6, Hit: random discard 1`)!
         - **Spike** (`RNG 2~3`) with `+3~4 RNG` becomes **Range 5~7** (`SPD 3, POW 5, GRD 4, Ignore ARM/GRD`)!
         - **Crescent Saber** (`RNG 2~3, POW 4, SPD 4, Hit: Pull 1; if opponent at R3+, Advantage`) with `+3~4 RNG` hits at **Range 5~7**, pulls 1, and **always gets Advantage** because the opponent is at R4–6 (`>= R3`)!
     - Conversely, in **Exceed Mode**, her passive grants **`+0~4 RNG` for 0 Force** (Minimum Range `+0`, Maximum Range `+4`!), so a `Range 1` attack hits **Range 1~5**, a `Range 1~2` attack hits **Range 1~6**, and a `Range 2~3` attack hits **Range 2~7** for free!
  2. **The Gravity Seed (`nu13_sword_dance` boost) Trap:**
     - **Gravity Seed** (`{0} [+] The opponent cannot move. Cleanup: If you are at Range 3 or more, add this to your Gauge`).
     - Just like Jin's *Flying Ice Strike*, **Gravity Seed** locks the opponent out of moving or using `Before: Advance/Close` gap-closers (*Dive*, *Assault*) while Nu-13 pelts them from Range 4–7 and banks *Sword Dance* into her Gauge during Cleanup!
  3. **The Exceed Mode "Hit: You may Advance 3" Cross-Up:**
     - Why does a zoner's Exceed mode say `"Hit: You may Advance 3"`?
     - Because when Nu-13 is cornered at Range 1 or Range 2, hitting with *any* fast attack (`Grasp`, `Cross`, `Spike Chaser`) lets her **Advance 3 spaces past the opponent on Hit**, swapping sides to escape the corner and putting the opponent at Range 2–4 on the other side! (And when she is already at Range 6–7, she **declines** the optional `Advance 3` so she stays at long range!).

---

### 4.6 Platinum the Trinity (`platinum`) — *Excess Exceed: Platinum Guide* (RegularGearface & ReggiesWarOnEverything)
- **Character Identity:**
  - **Innate:** `Cleanup: You may reveal the top card of your deck. If it has a Continuous Boost, play that boost, then sustain it; otherwise, discard it.`
  - **Exceed (`3G`):** `Cleanup: You may reveal the top card of your deck. If it has a Continuous Boost, play that boost; otherwise, discard it. In either case, you may sustain one of your Continuous Boosts.` | **Overdrive:** `If the discarded card has a Continuous Boost, play that boost.`
- **Key Strategic Pillars:**
  1. **"Wild Boosting" (27 of 29 Deck Cards Have Continuous Boosts!):**
     - Actually, in Platinum's 29-card main deck (16 Normals + 10 Specials + 4 Ultras minus 1 external Astral), **every single Special and Ultra in her kit (14/14)** PLUS **6 of the 16 Normals** (*Grasp/Fierce*, *Spike/Defend*, *Sweep/Light*) have Continuous Boosts (`20/29 = ~69%` of her deck)!
     - Every single Strike — whether Platinum initiated or defended, won or lost — ends with Platinum flipping the top card of her deck during **Cleanup**:
       - In **Innate Mode**, if it is one of those 20 Continuous Boosts, it enters play for **0 Force** AND is **automatically Sustained** (meaning it stays in play for her *next* Strike, AND survives that Strike's Cleanup to remain active for the Strike *after* that too — **two full Strikes of value for free**!).
       - In **Exceed Mode**, instead of only sustaining the newly flipped boost, Platinum can **choose to sustain ANY Continuous Boost she already has in play** (as long as she chose to reveal the top card of her deck, per the FAQ), allowing her to keep a game-warping boost like **Magical Halberd** (`+1~2 RNG, +1 SPD`), **Magical Missile** (`+2 SPD, Before: Retreat 2`), **Magical Bomb** (`-1 SPD, +5 GRD`), or **Defend** (`+2 ARM, +3 GRD`) on the table permanently!
     - **Stacking Overdrive with Continuous Boosts:** Because Platinum's **Overdrive** trigger says *"If the discarded card has a Continuous Boost, play that boost"*, she should **always spend 3 Gauge cards that have Continuous Boosts when Exceeding** so every start-of-turn Overdrive tick puts a free Continuous Boost onto the board!
  2. **Adapting to Double-Edged Wild Boosts (*Magical Missile*, *Magical Hammer*, *Magical Bomb*):**
     - Because Platinum's Cleanup flips boosts semi-randomly off the top of her deck (and sustains them for 2 Strikes!), some of her boosts alter her positioning or stats in ways she must actively build her next Strike around:
       - **Magical Missile** (*Happy Magicka* boost: `[+] +2 SPD. Before: Retreat 2`): Gives a massive `+2 SPD`, **but forces `Before: Retreat 2`**! If you are at Range 2 and play *Grasp* (`RNG 1`), `Before: Retreat 2` pushes you to Range 4 and you whiff! Instead, use **Magical Missile** with wide-range cards (**Dream Sally** `RNG 2~4`, **Mami Circular** `RNG 1~3`, **Miracle Jeanne** `RNG 2~3`, **Spike** `RNG 2~3` from R1 -> retreats to R3 and hits at `SPD 5`!), OR use cards with `Before: Close/Advance` (**Assault** `Before: Close 2`, **Dive** `Before: Advance 3`, **Cure Dot Typhoon** `Before: Advance 1 or 2`) and order the `Before:` effects so you retreat first and close back in (or close after)!
       - **Magical Hammer** (*Mystique Momo* boost: `[+] Before: Pull 2`): Remember that **Pull 2 can pull the opponent PAST you**! If you are at Range 1, `Pull 2` pulls the opponent across you to **Range 1 on the other side**; if you are at Range 2, `Pull 2` pulls them to **Range 1 in front of you**; if you are at Range 3, `Pull 2` pulls them to **Range 1**!
       - **Mystique Momo (Strike side: `RNG 1~2, POW 2, SPD 6, Before: You may discard one of your Continuous Boosts from play for +2 POW`):** Serves as both a fast `4 POW, SPD 6` poke AND an emergency "eject button" to discard an awkward sustained boost (like *Magical Missile* when you're in the corner or *Magical Bomb* `-1 SPD, +5 GRD` when you need Speed)!
  3. **Dramatic Sammy (`plat_dream_sally` / *Dream Sally*) & Miracle Jeanne (`4G Ultra`):**
     - **Dream Sally** (`RNG 2~4, POW 3, SPD 4, Hit: Return your attack to your hand, After: Draw 1`) bounces itself back to hand on Hit (note from the FAQ: because the attack leaves play during `Hit:`, it deals **0 damage** during the damage step and loses its printed `After: Draw 1`, functioning as a repeatable stun-avoiding combo/spacing poke when combined with boost effects!).
     - **Miracle Jeanne** (`4G Ultra`, `RNG 2~3, POW 3, SPD 4, Before: Play up to 2 Continuous Boosts from your discard pile, After: Sustain all your Boosts`): Resurrection bomb that pulls **2 Continuous Boosts out of discard during `Before:`** (applying their stats and `Before:`/`Hit:` effects immediately to *Miracle Jeanne*!) and **Sustains every boost on Platinum's board** for the next Strike!

---

### 4.7 Ragna the Bloodedge (`ragna`) — *Excess Exceed: Ragna Guide* (RegularGearface & Banazama)
- **Character Identity:**
  - **Innate:** `Hit: Gain 1 life.`
  - **Exceed (`4G`):** `When you Exceed, draw 1, Close up to 1, and Strike. Hit: +1 POW and gain 2 life.` | **Overdrive:** `Take 1 non-lethal damage, then you may Push 1.`
- **Key Strategic Pillars:**
  1. **Life as a Resource & The Lifesteal Math:**
     - Every single attack Ragna lands heals **1 life** (`+2 life and +1 POW` in Exceed Mode!). A hit with Ragna creates a **+2 to +3 life swing** over the printed Power of his card:
       - **Blood Scythe** (`RNG 2, POW 4, SPD 3, ARM 2, GRD 2, Hit: Gain 2 life`) heals **3 life on hit** (`2 printed + 1 Innate`, or **4 life and 5 POW** in Exceed Mode!) while absorbing 2 damage with `2 ARM`.
       - **Inferno Divider** (`Force Special {1}`, `RNG 1, POW 5, SPD 6, Before: Close 1`) is an outrageous **Speed 6, Power 5, Range 1–2 gap-closer** that outspeeds and stuns **Assault** (`SPD 5, 0 GRD`) and **Dive** (`SPD 4, 0 GRD`), heals 1–2 life on hit, and only costs `{1}` Force when revealed!
       - **Ragna the Bloodedge** (*Inferno Divider* boost: `{0} [+] +2 POW, +2 GRD. Now: Take 2 non-lethal damage`) and **Blood Kain Idea** (*Carnage Scissors* boost: `{0} [+] +1 POW, +2 SPD. Now: Take 3 non-lethal damage`) spend 2–3 non-lethal life up front for **0 Force** to grant massive stat buffs (`+2 POW/+2 GRD` or `+1 POW/+2 SPD`), which Ragna immediately heals back when the boosted attack lands (especially if paired with **Soul Eater** [*Nightmare Edge* boost: `{0} [+] Now: Draw 2, Hit: Gain 2 life`])!
  2. **The Exceed Initiation Turn (`Draw 1, Close up to 1, Strike`):**
     - Unlike characters who pass their turn to Exceed, Ragna's **Exceed (`4G`)** is a **Close up to 1 + Draw 1 + Mandatory Strike**!
     - Because Ragna can stack **Ragna the Bloodedge** (`+2 POW, +2 GRD`), **Blood Kain Idea** (`+1 POW, +2 SPD`), or **Belial Edge** (`+1 POW, Before: Close 1`) on previous turns and then **Exceed into a Strike**, his Exceed turn hits with `+1 POW` and `+2 life` on top of his active Continuous Boosts!
     - Furthermore, his **Overdrive** (`Take 1 non-lethal damage, then you may Push 1`) gives him free start-of-turn spacing control (`Push 1` to push a Range 1 opponent into **Blood Scythe** / **Spike** Range 2, or decline the Push to stay at Range 1!).

---

### 4.8 Iron Tager (`tager`) — *Excess Exceed: Tager Guide* (RegularGearface & D)
- **Character Identity:**
  - **Innate:** `When you would Advance or Retreat 3 or more, instead move only 2. When you initiate a Strike, you may spend [1] Gauge to Pull 2.`
  - **Exceed (`5G`):** `When you would Advance or Retreat 3 or more, you may instead move only 2. Your attacks have +1 POW and +4 GRD.` | **Overdrive:** `You may Pull 2.`
- **Key Strategic Pillars:**
  1. **How Tager's Movement Cap Rewrites the Shared Normal Deck:**
     - Tager's passive (`When you would Advance or Retreat 3 or more, instead move only 2`) changes his own Normals in ways that catch opponents off guard:
       - **Cross** (`After: Retreat 3`) only retreats **2 spaces** instead of 3! At Range 1, Tager's *Cross* puts him at **Range 3** (inside **Spark Bolt** / **Spike** / **Pull 2 -> R1** range) instead of Range 4!
       - **Run** (*Cross* boost: `Advance 3`) only advances **2 spaces**!
       - **Dive** (`Before: Advance 3`) only advances **2 spaces** in Innate Mode (making *Dive* a **Range 3** attack, or a **Range 2 cross-up** that lands at R1 on the other side with `If side swap, cannot be hit`!).
       - **CRITICAL RULE (from Guide & FAQ Errata):** On his **Exceed side**, the text says `"When you would Advance or Retreat 3 or more, **you may** instead move only 2"`! That means in **Exceed Mode**, Tager can *choose* whether **Dive** advances **2 spaces or 3 spaces**, meaning Exceeded Tager's **Dive** (`6 POW, 4 SPD, 4 GRD` with his Exceed `+1 POW, +4 GRD`!) hits at **Range 2 (crossing over with dodge!), Range 3 (moving 2), AND Range 4 (moving 3)**!
  2. **The `1G -> Pull 2` Initiation Threat & Remember That Pull Can Cross Over:**
     - Whenever Tager has **1 Gauge** and initiates a Strike, he can spend `1G` when setting his attack to **Pull 2** (before cards are revealed and before the opponent sets their response!).
     - Because `Pull 2` can pull the opponent **past Tager**, check the exact distances:
       - From **Range 3**: `Pull 2` pulls the opponent to **Range 1** in front of Tager!
       - From **Range 2**: `Pull 2` pulls the opponent 1 space to R1 and 1 space *past* Tager to **Range 1 on the other side**!
       - From **Range 1**: `Pull 2` pulls the opponent across Tager to **Range 2 on the other side**!
     - Thus, at **Range 2 or Range 3**, any time Tager has `1 Gauge`, the opponent is effectively **already at Range 1** whenever Tager wants them to be!
  3. **Tager's Midrange Secret — He Is NOT Just a Range 1 Grappler:**
     - As D writes in the Tager guide: *"Against dedicated R1 bruisers (Zangief, Potemkin, May), Tager can actually lose pure R1 slugfests before Exceeding. His secret weapon is that his midrange cards are terrifying."*
     - **Spark Bolt** (`Force Special {1}`, `RNG 2~5, POW 5, SPD 4, ARM 1, GRD 5, Ignore Guard`): A `5 POW, 4 SPD, 1 ARM, 5 GRD, Ignore Guard` projectile across `RNG 2~5` that only costs `1 Force` when revealed! Its boost **Voltic Charge** (`{0} Add the top card of your deck to your Gauge and draw 1`) is a **0-Force Ki Charge that also draws a card**!
     - **Atomic Collider** (`RNG 2, POW 4, SPD 5, Before: Pull 1; if opponent is at R2, +2 POW and Advantage`): From **Range 3**, `Before: Pull 1` pulls the opponent to **Range 2**, triggering `+2 POW` (**6 POW at Speed 5!**) and **Advantage**! And its boost **Gale Force** (`{0} [+] Attacks at Range 3 or more do not hit you`) shuts down enemy zoners for `0 Force`.
     - **Wedge Catapult** (`RNG 1~3, POW 4, SPD 1, ARM 2, GRD 4, Hit: Push 1, After: Move 1 or 2`) and its boost **Collider** (`{1} Swap a card from your hand with a card in your Gauge. Take another action`): Tager uses *Voltic Charge* to dump blind deck cards into Gauge, then uses **Collider** to **tutor the best cards out of his Gauge into his hand** without losing his turn!
     - **Genesic Emerald Tager Buster** (`0G+X Ultra`, `RNG 1, POW 5, SPD 3, Before: Spend any amount of Gauge for +2 POW per Gauge`): Can be played for **0 Gauge** as a `5 POW` R1 Special, or dump 3–4 Gauge for **11–13 Power**!

---

### 4.9 Taokaka (`taokaka`) — *Excess Exceed: Taokaka Guide* (RegularGearface & DarkSightBlind)
- **Character Identity:**
  - **Innate:** `When you initiate a Strike with a Wild Swing, your attack has "Before: Advance 2, then you may spend {1} Force to Retreat 2."`
  - **Exceed (`3G`):** `When you initiate a Strike, your attack has "Before: Advance 2, then you may Retreat 2."` | **Overdrive:** `Advance or Retreat 2.`
- **Key Strategic Pillars:**
  1. **Mastering the "Accordion Movement" (`Before: Advance 2, then you may [spend {1} to] Retreat 2`):**
     - When Taokaka initiates a Wild Swing (or *any* Strike while Exceeded, or a Wild Swing triggered by **Imma Beat You Up!** / **Taokaka the Meowst!**), her attack gains `"Before: Advance 2, then you may [spend {1} to] Retreat 2"` **in addition to the revealed card's own `Before:` movement**!
     - Because all `Before:` effects on your attack can be resolved in **any order you choose**, look at the range coverage a single revealed card gets depending on where Taokaka starts and whether she takes the optional `Retreat 2`:
       - **At Range 3:** `Advance 2` moves Taokaka to **Range 1** (so `Range 1` cards like *Grasp*, *Assault*, *Slashy-Slashy!* hit!). If she reveals a `Range 2~3` card like **Spike** (`RNG 2~3`), she resolves `Advance 2` to R1 and then takes `Retreat 2` back to **Range 3** so *Spike* still hits!
       - **At Range 2:** `Advance 2` crosses **past the opponent** to **Range 1 on the other side**! Once she has crossed over to the other side, **"Retreat 2" now moves away from the opponent in the NEW direction**, putting Taokaka at **Range 3 on the other side**! That means from Range 2, `Advance 2` alone puts her at **Range 1** (on the far side), AND `Advance 2 + Retreat 2` puts her at **Range 3** (on the far side), while also triggering *"if you moved past the opponent"* effects on **Dive** (`cannot be hit!`), **Bowling Goes Taokaka!** (`+2 POW, +2 SPD!`), and **Kitty Attack: Halfway!** (`cannot be hit!`)!
       - **At Range 1 (if the opponent is NOT in the corner):** `Advance 2` crosses past the opponent to **Range 2 on the other side** (and `Retreat 2` moves her to **Range 4 on the other side**)!
  2. **Rigging the Top of the Deck for Confirmed Wild Swings:**
     - Taokaka does **not** just gamble blindly on Wild Swings — three of her cards explicitly **stack the top card of her deck** so she knows 100% what her Wild Swing will reveal:
       - **Cat Nap** (*Slashy-Slashy!* boost: `{0} Look at the top 3 cards of your deck; place 1 on top of your deck and 2 into your Gauge`): Generates **2 Gauge AND rigs the top card of your deck for 0 Force**!
       - **Make Friends!** (*Cat Spirit One!* boost: `{0} Place a card from your hand on top of your deck, then move to any space`): Puts any card from your hand (including an Ultra or Special!) on top of your deck AND teleports Taokaka to **any space on the board** for `0 Force`!
       - **Hexa-Edge!** (`2G Ultra`, `RNG 1, POW 5, SPD 4, Before: Advance 3, After: Place a card from your hand on top of your deck, then Advance 3`) and its boost **Taokaka the Meowst!** (`{1} [+] +3 POW. Now: Strike with a Wild Swing`): *Make Friends!* or *Cat Nap* rigs the top card -> next turn, **Taokaka the Meowst!** (`+3 POW, Strike with a Wild Swing`) or **Imma Beat You Up!** (*Cat Dance!* boost: `{0} [+] Now: Strike with a Wild Swing. Hit: Advantage`) fires that rigged card with **+3 POW (or `Hit: Advantage`) AND Taokaka's Innate `Advance 2 / Retreat 2`**!
  3. **Wild Swinging Force Specials & Ultras (`Cat Spirit One!`, `Cat Dance!`, `Hexa-Edge!`):**
     - Remember the FAQ rule: when Taokaka blindly Wild Swings and flips **Cat Spirit One!** (`{1}` Force Special) or **Cat Dance!** / **Hexa-Edge!** (`2G` Ultras):
       - If she **wants** that attack (e.g., *Cat Dance!* at `POW 6, SPD 6` or *Hexa-Edge!* at `POW 5, SPD 4, Advance 3`), she can **pay its cost (`{1}` Force or `2G`) on reveal** and play it with her Wild Swing Innate!
       - If she **cannot afford it OR does not want it** (e.g., it would whiff at the current range), she can **choose NOT to pay its cost**, intentionally invalidating it to draw a fresh replacement Wild Swing from her deck!

---

## 5. Rule & Card Implementation Audit: What the Guides Imply We Got Wrong

Cross-referencing the strategy guides and *Unofficial Exceed FAQ/Errata* against `game/cards.js` and `game/engine.js` uncovered **8 concrete rules/card bugs** (where the current implementation contradicts printed card text or core rules) plus **6 high-impact deferred mechanics** that directly break the core strategies taught in the guides:

### 5.1 Confirmed Rules & Card Bugs in `game/cards.js` and `game/engine.js`

| # | Severity | File & Lines | Bug Description (Expected Rule vs. Actual Code) | Strategic Impact in the Guides |
| :-: | :---: | :--- | :--- | :--- |
| **1** | **CRITICAL** | `game/engine.js:1846, 2970–2979` & `game/cards.js:321, 395, 2786, 2929, 3001, 3320, 3395, 3525, 3583, 3736, 4215, 4357, 4374, 4790` | **`toGaugeIfHitThisStrike` checks whether the boost owner *WAS HIT BY THE OPPONENT* instead of whether the boost owner's *OWN ATTACK HIT THE OPPONENT*!**<br>In `game/engine.js:2970`, `wasHit(player)` checks `firstCtx.hitLanded && firstCtx.defender.id === player.id` (did the opponent hit `player`?), which is passed as `wasHitThisStrike` into `cleanupBoosts` (`line 1846`). That condition is ONLY correct for Zangief's *Thick Skinned* (`spinning_piledriver`) and *Super Armor* (`ultimate_atomic_buster`), whose text says `"After: If you were hit this Strike, add this card to your Gauge."`<br>However, 14 other cards in `game/cards.js` (including Ryu's **Dragon Punch**, Jin's **Overhead**, Noel's **Reload** & **Quick Shot**, Bang's **Nail Guard**, GG **Grasp**, and 8 GGST boosts) say **`"Hit: Add this card to your Gauge"`** (when **your own attack hits**!) and reuse `toGaugeIfHitThisStrike: true`. As a result, when Ryu, Jin, Noel, or Bang outspeed and stun the opponent with those boosts, `wasHit(player)` is `false` and the boost is **wrongly discarded instead of going to Gauge**! Conversely, if they whiff and get hit by the opponent, the boost wrongly goes to Gauge! | Completely breaks Noel's *Reload*/*Quick Shot* Gauge engine, Ryu's *Dragon Punch*, Jin's *Overhead*, Bang's *Nail Guard*, and 9 GGST boosts whenever the attacker outspeeds and stuns the defender. |
| **2** | **CRITICAL** | `game/cards.js:892, 930` | **C. Viper's *Blazing* (`burning_kick`) and *Blasting* (`seismic_hammer`) are marked `continuous: false` despite having `[+]` in `boostText`!**<br>- In `burning_kick` (`line 892`), `boostText` is `"[+] +1 POW, Ignore Armor"`, yet `boost` is `{ force: 0, continuous: false, ignoreArmor: true, resolve(ctx) { ctx.powBonus = (ctx.powBonus || 0) + 1; } }`.<br>- In `seismic_hammer` (`line 930`), `boostText` is `"[+] +1 POW, +5 GRD"`, yet `boost` is `{ force: 1, continuous: false, statMods: { grd: 5 }, resolve(ctx) { ctx.powBonus = (ctx.powBonus || 0) + 1; } }`.<br>Because `continuous: false` is set: (a) `playBoost` immediately discards the card instead of putting it into `player.boostsInPlay`; (b) `ctx.powBonus` inside `playBoost`'s `resolve(ctx)` is thrown away immediately; (c) `statMods` and `ignoreArmor` are never read because `activeBoostMods` only iterates `player.boostsInPlay`; and (d) **C. Viper's Innate/Exceed (`mayStrikeAfterContinuousBoost`), *Burst Time*, *Emergency Combination*, and *Cheater* (`temple_massage`) fail to recognize *Blazing* and *Blasting* as Continuous Boosts!** | The C. Viper guide's #1 bread-and-butter play (*Blazing* -> free Innate/Exceed Strike with `+1 POW, Ignore Armor` into *Seismic Hammer* or *Sweep*) does literally nothing and discards *Burning Kick* without granting a Strike or stats. |
| **3** | **HIGH** | `game/cards.js:1177, 4215` | **Akuma's *Fakeout* (`hyakkishu`) and Jin's *Overhead* (`jin_crystal_strike`) are marked `continuous: false` despite being Continuous `[+]` `Now: Strike` Boosts!**<br>- Jin's *Overhead* (`line 4215`: `"Ignore Armor. Now: Strike. Hit: Add this to your Gauge."`) has `boost: { force: 0, continuous: false, triggersStrike: true, toGaugeIfHitThisStrike: true }` — it is missing `ignoreArmor: true` AND because `continuous: false` is set, it goes straight to discard in `playBoost` before the Strike even starts!<br>- Akuma's *Fakeout* (`line 1177`: `"[+] Now: Strike. The opponent sets their card first. After: Add this card to your Gauge."`) has `continuous: false`, so it is discarded before the Strike instead of staying in `boostsInPlay` and going to Gauge on `After:`. | Per the *Unofficial Exceed FAQ* (§Universal Errata), *Overhead* is explicitly a Continuous Boost that grants `Ignore Armor` during the Strike and goes to Gauge on Hit; *Fakeout* is explicitly marked `[+]` and goes to Gauge on After. |
| **4** | **HIGH** | `game/cards.js:4144, 4173, 4437, 4532, 4565, 4748` | **Season 5 Force Specials are missing their `{1}` Force Attack Cost (`ragna_inferno_divider`, `tao_cat_spirit_one`, `tager_gigantic_driver`, `tager_spark_bolt`, `bang_shuriken`).**<br>`game/cards.js` currently treats all five Season 5 Force Specials as costing `0 Force` when set/revealed as attacks. This violates two core Season 5 rules:<br>1. Playing them from hand requires paying `{1}` Force on reveal to validate (otherwise they are invalid and replaced by a Wild Swing).<br>2. When revealed on a **Wild Swing**, because they have a `{1}` Force cost, the player **may choose whether to pay `{1}` Force to validate them OR decline to pay and intentionally invalidate them** to draw a replacement Wild Swing! | *Inferno Divider* (`SPD 6, POW 5, Close 1`) and *Spark Bolt* (`RNG 2~5, POW 5, SPD 4, ARM 1, GRD 5, Ignore Guard`) have above-curve stats specifically because they cost `{1}` Force on reveal; and the Taokaka/Tager guides rely on optional Wild Swing invalidation. |
| **5** | **HIGH** | `game/cards.js:4392, 4805, 4898` & `game/engine.js:2406–2417` | **Continuous Boost `Before:` Movement Bugs on Platinum's *Magical Missile*, Bang's *Set Nail*, and Noel's *Drive Charge*:**<br>1. **Platinum's *Magical Missile* (`plat_happy_magicka`, `line 4898`):** Printed text is `"[+] +2 SPD. Before: Retreat 2."` Code only has `statMods: { spd: 2 }` and **completely omits `Before: Retreat 2`**!<br>2. **Bang's *Set Nail* (`bang_fatal_eruption`, `line 4805`) & Noel's *Drive Charge* (`noel_zero_gun_fenrir`, `line 4392`):** Both use `grantsNormalsBeforeAdvance: 2`, which `engine.js:2410` and `ai.js:1440` restrict to **`card.type === 'normal'` only** (copied from Cammy's *Slide*, which says *"Your Normals have..."*)! Neither *Set Nail* (`"[+] Before: You may Advance or Retreat 2"`) nor *Drive Charge* (`"[+] Now: Strike. Before: Advance 2"`) is restricted to Normals — they apply to **Specials, Ultras, and Normals**, and *Set Nail* is optional **Advance OR Retreat 2**! | The Platinum guide devotes an entire section to playing around *Magical Missile*'s mandatory `Before: Retreat 2`; Bang's *Set Nail* is meant to reposition his Specials/Ultras (like *Daifunka* and *Hyper Shadowstep Strike*); Noel's *Drive Charge* is meant to advance her Specials (*Assault Through*, *Optic Barrel*) as well as Normals. |
| **6** | **MEDIUM-HIGH** | `game/cards.js:1320, 1344, 1363, 1383` | **Guile's 4 Stat Boosts (*Rationing*, *Patience*, *Precision*, *Vigilance*) use `expireToGaugeAtStartOfNextTurn: true` instead of `expireToGaugeAfterTurns: 1` (end of next turn)!**<br>All 4 cards say `"At the end of your next turn, add this card to your Gauge"` (identical to Cammy's *Skip* and *Acrobatics* and Jin's *Flying Ice Strike*, which correctly use `expireToGaugeAfterTurns: 1`). Because Guile's 4 boosts use `expireToGaugeAtStartOfNextTurn: true`, they **expire at the START of Guile's next turn** before Guile takes his action! | Both Guile guides (*Excess Exceed* and *Is Guile OP?*) emphasize that if the opponent passes/moves instead of striking into Guile, Guile **keeps the stat boost on his own next turn** (so he can initiate a Strike with it OR take a non-Strike action and let it go to Gauge at the **end** of his turn). Expiring at the start of his turn strips the boost before he can Strike with it! |
| **7** | **MEDIUM** | `game/cards.js:5236, 5251–5255` | **Iron Tager's Exceed Mode Movement Cap Is Mandatory in Code Instead of Optional (`"you may instead move only 2"`).**<br>`game/cards.js:5236` prints Tager's Exceed text identically to his Innate text (`"When you would Advance or Retreat 3 or more, instead move only 2"`), and `selfMoveCap()` applies unconditionally. Per the printed Exceed side and *Unofficial Exceed FAQ* (§S5 Errata), Tager's Exceed side reads: `"When you would Advance or Retreat 3 or more, **you may** instead move only 2."` | The Tager guide specifically highlights that in Exceed Mode, Tager can choose to Advance 2 **or** 3 with **Dive** (`6 POW, 4 SPD, 4 GRD`), letting Exceeded Tager's *Dive* hit at **Range 2, Range 3, and Range 4**! |
| **8** | **MEDIUM** | `game/cards.js:5778–5781` & `game/engine.js:2447` | **Chun-Li's Exceed Range Bonus (`+0~1 RNG` per Continuous Boost in play) Is Restricted to Normals Only and Capped at `+1`!**<br>`CHARACTERS.chunli` defines `normalsRangeBonus(player) { return Math.min(player.boostsInPlay.length, 1); }`. However, Chun-Li's Exceed text (`line 5772`) says: `"For each Continuous Boost you have in play, **your attacks** have +0~1 RNG"` — it applies to **all attacks** (Specials and Ultras too, not just Normals!) and scales with **each** Continuous Boost in play (`player.boostsInPlay.length`), not capped at 1! | The Chun-Li guide's Exceed gameplan relies on stacking 2 Continuous Boosts (*Inner Strength*, *Focused Power*, *Repeating Attack*) so *Lightning Legs* (`RNG 1`) and *Spinning Bird Kick* (`RNG 1~2`) reach out to **Range 3–4**. |

---

### 5.2 High-Impact Deferred Card Mechanics That Block Key Guide Archetypes

In addition to the 8 bugs above, the strategy guides revolve around 6 character-defining mechanics currently marked `// DEFERRED` in `game/cards.js`:

1. **Akuma's *Instant Hell Murder* (`wrath_of_the_raging_demon`, `game/cards.js:1237`), *Die One Thousand Deaths!* (`demon_armageddon`, `line 1222`), and *Demon Illusion* (`gohadoken`, `line 1138`):**
   - Currently no-ops (`boost: { force: 0, continuous: true }`). Implementing these in `liveStats` (checking accumulated bonus POW `>= 3` for `+3 SPD`, and doubling positive POW bonuses) and `playBoost` (spend up to 5 non-lethal life to draw 1 per life) unlocks Akuma's entire **Defensive Setplay** archetype from the Akuma guide.
2. **Dan's Zero-Hand-Size Ultra Cost Waiver & *Saikyo Power* (`haoh_gadouken`, `shisso_buraiken`, `game/cards.js:1571, 1590`) & *Legendary Taunt* (`line 1549`):**
   - Checking `player.hand.length === 0` at Ultra cost/validation time (`gaugeCost = 0`) and in `liveStats` (`+4 POW` for *Saikyo Power* when `hand.length === 0`) unlocks the entire **0-Hand-Size Saikyo** archetype from the Dan guide.
3. **M. Bison's *Psycho Power* (`psycho_crusher`, `game/cards.js:1649`), *Nightmare Booster* dodge (`line 1693`), and *Quick Backdash* (`sliding_kick`, `line 1663`) / Sagat's *Quick Backdash* (`low_tiger_shot`, `line 1763`):**
   - Evaluating `+1 POW per card in Gauge (max 5)` dynamically in `liveStats`, granting `bonusAction: true` when `this.range(player, opponent) === 3` after `retreatSelf(..., 2)`, and setting `defender.strikeState.attackDoesNotHit = true` on *Nightmare Booster*'s Critical Hit unlocks the core *King of R3* M. Bison guide.
4. **Chun-Li's *Lightning Legs* / *Repeating Attack* recursion (`game/cards.js:1408`), *Guard Crush* (`kikousho` boost, `line 1461`), and *Kikousho* miss-return-to-hand (`line 1455`):**
   - Returning a copy of `lightning_legs` from `player.discard` to `player.hand` on Hit and adding `ignoreGuard: true, toGaugeOnOwnHit: true` to *Guard Crush* unlocks Chun-Li's signature pressure loop.
5. **Taokaka's Accordion `Retreat 2` after `Advance 2` (`game/cards.js:5218–5229`):**
   - Currently `attackBeforeHook` always executes `advanceSelf(2)` and never offers the optional `Retreat 2` (or `{1}` Force for `Retreat 2` in Innate mode), which prevents Taokaka from hitting with `Range 2~3` cards (*Spike*, *Cross*, *Sweep*, *Cat Trigger!*) at Range 3 or crossing over from Range 2 to Range 3 on the far side.
6. **Hakumen's *Zanku* (`haku_guren` boost, `game/cards.js:5018`) & *Kokuujin: Yukikaze* non-lethal floor (`line 5084`):**
   - Spending up to 3 Gauge (or 0 Gauge in Exceed Mode!) on `Before:` for `+1 to +3 POW` and clamping strike damage so Hakumen's life cannot drop below 1 during *Yukikaze* unlocks Hakumen's signature Exceed burst and counter-parry Ultra.

---

## 6. CPU AI Analysis: What `game/ai.js` & Layers 1–3 Can Learn from These Guides

An audit of `game/ai.js`, `src/ai/`, and `native/src/lib.rs` against the community strategy guides reveals **10 concrete, high-leverage strategic improvements** the CPU AI can learn:

### 6.1 Macro & System-Level AI Lessons

1. **Defensive Wild Swing When Out-Committed ("Taking Ls" & Option Conservation — Marco & normaltowel):**
   - **What the Guides Teach:** When the opponent initiates a Strike with a massive Continuous Boost stack (e.g., `+2 POW/+2 SPD` *True Master*, *Instant Hell Murder*, or multiple boosts) such that every card in your hand has a strongly negative Expected Value (EV), **do NOT throw away your best hand card (or your last copy of *Focus*/*Spike*) to lose the exchange anyway**. Instead, **Wild Swing on defense** to preserve your hand for your counter-turn (or set *Block* only if the damage saved per Force + guaranteed Gauge exceeds *Parry*'s boost value).
   - **Current AI Behavior (`game/ai.js:885–1060`):** `chooseDefenseCard` compares `wildSwingExpectedValue` directly against the best hand card's immediate single-strike EV (`bestScore`), without accounting for the **opportunity cost of losing the hand card** (and revealing/depleting one of only 2 copies of that card in the deck cycle!).
   - **Actionable AI Improvement:** Subtract a **hand-card retention / option-bleed value** (`cardRetentionCost(card, player)` — higher for the last remaining live copy of *Focus*, *Spike*, *Shoryuken*, or a key Special/Ultra, and higher when the card still loses the exchange / gets stunned) from hand-card defense scores when comparing against `wildSwingExpectedValue`.

2. **Taximeta & Punishing `Prepare` Without Blindly Initiating into a 7-Card Hand (Marco):**
   - **What the Guides Teach:** Prepare is a low-tempo action that gives the opponent a 6–7 card hand (80%+ EX pair probability) and defensive Speed-tie priority. Initiating a mediocre unboosted Strike into a 7-card opponent lets them crush you with an EX defense while you skip your end-of-turn draw. Instead, when the opponent is at 6–7 cards (or has an active boost at a non-threatening distance), playing a **0-Force self-replacing Continuous Boost** (*Now: Draw 1* / end-of-turn Gauge boost), taking a **Character Action**, or **Moving to optimal range** forces the opponent to either initiate into *your* defense or overdraw and discard at end of turn.
   - **Actionable AI Improvement:** In `game/ai.js`'s turn-action planner (`chooseTurnAction` / lookahead evaluator), penalize unboosted low-EV Strike initiation when `oppPublic.handCount >= 6` and reward "Taximeta" actions (playing a Continuous Boost with `nowDraw` / `expireToGaugeAfterTurns`, or taking a resource-positive Character Action) that pass the turn while keeping the end-of-turn draw.

3. **Smart `Parry` (*Block* Boost) & `Reading` (*Focus* Boost) Card-Naming Using Public Zone + Hand-Reveal Memory (*EXCEED Theory* — "Parry Exodia"):**
   - **What the Guides Teach:** Never name a card with **Parry** or **Reading** that already has both copies visible in `Discard + Gauge + Boosts + Overdrive + Sealed`! And once **Parry**, **Intimidate** (*Flying Power Bomb* boost), **Chain Revolver** (*Bullet Storm* boost), or a missed **Reading** reveals the opponent's hand (`recordHandReveal`), the AI knows the exact cards in the opponent's hand (`knownHandUids` / `oppPublic.knownHand`):
     - With **Parry**, name the highest-threat card known to be in their hand (or highest-probability live card at the current range).
     - With **Reading** (*Focus* boost), either name a Normal **known to be in their hand** that your chosen attack cleanly stuns, OR name a Normal **known NOT to be in their hand** so they are forced to reveal their hand and cannot set any Normal from hand!

4. **Season 5 Manual Reshuffle Timing for Astral Heat (`Burst`: `Draw 2, Seal this, Take another action`):**
   - **What the Guides Teach:** Every Season 5 guide emphasizes that a BlazBlue character's **Manual Reshuffle** is **NOT** just an empty-deck emergency button — taking Manual Reshuffle puts your **Astral Heat** into your hand at end of turn, and playing its `{0}` boost **Burst** on a subsequent turn draws 2 cards and gives you your action back!
   - **Current AI Behavior (`game/ai.js:3506`):** Currently `ai.js` only considers `{ type: 'reshuffle' }` when `mePublicFull.deck.length <= 1 && mePublicFull.discard.length >= 3`.
   - **Actionable AI Improvement:** For Season 5 fighters (`player.astralCard != null` / `usesOverdrive`), allow the AI to value taking a **proactive Manual Reshuffle** when `deck.length <= 6–8`, `discard.length >= 8`, and neither player is in immediate Strike checkmate, recognizing that Manual Reshuffle yields **Burst** (`+2 cards + bonus action`) or a late-game Astral checkmate (*Arctic Dungeon*, *Akumetsu*, *Black Onslaught*).

---

### 6.2 Character-Specific AI Heuristics Directly Taught by the Guides

5. **Sagat Face-Up Strike Discipline (`canGoFaceUp`):**
   - **Guide Rule:** Because initiating face-up (`+1 SPD` / `+1 POW, +1 SPD`) reveals your exact card to the opponent *before* they pick their defense card, **never initiate face-up unless the face-up attack beats or trades favorably against the opponent's best possible response** (i.e., compare the worst-case response against the face-up card vs. the expected response against a hidden face-down card!).
6. **Cammy Corner-Trap Avoidance & Cross-Up Range Evaluation:**
   - **Guide Rule:** Cammy's AI must penalize `Before: Advance N` Specials (*Dive Kick*, *Cannonball*, *Spiral Arrow*, *Razor's Edge Slicer*) when the opponent is on **Space 1 or Space 9 (the corner)** and `distance > 1`, because she cannot move past a cornered opponent to trigger `sideSwapRangeInclude`! Conversely, when the opponent has 1–3 open spaces behind them, Cammy's AI should prioritize **Cannonball** (`Pull 3, Advantage`) and **Dive Kick** (`After: R1 immunity`) at Range 2–3.
7. **Vega Corner-Seeking & Corner-Retention Positioning:**
   - **Guide Rule:** Vega's AI should strongly weight ending movement / boosts on **Space 1 or Space 9** (`isAtEdge(player)`), prioritize **Acrobatic Assault** (*Flying Barcelona* boost) when away from the corner with Specials in hand, and sustain **Claw** / **Mask** whenever `{1}` Force is available.
8. **Guile's End-of-Turn Gauge Battery Loop & Exceeded Change-Cards-into-Strike:**
   - **Guide Rule:** Guile's AI should prioritize playing *Rationing*, *Patience*, *Precision*, and *Vigilance* (`0 Force`, `Now: Draw 1`, expires to Gauge at end of next turn) in neutral, and always spend **exactly 1 Gauge** (never 0, rarely 2+) whenever taking the **Change Cards** action to trigger his `+2 Force` bonus (and his free post-Change Strike when Exceeded!).
9. **Season 5 Overdrive Card Selection (Bang, Platinum, Hakumen):**
   - **Guide Rule:** When `doExceed` spends Gauge into `player.overdrive`, `spendGauge` currently pops cards arbitrarily from `player.gauge`. Instead, the AI (and engine helper) should select **which** Gauge cards go into Overdrive based on the character's Overdrive trigger:
     - **Bang:** Pick Gauge cards that have a matching copy in `player.discard` (so Overdrive returns pairs to hand for EX attacks!).
     - **Platinum:** Pick Gauge cards with `card.boost.continuous === true` (so Overdrive plays them as free Continuous Boosts!).
     - **Hakumen:** Pick 4 high-value attacks/ultras to recur to hand paired with 4 low-value cards to discard.
10. **Hakumen Frontside Gauge Conservation & Nu-13 `+3~4 RNG` vs. `+0~4 RNG` Spacing:**
    - **Guide Rule (Hakumen):** Do not set Gauge-draining Specials (*Enma*, *Guren*, *Renka*, *Yanagi*, *Zantetsu*) when saving toward `4G` (Ultras) or `8G` (Exceed) if a Normal (*Grasp*, *Cross*, *Assault*, *Spike*, *Sweep*, *Focus*) wins or trades cleanly for `0 Gauge`.
    - **Guide Rule (Nu-13):** Only pay `{1}` Force for her Innate `+3~4 RNG` when the opponent is at **Range 4–7** (or Range 6–7 with `Before: Close 2` *Assault*); never pay `{1}` Force for `+3~4 RNG` at Range 1–3 because increasing minimum range by `+3` makes the attack **whiff at close range**!
