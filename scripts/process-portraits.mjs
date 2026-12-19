import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  analyzeActionEnergy,
  analyzePortraitQuality,
  applyOverhangMask,
  taperSquareEdgeEffects,
} from './import-portraits.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'assets', 'portraits', 'manifest.json');
const PUBLIC_PORTRAITS = path.join(ROOT, 'public', 'assets', 'portraits');

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function sha256DataUri(buf, mime) {
  const b64 = buf.toString('base64');
  return crypto.createHash('sha256').update(`data:${mime};base64,${b64}`, 'utf8').digest('hex');
}

function decodeScaledRgba(inputPath, width, height, cropRect = null) {
  const filters = [];
  if (cropRect) {
    filters.push(`crop=${cropRect.w}:${cropRect.h}:${cropRect.x}:${cropRect.y}`);
  }
  filters.push(`scale=${width}:${height}:flags=lanczos`);
  const args = [
    '-v', 'error',
    '-i', inputPath,
    '-vf', filters.join(','),
    '-f', 'rawvideo',
    '-pix_fmt', 'rgba',
    '-',
  ];
  const raw = execFileSync('ffmpeg', args, { maxBuffer: 32 * 1024 * 1024 });
  return { data: new Uint8ClampedArray(raw), width, height };
}

function encodeJpegFromSrc(inputPath, outPath, width, height, quality = 93, cropRect = null) {
  const filters = [];
  if (cropRect) {
    filters.push(`crop=${cropRect.w}:${cropRect.h}:${cropRect.x}:${cropRect.y}`);
  }
  filters.push(`scale=${width}:${height}:flags=lanczos`);
  filters.push('unsharp=3:3:0.35:3:3:0.0');
  const qScale = quality >= 94 ? '2' : quality >= 88 ? '3' : '4';
  execFileSync('ffmpeg', [
    '-v', 'error',
    '-y',
    '-i', inputPath,
    '-vf', filters.join(','),
    '-q:v', qScale,
    outPath,
  ]);
}

function encodeWebpFromRgba({ data, width, height }, outPath, quality = 90) {
  execFileSync(
    'ffmpeg',
    [
      '-v', 'error',
      '-y',
      '-f', 'rawvideo',
      '-pix_fmt', 'rgba',
      '-s', `${width}x${height}`,
      '-i', '-',
      '-c:v', 'libwebp',
      '-quality', String(quality),
      '-compression_level', '5',
      outPath,
    ],
    { input: Buffer.from(data.buffer, data.byteOffset, data.byteLength) }
  );
}

function encodeFastWebpFromImage(srcPath, outPath, width, height, quality = 83) {
  execFileSync('ffmpeg', [
    '-v', 'error',
    '-y',
    '-i', srcPath,
    '-vf', `scale=${width}:${height}:flags=lanczos`,
    '-c:v', 'libwebp',
    '-quality', String(quality),
    '-compression_level', '5',
    outPath,
  ]);
}

function isProtectedPixel(nx, ny, protectRects) {
  for (const pr of protectRects) {
    if (nx >= pr.x && nx <= pr.x + pr.w && ny >= pr.y && ny <= pr.y + pr.h) {
      return true;
    }
  }
  return false;
}

function matchesGlowHue(r, g, b, hue) {
  if (hue === 'cool') return b >= r + 8 || (g >= r + 10 && b >= r);
  if (hue === 'warm') return r >= b + 8;
  if (hue === 'green') return g >= r + 6 && g >= b;
  return true;
}

function isSkinTone(r, g, b) {
  return r > g && g >= b - 5 && r - b >= 28 && r >= 115;
}

