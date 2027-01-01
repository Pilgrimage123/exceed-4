import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const HTML_PATH = path.join(ROOT, 'exceed_poc.html');

function loadGameSandbox() {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  const code = scriptMatches.map((m) => m[1]).join('\n;\n');
  const sandbox: Record<string, unknown> = {
    console,
    Math,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Set,
    Map,
    JSON,
    Date,
    RegExp,
    Error,
    Uint8Array,
    Uint8ClampedArray,
    Int32Array,
    setTimeout,
    clearTimeout,
    document: {
      getElementById: () => ({ innerHTML: '', textContent: '', style: {}, classList: { add: () => {}, remove: () => {} } }),
      querySelector: () => null,
      querySelectorAll: () => [],
    },
    window: undefined,
    localStorage: undefined,
  };
  sandbox.window = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx);
  return ctx;
}

test('FIGHTER_STANDEES registers Ryu, Ken, C. Viper, Cammy, and Zangief and supports both left and right facing', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const ryu = getStandeeSpec('ryu');
    const ken = getStandeeSpec('ken');
    const cv = getStandeeSpec('cviper');
    const cammy = getStandeeSpec('cammy');
    const zangief = getStandeeSpec('zangief');
    return {
      hasRyu: !!ryu,
      ryuSrc: ryu && ryu.src,
      ryuFacings: ryu && ryu.supportedFacings,
      hasKen: !!ken,
      kenSrc: ken && ken.src,
      kenFacings: ken && ken.supportedFacings,
      hasCviper: !!cv,
      hasCammy: !!cammy,
      cammySrc: cammy && cammy.src,
      cammyFacings: cammy && cammy.supportedFacings,
      hasZangief: !!zangief,
      zangiefSrc: zangief && zangief.src,
      zangiefFacings: zangief && zangief.supportedFacings,
      zangiefScale: zangief && zangief.heightScale,
      ryuRight: resolveStandeeFacing('ryu', 'facing-right'),
      ryuLeft: resolveStandeeFacing('ryu', 'facing-left'),
      kenRight: resolveStandeeFacing('ken', 'right'),
      kenLeft: resolveStandeeFacing('ken', 'left'),
      cammyRight: resolveStandeeFacing('cammy', 'right'),
      cammyLeft: resolveStandeeFacing('cammy', 'left'),
      zangiefRight: resolveStandeeFacing('zangief', 'right'),
      zangiefLeft: resolveStandeeFacing('zangief', 'left'),
      flipRR: shouldFlipStandee('right', 'facing-right'),
      flipRL: shouldFlipStandee('right', 'facing-left'),
      flipLR: shouldFlipStandee('left', 'facing-right'),
      flipLL: shouldFlipStandee('left', 'facing-left'),
    };
  })()`, ctx);

  assert.equal(res.hasRyu, true);
  assert.equal(res.ryuSrc, '/assets/standees/ryu_standee.webp');
  assert.deepEqual(Array.from(res.ryuFacings), ['left', 'right']);
  assert.equal(res.hasKen, true);
  assert.equal(res.kenSrc, '/assets/standees/ken_standee.webp');
  assert.deepEqual(Array.from(res.kenFacings), ['left', 'right']);
  assert.equal(res.hasCviper, true);
  assert.equal(res.hasCammy, true);
  assert.equal(res.cammySrc, '/assets/standees/cammy_standee.webp');
  assert.deepEqual(Array.from(res.cammyFacings), ['left', 'right']);
  assert.equal(res.hasZangief, true);
  assert.equal(res.zangiefSrc, '/assets/standees/zangief_standee.webp');
  assert.deepEqual(Array.from(res.zangiefFacings), ['left', 'right']);
  assert.ok(res.zangiefScale > 1.2, 'Zangief standee towers over standard fighters');

  assert.equal(res.ryuRight.facing, 'right');
  assert.equal(res.ryuRight.flipped, false);
  assert.equal(res.ryuLeft.facing, 'left');
  assert.equal(res.ryuLeft.flipped, true);
  assert.equal(res.kenRight.facing, 'right');
  assert.equal(res.kenRight.flipped, false);
  assert.equal(res.kenLeft.facing, 'left');
  assert.equal(res.kenLeft.flipped, true);
  assert.equal(res.cammyRight.facing, 'right');
  assert.equal(res.cammyRight.flipped, false);
  assert.equal(res.cammyLeft.facing, 'left');
  assert.equal(res.cammyLeft.flipped, true);
  assert.equal(res.zangiefRight.facing, 'right');
  assert.equal(res.zangiefRight.flipped, false);
  assert.equal(res.zangiefLeft.facing, 'left');
  assert.equal(res.zangiefLeft.flipped, true);

  assert.equal(res.flipRR, false);
  assert.equal(res.flipRL, true);
  assert.equal(res.flipLR, true);
  assert.equal(res.flipLL, false);
});

test('matteStandeeRgba clears outer backdrop and enclosed holes while preserving off-white gi and decontaminating both warm fire and cool cyan ki fringes', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const w = 24, h = 24;
    const d = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        const checker = ((x + y) & 1) === 0 ? 253 : 249;
        d[p] = checker; d[p+1] = checker; d[p+2] = checker; d[p+3] = 255;
      }
    }
    // Dark outline box 4..19
    for (let y = 4; y <= 19; y++) for (let x = 4; x <= 19; x++) {
      const p = (y * w + x) * 4;
      d[p] = 28; d[p+1] = 30; d[p+2] = 48; d[p+3] = 255;
    }
    // Enclosed pure-white leg-gap hole 9..14 (36px, avgMin=252, avgSat=0)
    for (let y = 9; y <= 14; y++) for (let x = 9; x <= 14; x++) {
      const p = (y * w + x) * 4;
      d[p] = 252; d[p+1] = 252; d[p+2] = 252; d[p+3] = 255;
    }
    // Ryu off-white warm gi patch inside dark outline at 6..7, 6..7 (warm cream: sat=10, min=238)
    for (let y = 6; y <= 7; y++) for (let x = 6; x <= 7; x++) {
      const p = (y * w + x) * 4;
      d[p] = 248; d[p+1] = 244; d[p+2] = 238; d[p+3] = 255;
    }
    // Warm fire fringe pixel (Ken / C. Viper) at (3, 8)
    const fpWarm = (8 * w + 3) * 4;
    d[fpWarm] = 252; d[fpWarm+1] = 185; d[fpWarm+2] = 170; d[fpWarm+3] = 255;
    // Cool cyan ki fringe pixel (Ryu Hadoken) at (3, 12)
    const fpCool = (12 * w + 3) * 4;
    d[fpCool] = 170; d[fpCool+1] = 232; d[fpCool+2] = 252; d[fpCool+3] = 255;

    const r = matteStandeeRgba(d, w, h);
    const alphaAt = (x, y) => d[(y * w + x) * 4 + 3];
    const rgbaAt = (x, y) => {
      const p = (y * w + x) * 4;
      return [d[p], d[p+1], d[p+2], d[p+3]];
    };
    return {
      r,
      cornerAlpha: alphaAt(0, 0),
      holeAlpha: alphaAt(11, 11),
      giAlpha: alphaAt(6, 6),
      warmRgba: rgbaAt(3, 8),
      coolRgba: rgbaAt(3, 12),
    };
  })()`, ctx);

  assert.equal(res.r.matted, true);
  assert.equal(res.cornerAlpha, 0);
  assert.equal(res.holeAlpha, 0);
  assert.equal(res.giAlpha, 255, 'Ryu warm off-white gi interior must remain opaque');
  assert.ok(res.warmRgba[3] > 20 && res.warmRgba[3] < 240);
  assert.ok(res.warmRgba[0] > res.warmRgba[2] + 80, 'Warm fire fringe decontaminated');
  assert.ok(res.coolRgba[3] > 20 && res.coolRgba[3] < 240);
  assert.ok(res.coolRgba[2] > res.coolRgba[0] + 80, 'Cool cyan ki fringe decontaminated');
});

test('boardHTML renders Ryu and Ken standees in both right-facing and left-facing orientations on normal and crossed-up spaces', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    G = new GameController('ryu', 'ken', 'student', {});
    const engine = G.engine;
    const p1 = engine.P('p1');
    const p2 = engine.P('p2');
    // Standard opening: Ryu (p1) on left facing right, Ken (p2) on right facing left
    p1.pos = 2;
    p2.pos = 6;
    const htmlOpening = boardHTML(engine);

    // Cross-up: Ryu (p1) on right facing left, Ken (p2) on left facing right
    p1.pos = 7;
    p2.pos = 3;
    const htmlCrossed = boardHTML(engine);

    return { htmlOpening, htmlCrossed };
  })()`, ctx);

  // Opening: Ryu faces right (unflipped), Ken faces left (flipped)
  assert.match(res.htmlOpening, /data-pid="p1" data-char="ryu" data-facing="right"/);
  assert.match(res.htmlOpening, /data-pid="p2" data-char="ken" data-facing="left"/);
  assert.match(res.htmlOpening, /class="standee-sprite" data-native-facing="right" data-facing="right"/);
  assert.match(res.htmlOpening, /class="standee-sprite standee-flipped" data-native-facing="right" data-facing="left"/);

  // Crossed-up: Ryu faces left (flipped), Ken faces right (unflipped)
  assert.match(res.htmlCrossed, /data-pid="p1" data-char="ryu" data-facing="left"/);
  assert.match(res.htmlCrossed, /data-pid="p2" data-char="ken" data-facing="right"/);
});

test('calibrateStandeeRgba extracts pelvis-centroid anchorX within [0.30, 0.70] and preserves co-adjustment invariant', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const w = 100, h = 100;
    const d = new Uint8ClampedArray(w * h * 4);
    // Pelvis/torso block shifted right: x in [55..69], y in [35..65] -> centroid ~ 62 (0.62)
    for (let y = 35; y <= 65; y++) {
      for (let x = 55; x <= 69; x++) {
        const p = (y * w + x) * 4;
        d[p] = 200; d[p+1] = 200; d[p+2] = 200; d[p+3] = 255;
      }
    }
    // Extended front foot at y = 96, x in [20..80] (should not pull pelvis anchorX out of [0.30, 0.70])
    for (let x = 20; x <= 80; x++) {
      const p = (96 * w + x) * 4;
      d[p] = 100; d[p+1] = 100; d[p+2] = 100; d[p+3] = 255;
    }
    const calRight = calibrateStandeeRgba(d, w, h);

    // Centered dummy: x in [45..54], y in [35..65] -> centroid ~ 49.5
    const d2 = new Uint8ClampedArray(w * h * 4);
    for (let y = 35; y <= 65; y++) {
      for (let x = 45; x <= 54; x++) {
        const p = (y * w + x) * 4;
        d2[p] = 200; d2[p+1] = 200; d2[p+2] = 200; d2[p+3] = 255;
      }
    }
    const calCenter = calibrateStandeeRgba(d2, w, h);
    return { calRight, calCenter };
  })()`, ctx);

  assert.ok(res.calRight.anchorXRatio >= 0.30 && res.calRight.anchorXRatio <= 0.70);
  assert.ok(res.calRight.anchorXRatio > 0.58, 'pelvis centroid tracks torso shift');
  assert.ok(Math.abs(res.calRight.footBottomRatio - 0.97) < 0.02);
  // Co-adjustment invariant: anchorX + muzzleRel.dx stays constant relative to frame center
  const sumRight = res.calRight.anchorXRatio + res.calRight.muzzleRel.dx;
  const sumCenter = res.calCenter.anchorXRatio + res.calCenter.muzzleRel.dx;
  assert.ok(Math.abs(sumRight - sumCenter) < 1e-6);
});

test('StandeeRigMath enforces solidity, crisp-cut hitstop safety, 2.5D flip bounds, pinned feet, and paused springs', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const soliditySamples = [0, 0.2, 0.5, 0.55, 0.75, 1.0].map(t => StandeeRigMath.computeSolidityAlphas(t));
    const crispHitstop = StandeeRigMath.computeFrameTransitionState(0, 0);

    const flipSamples = [];
    for (let i = 0; i <= 20; i++) {
      flipSamples.push(StandeeRigMath.stepHorizontalFlip(i / 20, 1, -1, 18));
    }

    const hopBefore = StandeeRigMath.hopYPx(0.15, 20);
    const hopMid = StandeeRigMath.hopYPx(0.5, 20);
    const hopAfter = StandeeRigMath.hopYPx(0.85, 20);

    const shearFeet = StandeeRigMath.stepHorizontalVelocityShear(900, 0);
    const shearHead = StandeeRigMath.stepHorizontalVelocityShear(900, 1);

    // Four-knot spine keeps feet pinned even if knot[0] was mutated
    const knots = StandeeRigMath.createFourKnotSpine();
    knots[0].dx = 99; knots[0].dy = 99; knots[0].rotRad = 1; knots[0].scaleX = 2;
    knots[2].dx = 16; knots[2].rotRad = 0.15;
    const feetEval = StandeeRigMath.evalFourKnotSpine(knots, 0);
    const waistEval = StandeeRigMath.evalFourKnotSpine(knots, 0.67);

    // Symplectic spring pauses under hitstopRemaining > 0, advances when 0
    const sp = StandeeRigMath.createSpringState();
    StandeeRigMath.applySpringImpulse(sp, 1.22, 0.82, 3.5, -3.5);
    const frozenBefore = { ...sp };
    StandeeRigMath.stepSpring(sp, 0.016, 340, 18, 0.12);
    const frozenAfter = { ...sp };
    StandeeRigMath.stepSpring(sp, 0.016, 340, 18, 0);
    const activeAfter = { ...sp };

    return {
      soliditySamples,
      crispHitstop,
      flipSamples,
      hopBefore,
      hopMid,
      hopAfter,
      shearFeet,
      shearHead,
      feetEval,
      waistEval,
      frozenBefore,
      frozenAfter,
      activeAfter,
    };
  })()`, ctx);

  for (const s of res.soliditySamples) {
    assert.ok(s.alphaA + s.alphaB >= 1.0 - 1e-9, 'C2 solidity blend never dips below 1.0 opacity sum');
  }
  assert.equal(res.crispHitstop.frameBlendAlpha, 1.0);
  assert.equal(Number.isNaN(res.crispHitstop.frameBlendAlpha), false);

  for (const f of res.flipSamples) {
    assert.ok(Math.abs(f.scaleX) >= 0.04 - 1e-9, '2.5D flip never collapses to singular 0 matrix');
    assert.ok(f.hopYPx <= 0, '2.5D flip arc never sinks below arena floor');
  }

  assert.equal(res.hopBefore, 0);
  assert.ok(res.hopMid < -19);
  assert.equal(res.hopAfter, 0);

  assert.equal(res.shearFeet, 0);
  assert.ok(Math.abs(res.shearHead) <= 22 && res.shearHead > 0);

  assert.equal(res.feetEval.dx, 0);
  assert.equal(res.feetEval.dy, 0);
  assert.equal(res.feetEval.rotRad, 0);
  assert.equal(res.feetEval.scaleX, 1);
  assert.ok(Math.abs(res.waistEval.dx - 16) < 1e-6);

  assert.equal(res.frozenAfter.scaleX, res.frozenBefore.scaleX, 'Spring must freeze while hitstopRemaining > 0');
  assert.equal(res.frozenAfter.scaleY, res.frozenBefore.scaleY, 'Spring must freeze while hitstopRemaining > 0');
  assert.notEqual(res.activeAfter.scaleX, res.frozenAfter.scaleX, 'Spring integrates once hitstop expires');
});

test('resolveStandeeChoreography distinguishes Ryu vs Ken across Cross backdash, Sweep, Hadoken, Shoryuken, Tatsumaki, and reducedHitStop', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    return {
      ryuCrossAfter: resolveStandeeChoreography('ryu', 'cross', 'after', {}),
      kenCrossAfter: resolveStandeeChoreography('ken', 'cross', 'after', {}),
      kenCrossReduced: resolveStandeeChoreography('ken', 'cross', 'after', { reducedHitStop: true }),
      ryuSweep: resolveStandeeChoreography('ryu', 'sweep', 'hit_attack', { damageDealt: 6 }),
      kenSweep: resolveStandeeChoreography('ken', 'sweep', 'hit_attack', { damageDealt: 6 }),
      ryuHadoken: resolveStandeeChoreography('ryu', 'hadoken_ryu', 'hit_attack', { damageDealt: 4 }),
      kenHadoken: resolveStandeeChoreography('ken', 'hadoken_ken', 'hit_attack', { damageDealt: 4 }),
      ryuMetsu: resolveStandeeChoreography('ryu', 'metsu_hadoken', 'hit_attack', { damageDealt: 7 }),
      kenShinryu: resolveStandeeChoreography('ken', 'shinryuken', 'hit_attack', { damageDealt: 7 }),
      ryuTatsu: resolveStandeeChoreography('ryu', 'tatsumaki_ryu', 'before', { sideSwapped: true }),
      kenGuren: resolveStandeeChoreography('ken', 'guren_senpukyaku', 'hit_attack', { damageDealt: 8 }),
      defGuard: resolveStandeeChoreography('ryu', 'block', 'hit_defend', { damageDealt: 0 }),
      defGrit: resolveStandeeChoreography('ryu', 'cross', 'hit_defend', { damageDealt: 4, guardBroken: false, effectiveArmor: 2 }),
      defClean: resolveStandeeChoreography('ken', 'grasp', 'hit_defend', { damageDealt: 6, guardBroken: true }),
      stunned: resolveStandeeChoreography('ken', 'sweep', 'stunned', {}),
    };
  })()`, ctx);

  // Cross After: Retreat 3 — Ryu dynamic 28px tucked backdash hop vs Ken -2pi 48px high acrobatic backflip
  assert.equal(res.ryuCrossAfter.poseKind, 'backdash_hop');
  assert.equal(res.ryuCrossAfter.hopHeight, 28);
  assert.equal(res.ryuCrossAfter.wholeSpinRad, 0);

  assert.equal(res.kenCrossAfter.poseKind, 'backflip');
  assert.equal(res.kenCrossAfter.hopHeight, 48);
  assert.ok(Math.abs(res.kenCrossAfter.wholeSpinRad + Math.PI * 2) < 1e-6);

  // Accessibility: reducedHitStop suppresses -2pi backflip spin
  assert.equal(res.kenCrossReduced.wholeSpinRad, 0);

  // Sweep: Ryu planted vs Ken lunging flare + 360 spin
  assert.equal(res.ryuSweep.lungePx, 34);
  assert.equal(res.ryuSweep.wholeSpinRad, 0);
  assert.equal(res.kenSweep.lungePx, 46);
  assert.ok(res.kenSweep.wholeSpinRad > 6);

  // Hadoken / Metsu Hadoken projectiles
  assert.equal(res.ryuHadoken.projectile.style, 'cyan_hadoken');
  assert.equal(res.kenHadoken.projectile.style, 'fire_hadoken');
  assert.equal(res.ryuMetsu.projectile.style, 'metsu_denjin');

  // Shinryuken & Tatsumaki
  assert.ok(res.kenShinryu.hopHeight >= 70);
  assert.equal(res.kenShinryu.vfx.type, 'dragon_uppercut');
  assert.ok(res.ryuTatsu.wholeSpinRad > 6);
  assert.equal(res.kenGuren.vfx.type, 'cyclone');

  // 3-Way Hit Defend: Armor Gold Brace vs Super-Armor Grit (Track 2) vs Heavy Crumple Reel (Stun)
  assert.equal(res.defGuard.poseKind, 'guard_brace');
  assert.equal(res.defGuard.flashColorHex, '#ffd166');
  assert.equal(res.defGuard.lungePx, 0);
  assert.equal(res.defGrit.poseKind, 'super_armor_grit');
  assert.equal(res.defGrit.track, 2);
  assert.equal(res.defClean.poseKind, 'heavy_crumple_reel');
  assert.ok(res.defClean.flashWhiteMs >= 65);
  assert.ok(res.stunned.shudderHz >= 24);
});

