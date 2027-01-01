# 2027-01-01 Full-Roster Standee, Choreography & Metadata Audit Experience

Engineering field notes and fix log from our cross-cutting audit across **all 94 fighters**, **124 WebP standee frames**, **47 VFX renderers**, native DSL exports, and app metadata in *Exceed Revival*.

> **Companion Docs:**
> - Gameplay differential audit: [`./full-roster-94-audit-experience.md`](./full-roster-94-audit-experience.md)
> - Standee audit catalog: [`./standee-audit-report.md`](./standee-audit-report.md)
> - Animation lessons learned: [`./standee-animation-lessons-learned.md`](./standee-animation-lessons-learned.md)

---

## 1. Executive Summary

While checking the codebase end-to-end after reaching **94/94 fighters** and **124 WebP standee frames**, our test runs and automated VM/Chromium sweeps uncovered **eight distinct classes of errors and illogical wiring** — along with three potential false positives that we explicitly verified and cleared.

All real bugs were resolved, hardened into automated regression gates inside `tests/standees.test.ts`, and verified in both Node VM sandboxes and live headless Chromium (`<canvas>` pixel extraction + console/page error checks).

---

## 2. Concrete Errors & Illogical Things Fixed

### 1. Stale Native Card DSL Snapshot (`native/generated/card-dsl.json`)
- **Symptom:** `tests/native-protocol.test.ts` immediately failed with `card-dsl.json is stale` when run before manual regeneration.
- **Fix:** Regenerated `native/generated/card-dsl.json` via `npm run native:export-roster -- --check` and re-verified `native-protocol.test.ts` (`4/4` PASS).

### 2. Default Choreography Fallback Leaks Affecting All 86 Generic-Rig Fighters (`game/standees.js`)
- **Root cause:** `resolveStandeeChoreography` gated some branches only by card key (`sweep`, `cross`) or omitted `isRyu` in the default fallback ternaries for `prepare` (`ryu_headband_focus`) and `boost` (`ryu_ki_install`), while `hit_attack` threw `throw_slam` and `piercing_kick` with Ryu-prefixed identifiers (`ryu_seoi_nage`, `ryu_side_kick`) and routed generic-rig fighters onto Ryu-only action frames (`cross_windup`, `cross_strike`, `sweep_windup`, `sweep_flare`, `sweep_active`, `cross_retreat`) or Ryu-only Denjin VFX (`ryu_hadoken`).
- **Fix:**
  - Gated `sweep` cleanly via `if (isRyu)` and `cross` via `if (isRyu || isKen)` in `hit_attack` so generic 1-frame standees use kinetic lunge/retreat procedural poses on `idle` instead of referencing nonexistent frames.
  - Replaced leaked `ryu_*` `poseKind` defaults with neutral generic names (`prepare_focus`, `boost_install`, `throw_slam`, `piercing_kick`) across `prepare`, `boost`, and `hit_attack`.
  - Audited every `(fighter × commonNormals + specials × 10 phases)` combination across all 94 fighters in `tests/standees.test.ts`, guaranteeing `0` nonexistent frame references, `0` `poseKind` leaks, and `0` VFX leaks.

### 3. Faust's Off-Pixel `weaponTip` Socket (`game/standees.js`)
- **Root cause:** After Faust's standee was upgraded to his canonical giant polearm scalpel (`640×640`), `faust.frames.idle.uvSockets.weaponTip` (`{ normX: 0.90, h: 0.98 }`) sat 4–7 pixels outside the transparent alpha silhouette (`alpha = 0`), causing tip sparks and weapon smears to spawn in empty air.
- **Fix:** Sampled surrounding pixels via headless `<canvas>` alpha readback and snapped `weaponTip` onto `{ normX: 0.911, h: 0.969 }` (`px = 582, py = 20`, `alpha = 255`). Confirmed `0 / 124` off-pixel sockets roster-wide across all 124 frames in Chromium.

