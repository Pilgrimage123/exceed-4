# EXCEED — Command Manual (How to Play)

> **Goal:** Drop your opponent from **30 Life** to **0 Life** on a 9-space linear arena before they drop you. Every card in your deck works both as a **face-down Strike** (attack) and a **face-up Boost** (buff, movement, or utility).

---

## Quick Start & Controls

| Shortcut | Action |
| --- | --- |
| `?` | Toggle Command Manual overlay (`Escape` closes) |
| `S` | Initiate **Strike** |
| `B` | Play a **Boost** |
| `M` | **Move** on the arena |
| `E` | **Exceed** your fighter (when Gauge is ready) |
| `Space` / `Enter` | Advance / skip Strike playback |
| `1`–`6` / `←` `→` | Navigate Command Manual tabs while open |

---

## 01 · 60-Second Match Briefing

- **Starting Setup:** Each fighter begins with **30 Life**, a shuffled deck, an opening hand, and one **free Mulligan** before Turn 1 (set aside any opening cards, draw replacements, then shuffle the set-aside cards back).
- **The 9-Space Arena:** Positions are `1` through `9`. **Range** is the distance between the two fighters (`1`–`8`). An attack only connects if the current Range falls inside its printed **Range (`R`)** band.
- **Hand Limit & Draw:** At the end of any **non-Strike** turn, draw **1 card**. If you end a turn with more than **7 cards** (9 for Goldlewis), discard down to your limit.
- **Core Resource Loop:**
  1. **Connect (`Hit → Gauge`):** Attacks that connect go to your **Gauge** instead of Discard, fueling Ultras, Exceeding, Criticals, and Cancels.
  2. **Whiff or Stun (`Miss/Stun → Discard`):** Out-of-range or Stunned attacks go to **Discard** (no Gauge gained).
  3. **Convert (`Cards → Force`):** Discard cards from **Hand or Gauge** to pay **Force** for Movement and Boosts (**Normal / Special = 1 Force**, **Ultra = 2 Force** from both Hand and Gauge). You may **overpay** a Force cost (e.g., pitching a 2-Force Ultra for a 1-Force cost); any excess Force is lost.

### Turn Command List

On your turn, choose **one** action:

| Command | Hotkey | Cost | Effect |
| --- | --- | --- | --- |
| **Strike** | `S` | 1 Card (or Blind Wild Swing) | Set a card face-down as your attack. Opponent picks a defense, then both reveal simultaneously. |
| **Boost** | `B` | `0–2 Force` | Play a card face-up for its bottom Boost effect instead of attacking. Draw 1 at end of turn. |
| **Move** | `M` | `1 Force / space (+1 extra Force to pass opponent)` | Discard cards from Hand or Gauge to Advance, Retreat, or pass through your opponent. |
| **Change Cards** | — | Any `Force` | Spend cards from Hand or Gauge, draw cards equal to Force spent, plus end-of-turn draw. |
| **Prepare** | — | Free | Draw 1 card (plus end-of-turn draw) to refill your hand and build Force. |
| **Exceed** | `E` | `2–5 Gauge` | Once per game, spend Gauge to flip your fighter into their stronger Exceeded mode (BlazBlue loads Gauge into Overdrive). |
| **Reshuffle** | — | `1× / Game` | Shuffle your discard pile back into your deck once per game (needing a 2nd reshuffle loses immediately; manual Reshuffle unlocks BlazBlue Astral Heat). |
| **Fighter Action** | `★` | Varies | Unique Innate/Exceeded move available on select fighters. |

---

## 02 · Card Anatomy (Two Halves in One)

Every card is split into two halves: **Strike** (top) and **Boost** (bottom, below the dashed divider). Cards never show placeholder rows — only the regions that apply to that card appear.

### Card Regions Reference

| Region | Where | What It Means |
| --- | --- | --- |
| **Header & Cost** | Top row | Shows card type (`NORMAL` blue, `SPECIAL` violet, `ULTRA` rose, `ASTRAL HEAT` gold-rose), card name, and Strike **Gauge cost** (`0G` if free). Normals/Specials pitch for **1 Force**; Ultras pitch for **2 Force**. |
| **Strike Stats** | Stat bar | `R` (Range), `P` (Power), `S` (Speed), `A` (Armor), `G` (Guard). Only used when set as a Strike. |
| **Strike Effects** | Upper body | `Before:` (pre-range setup), `Hit:` (on connect), `After:` (post-hit unless Stunned), and `Cleanup:` abilities. |
| **Critical Bonus** | Gold strip *(SF only)* | Street Fighter cards with a `Critical:` line unlock those bonuses when you spend **1 Gauge** at Strike-set time. |
| **Boost Half** | Below dashed split | Shows `Instant` or `Continuous`, `⏱ 1` if **Cancelable** (Guilty Gear), Force cost (`[N Force]` or `Free`), and the Boost effect. Never costs Gauge. |

