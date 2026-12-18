// Procedural Web Audio API SFX synthesizer + swappable asset-override registry.
// Subscribes to EventBus; zero external audio assets required to run offline.

const AudioManager = (() => {
  let ctx = null;
  let masterGain = null;
  let bgmEl = null;
  const assetOverrides = new Map();
  const lastCueTime = new Map();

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
    const muted = typeof UXSettings !== 'undefined' && UXSettings.get('muted');
    const vol = typeof UXSettings !== 'undefined' ? (UXSettings.get('volume') ?? 0.65) : 0.65;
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

  function registerAudioAsset(cueId, urlOrAudio) {
    assetOverrides.set(cueId, urlOrAudio);
  }

  function playOverride(cueId) {
    const item = assetOverrides.get(cueId);
    if (!item) return false;
    try {
      const a = typeof item === 'string' ? new Audio(item) : item.cloneNode();
      const muted = typeof UXSettings !== 'undefined' && UXSettings.get('muted');
      const vol = typeof UXSettings !== 'undefined' ? (UXSettings.get('volume') ?? 0.65) : 0.65;
      a.volume = muted ? 0 : vol;
      a.play().catch(() => {});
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
        if (!playOverride('kenHadoken')) {
          // Explosive fire ignition snap + crackling fiery roar
          noiseBurst(0.14, 0.28, 1500, 0.06);
          noiseBurst(0.26, 0.24, 720, 0.11);
          tone(210, 0.22, 'sawtooth', 0.22, 72, 0.08);
          tone(380, 0.16, 'triangle', boosted ? 0.18 : 0.12, 160, 0.10);
        }
        return true;
      }
      if (norm === 'hadoken_ryu') {
        if (!playOverride('ryuHadoken')) {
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
    strikeHit(dmg, payload = null) {
      const ck = payload && payload.cardKey ? String(payload.cardKey).replace(/^gg_/, '') : '';
      const isHadoken = ck === 'hadoken_ryu' || ck === 'hadoken_ken' || ck === 'metsu_hadoken';
      if (isHadoken) {
        cues.hadokenLaunch(ck, !!(payload && (payload.criticalPaid || payload.isEX)));
        const impactDelay = ck === 'metsu_hadoken' ? 0.62 : 0.38;
        if (dmg > 0) {
          noiseBurst(ck === 'metsu_hadoken' ? 0.30 : 0.18, ck === 'metsu_hadoken' ? 0.38 : 0.28, ck === 'hadoken_ken' ? 800 : 1050, impactDelay);
          tone(ck === 'metsu_hadoken' ? 88 : 135, ck === 'metsu_hadoken' ? 0.42 : 0.20, 'sine', ck === 'metsu_hadoken' ? 0.36 : 0.24, 34, impactDelay);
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

  if (typeof EventBus !== 'undefined') {
    EventBus.on('OnCardHoverStart', () => cues.hoverTick());
    EventBus.on('OnTargetLockChanged', (p) => { if (p && p.locked) cues.targetLock(); });
    EventBus.on('OnForcePitched', (p) => cues.forcePitch(!!(p && p.hasUltra)));
    EventBus.on('OnExceedActivated', () => cues.exceedActivate());
    EventBus.on('OnDeckReshuffled', () => cues.deckReshuffle());
    EventBus.on('OnStrikeReveal', () => cues.strikeReveal());
    EventBus.on('OnSpeedResolved', (p) => cues.speedResolved(!!(p && p.tie)));
    EventBus.on('OnGuardBreak', () => cues.guardBreak());
    EventBus.on('OnStrikeHit', (p) => cues.strikeHit(p ? p.damage : 1, p));
    EventBus.on('OnLethalDetected', () => cues.koFinish());
    EventBus.on('OnFatalityUnlocked', () => cues.finishHim());
    EventBus.on('OnFatalityWin', () => cues.fatalityWin());
  }

  return { registerAudioAsset, setBgmTrack, duckBgm, cues };
})();
