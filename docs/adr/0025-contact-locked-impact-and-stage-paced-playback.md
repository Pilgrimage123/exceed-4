---
status: accepted
---

# Contact-Locked Impact, Deferred Knockback, and Stage-Paced Strike Playback

Extending ADR-0006, `engine.js` remains strictly synchronous and emits `StrikeTimelineStep` snapshots on `lastStrikeInfo.timeline` with zero animation yields. Because `engine.js` resolves `Hit:` hooks (including `Push`, `Pull`, and `Grasp` throws) before pushing the `hit` snapshot, that snapshot already contains post-push Arena Spaces—causing premature knockback, early defender recoil, and timer drift when UI playback relies on fixed phase timeouts.

When **Standees** are active (and `reducedHitStop` is disabled), `StandeeStage` owns visual contact synchronization: it freezes all stage simulation layers during **Superfreeze** (advancing only the cut-in banner), defers `hit`-phase knockback glides until visual contact plus hitstop completes, and emits `OnStrikeCast` and `OnStrikeContact` on `EventBus` at exact post-Superfreeze launch and contact/projectile-arrival frames. `StrikePlaybackController` queries `StandeeStage.estimateStepDurationMs` to match the ~1.9× slower default combat pacing without cutting off multi-frame swings or stalling on idle frames.

Headless tests, portrait-plaque fighters, and `reducedHitStop` retain immediate `OnStrikeHit` handling and the fallback timeout table so rules tests, AI simulation, audio unit tests, and accessibility modes stay fast and decoupled from WebGL2 rendering.
