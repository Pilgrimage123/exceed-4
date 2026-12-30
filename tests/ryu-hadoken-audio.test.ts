import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const AUDIO_DIR = path.join(ROOT, 'public', 'assets', 'audio');
const AUDIO_JS_PATH = path.join(ROOT, 'game', 'audio.js');
const EVENTS_JS_PATH = path.join(ROOT, 'game', 'events.js');

const EXPECTED_CLIPS = [
  { cueId: 'ryuHadoken', file: 'ryu_hadoken.mp3', cardKey: 'hadoken_ryu' },
  { cueId: 'ryuShoryuken', file: 'ryu_shoryuken.mp3', cardKey: 'shoryuken_ryu' },
  { cueId: 'kenHadoken', file: 'ken_hadoken.mp3', cardKey: 'hadoken_ken' },
  { cueId: 'kenShoryuken', file: 'ken_shoryuken.mp3', cardKey: 'shoryuken_ken' },
];

interface PlayCall {
  src: string;
  volume: number;
}

function loadAudioSandbox(opts: { muted?: boolean; volume?: number; staticAssetRev?: string; now?: () => number } = {}) {
  const plays: PlayCall[] = [];
  const loadedUrls: string[] = [];

  class FakeAudio {
    src: string;
    preload = 'none';
    volume = 1;
    loop = false;

    constructor(src = '') {
      this.src = src;
    }

    load() {
      loadedUrls.push(this.src);
    }

    cloneNode() {
      const cloned = new FakeAudio(this.src);
      cloned.preload = this.preload;
      cloned.volume = this.volume;
      return cloned;
    }

    play() {
      plays.push({ src: this.src, volume: this.volume });
      return Promise.resolve();
    }

    pause() {}
  }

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
    Date: opts.now ? { now: opts.now } : Date,
    Promise,
    setTimeout,
    clearTimeout,
    Audio: FakeAudio,
    STATIC_ASSET_REV: opts.staticAssetRev,
    UXSettings: {
      get(key: string) {
        if (key === 'muted') return !!opts.muted;
        if (key === 'volume') return opts.volume ?? 0.65;
        return undefined;
      },
    },
    window: {
      addEventListener() {},
      removeEventListener() {},
    },
  };

  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(EVENTS_JS_PATH, 'utf8'), sandbox, { filename: 'game/events.js' });
  vm.runInContext(
    `${fs.readFileSync(AUDIO_JS_PATH, 'utf8')}\nglobalThis.__AudioManager = AudioManager;\nglobalThis.__EventBus = EventBus;`,
    sandbox,
    { filename: 'game/audio.js' }
  );

  return {
    AudioManager: sandbox.__AudioManager as {
      registerAudioAsset: (cueId: string, asset: unknown) => void;
      getRegisteredAsset: (cueId: string) => unknown;
      cues: {
        hadokenLaunch: (cardKey: string, boosted?: boolean) => boolean;
        shoryukenLaunch: (cardKey: string, boosted?: boolean) => boolean;
        tyrisSpellLaunch: (cardKey: string, boosted?: boolean) => boolean;
      };
    },
    EventBus: sandbox.__EventBus as {
      emit: (name: string, payload?: Record<string, unknown>) => void;
    },
    plays,
    loadedUrls,
  };
}

test('all four Ryu & Ken MP3 voice assets exist, are valid MP3s, and are distinct files', () => {
  const sizesAndHashes = new Set<string>();
  for (const clip of EXPECTED_CLIPS) {
    const full = path.join(AUDIO_DIR, clip.file);
    assert.ok(fs.existsSync(full), `${clip.file} must exist`);
    const buf = fs.readFileSync(full);
    assert.ok(buf.length > 5_000 && buf.length < 250_000, `Unexpected MP3 size for ${clip.file}: ${buf.length}`);
    const hasId3 = buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33;
    const hasFrameSync = buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
    assert.ok(hasId3 || hasFrameSync, `${clip.file} must start with ID3 tag or MPEG sync`);
    const sig = `${buf.length}:${buf.subarray(0, 64).toString('hex')}`;
    assert.ok(!sizesAndHashes.has(sig), `${clip.file} must be a distinct recording`);
    sizesAndHashes.add(sig);
  }
});

