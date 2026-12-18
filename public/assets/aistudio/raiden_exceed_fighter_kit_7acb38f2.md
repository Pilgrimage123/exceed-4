# Mortal Kombat Season — *Exceed* Fighting System

## Core Mechanic: FINISH HIM! (Fatalities)

* **Setup:** Start the match with your **Fatality** set aside, face-up (standard *Exceed* card back).
* **Unlock:** When you are **Exceeded** and your opponent is at or below your Fatality’s **Life Threshold**, add it to your hand. It cannot be spent for Force, played as a Boost, or discarded by any effect.
* **Execution:** Initiate only. Pay the Gauge cost on Reveal. If your opponent healed above the Threshold before Reveal, the Strike is Cancelled.
* **Cleanup:** Whenever a Fatality leaves the Strike zone for any reason (including Stunned or Cancelled), **remove it from the game**.

---

# Raiden

**Deck:** 16 Normals + 10 Specials (5 × 2) + 4 Ultras (2 × 2) = 30 Cards (+ 1 Fatality set aside).

## Character Card
* **Normal Side (Exceed Cost: 3 Gauge):** **Action:** Spend **1 Force**. Place yourself on an empty space adjacent to the opponent. If you moved past the opponent, draw **1 card**.
* **Exceed Side:** **Hit:** You may spend **1 Force** to **Push 2**. Once per Strike, if the opponent cannot be Pushed the full distance, they lose **2 life**.

---

## Fatality (1 Copy — Set Aside)

### Electric Decapitation
| Threshold | Cost | Range | Power | Speed | Armor | Guard |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **≤ 8 Life** | **2 Gauge** | **1** | **5** | **5** | **0** | **0** |

* **Before:** Close 1.
* **Hit:** If this deals damage, you win the game.
* **Cleanup:** Remove this card from the game.

---

## Specials (2 Copies Each)

### 1. Electric Fly
| Range | Power | Speed | Armor | Guard |
| :---: | :---: | :---: | :---: | :---: |
| **1** | **4** | **5** | **0** | **0** |

* **Before:** Close 3.
* **Hit:** Push 2.
* **Boost (0 Force, Continuous):** **Before:** Close 2. **Hit:** Push 2.

---

### 2. Lightning Bolt
| Range | Power | Speed | Armor | Guard |
| :---: | :---: | :---: | :---: | :---: |
| **2~6** | **3** | **4** | **0** | **0** |

* **Before:** If the opponent is at the edge of the arena, +2 Power.
* **Hit:** Push 1.
* **Boost (0 Force, Continuous):** +1 Range, +1 Speed.

---

### 3. Shocker
| Range | Power | Speed | Armor | Guard |
| :---: | :---: | :---: | :---: | :---: |
| **1** | **3** | **6** | **0** | **0** |

* **Before:** Ignore Armor.
* **Hit:** Gain 1 Gauge.
* **Boost (0 Force, Continuous):** +1 Power. Ignore Guard.

---

### 4. Storm Cell
| Range | Power | Speed | Armor | Guard |
| :---: | :---: | :---: | :---: | :---: |
| **1~2** | **5** | **3** | **1** | **5** |

* **Hit:** Push 2.
* **Boost (0 Force, Continuous):** +2 Armor, +2 Guard.

---

### 5. Sparkport
| Range | Power | Speed | Armor | Guard |
| :---: | :---: | :---: | :---: | :---: |
| **1~3** | **4** | **4** | **0** | **0** |

* **Before:** Advance 2 or Retreat 2.
* **Hit:** Gain **Advantage**.
* **Boost (0 Force, Immediate):** Place yourself on an empty space adjacent to the opponent.

---

## Ultras (2 Copies Each)

### 1. Shock Therapy
| Cost | Range | Power | Speed | Armor | Guard |
| :---: | :---: | :---: | :---: | :---: | :---: |
| **2 Gauge** | **1** | **4** | **5** | **0** | **0** |

* **Before:** Place yourself on an empty space adjacent to the opponent.
* **Hit:** Push 2. Gain **Advantage**.
* **Boost (0 Force, Continuous):** +1 Power, +1 Speed.

---

### 2. Wrath of the Elder Gods
| Cost | Range | Power | Speed | Armor | Guard |
| :---: | :---: | :---: | :---: | :---: | :---: |
| **3 Gauge** | **1~4** | **7** | **3** | **2** | **5** |

* **Before:** Ignore Armor.
* **Hit:** Push 3.
* **Boost (0 Force, Continuous):** +3 Power. **Hit:** Push 3.

---

## Balance Audit & Adjustments

Compared against Scorpion's baseline and standard *Exceed* power curves, six adjustments were made to keep Raiden fair while preserving his identity:

1. **Electric Decapitation (Fatality):** Tuned Power from **6 → 5**. Alongside **Shock Therapy**'s Boost adjustment, this prevents an unanswerable Speed 7 / Power 6 instant-win while keeping it faster than Scorpion's *Toasty!* (Speed 5 vs. 4) in exchange for tighter range (`1` + `Close 1` vs. `2~4`).
2. **Electric Fly:** Tuned `Before: Close 4` → **`Close 3`** and `Hit: Push 3` → **`Push 2`**. Effective Range 1~5 at Speed 5 was overly dominant; Range 1~4 at Speed 5 still punishes mid-range pokes without invalidating the entire board.
3. **Lightning Bolt:** Tuned Speed from **5 → 4**. A Range 2~6 projectile at Speed 5 out-sped too many standard Specials and Normals; Speed 4 matches Scorpion's *Spear* while keeping its Range 6 reach and edge-of-arena bonus.
4. **Shocker:** Tuned Power from **4 → 3**. At Speed 6 with `Ignore Armor` and `Hit: Gain 1 Gauge`, 4 base Power was overtuned relative to Scorpion's *Leg Takedown* (Power 3, Speed 6).
5. **Sparkport (Boost):** Removed the free `+1 Gauge` from the `0 Force, Immediate` teleport. A zero-cost full-board teleport that also generated Gauge outclassed Raiden's own Normal Side ability; as a pure `0 Force` reposition, it now serves as his primary way to retain teleportation after flipping to his Exceed Side.
6. **Shock Therapy:** Tuned Power from **5 → 4** and Boost from `+1 Power, +2 Speed` → **`+1 Power, +1 Speed`**. Because the attack teleports from any range on the board at Speed 5 and grants Advantage, 4 Power is the right ceiling (and still reaches 6 effective damage at the wall when Exceeded).