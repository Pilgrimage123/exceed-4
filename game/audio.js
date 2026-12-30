// Procedural Web Audio API SFX synthesizer + swappable asset-override registry.
// Subscribes to EventBus; zero external audio assets required to run offline.

const AudioManager = (() => {
  let ctx = null;
  let masterGain = null;
  let bgmEl = null;
  const assetOverrides = new Map();
  const decodedBuffers = new Map();
  const loadingBuffers = new Set();
  const preloadedElements = new Map();
  const lastCueTime = new Map();

  const _staticAssetRev = (typeof STATIC_ASSET_REV !== 'undefined' && STATIC_ASSET_REV) ? `?v=${encodeURIComponent(STATIC_ASSET_REV)}` : '';
  const VOICE_ASSETS = {
    ryuHadoken: `/assets/audio/ryu_hadoken.mp3${_staticAssetRev}`,
    ryuShoryuken: `/assets/audio/ryu_shoryuken.mp3${_staticAssetRev}`,
    kenHadoken: `/assets/audio/ken_hadoken.mp3${_staticAssetRev}`,
    kenShoryuken: `/assets/audio/ken_shoryuken.mp3${_staticAssetRev}`,
  };

  function getVolumeState() {
    const muted = typeof UXSettings !== 'undefined' && !!UXSettings.get('muted');
    const rawVol = typeof UXSettings !== 'undefined' ? UXSettings.get('volume') : undefined;
    const vol = Number.isFinite(rawVol) ? Math.max(0, Math.min(1, rawVol)) : 0.65;
    return { muted, vol };
  }

  function ensureCtx() {
    if (typeof window === 'undefined') return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const { muted, vol } = getVolumeState();
    if (masterGain) masterGain.gain.value = muted ? 0 : vol;
    return ctx;
  }

  function isDebounced(cueId, cooldownMs = 65) {
    const now = Date.now();
    const prev = lastCueTime.get(cueId) || 0;
    if (now - prev < cooldownMs) return true;
    lastCueTime.set(cueId, now);
    return false;
  }

  function preloadAudioUrl(url, allowCtxInit = false) {
    if (typeof url !== 'string' || !url || typeof window === 'undefined') return;
    if (!preloadedElements.has(url) && typeof Audio !== 'undefined') {
      try {
        const el = new Audio(url);
        el.preload = 'auto';
        if (typeof el.load === 'function') el.load();
        preloadedElements.set(url, el);
      } catch (_) {}
    }
    if ((allowCtxInit || ctx) && !decodedBuffers.has(url) && !loadingBuffers.has(url) && typeof fetch === 'function') {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      loadingBuffers.add(url);
      fetch(url)
        .then((res) => (res && res.ok ? res.arrayBuffer() : null))
        .then((ab) => {
          if (!ab) return null;
          if (!ctx) {
            ctx = new AC();
            masterGain = ctx.createGain();
            masterGain.connect(ctx.destination);
            const { muted, vol } = getVolumeState();
            masterGain.gain.value = muted ? 0 : vol;
          }
          return ctx.decodeAudioData(ab);
        })
        .then((buf) => {
          if (buf) decodedBuffers.set(url, buf);
        })
        .catch(() => {})
        .finally(() => {
          loadingBuffers.delete(url);
        });
    }
  }

  function warmDecodedBuffers() {
    for (const item of assetOverrides.values()) {
      if (typeof item === 'string') preloadAudioUrl(item, true);
    }
  }

  function registerAudioAsset(cueId, urlOrAudio) {
    assetOverrides.set(cueId, urlOrAudio);
    if (typeof urlOrAudio === 'string') {
      preloadAudioUrl(urlOrAudio, false);
    }
  }

  function getRegisteredAsset(cueId) {
    return assetOverrides.get(cueId) || null;
  }

  function playOverride(cueId, gainMult = 1.0) {
    const item = assetOverrides.get(cueId);
    if (!item) return false;
    const { muted, vol } = getVolumeState();
    const targetGain = muted ? 0 : Math.max(0, Math.min(1, vol * gainMult));

    // Prefer sample-accurate Web Audio buffer playback when already decoded.
    if (typeof item === 'string' && decodedBuffers.has(item)) {
      const c = ensureCtx();
      if (c && masterGain) {
        try {
          const src = c.createBufferSource();
          src.buffer = decodedBuffers.get(item);
          if (gainMult !== 1.0) {
            const g = c.createGain();
            g.gain.value = gainMult;
            src.connect(g);
            g.connect(masterGain);
          } else {
            src.connect(masterGain);
          }
          src.start(c.currentTime);
          return true;
        } catch (_) {
          // Fall through to HTMLAudioElement playback.
        }
      }
    }

    try {
      const cachedEl = typeof item === 'string' ? preloadedElements.get(item) : null;
      const a = typeof item === 'string'
        ? (cachedEl && typeof cachedEl.cloneNode === 'function' ? cachedEl.cloneNode() : new Audio(item))
        : (typeof item.cloneNode === 'function' ? item.cloneNode() : item);
      a.volume = targetGain;
      if (a.play) {
        const p = a.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function tone(freq, dur, type = 'sine', gainVal = 0.25, endFreq = null, delay = 0) {
    const c = ensureCtx();
    if (!c || !masterGain) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq != null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    g.gain.setValueAtTime(gainVal, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst(dur, gainVal = 0.2, filterFreq = 1200, delay = 0) {
    const c = ensureCtx();
    if (!c || !masterGain) return;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.value = gainVal;
    src.connect(filter);
    filter.connect(g);
    g.connect(masterGain);
    src.start(c.currentTime + delay);
  }

  function duckBgm(seconds = 0.3) {
    if (!bgmEl) return;
    const baseVol = typeof UXSettings !== 'undefined' ? (UXSettings.get('volume') ?? 0.65) : 0.65;
    bgmEl.volume = baseVol * 0.25;
    setTimeout(() => {
      if (bgmEl) bgmEl.volume = (typeof UXSettings !== 'undefined' && UXSettings.get('muted')) ? 0 : baseVol;
    }, seconds * 1000);
  }

  function setBgmTrack(url) {
    if (typeof Audio === 'undefined') return;
    if (bgmEl) { bgmEl.pause(); bgmEl = null; }
    if (!url) return;
    bgmEl = new Audio(url);
    bgmEl.loop = true;
    bgmEl.volume = (typeof UXSettings !== 'undefined' && UXSettings.get('muted')) ? 0 : (UXSettings.get('volume') ?? 0.65);
    bgmEl.play().catch(() => {});
  }

  const cues = {
    hoverTick() {
      if (isDebounced('hoverTick', 60)) return;
      if (!playOverride('hoverTick')) tone(720, 0.035, 'triangle', 0.08, 520);
    },
    targetLock() {
      if (isDebounced('targetLock', 70)) return;
      if (!playOverride('targetLock')) {
        tone(880, 0.06, 'sine', 0.14);
        tone(1320, 0.08, 'sine', 0.12, null, 0.045);
      }
    },
    forcePitch(hasUltra) {
      if (!playOverride('forcePitch')) {
        const base = hasUltra ? 660 : 440;
        tone(base, 0.14, 'triangle', 0.18, base * 1.5);
        if (hasUltra) tone(990, 0.18, 'sine', 0.14, 1320, 0.05);
      }
    },
    exceedActivate() {
      if (!playOverride('exceedActivate')) {
        noiseBurst(0.18, 0.25, 2400);
        tone(220, 0.35, 'sawtooth', 0.16, 440);
        tone(330, 0.4, 'triangle', 0.16, 660, 0.08);
        tone(440, 0.45, 'sine', 0.2, 880, 0.16);
      }
    },
    deckReshuffle() {
      if (!playOverride('deckReshuffle')) {
        tone(110, 0.6, 'sine', 0.28, 75);
        tone(165, 0.45, 'triangle', 0.14, 110, 0.04);
      }
    },
    strikeReveal() {
      if (!playOverride('strikeReveal')) noiseBurst(0.12, 0.18, 1600);
    },
    speedResolved(tie) {
      if (!playOverride('speedResolved')) {
        if (tie) {
          tone(1040, 0.16, 'square', 0.14, 780);
          tone(1380, 0.14, 'triangle', 0.14, 920, 0.03);
        } else {
          tone(600, 0.11, 'sawtooth', 0.14, 1400);
        }
      }
    },
    guardHeld() {
      if (!playOverride('guardHeld')) {
        tone(130, 0.14, 'triangle', 0.24, 80);
        tone(260, 0.16, 'sine', 0.1, 320, 0.04);
      }
    },
    guardBreak() {
      if (!playOverride('guardBreak')) {
        noiseBurst(0.24, 0.32, 2800);
        tone(120, 0.35, 'sawtooth', 0.28, 38);
      }
    },
    hadokenLaunch(cardKey, boosted = false) {
      const norm = String(cardKey || '').replace(/^gg_/, '');
      if (norm === 'metsu_hadoken') {
        if (!playOverride('metsuHadoken')) {
          // Deep resonant charge hum -> thunderous plasma wave roar -> electric Denjin crackle
          tone(92, 0.24, 'sawtooth', 0.22, 165, 0);
          tone(184, 0.22, 'triangle', 0.16, 360, 0.04);
          noiseBurst(0.18, 0.22, 2600, 0.08);
          noiseBurst(0.42, 0.36, 920, 0.22);
          tone(140, 0.48, 'sawtooth', 0.30, 44, 0.22);
          tone(680, 0.28, 'sine', 0.16, 220, 0.24);
          noiseBurst(0.24, 0.26, 3400, 0.30);
          duckBgm(0.55);
        }
        return true;
      }
      if (norm === 'hadoken_ken') {
        if (isDebounced('kenHadoken', 350)) return true;
        const playedMp3 = playOverride('kenHadoken', 1.0);
        if (playedMp3) {
          // Layer a subtle fiery ignition whoosh under Ken's bright Hadoken shout.
          noiseBurst(0.14, 0.14, 1500, 0.06);
          noiseBurst(0.24, 0.11, 720, 0.11);
          tone(210, 0.18, 'sawtooth', 0.08, 72, 0.08);
          if (boosted) {
            tone(380, 0.16, 'triangle', 0.10, 160, 0.10);
          }
          duckBgm(0.95);
        } else {
          // Explosive fire ignition snap + crackling fiery roar
          noiseBurst(0.14, 0.28, 1500, 0.06);
          noiseBurst(0.26, 0.24, 720, 0.11);
          tone(210, 0.22, 'sawtooth', 0.22, 72, 0.08);
          tone(380, 0.16, 'triangle', boosted ? 0.18 : 0.12, 160, 0.10);
        }
        return true;
      }
      if (norm === 'hadoken_ryu') {
        if (isDebounced('ryuHadoken', 350)) return true;
        const playedMp3 = playOverride('ryuHadoken', 1.0);
        if (playedMp3) {
          // Layer a subtle ki wave release under the intense MP3 shout so the voice stays dominant.
          tone(240, 0.18, 'sine', 0.08, 520, 0.07);
          noiseBurst(0.24, 0.12, 1850, 0.09);
          if (boosted) {
            noiseBurst(0.16, 0.16, 3600, 0.14);
            tone(1180, 0.12, 'square', 0.07, 640, 0.14);
          }
          duckBgm(0.95);
        } else {
          // Focused harmonic Ansatsuken ki surge + laminar wind whoosh (+ Denjin zap if boosted)
          tone(240, 0.20, 'sine', 0.20, 520, 0.05);
          tone(480, 0.24, 'triangle', 0.16, 220, 0.10);
          noiseBurst(0.22, 0.20, 1850, 0.10);
          if (boosted) {
            noiseBurst(0.16, 0.22, 3600, 0.14);
            tone(1180, 0.12, 'square', 0.09, 640, 0.14);
          }
        }
        return true;
      }
      return false;
    },
    shoryukenLaunch(cardKey, boosted = false) {
      const norm = String(cardKey || '').replace(/^gg_/, '');
      if (norm === 'metsu_shoryuken') {
        if (isDebounced('ryuMetsuShoryuken', 400)) return true;
        const playedMp3 = playOverride('ryuShoryuken', 1.0);
        if (playedMp3) {
          // Deep Ultra dragon-wind and sub-bass bed layered under Ryu's Shoryuken shout.
          tone(96, 0.42, 'sine', 0.26, 38, 0.04);
          noiseBurst(0.36, 0.18, 1200, 0.05);
          tone(180, 0.36, 'sawtooth', 0.10, 740, 0.05);
          noiseBurst(0.24, 0.16, 2800, 0.12);
          if (boosted) {
            noiseBurst(0.22, 0.16, 3400, 0.16);
          }
          duckBgm(1.3);
        } else {
          tone(96, 0.48, 'sine', 0.32, 34, 0.02);
          noiseBurst(0.38, 0.30, 1200, 0.04);
          tone(160, 0.40, 'sawtooth', 0.26, 760, 0.04);
          tone(320, 0.32, 'triangle', 0.18, 980, 0.08);
          duckBgm(1.3);
        }
        return true;
      }
      if (norm === 'shoryuken_ryu') {
        if (isDebounced('ryuShoryuken', 400)) return true;
        const playedMp3 = playOverride('ryuShoryuken', 1.0);
        if (playedMp3) {
          // Rising Ansatsuken dragon wind whoosh under Ryu's Shoryuken shout.
          noiseBurst(0.28, 0.12, 1400, 0.06);
          tone(190, 0.30, 'sawtooth', 0.07, 620, 0.05);
          if (boosted) {
            noiseBurst(0.18, 0.14, 3000, 0.12);
          }
          duckBgm(1.1);
        } else {
          noiseBurst(0.28, 0.24, 1400, 0.04);
          tone(170, 0.34, 'sawtooth', 0.22, 680, 0.04);
          tone(340, 0.28, 'triangle', 0.16, 880, 0.08);
        }
        return true;
      }
      if (norm === 'shoryuken_ken') {
        if (isDebounced('kenShoryuken', 400)) return true;
        const playedMp3 = playOverride('kenShoryuken', 1.0);
        if (playedMp3) {
          // Fiery rising Shoryuken blaze crackle under Ken's brighter shout.
          noiseBurst(0.20, 0.14, 1100, 0.05);
          noiseBurst(0.32, 0.12, 2400, 0.10);
          tone(220, 0.32, 'sawtooth', 0.08, 760, 0.05);
          if (boosted) {
            noiseBurst(0.22, 0.15, 3200, 0.14);
          }
          duckBgm(1.1);
        } else {
          noiseBurst(0.24, 0.28, 1050, 0.03);
          noiseBurst(0.34, 0.24, 2400, 0.08);
          tone(210, 0.36, 'sawtooth', 0.24, 780, 0.04);
        }
        return true;
      }
      return false;
    },
    tyrisSpellLaunch(cardKey, boosted = false) {
      const norm = String(cardKey || '').replace(/^gg_/, '');
      if (norm === 'tyris_ember_bolt') {
        if (isDebounced('tyrisEmberBolt', 250)) return true;
        noiseBurst(0.20, boosted ? 0.22 : 0.18, 1450, 0.02);
        tone(260, 0.22, 'sawtooth', 0.12, 540, 0.02);
        tone(420, 0.18, 'triangle', 0.10, 190, 0.06);
        if (boosted) noiseBurst(0.16, 0.16, 2600, 0.08);
        return true;
      }
      if (norm === 'tyris_flame_ward') {
        if (isDebounced('tyrisFlameWard', 250)) return true;
        tone(523.25, 0.26, 'triangle', 0.14, 659.25, 0.0);
        tone(261.63, 0.36, 'sine', 0.14, 293.66, 0.04);
        noiseBurst(0.24, 0.12, 1800, 0.03);
        if (boosted) tone(783.99, 0.22, 'sine', 0.10, 1046.5, 0.08);
        return true;
      }
      if (norm === 'tyris_magic_potion') {
        if (isDebounced('tyrisMagicPotion', 250)) return true;
        tone(587.33, 0.16, 'sine', 0.13, 659.25, 0.0);
        tone(783.99, 0.18, 'sine', 0.13, 880, 0.06);
        tone(1046.5, 0.24, 'triangle', 0.11, 1174.66, 0.12);
        noiseBurst(0.14, 0.08, 3200, 0.08);
        if (boosted) tone(1318.5, 0.22, 'sine', 0.09, 1568, 0.16);
        return true;
      }
      if (norm === 'tyris_fire_pillars') {
        if (isDebounced('tyrisFirePillars', 350)) return true;
        noiseBurst(0.42, 0.26, 780, 0.0);
        noiseBurst(0.36, 0.22, 1300, 0.10);
        tone(110, 0.44, 'sawtooth', 0.18, 52, 0.02);
        tone(78, 0.48, 'sine', 0.24, 34, 0.04);
        if (boosted) noiseBurst(0.26, 0.20, 2200, 0.16);
        duckBgm(0.9);
        return true;
      }
      if (norm === 'tyris_dragons_breath') {
        if (isDebounced('tyrisDragonsBreath', 400)) return true;
        noiseBurst(0.58, 0.30, 680, 0.0);
        noiseBurst(0.46, 0.24, 1600, 0.12);
        tone(145, 0.56, 'sawtooth', 0.22, 46, 0.02);
        tone(92, 0.62, 'sine', 0.30, 28, 0.04);
        if (boosted) noiseBurst(0.30, 0.22, 2400, 0.18);
        duckBgm(1.3);
        return true;
      }
      return false;
    },
    strikeCast(cardKey, boosted = false) {
      const ck = String(cardKey || '').replace(/^gg_/, '');
      if (ck === 'hadoken_ryu' || ck === 'hadoken_ken' || ck === 'metsu_hadoken') {
        cues.hadokenLaunch(ck, boosted);
      } else if (ck === 'shoryuken_ryu' || ck === 'shoryuken_ken' || ck === 'metsu_shoryuken') {
        cues.shoryukenLaunch(ck, boosted);
      } else if (
        ck === 'tyris_ember_bolt' ||
        ck === 'tyris_flame_ward' ||
        ck === 'tyris_magic_potion' ||
        ck === 'tyris_fire_pillars' ||
        ck === 'tyris_dragons_breath'
      ) {
        cues.tyrisSpellLaunch(ck, boosted);
      }
    },
    strikeImpact(dmg, payload = null) {
      const ck = payload && payload.cardKey ? String(payload.cardKey).replace(/^gg_/, '') : '';
      const isMetsu = ck === 'metsu_hadoken';
      const isHadoken = ck === 'hadoken_ryu' || ck === 'hadoken_ken' || isMetsu;
      const isMetsuShoryu = ck === 'metsu_shoryuken';
      const isShoryuken = ck === 'shoryuken_ryu' || ck === 'shoryuken_ken' || isMetsuShoryu;
      const isTyrisSpell = ck === 'tyris_ember_bolt' ||
        ck === 'tyris_flame_ward' ||
        ck === 'tyris_magic_potion' ||
        ck === 'tyris_fire_pillars' ||
        ck === 'tyris_dragons_breath';
      if (dmg <= 0) {
        cues.guardHeld();
        return;
      }
      if (isHadoken) {
        noiseBurst(isMetsu ? 0.30 : 0.18, isMetsu ? 0.38 : 0.28, ck === 'hadoken_ken' ? 800 : 1050, 0);
        tone(isMetsu ? 88 : 135, isMetsu ? 0.42 : 0.20, 'sine', isMetsu ? 0.36 : 0.24, 34, 0);
        return;
      }
      if (isShoryuken) {
        noiseBurst(isMetsuShoryu ? 0.28 : 0.18, isMetsuShoryu ? 0.36 : 0.28, ck === 'shoryuken_ken' ? 850 : 950, 0);
        tone(isMetsuShoryu ? 86 : 110, isMetsuShoryu ? 0.38 : 0.26, 'sine', isMetsuShoryu ? 0.34 : 0.26, isMetsuShoryu ? 30 : 36, 0);
        return;
      }
      if (isTyrisSpell) {
        if (ck === 'tyris_magic_potion') {
          tone(783.99, 0.20, 'triangle', 0.18, 1046.5, 0);
          noiseBurst(0.14, 0.16, 2600, 0);
        } else if (ck === 'tyris_fire_pillars' || ck === 'tyris_dragons_breath') {
          const isBreath = ck === 'tyris_dragons_breath';
          noiseBurst(isBreath ? 0.34 : 0.26, isBreath ? 0.36 : 0.30, isBreath ? 680 : 820, 0);
          tone(isBreath ? 76 : 92, isBreath ? 0.46 : 0.36, 'sine', isBreath ? 0.34 : 0.28, 30, 0);
        } else {
          noiseBurst(0.18, 0.24, 1100, 0);
          tone(150, 0.20, 'sawtooth', 0.20, 58, 0);
        }
        return;
      }
      if (!playOverride('strikeHit')) {
        if (dmg <= 3) {
          noiseBurst(0.08, 0.18, 1100);
          tone(190, 0.09, 'triangle', 0.2, 80);
        } else if (dmg <= 6) {
          noiseBurst(0.14, 0.26, 900);
          tone(140, 0.16, 'sawtooth', 0.25, 55);
        } else {
          noiseBurst(0.22, 0.35, 700);
          tone(95, 0.35, 'sine', 0.35, 32);
          duckBgm(0.3);
        }
      }
    },
    strikeHit(dmg, payload = null) {
      const ck = payload && payload.cardKey ? String(payload.cardKey).replace(/^gg_/, '') : '';
      const boosted = !!(payload && (payload.criticalPaid || payload.isEX));
      const isHadoken = ck === 'hadoken_ryu' || ck === 'hadoken_ken' || ck === 'metsu_hadoken';
      if (isHadoken) {
        cues.hadokenLaunch(ck, boosted);
        const impactDelay = ck === 'metsu_hadoken' ? 0.62 : 0.38;
        if (dmg > 0) {
          noiseBurst(ck === 'metsu_hadoken' ? 0.30 : 0.18, ck === 'metsu_hadoken' ? 0.38 : 0.28, ck === 'hadoken_ken' ? 800 : 1050, impactDelay);
          tone(ck === 'metsu_hadoken' ? 88 : 135, ck === 'metsu_hadoken' ? 0.42 : 0.20, 'sine', ck === 'metsu_hadoken' ? 0.36 : 0.24, 34, impactDelay);
        } else {
          setTimeout(() => cues.guardHeld(), Math.round(impactDelay * 1000));
        }
        return;
      }
      const isMetsuShoryu = ck === 'metsu_shoryuken';
      const isShoryuken = ck === 'shoryuken_ryu' || ck === 'shoryuken_ken' || isMetsuShoryu;
      if (isShoryuken) {
        cues.shoryukenLaunch(ck, boosted);
        if (dmg <= 0) {
          setTimeout(() => cues.guardHeld(), 65);
          return;
        }
        noiseBurst(isMetsuShoryu ? 0.28 : 0.18, isMetsuShoryu ? 0.36 : 0.28, ck === 'shoryuken_ken' ? 850 : 950, 0.06);
        tone(isMetsuShoryu ? 86 : 110, isMetsuShoryu ? 0.38 : 0.26, 'sine', isMetsuShoryu ? 0.34 : 0.26, isMetsuShoryu ? 30 : 36, 0.06);
        return;
      }
      const isTyrisSpell = ck === 'tyris_ember_bolt' ||
        ck === 'tyris_flame_ward' ||
        ck === 'tyris_magic_potion' ||
        ck === 'tyris_fire_pillars' ||
        ck === 'tyris_dragons_breath';
      if (isTyrisSpell) {
        cues.tyrisSpellLaunch(ck, boosted);
        const impactDelay = (ck === 'tyris_fire_pillars' || ck === 'tyris_dragons_breath') ? 0.28 : 0.18;
        if (dmg > 0) {
          if (ck === 'tyris_magic_potion') {
            tone(783.99, 0.20, 'triangle', 0.18, 1046.5, impactDelay);
            noiseBurst(0.14, 0.16, 2600, impactDelay);
          } else if (ck === 'tyris_fire_pillars' || ck === 'tyris_dragons_breath') {
            const isBreath = ck === 'tyris_dragons_breath';
            noiseBurst(isBreath ? 0.34 : 0.26, isBreath ? 0.36 : 0.30, isBreath ? 680 : 820, impactDelay);
            tone(isBreath ? 76 : 92, isBreath ? 0.46 : 0.36, 'sine', isBreath ? 0.34 : 0.28, 30, impactDelay);
          } else {
            noiseBurst(0.18, 0.24, 1100, impactDelay);
            tone(150, 0.20, 'sawtooth', 0.20, 58, impactDelay);
          }
        } else {
          setTimeout(() => cues.guardHeld(), Math.round(impactDelay * 1000));
        }
        return;
      }
      if (dmg <= 0) { cues.guardHeld(); return; }
      if (!playOverride('strikeHit')) {
        if (dmg <= 3) {
          noiseBurst(0.08, 0.18, 1100);
          tone(190, 0.09, 'triangle', 0.2, 80);
        } else if (dmg <= 6) {
          noiseBurst(0.14, 0.26, 900);
          tone(140, 0.16, 'sawtooth', 0.25, 55);
        } else {
          noiseBurst(0.22, 0.35, 700);
          tone(95, 0.35, 'sine', 0.35, 32);
          duckBgm(0.3);
        }
      }
    },
    koFinish() {
      if (!playOverride('koFinish')) {
        tone(80, 0.7, 'sawtooth', 0.3, 28);
        tone(523, 0.45, 'triangle', 0.2, 261, 0.08);
      }
      if (bgmEl) { bgmEl.pause(); }
    },
    finishHim() {
      if (!playOverride('finishHim')) {
        // Dramatic low gong + resonant Netherrealm brass swell
        tone(65, 0.85, 'sawtooth', 0.28, 42);
        tone(130.8, 0.65, 'triangle', 0.24, 98, 0.04);
        noiseBurst(0.22, 0.24, 620, 0.02);
        tone(196, 0.55, 'sawtooth', 0.14, 146.8, 0.14);
      }
      duckBgm(0.45);
    },
    fatalityWin() {
      if (!playOverride('fatalityWin')) {
        // Heavy cinematic impact + descending dark triad
        noiseBurst(0.32, 0.36, 520, 0);
        tone(73.4, 0.95, 'sawtooth', 0.34, 29, 0);
        tone(220, 0.45, 'sawtooth', 0.18, 155.6, 0.12);
        tone(146.8, 0.75, 'triangle', 0.22, 73.4, 0.30);
      }
      if (bgmEl) { bgmEl.pause(); }
    },
  };

  // Register bundled MP3 voice clips for Ryu & Ken Hadoken/Shoryuken.
  for (const [cueId, url] of Object.entries(VOICE_ASSETS)) {
    registerAudioAsset(cueId, url);
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    const unlockOnce = () => {
      ensureCtx();
      warmDecodedBuffers();
      window.removeEventListener('pointerdown', unlockOnce, true);
      window.removeEventListener('keydown', unlockOnce, true);
    };
    window.addEventListener('pointerdown', unlockOnce, true);
    window.addEventListener('keydown', unlockOnce, true);
  }

  if (typeof EventBus !== 'undefined') {
    EventBus.on('OnCardHoverStart', () => cues.hoverTick());
    EventBus.on('OnTargetLockChanged', (p) => { if (p && p.locked) cues.targetLock(); });
    EventBus.on('OnForcePitched', (p) => cues.forcePitch(!!(p && p.hasUltra)));
    EventBus.on('OnExceedActivated', () => cues.exceedActivate());
    EventBus.on('OnDeckReshuffled', () => cues.deckReshuffle());
    EventBus.on('OnStrikeReveal', () => cues.strikeReveal());
    EventBus.on('OnSpeedResolved', (p) => cues.speedResolved(!!(p && p.tie)));
    EventBus.on('OnGuardBreak', () => cues.guardBreak());
    EventBus.on('OnStrikePhase', (p) => {
      const step = p && p.step;
      if (!step || step.phase !== 'range' || step.hitLanded !== false) return;
      const actorSide = p.strikeInfo && p.strikeInfo.sides && step.actor ? p.strikeInfo.sides[step.actor] : null;
      const ck = String(step.cardKey || (actorSide && actorSide.cardKey) || '').replace(/^gg_/, '');
      const boosted = !!((step && (step.criticalPaid || step.isEX)) || (actorSide && (actorSide.criticalPaid || actorSide.isEX)));
      if (ck === 'hadoken_ryu' || ck === 'hadoken_ken' || ck === 'metsu_hadoken') {
        cues.hadokenLaunch(ck, boosted);
      } else if (ck === 'shoryuken_ryu' || ck === 'shoryuken_ken' || ck === 'metsu_shoryuken') {
        cues.shoryukenLaunch(ck, boosted);
      } else if (
        ck === 'tyris_ember_bolt' ||
        ck === 'tyris_flame_ward' ||
        ck === 'tyris_magic_potion' ||
        ck === 'tyris_fire_pillars' ||
        ck === 'tyris_dragons_breath'
      ) {
        cues.tyrisSpellLaunch(ck, boosted);
      }
    });
    EventBus.on('OnStrikeCast', (p) => {
      if (!p) return;
      cues.strikeCast(p.cardKey, !!(p.criticalPaid || p.isEX));
    });
    EventBus.on('OnStrikeContact', (p) => {
      if (!p) return;
      cues.strikeImpact(p.damage != null ? p.damage : 1, p);
    });
    EventBus.on('OnStrikeHit', (p) => {
      const attId = p && (p.playerId || p.actor);
      const stageDefer = typeof StandeeStage !== 'undefined' &&
        StandeeStage.isFighterActive &&
        StandeeStage.isFighterActive(attId) &&
        !(typeof UXSettings !== 'undefined' && UXSettings.get && UXSettings.get('reducedHitStop'));
      if (stageDefer) return;
      cues.strikeHit(p ? p.damage : 1, p);
    });
    EventBus.on('OnLethalDetected', () => cues.koFinish());
    EventBus.on('OnFatalityUnlocked', () => cues.finishHim());
    EventBus.on('OnFatalityWin', () => cues.fatalityWin());
  }

  return { registerAudioAsset, getRegisteredAsset, setBgmTrack, duckBgm, cues };
})();
