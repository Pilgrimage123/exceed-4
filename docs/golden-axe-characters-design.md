# Golden Axe — 4-Fighter Beginner Quartet Design (`Ax Battler`, `Tyris Flare`, `Gilius Thunderhead`, `Death Adder`)

**Date:** 2026-12-25 (v2 Redesign — post-adversarial critique; synced 2026-12-31)  
**Certification:** **Level 1 Ready-to-Play Certified (4/4 ✅, 2026-12-31)** — see [`./golden-axe-audit-experience-and-certification.md`](./golden-axe-audit-experience-and-certification.md)  
**Franchise / Ruleset:** *Golden Axe* (1989 Arcade Classic) — **Standalone Core Exceed Rules (`isCustom: true`, zero extra season mechanic)**  
**Complexity Target:** Strictly **simpler than Ryu** (`1.0 ★ – 1.25 ★` Mechanical Complexity vs. Ryu's `1.5 ★½`; `1.0 ★ – 1.5 ★½` Play Difficulty; **zero bespoke character prompts**, **zero custom zones/tokens**).  
**Roster Balance Goal:** Directly fills the **4 most under-represented archetypes** in the current **69-fighter** roster (post-Wave 1: `counter 5`, `grappler 7`, `footsies 8`, `setup 8`) with **`0` new `rushdown` or `mixup` fighters**, dropping roster imbalance from `χ² = 14.49` (`p < 0.05`) down to statistically balanced **`χ² = 11.67`** (`p > 0.05`).

---

## 1. Quartet Design Philosophy & v2 Revision Summary

### Authentic *Golden Axe* Identity Without Rules Bloat
In *Golden Axe* (1989), the heroes share pure melee-plus-mount fundamentals (**Bizarrians**) while differing dramatically in their **Magic Potion capacity** — **Gilius** holds the smallest magic pool (quick, cheap Thunder), **Ax Battler** is balanced (Earth/Volcano), **Tyris Flare** is the frail supreme mage who hoards potions to unleash the **Fire Dragon**, and **Death Adder** wields the stolen **Golden Axe** as a slow, crushing boss.

In *Exceed*, **Gauge → Exceed / Ultras** captures that exact *Golden Axe* asymmetry with **zero extra season rules**:
- **Asymmetric Magic Tiers (`Ultra` Costs):**
  - **Gilius Thunderhead (Low Magic — 3 Pots):** **`1G` + `2G`** snappy close-range Thunder Ultras (no healing).
  - **Ax Battler (Medium Magic — 6 Pots):** **`2G` + `3G`** balanced midrange Earth/Volcano Ultras.
  - **Tyris Flare (Supreme Magic — 9 Pots):** **`2G` + `4G`** Fire Pillars & iconic **Dragon's Breath**, fueled by a real **Sustained Magic-Potion Setup** engine.
  - **Death Adder (Boss Magic — Stolen Golden Axe):** **`2G` + `4G`** towering boss Ultras alongside `Potemkin` / `Zangief` / `E. Honda`.
- **Zero Dominated or Copy-Pasted Boosts:** Every one of the 28 signature Boosts is audited against the shared `NORMALS` baseline (`Grasp: 0F +2 POW`, `Sweep: 0F +2 SPD`, `Spike: 0F +1 ARM, +3 GRD`). None is strictly worse than a Normal, and **no two cards across the 4 fighters share an identical Boost**.
- **Normal-Safe Passives:** Every combat passive is scoped so standard `NORMALS` (`Focus`, `Sweep`, `Dive`, `Spike`) cannot be exploited into `7–8 GRD` walls, double-discards, or `SPD 7` / `10 POW` `R1–5` railguns.

### Quartet Overview & Live Roster Balance Impact (`69 → 73`)

| # | Fighter (`key`) | Archetype | Live Roster Shift (`69 → 73`) | Mech. Cplx / Play Diff | Exceed / Ultras | Core Beginner Teaching Hook |
| :---: | :--- | :---: | :--- | :---: | :---: | :--- |
| **1** | **Ax Battler** (`axbattler`) | **`footsies`** | `8 → 9` (`11.6% → 12.3%`) | **`1.0 ★ / 1.0 ★`** | `3G` / `2G, 3G` | **Spacing & Knockback Card Advantage:** Pushing the opponent draws `1` card (`+1 POW, +1 GRD` at `R2–4` Exceeded). |
| **2** | **Tyris Flare** (`tyris`) | **`setup`** | `8 → 9` (`11.6% → 12.3%`) | **`1.25 ★ / 1.25 ★`** | `3G` / `2G, 4G` | **Sustained Magic-Potion Engine:** Keeping Sustained/Brewing Boosts alive through Cleanup brews `+1` Gauge for her `4G` Fire Dragon. |
| **3** | **Gilius Thunderhead** (`gilius`) | **`counter`** | `5 → 6` (`7.2% → 8.2%`) | **`1.0 ★ / 1.0 ★`** | `3G` / `1G, 2G` | **Armored Counter-Swing (Specials/Ultras):** Defending Specials/Ultras gain `+1 GRD`; taking a non-Stun hit grants `+2/+3 POW` on offense or defense. |
| **4** | **Death Adder** (`deathadder`) | **`grappler`** | `7 → 8` (`10.1% → 11.0%`) | **`1.0 ★ / 1.5 ★½`** | `4G` / `2G, 4G` | **Point-Blank Armor Crush:** Reels foes into `R1` where Specials/Ultras gain `Ignore Armor` (`+2 POW` Exceeded), crushing `Block`/`Focus`. |

- **Statistical Impact (vs. current 69-fighter roster):**
  - `rushdown`: `20 (29.0% → 27.4%)` · `zoner`: `11 (15.9% → 15.1%)` · `mixup`: `10 (14.5% → 13.7%)`
  - `footsies`: `8 → 9 (12.3%)` · `setup`: `8 → 9 (12.3%)` · `grappler`: `7 → 8 (11.0%)` · `counter`: `5 → 6 (8.2%)`
  - **Chi-square (`df = 6`):** **`14.49` (`p < 0.05` ⚠️) → `11.67` (`p > 0.05` ✅, statistically balanced!)**.

---

## 2. Ax Battler — Broadsword Spacing & Knockback Footsies (`footsies`)

- **Key:** `axbattler` (`isCustom: true`, `isStreetFighter: false`, `isMortalKombat: false`, `exceedCost: 3`)
- **Persona:** `{ style: 'footsies', preferredRanges: [2, 3], aggression: 0.56, defensiveHabit: 0.52, signatureKeys: ['ax_broadsword_slash', 'ax_chicken_leg_bizarrian', 'ax_earth_tremor', 'ax_earthshaker'] }`
- **Deck:** `16` Standard `2×8` Normals + `10` Specials + `4` Ultras = **`30` cards**
- **Ratings:** Mechanical Complexity **`1.0 ★`** (simpler than Ryu `1.5 ★½`) | Play Difficulty **`1.0 ★`**

### Character Abilities
- **Innate (*Broadsword Reach*):** Once per Strike, when your attack **Pushes** the opponent (even against the edge of the arena), **draw `1` card**.
- **Exceed (`3` Gauge — *Earthshaker's Might*):** When you Exceed, **Push the opponent `1` space** and **draw `1` card**. Your **Special and Ultra Attacks** at **Range 2–4** have **`+1 POW` and `+1 GRD`**. Once per Strike, when your attack **Pushes** the opponent, **draw `1` card**.

### Signature Kit (7 Unique Cards × 2 Copies)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Broadsword Slash** | Special | — | `2–3` | `4 / 4 / 0 / 3` | `Hit: Push 1.` | `0F [+] +1 POW, +1 SPD.` |
| **Flying Tackle** | Special | — | `1–2` | `4 / 5 / 0 / 1` | `Before: Close 2. Hit: Push 1.` | `0F Advance 1 or Retreat 1. Draw 1.` |
| **Chicken Leg Bizarrian** | Special | — | `1–3` | `5 / 3 / 1 / 3` | `Before: Close 1. Hit: Push 2.` | `0F Now: Retreat 2. [+] +1 POW.` |
| **Earth Tremor** | Special | — | `2–4` | `4 / 4 / 0 / 1` | `Ignore Armor. Hit: Push 1.` | `0F [+] +0~1 RNG, +1 SPD.` |
| **Barbarian Parry** | Special | — | `1–3` | `4 / 3 / 1 / 4` | `If the opponent initiated, +2 SPD. Hit: Push 1.` | `0F Retreat 1. Add this card to your Gauge.` |
| **Volcano Eruption** | Ultra | `2G` | `2–4` | `6 / 4 / 0 / 3` | `Hit: Push 2.` | `0F Push 2. Draw 1.` |
| **Earthshaker** | Ultra | `3G` | `1–3` | `6 / 4 / 1 / 4` | `Ignore Guard. Hit: Push 2.` | `1F [+] +2 POW, +2 SPD.` |

### Stat Band, Counterplay & Anti-Clone Check
- **Averages (7 cards, synced to live `game/cards.js`):** `avgPow: 4.71` (`5.71` Exceeded at `R2–4`), `avgSpd: 3.86`, `avgArm: 0.43`, `avgGrd: 2.71`.
- **Range Coverage:** `R1: 4`, **`R2: 7`, `R3: 6` (true `R2–3` footsies peak)**, `R4: 2`. Keywords: `1` Ignore Armor, `1` Ignore Guard (`3G`), `0` Stun Immunity.
- **Post-v2 Balance Sync:** `Earth Tremor` updated `3/4/0/2 → 4/4/0/1` and `Volcano Eruption` updated `5/4/0/2 → 6/4/0/3` in live `game/cards.js`.
- **Why True `Footsies` & Anti-Clone:** Unlike `Mai Natsume` (`R2–3` initiator burst + BB Overdrive), `Ryu` (`Action: Move 1` + SF Criticals), `Liu Kang` (Normal rushdown), `Urien` (Push → Life Loss), or `E. Honda` (wall-push Life Loss), Ax Battler turns **spacing control (Push)** directly into **card advantage (`Draw 1`)**—including on `Grasp` when choosing Push—and rewards holding the `R2–4` midrange pocket in Exceed rather than mindless `R1` brawling. `Volcano Eruption` (`2G`) no longer grants `Advantage`, eliminating the v1 autopilot button.
- **Counterplay:** Stay inside `R1` to deny his Exceed `R2–4` bonus (`+1 POW, +1 GRD`), use movement-immune attacks (`Focus`, `Iron March`) to stop his Push-draw engine, or zone him from `R5+`.
- **Portrait Direction:** Classic 1989 arcade barbarian with bare muscular chest, royal-blue loincloth & weathered leather waist belt, studded brown leather forearm bracers, bare hands gripping a battle-nicked two-handed steel broadsword in a 12° Dutch-tilt foreshortened cleave, golden-brown wind-whipped hair, and shattering volcanic magma shards against `#000000`.

---

## 3. Tyris Flare — Beginner Magic-Potion Setup (`setup`)

- **Key:** `tyris` (`isCustom: true`, `isStreetFighter: false`, `isMortalKombat: false`, `exceedCost: 3`)
- **Persona:** `{ style: 'setup', preferredRanges: [2, 4], aggression: 0.54, defensiveHabit: 0.48, signatureKeys: ['tyris_ember_bolt', 'tyris_flame_ward', 'tyris_magic_potion', 'tyris_dragons_breath'] }`
- **Deck:** `16` Standard `2×8` Normals + `10` Specials + `4` Ultras = **`30` cards**
- **Ratings:** Mechanical Complexity **`1.25 ★`** (strictly simpler than Ryu `1.5 ★½`, and the simplest `Setup` fighter in the entire roster vs. `3.0–5.0 ★`!) | Play Difficulty **`1.25 ★`**

### Character Abilities
- **Innate (*Dragon Kindle*):** At **Cleanup** (after one-shot Boosts expire), if you still have **at least 1 Continuous Boost in play** and were **not Stunned** this Strike, add the **top card of your deck to your Gauge**.
- **Exceed (`3` Gauge — *Dragon Queen's Flame*):** When you Exceed, **draw `1` card** and **Retreat `1`**. While you have **at least 1 Continuous Boost in play**, your **Special and Ultra Attacks** have **`+1 POW` and `+1 SPD`**. At **Cleanup**, if you still have at least 1 Continuous Boost in play and were not Stunned, add the top card of your deck to your Gauge.

### Signature Kit (7 Unique Cards × 2 Copies)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Amazon Saber** | Special | — | `1–2` | `4 / 4 / 0 / 1` | `Before: Close 1. Hit: Gain Advantage.` | `1F [+] +1 POW. Sustain: If you were not Stunned.` |
| **Red Dragon Mount** | Special | — | `1–3` | `4 / 4 / 0 / 2` | `Before: Advance 2. Hit: Push 1.` | `0F Now: Advance 2 or Retreat 2. [+] +1 POW.` |
| **Ember Bolt** | Special | — | `2–5` | `4 / 4 / 0 / 0` | `Hit: Push 1.` | `1F [+] +0~1 RNG, +1 POW. Sustain: If you were not Stunned.` |
| **Flame Ward** | Special | — | `1–3` | `4 / 3 / 1 / 4` | `Hit: Draw 1.` | `1F [+] +1 ARM, +2 GRD. Sustain: If you were not Stunned.` |
| **Magic Potion** | Special | — | `2–4` | `4 / 3 / 0 / 3` | `Ignore Armor. Hit: Add the top card of your deck to your Gauge.` | `0F [+] +1 SPD, +2 GRD. At the start of your next turn, add this to your Gauge.` |
| **Fire Pillars** | Ultra | `2G` | `2–4` | `6 / 4 / 0 / 3` | `Hit: Push 2.` | `0F Now: Draw 1. [+] +1 POW, +1 SPD.` |
| **Dragon's Breath** | Ultra | `4G` | `1–5` | `8 / 4 / 0 / 4` | `Ignore Guard. Hit: Push 3.` | `1F [+] +3 POW.` |

### Stat Band, Breakpoint Audit & Anti-Clone Check
- **Averages (7 cards, synced to live `game/cards.js`):** `avgPow: 4.86` (`5.86` Exceeded with Boost), `avgSpd: 3.71` (`4.71` Exceeded with Boost), `avgArm: 0.14`, `avgGrd: 2.43`.
- **Range Coverage:** `R1: 4`, **`R2: 7` (peak)**, `R3: 6`, `R4: 4`, `R5: 2`. Keywords: `1` Ignore Armor, `1` Ignore Guard (`4G`), `0` Stun Immunity.
- **Why True `Setup` & Railgun Fix:**
  - Because *Dragon Kindle* checks at **Cleanup** (after standard one-shot Boosts expire), normal Boosts (`Grasp`/`Sweep`) **do not** brew Gauge — and **`Magic Potion`** uses standard `expireToGaugeAtStartOfNextTurn` semantics (identical to `gg_spike`: it goes to **Gauge** at the start of Tyris's next turn only if no Strike happens first, and is discarded at normal Strike Cleanup). Thus *Dragon Kindle* at Cleanup is fueled specifically by Tyris's **3 Sustained Boosts** (`Amazon Saber`, `Ember Bolt`, `Flame Ward`).
  - **Post-v2 Balance & ADR-0020 Sync:** Per `ADR-0020` #1, all three `sustainIfNotStunned` Boosts were raised from `0F → 1F`. Live stats also reflect `+1 POW` on `Ember Bolt` / `Flame Ward` / `Magic Potion` (`+1 GRD`, `+2 GRD` on Boost), `Fire Pillars` (`6/4/0/3`), and `Dragon's Breath` (`8/4/0/4`). Tyris's own-boost checks ignore **Hostile Boosts** (`ownerId !== player.id`).
- **Anti-Clone Check:** Distinct from `Urien` (Push/Pull mirror-bounce Life Loss + SF Criticals), `Rachel Alucard` (directional Silpheed Action + Range 2–4 shock trap + BB Overdrive), and `Sub-Zero` (`-1 opp SPD` chill aura + MK Fatality). Tyris is the roster's pure **Sustained Potion-Brewing Gauge Engine → `4G` Dragon Finisher**.
- **Counterplay:** Clear her Sustained Boost with `Dive` (`Tech`), or Stun her modest `GRD 0–2` attacks to strip *both* her Sustained Boosts and her Cleanup Gauge brew in one hit.
- **Portrait Direction:** Canonical 1989 *Golden Axe* Amazon warrior (matching Storm Collectibles equipment reference): crisp white halter bikini top & white briefs with crimson-red edge trim and crossed neck straps (no shoulder pauldrons or metal armor), white forearm bracers with crimson-red trim, bare hands gripping her straight double-edged silver medieval longsword with dark ornate crossguard & gold ricasso filigree, wind-whipped vibrant ginger-auburn hair with bangs, fierce kiai shout, and a roaring **Fire Dragon** flame spirit erupting across the outer wings against `#000000`.

---

## 4. Gilius Thunderhead — Beginner Armored Counter Tank (`counter`)

- **Key:** `gilius` (`isCustom: true`, `isStreetFighter: false`, `isMortalKombat: false`, `exceedCost: 3`)
- **Persona:** `{ style: 'counter', preferredRanges: [1, 2], aggression: 0.48, defensiveHabit: 0.68, signatureKeys: ['gilius_battle_axe_cleave', 'gilius_storm_brace', 'gilius_thunder_bolt', 'gilius_thunderheads_wrath'] }`
- **Deck:** `16` Standard `2×8` Normals + `10` Specials + `4` Ultras = **`30` cards**
- **Ratings:** Mechanical Complexity **`1.0 ★`** (simpler than Ryu `1.5 ★½`, and the simplest `Counter` fighter in the entire roster vs. `2.5–3.5 ★`!) | Play Difficulty **`1.0 ★`**

### Character Abilities
- **Innate (*Dwarven Grit*):** Your **Special and Ultra Attacks** have **`+1 GRD`** (and **`+1 ARM`** when defending). Whenever you are hit by an attack and **not Stunned**, your **Special or Ultra Attack** has **`+2 POW`**.
- **Exceed (`3` Gauge — *Thunderhead's Stand*):** When you Exceed, **Close `2`** and **draw `1` card**. Your **Special and Ultra Attacks** have **`+1 ARM` and `+1 GRD`**. Whenever you are hit by an attack and **not Stunned**, your **Special or Ultra Attack** has **`+3 POW`**.

### Signature Kit (7 Unique Cards × 2 Copies)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Battle-Axe Cleave** | Special | — | `1–2` | `4 / 2 / 1 / 5` | `You cannot be Pushed or Pulled.` | `0F [+] +2 ARM, +1 GRD.` |
| **Dwarven Headbutt** | Special | — | `1–1` | `4 / 4 / 1 / 3` | `Before: Close 2. Hit: Push 1.` | `0F Close 2, then Strike.` |
| **Iron-Beard Overhead** | Special | — | `1–2` | `4 / 3 / 0 / 4` | `Ignore Armor. Hit: Push 1.` | `0F [+] +1 POW, +2 GRD.` |
| **Dwarven Tackle** | Special | — | `1–2` | `4 / 4 / 0 / 3` | `Before: Advance 1. Hit: Gain Advantage.` | `0F [+] +1 SPD, +2 GRD.` |
| **Storm Brace** | Special | — | `1–3` | `3 / 2 / 2 / 4` | `Hit: Draw 1.` | `0F [+] +2 ARM. If you were hit this Strike, add this to your Gauge.` |
| **Thunder Bolt** | Ultra | `1G` | `1–4` | `4 / 4 / 0 / 4` | `Hit: Push 1. Gain Advantage.` | `0F [+] +1 POW, +1 ARM, +2 GRD.` |
| **Thunderhead's Wrath** | Ultra | `2G` | `1–2` | `5 / 3 / 2 / 5` | `Ignore Guard. Hit: Push 1.` | `1F [+] +2 POW, +2 ARM.` |

### Stat Band, Breakpoint Audit & Anti-Clone Check
- **Averages (7 cards, synced to live `game/cards.js`):** `avgPow: 4.00` (leaps to **`6.00` / `7.00`** on non-Stunned counter-hit!), `avgSpd: 3.14` (deliberately slow so faster pokes strike his Armor/Guard first), `avgArm: 0.86`, `avgGrd: 4.00`.
- **Range Coverage:** **`R1: 7` (peak)**, `R2: 6`, `R3: 2`, `R4: 1`. Keywords: `1` Ignore Armor, `1` Ignore Guard (`2G`), `0` Stun Immunity.
- **Post-v2 Sync:** `Iron-Beard Overhead` and `Thunderhead's Wrath` updated `Hit: Push 2 → Push 1`; `Thunder Bolt` extended `Range 1–3 → 1–4`.
- **v2 Stall, Normal-Abuse & Lore Fixes:**
  - **Scoping to Specials & Ultras:** `Focus` (`2 ARM / 5 GRD`) and `Sweep` (`0 ARM / 6 GRD`) stay completely unmodified—eliminating the broken v1 `3 ARM / 7 GRD / 7 POW` `Focus` and `1 ARM / 8 GRD / 9 POW` `Sweep` walls. His highest defending Guard is now `Battle-Axe Cleave` (`1 ARM / 6 GRD` Innate; `2 ARM / 6 GRD` Exceeded)—tough, but cleanly breakable by `Spike` or `Ignore Armor`/`Ignore Guard`.
  - **Active Against Passive Opponents:** The `+2/+3 POW` counter-hit triggers whenever Gilius absorbs a non-Stun hit—**whether defending OR initiating** with his slow armored swings—and his Exceed now grants **`Close 2, Draw 1`** instead of healing, so passive Zoners can no longer leave him with blank text.
  - **Canonical Low-Magic Dwarf:** Removed all non-canon healing (`0F Gain 2 Life, Draw 1`) and non-canon `SPD 5` ninja rolls (`Dwarven Roll`), and gave him canonical **3-Pot `1G` + `2G` close-range Thunder Ultras**.
- **Anti-Clone Check:** Distinct from `Gouken` (defensive hit → `+1 Gauge` & non-attack Life Loss + SF Criticals), `Kenshi` (`R2–4` pocket + `R3+` Reflect + MK Fatality), `Anji` (`{1}` Force `-1 SPD / +2 GRD`), `Hakumen` (`8G` Overdrive), and `Baiken` (`{1} Pull 2` Action).
- **Counterplay:** `Spike` (`Ignore Armor, Ignore Guard`, `SPD 3`) cleanly stuns his `SPD 2` Specials and denies the counter-swing; `Ignore Armor` grapplers (`Death Adder`) punish his Armor-heavy cards at `R1`; Zoners keep him outside `R3`.
- **Portrait Direction:** Stocky, broad-shouldered veteran dwarf in emerald-green tunic with rugged leather shoulder trim, brown belt/bracers & riveted horned iron Viking helmet, roaring behind a whipping braided snow-white beard, bare hands swinging a foreshortened notched double-headed battle-axe crackling with electric cyan-white **Thunder** arcs against `#000000`.

---

## 5. Death Adder — Beginner Heavy Boss Grappler (`grappler`)

- **Key:** `deathadder` (`isCustom: true`, `isStreetFighter: false`, `isMortalKombat: false`, `exceedCost: 4`)
- **Persona:** `{ style: 'grappler', preferredRanges: [1, 1], aggression: 0.68, defensiveHabit: 0.50, signatureKeys: ['deathadder_tyrants_choke_slam', 'deathadder_golden_axe_overhead', 'deathadder_golden_axe_shockwave', 'deathadder_wrath_of_the_golden_axe'] }`
- **Deck:** `16` Standard `2×8` Normals + `10` Specials + `4` Ultras = **`30` cards**
- **Ratings:** Mechanical Complexity **`1.0 ★`** (simpler than Ryu `1.5 ★½` and Potemkin `1.5 ★½`) | Play Difficulty **`1.5 ★½`** (slow `SPD 2–3` boss pacing + `4G` Exceed)

### Character Abilities
- **Innate (*Tyrant's Grip*):** Your **Special and Ultra Attacks** at **Range 1** have **`Ignore Armor`**.
- **Exceed (`4` Gauge — *Power of the Golden Axe*):** When you Exceed, **Pull the opponent `2` spaces** (without pulling past you) and **draw `1` card**. Your **Special and Ultra Attacks** at **Range 1** have **`Ignore Armor`** and **`+2 POW`**.

### Signature Kit (7 Unique Cards × 2 Copies)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Golden Axe Overhead** | Special | — | `1–2` | `6 / 2 / 1 / 4` | `Hit: Pull 1 (not past you).` | `0F [+] +1 POW, +1 ARM.` |
| **Tyrant's Choke Slam** | Special | — | `1–1` | `5 / 4 / 0 / 2` | `Hit: Gain Advantage.` | `0F Pull 2 (not past you). Draw 1.` |
| **Axe Shoulder Charge** | Special | — | `1–2` | `4 / 3 / 2 / 4` | `Before: Close 2.` | `0F Now: Close 1. [+] +1 ARM, +2 GRD.` |
| **Golden Axe Shockwave** | Special | — | `2–5` | `4 / 3 / 0 / 2` | `Hit: Pull 2 (not past you).` | `0F Now: Pull 1 (not past you). [+] +1 POW.` |
| **Iron March** | Special | — | `1–2` | `5 / 2 / 1 / 5` | `Before: Close 2. You cannot be Pushed or Pulled.` | `0F Close 1. Add this card to your Gauge.` |
| **Crushing Judgment** | Ultra | `2G` | `1–2` | `7 / 3 / 1 / 5` | `Before: Close 2. Hit: Pull 1 (not past you).` | `1F Close 2, then Strike.` |
| **Wrath of the Golden Axe** | Ultra | `4G` | `1–1` | `9 / 2 / 2 / 6` | `Ignore Guard.` | `1F [+] +3 POW, +1 ARM.` |

### Stat Band, Breakpoint Audit & Anti-Clone Check
- **Averages (7 cards, synced to live `game/cards.js`):** `avgPow: 5.71` (classic heavyweight tier alongside `Zangief 6.1`, `Iron Tager 6.3`, `E. Honda 5.1`; leaps to **`7.71`** Exceeded at `R1`), `avgSpd: 2.71` (lumbering boss speed like `Potemkin 2.4` / `Goro 3.0`), `avgArm: 1.00`, `avgGrd: 4.00`.
- **Range Coverage:** **`R1: 6` (peak)**, `R2: 5`, `R3: 1`, `R4: 1`, `R5: 1` (plus `Before: Close 2` on 3 attacks & `Pull` on 3 attacks + 2 Boosts + Exceed). Keywords: `0` printed Ignore Armor (gained strictly at `R1` via Innate), `1` Ignore Guard (`4G`), `0` Stun Immunity.
- **Post-v2 Sync:** `Tyrant's Choke Slam` Boost gained `Draw 1.`; `Golden Axe Shockwave` updated `GRD 0 → 2`; `Crushing Judgment` updated `6/3/1/4 → 7/3/1/5`.
- **v2 Grappler, Canon & Balance Fixes:**
  - **True `R1` Grappler Identity:** Replaced the unfun `5+ dmg → random discard` passive (which double-triggered `Sweep` and rewarded `R2–5` brawling) with **Range-1 `Ignore Armor`** (cutting cleanly through `Block` and `Focus`—classic fighting-game *Grappler beats Blocking*). Attacks now **Pull** opponents *into* `R1` (`Overhead`, `Shockwave`, `Crushing Judgment`) and **keep them at `R1` with Advantage** (`Tyrant's Choke Slam`) instead of pushing them away.
  - **100% Canonical Boss Kit:** Replaced the non-canon `Shield Bash` with **Axe Shoulder Charge**, renamed his ranged fissure to **Golden Axe Shockwave**, upgraded **Wrath of the Golden Axe** to a true **`4G` `R1–1`** boss command-grab climax (`9/2/2/6` → `11/2/2/6` Exceeded, directly calibrated against `Potemkin`'s `4G` `11/0/0/7` and `Zangief`'s `4G` `11/5/0/0`), and priced `Crushing Judgment`'s approach Boost at **`1F`** so his Grappler mobility tax stays intact.
- **Anti-Clone Check:** Distinct from `Potemkin` (`R1` init `+1/+2 POW & ARM` + GGST Cancel), `Zangief` (`R1` Critical), `Goro` (`+1 ARM` Normals + `{1} Close 2` Action + MK Fatality), `Iron Tager` (`selfMoveCap: 2`), and `E. Honda` (wall-push Life Loss).
- **Counterplay:** Stay at `R2+` (`Cross` Retreat 3, `Assault` Boost Retreat 4, `Push`) to completely turn off *both* his `Ignore Armor` and Exceed `+2 POW`, or outspeed and Stun his `SPD 2–4` Specials (`Tyrant's Choke Slam` only has `2 GRD`!).
- **Portrait Direction:** Towering, monstrously muscular dark-bronze warlord boss in a battered dark-steel helmet with two massive curved bull horns (no bat-wings), spiked dark-gunmetal pauldrons, crimson-trimmed barbarian armor & whipping crimson waist sash, lunging asymmetrically in a 12° Dutch-tilt foreshortened smash with the radiant solid-gold **Golden Axe** amid crimson-violet chaos lightning and molten gold sparks against `#000000`.

---

## 6. Cross-Kit Quality, Boost Audit & Engine Readiness

| Verification Criterion | Ax Battler | Tyris Flare | Gilius Thunderhead | Death Adder |
| :--- | :---: | :---: | :---: | :---: |
| **Mechanical Complexity `< 1.5` (Simpler than Ryu)** | `1.0 ★` ✅ | `1.25 ★` ✅ | `1.0 ★` ✅ | `1.0 ★` ✅ |
| **Play Difficulty `≤ 1.5` (Beginner-Friendly)** | `1.0 ★` ✅ | `1.25 ★` ✅ | `1.0 ★` ✅ | `1.5 ★½` ✅ |
| **Asymmetric *Golden Axe* Magic Tiers (Ultras)** | `2G / 3G` ✅ | `2G / 4G` ✅ | `1G / 2G` ✅ | `2G / 4G` ✅ |
| **Zero Strictly Dominated / Duplicate Boosts (`28/28`)** | `7/7` unique ✅ | `7/7` unique ✅ | `7/7` unique ✅ | `7/7` unique ✅ |
| **Normal-Safe Passive (`Focus`/`Sweep`/`Dive` Safe)** | Yes ✅ | Yes ✅ | Yes ✅ | Yes ✅ |
| **Lacking Archetype Covered** | `footsies` ✅ | `setup` ✅ | `counter` ✅ | `grappler` ✅ |

### Arcade-Faithful Ultra Animation Choreography (`0:00`–`1:37` Reference)
Modeled after the 1989 *Golden Axe* Arcade chapter of [`Golden Axe Series All Magic Attacks`](https://www.youtube.com/watch?v=Z5mgEOdZVRE) (`0:00`–`1:37`; Death Adder does not appear in that clip and remains unchanged):

- **Shared Cast Startup (`axbattler`, `gilius`, `tyris`):**
  - Crisp-cut into a raised-arm `spell_channel` **Action Frame** (`tyris_spell_channel.webp`, `axbattler_spell_channel.webp`, `gilius_spell_channel.webp` — all VFX-free per ADR-0023/0024).
  - Preloaded `tyris_magic_potion.webp` hovers in a horizontal row above the caster's head matching each **Ultra**'s **Gauge** cost (`1`–`4` blue Magic Pots), rising during post-**Superfreeze** windup (`u = 0.00–0.28`) and popping in a cyan-white flash as the spell erupts.
- **Ax Battler:**
  - **`Volcano Eruption` (`2G`, 2 pots):** Arcade Lv4 caldera — bubbling yellow-gold magma ring, vertical red-orange-white central magma core pillar, symmetrical giant billowy grey-white mushroom smoke crown (`source-over`), and high-arcing jagged volcanic boulders.
  - **`Earthshaker` (`3G`, 3 pots):** Escalated full-stage cataclysm — blazing magma floor fissure, 5 jagged basalt spires, dense Arcade Lv3–4 ground fireballs, multiple towering mushroom smoke plumes, raining boulders, and twin seismic rings.
- **Tyris Flare:**
  - **`Fire Pillars` (`2G`, 2 pots):** 4 tall conical spiraling crimson-orange-yellow fire pillars sweeping rapidly from Tyris across the arena floor (Arcade Lv2/Lv4 cadence), adding Arcade Lv3–4's faint translucent crimson winged dragon silhouette behind Tyris strictly when **Exceeded** (per **VFX Escalation Law**).
  - **`Dragon's Breath` (`4G`, 4 pots):** Colossal painted silver-grey dragon head **Stage Summon** (`tyris_dragon_head.webp`, `entryCurve: 'sky_corner_head'`, calibrated `mouth` socket, zero baked-in fire) descending from the caster's upper sky corner and breathing a diagonal gold-orange-crimson fire torrent that curls upward into a huge ground fireball splash.
- **Gilius Thunderhead:**
  - **`Thunder Bolt` (`1G`, 1 pot):** Arcade Lv1/Lv2 fusion — vertical jagged cyan-white bolt channeling directly through Gilius in a crackling electric cage paired with a target strike erupting in thick billowy white ground steam plumes (`source-over`).
  - **`Thunderhead's Wrath` (`2G`, 2 pots):** Arcade Lv3 3-bolt full-arena forked lightning cage (caster center + wide left/right flanking forked bolts) with massive billowy white ground steam plumes and shockwave rings (no non-arcade spinning axe rings).

### Future Engine Implementation Notes (Built on Existing Declarative Hooks)
- **`game/engine.js`:**
  - **Ax Battler:** Add a lightweight `pushDrawCards: 1` check in `pushAway` (mirroring `pushPullBoostLifeLossTriggered`, once per Strike when `this._inStrike && amount > 0`) + `attackStatMods` (`range >= 2 && range <= 4` in Exceed) + `onExceed` (`pushAway(1)` + `draw(1)`).
  - **Tyris Flare:** Uses existing `sustainIfNotStunned: true` (3 cards), existing `expireToGaugeAtStartOfNextTurn: true` (`Magic Potion`), existing `onStrikeCleanup` (checks `boostsInPlay.length >= 1 && !wasStunned` → `addTopDeckToGauge`, which naturally runs *after* one-shot Normal Boosts expire!), and `attackStatMods` (`+1 POW, +1 SPD` in Exceed while `boostsInPlay.length >= 1`).
  - **Gilius Thunderhead:** Uses existing `attackStatMods` (defending Special/Ultra `+1 GRD` / `+1 ARM, +1 GRD`), `liveStatMods` (`ctx.wasHit` on Special/Ultra → `+2/+3 POW`), existing `toGaugeIfWasHitThisStrike: true` (`Storm Brace`), and `onExceed` (`closeSelf(2)` + `draw(1)`).
  - **Death Adder:** Uses `attackStatMods` / `liveStatMods` (`range === 1 && (type === 'special' || type === 'ultra')` → `ignoreArmor: true`, plus `pow: +2` in Exceed) and `onExceed` (`pullTowardWithoutPassing(2)` + `draw(1)`).
- **UI Season Label (`game/fighter-preview.js`, `game/shell.html`, `scripts/validate-card-schema.mjs`):** Add a lightweight `isGoldenAxe: true` display branch (`season: 'Golden Axe'`, `seasonMechanic: 'Core Rules (No Season Mechanic)'`, `seasonKey: 'ga'`) so Fighter Select and Preview display the *Golden Axe* badge cleanly.
- **Validation Gate:** When implemented in `game/cards.js`, verify each fighter against the certified 12-fighter Balance Gauntlet (`node scripts/benchmark-ai.mjs --mode=balance --fighters=<key> --runs=5 --rollouts=64`, target `40%–60%` WR, `0` illegal fallbacks) and follow `docs/new-fighter-design-and-portraits-guide.md`.
