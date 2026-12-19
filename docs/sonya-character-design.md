# Sonya Blade — Custom Mortal Kombat Season Character Design

- **Key**: `sonya` | **Season**: Mortal Kombat (`isMortalKombat: true, isCustom: true`) | **Exceed Cost**: `3 Gauge`
- **Archetype**: Midrange Tactical Footsies (`preferredRanges: [2, 4]`)
- **3/1 Normal Split**: `3× Assault, 3× Spike` / `1× Block, 1× Sweep` (16 Normals + 10 Specials + 4 Ultras = 30-card main deck + 1 Set-Aside Fatality)
- **Ratings**: Mechanical Complexity `2.0` (`★★`, Rank 56) | Play Difficulty `3.0` (`★★★`, Rank 56)

## Character Mechanics

- **Innate (Special Forces Precision)**: When initiating a Strike at **Range 2 or more**, `+1 SPD`.
- **Exceeded (Tactical Overdrive)**: `onExceed`: Retreat 1 and draw 1 card. Initiating a Strike at **Range 2 or more** grants `+1 POW, +1 SPD`.
- **FINISH HIM!**: Begins with `Kiss of Death` (`sonya_kiss_of_death`) set aside; unlocks to hand when Exceeded and opponent is at `≤ 6 Life`.

## Signature Deck (7 Main Cards + 1 Fatality)

| Card | Type | Cost | Range | POW / SPD / ARM / GRD | Attack Effect | Boost |
| --- | --- | --- | --- | --- | --- | --- |
| **Energy Ring** | Special | — | 2–5 | 3 / 4 / 0 / 0 | Before: Retreat 1. Hit: Push 1. | `0F [+] +0~1 RNG, +1 SPD.` |
| **Leg Grab** | Special | — | 1–2 | 4 / 4 / 0 / 0 | Before: Ignore Guard. Hit: Advance 2. | `1F [+] +1 POW. Ignore Guard.` |
| **Square Wave Flight** | Special | — | 1–2 | 3 / 4 / 0 / 0 | Before: Advance 3 (+1 POW if cross-up). Hit: Push 1. | `0F Advance 2, then Strike.` |
| **Arc Kick** | Special | — | 1–2 | 4 / 4 / 0 / 4 | Before: Ignore Armor. Hit: Push 2. | `0F [+] +1 ARM, +2 GRD.` |
| **Tactical Roll** | Special | — | 1–3 | 3 / 4 / 0 / 0 | Before: Retreat 2. Hit: Gain Advantage. | `0F Move up to 2. Draw 1 card.` |
| **Ring Barrage** | Ultra | 2G | 2–5 | 4 / 4 / 0 / 0 | Before: Retreat 1. Ignore Armor. Hit: Push 2. Gain Advantage. | `0F [+] +2 POW, +1 SPD.` |
| **Special Forces Assault** | Ultra | 3G | 1–3 | 5 / 4 / 1 / 4 | Before: Close 2. Ignore Guard. Hit: Push 2. | `0F Move up to 2, then Strike.` |
| **Kiss of Death** | Fatality | 2G | 1–3 | 4 / 4 / 0 / 0 | ≤6 HP, Initiate only. Hit (dmg): Win. Cleanup: Remove. | Non-boostable / Non-Force |

## Stat Band (7 Main Cards)

- `avgPow: 3.71`, `avgSpd: 4.00`, `avgArm: 0.14`, `avgGrd: 1.14` (balanced around Range 2+ `+1 SPD` / `+1 POW, +1 SPD` initiative and midrange control).
