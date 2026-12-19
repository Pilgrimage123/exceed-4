# Liu Kang — Custom Mortal Kombat Season Character Design

- **Key**: `liukang` | **Season**: Mortal Kombat (`isMortalKombat: true, isCustom: true`) | **Exceed Cost**: `3 Gauge`
- **Archetype**: Shaolin Fundamentals Rushdown (`preferredRanges: [1, 3]`)
- **3/1 Normal Split**: `3× Dive, 3× Sweep` / `1× Block, 1× Focus` (16 Normals + 10 Specials + 4 Ultras = 30-card main deck + 1 Set-Aside Fatality)
- **Ratings**: Mechanical Complexity `2.0` (`★★`, Rank 57) | Play Difficulty `2.0` (`★★`, Rank 57)

## Character Mechanics

- **Innate (Shaolin Mastery)**: When initiating a Strike with a **Normal Attack**, `+1 POW`.
- **Exceeded (Dragon Spirit)**: `onExceed`: Close 2 and draw 1 card. Initiating a Strike with a **Normal Attack** grants `+1 POW, +1 SPD`. `Hit (Special or Ultra)`: Gain 1 Life.
- **FINISH HIM!**: Begins with `Dragon Transformation` (`liukang_dragon_fatality`) set aside; unlocks to hand when Exceeded and opponent is at `≤ 6 Life`.

## Signature Deck (7 Main Cards + 1 Fatality)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| --- | --- | --- | --- | --- | --- | --- |
| **Flying Dragon Kick** | Special | — | 1 | 4 / 5 / 0 / 0 | Before: Close 3. Hit: Push 2. | `0F [+] Before: Close 2. +1 POW.` |
| **Dragon Fireball** | Special | — | 2–5 | 3 / 4 / 0 / 0 | Hit: Gain 1 Gauge. | `0F [+] +0~1 RNG, +1 SPD.` |
| **Low Fireball** | Special | — | 2–4 | 3 / 4 / 0 / 0 | Before: Retreat 1. Ignore Guard. | `1F [+] +1 POW. Ignore Guard.` |
| **Bicycle Kick** | Special | — | 1–2 | 4 / 4 / 0 / 0 | Before: Advance 2. Hit: Push 2. Gain Advantage. | `0F Advance 2, then Strike.` |
| **Shaolin Stance** | Special | — | 1–2 | 4 / 3 / 1 / 4 | Before: Ignore Armor. Hit: Push 1. | `0F [+] +1 ARM, +2 GRD.` |
| **Flaming Bicycle Kick** | Ultra | 2G | 1–2 | 5 / 5 / 0 / 0 | Before: Close 3. Hit: Push 3. Gain Advantage. | `0F Move up to 2. Draw 1 card.` |
| **Dragon's Wrath** | Ultra | 3G | 1–3 | 7 / 4 / 1 / 4 | Before: Advance 2. Ignore Armor. Hit: Push 2. | `0F [+] +2 POW, +1 SPD.` |
| **Dragon Transformation** | Fatality | 2G | 1–2 | 5 / 4 / 0 / 0 | ≤6 HP, Initiate only. Before: Close 1. Hit (dmg): Win. Cleanup: Remove. | Non-boostable / Non-Force |

## Stat Band (7 Main Cards)

- `avgPow: 4.29`, `avgSpd: 4.14`, `avgArm: 0.29`, `avgGrd: 1.14` (clean fundamentals with empowered Normal initiations and Exceed Dragon Spirit sustain).
