# Final Fight — 9-Fighter Core Exceed Design (`Haggar`, `Cody`, `Guy`, `Maki`, `Poison`, `Hugo`, `Abigail`, `Sodom`, `Belger`)

**Date:** 2026-12-26  
**Franchise / Ruleset:** *Final Fight* (1989–1993, Capcom) — **Core Exceed Rules (`isFinalFight: true, isCustom: true`, zero extra season mechanic)**  
**Source Guides:** [`public/assets/aistudio/Final_Fight___Streets_of_Rage_Guide_8eb04603.md`](../public/assets/aistudio/Final_Fight___Streets_of_Rage_Guide_8eb04603.md) · [`public/assets/aistudio/Exceed_Crossover_Box___Metro_City_vs._Wood_Oak_City_43514ea0.md`](../public/assets/aistudio/Exceed_Crossover_Box___Metro_City_vs._Wood_Oak_City_43514ea0.md)  
**Complexity Target:** Strictly **comparable to Ryu (`1.5 ★½`)** — **`1.5 ★½ – 2.0 ★★` Mechanical Complexity** (`1.5 ★½ – 2.5 ★★½` Play Difficulty). Zero custom board zones, zero multi-card modal UIs, zero `0F` free Sustain chains, and at most `0–1` simple single-step prompts per fighter.  
**Archetype Ratio Compliance:** Together with the companion *Streets of Rage* 10-fighter set (`+19` core, `N = 73 → 92`, `χ² = 0.98`; or `+21` with Bonus Crossover Box additions *Rolento* + *Jet*, `N = 94`, `χ² = 0.87`), preserves the weighted healthy roster bands from `docs/roster-archetype-balance-analysis.md` §3.4 (`~15–22%` proactive styles, `~10–15%` specialists, `R + M ≤ 32.6% ≤ 41%`, `p = 0.99`).

---

## 1. Set Philosophy & Complexity Calibration (Ryu Benchmark)

Combining both source guides (`Final_Fight___Streets_of_Rage_Guide` §3 and `Exceed_Crossover_Box` Intro), the two franchises share a clean thematic divide:
- ***Final Fight* Fighters** win through **rigid positional discipline, corner herding, and space denial** (`Space 1/9` pinning, range pockets, and life-draining *Mega Crash* panic reversals).
- ***Streets of Rage* Fighters** win through **fluid momentum and risk-reward trades** (*Green Health* gambles, vault-over cross-ups, and multi-phase boss transformations).

To keep every *Final Fight* fighter at **Ryu-level Mechanical Complexity (`1.5 ★½ – 2.0 ★★`)**:
1. **No Mandatory Extra Season Subsystem:** Uses **Core Exceed Rules** (`isFinalFight: true`, no *Critical*, *Cancel*, *Overdrive*, or *Fatality* overhead), mirroring `Golden Axe` (`isGoldenAxe: true`). *(An optional **Street Drops** arena crate rule for dedicated Crossover Box matches is documented in §11 so standard play stays zero-overhead.)*
2. **Zero Custom Zones or Multi-Step UI Modes:** No Fuha stocks, Charge zones, Board Tokens, or deck-arrangement modals.
3. **Zero `ADR-0020` Violations:** Strictly `30`-card main decks (`16` Normals via `2×8` or `3/1` with every Normal `≥ 1` + `5` Specials × 2 + `2` Ultras × 2), **zero** `0F` `sustainIfNotStunned` Continuous Boosts, **zero** Normal-dominated Boosts, and explicit **Reveal-Locked Range** vs. **Live Range** (`attackStatModsDynamicRange: true`) declarations.

### Roster Overview & Archetype Distribution (`9` Final Fight Fighters)

| # | Fighter (`key`) | Archetype | Normals (`16`) | Exceed / Ultras | Mech. Cplx / Play Diff | Core Mechanical Hook (vs. Ryu `1.5 ★½`) |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| **1** | **Mike Haggar** (`haggar`) | **`grappler`** | `3× Focus, Grasp / 1× Cross, Dive` | `4G` / `2G, 3G` | **`2.0 ★★ / 2.0 ★★`** | Corner-herding bully: `R1` `+1 ARM` + *Mega Crash* Life-spend Armor, Exceed cornered (`1/9`) `+2 POW & Ignore Armor`. |
| **2** | **Cody Travers** (`cody`) | **`footsies`** | `2×8` Standard | `3G` / `2G, 3G` | **`1.5 ★½ / 1.5 ★½`** | Zero-prompt **Move → Strike** momentum (`+1/+2 POW` if you Moved earlier this turn). |
| **3** | **Guy** (`guy`) | **`rushdown`** | `3× Assault, Cross / 1× Block, Focus` | `3G` / `2G, 3G` | **`2.0 ★★ / 2.5 ★★½`** | `Action: Advance 1` (`2` Exceeded) + Bushin wall-jump cross-up (`movedPastOpponent` → `Draw 1`). |
| **4** | **Maki Genryusai** (`maki`) | **`mixup`** | `3× Cross, Dive / 1× Block, Focus` | `2G` / `2G, 3G` | **`2.0 ★★ / 2.5 ★★½`** | Mobile tonfa glass cannon: optional `Retreat 1` after moving Strikes + Exceed `R2–3` init boost. |
| **5** | **Poison** (`poison`) | **`zoner`** | `3× Cross, Spike / 1× Grasp, Block` | `3G` / `2G, 3G` | **`2.0 ★★ / 2.5 ★★½`** | Mid-range space denial (`R2–4` `+1 SPD`) + Exceed *Mad Gear Manager* (`{1}` to shift Range `±1`). |
| **6** | **Andore (Hugo)** (`hugo`) | **`grappler`** | `3× Focus, Grasp / 1× Cross, Dive` | `4G` / `2G, 3G` | **`1.5 ★½ / 2.0 ★★`** | Zero-prompt Live `R1–2` `+1 ARM` (`+1 POW, +1 ARM` Exceeded) big-body brawler-grappler. |
| **7** | **Abigail** (`abigail`) | **`setup`** | `3× Focus, Sweep / 1× Cross, Dive` | `4G` / `2G, 4G` | **`2.0 ★★ / 2.5 ★★½`** | Zero-prompt **Engine Rev**: holding ≥1 Continuous Boost grants `+2 POW, -1 SPD` (`+3 POW` Exceeded). |
| **8** | **Sodom** (`sodom`) | **`footsies`** | `2×8` Standard | `3G` / `2G, 3G` | **`2.0 ★★ / 2.5 ★★½`** | Reveal-locked **Range Stance**: `R2–3` katana (`+1/+2 SPD`) vs. `R1` buster (`+1/+2 POW`). |
| **9** | **Belger** (`belger`) | **`zoner`** | `3× Spike, Cross / 1× Grasp, Dive` | `3G` / `2G, 3G` | **`1.5 ★½ / 2.5 ★★½`** | Pure `R4+` crossbow marksman (`+1 POW`; `+1 POW, +1 SPD` Exceeded), fragile up close. |

