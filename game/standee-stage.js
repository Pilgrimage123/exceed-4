// ============================================================
// STANDEE STAGE — WebGL2 4x6 Deformable Mesh + Canvas2D Fallback + VFX
// ============================================================
// Persistent 60 FPS stage mounted in #standee-stage-root (outside #app so
// paint() DOM replacements never tear down GL context or clip active motion).
// Layer z-index (50) renders above the stone board (.board z=2..6), beneath
// drawers/modals (z>=95) and foreground sparks/callouts (#fx-overlay-root z=1120).

const StandeeStage = (() => {
  const GRID_COLS = 8;
  const GRID_ROWS = 10;
  const VERTEX_COLS = GRID_COLS + 1; // 9
  const VERTEX_ROWS = GRID_ROWS + 1; // 11
  const VERTEX_COUNT = VERTEX_COLS * VERTEX_ROWS; // 99
  const FLOATS_PER_VERTEX = 6; // [x, y, u0, v0, h, alpha] -> Float32Array(594)
  const INDEX_COUNT = GRID_COLS * GRID_ROWS * 6; // 480
  const TRAIL_SAMPLES = 8;
  const MAX_BATTLE_SCARS = 6;

  let mounted = false;
  let rootEl = null;
  let glCanvas = null;
  let vfxCanvas = null;
  let gl = null;
  let vfxCtx = null;
  let fallback2dCtx = null;
  let useWebGL2 = false;

  // WebGL2 program & pre-allocated Zero-GC geometry buffers
  let program = null;
  let vao = null;
  let vbo = null;
  let ibo = null;
  let uniforms = {};
  let vertexBuf = null;
  let indexBuf = null;
  const textures = new Map(); // characterKey -> { tex, width, height }
  const textureLru = [];
  const MAX_CACHED_TEXTURES = 96;

  let rafId = 0;
  let lastTimeMs = 0;
  let stageClockSec = 0;
  let viewportW = 1280;
  let viewportH = 720;
  let dpr = 1;

  let dimmerAlpha = 0;
  let dimmerTarget = 0;
  let boardBounds = null;
  let spaceRects = []; // index 0..8 -> { left, top, width, height, cx, groundY }
  let domMetricsDirty = true;
  let lastDomSyncMs = 0;
  let inStrikePlayback = false;
  let strikeSpaces = { p1: null, p2: null };
  let lastKnownActors = new Set();
  let clashSparkTimer = 0;
  let exceedSequence = null; // { pid, charKey, space, x, groundY, width, height, battleCry, subCry, elapsed, duration }
  let cameraZoomCur = 0;
  let cameraZoomTarget = 0;
  let cameraTiltCur = 0;
  let cameraTiltTarget = 0;
  let cameraPanXCur = 0;
  let cameraPanXTarget = 0;

  const afterimages = []; // pooled-style active trail records
  const projectiles = [];
  const stageVfx = [];
  const stageParticles = []; // live physics particles for Hadoken/Metsu charge, flight, muzzle, and detonation
  const MAX_STAGE_PARTICLES = 420;

  const COMBAT_TIME_SCALE = 1.9;
  function getCombatTimeScale() {
    return isReducedMotion() ? 1.0 : COMBAT_TIME_SCALE;
  }

  // Standee Lab host redirection, time control & diagnostic overlays
  let labContext = null; // { scopeEl, getPlayers, zIndex }
  let labTimeSpeed = 1;
  let labPaused = false;
  let labFps = 60;
  const labOverlays = { sockets: false, guides: false, mesh: false };

  function resetTransientStageState() {
    superfreezeSeq = null;
    superfreezeFiredThisStrike.p1 = false;
    superfreezeFiredThisStrike.p2 = false;
    impactFrameTimer = 0;
    activeSummons.length = 0;
    projectiles.length = 0;
    stageVfx.length = 0;
    afterimages.length = 0;
    stageParticles.length = 0;
    exceedSequence = null;
    dimmerTarget = 0;
    dimmerAlpha = 0;
    cameraZoomCur = 0;
    cameraZoomTarget = 0;
    cameraTiltCur = 0;
    cameraTiltTarget = 0;
    cameraPanXCur = 0;
    cameraPanXTarget = 0;
    inStrikePlayback = false;
    strikeSpaces = { p1: null, p2: null };
    for (const pid of ['p1', 'p2']) {
      const f = fighters[pid];
      if (!f) continue;
      f.choreo = null;
      f.additiveChoreo = null;
      f.initialized = false;
      f.moving = false;
      f.flipping = false;
      f.pendingCast = null;
      f.hitstopRemaining = 0;
      f.shudderRemaining = 0;
    }
  }

  function setLabContext(ctx) {
    labContext = ctx || null;
    resetTransientStageState();
    clearBattleScars();
    if (rootEl && rootEl.style) {
      rootEl.style.zIndex = labContext ? String(labContext.zIndex || 1095) : '';
    }
    if (!labContext) {
      labPaused = false;
      labTimeSpeed = 1;
      labOverlays.sockets = false;
      labOverlays.guides = false;
      labOverlays.mesh = false;
    }
    syncAfterRender();
  }

  function resetLabStage() {
    resetTransientStageState();
    clearBattleScars();
    domMetricsDirty = true;
    syncDomMetrics(true);
  }

  function setLabTimeControl(opts) {
    if (!opts) return;
    if (opts.speed != null && Number.isFinite(Number(opts.speed))) {
      labTimeSpeed = Math.max(0.05, Math.min(4, Number(opts.speed)));
    }
    if (opts.paused != null) {
      labPaused = !!opts.paused;
    }
  }

  function setLabOverlays(opts) {
    if (!opts) return;
    if (opts.sockets != null) labOverlays.sockets = !!opts.sockets;
    if (opts.guides != null) labOverlays.guides = !!opts.guides;
    if (opts.mesh != null) labOverlays.mesh = !!opts.mesh;
  }

  // 3-layer Finisher & Stage Summon state (strictly inside #standee-stage-root z-index 50)
  let superfreezeSeq = null; // { pid, charKey, cardName, accent, elapsed, duration, freezeRemaining }
  const superfreezeFiredThisStrike = { p1: false, p2: false };
  let impactFrameTimer = 0; // 32ms stark flash strictly on Ultra or Confirmed Lethal contact
  let impactFrameColor = '#ffffff';
  const activeSummons = []; // { summonKey, pid, defPid, startX, targetX, groundY, height, facingSign, elapsed, duration }
  const battleScars = []; // pre-allocated fixed MAX_BATTLE_SCARS (6) ring buffer
  let battleScarHead = 0;
  for (let _i = 0; _i < MAX_BATTLE_SCARS; _i++) {
    battleScars.push({ active: false, kind: 'scorch', x: 0, groundY: 0, width: 90, color: '#ff4d2e', elapsed: 0, duration: 9.0 });
  }
  const popoutImgCache = new Map();

  function getPopoutImage(charKey) {
    if (!charKey || typeof FIGHTER_POPOUTS === 'undefined' || !FIGHTER_POPOUTS) return null;
    const entry = FIGHTER_POPOUTS[charKey];
    if (!entry || (!entry.overhang && !entry.base)) return null;
    if (popoutImgCache.has(charKey)) {
      const cached = popoutImgCache.get(charKey);
      return cached && cached.complete && cached.naturalWidth > 0 ? cached : null;
    }
    if (typeof Image === 'undefined') return null;
    const img = new Image();
    img.decoding = 'async';
    const raw = entry.overhang || entry.base;
    img.src = (typeof withPortraitRev === 'function') ? withPortraitRev(raw) : raw;
    popoutImgCache.set(charKey, img);
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  function addBattleScar(x, groundY, kind = 'scorch', color = '#ff4d2e', width = 104) {
    const slot = battleScars[battleScarHead % MAX_BATTLE_SCARS];
    battleScarHead = (battleScarHead + 1) % MAX_BATTLE_SCARS;
    slot.active = true;
    slot.kind = kind || 'scorch';
    slot.x = x;
    slot.groundY = groundY;
    slot.width = width;
    slot.color = color || '#ff4d2e';
    slot.elapsed = 0;
    slot.duration = 9.0;
  }

  function clearBattleScars() {
    for (let i = 0; i < MAX_BATTLE_SCARS; i++) {
      battleScars[i].active = false;
      battleScars[i].elapsed = 0;
    }
  }

  function triggerSuperfreeze(pid, charKey, sfSpec) {
    if (!sfSpec || superfreezeFiredThisStrike[pid]) return;
    superfreezeFiredThisStrike[pid] = true;
    const reduced = isReducedMotion();
    superfreezeSeq = {
      pid,
      charKey,
      cardName: sfSpec.cardName || 'ULTRA',
      accent: sfSpec.accent || '#fde047',
      elapsed: 0,
      duration: reduced ? 0.24 : 0.42,
      freezeRemaining: reduced ? 0 : 0.26,
    };
    getPopoutImage(charKey);
  }

  function spawnStageSummon(pid, defPid, summonKey, durationSec = 0.92) {
    if (!summonKey || typeof getStageSummonSpec !== 'function') return;
    const spec = getStageSummonSpec(summonKey);
    if (!spec) return;
    const att = fighters[pid];
    const def = fighters[defPid];
    if (!att || !att.active) return;
    if (typeof StandeeAssets !== 'undefined' && StandeeAssets.ensureSummonLoaded) {
      StandeeAssets.ensureSummonLoaded(summonKey);
    }
    const scale = getCombatTimeScale();
    activeSummons.push({
      summonKey,
      spec,
      pid,
      defPid,
      startX: att.x,
      targetX: (def && def.active) ? def.x : (att.x + att.facingSign * 260),
      groundY: att.groundY,
      height: att.height,
      facingSign: att.facingSign,
      elapsed: 0,
      duration: Math.max(0.45, durationSec * scale),
      waitForSuperfreeze: !!(superfreezeSeq && superfreezeSeq.freezeRemaining > 0 && !isReducedMotion()),
    });
  }

  const fighters = {
    p1: createFighterRuntime('p1'),
    p2: createFighterRuntime('p2'),
  };

  // Scratch objects reused inside rAF to keep GC zero
  const _spineOut = { dx: 0, dy: 0, rotRad: 0, scaleX: 1 };
  const _vertOut = { x: 0, y: 0 };
  const _meshParams = {
    anchorXRatio: 0.5,
    footBottomRatio: 0.98,
    width: 120,
    height: 180,
    anchorX: 0,
    groundY: 0,
    facingScale: 1,
    spine: _spineOut,
    spring: null,
    shearPx: 0,
    hopOffsetY: 0,
    wholeRotRad: 0,
    pivotHRatio: 0.38,
    torsoTorqueRad: 0,
    weaponRig: null,
    verletZone: null,
    verletDeltaX: 0,
    verletDeltaY: 0,
    _skipWeaponRig: false,
  };

  function createFighterRuntime(pid) {
    return {
      pid,
      charKey: null,
      initialized: false,
      active: false,
      exceeded: false,
      activeBoostCount: 0,
      activeBoostLabel: '',
      wildSwingHazard: false,
      domAnchor: null,
      space: 0,
      x: 0,
      startX: 0,
      targetX: 0,
      moveElapsed: 0,
      moveDuration: 0.32,
      moving: false,
      moveKind: 'advance',
      vx: 0,
      groundY: 0,
      width: 120,
      height: 180,
      facingSign: pid === 'p1' ? 1 : -1,
      flipStartSign: pid === 'p1' ? 1 : -1,
      flipTargetSign: pid === 'p1' ? 1 : -1,
      flipElapsed: 1,
      flipDuration: 0.18,
      flipping: false,
      flipHopHeight: 18,
      spring: (typeof StandeeRigMath !== 'undefined')
        ? StandeeRigMath.createSpringState()
        : { scaleX: 1, scaleY: 1, velX: 0, velY: 0 },
      springStiffness: 360,
      springDamping: 22,
      spineKnots: (typeof StandeeRigMath !== 'undefined')
        ? StandeeRigMath.createFourKnotSpine()
        : [{ dx: 0, dy: 0, rotRad: 0, scaleX: 1 }, { dx: 0, dy: 0, rotRad: 0, scaleX: 1 }, { dx: 0, dy: 0, rotRad: 0, scaleX: 1 }, { dx: 0, dy: 0, rotRad: 0, scaleX: 1 }],
      choreo: null,
      choreoElapsed: 0,
      choreoDuration: 0,
      choreoTargetDistPx: 0,
      additiveChoreo: null, // Track 2 additive hit-flinch / super-armor grit
      additiveElapsed: 0,
      additiveDuration: 0,
      hitstopRemaining: 0,
      pendingHitstopSec: 0,
      hitstopTriggerU: 0.16,
      pendingContact: null,
      pendingCast: null,
      pendingHitMove: null,
      holdStunnedUntilBeat: false,
      flashRemaining: 0,
      flashDuration: 0.065,
      flashColorRgb: [1, 1, 1],
      auraFlare: 0,
      exceedTrailTimer: 0,
      desaturateAmount: 0,
      shudderRemaining: 0,
      shudderHz: 0,
      afterimageCooldown: 0,
      afterimageLeft: 0,
      afterimageCfg: null,
      ironWallChainsTimer: 0,
      cammyCrossUpFlashTimer: 0,
      lastSideSwapped: false,
      activeFrameKey: 'idle',
      prevFrameKey: 'idle',
      smearTimer: 0,
      smearDuration: 0.024,
      smearFromX: 0,
      smearFromY: 0,
      smearToX: 0,
      smearToY: 0,
      verletStrip: (typeof StandeeRigMath !== 'undefined' && StandeeRigMath.createVerletStrip)
        ? StandeeRigMath.createVerletStrip(3)
        : null,
      trailBuf: (typeof Float32Array !== 'undefined') ? new Float32Array(TRAIL_SAMPLES * 4) : null,
      trailHead: 0,
      trailCount: 0,
      trailFrameKey: null,
      life: 30,
      boostArchetypes: [],
      hoverShift: { dx: 0, dy: 0, socket: null, glintTimer: 0 },
      exGhostTimer: 0,
      critRingTimer: 0,
      isAttackerInHitstop: false,
      hitstopDirX: 1,
      zPriority: pid === 'p1' ? 2 : 2,
    };
  }

  function isReducedMotion() {
    if (typeof UXSettings !== 'undefined' && UXSettings.get && UXSettings.get('reducedHitStop')) return true;
    if (typeof window !== 'undefined' && window.matchMedia) {
      try {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
      } catch (_) {}
    }
    return false;
  }

  function canUseDom() {
    return (
      typeof document !== 'undefined' &&
      typeof window !== 'undefined' &&
      typeof document.createElement === 'function' &&
      typeof requestAnimationFrame === 'function'
    );
  }

  function buildMeshIndexBuffer() {
    if (typeof Uint16Array === 'undefined') return null;
    const idx = new Uint16Array(INDEX_COUNT);
    let ptr = 0;
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const i0 = r * VERTEX_COLS + c;
        const i1 = i0 + 1;
        const i2 = i0 + VERTEX_COLS;
        const i3 = i2 + 1;
        idx[ptr++] = i0; idx[ptr++] = i2; idx[ptr++] = i1;
        idx[ptr++] = i1; idx[ptr++] = i2; idx[ptr++] = i3;
      }
    }
    return idx;
  }

  function compileShader(context, type, source) {
    const sh = context.createShader(type);
    if (!sh) return null;
    context.shaderSource(sh, source);
    context.compileShader(sh);
    if (!context.getShaderParameter(sh, context.COMPILE_STATUS)) {
      context.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function initWebGL2(canvas) {
    if (!canvas || !canvas.getContext) return false;
    let ctx = null;
    try {
      ctx = canvas.getContext('webgl2', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch (_) {
      ctx = null;
    }
    if (!ctx) return false;

    const vsSrc = `#version 300 es
      precision highp float;
      uniform vec2 u_resolution;
      layout(location = 0) in vec2 a_pos;
      layout(location = 1) in vec2 a_uv0;
      layout(location = 2) in float a_h;
      layout(location = 3) in float a_alpha;
      out vec2 v_uv0;
      out float v_h;
      out float v_alpha;
      void main() {
        vec2 zeroToOne = a_pos / u_resolution;
        vec2 clip = zeroToOne * 2.0 - 1.0;
        gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
        v_uv0 = a_uv0;
        v_h = a_h;
        v_alpha = a_alpha;
      }
    `;

    const fsSrc = `#version 300 es
      precision mediump float;
      uniform sampler2D u_tex;
      uniform vec3 u_flashColor;
      uniform float u_flashAmount;
      uniform vec3 u_tintColor;
      uniform float u_tintAmount;
      uniform vec3 u_rimColor;
      uniform float u_rimStrength;
      uniform float u_desaturate;
      uniform float u_reflectFade;
      in vec2 v_uv0;
      in float v_h;
      in float v_alpha;
      out vec4 fragColor;
      void main() {
        vec4 texel = texture(u_tex, v_uv0);
        if (texel.a < 0.005) discard;
        vec3 rgb = texel.rgb / texel.a;
        if (u_desaturate > 0.0) {
          float luma = dot(rgb, vec3(0.299, 0.587, 0.114));
          rgb = mix(rgb, vec3(luma), u_desaturate);
        }
        if (u_tintAmount > 0.0) {
          rgb = mix(rgb, u_tintColor, u_tintAmount);
        }
        // Fresnel / Rim-Lighting Edge Glow: illuminates outer silhouette contour
        // while keeping interior face, limbs, and gi details 100% crisp.
        if (u_rimStrength > 0.0) {
          float aN = texture(u_tex, v_uv0 + vec2(0.0, -0.007)).a;
          float aS = texture(u_tex, v_uv0 + vec2(0.0,  0.007)).a;
          float aE = texture(u_tex, v_uv0 + vec2( 0.007, 0.0)).a;
          float aW = texture(u_tex, v_uv0 + vec2(-0.007, 0.0)).a;
          float minNeighborA = min(min(aN, aS), min(aE, aW));
          float rimEdge = clamp((texel.a - minNeighborA) * 1.75 + (1.0 - texel.a) * 0.65, 0.0, 1.0);
          float rimMask = smoothstep(0.12, 0.88, rimEdge) * clamp(u_rimStrength, 0.0, 1.5);
          rgb = mix(rgb, u_rimColor, clamp(rimMask * 0.78, 0.0, 0.92)) + u_rimColor * (rimMask * 0.42);
        }
        if (u_flashAmount > 0.0) {
          rgb = mix(rgb, u_flashColor, u_flashAmount);
        }
        float fade = (u_reflectFade > 0.0) ? clamp(1.0 - v_h * u_reflectFade, 0.0, 1.0) : 1.0;
        float outAlpha = clamp(texel.a * v_alpha * fade, 0.0, 1.0);
        fragColor = vec4(rgb * outAlpha, outAlpha);
      }
    `;

    const vs = compileShader(ctx, ctx.VERTEX_SHADER, vsSrc);
    const fs = compileShader(ctx, ctx.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return false;

    const prog = ctx.createProgram();
    ctx.attachShader(prog, vs);
    ctx.attachShader(prog, fs);
    ctx.linkProgram(prog);
    ctx.deleteShader(vs);
    ctx.deleteShader(fs);
    if (!ctx.getProgramParameter(prog, ctx.LINK_STATUS)) {
      ctx.deleteProgram(prog);
      return false;
    }

    gl = ctx;
    program = prog;
    uniforms = {
      u_resolution: gl.getUniformLocation(prog, 'u_resolution'),
      u_tex: gl.getUniformLocation(prog, 'u_tex'),
      u_flashColor: gl.getUniformLocation(prog, 'u_flashColor'),
      u_flashAmount: gl.getUniformLocation(prog, 'u_flashAmount'),
      u_tintColor: gl.getUniformLocation(prog, 'u_tintColor'),
      u_tintAmount: gl.getUniformLocation(prog, 'u_tintAmount'),
      u_rimColor: gl.getUniformLocation(prog, 'u_rimColor'),
      u_rimStrength: gl.getUniformLocation(prog, 'u_rimStrength'),
      u_desaturate: gl.getUniformLocation(prog, 'u_desaturate'),
      u_reflectFade: gl.getUniformLocation(prog, 'u_reflectFade'),
    };

    if (typeof Float32Array !== 'undefined') {
      vertexBuf = new Float32Array(VERTEX_COUNT * FLOATS_PER_VERTEX);
    }
    indexBuf = buildMeshIndexBuffer();

    vao = gl.createVertexArray();
    vbo = gl.createBuffer();
    ibo = gl.createBuffer();

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, vertexBuf ? vertexBuf.byteLength : VERTEX_COUNT * FLOATS_PER_VERTEX * 4, gl.DYNAMIC_DRAW);

    const stride = FLOATS_PER_VERTEX * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 8);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 16);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 20);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indexBuf, gl.STATIC_DRAW);
    gl.bindVertexArray(null);

    return true;
  }

  function resize() {
    if (!glCanvas || !vfxCanvas) return;
    viewportW = Math.max(1, window.innerWidth || 1280);
    viewportH = Math.max(1, window.innerHeight || 720);
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    const wPx = Math.round(viewportW * dpr);
    const hPx = Math.round(viewportH * dpr);
    if (glCanvas.width !== wPx || glCanvas.height !== hPx) {
      glCanvas.width = wPx;
      glCanvas.height = hPx;
    }
    if (vfxCanvas.width !== wPx || vfxCanvas.height !== hPx) {
      vfxCanvas.width = wPx;
      vfxCanvas.height = hPx;
    }
  }

  function getOrUploadTexture(charKey, frameKey = 'idle') {
    if (!useWebGL2 || !gl || !charKey) return null;
    const fKey = frameKey || 'idle';
    const cacheKey = fKey === 'idle' ? charKey : `${charKey}:${fKey}`;
    if (textures.has(cacheKey)) {
      const entry = textures.get(cacheKey);
      // Touch LRU
      const idx = textureLru.indexOf(cacheKey);
      if (idx !== -1) {
        textureLru.splice(idx, 1);
        textureLru.push(cacheKey);
      }
      return entry;
    }
    const surface = (typeof StandeeAssets !== 'undefined')
      ? (StandeeAssets.getFrameSurface
        ? StandeeAssets.getFrameSurface(charKey, fKey)
        : (StandeeAssets.getSurface ? StandeeAssets.getSurface(charKey) : null))
      : null;
    if (!surface) {
      if (fKey !== 'idle' && typeof StandeeAssets !== 'undefined' && StandeeAssets.ensureFrameLoaded) {
        StandeeAssets.ensureFrameLoaded(charKey, fKey);
        return getOrUploadTexture(charKey, 'idle');
      }
      return null;
    }

    // If getFrameSurface fell back to the idle surface while a non-idle frame is still loading,
    // return the cached idle texture rather than caching the idle pixels under the non-idle key.
    if (fKey !== 'idle' && typeof StandeeAssets !== 'undefined' && StandeeAssets.getSurface) {
      const idleSurface = StandeeAssets.getSurface(charKey);
      if (idleSurface && surface === idleSurface) {
        if (StandeeAssets.ensureFrameLoaded) StandeeAssets.ensureFrameLoaded(charKey, fKey);
        return getOrUploadTexture(charKey, 'idle');
      }
    }

    if (textureLru.length >= MAX_CACHED_TEXTURES) {
      const oldest = textureLru.shift();
      const oldEntry = textures.get(oldest);
      if (oldEntry && oldEntry.tex) {
        try { gl.deleteTexture(oldEntry.tex); } catch (_) {}
      }
      textures.delete(oldest);
    }

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, surface);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindTexture(gl.TEXTURE_2D, null);

    const entry = { tex, width: surface.width || 512, height: surface.height || 768 };
    textures.set(cacheKey, entry);
    textureLru.push(cacheKey);
    return entry;
  }

  function mount() {
    if (mounted || !canUseDom()) return;
    rootEl = document.getElementById('standee-stage-root');
    if (!rootEl || typeof rootEl.appendChild !== 'function') return;

    glCanvas = document.createElement('canvas');
    glCanvas.id = 'standee-stage-canvas';
    glCanvas.className = 'standee-stage-canvas';
    glCanvas.setAttribute('data-testid', 'standee-stage');

    vfxCanvas = document.createElement('canvas');
    vfxCanvas.id = 'standee-vfx-canvas';
    vfxCanvas.className = 'standee-vfx-canvas';

    rootEl.appendChild(glCanvas);
    rootEl.appendChild(vfxCanvas);

    useWebGL2 = initWebGL2(glCanvas);
    if (!useWebGL2) {
      fallback2dCtx = glCanvas.getContext ? glCanvas.getContext('2d') : null;
    }
    vfxCtx = vfxCanvas.getContext ? vfxCanvas.getContext('2d') : null;

    resize();
    window.addEventListener('resize', resize);

    if (typeof StandeeAssets !== 'undefined' && StandeeAssets.onReady) {
      StandeeAssets.onReady(() => {
        syncAfterRender();
      });
    }

    bindEvents();
    mounted = true;
    startLoop();
  }

  function hexToRgbNorm(hex) {
    if (!hex || typeof hex !== 'string') return [1, 1, 1];
    const clean = hex.replace('#', '');
    if (clean.length === 3) {
      const r = parseInt(clean[0] + clean[0], 16) / 255;
      const g = parseInt(clean[1] + clean[1], 16) / 255;
      const b = parseInt(clean[2] + clean[2], 16) / 255;
      return [r, g, b];
    }
    if (clean.length >= 6) {
      const r = parseInt(clean.slice(0, 2), 16) / 255;
      const g = parseInt(clean.slice(2, 4), 16) / 255;
      const b = parseInt(clean.slice(4, 6), 16) / 255;
      return [r, g, b];
    }
    return [1, 1, 1];
  }

  function computeSharedOffset(pid, p1Space, p2Space) {
    if (p1Space == null || p2Space == null || p1Space !== p2Space) return 0;
    const cell = spaceRects[p1Space];
    const w = cell ? cell.width : 84;
    return pid === 'p1' ? -w * 0.24 : w * 0.24;
  }

  function spaceToX(pid, space, p1Space, p2Space) {
    const cell = spaceRects[space];
    if (!cell) return null;
    return cell.cx + computeSharedOffset(pid, p1Space, p2Space);
  }

  function setFighterFacing(f, targetSign, hopHeight = 18) {
    if (f.facingSign === targetSign && !f.flipping) return;
    if (f.flipTargetSign === targetSign && f.flipping) return;
    if (!f.initialized || isReducedMotion()) {
      f.facingSign = targetSign;
      f.flipStartSign = targetSign;
      f.flipTargetSign = targetSign;
      f.flipping = false;
      return;
    }
    f.flipStartSign = f.facingSign;
    f.flipTargetSign = targetSign;
    f.flipElapsed = 0;
    f.flipDuration = 0.13 * Math.min(1.6, getCombatTimeScale() * 0.85);
    f.flipHopHeight = hopHeight;
    f.flipping = true;
  }

  function triggerCameraEffect(zoomPunch = 0, tiltDeg = 0, panX = 0) {
    if (isReducedMotion()) return;
    if (zoomPunch > 0) cameraZoomTarget = Math.max(cameraZoomTarget, zoomPunch);
    if (tiltDeg) cameraTiltTarget = tiltDeg;
    if (panX) cameraPanXTarget = panX;
  }

  function stepCameraEffects(dt) {
    if (typeof document === 'undefined') return;
    const queryRoot = (labContext && labContext.scopeEl) ? labContext.scopeEl : document;
    const frameEl = queryRoot.querySelector('.arena-board-frame');
    if (!frameEl || !frameEl.style) return;
    if (isReducedMotion()) {
      if (cameraZoomCur !== 0 || cameraTiltCur !== 0 || cameraPanXCur !== 0) {
        cameraZoomCur = 0; cameraTiltCur = 0; cameraPanXCur = 0;
        frameEl.style.transform = '';
      }
      return;
    }
    cameraZoomCur += (cameraZoomTarget - cameraZoomCur) * Math.min(1, dt * 16);
    cameraTiltCur += (cameraTiltTarget - cameraTiltCur) * Math.min(1, dt * 14);
    cameraPanXCur += (cameraPanXTarget - cameraPanXCur) * Math.min(1, dt * 12);
    cameraZoomTarget *= Math.max(0, 1 - dt * 5.2);
    cameraTiltTarget *= Math.max(0, 1 - dt * 4.5);
    cameraPanXTarget *= Math.max(0, 1 - dt * 5.0);
    if (Math.abs(cameraZoomCur) < 0.0008 && Math.abs(cameraTiltCur) < 0.03 && Math.abs(cameraPanXCur) < 0.25) {
      cameraZoomCur = 0; cameraTiltCur = 0; cameraPanXCur = 0;
      frameEl.style.transform = '';
    } else {
      const s = (1 + cameraZoomCur).toFixed(4);
      const r = cameraTiltCur.toFixed(2);
      const px = cameraPanXCur.toFixed(1);
      frameEl.style.transform = `translate3d(${px}px, 0, 0) scale(${s}) rotate(${r}deg)`;
    }
  }

  function startChoreography(f, choreo, opts = {}) {
    if (!choreo) return;
    const distPx = opts.distanceToTargetPx != null ? opts.distanceToTargetPx : 0;
    const isIdlePose = choreo.phase === 'idle' || choreo.poseKind === 'idle' || choreo.poseKind === 'exceed_idle';
    const timeScale = isIdlePose ? 1.0 : getCombatTimeScale();
    // Track 2 additive hit-flinch / super-armor grit layers on top of Track 1 windup
    if (choreo.track === 2 && f.choreo && f.choreo.track !== 2) {
      f.additiveChoreo = choreo;
      f.additiveElapsed = 0;
      f.additiveDuration = Math.max(0.14, (choreo.durationSec || 0.28) * timeScale);
    } else {
      f.choreo = choreo;
      f.choreoDuration = Math.max(0.14, (choreo.durationSec || 0.32) * timeScale);
      f.choreoElapsed = (choreo.holdAtU != null) ? (choreo.holdAtU * f.choreoDuration) : 0;
      f.choreoTargetDistPx = distPx;
      f.wildSwingHazard = !!choreo.wildSwingHazard;
      f.isAttackerInHitstop = choreo.phase === 'hit_attack';
      if (!choreo.weaponTrail) f.trailCount = 0;
    }
    if (choreo.springPreset && typeof StandeeRigMath !== 'undefined') {
      const sp = choreo.springPreset;
      f.springStiffness = sp.stiffness || 360;
      f.springDamping = sp.damping || 22;
      StandeeRigMath.applySpringImpulse(
        f.spring,
        sp.scaleX,
        sp.scaleY,
        sp.velImpulseX || 0,
        sp.velImpulseY || 0
      );
    }
    if (choreo.hitstopSec > 0 && !isReducedMotion()) {
      let defaultTriggerU = 0.17;
      if (Array.isArray(choreo.frameSequence)) {
        const strikeStep = choreo.frameSequence.find(s => s && (s.frameKey === 'strike_extend' || s.frameKey === 'spell_channel'));
        if (strikeStep && strikeStep.at != null) {
          defaultTriggerU = Math.max(0.17, strikeStep.at + 0.02);
        }
      }
      const resolvedTriggerU = Math.max(choreo.hitstopTriggerU != null ? choreo.hitstopTriggerU : 0.17, defaultTriggerU);
      if (choreo.phase === 'hit_attack' && !choreo.isCaster && !choreo.projectile && choreo.holdAtU == null) {
        // Defer hitstop freeze until exact contact frame (hitstopTriggerU) for ALL melee attacks
        // so startup snaps forward cleanly and u advances strictly monotonically without rewinding!
        f.pendingHitstopSec = choreo.hitstopSec;
        f.hitstopTriggerU = resolvedTriggerU;
      } else if (choreo.phase === 'hit_attack' && Array.isArray(choreo.frameSequence) && choreo.frameSequence.length > 0 && choreo.holdAtU == null) {
        f.pendingHitstopSec = choreo.hitstopSec;
        f.hitstopTriggerU = resolvedTriggerU;
      } else if (choreo.phase === 'hit_defend' && choreo.holdAtU == null) {
        // Snap defender cleanly into peak recoil and freeze there, then continue monotonically forward
        f.pendingHitstopSec = 0;
        if (choreo.track === 2 && f.additiveChoreo === choreo) {
          f.additiveElapsed = Math.max(f.additiveElapsed, 0.22 * f.additiveDuration);
        } else {
          f.choreoElapsed = Math.max(f.choreoElapsed, 0.22 * f.choreoDuration);
        }
        f.hitstopRemaining = Math.max(f.hitstopRemaining, choreo.hitstopSec);
      } else {
        f.pendingHitstopSec = 0;
        f.hitstopRemaining = Math.max(f.hitstopRemaining, choreo.hitstopSec);
      }
    } else if (choreo.track !== 2) {
      f.pendingHitstopSec = 0;
    }
    if (choreo.track !== 2 || !f.choreo || f.choreo.track === 2) {
      f.activeFrameKey = getFighterActiveFrameKey(f);
    }
    if (choreo.flashWhiteMs > 0 && !isReducedMotion()) {
      f.flashDuration = choreo.flashWhiteMs / 1000;
      f.flashRemaining = f.flashDuration;
      f.flashColorRgb = hexToRgbNorm(choreo.flashColorHex || '#ffffff');
    }
    if (choreo.shudderHz > 0 && !isReducedMotion()) {
      f.shudderHz = choreo.shudderHz;
      f.shudderRemaining = (choreo.durationSec || 0.45) * timeScale;
    }
    if (choreo.cameraPunch > 0 || choreo.cameraTiltDeg) {
      triggerCameraEffect(choreo.cameraPunch || 0, choreo.cameraTiltDeg || 0, 0);
    }
    // Dynamic VFX Scaling on Action: only spike elemental auraFlare when Exceeded, Boosted, or Ultra
    const hasElementalState = !!(f.exceeded || (f.activeBoostCount || 0) > 0 || (choreo.vfx && choreo.vfx.isUltra));
    if (choreo.phase === 'boost') {
      f.auraFlare = Math.max(f.auraFlare || 0, 0.95);
    } else if (choreo.phase === 'exceed') {
      f.auraFlare = 1.45;
    } else if (hasElementalState && (choreo.phase === 'reveal' || choreo.phase === 'before' || choreo.phase === 'hit_attack')) {
      f.auraFlare = Math.max(f.auraFlare || 0, choreo.phase === 'reveal' ? 1.15 : 0.95);
    }
    if (choreo.ironWallChains && !isReducedMotion()) {
      f.ironWallChainsTimer = Math.max(f.ironWallChainsTimer || 0, Math.max(0.72, (choreo.durationSec || 0.42) * timeScale + 0.35));
    }
    if (choreo.cammyCrossUpHeelFlash && !isReducedMotion()) {
      f.cammyCrossUpFlashTimer = Math.max(f.cammyCrossUpFlashTimer || 0, 0.78);
    }
    f.desaturateAmount = choreo.desaturate || f.desaturateAmount || 0;
    if (choreo.afterimage && !isReducedMotion()) {
      f.afterimageCfg = {
        ...choreo.afterimage,
        spacingMs: Math.round((choreo.afterimage.spacingMs || 28) * Math.max(1, timeScale * 0.85)),
      };
      f.afterimageLeft = choreo.afterimage.count || 3;
      f.afterimageCooldown = 0;
    } else if (choreo.track !== 2) {
      f.afterimageLeft = 0;
      f.afterimageCfg = null;
    }
  }

  const _wrGripUv = { normX: 0.5, h: 0.5 };
  const _wrTipUv = { normX: 0.5, h: 0.5 };
  const _wrPommelUv = { normX: 0.5, h: 0.5 };
  const _wrCfg = { gripUv: _wrGripUv, tipUv: _wrTipUv, pommelUv: null, radiusUv: 0.16 };

  function resolveActiveWeaponRig(spec, frameSpec) {
    const wr = spec && spec.weaponRig;
    const uv = frameSpec && frameSpec.uvSockets;
    if (!wr || !uv) return null;
    const g = uv[wr.gripSocket || 'weaponGrip'];
    const t = uv[wr.tipSocket || 'weaponTip'];
    if (!g || !t) return null;
    _wrGripUv.normX = g.normX; _wrGripUv.h = g.h;
    _wrTipUv.normX = t.normX; _wrTipUv.h = t.h;
    const pom = wr.pommelSocket ? uv[wr.pommelSocket] : null;
    if (pom) {
      _wrPommelUv.normX = pom.normX; _wrPommelUv.h = pom.h;
      _wrCfg.pommelUv = _wrPommelUv;
    } else {
      _wrCfg.pommelUv = null;
    }
    _wrCfg.radiusUv = wr.radiusUv || 0.16;
    return _wrCfg;
  }

  const _sizeOut = { width: 120, height: 180 };

  function resolveActiveFrameSize(f, frameKey, out = null) {
    const target = out || _sizeOut;
    const spec = (typeof getStandeeSpec === 'function') ? getStandeeSpec(f.charKey) : null;
    if (typeof StandeeRigMath !== 'undefined' && StandeeRigMath.resolveFrameRenderSize) {
      return StandeeRigMath.resolveFrameRenderSize(f.charKey, frameKey, f.height, spec ? spec.aspectRatio : (896 / 1200), target);
    }
    target.width = f.width;
    target.height = f.height;
    return target;
  }

  function resolveActiveFrameWidth(f, frameKey) {
    return resolveActiveFrameSize(f, frameKey, _sizeOut).width;
  }

  function getFighterSocketPoint(f, socketName, preferredFrameKey = null, fallbackFn = null) {
    if (!f || !f.active) return { x: 0, y: 0 };
    const frameKey = preferredFrameKey || getFighterActiveFrameKey(f);
    const frameSpec = (typeof getStandeeFrameSpec === 'function')
      ? getStandeeFrameSpec(f.charKey, frameKey)
      : null;
    const uvSockets = frameSpec && frameSpec.uvSockets ? frameSpec.uvSockets : null;
    const sock = (uvSockets && uvSockets[socketName]) ? uvSockets[socketName] : (uvSockets && socketName === 'weaponTip' && uvSockets.leadHand ? uvSockets.leadHand : null);
    if (sock) {
      const lungeOffsetX = computeFighterLungeOffsetX(f);
      const hopY = computeCurrentHopY(f);
      if (typeof StandeeRigMath !== 'undefined' && StandeeRigMath.computeDeformedMeshVertex && StandeeRigMath.evalFourKnotSpine) {
        const cal = (typeof StandeeAssets !== 'undefined')
          ? (StandeeAssets.getFrameCalibration
            ? StandeeAssets.getFrameCalibration(f.charKey, frameKey)
            : (StandeeAssets.getCalibration ? StandeeAssets.getCalibration(f.charKey) : null))
          : null;
        _meshParams.anchorXRatio = cal ? cal.anchorXRatio : 0.5;
        _meshParams.footBottomRatio = cal ? cal.footBottomRatio : 0.98;
        const _fsz = resolveActiveFrameSize(f, frameKey, _sizeOut);
        _meshParams.width = _fsz.width;
        _meshParams.height = _fsz.height;
        _meshParams.anchorX = f.x + lungeOffsetX;
        _meshParams.groundY = f.groundY;
        _meshParams.facingScale = f.facingSign;
        _meshParams.spring = f.spring;
        _meshParams.hopOffsetY = hopY;
        _meshParams.wholeRotRad = 0;
        _meshParams.shearPx = 0;
        StandeeRigMath.evalFourKnotSpine(f.spineKnots, sock.h, _spineOut);
        StandeeRigMath.computeDeformedMeshVertex(sock.normX, sock.h, _meshParams, _vertOut);
        return { x: _vertOut.x, y: _vertOut.y };
      }
      return {
        x: f.x + lungeOffsetX + f.facingSign * (sock.normX - 0.5) * f.width,
        y: f.groundY + hopY - sock.h * f.height,
      };
    }
    return fallbackFn ? fallbackFn() : getFighterPalmPoint(f, preferredFrameKey, 0);
  }

  function getFighterPalmPoint(f, preferredFrameKey = null, forwardBoostRatio = 0) {
    if (!f || !f.active) return { x: 0, y: 0 };
    const frameKey = preferredFrameKey || getFighterActiveFrameKey(f);
    const frameSpec = (typeof getStandeeFrameSpec === 'function')
      ? getStandeeFrameSpec(f.charKey, frameKey)
      : null;
    const uvSockets = frameSpec && frameSpec.uvSockets ? frameSpec.uvSockets : null;
    const lungeOffsetX = computeFighterLungeOffsetX(f);
    const hopY = computeCurrentHopY(f);
    if (uvSockets && uvSockets.leadHand && uvSockets.rearHand) {
      const avgNormX = (uvSockets.leadHand.normX + uvSockets.rearHand.normX) * 0.5;
      const avgH = (uvSockets.leadHand.h + uvSockets.rearHand.h) * 0.5;
      return {
        x: f.x + lungeOffsetX + f.facingSign * ((avgNormX - 0.5) + forwardBoostRatio) * f.width,
        y: f.groundY + hopY - avgH * f.height,
      };
    }
    const cal = (typeof StandeeAssets !== 'undefined' && StandeeAssets.getCalibration)
      ? StandeeAssets.getCalibration(f.charKey)
      : null;
    const muzzle = cal && cal.muzzleRel ? cal.muzzleRel : { dx: 0.22, h: 0.56 };
    return {
      x: f.x + lungeOffsetX + f.facingSign * f.width * (0.25 + Math.max(0, muzzle.dx * 0.4) + forwardBoostRatio),
      y: f.groundY + hopY - f.height * muzzle.h,
    };
  }

  function spawnProjectile(attPid, defPid, cardKey, choreo, onImpactCb = null, castPayload = null) {
    const att = fighters[attPid];
    const def = fighters[defPid];
    if (!att || !att.active) return;
    const spec = choreo.projectile || {};
    const timeScale = getCombatTimeScale();
    const castFrameKey = (att.charKey === 'ryu' || att.charKey === 'ken') ? 'hadoken_cast' : null;
    const isGroundWave = spec.style === 'ga_golden_shockwave';
    const isWeaponTipProj = spec.style === 'ga_ember_bolt' || spec.sourceSocket === 'weaponTip';
    const palm = isWeaponTipProj
      ? getFighterSocketPoint(att, 'weaponTip', castFrameKey, () => getFighterPalmPoint(att, castFrameKey, 0.02))
      : getFighterPalmPoint(att, castFrameKey, spec.style === 'metsu_denjin' ? 0.03 : 0.02);
    const startX = palm.x + (isGroundWave ? att.facingSign * 18 : 0);
    const startY = isGroundWave ? (att.groundY - 26) : palm.y;
    const defImpactX = (def && def.active) ? (def.x - att.facingSign * def.width * 0.08) : (startX + att.facingSign * 280);
    const defImpactY = isGroundWave
      ? ((def && def.active) ? (def.groundY - 26) : startY)
      : ((def && def.active) ? (def.groundY - def.height * 0.56) : startY);
    const travelDist = Math.max(90, Math.abs(defImpactX - startX));
    const whiffDist = Math.min(340, Math.max(150, travelDist * 0.72));
    const endX = spec.whiff ? (startX + att.facingSign * whiffDist) : defImpactX;
    const endY = spec.whiff ? startY : (isGroundWave ? defImpactY : (startY * 0.35 + defImpactY * 0.65));
    const releaseAtSec = (spec.releaseAtSec != null ? spec.releaseAtSec : 0) * timeScale;
    const travelDuration = (spec.travelDuration != null
      ? spec.travelDuration
      : (spec.whiff ? 0.40 : (spec.style === 'metsu_denjin' ? 0.52 : 0.36))) * timeScale;
    const seed = Math.random() * 100 + stageClockSec;

    if (spec.style === 'metsu_denjin' && !isReducedMotion()) {
      dimmerTarget = Math.max(dimmerTarget, 0.62);
    }

    projectiles.push({
      style: spec.style || 'cyan_hadoken',
      loreVariant: spec.loreVariant || spec.style || 'cyan_hadoken',
      attPid,
      defPid,
      startX,
      startY,
      endX,
      endY,
      x: startX,
      y: startY,
      groundY: att.groundY,
      dir: att.facingSign,
      radius: spec.radius || 22,
      beamWidth: spec.beamWidth || (spec.style === 'metsu_denjin' ? 50 : 0),
      trailColor: spec.trailColor || '#38bdf8',
      secondaryColor: spec.secondaryColor || '#38bdf8',
      accentColor: spec.accentColor || '#e0f2fe',
      coreColor: spec.coreColor || '#ffffff',
      denjinCharged: !!spec.denjinCharged,
      blazeCharged: !!spec.blazeCharged,
      isUltra: !!spec.isUltra || spec.style === 'metsu_denjin',
      isExceeded: !!spec.isExceeded,
      criticalPaid: !!spec.criticalPaid,
      releaseAtSec,
      elapsed: (choreo.holdAtU != null)
        ? (releaseAtSec + choreo.holdAtU * travelDuration)
        : 0,
      holdAtT: choreo.holdAtU != null ? choreo.holdAtU : null,
      duration: travelDuration,
      whiff: !!spec.whiff,
      released: releaseAtSec <= 0,
      castEmitted: false,
      castPayload: castPayload || null,
      impacted: false,
      onImpactCb: typeof onImpactCb === 'function' ? onImpactCb : null,
      waitForSuperfreeze: !!(superfreezeSeq && superfreezeSeq.freezeRemaining > 0 && !isReducedMotion()),
      seed,
    });
  }

  function spawnStageVfx(pid, vfxSpec) {
    const f = fighters[pid];
    if (!f || !f.active || !vfxSpec) return;
    const opp = fighters[pid === 'p1' ? 'p2' : 'p1'];
    const defaultReach = (opp && opp.active) ? Math.abs(opp.x - f.x) : 0;
    const isSweepSlideVfx = !!(
      vfxSpec.followSlide ||
      vfxSpec.type === 'physical_sweep_dust' ||
      vfxSpec.type === 'ryu_ashi_barai_ki_sweep' ||
      vfxSpec.type === 'ken_flare_fire_sweep'
    );
    const isHadokenChargeOrMuzzle = (
      vfxSpec.type === 'ryu_hadoken_charge' ||
      vfxSpec.type === 'ken_hadoken_charge' ||
      vfxSpec.type === 'ryu_metsu_charge' ||
      vfxSpec.type === 'ryu_hadoken_muzzle' ||
      vfxSpec.type === 'ken_hadoken_muzzle' ||
      vfxSpec.type === 'ryu_metsu_muzzle'
    );
    const isHadokenImpact = (
      vfxSpec.type === 'ryu_hadoken_impact' ||
      vfxSpec.type === 'ken_hadoken_impact' ||
      vfxSpec.type === 'ryu_metsu_impact'
    );
    const timeScale = getCombatTimeScale();
    const baseVfxDuration = vfxSpec.durationSec != null
      ? vfxSpec.durationSec
      : (vfxSpec.type === 'ryu_metsu_muzzle'
        ? 0.92
        : (vfxSpec.type === 'ryu_metsu_impact'
          ? 0.72
          : (vfxSpec.type === 'ryu_metsu_charge'
            ? 0.62
            : (isHadokenChargeOrMuzzle
              ? 0.64
              : (isHadokenImpact
                ? 0.48
                : (vfxSpec.isUltra
                  ? 0.68
                  : (isSweepSlideVfx ? Math.max(0.62, ((f.choreoDuration || (0.72 * timeScale)) / Math.max(1, timeScale)) * 0.90) : 0.54)))))));
    const vfxDuration = baseVfxDuration * (isHadokenImpact ? Math.min(1.4, timeScale * 0.75) : timeScale);
    if (vfxSpec.isUltra && String(vfxSpec.type || '').startsWith('ga_') && !isReducedMotion()) {
      dimmerTarget = Math.max(dimmerTarget, 0.54);
    }
    const isRevealChargeVfx = (
      vfxSpec.type === 'ryu_metsu_charge' ||
      vfxSpec.type === 'ryu_hadoken_charge' ||
      vfxSpec.type === 'ken_hadoken_charge'
    );
    stageVfx.push({
      type: vfxSpec.type,
      charKey: f.charKey,
      color: vfxSpec.color || '#38bdf8',
      accent: vfxSpec.accent || '#ffffff',
      style: vfxSpec.style || null,
      isUltra: !!vfxSpec.isUltra,
      isExceeded: !!vfxSpec.isExceeded,
      magicPotCount: vfxSpec.magicPotCount || 0,
      innateElemental: !!vfxSpec.innateElemental,
      atTarget: !!vfxSpec.atTarget,
      visualIntensity: vfxSpec.visualIntensity != null ? vfxSpec.visualIntensity : (vfxSpec.isExceeded ? 1.0 : 0.45),
      criticalPaid: !!vfxSpec.criticalPaid,
      denjinCharged: !!vfxSpec.denjinCharged,
      blazeCharged: !!vfxSpec.blazeCharged,
      releaseAtSec: (vfxSpec.releaseAtSec || 0) * timeScale,
      waitForSuperfreeze: !!(!isRevealChargeVfx && superfreezeSeq && superfreezeSeq.freezeRemaining > 0 && !isReducedMotion()),
      reachPx: vfxSpec.reachPx != null ? vfxSpec.reachPx : defaultReach,
      followPid: (
        isSweepSlideVfx ||
        isHadokenChargeOrMuzzle ||
        vfxSpec.type === 'cammy_heel_crossup_flash' ||
        vfxSpec.type === 'evasion_shimmer' ||
        vfxSpec.type === 'iron_wall_chains' ||
        vfxSpec.type === 'speed_ring' ||
        vfxSpec.type === 'cyclone' ||
        vfxSpec.type === 'prepare_pulse' ||
        vfxSpec.type === 'boost_install' ||
        vfxSpec.type === 'exceed_burst' ||
        vfxSpec.type === 'ken_backflip_fire_wheel' ||
        vfxSpec.type === 'ryu_backdash_ki_wake' ||
        vfxSpec.type === 'ga_flame_ward' ||
        vfxSpec.type === 'ga_magic_potion' ||
        vfxSpec.type === 'wild_swing_hazard' ||
        vfxSpec.type === 'ga_weapon_slash'
      ) ? pid : null,
      casterPid: pid,
      originX: f.x,
      maxSlideX: f.x,
      x: vfxSpec.customX != null ? vfxSpec.customX : f.x,
      y: vfxSpec.customY != null ? vfxSpec.customY : (f.groundY - f.height * 0.56),
      groundY: vfxSpec.customGroundY != null ? vfxSpec.customGroundY : f.groundY,
      targetX: (opp && opp.active) ? opp.x : (f.x + f.facingSign * Math.max(140, defaultReach || 180)),
      targetGroundY: (opp && opp.active) ? opp.groundY : f.groundY,
      targetHeight: (opp && opp.active) ? opp.height : f.height,
      width: f.width,
      height: f.height,
      facingSign: vfxSpec.facingSign != null ? vfxSpec.facingSign : f.facingSign,
      elapsed: (vfxSpec.holdAtT != null) ? (vfxSpec.holdAtT * vfxDuration) : 0,
      duration: vfxDuration,
      holdAtT: vfxSpec.holdAtT != null ? vfxSpec.holdAtT : null,
      seed: Math.random() * 100 + stageClockSec,
    });
  }

  function spawnStageParticle(cfg) {
    if (stageParticles.length >= MAX_STAGE_PARTICLES) {
      stageParticles.shift();
    }
    stageParticles.push({
      kind: cfg.kind || 'ki_mote',
      x: cfg.x || 0,
      y: cfg.y || 0,
      vx: cfg.vx || 0,
      vy: cfg.vy || 0,
      ax: cfg.ax || 0,
      ay: cfg.ay || 0,
      drag: cfg.drag != null ? cfg.drag : 0.96,
      size: cfg.size || 4,
      endSize: cfg.endSize != null ? cfg.endSize : 0.4,
      color: cfg.color || '#38bdf8',
      coreColor: cfg.coreColor || '#ffffff',
      alpha: cfg.alpha != null ? cfg.alpha : 0.95,
      age: 0,
      life: Math.max(0.08, cfg.life || 0.36),
      angle: cfg.angle || 0,
      spin: cfg.spin || 0,
      stretch: cfg.stretch || 1,
      wobbleFreq: cfg.wobbleFreq || 0,
      wobbleAmp: cfg.wobbleAmp || 0,
      targetX: cfg.targetX != null ? cfg.targetX : null,
      targetY: cfg.targetY != null ? cfg.targetY : null,
      pullStrength: cfg.pullStrength || 0,
      blend: cfg.blend || 'lighter',
      seed: Math.random() * 100,
    });
  }

  function emitHadokenMuzzleBurst(p) {
    if (isReducedMotion()) return;
    const x = p.startX;
    const y = p.startY;
    const dir = p.dir || 1;
    if (p.style === 'metsu_denjin') {
      for (let i = 0; i < 28; i++) {
        const spread = (Math.random() - 0.5) * 1.45;
        const spd = 140 + Math.random() * 340;
        const isSpark = i % 3 === 0;
        spawnStageParticle({
          kind: isSpark ? 'denjin_spark' : 'ki_streak',
          x: x + (Math.random() - 0.5) * 14,
          y: y + (Math.random() - 0.5) * 26,
          vx: dir * Math.cos(spread) * spd,
          vy: Math.sin(spread) * spd,
          drag: 0.91,
          size: isSpark ? (3.5 + Math.random() * 3.5) : (4 + Math.random() * 4),
          color: i % 3 === 0 ? '#ffffff' : (i % 2 === 0 ? '#38bdf8' : '#818cf8'),
          life: 0.24 + Math.random() * 0.24,
          stretch: isSpark ? 2.4 : 4.2,
        });
      }
      // Recoil floor pebbles & dust kicked backward off Ryu's feet
      for (let g = 0; g < 10; g++) {
        spawnStageParticle({
          kind: 'ki_mote',
          x: x - dir * (28 + Math.random() * 44),
          y: p.groundY - 3 - Math.random() * 6,
          vx: -dir * (90 + Math.random() * 180),
          vy: -(30 + Math.random() * 85),
          ay: 260,
          drag: 0.95,
          size: 3 + Math.random() * 3,
          color: g % 2 === 0 ? '#bae6fd' : '#a5b4fc',
          alpha: 0.75,
          life: 0.28 + Math.random() * 0.22,
        });
      }
    } else if (p.style === 'ga_ember_bolt') {
      const cnt = p.isExceeded ? 20 : 14;
      for (let i = 0; i < cnt; i++) {
        const spread = (Math.random() - 0.5) * 1.25;
        const spd = 100 + Math.random() * 230;
        spawnStageParticle({
          kind: i % 3 === 0 ? 'flame_wisp' : 'ember',
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 16,
          vx: dir * Math.cos(spread) * spd,
          vy: Math.sin(spread) * spd - 24,
          ay: -130,
          drag: 0.92,
          size: i % 3 === 0 ? (7 + Math.random() * 6) : (2.6 + Math.random() * 2.8),
          color: i % 3 === 0 ? '#fde047' : (i % 2 === 0 ? '#f97316' : '#fb7185'),
          coreColor: '#fffbeb',
          life: 0.22 + Math.random() * 0.26,
        });
      }
    } else if (p.style === 'ga_golden_shockwave') {
      const cnt = p.isExceeded ? 22 : 16;
      for (let i = 0; i < cnt; i++) {
        const spread = (Math.random() - 0.5) * 1.15;
        const spd = 120 + Math.random() * 250;
        spawnStageParticle({
          kind: 'ki_streak',
          x: x + (Math.random() - 0.5) * 14,
          y: y + (Math.random() - 0.5) * 12,
          vx: dir * Math.cos(spread) * spd,
          vy: -Math.abs(Math.sin(spread)) * spd * 0.55,
          ay: 180,
          drag: 0.92,
          size: 3.4 + Math.random() * 3.4,
          color: i % 3 === 0 ? '#fef08a' : (i % 2 === 0 ? '#eab308' : '#dc2626'),
          life: 0.22 + Math.random() * 0.22,
          stretch: 3.6,
        });
      }
    } else if (p.style === 'fire_hadoken') {
      const cnt = p.blazeCharged ? 24 : 16;
      for (let i = 0; i < cnt; i++) {
        const spread = (Math.random() - 0.5) * 1.35;
        const spd = 110 + Math.random() * 250;
        const isFlame = i % 3 === 0;
        spawnStageParticle({
          kind: isFlame ? 'flame_wisp' : 'ember',
          x: x + (Math.random() - 0.5) * 12,
          y: y + (Math.random() - 0.5) * 18,
          vx: dir * Math.cos(spread) * spd,
          vy: Math.sin(spread) * spd - 20,
          ay: -120 - Math.random() * 80,
          drag: 0.92,
          size: isFlame ? (8 + Math.random() * 7) : (2.6 + Math.random() * 3.0),
          color: i % 3 === 0 ? '#fde047' : (i % 2 === 0 ? '#ff5a1f' : '#dc2626'),
          coreColor: '#fffbeb',
          life: 0.24 + Math.random() * 0.28,
          wobbleFreq: 16,
          wobbleAmp: 45,
        });
      }
    } else {
      const cnt = p.denjinCharged ? 20 : 14;
      for (let i = 0; i < cnt; i++) {
        const spread = (Math.random() - 0.5) * 1.1;
        const spd = 110 + Math.random() * 230;
        const isDenjin = p.denjinCharged && i % 3 === 0;
        spawnStageParticle({
          kind: isDenjin ? 'denjin_spark' : 'ki_streak',
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 18,
          vx: dir * Math.cos(spread) * spd,
          vy: Math.sin(spread) * spd,
          drag: 0.91,
          size: isDenjin ? (3 + Math.random() * 2.5) : (3 + Math.random() * 3),
          color: isDenjin ? '#ffffff' : (i % 2 === 0 ? '#7dd3fc' : '#0ea5e9'),
          life: 0.20 + Math.random() * 0.20,
          stretch: 3.4,
        });
      }
    }
  }

  function emitHadokenFlightParticles(p, dt) {
    if (isReducedMotion() || p.holdAtT != null) return;
    const rateScale = Math.min(2.5, dt * 60);
    const dir = p.dir || 1;
    const r = p.radius || 22;

    if (p.style === 'metsu_denjin') {
      const count = Math.max(4, Math.round(9.0 * rateScale));
      for (let i = 0; i < count; i++) {
        const roll = Math.random();
        if (roll < 0.42) {
          // High-velocity plasma beam streaks shearing off top & bottom of the colossal wave
          const along = Math.random() * Math.min(260, Math.abs(p.x - p.startX));
          spawnStageParticle({
            kind: 'ki_streak',
            x: p.x - dir * along,
            y: p.y + (Math.random() - 0.5) * r * 2.1,
            vx: -dir * (240 + Math.random() * 290),
            vy: (Math.random() - 0.5) * 95,
            drag: 0.93,
            size: 4.0 + Math.random() * 4.2,
            color: Math.random() < 0.38 ? '#ffffff' : (Math.random() < 0.55 ? '#38bdf8' : '#818cf8'),
            life: 0.20 + Math.random() * 0.18,
            stretch: 5.5,
          });
        } else if (roll < 0.72) {
          // Luminous swirling Metsu plasma orbs shedding off the wave crest
          spawnStageParticle({
            kind: 'metsu_orb',
            x: p.x - dir * (Math.random() * 140),
            y: p.y + (Math.random() - 0.5) * r * 2.0,
            vx: -dir * (80 + Math.random() * 165),
            vy: (Math.random() - 0.5) * 150,
            drag: 0.95,
            size: 5.0 + Math.random() * 5.8,
            color: Math.random() < 0.5 ? '#6366f1' : '#38bdf8',
            coreColor: '#ffffff',
            life: 0.26 + Math.random() * 0.24,
          });
        } else {
          // Crackling Denjin electric diamond sparks near beam & skimming stone floor
          const nearGround = Math.random() < 0.42;
          spawnStageParticle({
            kind: 'denjin_spark',
            x: p.x - dir * (8 + Math.random() * 165),
            y: nearGround ? (p.groundY - 4 - Math.random() * 14) : (p.y + (Math.random() - 0.5) * r * 2.3),
            vx: -dir * (95 + Math.random() * 195),
            vy: nearGround ? -(70 + Math.random() * 135) : ((Math.random() - 0.5) * 210),
            drag: 0.91,
            size: 3.6 + Math.random() * 3.8,
            color: Math.random() < 0.5 ? '#ffffff' : '#bae6fd',
            life: 0.18 + Math.random() * 0.18,
            stretch: 3.0,
          });
        }
      }
    } else if (p.style === 'ga_ember_bolt') {
      const count = Math.max(3, Math.round((p.isExceeded ? 6.2 : 4.2) * rateScale));
      for (let i = 0; i < count; i++) {
        spawnStageParticle({
          kind: i % 3 === 0 ? 'flame_wisp' : 'ember',
          x: p.x - dir * (Math.random() * 44),
          y: p.y + (Math.random() - 0.5) * r * 1.4,
          vx: -dir * (70 + Math.random() * 145),
          vy: (Math.random() - 0.5) * 90 - 30,
          ay: -140,
          drag: 0.94,
          size: i % 3 === 0 ? (6.5 + Math.random() * 6.5) : (2.6 + Math.random() * 2.8),
          color: i % 3 === 0 ? '#fde047' : (i % 2 === 0 ? '#f97316' : '#fb7185'),
          coreColor: '#fffbeb',
          life: 0.26 + Math.random() * 0.28,
        });
      }
    } else if (p.style === 'ga_golden_shockwave') {
      const count = Math.max(3, Math.round((p.isExceeded ? 6.5 : 4.5) * rateScale));
      for (let i = 0; i < count; i++) {
        spawnStageParticle({
          kind: i % 3 === 0 ? 'ki_streak' : 'ember',
          x: p.x - dir * (Math.random() * 52),
          y: p.groundY - 6 - Math.random() * 24,
          vx: -dir * (95 + Math.random() * 185),
          vy: -(35 + Math.random() * 105),
          ay: 240,
          drag: 0.93,
          size: 3.0 + Math.random() * 3.0,
          color: i % 3 === 0 ? '#fef08a' : (i % 2 === 0 ? '#eab308' : '#dc2626'),
          life: 0.24 + Math.random() * 0.22,
          stretch: 3.4,
        });
      }
    } else if (p.style === 'fire_hadoken') {
      const mult = p.blazeCharged ? 1.55 : 1.1;
      const count = Math.max(4, Math.round(7.2 * mult * rateScale));
      for (let i = 0; i < count; i++) {
        const roll = Math.random();
        if (roll < 0.52) {
          // Buoyant curling embers rising high off Ken's blazing fireball & skimming stone floor
          const nearFloor = Math.random() < 0.18;
          spawnStageParticle({
            kind: 'ember',
            x: p.x - dir * (Math.random() * 68),
            y: nearFloor ? (p.groundY - 4 - Math.random() * 10) : (p.y + (Math.random() - 0.5) * r * 1.65),
            vx: -dir * (75 + Math.random() * 175),
            vy: nearFloor ? -(65 + Math.random() * 95) : ((Math.random() - 0.5) * 115 - 38),
            ay: -165 - Math.random() * 110,
            drag: 0.95,
            size: (2.8 + Math.random() * 3.6) * (p.blazeCharged ? 1.22 : 1.0),
            color: Math.random() < 0.45 ? '#fde047' : '#ff4d1a',
            coreColor: '#ffffff',
            life: 0.34 + Math.random() * 0.36,
            wobbleFreq: 14 + Math.random() * 8,
            wobbleAmp: 70,
          });
        } else if (roll < 0.84) {
          // Billowing flickering flame wisps trailing all the way back toward Ken's hands
          spawnStageParticle({
            kind: 'flame_wisp',
            x: p.x - dir * (6 + Math.random() * 44),
            y: p.y + (Math.random() - 0.5) * r * 1.35,
            vx: -dir * (55 + Math.random() * 115),
            vy: -(34 + Math.random() * 78),
            ay: -95,
            drag: 0.93,
            size: (9 + Math.random() * 9) * (p.blazeCharged ? 1.24 : 1.0),
            endSize: 1.5,
            color: Math.random() < 0.45 ? '#fb923c' : '#dc2626',
            coreColor: '#fde047',
            alpha: 0.80,
            life: 0.26 + Math.random() * 0.24,
          });
        } else {
          // Scorching dark-crimson charred ash cinders curling upward
          spawnStageParticle({
            kind: 'smoke_ash',
            x: p.x - dir * (20 + Math.random() * 64),
            y: p.y + (Math.random() - 0.5) * r * 1.35,
            vx: -dir * (36 + Math.random() * 65),
            vy: -(42 + Math.random() * 62),
            drag: 0.94,
            size: 6.5 + Math.random() * 6.5,
            endSize: 15,
            color: 'rgba(69, 10, 10, 0.56)',
            alpha: 0.52,
            life: 0.36 + Math.random() * 0.26,
            blend: 'source-over',
          });
        }
      }
    } else {
      // Ryu Hadoken: Disciplined laminar Ansatsuken ki streaks, luminous pearls, ground wind-shear, & Denjin sparks
      const mult = p.denjinCharged ? 1.55 : 1.1;
      const count = Math.max(3, Math.round(5.4 * mult * rateScale));
      for (let i = 0; i < count; i++) {
        const roll = Math.random();
        if (roll < 0.44) {
          spawnStageParticle({
            kind: 'ki_streak',
            x: p.x - dir * (4 + Math.random() * 44),
            y: p.y + (Math.random() - 0.5) * r * 1.45,
            vx: -dir * (165 + Math.random() * 215),
            vy: (Math.random() - 0.5) * 42,
            drag: 0.93,
            size: 3.2 + Math.random() * 2.8,
            color: Math.random() < 0.45 ? '#e0f2fe' : '#38bdf8',
            coreColor: '#ffffff',
            life: 0.22 + Math.random() * 0.18,
            stretch: 4.6,
          });
        } else if (p.denjinCharged && roll < 0.82) {
          // Vivid 4-point electric Denjin diamond sparks bursting off the orb & skimming floor
          const nearGround = Math.random() < 0.24;
          spawnStageParticle({
            kind: 'denjin_spark',
            x: p.x + (Math.random() - 0.5) * r * 2.2,
            y: nearGround ? (p.groundY - 4 - Math.random() * 10) : (p.y + (Math.random() - 0.5) * r * 2.0),
            vx: -dir * (75 + Math.random() * 165) + (Math.random() - 0.5) * 90,
            vy: nearGround ? -(60 + Math.random() * 90) : ((Math.random() - 0.5) * 185),
            drag: 0.90,
            size: 3.6 + Math.random() * 3.4,
            color: Math.random() < 0.5 ? '#ffffff' : '#bae6fd',
            life: 0.18 + Math.random() * 0.18,
            stretch: 2.8,
          });
        } else {
          // Crisp luminous ki pearl motes & floor wind-shear particles
          const nearFloor = Math.random() < 0.22;
          spawnStageParticle({
            kind: 'ki_mote',
            x: p.x - dir * (6 + Math.random() * 52),
            y: nearFloor ? (p.groundY - 4 - Math.random() * 8) : (p.y + (Math.random() - 0.5) * r * 1.5),
            vx: -dir * (65 + Math.random() * 125),
            vy: nearFloor ? -(20 + Math.random() * 45) : ((Math.random() - 0.5) * 65),
            drag: 0.95,
            size: 3.6 + Math.random() * 3.4,
            color: '#0ea5e9',
            coreColor: '#ffffff',
            life: 0.28 + Math.random() * 0.24,
          });
        }
      }
    }
  }

  function emitHadokenImpactParticles(p) {
    if (isReducedMotion()) return;
    const x = p.endX;
    const y = p.endY;
    const dir = p.dir || 1;
    const isWhiff = !!p.whiff;

    if (p.style === 'metsu_denjin') {
      const cnt = isWhiff ? 28 : 68;
      for (let i = 0; i < cnt; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (isWhiff ? 85 : 160) + Math.random() * (isWhiff ? 165 : 420);
        const kind = i % 3 === 0 ? 'denjin_spark' : (i % 3 === 1 ? 'ki_streak' : 'metsu_orb');
        spawnStageParticle({
          kind,
          x: x + (Math.random() - 0.5) * 28,
          y: y + (Math.random() - 0.5) * 34,
          vx: Math.cos(ang) * spd + dir * (isWhiff ? 25 : 70),
          vy: Math.sin(ang) * spd - (i % 4 === 0 ? 90 : 0),
          drag: 0.91,
          size: kind === 'metsu_orb' ? (5.5 + Math.random() * 6.5) : (4.0 + Math.random() * 4.5),
          color: i % 4 === 0 ? '#ffffff' : (i % 2 === 0 ? '#38bdf8' : '#818cf8'),
          coreColor: '#ffffff',
          life: 0.34 + Math.random() * 0.40,
          stretch: kind === 'ki_streak' ? 5.2 : 2.8,
        });
      }
    } else if (p.style === 'ga_ember_bolt') {
      const cnt = isWhiff ? 18 : (p.isExceeded ? 44 : 30);
      for (let i = 0; i < cnt; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (isWhiff ? 60 : 100) + Math.random() * (isWhiff ? 120 : 280);
        spawnStageParticle({
          kind: i % 3 === 0 ? 'flame_wisp' : 'ember',
          x: x + (Math.random() - 0.5) * 18,
          y: y + (Math.random() - 0.5) * 20,
          vx: Math.cos(ang) * spd + dir * 35,
          vy: Math.sin(ang) * spd - 35,
          ay: -140,
          drag: 0.92,
          size: i % 3 === 0 ? (9 + Math.random() * 8) : (3.0 + Math.random() * 3.2),
          color: i % 3 === 0 ? '#fde047' : (i % 2 === 0 ? '#f97316' : '#fb7185'),
          coreColor: '#fffbeb',
          life: 0.30 + Math.random() * 0.34,
        });
      }
    } else if (p.style === 'ga_golden_shockwave') {
      const cnt = isWhiff ? 20 : (p.isExceeded ? 48 : 34);
      for (let i = 0; i < cnt; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (isWhiff ? 75 : 120) + Math.random() * (isWhiff ? 140 : 300);
        spawnStageParticle({
          kind: i % 2 === 0 ? 'ki_streak' : 'ember',
          x: x + (Math.random() - 0.5) * 22,
          y: p.groundY - 10 - Math.random() * 20,
          vx: Math.cos(ang) * spd + dir * 45,
          vy: -Math.abs(Math.sin(ang)) * spd * 0.8,
          ay: 260,
          drag: 0.91,
          size: 3.4 + Math.random() * 3.6,
          color: i % 3 === 0 ? '#fef08a' : (i % 2 === 0 ? '#eab308' : '#dc2626'),
          life: 0.28 + Math.random() * 0.30,
          stretch: 4.0,
        });
      }
    } else if (p.style === 'fire_hadoken') {
      const cnt = isWhiff ? 22 : (p.blazeCharged ? 54 : 38);
      for (let i = 0; i < cnt; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (isWhiff ? 60 : 110) + Math.random() * (isWhiff ? 135 : 310);
        const isFlame = i % 3 === 0;
        const isAsh = !isFlame && i % 5 === 0;
        spawnStageParticle({
          kind: isAsh ? 'smoke_ash' : (isFlame ? 'flame_wisp' : 'ember'),
          x: x + (Math.random() - 0.5) * 20,
          y: y + (Math.random() - 0.5) * 22,
          vx: Math.cos(ang) * spd + dir * 40,
          vy: Math.sin(ang) * spd - 40,
          ay: isAsh ? -65 : -160,
          drag: 0.92,
          size: isFlame ? (11 + Math.random() * 10) : (isAsh ? 9.5 : (3.2 + Math.random() * 3.8)),
          endSize: isAsh ? 18 : 0.6,
          color: isAsh ? 'rgba(69, 10, 10, 0.56)' : (i % 3 === 0 ? '#fde047' : (i % 2 === 0 ? '#ff5a1f' : '#dc2626')),
          coreColor: '#fffbeb',
          alpha: isAsh ? 0.52 : 0.96,
          life: 0.34 + Math.random() * 0.40,
          wobbleFreq: 14,
          wobbleAmp: 58,
          blend: isAsh ? 'source-over' : 'lighter',
        });
      }
    } else {
      const cnt = isWhiff ? 18 : (p.denjinCharged ? 44 : 32);
      for (let i = 0; i < cnt; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (isWhiff ? 60 : 105) + Math.random() * (isWhiff ? 125 : 285);
        const isDenjin = p.denjinCharged && i % 3 === 0;
        const isStreak = !isDenjin && i % 2 === 0;
        spawnStageParticle({
          kind: isDenjin ? 'denjin_spark' : (isStreak ? 'ki_streak' : 'ki_mote'),
          x: x + (Math.random() - 0.5) * 18,
          y: y + (Math.random() - 0.5) * 20,
          vx: Math.cos(ang) * spd + dir * 40,
          vy: Math.sin(ang) * spd,
          drag: 0.91,
          size: isDenjin ? (3.6 + Math.random() * 3.2) : (3.4 + Math.random() * 3.6),
          color: isDenjin ? '#ffffff' : (i % 2 === 0 ? '#7dd3fc' : '#0ea5e9'),
          coreColor: '#ffffff',
          life: 0.28 + Math.random() * 0.32,
          stretch: 4.2,
        });
      }
    }
  }

  function emitHadokenChargeParticles(v, px, py, dt) {
    if (isReducedMotion() || v.holdAtT != null) return;
    const rateScale = Math.min(2.2, dt * 60);
    if (v.type === 'ryu_metsu_charge') {
      // Dramatic inward-converging Satsui/Denjin vacuum storm drawn into Ryu's cupped hands
      const cnt = Math.max(3, Math.round(6.8 * rateScale));
      for (let i = 0; i < cnt; i++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 65 + Math.random() * 115;
        const sx = px + Math.cos(ang) * dist;
        const sy = py + Math.sin(ang) * dist;
        const kind = i % 3 === 0 ? 'denjin_spark' : (i % 2 === 0 ? 'ki_streak' : 'metsu_orb');
        spawnStageParticle({
          kind,
          x: sx,
          y: sy,
          vx: -Math.cos(ang) * 210 - Math.sin(ang) * 95,
          vy: -Math.sin(ang) * 210 + Math.cos(ang) * 95,
          targetX: px,
          targetY: py,
          pullStrength: 14,
          drag: 0.94,
          size: kind === 'denjin_spark' ? (3.4 + Math.random() * 2.4) : (3.8 + Math.random() * 3.4),
          color: kind === 'denjin_spark' ? '#ffffff' : (i % 2 === 0 ? '#818cf8' : '#38bdf8'),
          coreColor: '#ffffff',
          life: 0.28 + Math.random() * 0.18,
          stretch: 3.4,
        });
      }
    } else if (v.type === 'ken_hadoken_charge') {
      const cnt = Math.max(2, Math.round((v.blazeCharged ? 5.2 : 3.6) * rateScale));
      for (let i = 0; i < cnt; i++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 10 + Math.random() * 28;
        const isFlame = i % 2 === 0;
        spawnStageParticle({
          kind: isFlame ? 'flame_wisp' : 'ember',
          x: px + Math.cos(ang) * dist,
          y: py + Math.sin(ang) * dist,
          vx: (Math.random() - 0.5) * 68,
          vy: -(55 + Math.random() * 105),
          ay: -115,
          drag: 0.94,
          size: isFlame ? (7 + Math.random() * 6) : (2.6 + Math.random() * 2.8),
          color: i % 2 === 0 ? '#fde047' : '#ff4d1a',
          coreColor: '#ffffff',
          life: 0.26 + Math.random() * 0.26,
          wobbleFreq: 16,
          wobbleAmp: 52,
        });
      }
    } else {
      const cnt = Math.max(2, Math.round((v.denjinCharged ? 4.0 : 2.8) * rateScale));
      for (let i = 0; i < cnt; i++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 42 + Math.random() * 58;
        spawnStageParticle({
          kind: (v.denjinCharged && i % 2 === 0) ? 'denjin_spark' : 'ki_streak',
          x: px + Math.cos(ang) * dist,
          y: py + Math.sin(ang) * dist,
          vx: -Math.cos(ang) * 145 - Math.sin(ang) * 65,
          vy: -Math.sin(ang) * 145 + Math.cos(ang) * 65,
          targetX: px,
          targetY: py,
          pullStrength: 11,
          drag: 0.94,
          size: 3.0 + Math.random() * 2.6,
          color: (v.denjinCharged && i % 2 === 0) ? '#ffffff' : '#38bdf8',
          life: 0.24 + Math.random() * 0.16,
          stretch: 2.8,
        });
      }
    }
  }

  function stepAndRenderStageParticles(c, dt) {
    if (stageParticles.length === 0) return;
    for (let i = stageParticles.length - 1; i >= 0; i--) {
      const pt = stageParticles[i];
      pt.age += dt;
      if (pt.age >= pt.life) {
        stageParticles.splice(i, 1);
        continue;
      }
      const u = pt.age / pt.life;
      if (pt.targetX != null && pt.targetY != null && pt.pullStrength > 0) {
        const dx = pt.targetX - pt.x;
        const dy = pt.targetY - pt.y;
        pt.vx += dx * pt.pullStrength * dt;
        pt.vy += dy * pt.pullStrength * dt;
      }
      pt.vx += pt.ax * dt;
      pt.vy += pt.ay * dt;
      if (pt.wobbleFreq > 0 && pt.wobbleAmp > 0) {
        pt.vx += Math.sin(stageClockSec * pt.wobbleFreq + pt.seed) * pt.wobbleAmp * dt;
      }
      const damp = Math.pow(pt.drag, dt * 60);
      pt.vx *= damp;
      pt.vy *= damp;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.angle += pt.spin * dt;

      const curSize = Math.max(0.5, pt.size + (pt.endSize - pt.size) * u);
      const fade = u < 0.15 ? (u / 0.15) : (1 - (u - 0.15) / 0.85);
      const curAlpha = Math.max(0, pt.alpha * fade);

      c.save();
      c.globalCompositeOperation = pt.blend || 'lighter';
      c.globalAlpha = curAlpha;

      if (pt.kind === 'ki_streak') {
        const velAngle = Math.atan2(pt.vy, pt.vx);
        const len = Math.max(curSize * 1.8, Math.min(44, Math.hypot(pt.vx, pt.vy) * 0.048 * pt.stretch));
        c.translate(pt.x, pt.y);
        c.rotate(velAngle);
        c.strokeStyle = pt.color;
        c.lineWidth = curSize * 0.85;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-len * 0.6, 0);
        c.lineTo(len * 0.4, 0);
        c.stroke();
        c.strokeStyle = pt.coreColor || '#ffffff';
        c.lineWidth = curSize * 0.35;
        c.beginPath();
        c.moveTo(-len * 0.25, 0);
        c.lineTo(len * 0.38, 0);
        c.stroke();
      } else if (pt.kind === 'denjin_spark') {
        // Sharp 4-point electric star/diamond flash
        c.translate(pt.x, pt.y);
        c.rotate(Math.atan2(pt.vy, pt.vx));
        c.fillStyle = pt.color;
        c.beginPath();
        c.moveTo(curSize * 2.1, 0);
        c.lineTo(0, curSize * 0.55);
        c.lineTo(-curSize * 2.1, 0);
        c.lineTo(0, -curSize * 0.55);
        c.closePath();
        c.fill();
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(0, 0, curSize * 0.45, 0, Math.PI * 2);
        c.fill();
      } else if (pt.kind === 'flame_wisp') {
        const g = c.createRadialGradient(pt.x, pt.y, curSize * 0.1, pt.x, pt.y, curSize * 1.4);
        g.addColorStop(0, pt.coreColor || '#fde047');
        g.addColorStop(0.48, pt.color);
        g.addColorStop(1, 'rgba(220, 38, 38, 0)');
        c.fillStyle = g;
        c.beginPath();
        c.arc(pt.x, pt.y, curSize * 1.4, 0, Math.PI * 2);
        c.fill();
      } else if (pt.kind === 'smoke_ash') {
        c.fillStyle = pt.color;
        c.beginPath();
        c.arc(pt.x, pt.y, curSize, 0, Math.PI * 2);
        c.fill();
      } else if (pt.kind === 'ember') {
        c.fillStyle = pt.color;
        c.beginPath();
        c.arc(pt.x, pt.y, curSize * 1.35, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = pt.coreColor || '#fffbeb';
        c.beginPath();
        c.arc(pt.x, pt.y, curSize * 0.58, 0, Math.PI * 2);
        c.fill();
      } else {
        // ki_mote / metsu_orb
        const g = c.createRadialGradient(pt.x, pt.y, curSize * 0.1, pt.x, pt.y, curSize * 1.7);
        g.addColorStop(0, pt.coreColor || '#ffffff');
        g.addColorStop(0.45, pt.color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g;
        c.beginPath();
        c.arc(pt.x, pt.y, curSize * 1.7, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
  }

  function getFighterActiveFrameKey(f) {
    if (!f || !f.choreo) return 'idle';
    const rawU = f.choreoDuration > 0 ? Math.min(1, f.choreoElapsed / f.choreoDuration) : 1;
    // Contact-triggered hitstop freezes f.choreoElapsed right at hitstopTriggerU (peak impact);
    // only clamp upward for legacy non-deferred hit_attack hitstops so u never jumps backwards!
    const u = (f.hitstopRemaining > 0 && f.pendingHitstopSec <= 0 && f.choreo.phase === 'hit_attack' && rawU < 0.05)
      ? Math.max(0.25, rawU)
      : rawU;
    if (typeof StandeeRigMath !== 'undefined' && StandeeRigMath.resolveActiveFrameKey) {
      return StandeeRigMath.resolveActiveFrameKey(f.choreo, u);
    }
    return f.choreo.frameKey || 'idle';
  }

  function spawnAfterimage(f, alpha, tintHex) {
    if (!f || !f.active || afterimages.length >= 24) return;
    const spinState = computeCurrentSpinState(f);
    const activeFk = getFighterActiveFrameKey(f);
    const aiSz = resolveActiveFrameSize(f, activeFk, { width: f.width, height: f.height });
    afterimages.push({
      charKey: f.charKey,
      frameKey: activeFk,
      x: f.x + computeFighterLungeOffsetX(f),
      groundY: f.groundY,
      width: aiSz.width,
      height: aiSz.height,
      facingSign: f.facingSign * spinState.horizSpinScaleX,
      scaleX: f.spring.scaleX,
      scaleY: f.spring.scaleY,
      alpha: alpha || 0.28,
      maxAlpha: alpha || 0.28,
      tint: hexToRgbNorm(tintHex || '#4de6d1'),
      tintHex: tintHex || '#4de6d1',
      elapsed: 0,
      duration: 0.22 * getCombatTimeScale(),
      knots: f.spineKnots.map(k => ({ ...k })),
      shearPx: StandeeRigMath.stepHorizontalVelocityShear(f.vx, 1),
      vx: f.vx,
      hopOffsetY: computeCurrentHopY(f),
      wholeRotRad: spinState.wholeRotRad,
    });
  }

  function computeCurrentHopY(f) {
    if (typeof StandeeRigMath === 'undefined') return 0;
    let hopY = 0;
    if (f.flipping) {
      const flipU = Math.min(1, f.flipElapsed / Math.max(0.05, f.flipDuration));
      const flipState = StandeeRigMath.stepHorizontalFlip(flipU, f.flipStartSign, f.flipTargetSign, f.flipHopHeight);
      hopY = Math.min(hopY, flipState.hopYPx);
    }
    if (f.choreo && f.choreo.hopHeight > 0 && f.choreoDuration > 0) {
      const u = Math.min(1, f.choreoElapsed / f.choreoDuration);
      const win = f.choreo.airWindow || [0.22, 0.78];
      const arc = StandeeRigMath.airborneArcYPx(u, f.choreo.hopHeight, win[0], win[1]);
      hopY = Math.min(hopY, arc);
    }
    return hopY;
  }

  function computeCurrentSpinRad(f) {
    if (!f.choreo || !f.choreo.wholeSpinRad || f.choreoDuration <= 0 || isReducedMotion()) return 0;
    const u = Math.min(1, f.choreoElapsed / f.choreoDuration);
    const win = f.choreo.spinWindow || [0.15, 0.85];
    const t = StandeeRigMath.smoothstep(win[0], win[1], u);
    // When using a dedicated inverted mid-air somersault frame (cross_retreat / ken_backflip.jpg),
    // the keyframe artwork is already authored at the 180-deg (-pi) apex of the backflip (t = 0.5),
    // so pitch around the apex (t - 0.5) rather than rotating the inverted drawing 180-deg back upright.
    if (getFighterActiveFrameKey(f) === 'cross_retreat') {
      return f.choreo.wholeSpinRad * (t - 0.5) * 0.52 * f.facingSign;
    }
    return f.choreo.wholeSpinRad * t * f.facingSign;
  }

  function computeCurrentSpinState(f) {
    const rad = computeCurrentSpinRad(f);
    const plane = (f && f.choreo && f.choreo.spinPlane) ? f.choreo.spinPlane : 'xy';
    if (plane === 'horizontal_flare' && rad !== 0) {
      let cosScale = Math.cos(rad);
      if (Math.abs(cosScale) < 0.18) {
        cosScale = (cosScale < 0 ? -1 : 1) * 0.18;
      }
      return { wholeRotRad: 0, horizSpinScaleX: cosScale };
    }
    return { wholeRotRad: rad, horizSpinScaleX: 1 };
  }

  function syncDomMetrics(force = true) {
    if (typeof document === 'undefined' || !document.querySelectorAll) return;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const resized = glCanvas && vfxCanvas && (viewportW !== (window.innerWidth || 1280) || viewportH !== (window.innerHeight || 720) || glCanvas.width <= 300);
    if (resized) {
      resize();
      domMetricsDirty = true;
    }
    if (!force && !domMetricsDirty && fighters.p1.active && fighters.p2.active) {
      if (inStrikePlayback || (now - lastDomSyncMs < 250)) return;
    }
    domMetricsDirty = false;
    lastDomSyncMs = now;
    const queryRoot = (labContext && labContext.scopeEl) ? labContext.scopeEl : document;
    const isPlaying = !!labContext || (typeof G !== 'undefined' && G && G.mode !== 'game_over' &&
      (!document.body || !document.body.dataset || document.body.dataset.state === 'playing'));

    const boardEl = queryRoot.querySelector('.arena-board-frame .board');
    if (!isPlaying || !boardEl) {
      boardBounds = null;
      fighters.p1.active = false;
      fighters.p2.active = false;
      superfreezeSeq = null;
      impactFrameTimer = 0;
      activeSummons.length = 0;
      projectiles.length = 0;
      stageVfx.length = 0;
      afterimages.length = 0;
      stageParticles.length = 0;
      dimmerTarget = 0;
      dimmerAlpha = 0;
      return;
    }
    boardBounds = boardEl.getBoundingClientRect();

    const cells = queryRoot.querySelectorAll('.arena-board-frame .board .cell[data-space]');
    for (const c of cells) {
      const sp = Number(c.getAttribute('data-space'));
      if (!Number.isFinite(sp)) continue;
      const r = c.getBoundingClientRect();
      spaceRects[sp] = {
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
        cx: r.left + r.width / 2,
        bottom: r.bottom,
      };
    }

    let p1 = null;
    let p2 = null;
    if (labContext && typeof labContext.getPlayers === 'function') {
      const lp = labContext.getPlayers();
      p1 = lp && lp.p1 ? lp.p1 : null;
      p2 = lp && lp.p2 ? lp.p2 : null;
    } else {
      const engine = (typeof G !== 'undefined' && G) ? G.engine : null;
      p1 = engine && engine.P ? engine.P('p1') : null;
      p2 = engine && engine.P ? engine.P('p2') : null;
    }

    const seenPids = new Set();
    const tokens = queryRoot.querySelectorAll('.arena-board-frame .token.has-standee[data-pid]');
    for (const tok of tokens) {
      const pid = tok.getAttribute('data-pid');
      const f = fighters[pid];
      if (!f) continue;
      seenPids.add(pid);

      const charKey = tok.getAttribute('data-char');
      const spec = (typeof getStandeeSpec === 'function') ? getStandeeSpec(charKey) : null;
      const anchor = tok.querySelector('.standee-anchor');
      const spriteEl = tok.querySelector('.standee-sprite');
      if (!spec || !anchor) {
        f.active = false;
        continue;
      }

      const surface = (typeof StandeeAssets !== 'undefined' && StandeeAssets.getSurface)
        ? StandeeAssets.getSurface(charKey)
        : null;
      const hasSurface = !!surface;

      if (spriteEl && spriteEl.dataset) {
        spriteEl.dataset.stageRendered = hasSurface ? 'true' : 'false';
      }

      if (!hasSurface) {
        if (typeof StandeeAssets !== 'undefined' && StandeeAssets.ensureLoaded) {
          StandeeAssets.ensureLoaded(charKey);
        }
        f.active = false;
        continue;
      }

      if (useWebGL2) {
        getOrUploadTexture(charKey);
      }

      const rect = anchor.getBoundingClientRect();
      const playerObj = pid === 'p1' ? p1 : p2;
      if (f.charKey && f.charKey !== charKey) {
        f.choreo = null;
        f.additiveChoreo = null;
        f.initialized = false;
        f.moving = false;
        stageVfx.length = 0;
        projectiles.length = 0;
        afterimages.length = 0;
        dimmerTarget = 0;
      }
      f.charKey = charKey;
      f.active = true;
      f.exceeded = !!(playerObj && playerObj.exceeded);
      const boostsArr = (playerObj && Array.isArray(playerObj.boostsInPlay)) ? playerObj.boostsInPlay : [];
      f.life = (playerObj && typeof playerObj.life === 'number') ? playerObj.life : 30;
      f.boostArchetypes.length = 0;
      for (let bi = 0; bi < boostsArr.length; bi++) {
        const bk = (boostsArr[bi] && boostsArr[bi].card && boostsArr[bi].card.key) ? String(boostsArr[bi].card.key) : '';
        if (
          bk === 'tyris_flame_ward' ||
          bk === 'ax_earth_tremor' ||
          bk === 'ax_earthshaker' ||
          bk === 'gilius_battle_axe_cleave' ||
          bk === 'gilius_storm_brace' ||
          bk === 'gilius_thunderheads_wrath'
        ) f.boostArchetypes.push('ward');
        else if (bk === 'tyris_magic_potion' || bk === 'gilius_thunder_bolt' || bk === 'ax_volcano_eruption') f.boostArchetypes.push('potion');
        else if (
          bk === 'tyris_amazon_saber' ||
          bk === 'ax_broadsword_slash' ||
          bk === 'ax_chicken_leg_bizarrian' ||
          bk === 'gilius_iron_beard_overhead' ||
          bk === 'gilius_dwarven_tackle'
        ) f.boostArchetypes.push('weapon');
        else if (bk) f.boostArchetypes.push('generic');
      }
      f.activeBoostCount = boostsArr.length;
      if (boostsArr.length > 0) {
        const lastB = boostsArr[boostsArr.length - 1];
        f.activeBoostLabel = (lastB && (lastB.boostName || lastB.name)) ? String(lastB.boostName || lastB.name).toUpperCase() : 'BOOST';
      } else {
        f.activeBoostLabel = '';
      }
      f.domAnchor = anchor;
      f.shadowEl = tok.querySelector('.standee-shadow');
      f.height = Math.max(48, rect.height || 180);
      f.width = f.height * (spec.aspectRatio || (1024 / 1536));
      const footShiftPx = f.height * ((spec.footOffsetPct || 0) / 100);
      f.groundY = rect.bottom + footShiftPx;

      const domSpace = playerObj ? playerObj.pos : (pid === 'p1' ? 2 : 6);
      const activeSpace = (inStrikePlayback && strikeSpaces[pid] != null) ? strikeSpaces[pid] : domSpace;
      const oppSpace = (inStrikePlayback && strikeSpaces[pid === 'p1' ? 'p2' : 'p1'] != null)
        ? strikeSpaces[pid === 'p1' ? 'p2' : 'p1']
        : (pid === 'p1' ? (p2 ? p2.pos : 6) : (p1 ? p1.pos : 2));

      const p1Sp = pid === 'p1' ? activeSpace : oppSpace;
      const p2Sp = pid === 'p2' ? activeSpace : oppSpace;
      const resolvedX = spaceToX(pid, activeSpace, p1Sp, p2Sp) ?? (rect.left + rect.width / 2);

      if (!f.initialized) {
        f.initialized = true;
        f.space = activeSpace;
        f.x = resolvedX;
        f.startX = resolvedX;
        f.targetX = resolvedX;
        const initFacing = (pid === 'p1')
          ? (activeSpace <= oppSpace ? 1 : -1)
          : (activeSpace < oppSpace ? 1 : -1);
        f.facingSign = initFacing;
        f.flipStartSign = initFacing;
        f.flipTargetSign = initFacing;
      } else if (!inStrikePlayback) {
        // Keep aligned smoothly with DOM space if resize or non-animated shift occurred
        f.space = activeSpace;
        if (!f.moving && Math.abs(f.targetX - resolvedX) > 2) {
          f.x = resolvedX;
          f.targetX = resolvedX;
        } else {
          f.targetX = resolvedX;
        }
        const desiredFacing = (pid === 'p1')
          ? (activeSpace <= oppSpace ? 1 : -1)
          : (activeSpace < oppSpace ? 1 : -1);
        setFighterFacing(f, desiredFacing, 16);
      }
    }

    if (!seenPids.has('p1')) fighters.p1.active = false;
    if (!seenPids.has('p2')) fighters.p2.active = false;
    lastKnownActors = seenPids;
  }

  function notifyBoardMove(info) {
    if (!info || !info.pid || inStrikePlayback) return;
    const f = fighters[info.pid];
    if (!f || !f.active) return;
    syncDomMetrics();

    const p1Pos = info.p1Pos != null ? info.p1Pos : (fighters.p1.space);
    const p2Pos = info.p2Pos != null ? info.p2Pos : (fighters.p2.space);
    const nextX = spaceToX(info.pid, info.nextSpace, p1Pos, p2Pos);
    if (nextX == null) return;

    const prevSpace = f.space;
    f.space = info.nextSpace;
    const deltaSpaces = Math.abs((info.nextSpace || 0) - (prevSpace || 0));
    if (Math.abs(nextX - f.x) < 2 && deltaSpaces === 0) return;

    f.startX = f.x;
    f.targetX = nextX;
    f.moveElapsed = 0;

    const fxKind = info.fxKind || 'move';
    const isPushPull = fxKind === 'push' || fxKind === 'pull';
    const movedForward = (nextX - f.x) * f.facingSign > 0;
    const moveKind = isPushPull ? fxKind : (movedForward ? 'advance' : 'retreat');
    f.moveKind = moveKind;

    const opp = fighters[info.pid === 'p1' ? 'p2' : 'p1'];
    const oppSpace = info.pid === 'p1' ? p2Pos : p1Pos;
    const movedPastOpponent = !!(opp && opp.active && prevSpace !== oppSpace && info.nextSpace !== oppSpace && ((prevSpace < oppSpace) !== (info.nextSpace < oppSpace)));

    if (typeof resolveStandeeChoreography === 'function') {
      const choreo = resolveStandeeChoreography(f.charKey, null, 'move', {
        moveKind,
        spacesMoved: Math.max(1, deltaSpaces),
        sideSwapped: movedPastOpponent,
        exceeded: f.exceeded,
        reducedHitStop: isReducedMotion(),
      });
      f.moveDuration = (choreo.durationSec || 0.32) * getCombatTimeScale();
      startChoreography(f, choreo);
      if (choreo.vfx) spawnStageVfx(f.pid, choreo.vfx);
    } else {
      f.moveDuration = 0.32 * getCombatTimeScale();
    }
    f.moving = true;

    const nextFacing = (info.pid === 'p1')
      ? (p1Pos <= p2Pos ? 1 : -1)
      : (p2Pos < p1Pos ? 1 : -1);
    setFighterFacing(f, nextFacing, 18);
  }

  function syncAfterRender() {
    if (!mounted) mount();
    if (!mounted) return;
    domMetricsDirty = true;
    syncDomMetrics(true);
  }

  function isFighterActive(pid) {
    const f = fighters[pid];
    return !!(mounted && f && f.active);
  }

  function bindEvents() {
    if (typeof EventBus === 'undefined' || !EventBus.on) return;

    EventBus.on('OnStrikeReveal', (payload) => {
      const si = payload && payload.strikeInfo;
      if (!si || !si.timeline || si.timeline.length === 0) return;
      inStrikePlayback = true;
      const firstStep = si.timeline[0];
      strikeSpaces.p1 = firstStep.p1Pos;
      strikeSpaces.p2 = firstStep.p2Pos;
      superfreezeFiredThisStrike.p1 = false;
      superfreezeFiredThisStrike.p2 = false;
      dimmerTarget = isReducedMotion() ? 0 : 0.48;
      clashSparkTimer = isReducedMotion() ? 0 : 0.42;
      syncDomMetrics();

      const firstId = si.firstId;
      for (const pid of ['p1', 'p2']) {
        const f = fighters[pid];
        if (!f || !f.active) continue;
        const sx = spaceToX(pid, strikeSpaces[pid], strikeSpaces.p1, strikeSpaces.p2);
        if (sx != null) {
          f.x = sx;
          f.startX = sx;
          f.targetX = sx;
          f.moving = false;
        }
        const fSign = pid === 'p1'
          ? (strikeSpaces.p1 <= strikeSpaces.p2 ? 1 : -1)
          : (strikeSpaces.p2 < strikeSpaces.p1 ? 1 : -1);
        f.facingSign = fSign;
        f.flipStartSign = fSign;
        f.flipTargetSign = fSign;
        f.flipping = false;

        const side = si.sides && si.sides[pid];
        f.lastSideSwapped = false;
        const choreo = resolveStandeeChoreography(f.charKey, side && side.cardKey, 'reveal', {
          isFaster: pid === firstId,
          criticalPaid: !!(side && side.criticalPaid),
          isEX: !!(side && side.isEX),
          exceeded: f.exceeded,
          fromWildSwing: !!(side && side.fromWildSwing),
          reducedHitStop: isReducedMotion(),
        });
        f.zPriority = pid === firstId ? 4 : 3;
        startChoreography(f, choreo);
        if (choreo.vfx) spawnStageVfx(pid, choreo.vfx);
        if (side && side.isEX && !isReducedMotion()) {
          f.exGhostTimer = 0.34;
        }
      }
    });

    EventBus.on('OnStrikePhase', (payload) => {
      const step = payload && payload.step;
      const si = payload && payload.strikeInfo;
      if (!step || !si) return;

      let stepSwapped = !!step.sideSwapped;
      let prevP1 = strikeSpaces.p1;
      let prevP2 = strikeSpaces.p2;
      if (step.p1Pos != null && step.p2Pos != null) {
        prevP1 = strikeSpaces.p1;
        prevP2 = strikeSpaces.p2;
        strikeSpaces.p1 = step.p1Pos;
        strikeSpaces.p2 = step.p2Pos;
        const swapped = (prevP1 != null && prevP2 != null) && ((prevP1 < prevP2) !== (strikeSpaces.p1 < strikeSpaces.p2));
        if (swapped) stepSwapped = true;

        let anyMoving = false;
        const moveScale = getCombatTimeScale();
        let deferredAnyHitMove = false;
        for (const pid of ['p1', 'p2']) {
          const f = fighters[pid];
          if (!f || !f.active) continue;
          const prevSpace = pid === 'p1' ? prevP1 : prevP2;
          const curSpace = strikeSpaces[pid];
          const movedSpace = prevSpace != null && curSpace != null && prevSpace !== curSpace;
          const nextX = spaceToX(pid, curSpace, strikeSpaces.p1, strikeSpaces.p2);
          if (nextX != null && movedSpace) {
            const repKind = (step.repositioned && step.repositioned.targetId === pid) ? step.repositioned.kind : null;
            if (step.phase === 'hit' && !isReducedMotion() && fighters[step.actor] && fighters[step.actor].active) {
              // Defer Hit: Push / Pull / Throw knockback until Contact-Locked Impact + hitstop finishes
              f.pendingHitMove = {
                targetX: nextX,
                moveDuration: (repKind === 'throw' ? 0.42 : 0.34) * moveScale,
                moveKind: repKind || 'push',
                targetSpace: curSpace,
                readyAfterHitstop: false,
              };
              deferredAnyHitMove = true;
            } else {
              f.startX = f.x;
              f.targetX = nextX;
              f.moveElapsed = 0;
              f.moveDuration = (repKind === 'throw' ? 0.42 : (step.phase === 'after' ? 0.38 : 0.32)) * moveScale;
              f.moving = true;
              f.moveKind = repKind || (step.phase === 'after' ? 'retreat' : 'advance');
              anyMoving = true;
            }
          }
        }
        // Only flip immediately when no fighter is actively translating across the opponent;
        // during cross-up motion, stepFighter flips BOTH fighters cleanly at the exact X-crossover midpoint!
        if (!deferredAnyHitMove && (!swapped || !anyMoving || isReducedMotion())) {
          for (const pid of ['p1', 'p2']) {
            const f = fighters[pid];
            if (!f || !f.active) continue;
            const nextFacing = pid === 'p1'
              ? (strikeSpaces.p1 <= strikeSpaces.p2 ? 1 : -1)
              : (strikeSpaces.p2 < strikeSpaces.p1 ? 1 : -1);
            setFighterFacing(f, nextFacing, swapped ? 18 : 14);
          }
        }
      }

      const actorId = step.actor;
      const defId = actorId === 'p1' ? 'p2' : 'p1';
      const att = fighters[actorId];
      const def = fighters[defId];
      const side = actorId && si.sides && si.sides[actorId];
      const distSpaces = Math.max(1, Math.abs((strikeSpaces.p1 || 0) - (strikeSpaces.p2 || 0)));
      const distPx = (att && def && att.active && def.active) ? Math.abs(def.x - att.x) : (distSpaces * 92);

      if (step.phase === 'before' && att && att.active) {
        att.zPriority = 4;
        if (def) def.zPriority = 3;
        if (stepSwapped) att.lastSideSwapped = true;
        const prevActorSpace = actorId === 'p1' ? prevP1 : prevP2;
        const curActorSpace = strikeSpaces[actorId];
        const attMovedOnStep = !!((prevActorSpace != null && curActorSpace != null && prevActorSpace !== curActorSpace) || stepSwapped);
        const cardKeyNorm = String((side && side.cardKey) || '').replace(/^gg_/, '');
        const hasDedicatedBeforePose = (
          cardKeyNorm === 'spiral_arrow' ||
          cardKeyNorm === 'cannonball' ||
          cardKeyNorm === 'dive_kick' ||
          cardKeyNorm === 'razors_edge_slicer' ||
          cardKeyNorm === 'gyro_drive_smasher' ||
          cardKeyNorm === 'flying_power_bomb' ||
          cardKeyNorm === 'siberian_blizzard' ||
          cardKeyNorm === 'dive' ||
          cardKeyNorm === 'tatsumaki_ryu' ||
          cardKeyNorm === 'tatsumaki_ken' ||
          cardKeyNorm === 'guren_senpukyaku' ||
          cardKeyNorm === 'assault' ||
          cardKeyNorm === 'axe_kick' ||
          cardKeyNorm === 'ax_flying_tackle' ||
          cardKeyNorm === 'ax_chicken_leg_bizarrian' ||
          cardKeyNorm === 'tyris_amazon_saber' ||
          cardKeyNorm === 'tyris_red_dragon_mount' ||
          cardKeyNorm === 'gilius_dwarven_headbutt' ||
          cardKeyNorm === 'gilius_dwarven_tackle' ||
          cardKeyNorm === 'deathadder_axe_shoulder_charge' ||
          cardKeyNorm === 'deathadder_iron_march' ||
          cardKeyNorm === 'deathadder_crushing_judgment'
        );
        // Only play before-movement dash choreography if the attacker actually translates or uses a dedicated Before-phase card;
        // otherwise keep their coiled Reveal windup pose (e.g. Sweep's sweep_windup or Cross's cross_strike) ready for Range/Hit!
        if (attMovedOnStep || hasDedicatedBeforePose) {
          const choreo = resolveStandeeChoreography(att.charKey, side && side.cardKey, 'before', {
            sideSwapped: stepSwapped,
            criticalPaid: !!(side && side.criticalPaid),
            isEX: !!(side && side.isEX),
            exceeded: att.exceeded,
            rangeSpaces: distSpaces,
            distanceToTargetPx: distPx,
            cardStats: side && side.live ? { ...side.live, range: side.printed && side.printed.range } : null,
            reducedHitStop: isReducedMotion(),
          });
          if (side && side.cardType === 'ultra' && !superfreezeFiredThisStrike[actorId]) {
            const ultraCheck = resolveStandeeChoreography(att.charKey, side.cardKey, 'hit_attack', { exceeded: att.exceeded, reducedHitStop: isReducedMotion() });
            if (ultraCheck && ultraCheck.superfreeze) triggerSuperfreeze(actorId, att.charKey, ultraCheck.superfreeze);
          }
          startChoreography(att, choreo, { distanceToTargetPx: distPx });
          if (choreo.vfx) spawnStageVfx(actorId, choreo.vfx);
        }
      } else if (step.phase === 'range' && step.hitLanded === false && att && att.active) {
        att.zPriority = 4;
        const choreo = resolveStandeeChoreography(att.charKey, side && side.cardKey, 'range', {
          hitLanded: false,
          criticalPaid: !!(side && side.criticalPaid),
          isEX: !!(side && side.isEX),
          exceeded: att.exceeded,
          rangeSpaces: distSpaces,
          distanceToTargetPx: distPx,
          cardStats: side && side.live ? { ...side.live, range: side.printed && side.printed.range } : null,
          reducedHitStop: isReducedMotion(),
        });
        if (side && side.cardType === 'ultra' && !superfreezeFiredThisStrike[actorId]) {
          const ultraCheck = resolveStandeeChoreography(att.charKey, side.cardKey, 'hit_attack', { exceeded: att.exceeded, reducedHitStop: isReducedMotion() });
          if (ultraCheck && ultraCheck.superfreeze) triggerSuperfreeze(actorId, att.charKey, ultraCheck.superfreeze);
        }
        startChoreography(att, choreo, { distanceToTargetPx: distPx });
        if (choreo.vfx) spawnStageVfx(actorId, choreo.vfx, defId);
        if (choreo.projectile) spawnProjectile(actorId, defId, side && side.cardKey, choreo);
      } else if (step.phase === 'after' && att && att.active) {
        const prevActorSpace = actorId === 'p1' ? prevP1 : prevP2;
        const curActorSpace = strikeSpaces[actorId];
        const attMovedOnAfter = !!((prevActorSpace != null && curActorSpace != null && prevActorSpace !== curActorSpace) || stepSwapped);
        const choreo = resolveStandeeChoreography(att.charKey, side && side.cardKey, 'after', {
          criticalPaid: !!(side && side.criticalPaid),
          isEX: !!(side && side.isEX),
          exceeded: att.exceeded,
          sideSwapped: stepSwapped || !!att.lastSideSwapped,
          reducedHitStop: isReducedMotion(),
        });
        // Only start an after-phase choreography if the card has a dedicated after motion (e.g. Cross Retreat 3)
        // or actually moved spaces; otherwise let active Sweep / Strike follow-through finish fluently!
        if (attMovedOnAfter || (choreo && choreo.poseKind && choreo.poseKind !== 'recovery')) {
          if (att.moving && choreo && choreo.durationSec) {
            att.moveDuration = Math.max(0.42 * getCombatTimeScale(), choreo.durationSec * getCombatTimeScale() * 0.90);
          }
          startChoreography(att, choreo);
          if (choreo.vfx) spawnStageVfx(actorId, choreo.vfx);
        }
      } else if (step.phase === 'cleanup') {
        dimmerTarget = 0;
        for (const pid of ['p1', 'p2']) {
          const f = fighters[pid];
          if (!f) continue;
          const sideC = si.sides && si.sides[pid];
          if (f.active && sideC && sideC.live && sideC.live.gainAdvantage) {
            const clCh = resolveStandeeChoreography(f.charKey, sideC.cardKey, 'cleanup', { cardStats: sideC.live, reducedHitStop: isReducedMotion() });
            if (clCh && clCh.vfx) spawnStageVfx(pid, clCh.vfx);
          }
          if (f.choreo && f.choreo.phase === 'reveal') {
            f.choreo = null;
            f.choreoElapsed = 0;
          }
          f.holdStunnedUntilBeat = false;
          if (f.pendingContact && !f.pendingContact.fired) {
            f.pendingContact.fired = true;
            f.pendingContact.fireFn();
          }
          f.pendingContact = null;
          if (f.pendingHitMove) {
            f.pendingHitMove.readyAfterHitstop = true;
          }
          f.zPriority = 2;
          f.desaturateAmount = 0;
          f.wildSwingHazard = false;
          f.lastSideSwapped = false;
        }
      }
    });

    EventBus.on('OnStrikeHit', (payload) => {
      if (!payload) return;
      const attId = payload.playerId || payload.actor;
      const defId = payload.defenderId || (attId === 'p1' ? 'p2' : 'p1');
      const att = fighters[attId];
      const def = fighters[defId];
      if (att && att.pendingContact && !att.pendingContact.fired) {
        att.pendingContact.fired = true;
        att.pendingContact.fireFn();
        att.pendingContact = null;
      }
      const si = (typeof G !== 'undefined' && G && G.engine) ? G.engine.lastStrikeInfo : null;
      const attSide = si && si.sides && si.sides[attId];
      const defSide = si && si.sides && si.sides[defId];
      const distSpaces = Math.max(1, Math.abs((strikeSpaces.p1 || (att ? att.space : 2)) - (strikeSpaces.p2 || (def ? def.space : 6))));
      const distPx = (att && def && att.active && def.active) ? Math.abs(def.x - att.x) : (distSpaces * 92);
      const defStunned = payload.stunned !== undefined ? !!payload.stunned : !!payload.guardBroken;

      const triggerDefendRecoil = () => {
        if (!def || !def.active) return;
        def.zPriority = 3;
        const attIz = (typeof inferImpactZone === 'function') ? inferImpactZone(attSide && attSide.cardKey) : 'mid';
        const defChoreo = resolveStandeeChoreography(def.charKey, defSide && defSide.cardKey, 'hit_defend', {
          damageDealt: payload.damage || 0,
          effectiveArmor: (payload.effectiveArmor != null) ? payload.effectiveArmor : (defSide && defSide.live ? (defSide.live.arm || 0) : 0),
          effectiveGuard: (payload.effectiveGuard != null) ? payload.effectiveGuard : (defSide && defSide.live ? (defSide.live.grd || 0) : 0),
          guardBroken: !!payload.guardBroken,
          stunned: defStunned,
          impactZone: attIz,
          attackerCardKey: attSide && attSide.cardKey,
          attackerIgnoreArmor: !!(attSide && attSide.live && attSide.live.ignoreArmor),
          attackerIgnoreGuard: !!(attSide && attSide.live && attSide.live.ignoreGuard),
          repositioned: payload.repositioned || null,
          wallSlammed: payload.wallSlammed || null,
          cardStats: defSide && defSide.live ? { ...defSide.live, range: defSide.printed && defSide.printed.range } : null,
          exceeded: def.exceeded,
          reducedHitStop: isReducedMotion(),
        });
        def.hitstopDirX = (att && att.active && def.x < att.x) ? -1 : 1;
        if (defStunned) {
          def.holdStunnedUntilBeat = true;
        }
        startChoreography(def, defChoreo);
        if (defChoreo.vfx) spawnStageVfx(defId, defChoreo.vfx);
      };

      let contactFired = false;
      let attChoreo = null;
      const fireContactOnce = () => {
        if (contactFired) return;
        contactFired = true;
        triggerDefendRecoil();
        if (def && def.pendingHitMove) {
          def.pendingHitMove.readyAfterHitstop = true;
        }
        if (att && att.pendingHitMove) {
          att.pendingHitMove.readyAfterHitstop = true;
        }
        if (attChoreo && attChoreo.battleScar && def && def.active) {
          addBattleScar(def.x, def.groundY, attChoreo.battleScar.kind || 'scorch', attChoreo.battleScar.color || '#ff4d2e', 112);
        }
        if (!isReducedMotion() && (payload.confirmedLethal || (attSide && attSide.cardType === 'ultra') || payload.cardType === 'ultra')) {
          impactFrameTimer = 0.032;
          impactFrameColor = (attChoreo && attChoreo.superfreeze && attChoreo.superfreeze.accent) || '#ffffff';
        }
        if (typeof EventBus !== 'undefined') {
          EventBus.emit('OnStrikeContact', {
            ...payload,
            actor: attId,
            playerId: attId,
            defenderId: defId,
            contactX: (def && def.active) ? def.x : undefined,
          });
        }
      };

      const attCardKey = (attSide && attSide.cardKey) || payload.cardKey || '';
      const castPayload = {
        playerId: attId,
        actor: attId,
        defenderId: defId,
        cardKey: attCardKey,
        cardName: payload.cardName || (attSide && attSide.cardName) || '',
        cardType: payload.cardType || (attSide && attSide.cardType) || 'normal',
        isEX: !!payload.isEX,
        criticalPaid: !!payload.criticalPaid,
      };

      let deferContact = false;
      if (att && att.active) {
        att.zPriority = 4;
        attChoreo = resolveStandeeChoreography(att.charKey, attCardKey, 'hit_attack', {
          damageDealt: payload.damage || 0,
          guardBroken: !!payload.guardBroken,
          isEX: !!payload.isEX,
          criticalPaid: !!payload.criticalPaid,
          exceeded: att.exceeded,
          sideSwapped: !!att.lastSideSwapped,
          rangeSpaces: distSpaces,
          distanceToTargetPx: distPx,
          cardStats: attSide && attSide.live ? { ...attSide.live, range: attSide.printed && attSide.printed.range } : null,
          reducedHitStop: isReducedMotion(),
        });
        if (attChoreo.superfreeze && !superfreezeFiredThisStrike[attId]) {
          triggerSuperfreeze(attId, att.charKey, attChoreo.superfreeze);
        }
        const sfNow = !!(superfreezeSeq && superfreezeSeq.freezeRemaining > 0 && !isReducedMotion());
        if (attChoreo.stageSummon) {
          spawnStageSummon(attId, defId, attChoreo.stageSummon, attChoreo.durationSec || 0.92);
        }
        if (payload.criticalPaid && !isReducedMotion()) {
          att.critRingTimer = 0.24;
          spawnStageVfx(attId, { type: 'critical_cross_flare', color: '#fde047', accent: '#ffffff' });
        }
        startChoreography(att, attChoreo, { distanceToTargetPx: distPx });
        if (attChoreo.projectile) {
          deferContact = !isReducedMotion() && !attChoreo.projectile.whiff;
          spawnProjectile(attId, defId, attCardKey, attChoreo, deferContact ? fireContactOnce : null, castPayload);
        } else if (sfNow) {
          att.pendingCast = { payload: castPayload };
        } else if (typeof EventBus !== 'undefined') {
          EventBus.emit('OnStrikeCast', castPayload);
        }
        if (!isReducedMotion() && !attChoreo.projectile) {
          deferContact = true;
          const trigU = attChoreo.isCaster
            ? (attChoreo.contactTriggerU != null ? attChoreo.contactTriggerU : 0.26)
            : (att.hitstopTriggerU != null ? att.hitstopTriggerU : (attChoreo.hitstopTriggerU != null ? attChoreo.hitstopTriggerU : 0.17));
          att.pendingContact = {
            fired: false,
            triggerU: trigU,
            fireFn: fireContactOnce,
          };
        }
        if (attChoreo.vfx) spawnStageVfx(attId, attChoreo.vfx);
      }
      if (!deferContact) {
        fireContactOnce();
      }
    });

    EventBus.on('OnGuardBreak', (payload) => {
      const pid = payload && (payload.playerId || payload.stunnedPlayerId);
      const f = fighters[pid];
      if (!f || !f.active) return;
      const wasCrumpled = !!(f.choreo && f.choreo.poseKind === 'heavy_crumple_reel');
      f.holdStunnedUntilBeat = false;
      const choreo = resolveStandeeChoreography(f.charKey, null, 'stunned', {
        exceeded: f.exceeded,
        reducedHitStop: isReducedMotion(),
      });
      if (wasCrumpled && choreo) {
        choreo.hitstopSec = 0;
        choreo.flashWhiteMs = 0;
      }
      startChoreography(f, choreo);
    });

    EventBus.on('OnExceedActivated', (payload) => {
      const pid = payload && payload.playerId;
      const f = fighters[pid];
      if (!f || !f.active) return;
      f.exceeded = true;
      const choreo = resolveStandeeChoreography(f.charKey, null, 'exceed', {
        exceeded: true,
        reducedHitStop: isReducedMotion(),
      });
      startChoreography(f, choreo);
      if (choreo.vfx) spawnStageVfx(pid, choreo.vfx);
      dimmerTarget = isReducedMotion() ? 0 : 0.54;
      exceedSequence = {
        pid,
        charKey: f.charKey,
        space: f.space,
        x: f.x,
        groundY: f.groundY,
        width: f.width,
        height: f.height,
        battleCry: choreo.battleCry || (f.charKey === 'ken' ? 'SHORYU FLAME!!' : 'DENJIN KIAI!!'),
        subCry: choreo.subCry || 'EXCEED MODE ACTIVATED',
        elapsed: 0,
        duration: choreo.durationSec || 1.55,
      };
    });

    EventBus.on('OnNeutralAction', (payload) => {
      const pid = payload && payload.playerId;
      const f = fighters[pid];
      if (!f || !f.active) return;
      const phaseKind = payload.kind || 'prepare';
      const choreo = resolveStandeeChoreography(f.charKey, payload.cardKey || null, phaseKind, {
        exceeded: f.exceeded,
        reducedHitStop: isReducedMotion(),
      });
      startChoreography(f, choreo);
      if (choreo.vfx) spawnStageVfx(pid, choreo.vfx);
      syncDomMetrics();
    });

    EventBus.on('OnCardHoverStart', (payload) => {
      if (inStrikePlayback) return;
      const p1 = fighters.p1;
      if (!p1 || !p1.active) return;
      const card = payload && payload.card;
      const k = card && card.key ? String(card.key).replace(/^gg_/, '') : '';
      p1.hoverShift.dx = k === 'focus' ? -3 : (k === 'sweep' ? 2 : 3);
      p1.hoverShift.dy = k === 'sweep' ? 4 : (k === 'focus' ? 2 : 0);
      const usesWeaponTip = p1.charKey === 'tyris' || p1.charKey === 'axbattler' || p1.charKey === 'gilius';
      p1.hoverShift.socket = usesWeaponTip ? 'weaponTip' : (k === 'sweep' ? 'leadFoot' : 'leadHand');
      p1.hoverShift.glintTimer = 0.45;
    });

    EventBus.on('OnCardHoverEnd', () => {
      const p1 = fighters.p1;
      if (!p1) return;
      p1.hoverShift.dx = 0;
      p1.hoverShift.dy = 0;
      p1.hoverShift.socket = null;
      p1.hoverShift.glintTimer = 0;
    });

    EventBus.on('OnToggleCriticalPreview', () => {
      if (inStrikePlayback || !fighters.p1 || !fighters.p1.active) return;
      fighters.p1.critRingTimer = 0.36;
    });

    EventBus.on('OnToggleEXMode', () => {
      if (inStrikePlayback || !fighters.p1 || !fighters.p1.active || isReducedMotion()) return;
      fighters.p1.exGhostTimer = 0.28;
    });

    EventBus.on('OnForcePitched', (payload) => {
      if (!payload || payload.playerId !== 'p1' || !fighters.p1 || !fighters.p1.active) return;
      spawnStageVfx('p1', { type: 'initiative_ring', color: '#fde047', accent: '#ffffff' });
    });

    EventBus.on('OnStrikePlaybackEnd', (payload) => {
      inStrikePlayback = false;
      strikeSpaces.p1 = null;
      strikeSpaces.p2 = null;
      dimmerTarget = 0;
      clashSparkTimer = 0;
      superfreezeFiredThisStrike.p1 = false;
      superfreezeFiredThisStrike.p2 = false;
      if (payload && payload.skipped) {
        superfreezeSeq = null;
        impactFrameTimer = 0;
        activeSummons.length = 0;
        clearBattleScars();
        for (const pid of ['p1', 'p2']) {
          fighters[pid].trailCount = 0;
          fighters[pid].smearTimer = 0;
        }
      }
      for (const pid of ['p1', 'p2']) {
        const f = fighters[pid];
        if (!f) continue;
        f.holdStunnedUntilBeat = false;
        if (payload && payload.skipped) {
          f.pendingContact = null;
          f.pendingCast = null;
          f.pendingHitMove = null;
        } else {
          if (f.pendingContact && !f.pendingContact.fired) {
            f.pendingContact.fired = true;
            f.pendingContact.fireFn();
          }
          f.pendingContact = null;
          if (f.pendingHitMove) {
            f.pendingHitMove.readyAfterHitstop = true;
          }
        }
        if (f.choreo && f.choreo.phase === 'reveal') {
          f.choreo = null;
          f.choreoElapsed = 0;
        }
        f.zPriority = 2;
        f.desaturateAmount = 0;
        f.wildSwingHazard = false;
        f.lastSideSwapped = false;
      }
      syncDomMetrics();
    });
  }

  function stepFighter(f, dt) {
    if (!f.active) return;

    // Smooth spotlight dimmer convergence
    if (f.hitstopRemaining > 0) {
      f.hitstopRemaining = Math.max(0, f.hitstopRemaining - dt);
    }
    if (f.flashRemaining > 0) {
      f.flashRemaining = Math.max(0, f.flashRemaining - dt);
    }
    if (f.shudderRemaining > 0) {
      f.shudderRemaining = Math.max(0, f.shudderRemaining - dt);
    }
    if (f.ironWallChainsTimer > 0) {
      f.ironWallChainsTimer = Math.max(0, f.ironWallChainsTimer - dt);
    }
    if (f.cammyCrossUpFlashTimer > 0) {
      f.cammyCrossUpFlashTimer = Math.max(0, f.cammyCrossUpFlashTimer - dt);
    }

    // Rig spring pauses during hitstopRemaining > 0; substep at <= 25ms for stability on low-FPS devices
    if (typeof StandeeRigMath !== 'undefined') {
      const springSteps = Math.max(1, Math.min(6, Math.ceil(dt / 0.025)));
      const subDt = dt / springSteps;
      for (let s = 0; s < springSteps; s++) {
        StandeeRigMath.stepSpring(f.spring, subDt, f.springStiffness, f.springDamping, f.hitstopRemaining);
      }
    }

    // Release deferred Hit: Push / Pull / Throw knockback once contact & hitstop complete
    if (f.pendingHitMove && f.pendingHitMove.readyAfterHitstop && f.hitstopRemaining <= 0) {
      const pm = f.pendingHitMove;
      f.pendingHitMove = null;
      if (pm.targetSpace != null) f.space = pm.targetSpace;
      f.startX = f.x;
      f.targetX = pm.targetX;
      f.moveElapsed = 0;
      f.moveDuration = pm.moveDuration;
      f.moving = true;
      f.moveKind = pm.moveKind;
    }

    // Horizontal translation (monotone cubic Hermite / quintic ease) + Midpoint X-Crossover Flip
    let prevX = f.x;
    const opp = fighters[f.pid === 'p1' ? 'p2' : 'p1'];
    if (f.moving && f.hitstopRemaining <= 0) {
      f.moveElapsed += dt;
      const u = Math.min(1, f.moveElapsed / Math.max(0.05, f.moveDuration));
      const e = (typeof StandeeRigMath !== 'undefined') ? StandeeRigMath.quinticEase(u) : u;
      f.x = f.startX + (f.targetX - f.startX) * e;
      f.vx = dt > 0 ? (f.x - prevX) / dt : 0;

      // Exact Midpoint Crossover Flip & Camera Pan when crossing opponent on X-axis
      if (opp && opp.active) {
        const prevDiff = prevX - opp.x;
        const curDiff = f.x - opp.x;
        if ((prevDiff < 0 && curDiff >= 0) || (prevDiff > 0 && curDiff <= 0)) {
          const crossSign = curDiff <= 0 ? 1 : -1;
          setFighterFacing(f, crossSign, 24);
          setFighterFacing(opp, -crossSign, 18);
          const crossTrailColor = (typeof getStandeeVisualProfile === 'function')
            ? getStandeeVisualProfile(f.charKey).crossupColor
            : (f.charKey === 'ken' ? '#ffb703' : '#4de6d1');
          spawnAfterimage(f, 0.40, crossTrailColor);
          if (f.charKey === 'cammy' && !isReducedMotion()) {
            // Cammy's Cross-Up Aura: sharp green flash triggers on her red heels signaling +1 Power & Advantage!
            f.cammyCrossUpFlashTimer = 0.85;
            f.lastSideSwapped = true;
            f.flashDuration = 0.068;
            f.flashRemaining = 0.068;
            f.flashColorRgb = hexToRgbNorm('#10b981');
            spawnStageVfx(f.pid, { type: 'cammy_heel_crossup_flash', color: '#10b981', accent: '#ff2a4b' });
          }
          triggerCameraEffect(0.015, 0, -crossSign * 6);
        }
      }

      if (u >= 1) {
        f.x = f.targetX;
        f.moving = false;
        f.vx = 0;
        if (opp && opp.active) {
          const finalSign = f.pid === 'p1'
            ? (f.space <= opp.space ? 1 : -1)
            : (f.space < opp.space ? 1 : -1);
          setFighterFacing(f, finalSign, 16);
        }
        if (f.choreo && f.choreo.springPreset && f.choreo.springPreset.landingScaleX) {
          StandeeRigMath.applySpringImpulse(
            f.spring,
            f.choreo.springPreset.landingScaleX,
            f.choreo.springPreset.landingScaleY
          );
        }
      }
    } else {
      f.vx *= Math.max(0, 1 - dt * 14);
    }

    // 2.5D Paper-Mario cosine flip
    if (f.flipping && f.hitstopRemaining <= 0) {
      f.flipElapsed += dt;
      const u = Math.min(1, f.flipElapsed / Math.max(0.05, f.flipDuration));
      if (u >= 1) {
        f.facingSign = f.flipTargetSign;
        f.flipping = false;
      }
    }

    // Advance Track 1 active choreography timer
    if (f.choreo && f.hitstopRemaining <= 0) {
      if (f.choreo.holdAtU != null) {
        f.choreoElapsed = f.choreo.holdAtU * f.choreoDuration;
      } else {
        const prevElapsed = f.choreoElapsed;
        f.choreoElapsed += dt;
        // Contact-locked impact trigger: fire defender recoil, hit sparks, battle scar, Impact Frame & audio at exact visual contact!
        if (f.pendingContact && !f.pendingContact.fired && f.choreoDuration > 0) {
          const contactElapsed = f.pendingContact.triggerU * f.choreoDuration;
          if (f.choreoElapsed >= contactElapsed) {
            f.pendingContact.fired = true;
            f.pendingContact.fireFn();
            f.pendingContact = null;
          }
        }
        // Contact-triggered hitstop: when startup crosses hitstopTriggerU, lock right at peak contact
        // and fire the freeze frame without ever rewinding u backwards!
        if (f.pendingHitstopSec > 0 && f.choreoDuration > 0) {
          const triggerElapsed = (f.hitstopTriggerU != null ? f.hitstopTriggerU : 0.16) * f.choreoDuration;
          if (prevElapsed < triggerElapsed && f.choreoElapsed >= triggerElapsed) {
            f.choreoElapsed = triggerElapsed;
            f.hitstopRemaining = Math.max(f.hitstopRemaining, f.pendingHitstopSec);
            f.pendingHitstopSec = 0;
          }
        }
        if (f.choreoElapsed >= f.choreoDuration) {
          if (f.pendingContact && !f.pendingContact.fired) {
            f.pendingContact.fired = true;
            f.pendingContact.fireFn();
            f.pendingContact = null;
          }
          if ((inStrikePlayback && f.choreo.phase === 'reveal') || (f.holdStunnedUntilBeat && f.choreo.poseKind === 'heavy_crumple_reel')) {
            f.choreoElapsed = f.choreoDuration;
          } else {
            f.choreo = null;
            f.choreoElapsed = 0;
            f.pendingHitstopSec = 0;
            f.desaturateAmount = 0;
            f.wildSwingHazard = false;
          }
        }
      }
    }

    // Advance Track 2 additive flinch choreography timer
    if (f.additiveChoreo && f.hitstopRemaining <= 0) {
      f.additiveElapsed += dt;
      if (f.additiveElapsed >= f.additiveDuration) {
        f.additiveChoreo = null;
        f.additiveElapsed = 0;
      }
    }

    // Spawn sprint / Tatsumaki / backflip afterimages
    if (f.afterimageLeft > 0 && f.afterimageCfg && f.hitstopRemaining <= 0) {
      f.afterimageCooldown -= dt;
      if (f.afterimageCooldown <= 0) {
        spawnAfterimage(f, f.afterimageCfg.alpha, f.afterimageCfg.color);
        f.afterimageLeft--;
        f.afterimageCooldown = (f.afterimageCfg.spacingMs || 28) / 1000;
      }
    }

    // Dynamic VFX Scaling decay + Exceeded movement ghost trail
    if (f.auraFlare > 0) {
      f.auraFlare = Math.max(0, f.auraFlare - dt * 2.4);
    }
    if (f.exceeded && f.moving && !isReducedMotion()) {
      f.exceedTrailTimer -= dt;
      if (f.exceedTrailTimer <= 0) {
        const trailColor = (typeof getStandeeVisualProfile === 'function')
          ? getStandeeVisualProfile(f.charKey).trailColor
          : '#cbd5e1';
        spawnAfterimage(f, 0.28, trailColor);
        f.exceedTrailTimer = 0.038;
      }
    }

    // Compose 4-Knot Spine targets: Idle breath (with Exceeded lower/tenser crouch) + Track 1 + Track 2
    const knots = f.spineKnots;
    StandeeRigMath.resetFourKnotSpine(knots);

    const idleSpec = resolveStandeeChoreography(f.charKey, null, 'idle', { exceeded: f.exceeded });
    const freq = idleSpec.idleFreqHz || 1.2;
    const amp = idleSpec.idleAmpScale || 0.015;
    const lean = idleSpec.idleLeanPx || 1.2;
    const phaseOff = f.pid === 'p2' ? 1.7 : 0.0;
    const breath = Math.sin(stageClockSec * Math.PI * 2 * freq + phaseOff);
    const breath2 = Math.cos(stageClockSec * Math.PI * 2 * freq * 0.5 + phaseOff);

    // Base idle stance crouch/lean (Exceeded mode has lower, tenser crouch)
    for (let k = 1; k <= 3; k++) {
      const ik = k === 1 ? idleSpec.pelvis : (k === 2 ? idleSpec.waist : idleSpec.head);
      if (ik) {
        knots[k].dx += ik.dx || 0;
        knots[k].dy += ik.dy || 0;
        knots[k].rotRad += ik.rotRad || 0;
        knots[k].scaleX *= (ik.scaleX != null ? ik.scaleX : 1);
      }
    }

    // Low-Life (Life <= 5) idle kinematic tension (disabled during active attack poses & reducedHitStop)
    const isLowLifeIdle = (!f.choreo || f.choreo.poseKind === 'idle' || f.choreo.poseKind === 'exceed_idle') && f.life > 0 && f.life <= 5 && !isReducedMotion();
    const llAmpMul = isLowLifeIdle ? 1.35 : 1.0;
    const llFreqMul = isLowLifeIdle ? 0.85 : 1.0;
    const llBreath = isLowLifeIdle ? Math.sin(stageClockSec * Math.PI * 2 * freq * llFreqMul + phaseOff) : breath;

    // Subtle idle breathing (feet knot[0] stays strictly 0)
    knots[1].dy += llBreath * 1.4 * llAmpMul;
    knots[2].dy += llBreath * 2.2 * llAmpMul + (isLowLifeIdle ? 1.5 : 0);
    knots[2].dx += breath2 * lean + (isLowLifeIdle ? 3.0 : 0) + (!inStrikePlayback ? f.hoverShift.dx : 0);
    knots[2].scaleX *= (1 + llBreath * amp * llAmpMul);
    knots[3].dy += llBreath * 2.8 * llAmpMul + (!inStrikePlayback ? f.hoverShift.dy : 0);
    knots[3].dx += breath2 * lean * 1.2 + (isLowLifeIdle ? 2.5 : 0);
    knots[3].rotRad += breath2 * 0.012;
    if (f.exGhostTimer > 0) f.exGhostTimer = Math.max(0, f.exGhostTimer - dt);
    if (f.critRingTimer > 0) f.critRingTimer = Math.max(0, f.critRingTimer - dt);
    if (f.smearTimer > 0) f.smearTimer = Math.max(0, f.smearTimer - dt);
    if (f.hoverShift.glintTimer > 0) f.hoverShift.glintTimer = Math.max(0, f.hoverShift.glintTimer - dt);

    if (f.choreo) {
      const rawU = f.choreoDuration > 0 ? Math.min(1, f.choreoElapsed / f.choreoDuration) : 1;
      const u = (f.hitstopRemaining > 0 && f.pendingHitstopSec <= 0 && (f.choreo.phase === 'hit_attack' || f.choreo.phase === 'hit_defend') && rawU < 0.05)
        ? Math.max(0.28, rawU)
        : rawU;
      let env = 1.0;
      let stumble = 0;
      if (f.choreo.clipMode === 'attack_3clip' || f.choreo.clipMode === 'whiff_3clip') {
        const clipEnv = StandeeRigMath.computeClipEnvelope(u, f.choreo.clipMode === 'whiff_3clip');
        env = clipEnv.poseWeight;
        stumble = clipEnv.stumbleWeight;
      } else {
        env = u < 0.2 ? StandeeRigMath.quinticEase(u / 0.2)
          : (u > 0.72 ? StandeeRigMath.quinticEase((1 - u) / 0.28) : 1.0);
      }

      for (let k = 1; k <= 3; k++) {
        const srcKnot = k === 1 ? f.choreo.pelvis : (k === 2 ? f.choreo.waist : f.choreo.head);
        if (!srcKnot) continue;
        knots[k].dx += (srcKnot.dx || 0) * env;
        knots[k].dy += (srcKnot.dy || 0) * env;
        knots[k].rotRad += (srcKnot.rotRad || 0) * env;
        knots[k].scaleX *= (1 + ((srcKnot.scaleX != null ? srcKnot.scaleX : 1) - 1) * env);
      }
      if (stumble !== 0) {
        knots[2].dx += stumble * 12;
        knots[2].rotRad += stumble * 0.11;
        knots[3].dx += stumble * 16;
        knots[3].rotRad += stumble * 0.14;
      }
    }

    // Track 2 Additive Flinch ("Super Armor" Grit / Guard Brace on top of active windup)
    if (f.additiveChoreo) {
      const rawAu = f.additiveDuration > 0 ? Math.min(1, f.additiveElapsed / f.additiveDuration) : 1;
      const au = f.hitstopRemaining > 0 ? Math.max(0.5, rawAu) : rawAu;
      const aEnv = Math.sin(au * Math.PI);
      for (let k = 1; k <= 3; k++) {
        const srcKnot = k === 1 ? f.additiveChoreo.pelvis : (k === 2 ? f.additiveChoreo.waist : f.additiveChoreo.head);
        if (!srcKnot) continue;
        knots[k].dx += (srcKnot.dx || 0) * aEnv;
        knots[k].dy += (srcKnot.dy || 0) * aEnv;
        knots[k].rotRad += (srcKnot.rotRad || 0) * aEnv;
        knots[k].scaleX *= (1 + ((srcKnot.scaleX != null ? srcKnot.scaleX : 1) - 1) * aEnv);
      }
    }
    const nextFk = getFighterActiveFrameKey(f);
    if (nextFk !== f.prevFrameKey) {
      if (!isReducedMotion() && f.choreo && (f.choreo.phase === 'hit_attack' || f.choreo.phase === 'before')) {
        const smearSock = (typeof resolveStrikeSocketName === 'function')
          ? resolveStrikeSocketName(f.charKey, f.choreo && f.choreo.cardKey)
          : ((f.charKey === 'tyris' || f.charKey === 'axbattler' || f.charKey === 'gilius') ? 'weaponTip' : 'leadHand');
        const oldPt = getFighterSocketPoint(f, smearSock, f.prevFrameKey);
        const newPt = getFighterSocketPoint(f, smearSock, nextFk);
        f.smearFromX = oldPt.x;
        f.smearFromY = oldPt.y;
        f.smearToX = newPt.x;
        f.smearToY = newPt.y;
        f.smearTimer = f.smearDuration;
      }
      f.prevFrameKey = nextFk;
    }
    f.activeFrameKey = nextFk;

    // Altitude-coupled DOM .standee-shadow scaling & alpha (Pillar 6.1)
    if (f.shadowEl && typeof StandeeRigMath !== 'undefined' && StandeeRigMath.computeAltitudeShadow) {
      const alt = Math.max(0, -computeCurrentHopY(f));
      const altStats = StandeeRigMath.computeAltitudeShadow(alt);
      f.shadowEl.style.transform = 'translateX(-50%) scale(' + altStats.shadowScale.toFixed(3) + ')';
      f.shadowEl.style.opacity = altStats.shadowAlpha.toFixed(3);
    }

    // Step 3-node zero-GC Verlet strip (paused during hitstop)
    if (f.verletStrip && typeof StandeeRigMath !== 'undefined' && StandeeRigMath.stepVerletStrip) {
      const headPt = getFighterSocketPoint(f, 'head', nextFk);
      StandeeRigMath.stepVerletStrip(f.verletStrip, headPt.x, headPt.y, f.vx, 0, f.facingSign, dt, 180, 0.72, f.hitstopRemaining);
    }

    // Zero-GC circular weapon ribbon trail buffer (TRAIL_SAMPLES = 8, paused during hitstop)
    const isTrailWindupOrRest = (
      nextFk === 'coil_low' ||
      nextFk === 'recoil_guard' ||
      (nextFk === 'idle' && f.choreo && Array.isArray(f.choreo.frameSequence) && f.choreo.frameSequence.length > 1)
    );
    if (f.trailBuf && f.choreo && f.choreo.weaponTrail && !isTrailWindupOrRest && f.hitstopRemaining <= 0) {
      if (f.trailFrameKey !== nextFk) {
        f.trailCount = 0;
        f.trailFrameKey = nextFk;
      }
      const gPt = getFighterSocketPoint(f, 'weaponGrip', nextFk);
      const tPt = getFighterSocketPoint(f, 'weaponTip', nextFk);
      const off = f.trailHead * 4;
      f.trailBuf[off] = gPt.x;
      f.trailBuf[off + 1] = gPt.y;
      f.trailBuf[off + 2] = tPt.x;
      f.trailBuf[off + 3] = tPt.y;
      f.trailHead = (f.trailHead + 1) % TRAIL_SAMPLES;
      if (f.trailCount < TRAIL_SAMPLES) f.trailCount++;
    } else if (!f.choreo || !f.choreo.weaponTrail || isTrailWindupOrRest) {
      f.trailCount = 0;
      f.trailFrameKey = null;
    }
  }

  function computeFighterLungeOffsetX(f) {
    if (!f.choreo || !f.choreoDuration || f.choreoDuration <= 0) return 0;
    const rawU = Math.min(1, f.choreoElapsed / f.choreoDuration);
    const u = (f.hitstopRemaining > 0 && f.pendingHitstopSec <= 0 && f.choreo.phase === 'hit_attack' && rawU < 0.05) ? Math.max(0.28, rawU) : rawU;
    if (f.choreo.isCaster || (f.choreo.lungePx || 0) <= 0) {
      return (f.choreo.lungePx || 0) * Math.sin(Math.min(1, u * 1.35) * Math.PI) * f.facingSign;
    }
    if (f.choreo.dynamicLunge && typeof StandeeRigMath !== 'undefined' && StandeeRigMath.computeDynamicLungeOffset) {
      const isProj = !!f.choreo.projectile;
      const isWhiff = f.choreo.clipMode === 'whiff_3clip';
      const sp0 = spaceRects[1] || spaceRects[0];
      const sp1 = spaceRects[2] || spaceRects[1];
      const liveSpaceW = (sp0 && sp1 && Math.abs(sp1.cx - sp0.cx) > 30)
        ? Math.abs(sp1.cx - sp0.cx)
        : (sp0 && sp0.width > 30 ? sp0.width : 145);
      const spec = (typeof getStandeeSpec === 'function') ? getStandeeSpec(f.charKey) : null;
      const opp = fighters[f.pid === 'p1' ? 'p2' : 'p1'];
      const victimHalfBodyPx = (opp && opp.active) ? (opp.width * 0.28) : 42;
      const strikeSocket = f.choreo.strikeSocket || ((typeof resolveStrikeSocketName === 'function') ? resolveStrikeSocketName(f.charKey, f.choreo.cardKey) : 'leadHand');
      const peakFrameKey = f.choreo.frameKey || 'idle';
      const socketForwardPx = StandeeRigMath.computeSocketForwardPx
        ? StandeeRigMath.computeSocketForwardPx(f.charKey, peakFrameKey, strikeSocket, f.height, spec && spec.aspectRatio)
        : null;
      let slideReach = f.choreo.slideReach || null;
      if (slideReach && slideReach.enabled) {
        const activeFk = getFighterActiveFrameKey(f);
        const realW = resolveActiveFrameSize(f, activeFk, _sizeOut).width || f.width || 148;
        slideReach = {
          ...slideReach,
          fighterWidthPx: realW,
          spaceWidthPx: liveSpaceW,
          socketForwardPx,
          victimHalfBodyPx,
        };
      }
      const dist = StandeeRigMath.computeDynamicLungeOffset(
        u,
        f.choreo.lungePx || 0,
        f.choreoTargetDistPx || 0,
        isProj,
        isWhiff,
        slideReach,
        {
          hitstopTriggerU: f.choreo.hitstopTriggerU,
          socketForwardPx,
          victimHalfBodyPx,
          spaceWidthPx: liveSpaceW,
        }
      );
      return dist * f.facingSign;
    }
    if (f.choreo.lungePx) {
      const lungeEnv = Math.sin(Math.min(1, u * 1.35) * Math.PI);
      return f.choreo.lungePx * lungeEnv * f.facingSign;
    }
    return 0;
  }

  function populateMeshVertices(f, isReflection) {
    if (!vertexBuf) return;
    const frameKey = getFighterActiveFrameKey(f);
    f.activeFrameKey = frameKey;
    const cal = (typeof StandeeAssets !== 'undefined')
      ? (StandeeAssets.getFrameCalibration
        ? StandeeAssets.getFrameCalibration(f.charKey, frameKey)
        : (StandeeAssets.getCalibration ? StandeeAssets.getCalibration(f.charKey) : null))
      : null;

    let facingScale = f.facingSign;
    let hopY = computeCurrentHopY(f);
    if (f.flipping) {
      const flipU = Math.min(1, f.flipElapsed / Math.max(0.05, f.flipDuration));
      const fs = StandeeRigMath.stepHorizontalFlip(flipU, f.flipStartSign, f.flipTargetSign, f.flipHopHeight);
      facingScale = fs.scaleX;
    }
    const spinState = computeCurrentSpinState(f);
    facingScale *= spinState.horizSpinScaleX;

    const lungeOffsetX = computeFighterLungeOffsetX(f);

    // Asymmetric Sakurai Hitstop + pre-impact heavy microTremorPx (spd 0-2)
    let shudderX = 0;
    if (!isReducedMotion()) {
      if (f.hitstopRemaining > 0 && !f.isAttackerInHitstop) {
        shudderX = Math.sin(stageClockSec * Math.PI * 2 * 38) * 5.0 * (f.hitstopDirX || 1);
      } else if (f.shudderRemaining > 0 && f.shudderHz > 0 && !f.isAttackerInHitstop) {
        const dec = Math.exp(-4 * (0.45 - Math.min(0.45, f.shudderRemaining)));
        shudderX = Math.sin(stageClockSec * Math.PI * 2 * f.shudderHz) * 4.5 * dec;
      } else if (f.choreo && f.choreo.microTremorPx > 0 && f.choreoDuration > 0 && (f.choreoElapsed / f.choreoDuration) < (f.choreo.hitstopTriggerU || 0.24)) {
        shudderX = Math.sin(stageClockSec * Math.PI * 2 * 24) * f.choreo.microTremorPx;
      }
    }

    const wholeRotRad = spinState.wholeRotRad;
    const spec = (typeof getStandeeSpec === 'function') ? getStandeeSpec(f.charKey) : null;
    const frameSpec = (typeof getStandeeFrameSpec === 'function') ? getStandeeFrameSpec(f.charKey, frameKey) : null;
    const altStats = (typeof StandeeRigMath !== 'undefined' && StandeeRigMath.computeAltitudeShadow)
      ? StandeeRigMath.computeAltitudeShadow(Math.max(0, -hopY))
      : { shadowScale: 1, shadowAlpha: 1, reflectionAlpha: 0.20 };

    _meshParams.anchorXRatio = cal ? cal.anchorXRatio : 0.5;
    _meshParams.footBottomRatio = cal ? cal.footBottomRatio : 0.98;
    const _meshSz = resolveActiveFrameSize(f, frameKey, _sizeOut);
    _meshParams.width = _meshSz.width;
    _meshParams.height = _meshSz.height;
    _meshParams.anchorX = f.x + lungeOffsetX + shudderX;
    _meshParams.groundY = f.groundY;
    _meshParams.facingScale = facingScale;
    _meshParams.spring = f.spring;
    _meshParams.hopOffsetY = isReflection ? -hopY * 0.32 : hopY;
    _meshParams.wholeRotRad = isReflection ? -wholeRotRad : wholeRotRad;
    _meshParams.torsoTorqueRad = (f.choreo && f.choreo.torsoTorqueRad) ? f.choreo.torsoTorqueRad : 0;
    _meshParams.weaponRig = (!isReflection) ? resolveActiveWeaponRig(spec, frameSpec) : null;
    if (!isReflection && spec && spec.verletZone && f.verletStrip && f.verletStrip.nodes.length >= 3) {
      const n0 = f.verletStrip.nodes[0];
      const n2 = f.verletStrip.nodes[2];
      const maxOff = spec.verletZone.maxOffsetPx || 12;
      _meshParams.verletZone = spec.verletZone;
      _meshParams.verletDeltaX = StandeeRigMath.clamp((n2.x - n0.x) * 0.55, -maxOff, maxOff);
      _meshParams.verletDeltaY = StandeeRigMath.clamp((n2.y - n0.y) * 0.35, -maxOff * 0.6, maxOff * 0.6);
    } else {
      _meshParams.verletZone = null;
      _meshParams.verletDeltaX = 0;
      _meshParams.verletDeltaY = 0;
    }

    const baseAlpha = isReflection ? altStats.reflectionAlpha : 1.0;

    let ptr = 0;
    for (let r = 0; r < VERTEX_ROWS; r++) {
      const h = r / GRID_ROWS; // 0 (feet) .. 1 (head)
      const vCoord = 1 - h;
      StandeeRigMath.evalFourKnotSpine(f.spineKnots, h, _spineOut);
      const shearPx = StandeeRigMath.stepHorizontalVelocityShear(f.vx, h);
      _meshParams.shearPx = shearPx;

      for (let c = 0; c < VERTEX_COLS; c++) {
        const uCoord = c / GRID_COLS;
        StandeeRigMath.computeDeformedMeshVertex(uCoord, h, _meshParams, _vertOut);
        let wy = _vertOut.y;
        if (isReflection) {
          wy = f.groundY + (f.groundY - wy) * 0.32;
        }
        vertexBuf[ptr++] = _vertOut.x;
        vertexBuf[ptr++] = wy;
        vertexBuf[ptr++] = uCoord;
        vertexBuf[ptr++] = vCoord;
        vertexBuf[ptr++] = h;
        vertexBuf[ptr++] = baseAlpha;
      }
    }
  }

  function populateAfterimageVertices(ai) {
    if (!vertexBuf) return;
    const cal = (typeof StandeeAssets !== 'undefined')
      ? (StandeeAssets.getFrameCalibration
        ? StandeeAssets.getFrameCalibration(ai.charKey, ai.frameKey || 'idle')
        : (StandeeAssets.getCalibration ? StandeeAssets.getCalibration(ai.charKey) : null))
      : null;

    _meshParams.anchorXRatio = cal ? cal.anchorXRatio : 0.5;
    _meshParams.footBottomRatio = cal ? cal.footBottomRatio : 0.98;
    _meshParams.width = ai.width;
    _meshParams.height = ai.height;
    _meshParams.anchorX = ai.x;
    _meshParams.groundY = ai.groundY;
    _meshParams.facingScale = ai.facingSign;
    _meshParams.spring = { scaleX: ai.scaleX, scaleY: ai.scaleY };
    _meshParams.hopOffsetY = ai.hopOffsetY || 0;
    _meshParams.wholeRotRad = ai.wholeRotRad || 0;

    let ptr = 0;
    for (let r = 0; r < VERTEX_ROWS; r++) {
      const h = r / GRID_ROWS;
      const vCoord = 1 - h;
      StandeeRigMath.evalFourKnotSpine(ai.knots, h, _spineOut);
      _meshParams.shearPx = StandeeRigMath.stepHorizontalVelocityShear(ai.vx || 0, h);
      for (let c = 0; c < VERTEX_COLS; c++) {
        const uCoord = c / GRID_COLS;
        StandeeRigMath.computeDeformedMeshVertex(uCoord, h, _meshParams, _vertOut);
        vertexBuf[ptr++] = _vertOut.x;
        vertexBuf[ptr++] = _vertOut.y;
        vertexBuf[ptr++] = uCoord;
        vertexBuf[ptr++] = vCoord;
        vertexBuf[ptr++] = h;
        vertexBuf[ptr++] = ai.alpha;
      }
    }
  }

  function renderWebGL2(activeList) {
    gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (activeList.length === 0) return;

    gl.useProgram(program);
    gl.bindVertexArray(vao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(uniforms.u_resolution, viewportW, viewportH);
    gl.uniform1i(uniforms.u_tex, 0);

    // Pass 1A: Scissor-clipped Planar Ground Reflections
    if (boardBounds && boardBounds.width > 0 && boardBounds.height > 0) {
      const sx = Math.max(0, Math.floor(boardBounds.left * dpr));
      const sy = Math.max(0, Math.floor((viewportH - (boardBounds.bottom + 14)) * dpr));
      const sw = Math.max(1, Math.floor(boardBounds.width * dpr));
      const sh = Math.max(1, Math.floor((boardBounds.height + 14) * dpr));
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(sx, sy, sw, sh);

      for (const f of activeList) {
        const frameKey = getFighterActiveFrameKey(f);
        const texEntry = getOrUploadTexture(f.charKey, frameKey);
        if (!texEntry) continue;
        populateMeshVertices(f, true);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertexBuf);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texEntry.tex);
        gl.uniform3f(uniforms.u_flashColor, 1, 1, 1);
        gl.uniform1f(uniforms.u_flashAmount, 0);
        gl.uniform3f(uniforms.u_tintColor, 0, 0, 0);
        gl.uniform1f(uniforms.u_tintAmount, 0);
        gl.uniform3f(uniforms.u_rimColor, 0, 0, 0);
        gl.uniform1f(uniforms.u_rimStrength, 0);
        gl.uniform1f(uniforms.u_desaturate, 0.25);
        gl.uniform1f(uniforms.u_reflectFade, 1.35);
        gl.drawElements(gl.TRIANGLES, INDEX_COUNT, gl.UNSIGNED_SHORT, 0);
      }
      gl.disable(gl.SCISSOR_TEST);
    }

    // Pass 1B: Motion Afterimages
    for (const ai of afterimages) {
      const texEntry = getOrUploadTexture(ai.charKey, ai.frameKey || 'idle');
      if (!texEntry) continue;
      populateAfterimageVertices(ai);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertexBuf);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texEntry.tex);
      gl.uniform3f(uniforms.u_flashColor, 1, 1, 1);
      gl.uniform1f(uniforms.u_flashAmount, 0);
      gl.uniform3f(uniforms.u_tintColor, ai.tint[0], ai.tint[1], ai.tint[2]);
      gl.uniform1f(uniforms.u_tintAmount, 0.72);
      gl.uniform3f(uniforms.u_rimColor, ai.tint[0], ai.tint[1], ai.tint[2]);
      gl.uniform1f(uniforms.u_rimStrength, 0.65);
      gl.uniform1f(uniforms.u_desaturate, 0.5);
      gl.uniform1f(uniforms.u_reflectFade, 0);
      gl.drawElements(gl.TRIANGLES, INDEX_COUNT, gl.UNSIGNED_SHORT, 0);
    }

    // Pass 1C: Active Standees sorted by zPriority with Fresnel Rim Lighting (Silhouette Saver)
    for (const f of activeList) {
      const frameKey = getFighterActiveFrameKey(f);
      const texEntry = getOrUploadTexture(f.charKey, frameKey);
      if (!texEntry) continue;
      populateMeshVertices(f, false);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertexBuf);

      const flashAmt = f.flashRemaining > 0
        ? Math.min(1, f.flashRemaining / Math.max(0.01, f.flashDuration))
        : 0;
      const fc = f.flashColorRgb || [1, 1, 1];

      // Keep interior sprite 100% crisp (tintAmt = 0 unless desaturated by Stun).
      // Use Fresnel Rim Light (u_rimColor, u_rimStrength) around the outer silhouette edge
      // for Exceed Mode, Active Boosts, and Startup Flare!
      let tintR = 0.25, tintG = 0.35, tintB = 0.50, tintAmt = 0;
      let rimR = 0, rimG = 0, rimB = 0, rimStrength = 0;
      if (f.desaturateAmount > 0) {
        tintAmt = 0.22;
      } else if (f.exceeded || f.activeBoostCount > 0 || f.auraFlare > 0.05) {
        const isKen = f.charKey === 'ken';
        const isCammy = f.charKey === 'cammy';
        const isZangief = f.charKey === 'zangief';
        const isAx = f.charKey === 'axbattler';
        const isTyris = f.charKey === 'tyris';
        const isGilius = f.charKey === 'gilius';
        const isDeathAdder = f.charKey === 'deathadder';
        const breathFreq = isCammy || isTyris ? 2.40 : (isKen || isAx ? 2.10 : (isZangief || isDeathAdder ? 1.75 : 1.55));
        const pulse = 0.5 + 0.5 * Math.sin(stageClockSec * Math.PI * 2 * breathFreq + (f.pid === 'p2' ? 1.4 : 0));
        const boostStack = Math.min(0.35, (f.activeBoostCount || 0) * 0.16);
        const flareBoost = (f.auraFlare || 0) * 0.55;

        if (isCammy) {
          // Cammy: Delta Red Emerald-and-Cyan high-velocity Fresnel rim light
          rimR = 0.08 + 0.12 * pulse;
          rimG = 0.86 + 0.14 * pulse;
          rimB = 0.60 + 0.28 * pulse;
        } else if (isZangief) {
          // Zangief: Red Cyclone Crimson-and-Gold Super-Armor Fresnel rim light
          rimR = 1.0;
          rimG = 0.20 + 0.34 * pulse;
          rimB = 0.10;
        } else if (isAx) {
          // Ax Battler: Molten Volcanic Earth Amber-Orange Fresnel rim light
          rimR = 1.0;
          rimG = 0.44 + 0.28 * pulse;
          rimB = 0.08;
        } else if (isTyris) {
          // Tyris Flare: Blazing 9-Potion Fire Dragon Scarlet-Gold Fresnel rim light
          rimR = 1.0;
          rimG = 0.24 + 0.40 * pulse;
          rimB = 0.14;
        } else if (isGilius) {
          // Gilius Thunderhead: Dwarven Storm-Thunder Electric Cyan-White Fresnel rim light
          rimR = 0.30 + 0.48 * pulse;
          rimG = 0.82 + 0.16 * pulse;
          rimB = 1.0;
        } else if (isDeathAdder) {
          // Death Adder: Tyrannical Stolen Golden Axe Molten-Gold & Dark Crimson Fresnel rim light
          rimR = 1.0;
          rimG = 0.22 + 0.60 * pulse;
          rimB = 0.10;
        } else if (isKen) {
          // Ken: Crimson-and-Gold fiery Fresnel rim light
          rimR = 1.0;
          rimG = 0.46 + 0.22 * pulse;
          rimB = 0.12;
        } else {
          // Ryu: Focused White-and-Cobalt Denjin electric Fresnel rim light
          rimR = 0.32 + 0.45 * pulse;
          rimG = 0.78 + 0.18 * pulse;
          rimB = 1.0;
        }
        const baseRim = f.exceeded ? (0.72 + 0.24 * pulse) : (f.activeBoostCount > 0 ? 0.44 : 0.18);
        rimStrength = Math.min(1.45, baseRim + boostStack + flareBoost);
      }

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texEntry.tex);
      gl.uniform3f(uniforms.u_flashColor, fc[0], fc[1], fc[2]);
      gl.uniform1f(uniforms.u_flashAmount, flashAmt);
      gl.uniform3f(uniforms.u_tintColor, tintR, tintG, tintB);
      gl.uniform1f(uniforms.u_tintAmount, tintAmt);
      gl.uniform3f(uniforms.u_rimColor, rimR, rimG, rimB);
      gl.uniform1f(uniforms.u_rimStrength, rimStrength);
      gl.uniform1f(uniforms.u_desaturate, f.desaturateAmount || 0);
      gl.uniform1f(uniforms.u_reflectFade, 0);
      gl.drawElements(gl.TRIANGLES, INDEX_COUNT, gl.UNSIGNED_SHORT, 0);
    }

    gl.bindVertexArray(null);
  }

  function renderCanvas2DFallback(activeList) {
    if (!fallback2dCtx) return;
    const c = fallback2dCtx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, viewportW, viewportH);

    // Draw decaying afterimages in fallback mode too
    for (const ai of afterimages) {
      const surface = (typeof StandeeAssets !== 'undefined')
        ? (StandeeAssets.getFrameSurface
          ? StandeeAssets.getFrameSurface(ai.charKey, ai.frameKey || 'idle')
          : (StandeeAssets.getSurface ? StandeeAssets.getSurface(ai.charKey) : null))
        : null;
      if (!surface) continue;
      const cal = (typeof StandeeAssets !== 'undefined')
        ? (StandeeAssets.getFrameCalibration
          ? StandeeAssets.getFrameCalibration(ai.charKey, ai.frameKey || 'idle')
          : (StandeeAssets.getCalibration ? StandeeAssets.getCalibration(ai.charKey) : null))
        : null;
      const ax = cal ? cal.anchorXRatio : 0.5;
      const fb = cal ? cal.footBottomRatio : 0.98;
      c.save();
      c.globalAlpha = Math.max(0, Math.min(0.45, ai.alpha));
      c.translate(ai.x, ai.groundY + (ai.hopOffsetY || 0));
      if (ai.wholeRotRad) {
        c.translate(0, -ai.height * 0.38);
        c.rotate(ai.wholeRotRad);
        c.translate(0, ai.height * 0.38);
      }
      c.scale(ai.facingSign * ai.scaleX, ai.scaleY);
      c.drawImage(surface, -ai.width * ax, -ai.height * fb, ai.width, ai.height);
      c.restore();
    }

    for (const f of activeList) {
      const frameKey = getFighterActiveFrameKey(f);
      f.activeFrameKey = frameKey;
      const surface = (typeof StandeeAssets !== 'undefined')
        ? (StandeeAssets.getFrameSurface
          ? StandeeAssets.getFrameSurface(f.charKey, frameKey)
          : (StandeeAssets.getSurface ? StandeeAssets.getSurface(f.charKey) : null))
        : null;
      if (!surface) continue;
      const hopY = computeCurrentHopY(f);
      const lungeX = computeFighterLungeOffsetX(f);
      const spinState = computeCurrentSpinState(f);
      let facingScale = f.facingSign;
      if (f.flipping) {
        const flipU = Math.min(1, f.flipElapsed / Math.max(0.05, f.flipDuration));
        facingScale = StandeeRigMath.stepHorizontalFlip(flipU, f.flipStartSign, f.flipTargetSign, f.flipHopHeight).scaleX;
      }
      facingScale *= spinState.horizSpinScaleX;
      const cal = (typeof StandeeAssets !== 'undefined')
        ? (StandeeAssets.getFrameCalibration
          ? StandeeAssets.getFrameCalibration(f.charKey, frameKey)
          : (StandeeAssets.getCalibration ? StandeeAssets.getCalibration(f.charKey) : null))
        : null;
      const ax = cal ? cal.anchorXRatio : 0.5;
      const fb = cal ? cal.footBottomRatio : 0.98;
      const fsz = resolveActiveFrameSize(f, frameKey, _sizeOut);
      c.save();
      c.translate(f.x + lungeX, f.groundY + hopY);
      if (spinState.wholeRotRad) {
        c.translate(0, -fsz.height * 0.38);
        c.rotate(spinState.wholeRotRad);
        c.translate(0, fsz.height * 0.38);
      }
      c.scale(facingScale * f.spring.scaleX, f.spring.scaleY);
      c.drawImage(surface, -fsz.width * ax, -fsz.height * fb, fsz.width, fsz.height);
      c.restore();
    }
  }

  // Helper to draw jagged Denjin lightning arc between two points (x0,y0) -> (x1,y1)
  function drawLightningArc(c, x0, y0, x1, y1, segments, jitterPx, seed) {
    c.beginPath();
    c.moveTo(x0, y0);
    for (let s = 1; s < segments; s++) {
      const t = s / segments;
      const bx = x0 + (x1 - x0) * t;
      const by = y0 + (y1 - y0) * t;
      const n1 = Math.sin(seed * 13.7 + s * 7.3) * jitterPx;
      const n2 = Math.cos(seed * 19.1 + s * 5.9) * jitterPx;
      c.lineTo(bx + n1, by + n2);
    }
    c.lineTo(x1, y1);
    c.stroke();
  }

  // Shared 1989 Golden Axe Arcade hovering blue Magic Pots above the caster's head during Ultra startup
  function drawGoldenAxeMagicPots(c, v, t) {
    const count = v.magicPotCount || 0;
    if (count <= 0 || t >= 0.34) return;
    const potImg = (typeof StandeeAssets !== 'undefined' && StandeeAssets.getSummonSurface)
      ? StandeeAssets.getSummonSurface('tyris_magic_potion')
      : null;
    const potH = 34;
    const potW = potH * 0.75;
    const spacing = 28;
    const totalW = (count - 1) * spacing;
    const rise = t < 0.12 ? (1 - Math.pow(1 - t / 0.12, 3)) : 1;
    const popU = t > 0.24 ? Math.min(1, (t - 0.24) / 0.10) : 0;
    const baseAlpha = t < 0.12 ? (t / 0.12) : (popU > 0 ? Math.max(0, 1 - popU) : 1);
    const baseY = (v.groundY - v.height * 1.15) + (1 - rise) * 26;

    c.save();
    for (let p = 0; p < count; p++) {
      const px = v.x - totalW * 0.5 + p * spacing;
      const bob = Math.sin(stageClockSec * 10 + p * 1.3 + v.seed) * 3.5;
      const py = baseY + bob;
      const s = 1 + popU * 0.36;
      if (potImg && baseAlpha > 0.01) {
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = baseAlpha * 0.96;
        c.drawImage(potImg, px - potW * 0.5 * s, py - potH * 0.5 * s, potW * s, potH * s);
      } else if (baseAlpha > 0.01) {
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = baseAlpha * 0.95;
        c.fillStyle = '#2563eb';
        c.strokeStyle = '#fbbf24';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(px, py, 10 * s, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      if (popU > 0) {
        const flashA = Math.sin(popU * Math.PI);
        const fGrad = c.createRadialGradient(px, py, 2, px, py, 28 + popU * 14);
        fGrad.addColorStop(0, '#ffffff');
        fGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.85)');
        fGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = flashA * 0.95;
        c.fillStyle = fGrad;
        c.beginPath();
        c.arc(px, py, 28 + popU * 14, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }

  // Thick billowy 1989 Arcade grey-white mushroom smoke / steam cloud (source-over so it reads boldly)
  function drawArcadeSmokePlume(c, cx, cy, scale, alpha, warmUnderGlow) {
    if (alpha <= 0.01 || scale <= 0.01) return;
    const puffs = [
      { ox: -36, oy: 4, r: 26 },
      { ox: 36, oy: 4, r: 26 },
      { ox: -18, oy: -12, r: 30 },
      { ox: 18, oy: -12, r: 30 },
      { ox: 0, oy: -20, r: 34 },
      { ox: 0, oy: 6, r: 28 },
    ];
    c.save();
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = alpha;
    for (let i = 0; i < puffs.length; i++) {
      const pf = puffs[i];
      const px = cx + pf.ox * scale;
      const py = cy + pf.oy * scale;
      const pr = pf.r * scale;
      const g = c.createRadialGradient(px, py - pr * 0.28, pr * 0.12, px, py, pr);
      g.addColorStop(0, '#f8fafc');
      g.addColorStop(0.58, warmUnderGlow ? '#cbd5e1' : '#e2e8f0');
      g.addColorStop(0.88, warmUnderGlow ? '#78716c' : '#94a3b8');
      g.addColorStop(1, 'rgba(71, 85, 105, 0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(px, py, pr, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  // Translucent crimson winged dragon spirit silhouette behind Tyris (Arcade Lv3-4 Escalation when Exceeded)
  function drawCrimsonDragonSpirit(c, cx, cy, dir, scale, alpha) {
    if (alpha <= 0.01) return;
    c.save();
    c.translate(cx, cy);
    c.scale(dir * scale, scale);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = alpha;
    const g = c.createRadialGradient(0, -10, 12, 0, -10, 118);
    g.addColorStop(0, 'rgba(254, 202, 202, 0.75)');
    g.addColorStop(0.45, 'rgba(220, 38, 38, 0.55)');
    g.addColorStop(1, 'rgba(127, 29, 29, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, -10, 118, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = 'rgba(220, 38, 38, 0.42)';
    c.strokeStyle = 'rgba(254, 202, 202, 0.55)';
    c.lineWidth = 2;
    // Left & right sweeping wings
    c.beginPath();
    c.moveTo(-8, 12);
    c.quadraticCurveTo(-56, -54, -108, -42);
    c.quadraticCurveTo(-82, -16, -88, 6);
    c.quadraticCurveTo(-54, -4, -36, 20);
    c.lineTo(14, 18);
    c.quadraticCurveTo(38, -14, 72, -30);
    c.quadraticCurveTo(54, -8, 60, 8);
    c.quadraticCurveTo(32, 4, 18, 22);
    c.closePath();
    c.fill();
    c.stroke();
    // Rising horned dragon neck & roaring head
    c.beginPath();
    c.moveTo(-16, 24);
    c.quadraticCurveTo(-18, -28, 2, -58);
    c.lineTo(-10, -76);
    c.lineTo(12, -64);
    c.lineTo(38, -56);
    c.lineTo(28, -42);
    c.lineTo(40, -34);
    c.lineTo(16, -30);
    c.quadraticCurveTo(4, -6, 12, 24);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }

  function renderVfxLayer(dt, activeList, rawDt = dt) {
    if (!vfxCtx) return;
    const c = vfxCtx;
    const isFrozen = rawDt > 0 && dt === 0;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, viewportW, viewportH);

    // Spotlight backdrop dimmer behind standees during Strike Reveal / Resolution / Exceed Awakening
    dimmerAlpha += (dimmerTarget - dimmerAlpha) * Math.min(1, rawDt * 10);
    if (dimmerAlpha > 0.01 && boardBounds) {
      const grad = c.createRadialGradient(
        boardBounds.left + boardBounds.width * 0.5,
        boardBounds.top + boardBounds.height * 0.55,
        Math.min(viewportW, viewportH) * 0.14,
        boardBounds.left + boardBounds.width * 0.5,
        boardBounds.top + boardBounds.height * 0.55,
        Math.max(viewportW, viewportH) * 0.65
      );
      grad.addColorStop(0, `rgba(6, 9, 18, ${(dimmerAlpha * 0.15).toFixed(3)})`);
      grad.addColorStop(1, `rgba(4, 6, 14, ${dimmerAlpha.toFixed(3)})`);
      c.fillStyle = grad;
      c.fillRect(0, 0, viewportW, viewportH);
    }

    // Layer A: Fading Battle Scars (capped 6-slot ring buffer, beneath fighters on #standee-stage-root)
    for (let si = 0; si < MAX_BATTLE_SCARS; si++) {
      const sc = battleScars[si];
      if (!sc.active) continue;
      sc.elapsed += dt;
      if (sc.elapsed >= sc.duration) { sc.active = false; continue; }
      const st = sc.elapsed / sc.duration;
      const sa = Math.max(0, 1 - st * st);
      c.save();
      c.globalAlpha = sa * 0.58;
      const grad = c.createRadialGradient(sc.x, sc.groundY - 2, 4, sc.x, sc.groundY - 2, sc.width * 0.55);
      grad.addColorStop(0, 'rgba(15, 10, 8, 0.92)');
      grad.addColorStop(0.55, sc.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = grad;
      c.beginPath();
      c.ellipse(sc.x, sc.groundY - 2, sc.width * 0.55, 14, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // Layer B: Painted Stage Summons (e.g. Tyris Great Fire Dragon, Red Dragon Mount, Magic Potion)
    for (let si = activeSummons.length - 1; si >= 0; si--) {
      const sm = activeSummons[si];
      if (isFrozen && sm.waitForSuperfreeze) continue;
      if (!isFrozen) sm.waitForSuperfreeze = false;
      sm.elapsed += dt;
      if (sm.elapsed >= sm.duration) { activeSummons.splice(si, 1); continue; }
      const u = Math.min(1, sm.elapsed / sm.duration);
      const spec = sm.spec;
      const img = (typeof StandeeAssets !== 'undefined' && StandeeAssets.getSummonSurface)
        ? StandeeAssets.getSummonSurface(sm.summonKey)
        : null;
      const sAlpha = u < 0.14 ? (u / 0.14) : (u > 0.78 ? ((1 - u) / 0.22) : 1.0);
      const cal = spec.calibration;
      const aspect = (cal && cal.width > 0 && cal.height > 0) ? (cal.width / cal.height) : (16 / 9);
      const drawW = sm.height * (spec.widthScale || 1.5);
      const drawH = drawW / aspect;
      let sx = sm.startX;
      let sy = sm.groundY - drawH * 0.55;
      if (spec.entryCurve === 'sky_corner_head') {
        const drop = u < 0.22 ? (1 - Math.pow(1 - u / 0.22, 3)) : 1.0;
        const arenaTop = boardBounds ? (boardBounds.top + 6) : Math.max(0, sm.groundY - 360);
        const minX = boardBounds ? (boardBounds.left + drawW * 0.26) : (drawW * 0.26);
        const maxX = boardBounds ? (boardBounds.right - drawW * 0.26) : (viewportW - drawW * 0.26);
        sx = Math.max(minX, Math.min(maxX, sm.startX - sm.facingSign * drawW * 0.18));
        sy = Math.max(arenaTop + drawH * 0.38, sm.groundY - sm.height * 1.48 + drop * sm.height * 0.18);
      } else if (spec.entryCurve === 'sky_descent') {
        const drop = u < 0.24 ? (1 - Math.pow(1 - u / 0.24, 3)) : 1.0;
        const arenaTop = boardBounds ? (boardBounds.top + 8) : Math.max(0, sm.groundY - 360);
        sx = sm.startX - sm.facingSign * drawW * 0.08;
        sy = Math.max(arenaTop + drawH * 0.44, sm.groundY - sm.height * 1.56 + drop * sm.height * 0.20);
      } else if (spec.entryCurve === 'mount_rush') {
        sx = sm.startX + (sm.targetX - sm.startX) * Math.min(1, u * 1.15);
        sy = sm.groundY - drawH * 0.44 - Math.sin(u * Math.PI) * 18;
      } else if (spec.entryCurve === 'behind_caster') {
        sx = sm.startX - sm.facingSign * sm.height * 0.22;
        sy = sm.groundY - sm.height * 0.65 - Math.sin(u * Math.PI) * 14;
      }
      if (img) {
        c.save();
        c.globalAlpha = Math.max(0, sAlpha * 0.96);
        c.translate(sx, sy);
        if (spec.mirrorWithFacing && sm.facingSign < 0) c.scale(-1, 1);
        c.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
        c.restore();
      }
      // Sinuous multi-layered inferno torrent + spiral eddies + curling floor fireball splash streaming from dragon head mouth socket
      if (sm.summonKey === 'tyris_dragon_head' && u >= 0.14 && u <= 0.80) {
        const mouthUv = (spec.uvSockets && spec.uvSockets.mouth) ? spec.uvSockets.mouth : { normX: 0.74, h: 0.34 };
        const mx = sx + (mouthUv.normX - 0.5) * drawW * (spec.mirrorWithFacing ? sm.facingSign : 1);
        const my = sy + ((1 - mouthUv.h) - 0.5) * drawH;
        const tx = sm.targetX;
        const ty = sm.groundY - sm.height * 0.28;
        const reach = Math.min(1, (u - 0.14) / 0.18);
        const ex = mx + (tx - mx) * reach;
        const ey = my + (ty - my) * reach;
        const dx = ex - mx;
        const dy = ey - my;
        const dist = Math.max(40, Math.hypot(dx, dy));
        const ang = Math.atan2(dy, dx);
        const grow = Math.min(1, (u - 0.14) / 0.22);
        const beamAlpha = Math.sin(((u - 0.14) / 0.66) * Math.PI);

        c.save();
        c.globalCompositeOperation = 'lighter';
        c.translate(mx, my);
        c.rotate(ang);
        c.globalAlpha = Math.max(0, beamAlpha * 0.94);

        const bGrad = c.createLinearGradient(0, 0, dist, 0);
        bGrad.addColorStop(0, '#ffffff');
        bGrad.addColorStop(0.18, '#fde047');
        bGrad.addColorStop(0.54, 'rgba(249, 115, 22, 0.92)');
        bGrad.addColorStop(0.88, 'rgba(220, 38, 38, 0.72)');
        bGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
        c.fillStyle = bGrad;
        c.beginPath();
        c.moveTo(0, -10);
        c.bezierCurveTo(dist * 0.30, -24 - Math.sin(stageClockSec * 20) * 8, dist * 0.68, -60 * grow, dist, -46 * grow);
        c.quadraticCurveTo(dist + 42 * grow, 0, dist, 46 * grow);
        c.bezierCurveTo(dist * 0.68, 60 * grow, dist * 0.30, 24 + Math.cos(stageClockSec * 20) * 8, 0, 10);
        c.closePath();
        c.fill();

        const coreGrad = c.createLinearGradient(0, 0, dist * 0.92, 0);
        coreGrad.addColorStop(0, '#ffffff');
        coreGrad.addColorStop(0.45, '#fef08a');
        coreGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
        c.fillStyle = coreGrad;
        c.beginPath();
        c.moveTo(0, -5);
        c.quadraticCurveTo(dist * 0.45, -18 * grow, dist * 0.94, -12 * grow);
        c.quadraticCurveTo(dist * 1.02, 0, dist * 0.94, 12 * grow);
        c.quadraticCurveTo(dist * 0.45, 18 * grow, 0, 5);
        c.closePath();
        c.fill();

        for (let w = 0; w < 5; w++) {
          const frac = ((w / 5) + (u * 0.95)) % 1;
          const wx = frac * dist;
          const wr = (14 + frac * 38) * grow;
          const eGrad = c.createRadialGradient(wx, 0, 2, wx, 0, wr);
          eGrad.addColorStop(0, 'rgba(255, 251, 235, 0.78)');
          eGrad.addColorStop(0.45, 'rgba(253, 224, 71, 0.58)');
          eGrad.addColorStop(0.80, 'rgba(239, 68, 68, 0.32)');
          eGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
          c.fillStyle = eGrad;
          c.beginPath();
          c.arc(wx, Math.sin(w * 2.3 + stageClockSec * 18) * 10, wr, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();

        // Huge curling upward Arcade Lv6 fireball splash + fiery floor sea + rising embers
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = Math.max(0, beamAlpha * 0.90);
        const dir = sm.facingSign;
        const blastR = 68 + grow * 96;
        const curlingLobes = [
          { ox: 0, oy: 6, r: blastR },
          { ox: dir * 48, oy: -24, r: blastR * 0.78 },
          { ox: dir * 72, oy: -76, r: blastR * 0.62 },
          { ox: dir * 32, oy: -102, r: blastR * 0.52 },
          { ox: -dir * 38, oy: -18, r: blastR * 0.64 },
        ];
        for (const lb of curlingLobes) {
          const expGrad = c.createRadialGradient(tx + lb.ox, ty + lb.oy, 4, tx + lb.ox, ty + lb.oy, lb.r);
          expGrad.addColorStop(0, '#fffbeb');
          expGrad.addColorStop(0.30, '#fde047');
          expGrad.addColorStop(0.66, 'rgba(249, 115, 22, 0.72)');
          expGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
          c.fillStyle = expGrad;
          c.beginPath();
          c.arc(tx + lb.ox, ty + lb.oy, lb.r, 0, Math.PI * 2);
          c.fill();
        }
        // Scorching ground inferno sea
        const seaGrad = c.createRadialGradient(tx + dir * 24, sm.groundY - 4, 8, tx + dir * 24, sm.groundY - 4, 175 * grow);
        seaGrad.addColorStop(0, '#fde047');
        seaGrad.addColorStop(0.45, 'rgba(255, 77, 46, 0.76)');
        seaGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
        c.fillStyle = seaGrad;
        c.beginPath();
        c.ellipse(tx + dir * 24, sm.groundY - 4, 175 * grow, 28, 0, 0, Math.PI * 2);
        c.fill();
        // Rising dragon embers
        for (let em = 0; em < 16; em++) {
          const ex = tx + Math.cos(em * 2.1 + sm.startX) * (30 + u * 145);
          const ey = sm.groundY - 12 - ((u * 210 + em * 21) % 215);
          c.fillStyle = em % 3 === 0 ? '#ffffff' : (em % 2 === 0 ? '#fde047' : '#ff4d2e');
          c.beginPath();
          c.arc(ex, ey, Math.max(1.8, 4.6 * beamAlpha), 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }
    }

    // Layer C: Sustained Boost Archetype Tells, EX Twin-Ghosts, Critical Ring, Hover Glint, Smear Bridge & Zero-GC Sword Ribbon Trail
    for (const f of activeList) {
      if (!f.active) continue;
      const vp = (typeof getStandeeVisualProfile === 'function') ? getStandeeVisualProfile(f.charKey) : { primary: '#e2e8f0', secondary: '#ffffff' };
      // Subtle sustained Boost tells
      for (let bi = 0; bi < f.boostArchetypes.length; bi++) {
        const arch = f.boostArchetypes[bi];
        c.save();
        c.globalCompositeOperation = 'lighter';
        if (arch === 'ward') {
          const ang = stageClockSec * 1.6 + bi;
          const wx = f.x + Math.cos(ang) * f.width * 0.42;
          const wy = f.groundY - f.height * 0.56 + Math.sin(ang * 2) * 5;
          c.strokeStyle = '#fb923c';
          c.lineWidth = 2;
          c.globalAlpha = 0.55;
          c.beginPath();
          c.moveTo(wx, wy - 7); c.lineTo(wx + 6, wy); c.lineTo(wx, wy + 7); c.lineTo(wx - 6, wy); c.closePath();
          c.stroke();
        } else if (arch === 'potion') {
          const ph = (stageClockSec * 0.9 + bi * 0.35) % 1;
          c.fillStyle = '#38bdf8';
          c.globalAlpha = Math.sin(ph * Math.PI) * 0.6;
          c.beginPath();
          c.arc(f.x - f.facingSign * 14, f.groundY - f.height * (0.28 + ph * 0.56), 4, 0, Math.PI * 2);
          c.fill();
        } else if (arch === 'weapon') {
          const wp = getFighterSocketPoint(f, 'weaponTip');
          c.fillStyle = '#fde047';
          c.globalAlpha = 0.35 + 0.25 * Math.sin(stageClockSec * 6.0);
          c.beginPath();
          c.arc(wp.x, wp.y, 6, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }
      // Player-side hover socket glint & Critical ring pulse
      if (!inStrikePlayback && f.hoverShift.glintTimer > 0 && f.hoverShift.socket) {
        const sp = getFighterSocketPoint(f, f.hoverShift.socket);
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = vp.secondary || '#ffffff';
        c.globalAlpha = Math.min(0.65, f.hoverShift.glintTimer);
        c.lineWidth = 2;
        c.beginPath(); c.arc(sp.x, sp.y, 8, 0, Math.PI * 2); c.stroke();
        c.restore();
      }
      if (f.critRingTimer > 0) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = '#fde047';
        c.lineWidth = 2.5;
        c.globalAlpha = Math.min(0.85, f.critRingTimer * 2.5);
        c.beginPath(); c.ellipse(f.x, f.groundY - 4, 48, 12, 0, 0, Math.PI * 2); c.stroke();
        c.restore();
      }
      if (f.exGhostTimer > 0 && !isReducedMotion()) {
        const off = 18 * Math.sin((f.exGhostTimer / 0.34) * Math.PI);
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = vp.primary;
        c.lineWidth = 2;
        c.globalAlpha = Math.min(0.65, f.exGhostTimer * 2);
        c.beginPath(); c.ellipse(f.x - off, f.groundY - f.height * 0.5, f.width * 0.34, f.height * 0.44, 0, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.ellipse(f.x + off, f.groundY - f.height * 0.5, f.width * 0.34, f.height * 0.44, 0, 0, Math.PI * 2); c.stroke();
        c.restore();
      }
      // 24ms directional smear bridge on crisp frame cuts
      if (f.smearTimer > 0 && !isReducedMotion()) {
        const smA = f.smearTimer / f.smearDuration;
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = vp.secondary || '#ffffff';
        c.lineWidth = 10 * smA;
        c.globalAlpha = 0.55 * smA;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(f.smearFromX, f.smearFromY);
        c.lineTo(f.smearToX, f.smearToY);
        c.stroke();
        c.restore();
      }
      // Startup keyword tells: Ignore Armor piercing diamond & Ignore Guard crimson crescent
      if (f.choreo && f.choreo.phase === 'hit_attack' && (f.choreo.keywordIgnoreArmor || f.choreo.keywordIgnoreGuard) && f.choreoDuration > 0 && (f.choreoElapsed / f.choreoDuration) < 0.35) {
        const kwSock = (typeof resolveStrikeSocketName === 'function')
          ? resolveStrikeSocketName(f.charKey, f.choreo && f.choreo.cardKey)
          : ((f.charKey === 'tyris' || f.charKey === 'axbattler' || f.charKey === 'gilius') ? 'weaponTip' : 'leadHand');
        const kt = getFighterSocketPoint(f, kwSock);
        c.save();
        c.globalCompositeOperation = 'lighter';
        if (f.choreo.keywordIgnoreArmor) {
          c.fillStyle = '#f97316';
          c.globalAlpha = 0.85;
          c.beginPath();
          c.moveTo(kt.x, kt.y - 12); c.lineTo(kt.x + 9, kt.y); c.lineTo(kt.x, kt.y + 12); c.lineTo(kt.x - 9, kt.y);
          c.closePath(); c.fill();
        }
        if (f.choreo.keywordIgnoreGuard) {
          c.strokeStyle = '#dc2626';
          c.lineWidth = 3.5;
          c.globalAlpha = 0.85;
          c.beginPath();
          c.arc(kt.x, kt.y, 18, -Math.PI * 0.5, Math.PI * 0.5);
          c.stroke();
        }
        c.restore();
      }
      // Zero-GC socket-driven weapon ribbon trail (TRAIL_SAMPLES = 8) with min perpendicular blade sheen
      if (f.trailBuf && f.trailCount >= 2) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        for (let ti = 0; ti < f.trailCount - 1; ti++) {
          const i0 = ((f.trailHead - f.trailCount + ti + TRAIL_SAMPLES * 2) % TRAIL_SAMPLES) * 4;
          const i1 = ((f.trailHead - f.trailCount + ti + 1 + TRAIL_SAMPLES * 2) % TRAIL_SAMPLES) * 4;
          const prog = (ti + 1) / f.trailCount;
          const gx0 = f.trailBuf[i0], gy0 = f.trailBuf[i0 + 1], tx0 = f.trailBuf[i0 + 2], ty0 = f.trailBuf[i0 + 3];
          const gx1 = f.trailBuf[i1], gy1 = f.trailBuf[i1 + 1], tx1 = f.trailBuf[i1 + 2], ty1 = f.trailBuf[i1 + 3];
          if (Math.hypot(tx1 - tx0, ty1 - ty0) > 130 || Math.hypot(gx1 - gx0, gy1 - gy0) > 130) continue;
          const bdx = tx1 - gx1, bdy = ty1 - gy1;
          const bLen = Math.hypot(bdx, bdy) || 1;
          const nx = -bdy / bLen, ny = bdx / bLen;
          const halfW = 4.5 + prog * 9.5;
          c.fillStyle = prog > 0.65 ? (vp.secondary || '#ffffff') : (vp.primary || '#f97316');
          c.globalAlpha = prog * 0.80;
          c.beginPath();
          c.moveTo(gx0 - nx * halfW * 0.35, gy0 - ny * halfW * 0.35);
          c.lineTo(tx0 - nx * halfW, ty0 - ny * halfW);
          c.lineTo(tx1 + nx * halfW, ty1 + ny * halfW);
          c.lineTo(gx1 + nx * halfW * 0.35, gy1 + ny * halfW * 0.35);
          c.closePath();
          c.fill();
          c.strokeStyle = '#ffffff';
          c.lineWidth = Math.max(1.2, prog * 3.2);
          c.globalAlpha = prog * 0.90;
          c.beginPath();
          c.moveTo(tx0, ty0);
          c.lineTo(tx1, ty1);
          c.stroke();
        }
        const latest = ((f.trailHead - 1 + TRAIL_SAMPLES) % TRAIL_SAMPLES) * 4;
        const ltx = f.trailBuf[latest + 2], lty = f.trailBuf[latest + 3];
        c.fillStyle = '#fffbeb';
        c.globalAlpha = 0.92;
        for (let sp = 0; sp < 4; sp++) {
          const ang = (stageClockSec * 16 + sp * 1.57);
          c.beginPath();
          c.arc(ltx + Math.cos(ang) * 12, lty + Math.sin(ang) * 9, 2.8, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }
    }

    // 1.55s Exceed Mode Activation Sequence: 9-Space Outward Grid Shockwave + Battle Cry Flare
    if (exceedSequence) {
      exceedSequence.elapsed += dt;
      const et = Math.min(1, exceedSequence.elapsed / Math.max(0.2, exceedSequence.duration));
      const isKen = exceedSequence.charKey === 'ken';
      const isCammy = exceedSequence.charKey === 'cammy';
      const isZangief = exceedSequence.charKey === 'zangief';
      const isAx = exceedSequence.charKey === 'axbattler';
      const isTyris = exceedSequence.charKey === 'tyris';
      const isGilius = exceedSequence.charKey === 'gilius';
      const isDeathAdder = exceedSequence.charKey === 'deathadder';
      const waveColor = isCammy
        ? '#10b981'
        : (isZangief
          ? '#ef4444'
          : (isAx
            ? '#f97316'
            : (isTyris
              ? '#ff4d2e'
              : (isGilius
                ? '#38bdf8'
                : (isDeathAdder ? '#dc2626' : (isKen ? '#ff5f38' : '#38bdf8'))))));
      const coreColor = isCammy
        ? '#a7f3d0'
        : (isZangief || isKen || isAx || isTyris || isDeathAdder ? '#fde047' : '#e0f2fe');
      const fAct = fighters[exceedSequence.pid];
      const cx = (fAct && fAct.active) ? fAct.x : exceedSequence.x;
      const gy = (fAct && fAct.active) ? fAct.groundY : exceedSequence.groundY;
      const fh = (fAct && fAct.active) ? fAct.height : exceedSequence.height;

      c.save();
      c.globalCompositeOperation = 'lighter';

      // Outward shockwave rippling across the 9-space track
      const waveFrontSpaces = et * 10.5;
      for (let sp = 0; sp < 9; sp++) {
        const sr = spaceRects[sp];
        if (!sr) continue;
        const distSp = Math.abs(sp - (exceedSequence.space || 0));
        const waveDelta = waveFrontSpaces - distSp;
        if (waveDelta > 0 && waveDelta < 3.2) {
          const cellAlpha = Math.sin((waveDelta / 3.2) * Math.PI) * (1 - et * 0.45);
          c.strokeStyle = waveColor;
          c.lineWidth = 3;
          c.globalAlpha = Math.max(0, cellAlpha * 0.75);
          c.strokeRect(sr.left + 2, sr.top + 2, sr.width - 4, sr.height - 4);
        }
      }

      // Expanding radial ground shockwave rings
      for (let rIdx = 0; rIdx < 2; rIdx++) {
        const rt = Math.max(0, Math.min(1, (et - rIdx * 0.12) / 0.75));
        if (rt > 0 && rt < 1) {
          c.strokeStyle = rIdx === 0 ? coreColor : waveColor;
          c.lineWidth = (1 - rt) * 6;
          c.globalAlpha = (1 - rt) * 0.85;
          c.beginPath();
          c.ellipse(cx, gy - 4, 24 + rt * 260, 8 + rt * 44, 0, 0, Math.PI * 2);
          c.stroke();
        }
      }

      // Vertical Awakening Pillar (subtle silhouette framing so fighter stays crisp) & Auto-Sized Battle Cry Callout
      const pillarAlpha = et < 0.15 ? (et / 0.15) : (1 - (et - 0.15) / 0.85);
      if (pillarAlpha > 0.02) {
        const pGrad = c.createLinearGradient(cx, gy, cx, gy - fh * 1.38);
        pGrad.addColorStop(
          0,
          isCammy
            ? 'rgba(16, 185, 129, 0.30)'
            : (isZangief || isDeathAdder
              ? 'rgba(220, 38, 38, 0.34)'
              : (isAx || isTyris || isKen ? 'rgba(255, 95, 42, 0.32)' : 'rgba(56, 189, 248, 0.30)'))
        );
        pGrad.addColorStop(
          0.55,
          isCammy
            ? 'rgba(167, 243, 208, 0.14)'
            : (isZangief || isKen || isAx || isTyris || isDeathAdder
              ? 'rgba(253, 224, 71, 0.15)'
              : 'rgba(224, 242, 254, 0.14)')
        );
        pGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        c.globalAlpha = Math.max(0, pillarAlpha * 0.85);
        c.fillStyle = pGrad;
        c.beginPath();
        c.ellipse(cx, gy - fh * 0.56, exceedSequence.width * (0.52 + 0.10 * Math.sin(et * 18)), fh * 0.70, 0, 0, Math.PI * 2);
        c.fill();

        // Arcade Battle Cry Text above fighter — dynamically sized to text width, crisp & viewport clamped
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = Math.min(1, pillarAlpha * 1.65);
        c.font = '900 15.5px "Cinzel", "Georgia", serif';
        const wCry = c.measureText(exceedSequence.battleCry || '').width;
        c.font = '800 9.5px system-ui, sans-serif';
        const wSub = c.measureText(exceedSequence.subCry || '').width;
        const plateW = Math.max(248, Math.ceil(Math.max(wCry, wSub)) + 32);
        const halfW = plateW * 0.5;
        const bannerCx = Math.max(halfW + 12, Math.min(viewportW - halfW - 12, cx));
        const bannerY = Math.max(44, gy - fh - 30 - et * 8);

        c.fillStyle = 'rgba(6, 10, 22, 0.92)';
        c.strokeStyle = waveColor;
        c.lineWidth = 1.6;
        c.beginPath();
        c.roundRect(bannerCx - halfW, bannerY - 22, plateW, 36, 6);
        c.fill();
        c.stroke();

        c.font = '900 15.5px "Cinzel", "Georgia", serif';
        c.textAlign = 'center';
        c.fillStyle = coreColor;
        c.shadowColor = waveColor;
        c.shadowBlur = 10;
        c.fillText(exceedSequence.battleCry, bannerCx, bannerY - 5);
        c.shadowBlur = 0;
        c.font = '800 9.5px system-ui, sans-serif';
        c.fillStyle = '#e2e8f0';
        c.fillText(exceedSequence.subCry, bannerCx, bannerY + 9);
      }
      c.restore();

      if (et >= 1) {
        exceedSequence = null;
        if (!inStrikePlayback) dimmerTarget = 0;
      }
    }

    // Persistent Character-Specific Exceed Aura + Dynamic Action Scaling + Boost/Overdrive Synergy + Passives
    for (const f of activeList) {
      const hasExceed = !!f.exceeded;
      const boostCount = f.activeBoostCount || 0;
      const flare = f.auraFlare || 0;
      const isCammy = f.charKey === 'cammy';
      const isZangief = f.charKey === 'zangief';
      const isKen = f.charKey === 'ken';
      const isAx = f.charKey === 'axbattler';
      const isTyris = f.charKey === 'tyris';
      const isGilius = f.charKey === 'gilius';
      const isDeathAdder = f.charKey === 'deathadder';
      const hasIronWallChains = (f.ironWallChainsTimer || 0) > 0;
      const hasCammyCrossUpFlash = (f.cammyCrossUpFlashTimer || 0) > 0;
      // Cammy's iconic red boots also emit a subtle kinetic boot-sheen when moving or striking even before Exceed
      const cammyBootActive = isCammy && (f.moving || !!f.choreo || hasCammyCrossUpFlash);
      if (!hasExceed && boostCount === 0 && flare <= 0.05 && !cammyBootActive && !hasIronWallChains && !f.wildSwingHazard) continue;

      const hopY = computeCurrentHopY(f);
      const lungeX = computeFighterLungeOffsetX(f);
      const fx = f.x + lungeX;
      const fy = f.groundY + hopY;

      const activeFrameKey = getFighterActiveFrameKey(f);
      const cal = (typeof StandeeAssets !== 'undefined')
        ? (StandeeAssets.getFrameCalibration
          ? StandeeAssets.getFrameCalibration(f.charKey, activeFrameKey)
          : (StandeeAssets.getCalibration ? StandeeAssets.getCalibration(f.charKey) : null))
        : null;
      let facingScale = f.facingSign;
      if (f.flipping && typeof StandeeRigMath !== 'undefined') {
        const flipU = Math.min(1, f.flipElapsed / Math.max(0.05, f.flipDuration));
        const fs = StandeeRigMath.stepHorizontalFlip(flipU, f.flipStartSign, f.flipTargetSign, f.flipHopHeight);
        facingScale = fs.scaleX;
      }
      const spinState = computeCurrentSpinState(f);
      facingScale *= spinState.horizSpinScaleX;
      const wholeRotRad = spinState.wholeRotRad;
      _meshParams.anchorXRatio = cal ? cal.anchorXRatio : 0.5;
      _meshParams.footBottomRatio = cal ? cal.footBottomRatio : 0.98;
      _meshParams.width = f.width;
      _meshParams.height = f.height;
      _meshParams.anchorX = fx;
      _meshParams.groundY = f.groundY;
      _meshParams.facingScale = facingScale;
      _meshParams.spring = f.spring;
      _meshParams.hopOffsetY = hopY;
      _meshParams.wholeRotRad = wholeRotRad;

      function sampleUvSocket(uCoord, hCoord) {
        if (typeof StandeeRigMath !== 'undefined') {
          StandeeRigMath.evalFourKnotSpine(f.spineKnots, hCoord, _spineOut);
          _meshParams.shearPx = StandeeRigMath.stepHorizontalVelocityShear(f.vx, hCoord);
          StandeeRigMath.computeDeformedMeshVertex(uCoord, hCoord, _meshParams, _vertOut);
          return { x: _vertOut.x, y: _vertOut.y };
        }
        return {
          x: fx + f.facingSign * (uCoord - 0.5) * f.width,
          y: fy - hCoord * f.height,
        };
      }

      // Per-frame calibrated UV sockets (idle, sweep_windup, sweep_active, cross_strike, cross_retreat)
      const frameSpec = (typeof getStandeeFrameSpec === 'function')
        ? getStandeeFrameSpec(f.charKey, activeFrameKey)
        : null;
      const uvSockets = frameSpec && frameSpec.uvSockets ? frameSpec.uvSockets : null;

      const leadFist = uvSockets && uvSockets.leadHand
        ? sampleUvSocket(uvSockets.leadHand.normX, uvSockets.leadHand.h)
        : (isCammy
          ? sampleUvSocket(0.83, 0.72)
          : (isZangief ? sampleUvSocket(0.86, 0.49) : (isKen ? sampleUvSocket(0.74, 0.64) : sampleUvSocket(0.72, 0.62))));
      const rearFist = uvSockets && uvSockets.rearHand
        ? sampleUvSocket(uvSockets.rearHand.normX, uvSockets.rearHand.h)
        : (isCammy
          ? sampleUvSocket(0.40, 0.63)
          : (isZangief ? sampleUvSocket(0.30, 0.47) : (isKen ? sampleUvSocket(0.33, 0.58) : sampleUvSocket(0.36, 0.56))));
      const leadShoulder = uvSockets && uvSockets.chest
        ? sampleUvSocket(Math.min(0.92, uvSockets.chest.normX + 0.08), Math.min(0.92, uvSockets.chest.h + 0.12))
        : (isCammy
          ? sampleUvSocket(0.55, 0.74)
          : (isZangief ? sampleUvSocket(0.73, 0.78) : (isKen ? sampleUvSocket(0.56, 0.76) : sampleUvSocket(0.56, 0.76))));
      const rearShoulder = uvSockets && uvSockets.chest
        ? sampleUvSocket(Math.max(0.08, uvSockets.chest.normX - 0.14), Math.min(0.92, uvSockets.chest.h + 0.11))
        : (isCammy
          ? sampleUvSocket(0.42, 0.74)
          : (isZangief ? sampleUvSocket(0.31, 0.80) : (isKen ? sampleUvSocket(0.36, 0.75) : sampleUvSocket(0.36, 0.75))));
      const leadBoot = uvSockets && uvSockets.leadFoot
        ? sampleUvSocket(uvSockets.leadFoot.normX, uvSockets.leadFoot.h)
        : (isCammy
          ? sampleUvSocket(0.81, 0.14)
          : (isZangief ? sampleUvSocket(0.76, 0.12) : sampleUvSocket(0.70, 0.05)));
      const rearBoot = uvSockets && uvSockets.rearFoot
        ? sampleUvSocket(uvSockets.rearFoot.normX, uvSockets.rearFoot.h)
        : (isCammy
          ? sampleUvSocket(0.14, 0.14)
          : (isZangief ? sampleUvSocket(0.21, 0.12) : sampleUvSocket(0.28, 0.05)));
      const weaponTipPt = uvSockets && uvSockets.weaponTip
        ? sampleUvSocket(uvSockets.weaponTip.normX, uvSockets.weaponTip.h)
        : leadFist;

      // Dynamic intensity scale: base 1.0 + Startup Flare spike + Boost stack + Movement surge
      const moveBoost = f.moving ? 0.35 : 0;
      const scaleMult = 1.0 + flare * 0.75 + Math.min(0.45, boostCount * 0.18) + moveBoost;

      c.save();
      c.globalCompositeOperation = 'lighter';

      // Cammy Iconic Red Boots Kinetic Trail / Boot Socket Highlight during strikes, cross-ups, or Exceed Mode
      if (isCammy && (hasExceed || cammyBootActive || flare > 0.05)) {
        const bootPulse = 0.6 + 0.4 * Math.sin(stageClockSec * 11.5);
        const bootRadius = (hasExceed ? 15 : 11) * Math.min(1.4, scaleMult);
        for (const bootPt of [leadBoot, rearBoot]) {
          const bGrad = c.createRadialGradient(bootPt.x, bootPt.y, 1.5, bootPt.x, bootPt.y, bootRadius);
          bGrad.addColorStop(0, '#ffffff');
          bGrad.addColorStop(0.35, '#ff2a4b');
          bGrad.addColorStop(0.72, '#10b981');
          bGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
          c.fillStyle = bGrad;
          c.globalAlpha = (hasExceed ? 0.84 : 0.56) * bootPulse;
          c.beginPath();
          c.arc(bootPt.x, bootPt.y, bootRadius, 0, Math.PI * 2);
          c.fill();
        }
        // Kinetic red-boot to emerald-spiral ribbon arc connecting rearBoot -> leadBoot during motion/kicks
        if (f.moving || f.choreo) {
          c.strokeStyle = '#ff2a4b';
          c.lineWidth = 2.6;
          c.globalAlpha = hasExceed ? 0.78 : 0.52;
          c.beginPath();
          c.moveTo(rearBoot.x, rearBoot.y);
          c.quadraticCurveTo(
            (rearBoot.x + leadBoot.x) * 0.5,
            Math.min(rearBoot.y, leadBoot.y) - 18,
            leadBoot.x,
            leadBoot.y
          );
          c.stroke();
        }
      }

      // ============================================================
      // CAMMY CROSS-UP AURA — Sharp Emerald Heel Flash (+1/+2 POW · ADVANTAGE) on Iconic Red Boots
      // ============================================================
      if (isCammy && hasCammyCrossUpFlash) {
        const cfAlpha = Math.min(1, (f.cammyCrossUpFlashTimer || 0) / 0.45);
        for (const bootPt of [leadBoot, rearBoot]) {
          const starR = 24 + (1 - cfAlpha) * 14;
          // Sharp 4-point emerald diamond starburst anchored to each red boot heel
          c.fillStyle = '#10b981';
          c.globalAlpha = cfAlpha * 0.92;
          c.beginPath();
          c.moveTo(bootPt.x, bootPt.y - starR);
          c.lineTo(bootPt.x + 5, bootPt.y - 5);
          c.lineTo(bootPt.x + starR * 1.15, bootPt.y);
          c.lineTo(bootPt.x + 5, bootPt.y + 5);
          c.lineTo(bootPt.x, bootPt.y + starR * 0.75);
          c.lineTo(bootPt.x - 5, bootPt.y + 5);
          c.lineTo(bootPt.x - starR * 1.15, bootPt.y);
          c.lineTo(bootPt.x - 5, bootPt.y - 5);
          c.closePath();
          c.fill();

          // White-hot diamond core
          c.fillStyle = '#ffffff';
          c.beginPath();
          c.arc(bootPt.x, bootPt.y, 6.5 * cfAlpha, 0, Math.PI * 2);
          c.fill();
        }

        // Floating Cross-Up Passive Indicator (suppressed while Exceed Battle Cry banner is active on same fighter)
        if (!(exceedSequence && exceedSequence.pid === f.pid)) {
          c.save();
          c.globalCompositeOperation = 'source-over';
          c.globalAlpha = cfAlpha;
          const tagLabel = hasExceed ? 'CROSS-UP · +2 POW · ADV' : 'CROSS-UP · +1 POW · ADV';
          c.font = '900 10px system-ui, sans-serif';
          const tagW = Math.max(132, Math.ceil(c.measureText(tagLabel).width) + 20);
          const tagCx = Math.max(tagW * 0.5 + 8, Math.min(viewportW - tagW * 0.5 - 8, fx));
          const tagY = Math.max(32, fy - f.height - 16 - (1 - cfAlpha) * 10);
          c.fillStyle = 'rgba(4, 24, 18, 0.92)';
          c.strokeStyle = '#10b981';
          c.lineWidth = 1.6;
          c.beginPath();
          c.roundRect(tagCx - tagW * 0.5, tagY - 11, tagW, 20, 4);
          c.fill();
          c.stroke();
          c.textAlign = 'center';
          c.fillStyle = '#6ee7b7';
          c.fillText(tagLabel, tagCx, tagY + 3);
          c.restore();
        }
      }

      // ============================================================
      // ZANGIEF "IRON WALL" PRESENCE — Heavy Forged Foot Chains (Block, Focus, Double Lariat, Siberian Blizzard)
      // ============================================================
      if (isZangief && hasIronWallChains) {
        const iwAlpha = Math.min(1, (f.ironWallChainsTimer || 0) / 0.35);
        c.save();
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = iwAlpha;

        const leftAnchorX = fx - f.width * 0.44;
        const rightAnchorX = fx + f.width * 0.44;
        const floorY = f.groundY + 3;

        // Grounded crimson-steel Immovable Lock Ring beneath his boots
        c.strokeStyle = '#ef4444';
        c.lineWidth = 2.6;
        c.beginPath();
        c.ellipse(fx, floorY, f.width * 0.50, 10, 0, 0, Math.PI * 2);
        c.stroke();

        // Draw forged metallic interlocking chain links from floor anchors to both wrestling boots
        const drawChainSegment = (ax, ay, bx, by) => {
          const links = 5;
          for (let l = 0; l < links; l++) {
            const lt = (l + 0.5) / links;
            const lx = ax + (bx - ax) * lt;
            const ly = ay + (by - ay) * lt;
            const ang = Math.atan2(by - ay, bx - ax);
            c.save();
            c.translate(lx, ly);
            c.rotate(ang);
            c.strokeStyle = l % 2 === 0 ? '#cbd5e1' : '#94a3b8';
            c.lineWidth = 3.0;
            c.beginPath();
            c.ellipse(0, 0, 6.5, 3.6, 0, 0, Math.PI * 2);
            c.stroke();
            c.strokeStyle = '#1e293b';
            c.lineWidth = 1.0;
            c.stroke();
            c.restore();
          }
        };

        drawChainSegment(leftAnchorX, floorY, rearBoot.x, rearBoot.y);
        drawChainSegment(rightAnchorX, floorY, leadBoot.x, leadBoot.y);
        drawChainSegment(rearBoot.x, rearBoot.y, leadBoot.x, leadBoot.y);

        // Heavy iron ankle cuffs bolted around both red wrestling boots
        for (const bootPt of [rearBoot, leadBoot]) {
          c.fillStyle = '#334155';
          c.strokeStyle = '#e2e8f0';
          c.lineWidth = 2.0;
          c.beginPath();
          c.ellipse(bootPt.x, bootPt.y, 11, 5.5, 0, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          // Crimson bolt rivet
          c.fillStyle = '#ef4444';
          c.beginPath();
          c.arc(bootPt.x, bootPt.y, 2.4, 0, Math.PI * 2);
          c.fill();
        }

        // Iron floor anchor bolts
        for (const ax of [leftAnchorX, rightAnchorX]) {
          c.fillStyle = '#475569';
          c.strokeStyle = '#cbd5e1';
          c.lineWidth = 1.6;
          c.fillRect(ax - 5, floorY - 4, 10, 8);
          c.strokeRect(ax - 5, floorY - 4, 10, 8);
        }

        // Grounded micro-badge positioned cleanly INSIDE the stone arena above the bottom range readout bar
        const tagCx = Math.max(66, Math.min(viewportW - 66, fx));
        const maxTagBottom = boardBounds ? (boardBounds.bottom - 24) : (floorY - 4);
        const tagTop = Math.min(floorY - 16, maxTagBottom - 17);
        c.fillStyle = 'rgba(28, 10, 12, 0.94)';
        c.strokeStyle = '#ef4444';
        c.lineWidth = 1.5;
        c.beginPath();
        c.roundRect(tagCx - 56, tagTop, 112, 17, 4);
        c.fill();
        c.stroke();
        c.font = '900 9.5px system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillStyle = '#fca5a5';
        c.fillText('IRON WALL · LOCKED', tagCx, tagTop + 12);
        c.restore();
      }

      if (hasExceed) {
        if (isCammy) {
          // ============================================================
          // CAMMY EXCEED AURA — Killer Bee High-Velocity Emerald Spiral Wind Ribbons + Iconic Red Boot Kinetic Flares
          // ============================================================
          const windPulse = 0.6 + 0.4 * Math.sin(stageClockSec * 9.5);

          // 1. Emerald Vortex Ground Ring
          c.strokeStyle = '#10b981';
          c.lineWidth = 2.4 * scaleMult;
          c.globalAlpha = Math.min(1, (0.40 + 0.22 * windPulse) * scaleMult);
          c.beginPath();
          c.ellipse(fx, f.groundY + 2, f.width * 0.46 * Math.min(1.38, scaleMult), 9.5, 0, 0, Math.PI * 2);
          c.stroke();

          // 2. Helical Emerald-and-Cyan Wind Ribbons spiraling around Cammy's silhouette
          const ribbonCount = 4;
          for (let r = 0; r < ribbonCount; r++) {
            const rPhase = stageClockSec * 7.5 + r * (Math.PI * 0.5);
            c.strokeStyle = r % 2 === 0 ? '#10b981' : '#6ee7b7';
            c.lineWidth = (r % 2 === 0 ? 3.0 : 1.8) * Math.min(1.35, scaleMult);
            c.globalAlpha = 0.68;
            c.beginPath();
            for (let seg = 0; seg <= 10; seg++) {
              const st = seg / 10;
              const wx = fx + Math.sin(rPhase + st * Math.PI * 2.4) * (f.width * (0.34 + 0.08 * (1 - st)));
              const wy = fy - st * f.height * 0.94;
              if (seg === 0) c.moveTo(wx, wy);
              else c.lineTo(wx, wy);
            }
            c.stroke();
          }

          // 3. Delta Red Gauntlet Spark on Lead & Rear Fists
          for (const gPt of [leadFist, rearFist]) {
            const gR = 11 * Math.min(1.35, scaleMult);
            const gGrad = c.createRadialGradient(gPt.x, gPt.y, 1, gPt.x, gPt.y, gR);
            gGrad.addColorStop(0, '#ffffff');
            gGrad.addColorStop(0.45, '#34d399');
            gGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
            c.fillStyle = gGrad;
            c.globalAlpha = 0.75;
            c.beginPath();
            c.arc(gPt.x, gPt.y, gR, 0, Math.PI * 2);
            c.fill();
          }
        } else if (isZangief) {
          // ============================================================
          // ZANGIEF EXCEED AURA — Red Cyclone Vortex + Super-Armor Muscle Steam + Vibrating Arena Gravel
          // ============================================================
          const cyclonePulse = 0.6 + 0.4 * Math.sin(stageClockSec * 6.4);

          // 1. Seismic Red Cyclone Ground Shock Rings
          c.strokeStyle = '#ef4444';
          c.lineWidth = 3.0 * scaleMult;
          c.globalAlpha = Math.min(1, (0.44 + 0.22 * cyclonePulse) * scaleMult);
          c.beginPath();
          c.ellipse(fx, f.groundY + 2, f.width * 0.52 * Math.min(1.4, scaleMult), 11.5, 0, 0, Math.PI * 2);
          c.stroke();

          c.strokeStyle = '#fbbf24';
          c.lineWidth = 1.6;
          c.beginPath();
          c.ellipse(fx, f.groundY + 2, f.width * 0.36 * Math.min(1.4, scaleMult), 7.5, 0, 0, Math.PI * 2);
          c.stroke();

          // 2. Heavy stone chunks lifting and vibrating around Zangief's wrestling boots
          for (let pIdx = 0; pIdx < 8; pIdx++) {
            const pSeed = pIdx * 1.49;
            const cycle = (stageClockSec * 0.95 + pSeed) % 1.0;
            const px = fx + Math.cos(pSeed * 4.7) * f.width * (0.28 + (pIdx % 3) * 0.10);
            const py = f.groundY - cycle * (34 * scaleMult);
            const pr = Math.max(1.8, (3.8 - cycle * 2.4));
            c.fillStyle = pIdx % 2 === 0 ? '#fbbf24' : '#ef4444';
            c.globalAlpha = (1 - cycle) * 0.78;
            c.fillRect(px - pr * 0.5, py - pr * 0.5, pr * 1.35, pr * 1.15);
          }

          // 3. Swirling Red-and-Gold Cyclone Bands wrapping Zangief's colossal torso (scaled smoothly with facingScale)
          const zWidthScale = Math.max(0.55, Math.abs(facingScale));
          for (let band = 0; band < 4; band++) {
            const by = fy - f.height * (0.24 + band * 0.17);
            const tilt = Math.sin(stageClockSec * 7.2 + band * 1.4) * 0.16;
            c.strokeStyle = band % 2 === 0 ? '#ef4444' : '#fde047';
            c.lineWidth = (band % 2 === 0 ? 3.0 : 1.8) * Math.min(1.3, scaleMult);
            c.globalAlpha = 0.54;
            c.beginPath();
            c.ellipse(fx, by, f.width * (0.42 + band * 0.03) * zWidthScale, 9 + band * 1.2, tilt, 0, Math.PI * 2);
            c.stroke();
          }

          // 4. Ignited Gold-and-Crimson Wrestling Bracer Flares on Lead & Rear Fists
          for (const fistPt of [leadFist, rearFist]) {
            const fR = (10.5 + 3 * cyclonePulse) * Math.min(1.3, scaleMult);
            const fGrad = c.createRadialGradient(fistPt.x, fistPt.y, 1.5, fistPt.x, fistPt.y, fR);
            fGrad.addColorStop(0, '#ffffff');
            fGrad.addColorStop(0.38, '#fde047');
            fGrad.addColorStop(0.75, '#ef4444');
            fGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
            c.fillStyle = fGrad;
            c.globalAlpha = 0.62;
            c.beginPath();
            c.arc(fistPt.x, fistPt.y, fR, 0, Math.PI * 2);
            c.fill();
          }
        } else if (isAx) {
          // ============================================================
          // AX BATTLER EXCEED AURA — Volcanic Earth Magma Ring + Levitating Magma Stones + Broadsword Heat Glint
          // ============================================================
          const earthPulse = 0.6 + 0.4 * Math.sin(stageClockSec * 6.8);
          c.strokeStyle = '#f97316';
          c.lineWidth = 2.8 * scaleMult;
          c.globalAlpha = Math.min(1, (0.44 + 0.22 * earthPulse) * scaleMult);
          c.beginPath();
          c.ellipse(fx, f.groundY + 2, f.width * 0.48 * Math.min(1.38, scaleMult), 10, 0, 0, Math.PI * 2);
          c.stroke();

          // Rising molten magma pebbles & glowing amber embers
          for (let pIdx = 0; pIdx < 9; pIdx++) {
            const pSeed = pIdx * 1.43;
            const cycle = (stageClockSec * 0.92 + pSeed) % 1.0;
            const px = fx + Math.cos(pSeed * 4.5) * f.width * (0.24 + (pIdx % 3) * 0.11);
            const py = f.groundY - cycle * (f.height * 0.42 * scaleMult);
            const pr = Math.max(1.8, (4.2 - cycle * 2.4));
            c.fillStyle = pIdx % 3 === 0 ? '#fde047' : (pIdx % 2 === 0 ? '#f97316' : '#78350f');
            c.globalAlpha = (1 - cycle) * 0.85;
            c.fillRect(px - pr * 0.5, py - pr * 0.5, pr * 1.3, pr * 1.1);
          }

          // Molten broadsword tip flare & blade edge ember ribbon
          const wGrad = c.createRadialGradient(weaponTipPt.x, weaponTipPt.y, 1.5, weaponTipPt.x, weaponTipPt.y, 18 * Math.min(1.35, scaleMult));
          wGrad.addColorStop(0, '#ffffff');
          wGrad.addColorStop(0.35, '#fde047');
          wGrad.addColorStop(0.75, 'rgba(249, 115, 22, 0.72)');
          wGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
          c.fillStyle = wGrad;
          c.globalAlpha = 0.78 * earthPulse;
          c.beginPath();
          c.arc(weaponTipPt.x, weaponTipPt.y, 18 * Math.min(1.35, scaleMult), 0, Math.PI * 2);
          c.fill();
        } else if (isTyris) {
          // ============================================================
          // TYRIS FLARE EXCEED AURA — 9-Potion Fire Dragon Ribbons + Blazing Longsword Tip Flare
          // ============================================================
          const firePulse = 0.6 + 0.4 * Math.sin(stageClockSec * 9.2);
          c.strokeStyle = '#ff4d2e';
          c.lineWidth = 2.6 * scaleMult;
          c.globalAlpha = Math.min(1, (0.46 + 0.24 * firePulse) * scaleMult);
          c.beginPath();
          c.ellipse(fx, f.groundY + 2, f.width * 0.45 * Math.min(1.36, scaleMult), 9.5, 0, 0, Math.PI * 2);
          c.stroke();

          // Helical Scarlet-Gold Dragon Flame Ribbons rising around Tyris
          for (let r = 0; r < 4; r++) {
            const rPhase = stageClockSec * 7.8 + r * (Math.PI * 0.5);
            c.strokeStyle = r % 2 === 0 ? '#ff4d2e' : '#fde047';
            c.lineWidth = (r % 2 === 0 ? 3.2 : 2.0) * Math.min(1.35, scaleMult);
            c.globalAlpha = 0.72;
            c.beginPath();
            for (let seg = 0; seg <= 10; seg++) {
              const st = seg / 10;
              const wx = fx + Math.sin(rPhase + st * Math.PI * 2.5) * (f.width * (0.34 + 0.08 * (1 - st)));
              const wy = fy - st * f.height * 0.94;
              if (seg === 0) c.moveTo(wx, wy);
              else c.lineTo(wx, wy);
            }
            c.stroke();
          }

          // Dancing fire sheen from silver longsword hilt to tip
          const sGrad = c.createLinearGradient(rearFist.x, rearFist.y, weaponTipPt.x, weaponTipPt.y);
          sGrad.addColorStop(0, 'rgba(255, 77, 46, 0.20)');
          sGrad.addColorStop(0.6, 'rgba(253, 224, 71, 0.75)');
          sGrad.addColorStop(1, '#ffffff');
          c.strokeStyle = sGrad;
          c.lineWidth = 4.2;
          c.globalAlpha = 0.72 * firePulse;
          c.beginPath();
          c.moveTo(rearFist.x, rearFist.y);
          c.lineTo(weaponTipPt.x, weaponTipPt.y);
          c.stroke();

          const tipGrad = c.createRadialGradient(weaponTipPt.x, weaponTipPt.y, 1.5, weaponTipPt.x, weaponTipPt.y, 17 * Math.min(1.35, scaleMult));
          tipGrad.addColorStop(0, '#ffffff');
          tipGrad.addColorStop(0.35, '#fde047');
          tipGrad.addColorStop(0.75, 'rgba(255, 77, 46, 0.75)');
          tipGrad.addColorStop(1, 'rgba(255, 77, 46, 0)');
          c.fillStyle = tipGrad;
          c.globalAlpha = 0.85;
          c.beginPath();
          c.arc(weaponTipPt.x, weaponTipPt.y, 17 * Math.min(1.35, scaleMult), 0, Math.PI * 2);
          c.fill();
        } else if (isGilius) {
          // ============================================================
          // GILIUS THUNDERHEAD EXCEED AURA — Crackling Dwarven Storm Lightning off Double-Headed Battle-Axe
          // ============================================================
          const stormPulse = 0.6 + 0.4 * Math.sin(stageClockSec * 8.4);
          c.strokeStyle = '#38bdf8';
          c.lineWidth = 2.8 * scaleMult;
          c.globalAlpha = Math.min(1, (0.44 + 0.24 * stormPulse) * scaleMult);
          c.beginPath();
          c.ellipse(fx, f.groundY + 2, f.width * 0.48 * Math.min(1.38, scaleMult), 10, 0, 0, Math.PI * 2);
          c.stroke();

          // Forked cyan-white lightning arcs snapping around Gilius's battle-axe head & helmet horns
          const arcBucket = Math.floor(stageClockSec * (16 + flare * 10));
          for (let a = 0; a < 3; a++) {
            const seed = arcBucket + a * 19.7;
            const srcPt = a === 0 ? weaponTipPt : (a === 1 ? leadFist : leadShoulder);
            const dstPt = a === 0 ? leadShoulder : (a === 1 ? weaponTipPt : rearShoulder);
            c.strokeStyle = '#38bdf8';
            c.lineWidth = 3.4 * Math.min(1.35, scaleMult);
            c.globalAlpha = 0.78;
            drawLightningArc(c, srcPt.x, srcPt.y, dstPt.x, dstPt.y, 5, 9 * scaleMult, seed);
            c.strokeStyle = '#ffffff';
            c.lineWidth = 1.4;
            c.globalAlpha = 0.94;
            drawLightningArc(c, srcPt.x, srcPt.y, dstPt.x, dstPt.y, 5, 9 * scaleMult, seed);
          }

          const axGrad = c.createRadialGradient(weaponTipPt.x, weaponTipPt.y, 2, weaponTipPt.x, weaponTipPt.y, 20 * Math.min(1.35, scaleMult));
          axGrad.addColorStop(0, '#ffffff');
          axGrad.addColorStop(0.4, '#e0f2fe');
          axGrad.addColorStop(0.75, 'rgba(56, 189, 248, 0.75)');
          axGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          c.fillStyle = axGrad;
          c.globalAlpha = 0.82 * stormPulse;
          c.beginPath();
          c.arc(weaponTipPt.x, weaponTipPt.y, 20 * Math.min(1.35, scaleMult), 0, Math.PI * 2);
          c.fill();
        } else if (isDeathAdder) {
          // ============================================================
          // DEATH ADDER EXCEED AURA — Tyrannical Stolen Golden Axe Dark-Crimson & Molten-Gold Chaos Aura
          // ============================================================
          const bossPulse = 0.6 + 0.4 * Math.sin(stageClockSec * 6.2);
          c.strokeStyle = '#dc2626';
          c.lineWidth = 3.4 * scaleMult;
          c.globalAlpha = Math.min(1, (0.48 + 0.24 * bossPulse) * scaleMult);
          c.beginPath();
          c.ellipse(fx, f.groundY + 2, f.width * 0.54 * Math.min(1.4, scaleMult), 12, 0, 0, Math.PI * 2);
          c.stroke();

          c.strokeStyle = '#fde047';
          c.lineWidth = 1.8;
          c.beginPath();
          c.ellipse(fx, f.groundY + 2, f.width * 0.38 * Math.min(1.4, scaleMult), 8, 0, 0, Math.PI * 2);
          c.stroke();

          // Dark-crimson & molten-gold chaos lightning arcs surging across the Golden Axe head & spiked pauldrons
          const arcBucket = Math.floor(stageClockSec * (14 + flare * 8));
          for (let a = 0; a < 3; a++) {
            const seed = arcBucket + a * 23.1;
            const srcPt = a === 0 ? weaponTipPt : (a === 1 ? leadShoulder : rearShoulder);
            const dstPt = a === 0 ? leadShoulder : (a === 1 ? weaponTipPt : leadFist);
            c.strokeStyle = a % 2 === 0 ? '#dc2626' : '#f59e0b';
            c.lineWidth = 3.6 * Math.min(1.35, scaleMult);
            c.globalAlpha = 0.78;
            drawLightningArc(c, srcPt.x, srcPt.y, dstPt.x, dstPt.y, 5, 10 * scaleMult, seed);
            c.strokeStyle = '#fde047';
            c.lineWidth = 1.5;
            c.globalAlpha = 0.94;
            drawLightningArc(c, srcPt.x, srcPt.y, dstPt.x, dstPt.y, 5, 10 * scaleMult, seed);
          }

          // Radiant Golden Axe gleaming flare
          const gaGrad = c.createRadialGradient(weaponTipPt.x, weaponTipPt.y, 2, weaponTipPt.x, weaponTipPt.y, 24 * Math.min(1.35, scaleMult));
          gaGrad.addColorStop(0, '#ffffff');
          gaGrad.addColorStop(0.32, '#fde047');
          gaGrad.addColorStop(0.70, 'rgba(220, 38, 38, 0.72)');
          gaGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
          c.fillStyle = gaGrad;
          c.globalAlpha = 0.85 * bossPulse;
          c.beginPath();
          c.arc(weaponTipPt.x, weaponTipPt.y, 24 * Math.min(1.35, scaleMult), 0, Math.PI * 2);
          c.fill();
        } else if (!isKen) {
          // ============================================================
          // RYU EXCEED AURA — Focused White-and-Cobalt Ki + Denjin Lightning + Levitating Pebbles
          // ============================================================
          const breathPulse = 0.6 + 0.4 * Math.sin(stageClockSec * Math.PI * 2 * 1.55);

          // 1. Ground Pressure Ring & Levitating Courtyard Pebbles / Dust Motes
          c.strokeStyle = '#38bdf8';
          c.lineWidth = 2.2 * scaleMult;
          c.globalAlpha = Math.min(1, (0.34 + 0.18 * breathPulse) * scaleMult);
          c.beginPath();
          c.ellipse(fx, f.groundY + 2, f.width * 0.44 * Math.min(1.35, scaleMult), 9, 0, 0, Math.PI * 2);
          c.stroke();

          c.strokeStyle = '#e0f2fe';
          c.lineWidth = 1.2;
          c.beginPath();
          c.ellipse(fx, f.groundY + 2, f.width * 0.28 * Math.min(1.35, scaleMult), 5.5, 0, 0, Math.PI * 2);
          c.stroke();

          // Tiny levitating pebbles rising off the courtyard stone around Ryu's feet
          for (let pIdx = 0; pIdx < 6; pIdx++) {
            const pSeed = pIdx * 1.37;
            const cycle = (stageClockSec * 0.85 + pSeed) % 1.0;
            const px = fx + Math.cos(pSeed * 4.2) * f.width * (0.24 + (pIdx % 3) * 0.09);
            const py = f.groundY - cycle * (28 * scaleMult);
            const pr = Math.max(1.2, (2.6 - cycle * 1.8));
            c.fillStyle = pIdx % 2 === 0 ? '#cbd5e1' : '#7dd3fc';
            c.globalAlpha = (1 - cycle) * 0.65;
            c.fillRect(px - pr * 0.5, py - pr * 0.5, pr * 1.2, pr);
          }

          // 2. Tight, Disciplined White-and-Cobalt Vertical Ki Plumes hugging shoulders & gi
          const plumeCount = 5;
          for (let i = 0; i < plumeCount; i++) {
            const frac = (i / (plumeCount - 1)) - 0.5; // -0.5 .. 0.5
            const phase = stageClockSec * 4.2 + i * 1.3;
            const baseX = fx + frac * f.width * 0.52 - (f.moving ? f.vx * 0.025 : 0);
            const baseY = fy - f.height * (0.22 + Math.abs(frac) * 0.35);
            const plumeH = f.height * (0.26 + 0.08 * Math.sin(phase)) * Math.min(1.45, scaleMult);
            const plumeW = (10 + 4 * breathPulse) * Math.min(1.35, scaleMult);

            const pGrad = c.createLinearGradient(baseX, baseY, baseX, baseY - plumeH);
            pGrad.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
            pGrad.addColorStop(0.55, 'rgba(224, 242, 254, 0.22)');
            pGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
            c.fillStyle = pGrad;
            c.globalAlpha = Math.min(0.85, 0.48 * scaleMult);
            c.beginPath();
            c.moveTo(baseX - plumeW, baseY);
            c.quadraticCurveTo(
              baseX + Math.sin(phase) * 6,
              baseY - plumeH * 0.6,
              baseX - (f.moving ? Math.sign(f.vx) * 10 : 0),
              baseY - plumeH
            );
            c.quadraticCurveTo(baseX - Math.sin(phase) * 5, baseY - plumeH * 0.5, baseX + plumeW, baseY);
            c.closePath();
            c.fill();
          }

          // 3. Sporadic Denjin Lightning Arcs snapping between Lead Fist, Rear Fist, and Shoulders
          const arcBucket = Math.floor(stageClockSec * (14 + flare * 10));
          const arcCount = (flare > 0.2 || f.choreo) ? 3 : 2;
          for (let a = 0; a < arcCount; a++) {
            const seed = arcBucket + a * 17.3;
            const srcPt = (a % 2 === 0) ? leadFist : rearFist;
            const targetPt = (a === 0) ? leadShoulder : (a === 1 ? rearShoulder : leadFist);
            // Outer cobalt glow arc
            c.strokeStyle = '#38bdf8';
            c.lineWidth = 3.2 * Math.min(1.35, scaleMult);
            c.globalAlpha = 0.72;
            drawLightningArc(c, srcPt.x, srcPt.y, targetPt.x, targetPt.y, 5, 8 * scaleMult, seed);

            // Inner white-hot Denjin core arc
            c.strokeStyle = '#ffffff';
            c.lineWidth = 1.35;
            c.globalAlpha = 0.92;
            drawLightningArc(c, srcPt.x, srcPt.y, targetPt.x, targetPt.y, 5, 8 * scaleMult, seed);
          }
        } else {
          // ============================================================
          // KEN EXCEED AURA — Wild Crimson-and-Gold Dancing Flame Plumes + Drifting Embers & Foot Cinders
          // ============================================================
          const flamePulse = 0.55 + 0.45 * Math.sin(stageClockSec * 7.8);

          // 1. Scorching Ground Ring & Trailing Foot Cinders
          c.strokeStyle = '#ff4d2e';
          c.lineWidth = 2.6 * scaleMult;
          c.globalAlpha = Math.min(1, (0.38 + 0.22 * flamePulse) * scaleMult);
          c.beginPath();
          c.ellipse(fx, f.groundY + 2, f.width * 0.48 * Math.min(1.4, scaleMult), 10.5, 0, 0, Math.PI * 2);
          c.stroke();

          // Rising crimson-and-gold flame tongues dancing off Ken's shoulders, fists, and ankles
          const flameCount = 7;
          for (let i = 0; i < flameCount; i++) {
            const frac = (i / (flameCount - 1)) - 0.5;
            const tPhase = stageClockSec * 6.8 + i * 1.7;
            const trailLag = f.moving ? (-Math.sign(f.vx || f.facingSign) * (12 + i * 3)) : 0;
            const bx = fx + frac * f.width * 0.58 + trailLag * 0.35;
            const by = fy - f.height * (0.14 + Math.abs(frac) * 0.42);
            const fh = f.height * (0.32 + 0.12 * Math.sin(tPhase)) * Math.min(1.5, scaleMult);
            const fw = (13 + 5 * Math.cos(tPhase * 0.7)) * Math.min(1.4, scaleMult);

            const fGrad = c.createLinearGradient(bx, by, bx + trailLag, by - fh);
            fGrad.addColorStop(0, 'rgba(255, 77, 46, 0.46)');
            fGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.32)');
            fGrad.addColorStop(1, 'rgba(255, 77, 46, 0)');
            c.fillStyle = fGrad;
            c.globalAlpha = Math.min(0.9, 0.54 * scaleMult);
            c.beginPath();
            c.moveTo(bx - fw, by);
            c.quadraticCurveTo(
              bx + Math.sin(tPhase) * 11,
              by - fh * 0.55,
              bx + trailLag + Math.cos(tPhase) * 6,
              by - fh
            );
            c.quadraticCurveTo(bx - Math.sin(tPhase) * 9, by - fh * 0.45, bx + fw, by);
            c.closePath();
            c.fill();
          }

          // 2. Ignited Fist Flame Cluster around Ken's raised lead glove + chambered rear glove
          const fistR = (14 + 5 * flamePulse) * Math.min(1.45, scaleMult);
          const fistGrad = c.createRadialGradient(leadFist.x, leadFist.y, 2, leadFist.x, leadFist.y, fistR * 1.4);
          fistGrad.addColorStop(0, '#ffffff');
          fistGrad.addColorStop(0.35, '#fde047');
          fistGrad.addColorStop(0.7, '#ff4d2e');
          fistGrad.addColorStop(1, 'rgba(255, 77, 46, 0)');
          c.fillStyle = fistGrad;
          c.globalAlpha = 0.82;
          c.beginPath();
          c.arc(leadFist.x, leadFist.y, fistR * 1.4, 0, Math.PI * 2);
          c.fill();

          const rearFistR = fistR * 0.75;
          const rearGrad = c.createRadialGradient(rearFist.x, rearFist.y, 1.5, rearFist.x, rearFist.y, rearFistR * 1.3);
          rearGrad.addColorStop(0, '#fde047');
          rearGrad.addColorStop(0.55, '#ff4d2e');
          rearGrad.addColorStop(1, 'rgba(255, 77, 46, 0)');
          c.fillStyle = rearGrad;
          c.globalAlpha = 0.62;
          c.beginPath();
          c.arc(rearFist.x, rearFist.y, rearFistR * 1.3, 0, Math.PI * 2);
          c.fill();

          // 3. Hot Drifting Embers off his gi and trailing behind his feet
          const emberCount = f.moving ? 12 : 8;
          for (let eIdx = 0; eIdx < emberCount; eIdx++) {
            const eSeed = eIdx * 2.13;
            const cycle = (stageClockSec * 1.35 + eSeed) % 1.0;
            const lagX = f.moving ? (-Math.sign(f.vx || f.facingSign) * cycle * 48) : (Math.sin(stageClockSec * 3 + eSeed) * 14);
            const ex = fx + Math.cos(eSeed * 5.1) * f.width * 0.36 + lagX;
            const ey = (eIdx < 4 ? f.groundY : fy - f.height * 0.35) - cycle * (f.height * 0.48 * scaleMult);
            const er = Math.max(1.3, (3.4 - cycle * 2.2) * Math.min(1.3, scaleMult));
            c.fillStyle = eIdx % 2 === 0 ? '#fde047' : '#ff5f38';
            c.globalAlpha = (1 - cycle) * 0.85;
            c.beginPath();
            c.arc(ex, ey, er, 0, Math.PI * 2);
            c.fill();
          }
        }
      }

      // ============================================================
      // BOOST / OVERDRIVE SYNERGY — Orbiting Sparks & Stacked Energy Rings on Fighter
      // ============================================================
      if (boostCount > 0) {
        const ringColor = (typeof getStandeeVisualProfile === 'function')
          ? getStandeeVisualProfile(f.charKey).boostRingColor
          : '#f8fafc';
        const sparkColor = '#fde047';
        const ringCount = Math.min(3, boostCount);
        for (let r = 0; r < ringCount; r++) {
          const ry = fy - f.height * (0.34 + r * 0.16);
          const tilt = Math.sin(stageClockSec * 3.2 + r) * 0.16;
          c.strokeStyle = r % 2 === 0 ? ringColor : sparkColor;
          c.lineWidth = (hasExceed ? 2.8 : 2.0) + boostCount * 0.4;
          c.globalAlpha = hasExceed ? 0.68 : 0.52;
          c.beginPath();
          c.ellipse(fx, ry, f.width * (0.46 + r * 0.06), 8 + r * 2, tilt, 0, Math.PI * 2);
          c.stroke();
        }
        // Orbiting Overdrive Sparks
        const totalSparks = Math.min(8, 3 + boostCount * 2 + (hasExceed ? 2 : 0));
        for (let s = 0; s < totalSparks; s++) {
          const ang = stageClockSec * 4.4 + (s * Math.PI * 2) / totalSparks;
          const ox = fx + Math.cos(ang) * f.width * 0.48;
          const oy = fy - f.height * (0.32 + 0.28 * ((s % 3) / 2)) + Math.sin(ang) * 9;
          c.fillStyle = s % 2 === 0 ? '#fde047' : ringColor;
          c.globalAlpha = 0.88;
          c.beginPath();
          c.arc(ox, oy, hasExceed ? 3.4 : 2.6, 0, Math.PI * 2);
          c.fill();
        }
      }

      // ============================================================
      // WILD SWING "!" CRACKED-CARD HAZARD BADGE
      // ============================================================
      if (f.wildSwingHazard) {
        const hx = fx;
        const hy = fy - f.height - 22 + Math.sin(stageClockSec * 18) * 3;
        c.globalCompositeOperation = 'source-over';
        c.fillStyle = 'rgba(225, 29, 72, 0.92)';
        c.strokeStyle = '#fde047';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(hx, hy - 16);
        c.lineTo(hx + 15, hy + 10);
        c.lineTo(hx - 15, hy + 10);
        c.closePath();
        c.fill();
        c.stroke();
        c.fillStyle = '#ffffff';
        c.font = '900 15px system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText('!', hx, hy + 7);
      }

      c.restore();
    }

    // Startup Clash Freeze "VS" Lightning Emblem between fighters during Strike Reveal
    if (clashSparkTimer > 0) {
      clashSparkTimer = Math.max(0, clashSparkTimer - dt);
      if (fighters.p1.active && fighters.p2.active) {
        const mx = (fighters.p1.x + fighters.p2.x) * 0.5;
        const my = Math.min(fighters.p1.groundY, fighters.p2.groundY) - Math.max(fighters.p1.height, fighters.p2.height) * 0.52;
        const ct = clashSparkTimer / 0.42;
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = '#fde047';
        c.lineWidth = 2.6;
        c.globalAlpha = Math.min(1, ct * 1.4);
        drawLightningArc(c, mx - 28, my - 26, mx + 28, my + 26, 5, 6, stageClockSec * 20);
        drawLightningArc(c, mx + 28, my - 26, mx - 28, my + 26, 5, 6, stageClockSec * 20 + 7);
        c.beginPath();
        c.arc(mx, my, 18 + (1 - ct) * 16, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }
    }

    // ============================================================
    // ACTIVE PROJECTILES — Lore-Differentiated Hadoken & Metsu Hadoken
    // ============================================================
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      if (isFrozen && p.waitForSuperfreeze) continue;
      if (!isFrozen) p.waitForSuperfreeze = false;
      if (p.holdAtT != null) {
        p.elapsed = p.releaseAtSec + p.holdAtT * p.duration;
      } else {
        p.elapsed += dt;
      }

      // Wait until the cast frame snaps forward before launching projectile
      if (p.elapsed < p.releaseAtSec) {
        continue;
      }
      if (!p.castEmitted && p.castPayload && typeof EventBus !== 'undefined') {
        p.castEmitted = true;
        EventBus.emit('OnStrikeCast', p.castPayload);
      }
      if (!p.released) {
        p.released = true;
        // Re-lock launch origin to exact live palm midpoint at instant of release
        const attLive = fighters[p.attPid];
        if (attLive && attLive.active) {
          const castFrame = (attLive.charKey === 'ryu' || attLive.charKey === 'ken') ? 'hadoken_cast' : null;
          const isGroundWave = p.style === 'ga_golden_shockwave';
          const isWeaponTipProj = p.style === 'ga_ember_bolt';
          const liveOrigin = isWeaponTipProj
            ? getFighterSocketPoint(attLive, 'weaponTip', castFrame, () => getFighterPalmPoint(attLive, castFrame, 0.02))
            : getFighterPalmPoint(attLive, castFrame, p.style === 'metsu_denjin' ? 0.03 : 0.02);
          p.startX = liveOrigin.x + (isGroundWave ? attLive.facingSign * 18 : 0);
          p.startY = isGroundWave ? (attLive.groundY - 26) : liveOrigin.y;
          p.groundY = attLive.groundY;
        }
        if (!isReducedMotion()) {
          triggerCameraEffect(p.style === 'metsu_denjin' ? 0.044 : 0.016, 0, -p.dir * (p.style === 'metsu_denjin' ? 9 : 4));
        }
        emitHadokenMuzzleBurst(p);
      }

      const flightElapsed = Math.max(0, p.elapsed - p.releaseAtSec);
      const t = Math.min(1, flightElapsed / Math.max(0.05, p.duration));
      // Snappy forward acceleration easing (fast out of the palms, crisp travel)
      const e = p.style === 'metsu_denjin'
        ? (1 - Math.pow(1 - t, 2.35))
        : (p.style === 'fire_hadoken' ? (1 - Math.pow(1 - t, 2.1)) : (1 - Math.pow(1 - t, 2.5)));
      p.x = p.startX + (p.endX - p.startX) * e;
      p.y = p.startY + (p.endY - p.startY) * e;
      emitHadokenFlightParticles(p, dt);

      const fadeAlpha = p.whiff
        ? (t > 0.62 ? Math.max(0, (1 - t) / 0.38) : 1)
        : (t > 0.92 ? Math.max(0, (1 - t) / 0.08) : 1);
      const scaleIn = Math.min(1, t * 7.5);
      const pulse = 0.5 + 0.5 * Math.sin(stageClockSec * 36 + p.seed);
      const r = p.radius * (0.72 + 0.28 * scaleIn) * (p.whiff ? (1 - t * 0.22) : 1);

      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = Math.max(0, fadeAlpha);

      if (p.style === 'metsu_denjin') {
        // ============================================================
        // RYU METSU HADOKEN (ULTRA): Cataclysmic Satsui-no-Hado / Denjin Plasma Mega-Wave
        // ============================================================
        const beamSpan = Math.max(36, Math.abs(p.x - p.startX));
        const beamTailX = p.startX + p.dir * Math.max(0, beamSpan - Math.min(beamSpan, 520));
        const bw = (p.beamWidth || 52) * (0.78 + 0.22 * scaleIn) * (0.94 + 0.12 * pulse);

        // 1. Scorched Electric Indigo-Cyan Ground Glow & Floor Lightning Strikes
        const groundSpan = Math.max(90, beamSpan * 0.9);
        const gGrad = c.createRadialGradient(p.x - p.dir * 24, p.groundY - 3, 6, p.x - p.dir * 24, p.groundY - 3, groundSpan * 0.65);
        gGrad.addColorStop(0, 'rgba(129, 140, 248, 0.55)');
        gGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.28)');
        gGrad.addColorStop(1, 'rgba(79, 70, 229, 0)');
        c.fillStyle = gGrad;
        c.beginPath();
        c.ellipse(p.x - p.dir * 24, p.groundY - 3, groundSpan * 0.62, 18, 0, 0, Math.PI * 2);
        c.fill();

        // Floor lightning arcs striking pavement beneath the surging mega-wave
        for (let gl = 0; gl < 2; gl++) {
          const frac = 0.28 + gl * 0.42;
          const gx = p.startX + (p.x - p.startX) * frac;
          const gy = p.y + (Math.sin(stageClockSec * 28 + gl * 4 + p.seed) * bw * 0.3);
          c.strokeStyle = gl === 0 ? '#e0e7ff' : '#38bdf8';
          c.lineWidth = 2.4;
          drawLightningArc(c, gx, gy, gx - p.dir * 22, p.groundY - 3, 5, 11, stageClockSec * 34 + gl * 9);
        }

        // 2. Sustained Multi-Layer Plasma Beam connecting Ryu's hands to advancing mega-head
        const outerBeamGrad = c.createLinearGradient(beamTailX, p.y, p.x, p.y);
        outerBeamGrad.addColorStop(0, 'rgba(79, 70, 229, 0.15)');
        outerBeamGrad.addColorStop(0.25, 'rgba(99, 102, 241, 0.72)');
        outerBeamGrad.addColorStop(0.75, 'rgba(56, 189, 248, 0.88)');
        outerBeamGrad.addColorStop(1, 'rgba(224, 231, 255, 0.95)');
        c.fillStyle = outerBeamGrad;
        c.beginPath();
        c.moveTo(beamTailX, p.y - bw * 0.36);
        const beamSegs = 8;
        for (let s = 1; s <= beamSegs; s++) {
          const sf = s / beamSegs;
          const sx = beamTailX + (p.x - beamTailX) * sf;
          const wave = Math.sin(stageClockSec * 42 - sf * 10 + p.seed) * 7 * sf;
          c.lineTo(sx, p.y - bw * (0.42 + 0.56 * sf) + wave);
        }
        c.lineTo(p.x + p.dir * r * 0.8, p.y);
        for (let s = beamSegs; s >= 1; s--) {
          const sf = s / beamSegs;
          const sx = beamTailX + (p.x - beamTailX) * sf;
          const wave = Math.cos(stageClockSec * 38 - sf * 10 + p.seed) * 7 * sf;
          c.lineTo(sx, p.y + bw * (0.42 + 0.56 * sf) + wave);
        }
        c.lineTo(beamTailX, p.y + bw * 0.36);
        c.closePath();
        c.fill();

        // Mid cobalt-cyan high-pressure stream (sculpted smooth beam shaft, no blocky polygon tip)
        const midGrad = c.createLinearGradient(beamTailX, p.y, p.x, p.y);
        midGrad.addColorStop(0, 'rgba(56, 189, 248, 0.25)');
        midGrad.addColorStop(0.38, 'rgba(56, 189, 248, 0.92)');
        midGrad.addColorStop(1, '#e0f2fe');
        c.fillStyle = midGrad;
        c.beginPath();
        c.moveTo(beamTailX, p.y - bw * 0.18);
        c.quadraticCurveTo(beamTailX + (p.x - beamTailX) * 0.65, p.y - bw * 0.42, p.x, p.y - bw * 0.46);
        c.arc(p.x, p.y, bw * 0.46, p.dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, p.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, p.dir < 0);
        c.quadraticCurveTo(beamTailX + (p.x - beamTailX) * 0.65, p.y + bw * 0.42, beamTailX, p.y + bw * 0.18);
        c.closePath();
        c.fill();

        // Blinding white laser-ki spine
        c.strokeStyle = '#ffffff';
        c.lineWidth = Math.max(9, bw * 0.30);
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(beamTailX + p.dir * 6, p.y);
        c.lineTo(p.x + p.dir * r * 0.20, p.y);
        c.stroke();

        // Twin Helical Cobalt-Violet Energy Ribbons coiling along the beam shaft
        for (let hl = 0; hl < 2; hl++) {
          const hPhase = stageClockSec * 28 + hl * Math.PI + p.seed;
          c.strokeStyle = hl === 0 ? '#a5b4fc' : '#7dd3fc';
          c.lineWidth = 3.4;
          c.beginPath();
          const hSteps = 14;
          for (let hs = 0; hs <= hSteps; hs++) {
            const hf = hs / hSteps;
            const hx = beamTailX + (p.x - beamTailX) * hf;
            const hy = p.y + Math.sin(hPhase - hf * 12) * bw * (0.45 + hf * 0.52);
            if (hs === 0) c.moveTo(hx, hy);
            else c.lineTo(hx, hy);
          }
          c.stroke();
        }

        // 3. Mach-Cone Shockwave Rings pulsing along the beam
        const ringCount = 5;
        for (let rk = 0; rk < ringCount; rk++) {
          const rFrac = ((rk / ringCount) + stageClockSec * 2.8) % 1.0;
          const rx = beamTailX + (p.x - beamTailX) * rFrac;
          const ryRad = bw * (0.55 + rFrac * 0.92);
          const rxRad = 9 + rFrac * 13;
          c.strokeStyle = rk % 2 === 0 ? '#e0e7ff' : '#38bdf8';
          c.lineWidth = 3.4 - rFrac * 1.1;
          c.globalAlpha = fadeAlpha * (0.38 + rFrac * 0.55);
          c.beginPath();
          c.ellipse(rx, p.y, rxRad, ryRad, 0, 0, Math.PI * 2);
          c.stroke();
        }
        c.globalAlpha = fadeAlpha;

        // 4. Sculpted Rounded Mega-Head Plasma Wave + Twin-Palm Ki Core
        const outerHalo = c.createRadialGradient(p.x, p.y, r * 0.16, p.x, p.y, r * 2.45);
        outerHalo.addColorStop(0, '#ffffff');
        outerHalo.addColorStop(0.26, '#e0e7ff');
        outerHalo.addColorStop(0.50, '#38bdf8');
        outerHalo.addColorStop(0.76, 'rgba(99, 102, 241, 0.78)');
        outerHalo.addColorStop(1, 'rgba(79, 70, 229, 0)');
        c.fillStyle = outerHalo;
        c.beginPath();
        c.arc(p.x, p.y, r * 2.45, 0, Math.PI * 2);
        c.fill();

        // Smooth incandescent rounded wave dome
        const domeGrad = c.createRadialGradient(p.x + p.dir * r * 0.16, p.y, r * 0.08, p.x, p.y, r * 1.25);
        domeGrad.addColorStop(0, '#ffffff');
        domeGrad.addColorStop(0.52, '#e0f2fe');
        domeGrad.addColorStop(0.84, '#38bdf8');
        domeGrad.addColorStop(1, 'rgba(99, 102, 241, 0)');
        c.fillStyle = domeGrad;
        c.beginPath();
        c.ellipse(p.x + p.dir * r * 0.12, p.y, r * 1.28, r * 1.12, 0, 0, Math.PI * 2);
        c.fill();

        // Bow-shock leading crescent
        c.strokeStyle = '#ffffff';
        c.lineWidth = 6.0;
        c.beginPath();
        c.arc(p.x + p.dir * r * 0.22, p.y, r * 1.15, p.dir > 0 ? -1.15 : (Math.PI - 1.15), p.dir > 0 ? 1.15 : (Math.PI + 1.15));
        c.stroke();

        // Iconic glowing twin-palm silhouette pushing inside the Metsu wave core
        c.save();
        c.translate(p.x + p.dir * r * 0.16, p.y);
        c.scale(p.dir, 1);
        c.fillStyle = 'rgba(255, 255, 255, 0.85)';
        for (const pySign of [-1, 1]) {
          c.beginPath();
          c.ellipse(0, pySign * r * 0.28, r * 0.34, r * 0.20, pySign * 0.24, 0, Math.PI * 2);
          c.fill();
          for (let fg = 0; fg < 3; fg++) {
            c.beginPath();
            c.ellipse(r * (0.28 + fg * 0.06), pySign * r * (0.14 + fg * 0.11), r * 0.16, r * 0.06, pySign * 0.15, 0, Math.PI * 2);
            c.fill();
          }
        }
        c.restore();

        // 5. Wild Crackling Denjin Lightning Tendrils coiling around beam & leading head
        for (let la = 0; la < 5; la++) {
          const lStart = beamTailX + (p.x - beamTailX) * (0.10 + la * 0.18);
          const yOff1 = Math.sin(stageClockSec * 30 + la * 2.1 + p.seed) * bw * 0.72;
          const yOff2 = Math.cos(stageClockSec * 34 + la * 1.7 + p.seed) * r * 1.35;
          c.strokeStyle = la % 2 === 0 ? '#ffffff' : '#a5b4fc';
          c.lineWidth = la % 2 === 0 ? 2.8 : 3.6;
          drawLightningArc(c, lStart, p.y + yOff1, p.x + p.dir * r * 0.75, p.y + yOff2, 6, 16, stageClockSec * 40 + la * 5);
        }
      } else if (p.style === 'fire_hadoken') {
        // ============================================================
        // KEN HADOKEN: Aggressive, Flashy, Fire-Infused Shoto Fireball
        // ============================================================
        const blaze = p.blazeCharged ? 1.28 : 1.0;
        const tailLen = (88 * blaze + 18 * pulse) * p.dir;

        // 1. Scorched Amber-Red Floor Reflection beneath the blazing fireball
        const floorGrad = c.createRadialGradient(p.x - p.dir * 12, p.groundY - 4, 4, p.x - p.dir * 12, p.groundY - 4, 72 * blaze);
        floorGrad.addColorStop(0, 'rgba(251, 146, 60, 0.50)');
        floorGrad.addColorStop(0.55, 'rgba(220, 38, 38, 0.24)');
        floorGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
        c.fillStyle = floorGrad;
        c.beginPath();
        c.ellipse(p.x - p.dir * 12, p.groundY - 4, 68 * blaze, 13, 0, 0, Math.PI * 2);
        c.fill();

        // 2. Turbulent Licking Flame Tongues streaming behind the fireball
        const tongueCount = p.blazeCharged ? 7 : 5;
        for (let fl = 0; fl < tongueCount; fl++) {
          const frac = (fl / (tongueCount - 1)) * 2 - 1; // -1..1 vertical spread
          const wave1 = Math.sin(stageClockSec * 38 + fl * 1.9 + p.seed);
          const wave2 = Math.cos(stageClockSec * 29 + fl * 2.7 + p.seed);
          const tLen = tailLen * (0.72 + 0.44 * (1 - Math.abs(frac) * 0.55) + 0.14 * wave1);
          const baseW = r * (0.58 - Math.abs(frac) * 0.22);
          const tipY = p.y + frac * r * 1.05 + wave2 * 12;
          const midX = p.x - tLen * 0.48;
          const midY = p.y + frac * r * 0.52 + wave1 * 10;

          const fGrad = c.createLinearGradient(p.x - tLen, tipY, p.x + p.dir * r * 0.4, p.y);
          fGrad.addColorStop(0, 'rgba(185, 28, 28, 0)');
          fGrad.addColorStop(0.35, 'rgba(239, 68, 68, 0.72)');
          fGrad.addColorStop(0.72, 'rgba(251, 146, 60, 0.90)');
          fGrad.addColorStop(1, '#fde047');
          c.fillStyle = fGrad;
          c.beginPath();
          c.moveTo(p.x + p.dir * r * 0.25, p.y + frac * r * 0.22 - baseW * 0.5);
          c.quadraticCurveTo(midX, midY - baseW * 0.65, p.x - tLen, tipY);
          c.quadraticCurveTo(midX, midY + baseW * 0.65, p.x + p.dir * r * 0.25, p.y + frac * r * 0.22 + baseW * 0.5);
          c.closePath();
          c.fill();
        }

        // 3. Expanding Scorched Heat-Wave Rings behind Ken's fireball
        for (let hr = 0; hr < 2; hr++) {
          const hFrac = ((hr * 0.5) + stageClockSec * 3.4) % 1.0;
          const hx = p.x - p.dir * (14 + hFrac * 58 * blaze);
          c.strokeStyle = hr === 0 ? '#fde047' : '#ff5a1f';
          c.lineWidth = (3.2 - hFrac * 2.0) * blaze;
          c.globalAlpha = fadeAlpha * (1 - hFrac) * 0.72;
          c.beginPath();
          c.ellipse(hx, p.y, 7 + hFrac * 9, r * (0.82 + hFrac * 0.62), 0, 0, Math.PI * 2);
          c.stroke();
        }
        c.globalAlpha = fadeAlpha;

        // 4. Roaring Outer Inferno Corona + Spinning Spiral Flame Flares
        const coronaGrad = c.createRadialGradient(p.x, p.y, r * 0.14, p.x, p.y, r * 1.95 * blaze);
        coronaGrad.addColorStop(0, '#ffffff');
        coronaGrad.addColorStop(0.24, '#fef08a');
        coronaGrad.addColorStop(0.52, '#ff5a1f');
        coronaGrad.addColorStop(0.78, 'rgba(220, 38, 38, 0.65)');
        coronaGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
        c.fillStyle = coronaGrad;
        c.beginPath();
        c.arc(p.x, p.y, r * 1.95 * blaze, 0, Math.PI * 2);
        c.fill();

        // Spinning turbulent flame arcs licking around the core
        for (let sa = 0; sa < 3; sa++) {
          const spinAng = stageClockSec * 16 * p.dir + (sa * Math.PI * 2) / 3 + p.seed;
          c.strokeStyle = sa === 0 ? '#fef08a' : '#ff4d1a';
          c.lineWidth = (4.2 - sa * 0.8) * blaze;
          c.lineCap = 'round';
          c.beginPath();
          c.arc(p.x, p.y, r * (0.94 + sa * 0.16), spinAng, spinAng + 1.45);
          c.stroke();
        }

        // Jagged fiery leading crest
        c.fillStyle = '#fffbeb';
        c.beginPath();
        const corePts = 10;
        for (let cp = 0; cp < corePts; cp++) {
          const a = (cp / corePts) * Math.PI * 2 + stageClockSec * 11;
          const jitterR = r * (0.62 + 0.18 * Math.sin(cp * 3.1 + stageClockSec * 32));
          const cx = p.x + Math.cos(a) * jitterR * (Math.cos(a) * p.dir > 0 ? 1.15 : 0.92);
          const cy = p.y + Math.sin(a) * jitterR * 0.88;
          if (cp === 0) c.moveTo(cx, cy);
          else c.lineTo(cx, cy);
        }
        c.closePath();
        c.fill();

        // 5. Shedding Glowing Embers & Rising Cinders trailing behind
        const emberCount = p.blazeCharged ? 16 : 11;
        for (let em = 0; em < emberCount; em++) {
          const eCycle = (stageClockSec * 2.8 + em * 0.27 + p.seed) % 1.0;
          const ex = p.x - p.dir * (eCycle * 115 * blaze + (em % 3) * 10);
          const ey = p.y + Math.sin(em * 4.3 + stageClockSec * 14) * r * (0.85 + eCycle * 0.8) - eCycle * 26;
          const er = Math.max(1.5, (4.2 - eCycle * 3.0) * blaze);
          c.fillStyle = em % 3 === 0 ? '#ffffff' : (em % 2 === 0 ? '#fde047' : '#ff5a1f');
          c.globalAlpha = fadeAlpha * (1 - eCycle) * 0.95;
          c.beginPath();
          c.arc(ex, ey, er, 0, Math.PI * 2);
          c.fill();
        }
      } else if (p.style === 'ga_ember_bolt') {
        // ============================================================
        // TYRIS FLARE EMBER BOLT: Swift Dragon-Flame Firebolt Spear
        // ============================================================
        const tailLen = (82 + 16 * pulse) * p.dir;
        const tGrad = c.createLinearGradient(p.x - tailLen, p.y, p.x + p.dir * r * 0.6, p.y);
        tGrad.addColorStop(0, 'rgba(185, 28, 28, 0)');
        tGrad.addColorStop(0.40, 'rgba(255, 77, 46, 0.82)');
        tGrad.addColorStop(0.80, '#fde047');
        tGrad.addColorStop(1, '#ffffff');
        c.fillStyle = tGrad;
        c.beginPath();
        c.moveTo(p.x - tailLen, p.y);
        c.quadraticCurveTo(p.x - tailLen * 0.35, p.y - r * 0.95, p.x + p.dir * r * 0.85, p.y);
        c.quadraticCurveTo(p.x - tailLen * 0.35, p.y + r * 0.95, p.x - tailLen, p.y);
        c.closePath();
        c.fill();

        const orb = c.createRadialGradient(p.x, p.y, r * 0.12, p.x, p.y, r * 1.65);
        orb.addColorStop(0, '#ffffff');
        orb.addColorStop(0.32, '#fde047');
        orb.addColorStop(0.68, '#ff4d2e');
        orb.addColorStop(1, 'rgba(185, 28, 28, 0)');
        c.fillStyle = orb;
        c.beginPath();
        c.arc(p.x, p.y, r * 1.65, 0, Math.PI * 2);
        c.fill();
      } else if (p.style === 'ga_golden_shockwave') {
        // ============================================================
        // DEATH ADDER GOLDEN AXE SHOCKWAVE: Ground-Tearing Crimson & Molten-Gold Crescent Wave
        // ============================================================
        const waveH = r * 2.55;
        const waveW = r * 1.45;
        // Scorched golden-crimson ground skid wake
        const gWake = c.createRadialGradient(p.x - p.dir * 20, p.groundY - 4, 6, p.x - p.dir * 20, p.groundY - 4, 86);
        gWake.addColorStop(0, 'rgba(253, 224, 71, 0.65)');
        gWake.addColorStop(0.55, 'rgba(220, 38, 38, 0.34)');
        gWake.addColorStop(1, 'rgba(220, 38, 38, 0)');
        c.fillStyle = gWake;
        c.beginPath();
        c.ellipse(p.x - p.dir * 20, p.groundY - 4, 82, 14, 0, 0, Math.PI * 2);
        c.fill();

        // Towering forward-curving Golden-Crimson Shockwave Crescent
        const cGrad = c.createLinearGradient(p.x - p.dir * waveW * 1.3, p.groundY - waveH, p.x + p.dir * waveW, p.groundY);
        cGrad.addColorStop(0, 'rgba(220, 38, 38, 0.15)');
        cGrad.addColorStop(0.45, 'rgba(220, 38, 38, 0.90)');
        cGrad.addColorStop(0.78, '#fde047');
        cGrad.addColorStop(1, '#ffffff');
        c.fillStyle = cGrad;
        c.beginPath();
        c.moveTo(p.x - p.dir * waveW * 1.15, p.groundY - 2);
        c.quadraticCurveTo(p.x + p.dir * waveW * 0.25, p.groundY - waveH * 0.58, p.x + p.dir * waveW * 0.65, p.groundY - waveH);
        c.quadraticCurveTo(p.x + p.dir * waveW * 1.18, p.groundY - waveH * 0.46, p.x + p.dir * waveW * 0.85, p.groundY - 2);
        c.closePath();
        c.fill();

        // Blazing gold leading edge arc
        c.strokeStyle = '#ffffff';
        c.lineWidth = 4.2;
        c.beginPath();
        c.moveTo(p.x + p.dir * waveW * 0.65, p.groundY - waveH);
        c.quadraticCurveTo(p.x + p.dir * waveW * 1.15, p.groundY - waveH * 0.46, p.x + p.dir * waveW * 0.85, p.groundY - 2);
        c.stroke();

        // Trailing chaos lightning crackle along the floor
        c.strokeStyle = '#fde047';
        c.lineWidth = 2.4;
        drawLightningArc(c, p.x - p.dir * 68, p.groundY - 8, p.x + p.dir * 12, p.groundY - waveH * 0.55, 5, 10, stageClockSec * 36 + p.seed);
      } else {
        // ============================================================
        // RYU HADOKEN: Disciplined Pure Ansatsuken Ki Wave (+ Denjin on Crit/Exceed)
        // ============================================================
        const denjin = p.denjinCharged ? 1.18 : 1.0;
        const tailLen = (86 * denjin + 12 * pulse) * p.dir;

        // 1. Crisp Ground Wind-Wake & Cobalt Floor Sheen beneath the ki orb
        const windGrad = c.createRadialGradient(p.x - p.dir * 10, p.groundY - 3, 4, p.x - p.dir * 10, p.groundY - 3, 62 * denjin);
        windGrad.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
        windGrad.addColorStop(0.55, 'rgba(14, 165, 233, 0.18)');
        windGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
        c.fillStyle = windGrad;
        c.beginPath();
        c.ellipse(p.x - p.dir * 10, p.groundY - 3, 58 * denjin, 11, 0, 0, Math.PI * 2);
        c.fill();

        // Crisp ground air-shear streaks
        c.strokeStyle = 'rgba(186, 230, 253, 0.65)';
        c.lineWidth = 1.8;
        for (let ws = 0; ws < 3; ws++) {
          const wx = p.x - p.dir * (12 + ws * 26);
          c.beginPath();
          c.moveTo(wx, p.groundY - 4 - ws * 3);
          c.lineTo(wx - p.dir * 26, p.groundY - 2 - ws * 2);
          c.stroke();
        }

        // 2. Smooth Laminar Multi-Ribbon Ansatsuken Ki Stream
        const outerTail = c.createLinearGradient(p.x - tailLen * 1.15, p.y, p.x + p.dir * r * 0.4, p.y);
        outerTail.addColorStop(0, 'rgba(2, 132, 199, 0)');
        outerTail.addColorStop(0.35, 'rgba(14, 165, 233, 0.68)');
        outerTail.addColorStop(0.80, 'rgba(56, 189, 248, 0.92)');
        outerTail.addColorStop(1, '#e0f2fe');
        c.fillStyle = outerTail;
        c.beginPath();
        c.moveTo(p.x - tailLen * 1.15, p.y);
        c.quadraticCurveTo(p.x - tailLen * 0.45, p.y - r * 0.98, p.x + p.dir * r * 0.35, p.y - r * 0.72);
        c.lineTo(p.x + p.dir * r * 0.65, p.y);
        c.lineTo(p.x + p.dir * r * 0.35, p.y + r * 0.72);
        c.quadraticCurveTo(p.x - tailLen * 0.45, p.y + r * 0.98, p.x - tailLen * 1.15, p.y);
        c.closePath();
        c.fill();

        // Laminar spiraling ki ribbons
        for (let rb = 0; rb < 2; rb++) {
          const phase = stageClockSec * 24 + rb * Math.PI + p.seed;
          c.strokeStyle = rb === 0 ? '#bae6fd' : '#38bdf8';
          c.lineWidth = 2.6;
          c.beginPath();
          for (let seg = 0; seg <= 8; seg++) {
            const sf = seg / 8;
            const rx = p.x - tailLen * sf;
            const ry = p.y + Math.sin(phase - sf * 7.5) * r * 0.56 * (1 - sf * 0.65);
            if (seg === 0) c.moveTo(rx, ry);
            else c.lineTo(rx, ry);
          }
          c.stroke();
        }

        // 3. Concentric Vacuum Shock Rings trailing the disciplined ki sphere
        for (let vr = 0; vr < 3; vr++) {
          const vFrac = ((vr / 3) + stageClockSec * 3.0) % 1.0;
          const vx = p.x - p.dir * (10 + vFrac * 68 * denjin);
          c.strokeStyle = vr === 0 ? '#ffffff' : '#38bdf8';
          c.lineWidth = 2.6 - vFrac * 1.6;
          c.globalAlpha = fadeAlpha * (1 - vFrac) * 0.78;
          c.beginPath();
          c.ellipse(vx, p.y, 5 + vFrac * 7, r * (0.76 + vFrac * 0.48), 0, 0, Math.PI * 2);
          c.stroke();
        }
        c.globalAlpha = fadeAlpha;

        // 4. Pure Cobalt-Cyan Surging Orb + Swirling Inner Shell + Bow Shock Crescent
        const orbGrad = c.createRadialGradient(p.x + p.dir * r * 0.12, p.y, r * 0.10, p.x, p.y, r * 1.85 * denjin);
        orbGrad.addColorStop(0, '#ffffff');
        orbGrad.addColorStop(0.28, '#e0f2fe');
        orbGrad.addColorStop(0.55, '#38bdf8');
        orbGrad.addColorStop(0.80, 'rgba(2, 132, 199, 0.68)');
        orbGrad.addColorStop(1, 'rgba(2, 132, 199, 0)');
        c.fillStyle = orbGrad;
        c.beginPath();
        c.arc(p.x, p.y, r * 1.85 * denjin, 0, Math.PI * 2);
        c.fill();

        // Swirling ki energy crescents around sphere
        for (let sc = 0; sc < 2; sc++) {
          const ang = stageClockSec * 14 * p.dir + sc * Math.PI + p.seed;
          c.strokeStyle = sc === 0 ? '#ffffff' : '#7dd3fc';
          c.lineWidth = 3.2;
          c.lineCap = 'round';
          c.beginPath();
          c.arc(p.x, p.y, r * 0.92, ang, ang + 1.55);
          c.stroke();
        }

        // Crisp white-hot leading crescent wave
        c.strokeStyle = '#ffffff';
        c.lineWidth = 4.6;
        c.beginPath();
        c.arc(p.x + p.dir * r * 0.16, p.y, r * 0.95, p.dir > 0 ? -1.05 : (Math.PI - 1.05), p.dir > 0 ? 1.05 : (Math.PI + 1.05));
        c.stroke();

        // Iconic subtle twin-palm silhouette inside Ryu's pure Hadoken core
        c.save();
        c.translate(p.x + p.dir * r * 0.08, p.y);
        c.scale(p.dir, 1);
        c.fillStyle = 'rgba(255, 255, 255, 0.72)';
        for (const pySign of [-1, 1]) {
          c.beginPath();
          c.ellipse(0, pySign * r * 0.25, r * 0.28, r * 0.16, pySign * 0.2, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();

        // 5. Denjin Electric Lightning Storm when Critical (+2 Speed) or Exceeded!
        if (p.denjinCharged) {
          // Electric violet-cyan outer corona ring distinguishing Denjin from standard Hadoken
          c.strokeStyle = '#a5b4fc';
          c.lineWidth = 3.2;
          c.beginPath();
          c.arc(p.x, p.y, r * 1.32, 0, Math.PI * 2);
          c.stroke();

          // Bold jagged lightning arcs snapping around & ahead of the Denjin orb
          for (let da = 0; da < 5; da++) {
            const ang1 = stageClockSec * 18 + da * 1.28;
            const ax1 = p.x - p.dir * (16 + da * 20);
            const ay1 = p.y + Math.sin(ang1) * r * 1.25;
            const ax2 = p.x + p.dir * (r * (0.95 + (da % 2) * 0.65));
            const ay2 = p.y + Math.cos(ang1 * 1.4) * r * 1.45;
            c.strokeStyle = da % 2 === 0 ? '#ffffff' : '#93c5fd';
            c.lineWidth = da === 0 ? 3.2 : 2.4;
            drawLightningArc(c, ax1, ay1, ax2, ay2, 5, 14, stageClockSec * 36 + da * 7);
          }
          // Ground lightning strike snapping from Denjin Hadoken to the dojo tiles
          c.strokeStyle = '#e0f2fe';
          c.lineWidth = 2.6;
          drawLightningArc(c, p.x - p.dir * 8, p.y + r * 0.4, p.x - p.dir * 26, p.groundY - 4, 5, 12, stageClockSec * 32 + 11);
        }
      }

      c.restore();

      if (t >= 1 && p.holdAtT == null) {
        if (!p.impacted) {
          p.impacted = true;
          emitHadokenImpactParticles(p);
          if (!p.whiff) {
            // Trigger synced defender recoil + lore-matched detonation impact VFX!
            if (p.onImpactCb) {
              try { p.onImpactCb(); } catch (_) {}
            }
            const impactType = p.style === 'metsu_denjin'
              ? 'ryu_metsu_impact'
              : ((p.style === 'fire_hadoken' || p.style === 'ga_ember_bolt' || p.style === 'ga_golden_shockwave')
                ? 'ken_hadoken_impact'
                : 'ryu_hadoken_impact');
            const targetPid = (fighters[p.defPid] && fighters[p.defPid].active) ? p.defPid : p.attPid;
            spawnStageVfx(targetPid, {
              type: impactType,
              color: p.trailColor,
              accent: p.accentColor,
              isUltra: p.isUltra,
              isExceeded: p.isExceeded,
              denjinCharged: p.denjinCharged,
              blazeCharged: p.blazeCharged,
              customX: p.endX,
              customY: p.endY,
              customGroundY: p.groundY,
              facingSign: p.dir,
            });
            if (!isReducedMotion()) {
              triggerCameraEffect(p.isUltra ? 0.062 : 0.024, 0, p.dir * (p.isUltra ? 10 : 5));
            }
          }
        }
        projectiles.splice(i, 1);
      }
    }

    // Active character VFX (Shoryuken, Tatsumaki, Spiral Arrow Vortex, Zangief Ground Crater / SPD Card Shatter / Green Hand, etc.)
    for (let i = stageVfx.length - 1; i >= 0; i--) {
      const v = stageVfx[i];
      if (isFrozen && v.waitForSuperfreeze) continue;
      if (!isFrozen) v.waitForSuperfreeze = false;
      if (v.holdAtT != null) {
        v.elapsed = v.holdAtT * v.duration;
      } else {
        v.elapsed += dt;
      }
      const t = Math.min(1, v.elapsed / Math.max(0.05, v.duration));
      if (v.followPid && fighters[v.followPid] && fighters[v.followPid].active) {
        const ff = fighters[v.followPid];
        v.x = ff.x + computeFighterLungeOffsetX(ff);
        v.groundY = ff.groundY + computeCurrentHopY(ff);
        v.facingSign = ff.facingSign;
        if (v.originX != null) {
          const curSpan = (v.x - v.originX) * v.facingSign;
          const maxSpan = ((v.maxSlideX != null ? v.maxSlideX : v.originX) - v.originX) * v.facingSign;
          if (curSpan > maxSpan) v.maxSlideX = v.x;
        }
      }
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = Math.max(0, 1 - t);

      if (v.type === 'dragon_uppercut') {
        const rise = v.height * (v.isUltra ? 1.15 : 0.9) * t;
        c.strokeStyle = v.color;
        c.lineWidth = v.isUltra ? 7 : 5;
        c.beginPath();
        for (let s = 0; s <= 12; s++) {
          const st = s / 12;
          const sx = v.x + Math.sin(st * Math.PI * 3 + t * 8) * (v.width * 0.24) + v.facingSign * 14 * st;
          const sy = v.groundY - rise * st;
          if (s === 0) c.moveTo(sx, sy);
          else c.lineTo(sx, sy);
        }
        c.stroke();
        // Cammy Cannon Spike red-boot accent streak alongside the emerald column
        if (v.accent) {
          c.strokeStyle = v.accent;
          c.lineWidth = 3.2;
          c.beginPath();
          for (let s = 0; s <= 12; s++) {
            const st = s / 12;
            const sx = v.x - Math.sin(st * Math.PI * 3 + t * 8) * (v.width * 0.18) + v.facingSign * 18 * st;
            const sy = v.groundY - rise * st;
            if (s === 0) c.moveTo(sx, sy);
            else c.lineTo(sx, sy);
          }
          c.stroke();
        }
      } else if (v.type === 'spiral_vortex') {
        // Cammy Spiral Arrow / Gyro Drive Smasher horizontal corkscrew drill vortex + red boot lance
        const reachLen = Math.max(v.width * 0.85, Math.min(340, (v.reachPx || 120) * (v.isUltra ? 1.15 : 0.95)));
        const cy = v.groundY - v.height * 0.42;
        const ringCount = v.isUltra ? 7 : 5;
        c.strokeStyle = v.color || '#10b981';
        c.lineWidth = v.isUltra ? 4.5 : 3.4;
        for (let r = 0; r < ringCount; r++) {
          const rf = (r + 1) / ringCount;
          const rx = v.x + v.facingSign * reachLen * rf * Math.min(1, t * 1.35);
          const radY = (1 - rf * 0.55) * (v.height * 0.30);
          c.beginPath();
          c.ellipse(rx, cy, 10 + (1 - rf) * 8, Math.max(6, radY), v.facingSign * 0.18, 0, Math.PI * 2);
          c.stroke();
        }
        // Central red-boot drill core lance
        c.strokeStyle = v.accent || '#ff2a4b';
        c.lineWidth = v.isUltra ? 5.0 : 3.6;
        c.beginPath();
        c.moveTo(v.x, cy);
        c.lineTo(v.x + v.facingSign * reachLen * Math.min(1, t * 1.4), cy);
        c.stroke();
      } else if (v.type === 'ground_crater') {
        // High-impact seismic floor crater, shockwave flare & flying debris (optionally centered at target on tackles/headbutts)
        const radiusX = (v.isUltra ? 160 : 118) * (0.35 + t * 0.78);
        const radiusY = (v.isUltra ? 30 : 22) * (0.35 + t * 0.78);
        const cx = (v.atTarget && v.targetX != null) ? v.targetX : (v.x + v.facingSign * 22);
        const cy = (v.atTarget && v.targetGroundY != null ? v.targetGroundY : v.groundY) - 2;
        const fade = Math.max(0, 1 - t * 0.88);

        if (t < 0.45) {
          const burstA = Math.sin((t / 0.45) * Math.PI);
          const bGrad = c.createRadialGradient(cx, cy - 28, 4, cx, cy - 28, 56 + t * 52);
          bGrad.addColorStop(0, '#ffffff');
          bGrad.addColorStop(0.35, v.accent || '#fde047');
          bGrad.addColorStop(0.75, v.color || '#f97316');
          bGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
          c.fillStyle = bGrad;
          c.globalAlpha = burstA * 0.78;
          c.beginPath();
          c.arc(cx, cy - 28, 56 + t * 52, 0, Math.PI * 2);
          c.fill();
        }

        c.globalAlpha = fade;
        c.strokeStyle = v.color || '#ef4444';
        c.lineWidth = (v.isUltra ? 7.0 : 5.4) * (1 - t * 0.35);
        c.beginPath();
        c.ellipse(cx, cy, radiusX, radiusY, 0, 0, Math.PI * 2);
        c.stroke();

        c.strokeStyle = '#ffffff';
        c.lineWidth = 2.6 * fade;
        c.beginPath();
        c.ellipse(cx, cy, radiusX * 0.72, radiusY * 0.72, 0, 0, Math.PI * 2);
        c.stroke();

        // Radial fracture lines & flying stone shards
        c.strokeStyle = v.accent || '#fde047';
        c.fillStyle = v.accent || '#fde047';
        c.lineWidth = 2.6;
        for (let s = 0; s < 10; s++) {
          const ang = (s / 10) * Math.PI * 2;
          c.beginPath();
          c.moveTo(cx + Math.cos(ang) * 12, cy + Math.sin(ang) * 4);
          c.lineTo(cx + Math.cos(ang) * radiusX * 1.16, cy + Math.sin(ang) * radiusY * 1.16);
          c.stroke();
          // Flying rock shard
          const sx = cx + Math.cos(ang) * radiusX * t;
          const sy = cy - Math.sin(t * Math.PI) * (46 + (s % 3) * 22);
          c.fillRect(sx - 3.5, sy - 3.5, 7, 6);
        }
      } else if (v.type === 'green_hand_burst') {
        // Zangief Banishing Flat ("Green Hand") emerald flame backhand & projectile-banishing wall
        const reachX = v.x + v.facingSign * Math.max(44, Math.min(180, (v.reachPx || 90) * 0.75));
        const palmY = v.groundY - v.height * 0.56;
        const r = 24 + t * 54;
        const gGrad = c.createRadialGradient(reachX, palmY, 3, reachX, palmY, r);
        gGrad.addColorStop(0, '#ffffff');
        gGrad.addColorStop(0.35, v.accent || '#bbf7d0');
        gGrad.addColorStop(0.7, v.color || '#22c55e');
        gGrad.addColorStop(1, 'rgba(34, 197, 94, 0)');
        c.fillStyle = gGrad;
        c.beginPath();
        c.arc(reachX, palmY, r, 0, Math.PI * 2);
        c.fill();
      } else if (v.type === 'spd_card_shatter') {
        // Zangief Spinning Piledriver / Ultimate Atomic Buster — helical drill vortex + shattering queued command card shards
        const cx = v.x + v.facingSign * 20;
        const cy = v.groundY - 6;
        c.strokeStyle = v.color || '#ef4444';
        c.lineWidth = v.isUltra ? 6.0 : 4.5;
        c.beginPath();
        c.ellipse(cx, cy, (v.isUltra ? 160 : 115) * t, (v.isUltra ? 30 : 20) * t, 0, 0, Math.PI * 2);
        c.stroke();

        // Shattered command card fragments spinning outward from impact
        const shardCount = v.isUltra ? 12 : 8;
        for (let s = 0; s < shardCount; s++) {
          const ang = -Math.PI * 0.15 - (s / Math.max(1, shardCount - 1)) * Math.PI * 0.7;
          const dist = 22 + t * (v.isUltra ? 165 : 115);
          const sx = cx + Math.cos(ang) * dist;
          const sy = (cy - 24) + Math.sin(ang) * dist + t * t * 48;
          c.save();
          c.translate(sx, sy);
          c.rotate(t * 7 + s * 1.1);
          c.fillStyle = s % 2 === 0 ? '#fde047' : '#ef4444';
          c.strokeStyle = '#ffffff';
          c.lineWidth = 1.2;
          c.fillRect(-7, -10, 14, 20);
          c.strokeRect(-7, -10, 14, 20);
          c.restore();
        }
      } else if (v.type === 'cammy_heel_crossup_flash') {
        // Cammy Cross-Up Heel Flash burst: emerald diamond shock ring + crimson boot arc
        const cy = v.groundY - v.height * 0.16;
        const r = 18 + t * 58;
        c.strokeStyle = v.color || '#10b981';
        c.lineWidth = 3.8 * (1 - t * 0.45);
        c.beginPath();
        c.moveTo(v.x, cy - r);
        c.lineTo(v.x + r * 1.15, cy);
        c.lineTo(v.x, cy + r * 0.7);
        c.lineTo(v.x - r * 1.15, cy);
        c.closePath();
        c.stroke();

        c.strokeStyle = v.accent || '#ff2a4b';
        c.lineWidth = 2.6;
        c.beginPath();
        c.arc(v.x, cy, r * 0.62, 0, Math.PI * 2);
        c.stroke();
      } else if (v.type === 'iron_wall_chains') {
        // Zangief Iron Wall anchor shock clang burst around his boots
        const cy = v.groundY - 6;
        const rx = v.width * (0.48 + t * 0.42);
        const ry = 10 + t * 14;
        c.strokeStyle = v.color || '#ef4444';
        c.lineWidth = 4.2 * (1 - t * 0.4);
        c.beginPath();
        c.ellipse(v.x, cy, rx, ry, 0, 0, Math.PI * 2);
        c.stroke();

        c.strokeStyle = v.accent || '#cbd5e1';
        c.lineWidth = 2.2;
        for (let s = 0; s < 6; s++) {
          const ang = (s / 6) * Math.PI * 2 + t * 1.5;
          c.beginPath();
          c.moveTo(v.x + Math.cos(ang) * (rx * 0.45), cy + Math.sin(ang) * (ry * 0.45));
          c.lineTo(v.x + Math.cos(ang) * (rx * 1.05), cy + Math.sin(ang) * (ry * 1.05));
          c.stroke();
        }
      } else if (v.type === 'evasion_shimmer') {
        // Cammy Dive Kick / CQC cross-up evasion phase ring
        const cy = v.groundY - v.height * 0.52;
        c.strokeStyle = v.color || '#34d399';
        c.lineWidth = 3.2;
        c.beginPath();
        c.ellipse(v.x, cy, v.width * (0.42 + t * 0.35), v.height * (0.44 + t * 0.15), 0, 0, Math.PI * 2);
        c.stroke();
      } else if (v.type === 'cyclone') {
        c.strokeStyle = v.color;
        c.lineWidth = v.isUltra ? 4.5 : 3;
        for (let ring = 0; ring < 3; ring++) {
          const ry = v.groundY - v.height * (0.28 + ring * 0.2);
          c.beginPath();
          c.ellipse(v.x, ry, v.width * (0.58 + ring * 0.08), 10, Math.sin(t * 14 + ring) * 0.14, 0, Math.PI * 2);
          c.stroke();
        }
      } else if (v.type === 'physical_sweep_dust') {
        // Normal-State (VFX-free martial arts) low Sweep: full-span floor skid streaks from originX -> live slide contact + contact air-shear crescent
        c.globalCompositeOperation = 'source-over';
        const originX = v.originX != null ? v.originX : v.x;
        const farX = v.maxSlideX != null ? v.maxSlideX : v.x;
        const slideSpan = Math.abs(farX - originX);
        const arcY = v.groundY - 10;
        const isBreakdance = v.style === 'breakdance_flare_slide';

        // Floor skid tracks & rolling stone dust puffs across the full 1-3 space slide path
        if (slideSpan > 24) {
          c.strokeStyle = isBreakdance ? 'rgba(226, 214, 198, 0.44)' : 'rgba(226, 232, 240, 0.48)';
          c.lineWidth = isBreakdance ? 4.4 * (1 - t * 0.45) : 3.4 * (1 - t * 0.45);
          c.beginPath();
          c.moveTo(originX, v.groundY - 4);
          c.lineTo(farX, v.groundY - 4);
          c.stroke();

          c.strokeStyle = 'rgba(148, 163, 184, 0.34)';
          c.lineWidth = 2.0 * (1 - t * 0.5);
          c.beginPath();
          c.moveTo(originX, v.groundY - 11);
          c.lineTo(farX, v.groundY - 9);
          c.stroke();

          const skidPuffs = Math.min(12, Math.max(5, Math.round(slideSpan / 36)));
          for (let p = 0; p < skidPuffs; p++) {
            const pf = p / Math.max(1, skidPuffs - 1);
            const px = originX + (farX - originX) * pf;
            const py = v.groundY - 4 - Math.sin(pf * Math.PI * 2 + t * 5) * 4 - t * (8 + (p % 3) * 5);
            const pr = (3.4 + (p % 3) * 1.5) * (1 - t * 0.6);
            c.fillStyle = p % 2 === 0 ? (v.color || '#cbd5e1') : '#94a3b8';
            c.beginPath();
            c.arc(px, py, Math.max(0.9, pr), 0, Math.PI * 2);
            c.fill();
          }
        }

        // Crisp air-shear crescent & heel-dust splash anchored at the live sliding contact zone
        const localRadius = Math.max(v.width * 0.68, Math.min(v.width * 1.12, 128));
        const startAng = v.facingSign > 0 ? -0.72 : (Math.PI - 0.56);
        const endAng = v.facingSign > 0 ? 0.56 : (Math.PI + 0.72);
        c.strokeStyle = 'rgba(241, 245, 249, 0.66)';
        c.lineWidth = 3.4 * (1 - t * 0.42);
        c.beginPath();
        c.ellipse(v.x + v.facingSign * 20, arcY, localRadius, isBreakdance ? 20 : 15, 0, isBreakdance ? 0 : startAng, isBreakdance ? Math.PI * 2 : endAng);
        c.stroke();

        for (let d = 0; d < 6; d++) {
          const df = d / 5;
          const dx = v.x + v.facingSign * (14 + df * localRadius * (0.45 + 0.55 * t));
          const dy = v.groundY - 3 - Math.sin(df * Math.PI) * (9 + t * 14);
          const dr = (3.2 + (d % 3) * 1.4) * (1 - t * 0.65);
          c.fillStyle = d % 2 === 0 ? (v.color || '#cbd5e1') : '#94a3b8';
          c.beginPath();
          c.arc(dx, dy, Math.max(0.8, dr), 0, Math.PI * 2);
          c.fill();
        }
      } else if (v.type === 'physical_cross_snap') {
        // Normal-State (VFX-free martial arts) Cross punch: sharp kinetic air-compression cone & crisp white knuckle snap lines
        c.globalCompositeOperation = 'source-over';
        const reachLen = Math.max(v.width * 0.56, Math.min(220, (v.reachPx || 96) * 0.82));
        const fistX = v.x + v.facingSign * reachLen * Math.min(1, 0.35 + t * 0.75);
        const fistY = v.groundY - v.height * 0.63;

        // Crisp kinetic air-shear lines
        c.strokeStyle = 'rgba(241, 245, 249, 0.72)';
        c.lineWidth = 2.4 * (1 - t * 0.4);
        for (let l = -1; l <= 1; l++) {
          const ly = fistY + l * 9;
          c.beginPath();
          c.moveTo(v.x + v.facingSign * 18, ly);
          c.lineTo(fistX, ly);
          c.stroke();
        }
        // Compact air-snap shock ring at fist contact point
        c.strokeStyle = '#ffffff';
        c.lineWidth = 2.2 * (1 - t * 0.5);
        c.beginPath();
        c.ellipse(fistX, fistY, 7 + t * 14, 16 + t * 22, 0, 0, Math.PI * 2);
        c.stroke();
      } else if (v.type === 'ryu_ashi_barai_ki_sweep') {
        // Exceeded Ryu Sweep (Ashi Barai): full 3-space Denjin ground-wake lightning + contact Ki crescent blade
        const originX = v.originX != null ? v.originX : v.x;
        const farX = v.maxSlideX != null ? v.maxSlideX : v.x;
        const slideSpan = Math.abs(farX - originX);
        const localRadius = Math.max(v.width * 0.74, Math.min(v.width * 1.18, 148));
        const arcY = v.groundY - 12;
        const startAng = v.facingSign > 0 ? -0.88 : (Math.PI - 0.70);
        const endAng = v.facingSign > 0 ? 0.70 : (Math.PI + 0.88);

        // Full-span cobalt Denjin skid wake across traversed spaces
        if (slideSpan > 20) {
          c.strokeStyle = v.color || '#38bdf8';
          c.lineWidth = 5.2 * (1 - t * 0.38);
          c.beginPath();
          c.moveTo(originX, v.groundY - 6);
          c.lineTo(farX, v.groundY - 6);
          c.stroke();

          c.strokeStyle = '#38bdf8';
          c.lineWidth = 2.8;
          drawLightningArc(c, originX, arcY + 4, farX, arcY, 7, 10, stageClockSec * 24);
          c.strokeStyle = '#ffffff';
          c.lineWidth = 1.5;
          drawLightningArc(c, originX, arcY + 4, farX, arcY, 7, 10, stageClockSec * 24 + 2.7);
        }

        // Luminous contact Ki crescent anchored at live sliding Ryu
        c.strokeStyle = v.color || '#38bdf8';
        c.lineWidth = 8.0 * (1 - t * 0.3);
        c.beginPath();
        c.ellipse(v.x + v.facingSign * 22, arcY, localRadius, 24, 0, startAng, endAng);
        c.stroke();

        c.strokeStyle = '#ffffff';
        c.lineWidth = 3.2;
        c.beginPath();
        c.ellipse(v.x + v.facingSign * 22, arcY, localRadius * 0.94, 17, 0, startAng, endAng);
        c.stroke();

        const tipX = v.x + v.facingSign * (22 + localRadius * 0.95);
        c.strokeStyle = '#38bdf8';
        c.lineWidth = 2.6;
        drawLightningArc(c, v.x, arcY, tipX, arcY - 6, 5, 8, stageClockSec * 26);
      } else if (v.type === 'ken_flare_fire_sweep') {
        // Exceeded Ken Sweep: scorching 3-space ember skid ribbon + 360° breakdance fire flare ring at live contact zone
        const originX = v.originX != null ? v.originX : v.x;
        const farX = v.maxSlideX != null ? v.maxSlideX : v.x;
        const slideSpan = Math.abs(farX - originX);
        const localRadius = Math.max(v.width * 0.78, Math.min(v.width * 1.24, 156));
        const arcY = v.groundY - 11;

        // Scorching crimson-and-gold skid fire ribbon from origin tile to contact zone
        if (slideSpan > 20) {
          c.strokeStyle = v.color || '#ff5f38';
          c.lineWidth = 7.2 * (1 - t * 0.35);
          c.beginPath();
          c.moveTo(originX, v.groundY - 5);
          c.lineTo(farX, v.groundY - 5);
          c.stroke();

          c.strokeStyle = v.accent || '#fde047';
          c.lineWidth = 2.8 * (1 - t * 0.4);
          c.beginPath();
          c.moveTo(originX, v.groundY - 6);
          c.lineTo(farX, v.groundY - 6);
          c.stroke();

          const trailEmbers = Math.min(12, Math.max(5, Math.round(slideSpan / 38)));
          for (let te = 0; te < trailEmbers; te++) {
            const ef = te / Math.max(1, trailEmbers - 1);
            const ex = originX + (farX - originX) * ef;
            const ey = v.groundY - 6 - t * (16 + (te % 4) * 9) - Math.sin(ef * Math.PI * 3 + t * 8) * 5;
            c.fillStyle = te % 2 === 0 ? '#fde047' : '#ff4d2e';
            c.beginPath();
            c.arc(ex, ey, Math.max(1.2, 3.6 * (1 - t * 0.55)), 0, Math.PI * 2);
            c.fill();
          }
        }

        // Full 360° floor-flare fire vortex ellipse tracking Ken's spinning body at contact
        c.strokeStyle = v.color || '#ff5f38';
        c.lineWidth = 8.5 * (1 - t * 0.28);
        c.beginPath();
        c.ellipse(v.x + v.facingSign * 18, arcY, localRadius, 26, 0, 0, Math.PI * 2);
        c.stroke();

        c.strokeStyle = v.accent || '#fde047';
        c.lineWidth = 3.6;
        c.beginPath();
        c.ellipse(v.x + v.facingSign * 18, arcY, localRadius * 0.90, 18, 0, 0, Math.PI * 2);
        c.stroke();

        // Orbiting flame tongues & flying cinders around Ken's flare spin
        for (let e = 0; e < 10; e++) {
          const ang = (e / 10) * Math.PI * 2 + t * 5.6 * v.facingSign;
          const ex = v.x + v.facingSign * 18 + Math.cos(ang) * localRadius * (0.68 + 0.32 * t);
          const ey = arcY + Math.sin(ang) * 22 - t * 18;
          c.fillStyle = e % 2 === 0 ? '#fde047' : '#ff4d2e';
          c.beginPath();
          c.arc(ex, ey, 3.8 * (1 - t * 0.5), 0, Math.PI * 2);
          c.fill();
        }
      } else if (v.type === 'ryu_denjin_cross_lance') {
        // Exceeded Ryu Cross: high-speed cobalt-white Denjin shock-lance & crackling electric cross impact
        const reachLen = Math.max(v.width * 0.68, Math.min(280, (v.reachPx || 110) * 0.92));
        const fistY = v.groundY - v.height * 0.63;
        const endX = v.x + v.facingSign * reachLen;

        c.strokeStyle = v.color || '#38bdf8';
        c.lineWidth = 7.5 * (1 - t * 0.35);
        c.beginPath();
        c.moveTo(v.x + v.facingSign * 14, fistY);
        c.lineTo(endX, fistY);
        c.stroke();

        c.strokeStyle = '#ffffff';
        c.lineWidth = 3.0;
        c.beginPath();
        c.moveTo(v.x + v.facingSign * 14, fistY);
        c.lineTo(endX, fistY);
        c.stroke();

        drawLightningArc(c, v.x + v.facingSign * 16, fistY - 8, endX, fistY + 6, 6, 10, stageClockSec * 28);
        c.strokeStyle = '#38bdf8';
        c.lineWidth = 3.0;
        c.beginPath();
        c.ellipse(endX, fistY, 12 + t * 24, 26 + t * 34, 0, 0, Math.PI * 2);
        c.stroke();
      } else if (v.type === 'ken_crimson_cross_whip') {
        // Exceeded Ken Cross: blazing crimson-and-gold flame whip slash + explosive ember burst at fist reach
        const reachLen = Math.max(v.width * 0.72, Math.min(290, (v.reachPx || 115) * 0.94));
        const fistY = v.groundY - v.height * 0.65;
        const endX = v.x + v.facingSign * reachLen;

        c.strokeStyle = v.color || '#ff5f38';
        c.lineWidth = 8.0 * (1 - t * 0.32);
        c.beginPath();
        c.moveTo(v.x + v.facingSign * 12, fistY + 12);
        c.quadraticCurveTo(v.x + v.facingSign * reachLen * 0.55, fistY - 22, endX, fistY);
        c.stroke();

        c.strokeStyle = v.accent || '#fde047';
        c.lineWidth = 3.4;
        c.beginPath();
        c.moveTo(v.x + v.facingSign * 12, fistY + 10);
        c.quadraticCurveTo(v.x + v.facingSign * reachLen * 0.55, fistY - 18, endX, fistY);
        c.stroke();

        const fGrad = c.createRadialGradient(endX, fistY, 2, endX, fistY, 22 + t * 28);
        fGrad.addColorStop(0, '#ffffff');
        fGrad.addColorStop(0.4, '#fde047');
        fGrad.addColorStop(0.75, '#ff4d2e');
        fGrad.addColorStop(1, 'rgba(255, 77, 46, 0)');
        c.fillStyle = fGrad;
        c.beginPath();
        c.arc(endX, fistY, 22 + t * 28, 0, Math.PI * 2);
        c.fill();
      } else if (v.type === 'ken_backflip_fire_wheel') {
        // Exceeded Ken Cross Retreat (After: Retreat 3 backflip): airborne flaming somersault wheel
        const cy = v.groundY - v.height * 0.48;
        const r = v.width * (0.44 + 0.14 * Math.sin(t * Math.PI));
        c.strokeStyle = v.color || '#ff5f38';
        c.lineWidth = 5.5 * (1 - t * 0.35);
        c.beginPath();
        c.arc(v.x, cy, r, 0, Math.PI * 2);
        c.stroke();

        c.strokeStyle = v.accent || '#fde047';
        c.lineWidth = 2.4;
        c.beginPath();
        c.arc(v.x, cy, r * 0.84, 0, Math.PI * 2);
        c.stroke();
      } else if (v.type === 'ryu_backdash_ki_wake') {
        // Exceeded Ryu Cross Retreat (After: Retreat 3 backdash): cobalt-white vacuum wake
        const cy = v.groundY - v.height * 0.42;
        c.strokeStyle = v.color || '#38bdf8';
        c.lineWidth = 3.6 * (1 - t * 0.4);
        c.beginPath();
        c.ellipse(v.x + v.facingSign * 18, cy, v.width * (0.38 + t * 0.25), v.height * 0.36, 0, 0, Math.PI * 2);
        c.stroke();
      } else if (v.type === 'ryu_hadoken_charge' || v.type === 'ken_hadoken_charge' || v.type === 'ryu_metsu_charge') {
        // ============================================================
        // HAND-ANCHORED HADOKEN & METSU HADOKEN CHARGE VORTEX (Reveal Phase)
        // ============================================================
        const ff = v.followPid && fighters[v.followPid] && fighters[v.followPid].active ? fighters[v.followPid] : null;
        const palmPt = ff ? getFighterPalmPoint(ff, null, 0) : { x: v.x + v.facingSign * v.width * 0.14, y: v.groundY - v.height * 0.56 };
        const px = palmPt.x;
        const py = palmPt.y;
        emitHadokenChargeParticles(v, px, py, dt);
        const build = Math.min(1, t * 1.65);
        const pulse = 0.88 + 0.22 * Math.sin(stageClockSec * 36 + v.seed);
        c.globalAlpha = Math.min(1, 0.35 + build * 0.65) * (t > 0.88 ? Math.max(0.25, (1 - t) / 0.12) : 1);

        if (v.type === 'ryu_metsu_charge') {
          // Ryu Metsu Charge: Intense dark-indigo/cobalt vacuum pull + crackling Denjin arcs + floor shock tremor
          const coreR = (14 + build * 26) * pulse;
          const halo = c.createRadialGradient(px, py, 3, px, py, coreR * 2.4);
          halo.addColorStop(0, '#ffffff');
          halo.addColorStop(0.28, '#e0e7ff');
          halo.addColorStop(0.55, '#6366f1');
          halo.addColorStop(0.82, 'rgba(56, 189, 248, 0.48)');
          halo.addColorStop(1, 'rgba(79, 70, 229, 0)');
          c.fillStyle = halo;
          c.beginPath();
          c.arc(px, py, coreR * 2.4, 0, Math.PI * 2);
          c.fill();

          // Converging inward vacuum streams pulled toward Ryu's clenched palms
          for (let k = 0; k < 10; k++) {
            const ang = (k / 10) * Math.PI * 2 + stageClockSec * 4.2;
            const pullFrac = (1 - ((stageClockSec * 2.6 + k * 0.17) % 1.0));
            const rOuter = coreR * (1.2 + pullFrac * 3.1);
            const rInner = Math.max(4, rOuter - 26);
            c.strokeStyle = k % 2 === 0 ? '#a5b4fc' : '#38bdf8';
            c.lineWidth = 2.4;
            c.beginPath();
            c.moveTo(px + Math.cos(ang) * rOuter, py + Math.sin(ang) * rOuter);
            c.lineTo(px + Math.cos(ang + 0.18) * rInner, py + Math.sin(ang + 0.18) * rInner);
            c.stroke();
          }

          // Containment shock rings shrinking inward
          c.strokeStyle = '#e0e7ff';
          c.lineWidth = 2.6;
          c.beginPath();
          c.arc(px, py, coreR * (1.6 - 0.5 * ((stageClockSec * 3.2) % 1)), 0, Math.PI * 2);
          c.stroke();

          // Denjin lightning arcs crackling between palms, torso, and stone ground
          for (let la = 0; la < 3; la++) {
            const targetX = la === 2 ? (v.x + (Math.sin(stageClockSec * 19) * 32)) : (px + Math.cos(stageClockSec * 14 + la * 2.5) * 64);
            const targetY = la === 2 ? (v.groundY - 4) : (py + Math.sin(stageClockSec * 14 + la * 2.5) * 58);
            c.strokeStyle = la === 0 ? '#ffffff' : '#818cf8';
            c.lineWidth = la === 0 ? 2.4 : 2.0;
            drawLightningArc(c, px, py, targetX, targetY, 5, 11, stageClockSec * 34 + la * 6);
          }

          // Ground pressure ring beneath Ryu's braced feet
          c.strokeStyle = 'rgba(129, 140, 248, 0.72)';
          c.lineWidth = 3.0;
          c.beginPath();
          c.ellipse(v.x, v.groundY - 4, v.width * (0.48 + build * 0.28), 11, 0, 0, Math.PI * 2);
          c.stroke();
        } else if (v.type === 'ken_hadoken_charge') {
          // Ken Hip-Coiled Charge: Swirling crimson-orange-gold flame orb & rising embers right at Ken's hip!
          const blaze = v.blazeCharged ? 1.28 : 1.0;
          const coreR = (11 + build * 18) * pulse * blaze;
          const fHalo = c.createRadialGradient(px, py, 2, px, py, coreR * 2.1);
          fHalo.addColorStop(0, '#ffffff');
          fHalo.addColorStop(0.30, '#fde047');
          fHalo.addColorStop(0.62, '#ff5a1f');
          fHalo.addColorStop(1, 'rgba(220, 38, 38, 0)');
          c.fillStyle = fHalo;
          c.beginPath();
          c.arc(px, py, coreR * 2.1, 0, Math.PI * 2);
          c.fill();

          // Flickering mini flame tongues licking upward off Ken's hip-coiled palms
          for (let fl = 0; fl < 5; fl++) {
            const ang = -Math.PI * 0.5 + (fl - 2) * 0.55 + Math.sin(stageClockSec * 28 + fl) * 0.22;
            const len = coreR * (1.2 + 0.65 * Math.sin(stageClockSec * 32 + fl * 1.8));
            c.fillStyle = fl % 2 === 0 ? 'rgba(253, 224, 71, 0.85)' : 'rgba(255, 77, 26, 0.78)';
            c.beginPath();
            c.moveTo(px + Math.cos(ang - 0.35) * coreR * 0.45, py + Math.sin(ang - 0.35) * coreR * 0.45);
            c.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
            c.lineTo(px + Math.cos(ang + 0.35) * coreR * 0.45, py + Math.sin(ang + 0.35) * coreR * 0.45);
            c.closePath();
            c.fill();
          }

          // Swirling ember sparks orbiting Ken's hands
          for (let em = 0; em < 8; em++) {
            const eAng = stageClockSec * 9.5 + (em * Math.PI * 2) / 8;
            const er = coreR * (0.95 + 0.55 * Math.sin(stageClockSec * 12 + em));
            c.fillStyle = em % 2 === 0 ? '#fde047' : '#ff4d1a';
            c.beginPath();
            c.arc(px + Math.cos(eAng) * er, py + Math.sin(eAng) * er - build * 8, 2.6, 0, Math.PI * 2);
            c.fill();
          }
        } else {
          // Ryu Hadoken Charge: Disciplined, centered cobalt-cyan ki sphere gathering between cupped palms
          const denjin = v.denjinCharged ? 1.2 : 1.0;
          const coreR = (10 + build * 17) * pulse * denjin;
          const kiHalo = c.createRadialGradient(px, py, 2, px, py, coreR * 2.0);
          kiHalo.addColorStop(0, '#ffffff');
          kiHalo.addColorStop(0.32, '#e0f2fe');
          kiHalo.addColorStop(0.62, '#38bdf8');
          kiHalo.addColorStop(1, 'rgba(2, 132, 199, 0)');
          c.fillStyle = kiHalo;
          c.beginPath();
          c.arc(px, py, coreR * 2.0, 0, Math.PI * 2);
          c.fill();

          // Clean laminar inward ki rings
          for (let rIdx = 0; rIdx < 2; rIdx++) {
            const ang = stageClockSec * 11 + rIdx * Math.PI;
            c.strokeStyle = rIdx === 0 ? '#ffffff' : '#38bdf8';
            c.lineWidth = 2.4;
            c.beginPath();
            c.arc(px, py, coreR * (1.1 + rIdx * 0.35), ang, ang + 1.8);
            c.stroke();
          }

          if (v.denjinCharged) {
            c.strokeStyle = '#e0f2fe';
            c.lineWidth = 2.0;
            drawLightningArc(c, px - coreR * 1.4, py - coreR * 0.8, px + coreR * 1.4, py + coreR * 0.8, 4, 9, stageClockSec * 36);
          }
        }
      } else if (v.type === 'ryu_hadoken_muzzle' || v.type === 'ken_hadoken_muzzle' || v.type === 'ryu_metsu_muzzle') {
        // ============================================================
        // MUZZLE LAUNCH SHOCKWAVE (Pre-release Charge -> Crisp Launch Burst)
        // ============================================================
        const ff = v.followPid && fighters[v.followPid] && fighters[v.followPid].active ? fighters[v.followPid] : null;
        const relSec = v.releaseAtSec || 0;
        const preRelease = v.elapsed < relSec;

        if (preRelease) {
          // Final peak compression flash right between palms before release!
          const preT = Math.min(1, v.elapsed / Math.max(0.02, relSec));
          const palmPt = ff ? getFighterPalmPoint(ff, null, 0) : { x: v.x + v.facingSign * v.width * 0.14, y: v.groundY - v.height * 0.56 };
          const isMetsu = v.type === 'ryu_metsu_muzzle';
          const isKenM = v.type === 'ken_hadoken_muzzle';
          const compR = (isMetsu ? 34 : 22) * (0.65 + 0.55 * preT);
          const cg = c.createRadialGradient(palmPt.x, palmPt.y, 2, palmPt.x, palmPt.y, compR * 1.8);
          cg.addColorStop(0, '#ffffff');
          cg.addColorStop(0.4, isMetsu ? '#818cf8' : (isKenM ? '#fde047' : '#38bdf8'));
          cg.addColorStop(1, 'rgba(0,0,0,0)');
          c.globalAlpha = 0.95;
          c.fillStyle = cg;
          c.beginPath();
          c.arc(palmPt.x, palmPt.y, compR * 1.8, 0, Math.PI * 2);
          c.fill();
          if (isMetsu) {
            c.strokeStyle = '#e0e7ff';
            c.lineWidth = 2.6;
            drawLightningArc(c, palmPt.x - 42, palmPt.y - 34, palmPt.x + 42, palmPt.y + 34, 5, 11, stageClockSec * 42);
            drawLightningArc(c, palmPt.x, palmPt.y, v.x, v.groundY - 4, 5, 12, stageClockSec * 38 + 5);
          }
        } else {
          const postT = Math.min(1, (v.elapsed - relSec) / Math.max(0.08, v.duration - relSec));
          const castFrame = ff && (ff.charKey === 'ryu' || ff.charKey === 'ken') ? 'hadoken_cast' : null;
          const palmPt = ff ? getFighterPalmPoint(ff, castFrame, 0.02) : { x: v.x + v.facingSign * v.width * 0.42, y: v.groundY - v.height * 0.70 };
          const mx = palmPt.x;
          const my = palmPt.y;
          const fade = Math.max(0, 1 - postT);
          c.globalAlpha = fade;

          if (v.type === 'ryu_metsu_muzzle') {
            // Colossal triple-ring cobalt-violet muzzle blast + ground dust shear
            for (let mr = 0; mr < 3; mr++) {
              const expand = postT * (48 + mr * 26);
              c.strokeStyle = mr === 0 ? '#ffffff' : (mr === 1 ? '#38bdf8' : '#818cf8');
              c.lineWidth = (6.5 - mr * 1.6) * fade;
              c.beginPath();
              c.ellipse(mx + v.facingSign * (mr * 14), my, 12 + expand * 0.34, 34 + expand * 1.05, 0, 0, Math.PI * 2);
              c.stroke();
            }
            // Forward muzzle flash cone
            const mGrad = c.createRadialGradient(mx, my, 4, mx, my, 74 * (1 - postT * 0.3));
            mGrad.addColorStop(0, '#ffffff');
            mGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.78)');
            mGrad.addColorStop(1, 'rgba(99, 102, 241, 0)');
            c.fillStyle = mGrad;
            c.beginPath();
            c.arc(mx, my, 74 * (1 - postT * 0.3), 0, Math.PI * 2);
            c.fill();

            // Violent recoil ground dust shear behind Ryu's planted feet
            c.strokeStyle = '#bae6fd';
            c.lineWidth = 3.2 * fade;
            for (let ds = 0; ds < 4; ds++) {
              const dx0 = v.x - v.facingSign * (14 + ds * 18 + postT * 46);
              c.beginPath();
              c.moveTo(dx0, v.groundY - 4 - ds * 4);
              c.lineTo(dx0 - v.facingSign * 34, v.groundY - 12 - ds * 6);
              c.stroke();
            }
          } else if (v.type === 'ken_hadoken_muzzle') {
            // Explosive fiery Shoto muzzle blast cone + radial ember burst
            const blaze = v.blazeCharged ? 1.25 : 1.0;
            const kGrad = c.createRadialGradient(mx, my, 3, mx, my, 54 * blaze * (0.6 + postT * 0.6));
            kGrad.addColorStop(0, '#ffffff');
            kGrad.addColorStop(0.35, '#fde047');
            kGrad.addColorStop(0.70, 'rgba(255, 77, 26, 0.75)');
            kGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
            c.fillStyle = kGrad;
            c.beginPath();
            c.arc(mx, my, 54 * blaze * (0.6 + postT * 0.6), 0, Math.PI * 2);
            c.fill();

            // Fiery muzzle shock ring
            c.strokeStyle = '#fde047';
            c.lineWidth = 4.2 * fade;
            c.beginPath();
            c.ellipse(mx, my, 8 + postT * 16, 22 + postT * 44 * blaze, 0, 0, Math.PI * 2);
            c.stroke();

            // Spraying hot embers off Ken's flared palms
            for (let se = 0; se < 10; se++) {
              const ang = (se - 4.5) * 0.26;
              const dist = 16 + postT * (78 * blaze + (se % 3) * 18);
              const ex = mx + v.facingSign * Math.cos(ang) * dist;
              const ey = my + Math.sin(ang) * dist - postT * 12;
              c.fillStyle = se % 2 === 0 ? '#fde047' : '#ff5a1f';
              c.beginPath();
              c.arc(ex, ey, Math.max(1.4, 3.6 * fade), 0, Math.PI * 2);
              c.fill();
            }
          } else {
            // Crisp Ansatsuken cobalt-white vacuum ring + disciplined ki burst
            const denjin = v.denjinCharged ? 1.22 : 1.0;
            const rGrad = c.createRadialGradient(mx, my, 2, mx, my, 46 * denjin * (0.55 + postT * 0.55));
            rGrad.addColorStop(0, '#ffffff');
            rGrad.addColorStop(0.40, '#7dd3fc');
            rGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
            c.fillStyle = rGrad;
            c.beginPath();
            c.arc(mx, my, 46 * denjin * (0.55 + postT * 0.55), 0, Math.PI * 2);
            c.fill();

            for (let rr = 0; rr < 2; rr++) {
              c.strokeStyle = rr === 0 ? '#ffffff' : '#38bdf8';
              c.lineWidth = (3.8 - rr * 1.4) * fade;
              c.beginPath();
              c.ellipse(mx + v.facingSign * rr * 10, my, 7 + postT * (14 + rr * 8), 20 + postT * (38 + rr * 16) * denjin, 0, 0, Math.PI * 2);
              c.stroke();
            }
            if (v.denjinCharged) {
              c.strokeStyle = '#e0f2fe';
              c.lineWidth = 2.2 * fade;
              drawLightningArc(c, mx - v.facingSign * 12, my - 26, mx + v.facingSign * 28, my + 24, 5, 10, stageClockSec * 40);
            }
          }
        }
      } else if (v.type === 'ryu_hadoken_impact' || v.type === 'ken_hadoken_impact' || v.type === 'ryu_metsu_impact') {
        // ============================================================
        // LORE-MATCHED PROJECTILE ARRIVAL DETONATIONS
        // ============================================================
        const ix = v.x;
        const iy = v.y;
        const fade = Math.max(0, 1 - t);
        c.globalAlpha = fade;

        if (v.type === 'ryu_metsu_impact') {
          // Cataclysmic Vertical Incandescent Plasma Eruption Pillar + Multi-Ring Denjin Detonation
          const pillarW = (54 + t * 52) * Math.max(0.25, 1 - t * 0.55);
          const pillarH = 260 + t * 140;
          const pGrad = c.createLinearGradient(ix - pillarW, iy, ix + pillarW, iy);
          pGrad.addColorStop(0, 'rgba(99, 102, 241, 0)');
          pGrad.addColorStop(0.24, 'rgba(99, 102, 241, 0.72)');
          pGrad.addColorStop(0.42, 'rgba(56, 189, 248, 0.92)');
          pGrad.addColorStop(0.50, '#ffffff');
          pGrad.addColorStop(0.58, 'rgba(56, 189, 248, 0.92)');
          pGrad.addColorStop(0.76, 'rgba(99, 102, 241, 0.72)');
          pGrad.addColorStop(1, 'rgba(99, 102, 241, 0)');
          c.fillStyle = pGrad;
          c.fillRect(ix - pillarW, v.groundY - pillarH, pillarW * 2, pillarH + 6);

          const blastR = 54 + t * 155;
          const bGrad = c.createRadialGradient(ix, iy, 8, ix, iy, blastR);
          bGrad.addColorStop(0, '#ffffff');
          bGrad.addColorStop(0.28, '#e0e7ff');
          bGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.88)');
          bGrad.addColorStop(0.80, 'rgba(99, 102, 241, 0.58)');
          bGrad.addColorStop(1, 'rgba(79, 70, 229, 0)');
          c.fillStyle = bGrad;
          c.beginPath();
          c.arc(ix, iy, blastR, 0, Math.PI * 2);
          c.fill();

          // Expanding thick luminous plasma shockwave rings
          for (let sr = 0; sr < 3; sr++) {
            c.strokeStyle = sr === 0 ? '#ffffff' : (sr === 1 ? '#38bdf8' : '#818cf8');
            c.lineWidth = (9.5 - sr * 2.2) * fade;
            c.beginPath();
            c.ellipse(ix, iy, (28 + t * (96 + sr * 34)) * 0.72, 38 + t * (128 + sr * 38), 0, 0, Math.PI * 2);
            c.stroke();
          }

          // Radial plasma flare rays
          for (let ray = 0; ray < 12; ray++) {
            const ang = (ray / 12) * Math.PI * 2 + v.seed;
            const rLen = 48 + t * 145;
            c.strokeStyle = ray % 2 === 0 ? '#ffffff' : '#38bdf8';
            c.lineWidth = (5.0 - t * 2.8);
            c.beginPath();
            c.moveTo(ix + Math.cos(ang) * 16, iy + Math.sin(ang) * 16);
            c.lineTo(ix + Math.cos(ang) * rLen, iy + Math.sin(ang) * rLen);
            c.stroke();
          }

          // Violent Denjin lightning cage crackling around impact
          for (let lc = 0; lc < 5; lc++) {
            const a1 = lc * 1.25 + stageClockSec * 8;
            const a2 = a1 + 2.1;
            const cr = 36 + t * 82;
            c.strokeStyle = lc % 2 === 0 ? '#ffffff' : '#a5b4fc';
            c.lineWidth = 3.2 * fade;
            drawLightningArc(c, ix + Math.cos(a1) * cr, iy + Math.sin(a1) * cr, ix + Math.cos(a2) * cr, iy + Math.sin(a2) * cr, 5, 16, stageClockSec * 36 + lc * 5);
          }

          // Ground shock ring at defender's feet
          c.strokeStyle = '#38bdf8';
          c.lineWidth = 6.0 * fade;
          c.beginPath();
          c.ellipse(ix, v.groundY - 4, 34 + t * 135, 12 + t * 20, 0, 0, Math.PI * 2);
          c.stroke();
        } else if (v.type === 'ken_hadoken_impact') {
          // Explosive Fiery Inferno Detonation: crimson-orange-gold bloom, jagged flame bursts, rising embers
          const blaze = v.blazeCharged ? 1.28 : 1.0;
          const blastR = (32 + t * 88) * blaze;
          const fGrad = c.createRadialGradient(ix, iy, 4, ix, iy, blastR);
          fGrad.addColorStop(0, '#ffffff');
          fGrad.addColorStop(0.30, '#fde047');
          fGrad.addColorStop(0.62, 'rgba(255, 77, 26, 0.85)');
          fGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
          c.fillStyle = fGrad;
          c.beginPath();
          c.arc(ix, iy, blastR, 0, Math.PI * 2);
          c.fill();

          // Jagged radial flame tongues exploding outward
          for (let jf = 0; jf < 8; jf++) {
            const ang = (jf / 8) * Math.PI * 2 + v.seed * 0.5;
            const rTip = (34 + t * 82) * blaze;
            c.fillStyle = jf % 2 === 0 ? 'rgba(253, 224, 71, 0.88)' : 'rgba(255, 77, 26, 0.82)';
            c.beginPath();
            c.moveTo(ix + Math.cos(ang - 0.18) * 16, iy + Math.sin(ang - 0.18) * 16);
            c.lineTo(ix + Math.cos(ang) * rTip, iy + Math.sin(ang) * rTip);
            c.lineTo(ix + Math.cos(ang + 0.18) * 16, iy + Math.sin(ang + 0.18) * 16);
            c.closePath();
            c.fill();
          }

          // Shower of glowing embers bursting & rising
          for (let em = 0; em < 14; em++) {
            const ang = (em / 14) * Math.PI * 2 + v.seed;
            const dist = 16 + t * (92 * blaze + (em % 3) * 18);
            c.fillStyle = em % 3 === 0 ? '#ffffff' : (em % 2 === 0 ? '#fde047' : '#ff5a1f');
            c.beginPath();
            c.arc(ix + Math.cos(ang) * dist, iy + Math.sin(ang) * dist - t * 26, Math.max(1.5, 4.2 * fade), 0, Math.PI * 2);
            c.fill();
          }
        } else {
          // Ryu Hadoken Impact: Crisp concentric Ansatsuken cobalt-cyan shock rings + radial ki splash (+ Denjin arcs)
          const denjin = v.denjinCharged ? 1.24 : 1.0;
          const blastR = (28 + t * 78) * denjin;
          const kGrad = c.createRadialGradient(ix, iy, 4, ix, iy, blastR);
          kGrad.addColorStop(0, '#ffffff');
          kGrad.addColorStop(0.32, '#e0f2fe');
          kGrad.addColorStop(0.64, 'rgba(56, 189, 248, 0.80)');
          kGrad.addColorStop(1, 'rgba(2, 132, 199, 0)');
          c.fillStyle = kGrad;
          c.beginPath();
          c.arc(ix, iy, blastR, 0, Math.PI * 2);
          c.fill();

          for (let kr = 0; kr < 2; kr++) {
            c.strokeStyle = kr === 0 ? '#ffffff' : '#38bdf8';
            c.lineWidth = (5.0 - kr * 1.8) * fade;
            c.beginPath();
            c.arc(ix, iy, (18 + t * (62 + kr * 26)) * denjin, 0, Math.PI * 2);
            c.stroke();
          }

          for (let sp = 0; sp < 8; sp++) {
            const ang = (sp / 8) * Math.PI * 2 + v.seed;
            const d0 = 14 + t * 22;
            const d1 = 30 + t * 76 * denjin;
            c.strokeStyle = sp % 2 === 0 ? '#ffffff' : '#7dd3fc';
            c.lineWidth = 2.6 * fade;
            c.beginPath();
            c.moveTo(ix + Math.cos(ang) * d0, iy + Math.sin(ang) * d0);
            c.lineTo(ix + Math.cos(ang) * d1, iy + Math.sin(ang) * d1);
            c.stroke();
          }

          if (v.denjinCharged) {
            for (let da = 0; da < 2; da++) {
              c.strokeStyle = da === 0 ? '#ffffff' : '#bae6fd';
              c.lineWidth = 2.4 * fade;
              drawLightningArc(c, ix - 42, iy - 32 + da * 56, ix + 42, iy + 32 - da * 56, 5, 12, stageClockSec * 38 + da * 6);
            }
          }
        }
      } else if (v.type === 'ga_weapon_slash') {
        // ============================================================
        // GOLDEN AXE WEAPON SLASH: High-Energy Arcade Crescent Blade Smear (Anchored on Strike Frame!)
        // ============================================================
        const ff = v.followPid ? fighters[v.followPid] : null;
        const activeFk = (ff && ff.active) ? getFighterActiveFrameKey(ff) : null;
        const stillWindingUp = !!(
          v.holdAtT == null &&
          v._slashStartElapsed == null &&
          ff && ff.active &&
          (activeFk === 'coil_low' || activeFk === 'recoil_guard') &&
          v.elapsed < v.duration * 0.78
        );
        if (!stillWindingUp) {
          if (v._slashStartElapsed == null) {
            v._slashStartElapsed = v.holdAtT != null ? 0 : v.elapsed;
          }
          const sDur = Math.max(0.14, v.duration - v._slashStartElapsed);
          const st = Math.max(0, Math.min(1, (v.elapsed - v._slashStartElapsed) / sDur));
          const fade = Math.max(0, 1 - Math.pow(st, 1.45) * 0.94);
          const wipe = Math.min(1, 0.45 + st * 5.2);
          const intensity = v.visualIntensity != null ? v.visualIntensity : (v.isExceeded ? 1.15 : 0.85);
          const isLow = v.style === 'low_weapon_sweep';
          const isOverhead = v.style === 'axe_overhead' || v.style === 'golden_axe_cleave';
          const isLunge = v.style === 'longsword_lunge' || v.style === 'longsword_cast';
          const lungeX = (ff && ff.active) ? computeFighterLungeOffsetX(ff) : 0;
          const hopY = (ff && ff.active) ? computeCurrentHopY(ff) : 0;
          const dir = (ff && ff.active) ? ff.facingSign : v.facingSign;
          const tipPt = (ff && ff.active) ? getFighterSocketPoint(ff, 'weaponTip', activeFk, null) : null;
          const baseX = (ff && ff.active) ? (ff.x + lungeX) : v.x;
          const baseGY = (ff && ff.active) ? (ff.groundY + hopY) : v.groundY;
          const reachRadius = Math.max(
            isLunge ? 88 : 96,
            Math.min(188, Math.max(v.height * 0.62, (v.reachPx || 140) * 0.66))
          );
          const rx = reachRadius * (0.86 + 0.18 * wipe);
          const ry = isLow ? 34 : (isOverhead ? v.height * 0.44 : (isLunge ? v.height * 0.28 : v.height * 0.44));
          const cx = tipPt
            ? (tipPt.x - dir * rx * 0.66)
            : (baseX + dir * (isLunge ? 42 : 26));
          const cy = isLow
            ? (baseGY - 24)
            : (isOverhead
              ? (baseGY - v.height * 0.44)
              : (tipPt ? tipPt.y : (baseGY - v.height * 0.52)));
          const fullA0 = dir > 0
            ? (isOverhead ? -1.48 : -1.12)
            : (isOverhead ? Math.PI - 0.56 : Math.PI - 0.92);
          const fullA1 = dir > 0
            ? (isOverhead ? 0.56 : 0.92)
            : (isOverhead ? Math.PI + 1.48 : Math.PI + 1.12);
          const sweepA0 = dir > 0 ? fullA0 : (fullA1 - (fullA1 - fullA0) * wipe);
          const sweepA1 = dir > 0 ? (fullA0 + (fullA1 - fullA0) * wipe) : fullA1;

          // 1. Filled tapered arcade crescent smear body (gives unmistakable blade motion volume)
          const steps = 16;
          const outerThick = (isOverhead ? 34 : 24) * (0.78 + 0.34 * intensity) * (0.55 + 0.45 * fade);
          c.save();
          c.globalCompositeOperation = 'lighter';
          c.beginPath();
          for (let si = 0; si <= steps; si++) {
            const frac = si / steps;
            const ang = sweepA0 + (sweepA1 - sweepA0) * frac;
            const ox = cx + Math.cos(ang) * (rx + outerThick * 0.35);
            const oy = cy + Math.sin(ang) * (ry + outerThick * 0.35);
            if (si === 0) c.moveTo(ox, oy);
            else c.lineTo(ox, oy);
          }
          for (let si = steps; si >= 0; si--) {
            const frac = si / steps;
            const ang = sweepA0 + (sweepA1 - sweepA0) * frac;
            const taper = Math.sin(frac * Math.PI);
            const innerR = Math.max(8, rx - outerThick * (0.25 + 0.95 * taper));
            const innerRy = Math.max(6, ry - outerThick * (0.20 + 0.85 * taper));
            const ix = cx + Math.cos(ang) * innerR;
            const iy = cy + Math.sin(ang) * innerRy;
            c.lineTo(ix, iy);
          }
          c.closePath();
          c.fillStyle = v.color || '#cbd5e1';
          c.globalAlpha = fade * Math.min(0.86, 0.48 + 0.32 * intensity);
          c.fill();

          // 2. Outer blazing metallic / elemental rim stroke
          c.strokeStyle = v.color || '#cbd5e1';
          c.lineWidth = (isOverhead ? 16 : 12) * fade * (0.75 + 0.35 * intensity);
          c.lineCap = 'round';
          c.globalAlpha = fade * Math.min(1, 0.68 + 0.32 * intensity);
          c.beginPath();
          c.ellipse(cx, cy, rx, ry, 0, sweepA0, sweepA1);
          c.stroke();

          // 3. Razor-sharp white-gold leading blade glint
          c.strokeStyle = v.accent || '#ffffff';
          c.lineWidth = (isOverhead ? 6.5 : 4.8) * fade;
          c.globalAlpha = fade;
          c.beginPath();
          c.ellipse(cx + dir * 5, cy, rx * 1.02, ry * 0.98, 0, sweepA0, sweepA1);
          c.stroke();

          // 4. Secondary after-arc echo on Exceeded / heavy overhead blows
          if (v.isExceeded || isOverhead) {
            c.strokeStyle = v.accent || '#fde047';
            c.lineWidth = 3.2 * fade;
            c.globalAlpha = fade * 0.62;
            c.beginPath();
            c.ellipse(cx - dir * 10, cy, rx * 0.84, ry * 0.84, 0, sweepA0, sweepA1);
            c.stroke();
          }

          // 5. High-velocity directional blade sparks spraying off the cutting edge
          for (let sp = 0; sp < 9; sp++) {
            const frac = (sp + 0.5) / 9;
            const ang = sweepA0 + (sweepA1 - sweepA0) * frac;
            const spread = 1 + st * (0.28 + (sp % 3) * 0.12);
            const sx = cx + Math.cos(ang) * rx * spread;
            const sy = cy + Math.sin(ang) * ry * spread;
            c.fillStyle = sp % 2 === 0 ? '#ffffff' : (v.accent || '#fde047');
            c.globalAlpha = fade * 0.95;
            c.beginPath();
            c.arc(sx, sy, Math.max(1.8, (4.8 - (sp % 2) * 1.1) * fade), 0, Math.PI * 2);
            c.fill();
          }
          c.restore();
        }
      } else if (v.type === 'ga_earth_tremor') {
        // AX BATTLER SPECIAL: Ground-slam shock ring + jagged tectonic/magma fissure + target boulder eruption
        const relSec = v.releaseAtSec || 0;
        if (v.elapsed >= relSec) {
          if (!v._tremorLocked) {
            v._tremorLocked = true;
            const ff = v.casterPid && fighters[v.casterPid] && fighters[v.casterPid].active ? fighters[v.casterPid] : null;
            const opp = v.casterPid ? fighters[v.casterPid === 'p1' ? 'p2' : 'p1'] : null;
            if (ff) {
              v.facingSign = ff.facingSign;
              v.x = ff.x + computeFighterLungeOffsetX(ff) + ff.facingSign * 30;
              v.groundY = ff.groundY;
            }
            if (opp && opp.active) {
              v.targetX = opp.x;
            }
          }
          const tremorT = Math.min(1, (v.elapsed - relSec) / Math.max(0.08, v.duration - relSec));
          const fade = Math.max(0, 1 - tremorT * 0.85);
          const inten = typeof v.visualIntensity === 'number' ? v.visualIntensity : (v.isExceeded ? 1.38 : 0.86);
          const isMolten = !!v.isExceeded || inten >= 1.15;
          const tx = v.targetX != null ? v.targetX : (v.x + v.facingSign * 190);
          const gy = v.groundY - 4;
          const headX = v.x + (tx - v.x) * Math.min(1, tremorT * 2.1);

          // 1. Broadsword slam impact ring at Ax Battler's strike point
          c.strokeStyle = isMolten ? '#fde047' : '#fbbf24';
          c.lineWidth = 4.5 * fade;
          c.globalAlpha = fade * 0.90;
          c.beginPath();
          c.ellipse(v.x, gy, 24 + tremorT * 68, 8 + tremorT * 14, 0, 0, Math.PI * 2);
          c.stroke();

          // 2. Jagged ground fissure racing from broadsword point to defender
          c.strokeStyle = isMolten ? '#f97316' : '#92400e';
          c.lineWidth = (isMolten ? 9.5 : 6.8) * fade;
          c.globalAlpha = fade * (isMolten ? 0.96 : 0.88);
          drawLightningArc(c, v.x, gy, headX, gy, 8, isMolten ? 12 : 8, v.seed * 7.1);
          c.strokeStyle = isMolten ? '#fde047' : '#fbbf24';
          c.lineWidth = (isMolten ? 3.8 : 2.6) * fade;
          drawLightningArc(c, v.x, gy, headX, gy, 8, isMolten ? 12 : 8, v.seed * 7.1);

          // 3. Erupting jagged earth/basalt spires along the crack
          const spireCount = isMolten ? 7 : 6;
          for (let rk = 0; rk < spireCount; rk++) {
            const rf = (rk + 1) / spireCount;
            const rx = v.x + (headX - v.x) * rf;
            const lift = Math.sin(Math.min(1, tremorT * 2.2) * Math.PI) * ((isMolten ? 46 : 34) + (rk % 3) * 18);
            c.save();
            c.globalCompositeOperation = 'source-over';
            c.globalAlpha = fade * 0.95;
            c.fillStyle = isMolten
              ? (rk % 2 === 0 ? '#78350f' : '#ea580c')
              : (rk % 2 === 0 ? '#57534e' : '#78350f');
            c.strokeStyle = isMolten ? '#fde047' : '#fbbf24';
            c.lineWidth = isMolten ? 2.2 : 1.6;
            c.beginPath();
            c.moveTo(rx - 13, gy + 4);
            c.lineTo(rx - 3, gy - lift - 22);
            c.lineTo(rx + 14, gy + 4);
            c.closePath();
            c.fill();
            c.stroke();
            c.restore();
          }

          // 4. Target upheaval burst when fissure reaches opponent
          if (tremorT >= 0.32) {
            const hitU = Math.min(1, (tremorT - 0.32) / 0.68);
            const hFade = Math.max(0, 1 - hitU);
            c.strokeStyle = isMolten ? '#fde047' : '#f59e0b';
            c.lineWidth = 6.0 * hFade;
            c.globalAlpha = hFade * 0.92;
            c.beginPath();
            c.ellipse(tx, gy, 32 + hitU * 96, 12 + hitU * 20, 0, 0, Math.PI * 2);
            c.stroke();
            drawArcadeSmokePlume(c, tx, gy - 16, (isMolten ? 0.85 : 0.68) * Math.min(1, hitU * 2.6), hFade * 0.68, true);
          }

          if (isMolten) {
            for (let em = 0; em < 10; em++) {
              const ef = (em + 0.5) / 10;
              const ex = v.x + (headX - v.x) * ef + Math.sin(v.seed + em * 3.1) * 16;
              const ey = gy - tremorT * (64 + (em % 3) * 26);
              c.fillStyle = em % 2 === 0 ? '#fde047' : '#f97316';
              c.globalAlpha = fade * 0.90;
              c.beginPath();
              c.arc(ex, ey, Math.max(1.8, 4.2 * fade), 0, Math.PI * 2);
              c.fill();
            }
          }
        }
      } else if (v.type === 'ga_flame_ward' || v.type === 'ga_magic_potion') {
        // TYRIS SPECIALS: Protective aura around Tyris + target-reaching flame wave / arcane beam connecting with the victim
        const isPotion = v.type === 'ga_magic_potion';
        const fade = Math.max(0, 1 - t * 0.88);
        const cy = v.groundY - v.height * 0.50;
        const tx = v.targetX != null ? v.targetX : (v.x + v.facingSign * 220);
        const tgy = v.targetGroundY != null ? v.targetGroundY : v.groundY;
        const ty = tgy - (v.targetHeight || v.height) * 0.50;
        const primary = isPotion ? '#38bdf8' : '#ff4d2e';
        const accent = isPotion ? '#e0f2fe' : '#fde047';

        for (let r = 0; r < 3; r++) {
          const rt = (t + r * 0.16) % 1.0;
          c.strokeStyle = r % 2 === 0 ? primary : '#fde047';
          c.lineWidth = (4.2 - r * 0.9) * fade;
          c.globalAlpha = fade * 0.88;
          c.beginPath();
          c.ellipse(v.x, isPotion ? (v.groundY - rt * v.height * 0.95) : cy, v.width * (0.48 + rt * 0.22), isPotion ? 12 : (v.height * 0.44), 0, 0, Math.PI * 2);
          c.stroke();
        }
        for (let sp = 0; sp < 10; sp++) {
          const ang = (sp / 10) * Math.PI * 2 + stageClockSec * 6;
          const px = v.x + Math.cos(ang) * v.width * 0.54;
          const py = cy + Math.sin(ang) * v.height * 0.36 - (isPotion ? t * 44 : 0);
          c.fillStyle = sp % 2 === 0 ? '#ffffff' : (isPotion ? '#38bdf8' : '#fde047');
          c.beginPath();
          c.arc(px, py, Math.max(1.8, 4.4 * fade), 0, Math.PI * 2);
          c.fill();
        }

        // Target-reaching spell wave / arcane beam from Tyris to victim
        if (t >= 0.05 && t <= 0.86) {
          const travelU = Math.max(0, Math.min(1, (t - 0.06) / 0.32));
          const waveAlpha = t < 0.45 ? Math.min(1, (t - 0.05) / 0.10) : Math.max(0, 1 - (t - 0.45) / 0.41);
          const headX = v.x + (tx - v.x) * travelU;
          const headY = cy + (ty - cy) * travelU;

          c.strokeStyle = primary;
          c.lineWidth = (isPotion ? 8.5 : 10.5) * waveAlpha;
          c.lineCap = 'round';
          c.globalAlpha = waveAlpha * 0.82;
          c.beginPath();
          c.moveTo(v.x + v.facingSign * 16, isPotion ? cy : (v.groundY - 14));
          if (isPotion) {
            c.quadraticCurveTo((v.x + headX) * 0.5, Math.min(cy, headY) - 26, headX, headY);
          } else {
            c.quadraticCurveTo((v.x + headX) * 0.5, v.groundY - 34, headX, tgy - 16);
          }
          c.stroke();

          c.strokeStyle = accent;
          c.lineWidth = (isPotion ? 3.2 : 4.0) * waveAlpha;
          c.stroke();
        }

        // Impact detonation ring around victim on arrival
        if (t >= 0.22 && t <= 0.94) {
          const hitU = Math.max(0, Math.min(1, (t - 0.22) / 0.72));
          const hitFade = Math.max(0, 1 - hitU);
          c.strokeStyle = primary;
          c.lineWidth = 5.5 * hitFade;
          c.globalAlpha = hitFade * 0.92;
          c.beginPath();
          c.ellipse(tx, isPotion ? ty : (tgy - 16), 24 + hitU * 62, isPotion ? (24 + hitU * 52) : (12 + hitU * 22), 0, 0, Math.PI * 2);
          c.stroke();
          c.strokeStyle = '#ffffff';
          c.lineWidth = 2.4 * hitFade;
          c.beginPath();
          c.arc(tx, ty, Math.max(4, (1 - hitU * 0.4) * 34), 0, Math.PI * 2);
          c.stroke();
        }
      } else if (v.type === 'ga_volcano_eruption') {
        // ============================================================
        // AX BATTLER ULTRA (2G): VOLCANO ERUPTION — Arcade Lv4 Caldera, Magma Vein, Core Pillar, Mushroom Crown & Boulders
        // ============================================================
        drawGoldenAxeMagicPots(c, v, t);
        const fade = t > 0.78 ? Math.max(0, (1 - t) / 0.22) : 1;
        const eruptT = Math.max(0, Math.min(1, (t - 0.14) / 0.86));
        const grow = Math.min(1, eruptT * 3.2);
        const tx = v.targetX != null ? v.targetX : (v.x + v.facingSign * 220);
        const gy = v.targetGroundY != null ? v.targetGroundY : v.groundY;
        const arenaTop = boardBounds ? Math.max(16, boardBounds.top + 8) : Math.max(16, gy - 290);

        if (eruptT > 0) {
          // 0. Blazing magma conduit cracking across the floor from Ax Battler to the erupting caldera
          c.globalAlpha = fade * 0.88;
          c.strokeStyle = '#ea580c';
          c.lineWidth = 10 * fade;
          drawLightningArc(c, v.x + v.facingSign * 22, v.groundY - 3, tx, gy - 3, 8, 9, v.seed * 4.2);
          c.strokeStyle = '#fde047';
          c.lineWidth = 3.6 * fade;
          drawLightningArc(c, v.x + v.facingSign * 22, v.groundY - 3, tx, gy - 3, 8, 9, v.seed * 4.2);

          // 1. Wide bubbling yellow-gold caldera magma ring on the arena floor
          const vent = c.createRadialGradient(tx, gy - 2, 10, tx, gy - 2, 140 * grow);
          vent.addColorStop(0, '#ffffff');
          vent.addColorStop(0.32, '#fde047');
          vent.addColorStop(0.66, 'rgba(234, 88, 12, 0.90)');
          vent.addColorStop(1, 'rgba(153, 27, 27, 0)');
          c.fillStyle = vent;
          c.globalAlpha = fade * 0.96;
          c.beginPath();
          c.ellipse(tx, gy - 2, 140 * grow, 28, 0, 0, Math.PI * 2);
          c.fill();
          c.strokeStyle = '#fde047';
          c.lineWidth = 4.8 * fade;
          c.beginPath();
          c.ellipse(tx, gy - 3, 102 * grow, 20, 0, 0, Math.PI * 2);
          c.stroke();

          // 2. Vertical red-orange-white central magma core pillar
          const maxPillarH = Math.min(285, Math.max(210, gy - arenaTop - 42));
          const ch = maxPillarH * Math.sin(Math.min(1, eruptT * 1.65) * Math.PI * 0.5) * (0.93 + 0.07 * Math.sin(stageClockSec * 28));
          const cw = 58 * (0.76 + 0.34 * grow);
          const mGrad = c.createLinearGradient(tx, gy, tx, gy - ch);
          mGrad.addColorStop(0, '#ffffff');
          mGrad.addColorStop(0.24, '#fde047');
          mGrad.addColorStop(0.60, 'rgba(249, 115, 22, 0.96)');
          mGrad.addColorStop(0.88, 'rgba(185, 28, 28, 0.84)');
          mGrad.addColorStop(1, 'rgba(127, 29, 29, 0)');
          c.fillStyle = mGrad;
          c.beginPath();
          c.moveTo(tx - cw, gy);
          c.quadraticCurveTo(tx - cw * 0.62, gy - ch * 0.55, tx - cw * 0.38, gy - ch);
          c.quadraticCurveTo(tx, gy - ch * 1.08, tx + cw * 0.38, gy - ch);
          c.quadraticCurveTo(tx + cw * 0.62, gy - ch * 0.55, tx + cw, gy);
          c.closePath();
          c.fill();
          c.fillStyle = 'rgba(255, 251, 235, 0.92)';
          c.beginPath();
          c.ellipse(tx, gy - ch * 0.44, cw * 0.34, ch * 0.44, 0, 0, Math.PI * 2);
          c.fill();

          // 3. Symmetrical giant billowy grey-white mushroom smoke crown (kept cleanly in viewport)
          const crownScale = (0.72 + 0.62 * Math.min(1, eruptT * 1.6)) * (0.96 + 0.04 * Math.sin(stageClockSec * 12));
          const crownY = Math.max(arenaTop + 36, gy - ch * 0.88);
          drawArcadeSmokePlume(c, tx, crownY, crownScale, fade * 0.88, true);
          drawArcadeSmokePlume(c, tx - 56 * grow, gy - 20, 0.66 * grow, fade * 0.72, true);
          drawArcadeSmokePlume(c, tx + 56 * grow, gy - 20, 0.66 * grow, fade * 0.72, true);

          // 4. High-arcing jagged volcanic boulders + blazing embers raining outward
          for (let b = 0; b < 14; b++) {
            const ang = -Math.PI * 0.12 - (b / 13) * Math.PI * 0.76;
            const speed = 140 + (b % 4) * 48;
            const bx = tx + Math.cos(ang) * speed * eruptT;
            const by = gy - 58 + Math.sin(ang) * speed * eruptT + 250 * eruptT * eruptT;
            const br = Math.max(4.5, (11 - (b % 3) * 1.8) * fade);
            c.save();
            c.globalCompositeOperation = 'source-over';
            c.globalAlpha = fade * 0.96;
            c.fillStyle = b % 2 === 0 ? '#57534e' : '#7c2d12';
            c.strokeStyle = '#fde047';
            c.lineWidth = 1.6;
            c.beginPath();
            c.moveTo(bx - br, by);
            c.lineTo(bx - br * 0.3, by - br * 0.9);
            c.lineTo(bx + br * 0.8, by - br * 0.4);
            c.lineTo(bx + br, by + br * 0.6);
            c.lineTo(bx - br * 0.5, by + br * 0.8);
            c.closePath();
            c.fill();
            c.stroke();
            c.restore();
          }
        }
      } else if (v.type === 'ga_earthshaker') {
        // ============================================================
        // AX BATTLER ULTRA (3G): EARTHSHAKER — Full-Stage Magma Fissure, Clear-View Basalt Spires, Fireballs & Mushroom Plumes
        // ============================================================
        drawGoldenAxeMagicPots(c, v, t);
        const fade = t > 0.78 ? Math.max(0, (1 - t) / 0.22) : 1;
        const eruptT = Math.max(0, Math.min(1, (t - 0.12) / 0.88));
        const grow = Math.min(1, eruptT * 2.8);
        const tx = v.targetX != null ? v.targetX : (v.x + v.facingSign * 220);
        const gy = v.targetGroundY != null ? v.targetGroundY : v.groundY;
        const arenaTop = boardBounds ? Math.max(16, boardBounds.top + 8) : Math.max(16, gy - 290);

        if (eruptT > 0) {
          // 1. Full-stage blazing magma floor fissure tearing from in front of caster through & past defender
          const startX = v.x + v.facingSign * 64;
          const endX = tx + v.facingSign * 120;
          c.globalAlpha = fade;
          c.strokeStyle = '#ea580c';
          c.lineWidth = 20 * fade;
          drawLightningArc(c, v.x + v.facingSign * 24, gy - 3, endX, gy - 3, 12, 13, v.seed * 3.3);
          c.strokeStyle = '#fde047';
          c.lineWidth = 7.5 * fade;
          drawLightningArc(c, v.x + v.facingSign * 24, gy - 3, endX, gy - 3, 12, 13, v.seed * 3.3);

          // 2. Dense Arcade Lv3-4 yellow-orange-red ground fireballs across the fissure (clear of Ax Battler)
          for (let fb = 0; fb < 6; fb++) {
            const fx = startX + (endX - startX) * ((fb + 0.15) / 6);
            const fr = (32 + (fb % 2) * 14) * Math.min(1, eruptT * 2.4);
            const fGrad = c.createRadialGradient(fx, gy - fr * 0.55, 4, fx, gy - fr * 0.55, fr);
            fGrad.addColorStop(0, '#ffffff');
            fGrad.addColorStop(0.32, '#fde047');
            fGrad.addColorStop(0.68, 'rgba(249, 115, 22, 0.90)');
            fGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
            c.fillStyle = fGrad;
            c.globalAlpha = fade * 0.92;
            c.beginPath();
            c.arc(fx, gy - fr * 0.55, fr, 0, Math.PI * 2);
            c.fill();
          }

          // 3. 5 colossal jagged basalt rock spires bursting upward with molten rims (starting cleanly in front of Ax Battler!)
          const maxSpireH = Math.max(185, gy - arenaTop - 28);
          for (let sp = 0; sp < 5; sp++) {
            const frac = (sp + 0.25) / 5;
            const sx = startX + (endX - startX) * frac;
            const rawSpH = (128 + (sp === 2 ? 132 : (sp % 2) * 64)) * grow;
            const spH = Math.min(maxSpireH, rawSpH);
            const spW = 28 + (sp === 2 ? 18 : 8);
            const tilt = (sp - 2) * 8;

            const hGrad = c.createRadialGradient(sx, gy - spH * 0.4, 4, sx, gy - spH * 0.4, spH * 0.85);
            hGrad.addColorStop(0, 'rgba(253, 224, 71, 0.74)');
            hGrad.addColorStop(0.55, 'rgba(234, 88, 12, 0.52)');
            hGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
            c.fillStyle = hGrad;
            c.beginPath();
            c.arc(sx, gy - spH * 0.4, spH * 0.85, 0, Math.PI * 2);
            c.fill();

            c.save();
            c.globalCompositeOperation = 'source-over';
            c.globalAlpha = fade * 0.96;
            const rGrad = c.createLinearGradient(sx, gy, sx + tilt, gy - spH);
            rGrad.addColorStop(0, '#451a03');
            rGrad.addColorStop(0.55, '#78350f');
            rGrad.addColorStop(1, '#f97316');
            c.fillStyle = rGrad;
            c.strokeStyle = '#fde047';
            c.lineWidth = 2.8;
            c.beginPath();
            c.moveTo(sx - spW, gy + 2);
            c.lineTo(sx - spW * 0.48 + tilt * 0.4, gy - spH * 0.66);
            c.lineTo(sx + tilt, gy - spH);
            c.lineTo(sx + spW * 0.55 + tilt * 0.5, gy - spH * 0.58);
            c.lineTo(sx + spW, gy + 2);
            c.closePath();
            c.fill();
            c.stroke();
            c.restore();
          }

          // 4. Towering billowy mushroom smoke plumes over the impact zone
          drawArcadeSmokePlume(c, tx - v.facingSign * 36, Math.max(arenaTop + 42, gy - 110 * grow), 0.92 * grow, fade * 0.80, true);
          drawArcadeSmokePlume(c, tx + v.facingSign * 30, Math.max(arenaTop + 36, gy - 180 * grow), 1.28 * grow, fade * 0.88, true);
          drawArcadeSmokePlume(c, tx + v.facingSign * 105, Math.max(arenaTop + 42, gy - 95 * grow), 0.82 * grow, fade * 0.76, true);

          // 5. Heavy raining volcanic boulders across the arena
          for (let b = 0; b < 18; b++) {
            const ang = -Math.PI * 0.08 - (b / 17) * Math.PI * 0.84;
            const speed = 135 + (b % 5) * 52;
            const bx = tx + Math.cos(ang) * speed * eruptT;
            const by = gy - 70 + Math.sin(ang) * speed * eruptT + 275 * eruptT * eruptT;
            const br = Math.max(4.5, (12 - (b % 3) * 2) * fade);
            c.save();
            c.globalCompositeOperation = 'source-over';
            c.globalAlpha = fade * 0.95;
            c.fillStyle = b % 2 === 0 ? '#44403c' : '#7c2d12';
            c.strokeStyle = '#fde047';
            c.lineWidth = 1.6;
            c.beginPath();
            c.moveTo(bx - br, by);
            c.lineTo(bx - br * 0.25, by - br * 0.95);
            c.lineTo(bx + br * 0.85, by - br * 0.35);
            c.lineTo(bx + br, by + br * 0.65);
            c.lineTo(bx - br * 0.45, by + br * 0.82);
            c.closePath();
            c.fill();
            c.stroke();
            c.restore();
          }

          // 6. Twin wide seismic ground shock rings centered on opponent
          for (let sr = 0; sr < 2; sr++) {
            c.strokeStyle = sr === 0 ? '#fde047' : '#f97316';
            c.lineWidth = (9.0 - sr * 2.5) * fade;
            c.beginPath();
            c.ellipse(tx, gy - 3, 44 + eruptT * (220 + sr * 56), 16 + eruptT * 28, 0, 0, Math.PI * 2);
            c.stroke();
          }
        }
      } else if (v.type === 'ga_fire_pillars') {
        // ============================================================
        // TYRIS FLARE ULTRA (2G): FIRE PILLARS — 4 Sweeping Conical Spiraling Fire Columns (+ Exceeded Dragon Spirit)
        // ============================================================
        drawGoldenAxeMagicPots(c, v, t);
        const fade = t > 0.78 ? Math.max(0, (1 - t) / 0.22) : 1;
        const tx = v.targetX != null ? v.targetX : (v.x + v.facingSign * 220);
        const gy = v.targetGroundY != null ? v.targetGroundY : v.groundY;
        const dir = v.facingSign;

        // VFX Escalation Law: Arcade Lv3-4 translucent crimson dragon spirit ONLY when Exceeded
        if (v.isExceeded) {
          const dAlpha = fade * Math.min(1, t * 3.0) * 0.68;
          drawCrimsonDragonSpirit(c, v.x - dir * 12, v.groundY - v.height * 0.82, dir, 1.15, dAlpha);
        }

        // 4 tall conical spiraling fire pillars sweeping rapidly from Tyris toward & past defender
        const span = tx - v.x;
        const pillars = [
          { x: v.x + span * 0.34, w: 38, h: 245, delay: 0.00 },
          { x: v.x + span * 0.68, w: 46, h: 280, delay: 0.07 },
          { x: tx, w: 62, h: 330, delay: 0.14 },
          { x: tx + dir * 74, w: 48, h: 270, delay: 0.21 },
        ];

        for (let pi = 0; pi < pillars.length; pi++) {
          const p = pillars[pi];
          const pt = Math.max(0, Math.min(1, (t - p.delay) / 0.72));
          if (pt <= 0) continue;
          const ph = p.h * Math.min(1, pt * 2.8);
          const pw = p.w * (0.85 + 0.16 * Math.sin(stageClockSec * 22 + pi));

          // Blazing floor scorch ring
          c.strokeStyle = '#fde047';
          c.lineWidth = 4.5 * fade;
          c.globalAlpha = fade * 0.90;
          c.beginPath();
          c.ellipse(p.x, gy - 3, pw * (1.2 + pt * 0.5), 14 + pt * 8, 0, 0, Math.PI * 2);
          c.stroke();

          // Conical crimson-orange-yellow flame column tapering skyward
          const fGrad = c.createLinearGradient(p.x, gy, p.x, gy - ph);
          fGrad.addColorStop(0, '#ffffff');
          fGrad.addColorStop(0.22, '#fde047');
          fGrad.addColorStop(0.62, 'rgba(249, 115, 22, 0.90)');
          fGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
          c.fillStyle = fGrad;
          c.globalAlpha = fade * 0.94;
          c.beginPath();
          c.moveTo(p.x - pw, gy + 2);
          c.quadraticCurveTo(p.x - pw * 0.58, gy - ph * 0.55, p.x - pw * 0.16, gy - ph);
          c.quadraticCurveTo(p.x, gy - ph * 1.06, p.x + pw * 0.16, gy - ph);
          c.quadraticCurveTo(p.x + pw * 0.58, gy - ph * 0.55, p.x + pw, gy + 2);
          c.closePath();
          c.fill();

          // Spiraling flame vortex ribbons wrapping upward around each pillar
          for (let h = 0; h < 2; h++) {
            c.strokeStyle = h === 0 ? '#fde047' : '#ff4d2e';
            c.lineWidth = (h === 0 ? 4.2 : 6.0) * fade;
            c.beginPath();
            for (let s = 0; s <= 12; s++) {
              const sf = s / 12;
              const sx = p.x + Math.sin(stageClockSec * 18 + sf * 9 + pi * 2 + h * Math.PI) * pw * (0.90 - sf * 0.55);
              const sy = gy - sf * ph;
              if (s === 0) c.moveTo(sx, sy);
              else c.lineTo(sx, sy);
            }
            c.stroke();
          }
        }
      } else if (v.type === 'ga_dragons_breath') {
        // Draw the 4 hovering blue Magic Pots above Tyris before checking painted summon
        drawGoldenAxeMagicPots(c, v, t);
        const hasPaintedDragonHead = typeof StandeeAssets !== 'undefined' && StandeeAssets.getSummonSurface && !!StandeeAssets.getSummonSurface('tyris_dragon_head');
        if (hasPaintedDragonHead) {
          c.restore();
          if (t >= 1) stageVfx.splice(i, 1);
          continue;
        }
        // Lightweight procedural diagonal fire-torrent fallback ONLY if tyris_dragon_head.webp is not loaded yet
        const fade = t > 0.80 ? Math.max(0, (1 - t) / 0.20) : 1;
        const grow = Math.min(1, t * 2.8);
        const tx = v.targetX != null ? v.targetX : (v.x + v.facingSign * 260);
        const gy = v.targetGroundY != null ? v.targetGroundY : v.groundY;
        const dir = v.facingSign;
        const arenaTop = boardBounds ? (boardBounds.top + 10) : Math.max(0, gy - 360);
        const mouthX = v.x - dir * 32;
        const mouthY = Math.max(arenaTop + 64, v.groundY - v.height * 1.18);
        const targetHitY = gy - (v.targetHeight || 160) * 0.28;
        const reach = Math.min(1, t * 2.5);
        const dx = (tx - mouthX) * reach;
        const dy = (targetHitY - mouthY) * reach;
        const dist = Math.max(40, Math.hypot(dx, dy));
        const ang = Math.atan2(dy, dx);

        c.save();
        c.translate(mouthX, mouthY);
        c.rotate(ang);
        c.globalAlpha = fade * 0.94;
        const bGrad = c.createLinearGradient(0, 0, dist, 0);
        bGrad.addColorStop(0, '#ffffff');
        bGrad.addColorStop(0.20, '#fde047');
        bGrad.addColorStop(0.55, 'rgba(249, 115, 22, 0.92)');
        bGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
        c.fillStyle = bGrad;
        c.beginPath();
        c.moveTo(0, -10);
        c.quadraticCurveTo(dist * 0.55, -52 * grow, dist, -44 * grow);
        c.quadraticCurveTo(dist + 38 * grow, 0, dist, 44 * grow);
        c.quadraticCurveTo(dist * 0.55, 52 * grow, 0, 10);
        c.closePath();
        c.fill();
        c.restore();

        const blastR = 66 + grow * 96;
        const expGrad = c.createRadialGradient(tx, targetHitY, 6, tx, targetHitY, blastR);
        expGrad.addColorStop(0, '#ffffff');
        expGrad.addColorStop(0.30, '#fde047');
        expGrad.addColorStop(0.66, 'rgba(249, 115, 22, 0.80)');
        expGrad.addColorStop(1, 'rgba(185, 28, 28, 0)');
        c.fillStyle = expGrad;
        c.globalAlpha = fade * 0.92;
        c.beginPath();
        c.arc(tx, targetHitY, blastR, 0, Math.PI * 2);
        c.fill();
      } else if (v.type === 'ga_thunder_bolt' || v.type === 'ga_thunderheads_wrath') {
        // ============================================================
        // GILIUS THUNDERHEAD ULTRAS: Self-Channeled Lightning Cage & Billowy White Steam Plumes (Arcade Lv1-3)
        // ============================================================
        drawGoldenAxeMagicPots(c, v, t);
        const isWrath = v.type === 'ga_thunderheads_wrath';
        const fade = t > 0.78 ? Math.max(0, (1 - t) / 0.22) : 1;
        const strikeT = Math.max(0, Math.min(1, (t - 0.14) / 0.86));
        const tx = v.targetX != null ? v.targetX : (v.x + v.facingSign * 210);
        const gy = v.targetGroundY != null ? v.targetGroundY : v.groundY;
        const skyY = boardBounds ? Math.max(16, boardBounds.top + 14) : Math.max(16, gy - 280);

        if (strikeT > 0) {
          // 1G (Arcade Lv1+Lv2 fusion): sky bolt onto Gilius's raised weapon/crest + bolt on target
          // 2G (Arcade Lv3): caster sky bolt to raised hand + twin forked sky-to-floor arena strikes around defender
          const casterBoltGY = v.groundY - v.height * 0.72;
          const bolts = isWrath
            ? [
                { x: v.x - v.facingSign * 10, gy: casterBoltGY, isMain: false, label: 'caster' },
                { x: tx - 68, gy, isMain: true, label: 'left' },
                { x: tx + 64, gy, isMain: true, label: 'right' },
              ]
            : [
                { x: v.x - v.facingSign * 10, gy: casterBoltGY, isMain: false, label: 'caster' },
                { x: tx, gy, isMain: true, label: 'target' },
              ];

          for (let bi = 0; bi < bolts.length; bi++) {
            const b = bolts[bi];
            const bx = b.x;
            const bgy = b.gy;
            const seed = Math.floor(stageClockSec * 24) + bi * 13.7 + v.seed;

            // Sky storm flash halo (kept cleanly inside arena sky)
            const haloY = skyY + 18;
            const haloR = b.isMain ? 76 : 54;
            const skyHalo = c.createRadialGradient(bx, haloY, 6, bx, haloY, haloR);
            skyHalo.addColorStop(0, 'rgba(224, 242, 254, 0.85)');
            skyHalo.addColorStop(0.55, 'rgba(56, 189, 248, 0.42)');
            skyHalo.addColorStop(1, 'rgba(2, 132, 199, 0)');
            c.fillStyle = skyHalo;
            c.globalAlpha = fade;
            c.beginPath();
            c.arc(bx, haloY, haloR, 0, Math.PI * 2);
            c.fill();

            // Outer electric cyan plasma bolt
            c.strokeStyle = '#38bdf8';
            c.lineWidth = (b.isMain ? 17 : 12) * fade;
            c.globalAlpha = fade * 0.90;
            drawLightningArc(c, bx + (bi - 1) * 14, skyY, bx, bgy - 4, 10, b.isMain ? 24 : 18, seed);

            // Inner blinding white lightning core
            c.strokeStyle = '#ffffff';
            c.lineWidth = (b.isMain ? 6.0 : 4.0) * fade;
            c.globalAlpha = fade;
            drawLightningArc(c, bx + (bi - 1) * 14, skyY, bx, bgy - 4, 10, b.isMain ? 24 : 18, seed);

            // Forked side branches for Arcade Lv3 drama
            if (isWrath) {
              c.strokeStyle = '#7dd3fc';
              c.lineWidth = 4.2 * fade;
              drawLightningArc(c, bx, skyY + (bgy - skyY) * 0.36, bx - 52, bgy - 16, 6, 15, seed + 5.1);
              drawLightningArc(c, bx, skyY + (bgy - skyY) * 0.48, bx + 54, bgy - 18, 6, 15, seed + 9.3);
            }

            // Crackling electric cage wrapping Gilius himself
            if (b.label === 'caster') {
              const cageH = v.height * 0.98;
              for (let ca = 0; ca < 4; ca++) {
                const ang = stageClockSec * 16 + ca * (Math.PI * 0.5);
                const ox = Math.cos(ang) * 42;
                c.strokeStyle = ca % 2 === 0 ? '#ffffff' : '#38bdf8';
                c.lineWidth = 3.2 * fade;
                drawLightningArc(c, bx + ox * 0.5, bgy - cageH, bx + ox, bgy - 6, 6, 12, seed + ca * 4.7);
              }
            }

            // Billowy off-white ground steam/smoke plumes: dramatic on target strikes, subtle foot-level puff on caster so Gilius's silhouette shines clearly
            if (b.label === 'caster') {
              drawArcadeSmokePlume(c, bx, bgy + 8, 0.44 * Math.min(1, strikeT * 2.5), fade * 0.42, false);
            } else {
              drawArcadeSmokePlume(c, bx, bgy - 10, (isWrath ? 0.96 : 0.78) * Math.min(1, strikeT * 2.5), fade * 0.78, false);
            }
          }

          // Ground electro-crater flash & shockwave rings at target feet
          const blastR = (isWrath ? 128 : 92) * Math.min(1, strikeT * 2.8);
          const bGrad = c.createRadialGradient(tx, gy - 20, 8, tx, gy - 20, blastR);
          bGrad.addColorStop(0, '#ffffff');
          bGrad.addColorStop(0.32, '#e0f2fe');
          bGrad.addColorStop(0.68, 'rgba(56, 189, 248, 0.78)');
          bGrad.addColorStop(1, 'rgba(2, 132, 199, 0)');
          c.fillStyle = bGrad;
          c.globalAlpha = fade * 0.90;
          c.beginPath();
          c.arc(tx, gy - 20, blastR, 0, Math.PI * 2);
          c.fill();

          for (let sr = 0; sr < (isWrath ? 3 : 2); sr++) {
            c.strokeStyle = sr === 0 ? '#ffffff' : '#38bdf8';
            c.lineWidth = (6.5 - sr * 1.8) * fade;
            c.beginPath();
            c.ellipse(tx, gy - 3, 30 + strikeT * (155 + sr * 44), 12 + strikeT * 24, 0, 0, Math.PI * 2);
            c.stroke();
          }

          // Jagged floor-skimming lightning chain bridging Gilius's electric cage to the target impact zone
          const bridgeSeed = Math.floor(stageClockSec * 28) + v.seed + 31.4;
          const arcCount = isWrath ? 3 : 1;
          for (let ac = 0; ac < arcCount; ac++) {
            const liftY = (ac - (arcCount - 1) * 0.5) * 28;
            c.strokeStyle = ac === 0 ? '#ffffff' : '#38bdf8';
            c.lineWidth = (ac === 0 ? 3.8 : 5.4) * fade;
            c.globalAlpha = fade * (ac === 0 ? 0.95 : 0.72);
            drawLightningArc(c, v.x, v.groundY - 46 + liftY, tx, gy - 42 - liftY * 0.5, 9, isWrath ? 22 : 14, bridgeSeed + ac * 7.3);
          }
        }
      } else if (v.type === 'ga_crushing_judgment' || v.type === 'ga_wrath_of_the_golden_axe') {
        // ============================================================
        // DEATH ADDER ULTRAS: CRUSHING JUDGMENT & WRATH OF THE GOLDEN AXE
        // ============================================================
        const isWrath = v.type === 'ga_wrath_of_the_golden_axe';
        const fade = t > 0.80 ? Math.max(0, (1 - t) / 0.20) : 1;
        const grow = Math.min(1, t * 2.8);
        const tx = v.targetX != null ? v.targetX : (v.x + v.facingSign * 195);
        const gy = v.targetGroundY != null ? v.targetGroundY : v.groundY;
        const dir = v.facingSign;

        // 1. Colossal Overhead Golden-Crimson Execution Cleave Arc
        const cleaveR = (isWrath ? 185 : 148) * (0.75 + 0.25 * grow);
        const cx = tx - dir * 32;
        const cy = gy - 98;
        const startA = dir > 0 ? -1.75 : (Math.PI - 0.35);
        const endA = dir > 0 ? 0.35 : (Math.PI + 1.75);

        c.strokeStyle = '#dc2626';
        c.lineWidth = (isWrath ? 26 : 18) * fade;
        c.lineCap = 'round';
        c.globalAlpha = fade * 0.90;
        c.beginPath();
        c.arc(cx, cy, cleaveR, startA, endA);
        c.stroke();

        c.strokeStyle = '#fde047';
        c.lineWidth = (isWrath ? 12 : 8) * fade;
        c.globalAlpha = fade;
        c.beginPath();
        c.arc(cx, cy, cleaveR * 0.96, startA, endA);
        c.stroke();

        c.strokeStyle = '#ffffff';
        c.lineWidth = 4.2 * fade;
        c.beginPath();
        c.arc(cx, cy, cleaveR * 0.94, startA, endA);
        c.stroke();

        // 2. Wrath Exclusive: Giant Radiant Phantom GOLDEN AXE Double-Blade Silhouette + Chaos Lightning Storm!
        if (isWrath) {
          c.save();
          c.translate(tx, gy - 126);
          c.rotate(dir * (-0.52 + grow * 0.76));
          c.globalAlpha = fade * 0.94;

          // Heavy gilded shaft with spear-point crown finial & spiked pommel
          const shaftGrad = c.createLinearGradient(-8, -138, 8, 108);
          shaftGrad.addColorStop(0, '#ffffff');
          shaftGrad.addColorStop(0.28, '#fde047');
          shaftGrad.addColorStop(0.70, '#d97706');
          shaftGrad.addColorStop(1, '#7c2d12');
          c.fillStyle = shaftGrad;
          c.strokeStyle = '#ffffff';
          c.lineWidth = 2.2;
          c.beginPath();
          c.moveTo(0, -142); // Spear finial tip
          c.lineTo(10, -104);
          c.lineTo(7, 94);
          c.lineTo(0, 112); // Pommel spike
          c.lineTo(-7, 94);
          c.lineTo(-10, -104);
          c.closePath();
          c.fill();
          c.stroke();

          // Twin sharp bearded crescent GOLDEN AXE blades (concave cheeks + flared horn tips + sweeping cutting edge)
          const axGrad = c.createRadialGradient(0, -48, 8, 0, -48, 128);
          axGrad.addColorStop(0, '#ffffff');
          axGrad.addColorStop(0.32, '#fef08a');
          axGrad.addColorStop(0.68, '#f59e0b');
          axGrad.addColorStop(0.92, '#b45309');
          axGrad.addColorStop(1, '#dc2626');
          c.fillStyle = axGrad;
          c.strokeStyle = '#ffffff';
          c.lineWidth = 3.0;
          for (const side of [-1, 1]) {
            c.beginPath();
            // Upper collar curving sharply upward-outward to razor top horn
            c.moveTo(side * 8, -74);
            c.quadraticCurveTo(side * 58, -72, side * 102, -112);
            // Sweeping convex double-beveled outer cutting edge
            c.quadraticCurveTo(side * 134, -48, side * 102, 16);
            // Lower concave bearded cheek curving back to shaft collar
            c.quadraticCurveTo(side * 58, -24, side * 8, -22);
            c.closePath();
            c.fill();
            c.stroke();

            // Glowing inner rune bevel edge parallel to cutting arc
            c.strokeStyle = 'rgba(255, 255, 255, 0.85)';
            c.lineWidth = 2.4;
            c.beginPath();
            c.moveTo(side * 90, -98);
            c.quadraticCurveTo(side * 116, -48, side * 90, 2);
            c.stroke();
            c.strokeStyle = '#ffffff';
            c.lineWidth = 3.0;
          }

          // Central embossed diamond warlord crest at axe head collar
          c.fillStyle = '#dc2626';
          c.strokeStyle = '#fef08a';
          c.lineWidth = 2.6;
          c.beginPath();
          c.moveTo(0, -82);
          c.lineTo(18, -48);
          c.lineTo(0, -14);
          c.lineTo(-18, -48);
          c.closePath();
          c.fill();
          c.stroke();
          c.restore();

          // 4 Crimson-Gold Chaos Lightning Bolts clamped cleanly inside the arena sky canopy
          const skyY = boardBounds ? (boardBounds.top + 8) : Math.max(0, gy - 320);
          for (let cl = 0; cl < 4; cl++) {
            const lx = tx + (cl - 1.5) * 68;
            const seed = Math.floor(stageClockSec * 22) + cl * 17.3 + v.seed;
            c.strokeStyle = cl % 2 === 0 ? '#dc2626' : '#a855f7';
            c.lineWidth = 10 * fade;
            c.globalAlpha = fade * 0.86;
            drawLightningArc(c, lx, skyY, tx + (cl - 1.5) * 28, gy - 6, 9, 20, seed);
            c.strokeStyle = '#fde047';
            c.lineWidth = 3.8 * fade;
            c.globalAlpha = fade;
            drawLightningArc(c, lx, skyY, tx + (cl - 1.5) * 28, gy - 6, 9, 20, seed);
          }
        }

        // 3. Shattering Obsidian-and-Gold Floor Crater & Shockwave Pillars
        const blastR = (isWrath ? 148 : 112) * grow;
        const cGrad = c.createRadialGradient(tx, gy - 12, 8, tx, gy - 12, blastR);
        cGrad.addColorStop(0, '#ffffff');
        cGrad.addColorStop(0.28, '#fde047');
        cGrad.addColorStop(0.64, 'rgba(220, 38, 38, 0.84)');
        cGrad.addColorStop(1, 'rgba(127, 29, 29, 0)');
        c.fillStyle = cGrad;
        c.globalAlpha = fade;
        c.beginPath();
        c.arc(tx, gy - 12, blastR, 0, Math.PI * 2);
        c.fill();

        for (let sr = 0; sr < 3; sr++) {
          c.strokeStyle = sr === 0 ? '#ffffff' : (sr === 1 ? '#fde047' : '#dc2626');
          c.lineWidth = (8 - sr * 2) * fade;
          c.beginPath();
          c.ellipse(tx, gy - 3, 38 + t * (165 + sr * 44), 14 + t * 24, 0, 0, Math.PI * 2);
          c.stroke();
        }
      } else if (v.type === 'sweep_arc' || v.type === 'strike_slash' || v.type === 'overhead_crash' || v.type === 'armor_pierce') {
        // Dynamic Ki/Limb Smear Trail: stretches horizontal radius to reachPx so Range 2..3 attacks visually bridge the gap
        const reachRadius = Math.max(v.width * 0.62, Math.min(310, (v.reachPx || 0) * 0.92));
        const arcY = v.type === 'sweep_arc' ? (v.groundY - 12) : (v.groundY - v.height * 0.52);
        const startAng = v.facingSign > 0 ? -0.82 : (Math.PI - 0.65);
        const endAng = v.facingSign > 0 ? 0.65 : (Math.PI + 0.82);

        c.strokeStyle = v.color;
        c.lineWidth = v.type === 'sweep_arc' ? 6.5 : 5.0;
        c.beginPath();
        c.ellipse(v.x + v.facingSign * 16, arcY, reachRadius, v.type === 'sweep_arc' ? 24 : (v.height * 0.34), 0, startAng, endAng);
        c.stroke();

        c.strokeStyle = v.accent || '#ffffff';
        c.lineWidth = 2.0;
        c.beginPath();
        c.ellipse(v.x + v.facingSign * 16, arcY, reachRadius * 0.96, v.type === 'sweep_arc' ? 18 : (v.height * 0.30), 0, startAng, endAng);
        c.stroke();
      } else if (v.type === 'armor_gold_clang' || v.type === 'guard_grit_spark') {
        // Golden Metallic Armor flash ring / Super-Armor Grit shield spark
        const cx = v.x + v.facingSign * 12;
        const cy = v.groundY - v.height * 0.52;
        c.strokeStyle = v.color || '#ffd166';
        c.lineWidth = 4.0 * (1 - t * 0.5);
        const r = 16 + t * 52;
        c.beginPath();
        for (let s = 0; s < 6; s++) {
          const ang = (s * Math.PI) / 3;
          const px = cx + Math.cos(ang) * r;
          const py = cy + Math.sin(ang) * r;
          if (s === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        c.closePath();
        c.stroke();
      } else if (v.type === 'prepare_pulse' || v.type === 'boost_install') {
        // Kinetic Neutral Turn upward ki ring
        const isBoost = v.type === 'boost_install';
        c.strokeStyle = v.color;
        c.lineWidth = isBoost ? 4.0 : 2.8;
        const ry = v.groundY - t * v.height * (isBoost ? 0.88 : 0.55);
        c.beginPath();
        c.ellipse(v.x, ry, v.width * (0.42 + t * 0.25), 9 + t * 6, 0, 0, Math.PI * 2);
        c.stroke();
      } else if (v.type === 'focus_ink' || v.type === 'exceed_burst' || v.type === 'speed_ring' || v.type === 'ki_shockwave' || v.type === 'clash_spark') {
        c.strokeStyle = v.color;
        c.lineWidth = v.type === 'exceed_burst' ? 3.2 : 3.0;
        const maxExpand = v.type === 'ki_shockwave'
          ? Math.min(125, Math.max(68, (v.reachPx || 0) * 0.55))
          : (v.type === 'exceed_burst' ? 74 : 58);
        const r = 18 + t * maxExpand;
        c.globalAlpha = Math.max(0, (1 - t) * (v.type === 'exceed_burst' ? 0.65 : 0.85));
        c.beginPath();
        c.arc(v.x, v.groundY - v.height * 0.48, r, 0, Math.PI * 2);
        c.fillStyle = 'rgba(0,0,0,0)';
        c.stroke();
      } else if (v.type === 'armor_pierced_burst') {
        const cy = v.groundY - v.height * 0.56;
        c.strokeStyle = v.color || '#f97316';
        c.lineWidth = Math.max(1.5, 4 * (1 - t));
        c.globalAlpha = Math.max(0, 1 - t);
        for (let sh = 0; sh < 6; sh++) {
          const ang = (sh / 6) * Math.PI * 2;
          const r0 = 10 + t * 44;
          c.beginPath();
          c.moveTo(v.x + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
          c.lineTo(v.x + Math.cos(ang) * (r0 + 16), cy + Math.sin(ang) * (r0 + 16));
          c.stroke();
        }
      } else if (v.type === 'guard_crush_fracture') {
        const cy = v.groundY - v.height * 0.56;
        c.strokeStyle = '#dc2626';
        c.lineWidth = Math.max(1.5, 5 * (1 - t));
        c.globalAlpha = Math.max(0, 1 - t);
        c.beginPath();
        c.arc(v.x, cy, 18 + t * 58, 0, Math.PI * 2);
        c.stroke();
      } else if (v.type === 'anchor_root_sparks') {
        c.strokeStyle = '#e2e8f0';
        c.lineWidth = 3 * (1 - t);
        c.globalAlpha = Math.max(0, 1 - t);
        c.beginPath();
        c.moveTo(v.x - 24, v.groundY - 2); c.lineTo(v.x - 10, v.groundY - 14);
        c.moveTo(v.x + 24, v.groundY - 2); c.lineTo(v.x + 10, v.groundY - 14);
        c.stroke();
      } else if (v.type === 'initiative_ring') {
        c.strokeStyle = '#fbbf24';
        c.lineWidth = Math.max(1.5, 4 * (1 - t));
        c.globalAlpha = Math.max(0, (1 - t) * 0.9);
        c.beginPath();
        c.ellipse(v.x, v.groundY - 4, 24 + t * 66, 7 + t * 14, 0, 0, Math.PI * 2);
        c.stroke();
      } else if (v.type === 'corner_wall_slam') {
        c.strokeStyle = '#fde047';
        c.lineWidth = Math.max(2, 7 * (1 - t));
        c.globalAlpha = Math.max(0, 1 - t);
        c.beginPath();
        c.moveTo(v.x, v.groundY - v.height * 0.95);
        c.lineTo(v.x, v.groundY);
        c.stroke();
      } else if (v.type === 'critical_cross_flare') {
        const cy = v.groundY - v.height * 0.60;
        const arm = 22 + t * 52;
        c.strokeStyle = '#fde047';
        c.lineWidth = Math.max(1.5, 4 * (1 - t));
        c.globalAlpha = Math.max(0, 1 - t);
        c.beginPath();
        c.moveTo(v.x - arm, cy); c.lineTo(v.x + arm, cy);
        c.moveTo(v.x, cy - arm); c.lineTo(v.x, cy + arm);
        c.stroke();
      } else if (v.type === 'wild_swing_hazard') {
        const fade = Math.max(0, 1 - t);
        const cy = v.groundY - v.height * 0.54;
        const r = 24 + t * 56;
        c.strokeStyle = t < 0.5 ? '#f59e0b' : '#ef4444';
        c.lineWidth = Math.max(1.5, 4.2 * fade);
        c.globalAlpha = fade * 0.90;
        c.beginPath();
        c.arc(v.x, cy, r, 0, Math.PI * 2);
        c.stroke();
        for (let tick = 0; tick < 8; tick++) {
          const ang = (tick / 8) * Math.PI * 2 + t * 1.4;
          c.beginPath();
          c.moveTo(v.x + Math.cos(ang) * (r + 3), cy + Math.sin(ang) * (r + 3));
          c.lineTo(v.x + Math.cos(ang) * (r + 12 * fade), cy + Math.sin(ang) * (r + 12 * fade));
          c.stroke();
        }
      } else if (v.type === 'dust' || v.type === 'skid_sparks' || v.type === 'whiff_dust') {
        c.fillStyle = v.color;
        for (let k = -2; k <= 2; k++) {
          const px = v.x + k * 12 - v.facingSign * t * 24;
          const py = v.groundY - Math.abs(k) * 4 - t * 14;
          c.beginPath();
          c.arc(px, py, 3.5 * (1 - t), 0, Math.PI * 2);
          c.fill();
        }
      }
      c.restore();

      if (t >= 1) stageVfx.splice(i, 1);
    }

    // Step & render live physics particles (ki motes, Denjin sparks, Ken embers, flame wisps, Metsu plasma bolts)
    stepAndRenderStageParticles(c, dt);

    // Layer D: 3-Layer Superfreeze Pop-out Cut-In Banner (strictly on #standee-stage-root z-index 50)
    if (superfreezeSeq) {
      superfreezeSeq.elapsed += rawDt;
      if (superfreezeSeq.freezeRemaining > 0) superfreezeSeq.freezeRemaining = Math.max(0, superfreezeSeq.freezeRemaining - rawDt);
      if (superfreezeSeq.elapsed >= superfreezeSeq.duration) {
        superfreezeSeq = null;
      } else {
        const su = superfreezeSeq.elapsed / superfreezeSeq.duration;
        const sAlpha = su < 0.16 ? (su / 0.16) : (su > 0.72 ? (1 - (su - 0.72) / 0.28) : 1);
        const bandY = viewportH * 0.36;
        const bandH = Math.min(180, viewportH * 0.24);
        c.save();
        c.globalAlpha = Math.max(0, sAlpha * 0.90);
        c.fillStyle = 'rgba(8, 12, 24, 0.88)';
        c.beginPath();
        c.moveTo(0, bandY - 22);
        c.lineTo(viewportW, bandY - 56);
        c.lineTo(viewportW, bandY + bandH - 36);
        c.lineTo(0, bandY + bandH);
        c.closePath();
        c.fill();
        c.strokeStyle = superfreezeSeq.accent;
        c.lineWidth = 3;
        c.stroke();
        const popImg = getPopoutImage(superfreezeSeq.charKey);
        if (popImg) {
          const pH = bandH * 1.38;
          const pW = pH * (popImg.naturalWidth / Math.max(1, popImg.naturalHeight));
          const px = superfreezeSeq.pid === 'p1' ? (viewportW * 0.14 - pW * 0.3) : (viewportW * 0.86 - pW * 0.7);
          c.drawImage(popImg, px, bandY + bandH - pH - 6, pW, pH);
        }
        c.fillStyle = superfreezeSeq.accent;
        c.font = '900 32px system-ui, -apple-system, sans-serif';
        c.textAlign = 'center';
        c.fillText(superfreezeSeq.cardName, viewportW * 0.5, bandY + bandH * 0.48);
        c.restore();
      }
    }

    // Layer E: 32ms Stark Impact Frame on Ultra / Confirmed Lethal contact
    if (impactFrameTimer > 0) {
      impactFrameTimer = Math.max(0, impactFrameTimer - dt);
      c.save();
      c.fillStyle = impactFrameColor;
      c.globalAlpha = 0.78;
      c.fillRect(0, 0, viewportW, viewportH);
      c.restore();
    }

    // Layer F: Standee Lab diagnostic overlays (guides, deformable mesh wireframe, sockets)
    if (labContext && (labOverlays.guides || labOverlays.mesh || labOverlays.sockets)) {
      renderLabDiagnostics(c, activeList);
    }
  }

  function renderLabDiagnostics(c, activeList) {
    c.save();

    if (labOverlays.guides) {
      // Arena Space centerlines
      if (boardBounds && spaceRects.length) {
        c.strokeStyle = 'rgba(77, 230, 209, 0.28)';
        c.lineWidth = 1;
        c.setLineDash([4, 4]);
        for (let sp = 0; sp < spaceRects.length; sp++) {
          const sr = spaceRects[sp];
          if (!sr) continue;
          c.beginPath();
          c.moveTo(sr.cx, boardBounds.top - 120);
          c.lineTo(sr.cx, sr.bottom);
          c.stroke();
        }
        c.setLineDash([]);
      }

      // Per-fighter anchorX plumb line, foot sole line, and head top line
      for (let i = 0; i < activeList.length; i++) {
        const f = activeList[i];
        const frameKey = getFighterActiveFrameKey(f);
        const cal = (typeof StandeeAssets !== 'undefined')
          ? (StandeeAssets.getFrameCalibration
            ? StandeeAssets.getFrameCalibration(f.charKey, frameKey)
            : (StandeeAssets.getCalibration ? StandeeAssets.getCalibration(f.charKey) : null))
          : null;
        const lungeX = computeFighterLungeOffsetX(f);
        const ax = f.x + lungeX;
        const sz = resolveActiveFrameSize(f, frameKey, _sizeOut);
        const headTopRatio = (cal && cal.headTopRatio != null) ? cal.headTopRatio : 0.04;
        const footRatio = (cal && cal.footBottomRatio != null) ? cal.footBottomRatio : 0.98;
        const topY = f.groundY - sz.height * Math.max(0.2, footRatio - headTopRatio);

        // Anchor X plumb line
        c.strokeStyle = '#fbbf24';
        c.lineWidth = 1.5;
        c.setLineDash([5, 3]);
        c.beginPath();
        c.moveTo(ax, topY - 14);
        c.lineTo(ax, f.groundY + 12);
        c.stroke();

        // Foot sole line
        c.strokeStyle = '#22c55e';
        c.setLineDash([]);
        c.beginPath();
        c.moveTo(ax - sz.width * 0.48, f.groundY);
        c.lineTo(ax + sz.width * 0.48, f.groundY);
        c.stroke();

        // Head crown line
        c.strokeStyle = '#38bdf8';
        c.setLineDash([3, 3]);
        c.beginPath();
        c.moveTo(ax - sz.width * 0.35, topY);
        c.lineTo(ax + sz.width * 0.35, topY);
        c.stroke();
        c.setLineDash([]);

        c.fillStyle = '#fbbf24';
        c.font = '700 10px ui-monospace, SFMono-Regular, monospace';
        c.textAlign = 'center';
        c.fillText(`${f.pid.toUpperCase()} anchor (sp ${f.space + 1})`, ax, topY - 18);
      }
    }

    if (labOverlays.mesh && vertexBuf) {
      c.strokeStyle = 'rgba(56, 189, 248, 0.48)';
      c.lineWidth = 1;
      for (let i = 0; i < activeList.length; i++) {
        const f = activeList[i];
        populateMeshVertices(f, false);
        c.beginPath();
        // Horizontal grid lines
        for (let r = 0; r < VERTEX_ROWS; r++) {
          for (let col = 0; col < VERTEX_COLS; col++) {
            const idx = (r * VERTEX_COLS + col) * FLOATS_PER_VERTEX;
            const x = vertexBuf[idx];
            const y = vertexBuf[idx + 1];
            if (col === 0) c.moveTo(x, y);
            else c.lineTo(x, y);
          }
        }
        // Vertical grid lines
        for (let col = 0; col < VERTEX_COLS; col++) {
          for (let r = 0; r < VERTEX_ROWS; r++) {
            const idx = (r * VERTEX_COLS + col) * FLOATS_PER_VERTEX;
            const x = vertexBuf[idx];
            const y = vertexBuf[idx + 1];
            if (r === 0) c.moveTo(x, y);
            else c.lineTo(x, y);
          }
        }
        c.stroke();
      }
    }

    if (labOverlays.sockets) {
      const sockColors = {
        leadHand: '#f97316',
        rearHand: '#fb923c',
        leadFoot: '#22c55e',
        rearFoot: '#4ade80',
        chest: '#38bdf8',
        head: '#e879f9',
        muzzle: '#facc15',
        impact: '#ef4444',
      };
      c.font = '700 10px ui-monospace, SFMono-Regular, monospace';
      c.textAlign = 'left';
      for (let i = 0; i < activeList.length; i++) {
        const f = activeList[i];
        const frameKey = getFighterActiveFrameKey(f);
        const frameSpec = (typeof getStandeeFrameSpec === 'function')
          ? getStandeeFrameSpec(f.charKey, frameKey)
          : null;
        const uvSockets = (frameSpec && frameSpec.uvSockets) ? frameSpec.uvSockets : {};
        const names = Object.keys(uvSockets);
        for (let ni = 0; ni < names.length; ni++) {
          const name = names[ni];
          const pt = getFighterSocketPoint(f, name, frameKey, null);
          if (!pt) continue;
          const color = sockColors[name] || '#4de6d1';
          drawSocketCrosshair(c, pt.x, pt.y, color, name);
        }
        const mPt = getFighterHitPoint(f.pid, 'muzzle');
        if (mPt) drawSocketCrosshair(c, mPt.x, mPt.y, sockColors.muzzle, 'muzzle');
        const iPt = getFighterHitPoint(f.pid, 'impact');
        if (iPt) drawSocketCrosshair(c, iPt.x, iPt.y, sockColors.impact, 'impact');
      }
    }

    c.restore();
  }

  function drawSocketCrosshair(c, x, y, color, label) {
    c.strokeStyle = 'rgba(0, 0, 0, 0.78)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x - 6, y); c.lineTo(x + 6, y);
    c.moveTo(x, y - 6); c.lineTo(x, y + 6);
    c.stroke();

    c.strokeStyle = color;
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(x, y, 4, 0, Math.PI * 2);
    c.moveTo(x - 7, y); c.lineTo(x + 7, y);
    c.moveTo(x, y - 7); c.lineTo(x, y + 7);
    c.stroke();

    const tx = x + 9;
    const ty = y + 3;
    c.fillStyle = 'rgba(7, 10, 18, 0.86)';
    const tw = c.measureText(label).width + 6;
    c.fillRect(tx - 2, ty - 9, tw, 12);
    c.fillStyle = color;
    c.fillText(label, tx + 1, ty);
  }

  function advanceAndRender(dt) {
    if (!mounted) return;
    stageClockSec += dt;

    syncDomMetrics(false);

    const sfFrozen = !!(superfreezeSeq && superfreezeSeq.freezeRemaining > 0 && !isReducedMotion());
    if (!sfFrozen && dt > 0) {
      // Flush any voice cast cues held during Superfreeze
      for (const pid of ['p1', 'p2']) {
        const ff = fighters[pid];
        if (ff && ff.pendingCast && typeof EventBus !== 'undefined') {
          const cp = ff.pendingCast.payload;
          ff.pendingCast = null;
          EventBus.emit('OnStrikeCast', cp);
        }
      }

      // Update decaying afterimages
      for (let i = afterimages.length - 1; i >= 0; i--) {
        const ai = afterimages[i];
        ai.elapsed += dt;
        if (ai.elapsed >= ai.duration) {
          afterimages.splice(i, 1);
        } else {
          ai.alpha = ai.maxAlpha * (1 - ai.elapsed / ai.duration);
        }
      }

      stepFighter(fighters.p1, dt);
      stepFighter(fighters.p2, dt);
      stepCameraEffects(dt);
    }

    const activeList = [];
    if (fighters.p1.active) activeList.push(fighters.p1);
    if (fighters.p2.active) activeList.push(fighters.p2);
    activeList.sort((a, b) => a.zPriority - b.zPriority);

    if (useWebGL2) {
      renderWebGL2(activeList);
    } else {
      renderCanvas2DFallback(activeList);
    }
    renderVfxLayer(sfFrozen ? 0 : dt, activeList, dt);
  }

  function stepLabFrame(dtSec = 1 / 60) {
    const dt = Math.max(0.001, Math.min(0.1, Number(dtSec) || (1 / 60)));
    advanceAndRender(dt);
    if (typeof HitParticleEngine !== 'undefined' && HitParticleEngine.stepFrame) {
      HitParticleEngine.stepFrame(dt * 1000);
    }
  }

  function tick(nowMs) {
    rafId = requestAnimationFrame(tick);
    if (!mounted) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      lastTimeMs = nowMs;
      return;
    }

    const rawDt = lastTimeMs > 0 ? Math.max(0.001, (nowMs - lastTimeMs) / 1000) : (1 / 60);
    if (rawDt > 0.001 && rawDt < 0.5) {
      const instFps = 1 / rawDt;
      labFps = labFps * 0.88 + instFps * 0.12;
    }
    const clampedDt = Math.min(0.16, rawDt);
    lastTimeMs = nowMs;

    const dt = labContext ? (labPaused ? 0 : clampedDt * labTimeSpeed) : clampedDt;
    advanceAndRender(dt);
  }

  function startLoop() {
    if (rafId || typeof requestAnimationFrame !== 'function') return;
    lastTimeMs = 0;
    rafId = requestAnimationFrame(tick);
  }

  function getFighterHitPoint(pid, socketKind = 'impact') {
    const f = fighters[pid];
    if (!mounted || !f || !f.active) return null;
    const activeFrameKey = getFighterActiveFrameKey(f);
    const cal = (typeof StandeeAssets !== 'undefined')
      ? (StandeeAssets.getFrameCalibration
        ? StandeeAssets.getFrameCalibration(f.charKey, activeFrameKey)
        : (StandeeAssets.getCalibration ? StandeeAssets.getCalibration(f.charKey) : null))
      : null;
    const hopY = computeCurrentHopY(f);
    const lungeOffsetX = computeFighterLungeOffsetX(f);
    if (socketKind === 'head') {
      const frameSpec = (typeof getStandeeFrameSpec === 'function') ? getStandeeFrameSpec(f.charKey, activeFrameKey) : null;
      const headSock = frameSpec && frameSpec.uvSockets && frameSpec.uvSockets.head ? frameSpec.uvSockets.head : null;
      const headH = headSock ? headSock.h : (cal && cal.headTopRatio != null ? Math.max(0.75, 1 - cal.headTopRatio - 0.06) : 0.88);
      const headDx = headSock ? (headSock.normX - 0.5) : 0;
      return {
        x: f.x + lungeOffsetX + f.facingSign * f.width * headDx,
        y: f.groundY + hopY - f.height * headH,
        groundY: f.groundY,
        facingSign: f.facingSign,
        space: (inStrikePlayback && strikeSpaces[pid] != null) ? strikeSpaces[pid] : f.space,
      };
    }
    const rel = socketKind === 'muzzle'
      ? (cal && cal.muzzleRel ? cal.muzzleRel : { dx: 0.16, h: 0.56 })
      : (cal && cal.impactRel ? cal.impactRel : { dx: 0.04, h: 0.54 });
    return {
      x: f.x + lungeOffsetX + f.facingSign * f.width * (rel.dx || 0),
      y: f.groundY + hopY - f.height * (rel.h || 0.54),
      groundY: f.groundY,
      facingSign: f.facingSign,
      space: (inStrikePlayback && strikeSpaces[pid] != null) ? strikeSpaces[pid] : f.space,
    };
  }

  function triggerChoreography(pid, cardKey, stepKind, ctx = {}) {
    const f = fighters[pid];
    if (!f || !f.active || typeof resolveStandeeChoreography !== 'function') return null;
    const opp = fighters[pid === 'p1' ? 'p2' : 'p1'];
    const distPx = (opp && opp.active) ? Math.abs(opp.x - f.x) : 0;
    const distSpaces = (opp && opp.active) ? Math.max(1, Math.abs((f.space || 0) - (opp.space || 0))) : 1;
    const mergedCtx = {
      exceeded: !!f.exceeded,
      rangeSpaces: distSpaces,
      distanceToTargetPx: distPx,
      ...ctx,
    };
    const choreo = resolveStandeeChoreography(f.charKey, cardKey, stepKind, mergedCtx);
    if (!choreo) return null;
    if (ctx.holdAtU != null) {
      choreo.holdAtU = ctx.holdAtU;
      if (choreo.vfx) {
        choreo.vfx = { ...choreo.vfx, holdAtT: ctx.holdAtU };
      }
    }
    startChoreography(f, choreo, { distanceToTargetPx: distPx });
    if (choreo.vfx) {
      spawnStageVfx(pid, choreo.vfx);
    }
    if (choreo.projectile) {
      spawnProjectile(pid, pid === 'p1' ? 'p2' : 'p1', cardKey, choreo);
    }
    return choreo;
  }

  // Auto-mount cleanly when browser DOM is present
  if (canUseDom()) {
    if (document.readyState === 'loading' && document.addEventListener) {
      document.addEventListener('DOMContentLoaded', mount, { once: true });
    } else {
      setTimeout(mount, 0);
    }
  }

  function estimateStepDurationMs(step, strikeInfo, prevStep = null, superfreezeSeen = null) {
    if (isReducedMotion() || !step) return null;
    const anyActive = (fighters.p1 && fighters.p1.active) || (fighters.p2 && fighters.p2.active);
    if (!anyActive || typeof resolveStandeeChoreography !== 'function') return null;

    const scale = getCombatTimeScale();
    const actorId = step.actor;
    const att = actorId ? fighters[actorId] : null;
    const actorSide = strikeInfo && strikeInfo.sides && actorId ? strikeInfo.sides[actorId] : null;
    const cardKey = String(step.cardKey || (actorSide && actorSide.cardKey) || '').replace(/^gg_/, '');
    const cardType = String(step.cardType || (actorSide && actorSide.cardType) || '').toLowerCase();
    const p1CardKey = String((strikeInfo && strikeInfo.sides && strikeInfo.sides.p1 && strikeInfo.sides.p1.cardKey) || '').replace(/^gg_/, '');
    const p2CardKey = String((strikeInfo && strikeInfo.sides && strikeInfo.sides.p2 && strikeInfo.sides.p2.cardKey) || '').replace(/^gg_/, '');
    const moved = !!(prevStep && (prevStep.p1Pos !== step.p1Pos || prevStep.p2Pos !== step.p2Pos));
    const stepDist = (step.p1Pos != null && step.p2Pos != null) ? Math.abs(step.p1Pos - step.p2Pos) : 1;
    const sfExtra = (cardType === 'ultra' && actorId && (!superfreezeSeen || !superfreezeSeen[actorId]) &&
      (step.phase === 'before' || step.phase === 'range' || step.phase === 'hit'))
      ? 260
      : 0;

    if (step.phase === 'reveal') {
      const baseSec = (p1CardKey === 'metsu_hadoken' || p2CardKey === 'metsu_hadoken') ? 0.58 : 0.44;
      return Math.round(baseSec * scale * 1000 + 160);
    }
    if (step.phase === 'before') {
      if (!moved) return 220;
      const ch = att && att.active ? resolveStandeeChoreography(att.charKey, cardKey, 'before', { rangeSpaces: stepDist }) : null;
      const sec = Math.max(0.32, (ch && ch.durationSec) || 0.36);
      return Math.round(sec * scale * 1000 + sfExtra + 140);
    }
    if (step.phase === 'after') {
      if (!moved) return 260;
      const ch = att && att.active ? resolveStandeeChoreography(att.charKey, cardKey, 'after', { rangeSpaces: stepDist }) : null;
      const sec = Math.max(0.38, (ch && ch.durationSec) || 0.42);
      return Math.round(sec * scale * 1000 + 180);
    }
    if (step.phase === 'range') {
      if (step.hitLanded !== false) return 180;
      const ch = att && att.active ? resolveStandeeChoreography(att.charKey, cardKey, 'range', { hitLanded: false, rangeSpaces: stepDist }) : null;
      const animSec = ((ch && ch.durationSec) || 0.50) * scale;
      const projSec = (ch && ch.projectile)
        ? (((ch.projectile.releaseAtSec || 0) + (ch.projectile.travelDuration || 0.38)) * scale)
        : 0;
      return Math.round(Math.max(animSec, projSec) * 1000 + sfExtra + 160);
    }
    if (step.phase === 'hit') {
      const ch = att && att.active
        ? resolveStandeeChoreography(att.charKey, cardKey, 'hit_attack', {
          damageDealt: step.damageDealt || 0,
          rangeSpaces: stepDist,
          isEX: !!step.isEX,
          criticalPaid: !!step.criticalPaid,
          guardBroken: !!step.guardBroken,
        })
        : null;
      const animMs = ((ch && ch.durationSec) || 0.42) * scale * 1000;
      const hitstopMs = ((ch && ch.hitstopSec) || 0.14) * 1000;
      let projMs = 0;
      if (ch && ch.projectile) {
        projMs = ((ch.projectile.releaseAtSec || 0) + (ch.projectile.travelDuration || 0.38)) * scale * 1000 + 260;
      }
      const knockbackMs = moved ? (360 * scale) : 0;
      const totalMs = Math.max(animMs + hitstopMs, projMs + hitstopMs) + knockbackMs + sfExtra + 180;
      return Math.round(totalMs);
    }
    if (step.phase === 'stunned') {
      return Math.round(0.48 * scale * 1000 + 140);
    }
    return 320;
  }

  const api = {
    mount,
    syncAfterRender,
    notifyBoardMove,
    isFighterActive,
    getFighterHitPoint,
    triggerChoreography,
    estimateStepDurationMs,
    getCombatTimeScale,
    setLabContext,
    resetLabStage,
    setLabTimeControl,
    stepLabFrame,
    setLabOverlays,
    getStateSnapshot: () => ({
      mounted,
      useWebGL2,
      inStrikePlayback,
      stageClockSec,
      fps: Math.round(labFps),
      labPaused,
      labTimeSpeed,
      stageParticles: stageParticles.length,
      stageVfx: stageVfx.length,
      p1: {
        active: fighters.p1.active,
        charKey: fighters.p1.charKey,
        activeFrameKey: fighters.p1.activeFrameKey,
        exceeded: fighters.p1.exceeded,
        activeBoostCount: fighters.p1.activeBoostCount,
        auraFlare: fighters.p1.auraFlare,
        space: fighters.p1.space,
        facingSign: fighters.p1.facingSign,
        width: fighters.p1.width,
        height: fighters.p1.height,
        x: fighters.p1.x,
        lungeOffsetX: computeFighterLungeOffsetX(fighters.p1),
        groundY: fighters.p1.groundY,
        pose: fighters.p1.choreo && fighters.p1.choreo.poseKind,
        additivePose: fighters.p1.additiveChoreo && fighters.p1.additiveChoreo.poseKind,
      },
      p2: {
        active: fighters.p2.active,
        charKey: fighters.p2.charKey,
        activeFrameKey: fighters.p2.activeFrameKey,
        exceeded: fighters.p2.exceeded,
        activeBoostCount: fighters.p2.activeBoostCount,
        auraFlare: fighters.p2.auraFlare,
        space: fighters.p2.space,
        facingSign: fighters.p2.facingSign,
        width: fighters.p2.width,
        height: fighters.p2.height,
        x: fighters.p2.x,
        lungeOffsetX: computeFighterLungeOffsetX(fighters.p2),
        groundY: fighters.p2.groundY,
        pose: fighters.p2.choreo && fighters.p2.choreo.poseKind,
        additivePose: fighters.p2.additiveChoreo && fighters.p2.additiveChoreo.poseKind,
      },
      projectiles: projectiles.length,
      afterimages: afterimages.length,
    }),
  };

  if (typeof window !== 'undefined') window.StandeeStage = api;
  if (typeof globalThis !== 'undefined') globalThis.StandeeStage = api;
  return api;
})();