test('Dynamic Lunge-and-Return, 3-Clip Whiff Recovery, Kinetic Neutral Turns, and Exceed Mode Stance/Awakening', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const lungeStart = StandeeRigMath.computeDynamicLungeOffset(0, 28, 220, false, false);
    const lungeActive = StandeeRigMath.computeDynamicLungeOffset(0.30, 28, 220, false, false);
    const lungeEnd = StandeeRigMath.computeDynamicLungeOffset(1.0, 28, 220, false, false);
    const reachR1 = StandeeRigMath.computeIkReachPx(85, 1, 36);
    const reachR3 = StandeeRigMath.computeIkReachPx(260, 3, 36);
    const clipHit = StandeeRigMath.computeClipEnvelope(0.50, false);
    const clipWhiff = StandeeRigMath.computeClipEnvelope(0.55, true);

    const ryuPrepare = resolveStandeeChoreography('ryu', null, 'prepare', {});
    const kenBoost = resolveStandeeChoreography('ken', 'focus', 'boost', {});
    const wildReveal = resolveStandeeChoreography('ryu', 'sweep', 'reveal', { isFaster: true, fromWildSwing: true });
    const ryuIdleNormal = resolveStandeeChoreography('ryu', null, 'idle', { exceeded: false });
    const ryuIdleExceed = resolveStandeeChoreography('ryu', null, 'idle', { exceeded: true });
    const kenExceedAct = resolveStandeeChoreography('ken', null, 'exceed', {});

    return {
      lungeStart,
      lungeActive,
      lungeEnd,
      reachR1,
      reachR3,
      clipHit,
      clipWhiff,
      ryuPrepare,
      kenBoost,
      wildReveal,
      ryuIdleNormal,
      ryuIdleExceed,
      kenExceedAct,
    };
  })()`, ctx);

  assert.equal(res.lungeStart, 0);
  assert.ok(res.lungeActive > 110, 'Dynamic lunge bridges pixel gap to Range 2-3 target during active window');
  assert.ok(Math.abs(res.lungeEnd) < 1e-6, 'Dynamic lunge returns smoothly to origin space at end of recovery');
  assert.ok(res.reachR3 > res.reachR1 * 2, 'IK reach scales up at Range 3 compared to Range 1');

  assert.equal(res.clipHit.clip, 'active');
  assert.equal(res.clipHit.poseWeight, 1.0);
  assert.equal(res.clipWhiff.clip, 'whiff_recovery');
  assert.ok(Math.abs(res.clipWhiff.stumbleWeight) > 0, 'Whiff recovery introduces off-balance stumble oscillation');

  assert.equal(res.ryuPrepare.poseKind, 'ryu_headband_focus');
  assert.equal(res.kenBoost.poseKind, 'ken_flame_install');
  assert.equal(res.wildReveal.durationSec, 0.44);
  assert.equal(res.wildReveal.wildSwingHazard, true);

  assert.equal(res.ryuIdleNormal.poseKind, 'idle');
  assert.equal(res.ryuIdleExceed.poseKind, 'exceed_idle');
  assert.ok(res.ryuIdleExceed.idleFreqHz > res.ryuIdleNormal.idleFreqHz, 'Exceeded idle breathes faster and harder');
  assert.ok(res.ryuIdleExceed.pelvis.dy > res.ryuIdleNormal.pelvis.dy, 'Exceeded idle crouches lower and tenser');
  assert.equal(res.kenExceedAct.battleCry, 'SHORYU FLAME!!');
  assert.ok(res.kenExceedAct.durationSec >= 1.5);
});

test('resolveStandeeChoreography implements Cammy high-speed cross-up assassin kit (with red-boot accents) and Zangief unstoppable grappler kit', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    return {
      // Cammy kit
      cammyCrossAfter: resolveStandeeChoreography('cammy', 'cross', 'after', {}),
      cammyCannonSpike: resolveStandeeChoreography('cammy', 'cannon_spike', 'hit_attack', { damageDealt: 5 }),
      cammyDiveKickBefore: resolveStandeeChoreography('cammy', 'dive_kick', 'before', { sideSwapped: true }),
      cammyDiveKickHit: resolveStandeeChoreography('cammy', 'dive_kick', 'hit_attack', { damageDealt: 4 }),
      cammySpiralBeforeNorm: resolveStandeeChoreography('cammy', 'spiral_arrow', 'before', { sideSwapped: true, criticalPaid: false }),
      cammySpiralBeforeCrit: resolveStandeeChoreography('cammy', 'spiral_arrow', 'before', { sideSwapped: true, criticalPaid: true }),
      cammySpiralHitCrit: resolveStandeeChoreography('cammy', 'spiral_arrow', 'hit_attack', { damageDealt: 5, criticalPaid: true }),
      cammyCannonballBefore: resolveStandeeChoreography('cammy', 'cannonball', 'before', { sideSwapped: true, criticalPaid: true }),
      cammyCannonballHitCrit: resolveStandeeChoreography('cammy', 'cannonball', 'hit_attack', { damageDealt: 5, criticalPaid: true }),
      cammyRazorsBefore: resolveStandeeChoreography('cammy', 'razors_edge_slicer', 'before', {}),
      cammyRazorsHit: resolveStandeeChoreography('cammy', 'razors_edge_slicer', 'hit_attack', { damageDealt: 6 }),
      cammyGyroBefore: resolveStandeeChoreography('cammy', 'gyro_drive_smasher', 'before', { sideSwapped: true }),
      cammyGyroHit: resolveStandeeChoreography('cammy', 'gyro_drive_smasher', 'hit_attack', { damageDealt: 9 }),
      cammyCqcHit: resolveStandeeChoreography('cammy', 'cqc', 'hit_attack', { damageDealt: 6 }),
      cammyExceed: resolveStandeeChoreography('cammy', null, 'exceed', {}),

      // Zangief kit
      zangiefAtomicHit: resolveStandeeChoreography('zangief', 'atomic_suplex', 'hit_attack', { damageDealt: 5 }),
      zangiefAtomicAfterCrit: resolveStandeeChoreography('zangief', 'atomic_suplex', 'after', { criticalPaid: true }),
      zangiefBanishingHitCrit: resolveStandeeChoreography('zangief', 'banishing_flat', 'hit_attack', { damageDealt: 4, criticalPaid: true }),
      zangiefBanishingAfter: resolveStandeeChoreography('zangief', 'banishing_flat', 'after', {}),
      zangiefLariatHit: resolveStandeeChoreography('zangief', 'double_lariat', 'hit_attack', { damageDealt: 3 }),
      zangiefPowerBombBeforeCrit: resolveStandeeChoreography('zangief', 'flying_power_bomb', 'before', { criticalPaid: true }),
      zangiefPowerBombHit: resolveStandeeChoreography('zangief', 'flying_power_bomb', 'hit_attack', { damageDealt: 6 }),
      zangiefSpdHit: resolveStandeeChoreography('zangief', 'spinning_piledriver', 'hit_attack', { damageDealt: 7 }),
      zangiefBlizzardBefore: resolveStandeeChoreography('zangief', 'siberian_blizzard', 'before', {}),
      zangiefBlizzardHit: resolveStandeeChoreography('zangief', 'siberian_blizzard', 'hit_attack', { damageDealt: 6 }),
      zangiefBusterHit: resolveStandeeChoreography('zangief', 'ultimate_atomic_buster', 'hit_attack', { damageDealt: 11 }),
      zangiefArmorGrit: resolveStandeeChoreography('zangief', 'double_lariat', 'hit_defend', { damageDealt: 3, guardBroken: false, effectiveArmor: 2 }),
      zangiefExceed: resolveStandeeChoreography('zangief', null, 'exceed', {}),
    };
  })()`, ctx);

  // Cammy: Hooligan backflip on Cross After, Cannon Spike emerald + red-boot uppercut, Dive Kick side-swap evasion
  assert.equal(res.cammyCrossAfter.poseKind, 'cammy_hooligan_backflip');
  assert.ok(res.cammyCrossAfter.hopHeight >= 38);
  assert.equal(res.cammyCannonSpike.poseKind, 'cannon_spike_kick');
  assert.equal(res.cammyCannonSpike.vfx.type, 'dragon_uppercut');
  assert.equal(res.cammyCannonSpike.vfx.accent, '#ff2a4b', 'Cannon Spike highlights Cammy iconic red boots');
  assert.equal(res.cammyDiveKickBefore.poseKind, 'dive_kick_leap');
  assert.equal(res.cammyDiveKickBefore.vfx.type, 'evasion_shimmer');
  assert.equal(res.cammyDiveKickHit.vfx.accent, '#ff2a4b');

  // Cammy: Spiral Arrow horizontal torpedo vortex flashes gold when Critical
  assert.equal(res.cammySpiralBeforeNorm.vfx.type, 'spiral_vortex');
  assert.equal(res.cammySpiralBeforeNorm.vfx.color, '#10b981');
  assert.equal(res.cammySpiralBeforeCrit.vfx.color, '#fde047');
  assert.equal(res.cammySpiralHitCrit.vfx.type, 'spiral_vortex');
  assert.equal(res.cammySpiralHitCrit.vfx.color, '#fde047');

  // Cammy: Cannonball mid-air somersault & Critical guard shatter
  assert.equal(res.cammyCannonballBefore.poseKind, 'cannonball_somersault');
  assert.equal(res.cammyCannonballHitCrit.vfx.type, 'armor_pierce');

  // Cammy: Razor's Edge Slicer ground-hugging low slide (hopHeight 0)
  assert.equal(res.cammyRazorsBefore.poseKind, 'razors_edge_slide');
  assert.equal(res.cammyRazorsBefore.hopHeight, 0);
  assert.equal(res.cammyRazorsHit.vfx.type, 'sweep_arc');

  // Cammy: Gyro Drive Smasher & CQC Ultras
  assert.equal(res.cammyGyroBefore.poseKind, 'gyro_drive_drill');
  assert.ok(res.cammyGyroBefore.wholeSpinRad > Math.PI * 4);
  assert.equal(res.cammyGyroHit.vfx.type, 'spiral_vortex');
  assert.equal(res.cammyGyroHit.vfx.isUltra, true);
  assert.equal(res.cammyCqcHit.poseKind, 'cqc_neck_scissors_throw');
  assert.equal(res.cammyExceed.battleCry, 'KILLER BEE ASSAULT!!');

  // Zangief: Atomic Suplex overhead slam + Critical After Close 3 earth-shaking dash
  assert.equal(res.zangiefAtomicHit.poseKind, 'atomic_suplex_slam');
  assert.equal(res.zangiefAtomicHit.vfx.type, 'ground_crater');
  assert.equal(res.zangiefAtomicAfterCrit.poseKind, 'zangief_critical_stomp_chase');
  assert.equal(res.zangiefAtomicAfterCrit.vfx.type, 'ground_crater');

  // Zangief: Banishing Flat ("Green Hand") emerald flame backhand + After Close 2 stomp
  assert.equal(res.zangiefBanishingHitCrit.poseKind, 'banishing_flat_green_hand');
  assert.equal(res.zangiefBanishingHitCrit.vfx.type, 'green_hand_burst');
  assert.equal(res.zangiefBanishingAfter.poseKind, 'zangief_critical_stomp_chase');

  // Zangief: Double Lariat hurricane spin, Flying Power Bomb red super-armor charge & crater
  assert.equal(res.zangiefLariatHit.poseKind, 'double_lariat_cyclone');
  assert.equal(res.zangiefLariatHit.vfx.type, 'cyclone');
  assert.equal(res.zangiefPowerBombBeforeCrit.poseKind, 'flying_power_bomb_charge');
  assert.equal(res.zangiefPowerBombBeforeCrit.flashColorHex, '#ff2a2a');
  assert.equal(res.zangiefPowerBombHit.poseKind, 'flying_power_bomb_crater');
  assert.equal(res.zangiefPowerBombHit.vfx.type, 'ground_crater');

  // Zangief: Spinning Piledriver & Ultimate Atomic Buster stratosphere drill + command card shatter
  assert.equal(res.zangiefSpdHit.poseKind, 'spinning_piledriver_impact');
  assert.ok(res.zangiefSpdHit.hopHeight >= 80);
  assert.equal(res.zangiefSpdHit.vfx.type, 'spd_card_shatter');
  assert.equal(res.zangiefBlizzardBefore.poseKind, 'siberian_blizzard_intercept');
  assert.equal(res.zangiefBlizzardHit.poseKind, 'siberian_blizzard_slam');
  assert.equal(res.zangiefBusterHit.poseKind, 'ultimate_atomic_buster_cataclysm');
  assert.ok(res.zangiefBusterHit.hopHeight >= 90);
  assert.equal(res.zangiefBusterHit.vfx.type, 'spd_card_shatter');
  assert.equal(res.zangiefBusterHit.vfx.isUltra, true);

  // Zangief: Red Super-Armor flash on Track 2 additive grit
  assert.equal(res.zangiefArmorGrit.poseKind, 'super_armor_grit');
  assert.equal(res.zangiefArmorGrit.track, 2);
  assert.equal(res.zangiefArmorGrit.flashColorHex, '#ff2a2a');
  assert.equal(res.zangiefExceed.battleCry, 'RED CYCLONE MUSCLE!!');
});

test('Universal Normals (Grasp, Cross, Assault, Dive, Spike, Sweep, Focus, Block) and Passive VFX differentiate Cammy vs Zangief', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    return {
      // Cammy Universal Normals
      cammyGrasp: resolveStandeeChoreography('cammy', 'grasp', 'hit_attack', { damageDealt: 3 }),
      cammyCrossHit: resolveStandeeChoreography('cammy', 'cross', 'hit_attack', { damageDealt: 3 }),
      cammyCrossAfter: resolveStandeeChoreography('cammy', 'cross', 'after', {}),
      cammyAssaultBeforeSwap: resolveStandeeChoreography('cammy', 'assault', 'before', { sideSwapped: true }),
      cammyAssaultHitSwap: resolveStandeeChoreography('cammy', 'assault', 'hit_attack', { damageDealt: 4, sideSwapped: true }),
      cammyDiveBeforeSwap: resolveStandeeChoreography('cammy', 'dive', 'before', { sideSwapped: true }),
      cammyDiveHitSwap: resolveStandeeChoreography('cammy', 'dive', 'hit_attack', { damageDealt: 5, sideSwapped: true }),
      cammySpike: resolveStandeeChoreography('cammy', 'spike', 'hit_attack', { damageDealt: 5 }),
      cammySweep: resolveStandeeChoreography('cammy', 'sweep', 'hit_attack', { damageDealt: 6 }),
      cammyFocus: resolveStandeeChoreography('cammy', 'focus', 'hit_attack', { damageDealt: 4 }),
      cammyBlock: resolveStandeeChoreography('cammy', 'block', 'hit_attack', { damageDealt: 0 }),
      cammyBlockDefend: resolveStandeeChoreography('cammy', 'block', 'hit_defend', { damageDealt: 0 }),

      // Zangief Universal Normals
      zangiefGrasp: resolveStandeeChoreography('zangief', 'grasp', 'hit_attack', { damageDealt: 3 }),
      zangiefCrossHit: resolveStandeeChoreography('zangief', 'cross', 'hit_attack', { damageDealt: 3 }),
      zangiefCrossAfter: resolveStandeeChoreography('zangief', 'cross', 'after', {}),
      zangiefAssaultBefore: resolveStandeeChoreography('zangief', 'assault', 'before', {}),
      zangiefAssaultHit: resolveStandeeChoreography('zangief', 'assault', 'hit_attack', { damageDealt: 4 }),
      zangiefDiveBefore: resolveStandeeChoreography('zangief', 'dive', 'before', {}),
      zangiefDiveHit: resolveStandeeChoreography('zangief', 'dive', 'hit_attack', { damageDealt: 5 }),
      zangiefSpike: resolveStandeeChoreography('zangief', 'spike', 'hit_attack', { damageDealt: 5 }),
      zangiefSweep: resolveStandeeChoreography('zangief', 'sweep', 'hit_attack', { damageDealt: 6 }),
      zangiefFocusReveal: resolveStandeeChoreography('zangief', 'focus', 'reveal', {}),
      zangiefFocusHit: resolveStandeeChoreography('zangief', 'focus', 'hit_attack', { damageDealt: 4 }),
      zangiefBlockReveal: resolveStandeeChoreography('zangief', 'block', 'reveal', {}),
      zangiefBlockHit: resolveStandeeChoreography('zangief', 'block', 'hit_attack', { damageDealt: 0 }),
      zangiefBlockDefend: resolveStandeeChoreography('zangief', 'block', 'hit_defend', { damageDealt: 0 }),
      zangiefLariatHit: resolveStandeeChoreography('zangief', 'double_lariat', 'hit_attack', { damageDealt: 3 }),
      zangiefBlizzardBefore: resolveStandeeChoreography('zangief', 'siberian_blizzard', 'before', {}),
    };
  })()`, ctx);

  // Cammy Universal Normals + Red Boot Accents + Cross-Up Heel Flash
  assert.equal(res.cammyGrasp.poseKind, 'cammy_hooligan_neck_scissors');
  assert.equal(res.cammyGrasp.vfx.accent, '#ff2a4b');
  assert.equal(res.cammyCrossHit.poseKind, 'cammy_spin_knuckle_backfist');
  assert.equal(res.cammyCrossAfter.poseKind, 'cammy_hooligan_backflip');
  assert.equal(res.cammyAssaultBeforeSwap.poseKind, 'cammy_knee_bullet_rush');
  assert.equal(res.cammyAssaultBeforeSwap.cammyCrossUpHeelFlash, true);
  assert.equal(res.cammyAssaultBeforeSwap.vfx.type, 'cammy_heel_crossup_flash');
  assert.equal(res.cammyAssaultHitSwap.poseKind, 'cammy_knee_bullet_strike');
  assert.equal(res.cammyAssaultHitSwap.cammyCrossUpHeelFlash, true);
  assert.equal(res.cammyDiveBeforeSwap.poseKind, 'cammy_cannon_leap');
  assert.equal(res.cammyDiveBeforeSwap.cammyCrossUpHeelFlash, true);
  assert.equal(res.cammyDiveBeforeSwap.vfx.type, 'cammy_heel_crossup_flash');
  assert.equal(res.cammyDiveHitSwap.poseKind, 'cammy_cannon_leap_heel_drop');
  assert.equal(res.cammySpike.poseKind, 'cammy_guillotine_axe_kick');
  assert.equal(res.cammySpike.vfx.accent, '#ff2a4b');
  assert.equal(res.cammySweep.poseKind, 'cammy_crouching_roundhouse');
  assert.equal(res.cammySweep.vfx.accent, '#ff2a4b');
  assert.equal(res.cammyFocus.poseKind, 'cammy_delta_red_counter_strike');
  assert.equal(res.cammyBlock.poseKind, 'cammy_tactical_guard');
  assert.equal(res.cammyBlockDefend.poseKind, 'cammy_tactical_guard');

  // Zangief Universal Normals + Iron Wall Chains Presence
  assert.equal(res.zangiefGrasp.poseKind, 'zangief_headbutt_collar_toss');
  assert.equal(res.zangiefCrossHit.poseKind, 'zangief_heavy_chest_chop');
  assert.equal(res.zangiefCrossAfter.poseKind, 'zangief_iron_stepback');
  assert.equal(res.zangiefAssaultBefore.poseKind, 'zangief_shoulder_tackle_rush');
  assert.equal(res.zangiefAssaultHit.poseKind, 'zangief_shoulder_tackle_impact');
  assert.equal(res.zangiefDiveBefore.poseKind, 'zangief_flying_body_press');
  assert.equal(res.zangiefDiveHit.poseKind, 'zangief_flying_body_press_slam');
  assert.equal(res.zangiefSpike.poseKind, 'zangief_double_hammer_fist');
  assert.equal(res.zangiefSweep.poseKind, 'zangief_crouching_spinning_kick');
  assert.equal(res.zangiefFocusReveal.poseKind, 'zangief_iron_wall_lock');
  assert.equal(res.zangiefFocusReveal.ironWallChains, true);
  assert.equal(res.zangiefFocusReveal.vfx.type, 'iron_wall_chains');
  assert.equal(res.zangiefFocusHit.poseKind, 'zangief_muscle_flex_clothesline');
  assert.equal(res.zangiefFocusHit.ironWallChains, true);
  assert.equal(res.zangiefBlockReveal.ironWallChains, true);
  assert.equal(res.zangiefBlockHit.poseKind, 'zangief_iron_curtain_block');
  assert.equal(res.zangiefBlockHit.ironWallChains, true);
  assert.equal(res.zangiefBlockDefend.poseKind, 'zangief_iron_curtain_block');
  assert.equal(res.zangiefBlockDefend.ironWallChains, true);
  assert.equal(res.zangiefLariatHit.ironWallChains, true);
  assert.equal(res.zangiefBlizzardBefore.ironWallChains, true);
});

test('Universal procedural_exceed_only VFX policy and Multi-Frame Paradigm 2 Ryu & Ken Sweep and Cross (Normal vs Exceeded)', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const keys = ['ryu', 'ken', 'cviper', 'cammy', 'zangief'];
    const policies = keys.map(k => getStandeeSpec(k).vfxPolicy);
    const ryuFrames = Object.keys(getStandeeSpec('ryu').frames || {});
    const kenFrames = Object.keys(getStandeeSpec('ken').frames || {});
    const ryuSweepActiveSpec = getStandeeFrameSpec('ryu', 'sweep_active');
    const kenCrossStrikeSpec = getStandeeFrameSpec('ken', 'cross_strike');

    // Reveal step for Sweep
    const ryuSweepReveal = resolveStandeeChoreography('ryu', 'sweep', 'reveal', { exceeded: false });
    const kenSweepReveal = resolveStandeeChoreography('ken', 'sweep', 'reveal', { exceeded: false });

    // Sweep Hit in Normal vs Exceeded
    const ryuSweepNorm = resolveStandeeChoreography('ryu', 'sweep', 'hit_attack', { damageDealt: 6, exceeded: false });
    const ryuSweepEx = resolveStandeeChoreography('ryu', 'sweep', 'hit_attack', { damageDealt: 6, exceeded: true });
    const kenSweepNorm = resolveStandeeChoreography('ken', 'sweep', 'hit_attack', { damageDealt: 6, exceeded: false });
    const kenSweepEx = resolveStandeeChoreography('ken', 'sweep', 'hit_attack', { damageDealt: 6, exceeded: true });

    // Cross Hit & After Retreat in Normal vs Exceeded
    const ryuCrossNorm = resolveStandeeChoreography('ryu', 'cross', 'hit_attack', { damageDealt: 3, exceeded: false });
    const ryuCrossEx = resolveStandeeChoreography('ryu', 'cross', 'hit_attack', { damageDealt: 3, exceeded: true });
    const kenCrossNorm = resolveStandeeChoreography('ken', 'cross', 'hit_attack', { damageDealt: 3, exceeded: false });
    const kenCrossEx = resolveStandeeChoreography('ken', 'cross', 'hit_attack', { damageDealt: 3, exceeded: true });

    const ryuCrossAfterNorm = resolveStandeeChoreography('ryu', 'cross', 'after', { exceeded: false });
    const ryuCrossAfterEx = resolveStandeeChoreography('ryu', 'cross', 'after', { exceeded: true });
    const kenCrossAfterNorm = resolveStandeeChoreography('ken', 'cross', 'after', { exceeded: false });
    const kenCrossAfterEx = resolveStandeeChoreography('ken', 'cross', 'after', { exceeded: true });

    // Evaluate crisp-cut frameSequence transitions across u in [0, 1]
    const ryuSweepFramesAt = [0.05, 0.35, 0.80, 0.95].map(u => StandeeRigMath.resolveActiveFrameKey(ryuSweepNorm, u));
    const kenCrossFramesAt = [0.05, 0.45, 0.85].map(u => StandeeRigMath.resolveActiveFrameKey(kenCrossNorm, u));
    const kenAfterFramesAt = [0.20, 0.85, 0.95].map(u => StandeeRigMath.resolveActiveFrameKey(kenCrossAfterNorm, u));

    return {
      policies,
      ryuFrames,
      kenFrames,
      ryuSweepActiveSpec,
      kenCrossStrikeSpec,
      ryuSweepReveal,
      kenSweepReveal,
      ryuSweepNorm,
      ryuSweepEx,
      kenSweepNorm,
      kenSweepEx,
      ryuCrossNorm,
      ryuCrossEx,
      kenCrossNorm,
      kenCrossEx,
      ryuCrossAfterNorm,
      ryuCrossAfterEx,
      kenCrossAfterNorm,
      kenCrossAfterEx,
      ryuSweepFramesAt,
      kenCrossFramesAt,
      kenAfterFramesAt,
    };
  })()`, ctx);

  // Every standee enforces universal procedural_exceed_only VFX policy
  assert.deepEqual(Array.from(res.policies), [
    'procedural_exceed_only',
    'procedural_exceed_only',
    'procedural_exceed_only',
    'procedural_exceed_only',
    'procedural_exceed_only',
  ]);

  // Multi-frame registry for Ryu and Ken
  assert.deepEqual(Array.from(res.ryuFrames), ['idle', 'sweep_windup', 'sweep_active', 'cross_windup', 'cross_strike', 'cross_retreat', 'hadoken_windup', 'hadoken_cast', 'metsu_charge', 'shoryuken_rise', 'side_kick']);
  assert.deepEqual(Array.from(res.kenFrames), ['idle', 'sweep_windup', 'sweep_active', 'sweep_flare', 'cross_windup', 'cross_strike', 'cross_retreat', 'hadoken_windup', 'hadoken_cast']);
  assert.equal(res.ryuSweepActiveSpec.src, '/assets/standees/ryu_sweep.webp');
  assert.ok(res.ryuSweepActiveSpec.uvSockets.leadFoot.normX > 0.80, 'Ryu sweep_active leadFoot UV tracks extended sweeping foot');
  assert.equal(res.kenCrossStrikeSpec.src, '/assets/standees/ken_cross.webp');
  assert.ok(res.kenCrossStrikeSpec.uvSockets.leadHand.normX > 0.85, 'Ken cross_strike leadHand UV tracks extended counter-punch fist');

  // Sweep reveal coils in sweep_windup frame
  assert.equal(res.ryuSweepReveal.frameKey, 'sweep_windup');
  assert.equal(res.kenSweepReveal.frameKey, 'sweep_windup');

  // Crisp-cut frame progression across Sweep, Cross Strike, and Cross Retreat
  assert.deepEqual(Array.from(res.ryuSweepFramesAt), ['sweep_windup', 'sweep_active', 'sweep_windup', 'idle']);
  assert.deepEqual(Array.from(res.kenCrossFramesAt), ['cross_windup', 'cross_strike', 'cross_windup']);
  assert.deepEqual(Array.from(res.kenAfterFramesAt), ['cross_retreat', 'sweep_flare', 'idle']);

  // Ken Sweep uses horizontal_flare spinPlane so he spins parallel to the floor instead of cartwheeling underground
  assert.equal(res.kenSweepNorm.spinPlane, 'horizontal_flare');
  assert.equal(res.kenCrossAfterNorm.spinPlane, 'xy');

  // Normal vs Exceeded procedural VFX gating on Sweep and Cross
  assert.equal(res.ryuSweepNorm.vfx.type, 'physical_sweep_dust');
  assert.equal(res.ryuSweepNorm.vfx.isExceeded, false);
  assert.equal(res.ryuSweepEx.vfx.type, 'ryu_ashi_barai_ki_sweep');
  assert.equal(res.ryuSweepEx.vfx.isExceeded, true);

  assert.equal(res.kenSweepNorm.vfx.type, 'physical_sweep_dust');
  assert.equal(res.kenSweepNorm.vfx.isExceeded, false);
  assert.equal(res.kenSweepEx.vfx.type, 'ken_flare_fire_sweep');
  assert.equal(res.kenSweepEx.vfx.isExceeded, true);

  assert.equal(res.ryuCrossNorm.vfx.type, 'physical_cross_snap');
  assert.equal(res.ryuCrossNorm.vfx.isExceeded, false);
  assert.equal(res.ryuCrossEx.vfx.type, 'ryu_denjin_cross_lance');
  assert.equal(res.ryuCrossEx.vfx.isExceeded, true);

  assert.equal(res.kenCrossNorm.vfx.type, 'physical_cross_snap');
  assert.equal(res.kenCrossNorm.vfx.isExceeded, false);
  assert.equal(res.kenCrossEx.vfx.type, 'ken_crimson_cross_whip');
  assert.equal(res.kenCrossEx.vfx.isExceeded, true);

  assert.equal(res.ryuCrossAfterNorm.vfx.type, 'dust');
  assert.equal(res.ryuCrossAfterEx.vfx.type, 'ryu_backdash_ki_wake');
  assert.equal(res.kenCrossAfterNorm.vfx.type, 'dust');
  assert.equal(res.kenCrossAfterEx.vfx.type, 'ken_backflip_fire_wheel');
});