test('AudioManager preloads all four distinct MP3 clips with cache-bust revision', () => {
  const { AudioManager, loadedUrls } = loadAudioSandbox({ staticAssetRev: 'rev9876543' });
  const expectedUrls = EXPECTED_CLIPS.map((c) => `/assets/audio/${c.file}?v=rev9876543`);
  for (const clip of EXPECTED_CLIPS) {
    assert.equal(AudioManager.getRegisteredAsset(clip.cueId), `/assets/audio/${clip.file}?v=rev9876543`);
  }
  assert.deepEqual(loadedUrls.sort(), [...expectedUrls].sort());
});

test('each Ryu & Ken Hadoken and Shoryuken triggers its own MP3 on hit and on range whiff', () => {
  for (const clip of EXPECTED_CLIPS) {
    const hitCtx = loadAudioSandbox({ volume: 0.72 });
    hitCtx.EventBus.emit('OnStrikeHit', {
      playerId: 'p1',
      actor: 'p1',
      damage: 4,
      cardKey: clip.cardKey,
    });
    assert.equal(hitCtx.plays.length, 1, `${clip.cardKey} hit must play once`);
    assert.equal(hitCtx.plays[0].src, `/assets/audio/${clip.file}`);
    assert.equal(hitCtx.plays[0].volume, 0.72);

    const whiffCtx = loadAudioSandbox({ volume: 0.55 });
    whiffCtx.EventBus.emit('OnStrikePhase', {
      phase: 'range',
      step: { phase: 'range', actor: 'p2', hitLanded: false, cardKey: clip.cardKey },
      strikeInfo: { sides: { p2: { cardKey: clip.cardKey } } },
    });
    assert.equal(whiffCtx.plays.length, 1, `${clip.cardKey} whiff must play once`);
    assert.equal(whiffCtx.plays[0].src, `/assets/audio/${clip.file}`);
    assert.equal(whiffCtx.plays[0].volume, 0.55);
  }
});

test('AudioManager respects mute setting and debounces rapid duplicate shouts for Hadoken and Shoryuken', () => {
  let t = 1000;
  const ctx = loadAudioSandbox({ muted: true, volume: 0.8, now: () => t });

  ctx.AudioManager.cues.hadokenLaunch('hadoken_ken');
  assert.equal(ctx.plays.length, 1);
  assert.equal(ctx.plays[0].volume, 0);
  t = 1100;
  ctx.AudioManager.cues.hadokenLaunch('hadoken_ken');
  assert.equal(ctx.plays.length, 1, 'Ken Hadoken duplicate within cooldown must be debounced');
  t = 1500;
  ctx.AudioManager.cues.hadokenLaunch('hadoken_ken');
  assert.equal(ctx.plays.length, 2);

  t = 2000;
  ctx.AudioManager.cues.shoryukenLaunch('shoryuken_ryu');
  assert.equal(ctx.plays.length, 3);
  assert.equal(ctx.plays[2].volume, 0);
  t = 2200;
  ctx.AudioManager.cues.shoryukenLaunch('shoryuken_ryu');
  assert.equal(ctx.plays.length, 3, 'Ryu Shoryuken duplicate within cooldown must be debounced');
  t = 2500;
  ctx.AudioManager.cues.shoryukenLaunch('shoryuken_ryu');
  assert.equal(ctx.plays.length, 4);
});

test('other fighters moves do not trigger Ryu or Ken MP3 clips', () => {
  const { EventBus, plays } = loadAudioSandbox({ volume: 0.8 });
  EventBus.emit('OnStrikeHit', { playerId: 'p1', actor: 'p1', damage: 4, cardKey: 'gohadoken' });
  EventBus.emit('OnStrikeHit', { playerId: 'p1', actor: 'p1', damage: 4, cardKey: 'cross' });
  assert.equal(plays.length, 0);
});

