---
status: accepted
---

# Procedural Standee VFX, VFX Escalation Law, and Declarative Visual Profiles

Standee artwork stays strictly free of baked-in fighting-game energy effects, swapping between Action Frames via crisp cuts (`blendDuration = 0`) driven by a deformable WebGL2 mesh and spring kinematics rather than opacity cross-fades or multi-dozen-frame sprite sheets. Because baking elemental glows or motion trails into source images causes rubbery mesh distortion, prevents clean horizontal mirroring, and removes the visual contrast between Innate and Exceeded states, all combat energy is synthesized procedurally at runtime and anchored to per-frame Standee Sockets.

Under the **VFX Escalation Law**, physical Normals stay strictly grounded (dust, sparks, air snaps) while Innate and escalate to elemental effects only when Exceeded. Inherently magical or elemental Specials and Ultras (such as Hadoken, Tyris Flare's Ember Bolt, Gilius Thunderhead's Storm Brace, and Death Adder's enchanted Golden Axe) render subdued while Innate via explicit `innateElemental: true` and `visualIntensity` metadata (never by hardcoding `isExceeded: true`) and amplify when Exceeded, Critical, or EX.

Each registered fighter in `FIGHTER_STANDEES` owns a declarative `visualProfile` block specifying its primary/secondary colors, trail, cross-up, boost-ring, dust, and Fresnel rim hues. Centralizing these palettes avoids scattered `if (isFighter)` branches across the renderer and prevents newly added fighters from silently falling through to Ryu's cyan default.