---

## 2. Mike Haggar — Corner-Herding Space-Denial Grappler (`grappler`)

- **Key:** `haggar` (`isFinalFight: true, isCustom: true, exceedCost: 4`)
- **Persona:** `{ style: 'grappler', preferredRanges: [1, 2], aggression: 0.70, defensiveHabit: 0.50, signatureKeys: ['haggar_spinning_piledriver', 'haggar_double_lariat', 'haggar_giant_haggar_press', 'haggar_final_haggar_buster'] }`
- **Normals (`3/1`, `16`):** `3× Focus, Grasp` / `1× Cross, Dive` / `2× Assault, Block, Spike, Sweep`
- **Ratings:** Mechanical Complexity **`2.0 ★★`** | Play Difficulty **`2.0 ★★`**

### Character Abilities
- **Innate (*Space-Denial Crowd Control*, Live Range):** Your **Special and Ultra Attacks** while at **Range 1** have **`+1 ARM`**, and opponents hit by your Special or Ultra Attacks are **Pushed or Pulled `1` additional space** when moving toward **Space 1 or 9**.
- **Exceed (`4G` — *Mayor of Metro City*, Live Range):** When you Exceed, **Push or Pull the opponent `2` spaces** and **draw `1` card**. While the opponent is on **Space `1` or `9` (cornered)**, your **Range 1 Special and Ultra Attacks** gain **`+2 POW`** and **`Ignore Armor`**.

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Double Lariat** | Special | — | `1–1` | `4 / 5 / 1 / 3` | `At set time, you may lose 2 Life for +2 ARM and Stun Immunity. If the opponent initiated, +2 SPD.` | `0F [+] +1 POW, +1 ARM.` |
| **Giant Haggar Press** | Special | — | `1–2` | `5 / 3 / 1 / 4` | `Before: Close 2. Hit: Move opponent 2.` | `0F Now: Close 2. [+] +1 POW.` |
| **Violent Axe** | Special | — | `1–2` | `5 / 4 / 0 / 3` | `Ignore Armor. Hit: Push 2.` | `0F [+] +1 POW, +1 SPD.` |
| **Backbreaker** | Special | — | `1–1` | `5 / 3 / 0 / 2` | `Hit: Push 1. Gain Advantage.` | `0F Pull 2 (not past you).` |
| **Mega Crash** | Special | — | `1–2` | `3 / 6 / 1 / 2` | `Before: Lose 1 Life. Hit: Push 2.` | `0F Lose 1 Life. Retreat up to 3. Draw 1.` |
| **Spinning Piledriver** | Ultra | `2G` | `1–2` | `6 / 4 / 1 / 4` | `Before: Close 1. Hit: Advance 1 (may move past) and Push 2.` | `1F Close 2, then Strike.` |
| **Final Haggar Buster** | Ultra | `3G` | `1–1` | `8 / 3 / 1 / 5` | `Ignore Guard. Hit: Push 2.` | `1F [+] +3 POW, +1 GRD.` |

- **Audit & Anti-Clone:** `avgPow 5.14`, `avgSpd 4.00`, `avgArm 0.71`, `avgGrd 3.29` (`R1: 7`, `R2: 5`). Directly channels *Final Fight*'s corner-herding discipline without bloating complexity beyond `2.0 ★★`: unlike *Hugo*'s flat `R1–2` Armor soak and *Max Thunder*'s Green-Health momentum, Haggar forces enemies into Spaces `1` or `9` (where *Cross* and Retreats break down) and spends Life on *Double Lariat* / *Mega Crash* to crash through pressure.
- **Portrait Direction:** Classic bare-chested Mayor Haggar in olive-green wrestling pants, single brown leather suspender strap, brown handlebar mustache, wrist tape with clenched knuckles, mid-lunge *Spinning Lariat* spin with amber dust sparks on `#000000`.

