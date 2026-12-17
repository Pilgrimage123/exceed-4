# Exceed Fighting System — Video Strategy Guides, Unread Character Guides, Boost Resolution, Rules Audit & CPU AI Analysis

> **Reference Scope Note:** Community Exceed strategy & Boost-to-Strike reference compilation. For authoritative card stats/rules see `game/cards.js` and [cards-and-rules-external-audit.md](./cards-and-rules-external-audit.md); for active AI architecture (superseding legacy `game/ai.js` notes below) see [ADR-0014](./adr/0014-modern-js-ts-planner-on-headless-rules-oracle.md).

> **Companion Document Notice:** This document covers **only** guides linked from [Tirankin's Compiled List of Strategy Guides (BGG Thread #2124941)](https://boardgamegeek.com/thread/2124941/compiled-list-of-strategy-guides) (via its synced community mirror at `playexceed.com/guides/main.html`) that were **not** already compiled in:
> - [`docs/guilty-gear-strive-strategy-guides.md`](./guilty-gear-strive-strategy-guides.md) (all 20 Season 7 *Guilty Gear -Strive-* *Excess Exceed* text guides + Boost tables), and
> - [`docs/exceed-strategy-guides-and-ai-analysis.md`](./exceed-strategy-guides-and-ai-analysis.md) (general text essays + Season 3 & Season 5 text guides).
>
> Guides for fighters not present in `game/cards.js` (Seasons 1, 2, 4, 6, and absent Season 5 fighters such as Carl, Hazama, Kokonoe, Litchi, Nine, Rachel, Arakune) are excluded. Every card stat, Boost mapping, rule bug, and CPU AI finding below has been verified directly against the current `game/cards.js`, `game/engine.js`, and `game/ai.js`.

---

## 1. Scope, Coverage & Source Provenance

### 1.1 Newly Mined YouTube Video Guides (22 Videos — Verbatim Transcripts Extracted)

#### General Strategy Videos (15)
| # | Title | Creator(s) | Core Focus |
| :-: | :--- | :--- | :--- |
| 1 | *The #1 Exceed Fundamental* | fakey | The **High Ground** principle (take / press / equalize advantage) |
| 2 | *EXCEED Tips: Change Cards* | D (Tirankin) & Decepticle | When *Change Cards* outperforms *Prepare* (filtering threats under live pressure) |
| 3 | *EXCEED Tips: "Disrespect"* | D (Tirankin) & Decepticle | Why slow-defense predictability gets farmed by *Spike*/mid-speeds; defending on-curve |
| 4 | *EXCEED Tips: Defensive Heuristics* | D (Tirankin) & Decepticle | Threat filtering, **Best Best Case** pruning, when to Wild Swing vs. defend |
| 5 | *EXCEED Tips: Players & Playstyles* | D (Tirankin) & Decepticle | Calculated aggression vs. risk-aversion ("making them have it") |
| 6 | *EXCEED Fighting System: Understanding the Basics* | Biletsky | Normal card roles, Speed 7→0 ladder, avoiding mental-enumeration paralysis |
| 7 | *EXCEED Fighting System: Understanding Attack Shapes* | Biletsky | Archetype compression (*Sweep*-like, *Assault*-like, *Spike*-like, *Grasp*-like), Turn-1 *Cross* check |
| 8 | *EXCEED Fighting System: Understanding Boosting Stats* | Biletsky | Speed-on-Slows vs. Power-on-Fasts, **expanding the Speed ceiling** via R1 entry |
| 9 | *[LUYG] D: The Speed Curve* | D (Tirankin) | Formal Speed Curve (R1=7, R2=6, R3=5, R4=4), Fast/Mid/Slow classification, *"Never EX Block"* |
| 10 | *[LUYG] The Fireball Meta & Power Budget* | Bluellama1 & D (Tirankin) | Range 6–8 zoning, why **Crossing vs. Sagat** is fatal, evaluating kit power budgets |
| 11 | *Basic Exceed Ramblin' 1/4: Breakpoints* | RegularGearface | The **Power/Guard Ruler** (Even = defensive walls, Odd = offensive thresholds) |
| 12 | *Basic Exceed Ramblin' 2/4: The Speed Triangle* | RegularGearface | Fast > Mid > Slow > Fast triangle and how boosts warp each vertex |
| 13 | *Basic Exceed Ramblin' 3/4: Spacing & Corner* | RegularGearface | **Empty Crossing**, corner traps, why Cross requires back-space, board control |
| 14 | *Basic Exceed Ramblin' 4/4: Offense & Defense* | RegularGearface | Initiative value, using opponent's Strikes to set your next board state, Tempo |
| 15 | *Basic Exceed Ramblin' 5/4: Boosts* | RegularGearface | Boost economy, opportunity cost, **Season 5 Overdrive** corner-lock & clock-stalling |

#### Unread In-Game Character Video Guides (7)
| # | Fighter (`key`) | Title | Creator(s) |
| :-: | :--- | :--- | :--- |
| 16 | **Ken** (`ken`) | *Excess Exceed: More Ken Than You Require (With Blue!)* | RegularGearface & Blue |
| 17 | **Zangief** (`zangief`) | *Excess Exceed: More Zangief Than You Require (With D!)* | RegularGearface & D (Tirankin) |
| 18 | **M. Bison** (`mbison`) | *Excess Exceed: More Bison Than You Require (With Polter!)* | RegularGearface & Polter |
| 19 | **M. Bison** (`mbison`) | *Exceed: M. Bison's Power Budget* | D (Tirankin) |
| 20 | **Sagat** (`sagat`) | *Exceed: Sagat's Power Budget* | D (Tirankin) |
| 21 | **Sagat** (`sagat`) | *Why Sagat is just better than Nine* | Seamster (Moriatti) |
| 22 | **C. Viper** (`cviper`) | *Exceed: C. Viper's Power Budget* | D (Tirankin) |

### 1.2 Transparency Note on BoardGameGeek-Only Threads
Direct automated requests to `boardgamegeek.com` are blocked by Cloudflare (`HTTP 403`) from this environment, and the Wayback Machine only archived the empty Angular shell for those URLs. The following **7 unread BGG-only text threads** (for general strategy or in-game fighters whose primary guides were already covered elsewhere) could **not** be fetched verbatim and are **not** fabricated here:
- *Mulligans For Scrubs* (LanceyAce, BGG thread)
- *Go with the Flow(chart): Ken Exceed Strategy Guide* (LanceyAce) & *Exceed Strategy Discussion — Ken Masters* (Saint Gaming) — Ken's strategy is instead thoroughly covered via his full 2-hour *Excess Exceed* video transcript (§4.1).
- *The Heart of Battle: The Ryu Exceed Guide* (LanceyAce) — Ryu was already covered in `docs/exceed-strategy-guides-and-ai-analysis.md`.
- *Exceed Strategy Discussion — Cammy* (Saint Gaming) — Cammy was already covered in `docs/exceed-strategy-guides-and-ai-analysis.md`.
- *Jin Kisaragi: A Quickstart Guide* & *Ragna the Bloodedge: A Quickstart Guide* (Jay Green) — Both Jin and Ragna were already covered in `docs/exceed-strategy-guides-and-ai-analysis.md`.

---

## 2. Unfamiliar Boost Name → Strike Card Resolution & Corrections

### 2.1 Corrections to Earlier Boost Mappings (`docs/exceed-strategy-guides-and-ai-analysis.md`)
Direct cross-verification against D (Tirankin)'s *Power Budget* videos and live `game/cards.js` revealed **6 factual discrepancies** in the older companion document's Season 3 Boost table:

| Fighter | Strike Card (`key`) | Earlier Doc (Incorrect / Outdated) | **Verified Actual Boost Name & Effect (`game/cards.js` + Videos)** |
| :--- | :--- | :--- | :--- |
| **C. Viper** | **Thunder Knuckle** (`thunder_knuckle`) | "Thunderous" (`+1 SPD, +2 ARM`) | **Electrifying** — `{0}` `[+]` `Hit: Spend up to {4} Force; +1 POW each.` (`L948`) |
| **C. Viper** | **Emergency Combination** (`emergency_combination`) | "Stylish" (`Draw 3, Gauge, bonus action`) | **Hidden Weapons** — `{1}` Instant: `Draw 2 cards. Add this card to your Gauge.` (`L898`) |
| **C. Viper** | **Burning Dance** (`burning_dance`, `3G` Ultra) | "Full Power!" (`2G`, `{1}`, `+3/+3 POW, Draw 1`) | **Stylish** — `{0}` `[+]` `Opponent has +3 POW. Now: Draw 3. Take another action.` (`L961`) |
| **C. Viper** | **Burst Time** (`burst_time`, `4G` Ultra) | "High Jump" (`3G`, `Move up to 4`) | **Exoskeleton** — `{0}` `[+]` `+3 Armor and +1 Guard.` *(Verified via Exceed Wiki & live TTS reading; `game/cards.js:975–978` has **two** bugs: missing `statMods: { arm: 3, grd: 1 }` AND a bogus `Cleanup: spend {1} to sustain` clause copied from Vega!)* |
| **M. Bison** | **Devil Reverse** (`devil_reverse`) | `draw 4 cards` (omitted Gauge clause) | **Bison Dollars** — `{0}` Instant: `If the opponent has more cards in hand than you, draw 3. Add this card to your Gauge.` (`L1561`) |
| **M. Bison** | **Head Stomp** (`head_stomp_mbison`) | Key listed as `head_stomp` | Actual key is `head_stomp_mbison` (`L1576`); Boost **Unstoppable** (`{1}` `[+]` `Stun Immunity. Your attacks are Critical.`) |

### 2.2 Complete Boost → Strike Reference for All Newly Mined Guides

#### Universal Season 1–5 Normals (Verified Against Exceed Wiki `Season 1-5 Normals` & `game/cards.js:78–186`)
| Unfamiliar Boost Name | Normal Strike Card (`key`) | Attack Stats | Cost & Type | Exact Boost Effect |
| :--- | :--- | :---: | :---: | :--- |
| **Fierce** | **Grasp** (`grasp`) | `R1, 3P/7S/0A/0G` | `{0}` `[+]` | `[+] +2 Power.` |
| **Run** | **Cross** (`cross`) | `R1–2, 3P/6S/0A/0G` | `{0}` Instant | `Advance up to 3.` |
| **Backstep** | **Assault** (`assault`) | `R1, 4P/5S/0A/0G` | `{0}` Instant | `Retreat up to 4.` |
| **Tech** | **Dive** (`dive`) | `R1, 5P/4S/0A/0G` | `{0}` Instant | `Choose and discard a Boost from play.` |
| **Defend** | **Spike** (`spike`) | `R2–3, 5P/3S/0A/4G` | `{0}` `[+]` | `[+] +1 Armor and +3 Guard.` |
| **Light** | **Sweep** (`sweep`) | `R1–3, 6P/2S/0A/6G` | `{0}` `[+]` | `[+] +2 Speed.` |
| **Reading** | **Focus** (`focus`) | `R1–2, 4P/1S/2A/5G` | `{0}` Instant | `Name a Normal Attack, then Strike. The opponent must Strike with that card, or reveal a hand without any.` |
| **Parry** | **Block** (`block`) | `N/A, 0S/2A/3G` | `{0}` Instant | `Name a card. The opponent must discard a copy of that card, or reveal a hand without any.` |

#### Character Boosts Referenced in Newly Mined Character Videos
| Fighter (`key`) | Boost Name (and Colloquial Video Aliases) | Parent Strike Card (`key`) | Type | Cost & Type | Exact Effect (`game/cards.js`) |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Ken** (`ken`) | **Ki Charge** | **Axe Kick** (`axe_kick`) | Special | `{0}` Instant | `Add this card to your Gauge.` |
| **Ken** (`ken`) | **Overpower** | **Hadoken** (`hadoken_ken`) | Special | `{0}` `[+]` | `[+] +1 Power. Now: Strike.` |
| **Ken** (`ken`) | **Custom Combo** *(also called "Master" / "Draw 2 Advantage" in `cv39`)* | **Knee Bash** (`knee_bash`) | Special | `{0}` `[+]` | `[+] Now: Draw 2. Hit: Advantage.` |
| **Ken** (`ken`) | **Burning Passion** | **Shoryuken** (`shoryuken_ken`) | Special | `{0}` `[+]` | `[+] +1 Speed. Now: Draw 1.` |
| **Ken** (`ken`) | **Quick Attack** | **Tatsumaki Senpukyaku** (`tatsumaki_ken`) | Special | `{0}` `[+]` | `[+] +1 Speed. Now: Strike.` |
| **Ken** (`ken`) | **True Master** *(colloquially "your Master" in `cv39`)* | **Guren Senpukyaku** (`guren_senpukyaku`) | Ultra (`3G`) | `{1}` `[+]` | `[+] +2 Power, +2 Speed.` |
| **Ken** (`ken`) | **Rushdown Style** | **Shinryuken** (`shinryuken`) | Ultra (`4G`) | `{1}` Instant | `Close 3, then Strike.` |
| **Zangief** (`zangief`) | **Siberian Fortitude** | **Atomic Suplex** (`atomic_suplex`) | Special | `{1}` `[+]` | `[+] +2 Armor. Now: Close 2.` |
| **Zangief** (`zangief`) | **Reach** | **Banishing Flat** (`banishing_flat`) | Special | `{1}` `[+]` | `[+] +0~1 Range. Now: Strike.` |
| **Zangief** (`zangief`) | **Ki Charge** | **Double Lariat** (`double_lariat`) | Special | `{0}` Instant | `Add this card to your Gauge.` |
| **Zangief** (`zangief`) | **Intimidate** | **Flying Power Bomb** (`flying_power_bomb`) | Special | `{0}` Instant | `Name a Range. Opponent discards a card including that Range or reveals hand.` |
| **Zangief** (`zangief`) | **Thick Skinned** | **Spinning Piledriver** (`spinning_piledriver`) | Special | `{0}` `[+]` | `[+] +2 Armor. After: If you were hit this Strike, add this card to your Gauge.` |
| **Zangief** (`zangief`) | **Jump In** | **Siberian Blizzard** (`siberian_blizzard`) | Ultra (`3G`) | `{0}` Instant | `Advance 1 and draw 3.` |
| **Zangief** (`zangief`) | **Super Armor** | **Ultimate Atomic Buster** (`ultimate_atomic_buster`) | Ultra (`4G`) | `{0}` `[+]` | `[+] +1 Power, Stun Immunity. After: If you were hit this Strike, add this card to your Gauge.` |
| **M. Bison** (`mbison`) | **Bison Dollars** | **Devil Reverse** (`devil_reverse`) | Special | `{0}` Instant | `If opponent has more cards in hand than you, draw 3. Add this card to your Gauge.` |
| **M. Bison** (`mbison`) | **Unstoppable** | **Head Stomp** (`head_stomp_mbison`) | Special | `{1}` `[+]` | `[+] Stun Immunity. Your attacks are Critical.` |
| **M. Bison** (`mbison`) | **Psycho Power** | **Psycho Crusher** (`psycho_crusher`) | Special | `{1}` `[+]` | `[+] +1 POW for each card in your Gauge (max 5).` |
| **M. Bison** (`mbison`) | **Quick Backdash** | **Sliding Kick** (`sliding_kick`) | Special | `{0}` Instant | `Retreat 2. If you are at Range 3, take another action.` |
| **M. Bison** (`mbison`) | **Shadaloo Intelligence** *(referred to as "Reading" in `cv41`)* | **Somersault Skull Diver** (`somersault_skull_diver`) | Special | `{0}` Instant | `Name a card. Opponent discards it or reveals hand; if discarded, Strike.` *(currently no-op in `cards.js`)* |
| **M. Bison** (`mbison`) | **Psycho Booster** | **Nightmare Booster** (`nightmare_booster`) | Ultra (`3G`) | `{0}` Instant | `Reveal your hand. Add the top 3 cards of discard to Gauge.` |
| **M. Bison** (`mbison`) | **Bison Teleport** | **Psycho Punisher** (`psycho_punisher`) | Ultra (`3G`) | `{0}` Instant | `Move up to 5.` |
| **Sagat** (`sagat`) | **Anger Charge** | **Low Step Kick** (`low_step_kick`) | Special | `{0}` `[+]` | `[+] If your next attack is "Tiger Uppercut", +2 POW, +2 SPD, +2 GRD, Critical.` *(currently no-op in `cards.js`)* |
| **Sagat** (`sagat`) | **Quick Backdash** | **Low Tiger Shot** (`low_tiger_shot`) | Special | `{0}` Instant | `Retreat 2. If you are at Range 3, take another action.` |
| **Sagat** (`sagat`) | **Spite** | **Tiger Knee** (`tiger_knee`) | Special | `{0}` `[+]` | `[+] +1 Speed. Hit: Add this card to your Gauge.` |
| **Sagat** (`sagat`) | **Reach** | **Tiger Shot** (`tiger_shot`) | Special | `{1}` `[+]` | `[+] +0~1 Range. Now: Strike.` |
| **Sagat** (`sagat`) | **Terrifying** | **Tiger Uppercut** (`tiger_uppercut`) | Special | `{1}` Instant | `If opponent is at Range 1, they discard 2 at random. Then, Strike.` |
| **Sagat** (`sagat`) | **Swift Destruction** | **Tiger Cannon** (`tiger_cannon`) | Ultra (`4G`) | `{1}` `[+]` | `[+] +4 SPD.` |
| **Sagat** (`sagat`) | **Massive** | **Tiger Destruction** (`tiger_destruction`) | Ultra (`2G`) | `{0}` `[+]` | `[+] +0~1 RNG, +2 ARM, +2 GRD.` |
| **C. Viper** (`cviper`) | **Blazing** | **Burning Kick** (`burning_kick`) | Special | `{0}` `[+]` | `[+] +1 POW, Ignore Armor.` |
| **C. Viper** (`cviper`) | **Hidden Weapons** | **Emergency Combination** (`emergency_combination`) | Special | `{1}` Instant | `Draw 2 cards. Add this card to your Gauge.` |
| **C. Viper** (`cviper`) | **Blasting** | **Seismic Hammer** (`seismic_hammer`) | Special | `{1}` `[+]` | `[+] +1 POW, +5 GRD.` |
| **C. Viper** (`cviper`) | **Cheater** | **Temple Massage** (`temple_massage`) | Special | `{0}` Instant | `Search discard for a Continuous Boost. You may play it, paying costs.` |
| **C. Viper** (`cviper`) | **Electrifying** | **Thunder Knuckle** (`thunder_knuckle`) | Special | `{0}` `[+]` | `[+] Hit: Spend up to {4} Force; +1 POW each.` |
| **C. Viper** (`cviper`) | **Stylish** | **Burning Dance** (`burning_dance`) | Ultra (`3G`) | `{0}` `[+]` | `[+] Opponent has +3 POW. Now: Draw 3. Take another action.` |
| **C. Viper** (`cviper`) | **Exoskeleton** | **Burst Time** (`burst_time`) | Ultra (`4G`) | `{0}` `[+]` | `[+] +3 Armor and +1 Guard.` *(Verified via Exceed Wiki & `cv33`; `cards.js:975–978` lacks `statMods` and has a bogus sustain clause!)* |

---

## 3. General Strategy Video Guides (15 Videos Distilled)

### 3.1 *The #1 Exceed Fundamental — The High Ground* (fakey)
A unified decision-loop framework that simplifies neutral turns into three states:
1. **You HAVE the High Ground** (better Continuous Boosts, superior Range band, Gauge/Crit advantage, or opponent cornered/low hand) → **STRIKE NOW.** Do **not** greedily stack another boost and hand the opponent a free turn to *Tech*, *Retreat*, or equalize. Every extra setup turn when you already win the Strike matrix leaks tempo and invites counter-play.
2. **Board State is EQUAL** → **TAKE the High Ground** (play a Continuous Boost, step to your optimal range band, build Gauge, or *Prepare* to widen hand equity). Avoid flipping coin-flip Strikes at neutral unless you have a decisive hand/speed read.
3. **Opponent HAS the High Ground** → **EQUALIZE before Striking** (never voluntarily initiate a Strike into an opponent's superior board state). The four core equalization tools are:
   - **Strip their advantage:** *Tech* (*Dive* boost) to remove their Continuous Boost.
   - **Counter-boost:** Match or exceed their breakpoint (e.g., *Defend* `+1 ARM/+3 GRD` or *Light* `+2 SPD`).
   - **Change the Range:** Move out of their threatening range band (or **expand the Speed ceiling** by stepping into Range 1 — see §3.3).
   - **Deny value defensively:** If they force the Strike before you can equalize, use *Empty Cross*, *Block*, or *Wild Swing* ("Take the L") to deny their multi-card/Gauge payout at minimal cost.

### 3.2 *EXCEED Tips* Series (D / Tirankin & Decepticle — 4 Videos)

#### A. *Change Cards*
- **Prepare vs. Change Cards:** *Prepare* (`Draw 1`) is card-positive (+1 card) and is strictly superior in **low-pressure neutral** (neither player has an imminent winning Strike).
- **When Change Cards Wins:** Use *Change Cards* (spend `{X}` Force to draw `X+1` cards, or pitch dead cards to dig deeper) **specifically when the opponent is actively threatening a high-EV / lethal Strike at the current board state and your current hand lacks a live answer.**
- **Key Insight:** Digging 2–3 cards deep into your deck costs hand equity long-term, so it is a *tactical emergency filter* — only worth doing when surviving or flipping the *very next* Strike is worth more than raw card count (or when cycling known-dead cards after a reveal/*Reading*/*Parry*).

#### B. *"Disrespect"*
- **What "Disrespect" Means:** Playing a **Mid-Speed / high-Power punish** (like *Spike* at Range 2–3, `5 POW, 3 SPD, 4 GRD, Ignore Armor & Ignore Guard`) that loses cleanly to Fast attacks (*Assault*, *Cross*, *Grasp*) *specifically* to punish opponents who habitually defend with Slows (*Focus*, *Sweep*, *Block*).
- **Core Lesson:** Pure "play safe / defend with Slows" heuristics are exploitable! Against an opponent who refuses to throw Fast attacks when defending (or always defaults to *Focus*/*Sweep*), **Spike** (`5 POW, Ignore Armor, Ignore Guard`) blows straight through **both** *Focus* (`2 ARM, 5 GRD`) and *Sweep* (`6 GRD`), stunning them cleanly for 5 unanswered damage! **Defending "on-curve" (mixing Fast answers and Mid-Speed answers, not just Slows)** prevents the opponent from freely throwing greedy mid-speed powerhouses that lose to Fast attacks.

#### C. *Defensive Heuristics*
When the opponent initiates a Strike (especially with boosts or Gauge up), resolve your defense in a strict 3-step filter:
1. **List the Opponent's Real Threats** (cards still unseen in their deck/hand that hit at this range, weighted by their boosts and Gauge).
2. **Eliminate Unbeatable Threats ("Best Best Case" Pruning):** If the opponent has one "god-hand" card (e.g., an Ultra or Boosted Special) that **beats every single card in your hand**, **stop trying to play around it!** Either:
   - **Wild Swing** ("Take the L") if *most* of their likely threats beat your hand (saving your real cards for the counter-turn), OR
   - **Ignore the unbeatable threat** and select the card in your hand that maximizes your outcome against the **remaining beatable threats** ("Best Best Case"). Splitting the difference with a lukewarm card that still loses to the unbeatable threat *and* trades badly into the beatable threats is the #1 defensive mistake.
3. **Preserve Post-Strike Tempo:** When defending against a non-Advantage attack, **it will be your turn next.** Favor defensive choices that leave you at *your* preferred range band with cards in hand rather than winning 1 extra damage while stranding yourself in a dead zone.

#### D. *Players & Playstyles*
- Distinguishes **calculated risk-taking ("making them have it")** from reckless gambling.
- Even elite players intentionally disrespect low-probability outs (e.g., an opponent having drawn their 1 remaining copy of *Grasp* or *Tech* out of a 14-card deck) when the EV gain of pressing your best line outweighs the small probability of being punished.
- **Implication for AI:** Pure minimax (worst-case against every unseen card with equal weight) plays far too passively. Threat-weighting by exact hypergeometric card availability (how many copies remain unseen + opponent's hand size) is essential.

### 3.3 *Concepts & Fundamentals* (Biletsky — 3 Videos)

#### A. *Understanding the Basics*
- Beginners suffer analysis paralysis trying to enumerate all 15 unique opponent cards. The **8 shared Normals** (`Grasp` 7, `Cross` 6, `Assault` 5, `Dive` 4, `Spike` 3, `Sweep` 2, `Focus` 1, `Block` 0) form the universal skeleton of Exceed; every Special/Ultra is understood as a *deviation* from that skeleton.
- Normal role ladder:
  - **Grasp (R1, 3P/7S):** Fastest Normal, guarantees Gauge and repositions opponent ±2, but loses trades badly to *Sweep* and *Focus*.
  - **Cross (R1–2, 3P/6S, After: Retreat 3):** Safe tempo/disengage tool; **sets up Range 4–5** or dodges slower attacks completely.
  - **Assault (R1, Before: Close 2, 4P/5S, Hit: Adv):** Range-3 initiator; wins tempo via *Advantage*.
  - **Dive (R1, Before: Adv 3, 5P/4S):** Range-4 initiator / side-swapper (unhittable on side-swap); punishes slow range-4 plays.
  - **Spike (R2–3, 5P/3S, 4 GRD, Ignore Armor & Guard):** Mid-speed armor/guard breaker that cleanly stuns *Focus* and *Sweep*.
  - **Sweep (R1–3, 6P/2S, 6 GRD, Hit: Opp discards 1 random):** Primary close/mid defensive wall; crushes *Grasp*/*Assault* unless stunned through 6 Guard.
  - **Focus (R1–2, 4P/1S, 2 ARM/5 GRD, Movement Immune, After: Draw 1):** Card-positive defensive wall (`2 ARM + 5 GRD = 7` total defense); shrugs off Fast pokes (3–4 POW → 1–2 dmg, never stunned without `8 POW` or Ignore Armor/Guard).
  - **Block (Always misses, 0S, 2 ARM/3 GRD, Force→+2 ARM each, After: Gauge):** Pure damage mitigation + Gauge preservation.

#### B. *Understanding Attack Shapes*
- Compress every fighter's Specials/Ultras into **Normal-equivalent shapes** so you only track how many copies of each shape exist in the opponent's deck (e.g., *"opponent effectively has 4 Sweeps"* or *"4 Assaults"*).
- **Key Shapes:** *Grasp*-likes (fast R1), *Assault*-likes (R3 Advance/Close-and-hit with Advantage), *Sweep*-likes (slow high-GRD R1–3 punishers), *Cross*-likes (fast retreat/evade), *Projectile/Zoner* shapes (R3–6+ long range).
- **Turn-1 Cross Heuristic:** At game start (Range 3), immediately check whether the opponent has **any Max-Range-6+ attack** in their deck. If they do **not**, a Turn-1 *Empty Cross* (`After: Retreat 3` to R6) or *Backstep* (*Assault* boost: `Retreat up to 4`) puts you outside their entire kit — and if they initiate Turn 1 at R3 with no R6 answer, *Empty Cross* dodges *everything* slower than Speed 6!

#### C. *Understanding Boosting Stats*
- **Rule 1 — Speed Goes on Slows/Mids; Power Goes on Fasts:**
  - Putting `+2 SPD` (*Light*, *Sweep* boost) on an already-Fast attack (*Grasp* 7→9) rarely changes matchups because **Fast attacks still lose to Slow high-Guard attacks** (*Focus*, *Sweep*)!
  - Putting `+2 SPD` on a **Slow or Mid-Speed powerhouse** (*Sweep* 2→4, *Spike* 3→5, *Dive* 4→6) breaks the Speed Curve and turns a high-Power attack into an on-curve stun machine!
  - Putting `+2 POW` (*Fierce*, *Grasp* boost) on a **Fast attack** (*Grasp* 3→5, *Assault* 4→6, *Cross* 3→5) lets it cross key Guard/Armor breakpoints (e.g., `4→6` stuns `5 GRD` / *Spike*'s `4 GRD` / *Block*'s `2 ARM + 3 GRD = 5`!) or punch into *Sweep* (`6 GRD` → stunned by `7 POW`)!
- **Rule 2 — Expanding the Speed Ceiling (Countering Opponent Speed Boosts Without Tech):**
  - If your opponent plays `+2 SPD` (*Light*) at **Range 3** (where the natural Speed ceiling is 5, so their *Dive* becomes Speed 6 or *Assault* becomes Speed 7), you do **not** always need *Tech*!
  - **Moving into Range 1 expands the Speed ceiling to 7 (*Grasp*)** (and exposes their Range-3 *Dive* to whiffing or getting outsped at R1), neutralizing their Speed boost structurally!

### 3.4 *Level Up Your Game (LUYG)* (D / Tirankin & Bluellama1 — 2 Videos)

#### A. *The Speed Curve*
- Formalizes the universal **Speed Curve** across Ranges 1–4:
  - **Range 1:** Speed **7** (*Grasp*)
  - **Range 2:** Speed **6** (*Cross*)
  - **Range 3:** Speed **5** (*Assault*)
  - **Range 4:** Speed **4** (*Dive*)
- Attacks matching the curve at their range are **Fast (On-Curve)**; attacks exceeding the curve are **Above-Curve** (warp the matchup, force Slows/Armor/Blocks); attacks 1–2 below curve are **Mid-Speed**; attacks at Speed 0–2 are **Slow**.
- **EX Attacks & The "Never EX Block" Rule:**
  - Going EX (`+1 POW, +1 SPD, +1 ARM, +1 GRD` at the cost of a second copy) raises a Normal *above* its curve (e.g., EX *Assault* = `5 POW, 6 SPD, 1 ARM, 1 GRD`; EX *Grasp* = `4 POW, 8 SPD`).
  - **Never play EX Block** (Tirankin explicitly stresses this; the sole rare exception is empty-hand Dan). Spending 2 cards for `Block +1/+1/+1/+1` burns an extra card for almost zero offensive or defensive gain compared to normal *Block* + saving the second copy for *Parry* or a future Strike.

#### B. *The Fireball Meta & Power Budget*
- **The Fireball Meta (Range 5–8 Zoning):** Standard Normals terminate at **Range 4** (*Dive*). Any fighter with strong Range 5–8 projectiles (e.g., **Sagat**, **Axl**, **Nu-13**, **Ryu/Ken *Hadoken***, **Guile**) creates an asymmetric range band where the opponent literally has **zero Normal attacks that hit**.
- **The Golden Anti-Zoner Rule — "NEVER Cross vs. Sagat (or R6–8 Zoners)":**
  - Defending with *Cross* (`After: Retreat 3`) at Range 3–4 pushes you to Range 6–7 — **stranding you in the zoner's kill box** with no Normals in range, handing Sagat a free *Low Tiger Shot* infinite loop (or Axl/Nu-13 free unanswered damage)!
  - Instead, fight zoners by **closing aggressively** (Accepting trades with *Sweep*/*Focus*, using *Dive*/*Assault*, or Force-moving in) so you never gift them free distance.
- **Power Budget Methodology:** Evaluate every fighter by identifying **where the deck's real power budget lives** (often 2–3 key cards + Exceed/UA rather than all 7 Specials equally). Do not force mediocre Specials/Ultras just because they are printed in the kit; pitch/boost low-budget cards to fuel the high-budget core.

### 3.5 *Basic Exceed Ramblin' 1/4–5/4* (RegularGearface — 5 Videos)

#### 1/4: *Breakpoints — The Power/Guard Ruler*
- Exceed's math snaps to a crisp **Even = Defense / Odd = Offense** ruler (remembering stun occurs strictly when `damage_after_armor > GRD`):
  - **2 POW:** Blocked cleanly by `2 ARM` (*Focus* / *Block*) or EX `1 ARM + 1 GRD` (`2-1 = 1 ≤ 1`).
  - **3 POW:** Minimum offensive breakpoint to deal 1 through `2 ARM` (*Focus* / *Block*) or stun EX `1 ARM + 1 GRD` (`3-1 = 2 > 1` → **STUNNED!**).
  - **4 POW:** Stuns `3 GRD`, deals 2 through *Focus* (`2 ARM, 5 GRD`) without stunning (`2 ≤ 5`), matches *Spike*'s `4 GRD` (does not stun).
  - **5 POW:** Stuns *Spike* (`5 > 4 GRD`) and matches *Block*'s unboosted `2 ARM + 3 GRD = 5` (does not stun *Block* without `6 POW`!).
  - **6 POW:** **Stuns unboosted *Block*** (`6 - 2 ARM = 4 > 3 GRD`) and stuns `5 GRD` walls (like *Banishing Flat*, *Low Tiger Shot*), while matching *Sweep*'s `6 GRD` (does not stun *Sweep*!).
  - **7 POW:** **Stuns *Sweep*** (`7 > 6 GRD`) and matches *Focus*'s `2 ARM + 5 GRD = 7` (`7 - 2 = 5 ≤ 5` — still does **not** stun *Focus*!).
  - **8 POW:** **Stuns *Focus*** (`8 - 2 ARM = 6 > 5 GRD`)! (EX *Focus* has `3 ARM + 6 GRD = 9`, requiring `10 POW` to stun!)
- **Takeaway for Boost Selection:** `+1 POW` is massively more valuable on an **Even** attack (`2→3`, `4→5`, `6→7`) — or `7→8` specifically to stun *Focus* (`2 ARM + 5 GRD`) — than on an Odd attack that doesn't cross a Guard wall!

#### 2/4: *The Speed Triangle*
- **Fast > Mid-Speed > Slow > Fast:**
  - **Fast** stuns **Mid-Speed** (which typically has `0–3 GRD`).
  - **Mid-Speed** (high Power, e.g., `5–7 POW`) stuns or heavily out-trades **Slow** (`Focus`/`Sweep`).
  - **Slow** tanks **Fast** (via Armor/Guard) and crushes it on the counter-swing.
- Boosts break the triangle: `+SPD` elevates a **Mid-Speed** into beating Fast *and* Slow; `+POW` lets a **Fast** punch through Slow's Guard; `+GRD/+ARM` lets a **Fast/Mid** survive trades.

#### 3/4: *Spacing, Corner & Empty Crossing*
- **Empty Crossing (High-Level Defensive Staple):**
  - Playing **Cross** (`R1–2, SPD 6, After: Retreat 3`) **intentionally out of range** (at Range 3 or 4) when the opponent initiates a heavily boosted Strike or Ultra!
  - Because `After: Retreat 3` triggers **even when Cross whiffs** (`engine.js:3027–3028`), at Speed 6 you resolve *first*, retreat from Range 3→6 (or 4→7), and the opponent's Speed 1–5 Range 1–5 kill shot **completely whiffs**! You trade 1 Normal card to blank their Continuous Boosts, Gauge, and tempo.
  - **Corner Constraint:** Never Empty Cross (or normal Cross) if you have **< 2–3 spaces behind you** against the arena wall — you can't retreat out of range and eat the full Strike!
- **Corner Control:** Pushing an opponent to spaces 1 or 9 removes their *Cross* escape, prevents *Retreat* equalization, and unlocks corner-collision payoffs.

#### 4/4: *Offense & Defense*
- **Initiative Tie-Breaker:** On Speed ties, the **initiator** resolves first — making Range-band initiation critical whenever both fighters share the same on-curve Speed (e.g., *Grasp* vs *Grasp*, *Assault* vs *Assault*).
- **Using the Opponent's Strike to Build Your Turn:** When defending against a non-Advantage attack, treat the exchange as **setting up your upcoming initiative**. Choosing a card whose `Hit`/`After` movement leaves you at *your* kill range (even if it deals 1 less damage) often wins the next turn outright.

#### 5/4: *Boosts & Season Mechanics*
- **Opportunity Cost of Boosting:** Every Boost costs not only its Force and card-in-hand, but also **a turn** (unless `Now: Strike` or `Take another action`) and **losing that card's attack half** from your deck until reshuffle. Never boost a signature attack you desperately need in the current range band unless the boost yields immediate, un-Techable payoff.
- **Season 5 Overdrive (Time-Limited Exceed):** Unlike Season 3/7 permanent Exceeds, Season 5 fighters draw from their Overdrive pile each turn and revert when it empties.
  - **When YOU are in Overdrive:** Prioritize **cornering the opponent** and forcing immediate Strikes so they cannot retreat and burn your Overdrive clock!
  - **When OPPONENT is in Overdrive:** Prioritize **stalling / retreating / Empty Crossing / Blocking** to drain their Overdrive turns with zero payout!

---

## 4. Unread In-Game Character Video Guides (7 Videos Distilled)

### 4.1 Ken (`ken`) — *Excess Exceed: More Ken Than You Require* (Gearface & Blue)

#### Core Identity & Gameplan
- **Relentless Close-Range Shoto / Crit-Mixup Monster:** Ken's Innate (`Action: Close 1, draw 1`) lets him close into Range 1–2 while staying card-positive — unlike most rushdown fighters, he rarely needs to spend Force to move forward.
- **Gauge Economy & Optional Exceed:** In an average game Ken builds **5–7 Gauge** naturally because he hits hard. **Exceed (`3G`: Draw 1, Close up to 2; `Action: Close 1, draw 1, then you may Strike`) is optional / matchup-dependent!**
  - Against most brawlers/mid-range fighters, Ken gets far more value spending Gauge on **Criticals**, **Crit-bluffs**, and *Guren Senpukyaku* / *Shinryuken* than spending `3G` to Exceed.
  - **When to Exceed:** Primarily against hardcore zoners (Sagat, Axl, Nu-13) where the free `Close up to 2` + repeatable `Close 1, draw 1, may Strike` lets him close and punish without eating a counter-retreat turn.

#### Key Cards, Boosts & Mixup Engines
- **Axe Kick (`axe_kick`, R1, 5P/4S, Ignore Armor, `Before: Close 1`, `Crit: +2 SPD`):**
  - **Ken's #1 Enabler at Ranges 1–2.** With Crit, it is `R1–2, 5P/6S, Ignore Armor` — punching straight through *Block* and trading favorably into *Focus* (note: raw `5 POW Ignore Armor` ties *Focus*'s `5 GRD`, so it needs `+1 POW` to stun *Focus*!).
  - **"Overpower Axe Kick" Mixup Engine:** Boost **Overpower** (`hadoken_ken`: `+1 POW, Now: Strike`) + Crit turns *Axe Kick* into `6P/6S Ignore Armor` — **now stunning *Focus*** (`6 > 5 GRD`) and crushing *Block*, forcing the opponent onto *Sweep*, which Ken immediately punishes with **Overpower *Tatsumaki*** (passes through and `Ignore Guard` stuns *Sweep*!) or **Overpower *Sweep*** (`7 POW` stuns *Sweep*!).
  - **Boost — Ki Charge (`{0}` Instant: Add to Gauge):** Pure Gauge acceleration when you don't need *Axe Kick* at R1–2.
- **Tatsumaki Senpukyaku (`tatsumaki_ken`, R1–2, 5P/3S, `Before: Adv 2`, `Hit: If passed opp, Ignore Guard`):**
  - Punishes slow high-Guard walls (*Sweep*, *Focus*) from Range 1–2 whenever Ken crosses over.
  - **Boost — Quick Attack (`{0}` `[+]` `+1 SPD, Now: Strike`):** Instant tempo push; pairs with *Axe Kick*, *Sweep*, or *Shinryuken* for surprise curve-breaking Strikes.
- **Hadoken (`hadoken_ken`, R3–6, 4P/4S, `Crit: +2 POW`, `After: Hit → optional recycle to deck top + top discard to Gauge`):**
  - **Range-5 Mixup with *Knee Bash*:** At Range 5, Crit *Hadoken* (`6 POW, 4 SPD`) vs. *Knee Bash* (initiating R1–3 + Crit `Before: Close 2` = reaches R5, `5 POW, 2 SPD, 5 GRD`) forces an awkward defensive guess; if the opponent closes to R3 to fight *Hadoken*, Ken switches into his deadly R1–3 mixups.
  - Note: Recycling *Hadoken* is **optional** (`interactiveAfter: 'hadoken_recycle'`) — skip recycling if you are already in close range and don't want to top-deck a R3–6 fireball.
- **Knee Bash (`knee_bash`, R1–2 [+0~1 initiating], 5P/2S, 5 GRD, `Crit Before: Close 2`):**
  - Dual-purpose heavy initiator (reaches R5 on Crit!) and R1–3 slow tank.
  - **Boost — Custom Combo (`{0}` `[+]` `Now: Draw 2. Hit: Advantage.`):** Huge tempo/card-advantage setup.
- **Shoryuken (`shoryuken_ken`, R1, 4P/5S, 4 GRD, `+2 SPD initiating`, `Crit Before: Close 1`):**
  - Speed 7 on initiation at R1 (or R2 with Crit) with `4 GRD` — beats *Grasp* on tie-break and tanks light fast pokes.
  - **Boost — Burning Passion (`{0}` `[+]` `+1 SPD, Now: Draw 1`):** Free cycle + Speed curve break.
- **Guren Senpukyaku (`guren_senpukyaku`, 3G Ultra, R1–2, 5P/4S, 4 GRD, `Before: Adv 2; if did NOT pass opp, +3 POW`):**
  - At Range 3–4 (doesn't pass opponent) it becomes `8 POW, 4 SPD, 4 GRD` — obliterates *Focus* and *Sweep*.
  - **Boost — True Master (`{1}` `[+]` `+2 POW, +2 SPD`, colloquially *"your Master"*):** Blue specifically warns against the naive **"Axe Kick Turbo"** trap (boosting *True Master*, landing two 7-dmg *Axe Kicks*, then *Shinryuken*) — while explosive, it leaves obvious counterplay holes if you telegraph it without mixing *Tatsumaki*/*Sweep*.
- **Shinryuken (`shinryuken`, 4G Ultra, R1, 7P/6S, `+4 POW initiating` = `11 POW, 6 SPD`):**
  - **Track Opponent's *Grasp* Copies!** Because *Shinryuken* is Speed 6 at Range 1 (`0 GRD`), *Grasp* (Speed 7) cleanly stuns it. Wait until both *Grasp* copies are accounted for (or pair with **Quick Attack** `+1 SPD` → Speed 7 initiating tie-break!).
  - **Boost — Rushdown Style (`{1}` Instant: `Close 3, then Strike`):** Niche anti-zoner gap-closer; rarely needed against brawlers.

---

### 4.2 Zangief (`zangief`) — *Excess Exceed: More Zangief Than You Require* (Gearface & D)

#### Core Identity & Gameplan
- **Range-1 Crit Monster:** Zangief's Innate (`If opp is at R1 when you set your attack, it gains Critical: +1 POW, +1 SPD`; Exceeded `3G`: `Pull up to 2` + `Critical: +3 POW, +1 SPD`) turns **1 Gauge into Ultra-tier statlines** every single Strike at Range 1 (e.g., Crit *Grasp* = `R1, 4P/8S` → Exceeded `6P/8S`; Crit *Sweep* = `7P/3S/6G` → Exceeded `9P/3S/6G`).
- **Resource Discipline — "Kill Them With 1G Crits, Don't Hoard 5G":** D explicitly warns against hoarding Gauge for huge *Ultimate Atomic Buster* plays when `1G` Crits already win two Strikes in a row and end the game faster.

#### Key Cards, Boosts & Pitfalls
- **MUST-BOOST Pair — *Ki Charge* (`double_lariat`) & *Super Armor* (`ultimate_atomic_buster`):**
  - D repeats: *"Boost Ki Charge every chance you get; boost Super Armor every chance you get."*
  - **Super Armor** (`{0}` `[+]` `+1 POW, Stun Immunity; After: if hit, to Gauge`) is absurdly undercosted — it guarantees Zangief's massive slow attacks connect, then refunds itself directly into Gauge to fuel the next R1 Critical!
- **CRITICAL ANTI-TRAP — Do NOT Stack *Thick Skinned* on Top of *Super Armor*!**
  - Spending an extra turn laying **Thick Skinned** (`spinning_piledriver`: `+2 ARM, if hit → Gauge`) on top of *Super Armor* hands the opponent a free turn of agency (to *Retreat*, *Tech*, or reposition out of Range 1). Once *Super Armor* is down, **press the High Ground and Strike immediately**!
- **Flying Power Bomb (`flying_power_bomb`, R1, 6P/2S, `Before: Close 2`, `Crit: Stun Immunity`):**
  - **Zangief's #1 Special Attack.** With Crit (`1G`), it hits from Range 1–3 with `Stun Immunity` (at R1: `7P/3S` Innate or `9P/3S` Exceeded!) — impossible to stun out of and crushes almost every Normal.
  - **Boost — Intimidate (`{0}` Instant: Name a Range; opp discards matching card or reveals hand):** Powerful hand-disruption / information tool; name Range 4–6 vs zoners or Range 2/3 to strip *Cross*/*Sweep* before closing.
- **Banishing Flat (`banishing_flat`, R2–3, 4P/4S, 5 GRD, `After: Close 2`, `Crit: Immune to R4+`):**
  - **Rarely worth spending Gauge to Crit!** With `5 GRD`, it already survives almost everything at R2–3 and executes `After: Close 2` to drag Zangief into Range 1. Only Crit when specifically blanking a Range 4+ attack.
  - **Boost — Reach (`{1}` `[+]` `+0~1 RNG, Now: Strike`):** Surprise Range-2 *Spinning Piledriver* / *Grasp* / *Atomic Suplex* Threat.
- **Spinning Piledriver (`spinning_piledriver`, R1, 5P/4S, Ignore Armor & Guard, `Hit: Opp discards 1 random`):**
  - Cleanly destroys *Focus*, *Sweep*, and *Block* at Range 1 (`Ignore Armor & Guard`), especially with Innate Crit (`6P/5S`) or Exceed Crit (`8P/5S`).
- **Atomic Suplex (`atomic_suplex`, R1, 4P/6S, `Hit: Push 3`, `Crit After: Close 3`):**
  - Note anti-synergy without Crit (`Push 3` pushes opponent out of R1), unless you *want* to push them into the corner or spend 1G Crit (`5P/7S` + `Close 3` back to R1!).
  - **Boost — Siberian Fortitude (`{1}` `[+]` `+2 ARM, Now: Close 2`):** Solid gap-closer + armor setup.
- **Siberian Blizzard (`siberian_blizzard`, 3G Ultra, R1, 8P/2S, 6 GRD, `Opp can't pass`, `Before: Close 1`, `Hit: Draw 2`):**
  - Often underestimated as purely a **Jump In** (`Advance 1, Draw 3`) boost, but D notes it is **very viable as an actual attack** against a cornered opponent whose *Grasp*/*Dive* outs are down — `8 POW` stuns *Sweep* and *Focus*, `6 GRD` tanks fast pokes, and `Draw 2` reloads Zangief's hand.

---

### 4.3 M. Bison (`mbison`) — *Excess Exceed* (Gearface & Polter) + *Power Budget* (D)

#### Core Identity & Gameplan
- **King of Range 3 / Gauge-Printing Midrange:** Innate (`Action: Add 1 card from hand to Gauge, draw 1`) turns weak/unwanted Normals into free Gauge while cycling straight to Bison's overtuned Specials.
- **Exceed (`3G`: Immediate `Add up to 3 from hand to Gauge, draw that many`) Is SITUATIONAL — Do NOT Blindly Exceed!**
  - Both Polter and D emphasize: Exceeding early burns `3G`, leaks hidden hand information (since Gauge is public!), and accelerates deck-out.
  - **When to Exceed:** Primarily when holding 3 dead/revealed Normals you want to flush into Gauge immediately, or when you need massive fuel for **Psycho Power** (`+1 POW per Gauge, max +5`) + Crits.
- **Pitch Normals to Gauge:** Prioritize pitching redundant Normals (`Focus`, `Grasp`, `Spike`) to Bison's Action so your hand stays dense with Bison's overtuned Specials.
- **Gauge Opportunity Cost:** Remember that spending `1G` on a Critical leaves you **Gauge-neutral** on a hit (`-1G` paid, `+1G` earned from hitting) — so spamming Crits stalls your climb toward `3G` Ultras or max-stack *Psycho Power*.

#### Power Budget & Key Cards (Combined Polter + D Analysis)
1. **Head Stomp (`head_stomp_mbison`, R2–3, 5P/5S, `Crit: +1P/+1S`, `After: Close 2; if opp stunned, Push/Pull 2`):**
   - **Core Pillar #1.** At Range 2–3, Crit *Head Stomp* is `6P/6S` — **above curve at Range 3** and trades evenly/favorably into almost everything (while *Psycho Power* pushes it past `8+ POW` to stun *Focus* and *Sweep* outright!). Playable both offensively and defensively.
   - **D's Favorite Kill Line (*Psycho Power* + *Head Stomp*):** Rather than paying `3G` for an Ultra, boost **Psycho Power** (`psycho_crusher`: `+1 POW per Gauge, max 5`) and throw Crit *Head Stomp* for **`11 POW, 6 SPD` at Range 2–3** — cheaper than an Ultra and faster!
   - **Boost — Unstoppable (`{1}` `[+]` `Stun Immunity. Your attacks are Critical.`):** Massive power-budget piece; turns every Special's Critical effect free while preventing stuns.
2. **Sliding Kick (`sliding_kick`, R1, 4P/5S, 3 GRD, `Before: Close 2`, `Crit Hit: +2 POW, Push 2`):**
   - **Core Pillar #2 (Range-3 Anchor).** Hits from R1–3 (`6P/5S/3G` on Crit + `Push 2` resets Range 3!).
   - **Warning:** Do **not** carelessly throw non-Crit *Sliding Kick* into *Focus* at R3 — you deal 2, eat 4, and get stranded at Range 1 (`Before: Close 2` with no Crit `Push 2`!).
   - **Boost — Quick Backdash (`{0}` Instant: `Retreat 2; if at R3, bonus action`):** Punishes Range-1 intrusions immediately, resetting Bison straight back to Range 3 with a free bonus action!
3. **Devil Reverse (`devil_reverse`, R1–2, 5P/5S, `Crit Hit: Adv/Ret 3`, `After: Retreat up to 2`):**
   - **Core Pillar #3 (Corner Escape & R3 Reset).** Primarily a **corner-escape attack** (`Adv/Ret 3` + `Retreat 2`) and safe R1–2 disengage back to Range 3.
   - **Boost — Bison Dollars (`{0}` Instant: `If opp has more cards in hand, draw 3. Add to Gauge.`):** Undervalued economy monster! Even if you only want `1G`, it *always* adds itself to Gauge — and whenever your hand is smaller than the opponent's, it's a `{0}` **Draw 3 + Gain 1 Gauge**!
4. **Psycho Crusher (`psycho_crusher`, R1–2, 4P/4S, `Before: Adv 3`, `Crit Hit: Adv/Ret 3, Draw 1`):**
   - Long-range R4–5 surprise closer + draw; its Boost (**Psycho Power**, `+1 POW/Gauge max 5`) is one of the highest-ceiling damage boosts in Season 3.
5. **Nightmare Booster (`nightmare_booster`, 3G Ultra, R2–3, 6P/6S, `Crit Hit: Opp doesn't hit, Advantage`):**
   - **Boost — Psycho Booster (`{0}` Instant: `Reveal hand; top 3 discard → Gauge`):** Polter prefers boosting **Psycho Booster** with an emptied / non-Normal hand (minimizing leaked info while printing `+3G` instantly) over paying `3G` for the Ultra attack itself!
6. **Psycho Punisher (`psycho_punisher`, 3G Ultra, R1–2, 7P/4S, 4 GRD, `Before: Close 2`, `Crit Hit: +2 POW, Advantage`):**
   - Huge `9 POW, 4 SPD, 4 GRD` closer (`4G` total with Crit, often free via *Unstoppable*!).
   - **Boost — Bison Teleport (`{0}` Instant: `Move up to 5`):** Flexible repositioning / corner escape (note: currently limited in `game/cards.js:1678` — see §5.2!).
7. **Somersault Skull Diver (`somersault_skull_diver`, R1, 4P/4S, `Crit: +1P/+6G, Ignore Armor`, `Before: Adv 1–2`, `Hit: Push 2`):**
   - Huge `5P/4S/6G Ignore Armor` anti-Focus/Sweep brawler on Crit. Its Boost (**Shadaloo Intelligence** / card-naming *Reading* into Strike) punishes predictable opponents holding key reversals (currently unimplemented no-op in `game/cards.js:1637` — see §5.2!).

---

### 4.4 Sagat (`sagat`) — *Power Budget* (D) + *Why Sagat Is Just Better Than Nine* (Seamster)

#### Core Identity & The Face-Up Strike Rule
- **Innate:** When initiating a Strike, may place attack **face up for `+1 SPD`**.
- **Exceeded (`3G`: Draw 2, Retreat up to 2):** Face-up initiation grants **`+1 POW, +1 SPD`**.
- **Core Face-Up Principle (D):** Only go face up when the extra `+1 SPD` (or `+1/+1`) makes your attack **mathematically unbeatable** (or flips a crucial breakpoint so that *even knowing the exact card*, the opponent has no winning answer in hand/deck!).

#### Sagat's True Power Budget Hierarchy (Ranked by D & Seamster)
1. **#1 — Low Tiger Shot (`low_tiger_shot`, R3–8, 5P/2S, 5 GRD, `Crit Hit: +1P, Draw 1`, `Hit: Push 1`, `After Hit: Return to top of deck + top discard → Gauge`):**
   - **The Signature Engine of Sagat.** At **Range 6–8**, the opponent has **zero Normals in range** — so face-up *Low Tiger Shot* (`5P/3S` or Exceeded `6P/3S`) is **100% unbeatable**, pushes them further away, recycles itself to the top of Sagat's deck (so Sagat draws it immediately at end of turn!), and puts top discard into Gauge to fund the loop infinitely!
   - **Seamster's *Why Sagat Is Better Than Nine*:** Unlike fragile setup zoners, Sagat achieves oppressive R6–8 lock **from Turn 1 with zero setup**, backed by `5 GRD` (survives fast pokes if they get closer) and **Quick Backdash** (`Retreat 2; if at R3, bonus action`) on the exact same card!
   - *(CRITICAL CODEBASE FINDING: The self-recycle `After: return to top of deck + Gauge` is currently DEFERRED/MISSING in `game/cards.js:1709` — see §5.2!)*
2. **#2 — Tiger Shot (`tiger_shot`, R2–5, 3P/4S, `Crit Hit: Draw 1, Opp discards 1`, `Hit: Push 1, top discard → Gauge, Draw 1`):**
   - **Face-Up Monster at Range 4–5:** Face-up makes it **Speed 5 at Range 4–5** (above *Dive*'s Speed 4 curve!).
   - **Discard-Gating Discipline (D):** Try to wait until you have **at least 1 card in your discard pile** before firing *Tiger Shot*, so you get the full **2-Gauge swing** (1 from hitting + 1 from discard-to-Gauge) plus `Draw 1` + `Push 1` into *Low Tiger Shot* range!
3. **#3 — Tiger Destruction (`tiger_destruction`, 2G Ultra, R1, 7P/5S, `Before: Advance 3`):**
   - **D's #1 Face-Up Finisher (Exceeded):** Exceeded face-up *Tiger Destruction* hits from **Range 1–4** at **`8 POW, 6 SPD`**!
    - `8 POW` **stuns Focus** (`8 - 2 ARM = 6 > 5 GRD`) **AND stuns Sweep** (`8 > 6 GRD`), and `6 SPD` beats *Assault*/*Dive*/*Spike* and ties *Cross* on initiation! Even face-up, most decks literally cannot answer it without spending an Ultra or *Grasp* at R1.
   - **Boost — Massive (`{0}` `[+]` `+0~1 RNG, +2 ARM, +2 GRD`):** Incredible free defensive wall when not killing.
4. **#4 — Tiger Cannon (`tiger_cannon`, 4G Ultra, R2–5, 4P/6S, `Hit: Push 3, Advantage`) & Its Boost *Swift Destruction* (`{1}` `[+]` `+4 SPD`):**
   - **The Infinite Loop Initiator:** `Hit: Push 3, Advantage` blasts the opponent straight into Range 6–8 and keeps Sagat's turn to immediately drop face-up *Low Tiger Shot*!
   - **Swift Destruction (`+4 SPD`) Combo:** Pair **Swift Destruction** with **Reading** (*Focus* boost) naming **Dive** — Sagat beats *Dive* easily with *Tiger Shot* and strips a copy of **Tech** from the opponent's hand, leaving them unable to remove `+4 SPD`!
5. **#5 — Tiger Uppercut (`tiger_uppercut`, R1, 4P/4S, 3 ARM, 3 GRD, `Before: Close 1`, `Crit Hit: Push 2`, `After: Lose all Armor`):**
   - D calls *Tiger Uppercut* an **"unusually fast Slow"** — mediocre offensively (loses cleanly to *Spike*!), best used **defensively** for its `3 ARM / 3 GRD` wall, OR combined with **Anger Charge** (`low_step_kick` boost: `+2P/+2S/+2G + Crit` → `6P/6S/3A/5G`, or Exceeded face-up `7P/7S`!).
   - **Boost — Terrifying (`{1}` Instant: `If opp at R1, discard 2 random. Then, Strike.`):** Brutal punish when an opponent finally fights their way into Range 1.
6. **#6 — Tiger Knee (`tiger_knee`, R1, 5P/3S, 4 GRD, `Before: Close 2`, `Hit: Advantage`, `Crit After Stun: Push 3`):**
   - Solid close-in counter-pressure (`Hit: Advantage`) and **Spite** (`+1 SPD, Hit → Gauge`) is a free curve-breaker that refunds Gauge.
7. **#7 — Low Step Kick (`low_step_kick`, R1–2, 2P/5S, `Before: Close 1`, `Crit: Ignore Guard`):**
   - Weakest attack in Sagat's kit (`2 POW` cannot even scratch *Focus*!). Almost exclusively used for its Boost **Anger Charge** (currently a no-op in `game/cards.js:1699` — see §5.2!).

---

### 4.5 C. Viper (`cviper`) — *C. Viper's Power Budget* (D)

#### Core Identity & Gameplan
- **Continuous-Boost Turbo Aggro:** Innate (`After you resolve a Continuous Boost, you may Strike`) effectively prints **`Now: Strike`** onto *every* Continuous Boost in her entire deck (including *Fierce*, *Light*, *Defend*, *Blazing*, *Blasting*, *Exoskeleton*) — saving `{1}–{2}` Force of tempo every turn!
  - Example: Playing **Light** (`+2 SPD`) → immediate on-curve **Spike** (`5P/5S Ignore Armor & Guard`) with zero window for the opponent to *Tech* or *Retreat*!
- **Card-Hungry Economy & Mandatory Exceed:** Because C. Viper spends **2 cards per Strike** (1 Continuous Boost + 1 Attack), card draw is her entire bottleneck.
  - **Exceed (`3G`: Draw 5; `After you resolve a Continuous Boost, you may Strike — and if you do, your attack is Critical`) is MANDATORY!** D states bluntly: *"She needs to Exceed; Viper doesn't survive if she doesn't."* `3G` for `Draw 5` + permanent **free Criticals on every boosted Strike** solves both her hand-refill and Gauge-cost bottlenecks simultaneously.

#### Power Budget Breakdown (D)
1. **Top Power Budget — Exceed + *Cheater* (`temple_massage` Boost) + *Stylish* (`burning_dance` Boost):**
   - **Cheater (`{0}` Instant: Search discard for a Continuous Boost and play it):** Rebuys her best Continuous Boosts (*Light*, *Fierce*, *Blazing*, *Exoskeleton*, *Stylish*) AND still triggers her Innate/Exceeded `may Strike` (with free Critical when Exceeded!).
   - **Stylish (`burning_dance`, `{0}` `[+]` `Opp has +3 POW. Now: Draw 3. Take another action.`):** Massive card-reload engine (`Draw 3` + bonus action). Because she has a bonus action, she can immediately follow up with a fast/stun/Armor strike so the opponent's `+3 POW` never connects!
   - **Hidden Weapons (`emergency_combination`, `{1}` Instant: `Draw 2. Add to Gauge.`):** D explicitly evaluates this as **Ki Charge + Draw 1 + Change Cards** — essential fuel to hit `3G` Exceed early!
2. **High-Value Finisher Boost — *Blazing* (`burning_kick`, `{0}` `[+]` `+1 POW, Ignore Armor`):**
   - With Viper's Innate, *Blazing* says **`+1 POW, Ignore Armor, Now: Strike`** — turning *Grasp* into an unblockable `4 POW Ignore Armor` Range-1 game-closer!
   - By contrast, *Burning Kick* **as an attack** (`R2–3, 4P/5S, Crit Hit: Opp -2 POW & Advantage, After: Close 1`) is **mediocre** — it requires Critical just to match *Assault*'s Advantage.
3. **Strong Mid-Kit Attacks:**
   - **Emergency Combination (`R2–3, 3P/5S, +2 POW if Continuous Boost in play`):** Effectively `R2–3, 5P/5S` on curve — hits critical `7P/5S` (with *Fierce*) or `5P/7S` (with *Light*) breakpoints!
   - **Thunder Knuckle (`R1, 3P/5S, Before: Close 1, Crit: Ignore Guard`):** `3 POW Ignore Guard` **stuns Focus** (`3 - 2 ARM = 1`, ignores *Focus*'s `5 GRD` → `1 > 0` = **STUN!**). With *Light* + Exceeded free Crit, it becomes `R1–2, 3P/7S Ignore Guard` — elite threat-defuser! Its Boost (**Electrifying**, `Hit: Spend up to {4} Force; +1 POW each`) is underwhelming because Viper wants to *draw* cards, not burn hand Force.
   - **Temple Massage (`R1, 4P/4S, Crit Hit: Draw 3; Hit: Spend up to {4} Force for +1 POW`):** Hard to confirm unboosted, but **exploded in value once Exceeded** (free Critical without telegraphing `1G`!).
4. **Seismic Hammer (`seismic_hammer`) vs. Exoskeleton (`burst_time`):**
   - **Seismic Hammer (`R2–5, 5P/1S, Crit: +3 SPD, After: Move up to 2`):** Underwhelming as a Boost (**Blasting**, `{1}` `[+]` `+1 POW, +5 GRD`), but very strong as an **Exceeded projectile** (`5P/4S` free Crit at R2–5!).
   - **Exoskeleton (`burst_time` Boost, `{0}` `[+]` `+3 Armor and +1 Guard.`):** Outperforms *Blasting* on *Assault* and pairs brilliantly with *Seismic Hammer* against fast projectiles — **except it is currently broken in `game/cards.js:975–978` (both missing its `+3 ARM/+1 GRD` stats and erroneously carrying a sustain clause)!**
   - **Burning Dance (`3G` Ultra)** is mostly boosted for *Stylish* (since *Blazing* already gives `Ignore Armor` for `{0}`). **Burst Time (`4G` Ultra, `10 POW, 2 SPD, Stun Immunity`, requires Continuous Boost in play)** is situational when you need raw 10-damage stun-immune lethal.

---

## 5. Rule & Card Implementation Audit (Verified Against Reliable External Sources + Live Code)

> ### Mandatory Verification Rule (Standing Protocol)
> **ALWAYS confirm every card/rule bug report and fix against reliable external sources** (such as the [Exceed Fighting System Wiki](https://exceed-fighting-system.fandom.com) via its MediaWiki API, official printed card scans / Level 99 frame-data spreadsheets, and live Tabletop Simulator card readings) before proposing or applying changes to `game/cards.js` or `game/engine.js`.
> - **Never** assume `game/cards.js`'s own `text`/`boostText` strings are authoritative — as C. Viper's *Exoskeleton* proved, both the displayed `boostText` and the implementation can contain a copy-pasted error!
> - **Never** report a missing mechanic from a grep on a Boost name instead of the card's actual `key` (as originally happened with Platinum's *Magical Missile* / `plat_happy_magicka`).
> - This standing invariant is also recorded in `HANDOFF.md` (§8, Invariant #14).

### 5.1 Newly Discovered LIVE Bugs in `game/cards.js` (Cross-Verified via Exceed Wiki + Live TTS Readings)

| # | Severity | Card / Location | Verified Official Card Text (Exceed Wiki + `cv33` TTS) | Actual Bug in Live `game/cards.js` | Required Verified Fix |
| :-: | :---: | :--- | :--- | :--- | :--- |
| **1** | **CRITICAL** | **C. Viper — *Burst Time* Boost (*Exoskeleton*)**<br>`game/cards.js:975–978` | **`[+] +3 Armor and +1 Guard.`** (`{0}` Continuous — **NO** `Cleanup: spend {1} to sustain` clause! Verified verbatim on [Exceed Wiki `C._Viper`](https://exceed-fighting-system.fandom.com/wiki/C._Viper) AND in D's live TTS reading `cv33`.) | **TWO bugs on one card:**<br>1. `boost` (`L978`) completely **omits `statMods: { arm: 3, grd: 1 }`** (grants 0 ARM, 0 GRD!).<br>2. Both `boostText` (`L975`) and `boost` (`L978`) contain a **bogus copy-pasted sustain clause** (`Cleanup: If you weren't stunned, spend {1} to sustain` / `sustainIfNotStunnedCost: 1`, erroneously copied from Vega's *Claw*/*Mask*). | Set `boostText: '[+] +3 ARM, +1 GRD.'` and `boost: { force: 0, continuous: true, statMods: { arm: 3, grd: 1 } }` (removing `sustainIfNotStunnedCost: 1`). |
| **2** | **HIGH** | **C. Viper — *Temple Massage***<br>`game/cards.js:933–941` | `CRITICAL, HIT: Draw 3 cards. HIT: Spend up to 4 Force. For each Force spent, +1 Power.` (Verified verbatim on [Exceed Wiki `C._Viper`](https://exceed-fighting-system.fandom.com/wiki/C._Viper) AND in `cv33`.) | `hooks: { hit(ctx) { ctx.engine.draw(ctx.attacker, 3); ... } }`, `critical: {}` — **`draw(3)` fires on every non-Critical hit instead of requiring Critical!** | Move `ctx.engine.draw(ctx.attacker, 3)` out of `hooks.hit` and into `critical.hit`. |
| **3** | **HIGH** | **C. Viper — *Burning Kick***<br>`game/cards.js:885–891` | `CRITICAL, HIT: The opponent has -2 Power and gain Advantage. AFTER: Close 1.` (Verified verbatim on [Exceed Wiki `C._Viper`](https://exceed-fighting-system.fandom.com/wiki/C._Viper) AND in `cv33`.) | `hooks: { hit(ctx) { ctx.engine.grantAdvantage(ctx.attacker, 'Burning Kick'); } }`, `critical: { hit(ctx) { ctx.defStats.pow -= 2; } }` — **Advantage fires unconditionally on non-Critical hit!** | Move `grantAdvantage` out of `hooks.hit` into `critical.hit` alongside `ctx.defStats.pow -= 2`. |
| **4** | **MINOR** | **M. Bison — *Psycho Punisher***<br>`game/cards.js:1667, 1671` | `AFTER: Advance 2.` (mandatory 2, per [Exceed Wiki `M._Bison`](https://exceed-fighting-system.fandom.com/wiki/M._Bison)) | `text` (`L1667`) displays `After: Advance 1 or 2.` (implementation `L1671` already executes `advanceSelf(..., 2, true)`, matching the Wiki). | Update display `text` at `L1667` to `After: Advance 2.` |

### 5.2 High-Impact Deferred / Unimplemented Card Mechanics Flagged by the Guides (All Cross-Verified on Exceed Wiki)
These are explicitly documented as `DEFERRED` or `HARD PART` in `game/cards.js`, verified verbatim on the Exceed Wiki (`Sagat`, `M._Bison`, `C._Viper`), and represent core power-budget pillars:

1. **Sagat — *Low Tiger Shot* Self-Recycle Loop (`game/cards.js:1709–1712`):**
   - Wiki text: `After: If you hit, you may return this card to the top of your deck. If you do, add the top card of your discard pile to your gauge.` — **currently deferred**.
   - **Impact:** Removes Sagat's #1 power-budget mechanic (the R6–8 *Low Tiger Shot* infinite loop). Note that `game/engine.js` **already implements** this exact primitive for Ken's *Hadoken* (`interactiveAfter: 'hadoken_recycle'`) — wiring *Low Tiger Shot* to the exact same engine hook is straightforward.
2. **Sagat — *Low Step Kick* Boost (*Anger Charge*, `game/cards.js:1694–1699`):**
   - Wiki text: `If your next attack is "Tiger Uppercut", it has +2 Power, +2 Speed, +2 Guard, and is Critical.` — currently a **complete no-op** (`{ force: 0, continuous: true }`).
3. **Sagat — *Tiger Uppercut* (`game/cards.js:1765–1768`):**
   - Wiki text: `AFTER: Lose all Armor.` — currently deferred, so *Tiger Uppercut* retains its `3 ARM` even after attacking first.
4. **M. Bison — *Somersault Skull Diver* Boost (*Shadaloo Intelligence*, `game/cards.js:1630–1637`):**
   - Wiki text: `Name a card. The opponent must discard a copy of that card or reveal a hand with none. If a card was discarded this way, Strike.` — currently a **complete no-op** (`{ force: 0, continuous: false }`).
5. **M. Bison — *Psycho Punisher* Boost (*Bison Teleport*, `game/cards.js:1675–1679`) & *Devil Reverse* / *Psycho Crusher* (`L1564, L1597`):**
   - `Move up to 5` is hardcoded to `advanceSelf(..., 5, true)` (no retreat/distance choice); `Advance or Retreat 3` is hardcoded to one direction; *Head Stomp*'s `If the opponent is stunned, Push or Pull up to 2` (`L1583`) is deferred.
6. **C. Viper — *Seismic Hammer* `After: Move up to 2` (`game/cards.js:917–925`):**
   - Hardcoded to `advanceSelf(..., 2, true)` instead of allowing retreat/distance choice.
7. **Verified Working Engine Rule — *Empty Cross* (`game/engine.js:3027–3028`):**
   - Checked `resolveStrikeSteps`: `attCard.hooks.after(ctx)` executes **outside** the `if (inRange)` gate, so **Empty Cross** (`Cross` played out of range at R3–4 still executes `After: Retreat 3` at Speed 6 before the slower fighter activates) **works 100% accurately in `engine.js`!** (The bug is in `game/ai.js` — see §6.1!)

### 5.3 Status Check on Previously Audited Bugs (`docs/exceed-strategy-guides-and-ai-analysis.md`)
Verified directly against current `game/cards.js`, `game/engine.js`, and the Exceed Wiki:
- **ALREADY FIXED / WORKING IN CURRENT CODE:**
  - Platinum's *Magical Missile* (`plat_happy_magicka`, `game/cards.js:4847`) — **`grantsBeforeRetreat: 2` IS wired in `game/engine.js:2568`** ✅ *(re-verified by card key `plat_happy_magicka`!)*
  - `toGaugeIfWasHitThisStrike` (Zangief *Thick Skinned* & *Super Armor*) — **wired in `game/engine.js`** ✅
  - Ken's *Hadoken* optional recycle (`hadoken_recycle`) — **wired in `game/engine.js`** ✅
  - Zangief's *Double Lariat* `movementImmune` — **wired in `game/engine.js`** ✅
  - C. Viper's *Blazing* (`L892`) & *Blasting* (`L928`) `continuous: true` and M. Bison's *Psycho Power* `powPerGaugeCardMax: 5` (`L1601`) — **wired** ✅
  - Bang/Noel `grantsNormalsBeforeAdvance`, Guile `expireToGaugeAtStartOfNextTurn`, Chun-Li `normalsRangeBonus`, Dan 0-hand Ultra cost waiver in `engine.js` — **wired** ✅
- **STILL OPEN IN CURRENT CODE (Verified via Exceed Wiki + `cards.js` comments):**
  - Season 5 `{1}` Force-cost Specials (e.g., Ragna *Inferno Divider*, Bang *Bang-Style Shuriken* [Wiki: `Cost: 1F`], Taokaka *Cat Spirit One!*, Tager *Gigantic Tager Driver* / *Spark Bolt*) still play for `0` Force (`DEFERRED` in `game/cards.js:4091, 4363, 4487, 4513, 4685` — no attack-Force-cost path exists yet).

---

## 6. CPU AI Learning Analysis (Verified Against Live `game/ai.js`)

> **Scope Check:** Avoids duplicating findings already documented in `docs/ggst-ai-findings-and-suggestions.md` (GGST Cancel heuristics, Eddie/Layer-1 updates, corner-collision payoffs, counterplay asymmetry). Focuses strictly on **newly verified bugs in live `game/ai.js`** and **new strategic lessons from the 22 newly mined videos**.

### 6.1 Four Concrete Live Bugs Found in `game/ai.js`

#### AI Bug #1 (CRITICAL) — `evalMatchupDetail` Ignores Faster Fighter's `After: Retreat` & `Hit: Push` (`game/ai.js:818–845`)
- **What the code does:** `simulateForcedBeforePos` only applies `Before:` movement before checking whether the slower fighter's attack reaches (`oppHits = cardReachesFrom(oppCard, oppAttackDist, ...)`).
- **What's broken:** In Exceed (and in `game/engine.js:3027–3028`), the faster fighter's **entire** activation — including `Hit: Push N` (e.g., *Grasp*, *Tiger Shot*, *Tiger Cannon*, *Somersault Skull Diver*, *Atomic Suplex*) AND `After: Retreat N` (most critically **Cross** and **Empty Cross**!) — resolves **before** the slower fighter checks range!
- **Impact:**
  1. The AI **literally cannot discover Empty Crossing** (`Cross` at R3–4 against a slower boosted/Ultra Strike). It evaluates `Cross` at R3 as `myHits = false, oppHits = true` (0 dmg dealt, full dmg taken) instead of `myHits = false, oppHits = false` (blanking the opponent's entire boosted Ultra for 1 Normal!).
  2. The AI also undervalues normal `Cross` at R1–2 dodging slow R1–3 attacks (*Sweep*, *Focus*) and undervalues `Hit: Push` attacks pushing a slower opponent out of R1–2 range!
- **Fix:** After determining `iGoFirst` and whether the faster attack hits (`fastHits`) and stuns, update the post-activation position for the faster fighter's `Hit: Push` (if `fastHits`) and `After: Retreat` / `After: Close` (unconditional if not stunned), and compute the slower fighter's `attackDist` from that updated position — respecting arena walls (`0` and `BOARD_SIZE - 1`) so the AI automatically knows **not** to Empty Cross with its back to the corner!

#### AI Bug #2 (HIGH) — `preferChangeCardsOverPrepare` Is 100% Dead Code (`game/ai.js:3754–3759`)
- **What the code does:**
  ```js
  const deadCount = hand.filter(c => !c.boost && !isEffectivelyInRange(c, dist, boostMods)).length;
  ```
- **What's broken:** Every single card in `game/cards.js` has a `boost` object, so `!c.boost` is **always `false`**, `deadCount` is **always `0`**, and `preferChangeCardsOverPrepare` **never returns `true`**!
- **Fix (from Tirankin's *EXCEED Tips: Change Cards*):** Trigger `Change Cards` instead of `Prepare` when:
  1. The opponent is **actively threatening a strong/lethal Strike** at the current distance & boost state (e.g., `oppBestStrikeEV > threshold` or opponent has Continuous Boosts/High Ground), **AND**
  2. Our current hand's best defensive Strike EV against that threat is deeply negative (no live answer in hand), **AND**
  3. We have Force-pitchable dead/out-of-range cards to dig deeper into the deck (`hand.length >= 3`).
  - Conversely, in low-pressure neutral, keep preferring `Prepare` (card-positive `+1`).

#### AI Bug #3 (HIGH) — `chooseFaceUp` Inverts Sagat's Actual Strategy (`game/ai.js:1733–1746`)
- **What the code does:** Penalizes `card.type === 'ultra'` by `-0.30` and `spd <= 2` by `-0.15`, without checking `dist`, `exceeded`, or `oppPublic`!
- **What's broken:** D's *Sagat's Power Budget* proves Sagat's **top 3 face-up Strikes** are:
  1. **Range 6–8 *Low Tiger Shot* (`spd === 2`)** — unbeatable because opponent has no R6–8 Normals!
  2. **Exceeded *Tiger Destruction* (`type === 'ultra'`, `2G`)** — `8 POW, 6 SPD` at R1–4, stuns *Focus* & *Sweep*!
  3. **Range 4–5 *Tiger Shot* (`spd === 4 → 5`)** — breaks *Dive*'s Speed-4 curve!
  - The current heuristic actively **penalizes** Sagat's #1 and #2 face-up plays!
- **Fix:** Evaluate `chooseFaceUp` via the existing payoff matrix: compare `min_j evalMatchup(card + faceUpBonus, oppAnswer_j)` (worst-case / opponent-best-response value when opponent sees our exact card) against the face-down Nash equilibrium EV `bestScore`. Go face-up whenever the face-up best-response EV beats face-down EV (which automatically discovers R6–8 *Low Tiger Shot*, R4–5 *Tiger Shot*, and Exceeded *Tiger Destruction*!).

#### AI Bug #4 (MEDIUM) — `buildStrikeCandidates` Allows Wasteful EX Block & Excludes Dan's Free 0-Hand Ultras (`game/ai.js:1048–1065`)
- **EX Block Waste:** `buildStrikeCandidates` generates EX pairs for every duplicate Normal including `block` / `gg_block`, and `candidateResourceCost` has no special penalty for EX Block. Per D (*LUYG: The Speed Curve*), **never play EX Block** (unless empty-hand Dan) — exclude EX Block from candidates (or penalize heavily) so the AI stops burning 2 Blocks for negligible value.
- **Dan 0-Hand Ultra Exclusion:** Line `1050` filters `c.type === 'ultra' && (c.gaugeCost || 0) > gaugeCount` without checking Dan's 0-hand-size cost waiver (`myCharacterKey === 'dan' && hand.length === 1` → setting that Ultra leaves 0 cards in hand, making its Gauge cost `0`, which `engine.js` already supports!).

---

### 6.2 New General Strategy Heuristics the CPU AI Can Learn

| # | Strategy Concept (Source Video) | Current Gap in `game/ai.js` | Concrete Actionable AI Improvement |
| :-: | :--- | :--- | :--- |
| **1** | **The High Ground Loop** (*fakey — #1 Fundamental*) | Boost scoring evaluates each boost somewhat independently of whether we *already* dominate the current Strike matrix. | Before choosing a non-`Now: Strike` Boost or `Prepare`, check our current Initiate Strike EV: if we **already hold High Ground** (`initEV >= +2.2` or opponent has no counter-boost), penalize extra slow setup turns so the AI cashes in immediately instead of giving the opponent a free *Tech* / *Retreat* turn. When opponent holds High Ground (`defendEV <= -1.8`), boost priority of **equalization** (*Tech*, counter-boost, moving out of range). |
| **2** | **Never Cross vs. Sagat / Heavy R6–8 Zoners** (*LUYG Fireball Meta*, *Sagat Power Budget*) | `evalMatchupDetail` doesn't penalize ending a Strike at Range 6–8 against a fighter with R6–8 projectiles. | Add a **post-strike distance term** to `evalMatchupDetail`: compute `endDist` after `Hit`/`After` movement and score `rangeDesirability(myChar, oppChar, endDist)`. If `oppChar` has strong R6–8 threats (Sagat, Axl, Nu-13) and we lack them, heavily penalize landing at R6–8 (especially via *Cross* or *Backstep*!). |
| **3** | **Using Opponent's Strike to Set Your Next Turn** (*Ramblin' 4/4*, *Defensive Heuristics*) | `evalMatchupDetail` evaluates pure single-Strike HP/Gauge delta + Advantage, ignoring who holds initiative next turn and at what range. | When `!iInitiated` and `!oppGrantsAdvantage`, weight `rangeDesirability(myChar, oppChar, endDist)` at `1.5×` because **we will initiate next turn** from `endDist`. |
| **4** | **Expanding the Speed Ceiling at R1** (*Biletsky — Boosting Stats*) | When opponent plays `+2 SPD` (*Light*) at Range 3, AI mostly looks for *Tech* or retreats. | When opponent holds a `+SPD` boost at R3–4 and we lack *Tech* (or want to stay aggressive), add a bonus to `Move` / `Close` into **Range 1** if we hold *Grasp* (Speed 7) or a Speed-6/7 close Special — neutralizing their R3 Speed advantage by expanding the Speed ceiling! |
| **5** | **Power/Guard Ruler & Speed-on-Slows vs. Power-on-Fasts** (*Ramblin' 1/4 & 2/4*, *Boosting Stats*) | `scoreBoostCard` uses flat linear weights (`pow * 1.2 + spd * 0.8`), ignoring our actual hand's parity and speed buckets. | Make `scoreBoostCard` **hand-aware**: value `+POW` boosts higher when hand holds **Fast/Even-POW** attacks (`4→5`, `6→7` vs *Sweep*, `7→8` vs *Focus*); value `+SPD` boosts higher when hand holds **Mid/Slow high-POW** attacks (`Sweep`, `Spike`, `Dive`, `5–7 POW` Specials) and lower when hand is only Speed 6–7 Fast pokes. |
| **6** | **"Best Best Case" Defensive Threat Pruning** (*EXCEED Tips: Defensive Heuristics*) | Nash solver spreads weight across all opponent threats, including rare god-hand Ultras that beat every card in hand — causing the AI to pick compromised middle cards. | When defending (`!iAmInitiator`), if a column `j` in payoff matrix `A` beats *every* candidate row `i` (`max_i A[i][j] < -3.0`): if total probability mass of unbeatable columns is high, prefer **Wild Swing** ("Take the L"); if low, down-weight/prune those unbeatable columns when ranking non-Wild-Swing rows so the AI picks the cleanest answer to the *beatable* threats! |
| **7** | **Turn-1 Cross / Backstep Safety Check** (*Biletsky — Attack Shapes*) | No Turn-1 opponent-max-range check. | On Turn 1 (or any R3 neutral), inspect `oppChar`'s max attack range: if opponent has **zero Range 6+ attacks** and we have ≥3 spaces behind us, increase equity of *Empty Cross* on defense and *Backstep* (if we are a zoner or want a free setup turn). |
| **8** | **Season 5 Overdrive Corner-Lock & Clock-Stalling** (*Ramblin' 5/4*) | AI doesn't differentiate permanent Exceed (S3/S7) from time-limited Overdrive (S5). | When **we** are in S5 Overdrive, increase urgency to **Strike & push toward corner** (don't spend Overdrive turns passively Preparing/retreating). When **opponent** is in S5 Overdrive, boost equity of **Retreat, Empty Cross, Block, and Wild Swing** to bleed out their Overdrive pile with minimal damage! |
| **9** | **Anti-Disrespect Mixing** (*EXCEED Tips: "Disrespect"*) | `evalMatchupDetail` already uses a mixed Nash solver (`solveMixedStrategy`), which naturally defends against pure Slow exploitation once `evalMatchupDetail` accurately models `After: Retreat` (Bug #1). | Fixing Bug #1 ensures the Nash solver mixes *Cross*/*Grasp*/*Assault* alongside *Focus*/*Sweep* on defense so human players cannot farm the CPU with greedy *Spike* / mid-speed disrespect. |

### 6.3 Character-Specific AI Upgrades (Ken, Zangief, M. Bison, Sagat, C. Viper)

| Fighter (`key`) | Specific Behavior Learned from Videos | Concrete AI Tuning |
| :--- | :--- | :--- |
| **Ken** (`ken`) | Exceed is **optional** (save Gauge for Crits & Ultras unless facing a zoner); track opponent's *Grasp* copies before firing *Shinryuken*; pair **Overpower** + Crit *Axe Kick* / *Tatsumaki* / *Sweep*; don't mindlessly recycle *Hadoken* at close range. | Lower `exceedPriority` for Ken unless `oppProfile.isZonerOrTeleporter` is true. Gate *Shinryuken* (`spd 6` R1) on unseen `grasp` count (or pair with *Quick Attack* `+1 SPD`). Only accept `hadoken_recycle` when `dist >= 3` or deck is low. |
| **Zangief** (`zangief`) | Always boost **Ki Charge** (`double_lariat`) and **Super Armor** (`ultimate_atomic_buster`); **never stack *Thick Skinned* on top of *Super Armor***; spend `1G` Crits aggressively at R1 (*Flying Power Bomb* #1); rarely Crit *Banishing Flat*; don't hoard `5G`. | Raise boost priority of `double_lariat` & `ultimate_atomic_buster`; add a guard penalizing `spinning_piledriver` boost (*Thick Skinned*) when `me.boostsInPlay` already contains `stunImmune` (*Super Armor*). Discount Crit value on `banishing_flat` when `dist <= 3` and opponent has no R4+ threat. |
| **M. Bison** (`mbison`) | Exceed is **situational** (mainly when holding 2–3 Normals to flush); pitch **Normals** (not Specials!) to Innate Action; prefer **Psycho Booster** (`nightmare_booster` boost) when hand is low/mostly Specials; pair **Psycho Power** with Crit **Head Stomp** instead of hoarding `3G` Ultras; avoid non-Crit *Sliding Kick* at R3 into *Focus*. | In Bison's `action_gauge_select`, strongly prioritize pitching low-value Normals (`focus`, `grasp`, `spike`) over Bison's core Specials (`head_stomp_mbison`, `sliding_kick`, `devil_reverse`). Lower blind Exceed priority unless `normalsInHand >= 2` or `gauge >= 4` with *Psycho Crusher* in hand. Score **Bison Dollars** (`devil_reverse` boost) very highly whenever `opp.hand.length > me.hand.length` (0-cost Draw 3 + 1G!). |
| **Sagat** (`sagat`) | Fix `chooseFaceUp` (AI Bug #3) so Sagat goes face-up with R6–8 *Low Tiger Shot*, R4–5 *Tiger Shot*, and Exceeded *Tiger Destruction*; wait for **≥1 card in discard** before firing *Tiger Shot*; combo **Swift Destruction** (`+4 SPD`) with **Reading** (*Focus* boost) naming *Dive* to strip *Tech*; use *Tiger Uppercut* defensively (not aggressively vs *Spike*). | Fix `chooseFaceUp` via matrix best-response EV. Add `+0.9` bonus to *Tiger Shot* when `me.discard.length >= 1` (and slight discount when `discard.length === 0`). When holding `focus` (*Reading*) + `tiger_cannon` (*Swift Destruction*) and `dive` is unseen, prefer naming `dive` with *Reading* before/after boosting `+4 SPD`. Do not play *Anger Charge* (`low_step_kick` boost) until implemented in `cards.js`! |
| **C. Viper** (`cviper`) | **Exceed (`3G` → Draw 5 + free Crits) is MANDATORY** — rush `3G` via **Hidden Weapons** (`emergency_combination` boost) and hits; value **Stylish** (`burning_dance` boost: Draw 3 + bonus action) and **Cheater** (`temple_massage` boost) at top tier; use **Blazing** (`burning_kick` boost) + *Grasp* as an Ignore-Armor finisher; never play broken *Exoskeleton* until Bug #1 is fixed. | Set high `exceedPriority` for C. Viper (especially when `hand.length <= 3`, maximizing `Draw 5` value!). Prioritize **Hidden Weapons** early before Exceed, and **Stylish** whenever `hand.length <= 4` AND we have a fast/high-GRD follow-up Strike for the bonus action (mitigating `Opp +3 POW`). In `evalMatchupDetail`, ensure Viper's Exceeded free Critical (`myExceeded && mb.hasOwnContinuousBoost`) sets `myCritProb = 1.0` at `0` Gauge cost! |