export function removeBlackMatte({ data, width, height }, backdropCfg = {}) {
  const out = new Uint8ClampedArray(data);
  const total = width * height;
  const protectRects = Array.isArray(backdropCfg.protectRects) ? backdropCfg.protectRects : [];
  const seedBgPoints = Array.isArray(backdropCfg.seedBgPoints) ? backdropCfg.seedBgPoints : [];
  const unmultRegions = Array.isArray(backdropCfg.unmultGlowRegions) ? backdropCfg.unmultGlowRegions : [];

  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const isDarkMatte = (idx) => {
    const p = idx * 4;
    const r = out[p];
    const g = out[p + 1];
    const b = out[p + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const lum = r * 0.299 + g * 0.587 + b * 0.114;
    if (maxC <= 22) return true;
    return lum <= 28 && maxC <= 40 && maxC - minC <= 18;
  };

  const enqueueIfBg = (x, y, forceRadius = false) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const idx = y * width + x;
    if (isBg[idx]) return;
    const nx = x / width;
    const ny = y / height;
    if (isProtectedPixel(nx, ny, protectRects)) return;
    if (forceRadius || isDarkMatte(idx)) {
      isBg[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    enqueueIfBg(x, 0);
    enqueueIfBg(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    enqueueIfBg(0, y);
    enqueueIfBg(width - 1, y);
  }

  for (const [snx, sny] of seedBgPoints) {
    const sx = clamp(Math.round(snx * width), 0, width - 1);
    const sy = clamp(Math.round(sny * height), 0, height - 1);
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const px = clamp(sx + dx, 0, width - 1);
        const py = clamp(sy + dy, 0, height - 1);
        const idx = py * width + px;
        const p = idx * 4;
        const maxC = Math.max(out[p], out[p + 1], out[p + 2]);
        if (maxC <= 34) {
          enqueueIfBg(px, py, true);
        }
      }
    }
  }

  while (qHead < qTail) {
    const idx = queue[qHead++];
    const x = idx % width;
    const y = (idx - x) / width;
    enqueueIfBg(x - 1, y);
    enqueueIfBg(x + 1, y);
    enqueueIfBg(x, y - 1);
    enqueueIfBg(x, y + 1);
  }

  for (let idx = 0; idx < total; idx++) {
    if (isBg[idx]) {
      out[idx * 4 + 3] = 0;
    }
  }

  const distToBg = new Uint8Array(total);
  distToBg.fill(255);
  for (let idx = 0; idx < total; idx++) {
    if (isBg[idx]) distToBg[idx] = 0;
  }
  for (let pass = 1; pass <= 2; pass++) {
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x;
        if (distToBg[idx] !== 255) continue;
        if (
          distToBg[idx - 1] === pass - 1 ||
          distToBg[idx + 1] === pass - 1 ||
          distToBg[idx - width] === pass - 1 ||
          distToBg[idx + width] === pass - 1
        ) {
          distToBg[idx] = pass;
        }
      }
    }
  }

  for (let idx = 0; idx < total; idx++) {
    const d = distToBg[idx];
    if (d === 0 || d > 2) continue;
    const p = idx * 4;
    const r = out[p];
    const g = out[p + 1];
    const b = out[p + 2];
    const maxC = Math.max(r, g, b);
    const softCap = d === 1 ? 64 : 40;
    if (maxC < softCap && !isSkinTone(r, g, b)) {
      const aNorm = clamp((maxC - 12) / (softCap - 12), 0, 1);
      out[p + 3] = Math.round(out[p + 3] * aNorm);
      if (aNorm > 0.08 && aNorm < 0.98) {
        out[p] = clamp(Math.round(r / aNorm), 0, 255);
        out[p + 1] = clamp(Math.round(g / aNorm), 0, 255);
        out[p + 2] = clamp(Math.round(b / aNorm), 0, 255);
      }
    }
  }

  if (unmultRegions.length > 0) {
    const featherNorm = 0.035;
    const regionWeight = (nx, ny, reg) => {
      if (nx < reg.x || nx > reg.x + reg.w || ny < reg.y || ny > reg.y + reg.h) return 0;
      let w = 1;
      if (reg.x > 0) w = Math.min(w, clamp((nx - reg.x) / featherNorm, 0, 1));
      if (reg.x + reg.w < 1) w = Math.min(w, clamp((reg.x + reg.w - nx) / featherNorm, 0, 1));
      if (reg.y > 0) w = Math.min(w, clamp((ny - reg.y) / featherNorm, 0, 1));
      if (reg.y + reg.h < 1) w = Math.min(w, clamp((reg.y + reg.h - ny) / featherNorm, 0, 1));
      return w;
    };

    const isExpandedSkin = (r, g, b) =>
      r > g && r - g <= 65 && g >= b - 8 && r - b >= 22 && r >= 95 && g >= 55 && b <= 165;

    const visited = new Uint8Array(total);
    const uQueue = new Int32Array(total);
    let uHead = 0;
    let uTail = 0;

    for (let y = 1; y < height - 1; y++) {
      const ny = y / height;
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x;
        if (isBg[idx]) continue;
        if (!isBg[idx - 1] && !isBg[idx + 1] && !isBg[idx - width] && !isBg[idx + width]) continue;
        const nx = x / width;
        if (isProtectedPixel(nx, ny, protectRects)) continue;
        let activeReg = null;
        for (const reg of unmultRegions) {
          if (regionWeight(nx, ny, reg) > 0) {
            activeReg = reg;
            break;
          }
        }
        if (!activeReg) continue;
        const p = idx * 4;
        const r = out[p], g = out[p + 1], b = out[p + 2];
        const maxC = Math.max(r, g, b);
        const sat = maxC - Math.min(r, g, b);
        const maxOpaque = activeReg.maxOpaque ?? 120;
        if (maxC < maxOpaque && sat >= 20 && !isExpandedSkin(r, g, b) && matchesGlowHue(r, g, b, activeReg.hue ?? 'any')) {
          visited[idx] = 1;
          uQueue[uTail++] = idx;
        }
      }
    }

    while (uHead < uTail) {
      const idx = uQueue[uHead++];
      const x = idx % width;
      const y = (idx - x) / width;
      const nx = x / width;
      const ny = y / height;

      let matched = null;
      let weight = 0;
      for (const reg of unmultRegions) {
        const rw = regionWeight(nx, ny, reg);
        if (rw > weight) {
          weight = rw;
          matched = reg;
        }
      }
      if (!matched || weight <= 0) continue;

      const p = idx * 4;
      const r = out[p], g = out[p + 1], b = out[p + 2];
      const maxC = Math.max(r, g, b);
      const maxOpaque = matched.maxOpaque ?? 120;
      const power = matched.power ?? 1.15;

      const t = clamp(maxC / maxOpaque, 0, 1);
      const unmultAlpha = Math.pow(t, 1 / power);
      const blendedAlpha = 1 * (1 - weight) + unmultAlpha * weight;
      if (blendedAlpha < 0.99 && out[p + 3] > 0) {
        out[p + 3] = Math.round(out[p + 3] * blendedAlpha);
        const denom = Math.max(0.08, blendedAlpha);
        out[p] = clamp(Math.round(r / denom), 0, 255);
        out[p + 1] = clamp(Math.round(g / denom), 0, 255);
        out[p + 2] = clamp(Math.round(b / denom), 0, 255);
      }

      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const xx = x + ox;
        const yy = y + oy;
        if (xx < 0 || xx >= width || yy < 0 || yy >= height) continue;
        const nIdx = yy * width + xx;
        if (visited[nIdx] || isBg[nIdx]) continue;
        const nnx = xx / width;
        const nny = yy / height;
        if (isProtectedPixel(nnx, nny, protectRects)) continue;
        let nextReg = null;
        for (const reg of unmultRegions) {
          if (regionWeight(nnx, nny, reg) > 0) {
            nextReg = reg;
            break;
          }
        }
        if (!nextReg) continue;
        const np = nIdx * 4;
        const nr = out[np], ng = out[np + 1], nb = out[np + 2];
        const nMax = Math.max(nr, ng, nb);
        const nSat = nMax - Math.min(nr, ng, nb);
        if (nMax < (nextReg.maxOpaque ?? 120) && nSat >= 20 && !isExpandedSkin(nr, ng, nb) && matchesGlowHue(nr, ng, nb, nextReg.hue ?? 'any')) {
          visited[nIdx] = 1;
          uQueue[uTail++] = nIdx;
        }
      }
    }
  }

  const edgeFadeRegions = Array.isArray(backdropCfg.edgeFadeRegions) ? backdropCfg.edgeFadeRegions : [];
  for (const ef of edgeFadeRegions) {
    const x0 = Math.floor(ef.x * width);
    const y0 = Math.floor(ef.y * height);
    const x1 = Math.ceil((ef.x + ef.w) * width);
    const y1 = Math.ceil((ef.y + ef.h) * height);
    for (let y = Math.max(0, y0); y < Math.min(height, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) {
        const p = (y * width + x) * 4;
        if (out[p + 3] === 0) continue;
        let f = 1;
        if (ef.rightFadePx > 0) f = Math.min(f, clamp((width - 1 - x) / ef.rightFadePx, 0, 1));
        if (ef.leftFadePx > 0) f = Math.min(f, clamp(x / ef.leftFadePx, 0, 1));
        if (ef.topFadePx > 0) f = Math.min(f, clamp(y / ef.topFadePx, 0, 1));
        if (ef.innerFeatherPx > 0) {
          const dLeft = x - x0;
          const dBottom = y1 - 1 - y;
          const edgeBlend = clamp(Math.min(dLeft, dBottom) / ef.innerFeatherPx, 0, 1);
          f = 1 * (1 - edgeBlend) + f * edgeBlend;
        }
        out[p + 3] = Math.round(out[p + 3] * f);
      }
    }
  }

  return { data: out, width, height };
}

