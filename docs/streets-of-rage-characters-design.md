# Streets of Rage — 10-Fighter Tactical Design (`Axel`, `Blaze`, `Adam`, `Max`, `Skate`, `Roo`, `Ash`, `Mr. X`, `Shiva`, `Electra`)

**Date:** 2026-12-26  
**Franchise / Ruleset:** *Streets of Rage* / *Bare Knuckle* 1–4 (Sega) — **Streets of Rage Tactical Rules (`isStreetsOfRage: true, isCustom: true`)**  
**Source Guides:** [`public/assets/aistudio/Final_Fight___Streets_of_Rage_Guide_8eb04603.md`](../public/assets/aistudio/Final_Fight___Streets_of_Rage_Guide_8eb04603.md) · [`public/assets/aistudio/Exceed_Crossover_Box___Metro_City_vs._Wood_Oak_City_43514ea0.md`](../public/assets/aistudio/Exceed_Crossover_Box___Metro_City_vs._Wood_Oak_City_43514ea0.md)  
**Complexity Target:** **`2.0 ★★ – 3.5 ★★★½` Mechanical Complexity** (`2.0 ★★ – 4.0 ★★★★` Play Difficulty) — intentionally deeper and more tactically involved than *Final Fight*'s Ryu-level simplicity (`1.5 ★½ – 2.0 ★★`), translating *SoR 2–4*'s Blitz attacks, throw-breaks, vault-over throws, recoverable **Green Health**, *SoR 3* special overcharge, and multi-phase Syndicate boss control into *Exceed*.  
**Archetype Ratio Compliance:** Combined with the 9 *Final Fight* fighters (`+19` core, `N = 73 → 92`, `χ² = 0.98`; or `+21` with Bonus Crossover Box additions *Rolento* + *Jet*, `N = 94`, `χ² = 0.87`), maintains the weighted healthy bands in `docs/roster-archetype-balance-analysis.md` §3.4 (`~15–22%` proactive core, `~10–15%` specialists, `R + M ≤ 32.6% ≤ 41%`, `p = 0.99`).

---

## 1. Set Philosophy & *SoR 2–4* Mechanical Depth

Combining both source guides (`Final_Fight___Streets_of_Rage_Guide` §3 and `Exceed_Crossover_Box` Intro), *Streets of Rage* contrasts *Final Fight*'s rigid **space denial & corner herding** with **fluid momentum, aggressive risk-reward trades, and comeback engines**: **situational specials** (defensive anti-surround vs. forward blitz), **throw-breaks & directional vault-overs**, **dashing/dodging mobility**, *SoR 4* **Green-Health momentum**, and **two-phase Syndicate boss control**.

Every *Streets of Rage* fighter obeys **all `ADR-0018` & `ADR-0020` guardrails**:
- Strictly **`30`-card main decks** (`16` Normals via `2×8` or `3/1` with every Normal `≥ 1` + `5` Specials × 2 + `2` Ultras × 2).
- **Zero `0F` `sustainIfNotStunned` Boosts** (every `Sustain: If you were not Stunned.` Boost costs `1F`), **zero Normal-dominated Boosts**, and explicit **Reveal-Locked Range** vs. **Live Range** (`attackStatModsDynamicRange: true`) declarations.

### Roster Overview & Archetype Distribution (`10` Streets of Rage Fighters)

| # | Fighter (`key`) | Archetype | Normals (`16`) | Exceed / Ultras | Mech. Cplx / Play Diff | *SoR* Tactical Subsystem |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| **1** | **Axel Stone** (`axel`) | **`rushdown`** | `3× Assault, Sweep / 1× Block, Cross` | `3G` / `2G, 3G` | **`2.0 ★★ / 2.0 ★★`** | Blitz `Action: Advance 1, then Strike` + *SoR 4* green-health recovery on Special/Ultra hit. |
| **2** | **Blaze Fielding** (`blaze`) | **`footsies`** | `2×8` Standard | `3G` / `2G, 3G` | **`2.5 ★★½ / 2.5 ★★½`** | Set-time `{1}` defensive throw-break (`+SPD/+GRD`), Normal knockback resistance, Exceed `Push/Pull 1`. |
| **3** | **Adam Hunter** (`adam`) | **`counter`** | `3× Focus, Sweep / 1× Assault, Dive` | `3G` / `2G, 3G` | **`2.5 ★★½ / 3.0 ★★★`** | Disciplined boxing guard (`+GRD/+ARM` defending) + `+2 POW` punish vs. opponent `Before:` movement. |
| **4** | **Max Thunder** (`maxthunder`) | **`grappler`** | `3× Focus, Grasp / 1× Cross, Dive` | `4G` / `2G, 3G` | **`3.0 ★★★ / 3.0 ★★★`** | **Green-Health Momentum** bank + vault-over throws (`R1` hit: `Advance 1 past` / `Push`), Exceed *Iron Curtain*. |
| **5** | **Eddie "Skate" Hunter** (`skate`) | **`mixup`** | `3× Cross, Dive / 1× Block, Focus` | `3G` / `2G, 3G` | **`3.0 ★★★ / 3.5 ★★★½`** | Rollerblade `Action: Move up to 2` (`+Draw 1` Exceed) + cross-up blitz (`movedPastOpponent` → `+POW/+SPD`). |
| **6** | **Roo (Victy)** (`roo`) | **`mixup`** | `3× Assault, Cross / 1× Block, Spike` | `2G` / `2G, 3G` | **`3.0 ★★★ / 3.5 ★★★½`** | Set-time `{1}` pre-reveal `Move 1` feint + Wild Swing synergy + `[1, 3]` gap-range bounce kicks. |
| **7** | **Ash** (*Bare Knuckle III*) (`ash`) | **`rushdown`** | `3× Assault, Grasp / 1× Block, Focus` | `3G` / `2G, 3G` | **`3.0 ★★★ / 4.0 ★★★★`** | Extreme `R1` Glass Cannon (`+2 POW, +1/+2 SPD, -1 GRD`), `0` ranged Specials, self-Life risk on whiff/Stun. |
| **8** | **Mr. X** (`mrx`) | **`setup`** | `3× Spike, Sweep / 1× Assault, Dive` | `4G` / `2G, 3G` | **`3.5 ★★★½ / 3.5 ★★★½`** | Two-phase **The Throne → Off the Throne**: Syndicate Continuous waves + Mooks sacrificed on Exceed for burst. |
| **9** | **Shiva** (`shiva`) | **`counter`** | `3× Focus, Cross / 1× Dive, Grasp` | `3G` / `2G, 3G` | **`3.0 ★★★ / 3.5 ★★★½`** | Speed-win martial-arts parry: defending Special/Ultra beating opponent's `SPD` gains `+2 POW` + `Advantage`. |
| **10** | **Electra** (`electra`) | **`zoner`** | `3× Spike, Cross / 1× Grasp, Block` | `3G` / `2G, 3G` | **`3.0 ★★★ / 3.0 ★★★`** | High-voltage `R2–4`/`R2–5` whip control that drains opponent Hand/Gauge on hit + optional `Push 2 / Pull 1`. |