### Stat Breakdown

| Stat | Meaning |
| --- | --- |
| **R (Range)** | Required distance between fighters to hit (`1`, `1–2`, `3–6`, or `N/A` for defensive `Block`). |
| **P (Power)** | Base damage dealt on hit before subtracting the defender's Armor. |
| **S (Speed)** | Activation priority. Higher Speed resolves first; **ties are won by the Strike initiator**. |
| **A (Armor)** | Subtracted from incoming Power (`Damage = max(0, Power − Armor)`). Can reduce hits to `0`. |
| **G (Guard)** | Stun threshold. If damage taken exceeds Guard before your card activates (`Damage > Guard`), your card is **Stunned**. |

### 5 Real Card Examples

| Type | Example | Strike Side | Boost Side |
| --- | --- | --- | --- |
| **Normal** | **Cross** | `R 1–2 · P 3 · S 6 · A 0 · G 0` — *After: Retreat 3.* | Free Instant — *Advance up to 3.* |
| **SF Special** | **Hadoken** *(Ryu)* | `R 3–6 · P 4 · S 4 · A 0 · G 0` — *After: On hit, recycle to deck top & send discard top to Gauge.* **Critical (1G):** *+2 Speed.* | Free Continuous — *+2 Power, +1 Armor.* |
| **GGST Card** | **Dust** *(GG Normals)* | `R 2–3 · P 5 · S 3 · A 0 · G 4` — *Ignore Guard, Armor.* | Free Continuous `⏱ 1` *(Cancelable)* — *+4 Guard; moves to Gauge at start of next turn.* |
| **Ultra** | **Metsu Shoryuken** *(Ryu)* | `4G · R 1 · P 7 · S 5 · A 0 · G 0` — *+3 Speed if opponent initiated.* | `1 Force` Instant — *Move 2, then Strike.* |
| **Astral Heat** | **Black Onslaught** *(Ragna)* | `4G · R 2–3 · P 6 · S 6 · A 0 · G 0` — *Before: If you have exactly 1 life, +6 POW.* | Free Instant — *Draw 2. Seal this and take another action.* |

---

## 03 · Mechanics & Seasons

### Season Systems

- **BlazBlue (Season 5) — Astral Heat:** Each BlazBlue fighter has a 1-copy **Astral Heat** finisher that starts **outside your deck** (never drawn normally or hit by Wild Swing). Taking the **manual Reshuffle action** (not an automatic empty-deck reshuffle) places Astral Heat into your hand in place of your normal end-of-turn draw.
- **BlazBlue (Season 5) — Overdrive & Revert:** When a BlazBlue fighter Exceeds, the Gauge spent moves into their **Overdrive** stack instead of Discard. At the start of each of your subsequent turns, 1 card pops from Overdrive to Discard and triggers your character's Overdrive bonus. When Overdrive empties, you automatically **Revert** back to your Innate side.
- **Street Fighter (Season 3) — Critical (`1 Gauge`):** Street Fighter fighters may pay **1 Gauge** when setting a Strike to unlock yellow `Critical:` bonuses (or pay `1G` on a card without Critical text as a bluff). *Guilty Gear and BlazBlue fighters do not use Critical.*
- **Guilty Gear Strive (Season 4) — Cancel (`⏱ 1`) & GG Normals:** Boosts marked `⏱ 1` are **Cancelable**. After resolving one, spend **1 Gauge** to immediately take another action without ending your turn (chainable while you have Gauge and Cancelable Boosts). Guilty Gear fighters use the `GG Normals` pool (all 0-Force Cancelable Boosts).

