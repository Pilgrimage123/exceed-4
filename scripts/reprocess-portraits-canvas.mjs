import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  applyOverhangMask,
  computeAutoHeadshotCrop,
  taperSquareEdgeEffects,
} from './import-portraits.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'assets', 'portraits', 'manifest.json');
const PUBLIC_PORTRAITS = path.join(ROOT, 'public', 'assets', 'portraits');

const PHOTO_QUALITY = 0.80;
const HEADSHOT_QUALITY = 0.80;
const POPOUT_QUALITY = 0.74;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function sha256DataUri(buf, mime = 'image/webp') {
  return crypto.createHash('sha256').update(`data:${mime};base64,${buf.toString('base64')}`, 'utf8').digest('hex');
}

function findBrowser() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function isWebpWithAlpha(buf) {
  if (!buf || buf.length < 30) return false;
  if (buf.subarray(0, 4).toString('ascii') !== 'RIFF') return false;
  if (buf.subarray(8, 12).toString('ascii') !== 'WEBP') return false;
  const chunk = buf.subarray(12, 16).toString('ascii');
  if (chunk !== 'VP8X') return false;
  return (buf[20] & 0x10) !== 0;
}

function isProtectedPixel(nx, ny, protectRects) {
  for (const pr of protectRects) {
    if (nx >= pr.x && nx <= pr.x + pr.w && ny >= pr.y && ny <= pr.y + pr.h) {
      return true;
    }
  }
  return false;
}

function isSkinTone(r, g, b) {
  return r > g && g >= b - 5 && r - b >= 28 && r >= 110;
}

/**
 * Tight black-matte alpha extractor:
 * - Zero unmultGlowRegions (eliminates rectangular cutout seams & glove bleaching)
 * - Tight outer flood-fill threshold so dark hair, shirts, cowls, tires & gloves stay solid
 * - Honors explicit seedBgPoints (tight radius) + detects enclosed pure-black pockets
 *   surrounded by bright/saturated VFX/hair rims (area >= 64 px, boundary >= 45% maxC >= 65)
 * - Tight 1px edge decontamination only (no halo or outline erosion)
 */