test('Live Engine Strike triggers StrikePlaybackController even with pauseAfterStrike=false and locks onto active impact frame during hitstop', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const events = [];
    EventBus.on('OnStrikeReveal', (p) => events.push({ type: 'reveal', firstId: p.strikeInfo && p.strikeInfo.firstId }));
    EventBus.on('OnStrikePhase', (p) => events.push({ type: 'phase', phase: p.phase, actor: p.step && p.step.actor }));
    EventBus.on('OnStrikeHit', (p) => events.push({ type: 'hit', actor: p.actor, dmg: p.damage }));

    // Ensure default pauseAfterStrike is false
    UXSettings.set('pauseAfterStrike', false);
    const g = new GameController('ryu', 'ken', 'champion');
    G = g;
    g.confirmMulligan();
    const p1 = g.human(), p2 = g.ai();
    p1.pos = 3; p2.pos = 5; // distance 2 -> in range for both Cross (1-2) and Sweep (1-3)
    const sweepCard = { ...SimulateStrikePreview.resolveCardByKey('sweep'), uid: 'reg_sweep' };
    const crossCard = { ...SimulateStrikePreview.resolveCardByKey('cross'), uid: 'reg_cross' };
    p1.hand = [sweepCard];
    p2.hand = [crossCard];

    const gen = g.engine.resolveStrikeSteps({
      initiator: 'p1',
      attackerSel: { card: sweepCard, fromWildSwing: false },
      defenderSel: { card: crossCard, fromWildSwing: false },
      gaugePay: {},
    });
    g.driveStrikeGen(gen, undefined);

    // Also verify hitstop active-frame lock: when hit_attack starts with hitstopSec > 0 (u >= 0.25),
    // activeFrameKey immediately resolves to the impact pose ('sweep_active' / 'cross_strike')
    const sweepHitChoreo = resolveStandeeChoreography('ryu', 'sweep', 'hit_attack', { damageDealt: 6 });
    const crossHitChoreo = resolveStandeeChoreography('ken', 'cross', 'hit_attack', { damageDealt: 3 });
    const p1HitstopFrame = StandeeRigMath.resolveActiveFrameKey(sweepHitChoreo, sweepHitChoreo.hitstopSec > 0 ? 0.25 : 0);
    const p2HitstopFrame = StandeeRigMath.resolveActiveFrameKey(crossHitChoreo, crossHitChoreo.hitstopSec > 0 ? 0.25 : 0);

    StrikePlaybackController.stop();
    return {
      pauseAfterStrike: UXSettings.get('pauseAfterStrike'),
      events,
      p1HitstopFrame,
      p2HitstopFrame,
    };
  })()`, ctx);

  assert.equal(res.pauseAfterStrike, false);
  assert.ok(res.events.some((e: any) => e.type === 'reveal'), 'OnStrikeReveal must fire during live Strike even when pauseAfterStrike is false');
  assert.ok(res.events.some((e: any) => e.type === 'phase' && e.phase === 'reveal'), 'OnStrikePhase reveal must fire during live Strike');
  assert.equal(res.p1HitstopFrame, 'sweep_active', 'Sweep hit_attack locks onto sweep_active impact frame during hitstop');
  assert.equal(res.p2HitstopFrame, 'cross_strike', 'Cross hit_attack locks onto cross_strike impact frame during hitstop');
});

test('Ryu & Ken Sweep and Cross animations execute full frame sequences, retreats, and procedural VFX in Normal vs Exceeded states', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    // 1. Reveal choreography: Sweep coils into sweep_windup, Cross coils into cross_strike
    const ryuSweepReveal = resolveStandeeChoreography('ryu', 'sweep', 'reveal', {});
    const kenSweepReveal = resolveStandeeChoreography('ken', 'sweep', 'reveal', {});
    const ryuCrossReveal = resolveStandeeChoreography('ryu', 'cross', 'reveal', {});
    const kenCrossReveal = resolveStandeeChoreography('ken', 'cross', 'reveal', {});

    // 2. Hit attack: Sweep plays sweep_active with recovery, Ken has breakdance flare spin
    const ryuSweepHitNorm = resolveStandeeChoreography('ryu', 'sweep', 'hit_attack', { exceeded: false });
    const ryuSweepHitExc = resolveStandeeChoreography('ryu', 'sweep', 'hit_attack', { exceeded: true });
    const kenSweepHitNorm = resolveStandeeChoreography('ken', 'sweep', 'hit_attack', { exceeded: false });
    const kenSweepHitExc = resolveStandeeChoreography('ken', 'sweep', 'hit_attack', { exceeded: true });

    // 3. Whiff / range: both play active leg extension or punch extension
    const ryuSweepWhiff = resolveStandeeChoreography('ryu', 'sweep', 'range', { hitLanded: false });
    const kenCrossWhiff = resolveStandeeChoreography('ken', 'cross', 'range', { hitLanded: false });

    // 4. Cross hit & After retreat: Ken backflip somersault, Ryu backdash hop
    const ryuCrossHit = resolveStandeeChoreography('ryu', 'cross', 'hit_attack', {});
    const kenCrossHit = resolveStandeeChoreography('ken', 'cross', 'hit_attack', {});
    const ryuCrossAfter = resolveStandeeChoreography('ryu', 'cross', 'after', {});
    const kenCrossAfter = resolveStandeeChoreography('ken', 'cross', 'after', {});
    const kenCrossAfterExc = resolveStandeeChoreography('ken', 'cross', 'after', { exceeded: true });

    // Check frame sample at peak impact and Ken flare follow-through
    const ryuSweepMidFrame = StandeeRigMath.resolveActiveFrameKey(ryuSweepHitNorm, 0.35);
    const kenSweepMidFrame = StandeeRigMath.resolveActiveFrameKey(kenSweepHitNorm, 0.35);
    const kenSweepFlareFrame = StandeeRigMath.resolveActiveFrameKey(kenSweepHitNorm, 0.62);
    const ryuCrossMidFrame = StandeeRigMath.resolveActiveFrameKey(ryuCrossHit, 0.35);
    const kenCrossMidFrame = StandeeRigMath.resolveActiveFrameKey(kenCrossHit, 0.35);

    // Check retreat frames (launch -> airborne -> landing)
    const ryuRetreatStart = StandeeRigMath.resolveActiveFrameKey(ryuCrossAfter, 0.25);
    const kenRetreatStart = StandeeRigMath.resolveActiveFrameKey(kenCrossAfter, 0.25);
    const kenRetreatLand = StandeeRigMath.resolveActiveFrameKey(kenCrossAfter, 0.86);

    return {
      ryuSweepReveal: { frameKey: ryuSweepReveal.frameKey, seq: ryuSweepReveal.frameSequence },
      kenSweepReveal: { frameKey: kenSweepReveal.frameKey, seq: kenSweepReveal.frameSequence },
      ryuCrossReveal: { frameKey: ryuCrossReveal.frameKey, seq: ryuCrossReveal.frameSequence },
      kenCrossReveal: { frameKey: kenCrossReveal.frameKey, seq: kenCrossReveal.frameSequence },

      ryuSweepHitNormVfx: ryuSweepHitNorm.vfx.type,
      ryuSweepHitExcVfx: ryuSweepHitExc.vfx.type,
      kenSweepHitNormVfx: kenSweepHitNorm.vfx.type,
      kenSweepHitExcVfx: kenSweepHitExc.vfx.type,
      kenSweepSpin: kenSweepHitNorm.wholeSpinRad,
      ryuSweepDur: ryuSweepHitNorm.durationSec,
      kenSweepDur: kenSweepHitNorm.durationSec,
      ryuCrossDur: ryuCrossHit.durationSec,
      kenCrossDur: kenCrossHit.durationSec,

      ryuSweepWhiffPose: ryuSweepWhiff.poseKind,
      ryuSweepWhiffFrame: ryuSweepWhiff.frameKey,
      kenCrossWhiffPose: kenCrossWhiff.poseKind,
      kenCrossWhiffFrame: kenCrossWhiff.frameKey,

      ryuSweepMidFrame,
      kenSweepMidFrame,
      kenSweepFlareFrame,
      ryuCrossMidFrame,
      kenCrossMidFrame,

      ryuCrossAfterPose: ryuCrossAfter.poseKind,
      kenCrossAfterPose: kenCrossAfter.poseKind,
      kenCrossAfterSpin: kenCrossAfter.wholeSpinRad,
      ryuRetreatStart,
      kenRetreatStart,
      kenRetreatLand,

      kenCrossAfterNormVfx: kenCrossAfter.vfx.type,
      kenCrossAfterExcVfx: kenCrossAfterExc.vfx.type,
    };
  })()`, ctx);

  // Reveal frames: Sweep coils into sweep_windup, Cross coils into dedicated cross_windup
  assert.equal(res.ryuSweepReveal.frameKey, 'sweep_windup');
  assert.equal(res.kenSweepReveal.frameKey, 'sweep_windup');
  assert.equal(res.ryuCrossReveal.frameKey, 'cross_windup');
  assert.equal(res.kenCrossReveal.frameKey, 'cross_windup');

  // Peak impact and follow-through sampling
  assert.equal(res.ryuSweepMidFrame, 'sweep_active');
  assert.equal(res.kenSweepMidFrame, 'sweep_active');
  assert.equal(res.kenSweepFlareFrame, 'sweep_flare');
  assert.equal(res.ryuCrossMidFrame, 'cross_strike');
  assert.equal(res.kenCrossMidFrame, 'cross_strike');

  // Generous fluent durations
  assert.ok(res.ryuSweepDur >= 0.60, 'Ryu sweep has generous fluent duration');
  assert.ok(res.kenSweepDur >= 0.70, 'Ken flare sweep has generous fluent duration');
  assert.ok(res.ryuCrossDur >= 0.50, 'Ryu cross has generous fluent duration');
  assert.ok(res.kenCrossDur >= 0.50, 'Ken cross has generous fluent duration');

  // Procedural VFX separation: physical dust in Normal, ki/fire in Exceeded
  assert.equal(res.ryuSweepHitNormVfx, 'physical_sweep_dust');
  assert.equal(res.ryuSweepHitExcVfx, 'ryu_ashi_barai_ki_sweep');
  assert.equal(res.kenSweepHitNormVfx, 'physical_sweep_dust');
  assert.equal(res.kenSweepHitExcVfx, 'ken_flare_fire_sweep');
  assert.ok(Math.abs(res.kenSweepSpin) > 3, 'Ken sweep has 360 breakdance spin');

  // Whiff frame sequences
  assert.equal(res.ryuSweepWhiffPose, 'whiff_overextend');
  assert.equal(res.ryuSweepWhiffFrame, 'sweep_active');
  assert.equal(res.kenCrossWhiffPose, 'whiff_overextend');
  assert.equal(res.kenCrossWhiffFrame, 'cross_strike');

  // Cross After: Retreat 3 backdash / backflip + acrobatic catch landing
  assert.equal(res.ryuCrossAfterPose, 'backdash_hop');
  assert.equal(res.ryuRetreatStart, 'cross_retreat');
  assert.equal(res.kenCrossAfterPose, 'backflip');
  assert.equal(res.kenRetreatStart, 'cross_retreat');
  assert.equal(res.kenRetreatLand, 'sweep_flare');
  assert.ok(Math.abs(res.kenCrossAfterSpin) > 3, 'Ken backflip somersault has 360 spin');
  assert.equal(res.kenCrossAfterNormVfx, 'dust');
  assert.equal(res.kenCrossAfterExcVfx, 'ken_backflip_fire_wheel');
});

test('Ryu & Ken Sweep 3-space low-slide kinematics reach ankle contact across 470px while preserving other standees', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const ryuSweepR1 = resolveStandeeChoreography('ryu', 'sweep', 'hit_attack', { rangeSpaces: 1, distanceToTargetPx: 157, damageDealt: 6 });
    const ryuSweepR3 = resolveStandeeChoreography('ryu', 'sweep', 'hit_attack', { rangeSpaces: 3, distanceToTargetPx: 471, damageDealt: 6 });
    const kenSweepR3 = resolveStandeeChoreography('ken', 'sweep', 'hit_attack', { rangeSpaces: 3, distanceToTargetPx: 471, damageDealt: 6 });
    const ryuSweepWhiffR4 = resolveStandeeChoreography('ryu', 'sweep', 'range', { hitLanded: false, rangeSpaces: 4, distanceToTargetPx: 628 });
    const cammySweepR3 = resolveStandeeChoreography('cammy', 'sweep', 'hit_attack', { rangeSpaces: 3, distanceToTargetPx: 471, damageDealt: 6 });

    const ryuSlideOpts = { ...ryuSweepR3.slideReach, fighterWidthPx: 148, spaceWidthPx: 157 };
    const kenSlideOpts = { ...kenSweepR3.slideReach, fighterWidthPx: 148, spaceWidthPx: 157 };
    const ryuWhiffOpts = { ...ryuSweepWhiffR4.slideReach, fighterWidthPx: 148, spaceWidthPx: 157 };

    return {
      ryuDurR1: ryuSweepR1.durationSec,
      ryuDurR3: ryuSweepR3.durationSec,
      kenDurR3: kenSweepR3.durationSec,
      ryuStyle: ryuSweepR3.slideReach && ryuSweepR3.slideReach.style,
      kenStyle: kenSweepR3.slideReach && kenSweepR3.slideReach.style,
      cammyHasSlide: !!(cammySweepR3.slideReach && cammySweepR3.slideReach.enabled),
      ryuHitstopMatch: ryuSweepR3.slideReach.peakU === ryuSweepR3.hitstopTriggerU,
      kenHitstopMatch: kenSweepR3.slideReach.peakU === kenSweepR3.hitstopTriggerU,
      ryuPeakR1: StandeeRigMath.computeDynamicLungeOffset(ryuSweepR1.slideReach.peakU, ryuSweepR1.lungePx, 157, false, false, ryuSlideOpts),
      ryuPeakR3: StandeeRigMath.computeDynamicLungeOffset(ryuSweepR3.slideReach.peakU, ryuSweepR3.lungePx, 471, false, false, ryuSlideOpts),
      ryuEndR3: StandeeRigMath.computeDynamicLungeOffset(1.0, ryuSweepR3.lungePx, 471, false, false, ryuSlideOpts),
      kenPeakR3: StandeeRigMath.computeDynamicLungeOffset(kenSweepR3.slideReach.peakU, kenSweepR3.lungePx, 471, false, false, kenSlideOpts),
      kenFlareHoldR3: StandeeRigMath.computeDynamicLungeOffset(0.60, kenSweepR3.lungePx, 471, false, false, kenSlideOpts),
      ryuRetractAt60: StandeeRigMath.computeDynamicLungeOffset(0.60, ryuSweepR3.lungePx, 471, false, false, ryuSlideOpts),
      ryuWhiffPeakR4: StandeeRigMath.computeDynamicLungeOffset(ryuSweepWhiffR4.slideReach.peakU, ryuSweepWhiffR4.lungePx, 628, false, true, ryuWhiffOpts),
      cammyPeakR3: StandeeRigMath.computeDynamicLungeOffset(0.24, cammySweepR3.lungePx, 471, false, false, cammySweepR3.slideReach),
    };
  })()`, ctx);

  // Distinct Ryu vs Ken 3-space Sweep styles; other standees untouched
  assert.equal(res.ryuStyle, 'karate_heel_slide');
  assert.equal(res.kenStyle, 'breakdance_flare_slide');
  assert.equal(res.cammyHasSlide, false, 'Non-Ryu/Ken standees preserve standard lunge profile');

  // Peak contact synchronizes directly with hitstopTriggerU
  assert.equal(res.ryuHitstopMatch, true);
  assert.equal(res.kenHitstopMatch, true);

  // Range 3 reaches ankle contact (~385px on 471px gap) while Range 1 stays compact (~71px)
  assert.ok(res.ryuPeakR1 >= 55 && res.ryuPeakR1 <= 110, 'Range 1 stays compact without overlapping');
  assert.ok(res.ryuPeakR3 >= 350 && res.ryuPeakR3 <= 410, 'Ryu Range 3 Sweep slides all the way to ankle contact');
  assert.ok(res.kenPeakR3 >= 355 && res.kenPeakR3 <= 415, 'Ken Range 3 Sweep slides all the way to ankle contact');
  assert.equal(res.ryuEndR3, 0, 'Sweep slide glides smoothly back to home space at u=1.0');

  // Ken holds closer to contact zone during his 360 breakdance flare (u=0.60) while Ryu is already pulling back
  assert.ok(res.kenFlareHoldR3 > res.ryuRetractAt60 + 25, 'Ken pivots his breakdance flare at the contact zone while Ryu retracts earlier');

  // Range 4 whiff commits ~2.5 spaces visibly short of Range 4 target (628px)
  assert.ok(res.ryuWhiffPeakR4 >= 320 && res.ryuWhiffPeakR4 <= 460, 'Range 4 Sweep whiff demonstrates 3-space threat while stopping short');

  // Duration scales slightly longer at Range 3 for readable low-slide pacing
  assert.ok(res.ryuDurR3 > res.ryuDurR1, 'Range 3 Sweep gets extra duration headroom over Range 1');
  assert.ok(res.kenDurR3 >= 0.90, 'Ken Range 3 Sweep gives full flare slide generous pacing');

  // Non-Ryu/Ken standees stay under the standard 210px reach bridge cap
  assert.ok(res.cammyPeakR3 < 260, 'Other standees keep legacy dynamic lunge cap');
});

test('Ryu & Ken Hadoken and Metsu Hadoken use lore-differentiated poses, palm sockets, VFX, and Critical/Exceeded upgrades', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const ryuWindupSpec = getStandeeFrameSpec('ryu', 'hadoken_windup');
    const ryuCastSpec = getStandeeFrameSpec('ryu', 'hadoken_cast');
    const ryuMetsuSpec = getStandeeFrameSpec('ryu', 'metsu_charge');
    const kenWindupSpec = getStandeeFrameSpec('ken', 'hadoken_windup');
    const kenCastSpec = getStandeeFrameSpec('ken', 'hadoken_cast');

    const ryuReveal = resolveStandeeChoreography('ryu', 'hadoken_ryu', 'reveal', { exceeded: false });
    const kenReveal = resolveStandeeChoreography('ken', 'hadoken_ken', 'reveal', { exceeded: false });
    const metsuReveal = resolveStandeeChoreography('ryu', 'metsu_hadoken', 'reveal', { exceeded: false });

    const ryuHitNorm = resolveStandeeChoreography('ryu', 'hadoken_ryu', 'hit_attack', { rangeSpaces: 4, damageDealt: 4, exceeded: false, criticalPaid: false });
    const ryuHitCrit = resolveStandeeChoreography('ryu', 'hadoken_ryu', 'hit_attack', { rangeSpaces: 4, damageDealt: 4, exceeded: false, criticalPaid: true });
    const kenHitNorm = resolveStandeeChoreography('ken', 'hadoken_ken', 'hit_attack', { rangeSpaces: 4, damageDealt: 4, exceeded: false, criticalPaid: false });
    const kenHitCrit = resolveStandeeChoreography('ken', 'hadoken_ken', 'hit_attack', { rangeSpaces: 4, damageDealt: 6, exceeded: false, criticalPaid: true });
    const metsuHit = resolveStandeeChoreography('ryu', 'metsu_hadoken', 'hit_attack', { rangeSpaces: 4, damageDealt: 7, exceeded: false });

    const ryuWhiff = resolveStandeeChoreography('ryu', 'hadoken_ryu', 'range', { hitLanded: false, rangeSpaces: 2 });
    const kenWhiff = resolveStandeeChoreography('ken', 'hadoken_ken', 'range', { hitLanded: false, rangeSpaces: 2 });
    const metsuWhiff = resolveStandeeChoreography('ryu', 'metsu_hadoken', 'range', { hitLanded: false, rangeSpaces: 2 });

    const metsuSeq = [0.04, 0.18, 0.35, 0.92].map(u => StandeeRigMath.resolveActiveFrameKey(metsuHit, u));
    const kenSeq = [0.04, 0.25, 0.90].map(u => StandeeRigMath.resolveActiveFrameKey(kenHitNorm, u));
    const ryuSeq = [0.04, 0.25, 0.90].map(u => StandeeRigMath.resolveActiveFrameKey(ryuHitNorm, u));

    const ryuPalette = HitParticleEngine.classifyHitTier({ kind: 'hit', cardKey: 'hadoken_ryu', cardName: 'Hadoken', damage: 4 });
    const kenPalette = HitParticleEngine.classifyHitTier({ kind: 'hit', cardKey: 'hadoken_ken', cardName: 'Hadoken', damage: 4 });
    const metsuPalette = HitParticleEngine.classifyHitTier({ kind: 'hit', cardKey: 'metsu_hadoken', cardName: 'Metsu Hadoken', cardType: 'ultra', damage: 7 });

    return {
      ryuWindupSpec, ryuCastSpec, ryuMetsuSpec, kenWindupSpec, kenCastSpec,
      ryuReveal, kenReveal, metsuReveal,
      ryuHitNorm, ryuHitCrit, kenHitNorm, kenHitCrit, metsuHit,
      ryuWhiff, kenWhiff, metsuWhiff,
      metsuSeq, kenSeq, ryuSeq,
      ryuPalette, kenPalette, metsuPalette,
    };
  })()`, ctx);

  // Dedicated art assets & calibrated palm sockets (Ken hip coil normX < 0.35 vs cast > 0.80)
  assert.equal(res.ryuWindupSpec.src, '/assets/standees/ryu_hadoken_windup.webp');
  assert.equal(res.ryuCastSpec.src, '/assets/standees/ryu_hadoken_cast.webp');
  assert.equal(res.ryuMetsuSpec.src, '/assets/standees/ryu_metsu_charge.webp');
  assert.equal(res.kenWindupSpec.src, '/assets/standees/ken_hadoken_windup.webp');
  assert.equal(res.kenCastSpec.src, '/assets/standees/ken_hadoken_cast.webp');
  assert.ok(res.kenWindupSpec.uvSockets.leadHand.normX < 0.38, 'Ken hip-coiled windup anchors flame orb back at his hip');
  assert.ok(res.kenCastSpec.uvSockets.leadHand.normX > 0.80, 'Ken cast snaps both palms forward');
  assert.ok(res.ryuCastSpec.uvSockets.leadHand.normX > 0.80, 'Ryu cast thrusts both palms forward');

  // Reveal charge poses & distinct lore VFX
  assert.equal(res.ryuReveal.frameKey, 'hadoken_windup');
  assert.equal(res.ryuReveal.vfx.type, 'ryu_hadoken_charge');
  assert.equal(res.kenReveal.frameKey, 'hadoken_windup');
  assert.equal(res.kenReveal.vfx.type, 'ken_hadoken_charge');
  assert.equal(res.metsuReveal.frameKey, 'metsu_charge');
  assert.equal(res.metsuReveal.vfx.type, 'ryu_metsu_charge');

  // Frame sequences progress cleanly from windup/charge -> cast -> idle
  assert.deepEqual(Array.from(res.ryuSeq), ['hadoken_windup', 'hadoken_cast', 'idle']);
  assert.deepEqual(Array.from(res.kenSeq), ['hadoken_windup', 'hadoken_cast', 'idle']);
  assert.deepEqual(Array.from(res.metsuSeq), ['metsu_charge', 'hadoken_windup', 'hadoken_cast', 'idle']);

  // Lore differentiation: styles, Denjin on Ryu Critical (+2 Speed -> faster travel), Blaze on Ken Critical (+2 Power -> bigger inferno), Metsu beam
  assert.equal(res.ryuHitNorm.projectile.style, 'cyan_hadoken');
  assert.equal(res.ryuHitNorm.projectile.denjinCharged, false);
  assert.equal(res.ryuHitCrit.projectile.denjinCharged, true);
  assert.ok(res.ryuHitCrit.projectile.travelDuration < res.ryuHitNorm.projectile.travelDuration, 'Ryu Critical Hadoken (+2 Speed) travels faster with Denjin charge');

  assert.equal(res.kenHitNorm.projectile.style, 'fire_hadoken');
  assert.equal(res.kenHitNorm.projectile.blazeCharged, false);
  assert.equal(res.kenHitCrit.projectile.blazeCharged, true);
  assert.ok(res.kenHitCrit.projectile.radius > res.kenHitNorm.projectile.radius, 'Ken Critical Hadoken (+2 Power) flares larger into Inferno Hadoken');

  assert.equal(res.metsuHit.projectile.style, 'metsu_denjin');
  assert.ok(res.metsuHit.projectile.beamWidth >= 48, 'Metsu Hadoken fires a thick sustained plasma beam');
  assert.ok(res.metsuHit.projectile.radius > res.ryuHitNorm.projectile.radius + 10, 'Metsu Hadoken mega-wave dwarfs standard Hadoken');
  assert.equal(res.metsuHit.vfx.type, 'ryu_metsu_muzzle');
  assert.equal(res.ryuHitNorm.vfx.type, 'ryu_hadoken_muzzle');
  assert.equal(res.kenHitNorm.vfx.type, 'ken_hadoken_muzzle');

  // Whiff sequences preserve dedicated poses & whiff flag
  assert.equal(res.ryuWhiff.frameKey, 'hadoken_cast');
  assert.equal(res.ryuWhiff.projectile.whiff, true);
  assert.equal(res.kenWhiff.frameKey, 'hadoken_cast');
  assert.equal(res.kenWhiff.projectile.whiff, true);
  assert.equal(res.metsuWhiff.frameKey, 'hadoken_cast');
  assert.equal(res.metsuWhiff.projectile.whiff, true);

  // HitParticleEngine lore palettes & Metsu headline
  assert.equal(res.ryuPalette.palette.primary, '#38bdf8');
  assert.equal(res.kenPalette.palette.primary, '#ff5a1f');
  assert.equal(res.metsuPalette.palette.primary, '#6366f1');
  assert.equal(res.metsuPalette.headline, 'METSU HADOKEN!!');
  assert.equal(res.metsuPalette.isProjectile, true);
});

