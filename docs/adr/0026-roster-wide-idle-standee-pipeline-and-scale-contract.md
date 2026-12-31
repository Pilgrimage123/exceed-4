---
status: accepted
---

# Roster-Wide Idle Standee Pipeline, Scale Contract, and Chroma-Green Matting

To close the visual gap across all 94 fighters (from 9 existing Standees to 94), every missing fighter receives a canonical idle **Standee** under `public/assets/standees/<id>_standee.webp` rolled out in franchise waves starting with a 6-fighter pilot wave (`chunli`, `sagat`, `potemkin`, `may`, `hakumen`, `goro`).

- **Unified Art Style:** All new Standees use the semi-realistic painterly style anchored to `ryu` and `cammy` (`ADR-0010`), preserving each fighter's **Full Portrait** likeness, costume, and source lore so cross-franchise matchups read cohesively on a shared arena floor.
- **Canonical Height Scale Contract:** Each fighter's `heightScale` follows a monotonic mapping from lore height clamped to `[0.78, 1.40]` (`1.00` ≈ 172–175 cm) with proportional `shadowWidthPct`, maintaining clear giant-vs-small silhouette contrast without clipping the `100dvh` stage or shrinking compact fighters past readability.
- **Metadata Completeness:** Every new idle Standee ships with a lore-matched `visualProfile` and visually calibrated `frames.idle.uvSockets` (`leadHand`, `rearHand`, `leadFoot`, `rearFoot`, `chest`, `head`, plus `weaponTip` where applicable) so procedural VFX and **Socket-Targeted Lunges** attach accurately from day one.
- **Chroma-Green Matting:** White- and silver-clad fighters are authored on flat `#00D856` chroma-green backdrops and keyed with green spill suppression in `matteStandeeRgba` so white armor and garments are never eroded by the white-backdrop flood fill.
- **Silhouette & VFX Boundary:** Physical worn or held weapons and anatomical traits are depicted inside compact, arena-readable stances (`nativeFacing: 'right'`); separate **Board Tokens** (e.g., Eddie), transient **Stage Summons**, and baked energy effects (e.g., Rei, ki, fire, lightning) are excluded per the **VFX Escalation Law** (`ADR-0023`).