export function removeBlackMatteTight({ data, width, height }, backdropCfg = {}) {
  const out = new Uint8ClampedArray(data);
  const total = width * height;
  const protectRects = Array.isArray(backdropCfg.protectRects) ? backdropCfg.protectRects : [];
  const seedBgPoints = Array.isArray(backdropCfg.seedBgPoints) ? backdropCfg.seedBgPoints : [];
  const removeInteriorPockets = backdropCfg.removeInteriorPockets !== false;

  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  // Sample median RGB across the 4 corner 8x8 patches to support dark navy/slate studio backdrops
  const sampleRs = [], sampleGs = [], sampleBs = [];
  const corners = [
    [0, 0],
    [width - 8, 0],
    [0, height - 8],
    [width - 8, height - 8],
  ];
  for (const [cx, cy] of corners) {
    for (let dy = 0; dy < 8; dy++) {
      for (let dx = 0; dx < 8; dx++) {
        const p = ((cy + dy) * width + (cx + dx)) * 4;
        sampleRs.push(out[p]);
        sampleGs.push(out[p + 1]);
        sampleBs.push(out[p + 2]);
      }
    }
  }
  sampleRs.sort((a, b) => a - b);
  sampleGs.sort((a, b) => a - b);
  sampleBs.sort((a, b) => a - b);
  const mid = Math.floor(sampleRs.length / 2);
  const bgR = sampleRs[mid];
  const bgG = sampleGs[mid];
  const bgB = sampleBs[mid];
  const bgMax = Math.max(bgR, bgG, bgB);
  const bgMin = Math.min(bgR, bgG, bgB);
  const hasDarkStudioBg = bgMax <= 48 && bgMax - bgMin <= 24;

  const isTightDarkMatte = (idx) => {
    const p = idx * 4;
    const r = out[p];
    const g = out[p + 1];
    const b = out[p + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const lum = r * 0.299 + g * 0.587 + b * 0.114;
    if (maxC <= 14) return true;
    if (lum <= 14 && maxC <= 18 && maxC - minC <= 10) return true;
    if (hasDarkStudioBg && maxC <= 52) {
      const dr = r - bgR;
      const dg = g - bgG;
      const db = b - bgB;
      if (dr * dr + dg * dg + db * db <= 22 * 22) return true;
    }
    return false;
  };

  const isPureBlack = (idx) => {
    const p = idx * 4;
    return Math.max(out[p], out[p + 1], out[p + 2]) <= 8;
  };

  const enqueueIfBg = (x, y, force = false) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const idx = y * width + x;
    if (isBg[idx]) return;
    if (isProtectedPixel(x / width, y / height, protectRects)) return;
    if (force || isTightDarkMatte(idx)) {
      isBg[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  // Outer 4-edge flood fill
  for (let x = 0; x < width; x++) {
    enqueueIfBg(x, 0);
    enqueueIfBg(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    enqueueIfBg(0, y);
    enqueueIfBg(width - 1, y);
  }

  // Explicit seed points (tight maxC <= 20 so seeds never bleed into dark limbs)
  for (const [snx, sny] of seedBgPoints) {
    const sx = clamp(Math.round(snx * width), 0, width - 1);
    const sy = clamp(Math.round(sny * height), 0, height - 1);
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const px = clamp(sx + dx, 0, width - 1);
        const py = clamp(sy + dy, 0, height - 1);
        const idx = py * width + px;
        const p = idx * 4;
        const maxC = Math.max(out[p], out[p + 1], out[p + 2]);
        if (maxC <= 20) {
          enqueueIfBg(px, py, true);
        }
      }
    }
  }

  // Drain outer + seed flood fill
  while (qHead < qTail) {
    const idx = queue[qHead++];
    const x = idx % width;
    const y = (idx - x) / width;
    enqueueIfBg(x - 1, y);
    enqueueIfBg(x + 1, y);
    enqueueIfBg(x, y - 1);
    enqueueIfBg(x, y + 1);
  }

  // Smart interior pocket detection: pure-black regions (>= 64 px) surrounded by >= 45% bright/VFX pixels
  if (removeInteriorPockets) {
    const visited = new Uint8Array(total);
    const compQueue = new Int32Array(total);
    const compPixels = [];
    const newSeedPixels = [];

    for (let start = 0; start < total; start++) {
      if (isBg[start] || visited[start] || !isPureBlack(start)) continue;
      const sx0 = start % width;
      const sy0 = (start - sx0) / width;
      if (isProtectedPixel(sx0 / width, sy0 / height, protectRects)) continue;

      let cHead = 0;
      let cTail = 0;
      compPixels.length = 0;
      visited[start] = 1;
      compQueue[cTail++] = start;
      let boundaryTotal = 0;
      let boundaryBright = 0;
      let touchesProtected = false;

      while (cHead < cTail) {
        const idx = compQueue[cHead++];
        compPixels.push(idx);
        const x = idx % width;
        const y = (idx - x) / width;
        if (isProtectedPixel(x / width, y / height, protectRects)) touchesProtected = true;

        const neighbors = [
          x > 0 ? idx - 1 : -1,
          x < width - 1 ? idx + 1 : -1,
          y > 0 ? idx - width : -1,
          y < height - 1 ? idx + width : -1,
        ];
        for (const n of neighbors) {
          if (n === -1 || isBg[n] || visited[n]) continue;
          if (isPureBlack(n)) {
            visited[n] = 1;
            compQueue[cTail++] = n;
          } else {
            boundaryTotal++;
            const np = n * 4;
            const nMax = Math.max(out[np], out[np + 1], out[np + 2]);
            if (nMax >= 65) boundaryBright++;
          }
        }
      }

      if (!touchesProtected && compPixels.length >= 64 && boundaryTotal > 0 && sy0 / height <= 0.78) {
        if (boundaryBright / boundaryTotal >= 0.55) {
          for (let i = 0; i < compPixels.length; i++) {
            newSeedPixels.push(compPixels[i]);
          }
        }
      }
    }

    // Flood expand detected pockets with tight matte threshold
    qHead = 0;
    qTail = 0;
    for (let i = 0; i < newSeedPixels.length; i++) {
      const idx = newSeedPixels[i];
      if (!isBg[idx]) {
        isBg[idx] = 1;
        queue[qTail++] = idx;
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
  }

  for (let idx = 0; idx < total; idx++) {
    if (isBg[idx]) {
      out[idx * 4 + 3] = 0;
    }
  }

  // Tight 1px edge decontamination (preserve dark outlines, eliminate black fringe)
  const softCap = 44;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      if (isBg[idx]) continue;
      if (!isBg[idx - 1] && !isBg[idx + 1] && !isBg[idx - width] && !isBg[idx + width]) continue;
      const p = idx * 4;
      const r = out[p];
      const g = out[p + 1];
      const b = out[p + 2];
      const maxC = Math.max(r, g, b);
      if (maxC < softCap && !isSkinTone(r, g, b)) {
        const aNorm = clamp((maxC - 10) / (softCap - 10), 0, 1);
        out[p + 3] = Math.round(out[p + 3] * aNorm);
        if (aNorm > 0.10 && aNorm < 0.98) {
          out[p] = clamp(Math.round(r / aNorm), 0, 255);
          out[p + 1] = clamp(Math.round(g / aNorm), 0, 255);
          out[p + 2] = clamp(Math.round(b / aNorm), 0, 255);
        }
      }
    }
  }

  return { data: out, width, height };
}

function parseKeyList(raw) {
  return String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseRawPairs(raw) {
  const out = [];
  for (const part of String(raw || '').split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) throw new Error(`Invalid key=path pair: ${trimmed}`);
    out.push({ key: trimmed.slice(0, eq).trim(), absPath: trimmed.slice(eq + 1).trim() });
  }
  return out;
}

function getArgValue(args, flag) {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return null;
  const val = args[idx + 1];
  return val.startsWith('--') ? null : val;
}

function mimeForExt(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'application/octet-stream';
}

function buildHtml(jobs) {
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Portrait Canvas Processor</title></head>
<body>
<script>
async function loadImg(url) {
  const img = new Image();
  img.src = url + (url.includes('?') ? '&' : '?') + 't=' + Date.now();
  await new Promise((res, rej) => {
    img.onload = res;
    img.onerror = () => rej(new Error('Failed to load ' + url));
  });
  return img;
}

async function encodeRgbaWebp(rgbaBuf, width, height, quality) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  const id = new ImageData(new Uint8ClampedArray(rgbaBuf), width, height);
  ctx.putImageData(id, 0, 0);
  return c.toDataURL('image/webp', quality);
}

(async () => {
  const jobs = ${JSON.stringify(jobs)};
  for (const job of jobs) {
    try {
      const img = await loadImg(job.srcUrl);
      const natW = img.naturalWidth;
      const natH = img.naturalHeight;

      // 1) Decode 720x720 RGBA for popout processing
      const c720 = document.createElement('canvas');
      c720.width = 720;
      c720.height = 720;
      const ctx720 = c720.getContext('2d', { willReadFrequently: true });
      ctx720.drawImage(img, 0, 0, 720, 720);
      const rgba720 = ctx720.getImageData(0, 0, 720, 720).data;

      let photoDataUrl = null;
      let rawCropRgba = null;
      let rawWidth = natW;
      let rawHeight = natH;
      if (job.mode === 'ingest') {
        photoDataUrl = c720.toDataURL('image/webp', ${PHOTO_QUALITY});
        const cNat = document.createElement('canvas');
        cNat.width = natW;
        cNat.height = natH;
        const ctxNat = cNat.getContext('2d', { willReadFrequently: true });
        ctxNat.drawImage(img, 0, 0, natW, natH);
        rawCropRgba = ctxNat.getImageData(0, 0, natW, natH).data;
      }

      // Send raw 720x720 (and optional raw natural dimensions) to Node for masking
      const procResp = await fetch('/process-rgba?key=' + encodeURIComponent(job.key) + '&mode=' + encodeURIComponent(job.mode) + '&natW=' + natW + '&natH=' + natH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: rgba720.buffer,
      });
      if (!procResp.ok) throw new Error('process-rgba failed: ' + (await procResp.text()));
      const result = await procResp.json();

      // Re-encode base & overhang to WebP
      const baseBytes = Uint8Array.from(atob(result.baseB64), (c) => c.charCodeAt(0));
      const overhangBytes = Uint8Array.from(atob(result.overhangB64), (c) => c.charCodeAt(0));
      const baseDataUrl = await encodeRgbaWebp(baseBytes.buffer, 720, 720, ${POPOUT_QUALITY});
      const overhangDataUrl = await encodeRgbaWebp(overhangBytes.buffer, 720, 720, ${POPOUT_QUALITY});

      let headshotDataUrl = null;
      let chosenCrop = null;
      if (job.mode === 'ingest') {
        const crop = job.crop || result.autoCrop;
        chosenCrop = crop;
        const cHs = document.createElement('canvas');
        cHs.width = 480;
        cHs.height = 600;
        const ctxHs = cHs.getContext('2d');
        ctxHs.imageSmoothingEnabled = true;
        ctxHs.imageSmoothingQuality = 'high';
        ctxHs.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, 480, 600);
        headshotDataUrl = cHs.toDataURL('image/webp', ${HEADSHOT_QUALITY});
      }

      const saveResp = await fetch('/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: job.key,
          mode: job.mode,
          photoDataUrl,
          headshotDataUrl,
          chosenCrop,
          baseDataUrl,
          overhangDataUrl,
          natW,
          natH,
        }),
      });
      if (!saveResp.ok) throw new Error('save failed: ' + (await saveResp.text()));
    } catch (err) {
      await fetch('/error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: job.key, error: String(err && err.stack || err) }),
      });
      return;
    }
  }
  await fetch('/done', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
})();
</script>
</body>
</html>`;
}

async function main() {
  const args = process.argv.slice(2);
  const rematteRaw = getArgValue(args, '--rematte-popouts');
  const ingestRaw = getArgValue(args, '--ingest-raw');
  const cropsJsonPath = getArgValue(args, '--crops-json');

  if (!rematteRaw && !ingestRaw) {
    console.log('Usage:');
    console.log('  node scripts/reprocess-portraits-canvas.mjs --rematte-popouts key1,key2,...');
    console.log('  node scripts/reprocess-portraits-canvas.mjs --ingest-raw key=absPath,... [--crops-json path]');
    process.exit(1);
  }

  const browserPath = findBrowser();
  if (!browserPath) {
    throw new Error('Could not find Chrome or Edge executable for headless canvas processing.');
  }

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const fighters = manifest.fighters || manifest;
  const cropsMap = cropsJsonPath ? JSON.parse(fs.readFileSync(cropsJsonPath, 'utf8')) : {};
  const rawFileMap = new Map();
  const jobs = [];

  if (rematteRaw) {
    for (const key of parseKeyList(rematteRaw)) {
      if (!fighters[key]) throw new Error(`Unknown fighter key in manifest: ${key}`);
      const photoPath = path.join(PUBLIC_PORTRAITS, 'photos', `${key}.webp`);
      if (!fs.existsSync(photoPath)) throw new Error(`Missing photo for ${key}: ${photoPath}`);
      jobs.push({
        key,
        mode: 'rematte',
        srcUrl: `/assets/portraits/photos/${key}.webp`,
        crop: null,
      });
    }
  }

  if (ingestRaw) {
    for (const { key, absPath } of parseRawPairs(ingestRaw)) {
      if (!fighters[key]) throw new Error(`Unknown fighter key in manifest: ${key}`);
      if (!fs.existsSync(absPath)) throw new Error(`Missing raw image for ${key}: ${absPath}`);
      rawFileMap.set(key, absPath);
      jobs.push({
        key,
        mode: 'ingest',
        srcUrl: `/raw/${encodeURIComponent(key)}`,
        crop: cropsMap[key] || null,
      });
    }
  }

  console.log(`Processing ${jobs.length} portrait(s) via headless browser: ${browserPath}`);

  let resolveDone;
  let rejectDone;
  const donePromise = new Promise((res, rej) => {
    resolveDone = res;
    rejectDone = rej;
  });

  const server = http.createServer((req, res) => {
    const parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const urlPath = parsedUrl.pathname;

    if (req.method === 'GET' && urlPath === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(buildHtml(jobs));
      return;
    }

    if (req.method === 'GET' && urlPath.startsWith('/assets/portraits/photos/')) {
      const name = path.basename(urlPath);
      const fp = path.join(PUBLIC_PORTRAITS, 'photos', name);
      if (fs.existsSync(fp)) {
        res.writeHead(200, { 'Content-Type': 'image/webp' });
        res.end(fs.readFileSync(fp));
        return;
      }
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    if (req.method === 'GET' && urlPath.startsWith('/raw/')) {
      const key = decodeURIComponent(urlPath.slice('/raw/'.length));
      const fp = rawFileMap.get(key);
      if (fp && fs.existsSync(fp)) {
        res.writeHead(200, { 'Content-Type': mimeForExt(fp) });
        res.end(fs.readFileSync(fp));
        return;
      }
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    if (req.method === 'POST' && urlPath === '/process-rgba') {
      const key = parsedUrl.searchParams.get('key');
      const mode = parsedUrl.searchParams.get('mode');
      const natW = Number(parsedUrl.searchParams.get('natW') || 720);
      const natH = Number(parsedUrl.searchParams.get('natH') || 720);
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        try {
          const rawBuf = Buffer.concat(chunks);
          const rgba720 = new Uint8ClampedArray(rawBuf.buffer, rawBuf.byteOffset, rawBuf.byteLength);
          const entry = fighters[key] || {};
          const backdropCfg = {
            mode: 'black-matte',
            removeInteriorPockets: true,
            edgeDecontam: true,
            protectRects: mode === 'ingest' ? [] : ((entry.backdrop && entry.backdrop.protectRects) || []),
            seedBgPoints: mode === 'ingest' ? [[0.04, 0.04], [0.96, 0.04], [0.04, 0.96], [0.96, 0.96]] : ((entry.backdrop && entry.backdrop.seedBgPoints) || []),
            unmultGlowRegions: [],
          };

          const matted = removeBlackMatteTight({ data: rgba720, width: 720, height: 720 }, backdropCfg);
          const tapered = taperSquareEdgeEffects(matted, backdropCfg.naturalEdgeCrop !== undefined ? backdropCfg.naturalEdgeCrop : true);
          const overhangMask = (entry.popout && entry.popout.overhangMask) || {
            maxY: 0.88,
            featherPx: 18,
            organicFade: true,
            edgeFeather: { leftPx: 10, rightPx: 10, topPx: 0 },
            excludePolys: [],
          };
          const overhang = applyOverhangMask(tapered, {
            ...overhangMask,
            // Always clear stale rectangular exclusions from legacy unmult cutouts
            excludeRects: [],
          });

          let autoCrop = null;
          if (mode === 'ingest') {
            const c720 = computeAutoHeadshotCrop({ data: matted.data, width: 720, height: 720 });
            const sx = natW / 720;
            const sy = natH / 720;
            autoCrop = {
              x: Math.round(c720.x * sx),
              y: Math.round(c720.y * sy),
              w: Math.round(c720.w * sx),
              h: Math.round(c720.h * sy),
            };
          }

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              baseB64: Buffer.from(tapered.data.buffer, tapered.data.byteOffset, tapered.data.byteLength).toString('base64'),
              overhangB64: Buffer.from(overhang.data.buffer, overhang.data.byteOffset, overhang.data.byteLength).toString('base64'),
              autoCrop,
            })
          );
        } catch (err) {
          res.writeHead(500);
          res.end(String(err && err.stack || err));
        }
      });
      return;
    }

    if (req.method === 'POST' && (urlPath === '/save' || urlPath === '/error' || urlPath === '/done')) {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        try {
          const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (urlPath === '/error') {
            res.writeHead(200);
            res.end('ok');
            rejectDone(new Error(`Browser error on ${payload.key}: ${payload.error}`));
            return;
          }
          if (urlPath === '/done') {
            res.writeHead(200);
            res.end('ok');
            resolveDone(payload);
            return;
          }

          const { key, mode, photoDataUrl, headshotDataUrl, chosenCrop, baseDataUrl, overhangDataUrl } = payload;
          const prefix = 'data:image/webp;base64,';
          const baseBuf = Buffer.from(baseDataUrl.slice(prefix.length), 'base64');
          const overhangBuf = Buffer.from(overhangDataUrl.slice(prefix.length), 'base64');
          if (!isWebpWithAlpha(baseBuf) || !isWebpWithAlpha(overhangBuf)) {
            throw new Error(`Pop-out output for ${key} is missing VP8X alpha flag`);
          }

          const entry = fighters[key];
          fs.writeFileSync(path.join(PUBLIC_PORTRAITS, 'popouts', `${key}_base.webp`), baseBuf);
          fs.writeFileSync(path.join(PUBLIC_PORTRAITS, 'popouts', `${key}_overhang.webp`), overhangBuf);

          entry.backdrop = {
            ...(entry.backdrop || {}),
            mode: 'black-matte',
            removeInteriorPockets: true,
            edgeDecontam: true,
            unmultGlowRegions: [],
          };
          entry.popout = {
            ...(entry.popout || {}),
            enabled: true,
            baseHash: sha256DataUri(baseBuf),
            overhangHash: sha256DataUri(overhangBuf),
          };

          if (mode === 'ingest') {
            const photoBuf = Buffer.from(photoDataUrl.slice(prefix.length), 'base64');
            const hsBuf = Buffer.from(headshotDataUrl.slice(prefix.length), 'base64');
            fs.writeFileSync(path.join(PUBLIC_PORTRAITS, 'photos', `${key}.webp`), photoBuf);
            fs.writeFileSync(path.join(PUBLIC_PORTRAITS, 'headshots', `${key}.webp`), hsBuf);
            entry.sourcePath = `public/assets/portraits/photos/${key}.webp`;
            entry.fullCrop = null;
            entry.crop = chosenCrop;
            entry.fullHash = sha256DataUri(photoBuf);
            entry.headshotHash = sha256DataUri(hsBuf);
            entry.status = 'approved';
            entry.locked = true;
            entry.backdrop.protectRects = [];
            entry.backdrop.seedBgPoints = [[0.04, 0.04], [0.96, 0.04], [0.04, 0.96], [0.96, 0.96]];
            if (entry.popout.overhangMask) {
              entry.popout.overhangMask = {
                maxY: entry.popout.overhangMask.maxY ?? 0.88,
                featherPx: entry.popout.overhangMask.featherPx ?? 18,
                organicFade: true,
                edgeFeather: { leftPx: 10, rightPx: 10, topPx: 0 },
                excludePolys: [],
              };
            }
            console.log(
              `  [INGEST] ${key}: photo=${(photoBuf.length / 1024).toFixed(1)}KB hs=${(hsBuf.length / 1024).toFixed(1)}KB base=${(baseBuf.length / 1024).toFixed(1)}KB oh=${(overhangBuf.length / 1024).toFixed(1)}KB crop=${JSON.stringify(chosenCrop)}`
            );
          } else {
            console.log(
              `  [REMATTE] ${key}: base=${(baseBuf.length / 1024).toFixed(1)}KB oh=${(overhangBuf.length / 1024).toFixed(1)}KB`
            );
          }

          res.writeHead(200);
          res.end('ok');
        } catch (err) {
          res.writeHead(500);
          res.end(String(err && err.stack || err));
        }
      });
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  const { port } = server.address();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exceed-portraits-'));

  const browser = spawn(
    browserPath,
    [
      ...(browserPath.includes('headless-shell') ? [] : ['--headless=new']),
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      `--user-data-dir=${userDataDir}`,
      `http://127.0.0.1:${port}/`,
    ],
    { stdio: 'ignore' }
  );

  const timeout = setTimeout(() => {
    rejectDone(new Error('Timed out waiting for headless browser portrait processing'));
  }, 180000);

  try {
    await donePromise;
    clearTimeout(timeout);
    fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    console.log(`\nUpdated manifest: ${MANIFEST_PATH}`);
  } finally {
    clearTimeout(timeout);
    try { browser.kill(); } catch {}
    try { server.closeAllConnections?.(); } catch {}
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    process.exit(0);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
