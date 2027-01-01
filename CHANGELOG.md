# Changelog

All notable changes to the Exceed POC are logged here, newest first, with the
day they happened. This is a factual log of what changed and why — for
architecture, current known gaps, and how to build/test, see `HANDOFF.md`.

**Every future session that changes this project must add an entry here**,
dated (`YYYY-MM-DD`, today's date), before considering the change done — this
is a standing rule, the same way `HANDOFF.md` §6/§7 document other standing
rules. Put new entries at the top. A one- or two-line bullet per change is
enough; link to `HANDOFF.md`'s relevant section instead of duplicating
detailed rationale that already lives there.

## 2027-01-01 — Full-Roster Choreography, Socket, Superfreeze & Metadata Audit (`docs/audit-fixes-and-experience-2027-01.md`)

- **94-Fighter Choreography & Socket Hardening (`game/standees.js`, `tests/standees.test.ts`):** Fixed `faust.idle.weaponTip` off-pixel socket (`0.90, 0.98` `alpha=0` → `0.911, 0.969` `alpha=255`), eliminated generic-rig frame/poseKind/VFX leaks from `ryu` (`sweep`, `cross`, `prepare_focus`, `boost_install`, `throw_slam`, `piercing_kick`), expanded `resolveStrikeSocketName` (`30+` kick/knee/stomp/heel cards → `leadFoot`) and `inferImpactZone`, wired Ken's existing 9-frame rig across all 15 cards & lifecycle phases, added `!reduced`-gated `superfreeze` to 8 custom Ultras (`ken`, `cammy`, `zangief`, `deathadder`), and hardened `tests/standees.test.ts` across all `94` fighters and `124` frames.
- **Native DSL, Metadata, Cleanup & Experience Report (`native/generated/card-dsl.json`, `metadata.json`, `index.html`, `docs/audit-fixes-and-experience-2027-01.md`):** Regenerated stale `card-dsl.json`, updated stale `"41 fighters"` → `"94 fighters"` copy in `metadata.json` and `index.html`, removed orphaned `.qa_tmp/` scratch PNGs, and documented findings and lessons in `docs/audit-fixes-and-experience-2027-01.md`.

## 2027-01-01 — 4-Fighter Animation Parity (`Ryu`, `Tyris Flare`, `Ax Battler`, `Gilius Thunderhead`)

- **Ryu Breakout Action Frames & Full-Kit Choreography (`public/assets/standees/ryu_{shoryuken,side_kick}.webp`, `game/standees.js`):** Generated, prematted (`#00D856` → VP8X alpha, `greenSpill = 0`), and calibrated `ryu_shoryuken.webp` (`478×640`) and `ryu_side_kick.webp` (`1024×572`), wiring multi-frame `frameSequence` choreography across all 15 Ryu cards plus `prepare`/`change_cards`/`reshuffle`, `boost`, `exceed`, `before`, `range` whiffs, `hit_defend`, and `stunned` (preserving `ryu_backdash.webp` / `cross_retreat`).
- **Golden Axe Rig/Phase/Superfreeze/Headline Parity (`game/standees.js`, `game/standee-stage.js`, `game/playback.js`, `tests/standees.test.ts`):** Added `reducedHitStop` Superfreeze gating on `tyris_fire_pillars`, `tyris_dragons_breath`, `metsu_hadoken`, and `metsu_shoryuken`; unified `prepare`/`boost`/`exceed` sequences (`tyris` `spell_channel` Exceed, `axbattler` `ga_magic_potion` boost, `coil_low` prep); extended `weaponTip` hover-shift and `resolveStrikeSocketName` smear/keyword routing to `axbattler` and `gilius`; added signature hit headlines (`HitParticleEngine.SIGNATURE_HEADLINES`) and regression coverage in `tests/standees.test.ts`.

## 2027-01-01 — Faust Giant Scalpel Portrait + Standee Upgrade, `Jack-O'` Name Fix & Canon QA

- **Faust Giant Polearm Scalpel (`public/assets/portraits/*/faust*.webp`, `public/assets/standees/faust_standee.webp`, `assets/portraits/manifest.json`, `game/standees.js`):** Upgraded both Faust's portrait (4 Retina WebPs baked & SHA-256 locked, `actionEnergy` 0 warnings) and `640×640` idle standee (`aspectRatio: 1`, `footOffsetPct: 1.1`, pelvis `anchorXRatio: 0.5469`, `heightScale: 1.40`, all 9 `uvSockets` at `alpha = 255`, `L=R=T=B=0`, `greenSpill = 0`) to his canonical ~2-meter single-bladed surgical polearm scalpel.
- **`Jack-O'` Display Name & Audit Corrections (`game/cards.js`, `game/locales/cs-cards-gg.js`, `docs/`):** Normalized `Jack-O` → `Jack-O'`, corrected the false-positive `baiken` portrait audit entry (eyepatch already present), and documented strict QA deferral for `goldlewis` v3 (L-shaped coffin) and `leo` v2 (asymmetric mismatched weapons).

## 2027-01-01 — Idle Standee Remediation, Socket & Height Recalibration, and QA Gate Hardening

- **Four Upgraded Idle Standees (`public/assets/standees/{platinum,jet,jacko,happychaos}_standee.webp`, `game/standees.js`):** Eliminated `platinum`'s 8 px right-edge *Muchourin* wing clip (`640×640`, `aspectRatio: 1`, `L=R=T=B=0`), replaced `jet`'s cloned canvas sneakers with silver-and-crimson armored boots, added `jacko`'s canonical matte-iron ankle ball-and-chain resting on the floor line, and updated `happychaos` to portrait-faithful single *Crescent Moon* revolver with open rear hand and ruby-red round sunglasses (`0` green spill, `0` edge clipping; `goldlewis` regeneration deferred after QA Gate rejected dwarf-leg proportions; `leo`/`faust` intentionally kept portrait-faithful per `ADR-0026`).
- **Roster-Wide Calibration, `uvSockets` & Height Scales (`game/standees.js`, `tests/standees.test.ts`):** Snapped all `19` off-pixel `uvSockets` across `116` idle/action frames onto `alpha = 255` opaque pixels, added `birdie`'s steel-chain `weaponTip`, fixed `ken`/`zangief` `footOffsetPct` (`1.25%`), rebalanced all `6` canonical height inversions (`roo`, `birdie`/`sagat`, `abigail`/`deathadder` vs. `potemkin`, `fang`, `nu13`, `ino`), and hardened `Standee QA Gate` (`VP8X` dimension parity, `footOffsetPct` sync, `anchorXRatio` co-adjustment, `birdie.weaponTip`, and monotonic height assertions).
- **Copy, Docs & Test Coverage (`game/cards.js`, `game/engine.js`, `game/locales/cs-cards-{sf,bb,mk}.js`, `package.json`, `docs/`):** Fixed double punctuation in `scorpion` and `nora`, updated stale fighter/card counts and weapon lore names (`docs/standee-audit-report.md` §18, `docs/deep-errors-and-lore-audit-94.md` §3, `docs/standee-animation-architecture.md`), and wired all `5` previously omitted test suites into `package.json` `"test"`.

## 2027-01-01 — Post-94/94 Deep Errors, Calibration & Lore Audit (`docs/deep-errors-and-lore-audit-94.md`)

- **Full-Roster Audit Report (`docs/deep-errors-and-lore-audit-94.md`, `docs/standee-audit-report.md` §17):** Audited all `94` fighters, `109` standee frames, `376` portraits, card kits, Czech locale files, and all `53` test suites (`512/512` PASS); documented `19` off-pixel `uvSockets`, `platinum` 8 px right-edge clipping, `ken`/`zangief` `footOffsetPct` drift, `5` test files omitted from `package.json`, card punctuation/stale-count issues, `6` canonical height inversions (`roo`, `birdie`/`sagat`, `abigail`/`deathadder` vs. `potemkin`, `fang`, `nu13`, `ino`), and visual/prop lore mismatches (`goldlewis`, `leo`, `faust`, `baiken` portrait, `jacko`, `happychaos`, `ramlethal`, `nagoriyuki`, `slayer`, `nu13`) with a two-wave remediation plan.

## 2027-01-01 — Roster-Wide Idle Standees Wave 14: Guilty Gear Complete — 94/94 Full Roster (`92 → 94/94`)

- **Final Two Idle Standees (`public/assets/standees/{goldlewis,zato1}_standee.webp`, `game/standees.js`):** Completed 100% of all **94 / 94** fighters across all 7 franchises (`Street Fighter 26`, `Golden Axe 4`, `Mortal Kombat 10`, `Final Fight 10`, `Streets of Rage 11`, `BlazBlue 12`, `Guilty Gear 21`) by adding full-body `goldlewis` carrying his sealed *UMA* coffin (`weaponGrip`/`weaponPommel`/`weaponTip`, `heightScale: 1.23`, pelvis-recentered `anchorXRatio: 0.5150` with co-adjusted `muzzleRel`/`impactRel`, cleaned chain loop & 1 px hair fringe) and Eddie-free solo `zato1` (`heightScale: 1.09`, `anchorXRatio: 0.5007`) per `ADR-0026` and `ADR-0023`, both matted on `#00D856` (`greenSpill = 0`, `whiteFringe = 0`, `lowAlpha = []`).
- **Verification & Docs (`tests/standees.test.ts`, `tests/standee-lab.test.ts`, `docs/standee-audit-report.md`):** Locked Standee QA Gate and Standee Lab assertions at `94` total standees (`86` generic-rig, `8` custom-choreo), documented completion in `docs/standee-audit-report.md` §16, rebuilt `exceed_poc.html`, passed `standees`/`standee-lab`/`portraits` tests, and verified live WebGL2 rendering in Standee Lab (`0` console errors).

## 2027-01-01 — Roster-Wide Idle Standees Wave 13: Guilty Gear Heavyweights & Specialists (`87 → 92/94`)

- **Five Idle Standees (`public/assets/standees/{leo,nagoriyuki,slayer,testament,happychaos}_standee.webp`, `game/standees.js`):** Added five *Guilty Gear Strive* fighters (`leo` with twin *Brynhildr* cross-blades, `nagoriyuki` with full curved crimson odachi, `slayer`, `testament` with crimson scythe, and dual-revolver `happychaos`) per `ADR-0026` and `ADR-0023` (`92/94` total; rejected a torso-cropped `goldlewis` generation and queued it with `zato1` for final Wave 14) — pre-matted on `#00D856` chroma-green with surgical cleanup of small enclosed green pockets (`happychaos` tattered coat hem 8 px, `testament` glove/coat sliver 10 px; `greenSpill = 0`, `whiteFringe = 0`), pelvis-recentered `anchorXRatio` (`leo 0.5150`, `nagoriyuki 0.4900`, `slayer 0.5150`, `happychaos 0.4950`) with co-adjusted `muzzleRel`/`impactRel`, monotonic lore `heightScale` (`1.06–1.18`), lore-matched `visualProfile`, and `alpha = 255`-verified `uvSockets`.
- **Verification & Docs (`tests/standees.test.ts`, `tests/standee-lab.test.ts`, `docs/standee-audit-report.md`):** Extended Standee QA Gate and Standee Lab roster assertions (`92` standees, `84` generic-rig), documented Wave 13 audit (`docs/standee-audit-report.md` §15), rebuilt `exceed_poc.html`, passed `standees`/`standee-lab`/`portraits` tests, and verified live WebGL2 rendering in Standee Lab (`0` console errors).

## 2027-01-01 — Roster-Wide Idle Standees Wave 12: Guilty Gear Strive Continuation (`81 → 87/94`)

- **Six Idle Standees (`public/assets/standees/{baiken,anji,giovanna,ramlethal,jacko,ino}_standee.webp`, `game/standees.js`):** Added six *Guilty Gear Strive* fighters (`baiken` with canonical single-arm kimono silhouette, `anji` with twin Ukiyo-e *Zessen* fans, `giovanna`, `ramlethal` gripping twin *Lucifero* swords, `jacko`, and `ino` with seafoam *Marlene* guitar) per `ADR-0026` and `ADR-0023` (`87/94` total, leaving `7` Guilty Gear fighters for Waves 13–14) — pre-matted to VP8X alpha-WebP (`greenSpill = 0` outside protected irises/olive pants/forest-green cloak trim; `whiteFringe = 0`), pelvis-recentered `anchorXRatio` (`anji 0.4750`, `ino 0.4950`) with co-adjusted `muzzleRel`/`impactRel`, lore-matched `heightScale` (`0.96–1.06`) and `visualProfile`, and `alpha = 255`-verified `uvSockets`.
- **Verification & Docs (`tests/standees.test.ts`, `tests/standee-lab.test.ts`, `docs/standee-audit-report.md`):** Extended Standee QA Gate and Standee Lab roster assertions (`87` standees, `79` generic-rig), documented Wave 12 audit (`docs/standee-audit-report.md` §14), rebuilt `exceed_poc.html`, passed `standees`/`standee-lab`/`portraits` tests, and verified live WebGL2 rendering in Standee Lab (`0` console errors).

## 2027-01-01 — Standee Audit Handoff (`81 → 94/94`) & Wave 11 Lessons Learned

- **Wave 12–14 Continuation Handoff (`docs/standee-audit-report.md` §13):** Documented complete per-franchise rollout progress (`81/94`, 6/7 franchises 100% complete) and concrete Wave 12 (`baiken`, `anji`, `giovanna`, `ramlethal`, `jacko`, `ino`), Wave 13 (`leo`, `nagoriyuki`, `goldlewis`, `slayer`, `testament`, `happychaos`), and Wave 14 (`zato1`) asset specs including Baiken's canonical 1-arm silhouette and Zato-1 Eddie omission (`ADR-0026`).
- **Standee Creation Retrospective (`docs/standee-animation-lessons-learned.md` Pitfall 37):** Recorded daily `gemini-3.1-flash-image` 25/day quota handoff workflow and coordinate-verified protection of canonical teal irises/scrubs (`axl`, `faust`) vs. enclosed `<16 px` `#00D856` pockets (`millia`, `axl` laces, `chipp` sash).

## 2026-12-31 — Roster-Wide Idle Standees Wave 11: Guilty Gear Core Batch (`77 → 81/94`)

- **Four Idle Standees (`public/assets/standees/{chipp,millia,faust,axl}_standee.webp`, `game/standees.js`):** Added four *Guilty Gear Strive* standees (`chipp`, `millia`, `faust`, `axl`) per `ADR-0026` and `ADR-0023` before hitting the daily image-generation quota (`baiken` and `anji` queued first alongside the remaining 11 Guilty Gear fighters after quota reset) — VFX-free semi-realistic painterly style anchored to `ryu_standee.webp` / `chunli_standee.webp` and each fighter's locked portrait on `#00D856` chroma-green (`greenSpill = 0`, `whiteFringe = 0`), pre-matted to VP8X alpha-WebP (`478×640` for `chipp`/`millia`/`faust`, `640×640` for chained-sickle silhouette `axl`), with surgical cleanup of small enclosed `<16 px` green pockets (`chipp` sash slit, `millia` hair/cuff gap, `axl` boot-lace loop) and balanced cyan-teal eye pixels on `axl`, pelvis-recentered `anchorXRatio` (`millia 0.5050`, `axl 0.5050`) with co-adjusted `muzzleRel`/`impactRel`, lore `heightScale` (`chipp 1.02`, `millia 1.02`, `axl 1.05`, `faust 1.39`), lore-matched `visualProfile`, and opaque-pixel-verified `uvSockets` (including `weaponGrip`/`weaponPommel`/`weaponTip` on `chipp`, `faust`, and `axl`).
- **Verification & Docs (`tests/standees.test.ts`, `tests/standee-lab.test.ts`, `docs/standee-audit-report.md`):** Extended the Standee QA Gate and Standee Lab roster assertions (`81` standees, `73` generic rig), logged the Wave 11 audit section (`13` Guilty Gear fighters remaining to 94/94), rebuilt `exceed_poc.html`, passed `standees`/`standee-lab`/`portraits` tests, and verified live WebGL2 rendering in Standee Lab (`0` console errors).

## 2026-12-31 — Roster-Wide Idle Standees Wave 10: BlazBlue Complete + Guilty Gear Launch (`71 → 77/94`)

- **Six Idle Standees (`public/assets/standees/{taokaka,makoto,mai,rachel,sol,ky}_standee.webp`, `game/standees.js`):** Completed all remaining *BlazBlue* fighters (`taokaka` regenerating the rejected Wave 9 entry cleanly with 2 arms, `makoto`, `mai`, `rachel`) and launched *Guilty Gear Strive* with its two flagship leads (`sol`, `ky`) per `ADR-0026` and `ADR-0023` — VFX-free semi-realistic painterly style anchored to `chunli_standee.webp` / `ryu_standee.webp` / `jin_standee.webp` / `ragna_standee.webp` and each fighter's locked portrait on `#00D856` chroma-green (`greenSpill = 0`, `whiteFringe = 0`), pre-matted to VP8X alpha-WebP (`478×640` for `taokaka`/`makoto`/`rachel`, `640×640` for long/broad weapon silhouettes `mai`/`sol`/`ky`), with pelvis-recentered `anchorXRatio` (`makoto 0.5000`, `ky 0.4850`) and co-adjusted `muzzleRel`/`impactRel`, monotonic lore `heightScale` (`rachel 0.87`, `taokaka 0.97`, `makoto 0.98`, `mai 1.01`, `sol 1.05`, `ky 1.05`), lore-matched `visualProfile`, and opaque-pixel-verified `uvSockets` (including `weaponGrip`/`weaponPommel`/`weaponTip` on `makoto`, `mai`, `rachel`, `sol`, and `ky`).
- **Verification & Docs (`tests/standees.test.ts`, `tests/standee-lab.test.ts`, `docs/standee-audit-report.md`):** Extended the Standee QA Gate and Standee Lab roster assertions (`77` standees, `69` generic rig), logged the Wave 10 audit section (leaving 17 *Guilty Gear* fighters to complete 94/94), rebuilt `exceed_poc.html`, passed `standees`/`standee-lab`/`portraits` tests, and verified live WebGL2 rendering in Standee Lab (`0` console errors).

## 2026-12-31 — Roster-Wide Idle Standees Wave 9: *BlazBlue* Continuation (`66 → 71/94`)

- **Five Idle Standees (`public/assets/standees/{noel,tager,nu13,bang,platinum}_standee.webp`, `game/standees.js`):** Added five *BlazBlue* fighters (`noel`, `tager`, `nu13`, `bang`, `platinum`) per `ADR-0026` and `ADR-0023` — VFX-free semi-realistic painterly style anchored to `chunli_standee.webp` / `potemkin_standee.webp` / `ragna_standee.webp` and each fighter's locked portrait on `#00D856` chroma-green (`greenSpill = 0`, `whiteFringe = 0`), pre-matted to VP8X alpha-WebP (`478×640` for `noel`/`platinum`, `640×640` for wide stances/armor `tager`/`nu13`/`bang`), with surgical removal of an extra floating right-waist forearm on `nu13` and pelvis recentering (`anchorXRatio: 0.495` with co-adjusted `muzzleRel`/`impactRel`), monotonic lore `heightScale` (`platinum 0.86`, `noel 0.94`, `nu13 0.99`, `bang 1.11`, `tager 1.33`), lore-matched `visualProfile`, and socket-alpha-verified `uvSockets` (including `weaponGrip`/`weaponPommel`/`weaponTip` on `noel` [*Bolverk*] and `platinum` [*Muchourin*]). Held `taokaka` back before registration after contact-sheet QA caught a 3-arm generation artifact (queued first for Wave 10 alongside `makoto`, `mai`, and `rachel`).
- **Verification & Docs (`tests/standees.test.ts`, `tests/standee-lab.test.ts`, `docs/standee-audit-report.md`, `docs/standee-animation-lessons-learned.md`):** Extended the Standee QA Gate and Standee Lab roster assertions (`71` standees, `63` generic rig), logged the Wave 9 audit addendum and 3-arm triage lesson, rebuilt `exceed_poc.html`, passed all `39/39` `standees`/`standee-lab`/`portraits` tests with `lowAlpha: []`, and verified live WebGL2 rendering in Standee Lab (`0` console errors).

## 2026-12-31 — Roster-Wide Idle Standees Wave 8: Streets of Rage Complete + BlazBlue Launch (`60 → 66/94`)

- **Six Idle Standees (`public/assets/standees/{mrx,shiva,nora,jet,ragna,jin}_standee.webp`, `game/standees.js`):** Completed all 11 *Streets of Rage* fighters (`mrx`, `shiva`, `nora`, `jet`) and launched *BlazBlue* (`ragna`, `jin`) per `ADR-0026` and `ADR-0023` — VFX-free semi-realistic painterly style anchored to `axel_standee.webp` / `cammy_standee.webp` / `hakumen_standee.webp` and each fighter's locked portrait, all 6 authored on `#00D856` chroma-green (`greenSpill = 0`) to protect white dress shirts, cloth wraps, silver hair/leggings/armor, and steel blades, pre-matted to VP8X alpha-WebP (`478×640` for `mrx`/`shiva`/`nora`/`jet`, `640×640` for sword-wielders `ragna`/`jin`), with Nora's outer white sticker outline cleanly peeled down to the ink line, pelvis-recentered `anchorXRatio` (`ragna 0.5000`, `jin 0.4750`) with co-adjusted `muzzleRel`/`impactRel`, monotonic lore `heightScale` (`nora 1.01`, `jin 1.05`, `jet/ragna 1.07`, `shiva 1.08`, `mrx 1.10`), lore-matched `visualProfile`, and verified `uvSockets` (including `weaponGrip`/`weaponPommel`/`weaponTip` on `mrx`, `nora`, `ragna`, and `jin`).
- **Verification (`tests/standees.test.ts`, `tests/standee-lab.test.ts`, `docs/standee-audit-report.md`):** Extended the Standee QA Gate and Standee Lab roster assertions (`66` standees, `58` generic rig), added Wave 8 audit addendum (noting `jet` footwear can be regenerated to armored boots in a future pass), rebuilt `exceed_poc.html`, passed `standees`/`standee-lab`/`portraits` test suites, and verified live WebGL2 rendering in Standee Lab.

## 2026-12-31 — Roster-Wide Idle Standees Wave 7: Streets of Rage Playable Cast (`54 → 60/94`)

- **Six Idle Standees (`public/assets/standees/{blaze,adam,maxthunder,skate,roo,ash}_standee.webp`, `game/standees.js`):** Added all remaining playable *Streets of Rage* fighters (`blaze`, `adam`, `maxthunder`, `skate`, `roo`, `ash`) per `ADR-0026` and `ADR-0023` — VFX-free semi-realistic painterly style anchored to `axel_standee.webp` (+ `cammy_standee.webp` for athletic female proportions on `blaze` and `haggar_standee.webp` for heavyweight grappler proportions on `maxthunder`) and each fighter's locked portrait (`adam`, `maxthunder`, `skate`, and `roo` authored on `#00D856` chroma-green to protect white boxing wraps, shorts stripes, socks, and glove cuffs; `blaze` and leather-clad `ash` authored on `#FFFFFF`), pre-matted to VP8X alpha-WebP (`478×640`, `greenSpill = 0` out of the box), with monotonic lore `heightScale` (`skate 0.92`, `blaze 0.99`, `roo 1.03` balancing ear height with eye-level `bodyH 0.833`, `ash 1.07`, `adam 1.08`, `maxthunder 1.22`), lore-matched `visualProfile`, and contact-sheet-verified `uvSockets`.
- **Verification (`tests/standees.test.ts`, `tests/standee-lab.test.ts`, `docs/standee-audit-report.md`):** Extended the Standee QA Gate and Standee Lab roster assertions (`60` standees, `52` generic rig), added Wave 7 audit addendum, rebuilt `exceed_poc.html`, passed `standees`/`standee-lab`/`portraits` test suites, and verified live WebGL2 rendering in Standee Lab.

## 2026-12-31 — Roster-Wide Idle Standees Wave 6: Final Fight Complete + Streets of Rage Start (`48 → 54/94`)

- **Six Idle Standees (`public/assets/standees/{hugo,abigail,sodom,belger,rolento,axel}_standee.webp`, `game/standees.js`):** Completed all 10 Final Fight fighters (`hugo`, `abigail`, `sodom`, `belger`, `rolento`) and launched Streets of Rage (`axel`) per `ADR-0026` and `ADR-0023` — VFX-free semi-realistic painterly style anchored to `ryu_standee.webp` (+ `haggar_standee.webp` for giant brawlers `hugo`/`abigail`) and each fighter's locked portrait (`abigail`, `sodom`, `belger`, and `axel` authored on `#00D856` chroma-green to protect white maple-leaf face paint, silver chains, twin katana blades, white shirt/T-shirt, and repeating crossbow; non-white `hugo` and olive-clad `rolento` authored on `#FFFFFF`), pre-matted to VP8X alpha-WebP (`MAX_CANVAS_HEIGHT = 640`, `640×640` for wide giants `hugo`/`abigail`/`sodom` and `478×640` for `belger`/`rolento`/`axel`), surgically despilled of `<16 px` enclosed chain/visor green pockets, with monotonic lore `heightScale` (`rolento 1.05`, `belger/axel 1.06`, `sodom 1.24`, `hugo 1.33`, `abigail 1.37`), lore-matched `visualProfile`, and contact-sheet-verified `uvSockets` (including explicit `weaponGrip`/`weaponPommel`/`weaponTip` on `sodom`, `belger`, and rear-hand baton wielder `rolento`).
- **Verification (`tests/standees.test.ts`, `tests/standee-lab.test.ts`, `docs/standee-audit-report.md`):** Extended the Standee QA Gate and Standee Lab roster assertions (`54` standees), added Wave 6 audit addendum, rebuilt `exceed_poc.html`, passed `standees`/`standee-lab`/`portraits` test suites, and verified live WebGL2 rendering in Standee Lab.

## 2026-12-31 — Waves 4 & 5 Idle Standee Quality Audit & Fixes (`kenshi`, `sonya`, `maki`, `kitana`, `poison`)

- **Regenerated Standees (`public/assets/standees/{kenshi,sonya,maki}_standee.webp`, `game/standees.js`):** Audited all 12 Wave 4–5 standees against `ADR-0026`, `ADR-0023`, and `standee-animation-lessons-learned.md` (Pitfalls 3 & 15) and regenerated 3 assets — `kenshi` (restored full 2-arm silhouette with rear right hand gripping Sento and lead left hand in open-palm telekinetic guard on `#00D856`), `sonya` (replaced bulky male-proportioned frame with portrait-faithful sleek athletic Special Forces build on `#FFFFFF`, `heightScale: 1.02`, `effH 0.959`), and `maki` (both hands now grip matching T-handled wooden tonfas on `#00D856`) — with re-measured calibrations and `uvSockets`.
- **Metadata Calibration (`game/standees.js`):** Recentered `kitana.calibration.anchorXRatio` from `0.3951` (rear-fan skew) to true pelvis `0.495` with co-adjusted `muzzleRel`/`impactRel` (`dx: 0.225 / 0.025`), and calibrated `poison.heightScale` (`1.03 → 1.00`, `effH 0.974`) to match 175 cm lore peers.
- **Docs (`docs/standee-animation-lessons-learned.md`, `docs/standee-audit-report.md`):** Recorded Waves 4–5 creation & QA lessons (Pitfalls 34–36: physique-matched female reference anchoring, 2-arm/rear-weapon silhouette audits, prop-skewed `anchorXRatio` recentering, `effH`/`bodyH` calibration, and pixel-level `greenSpill`/socket-alpha contact-sheet verification) plus the Section 6 Waves 4–5 audit addendum (`48/48` verified).

## 2026-12-31 — Roster-Wide Idle Standees Wave 5: Mortal Kombat Complete + Final Fight Start (`42 → 48/94`)

- **Six Idle Standees (`public/assets/standees/{kitana,haggar,cody,guy,maki,poison}_standee.webp`, `game/standees.js`):** Completed all 10 Mortal Kombat fighters (`kitana`) and launched Final Fight (`haggar`, `cody`, `guy`, `maki`, `poison`) per `ADR-0026` and `ADR-0023` — VFX-free semi-realistic painterly style anchored to `ryu_standee.webp` and each fighter's locked portrait (`kitana`, `cody`, `guy`, `maki`, and `poison` authored on `#00D856` chroma-green to protect silver fans, white T-shirt/tank top/wraps/hair bow, and silver handcuffs; olive-clad `haggar` authored on `#FFFFFF`), pre-matted to VP8X alpha-WebP (`MAX_CANVAS_HEIGHT = 640`), with monotonic lore `heightScale` (`maki 1.00`, `kitana 1.02`, `poison 1.03`, `guy 1.04`, `cody 1.07`, `haggar 1.19`), lore-matched `visualProfile`, and visually measured `uvSockets` (including explicit `weaponGrip`/`weaponTip` on `kitana`, `maki`, and rear-hand riding-crop wielder `poison`).
- **Verification (`tests/standees.test.ts`, `tests/standee-lab.test.ts`):** Extended the Standee QA Gate and Standee Lab roster assertions (`48` standees), rebuilt `exceed_poc.html`, passed `standees`/`standee-lab`/`portraits` test suites, and verified live WebGL2 rendering in Standee Lab.

## 2026-12-31 — Roster-Wide Idle Standees Wave 4: Mortal Kombat Batch (`36 → 42/94`)

- **Six Mortal Kombat Idle Standees (`public/assets/standees/{raiden,johnnycage,sonya,liukang,baraka,kenshi}_standee.webp`, `game/standees.js`):** Added `raiden`, `johnnycage`, `sonya`, `liukang`, `baraka`, and `kenshi` per `ADR-0026` and `ADR-0023` — VFX-free semi-realistic painterly style anchored to `ryu_standee.webp` and each fighter's locked portrait (`raiden`, `liukang`, `baraka`, and `kenshi` authored on `#00D856` chroma-green to protect white robes/wraps/stripes and gleaming silver blades; green-clad `johnnycage` and `sonya` authored on `#FFFFFF`), pre-matted to VP8X alpha-WebP (`MAX_CANVAS_HEIGHT = 640`), with monotonic lore `heightScale` (`sonya 1.01`, `liukang 1.03`, `johnnycage/baraka/kenshi 1.07`, `raiden 1.20`), lore-matched `visualProfile`, and visually measured `uvSockets` (including `weaponGrip`/`weaponTip` on `baraka` and `weaponGrip`/`weaponPommel`/`weaponTip` on `kenshi`).
- **Verification (`tests/standees.test.ts`, `tests/standee-lab.test.ts`):** Extended the Standee QA Gate and Standee Lab roster assertions (`42` standees), rebuilt `exceed_poc.html`, passed `standees`/`standee-lab`/`portraits` test suites, and verified live WebGL2 rendering in Standee Lab.

## 2026-12-31 — Mr. X Portrait Hair Canon & Caricatured Face Update

- **Localized Portrait Edit (`public/assets/portraits/{photos,headshots,popouts}/mrx*`, `assets/portraits/manifest.json`, `docs/streets-of-rage-characters-design.md`):** Replaced Mr. X's non-canonical short silver-grey hair with his canonical *Streets of Rage* **long slicked-back jet-black hair** (collar-length with widow's peak and cool/warm rim separation) and restyled his face into a bolder, more caricatured 90s arcade villainous grin while preserving 100% of his pinstripe suit, gloved hands, Tommy gun, muzzle flash, cigar smoke, and pop-out `protectRects`. Re-calibrated `4:5` headshot (`324,16,392×490`), re-matted pop-out layers, and synced `docs/streets-of-rage-characters-design.md`.

## 2026-12-31 — Fighter Portrait Updates: Death Adder, Nora & Poison

- **Regenerated & Surgically Verified Portraits (`public/assets/portraits/{photos,headshots,popouts}/{deathadder,nora,poison}*`, `assets/portraits/manifest.json`):** Updated `deathadder` (semi-realistic painterly shading, clearly visible fierce molten-amber eyes with pupils, dynamic Golden Axe cleave amid magma/chaos lightning, and verified strictly **2 arms / 2 five-fingered hands** gripping the axe shaft with clean lower metal shaft to the pommel cap), `nora` (semi-realistic painterly shading replacing flat comic outlines, clearly visible bright icy-blue eyes under her crimson cap, energetic action pose, and **one physically logical continuous single-strand braided bullwhip** from a clean pommel-capped handle with zero double-ended cord or stray thigh strands), and `poison` (100% classic *Final Fight* / *USF4* lore consistency: cropped white sleeveless tank top without non-canon vest, black studded leather choker/armbands/wristbands, bare uncuffed 5-fingered hands, blue denim cutoffs with silver chain belt and dangling hip handcuffs, fitted black leather studded biker cap, **classic older-edition short rigid equestrian riding crop with flat leather slapper tip**, and calibrated Cammy-scale waist-up framing). Recalibrated `4:5` headshots and rematted pure `black-matte` pop-outs with `seedBgPoints` interior-pocket cleanup.
- **Docs & Pipeline (`docs/character-portrait-creation-guide.md`, `docs/portrait-roster-94-audit.md`, `scripts/reprocess-portraits-canvas.mjs`):** Added §7.2 #15 (two-handed shaft hand-count gate, classic-era weapon fidelity for Poison, single-strand whip continuity physics for Nora) to the portrait creation guide; marked `deathadder` and `poison` complete in the 94-fighter portrait audit; and added `/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell` fallback detection to `scripts/reprocess-portraits-canvas.mjs`.

## 2026-12-31 — Idle Standee Quality Audit & Applied Fixes (`docs/standee-audit-report.md`)

- **36-Fighter Visual & Scale Audit (`docs/standee-audit-report.md`):** Audited all 36 registered idle Standees against lore height/traits (`ADR-0026`/`ADR-0023`), locked portraits, effective rendered height (`effH` & skull/body height `bodyH`), and right-facing profile orientation.
- **Applied Regenerations & Scale/Socket Fixes (`public/assets/standees/{fang,cviper,cammy}_standee.webp`, `game/standees.js`):** Regenerated `fang` (unambiguous right-facing 3/4 crane stance on `#00D856`), `cviper` (portrait-locked white suit jacket/red tie/red glasses in unified `ryu` style on `#00D856`, `heightScale 1.04 → 0.99`), and `cammy` (portrait-locked olive tactical attire + iconic red gauntlets/boots in right-facing 3/4 profile, `heightScale 1.00 → 0.94`); recalibrated `heightScale` for `hakumen` (`1.12 → 1.25`), `sagat` (`1.22 → 1.29`), `ehonda` (`1.14 → 1.06`), `birdie` (`1.24 → 1.29`), `goro` (`1.34 → 1.38`), `chunli` (`0.98 → 1.00`), `ibuki` (`0.93 → 0.96`), and `may` (`0.85 → 0.89`); and populated `frames.idle.uvSockets` for legacy fighters `cammy`, `zangief`, and `cviper` (36/36 complete).
- **Standee Lab Scale Parity Fix (`game/standee-lab.js`, `game/shell.html`):** Propagated `--standee-scale`, `--standee-foot-offset`, and `--standee-shadow-w` onto Standee Lab's `.standee-anchor` and replaced hardcoded `176px` CSS height with `calc(156px * var(--standee-scale, 1))` (with `168px` stage headroom) so Standee Lab previews exact Arena relative fighter heights.

## 2026-12-31 — Roster-Wide Idle Standees Wave 3: Street Fighter Complete + Mortal Kombat Start (`30 → 36/94`)

- **Six Idle Standees (`public/assets/standees/{laura,birdie,gouken,urien,scorpion,subzero}_standee.webp`, `game/standees.js`):** Completed all remaining Street Fighter fighters (`laura`, `birdie`, `gouken`, `urien`) and launched Mortal Kombat (`scorpion`, `subzero`) per `ADR-0026` — VFX-free graphic-novel painterly style anchored to `ryu_standee.webp` and each fighter's locked portrait (`gouken` and `urien` authored on `#00D856` chroma-green to protect white beard and loincloth), pre-matted to VP8X alpha-WebP (`MAX_CANVAS_HEIGHT = 640`), with canonical `heightScale`, lore-matched `visualProfile`, and visually measured `uvSockets` (including `scorpion.weaponTip`).
- **Verification (`tests/standees.test.ts`, `tests/standee-lab.test.ts`):** Extended the Standee QA Gate and Standee Lab roster assertions (`36` standees), rebuilt `exceed_poc.html`, passed `standees`/`standee-lab`/`portraits` test suites, and verified live WebGL2 rendering in Standee Lab.

## 2026-12-31 — Roster-Wide Idle Standees Wave 2: Street Fighter Batch (`24 → 30/94`)

- **Six Street Fighter Idle Standees (`public/assets/standees/{juri,ibuki,rashid,fang,kimberly,rose}_standee.webp`, `game/standees.js`):** Added `juri`, `ibuki`, `rashid`, `fang`, `kimberly`, and `rose` per `ADR-0026` — VFX-free semi-realistic painterly style anchored to `ryu_standee.webp` and each fighter's locked portrait (`juri`, `rashid`, and `kimberly` authored on `#00D856` chroma-green to protect white pants/tunic/sneakers), pre-matted to VP8X alpha-WebP (`MAX_CANVAS_HEIGHT = 640`), with canonical `heightScale`, lore-matched `visualProfile`, and visually measured `uvSockets` (including `ibuki.weaponTip`).
- **Verification (`tests/standees.test.ts`, `tests/standee-lab.test.ts`):** Extended the Standee QA Gate and Standee Lab roster assertions (`30` standees), rebuilt `exceed_poc.html`, passed `standees`/`standee-lab`/`portraits` test suites, and verified live WebGL2 rendering in Standee Lab.

## 2026-12-31 — Roster-Wide Idle Standees Wave 1: Street Fighter Batch (`18 → 24/94`)

- **Six Street Fighter Idle Standees (`public/assets/standees/{mbison,dan,blanka,dhalsim,ehonda,balrog}_standee.webp`, `game/standees.js`):** Completed all 12 Official Street Fighter standees (`mbison`, `dan`) plus 4 iconic SF II World Warriors (`blanka`, `dhalsim`, `ehonda`, `balrog`) per `ADR-0026` — VFX-free semi-realistic painterly style anchored to `ryu_standee.webp` and each fighter's locked portrait (`ehonda` and `balrog` authored on `#00D856` chroma-green to preserve white rope/waves/boxing trim), pre-matted to VP8X alpha-WebP (`MAX_CANVAS_HEIGHT = 640`), with canonical `heightScale`, lore-matched `visualProfile`, and visually measured `uvSockets`.
- **Pipeline & Verification (`scripts/prematte-standees.mjs`, `tests/standees.test.ts`, `tests/standee-lab.test.ts`):** Added `/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell` fallback detection to `scripts/prematte-standees.mjs`, extended the Standee QA Gate and Standee Lab roster assertions (`24` standees), rebuilt `exceed_poc.html`, and verified live WebGL2 rendering in Standee Lab.

## 2026-12-31 — Golden Axe Quartet Mechanics, Strike Preview & Modern Planner Audit

- **Domain Docs & Design Sync (`GLOSSARY.md`, `docs/golden-axe-characters-design.md`, `docs/fighter-ai-audit-playbook.md`):** Added **Hostile Boost** glossary term (no new ADR); synced all 4 Golden Axe signature kit tables, averages, `ADR-0020` #1 `0F → 1F` notes, and `Magic Potion` (`expireToGaugeAtStartOfNextTurn`) rules explanation to live `game/cards.js`.
- **Hostile Boost Ownership & Strike Preview Hints (`game/cards.js`, `game/preview.js`):** Filtered `tyris.attackStatMods` and `tyris.onStrikeCleanup` (*Dragon Kindle*) to own boosts (`!b.ownerId || b.ownerId === player.id`); propagated `ownerId` from `pub.boostEntries` in `makeSimPlayer`; wired `pushDrawCards` to `totalDraws` (deduped) plus `Grasp` `Push → Draw 1 (Broadsword Reach)` gated on `!isPushPullImmune(simOpp)`; and added conditional `wasHit` `attackBeforeHook` Preview badge (`If hit & not Stunned: +N POW`) for Gilius (`+2`/`+3 POW`) on both initiating and defending Special/Ultras. Zero printed stat/cost changes; frozen `game/ai.js` untouched.
- **Declarative Modern Planner Fixes (`src/ai/layer2/yield-policy.ts`, `src/ai/layer3/force-pruner.ts`, `src/ai/layer3/neutral-evaluator.ts`, `src/ai/layer3/ismcts.ts`):** Added `pushDrawCards` `grasp_move` Push draw reward + self-mill guard, rollout Push-draw credit & `movementImmune` counterplay; evaluated post-`Before:` **Live Range** for `attackStatModsDynamicRange` in `PublicThreatProfile` and `pickFastRolloutStrikeSelection` (plus `charMod.ignoreArmor`/`ignoreGuard`); added `toGaugeIfWasHitThisStrike` (`Storm Brace`) and `sustainIfNotStunned` + `hasCleanupBoostEngine` (*Dragon Kindle*) counterplay, `Dive` removal priority, and fast-Stun rollout bonus; added `WeakMap`-cached `wasHit` `attackBeforeHook` counter-swing credit; and added `getR1PassiveSpikeBonus` for Range-1 passive grappler Pull/Close boosts (`Tyrant's Choke Slam`, `Golden Axe Shockwave`).
- **Verification (`tests/golden-axe.test.ts`):** Rebuilt `native/generated/card-dsl.json` (`native:export-roster`) and `exceed_poc.html` (`build:game`); `validate-card-schema.mjs`, strict worker `tsc`, `lint`, and `build` all pass (`0` errors); `golden-axe.test.ts` **9/9**, `calibration.test.ts` **6/6**, `layer2-strike.test.ts` **8/8**, and `custom-fighters-audit`/`ai-opponent-awareness`/`strike-preview`/`roster-parity-tasks1-3`/`roster-consistency`/`i18n`/`native-protocol` all green.
- **Follow-up Fixes (`game/preview.js`, `src/ai/layer3/force-pruner.ts`):** Propagated `movementImmune` through `computeBoostModsFromPlayer` / `computeVisibleBoostMods` and exposed `effectiveStats.oppMovementImmune` (fixing all 6 latent `stats.oppMovementImmune` guards in `preview.js`, including `self_pull` and `grantsBeforePull`); pruned strictly-dominated paid `Move` macros in `enumerateCanonicalNeutralMacros` whenever a cheaper bidirectional self-move Character Action (`advanceSelf`/`retreatSelf`, e.g., Ryu's `0F` `Action: Move 1`) is legal and mill-safe, fixing `tests/layer3-ismcts.test.ts:164`.

## 2026-12-31 — Iron Tager Pass-2 AI Fixes (26-Game Verification: `34.6% → 50.0%` WR)

- **Pre-Exceed Gauge Conservation & Pull Pruning (`src/ai/layer2/evaluator.ts`, `src/ai/layer3/neutral-evaluator.ts`, `src/ai/layer2/strike-resolver.ts`):** Raised `exceedCost >= 4` readiness `baseScale` (`0.58 → 0.72`, capped at `0.88`) symmetrically in `Phi_post` and `V_leaf` to reward `2G → 5G` progression; pruned pre-Exceed `[1G Pull 2]` on `exceedCost >= 4` kits whenever the attack already reaches (`reachesBase`, non-lethal) or is a low-reward poke Normal (`<= 3 POW`, or `<= 4 POW` with another in-range attack), keeping Special/Ultra/Sweep/lethal reach-unlocking pulls.
- **Anti-Passive-Spam & `Hit, Exceed` Ultra Protection (`src/ai/layer3/force-pruner.ts`, `src/ai/layer3/neutral-evaluator.ts`):** Discounted passive `1F` `Hit, Exceed` Ultra boosts (*Demon Cells*) when `gauge >= 2` pre-Exceed or near-affordable Exceeded (`-0.90` in `estimateQuickBoostValue`, `-0.85` in `scoreNeutralActionQuick`), raised MRV retention (`+0.85`), strengthened `dist >= 3` pure-armor continuous boost discounting (`-0.45 → -0.70`), penalized telegraphed passive boosts by close-range kits at `dist >= 4` (`-0.95` / `-1.35` with Force), softened Exceed defensive-wall (`>= 0.45`) penalty at `life >= 7`, and added partial-unlock closing bonus at `dist >= 4` (`curReach === 1` → `nextReach >= 3`).
- **Verification (`tests/gauntlet16-round4-upgrades.test.ts`):** Rebuilt `exceed_poc.html` (`5,219,260` bytes), strict worker `tsc` clean, `gauntlet16-round4-upgrades` **14/14 PASS**, `layer2-strike` **8/8 PASS**. Exact 26-game paired-seed re-test across all 13 other Gauntlet-14 fighters (both seats, `rollouts=16`, `workers=8`, `226.4s`, `0` illegal fallbacks, `0` draws, `0` deckouts): **WR `34.6% (9/26) → 50.0% (13/26)`** (`P1 5/13, P2 8/13`, `2–0` vs `guile`, `may`, `ramlethal`, `zangief`), games reaching `5G` **`10 → 15` (`+50%`)**, Exceeds **`6 → 9` (`60%` conversion)**, `otherOptPaid` **`18 → 9` (`-50%`)**, *Demon Cells* **`26 → 17` (`-35%`)**, *Heavy* **`16 → 10` (`-38%`)**, *GETB* Strikes **`3 → 6` (`2x`)**, *Spark Bolt* Strikes **`6 → 7`**, *Burst* **`10 → 12`**, `dive+o` self-whiffs **`0`**, `range45Stalls` **`40 → 35`**.

## 2026-12-31 — Iron Tager Data-Driven AI Fixes & Strategy-Guide Upgrades

- **Exceed Equity, Defensive Walls & Move-Cap Lifting (`src/ai/calibration/features.ts`, `src/ai/layer2/evaluator.ts`, `src/ai/layer3/neutral-evaluator.ts`):** Added cached `WeakMap` helpers `getExceedStaticMeta(charDef)` (`liftsMoveCap`, `defStatDelta`, `initStatDelta`) and `cardHasHitExceedBonus(card)`; raised `exceedBaseScale` (`(1.95 + 0.58 * min(6, exceedCost)) / 2.2`) and credited Exceeded defensive stat upgrades + lifted movement caps (cached on `CharKitMeta`) in both `Phi_post` and `V_leaf` without altering `weights.json` priors, eliminating Tager's `5G` Exceed equity inversion; softened passive initiative penalty for strong defensive walls; and excluded low-SPD/low-remGauge Astrals and sub-lethal `Hit, Exceed` Ultras from overriding Exceed.
- **Pull `setTimeOption`, `reactiveArmPerGauge`, Closing & Strategy-Guide Boosts (`src/ai/layer2/strike-resolver.ts`, `src/ai/layer3/ismcts.ts`, `src/ai/layer3/force-pruner.ts`, `src/ai/layer3/neutral-evaluator.ts`):** Simulated post-pull opponent distance without passing in `generatePlayerStrikeActions` and `pickFastRolloutStrikeSelection` to prune self-whiffing `dive+o` at Range 2 and conserve pre-Exceed Gauge on Normals that already reach; fixed `reactiveArmPerGauge` to use post-cost remaining Gauge (`gaugeCount - effCardGauge - setOptGaugeCost`) with proportional fragile `SPD <= 1` stun discounting (`-0.25 * max(0, effPow - 4)`) and pre-Exceed `Hit, Exceed` Ultra saving; added Range 4–5 closing urgency for close-range kits when out of range and `spdPerGaugeCard` recognition (`Spark Bolt`); and aligned Boost valuation with Tager's strategy guide (`0F` card-neutral `gainGauge + draw` Range-1 accelerator *Gadget Finger*, `0F` `Close/Pull + Strike` *Charge In* with zero-delta `d=1` guard, `Now: Strike` continuous boost lift, safe Astral *Burst* preference, and discounting `-2 SPD` *Heavy* when *Spark Bolt* is in range with `>= 2G`).
- **Verification (`tests/gauntlet16-round4-upgrades.test.ts`):** Rebuilt `exceed_poc.html` (`5,215,468` bytes); strict worker `tsc` clean; `gauntlet16-round4-upgrades` **13/13 PASS** (zero hardcoded `characterKey` branches, InfoSet isolation, Exceed equity/antisymmetry, `dive+o` pruned / `atomic_collider+o` retained, post-cost *King of Tager*, *Gadget Finger* / *Charge In* / *Spark Bolt*); `layer2-strike` **8/8 PASS**; `layer3-ismcts` **8/9 PASS** (only inline blob worker test differed due to pre-existing externally-trained `weights.json` `selfPlayGames: 180` vs VM sandbox). Verified on a 12-game paired-seed Tager probe (`rollouts=16, workers=6`, vs `hakumen`, `ramlethal`, `faust`, `zangief`, `axl`, `bang`, `0` illegal fallbacks, `0` draws, `meanTurns=36.2`): Exceed rate jumped **`0/4 → 2/3` (`66.7%`)** when reaching `5G` (immediately Exceeding at `T38` in `hakumen vs tager @40154`), `dive+o` self-whiffs dropped to **`0`**, *King of Tager* fired **`0`** times as a suicidal `SPD 0` attack (`5` *Burst* boosts), *Gadget Finger* **`9`** plays, *Charge In* **`4`** plays, `2–0` vs `ramlethal` (won forensic seed `tager vs ramlethal @40046` in 34 turns) and `2–0` vs `axl` (`4/12` overall).

## 2026-12-31 — Stage 2 Outlier Enemy AI Root-Cause Fixes

- **Hostile Debuff Accounting & Opponent Boost Counterplay (`src/ai/calibration/features.ts`, `src/ai/layer3/neutral-evaluator.ts`, `src/ai/layer3/force-pruner.ts`):** Added zero-allocation `countHelpfulOwnBoosts` and `getHostileSelfDebuffPenalty` so foreign-attached debuffs (e.g., `faust_snip_snip_snip` `-6 GRD`) penalize Strike initiation instead of granting Strike bonuses or filling the victim's own boost cap; added `b.statMods` and `b.onHit` deterrence to `scoreOpponentBoostCounterplay` (filtering foreign entries and clamping at `-2.4`); raised `discard_opp_boost` valuation (`1.45 * removedVal - 0.35 * forceCost`) so opponents actually strip `faust_love`; and strengthened Range 1–2 `defendingUltraCounters` deterrence.
- **Deck-Burn, Gauge Readiness, `life_for_draw`, Zoner Disengage & Rollout Parity (`src/ai/layer2/yield-policy.ts`, `src/ai/layer2/evaluator.ts`, `src/ai/layer3/neutral-evaluator.ts`, `src/ai/layer3/force-pruner.ts`, `src/ai/layer3/ismcts.ts`):** Applied unconditional Cycle-2 `baseDeckBurn` to all Platinum `reveal` choices (not just misses) plus `onStrikeCleanup` burn rate (`1.28`), low-hand `strike` bias tempering, and Cycle-2 `boost` draw guards in `isSuicidalNeutralAction`; tightened proactive Season 5 manual `reshuffle` (`discard >= 11`); added earlier pre-Exceed Gauge readiness (`>= 2G`) for `exceedCost >= 4` kits plus pre-Exceed `setTimeOption` Gauge conservation and `spdPerGaugeCard` / `reactiveArmPerGauge` / `liveStatMods` / discard-scaling POW in `pickFastRolloutStrikeSelection`; capped `life_for_draw` by real `handDeficit` (`max 5` post-boost, never overdrawing `maxHand`); penalized `-2 SPD` armor boosts vs `Ignore Armor` opponents; and broadened zoner Range-1 disengage (`preferredRanges[0] >= 2 && preferredRanges[1] >= 5`).
- **Verification (`tests/gauntlet16-round4-upgrades.test.ts`):** Rebuilt `exceed_poc.html` (`npm.cmd run build`), passed strict worker `tsc`, `61/61` AI regression tests + `6/6` standalone `calibration.test.ts` (`< 2 us Phi_post` / `< 5 us V_leaf`), and verified on a 16-game paired-seed probe (`rollouts=16, workers=8`, `0` illegal fallbacks, `0` draws, `0` deckouts, `meanTurns=30.9`: `platinum 2–0` vs `faust` with `7` declined reveals and `discard_opp_boost` used `1/3`, `axl 2–0` vs `may`, `akuma 1–1` vs `bang`, `ramlethal 1–1` vs `tager`, `tager_spark_bolt` down to `0.75/game`; note Tager still had `0/4` Exceeds).

## 2026-12-30 — 16-Fighter Gauntlet Enemy AI Upgrades (Round 4)

- **Combo-Turn Macros, Boost Synergy & Redundancy Pruning (`src/ai/layer3/force-pruner.ts`):** Added hand-aware `+POW`/`+SPD` synergy in `estimateQuickBoostValue` (rewarding `+POW` with fast attacks and `+SPD` with slow heavy attacks, gated when low-hand cantrip conditions are blocked), pruned duplicate non-cancel `stunImmune` continuous boosts, populated `cancelPlan.followUp` (`'strike'` / `'exceed'`), and boosted combo-starter (`boost+cancel`, `bonusAction` cantrips/gap-closers) survival past `maxMacros` rollout truncation.
- **Rollout Tactical Fidelity & Cancel Exploration (`src/ai/layer3/ismcts.ts`):** Gated `setFaceUpThisStrike` situationally (avoiding free reveal leaks), prevented dead Critical gauge spends on range-immune crits, and enabled bounded Cancel exploration inside `heavyRollout`.
- **Overdrive Tempo, High Ground, Ultra Preservation, Brick Escape & Reshuffle (`src/ai/layer3/neutral-evaluator.ts`):** Added symmetric Overdrive starvation equity (`evaluateSinglePlayerNeutralEquity`), Overdrive Strike urgency & anti-Overdrive safe spacing (`scoreNeutralActionQuick`), "The High Ground" Strike priority with active buffs/passive defense, lethal affordable Ultra Gauge preservation over Exceed (even for `onExceedMayStrike` kits), POW-wall breakpoint combo scoring, emergency `changecards` brick-escape cycling, and proactive Season 5 manual `reshuffle` timing.
- **Bounded Online Opponent Adaptation (`src/ai/layer1/bayesian-updater.ts`, `src/ai/layer2/strike-resolver.ts`, `src/ai/layer3/ismcts.ts`, `src/ai/layer3/policy.ts`, `src/ai/worker/protocol.ts`):** Added `computeOnlineOpponentProfile` using public `tendencies` + `observations` (`sampleCount >= 3`, clamped `lambda <= 0.22`, bounded prior weights `[0.8, 2.4]`), hashed `priorSig` into `eqCacheKey`, and wired online RNR priors into Champion `planNeutralTurn`, `quickStrikeCheck`, and `chooseStrike`.
- **Verification & Retro (`tests/gauntlet16-round4-upgrades.test.ts`, `tests/gauntlet16-ai-upgrades.test.ts`, `tests/gauntlet-miscalculation-fixes.test.ts`, `docs/gauntlet16-round4-ai-experience-and-suggestions.md`):** Added Round 4 unit/InfoSet/antisymmetry/benchmark coverage (`platinum` +3.25 / `millia` +6.5 / `ken` 0.0 diff with `0` missed lethals & `0` illegal fallbacks), repaired pre-existing assertions in `gauntlet16-ai-upgrades.test.ts`, rebuilt `scripts/modern-ai-bundle.js` + `exceed_poc.html`, and documented Round 4 engineering experience plus prioritized next AI upgrades.
- **Post-Round-4 14-Fighter Fast Screening (`docs/gauntlet14-recalibration-status.md` §1.10):** Ran `182/182` round-robin games (`runs=1, rollouts=16, workers=8`, `1542.20s`, `0` illegal fallbacks, `0` draws, `182` KOs / `0` deckouts, `P1 91W / P2 91W`), cutting avg match length `37.5 → 31.8` turns with `6/7` archetypes in-band (`rushdown` `44.2%`, `6/14` fighters in-band, spread `38.5 pp`, `CERTIFIED: NO`).
- **Stage 2 14-Fighter Full Certification Run (`docs/gauntlet14-recalibration-status.md` §1.11):** Completed `546/546` round-robin games (`runs=3, rollouts=64, workers=8`, `0` illegal fallbacks, `0` draws, `525` KOs / `21` deckouts, `P1 287W / P2 259W`, `meanTurns = 35.9`, spread `37.2 pp`, `7/14` fighters & `3/7` archetypes in-band, `7` `6–0`/`0–6` pairs, **`CERTIFIED: NO`**). Clear outliers at `n=78`/fighter: `faust` `69.2%`, `may` `65.4%`, `bang` `65.4%` (high) and `platinum` `32.1%`, `tager` `32.1%` (low).

## 2026-12-29 — 14-Fighter Gauntlet AI Deep Audit & Data-Driven Fixes (Round 3)

- **Yield & Resource Valuation Fixes (`src/ai/layer2/yield-policy.ts`, `src/ai/layer2/evaluator.ts`, `src/ai/layer2/strike-resolver.ts`):** Resolved stripped `zone_card_pick` payloads (`game/engine.js:5621` omits `boost`/`pow`/`spd`) back to full card objects so `deck_top` Continuous Boost recursion (Platinum *Cure . Typhoon*), `gauge` armory picks, and `hand` EX-pair picks work properly; softened `named_choice_effect` `reveal` reach gating (`0.35`); added non-lethal last-card starvation protection to `block_force`; guarded `gauge_spend_scaling` pre-Exceed Gauge for high-`exceedCost` / `gaugeCostsFree` fighters (Hakumen); rebalanced post-Strike `vRes` (`-0.08 * highHandExcess`, `0.24 * handQuality`, `0.30 * deck.length`) and matching Wild Swing mill cost/bonus; and enumerated opponent `spendCrit` columns on known face-up Strikes (`oppKnownFaceUpKey`) so defenders respect face-up + Critical lethals.
- **Conditional Threat Profiling, Neutral Pruning & Rollouts (`src/ai/layer3/neutral-evaluator.ts`, `src/ai/layer3/force-pruner.ts`, `src/ai/layer3/ismcts.ts`):** Parsed conditional card combat hooks (`Hit, Range`, `Hit: spend`, `Hit, Exceed`, low-hand POW, discard-scaled POW, and `wasHit` counters like *Hiiragi*) once per character into `CharKitMeta`; updated `getPublicThreatProfile` to use public `handCount` / explicit field projection (strictly ADR-0004 isolated — zero `opp.hand`/`opp.deck` reads) with `setTimeOption` reach/POW and mutual-Critical doubling; tightened passive continuous Boost caps (`2`, `3` for boost-armory), pre-Exceed Change Cards Gauge protection (Guile), thin-hand `Action` priority (Bang), free top-deck Boost + Strike priority (Faust), and off-range rollout scoring (`-2.4` vs `-0.6`).
- **Regression Suite (`tests/gauntlet-miscalculation-fixes.test.ts`):** Added Round 3 verification covering zero hardcoded gauntlet fighter keys in `src/ai/`, strict ADR-0004 isolation on `getPublicThreatProfile`, conditional POW/reach/counter threats (Akuma, Ramlethal, Baiken, Bang), stripped `zone_card_pick` + `reveal`, `block_force` starvation vs lethal defense, Hakumen pre-Exceed Gauge conservation, Guile/Bang/Boost-cap pruning, `oppKnownFaceUpKey` `spendCrit` enumeration, and exact zero-sum antisymmetry (`|Phi_0(p1)+Phi_0(p2)| < 1e-12`).

## 2026-12-28 — Electra Redesigned into Nora (*Streets of Rage 4*)

- **Replaced `electra` with `nora` (94 fighters, 11 *Streets of Rage*) across all layers:** Two-state **`Galsia` / `Galsiaaaaa!`** **Board Tokens** (`player.galsias`, `usesGalsias: true`, max 2) with Harass aura (`+1 POW`, `+1 POW/+1 SPD` if buffed), movement/Push-Pull Ambush (discard 1 or draw 1 if empty; Super Armor reverts `Galsiaaaaa!`), Stun counterplay (removes 1), and interactive `Action` (`needsGalsiaAction: true`). Kept `Electric Lash` and `Lightning Barrage` (`2G`, `GRD 2`), added 5 new SOR4 Nora whip/Galsia cards (`Leather Snare`, `Crack the Whip`, `Armored Rise`, `Galsia Ambush`, `Galsiaaaaa! Riot`), inspectable **Galsia Token Reference Card** (`render.js`, `shell.html`), **Modern Planner** support (`galsia_space`, `galsiaAction`, `neutral-evaluator.ts`), full Czech **Locale Overlay**, and locked semi-realistic SOR4 **Fighter Portraits** (`manifest.json`).
- **Audit Fixes:** Moved `Galsiaaaaa! Riot`'s `+2 POW, Ignore Armor` check into `hooks.before` (after `upgradeGalsia`), added `upgradeGalsia` to `preview.js`'s `beforeEngine`, fixed `charDef.action.label` function stringification in `force-pruner.ts`, added missing Galsia CSS classes in `shell.html`, and refreshed `attackStatMods` on `oppPos` changes during `Before:`.
- **Nora Repair (`game/ui.js`, `game/render.js`, `game/preview.js`, `game/ai.js`, `src/ai/layer3/neutral-evaluator.ts`, `assets/portraits/manifest.json`):** Rebuilt stale `exceed_poc.html`, fixed Nora's Galsia Action callout/log formatting (`Space N` / `Upgrade + Draw 1` instead of `Advance N`), added `blockedReason` for `needsGalsiaAction` on the Action button, matched `preview.js` `upgradeGalsia` closest-to-opponent sort order to `engine.js`, added `needsGalsiaAction` handling in Classic AI/Coach and Modern Planner (`neutral-evaluator.ts`), and regenerated Nora's 1:1 action-energy portrait to clear both `action-energy` audit errors (`spanW 58.9% → 94.4%`, `wingFgPct 0.0% → 13.6%`).

## 2026-12-27 — Golden Axe Arena Standee Sprites, Weapon Choreography & Thematic Ultra Spell VFX

- **Four Ryu-Inspired Golden Axe Arena Standees (`public/assets/aistudio/{axbattler,tyris,gilius,deathadder}_standee.jpg`, `public/assets/portraits/fast/aistudio/*`, `game/standees.js`):** Generated 4 full-body, head-to-toe 3/4 right-facing painterly comic-ink combat standees (`896×1200`, 100% VFX-free on pure `#FFFFFF` per the Universal Zero Baked-In VFX Standee Law) wielding canonical weapons (Ax Battler: two-handed steel broadsword; Tyris Flare: Storm Collectibles white crimson-trimmed bikini/bracers, red cuffed boots & silver medieval longsword with zero alpha-matte leaks; Gilius Thunderhead: horned Viking helmet, braided white beard, emerald tunic & double-headed battle-axe; Death Adder: bull-horned iron helmet, spiked pauldrons & solid-gold Golden Axe) with calibrated `weaponTip` UV sockets and arcade scale hierarchy (`gilius 0.90 < tyris 0.99 < axbattler 1.04 < deathadder 1.26`).
- **Weapon-Aware Choreography & 8 Thematic Ultra Spell Spectacles (`game/standees.js`, `game/standee-stage.js`, `game/playback.js`, `tests/standees.test.ts`):** Added WebGL2 Fresnel rim lighting, Exceed Awakening battle cries & weapon-anchored persistent Exceed auras, weapon-based Normal & Special slash arcs (`ga_weapon_slash`), ranged projectiles (`tyris_ember_bolt`, `deathadder_golden_axe_shockwave`), and 8 procedural Ultra spell renderers (`ga_volcano_eruption`, `ga_earthshaker`, `ga_fire_pillars`, `ga_dragons_breath` featuring a swooping Fire Dragon silhouette & full-stage inferno, `ga_thunder_bolt`, `ga_thunderheads_wrath`, `ga_crushing_judgment`, and `ga_wrath_of_the_golden_axe` featuring a giant phantom Golden Axe cleave & chaos lightning storm).

## 2026-12-27 — Golden Axe Quartet Portrait Overhaul (Canonical Equipment + MD Over-the-Top Action)

- **Canonical Source Material & Over-the-Top 90s Arcade Redraws (`assets/portraits/raw/{tyris,axbattler,gilius,deathadder}.jpg`, `assets/portraits/manifest.json`, `public/assets/portraits/*`, `docs/golden-axe-characters-design.md`):** Audited and regenerated all **4 Golden Axe** portraits in `ryu`/`cammy` semi-realistic painterly realism on pure `#000000` black with full 5-hallmark MD Over-the-Top Action energy (`12°` Dutch tilt, 35mm foreshortened weapon lunges, whipping hair/beard/sash, kiai roars, wing-breakout VFX) and zero `protectRects` black boxes or transparent cutout holes:
  - **Tyris Flare (`tyris`):** Replaced non-canon red/gold metal bikini armor, pauldrons, and curved scimitar with her exact canonical equipment from the Storm Collectibles reference (white crimson-trimmed halter bikini & briefs, white crimson-trimmed forearm bracers, bare hands, straight silver medieval longsword with ornate dark crossguard & gold ricasso filigree, whipping ginger hair with bangs) plus a roaring Fire Dragon flame eruption.
  - **Ax Battler (`axbattler`):** Replaced the Hercules-style blue toga & `protectRects` black box with his canonical bare-chested 1989 barbarian look (royal-blue loincloth, brown belt, studded leather bracers, bare hands cleaving a foreshortened steel broadsword amid volcanic magma shards).
  - **Gilius Thunderhead (`gilius`):** Upgraded from a static chest-hold pose with eaten trousers & edge-clipped lightning to a dynamic foreshortened battle-axe cleave in his canonical emerald tunic, horned Viking helmet, and whipping braided white beard (`0%` edge clip, solid trousers).
  - **Death Adder (`deathadder`):** Replaced the non-canon bat-winged helmet, dead-symmetrical frontal stance, and 4 `protectRects` black rectangles with his canonical bull-horned barbarian warlord helmet, bare dark-bronze arms, spiked gunmetal pauldrons, whipping crimson sash, and asymmetric smash with the solid-gold **Golden Axe**.
- **Pipeline Verification:** All `94/94` fighters SHA-256 hash-locked (`node scripts/import-portraits.mjs --audit`: `0` issues, `0` action-energy warnings, `0` non-Retina fast WebPs), rebuilt `exceed_poc.html`, and verified `tests/portraits.test.ts`, `tests/golden-axe.test.ts`, and live Chromium Fighter Select + Fighter Preview pop-out modals (`0` console errors).

## 2026-12-27 — 94-Fighter Differential, Semantic & InfoSet Audit + Methodology Doc

- **Engine vs. Strike Preview Parity (`game/preview.js`):** Wired `char.onPassThroughOpponent` inside `hitEngine.advanceSelf` and applied post-`Hit:` `guyExceedPassThroughPow` delta so Exceeded Guy's *Bushin Izuna Otoshi* at Range 1 matches `Engine` damage (`5 POW` vs `4 POW`), and added a conditional defending Preview note for Shiva's `defendingSpeedWinBonus`.
- **Card Text, ADR-0020 #1/#2 & InfoSet Hygiene (`game/cards.js`, `game/locales/cs-cards-{sf,mk,sor}.js`):** Raised `rashid_ysaar` (`sustainIfNotStunned`) from `0F` to `1F` (ADR-0020 #1), fixed `rashid_altair` EN/CS `boostText` (`+2 ARM, +3 GRD`) to match its executable `statMods`, added the `[+]` continuous marker and public deck-top/hand Information Set tracking to `roo_pouch_fake_out`, cleared stale `knownHandKeys` in `nu_calamity_sword`'s hand-to-deck shuffle, and upgraded 9 Normal-dominated Custom Fighter Boosts (`subzero_ice_ball`, `raiden_storm_cell`, `liukang_shaolin_stance`, `birdie_bull_head`, `baraka_chop_chop`, `kenshi_blade_reflect`, `kenshi_tele_flurry`, `kitana_throat_slice`, `kitana_edenian_razors`) so zero custom Boosts are dominated by shared `NORMALS`.
- **Regression Gate & Experience Doc (`tests/custom-fighters-audit.test.ts`, `docs/full-roster-94-audit-experience.md`, `docs/fighter-audit-experience-and-methodology.md`):** Added permanent automated tests enforcing ADR-0020 #1/#2, `[+]` prefix parity, InfoSet hygiene, and Guy/Shiva preview parity, and documented the full 94-fighter differential/semantic methodology and lessons learned.

## 2026-12-26 — Cross-Roster Error & Consistency Audit Fixes

- **ADR-0020 & Card Hook Alignment (`game/cards.js`, `game/locales/cs-cards-sor.js`):** Raised `rachel_tiny_lobelia`, `tyris_amazon_saber`, `tyris_ember_bolt`, and `tyris_flame_ward` Boost costs from `0F` to `1F` so all custom fighters satisfy `ADR-0020` #1 (zero `0F` `sustainIfNotStunned` Boosts). Removed the ignored `spd: 2` field from `roo_tail_whip_back_attack`'s `bonusIfSideSwapped` hook (Speed is reveal-locked) and clarified its EN/CS wording.
- **AI Parity (`game/ai.js`, `src/ai/layer3/ismcts.ts`, `src/ai/layer1/types.ts`, `src/ai/layer1/roster-adapter.ts`, `src/ai/calibration/features.ts`):** Added `powBonusIfDefending` and `grdBonusIfDefending` to `game/ai.js` and `ismcts.ts` scoring (matching `engine.js` and `preview.js`), and added `rangeExclude` filtering across both Layer 1 (`CardPool.canReachCore`) and Layer 2 (`canCardReachCore`).
- **Czech Locale Sync (`game/locales/cs-cards-{sf,mk,bb,ga}.js`):** Fixed stale/mismatched Czech text across F.A.N.G, Gouken, Urien, Juri, Ibuki, Kimberly, Rose, Scorpion, Raiden, Sonya, Liu Kang, Baraka, Kenshi, Kitana, Mai, Rachel, Tyris, Gilius, and Death Adder to match `game/cards.js` (stat values, Fatality thresholds, Kunai caps, Sustain/Draw/Push/Life effects).
- **Test & Script Hygiene (`tests/exceed.test.ts`, `package.json`):** Updated the hardcoded first-11 UI roster sequence in `tests/exceed.test.ts` for `adam` (`Adam Hunter`) and added `tests/streets-of-rage.test.ts` to the `npm test` script.

## 2026-12-26 — Streets of Rage Roster Implementation (83 → 94 Fighters)

- **Eleven Streets of Rage Core-Rules Custom Fighters (`game/cards.js`, `game/engine.js`, `game/preview.js`, `game/render.js`, `game/fighter-preview.js`, `game/shell.html`, `game/locales/cs-cards-sor.js`, `game/locales/cs-ui.js`, `scripts/validate-card-schema.mjs`, `scripts/build-game.mjs`):** Implemented all **11** fighters (`axel`, `blaze`, `adam`, `maxthunder`, `skate`, `roo`, `ash`, `mrx`, `shiva`, `electra`, `jet`) with `isStreetsOfRage: true, isCustom: true`, `30`-card ADR-0020-compliant decks (`1F` on every `sustainIfNotStunned` Boost), `.fp-modal.season-sor` aura, unique Fighter Preview dossier ranks `84–94`, complete Czech localization (11 fighters + 77 cards + `Poskoci`/`Zelené HP`/`Ve vzduchu` HUD badges), `native/generated/card-dsl.json` export (`94` fighters), and **zero** Streets of Rage character-key branches in `src/ai/`.
- **Engine, UI & AI Fixes (`game/engine.js`, `game/render.js`, `src/ai/layer3/force-pruner.ts`):** Added declarative engine/preview support for Syndicate Mooks (`usesMooks`, max 2 FIFO, discard/Life on entry, Exceed sacrifice burst), Green Health banking (`greenHealthBank`, max 4, Stun wipe, Range-1 heal), *Airborne* hover & Exceed corner-vault (`usesAirborne`), Normal Push/Pull immunity (`normalPushPullImmune`), defending Speed-win parry (`defendingSpeedWinBonus`), gap-range exclusion (`rangeExclude`), `attackStatModsTracksOppMove` refresh, and cross-turn `nextAttackPowBonus` persistence. Fixed `esc()` in `game/render.js` to escape double quotes so `Eddie "Skate" Hunter` does not break HTML attributes like `aria-label`, and added declarative `self_move_up_to` Boost scoring in `src/ai/layer3/force-pruner.ts`.
- **Balance Tuning (`game/cards.js`):** Mirrored 8-game headless sweeps (`ryu`/`ken`/`guile`/`zangief`) flagged `maxthunder` (`12.5%`), `skate` (`87.5%`), and `jet` (`87.5%`). Stat adjustments brought all 11 SOR fighters into `25.0%–75.0%` (`48.9%` mean): `maxthunder` → `50.0%` (`thunder_tackle` SPD `3→4`/ARM `1→2`, `atomic_drop` POW `6→7`/SPD `3→4`, `spinning_knuckle_bomb` POW `4→5`), `skate` → `75.0%`, `jet` → `50.0%`.
- **Portraits, Tests & Browser Verification (`assets/portraits/manifest.json`, `public/assets/portraits/popouts/*`, `game/portraits.js`, `tests/streets-of-rage.test.ts`):** Generated, audited, and SHA-256-locked all `94/94` portraits (`0` issues, regenerated wide Action-Energy portraits for `axel`, `shiva`, and `jet`). Verified `tests/streets-of-rage.test.ts` (`14/14`), `tests/i18n.test.ts`, `tests/blanka-dhalsim.test.ts`, `tests/custom-fighters-audit.test.ts` (`14/14`), `tests/final-fight.test.ts`, `tests/roster-parity-tasks1-3.test.ts`, `tests/all-fighters-miscalculation-fixes.test.ts`, `tests/golden-axe.test.ts`, `tests/four-custom-fighters.test.ts`, and `tests/wave1-fighters.test.ts`, plus live Playwright checks of the `Streets of Rage (11)` grid, Fighter Previews (`axel`, `shiva`, `jet`, `mrx`, `maxthunder`, `electra`), Czech modal, live match HUD/Mook token, and `390×844` mobile layout (`0` console errors/warnings).

## 2026-12-26 — Final Fight Roster Implementation (73 → 83 Fighters)

- **Ten Final Fight Core-Rules Custom Fighters (`game/cards.js`, `game/engine.js`, `game/preview.js`, `game/render.js`, `game/ui.js`, `game/fighter-preview.js`, `game/shell.html`, `game/locales/cs-cards-ff.js`, `game/locales/cs-ui.js`, `scripts/validate-card-schema.mjs`, `scripts/build-game.mjs`):** Implemented all **10** fighters (`haggar`, `cody`, `guy`, `maki`, `poison`, `hugo`, `abigail`, `sodom`, `belger`, `rolento`) with `isFinalFight: true, isCustom: true`, `30`-card Core-rules decks (no Street Drops crate), `.fp-modal.season-ff` styling, unique Fighter Preview dossier ranks `74–83`, complete Czech localization (10 fighters + 70 cards), `native/generated/card-dsl.json` export (`83` fighters), and **zero** Final Fight character-key branches in `src/ai/`.
- **Engine Fix & Balance Tuning (`game/engine.js`, `game/cards.js`):** Removed premature `setOptionStunImmune = false` resets at the start of `resolveStrikeSteps` in `game/engine.js` (so Haggar's *Double Lariat* set-time Stun Immunity persists through Strike resolution and clears only in `resetStrikeState`). Tuned Andore (`hugo`) after 12-game headless balance checks lifted him from `16.7%` (deckout losses) to `58.3%` (`7-5-0`, all KOs): restored `2× dive` / `1× block` normals and bumped `hugo_palm_bomber` (`4 → 5`) and `hugo_gigas_breaker` (`7 → 8`).
- **Portraits, Browser Verification & Tests (`assets/portraits/manifest.json`, `public/assets/portraits/popouts/*`, `game/portraits.js`, `tests/final-fight.test.ts`):** Generated, audited, and SHA-256-locked all `83/83` portraits (`0` issues); during live Playwright verification, caught and fixed oversized `protectRects` on all 10 Final Fight popouts that left opaque black rectangles (`8.9%–25.7%` → `0.13%–1.76%` near-black in overhang), rebuilt `exceed_poc.html`, verified clean Fighter Preview popouts (`rolento`, `haggar`, `maki`, `belger`), Czech HUD (`Miny 0/2`), and zero mobile overflow (`390×844`). Verified `408/408` passing tests (`tests/final-fight.test.ts` + aligned roster expectations in `tests/exceed.test.ts`, `tests/blanka-dhalsim.test.ts`, `tests/gauntlet-ai-audit.test.ts`, `tests/kimberly.test.ts`, and `tests/calibration.test.ts`).

## 2026-12-26 — Final Fight (9+1) & Streets of Rage (10+1) Fighter Design Docs

- **Beat 'Em Up Crossover Fighter Designs (`docs/final-fight-characters-design.md`, `docs/streets-of-rage-characters-design.md`, `docs/roster-archetype-balance-analysis.md`, `README.md`):** Designed all **19** fighters from `Final_Fight___Streets_of_Rage_Guide_8eb04603.md` plus **2** bonus Crossover Box candidates (`Rolento`, `Jet`) and optional **Street Drops** mode from `Exceed_Crossover_Box___Metro_City_vs._Wood_Oak_City_43514ea0.md` (`30`-card decks, `ADR-0020`-compliant Boosts/keywords, `N = 92` at `χ² = 0.98` or `N = 94` at `χ² = 0.87`):
  - **Final Fight (`9+1` fighters, Core Exceed space-denial, `1.5 ★½ – 2.0 ★★` Ryu-tier Complexity):** `haggar` (`grappler`, corner-herding & *Mega Crash*), `cody` (`footsies`), `guy` (`rushdown`), `maki` (`mixup`), `poison` (`zoner`, `{1}` `±1 RNG` shift in Exceed), `hugo` (`grappler`), `abigail` (`setup`), `sodom` (`footsies`), `belger` (`zoner`), plus bonus `rolento` (`setup`, minefield grid).
  - **Streets of Rage (`10+1` fighters, *SoR 2–4* momentum & risk-reward trades, `2.0 ★★ – 3.5 ★★★½` Complexity):** `axel` (`rushdown`), `blaze` (`footsies`), `adam` (`counter`), `maxthunder` (`grappler`, Green-Health bank + *Iron Curtain*), `skate` (`mixup`), `roo` (`mixup`), `ash` (`rushdown`), `mrx` (`setup`, two-phase *The Throne → Off the Throne* Syndicate sacrifice), `shiva` (`counter`), `electra` (`zoner`), plus bonus `jet` (`zoner`, *Airborne* hover).

## 2026-12-26 — Option B Custom Fighter Archetype Rebalance (5 Redesigns, χ² = 7.45 → 0.93)

- **Five Custom `rushdown` Fighters Mechanically Redesigned (`game/cards.js`, `game/preview.js`, `game/fighter-preview.js`, `game/locales/cs-cards-{gg,sf,mk,bb}.js`, `native/generated/card-dsl.json`):** Rebalanced roster archetype distribution at `N = 73` (`rushdown 18→13`, `counter 7→10`, `setup 9→10`, `grappler 8→9`, `R+M 39.7%→32.9%`, `χ² = 0.93`, `p = 0.99`) with zero new fighters/portraits:
  - **Slayer** (`slayer`, GG, `rushdown → counter`): Defending Special/Ultra `+1 GRD & Ignore Armor` (`+1 POW` in Exceed), non-Stun damage Life drain (`1` defending / `1–2` in Exceed), `Dandy Step` `+2 SPD` reversal, `3× gg_focus, gg_sweep`.
  - **Laura** (`laura`, SF, `rushdown → grappler`): Dynamic Range 1 clinch aura (`attackStatModsDynamicRange: true`: `+1 POW, +1 GRD`, plus `Ignore Armor` in Exceed), Advantage-turn `+1 SPD` (`+1 GRD` Exceed), `Ignore Guard` *Sunset Wheel*, `Pull 2` *Thunder Clap*, `Pull 1` on *Split River* / *Linear Movement* / `onExceed`.
  - **Johnny Cage** (`johnnycage`, MK, `rushdown → counter`): Defending Special/Ultra `+1 GRD` (`+1 ARM, +1 GRD` in Exceed), Spotlight Gauge/Advantage `attackHitHook` on both Face Up and Defending hits, `Nut Punch` `+2 SPD` reversal, `Rising Shadow` defensive boost, `3× Focus, Sweep`.
  - **Makoto Nanaya** (`makoto`, BB, `rushdown → counter`): Defending Special/Ultra `+1 ARM, +1 GRD`, Exceeded `wasHit` `+2 POW` `attackBeforeHook` counter, `3× Focus, Sweep`, plus ADR-0020 fixes on `Lunatic Upper`/`Mars Chopper` boosts and removing `Ignore Guard` from Astral Heat `Planet Crusher`.
  - **Juri Han** (`juri`, SF, `rushdown → setup`): Added `≥ 2` stored Fuha `+1 GRD` Special/Ultra passive (synced with post-spend `preview.js`), setup speed/guard calibration, and `3× Cross, Sweep / 1× Assault, Grasp`.
- **Docs & Tests (`docs/{slayer,laura,johnnycage,makoto}-character-design.md`, `docs/roster-archetype-balance-analysis.md`, `docs/custom-fighter-wr-watchlist.md`, `tests/*`):** Synced design docs, roster balance tables, Czech overlays, Fighter Preview dossiers, and unit/consistency/i18n/native test suites.

## 2026-12-26 — Faust Cross-Owner Boost Belief Fix, Gauntlet Checkpointing & Kael Reuse Note

- **Cross-Owner Continuous Boost Accounting (`src/ai/layer1/roster-adapter.ts`, `src/ai/layer2/strike-resolver.ts`, `tests/layer2-strike.test.ts`):** Added owner-aware `extractOwnPublicBoostKeys` and `extractExtraOppBoostKeys` helpers and wired them into `createBeliefStateFromPublicSnapshot`, `buildOpponentBeliefForTier`, `normalizeOpponentSnapshotForStrike`, and `solveStrike`, resolving Faust's 1-card `Hidden zone mismatch` (`faust_snip_snip_snip`) and mirror-match boost double-counting with unit regression tests and clean 12-game `faust` / `zato1` sanity probes (`0` errors, `0` illegal fallbacks).
- **Resumable Gauntlet Tooling & Docs (`scripts/benchmark-ai.mjs`, `docs/gauntlet14-recalibration-status.md`, `docs/kael-character-design.md`):** Added `--checkpoint=<jsonl>` and `--batch=<N>` flags to `--mode=gauntlet-rr`, updated `docs/gauntlet14-recalibration-status.md` with the `faust` (`4W–2L`) vs `zato1` (`1W–5L`) sanity findings and ready-to-run Stage 1/2 commands, and added a design-reuse note to `docs/kael-character-design.md`.

## 2026-12-26 — Custom Fighters Fun, Tactical Logic & Balance Pass (All 32)

- **Audit, Glossary & ADR-0020 (`docs/custom-fighters-fun-tactical-balance-audit.md`, `docs/adr/0020-custom-fighter-power-budget-and-counterplay-guardrails.md`, `docs/adr/0018-custom-fighter-cross-layer-contract.md`, `GLOSSARY.md`):** Recorded the full 32-custom-fighter audit against Official/Gauntlet baselines, added **Reveal-Locked Range** vs. **Live Range** to `GLOSSARY.md`, retired F.A.N.G's 34-card grandfather exemption in `ADR-0018`, and codified the five custom-fighter guardrails in `ADR-0020`.
- **P0 Rules, UI, Preview & Modern Planner Fixes (`game/ui.js`, `game/render.js`, `game/engine.js`, `game/preview.js`, `src/ai/`):** Fixed Rashid `actionPrepare` crash (`ui.js`), `Block` `wind_enhanced_choice` guard (`engine.js`), and `Spinning Mixer` R1 self-whiff; wired Birdie `exceed_pull_choice` (`ui.js`/`render.js`); recorded `ctx.hitRange` for Mai `attackHitHook`; gated post-`Before:` `attackStatMods` refresh on `attackStatModsDynamicRange: true`; gated no-op `scorpion_exceed_pull_choice`, `kitana` back-wall retreat, `ehonda` wall-pin `grasp_move`, `fang` `afterPoisonIfNotHit` (`range <= 3`), and `maybeAskCritical` (zero-Critical fighters); fixed `features.ts`, `force-pruner.ts`, `neutral-evaluator.ts`, `yield-policy.ts`, and `ismcts.ts` AI blindspots (`scorpion_hellport`, `juri_shikusen`, `juri_kaisen_dankairaku`, `balrog_dash_low` `close: 4`, retreat polarity, Ibuki Kunai/Horokudama, Rashid `arabian_skyhigh`/`Wind Draft`/`Altair`, `johnnycage` Face-Up, `subzero` boost counterplay, `kimberly`/`laura` `onHit`, `mai`/`rachel` Overdrive, `ismcts.ts` fast rollout `attackStatMods`/`armBonusIfDefending`); added `axbattler` Push-draw & `gilius` `wasHit` badges in `preview.js`.
- **Tier A–C Card, Normal-Split & Balance Updates (`game/cards.js`, `game/locales/cs-cards-sf.js`, `scripts/validate-card-schema.mjs`, `native/generated/card-dsl.json`):** Standardized **F.A.N.G** to a 30-card deck (removed `fang_nikankyaku` & `fang_nishodoku`, added 4 Criticals + Czech overlay, emptied `GRANDFATHERED_CUSTOM_NON_30`); updated `urien`, `gouken`, `rachel`, `kitana`, `kenshi`, `sonya`, `tyris`, `rashid`, `mai`, `scorpion`, `baraka`, `ibuki`, `makoto`, `raiden`, `liukang`, `rose`, `kimberly`, `deathadder`, `birdie`, `dhalsim`, `subzero`, `johnnycage`, `slayer`, `laura`, `axbattler`, `gilius`, `balrog`, `juri`, and `ehonda` per the audit (`goro` frozen at `52.8%`).

## 2026-12-25 — Golden Axe Fighter Quartet Implementation (69 → 73 Fighters)

- **Four Golden Axe Core-Rules Custom Fighters (`game/cards.js`, `game/engine.js`, `game/preview.js`, `game/fighter-preview.js`, `game/shell.html`, `game/locales/cs-cards-ga.js`, `game/locales/cs-ui.js`, `scripts/validate-card-schema.mjs`, `scripts/build-game.mjs`):** Implemented all 4 fighters from `docs/golden-axe-characters-design.md` (`isGoldenAxe: true, isCustom: true`, uniform `2×8` `NORMALS` = `30`-card main decks, Core Rules without extra season overhead, `Golden Axe` roster set & `.fp-modal.season-ga` styling):
  - **Ax Battler** (`axbattler`, `footsies`, `exceedCost: 3`): Once-per-Strike `pushDrawCards: 1` (works even against arena edge, blocked by `movementImmune`, no Volcano Eruption boost double-draw), `onExceed` Push 1 + Draw 1, and Exceeded Range 2–4 Special/Ultra `+1 POW / +1 GRD`.
  - **Tyris Flare** (`tyris`, `setup`, `exceedCost: 3`): Cleanup `*onStrikeCleanup` top-of-deck to Gauge (`Dragon Kindle`) when holding a Continuous Boost (`expireToGaugeAtStartOfNextTurn` `Magic Potion` or `sustainIfNotStunned` wards) without being Stunned, plus Exceeded Continuous Boost `+1 POW / +1 SPD`.
  - **Gilius Thunderhead** (`gilius`, `counter`, `exceedCost: 3`): Defending Special/Ultra `+1 GRD` (`+1 ARM / +1 GRD` Exceeded), `attackBeforeHook` non-Stun `wasHit` `+2/+3 POW` counter-swing (triggers even on 0 damage after Armor), and `Storm Brace` `wasHit`-to-Gauge ward.
  - **Death Adder** (`deathadder`, `grappler`, `exceedCost: 4`): Range-1 Special/Ultra `Ignore Armor` (`+2 POW` Exceeded), `onExceed` Pull 2 (not past) + Draw 1, plus `engine.js` & `preview.js` dynamic `Before:` distance grant & revocation fix (`_nonCharIgnoreArmor`/`_nonCharIgnoreGuard`).
- **Portraits, Native DSL, Localization & Tests (`assets/portraits/*`, `game/portraits.js`, `native/generated/card-dsl.json`, `tests/golden-axe.test.ts`):** Generated and SHA-256-locked pure `black-matte` portraits/headshots/popouts (`73/73` locked, `0` issues), added complete Czech translations in `game/locales/cs-cards-ga.js`, updated roster counts (`69 → 73`) across test suites, exported `card-dsl.json`, and added full engine/Preview/i18n/AI verification in `tests/golden-axe.test.ts`.

## 2026-12-25 — Wave 1 Custom Fighter Expansion (63 → 69 Fighters)

- **Six New Tactical Custom Fighters (`game/cards.js`, `game/engine.js`, `game/preview.js`, `game/render.js`, `game/ui.js`, `game/fighter-preview.js`, `game/locales/cs-cards-{sf,mk,bb}.js`, `scripts/validate-card-schema.mjs`, `src/ai/`):** Implemented all six Wave 1 (`Vlna 1`) fighters from `docs/roster-archetype-balance-analysis.md`, closing all four empty `Season × Archetype` matrix cells (`SF×Counter`, `MK×Counter`, `MK×Zoner`, `BB×Footsies`) and adding SF/BB `Setup` anchors:
  - **Gouken** (`gouken`, SF, `counter`): Defensive Power of Nothingness counter-chi trigger (+1 Gauge & 1/2 Life Loss on survived defensive hits), Kongoshin `wasHit` counter-armor, and Denjin Hadoken.
  - **Kenshi** (`kenshi`, MK, `counter`): Range 2–4 defensive stat pocket (+1 SPD/+1 ARM, +1 POW & Hit Push 1 in Exceed), Blade Reflect (`Range 3+` immunity + miss Life Loss & Gauge), and `Telekinetic Shred` Fatality (`≤ 7`).
  - **Kitana** (`kitana`, MK, `zoner`): Range 3+ initiator Speed/Power scaling, Exceed optional Retreat 1, Fan Lift movement lock, Square Boost retreat choice, and `Royal Decapitation` Fatality (`≤ 7`).
  - **Mai Natsume** (`mai`, BB, `footsies`): Range 2–3 spear-tip initiator scaling, Exceed Hit Push/Pull 1, 3-option Overdrive (`Advance 1 / Retreat 1 / Draw 1`), Tsukihana/Suzuran self-spacing, and `Himeyuri` Astral Heat.
  - **Urien** (`urien`, SF, `setup`): Continuous-Boost setup aura (`+1 POW`, `+1 ARM` in Exceed) paired with once-per-Strike Aegis Reflector mirror-bounce Life Loss (`1`/`2` Life on Push/Pull) and sustained `Aegis Reflector` movement lock.
  - **Rachel Alucard** (`rachel`, BB, `setup`): Directional `Silpheed Wind` Character Action (`Push 1 or Pull 1`, `+Draw 1` in Exceed), 3-option Overdrive, sustained Range 2–4 `Tiny Lobelia` shock trap, Exceed Boost `+1 SPD / +0~1 RNG`, and `Clownish Calendula` Astral Heat.
- **Engine, Preview, Portraits, Docs & Tests (`assets/portraits/manifest.json`, `game/portraits.js`, `native/generated/card-dsl.json`, `tests/wave1-fighters.test.ts`, `docs/{gouken,kenshi,kitana,mai,urien,rachel}-character-design.md`):** Added generic declarative hooks (`pushPullBoostLifeLoss`, `onOpponentMiss`, `wasInitiator` in `onAfterStrike`, `onEndOfStrikeMinRange`/`onEndOfStrikeLifeLoss`, and custom `directionLabels` for `needsDirection` actions), generated and SHA-256-locked pure `black-matte` arcade portraits for all 6 fighters (`69/69` locked, `0` audit issues), exported `card-dsl.json`, added complete Czech localization, and verified full unit/AI/browser suites.

## 2026-12-25 — Ultra-Simple Core Exceed Beginner Fighter Designs (`Kael` & `Golden Axe` Quartet)

- **Golden Axe Beginner Quartet Design v2 (`docs/golden-axe-characters-design.md`, `README.md`):** Designed and post-critique redesigned **Ax Battler** (`footsies`, `2G/3G`, Push-draw spacing), **Tyris Flare** (`setup`, `2G/4G`, Cleanup Sustained Magic-Potion Gauge brewing), **Gilius Thunderhead** (`counter`, `1G/2G`, Special/Ultra-scoped armored counter-swing, zero stall healing), and **Death Adder** (`grappler`, `2G/4G`, Range-1 `Ignore Armor` pull-vortex boss with canonical axe kit) as Core-rules beginner fighters (`1.0 ★ – 1.25 ★` Mechanical Complexity — simpler than Ryu, `28/28` unique non-dominated Boosts, zero extra season mechanics, `69 → 73`, `χ²` `14.49 → 11.67`).
- **Seasonless Beginner Design (`docs/kael-character-design.md`, `README.md`):** Designed **Kael** (`kael`), a standalone `Core Exceed` beginner `Footsies` fighter with zero season mechanics, zero bespoke prompts (`1.0 ★` Complexity / `1.0 ★` Play Difficulty), standard `2×8` Normals (`30`-card deck), automatic non-Stunned `≤ 5` hand draw Innate, and 7 fundamental-teaching Specials/Ultras.

## 2026-12-24 — Roster Archetype Balance Analysis & Custom Expansion Plan

- **Archetype Audit & Expansion Proposal (`docs/roster-archetype-balance-analysis.md`, `README.md`):** Audited all 63 fighters across the 7 canonical `PersonaStyle` archetypes (`41` Official + `22` Custom), identified the 4 unannotated official fighters (`bang`, `may`, `ramlethal`, `ino`) falling back to `rushdown`, mapped the 4 empty `Season × Archetype` cells (`SF×Counter`, `MK×Counter`, `MK×Zoner`, `BB×Footsies`), and documented a 2-wave 12-fighter Custom expansion plan (`63 → 75`, reducing `χ²` from `19.56` to `10.21`).

## 2026-12-23 — Guile Deferred Move Clauses & Change Cards Follow-Up / Gauge Fixes

- **Post-Draw Follow-Up Strike Safety & Pre-Exceed Gauge Conservation (`src/ai/layer3/policy.ts`, `src/ai/layer3/force-pruner.ts`, `src/ai/layer3/neutral-evaluator.ts`):**
  - Guarded `wantsChangeCardsFollowupStrike`, `wantsBoostFollowupStrike`, and `wantsExceedFollowupStrike` on live post-action `hasInRangeFollowup` even when `pendingFollowupStrikeDecision` was set pre-action, and re-evaluated `quickStrikeDelta > -2.5` on actual post-draw hands in `wantsChangeCardsFollowupStrike` to eliminate blind guaranteed-whiff Strikes.
  - Conserved pre-Exceed Gauge on `Change Cards` when `!player.exceeded && gaugeCount <= exceedCost && player.hand.length >= 3` while preserving low-hand (`<= 2` cards) and Exceeded/surplus-Gauge `1G -> 3` draw valuation. Zero hardcoded `characterKey` branches in `src/ai/`.
- **Guile's 4 Deferred `Hit/After: Move` Clauses Implemented (`game/cards.js`, `game/engine.js`, `game/preview.js`, `game/render.js`, `game/ai.js`, `scripts/validate-card-schema.mjs`, `native/generated/card-dsl.json`):**
  - Wired `flash_kick` (`afterSelfMove: { amount: 1 }`), `sonic_boom` (`afterSelfMove: { min: 1, max: 2 }`), `spinning_back_knuckle` (`hitSelfMove: { amount: 1 }` alongside `randomDiscardFromHand`), and `flash_explosion` (`afterSelfMove: { amount: 2 }`); added generic `hooks.hitSelfMove` resolution, Strike Preview `Hit: Move` / accurate `After: Move` badges, UI/legacy-AI `hit` timing support, and regenerated `native/generated/card-dsl.json`.
- **Tests & Docs (`tests/gauntlet-miscalculation-fixes.test.ts`, `docs/gauntlet-miscalculation-audit-and-fixes.md`):** Added unit, engine, preview, and AI regression tests for all fixes and appended post-fix Guile H2H benchmark comparison to `docs/gauntlet-miscalculation-audit-and-fixes.md`.

## 2026-12-23 — Full 12-Fighter Balance Gauntlet AI Miscalculation Fixes

- **Character-Agnostic Layer 2 & Layer 3 Planner/Rollout/Policy Fixes (`src/ai/calibration/features.ts`, `src/ai/layer3/persona.ts`, `src/ai/layer2/evaluator.ts`, `src/ai/layer3/force-pruner.ts`, `src/ai/layer3/neutral-evaluator.ts`, `src/ai/layer3/policy.ts`, `src/ai/layer3/ismcts.ts`):**
  - Eliminated passive continuous-boost stacking and deckout loops (`may vs tager`, `ken vs millia`) via stronger `boostsInPlay` diminishing returns, thin-deck draw/mill guards, exact `optionalForceSpend.triggersStrike` `:nospend` penalties (`may_great_yamada_attack`), `resetHandTarget` discard-vs-draw evaluation (`may_arisugawa_sparkle`), and cross-up conditional credit (`millia_tandem_top` `:adv` vs `:ret`).
  - Added accurate boost/action valuations and zero-effect pruning across all 12 gauntlet fighters: `grantsBeforeInteractiveMove` (`bang_fatal_eruption`), `beforeCloseCount` persona classification (`may` `rushdown`), proportional Exceed stepping-stone Gauge valuation for `exceedCost > 2` (`ragna:4`, `tager:5`, `hakumen:8`), `changeCardsForceBonus` first-Gauge Force pricing (`guile`), `life_for_draw` `:base` vs `spend * lifePerDraw` (`ragna_hells_fang`), `simulateAdvance` Advance pass-over (`ino`), `planning.draws` & thin-deck guards (`bang`, `ken`), and pruning of duplicate/blank boosts (`one_vision`, `tager_spark_bolt`, `tager_sledgehammer`, `ram_mortobato` @ 0G, `ram_dauro` @ 0 Specials, `haku_guren`, `haku_zantetsu` @ R!=3).
  - Updated `policy.ts` (`Before: Close/Advance` mulligan reach, 0-Force `+2 POW`/`triggersStrike` continuous-boost keeps, `chooseDeckLookAction` duplicate/thin-deck guards, generic `fromWildSwing` `chooseCritical`) and `ismcts.ts` (`spdBonusIfDefending` & `"Before: If you were hit"` `stunImmune` defending-vs-initiating selection). Zero hardcoded `characterKey` branches in `src/ai/`.
- **Regression Tests & Report (`tests/gauntlet-miscalculation-fixes.test.ts`, `docs/gauntlet-miscalculation-audit-and-fixes.md`):** Added unit/planner regression coverage for all 12 gauntlet fighters (including May persona, Ragna/Guile/Tager/Bang/Hakumen/Millia/Ken/Axl/Ramlethal/I-No checks) and verified clean KO completions across all 6 Champion gauntlet matchup pairs (`0` deckouts, `0` illegal fallbacks); documented follow-up root causes and results in `docs/gauntlet-miscalculation-audit-and-fixes.md`.

## 2026-12-22 — Full-Roster Tasks 1–4 Parity Audit (Preview, Yields, Layer 1/Layer 2 & E2E)

- **Strike Preview & Mid-Strike Yield/Coach Parity (`game/preview.js`, `game/engine.js`, `game/ai.js`, `game/ui.js`, `src/ai/layer2/yield-policy.ts`, `src/ai/layer2/types.ts`):** Aligned `canPlayEXCard` (`freeIfEmptyHand`), `hasStochasticVariance`, Rashid Tailwind `pathEntersOrCrosses` and `oppOnWhirlwindAtHitStart`, Akuma `doublePositivePowBonuses`, Platinum pre-revive, Tager post-Gauge-payment `spdPerGaugeCard`, and `_unresolved` boost fallback in `game/preview.js`; added `selfCannotHitIfSideSwap`, `named_choice_effect` `close`, `rangeImmuneRanges`-aware `self_move`, unified `resolveAIStrikeRequest` / Coach `exec.kind` branches (`mid_wind_enhanced`, `mid_place_whirlwind`, `mid_altair_consume_whirlwind`, `mid_gauge_spend_scaling`, `mid_scorpion_exceed_pull`), Initiator Free-Critical state preservation, and `oppBoostMods` forwarding in `game/ui.js`.
- **Layer 1 `CardPool.canReach` & Layer 2 CFR+ 63-Fighter Parity (`src/ai/layer1/types.ts`, `src/ai/layer1/roster-adapter.ts`, `src/ai/layer1/bayesian-updater.ts`, `src/ai/layer2/strike-resolver.ts`):** Achieved 100% reach parity across all 63 fighters (`exceeded` × `dist` 1..6 × `gauge` 0/1/3) by guarding `minGaugeExtra`/`perGaugeSpendMax` with `!freeGauge` (`hakumen`), enforcing exact `beforeMoveAsFar` / `beforeMoveThenClose` landing checks (`vega`, `cammy`), forwarding `oppWhirlwindPos`/`oppBoostCount`/`oppHandCount` in `buildReachOpts`, and gating `beforeOptionalForceSpendForPull` (`scorpion`) on spare Force.
- **Tests, Rebuild, Live E2E & Report (`tests/roster-parity-tasks1-3.test.ts`, `package.json`, `exceed_poc.html`, `docs/all-fighters-miscalculation-audit-and-fixes.md`):** Registered `tests/roster-parity-tasks1-3.test.ts` (**43 test files / 360 subtests passed, `0` failures**, `tsc --noEmit` **0 errors**), rebuilt `exceed_poc.html`, verified live headless Chromium E2E (`Rashid vs Balrog CPU Champion`: all 63 fighters, Worker bridge, Strike Preview telegraphs, Coach, combat resolution, 0 console errors), and documented results in `docs/all-fighters-miscalculation-audit-and-fixes.md`.

## 2026-12-22 — All-63-Fighters Miscalculation Audit & Parity Fixes

- **Full-Roster Planner, Rollout & Policy Parity (`src/ai/calibration/features.ts`, `src/ai/layer3/force-pruner.ts`, `src/ai/layer3/neutral-evaluator.ts`, `src/ai/layer3/ismcts.ts`, `src/ai/layer3/policy.ts`):** Expanded `probeOnExceedMeta` to safely detect all 45 `onExceed` hooks (`mayStrike`, `mayAction`, `mayHandToGauge`, draws, closes, retreats) and added declarative `firstCancelOnly` on `CancelBehaviorInfo` (eliminating the final two hardcoded fighter-key branches `tager`/`ky` in `src/ai/`); enforced `canPayStrikeCard` for single and EX strikes in IS-MCTS fast rollouts (`forceCost` Specials + Goldlewis `exExtraGaugeCost`); fixed `optional_hand_to_gauge` `:keep` (`sol`, `baiken`, `giovanna`), `optionalForceSpend.triggersStrike` post-boost distance & `+optstrike`/`:nospend` branching (`may`, `happychaos`, `zato1`, `goldlewis`), Exceed macro branching (`happychaos`, `giovanna`, `balrog`, `mbison`), Balrog Dash Low Cancel suppression while Charged, Taokaka Overdrive Advance cross-up simulation, `applyBoostDistDelta` (`self_retreat`/`self_close`/`gauge_or_move`), and full `policy.ts` payload forwarding (`boostChoice`, `followUpStrike`, `handToGaugeUid`/`handToGaugeKeys`, `chargeCardKey`).
- **Engine, Headless & Live UI CPU Parity (`game/engine.js`, `game/ui.js`, `native/generated/card-dsl.json`):** Exposed Rashid Tailwind paid-move discounts in `getLegalNeutralActions` and `game/ui.js` CPU moves; aligned Rashid `prepare` `windDraft`, Balrog `chargeCardKey`, M. Bison `handToGaugeKeys`, Giovanna `handToGaugeKey !== null` + `consumeKnownHandKey`, Guile Change Cards `followUpStrike`, single-consumption `wantsBoostFollowupStrike`/`wantsDeckLookFollowupStrike`, and `!res.cannotCancel` CPU boost Cancel guards across `applyNeutralStep`, `runHeadlessMatch`, and `game/ui.js`; refreshed `native/generated/card-dsl.json`.
- **Tests, Smoke Sweep & Report (`tests/all-fighters-miscalculation-fixes.test.ts`, `package.json`, `docs/all-fighters-miscalculation-audit-and-fixes.md`):** Added 10 regression tests covering all fixes and registered both `gauntlet-miscalculation-fixes.test.ts` and `all-fighters-miscalculation-fixes.test.ts` in `npm test`; verified all 42 test files pass, strict worker `tsc --noEmit` passes, and a 63-fighter headless `Modern Warrior` smoke sweep completes 32/32 KOs with `0` illegal fallbacks and `0` crashes.

## 2026-12-22 — Balance Gauntlet Miscalculation Fixes & Audit Report

- **Search/Execution Parity & Wild Swing Force Legality (`src/ai/calibration/features.ts`, `src/ai/layer3/neutral-evaluator.ts`, `src/ai/layer3/force-pruner.ts`, `src/ai/layer3/policy.ts`, `src/ai/layer2/strike-resolver.ts`, `game/engine.js`):** Shared `probeOnExceedMeta` across Layer 3, branched `exceed`/`exceed+strike` (`ragna`, `may`, `bang`) and Exceeded `action`/`action+strike` (`ken`), preserved explicit `cancel: false` / `cancelMoveDirection` / `followUpStrike` / `handToGaugeKey` / `forceUids` / `forceCardKeys` through `policy.ts` and `Engine.runHeadlessMatch`, added `!res.cannotCancel` / `mayMove1AfterContinuousBoost` / `consumeKnownHandKey` parity in the headless runner, and enforced `canAffordStrikeForceCost` on Wild Swing distributions (`ragna`, `tager`, `bang`).
- **Benchmark Harness, Tests & Report (`scripts/benchmark-ai.mjs`, `tests/gauntlet-miscalculation-fixes.test.ts`, `docs/gauntlet-miscalculation-audit-and-fixes.md`):** Deduplicated `freeCriticals` per turn, scored draws as `0.5` across summaries/opponent/seat win rates and H2H output, switched `gauntlet-rr` to paired seat-swap seeds with ADR-0019 defaults (`runs=3, rollouts=64`), added `seatBalance` reporting, verified unit/regression suites + 12-game post-fix probe (`illegal=0`), and documented fixes, probe numbers, and intentionally untouched items (`bang.exceedCost`, `// DEFERRED:` clauses, Wild Swing auto-validation, untrained `weights.json`).

## 2026-12-22 — Follow-Up Fixes: Teleport Hypothetical `dist` & `unholy_diver` Test Alignment

- **Teleport Reach Guard (`src/ai/calibration/features.ts`):** Added the `hasPos` check to the `teleport` branch in `canCardReachCore` (matching all other `beforeInteractiveMove` branches) so hypothetical `dist` queries evaluate relative to `effDist` instead of stale board coordinates (`tests/blanka-dhalsim.test.ts`).
- **Testament `unholy_diver` Assertion (`tests/ai-upgrades.test.ts`):** Updated `unholySustainedOnHit` to match Wave 3's `_sustainOnce` behavior — verifies it persists across Strike 1 without `sustainedForever` and expires cleanly after Strike 2.

## 2026-12-22 — Enemy CPU Opponent-Awareness (Phases 1–4 Complete)

- **Dynamic Threat Profile, Boost Counterplay & Spike Heuristics (`src/ai/layer3/neutral-evaluator.ts`, `src/ai/calibration/features.ts`):**
  - Audited and refined Phases 1–2 (`getPublicThreatProfile` now tracks custom `charDef.normals`, fixed canonical `STANDARD_NORMAL_TEMPLATES`, `Before: Advance 1 or 2` reach, dynamic `optimalMax` contraction on public special depletion, public `astralState`/`fatalityState` liveness gating, O(1) `PLAYER_THREAT_FAST_CACHE` WeakMap fast-path, distance-aware `opponentCannotMove`, and counter-hit/trigger-gated boost counterplay in `scoreOpponentBoostCounterplay`).
  - Implemented Phase 3 declarative `CharKitMeta` (`fatalityThreshold`, `hasAstral`, `hasGaugeCostsFree`, `freeCriticalMinRange`, `beforeOptionalForceSpendForPull`, `rangeConditionalStatBonus`, `hasExtraCritAtRange1`, `hasOverdrive`, `probeOnExceedMeta`, `action.planning`) across `evaluateSinglePlayerNeutralEquity`, `isSuicidalNeutralAction`, and `scoreNeutralActionQuick` while preserving strict IEEE-754 antisymmetry, zero `opp.hand` reads, zero added `cloneForSearch` calls, and zero hardcoded fighter-key branches.
- **Fighter-Aware Bayesian Tells (`src/ai/layer1/types.ts`, `src/ai/layer1/roster-adapter.ts`, `src/ai/layer1/bayesian-updater.ts`):**
  - Implemented Phase 4 kit-relative threat weights (`baseThreatWeights`, `getCardThreatWeight`, `isStrongThreatCard`) incorporating Advantage/setup/status flags, range-shifted normals, and Exceed-free/affordable Ultra/Fatality/Astral gating, scaled Tells 1–5 accordingly, and unified `buildReachOpts` across all tells.
- **Tests, Bundle & Docs (`tests/ai-opponent-awareness.test.ts`, `scripts/modern-ai-bundle.js`, `exceed_poc.html`, `docs/enemy-cpu-opponent-awareness.md`):**
  - Expanded `tests/ai-opponent-awareness.test.ts` to 22 passing probes and invariant checks (including Champion Difficulty Tier end-to-end probes and runtime `opp.hand` Proxy isolation), rebuilt `scripts/modern-ai-bundle.js` and `exceed_poc.html`, verified monotonic Difficulty Ladder and targeted Balance Gauntlet samples (`illegal = 0`), and documented full status and remaining follow-ups in `docs/enemy-cpu-opponent-awareness.md`.

## 2026-12-22 — Non-Gauntlet Audit Wave 5: Custom MK / BB / GGST (10 fighters) — 51/51 Complete

- **Mechanical, Preview & Comments (`game/preview.js`, `game/engine.js`, `game/cards.js`):**
  - Switched Scorpion Exceed Pull preview (`game/preview.js:1198`) to `'pull_pass'` (matching `engine.pushToward` at Range 1); added `defenderImmune` to `scorpion_exceed_pull_choice` yield payload; expanded `Engine.activeBoostMods` with range & `Before:`-movement boost fields (`grantsBeforeClose`, `grantsBeforeCloseWithBonus`, `grantsBeforeAdvance`, `grantsNormalsBeforeAdvance`, `grantsBeforeRetreat`, `rangeMaxBonus`, `rangeMinBonus`, `normalsRangeBonus`, `normalsRangeMinBonus`, `wallJumpEdgeBonus`).
  - Fixed `CHARACTERS.scorpion.persona.style` from invalid `'midrange'` to `'footsies'`; fixed stale header comments on `MAKOTO` (`5+ damage`) and `GORO` (`Shokan Slam`).
- **Modern Planner, Layer 1 & Tests (`src/ai/*`, `tests/custom-fighters-audit.test.ts`, `native/generated/card-dsl.json`):**
  - Resolved in-hand Fatality threshold from `player.hand` (when `player.fatalityCard === null`) and gated `hasLiveFatality` / `allowProactiveStrike` / `liveReach` on both `opp.life <= thresh` and `canCardReachAtDist` across `evaluator.ts`, `yield-policy.ts`, `force-pruner.ts`, and `neutral-evaluator.ts`.
  - Fixed `ismcts.ts` fast rollouts to pass `{ isInitiator }` to `isValidStrikeCard`, gate/score Fatalities, and opt into `setFaceUpThisStrike` for initiating `canGoFaceUp` cards (`johnnycage`).
  - Added `minAmount` on Layer 1 `BeforeMoveSpec` (`sonya_tactical_roll`, `subzero_ice_klone`, `potemkin.mega_fist`), applied `grantsBeforeClose` sequentially on `Before: Advance`/`Before: Retreat` (`makoto`, `slayer`), added `beforeOptionalForceSpendForPull` to Layer 1 and post-`Before:` Exceed Pull check to `features.ts` (`scorpion_hellport`), fixed `grantsBeforeRetreat` back-wall clamping, handled `scorpion_hellport` Boost `placeSelf` in `applyBoostDistDelta`, inverted `teleport_adjacent` distance valuation (`raiden_sparkport`, `goro_telestomp`), and subtracted uncanceled `attackStatMods` baseline in `getCancelBehaviorInfo` (`makoto`).
  - Regenerated `native/generated/card-dsl.json` (63 fighters), added Wave 5 regression tests + 72-position parity sweep in `tests/custom-fighters-audit.test.ts`, and verified 10/10 `Modern Champion` smoke matches (`illegal=0`). All **51 / 51** non-gauntlet fighters audited and verified.

## 2026-12-22 — Non-Gauntlet Audit Wave 4: Custom Street Fighter (12 fighters)

- **Rules Oracle, UI, Cards & Strike Preview (`game/ui.js`, `game/cards.js`, `game/engine.js`, `game/preview.js`):**
  - Fixed missing `player.turnState.hadAdvantageThisTurn = true` in both human & AI Advantage turn-continuation branches of `game/ui.js` (`laura`) and removed the loose `|| player.advantage` fallback in `CHARACTERS.laura.attackStatMods`.
  - Stopped `card.alwaysMiss` from dropping defensive ARM/GRD in `CHARACTERS.rose.attackStatMods` and `CHARACTERS.birdie.attackStatMods`; updated `CHARACTERS.birdie.onExceed` to respect printed `"Pull up to 2"` (preserving Range 2–3 sweet spot + `mayExceedPull` defer flag); fixed stale Rose header comment; guarded `fang_dokunomu` `before(ctx)` against double-counting `statModsIfOppPoisoned.pow`.
  - Fixed `rashid_altair` `<= 8` Life bypass to still require Whirlwind on attacker/defender space, accounted for Rashid Tailwind `+1` in `Engine.getAdvanceSpaces`, and enforced binary `0 or 2` on `rashid_whirlwind_shot` Critical After.
  - Added post-`Before:` distance delta refresh for distance-sensitive `char.attackStatMods` (`rose`, `birdie`) in `game/engine.js` and `game/preview.js` (keeping Speed order fixed).
  - Closed `game/preview.js` gaps: Ibuki `beforeOptionalKunaiSpend`/`hitOptionalKunaiSpend`/`gainKunai` + `hasOverchargeBoost` false-positive fix (`ibuki_hashinsho`), Rashid Tailwind/Exceed/`placeWhirlwind`/`moveWhirlwindToward`/`removeWhirlwind`/`bonusIfSideSwapped.grd`/`hitEngine.advanceSelf`, Dhalsim `afterSelfMove` (`dhalsim_yoga_catastrophe`), F.A.N.G `hitOptionalDetonatePoison`, and toggleable `optionalDiscardBoost` branch (`kimberly_bushin_beats`).
- **Modern Planner, Persona & Tests (`src/ai/*`, `tests/custom-fighters-audit.test.ts`, `native/generated/card-dsl.json`):**
  - Fixed `CHARACTERS.fang.persona.preferredRanges` from `[2, 3, 4]` (silently rejected by `persona.ts`) to `[2, 4]`.
  - Added `critical.rangeMinBonus`/`rangeMaxBonus` + `freeCriticalMinRange`/Wind-Enhanced free Critical across `features.ts`, Layer 1 (`types.ts`/`roster-adapter.ts`), and `ismcts.ts` (including no-self-whiff guard for `kimberly_shuriken_bomb` at Range 2); fixed `juri_shikusen` Boost `oppDraw: 1` attribution in `features.ts` + penalty in `force-pruner.ts`; added `gainLife`, `gainKunai`, `drawIfCharged`, `placesWhirlwind`, and `mayTriggerStrike` to `BoostEffectSummary` & `estimateQuickBoostValue`.
  - Fixed Layer 1 Exceeded Juri 0-Fuha reach, `Before: Retreat` wall-clamping (`ibuki_kasumi_suzaku`, `rose_soul_piede`), `critSpec` + base `spec` stacking (`rashid_eagle_spike`), `beforeOptionalKunaiSpend.rangeMaxPer` (`ibuki_kunai`), and `wallJumpEdgeBonus`.
  - Fixed `dhalsim_yoga_teleport` vs `rangeImmuneRanges`, `applyBoostDistDelta` `self_advance` (`retreatFirst` + `chosenSteps`) & `self_move_up_to` `steps === 0`, Balrog `liveReach` Charged Ultra cost & Normal POW over-credit, Balrog `chargedCard` early return in `ismcts.ts`, and `yield-policy.ts` (`move_1`/`move_2`, 2-step `optSteps`, `ignoreGuard`, F.A.N.G `detonate_poison`).
  - Regenerated `native/generated/card-dsl.json` (63 fighters), added Wave 4 regression tests + 72-position parity sweep in `tests/custom-fighters-audit.test.ts`, and verified 12/12 `Modern Champion` smoke matches (`illegal=0`).
  - Updated `docs/fighter-audit-experience-and-methodology.md` (exact probe signatures, Windows PowerShell/subagent gotchas, `onEndOfStrike` preview false-positive note, safe `cards.js` edits) and added a context pointer in workspace `AGENTS.md`.

## 2026-12-22 — Non-Gauntlet Audit Wave 3: Official Guilty Gear Strive (15 fighters)

- **Rules Oracle, UI, Cards & Strike Preview (`game/cards.js`, `game/engine.js`, `game/preview.js`, `game/ui.js`, `game/render.js`, `scripts/validate-card-schema.mjs`):**
  - Preserved printed Range `0` (`zato_oppose`, `zato_sun_void`) across Engine/Preview/AI; wired `beforeEngine.placeEddie` in `preview.js` (`zato_invite_hell`) and `hitEngine.closeSelf` for `simMe` (`fafnir`, `ky_sacred_edge`); fixed `gold_bt_spin` dead `hooks.hit` (`afterInteractiveMove`) and wired Continuous Boost `blocksOpponentPassThrough` across Engine & Preview.
  - Switched `selfBoostAndSustainAfterHit` (`unholy_diver`), `jacko_throw_servant`, `jacko_cheer_servant_on`, and `faust_what_could_this_be` to `_sustainOnce`; removed stray Millia Pull on `arbiter_sign_falling`, fixed `arbiter_sign_rising` self-return loop (`ctx.gaugeInsteadOfDiscard = true`), and synced `nostrovia` (`addTopDeckToGauge`), `nago_bloodsucking_universe` / `hc_deus_ex_machina` (`shuffleDeck`), `faust.action.resolve` (`knownDeckTop` Card Keys `c.key`), and hand-to-Gauge `consumeKnownHandKey` sites.
  - Fired `char.onReshuffle` on automatic reshuffles and flushed `exceedAtEndOfTurn` at Strike end (`nagoriyuki`); promoted `hc_fire` Attack (`drawPerForce: 1`) & Boost (`life_for_draw`), `hc_steady_aim` cross-up + `sealAfterUse`, `potemkin.heat_knuckle`/`leo.kahn_schild` `wasHit` gates + `kahn_schild` Exceed `liveStatMods`, `potemkin.mega_fist` `Advance 1 or 2`, `chipp` `onAfterStrike` `wasStunned` guard & `chipp_genrouzan` `toGaugeAfterStrike`, `baiken_tatami_gaeshi` conditional `grantBonusAction`, `chipp_zansei_rouga` `beforeGaugeSpend.powPerGauge`, `chipp_gamma_blade` `grantsBeforeAdvanceIfAtEdge`, `anji_shitsu` `afterSelfMove` & `afterAdvantage`, Leo `cardCleanupFor` `revert`/`wildSwingStatMods`/`spdBonusMultiplier`/`drawIfInvalid`, and variable-move Boosts/Attacks.
  - Recomputed `attStats` when `hooks.before` modifies `boostsInPlay`; enforced `optionalForceSpend.min`; preserved Section 4 conflicts (`baiken_kabari` Pull 2, `gio_sol_nascente` Boost).
- **Modern Planner, Persona & Tests (`src/ai/*`, `tests/non-gauntlet-ai-audit.test.ts`, `tests/gauntlet-ai-audit.test.ts`, `native/generated/card-dsl.json`):** Fixed `HAND_UTILITY_TABLE` for `maxHandSize > 7` (`goldlewis`), `exceedIsPenalty`/`invalidStrikeCard` across all 4 AI layers, `actionStrikeThisTurn` cache keys, `optionalForceSpend` `bonusForceUids`, fake-credit cleanup on deferred Boosts & `spendScalePow`, `applyBoostDistDelta` modal directions, Layer 1 `initiatingOnly`/wall-clamp/`dynamicRangeMaxBonus`/`movesEddieToSelf`, Character Action/Cancel/Eddie valuation, added explicit `persona` definitions for all 9 unannotated GGST fighters, and added Wave 3 + 72-position parity tests across all 15 GGST fighters (15/15 `Modern Champion` smoke matches clean with `illegal=0`).

## 2026-12-21 — Non-Gauntlet Audit Wave 2: Official Street Fighter (`ryu`, `cammy`, `zangief`, `cviper`, `vega`, `chunli`, `dan`, `mbison`, `sagat`)

- **Rules Oracle, UI, Cards & Strike Preview (`game/cards.js`, `game/engine.js`, `game/preview.js`, `game/ui.js`, `scripts/validate-card-schema.mjs`):**
  - Converted `mbison.somersault_skull_diver` to `beforeInteractiveMove: { kind: 'advance', min: 1, max: 2 }`; fixed `dan.koryuken` Boost to free `sustainIfNotStunned: true` and synced `knownDeckTop`/`publicKnownDeckTop` on Hit; switched `dan.dankukyaku` Boost to directional `choice: { kind: 'direction', amount: 3 }`.
  - Wired `ctx.engine.recordHandReveal(ctx.player)` in `mbison.nightmare_booster`; added `interactiveHitOnlyIfSideSwapped` hook gate in `engine.js` and promoted `chunli.spinning_bird_kick` `Hit: If you moved past..., Push or Pull 2`.
  - Promoted `vega.scarlet_terror` Boost using existing `teleport_space` (`maxDist: 8, requiresEdge: true`) with `turnState.forceEdgeInnateBonusThisTurn` across `engine.js`, `preview.js`, `ui.js`, and schema; removed fake `+0.55` credit for deferred `cviper.temple_massage` Boost in `force-pruner.ts` (updated `gauntlet-ai-audit.test.ts` and `roster-consistency.test.ts`).
- **Modern Planner, Persona & Tests (`src/ai/*`, `tests/non-gauntlet-ai-audit.test.ts`, `native/generated/card-dsl.json`):** Supported `range: null` side-swap-only cards (`chunli.head_stomp_chunli`) in `features.ts` and Layer 1 `CardPool.canReach` alongside `sideSwapRangeInclude` (`cammy`), `missOnSideSwap` (`dan.dankukyaku`), and `freeIfEmptyHand` (`dan`); fixed `startP = 0` wall-clamp in `getBoostEffectSummary` and added `discardToGaugeMax`, `drawIfOppMoreHand`, `revivesContinuousBoost`, `card_name`/`range_name` valuation, and `requiresEdge` gating; added explicit `persona` entries for `cviper`, `vega`, `chunli`, `dan`, and `mbison`; and added Wave 2 + 72-position parity tests.

## 2026-12-21 — Non-Gauntlet Audit Wave 1: Official BlazBlue (`jin`, `noel`, `taokaka`, `nu13`, `platinum` + `tager` `setTimeOption` parity)

- **Rules Oracle, Cards & Strike Preview (`game/cards.js`, `game/engine.js`, `game/preview.js`, `scripts/validate-card-schema.mjs`):**
  - Added `available(_engine, player) { return !player.exceeded; }` to Innate-only `setTimeOption` on `jin`, `noel`, `nu13`, and `tager`.
  - Added `boost.rangeMinBonus`, `strikeState.setOptionRangeMinBonus`, and `minR = Math.max(1, minR)` clamping across Engine/Preview/Schema/AI (`nu13` Innate `+3~4 RNG`, `nu_spike_chaser` Boost `-2~0 RNG`, `plat_cure_dot_typhoon` Boost `+1~2 RNG`).
  - Converted `tao_trick_edge` and `nu_sword_summoner` Boosts to set `ctx.grantTriggersStrike = true` only when their printed range conditions hold; added `Engine.prototype.shuffleDeck(player)` and called it in `nu_calamity_sword` Boost before drawing 5.
  - Promoted `plat_dramatic_sammy` / `plat_cure_dot_typhoon` to `beforeInteractiveMove: { kind: 'advance', min: 1, max: 2 }`, `plat_shining_layered_force` to `beforeInteractiveMove: { kind: 'push_or_pull', amount: 2 }` (via `grasp_move` `timing: 'before'`), `plat_miracle_jeanne` `After: Sustain all your Boosts` via `_sustainOnce` (and generalized `reviveBestContinuousBoostFromDiscard`), and `tao_slashy_slashy` `drawPerForce: 1` inside `spendForPow`.
  - Added `boost.grantsBeforePull` (`plat_mystique_momo`), moved `plat_dream_sally` Boost draw to `onEndOfStrike`, guarded `platinum.onStrikeCleanup` `canReveal = player.deck.length > 0`, and wired `beforeEngine` `pushAway`/`pushToward`/`pullNoPass` in `game/preview.js`.
- **Modern Planner, Persona & Tests (`src/ai/*`, `tests/non-gauntlet-ai-audit.test.ts`, `package.json`, `native/generated/card-dsl.json`):** Enforced `card.forceCost` in Layer 2 `strike-resolver.ts`; replaced hardcoded Taokaka check in `features.ts` with cached sequential `getCharInitiatingBeforeAdvance`; extended Layer 1 `CardPool` for `push_or_pull`, `rangeMinBonus`, `exceedAttackRangeBonus`, and `exceedInitiatingBeforeAdvance`; discounted hand-resetting boosts and conditional `triggersStrike` in `estimateQuickBoostValue`; widened `range1Bonus` regex in `neutral-evaluator.ts`; added explicit `persona` entries for `platinum` (`setup`) and `taokaka` (`rushdown`); and added exhaustive Wave 1 regression & 72-position parity tests in `tests/non-gauntlet-ai-audit.test.ts`.

## 2026-12-21 — Custom Fighters Audit, MK `Fatality` Polish, `beforeGaugeSpend` Seam & Layer 2/3 AI Updates (`game/*`, `src/ai/*`, `native/*`, `tests/*`, `GLOSSARY.md`)

- **Custom Fighters Audit & Declarative Seams (`game/engine.js`, `game/preview.js`, `game/ui.js`, `game/cards.js`, `scripts/validate-card-schema.mjs`, `tests/custom-fighters-audit.test.ts`):** Added declarative `beforeGaugeSpend` (`gauge_spend_scaling` yield + UI mode) and `selfCannotHitIfSideSwap` Strike hooks with Strike Preview parity, plus cross-layer custom fighter audit coverage.
- **MK `Fatality` Glossary & UI Localization (`GLOSSARY.md`, `game/render.js`, `game/locales/cs-cards-mk.js`, `game/locales/cs-ui.js`):** Added **Fatality** to `GLOSSARY.md`, rendered localized `fatalitySummaryRowHTML` in fighter inspect/HUD views, and updated Czech MK card/UI strings.
- **Layer 2/3 AI & Native Protocol (`src/ai/calibration/features.ts`, `src/ai/layer2/*`, `src/ai/layer3/neutral-evaluator.ts`, `native/src/lib.rs`, `tests/gauntlet-ai-audit.test.ts`, `tests/layer2-strike.test.ts`, `tests/native-protocol.test.ts`):** Expanded feature extraction, Layer 2 evaluation/yield policy, and Layer 3 neutral evaluation alongside native protocol and `card-dsl.json` (63 fighters) regeneration.

## 2026-12-20 — Enemy AI Difficulty-Ladder Fix, Cache State Isolation & UI Worker Error Fallbacks

- **Modern AI Ladder & IS-MCTS Search Fixes (`src/ai/layer3/ismcts.ts`, `src/ai/layer2/strike-resolver.ts`, `src/ai/layer2/types.ts`):**
  - Anchored root Strike/follow-up Strike evaluations in `simulate` on Layer 2's exact minimax equilibrium (`0.75 * vEq + 0.25 * vCont`) and returned `eq.gameValue` directly at `depth > 0`, eliminating noisy shallow rollout overwrites that caused `Champion` to lose to `Warrior`.
  - Switched `executeSampledStrikeInSearch` defender responses to sample from Layer 2's equilibrium (`sampleLegalDefenderAction`) when the AI initiates, removed random jitter from `pickFastRolloutStrikeSelection`, improved defensive `alwaysMiss`/lethal scoring, and removed an unreachable `selectPuct` dead branch.
  - Updated `Champion` root selection to choose highest `qValue` among adequately visited edges (`visits >= max(2, floor(maxVisits * 0.3))`) instead of blindly picking `argmax(visits)`.
  - Added missing fighter combat state (`kunai`, `turnState.hadAdvantageThisTurn`, `turnState.canceledThisTurn`, `poisonClouds`, `sealedCards`, `overdrive`) to `computeInfoSetKey`, `buildStrikeMemoKey`, and `buildCombatPrefix` to prevent stale cache collisions across distinct states (and added optional `poisonClouds`/`hadAdvantageThisTurn` fields to `Layer2EnginePlayer`).
  - Measured `npx tsx scripts/benchmark-ai.mjs --mode=ladder`: **`Champion vs Warrior` jumped from `2/8 (25.0%)` to `7/8 (87.5%)`**, **`Warrior vs Student: 5/8 (62.5%)`**, **`Champion vs Student` jumped from `5/8 (62.5%)` to `8/8 (100.0%)`**, **`0` illegal fallbacks**, **`Strict Monotonicity: YES`**.
- **UI Worker Error Logging & Proper Local Fallbacks (`game/ui.js`, `tests/ai-error-and-ladder-fixes.test.ts`):** Replaced all 7 silent `.catch(() => { ... })` handlers on `ModernWorkerBridge` calls (`chooseMulligan`, `chooseOverdrive`, `chooseDiscardToMaxHand`, `solveStrike` defense/initiate, `resolveStrikeYield`, `planNeutral`) with `console.error(...)` plus real local AI fallbacks (instead of silently skipping mulligan/max-hand discard, picking `options[0]`, sending `false` to strike yields, forcing `wildswing`, or passing via `prepare`), checked `wRes.payload.answer !== undefined` on sync yield resolution, hoisted `runLocalInitStrike` above async usage, and added regression tests in `tests/ai-error-and-ladder-fixes.test.ts`.
- **Retrospective Documentation (`docs/ai-mechanics-retrospective.md` §6):** Documented the before/after ladder metrics, root causes (noisy rollout overwrites, root visit-selection asymmetry, missing AI cache/info-set keys, silent worker `.catch` fallbacks), tooling/testing pitfalls, open AI debt, and a pre-merge checklist for future AI and custom-fighter changes.

## 2026-12-20 — Rose, Slayer, Makoto Nanaya, Baraka, Laura & Birdie Custom Fighters (58th–63rd Playable Fighters)

- **Six New Custom Fighters (`game/cards.js`, `game/engine.js`, `game/preview.js`, `game/render.js`, `game/fighter-preview.js`, `game/portraits.js`, `game/locales/cs-cards-{sf,gg,bb,mk}.js`, `src/ai/calibration/features.ts`, `native/generated/card-dsl.json`, `docs/{rose,slayer,makoto,baraka,laura,birdie}-character-design.md`):** Expanded *Exceed Revival* from `57` to **`63` playable fighters** (`SF: 24`, `GGST: 21`, `BB: 10`, `MK: 8`, `22` custom fighters), each with a 30-card main deck, unique `3/1` Normal split, unique Complexity/Difficulty ranks (`58–63`), full Czech localization, and `100%` Strike Preview + Modern Planner AI parity:
  - **Rose** (`rose`, SF, rank 58, `3× Focus, Spike / 1× Dive, Grasp`): Defensive `+1 ARM` (`+1 ARM, +1 GRD` & Range 3+ `+1 POW` in Exceed, `onExceed` Draw 1), Range 4+ *Soul Reflect* negation, *Soul Satellite* sustained orbs.
  - **Slayer** (`slayer`, GGST, rank 59, `3× Focus, Sweep / 1× Cross, Dive`): Cancel-turn passive (`+1 SPD` & Ignore Armor; `+1 POW, +1 SPD`, Ignore Armor & `+1 Life` on Stun in Exceed, `onExceed` Close 2), cancelable GGST kit.
  - **Makoto Nanaya** (`makoto`, BB, rank 60, `3× Assault, Cross / 1× Block, Focus`): *Impact Drive* (`5+` dmg → `+1 Gauge`; Exceed `+1 Life & +1 Gauge` plus `+1 POW` Specials/Ultras, `onExceed` Close 2 + Draw 1), dual-choice Overdrive, and *Planet Crusher* Astral Heat.
  - **Baraka** (`baraka`, MK, rank 61, `3× Assault, Sweep / 1× Block, Focus`): Range 1 Ignore Armor (Range 1–2 `+1 POW` & Ignore Armor in Exceed, `onExceed` Advance 2 + Draw 1), *Gutted* life loss, and *Blade Impale* Set-Aside Fatality (`≤7` opp Life in Exceed).
  - **Laura** (`laura`, SF, rank 62, `3× Grasp, Assault / 1× Block, Spike`): Advantage-turn passive (`+1 SPD` initiating on a turn gained from Advantage; `+1 POW, +1 SPD` in Exceed, `onExceed` Close 2 + Draw 1) backed by new `turnState.hadAdvantageThisTurn` tracking across `game/engine.js`, `game/preview.js`, snapshots, and AI clones.
  - **Birdie** (`birdie`, SF, rank 63, `3× Grasp, Sweep / 1× Cross, Dive`): Range 2–3 Armor pocket (`+1 ARM`; `+1 POW, +1 ARM` in Exceed, `onExceed` Pull 2 + Gain 2 Life), Pull chains, and *Banana Break* heal sustain.
- **Engine, Portraits, Tests & Balance Gauntlet (`assets/portraits/*`, `public/assets/portraits/*`, `tests/{four-custom-fighters,laura-birdie,blanka-dhalsim,kimberly}.test.ts`, `package.json`):** Added `turnState.hadAdvantageThisTurn` and `dealtDamageThisStrike` engine/preview hooks; locked all **`63/63`** fighter portrait packages (`0` audit issues, `0` non-Retina `fast/` WebPs, `0` action-energy warnings, `35` legacy unmult); verified `validate-card-schema.mjs` and all `35` test files (`274/274` passing); and tuned all 6 fighters via the 12-fighter ADR-0018 **Balance Gauntlet** (`Modern Champion vs Modern Champion`, `0` illegal fallbacks, mean `49.3%` WR): **Rose `58.3%`** (tuned down from `83.3%`), **Slayer `54.2%`** (from `66.7%`), **Birdie `50.0%`**, **Laura `50.0%`** (tuned up from `33.3%`), **Makoto `41.7%`** (from `70.8%`), **Baraka `41.7%`**.

## 2026-12-19 — Mortal Kombat Portrait Audit, Painterly Redraws (`raiden`, `goro`, `subzero`) & Docs Sync

- **Mortal Kombat Portrait Corrections & Painterly Redraws (`assets/portraits/raw/{raiden,goro,subzero}.jpg`, `assets/portraits/manifest.json`, `public/assets/portraits/*`):** Audited all seven MK fighters (`#51–#57`: `scorpion`, `subzero`, `raiden`, `goro`, `johnnycage`, `sonya`, `liukang`), removed grandfathered `unmultGlowRegions` from `raiden` and `scorpion` (`legacyUnmultCount: 35`), redrew `raiden`, `goro`, and `subzero` in strict `ryu`/`cammy` semi-realistic painterly realism with `5+5` finger fidelity and clean outer margins, repaired bottom-edge trouser flood channels and hip contours on `scorpion`, `subzero`, and `liukang`, tightened Zangief-scale `4:5` headshots across all seven MK portraits (centering Johnny Cage solo without his shadow clone), rebuilt canonical + Retina `fast/` WebPs (`30.16 MB -> 12.89 MB`, `-57%`), and verified all `57 / 57` fighters locked with `0` audit issues (`node scripts/import-portraits.mjs --audit`).
- **Markdown Documentation Sync (`docs/{portrait-upload,portrait-popout,character-portrait-creation,new-fighter-design-and-portraits}-guide.md`, `docs/custom-fighter-authoring-lessons.md`, `CHANGELOG.md`):** Updated stale `54` / `13` / `4 MK` / `37 unmult` / `#55+` references to `57` fighters (`7` MK, `16` custom with `14` `3/1` Normal splits, `35` legacy unmult), added `#51–#57` and Johnny Cage / Sonya Blade / Liu Kang rows to the pop-out and custom Normal tables, and fixed the `14 unique` -> `7 unique` Special/Ultra typo in `docs/custom-fighter-authoring-lessons.md`.

## 2026-12-19 — Johnny Cage, Sonya Blade & Liu Kang Mortal Kombat Fighters (55th–57th Playable Fighters)

- **Johnny Cage (`johnnycage`), Sonya Blade (`sonya`), & Liu Kang (`liukang`) (`game/cards.js`, `game/engine.js`, `game/preview.js`, `game/render.js`, `game/fighter-preview.js`, `game/portraits.js`, `game/locales/cs-cards-mk.js`, `src/ai/layer2/strike-resolver.ts`, `native/generated/card-dsl.json`, `docs/{johnnycage,sonya,liukang}-character-design.md`):** Implemented all three classic Mortal Kombat 1 fighters (`isMortalKombat: true, isCustom: true`, 30-card main decks with unique 3/1 Normal splits + Set-Aside Fatalities unlocking at `≤6` opp Life in Exceed, bringing the roster to **57 playable fighters** and **7 MK fighters**):
  - **Johnny Cage** (`3× Cross, Sweep / 1× Block, Focus`, rank 55): optional Face-Up initiation on Specials/Ultras (`+1 POW` & `Hit: +1 Gauge`; `+1 POW, +1 SPD` & `Hit: +1 Gauge + Advantage` in Exceed, `onExceed` Draw 1) and `Head Uppercut` Fatality (`🕶️`); fixed initiator-only Face-Up enforcement across `game/engine.js`, `game/preview.js`, and `src/ai/layer2/strike-resolver.ts`.
  - **Sonya Blade** (`3× Assault, Spike / 1× Block, Sweep`, rank 56): Range 2+ Initiator Precision (`+1 SPD`; `+1 POW, +1 SPD` in Exceed, `onExceed` Retreat 1 + Draw 1), `Square Wave Flight` cross-up bonus, tactical mobility boosts, and `Kiss of Death` Fatality (`💋`).
  - **Liu Kang** (`3× Dive, Sweep / 1× Block, Focus`, rank 57): Normal-Attack initiation passive (`+1 POW`; `+1 POW, +1 SPD` in Exceed, `onExceed` Close 2 + Draw 1), Exceed `Dragon Spirit` (`Hit (Special/Ultra): Gain 1 Life`), and `Dragon Transformation` Fatality (`🐉`).
- **Portraits, Tests & Balance Gauntlets (`assets/portraits/*`, `public/assets/portraits/*`, `tests/johnnycage-mk.test.ts`, `tests/sonya-liukang-mk.test.ts`, `tests/{blanka-dhalsim,kimberly,goro-mk}.test.ts`, `package.json`):** Generated, calibrated, and SHA-256 hash-locked 1:1 painterly portraits, Zangief-scale `4:5` headshots, 2-layer alpha-WebP pop-outs, and Retina `fast/` WebPs (`57/57` locked, `0` issues in `import-portraits.mjs --audit`); added complete Czech localization (`56` MK cards); verified `262/262` tests passing; and tuned all three fighters via 72-game Modern Champion Balance Gauntlets (`Johnny Cage 58.3% WR`, `Sonya Blade 45.8% WR`, `Liu Kang 55.6% WR`, `0` illegal fallbacks, `0` six-zero sweeps).

## 2026-12-19 — Enforce New-Fighter Design, Portrait, i18n & Test Policies

- Restored unified portrait CLI in `scripts/import-portraits.mjs` (`--stage-candidate`, `--ingest`, `--rollback`, `--unlock`, `--lock`, `--audit`, `--optimize-fast`, `--list`) with lock guards, `archive/` backups, contact/`2×` QA zoom sheets, and a ban on `backdrop.unmultGlowRegions` for new/unlocked fighters (hardened `scripts/process-portraits.mjs` with the same guards).
- Standardized `fast/` WebPs across `scripts/optimize-portraits.mjs`, `scripts/process-portraits.mjs`, and `scripts/import-portraits.mjs` at Retina `720×720` / `480×600` / `720×720`, regenerated all 54 fighters (`30.76 MB -> 12.49 MB`, `-59%`), and verified `node scripts/import-portraits.mjs --audit` (`0` issues, `54/54` locked).
- Enforced custom-fighter `30`-card main-deck cap (`fang` grandfathered) and `2×8`/`3/1` Normal splits (`≥ 1` copy each, no `4×` or `0`-copy cuts) in `scripts/validate-card-schema.mjs`.
- Added blocking Czech localization parity test `tests/i18n.test.ts` (plus schema enforcement tests), wired `tests/i18n.test.ts`, `tests/cammy-ultras.test.ts`, and `tests/gauntlet-ai-audit.test.ts` into `package.json`, and migrated all 10 test files from hardcoded `54` roster counts to dynamic checks.
- Updated `docs/adr/{0010,0018,0019}`, `docs/character-portrait-creation-guide.md`, `docs/portrait-popout-guide.md`, and `docs/new-fighter-design-and-portraits-guide.md` to record all 8 locked decisions (`ryu`/`cammy` painterly realism, licensed-IP portraits-only scope, `120`-game `40%–60%` WR gauntlet gate).
- Added the **Over-the-Top Action Energy** gate (`ACTION_ENERGY_SPEC`, `analyzeActionEnergy`, `--prompt-brief`) to `scripts/import-portraits.mjs`, `scripts/process-portraits.mjs`, and `tests/portraits.test.ts`; fixed factual errors in `docs/new-fighter-design-and-portraits-guide.md` and `docs/portrait-upload-guide.md`; and integrated the AI Reasoning & Critique Playbook protocol into the fighter-design & portrait QA workflow.

## 2026-12-19 — Custom 3/1 Normal Splits for Rashid, Goro & Raiden (`game/cards.js`, `native/generated/card-dsl.json`, `tests/kimberly.test.ts`)

- **Custom 3/1 Normal Splits (`game/cards.js`, `tests/kimberly.test.ts`, `native/generated/card-dsl.json`):** Added `RASHID_NORMALS` (`3× Assault, Cross` / `1× Block, Focus`), `GORO_NORMALS` (`3× Focus, Grasp` / `1× Cross, Dive`), and `RAIDEN_NORMALS` (`3× Assault, Grasp` / `1× Block, Focus`), keeping all 8 prior custom SF splits intact and Sub-Zero/Scorpion on standard `2×8`. Updated `tests/kimberly.test.ts` to assert exact copy counts across all 13 custom fighters and regenerated `native/generated/card-dsl.json`.
- **Documentation (`docs/custom-fighter-authoring-lessons.md`):** Added §5 capturing the custom Normal split audit (`2×8` vs. `3/1` vs. why `0`-copy cuts break *Exceed*'s Liberated Zones / `Tech` / `Reading` / EX-pair math), abstract Normal flavor guidance (e.g., Balrog's `Sweep`), and the full 13-fighter Normal split table.

## 2026-12-18 — Calibrated Balance Gauntlet, Layer 3 AI Refinements, `src/ai/**` Source Restoration & 6-Tab Command Manual (`src/ai/*`, `scripts/*`, `docs/*`, `game/*`, `tests/*`, `GLOSSARY.md`)

- **Calibrated 12-Fighter Official Balance Gauntlet (`scripts/benchmark-ai.mjs`, `docs/adr/0019-calibrated-balance-gauntlet.md`, `docs/balance-gauntlet-calibration.md`, `GLOSSARY.md`):** Replaced the uncalibrated gauntlet with a certified 12-fighter official **Balance Gauntlet** (`ragna`, `akuma`, `ken`, `ino`, `may`, `tager`, `axl`, `guile`, `bang`, `millia`, `ramlethal`, `hakumen`; 6 archetypes × 2, `>= 3` per season) verified via `--mode=gauntlet-rr` (`396` Champion games, `40.9%–59.1%` win rates, `0` illegal fallbacks, `0` draws).
- **Layer 3 Modern Planner & Force-Pruner Calibration (`src/ai/layer3/*`, `src/ai/calibration/features.ts`, `src/ai/worker/runtime.ts`, `tests/layer3-ismcts.test.ts`):** Updated neutral evaluation, force-pruning, IS-MCTS search, policy tie-breaking, and runtime handling with expanded Layer 3 regression coverage.
- **Unified `src/ai/**` Source & 50-Fighter Modern AI Parity (`src/ai/*`, `scripts/build-game.mjs`, `scripts/modern-ai-bundle.js`, `tsconfig.json`, `package.json`, `tests/*`):** Restored `src/ai/**`, AI tooling scripts, and all 18 test suites into the repo, ported F.A.N.G (`poison_clouds`, `fang_poison_force`, `detonate_poison`), Ibuki (`kunaiMode`, `optional_kunai_spend`), Rashid (`whirlwindPos`, `wind_enhanced_choice`, `place_whirlwind`, `whirlwind_scouter`), Kimberly (`discard_boost_bonus`, `self_close`), Layer 1 `teleport`/Fuha/Charged-hand fixes, and Czech i18n Trainer `*Spec` fields into `src/ai/**`, and updated `scripts/build-game.mjs` to compile fresh from `src/ai/worker/index.ts`.
- **Full-Roster AI Audit Fixes (`src/ai/calibration/features.ts`, `src/ai/layer1/types.ts`, `src/ai/layer3/ismcts.ts`, `src/ai/layer3/force-pruner.ts`, `tests/gauntlet-ai-audit.test.ts`):** Added `onlyWhenInitiating` gating for `Before: If you initiated` moves (`sol.heavy_mob_cemetery`, `giovanna.gio_ventania`) and forwarded `isInitiator` in `canCardReachAtDistWithSetOption` and IS-MCTS rollout strike selection; skipped initiation-gated clauses in `parseBeforeMoveSpec`; added `estimateQuickBoostValue` scoring for `poison_clouds` (`fang.fang_nishikyu`), `eddie_space` (`zato1.zato_invite_hell`), and `discard_boost` (`cviper.temple_massage`); and extended MRV Gauge-scaling to cover `+\d+ ARM for each card in Gauge` (`tager.tager_king_of_tager`).
- **6-Tab Command Manual & Roster Export (`HOW_TO_PLAY.md`, `game/howtoplay.js`, `game/input.js`, `game/shell.html`, `game/locales/cs-howtoplay.js`, `tests/howtoplay.test.ts`, `native/generated/card-dsl.json`):** Merged the 6-tab Command Manual (`Mechanics & Seasons` tab, `1–6` shortcut, updated card anatomy) with Czech i18n hooks preserved and regenerated `native/generated/card-dsl.json` for all 50 fighters.
- **Goro Mortal Kombat Custom Fighter (`game/cards.js`, `game/portraits.js`, `game/fighter-preview.js`, `game/render.js`, `game/locales/cs-cards-mk.js`, `assets/portraits/*`, `public/assets/portraits/*`, `tests/goro-mk.test.ts`, `package.json`, `tests/*`):** Implemented **Goro** as the 54th playable fighter (`isMortalKombat: true`, `isCustom: true`, 30-card deck + set-aside `Torso Rip` Fatality unlocking at `≤7` opponent Life in Exceed) with `+1 ARM` Normals, `onExceed` Draw 1 + Close 2, `Shokan March` `{1}` Action (`Close 2. Strike.`, `+1 POW` in Exceed), 5 Specials (`Shokan Grab`, `Green Fireball`, `Punch Walk`, `Leaping Stomp`, `Chest Lunge`), 2 Ultras (`Dragon Fangs`, `Shokan Slam`), Fatality victory icon, complexity/difficulty ratings (`rank: 54`), Czech localization, SHA-256 locked portrait/headshot/pop-out/fast-WebP assets, dedicated test suite `tests/goro-mk.test.ts`, and updated hardcoded `53` roster-count assertions to `54`.
- **Cross-Roster Bug & Consistency Fixes (`game/engine.js`, `game/cards.js`, `game/fighter-preview.js`, `game/locales/cs-cards-{mk,sf,gg}.js`, `native/generated/card-dsl.json`, `tests/goro-mk.test.ts`):** Executed `nowDraw` and `nowClose` in the non-continuous branch of `Engine.playBoost` (fixing `baiken_karatakewari`, `gio_sol_nascente`, and `gio_ventania`); rebalanced Goro's stats into the MK/heavy-grappler band (`avgPow 4.86`, `avgSpd 3.00`, `avgArm 1.00`, `avgGrd 2.43`) and removed his hardcoded `buttonLabel` so `charActionLabel` dynamically renders `Close 2. Strike.` / `Close 2. Strike with +1 POW.`; aligned `goro_telestomp` and `goro_chest_lunge` EN/CS text; added missing Czech `actionLabel` entries for `ryu`, `ken`, `mbison`, `baiken`, `faust`, `giovanna`, `ino`, and `jacko`; updated stale `46` fighter comments in `game/fighter-preview.js` to `54`; regenerated `native/generated/card-dsl.json` for all 54 fighters; and added regression coverage in `tests/goro-mk.test.ts`.
- **Goro Balance Gauntlet Tuning & MK AI Fixes (`game/cards.js`, `game/engine.js`, `game/locales/cs-cards-mk.js`, `src/ai/layer2/evaluator.ts`, `src/ai/layer2/yield-policy.ts`, `src/ai/layer3/neutral-evaluator.ts`, `scripts/benchmark-ai.mjs`, `native/generated/card-dsl.json`, `tests/goro-mk.test.ts`):** Audited Enemy AI against Goro (Layer 1 belief, Layer 2 `solveStrike`/`self_move`, `SimulateStrikePreview` parity, and dynamic `canCardReachAtDist` all verified clean) and replaced hardcoded `8`/`10` Mortal Kombat Fatality threshold checks with `player.fatalityCard.fatalityThreshold`; preserved `winReason === 'fatality'` in `Engine.runHeadlessMatch` and `scripts/benchmark-ai.mjs`; rebalanced Goro after an initial `51–21` (`70.8%` WR, `3` `6–0` sweeps) gauntlet run (`goro_telestomp` `POW 4, ARM 1, GRD 2`, removed `stunImmune`; `goro_punch_walk` `ARM 0`; `goro_dragon_fangs` `POW 5`, boost `+2 POW`; `goro_shokan_slam` boost `force: 1`), bringing him to **`38–34–0` (`52.8%` WR, CI `[41.4%, 63.9%]`, P1/P2 `52.8%/52.8%`, `avgLifeDiff +0.94`, `meanTurns 26.3`, `0` illegal fallbacks, `0` draws, `0` `6–0` sweeps, `7` Fatality wins)** across 72 `Modern Champion` gauntlet games.
- **Lessons Learned (`docs/custom-fighter-authoring-lessons.md`):** Added §4 documenting the non-continuous `nowDraw`/`nowClose` boost fix, dynamic MK `fatalityThreshold` / `buttonLabel` rules, `winReason === 'fatality'` benchmark tracking, keyword-stack balance audits, clean AI replay/probe practices, and `--out` persistence for long gauntlet runs.



## 2026-12-17 — Kimberly (`kimberly`) Full Fighter Implementation & All Custom Fighter Headshot Face-Zoom Calibration (`game/*`, `scripts/*`, `docs/*`, `assets/portraits/*`, `public/assets/portraits/*`, `tests/*`)

- **Full Kimberly Fighter Kit, Engine, UI, AI & Czech Locale (`game/cards.js`, `game/engine.js`, `game/preview.js`, `game/ui.js`, `game/render.js`, `game/fighter-preview.js`, `game/ai.js`, `scripts/modern-ai-bundle.js`, `scripts/validate-card-schema.mjs`, `game/locales/cs-cards-sf.js`):** Implemented **Kimberly** as the 50th playable fighter (`30`-card Street Fighter custom deck: 5 Specials × 2, 2 Ultras × 2, 16 Normals; `4`-Gauge Exceed) with Standard Normal modifiers (`+1 SPD / −1 POW`, preserving Block as utility), Exceed `Advance up to 2` interactive prompt + `+1 SPD` Normals + initiating `+1 POW`, `Bushin Tiger Fangs` Normal-only boost mods/Ignore Guard, `Hidden Variable` Range `3+` immunity + open-adjacent move + `Shapeless State` `After: Move 2`, `Shuriken Bomb` Critical `+1~1 RNG` + `Genius at Play` sustained boost, `Bushin Beats` optional `Genius at Play` discard (`+3 POW` & Ignore Armor) + `Bushin Hellchain` `self_close` to Gauge, `Bushin Scramble` pass-through `+2 POW` + `Bushin Hojin Kick` Strike boost, Strike Preview parity, complexity/difficulty ratings (`3.0 / 3.0`), and full Czech localization.
- **Over-the-Top Caricature Portrait, MD Headshot Zoom Gate & 9/9 Custom Headshot Calibration (`docs/character-portrait-creation-guide.md`, `docs/portrait-upload-guide.md`, `docs/custom-fighter-authoring-lessons.md`, `docs/portrait-popout-guide.md`, `assets/portraits/*`, `public/assets/portraits/*`, `game/portraits.js`, `tests/kimberly.test.ts`, `tests/portraits.test.ts`, `tests/exceed.test.ts`):** Created and SHA-256 hash-locked Kimberly's painterly caricature portrait + pop-out (`photos`, `headshots`, `popouts`, `fast/` WebPs), documented the mandatory `4:5` headshot face-zoom calibration gate (`46–52%` face width / `36–45%` eye Y, Zangief/Cammy parity) across the portrait and custom-fighter MDs, tightened and visually re-verified all 8 prior custom fighter headshots (`blanka`, `dhalsim`, `balrog`, `juri`, `ehonda`, `ibuki`, `rashid`, `fang`), and added full Kimberly unit/integration coverage in `tests/kimberly.test.ts`.

## 2026-12-17 — F.A.N.G (`fang`) Full Fighter Implementation & Lore-Accurate Caricature Portrait (`game/*`, `scripts/*`, `assets/portraits/*`, `public/assets/portraits/*`, `tests/*`)

- **Full F.A.N.G Fighter Kit & Engine Mechanics (`game/cards.js`, `game/engine.js`, `scripts/validate-card-schema.mjs`):** Implemented **F.A.N.G** as a 49th playable Street Fighter custom fighter (`34`-card deck: 7 Specials × 2, 2 Ultras × 2, 16 standard Normals; `2`-Gauge Exceed) with persistent **Poisoned** status (end-of-turn non-lethal 1 life loss on Poisoned player's turns; Normal-side Hit cure vs. Exceed-side Stun-only cure), up to 2 **Poison Cloud** arena traps (1 per space, oldest replaced, lethal-capable detonation on opponent movement entry or Strike start), Normal/Exceed passives, and all 9 Specials/Ultras/Boosts.
- **UI, Board Tokens, Strike Preview, Modern AI & Czech Locale (`game/shell.html`, `game/render.js`, `game/ui.js`, `game/preview.js`, `game/fighter-preview.js`, `scripts/modern-ai-bundle.js`, `game/locales/cs-cards-sf.js`):** Added venomous Poison Cloud board markers + arena readout, HUD `☠ POISONED` and `☣ Clouds N/2` badges, interactive Exceed/Twin Orbs Poison Cloud pickers, Strike Preview rules parity, Modern AI `poison_clouds` force-pruner & F.A.N.G yield scoring, complexity/difficulty ratings (`4.0 / 4.0`), and full Czech localization.
- **Over-the-Top Lore-Accurate Caricature Portrait & Pop-Out (`assets/portraits/raw/fang.jpg`, `assets/portraits/manifest.json`, `game/portraits.js`, `public/assets/portraits/*`, `tests/fang.test.ts`, `tests/portraits.test.ts`):** Created, quality-verified (`0.0%/0.0%/0.0%` edge clip, `ink=1.4%`, `black-matte`), and SHA-256 hash-locked an over-the-top painterly caricature portrait of F.A.N.G (woven conical straw hat with red tassel, round purple spectacles on hooked nose, long Fu Manchu mustache, manic grin, billowing purple mandarin sleeves, toxic purple & acid-green poison orbs) across all `photos`, `headshots`, `popouts`, and `fast/` WebP assets, plus added full unit/integration test coverage in `tests/fang.test.ts`.

## 2026-12-17 — Balrog (`balrog`) Opacity Repair & Ibuki (`ibuki`) Portrait Rebuild (`assets/portraits/*`, `public/assets/portraits/*`, `server.ts`)

- **Balrog Head & Arms Opacity & Portrait Cache-Busting (`assets/portraits/manifest.json`, `public/assets/portraits/*/balrog_*.webp`, `scripts/build-game.mjs`, `game/render.js`, `game/fighter-preview.js`, `server.ts`):** Replaced Balrog's full-canvas warm `unmultGlowRegions` mask with anatomy-protecting `protectPolys` + left-forearm edge guard and `[0.79, 0.46]` inner-pocket seeding so his head, face, hair, and both arms stay 100% opaque in front of the card border, injected manifest-derived `PORTRAIT_ASSET_REV` (`?v=<hash>`) query strings into runtime portrait URLs, and switched `server.ts` portrait/static headers from `max-age=3600` to ETag-revalidated `public, no-cache` so browsers immediately load updated portraits.
- **Ibuki Weapon & Anatomy Correction (`assets/portraits/raw/ibuki.jpg`, `assets/portraits/archive/*`):** Archived the prior raw portrait and replaced it with a corrected `1:1` painterly black-matte artwork showing **one clean traditional steel kunai** (single symmetrical diamond blade + cord-wrapped grip + single pommel ring) in her right hand and **one lit spherical iron *Horokudama* smoke bomb** in her left hand, eliminating the misshapen triple-kunai artifact and stray rear-hand kunai.
- **Pop-Out Matting, Retina Assets & Fast-WebP Fallback (`assets/portraits/manifest.json`, `public/assets/portraits/*`, `server.ts`):** Rebuilt canonical `photos`, calibrated `4:5` `headshots`, layered `popouts` (`base`/`overhang` with trouser/lapel protection and warm spark-zone unmult for clean lower sparks), and `fast/` Retina WebP variants with updated SHA-256 hashes in `assets/portraits/manifest.json`, plus added `fast/` WebP fallback resolution in `server.ts`.

## 2026-12-16 — Server, Bundler, TypeScript, Portrait & Test Suite Repairs (`server.ts`, `scripts/*`, `tsconfig.json`, `package.json`, `tests/roster-consistency.test.ts`, `public/assets/portraits/*`, `index.html`)

- **Server & Build Pipeline Restoration (`server.ts`, `scripts/build-game.mjs`, `scripts/modern-ai-bundle.js`):** Restored Express server on port `3000` with cached `br`/`gzip` HTML delivery and `Accept: image/webp` content negotiation (preserving `?raw=1` bypass), alongside `scripts/build-game.mjs` assembling `exceed_poc.html` cleanly from `game/shell.html`, modular `game/*` + `game/locales/*` scripts, and the compiled Modern AI bundle.
- **Schema, Portrait Helpers & Test Fixes (`scripts/validate-card-schema.mjs`, `scripts/import-portraits.mjs`, `tsconfig.json`, `package.json`, `tests/roster-consistency.test.ts`):** Restored 3-bucket card/character schema validation and portrait geometry/mask/quality utilities, scoped `tsconfig.json` to Node types and active workspace entrypoints, aligned `package.json` `test` script with existing test suites, and added fallback reading of compiled `force-pruner` / `yield-policy` modules from `__EXCEED_MODERN_AI_BUNDLE__` when TS sources are absent (`64/64` tests passing).
- **Canonical Pop-Out & Reference Portrait Repairs (`public/assets/portraits/popouts/*`, `public/assets/portraits/reference/*`, `assets/portraits/manifest.json`):** Reconstructed missing `720×720` canonical pop-out WebPs for 35 fighters (and `cviper_overhang.webp`), synced their SHA-256 hashes in `assets/portraits/manifest.json`, and generated `cammy_original` / `cammy_alt` reference JPEGs for `PortraitTester`.

## 2026-12-16 — Rashid (`rashid`) & Ibuki (`ibuki`) 1:1 Black-Matte Fighter Portraits & Pop-Outs (`assets/portraits/*`, `game/portraits.js`, `public/assets/portraits/*`, `tests/*`)

- **New Full Portrait & Pop-Out (`rashid`):** Created, staged, verified (`0.0%/0.0%/0.0%` edge clip, `ink=2.9%`, `black-matte`), ingested, and SHA-256 hash-locked Rashid's `1:1` semi-realistic 90s arcade portrait (`assets/portraits/raw/rashid.jpg`) featuring his canonical red/white keffiyeh + black agal, translucent cyan/amber left-eye scouter, parkour vest-harness, black/red fingerless gloves (`L:5 / R:5`), roaring grin, and emerald *Ysaar* whirlwind cyclone, along with a Zangief-scale `4:5` headshot (`315,40,384×480`), `green` optical Unmult + border-flush `excludePolys`, and `FIGHTER_POPOUTS.rashid` WebPs.
- **1:1 Arcade Redraw & Pop-Out (`ibuki`):** Replaced Ibuki's legacy flat 2D grey-backdrop portrait (archived in `assets/portraits/archive/`) with a `1:1` `#000000` black-matte Tier-A painterly 90s arcade redraw (`assets/portraits/raw/ibuki.jpg`) featuring her classic *SF3/SF4* olive-green ninja vest, off-white mask, spiky dark-brown ponytail, `5+5` forearm-wrapped hands wielding steel kunai and a *Horokudama* smoke bomb, and cyan *Kazekiri* wind + sakura petals (`0.0%/0.0%/0.0%` clip, `ink=3.2%`), calibrated headshot (`330,126,344×430`), upper-arch optical Unmult, and `FIGHTER_POPOUTS.ibuki` WebPs verified live at `2×` zoom.
- **48/48 Portrait Suite & Test Completion (`scripts/optimize-portraits.mjs`, `tests/portraits.test.ts`, `tests/exceed.test.ts`, `tests/roster-consistency.test.ts`, `tests/strike-preview.test.ts`):** Regenerated fast Retina WebP variants (`public/assets/portraits/fast/`) across all 48 fighters and removed all `'rashid'` pending-portrait test deferrals.

## 2026-12-16 — Unused Image Cleanup (`src/assets/images/*`, `assets/portraits/archive/*`, `public/assets/aistudio/image_2d64dfe3.png`)

- **Unused Asset Removal:** Deleted 13 unreferenced image files (~7.3 MB total): 11 staging/duplicate `generate_image` outputs in `src/assets/images/`, the archived raw portrait backup `assets/portraits/archive/balrog.2026-12-15T07-50-35-816Z.jpg`, and the unused sprite `public/assets/aistudio/image_2d64dfe3.png`.

## 2026-12-15 — Balrog, E. Honda & Juri Champion Balance Audit, Telemetry Upgrades & Layer 1 `revealedHand` Conservation Fix (`docs/balrog-ehonda-juri-balance-audit.md`, `scripts/benchmark-ai.mjs`, `src/ai/layer1/roster-adapter.ts`, `src/ai/worker/protocol.ts`, `game/engine.js`, `tests/belief-engine.test.ts`)

- **Champion Balance & Attribution Audit (`docs/balrog-ehonda-juri-balance-audit.md`):** Benchmarked **Balrog** (`69–3–0`, `95.8%` WR, `+14.82` avg life diff across `72` full-budget `Champion` gauntlet games), **E. Honda** (`59–13–0`, `81.9%` WR, `+10.57` avg life diff across `72` games), and **Juri Han** (`13–11–0`, `54.2%` WR, `+0.79` avg life diff across `24` games; plus a `24`-game kit-telemetry & H2H probe, `0` draws, `0` illegal fallbacks). Documented full three-bucket root causes (Balrog card-positive `Charge Punch` + double-stacking Charged Specials + universal `Close 2–4`; E. Honda `2G` Exceed + universal Special Armor + `3.69/g` *Edge of the Dohyo* Life Loss + *Sumo Spirit* free-Crit boost; and a major Juri Enemy CPU blind spot at `src/ai/layer2/strike-resolver.ts:296,544` blocking Exceeded Fuha spends) and a prioritized Phase 1/Phase 2 rebalance plan.
- **Layer 1 Stale `revealedHand` Conservation Fix (`src/ai/layer1/roster-adapter.ts`, `src/ai/worker/protocol.ts`, `game/engine.js`, `tests/belief-engine.test.ts`):** Recorded `fuhaCount` in `Engine.recordHandReveal` and validated `revealedHand` against `fuhaCount`, `revealedStrike`, and exact card-copy conservation in `createBeliefStateFromPublicSnapshot`, fixing an uncaught `Zone conservation violated for "ram_dauro": remaining=-1` crash during Balrog vs. Ramlethal IS-MCTS rollouts; added unit regression test.
- **Benchmark Telemetry (`scripts/benchmark-ai.mjs`):** Added Balrog, E. Honda, and Juri kit telemetry counters, fixed continuous-boost double-counting (` boosts with ` parsing), and grouped CLI head-to-head reporting across all fighter pairs when benchmarking 3+ fighters.

## 2026-12-15 — Balrog, E. Honda & Juri Champion Balance Audit, Telemetry Upgrades & Layer 1 `revealedHand` Conservation Fix (`docs/balrog-ehonda-juri-balance-audit.md`, `scripts/benchmark-ai.mjs`, `src/ai/layer1/roster-adapter.ts`, `src/ai/worker/protocol.ts`, `game/engine.js`, `tests/belief-engine.test.ts`)

- **Champion Balance & Attribution Audit (`docs/balrog-ehonda-juri-balance-audit.md`):** Benchmarked **Balrog** (`69–3–0`, `95.8%` WR, `+14.82` avg life diff across `72` full-budget `Champion` gauntlet games), **E. Honda** (`59–13–0`, `81.9%` WR, `+10.57` avg life diff across `72` games), and **Juri Han** (`13–11–0`, `54.2%` WR, `+0.79` avg life diff across `24` games; plus a `24`-game kit-telemetry & H2H probe, `0` draws, `0` illegal fallbacks). Documented full three-bucket root causes (Balrog card-positive `Charge Punch` + double-stacking Charged Specials + universal `Close 2–4`; E. Honda `2G` Exceed + universal Special Armor + `3.69/g` *Edge of the Dohyo* Life Loss + *Sumo Spirit* free-Crit boost; and a major Juri Enemy CPU blind spot at `src/ai/layer2/strike-resolver.ts:296,544` blocking Exceeded Fuha spends) and a prioritized Phase 1/Phase 2 rebalance plan.
- **Layer 1 Stale `revealedHand` Conservation Fix (`src/ai/layer1/roster-adapter.ts`, `src/ai/worker/protocol.ts`, `game/engine.js`, `tests/belief-engine.test.ts`):** Recorded `fuhaCount` in `Engine.recordHandReveal` and validated `revealedHand` against `fuhaCount`, `revealedStrike`, and exact card-copy conservation in `createBeliefStateFromPublicSnapshot`, fixing an uncaught `Zone conservation violated for "ram_dauro": remaining=-1` crash during Balrog vs. Ramlethal IS-MCTS rollouts; added unit regression test.
- **Benchmark Telemetry (`scripts/benchmark-ai.mjs`):** Added Balrog, E. Honda, and Juri kit telemetry counters, fixed continuous-boost double-counting (` boosts with ` parsing), and grouped CLI head-to-head reporting across all fighter pairs when benchmarking 3+ fighters.

## 2026-12-15 — Balrog, E. Honda & Juri Audit Fixes: Rules, Strike Preview, UI, Modern Planner AI & 46-Fighter Docs (`game/*`, `src/ai/*`, `tests/*`, `fighter_rating.md`, `README.md`, `docs/strike-preview.md`)

- **Rules & Card Schema Fixes (`game/cards.js`, `game/engine.js`):** Removed duplicate `nowDraw` keys on `balrog_crazy_buffalo` and `juri_fuhajin` (`resolve(ctx)` already handles draws); prevented E. Honda's *Bathhouse Hospitality* (`ehonda_the_final_bout`) from popping cards just paid as optional Force/Gauge straight back into Gauge via `preOptionalForceDiscardLen`, and added declarative `healPerForce`/`discardToGaugePerForce` metadata; stripped flavor-name prefixes from E. Honda's `innateText`/`exceedText`; fixed `Engine.setCardAsCharge` to honor `{ drawAfter: false }`; replaced hardcoded/wrong card keys in `chooseDefaultChargeCard` with declarative `fromChargedCardStatMods` + EX-pair scoring; delegated Charged Strikes and `chargeCardKey`/`fuhaCardKey` properly in `runHeadlessMatch`.
- **Strike Preview, Fighter Preview & UI Fixes (`game/preview.js`, `game/telegraph.js`, `game/input.js`, `game/render.js`, `game/ui.js`, `game/coach.js`, `game/fighter-preview.js`):** Added `[F] Fuha` interactive Strike Preview toggle, fixed Balrog Charged Card hand removal & EX-pair preview (`makeSimPlayer`, `canPreviewEX`, `OnToggleEXMode`), included Gauge Force in `maxAffordableHandForce` for E. Honda *Hundred Hand Slap*, added Charged/Fuha keys to `PreviewMemo.fingerprint`, gated Balrog EX Charged UI buttons via `canPayStrikeCard` with `exBonusPow` preview stats, fixed live CPU Boost execution (`action.cardKey`, `self_move_up_to`, `bonusForceKeys`) and Coach execution (`needsHandToChargeChoice`, `needsHandToFuhaChoice`, `fromChargedCard`), guarded `quickCommitEx` against Charged Cards, and replaced hardcoded `/ 41` rank denominators in `game/fighter-preview.js` with dynamic roster counts (`46`).
- **Modern Planner Layer 2 & Layer 3 AI Upgrades (`src/ai/calibration/features.ts`, `src/ai/layer2/*`, `src/ai/layer3/*`, `game/ai.js`):** Added Charged Card, Fuha stock, and strictly antisymmetric E. Honda `edgePushLifeLoss` corner-pin valuations; scored `onCleanupIfWasHit` (*Kasatsushu*) and Fuha `rangeMaxBonus` (*Saihasho*); emitted explicit integer `fuhaSpent` (preventing Classic JS override on `fuhaSpent: 0`), opponent Charged Card & Fuha enumeration, virtual Charged opponent materialization, and `canPayStrikeCard` EX checks in `strike-resolver.ts`; returned `{ uids, amount }` from `optional_force_spend_pow` in `yield-policy.ts`; replaced `boostText` regexes with declarative `optionalForceSpend` fields in `force-pruner.ts` and `game/ai.js`; fixed ISMCTS keys/rollouts/rebinding, Neutral `liveReach` & Charge/Fuha quick scoring, `policy.ts` `chooseFuhaSpend` + action keys, and Trainer seed/labels/exec.
- **Docs & Regression Tests (`fighter_rating.md`, `README.md`, `docs/strike-preview.md`, `tests/ehonda.test.ts`, `tests/balrog-juri.test.ts`, `tests/layer2-strike.test.ts`):** Synced all fighter counts and Section 1/2 rating tables to 46 fighters and added comprehensive regression coverage for all rules, preview, and AI fixes.

## 2026-12-14 — Fast Fighter Portrait Loading (`scripts/optimize-portraits.mjs`, `server.ts`, `game/shell.html`, `game/render.js`, `game/fighter-preview.js`, `game/standees.js`, `tests/portraits.test.ts`)

- **Pre-Optimized WebP Portrait & Title Delivery (`scripts/optimize-portraits.mjs`, `server.ts`):** Generated Retina-ready WebP delivery variants under `public/assets/portraits/fast/` (`photos` 480×480, `headshots` 320×400, `popouts` 540×540, and title logo 1200w — reducing total portrait+logo transfer from `26.17 MB` to `9.01 MB`, `-66%`) and wired `Accept: image/webp` content negotiation (with `Vary: Accept` and `?raw=1` bypass) plus in-memory `br`/`gzip` bundle caching in `server.ts` while leaving canonical SHA-locked assets untouched.
- **Startup Bandwidth & Main-Thread De-Starvation (`game/shell.html`, `game/standees.js`, `game/render.js`, `game/fighter-preview.js`):** Removed duplicate combat-frame loading from `StandeeAssets.ensureLoaded`, deferred startup standee warmup until idle after `window.load`, deferred standee warmup in Fighter Preview by `350ms`, added `decoding="async"`, `fetchpriority="high"` for top/preview portraits, `loading="lazy"` for off-fold roster cards, and hover/focus/adjacent Fighter Preview pop-out preloading.

## 2026-12-14 - Dhalsim Boost upgrades (`game/cards.js`, `docs/dhalsim-character-design.md`)

- Yoga Meditation (Yoga Fire Boost): top 4 instead of 3, Take another action, Gauge gain removed.
- Agni's Discipline (Yoga Blast Boost): now puts 1 of the top 3 into hand (`pickToHand: 1`).
- Yoga Float (Yoga Mummy Boost): 0 Force, Move up to 2 then may Strike.
- Design doc synced.

## 2026-12-14 — Custom Street Fighter Additions: Blanka (v2.2) & Dhalsim (v2) (`game/cards.js`, `game/engine.js`, `game/ui.js`, `game/render.js`, `game/preview.js`, `game/fighter-preview.js`, `game/portraits.js`, `assets/portraits/manifest.json`, `scripts/*`, `src/ai/*`, `tests/*`, `docs/*`)

- **New Street Fighter Challengers (`game/cards.js`, `docs/blanka-character-design.md`, `docs/dhalsim-character-design.md`):** Implemented **Blanka (`blanka`, v2.2)** (`Surprise Hop` 1F Advance 1–2 cross-up Strike Action, `Lightning Beast` free pass-through Move Strikes + cross-up & Range-1 Life drain, `Rolling Attack`/`Coward Crouch`, `Electric Thunder`/`Static Charge`, `Vertical Roll`/`Backstep Roll`, `Wild Fang`/`Overcharge`, `Amazon River Run`/`Jungle Stalker`, `Ground Shave Rolling`/`Primal Roar`, `Shout of Earth`/`Direct Current`) and **Dhalsim (`dhalsim`, v2)** (`Mysteries of Yoga` `+1~1 Range` Normals, `Yoga Enlightenment` free Criticals at Range 3+, `Yoga Fire`/`Yoga Meditation`, `Yoga Flame`/`Breath of Agni`, `Yoga Blast`/`Agni's Discipline`, `Yoga Mummy`/`Yoga Float` 1F, `Yoga Teleport` SPD 5/`Yoga Illusion` 2F, `Yoga Inferno` Range 3+ `+1 SPD`/`Spirit of Agni`, `Yoga Catastrophe` `After: Move up to 2`/`Yoga Sunburst`), expanding the playable roster to **43 fighters**.
- **Data-Driven Engine, Interactive UI & Strike Preview (`game/engine.js`, `game/ui.js`, `game/render.js`, `game/preview.js`, `scripts/validate-card-schema.mjs`):** Added `deck_arrange` boost choice (`deckarrange_choice` UI picker + `afterArrange` hook + `peekTopN` `knownDeckTop` synchronization for `Yoga Meditation` & `Agni's Discipline`), `self_move` strike yield (`self_move_choice` for `Yoga Catastrophe` `After: Move up to 2`, fixing `Engine.simulateAdvance(...).pos`), `teleport_space` strike yield (`Yoga Teleport`), `freePassThrough` / `mayStrikeAfterMovePassThrough` / `onMovePastOpponent` / `onHitAtRange1`, `optionalBeforeForceSpendForPow`, range/speed conditional hooks (`statModsIfOppMaxRangeAtLeast`, `statModsIfOppSpdAtLeast`, `statModsIfOppMinRangeAtLeast`, `hitImmuneToMinRangeAtLeast`), `normalsRangeMinBonus` + `hasFreeCritical`, `onEndOfStrike`, and full `SimulateStrikePreview` parity without character-key engine branches (ADR-0011).
- **Portraits, Pop-Outs & Fighter Preview Dossier (`assets/portraits/manifest.json`, `game/portraits.js`, `game/fighter-preview.js`, `scripts/import-portraits.mjs`):** Added, calibrated, and SHA-256 hash-locked 1:1 square `black-matte` portraits, `4:5` headshots, board tokens, and Fighter Preview out-of-bounds pop-outs for `blanka` and `dhalsim` (`43 / 43` complete), fixed `--lock` data-URI resolution in `scripts/import-portraits.mjs`, and added Complexity/Difficulty dossier ranks (`#21/#21` Blanka, `#14/#12` Dhalsim).
- **Modern AI, Verification & Docs (`src/ai/layer2/*`, `src/ai/calibration/features.ts`, `tests/blanka-dhalsim.test.ts`, `tests/*.test.ts`, `fighter_rating.md`, `README.md`):** Added `self_move` Layer 2 yield policy and `deck_arrange` + `afterArrange` Boost valuation in Modern AI without touching frozen `game/ai.js`; added `tests/blanka-dhalsim.test.ts` and updated 43-fighter suite checks (`170 / 170` tests passing, `tsc --noEmit` clean, live headless Chromium Blanka & Dhalsim previews/matches verified with 0 console errors), plus synced all markdown specs and rating tables.

## 2026-12-12 — Modern Planner Promotion Gate Clearance & Lowest-WR Fighter Upgrades (`src/ai/calibration/*`, `src/ai/layer2/*`, `src/ai/layer3/*`, `tests/layer2-strike.test.ts`, `CHANGELOG.md`)

- **Lowest-WR CPU AI Tactical Upgrades (`src/ai/calibration/features.ts`, `src/ai/layer2/*`, `src/ai/layer3/*`):** Upgraded Modern AI tactical and strategic decision-making across the lowest win-rate fighters (`dan, jin, chipp, noel, ramlethal, jacko, zato1`) with zero modification to frozen `game/ai.js` (ADR-0012/ADR-0014), strict Information Set isolation (ADR-0004), and zero card-name regex/fighter branching (ADR-0011):
  - *Dan Wild Swing Critical (`src/ai/layer2/strike-resolver.ts`):* Added `wildSwingCriticalStatMods` mechanical critical recognition and `ws+c` strike action generation with spent-crit simulation, enabling Dan to spend Gauge on +1 POW/+1 SPD Wild Swings.
  - *Zato-1 Range Immunity Distance Conditioning (`src/ai/calibration/features.ts`, `src/ai/layer3/force-pruner.ts`):* Conditioned `rangeImmuneRanges` evaluation on current distance (granting full `+0.95` only when distance is within immune ranges, otherwise `+0.15`), preventing Zato-1 from discarding high-power Damned Fang at close distance 2.
  - *Cancel Direction & Movement Probing (`src/ai/calibration/features.ts`, `src/ai/layer3/force-pruner.ts`, `src/ai/layer3/neutral-evaluator.ts`):* Implemented `getCancelBehaviorInfo` probing character definitions on dummy engine to verify true movement capabilities before rewarding cancel movement direction or fit gains.
  - *Immediate Lethal Strike Neutral Priority (`src/ai/layer3/neutral-evaluator.ts`):* Heavily penalized passive non-strike neutral actions (`boost`, `move`, `prepare`, `changecards`) when holding lethal in-range attacks without an immediate follow-up strike, eliminating suicidal turn-passing when holding winning cards.
  - *Initiator In-Range Hand Protection (`src/ai/layer2/strike-resolver.ts`):* Discouraged Wild Swing initiation when holding live in-range hand cards, scaling margin penalty against low-HP opponents to prevent throwing away lethal lines.
  - *MCTS Horizon Truncation Rebalance (`src/ai/layer3/ismcts.ts`):* Rebalanced strike rollout utility blend to `0.70 * analytical + 0.30 * continuation` across direct Strike and boost/step-strike paths, curing horizon truncation bias.
- **Verification, Promotion Gate & Ladder Monotonicity (`tests/layer2-strike.test.ts`, `scripts/benchmark-ai.mjs`):**
  - *Promotion Gate (`--mode=promotion --runs=2 --workers=4`):* **PASSED** with **57/72 (79.2%)** overall Modern WR, 95% Wilson CI [68.4%, 86.9%] (lower bound `68.4% > 50%`), **77.3%** Quadrant I/III WR, **zero `0%`-WR fighters** (chipp: 3/4, jacko: 3/4, zato1: 3/4, sol: 6/8, noel: 3/4, anji: 3/4, baiken: 4/4, cviper: 4/4, millia: 3/4, vega: 2/4), and **0 illegal fallbacks**.
  - *Ladder Monotonicity (`--mode=ladder`):* Strict monotonicity confirmed: Champion vs Warrior 62.5%, Warrior vs Student 62.5%, Champion vs Student 62.5%, 0 illegal fallbacks.
  - *Unit Tests (`tests/layer2-strike.test.ts`):* Added regression tests for distance-sensitive continuous boost scoring, cancel probing, and Dan `ws+c` generation; all 163 tests pass cleanly.

## 2026-12-12 — Modern Planner Milestone 4: 25k Multi-Core Self-Play, Two-Head Residual Tiny-MLP Calibration & 41-Fighter Conservation Fixes (`src/ai/calibration/*`, `src/ai/layer2/*`, `src/ai/layer3/*`, `src/ai/worker/*`, `src/ai/layer1/roster-adapter.ts`, `game/engine.js`, `scripts/selfplay-generate.mjs`, `scripts/train-texel.mjs`, `scripts/benchmark-ai.mjs`, `scripts/build-game.mjs`, `tests/calibration.test.ts`, `package.json`, `docs/modern-planner-js-ts-implementation-plan.md`, `exceed_poc.html`)

- **25,000-Game Multi-Core Self-Play & Two-Head Residual Tiny-MLP Calibration (`scripts/selfplay-generate.mjs`, `scripts/train-texel.mjs`, `src/ai/calibration/*`, `src/ai/layer2/*`, `src/ai/layer3/*`, `scripts/build-game.mjs`):** Implemented parallel `node:worker_threads` self-play (`~100–114 g/s`, uniform reservoir sampling across full game turns across all 41 fighters, `0` illegal fallbacks) and two-head non-circular calibration exporting `src/ai/calibration/weights.json` (`2,588 bytes < 10 KB`, injected into `exceed_poc.html` inline `Blob` Web Workers via `globalThis.__EXCEED_CALIBRATED_WEIGHTS__` and reported on `ping`). Trained bounded physics-residual antisymmetric Tiny-MLPs with sparse compiled `Float64Array` + sign-symmetric neuron merging (`Phi_post` `< 2 µs`, `V_leaf` `< 5 µs`, exact IEEE-754 antisymmetry, `useAnalyticBaseline` A/B toggle with segregated `cal|`/`ana|` transposition cache keys); both heads strictly beat temperature-optimal analytic baselines on held-out `g % 7 === 0` validation (`Phi_post`: `0.5369` vs `0.5398` on `N=75,000`; `V_leaf`: `0.5735` vs `0.5755` on `N=24,999`).
- **41-Fighter Engine & Belief Conservation Fixes (`game/engine.js`, `src/ai/layer1/roster-adapter.ts`):** Fixed Axl Low `One Vision` (`selfBoostAndSustainAfterHit`) miss-cleanup duplication in `cleanupOne` (checked `ctx.attackGoesToGauge === false` unconditionally so sustained `One Vision` is never also pushed to discard) and Happy Chaos `Deus Ex Machina` (`neverLeavesPlay: true`) vanish cleanup (`_deusSummoned = false` reset + Layer 1 out-of-play copy guard).
- **Strength Benchmark, Promotion Gate & Verification (`scripts/benchmark-ai.mjs`, `tests/calibration.test.ts`, `package.json`):** Added `--mode=calibrated` and parallel `node:worker_threads` benchmarking; Calibrated (`Phi_post + V_leaf`) outperformed Analytic (`Phi_0 + H_neutral`) **`43W - 39L (52.4%)`** across all 41 fighters in both seats (`82` games, `0` illegal fallbacks). Full Promotion Gate (`--mode=promotion --rollouts=48 --runs=2`, `72` games) scored `32/72 (44.4%, 95% CI [33.5%, 55.9%])`, `0` illegal fallbacks (`sol: 6/8`, `baiken: 3/4`, puppet/servant fighters `zato1`/`jacko: 0/4`), so `game/ai.js` and `native/` remain intact per ADR-0001; added `tests/calibration.test.ts` (`162 / 162` repository tests passing, `tsc --noEmit` clean, live Chromium `Blob` Web Worker `calibrationReady: true` verified with `0` console errors).

## 2026-12-12 — Modern Planner Milestone 3: SO-ISMCTS Neutral Planner, ForcePruner, Bounded-Rationality Ladder, Async Trainer & Promotion Gate Harness (`src/ai/layer3/*`, `src/ai/layer2/strike-resolver.ts`, `src/ai/worker/*`, `game/modern-worker.js`, `game/coach.js`, `game/ui.js`, `scripts/build-game.mjs`, `scripts/benchmark-ai.mjs`, `tests/layer3-ismcts.test.ts`, `package.json`, `docs/modern-planner-js-ts-implementation-plan.md`, `exceed_poc.html`)

- **Layer 3 SO-ISMCTS Neutral Planner, `ForcePruner` & Antisymmetric Evaluator (`src/ai/layer3/force-pruner.ts`, `src/ai/layer3/neutral-evaluator.ts`, `src/ai/layer3/ismcts.ts`, `src/ai/layer3/policy.ts`, `src/ai/layer3/types.ts`):** Implemented canonical `<= 16` macro-action pruning with exact DP Force knapsack (`selectCanonicalForce`: 2-Force unaffordable Ultra pitching, EX pair preservation, hand-limit spillover discount, Gauge reserve protection, `+1.35` overspend penalty); added strictly antisymmetric `evaluateNeutralState` (`H_neutral(s) ∈ [-1, 1]`, Cycle-1 deck fatigue cliff, Vega edge bonus, `specialsRangeFromEddie` & `mayStrikeAfterContinuousBoost` support, survival filter); implemented Single-Observer IS-MCTS (`planNeutralTurn`) with availability-normalized PUCT, Single-Observer root-perspective Layer 2 Water-Filling Strike coupling (`fastWildSwing` in `src/ai/layer2/strike-resolver.ts`), bounded-rationality tier scaling (`Student 24 / Warrior 100 / Champion 250`, belief modes `flat`/`conservation`/`bayesian`, RNR $\lambda$, QRE Softmax $\tau$), and standalone `createModernAiPolicy` with zero `game/ai.js` dependencies.
- **In-Flight Strike Conservation Fix & Async Cancellable Coach (`src/ai/layer2/strike-resolver.ts`, `src/ai/layer3/trainer.ts`, `src/ai/worker/*`, `game/modern-worker.js`, `game/coach.js`, `game/ui.js`, `scripts/build-game.mjs`):** Added `normalizeOpponentSnapshotForStrike` so Layer 1 `BeliefState` conservation invariants remain exact during `defend_select` after initiator's committed card(s) are spliced from hand; wired `plan_neutral`, `advise`, `cancel`, and `layer3Ready` into the inline `Blob` Web Worker and `ModernWorkerBridge`; added `game/coach.js` (`ModernTrainer`) routing async `Champion` ($\tau = 0$) Beginner Coach / Study Mode / `"Execute Advice"` / `Post-Strike Review` requests with immediate preemption on human actions and Enemy CPU turns.
- **Verification & Promotion Gate Benchmark (`tests/layer3-ismcts.test.ts`, `scripts/benchmark-ai.mjs`):** Added Layer 3 unit, strategic validation, determinism, IS-isolation, Trainer-cancellation, and headless-match/Worker-parity tests (`158 / 158` repository tests passing, `tsc --noEmit` clean, live Chromium `Blob` Web Worker + `ModernTrainer` UI verified with 0 console errors). Promotion Gate quick benchmark (`--mode=promotion --quick --rollouts=40`, 28 games) hit **`60.7%` overall WR (`17/28`, 95% Wilson CI `[42.4%, 76.4%]`)**, **`59.1%` Quadrant I/III WR (`13/22`) with `0` fighters at `0%`**, and **`0` illegal fallbacks** across 52 benchmark games; per ADR-0001, `game/ai.js` and `native/` remain intact pending full `N >= 160` statistical CI clearance in Milestone 4.

## 2026-12-12 — Modern Planner Milestone 2: Layer 1 Integration, Zero-Sum Layer 2 CFR+ & Shared Yield Policy (`src/ai/layer2/*`, `src/ai/worker/*`, `game/modern-worker.js`, `tests/layer2-strike.test.ts`, `package.json`, `docs/modern-planner-js-ts-implementation-plan.md`, `exceed_poc.html`)

- **Non-Circular Post-Strike Potential & Shared Deterministic Yield Policy (`src/ai/layer2/evaluator.ts`, `src/ai/layer2/yield-policy.ts`):** Added strictly antisymmetric `evaluatePostStrikeState` ($\Phi_0(s')$, `< 2 µs`, zero recursive Strike calls) scoring concave life slope, hand/Force/Gauge/Exceed/EX-pair equity, deck-out margin, 1D corner/Vega-edge geometry, surviving continuous boosts, and Overdrive; unified all 8 `*resolveStrikeSteps` generator yields (`optional_retreat`, `grasp_move`, `block_force`, `optional_force_spend_pow`, `optional_gauge_spend`, `hadoken_recycle`, `sustain_choice`, `sustain_choice_paid`) in zero-coin-flip `resolveStrikeYield`.
- **Zero-Sum CFR+ Kernels & Factored Layer 2 Strike Resolver (`src/ai/layer2/cfr.ts`, `src/ai/layer2/strike-resolver.ts`, `src/ai/layer2/types.ts`, `src/ai/layer2/index.ts`):** Implemented `solveZeroSumCfrRnr` (prior-regularized RNR blend matching `native/src/lib.rs`), `solveHarsanyiCfrPlus` (sampled-type root equilibrium), `waterFillMinimize` + `solveWaterFillCfrPlus` (exact $O(M \log M)$ availability-capped polymatroid equilibrium for neutral IS-MCTS), strict row-dominance pruning, lethal payoff normalization, and `selectPuct`; wired Layer 1 `CompiledBeliefModel` marginals/determinizations into factored Strike action enumeration (`(single | ex | wild_swing)` × pre-reveal `spendCrit` / `faceUp` / `spendSetTimeOption`), exact stochastic Wild Swing expectations, and per-turn LRU `StrikeTranspositionCache`.
- **Inline Worker Plumbing & Verification (`src/ai/worker/*`, `game/modern-worker.js`, `tests/layer2-strike.test.ts`, `package.json`):** Added `solve_strike` + `layer2Ready` to the inline `Blob` Web Worker protocol/runtime and `ModernWorkerBridge`; verified `153 / 153` repository tests passing, `tsc --noEmit` clean, and live Chromium `Blob` Web Worker `solveStrike` execution in both `harsanyi` (cold/warm `cacheHit` speedup) and `waterfill` modes with 0 console errors.

## 2026-12-12 — Modern Planner Milestone 1: Headless Forward Model & TypeScript Inline Blob Web Worker Build Seam (`game/engine.js`, `game/modern-worker.js`, `src/ai/worker/*`, `scripts/build-game.mjs`, `server.ts`, `tests/forward-model.test.ts`, `docs/modern-planner-js-ts-implementation-plan.md`, `exceed_poc.html`)

- **Headless Forward Model & Silent Search Cloning (`game/engine.js`):** Added `silent: true` mode suppressing `log`, `events`, `lastStrikeInfo`, and `EventBus.emit` overhead during search rollouts; implemented fast isolated `Engine.cloneForSearch(determinization)` and strict Information-Set reconstruction (`Engine.fromInformationSet`, preserving `boostEntries` expiry metadata, `extraActionsRemaining`, `knownDeckTop`/`Bottom`, and optional opponent determinization); added pure headless neutral legality enumeration (`getLegalNeutralActions`) and neutral turn transitions (`finishNonStrikeTurn`, `applyNeutralStep`) covering all 41 fighters' pass-through Moves, Boosts (`deck_look`, `pendingRangeDiscard`, `bonusAction`, Cancels + `triggerOnCancelHooks`), Change Cards, Exceed + BlazBlue Overdrive ticks, Character Actions, Burst Actions, Leo revert, discard-to-max-hand, and Deck-Out.
- **TypeScript Inline `Blob` Web Worker Build Seam (`src/ai/worker/*`, `game/modern-worker.js`, `scripts/build-game.mjs`, `server.ts`):** Added typed worker protocol and synchronous runtime (`createModernWorkerHandler`, `attachWorkerGlobalListener`) wired to Layer 1 (`CompiledBeliefModel`, `queryCardProbabilities`, `sampleDeterminization`) and the headless `Engine`; extended `scripts/build-game.mjs` to compile `src/ai/*` via `tsc` into a self-contained CommonJS IIFE embedded in `exceed_poc.html` (`globalThis.__EXCEED_MODERN_AI_BUNDLE__`), assembling the inline `Blob` Web Worker (`ModernWorkerBridge`) directly from `[cards.js, engine.js, compiled src/ai/*]` with zero extra network fetches and full `file://` compatibility; updated `server.ts` staleness checks to watch `src/ai/`.
- **Verification (`tests/forward-model.test.ts`):** Added dedicated Milestone 1 test suite covering silent/EventBus isolation, clone speed & deep zone isolation, Information-Set reconstruction, 41-fighter legality & neutral transitions, and bit-identical parity between direct Node.js TS execution and the isolated VM Worker bundle (`56 / 56` core tests passing, `tsc --noEmit` clean, and live Chromium `Blob` Web Worker E2E verified with 0 console errors).

## 2026-12-11 — Universal CPU AI Mechanics Fixes 2–5 (`game/ai.js`, `game/ui.js`, `tests/ai-universal-mechanics.test.ts`, `docs/ai-universal-mechanics-upgrades.md`, `exceed_poc.html`)

- **Fix 2 — Context-Aware Mulligan & Strategic Planner Reshuffle (`game/ai.js`, `game/ui.js`):** Upgraded `scoreMulliganCard`, `chooseMulliganSetAside`, and `characterStrategicProfile` (`preferredDist`) with Turn-1 Range-4 opening coverage, opening EX pair preservation, universal range-band diversity, severe Turn-1 brick discounting (unaffordable high-Gauge Ultras and passive non-economy `alwaysMiss` blocks), and opponent archetype awareness (`oppCharacterKey` threaded from `game/ui.js`); added strategic `{ type: 'reshuffle' }` search inside `planCandidateActions` / `planApplyMyAction`, narrowed `chooseAction`'s forced reshuffle strictly to empty decks (`deck === 0`), and scored opponent post-reshuffle deck-out pressure in `planEvaluate`.
- **Fix 3 — 1D Pass-Through Corner Escapes, Wall-Slam Geometry & Advantage Loops (`game/ai.js`):** Aligned `planMoveCost` with `Engine.simulateAdvance`, enabled same-distance 1D pass-through Move candidates with full `targetSpace` execution plumbing (`planThreeTurns` -> `normalizeAct` -> `coachResolveMoveSpec`), scaled corner pressure by proximity in `planEvaluate`, upgraded `graspPositionScore` / `bestGraspAmount` / `chooseBoostPushPullDirection` / `chooseBoostMoveDirection` with 1D wall-slam corner simulation, and scaled `st.advantage` by in-range follow-up readiness.
- **Fix 4 — Legal-Deck Wild Swing Solver, EX Spillover, Critical Range & Cancel Floor (`game/ai.js`, `game/ui.js`):** Filtered unaffordable Ultras and added post-reshuffle deck-out penalties in `wildSwingExpectedValue`, added hand-limit EX spillover discounts and win-more EX conservation (`candidateResourceCost`, `chooseStrikeSelection`), threaded `dist` / `iInitiated` / `oppKnownStrike` / `player` into `chooseCriticalPayment`, and guarded Exceed/Ultra Gauge floors + immediate Exceed follow-ups in `shouldAICancel`.
- **Fix 5 — Opponent Boost/Lethal Turn Modeling, Match-Phase Adaptation & Behavioral Priors (`game/ai.js`):** Boosted opponent Turn-2 Strike threat on live Continuous Boosts and lethal danger in `planApplyOppTurn`, introduced smooth Opening/Midgame/Endgame phase scaling via `computeMatchPhaseWeights` in `planEvaluate`, and modulated `buildOpponentAnswerSet` priors by life differential and boost synergy; documented architecture and verification results (`111 / 111` tests passing across `tests/ai-universal-mechanics.test.ts` and existing suites) in `docs/ai-universal-mechanics-upgrades.md`.

## 2026-12-11 — Universal CPU AI Economy Upgrade: Dynamic Change Cards, Hand-Limit Spillover & Hand-vs-Gauge Force Arbitrage (`game/ai.js`, `game/ui.js`, `tests/ai-economy.test.ts`, `exceed_poc.html`)

- **Force & Hand-Limit Valuation (`game/ai.js`, `game/ui.js`):** Upgraded `computeForceDiscardCost` and `pickForceCardsMRVWithCost` (plus `coachPickLowestCostCards`) with exact 2-Force Ultra valuation from both Hand and Gauge (matching `Engine.forceValueOfCard`), a hand-limit spillover discount when at/near `maxHandSize` (with `afterEndTurnDraw` context passed from Move and Boost Force selection in `game/ui.js`), live in-hand EX-pair protection, unaffordable 2-Force Ultra pitching, and dynamic Gauge-reserve arbitrage (`computeGaugeReserveFloor`) so surplus Gauge is spent before cannibalizing thin live hands while Exceed/live-Ultra/Cancel Gauge remains protected.
- **Dynamic Change Cards & Planner Force Arbitrage (`game/ai.js`, `game/ui.js`):** Added `buildChangeCardsPlans` and `chooseChangeCardsUids` so the 3-turn planner evaluates up to 3 deck-safe Change Cards lines (`CC1`–`CC4` dead-hand sculpting, standalone 2-Force Ultra pitching, and 0-hand-loss surplus Gauge-burn CC, plus Guile's `changeCardsForceBonus`) scaled by real remaining deck reachability (`deckReachableFraction`), replaced hardcoded hand-first Force spending in the planner with `planSpendForce`, and wired `runAITurn` to honor validated `action.uids` across Hand and Gauge.
- **Verification (`tests/ai-economy.test.ts`):** Added dedicated deterministic unit and headless match tests covering hand-limit spillover, surplus Gauge arbitrage, EX-pair protection, 2-Force Ultra pitching, dynamic `CC1`–`CC4` / Gauge-burn plans, post-reshuffle deck safety, and multi-fighter smoke simulations.

## 2026-12-11 — Full-Match Deterministic CPU AI Coach & Expandable Matchup Math (`game/ai.js`, `game/ui.js`, `game/render.js`, `game/shell.html`, `tests/coach-part2.test.ts`, `exceed_poc.html`)

- **Deterministic Full-Match Coach Engine (`game/ai.js`):** Added strictly fair, deterministic seeding (`coachFairSignature`, `makeCoachRng`) and deterministic highest-EV strike selection (`coachDeterministic`, `includeMath`, `forcedKey`) in `chooseStrikeSelection` so Coach recommendations never jitter on re-click, always match the `#1 Best` alternative, and honor defense constraints (`forcedWildSwingOnly`, `forcedKey`, face-up opponent attacks); upgraded `adviseClassicTurn` and `adviseClassicStrike` to legality-verify moves/boosts/actions and chain exact card plays and lowest-MRV Force/discard card payments (`[Hand]`/`[Gauge]`) with retention reasons; added unified `adviseCurrentDecision` covering opening mulligan, neutral turns, attack/defense strikes, Force/Change/Discard/Gauge payments, Critical/Cancel/Overdrive/Boost choices, and all mid-strike interactive prompts without inspecting hidden opponent cards.
- **Coach Panel UI, Minimizable Action Inspector & One-Click Execute (`game/ai.js`, `game/ui.js`, `game/render.js`, `game/shell.html`):** Added `askCoach()`, `toggleCoachMath()`, and `syncAutoCoachIfNeeded()` hooked into `render()` so Auto-Coach stays synced across every player decision mode and stale advice clears automatically; upgraded the text-only Coach panel (no hand/board card highlighting) with a context label, clear headline, exact play callout, 2–3 concise reasons, an expandable **Matchup Math** drawer, and a one-click **Follow Coach & Execute** button (`executeCoachAdvice`, `canExecuteCoachAdvice`) backed by structured `exec` payloads across all match prompts; added a **Minimize / Expand** toggle (`toggleInspectorMinimized`) to the `"Choose your action"` / Inspector panel in the right rail so players can free up vertical space for the Coach, Log, and Normals tabs.
- **Verification (`tests/coach-part2.test.ts`):** Expanded Coach test coverage for strict determinism, full-match fairness, headline-to-alternative alignment, defense constraints, blind Critical privacy, expandable Matchup Math toggle, Auto-Coach mode-transition refresh, minimizable inspector panel toggling, one-click Coach execution across decision modes, and panel-only rendering.

## 2026-12-10 — Recommended Beginner Fighters CPU AI Refinement & Desktop/Mobile UI/UX Polish (`ryu`, `ken`, `giovanna`, `potemkin`, `may`, `ky`) (`game/ai.js`, `game/ui.js`, `game/shell.html`, `tests/ai-upgrades.test.ts`, `docs/recommended-fighters-ai-analysis.md`, `docs/ai-mechanics-retrospective.md`, `exceed_poc.html`)

- **Data-Driven CPU AI Upgrades (`game/ai.js`, `game/ui.js`):** Expanded `PLAN_CONFIG.myCardCap` from 6 to 8 with payability and range sorting so full 7-8 card hands are never blinded; aligned `oppInitiateDetail` with symmetric 55% worst-case / 45% Quantal Response Softmax soft-min matching `exchangeDetail` for accurate turn-passing risk calibration; enforced Force overpayment parity (`< need` / `>= need`) across `toggleActionForceCard`, `confirmActionForce`, `toggleMoveForceCard`, `executeMove`, and `toggleForceCard` in `game/ui.js` with `excessForce * 1.1` cost penalty in `game/ai.js`; gated *Sol Poente* `optional_hand_to_gauge` after Exceed to protect thin hands. Benchmark results across 24-game symmetric Champion suites: Ryu (70.8% WR), May (70.8% WR, 0 deck losses), Ken (66.7% WR), Potemkin (54.2% WR, 0 deck losses), Ky (33.3%–50.0% WR), Giovanna (29.2%–35.0% WR), with zero regression on controls (Sol 50.0%, Baiken 50.0%, Ragna 41.7%).
- **UI/UX Responsive Upgrades (`game/shell.html`):** Added permanently visible `.fighter-card-subtitle` (`Low Diff • Season`) to all fighter cards at rest on desktop and mobile while preserving `.fighter-card-blurb` hover behavior; added 2-column responsive grid layout for `.char-cards-recommended` on `<= 520px` mobile viewports; added Recommended badge display (`.fighter-card-rec-badge`) in opponent select (`renderAiCharSelect`); allowed in-game action button labels to clamp cleanly across 2 lines (`line-clamp: 2`) preventing verbosely named Innate actions from truncating mid-word; and enhanced Fighter Preview modal mobile responsiveness (`<= 600px`) for headers, meters, and close button tap targets.
- **Verification & Documentation (`tests/ai-upgrades.test.ts`, `docs/recommended-fighters-ai-analysis.md`, `docs/ai-mechanics-retrospective.md`):** Added deterministic automated test assertions covering planner capacity, hoverless subtitle legibility, opponent select badging, and responsive CSS rules (124 / 124 tests pass), and documented empirical benchmark metrics, UI/UX upgrades, and engineering retrospective findings; added Section 7 to `docs/recommended-fighters-ai-analysis.md` cataloging the complete change inventory and 7 specific areas possibly requiring revision or fine-tuning in future iterations (Giovanna Innate strike range gating, Ky Cancel spacing bias, Force overpayment card-tier scaling, search budget pruning, small-screen foldable layout, landscape action bar clamp, and CPU opponent select category grouping).

## 2026-12-10 — Core CPU AI Architectural Overhaul & Engineering Retrospective (`game/ai.js`, `tests/ai-core-architecture.test.ts`, `docs/cpu-ai-core-architectural-analysis.md`, `docs/ai-mechanics-retrospective.md`, `exceed_poc.html`)

- **Architectural Diagnosis (`docs/cpu-ai-core-architectural-analysis.md`):** Documented the seven structural flaws driving the Quadrant I/III setup-kit gap (`fighter_rating.md` §3) alongside four high-leverage architectural solutions.
- **Five Core AI Upgrades (`game/ai.js`, `tests/ai-core-architecture.test.ts`):** Implemented exact noncentral hypergeometric marginals (`computeExactOpponentMarginals`, `exactUnseenExProbability`, `buildOpponentAnswerSet`) eliminating Monte Carlo dropout and conditioning EX pair probabilities on known cards; declarative character hook execution (`simulateCharacterStrikeHooks`) and C. Viper Exceeded free Critical scoring in `evalMatchupDetail`; antisymmetrized zero-sum matrix solving with strict row-dominance pruning and joint defending/initiating `faceUp` macro selection (`chooseStrikeSelection`, `chooseFaceUp`, `solveMixedStrategy`); 1D spatial coordinate and `eddiePos` propagation across `exchangeDetail` / `oppInitiateDetail`, `55% / 45%` worst-case + QRE mix-up blending, `mayStrikeAfterContinuousBoost` chaining, and `deckDrawExchangeBoost` unbricking in the neutral planner; and `sampleQuantalSoftmax` bounded rationality scaling for non-zero difficulty tiers (`5 / 5` new tests + `123 / 123` existing tests passing, live Chromium verified).
- **Engineering Retrospective (`docs/ai-mechanics-retrospective.md` §5):** Recorded core mathematical findings, schema/test/UI QA pitfalls (`CHARACTERS[key].specials` `'ultra'` storage, direct `selection.faceUp` binding, backward-compatible optional signature trailing params, `rail-drawer-backdrop` interaction discipline), and next-step forward-model priorities.

## 2026-12-10 — Recommended Beginner Fighters CPU AI Audit, Data-Driven Upgrades & Human-Player Ability UX Parity (`ryu`, `ken`, `giovanna`, `potemkin`, `may`, `ky`) (`game/ai.js`, `game/cards.js`, `game/engine.js`, `game/ui.js`, `game/render.js`, `game/preview.js`, `scripts/validate-card-schema.mjs`, `tests/ai-upgrades.test.ts`, `docs/recommended-fighters-ai-analysis.md`, `docs/ai-mechanics-retrospective.md`, `exceed_poc.html`)

- **Data-Driven Strike Evaluator, Boost Scorer & Planner Upgrades (`game/ai.js`, `game/cards.js`):** Fixed directional `needsDirection` character actions (`Engine.simulateMovementPath(...).endSpace` advance/retreat branching, replacing broken `.text` regex and legacy `ryu` branch), wired `char.rangeConditionalStatBonus` into `characterStrikePassives` (Potemkin Range-1 `+1/+2 POW & ARM`), fixed `evalLiveMods` dummyEngine signature (Ky *Vapor Thrust* `Range 2: +2 SPD`), added `parseOnExceedPlan` / `parseOnCancelPlan` and declarative `action.planning` fields (`moveAmount`, `exceededDraws`, `hitDraws`, `exceededHitDraws`, `exceededPowBonus`) for Ryu, Ken, May, Ky, and Giovanna; added `Critical Before: Close/Advance/Retreat N` reachability (*Shoryuken*, *Knee Bash*), initiator-gated `Before` (*Ventania*), `closedAmount` short-close `+POW` (*Mr. Dolphin*), range-gated `Hit, Range N: Advantage` (*Stun Edge*), `postFirstOppPos`/`postFirstMyPos` stun preservation so `Hit: Push/Pull` survives defender Stun (*Dire Eclat* corner draw-2 + roster-wide spacing), *Garuda Impact* discard-2 credit, `triggersStrike` / `hasOnHitAdvantage` / continuous `Hit: Draw N` / `Move N` / hand-refresh boost valuation, and `spdBonusIfDefending >= 2` defensive-reversal MRV protection.
- **GGST Continuous Boost Stacking Loop Fix, Strike Draw Parity & Post-Reshuffle Deck Conservation (`game/ai.js`):** Removed `!bObj.cancelable` exemption on turn-ending `act.type === 'boost'` anti-stacking, capped `effContinuous` at `2` boosts with tapered `staticValue` quality bonuses, removed erroneous `planDraw(st, 1)` from all Strike branches in `planApplyMyAction` (matching Exceed's rule that only non-Strike actions trigger `endOfTurnDraw`), added post-reshuffle deck conservation (`-0.55 * (11 - st.deck)` at `deck <= 10`, suicide Prepare/ChangeCards/Draw-Boost gating, and `desperation >= 0.35` KO urgency), and rebuilt `exceed_poc.html` via `npm run build:game`.
- **Human-Player Ability Access & UX Parity (`game/render.js`, `game/ui.js`, `game/engine.js`, `game/cards.js`, `game/preview.js`, `scripts/validate-card-schema.mjs`):** Fixed `charActionLabel` to extract the `Action:` clause on Exceeded fighters with leading `When you Exceed...` text (Exceeded Ken & Giovanna) and updated `actionButtons` to display/enforce `actionForceCostFor` (`1 Force · Exceeded action` / `Needs 1 Force` disabled state for Exceeded Giovanna); made Giovanna's `onExceed` and *Sol Poente* boost prompt an interactive hand-to-Gauge picker with **Skip** (`optional_hand_to_gauge`) instead of silently shifting `hand[0]`; fixed May's *Great Yamada Attack* boost so spending `0` Force closes 3 without forcing a Strike (`optionalForceSpend.triggersStrike`) and added dynamic Innate/Exceeded `setTimeOption` text (`+1 POW` vs. `+2 POW`) with an interactive Force card picker (`set_time_option_force_select`); added an optional **Stay put** choice to Ky's Cancel movement prompt; added Advance/Retreat direction choice (`choice: { kind: 'direction', amount }`) to Ryu's *One Inch Punch* & *Metsu Shoryuken* boosts, exact distance labels on May's *Anchor Swing* (`2`), and **Cancel** buttons on `special_move1` and boost direction/bonus-Force prompts; and wired `initiatorStatMods` / `defenderStatMods` on Potemkin's *Slide Head* (`+1 SPD` initiating / `+4 GRD` defending) and *Heavenly Potemkin Buster* (`+2 POW` initiating / `+3 ARM` defending) across engine, preview, and AI.
- **Tests & Documentation (`tests/ai-upgrades.test.ts`, `docs/recommended-fighters-ai-analysis.md`, `docs/ai-mechanics-retrospective.md`):** Added unit tests covering all 6 Recommended fighters' AI upgrades, Post-Reshuffle Deck Conservation, and human-player UX/ability access flows (**`122 / 122`** tests passing), and documented full findings in `docs/recommended-fighters-ai-analysis.md`.

## 2026-12-09 — Season 5 Astral Heat, Overdrive & Card-Naming Boost Mechanics + CPU AI Upgrades (`game/cards.js`, `game/engine.js`, `game/ai.js`, `game/ui.js`, `src/ai/layer1/roster-adapter.ts`, `native/src/lib.rs`, `scripts/validate-card-schema.mjs`, `tests/ai-upgrades.test.ts`, `exceed_poc.html`)

- **Ordered 2-Phase Kinematic Strike Evaluator, Opponent EX Synthesis, RNR Opponent Exploitation, Sagat & `afterLoseAllArmor` Mechanics (`game/cards.js`, `game/engine.js`, `game/ai.js`, `game/ui.js`, `src/ai/layer1/roster-adapter.ts`, `native/src/lib.rs`, `scripts/validate-card-schema.mjs`, `tests/ai-upgrades.test.ts`):** Upgraded `evalMatchupDetail` from simultaneous range checks to an ordered **2-phase kinematic activation sequence** (`Faster Before` $\rightarrow$ `Range/Hit` $\rightarrow$ `Hit Push/Pull` $\rightarrow$ `After Retreat/Advance/Close` $\rightarrow$ `Slower Before` & range check at `(midMyPos, midOppPos)`), enabling Empty *Cross* evasion, faster push-out dodges, and post-strike spacing/corner continuation valuation ($\Delta V_{\text{pos}} \in [-0.75, +0.75]$); wired Sagat's *Low Step Kick* boost (*Anger Charge*: `conditionalAttackBuff` granting `+2 POW / +2 SPD / +2 GRD` and free Critical to *Tiger Uppercut*) and *Low Tiger Shot* (`interactiveAfter: 'hadoken_recycle'` + `knownDeckTop` tracking); wired `"After: Lose all Armor"` (`afterLoseAllArmor: true`) on Sagat's *Tiger Uppercut*, I-No's *Ultimate Fortissimo*, Jack-O's *Chain of Chiron* boost, and Goldlewis's *B.T. - Slam*; synthesized up to 3 **Opponent EX Strike columns** (`isEX: true`, `+1/+1/+1/+1`) in `buildOpponentAnswerSet` with hypergeometric pair availability; implemented session-adaptive **Restricted Nash Response ($\text{RNR}(\lambda)$)** (`solveMixedStrategy` & `solve_zero_sum_cfr_rnr` in `native/src/lib.rs`) driven by empirical Strike reveal tracking in `player.tendencies`, plus **"Best Best Case" defensive column clamping**; tracked `knownDeckTop`, `knownDeckBottom`, and `excludedHandKeys` across deck/hand transitions (shared with Layer 1 `createBeliefStateFromPublicSnapshot`); upgraded the 3-turn planner to 1D coordinates `(myPos, oppPos)` with pass-through Force costs, Under-Fire `Change Cards` rescue, and Overdrive turn-clock horizon checks; and fixed `preferChangeCardsOverPrepare` (`!c.boost` bug), Dan's 0-hand-size free Ultras (`freeIfEmptyHand`), data-driven `chooseAction` move-1 direction scoring, and wasteful `EX Block` pruning.
- **Astral Heat Mechanics & CPU AI (`game/cards.js`, `game/engine.js`, `game/ai.js`, `scripts/validate-card-schema.mjs`):** Wired `sealAfterUse: true` on all 9 Season 5 BlazBlue Astral Heat **Burst** boosts (*"Draw 2. Seal this and take another action."*) and on Hakumen's *Akumetsu* (*"Cleanup: Seal this."*) so boosted/cleaned-up Astrals move to `player.sealedCards` instead of `player.discard`; added `astralKeyForCharacter` tracking in `unseenPoolForOpponent`, `sampleOpponentHand`, and `buildOpponentAnswerSet` whenever `oppPublic.astralState === 'in_hand'`; added `getBoostDrawCount`, `bonusAction` same-turn continuation in `planApplyMyAction`, and MRV Force-pitch protection in `computeForceDiscardCost` so CPU fighters play Astral *Burst* for free card advantage instead of pitching Astrals as Force; upgraded `evalMatchupDetail`, `parseBeforeMoverSpec`, and `effectiveUltraGaugeCost` to model `guardEqualsHandSize` + on-hit hand-wipe (*Arctic Dungeon*), conditional Before/Hit POW riders (*Sword of Destruction* `+10 POW` at Range 1, *Black Onslaught* `+6 POW` at 1 life, *The Ultimate Bang* `Before: Retreat 1` + `+1 POW` per discard card, reactive `"Before: If you were hit, +N POW"`), `Before: Pull` (*King of Tager*, *Atomic Collider*, *Shining Layered Force*), generic `liveStatMods` / `spdPerGaugeCard` / `spdBonusPerRangeAtSetTime`, Hakumen's Exceeded 0-cost Ultras (`gaugeCostsFree`), and Bang's 0-cost *Hyper Shadowstep Strike* (`ultraCostAdjust`).
- **Overdrive Mechanics & CPU AI (`game/ai.js`, `game/ui.js`):** Upgraded `chooseOverdriveOption` to score Hakumen's Overdrive card-return options by attack/boost/EX-pair utility (prioritizing free Ultras while Exceeded) and to evaluate directional Overdrives (Ragna, Iron Tager, Noel, Taokaka) against actual hand reachability at the post-move distance (`simDist`); added `overdriveCount` tracking in `planRootState` / `planApplyMyAction` to discourage wasting finite Overdrive turns on passive `Prepare` when a positive-EV Strike is ready; wired `checkStartOfTurnExpiry` into `continueAfterStrikeDiscard` so start-of-turn boost expiries fire reliably on turns following a Strike.
- **Card-Naming & Range-Naming Boost Mechanics & CPU AI (`game/cards.js`, `game/engine.js`, `game/ai.js`, `game/ui.js`):** Fixed Anji's *Kachofuugetsu Kai* (*Matsuri -Rock Parade-*) boost choice from `card_name` to `normal_name` (*"Name a Normal"*); implemented M. Bison's *Somersault Skull Diver* (*Shadaloo Intelligence*) boost with `choice: { kind: 'card_name' }` and conditional `ctx.grantTriggersStrike = true` when a card is discarded; added base & contextual valuation for `range_name` (*Intimidate* on Zangief's *Flying Power Bomb*), 0-hand / known-hand scaling, and unreachable-Strike penalties on `triggersStrike` boosts; upgraded `chooseNamedCardKey` to weight discard targets (*Parry* / *Shadaloo Intelligence*) by unseen copy count + live range/gauge threat, and to select *Reading* / *Matsuri* Normals (`mode: 'force_normal'`) by evaluating which candidate Normal the AI's remaining hand attacks beat most decisively; wired `activeReadingKey` into `aiInitiateStrike` -> `chooseStrikeSelection` -> `buildOpponentAnswerSet` so the AI sets the exact counter-attack for the Normal it just named with *Reading*.
- **Mid-Strike Interactive Prompts, Face-Up Commits, Post-Boost Retreat, Deck-Look Innate, Multi-Boost Tech & Evaluator Side-Swap Parity (`game/engine.js`, `game/ai.js`, `game/ui.js`, `tests/ai-upgrades.test.ts`, `docs/ai-mechanics-retrospective.md`):** Added combat context fields (`currentPow`, `powPerForce`, `defenderArm`, `defenderGrd`, `defenderLife`, `defenderStunImmune`, `isFirstActivation`, `cardKey`) to `optional_force_spend_pow`, `sustain_choice`, and `hadoken_recycle` yields; upgraded `resolveAIStrikeRequest` for threshold-exact Force-for-POW spending (*Temple Massage*, *Thunder Knuckle*, *Slashy Slashy!*), Stun/lethal-disciplined *Block* Force spending, close-range duplicate *Hadoken* recycle avoidance, contextual `sustain_choice`, and Platinum's `named_choice_effect` (1-card deck-out reveal guard and `scoreActiveContinuousBoostValue` sustain selection); upgraded `chooseFaceUp` (Sagat / *Steady Aim*) to compare hidden EV against worst-case sampled defender counter EV; added `shouldRetreatAfterBoost` (Chun-Li Innate), `chooseDeckLookDraw` (Bang Innate EX-pair/Ultra/Overdrive synergy), `scoreOppBoostThreat` (prioritizing `opponentCannotMove` / `rangeImmuneRanges`, ignoring opponent `opponentPowMod > 0` boosts like *Burning Dance*), and `chooseSelfBoostToDiscard` (protecting positive self-boosts on `includeSelf` Tech like *gg_dive*); upgraded `evalMatchupDetail` & `simulateForcedBeforeOutcome` to model 1D side-swaps (`rangeIncludeIfSideSwapped`, *Gauntlet Hades* / *Dankukyaku* self-swap miss, *Dive* / *Type One* faster swap unhittability, *Mami Circular* / *Ken Tatsumaki* / *Guren Senpukyaku* / *Ryu Tatsumaki* conditional side-swap effects, *Nightmare Booster* Critical Hit, and Hit/After draw/gauge/random-discard riders), and documented the engineering retrospective in `docs/ai-mechanics-retrospective.md`.

## 2026-12-09 — Confirmed Multi-Source Card, Character & Core Rules Fixes (`game/cards.js`, `game/engine.js`, `game/ui.js`, `game/render.js`, `game/preview.js`, `game/fighter-preview.js`, `game/ai.js`, `HOW_TO_PLAY.md`, `src/ai/layer1/*`, `tests/exceed.test.ts`, `exceed_poc.html`)

- **Core Engine, UI & Manual Fixes (`game/engine.js`, `game/ui.js`, `HOW_TO_PLAY.md`):** Recorded Stun (`stunnedPlayerId`) and fired `afterStunCheck` even when the slower responder breaks the faster attacker's Guard (while keeping the faster hit's Cleanup move to Gauge); removed illegal post-Strike `discard_to_seven` hand-size check (hand size is only enforced after non-Strike Draw Steps); stopped empty-deck `peekTopN` from triggering Reshuffle; allowed GG *Dive* (*Ukemi*) to discard own Continuous Boosts; documented the `+1` extra Force pass-through surcharge in `HOW_TO_PLAY.md`.
- **Character & Card Logic Fixes (`game/cards.js`, `game/engine.js`, `game/ui.js`, `game/render.js`, `game/preview.js`, `game/fighter-preview.js`, `game/ai.js`):** Added *Sol Badguy* `onExceed()` `mayStrike` trigger; made *Leo Whitefang* `exceedCost: 0, canExceedAction: false` (`'Via ability / card effect'`); made *Iron Tager*'s `selfMoveCap` Innate-only (optional when Exceeded); fixed *C. Viper* *Burst Time* (`+3 ARM/+1 GRD`, no sustain) and moved *Temple Massage* (`Draw 3`) & *Burning Kick* (`Advantage`) into `critical.hit`; fixed *Ky* *Vapor Thrust* Boost (`Hit: Advantage`), *Faust* *Mix Mix Mix* Boost (`continuous: true`), *I-No* *Ultimate Fortissimo* Boost (`sustainOnHitGaugeCost: 2`), *Faust* *Scarecrow* S7 errata (`-2 SPD` + `Hit: +2 POW` even if Boost leaves play mid-Hit), *Goldlewis* *Down With the System* EX rider (`+4 POW`, `+2` Gauge), *Happy Chaos* *Deus Ex Machina* `type: 'unique'`, *Giovanna* dynamic `actionForceCost(player)` (`0` Innate / `1` Exceeded), `{1}` Force attack cost validation + `[1 Force]` badge on the 5 BlazBlue Specials, and Boost text/notation typos (*Bandit Bringer*, *Shoryuken*, *I-No* `{1}` Action).
- **Scope Preserved (`docs/cards-and-rules-external-audit.md` §4):** Left the 4 source-conflict items (*Bang* `exceedCost` `3G` vs `4G`, *Baiken — Kabari* `Pull 2` vs `Pull 3`, *Giovanna — Sol Nascente* Boost timing, and minor title spellings) untouched for explicit user vetting.

## 2026-12-08 — Strategy-Guide CPU AI (`Part 1`), Fair In-Game Strategic Coach (`Part 2`), & Documentation (`docs/exceed-strategy-ai-and-coach.md`, `game/ai.js`, `game/engine.js`, `game/ui.js`, `game/render.js`, `game/shell.html`, `tests/ai-part1.test.ts`, `tests/coach-part2.test.ts`)

- **Part 1 — Strategy-Guide CPU AI Upgrades (`game/ai.js`, `game/engine.js`, `game/ui.js`, `tests/ai-part1.test.ts`):** Added data-driven `characterStrategicProfile`, exact hypergeometric `exactUnseenExProbability` with economy-quality discounting (*Myth of Card Advantage*), multi-ply `usedMask` + `estimateStrikeEndDist` Strike sequencing chains, 6-event `prepare`/`changecards` observation tracking, Zoner slow-walk `Move` targeting, concave hand-size evaluation, Continuous Boost *Win-More* / breakpoint / Threat-Relevance Tech scoring, proactive Season 5 Astral *Reshuffle* timing, and defensive *Take an L* Wild Swing thresholds — strictly using `publicInfoOf`.
- **Part 2 — Fair In-Game Strategic Coach (`game/ai.js`, `game/ui.js`, `game/render.js`, `game/shell.html`, `tests/coach-part2.test.ts`):** Added `computeBoardTacticalRead`, `adviseClassicTurn`, and `adviseClassicStrike` surfacing live **Danger Levels** (`Low` / `Elevated` / `Critical`), exact opponent EX %, unseen threats, `gg_`-normalized depleted ranges (*Liberated Zones*), Boost relevance notes, matchup archetype lenses, multi-card sequencing chains, Speed/Power/Guard breakpoints, last-copy warnings, *Take an L* defensive Wild Swing explanations, ranked top-3 alternatives, and `Auto: ON` background coaching without leaking hidden `opp.hand`.
- **Documentation & Spec (`docs/exceed-strategy-ai-and-coach.md`, `README.md`, `HANDOFF.md`):** Documented the full Part 1 + Part 2 architecture, formulas, data-driven invariants, UI surfaces, and verification results (`114 / 114` tests + Playwright desktop/mobile QA).

## 2026-12-08 — Season 7 Difficulty-Flight Cross-Validation, Counterplay Asymmetry (`(!)`) & P4 AI Strategy Documentation (`fighter_rating.md`, `docs/ggst-ai-findings-and-suggestions.md`, `docs/guilty-gear-strive-strategy-guides.md`)

- **Community Difficulty Flights vs. 3-Axis Rating Cross-Validation (`fighter_rating.md` §0):** Added cross-validation against RegularGearface's Season 7 *Difficulty Flights* (*Novice / Beginner-Friendly / Intermediate / Advanced*) and **`(!)` Counterplay Asymmetry** tags (*Millia, Ramlethal, Axl, Chipp*), diagnosing why human Onboarding Floor diverges from Optimization Landscape / Pilot Difficulty in *Sol Badguy* (steep Cancel-vs-Exceed Gauge cliff), *Baiken* (`≤ 3` hand-size threshold vs. linear card-hoarding heuristics), *Millia/Leo* (Stun-gated `onAfterStrike` passives), *I-No* (paid dive-action trade safety), and *Faust/Goldlewis* (heavy rules machinery with unconditional additive value).
- **Priority P4 AI Lessons & Rules Conundrum Guardrails (`docs/ggst-ai-findings-and-suggestions.md` §5, `docs/guilty-gear-strive-strategy-guides.md` §5.4):** Documented declarative P4 AI counter-heuristics against the `(!)` quartet, 1D arena corner-carry & anti-self-cornering geometry (`pos === 0 || pos === 8`), `stunGatedPayoff` / `lowHandThreshold` / single-Cancel breakpoint fixes derived from the difficulty discrepancies, and a 7-rule guardrail table preventing video-game GGST misconceptions (Eddie Gauge, Servant/Stain/Shock tokens, Bullet/Concentration meters, Blood Gauge reduction, Kabari tether) from leaking into Exceed tabletop logic.

## 2026-12-08 — Open-Palm Lore Audit, Batch 43 Redraws (`6` Tier-1 Offenders), & Complete `41 / 41` Fighter Preview Pop-Out Rollout (`docs/*`, `assets/portraits/*`, `game/portraits.js`, `tests/*`, `exceed_poc.html`)

- **Open-Palm Pose Lore Audit & Batch 43 Redraws (`docs/portrait-open-palm-audit-and-corrections.md`):** Audited all `41 / 41` raw portraits against character lore and fighting style, classified 6 Tier-1 worst offenders using out-of-character open-palm camera grabs (`goldlewis`, `hakumen`, `may`, `jacko`, `ramlethal`, `nu13`), redrew all 6 to lore-faithful poses (two-handed Behemoth Typhoon coffin swing, *Ookami* nodachi draw/slash, two-handed giant ship's anchor swing, Servant-orb cradle + fist, stoic dual-greatsword deadpan stance, serene cyan-visor Murakumo sword-directing poise), verified at `2×` zoom (`0` blocking QA errors), ingested via `scripts/import-portraits.mjs --ingest` (archiving prior raws), and calibrated Zangief-scale `4:5` headshot crops.
- **Complete `41 / 41` Ryu-Benchmarked Fighter Preview Pop-Outs (`assets/portraits/manifest.json`, `game/portraits.js`, `exceed_poc.html`):** Configured, staged, applied, rebuilt into `exceed_poc.html`, live `2×`-zoom inspected (with a second refinement pass raising `maxY` to `0.94–0.98` and removing intrusive corner cuts on 12 fighters with low weapons/cloaks/VFX), and SHA-256 hash-locked all remaining 31 roster fighters (`10 / 41 → 41 / 41` complete).
- **Tests & Docs (`tests/portraits.test.ts`, `tests/exceed.test.ts`, `docs/portrait-popout-guide.md`, `docs/portrait-upload-guide.md`, `HANDOFF.md` §4b):** Upgraded test suites to enforce `41 / 41` locked pop-out manifests and Two-Layer Sandwich Stack rendering across the entire roster and synced all portrait documentation.

## 2026-12-08 — P1–P3 GGST AI Upgrades Complete (`game/engine.js`, `game/ai.js`, `game/ui.js`, `game/native-ai.js`, `src/ai/layer1/*`, `src/ai/native-protocol.ts`, `native/src/lib.rs`, `tests/*`, `exceed_poc.html`)

- **P1 (`game/engine.js`, `game/ai.js`, `game/ui.js`):** Completed Jack-O `spendGauge` Gauge Armory preservation ordering, MRV Force selection in `applySetTimeOption` / `shouldPaySetTimeOption` via `pickForceCardsMRVWithCost`, non-damage setup & whiff-dodge credit plus declarative `simulateSetTimeOptionEffects` in `evalMatchupDetail`, and declarative secondary AI choosers (`chooseBoostPushPullDirection`, `chooseBoostMoveDirection`, `chooseOptionalBoostForceSpend`, `chooseDeckLookAction`) wired into `game/ui.js`.
- **P2 (`game/engine.js`, `game/ai.js`, `src/ai/layer1/*`):** Wired live boost/cancel observation metadata (`cardKey`, `isCancelable`, `canceled`, `postBoostDist`) from `playBoost` / `triggerOnCancelHooks`, updated `handLikelihood` & `buildPlanContext`, and implemented Layer 1 `wildSwingDeckPurge` `+0.6` Block priors (`BeliefState`) plus split `applyBoostPlayedTell` (`cancel_committed`, `passive_battery_or_trap`, `cancel_declined`, `|delta| <= 0.85` clamp) in `BayesianUpdater`.
- **P3 & Verification (`src/ai/native-protocol.ts`, `game/native-ai.js`, `native/src/lib.rs`, `tests/*`, `exceed_poc.html`):** Extended Native AI protocol `v1` with optional boost `cancelPlan` resolution/legality gating and frozen `decisionSnapshot` parity fields (`lethalEmergency`, `lastCopyThreatKeys`, actor-only `deckRemainingKeys`); added `compute_force_discard_cost`, 7-channel `GgstStateFeatures`, and `allow_cancel_chain_depth2` to `native/src/lib.rs`; added deterministic P1–P3 tests and rebuilt `exceed_poc.html` via `npm run build:game`.

## 2026-12-07 — Post-P0 GGST AI Findings & Prioritized Improvement Roadmap (`docs/ggst-ai-findings-and-suggestions.md`)

- Added `docs/ggst-ai-findings-and-suggestions.md`: summarizes the verified P0 baseline and documents concrete P1–P3 codebase findings and actionable upgrades across `game/ui.js` (secondary Boost/`optionalForceSpend`/`aiRunHandToGaugeAction`/`aiHandleDeckLook` choosers), `game/ai.js` (intentional whiff-dodge credit, Anji/Ramlethal mid-strike Force breakpoints), `game/engine.js` (Jack-O Exceed Gauge spend ordering), `src/ai/layer1/bayesian-updater.ts` (split Boost/Cancel/trap tells and Reverse-Mulligan priors), and `native/src/lib.rs` / `game/native-ai.js`.

## 2026-12-07 — Data-Driven Recommended Beginner Roster (`RECOMMENDED_BEGINNER_KEYS`: `ryu`, `ken`, `giovanna`, `potemkin`, `may`, `ky`) (`game/shell.html`, `fighter_rating.md`, `tests/exceed.test.ts`, `exceed_poc.html`)

- Updated **`RECOMMENDED_BEGINNER_KEYS`** in `game/shell.html` (and rebuilt `exceed_poc.html`) from `['ryu', 'ken', 'cammy', 'zangief', 'giovanna', 'potemkin']` to **`['ryu', 'ken', 'giovanna', 'potemkin', 'may', 'ky']`**:
  - Replaced legacy proof-of-concept holdovers **Cammy** (`3.5` Mechanical Complexity `#13 / 41` & `3.5` Play Difficulty `#14 / 41`, Quadrant III *True Technical Master*) and **Zangief** (`2.5` Complexity `#20 / 41` & `2.5` Play Difficulty `#28 / 41`, Moderate Load) with **May** (`2.0` Complexity `#37 / 41` & `2.0` Play Difficulty `#35 / 41`, Low Pilot Load, `62.5%` win rate) and **Ky Kiske** (`2.0` Complexity `#36 / 41` & `2.0` Play Difficulty `#34 / 41`, Low Pilot Load, `62.5%` win rate).
  - All 6 recommended beginner fighters now come exclusively from **Quadrant IV (*Accessible Fundamentals*)** and represent the **exact 6 lowest Mechanical Complexity fighters in the 41-fighter roster (`#36–#41`, `1.5–2.0`)** with **`Low Pilot Load` (`1.5–2.0` Play Difficulty, `|Δ| ≤ 0.5`)**.
- Documented the Recommended Beginner Roster criteria and next-step graduation picks (`guile`, `ragna`) in `fighter_rating.md` §0 and enforced `complexity.score <= 2.0 && difficulty.score <= 2.0 && difficulty.tier === 'Low'` across `RECOMMENDED_BEGINNER_KEYS` in `tests/exceed.test.ts`.

## 2026-12-07 — Fighter Preview Pop-Out Expansion (`#6`–`#10`: `potemkin`, `akuma`, `anji`, `axl`, `baiken`) & WebP Pipeline Optimization (`scripts/import-portraits.mjs`, `assets/portraits/manifest.json`, `game/portraits.js`, `tests/*`, `docs/*`)

- Enabled, live `2×`-zoom verified, rebuilt into `exceed_poc.html`, and SHA-256 hash-locked **5 more Fighter Preview out-of-bounds pop-out portraits** (bringing total opt-in pop-outs to **`10 / 41`**, `#1`–`#10` in UI roster order):
  - **`potemkin` (`#6`):** Helmet dome, twin flaming exhaust stacks, foreshortened Piston Gauntlet, and rear fist/flame arc (`114% / -1% / maxY: 0.87`, zero `excludePolys`, warm optical Unmult).
  - **`akuma` (`#7`):** Crimson topknot, *Satsui no Hado* flame wisps, right claw + crimson slash, and lower-right claw with all 5 fingers preserved (`114% / -1% / maxY: 0.93`, single border-flush lower-left `excludePolys` at `x <= 0.183, y >= 0.81`).
  - **`anji` (`#8`):** Twin diagonally balanced Great Wave *Zessen* fans, billowing sleeves, golden butterflies, and turquoise wind vortex with all interior vortex pockets cleared (`115% / -1% / maxY: 0.88`, fan-contour left `excludePolys` + border-flush lower-right coat clip + green optical Unmult).
  - **`axl` (`#9`):** Golden spiky hair, upper-right curved *kusarigama* blade, fiery/cyan ring, full lower-left sickle handle, and looping steel chain with all interior chain-link pockets cleared (`115% / -1% / maxY: 0.90`, zero `excludePolys`).
  - **`baiken` (`#10`):** Swept rose-pink ponytail, empty sakura-patterned right kimono sleeve, full katana blade/*tsuba*, and crimson *sumi-e* slash with drifting petals (`115% / -1% / maxY: 0.86`, zero `excludePolys`, warm optical Unmult).
- Improved `scripts/import-portraits.mjs` (`encodeSafeWebp()` single-quality fallback nudge with `{ willReadFrequently: true }` and RGB+alpha 1-LSB perturbation, fixing a 30+s bottleneck when a WebP bitstream contained `'NaN'`, plus 120s headless batch timeout), removed broad `protectRects` that blocked matte clearing in breakout zones, updated `tests/portraits.test.ts` & `tests/exceed.test.ts` (next non-popout transition `#11 bang`), and synced `docs/portrait-popout-guide.md`, `docs/portrait-upload-guide.md`, and `HANDOFF.md`.

## 2026-12-07 — Giovanna Bottom-Left Emerald Energy Tail Restored via Green Optical Unmult & Field-Experience Documentation Sync (`scripts/import-portraits.mjs`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Fixed **`giovanna`**'s overly cropped bottom-left energy effect in the Fighter Preview pop-out (`assets/portraits/manifest.json`, `game/portraits.js`):
  - Removed the bottom-left `excludePolys` (`x <= 0.196, y >= 0.495`) that was vertically guillotining Rei's sweeping C-curved emerald wolf tail along the left card border.
  - Added `hue === "green"` support (`g >= r + 6 && g >= b - 18`) to `unmultGlowRegions` in `scripts/import-portraits.mjs` and configured `giovanna.backdrop.seedBgPoints` (`[0.113, 0.715]`, `[0.223, 0.746]`, `[0.223, 0.465]`) + green `unmultGlowRegions` (with `protectRects` guarding her olive trousers) so the hollow inside Rei's bottom-left tail loop and outer emerald aura render as silky translucent plasma over the `#0c1322` modal backdrop while keeping the top-left (`┌`), bottom-left (`└` below `y = 0.84`), and lower-right borders open and non-square (`maxY: 0.86`, verified at `2×` zoom & SHA-256 locked).
- Documented all new field experiences in **`docs/portrait-popout-guide.md`** (§2 Mistakes #4–#6, §4 `unmultGlowRegions` / `seedBgPoints`, §5 updated `ryu`/`ken`/`giovanna` zero-exclusion recipes) and **`docs/character-portrait-creation-guide.md`** (§7.2 Lessons #13–#14: Ryu vs. Ken lore eyebrow geometry, personality-matched fighting expressions, the "Evil Ryu / Old Age" grit trap, and optical Unmult vs. brute-force pop-out cropping).

## 2026-12-07 — Heroic Mid-20s Ryu Redraw (Removing Aged/Sinister Snarl) (`assets/portraits/*`, `game/portraits.js`, `docs/portrait-popout-guide.md`)

- Redrew **`ryu`** (`assets/portraits/raw/ryu.jpg`, previous raw auto-archived to `assets/portraits/archive/ryu.2026-12-07T12-14-38-744Z.jpg`, `QA [PASS] clip=0/0/1.3% ink=1.5%`, `crop: 348,36,416×520`) to eliminate the overly aged wrinkles and villainous clenched-teeth snarl while keeping dry, realistic painterly non-anime skin: mid-20s heroic Japanese martial artist with noble resolute dark eyes, heavy straight Ryu brows, explosive open-mouthed *Hadouken* kiai battle shout, `5+5` red-gloved fingers, updated `backdrop.seedBgPoints` (`[0.71,0.46]`, `[0.66,0.56]`, `[0.64,0.67]`) + optical cool `unmultGlowRegions`, verified at `2×` live zoom in rebuilt `exceed_poc.html`, SHA-256 locked, and synced `docs/portrait-popout-guide.md`.

## 2026-12-07 — Gritty Non-Anime Ryu & Fiery Showman Ken Redraws, Lore Eyebrow/Expression Contrast & Optical Unmult VFX Halo Extraction (`scripts/import-portraits.mjs`, `assets/portraits/*`, `game/portraits.js`, `docs/portrait-popout-guide.md`)

- Redrew both **`ryu`** (`assets/portraits/raw/ryu.jpg`, `QA [PASS] clip=0/0/0% ink=1.9%`, `crop: 348,36,416×520`) and **`ken`** (`assets/portraits/raw/ken.jpg`, `QA [PASS] clip=0/0/0% ink=1.1%`, `crop: 296,44,416×520`), auto-archiving prior raws to `assets/portraits/archive/`:
  - **`ryu`:** Replaced the overly smooth comic/anime face with clean-shaven weathered dry Japanese warrior skin (visible pores, cheek/forehead creases, heavy straight downward dark Ryu eyebrows), an over-the-top **ferocious teeth-clenched *Hadouken* war-snarl**, verified `5+5` red-gloved hands, and a dynamic pop-out (`114% / -1% / maxY: 0.87`) with streaming red headband tails breaking far left and the crackling electric cyan *Hadouken* breaking right.
  - **`ken`:** Replaced the calm closed-mouth smirk and heavy Ryu-like block brows with a leaner angular 3/4-Japanese / 1/4-American face, noticeably **sleeker, sharper, dynamically arched dark-brown eyebrows** (canonically darker than his dyed golden-blonde hair without mirroring Ryu's thick bars), an over-the-top **exuberant fiery *Shoryuken* showman battle-shout grin**, dry painterly male skin (bruise-free), verified `5+5` bare hands, and a dramatic pop-out (`114% / 0% / maxY: 0.87`) with flowing hair + open bare left hand breaking left and towering flaming *Shoryuken* fist erupting upper-right.
- Added opt-in **`backdrop.seedBgPoints`** (explicit interior black-pocket flood-fill seeds) and **`backdrop.unmultGlowRegions`** (connected optical black-to-alpha Unmult + RGB unmultiply for luminous VFX halos) to `removeBackdrop()` in `scripts/import-portraits.mjs`, eliminating Ryu's enclosed Hadouken black pockets / dark cyan halo and Ken's enclosed armpit triangle cleanly without affecting warm skin, clothing, or any other locked fighter. Verified both live pop-outs at `2×` zoom in rebuilt `exceed_poc.html`, SHA-256 locked `ryu, ken`, and synced `docs/portrait-popout-guide.md`.

## 2026-12-07 — Pop-Out Visual Post-Mortem Fixes (`excludePolys`, Zero Interior Seams / Zero Cut Limbs) & Lore-Accurate Non-Twin Ken Redraw (`scripts/import-portraits.mjs`, `assets/portraits/*`, `game/portraits.js`, `tests/portraits.test.ts`, `docs/portrait-popout-guide.md`)

- Diagnosed at `2×` portrait-column zoom and fixed all four visual mistakes from the initial pop-out rollout:
  1. **Jarring interior color/shadow cliffs on `zangief` (`x = 0.74` cyclone & `x = 0.44` belt buckle) and `giovanna` (`x = 0.34` emerald mist):** Caused by `excludeRects`/`keepRects` boundaries crossing *inside* the `3:4` frame while `.fp-popout-overhang`'s CSS `drop-shadow(0 12px 16px rgba(0,0,0,.78))` painted onto `base`. Added **`excludePolys`** (ray-cast polygon exclusion with per-segment `edgeFeathers`) to `applyOverhangMask()` in `scripts/import-portraits.mjs`, moved all exclusions strictly flush with the physical `1.5px` card border (`x <= x_left + 0.002`, `x >= x_right - 0.002`, `y <= y_top + 0.002`), and moved `maxY` (`0.84–0.89`) invisibly behind `.fp-portrait-hud` (`z-index: 20`), eliminating interior seams completely.
  2. **Cut Ken elbow & artificially guillotined energy effects (`cammy` punching sparks, `zangief` left red cyclone, `giovanna` left green shelf):** Removed mid-air horizontal VFX cuts; Cammy (`excludePolys` through pure black gap at `y = 0.75`), Zangief (top-only `y <= 0.109` + right pure-black gap at `y = 0.46`), and Giovanna (exact pinky/glove/cuff underside polygon `y = 0.495 → 0.582`) now preserve 100% of anatomy and sweeping energy organically.
- Redrew **`ken`** (`assets/portraits/raw/ken.jpg`, previous raw auto-archived to `assets/portraits/archive/ken.2026-12-07T11-15-42-631Z.jpg`, `QA [PASS] mode=black-matte clip=0.0%/0.0%/0.0% ink=0.5%`, `crop: 318,36,408×510`) per Street Fighter canon lore to eliminate twin resemblance to Ryu and remove glossy anime skin: 3/4-Japanese / 1/4-American lean chiseled bone structure, 22° three-quarter head turn with cocky asymmetric smirk, layered dyed golden-blonde hair with subtle dark root depth + iconic thick **jet-black flared eyebrows**, dry realistic painterly male skin with fine jaw stubble & pores (bruise-free), woven crimson cotton twill gi, verified `5+5` bare hands, and clean four-corner `#000000` negative space requiring zero `excludeRects`/`excludePolys` (`maxY: 0.87`) with Ken's entire elbow and diagonal *Shoryuken* flames 100% intact.
- Verified all 4 pop-outs at `2×` portrait-column zoom in live rebuilt `exceed_poc.html`, SHA-256 locked `ken, cammy, zangief, giovanna`, added `excludePolys` unit tests in `tests/portraits.test.ts`, and documented the full post-mortem & `2×` zoom QA gate in `docs/portrait-popout-guide.md` and `docs/portrait-upload-guide.md`.

## 2026-12-07 — Ryu-Benchmarked Fighter Preview Pop-Outs Applied to First 4 Fighters (`ken`, `cammy`, `zangief`, `giovanna`), 4-Edge `excludeRects` Feathering & Pop-Out Playbook (`scripts/import-portraits.mjs`, `assets/portraits/manifest.json`, `game/portraits.js`, `tests/portraits.test.ts`, `docs/portrait-popout-guide.md`)

- Extended `applyOverhangMask()` in `scripts/import-portraits.mjs` so `excludeRects` supports 4-directional edge feathering (`featherTopPx`, `featherBottomPx`, `featherLeftPx`, `featherRightPx`) alongside `keepRects` and `edgeFeather`, allowing upper-corner flames/cyclones to be cleanly contained behind open `┌`/`┐` `3:4` frame corners without creating a square `1:1` sticker impression.
- Authored, visually verified in live `1440×900` built `exceed_poc.html` Fighter Preview modals (plus `390×844` mobile spot check), applied, and SHA-256 hash-locked anti-square Two-Layer Sandwich Stack pop-outs (`FIGHTER_POPOUTS`) for the first 4 fighters after benchmark **`ryu`** (`#1`) in roster UI order (`#2–#5`): **`ken`** (`115% / -1%`, both top corners open, shoulder/flame left + bare open hand right), **`cammy`** (`115% / -2%`, beret top, foreshortened punching gauntlet left + chambered gauntlet right, clean lower flanks), **`zangief`** (`112% / -1%`, diagonal breakout with mohawk top, colossal grappling hand left, clenched fist upper-right, razor-clean `┌` corner & unbroken lower-right border), and **`giovanna`** (`115% / -2%`, flowing hair + Rei ears top, pointing hand left, roaring emerald wolf + necktie upper-right, exterior `excludeRects` avoiding CSS `drop-shadow` seams across her bright white sleeve).
- Expanded `tests/portraits.test.ts` to enforce enabled/locked pop-out hash locks across all 5 fighters (`ryu`, `ken`, `cammy`, `zangief`, `giovanna`) and unit-test 4-edge `excludeRects` feathering; wrote **`docs/portrait-popout-guide.md`** (Ryu frame-coordinate math, 5 Anti-Square Composition Rules, CSS `drop-shadow` interior-seam rule, verified recipes, and rollout SOP) and synced `docs/portrait-upload-guide.md`, `README.md`, and `HANDOFF.md` §4b.

## 2026-12-07 — Roster-Wide `4:5` Face/Headshot Zoom Calibration (Zangief Benchmark) & Field-Experience Documentation Sync (`assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Audited all 41 `FIGHTER_HEADSHOTS` (`480 × 600` `4:5` face portraits feeding Zoomed Headshots Select cards, `1:1` Match HUD avatars, and `5:6` Arena Plaques) against **Zangief** (`304,14,440×550`) as the target close-up benchmark (face filling `~46–52%` width, eyes centered around `~36–46%` height, chin strictly inside the top-80% `1:1` HUD square).
- Tightened, re-centered, re-processed, and hash-locked all 40 other fighters' `crop` boxes in `assets/portraits/manifest.json` — eliminating severe zoomed-out/off-center framing on **`anji`** (`464×580 → 304×380`), **`noel`** (`448×560 → 304×380`, centered horizontally), **`potemkin`** (`456×570 → 328×410`), **`ino`** (`480×600 → 312×390`), **`millia`** (`464×580 → 336×420`), **`testament`** (`464×580 → 336×420`), and 34 additional fighters so every fighter's face reads cleanly and consistently across Fighter Select, HUD avatars, plaques, and Portrait Tester.
- Documented the new field experiences in `docs/character-portrait-creation-guide.md` (§7.2 Lessons #9–#12), `docs/portrait-upload-guide.md` (§2–§3), and `docs/portrait-1to1-audit-and-corrections.md` (§5–§6): localized image-to-image surgical edits vs. full redraws (`anji` earpiece-free round pince-nez & `guile` 5-digit knife-hand/blank dog-tag polish), protecting same-hue hair from top-edge aura tapering via `backdrop.naturalEdgeCrop.protectRects` (`guile`'s golden flat-top), calibrating `4:5` headshot crops (`304×380`–`440×550`) to Zangief's face scale on a ruled 7×6 reference grid (including intentional tall-hat peak cropping), and preserving Original `2:3` Cammy as the pinned Universal Reference in `PortraitTester`.

## 2026-12-07 — Batch 42 Portrait Upgrades: Anji Round Pince-Nez Glasses & Guile Over-the-Top Sonic Boom (`assets/portraits/*`, `game/portraits.js`, `docs/*`)

- Executed **Batch 42 (`anji`, `guile` — both `QA [PASS]`, 2×-zoom verified & hash-locked)** with previous raws auto-archived to `assets/portraits/archive/`:
  - `anji` (`clip=0/0/0% ink=3.4%`, localized glasses-only edit keeping 100% of Batch 41's body, *Zessen* wave fans, turquoise wind, and golden butterflies intact while replacing rectangular frames & temple arms with **Anji Mito's canonical tiny round-framed pince-nez glasses** pinching cleanly onto the bridge of his nose with **zero earpieces/temple arms**, `crop: 276,24,464×580`),
  - `guile` (`clip=0/0/2.8% ink=2.1%` Tier-A painterly, redrawn from a straight-on splayed-palm pose into an explosive 14° Dutch-tilted **Super Sonic Boom** cross-slash with a bare 5-fingered right karate knife-hand chop, clenched 5-fingered left fist with dark wristwatch, roaring battle cry, crisp golden flat-top protected via `naturalEdgeCrop.protectRects`, dual US flag tattoos, flying blank brushed-steel dog tags, and a massive 3D wrap-around golden Sonic Boom cyclone + shattering Mach-cone pressure ring + lightning arcs, `crop: 288,8,464×580`).

## 2026-12-07 — Batch 41 Portrait Redraws (`cammy`, `leo`, `millia`, `anji`), Preserved Original Cammy Universal Reference in Portrait Tester & Hand-Variety Rule (`assets/portraits/*`, `game/portraits.js`, `game/portrait-tester.js`, `tests/portraits.test.ts`, `docs/*`)

- Preserved Original `2:3` Cammy permanently at `assets/portraits/reference/cammy_original.png` and embedded her (`TESTER_ALT_PORTRAITS.cammy_original`) as the pinned Column 1 **Universal Reference** inside `game/portrait-tester.js` alongside Column 2 (**Cammy Live 1:1 Redraw**) and a selectable **Compare** roster dropdown in Column 3 (covering all other roster fighters plus legacy `Alt. Cammy`), verified visually in headless Chromium and unit-tested in `tests/portraits.test.ts`.
- Executed **Batch 41 (`cammy`, `leo`, `millia`, `anji` — all 4 `QA [PASS]` with `0` errors & `0` warnings, unifying 41 / 41 live portraits at `1:1` `black-matte`)** while retiring universal splayed open-palm poses in `docs/character-portrait-creation-guide.md` and `docs/portrait-1to1-audit-and-corrections.md`:
  - `cammy` (`clip=0/0.7/0% ink=3.0%`, `1:1` `#000000` matte, clean beret headroom, clenched `5+5` red Delta Red sparring fists, zero trapped white cutout pockets or Voronoi skin crackle, 3D Spiral Arrow energy, `crop: 276,8,464×580`),
  - `leo` (`clip=0/0/0% ink=4.7%`, fixed Batch 28's forked double-blade foreground crossguard with strictly 2 separate straight *Brynhildr* broadswords gripped in `5+5` clenched fingerless gloves & clean sleeves, `crop: 288,12,464×580`),
  - `millia` (`clip=0/0/0% ink=2.6%`, replaced shaggy brown bear-fur ushanka + gold crown & splayed open palm with canonical pale ivory-white *Strive* Russian Cossack cap, sleek coiled `5+5` black-gloved assassin hands & foreshortened golden *Angra* hair-spears, `crop: 272,8,464×580`),
  - `anji` (`clip=0/0/0% ink=3.4%`, replaced flat symmetrical Batch 37 clip-art & chunky black frames with ultra-thin metallic wire spectacles, 12° Dutch-tilted whirling *Fuujin* dance-slash, soft Tier-A painterly brushwork, and `5+5` bare fists gripping exact 2 unclipped *Zessen* ocean-wave fans, `crop: 276,24,464×580`).

## 2026-12-06 — Post-Batch-40 Full 41-Fighter Portrait Visual Review & Markdown Documentation Sync (`docs/*`, `HANDOFF.md`, `README.md`, `CHANGELOG.md`)

- Completed a full 41-fighter visual audit across 4 high-resolution staged review bundles (`review-1..4`: `contact-sheet.png` across `3:4`, `4:5`, `1:1`, `5:6` and `qa-zoom-sheet.png` at 2× zoom) under the **8-Point Canon + Kinetic + Lore-VFX Audit**: verified **`0 / 41`** blocking QA errors, **`41 / 41`** anatomically coherent hands/limbs (`40 / 40` `L:5 / R:5` + canonical one-armed `baiken`), **`0`** remaining generic wrist magic rings, **`33 / 41` (`80.5%`)** portraits at `<= 4.5%` ink (`max 6.4%` on `potemkin`, `0 >= 8%`), **`~15%`** non-face bruise ratio compliance, and only 2 non-blocking `WARN`s (`cammy` preserved `2:3` `white-matte` `5.4%` left clip + `platinum` `3.1%` minor left ribbon/staff touch).
- Synchronized and cleaned up stale Markdown documentation across the repository: updated `docs/portrait-1to1-audit-and-corrections.md` (reconciled `jacko`, `potemkin`, `hakumen`, `jin`, `nu13`, `ragna`, and `sagat` with Batches 34–40, added **Part D** covering `cammy` + the remaining 9 upgraded fighters, and added **§6 Post-Batch-40 41-Fighter Audit Summary**), updated `docs/character-portrait-creation-guide.md` (§6.3 SOP audit naming/commands, §7.1.5 audit link, and **§7.3** review summary), cleared obsolete pending-audit text in `docs/portrait-upload-guide.md`, updated `HANDOFF.md` (§2 source map + §4b `Fighter visuals` removing the stale 2026-08 bottom-strip placeholder note), and linked `docs/portrait-1to1-audit-and-corrections.md` cleanly in `README.md`.

## 2026-12-06 — Batch 40 Final QA & De-Animed Calibration Portrait Upgrades (`axl`, `platinum`, `jin`, `potemkin`, `akuma`) (`assets/portraits/raw/*`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Audited all 41 locked portraits via `scripts/import-portraits.mjs --stage --force-stage` and executed **Batch 40 (`axl`, `platinum`, `jin`, `potemkin` redrawn & hash-locked; `akuma` border-tapered & re-locked; `akuma_batch39_v1` held back non-destructively after 2× zoom QA)** under the **8-Point Canon + Kinetic + Lore-VFX 2× Zoom Audit** (previous raws auto-archived to `assets/portraits/archive/`, clearing **100% (`0` errors)** across all 41 fighters and removing all 4 stale `naturalEdgeCrop: false` manifest overrides):
  - `axl` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=5.0%`, cleared the lone blocking `ERR:edge-clip-right` `42.1%` defect and reduced heavy ink from `6.5%` → `5.0%`: Axl Low in a 12° Dutch-angled forward lunge with tousled golden hair inside top margin, geometric red-and-black bandana, weathered tan leather bomber jacket over distressed Union Jack t-shirt, indigo jeans, strictly 2 arms & verified `5+5` black studded fingerless-gloved hands gripping exact **2** curved forged-steel *kusarigama* sickles connected pommel-to-pommel by **1** continuous steel chain cleanly inside all outer margins, amid amber/cyan time-wind sparks; cleared obsolete `naturalEdgeCrop: false` & 2 stale `extraSeeds`, `crop: 272,14,448×560`),
  - `platinum` (`QA [WARN] clip(T/L/R)=2.5%/3.1%/0.0% ink=2.4%`, `0` errors — resolved §7.2 #1's v3 queue using the `may` v2 de-animed calibration and eliminated right twin-tail clipping `12.4% → 0.0%`: authentic semi-realistic human facial bone structure at `~1.05×` natural emerald-teal eye scale with dewy fair skin & wide triumphant grin, golden twin-tails + wide matte crimson silk bows with zero crown headgear, matte woven cream/navy sailor blouse with gold star brooch & pleated magenta-cream wool skirt (`ink=2.4%`), strictly 2 arms & verified `5+5` white cotton-gloved hands gripping diagonal *Muchourin* winged star staff, and iridescent cyan/magenta stardust ribbons; cleared obsolete `naturalEdgeCrop: false` & 2 stale `extraSeeds`, `crop: 318,24,456×570`),
  - `jin` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=3.4%`, cleared Batch 20's `11.4%` left / `24.9%` right ice crystal clipping and `naturalEdgeCrop: false` while maintaining every polarized axis vs `ky`: 10° Dutch-tilted 3/4 Iaido flash-draw with East Asian aristocratic features, calm flat horizontal brows, glacial-teal eyes, freezing breath vapor past cold lips, wind-whipped ash-platinum hair, frosted deep midnight-navy NOL coat + off-white silk cravat, `5+5` dark-navy gloved hands executing a 100% collinear single-axis draw of *Yukianesa* from its black scabbard amid pure glacier-ice shards & arctic frost mist inside clean margins; `crop: 292,28,456×570`),
  - `potemkin` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=6.4%`, resolved `WARN:edge-clip-right` (`3.3% → 0.0%`) while preserving canonical *Strive* buttoned olive wool greatcoat, crimson/brown leather chest harness straps & belt pouches, brushed olive/brass military helmet with blazing crimson eyes & steel jaw-guard, iron limiter collar + snapped chain, flaming dual back vents, and `5+5` articulated steel/brass Piston Gauntlets in a 1.4× foreshortened *Hammer Fall* lunge; tuned `crop: 324,24,456×570`),
  - `akuma` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/1.1% ink=4.0%`, held back the `ink=5.9%` `akuma_batch39_v1` candidate non-destructively and replaced `naturalEdgeCrop: false` on `akuma.jpg` with `{ minEdgeCoverage: 0.04, depthFrac: 0.08 }` so the `4.6%` left-edge magenta glow feathers cleanly to `0.0%` clip while keeping Akuma's `ink=4.0%` Tier-A chiaroscuro anatomy intact; `crop: 272,12,456×570`).

## 2026-12-06 — P0 GGST Engine & Classic AI Upgrade: Sol Boost Fixes, Data-Driven Boost/Cancel/Mulligan/MRV-Force/Wild-Swing Valuation (`game/cards.js`, `game/ai.js`, `game/ui.js`, `scripts/validate-card-schema.mjs`, `tests/ggst-ai-p0.test.ts`)

- Fixed Sol Badguy's three broken Continuous boosts in `game/cards.js` (`volcanic_viper` *Bandit Revolver* now `continuous: true, nowClose: 1, nowDraw: 1, onHit(randomDiscard)`; `wild_throw` *Smell of the Game* now `continuous: true, statMods: { pow: 1 }, toGaugeIfHitThisStrike: true`; `heavy_mob_cemetery` *Find Your One Way* now `continuous: true, statMods: { pow: 1 }, onHit(draw 2)`), added declarative boost metadata (`moveSpec`, `discardsOppBoost`, `gaugeBattery` — allowed in `scripts/validate-card-schema.mjs`), and added declarative character-profile flags in `CHARACTERS` (zero `characterKey` branching in AI).
- Upgraded `game/ai.js` and `game/ui.js`: data-driven GGST/Special movement, Tech (*Ukemi*), Scramble, and Gauge-battery boost scoring; ply-1 Cancel-chain macro actions (`boost_cancel` with queued `pendingAICancelPlan` execution + ply-1 KO short-circuit) and `shouldAICancel` evaluator; true remaining-deck & `knownTopCard` `wildSwingExpectedValue`; Reverse Mulligan / key-piece / range-diversity opening Mulligan; pure MRV knapsack Force/Gauge picker (`pickForceCardsMRV` + `computeForceDiscardCost` protecting Jack-O Gauge armory, Happy Chaos `1G` Ultras, Nagoriyuki pre-reshuffle Normals, and last-copy cornerstones with `lethalEmergency` decay); character-profile Exceed/Baiken/Nagoriyuki valuation; and dynamic Faust Character Action scoring.
- Added `tests/ggst-ai-p0.test.ts` (7 test suites covering all P0 engine, AI, and UI upgrades) and registered it in `package.json`; full suite passes (88/88).

## 2026-12-06 — Guilty Gear Strive (Season 7) Strategy Guides, Boost-to-Strike Reference & Game AI Learning Analysis (`docs/guilty-gear-strive-strategy-guides.md`)

- Added `docs/guilty-gear-strive-strategy-guides.md`: complete strategy guide compilation for all 20 Guilty Gear Strive fighters + 8 `GG_NORMALS` sourced from the community Excess Exceed guides (cross-verified against `game/cards.js`), complete Boost Name → Strike Card mapping tables (including cross-character duplicate boost names *Smell of the Game*, *Gatling*, *Huge* and spelling notes), Season 7 Cancel theory, and a concrete first-principles audit of bugs and architectural upgrades for `game/ai.js`, `game/ui.js`, `game/cards.js`, `src/ai/layer1/bayesian-updater.ts`, `native/src/lib.rs`, and Layers 1–4.

## 2026-12-06 — Batch 39 Final Pre-Audit Portrait Upgrade: Canonical Right-Eyepatch & One-Armed Baiken (`baiken`) + `encodeSafeJpeg` Fallback (`assets/portraits/raw/baiken.jpg`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `scripts/import-portraits.mjs`, `docs/*`)

- Executed **Batch 39 (`baiken` — final queued pre-audit portrait from Batches 36–38 resolved & hash-locked)** under the **8-Point Canon + Kinetic + Lore-VFX 2× Zoom Audit** (previous Batch 16 raw auto-archived to `assets/portraits/archive/`):
  - `baiken` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=1.7%` Tier-A painterly, eliminated Batch 16's top-hair `y=0` clip, right-edge katana clip, and mirrored wrong-side anatomy: canonical **RIGHT-eye matte-black leather eyepatch** on the viewer's left + blazing golden-amber uncovered LEFT eye on the viewer's right, canonical **missing RIGHT arm** shown as a completely empty billowing sakura-printed cream-white kimono sleeve on the viewer's left, intact wrapped **LEFT arm** & verified bare **5-fingered LEFT hand** (`1` thumb + `4` curled fingers) gripping the diamond-wrapped hilt behind the round forged-iron *tsuba* of her single unclipped curved Japanese katana on the viewer's right, hurricane-swept dusty rose-pink ponytail with crisp headroom across all 4 ratios, wrapped white *sarashi* chest bandages, braided crimson-and-gold *obi* rope, crimson *sumi-e* brush slash + steel sparks + drifting sakura petals with zero magic wrist rings; cleared obsolete `naturalEdgeCrop: false`, `crop: 276,24,456×570`).
- Added a deterministic 4×4 corner-block RGB nudge fallback to `encodeSafeJpeg()` in `scripts/import-portraits.mjs` (mirroring `encodeSafeWebp()`'s existing fallback) so rare base64 `'NaN'`/`'undefined'` collisions across all primary JPEG quality steps resolve deterministically without ever altering portraits that succeed on the primary loop.

## 2026-12-06 — Batch 38 Pre-Audit Batch 18–19 Quality Upgrades: Coherent Single-Anchor May (`may`) & Shadow-Void Hood Taokaka (`taokaka`) (`baiken` Held Back by QA) (`assets/portraits/raw/*`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Executed **Batch 38 (`may`, `taokaka` resolved & hash-locked; `baiken` candidate held back non-destructively by 2× zoom QA)** using **high-kinetic Tier-A `#000000` style anchors (`millia.jpg`, `cviper.jpg`, `ramlethal.jpg`, `chipp.jpg`)** under the **8-Point Canon + Kinetic + Lore-VFX 2× Zoom Audit** (previous raws auto-archived to `assets/portraits/archive/`):
  - `may` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=3.5%` Tier-A painterly, eliminated Batch 18's impossible 3-ended anchor geometry, 4-finger right hand, and heavy comic ink: ONE single physically coherent forged-iron ship's anchor with the circular ring & crossbar stock at upper-right and curved twin flukes at lower-left, strictly 2 arms and verified `5+5` black leather fingerless-gloved hands (`L:5 / R:5`), de-animed Tier-A Japanese/East Asian facial anatomy with `~1.05×` natural warm amber eyes & joyful open-mouthed grin, orange skull-and-crossbones pirate cap with crisp headroom across all 4 ratios, and churning turquoise ocean splashes; cleared obsolete `naturalEdgeCrop: false` & 2 stale `extraSeeds`, `crop: 272,14,464×580`),
  - `taokaka` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=1.5%` Tier-A painterly, eliminated Batch 19's human Caucasian nose/lips/chin inside the hood, 3 tails, and 5-in-a-row bear claws: canonical **100% pitch-dark shadowed hood void (`RGB ~25` with zero human nose or skin inside the hood)** featuring ONLY two glowing crimson vertical-slit cat eyes and a wide gleaming white crescent toothy fanged grin, oversized mustard-yellow diamond-quilted hooded coat with unclipped cat-ear peaks, two thick braided cream-blonde pigtails tied with red bands, **strictly 1 golden-tan cat tail**, smooth sunlit-tan athletic human thighs exiting only the bottom margin, and strictly 2 arms with `5+5` cream padded paw-mittens & stitched brown leather cuffs (`4` front steel claws + `1` inner thumb-claw); cleared obsolete `naturalEdgeCrop: false` & all 10 stale `extraSeeds`, `crop: 270,36,464×580`).
- Held back the Batch 38 **`baiken`** candidate non-destructively after 2× zoom QA caught top-hair `y=0` border contact (leaving `assets/portraits/raw/baiken.jpg` and its manifest entry untouched).

## 2026-12-04 — Batch 37 Pre-Audit Batch 16–19 Quality Upgrades (`faust`, `anji`; `baiken` Held Back by QA) (`assets/portraits/raw/*`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Audited the 9 Batch 16–19 `1:1` portraits that predated the 31-fighter `1:1` audit (`akuma`, `bang`, `axl`, `platinum`, `baiken`, `faust`, `anji`, `may`, `taokaka`) and executed **Batch 37 (`faust`, `anji` resolved & hash-locked; `baiken` held back non-destructively by 2× zoom QA)** under the **8-Point Canon + Kinetic + Lore-VFX 2× Zoom Audit** (previous raws auto-archived to `assets/portraits/archive/`):
  - `faust` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=3.9%`, fixed Batch 17's blade-edge left-hand hazard and 2-edge lab-coat clipping: crumpled brown paper bag with crisp headroom & glowing red right eye, weathered stitched off-white lab coat, teal scrubs, brown leather-gloved `5+5` hands — right fist cleanly gripping the ribbed steel scalpel handle 100% clear of the unclipped blade + open 5-finger left hand conjuring eerie emerald/violet flames with zero circular wrist rings; cleared obsolete `naturalEdgeCrop: false`, `crop: 284,42,456×570`),
  - `anji` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=5.0%`, fixed Batch 16's clipped cobalt sleeves/fans and no-thumb hands splayed across fan pleats: canonical spiky dark-brown hair, sleek black oval glasses, charismatic smile, open cobalt-and-gold haori & white sarashi, strictly 2 bare arms & proportional `5+5` fists cleanly gripping ONLY the dark wooden pivot handles at the base of exact 2 unclipped open *Zessen* crashing-wave fans amid turquoise wind ribbons and golden butterflies with zero circular wrist rings; cleared obsolete `naturalEdgeCrop: false` & 3 stale `extraSeeds`, `crop: 276,24,472×590`).
- Held back the Batch 37 **`baiken`** candidates non-destructively after 2× zoom QA caught persistent 2-arm generation (leaving `assets/portraits/raw/baiken.jpg` and `manifest.json` untouched); `baiken` (plus optional Batch 18–19 polish candidates `may` and `taokaka`) remains cleanly queued for a focused Batch 38 pass.

## 2026-12-04 — Batch 36 P3 Optional-Polish Completion: Cheek-Bruise Removal & Tier-A Painterly Finger/Edge Polish (`giovanna`, `chunli`, `zangief`; `baiken` Held Back by QA) (`assets/portraits/raw/*`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Executed **Batch 36 (`giovanna`, `chunli`, `zangief` — all 3 remaining P3 optional-polish portraits resolved & hash-locked)** under the **8-Point Canon + Kinetic 2× Zoom Audit** and **1-in-6 Bruise Cap & Non-Face Placement Rule** (removing legacy Batch 9/15 cheek bruises from `giovanna` and `chunli` and softening finger contour lines on `chunli` and `zangief` down to `ink=2.1–2.2%` Tier-A painterly; previous raws auto-archived to `assets/portraits/archive/`):
  - `giovanna` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=2.1%` Tier-A painterly, surgically removed Batch 9's dark-purple left-cheek bruise smudge so her warm golden-brown Afro-Brazilian facial skin reads clean, unbruised, and dewy with natural micro-texture while preserving her `5+5` black leather fingerless gloves, suspenders/belt, and roaring emerald spirit wolf Rei; `crop: 292,4,440×550`),
  - `chunli` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=2.2%` Tier-A painterly, surgically removed Batch 15's red left-cheek scrape/bruise smudge and softened finger contour ink into smooth semi-realistic painterly shading while preserving her `5+5` bare hands, spiked bracelets, royal-blue qipao, white ox-horn buns, and cyan Kikoken blast; `crop: 304,16,456×570`),
  - `zangief` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=2.2%` Tier-A painterly, softened heavy black comic ink outlines on his foreground bare grappling fingers into semi-realistic muscular painterly shading while preserving his `5+5` bare scarred hands, chest hair, red trunks, gold championship belt, and swirling crimson-gold cyclone; `crop: 304,14,440×550`).
- Held back the Batch 36 **`baiken`** margin-edit candidate non-destructively (leaving `assets/portraits/raw/baiken.jpg` and `manifest.json` untouched) so `baiken` can be redrawn with a natural full-frame camera pull-back rather than a top border bar.

## 2026-12-04 — Batch 35 Lore-VFX Polish: Surgical Removal of Non-Canonical Hand/Wrist Magic Rings (`hakumen`, `ragna`, `jacko`, `nu13`) (`assets/portraits/raw/*`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Executed **Batch 35 (`hakumen`, `ragna`, `jacko`, `nu13` — all 4 resolved & hash-locked)** to clear **100% of the remaining §3.5 hand/wrist magic-ring audit items** while preserving each fighter's verified Tier-A pose, `5+5` hands, facial anatomy, canon gear, and explicit `4:5` headshot crop (previous raws auto-archived to `assets/portraits/archive/`):
  - `hakumen` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=2.1%` Tier-A painterly, surgically removed the circular cyan/crimson wrist hoop around his outstretched foreground left arm, leaving his 5-fingered armored force-palm clean alongside subtle linear sword sparks on his single collinear *Ookami* nodachi blade; `crop: 140,24,464×580`),
  - `ragna` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=4.7%` Tier-A painterly, replaced the circular cyan rings around his outstretched foreground left wrist with lore-authentic jagged dark-crimson and obsidian-black *Soul Eater / Seithr* shadow-flames rising organically from his 5-fingered black leather-gloved palm; `crop: 268,12,464×580`),
  - `jacko` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=3.0%` Tier-A painterly, surgically removed the glowing golden-orange circular wrist hoop around her outstretched foreground right hand, leaving her 5-fingered gloved hand clean with subtle warm amber ember sparks around her floating spherical *Servant* orb; `crop: 244,18,464×580`),
  - `nu13` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=4.0%` Tier-A painterly, surgically removed the circular cyan/red wrist loop around her outstretched foreground left hand while preserving her `5+5` dark-navy gloved hands, white/silver/cobalt Murakumo armor, visor headpiece, and asymmetric 5-sword diagonal barrage; `crop: 224,40,464×580`).

## 2026-12-04 — Batch 34 Portrait Redraws (Final 3 P2s Cleared — 100% Audit Completion!): Classical Guile (`guile`), Margin-Clean 2-Arm I-No (`ino`), & Lore-Accurate Dual-Bolverk Noel (`noel`) (`assets/portraits/raw/*`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Executed **Batch 34 (`guile`, `ino`, `noel` — all 3 resolved & hash-locked)** using **high-kinetic Tier-A `#000000` style anchors (`ryu.jpg`, `ken.jpg`, `millia.jpg`, `cviper.jpg`)** under the **8-Point Canon + Kinetic + Lore-VFX 2× Zoom Audit**, **Classical Iconic Street Fighter Look Rule**, **No Generic Hand/Wrist Magic Rings Rule**, and **1-in-6 Bruise Cap** (all 3 bruise-free since `ryu` carried the 1-in-6 right-deltoid scuff in Batch 33; previous raws auto-archived to `assets/portraits/archive/`), completing **100% of the 31-fighter `1:1` audit (`0` open P0, `0` open P1, `0` open P2!)**:
  - `guile` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=3.1%` Tier-A painterly, eliminated the invented floating shoulder harness, heavy dark eyebrows, and dog-tag text scribbles: classical iconic SF2/SF4 Guile in a plain ribbed olive-drab sleeveless tank, faint pale/shaved brow ridge, fierce icy-blue eyes, golden flat-top with crisp headroom, blank brushed-steel dog tags, US flag shoulder tattoos, 1 single dark steel wristwatch on his left wrist, verified strictly 2 arms with bare `5+5` hands — front-facing wide-open 5-finger right palm + 5-finger clenched left fist — and unclipped golden Sonic Boom crescent; `crop: 312,32,448×560`),
  - `ino` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=4.5%` Tier-A painterly, fixed Batch 33's 3-arm mutation and Batch 15's top/left/right edge clips: strictly 2 arms & `5+5` burgundy fingerless-gloved hands strumming her unclipped seafoam-teal *Marlene* electric guitar with complete 3+3 headstock inside the right margin, full unclipped crimson buckled witch hat peak with crisp headroom, red translucent sunglasses with glowing crimson eyes, sly rock-star smirk, spiked red leather jacket, and magenta/amber sonic lightning cleanly inside all borders; `crop: 212,22,480×600`),
  - `noel` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=3.9%` Tier-A painterly, eliminated Batch 27's floating pistols and non-canonical Doctor Strange wrist magic rings: canonical *BlazBlue* NOL Lieutenant Noel Vermillion with tilted royal-navy beret + gold crest, emerald-green eyes, flowing golden-blonde hair & ribbons, huge crisp-white front chest bow, short navy bolero with gold trim, vertically paneled navy/white bodice & pleated skirt, strictly 2 continuous arms wearing navy/ivory cuffs with crimson ribbons, and verified bare `5+5` hands **physically gripping and firing exact 2 sleek silver-and-cobalt *Bolverk* automatic pistols** with ice-cyan muzzle flashes, tiny ejected brass casings, and **ZERO** circular magic wrist rings; `crop: 248,68,448×560`).

## 2026-12-04 — Forensic Audit of Hand/Wrist Magic Rings, Lore-Authentic VFX Rule & Noel (`noel`) Re-Opened for Batch 34 (`docs/character-portrait-creation-guide.md`, `docs/portrait-1to1-audit-and-corrections.md`)

- Audited all locked portraits bearing glowing circular hand/wrist rings (`noel`, `hakumen`, `ragna`, `jacko`, `nu13`, `tager`, `happychaos`) and traced their origin to **Batches 25–29's empty-palm thumb-avoidance prompts** (`"void ring"`, `"gravitational energy ring"`, `"Drive sigil rings"`, `"magic ring"`, `"Azure rings"`), which injected MCU / Doctor Strange wrist hoops onto non-mage characters.
- Codified the **No Generic Hand/Wrist Magic Rings (Lore-Justified VFX Only)** rule in `docs/character-portrait-creation-guide.md` (§2.5 & §7.2 #8) and added a full per-fighter lore matrix in `docs/portrait-1to1-audit-and-corrections.md` (§3.5): `tager` (magnetic coils) and `happychaos` (gun-barrel aiming reticle) are lore-accurate; `hakumen`/`ragna`/`jacko`/`nu13` are flagged as optional polish; and **`noel`** (where glowing wrist rings also levitated her *Bolverk* pistols instead of her holding and firing them via Gun-Kata) is **re-opened as P2** and queued into **Batch 34** alongside `guile` and `ino`.

## 2026-12-04 — Batch 33 Portrait Redraws: Classical Clean-Shaven Ryu (`ryu`), M. Bison (`mbison`), & Strive-Coat Potemkin (`potemkin`); Guile (`guile`) & I-No (`ino`) Held Back by QA (`assets/portraits/raw/*`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Executed **Batch 33 (`potemkin`, `mbison`, `ryu` resolved & locked; `guile` and `ino` held back non-destructively by 2× zoom QA)** using **high-kinetic Tier-A `#000000` style anchors (`ken.jpg`, `ky.jpg`, `sol.jpg`, `zato1.jpg`, `tager.jpg`, `leo.jpg`)** under the **8-Point Canon + Kinetic 2× Zoom Audit**, **Classical Iconic Street Fighter Look Rule**, and **1-in-6 Bruise Cap & Non-Face Placement Rule** (only `ryu` carries a subtle non-face right-deltoid combat scuff; the others stay bruise-free; previous raws auto-archived to `assets/portraits/archive/`, clearing **100% (`21 / 21`)** of anime-source Tier-B/C style regressions and leaving only **`2` open P2s** across the entire 31-fighter audit: `guile` and `ino`):
  - `ryu` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=3.1%` Tier-A painterly, replaced the bearded SF5/SF6 portrait with **classical iconic SF2/Alpha clean-shaven Ryu (`0` beard, `0` stubble, unbruised face)** in his torn woven off-white sleeveless karate gi, tied crimson headband with whipping tails, knotted black belt, classic red fingerless training gloves with verified unobstructed `5+5` hands — 35mm foreshortened open right palm firing a blazing sapphire-cyan Hadouken + chambered left fist — and a subtle realistic reddish-purple combat scuff on his exposed right deltoid per the 1-in-6 rule; `crop: 296,8,456×570` + pop-out preserved),
  - `mbison` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=4.6%`, classical iconic SF2 Shadaloo Warlord in heavy woven crimson military tunic, riveted brushed-steel scalloped shoulder pauldrons & forearm bracers, crimson officer cap with silver winged-skull emblem, glowing pupil-less electric white-violet eyes, maniacal teeth-baring grin, billowing rim-lit dark cape, and verified `5+5` black leather-gloved hands channeling a blazing violet Psycho Power sphere & lightning fully readable on `3:4`; `crop: 280,12,464×580`),
  - `potemkin` (`QA [WARN] mode=black-matte clip(T/L/R)=0.0%/0.0%/3.3% ink=6.6%` — `0` blocking QA errors, replaced the old bare-chest Pickelhaube mashup with canonical *Guilty Gear -Strive-* **buttoned-closed** double-breasted woven olive military greatcoat, heavy crimson-and-black buckled chest harness, authentic *Strive* military helmet with glowing crimson eyes & curved steel jaw-guard, riveted iron limiter collar + snapped chain, flaming back vents, and verified `5+5` articulated steel/brass Piston Gauntlets in a 35mm foreshortened *Hammer Fall* lunge; `crop: 316,20,456×570`).
- Rejected the Batch 33 **`guile`** candidate (4-digit open right hand missing thumb at 2× zoom) and **`ino`** candidate (3-arm anatomy defect + top hat tip touching `y=0`) **non-destructively** — leaving `assets/portraits/raw/guile.jpg`, `assets/portraits/raw/ino.jpg`, and their manifest entries untouched; both are queued as the **final 2-fighter Batch 34** to hit 100% completion (`0` P0, `0` P1, `0` P2).

## 2026-12-04 — Batches 31 & 32 Portrait Redraws (`testament`, `sol`, `happychaos`, `nagoriyuki`, `cviper`; `guile` Held Back by QA) & Classical Street Fighter Look Rule (`assets/portraits/raw/*`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Executed **Batch 31 (`testament` [final P1], `sol` [P2], `happychaos` [P2])** and **Batch 32 (`nagoriyuki` [P2 Tier-1 kinetic refresh], `cviper` [P2], with `guile` held back by 2× zoom QA)** using **high-kinetic Tier-A `#000000` style anchors (`zato1.jpg`, `millia.jpg`, `ken.jpg`, `ky.jpg`, `chipp.jpg`, `sagat.jpg`, `leo.jpg`, `ramlethal.jpg`)** under the **8-Point Canon + Kinetic 2× Zoom Audit** and **1-in-6 Bruise Cap & Non-Face Placement Rule** (only `sol` carries a subtle non-face right-deltoid combat scuff; the other 5 stay bruise-free; previous raws auto-archived to `assets/portraits/archive/`, clearing **10 / 10 P1s (`0` open P0s, `0` open P1s!)** and all Tier-1 composed-stance kinetic refreshes, leaving only **`5` open P2s**: `guile`, `ino`, `potemkin`, `mbison`, `ryu`):
  - `testament` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=2.2%` Tier-A painterly, resolved the final open P1 by fixing Batch 29's white-backdrop failure and replacing the old sleeveless *GGXX* mashup + 3-side clipping with canonical *Guilty Gear -Strive-* long-sleeved dark gothic coat, crisp off-white collared shoulder mantle, ruffled white cravat + crimson brooch, buckled tall black top hat, aristocratic cool sidelong gaze with crimson eyes, `5+5` black leather gloves, and unclipped crimson Blood Scythe amid magenta-crimson wisps; `crop: 288,12,464×580`),
  - `sol` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=2.9%` Tier-A painterly, fixed the vanished left arm, right-edge blade clip, and hem text smudge: both muscular arms & `5+5` rugged fingerless gloves 100% visible with blazing foreshortened right fist + left hand gripping unclipped *Outrage Mk. II*, roaring grin, red headband + gold plate, tattered white/crimson *Strive* vest, and subtle non-face right-shoulder combat scuff per the 1-in-6 bruise rule; `crop: 292,10,464×580`),
  - `happychaos` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=3.9%` Tier-A painterly, fixed the missing left hand, comic cross-hatching, and clipped coat/muzzle: both bare cerulean `5+5` hands 100% visible with right hand firing *Crescent Moon* revolver through cyan aiming reticles & left hand juggling golden bullets, unclipped golden halo, twin horns, red round glasses, purple X chest scar, and tattered olive coat; `crop: 288,8,464×580`),
  - `nagoriyuki` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=5.6%`, completed the final Tier-1 composed-stance kinetic refresh while preserving authentic Nigerian/West African facial bone structure, silver-white braided locs with red ties, glowing amber eyes, dark-navy/crimson cyber-samurai haori, white obi, `5+5` hands, and unclipped *odachi* in a 14° Dutch-tilted mid-iaido Blood Rage slash lunge; `crop: 288,8,464×580`),
  - `cviper` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=2.7%` Tier-A painterly, restored her iconic tailored bright-white SF4 business blazer with dark lapel piping over dark charcoal undershirt & flying crimson silk tie, sleek crimson aviator shades, sculpted red pompadour & whipping braided ponytail, armored Thunder Knuckle `5+5` gloves crackling with unclipped cyan lightning & orange flames; `crop: 296,24,456×570`).
- Rejected the Batch 32 **`guile`** candidate **non-destructively** during the 2× zoom anatomy check after catching a 3-arm / 2-wristwatch defect on the viewer's right, leaving `assets/portraits/raw/guile.jpg` and `manifest.json` untouched (`guile` stays queued in the final 5-fighter Batch 33 alongside `ino`, `potemkin`, `mbison`, `ryu`).
- Codified the **Classical Iconic Street Fighter Look** rule in `docs/character-portrait-creation-guide.md` (§1 #3) and `docs/portrait-1to1-audit-and-corrections.md` (Scope, `#27 ryu`, §5): prefer each *Street Fighter* character's timeless classic *SF2 / Alpha / SF4* design over modern *SF5/SF6* redesigns — specifically **clean-shaven Ryu with NO beard** (classic torn white sleeveless gi, red headband, red fingerless gloves, black belt) rather than bearded "Hot Ryu" / SF6 kasaya Ryu.

## 2026-12-04 — Batches 29 & 30 Portrait Redraws: Ragna (`ragna`), Iron Tager (`tager`), Dan (`dan`), Millia (`millia`), & Ken (`ken`); Testament (`testament`) Held Back by QA (`assets/portraits/raw/*`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Executed **Batch 29 (P1 Wave 4: `ragna`, `tager`, with `testament` held back by automated QA)** and **Batch 30 (P2 Wave 1: `dan`, `millia`, `ken`)** using **high-kinetic Tier-A style anchors (`ky.jpg`, `chipp.jpg`, `sagat.jpg`, `leo.jpg`, `ramlethal.jpg`, `jacko.jpg`)** under the **8-Point Canon + Kinetic 2× Zoom Audit** and the **1-in-6 Bruise Cap & Non-Face Placement Rule** (only `ken` carries a subtle right-shoulder combat scuff; the other 5 stay bruise-free; previous raws auto-archived to `assets/portraits/archive/`, leaving `1` open P1 `testament` and `9` open P2s):
  - `ragna` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=4.3%` Tier-A painterly, eliminated 2D anime hair spikes/face, gibberish sword runes, and invented silver shoulder armor for canonical *BlazBlue* weathered crimson coat with circular lapel studs, dark zipped turtleneck vest + chest buckle strap, single logical waist belt, heterochromatic **crimson right eye & emerald left eye**, `5+5` black leather gloves with 35mm foreshortened empty claw hand + clean unadorned brushed-steel *Blood-Scythe* gripped cleanly at the wrapped hilt amid crimson Seithr & cyan Azure lightning; `crop: 268,12,464×580`),
  - `tager` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=5.8%`, eliminated medieval WoW spiked steel pauldrons and leather X-harness for canonical *BlazBlue* Sector Seven heavy industrial cybernetics: weathered brushed-steel & hazard-yellow striped cylindrical magnetic shoulder turbines, twin unclipped back electromagnetic coil turbines, red cybernetic musculature with bolted gunmetal chest seams, heavy gunmetal cyber-jaw + crimson handlebar mustache/beard & roaring golden eyes, and `5+5` articulated hazard-yellow/gunmetal mechanical gauntlets with 35mm foreshortened open grabbing hand amid cobalt electromagnetic rings; `crop: 308,12,464×580`),
  - `dan` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=1.2%` Tier-A painterly, eliminated Batch 21's stubby occluded left forearm, behind-wrist Gadouken, and Tier-B comic ink: authentic Hong Kong Chinese face with wild showboating open-mouthed grin & single flying chestnut ponytail, woven hot-pink torn karate gi + knotted black belt, strictly **BARE `5+5` hands** with 35mm foreshortened palm-forward right hand blasting a magenta/gold *Gadouken* **directly in front of his open palm** + full proportional chambered muscular left arm & bare fist, removing stale `naturalEdgeCrop: false`; `crop: 324,20,456×570`),
  - `millia` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=2.6%` Tier-A painterly, eliminated the invented orange fringed poncho shawl, 4-digit hands, static upright pose, and cloned Cammy furrowed glare: authentic Slavic beauty with dewy skin, calm sleek horizontal brows & cool lethal 3/4 sidelong smirk, chestnut fur ushanka with geometric brass crest, woven golden-tan *Strive* trench coat with crisp off-white lapels over dark turtleneck & logical leather belt, verified **`5+5` black leather-gloved hands** (4× zoom confirmed), and whipping living golden *Angra* hair blades with electric-cyan/gold arcs; `crop: 288,28,464×580`),
  - `ken` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=0.6%` Tier-A painterly, eliminated invented MMA gloves & static symmetric posture: strictly **BARE `5+5` hands and bare wrists** in a classic torn crimson woven karate gi + flying black belt, charismatic Japanese-American face (`0` facial bruises, subtle non-face reddish-purple combat scuff on right deltoid per the 1-in-6 rule), huge cocky teeth-baring grin, wind-whipped golden hair, and 35mm foreshortened flaming rising dragon fist amid swirling vermilion-gold Shoryuken fire; `crop: 280,8,456×570`).
- Rejected the Batch 29 **`testament`** candidate **non-destructively** during `--stage-candidate` after `analyzePortraitQuality()` flagged `QA [FAIL] ERR:non-black-backdrop` (`mode=white-matte`), leaving `assets/portraits/raw/testament.jpg` and `manifest.json` untouched; `testament` remains the sole open P1 queued at the head of the next batch.

## 2026-12-02 — Batch 28 P1 Wave 3 Guilty Gear Canon & Tier-A Portrait Redraws: Fur-Collared Cruciform-Brynhildr Leo Whitefang (`leo`) & De-Animed Painted-Mask Jack-O' Valentine (`jacko`) (`assets/portraits/raw/*`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Executed **Batch 28 (P1 Wave 3: `leo` and `jacko`)** using **high-kinetic Tier-A style anchors (`sagat.jpg`, `ky.jpg`, `ramlethal.jpg`, `chipp.jpg`)** under the **8-Point Canon + Kinetic 2× Zoom Audit** and the **1-in-6 Bruise Cap & Non-Face Placement Rule** (bringing P1 resolution to **7 / 10**, with only `ragna`, `tager`, and `testament` remaining for Batch 29 once the image-generation model quota resets; previous raws auto-archived to `assets/portraits/archive/`):
  - `leo` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=3.2%` Tier-A painterly, replaced Batch 14's dead-center mirror symmetry, shiny silver medieval breastplate with giant red diamond gem, and skinny medieval longswords with canonical *Guilty Gear -Strive-* **King Leo Whitefang**: heavy **charcoal-black and crimson-lined wool royal commander greatcoat with gold-trimmed epaulets and an enormous cream-white fur lion-mane collar** worn open over his **scarred bare muscular chest**, single logical brown stitched-leather waist belt with an antique-gold geometric X-buckle, roaring late-30s European warrior-king face with braided golden beard and a subtle right-shoulder sleeve scuff, **both 5-fingered hands in fingerless leather gauntlets 100% visible** (`L:5 / R:5`), and an asymmetric 14° Dutch-tilted 35mm foreshortened lunge wielding **two massive thick cruciform cross-shaped brushed-steel and bronze slab *Brynhildr* tonfa-broadswords** amid molten-gold slash arcs; `crop: 288,12,448×560`),
  - `jacko` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=2.6%` Tier-A painterly, replaced Batch 15's 2D anime doll eyes, Cammy bridge-of-nose freckles, literal carved Halloween pumpkin with green vegetable stem, and broken floating wrist handcuffs with canonical *Guilty Gear -Strive-* **Jack-O' Valentine**: de-animed Tier-A semi-realistic young adult woman's face (`~1.05×` natural eye ratio, **zero freckles and zero bruises**) in a playful fierce open-mouthed battle grin with glowing amber-gold eyes, long wind-whipped deep crimson-red hair, **smooth painted satin-white and orange ceramic-metal jack-o'-lantern visor mask** tilted on the upper-left side of her head, sleek satin-matte white/charcoal/orange *Strive* armored composite bodysuit with clean unbroken black-and-white gloves, **both 5-fingered gloved hands 100% open and countable** (`L:5 / R:5`, 35mm `1.4×` foreshortened right hand projecting a golden-orange magic ring), and one floating spherical painted white-and-orange metallic *Servant* knight-orb; `crop: 244,18,464×580`).

## 2026-12-02 — Batch 27 P1 Wave 2 BlazBlue Canon & Tier-A Portrait Redraws: White/Cobalt Murakumo Nu-13 (`nu13`) & NOL Bolero/Bolverk Noel Vermillion (`noel`) (`assets/portraits/raw/*`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Executed **Batch 27 (P1 Wave 2: `nu13` and `noel`)** using **high-kinetic Tier-A style anchors (`ramlethal.jpg`, `ky.jpg`, `chipp.jpg`)** under the **8-Point Canon + Kinetic 2× Zoom Audit** and the **1-in-6 Bruise Cap & Non-Face Placement Rule** (both `nu13` and `noel` rendered with `0` facial bruises, bringing P1 resolution to **5 / 10**; previous raws auto-archived to `assets/portraits/archive/`):
  - `nu13` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=3.8%` Tier-A painterly, replaced Batch 17's flat dark stealth skinsuit, full opaque visor, and robotic doll face with canonical *BlazBlue* **Murakumo Unit ν-No. 13**: crisp **white, brushed-silver, and cobalt-blue battle valkyrie armor**, angular white-and-cobalt headpiece with **twin swept-back white/cobalt ear-wing fins** and a **translucent cyan HUD eye-visor lens** keeping both **blazing crimson eyes 100% readable**, de-animed Tier-A European human face (`0` bruises) in a fierce open-mouthed battle roar, wind-whipped long silver-white hair, **both 5-fingered armored hands 100% visible** (`L:5 / R:5`, 35mm foreshortened left claw hand + raised right hand), and an asymmetric diagonal barrage of **5 large white-silver and glowing cyan energy broadswords**; `crop: 224,40,464×580`),
  - `noel` (`QA [PASS] mode=black-matte clip(T/L/R)=0.2%/0.0%/0.0% ink=4.2%` Tier-A painterly, replaced Batch 16's cloned doll face, generic sci-fi space vest, and stubby gun nozzles with canonical *BlazBlue* **NOL Lieutenant Noel Vermillion**: tilted navy-blue beret with geometric gold shield emblem, long wind-whipped golden-blonde hair, de-cloned Tier-A human face (`0` bruises) in a fierce wide open-mouthed battle shout with blazing emerald-green eyes, **short cropped navy bolero jacket with gold piping and open shoulder cutouts**, **huge signature oversized layered white silk front chest bow/ribbon**, **vertically paneled navy-and-white sleeveless bodice and pleated skirt**, **both bare 5-fingered open hands 100% visible** (`L:5 / R:5`) projecting glowing cyan Drive sigil rings, and **exact 2 levitating sleek slab-sided brushed-silver and cobalt-blue *Arcus Diabolus: Bolverk* automatic pistols** firing white-hot muzzle flashes and brass shell casings; `crop: 268,24,464×580`).

## 2026-12-02 — Batch 26 P1 Wave 1 Portrait Redraws: U.S. Secretary Goldlewis (`goldlewis`) & Cloth-Blindfold Zato-1 + Liquid-Shadow Eddie (`zato1`) (`assets/portraits/raw/*`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Executed **Batch 26 (P1 Wave 1: `goldlewis` and `zato1`)** using **high-kinetic Tier-A style anchors (`sagat.jpg`, `ky.jpg`, `chipp.jpg`)** under the **8-Point Canon + Kinetic 2× Zoom Audit** and the **1-in-6 Bruise Cap & Non-Face Placement Rule** (both `goldlewis` and `zato1` rendered with `0` facial bruises, bringing P1 resolution to **3 / 10** alongside `ky` in Batch 20; previous raws auto-archived to `assets/portraits/archive/`):
  - `goldlewis` (`QA [PASS] mode=black-matte clip(T/L/R)=2.3%/0.0%/0.0% ink=5.9%`, replaced the Batch 15 SWAT mercenary vest, fingerless MMA gloves, and vanished right hand with the canonical *Guilty Gear -Strive-* **U.S. Secretary of Absolute Defense**: massive barrel-chested older American powerhouse build, swept-back silver-white hair + low white ponytail at the nape, thick white handlebar mustache & full beard, gold-rimmed dark aviator sunglasses, open-mouthed battle roar, crisp rolled-sleeve dark-charcoal dress shirt under gold-trimmed dark waistcoat vest, flying crimson-and-gold striped necktie, wide brown leather belt with antique-gold geometric buckle over dark slacks, **strictly BARE `5+5` hands** featuring a 35mm foreshortened right open grappling hand (`1` thumb + `4` fingers spread wide) + bare left 5-fingered fist gripping a taut iron chain connected over his shoulder to his unclipped hexagonal Area 51 security coffin leaking neon-emerald & cyan alien energy; `crop: 312,44,456×570`),
  - `zato1` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=4.5%` Tier-A painterly, replaced the Batch 6 sleeveless BDSM leather vest, bare bicep cuffs, metallic Robocop sunglasses, and purple scaled dragon with canonical *Guilty Gear -Strive-* **Zato-1 & Eddie**: authentic **form-fitting matte-black woven cloth blindfold band**, full **long-sleeved matte-charcoal/black high-collared *Strive* coat-bodysuit** separated from `#000000` by electric violet-crimson rim lighting, pale unbruised porcelain-matte face in a fierce open-mouthed command shout, wind-whipped silky platinum-blonde hair, **both 5-fingered matte-black leather-gloved hands 100% visible** (`L:5 / R:5`, 35mm foreshortened right hand pulling glowing crimson-violet shadow threads + raised left hand), and canonical **Eddie** erupting behind his upper-right shoulder as an amorphous pitch-black liquid-tar shadow symbiote with liquid-tar bat-ear fins, glowing golden-yellow eyes, and a wide crescent maw of jagged blazing-white triangular shark teeth; `crop: 296,52,480×600`).

## 2026-12-02 — Batch 25 Kinetic Action & Canon Hat Refresh: Ramlethal (`ramlethal`) & Hakumen (`hakumen`) + 1-in-6 Bruise Rule (`assets/portraits/raw/*`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Audited Batch 22's `ramlethal` and `hakumen` portraits — which had been generated using calm `nagoriyuki.jpg` as style anchor and gave Ramlethal a non-canonical pointed wizard cone peak on her white hat — and upgraded both using **high-kinetic Tier-A style anchors (`chipp.jpg` & `ky.jpg`)** under the **8-Point Canon + Kinetic 2× Zoom Audit**:
  - `ramlethal` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=1.2%` Tier-A painterly, replaced Batch 22's pointed wizard cone peak with her canonical *Guilty Gear -Strive-* **low, rounded, dome-topped oversized white plush hood-cap + sleek curved dark-charcoal/gold visor bill + two symmetric drooping white-and-emerald rabbit-ear flaps**, 14° Dutch-tilted mid-air cross-slash assault with open-mouthed battle roar, white crisscross cloth bandage wraps on both forearms ending at the palms, 35mm foreshortened 5-fingered left claw hand + 5-fingered right hand (`L:5 / R:5`), exact 2 beveled dark-slate emerald-seamed greatswords with plain rectangular crossguards; `crop: 248,64,464×580`),
  - `hakumen` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=2.3%` full Tier-A painterly, 14° Dutch-tilted forward lunge, 6-slit Susano'o mask + unclipped curved horns + whipping silver-white mane, 5-fingered right gauntlet gripping diamond-wrapped hilt at lower-left (`7 o'clock`) below circular bronze *tsuba* + 100% collinear unclipped single Ookami nodachi blade slashing diagonally to upper-right (`1 o'clock`) + 35mm foreshortened 5-fingered left open force-palm with crimson/cyan void ring; `crop: 140,24,464×580`).
- Codified the **1-in-6 Bruise Cap & Non-Face Placement Variety Rule** across `docs/character-portrait-creation-guide.md`, `docs/cammy-vs-alt-and-ramlethal-comparison.md`, and `docs/portrait-1to1-audit-and-corrections.md`: only **~1 in 6 characters** should carry a combat bruise or scuff (leaving the other 5 in 6 bruise-free), and bruises must **not always be on the face** (varying placement across shoulders, forearms, biceps, or knuckles).

## 2026-12-02 — Batch 24 High-Kinetic P0 Portrait Redraws: Featureless-Mask Flying Barcelona Vega (`vega`) & Alpha Blade Chipp (`chipp`) (`assets/portraits/raw/*`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `scripts/import-portraits.mjs`, `docs/*`)

- Diagnosed two remaining workflow blind spots from Batch 22–23: (1) prompting `"Venetian theater mask"` caused the model to sculpt a 3D nose bridge, nostrils, and lips onto **Vega's canonically featureless flat smooth white mask**, and (2) using calm Batch 8 `nagoriyuki.jpg` as the `ImagePaths` style reference damped pose energy while pre-taper border checks penalized dynamic outer energy streaks.
- Switched to **high-kinetic Tier-A style anchor `sagat.jpg`**, updated `scripts/import-portraits.mjs` so `analyzePortraitQuality()` evaluates edge clipping on the final post-`taperSquareEdgeEffects()` foreground (allowing full-scale 90s arcade lunges whose outer energy wisps taper cleanly while still blocking clipped anatomy/weapons), expanded the pre-ingestion zoom check to the **8-Point Canon + Kinetic 2× Zoom Audit**, and cleanly resolved **both final open P0 portraits (`0` open P0s remaining!)**:
  - `vega` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=3.9%`, authentic **completely flat, smooth, featureless oval porcelain-white mask with purple left-cheek crescent and ZERO sculpted nose/nostrils/lips**, matching glowing icy sapphire-blue eyes, mid-**Flying Barcelona Attack** aerial dive on a 14° Dutch tilt with golden braid whipping upward, 35mm foreshortened left arm wearing riveted brushed-silver knuckle-shield gauntlet over 5-fingered closed fist projecting 3 parallel curved steel blades across white-hot impact sparks + X-shaped crimson slash arcs, and rear bare 5-fingered hand splayed among rose petals; `crop: 236,28,456×570`),
  - `chipp` (`QA [PASS] mode=black-matte clip(T/L/R)=0.0%/0.0%/0.0% ink=2.6%` Tier-A painterly, mid-**Alpha Blade supersonic dash** on a 14° Dutch tilt with ferocious open-mouthed battle roar, 35mm foreshortened right arm with an **empty front-facing 5-fingered brawler fist** + **20-inch swept-back forged-steel Armblade** strapped to outer forearm bracer clear of the hand + wide-open **5-fingered** left claw palm, wind-blasted silver hair & unadorned steel headband, billowing navy scarf, woven *Strive* tunic + twisted cloth obi; `crop: 412,22,456×570`).

## 2026-12-02 — Batch 23 P0 Portrait Redraw Under Anti-Regression QA Pipeline: Vega (`vega`) Resolved; Chipp (`chipp`) Held Back by QA (`assets/portraits/raw/vega.jpg`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Cleanly resolved **`vega`** (4th of 6 P0s resolved; previous raw auto-archived to `assets/portraits/archive/`) under the **5 Anti-Regression Firewalls** (`nagoriyuki.jpg` `#000000` Tier-A style anchor, positive-only prompting, non-destructive `--stage-candidate`, and 6-point 2× `qa-zoom-sheet.png` audit):
  - `vega` (verified `mode=black-matte`, `0.0%` top clip, `ink=2.1%` Tier-A painterly brushwork, authentic riveted brushed-silver Spanish claw knuckle-shield gauntlet + dark leather wrist bracer mounting 3 parallel unclipped curved steel blades completely clear of his closed fist + graceful bare 5-fingered opposite hand at his collarbone, matching bright icy sapphire-blue eyes behind satin porcelain mask, golden Spanish braid, coiled purple snake tattoo, crimson silk waist sash & antique-gold embroidered purple matador trousers; `naturalEdgeCrop: false`, `crop: 284,16,464×580`), applied to `game/portraits.js` and hash-locked (`status: "approved"`, `locked: true`).
- Rejected the Batch 23 **`chipp`** candidate **non-destructively** before ingestion after `analyzePortraitQuality()` flagged `QA [FAIL] ERR:edge-clip-right (26.3%)` and the 2× zoom audit caught a hidden right thumb on the reverse-grip blade (`assets/portraits/raw/chipp.jpg` and `manifest.json` left untouched); `chipp` remains the lone open P0, queued at the head of Batch 24 alongside `goldlewis`.

## 2026-12-02 — Batch 22 P0 Portrait Redraws Under Anti-Regression QA Pipeline: Ramlethal (`ramlethal`) & Hakumen (`hakumen`) (`assets/portraits/raw/*`, `assets/portraits/archive/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Executed the first 2-fighter P0 batch under the new **5 Anti-Regression Firewalls** (`nagoriyuki.jpg` `#000000` Tier-A painterly style anchor, positive-only visual prompting, non-destructive `--stage-candidate`, and 6-point 2× `qa-zoom-sheet.png` audit), cleanly resolving **2 of the 4 remaining P0s** (`ramlethal` and `hakumen`; previous raws auto-archived to `assets/portraits/archive/`):
  - `ramlethal` (verified `L:5 / R:5` bare hands, `mode=black-matte`, `0.0%` top clip, `ink=1.6%` Tier-A painterly brushwork, exact **2** collinear dark-slate greatswords with clean rectangular crossguards & emerald core seams — zero skulls/extra swords — iconic oversized soft woven-white drooping-ear hat, billowing white-and-emerald hooded cape-mantle over minimal *Strive* under-tunic, dewy dark-mocha face + subtle cheek graze & golden eyes; `naturalEdgeCrop: false`, `crop: 262,6,472×590`),
  - `hakumen` (verified `L:5 / R:5` articulated gauntlets, `mode=black-matte`, `0.0%` top clip, `ink=3.7%` Tier A- brushed ceramic-titanium modeling, blade-safe iaijutsu pose with right gauntlet gripping wrapped hilt behind circular *tsuba* and left gauntlet bracing dark lacquered scabbard at his crimson sacred-rope *obi*, single continuous collinear unclipped Ookami blade completely clear of both hands, 6-slit matte-white Susano'o mask + unclipped swept-back crest horns, wind-whipped silver mane & ivory crimson-trimmed haori; `naturalEdgeCrop: false`, `crop: 248,8,480×600`).
- Tuned explicit `4:5` headshot crops, inspected `contact-sheet.png` and `qa-zoom-sheet.png`, applied to `game/portraits.js`, hash-locked both fighters (`status: "approved"`, `locked: true`), and updated `docs/portrait-1to1-audit-and-corrections.md` and `docs/character-portrait-creation-guide.md` §7.1 (leaving only `vega` and `chipp` open as P0 in Batch 23).

## 2026-12-02 — Portrait Anti-Regression QA Pipeline, 2× Zoom Inspection Sheet & Honest Batch 21 Re-Audit (`scripts/import-portraits.mjs`, `tests/portraits.test.ts`, `docs/*`)

- Conducted a zero-rationalization 2× zoom re-audit of Batch 21 and honestly re-opened **`hakumen`** (left fist gripping naked razor edge of Ookami + Tier-B comic ink), **`vega`** (4-digit claw hand on a brown fingerless biker glove on his right arm + Tier-B ink), and **`chipp`** (4-digit hands, deformed knuckle-thumb, tiny nub Armblade + Tier-B ink) as **P0** alongside `ramlethal`, while downgrading **`dan`** from P0 to **P2** (backwards hand & MMA gloves fixed; stubby ribcage left forearm, behind-wrist Gadouken, and Tier-B ink open) in `docs/portrait-1to1-audit-and-corrections.md`.
- Upgraded `scripts/import-portraits.mjs` with code-enforced anti-regression gates:
  - Exported `analyzePortraitQuality()` detecting `non-black-backdrop`, severe/moderate `edge-clip-top/left/right` (excluding bottom-15% leg crop), `baked-guide-bars` in black-matte wings, and `heavy-comic-ink` dark-valley linework, plus hard-blocking `--apply` when blocking `qa.errors` are present (unless `--allow-qa-errors` is explicitly passed).
  - Added automated 2× **`qa-zoom-sheet.png`** generation (`FACE & EYES`, `LEFT ARM / HAND / WEAPON`, `RIGHT ARM / HAND / WEAPON`, `LOWER TORSO / BELT / CROP`) alongside `contact-sheet.png` QA status banners.
  - Added non-destructive **`--stage-candidate <key> <file>`** staging (leaving `assets/portraits/raw/` and `manifest.json` untouched during QA), automatic pre-overwrite raw archival to `assets/portraits/archive/` on `--ingest`, and **`--rollback <key>`**.
- Added unit tests for `analyzePortraitQuality()` in `tests/portraits.test.ts` and codified the **5 Anti-Regression Firewalls** (positive-only prompting, `#000000` Tier-A style anchors, explicit two-hand choreography, 6-Point Fresh-Eyes Zoom Audit, and `2–3` fighter P0 batch cap) in `docs/character-portrait-creation-guide.md` §7.2 #7 and `docs/portrait-upload-guide.md` §4.

## 2026-12-02 — Batch 21 P0 Critical Portrait Redraws: Chipp (`chipp`), Dan (`dan`), Hakumen (`hakumen`) & Vega (`vega`) (`assets/portraits/raw/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Resolved **4 of the 5 remaining P0 critical audit defects** from `docs/portrait-1to1-audit-and-corrections.md` in `1:1` square (`1024 × 1024` → `720 × 720` Full) on pure `#000000` (`naturalEdgeCrop: false`), bringing P0 resolution to **5 / 6** (`jin` in Batch 20; `chipp`, `dan`, `hakumen`, `vega` in Batch 21):
  - `chipp` (eliminated 3rd arm & generic kunai: strictly 2 arms & 2 five-fingered fingerless-gloved hands with brushed-steel wrist-mounted Armblade + two-finger shinobi seal, *Strive* off-white/navy sleeveless shinobi tunic + logical twisted dark cloth obi sash, text-free metallic shinobi headband, tattered navy scarf, volumetric white-silver painterly hair, cocky grin, sapphire eyes, violet/cyan speed-streaks inside clean margins; `crop: 368,8,464×580`),
  - `dan` (eliminated backwards right hand & invented MMA gloves: strictly 2 bare unadorned five-fingered hands with verified palm-forward right-hand anatomy firing sputtering neon-magenta/amber Gadouken + bare clenched left fist, Hong Kong Chinese bone structure, drier matte tan skin + cheek scuff, single flying chestnut ponytail, torn hot-pink woven karate gi over charcoal undershirt + knotted black belt; `crop: 256,50,456×570`),
  - `hakumen` (eliminated impossible teleporting double blade & medieval silver Viking knight: strictly ONE continuous collinear Ookami nodachi blade, authentic **flat smooth matte-white Susano'o mask with 6 horizontal glowing crimson eye slits** + 2 unclipped swept-back white crest horns, lush silver-white mane, satin-matte white ceramic-titanium & charcoal biomechanical Susano'o armor, crimson-trimmed ivory haori tabard + braided crimson sacred rope obi, cyan/crimson Magatama slash sparks; `crop: 200,6,480×600`),
  - `vega` (eliminated baked grey `2:3` guide bars, heterochromia, and penny loafer: 100% uniform uninterrupted `#000000` backdrop, **matching piercing icy sapphire-blue eyes** behind porcelain-white mask, drier-matte Iberian physique + purple snake chest tattoo, single golden Spanish braid, 5-fingered leather bracer mounting 3-blade forged-steel claw + bare hand at crimson silk sash, clean mid-thigh-up crop in purple-and-gold matador trousers, rose petals & crimson-magenta claw arcs; `crop: 298,10,456×570`).
- Staged and visually inspected across `3:4`, `4:5`, `1:1` HUD, and `5:6` plaque surfaces, applied to `game/portraits.js`, hash-locked all 4 (`status: "approved"`, `locked: true`), and updated `docs/portrait-1to1-audit-and-corrections.md` and `docs/character-portrait-creation-guide.md` §7.1. *(Rejected `ramlethal` generation during pre-ingestion QA for `#FFFFFF` white backdrop, side cape clipping, mirror symmetry, and sword skulls — `ramlethal` remains the lone open P0, queued at the head of Next Batch B.)*

## 2026-12-02 — Upgrade Final `2:3` Fighter Taokaka (`taokaka`) to `1:1` Square Scale (`assets/portraits/raw/taokaka.jpg`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Upgraded the final remaining legacy `2:3` non-benchmark portrait (`taokaka`) into **`1:1` square (`1024 × 1024` → `720 × 720` Full)** on pure `#000000` under `docs/character-portrait-creation-guide.md` & `docs/portrait-1to1-audit-and-corrections.md` — bringing **all `40 / 40` non-benchmark portraits to `1:1` square scale** alongside preserved canonical benchmark `cammy.png`:
  - `taokaka` (canonical velvety shadowed charcoal hood face `RGB 28–40` with blazing crimson-gold slit eyes & wide mischievous white-fanged smile, zero furry tabby snout/whiskers, oversized mustard-gold diamond-quilted woven canvas coat with unclipped cat-ear peaks, braided cream hood drawstrings & crimson-black sleeve stripes, twin golden-tan whipping cat tails with zero Cammy braids, strictly 2 arms & 2 stitched leather-cuff padded paw-mittens with four gleaming forged-steel curved claws each inside `3–4%` top/left/right margins, smooth sunlit-tan athletic human thighs exiting bottom margin cleanly, fiery amber/crimson claw-slash arcs & sparks, `naturalEdgeCrop: false` + verified `extraSeeds` clearing enclosed tail/flame pockets cleanly; `crop: 270,14,464×580`).
- Staged and visually inspected across `3:4`, `4:5`, `1:1` HUD, and `5:6` plaque surfaces, applied to `game/portraits.js`, hash-locked `taokaka` (`status: "approved"`, `locked: true`), and updated `docs/character-portrait-creation-guide.md` §7.1–§7.1.5 and `docs/portrait-1to1-audit-and-corrections.md`.

## 2026-12-02 — Upgrade Axl (`axl`), Platinum (`platinum`) & May (`may`) From `2:3` to `1:1` Square Scale (`assets/portraits/raw/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Upgraded 3 of the 4 remaining `2:3` non-benchmark portraits (`axl`, `platinum`, `may`) into **`1:1` square (`1024 × 1024` → `720 × 720` Full)** on pure `#000000` under `docs/character-portrait-creation-guide.md` & `docs/portrait-1to1-audit-and-corrections.md` (`39 / 40` non-benchmark portraits now at `1:1`):
  - `axl` (British adult male with drier matte skin, sapphire eyes, cocky wide grin, wind-tousled golden painterly hair, text-free geometric headband & Union-Jack tee, weathered tan leather jacket, ONE clean functional brown waist belt with zero dangling buckles, black studded fingerless gloves gripping exact 2 forged-steel kusarigama sickles joined by ONE continuous chain cleanly inside margins, `naturalEdgeCrop: false`, `extraSeeds` clearing chain loops; `crop: 276,14,456×570`), `platinum` (**§7.2 #1 de-cartooning completed**: sculpted semi-realistic European human facial bone structure with `~1.05×` emerald-teal eye ratio, dewy skin sheen, zero freckles, joyful cocky grin, lush golden painterly twin-tails + crimson silk bows, NO royal crown, matte woven sailor tunic + pleated hot-pink/cream skirt, strictly 2 arms & 2 five-fingered white-gloved hands gripping ornate antique-gold/rose-quartz Muchourin scepter, `naturalEdgeCrop: false`, `extraSeeds` clearing ribbon loops; `crop: 266,24,472×590`), and `may` (Japanese/East Asian beauty with `~1.05×` semi-realistic facial planes, warm amber eyes, joyful open-mouthed grin, wind-whipped chestnut hair, orange skull pirate cap, bright orange fleece hoodie + clean shoulder-only backpack straps removing the invented bicep strap, cuffed denim shorts, canonical black fingerless gloves hefting entire unclipped forged-iron anchor + Manila rope inside margins, turquoise ocean waves & amber sparks, `naturalEdgeCrop: false`, `extraSeeds` clearing anchor ring; `crop: 318,10,464×580`).
- Staged and visually inspected across `3:4`, `4:5`, `1:1` HUD, and `5:6` plaque surfaces, applied to `game/portraits.js`, hash-locked all 3 as `status: "approved"`, `locked: true`, and updated `docs/character-portrait-creation-guide.md` §7.1–§7.1.5 and `docs/portrait-1to1-audit-and-corrections.md`. *(Rejected `taokaka` furry tabby-cat face/legs generation during pre-ingestion QA; `taokaka` remains the lone `2:3` non-benchmark fighter queued for `1:1` upgrade.)*

## 2026-12-02 — Visual Alignment & Unified Layout of Mechanical Complexity vs. Play Difficulty on the Big Fighter Card (`game/fighter-preview.js`, `game/shell.html`)

- Redesigned the Big Fighter Card (`FighterPreview`) ratings layout to eliminate redundant 6-column header wrapping and align **Mechanical Complexity** and **Play Difficulty** horizontally line-by-line across a unified 2-column showcase matrix (`.fp-complexity-banner`) placed at the top of *Full Fighter Stats* above a symmetrical 4-column tabletop attributes strip (`Life`, `Exceed Cost`, `Hand Limit`, `Deck Size`).
- Each side-by-side rating pane now aligns its axis title & `Rank #X / 41` badge, hero tabular score (`X.X/5`), star rating, `Rules Load` / `Pilot Load` tier pill, 5-segment tactical meter, and analytical summary hook to the exact pixel, anchored by the full-width `Δ (Difficulty − Complexity)` divergence bar below and a structured 2-column portrait telemetry HUD plate (`.fp-portrait-hud`) with a dedicated `Δ` badge.

## 2026-12-01 — Critical Analysis & Separation of Fighter Mechanical Complexity vs. Play Difficulty (`fighter_rating.md`, `game/fighter-preview.js`, `game/shell.html`, `tests/exceed.test.ts`)

- Conducted a full 41-fighter audit of implemented engine hooks, card prompts, deck geometry, and tactical error margins in `fighter_rating.md`, separating **Mechanical Complexity (*Komplexita mechanik / pravidel*)** (rules machinery, extra tokens/zones, non-standard deck rules, and interactive `G.mode` yields) from **Play Difficulty (*Náročnost hraní / Pilot Difficulty*)** (spacing and resource error margins, self-bricking/hand-starvation risk, and multi-turn setup demand).
- Resolved four systematic distortions from the prior single-axis rating across a 4-quadrant divergence matrix (`Δ = Play Difficulty − Mechanical Complexity`), including Quadrant I *"Simple Rules, Punishing Execution"* fighters (`nagoriyuki` `2.5` Cplx vs `4.5` Diff, `baiken` `2.5` vs `4.5`, `tager` `2.0` vs `4.0`, `chipp` `2.5` vs `4.0`, `vega` `2.5` vs `4.0`) and Quadrant II *"Heavy Machinery, Forgiving Execution"* fighters (`platinum` `4.0` Cplx vs `2.5` Diff, `faust` `3.5` vs `2.0`, `goldlewis` `3.5` vs `2.0`, `jin` `3.0` vs `2.0`, `mbison` `3.0` vs `2.0`).
- Updated `FighterPreview` (`game/fighter-preview.js`, `game/shell.html`) to export and render both `FIGHTER_COMPLEXITY` (`Rules Load`) and `FIGHTER_DIFFICULTY` (`Pilot Load`) in the portrait stage telemetry HUD, header kicker, 6-column core stats strip, and split comparison banner with live `Δ` divergence callouts, and extended `tests/exceed.test.ts` to enforce 41/41 rank and divergence invariants.

## 2026-12-01 — Upgrade Akuma (`akuma`) & Faust (`faust`) From `2:3` to `1:1` Square Scale (`assets/portraits/raw/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Upgraded 2 of the remaining `2:3` non-benchmark portraits (`akuma`, `faust`) into **`1:1` square (`1024 × 1024` → `720 × 720` Full)** on pure `#000000` under `docs/character-portrait-creation-guide.md` & `docs/portrait-1to1-audit-and-corrections.md` (`36 / 40` non-benchmark portraits now at `1:1`):
  - `akuma` (Japanese demonic martial artist with drier matte reddish-tan skin + battle scrapes, glowing crimson eyes with catchlights, roaring battle cry, wild crimson hair + topknot, walnut prayer beads, tattered charcoal-indigo gi, knotted hemp rope belt, canonical coarse cloth/rope forearm wraps leaving bare knuckles/fingers/thumbs exposed, zero kanji/text, deep violet-crimson Satsui no Hado aura & kinetic foreground slash, `naturalEdgeCrop: false`; `crop: 272,12,456×570`) and `faust` (**fixed P0 missing-right-arm / floating-scalpel defect**: strictly 2 arms and 2 five-fingered brown leather-gloved hands gripping/slashing the giant scratched steel scalpel diagonally across his torso, crumpled fibrous kraft paper bag with glowing crimson eye-hole, stitched off-white lab coat with left-sleeve buckled leather straps, teal scrubs, brown leather belt, toxic-emerald & violet dimensional mist, `naturalEdgeCrop: false`; `crop: 284,14,448×560`).
- Staged and visually inspected across `3:4`, `4:5`, `1:1` HUD, and `5:6` plaque surfaces, applied to `game/portraits.js`, hash-locked both as `status: "approved"`, `locked: true`, and updated `docs/character-portrait-creation-guide.md` §7.1–§7.1.5 and `docs/portrait-1to1-audit-and-corrections.md`. *(Rejected `axl` white-background generation in pre-ingestion QA; `taokaka`, `platinum`, `may` hit image-model rate limit resetting in ~59m — those 4 remaining `2:3` portraits stay queued once rate limit resets.)*

## 2026-12-01 — Upgrade Anji (`anji`), Baiken (`baiken`) & Bang (`bang`) From `2:3` to `1:1` Square Scale (`assets/portraits/raw/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/*`)

- Upgraded 3 of the 9 remaining `2:3` non-benchmark portraits (`anji`, `baiken`, `bang`) into **`1:1` square (`1024 × 1024` → `720 × 720` Full)** on pure `#000000` under `docs/character-portrait-creation-guide.md` & `docs/portrait-1to1-audit-and-corrections.md`:
  - `anji` (drier matte Japanese male build, translucent amber gold-rimmed glasses, breezy cocky smirk, tousled midnight-navy painterly hair, open cobalt/white kimono + gold trim, white forearm wraps, strictly 2 visible bare 5-fingered hands holding both Zessen wave fans, turquoise wind cyclones & golden butterflies; `naturalEdgeCrop: false`, `extraSeeds` clearing enclosed loops; `crop: 286,28,448×560`), `baiken` (dewy olive female beauty + battle scars, corrected canonical **right-eye eyepatch** + blazing amber left eye, rose-pink samurai mane, sakura kimono + sarashi wraps, canonical one-armed empty right sleeve + bare 5-fingered left hand slashing katana with crimson sumi-ink arcs & petals; `naturalEdgeCrop: false`; `crop: 280,10,472×590`), and `bang` (realistic adult Japanese male bone structure eliminating anime/comic regression, drier matte tan skin + cheek X-scar, painterly crimson hair, flame headband, red scarf, crimson/gold vest + chest bandages, yellow sash, dark fingerless gloves + brass spiked gauntlets, unclipped Chou-Kugi giant nail, roaring shout & Kuji-in hand seal with Fu-Rin-Ka-Zan flames/lightning; `crop: 300,34,448×560`).
- Staged and visually inspected across `3:4`, `4:5`, `1:1` HUD, and `5:6` plaque surfaces, applied to `game/portraits.js`, hash-locked all 3 as `status: "approved"`, `locked: true`, and updated `docs/character-portrait-creation-guide.md` §7.1–§7.1.5 and `docs/portrait-1to1-audit-and-corrections.md`. *(Image model daily quota exhausted on the remaining 6 `2:3` portraits `akuma`, `axl`, `taokaka`, `platinum`, `faust`, `may` — queued once quota resets; `cammy.png` remains preserved as canonical benchmark.)*

## 2026-12-01 — Full Visual Audit of All 31 `1:1` Fighter Portraits & Anime-to-Painterly Correction Plan (`docs/portrait-1to1-audit-and-corrections.md`, `docs/character-portrait-creation-guide.md`)

- Audited all **31 `1:1` square (`1024 × 1024`)** raw portraits (15 Guilty Gear, 6 BlazBlue, 10 Street Fighter) at full resolution against `cammy.png`, canonical source material, inner visual/anatomical logic, and portrait MDs, documenting detailed fighter-by-fighter findings and recommended redraw specs in `docs/portrait-1to1-audit-and-corrections.md` (linked from `docs/character-portrait-creation-guide.md`).
- Triaged **6 P0 critical anatomy/logic defects** (`chipp` 3 arms, `dan` backwards right hand + gloves, `hakumen` teleporting 2nd blade, `ramlethal` 4 swords + military visor cap/hot-pants, `vega` baked grey guide bars + heterochromia + penny loafer, `jin` disconnected iaido draw), **10 P1 canon redesign / anime-regression fixes** (`goldlewis`, `zato1`, `nu13`, `noel`, `leo`, `ragna`, `ky`, `jacko`, `tager`, `testament`), **11 P2 moderate fixes**, and **4 P3 strong baselines**, and codified 6 anime-to-painterly style-calibration rules addressing both 2D anime regression (`ky`, `ragna`, `jin`, `nu13`, `jacko`) and heavy comic-book ink drift across Guilty Gear/BlazBlue portraits.

## 2026-12-01 — Redraw Final Legacy Fighters I-No (`ino`), Jack-O' (`jacko`), Goldlewis (`goldlewis`) & Upgrade Chun-Li (`chunli`), Sagat (`sagat`) Under 90s Arcade Kinetic Specs (`assets/portraits/raw/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/character-portrait-creation-guide.md`)

- Redrew the final 3 legacy fighters (`ino`, `jacko`, `goldlewis`) and upgraded 2 Tier 1 composed portraits (`chunli`, `sagat`) in `1:1` square (`1024 × 1024`) on pure `#000000` under the full **Painterly Skin + Bold 90s Arcade Energy** and **Original-Design Fidelity** guidelines — bringing the roster to **`41 / 41` unified portraits (`0` legacy portraits remaining)**:
  - `ino` (dewy beauty + subtle cheek graze, unclipped crimson buckled witch hat, crimson shades + visible eyes, spiked red leather jacket, bare 5-fingered hands gripping electric-blue Marlene guitar, crimson/magenta shockwaves), `jacko` (dewy beauty, glowing golden eyes, flying crimson hair + tilted white pumpkin mask, white/orange armor + black fingerless gloves with ball-chain cuffs, pumpkin servant & orange/cyan energy), `goldlewis` (drier matte weathered American build, silver pompadour + sunglasses + full white beard, olive tactical vest + logical belt, chained yellow-striped Area 51 steel coffin, emerald alien-energy arcs), `chunli` (dewy East Asian beauty + cheek graze, fierce battle roar, white silk ox-horn buns, gold-embroidered blue qipao + logical white sash, bare 5-fingered palms + spiked bracelets blasting cyan Kikoken), and `sagat` (drier matte Thai build + diagonal chest scar, ferocious roar + black eyepatch, hemp Kard Chuek wraps, logical blue/gold Muay Thai shorts, roaring molten tiger spirit).
- Cleared legacy `ino.backdrop.extraSeeds`, staged and visually verified across `3:4`, `4:5`, `1:1` HUD, and `5:6` plaque surfaces, tuned explicit `4:5` Headshot crops (`ino: 284,4,480×600`; `jacko: 236,6,496×620`; `goldlewis: 318,24,464×580`; `chunli: 304,16,456×570`; `sagat: 348,12,456×570`), applied to `game/portraits.js`, hash-locked all 5 as `status: "approved"`, `locked: true`, and updated `docs/character-portrait-creation-guide.md` §7.1–§7.1.5. *(Image model daily quota exhausted on the 6th slot `nagoriyuki`; `nagoriyuki` plus the 12 earlier-batch non-recommended refreshes remain queued.)*

## 2026-12-01 — Redraw Leo Whitefang (`leo`), Happy Chaos (`happychaos`) & Upgrade Ramlethal (`ramlethal`) Under 90s Arcade Kinetic Specs (`assets/portraits/raw/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/character-portrait-creation-guide.md`)

- Redrew legacy fighters `leo` and `happychaos`, and upgraded `ramlethal` from legacy `2:3` validation art into `1:1` square (`1024 × 1024`) on pure `#000000` under the full **Painterly Skin + Bold 90s Arcade Energy** and **Original-Design Fidelity** guidelines:
  - `leo` (100% human Caucasian European warrior king with drier matte scarred skin, wild golden hair + full beard, battle roar, olive/crimson fur-collared greatcoat + steel chestplate + red-gold epaulets + logical belt, steel-gold gauntlets over fingerless gloves gripping dual Brynhildr broadswords with molten gold arcs), `happychaos` (drier matte chiseled cerulean-blue skin, purple X chest scar, glowing golden halo inside top margin, devil horns, silver hair, crimson wire glasses + golden eyes, maniacal smirk, open tattered olive-brown trench coat, bare blue 5-fingered hand aiming Crescent Moon + cyan/amber reticle rings), and `ramlethal` (dewy dark-mocha Afro-descendant beauty + cheek graze, golden eyes, calm level glare, white clover peaked cap + flying ribbons, platinum hair, white/emerald cloak + black shorts with logical single buckle belt & thigh straps, bare 5-fingered hands with foreshortened command gesture, floating emerald greatswords & gold sparks).
- Staged, visually inspected across `3:4`, `4:5`, `1:1` HUD, and `5:6` plaque surfaces, tuned explicit `4:5` Headshot crops (`leo: 288,12,448×560`; `happychaos: 310,6,456×570`; `ramlethal: 282,10,464×580`), applied to `game/portraits.js`, hash-locked all 3 as `status: "approved"`, `locked: true`, and logged Batch 14 in `docs/character-portrait-creation-guide.md` §7.1. *(I-No hat-tip clip and Jack-O' 3-arm hallucination held back; Goldlewis timed out cleanly for retry alongside them in Batch 15.)*

## 2026-12-01 — Totally Redraw Legacy Fighters Dan (`dan`), Noel (`noel`), Hakumen (`hakumen`) & Chipp (`chipp`) Under 90s Arcade Kinetic Specs (`assets/portraits/raw/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/character-portrait-creation-guide.md`)

- Totally redrew 4 legacy non-recommended fighters (`dan`, `noel`, `hakumen`, `chipp`) in `1:1` square (`1024 × 1024`) on pure `#000000` under the full **Painterly Skin + Bold 90s Arcade Energy** and **Original-Design Fidelity** guidelines:
  - `dan` (Hong Kong Chinese bone structure, drier matte tan skin + cheek scuff, single flying chestnut ponytail, big showboating grin, torn hot-pink karate gi + logical black belt, matching worn brown fingerless MMA gloves, neon-magenta/amber Gadouken burst), `noel` (dewy European beauty + cheek graze, emerald eyes, navy NOL beret, navy uniform + gold piping + crimson tie + white cuffs + red arm ribbons, strictly 2 bare 5-fingered hands dual-wielding Bolverk revolvers with cyan/gold flashes), `hakumen` (horned forged silver-white helmet-mask + glowing crimson slit eye, streaming silver-white mane, scratched Susano'o plate armor, crimson obi sash, silver gauntlets slashing Ookami, ice-cyan/crimson Magatama arcs), and `chipp` (drier matte scarred tan build, sapphire eyes, cocky ninja smirk, spiky white hair + flying crimson headband, tattered black ninja scarf, sleeveless navy/white ninja vest + logical double buckle belt, wrapped forearms + fingerless ninja gloves + kunai, neon violet/cyan speed streaks).
- Staged, visually inspected across `3:4`, `4:5`, `1:1` HUD, and `5:6` plaque surfaces, tuned explicit `4:5` Headshot crops (`dan: 334,14,464×580`; `noel: 310,10,456×570`; `hakumen: 250,8,496×620`; `chipp: 304,12,456×570`), applied to `game/portraits.js`, hash-locked all 4 as `status: "approved"`, `locked: true`, and logged Batch 13 in `docs/character-portrait-creation-guide.md` §7.1. *(Leo & I-No held back for the next pass after catching anthropomorphic lion-face and hat-tip `y=0` clip during pre-ingestion QA.)*

## 2026-12-01 — Totally Redraw Legacy Fighters Millia (`millia`), Testament (`testament`), Ragna (`ragna`) & Jin (`jin`) Under 90s Arcade Kinetic Specs (`assets/portraits/raw/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/character-portrait-creation-guide.md`)

- Totally redrew 4 legacy non-recommended fighters (`millia`, `testament`, `ragna`, `jin`, removing superseded raw `.png` files for `millia` and `testament`) in `1:1` square (`1024 × 1024`) on pure `#000000` under the full **Painterly Skin + Bold 90s Arcade Energy** and **Original-Design Fidelity** guidelines:
  - `millia` (dewy Slavic beauty + cheek graze, zero freckles, fur ushanka with text-free metallic emblem, living golden-blonde Angra hair tendrils, tan trench coat + logical black-orange belt + orange fringed shawl, black-and-orange fingerless gloves, electric cyan hair-blade arcs & amber sparks), `testament` (dewy porcelain gothic beauty, crimson eyes, top hat, sleeveless charcoal vest + white ruffled cravat + crimson gem, logical leather belt, black fingerless gauntlets, unclipped Blood Scythe slash & scarlet-magenta energy), `ragna` (drier matte chiseled face + cheek graze, crimson/emerald heterochromatic eyes, wind-whipped spiky white hair, crimson coat + zipped vest + logical buckles, Azure Grimoire left gauntlet + gloved right hand, Blood-Scythe & dark-crimson/cyan lightning), and `jin` (drier matte aristocratic bone structure, ice-blue eyes, golden hair, royal navy/white NOL greatcoat + gold epaulets, navy leather gloves whipping Yukianesa mid-Iaido draw, crystalline ice shards & frost lightning).
- Staged, visually inspected across `3:4`, `4:5`, `1:1` HUD, and `5:6` plaque surfaces, tuned explicit `4:5` Headshot crops (`millia: 266,10,456×570`; `testament: 290,14,464×580`; `ragna: 270,10,456×570`; `jin: 292,12,448×560`), applied to `game/portraits.js`, hash-locked all 4 as `status: "approved"`, `locked: true`, and logged Batch 12 in `docs/character-portrait-creation-guide.md` §7.1. *(Dan & Noel held back for Batch 13 after catching twin-ponytail and 3-arm generation artifacts during pre-ingestion QA.)*

## 2026-12-01 — Totally Redraw Legacy Fighters C. Viper (`cviper`), Vega (`vega`), Guile (`guile`), M. Bison (`mbison`), Sol Badguy (`sol`) & Ky Kiske (`ky`) Under 90s Arcade Kinetic Specs (`assets/portraits/raw/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/character-portrait-creation-guide.md`)

- Totally redrew 6 legacy `.png` non-recommended fighters (`cviper`, `vega`, `guile`, `mbison`, `sol`, `ky`) in `1:1` square (`1024 × 1024`) on pure `#000000` under the full **Painterly Skin + Bold 90s Arcade Energy** and **Original-Design Fidelity** guidelines (clearing legacy white-matte `extraSeeds`/`protectRects` overrides and deleting the 6 superseded `.png` raw files):
  - `cviper` (dewy female beauty + subtle cheekbone graze, zero freckles, translucent crimson shades with visible eyes, single crimson braid, white blouse + flying red tie + black vest + logical belt, Thunder Knuckle gloves, cyan lightning & fiery orange flames), `vega` (drier matte Spanish build, white mask with blazing eyes, golden braid, purple snake chest tattoo, right 3-blade steel claw + bare 5-fingered left hand, crimson sash & matador pants, crimson-magenta claw arcs & rose petals), `guile` (drier matte American build + bruises, wide flat-top, flying dog tags, olive tank + flag tattoos, strictly bare 5-fingered hands + wristwatch, camo pants + logical belt, golden Sonic Boom crescents), `mbison` (drier matte warlord illuminated under visor with blazing white-violet eyes & maniacal grin, Shadaloo cap + winged skull, red tunic, steel pauldrons/bracers over black gloves, logical belt, neon-violet rim-lit cape & Psycho Power), `sol` (drier matte tanned brawler skin + bruise, spiky brown hair & ponytail, red headband with text-free geometric brass plate, white tunic + red trim + logical brown belt, fingerless brawler gloves, Outrage Mk. II slab sword & volcanic fire), and `ky` (drier matte chiseled noble face + scrape, battle shout, wind-whipped loose golden hair, off-white/royal-blue knight jacket, logical leather cross-strap & waist belt, black-and-gold knight gloves, unclipped Thunderseal sword & blue-white lightning).
- Staged, visually inspected across `3:4`, `4:5`, `1:1` HUD, and `5:6` plaque surfaces, tuned explicit `4:5` Headshot crops (`cviper: 300,12,432×540`; `vega: 292,24,440×550`; `guile: 276,14,448×560`; `mbison: 288,12,448×560`; `sol: 266,12,464×580`; `ky: 296,8,440×550`), applied to `game/portraits.js`, hash-locked all 6 as `status: "approved"`, `locked: true`, and logged Batch 11 in `docs/character-portrait-creation-guide.md` §7.1.

## 2026-12-01 — Totally Redraw Zangief (`zangief`) & Potemkin (`potemkin`) Under 90s Arcade Kinetic & Original-Design Portrait Specs (`assets/portraits/raw/zangief.jpg`, `assets/portraits/raw/potemkin.jpg`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/character-portrait-creation-guide.md`)

- Totally redrew `zangief` (`1024 × 1024`) in `1:1` square scale on pure `#000000` under the full **Painterly Skin + Bold 90s Arcade Energy** and **Original-Design Fidelity** guidelines: dynamic Dutch tilt, extreme 35mm foreshortened open bare grappling hand thrusting toward the lens alongside his coiled bare rear fist (strictly unadorned bare five-fingered hands with canonical brass-studded red leather wristbands — zero fighting gloves), earth-shaking open-mouthed battle roar, authentic Slavic bone structure, drier matte weathered skin with chest/forearm hair, crisscrossing scars + subtle combat bruises, red wrestling trunks with logical gold-buckled championship belt, and swirling crimson-orange-gold cyclone vortex with flying rock debris and foreground shockwave streaks.
- Totally redrew `potemkin` (`1024 × 1024`) in `1:1` square scale on pure `#000000` under the same specs: dynamic Dutch tilt and crashing Potemkin Buster forward surge with extreme 35mm foreshortened lead articulated brass-and-steel Piston Gauntlet fist + coiled rear gauntlet, blazing emerald eyes and fierce snarling jaw-guard beneath his spiked olive-steel Pickelhaube helmet, riveted collar limiter with flying snapped iron chain, colossal layered brass/steel shoulder pauldrons, heavy woven olive double-breasted trench coat with logical brown leather waist belt and utility pouches, drier matte bronze Zepp skin with subtle cheek/chest bruises, and explosive crimson-orange exhaust fire + electric cyan hydraulic shockwaves with foreground motion streaks.
- Staged, visually inspected, and tuned explicit `4:5` Headshot crops (`zangief: 304,14,440×550`; `potemkin: 296,10,440×550`) preserving full Mohawk and Pickelhaube spike headroom across `3:4`, `4:5`, `1:1` HUD, and `5:6` plaque surfaces; applied to `game/portraits.js`, hash-locked both as `status: "approved"`, `locked: true`, and logged Batch 10 in `docs/character-portrait-creation-guide.md` §7.1–§7.1.5.

## 2026-12-01 — Enforce Original Character Design Fidelity for Gloves & Logical Belts in Portrait Docs and Redo Giovanna (`docs/character-portrait-creation-guide.md`, `docs/cammy-vs-alt-and-ramlethal-comparison.md`, `assets/portraits/raw/giovanna.jpg`, `assets/portraits/manifest.json`, `game/portraits.js`)

- Updated `docs/character-portrait-creation-guide.md` (§1 #3, §3.4, §5.1–§5.2, §6.2 QA Gate 12, §7.1) and `docs/cammy-vs-alt-and-ramlethal-comparison.md` (Policy Directive #3, §3.3, §4.1–§4.2) to mandate strict **original canonical character design fidelity** for gloves/hand wear (neither inventing gloves onto bare-handed fighters nor stripping canonical gloves from gloved fighters), exact canonical hair colors, and **logical, functional belt, suspender, strap, and buckle construction** (no tangled spaghetti straps or floating disconnected belt ends).
- Redrew `giovanna` (`1024 × 1024`) in `1:1` square scale on pure `#000000` preserving her lively 90s arcade energy (Dutch tilt, extreme 35mm foreshortened beckoning gesture, flying black tie, roaring neon-emerald wolf Rei, hot sparks, Afro-Brazilian beauty with dewy skin sheen, subtle cheekbone bruise, zero freckles, and big flirty grin) while upgrading her hair to **vibrant fiery copper-red / bright auburn redhead**, restoring her canonical **black stitched-leather fingerless gloves** on both five-fingered hands, and constructing **logical, cleanly seated belts and suspenders** (single brass-buckled waist belt threaded through trouser loops + symmetrical black leather suspenders clipped cleanly to the waistband).
- Staged, visually inspected (`crop: 292,4,440×550`), applied to `game/portraits.js`, and hash-locked `giovanna` as `status: "approved"`, `locked: true`.

## 2026-12-01 — Completely Redraw Giovanna (`giovanna`) Under New 90s Arcade Kinetic Portrait Specs (`assets/portraits/raw/giovanna.jpg`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/character-portrait-creation-guide.md`)

- Completely redrew `giovanna` (`1024 × 1024`) in `1:1` square scale on pure `#000000` as the first pilot under the updated **Painterly Skin + Bold 90s Arcade Energy** guidelines: dynamic Dutch camera tilt, extreme 35mm foreshortened bare-hand beckoning gesture (strictly bare unadorned hands, zero fighting gloves) with her left hand gripping her weathered leather belt strap, violently wind-whipped crimson-mahogany hair, flying black necktie, taut billowing off-white button-down dress shirt, roaring spectral emerald spirit wolf Rei, hot white-core emerald impact sparks, electric emerald rim light, and a foreground emerald motion streak whipping across her hips.
- Preserved authentic Afro-Brazilian thematic ethnicity, big theatrical flirty open-lipped grin with playfully asymmetrical brows (no cloned Cammy arched-brow scowl), natural organic skin pores with slightly wet sensual skin sheen, zero freckles, and a subtle cheekbone combat bruise.
- Staged, visually inspected, and tuned explicit `4:5` Headshot crop (`292,4,440×550`) across `3:4`, `4:5`, `1:1` HUD, and `5:6` plaque surfaces; applied to `game/portraits.js`, hash-locked `giovanna` as `status: "approved"`, `locked: true`, and logged Batch 9 in `docs/character-portrait-creation-guide.md` §7.1.

## 2026-12-01 — Document Lively, Over-the-Top 90s Arcade Kinetic Portrait Guidelines & Refresh Candidates (`docs/character-portrait-creation-guide.md`, `docs/cammy-vs-alt-and-ramlethal-comparison.md`)

- Updated `docs/character-portrait-creation-guide.md` (§1, §2.3–§2.6, §3.4, §4, §5.1–§5.4, §6.2 QA Gate 13) and `docs/cammy-vs-alt-and-ramlethal-comparison.md` (Policy Directive #11, §3.3, §4.1–§4.2) to fuse our semi-realistic painterly skin/material craft with **bold, lively, over-the-top 1990s arcade fighting-game energy** tailored to each character's personality.
- Codified all five 90s arcade hallmarks — **extreme 35mm foreshortening & Dutch camera tilts**, **wind-whipped hair, flying ribbons, & billowing cloth**, **explosive sparks, kinetic motion streaks, & electric rim light**, **big theatrical expressions**, and **exaggerated heroic 90s arcade proportions & silhouettes** — while preserving thematic ethnicity, gender-specific skin finish, battle bruises, brow/hand-wear/pose variety, and `1:1` `#000000` black-matte framing.
- Added §7.1.5 (**Action-Packed 90s Arcade Refresh Candidates**) in `docs/character-portrait-creation-guide.md` flagging calmer composed unified portraits (`chunli`, `sagat`, `nagoriyuki`, `potemkin`; optional `nu13`, `zato1`, `zangief`; plus legacy `2:3` upgrade candidates `ramlethal`, `anji`, `baiken`, `platinum`) for future action-packed refreshes.

## 2026-12-01 — Redraw Chun-Li (`chunli`), Sagat (`sagat`) & Nagoriyuki (`nagoriyuki`) in `1:1` Square Scale (`assets/portraits/raw/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/character-portrait-creation-guide.md`)

- Redrew `chunli` (`1024 × 1024`, replacing legacy `chunli.png` and clearing its stale white-matte `protectRects`) in `1:1` square scale on pure `#000000`: authentic Chinese/East Asian thematic ethnicity, poised focused expression with natural gently sloped brows, beautiful female skin with organic texture, slightly wet sensual sheen, and subtle cheek/arm graze, bare unadorned hands with spiked bracelets in a 3/4 Kung Fu guard, gold-embroidered royal-blue silk qipao, white silk ox-horn buns & ribbons, and unclipped cyan Kikoken energy ribbons.
- Redrew `sagat` (`1024 × 1024`, replacing legacy `sagat.png`) in `1:1` square scale on pure `#000000`: authentic Thai/Southeast Asian thematic ethnicity, drier matte-textured male skin with deep chiseled bone/muscle structure, diagonal chest scar, subtle Muay Thai bruises/scrapes, calm imperial eye-patch composure (no cartoon V-brows or roar), weathered hemp Kard Chuek hand wraps & Pra Jiad armbands in a compact 3/4 Thai high guard, text-free blue/gold Muay Thai shorts (mirror-resilient), and unclipped molten tiger flame spirit.
- Redrew `nagoriyuki` (`1024 × 1024`) from legacy white-matte comic-inked art into `1:1` square scale on pure `#000000`: unmasked authentic Nigerian/West African vampire samurai with drier matte chiseled dark-ebony skin and subtle battle grazes, glowing golden-amber eyes, stark silver-white braided dreadlocks tied with crimson bands, calm level brows, bare hands drawing his odachi katana cleanly inside margins, layered dark-navy/crimson cyber-samurai haori & steel pauldrons, and scarlet Blood Rage wisps.
- Staged, visually inspected, and tuned explicit `4:5` Headshot crops (`chunli: 280,12,464×580`; `sagat: 316,26,448×560`; `nagoriyuki: 274,6,464×580`) across `3:4`, `4:5`, `1:1` HUD, and `5:6` plaque surfaces; applied to `game/portraits.js`, hash-locked all 3 as `status: "approved"`, `locked: true`, and updated `docs/character-portrait-creation-guide.md` §7.1 (`22 / 41`).

## 2026-12-01 — Totally Redraw Giovanna (`giovanna`) With Updated Female Skin Finish, Thematic Ethnicity, Bruise & Bare-Hand Guidelines (`assets/portraits/raw/giovanna.jpg`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/character-portrait-creation-guide.md`)

- Redrew `giovanna` (`1024 × 1024`) in `1:1` square scale on pure `#000000` applying all newly documented portrait rules: authentic Brazilian / Afro-Latina thematic ethnicity (warm caramel-bronze complexion, fuller sculpted lips, emerald almond eyes, tousled crimson-burgundy hair with side braid), beautiful female features with natural organic skin texture and slightly wet sensual skin sheen across her cheekbones, throat, collarbone, and forearms, a subtle cheekbone combat bruise, completely bare unadorned hands (removing her previous uncanonical fingerless fighting gloves) in a relaxed 3/4 side-turned flirty pose, and her glowing emerald wind-spirit wolf Rei coiled cleanly inside the outer `#000000` margins.
- Staged, visually verified, and tuned her `4:5` Headshot crop (`274,18,432×540`) across `3:4`, `4:5`, `1:1` HUD, and `5:6` plaque surfaces; applied to `game/portraits.js` and hash-locked `giovanna` as `status: "approved"`, `locked: true`.

## 2026-11-30 — Redraw Zangief & Potemkin in `1:1` Square Scale (`assets/portraits/raw/zangief.jpg`, `assets/portraits/raw/potemkin.jpg`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/character-portrait-creation-guide.md`)

- Redrew `zangief` (`1024 × 1024`) from his Batch 1 comic-inked `2:3` vertical portrait into Cammy-style semi-realistic painterly craft in `1:1` square scale on pure `#000000`: authentic Slavic/Russian facial bone structure, drier matte-textured athletic skin with chiseled muscle/bone detail, subtle combat bruises on cheekbone/brow/shoulder/knuckles alongside weathered scars, low-furrowed fierce brow (no arched V-brows), compact 3/4 fist-into-palm stance, bare unadorned five-fingered hands with gold-studded crimson wristbands, bright red trunks & championship belt, and unclipped crimson/gold cyclone ribbons inside clean outer margins.
- Redrew `potemkin` (`1024 × 1024`) from his Batch 1 comic-inked `2:3` vertical portrait into Cammy-style semi-realistic painterly craft in `1:1` square scale on pure `#000000`: authentic bronze-brown South-Asian–inspired Zepp skin with drier matte finish, stronger chiseled structure, and subtle nose/cheek combat graze beneath glowing emerald eyes, spiked olive-steel Pickelhaube helmet, heavy riveted slave-collar limiter & broken chain, fine-woven olive trench coat, brushed brass/steel gauntlets in a compact stoic 3/4 guard, and curled pale steam plumes + cyan energy arcs staying cleanly inside outer `#000000` margins.
- Staged, visually inspected, and tuned explicit `4:5` Headshot crops (`zangief: 316,36,448×560`; `potemkin: 278,12,448×560`) across `3:4`, `4:5`, `1:1` HUD, and `5:6` plaque surfaces; applied to `game/portraits.js`, hash-locked both as `status: "approved"`, `locked: true`, and updated `docs/character-portrait-creation-guide.md` §7.1 (all 5 Batch 1 beginners now upgraded to `1:1`, `19 / 41` unified).

## 2026-11-30 — Document Thematic Ethnicity Guideline (`docs/character-portrait-creation-guide.md`, `docs/cammy-vs-alt-and-ramlethal-comparison.md`)

- Updated `docs/character-portrait-creation-guide.md` (§1, §2.4, §5.1–§5.3, §6.2) and `docs/cammy-vs-alt-and-ramlethal-comparison.md` (Policy Directive #2, §3.3, §4.1–§4.2) to require **thematic ethnicity** for every fighter (authentic canonical heritage facial bone structure, features, hair texture, and skin complexion rather than homogenizing characters toward Cammy or a generic template).

## 2026-11-30 — Document Gender Skin Finish, Beauty/Structure & Battle Bruise Guidelines (`docs/character-portrait-creation-guide.md`, `docs/cammy-vs-alt-and-ramlethal-comparison.md`)

- Updated `docs/character-portrait-creation-guide.md` (§1, §2.2, §2.4, §5.1, §5.3, §6.2) and `docs/cammy-vs-alt-and-ramlethal-comparison.md` (Policy Directive #2, §3.2–§3.3, §4.1–§4.2) to specify that **female fighters** should be rendered as **beautiful** with some natural skin texture and **slightly wet sensual skin**, **male fighters** should have **drier skin** with **a bit more chiseled structure**, and **subtle battle bruises/scuffs** should be added to either gender when appropriate.

## 2026-11-30 — Document Portrait Variety Guidelines Across Brows, Arm Poses & Hand Wear (`docs/character-portrait-creation-guide.md`, `docs/cammy-vs-alt-and-ramlethal-comparison.md`)

- Updated `docs/character-portrait-creation-guide.md` (§1, §2.4, §3, §4, §5.1–§5.4, §6.2) and `docs/cammy-vs-alt-and-ramlethal-comparison.md` (Policy Directives, §3.3, §4.1–§4.2) to explicitly state that **not every character needs arched eyebrows, outstretched arms, or any type of fighting gloves**, emphasizing genuine roster variety across brow geometry, compact vs. wide arm choreography (with `1:1` reach-out wings kept optional), and bare unadorned hands vs. canon-only gloves/gauntlets/wraps.

## 2026-11-30 — Redraw ν-No. 13 (`nu13`), Zato-1 (`zato1`) & Giovanna (`giovanna`) in `1:1` Square Scale (`assets/portraits/raw/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/character-portrait-creation-guide.md`)

- Redrew `nu13` (`1024 × 1024`) from legacy white-matte comic-inked art into Cammy-style semi-realistic painterly craft on pure `#000000`: dark titanium & slate Murakumo armor with neon-magenta circuit seams, asymmetrical half-visor with glowing crimson eye and serene-unhinged smile, billowing silver-lavender hair, radial hovering blade wings, and neon magenta/cyan energy ribbons (`taperSquareEdgeEffects`), removing her 6 stale white-matte `extraSeeds`.
- Redrew `zato1` (`1024 × 1024`) from legacy white-matte art into pure `#000000` black-matte with crimson/violet chromatic rim lighting separating his zippered black leather vest, chest straps, metallic blindfold visor, and fanged horned shadow beast Eddie cleanly from `#000000`, paired with a cool 3/4 knowing smirk and long platinum hair.
- Upgraded `giovanna` (`1024 × 1024`) from her Batch 1 vertical portrait into `1:1` square scale with a 3/4 side-turned posture, playful flirty half-smile and sidelong glance, crisp off-white dress shirt & leather suspenders, and her unclipped glowing jade wind-spirit wolf Rei surging into the right wing.
- Staged, visually inspected, and tuned explicit `4:5` Headshot crops (`giovanna: 240,12,424×530`; `nu13: 276,4,424×530`; `zato1: 344,26,440×550`) across `3:4`, `4:5`, `1:1` HUD, and `5:6` plaque surfaces; applied to `game/portraits.js`, hash-locked all 3 as `status: "approved"`, `locked: true`, and updated `docs/character-portrait-creation-guide.md` §7.1 (`19 / 41`).

## 2026-11-30 — Redraw Ken & Iron Tager (`tager`) in `1:1` Square Scale (`assets/portraits/raw/ken.jpg`, `assets/portraits/raw/tager.jpg`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/character-portrait-creation-guide.md`)

- Redrew `ken` (`1024 × 1024`) from his Batch 1 vertical portrait into full **`1:1` square scale** on pure `#000000`: asymmetrical 3/4 rushdown swagger, cocky wide smirk-laugh, sleeveless torn crimson gi, clenched fist + open flame-channeling palm reaching into the left/right wings inside clean outer margins, legs-only bottom crop, and roaring 3D crimson/gold flame vortex.
- Redrew `tager` (Iron Tager, `1024 × 1024`) from legacy white-matte comic-inked art into Cammy-style semi-realistic painterly craft on pure `#000000`: crimson cybernetic musculature with metallic seam lines and bolted neck collar, booming battle roar, dark spiked steel pauldrons, riveted leather chest harness, massive dual cobalt-coil mechanical gauntlets extending into the side wings, and electric cyan/cobalt magnetic lightning arcs (`taperSquareEdgeEffects`).
- Staged and verified both fighters across `1:1` raw inner `2:3` guides, `3:4` cover (`720 × 720` Full Portrait), tuned `4:5` Headshots (`ken: 270,12,424×530`; `tager: 330,10,432×540`), `1:1` HUD squares, and `5:6` Plaques; applied to `game/portraits.js`, hash-locked both as `status: "approved"`, `locked: true`, and updated `docs/character-portrait-creation-guide.md` §7.1 (`17 / 41`).

## 2026-11-30 — Redraw Ryu in `1:1` Square Scale (First Reach-Out Wing Pilot) (`assets/portraits/raw/ryu.jpg`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/character-portrait-creation-guide.md`)

- Redrew `ryu` (`assets/portraits/raw/ryu.jpg`, `1024 × 1024`) as the first live **`1:1` square-scale** portrait under the updated Creation Guide: head and woven off-white karate gi torso centered inside the inner `2:3` band, dynamic 3/4 side-turned martial stance with clenched Hadouken fist, outstretched open hand, and whipping crimson headband reaching unclipped into the left/right wings, expressive kiai battle shout (replacing his earlier Cammy-style closed-lip glare), pure `#000000` black-matte cutout, and legs-only bottom crop.
- Staged and verified across `1:1` raw guides, distortion-free `3:4` cover (`720 × 720` Full Portrait), `4:5` Headshot (`crop: 274,10,424×530`), `1:1` HUD square, and `5:6` Plaque; applied to `game/portraits.js`, hash-locked `ryu` as `status: "approved"`, `locked: true`, and logged the `1:1` pilot in `docs/character-portrait-creation-guide.md`.

## 2026-11-30 — Adopt `1:1` Square-Scale Portrait Standard (Reach-Out Wings + Bottom-Only Leg Crop) & Pipeline/Test Support (`docs/character-portrait-creation-guide.md`, `docs/cammy-vs-alt-and-ramlethal-comparison.md`, `scripts/import-portraits.mjs`, `tests/portraits.test.ts`)

- Updated `docs/character-portrait-creation-guide.md` and `docs/cammy-vs-alt-and-ramlethal-comparison.md` to author new portraits in **`1:1` square scale (`1024 × 1024 px`)** with the head and core torso anchored inside the centered inner `2:3` vertical band (`16.7%–83.3%` X), allowing outstretched arms, weapons, capes, and energy to reach naturally slightly outside the main card frame into the left/right wings with `2–4%` outer `#000000` margins and **only legs cropped at the bottom margin**.
- Upgraded `scripts/import-portraits.mjs` with aspect-adaptive full portrait sizing (`720 × 720` for `1:1` square preserving `480 × 720` inner `2:3` density; `480 px` wide preserved for legacy `2:3`), core-band-scoped `computeAutoHeadshotCrop()` so wing arms/weapons never pull `4:5` headshots off-face, and distortion-free `3:4` cover contact-sheet previews with dashed inner `2:3` guides on `1:1` raw inputs; updated `tests/portraits.test.ts` to accept both `2:3` and `1:1` full portraits and unit-test the `1:1` geometry helpers.

## 2026-11-30 — Redraw May Portrait Inspired by Prior Art & Document 15-Fighter Redraw Log + Field Lessons (`assets/portraits/raw/may.jpg`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/character-portrait-creation-guide.md`)

- Redrew `may` (`assets/portraits/raw/may.jpg`, removing superseded `assets/portraits/raw/may.png`) taking visual inspiration from her prior portrait's iconic orange skull pirate hat, zip-up hoodie, freckles, ocean spray, and giant anchor while grounding her into Cammy's semi-realistic painterly house style on pure `#000000` black with natural `~1.05×` eye-to-face proportions, expressive joyful buccaneer grin, `~22%` eye-line, and tuned `4:5` headshot crop (`186,14,496×620`) preserving her full hat skull emblem across all 4 UI ratios; applied to `game/portraits.js` and hash-locked as `status: "approved"`, `locked: true`.
- Added Section 7 (*Redraw Progress Inventory & Field Experience*) to `docs/character-portrait-creation-guide.md` cataloging all **15 redrawn fighters** (`16/41` with `cammy`), diagnosing why `platinum` still reads slightly too cartoonish (stacked anime eye-scale priors + smooth pastel blocks/contour ink), tightening Template C to lock natural semi-realistic facial proportions, and recording key pipeline/prompting lessons (including the dual-reference trace trap).

## 2026-11-30 — Redraw 3 Most Anime/Cartoon Portraits Into Unified Painterly Style (`assets/portraits/raw/*`, `assets/portraits/manifest.json`, `game/portraits.js`, `docs/character-portrait-creation-guide.md`)

- Selected and redrew the three most stylized anime/cartoon fighters remaining in the roster — `taokaka`, `platinum`, and `faust` (`assets/portraits/raw/*.jpg`) — translating their iconic cartoon/anime silhouettes into Cammy's unified semi-realistic painterly house style with tactile real-world materials (quilted wool-canvas & steel claws, sculpted painterly face/couture pleats/silk ribbons/quartz staff, crumpled fibrous kraft paper & forged steel scalpel), pure `#000000` black-matte backdrops, expressive character-true moods, varied side-angled poses, and character-specific 3D energy.
- Ingested, cleared stale legacy `extraSeeds` on `faust`, staged and visually verified all 3 portraits across `3:4`, `4:5`, `1:1`, and `5:6` surfaces with centered `4:5` headshot crops in `assets/portraits/manifest.json`, updated `game/portraits.js`, hash-locked all 3 fighters as `status: "approved"`, `locked: true`, and added an anime/cartoon material-translation note to `docs/character-portrait-creation-guide.md`.

## 2026-11-30 — Redraw Next 5 Roster Portraits Per Updated Creation Guide (`assets/portraits/raw/*`, `assets/portraits/manifest.json`, `game/portraits.js`)

- Redrew `akuma`, `anji`, `axl`, `baiken`, and `bang` Source Art (`assets/portraits/raw/*.jpg`) using `docs/character-portrait-creation-guide.md` and `docs/cammy-vs-alt-and-ramlethal-comparison.md` (`cammy.png` semi-realistic painterly benchmark, pure `#000000` black-matte studio backdrop, expressive character-true fighting-game moods without copying Cammy's arched-eyebrow scowl, varied/side-angled body & head poses, and character-specific 3D energy).
- Ingested, staged, and visually verified all 5 portraits across `3:4`, `4:5`, `1:1`, and `5:6` surfaces (`black-matte` auto-detection with tuned `4:5` headshot crops in `assets/portraits/manifest.json`), updated `game/portraits.js`, removed superseded `akuma.png` and `axl.png` raw files, and hash-locked all 5 fighters as `status: "approved"`, `locked: true`.

## 2026-11-30 — Redraw First 5 Non-Benchmark Beginner Portraits Per Creation Guide (`assets/portraits/raw/*`, `assets/portraits/manifest.json`, `game/portraits.js`)

- Redrew `ryu`, `ken`, `zangief`, `giovanna`, and `potemkin` Source Art (`assets/portraits/raw/*.jpg`) using `docs/character-portrait-creation-guide.md` (`cammy.png` semi-realistic painterly benchmark, pure `#000000` black-matte studio backdrop, bottom-margin-only cropping, varied asymmetric thematic poses, and character-specific 3D energy), completing all 6 Recommended Beginner cards on the Fighter Select screen while preserving `cammy.png` as the canonical benchmark.
- Ingested, staged, and verified all 5 portraits across `3:4`, `4:5`, `1:1`, and `5:6` surfaces (`black-matte` auto-detection with centered `4:5` headshot crops in `assets/portraits/manifest.json`), updated `game/portraits.js`, removed superseded raw `.png` files, and hash-locked all 5 fighters as `status: "approved"`, `locked: true`.

## 2026-11-27 — Manifest-Locked Fighter Portrait Pipeline, Source Art Consolidation & Portrait QA Gate (`GLOSSARY.md`, `docs/adr/0010-*`, `docs/portrait-upload-guide.md`, `assets/portraits/*`, `scripts/import-portraits.mjs`, `tests/portraits.test.ts`)

- Repaired Pipeline-Damaged Fighter Portraits (`ken`, `ky`, `jin`, `testament`, `giovanna`, `chunli`, `mbison`, `cviper`, `ino`, `vega`, `faust`, `nu13`) via `--restore-from adc29ad~1` and per-fighter `protectRects`/`extraSeeds` overrides in `assets/portraits/manifest.json`, then locked all **41/41** fighters as `status: "approved"`, `locked: true`.
- Consolidated all 41 active **Source Art** files into `assets/portraits/raw/<key>.<ext>` (removing 3 superseded duplicates and leaving runtime standees/UI assets in `public/assets/aistudio/` untouched) and bootstrapped `assets/portraits/manifest.json` with per-fighter `status`, `locked` flag, `backdrop` controls (`mode`, `removeInteriorPockets`, `edgeDecontam`, `protectRects`, `extraSeeds`), and SHA-256 `fullHash`/`headshotHash` fields.
- Upgraded `scripts/import-portraits.mjs` with fail-closed lock enforcement (`--unlock`, `--lock`, `--ingest`, `--mark-needs-source`, `--force-stage`), per-fighter `protectRects` & backdrop toggles in `removeBackdrop()`, a `Raw | Previous | New` diff contact sheet, and a pure-Node 41-fighter `--audit` report generator.
- Added `tests/portraits.test.ts` to `npm test` enforcing 41/41 roster coverage, Source Art existence, valid JPEG headers/dimensions (`480w` Full Portraits, `480×600` Headshots), zero `NaN`/`undefined` base64 substrings, and zero hash drift on locked `approved` fighters; documented the model in `GLOSSARY.md`, `docs/adr/0010-manifest-locked-fighter-portrait-pipeline.md`, and `docs/portrait-upload-guide.md`.

## 2026-11-27 — Replace May Portrait & Headshot, Clean Enclosed White-Matte Backdrop Pockets Across All 41 Fighters & Re-Center Whole-Face Headshots (`scripts/import-portraits.mjs`, `game/portraits.js`, `docs/portrait-upload-guide.md`)

- Replaced `may` in `FIGHTER_PHOTOS` (`480×714`) and `FIGHTER_HEADSHOTS` (`480×600` `4:5`) inside `game/portraits.js` with the newly uploaded artwork (`public/assets/aistudio/image_24bae0fe.png`, `1026×1533`), stripping both the outer subtle checkerboard and enclosed interior pockets inside the anchor curve and water/flame swirls while preserving the white skull emblem, teeth, inner shirt, and hoodie drawstrings.
- Added `isFlatMatteInteriorPocket` and refined 2px distance-transform edge decontamination in `removeBackdrop()` (`scripts/import-portraits.mjs`), removing trapped `#ffffff` background islands across all 41 fighters (including between Anji's raised fan/arm and sleeve, I-No's guitar neck/arm/dress and lower lightning loop, Happy Chaos's hollow halo ring, Dan, Faust, Goldlewis, Hakumen, Jack-O, Noel, Nu-13, Platinum, Potemkin, Ramlethal, Taokaka, and Zato-1) while keeping white clothing/hair (`ryu`, `ky`, `baiken`, `faust`, `vega`, `ramlethal`, `hakumen`) intact.
- Re-calibrated all 41 `FIGHTER_HEADSHOTS` (`480×600` `4:5`) in `game/portraits.js` so the entire face (forehead/brows through full chin and neck transition) sits centered and unobstructed across all 4 UI aspect ratios (`3:4` Select Card above `.fighter-card-scrim`, `4:5` Headshot bust, `1:1` HUD square, and `5:6` Arena token), cropping tall hat tips (`may`, `ino`, `ramlethal`, `testament`) and correcting off-center weapon/limb pulls (`testament`, `anji`, `chunli`, `giovanna`, `nu13`, `vega`).

## 2026-11-26 — Data Structure Normalization Across Card Schema, Engine Lifecycle, Information Set, Match Events, UI Modes & Rust Core (`game/*`, `scripts/validate-card-schema.mjs`, `scripts/export-card-dsl.mjs`, `src/ai/layer1/roster-adapter.ts`, `native/src/lib.rs`, `GLOSSARY.md`, `docs/adr/0008-*`, `docs/adr/0009-*`)

- **Card/Boost schema & Card DSL (`ADR-0009`)**: Enforced a strict 3-bucket card schema (`top-level` / `hooks` & `critical` / `boost`) across all 317 cards and 41 fighters via `scripts/validate-card-schema.mjs`, moved Strike-time modifiers into `hooks` (fixing `axl_bomber.powBonusIfInitiating`), unified immunity/ignore flags (`stunImmune`, `movementImmune`, `ignoreArmor`), normalized `drawIfOpponentStunnedThisStrike` (`number`) and `canGoFaceUp` (predicate), replaced 9 `needs*Choice` booleans with `boost.choice: { kind }`, and fixed `normalsPool` reference detection in `scripts/export-card-dsl.mjs` (`native/generated/card-dsl.json`).
- **Engine & Player lifecycle**: Activated 1-indexed `engine.turn` via `beginTurn()`, grouped per-turn flags into `player.turnState` with `resetTurnState()`, declared previously lazy fields upfront, cloned mutable card `range` arrays, added `Engine.cancelRound()`, and replaced `player.name === 'You'` draw gating with `player.isHuman`.
- **Canonical Information Set (`ADR-0004`)**: Unified `Engine.getInformationSet()`, `Engine.buildPublicPlayer()`, `ai.js` (`publicInfoOf` and `*Keys` zone fields), `src/ai/layer1/roster-adapter.ts`, and `NativeCpuAI.decisionSnapshot()` (deep-frozen).
- **Unified Match Event stream (`ADR-0008`) & Playback**: Unified `engine.log`, FX playback (`hasPendingFx`/`shiftPendingFx`/`clearPendingFx`), and `lastStrikeInfo.events` onto `Engine.emitMatchEvent()` while preserving `lastStrikeInfo.timeline` (`ADR-0006`), added `EVENT_SCHEMAS`/`isKnownEvent()` to `game/events.js`, standardized `playerId` payloads, and fixed the `StrikePlaybackController.skip()` null-deref in `game/playback.js`.
- **UI Interaction Modes & Pure Render**: Added `INTERACTION_MODES`, `setMode()`, `isCoachExpanded()`, `consumeShakeOnRender()`, and stepper setters to `game/ui.js`, removing controller/coach state mutations from `game/render.js`.
- **Rust core alignment (`native/src/lib.rs`)**: Added `CardType`/`CardCount` metadata, `CardBelief.out_of_play` conservation for Astral Heat / `copies: 0`, overflow-safe `probability_ex_ready`, and `choose_force_payment` supporting `forbidden_ids: &[&str]` and `> 64` cards; updated `GLOSSARY.md` (`Turn`, `Match Event`, `Interaction Mode`) and added `ADR-0008` and `ADR-0009`.

## 2026-11-26 — Strike Preview Rules Parity, Range/Movement/Hit/Life-Loss Telemetry & Docs (`game/preview.js`, `game/engine.js`, `game/telegraph.js`, `game/render.js`, `game/input.js`, `game/shell.html`, `docs/strike-preview.md`, `docs/adr/0005-information-set-strike-preview.md`, `tests/strike-preview.test.ts`)

- Overhauled `SimulateStrikePreview` (`game/preview.js`) for full phase-ordered rules parity with `Engine.prototype.resolveStrikeSteps` while strictly consuming only `engine.getInformationSet('p1')`: fixed numeric `normalsRangeBonus`/`attackRangeBonus` (Axl Low, Chun-Li, Nu-13), added `rangeMaxBonusIfInitiating` / boost `rangeMaxBonus` / `dynamicRangeMaxBonus` / `sideSwapRangeInclude` / `rangeImmuneRanges` / `noHitWithoutContinuousBoost` / `selfCannotHit` / `selfMoveCap` / `opponentCannotMove` / `canceledThisTurn` / `actionStrikeThisTurn`, fixed missing `simCtx.engine` helpers (`spaceWord`, `moveChoice`, `advanceAsFarAsPossible`, `spacesBehindAwayFrom`, etc.) and deterministic `draw()` so `Cross` and `Focus` no longer report `?` damage, added `Hit:` hook simulation (opponent push/pull, wall-bounce `+POW`, heals, Advantage), ran `After:` hooks even on whiff, added Cleanup non-lethal self-damage (Nagoriyuki), fixed optional Force/Gauge branch keys, and added Critical (`[C]`) preview support (including Vega free Critical).
- Upgraded all Strike Preview UI surfaces (`game/telegraph.js`, `game/render.js`, `game/input.js`, `game/shell.html`): Arena Telegraph now highlights target hit/miss cells with overhead impact/miss badges, Eddie attack origin, opponent push/pull ghosts, arrowed Before/Push/After SVG splines, and HUD life-bar HP deltas (`→ 19 (-5)`, self heal/damage); Clash Summary Banner, Universal Inspector, and Full Card Lightbox now display effective `RNG`, distance before→after, movement summaries, expected hit or exact miss reason, projected CPU/self life loss + damage formula, and `[C]`/`[Shift]` toggles; Hand & EX range chips now use `SimulateStrikePreview` (`in range ✓`, `hits after move ✓`, `immune ✗`, `no boost ✗`, `out of range ✗`).
- Authored `docs/strike-preview.md`, updated `docs/adr/0005-information-set-strike-preview.md` and `README.md`, and added differential rules-parity & UI regression tests in `tests/strike-preview.test.ts`.

## 2026-11-26 — Normalize Full Portrait & Face-Filling Headshot Framing + Hover-Only Card Descriptions (`scripts/import-portraits.mjs`, `game/portraits.js`, `game/shell.html`, `docs/portrait-upload-guide.md`)

- Normalized zoom, headroom, and waist-up body framing across all 40 non-Ken fighters in `FIGHTER_PHOTOS` (`game/portraits.js`) using **Ken** as the benchmark (`ryu` also stripped cleanly onto the unified dark `#1c2438 → #08090e` backdrop), while preserving all 41 original unzoomed source portraits on disk.
- Zoomed all 41 `FIGHTER_HEADSHOTS` (`480×600` `4:5`) tightly onto each character's face (ignoring tall hats, hoods, and halos so faces fill almost the entire card and center cleanly in `1:1` HUD thumbnails).
- Hid `.fighter-card-blurb` descriptions and lightened `.fighter-card-scrim` at rest in `game/shell.html`, revealing full fighter descriptions on mouseover (`.fighter-card:hover`) and keyboard `:focus-visible`.
- Added `fullCrop` + `drawCropped` support and `12px`/`6px` checkerboard border sampling to `scripts/import-portraits.mjs`.

## 2026-11-26 — Replace Sagat, Guile, Millia & Sol Portraits + Headshots (41/41 Roster Coverage) (`scripts/import-portraits.mjs`, `game/portraits.js`, `tests/strike-preview.test.ts`, `docs/portrait-upload-guide.md`)

- Processed uploaded portraits (`image_b5a4cd27.png` → `sagat`, `image_26d39d3a.png` → `guile`, `image_ae197dc9.png` → `millia`, `image_7aa39be7.png` → `sol`) into `FIGHTER_PHOTOS` (`480w`) and `FIGHTER_HEADSHOTS` (`480×600` `4:5`) inside `game/portraits.js`, reaching **100% roster coverage (`41/41`)** across both full portraits and zoomed headshots with zero `NaN`/`undefined` base64 substrings.
- Enhanced `scripts/import-portraits.mjs` (`isCheckerPixel` axial + diagonal neighbor checks, enclosed interior pocket passes inside `checkerboard`, and `hasSubtleCheckerBorder` adaptive `white-matte` thresholds) so `12px` baked grey/white and subtle off-white checkerboards extract cleanly without leaving 4-way tile seam dots or trapped pockets inside flame/energy swirls.

## 2026-11-26 — Replace Testament, M. Bison & Ky Portraits + Headshots & Refine White-Matte Pocket Extraction (`scripts/import-portraits.mjs`, `game/portraits.js`, `tests/strike-preview.test.ts`, `docs/portrait-upload-guide.md`)

- Processed uploaded portraits (`image_07476102.png` → `testament`, `image_0b670002.png` → `mbison`, `image_68ecae23.png` → `ky`) into `FIGHTER_PHOTOS` (`480w`) and `FIGHTER_HEADSHOTS` (`480×600` `4:5`) inside `game/portraits.js` (`38` headshot-enabled fighters total, `3` legacy full-portrait fighters remaining: `sagat`, `sol`, `millia`), with zero `NaN`/`undefined` base64 substrings.
- Refined `removeBackdrop` (`white-matte` path in `scripts/import-portraits.mjs`) to verify subtle off-white checkerboard borders before running checkerboard pocket matching (preventing false cutouts on painterly white cloth highlights), catch dark-hair-enclosed top silhouette gaps, and preserve warm skin highlights during edge halo decontamination.

## 2026-11-25 — 60 FPS WebGL2 Deformable Standee Animation Engine, Exceed Mode Fresnel Rim-Light Auras & Engineering Post-Mortem (`game/standees.js`, `game/standee-stage.js`, `game/playback.js`, `server.ts`, `docs/standee-animation-lessons-learned.md`, `docs/standee-animation-architecture.md`, `tests/standees.test.ts`)

- Built the persistent `60 FPS` WebGL2 `4×6` deformable standee mesh stage (`#standee-stage-root` in `game/standee-stage.js` + `StandeeRigMath` in `game/standees.js`) with a 4-Knot Hermite Spine (`feet`, `pelvis`, `waist`, `head`), 2-sub-step Symplectic Euler squash-and-stretch springs, Dynamic Lunge-and-Return (`computeDynamicLungeOffset` + `computeIkReachPx` + range-stretching smear arcs), Universal 3-Clip Whiff Recovery (`computeClipEnvelope`), 3-Track concurrent layering (`Track 0/1/2`), Midpoint X-Crossover 2.5D flips, `0.40s` Startup Clash Freeze, and 3-way `Armor` / `Guard` ("Super Armor" Grit) / `Stun` defensive choreography.
- Added WebGL2 Fresnel Rim-Light silhouette illumination (`u_rimColor`, `u_rimStrength` keeping interior artwork 100% unmuddied at `u_tintAmount = 0`), persistent character-specific Exceed Mode auras (Ryu's white-and-cobalt Ki plumes, Denjin fist-to-shoulder lightning arcs, and levitating stone pebbles; Ken's crimson-and-gold dancing flames, ignited gloves, and drifting foot cinders), Dynamic Startup Flare scaling, and Boost/Overdrive orbiting sparks, with anatomical VFX sockets evaluated in deformed texture UV space (`computeDeformedMeshVertex`).
- Eliminated external runtime dependencies in `server.ts` (`node:http`) and auto-exported `native/generated/card-dsl.json` in `scripts/build-game.mjs` so cold container boots and `npm test` succeed immediately, and authored `docs/standee-animation-lessons-learned.md` documenting all 10 engineering pitfalls, lessons learned, and what to avoid next time.

## 2026-11-25 — Standee Animation Architecture & Ansatsuken `NORMALS` Choreography Spec (`docs/standee-animation-architecture.md`, `README.md`)

- Authored `docs/standee-animation-architecture.md`, adapting the dual-paradigm standee animation pipeline to **Exceed Revival**'s canonical domain (`GLOSSARY.md`), single-bundle architecture (`scripts/build-game.mjs`, `ADR-0006`, `ADR-0007`), and live standee/FX modules (`game/standees.js`, `game/render.js`, `game/playback.js`, `game/telegraph.js`, `game/shell.html`, `tests/standees.test.ts`).
- Added Section 4 (*Ansatsuken Normal Attack & Backdash Choreography*), mapping all 8 ground-truth `NORMALS` in `game/cards.js` (`Grasp`, `Cross`, `Assault`, `Dive`, `Spike`, `Sweep`, `Focus`, `Block`) to Ryu (*Disciplined Hop* / grounded karate) vs. Ken (*Flashy Backflip* / acrobatic flair) standee spine, spring, and trajectory parameters while reconciling conversational stat drift (`Sweep` `Rng 1–3, Pow 6, Spd 2, Arm 0, Grd 6`; `Cross` `After: Retreat 3` vs. `Dive` aerial cross-up).
- Resolved asset format, 9-Space flat lane + plinth perspective, and simultaneous Strike Reveal UX against the existing codebase, documenting concrete mitigations for ghosting, hip-teleportation, non-flipping backdash retreats, `#app` repaint wiping, and `reducedHitStop` accessibility.

## 2026-11-25 — Generate Matching Portraits & Zoomed Headshots for All 24 Remaining Fighters (`game/portraits.js`, `tests/strike-preview.test.ts`, `docs/portrait-upload-guide.md`)

- Generated matching comic-book arcade fighting-game portraits for all 24 fighters previously using SVG silhouettes (`ragna`, `jin`, `noel`, `taokaka`, `tager`, `nu13`, `bang`, `hakumen`, `platinum`, `testament`, `leo`, `guile`, `chipp`, `anji`, `may`, `ramlethal`, `nagoriyuki`, `baiken`, `faust`, `ino`, `jacko`, `happychaos`, `zato1`, `goldlewis`) and processed them via `scripts/import-portraits.mjs` into `FIGHTER_PHOTOS` and headroom-tuned `480×600` `FIGHTER_HEADSHOTS` with zero `NaN`/`undefined` base64 substrings.
- Achieved 100% portrait coverage across all 41 fighters in `CHARACTERS` (36 headshot-enabled + 5 legacy full-portrait fighters) and updated `tests/strike-preview.test.ts` and `docs/portrait-upload-guide.md`.

## 2026-11-25 — Fix Dan White-Matte Pockets & Add Potemkin Portrait + Headshot (`scripts/import-portraits.mjs`, `game/portraits.js`, `tests/strike-preview.test.ts`, `docs/portrait-upload-guide.md`)

- Fixed `detectBackdropMode` and `removeBackdrop` in `scripts/import-portraits.mjs` so solid white-matte inputs are not misclassified as checkerboards, enclosed `#ffffff` backdrop pockets trapped between hair/limbs/aura ribbons are removed cleanly (while protecting skin speculars, teeth, and white garments via dark-ink/soft-neutral boundary checks), and 1–2px white-matte edge halos are color-decontaminated.
- Re-extracted `dan` (eliminating all residual white backdrop spots) and generated + integrated matching-style GG Strive artwork for `potemkin` (`potemkin_portrait_1795613188272.jpg`) into `FIGHTER_PHOTOS` and `FIGHTER_HEADSHOTS` (`12` headshot-enabled fighters total).

## 2026-11-25 — Replace Cammy, Vega & Akuma Portraits, Add Dan Portrait + Zoomed Headshots (`game/portraits.js`, `game/shell.html`, `tests/strike-preview.test.ts`, `docs/portrait-upload-guide.md`)

- Processed raw uploads (`image_a0963f8a.png` → `cammy`, `image_01964528.png` → `vega`, `image_bb301da6.png` → `akuma`) and generated matching-style artwork for `dan` (`dan_hibiki_portrait_1795612409135.jpg`) via `scripts/import-portraits.mjs`, updating `FIGHTER_PHOTOS` and adding `480×600` face-centered `FIGHTER_HEADSHOTS` JPEGs.
- Generalized portrait framing labels in `game/shell.html` and updated `tests/strike-preview.test.ts` + `docs/portrait-upload-guide.md` for all 11 headshot-enabled fighters.

## 2026-11-25 — Automated Portrait Ingestion Pipeline & `game/portraits.js` Extraction (`game/portraits.js`, `game/render.js`, `scripts/build-game.mjs`, `scripts/import-portraits.mjs`, `docs/portrait-upload-guide.md`)

- Extracted `FIGHTER_PHOTOS` and `FIGHTER_HEADSHOTS` out of `game/render.js` (shrinking it from `5.47 MB` to `126 KB`) into `game/portraits.js`, bundled before `render.js` in `scripts/build-game.mjs`.
- Added `scripts/import-portraits.mjs` (`--stage --serve` / `--apply`) featuring automatic alpha/checkerboard/white-matte extraction (protecting white cloth), automated face/upper-center `480×600` (`4:5`) headshot cropping, `NaN`/`undefined`-free JPEG quality stepping, and a 4-aspect (`3:4` | `4:5` | `1:1` | `5:6`) QA contact sheet.
- Updated `docs/portrait-upload-guide.md` with the replaced-fighter inventory and AI-owned ingestion playbook so future raw portrait drops need zero user naming or framing prep.

## 2026-11-25 — Zoomed-In Fighter Headshots Option for 7 New Portraits (`game/render.js`, `game/shell.html`, `game/playback.js`, `tests/strike-preview.test.ts`)

- Added `FIGHTER_HEADSHOTS` (`game/render.js`) containing dedicated `480×600` (`4:5`) face-centered headshots cropped from the 7 newly uploaded artworks (`ryu`, `zangief`, `chunli`, `ken`, `axl`, `giovanna`, `cviper`) with checkerboard removal and zero `"NaN"`/`"undefined"` base64 payloads, leaving the other 8 photo fighters unchanged.
- Updated `fighterPhotoSrc()` / `fighterSilhouette()` (`game/render.js`) with a mode-keyed Blob URL cache (`<key>:full` vs `<key>:headshot`) so toggling applies immediately across Fighter Select cards, Opponent Select cards, HUD thumbnails, Arena Board tokens, and Fighter Info modals.
- Added persisted `headshotPortraits` setting (default `false`) in `UXSettings` (`game/playback.js`) and synchronized segmented controls on Fighter Select, Opponent Select, and the `#settings-popover` checkbox (`#set-headshots`) in `game/shell.html`, plus automated tests in `tests/strike-preview.test.ts`.

## 2026-11-25 — Replace Ryu, Zangief, Chun-Li, Ken, Axl, Giovanna & C. Viper Fighter Portraits (`game/render.js`, `game/shell.html`)

- Replaced the legacy `ryu`, `zangief`, `chunli`, `ken`, `axl`, `giovanna`, and `cviper` base64 portraits in `FIGHTER_PHOTOS` (`game/render.js`) with newly provided artwork resized to `480px` wide (JPEG quality `86`–`88`, matching existing `FIGHTER_PHOTOS` sizing), removing baked-in checkerboards via adaptive grey-grid and flatness-filtered cutout compositing onto dark radial backdrops while preserving white garments, skin/knuckle highlights, and aura lightning.
- Added `object-position: top center` to `.fighter-photo` (`game/shell.html`) so square HUD thumbnails (`.slim-hud-bar`) and life-panel portraits preserve head/hair framing consistently across all fighters.

## 2026-11-25 — Inline Fighter Innates, Adaptive Cards, Full Card Lightbox & Unified Stat Icon/Color Pills (`game/render.js`, `game/shell.html`, `game/ui.js`, `game/input.js`, `game/playback.js`, `game/telegraph.js`, `game/howtoplay.js`)

- Added responsive inline active ability strips (`.hud-innate-inline`) directly inside Fighter HUD panels (`lifeBar()`) so Normal Innates and Exceeded abilities appear in full whenever viewport space permits (automatically collapsing to the `✦ Innate`/`★ Exceed` pill on cramped screens).
- Added adaptive hand card density (`cardViewMode: 'auto' | 'full' | 'compact'` persisted in `UXSettings`), expanding cards with Strike/Critical/Boost rules text automatically on spacious viewports and providing a quick `Cards: Auto/Full/Compact` utility strip toggle plus a Settings popover selector (`#set-cardview`).
- Added a Full Playing Card Lightbox modal (`#card-lightbox-overlay` mounted outside `#app`) opened via double-tap, double-click, right-click, touch long-press fallback, Inspector `Full Card` button, or `V` key (closed via `Escape` or backdrop click) without repainting `#app`, displaying complete Strike/Boost halves, live board context, and quick-play actions.
- Unified Range (Amber Crosshair), Power (Crimson Sword), Speed (Cyan Lightning), Armor (Sky Shield), and Guard (Violet Bastion Crest) with distinct color-tinted pills and inline SVG icons (`statIconSVG`/`statPillHTML`) across hand cards, Universal Inspector, Clash Summary Banner, Arena Range Ruler, Printed-vs-Actual Strike Breakdown, Full Card Lightbox, and How to Play Command Manual.
- Added automated regression tests in `tests/strike-preview.test.ts`.

## 2026-11-24 — Mobile space optimization & Enriched Arena Stage (`game/render.js`, `game/shell.html`, `game/ui.js`, `game/telegraph.js`)

- Reclaimed dead space around the 9-space arena across mobile, tablet, and desktop by wrapping the board in an Enriched Arena Stage Frame (`.arena-board-frame`) with a live top status strip (`.arena-top-strip` / `.arena-status-bar`, seamlessly replaced by `#clash-banner-slot` via `.has-clash-banner` on card preview), larger fighter portraits/silhouettes, space indices (`1`–`9`), corner/between-fighter markers, dynamic stage spotlight (`--arena-focus-x`), and a structured bottom Range Ruler (`.arena-range-bar`).
- Rebuilt portrait mobile (`<= 1023px` portrait / `<= 559px`) into a zero-page-scroll `100dvh` tactical grid placing a unified 4-tab Tactical Dock (`Inspect | Log | Normals | Coach`) directly between the Arena Stage and a thumb-zone 4×2 Action Grid + snap-scrolling Hand Dock, powered by independent `mobilePanelTab` state in `GameController` (`game/ui.js`).
- Upgraded horizontal/landscape mobile (`>= 560px`, `max-height: 600px`) and landscape tablet layouts so the arena board flex-fills available vertical space (`max-height: 122px`) with proportionally larger fighter tokens instead of a cramped `46px` cap.
- Added automated regression coverage in `tests/strike-preview.test.ts`.

## 2026-11-23 — Fighting-game Hit Particle & Impact FX Engine (`game/playback.js`, `game/shell.html`)

- Added `HitParticleEngine` (`game/playback.js`), a Canvas + DOM hybrid fighting-game particle and impact choreography engine mounted in `#fx-overlay-root` (outside `#app` so `paint()` re-renders never interrupt active particle bursts).
- Implemented tiered fighting-game impact escalation (`guard`, `light`, `medium`, `heavy`, `critical`, `ex`, `ultra`, `stun`, `exceed`) featuring multi-point rotating anime starbursts, directional slash blades & attacker-to-defender kinetic beams, concentric shockwaves & hexagonal guard barriers, radial speed lines, procedural jagged lightning arcs, and physics-driven velocity spark streakers, embers, and tumbling polygon shards.
- Added skewed arcade floating damage & combat callout banners (`HIT!`, `SOLID HIT!`, `ARMOR CRUSH!`, `CRITICAL HIT!!`, `EX IMPACT!!`, `GUARD BREAK!!`, `ULTRA FINISH!!`, `DESTRUCTIVE FINISH!!`, `GUARD HELD!`, `STUNNED!!`, `EXCEED AWAKENED!!`), token hit-flash/knockback recoil & attacker lunge animations, HUD life-panel hit jolts, and tiered screen shake in `game/shell.html`.
- Enriched `Engine.resolveStrikeSteps` (`game/engine.js`) and `StrikePlaybackController` (`game/playback.js`) hit payloads with card type, EX/Critical flags, effective stats, and guard-break/lethal metadata; wired `HitParticleEngine` into `GameController.playFx`/`skipFx` (`game/ui.js`), `EventBus`, and the How to Play Strike Clash Lab (`game/howtoplay.js`), respecting `UXSettings.get('reducedHitStop')` and `prefers-reduced-motion`.

## 2026-11-23 — How to Play overhaul: Arcade Fighter Command Manual (`game/howtoplay.js`)

- Replaced the legacy static How to Play modal with a modular Arcade Fighter Command Manual (`game/howtoplay.js`, registered in `scripts/build-game.mjs`) featuring 5 navigable sections: `01 Fight Basics` (with an interactive 9-space Range Visualizer and Turn Command List), `02 Card Anatomy` (live Normal/Special/Ultra inspector synced to `NORMALS` and `CHARACTERS.ryu.specials`), `03 Strike Clash Lab` (interactive Speed/Range/Armor/Guard/Stun/EX/Critical/Reversal simulator), `04 Combat Icons` (filterable on-board FX and fight log legend), and `05 Glossary & FGC` (Normals Speed Ladder + live-searchable rules & FGC lexicon).
- Updated `game/shell.html` with responsive fighting-game command-manual styling (`Barlow Condensed` display italics, `Plus Jakarta Sans` prose, `JetBrains Mono` tabular stats, mobile horizontal section rail) while preserving `#howToPlayOverlay` outside `#app` for mid-match persistence.
- Updated `game/input.js` so `Escape` closes the Command Manual even when focused in the search box, `?` toggles it, `ArrowLeft`/`ArrowRight` and `1`–`5` navigate sections while open, and underlying match hotkeys are blocked.
- Added unit and DOM sandbox coverage in `tests/howtoplay.test.ts` and wired it into `npm test`.
- Added standalone Markdown documentation in `HOW_TO_PLAY.md` and linked it from `README.md`.

## 2026-11-22 — Bug fixes: native Card DSL artifact, exact Force parity, active-turn guards, and HUD layout polish

- Regenerated `native/generated/card-dsl.json` via `npm run native:export-roster` (fixing `tests/native-protocol.test.ts` `ENOENT`) and included `tests/strike-preview.test.ts` in `npm test`.
- Fixed `SimulateStrikePreview.resolveCardByKey` (`game/preview.js`) to index `CHARACTERS[k].specials` and `.normals` instead of nonexistent `.cards`, restoring Special/Ultra continuous boost resolution and Clash Summary Banner labels across all 41 fighters.
- Fixed `Engine.pickExactForceCards` parity bug when combining 1-Force cards and 2-Force Ultras, and hardened `clickBoardSpace` and `pickBoostCard` against unpayable Force/missing boost cards.
- Gated `selectActionCard`, `confirmActionCard`, drag/drop, `clickBoardSpace`, `boardHTML` movable cells, `isMainAction`, and keyboard action hotkeys (`game/input.js`) on `engine.active === humanId`; enabled `Escape` to close `#howToPlayOverlay` and `#settings-popover` on all screens.
- Fixed `StrikePlaybackController` timeline reset on re-renders (`getCurrentStepIdx`), moved `Settings`/`How to Play` into a non-overlapping top utility bar outside `#app`, made `.nm-grid` responsive to prevent mobile horizontal overflow, fixed compact button `min-height` stretching `.resource-row`/`.deck-pill`/`.precommit-bar`/Study Mode toggle, and fixed `.log-panel` emoji font fallback spacing (`sans-serif` before emoji fonts).

## 2026-11-21 — Dead code removal, hot-loop performance overhaul, `strikeState`, and `Card DSL` `beforeMove`

- Removed dead AI Studio/React/Vite/Gemini scaffold (`src/App.tsx`, `src/main.tsx`, `src/index.css`, `index.html`, `vite.config.ts`, `.env.example`, `metadata.json`, `bun.lock`) and 14 unused npm dependencies from `package.json`.
- Removed dead methods (`enforceHandSize`, `maxUsefulForce`, `runOverdriveTick`, `peekReading`, `effectiveRangeBand`, `resolveBlockForce`), dead `'seth'`/`UNFINISHED_CHARACTER_NOTES` UI gating in `game/shell.html`, 23 nonexistent `silhouettePose` strings in `game/cards.js`, and unused internal exports in `src/ai/layer1/*`.
- Optimized `game/ai.js` hot loops (O(D+R) `unseenPoolForOpponent` + partial Fisher–Yates shuffle, `Float64Array` scratch buffers in `solveMixedStrategy`, memoized `parseBeforeMoverSpec`, `_cardByKeyMap` lookups, O(1) `canPayExactForce`, `certainLethal` upper-bound fast path, `NativeCpuAI.isModernActive()` snapshot guard, and skipped dead `estimateBoostTimingValue` / legacy fallback).
- Optimized `game/render.js`, `game/ui.js`, and `game/engine.js` (lazy `Blob` URL cache for `FIGHTER_PHOTOS`, tail-scanning `buildLogEntries`, batched `applyFlip` DOM reads/writes, tracked `scheduleAITurn`/`applyPendingShake` timers, hoisted `activeBoostMods`, bounded `log`/`fxQueue`).
- Optimized `native/src/lib.rs` (zero-alloc `solve_zero_sum_cfr` inner loop, O(n × exact_force) `choose_force_payment`, overflow-safe `probability_at_least_one`) and `src/ai/layer1/probability-engine.ts` (flat `Float64Array` DP buffers, incremental `wPow`, `skipSuffix` for sampling).
- Consolidated 9 scattered `_`-prefixed per-strike flags on `player` into `player.strikeState` (`makeStrikeState`/`resetStrikeState`), and exported structured `beforeMove` metadata in `scripts/export-card-dsl.mjs` / `native/generated/card-dsl.json`.

## 2026-11-21 — Rules bug fixes, Card-Key Native Protocol, Layer 1/Rust parity & Card DSL normalization

- Fixed core rules bugs in `game/engine.js` and `game/cards.js`: per-`Engine` UID counter, unified `liveStats` stat-mod summing (fixing Anji's dropped `+2 ARM`/`+2 GRD`), `playForcedBoost` non-continuous disposal and continuous setup, EX self-pairing guard (`uid1 !== uid2`), `payUltra` empty-deck guard, immediate 0-HP KO short-circuit, `One Vision` `After:` self-boost on miss, Vega/Ryu/Sol boost flags & clauses, and Happy Chaos single-copy `hc_deus_ex_machina` handling.
- Added canonical `Engine.getInformationSet(playerId)`, included `overdrive`/`sealedCards`/`astralState` in `publicInfoOf` and `unseenPoolForOpponent`, converted `evalMatchup`/`evalMatchupDetail` to an options object (passing `eddiePositions` in `wildSwingExpectedValue`), restored `render.js` paint purity, and aligned `GLOSSARY.md`, `ADR-0004`, and Layer 2–4 docs to `0..8` Arena Space + `1..8` Range.
- Standardized `NativeCpuAI` and `src/ai/native-protocol.ts` on `cardKey` (`boost`/`burst`/`single`/`ex`), `targetSpace` (`0..8`), `NativeDecisionResponse` (`{ action, diagnostics? }`), tightened `isNativeActionLegal`, and wired `chooseStrikeAction`/`chooseDefenseAction`.
- Fixed TS Layer 1 (`src/ai/layer1/*`) Astral Heat `ultra`/`forceValue: 2`/`knownHand`, `Advance as far as possible` (`upTo: true`), `sampleDeterminization` 1-ULP float guard, and trimmed unused `ObservedAction` fields; encapsulated Rust `BeliefState` (`native/src/lib.rs`) with `Option<(u8, u8)>` range and fixed `choose_force_payment` sentinel collision; normalized `card-dsl.json` via `normalsPool`.

## 2026-11-21 — Domain modeling (GLOSSARY, ADRs) and Protocol v1 / Rust core fixes

- Implemented the **Trainer & Study Mode** UI and bridge (`NativeCpuAI.advise()`, `GameController.toggleStudyMode()`/`suggestStrike()`, and `trainerPanelHTML()` in `game/render.js`) with strict Information-Set isolation, Strike/Defense card suggestions, `NativeDiagnostics` rendering, and graceful fallback on `partial` matchups.
- Added `Enemy CPU`, `Trainer`, `Beginner Coach`, and `Study Mode` to `GLOSSARY.md` and recorded `docs/adr/0004-trainer-information-set-isolation.md` for strict Information-Set isolation and presentation tiers.
- Added `GLOSSARY.md` and `docs/adr/0001-differential-promotion-gate.md`, `0002-embedded-dependency-free-wasm.md`, and `0003-async-worker-and-sunset-lifecycle.md` establishing canonical domain terms, the Differential Promotion Gate, embedded WASM packaging, and the sunset plan for `src/ai/layer1/*` and `game/ai.js`.
- Fixed `isNativeActionLegal` in `game/ai.js` to accept arena space `0` (`0..8`), fixed `solve_zero_sum_cfr` exploitability and availability-normalized IS-PUCT in `native/src/lib.rs`, and aligned UTF-8 FNV-1a canonical trace hashing across Rust, TS, and JS.
- Expanded Protocol v1 (`src/ai/native-protocol.ts`, `game/native-ai.js`) with `seed`, `turnNumber`, `activePlayer`, `overdriveKeys`, `sealedKeys`, `eddiePos`, `knownDeckTop`/`Bottom`, and `chooseStrikeAction`/`chooseDefenseAction` hooks, and added `parity` manifest tracking to `scripts/export-card-dsl.mjs`.

## 2026-11-21 — Native CPU AI foundation and safe browser integration

- Added `native/`, a dependency-free Rust core with strict conserved `BeliefState`
  validation and exact hand/EX probability queries (Layer 1), canonical
  minimum-cost Force payments and regret-matching+ zero-sum solving (Layer 2), and
  availability-normalized PUCT selection (Layer 3). Its deterministic CLI and unit
  suite are available through `npm run native:test` / `cargo ... self-test`.
- Added the versioned public-only native protocol (`src/ai/native-protocol.ts`) and
  matching FNV-1a canonical trace hash in Rust and browser code. Added a data-only
  Card DSL exporter derived from the checked-in `game/cards.js`; generated exports
  and Rust build output remain reproducible, ignored artifacts.
- Added an opt-in **Classic JS / Modern native** CPU selector and a guarded native
  bridge. Until a protocol-compatible WASM planner has been registered and passes
  the full differential promotion gate, Modern safely delegates every decision to
  the existing JS planner. Added bundle and protocol regression coverage.
- Updated the npm dependency range for `esbuild` to satisfy Vite 8's peer contract,
  and added native build/test/export/WASM scripts.

## 2026-11-21 — Modular source split, bundler, critical rules/AI/UI fixes, tests & win-rate ratings

- **Completed full 4-layer AI architecture documentation with Layer 3 (`docs/exceed-ai-layer3-neutral-ismcts.md`) and Layer 4 + Roadmap (`docs/exceed-ai-layer4-meta-learning-roadmap.md`).** Specified Single-Observer IS-MCTS with availability-normalized PUCT, canonical min-MRV Force-spend factoring (`ForcePruner`), dual-mode Layer 2 Strike coupling, $H_{\text{neutral}}(s)$ evaluation (nonlinear life, Cycle-1 deck fatigue, EX-pair threshold, corner escape, initiative discipline), character-agnostic Set-Transformer + Pointer-Attention Boost + Auxiliary Belief Head neural architecture, 3-phase AlphaZero/PFSP League curriculum, 5-point engineering failure-mode matrix, 4-milestone execution roadmap with quantitative gates, typed PyTorch/Python blueprints, and 6 strategic/generalization test scenarios. Cross-linked all four layer specs.
- **Added Layer 2 Strike Resolver engineering specification (`docs/exceed-ai-layer2-strike-resolver.md`) and cross-linked from Layer 1.** Specified full $N \times M$ action enumeration (Singles, EX pairs, Street Fighter Criticals, Wild Swing expectations), antisymmetrized race-aware zero-sum utility $V(s')$, dual Bayesian Nash solvers (Sampled-Type Harsanyi CFR+ for $<5\text{ms}$ real-time play and Availability-Capped Water-Filling CFR+ for $<0.2\text{ms}$ IS-MCTS rollouts), Restricted Nash Response ($\lambda$) exploitative blending, type-safe strict dominance pruning, canonical Zobrist caching, typed pseudocode blueprint, and 3 numerically verified Exceed strategic unit test scenarios.
- **Added Layer 1 Exact Card Counting & Belief State Engine (`src/ai/layer1/*`), unit tests (`tests/belief-engine.test.ts`), and engineering spec (`docs/exceed-ai-layer1-belief-engine.md`).** Implemented flat-typed-array `BeliefState` with sub-microsecond zero-mutation `clone()`, strict zone-conservation invariants across all multi-season Exceed zones (`discard`, `gauge`, `boostsInPlay`, `sealed`, `overdrive`, `revealedStrike`, `outOfPlay`, `knownHand`, `excludedFromHand`, `knownDeckTop`, `knownDeckBottom`), exact unweighted Hypergeometric + Multivariate Fisher Noncentral DP marginals (`P(>=1)`, `P(==2)`, `P(EX>=2)`, `P(Top)`), modular `BayesianUpdater` for 4 pro-level neutral/strike tells, rejection-free backward-DP `sampleDeterminization()` for IS-MCTS, 41-fighter roster adapter parity, and a verified 4-turn simulation trace.
- **Lossless modularization and deterministic build pipeline.** Split the monolithic
  `exceed_poc.html` into canonical editable sources under `game/` (`cards.js`,
  `engine.js`, `ai.js`, `ui.js`, `render.js`, `shell.html`) with a Node bundler
  (`scripts/build-game.mjs`, `npm run build:game`, wired into `npm run build` and
  freshness-checked on startup in `server.ts`). Added `tsconfig.json` exclusion for
  classic browser-script modules in `game/`.
- **Fixed unconditional Exceed Revert across all 41 fighters.** `ui.js` previously
  reverted *every* Exceeded character at the end of any non-Strike turn
  (`finishNonStrikeAction`, `confirmDiscardToSeven`, `aiFinishNonStrike`), immediately
  undoing Exceed and breaking BlazBlue Overdrive. Gated non-Strike Revert strictly on
  a new data-driven `revertOnNonStrikeTurn: true` flag on `CHARACTERS.leo` via
  `maybeRevertOnNonStrikeEnd`.
- **Fixed Leo Whitefang's zero-cost Innate Exceed.** `CHARACTERS.leo.onAfterStrike`
  now checks `!player.exceeded` and calls `engine.forceExceed(player)` instead of
  `canExceed`/`doExceed`, matching his printed "Exceed at no cost" even at 0 Gauge.
- **Fixed AI unseen deck pool for all 41 fighters.** `ai.js`'s `deckKeysForCharacter`
  now mirrors `buildDeck` exactly (`char.normals || NORMALS` ×2, skips `c.isAstral`,
  honors `c.copies` including `0`, `3`, `4`) instead of scanning all shared cards
  (which mixed `NORMALS` + `GG_NORMALS` and leaked Astral / 0-copy cards). Added an
  `O(1)` `_cardByKeyMap` lookup for `cardByKey`, `boostModsFromKeys`, and
  `cardNameForKey`.
- **Aligned Street Fighter–only Critical mechanic.** Kept Critical (`1 Gauge` strike
  modifier) restricted to `CHARACTERS[key].isStreetFighter`; updated `ai.js`'s
  `criticalPayProbability` to return `0` for non-SF fighters, and aligned
  `render.js`'s `TERM_HELP.Critical` and `shell.html`'s How to Play intro/keywords
  (also fixed the `"Hits it 0"` typo in `Life`).
- **Fixed CPU character actions with `triggersStrike`, Boost Force overspending,
  range checks, cleanup hooks, and Deck-Look parity.**
  - `ui.js` `runAITurn` `'action'` branch now triggers `aiInitiateStrike()` when
    `action.resolve` returns `{ triggersStrike: true }` (fixing CPU Baiken, Faust,
    Giovanna, I-No, Jack-O).
  - `engine.js` `playBoost` `optionalForceSpend` now budgets cumulative Force value
    (preventing overspend when 2-Force Ultras are chosen); `ui.js` excludes the played
    boost and base-cost cards from optional Force picks.
  - `engine.js` `triggerCardCleanup` now executes both character-level `cardCleanupFor`
    and card-level `card.cleanup` without shadowing, and no longer writes a bogus
    `player.armor = 0` property; `resetPerTurnFlags` now clears `canceledThisTurn`.
  - Passed `engine.activeBoostMods(player)` to `isEffectivelyInRange` in AI/hint
    callers and aligned `confirmDeckLookChoice` / `aiHandleDeckLook` with `doBoost`
    and `aiInitiateStrike` (including null-guards and set-time/post-boost hooks).
  - Filtered character-invalidated strike cards (`CHARACTERS[key].invalidStrikeCard`,
    e.g. Exceeded Nagoriyuki's bricked Specials) out of `ai.js`'s
    `buildStrikeCandidates`, `buildOpponentAnswerSet`, and `quickBestStrikeValue`,
    hardened `engine.js`'s Wild Swing invalid-card retry loop, and guarded
    `ui.js`'s `doHumanStrike`/`humanDefend`/`aiInitiateStrike`/`aiChooseDefense`
    so a rejected card never triggers a false `game_over` with `winner === null`.
- **UI & iframe hygiene fixes.** Replaced `window.alert()` in character selection with
  inline notice banners (`#charSelectNotice`, `#aiCharSelectNotice`), fixed
  `discard_to_seven` to use `engine.getMaxHandSize(p.characterKey)` (9 for Goldlewis),
  fixed `deckReferenceHTML` copy badges (`×0 (starts in play)` for Deus Ex Machina,
  `×1 (Astral Heat)` for BlazBlue Astrals), fixed `actionButtons(g)` to use `g.engine`
  and show `Via Reshuffle only` / `Already Exceeded` states, removed dead `NORMAL_KEYS`
  and hardcoded Windows paths.
- **Added automated tests & completed `fighter_rating.md` Section 2.** Added
  `tests/exceed.test.ts` (`npm test`) covering all invariants and headless multi-season
  simulations, and populated `fighter_rating.md` Section 2 (`Win Rate`) from a 164-game
  Champion AI-vs-AI benchmark across all 41 fighters.

## 2026-08-17 (continued — Zato-1's Eddie, Platinum, and a mechanised card-data audit)

The three items left open by the entry below, all closed. The roster is now
complete except Seth (excluded by standing user instruction).

- **Zato-1 is playable — the Eddie token system is built.** Eddie is a third
  board entity (`player.eddiePos`, `null` = out of play), owned by a player but
  explicitly "not a character and ignored when moving", so no movement code
  touches him. New engine section: `usesEddie`/`eddieInPlay`/`placeEddie`/
  `removeEddie`/`eddiePlacementSpaces`, plus `attackSourcePos`/`attackRange` —
  the latter replaces the bare `engine.range(attacker, defender)` in the Strike's
  range check and returns Eddie's distance for a Zato-1 Special/Ultra. His
  Innate places Eddie from a Normal's After clause (new character-level
  `normalsAfterHook`, a generator — the Normals-gated sibling of
  `attackAfterHook`); his Specials/Ultras hit for Advantage and remove Eddie at
  Cleanup unless the card says otherwise (`keepsEddieOnCleanup` — "Oppose" and
  Sun Void); his eight cards are transcribed from the workbook's `Zato-1` sheet.
  New `place_eddie` Strike yield → `place_eddie_choice` UI mode, plus a
  Boost-time `needsEddieSpaceChoice` → `eddie_space_choice` mode for Invite
  Hell; the board draws Eddie and the range readout gains a second figure for
  the distance that actually decides his Specials. AI: `chooseEddieSpace` scores
  each candidate space by how much of the hand reaches the opponent from there,
  and `evalMatchupDetail` takes an optional `eddiePositions` so the CPU's card
  scoring measures his Specials from Eddie too (omitting it reproduces the old
  behaviour exactly, which is what every other caller does).
- **Platinum the Trinity is playable.** Her Innate and Exceed are both
  "Cleanup: you may reveal the top card of your deck…", which had no extension
  point. Added a character-level `onStrikeCleanup` hook (a generator, called
  after the boost sweep and the card-level Cleanup clauses, so a boost it plays
  is not immediately swept), a one-shot `_sustainOnce` flag honoured by
  `cleanupBoosts`, and `engine.putContinuousBoostIntoPlay` factored out of
  `reviveBestContinuousBoostFromDiscard` (with an opt-in `runImmediate` for
  "PLAY that boost", which Sky High Claw deliberately does not use). Both
  prompts reuse the existing generic `named_choice_effect` yield — no new UI
  mode. Her Overdrive plays the ticked card's Continuous Boost.
- **The card-data audit is now a program, not a reading exercise:
  `test_carddata.js`** (+ `xlsx_reader.js`, a dependency-free .xlsx reader that
  unzips the container with zlib). It compares every implemented character
  against their sheet — Exceed cost, card names, Special/Ultra type, Gauge cost,
  RNG/POW/SPD/ARM/GRD, the Cancel column, printed Boost Force cost — and exits
  non-zero on any structural mismatch. It found **37 findings across the roster,
  all now fixed**:
  - **Four wrong Exceed costs**: Potemkin 2→**4**, Millia 2→**3**, M. Bison
    2→**3**, Dan 3→**2**.
  - **Three boosts that were free although they print a {1} Force cost**: Vega's
    Sky High Claw, Sagat's Tiger Uppercut, Dan's Gadouken.
  - **The Cancel mechanic was silently dead for 15 fighters.** The Season 4
    batch wrote `cancelable: true` at CARD level, but the engine only ever reads
    `card.boost.cancelable` (ui.js ×4, render.js ×1) — so 50 cards across chipp,
    ky, anji, may, ramlethal, nagoriyuki, baiken, faust, giovanna, ino, jacko,
    happychaos, goldlewis (and the new zato1) could never be Canceled and showed
    no Cancelable badge. All moved into their boost objects. Separately, 22
    cards on testament, potemkin, leo, millia and axl were missing the flag
    altogether although their sheets mark them 'C'; added. (Sol's seven already
    had it in the right place.)
  - Wording is deliberately not enforced — see the file's header comment for
    why, including the trap that printed "Critical:" clauses live in each card's
    `criticalText` field, not in `text`. A pass that "restored" them into `text`
    produced duplicate lines and was reverted.
- **`test_headless.js` gained `--focus=<characterKey>` and `--games=N`** (the
  same idea as `test_ai_vs_ai.js --focus`) and now prints every UI mode the run
  actually reached — the only way to tell a "0 crashes" pass that exercised a
  new mode from one that never entered it.
- Test coverage added: Zato-1 (33 assertions in `test_guiltygear.js` — range
  from Eddie, placement legality, Hit-Advantage, the Cleanup removal and its two
  exceptions, Invite Hell's recall-before-range-check, Leap's push from the
  attack's source, and the AI's placement heuristic) and Platinum (26 in
  `test_blazblue.js`, including one full Strike through `resolveStrikeSteps` to
  prove the cleanup hook is really wired in and not merely callable).
- Verified: `test_carddata.js` PASS (1 known exception — Happy Chaos's Deus Ex
  Machina, which is not a deck card); `test_guiltygear.js` 226/226;
  `test_blazblue.js` 136/136; `test_changecards_guile.js` 19/19;
  `test_cammy_zangief_fix.js` 16/16; `test_ai_planner.js` 39/39;
  `test_onboarding.js` 90/90; `test_headless.js` 0/200 crashes (plus a focused
  `--focus=zato1 --games=40` run, 0 crashes, reaching both Eddie modes);
  `test_ai_vs_ai.js` 100/100 finished, 0 crashes. Not verified in a browser.

## 2026-08-17 (continued — fighter photos for Sagat and Ky Kiske)

- **Fighter photos for Sagat and Ky Kiske**, extending the `FIGHTER_PHOTOS`
  mechanism in `render.js`. Both source files (`sagat.png` / `ky kiske.png`)
  were already sitting in the project folder at 1024x1536, 24bpp RGB (no
  alpha). Checked both for the bottom white-strip defect documented in
  `render.js`'s `FIGHTER_PHOTOS` comment first — pixel-sampled the bottom 15
  rows of each; neither had it. Resized to the usual 480px wide (1024x1536 ->
  480x720) via .NET GDI+ (System.Drawing, high-quality bicubic) and re-encoded
  as JPEG at quality 88, same as the rest of the photographic-content batches
  — sagat.jpg 109,572 bytes, ky.jpg 129,027 bytes. Keyed by `sagat` and `ky`
  per `CHARACTERS` in `cards.js`. Verified by extracting both data URIs back
  out of the built `exceed_poc.html` and decoding them: `image/jpeg`, correct
  byte counts, and 480x720 decoded pixel dimensions for each.
- Verified: `node build.js` + `node -c bundle.js` clean; `node -c render.js`
  clean; `test_headless.js` 0/200 crashes; `test_blazblue.js` 136/136;
  `test_guiltygear.js` 226/226.

## 2026-08-17 (latest — Rulebook-correct Change Cards, Guile finished, card typing fixed)

Started as "implement the unfinished fighters"; most of it turned into correcting
mechanics that were wrong for characters already shipping. Two source documents
settled questions this project had previously recorded as undecidable: the
Exceed Comprehensive Rulebook (found on disk at `D:\stažené\Exceed_ The
Comprehensive Rulebook.txt`) and `EXdata.xlsx` itself.

- **Two stale claims in `HANDOFF.md`, corrected by checking the source.**
  (1) "`EXdata.xlsx` has no Zato-1 sheet at all, so there is no card data to
  transcribe" — the workbook has a complete `Zato-1` sheet, including the Eddie
  rules text; he is blocked only on the Eddie token system, not on data.
  (2) Guile's Innate was recorded as "genuinely ambiguous without the source
  rulebook" — the rulebook resolves it exactly (below).
- **Change Cards now follows the rulebook.** It is defined there as "spend Force
  to draw an equivalent number of cards", with Force generated by discarding —
  Normal/Special 1, **Ultra 2**, **Gauge card 1**. This engine implemented it as
  "discard N cards from HAND, draw N", duplicated in the human path and the AI
  path, so Gauge could never be spent. New `engine.performChangeCards()` is the
  single implementation, paying through the existing `payForceFromHandOrGauge`
  exactly like Move/Boost/character actions; both call sites now use it, the
  picker offers hand + Gauge, and the panel shows the projected draw live
  (spending one Ultra draws 2).
- **Guile is finished and no longer marked unfinished.** His Innate
  ("when using a Change Cards action, the first Gauge spent generates an extra
  {2}") is `CHARACTERS.guile.changeCardsForceBonus` — a flat +2 once per action,
  since the text says the FIRST Gauge card, not each one. His Exceed's "you may
  then Strike (after drawing cards)" is `mayStrikeAfterChangeCards`, offered
  through the existing `may_strike_choice` mode rather than auto-Striking. The
  AI spends a Gauge card during Change Cards only when playing a character with
  that bonus, since for everyone else Gauge and hand cards are both worth 1
  Force there and Gauge has better uses.
- **Card typing was systematically wrong for 16 characters (78 card
  definitions).** Their five signature cards were typed `'normal'` (a type that
  should only ever describe the shared blue pool), and every Gauge-cost card was
  typed `'special'`. The second half was a real gameplay bug: `payUltra` gates on
  `type !== 'ultra'`, so **Guile's Flash Explosion [4], Vega's Bloody High Claw
  [3]/Splendid Claw [3], M. Bison's Nightmare Booster [3]/Psycho Punisher [3],
  Sagat's Tiger Cannon [4], Chun-Li's Hosenka [4], Axl's One Vision [4] and
  others cost no Gauge at all to Strike with**, and were worth 1 Force instead of
  2 when spent. The first half mis-scoped every "your Normals ..." passive
  (Axl's `normalsStatMods`, Potemkin/Sol's Normals hooks) onto the character's
  own Specials. Fixed line-by-line, anchored on `owner:`, with each change
  printed for review. Season 5's three-Ultra characters and Dan's/Bang's extra
  Ultras were checked against the workbook and are legitimate (Astral Heat).
- **Three data bugs found by a card-data audit against the workbook**:
  Akuma's `exceedCost` was 3, the sheet says **2**; Guile's Flash Explosion boost
  used `sustainIfNoNormalUsed` when its printed Cleanup clause is "if you were
  **not stunned**" (wrong in both directions — new free `sustainIfNotStunned`
  flag, sibling of Vega's existing paid variant); and Chun-Li's Head Stomp
  carried an invented `range: [1,1]` although the sheet prints RNG **X**, i.e. no
  band at all. Head Stomp now has `range: null` plus a new card-level
  `rangeIncludeIfSideSwapped`, so its only way to connect is the printed
  "if you moved past the opponent" clause — which also un-defers that clause.
- **`test_headless.js` harness fix**: its `changecards_select` case picked from
  hand only, so once the pool included Gauge one game in 200 could never satisfy
  `sel.n` and hung in that mode. Caught by the suite itself.
- **`test_changecards_guile.js` (new)**: 19 assertions covering Force-based
  Change Cards, the Gauge payment path, Guile's once-per-action bonus, his
  Exceed's follow-up Strike through the real UI flow, and a roster-wide guard
  that no character card is mistyped again.
- **Verification**: `test_changecards_guile.js` 19/19; `test_headless.js` 200/200
  games 0 crashes; `test_ai_vs_ai.js` 100/100 0 crashes; `test_guiltygear.js`
  185/185; `test_blazblue.js` 110/110; `test_cammy_zangief_fix.js` 16/16;
  `test_ai_planner.js` 39/39; `test_onboarding.js` all checks pass. Not verified
  in a browser (no browser tooling available this session).
- **Still open**: Zato-1 (needs the Eddie token system — data is ready),
  Platinum the Trinity (needs a character-level Strike-cleanup hook — data is
  ready), and a full card-data audit of the remaining Street Fighter, Guilty
  Gear and BlazBlue cast, which was started and interrupted. Seth remains
  excluded per standing user instruction, re-confirmed this session.

## 2026-08-17 (Beginner onboarding: mechanics-driven, not text-driven)

Whole-session feature. Premise, from the user: the How to Play text is weak, and
onboarding should follow the game's own mechanics rather than paraphrase that
page. So nothing here adds rules prose — every new explanation is generated from
the state the engine is actually in, or from card data.

- **`engine.js` — `lastStrikeInfo`**: `resolveStrikeSteps` now records each
  exchange as structured data alongside the prose log: both sides' printed vs.
  live stats (after Criticals/Boosts/EX/face-up/character passives are folded
  in), who activates first, then ordered events — `activate` (the range check,
  recorded at activation time so the post-Before-movement distance is what gets
  shown), `damage` (effPow/effArm/effGrd/dealt, with Block's reactive Armor
  already folded in), `stun` (including the no-stun and stun-immune cases),
  `cleanup` (every disposal branch reports its destination: gauge/discard/
  sealed/deck/inplay), and `next` (who acts next, and whether Advantage caused
  it). Initialized to `null` in the constructor — never `undefined`. Nothing in
  the game logic reads it; it is a rendering feed, like `fxQueue`.
- **`ui.js`**: `GameController` takes an optional 4th `opts` arg
  (`{beginner:true}`) — every existing 3-arg call site is unaffected (HANDOFF
  §8 #12). Beginner mode gates the Critical prompt until the player has both
  dealt and taken damage (`criticalPromptUnlocked`/`noteBeginnerDamage`;
  declining is the no-op answer, so skipping the prompt cannot change game
  state), paces the strike breakdown (`beatIndex`/`revealNextBeat`/
  `revealAllBeats`), and keeps coach tips expanded. New `suggestMove()` runs
  ai.js's `chooseAction` on the human's own position at `randomness: 0` and
  turns the result into a sentence that says why — the same evaluator the CPU
  uses, so the advice cannot contradict the rules. Coach-tip persistence
  (`coachSeen`/`markCoachSeen`/`coachExpanded`/`toggleCoach`) lives here, not in
  render.js, which must stay pure; "seen" is marked when the player LEAVES a
  mode rather than on first paint, because several modes repaint repeatedly
  while the player is still deciding. localStorage access is wrapped with an
  in-memory mirror (the headless stub has none; real browsers can throw).
- **`render.js`**: `MODE_HELP` (22 modes) renders a `.coach-panel` explaining
  the decision the engine is asking for right now — keyed on `G.mode`, so it
  cannot drift from the real decision points. `TERM_HELP` is now the single
  glossary behind every tooltip (stat abbreviations, Gauge/Force cost badges,
  the Cancelable clock, the life-panel resource row), and `boldCardKeywords`
  wraps each `Before:`/`Hit:`/`After:`/`Now:`/`Cleanup:`/`Critical:` header in a
  `.term` tooltip. Board cells show their distance from the human
  (`.cell-dist`, `.band-self`); hovering a card in strike/defend lights that
  card's range band via guarded direct DOM class toggling (`highlightBand`/
  `clearBand` — deliberately NOT a re-render, which would kill both the hover
  and the FLIP animation), and each card carries an in-range/out-of-range chip.
  `strike_result` replaces "Strike resolved / Continue" with a 7-beat breakdown
  built from `lastStrikeInfo`, revealed one beat at a time in beginner mode.
- **`shell.html`**: the How to Play button and overlay moved OUT of `#app` so
  they survive `render()`'s repaint — the rules are now reachable mid-game,
  which HANDOFF §1 had flagged as a trap. Added Quick Start (Ryu vs Ken,
  Student, beginner mode), a three-line card-economy note (hit → Gauge, miss →
  discard, Force is paid by discarding cards), a "Recommended for beginners"
  roster section (ryu/ken/cammy/zangief) with the rest behind a toggle and
  unfinished fighters last, and a difficulty screen rewritten in
  player-experience language ordered easiest-first (the AI-internals paragraph
  is now a collapsed `<details>`). `startGame(difficultyKey, opts)` passes opts
  through. All new CSS lives here.
- **`test_onboarding.js` (new)**: scripted (not random) coverage of what no
  other suite touches — `lastStrikeInfo`'s recorded shape and field types, the
  coach expand/collapse rule under a no-localStorage environment, the beginner
  Critical gate, beat pacing, and `suggestMove()`. ~90 checks. Note its check
  COUNT varies run to run (it plays a real unseeded hand); only pass/fail matters.
- **Verification**: `build.js` clean; `test_onboarding.js` all checks pass;
  `test_headless.js` 200/200 games, 0 crashes (this is the suite that fails on a
  literal `undefined`/`NaN` reaching rendered HTML — the main risk in work like
  this); `test_ai_vs_ai.js` 100/100, 0 crashes; `test_guiltygear.js` 185/185;
  `test_blazblue.js` 110/110; `test_cammy_zangief_fix.js` 16/16;
  `test_ai_planner.js` 39/39; `test_ai_difficulty.js` 0 crashes, both ladder
  checks `true`. **Not verified in a real browser** — no browser automation was
  available this session, so the new CSS (coach panel, breakdown tables, band
  highlighting, Quick Start/roster layout) was checked only by rendering
  headlessly and cross-checking every emitted class against the stylesheet.
  That cross-check did catch two real defects (`.stat-compare` was styled as a
  `<table>` while render.js emits divs; `.stat-compare-label` had no rule at
  all), so treat one manual browser pass as still owed.

## 2026-08-17 (Effects iconography guide added to How to Play)

- **`shell.html`**: new third How to Play tab, "Effects iconography", next to
  "New player intro" and "Complete keyword glossary". `HOWTOPLAY_ICON_GROUPS`
  (hand-authored, same pattern as the existing `HOWTOPLAY_KEYWORDS`/
  `HOWTOPLAY_FGC_TERMS` arrays) groups the 21 fx `kind`s the FX layer actually
  emits today into "on the board during a Strike" (hit/miss/stun/move/armor/
  damage/ex — the ones tied to a board position) vs. "everywhere else — the
  fight log" (draw/discard/gauge/force/boost/etc.). Each entry's glyph is read
  live via `fxIcon(kind)` (engine.js) rather than hardcoded in shell.html, so
  the guide can't drift from `FX_ICONS` the way a hand-copied glyph could —
  only the label/description text is hand-authored. New `.htp-icon-list`/
  `.htp-icon-glyph`/`.htp-icon-note` CSS, same emoji-font fallback as the
  board badges.
- **`engine.js`**: added a comment on `FX_ICONS`'s `wildswing`/`reveal`/
  `critical` entries noting they're reserved extension points no call site
  actually tags yet (confirmed via grep across `engine.js`/`ui.js` — 21
  distinct kinds are genuinely emitted) — the guide deliberately excludes
  these three so it doesn't promise players an icon they'll never see.
- **Verification**: rebuilt via `build.js`, `node -c bundle.js` clean. Since
  `verify_howtoplay.js` doesn't exist in this project snapshot (confirmed —
  see HANDOFF.md §2's note on this), wrote a one-off Node `vm` smoke test
  instead: loaded the built `exceed_poc.html`'s four `<script>` blocks into a
  sandboxed context and called `showHowToPlayTab('icons'|'intro'|'keywords')`
  directly — all three render real HTML (icons tab: 4916 chars, contains the
  new tab label and at least one glyph entry) with zero literal `undefined`
  leaks. `test_headless.js` re-run afterward: 200/200 games, 0 crashes.

## 2026-08-17 (graphical FX layer: icons, board badges, paced playback, fluent stand movement)

Added the graphical-effects layer requested for the 9-tile board: emoji
icons for every strike/economy event, floating board badges tied to a
fighter's cell, step-by-step paced playback of a resolved exchange (a beat
per event instead of the whole thing landing at once), and fluent stand
movement via FLIP (the tokens now visibly slide between cells instead of
jump-cutting, despite `render()`'s full-innerHTML-replace design). No
Python involved — this is all browser JS/CSS at runtime; the one place
Python appears in this project (the old build snippet in HANDOFF.md §2) has
had a Node equivalent, `build.js`, for a while.

- **`engine.js`**: new `FX_ICONS`/`fxIcon()` glyph table and `this.fxQueue`
  (parallel to the existing text `this.log`). `logMsg(msg, kind, who, extra)`
  gained three optional args — when `kind` is passed it both prefixes the
  matching emoji onto the log line and pushes `{kind, who, ...extra}` onto
  `fxQueue` for board-badge/playback rendering. Existing 2-arg-or-fewer call
  sites are untouched; roughly 60 call sites across strike resolution
  (hit/miss/stun/critical/move/EX), boosts, and economy actions
  (draw/discard/Gauge/Force/Exceed/Revert/seal/heal/Overdrive/sustain/
  Advantage) now pass a kind. `ui.js`'s `log()` wrapper forwards the same
  three args.
- **`render.js`**: `boardHTML()` tokens gained `data-pid="p1"/"p2"` and a
  floating `.fx-badge` (icon + terse amount) drawn over whichever fighter's
  cell `G.currentFx` points at. The old `render()` was renamed to `paint()`
  (still the exact same full-innerHTML-replace body); a new `render()`
  dispatcher decides whether to paint immediately or hand off to
  `G.playFx()` first when `engine.fxQueue` is non-empty, and `paintWithFlip()`
  wraps every paint with FLIP (First/Last/Invert/Play): capture each
  `.token`'s screen position before the repaint, animate `translateX` back
  to zero after. Guarded via `captureFlipPositions()`'s `!document.
  querySelectorAll` check (same style as the existing `applyPendingShake`
  classList guard) so the headless test DOM stub is unaffected.
- **`ui.js`**: `GameController` gained `fxPlaying`/`currentFx`/`playFx()`/
  `skipFx()` — deliberately plain fields, not a new `G.mode`, so
  `test_headless.js`'s `Unhandled mode:` driver-coverage check (HANDOFF §5)
  doesn't need a new case. `playFx()` steps through `fxQueue` one event at a
  time (780ms hold on a `hit`, 520ms otherwise), re-rendering between each;
  under the headless DOM stub (no `querySelectorAll`) it drains the whole
  queue in one paint instead, so the 200+-game suites stay fast. New
  `scheduleAITurn(delay)` replaces all 7 `setTimeout(() => this.runAITurn(),
  N)` call sites — it waits out any in-flight `fxPlaying` before actually
  calling `runAITurn()`, so the CPU doesn't visibly start its next turn
  while the human's last exchange is still playing out on the board.
- **`shell.html`**: `.fx-badge`/`.fx-skip-btn` CSS, `.token{position:
  relative}` + `.board`/`.cell{overflow:visible}` so badges can float above
  a cell without being clipped, and an emoji-font fallback
  (`"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji"`) on both
  `.fx-badge` and `.log-panel` for glyph coverage on Windows/Chrome. A
  "Skip ⏭" button appears next to the range readout while `fxPlaying`.
- **Verification**: rebuilt via `build.js`, `node -c bundle.js` clean.
  `test_headless.js` 200/200 games, 0 crashes (the headless-drain path in
  `playFx()` kept this fast — no real `setTimeout` waits). `test_ai_vs_ai.js`
  100/100 games, 0 crashes. `test_ai_planner.js` 39/39,
  `test_guiltygear.js` 185/185, `test_blazblue.js` 110/110,
  `test_cammy_zangief_fix.js` 16/16 — none of these touch rendering, run as
  a regression check that the `logMsg` signature change didn't break any
  message-content assertion. `test_ai_difficulty.js` run for its usual
  ladder-trend check (unaffected by this change — no engine-logic edits,
  only render/UI/log-signature ones).
- **Known scope limits, left honest rather than silently claimed done**:
  board badges only carry real positional/amount data for the strike-
  resolution and movement events (`hit`/`miss`/`stun`/`move`/`ex`) — the
  ~50 economy events (draw/discard/Gauge/Force/boost/etc.) get the emoji
  prefix on their log line but no board badge, since they're not tied to a
  board position in any way that would read better than the log. Not
  every one of the ~200 individual `logMsg` call sites in `engine.js` got a
  `kind` — the ones left plain are structural (round headers, HP summaries)
  or informational text that would double up with an adjacent iconified
  line (e.g. Sickle Storm's "will Strike with X" right after its own
  discard line already got one). If a future card's flavor text needs its
  own icon, add a matching `FX_ICONS` entry and pass `kind` at that one
  call site — the plumbing doesn't need to change.

## 2026-08-17 (F-12 modelling gaps: Force pricing, dead code, two report claims retired)

Continues the teardown follow-up below. Two items picked up from that report's
ranked list turned out to be **wrong or already fixed in the source**, recorded
here so nobody re-chases them:

- **`scoreCharacterAction` was never "9 of 40 characters".** The report claimed
  31 characters fall through to `-Infinity` and so never use their character
  action. They don't have one: only **9 of the 40 entries in `CHARACTERS` have an
  `action` at all**, and they are exactly the 9 the old branch chain covered.
  `-Infinity` is correct for the rest — `render.js`'s `actionButtons()` doesn't
  draw a button for them and `ui.js` never offers it. The `planning`-object
  refactor (each action's scoring metadata declared in `cards.js`, read
  generically by `ai.js`'s `scoreCharacterAction`, with `scoreCharacterActionLegacy`
  as the fallback) is therefore an **architecture fix, not a coverage fix**.
  `_planning_inventory.txt` documents all 40 characters and the judgement calls.
  That refactor landed earlier but was never logged — this bullet is its missing
  entry.
- **"Ranges named: 0 across 100 games" is not dead code.** `chooseRangeToName`
  fires on `boost.needsRangeNameChoice`, which exists on **exactly one card in the
  game**: Zangief's Flying Power Bomb (`cards.js`). Zero firings means that card
  was never boosted in the sample, not that the path is unreachable. No fix
  needed; don't spend another session on the counter.

Actual changes:

- **The planner priced movement in cards, not Force** (F-12). `planMoveCost`
  returns one per space — which is Force — but its result was compared against,
  and subtracted from, raw hand+Gauge **card counts**. An Ultra pays 2 Force
  (`engine.js`'s `forceValueOfCard`), so a hand holding one could afford moves the
  planner ruled out, and paid for the ones it took with fewer cards than the search
  deducted. Fixed by giving `planRootState` a `forcePerCard` average (computed once
  at the root over hand+Gauge, the same resolution as `multiUse`) plus
  `planAvailableForce`/`planCardsForForce` helpers. Force is **derived from the card
  counts** rather than tracked as a second field, so the many places that adjust
  hand size cannot silently desynchronise it.
- **Paid character actions were free in the plan.** Found while fixing the above:
  `planApplyMyAction`'s `action` branch never deducted `actionForceCost`, so
  Baiken's/I-No's/Jack-O's `[1]` cost nothing in the search. Now deducted through
  the same Force→cards conversion. (`planCandidateActions` already gated
  affordability correctly; only the spend was missing.)
- **`shouldWildSwing` removed.** It ran *after* `wildSwingExpectedValue`'s
  principled comparison inside `chooseStrikeSelection`, so its
  `bestHandScore < -1.5` threshold plus flat 15% dice roll could override a
  decision that had just weighed Wild Swing properly and declined. A comment at the
  old site records why it must not come back.
- **`chooseStrikeCard` deleted** — the original Monte Carlo picker, superseded by
  `chooseStrikeSelection` (EX pairs + a solved mixed strategy), with no caller
  anywhere in the project. It was still exported and still being maintained. Its
  stale entry in `test_headless.js`'s `vm` exposer went with it.
- Verified after all four changes, on a freshly built bundle: `node build.js` +
  `node -c bundle.js` clean; `test_ai_planner.js` 39/39; `test_guiltygear.js`
  185/185; `test_blazblue.js` 110/110; `test_cammy_zangief_fix.js` 16/16;
  `test_headless.js` 0 crashes/200 games; `test_ai_vs_ai.js` 0 crashes/100 games;
  `test_ai_difficulty.js` 0 crashes across all 2100 games, **both ladder checks
  `true`** (vs-Dumb 90.7% / 90.3% / 78.7%).

**Two caveats for whoever picks this up — neither is a regression, both are
things not to over-read:**

- **The Force fix is NOT A/B measured.** `test_ai_strength.js` has no arm for the
  old card-count pricing, and per the teardown report's own closing argument
  self-play cannot settle it regardless. It is justified as a **correctness** fix
  (the planner compared Force against card counts, and an Ultra pays 2 Force),
  not as a demonstrated win-rate gain. If someone wants the measurement, the arm
  to add is one that forces `forcePerCard` to 1.
- **Champion vs Warrior read 58.3% here against 62.7% in the entry below.** At
  N=300 that gap is ~1.5 standard errors — noise, not a regression, and the
  ladder's own tolerance checks passed. Recorded because it is a *drop*: don't
  quote 62.7% as the current figure, and don't treat a 58% reading next session
  as evidence something broke. Same for `test_ai_vs_ai.js`'s out-of-strict-range
  strikes, 23.6% here vs 28.1% before — suggestive, well inside noise at n=100,
  and NOT claimed as an improvement.

## 2026-08-17 (CPU teardown findings verified, measured and closed out)

Context: a preceding session audited the CPU against expert play and produced a
12-finding teardown report (F-01…F-12, ranked, with a Tier 0–5 roadmap), then
implemented most of Tier 0–2 in `ai.js` — and ended without running a single
test, taking a single measurement, or writing a changelog entry. This session
verified that work, measured it against the report's own KPIs, and finished the
two Tier 0 items still open. **The headline is a negative result: the fix the
report predicted would be "the largest single jump" measurably isn't one.**

- **Verified the previously-unverified work** (all green, on a freshly built
  bundle): `test_ai_planner.js` 39/39; `test_guiltygear.js` 185/185;
  `test_blazblue.js` 110/110; `test_cammy_zangief_fix.js` 16/16;
  `test_headless.js` 0/200 crashes; `test_ai_vs_ai.js` 0/100 crashes;
  `test_ai_difficulty.js` 0 crashes, both ladder checks `true`.
  Which findings had actually landed, confirmed by reading the source rather
  than trusting the report: F-01 (Gauge priced via `GAUGE_POINT_VALUE`, plus an
  Exceed reserve in `ui.js`'s `aiDecideCritical` mirroring `aiShouldCancel`),
  F-03, F-04 (`buildBoostCandidates` — the planner now picks the card too),
  F-05 (`solveMixedStrategy`, regret matching, wired at `ai.js`'s
  `chooseStrikeSelection`), F-06 (`evalMatchupDetail` returning a real damage
  record), F-07 (`certainLethal`), F-09 (`EX_DISCARD_COST`), most of F-10, and
  the first step of F-11 (observation-weighted opponent sampling).
- **Re-measured the report's KPIs** over 100 instrumented games. F-03 is
  confirmed fixed with exactly the predicted signature: **Prepare 0 → 254
  actions**, the discounting asymmetry gone. F-04 moved its markers too (Focus
  Readings 11 → 18, Block names 9 → 11).
- **But Tier 1's stated KPI did not move.** Exceed was legal at 731 decisions
  and taken 106 times (**14.5%**, against a 15.9% baseline); average Gauge at
  decision time 1.77, against 1.73. Roughly half of all players still never
  reach their Exceeded half. Pricing Gauge did not change the behaviour the
  report said it would.
- **Diagnosed as arithmetic in `planEvaluate`, then A/B'd — and the obvious fix
  is not an improvement.** Exceeding pays `gauge` × exceedCost (0.35 × 2) plus
  the `canExceed` threshold bonus (1.0) and spends the turn (handing the
  opponent `oppTempo`, 0.5) to gain `exceeded` (2.5): net ≈ +0.3, which loses to
  almost any real Strike. Raising `w.exceeded` was measured with
  `test_ai_strength.js` at 100 paired seeds (200 games) per arm:
  **4.0 → 49.0% [43.6%, 54.4%]; 5.5 → 48.0% [42.6%, 53.4%]** — both intervals
  straddle 50/50 and both trend slightly negative. **Not adopted; the weight is
  unchanged.** The two configs are kept in `test_ai_strength.js` as
  `exceedhungry`/`exceedhungry2` so the next session re-runs rather than
  re-guesses. Standing caveat, which is the report's own closing point: this is
  self-play, so it cannot detect a blind spot both sides share.
- **F-08 fixed (real bug, rules-level).** `resolveAIStrikeRequest`'s
  `block_force` spend was `ceil((POW − ARM − GRD) / 2)`. Guard does **not**
  reduce damage — `engine.js` computes `dealt` from Armor alone and uses
  `effGrd` only to gate the Stun — so that expression is the *stun-avoiding*
  spend, always the smaller of the two, and it was being used as the
  damage-preventing one. With any Guard at all the AI under-spent Force and ate
  damage it could have prevented. Now both objectives are computed separately
  (`toZeroDamage`, `toAvoidStun`), the larger is taken, and a 2-Force hand
  reserve applies to everything above the stun-avoiding amount. Measured effect:
  Block-force spends 53 → 62 per 100 games. (The engine half of F-08 —
  `forceValueOfCard` instead of flat 1-per-card, cheapest-first selection, and a
  `uids` picker — was already fixed in the preceding session.)
- **F-02 closed as a deliberate decision, not a deletion.** The ~90 lines of
  one-turn heuristic under the planner stay, because `test_ai_strength.js`'s
  `legacy` config flips `PLAN_CONFIG.enabled` off to play the planner against
  them — deleting the dead code would delete the only evidence the planner earns
  its cost. They now carry an unmissable `DO NOT TUNE ANYTHING BELOW THIS LINE`
  banner recording that `planThreeTurns` returned a plan 400/400 times, listing
  exactly which tuned-looking knobs are unreachable, and pointing future work at
  `PLAN_CONFIG`/`planEvaluate` instead.
- Ladder is also visibly sharper than the historical figures: Champion beats
  Warrior **62.7%** head-to-head (this gap used to disappear into noise near
  50/50 — see `HANDOFF.md` §9's "difficulty ladder noise" pitfall), Champion vs
  Student 74.7%, vs-Dumb trend 93.3% / 90% / 77.3%.
- Verification after the two fixes: `node build.js` + `node -c bundle.js` clean;
  all four assertion suites green as above; `test_headless.js` 0/200;
  `test_ai_vs_ai.js` 0/100; `test_ai_difficulty.js` both checks `true`;
  `test_ai_strength.js` self-mirror exactly 50.0% (harness sound) and
  `--baseline` current-vs-weak 83.3% [77.3%, 89.3%].
- Still open from the report: F-11 beyond its first step (a weighted particle
  filter with resampling), F-12's minor modelling gaps (crossing invisible to
  `evalMatchup`, Move cost counted in spaces not Force, inert `shouldWildSwing`,
  dead `chooseStrikeCard`, `scoreCharacterAction` covering 9 of ~40 characters),
  and Tiers 4–5 (ISMCTS over a snapshot-able engine; automated weight tuning).

## 2026-08-17 (later still — three-turn AI lookahead)

- **The CPU now plans three turns ahead** (my turn → the opponent's answer → my turn)
  instead of scoring only the current one. New `PLAN_CONFIG`/`planThreeTurns` section in
  `ai.js`; `chooseAction` calls it at its decision point and returns the first action of
  the best line. The existing one-turn heuristic was NOT rewritten — it still runs
  underneath as the fallback, and `chooseAction({..., usePlanner: false})` selects it.
- Design: every Monte Carlo sample is drawn ONCE per decision into two memoized tables
  (my best exchange at a distance; the mirror from the opponent's side), and the search
  is pure arithmetic over them — so depth costs lookups, not nested sampling. That is
  the direct answer to `HANDOFF.md` §6's long-standing argument against building this;
  that bullet is now updated rather than just deleted.
- The evaluation prices Range, Gauge efficiency, hand size vs the character's hand
  limit, continuous Boosts, Exceed Mode, Advantage, deck-out risk, multi-use cards and
  Strike setup — all in the same net-damage units, so they trade against each other
  honestly.
- **Three bugs found by measuring rather than by reading**, each worth real win rate:
  - the opponent's turn was scored with MY defensive value, which is positive when I
    defend well — so "stand where they can hit me" read as a bonus. Now priced as minus
    what the turn is worth to THEM, clamped so it can never be positive. 47% → 55%.
  - damage was counted twice on two different scales (as an immediate gain AND through
    life at the leaf), which collapsed the planner into a greedy striker — 57% of all
    turns were Strikes. Damage is now priced once, via the `life` weight.
  - Striking was free: the exchange table always reports the root hand's best attack, so
    a plan that Struck twice was credited with its best card twice (`usedAttacks` decay).
- Tuning attempts that measured WORSE and were reverted: 8 opponent-hand samples
  (55% vs 56% and slower), 2 opponent responses per sample instead of 3 (51.3%),
  crediting a Boost's `estimateBoostTimingValue` on top of its modelled grants (bought
  Boosts on a third of all turns).
- Two small supporting changes: `test_ai_vs_ai.js` gained a `--plan-ab[=N]` batch
  (planner vs legacy, seats alternated) alongside its existing `--focus` mode, and
  Baiken's/I-No's/Giovanna's character actions declare `alwaysStrikes`/`planCloses` in
  `cards.js` so the planner can model them without calling a `resolve()` that mutates
  real game state.
- New `test_ai_planner.js` — 39 assertions covering the invariants above plus a 25ms
  per-decision time budget (39 passed, 0 failed).
- **Measured**: `node test_ai_vs_ai.js --plan-ab=600` → planner 56% / legacy 44%,
  average life remaining 6.4 vs 4.3. Aggregate play quality also improved:
  out-of-strict-range Strikes 33.1% → 28.1%, average game length 22.3 → 32.2 turns
  (both sides play more patiently). Cost: `test_headless.js` 38s → 55s,
  `test_ai_difficulty.js` 201s → ~500s — the AI thinks harder on every turn, and both
  suites are AI-turn-bound.
- Verified: `node build.js` + `node -c bundle.js` clean; `test_ai_planner.js` 39/39;
  `test_guiltygear.js` 185/185; `test_blazblue.js` 110/110;
  `test_cammy_zangief_fix.js` 16/16; `test_headless.js` 0/200 crashes;
  `test_ai_vs_ai.js` 0/100 crashes; `test_ai_difficulty.js` 0 crashes, both ladder
  checks still `true` (Champion 86.7% ≥ Warrior 84.3% ≥ Student 73%).

## 2026-08-17 (later — Season 4 finished)

- **Every remaining Guilty Gear Strive fighter finished and made selectable**:
  chipp, ky, anji, may, ramlethal, nagoriyuki, baiken, faust, giovanna, ino,
  jacko, happychaos, goldlewis. Card data transcribed from `EXdata.xlsx` and
  Innate/Exceed/character actions wired for each — the same pass the BlazBlue
  fighters got. `zato1` is the only GG fighter still flagged unfinished (Eddie
  token system, and the workbook has no Zato-1 sheet at all).
- **The pre-existing card data for chipp/ky/anji/may/ramlethal was invented, not
  transcribed** — wrong card names, wrong stats, wrong printed text, and wrong
  Exceed costs for chipp/giovanna/ino — written in an earlier session that did
  not have the workbook. Replaced wholesale from the source sheets. See
  `HANDOFF.md` §4's Season 4 paragraph.
- **Two real bugs in older code, both invisible to the crash-counting suites**:
  `buildDeck`'s `c.copies || 2` turned a deliberate `copies: 0` back into 2, and
  `triggerOnCancelHooks` had no fallback from `onCancelExceed` to `onCancel` —
  which meant **Chipp's and Ky's Exceeds had never done anything**. Both fixed.
- New generic extension points rather than character branches (full list in
  `HANDOFF.md` §4b): per-card `liveStatMods` (one hook covering every
  conditional stat clause the GG cast needed), `dynamicRangeMaxBonus`,
  `hitImmuneToFasterAttacks`, `sealAfterUse`, `neverLeavesPlay`; per-character
  `invalidStrikeCard`, `cardCleanupFor`, `onReshuffle`, `canExceedAction` +
  `engine.forceExceed`, and `canGoFaceUp` as a per-card predicate.
  `player.revertPending` is now actually consumed, at the end of a Strike.
- Also removed the last `characterKey === '...'` branch left in `engine.js`
  (Nagoriyuki's Special invalidation), per §4b's own standing rule.
- New `test_guiltygear.js` — 185 assertions pinning every GG fighter's
  Innate/Exceed/action and the new primitives (185 passed, 0 failed).
- Verified: `node build.js` + `node -c bundle.js` clean; `test_guiltygear.js`
  185/185; `test_blazblue.js` 110/110; `test_cammy_zangief_fix.js` 16/16;
  `test_headless.js` 0/200 crashes; `test_ai_vs_ai.js` 0/100 crashes plus
  focused `nagoriyuki:goldlewis`, `happychaos:faust`, `baiken:ino`,
  `jacko:giovanna`, `chipp:ky` and `anji:may` runs at 0/60 crashes each;
  `test_ai_difficulty.js` 0 crashes, both ladder checks `true`.

## 2026-08-17

- **Four more BlazBlue fighters promoted to fully playable**: Iron Tager,
  ν-No. 13, Bang Shishigami, Hakumen. Their card data and most of the
  engine-side primitives were already transcribed/built by the Season 5 pass
  but had no `CHARACTERS` entry, so they were not selectable. This session
  wired the Innate/Exceed/Overdrive for each and fixed the gaps that only
  became reachable once they were:
  - `engine.spendGaugeIfAble(player, n)` — **did not exist**, yet four of
    Hakumen's cards already called it ("You must spend [1] if able"). Crashed
    4/200 games in `test_headless.js` the moment he became selectable. Same
    invented-API failure mode `HANDOFF.md` §7 documents for
    `doCharacterAction`/`pullToward` — worth grepping card data for engine
    methods that don't exist before promoting any future character.
  - `applySetTimeOption`'s Force branch called `pickExactForceCards(player,
    pool, cost)` — that method takes `(player, cost)`. Silently made every
    Force-cost set-time option unpayable; Nu-13's Innate is the first one, so
    nothing had exercised it before. The CPU's own accept heuristic in
    `ui.js` had the matching bug (it checked the Gauge count for a Force
    cost), fixed to check whichever resource the option actually costs.
  - `pushToward`/`pullTowardWithoutPassing` implement a Pull as an *advance of
    the target*, so they were running the target's own self-movement
    restrictions — Iron Tager's cap and Jin's/Nu-13's "the opponent cannot
    move" — against being Pulled, which both cards' text (and
    `cappedSelfMove`'s own comment) says must not happen. `advanceSelf` takes
    a `forced` flag now; both Pull helpers pass it.
  - Two flags the Season 5 card data declared but nothing read:
    `spdPerGaugeCard` (Spark Bolt's "+1 SPD per card in Gauge", now computed
    in `liveStats`) and the `movementImmuneGrant` boost flag ("You cannot be
    Pushed or Pulled", now checked by a shared `isPushPullImmune`).
  - New `engine.shuffleDiscardIntoDeck(player)`, split out of
    `manualReshuffle` for Hakumen's Exceed — same shuffle, but it must not
    consume the once-per-game Reshuffle use or fire the Astral Heat trigger.
- **Platinum the Trinity deliberately left unwired** despite her card data
  being complete — her Innate/Exceed both hang off a Cleanup step that has no
  character-level hook, and would have to call `playBoost` from inside cleanup
  (Force cost + `triggersStrike` follow-up). Documented in `HANDOFF.md` §4
  rather than half-implemented.
- `test_blazblue.js` extended from 48 to 110 assertions covering all four new
  fighters (48 → 110, 0 failed); its shared-mechanics loop now runs over all
  eight implemented Season 5 fighters.
- **Fighter photos for Chun-Li, M. Bison, Millia and Giovanna** — 13 of the
  roster now have one. Applied the lessons in `render.js`'s `FIGHTER_PHOTOS`
  comment up front instead of rediscovering them: all four source files
  checked for the bottom white-strip defect first (none had it); JPEG at
  quality 88 rather than PNG (the earlier PNG batch was a one-off user request
  and costs ~5-10x the bytes for photographic content); three resized to the
  usual 480px wide, while `mbison2.jpg` arrived at 452px wide and was embedded
  untouched — upscaling would invent pixels and a JPEG→JPEG re-encode would
  only add generation loss. Verified by extracting all 13 data URIs back out
  of the built `exceed_poc.html` and decoding them: correct format and
  expected pixel dimensions for each.
- Verified: `node build.js` + `node -c bundle.js` clean; `test_blazblue.js`
  110/110; `test_cammy_zangief_fix.js` 16/16; `test_headless.js` 0/200
  crashes (was 4/200 before the `spendGaugeIfAble` fix); `test_ai_vs_ai.js`
  0/100 crashes plus focused `tager:hakumen` and `nu13:bang` runs at 0/60
  crashes each; `test_ai_difficulty.js` 0 crashes, both ladder checks `true`.

## 2026-08-16 (continued — real-browser playtest)

- **First full real-Chrome playtest of the built `exceed_poc.html`** (Playwright
  driving installed Chrome, no browser download; harness lived in a scratch
  directory, see `HANDOFF.md` §1 for how to rebuild it). Drove ~30 complete
  games through the real DOM and reached, screenshotted, and visually checked
  every interactive mode added in this session's Tier 1-4 work:
  `face_up_choice` (Sagat, both the attacker prompt and the defender's
  "set face up: <card>" reveal), `named_choice_effect` (Millia — correctly
  offers 3 options + Decline while un-Exceeded), `may_exceed_choice` (Leo),
  `action_gauge_select` and `char_exceed_action_choice` (M. Bison),
  `retreat_after_boost_choice` (Chun-Li), plus the core loop (strike/defend/
  critical/grasp/boost/change-cards/move/strike-result). **All render
  correctly**; zero page errors, zero console errors, no literal
  `undefined`/`NaN`/`[object Object]` in any rendered output, no off-screen or
  zero-size controls.
- **Fixed the one real defect the playtest found**: `#app` was capped at
  `max-width:900px` at every viewport size, but a full 7-card hand is ~1090px
  of card tiles — so the last two cards sat outside `.hand-row` and could only
  be reached by scrolling it sideways, even on a 1920px screen with a third of
  the window empty. Added a single media query (`@media (min-width:1220px){
  #app{max-width:1180px} }`) in `shell.html`; measured hand-row overflow at
  1920/1400px drops from 216px to 0, and the measured layout at 1024px/390px is
  unchanged.
- Confirmed *not* bugs while investigating: the character-select blurbs that
  end in "…" are deliberately line-clamped (no card's content overflows its
  tile — all 32 measure clean at a uniform 300px); and `openHowToPlay()`
  throwing after a game starts is only reachable from a test harness, since
  the button and the overlay both live inside `#app` and in-game there is no
  How to Play button (see `HANDOFF.md` §1).
- Verified after the CSS change: `node build.js` clean, `node -c bundle.js`
  clean, `test_cammy_zangief_fix.js` 16/16, `test_headless.js` 0/200 crashes,
  `test_ai_vs_ai.js` 0/100 crashes, and the browser layout pass re-run at all
  four viewport sizes.

## 2026-08-16 (continued — Tier 3)

- **New engine primitive: "Normals gain an on-Hit effect."** New
  `CHARACTERS[key].normalsHitHook` generator, dispatched via `yield*` in
  `engine.js`'s `activateStep` (gated on `card.type === 'normal'`, mirrors
  `normalsStatMods`/`normalsRangeBonus`'s existing gating pattern). Unblocks
  **Testament** (Innate/Exceed: "Your Normals have 'Hit: [Draw 1.] You may
  Push or Pull 1.'" — reuses the existing `grasp_move` yield with `min:0` to
  allow declining, zero new UI needed). **Promoted Testament to fully
  playable.**
- **New engine primitive: range-conditional stat bonus on ALL attacks, not
  just Criticals.** New `CHARACTERS[key].rangeConditionalStatBonus(player)`
  in `engine.js`'s `liveStats` (mirrors the existing Critical-only
  `extraCriticalStatsIfOpponentAtRange1`, applied unconditionally instead).
  Unblocks **Potemkin** (Innate/Exceed: "+1/+2POW and +1/+2ARM when
  initiating at Range 1"). **Promoted Potemkin to fully playable.**
- **New engine primitive: generic "pick one of N named effects" yield.** New
  `named_choice_effect` yield type + UI mode (options list + optional
  Decline button, `ui.js`/`render.js`), plus a `may_exceed_choice` yes/no
  yield for the narrower binary case. Both dispatch through
  `CHARACTERS[key].onAfterStrike`, converted from a plain function call to a
  `yield*`-driven generator call in `engine.js` (fires after every Strike) —
  this is what actually unblocked both of the below, not just the new yield
  type on its own.
  - **Millia**: Innate/Exceed "may draw 1, Advance 2, Retreat 2, or gain
    Advantage" — previously silently simplified to always Draw 1 with no
    code backing that claim at all (docs were aspirational, not real).
    **Promoted Millia to fully playable.**
  - **Leo**: "may Exceed if opponent stunned" was previously an unconditional
    auto-Exceed (a real simplification the docs correctly flagged, in §7).
    Now a genuine yes/no prompt. Leo was already in the "fully playable" list
    — this is a quality fix, not a promotion.
  - AI heuristics added for both new yield types
    (`resolveAIStrikeRequest` in ai.js) and `test_headless.js` driver cases
    added for both new `G.mode` values (HANDOFF.md §5's standing rule).
- **Giovanna's "Hit: Draw N" implemented** via a sibling primitive,
  `CHARACTERS[key].actionStrikeHitHook` (narrower than `normalsHitHook`:
  gated on the pre-existing `actionStrikeThisTurn` flag, so it applies only
  to the one Strike her character action triggers, not every Normal) — not
  promoted to fully playable (her Exceed action's asymmetric [1]-only-when-
  Exceeded Force cost is still uncharged, see HANDOFF.md §6).
- Corrected three stale/aspirational doc claims found while implementing the
  above: Millia's "simplified to Draw 1" had no backing code at all; ky was
  audited against chipp/anji/may/ramlethal and found already fully working
  (see Tier 0 above); `HANDOFF.md` §4/§6/§7 rewritten throughout this tier to
  match reality.
- Verified after each sub-change and again at the end of the tier: `node -c
  bundle.js` clean; `test_headless.js` 0/200 crashes (exercises the new
  interactive yields via the full roster, including the newly-promoted
  characters); `test_ai_vs_ai.js` 0/100 crashes; `test_cammy_zangief_fix.js`
  16/16.

## 2026-08-16 (continued — Tier 5, 2-ply lookahead decision)

- **Considered building 2-ply AI lookahead, deliberately deferred it again.**
  This file's own prior analysis (`HANDOFF.md` §6) already argued ply-1
  fidelity should be fixed first, since a deeper search over an already-noisy
  per-ply evaluator amplifies noise rather than averaging it out — re-checked
  that reasoning and it holds. It's also a large, performance-sensitive,
  hard-to-validate-quickly change (nested Monte Carlo sampling) with no fast
  way to confirm a net improvement outside a long human-vs-AI playtesting
  session. Explicit, considered deferral, recorded as such rather than left
  looking like an oversight.
- While investigating, found "no live opponent Gauge tracking" (listed
  alongside 2-ply as a ply-1 fidelity gap) is narrower than it sounds: the
  opponent's Gauge is already full public information
  (`publicInfoOf().gauge`, exact card keys) and already used for one thing
  (the AI's own Ultra-affordability check, own side only). What's actually
  missing is a scoring-heuristic addition (reasoning about whether the
  OPPONENT can afford to answer with a Critical/Ultra/EX), not new plumbing
  — corrected `HANDOFF.md`'s framing. Also fixed a stale duplicate bullet
  there ("Boost's force-payment picker only offers hand") that had already
  been fixed in this session's Tier 1 work but never removed from the gaps
  list.
- No code changes this round (documentation/decision-recording only).

## 2026-08-16 (continued — Tier 5, full AI/roster mechanic-coverage audit)

- **Audited every "fully playable" character not yet covered by the
  2026-08-14 Ryu/Ken/Zangief/Cammy/Vega/Akuma/C.Viper pass**, per HANDOFF.md
  §6's own standing follow-up request. Found three characters silently
  shipping a completely non-functional Innate/Exceed (zero code outside
  cards.js despite being listed "fully playable" — a real, player-facing gap,
  not just a documentation nuance) and fixed all three:
  - **M. Bison**: "Action: Add [up to 3] card(s) from hand to Gauge, draw
    that many; Exceed may take this immediately." New
    `needsHandToGaugeChoice` action shape + dedicated `action_gauge_select`
    UI mode (the generic `action.resolve` signature can't express a
    multi-card pick), `char_exceed_action_choice` mode for the "may act
    immediately on Exceed" follow-up (mirrors the existing `mayStrike`
    shape), AI heuristic (`aiRunHandToGaugeAction`) + `scoreCharacterAction`
    branch.
  - Along the way, fixed a related bug: the AI's `runAITurn` `'exceed'`
    branch discarded `doExceed`'s return value entirely, so Anji/May's own
    Exceed-time `mayStrike` bonus was never followed up by the AI (only the
    human side handled it). Both `mayStrike` and the new `mayAction` are now
    honored on the AI side.
  - **Chun-Li**: "Innate — After you resolve a Boost, you may Retreat 1" was
    a commented-out dead field with a comment claiming a yield existed that
    didn't. New `retreat_after_boost_choice` yield, inserted into `doBoost`'s
    continuation chain before any follow-up Strike (per her own printed "If
    you would Strike, retreat first" clarification).
  - **Dan**: "Innate — Your Wild Swings have 'Critical: +1POW and +1SPD'".
    New `wildSwingCriticalStatMods` extension point (gated on the
    pre-existing `fromWildSwing` param, Leo's `wildSwingStatMods` precedent)
    + threaded `fromWildSwing` through the AI's Critical-payment decision
    chain (`hasRealCriticalValue`/`criticalPayProbability`/
    `chooseCriticalPayment`/`aiDecideCritical`, previously dist-only) so the
    AI values paying Critical on its own Wild Swing correctly. His Exceed's
    "draw from top or bottom of deck" is a real, separate, still-open gap
    (a comment claiming it was already handled was aspirational) — left
    honestly documented, not silently claimed fixed.
  - **Guile**: also completely unimplemented, but genuinely ambiguous
    without the source rulebook (no existing mechanism for Change Cards to
    take an optional Gauge payment, and Force isn't a banked resource
    anywhere in this engine). Did not guess at an implementation — moved
    from "fully playable" to `shell.html`'s unfinished list instead, so the
    game stops silently offering a non-functional fighter.
  - `HANDOFF.md` §4 rewritten with full detail on all four; none of the four
    needed new card data (unlike the Tier 4 audit's Nagoriyuki/Happy
    Chaos/Goldlewis), so three were fixable outright and the fourth honestly
    flagged.
- Verified after each character's fix and again at the end of the tier:
  `node -c bundle.js` clean; `test_headless.js` 0/200 crashes; `test_ai_vs_ai.js`
  0/100 crashes; `test_cammy_zangief_fix.js` 16/16.

## 2026-08-16 (continued — Tier 4, Nagoriyuki/Happy Chaos/Zato-1/Goldlewis audit)

- **Audited the remaining blocked-character claims in HANDOFF.md §7** and
  found the "Revert (un-Exceeding)" primitive gap was stale — `engine.
  doRevert(player)` already exists and is genuinely wired (used by Leo at
  turn-end already). Its own header comment's worry about "Exceed-Mode-only
  cards" turned out to be moot: this engine has no such card concept at all
  (confirmed via grep). **Nagoriyuki's real remaining blocker is missing
  source data**, not missing plumbing — his `engine.isValidStrikeCard`
  (Special-invalidation-while-Exceeded), `engine.doRevert`, and `engine.
  takeDamageNonLethal` primitives are all already real and wired; only his
  `specials: []` (needs `EXdata.xlsx`'s "Nagoriyuki" sheet, not present in
  this environment) blocks him. Did not fabricate his card data — per this
  project's own standing rule, card text must be transcribed from the
  workbook, never invented.
  - **Happy Chaos**: same pattern — the two primitives its own header comment
    called BLOCKED (`engine.sealCardFromHand`, `engine.doRevert`) already
    exist generically. Real remaining blockers: his `specials: []` (same
    missing-source-data issue) and a still-unbuilt interactive yield for his
    Innate's "Hit: may seal an Ultra" choice.
  - **Goldlewis**: audited and found already-accurate — `maxHandSize: 9` and
    `onStartingHand` (2 extra starting-hand cards) are both genuinely wired
    (`onStartingHand` call site is in `ui.js`'s `GameController` constructor,
    not `engine.js`, which is why an engine.js-only grep during an earlier
    audit missed it). Only `specials: []` blocks him — same missing-source-
    data issue as Nagoriyuki/Happy Chaos.
  - **Zato-1**: confirmed his blocker (the Eddie second-controllable-position
    system) is genuinely large, novel scope with no existing primitive to
    reuse — the one gap in this batch that was already accurately described.
  - `HANDOFF.md` §4/§7 and the corresponding `cards.js` header comments
    rewritten to match; none of these four were promoted (all still lack
    real card data or, for Zato-1, a large unbuilt system).
- Verified: `node -c bundle.js` clean; `test_headless.js` 0/200 crashes
  (doc/comment-only changes this round, no behavior change).

## 2026-08-16 (continued — Tier 4, Sagat)

- **Implemented Sagat's face-up Strike mechanic** (the biggest single item in
  the plan so far — HANDOFF.md previously called this "the HARD PART" and
  deferred it). New `CHARACTERS[key].canGoFaceUp`/`.faceUpStatBonus(player)`
  + a real strike-time choice, offered right after picking the strike card
  and before the Critical prompt: new `face_up_choice` UI mode
  (human, via `doHumanStrike`) and a new `chooseFaceUp` AI heuristic (AI, via
  `aiInitiateStrike`). Sets a new per-strike flag
  (`player._faceUpThisStrike`, same pattern as the existing
  `_unhittableThisStrike`/`_rangeImmuneThisStrike`), read by `liveStats` for
  the stat bonus. Skipped on a Wild Swing (matches `maybeAskCritical`'s
  existing `hideCardName` reasoning — even the owner doesn't know that card
  yet). When a face-up reveal happens, `defend_select` now shows the real
  card name to the human defender. Also fixed Sagat's Exceed "Retreat up to
  2" (was a no-op TODO) to auto-resolve to the max, this codebase's
  established "up to X" convention. **Promoted Sagat to fully playable.**
  Documented scope limit in HANDOFF.md §7: the AI's own defense heuristic
  doesn't yet specially exploit a human's face-up reveal (still samples
  blind) — a real, deliberate, documented simplification, not a bug.
- Verified: `node -c bundle.js` clean; `test_headless.js` 0/200 crashes
  (exercises the new `face_up_choice` mode via the full roster);
  `test_ai_vs_ai.js` 0/100 crashes; `test_cammy_zangief_fix.js` 16/16.

## 2026-08-16 (continued — Tier 2)

- **Audited the three "evalMatchup doesn't model X" gaps HANDOFF.md §6 had
  listed** and found two were stale (already fixed as a side effect of the
  2026-08-14 Akuma/Vega/C.Viper Critical-modeling work, never reflected in
  the docs): Criticals ARE modeled generically for every card via
  `criticalGrant()`/`criticalPayProbability()`, and Zangief's Critical-gated
  immunities (Banishing Flat, Flying Power Bomb) use that exact same generic
  path. Also confirmed Zangief's pass-through blocking is real but has no
  measurable effect on `evalMatchup`'s scoring given its 1-D
  distance-only model (see HANDOFF.md §6 for the detail). Cammy's
  sustain/boost-expiry timing gap is real but judged too speculative to fix
  safely right now — left open, documented. `HANDOFF.md` §6 rewritten to
  match reality instead of re-doing already-done work.
- **`scoreCharacterAction` (ai.js) extended beyond ryu/ken** — new scoring
  branches for baiken, ino, jacko, giovanna, faust (all mechanically
  functional today even though UI-flagged unfinished for other reasons).
  Gated on `actionForceCost` affordability where relevant so the AI doesn't
  pick an action it can't pay for.
- Verified: `node -c bundle.js` clean; `test_headless.js` 0/200 crashes;
  `test_ai_vs_ai.js` 0/100 crashes.

## 2026-08-16 (continued — Tier 1)

- **Boost force-payment picker now accepts Gauge, not just hand** (`ui.js`'s
  `toggleForceCard`/`render.js`'s `boost_force_select` block) — engine-side
  `playBoost` already supported hand-or-gauge via `payForceFromHandOrGauge`;
  only the human UI picker and its render were hand-only. Mirrors Move's
  existing `move_force_select` pattern. AI side already picked from hand+gauge
  via `pickForceUidsForTarget`, unaffected.
- **AI now uses manual Reshuffle.** New branch in `ai.js`'s `chooseAction()`:
  triggers when the AI's own deck has ≤1 card left, Reshuffle hasn't been used
  yet this game, and the discard pile has ≥3 cards worth reclaiming — checked
  after the lethal-strike check so it never trades away a kill. New
  `ui.js` `runAITurn()` branch calls `engine.manualReshuffle(player)`.
- **Fixed Dive/GG Dive's "If side swap, cannot be hit" clause** — previously
  set `ctx.sideSwapped` but nothing read it to block the opponent's attack.
  Added `player._unhittableThisStrike` (mirrors the existing
  `_rangeImmuneThisStrike`/`_focusActive` per-strike flag pattern): Dive's
  `before` hook sets it on the attacker when the side-swap happens; the
  hit-check in `engine.js`'s `resolveStrikeSteps` now reads it off the
  DEFENDER before deciding a hit connects. Reset in the same cleanup block as
  the other per-strike flags.
- **Baiken/I-No/Jack-O's character actions now really cost [1] Force**, as
  printed (previously simplified to free, per `HANDOFF.md` §6). New
  `CHARACTERS[key].actionForceCost` field (data-driven, not per-character
  branching) + a new paid-action UI flow: `ui.js`'s `runCharacterAction` now
  pauses at a new `action_force_select` mode (hand-or-gauge picker, same
  shape as Boost/Move's) before actually resolving the action; AI side pays
  via the existing `pickForceUidsForTarget` before resolving, and skips the
  action for the turn if it can't pay exactly. `test_headless.js` got a
  matching driver case for the new mode (HANDOFF.md §5's standing rule).
- **Jack-O's Exceed "draw 3" wired** — new `onExceed` hook
  (`engine.draw(player, 3)`), closing the last item in that TODO.
- Updated the corresponding `UNFINISHED_CHARACTER_NOTES` entries in
  `shell.html` for baiken/ino/jacko to stop claiming the Force costs are
  simplified/free.
- Verified: `node -c bundle.js` clean; `test_ai_vs_ai.js` 0/100 crashes;
  `test_headless.js` 0/200 crashes (roster includes unfinished characters, so
  this exercises the new paid-action flow for baiken/ino/jacko too);
  `test_cammy_zangief_fix.js` 16/16; `test_ai_difficulty.js` ladder trend
  held.

## 2026-08-16

- Added `build.js`, a Node reimplementation of the python3 bundling step
  (python3 isn't available in this environment; see `HANDOFF.md` §2/§1 for
  why one was needed) — run with `node build.js` from `exceed/`, replaces the
  inline python3 heredocs.
- **Promoted `ky` to fully playable.** Audited it against the other four
  characters flagged unfinished-but-maybe-not (chipp/anji/may/ramlethal, per
  `HANDOFF.md` §6): ky's Innate/Exceed ("first Cancel each turn: [draw 1,]
  may Advance/Retreat 1") is fully wired end-to-end — `onCancel` in
  cards.js, `triggerOnCancelHooks` in engine.js, and a real
  `move_direction_choice` UI prompt in ui.js (3 call sites). Chipp, anji,
  may, and ramlethal were checked too and confirmed to still have real
  unimplemented core mechanics (zero matches for their character key in
  engine.js beyond `onExceed`) — left unfinished, their notes corrected to
  stop implying they're closer to done than they are (ramlethal's old note
  said "should be fully playable", which wasn't true).
- **Consolidated the 5 duplicate unfinished-character-key lists in
  `shell.html`** (`HANDOFF.md` §6 tech-debt item) into one
  `UNFINISHED_CHARACTER_NOTES` object + derived `UNFINISHED_CHARACTER_KEYS`
  array, referenced by `fighterCardHTML`, `renderCharSelect`,
  `renderAiCharSelect`, `selectCharacter`, `selectAiCharacter`. Only one
  place to edit now when a character's status changes.
- Verified via `node build.js && node -c bundle.js`, `test_ai_vs_ai.js`
  (0/100 crashes), `test_headless.js` (0/200 crashes), `test_ai_difficulty.js`
  (0 crashes, ladder trend holds) — all four run once as a baseline before
  any change this session, then re-run clean after the above.

## 2026-08-15

- **Replaced Akuma and Sol Badguy's abstract SVG pictogram silhouettes with
  real photos too** (`akuma.png`/`sol.jpg`), same `FIGHTER_PHOTOS` mechanism/
  480px-wide resize pipeline as the Axl/C. Viper/Vega entry just below — see
  `HANDOFF.md` §6 for current status (9 of 14 fully-playable fighters now
  covered). Both source files were already sitting in the project folder
  (akuma.png 502×860 RGBA 811KB; sol.jfif — a JPEG despite the extension —
  711×1008 186KB). Differences from the axl/cviper/vega batch: kept each in
  its existing format rather than force-converting to PNG (Akuma was already
  PNG; Sol was already JPEG, renamed `sol.jfif` → `sol.jpg`, re-encoded at
  quality 88 during the resize — JPEG is the legitimately better fit for a
  photographic image, no reason to convert it to PNG just for consistency).
  Akuma's source PNG had an alpha channel that turned out to be unused —
  sampled ~900 pixels across the image and confirmed 100% opaque before
  dropping it to 24bpp RGB during the resize (a real, verified size win, not
  an assumption). Checked both for the white-strip defect — neither had it.
  Verified the same way as the axl/cviper/vega batch: DOM inspection in a
  real browser (character-select cards + a live Akuma-vs-Sol-Badguy game's
  life panels), correct `data:image/png`/`data:image/jpeg` src and correct
  480px-wide decoded dimensions, full test suite still 0 crashes.
- **Replaced Axl Low, C. Viper, and Vega's abstract SVG pictogram silhouettes
  with real photos** (`axl.png`/`cviper.png`/`vega.png`), extending the
  `FIGHTER_PHOTOS` mechanism built for Cammy/Ryu/Ken/Zangief to three more
  fighters — now 7 of 14 fully-playable characters have one (see `HANDOFF.md`
  §6). Source files were already sitting in the project folder at ~2.2–2.5MB
  each (1024×1536/1122×1402, truecolor PNG) — resized down to 480px wide (the
  largest this project ever actually renders a fighter photo at —
  `.fighter-card{width:230px}` in shell.html, doubled for high-DPI headroom)
  before embedding, cutting combined size from ~6.5MB to ~2.3MB while keeping
  full lossless color. Tried real palette quantization first (8bpp indexed
  PNG via GDI+) for a bigger size win, rejected it — GDI+'s default indexed
  conversion has no proper dithering and visibly posterized photographic
  content (banding/color blocks); resize-only was the right trade-off given
  no other image-compression tooling (pngquant/ImageMagick/sharp/etc.) was
  available in this environment. Checked all three for the white-strip defect
  documented in `render.js`'s `FIGHTER_PHOTOS` comment (present on all four
  earlier photos) — none of the three new ones had it. Kept PNG format per
  explicit user request, unlike the earlier four which are JPEG. Verified via
  DOM inspection in a real browser session (same throwaway local-server
  approach as the horizontal-life-panels session): correct `data:image/png`
  src on the character-select cards and in a live game's life panels
  (Axl-vs-C.-Viper), images decode at the expected 480px-wide dimensions, full
  test suite (`test_headless.js`/`test_ai_vs_ai.js`) still 0 crashes — this
  only touched `render.js`'s data map, no game logic.

## 2026-08-14

- **Consolidated `test_cammy_zangief_games.js` into `test_ai_vs_ai.js`,
  deleted the former.** Per user request ("consolidate, cull duplicity") after
  discussing whether the two Cammy/Zangief-specific test files were redundant
  — `test_cammy_zangief_fix.js` (16 unit assertions pinning exact numeric
  behavior) was judged genuinely non-redundant and kept as-is;
  `test_cammy_zangief_games.js` (a second, hand-rolled AI-vs-AI turn loop that
  duplicated `test_ai_vs_ai.js`'s `playGame()` just to add per-focus-character
  stat tracking) was the real duplication, already flagged as tech debt in
  `HANDOFF.md` §6. Folded the tracking directly into `test_ai_vs_ai.js`'s
  existing `playGame`/`doStrike` (always computed now, cheap) and exposed it
  via a new opt-in `--focus` CLI flag (`node test_ai_vs_ai.js --focus` runs
  the same canned Zangief/Cammy/Ryu-mirror comparison the old file did;
  `--focus=charKey:oppKey` runs any other pair, e.g. `--focus=vega:ryu`,
  generalizing what used to be hardcoded to exactly two characters). Default
  `node test_ai_vs_ai.js` (no flag) behavior/output is byte-for-byte
  unchanged — verified by diffing its aggregate-stats output before and after.
  Caught and fixed one real bug in my own new code before shipping it: the
  initial gate used `process.argv.includes('--focus')`, which is exact-match
  and never matches `--focus=vega:ryu` (a different string) — silently made
  the `--focus=...` form a complete no-op with no error. Fixed to check
  `a === '--focus' || a.startsWith('--focus=')`. Verified all three modes
  (default, bare `--focus`, `--focus=vega:ryu`) produce sensible 0-crash
  output, plus a full re-run of `test_headless.js`/`test_cammy_zangief_fix.js`
  to confirm no regression from touching the shared `playGame`/`doStrike`.
  `HANDOFF.md` §2/§5/§6 updated to match (file manifest, test-suite docs, and
  removing the now-resolved tech-debt bullet).
- **Fixed all three CPU-AI gaps found in the C. Viper/Vega/Akuma audit** (see
  the audit entry below and `HANDOFF.md` §6 for full per-character detail).
  Used three parallel subagents, each in an isolated git worktree (to avoid
  clobbering each other's edits to shared files, `ai.js` especially). Summary:
  - **Vega**: `evalMatchup` now values his edge-position POW bonus;
    `bestMoveTarget` nudges toward an edge when his hand favors Specials/Ultras.
  - **Akuma**: implemented the actually-missing mutual-Critical-POW engine
    mechanic (`CHARACTERS.akuma.grantsMutualCriticalPow`, applied to both
    sides' `liveStats` in `engine.js`), then wired `ai.js` to recognize it.
  - **C. Viper**: `evalMatchup`/`estimateBoostTimingValue` now understand her
    Ultra's continuous-boost requirement, her innate Stun Immunity, and her
    conditional POW bonus/opponent debuff.
  - All three verified independently by their agents: full test suite (0
    crashes, ladder holds) plus a standalone `node` script proving the actual
    stat delta.
  - **Merging the three worktrees back was not a clean copy** — two real
    problems surfaced and were fixed during the merge itself, worth recording
    as a lesson: (1) all three agents' worktrees had branched from the last
    **git commit**, not this session's uncommitted working-tree changes —
    they were missing every prior fix from today (Prepare AI, Wild Swing note,
    loud-discard/draw, horizontal panels, the earlier `doCharacterAction` fix,
    the compressed `HANDOFF.md`/`CHANGELOG.md`). Each agent independently
    re-discovered and re-fixed the `doCharacterAction` bug against their own
    stale base — harmless (identical fix) but confirms the pattern. Handled by
    manually reviewing each worktree's `git diff` and hand-porting just the
    substantive `ai.js`/`engine.js`/`cards.js` hunks onto the current files,
    not copying any file wholesale. (2) In doing that by hand, the `cards.js`
    half of the Akuma fix (`grantsMutualCriticalPow` itself) was reviewed but
    never actually applied — an oversight in the merge process, not the
    subagent's work. It went undetected by the full test suite (0 crashes
    either way, since the missing field just made the new code paths silent
    no-ops) and was only caught by re-running the same standalone verification
    script the agent had used, which showed no stat delta. **Lesson: a green
    test suite proves the code didn't crash, not that a merge was complete —
    always re-run the standalone verification script for what you just merged,
    not just the crash-counting test suite.** If future sessions use worktree
    isolation for multiple parallel agents touching the same files again,
    consider having each agent commit its own worktree branch on top of the
    *current* HEAD (or rebase before reporting back) rather than branching
    once from stale history, to make merging closer to a real 3-way merge.
- **Audited whether the CPU AI plays C. Viper, Vega, and Akuma intelligently**
  (read-only, no code changes) — same methodology as the earlier Session 7
  Zangief/Cammy audit, run via three parallel subagents. All three came back
  with real gaps, now logged in `HANDOFF.md` §6: Vega's entire Innate/Exceed
  edge-position mechanic is invisible to `evalMatchup`/movement logic; Akuma's
  headline "mutual Critical bonus" mechanic isn't implemented in the engine
  at all (not just an AI gap); C. Viper's Continuous-Boost-engine gimmick is
  real but never credited by `evalMatchup`/`scoreBoostCard`/
  `estimateBoostTimingValue`, and her Ultra can be picked with zero chance to
  connect. No fixes applied yet — this was audit-only, per the user's request.
- **Fixed a real, pre-existing crash**: `ui.js`'s `runAITurn()` called
  `this.engine.doCharacterAction(...)`, a method that never existed — crashed
  roughly 1 in 50 games (4/200 in `test_headless.js`), invisible until Node
  became available again to actually run the suite. Fixed to match the
  correct, already-working human-side call pattern
  (`CHARACTERS[key].action.resolve(engine, player, opponent, direction)`).
  See `HANDOFF.md` §7 pitfalls (the invented-API list).
- Rebuilt the project via Node for the first time in a while (Node had been
  unavailable for several prior sessions) and ran the full test suite for
  real: `test_ai_vs_ai.js` 0/100 crashes, `test_headless.js` 0/200 crashes,
  `test_ai_difficulty.js` 0 crashes with the ladder holding,
  `test_cammy_zangief_fix.js` 16/16, `test_cammy_zangief_games.js` 0 crashes.
- **AI**: `chooseAction()`'s Prepare fallback is now scored instead of blind —
  new `preferChangeCardsOverPrepare(hand, dist, boostMods)` in `ai.js` makes
  the AI prefer ChangeCards over Prepare when the hand has significant dead
  weight (non-boost cards currently out of range), instead of always just
  drawing a card on top of unusable ones.
- **UI**: the `defend_select` panel now notes when the CPU's Strike is a Wild
  Swing ("CPU struck (Wild Swing)! ...") — the card's identity stays hidden,
  only the fact that it was a Wild Swing (already public information
  elsewhere in the game, e.g. Focus's boost) is surfaced.
- **Logging**: a Stunned card's forced discard now names the card
  (`resolveStrikeSteps`) instead of just saying "their attack is discarded" —
  closes the one path that was still violating the "loud discard" invariant.
  `engine.draw()` now logs the human ("You") player's drawn card names for
  every draw path (Prepare, Mulligan, boost-granted draws, opening hand,
  etc.) — deliberately not done for the CPU, which would leak its hand. Both
  are now standing invariants, see `HANDOFF.md` §7 (#4 and #4b).
- **UI**: the life panels are now horizontal — You on the left, CPU on the
  right — instead of stacked vertically with CPU on top. Verified in a real
  browser session (not just headless/Node) via a throwaway local static
  server and direct DOM measurement: correct left/right order, no horizontal
  overflow at mobile (375px) or desktop width, correct rendering with the
  EXCEEDED badge and an active boost both present.
- `HANDOFF.md` compressed from ~3060 lines to ~550 — deduplicated repeated
  "READ THIS FIRST" session banners and narrative retelling into a flat,
  current-state reference (architecture, roster status, known gaps,
  invariants, pitfalls), while preserving every concrete fact. This is why
  this changelog can't give exact dates for most work before today: the
  session-by-session dating that used to live in `HANDOFF.md` was
  deduplicated away in that pass, and only two dated markers ("Session 7" and
  "Session 6", both this same day; "Session 3", the day before) were still
  remembered at the time this changelog was written. See "Earlier work"
  below.
- `CLAUDE.md` created at the repo root (harness guidance: build/test commands,
  architecture summary, invariants) — not part of the shipped game, but
  recorded here since it's a repo-level artifact from this stretch of work.
- This `CHANGELOG.md` itself created, at explicit user request — per user
  instruction, all present and future changes get logged here, dated, going
  forward. `HANDOFF.md` now points to it as the standing rule (added at its
  top).

## 2026-08-13 and earlier — "Session 3" through the original POC

Real work happened across several earlier sessions, but exact per-session
dates beyond "2026-08-13" (confirmed for the session that added Testament/
Potemkin/Leo Whitefang/Millia Rage, the 4th Guilty-Gear-rollout batch) and
"2026-08-14" (confirmed for the two sessions that immediately preceded
today's, which fixed a critical `actionSpecial()` test-coverage gap and did
an AI mechanic-coverage audit) are not recoverable from this repo — there is
only one git commit ("Initial snapshot", 2026-08-14) covering the entire
prior history flattened together, and `HANDOFF.md`'s own chronological
framing was compressed away today (see above) before this changelog existed
to capture it. If precise historical dates ever matter, they are gone; what
survives is the aggregate current-state description in `HANDOFF.md`
(architecture, full character roster and its status, known gaps, invariants,
pitfalls) — treat that as authoritative for "what's true now," and this
changelog as authoritative for "what changed" only from today (2026-08-14)
onward.

Known highlights from that earlier history, for context (see `HANDOFF.md` for
current status of each — some of this was later revised):

- Original proof-of-concept: Ryu, Ken, Cammy, Zangief (Street Fighter cast)
  plus Axl Low (first Guilty Gear character, own Normals pool). Core systems:
  turn loop, strike resolution, EX Strikes, Grasp/Block/Focus as real
  interactive decisions, a 3-tier AI difficulty ladder, Mulligan, Criticals,
  the Cancel mechanic, fighter photos, How to Play modal.
- A critical test-coverage gap was found and fixed: `test_headless.js`'s
  random action-picker never called `actionSpecial()`, meaning every
  character-action code path had a 0% chance of executing in any automated
  test for as long as the pattern existed. Fixing it immediately surfaced
  several invented-API bugs (`engine.pullToward`, `engine.movePlayer`,
  `this.gameId` — none ever existed) and an 11-character missing-`normals:`
  data bug.
  Fixing the AI's own `chooseAction()` to reach the same character-action
  path came later (Ryu/Ken only — see `HANDOFF.md` §6 for why other
  action-having characters still don't get it) and found a further
  range-legality bug affecting the whole roster's Before-mover cards
  (hit hardest: Zangief), plus three more bugs specific to Cammy.
  Testament, Potemkin, Leo Whitefang, and Millia Rage were added as part of
  an 18-character Guilty Gear rollout plan (Phase 1 of 5) — full detail on
  what's blocked for each is in `HANDOFF.md` §4/§7.