---

## 3. Cody Travers — Street Brawler All-Rounder (`footsies`)

- **Key:** `cody` (`isFinalFight: true, isCustom: true, exceedCost: 3`)
- **Persona:** `{ style: 'footsies', preferredRanges: [1, 3], aggression: 0.60, defensiveHabit: 0.50, signatureKeys: ['cody_criminal_upper', 'cody_rock_toss', 'cody_ruffian_kick', 'cody_final_destruction'] }`
- **Normals (`2×8`, `16`):** Standard `2×8` `NORMALS`
- **Ratings:** Mechanical Complexity **`1.5 ★½`** | Play Difficulty **`1.5 ★½`**

### Character Abilities
- **Innate (*Street Smarts*):** If you took a **Move** action earlier this turn, your **Special and Ultra Attacks** have **`+1 POW`**.
- **Exceed (`3G` — *Metro City Champion*):** When you Exceed, **draw `1` card** and **Move up to `1` space**. If you took a **Move** action earlier this turn, your **Special and Ultra Attacks** have **`+2 POW`** and **`+1 SPD`**.

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Rock Toss** | Special | — | `2–5` | `3 / 4 / 0 / 1` | `Hit: Push 1.` | `0F [+] +0~1 RNG, +1 POW.` |
| **Criminal Upper** | Special | — | `1–2` | `4 / 5 / 0 / 2` | `If the opponent initiated, +2 SPD.` | `0F Now: Close 1. [+] +1 SPD.` |
| **Ruffian Kick** | Special | — | `1–3` | `5 / 3 / 0 / 3` | `Before: Advance 1. Hit: Push 2.` | `0F Now: Advance 1. [+] +1 POW.` |
| **Bad Spray** | Special | — | `1–2` | `4 / 4 / 0 / 3` | `Ignore Armor. Hit: Opponent discards 1 at random.` | `0F [+] +1 SPD, +2 GRD.` |
| **Combat Knife** | Special | — | `1–3` | `4 / 4 / 0 / 2` | `Hit: Draw 1.` | `0F [+] +1 POW, +1 GRD.` |
| **Dead End Irony** | Ultra | `2G` | `1–2` | `5 / 5 / 0 / 3` | `Before: Close 2. Hit: Gain Advantage.` | `0F Move 1, then Strike.` |
| **Final Destruction** | Ultra | `3G` | `1–3` | `6 / 4 / 1 / 4` | `Ignore Guard. Hit: Push 2.` | `1F [+] +2 POW, +2 SPD.` |

- **Audit & Anti-Clone:** `avgPow 4.43`, `avgSpd 4.14`, `avgArm 0.14`, `avgGrd 2.43` (`R1: 6`, `R2: 7`, `R3: 4`, `R4–5: 1`). Distinct from *Ryu* (`Action: Move 1` + SF Criticals), *Ken* (`Action: Close 1, draw 1`), and *Ax Battler* (`Push → Draw 1`); Cody rewards paid `Move → Strike` tempo bursts and carries classic street props (*Rock Toss*, *Combat Knife*, *Bad Spray*) at Ryu-level simplicity.
- **Portrait Direction:** Classic 1989 Cody in clean white T-shirt, faded blue jeans, brown belt, red-and-white sneakers, sandy-brown windswept hair, taped knuckles mid-*Criminal Upper* wind-swirl on `#000000`.

---

## 4. Guy — Bushinryu Cross-Up Rushdown (`rushdown`)

- **Key:** `guy` (`isFinalFight: true, isCustom: true, exceedCost: 3`)
- **Persona:** `{ style: 'rushdown', preferredRanges: [1, 2], aggression: 0.80, defensiveHabit: 0.32, signatureKeys: ['guy_bushin_flip', 'guy_hayagake', 'guy_tornado_sweep', 'guy_bushin_hasoken'] }`
- **Normals (`3/1`, `16`):** `3× Assault, Cross` / `1× Block, Focus` / `2× Dive, Grasp, Spike, Sweep`
- **Ratings:** Mechanical Complexity **`2.0 ★★`** | Play Difficulty **`2.5 ★★½`**

### Character Abilities
- **Innate (*Bushinryu Wall-Jump*):** **Action:** **Advance `1`**. Once per Strike, if you **moved past the opponent** this Strike, **draw `1` card**.
- **Exceed (`3G` — *Bushin Chain Mastery*):** When you Exceed, **Advance `2`** (may move past) and **draw `1` card**. **Action:** **Advance `2`**. Once per Strike, if you **moved past the opponent** this Strike, your attack has **`+1 POW`** and **draw `1` card**.

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Bushin Flip** | Special | — | `1–2` | `4 / 5 / 0 / 1` | `Before: Advance 3 (may move past).` | `0F Advance up to 2. Draw 1.` |
| **Hayagake** | Special | — | `1–2` | `4 / 4 / 0 / 2` | `Before: Close 2. Hit: Gain Advantage.` | `0F Close 1, then Strike.` |
| **Hozanto** | Special | — | `1–2` | `5 / 3 / 0 / 3` | `Ignore Armor. Hit: Push 1.` | `0F [+] +1 POW, +1 SPD.` |
| **Bushin Izuna Otoshi** | Special | — | `1–1` | `4 / 5 / 0 / 2` | `Hit: Advance 1 (may move past) and draw 1.` | `0F [+] +1 POW. Hit: Gain Advantage.` |
| **Tornado Sweep** | Special | — | `1–2` | `3 / 6 / 0 / 1` | `If you moved past the opponent this Strike, +2 POW.` | `0F [+] +1 SPD. Hit: Draw 1.` |
| **Bushin Gokusaiken** | Ultra | `2G` | `1–2` | `5 / 5 / 0 / 3` | `Before: Advance 2. Hit: Draw 1. Gain Advantage.` | `0F Advance 2 (may move past), then Strike.` |
| **Bushin Hasoken** | Ultra | `3G` | `1–2` | `6 / 5 / 0 / 3` | `Before: Close 1. Ignore Guard.` | `1F [+] +2 POW, +2 SPD.` |

