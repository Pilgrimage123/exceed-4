import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  ACTION_ENERGY_SPEC,
  analyzeActionEnergy,
  analyzePortraitQuality,
  applyOverhangMask,
  computeAutoHeadshotCrop,
  computeCoverTopCenterSrcRect,
  computeFullPortraitDimensions,
  taperSquareEdgeEffects,
} from '../scripts/import-portraits.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'assets', 'portraits', 'manifest.json');
const PORTRAITS_PATH = path.join(ROOT, 'game', 'portraits.js');
const CARDS_PATH = path.join(ROOT, 'game', 'cards.js');

const VALID_STATUSES = new Set(['unaudited', 'approved', 'needs-source']);

function sha256(str: string): string {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function resolvePortraitAsset(ref: string, expectedMime: 'image/jpeg' | 'image/webp'): { buf: Buffer; canonicalHash: string } {
  assert.equal(typeof ref, 'string', 'Portrait reference must be a string');
  assert.equal(ref.includes('NaN'), false, `Portrait reference contains "NaN": ${ref.slice(0, 64)}`);
  assert.equal(ref.includes('undefined'), false, `Portrait reference contains "undefined": ${ref.slice(0, 64)}`);
  const dataPrefix = `data:${expectedMime};base64,`;
  if (ref.startsWith(dataPrefix)) {
    return {
      buf: Buffer.from(ref.slice(dataPrefix.length), 'base64'),
      canonicalHash: sha256(ref),
    };
  }
  const expectedExt = expectedMime === 'image/webp' ? '.webp' : '.jpg';
  assert.ok(
    ref.startsWith('/assets/portraits/') && ref.endsWith(expectedExt),
    `Portrait must be ${dataPrefix}... or /assets/portraits/*${expectedExt} (got ${ref.slice(0, 64)})`
  );
  const abs = path.join(ROOT, 'public', ref.slice(1));
  assert.ok(fs.existsSync(abs), `Missing externalized portrait file at ${abs}`);
  const buf = fs.readFileSync(abs);
  return {
    buf,
    canonicalHash: sha256(`${dataPrefix}${buf.toString('base64')}`),
  };
}

function parseJpegDimensions(buf: Buffer): { width: number; height: number } {
  assert.ok(buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8, 'Invalid JPEG SOI magic bytes');
  let i = 2;
  while (i + 3 < buf.length) {
    if (buf[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = buf[i + 1];
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      i += 2;
      continue;
    }
    if (i + 4 > buf.length) break;
    const segLen = buf.readUInt16BE(i + 2);
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      if (i + 9 <= buf.length) {
        const height = buf.readUInt16BE(i + 5);
        const width = buf.readUInt16BE(i + 7);
        return { width, height };
      }
    }
    i += 2 + segLen;
  }
  throw new Error('Could not locate JPEG SOF marker');
}

function parseWebpDimensions(buf: Buffer): { width: number; height: number } {
  assert.ok(buf.length >= 30, 'WebP buffer too small');
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF', 'Invalid WebP RIFF header');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP', 'Invalid WebP signature');
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width, height };
  }
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    const width = 1 + (bits & 0x3fff);
    const height = 1 + ((bits >> 14) & 0x3fff);
    return { width, height };
  }
  if (chunk === 'VP8 ') {
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return { width, height };
  }
  throw new Error(`Unsupported WebP chunk header: ${chunk}`);
}

function loadPortraitsAndRoster() {
  const cardsCode = fs.readFileSync(CARDS_PATH, 'utf8');
  const portraitsCode = fs.readFileSync(PORTRAITS_PATH, 'utf8');
  const ctx: Record<string, any> = {};
  vm.runInNewContext(
    cardsCode +
      '\n' +
      portraitsCode +
      '\nthis.CHARACTERS=CHARACTERS;this.FIGHTER_PHOTOS=FIGHTER_PHOTOS;this.FIGHTER_HEADSHOTS=FIGHTER_HEADSHOTS;this.FIGHTER_POPOUTS=(typeof FIGHTER_POPOUTS!=="undefined"?FIGHTER_POPOUTS:{});',
    ctx
  );
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  return {
    characters: ctx.CHARACTERS as Record<string, unknown>,
    photos: ctx.FIGHTER_PHOTOS as Record<string, string>,
    headshots: ctx.FIGHTER_HEADSHOTS as Record<string, string>,
    popouts: ctx.FIGHTER_POPOUTS as Record<string, { base: string; overhang: string; panX: string; zoomHeight: string }>,
    manifest,
  };
}

