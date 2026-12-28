# Exceed Revival — Next-Gen Standee Animation Roadmap

> **Scope & Architectural Guardrails**
> This document expands the eight **Standee** animation upgrade pillars into an implementation-ready engineering reference aligned with [`GLOSSARY.md`](../GLOSSARY.md), [`ADR-0006`](adr/0006-snapshot-driven-strike-playback.md) (read-only snapshot-driven **Trigger Timeline** playback), [`ADR-0007`](adr/0007-horizontal-compact-gameplay-stage.md) (viewport-locked `100dvh` horizontal arena stage), [`ADR-0023`](adr/0023-procedural-standee-vfx-and-visual-profiles.md) (VFX-free **Standees**, **VFX Escalation Law**, and declarative `visualProfile` metadata), and [`ADR-0024`](adr/0024-breakout-action-frames-layered-props-and-superfreeze-cutins.md) (height-normalized variable-aspect **Action Frames**, `8×10` layered rig, and **Pop-out** Superfreeze cut-ins).
>
> All upgrades layer directly onto the existing runtime and strict DOM/canvas ownership:
> - **Registry & Pure Kinematics**: `game/standees.js` (`FIGHTER_STANDEES`, `StandeeRigMath`, `resolveStandeeChoreography`, `getStandeeVisualProfile`)
> - **Persistent Stage (`#standee-stage-root`, `z-index: 50`)**: `game/standee-stage.js` hosts the WebGL2 `#standee-stage-canvas` (zero-GC `8×10` deformable mesh, `FourKnotSpine`, layered child props, Verlet strips) and Canvas2D `#standee-vfx-canvas` (**Stage Summons**, animated **Board Tokens**, **Pop-out** Superfreeze cut-ins, fading battle scars, procedural spells) *behind* drawers/modals (`z >= 95`).
> - **Foreground Sparks & Callouts (`#fx-overlay-root`, `z-index: 1120`)**: `game/playback.js` (`StrikePlaybackController`, `HitParticleEngine`) renders starbursts, directional slashes, and floating combat callouts *above* drawers/modals. Never mount **Stage Summons** or Superfreeze cut-ins on `#fx-overlay-root`.
> - **Rules Oracle Read-Only Contract (`ADR-0006`)**: `game/engine.js` emits structured read-only snapshots on `lastStrikeInfo.timeline` (including `wallSlammed`, `repositioned`, and `stunned` flags); `standee-stage.js` and `playback.js` never mutate **Arena Space**, `Life`, or Strike resolution.
> - **Real Asset Budget**: `scripts/build-game.mjs` does **not** inline `public/assets/standees/*.webp` into `exceed_poc.html`—it only hashes them into `STATIC_ASSET_REV` and loads active fighters lazily over HTTP. The true ceiling is **WebGL2 VRAM (`MAX_CACHED_TEXTURES = 96` LRU)** and per-match HTTP fetch size, not single-bundle HTML size.
> - **Non-Negotiables**:
>   - Height-normalized VP8X alpha-WebP assets (`MAX_CANVAS_HEIGHT = 640`, variable width up to `1024 px` per frame) baked via `scripts/prematte-standees.mjs`.
>   - Strict crisp cuts (`blendDuration = 0`, `frameBlendAlpha = 1.0`) between **Action Frames** — zero opacity cross-fades across moving limbs (bridged on high-speed strikes by a `20–30 ms` directional smear flash).
>   - Zero baked-in energy effects in source artwork; all elemental flares follow the **VFX Escalation Law** (`innateElemental: true` + `visualIntensity` `0.45–0.55` Innate → `1.0` Exceeded).
>   - Every impulse, tremor, spin, Superfreeze, Impact Frame, smear flash, and screen shake honors `UXSettings.get('reducedHitStop')` and `prefers-reduced-motion: reduce`, and `Skip ⏭` aborts all active finisher layers immediately.

---

## Pillar 1 — Height-Normalized Variable-Aspect "Breakout" 4-Frame Quartet & Layered Props

Single-pose **Standees** (`idle` + `FourKnotSpine`) handle breathing, braces, and hops cleanly (~60% of combat feel), while full 9-frame sets (like Ryu and Ken) multiply artwork generation, anatomy QA, and calibration effort. Authoring a **4-frame Core Silhouette Quartet** per fighter captures ~90% of a traditional multi-pose sheet's readability—and lifting the narrow `478 px` portrait box unlocks full weapon reach and low floor sweeps.

### 1.1 Variable-Aspect Breakout Frames & Required **Standee Sockets**

Every **Action Frame** is pre-matted to `MAX_CANVAS_HEIGHT = 640` with **variable width up to `1024 px`** (`aspect` up to `~1.6:1`), solid `#FFFFFF` backdrop, zero baked-in VFX/motion lines, native right-facing orientation, and calibrated with the `35%–65%` pelvis-centroid `anchorXRatio` law (preventing hip-teleportation on cuts).

