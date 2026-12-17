# 41-Fighter Open-Palm & Camera-Grab Lore Audit and Correction Plan

**Audit Date:** 2026-12-08  
**Scope:** Full visual and lore evaluation of all **41 / 41** locked `1:1` Fighter Portraits (`assets/portraits/raw/*.jpg`) against each character's canonical fighting style, personality, weapon choreography, and [`docs/character-portrait-creation-guide.md`](./character-portrait-creation-guide.md) (§1 #4, §3.4, §7.2 Firewall #3 — *"Varied, Character-Authentic Two-Hand Choreography: Open Palms Must NOT Be Universal"*).

---

## 1. Root Cause — How the "Open-Palm Camera-Grab" Epidemic Happened

As documented in [`docs/portrait-1to1-audit-and-corrections.md`](./portrait-1to1-audit-and-corrections.md) (§3.5) and [`docs/character-portrait-creation-guide.md`](./character-portrait-creation-guide.md) (§7.2 #7–#8), Batches 25–29 over-applied an anatomy-verification shortcut: prompting *"an empty unobstructed open 5-fingered palm thrust toward the 35mm lens in 1.4× foreshortening"* to make digits easier to count without weapon-hilt thumb occlusion.

While Batch 35 removed the generic "Doctor Strange" circular wrist rings (`hakumen`, `ragna`, `jacko`, `nu13`) and Batches 41–42 fixed `cammy`, `leo`, `millia`, `anji`, and `guile`, **the underlying splayed camera-grab hand pose remained baked into several non-grappler, weapon-master, trickster, and stoic characters** — making samurai, pirate anchor-swingers, coffin-wielding defense secretaries, playful Servant kickers, and aloof sword commanders reach out and claw at the viewer like Zangief or Potemkin.

---

## 2. Full 41-Fighter Triage Matrix

Every fighter in the 41-character roster was visually audited directly from `assets/portraits/raw/*.jpg` and classified into four tiers:

| Tier | Verdict | Count | Fighters | Summary |
| :---: | :--- | :-: | :--- | :--- |
| **Tier 1** | **Worst Offenders — Severe Lore/Nature Contradiction (Redraw Required)** | **6** | **`goldlewis`**, **`hakumen`**, **`may`**, **`jacko`**, **`ramlethal`**, **`nu13`** | Giant foreshortened splayed camera-grab palm directly contradicting canonical weapon mastery, playful/stoic temperament, or fighting identity (plus screaming brawler faces on stoic `ramlethal` and serene `nu13`). |
| **Tier 2** | **Secondary / Borderline Open-Palm Remnants (Monitor / Future Polish)** | **5** | `ragna`, `zato1`, `testament`, `nagoriyuki`, `faust` | Open or claw-spread off-hand has partial lore justification (*Soul Eater* claw, shadow puppet strings, blood/mist conjuration, tucked vampiric off-hand), though `ragna` (left-hand camera reach while resting *Blood-Scythe*) and `zato1` (screaming face + large foreground puppet hand) lean closer to the Batch 26–29 template. |
| **Tier 3** | **Canonically Earned Open Palms, Grabs, Claws & Gestures (Keep)** | **16** | `zangief`, `potemkin`, `tager`, `ryu`, `chunli`, `dan`, `mbison`, `akuma`, `taokaka`, `giovanna`, `happychaos`, `ino`, `ken`, `chipp`, `vega`, `cviper` | Hand pose is core canonical identity: grappler throws (`zangief`, `potemkin`, `tager`), palm projectiles (`ryu` *Hadouken*, `chunli` *Kikoken*, `dan` *Gadouken*), Psycho Power / *Satsui no Hado* (`mbison`, `akuma`), cat claws (`taokaka`), pointing dog command (`giovanna`), bullet toss (`happychaos`), guitar rock-flourish (`ino`), or rear martial balance hand paired with a primary clenched fist/claw (`ken`, `chipp`, `vega`, `cviper`). |
| **Tier 4** | **Zero Open-Palm Grab — Pure Weapon Grips, Fists & Seals (Keep)** | **14** | `anji`, `axl`, `baiken`, `bang`, `cammy`, `guile`, `jin`, `ky`, `leo`, `millia`, `noel`, `platinum`, `sagat`, `sol` | Clean clenched fists, two-handed/dual weapon grips, karate knife-hand chop (`guile`), or canonical Ninja *Kuji-in* hand seal (`bang`). |

---

## 3. Deep-Dive Evaluation of the 6 Worst Offenders (Tier 1)

### #1. `goldlewis` — Goldlewis Dickinson *(Guilty Gear -Strive-)* — **CRITICAL LORE CONTRADICTION**
- **Current Defect:** Lunges toward the lens with a massive `1.4×` foreshortened **bare open grappling hand reaching to grab the camera**, while casually parking his iconic Area 51 security coffin passively behind his right shoulder on a slack chain.
- **Why It Violates Nature & Lore:** Goldlewis Dickinson is **not** a bare-handed grappler like Zangief or Potemkin. His entire fighting identity in *Guilty Gear -Strive-* and Exceed is swinging the colossal 1,000-lb U.M.A. security coffin in eight-directional **Behemoth Typhoon** heavy arcs (and deploying area-denial security ordnance). Presenting him with a giant empty grabbing palm hides his defining weapon silhouette behind his neck and misreads his archetype immediately.
- **Correction Target:** **Two-handed *Behemoth Typhoon* coffin swing** — caught on a 12° Dutch tilt hefting and swinging the tapered hexagonal steel & hazard-striped Area 51 coffin diagonally forward/left with **both bare `5+5` hands firmly gripping the forged-iron chain and coffin grip**, neon-emerald/cyan alien energy bursting from the cracked lid amid fiery impact sparks, zero camera-grabbing open palm.

### #2. `hakumen` — Hakumen *(BlazBlue)* — **CRITICAL LORE CONTRADICTION**
- **Current Defect:** Thrusts his armored left hand straight at the viewer in a wide-open splayed force-palm (survivor of Batch 25's deleted circular cyan/crimson "Doctor Strange" wrist ring) while holding his massive six-foot *Interfectum Malus: Ookami* nodachi casually in one hand.
- **Why It Violates Nature & Lore:** Hakumen — *"the White Void, the Cold Steel, the Just Sword"* — is an austere, hyper-disciplined legendary samurai whose moveset revolves around **two-handed *Ookami* kenjutsu slashes** and composed *Zanshin* / *Yukikaze* counter stances. Reaching a giant empty splayed palm into the camera lens undermines both the physical weight of a 6-foot nodachi and his stoic sword-saint composure.
- **Correction Target:** **Two-handed *Ookami* nodachi *Yukikaze* counter-slash** — both `5+5` articulated satin-white/charcoal armored gauntlets firmly gripping the long diamond-wrapped hilt (right gauntlet behind the circular bronze *tsuba*, left gauntlet anchoring the lower hilt) driving **one** continuous straight/slightly curved gleaming steel nodachi diagonally from lower-left to upper-right with blazing white-silver and crimson steel counter-slash arcs.

### #3. `may` — May *(Guilty Gear -Strive-)* — **SEVERE LORE CONTRADICTION**
- **Current Defect:** Casually rests her giant ship's anchor behind her shoulder with one hand and shoves a **wide-open splayed black-gloved left palm** directly into the camera lens.
- **Why It Violates Nature & Lore:** May's defining comedic-heroic contrast is a petite, exuberant young pirate effortlessly **swinging a massive forged-iron ship's anchor** with both hands amid crashing ocean waves and *Mr. Dolphin* (*Totsugeki!*). Thrusting a splayed grappling palm at the camera has zero connection to her moveset, visually demotes her anchor to a background coat-rack prop, and makes her silhouette read like an energy-palm brawler instead of a heavyweight anchor-swinger.
- **Correction Target:** **Explosive two-handed ship's anchor swing** — both `5+5` black leather fingerless-gloved hands gripping the single physically coherent forged-iron ship's anchor (mooring ring & crossbar stock at upper-right, twin curved flukes surging forward in `1.35×` 35mm foreshortening toward lower-left) on a 12° Dutch tilt with a radiant joyful pirate laugh and churning turquoise ocean splashes.

### #4. `jacko` — Jack-O' Valentine *(Guilty Gear -Strive-)* — **SEVERE LORE CONTRADICTION**
- **Current Defect:** Her foreground right gloved hand lunges `1.5×` foreshortened directly into the lens as a **huge splayed monster-claw camera-grab** (leftover after Batch 35 deleted the glowing golden wrist ring around that hand).
- **Why It Violates Nature & Lore:** Jack-O' is a playful, acrobatic, whimsical trickster who commands, bounces, and **kicks her round Servant minions** around the stage. A giant menacing claw-hand lunging into the viewer's face completely clashes with her bubbly trickster personality and reads like a villainous horror-grappler pose.
- **Correction Target:** **Playful acrobatic Servant-launch pose** — buoyant 12° Dutch-tilted mid-air pose with her `5`-fingered left gloved hand playfully cradling/balancing her round white-and-orange metallic *Servant* orb at shoulder height ready to toss it, and her `5`-fingered right gloved hand **clenched in an energetic playful fist pumped forward at chest level** (`L:5 / R:5`), mischievous open grin, tilted smooth ceramic jack-o'-lantern mask, and warm orange-gold ember trails.

### #5. `ramlethal` — Ramlethal Valentine *(Guilty Gear -Strive-)* — **SEVERE LORE & TEMPERAMENT CONTRADICTION**
- **Current Defect:** Thrusts her bare bandage-wrapped left hand straight into the camera in a **giant `1.4×` foreshortened wide-open claw-grab** while screaming wide-mouthed like a furious berserker.
- **Why It Violates Nature & Lore:** Even our own Creation Guide (`docs/character-portrait-creation-guide.md` §2.4) classifies Ramlethal under **"Aloof / Detached / Razor-Stoic"**. She is calm, quiet, and deadly — commanding her two colossal emerald-seamed greatswords (*Velva & Venus*) with poised detachment rather than screaming and lunging bare hands at the viewer's face.
- **Correction Target:** **Stoic, regal dual-greatsword command** — calm, piercing golden-amber eyes under sleek level brows with a composed closed-lip expression (zero berserker roar), authentic low rounded dome white plush hood-cap with dark-charcoal/gold visor bill and symmetric white/emerald drooping rabbit-ear flaps, **exact 2 colossal beveled dark-slate emerald-seamed greatswords** cleaving diagonally across the wings, with her foreground bare `5`-fingered right hand gripping the wrapped hilt of her lower greatsword and her left bare `5`-fingered hand held in a poised, compact coiled/collar-side gesture (`L:5 / R:5`).

### #6. `nu13` — ν-No. 13 *(BlazBlue)* — **SEVERE LORE & TEMPERAMENT CONTRADICTION**
- **Current Defect:** Lunges a **massive foreshortened splayed gloved hand** straight at the camera lens (survivor of Batch 27's deleted cyan/red wrist ring) paired with an angry open-mouthed brawler yell.
- **Why It Violates Nature & Lore:** ν-No. 13 is a cold, ethereal, mechanical-angelic **Murakumo Unit** long-range zoner (*Sword Summoner*) who levitates serenely and directs storms of floating blades with eerie poise and precision — never brawling at point-blank range with a roaring face and grappling palm.
- **Correction Target:** **Ethereal telekinetic Murakumo blade-command** — levitating on a 12° Dutch tilt amid an asymmetric diagonal storm of 5 gleaming white-silver/cyan Murakumo broadswords, pale porcelain dewy face with blazing crimson eyes (left eye visible through translucent cyan HUD visor) and an **icy, eerily serene closed-lip gaze**, right dark-navy `5`-fingered gloved hand posed in a **graceful slender two-finger sword-directing point** (index + middle extended together, other digits cleanly tucked) and left `5`-fingered gloved hand tucked gracefully across her collar/chest in a poised valkyrie guard (`L:5 / R:5`).

---

## 4. Secondary / Borderline Notes (Tier 2 — Documented, Not Blocking)

| Fighter | Current Hand Pose | Why Ranked Below Tier 1 | Future Optional Polish Direction |
| :--- | :--- | :--- | :--- |
| **`ragna`** | Right hand rests *Blood-Scythe* on shoulder; left gloved hand reaches forward with dark-crimson *Seithr* shadow-flames. | Ragna canonically uses dark *Soul Eater* claw attacks (`Dead Spike`, `Soul Eater`), so the Seithr claw hand has partial lore basis, though it still inherits Batch 29's camera-reach silhouette. | Two-handed overhead *Blood-Scythe* swing or right-arm Azure Grimoire focus. |
| **`zato1`** | Both black-gloved hands splayed pulling crimson shadow threads to conduct Eddie, paired with an open-mouthed shout. | Pulling puppet strings with spread fingers is mechanically faithful to a puppet-master, though his screaming expression is warmer/louder than his canonical deadpan emotionless *Strive* stoicism. | Calm deadpan expression with sleeker, less foreshortened marionette-conductor hands. |
| **`testament`** | Right hand grips Blood Scythe; left gloved hand open conjuring scarlet blood wisps. | Compact non-foreshortened sorcerer conjuration gesture fits Testament's blood-magic grim-reaper moveset cleanly; does not grab the camera. | Optional two-handed scythe poise. |
| **`nagoriyuki`** | Right hand grips *odachi* mid-iaido slash; left bare hand held back near hip channeling blood mist. | Left hand is pulled back away from the camera rather than lunging at the viewer; vampire blood-aura hand is secondary to the dominant sword strike. | Optional two-handed *odachi* grip or scabbard-sheath left hand. |
| **`faust`** | Right gloved fist grips giant scalpel handle; left gloved hand curled palm-up conjuring eerie mist. | Non-foreshortened surreal conjuration pose fits Faust's bizarre item-tossing doctor persona; does not grab the camera. | Optional item-toss gesture (mini-Faust / meteor / bomb). |

---

## 5. Execution & Verification Pipeline (Batch 43)

1. **Generate 6 Replacement Portraits in One Parallel Batch** (`1:1`, pure `#000000` matte, Tier-A painterly style anchors from non-open-palm fighters only — zero self-reference tracing!).
2. **Stage Non-Destructively & Audit at 2× Zoom:**
   ```bash
   node scripts/import-portraits.mjs --stage-candidate goldlewis=...,hakumen=...,may=...,jacko=...,ramlethal=...,nu13=... --out .playwright-cli/batch43 --run-headless
   ```
   Verify `contact-sheet.png` + `qa-zoom-sheet.png` across all 8 QA gates (`L:5 / R:5` digits, continuous 2-arm traces, weapon physics, canon face/headgear, zero open-palm camera grab, `black-matte`, `0` QA errors, `ink < 4.5%`).
3. **Ingest, Calibrate `4:5` Zangief-Scale Headshot Crops, Apply & Lock:**
   ```bash
   node scripts/import-portraits.mjs --ingest <key> <approvedFile>
   ```
   (Auto-archives previous raw portraits to `assets/portraits/archive/`.)
4. **Proceed Directly Into Full Roster Out-of-Bounds Pop-Out Rollout (`11 / 41 → 41 / 41`):**
   Every remaining fighter — including the newly corrected `goldlewis`, `hakumen`, `may`, `jacko`, `ramlethal`, and `nu13` — enters the [`docs/portrait-popout-guide.md`](./portrait-popout-guide.md) Two-Layer Sandwich Stack pipeline with `5%` grid + `3:4` frame overlay verification and live `2×` zoomed `.fp-portrait-col` inspection.

---

## 6. Batch 43 Execution Results *(Verified & Locked 2026-12-08)*

All **6 Tier-1 Worst Offenders** passed the 8-Point 2× Zoom QA Audit on the first generation pass (`0` blocking QA errors, `black-matte` mode, `L:5 / R:5` verified digits, zero open-palm camera grabs), were ingested via `scripts/import-portraits.mjs --ingest` (auto-archiving previous raws to `assets/portraits/archive/`), received Zangief-scale `4:5` headshot crops, were verified live at `2×` zoom in the rebuilt `exceed_poc.html` Fighter Preview Two-Layer Sandwich Stack, and are SHA-256 hash-locked in `assets/portraits/manifest.json`:

| Key | New Lore-Faithful Pose | QA Gate (`clip T/L/R`, `ink`) | Tuned `4:5` Crop | Pop-Out (`Z / P / maxY`) | Status |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **`goldlewis`** | Two-handed Behemoth Typhoon coffin swing with heavy chain & green UMA lightning (`5+5` bare hands) | `WARN` (`0.0%/0.0%/3.9%`, `2.9%`, `0` errors) | `484, 52, 352×440` | `114% / -1% / 0.94` | Approved & Locked |
| **`hakumen`** | Austere two-handed *Ookami* nodachi draw/slash, 6-slit mask, billowing white mane (`5+5` gauntlets) | `PASS` (`0.0%/0.0%/0.0%`, `3.1%`, `0` errors) | `324, 40, 376×470` | `114% / -1% / 0.87` | Approved & Locked |
| **`may`** | Joyful two-handed giant ship's anchor swing with turquoise sea spray (`5+5` fingerless gloves) | `PASS` (`0.0%/0.0%/0.0%`, `1.3%`, `0` errors) | `332, 20, 368×460` | `114% / -1% / 0.98` | Approved & Locked |
| **`jacko`** | Playful Servant-orb cradle + pumped fist, iconic mask perched on head (`5+5` gloves, zero magic rings) | `PASS` (`0.0%/0.0%/0.0%`, `2.5%`, `0` errors) | `336, 40, 352×440` | `114% / -1% / 0.86` | Approved & Locked |
| **`ramlethal`** | Stoic deadpan closed-lip gaze, canonical dome hood-cap + visor + ears, exact 2 emerald greatswords (`5+5` bare hands) | `PASS` (`0.0%/0.0%/0.0%`, `2.1%`, `0` errors) | `326, 36, 352×440` | `114% / -1% / 0.98` | Approved & Locked |
| **`nu13`** | Icy serene closed-lip gaze, translucent cyan HUD visor, graceful sword-directing hands, 5 floating Murakumo swords (`5+5` dark-navy gloves) | `PASS` (`0.0%/0.0%/0.0%`, `2.8%`, `0` errors) | `342, 36, 352×440` | `114% / -1% / 0.87` | Approved & Locked |

Following Batch 43 ingestion, all **31 remaining roster fighters** were configured, staged, rebuilt into `exceed_poc.html`, inspected live at `2×` zoom (with 12 lower-margin `maxY` / `excludePolys` refinements verified in a second live `2×` pass), and SHA-256 hash-locked — completing **`41 / 41`** Ryu-benchmarked Fighter Preview pop-outs (see [`docs/portrait-popout-guide.md`](./portrait-popout-guide.md) §5).