const PENDING_PORTRAIT_KEYS = new Set<string>();

test('Portrait Manifest covers all non-pending CHARACTERS with valid Source Art paths and status invariants', () => {
  const { characters, photos, headshots, manifest } = loadPortraitsAndRoster();
  const rosterKeys = Object.keys(characters).filter(k => !PENDING_PORTRAIT_KEYS.has(k));
  assert.ok(rosterKeys.length > 0, 'Expected non-empty CHARACTERS roster');
  assert.deepEqual(rosterKeys.filter(k => !manifest.fighters?.[k]), [], 'Every non-pending CHARACTER must exist in manifest.fighters');
  assert.equal(manifest.version, 1);
  assert.ok(manifest.fighters && typeof manifest.fighters === 'object');

  for (const key of rosterKeys) {
    assert.ok(photos[key], `Missing FIGHTER_PHOTOS entry for ${key}`);
    assert.ok(headshots[key], `Missing FIGHTER_HEADSHOTS entry for ${key}`);
    const entry = manifest.fighters[key];
    assert.ok(entry, `Missing manifest.fighters entry for ${key}`);
    assert.ok(VALID_STATUSES.has(entry.status), `Invalid status "${entry.status}" for ${key}`);
    if (entry.locked) {
      assert.equal(entry.status, 'approved', `Fighter ${key} cannot be locked unless status === "approved"`);
    }
    const rawAbs = path.join(ROOT, entry.sourcePath);
    assert.ok(fs.existsSync(rawAbs), `Missing Source Art at ${entry.sourcePath} for ${key}`);
    assert.ok(fs.statSync(rawAbs).size > 5000, `Source Art too small for ${key}`);
  }
});

test('All Fighter Portraits are valid WebPs with expected dimensions, no NaN/undefined, and zero drift on locked fighters', () => {
  const { characters, photos, headshots, manifest } = loadPortraitsAndRoster();

  for (const key of Object.keys(characters)) {
    if (PENDING_PORTRAIT_KEYS.has(key)) continue;
    const fullUri = photos[key];
    const hsUri = headshots[key];

    for (const [kind, uri] of [
      ['Full Portrait', fullUri],
      ['Headshot', hsUri],
    ] as const) {
      const { buf } = resolvePortraitAsset(uri, 'image/webp');
      assert.ok(buf.length > 5000, `${key} ${kind} WebP buffer unexpectedly small (${buf.length} bytes)`);

      const dim = parseWebpDimensions(buf);
      if (kind === 'Full Portrait') {
        const isLegacyVertical = dim.width === 480 && dim.height >= 480;
        const isSquareScale = dim.height === 720 && dim.width >= 660 && dim.width <= 760;
        assert.ok(
          isLegacyVertical || isSquareScale,
          `${key} Full Portrait dimensions must be legacy 480x>=480 or 1:1 square ~720x720 (got ${dim.width}x${dim.height})`
        );
      } else {
        assert.equal(dim.width, 480, `${key} Headshot width must be 480 (got ${dim.width})`);
        assert.equal(dim.height, 600, `${key} Headshot height must be 600 (got ${dim.height})`);
      }
    }

    const entry = manifest.fighters[key];
    if (entry.locked && entry.status === 'approved') {
      assert.equal(resolvePortraitAsset(fullUri, 'image/webp').canonicalHash, entry.fullHash, `Locked Full Portrait hash drift detected for ${key}`);
      assert.equal(resolvePortraitAsset(hsUri, 'image/webp').canonicalHash, entry.headshotHash, `Locked Headshot hash drift detected for ${key}`);
    }
  }
});