### 4. Under-Matched Strike Sockets (`resolveStrikeSocketName`) & Impact Zones (`inferImpactZone`)
- **Symptom:** More than 30 kick, knee, stomp, heel, dropkick, wheel, and spin-kick cards (`spinning_bird_kick`, `flash_kick`, `tiger_knee`, `knee_bash`, `tatsumaki_zankukyaku`, `liukang_bicycle_kick`, `goro_telestomp`, `johnnycage_shadow_kick`, `poison_shocking_heel`, `roo_kangaroo_dropkick`, etc.) fell back to `leadHand` instead of `leadFoot` because `resolveStrikeSocketName` only matched bare `sweep` / `kick` / `axe_kick` substrings. Similarly, `inferImpactZone` missed non-literal lows (`ice_slide`, `low_kick`), overheads (`overhead`, `stomp`, `crush`, `dive`, `pounce`), uppercuts (`upper`, `flash_kick`, `rising`), and projectiles (`shot`, `boom`, `bolt`, `beam`, `cannon`, `spear`, `kunai`, `fan`, `blade`).
- **Fix:** Expanded both helpers in `game/standees.js` with full-roster keyword coverage while preserving weapon-fighter precedence (`blade`, `axe`, `halberd`, `scythe`, `spear`, `staff`) and specific character overrides.

### 5. Ken's Partially Unused 9-Frame Standee Rig (`game/standees.js`)
- **Symptom:** Ken already shipped 9 calibrated WebP frames (`idle`, `cross_windup`, `hadoken_windup`, `cross_strike`, `cross_retreat`, `sweep_windup`, `sweep_flare`, `hadoken`, `metsu_hadoken`) — matching Ryu's depth prior to Breakout poses — yet several of Ken's lifecycle phases (`prepare`, `boost`, `exceed`, `reveal`, `before`, `range` whiff, `hit_defend`, `stunned`) and Specials/Ultras (`shoryuken_ken`, `shinryuken`, `tatsumaki_ken`, `guren_senpukyaku`, `axe_kick`, `knee_bash`, `grasp`, `assault`, `dive`, `spike`) fell back to `idle`.
- **Fix:** Wired Ken's existing 9-frame rig cleanly across his full 15-card move list and lifecycle phases (`cross_windup` prep/reveal/grasp windup, `hadoken_windup` boost/exceed/shoryuken windup, `sweep_flare`/`cross_strike` for multi-hit kicks/knees/uppercuts, and `cross_retreat` for blocks/whiff recovery/stunned), preserving his crimson-flame palette and distinct pose kinetics from Ryu.

### 6. Eight Custom Ultras Missing `superfreeze` (`game/standees.js`)
- **Symptom:** Auditing every `c.type === 'ultra'` card across `CHARACTERS[id].specials` revealed 8 custom-choreographed Ultras with `superfreeze` omitted:
  - `ken`: `shinryuken`, `guren_senpukyaku`
  - `cammy`: `gyro_drive_smasher`, `cqc`
  - `zangief`: `siberian_blizzard`, `ultimate_atomic_buster`
  - `deathadder`: `deathadder_crushing_judgment`, `deathadder_wrath_of_the_golden_axe`
- **Fix:** Added character-themed `superfreeze` payloads (`cardName`, dramatic accent tint, `focusYOffset`) to all 8 Ultras, consistently gated behind `!reduced` so accessibility/fast modes remain crisp.

### 7. Stale `"41 fighters"` Copy in App Metadata & Orphaned `.qa_tmp/` Screenshots
- **Symptom:** `/metadata.json` and `/index.html` (`<meta name="description">`, `og:description`) still advertised `"41 fighters"`, and `.qa_tmp/` held 12 orphaned scratch PNGs from a previous QA session.
- **Fix:** Updated `"41 fighters"` → `"94 fighters"` in `metadata.json` (keeping `"name"` intact) and `index.html`, and deleted `.qa_tmp/`.

