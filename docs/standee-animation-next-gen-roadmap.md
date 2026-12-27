# Exceed Revival — Next-Gen Standee Animation Roadmap

> **Scope & Architectural Guardrails**
> This document expands the six high-leverage **Standee** animation upgrade pillars into an implementation-ready engineering reference aligned with [`GLOSSARY.md`](../GLOSSARY.md), `ADR-0006` (read-only snapshot-driven **Trigger Timeline** playback), `ADR-0007` (viewport-locked `100dvh` horizontal arena stage), and [`ADR-0023`](adr/0023-procedural-standee-vfx-and-visual-profiles.md) (VFX-free **Standees**, **VFX Escalation Law**, and declarative `visualProfile` metadata).
>
> All upgrades layer directly onto the existing runtime:
> - **Registry & Pure Kinematics**: `game/standees.js` (`FIGHTER_STANDEES`, `StandeeRigMath`, `resolveStandeeChoreography`, `getStandeeVisualProfile`)
> - **WebGL2 Stage & Procedural VFX**: `game/standee-stage.js` (`6`-float deformable `4×6` mesh, `FourKnotSpine`, Canvas2D `#fx-overlay-root`, zero-GC `rAF` loop)
> - **Timeline & Callouts**: `game/playback.js` (`StrikePlaybackController`, `HitParticleEngine`)
> - **Non-Negotiables**:
>   - `exceed_poc.html` single-bundle size budget (`478×640` VP8X alpha-WebP assets capped by `scripts/prematte-standees.mjs`).
>   - Strict crisp cuts (`blendDuration = 0`, `frameBlendAlpha = 1.0`) between **Action Frames** — zero opacity cross-fades across moving limbs.
>   - Zero baked-in energy effects in source artwork; all elemental flares follow the **VFX Escalation Law** (`innateElemental: true` + `visualIntensity` `0.45–0.55` Innate → `1.0` Exceeded).
>   - Every new impulse, tremor, spin, and screen shake honors `UXSettings.get('reducedHitStop')` and `prefers-reduced-motion: reduce`.

---

## Pillar 1 — The 4-Frame "Core Silhouette Quartet" Asset Standard

Single-pose **Standees** (`idle` + `FourKnotSpine`) handle breathing, braces, and hops cleanly (~60% of combat feel), while full 9-frame sets (like Ryu and Ken) multiply artwork generation, anatomy QA, and calibration effort. Authoring a **4-frame Core Silhouette Quartet** per fighter captures ~90% of a traditional multi-pose sheet's readability at a fraction of the asset budget.

### 1.1 Frame Specifications & Required **Standee Sockets**

Every frame is pre-matted to `478×640` (`MAX_CANVAS_HEIGHT = 640`), solid `#FFFFFF` backdrop, zero baked-in VFX/motion lines, native right-facing orientation, and calibrated with the `35%–65%` pelvis-centroid `anchorXRatio` law (preventing hip-teleportation on cuts).

| Action Frame Key | Unarmed Martial Artist Silhouette | Weapon-Wielder Silhouette (Golden Axe / Sword / Axe) | Calibration & Alignment Notes |
| :--- | :--- | :--- | :--- |
| **`idle`** | Balanced fighting stance, hands in guard, both soles planted on floor. | Weapon held at ready angle, clear silhouette separation between blade/head and torso. | Reference frame for `heightScale`, `footOffsetPct`, and `shadowWidthPct`. |
| **`coil_low`** | Deep crouched windup / chambered knee & cocked fist; compact center of mass. | Low knee bend, weapon drawn back behind shoulder/hip ready to unleash cleave or thrust. | Keep lead/rear soles aligned near `footBottomRatio` so grounded transitions stay planted. |
| **`strike_extend`** | Full horizontal punch, thrust kick, or sweeping leg extension toward right border. | Full forward arm/blade extension (cleave apex or thrust reach) with blade clearly outside torso box. | Always anchor `anchorXRatio` on the `35%–65%` pelvis band — never bounding-box center. |
| **`recoil_guard`** | Crossed forearms / tucked chin defensive brace, slight backward weight shift. | Weapon angled vertically/diagonally across chest in a braced parry or heavy knockback lean. | Used on **Track 2** (`Guard Held` grit) and **Track 1** (`Stunned` reel / `Cross` retreat). |