test('1:1 square portrait pipeline math preserves 480x720 inner band, distortion-free 3:4 cover crop, and wing-resilient headshots', () => {
  // 1. Full Portrait sizing: 1:1 square -> 720x720; legacy 2:3 -> 480x715
  assert.deepEqual(computeFullPortraitDimensions(1024, 1024), { width: 720, height: 720, layout: 'square' });
  assert.deepEqual(computeFullPortraitDimensions(848, 1264), { width: 480, height: 715, layout: 'vertical' });

  // 2. Contact-sheet 3:4 cover top-center crop: centers horizontally on 1:1 without vertical stretch
  assert.deepEqual(computeCoverTopCenterSrcRect(720, 720, 165, 220), { sx: 90, sy: 0, sw: 540, sh: 720 });
  assert.deepEqual(computeCoverTopCenterSrcRect(480, 714, 165, 220), { sx: 0, sy: 0, sw: 480, sh: 640 });

  // 3. Auto-headshot crop on 1:1 square with outstretched arms in left/right wings stays centered on core face
  const w = 400;
  const h = 400;
  const data = new Uint8ClampedArray(w * h * 4);
  const paintRect = (x0: number, y0: number, x1: number, y1: number, r: number, g: number, b: number) => {
    for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) {
        const i = (y * w + x) * 4;
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    }
  };
  // Core torso & legs in center 2:3 column (x: 120..280, y: 125..399)
  paintRect(120, 125, 280, 400, 45, 70, 110);
  // Warm-skin face centered in upper core column (x: 170..230, y: 55..125)
  paintRect(170, 55, 230, 125, 215, 160, 125);
  // Outstretched arms/weapons reaching far into left and right wings (x: 16..120 and 280..384)
  paintRect(16, 145, 120, 210, 215, 160, 125);
  paintRect(280, 130, 384, 195, 215, 160, 125);

  const crop = computeAutoHeadshotCrop({ data, width: w, height: h });
  const cropCenterX = crop.x + crop.w / 2;
  assert.ok(Math.abs(cropCenterX - 200) <= 24, `Expected square headshot X centered near 200 (got ${cropCenterX})`);
  assert.ok(crop.h <= h * 0.62, `Expected core-scoped headshot height <= 62% of square height (got ${crop.h}/${h})`);
  assert.ok(Math.abs(crop.h / crop.w - 1.25) < 0.03, `Expected 4:5 headshot ratio (got ${crop.w}x${crop.h})`);
});

