# Laura Matsuda — Custom Street Fighter Design Doc

**Key:** `laura` | **Set:** Street Fighter (`isStreetFighter: true`, `isCustom: true`) | **Roster #:** 62  
**Normal Split (`3/1`):** `3× Grasp, Assault` / `1× Block, Spike` (`16` Normals + `14` Specials/Ultras = **30-card main deck**)  
**Exceed Cost:** `3` Gauge  
**Portrait:** Pure `black-matte` (`1024×1024` raw, `720×720` photo, `480×600` headshot, `720×720` pop-out, locked).

## Identity & Mechanics
- **Innate:** When you initiate a Strike on a turn gained from Advantage, your attack has `+1 SPD`.
- **Exceeded (`3` Gauge):** When you Exceed, `Close 2` and `Draw 1`. When you initiate a Strike on a turn gained from Advantage, your attack has `+1 POW` and `+1 SPD`.
- **Engine Hook:** Backed by `turnState.hadAdvantageThisTurn` (set when `player.advantage` triggers a bonus turn in `endTurn` and `runHeadlessMatch`, cleared on `beginTurn`, synced across `getInformationSet`, `clonePlayerState`, `restoreSnapshot`, and `game/preview.js`).

## Red-Team Summary & Anti-Clone Differentiation
- Differentiated from **Zangief** (pure Range 1 Critical grappler), **Cammy** (side-swap cross-ups), and **Juri** (Fuha stock engine): Laura owns the **Advantage-turn vortex** at Range 1–2 with low baseline Armor (`0` Armor on 6/7 kit cards).
- **Pre-Mortem Safeguard:** Infinite Advantage loops are checked by fragile `0 ARM / 0–2 GRD` stat lines on *Bolt Charge*, *Sunset Wheel*, and *Inazuma Spin Hold*, plus `1F` cost on *Thunder Clap*’s continuous Advantage boost.

## Kit (7 Unique × 2 = 14 Cards)
| Card | Type | Range | POW | SPD | ARM | GRD | Special Text | Critical | Boost |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- | :--- | :--- |
| **Bolt Charge** | Special | 1–2 | 3 | 5 | 0 | 1 | Before: Close 2. Hit: Gain Advantage. | +2 POW. | [+] +1 SPD. Before: Advance 1. |
| **Thunder Clap** | Special | 2–4 | 2 | 3 | 0 | 1 | Hit: Pull 1. Gain Advantage. | +1 POW, +2 SPD. | [+] (1F) +0~1 RNG. Hit: Gain Advantage. |
| **Sunset Wheel** | Special | 1–1 | 4 | 4 | 0 | 0 | Ignore Armor. Hit: Push 1. Gain Advantage. | +2 POW. | Close 2. Draw 1. |
| **Split River** | Special | 1–2 | 3 | 4 | 0 | 2 | Before: Advance 2. Hit: Push 1. | Ignore Guard. | Move up to 2, then Strike. |
| **Linear Movement** | Special | 1–2 | 3 | 5 | 0 | 0 | Before: Close 1. After: Retreat 1. | +1 POW, +1 SPD. | Draw 1. Advance 2 or Retreat 2. |
| **Inazuma Spin Hold** | Ultra (2G) | 1–2 | 5 | 5 | 0 | 2 | Before: Close 2. Ignore Armor. Hit: Gain Advantage. | — | [+] (1F) +1 POW, +1 SPD. Ignore Armor. |
| **Shock Stance** | Ultra (3G) | 1–3 | 6 | 4 | 1 | 3 | Before: Close 2. Hit: Pull 2. Draw 1. | — | [+] +1 POW, +1 SPD, +1 GRD. Sustain: If not Stunned. |