---

## 2. Axel Stone — Blitz Strike-Heavy All-Rounder (`rushdown`)

- **Key:** `axel` (`isStreetsOfRage: true, isCustom: true, exceedCost: 3`)
- **Persona:** `{ style: 'rushdown', preferredRanges: [1, 2], aggression: 0.80, defensiveHabit: 0.36, signatureKeys: ['axel_grand_upper', 'axel_dragon_smash', 'axel_dragon_wing', 'axel_grand_fire_upper'] }`
- **Normals (`3/1`, `16`):** `3× Assault, Sweep` / `1× Block, Cross` / `2× Dive, Focus, Grasp, Spike`
- **Ratings:** Mechanical Complexity **`2.0 ★★`** | Play Difficulty **`2.0 ★★`**

### Character Abilities
- **Innate (*Blitz & Green Health*):** **Action:** **Advance `1`**, then **Strike**. After a Strike in which you **hit with a Special or Ultra** and **took damage earlier in that Strike**, **gain `1` Life**.
- **Exceed (`3G` — *Grand Inferno*):** When you Exceed, **Close `2`** and **draw `1` card**. **Action:** **Advance `2`**, then **Strike** with **`+1 POW`**. After a Strike in which you hit with a Special or Ultra and took damage earlier in that Strike, **gain `2` Life**.

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Grand Upper** | Special | — | `1–2` | `5 / 4 / 0 / 2` | `Before: Advance 2. Hit: Push 1.` | `0F Now: Advance 1. [+] +1 POW.` |
| **Dragon Smash** | Special | — | `1–1` | `5 / 4 / 0 / 3` | `Hit: Gain Advantage.` | `0F [+] +1 POW, +1 SPD.` |
| **Bare Knuckle Combo** | Special | — | `1–2` | `4 / 5 / 0 / 2` | `Hit: Draw 1.` | `0F Advance 1, then Strike.` |
| **Dragon Kick** | Special | — | `1–3` | `4 / 4 / 1 / 3` | `Ignore Armor. Hit: Push 2.` | `0F [+] +1 POW, +1 ARM.` |
| **Spinning Backfist** | Special | — | `1–2` | `4 / 4 / 0 / 3` | `If the opponent initiated, +2 SPD.` | `0F [+] +1 SPD, +2 GRD.` |
| **Dragon Wing** | Ultra | `2G` | `1–2` | `6 / 5 / 0 / 3` | `Before: Close 2. Hit: Push 2.` | `0F Close 2, then Strike.` |
| **Grand Fire Upper** | Ultra | `3G` | `1–2` | `7 / 4 / 1 / 4` | `Before: Advance 2. Ignore Guard. Hit: Push 2.` | `1F [+] +2 POW, +2 SPD.` |

- **Audit & Anti-Clone:** `avgPow 5.00`, `avgSpd 4.29`, `avgArm 0.29`, `avgGrd 2.86` (`R1: 7`, `R2: 6`, `R3: 1`). Distinct from *Ken* (`Close 1, draw 1` + SF Criticals), *Ryu* (`Move 1` + Hadoken), and *Ragna* (unconditional lifesteal): Axel must trade through incoming damage (`Armor`/`Guard` without being Stunned) to recover *SoR 4* green health while pressuring with Blitz Actions.
- **Portrait Direction:** Axel Stone in white T-shirt, faded blue jeans, red headband with flying tails, black fingerless gloves with red wrist bands, roaring upward into a blazing *Grand Upper* fire-arc fist on `#000000`.

---

## 3. Blaze Fielding — Judo Throw-Tech Footsies (`footsies`)

- **Key:** `blaze` (`isStreetsOfRage: true, isCustom: true, exceedCost: 3`)
- **Persona:** `{ style: 'footsies', preferredRanges: [1, 3], aggression: 0.58, defensiveHabit: 0.54, signatureKeys: ['blaze_kikou_shou', 'blaze_embukyaku', 'blaze_judo_shoulder_throw', 'blaze_uranage_tempest'] }`
- **Normals (`2×8`, `16`):** Standard `2×8` `NORMALS`
- **Ratings:** Mechanical Complexity **`2.5 ★★½`** | Play Difficulty **`2.5 ★★½`**