> *Fighter-specific systems (such as Zato-1's Eddie, Balrog's Charge Zone, or Juri's Fuha Stocks) are documented directly on each fighter's in-match Character Panel.*

### Combat Rules

- **Exact Strike Trigger Timeline:**
  1. **Reveal & Speed:** Both cards flip face-up. Higher total **Speed** acts first (ties go to the **Initiator**).
  2. **Faster Card:** `Before` → Range check → Reactive `Block` Force-for-Armor (`+2 ARM` per Force) → Damage (`max(0, POW − ARM)`, `Ignore Armor` treats Armor as `0`) → Stun check (`DMG > GRD`, `Ignore Guard` treats Guard as `0`) → `Hit` → `After`.
  3. **Slower Card (if not Stunned):** Resolves the exact same `Before → Range → Damage → Hit → After` sequence.
  4. **Cleanup:** Connected attacks (and non-Stunned `Block`) go to **Gauge**; whiffed or Stunned cards go to **Discard**; Continuous Boosts expire or **Sustain**.
- **EX Strike, Wild Swing & Invalid Attacks:** Pair 2 matching copies for `+1 POW / SPD / ARM / GRD` (2nd copy discards on reveal). **Wild Swing** sets the top card of your deck sight unseen — always legal, and mandatory if your hand is empty or your set attack is unaffordable/illegal.
- **Set-Time Options & Face-Up Attacks:** Certain fighters/cards let you spend Gauge or Force at Strike-set time for extra modes, or reveal your Strike face-up early for stat bonuses.
- **Movement Types & Place:** `Advance` moves toward the opponent and can pass through (`+1` extra Force to pass during a Move action); `Close` stops at Range 1 without passing; `Retreat` moves away up to the arena wall; `Push`/`Pull` are forced opponent moves blocked by Movement Immunity (`Focus`); `Place` / Teleport repositions directly to a target Arena Space without counting as moving or triggering pass-through.
- **Attack Damage vs. Life Loss vs. Non-Lethal:** Attack damage subtracts Armor and can Stun; **Life Loss** bypasses Armor completely and cannot Stun; **Non-Lethal** damage cannot reduce Life below `1`.

### Boosts, Zones & Deck Rules

- **Continuous Boosts, Sustain & Timed Expiry:** Continuous boosts stay in play until your next Strike ends, then discard during Cleanup unless **Sustained** (free, conditional, or paid) or converted to Gauge on timed expiry.
- **Seal:** Permanently removes a card from play for the rest of the match — it never enters Discard or Gauge and cannot return on Reshuffle.
- **Force & Force Overpayment:** Normals/Specials = 1 Force, Ultras = 2 Force (from Hand or Gauge). Overpaying a Force cost is legal; excess Force is lost.
- **Reshuffle Limit & Deck-Out Loss:** You get **one Reshuffle per game** (either manual or automatic when drawing/Wild Swinging from an empty deck). There is **no Life loss** for Reshuffling — instead, needing a **second** reshuffle (or drawing/Wild Swinging with empty deck and empty discard) is an **immediate LOSS**.

---

## 04 · Normals Speed Ladder (`0 → 7`)

Shared across core / Street Fighter decks (community shorthand refers to Normals by Speed, e.g., `"732"` = Grasp, Spike, Sweep):

| Speed | Card | Range | Power | Armor | Guard | Key Effect |
| --- | --- | --- | --- | --- | --- | --- |
| **S0** | **Block** | `N/A` | `0` | `2` | `3` | Spend Force for +2 ARM each; adds to Gauge if not Stunned |
| **S1** | **Focus** | `1–2` | `4` | `2` | `5` | Immune to opponent movement; *After: Draw 1* |
| **S2** | **Sweep** | `1–3` | `6` | `0` | `6` | Heavy hit + 6 Guard wall; *Hit: Opponent discards 1 at random* |
| **S3** | **Spike** | `2–3` | `5` | `0` | `4` | **Ignores Armor & Guard** (dedicated wall-breaker) |
| **S4** | **Dive** | `1` | `5` | `0` | `0` | *Before: Advance 3* (can cross up past opponent) |
| **S5** | **Assault** | `1` | `4` | `0` | `0` | *Before: Close 2*; *Hit: Advantage* (take next turn) |
| **S6** | **Cross** | `1–2` | `3` | `0` | `0` | Fast poke; *After: Retreat 3* |
| **S7** | **Grasp** | `1` | `3` | `0` | `0` | Fastest Normal; *Hit: Push/Pull opponent 1–2* |

---

## 05 · Visual Combat Icons

### On-Board Strike Callouts

| Symbol | Label | Meaning |
| --- | --- | --- |
| 💥 | **Hit** | Attack connected; number indicates Life lost after Armor |
| ❌ | **Miss** | Attack whiffed out of range or target was immune |
| 💫 | **Stun** | Damage exceeded Guard — slower card discarded with no effect |
| ➡️ | **Move** | Advance, Retreat, Close, Push, or Pull shifted fighter position |
| 🛡️ | **Armor** | Block Force or bonus Armor absorbed incoming damage |
| 🩹 | **Non-Lethal** | Effect damage that cannot reduce Life below 1 |
| ✨ | **EX Pair** | Matching second copy discarded for `+1 POW / SPD / ARM / GRD` |

### Fight Log Event Symbols

| Symbol | Label | Meaning |
| --- | --- | --- |
| 🃏 | **Draw** | Cards drawn from Prepare, end-of-turn draw, Mulligan, or effects |
| 🗑️ | **Discard** | Cards sent to Discard |
| 🪫 | **Gauge** | Gauge gained, spent, or moved |
| ⚡ | **Force** | Force paid via Hand or Gauge discards |
| ⬆ | **Boost** | Face-up Boost played or sustained in play |
| ⌛ | **Boost Expires** | Continuous Boost ended and converted to Gauge |
| 📌 | **Sustain** | Continuous Boost retained past normal cleanup |
| 🔒 | **Seal** | Card removed to sealed zone permanently |
| 🔀 | **Reshuffle** | Discard pile shuffled back into deck |
| 💚 | **Heal** | Life restored |
| 🔥 | **Exceed** | Fighter transformed into Exceeded form |
| ⤵️ | **Revert** | Exceeded fighter reverted to Innate side |
| 🌀 | **Overdrive** | BlazBlue Overdrive turn-start tick |
| 🔁 | **Advantage** | Fighter earned the immediate next turn |
| ➕ | **Bonus Action** | Effect granted an extra immediate action |
| 🚫 | **Immune / Blocked** | Stun resisted, movement blocked, or option prevented |

---

## 06 · Rules & FGC Glossary

### Core & Season Terms

- **Advantage (`Adv`):** Whoever holds Advantage takes the next turn instead of turns alternating. If both gain it, the latest grant wins.
- **Astral Heat:** BlazBlue 1-copy finisher outside the deck; unlocked into hand in place of end-of-turn draw by taking the manual Reshuffle action.
- **Cancel (`⏱ 1`):** Guilty Gear mechanic: spend 1 Gauge after resolving a Cancelable Boost to immediately take another action.
- **Change Cards (`CC#`):** Spend Force to draw that many replacement cards, plus end-of-turn draw.
- **Critical (`Crit`):** Street Fighter mechanic: spend 1 Gauge when setting a Strike to unlock `Critical:` bonuses (or bluff).
- **EX Strike (`EX`):** Pair two matching copies of the same card face-down for **+1 Power, +1 Speed, +1 Armor, and +1 Guard** (second copy is discarded on reveal).
- **Overdrive:** BlazBlue Exceed mechanic: Gauge spent to Exceed ticks down 1 card per turn start for bonus effects until you Revert.
- **Revert:** Flipping an Exceeded fighter back to their Innate side.
- **Seal:** Permanently removing a card from play so it cannot enter Discard or Gauge or return on Reshuffle.
- **Sustain:** Keeping a Continuous Boost in play past normal end-of-Strike cleanup.
- **Unique Ability (`UA`):** Your fighter's Innate / Exceeded passive and character ability.
- **Wild Swing (`WS`):** Set the top card of your deck face-down sight unseen instead of a card from hand. Always legal; mandatory if your hand is empty.

### FGC Strategy Terms

- **Shoto:** Balanced all-rounder with projectile, DP reversal, and solid normals (Ryu, Ken).
- **Zoner:** Controls long range and forces approaches through projectiles (Guile, Sagat, Nu-13).
- **Rushdown:** Aggressive close-range pressure focused on closing space and maintaining Advantage.
- **Grappler:** Threatens terrifying Range 1 throws and high-reward close exchanges (Zangief, Potemkin, Iron Tager).
- **Footsies:** Mid-range spacing battle of poking, baiting whiffs, and controlling Range.
- **Punish:** Landing a clean hit against a whiffed or out-positioned attack.
- **Reversal / DP:** High-speed defensive answer when the opponent initiates a Strike (e.g., *Shoryuken*, *Metsu Shoryuken*).
- **Checkmate:** Guaranteed win line where every legal opponent card loses to your play.
- **Option Select (OS):** A single play that safely covers multiple rival responses at once.
