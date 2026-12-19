# Johnny Cage — Custom Mortal Kombat Season Character Design

- **Key**: `johnnycage` | **Season**: Mortal Kombat (`isMortalKombat: true, isCustom: true`) | **Exceed Cost**: `3 Gauge`
- **Archetype**: High-Swagger Spotlight Rushdown (`preferredRanges: [1, 3]`)
- **3/1 Normal Split**: `3× Cross, 3× Sweep` / `1× Block, 1× Focus` (16 Normals + 10 Specials + 4 Ultras = 30-card main deck + 1 Set-Aside Fatality)
- **Ratings**: Mechanical Complexity `2.5` (`★★½`, Rank 55) | Play Difficulty `3.0` (`★★★`, Rank 55)

## Character Mechanics

- **Innate (Spotlight)**: When initiating a Strike with a Special or Ultra, Johnny Cage may set it **face up** for `+1 POW` and `Hit (Face Up): Gain 1 Gauge`.
- **Exceeded (Green Shadow)**: `onExceed`: Draw 1 card. Initiating with a Special or Ultra face up grants `+1 POW, +1 SPD` and `Hit (Face Up): Gain 1 Gauge and Gain Advantage`.
- **FINISH HIM!**: Begins with `Head Uppercut` (`johnnycage_head_uppercut`) set aside; unlocks to hand when Exceeded and opponent is at `≤ 6 Life`.

## Signature Deck (7 Main Cards + 1 Fatality)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| --- | --- | --- | --- | --- | --- | --- |
| **Shadow Kick** | Special | — | 1 | 4 / 4 / 0 / 0 | Before: Close 3. Hit: Push 1. | `0F [+] Before: Close 2. +1 SPD.` |
| **Nut Punch** | Special | — | 1 | 3 / 5 / 0 / 0 | Before: Ignore Guard. Hit: Gain Advantage. | `1F [+] +1 POW. Ignore Guard.` |
| **Forceball** | Special | — | 2–5 | 3 / 4 / 0 / 0 | Before: Retreat 1. Hit: Gain 1 Gauge. | `0F [+] +0~1 RNG, +1 POW.` |
| **Rising Shadow** | Special | — | 1–2 | 5 / 3 / 0 / 4 | Before: Ignore Armor. Hit: Push 2. | `0F [+] +1 ARM, +2 GRD.` |
| **Flip Kick** | Special | — | 1–2 | 4 / 5 / 0 / 0 | Before: Advance 2 or Retreat 2. Hit: Push 1. | `0F Move up to 2. Draw 1 card.` |
| **Shadow Rush** | Ultra | 2G | 1–2 | 5 / 5 / 0 / 0 | Before: Close 2. Hit: Push 1. Gain Advantage. | `0F Move up to 2, then Strike.` |
| **Showstopper** | Ultra | 3G | 1–2 | 7 / 4 / 1 / 5 | Before: Advance 2. Ignore Armor. Hit: Push 2. | `0F [+] +2 POW, +1 SPD.` |
| **Head Uppercut** | Fatality | 2G | 1 | 5 / 5 / 0 / 0 | ≤6 HP, Initiate only. Before: Close 1. Hit (dmg): Win. Cleanup: Remove. | Non-boostable / Non-Force |

## Stat Band (7 Main Cards)

- `avgPow: 4.43`, `avgSpd: 4.29`, `avgArm: 0.14`, `avgGrd: 1.29` (well inside the balanced 40–60% WR target envelope).