test('Golden Axe Quartet standees enforce Zero Baked-In VFX policy, calibrated weaponTip sockets, scale hierarchy, weapon Normals/Specials, and 8 thematic Ultra spell choreographies', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const gaKeys = ['axbattler', 'tyris', 'gilius', 'deathadder'];
    const specs = gaKeys.map(k => ({
      key: k,
      spec: getStandeeSpec(k),
      idleFrame: getStandeeFrameSpec(k, 'idle'),
    }));

    // Weapon-based Normals (Sweep, Cross, Assault, Dive, Spike, Block)
    const axSweep = resolveStandeeChoreography('axbattler', 'sweep', 'hit_attack', { damageDealt: 6, exceeded: false });
    const tyrisCross = resolveStandeeChoreography('tyris', 'cross', 'hit_attack', { damageDealt: 3, exceeded: false });
    const tyrisCrossAfter = resolveStandeeChoreography('tyris', 'cross', 'after', { exceeded: false });
    const giliusAssault = resolveStandeeChoreography('gilius', 'assault', 'hit_attack', { damageDealt: 4, exceeded: false });
    const deathadderSpike = resolveStandeeChoreography('deathadder', 'spike', 'hit_attack', { damageDealt: 5, exceeded: false });
    const axBlock = resolveStandeeChoreography('axbattler', 'block', 'hit_attack', { damageDealt: 0 });

    // Ranged Spell / Shockwave Specials (Hit + Whiff)
    const tyrisBoltHit = resolveStandeeChoreography('tyris', 'tyris_ember_bolt', 'hit_attack', { damageDealt: 4, rangeSpaces: 3 });
    const tyrisBoltWhiff = resolveStandeeChoreography('tyris', 'tyris_ember_bolt', 'range', { hitLanded: false });
    const daWaveHit = resolveStandeeChoreography('deathadder', 'deathadder_golden_axe_shockwave', 'hit_attack', { damageDealt: 5, rangeSpaces: 3 });
    const daWaveWhiff = resolveStandeeChoreography('deathadder', 'deathadder_golden_axe_shockwave', 'range', { hitLanded: false });
    const axTremor = resolveStandeeChoreography('axbattler', 'ax_earth_tremor', 'hit_attack', { damageDealt: 5 });

    // Exceed Awakening battle cries
    const exceeds = gaKeys.map(k => resolveStandeeChoreography(k, null, 'exceed', { exceeded: true }));

    // All 8 Thematic Ultra Spells
    const ultras = {
      axVolcano: resolveStandeeChoreography('axbattler', 'ax_volcano_eruption', 'hit_attack', { damageDealt: 6, rangeSpaces: 3 }),
      axEarthshaker: resolveStandeeChoreography('axbattler', 'ax_earthshaker', 'hit_attack', { damageDealt: 7, rangeSpaces: 2 }),
      tyrisPillars: resolveStandeeChoreography('tyris', 'tyris_fire_pillars', 'hit_attack', { damageDealt: 6, rangeSpaces: 3 }),
      tyrisDragon: resolveStandeeChoreography('tyris', 'tyris_dragons_breath', 'hit_attack', { damageDealt: 8, rangeSpaces: 4 }),
      giliusBolt: resolveStandeeChoreography('gilius', 'gilius_thunder_bolt', 'hit_attack', { damageDealt: 5, rangeSpaces: 2 }),
      giliusWrath: resolveStandeeChoreography('gilius', 'gilius_thunderheads_wrath', 'hit_attack', { damageDealt: 7, rangeSpaces: 2 }),
      daJudgment: resolveStandeeChoreography('deathadder', 'deathadder_crushing_judgment', 'hit_attack', { damageDealt: 7, rangeSpaces: 1 }),
      daWrath: resolveStandeeChoreography('deathadder', 'deathadder_wrath_of_the_golden_axe', 'hit_attack', { damageDealt: 9, rangeSpaces: 1 }),
    };

    return {
      specs,
      axSweep,
      tyrisCross,
      tyrisCrossAfter,
      giliusAssault,
      deathadderSpike,
      axBlock,
      tyrisBoltHit,
      tyrisBoltWhiff,
      daWaveHit,
      daWaveWhiff,
      axTremor,
      exceeds,
      ultras,
    };
  })()`, ctx);

  // Every Golden Axe standee enforces procedural_exceed_only, right nativeFacing, and calibrated weaponTip UV sockets
  for (const entry of res.specs) {
    assert.ok(entry.spec, `${entry.key} standee spec registered`);
    assert.equal(entry.spec.nativeFacing, 'right');
    assert.equal(entry.spec.vfxPolicy, 'procedural_exceed_only');
    assert.equal(entry.spec.src, `/assets/standees/${entry.key}_standee.webp`);
    assert.ok(entry.idleFrame && entry.idleFrame.uvSockets && entry.idleFrame.uvSockets.weaponTip, `${entry.key} has calibrated weaponTip UV socket`);
    assert.ok(entry.idleFrame.uvSockets.weaponTip.normX >= 0.80, `${entry.key} weaponTip extends forward`);
  }

  // Canonical arcade height hierarchy: stocky dwarf Gilius < agile Tyris < barbarian Ax Battler < towering boss Death Adder
  const hMap = Object.fromEntries(res.specs.map((e: any) => [e.key, e.spec.heightScale]));
  assert.ok(hMap.gilius < hMap.tyris, 'Gilius is shorter than Tyris');
  assert.ok(hMap.tyris < hMap.axbattler, 'Tyris is slightly sleeker than Ax Battler');
  assert.ok(hMap.axbattler < hMap.deathadder, 'Death Adder towers over Ax Battler');

  // Weapon-based Normals
  assert.equal(res.axSweep.poseKind, 'ax_low_broadsword_sweep');
  assert.equal(res.axSweep.vfx.type, 'ga_weapon_slash');
  assert.equal(res.tyrisCross.poseKind, 'tyris_cross_saber_cut');
  assert.equal(res.tyrisCrossAfter.poseKind, 'tyris_amazon_backvault');
  assert.equal(res.giliusAssault.poseKind, 'gilius_assault_axe_chop');
  assert.equal(res.deathadderSpike.poseKind, 'deathadder_golden_axe_pierce');
  assert.equal(res.axBlock.poseKind, 'ax_broadsword_guard');

  // Ranged Spell / Shockwave Specials
  assert.equal(res.tyrisBoltHit.projectile.style, 'ga_ember_bolt');
  assert.equal(res.tyrisBoltWhiff.projectile.whiff, true);
  assert.equal(res.daWaveHit.projectile.style, 'ga_golden_shockwave');
  assert.equal(res.daWaveWhiff.projectile.whiff, true);
  assert.equal(res.axTremor.vfx.type, 'ga_earth_tremor');

  // Distinct Exceed Battle Cries
  assert.equal(res.exceeds[0].battleCry, "EARTHSHAKER'S MIGHT!!");
  assert.equal(res.exceeds[1].battleCry, "DRAGON QUEEN'S FLAME!!");
  assert.equal(res.exceeds[2].battleCry, "THUNDERHEAD'S STAND!!");
  assert.equal(res.exceeds[3].battleCry, 'POWER OF THE GOLDEN AXE!!');

  // All 8 Thematic Ultra Spells use dedicated procedural VFX and ultra shake/hitstop
  const expectedUltras: Record<string, string> = {
    axVolcano: 'ga_volcano_eruption',
    axEarthshaker: 'ga_earthshaker',
    tyrisPillars: 'ga_fire_pillars',
    tyrisDragon: 'ga_dragons_breath',
    giliusBolt: 'ga_thunder_bolt',
    giliusWrath: 'ga_thunderheads_wrath',
    daJudgment: 'ga_crushing_judgment',
    daWrath: 'ga_wrath_of_the_golden_axe',
  };
  for (const [k, vfxType] of Object.entries(expectedUltras)) {
    const u = res.ultras[k];
    assert.equal(u.vfx.type, vfxType, `${k} uses thematic spell VFX ${vfxType}`);
    assert.equal(u.vfx.isUltra, true, `${k} is marked as Ultra VFX`);
    assert.equal(u.shake, 'ultra', `${k} triggers ultra screen shake`);
    assert.ok(u.hitstopSec >= 0.22, `${k} triggers full Ultra hitstop`);
  }

  // Arcade-faithful hero Ultra startup: spell_channel Action Frame + hovering blue Magic Pots matching Gauge cost
  const expectedHeroPots: Record<string, number> = {
    giliusBolt: 1,
    axVolcano: 2,
    tyrisPillars: 2,
    giliusWrath: 2,
    axEarthshaker: 3,
    tyrisDragon: 4,
  };
  for (const [k, potCount] of Object.entries(expectedHeroPots)) {
    const u = res.ultras[k];
    assert.equal(u.frameKey, 'spell_channel', `${k} uses raised-arm spell_channel Action Frame`);
    assert.equal(u.isCaster, true, `${k} uses caster stance`);
    assert.ok(u.lungePx <= 0, `${k} stays planted as caster (lungePx <= 0)`);
    assert.equal(u.vfx.magicPotCount, potCount, `${k} displays ${potCount} hovering blue Magic Pot(s)`);
    assert.equal(u.wholeSpinRad || 0, 0, `${k} has no non-arcade axe spin`);
  }
});


test('Visual profiles, Death Adder boss scale, VFX Escalation Law, phase fills, Metsu socket, VFX exhaustiveness, and Playback regressions', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const allKeys = Object.keys(FIGHTER_STANDEES);
    const profiles = {};
    for (const k of allKeys) {
      profiles[k] = getStandeeVisualProfile(k);
    }
    const defaultProfile = getStandeeVisualProfile('__nonexistent__');
    const daScale = FIGHTER_STANDEES.deathadder.heightScale;
    const zangiefScale = FIGHTER_STANDEES.zangief.heightScale;
    const axScale = FIGHTER_STANDEES.axbattler.heightScale;
    const metsuLeadNormX = FIGHTER_STANDEES.ryu.frames.metsu_charge.uvSockets.leadHand.normX;
    const metsuRearNormX = FIGHTER_STANDEES.ryu.frames.metsu_charge.uvSockets.rearHand.normX;

    // VFX Escalation Law: Innate Golden Axe elemental specials report isExceeded: false + innateElemental: true
    const tyrisBoltInnate = resolveStandeeChoreography('tyris', 'tyris_ember_bolt', 'hit_attack', { exceeded: false });
    const tyrisBoltExceeded = resolveStandeeChoreography('tyris', 'tyris_ember_bolt', 'hit_attack', { exceeded: true });
    const giliusBraceInnate = resolveStandeeChoreography('gilius', 'gilius_storm_brace', 'hit_attack', { exceeded: false });
    const daOverheadInnate = resolveStandeeChoreography('deathadder', 'deathadder_golden_axe_overhead', 'hit_attack', { exceeded: false });
    const daWaveInnate = resolveStandeeChoreography('deathadder', 'deathadder_golden_axe_shockwave', 'hit_attack', { exceeded: false });

    // Phase-gap coverage
    const daMoveAdv = resolveStandeeChoreography('deathadder', null, 'move', { moveKind: 'advance', spacesMoved: 2 });
    const daMoveRet = resolveStandeeChoreography('deathadder', null, 'move', { moveKind: 'retreat', spacesMoved: 2 });
    const daAssaultBefore = resolveStandeeChoreography('deathadder', 'assault', 'before', {});
    const daDiveBefore = resolveStandeeChoreography('deathadder', 'dive', 'before', { sideSwapped: true });
    const axDiveBefore = resolveStandeeChoreography('axbattler', 'dive', 'before', {});
    const tyrisAssaultBefore = resolveStandeeChoreography('tyris', 'assault', 'before', {});
    const giliusBlockDefend = resolveStandeeChoreography('gilius', 'block', 'hit_defend', { damage: 0 });
    const daBlockDefend = resolveStandeeChoreography('deathadder', 'block', 'hit_defend', { damage: 0 });
    const ryuShoryuBefore = resolveStandeeChoreography('ryu', 'shoryuken_ryu', 'before', { criticalPaid: true });
    const kenKneeBefore = resolveStandeeChoreography('ken', 'knee_bash', 'before', { criticalPaid: true });
    const ryuMetsuAfter = resolveStandeeChoreography('ryu', 'metsu_hadoken', 'after', {});

    // Exhaustive VFX type sweep across Ryu, Ken, and Golden Axe (all cards, phases, innate + exceeded)
    const cardLists = {
      ryu: ['grasp','cross','assault','dive','spike','sweep','focus','block','hadoken_ryu','shoryuken_ryu','tatsumaki_ryu','donkey_kick','one_inch_punch','metsu_hadoken','metsu_shoryuken'],
      ken: ['grasp','cross','assault','dive','spike','sweep','focus','block','hadoken_ken','shoryuken_ken','tatsumaki_ken','axe_kick','knee_bash','guren_senpukyaku','shinryuken'],
      axbattler: ['grasp','cross','assault','dive','spike','sweep','focus','block','ax_broadsword_slash','ax_flying_tackle','ax_chicken_leg_bizarrian','ax_earth_tremor','ax_barbarian_parry','ax_volcano_eruption','ax_earthshaker'],
      tyris: ['grasp','cross','assault','dive','spike','sweep','focus','block','tyris_amazon_saber','tyris_red_dragon_mount','tyris_ember_bolt','tyris_flame_ward','tyris_magic_potion','tyris_fire_pillars','tyris_dragons_breath'],
      gilius: ['grasp','cross','assault','dive','spike','sweep','focus','block','gilius_battle_axe_cleave','gilius_dwarven_headbutt','gilius_iron_beard_overhead','gilius_dwarven_tackle','gilius_storm_brace','gilius_thunder_bolt','gilius_thunderheads_wrath'],
      deathadder: ['grasp','cross','assault','dive','spike','sweep','focus','block','deathadder_golden_axe_overhead','deathadder_tyrants_choke_slam','deathadder_axe_shoulder_charge','deathadder_golden_axe_shockwave','deathadder_iron_march','deathadder_crushing_judgment','deathadder_wrath_of_the_golden_axe'],
    };
    const vfxTypes = new Set();
    for (const [charKey, cards] of Object.entries(cardLists)) {
      for (const exc of [false, true]) {
        for (const c of cards) {
          for (const ph of ['reveal', 'before', 'range', 'hit_attack', 'hit_defend', 'after']) {
            const ch = resolveStandeeChoreography(charKey, c, ph, {
              exceeded: exc,
              hitLanded: ph !== 'range',
              damage: ph === 'hit_defend' ? 3 : 4,
              fromWildSwing: ph === 'reveal' && c === 'grasp',
              sideSwapped: c === 'dive',
              criticalPaid: exc,
            });
            if (ch && ch.vfx && ch.vfx.type) vfxTypes.add(ch.vfx.type);
          }
        }
        const m = resolveStandeeChoreography(charKey, null, 'move', { moveKind: 'advance', exceeded: exc, spacesMoved: 2 });
        if (m && m.vfx && m.vfx.type) vfxTypes.add(m.vfx.type);
      }
    }

    // Playback projectile classification
    const tyrisTier = HitParticleEngine.classifyHitTier({ cardKey: 'tyris_ember_bolt', cardType: 'special', damage: 3 });
    const daWaveTier = HitParticleEngine.classifyHitTier({ cardKey: 'deathadder_golden_axe_shockwave', cardType: 'special', damage: 4 });

    return {
      allKeys,
      profiles,
      defaultProfile,
      daScale,
      zangiefScale,
      axScale,
      metsuLeadNormX,
      metsuRearNormX,
      tyrisBoltInnate,
      tyrisBoltExceeded,
      giliusBraceInnate,
      daOverheadInnate,
      daWaveInnate,
      daMoveAdv,
      daMoveRet,
      daAssaultBefore,
      daDiveBefore,
      axDiveBefore,
      tyrisAssaultBefore,
      giliusBlockDefend,
      daBlockDefend,
      ryuShoryuBefore,
      kenKneeBefore,
      ryuMetsuAfter,
      vfxTypes: Array.from(vfxTypes),
      tyrisTier,
      daWaveTier,
    };
  })()`, ctx);

  // Death Adder towering boss scale
  assert.ok(res.daScale >= 1.32, `Death Adder heightScale ${res.daScale} >= 1.32`);
  assert.ok(res.daScale > res.zangiefScale, 'Death Adder towers over Zangief');
  assert.ok(res.daScale > res.axScale, 'Death Adder towers over Ax Battler');

  // Declarative visual profiles & safe neutral fallback (not Ryu cyan)
  for (const k of res.allKeys) {
    assert.ok(res.profiles[k] && res.profiles[k].primary, `${k} has visualProfile.primary`);
    assert.ok(res.profiles[k].trailColor && res.profiles[k].crossupColor && res.profiles[k].boostRingColor, `${k} has trail/crossup/boost colors`);
  }
  assert.notEqual(res.defaultProfile.primary, '#38bdf8', 'unknown fighter fallback is neutral, not Ryu cyan');
  assert.notEqual(res.profiles.axbattler.primary, '#38bdf8');
  assert.notEqual(res.profiles.tyris.primary, '#38bdf8');
  assert.notEqual(res.profiles.deathadder.primary, '#38bdf8');

  // Metsu charge sockets sit on cupped palms
  assert.ok(res.metsuLeadNormX >= 0.80, `metsu_charge leadHand normX=${res.metsuLeadNormX} >= 0.80`);
  assert.ok(res.metsuRearNormX >= 0.78, `metsu_charge rearHand normX=${res.metsuRearNormX} >= 0.78`);

  // VFX Escalation Law
  assert.equal(res.tyrisBoltInnate.vfx.isExceeded, false);
  assert.equal(res.tyrisBoltInnate.vfx.innateElemental, true);
  assert.ok(res.tyrisBoltInnate.vfx.visualIntensity < 1.0);
  assert.equal(res.tyrisBoltExceeded.vfx.isExceeded, true);
  assert.equal(res.tyrisBoltExceeded.vfx.visualIntensity, 1.0);
  assert.equal(res.giliusBraceInnate.vfx.isExceeded, false);
  assert.equal(res.giliusBraceInnate.vfx.innateElemental, true);
  assert.equal(res.daOverheadInnate.vfx.isExceeded, false);
  assert.equal(res.daOverheadInnate.vfx.innateElemental, true);
  assert.equal(res.daWaveInnate.vfx.isExceeded, false);
  assert.equal(res.daWaveInnate.vfx.innateElemental, true);

  // Phase gaps closed
  assert.equal(res.daMoveAdv.poseKind, 'deathadder_boss_stomp');
  assert.equal(res.daMoveRet.poseKind, 'deathadder_boss_retreat');
  assert.equal(res.daAssaultBefore.poseKind, 'deathadder_menacing_march');
  assert.equal(res.daDiveBefore.poseKind, 'deathadder_crashing_slam_hop');
  assert.equal(res.axDiveBefore.poseKind, 'ax_broadsword_lunge');
  assert.equal(res.tyrisAssaultBefore.poseKind, 'tyris_saber_dash');
  assert.equal(res.giliusBlockDefend.poseKind, 'gilius_axe_iron_guard');
  assert.equal(res.daBlockDefend.poseKind, 'deathadder_golden_axe_guard');
  assert.equal(res.ryuShoryuBefore.poseKind, 'dragon_step_approach');
  assert.equal(res.kenKneeBefore.poseKind, 'knee_rush_approach');
  assert.equal(res.ryuMetsuAfter.poseKind, 'metsu_followup_step');

  // Exhaustive VFX type handling check against standee-stage.js source
  const stageSrc = fs.readFileSync(path.join(ROOT, 'game', 'standee-stage.js'), 'utf8');
  for (const vt of res.vfxTypes) {
    assert.ok(
      stageSrc.includes(`'${vt}'`) || stageSrc.includes(`"${vt}"`),
      `standee-stage.js handles emitted VFX type '${vt}'`
    );
  }
  assert.ok(stageSrc.includes("v.type === 'wild_swing_hazard'"), 'wild_swing_hazard has explicit render handler');
  assert.ok(!stageSrc.includes('a_uv1'), 'unused WebGL2 attribute a_uv1 removed');
  assert.ok(stageSrc.includes('spawnStageVfx(actorId, choreo.vfx'), 'OnStrikePhase range whiff dispatches spawnStageVfx');
  assert.ok(stageSrc.includes("socketKind === 'head'"), 'getFighterHitPoint handles head socket');

  // Playback classification & timing checks
  assert.equal(res.tyrisTier.isProjectile, true, 'tyris_ember_bolt classified as projectile hit');
  assert.equal(res.daWaveTier.isProjectile, true, 'deathadder_golden_axe_shockwave classified as projectile hit');
  assert.notEqual(res.tyrisTier.palette.primary, '#38bdf8', 'tyris_ember_bolt palette is not Ryu cyan');
  assert.notEqual(res.daWaveTier.palette.primary, '#38bdf8', 'deathadder_golden_axe_shockwave palette is not Ryu cyan');

  const playbackSrc = fs.readFileSync(path.join(ROOT, 'game', 'playback.js'), 'utf8');
  assert.ok(playbackSrc.includes('isGaUltraStep'), 'playback.js handles Golden Axe Ultra hit delays');
  assert.ok(playbackSrc.includes('isGaProjectileStep'), 'playback.js handles Golden Axe projectile hit delays');
});