test('Pop-out fighters have valid 720x720 alpha WebP base+overhang layers, locked hashes, and clean applyOverhangMask behavior', () => {
  const { characters, popouts, manifest } = loadPortraitsAndRoster();
  const rosterKeys = Object.keys(characters).filter(k => !PENDING_PORTRAIT_KEYS.has(k));
  const allFighterKeys = Object.keys(manifest.fighters);
  assert.equal(allFighterKeys.length, rosterKeys.length, `Expected manifest count (${allFighterKeys.length}) to match CHARACTERS (${rosterKeys.length})`);
  for (const key of allFighterKeys) {
    assert.equal(manifest.fighters[key]?.popout?.enabled, true, `Expected ${key} pop-out to be enabled in manifest`);
    assert.equal(manifest.fighters[key]?.locked, true, `Expected ${key} to be locked after verification`);
  }

  for (const [key, entry] of Object.entries<any>(manifest.fighters)) {
    if (!entry.popout?.enabled) continue;
    const po = popouts[key];
    assert.ok(po, `Missing FIGHTER_POPOUTS entry for pop-out enabled fighter ${key}`);
    assert.ok(typeof po.panX === 'string' && po.panX.length > 0, `Invalid panX for ${key}`);
    assert.ok(typeof po.zoomHeight === 'string' && po.zoomHeight.length > 0, `Invalid zoomHeight for ${key}`);

    let baseDim: { width: number; height: number } | null = null;
    for (const [layer, uri] of [
      ['base', po.base],
      ['overhang', po.overhang],
    ] as const) {
      const { buf } = resolvePortraitAsset(uri, 'image/webp');
      assert.ok(buf.length > 5000, `${key} popout.${layer} WebP unexpectedly small (${buf.length} bytes)`);
      const dim = parseWebpDimensions(buf);
      assert.equal(dim.width, 720, `${key} popout.${layer} width must be 720 (got ${dim.width})`);
      assert.equal(dim.height, 720, `${key} popout.${layer} height must be 720 (got ${dim.height})`);
      if (layer === 'base') baseDim = dim;
      else assert.deepEqual(dim, baseDim, `${key} base and overhang dimensions must match identically`);
    }

    if (entry.locked && entry.status === 'approved') {
      assert.equal(resolvePortraitAsset(po.base, 'image/webp').canonicalHash, entry.popout.baseHash, `Locked popout.baseHash drift detected for ${key}`);
      assert.equal(resolvePortraitAsset(po.overhang, 'image/webp').canonicalHash, entry.popout.overhangHash, `Locked popout.overhangHash drift detected for ${key}`);
    }
  }

  // Unit-test applyOverhangMask: immutability, maxY cutoff, 4-edge excludeRects, keepRects, and edgeFeather
  const w = 100;
  const h = 100;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < src.length; i += 4) {
    src[i] = 200;
    src[i + 1] = 210;
    src[i + 2] = 220;
    src[i + 3] = 255;
  }
  const masked = applyOverhangMask(
    { data: src, width: w, height: h },
    {
      maxY: 0.8,
      featherPx: 10,
      edgeFeather: { leftPx: 10, rightPx: 10, topPx: 0 },
      excludeRects: [
        { x: 0.0, y: 0.65, w: 0.4, h: 0.35, featherTopPx: 10 },
        { x: 0.0, y: 0.0, w: 0.3, h: 0.3, featherBottomPx: 10, featherRightPx: 10 },
        { x: 0.7, y: 0.0, w: 0.3, h: 0.25, featherLeftPx: 10 },
      ],
      keepRects: [{ x: 0.7, y: 0.7, w: 0.3, h: 0.2, featherBottomPx: 5 }],
    }
  );
  const alphaAt = (x: number, y: number) => masked.data[(y * w + x) * 4 + 3];
  // Original buffer must remain untouched
  assert.equal(src[(90 * w + 50) * 4 + 3], 255, 'applyOverhangMask must not mutate input buffer');
  // Upper-middle region remains opaque
  assert.equal(alphaAt(50, 30), 255);
  // Lower thighs below maxY=0.80 are cleared
  assert.equal(alphaAt(50, 85), 0);
  // Excluded lower-left region is cleared
  assert.equal(alphaAt(20, 78), 0);
  // Top-left excludeRect clears upper corner and feathers smoothly along its bottom and right edges
  assert.equal(alphaAt(10, 10), 0);
  assert.ok(alphaAt(15, 25) > 0 && alphaAt(15, 25) < 255, 'Expected smooth featherBottomPx on top-left excludeRect');
  assert.ok(alphaAt(25, 10) > 0 && alphaAt(25, 10) < 255, 'Expected smooth featherRightPx on top-left excludeRect');
  // Top-right excludeRect clears corner and feathers smoothly along its left edge
  assert.equal(alphaAt(85, 10), 0);
  assert.ok(alphaAt(75, 10) > 0 && alphaAt(75, 10) < 255, 'Expected smooth featherLeftPx on top-right excludeRect');
  // Kept right-hand region below maxY stays visible above its bottom feather
  assert.equal(alphaAt(80, 82), 255);
  // Extreme outer edges are smoothly attenuated by edgeFeather
  assert.equal(alphaAt(0, 30), 0);
  assert.equal(alphaAt(99, 30), 0);
  assert.ok(alphaAt(5, 30) > 0 && alphaAt(5, 30) < 255, 'Expected smooth edge feather midpoint');

  // Unit-test excludePolys: border-flush crisp edge (0px feather) vs diagonal silhouette-hugging edge (10px feather)
  const polyMasked = applyOverhangMask(
    { data: src, width: w, height: h },
    {
      maxY: 0.9,
      featherPx: 8,
      organicFade: false,
      excludePolys: [
        {
          points: [
            [0, 0.5],
            [0.2, 0.6],
            [0.2, 1.0],
            [0, 1.0],
          ],
          edgeFeathers: [10, 0, 0, 0],
        },
      ],
    }
  );
  const polyA = (x: number, y: number) => polyMasked.data[(y * w + x) * 4 + 3];
  // Strictly inside 3:4 frame right of x=0.20 remains 100% untouched (zero interior seam)
  assert.equal(polyA(21, 70), 255);
  // Immediately outside crisp border-flush edge (edgeFeather=0) drops cleanly to 0
  assert.equal(polyA(19, 75), 0);
  // Deep inside excluded polygon is cleared
  assert.equal(polyA(5, 80), 0);
  // Just below feathered diagonal edge (y=54 at x=10, edge at y=55? edge goes (0,50)->(20,60), so at x=10 edge is y=55)
  assert.equal(polyA(10, 52), 255);
  assert.ok(polyA(10, 60) > 0 && polyA(10, 60) < 255, 'Expected smooth diagonal feather on excludePolys edge 0');
});

