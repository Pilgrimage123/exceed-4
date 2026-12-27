# Johnny Cage — Custom Mortal Kombat Season Character Design

- **Key**: `johnnycage` | **Season**: Mortal Kombat (`isMortalKombat: true, isCustom: true`) | **Exceed Cost**: `3 Gauge`
- **Archetype**: Showman Counter-Puncher (`counter`, `preferredRanges: [1, 3]`, `aggression: 0.50`, `defensiveHabit: 0.66`)
- **3/1 Normal Split**: `3× Focus, 3× Sweep` / `1× Dive, 1× Grasp` (16 Normals + 10 Specials + 4 Ultras = 30-card main deck + 1 Set-Aside Fatality)
- **Ratings**: Mechanical Complexity `2.5` (`★★½`, Rank 55) | Play Difficulty `3.0` (`★★★`, Rank 55)

## Character Mechanics

- **Innate (Spotlight Counter)**: When you defend with a Special or Ultra Attack, it has `+1 GRD`. When you initiate a Strike with a Special or Ultra, you may set it **face up** for `+1 POW`. `Hit (Face Up or Defending):` Add the top card of your deck to your Gauge.
- **Exceeded (Green Shadow)**: `onExceed`: Draw 1 card. When you defend with a Special or Ultra Attack, it has `+1 ARM` and `+1 GRD`. When you initiate a Strike with a Special or Ultra, you may set it **face up** for `+1 POW` and `+1 SPD`. `Hit (Face Up or Defending):` Add the top card of your deck to your Gauge and Gain Advantage.
- **FINISH HIM!**: Begins with `Head Uppercut` (`johnnycage_head_uppercut`) set aside; unlocks to hand when Exceeded and opponent is at `≤ 6 Life`.

## Signature Deck (7 Main Cards + 1 Fatality)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| --- | --- | --- | --- | --- | --- | --- |
| **Shadow Kick** | Special | — | 1 | 4 / 4 / 0 / 1 | Before: Close 3. Hit: Push 1. | `0F [+] Before: Close 2. +1 SPD.` |
| **Nut Punch** | Special | — | 1 | 3 / 4 / 0 / 2 | If the opponent initiated, +2 SPD. Ignore Guard. Hit: Push 1. Opponent discards 1 card. | `1F [+] +1 POW. Ignore Guard.` |
| **Forceball** | Special | — | 2–5 | 3 / 4 / 0 / 1 | Before: Retreat 1. Hit: Gain 1 Gauge. | `0F [+] +0~1 RNG, +1 POW.` |
| **Rising Shadow** | Special | — | 1–2 | 5 / 3 / 1 / 4 | Before: Ignore Armor. Hit: Push 2. | `0F [+] +2 GRD. When defending, +1 ARM, +1 POW.` |
| **Flip Kick** | Special | — | 1–2 | 4 / 4 / 0 / 2 | Before: Advance 2 or Retreat 2. Hit: Push 1. | `0F Move up to 2. Draw 1 card.` |
| **Shadow Rush** | Ultra | 2G | 1–2 | 5 / 4 / 0 / 3 | Before: Close 2. Hit: Push 1. Draw 1 card. | `0F Move up to 2, then Strike.` |
| **Showstopper** | Ultra | 3G | 1–2 | 6 / 3 / 1 / 5 | Before: Advance 2. Ignore Armor. Hit: Push 2. | `1F [+] +2 POW, +1 GRD.` |
| **Head Uppercut** | Fatality | 2G | 1 | 5 / 5 / 0 / 0 | ≤6 HP, Initiate only. Before: Close 1. Hit (dmg): Win. Cleanup: Remove. | Non-boostable / Non-Force |