**Required `uvSockets` per frame**:
- **Universal**: `leadHand`, `rearHand`, `leadFoot`, `rearFoot`, `chest`, `head`
- **Weapon Fighters (add)**: `weaponTip` (blade point / outer axe crescent) and `weaponHilt` (grip anchor near `leadHand`, used by Pillar 4's rigid-weapon weighting and ribbon trails).

### 1.2 Phase & Card-Family Reuse Matrix

| Combat Phase / Card Family | Frame Sequence (`blendDuration = 0`) | Spine & Spring Companion |
| :--- | :--- | :--- |
| Neutral `idle` / `prepare` / `boost` | `idle` | Breathing oscillation, **EX/Setup** aura rings |
| `reveal` Startup Clash Freeze (`0.40s`) | `coil_low` | Downward compression `(1.12, 0.88)` + tension tremor |
| `Assault` / `before` lunge | `coil_low` → `strike_extend` | Forward shear + phase-locked `hopYPx` |
| `Cross` (`Spd 6`, `After: Retreat 3`) | `coil_low` → `strike_extend` → `recoil_guard` | Crisp poke snap, then `recoil_guard` backdash hop / vault |
| `Sweep` (`Rng 1–3`, `Spd 2`) | `coil_low` → `strike_extend` → `coil_low` → `idle` | Low `pelvis.dy = +14 px` slide with `slideReach` |
| `Spike` / Melee Specials | `coil_low` → `strike_extend` → `idle` | High forward `waist.dx` reach + socket-driven ribbon |
| `Dive` Cross-Up | `coil_low` → `strike_extend` (`stepHorizontalFlip`) | `2.5D` cosine flip at X-crossover midpoint |
| `Focus` / `Block` (`hit_defend`, `0 dmg`) | `recoil_guard` | Pinned `feet (0,0)`, gold/crimson super-armor clang |
| `Guard Held` (`dmg > 0 && !stunned`) | Holds **Track 1** frame (`coil_low`/`strike_extend`) | **Track 2** additive flinch on `waist`/`head` |
| `Stunned` / Heavy Reel (`guardBroken`) | `recoil_guard` | `26 Hz` horizontal shudder + desaturation + crumple tilt |
| `Ultra` / Signature Finisher | `coil_low` (prolonged charge) → `strike_extend` | Spotlight dimmer, zoom punch, full procedural spell VFX |

---

## Pillar 2 — Declarative Stat & Keyword Motion Modifiers

Instead of hand-authoring redundant timing and visual flags on every card, add a composable **Stat & Keyword Modifier Pass** in `resolveStandeeChoreography` that inspects the card's printed Exceed stats (`speed`, `range`, `power`, `armor`, `guard`) and effect flags (`ignoreArmor`, `ignoreGuard`, `movementImmune`, `gainAdvantage`).

### 2.1 Speed-Scaled Startup Curves (`Speed 0–7`)

Map printed `Speed` directly to anticipation length, `hitstopTriggerU`, and pre-release tension so players *feel* frame data without reading numbers:

| Speed Band | Example Cards | Anticipation Window (`hitstopTriggerU`) | Micro-Tremor (Pre-Impact) | Visual Feel |
| :--- | :--- | :---: | :--- | :--- |
| **Fast (`Speed 6–7`)** | `Grasp`, `Cross`, `Cannon Spike` | `0.06 – 0.10` (`~40–60 ms`) | None (`0 px`) | Instant snap-to-active, crisp white rim pop on contact frame, snappy recovery. |
| **Mid (`Speed 3–5`)** | `Assault`, `Dive`, `Spike`, `Broadsword Slash` | `0.14 – 0.18` (`~80–110 ms`) | Subtle (`±0.6 px`, `18 Hz`) | Balanced anticipation → clean extension → grounded follow-through. |
| **Heavy / Slow (`Speed 0–2`)** | `Sweep`, `Focus`, `Battle-Axe Cleave`, `Wrath of the Golden Axe` | `0.22 – 0.30` (`~130–200 ms`) | Coiled tremor (`±1.8 px`, `24 Hz`) + inward dust intake | Heavy weight transfer, dramatic release spring `(1.24, 0.78)`, deeper hitstop. |

### 2.2 Range & Reach Adaptation (`Range 1` vs `2–3` vs `4+`)

- **`Range 1` (Close / Point-Blank)**: Tight lunge (`clearanceRatio: 0.42–0.50`), heavy body commitment, close-quarters shock rings.
- **`Range 2–3` (Footsies / Mid-Range)**: Uncapped `slideReach` or elongated ribbon sweep calibrated to `distanceToTargetPx`, keeping contact visually honest on `1440 px`+ viewports.
- **`Range 4+` (Ranged / Zoner / Spell)**: Minimal root lunge (`12–20 px`), planted anchor stance, full projectile or ground-wave spawn anchored to the active **Standee Socket** (`leadHand` or `weaponTip`).

### 2.3 Keyword Visual & Kinematic Signatures

| Card Keyword / Property | Active Trigger Condition | Attacker / Socket Tell | Defender / Ground Response |
| :--- | :--- | :--- | :--- |
| **`Ignore Armor`** | `ignoreArmor === true` or Death Adder `R1` Special/Ultra | Crimson-amber piercing glint diamond welded to active `Standee Socket` (`weaponTip` / `leadHand` / `leadFoot`) during startup. | If defender actually had `effectiveArmor > 0`, shatter a golden hexagonal shield ring into outward flying shards (`armor_pierced_burst`). |
| **`Ignore Guard`** | `ignoreGuard === true` (`Spike`, `Earthshaker`, `Dragon's Breath`, `Wrath of the Golden Axe`) | Deep violet-crimson crescent distortion ring framing the strike apex. | Cracking glass/barrier fracture rings radiate around the defender before **Stun** triggers. |
| **`Cannot be Pushed or Pulled`** | `movementImmune === true` (`Focus`, `Battle-Axe Cleave`, `Iron March`) | Stone/iron anchor wedges lock around `leadFoot` & `rearFoot` **Standee Sockets**; `feet` knot strictly pinned (`dx = 0, dy = 0`). | Incoming `Push`/`Pull` attempts clamp horizontal knockback to `0 px` and emit metallic anchor sparks instead of skid dust. |
| **`Advantage` Granted** | `gainAdvantage === true` (`Assault`, `Amazon Saber`, `Tyrant's Choke Slam`) | At `cleanup`, emit a crisp golden **Initiative Ring** pulse under the winner's `.standee-ground-ring` and hold a slight forward ready lean (`waist.dx = +6 px`) instead of relaxing straight to neutral `idle`. | Opponent yields visual priority with a brief step-settle and softer rim brightness. |

---

## Pillar 3 — Coupled Two-Body Choreography (Attacker + Defender Interaction)

Today `hit_attack` and `hit_defend` evaluate mostly independently. Coupling attacker attack geometry with defender reaction physics makes impacts feel like genuine two-character fighting-game exchanges.

### 3.1 Hit-Zone Directional Reactions (`hitZone`)

Tag every attack choreography with `hitZone: 'low' | 'mid' | 'overhead' | 'uppercut' | 'projectile'`. Pass `hitZone` into the defender's `resolveStandeeChoreography(..., 'hit_defend', { hitZone })` call in `standee-stage.js` so reactions match where the blow landed:

| `hitZone` | Example Moves | Defender `FourKnotSpine` Impulse | Defender `springPreset` / `hopYPx` | Visual Storytelling |
| :--- | :--- | :--- | :--- | :--- |
| **`low`** | `Sweep`, low axe/sword cuts | `pelvis.dx = -12 px`, `waist.dx = +8 px`, `waist.rotRad = +0.20 rad`, `head.rotRad = +0.24 rad` | Slight ankle lift (`hopYPx = -10 px`), `(1.12, 0.88)` | Classic shin-clip trip: legs kicked backward while torso pitches forward. |
| **`mid`** | `Cross`, `Spike`, `Hadoken`, `Ember Bolt` | `pelvis.dx = -8 px`, `waist.dx = -18 px`, `head.dx = -24 px`, `waist.rotRad = -0.16 rad` | Lateral recoil `(1.18, 0.85)`, `hopYPx = 0` | Gut-punch fold & crisp horizontal knockback. |
| **`overhead`** | `Assault`, `Golden Axe Overhead`, `Crushing Judgment` | `pelvis.dy = +12 px`, `waist.dy = +10 px`, `head.dy = +8 px`, `waist.rotRad = +0.08 rad` | Heavy vertical squash `(1.24, 0.76)`, `0 px` lift | Crushed straight into the stone floor; floor crack ring under defender's soles. |
| **`uppercut`** | `Shoryuken`, `Cannon Spike`, `Volcano Eruption` | `pelvis.dy = -10 px`, `waist.dx = -14 px`, `head.rotRad = -0.26 rad` | Stretch launch `(0.86, 1.18)`, `hopYPx = -26..-38 px` | Lifted airborne off the plinth during hitstop, landing with bounce squash. |
| **`projectile`** | `Hadoken`, `Metsu Hadoken`, `ga_ember_bolt`, `ga_golden_shockwave` | Sustained pushback `waist.dx = -16 px`, `head.dx = -20 px` matching projectile `dir` | Slight multi-tick shudder (`24 Hz`) | Absorbing kinetic pressure along the beam/wave trajectory. |

### 3.2 Throws & Command Grabs (3-Beat Clinch → Parabolic Toss)

For throw and grab-reposition moves (`Grasp`, `Tyrant's Choke Slam`, `Atomic Suplex`, `Wrath of the Golden Axe`):
1. **Beat 1 — Latch (`u ∈ [0.00, 0.20]`)**: Attacker surges tightly into the defender's **Arena Space** (`clearanceRatio: 0.32`), suppressing separate melee slash beams.
2. **Beat 2 — Hitstop Clinch (`u ∈ [0.20, 0.36]`)**: Both rigs lock in opposing contact tension (`spring = (1.16, 0.86)`), shared hitstop ring pulsing between their `chest` **Standee Sockets**.
3. **Beat 3 — Parabolic Throw Arc (`Push` / `Pull` reposition)**: When the engine moves the defender `1–3` **Arena Spaces**, drive the defender along a parabolic throw arc instead of a flat horizontal slide:
   - `hopYPx(u) = -Math.sin(Math.PI * u) * Math.min(54, 22 + spacesMoved * 12)`
   - Controlled tumble pitch (`wholeRotRad = facingSign * Math.PI * 0.65 * Math.sin(Math.PI * u)` — skipped under `reducedHitStop`).
   - Landing skid bounce: `landingScaleX: 1.22, landingScaleY: 0.80` + floor dust puff on touchdown.

### 3.3 Corner Wall-Slam / Edge Pin (`Arena Space 0` or `8`)

When a `Push` effect fires against a defender who is already pinned at an arena edge (`prevPos === nextPos && (nextPos === 0 || nextPos === 8)` — critical for **Ax Battler**'s *Broadsword Reach*, **E. Honda**, and **Urien**):
- **Wall Detection**: Compare pre- and post-step **Arena Space** inside `OnStrikePhase` / `notifyBoardMove` when `moveKind === 'push'`.
- **Corner Slam Choreography**:
  - Snap defender `8–12 px` into the arena border edge, trigger a vertical **Corner Crack Flash** on the `.arena-board-frame` boundary, apply lateral compression squash (`scaleX = 0.82, scaleY = 1.20`), hold `65 ms` extra hitstop (`0 ms` under `reducedHitStop`), then rebound `10 px` back onto their **Arena Space** center with falling stone chips.
- Makes edge-pin pushes read with unmistakable fighting-game weight instead of looking like a `0 px` no-op.

---

## Pillar 4 — Weapon Sub-Mesh Rigidity & Socket-Driven Ribbon Trails

In a uniform `4×6` deformable mesh, large `waist`/`head` rotations slightly curve rigid steel blades and axe shafts like rubber. Additionally, fixed elliptical slash VFX (`ga_weapon_slash`) cannot perfectly match every jump, crouch, or `horizontal_flare` spin.

### 4.1 Stiff-Weapon UV Weighting

Extend optional weapon metadata on `FIGHTER_STANDEES` frames (`weaponRig: { pivotSocket: 'leadHand', tipSocket: 'weaponTip', radiusUv: 0.24 }`):
- For each grid vertex `(uCoord, h)` in `StandeeRigMath.computeDeformedMeshVertex`, compute proximity weight `wWeapon` inside the UV segment/quadrant extending from `pivotSocket` past `tipSocket`.
- Blend between:
  - Soft `FourKnotSpine` deformation (`1 - wWeapon`) for organic torso, hair, cloak, and limbs.
  - Pure rigid-body rotation + translation anchored to the deformed `pivotSocket` (`wWeapon`) for steel broadswords, longswords, and battle-axes.
- **Result**: Blades and axe handles stay razor-straight through heavy lunges, overheads, and `horizontal_flare` spins while shoulders and torsos still squash and flex naturally.
- **Zero-GC Guard**: Keep all intermediate vectors in pre-allocated module scratch objects (`_weaponPivot`, `_weaponTip`, `_rigOut`).

### 4.2 Zero-GC **Standee Socket** Trail Ring Buffer

Replace fixed-ellipse slash estimates with a live motion ribbon driven directly by deformed **Standee Socket** history:
- Allocate a fixed-size circular buffer per active fighter (`TRAIL_SAMPLES = 8`, pre-allocated `Float32Array(TRAIL_SAMPLES * 4)` storing `[hiltX, hiltY, tipX, tipY]`):
  - Zero heap allocations per frame.
- While a fighter's active attack has `weaponTrail: true` (e.g., `ga_weapon_slash`, sword/axe Specials & Ultras):
  1. Push deformed `(weaponHilt || leadHand)` and `weaponTip` world coordinates every animation frame (`dt > 0`, paused cleanly when `hitstopRemaining > 0`).
  2. Tessellate a tapered quad strip connecting consecutive `[hilt, tip]` samples:
     - **Tail (`oldest`)**: narrow width, `alpha = 0.0`, colored by `visualProfile.primary`.
     - **Leading Edge (`newest`)**: full blade width, `alpha = 0.92 * visualIntensity`, crisp inner edge in `visualProfile.secondary` / `#ffffff`.
  3. Spawn sparse spark flecks along the newest `tip` tangent scaled by `visualIntensity`.
- Automatically traces every hop, overhead arc, low sweep, and `360°` spin with zero hand-tuned ellipse angles.

---

## Pillar 5 — Arena-Reactive Stage Grounding & Live Combat-State Tells

### 5.1 Altitude-Coupled Shadow & Planar Reflection

On a flat horizontal 2D duel lane, high jumps (`Dive`, `Shoryuken`, Tyris back-vault, Death Adder `Crushing Judgment`) read far better when the floor reacts continuously to altitude `alt = Math.max(0, -hopYPx)`:

$$\text{shadowScale}(alt) = \text{clamp}\left(1 - \frac{alt}{190}, \; 0.42, \; 1.0\right)$$
$$\text{shadowAlpha}(alt) = \text{clamp}\left(1 - \frac{alt}{150}, \; 0.28, \; 1.0\right)$$
$$\text{reflectionAlpha}(alt) = 0.20 \cdot \text{clamp}\left(1 - \frac{alt}{110}, \; 0.0, \; 1.0\right)$$

- Apply `shadowScale` / `shadowAlpha` to `.standee-shadow` (or canvas plinth shadow) and `reflectionAlpha` to WebGL2 Pass 1A planar reflections.
- Keep `feet` pinned cleanly at `alt = 0` so grounded fighters retain full contact crispness.

### 5.2 Sustained / Setup Boost Readability vs. One-Shot Boosts

Currently all active Boosts show generic orbiting rings (`boostCount > 0`). Differentiate **one-shot `+POW/+SPD` Boosts** from **Sustained / Brewing Setup Boosts** (critical for **Tyris Flare**'s *Dragon Kindle*):
- **One-Shot Boost**: Crisp upward burst ring at play time (`boost_install`), leaving a subtle colored halo.
- **Sustained / Continuous Boost**: Render a distinct low-noise persistent visual keyed by card archetype anchored around the fighter:
  - *Defensive Ward* (`Flame Ward`): slow rotating ember/shield diamond sigil beside torso.
  - *Brewing / Charge* (`Magic Potion`): softly bobbing blue-gold vial mote rising toward `head` socket.
  - *Weapon Buff* (`Amazon Saber`): subtle warm glint pulsing along the `weaponTip` socket.
- Players immediately distinguish *setup engine active* from *temporary turn buff* without squinting at small card pills.

### 5.3 **`EX Strike`** & **`Critical`** Pre-Hit Escalation

- **`EX Strike` (2 matching cards)**: During the `0.40s` `reveal` clash freeze, spawn a brief **twin-silhouette split-and-merge** (`±18 px` horizontal twin ghosts tinted with `visualProfile.primary` converging back onto the fighter right as `hit` launches), echoing *Street Fighter III / IV* EX shadows.
- **`Critical` (`1 Gauge`)**: Snap a sharp 4-point gold/white **cross-flare** onto the attacker's active **Standee Socket** (`leadHand` / `leadFoot` / `weaponTip`) right as contact hitstop engages (`hitstopTriggerU`), visually confirming why the `Critical:` bonus fired.

### 5.4 Low-Life & **`Public-State Lethal`** Kinematic Tension

Purely procedural `FourKnotSpine` modulation requiring zero extra assets:
- When a fighter drops to **`Life <= 5`**, scale neutral `idle` breathing amplitude by `1.35×`, slow frequency by `0.85×`, and add a subtle `+3 px` forward fatigue lean (`waist.dx`) with a gentle rhythmic shoulder droop.
- Disabled automatically during active attack poses and `reducedHitStop` mode so readability of Strike frames is never compromised.

---

## Pillar 6 — Lore, Weapon Taxonomy & Painted Summon Entities

Smooth kinematics and readable hitboxes make combat feel responsive, but **lore, weapon, and summon fidelity** make each fighter unmistakably *themselves* rather than nine characters sharing one rig.

### 6.1 Painted Summon & Prop Entities (Distinct from Fighter **Standees**)

Drawing iconic summons out of flat Canvas2D polygons (such as the current vector dragon head/wing in `ga_dragons_breath` inside `game/standee-stage.js`) clashes visually next to richly painted **Standees**. The **VFX Escalation Law** (`ADR-0023`) forbids baking fire or glow into a fighter's body frame — it does **not** forbid spawning independent, painted alpha-WebP **Summon Entities** (`public/assets/standees/summons/*.webp`, `~30–45 KB`, `blendDuration = 0`, zero baked fire trails) on `#fx-overlay-root`.

**Reusable `SummonEntity` Schema**:
```js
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
- **Why Separate Cutouts Scale Cleanly**: Keep the summon asset itself VFX-free (clean painted anatomy, armor, or ceramic prop), then stream procedural flames, lightning, or dust directly from its calibrated `mouth` / `strikeOrigin` **Standee Socket** so beams dynamically track the defender's **Arena Space** and facing direction.
- **High-Value Roster Applications**:
  - ***Golden Axe***:
    - **Tyris Flare (`Dragon's Breath`)**: **Great Fire Dragon** (`sky_descent`) descending above the upper lane, roaring during a brief hitstop dimmer (`0.70`), and blasting a procedural inferno torrent from its `mouth` socket straight onto the defender.
    - **Ax Battler (`Chicken Leg Bizarrian`) & Tyris (`Red Dragon Mount`)**: Brief `mount_rush` cutout sweep carrying the attack silhouette across the lane instead of a generic hop + sword arc.
    - **Tyris (`Magic Potion`)**: Iconic **Blue Ceramic Magic Potion** vial cracking open in a blue-gold mana surge instead of plain waist ellipses.
    - **Gilius Thunderhead (`Thunderhead's Wrath`)**: Storm-forged **Thundercloud Anvil / Sky Hammer** looming behind the bolt column.
    - **Death Adder (`Wrath of the Golden Axe`)**: Colossal spectral **Phantom Golden Axe** execution blade cleaving down over the arena.
  - **Broader Roster**: Zato-1's **Eddie**, Rachel Alucard's **George XIII**, Kenshi's **Ancestral Spirit Swordsman**, Ramlethal's **Lucifero** greatswords, and Scorpion's **Hellfire Skull / Spear**.

### 6.2 Caster vs. Striker Role Split ("Summoner Stance")

Not every attack should lunge forward toward the opponent:
- **Melee / Weapon Strikes** (`Broadsword Slash`, `Amazon Saber`, `Battle-Axe Cleave`): Fighter surges forward (`lungePx > 0` / `slideReach`), weapon leads, body absorbs the contact hitstop.
- **Spell Summons & Sky Calls** (`Dragon's Breath`, `Fire Pillars`, `Volcano Eruption`, `Thunder Bolt`): Fighter **plants or steps back** (`lungePx: -8..0`), snaps into a skyward `spell_channel` stance (sword/axe raised to the heavens, rim-light flaring), and stays grounded in silhouette while the **Summon Entity** or eruption owns arena travel, hitstop, and camera shake.

### 6.3 Declarative `combatStyle` Taxonomy on Shared `NORMALS`

Add a declarative `combatStyle` tag to each `FIGHTER_STANDEES` entry so even the 8 shared `NORMALS` (`Grasp`, `Cross`, `Assault`, `Dive`, `Spike`, `Sweep`, `Focus`, `Block`) automatically embody each fighter's weapon, physique, and lore without borrowing another character's body language:

| `combatStyle` | Example Fighters | `Grasp` (`Spd 7` Throw) | `Sweep` (`Rng 1–3` Low) | `Focus` (`Arm 2, Grd 5`) | `Block` (Defensive Guard) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`ansatsuken_karate`** | Ryu | Classic judo *Seoi Nage* lapel throw | Low `cr.HK` heel slide | Black-ink horse-stance palm charge | Twin-forearm Ansatsuken cross-guard |
| **`flamboyant_kenpo`** | Ken | Flashy rolling knee-grab toss | Breakdance floor flare sweep | Coiled spinning-backfist ink charge | Angled brawler parry brace |
| **`two_hand_broadsword`** | Ax Battler | Broadsword pommel smash + boot shove | Low dirt-skimming broadsword reap | Planted two-handed claymore brace | Horizontal broadsword parry wall |
| **`sword_and_sorcery`** | Tyris Flare | Quick saber hilt-check & flip throw | Low lunging saber slash | Swirling ember-warded saber stance | Crisp longsword cross-deflect |
| **`dwarven_battle_axe`** | Gilius Thunderhead | Horned Viking helmet headbutt-toss | Heavy low double-axe chop | Immovable dwarven iron-wall stance | Braced double-axe shield guard |
| **`colossal_boss_halberd`** | Death Adder | One-handed throat-lift & boss hurl | Ground-gouging Golden Axe reap | Towering boss aura shrug | Immovable Golden Axe monolith |
| **`assassin_boots`** | Cammy | Hooligan neck-scissors toss | Low crimson-boot sliding sweep | Coiled Delta Red tactical ready | Compact crossed-gauntlet guard |
| **`heavy_grappler`** | Zangief | Collar-snatch headbutt & toss | Ground-cracking clothesline sweep | Red-cyclone chest flex super-armor | Iron-curtain double-bicep block |

---

## Phased Rollout Priority & Verification Matrix

| Phase | Upgrade Scope | Impact | Effort | `reducedHitStop` Fallback | Key `tests/standees.test.ts` Invariants |
| :---: | :--- | :---: | :---: | :--- | :--- |
| **1** | **Stat & Keyword Modifiers** (Pillar 2: `Speed` startup curves, `Ignore Armor`/`Guard`, `Movement Immunity`, `Advantage` ring) | Very High | Low–Med | Disable micro-tremor & screen shake; keep crisp color/ring tells | `Speed 7` `hitstopTriggerU < Speed 2`; `movementImmune` pins `feet` with `0 px` knockback; keyword VFX types handled in `standee-stage.js` |
| **2** | **Altitude-Coupled Shadows/Reflections & Low-Life Tension** (Pillar 5.1, 5.4) + **`EX`/`Critical` Reveal Flares** (5.3) | High | Low | Clamp `shadowScale` smoothly; skip twin-ghost split oscillation | `shadowScale(alt)` strictly monotonic within `[0.42, 1.0]`; `reflectionAlpha(alt) === 0` at extreme hop; `idle` tension activates at `life <= 5` |
| **3** | **Coupled Two-Body Choreography** (Pillar 3: `hitZone` reactions, 3-beat throws, Corner Wall-Slam at `0`/`8`) | Very High | Med | Keep vertical squash/stretch & wall crack; skip throw tumble spin & extra hitstop | Every `hitZone` yields distinct defender knot/spring signs; edge-clamped `Push` at Space `0` or `8` triggers `corner_wall_slam` |
| **4** | **Socket Ribbon Trails & Stiff-Weapon Weighting** (Pillar 4) | High | Med–High | Reduce `TRAIL_SAMPLES` alpha/spark count; keep rigid blade math | Circular trail buffer performs zero allocations and pauses on `hitstopRemaining > 0`; blade length delta `< 2%` under spine bend |
| **5** | **4-Frame Core Silhouette Quartet Rollout** (Pillar 1: Golden Axe & future Standees) | Very High | High (Art) | N/A (asset standard) | Every Action Frame `478×640` VP8X alpha, `anchorXRatio ∈ [0.30, 0.70]`, required `uvSockets` present (`weaponTip` + `weaponHilt` for weapon wielders) |
| **6** | **Lore, `combatStyle` Taxonomy & Painted Summon Entities** (Pillar 6: Summoner Stance, Tyris Great Fire Dragon, Bizarrians, Magic Potion) | Very High | Med–High (Code + Art) | Reduce dimmer strength & skip extra shake; keep crisp painted summon & channel pose | Spell-summon choreographies enforce `lungePx <= 0`; every fighter declares a valid `combatStyle`; every `SummonEntity` asset is alpha-WebP with required `uvSockets` |

---

## Performance & Maintenance Guardrails

- **Zero-GC Inside `rAF`**: Pre-allocate all scratch objects (`_weaponPivot`, `_weaponTip`, `_rigOut`) and circular trail buffers (`Float32Array`) at mount time.
- **Exhaustive VFX Coverage**: Any new `vfx.type` emitted by Pillars 2–5 (`armor_pierced_burst`, `guard_crush_fracture`, `anchor_root_sparks`, `initiative_ring`, `corner_wall_slam`, `critical_cross_flare`, etc.) **must** have an explicit handler in `game/standee-stage.js` so the automated VFX-type exhaustiveness test in `tests/standees.test.ts` stays green.
- **No Rules-Engine Coupling (`ADR-0006`)**: Every animation trigger remains a pure read-only consumer of `engine.lastStrikeInfo.timeline`, card metadata, and public board state. Never mutate **Arena Space**, `Life`, or Strike resolution from `standee-stage.js` or `playback.js`.