- **Per-Frame Aspect Ratio**: `standee-stage.js` computes each frame's render width from `frame.calibration.width / frame.calibration.height` (scaling off standing crown-to-sole height) rather than locking every pose to a fighter-level `aspectRatio`. Wide horizontal sweeps (`Sweep`, broadsword cleaves, spear thrusts) can span `800–1024×640` with zero horizontal squish and without forcing waist-high kicks.
- **Required `uvSockets` per frame**:
  - **Universal**: `leadHand`, `rearHand`, `leadFoot`, `rearFoot`, `chest`, `head`
  - **Weapon Fighters (explicit grip sockets—never assume `leadHand`)**:
    - `weaponGrip`: primary hand gripping the hilt/shaft. Crucially handles rear-hand wielders like **Tyris Flare** (`tyris_standee.webp`, where `rearHand` holds the longsword hilt and `leadHand` is her empty open hand).
    - `weaponPommel` *(optional, required for two-handed shafts)*: butt/secondary hand anchor for two-handed weapons spanning `weaponPommel → weaponGrip → weaponTip` (e.g., **Gilius Thunderhead**'s double-headed battle-axe, **Death Adder**'s Golden Axe, **Ax Battler**'s broadsword).
    - `weaponTip`: blade point or outer axe crescent used for ribbon trails and projectile launches.

| Action Frame Key | Unarmed Martial Artist Silhouette | Weapon-Wielder Silhouette (Sword / Axe / Halberd) | Calibration & Alignment Notes |
| :--- | :--- | :--- | :--- |
| **`idle`** | Balanced fighting stance, hands in guard, both soles planted on floor. | Weapon held at ready angle, clear silhouette separation between blade/head and torso. | Reference frame for `heightScale`, `footOffsetPct`, and `shadowWidthPct`. |
| **`coil_low`** | Deep crouched windup / chambered knee & cocked fist; compact center of mass. | Low knee bend, weapon drawn back behind shoulder/hip ready to unleash cleave or thrust. | Keep lead/rear soles aligned near `footBottomRatio` so grounded transitions stay planted. |
| **`strike_extend`** | Full horizontal punch, thrust kick, or low floor sweep (may widen up to `1024×640`). | Full forward arm/blade extension (cleave apex or thrust reach) with blade clearly outside torso box. | Anchor `anchorXRatio` on the `35%–65%` pelvis band — never bounding-box center. |
| **`recoil_guard`** | Crossed forearms / tucked chin defensive brace, slight backward weight shift. | Weapon angled vertically/diagonally across chest in a braced parry or heavy knockback lean. | Used on **Track 2** (`Guard Held` grit) and **Track 1** (`Stunned` reel / `Cross` retreat). |

### 1.2 Tiered Child Props & Verlet Secondary Motion (Follow-Through)

1. **Zero-Art Baseline (Existing Single-Bitmap Fighters)**: `axbattler`, `tyris`, `gilius`, and `deathadder` keep their existing single-bitmap **Action Frames** and use Pillar 5's `8×10` rigid-weapon UV weighting anchored to `weaponGrip` (+ `weaponPommel` + `weaponTip`).
2. **Opt-In Socket-Welded Child Props (New Multi-Layer Art & Oversized Weapons)**: Optional detached `.webp` weapon/equipment layers attached to a calibrated **Standee Socket** (`pivotSocket`, `localAngleRad`, `angularSpring`). Used for floating/oversized armaments (e.g., Ramlethal's Lucifero greatswords, Death Adder's phantom axe) so steel swings, overshoots, and vibrates on clang with zero torso-mesh distortion.
3. **Zero-GC 3-Node Verlet Pendulum Strips**: Pre-allocated 3-node chains welded to `head`/`chest`/`waist` **Standee Sockets** driving continuous `60 FPS` **Follow-Through & Overlapping Action** on C. Viper's crimson braid, Ryu's headband tails, Cammy's braids, and Death Adder's cape/loincloth.

### 1.3 Phase & Card-Family Reuse Matrix

| Combat Phase / Card Family | Frame Sequence (`blendDuration = 0`) | Spine, Torque & Spring Companion |
| :--- | :--- | :--- |
| Neutral `idle` / `prepare` / `boost` | `idle` | Breathing oscillation, Verlet hair sway, **EX**/Setup aura |
| `reveal` Startup Clash Freeze (`0.40s`) | `coil_low` | Downward compression `(1.12, 0.88)` + tension tremor |
| `Assault` / `before` lunge | `coil_low` → `strike_extend` | Slow-coil pullback → exponential snap + `hopYPx` |
| `Cross` (`spd 6`, `After: Retreat 3`) | `coil_low` → `strike_extend` → `recoil_guard` | Crisp poke snap, then `recoil_guard` backdash hop / vault |
| `Sweep` (`range [1, 3]`, `spd 2`) | `coil_low` → `strike_extend` → `coil_low` → `idle` | Low `pelvis.dy = +14 px` slide with uncapped `slideReach` |
| `Spike` / `gg_slash` / Melee Specials | `coil_low` → `strike_extend` → `idle` | High forward `waist.dx` + `u`-axis torso torque + ribbon |
| `Dive` Cross-Up | `coil_low` → `strike_extend` (`stepHorizontalFlip`) | `2.5D` cosine flip at X-crossover midpoint |
| `Focus` / `Block` (`hit_defend`, `0 dmg`) | `recoil_guard` | Pinned `feet (0,0)`, gold/crimson super-armor clang |
| `Guard Held` **or `Stun-Immune`** (`dmg > 0 && !stunned`) | Holds **Track 1** frame (`coil_low`/`strike_extend`) | **Track 2** additive flinch on `waist`/`head` |
| `Stunned` (`stunned === true`) | `recoil_guard` | Directional `38 Hz` Sakurai shudder + desaturation + crumple |
| **Ultra** / **Astral Heat** / **Fatality** | `coil_low` (Superfreeze) → `strike_extend` | **Pop-out** cut-in, `32 ms` Impact Frame, full stage takeover |

---

## Pillar 2 — Art-of-Animation Kinematics Engine

Great fighting-game animation comes from *contrast in timing, weight, and anticipation*, not uniform easing splines.

### 2.1 Asymmetric Fighting-Game Timing Curves

Replace symmetric `quinticEase` attack envelopes with a 4-beat arcade curve:
1. **Slow-In Coil (`-6..-12 px` anticipation pullback)**: Brief backward compression opposite the strike vector before release.
2. **1–2 Frame Exponential Snap**: Near-instant lunge to contact (`u ∈ [hitstopTriggerU - 0.05, hitstopTriggerU]`) so impacts hit with explosive velocity.
3. **Contact Hold (Asymmetric Sakurai Hitstop)**: See 2.2 below.
4. **`8–12%` Overshoot & Settle**: Slight follow-through past rest offset before damped symplectic spring recovery.

### 2.2 Asymmetric Sakurai Hitstop & 1-Frame Smear Bridge

- **Asymmetric Sakurai Hitstop**: While `hitstopRemaining > 0`, the **attacker freezes `100%` rock-solid (`0 px` jitter)** at the impact pose while **only the defender vibrates directionally** at `38 Hz` along the blow's unit vector (`±4..6 px` decaying). Feels dramatically crisper and heavier than shaking both characters uniformly.
- **1-Frame (`20–30 ms`) Directional Anamorphic Smear / Ink-Streak Bridge**: On high-speed `blendDuration = 0` crisp cuts (`coil_low → strike_extend`), render a single-frame stretched velocity smear / ink-streak between the old and new **Standee Socket** positions so instant swaps read with hand-drawn anime momentum instead of a dry photo swap. Disabled under `reducedHitStop`.

### 2.3 `8×10` Deformable Mesh & Horizontal Torso Torque (2.5D Contrapposto)

Subdivide the zero-GC WebGL2 grid from `4×6` (`35` verts, `48` tris) to **`8×10` (`99` verts, `160` tris, `Float32Array(594)`)**:
- Adds negligible vertex bandwidth (`< 2.4 KB` static buffer) while giving smooth curves across limbs, coats, and diagonal weapons.
- Enables **horizontal `u`-axis differential twist** (`torsoTorqueRad`): lead shoulder/hip surges forward while the rear shoulder pulls slightly back, creating convincing 2.5D contrapposto foreshortening during windups and follow-throughs instead of flat paper-cutout shear.

### 2.4 Interactive Pre-Commit Micro-Telegraphs (Player-Side Only)

Hook existing `EventBus` events (`game/events.js`) so the player's own fighter responds subtly *while thinking*—strictly zero opponent information leak:
- **`OnCardHoverStart` / `OnCardHoverEnd`**: Subtly shift stance weight (`pelvis.dy`, `waist.dx`) and glint the matching **Standee Socket** (`weaponTip` / `leadHand` / `leadFoot`) to preview the hovered card's `Range` / archetype (low crouch for `Sweep`, tight coil for `Focus`, raised glint for ranged spells).
- **`OnToggleCriticalPreview`**: Hum a subtle golden rim pulse beneath the player's `.standee-ground-ring`.
- **`OnToggleEXMode`**: Briefly flicker a faint twin-ghost shimmer around the player's **Standee**.
- **`OnForcePitched`**: Fire a crisp micro-flinch / kiai spark ring around the player when discarding **Force** for a Move, Boost, or Block.

---

## Pillar 3 — Declarative Stat, Keyword & `GG_NORMALS` Modifiers + Live Parity Fixes

Instead of hand-authoring redundant timing flags on every card, add a composable **Stat & Keyword Modifier Pass** in `resolveStandeeChoreography` fed directly by the live printed/effective stats already serialized in `game/cards.js` and `lastStrikeInfo.sides[pid]`: **`spd`, `range: [min, max]`, `pow`, `arm`, `grd`, `live.ignoreArmor`, `live.ignoreGuard`, `movementImmune`, `gainAdvantage`**.

### 3.1 Phase 1 Live Engine Parity Fixes (Prerequisites)

1. **Decouple `stunned` from raw `guardBroken`**: In `game/engine.js`, the `hit` timeline step currently pushes `guardBroken: actualDealt > effGrd` *before* checking `stunImmune` (e.g., Zangief's *Flying Power Bomb* `Critical: Stun Immunity`). Emit an explicit `stunned: actualDealt > effGrd && !stunImmune` boolean so `standee-stage.js` never plays `heavy_crumple_reel` on a Stun-Immune defender right before they counter-attack—keeping them cleanly on **Track 2** grit.
2. **C. Viper (`cviper`) Full Parity**: Add `frames.idle.uvSockets` (`leadHand`, `rearHand`, `leadFoot`, `rearFoot`, `chest`, `head` covering Thunder Knuckle fists, Seismic Hammer boots, Optic Laser visor, and crimson braid), ensure `renderWebGL2` uses `getStandeeVisualProfile('cviper')` with zero fallback into Ryu's cyan `else` block (`ADR-0023`), and add her gadget choreography alongside `combatStyle: 'gadget_spy'`.
3. **Pass `sides[pid].live` & `printed` into `resolveStandeeChoreography`**: Currently `standee-stage.js` passes card keys and booleans without the card's `spd`, `pow`, `arm`, `grd`, or `range`. Thread those read-only snapshot fields directly from `lastStrikeInfo.sides[pid]`.
4. **Support `GG_NORMALS`**: Map Guilty Gear's distinct Normal cards (`gg_slash`, `gg_dust` replacing `spike`/`assault`, plus `gg_grasp`, `gg_cross`, `gg_dive`, `gg_sweep`, `gg_focus`, `gg_block`) through the same modifier pass and `combatStyle` table.

### 3.2 Speed-Scaled Startup Curves (`spd 0–7`)

| Speed Band | Example Cards | Anticipation Window (`hitstopTriggerU`) | Micro-Tremor (Pre-Impact) | Visual Feel |
| :--- | :--- | :---: | :--- | :--- |
| **Fast (`spd 6–7`)** | `Grasp`, `Cross`, `Cannon Spike` | `0.06 – 0.10` (`~40–60 ms`) | None (`0 px`) | Instant snap-to-active, crisp white rim pop on contact frame, snappy recovery. |
| **Mid (`spd 3–5`)** | `Assault`, `Dive`, `Spike`, `gg_slash`, `Broadsword Slash` | `0.14 – 0.18` (`~80–110 ms`) | Subtle (`±0.6 px`, `18 Hz`) | Balanced slow-coil → exponential snap → clean follow-through. |
| **Heavy / Slow (`spd 0–2`)** | `Sweep`, `Focus`, `gg_dust`, `Battle-Axe Cleave`, `Wrath of the Golden Axe` | `0.22 – 0.30` (`~130–200 ms`) | Coiled tremor (`±1.8 px`, `24 Hz`) + inward dust intake | Heavy weight transfer, dramatic overshoot spring `(1.24, 0.78)`, deeper hitstop. |

### 3.3 Range & Reach Adaptation (`Range 1` vs `2–3` vs `4+`)

- **`Range 1` (Close / Point-Blank)**: Tight lunge (`clearanceRatio: 0.42–0.50`), heavy body commitment, close-quarters shock rings.
- **`Range 2–3` (Footsies / Mid-Range)**: Uncapped `slideReach` or elongated breakout-frame sweep calibrated to `distanceToTargetPx`, keeping contact honest on `1440 px`+ viewports.
- **`Range 4+` (Ranged / Zoner / Spell)**: Minimal root lunge (`12–20 px`), planted anchor stance, full projectile or ground-wave spawn anchored to the active **Standee Socket** (`leadHand` or `weaponTip`).

### 3.4 Keyword Visual & Kinematic Signatures

| Card Keyword / Property | Active Trigger Condition | Attacker / Socket Tell | Defender / Ground Response |
| :--- | :--- | :--- | :--- |
| **`Ignore Armor`** | `live.ignoreArmor === true` or Death Adder `R1` Special/Ultra | Crimson-amber piercing glint diamond welded to active **Standee Socket** (`weaponTip` / `leadHand` / `leadFoot`) during startup. | If defender had `effectiveArmor > 0`, shatter a golden hexagonal shield ring into outward shards (`armor_pierced_burst`). |
| **`Ignore Guard`** | `live.ignoreGuard === true` (`Spike`, `Earthshaker`, `Dragon's Breath`, `Wrath of the Golden Axe`) | Deep violet-crimson crescent distortion ring framing the strike apex. | Cracking glass/barrier fracture rings radiate around the defender before **Stun** triggers. |
| **`Cannot be Pushed or Pulled`** | `movementImmune === true` (`Focus`, `Battle-Axe Cleave`, `Iron March`) | Stone/iron anchor wedges lock around `leadFoot` & `rearFoot` **Standee Sockets**; `feet` knot strictly pinned (`dx = 0, dy = 0`). | Incoming `Push`/`Pull` clamps knockback to `0 px` and emits metallic anchor sparks instead of skid dust. |
| **`Advantage` Granted** | `gainAdvantage === true` (`Assault`, `Amazon Saber`, `Tyrant's Choke Slam`) | At `cleanup`, emit a golden **Initiative Ring** pulse under the winner's `.standee-ground-ring` and hold a forward ready lean (`waist.dx = +6 px`). | Opponent yields visual priority with a brief step-settle and softer rim brightness. |

---

## Pillar 4 — Coupled Two-Body Choreography (`hitZone`, Throws & Corner Wall-Slam)

Today `hit_attack` and `hit_defend` evaluate mostly independently. Coupling attacker geometry with defender reaction physics—driven by exact read-only `engine.js` snapshots—makes impacts read like genuine two-character fighting-game exchanges.

### 4.1 Hit-Zone Directional Reactions (`hitZone`)

Tag every attack choreography with `hitZone: 'low' | 'mid' | 'overhead' | 'uppercut' | 'projectile'`. Pass `hitZone` into the defender's `resolveStandeeChoreography(..., 'hit_defend', { hitZone })` call in `standee-stage.js` so reactions match where the blow landed:

| `hitZone` | Example Moves | Defender `FourKnotSpine` Impulse | Defender `springPreset` / `hopYPx` | Visual Storytelling |
| :--- | :--- | :--- | :--- | :--- |
| **`low`** | `Sweep`, low axe/sword cuts | `pelvis.dx = -12 px`, `waist.dx = +8 px`, `waist.rotRad = +0.20 rad`, `head.rotRad = +0.24 rad` | Slight ankle lift (`hopYPx = -10 px`), `(1.12, 0.88)` | Classic shin-clip trip: legs kicked backward while torso pitches forward. |
| **`mid`** | `Cross`, `Spike`, `gg_slash`, `Hadoken`, `Ember Bolt` | `pelvis.dx = -8 px`, `waist.dx = -18 px`, `head.dx = -24 px`, `waist.rotRad = -0.16 rad` | Lateral recoil `(1.18, 0.85)`, `hopYPx = 0` | Gut-punch fold & crisp horizontal knockback. |
| **`overhead`** | `Assault`, `Golden Axe Overhead`, `Crushing Judgment` | `pelvis.dy = +12 px`, `waist.dy = +10 px`, `head.dy = +8 px`, `waist.rotRad = +0.08 rad` | Heavy vertical squash `(1.24, 0.76)`, `0 px` lift | Crushed straight into the stone floor; floor crack ring under defender's soles. |
| **`uppercut`** | `Shoryuken`, `Cannon Spike`, `gg_dust`, `Volcano Eruption` | `pelvis.dy = -10 px`, `waist.dx = -14 px`, `head.rotRad = -0.26 rad` | Stretch launch `(0.86, 1.18)`, `hopYPx = -26..-38 px` | Lifted airborne off the plinth during hitstop, landing with bounce squash. |
| **`projectile`** | `Hadoken`, `Metsu Hadoken`, `ga_ember_bolt`, `ga_golden_shockwave` | Sustained pushback `waist.dx = -16 px`, `head.dx = -20 px` matching projectile `dir` | Multi-tick directional shudder (`24 Hz`) | Absorbing kinetic pressure along the beam/wave trajectory. |

### 4.2 Throws & Command Grabs (3-Beat Clinch → Parabolic Toss via `repositioned`)

Currently `Hit: Push/Pull` (`Grasp`, `Atomic Suplex`) mutates positions *after* the `hit` snapshot and surfaces on `after`, where `standee-stage.js` tags *both* fighters with `moveKind = 'retreat'`—turning thrown defenders into polite back-steps.

- **Engine Snapshot Fix (`ADR-0006`)**: Emit read-only `repositioned: { targetId, kind: 'throw' | 'push' | 'pull', spacesMoved }` on the timeline step whenever a Strike effect moves the opponent.
- **3-Beat Choreography**:
  1. **Beat 1 — Latch (`u ∈ [0.00, 0.20]`)**: Attacker surges tightly into the defender's **Arena Space** (`clearanceRatio: 0.32`), suppressing separate melee slash beams.
  2. **Beat 2 — Hitstop Clinch (`u ∈ [0.20, 0.36]`)**: Both rigs lock in opposing contact tension (`spring = (1.16, 0.86)`), shared hitstop ring pulsing between their `chest` **Standee Sockets**.
  3. **Beat 3 — Parabolic Throw Arc**: Driven strictly by `repositioned.kind === 'throw' | 'push' | 'pull'`, arc the defender through the air:
     - `hopYPx(u) = -Math.sin(Math.PI * u) * Math.min(54, 22 + spacesMoved * 12)`
     - Controlled tumble pitch (`wholeRotRad = facingSign * Math.PI * 0.65 * Math.sin(Math.PI * u)` — skipped under `reducedHitStop`).
     - Landing skid bounce: `landingScaleX: 1.22, landingScaleY: 0.80` + floor dust puff on touchdown.

### 4.3 Engine-Driven Corner Wall-Slam (`Arena Space 0` or `8`)

Naive `prevPos === nextPos` detection in `standee-stage.js` fails because `notifyBoardMove` exits early whenever `inStrikePlayback` is true, and `prevPos === 0 && nextPos === 0` cannot distinguish a pushed corner pin from a normal corner hit—while missing `Push 3` from **Arena Space** `1 → 0` (`rawPos < 0`).

- **Engine Snapshot Fix (`ADR-0006`)**: `game/engine.js:pushAway` already computes `rawPos < 0 || rawPos > BOARD_SIZE - 1` and `actualMoved < amount`. Emit read-only `wallSlammed: { targetId, edgeSpace: 0 | 8, excessSpaces }` on the timeline step.
- **Corner Slam Choreography**: Snap defender `8–12 px` into the `.arena-board-frame` border edge, trigger a vertical **Corner Crack Flash** on the boundary, apply lateral compression squash (`scaleX = 0.82, scaleY = 1.20`), hold `65 ms` extra hitstop (`0 ms` under `reducedHitStop`), then rebound `10 px` back onto their **Arena Space** center with falling stone chips.

---

## Pillar 5 — `8×10` Weapon Sub-Mesh Rigidity & Zero-GC Socket-Driven Ribbon Trails

### 5.1 Stiff-Weapon UV Weighting (Zero-Art Baseline)

Extend optional weapon metadata on `FIGHTER_STANDEES` frames (`weaponRig: { gripSocket: 'weaponGrip', pommelSocket: 'weaponPommel' /* optional */, tipSocket: 'weaponTip', radiusUv: 0.20 }`):
- For each vertex `(uCoord, h)` in the `8×10` grid (`StandeeRigMath.computeDeformedMeshVertex`), compute proximity weight `wWeapon` along the UV segment spanning `pommelSocket` (if present) → `gripSocket` → `tipSocket`.
- Blend between soft `FourKnotSpine` + torso-torque deformation (`1 - wWeapon`) for organic torso/limbs and pure rigid-body rotation + translation anchored to the deformed `gripSocket` (`wWeapon`) for steel blades and axe shafts.
- Correctly handles single-handed rear-hand grips (**Tyris Flare**) and two-handed shafts (**Gilius Thunderhead**, **Death Adder**, **Ax Battler**).
- **Zero-GC Guard**: Keep all intermediate vectors in pre-allocated module scratch objects (`_weaponGrip`, `_weaponTip`, `_rigOut`).

### 5.2 Zero-GC **Standee Socket** Trail Ring Buffer

Replace fixed-ellipse slash estimates with a live motion ribbon driven directly by deformed **Standee Socket** history:
- Allocate a fixed-size circular buffer per active fighter (`TRAIL_SAMPLES = 8`, pre-allocated `Float32Array(TRAIL_SAMPLES * 4)` storing `[gripX, gripY, tipX, tipY]`) — zero heap allocations per frame.
- While an active attack has `weaponTrail: true`:
  1. Push deformed `weaponGrip` and `weaponTip` world coordinates every animation frame (`dt > 0`, paused cleanly when `hitstopRemaining > 0`).
  2. Tessellate a tapered quad strip connecting consecutive `[grip, tip]` samples (**tail**: narrow, `alpha = 0`, `visualProfile.primary`; **leading edge**: full blade width, `alpha = 0.92 * visualIntensity`, `visualProfile.secondary` / `#ffffff`).
  3. Spawn sparse spark flecks along the newest `tip` tangent scaled by `visualIntensity`.

---

## Pillar 6 — Arena-Reactive Stage Grounding, Boost Archetypes & Live Combat-State Tells

### 6.1 Altitude-Coupled Shadow & Planar Reflection

High jumps (`Dive`, `Shoryuken`, Tyris back-vault, Death Adder `Crushing Judgment`) read far better when the floor reacts continuously to altitude `alt = Math.max(0, -hopYPx)`:

$$\text{shadowScale}(alt) = \text{clamp}\left(1 - \frac{alt}{190}, \; 0.42, \; 1.0\right)$$
$$\text{shadowAlpha}(alt) = \text{clamp}\left(1 - \frac{alt}{150}, \; 0.28, \; 1.0\right)$$
$$\text{reflectionAlpha}(alt) = 0.20 \cdot \text{clamp}\left(1 - \frac{alt}{110}, \; 0.0, \; 1.0\right)$$

Apply `shadowScale`/`shadowAlpha` to `.standee-shadow` (or canvas plinth shadow) and `reflectionAlpha` to WebGL2 Pass 1A planar reflections, keeping `feet` pinned cleanly at `alt = 0`.

### 6.2 Sustained / Setup Boost Readability vs. One-Shot Boosts

Differentiate **one-shot `+POW/+SPD` Boosts** from **Sustained / Continuous Boosts** (critical for setup fighters like **Tyris Flare**'s *Dragon Kindle*):
- **One-Shot Boost**: Crisp upward burst ring at play time (`boost_install`), leaving a subtle colored halo.
- **Sustained / Continuous Boost**: Distinct low-noise persistent visual keyed by archetype:
  - *Defensive Ward* (`Flame Ward`): slow rotating ember/shield diamond sigil beside torso.
  - *Brewing / Charge* (`Magic Potion`): softly bobbing blue-gold vial mote rising toward `head` socket.
  - *Weapon Buff* (`Amazon Saber`): subtle warm glint pulsing along the `weaponTip` socket.

### 6.3 **`EX Strike`** & **`Critical`** Pre-Hit Escalation

- **`EX Strike` (2 matching cards)**: During the `0.40s` `reveal` clash freeze, spawn a brief **twin-silhouette split-and-merge** (`±18 px` horizontal ghosts tinted with `visualProfile.primary` converging back onto the fighter as `hit` launches).
- **`Critical` (`1 Gauge`)**: Snap a sharp 4-point gold/white **cross-flare** onto the attacker's active **Standee Socket** right as contact hitstop engages (`hitstopTriggerU`).

### 6.4 Low-Life & **`Public-State Lethal`** Kinematic Tension

Purely procedural `FourKnotSpine` modulation requiring zero extra assets: when a fighter drops to **`Life <= 5`**, scale neutral `idle` breathing amplitude by `1.35×`, slow frequency by `0.85×`, and add a `+3 px` forward fatigue lean (`waist.dx`) with gentle rhythmic shoulder droop. Automatically disabled during active attack poses and `reducedHitStop`.

---

## Pillar 7 — Bombastic Finishers, Multi-Franchise Systems & Animated **Board Tokens**

### 7.1 3-Layer Finisher Presentation System (Zero Extra Art Across All 94 Fighters)

Mounted strictly on **`#standee-stage-root` (`z-index: 50`)** so HUDs, modals, and `#fx-overlay-root` callouts stay legible:
1. **`240–280 ms` Pre-Hit Superfreeze + Diagonal Pop-out Cut-In Banner**: Triggered on **Ultra**, **Astral Heat**, and **Fatality** activations. Slashes a high-contrast diagonal banner across the arena reusing the fighter's existing transparent **Pop-out** portrait cutout from the **Portrait Manifest** pipeline—giving all 94 fighters (both full **Standees** and plaque tokens) dramatic arcade cut-ins immediately at zero extra art cost. Under `reducedHitStop`: `0 ms` freeze with a crisp non-blocking banner.
2. **`32 ms` (2-Frame) Stark Impact Frame**: Brief black-and-white / neon silhouette inversion flash right on **Ultra**, **Astral Heat**, **Fatality**, or **`Confirmed Lethal`** contact (`0 ms` under `reducedHitStop`).
3. **Thematic Stage Atmosphere & Fading Battle Scars**: Temporary per-element atmosphere wash during the finisher (volcanic ash, storm rain, dragon heat-haze, Mortal Kombat `FINISH HIM!` crimson eclipse) plus a **pre-allocated ring buffer of at most `6` active fading floor scars** (`8–10 s` lifetime: craters, scorch marks, frost cracks, blade gouges), auto-cleared on match reset and **`Skip ⏭`**.
- **Skip Authority**: `Skip ⏭` immediately aborts Superfreeze, Impact Frames, **Stage Summons**, and active battle scars so players never wait on animations.

### 7.2 Multi-Franchise System Choreography

Expand choreography hooks across all 94 fighters' defining system mechanics:
- **Guilty Gear — `Cancel` (`⏱ 1`)**: Crisp radial glass-shatter clock ripple expanding from the fighter's `chest` socket (`140 ms`, non-blocking, subtle chromatic flash) signaling an instant chained turn action.
- **BlazBlue — `Overdrive` & `Revert`**: Rhythmic stacked-card pulse synced to **Overdrive** drain at turn start; crisp downward power-down ash/dimmer settle when the fighter **Reverts** to Innate.
- **BlazBlue — `Astral Heat`**: Geometric magic-circle sigil expanding beneath the **Arena Spaces** during Superfreeze + full-screen stark Impact Frame on lethal connect.
- **Mortal Kombat — `Fatality` (`FINISH HIM!`)**: Entering Fatality unlock shifts the arena into a brooding crimson eclipse tint; executing the Fatality triggers the full 3-Layer Finisher Presentation with `0` mercy recovery.

### 7.3 Animated **Board Tokens** (Replacing Raw DOM Emojis)

In `game/render.js`, rules-governed **Board Tokens** (`👁` Eddie, `🌀` Whirlwind, `☣` Poison Cloud, `💣` Mine, `🕶` Syndicate Mook, `🔪` Galsia) currently render as flat DOM emojis. Render animated procedural/illustrated **Board Tokens** on `#standee-stage-root` (e.g., Eddie lunging whenever Zato-1 strikes from Eddie's **Range**, Whirlwind vortex spinning continuously, Poison Cloud drifting fumes, Mine blinking armed fuse) while keeping the existing `.token.eddie` / `.token.whirlwind` DOM markers for accessibility, layout rects, and tests.

---

## Pillar 8 — Lore, `combatStyle` Taxonomy & Painted **Stage Summons**

### 8.1 Painted **Stage Summons** (Distinct from **Board Tokens**)

Drawing iconic summons out of flat Canvas2D polygons (such as the current vector dragon in `ga_dragons_breath`) clashes visually next to painted **Standees**. The **VFX Escalation Law** (`ADR-0023`) forbids baking energy into a fighter's body frame—it does **not** forbid spawning independent, painted alpha-WebP **Stage Summons** (`public/assets/standees/summons/*.webp`, `~30–45 KB`, `blendDuration = 0`, zero baked fire trails) on **`#standee-stage-root` (`z-index: 50`)**. **Stage Summons** are strictly transient visuals with zero **Arena Space** occupancy or rules state—never conflate them with rules-governed **Board Tokens**.

```js
// StageSummon schema (pure visual entity on #standee-stage-root)
{
  key: 'tyris_fire_dragon',
  src: '/assets/standees/summons/tyris_fire_dragon.webp',
  widthScale: 1.85,
  uvSockets: { mouth: { normX: 0.86, h: 0.48 } }, // Procedural flame/beam streams from here
  entryCurve: 'sky_descent', // 'sky_descent' | 'behind_caster' | 'ground_breach' | 'mount_rush'
  holdWindow: [0.18, 0.72],
  dimmerTarget: 0.70,
  mirrorWithFacing: true,
}
```

- **High-Value Roster Applications**:
  - **Tyris Flare (`Dragon's Breath`)**: Great Fire Dragon (`sky_descent`), streaming procedural inferno flames from its `mouth` socket straight onto the defender's **Arena Space**.
  - **Ax Battler (`Chicken Leg Bizarrian`) & Tyris (`Red Dragon Mount`)**: `mount_rush` cutout sweep across the lane.
  - **Tyris (`Magic Potion`)**: Blue ceramic Magic Potion vial cracking open in a blue-gold mana surge.
  - **Gilius Thunderhead (`Thunderhead's Wrath`)**: Storm-forged Thundercloud Anvil / Sky Hammer looming behind the lightning column.
  - **Death Adder (`Wrath of the Golden Axe`)**: Colossal spectral Phantom Golden Axe execution blade cleaving down over the arena.

### 8.2 Caster vs. Striker Role Split ("Summoner Stance")

- **Melee / Weapon Strikes** (`Broadsword Slash`, `Amazon Saber`, `Battle-Axe Cleave`): Fighter surges forward (`lungePx > 0` / `slideReach`), weapon leads, body absorbs contact hitstop.
- **Spell Summons & Sky Calls** (`Dragon's Breath`, `Fire Pillars`, `Volcano Eruption`, `Thunder Bolt`): Fighter **plants or steps back** (`lungePx: -8..0`), snaps into a skyward `spell_channel` stance, and stays grounded in silhouette while the **Stage Summon** or eruption owns arena travel, hitstop, and camera shake.

### 8.3 Declarative `combatStyle` Taxonomy (`NORMALS` & `GG_NORMALS`)

Tag each `FIGHTER_STANDEES` entry with a declarative `combatStyle` so both the 8 standard `NORMALS` (`Grasp`, `Cross`, `Assault`, `Dive`, `Spike`, `Sweep`, `Focus`, `Block`) and Guilty Gear's `GG_NORMALS` (`gg_slash`, `gg_dust`) embody each fighter's weapon, physique, and lore:

| `combatStyle` | Example Fighters | `Grasp` (`spd 7` Throw) | `Sweep` (`range [1, 3]` Low) | `Focus` (`arm 2, grd 5`) | `Block` (Defensive Guard) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`ansatsuken_karate`** | Ryu | Judo *Seoi Nage* lapel throw | Low `cr.HK` heel slide | Black-ink horse-stance palm charge | Twin-forearm cross-guard |
| **`flamboyant_kenpo`** | Ken | Flashy rolling knee-grab toss | Breakdance floor flare sweep | Coiled spinning-backfist ink charge | Angled brawler parry brace |
| **`gadget_spy`** | C. Viper | Thunder Knuckle lapel shock-toss | Low Seismic Hammer boot slide | Electrified suit-brace counter | Crossed insulated-gauntlet guard |
| **`two_hand_broadsword`** | Ax Battler | Broadsword pommel smash + shove | Low dirt-skimming broadsword reap | Planted two-handed claymore brace | Horizontal broadsword parry wall |
| **`sword_and_sorcery`** | Tyris Flare | Quick saber hilt-check & flip throw | Low lunging saber slash | Swirling ember-warded saber stance | Crisp longsword cross-deflect |
| **`dwarven_battle_axe`** | Gilius Thunderhead | Horned Viking headbutt-toss | Heavy low double-axe chop | Immovable dwarven iron-wall stance | Braced double-axe shield guard |
| **`colossal_boss_halberd`** | Death Adder | One-handed throat-lift & boss hurl | Ground-gouging Golden Axe reap | Towering boss aura shrug | Immovable Golden Axe monolith |
| **`assassin_boots`** | Cammy | Hooligan neck-scissors toss | Low crimson-boot sliding sweep | Coiled Delta Red tactical ready | Compact crossed-gauntlet guard |
| **`heavy_grappler`** | Zangief | Collar-snatch headbutt & toss | Ground-cracking clothesline sweep | Red-cyclone chest flex super-armor | Iron-curtain double-bicep block |

---

## Phased Rollout Priority & Verification Matrix

| Phase | Upgrade Scope | Impact | Effort | `reducedHitStop` / `Skip ⏭` Fallback | Key `tests/standees.test.ts` Invariants |
| :---: | :--- | :---: | :---: | :--- | :--- |
| **1** | **Live Parity Fixes + Stat/Keyword/GG Pass** (Pillar 3: `stunned` vs `guardBroken`, **C. Viper** sockets/rim/choreography, `spd/range/pow/arm/grd` pass-through, `GG_NORMALS`) | Very High | Low–Med | Disable micro-tremor & screen shake; keep crisp color/ring tells | `stunImmune` keeps `Track 2` grit (`stunned === false`); `cviper` never falls back to Ryu cyan; `spd 7` `hitstopTriggerU < spd 2`; `movementImmune` pins `feet` |
| **2** | **Art-of-Animation Kinematics** (Pillar 2: asymmetric timing curves, Sakurai hitstop, `24 ms` smear bridge, `8×10` torso torque, pre-commit hover telegraphs) | Very High | Med | Attacker & defender `0 px` hitstop jitter; skip smear flashes | `8×10` grid emits `99` verts (`Float32Array(594)`); during hitstop attacker delta is `0 px` while defender vibrates; hover events never leak opponent info |
| **3** | **Grounding, Boost Archetypes & Reveal Flares** (Pillar 6: altitude shadow/reflection, sustained Boost tells, **EX Strike** / **Critical** flares, low-life tension) | High | Low | Clamp `shadowScale` smoothly; skip twin-ghost oscillation | `shadowScale(alt)` strictly monotonic in `[0.42, 1.0]`; `reflectionAlpha(alt) === 0` at extreme hop; `idle` tension triggers at `Life <= 5` |
| **4** | **Coupled Two-Body Choreography** (Pillar 4: `hitZone` reactions, engine `repositioned` 3-beat throws, engine `wallSlammed` corner slams) | Very High | Med | Keep squash/stretch & wall crack; skip tumble spin & extra hitstop | Every `hitZone` produces distinct knot/spring signs; `repositioned` throws arc defender (not `retreat`); `pushAway` past `0`/`8` emits `wallSlammed` |
| **5** | **`8×10` Weapon Rigidity & Zero-GC Ribbon Trails** (Pillar 5: `weaponGrip`/`weaponPommel`/`weaponTip` weighting + circular trail buffer) | High | Med–High | Reduce spark density; keep rigid blade math | Trail buffer allocates zero objects and pauses on `hitstopRemaining > 0`; Tyris rear-hand `weaponGrip` & Gilius/Death Adder two-handed shafts keep length delta `< 2%` |
| **6** | **Finishers, Multi-Franchise Systems & Animated Board Tokens** (Pillar 7: **Pop-out** Superfreeze cut-ins, `32 ms` Impact Frames, `6`-decal scars, **Cancel**/**Overdrive**/**Revert**/**Astral Heat**/**Fatality**, animated **Board Tokens**) | Very High | Med–High | `0 ms` freeze non-blocking banner; `0 ms` Impact Frame; `Skip ⏭` aborts immediately | Cut-ins mount on `#standee-stage-root` (never `#fx-overlay-root`); battle-scar buffer capped at `6`; `Skip ⏭` clears active Superfreeze/scars |
| **7** | **Breakout 4-Frame Quartet, Child Props & Painted Stage Summons** (Pillars 1 & 8: variable-aspect `<= 1024×640` frames, Verlet strips, `combatStyle`, Tyris Fire Dragon & Golden Axe summons) | Very High | High (Art + Code) | Reduce dimmer & skip shake; keep crisp painted summon & channel pose | Every frame `height <= 640`, `width <= 1024`, `anchorXRatio ∈ [0.30, 0.70]`; per-frame aspect ratio drives render width; spell summons enforce `lungePx <= 0` |

---

## Performance & Maintenance Guardrails

- **Zero-GC Inside `rAF`**: Pre-allocate all scratch objects (`_weaponGrip`, `_weaponTip`, `_rigOut`), `8×10` vertex buffers (`Float32Array(594)`), Verlet strip nodes, `TRAIL_SAMPLES = 8` circular trail buffers (`Float32Array(32)`), and the `6`-slot battle-scar decal ring buffer at mount time.
- **Exhaustive VFX Coverage**: Every new `vfx.type` emitted by Pillars 2–8 (`armor_pierced_burst`, `guard_crush_fracture`, `anchor_root_sparks`, `initiative_ring`, `corner_wall_slam`, `critical_cross_flare`, etc.) **must** have an explicit handler in `game/standee-stage.js` so the automated VFX-type exhaustiveness test in `tests/standees.test.ts` stays green.
- **VRAM & Layer Discipline**: Bound decoded WebGL2 textures to `MAX_CACHED_TEXTURES = 96` (LRU eviction) and keep all **Stage Summons**, animated **Board Tokens**, **Pop-out** Superfreeze cut-ins, and battle scars strictly inside `#standee-stage-root` (`z-index: 50`).
- **No Rules-Engine Coupling (`ADR-0006`)**: Every animation trigger remains a pure read-only consumer of `engine.lastStrikeInfo.timeline`, `EventBus` events, card metadata, and public board state. Never mutate **Arena Space**, `Life`, or Strike resolution from `standee-stage.js` or `playback.js`.
