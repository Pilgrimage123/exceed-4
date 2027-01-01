# Standee Animation Creation Experience — Pitfalls, Lessons Learned & What to Avoid Next Time

This document captures the complete engineering retrospective from designing, building, debugging, and visually verifying the **60 FPS WebGL2 Deformable Standee Animation & Fighting-Game VFX Engine** (`game/standees.js`, `game/standee-stage.js`, `game/playback.js`, `tests/standees.test.ts`) for **Ryu** and **Ken** in *Exceed Revival*.

---

## 1. Executive Summary: From Rigid Board Tokens to a 60 FPS Fighting Stage

Turning static full-body standee illustrations (`ryu_standee.jpg`, `ken_standee.jpg`, `image_9b961de0.png`) inside a turn-based tabletop card game into an expressive, 60 FPS arcade fighting experience (*Street Fighter*, *Guilty Gear*, *Dragon Ball FighterZ*) required solving a fundamental tension:
- **Board-Game Truth**: Positions are discrete integers (`Arena Spaces 0..8`), card effects resolve deterministically via a generator (`*resolveStrikeSteps`), and `paint()` (`game/render.js`) replaces the entire `#app` DOM subtree on every state change.
- **Fighting-Game Feel**: Attacks across variable ranges (`Range 1–3`) must make physical contact, `Before:` movements must flow seamlessly into `Hit:` impacts, `Armor` vs. `Guard` vs. `Stun` must read in a split second, and **Exceed Mode** must transform a fighter's presence for the rest of the match without turning their artwork into an unreadable particle blob.

---

## 2. The 10 Major Pitfalls We Hit (And How We Fixed Them)

### Pitfall 1: Persistent Canvases Wiped Mid-Animation by `#app.innerHTML` Repaints
- **What Happened**: In `game/render.js`, `paint()` rebuilds `#app.innerHTML` from scratch on every action, mode transition, and Strike step. Any `<canvas>`, WebGL context, or CSS `@keyframes` state living inside `boardHTML()` is destroyed the instant the player clicks a button or the Strike timeline advances.
- **What We Learned to Do**:
  - Mount the WebGL2 deformable mesh canvas and foreground VFX canvas in a permanent sibling container (`#standee-stage-root` at `z-index: 50`) **outside `#app`**.
  - Keep `.token.has-standee[data-pid][data-char][data-facing]` inside `boardHTML()` as invisible layout/accessibility beacons (`opacity: 0` when WebGL2 takes over) and sync WebGL2 world coordinates via `getBoundingClientRect()` on the `.cell[data-space]` and `.standee-anchor` elements.
- **What to Avoid Next Time**:
  - Never put stateful animation loops, WebGL contexts, or multi-step CSS transitions inside a wholesale-repaint DOM tree (`#app`), and never delete the DOM token markers that accessibility snapshots, `HitParticleEngine`, and headless tests query.