test('taperSquareEdgeEffects tapers clipped energy arcs near square borders while protecting skin, cloth, and opposing gear', () => {
  const w = 100;
  const h = 100;
  const src = new Uint8ClampedArray(w * h * 4);
  const paint = (x0: number, y0: number, x1: number, y1: number, r: number, g: number, b: number, a = 255) => {
    for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) {
        const i = (y * w + x) * 4;
        src[i] = r;
        src[i + 1] = g;
        src[i + 2] = b;
        src[i + 3] = a;
      }
    }
  };

  // Clipped bright cyan/blue Hadouken energy flush against the left border (y: 25..75 -> 50% coverage)
  paint(0, 25, 20, 75, 40, 150, 255, 255);
  // Warm skin tone fist reaching very close to left edge (x: 4..10, y: 40..48) -> must remain protected
  paint(4, 40, 10, 48, 215, 160, 125, 255);
  // Red headband/glove detail near left edge (x: 4..10, y: 50..56) -> opposing red hue must remain protected
  paint(4, 50, 10, 56, 210, 35, 35, 255);
  // White thigh extending cleanly to right border near bottom (y: 88..98) -> legGuardY protects lower stance
  paint(90, 88, 100, 98, 195, 195, 195, 255);

  const res = taperSquareEdgeEffects({ data: src, width: w, height: h });
  const aAt = (x: number, y: number) => res.data[(y * w + x) * 4 + 3];

  // Immutability check
  assert.equal(src[(30 * w + 0) * 4 + 3], 255);
  // Left edge detected & tapered; right/top edges untouched
  assert.equal(res.taperedEdges.length, 1);
  assert.equal(res.taperedEdges[0].edge, 'left');
  // Blue energy flush at x=0 is cleared, fades gradually across x=0..11, and stays full interior at x=18
  assert.equal(aAt(0, 30), 0);
  assert.ok(aAt(6, 30) < 255, `Expected outer blue energy at x=6 to attenuate (got ${aAt(6, 30)})`);
  assert.equal(aAt(18, 30), 255);
  // Warm skin and red gear near edge remain protected
  assert.equal(aAt(6, 44), 255, 'Expected warm skin anatomy to remain protected');
  assert.equal(aAt(6, 53), 255, 'Expected opposing-hue red gear to remain protected');
  // Bypass config returns untouched copy
  const bypassed = taperSquareEdgeEffects({ data: src, width: w, height: h }, false);
  assert.equal(bypassed.taperedEdges.length, 0);
  assert.equal(bypassed.data[(30 * w + 0) * 4 + 3], 255);
});