test('Next-gen standee rework invariants: 8x10 mesh, breakout frames, rigid weapon, Verlet, Sakurai hitstop, Stage Summons & Superfreeze', () => {
  const ctx = loadGameSandbox();
  const stageSrc = fs.readFileSync(path.join(ROOT, 'game', 'standee-stage.js'), 'utf8');
  const engineSrc = fs.readFileSync(path.join(ROOT, 'game', 'engine.js'), 'utf8');
  const playbackSrc = fs.readFileSync(path.join(ROOT, 'game', 'playback.js'), 'utf8');

  // 8x10 WebGL2 deformable mesh constants
  assert.ok(stageSrc.includes('const GRID_COLS = 8;'), 'GRID_COLS is 8');
  assert.ok(stageSrc.includes('const GRID_ROWS = 10;'), 'GRID_ROWS is 10');
  assert.ok(stageSrc.includes('const VERTEX_COUNT = VERTEX_COLS * VERTEX_ROWS; // 99'), '99 vertices');
  assert.ok(stageSrc.includes('const INDEX_COUNT = GRID_COLS * GRID_ROWS * 6; // 480'), '480 indices');
  assert.ok(stageSrc.includes('const TRAIL_SAMPLES = 8;'), 'TRAIL_SAMPLES ring buffer');
  assert.ok(stageSrc.includes('const MAX_BATTLE_SCARS = 6;'), 'MAX_BATTLE_SCARS capped at 6');
  assert.ok(stageSrc.includes('superfreezeSeq') && !playbackSrc.includes('superfreezeSeq'), 'Superfreeze lives strictly on standee-stage.js (#standee-stage-root)');
  assert.ok(stageSrc.includes('if (payload && payload.skipped)') && stageSrc.includes('clearBattleScars()'), 'Skip clears Superfreeze & battle scars');
  assert.ok(stageSrc.includes('!f.isAttackerInHitstop'), 'Asymmetric Sakurai hitstop freezes attacker at 0px');
  assert.ok(engineSrc.includes('stunned: isStunnedOnHit'), 'engine.js emits decoupled stunned boolean');
  assert.ok(engineSrc.includes('wallSlammed = {'), 'engine.js emits wallSlammed telemetry');
  assert.ok(engineSrc.includes("engine._activeMoveTelemetryKind = 'throw'"), 'engine.js tags Grasp throws');

  const res = vm.runInContext(`(() => {
    const ryu = getStandeeSpec('ryu');
    const tyris = getStandeeSpec('tyris');
    const framesToCheck = [];
    for (const [fKey, fSpec] of Object.entries(ryu.frames || {})) framesToCheck.push({ who: 'ryu', fKey, fSpec });
    for (const [fKey, fSpec] of Object.entries(tyris.frames || {})) framesToCheck.push({ who: 'tyris', fKey, fSpec });

    const ryuIdleW = StandeeRigMath.resolveFrameRenderWidth('ryu', 'idle', 200, ryu.aspectRatio);
    const ryuSweepW = StandeeRigMath.resolveFrameRenderWidth('ryu', 'sweep_active', 200, ryu.aspectRatio);
    const tyrisIdleW = StandeeRigMath.resolveFrameRenderWidth('tyris', 'idle', 200, tyris.aspectRatio);
    const tyrisExtW = StandeeRigMath.resolveFrameRenderWidth('tyris', 'strike_extend', 200, tyris.aspectRatio);

    // Tier 1 rigid sword blade length preservation under crouch/lean
    const tidle = tyris.frames.idle;
    const gUv = tidle.uvSockets.weaponGrip;
    const tUv = tidle.uvSockets.weaponTip;
    const pUv = tidle.uvSockets.weaponPommel;
    const wIdle = 200 * (tidle.calibration.width / tidle.calibration.height);
    const baseLen = Math.hypot((tUv.normX - gUv.normX) * wIdle, (gUv.h - tUv.h) * 200);
    const wr = { gripUv: gUv, tipUv: tUv, pommelUv: pUv, radiusUv: 0.16 };
    const p1 = { anchorXRatio: tidle.calibration.anchorXRatio, footBottomRatio: tidle.calibration.footBottomRatio, width: wIdle, height: 200, anchorX: 100, groundY: 300, facingScale: 1, spine: { dx: 12, dy: 8, rotRad: 0.18, scaleX: 1.08 }, spring: { scaleX: 1.12, scaleY: 0.88 }, torsoTorqueRad: 0.22, weaponRig: wr };
    const gOut = StandeeRigMath.computeDeformedMeshVertex(gUv.normX, gUv.h, p1, {});
    const tOut = StandeeRigMath.computeDeformedMeshVertex(tUv.normX, tUv.h, p1, {});
    const defLen = Math.hypot(tOut.x - gOut.x, tOut.y - gOut.y);
    const bladeDeltaPct = Math.abs(defLen - baseLen) / baseLen * 100;

    // Verlet zero-GC pause during hitstop & feet pinned
    const strip = StandeeRigMath.createVerletStrip(3);
    StandeeRigMath.stepVerletStrip(strip, 100, 100, 120, 0, 1, 0.016, 180, 0.72, 0);
    const n2Before = strip.nodes[2].x;
    StandeeRigMath.stepVerletStrip(strip, 120, 100, 120, 0, 1, 0.016, 180, 0.72, 0.1);
    const verletPaused = strip.nodes[2].x === n2Before;
    const footOut = StandeeRigMath.computeDeformedMeshVertex(0.5, 0.0, { anchorXRatio: 0.5, footBottomRatio: 1.0, width: 150, height: 200, anchorX: 100, groundY: 300, facingScale: 1, spine: { dx: 20, dy: 20, rotRad: 0.2, scaleX: 1.2 }, verletZone: ryu.verletZone, verletDeltaX: 10, verletDeltaY: 10 }, {});

    // Altitude shadow/reflection monotonicity
    const a0 = StandeeRigMath.computeAltitudeShadow(0);
    const a60 = StandeeRigMath.computeAltitudeShadow(60);
    const a120 = StandeeRigMath.computeAltitudeShadow(120);

    // Speed-scaled startup & movementImmune & Tyris Caster lungePx <= 0 & Stage Summons
    const fastCh = resolveStandeeChoreography('ryu', 'cross', 'hit_attack', { cardStats: { spd: 7, range: [1, 2] } });
    const heavyCh = resolveStandeeChoreography('ryu', 'sweep', 'hit_attack', { cardStats: { spd: 2, range: [1, 3] } });
    const dbCh = resolveStandeeChoreography('tyris', 'tyris_dragons_breath', 'hit_attack', {});
    const fpCh = resolveStandeeChoreography('tyris', 'tyris_fire_pillars', 'hit_attack', {});
    const ebCh = resolveStandeeChoreography('tyris', 'tyris_ember_bolt', 'hit_attack', {});
    const fwCh = resolveStandeeChoreography('tyris', 'tyris_flame_ward', 'hit_attack', {});
    const mpCh = resolveStandeeChoreography('tyris', 'tyris_magic_potion', 'hit_attack', {});
    const rdmCh = resolveStandeeChoreography('tyris', 'tyris_red_dragon_mount', 'hit_attack', {});
    const stunImmCh = resolveStandeeChoreography('ryu', 'focus', 'hit_defend', { damageDealt: 6, effectiveGuard: 2, guardBroken: true, stunned: false });
    const izLow = resolveStandeeChoreography('ryu', 'idle', 'hit_defend', { damageDealt: 5, stunned: true, impactZone: 'low' });
    const izUp = resolveStandeeChoreography('ryu', 'idle', 'hit_defend', { damageDealt: 5, stunned: true, impactZone: 'uppercut' });
    const izOver = resolveStandeeChoreography('ryu', 'idle', 'hit_defend', { damageDealt: 5, stunned: true, impactZone: 'overhead' });
    const wallCh = resolveStandeeChoreography('ryu', 'idle', 'hit_defend', { damageDealt: 5, stunned: true, wallSlammed: { targetId: 'p2', edgeSpace: 8, excessSpaces: 2 } });

    return {
      ryuStyle: ryu.combatStyle,
      tyrisStyle: tyris.combatStyle,
      framesToCheck: framesToCheck.map(x => ({ who: x.who, fKey: x.fKey, w: x.fSpec.calibration.width, h: x.fSpec.calibration.height, anchorXRatio: x.fSpec.calibration.anchorXRatio })),
      ryuIdleW, ryuSweepW, tyrisIdleW, tyrisExtW,
      bladeDeltaPct, verletPaused, footY: footOut.y,
      a0, a60, a120,
      fastTriggerU: fastCh.hitstopTriggerU,
      heavyTriggerU: heavyCh.hitstopTriggerU,
      dbCh: { lungePx: dbCh.lungePx, stageSummon: dbCh.stageSummon, sf: !!dbCh.superfreeze },
      fpCh: { lungePx: fpCh.lungePx, sf: !!fpCh.superfreeze },
      ebCh: { lungePx: ebCh.lungePx },
      fwCh: { lungePx: fwCh.lungePx },
      mpCh: { lungePx: mpCh.lungePx, stageSummon: mpCh.stageSummon },
      rdmCh: { lungePx: rdmCh.lungePx, stageSummon: rdmCh.stageSummon },
      stunImmPose: stunImmCh.poseKind,
      izLowDy: izLow.waist.rotRad,
      izUpHop: izUp.hopHeight,
      izOverDy: izOver.pelvis.dy,
      wallType: wallCh.vfx && wallCh.vfx.type,
    };
  })()`, ctx);

  assert.equal(res.ryuStyle, 'ansatsuken_karate');
  assert.equal(res.tyrisStyle, 'sword_and_sorcery');
  for (const f of res.framesToCheck) {
    assert.ok(f.h <= 640, `${f.who}:${f.fKey} height ${f.h} <= 640`);
    assert.ok(f.w <= 1024, `${f.who}:${f.fKey} width ${f.w} <= 1024`);
    assert.ok(f.anchorXRatio >= 0.30 && f.anchorXRatio <= 0.70, `${f.who}:${f.fKey} anchorXRatio ${f.anchorXRatio} in [0.30, 0.70]`);
  }
  assert.ok(res.ryuSweepW > res.ryuIdleW, 'ryu_sweep breakout frame renders wider than portrait idle');
  assert.ok(res.tyrisExtW > res.tyrisIdleW, 'tyris_strike_extend breakout frame renders wider than portrait idle');
  assert.ok(res.bladeDeltaPct < 2.0, `Tyris rigid blade length delta ${res.bladeDeltaPct.toFixed(2)}% < 2%`);
  assert.equal(res.verletPaused, true, 'Verlet pauses during hitstop');
  assert.ok(res.a0.shadowScale > res.a60.shadowScale && res.a60.shadowScale > res.a120.shadowScale, 'shadowScale monotonic');
  assert.equal(res.a120.reflectionAlpha, 0, 'reflectionAlpha is 0 at alt >= 110');
  assert.ok(res.fastTriggerU < res.heavyTriggerU, 'spd 7 hitstopTriggerU < spd 2');
  assert.ok(res.dbCh.lungePx <= 0 && res.fpCh.lungePx <= 0 && res.ebCh.lungePx <= 0 && res.fwCh.lungePx <= 0 && res.mpCh.lungePx <= 0, 'Tyris Caster moves enforce lungePx <= 0');
  assert.equal(res.dbCh.stageSummon, 'tyris_dragon_head');
  assert.equal(res.dbCh.sf, true);
  assert.equal(res.fpCh.sf, true);
  assert.equal(res.mpCh.stageSummon, 'tyris_magic_potion');
  assert.equal(res.rdmCh.stageSummon, 'tyris_red_dragon_mount');

  // Verify newly added spell_channel frames and tyris_dragon_head Stage Summon specs
  const gaAssets = vm.runInContext(`({
    axSpell: FIGHTER_STANDEES.axbattler.frames.spell_channel,
    giliusSpell: FIGHTER_STANDEES.gilius.frames.spell_channel,
    dragonHead: STAGE_SUMMONS.tyris_dragon_head,
  })`, ctx);
  assert.ok(gaAssets.axSpell && gaAssets.axSpell.calibration && gaAssets.axSpell.uvSockets.head, 'axbattler spell_channel calibrated');
  assert.equal(gaAssets.axSpell.src, '/assets/standees/axbattler_spell_channel.webp');
  assert.ok(gaAssets.giliusSpell && gaAssets.giliusSpell.calibration && gaAssets.giliusSpell.uvSockets.head, 'gilius spell_channel calibrated');
  assert.equal(gaAssets.giliusSpell.src, '/assets/standees/gilius_spell_channel.webp');
  assert.ok(gaAssets.dragonHead && gaAssets.dragonHead.uvSockets && gaAssets.dragonHead.uvSockets.mouth, 'tyris_dragon_head has calibrated mouth socket');
  assert.equal(gaAssets.dragonHead.entryCurve, 'sky_corner_head');
  assert.equal(gaAssets.dragonHead.src, '/assets/standees/summons/tyris_dragon_head.webp');
  assert.ok(res.rdmCh.lungePx > 0, 'Tyris Striker Red Dragon Mount lunges forward');
  assert.equal(res.stunImmPose, 'super_armor_grit', 'stunImmune keeps Track 2 grit even when guardBroken is true');
  assert.ok(res.izLowDy > 0, 'low impactZone pitches torso forward');
  assert.ok(res.izUpHop >= 24, 'uppercut impactZone launches defender airborne');
  assert.ok(res.izOverDy >= 10, 'overhead impactZone crushes pelvis down');
  assert.equal(res.wallType, 'corner_wall_slam');
});

test('Live Engine telemetry (stunned, repositioned throw/push, wallSlammed) and dead-wire stage invariants', () => {
  const ctx = loadGameSandbox();
  const stageSrc = fs.readFileSync(path.join(ROOT, 'game', 'standee-stage.js'), 'utf8');

  // Dead-wire prevention: verify every helper is actually wired into live standee-stage.js
  assert.ok(stageSrc.includes('resolveActiveFrameSize('), 'stage uses per-frame {width, height}');
  assert.ok(stageSrc.includes('f.shadowEl.style.transform'), 'stage updates DOM .standee-shadow from computeAltitudeShadow');
  assert.ok(stageSrc.includes('const sfFrozen = !!(superfreezeSeq && superfreezeSeq.freezeRemaining > 0'), 'Superfreeze actually freezes stage simulation');
  assert.ok(stageSrc.includes('f.choreo.microTremorPx'), 'heavy microTremorPx wired in populateMeshVertices');
  assert.ok(stageSrc.includes('f.choreo.isCaster || (f.choreo.lungePx || 0) <= 0'), 'Caster moves skip forward dynamic lunge');
  assert.ok(stageSrc.includes('hitstopTriggerU: f.choreo.hitstopTriggerU'), 'stage passes hitstopTriggerU into computeDynamicLungeOffset');
  assert.ok(stageSrc.includes('cardStats: attSide && attSide.live'), 'OnStrikeHit passes cardStats into attChoreo');

  const res = vm.runInContext(`(() => {
    // 1. Per-frame heightScale keeps crouched ryu_sweep proportional & wide, Caster lunge <= 0
    const ryuIdleSz = StandeeRigMath.resolveFrameRenderSize('ryu', 'idle', 200, 896 / 1200);
    const ryuSweepSz = StandeeRigMath.resolveFrameRenderSize('ryu', 'sweep_active', 200, 896 / 1200);
    const tyrisIdleSz = StandeeRigMath.resolveFrameRenderSize('tyris', 'idle', 200, 896 / 1200);
    const tyrisExtSz = StandeeRigMath.resolveFrameRenderSize('tyris', 'strike_extend', 200, 896 / 1200);
    const casterLunge = StandeeRigMath.computeDynamicLungeOffset(0.3, -8, 420, false, false, null);
    const casterZero = StandeeRigMath.computeDynamicLungeOffset(0.3, 0, 420, false, false, null);
    const dbCh = resolveStandeeChoreography('tyris', 'tyris_dragons_breath', 'hit_attack', {});

    // 2. Live Engine: stunImmune emits guardBroken: true, stunned: false
    const e1 = new Engine('ryu', 'zangief');
    const p1 = e1.P('p1'); const p2 = e1.P('p2');
    p1.pos = 3; p2.pos = 4;
    e1.silent = false;
    const sweepCard = p1.deck.concat(p1.hand).find(c => c.key === 'sweep');
    const fpbCard = p2.deck.concat(p2.hand).find(c => c.key === 'flying_power_bomb');
    // Put cards cleanly in hand
    const pullCard = (pl, key) => {
      let idx = pl.hand.findIndex(c => c.key === key);
      if (idx !== -1) return pl.hand[idx];
      idx = pl.deck.findIndex(c => c.key === key);
      if (idx !== -1) { const [c] = pl.deck.splice(idx, 1); pl.hand.push(c); return c; }
      return null;
    };
    const rSweep = pullCard(p1, 'sweep');
    const zFpb = pullCard(p2, 'flying_power_bomb');
    p2.boostsInPlay.push({ card: { uid: 'test_imm', name: 'Test Stun Imm', boost: { stunImmune: true, statMods: { grd: -6 } } }, label: 'test' });
    const gen1 = e1.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: rSweep }, defenderSel: { card: zFpb }, gaugePay: {} });
    let n1 = gen1.next();
    while (!n1.done) n1 = gen1.next({});
    const hit1 = (e1.lastStrikeInfo.timeline || []).find(s => s.phase === 'hit' && s.actor === 'p1');

    // 3. Live Engine: Grasp emits repositioned.kind === 'throw'
    const e2 = new Engine('ryu', 'tyris');
    const a2 = e2.P('p1'); const d2 = e2.P('p2');
    a2.pos = 3; d2.pos = 4;
    e2.silent = false;
    const rGrasp = pullCard(a2, 'grasp');
    const tDef2 = pullCard(d2, 'block');
    const gen2 = e2.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: rGrasp }, defenderSel: { card: tDef2 }, gaugePay: {} });
    let n2 = gen2.next();
    while (!n2.done) {
      if (n2.value && n2.value.type === 'grasp_move') n2 = gen2.next({ amount: 2, direction: 'retreat' });
      else n2 = gen2.next({});
    }
    const hit2 = (e2.lastStrikeInfo.timeline || []).find(s => s.phase === 'hit' && s.actor === 'p1');

    // 4. Live Engine: Corner Donkey Kick Push 2 past space 8 emits repositioned.kind === 'push' & wallSlammed
    const e3 = new Engine('ryu', 'tyris');
    const a3 = e3.P('p1'); const d3 = e3.P('p2');
    a3.pos = 6; d3.pos = 7;
    e3.silent = false;
    const rDk = pullCard(a3, 'donkey_kick');
    const tBlock = pullCard(d3, 'block');
    const gen3 = e3.resolveStrikeSteps({ initiator: 'p1', attackerSel: { card: rDk }, defenderSel: { card: tBlock }, gaugePay: {} });
    let n3 = gen3.next();
    while (!n3.done) n3 = gen3.next({});
    const hit3 = (e3.lastStrikeInfo.timeline || []).find(s => s.phase === 'hit' && s.actor === 'p1');

    return {
      ryuIdleSz, ryuSweepSz, tyrisIdleSz, tyrisExtSz,
      casterLunge, casterZero, dbDyn: dbCh.dynamicLunge,
      hit1: hit1 ? { guardBroken: hit1.guardBroken, stunned: hit1.stunned, dealt: hit1.damageDealt, grd: hit1.effectiveGuard } : null,
      hit2: hit2 ? { rep: hit2.repositioned } : null,
      hit3: hit3 ? { rep: hit3.repositioned, wall: hit3.wallSlammed } : null,
    };
  })()`, ctx);

  assert.ok(res.ryuSweepSz.height < res.ryuIdleSz.height, `ryu_sweep height ${res.ryuSweepSz.height} < idle ${res.ryuIdleSz.height}`);
  assert.ok(res.ryuSweepSz.width > res.ryuIdleSz.width, `ryu_sweep width ${res.ryuSweepSz.width} > idle ${res.ryuIdleSz.width}`);
  assert.ok(res.tyrisExtSz.height < res.tyrisIdleSz.height, `tyris_strike_extend height ${res.tyrisExtSz.height} < idle ${res.tyrisIdleSz.height}`);
  assert.ok(res.tyrisExtSz.width > res.tyrisIdleSz.width, `tyris_strike_extend width ${res.tyrisExtSz.width} > idle ${res.tyrisIdleSz.width}`);
  assert.ok(res.casterLunge <= 0 && res.casterZero === 0, 'Caster lunge <= 0 never gets forward reachBridge');
  assert.equal(res.dbDyn, false, 'Tyris Dragon Breath sets dynamicLunge: false');
  assert.ok(res.hit1 && res.hit1.guardBroken === true && res.hit1.stunned === false, `stunImmune hit must emit guardBroken=true, stunned=false (got ${JSON.stringify(res.hit1)})`);
  assert.ok(res.hit2 && res.hit2.rep && res.hit2.rep.kind === 'throw' && res.hit2.rep.spacesMoved >= 1, `Grasp must emit repositioned.kind='throw' (got ${JSON.stringify(res.hit2)})`);
  assert.ok(res.hit3 && res.hit3.rep && res.hit3.rep.kind === 'push', `Donkey Kick must emit repositioned.kind='push' (got ${JSON.stringify(res.hit3)})`);
  assert.ok(res.hit3 && res.hit3.wall && res.hit3.wall.edgeSpace === 8 && res.hit3.wall.excessSpaces === 1, `Corner Donkey Kick Push 2 from 7 must emit wallSlammed at edge 8 excess 1 (got ${JSON.stringify(res.hit3)})`);
});

test('Contact-locked impact, Superfreeze gating, ~2x pacing, socket-targeted lunge, whiff clearance, and Ryu/Tyris frame wiring', () => {
  const ctx = loadGameSandbox();
  const stageSrc = fs.readFileSync(path.join(ROOT, 'game', 'standee-stage.js'), 'utf8');
  const playbackSrc = fs.readFileSync(path.join(ROOT, 'game', 'playback.js'), 'utf8');
  const audioSrc = fs.readFileSync(path.join(ROOT, 'game', 'audio.js'), 'utf8');

  // Architectural / wiring invariants
  assert.ok(stageSrc.includes('const COMBAT_TIME_SCALE = 1.9;'), 'COMBAT_TIME_SCALE is 1.9 (~2x slower default)');
  assert.ok(stageSrc.includes('renderVfxLayer(sfFrozen ? 0 : dt, activeList, dt)'), 'Superfreeze freezes renderVfxLayer simulation');
  assert.ok(stageSrc.includes('pendingContact'), 'StandeeStage defers contact recoil/VFX/audio via pendingContact');
  assert.ok(stageSrc.includes('pendingHitMove'), 'StandeeStage defers Hit Push/Pull/Throw knockback via pendingHitMove');
  assert.ok(stageSrc.includes('holdStunnedUntilBeat'), 'StandeeStage preserves crumple pose smoothly into stunned beat');
  assert.ok(stageSrc.includes('estimateStepDurationMs'), 'StandeeStage exposes estimateStepDurationMs');
  assert.ok(stageSrc.includes('const travelU = Math.max(0, Math.min(1, (t - 0.06) / 0.32));'), 'Tyris Flame Ward & Magic Potion visually travel to victim');
  assert.ok(playbackSrc.includes('StandeeStage.estimateStepDurationMs'), 'StrikePlaybackController uses stage-paced step durations');
  assert.ok(playbackSrc.includes("EventBus.on('OnStrikeContact'"), 'HitParticleEngine listens to OnStrikeContact');
  assert.ok(playbackSrc.includes('compactStun: true'), 'OnGuardBreak uses compactStun when StandeeStage is active');
  assert.ok(!playbackSrc.includes('superfreezeSeq'), 'playback.js never references superfreezeSeq');
  assert.ok(audioSrc.includes("EventBus.on('OnStrikeCast'") && audioSrc.includes("EventBus.on('OnStrikeContact'"), 'audio.js listens to OnStrikeCast and OnStrikeContact');

  const res = vm.runInContext(`(() => {
    const knownCast = EventBus.isKnownEvent('OnStrikeCast');
    const knownContact = EventBus.isKnownEvent('OnStrikeContact');
    const timeScale = StandeeStage.getCombatTimeScale();

    // 1. Socket-targeted lunge: Tyris strike_extend (weaponTip) across Range 1, 2, 3
    const tyrisSpec = getStandeeSpec('tyris');
    const ryuSpec = getStandeeSpec('ryu');
    const victimHalf = 42;
    const h = 180;
    const tyrisTipFwd = StandeeRigMath.computeSocketForwardPx('tyris', 'strike_extend', 'weaponTip', h, tyrisSpec.aspectRatio);
    const tyrisSaber = resolveStandeeChoreography('tyris', 'tyris_amazon_saber', 'hit_attack', { rangeSpaces: 1, distanceToTargetPx: 130 });
    const tyrisContacts = [130, 260, 390].map(dist => {
      const lunge = StandeeRigMath.computeDynamicLungeOffset(tyrisSaber.hitstopTriggerU, tyrisSaber.lungePx, dist, false, false, null, {
        hitstopTriggerU: tyrisSaber.hitstopTriggerU,
        socketForwardPx: tyrisTipFwd,
        victimHalfBodyPx: victimHalf,
        spaceWidthPx: 130,
      });
      return { dist, lunge, tipX: lunge + tyrisTipFwd };
    });

    // 2. Ryu Spike (Range 2-3), Cross (Range 1-2), Sweep (Range 1-3 with socketForwardPx)
    const ryuFootFwd = StandeeRigMath.computeSocketForwardPx('ryu', 'idle', 'leadFoot', h, ryuSpec.aspectRatio);
    const ryuSweepFootFwd = StandeeRigMath.computeSocketForwardPx('ryu', 'sweep_active', 'leadFoot', h, ryuSpec.aspectRatio);
    const ryuHandFwd = StandeeRigMath.computeSocketForwardPx('ryu', 'cross_strike', 'leadHand', h, ryuSpec.aspectRatio);
    const ryuSpike = resolveStandeeChoreography('ryu', 'spike', 'hit_attack', { rangeSpaces: 3, distanceToTargetPx: 390 });
    const ryuSpikeLunge = StandeeRigMath.computeDynamicLungeOffset(ryuSpike.hitstopTriggerU, ryuSpike.lungePx, 390, false, false, null, {
      hitstopTriggerU: ryuSpike.hitstopTriggerU,
      socketForwardPx: ryuFootFwd,
      victimHalfBodyPx: victimHalf,
      spaceWidthPx: 130,
    });
    const ryuSweep = resolveStandeeChoreography('ryu', 'sweep', 'hit_attack', { rangeSpaces: 3, distanceToTargetPx: 390 });
    const ryuSweepLunge = StandeeRigMath.computeDynamicLungeOffset(ryuSweep.slideReach.peakU, ryuSweep.lungePx, 390, false, false, {
      ...ryuSweep.slideReach,
      fighterWidthPx: 261,
      spaceWidthPx: 130,
      socketForwardPx: ryuSweepFootFwd,
      victimHalfBodyPx: victimHalf,
    });
    const ryuCross = resolveStandeeChoreography('ryu', 'cross', 'hit_attack', { rangeSpaces: 2, distanceToTargetPx: 260 });
    const ryuCrossLunge = StandeeRigMath.computeDynamicLungeOffset(ryuCross.hitstopTriggerU, ryuCross.lungePx, 260, false, false, null, {
      hitstopTriggerU: ryuCross.hitstopTriggerU,
      socketForwardPx: ryuHandFwd,
      victimHalfBodyPx: victimHalf,
      spaceWidthPx: 130,
    });

    // 3. Whiff Clearance Invariant
    const tyrisWhiffDist = 260;
    const tyrisWhiff = resolveStandeeChoreography('tyris', 'tyris_amazon_saber', 'range', { hitLanded: false, rangeSpaces: 2, distanceToTargetPx: tyrisWhiffDist });
    const tyrisWhiffLunge = StandeeRigMath.computeDynamicLungeOffset(0.17, tyrisWhiff.lungePx, tyrisWhiffDist, false, true, null, {
      hitstopTriggerU: 0.17,
      socketForwardPx: tyrisTipFwd,
      victimHalfBodyPx: victimHalf,
      spaceWidthPx: 130,
    });
    const ryuWhiffDist = 390;
    const ryuWhiff = resolveStandeeChoreography('ryu', 'spike', 'range', { hitLanded: false, rangeSpaces: 3, distanceToTargetPx: ryuWhiffDist });
    const ryuWhiffLunge = StandeeRigMath.computeDynamicLungeOffset(0.17, ryuWhiff.lungePx, ryuWhiffDist, false, true, null, {
      hitstopTriggerU: 0.17,
      socketForwardPx: ryuFootFwd,
      victimHalfBodyPx: victimHalf,
      spaceWidthPx: 130,
    });

    // 4. Ryu & Tyris Action Frame wiring
    const tRevSpell = resolveStandeeChoreography('tyris', 'tyris_ember_bolt', 'reveal', {});
    const tRevBlock = resolveStandeeChoreography('tyris', 'block', 'reveal', {});
    const tRevMelee = resolveStandeeChoreography('tyris', 'tyris_amazon_saber', 'reveal', {});
    const tGrasp = resolveStandeeChoreography('tyris', 'grasp', 'hit_attack', {});
    const tDive = resolveStandeeChoreography('tyris', 'dive', 'hit_attack', {});
    const tFocus = resolveStandeeChoreography('tyris', 'focus', 'hit_attack', {});
    const tGrit = resolveStandeeChoreography('tyris', 'tyris_amazon_saber', 'hit_defend', { damageDealt: 2, effectiveGuard: 4, stunned: false });
    const tStun = resolveStandeeChoreography('tyris', 'tyris_amazon_saber', 'stunned', {});
    const rCrossEnd = StandeeRigMath.resolveActiveFrameKey(ryuCross, 0.92);
    const tCasterWhiff = resolveStandeeChoreography('tyris', 'tyris_flame_ward', 'range', { hitLanded: false });

    // 5. Caster contactTriggerU & compactStun particle spec
    const dbCh = resolveStandeeChoreography('tyris', 'tyris_dragons_breath', 'hit_attack', {});
    const fwCh = resolveStandeeChoreography('tyris', 'tyris_flame_ward', 'hit_attack', {});
    const compactStunSpec = HitParticleEngine.classifyHitTier({ kind: 'stun', compactStun: true });

    // 6. Reduced motion resets combat time scale to 1.0
    UXSettings.set('reducedHitStop', true);
    const reducedScale = StandeeStage.getCombatTimeScale();
    const reducedEst = StandeeStage.estimateStepDurationMs({ phase: 'reveal', p1Pos: 2, p2Pos: 6 }, { sides: { p1: { cardKey: 'sweep' }, p2: { cardKey: 'cross' } } });
    UXSettings.set('reducedHitStop', false);

    return {
      knownCast, knownContact, timeScale, reducedScale, reducedEst,
      tyrisTipFwd, tyrisContacts,
      ryuSpikeTipX: ryuSpikeLunge + ryuFootFwd,
      ryuSweepTipX: ryuSweepLunge + ryuSweepFootFwd,
      ryuCrossTipX: ryuCrossLunge + ryuHandFwd,
      tyrisWhiffTipX: tyrisWhiffLunge + tyrisTipFwd,
      ryuWhiffTipX: ryuWhiffLunge + ryuFootFwd,
      tRevSpell: tRevSpell.frameKey,
      tRevBlock: tRevBlock.frameKey,
      tRevMelee: tRevMelee.frameKey,
      tGraspMid: StandeeRigMath.resolveActiveFrameKey(tGrasp, 0.35),
      tDiveMid: StandeeRigMath.resolveActiveFrameKey(tDive, 0.35),
      tFocusMid: StandeeRigMath.resolveActiveFrameKey(tFocus, 0.35),
      tGritFrame: tGrit.frameKey,
      tStunFrame: tStun.frameKey,
      rCrossEnd,
      tCasterWhiff: { frameKey: tCasterWhiff.frameKey, isCaster: !!tCasterWhiff.isCaster, lungePx: tCasterWhiff.lungePx },
      dbContactU: dbCh.contactTriggerU,
      fwContactU: fwCh.contactTriggerU,
      compactStunSpec: { particleCount: compactStunSpec.particleCount, shakeLevel: compactStunSpec.shakeLevel, headline: compactStunSpec.headline },
    };
  })()`, ctx);

  assert.equal(res.knownCast, true);
  assert.equal(res.knownContact, true);
  assert.equal(res.timeScale, 1.9);
  assert.equal(res.reducedScale, 1.0);
  assert.equal(res.reducedEst, null, 'reducedHitStop bypasses stage-paced slow durations');

  for (const c of res.tyrisContacts) {
    assert.ok(c.tipX >= c.dist - 42 && c.tipX <= c.dist + 42, `Tyris weaponTip at dist ${c.dist} lands inside victim hurtbox (tipX=${c.tipX.toFixed(1)})`);
  }
  assert.ok(res.ryuSpikeTipX >= 390 - 42 && res.ryuSpikeTipX <= 390 + 42, `Ryu Range 3 Spike reaches victim hurtbox (tipX=${res.ryuSpikeTipX.toFixed(1)})`);
  assert.ok(res.ryuSweepTipX >= 390 - 42 && res.ryuSweepTipX <= 390 + 42, `Ryu Range 3 Sweep reaches victim hurtbox (tipX=${res.ryuSweepTipX.toFixed(1)})`);
  assert.ok(res.ryuCrossTipX >= 260 - 42 && res.ryuCrossTipX <= 260 + 42, `Ryu Range 2 Cross reaches victim hurtbox (tipX=${res.ryuCrossTipX.toFixed(1)})`);

  assert.ok(res.tyrisWhiffTipX <= 260 - 42 - 20, `Tyris whiff stops visibly short of victim (tipX=${res.tyrisWhiffTipX.toFixed(1)})`);
  assert.ok(res.ryuWhiffTipX <= 390 - 42 - 20, `Ryu whiff stops visibly short of victim (tipX=${res.ryuWhiffTipX.toFixed(1)})`);

  assert.equal(res.tRevSpell, 'spell_channel');
  assert.equal(res.tRevBlock, 'recoil_guard');
  assert.equal(res.tRevMelee, 'coil_low');
  assert.equal(res.tGraspMid, 'strike_extend');
  assert.equal(res.tDiveMid, 'strike_extend');
  assert.equal(res.tFocusMid, 'strike_extend');
  assert.equal(res.tGritFrame, 'recoil_guard');
  assert.equal(res.tStunFrame, 'recoil_guard');
  assert.equal(res.rCrossEnd, 'idle');
  assert.equal(res.tCasterWhiff.frameKey, 'spell_channel');
  assert.equal(res.tCasterWhiff.isCaster, true);
  assert.equal(res.tCasterWhiff.lungePx, 0);
  assert.ok(res.dbContactU > 0 && res.fwContactU > 0, 'Tyris caster spells define contactTriggerU');
  assert.equal(res.compactStunSpec.particleCount, 0);
  assert.equal(res.compactStunSpec.shakeLevel, 'none');
  assert.equal(res.compactStunSpec.headline, 'STUNNED!!');
});

