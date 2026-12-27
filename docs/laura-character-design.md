# Laura Matsuda — Custom Street Fighter Design Doc

**Key:** `laura` | **Set:** Street Fighter (`isStreetFighter: true`, `isCustom: true`) | **Roster #:** 62  
**Archetype:** Matsuda Jiu-Jitsu Clinch Grappler (`grappler`, `preferredRanges: [1, 2]`, `aggression: 0.68`, `defensiveHabit: 0.48`)  
**Normal Split (`3/1`):** `3× Grasp, Assault` / `1× Block, Spike` (`16` Normals + `14` Specials/Ultras = **30-card main deck**)  
**Exceed Cost:** `3` Gauge  
**Portrait:** Pure `black-matte` (`1024×1024` raw, `720×720` photo, `480×600` headshot, `720×720` pop-out, locked).

## Identity & Mechanics
- **Innate:** While at Range 1, your Special and Ultra Attacks have `+1 POW` and `+1 GRD`. When you initiate a Strike on a turn gained from Advantage, your attack has `+1 SPD`.
- **Exceeded (`3` Gauge):** When you Exceed, `Pull 1` and `Draw 1`. While at Range 1, your Special and Ultra Attacks have `+1 POW`, `+1 GRD`, and `Ignore Armor`. When you initiate a Strike on a turn gained from Advantage, your attack has `+1 SPD` and `+1 GRD`.
- **Engine Hooks:**
  - `attackStatModsDynamicRange: true` re-evaluates her Range 1 clinch passive live after `Before:` movement (`Close 1–2`, `Advance 2`).
  - Backed by `turnState.hadAdvantageThisTurn` (set when `player.advantage` triggers a bonus turn in `endTurn` and `runHeadlessMatch`, cleared on `beginTurn`, synced across `getInformationSet`, `clonePlayerState`, `restoreSnapshot`, and `game/preview.js`).

## Red-Team Summary & Anti-Clone Differentiation
- Differentiated from **Zangief** (pure Range 1 Critical + Armored powerhouse), **E. Honda** (wall-push Edge of the Dohyo sumo), and **Birdie** (Range 2–3 armored chain grappler): Laura owns the **Range 1 Advantage-turn clinch vortex** with low Armor (`0` ARM on 6/7 cards) and heavy Pull/Advantage conversion.
- **Counterplay Safeguard:** Staying at Range 2+ shuts off her `+1 POW / +1 GRD / Ignore Armor` clinch aura, and `0 ARM` across her Specials keeps her vulnerable to high-Speed pokes when she lacks Advantage.

## Kit (7 Unique × 2 = 14 Cards)
| Card | Type | Range | POW | SPD | ARM | GRD | Special Text | Critical | Boost |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- | :--- | :--- |
| **Bolt Charge** | Special | 1–2 | 3 | 4 | 0 | 2 | Before: Close 2. Hit: Gain Advantage. | +2 POW. | [+] +1 SPD. Before: Advance 1. |
| **Thunder Clap** | Special | 2–4 | 3 | 3 | 0 | 2 | Hit: Pull 2. Gain Advantage. | +1 POW, +2 SPD. | [+] (1F) +0~1 RNG. Hit: Pull 1. Gain Advantage. |
| **Sunset Wheel** | Special | 1–1 | 4 | 4 | 0 | 2 | Ignore Guard. Hit: Gain Advantage. | +2 POW. | Close 2. Draw 1. |
| **Split River** | Special | 1–2 | 4 | 3 | 0 | 3 | Before: Advance 2. If you moved past the opponent, +1 POW. Hit: Pull 1. | Ignore Guard. | Move up to 2, then Strike. |
| **Linear Movement** | Special | 1–2 | 3 | 5 | 0 | 1 | Before: Close 1. Hit: Pull 1. | +1 POW, +1 SPD. | Draw 1. Advance 2 or Retreat 2. |
| **Inazuma Spin Hold** | Ultra (3G) | 1–1 | 6 | 4 | 0 | 3 | Before: Close 2. Ignore Armor. Hit: Gain Advantage. | — | [+] (1F) +1 POW, +1 SPD. Ignore Armor. |
| **Shock Stance** | Ultra (3G) | 1–3 | 6 | 3 | 1 | 4 | Before: Close 2. Hit: Pull 2. Draw 1. | — | [+] (1F) +1 POW, +1 GRD. Sustain: If not Stunned. |