- **Audit & Anti-Clone:** `avgPow 4.43`, `avgSpd 4.71`, `avgArm 0.00`, `avgGrd 2.14` (`R1: 7`, `R2: 6`). Distinct from *Kimberly* (`+1 SPD / -1 POW` Normals + Shuriken Bomb), *Ibuki* (Kunai stocks), and *Blanka* (`Surprise Hop` cross-up Strike + Life drain); Guy uses pure `Advance` wall-jump cross-ups to fuel hand draw and Range-1 chain pressure.
- **Portrait Direction:** Guy in crimson-orange sleeveless Bushinryu gi over dark undershirt, black waist sash, cloth forearm wraps, iconic red-and-white high-top sneakers, determined brow mid-aerial *Bushin Flip* cross-up kick on `#000000`.

---

## 5. Maki Genryusai — Tonfa Mobility Mix-Up (`mixup`)

- **Key:** `maki` (`isFinalFight: true, isCustom: true, exceedCost: 2`)
- **Persona:** `{ style: 'mixup', preferredRanges: [1, 3], aggression: 0.76, defensiveHabit: 0.30, signatureKeys: ['maki_genko', 'maki_reppukyaku', 'maki_tengu_daoshi', 'maki_ajaratengu'] }`
- **Normals (`3/1`, `16`):** `3× Cross, Dive` / `1× Block, Focus` / `2× Assault, Grasp, Spike, Sweep`
- **Ratings:** Mechanical Complexity **`2.0 ★★`** | Play Difficulty **`2.5 ★★½`**

### Character Abilities
- **Innate (*Tonfa Acrobatics*):** After a Strike in which you **moved** (`Advance` or `Retreat`), you **may Retreat `1`**.
- **Exceed (`2G` — *Aerial Bushinryu*, Reveal-Locked):** When you Exceed, **draw `1` card** and **Retreat up to `2`**. When you initiate a **Special or Ultra Attack** at **Range 2–3**, it has **`+1 POW` and `+1 SPD`**. After a Strike in which you moved, you **may Retreat `1`**.

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Genko** | Special | — | `1–2` | `4 / 5 / 0 / 1` | `Before: Advance 2 (may move past). Hit: Push 1.` | `0F Now: Advance 1. [+] +1 SPD.` |
| **Reppukyaku** | Special | — | `1–2` | `3 / 6 / 0 / 0` | `Before: Close 1. Hit: Retreat 2.` | `0F [+] +1 SPD. After: Retreat 2.` |
| **Tengu Daoshi** | Special | — | `1–1` | `4 / 4 / 0 / 2` | `Hit: Move opponent 2 (Push or Pull).` | `0F Push or Pull 1.` |
| **Hassoukyaku** | Special | — | `2–3` | `4 / 4 / 0 / 2` | `Ignore Armor. After: Retreat 1.` | `0F [+] +0~1 RNG, +1 SPD.` |
| **Tonfa Spin** | Special | — | `1–3` | `3 / 5 / 0 / 2` | `If the opponent initiated, +2 SPD.` | `0F Retreat 1. Add this card to your Gauge.` |
| **Bushin Gouraiha** | Ultra | `2G` | `1–3` | `5 / 5 / 0 / 2` | `Before: Advance 2. Hit: Push 2.` | `0F Now: Draw 1. [+] +1 POW, +1 SPD.` |
| **Ajaratengu** | Ultra | `3G` | `1–2` | `6 / 5 / 0 / 2` | `Before: Close 2. Ignore Guard. Hit: Retreat 2.` | `1F Retreat 1, then Strike.` |