test('Live-browser audit regressions: drainPendingFx gating, game-over cleanup, pendingHitMove, ga_weapon_slash alignment, timeline stun actor & spell headline', () => {
  const ctx = loadGameSandbox();
  const uiSrc = fs.readFileSync(path.join(ROOT, 'game', 'ui.js'), 'utf8').replace(/\r\n/g, '\n');
  const stageSrc = fs.readFileSync(path.join(ROOT, 'game', 'standee-stage.js'), 'utf8').replace(/\r\n/g, '\n');

  // ui.js deferral & AI callback gating while StrikePlaybackController is playing
  assert.ok(uiSrc.includes('const stillPlayingStrike = typeof StrikePlaybackController'), 'drainPendingFx checks StrikePlaybackController.isPlaying() before firing _pendingAiCallback');
  assert.ok(uiSrc.includes('if (this._pendingAiCallback && !stillPlayingStrike)'), '_pendingAiCallback waits for StrikePlaybackController');
  assert.ok(uiSrc.includes('const strikeTimelineActive = typeof StrikePlaybackController'), 'deferToStrikeTimeline checks StrikePlaybackController.isPlaying() when pauseAfterStrike is false');

  // standee-stage.js game-over cleanup, attacker pendingHitMove release, space sync, OnStrikeCast on releaseAtSec<=0, tip-aligned slash
  assert.ok(stageSrc.includes('superfreezeSeq = null;\n      impactFrameTimer = 0;\n      activeSummons.length = 0;'), 'syncDomMetrics clears stage overlays when not playing / game_over');
  assert.ok(stageSrc.includes('if (att && att.pendingHitMove)'), 'fireContactOnce releases att.pendingHitMove');
  assert.ok(stageSrc.includes('if (pm.targetSpace != null) f.space = pm.targetSpace;'), 'launching pendingHitMove updates f.space');
  assert.ok(stageSrc.includes('tipPt.x - dir * rx * 0.66') && stageSrc.includes('!stillWindingUp'), 'ga_weapon_slash waits past windup and aligns leading edge to weaponTip without portrait-width clamp');
  assert.ok(stageSrc.includes('defaultTriggerU = Math.max(0.17, strikeStep.at + 0.02)'), 'startChoreography defers hitstop past windup frames in frameSequence');
  assert.ok(stageSrc.includes("if (!p.castEmitted && p.castPayload && typeof EventBus !== 'undefined') {\n        p.castEmitted = true;\n        EventBus.emit('OnStrikeCast', p.castPayload);\n      }\n      if (!p.released)"), 'OnStrikeCast emits even when releaseAtSec <= 0');

  const res = vm.runInContext(`(() => {
    // 1. timelineBarHTML does NOT show STUNNED / SKIPPED for secondId when firstId was stunned
    const htmlFirstStunned = StrikePlaybackController.timelineBarHTML({
      firstId: 'p1',
      secondId: 'p2',
      timeline: [
        { phase: 'reveal', p1Pos: 2, p2Pos: 3 },
        { phase: 'hit', actor: 'p2', damageDealt: 4, effectiveGuard: 0, stunned: true },
        { phase: 'stunned', actor: 'p1', stunned: true },
        { phase: 'cleanup', p1Pos: 2, p2Pos: 3 },
      ],
    }, 2);
    const htmlSecondStunned = StrikePlaybackController.timelineBarHTML({
      firstId: 'p1',
      secondId: 'p2',
      timeline: [
        { phase: 'reveal', p1Pos: 2, p2Pos: 3 },
        { phase: 'hit', actor: 'p1', damageDealt: 4, effectiveGuard: 0, stunned: true },
        { phase: 'stunned', actor: 'p2', stunned: true },
        { phase: 'cleanup', p1Pos: 2, p2Pos: 3 },
      ],
    }, 2);

    // 2. Spell hit headlines instead of HEAVY SLASH!!
    const potionSpec = HitParticleEngine.classifyHitTier({ kind: 'hit', damage: 5, cardKey: 'tyris_magic_potion', cardName: 'Magic Potion' });
    const flameSpec = HitParticleEngine.classifyHitTier({ kind: 'hit', damage: 5, cardKey: 'tyris_flame_ward', cardName: 'Flame Ward' });

    // 3. Ryu Range 3 Spike maintains non-overlap body clearance while reaching victim hurtbox
    const ryuSpec = getStandeeSpec('ryu');
    const ryuFootFwd = StandeeRigMath.computeSocketForwardPx('ryu', 'idle', 'leadFoot', 180, ryuSpec.aspectRatio);
    const ryuSpike = resolveStandeeChoreography('ryu', 'spike', 'hit_attack', { rangeSpaces: 3, distanceToTargetPx: 390 });
    const ryuSpikeLunge = StandeeRigMath.computeDynamicLungeOffset(ryuSpike.hitstopTriggerU, ryuSpike.lungePx, 390, false, false, null, {
      hitstopTriggerU: ryuSpike.hitstopTriggerU,
      socketForwardPx: ryuFootFwd,
      victimHalfBodyPx: 42,
      spaceWidthPx: 130,
    });

    return {
      firstStunnedHasSkipped: htmlFirstStunned.includes('STUNNED / SKIPPED'),
      secondStunnedHasSkipped: htmlSecondStunned.includes('STUNNED / SKIPPED'),
      potionHeadline: potionSpec.headline,
      flameHeadline: flameSpec.headline,
      ryuSpikeLunge,
      ryuSpikeTipX: ryuSpikeLunge + ryuFootFwd,
    };
  })()`, ctx);

  assert.equal(res.firstStunnedHasSkipped, false, 'Slower attacker must NOT be labeled STUNNED / SKIPPED when faster attacker was stunned');
  assert.equal(res.secondStunnedHasSkipped, true, 'Slower attacker must be labeled STUNNED / SKIPPED when slower attacker was stunned');
  assert.equal(res.potionHeadline, 'ARCANE SURGE!!');
  assert.equal(res.flameHeadline, 'FLAME IMPACT!!');
  assert.ok(res.ryuSpikeLunge <= 390 - 66, `Ryu Range 3 Spike lunge (${res.ryuSpikeLunge.toFixed(1)}) must keep >= 66px torso clearance`);
  assert.ok(res.ryuSpikeTipX >= 390 - 42 && res.ryuSpikeTipX <= 390 + 42, `Ryu Range 3 Spike foot (${res.ryuSpikeTipX.toFixed(1)}) must land inside victim hurtbox`);
});

test('Ryu torsoTorqueRad parity, Tyris Action Frame wiring, and tyris_fire_dragon removal', () => {
  assert.equal(
    fs.existsSync(path.join(ROOT, 'public', 'assets', 'standees', 'summons', 'tyris_fire_dragon.webp')),
    false,
    'unused tyris_fire_dragon.webp must be removed from disk'
  );

  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const ryuAttackKeys = [
      'hadoken_ryu', 'shoryuken_ryu', 'metsu_shoryuken', 'tatsumaki_ryu',
      'one_inch_punch', 'donkey_kick', 'sweep', 'cross', 'grasp',
      'assault', 'dive', 'spike', 'focus', 'metsu_hadoken',
    ];
    const ryuTorques = ryuAttackKeys.map((k) => ({
      key: k,
      torsoTorqueRad: resolveStandeeChoreography('ryu', k, 'hit_attack', { rangeSpaces: 1, distanceToTargetPx: 140 }).torsoTorqueRad || 0,
    }));
    const tyrisEmberWhiff = resolveStandeeChoreography('tyris', 'tyris_ember_bolt', 'range', { hitLanded: false });
    const tyrisBlock = resolveStandeeChoreography('tyris', 'block', 'hit_attack', {});
    const tyrisCrossRetreat = resolveStandeeChoreography('tyris', 'cross', 'move', { moveKind: 'cross_retreat', spacesMoved: 3 });
    const tyrisBoost = resolveStandeeChoreography('tyris', 'tyris_flame_ward', 'boost', {});
    const tyrisBeforeKeys = ['tyris_amazon_saber', 'tyris_red_dragon_mount', 'dive', 'assault'];
    const tyrisBeforeFrames = tyrisBeforeKeys.map((k) => ({
      key: k,
      frameKey: resolveStandeeChoreography('tyris', k, 'before', {}).frameKey,
    }));
    const tyrisAdvance = resolveStandeeChoreography('tyris', 'cross', 'move', { moveKind: 'advance', spacesMoved: 1 });
    const tyrisRetreat = resolveStandeeChoreography('tyris', 'cross', 'move', { moveKind: 'retreat', spacesMoved: 1 });
    return {
      hasFireDragonSummon: STAGE_SUMMONS.tyris_fire_dragon !== undefined,
      ryuTorques,
      tyrisEmberWhiff,
      tyrisBlockFrame: tyrisBlock.frameKey,
      tyrisCrossRetreatFrame: tyrisCrossRetreat.frameKey,
      tyrisBoostFrame: tyrisBoost.frameKey,
      tyrisBeforeFrames,
      tyrisAdvanceFrame: tyrisAdvance.frameKey,
      tyrisRetreatFrame: tyrisRetreat.frameKey,
    };
  })()`, ctx);

  assert.equal(res.hasFireDragonSummon, false, 'STAGE_SUMMONS.tyris_fire_dragon must be undefined');
  assert.equal(res.tyrisEmberWhiff.frameKey, 'spell_channel', 'tyris_ember_bolt whiff uses spell_channel');
  assert.equal(res.tyrisEmberWhiff.isCaster, true, 'tyris_ember_bolt whiff isCaster');
  assert.equal(res.tyrisEmberWhiff.dynamicLunge, false, 'tyris_ember_bolt whiff disables dynamicLunge');
  assert.equal(res.tyrisEmberWhiff.lungePx, 0, 'tyris_ember_bolt whiff keeps lungePx === 0');
  assert.equal(res.tyrisBlockFrame, 'recoil_guard', 'Tyris block uses recoil_guard');
  assert.equal(res.tyrisCrossRetreatFrame, 'recoil_guard', 'Tyris cross_retreat uses recoil_guard');
  assert.equal(res.tyrisBoostFrame, 'spell_channel', 'Tyris boost uses spell_channel');
  for (const item of res.tyrisBeforeFrames) {
    assert.equal(item.frameKey, 'coil_low', `Tyris before ${item.key} uses coil_low`);
  }
  assert.equal(res.tyrisAdvanceFrame, 'idle', 'Tyris neutral advance stays on idle');
  assert.equal(res.tyrisRetreatFrame, 'idle', 'Tyris neutral retreat stays on idle');
  for (const item of res.ryuTorques) {
    assert.ok(item.torsoTorqueRad > 0, `Ryu ${item.key} must have torsoTorqueRad > 0 (got ${item.torsoTorqueRad})`);
  }
});

test('matteStandeeRgba clears chroma-green (#00D856) backdrop, enclosed holes, preserves pure white armor, and despills green fringe', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const w = 16, h = 16;
    const data = new Uint8ClampedArray(w * h * 4);
    const setPx = (x, y, r, g, b, a = 255) => {
      const p = (y * w + x) * 4;
      data[p] = r; data[p + 1] = g; data[p + 2] = b; data[p + 3] = a;
    };
    // Fill with chroma-green #00D856
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) setPx(x, y, 0, 216, 86, 255);
    }
    // Pure white armor box (3..12, 3..12)
    for (let y = 3; y <= 12; y++) {
      for (let x = 3; x <= 12; x++) setPx(x, y, 255, 255, 255, 255);
    }
    // Enclosed chroma-green hole inside armor (6..9, 6..9) = 16 px
    for (let y = 6; y <= 9; y++) {
      for (let x = 6; x <= 9; x++) setPx(x, y, 0, 216, 86, 255);
    }
    // Green-spilled white fringe pixel on outer border (3, 7)
    setPx(3, 7, 200, 235, 205, 255);

    const out = matteStandeeRgba(data, w, h);
    const px = (x, y) => {
      const p = (y * w + x) * 4;
      return [data[p], data[p + 1], data[p + 2], data[p + 3]];
    };
    return {
      out,
      corner: px(0, 0),
      hole: px(7, 7),
      whiteArmor: px(4, 4),
      fringe: px(3, 7),
    };
  })()`, ctx);

  assert.equal(res.out.matted, true);
  assert.equal(res.out.backdrop, 'green');
  assert.equal(res.corner[3], 0, 'outer green border must be transparent');
  assert.equal(res.hole[3], 0, 'enclosed green hole must be transparent');
  assert.deepEqual(Array.from(res.whiteArmor), [255, 255, 255, 255], 'pure white armor must stay fully opaque and untouched');
  assert.ok(res.fringe[1] <= Math.max(res.fringe[0], res.fringe[2]), `green fringe must be despilled (got ${res.fringe.join(',')})`);
});

test('Standee QA Gate: all registered FIGHTER_STANDEES have valid VP8X alpha WebP, scale bounds, calibration, visualProfile, and uvSockets', () => {
  const ctx = loadGameSandbox();
  const entries: Array<{ id: string; spec: any }> = vm.runInContext(
    `Object.entries(FIGHTER_STANDEES).map(([id, spec]) => ({ id, spec }))`,
    ctx
  );
  const hexRe = /^#[0-9a-fA-F]{6}$/;

  for (const { id, spec } of entries) {
    assert.ok(typeof spec.src === 'string' && spec.src.startsWith('/assets/standees/'), `${id}: invalid src ${spec.src}`);
    const filePath = path.join(ROOT, 'public', spec.src.slice(1));
    assert.ok(fs.existsSync(filePath), `${id}: missing standee file ${filePath}`);
    const buf = fs.readFileSync(filePath);
    assert.ok(buf.length >= 30, `${id}: WebP too small`);
    assert.equal(buf.toString('ascii', 0, 4), 'RIFF', `${id}: missing RIFF header`);
    assert.equal(buf.toString('ascii', 8, 12), 'WEBP', `${id}: missing WEBP signature`);
    assert.equal(buf.toString('ascii', 12, 16), 'VP8X', `${id}: must be VP8X alpha WebP`);
    assert.ok((buf[20] & 0x10) !== 0, `${id}: VP8X alpha flag must be set`);
    const vp8xWidth = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const vp8xHeight = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));

    assert.ok(
      typeof spec.heightScale === 'number' && spec.heightScale >= 0.78 && spec.heightScale <= 1.40,
      `${id}: heightScale ${spec.heightScale} out of [0.78, 1.40]`
    );

    const cal = spec.calibration;
    assert.ok(cal && typeof cal === 'object', `${id}: missing calibration`);
    assert.equal(cal.width, vp8xWidth, `${id}: calibration.width (${cal.width}) must match VP8X width (${vp8xWidth})`);
    assert.equal(cal.height, vp8xHeight, `${id}: calibration.height (${cal.height}) must match VP8X height (${vp8xHeight})`);
    assert.ok(cal.anchorXRatio >= 0.25 && cal.anchorXRatio <= 0.75, `${id}: anchorXRatio ${cal.anchorXRatio} out of [0.25, 0.75]`);
    assert.ok(cal.footBottomRatio >= 0.80 && cal.footBottomRatio <= 1.0, `${id}: footBottomRatio ${cal.footBottomRatio} out of [0.80, 1.0]`);
    assert.ok(cal.headTopRatio >= 0.0 && cal.headTopRatio <= 0.25, `${id}: headTopRatio ${cal.headTopRatio} out of [0.0, 0.25]`);
    if (cal.muzzleRel && typeof cal.muzzleRel.dx === 'number') {
      assert.ok(
        Math.abs((cal.anchorXRatio + cal.muzzleRel.dx) - 0.72) <= 0.002,
        `${id}: anchorXRatio + muzzleRel.dx must equal 0.72 (got ${(cal.anchorXRatio + cal.muzzleRel.dx).toFixed(4)})`
      );
    }
    if (cal.impactRel && typeof cal.impactRel.dx === 'number') {
      assert.ok(
        Math.abs((cal.anchorXRatio + cal.impactRel.dx) - 0.52) <= 0.002,
        `${id}: anchorXRatio + impactRel.dx must equal 0.52 (got ${(cal.anchorXRatio + cal.impactRel.dx).toFixed(4)})`
      );
    }
    const expectedFootPct = (1 - cal.footBottomRatio) * 100;
    assert.ok(
      typeof spec.footOffsetPct === 'number' && Math.abs(spec.footOffsetPct - expectedFootPct) <= 0.3,
      `${id}: footOffsetPct (${spec.footOffsetPct}) drifted from calibration footBottomRatio (${expectedFootPct.toFixed(2)}%)`
    );

    const vp = spec.visualProfile;
    assert.ok(vp && typeof vp === 'object', `${id}: missing visualProfile`);
    for (const k of ['primary', 'secondary', 'rimColor', 'trailColor']) {
      assert.ok(typeof vp[k] === 'string' && hexRe.test(vp[k]), `${id}: visualProfile.${k} must be #rrggbb hex (got ${vp[k]})`);
    }

    const frames = spec.frames && typeof spec.frames === 'object' ? Object.entries(spec.frames) : [];
    for (const [fk, fSpec] of frames as Array<[string, any]>) {
      assert.ok(fSpec && typeof fSpec.src === 'string' && fSpec.src.startsWith('/assets/standees/'), `${id}.${fk}: invalid src`);
      const fPath = path.join(ROOT, 'public', fSpec.src.slice(1));
      assert.ok(fs.existsSync(fPath), `${id}.${fk}: missing frame WebP ${fPath}`);
      const fBuf = fs.readFileSync(fPath);
      assert.ok(fBuf.length >= 30, `${id}.${fk}: WebP too small`);
      assert.equal(fBuf.toString('ascii', 0, 4), 'RIFF', `${id}.${fk}: missing RIFF header`);
      assert.equal(fBuf.toString('ascii', 8, 12), 'WEBP', `${id}.${fk}: missing WEBP signature`);
      assert.equal(fBuf.toString('ascii', 12, 16), 'VP8X', `${id}.${fk}: must be VP8X alpha WebP`);
      assert.ok((fBuf[20] & 0x10) !== 0, `${id}.${fk}: VP8X alpha flag must be set`);
      const fw = 1 + (fBuf[24] | (fBuf[25] << 8) | (fBuf[26] << 16));
      const fh = 1 + (fBuf[27] | (fBuf[28] << 8) | (fBuf[29] << 16));

      const fCal = fSpec.calibration;
      assert.ok(fCal && typeof fCal === 'object', `${id}.${fk}: missing calibration`);
      assert.equal(fCal.width, fw, `${id}.${fk}: calibration.width (${fCal.width}) must match VP8X width (${fw})`);
      assert.equal(fCal.height, fh, `${id}.${fk}: calibration.height (${fCal.height}) must match VP8X height (${fh})`);
      assert.ok(fCal.anchorXRatio >= 0.25 && fCal.anchorXRatio <= 0.75, `${id}.${fk}: anchorXRatio ${fCal.anchorXRatio} out of [0.25, 0.75]`);
      assert.ok(fCal.footBottomRatio >= 0.75 && fCal.footBottomRatio <= 1.0, `${id}.${fk}: footBottomRatio ${fCal.footBottomRatio} out of [0.75, 1.0]`);
      assert.ok(fCal.headTopRatio >= 0.0 && fCal.headTopRatio <= 0.25, `${id}.${fk}: headTopRatio ${fCal.headTopRatio} out of [0.0, 0.25]`);
      if (fCal.muzzleRel && typeof fCal.muzzleRel.dx === 'number') {
        assert.ok(
          Math.abs((fCal.anchorXRatio + fCal.muzzleRel.dx) - 0.72) <= 0.002,
          `${id}.${fk}: anchorXRatio + muzzleRel.dx must equal 0.72`
        );
      }
      if (fCal.impactRel && typeof fCal.impactRel.dx === 'number') {
        assert.ok(
          Math.abs((fCal.anchorXRatio + fCal.impactRel.dx) - 0.52) <= 0.002,
          `${id}.${fk}: anchorXRatio + impactRel.dx must equal 0.52`
        );
      }

      const sockets = fSpec.uvSockets;
      if (sockets) {
        for (const [sk, sv] of Object.entries(sockets) as Array<[string, any]>) {
          assert.ok(
            sv && typeof sv.normX === 'number' && sv.normX >= 0 && sv.normX <= 1 && typeof sv.h === 'number' && sv.h >= 0 && sv.h <= 1,
            `${id}.${fk}: uvSocket ${sk} out of [0,1] bounds (${JSON.stringify(sv)})`
          );
        }
      }
    }
  }

  const wave0 = [
    'chunli', 'sagat', 'potemkin', 'may', 'hakumen', 'goro', 'guile', 'akuma', 'vega',
    'mbison', 'dan', 'blanka', 'dhalsim', 'ehonda', 'balrog',
    'juri', 'ibuki', 'rashid', 'fang', 'kimberly', 'rose',
    'laura', 'birdie', 'gouken', 'urien', 'scorpion', 'subzero',
    'raiden', 'johnnycage', 'sonya', 'liukang', 'baraka', 'kenshi',
    'kitana', 'haggar', 'cody', 'guy', 'maki', 'poison',
    'hugo', 'abigail', 'sodom', 'belger', 'rolento', 'axel',
    'blaze', 'adam', 'maxthunder', 'skate', 'roo', 'ash',
    'mrx', 'shiva', 'nora', 'jet', 'ragna', 'jin',
    'noel', 'tager', 'nu13', 'bang', 'platinum',
    'taokaka', 'makoto', 'mai', 'rachel', 'sol', 'ky',
    'chipp', 'millia', 'faust', 'axl',
    'baiken', 'anji', 'giovanna', 'ramlethal', 'jacko', 'ino',
    'leo', 'nagoriyuki', 'slayer', 'testament', 'happychaos',
    'goldlewis', 'zato1',
  ];
  const byId = new Map(entries.map((e) => [e.id, e.spec]));
  for (const id of wave0) {
    const spec = byId.get(id);
    assert.ok(spec, `Standee rollout fighter ${id} must be registered in FIGHTER_STANDEES`);
    const sockets = spec.frames && spec.frames.idle && spec.frames.idle.uvSockets;
    assert.ok(sockets, `Standee rollout fighter ${id} must have frames.idle.uvSockets populated`);
    for (const reqKey of ['leadHand', 'rearHand', 'leadFoot', 'rearFoot', 'chest', 'head']) {
      assert.ok(sockets[reqKey], `Standee rollout fighter ${id} missing uvSocket ${reqKey}`);
    }
  }

  // Weapon socket & canonical effective-height ordering checks (ADR-0026)
  assert.ok(byId.get('birdie')?.frames?.idle?.uvSockets?.weaponTip, 'birdie must declare steel-chain weaponTip socket');
  const effH = (id: string) => {
    const s = byId.get(id);
    assert.ok(s && s.calibration, `Missing spec/calibration for ${id}`);
    return s.heightScale * (s.calibration.footBottomRatio - s.calibration.headTopRatio);
  };
  assert.ok(effH('sagat') > effH('birdie'), `Sagat (226 cm, ${effH('sagat').toFixed(3)}) must tower over Birdie (216 cm, ${effH('birdie').toFixed(3)})`);
  assert.ok(effH('potemkin') > effH('abigail'), `Potemkin (258 cm, ${effH('potemkin').toFixed(3)}) must exceed Abigail (244 cm, ${effH('abigail').toFixed(3)})`);
  assert.ok(effH('potemkin') > effH('deathadder'), `Potemkin (258 cm, ${effH('potemkin').toFixed(3)}) must exceed Death Adder (${effH('deathadder').toFixed(3)})`);
  assert.ok(effH('ryu') > effH('roo'), `Ryu (175 cm, ${effH('ryu').toFixed(3)}) must exceed Roo (${effH('roo').toFixed(3)})`);
  assert.ok(effH('chunli') > effH('nu13'), `Chun-Li (169 cm, ${effH('chunli').toFixed(3)}) must exceed Nu-13 (155 cm, ${effH('nu13').toFixed(3)})`);
  assert.ok(effH('fang') > effH('maxthunder'), `F.A.N.G (212 cm, ${effH('fang').toFixed(3)}) must exceed Max Thunder (200 cm, ${effH('maxthunder').toFixed(3)})`);
});