test('metsu_shoryuken plays ryu_shoryuken.mp3 on hit, cast, and whiff with debouncing', () => {
  let t = 1000;
  const hitCtx = loadAudioSandbox({ volume: 0.78, now: () => t });
  hitCtx.EventBus.emit('OnStrikeHit', { playerId: 'p1', actor: 'p1', damage: 6, cardKey: 'metsu_shoryuken' });
  assert.equal(hitCtx.plays.length, 1);
  assert.equal(hitCtx.plays[0].src, '/assets/audio/ryu_shoryuken.mp3');
  assert.equal(hitCtx.plays[0].volume, 0.78);
  t = 1100;
  hitCtx.EventBus.emit('OnStrikeHit', { playerId: 'p1', actor: 'p1', damage: 6, cardKey: 'metsu_shoryuken' });
  assert.equal(hitCtx.plays.length, 1, 'duplicate metsu_shoryuken within cooldown must be debounced');
  t = 1500;
  hitCtx.EventBus.emit('OnStrikeCast', { playerId: 'p1', actor: 'p1', cardKey: 'metsu_shoryuken' });
  assert.equal(hitCtx.plays.length, 2);
  assert.equal(hitCtx.plays[1].src, '/assets/audio/ryu_shoryuken.mp3');

  const whiffCtx = loadAudioSandbox({ volume: 0.6 });
  whiffCtx.EventBus.emit('OnStrikePhase', {
    phase: 'range',
    step: { phase: 'range', actor: 'p2', hitLanded: false, cardKey: 'metsu_shoryuken' },
    strikeInfo: { sides: { p2: { cardKey: 'metsu_shoryuken' } } },
  });
  assert.equal(whiffCtx.plays.length, 1);
  assert.equal(whiffCtx.plays[0].src, '/assets/audio/ryu_shoryuken.mp3');
  assert.equal(whiffCtx.plays[0].volume, 0.6);
});

test('metsu_hadoken whiff triggers cleanly via OnStrikePhase without throwing', () => {
  const { EventBus, plays } = loadAudioSandbox({ volume: 0.7 });
  assert.doesNotThrow(() => {
    EventBus.emit('OnStrikePhase', {
      phase: 'range',
      step: { phase: 'range', actor: 'p1', hitLanded: false, cardKey: 'metsu_hadoken' },
      strikeInfo: { sides: { p1: { cardKey: 'metsu_hadoken' } } },
    });
  });
  assert.equal(plays.length, 0, 'metsu_hadoken uses synth fallback without Ryu/Ken MP3 overrides');
});

test('Tyris spell and dragon cues fire procedurally without triggering Ryu/Ken MP3 clips', () => {
  const tyrisCards = [
    'tyris_ember_bolt',
    'tyris_flame_ward',
    'tyris_magic_potion',
    'tyris_fire_pillars',
    'tyris_dragons_breath',
  ];
  const { AudioManager, EventBus, plays } = loadAudioSandbox({ volume: 0.75 });
  for (const cardKey of tyrisCards) {
    assert.equal(AudioManager.cues.tyrisSpellLaunch(cardKey), true, `${cardKey} returns true from tyrisSpellLaunch`);
    assert.doesNotThrow(() => {
      EventBus.emit('OnStrikeCast', { playerId: 'p1', actor: 'p1', cardKey });
      EventBus.emit('OnStrikeContact', { playerId: 'p1', actor: 'p1', damage: 5, cardKey });
      EventBus.emit('OnStrikeHit', { playerId: 'p1', actor: 'p1', damage: 5, cardKey });
      EventBus.emit('OnStrikePhase', {
        phase: 'range',
        step: { phase: 'range', actor: 'p1', hitLanded: false, cardKey },
        strikeInfo: { sides: { p1: { cardKey } } },
      });
    });
  }
  assert.equal(plays.length, 0, 'Tyris procedural cues must not trigger Ryu/Ken MP3 clips');
});