### Character Abilities
- **Innate (*Judo Throw-Tech*):** At **set time when defending**, you may spend **`{1}` Force** for **`+1 SPD` and `+1 GRD`**. Opponents' **Normal Attacks** cannot **Push or Pull** you.
- **Exceed (`3G` — *Kikou Mastery*):** When you Exceed, **draw `1` card** and **Move up to `1` space**. At **set time when defending**, you may spend **`{1}` Force** for **`+1 SPD` and `+2 GRD`**. After your **Special or Ultra** hits, you may **Push `1` or Pull `1`** (not past you).

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Kikou Shou** | Special | — | `2–4` | `4 / 4 / 0 / 2` | `Hit: Push 1.` | `0F [+] +0~1 RNG, +1 SPD.` |
| **Embukyaku** | Special | — | `1–3` | `4 / 5 / 0 / 2` | `Before: Advance 2. Hit: Retreat 1.` | `0F Now: Advance 1. [+] +1 SPD.` |
| **Hishou Souzan** | Special | — | `1–2` | `5 / 4 / 0 / 3` | `Ignore Armor. Hit: Push 1.` | `0F [+] +1 POW, +1 GRD.` |
| **Judo Shoulder Throw** | Special | — | `1–1` | `4 / 5 / 0 / 2` | `Hit: Move opponent 2 (Push or Pull).` | `0F Push or Pull 2.` |
| **Uraken Back-Attack** | Special | — | `1–2` | `3 / 5 / 0 / 3` | `If the opponent initiated, +2 SPD. Hit: Gain Advantage.` | `0F [+] +1 SPD, +2 GRD.` |
| **Shinryu Dance** | Ultra | `2G` | `1–3` | `5 / 5 / 0 / 3` | `Before: Close 2. Hit: Draw 1. Gain Advantage.` | `0F Move up to 2, then Strike.` |
| **Uranage Tempest** | Ultra | `3G` | `1–2` | `6 / 4 / 1 / 4` | `Before: Close 1. Ignore Guard. Hit: Move opponent 2.` | `1F [+] +2 POW, +1 ARM.` |

- **Audit & Anti-Clone:** `avgPow 4.43`, `avgSpd 4.57`, `avgArm 0.14`, `avgGrd 2.71` (`R1: 6`, `R2: 7`, `R3: 4`, `R4: 1`). Distinct from *Chun-Li* (`mayRetreatAfterBoost` + Continuous Boost attrition) and *Anji* (`{1}` for `-1 SPD / +2 GRD`): Blaze buys **`+1 SPD` + Guard** defensively to win neutral trades and dictates post-hit range with Judo throws.
- **Portrait Direction:** Blaze Fielding in her iconic crimson mini-jacket & pleated red skirt (classic *SoR 2* look) with black fingerless gloves, flying dark hair, executing a high *Embukyaku* crescent kick with blue *Kikou* energy ribbon on `#000000`.

---

## 4. Adam Hunter — Disciplined Boxing Counter-Puncher (`counter`)

- **Key:** `adam` (`isStreetsOfRage: true, isCustom: true, exceedCost: 3`)
- **Persona:** `{ style: 'counter', preferredRanges: [1, 3], aggression: 0.48, defensiveHabit: 0.68, signatureKeys: ['adam_sword_upper', 'adam_chopper_overhead', 'adam_police_stance_guard', 'adam_absolute_justice'] }`
- **Normals (`3/1`, `16`):** `3× Focus, Sweep` / `1× Assault, Dive` / `2× Block, Cross, Grasp, Spike`
- **Ratings:** Mechanical Complexity **`2.5 ★★½`** | Play Difficulty **`3.0 ★★★`**

### Character Abilities
- **Innate (*Disciplined Counter*):** When you **defend** in a Strike, your **Special and Ultra Attacks** have **`+1 GRD`**. During a Strike, if the opponent **moved (`Advance`, `Retreat`, or `Close`)** earlier in that Strike, your **Special and Ultra Attacks** have **`+2 POW`**.
- **Exceed (`3G` — *Veteran Detective*):** When you Exceed, **draw `1` card** and **Push `1`**. When you **defend** in a Strike, your **Special and Ultra Attacks** have **`+1 ARM` and `+1 GRD`**. During a Strike, if the opponent **moved** earlier in that Strike, your **Special and Ultra Attacks** have **`+2 POW` and `+1 SPD`**.

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Sword Upper** | Special | — | `1–2` | `4 / 4 / 0 / 3` | `If the opponent initiated, +2 SPD. Hit: Push 1.` | `0F [+] +1 SPD, +2 GRD.` |
| **Chopper Overhead** | Special | — | `1–3` | `5 / 3 / 1 / 3` | `Ignore Armor.` | `0F [+] +1 POW, +1 ARM.` |
| **Howl Fang** | Special | — | `1–2` | `4 / 5 / 0 / 2` | `Before: Close 2. Hit: Gain Advantage.` | `0F Now: Close 1. [+] +1 GRD.` |
| **Police Stance Guard** | Special | — | `1–2` | `3 / 2 / 2 / 5` | `You cannot be Pushed or Pulled. After: Draw 1.` | `1F [+] +2 ARM, +2 GRD. Sustain: If you were not Stunned.` |
| **Back-Fist Counter** | Special | — | `1–2` | `4 / 4 / 0 / 4` | `Hit: Opponent discards 1 at random.` | `0F Now: Push 1. Add this card to your Gauge.` |
| **Air-Raid Upper** | Ultra | `2G` | `1–2` | `5 / 4 / 1 / 4` | `If the opponent initiated, +1 POW and +2 SPD. Hit: Push 2.` | `0F Push 2. Draw 1.` |
| **Absolute Justice** | Ultra | `3G` | `1–3` | `6 / 4 / 1 / 5` | `Ignore Guard. Hit: Push 2.` | `1F [+] +2 POW, +2 GRD.` |