test('analyzePortraitQuality blocks non-black 1:1 backdrops, severe edge clipping, and baked grey guide bars while flagging aura touch and heavy comic ink', () => {
  const makeBuf = (w: number, h: number, bgRgb: [number, number, number], bgAlpha = 255) => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = bgRgb[0];
      data[i + 1] = bgRgb[1];
      data[i + 2] = bgRgb[2];
      data[i + 3] = bgAlpha;
    }
    return { data, width: w, height: h };
  };
  const fill = (
    buf: { data: Uint8ClampedArray; width: number; height: number },
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    r: number,
    g: number,
    b: number,
    a = 255
  ) => {
    for (let y = Math.max(0, y0); y < Math.min(buf.height, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(buf.width, x1); x++) {
        const i = (y * buf.width + x) * 4;
        buf.data[i] = r;
        buf.data[i + 1] = g;
        buf.data[i + 2] = b;
        buf.data[i + 3] = a;
      }
    }
  };

  // 1. Clean 1:1 black-matte portrait with lower-15% leg exit passes with 0 errors and 0 warnings
  const rawClean = makeBuf(120, 120, [0, 0, 0], 255);
  const matClean = makeBuf(120, 120, [0, 0, 0], 0);
  fill(rawClean, 30, 15, 90, 120, 185, 135, 105, 255);
  fill(matClean, 30, 15, 90, 120, 185, 135, 105, 255);
  // Legs reaching outer left/right edge only inside the bottom 15% (y >= 104) must NOT trigger clip
  fill(rawClean, 0, 106, 120, 120, 80, 90, 110, 255);
  fill(matClean, 0, 106, 120, 120, 80, 90, 110, 255);
  const cleanRes = analyzePortraitQuality(rawClean, matClean, 'black-matte', 'square');
  assert.equal(cleanRes.passed, true);
  assert.equal(cleanRes.errors.length, 0);
  assert.equal(cleanRes.warnings.length, 0);

  // 2. White-matte 1:1 square portrait is blocked with non-black-backdrop
  const whiteRes = analyzePortraitQuality(rawClean, matClean, 'white-matte', 'square');
  assert.equal(whiteRes.passed, false);
  assert.ok(whiteRes.errors.some((e: { code: string }) => e.code === 'non-black-backdrop'));

  // 3. Moderate aura touch warns (>= 3%) while severe clipping (>= 26%) blocks
  const matClip = makeBuf(120, 120, [0, 0, 0], 0);
  fill(matClip, 30, 15, 90, 120, 185, 135, 105, 255);
  // Left border touch: 10px of 102px sideMaxY (~9.8%) -> warning
  fill(matClip, 0, 30, 10, 40, 80, 190, 255, 255);
  // Right border severe clip: 40px of 102px sideMaxY (~39.2%) -> blocking error
  fill(matClip, 110, 20, 120, 60, 200, 170, 150, 255);
  const clipRes = analyzePortraitQuality(rawClean, matClip, 'black-matte', 'square');
  assert.equal(clipRes.passed, false);
  assert.ok(clipRes.warnings.some((w: { code: string }) => w.code === 'edge-clip-left'));
  assert.ok(clipRes.errors.some((e: { code: string }) => e.code === 'edge-clip-right'));

  // 4. Baked #141414 grey vertical guide bar in outer black-matte wing is blocked
  const rawBars = makeBuf(120, 120, [0, 0, 0], 255);
  const matBars = makeBuf(120, 120, [0, 0, 0], 0);
  fill(rawBars, 30, 15, 90, 120, 185, 135, 105, 255);
  fill(matBars, 30, 15, 90, 120, 185, 135, 105, 255);
  fill(rawBars, 4, 12, 12, 110, 20, 20, 20, 255);
  const barsRes = analyzePortraitQuality(rawBars, matBars, 'black-matte', 'square');
  assert.equal(barsRes.passed, false);
  assert.ok(barsRes.errors.some((e: { code: string }) => e.code === 'baked-guide-bars'));

  // 5. Dense jet-black comic ink valleys inside bright interior skin/fabric trigger heavy-comic-ink warning
  const rawInk = makeBuf(120, 120, [0, 0, 0], 255);
  const matInk = makeBuf(120, 120, [0, 0, 0], 0);
  fill(rawInk, 25, 15, 95, 115, 210, 165, 130, 255);
  fill(matInk, 25, 15, 95, 115, 210, 165, 130, 255);
  for (let x = 32; x <= 88; x += 8) {
    fill(rawInk, x, 20, x + 2, 110, 12, 12, 12, 255);
    fill(matInk, x, 20, x + 2, 110, 12, 12, 12, 255);
  }
  const inkRes = analyzePortraitQuality(rawInk, matInk, 'black-matte', 'square');
  assert.equal(inkRes.passed, true);
  assert.ok(inkRes.warnings.some((w: { code: string }) => w.code === 'heavy-comic-ink'));
});