test('Ax Battler complete loreful multi-frame animation, weaponRig, mount-free barbarian blitz, and all 15 cards', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const spec = getStandeeSpec('axbattler');
    const chickenSummon = getStageSummonSpec('axbattler_chicken_leg');
    const frameKeys = Object.keys((spec && spec.frames) || {});

    const cards = [
      'ax_broadsword_slash',
      'ax_flying_tackle',
      'ax_earth_tremor',
      'ax_barbarian_parry',
      'ax_chicken_leg_bizarrian',
      'ax_volcano_eruption',
      'ax_earthshaker',
      'sweep',
      'cross',
      'grasp',
      'assault',
      'dive',
      'spike',
      'focus',
      'block',
    ];
    const hits = Object.fromEntries(cards.map(k => [
      k,
      resolveStandeeChoreography('axbattler', k, 'hit_attack', { damageDealt: 5, rangeSpaces: 2, exceeded: false }),
    ]));
    const tremorBase = resolveStandeeChoreography('axbattler', 'ax_earth_tremor', 'hit_attack', { damageDealt: 5, exceeded: false });
    const tremorExceed = resolveStandeeChoreography('axbattler', 'ax_earth_tremor', 'hit_attack', { damageDealt: 6, exceeded: true });

    const revealVolcano = resolveStandeeChoreography('axbattler', 'ax_volcano_eruption', 'reveal', {});
    const revealParry = resolveStandeeChoreography('axbattler', 'ax_barbarian_parry', 'reveal', {});
    const revealSlash = resolveStandeeChoreography('axbattler', 'ax_broadsword_slash', 'reveal', {});
    const beforeBizarrian = resolveStandeeChoreography('axbattler', 'ax_chicken_leg_bizarrian', 'before', {});
    const beforeDive = resolveStandeeChoreography('axbattler', 'dive', 'before', {});
    const beforeAssault = resolveStandeeChoreography('axbattler', 'assault', 'before', {});
    const whiffVolcano = resolveStandeeChoreography('axbattler', 'ax_volcano_eruption', 'range', { hitLanded: false });
    const whiffSlash = resolveStandeeChoreography('axbattler', 'ax_broadsword_slash', 'range', { hitLanded: false });
    const crossAfter = resolveStandeeChoreography('axbattler', 'cross', 'after', {});
    const defendBlock = resolveStandeeChoreography('axbattler', 'block', 'hit_defend', { damageDealt: 0 });
    const defendStun = resolveStandeeChoreography('axbattler', 'sweep', 'hit_defend', { damageDealt: 6, stunned: true });
    const stunned = resolveStandeeChoreography('axbattler', null, 'stunned', {});
    const boost = resolveStandeeChoreography('axbattler', 'ax_broadsword_slash', 'boost', {});
    const exceed = resolveStandeeChoreography('axbattler', null, 'exceed', { exceeded: true });

    const sockets = {
      giliusHeadbutt: resolveStrikeSocketName('gilius', 'gilius_dwarven_headbutt'),
      giliusTackle: resolveStrikeSocketName('gilius', 'gilius_dwarven_tackle'),
      axTackle: resolveStrikeSocketName('axbattler', 'ax_flying_tackle'),
    };
    const zones = {
      axTremor: inferImpactZone('ax_earth_tremor'),
      axBlitz: inferImpactZone('ax_chicken_leg_bizarrian'),
      axVolcano: inferImpactZone('ax_volcano_eruption'),
      axEarthshaker: inferImpactZone('ax_earthshaker'),
      giliusOverhead: inferImpactZone('gilius_iron_beard_overhead'),
      giliusWrath: inferImpactZone('gilius_thunderheads_wrath'),
    };

    const headlines = {
      volcano: HitParticleEngine.classifyHitTier({ cardKey: 'ax_volcano_eruption', cardType: 'ultra', damage: 6 }),
      earthshaker: HitParticleEngine.classifyHitTier({ cardKey: 'ax_earthshaker', cardType: 'ultra', damage: 7 }),
      tremor: HitParticleEngine.classifyHitTier({ cardKey: 'ax_earth_tremor', cardType: 'special', damage: 5 }),
      bizarrian: HitParticleEngine.classifyHitTier({ cardKey: 'ax_chicken_leg_bizarrian', cardType: 'special', damage: 5 }),
      tackle: HitParticleEngine.classifyHitTier({ cardKey: 'ax_flying_tackle', cardType: 'special', damage: 5 }),
    };

    return {
      spec,
      chickenSummon,
      frameKeys,
      hits,
      tremorBase,
      tremorExceed,
      revealVolcano,
      revealParry,
      revealSlash,
      beforeBizarrian,
      beforeDive,
      beforeAssault,
      whiffVolcano,
      whiffSlash,
      crossAfter,
      defendBlock,
      defendStun,
      stunned,
      boost,
      exceed,
      sockets,
      zones,
      headlines,
    };
  })()`, ctx);

  // 1. Complete 5-frame Action Rig, rigid weaponRig & hair verletZone
  assert.equal(res.spec.combatStyle, 'two_hand_broadsword');
  assert.ok(res.spec.weaponRig && res.spec.weaponRig.tipSocket === 'weaponTip' && res.spec.weaponRig.gripSocket === 'weaponGrip');
  assert.ok(res.spec.verletZone && res.spec.verletZone.anchorSocket === 'head');
  for (const fk of ['idle', 'coil_low', 'strike_extend', 'recoil_guard', 'spell_channel']) {
    assert.ok(res.frameKeys.includes(fk), `axbattler missing action rig frame ${fk}`);
    const f = res.spec.frames[fk];
    assert.ok(f && f.src && f.calibration && f.uvSockets, `axbattler.${fk} must define src, calibration, uvSockets`);
    for (const sk of ['weaponPommel', 'weaponGrip', 'weaponTip', 'leadHand', 'rearHand', 'head', 'chest']) {
      assert.ok(f.uvSockets[sk], `axbattler.${fk} missing socket ${sk}`);
    }
    const diskPath = path.resolve(process.cwd(), 'public', f.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(diskPath), `Missing WebP asset on disk: ${diskPath}`);
  }

  // 2. Strictly NO mount summon on Ax Battler (chicken leg mount removed)
  assert.equal(res.chickenSummon, null, 'STAGE_SUMMONS.axbattler_chicken_leg must be removed');
  const chickenPath = path.resolve(process.cwd(), 'public/assets/standees/summons/axbattler_chicken_leg.webp');
  assert.equal(fs.existsSync(chickenPath), false, 'axbattler_chicken_leg.webp mount asset must not exist on disk');
  for (const [cardKey, ch] of Object.entries(res.hits) as Array<[string, any]>) {
    assert.equal(ch.stageSummon ?? null, null, `axbattler ${cardKey} must not spawn any mount/stageSummon`);
  }

  // 3. All 15 cards & phases use energetic loreful multi-frame poses
  assert.equal(res.hits.ax_volcano_eruption.frameKey, 'spell_channel');
  assert.equal(res.hits.ax_volcano_eruption.isCaster, true);
  assert.ok(res.hits.ax_volcano_eruption.lungePx <= 0);
  assert.equal(res.hits.ax_volcano_eruption.superfreeze.cardName, 'VOLCANO ERUPTION');
  assert.equal(res.hits.ax_volcano_eruption.battleScar.kind, 'scorch');

  assert.equal(res.hits.ax_earthshaker.frameKey, 'spell_channel');
  assert.equal(res.hits.ax_earthshaker.isCaster, true);
  assert.ok(res.hits.ax_earthshaker.lungePx <= 0);
  assert.equal(res.hits.ax_earthshaker.superfreeze.cardName, 'EARTHSHAKER');
  assert.equal(res.hits.ax_earthshaker.battleScar.kind, 'crater');

  assert.equal(res.hits.ax_chicken_leg_bizarrian.poseKind, 'ax_barbarian_whirlwind_cleave');
  assert.equal(res.hits.ax_chicken_leg_bizarrian.frameKey, 'strike_extend');
  assert.equal(res.hits.ax_chicken_leg_bizarrian.weaponTrail, true);
  assert.equal(res.hits.ax_chicken_leg_bizarrian.battleScar.kind, 'crater');
  assert.equal(res.hits.ax_barbarian_parry.frameSequence[0].frameKey, 'recoil_guard');
  assert.equal(res.hits.ax_broadsword_slash.frameKey, 'strike_extend');
  assert.equal(res.hits.ax_broadsword_slash.weaponTrail, true);
  assert.equal(res.hits.ax_flying_tackle.frameKey, 'strike_extend');
  assert.equal(res.hits.ax_flying_tackle.vfx.atTarget, true);
  assert.equal(res.hits.ax_earth_tremor.frameKey, 'strike_extend');
  assert.equal(res.hits.ax_earth_tremor.vfx.releaseAtSec, 0.08);
  assert.ok(res.tremorExceed.vfx.visualIntensity > res.tremorBase.vfx.visualIntensity, 'Earth Tremor escalates VFX intensity when Exceeded');

  assert.equal(res.sockets.giliusHeadbutt, 'head');
  assert.equal(res.sockets.giliusTackle, 'chest');
  assert.equal(res.sockets.axTackle, 'chest');
  assert.equal(res.zones.axTremor, 'low');
  assert.equal(res.zones.axBlitz, 'overhead');
  assert.equal(res.zones.axVolcano, 'projectile');
  assert.equal(res.zones.axEarthshaker, 'projectile');
  assert.equal(res.zones.giliusOverhead, 'overhead');
  assert.equal(res.zones.giliusWrath, 'projectile');

  for (const meleeNormal of ['sweep', 'cross', 'grasp', 'assault', 'dive', 'spike', 'focus']) {
    assert.equal(res.hits[meleeNormal].frameKey, 'strike_extend', `axbattler ${meleeNormal} should use strike_extend`);
  }
  assert.equal(res.hits.grasp.isThrowAttack, true);
  assert.equal(res.hits.block.frameKey, 'recoil_guard');

  assert.equal(res.revealVolcano.frameKey, 'spell_channel');
  assert.equal(res.revealParry.frameKey, 'recoil_guard');
  assert.equal(res.revealSlash.frameKey, 'coil_low');
  assert.equal(res.beforeBizarrian.frameKey, 'coil_low');
  assert.equal(res.beforeDive.frameKey, 'coil_low');
  assert.equal(res.beforeAssault.frameKey, 'coil_low');
  assert.equal(res.whiffVolcano.frameKey, 'spell_channel');
  assert.equal(res.whiffVolcano.isCaster, true);
  assert.equal(res.whiffSlash.frameKey, 'strike_extend');
  assert.equal(res.crossAfter.frameKey, 'recoil_guard');
  assert.equal(res.defendBlock.frameKey, 'recoil_guard');
  assert.equal(res.defendStun.frameKey, 'recoil_guard');
  assert.equal(res.stunned.frameKey, 'recoil_guard');
  assert.equal(res.boost.frameKey, 'spell_channel');
  assert.equal(res.exceed.frameKey, 'spell_channel');

  // 4. Loreful Ax Battler hit headlines
  assert.equal(res.headlines.volcano.headline, 'VOLCANO ERUPTION!!');
  assert.equal(res.headlines.earthshaker.headline, 'EARTHSHAKER!!');
  assert.equal(res.headlines.tremor.headline, 'QUAKE IMPACT!!');
  assert.equal(res.headlines.bizarrian.headline, 'BARBARIAN BLITZ!!');
  assert.equal(res.headlines.tackle.headline, 'BARBARIAN CRUSH!!');
});

test('Gilius Thunderhead complete loreful multi-frame animation, battle-axe weaponRig, thunder ultras, no mount summon, and all 15 cards', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const spec = getStandeeSpec('gilius');
    const tyrisSpec = getStandeeSpec('tyris');
    const frameKeys = Object.keys((spec && spec.frames) || {});

    const cards = [
      'gilius_battle_axe_cleave',
      'gilius_dwarven_headbutt',
      'gilius_iron_beard_overhead',
      'gilius_dwarven_tackle',
      'gilius_storm_brace',
      'gilius_thunder_bolt',
      'gilius_thunderheads_wrath',
      'sweep',
      'cross',
      'grasp',
      'assault',
      'dive',
      'spike',
      'focus',
      'block',
    ];
    const hits = Object.fromEntries(cards.map(k => [
      k,
      resolveStandeeChoreography('gilius', k, 'hit_attack', { damageDealt: 5, rangeSpaces: 2, exceeded: false }),
    ]));
    const stormBraceBase = resolveStandeeChoreography('gilius', 'gilius_storm_brace', 'hit_attack', { damageDealt: 5, exceeded: false });
    const stormBraceExceed = resolveStandeeChoreography('gilius', 'gilius_storm_brace', 'hit_attack', { damageDealt: 6, exceeded: true });

    const revealThunder = resolveStandeeChoreography('gilius', 'gilius_thunderheads_wrath', 'reveal', {});
    const revealBrace = resolveStandeeChoreography('gilius', 'gilius_storm_brace', 'reveal', {});
    const revealCleave = resolveStandeeChoreography('gilius', 'gilius_battle_axe_cleave', 'reveal', {});
    const beforeHeadbutt = resolveStandeeChoreography('gilius', 'gilius_dwarven_headbutt', 'before', {});
    const beforeTackle = resolveStandeeChoreography('gilius', 'gilius_dwarven_tackle', 'before', {});
    const beforeDive = resolveStandeeChoreography('gilius', 'dive', 'before', {});
    const beforeAssault = resolveStandeeChoreography('gilius', 'assault', 'before', {});
    const whiffWrath = resolveStandeeChoreography('gilius', 'gilius_thunderheads_wrath', 'range', { hitLanded: false });
    const whiffCleave = resolveStandeeChoreography('gilius', 'gilius_battle_axe_cleave', 'range', { hitLanded: false });
    const crossAfter = resolveStandeeChoreography('gilius', 'cross', 'after', {});
    const defendBlock = resolveStandeeChoreography('gilius', 'block', 'hit_defend', { damageDealt: 0 });
    const defendStun = resolveStandeeChoreography('gilius', 'sweep', 'hit_defend', { damageDealt: 6, stunned: true });
    const stunned = resolveStandeeChoreography('gilius', null, 'stunned', {});
    const boost = resolveStandeeChoreography('gilius', 'gilius_battle_axe_cleave', 'boost', {});
    const exceed = resolveStandeeChoreography('gilius', null, 'exceed', { exceeded: true });

    const headlines = {
      bolt: HitParticleEngine.classifyHitTier({ cardKey: 'gilius_thunder_bolt', cardType: 'ultra', damage: 5 }),
      wrath: HitParticleEngine.classifyHitTier({ cardKey: 'gilius_thunderheads_wrath', cardType: 'ultra', damage: 7 }),
      cleave: HitParticleEngine.classifyHitTier({ cardKey: 'gilius_battle_axe_cleave', cardType: 'special', damage: 5 }),
      overhead: HitParticleEngine.classifyHitTier({ cardKey: 'gilius_iron_beard_overhead', cardType: 'special', damage: 5 }),
      headbutt: HitParticleEngine.classifyHitTier({ cardKey: 'gilius_dwarven_headbutt', cardType: 'special', damage: 5 }),
      tackle: HitParticleEngine.classifyHitTier({ cardKey: 'gilius_dwarven_tackle', cardType: 'special', damage: 5 }),
      brace: HitParticleEngine.classifyHitTier({ cardKey: 'gilius_storm_brace', cardType: 'special', damage: 5 }),
    };

    return {
      spec,
      tyrisHeightScale: tyrisSpec.heightScale,
      frameKeys,
      hits,
      stormBraceBase,
      stormBraceExceed,
      revealThunder,
      revealBrace,
      revealCleave,
      beforeHeadbutt,
      beforeTackle,
      beforeDive,
      beforeAssault,
      whiffWrath,
      whiffCleave,
      crossAfter,
      defendBlock,
      defendStun,
      stunned,
      boost,
      exceed,
      headlines,
    };
  })()`, ctx);

  // 1. Complete 5-frame Action Rig, stocky dwarven stature, rigid battle-axe weaponRig & beard/hair verletZone
  assert.equal(res.spec.combatStyle, 'two_hand_battle_axe');
  assert.ok(res.spec.heightScale < res.tyrisHeightScale, 'Gilius must preserve stocky dwarven heightScale below Tyris');
  assert.ok(res.spec.weaponRig && res.spec.weaponRig.tipSocket === 'weaponTip' && res.spec.weaponRig.gripSocket === 'weaponGrip');
  assert.ok(res.spec.verletZone && res.spec.verletZone.anchorSocket === 'head');
  for (const fk of ['idle', 'coil_low', 'strike_extend', 'recoil_guard', 'spell_channel']) {
    assert.ok(res.frameKeys.includes(fk), `gilius missing action rig frame ${fk}`);
    const f = res.spec.frames[fk];
    assert.ok(f && f.src && f.calibration && f.uvSockets, `gilius.${fk} must define src, calibration, uvSockets`);
    for (const sk of ['weaponPommel', 'weaponGrip', 'weaponTip', 'leadHand', 'rearHand', 'head', 'chest']) {
      assert.ok(f.uvSockets[sk], `gilius.${fk} missing socket ${sk}`);
    }
    const diskPath = path.resolve(process.cwd(), 'public', f.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(diskPath), `Missing WebP asset on disk: ${diskPath}`);
  }

  // 2. Explicit constraint: NO dragon or Bizarrian mount stageSummon on any Gilius card
  for (const [cardKey, ch] of Object.entries(res.hits as Record<string, any>)) {
    assert.equal(ch.stageSummon ?? null, null, `gilius ${cardKey} must NOT spawn any dragon or mount stageSummon`);
  }

  // 3. All 15 cards & phases use loreful multi-frame poses
  assert.equal(res.hits.gilius_thunder_bolt.frameKey, 'spell_channel');
  assert.equal(res.hits.gilius_thunder_bolt.isCaster, true);
  assert.ok(res.hits.gilius_thunder_bolt.lungePx <= 0);
  assert.equal(res.hits.gilius_thunder_bolt.superfreeze.cardName, 'THUNDER BOLT');
  assert.equal(res.hits.gilius_thunder_bolt.battleScar.kind, 'scorch');

  assert.equal(res.hits.gilius_thunderheads_wrath.frameKey, 'spell_channel');
  assert.equal(res.hits.gilius_thunderheads_wrath.isCaster, true);
  assert.ok(res.hits.gilius_thunderheads_wrath.lungePx <= 0);
  assert.equal(res.hits.gilius_thunderheads_wrath.superfreeze.cardName, "THUNDERHEAD'S WRATH");
  assert.equal(res.hits.gilius_thunderheads_wrath.battleScar.kind, 'crater');

  assert.equal(res.hits.gilius_battle_axe_cleave.frameKey, 'strike_extend');
  assert.equal(res.hits.gilius_battle_axe_cleave.weaponTrail, true);
  assert.equal(res.hits.gilius_iron_beard_overhead.frameKey, 'strike_extend');
  assert.equal(res.hits.gilius_iron_beard_overhead.weaponTrail, true);
  assert.equal(res.hits.gilius_iron_beard_overhead.battleScar.kind, 'crater');
  assert.equal(res.hits.gilius_dwarven_headbutt.frameKey, 'strike_extend');
  assert.equal(res.hits.gilius_dwarven_tackle.frameKey, 'strike_extend');
  assert.equal(res.hits.gilius_storm_brace.frameSequence[0].frameKey, 'recoil_guard');
  assert.equal(res.hits.gilius_storm_brace.frameKey, 'strike_extend');
  assert.ok(res.stormBraceExceed.vfx.visualIntensity > res.stormBraceBase.vfx.visualIntensity, 'Storm Brace escalates VFX intensity when Exceeded');

  for (const meleeNormal of ['sweep', 'cross', 'grasp', 'assault', 'dive', 'spike', 'focus']) {
    assert.equal(res.hits[meleeNormal].frameKey, 'strike_extend', `gilius ${meleeNormal} should use strike_extend`);
  }
  assert.equal(res.hits.grasp.isThrowAttack, true);
  assert.equal(res.hits.block.frameKey, 'recoil_guard');

  assert.equal(res.revealThunder.frameKey, 'spell_channel');
  assert.equal(res.revealBrace.frameKey, 'recoil_guard');
  assert.equal(res.revealCleave.frameKey, 'coil_low');
  assert.equal(res.beforeHeadbutt.frameKey, 'coil_low');
  assert.equal(res.beforeTackle.frameKey, 'coil_low');
  assert.equal(res.beforeDive.frameKey, 'coil_low');
  assert.equal(res.beforeAssault.frameKey, 'coil_low');
  assert.equal(res.whiffWrath.frameKey, 'spell_channel');
  assert.equal(res.whiffWrath.isCaster, true);
  assert.equal(res.whiffCleave.frameKey, 'strike_extend');
  assert.equal(res.crossAfter.frameKey, 'recoil_guard');
  assert.equal(res.defendBlock.frameKey, 'recoil_guard');
  assert.equal(res.defendStun.frameKey, 'recoil_guard');
  assert.equal(res.stunned.frameKey, 'recoil_guard');
  assert.equal(res.boost.frameKey, 'spell_channel');
  assert.equal(res.exceed.frameKey, 'spell_channel');

  // 4. Loreful Gilius hit headlines
  assert.equal(res.headlines.bolt.headline, 'THUNDER BOLT!!');
  assert.equal(res.headlines.wrath.headline, "THUNDERHEAD'S WRATH!!");
  assert.equal(res.headlines.cleave.headline, 'BATTLE-AXE CLEAVE!!');
  assert.equal(res.headlines.overhead.headline, 'IRON-BEARD CRUSH!!');
  assert.equal(res.headlines.headbutt.headline, 'DWARVEN HEADBUTT!!');
  assert.equal(res.headlines.tackle.headline, 'DWARVEN RAM!!');
  assert.equal(res.headlines.brace.headline, 'STORM COUNTER!!');
});