- **Audit & Anti-Clone:** `avgPow 4.43`, `avgSpd 3.71`, `avgArm 0.71`, `avgGrd 3.71` (`R1: 7`, `R2: 7`, `R3: 2`). Distinct from *Balrog* (no Charge zone or kicking ban), *Gouken* (no Life Loss / Gauge parry), and *Dhalsim* (`Yoga Blast` only on one card): Adam punishes lunging rushdown/mixup approaches across his entire kit (`movedThisStrike`) while standing behind `GRD 4–6` boxing discipline. `Police Stance Guard` Sustain properly costs `1F` (`ADR-0020` #1).
- **Portrait Direction:** Adam Hunter in yellow sleeveless tank vest over dark athletic shirt, red boxing gloves & wrist tape, flat-top haircut, focused stoic glare throwing a crisp *Sword Upper* counter-hook with golden impact sparks on `#000000`.

---

## 5. Max Thunder — Green-Health Momentum & Vault-Over Grappler (`grappler`)

- **Key:** `maxthunder` (`isStreetsOfRage: true, isCustom: true, exceedCost: 4`)
- **Persona:** `{ style: 'grappler', preferredRanges: [1, 2], aggression: 0.70, defensiveHabit: 0.54, signatureKeys: ['maxthunder_thunder_tackle', 'maxthunder_atomic_drop', 'maxthunder_german_suplex', 'maxthunder_max_overdrive'] }`
- **Normals (`3/1`, `16`):** `3× Focus, Grasp` / `1× Cross, Dive` / `2× Assault, Block, Spike, Sweep`
- **Ratings:** Mechanical Complexity **`3.0 ★★★`** | Play Difficulty **`3.0 ★★★`**

### Character Abilities
- **Innate (*Green-Health Bank & Vault-Over*):** Whenever you pay Life for your card or Boost effects, bank that amount as **Green Health** (max `4`). When your **Special or Ultra Attack** hits at **Range 1**, **heal all banked Green Health** and you may choose to **Advance `1` past the opponent** or **Push `1`**. Whenever you are **Stunned**, lose all banked Green Health.
- **Exceed (`4G` — *Iron Curtain*, Live Range):** When you Exceed, **Close `2`** and **draw `1` card**. Your **Special and Ultra Attacks** while at **Range 1** have **`+1 POW` and `+1 ARM`**. Whenever you **take damage without being Stunned**, immediately **Advance `1`** and your next attack before your next cleanup has **`+2 POW`**.

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Thunder Tackle** | Special | — | `1–3` | `5 / 3 / 1 / 3` | `Before: You may lose 2 Life to Close 3 and gain +2 ARM.` | `0F Now: Close 2. [+] +1 ARM.` |
| **Atomic Drop** | Special | — | `1–1` | `6 / 3 / 0 / 3` | `Ignore Armor.` | `0F [+] +1 POW, +1 ARM.` |
| **German Suplex** | Special | — | `1–1` | `5 / 4 / 0 / 2` | `Hit: Move opponent 2 (Push or Pull). Gain Advantage.` | `0F Pull 2 (not past you).` |
| **Spinning Knuckle Bomb** | Special | — | `1–2` | `4 / 4 / 1 / 4` | `If the opponent initiated, +2 SPD. Hit: Push 2.` | `0F [+] +2 ARM, +1 GRD.` |
| **Iron Body** | Special | — | `1–2` | `4 / 2 / 2 / 5` | `You cannot be Pushed or Pulled. Hit: Draw 1.` | `1F Lose 1 Life. [+] +2 ARM, +2 GRD. Sustain: If you were not Stunned.` |
| **Power Bomb** | Ultra | `2G` | `1–1` | `7 / 3 / 1 / 4` | `Before: Close 1. Hit: Move opponent 2.` | `1F Close 2, then Strike.` |
| **Max Overdrive** | Ultra | `3G` | `1–2` | `8 / 3 / 1 / 5` | `Before: Close 2. Ignore Guard.` | `1F [+] +3 POW, +1 ARM.` |

- **Audit & Anti-Clone:** `avgPow 5.57`, `avgSpd 3.14`, `avgArm 0.86`, `avgGrd 3.71` (`R1: 6`, `R2: 4`, `R3: 1`). Sharp foil to *Mike Haggar*'s Space-Denial corner herding: Max gambles his own Life bar to bull straight through zoning lanes via **Green Health** (`Thunder Tackle` / `Iron Body`), recovers it by landing Range-1 vault-over throws, and snowballs non-Stun trades in **Iron Curtain**.
- **Portrait Direction:** Massive Max Thunder in crimson wrestling trunks, thick yellow championship-style belt/harness, bald head with mustache and rugged grin, bare taped hands lunging forward in an electrified *Thunder Tackle* shoulder charge on `#000000`.

---

## 6. Eddie "Skate" Hunter — Rollerblade Hyper-Mobility (`mixup`)

- **Key:** `skate` (`isStreetsOfRage: true, isCustom: true, exceedCost: 3`)
- **Persona:** `{ style: 'mixup', preferredRanges: [1, 2], aggression: 0.84, defensiveHabit: 0.26, signatureKeys: ['skate_inline_rush', 'skate_corkscrew_kick', 'skate_headbutt_mount', 'skate_ground_shaker'] }`
- **Normals (`3/1`, `16`):** `3× Cross, Dive` / `1× Block, Focus` / `2× Assault, Grasp, Spike, Sweep`
- **Ratings:** Mechanical Complexity **`3.0 ★★★`** | Play Difficulty **`3.5 ★★★½`**

### Character Abilities
- **Innate (*Rollerblade Blitz*):** **Action:** **Move up to `2` spaces** (may move past). Whenever you **move past the opponent** during a Strike, your attack has **`+1 POW` and `+1 SPD`**.
- **Exceed (`3G` — *Turbo Inline*):** When you Exceed, **Advance `2`** (may move past) and **draw `1` card**. **Action:** **Move up to `2` spaces** (may move past) and **draw `1` card**. Whenever you **move past the opponent** during a Strike, your attack has **`+2 POW` and `+1 SPD`**.

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Inline Rush** | Special | — | `1–2` | `4 / 5 / 0 / 1` | `Before: Advance 3 (may move past). After: Retreat 1.` | `0F Move up to 3.` |
| **Corkscrew Kick** | Special | — | `1–2` | `3 / 6 / 0 / 0` | `Before: Advance 2 (may move past). Hit: Draw 1.` | `0F [+] +1 SPD. Hit: Draw 1.` |
| **Headbutt Mount** | Special | — | `1–1` | `4 / 4 / 0 / 2` | `Hit: Advance 1 (may move past) and Gain Advantage.` | `0F Advance 2 (may move past), then Strike.` |
| **Dynamite Headbutt** | Special | — | `1–2` | `5 / 4 / 0 / 1` | `Before: Close 2. Ignore Armor.` | `0F [+] +1 POW, +1 SPD.` |
| **Breakdance Spin** | Special | — | `1–2` | `3 / 5 / 0 / 2` | `If the opponent initiated, +2 SPD. After: Retreat 2.` | `0F Now: Retreat 2. [+] +1 SPD.` |
| **Double Tempest** | Ultra | `2G` | `1–2` | `5 / 5 / 0 / 2` | `Before: Advance 3 (may move past). Hit: Push 1. Gain Advantage.` | `0F Now: Draw 1. [+] +2 SPD.` |
| **Ground Shaker** | Ultra | `3G` | `1–2` | `6 / 5 / 0 / 3` | `Before: Advance 2. Ignore Guard. Hit: Retreat 2.` | `1F Move up to 2, then Strike.` |

- **Audit & Anti-Clone:** `avgPow 4.29`, `avgSpd 4.86`, `avgArm 0.00`, `avgGrd 1.57` (`R1: 7`, `R2: 6`). Distinct from *Guy* (`Action: Advance 1` + cross-up draw) and *Cammy* (`sideSwapRangeInclude` + range immunity): Skate has **unmatched 2-space directional `Action` mobility** and rewards mid-Strike cross-ups with instant `+POW/+SPD` spikes rather than draws, while low `GRD 0–2` punishes miscalculated overshoots (`3.5 ★½` Play Difficulty).
- **Portrait Direction:** Teenaged Eddie "Skate" Hunter wearing his backwards yellow baseball cap, yellow-and-black sleeveless shirt, elbow/knee pads, and inline **rollerblades** tilted sharply mid-aerial *Corkscrew Kick* with neon cyan speed streaks on `#000000`.

---

## 7. Roo (Victy) — Trickster Kangaroo (`mixup`)

- **Key:** `roo` (`isStreetsOfRage: true, isCustom: true, exceedCost: 2`)
- **Persona:** `{ style: 'mixup', preferredRanges: [1, 3], aggression: 0.72, defensiveHabit: 0.34, signatureKeys: ['roo_rolling_kangaroo_kick', 'roo_spring_bounce', 'roo_pouch_fake_out', 'roo_marsupial_mania'] }`
- **Normals (`3/1`, `16`):** `3× Assault, Cross` / `1× Block, Spike` / `2× Dive, Focus, Grasp, Sweep`
- **Ratings:** Mechanical Complexity **`3.0 ★★★`** | Play Difficulty **`3.5 ★★★½`**

### Character Abilities
- **Innate (*Marsupial Feint*):** At **set time when initiating**, you may spend **`{1}` Force** to **Move `1` space** before reveals. When you **Wild Swing**, your attack has **`+1 POW` and `+1 SPD`**.
- **Exceed (`2G` — *Pouch Pandemonium*):** When you Exceed, **draw `1` card** and **Move up to `2` spaces**. At **set time when initiating**, you may spend **`{1}` Force** to **Move `1` space** before reveals. When you **Wild Swing** or **moved past the opponent** this Strike, your attack has **`+2 POW` and `+1 SPD`**.

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Rolling Kangaroo Kick** | Special | — | `1–2` | `4 / 5 / 0 / 1` | `Before: Advance 2. After: Retreat 2.` | `0F Advance 1 or Retreat 2.` |
| **Tail Whip Back-Attack** | Special | — | `1–2` | `3 / 5 / 0 / 2` | `If the opponent initiated or moved past you, +2 SPD and +1 POW.` | `0F [+] +1 SPD, +1 GRD. Hit: Draw 1.` |
| **Spring Bounce** | Special | — | `1, 3` | `4 / 4 / 0 / 2` | `Before: Advance 2 (may move past). Hit: Push 1.` | `0F [+] +0~1 RNG, +1 SPD.` |
| **Pouch Fake-Out** | Special | — | `1–2` | `3 / 4 / 0 / 3` | `Ignore Armor. After: Reveal the top card of your deck; if it is a Special or Ultra, draw it.` | `0F Wild Swing now (+1 POW).` |
| **Bruce's Whip Assist** | Special | — | `2–4` | `4 / 3 / 0 / 2` | `Hit: Pull 1 (not past you). Opponent discards 1 at random.` | `0F Pull 1. Retreat 1.` |
| **Kangaroo Dropkick** | Ultra | `2G` | `1–3` | `5 / 5 / 0 / 2` | `Before: Advance 2. Hit: Push 2. Retreat 1.` | `0F Move 2, then Strike.` |
| **Marsupial Mania** | Ultra | `3G` | `1–2` | `6 / 5 / 0 / 3` | `Before: Close 2. Ignore Guard. Hit: Gain Advantage.` | `1F [+] +2 POW, +2 SPD.` |

- **Audit & Anti-Clone:** `avgPow 4.14`, `avgSpd 4.43`, `avgArm 0.00`, `avgGrd 2.14` (`R1: 6`, `R2: 5`, `R3: 3`, `R4: 1`, with *Spring Bounce* uniquely covering `[1, 3]` skipping `R2`). Distinct from *Dan* (no random self-discards or blind Critical Wild Swing dice rolls) and *Faust* (no forced top-deck Boost Action): Roo weaponizes a **set-time `{1}` spacing feint** plus deliberate **Wild Swing** boosts (`Pouch Fake-Out`) and a lethal *Tail Whip Back-Attack*.
- **Portrait Direction:** Roo (Victy) the muscular boxing kangaroo wearing bright red boxing gloves and blue-striped shorts/belt, fierce comical grin, ears perked back mid-*Rolling Kangaroo Kick* leap with dusty golden sparks on `#000000`.

---

## 8. Ash (*Bare Knuckle III*) — Extreme Range-1 Overcharge Glass Cannon (`rushdown`)

- **Key:** `ash` (`isStreetsOfRage: true, isCustom: true, exceedCost: 3`)
- **Persona:** `{ style: 'rushdown', preferredRanges: [1, 1], aggression: 0.90, defensiveHabit: 0.18, signatureKeys: ['ash_rushing_claw', 'ash_spinning_backhand', 'ash_overcharge_blitz', 'ash_forbidden_rush'] }`
- **Normals (`3/1`, `16`):** `3× Assault, Grasp` / `1× Block, Focus` / `2× Cross, Dive, Spike, Sweep`
- **Ratings:** Mechanical Complexity **`3.0 ★★★`** | Play Difficulty **`4.0 ★★★★`**

### Character Abilities
- **Innate (*Point-Blank Overcharge*, Live Range):** Your **Special and Ultra Attacks** while at **Range 1** have **`+2 POW`**, **`+1 SPD`**, and **`-1 GRD`** (minimum `0`).
- **Exceed (`3G` — *Forbidden Surge*, Live Range):** When you Exceed, **Close `2`** and **draw `1` card**. Your **Special and Ultra Attacks** while at **Range 1** have **`+2 POW`**, **`+2 SPD`**, **`Ignore Armor`**, and **`-1 GRD`** (minimum `0`). After any Strike in which you **missed or were Stunned**, **lose `1` Life**.

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Rushing Claw** | Special | — | `1–1` | `4 / 5 / 0 / 1` | `Before: Close 2.` | `0F Now: Close 2. [+] +1 POW.` |
| **Spinning Backhand** | Special | — | `1–1` | `3 / 6 / 0 / 1` | `Hit: Gain Advantage.` | `0F [+] +1 POW, +1 SPD.` |
| **Psychic Grab** | Special | — | `1–1` | `4 / 4 / 0 / 2` | `Hit: Move opponent 1. Opponent discards 1 at random.` | `0F Pull 1 (not past you), then Strike.` |
| **Overcharge Blitz** | Special | — | `1–1` | `4 / 4 / 0 / 1` | `At set time, you may lose 1 Life for +2 POW.` | `0F Lose 1 Life. [+] +3 POW.` |
| **Stage-1 Ambush** | Special | — | `1–2` | `3 / 5 / 0 / 2` | `Before: Advance 2 (may move past).` | `0F Now: Advance 2 (may move past). [+] +1 SPD.` |
| **Crimson Cyclone** | Ultra | `2G` | `1–1` | `5 / 5 / 0 / 2` | `Before: Close 2. Hit: Gain Advantage.` | `1F Close 2, then Strike.` |
| **Forbidden Rush** | Ultra | `3G` | `1–1` | `6 / 5 / 0 / 2` | `Before: Close 1. Ignore Guard.` | `1F Lose 1 Life. [+] +4 POW.` |

- **Audit & Anti-Clone:** `avgPow 4.14` base (**`6.14` at `R1`**!), `avgSpd 4.86` base (**`5.86–6.86` at `R1`**!), `avgArm 0.00`, `avgGrd 1.57` base (**`0.57` at `R1`**!). True *Bare Knuckle III* glitched-damage glass cannon: `6/7` signature cards only reach `Range 1` (requiring `Close 1–2` or `3× Assault`), and his `0–1` Guard + Exceed miss/stun self-burn mean one *Focus* or spacing read shatters him (`4.0 ★★★★` Play Difficulty).
- **Portrait Direction:** Ash in tight black leather biker vest, peaked leather cap, fingerless studded gloves, dark mustache and flamboyant dramatic smirk, surging with unstable crimson-violet *Overcharge* sparks around rapid slashing claws on `#000000`.

---

## 9. Mr. X — Two-Phase Syndicate Boss Setup (`setup`)

- **Key:** `mrx` (`isStreetsOfRage: true, isCustom: true, exceedCost: 4`)
- **Persona:** `{ style: 'setup', preferredRanges: [2, 6], aggression: 0.50, defensiveHabit: 0.56, signatureKeys: ['mrx_tommy_gun_burst', 'mrx_donovan_squad', 'mrx_signal_slide', 'mrx_syndicate_takedown'] }`
- **Normals (`3/1`, `16`):** `3× Spike, Sweep` / `1× Assault, Dive` / `2× Block, Cross, Focus, Grasp`
- **Ratings:** Mechanical Complexity **`3.5 ★★★½`** | Play Difficulty **`3.5 ★★★½`**

### Character Abilities
- **Board Token (`Syndicate Mook`, max `2` on board):** Non-blocking Arena Space entities (trigger when entered or pushed onto by the opponent).
- **Innate (*The Throne*):** **Action:** Place `1` **Syndicate Mook** token on an Arena Space within **Range 2** of you (max `2` on board). Whenever the opponent **enters or is Pushed/Pulled onto a Mook space**, remove that Mook and they **discard `1` card** (or lose `1` Life if empty). In Normal Mode, Mr. X stalls behind **Syndicate Continuous Boosts** (*Donovan Squad*, *Galsia Bodyguard*, *Signal Slide*) that tax specific Normal approaches.
- **Exceed (`4G` — *Off the Throne*):** When you Exceed, **discard all active Continuous Boosts in play** (plus any Mooks); for each card discarded this way (up to `3`), gain **`+1 POW` and `+1 SPD`** for the rest of this turn, **Close `2`**, and **draw `1` card**. While Exceeded, your Special and Ultra Attacks at **Range 1–4** gain **`+1 POW` and `+1 SPD`**.

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Tommy Gun Burst** | Special | — | `3–6` | `4 / 4 / 0 / 1` | `Hit: Push 1.` | `0F [+] +0~2 RNG, +1 POW.` |
| **Donovan Squad** | Special | — | `2–4` | `3 / 4 / 0 / 2` | `After: Place 1 Syndicate Mook adjacent to the opponent.` | `1F [+] If opponent initiates with Assault or Dive, +2 GRD. Sustain: If you were not Stunned.` |
| **Signal Slide** | Special | — | `1–3` | `4 / 4 / 0 / 2` | `Before: Advance 2. Hit: Push 1.` | `1F [+] Hit: Push 1 (even if opponent wins Speed). Sustain: If you were not Stunned.` |
| **Cigar Smoke Screen** | Special | — | `1–3` | `3 / 5 / 0 / 3` | `Before: Retreat 2. If the opponent initiated, +1 SPD.` | `0F Retreat 2. Add this card to your Gauge.` |
| **Galsia Bodyguard** | Special | — | `1–2` | `4 / 3 / 1 / 4` | `Hit: Push 2.` | `0F [+] +1 ARM, +2 GRD. Place 1 Mook adjacent to you.` |
| **Executive Leadstorm** | Ultra | `2G` | `3–6` | `5 / 5 / 0 / 2` | `Hit: Push 2. Opponent discards 1 at random.` | `0F Retreat 2. Draw 1.` |
| **Syndicate Takedown** | Ultra | `3G` | `1–5` | `6 / 4 / 0 / 3` | `Ignore Guard. Hit: Push 3.` | `1F [+] +2 POW, +0~1 RNG.` |

- **Audit & Anti-Clone:** `avgPow 4.14`, `avgSpd 4.14`, `avgArm 0.14`, `avgGrd 2.43` (`R1: 4`, `R2: 5`, `R3: 6`, `R4–5: 4`, `R6: 2`). Captures the iconic *Streets of Rage* final-boss two-phase arc (*The Throne* → *Off the Throne*): Mr. X taxes opponent Normals and board spacing behind Syndicate Continuous Boosts & Mooks early, then sacrifices his entire active Syndicate wall on Exceed to surge off the throne in a lethal gun-and-brawl turn (`ADR-0020` #1 compliant: all Sustain Boosts cost `1F`).
- **Portrait Direction:** Mr. X in dark double-breasted Syndicate suit with crimson tie, canonical long slicked-back jet-black hair (collar-length), exaggerated caricatured maniacal grin clenching a lit cigar with curling smoke, cradling a drum-mag **Tommy gun** diagonally with blazing muzzle sparks on `#000000`.

---

## 10. Shiva — Speed-Win Martial-Arts Counter (`counter`)

- **Key:** `shiva` (`isStreetsOfRage: true, isCustom: true, exceedCost: 3`)
- **Persona:** `{ style: 'counter', preferredRanges: [1, 2], aggression: 0.56, defensiveHabit: 0.64, signatureKeys: ['shiva_final_crash', 'shiva_atemi_parry', 'shiva_spirit_palm', 'shiva_senretsu_spirit_dance'] }`
- **Normals (`3/1`, `16`):** `3× Focus, Cross` / `1× Dive, Grasp` / `2× Assault, Block, Spike, Sweep`
- **Ratings:** Mechanical Complexity **`3.0 ★★★`** | Play Difficulty **`3.5 ★★★½`**

### Character Abilities
- **Innate (*Atemi Speed Parry*):** When you **defend** in a Strike and your **revealed Speed is strictly greater than the opponent's**, your **Special or Ultra Attack** has **`+2 POW`** and **`Hit: Gain Advantage`**.
- **Exceed (`3G` — *Grandmaster's Instinct*):** When you Exceed, **draw `1` card** and **Close `1`**. While you **defend** in a Strike, your **Special and Ultra Attacks** have **`+1 SPD` and `+1 GRD`**, and if your **revealed Speed is strictly greater than the opponent's**, they have **`+2 POW`** and **`Hit: Gain Advantage`**.

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Final Crash** | Special | — | `1–2` | `4 / 5 / 0 / 2` | `Before: Advance 2.` | `0F Now: Advance 2. [+] +1 POW.` |
| **Atemi Parry** | Special | — | `1–2` | `3 / 5 / 0 / 3` | `If the opponent initiated, +2 SPD and +1 ARM.` | `0F [+] +1 SPD, +2 GRD.` |
| **Spirit Palm** | Special | — | `1–3` | `4 / 4 / 0 / 3` | `Ignore Armor. Hit: Push 1.` | `0F [+] +1 POW, +1 GRD.` |
| **Kuchuu Tenkyaku** | Special | — | `1–2` | `4 / 5 / 0 / 2` | `Before: Close 1. Hit: Draw 1.` | `0F Close 1, then Strike.` |
| **Shadow Clone Mirage** | Special | — | `1–3` | `3 / 6 / 0 / 1` | `After: Retreat 1.` | `0F Retreat 1. Add this card to your Gauge.` |
| **Shin Final Crash** | Ultra | `2G` | `1–2` | `5 / 5 / 0 / 3` | `Before: Advance 2. Hit: Push 2.` | `0F [+] +2 SPD. Hit: Gain Advantage.` |
| **Senretsu Spirit Dance** | Ultra | `3G` | `1–2` | `6 / 5 / 0 / 4` | `Before: Close 1. Ignore Guard.` | `1F [+] +2 POW, +2 SPD.` |

- **Audit & Anti-Clone:** `avgPow 4.14`, `avgSpd 5.00`, `avgArm 0.00`, `avgGrd 2.57` (`R1: 7`, `R2: 7`, `R3: 2`). Completely fresh take on **`counter`**: instead of slow Armor walls (*Gilius*, *Hakumen*, *Anji*), Shiva wins on **defensive Speed reads**—turning `SPD 6–8` reversals (*Atemi Parry*, *Shadow Clone Mirage*) into `6–8 POW` counter-hits that steal `Advantage`.
- **Portrait Direction:** Stoic martial-arts master Shiva in sleeveless indigo gi with golden trim, braided ponytail, bare taped fists thrusting forward in a blazing cyan-violet *Final Crash* palm/dash-punch on `#000000`.

---

## 11. Electra — High-Voltage Shock & Drain Zoner (`zoner`)

- **Key:** `electra` (`isStreetsOfRage: true, isCustom: true, exceedCost: 3`)
- **Persona:** `{ style: 'zoner', preferredRanges: [2, 4], aggression: 0.52, defensiveHabit: 0.60, signatureKeys: ['electra_electric_lash', 'electra_whip_snare', 'electra_high_voltage_coils', 'electra_syndicate_shockwave'] }`
- **Normals (`3/1`, `16`):** `3× Cross, Spike` / `1× Block, Grasp` / `2× Assault, Dive, Focus, Sweep`
- **Ratings:** Mechanical Complexity **`3.0 ★★★`** | Play Difficulty **`3.0 ★★★`**

### Character Abilities
- **Innate (*High-Voltage Drain*):** Once per Strike, when your **Special or Ultra Attack** hits at **Range 2–4**, the opponent **discards `1` card** from hand (if their hand is empty, they **lose `1` Gauge** instead).
- **Exceed (`3G` — *Syndicate Overload*):** When you Exceed, **Push `2`** and **draw `1` card**. Once per Strike, when your **Special or Ultra Attack** hits at **Range 2–5**, the opponent **discards `1` card** from hand and **loses `1` Gauge** (if able).

### Signature Kit (`7` Cards × `2` = `14`)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Electric Lash** | Special | — | `2–4` | `4 / 4 / 0 / 2` | `Hit: Push 1.` | `0F [+] +0~1 RNG, +1 GRD.` |
| **Whip Snare** | Special | — | `2–4` | `3 / 4 / 0 / 3` | `Hit: Push 2 or Pull 1 (not past you).` | `0F Push 2 or Pull 1.` |
| **High-Voltage Coils** | Special | — | `2–5` | `3 / 3 / 0 / 2` | `Ignore Armor.` | `1F [+] +0~1 RNG, +1 POW. Sustain: If you were not Stunned.` |
| **Taser Snap** | Special | — | `1–3` | `4 / 5 / 0 / 2` | `If the opponent initiated, +1 SPD and +2 GRD.` | `0F Now: Retreat 2. [+] +1 GRD.` |
| **Overload Pulse** | Special | — | `3–5` | `4 / 3 / 0 / 1` | `Hit: Push 2.` | `0F [+] +1 POW, +0~1 RNG.` |
| **Lightning Barrage** | Ultra | `2G` | `2–5` | `5 / 4 / 0 / 3` | `Hit: Push 2. Draw 1.` | `0F Retreat 2. Add this card to your Gauge.` |
| **Syndicate Shockwave** | Ultra | `3G` | `2–5` | `6 / 4 / 0 / 3` | `Ignore Guard. Hit: Push 3.` | `1F [+] +2 POW, +0~1 RNG.` |

- **Audit & Anti-Clone:** `avgPow 4.14`, `avgSpd 3.86`, `avgArm 0.00`, `avgGrd 2.29` (`R1: 1`, `R2: 6`, `R3: 7`, `R4: 6`, `R5: 4`). Clearly differentiated from her *Final Fight* mirror *Poison* (`2.0★` fast `R2–4` space denial & Exceed range shift): Electra controls `R2–5` through **Hand + Gauge resource drain**, interactive `Push 2 / Pull 1` whip snaps, and `1F` Sustained *High-Voltage Coils* (`ADR-0020` #1), while risking `R1` rushdown pressure if *Taser Snap* is baited out.
- **Portrait Direction:** Electra in sleek electric-blue-and-black Syndicate catsuit with thigh-high boots, flowing dark hair, gripping a crackling cyan **high-voltage shock whip** arcing brightly across the wings on `#000000`.

---

## 12. Bonus Crossover Box Addition: Jet (*SoR 2* Airborne Pendulum Zoner)

Adapted from `Exceed_Crossover_Box` §2 as an optional `+1` *Streets of Rage* Zoner pairing with *Final Fight*'s bonus *Rolento* (`N = 94`, `χ² = 0.87`, `R+M = 31.9%`).

- **Key:** `jet` (`isStreetsOfRage: true, isCustom: true, exceedCost: 3`)
- **Persona:** `{ style: 'zoner', preferredRanges: [3, 6], aggression: 0.56, defensiveHabit: 0.54, signatureKeys: ['jet_jet_swoop', 'jet_hover_tackle', 'jet_mach_divebomb', 'jet_supersonic_blitz'] }`
- **Normals (`3/1`, `16`):** `3× Cross, Spike` / `1× Block, Grasp` / `2× Assault, Dive, Focus, Sweep`
- **Ratings:** Mechanical Complexity **`3.0 ★★★`** | Play Difficulty **`3.5 ★★★½`**
- **Innate (*Airborne Hover*):** Whenever you **Retreat** during a Strike or Boost, you become **Airborne** until the end of the opponent's next turn. While **Airborne**, opponents' **Range-1-only Normal Attacks** (*Grasp*, *Assault*, *Dive* unless boosted or `Before:`-closed) whiff against you, and your **Special and Ultra Attacks** gain **`+1 SPD`**.
- **Exceed (`3G` — *Jetpack Overdrive*):** When you Exceed, **Retreat `2`** and **draw `1` card**. You are **permanently Airborne**, and whenever you would **Retreat while cornered** (on Space `1` or `9`), you may **Advance past the opponent up to `3` spaces** instead.

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| :--- | :---: | :---: | :---: | :---: | :--- | :--- |
| **Jet Swoop** | Special | — | `2–5` | `4 / 5 / 0 / 1` | `Before: Close 2. After: Retreat 2.` | `0F Retreat 2. Draw 1.` |
| **Hover Tackle** | Special | — | `2–4` | `5 / 4 / 0 / 1` | `Before: Advance 2. Hit: Push 1. After: Retreat 1.` | `0F Now: Retreat 2. [+] +1 SPD.` |
| **Thruster Backdraft** | Special | — | `1–3` | `3 / 5 / 0 / 2` | `If the opponent initiated, +2 SPD. Hit: Push 2. Retreat 1.` | `0F [+] +1 SPD, +2 GRD.` |
| **Rocket Grab** | Special | — | `2–4` | `4 / 4 / 0 / 2` | `Ignore Armor. Hit: Pull 1 (not past you), then Retreat 2.` | `0F [+] +0~1 RNG, +1 POW.` |
| **Afterburner Flare** | Special | — | `3–6` | `3 / 4 / 0 / 1` | `After: Retreat 2.` | `1F [+] +1 SPD, +0~1 RNG. Sustain: If you were not Stunned.` |
| **Mach Divebomb** | Ultra | `2G` | `2–5` | `5 / 5 / 0 / 2` | `Before: Close 3. Hit: Retreat 3.` | `0F Retreat 3, then Strike.` |
| **Supersonic Blitz** | Ultra | `3G` | `3–6` | `6 / 5 / 0 / 2` | `Before: Close 2. Ignore Guard. After: Retreat 2.` | `1F [+] +2 POW, +2 SPD.` |

- **Portrait Direction:** Jet in sleek silver-and-crimson *SoR 2* jetpack armor with visor helmet, roaring orange afterburner plumes flaring behind him as he dive-bombs diagonally across `#000000`.