export function processPortraitKey(key, manifest, options = {}) {
  const entry = manifest.fighters[key];
  if (!entry) throw new Error(`Missing manifest entry for ${key}`);
  if (entry.locked && !options.allowLocked) {
    throw new Error(`Fighter "${key}" is locked in manifest.json. Unlock it first via: node scripts/import-portraits.mjs --unlock ${key}`);
  }
  const unmultRegions = Array.isArray(entry.backdrop?.unmultGlowRegions) ? entry.backdrop.unmultGlowRegions : [];
  if (unmultRegions.length > 0 && !options.allowLegacyUnmult) {
    throw new Error(`Fighter "${key}" uses banned backdrop.unmultGlowRegions. New/updated portraits must use pure black-matte + seedBgPoints only.`);
  }
  const srcPath = path.join(ROOT, entry.sourcePath);
  if (!fs.existsSync(srcPath)) throw new Error(`Missing raw source: ${srcPath}`);

  const fullOutPath = path.join(PUBLIC_PORTRAITS, 'photos', `${key}.jpg`);
  if (!options.preserveExistingPhoto) {
    encodeJpegFromSrc(srcPath, fullOutPath, 720, 720, 94, entry.fullCrop ?? null);
  }

  const hsOutPath = path.join(PUBLIC_PORTRAITS, 'headshots', `${key}.jpg`);
  if (!options.preserveExistingHeadshot) {
    encodeJpegFromSrc(srcPath, hsOutPath, 480, 600, 94, entry.crop);
  }

  const raw720 = decodeScaledRgba(srcPath, 720, 720, entry.fullCrop ?? null);
  const baseMat = removeBlackMatte(raw720, entry.backdrop ?? {});
  const taperedBase = taperSquareEdgeEffects(baseMat, true);
  const quality = analyzePortraitQuality(raw720, taperedBase, entry.backdrop?.mode ?? 'black-matte', 'square');
  const actionEnergy = analyzeActionEnergy(taperedBase);
  if (!actionEnergy.passed && !options.allowLowAction) {
    throw new Error(`Fighter "${key}" failed Over-the-Top Action Energy gate: ${actionEnergy.errors.map((e) => e.message).join('; ')}`);
  }

  const overhangMasked = applyOverhangMask(taperedBase, entry.popout.overhangMask ?? {});

  const baseOutPath = path.join(PUBLIC_PORTRAITS, 'popouts', `${key}_base.webp`);
  const overhangOutPath = path.join(PUBLIC_PORTRAITS, 'popouts', `${key}_overhang.webp`);
  if (!options.preserveExistingPopouts) {
    encodeWebpFromRgba(taperedBase, baseOutPath, 90);
    encodeWebpFromRgba(overhangMasked, overhangOutPath, 90);
  }

  const fastPhotoOut = path.join(PUBLIC_PORTRAITS, 'fast', 'photos', `${key}.webp`);
  const fastHsOut = path.join(PUBLIC_PORTRAITS, 'fast', 'headshots', `${key}.webp`);
  const fastBaseOut = path.join(PUBLIC_PORTRAITS, 'fast', 'popouts', `${key}_base.webp`);
  const fastOverhangOut = path.join(PUBLIC_PORTRAITS, 'fast', 'popouts', `${key}_overhang.webp`);

  // Retina fast/ WebP standard: 720x720 photos, 480x600 headshots, 720x720 popouts
  encodeFastWebpFromImage(fullOutPath, fastPhotoOut, 720, 720, 72);
  encodeFastWebpFromImage(hsOutPath, fastHsOut, 480, 600, 72);
  encodeFastWebpFromImage(baseOutPath, fastBaseOut, 720, 720, 68);
  encodeFastWebpFromImage(overhangOutPath, fastOverhangOut, 720, 720, 68);

  entry.fullHash = sha256DataUri(fs.readFileSync(fullOutPath), 'image/jpeg');
  entry.headshotHash = sha256DataUri(fs.readFileSync(hsOutPath), 'image/jpeg');
  entry.popout.baseHash = sha256DataUri(fs.readFileSync(baseOutPath), 'image/webp');
  entry.popout.overhangHash = sha256DataUri(fs.readFileSync(overhangOutPath), 'image/webp');
  entry.status = options.keepStatus ? entry.status : 'approved';
  entry.locked = options.autoLock === true;

  return { key, quality, actionEnergy };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.warn('[deprecated] Use the unified CLI: node scripts/import-portraits.mjs --help');
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const results = [];
  for (const k of process.argv.slice(2)) {
    const [key, flags] = k.split(':');
    const opts = {
      preserveExistingPhoto: flags?.includes('P') ?? false,
      preserveExistingHeadshot: flags?.includes('H') ?? false,
      preserveExistingPopouts: flags?.includes('O') ?? false,
      allowLocked: flags?.includes('U') ?? false,
      allowLegacyUnmult: flags?.includes('M') ?? false,
      autoLock: false,
    };
    results.push(processPortraitKey(key, manifest, opts));
  }
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(results, null, 2));
}