test('analyzeActionEnergy enforces Over-the-Top Action Energy silhouette, wing breakout, vivid VFX, and rim separation', () => {
  assert.equal(ACTION_ENERGY_SPEC.hallmarks.length, 5);

  const makeMat = (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
  const fill = (
    buf: { data: Uint8ClampedArray; width: number; height: number },
    x0: number, y0: number, x1: number, y1: number,
    r: number, g: number, b: number, a = 255
  ) => {
    for (let y = Math.max(0, y0); y < Math.min(buf.height, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(buf.width, x1); x++) {
        const i = (y * buf.width + x) * 4;
        buf.data[i] = r; buf.data[i + 1] = g; buf.data[i + 2] = b; buf.data[i + 3] = a;
      }
    }
  };

  // 1. Dynamic 90s-arcade silhouette reaching both outer wings with vivid VFX + electric rim passes cleanly
  const dynamicMat = makeMat(180, 180);
  fill(dynamicMat, 55, 22, 125, 165, 195, 145, 115, 255); // core torso/head
  fill(dynamicMat, 8, 52, 55, 108, 45, 210, 255, 255);   // left foreshortened punch + cyan surge
  fill(dynamicMat, 125, 42, 172, 95, 255, 130, 35, 255); // right weapon/flame trail
  const dynRes = analyzeActionEnergy(dynamicMat);
  assert.equal(dynRes.passed, true);
  assert.equal(dynRes.errors.length, 0);
  assert.equal(dynRes.warnings.length, 0);
  assert.equal(dynRes.checklist.length, 5);

  // 2. Narrow passport-style bust inside center column fails with static-narrow-silhouette + no-wing-breakout
  const staticMat = makeMat(180, 180);
  fill(staticMat, 60, 25, 120, 160, 185, 145, 120, 255);
  const statRes = analyzeActionEnergy(staticMat);
  assert.equal(statRes.passed, false);
  assert.ok(statRes.errors.some((e: { code: string }) => e.code === 'static-narrow-silhouette'));
  assert.ok(statRes.errors.some((e: { code: string }) => e.code === 'no-wing-breakout'));

  // 3. Wide but dark/desaturated silhouette warns on low-kinetic-vfx and weak-rim-separation
  const dullMat = makeMat(180, 180);
  fill(dullMat, 10, 40, 170, 150, 58, 56, 55, 255);
  const dullRes = analyzeActionEnergy(dullMat);
  assert.equal(dullRes.passed, true);
  assert.ok(dullRes.warnings.some((w: { code: string }) => w.code === 'low-kinetic-vfx'));
  assert.ok(dullRes.warnings.some((w: { code: string }) => w.code === 'weak-rim-separation'));
});

test('PortraitTester preserves Original Cammy as Universal Reference alongside Live 1:1 Cammy and selectable roster fighters', () => {
  const { characters, photos, headshots } = loadPortraitsAndRoster();
  // All non-pending live roster portraits are unified at 1:1 square scale (720x720)
  for (const key of Object.keys(characters)) {
    if (PENDING_PORTRAIT_KEYS.has(key)) continue;
    const { buf } = resolvePortraitAsset(photos[key], 'image/webp');
    const dim = parseWebpDimensions(buf);
    assert.equal(dim.height, 720, `Expected 1:1 720px height for live fighter ${key} (got ${dim.width}x${dim.height})`);
  }

  const testerCode = fs.readFileSync(path.join(ROOT, 'game', 'portrait-tester.js'), 'utf8');
  const ctx: Record<string, any> = {
    CHARACTERS: characters,
    FIGHTER_PHOTOS: photos,
    FIGHTER_HEADSHOTS: headshots,
  };
  vm.runInNewContext(testerCode + '\nthis.TESTER_ALT_PORTRAITS=TESTER_ALT_PORTRAITS;this.PortraitTester=PortraitTester;', ctx);

  const orig = ctx.TESTER_ALT_PORTRAITS?.cammy_original;
  const origFull = resolvePortraitAsset(orig?.full, 'image/webp');
  const origHs = resolvePortraitAsset(orig?.headshot, 'image/webp');
  assert.ok(origFull.buf.length > 5000, 'PortraitTester must provide Original Cammy full reference');
  assert.ok(origHs.buf.length > 5000, 'PortraitTester must provide Original Cammy headshot reference');
  const origDim = parseWebpDimensions(origFull.buf);
  assert.equal(origDim.width, 480, `Expected preserved Original Cammy width 480 (got ${origDim.width})`);
  assert.ok(origDim.height >= 700, `Expected preserved Original Cammy 2:3 height >= 700 (got ${origDim.height})`);
  assert.notEqual(orig.full, photos.cammy, 'Original Cammy reference must remain distinct from Live 1:1 Cammy redraw');

  // Switching comparison fighter updates state cleanly
  assert.equal(ctx.PortraitTester.state.compareKey, 'ramlethal');
  ctx.PortraitTester.setCompareKey('millia');
  assert.equal(ctx.PortraitTester.state.compareKey, 'millia');
});

test('Single-source WebP asset suite keeps public/assets compact with zero redundant raw/archive/fast duplicates', () => {
  const { characters, manifest } = loadPortraitsAndRoster();
  const keys = Object.keys(characters).filter(k => !PENDING_PORTRAIT_KEYS.has(k));
  assert.equal(keys.length, Object.keys(manifest.fighters).length);

  let totalBytes = 0;
  for (const key of keys) {
    for (const rel of [
      path.join('portraits', 'photos', `${key}.webp`),
      path.join('portraits', 'headshots', `${key}.webp`),
      path.join('portraits', 'popouts', `${key}_base.webp`),
      path.join('portraits', 'popouts', `${key}_overhang.webp`),
    ]) {
      const p = path.join(ROOT, 'public', 'assets', rel);
      assert.ok(fs.existsSync(p), `Missing canonical WebP asset: ${p}`);
      totalBytes += fs.statSync(p).size;
    }
  }

  for (const refFile of ['cammy_original_full.webp', 'cammy_original_headshot.webp', 'cammy_alt_full.webp', 'cammy_alt_headshot.webp']) {
    const p = path.join(ROOT, 'public', 'assets', 'portraits', 'reference', refFile);
    assert.ok(fs.existsSync(p), `Missing reference WebP: ${p}`);
    totalBytes += fs.statSync(p).size;
  }

  const uiDir = path.join(ROOT, 'public', 'assets', 'ui');
  assert.ok(fs.existsSync(uiDir), 'Missing public/assets/ui directory');
  for (const file of fs.readdirSync(uiDir)) {
    assert.ok(file.endsWith('.webp'), `Expected compact WebP asset in public/assets/ui (got ${file})`);
    totalBytes += fs.statSync(path.join(uiDir, file)).size;
  }

  const standeesDir = path.join(ROOT, 'public', 'assets', 'standees');
  assert.ok(fs.existsSync(standeesDir), 'Missing public/assets/standees directory');
  const checkStandeesDir = (dir: string) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const fp = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        checkStandeesDir(fp);
        continue;
      }
      const rel = path.relative(standeesDir, fp);
      assert.ok(ent.name.endsWith('.webp'), `Expected compact WebP asset in public/assets/standees (got ${rel})`);
      const buf = fs.readFileSync(fp);
      assert.equal(buf.subarray(12, 16).toString('ascii'), 'VP8X', `Expected VP8X container for pre-matted standee ${rel}`);
      assert.ok((buf[20] & 0x10) !== 0, `Expected alpha flag set on pre-matted standee ${rel}`);
      totalBytes += buf.length;
    }
  };
  checkStandeesDir(standeesDir);

  const checkNoMd = (dir: string) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) checkNoMd(full);
      else assert.equal(ent.name.endsWith('.md'), false, `Internal markdown doc must not live under public/assets: ${full}`);
    }
  };
  checkNoMd(path.join(ROOT, 'public', 'assets'));

  assert.ok(totalBytes < 30 * 1024 * 1024, `Expected total image assets < 30 MB (got ${(totalBytes / 1024 / 1024).toFixed(2)} MB)`);
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets', 'aistudio')), false, 'Legacy aistudio/ directory must not exist');
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets', 'portraits', 'fast')), false, 'Duplicate fast/ directory must not exist');
  assert.equal(fs.existsSync(path.join(ROOT, 'assets', 'portraits', 'archive')), false, 'Bloated archive/ directory must not exist');
  assert.equal(fs.existsSync(path.join(ROOT, 'assets', 'portraits', 'raw')), false, 'Duplicate raw/ directory must not exist');
  assert.equal(fs.existsSync(path.join(ROOT, 'src', 'assets')), false, 'Duplicate src/assets/ directory must not exist');
});