### Pitfall 2: White-Matte Flood-Fill Eating White Garments & Leaving Halos on Elemental Auras
- **What Happened**: Naive brightness thresholding (`R, G, B > 240`) either erodes bright clothing touching the frame or leaves harsh white/gray halos around semi-transparent elemental effects (Ryu's cyan ki swirls and Ken's orange-red fire ribbons blended against a white studio backdrop).
- **What We Learned to Do**:
  - Implement a 3-stage pure RGBA matting kernel (`matteStandeeRgba` in `game/standees.js`):
    1. **4-Connected Border Flood-Fill** on neutral bright pixels (`minRGB >= 232`, `maxRGB - minRGB <= 14`) so enclosed off-white fabric (Ryu's karate gi) is never touched.
    2. **Enclosed Pure-Neutral Hole Clearing** (`holeMinSize >= 16`, `holeAvgMin >= 247`, `holeAvgSat <= 6`) to clear trapped backdrop pockets between limbs and torso.
    3. **4-Pixel Distance-Band Color Unpremultiplication (`bgRef = 252`)** along the alpha boundary to strip white backdrop spill from cyan ki and orange fire fringes while keeping the saturated elemental colors vibrant.
- **What to Avoid Next Time**:
  - Never couple pixel-matting math to browser `CanvasRenderingContext2D` APIs—keep the RGBA buffer kernel pure (`Uint8ClampedArray`) so `node:test` can verify gi preservation and aura decontamination in milliseconds without launching a browser.

### Pitfall 3: Horizontal Hip-Teleportation from Bounding-Box Centering
- **What Happened**: Anchoring a standee's horizontal center at the full image bounding-box midpoint `(minX + maxX) / 2` shifts the fighter's pelvis horizontally by `10–20 px` whenever an extended lead arm, kick, or aura plume extends asymmetrically to one side. When the standee flips facing (`scaleX`), the character visibly teleports sideways off their Arena Space plinth.
- **What We Learned to Do**:
  - Compute `anchorXRatio` exclusively from the opaque pixel centroid inside the **`35%..65%` vertical pelvis/torso band** (`calibrateStandeeRgba`), locking the fighter's center of mass over `.standee-ground-ring` regardless of arm extension or facing direction.
- **What to Avoid Next Time**:
  - Never use full-frame width midpoint `0.5` as a character's pivot when arms, weapons, or elemental ribbons extend past the torso silhouette.

### Pitfall 4: Opacity Cross-Dissolves ("Two Heads / Four Legs") & `0 / 0 = NaN` During Hitstop
- **What Happened**: Attempting to smooth pose changes with opacity cross-fades (`blendDuration > 0`) produces double-exposure limb ghosting. Worse, evaluating `elapsed / blendDuration` when `blendDuration === 0` during a `dt === 0` hitstop freeze produces `0 / 0 = NaN`, corrupting the WebGL vertex buffer and making the standee disappear for a frame.
- **What We Learned to Do**:
  - Enforce **Strict Crisp Cuts (`blendDuration = 0`, `frameBlendAlpha = 1.0`)** with an explicit `if (blendDuration <= 0) return 1.0;` guard before division (`StandeeRigMath.computeFrameTransitionState`).
  - Generate all `60 FPS` fluidity from the **`4×6` WebGL2 Deformable Mesh**, **4-Knot Hermite Spine (`feet`, `pelvis`, `waist`, `head`)**, and **2-sub-step Symplectic Euler squash-and-stretch spring** (paused cleanly whenever `hitstopRemaining > 0`).
- **What to Avoid Next Time**:
  - Never unpin the `feet` knot (`h = 0.00`) during grounded idle, windup, or guard brace poses—sliding feet ruin the grounded tabletop standee illusion.

### Pitfall 5: Punching Empty Air on Variable-Range Moves (`Range 1–3`) & Stiff Whiffs
- **What Happened**: In Exceed, a card like `Sweep` (`Range 1–3`) or `Spike` (`Range 2–3`) can hit from 1, 2, or 3 spaces away. A fixed `+30 px` lunge makes contact at `Range 1` but punches empty air at `Range 3`. Conversely, playing a full attack follow-through when a move misses (`Out of Range`) looks disconnected from the board outcome.
- **What We Learned to Do**:
  - **Dynamic "Lunge-and-Return" Root Motion (`computeDynamicLungeOffset`)**: Measure the exact pixel distance between the attacker's space and the target space (`distanceToTargetPx`) at the start of the Strike, surge `55%–82%` of that distance during Startup/Active frames, add **IK Target Snapping (`computeIkReachPx`)** on the upper spine, and project **Range-Stretching Weapon/Ki Smear Trails** (`sweep_low_arc`, `armor_pierce_lance`, `overhead_drop_arc`) all the way to the target space before returning to the authoritative grid space during Recovery.
  - **Universal 3-Clip (`Startup -> Active -> Recovery`) Whiff Blending (`computeClipEnvelope`)**: If a Strike misses (`whiffed: true`), cancel the `Active` clip at `38%` and blend directly into a shared off-balance **"Whiff Recovery"** stumble (`waist.rotRad = +0.16 rad`, `14 Hz` recovery wobble).
- **What to Avoid Next Time**:
  - Never author separate custom whiff animations for every card, and never mutate engine board positions to fake visual reach.

### Pitfall 6: Accidental Facing Flips on Backdash Retreats (`Cross — After: Retreat 3`)
- **What Happened**: Early movement logic triggered a horizontal turnaround whenever a fighter moved away from the opponent (`vx` opposite to `facingSign`), causing Ryu and Ken to turn their backs to the opponent when retreating with `Cross` (`After: Retreat 3`).
- **What We Learned to Do**:
  - Gate facing changes strictly on a swap in relative board ordering: `(prevMyPos < prevOppPos) !== (nextMyPos < nextOppPos)`.
  - Trigger the **`2.5D` Paper-Mario Cosine Flip (`stepHorizontalFlip`)** at the **exact X-crossover midpoint** during cross-up moves (`Dive — Before: Advance 3`), clamping `|scaleX| >= 0.04` and keeping `hopYPx <= 0` so the standee arcs cleanly above the floor pad.
  - Express character identity through backdash kinematics without flipping facing: Ryu executes a **low `10 px` disciplined karate hop** with high guard, while Ken executes a **flashy `-2π` tucked back-somersault (`34 px` arc)** around his pelvis centroid (`h = 0.38`).
- **What to Avoid Next Time**:
  - Never tie character facing direction to velocity sign (`Math.sign(vx)`); in fighting games, fighters always face their opponent regardless of whether they are advancing or backdashing.

### Pitfall 7: Unreadable Speed Clashes & Indistinguishable `Armor` vs. `Guard` vs. `Stun`
- **What Happened**: When the faster Strike activated immediately at `t = 0`, players couldn't tell what the slower fighter had attempted. Furthermore, playing the same generic flinch for `0-damage Armor tank`, `Guard held (not stunned)`, and `Stunned` hid Exceed's most important tactical distinction: whether the defender survives to counter-attack.
- **What We Learned to Do**:
  - **Startup Clash Freeze (`0.40s` `reveal` step)**: Simultaneously coil both fighters into their startup poses with a `"VS"` clash spark between them and a Startup Aura Flare before the faster attack launches.
  - **3-Way Defensive Choreography (`resolveStandeeChoreography('hit_defend')`)**:
    1. **Armor (`damage <= 0`)**: Golden/metallic flash (`#ffd166`) + hexagonal clang ring + `0 px` knockback (`guard_brace`).
    2. **Guard Held (`damage > 0 && !stunned`) — "Super Armor" Grit**: Run the hit-flinch on **Track 2 (Additive Flinch)** while **Track 1 holds the defender's attack windup pose**, visually proving they absorbed the hit and are still coiled to strike back.
    3. **Stunned (`stunned === true`)**: Heavy hitstop (`0.18s–0.22s`) with `38 Hz` `±5 px` horizontal root shudder, camera zoom punch, desaturation, and full Track 1 abort into `heavy_crumple_reel`.
- **What to Avoid Next Time**:
  - Never overwrite a non-stunned defender's Track 1 startup pose when they take non-stunning damage; use multi-track additive layering (`Track 2`) so the counter-attack transition feels continuous.

### Pitfall 8: Full-Body Tint Mud vs. WebGL2 Fresnel Rim Lighting (The Silhouette Saver)
- **What Happened**: Indicating **Exceed Mode** by tinting the whole sprite (`u_tintAmount > 0`) or covering the torso in opaque smoke washes out facial expressions, gi folds, and limb silhouettes during fast combat.
- **What We Learned to Do**:
  - Keep interior artwork `100%` unmuddied (`u_tintAmount = 0`) and implement a **WebGL2 Fresnel Rim-Light Fragment Shader (`u_rimColor`, `u_rimStrength`)** using a 4-tap neighbor-alpha gradient (`edge = a * (1.0 - minNeighborAlpha)`).
  - Layer character-specific silhouette-hugging VFX behind/around the crisp rim-lit fighter:
    - **Ryu (Focused & Electric)**: Tight white-and-cobalt (`#e0f2fe` / `#38bdf8`) vertical Ki plumes synced to his `1.55 Hz` breathing, sporadic **Denjin lightning arcs** snapping between his fists and shoulders, and levitating courtyard stone pebbles.
    - **Ken (Wild & Fiery)**: Wider crimson-and-gold (`#ff4d2e` / `#fbbf24`) dancing flame plumes, an ignited lead-fist flame cluster, and drifting hot cinders trailing behind his feet on every dash or backflip.
    - **Cammy (High-Velocity Delta Red & Iconic Red Boots)**: Emerald-and-cyan (`#10b981` / `#6ee7b7`) helical spiral wind ribbons + glowing **crimson-red kinetic boot halos (`#ff2a4b`)** welded to her iconic calf-high red combat boots (`leadBoot`/`rearBoot` UV sockets).
    - **Zangief (Colossal Red Cyclone & Super-Armor)**: Swirling crimson-and-gold (`#ef4444` / `#fde047`) cyclone bands around his `heightScale = 1.24` torso, ignited gold wrestling bracer flares, bright `#ff2a2a` red super-armor flashes on Track 2 additive grit, and heavy stone chunks lifting off the floor around his boots.
- **What to Avoid Next Time**:
  - Never use full-sprite color washes for persistent power-up states; rim lighting preserves 100% of interior line art while reading unmistakably at a glance.

### Pitfall 9: World-Space VFX Socket Drift on a Deformable Mesh
- **What Happened**: Calculating VFX emitter sockets (`leadFist`, `leadShoulder`, `leadBoot`, `rearBoot`) with undeformed world-space offsets (`fx + facingSign * width * 0.27`, `fy - height * 0.65`) placed Ken's ignited fist flame in the empty air below his raised glove—and caused fist or boot VFX to detach whenever the 4-Knot Spine crouched (`exceed_idle`), leaned (`Sweep` / `Razor's Edge Slicer`), or backflipped (`Cross`).
- **What We Learned to Do**:
  - Author all anatomical VFX sockets in **normalized texture UV space `(uCoord, hCoord)`** measured directly from the source artwork:
    - `ryu_standee.jpg`: lead glove `(0.88, 0.78)`, rear glove `(0.43, 0.65)`, shoulders `(0.58, 0.77)` / `(0.34, 0.77)`
    - `ken_standee.jpg`: raised lead glove `(0.85, 0.81)`, rear glove `(0.29, 0.60)`, shoulders `(0.52, 0.77)` / `(0.27, 0.76)`
    - `cammy_standee.jpg`: lead gauntlet `(0.83, 0.72)`, rear gauntlet `(0.40, 0.63)`, shoulders `(0.55, 0.74)` / `(0.42, 0.74)`, **iconic red boots** `leadBoot (0.81, 0.14)` / `rearBoot (0.14, 0.14)`
    - `zangief_standee.jpg`: lead fist `(0.86, 0.49)`, rear fist `(0.30, 0.47)`, shoulders `(0.73, 0.78)` / `(0.31, 0.80)`, wrestling boots `leadBoot (0.76, 0.12)` / `rearBoot (0.21, 0.12)`
  - Evaluate every socket through the exact same **`StandeeRigMath.computeDeformedMeshVertex(uCoord, hCoord, _meshParams, _vertOut)`** pipeline used by the WebGL2 vertex buffer.
- **What to Avoid Next Time**:
  - Never approximate anatomical attachment points with static bounding-box offsets when the underlying sprite is deformed by a spine, spring, or rotation matrix.

### Pitfall 10: Cold-Start Server Dependencies, `.gitignore` Generated Artifacts & Partial Test Mocks
- **What Happened**:
  1. `server.ts` imported `express` at top level, which caused cold container starts to fail with `ERR_MODULE_NOT_FOUND` if the dev server launched while `node_modules` was still installing.
  2. `native/generated/` was listed in `.gitignore`, causing `tests/native-protocol.test.ts` (`checked-in card-dsl.json is fresh`) to fail with `ENOENT` after container resets if `export-card-dsl.mjs` hadn't just run.
  3. Pushing mock entries like `{ name: 'Focus' }` into `player.boostsInPlay` during browser visual tests crashed `render.js` because `render.js` expects `{ card: { uid, name, boost }, label }`.
- **What We Learned to Do**:
  - Use Node's built-in `node:http` in `server.ts` and `"dev": "node server.ts"` (Node 22 native TypeScript) so the dev server starts in `<100 ms` with zero external runtime dependencies.
  - Auto-run `ensureCardDslExport()` inside `scripts/build-game.mjs` and keep `native/generated/card-dsl.json` tracked in git.
  - When mocking engine state in Playwright `eval` snippets, match the exact object schema (`{ card: { uid, name, boost }, label }`) and access players via `G.engine.P('p1')` / `G.engine.P('p2')`.

### Pitfall 11: Baked-In Fighting Game VFX Energy in Standee Artwork vs. Universal Procedural Exceed-Only VFX Law
- **What Happened**: Early standee illustrations had painted fire swirls, cyan ki spheres, or motion arcs baked directly into the 2D character JPEG/PNG. That created four compounding problems:
  1. **Mesh Distortion**: When the `4×6` WebGL2 mesh bent or squashed, baked-in energy arcs warped like rubber attached to the fighter's limbs.
  2. **Frozen Energy at Rest**: A fighter standing in neutral `Idle` had frozen mid-air flames or ki ribbons stuck to their silhouette.
  3. **Matting Fringe Artifacts**: Semi-transparent painted glow blended into the `#FFFFFF` backdrop required aggressive fringe decontamination and widened the silhouette bounding box.
  4. **Lost Exceed Progression**: When un-Exceeded characters already had glowing hands and fire in their base sprite, transforming into **Exceed Mode** lacked visual contrast, and basic Normal cards (`Sweep`, `Cross`) looked like magical Supers even in Normal state.
- **What We Learned to Do (`vfxPolicy: 'procedural_exceed_only'`)**:
  - **Universal Standee Artwork Law**: Every standee and animation keyframe (`idle`, `sweep_windup`, `sweep_active`, `cross_strike`, `cross_retreat`, etc.) across **all fighters** (`ryu`, `ken`, `cviper`, `cammy`, `zangief`, and all future additions) must contain **zero baked-in fighting-game VFX/energy**—100% pure character anatomy, facial expression, and attire on a solid `#FFFFFF` backdrop.
  - **State-Gated Procedural VFX**:
    - In **Normal State (`exceeded === false`)**, suppress ambient Fresnel rim glow and Startup Clash `auraFlare`, and render **grounded physical martial-arts effects** on Normal attacks (`physical_sweep_dust` stone dust & pebble skids on `Sweep`; `physical_cross_snap` translucent air-pressure shock rings on `Cross`).
    - In **Exceeded State (`exceeded === true`)**, procedurally ignite the fighter with WebGL2 Fresnel Rim Lighting, persistent elemental plumes, and full elemental Strike VFX welded to per-frame calibrated UV sockets (`ryu_ashi_barai_ki_sweep`, `ken_flare_fire_sweep`, `ryu_denjin_cross_lance`, `ken_crimson_cross_whip`, `ryu_backdash_ki_wake`, `ken_backflip_fire_wheel`).
- **What to Avoid Next Time**:
  - Never prompt or accept character standee artwork with fire, lightning, ki blasts, glowing eyes/hands, or painted swoosh trails baked into the image. Always generate pure anatomical keyframes first and layer procedural VFX at runtime gated by `exceeded` (or explicit elemental Special/Ultra card IDs).

### Pitfall 12: Single-Pose Mesh Tilts vs. Multi-Frame Crisp-Cut `Sweep` & `Cross` (And Grounded Y-Axis Flare Spin vs. XY Cartwheel)
- **What Happened**:
  1. Deforming a single upright `idle` standee via the 4-Knot Spine can express breathing, guard braces, and uppercuts, but cannot turn an upright standing karate stance into a floor-skimming `cr.HK` sweep kick (`Sweep`) or a full-extension horizontal counter-punch (`Cross`) + tucked airborne back-somersault (`After: Retreat 3`).
  2. Applying an XY-plane 2D rotation (`wholeSpinRad = +2π` around the pelvis) to Ken's grounded `Sweep` caused his extended legs and head to cartwheel vertically beneath the stone arena floor.
- **What We Learned to Do**:
  - **Multi-Frame Paradigm 2 Crisp-Cut Sequences (`frameSequence` + `StandeeRigMath.resolveActiveFrameKey`)**: Register dedicated VFX-free keyframes per fighter (`idle`, `sweep_windup`, `sweep_active`, `cross_strike`, `cross_retreat`), calibrate each frame independently via `calibrateStandeeRgba` (`35%..65%` pelvis centroid + sole-locked `footBottomRatio`), and switch textures with strict `blendDuration = 0` crisp cuts while the 4-Knot Spine and symplectic spring provide `60 FPS` sub-frame follow-through.
  - **Per-Frame Calibrated `uvSockets`**: Store per-frame `uvSockets` (`leadFist`, `rearFist`, `leadBoot`, `rearBoot`, `leadShoulder`, `rearShoulder`) on each frame definition so `renderVfxLayer` welds foot sweeps to `sweep_active.uvSockets.leadBoot` (`(0.88..0.90, 0.14..0.16)`) and counter-punches to `cross_strike.uvSockets.leadFist` (`(0.89..0.90, 0.72..0.73)`).
  - **Separate Grounded Horizontal Spin (`spinPlane: 'horizontal_flare'`) from Airborne Somersault (`spinPlane: 'xy'`)**: For Ken's grounded `Sweep` recovery flourish, evaluate `wholeSpinRad = +2π` with `spinPlane: 'horizontal_flare'` (a `2.5D` Y-axis cosine turn `cos(rot)` confined to the recovery window `u ∈ [0.68, 0.94]`), keeping his body horizontal on the arena floor, whereas Ken's airborne `Cross` `After: Retreat 3` backflip uses `spinPlane: 'xy'` at `hopHeight = 34 px`.
- **What to Avoid Next Time**:
  - Never apply an XY-plane full-body rotation (`wholeSpinRad`) to a low grounded pose without either sufficient `hopHeight` clearance or `spinPlane: 'horizontal_flare'`.

### Pitfall 13: Blurry `300×150` Initial Canvas, Hitstop `u` Rewind Flicker, and Empty `after` Steps Stomping Active Attacks
- **What Happened**:
  1. `mount()` in `game/standee-stage.js` called `resize()` **before** setting `mounted = true`, while `resize()` returned early if `!mounted`. Until a window resize occurred, both WebGL2 and VFX canvases stayed at the HTML default `300×150` backing buffer stretched across the full viewport, visibly blurring standees.
  2. Applying `hitstopRemaining` at `choreoElapsed = 0` while temporarily clamping `u = Math.max(0.25, rawU)` during hitstop caused a backward rewind the instant hitstop expired: `u` jumped `0.25 → 0.00 → 0.16`, flickering `sweep_active → sweep_windup → sweep_active` and snapping the lunge backward mid-hit.
  3. Unconditionally calling `startChoreography(att, afterChoreo)` on `step.phase === 'after'` stomped and cut off `Sweep`'s active leg extension and Ken's `360°` breakdance flare follow-through because `Sweep` has no `After:` movement effect and returned a generic `idle` recovery pose.
  4. Showing `cross_strike` (fully extended punch) during `reveal` left no anticipation-to-impact snap when `Cross` actually fired.
- **What We Learned to Do**:
  - Remove the `!mounted` early-return from `resize()` and re-check backing buffer size inside `syncDomMetrics()` so canvases always render at native HiDPI (`viewport × dpr`).
  - Use **Contact-Triggered Monotonic Hitstop (`pendingHitstopSec` + `hitstopTriggerU`)**: advance startup cleanly (`0 → hitstopTriggerU`), freeze at the exact impact frame (`choreoElapsed = hitstopTriggerU * duration`), and resume monotonically forward (`hitstopTriggerU → 1.0`) when hitstop expires.
  - On `step.phase === 'after'`, only trigger a new choreography if the fighter actually moved spaces or has a dedicated non-recovery `after` pose (`Cross` `After: Retreat 3`), and sync `f.moveDuration` to `choreo.durationSec * 0.90` so airborne retreats land cleanly on their destination tile.
  - Author dedicated VFX-free anticipation & follow-through frames (`ryu_cross_windup.jpg`, `ken_cross_windup.jpg`, airborne `ryu_backdash.jpg`, `ken_sweep_flare.jpg`) so every multi-frame Strike flows smoothly from coiled anticipation → crisp contact → follow-through → recovery.

### Pitfall 14: Fixed `210px` Lunge Caps & Origin-Anchored VFX on 3-Space `Sweep` Strikes
- **What Happened**:
  1. `StandeeRigMath.computeDynamicLungeOffset` capped `reachBridge` at `210 px` (`86 px` on whiff). On a `1440 px` viewport where 1 board space is `~157 px`, a Range 3 `Sweep` (`~471 px` separation) stopped more than 1.5 spaces short of the opponent, visually kicking empty air instead of reaching 3 spaces.
  2. Sweep VFX (`physical_sweep_dust`, `ryu_ashi_barai_ki_sweep`, `ken_flare_fire_sweep`) were anchored statically to the starting tile `v.x` instead of following the sliding fighter, stranding dust clouds and Ken's `360°` breakdance flare ring 3 spaces behind the actual impact.
  3. Because `computeDynamicLungeOffset` peaked at `u = 0.24` while contact hitstop froze at `u = 0.17–0.18`, the impact freeze frame locked slightly before full ankle contact.
- **What We Learned to Do**:
  - Add an opt-in **`slideReach`** kinematics profile for Ryu & Ken `Sweep` (`karate_heel_slide` for Ryu, `breakdance_flare_slide` for Ken) that computes uncapped ankle-contact lunge distance (`distanceToTargetPx - fighterWidth * clearanceRatio`) and aligns `peakU` directly with `hitstopTriggerU` (`0.18` Ryu / `0.17` Ken), while holding Ken at the contact zone (`holdEndU: 0.68`) so his `360°` `sweep_flare` spins right under the opponent's ankles before whipping back home.
  - Use **Dual-Anchor Floor Skid VFX (`originX` + live `followPid` + `maxSlideX`)**: draw continuous heel-skid dust streaks (Normal) or Denjin lightning / scorching fire ribbons (Exceeded) from `originX → maxSlideX` across all traversed spaces while centering the contact sweep crescent / breakdance fire vortex on the live sliding fighter `v.x`.

### Pitfall 15: AI-Generated Action Frame Anatomy Defects (3-Arm Frames), Pose Collisions & Hand Socket Drift
- **What Happened**:
  1. Two checked-in Action Frames had subtle **Source-Damaged** anatomy defects that slipped past low-res checks: `ryu_cross.webp` (punching right arm + raised left guard fist + a **third arm** bent behind his waist) and `ken_cross_windup.webp` (extended right arm + raised left guard fist + a **third arm** hanging behind his back).
  2. `ryu_hadoken_windup.webp` already had hands extended forward at chest height (nearly identical to `ryu_hadoken_cast.webp`), removing the hip-coiled anticipation contrast that makes `ken_hadoken_windup.webp` snap; `ken_hadoken_cast.webp` retained baked black motion-blur ink lines on the gi hem and belt; `ken_sweep_flare.webp` closely resembled `ken_sweep_windup.webp`; and both `sweep` kicks sat waist/head high (`h = 0.56 / 0.74`).
  3. `ryu.frames.metsu_charge.uvSockets` placed `leadHand` / `rearHand` at `normX: 0.63 / 0.58` (forearm/belly) while Ryu's cupped palms sit out at `normX: 0.84 / 0.80`.
- **What We Learned to Do**:
  - Visually inspect every generated **Action Frame** at high resolution with an explicit **2-arm / 2-leg anatomy check**, **zero baked ink/motion lines check**, and **windup-vs-active silhouette contrast check** before pre-matting.
  - Measure and verify **Standee Sockets** (`uvSockets`) directly against the final `478×640` `.webp` asset after pre-matting, and log deferred Source-Damaged replacements in `.scratch/` (e.g., `.scratch/standee-ryu-ken-art-regeneration.md`) so defects never vanish from tracking.
- **What to Avoid Next Time**:
  - Never batch-approve generated Action Frames at thumbnail size or reuse hand socket coordinates from a similar pose without inspecting the exact frame.

### Pitfall 16: Hardcoded `if (isFighter)` Color Branches Causing Silent Ryu-Cyan Leaks
- **What Happened**:
  - Scattered `if (isKen) ... else '#38bdf8'` / `'#4de6d1'` branches across `game/standee-stage.js` caused the **Golden Axe** quartet (`axbattler`, `tyris`, `gilius`, `deathadder`) to inherit Ryu's cyan in **cross-up midpoint afterimages**, **Exceeded movement trails**, **Boost/Overdrive orbiting rings**, and **projectile particle emitters** (`ga_ember_bolt` and `ga_golden_shockwave` sprayed blue `#0ea5e9` / `#7dd3fc` ki instead of dragon fire and crimson-gold shockwaves).
- **What We Learned to Do**:
  - Declare a **`visualProfile`** block (`primary`, `secondary`, `trailColor`, `crossupColor`, `boostRingColor`, `dustColor`, `rimColor`, `rimSecondary`) on **every** `FIGHTER_STANDEES` entry (`ADR-0023`), accessed via `getStandeeVisualProfile(charKey)` with a neutral (non-Ryu) default fallback.
  - Add explicit particle branches for every new projectile `style` across `emitHadokenMuzzleBurst`, `emitHadokenFlightParticles`, and `emitHadokenImpactParticles`.
- **What to Avoid Next Time**:
  - Never default an `else` branch in stage rendering, trails, or particle emitters to a specific character's signature hue (`#38bdf8` cyan).

### Pitfall 17: Unhandled VFX Types, Dropped Whiff VFX & `isExceeded: true` Policy Hacks
- **What Happened**:
  1. `wild_swing_hazard` was emitted in `standees.js`, queued into `stageVfx`, and ticked to expiry with **no handler** in `renderVfxLayer`.
  2. `OnStrikePhase` (`phase === 'range' && step.hitLanded === false`) in `game/standee-stage.js` never called `spawnStageVfx()` and omitted `criticalPaid`/`isEX`, silently dropping **every whiff VFX** across all fighters.
  3. Several Innate Golden Axe Specials (`tyris_ember_bolt`, `tyris_red_dragon_mount`, `gilius_storm_brace`, `deathadder_golden_axe_overhead`/`iron_march`/`shockwave`) hardcoded `isExceeded: true` to force magical/golden weapon glint, contradicting `vfxPolicy: 'procedural_exceed_only'`.
- **What We Learned to Do**:
  - Formalize the **VFX Escalation Law** (`GLOSSARY.md`, `ADR-0023`): Standee artwork stays VFX-free; physical Normals stay grounded Innate and escalate on Exceed; inherently magical/elemental Specials & Ultras render subdued Innate via **`innateElemental: true` + `visualIntensity`** (`0.45–0.55` Innate → `1.0` Exceeded) and **never** fake `isExceeded: true`.
  - Dispatch `if (choreo.vfx) spawnStageVfx(actorId, choreo.vfx, defId)` on `range` whiffs with `criticalPaid`/`isEX` passed through, and render an explicit amber/crimson hazard ring for `wild_swing_hazard`.
  - Maintain an automated **VFX-type exhaustiveness test** in `tests/standees.test.ts` that sweeps all cards and phases across registered fighters and asserts every emitted `vfx.type` is explicitly handled in `standee-stage.js`.
- **What to Avoid Next Time**:
  - Never lie about `isExceeded` to get brighter Innate VFX, and never add a new `vfx.type` in `standees.js` without both a `renderVfxLayer` handler and an exhaustiveness test check.

### Pitfall 18: Socket & Release-Lock Drift (`weaponTip`, `head`, Ground Waves) and Unsynced `playback.js` Timing
- **What Happened**:
  1. Death Adder's `ga_golden_shockwave` initialized at ground level (`groundY - 26`) but got **overwritten to chest height (`livePalm.y`)** when `elapsed >= releaseAtSec`.
  2. `tyris_ember_bolt` and `ga_weapon_slash` ignored Tyris's calibrated `weaponTip` **Standee Socket** (`(0.91, 0.68)`), spawning from sternum midpoint or hardcoded pixel offsets.
  3. `StandeeStage.getFighterHitPoint(pid, 'head')` only checked `socketKind === 'muzzle'`, falling through to mid-chest `impactRel` (`h: 0.54`) for overhead callouts.
  4. `HitParticleEngine.classifyHitTier` and `StrikePlaybackController` (`game/playback.js`) didn't list `tyris_ember_bolt`, `deathadder_golden_axe_shockwave`, or the 8 Golden Axe Ultras—drawing melee slash beams over projectiles and cutting off `0.92s–1.08s` Ultras at `660ms` (with only `260ms` left after a `400ms` deferred projectile hit).
  5. Death Adder's `heightScale` (`1.26`) barely cleared Zangief (`1.24`), understating his towering Golden Axe boss silhouette.
- **What We Learned to Do**:
  - Route anatomical/weapon lookups through `getFighterSocketPoint(f, socketName, ...)` (using `computeDeformedMeshVertex`), explicitly handle `socketKind === 'head'` via `uvSockets.head`/`headTopRatio`, preserve `isGroundWave` `startY = attLive.groundY - 26` on release, and anchor `ga_weapon_slash` to `weaponTip` scaled by `visualIntensity`.
  - Keep `standees.js`, `standee-stage.js`, and `game/playback.js` in sync whenever adding a fighter: register projectile palettes (`isProjectile: true`), Ultra/projectile step delays (`980ms` projectiles / `1150ms` Golden Axe Ultras), and boss proportions (`deathadder.heightScale = 1.34`, `shadowWidthPct = 102`).
- **What to Avoid Next Time**:
  - Never update a projectile's `startY` on release without preserving ground-wave constraints, and never ship a new fighter's Specials/Ultras without wiring `playback.js` classification and delays.

### Pitfall 19: Uncapped Offline Pre-Matting Height & Dead GPU/Metadata Plumbing
- **What Happened**:
  1. `scripts/prematte-standees.mjs` baked at full `img.naturalWidth × img.naturalHeight` instead of capping at `MAX_CANVAS_HEIGHT = 640` like runtime `StandeeAssets`, risking oversized future assets.
  2. After switching to crisp cuts (`blendDuration = 0`), WebGL2 vertex attribute `a_uv1` stayed in the shader and vertex buffer—wasting 25% of vertex bandwidth (`8` floats instead of `6`)—alongside unused `calibration.slashRel` (31 embedded JSON blobs) and `vfx.fallbackType` (6 entries).
- **What We Learned to Do**:
  - Mirror `MAX_CANVAS_HEIGHT = 640` aspect-preserving downscaling inside `scripts/prematte-standees.mjs` before matting and calibration so every baked asset matches the `478×640` grid.
  - Prune dead vertex attributes (`a_uv1`, stride `8 → 6` floats) and unused calibration/VFX metadata (`slashRel`, `fallbackType`) promptly whenever the animation pipeline simplifies.
- **What to Avoid Next Time**:
  - Never let offline baking scripts drift from runtime resolution limits, and don't leave obsolete vertex attributes or metadata fields serialized across every Standee entry.

### Pitfall 20: Crouching & Lunging Breakout Frames Inflating to Giant Size (And Squished Afterimages)
- **What Happened**: When widening **Breakout Frames** to `1024×576` (`ryu_sweep.webp`, `tyris_strike_extend.webp`), passing the standing portrait height `f.height` directly into `resolveFrameRenderWidth()` scaled a crouched sweep (~91% canvas fill) up to ~1.45× giant Ryu! Meanwhile, `spawnAfterimage()` still captured portrait `f.width`, horizontally squishing Tyris's trailing afterimages during her wide thrust, and `slideReach` measured against portrait `f.width` instead of the breakout frame width.
- **What We Learned to Do**:
  - Assign explicit per-frame `heightScale` to crouched/lunging **Action Frames** (`ryu.frames.sweep_active.heightScale = 0.70`, `tyris.frames.strike_extend.heightScale = 0.84`, `tyris.frames.coil_low.heightScale = 0.86`).
  - Route mesh building, socket transforms, `slideReach`, **and** `spawnAfterimage()` through a single zero-GC **`StandeeRigMath.resolveFrameRenderSize(charKey, frameKey, standeeHeight, fallbackAspect, out)`** returning `{ width, height }`.
- **What to Avoid Next Time**:
  - Never render a crouched or low-lunging landscape **Breakout Frame** at `1.0 × standingHeight`, and never let `spawnAfterimage` or `slideReach` read portrait `f.width`.

### Pitfall 21: Planted Caster Spells Silently Lunging Forward via `attackBase.dynamicLunge: true`
- **What Happened**: Tyris's Caster moves (`tyris_dragons_breath`, `tyris_fire_pillars`, `tyris_ember_bolt`, `tyris_flame_ward`, `tyris_magic_potion`) set `lungePx <= 0`, yet inherited `dynamicLunge: true` from `attackBase`. Because `computeDynamicLungeOffset` only skipped `reachBridge` when `isProjectile === true`, non-projectile Caster moves still surged forward off her **Arena Space** plinth!
- **What We Learned to Do**:
  - Explicitly set `dynamicLunge: false` on every Caster move (`isCaster: true`), guard `if (base <= 0 && !slideReach)` inside `computeDynamicLungeOffset`, and check `if (f.choreo.isCaster || (f.choreo.lungePx || 0) <= 0)` in `computeFighterLungeOffsetX`.
- **What to Avoid Next Time**:
  - Never rely on `lungePx: 0` alone when spreading from `attackBase` that defaults `dynamicLunge: true`.

### Pitfall 22: The "Dead-Wire Trap" (Built Helpers Never Called Live)
- **What Happened**: Several roadmap primitives were implemented and unit-tested in isolation—`computeAsymmetricAttackCurve`, `shadowScale`/`shadowAlpha` from `computeAltitudeShadow`, `superfreezeSeq.freezeRemaining`, `microTremorPx`, and `cardStats` on `attChoreo`—but were never wired into the live `rAF` loop or `EventBus` handlers in `game/standee-stage.js`.
- **What We Learned to Do**:
  - Wire every helper into its live call site immediately in the same change (`computeDynamicLungeOffset` → `computeAsymmetricAttackCurve`; `stepFighter` → `f.shadowEl.style.transform/opacity`; `tick()` → `sfFrozen` skip; `populateMeshVertices` → `microTremorPx`; `OnStrikeHit` → `attChoreo.cardStats`; `OnStrikePhase` → `repositioned` `moveKind` and `cleanup` `initiative_ring`).
  - Add direct **live-wiring assertions** in `tests/standees.test.ts` verifying each helper's real call site exists in `standee-stage.js`.
- **What to Avoid Next Time**:
  - Never declare a helper "complete" after writing only its pure unit test; trace its live caller inside `rAF` / `EventBus` before closing the step.

### Pitfall 23: Dropping Rich Canvas2D Flame Torrents When Replacing a Vector Dragon With a Painted Stage Summon
- **What Happened**: Skipping the entire `ga_dragons_breath` handler when `tyris_fire_dragon.webp` loaded looked clean (no double dragon), but replaced the billowing multi-layered inferno torrent and impact cloud with a stiff 4-vertex flat polygon triangle—and the dragon's initial canopy height slightly overlapped Tyris's raised face/head.
- **What We Learned to Do**:
  - Separate the **creature silhouette** (painted `tyris_fire_dragon.webp` hovering *above and behind* the caster at `arenaTop + drawH * 0.44`) from the **procedural elemental VFX** (sinuous bezier inferno torrent, incandescent white-gold core, 5 rolling spiral eddies, and multi-lobe defender impact cloud anchored directly to the dragon's calibrated `mouth` socket).
- **What to Avoid Next Time**:
  - Never downgrade procedural fire/beam VFX to a flat triangle just to swap in a painted **Stage Summon**; keep the best of both layers.

### Pitfall 24: Collinear Horizontal Thrusts Collapsing Quad Ribbon Trails to Zero Area
- **What Happened**: Tyris's `tyris_strike_extend.webp` drives her longsword straight horizontally. Connecting consecutive `[grip, tip]` samples into a raw quad produced nearly zero area (invisible blade sheen) during horizontal thrusts.
- **What We Learned to Do**:
  - Always compute the blade's perpendicular unit normal `(nx, ny)` and enforce a minimum tapered sheen half-width (`halfW = 3 + prog * 6.5`), plus sparse bright spark flecks along the newest `tip` tangent.
- **What to Avoid Next Time**:
  - Never assume consecutive weapon samples sweep a wide vertical arc; horizontal thrusts and spears need perpendicular sheen fallback.

### Pitfall 25: Source-String Grep Assertions Masking Runtime Telemetry Bugs & Subdirectory Asset Checks
- **What Happened**: Initial tests checked `engineSrc.includes('wallSlammed')` instead of executing real Strikes (`stunImmune`, `Grasp` throw, corner `Donkey Kick` push past space `8`), and `tests/portraits.test.ts` broke when `public/assets/standees/summons/` was added because its flat directory loop rejected non-`.webp` directory entries.
- **What We Learned to Do**:
  - Always test engine snapshot telemetry (`stunned`, `repositioned`, `wallSlammed`) by driving real `Engine.resolveStrikeSteps` exchanges in `tests/standees.test.ts`.
  - Recurse cleanly in directory asset tests (`tests/portraits.test.ts`) so nested `summons/*.webp` assets get full VP8X alpha-WebP validation.
- **What to Avoid Next Time**:
  - Never substitute `src.includes(...)` for behavioral `Engine` execution tests on Strike telemetry.

### Pitfall 26: `drainPendingFx()` Firing Premature Explosions & CPU Turns Mid-Strike (`pauseAfterStrike = false`)
- **What Happened**: Live browser auditing of Ryu vs. Tyris revealed `MAXIMUM IMPACT!!`, `ULTRA FINISH!!`, `ARMOR CRUSH`, and `STUNNED!!` exploding at `t = 0` during `reveal`—before Superfreeze, swings, projectiles, or dragon summons—and CPU turns starting while the previous Strike was still animating. `drainPendingFx()` (`game/ui.js`) only deferred `HitParticleEngine.triggerFromFx()` when `this.mode === 'strike_result'`, but default `pauseAfterStrike: false` transitions immediately to `awaiting_action` while `StrikePlaybackController.isPlaying()` is true. Similarly, `drainPendingFx()` fired `this._pendingAiCallback()` unconditionally when the FX queue drained.
- **What We Learned to Do**:
  - Gate `deferToStrikeTimeline` on `this.mode === 'strike_result' || StrikePlaybackController.isPlaying()` so `triggerFromFx` never double-fires or explodes early during live Strike playback.
  - Gate `this._pendingAiCallback()` on `!StrikePlaybackController.isPlaying()` so the CPU never starts its next turn over an in-flight Strike animation.
- **What to Avoid Next Time**:
  - Never key animation deferral purely on `this.mode === 'strike_result'`; always check `StrikePlaybackController.isPlaying()`.

### Pitfall 27: Disconnected Strike Clocks, Premature `Hit: Push` Knockback & Unfrozen Superfreeze VFX
- **What Happened**:
  1. `StrikePlaybackController` used hardcoded phase timeouts (`440–1360 ms`) disconnected from `StandeeStage`'s durations (~1.9× default smooth pacing), cutting off long attacks or stalling on idle frames.
  2. Because `engine.js` runs `hooks.hit(ctx)` (`Push`, `Pull`, `Grasp` throw) *before* pushing the `hit` timeline snapshot, `step.p1Pos`/`p2Pos` already contain post-push spaces—sliding victims away before the attack or dragon breath landed.
  3. `sfFrozen` in `tick()` paused `stepFighter()` during Superfreeze, yet `renderVfxLayer(dt, activeList)` kept advancing projectiles, summons, `stageVfx`, `Impact Frame`, and battle scars underneath the cut-in banner.
  4. `fireContactOnce()` released `def.pendingHitMove` but not `att.pendingHitMove` (`hitSelfMove`), launching `pendingHitMove` didn't update `f.space = pm.targetSpace`, and `releaseAtSec <= 0` projectiles could skip emitting `OnStrikeCast`.
- **What We Learned to Do**:
  - Drive `StrikePlaybackController` step timing from `StandeeStage.estimateStepDurationMs(...)` (keeping `reducedHitStop` at `1.0×` and fallback timeouts when Standees are inactive).
  - Defer `hit`-phase space transitions in `pendingHitMove` until `fireContactOnce()` completes (`readyAfterHitstop = true`) for both `def` and `att`, and sync `f.space = pm.targetSpace` on launch.
  - Pass `sfFrozen ? 0 : dt` (plus `rawDt` for `superfreezeSeq`) into `renderVfxLayer`, tag newly spawned Ultra summons/VFX/projectiles with `waitForSuperfreeze`, and emit `OnStrikeCast` before the `if (!p.released)` check.
- **What to Avoid Next Time**:
  - Never assume `hit` timeline snapshots contain pre-push positions, and never pause only fighters during Superfreeze while letting VFX timers keep running.

### Pitfall 28: Blind `reachBridge` Overshoot/Shortfall, `ga_weapon_slash` Tip Overshoot & Missing Body Clearance
- **What Happened**:
  1. Tyris's `tyris_strike_extend` (`1024×576` **Breakout Frame**) already projects `weaponTip` ~`187 px` forward, so adding blind `reachBridge` lunge plunged her blade past Ryu's back at Range 1–2, while Ryu's Range 3 `Spike` stopped short under the `210 px` cap.
  2. `ga_weapon_slash` centered its `rx = 115..280 px` ellipse at `tipPt.x`, projecting the glowing slash arc far past Tyris's extended sword tip (past Ryu's back on hits and through Ryu on whiffs).
  3. Switching to **Socket-Targeted Lunge** fixed reach, but short-socket + high-spine-lean moves (`Ryu Spike` at Range 3) overlapped torsos without a minimum body-clearance floor.
- **What We Learned to Do**:
  - Solve melee lunge from `StandeeRigMath.computeSocketForwardPx(...)` (`resolveStrikeSocketName`), clamp connected lunges with `minBodyClearance = Math.max(64, victimHalf * 1.65)` and pass `overshoot: 0` into `computeAsymmetricAttackCurve` (the default `+10%` overshoot otherwise pushes `peakLunge` right into torso overlap!), and enforce strict **Whiff Clearance** on `range` misses.
  - Anchor `ga_weapon_slash`'s **leading edge** at `tipPt.x` (`cx = tipPt.x - v.facingSign * rx * 0.82`) with `rx` bounded by `v.width * 0.44`.
- **What to Avoid Next Time**:
  - Never center a slash ellipse directly on `weaponTip` with a full-width radius, and never omit a minimum torso-clearance floor when solving lunge from a short socket.

### Pitfall 29: Stage Overlays Over Game-Over, False `STUNNED / SKIPPED` Pill & Spell Callout Labels
- **What Happened**:
  1. On `G.mode === 'game_over'`, `syncDomMetrics()` deactivated `fighters.p1`/`p2` without clearing `superfreezeSeq`, `impactFrameTimer`, `activeSummons`, `projectiles`, `stageVfx`, `afterimages`, `stageParticles`, or `dimmerAlpha`, letting lingering VFX render over the Game-Over screen.
  2. `timelineBarHTML()` checked `tl.some(s => s.phase === 'stunned')` without verifying `s.actor === secondId`, falsely displaying `STUNNED / SKIPPED` for the slower attacker when the slower attacker stunned the faster attacker.
  3. `HitParticleEngine.classifyHitTier()` labeled 5+ damage `tyris_magic_potion` and `tyris_flame_ward` hits `'HEAVY SLASH!!'`.
- **What We Learned to Do**:
  - Clear all transient stage overlays and dimmer state whenever `!isPlaying || !boardEl` in `syncDomMetrics()`.
  - Filter `timelineBarHTML`'s stun check by `s.actor === secondId`, and classify `tyris_magic_potion` (`'ARCANE SURGE!!'`) and `tyris_flame_ward`/`tyris_ember_bolt` (`'FLAME IMPACT!!'`) separately from physical sword slashes.
- **What to Avoid Next Time**:
  - Never assume only `secondId` can have a `stunned` timeline step, and always wipe persistent stage VFX buffers on match end.

### Pitfall 30: Inventing Generic VFX Instead of Auditing Source Footage & Washing Out Smoke/Props in `'lighter'` Mode
- **What Happened**:
  1. Initial *Golden Axe* Ultras relied on generic fighting-game flourishes (spinning floating axe rings on Gilius's `Thunderhead's Wrath`, a full-body vector/red dragon for Tyris's `Dragon's Breath`, defender-only lightning bolts, missing blue Magic Pots) instead of matching the 1989 Arcade reference footage (`0:00`–`1:37`).
  2. Inside `stageVfx`'s `renderVfxLayer` loop, `globalCompositeOperation` defaults to `'lighter'`. Drawing opaque 1989 Arcade grey-white mushroom smoke crowns, lightning steam plumes, or painted blue Magic Pots without switching modes washed them out into blown-out translucent white blobs.
- **What We Learned to Do**:
  - Scrub canonical source footage timestamp-by-timestamp **before** coding Ultra choreography: identify shared cast motifs (raised-arm `spell_channel` pose + `Gauge`-count hovering blue Magic Pots), caster-vs-target targeting (Gilius channels lightning through himself), visual-scale escalation (`2G` volcano caldera vs. `3G` full-stage fissure), and exact iconic silhouettes (Arcade Lv6 colossal silver-grey dragon head entering from the caster's upper sky corner, replacing full-body red dragon + obsolete vector fallback).
  - Explicitly isolate painted props (`drawGoldenAxeMagicPots`) and billowy Arcade smoke/steam clouds (`drawArcadeSmokePlume`) inside `c.save(); c.globalCompositeOperation = 'source-over'; ... c.restore();`, reserving `'lighter'` strictly for additive energy flares and pop flashes.
- **What to Avoid Next Time**:
  - Never improvise signature franchise Ultras without auditing the canonical source clip first, and never draw painted icons or opaque smoke clouds under an inherited `'lighter'` composite mode.

### Pitfall 31: Assuming `image-generator` Writes Workspace PNGs & Re-Encoding Unrelated Standees
- **What Happened**:
  - The `image-generator` subagent always saves `.jpg` files inside the conversation artifact directory and has no shell/file-copy tools to write `.png` directly into `public/assets/standees/`.
  - Running `node scripts/prematte-standees.mjs` with no filter re-encodes every `.webp` in `public/assets/standees/`, needlessly churning already-calibrated assets.
- **What We Learned to Do**:
  - Let `image-generator` return the artifact `.jpg` paths, copy them into `public/assets/standees/` (or `summons/`), and run `node scripts/prematte-standees.mjs --files "summons/tyris_dragon_head.jpg,axbattler_spell_channel.jpg,gilius_spell_channel.jpg" --out-json <scratch.json>` (it natively reads `.jpg`, converts to VP8X alpha-WebP, deletes the source `.jpg`, and outputs exact calibration JSON).
  - Visually inspect every final matted `.webp` with `read_file` before entering `uvSockets` (`mouth`, `leadHand`, `weaponTip`, `head`), since raised-arm `spell_channel` poses put `headTopRatio` at the fingertips while the head sits lower (`h ≈ 0.70–0.79`).
- **What to Avoid Next Time**:
  - Never ask `image-generator` to save `.png` directly into repo paths, never run `prematte-standees.mjs` globally when only adding a few frames, and never assume `headTopRatio` equals the character's `head` socket on raised-arm cast frames.

### Pitfall 32: Single-Fighter Preloads & Early-Return Summon Guards Suppressing Shared Cast VFX
- **What Happened**:
  1. `StandeeAssets.preloadForMatch()` originally preloaded `'tyris_magic_potion'` only when `k === 'tyris'`, so `axbattler` and `gilius` would miss the painted blue Magic Pot texture on their first Ultra cast unless preloaded for all three heroes.
  2. In `ga_dragons_breath`, an early-return check (`if (hasPaintedDragonHead) { ... continue; }`) skips duplicate procedural breath rendering once the painted `Stage Summon` is loaded—putting `drawGoldenAxeMagicPots(c, v, t)` *after* that guard would silently suppress Tyris's 4 hovering blue Magic Pots.
- **What We Learned to Do**:
  - Preload shared **Stage Summons** (`'tyris_magic_potion'`) for every fighter key that references them in `preloadForMatch()` (and replace `'tyris_fire_dragon'` with `'tyris_dragon_head'` in `tyris`'s preload list).
  - Always invoke shared cast-startup VFX (`drawGoldenAxeMagicPots(c, v, t)`) **before** any painted-summon early-return guard.
- **What to Avoid Next Time**:
  - Never gate a shared **Stage Summon** preload on its original owner's fighter key, and never place an early `continue` for a body summon above shared cast-startup overlays.

### Pitfall 33: `npx.ps1` ExecutionPolicy Failure Masking `$LASTEXITCODE` in Windows PowerShell 5.1
- **What Happened**:
  - Running `npx tsx --test ...; $t = $LASTEXITCODE` in Windows PowerShell 5.1 failed to load `C:\Program Files\nodejs\npx.ps1` due to `PSSecurityException` (disabled script execution policy). Because PowerShell blocked the script before launching a native process, `$LASTEXITCODE` remained `0` from the preceding `node scripts/build-game.mjs` call, printing `TEST_EXIT=0` even though zero tests ran!
- **What We Learned to Do**:
  - Invoke local test binaries directly via `.\node_modules\.bin\tsx.cmd --test ...` (or `npx.cmd`) rather than `npx`.
  - Check both `$?` and `$LASTEXITCODE` when chaining PowerShell commands so script-loading errors never pass silently with a stale exit code.
- **What to Avoid Next Time**:
  - Never call bare `npx` or trust `$LASTEXITCODE` alone in Windows PowerShell 5.1 after a `.ps1` shim invocation.

### Pitfall 34: Male-Anchor Pose Cloning, 1-Arm Occluded Silhouettes & Rear-Hand Weapon Drift (Waves 4–5 Audit)
- **What Happened**:
  1. Anchoring `sonya` solely to `ryu_standee.webp` caused the generator to clone Ryu's wide male bodybuilder shoulders and biceps onto Sonya Blade—clashing with her sleek Special Forces build in `sonya.webp`.
  2. In `kenshi`'s first standee, angling Sento across his chest completely occluded his left arm behind his torso (a **1-arm anatomy defect**—the inverse of Pitfall 15's 3-arm defect), leaving `rearHand` pointing at his right wrist/pommel instead of a second hand.
  3. In `maki`'s first standee, her lead hand held a proper T-handled tonfa while her rear hand gripped a plain straight wooden stick with no perpendicular side handle.
- **What We Learned to Do**:
  - Pass a **physique-matched standee reference** (`chunli_standee.webp` alongside `ryu_standee.webp` for athletic female fighters) instead of using Ryu alone as the silhouette anchor.
  - Prompt and verify **explicit silhouette separation for both arms, both 5-fingered hands, and both weapons** (e.g., Kenshi's rear right hand on Sento's hilt + lead left hand extended forward in an open-palm telekinetic guard; Maki gripping matching T-handled wooden tonfas in both hands).
  - Inspect every wave on a **dark-checkerboard diagnostic contact sheet** overlaying labeled `uvSockets` circles and the dashed `anchorXRatio` line—missing limbs, wrong rear-hand weapons, and socket drift stand out immediately against the final alpha-WebP.
- **What to Avoid Next Time**:
  - Never anchor athletic female fighters exclusively to Ryu's male bodybuilder silhouette, never approve an occluded 1-arm pose, and never inspect only the lead-hand weapon while overlooking the rear hand.

### Pitfall 35: Rear Props Skewing Pelvis `anchorXRatio` & High-Fill `visFrac` Inflating `effH` (Kitana, Poison, Sonya)
- **What Happened**:
  1. `kitana`'s open rear steel fan sits on the left inside the `35%..65%` vertical pelvis band, pulling `calibrateStandeeRgba`'s automatic `anchorXRatio` left to `0.3951` (over her rear thigh instead of her pelvis at `~0.495`) and skewing `muzzleRel.dx` (`0.3249`) / `impactRel.dx` (`0.1249`), shifting her off-center on the plinth and causing horizontal hip-shift on Cross-Up flips.
  2. Assigning `heightScale` from lore centimeters alone without checking `effH = heightScale × (footBottomRatio − headTopRatio)` let tight-margin / high-ponytail / cap frames (`visFrac ≈ 0.97–0.985`) overshoot taller peers: 175 cm `poison` (`hs 1.03` → `effH 1.003`) and `sonya` (`hs 1.01` → `effH 0.994`) rendered taller than 175 cm Ryu (`0.975`), 178 cm Liu Kang (`0.987`), and 179 cm Guy (`1.001`).
- **What We Learned to Do**:
  - Check the dashed `anchorXRatio` line on every wave's contact sheet. Whenever an off-center weapon, fan, cape, or shield inside the `35%..65%` band pulls `anchorXRatio` off the true pelvis (typically outside `[0.45, 0.52]`), recenter `anchorXRatio` manually onto the pelvis and apply the **Co-Adjustment Invariant** (`muzzleRel.dx = 0.72 − anchorXRatio`, `impactRel.dx = 0.52 − anchorXRatio`) identically on both top-level `calibration` and `frames.idle.calibration`.
  - Calibrate `heightScale` using **both** `effH` and `bodyH = heightScale × (head.h − (1 − footBottomRatio))` against neighboring roster anchors (`chunli` 169 cm, `ryu`/`cviper`/`laura` 175 cm, `guy` 179 cm, `cody`/`johnnycage` 185 cm, `haggar` 202 cm).
- **What to Avoid Next Time**:
  - Never accept an auto-calibrated `anchorXRatio` below `0.44` or above `0.55` without visually checking if a prop in the pelvis band skewed it, and never set `heightScale` without verifying `effH` and `bodyH` monotonicity against same-height peers.

### Pitfall 36: Chroma-Green vs. White Backdrop Discipline, `<16 px` Enclosed Green Pockets & `src/assets/` Cleanup
- **What Happened**:
  1. `generate_image` writes into `src/assets/images/`; deleting only the `.jpg` files while leaving the empty `src/assets/` directory fails `tests/portraits.test.ts` (`Duplicate src/assets/ directory must not exist`).
  2. In `baraka`'s tattered hem, tiny `<16 px` enclosed chroma-green pockets fell below `matteStandeeRgba`'s `holeMinSize >= 16` threshold, leaving faint green dots until cleared by a targeted canvas despill pass.
  3. Green/olive-clad fighters (`johnnycage`, `sonya`, `haggar`) must be authored on `#FFFFFF` so green keying never erodes their attire, whereas white/silver-clad fighters (`raiden`, `liukang`, `baraka`, `kenshi`, `kitana`, `cody`, `guy`, `maki`, `poison`) require `#00D856` chroma-green to protect white clothing, wraps, hair bows, and steel blades.
- **What We Learned to Do**:
  - Run `rm -rf src/assets` immediately after copying generated `.jpg` files into `public/assets/standees/`.
  - Run a Playwright pixel-level scan on every wave verifying `greenSpill === 0` (on all `#00D856` assets), `whiteFringe === 0`, `axDrift/htDrift/fbDrift === 0`, `footOffsetPct` parity, and opaque pixels (`alpha >= 128`) at every `uvSocket`, alongside live Standee Lab checks via `StandeeLab.setFighter('p1' | 'p2', charKey)`.
- **What to Avoid Next Time**:
  - Never author olive/green-clad fighters on `#00D856`, never leave an empty `src/assets/` folder behind after image generation, and never close a wave without a pixel-level `greenSpill` + socket-alpha + contact-sheet audit.

### Pitfall 37: Daily `gemini-3.1-flash-image` Quota Pacing & Canonical Teal Eyes/Scrubs on `#00D856` (Wave 11)
- **What Happened**:
  1. Launching Wave 11 (`6` parallel `generate_image` requests) after two full waves earlier in the same day exhausted the 25/day `gemini-3.1-flash-image` quota after 4 images (`chipp`, `millia`, `faust`, `axl`), returning `resource_exhausted` on `baiken` and `anji`.
  2. Pixel-level `greenSpill` scanning flagged two legit `<16 px` categories next to real enclosed `#00D856` pockets (`millia` hair/cuff gap, `axl` boot-lace loop, `chipp` sash slit): `faust`'s dark muted-teal surgical scrubs (`mildGreen`) and `axl`'s portrait-faithful bright teal irises (`g - max(r,b) = 25`). Blindly erasing every pixel matched by a loose green heuristic would have punched holes through `axl`'s eyes and `faust`'s shirt.
- **What We Learned to Do**:
  - Inspect coordinates and contact-sheet zooms before clearing any `greenSpill` / `mildGreen` hit: hard-clear only confirmed exterior/enclosed background pockets (`millia` `(177..181, 282..287)`, `axl` boot laces `(450..454, 540..547)`, `chipp` sash slit `(386..389, 320..323)`), keep muted-teal costumes (`faust`) completely untouched, and softly rebalance vivid teal eyes (`axl`) toward cyan (`g <= max(r,b) + 8`) rather than erasing them.
  - When a partial wave stops cleanly due to daily quota (`4 / 6`), ship the clean assets + update `docs/standee-audit-report.md` with the exact remaining wave split so the next session resumes without losing state or re-generating completed fighters.
- **What to Avoid Next Time**:
  - Never retry hard daily `resource_exhausted` quota errors in a loop, and never run blind global color-deletion scripts over eye irises or teal garments without coordinate verification.

### Pitfall 38: `base.hitstopTriggerU: 0.17` Freezing Melee Attacks Still Inside `coil_low` / `recoil_guard`
- **What Happened**:
  1. `applyStatKeywordModifiers` (`game/standees.js`) defaulted `choreo.hitstopTriggerU = 0.17` whenever `cardStats` did not supply a slower speed band, and `startChoreography` (`game/standee-stage.js`) evaluated `choreo.hitstopTriggerU != null ? choreo.hitstopTriggerU : defaultTriggerU`.
  2. Moves whose `frameSequence` entered `strike_extend` or `spell_channel` later (`gilius_iron_beard_overhead` at `0.18`, `dive` at `0.18`, `ax_barbarian_parry` at `0.20`, `gilius_storm_brace` at `0.24`) inherited `0.17`, causing hitstop to freeze the attacker mid-windup on `coil_low` or `recoil_guard` instead of on peak extension.
- **What We Learned to Do**:
  - In `startChoreography` (`game/standee-stage.js`), derive `defaultTriggerU` directly from `choreo.frameSequence`: find the first `strike_extend` or `spell_channel` step and compute `defaultTriggerU = Math.max(0.17, strikeStep.at + 0.02)`, then clamp `resolvedTriggerU = Math.max(choreo.hitstopTriggerU != null ? choreo.hitstopTriggerU : 0.17, defaultTriggerU)`.
- **What to Avoid Next Time**:
  - Never let a fallback `0.17` on `choreo.hitstopTriggerU` override a later `strike_extend` / `spell_channel` keyframe timestamp; hitstop deferral must always honor the actual strike frame entry plus a `+0.02` safety margin.

### Pitfall 39: `ga_weapon_slash` Firing During Windup, Portrait-Width Clamp & Mirror-Angle Sweep Direction
- **What Happened**:
  1. `ga_weapon_slash` originally started at `t = 0` while `activeFk` was still `'coil_low'` (with `weaponTip` tucked behind the fighter's head), capped ellipse radius `rx` against portrait `v.width * 0.44` (~50 px), and eased `wipe` linearly from `0`, making `ax_broadsword_slash` and `gilius_iron_beard_overhead` draw backward, undersized, or stalled arcs.
  2. When facing left (`dir < 0`), slow early `wipe` during stalled windup rendered only the leading upper segment (`fullA1` downward), leaving a small disconnected arc floating above the defender's head.
- **What We Learned to Do**:
  - Gate `ga_weapon_slash` with `stillWindingUp` while `activeFk` is `'coil_low'` or `'recoil_guard'` (up to `v.elapsed < v.duration * 0.78`), latching `v._slashStartElapsed` only once the fighter enters the strike frame.
  - Size `reachRadius` from rendered fighter height and `reachPx` (`Math.max(isLunge ? 88 : 96, Math.min(188, Math.max(v.height * 0.62, (v.reachPx || 140) * 0.66)))`), use tightened `ry = v.height * 0.44` and `cy = baseGY - v.height * 0.44` for `isOverhead`, accelerate `wipe = Math.min(1, 0.45 + st * 5.2)`, align `cx = tipPt.x - dir * rx * 0.66`, and render a tapered filled crescent smear polygon plus blazing rim stroke, white-gold glint, echo arc, and directional edge sparks.
- **What to Avoid Next Time**:
  - Never start weapon crescent smears on frame `0` when the strike uses a windup `coil_low` keyframe, and never clamp melee slash radii to portrait `v.width`.

### Pitfall 40: `renderCanvas2DFallback` Portrait Squish, Off-Target `ground_crater` & Arena-Top Sky Overflow Over HUD
- **What Happened**:
  1. `renderCanvas2DFallback` (`game/standee-stage.js`) drew cached strike frames using portrait dimensions instead of calling `resolveActiveFrameSize(f, frameKey, _sizeOut)`, squishing landscape `1024×572` `strike_extend` poses into portrait boxes on fallback paths.
  2. `ground_crater` spawned at attacker origin `v.x` rather than defender impact `v.targetX` on lunging body-check moves (`ax_flying_tackle`, `gilius_dwarven_headbutt`, `gilius_dwarven_tackle`).
  3. `ga_volcano_eruption`, `ga_earthshaker`, and `ga_thunderheads_wrath` allowed `arenaTop` / `skyY` and tall plumes/halos to extend above `boardBounds.top` onto the Fighter HUD bar, while caster lightning centered at `v.x` covered Gilius's face and `ga_earthshaker`'s leftmost basalt spire overlapped Ax Battler.
- **What We Learned to Do**:
  - Always resolve frame dimensions via `resolveActiveFrameSize(f, frameKey, _sizeOut)` in `renderCanvas2DFallback`, set `atTarget: true` on lunging impact `ground_crater` VFX, clamp `arenaTop` / `skyY` cleanly inside the stage (`boardBounds.top + 8..14`), start `ga_earthshaker` spires at `v.x + v.facingSign * 64` ahead of Ax Battler, and target Gilius's caster bolt onto his raised weapon (`v.x - v.facingSign * 10`, `v.groundY - v.height * 0.72`).
- **What to Avoid Next Time**:
  - Never draw sky halos, mushroom crowns, or spire tips past `boardBounds.top` where they collide with UI HUD bars, and never place caster lightning or ground eruptions directly over the attacker's face.

### Pitfall 41: Applying `wholeSpinRad: 2π` to 16:9 Landscape `strike_extend` Breakouts & Mount Removal Discipline
- **What Happened**:
  1. Assigning `wholeSpinRad: Math.PI * 2` to Ax Battler's horizontal leaping `1024×572` `strike_extend` frame (`ax_chicken_leg_bizarrian`) flipped him upside-down nose-first into the arena floor mid-animation in live Chromium screenshots.
  2. Removing all mount summons (`axbattler_chicken_leg` deleted from `STAGE_SUMMONS`, `preloadForMatch`, `standee-stage.js`, and disk `public/assets/standees/summons/axbattler_chicken_leg.webp`; `gilius` mount-free) risked breaking `tests/golden-axe.test.ts` or Exceed deck lookups if the underlying card ID in `game/cards.js` were renamed.
- **What We Learned to Do**:
  - Replace full-body `2π` spins on wide landscape `strike_extend` frames with an upright airborne vault (`hopHeight: 54`, `wholeSpinRad: 0`), `coil_low → strike_extend → recoil_guard → idle` sequence, golden overhead `ga_weapon_slash`, afterimages, and `BARBARIAN BLITZ!!` headline (`game/playback.js`).
  - Keep canonical card IDs (`ax_chicken_leg_bizarrian`) intact in engine card definitions while clearing `stageSummon: null` and removing summon assets/preload entries, enforcing `stageSummon ?? null === null` across all 15 cards of both fighters in `tests/standees.test.ts`.
- **What to Avoid Next Time**:
  - Never apply `wholeSpinRad: 2π` to horizontal leaping landscape `strike_extend` frames (always inspect mid-animation Chromium frames), and never break card keys when detaching mount visuals.

### Pitfall 42: Socket/Zone Coverage (`resolveStrikeSocketName` / `inferImpactZone`) & Live Browser Verification Mechanics
- **What Happened**:
  1. `resolveStrikeSocketName` (`game/standees.js`) routed Golden Axe fighters to `'weaponTip'` for all non-`grasp` moves, mis-anchoring unarmed headbutts and tackles (`gilius_dwarven_headbutt` needs `'head'`; `gilius_dwarven_tackle` and `ax_flying_tackle` need `'chest'`). Likewise `inferImpactZone` needed explicit entries for `ax_earth_tremor` (`'low'`), `gilius_iron_beard_overhead` / `ax_chicken_leg_bizarrian` (`'overhead'`), and Golden Axe Ultras (`'projectile'`).
  2. During live `playwright-cli` inspection, querying `G.p1` failed because `G` is a `GameController` exposing board state via `G.engine.P('p1')` / `G.engine.P('p2')`; furthermore, code edits to `game/` are not reflected in the built `exceed_poc.html` artifact until `compile_applet` regenerates the bundle.
- **What We Learned to Do**:
  - Add unit tests in `tests/standees.test.ts` verifying `resolveStrikeSocketName`, `inferImpactZone`, `stageSummon: null`, `atTarget`, and choreography outputs for every Special and Ultra of Ax Battler and Gilius.
  - Initialize live Chromium harness matches via `pendingChar` / `pendingAiChar` + `startGame(...)`, pause and step deterministically with `StandeeStage.setLabTimeControl({ paused: true })`, `StandeeStage.stepLabFrame(1/60)`, and `StandeeStage.triggerChoreography(...)` to screenshot exact mid-strike frames (v1 → fix → v2 → fix → v3), always rebuild via `compile_applet` before final checks, and clean `.playwright-cli/` artifacts afterward.
- **What to Avoid Next Time**:
  - Never assume melee sockets default cleanly to `'weaponTip'` for body-check specials, never evaluate live-browser harnesses against stale bundles without rebuilding, and never skip mid-motion screenshot inspection across `playwright-cli` iterations.

---

## 3. Quick Reference Checklist for Future Standee Additions

| Do This Next Time | Avoid This Next Time |
| :--- | :--- |
| **Enforce the Universal Zero Baked-In VFX Rule (`vfxPolicy: 'procedural_exceed_only'`)** on every standee and animation frame: 100% pure character anatomy & clothing on `#FFFFFF` (or `#00D856` chroma-green for white/silver-clad fighters). | Baking fire, ki, lightning, glowing fists, or motion-blur ribbons into standee JPEGs/PNGs. |
| **Gate elemental Normal-attack VFX and ambient rim glow to Exceeded state (`exceeded: true`)**, keeping Normal-state basic attacks grounded (`physical_sweep_dust`, `physical_cross_snap`). | Turning every un-Exceeded basic punch or sweep into a neon particle explosion that leaves nowhere to escalate when Exceed triggers. |
| **Author multi-frame Paradigm 2 keyframes (`sweep_windup`, `sweep_active`, `cross_strike`, `cross_retreat`) with per-frame `uvSockets`** when limb topology changes radically from `idle`. | Relying solely on 4-Knot Spine shear to fake a horizontal floor sweep or tucked backflip from a standing idle pose. |
| **Use `spinPlane: 'horizontal_flare'` (Y-axis cosine turn)** for grounded spinning kicks/sweeps, and reserve `spinPlane: 'xy'` for high airborne somersaults (`hopHeight >= 30 px`). | Rotating a grounded standee in the 2D XY plane where head and boots clip below the arena floor. |
| **Inspect raw artwork first** (`view_file`) to measure exact `(uCoord, hCoord)` UV sockets for hands, feet, weapons, and shoulders on every frame. | Guessing world-space socket offsets (`width * 0.25`, `height * 0.62`) without checking the actual pose silhouette. |
| **Evaluate all VFX sockets through `computeDeformedMeshVertex`** so flames, lightning, and weapon trails move with the 4-Knot Spine and spring. | Drawing VFX at rigid `(f.x + dx, f.groundY - dy)` coordinates that detach when the character crouches, lunges, or flips. |
| **Compute `anchorXRatio` from the `35%..65%` pelvis/torso band** on every frame and keep the `feet` knot (`h = 0`) strictly pinned on grounded poses. | Centering on the full image bounding box `(minX + maxX) / 2` or letting the feet knot slide off `.standee-ground-ring`. |
| **Decouple pure math kernels (`StandeeRigMath`, `matteStandeeRgba`, `resolveStandeeChoreography`)** and unit-test them via `node:test` (`tests/standees.test.ts`). | Embedding animation math inside DOM/WebGL closures where regressions can only be caught manually in a browser. |
| **Audit every generated Action Frame at high resolution** (2 arms/2 legs, zero baked ink motion lines, distinct windup vs. active silhouette) and re-verify `uvSockets` against the baked `478×640` file. | Approving Action Frames at thumbnail size or shipping three-arm/socket-drifted frames. |
| **Declare a `visualProfile` on every `FIGHTER_STANDEES` entry** (neutral default fallback) and add explicit particle branches for every projectile style. | Using `if (isFighter) ... else '#38bdf8'` chains that leak Ryu's cyan onto new fighters. |
| **Follow the VFX Escalation Law** (`innateElemental: true` + `visualIntensity: 0.45..0.55` Innate → `1.0` Exceeded), dispatch `spawnStageVfx` on `range` whiffs, and keep the VFX-type exhaustiveness test green. | Faking `isExceeded: true` on Innate Specials or emitting unhandled `vfx.type` strings. |
| **Sync `standees.js`, `standee-stage.js`, and `game/playback.js` together**: route sockets via `getFighterSocketPoint` (`weaponTip`, `head`), preserve ground-wave `startY` on release, and register projectile palettes & Ultra/projectile step delays. | Leaving `playback.js` to draw melee beams over projectiles or cut off `0.9s–1.1s` Ultras at `660ms`. |
| **Keep `scripts/prematte-standees.mjs` capped at `MAX_CANVAS_HEIGHT = 640` (width `<= 1024`)** and prune unused WebGL attributes (`a_uv1`) and metadata (`slashRel`, `fallbackType`). | Allowing offline bake scripts to drift from runtime resolution limits or leaving dead vertex stride/fields behind. |
| **Give crouched/lunging Breakout Frames a per-frame `heightScale` and route mesh, sockets, `slideReach`, and `spawnAfterimage` through `resolveFrameRenderSize`.** | Scaling a crouched `1024×576` frame to `1.0 × standingHeight` or capturing portrait `f.width` inside `spawnAfterimage`. |
| **Set `dynamicLunge: false` on planted Caster spells (`isCaster: true`, `lungePx <= 0`)** and verify `computeDynamicLungeOffset` returns `<= 0`. | Relying on `lungePx: 0` when spreading from `attackBase` with `dynamicLunge: true`. |
| **Wire every helper (`computeAsymmetricAttackCurve`, `shadowScale`, `sfFrozen`, `microTremorPx`, `cardStats`) live in `standee-stage.js` and enforce perpendicular minimum width on weapon ribbons.** | Leaving tested helpers uncalled ("dead wires") or assuming horizontal sword thrusts sweep tall quad ribbons. |
| **Test `Engine` telemetry (`stunned`, `repositioned`, `wallSlammed`) with real `resolveStrikeSteps` runs** and recurse into `summons/` in asset tests. | Relying on `src.includes(...)` grep checks or flat `readdirSync` loops that fail on `public/assets/standees/summons/`. |
| **Gate `drainPendingFx()` deferral & `_pendingAiCallback()` on `StrikePlaybackController.isPlaying()`** and drive step delays via `StandeeStage.estimateStepDurationMs()`. | Checking only `this.mode === 'strike_result'` (breaks under default `pauseAfterStrike: false`) or hardcoding phase timeouts. |
| **Freeze `renderVfxLayer` (`sfFrozen ? 0 : dt`) during Superfreeze**, defer `hit`-phase knockback (`pendingHitMove` for both `att` and `def`, syncing `f.space`), and emit `OnStrikeCast` even when `releaseAtSec <= 0`. | Letting VFX/projectiles advance under the Superfreeze banner or sliding victims away before visual contact. |
| **Use Socket-Targeted Lunge (`computeSocketForwardPx`) with a `minBodyClearance` floor**, enforce Whiff Clearance, and anchor `ga_weapon_slash` leading edge at `tipPt.x`. | Using blind `reachBridge` caps, centering huge slash arcs directly on `weaponTip`, or overlapping torsos on Range 3 `Spike`. |
| **Clear stage overlays on `!isPlaying || !boardEl`**, check `s.actor === secondId` in `timelineBarHTML`, and label magical spells distinctly (`ARCANE SURGE!!`, `FLAME IMPACT!!`). | Leaving Superfreeze/VFX over Game-Over modals or showing `STUNNED / SKIPPED` on the wrong fighter. |
| **Audit canonical source footage before coding franchise Ultras** and switch to `'source-over'` inside `c.save()`/`c.restore()` for painted props and billowy Arcade smoke/steam plumes. | Improvising non-canon flourishes (floating axe rings) or drawing opaque smoke/pots under `stageVfx`'s inherited `'lighter'` composite mode. |
| **Copy `image-generator` `.jpg` outputs from the artifact dir, run `prematte-standees.mjs --files "..." --out-json ...`**, and visually inspect final `.webp`s to measure `uvSockets` (especially `head` below raised hands). | Asking `image-generator` to save repo `.png`s directly, running global `prematte-standees.mjs`, or assuming `headTopRatio` matches `uvSockets.head`. |
| **Preload shared **Stage Summons** (`tyris_magic_potion`) for every consuming fighter key** and draw shared cast-startup VFX before any painted-summon early-return `continue`. | Preloading shared summons only under their original fighter or placing `if (hasPaintedSummon) continue` ahead of startup overlays. |
| **Use `.\node_modules\.bin\tsx.cmd` (or `npx.cmd`) in Windows PowerShell 5.1** and verify `$?` alongside `$LASTEXITCODE`. | Calling bare `npx` (`npx.ps1`), where a `PSSecurityException` leaves a stale `$LASTEXITCODE = 0` from the previous native command. |
| **Match reference physique (`chunli_standee.webp` + `ryu_standee.webp` for athletic female fighters)** and verify 2 clearly separated arms, 2 hands, and accurate rear-hand weapons on a dark-checker socket contact sheet. | Cloning Ryu's male bodybuilder frame onto female fighters, shipping occluded 1-arm poses, or missing rear-hand weapon geometry (e.g., straight stick vs. T-handled tonfa). |
| **Check `anchorXRatio` visually against the pelvis** (recentering + co-adjusting `muzzleRel`/`impactRel` when rear props skew it), calibrate `heightScale` via both `effH` and `bodyH`, delete `src/assets/` immediately, and run a pixel `greenSpill`/`whiteFringe`/socket-alpha scan. | Accepting prop-skewed `anchorXRatio < 0.44`, letting high-`visFrac` frames overshoot taller peers, putting green-clad fighters on `#00D856`, or leaving empty `src/assets/` directories behind. |
| **Inspect every batch contact sheet for extra-limb artifacts before registration**: immediately delete & defer torso-overlapping 3-arm generations (`taokaka`) and always zoom-check any open-space surgical cleanup (`nu13`) so rectangular erasures never clip lower limbs. | Registering a 3-arm fighter into `FIGHTER_STANDEES` or applying unverified pixel-mask erasures without before/after zoom QA. |
| **Clamp `resolvedTriggerU >= Math.max(0.17, strikeStep.at + 0.02)`** in `startChoreography` and hold `ga_weapon_slash` (`stillWindingUp`) until leaving `coil_low` / `recoil_guard`, sizing slash ellipses from rendered `v.height` / `reachPx`. | Letting default `0.17` `hitstopTriggerU` freeze late `strike_extend` windups, firing weapon smears during windup, or clamping slash arcs to portrait `v.width`. |
| **Resolve canvas sizes via `resolveActiveFrameSize` in `renderCanvas2DFallback`**, spawn lunge craters with `atTarget: true`, keep `arenaTop`/`skyY` inside `boardBounds.top + 8..14`, and never apply `wholeSpinRad: 2π` to landscape `strike_extend` leaps. | Squishing `1024×572` strike frames in fallback draws, bleeding Ult halos over the Fighter HUD, covering caster faces with lightning/spires, or flipping horizontal leap frames upside-down mid-air. |
| **Map unarmed headbutt/tackle sockets (`'head'`, `'chest'`) in `resolveStrikeSocketName` & zone cases in `inferImpactZone`**, keep card IDs intact when setting `stageSummon: null`, and capture mid-strike Chromium frames via `StandeeStage.setLabTimeControl` + `stepLabFrame`. | Routing tackles to `'weaponTip'`, dropping card IDs when removing mounts, or closing animation work without pausing and visually inspecting mid-motion browser screenshots. |