test('Ryu, Tyris, Ax Battler & Gilius animation parity: Breakout frames, reducedHitStop Superfreeze, headlines & weaponTip stage routing', () => {
  const ctx = loadGameSandbox();
  const res = vm.runInContext(`(() => {
    const ryuSpec = getStandeeSpec('ryu');
    const ryuFrameKeys = Object.keys((ryuSpec && ryuSpec.frames) || {});
    const ryuCards = [
      'hadoken_ryu', 'shoryuken_ryu', 'metsu_shoryuken', 'metsu_hadoken',
      'tatsumaki_ryu', 'one_inch_punch', 'donkey_kick',
      'sweep', 'cross', 'grasp', 'assault', 'dive', 'spike', 'focus', 'block',
    ];
    const ryuHits = Object.fromEntries(ryuCards.map(k => [
      k,
      resolveStandeeChoreography('ryu', k, 'hit_attack', { damageDealt: 5, rangeSpaces: 2, exceeded: false }),
    ]));
    const ryuReveals = Object.fromEntries(['metsu_hadoken', 'hadoken_ryu', 'shoryuken_ryu', 'metsu_shoryuken', 'sweep', 'cross'].map(k => [
      k,
      resolveStandeeChoreography('ryu', k, 'reveal', {}),
    ]));
    const ryuBefores = Object.fromEntries(['dive', 'tatsumaki_ryu', 'assault', 'shoryuken_ryu', 'metsu_shoryuken'].map(k => [
      k,
      resolveStandeeChoreography('ryu', k, 'before', {}),
    ]));
    const ryuWhiffs = Object.fromEntries(['metsu_hadoken', 'hadoken_ryu', 'shoryuken_ryu', 'metsu_shoryuken', 'donkey_kick', 'tatsumaki_ryu', 'one_inch_punch'].map(k => [
      k,
      resolveStandeeChoreography('ryu', k, 'range', { hitLanded: false }),
    ]));
    const ryuLifecycle = {
      prepare: resolveStandeeChoreography('ryu', null, 'prepare', {}),
      boost: resolveStandeeChoreography('ryu', 'hadoken_ryu', 'boost', {}),
      exceed: resolveStandeeChoreography('ryu', null, 'exceed', { exceeded: true }),
      defendBlock: resolveStandeeChoreography('ryu', 'block', 'hit_defend', { damageDealt: 0 }),
      defendStun: resolveStandeeChoreography('ryu', 'sweep', 'hit_defend', { damageDealt: 6, stunned: true }),
      defendGrit: resolveStandeeChoreography('ryu', 'focus', 'hit_defend', { damageDealt: 2, stunned: false, effectiveArmor: 2 }),
      stunned: resolveStandeeChoreography('ryu', null, 'stunned', {}),
    };

    const crossFighter = {
      tyrisPrepare: resolveStandeeChoreography('tyris', null, 'prepare', {}),
      axPrepare: resolveStandeeChoreography('axbattler', null, 'prepare', {}),
      giliusPrepare: resolveStandeeChoreography('gilius', null, 'prepare', {}),
      tyrisExceed: resolveStandeeChoreography('tyris', null, 'exceed', { exceeded: true }),
      axBoost: resolveStandeeChoreography('axbattler', 'ax_broadsword_slash', 'boost', {}),
    };

    const reducedSuperfreeze = {
      tyrisPillars: resolveStandeeChoreography('tyris', 'tyris_fire_pillars', 'hit_attack', { damageDealt: 6, reducedHitStop: true }),
      tyrisBreath: resolveStandeeChoreography('tyris', 'tyris_dragons_breath', 'hit_attack', { damageDealt: 6, reducedHitStop: true }),
      ryuMetsuHado: resolveStandeeChoreography('ryu', 'metsu_hadoken', 'hit_attack', { damageDealt: 6, reducedHitStop: true }),
      ryuMetsuShoryu: resolveStandeeChoreography('ryu', 'metsu_shoryuken', 'hit_attack', { damageDealt: 6, reducedHitStop: true }),
      axVolcano: resolveStandeeChoreography('axbattler', 'ax_volcano_eruption', 'hit_attack', { damageDealt: 6, reducedHitStop: true }),
      giliusBolt: resolveStandeeChoreography('gilius', 'gilius_thunder_bolt', 'hit_attack', { damageDealt: 6, reducedHitStop: true }),
    };

    const normalSuperfreeze = {
      tyrisPillars: resolveStandeeChoreography('tyris', 'tyris_fire_pillars', 'hit_attack', { damageDealt: 6, reducedHitStop: false }),
      tyrisBreath: resolveStandeeChoreography('tyris', 'tyris_dragons_breath', 'hit_attack', { damageDealt: 6, reducedHitStop: false }),
      ryuMetsuHado: resolveStandeeChoreography('ryu', 'metsu_hadoken', 'hit_attack', { damageDealt: 6, reducedHitStop: false }),
      ryuMetsuShoryu: resolveStandeeChoreography('ryu', 'metsu_shoryuken', 'hit_attack', { damageDealt: 6, reducedHitStop: false }),
    };

    const headlines = {
      metsuHado: HitParticleEngine.classifyHitTier({ cardKey: 'metsu_hadoken', cardType: 'ultra', damage: 6 }),
      metsuShoryu: HitParticleEngine.classifyHitTier({ cardKey: 'metsu_shoryuken', cardType: 'ultra', damage: 6 }),
      shoryuken: HitParticleEngine.classifyHitTier({ cardKey: 'shoryuken_ryu', cardType: 'special', damage: 5 }),
      tatsumaki: HitParticleEngine.classifyHitTier({ cardKey: 'tatsumaki_ryu', cardType: 'special', damage: 4 }),
      oneInch: HitParticleEngine.classifyHitTier({ cardKey: 'one_inch_punch', cardType: 'special', damage: 5 }),
      donkey: HitParticleEngine.classifyHitTier({ cardKey: 'donkey_kick', cardType: 'special', damage: 5 }),
      hadoken: HitParticleEngine.classifyHitTier({ cardKey: 'hadoken_ryu', cardType: 'special', damage: 4 }),
      firePillars: HitParticleEngine.classifyHitTier({ cardKey: 'tyris_fire_pillars', cardType: 'ultra', damage: 6 }),
      dragonsBreath: HitParticleEngine.classifyHitTier({ cardKey: 'tyris_dragons_breath', cardType: 'ultra', damage: 6 }),
      amazonSaber: HitParticleEngine.classifyHitTier({ cardKey: 'tyris_amazon_saber', cardType: 'special', damage: 5 }),
      redDragon: HitParticleEngine.classifyHitTier({ cardKey: 'tyris_red_dragon_mount', cardType: 'special', damage: 5 }),
      broadswordSlash: HitParticleEngine.classifyHitTier({ cardKey: 'ax_broadsword_slash', cardType: 'special', damage: 4 }),
      barbarianParry: HitParticleEngine.classifyHitTier({ cardKey: 'ax_barbarian_parry', cardType: 'special', damage: 3 }),
    };

    return {
      ryuSpec,
      ryuFrameKeys,
      ryuHits,
      ryuReveals,
      ryuBefores,
      ryuWhiffs,
      ryuLifecycle,
      crossFighter,
      reducedSuperfreeze,
      normalSuperfreeze,
      headlines,
    };
  })()`, ctx);

  // 1. Validate new Ryu Breakout Action Frame assets & calibrations
  for (const [fk, expectedW, expectedH] of [
    ['shoryuken_rise', 478, 640],
    ['side_kick', 1024, 572],
  ] as Array<[string, number, number]>) {
    assert.ok(res.ryuFrameKeys.includes(fk), `ryu missing Breakout frame ${fk}`);
    const f = res.ryuSpec.frames[fk];
    assert.ok(f && f.src && f.calibration && f.uvSockets, `ryu.${fk} missing metadata`);
    const filePath = path.join(ROOT, 'public', f.src.slice(1));
    assert.ok(fs.existsSync(filePath), `ryu.${fk} missing WebP file on disk: ${filePath}`);
    const buf = fs.readFileSync(filePath);
    assert.equal(buf.toString('ascii', 12, 16), 'VP8X', `ryu.${fk} must be VP8X`);
    assert.ok((buf[20] & 0x10) !== 0, `ryu.${fk} must have VP8X alpha flag`);
    const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    assert.equal(w, expectedW, `ryu.${fk} width`);
    assert.equal(h, expectedH, `ryu.${fk} height`);
    assert.equal(f.calibration.width, expectedW);
    assert.equal(f.calibration.height, expectedH);
    assert.ok(Math.abs((f.calibration.anchorXRatio + f.calibration.muzzleRel.dx) - 0.72) <= 0.002);
    for (const sk of ['leadHand', 'rearHand', 'leadFoot', 'rearFoot', 'chest', 'head']) {
      assert.ok(f.uvSockets[sk], `ryu.${fk} missing socket ${sk}`);
    }
  }

  // 2. Ryu all 15 cards & phases map to energetic non-idle poses returning to idle
  assert.equal(res.ryuHits.shoryuken_ryu.frameKey, 'shoryuken_rise');
  assert.equal(res.ryuHits.metsu_shoryuken.frameKey, 'shoryuken_rise');
  assert.equal(res.ryuHits.donkey_kick.frameKey, 'side_kick');
  assert.equal(res.ryuHits.tatsumaki_ryu.frameKey, 'side_kick');
  assert.equal(res.ryuHits.spike.frameKey, 'side_kick');
  assert.equal(res.ryuHits.dive.frameKey, 'side_kick');
  assert.equal(res.ryuHits.hadoken_ryu.frameKey, 'hadoken_cast');
  assert.equal(res.ryuHits.metsu_hadoken.frameKey, 'hadoken_cast');
  assert.equal(res.ryuHits.one_inch_punch.frameKey, 'hadoken_cast');
  assert.equal(res.ryuHits.assault.frameKey, 'cross_strike');
  assert.equal(res.ryuHits.grasp.frameKey, 'metsu_charge');
  assert.equal(res.ryuHits.focus.frameKey, 'cross_strike');
  assert.equal(res.ryuHits.sweep.frameKey, 'sweep_active');
  assert.equal(res.ryuHits.cross.frameKey, 'cross_strike');
  assert.equal(res.ryuHits.block.frameKey, 'cross_retreat');
  for (const [k, ch] of Object.entries(res.ryuHits) as Array<[string, any]>) {
    assert.notEqual(ch.frameKey, 'idle', `ryu hit_attack ${k} must not use idle`);
    if (Array.isArray(ch.frameSequence)) {
      assert.equal(ch.frameSequence[ch.frameSequence.length - 1].frameKey, 'idle', `ryu ${k} frameSequence must end in idle`);
    }
  }

  assert.equal(res.ryuReveals.metsu_hadoken.frameKey, 'metsu_charge');
  assert.equal(res.ryuReveals.hadoken_ryu.frameKey, 'hadoken_windup');
  assert.equal(res.ryuReveals.shoryuken_ryu.frameKey, 'sweep_windup');
  assert.equal(res.ryuReveals.metsu_shoryuken.frameKey, 'sweep_windup');
  assert.equal(res.ryuReveals.sweep.frameKey, 'sweep_windup');
  assert.equal(res.ryuReveals.cross.frameKey, 'cross_windup');

  for (const [k, ch] of Object.entries(res.ryuBefores) as Array<[string, any]>) {
    assert.notEqual(ch.frameKey, 'idle', `ryu before ${k} must not use idle`);
  }
  assert.equal(res.ryuWhiffs.metsu_hadoken.frameKey, 'hadoken_cast');
  assert.equal(res.ryuWhiffs.hadoken_ryu.frameKey, 'hadoken_cast');
  assert.equal(res.ryuWhiffs.shoryuken_ryu.frameKey, 'shoryuken_rise');
  assert.equal(res.ryuWhiffs.metsu_shoryuken.frameKey, 'shoryuken_rise');
  assert.equal(res.ryuWhiffs.donkey_kick.frameKey, 'side_kick');
  assert.equal(res.ryuWhiffs.tatsumaki_ryu.frameKey, 'side_kick');
  assert.equal(res.ryuWhiffs.one_inch_punch.frameKey, 'hadoken_cast');

  assert.equal(res.ryuLifecycle.prepare.frameKey, 'cross_windup');
  assert.equal(res.ryuLifecycle.boost.frameKey, 'metsu_charge');
  assert.equal(res.ryuLifecycle.exceed.frameKey, 'metsu_charge');
  assert.equal(res.ryuLifecycle.defendBlock.frameKey, 'cross_retreat');
  assert.equal(res.ryuLifecycle.defendStun.frameKey, 'cross_retreat');
  assert.equal(res.ryuLifecycle.defendGrit.frameKey, 'cross_retreat');
  assert.equal(res.ryuLifecycle.stunned.frameKey, 'cross_retreat');

  // 3. Cross-fighter lifecycle & boost VFX parity
  assert.equal(res.crossFighter.tyrisPrepare.frameKey, 'coil_low');
  assert.equal(res.crossFighter.axPrepare.frameKey, 'coil_low');
  assert.equal(res.crossFighter.giliusPrepare.frameKey, 'coil_low');
  assert.equal(res.crossFighter.tyrisExceed.frameKey, 'spell_channel');
  assert.equal(res.crossFighter.axBoost.vfx.type, 'ga_magic_potion');

  // 4. reducedHitStop gates Superfreeze on all Ultra attacks
  for (const [k, ch] of Object.entries(res.normalSuperfreeze) as Array<[string, any]>) {
    assert.ok(ch.superfreeze && ch.superfreeze.cardName, `${k} must emit superfreeze when reducedHitStop is false`);
  }
  for (const [k, ch] of Object.entries(res.reducedSuperfreeze) as Array<[string, any]>) {
    assert.equal(ch.superfreeze, null, `${k} must suppress superfreeze when reducedHitStop is true`);
  }

  // 5. Loreful signature impact headlines
  assert.equal(res.headlines.metsuHado.headline, 'METSU HADOKEN!!');
  assert.equal(res.headlines.metsuShoryu.headline, 'METSU SHORYUKEN!!');
  assert.equal(res.headlines.shoryuken.headline, 'SHORYUKEN!!');
  assert.equal(res.headlines.tatsumaki.headline, 'TATSUMAKI!!');
  assert.equal(res.headlines.oneInch.headline, 'ONE-INCH PUNCH!!');
  assert.equal(res.headlines.donkey.headline, 'DONKEY KICK!!');
  assert.equal(res.headlines.hadoken.headline, 'HADOKEN!!');
  assert.equal(res.headlines.firePillars.headline, 'FIRE PILLARS!!');
  assert.equal(res.headlines.dragonsBreath.headline, "DRAGON'S BREATH!!");
  assert.equal(res.headlines.amazonSaber.headline, 'AMAZON SABER!!');
  assert.equal(res.headlines.redDragon.headline, 'RED DRAGON!!');
  assert.equal(res.headlines.broadswordSlash.headline, 'BROADSWORD SLASH!!');
  assert.equal(res.headlines.barbarianParry.headline, 'BARBARIAN PARRY!!');

  // 6. Stage routing includes axbattler & gilius alongside tyris for weaponTip hoverShift & smear/keyword sockets
  const stageSrc = fs.readFileSync(path.join(ROOT, 'game/standee-stage.js'), 'utf8');
  assert.match(stageSrc, /ax_volcano_eruption.*potion|potion[\s\S]{0,160}ax_volcano_eruption/);
  assert.match(stageSrc, /\(f\.charKey === 'tyris' \|\| f\.charKey === 'axbattler' \|\| f\.charKey === 'gilius'\)\s*\?\s*'weaponTip'/);
  assert.match(stageSrc, /resolveStrikeSocketName\(f\.charKey,\s*f\.choreo && f\.choreo\.cardKey\)/);
});

test('Full 94-fighter choreography audit invariants: zero frame/poseKind/VFX leaks, Ken 9-frame parity, Ultra superfreeze, Faust socket & socket/zone routing', () => {
  const ctx = loadGameSandbox();
  const res = JSON.parse(vm.runInContext(`JSON.stringify((() => {
    const commonKeys = ['sweep', 'cross', 'grasp', 'assault', 'dive', 'spike', 'focus', 'block'];
    const missingFrameLeaks = [];
    const poseKindLeaks = [];
    const vfxLeaks = [];

    for (const id of Object.keys(CHARACTERS)) {
      const spec = FIGHTER_STANDEES[id];
      const validFrames = new Set(Object.keys((spec && spec.frames) || { idle: true }));
      const cardKeys = [...commonKeys, ...((CHARACTERS[id].specials || []).map(c => c.key || c.id).filter(Boolean))];
      for (const ck of cardKeys) {
        for (const phase of ['prepare', 'boost', 'exceed', 'reveal', 'before', 'range_whiff', 'hit_attack', 'hit_defend', 'after', 'stunned']) {
          const realPhase = phase === 'range_whiff' ? 'range' : phase;
          const pCtx = phase === 'range_whiff' ? { hitLanded: false } : { damageDealt: 5, exceeded: true };
          const ch = resolveStandeeChoreography(id, ck, realPhase, pCtx);
          if (ch.frameKey && !validFrames.has(ch.frameKey)) {
            missingFrameLeaks.push({ id, ck, phase, frameKey: ch.frameKey });
          }
          if (Array.isArray(ch.frameSequence)) {
            for (const step of ch.frameSequence) {
              if (!validFrames.has(step.frameKey)) {
                missingFrameLeaks.push({ id, ck, phase, seqFrameKey: step.frameKey });
              }
            }
          }
          const pk = ch.poseKind || '';
          if (pk.startsWith('ryu_') && id !== 'ryu') poseKindLeaks.push({ id, ck, phase, pk });
          if (pk.startsWith('ken_') && id !== 'ken') poseKindLeaks.push({ id, ck, phase, pk });
          if (pk.startsWith('cammy_') && id !== 'cammy') poseKindLeaks.push({ id, ck, phase, pk });
          if (pk.startsWith('zangief_') && id !== 'zangief') poseKindLeaks.push({ id, ck, phase, pk });
          if ((pk.startsWith('ax_') || pk.startsWith('tyris_') || pk.startsWith('gilius_') || pk.startsWith('deathadder_')) && !['axbattler', 'tyris', 'gilius', 'deathadder'].includes(id)) {
            poseKindLeaks.push({ id, ck, phase, pk });
          }
          const vt = (ch.vfx && ch.vfx.type) || '';
          if (vt.startsWith('ryu_') && id !== 'ryu') vfxLeaks.push({ id, ck, phase, vt });
          if (vt.startsWith('ken_') && id !== 'ken') vfxLeaks.push({ id, ck, phase, vt });
        }
      }
    }

    const kenCards = ['hadoken_ken', 'shoryuken_ken', 'shinryuken', 'tatsumaki_ken', 'guren_senpukyaku', 'axe_kick', 'knee_bash', 'sweep', 'cross', 'grasp', 'assault', 'dive', 'spike', 'focus', 'block'];
    const kenHits = Object.fromEntries(kenCards.map(k => [k, resolveStandeeChoreography('ken', k, 'hit_attack', { damageDealt: 5, rangeSpaces: 2 })]));
    const kenLifecycle = {
      prepare: resolveStandeeChoreography('ken', null, 'prepare', {}),
      boost: resolveStandeeChoreography('ken', 'focus', 'boost', {}),
      exceed: resolveStandeeChoreography('ken', null, 'exceed', { exceeded: true }),
      defendBlock: resolveStandeeChoreography('ken', 'block', 'hit_defend', { damageDealt: 0 }),
      stunned: resolveStandeeChoreography('ken', null, 'stunned', {}),
    };

    const ultraSfPairs = [
      ['ken', 'shinryuken'],
      ['ken', 'guren_senpukyaku'],
      ['cammy', 'gyro_drive_smasher'],
      ['cammy', 'cqc'],
      ['zangief', 'siberian_blizzard'],
      ['zangief', 'ultimate_atomic_buster'],
      ['deathadder', 'deathadder_crushing_judgment'],
      ['deathadder', 'deathadder_wrath_of_the_golden_axe'],
    ].map(([id, ck]) => ({
      id,
      ck,
      normalSf: resolveStandeeChoreography(id, ck, 'hit_attack', { damageDealt: 7, reducedHitStop: false }).superfreeze,
      reducedSf: resolveStandeeChoreography(id, ck, 'hit_attack', { damageDealt: 7, reducedHitStop: true }).superfreeze,
    }));

    const footChecks = [
      ['chunli', 'spinning_bird_kick'],
      ['guile', 'flash_kick'],
      ['sagat', 'tiger_knee'],
      ['ken', 'knee_bash'],
      ['akuma', 'tatsumaki_zankukyaku'],
      ['liukang', 'liukang_bicycle_kick'],
      ['goro', 'goro_telestomp'],
      ['johnnycage', 'johnnycage_shadow_kick'],
      ['poison', 'poison_shocking_heel'],
      ['roo', 'roo_kangaroo_dropkick'],
    ].map(([id, ck]) => ({ id, ck, sock: resolveStrikeSocketName(id, ck) }));

    const zoneChecks = {
      lowSlide: inferImpactZone('subzero_ice_slide'),
      lowKick: inferImpactZone('low_kick'),
      overheadKiss: inferImpactZone('may_overhead_kiss'),
      overheadStomp: inferImpactZone('goro_telestomp'),
      upperTiger: inferImpactZone('tiger_uppercut'),
      upperFlash: inferImpactZone('flash_kick'),
      projTiger: inferImpactZone('tiger_shot'),
      projSonic: inferImpactZone('sonic_boom'),
      projLightning: inferImpactZone('raiden_lightning_bolt'),
    };

    const faustTip = FIGHTER_STANDEES.faust.frames.idle.uvSockets.weaponTip;

    return {
      missingFrameLeaks,
      poseKindLeaks,
      vfxLeaks,
      kenHits,
      kenLifecycle,
      ultraSfPairs,
      footChecks,
      zoneChecks,
      faustTip,
    };
  })())`, ctx));

  assert.deepEqual(res.missingFrameLeaks, [], 'No fighter may receive a nonexistent frameKey or frameSequence step');
  assert.deepEqual(res.poseKindLeaks, [], 'No generic fighter may inherit character-prefixed poseKind');
  assert.deepEqual(res.vfxLeaks, [], 'No generic fighter may inherit character-prefixed VFX');

  for (const [ck, ch] of Object.entries(res.kenHits) as Array<[string, any]>) {
    assert.notEqual(ch.frameKey, 'idle', `ken hit_attack ${ck} must use Breakout action frame, not idle`);
    if (Array.isArray(ch.frameSequence)) {
      assert.equal(ch.frameSequence[ch.frameSequence.length - 1].frameKey, 'idle', `ken ${ck} frameSequence must return to idle`);
    }
  }
  assert.equal(res.kenLifecycle.prepare.frameKey, 'cross_windup');
  assert.equal(res.kenLifecycle.boost.frameKey, 'hadoken_windup');
  assert.equal(res.kenLifecycle.exceed.frameKey, 'hadoken_windup');
  assert.equal(res.kenLifecycle.defendBlock.frameKey, 'cross_retreat');
  assert.equal(res.kenLifecycle.stunned.frameKey, 'cross_retreat');

  for (const u of res.ultraSfPairs) {
    assert.ok(u.normalSf && u.normalSf.cardName, `${u.id}:${u.ck} must emit superfreeze`);
    assert.equal(u.reducedSf, null, `${u.id}:${u.ck} must respect reducedHitStop`);
  }

  for (const fc of res.footChecks) {
    assert.equal(fc.sock, 'leadFoot', `${fc.id}:${fc.ck} must route strike socket to leadFoot`);
  }

  assert.equal(res.zoneChecks.lowSlide, 'low');
  assert.equal(res.zoneChecks.lowKick, 'low');
  assert.equal(res.zoneChecks.overheadKiss, 'overhead');
  assert.equal(res.zoneChecks.overheadStomp, 'overhead');
  assert.equal(res.zoneChecks.upperTiger, 'uppercut');
  assert.equal(res.zoneChecks.upperFlash, 'uppercut');
  assert.equal(res.zoneChecks.projTiger, 'projectile');
  assert.equal(res.zoneChecks.projSonic, 'projectile');
  assert.equal(res.zoneChecks.projLightning, 'projectile');

  assert.deepEqual(res.faustTip, { normX: 0.911, h: 0.969 });

  const metaJson = fs.readFileSync(path.join(ROOT, 'metadata.json'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(metaJson, /94 fighters/);
  assert.match(indexHtml, /94 fighters/);
  assert.equal(metaJson.includes('41 fighters'), false);
  assert.equal(indexHtml.includes('41 fighters'), false);
});