- **Audit & Anti-Clone:** `avgPow 4.14`, `avgSpd 4.86`, `avgArm 0.00`, `avgGrd 1.57` (`R1: 6`, `R2: 6`, `R3: 3`). Fragile `GRD 0–2` Glass Cannon with `2G` early Exceed that dances in for *Genko*/*Tengu Daoshi* and bounces back to her `R2–3` Exceed pocket. Distinct from *Chipp* (`After: Advance/Retreat 1` + GGST Cancel) and *Guy* (pure `R1` Advance-draw pressure).
- **Portrait Direction:** Maki in sleeveless crimson kunoichi tunic with brown belt, blonde ponytail, red fingerless gloves gripping wooden **tonfas** in crisp reverse-grip diagonal slash, golden-orange wind streaks on `#000000`.

---

## 6. Poison — Mid-Range Space-Denial Whip Zoner (`zoner`)

- **Key:** `poison` (`isFinalFight: true, isCustom: true, exceedCost: 3`)
- **Persona:** `{ style: 'zoner', preferredRanges: [2, 5], aggression: 0.54, defensiveHabit: 0.58, signatureKeys: ['poison_aeolus_edge', 'poison_whip_of_love', 'poison_love_me_tender', 'poison_poison_kiss'] }`
- **Normals (`3/1`, `16`):** `3× Cross, Spike` / `1× Block, Grasp` / `2× Assault, Dive, Focus, Sweep`
- **Ratings:** Mechanical Complexity **`2.0 ★★`** | Play Difficulty **`2.5 ★★½`**

### Character Abilities
- **Innate (*Whip Spacing*, Reveal-Locked):** When you initiate a **Special or Ultra Attack** at **Range 2–4**, it has **`+1 SPD`**.
- **Exceed (`3G` — *Mad Gear Manager*, Reveal-Locked):** When you Exceed, **Push `1`**, **Retreat `1`**, and **draw `1` card**. At **set time**, you may spend **`{1}` Force** to shift your attack's **minimum or maximum Range by `1`** (`+1` or `-1`, min `1`). When you initiate a **Special or Ultra Attack** at **Range 2–4**, it has **`+1 POW` and `+1 SPD`**.

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Aeolus Edge** | Special | — | `2–5` | `3 / 4 / 0 / 1` | `Hit: Push 1.` | `0F [+] +0~1 RNG, +1 POW.` |
| **Whip of Love** | Special | — | `2–4` | `4 / 4 / 0 / 2` | `Hit: Push 2.` | `0F Push 1. Retreat 1.` |
| **Love Me Tender** | Special | — | `1–3` | `4 / 5 / 0 / 1` | `Before: Advance 1. Hit: Retreat 2.` | `0F Now: Retreat 2. [+] +1 SPD.` |
| **Kissed by a Goddess** | Special | — | `1–2` | `3 / 5 / 0 / 3` | `If the opponent initiated, +2 SPD. Hit: Push 2.` | `0F [+] +1 ARM, +2 GRD. Hit: Push 1.` |
| **Shocking Heel** | Special | — | `2–4` | `4 / 3 / 0 / 3` | `Ignore Armor. Hit: Draw 1.` | `0F [+] +1 POW, +1 GRD.` |
| **Love Storm** | Ultra | `2G` | `2–4` | `5 / 4 / 0 / 2` | `Hit: Push 2. Retreat 1.` | `0F Retreat 2. Draw 1.` |
| **Poison Kiss** | Ultra | `3G` | `2–5` | `6 / 4 / 0 / 3` | `Ignore Guard. Hit: Push 3.` | `1F [+] +2 POW, +0~1 RNG.` |

- **Audit & Anti-Clone:** `avgPow 4.14`, `avgSpd 4.14`, `avgArm 0.00`, `avgGrd 2.14` (`R1: 2`, `R2: 7`, `R3: 6`, `R4: 5`, `R5: 2`). Distinct from *Electra* (`SoR` Hand/Gauge shock drain + Sustain coils) and *Guile* (`Change Cards`): Poison enforces **Mid-Range `R2–4` Space Denial** and uses *Mad Gear Manager* (`{1}` for `±1 RNG` shift in Exceed) so grapplers cannot safely read *Dive* vs. *Sweep* timing.
- **Portrait Direction:** Classic Poison with vibrant pink bob-cut hair, black military cap, white cropped tank top, denim shorts, chained belt & handcuffs, gloved hand snapping a coiled leather whip with magenta heart-spark trail on `#000000`.

---

## 7. Andore (Hugo) — Big-Body Armor Grappler (`grappler`)

- **Key:** `hugo` (`isFinalFight: true, isCustom: true, exceedCost: 4`)
- **Persona:** `{ style: 'grappler', preferredRanges: [1, 2], aggression: 0.68, defensiveHabit: 0.56, signatureKeys: ['hugo_meat_squasher', 'hugo_monster_lariat', 'hugo_moonsault_press', 'hugo_hammer_frenzy'] }`
- **Normals (`3/1`, `16`):** `3× Focus, Grasp` / `1× Cross, Dive` / `2× Assault, Block, Spike, Sweep`
- **Ratings:** Mechanical Complexity **`1.5 ★½`** | Play Difficulty **`2.0 ★★`**

### Character Abilities
- **Innate (*Andore Toughness*, Live Range):** Your **Special and Ultra Attacks** while at **Range 1–2** have **`+1 ARM`**.
- **Exceed (`4G` — *Giant Fury*, Live Range):** When you Exceed, **Close `2`** and **draw `1` card**. Your **Special and Ultra Attacks** while at **Range 1–2** have **`+1 POW` and `+1 ARM`**.

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Meat Squasher** | Special | — | `1–2` | `5 / 2 / 1 / 4` | `Before: Advance 3. Hit: Push 1.` | `0F Now: Close 1. [+] +1 ARM, +2 GRD.` |
| **Monster Lariat** | Special | — | `1–2` | `5 / 3 / 1 / 3` | `Before: Close 2.` | `0F [+] +1 POW, +1 ARM.` |
| **Palm Bomber** | Special | — | `1–2` | `4 / 4 / 0 / 4` | `Ignore Armor. Hit: Push 2.` | `0F Push 1. Draw 1.` |
| **Shootdown Backbreaker** | Special | — | `1–1` | `4 / 4 / 1 / 3` | `If the opponent initiated, +2 SPD. Hit: Gain Advantage.` | `0F [+] +2 ARM. Hit: Push 1.` |
| **Moonsault Press** | Special | — | `1–2` | `6 / 2 / 0 / 5` | `You cannot be Pushed or Pulled.` | `0F Add this card to your Gauge.` |
| **Gigas Breaker** | Ultra | `2G` | `1–1` | `7 / 3 / 1 / 4` | `Before: Close 1. Hit: Push 2.` | `1F Close 2, then Strike.` |
| **Hammer Frenzy** | Ultra | `3G` | `1–2` | `7 / 3 / 2 / 5` | `Ignore Guard. Hit: Gain Advantage.` | `1F [+] +3 POW, +1 ARM.` |

- **Audit & Anti-Clone:** `avgPow 5.43`, `avgSpd 3.00`, `avgArm 0.86`, `avgGrd 4.00` (`R1: 7`, `R2: 5`). Pure soak-and-slam giant (`0` custom prompts); distinct from *Haggar* (no `Mega Crash`, `R1–2` Armor soak instead of `R1` `Ignore Armor`), *Gilius* (no `wasHit` `+3 POW` counter-swing), and *Iron Tager* (no `selfMoveCap` or Gauge Pull prompt).
- **Portrait Direction:** Towering Hugo in pink-and-black leopard singlet with thick iron chain belt, wild dark mane, roaring jaw, gigantic bare hands clapping together in an earth-shaking *Palm Bomber* shockwave on `#000000`.

---

## 8. Abigail — Hot-Rod Engine-Rev Setup (`setup`)

- **Key:** `abigail` (`isFinalFight: true, isCustom: true, exceedCost: 4`)
- **Persona:** `{ style: 'setup', preferredRanges: [1, 2], aggression: 0.64, defensiveHabit: 0.54, signatureKeys: ['abigail_nitro_charge', 'abigail_bay_area_sunrise', 'abigail_abigail_punch', 'abigail_metro_city_express'] }`
- **Normals (`3/1`, `16`):** `3× Focus, Sweep` / `1× Cross, Dive` / `2× Assault, Block, Grasp, Spike`
- **Ratings:** Mechanical Complexity **`2.0 ★★`** | Play Difficulty **`2.5 ★★½`**

### Character Abilities
- **Innate (*Engine Rev*):** While you have **at least 1 Continuous Boost in play**, your **Special and Ultra Attacks** have **`+2 POW` and `-1 SPD`** (minimum `0`).
- **Exceed (`4G` — *V8 Overdrive*):** When you Exceed, **draw `1` card** and **Close `1`**. While you have **at least 1 Continuous Boost in play**, your **Special and Ultra Attacks** have **`+3 POW`** (no Speed penalty).

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Nitro Charge** | Special | — | `1–2` | `5 / 2 / 1 / 4` | `Before: Close 2.` | `0F [+] +1 ARM. Before: Close 1.` |
| **Bay Area Sunrise** | Special | — | `1–1` | `5 / 3 / 0 / 3` | `Hit: Push 2.` | `0F [+] +1 POW, +1 GRD.` |
| **Hungabee** | Special | — | `1–2` | `4 / 3 / 1 / 4` | `If the opponent initiated, +1 SPD and +1 ARM.` | `0F [+] +1 ARM, +2 GRD. Hit: Push 1.` |
| **Tire Toss** | Special | — | `2–4` | `4 / 2 / 0 / 2` | `Ignore Armor. Hit: Push 2.` | `0F [+] +0~1 RNG, +1 POW.` |
| **Abigail Punch** | Special | — | `1–2` | `6 / 1 / 1 / 5` | `Hit: Opponent discards 1 at random.` | `0F [+] +1 SPD, +1 GRD.` |
| **Abigail Smasher** | Ultra | `2G` | `1–2` | `6 / 2 / 1 / 4` | `Before: Close 2. Hit: Push 2.` | `1F [+] +2 POW. Now: Strike.` |
| **Metro City Express** | Ultra | `4G` | `1–2` | `8 / 2 / 2 / 6` | `Before: Advance 2. Ignore Guard. Hit: Push 3.` | `1F [+] +3 POW, +1 ARM.` |

- **Audit & Anti-Clone:** `avgPow 5.43`, `avgSpd 2.14`, `avgArm 0.86`, `avgGrd 4.00` (`R1: 6`, `R2: 6`, `R3–4: 1`). Every single Boost is Continuous (`7/7`), cleanly rewarding *Engine Rev* setup without `0F` free Sustain (`ADR-0020` #1). Slow `SPD 1–3` (and `0–2` while revved Innate) keeps `Dive` (`Tech`), `Spike`, and speed pokes sharp as counterplay.
- **Portrait Direction:** Giant Abigail with towering wild black hair spikes, red-and-white maple-leaf face paint and torn sleeveless vest, heavy tire-tread wrist/shoulder armor, blazing V8 exhaust flames behind a colossal haymaker on `#000000`.

---

## 9. Sodom — Dual-Range Katana & Buster (`footsies`)

- **Key:** `sodom` (`isFinalFight: true, isCustom: true, exceedCost: 3`)
- **Persona:** `{ style: 'footsies', preferredRanges: [1, 3], aggression: 0.64, defensiveHabit: 0.48, signatureKeys: ['sodom_jigoku_scrape', 'sodom_kouten_oki', 'sodom_butsumetsu_buster', 'sodom_tenchuu_satsu'] }`
- **Normals (`2×8`, `16`):** Standard `2×8` `NORMALS`
- **Ratings:** Mechanical Complexity **`2.0 ★★`** | Play Difficulty **`2.5 ★★½`**

### Character Abilities
- **Innate (*Katana & Buster Stance*, Reveal-Locked):** When you initiate a **Special or Ultra Attack** at **Range 2–3**, it has **`+1 SPD`**; when you initiate at **Range 1**, it has **`+1 POW`**.
- **Exceed (`3G` — *Way of the Samurai*, Reveal-Locked):** When you Exceed, **draw `1` card** and **Move up to `1` space**. When you initiate a **Special or Ultra Attack** at **Range 2–3**, it has **`+2 SPD`**; when you initiate at **Range 1**, it has **`+2 POW`**.

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Jigoku Scrape** | Special | — | `2–3` | `4 / 4 / 0 / 3` | `Hit: Pull 1 (not past you).` | `0F Now: Pull 1 (not past you). [+] +1 SPD.` |
| **Shiraha Catch** | Special | — | `1–3` | `3 / 4 / 1 / 4` | `If the opponent initiated, +2 SPD.` | `0F [+] +1 ARM, +2 GRD. Hit: Draw 1.` |
| **Kouten Oki** | Special | — | `2–3` | `4 / 5 / 0 / 2` | `Ignore Armor. After: Retreat 1.` | `0F [+] +0~1 RNG, +1 POW.` |
| **Butsumetsu Buster** | Special | — | `1–1` | `5 / 3 / 0 / 3` | `Before: Close 2. Hit: Move opponent 1.` | `0F Now: Close 1. [+] +1 POW, +1 GRD.` |
| **Daikyou Burning** | Special | — | `1–2` | `5 / 4 / 0 / 2` | `Before: Advance 3 (may move past).` | `0F Advance 1. Add this card to your Gauge.` |
| **Meido no Miyage** | Ultra | `2G` | `1–3` | `5 / 5 / 0 / 3` | `Before: Close 1. Hit: Push 2.` | `0F Move 1, then Strike.` |
| **Tenchuu Satsu** | Ultra | `3G` | `1–2` | `7 / 4 / 1 / 4` | `Before: Close 2. Ignore Guard.` | `1F [+] +2 POW, +1 ARM.` |

- **Audit & Anti-Clone:** `avgPow 4.71`, `avgSpd 4.14`, `avgArm 0.29`, `avgGrd 3.00` (`R1: 4`, `R2: 6`, `R3: 4`). Zero stance-switching UI overhead: Sodom naturally plays *footsies* at `R2–3` with quick katana pokes (`+1/+2 SPD`) to Pull foes into `R1`, then commits reckless *Butsumetsu Buster* / *Daikyou Burning* dash-grabs (`+1/+2 POW` when initiating at `R1`).
- **Portrait Direction:** Sodom in crimson-and-gold armored samurai kabuto with crescent horns and plain dark-steel faceplate (no text glyphs), spiked pauldrons, gripping dual **katana/jitte** blades in a wide crossing slash on `#000000`.

---

## 10. Belger — Penthouse Crossbow Zoner (`zoner`)

- **Key:** `belger` (`isFinalFight: true, isCustom: true, exceedCost: 3`)
- **Persona:** `{ style: 'zoner', preferredRanges: [3, 6], aggression: 0.44, defensiveHabit: 0.64, signatureKeys: ['belger_repeating_crossbow', 'belger_tri_bolt_volley', 'belger_executive_retreat', 'belger_penthouse_escape'] }`
- **Normals (`3/1`, `16`):** `3× Cross, Spike` / `1× Dive, Grasp` / `2× Assault, Block, Focus, Sweep`
- **Ratings:** Mechanical Complexity **`1.5 ★½`** | Play Difficulty **`2.5 ★★½`**

### Character Abilities
- **Innate (*Penthouse Marksman*, Reveal-Locked):** Your **Special and Ultra Attacks** initiated at **Range 4 or greater** have **`+1 POW`**.
- **Exceed (`3G` — *Mastermind's Volley*, Reveal-Locked):** When you Exceed, **Retreat `2`** and **draw `1` card**. Your **Special and Ultra Attacks** initiated at **Range 4 or greater** have **`+1 POW` and `+1 SPD`**.

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Repeating Crossbow** | Special | — | `3–6` | `3 / 4 / 0 / 1` | `Hit: Push 1.` | `0F [+] +0~2 RNG.` |
| **Tri-Bolt Volley** | Special | — | `4–8` | `4 / 4 / 0 / 0` | `Ignore Armor.` | `0F [+] +1 POW, +0~1 RNG.` |
| **Executive Retreat** | Special | — | `2–5` | `3 / 5 / 0 / 2` | `After: Retreat 2.` | `0F Push 2.` |
| **Bodyguard Ambush** | Special | — | `1–3` | `3 / 4 / 0 / 3` | `If the opponent initiated, +2 SPD. Hit: Push 2.` | `0F [+] +2 GRD. Hit: Push 2.` |
| **Bribe & Extort** | Special | — | `3–6` | `4 / 3 / 0 / 2` | `Hit: Opponent discards 1 at random.` | `0F Push 1. Add this card to your Gauge.` |
| **Mad Gear Crossfire** | Ultra | `2G` | `3–7` | `5 / 5 / 0 / 1` | `Hit: Push 2. Retreat 1.` | `0F Retreat 2, then Strike.` |
| **Penthouse Escape** | Ultra | `3G` | `3–6` | `6 / 4 / 0 / 3` | `Ignore Guard. Hit: Push 3.` | `1F [+] +2 POW, +0~1 RNG.` |

- **Audit & Anti-Clone:** `avgPow 4.00`, `avgSpd 4.14`, `avgArm 0.00`, `avgGrd 1.71` (`R1–2: 1–2`, `R3: 6`, `R4–6: 6`, `R7–8: 1–2`). Classic high-variance pure zoner: devastating from `R4–7` with `Push` + `Retreat` Boosts, yet retains untouched `2×8`/`3/1` Normals (`1× Grasp`, `2× Focus`, `2× Assault`, `3× Spike`) while folding sharply if pinned at `R1` without *Bodyguard Ambush*.
- **Portrait Direction:** Belger in tailored purple-and-crimson pinstripe suit with slicked-back blonde hair and sneering grin, aiming a gleaming steel **repeating crossbow** diagonally across the frame with golden bolt tracers on `#000000`.

---

## 11. Bonus Crossover Box Addition & Optional *Street Drops* Mode

### Rolento — Spatial Minefield Setup (`setup`, Bonus *Final Fight* Candidate)
Adapted from `Exceed_Crossover_Box` §3 while keeping *Final Fight*'s **Ryu-tier simplicity (`2.0 ★★`)**: instead of manual space-picking menus on every Boost, **Mines** place automatically onto the opponent's space when Rolento plays a Continuous Boost (max `2` non-blocking Mine tokens on board).

- **Key:** `rolento` (`isFinalFight: true, isCustom: true, exceedCost: 3`)
- **Persona:** `{ style: 'setup', preferredRanges: [1, 4], aggression: 0.60, defensiveHabit: 0.50, signatureKeys: ['rolento_patriot_circle', 'rolento_stinger', 'rolento_take_no_prisoners', 'rolento_steel_rain'] }`
- **Normals (`3/1`, `16`):** `3× Cross, Focus` / `1× Block, Grasp` / `2× Assault, Dive, Spike, Sweep`
- **Ratings:** Mechanical Complexity **`2.0 ★★`** | Play Difficulty **`2.5 ★★½`**
- **Innate (*Minefield Grid*):** Whenever you play a **Continuous Boost**, place `1` **Mine Token** on the opponent's current Arena Space (max `2` non-blocking Mines on board). Whenever the opponent **enters or ends a Strike on a Mine space**, remove that Mine and the opponent **loses `2` Life**.
- **Exceed (`3G` — *Utopian Directive*):** When you Exceed, **Retreat `2`** and **detonate all active Mines** (opponent loses `2` Life if within Range 1 of any active Mine, then clear all Mines). Your Special and Ultra Attacks with `Push` or `Pull` have **`+1 POW`**.

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Patriot Circle** | Special | — | `1–2` | `4 / 4 / 0 / 3` | `Hit: Push 1. Retreat 1.` | `0F [+] +1 POW, +1 SPD.` |
| **Stinger** | Special | — | `2–4` | `4 / 4 / 0 / 1` | `Before: Retreat 1. Hit: Push 2.` | `0F [+] +0~1 RNG, +1 POW.` |
| **Mekong Delta Escape** | Special | — | `1–3` | `3 / 5 / 0 / 2` | `Before: Retreat 2. If the opponent initiated, +1 SPD.` | `0F Retreat 2. Draw 1.` |
| **Mekong Delta Attack** | Special | — | `1–2` | `4 / 5 / 0 / 2` | `Before: Advance 2. Hit: Push 1.` | `0F Now: Advance 1. [+] +1 SPD.` |
| **Trick Landing Wire** | Special | — | `1–3` | `3 / 4 / 0 / 3` | `Ignore Armor. Hit: Pull 1 (not past you).` | `0F [+] +1 ARM, +2 GRD. Hit: Push 1.` |
| **Take No Prisoners** | Ultra | `2G` | `2–4` | `5 / 4 / 0 / 2` | `Hit: Pull 2 (not past you).` | `0F Push or Pull 2.` |
| **Steel Rain** | Ultra | `3G` | `1–4` | `6 / 4 / 0 / 3` | `Ignore Guard. Hit: Push 2. Retreat 1.` | `1F [+] +2 POW, +0~1 RNG.` |

### Optional Crossover Mode Rule: *Street Drops* (Space 5 Crate Token)
When running dedicated *Metro City vs. Wood Oak City* exhibition matches (disabled in standard 1v1 so Core Final Fight complexity stays `≤ 2.0 ★★`), start each match with a neutral **Crate Token on Space 5**:
- **Claiming the Crate:** The first fighter to **cross or end a Strike on Space 5** claims one **Street Weapon** token (single-use Boost/bonus, then respawns on Space 5 only when both players Exceed):
  - **Lead Pipe:** One-shot `+1 RNG, +2 POW` on your next Strike.
  - **Katana:** One-shot `+2 SPD` on your next Strike.
  - **Floor Chicken:** Immediate **Gain `3` Life**.
- **Impact:** Prevents pure edge-camping by rewarding center-board contestation between Space-Denial (*Final Fight*) and Momentum (*Streets of Rage*) fighters.