### 8. Nested Ternary Parenthesis Bug Caught by Verification (`game/standees.js`)
- **Lesson learned:** Adding `(isRyu ? ... : ...)` inside deeply nested 7-level ternaries for `prepare` and `boost` left each line missing one closing parenthesis (`SyntaxError: Unexpected token ';'`). Checking raw syntax immediately with `node --check game/standees.js` pinpoints exact line numbers in milliseconds without waiting for bundle/VM loads.

---

## 3. False Positives Investigated & Cleared

1. **Green chroma check on Gilius and Laura:** Flagged low-alpha green-channel hues during raw RGBA scans, which turned out to be intentional emerald armor/outfit trim with `alpha = 255` and zero `#00D856` backdrop bleed (`greenSpill = 0`).
2. **Per-frame 16:9 Breakout `aspectRatio` (`ryu.sweep_active`, `ryu.side_kick`, Golden Axe `strike_extend`):** Checked `StandeeRigMath.resolveFrameRenderSize` — the renderer already computes width from each frame's `calibration.width / calibration.height` rather than hardcoding the idle aspect ratio, so switching between `478×640` portrait frames and `1024×572` horizontal breakout frames never squashes sprites.
3. **VFX exhaustiveness (`47 / 47` types):** Verified every emitted `vfx.type` in `resolveStandeeChoreography` has a live handler inside `HitParticleEngine` with zero dead/orphaned VFX keys.

---

## 4. What It Felt Like Auditing a Mature 94-Fighter System

The contrast between **manual spot checks** and **orthogonal VM sweeps** was night and day:

- **VM cross-product assertions are indispensable for shared choreography resolvers:** Hand-testing Ryu, Ken, Cammy, Zangief, and the Golden Axe quartet hides fallback leaks that only fire when fighter #57 (`sagat`) plays `sweep` or fighter #82 (`aba`) hits `prepare`. Running `94 fighters × 23 cards × 10 phases` (`~21,600` choreography resolutions) takes **~200 ms** in `node:test` and makes leaks impossible to hide.
- **Cross-realm `vm.runInContext` pitfall in Node `assert/strict`:** Node 22's `assert.deepEqual` is `deepStrictEqual`, which rejects comparing a VM-created empty `[]` against a host-created `[]` (`Object.getPrototypeOf` mismatch!). Serializing the VM audit report through `JSON.parse(JSON.stringify(...))` inside `tests/standees.test.ts` makes VM assertions clean and exact.
- **Real `<canvas>` decode vs. header inspection:** Parsing VP8X chunks catches dimension/alpha-flag bugs statically, while headless Chromium `drawImage` + `getImageData` proves every calibrated `uvSockets` coordinate lands on an actual opaque WebP pixel after browser decoding.

---

## 5. Verification Summary

- `npm run native:export-roster -- --check`: regenerated `native/generated/card-dsl.json`; `tests/native-protocol.test.ts` (`4/4` PASS).
- `npm run build:game`: rebuilt `exceed_poc.html` cleanly.
- Core test suites (`tests/standees.test.ts`, `tests/standee-lab.test.ts`, `tests/native-protocol.test.ts`, `tests/custom-fighters-audit.test.ts`, `tests/portraits.test.ts`, `tests/exceed.test.ts`, `tests/golden-axe.test.ts` + `roster-consistency.test.ts`, `cammy-ultras.test.ts`, `ryu-hadoken-audio.test.ts`, `strike-preview.test.ts`, `worker-live-boundary.test.ts`, `i18n.test.ts`, `howtoplay.test.ts`): **all passing** (including `94/94` in `tests/standees.test.ts` and `71/71` across the companion suites).
- Headless Chromium CDP check (`exceed_poc.html`): `94` fighters, `124` standee frames decoded, **`0` off-pixel sockets** (`faust.idle.weaponTip` verified at `(582, 20)` with `alpha = 255`), and **`0` console/page errors**.
