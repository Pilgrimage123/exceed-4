import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const STANDEES_DIR = path.join(ROOT, 'public', 'assets', 'standees');
const STANDEES_JS_PATH = path.join(ROOT, 'game', 'standees.js');
const CALIBRATIONS_OUT = process.argv.includes('--out-json')
  ? path.resolve(ROOT, process.argv[process.argv.indexOf('--out-json') + 1])
  : path.join(os.tmpdir(), 'exceed-standee-calibrations.json');

const QUALITY = 0.82;

function findBrowser() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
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

function readWebpDimensions(buf) {
  if (!isWebpWithAlpha(buf)) return null;
  const wMinus1 = buf[24] | (buf[25] << 8) | (buf[26] << 16);
  const hMinus1 = buf[27] | (buf[28] << 8) | (buf[29] << 16);
  return { width: wMinus1 + 1, height: hMinus1 + 1 };
}

function buildHtml(files) {
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Pre-matte Standees</title></head>
<body>
<script src="/standees.js"></script>
<script>
(async () => {
  const files = ${JSON.stringify(files)};
  const results = [];
  for (const file of files) {
    try {
      const img = new Image();
      img.src = '/assets/standees/' + file + '?t=' + Date.now();
      await new Promise((res, rej) => {
        img.onload = res;
        img.onerror = () => rej(new Error('Failed to load ' + file));
      });
      const MAX_CANVAS_HEIGHT = 640;
      const MAX_CANVAS_WIDTH = 1024;
      const scale = Math.min(
        1,
        img.naturalHeight > MAX_CANVAS_HEIGHT ? (MAX_CANVAS_HEIGHT / img.naturalHeight) : 1,
        img.naturalWidth > MAX_CANVAS_WIDTH ? (MAX_CANVAS_WIDTH / img.naturalWidth) : 1
      );
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const matteRes = matteStandeeRgba(imageData.data, w, h);
      if (matteRes.matted) {
        ctx.putImageData(imageData, 0, 0);
      }
      const cal = calibrateStandeeRgba(imageData.data, w, h);
      const dataUrl = canvas.toDataURL('image/webp', ${QUALITY});
      const resp = await fetch('/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          file,
          width: w,
          height: h,
          matted: matteRes.matted,
          clearedPixels: matteRes.clearedPixels,
          calibration: cal,
          dataUrl,
        }),
      });
      if (!resp.ok) {
        throw new Error('Upload failed for ' + file + ': ' + (await resp.text()));
      }
      results.push({ file, ok: true, matted: matteRes.matted });
    } catch (err) {
      await fetch('/error', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file, error: String(err && err.stack || err) }),
      });
      return;
    }
  }
  await fetch('/done', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count: results.length }),
  });
})();
</script>
</body>
</html>`;
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const browserPath = findBrowser();
  if (!browserPath) {
    throw new Error('Could not find Chrome or Edge executable for offline canvas matting.');
  }
  const filesArgIdx = process.argv.indexOf('--files');
  const SUPPORTED_EXT = new Set(['.webp', '.png', '.jpg', '.jpeg']);
  let files = [];
  if (filesArgIdx !== -1 && process.argv[filesArgIdx + 1]) {
    files = process.argv[filesArgIdx + 1]
      .split(',')
      .map((s) => s.trim().replace(/\\/g, '/').replace(/^\/+/, ''))
      .filter((s) => s && SUPPORTED_EXT.has(path.extname(s).toLowerCase()));
  } else {
    const collect = (dir, relPrefix = '') => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) collect(full, rel);
        else if (entry.isFile() && entry.name.endsWith('.webp')) files.push(rel);
      }
    };
    collect(STANDEES_DIR);
  }
  if (files.length === 0) {
    throw new Error(`No supported standee files found in ${STANDEES_DIR}`);
  }

  console.log(`Found ${files.length} standee files. Using browser: ${browserPath}`);
  const calibrations = {};
  const stats = [];

  let resolveDone;
  let rejectDone;
  const donePromise = new Promise((res, rej) => {
    resolveDone = res;
    rejectDone = rej;
  });

  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (req.method === 'GET' && urlPath === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(buildHtml(files));
      return;
    }
    if (req.method === 'GET' && urlPath === '/standees.js') {
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(fs.readFileSync(STANDEES_JS_PATH));
      return;
    }
    if (req.method === 'GET' && urlPath.startsWith('/assets/standees/')) {
      const rel = urlPath.slice('/assets/standees/'.length).replace(/\\/g, '/');
      const fp = path.resolve(STANDEES_DIR, rel);
      if (!fp.startsWith(STANDEES_DIR + path.sep) && fp !== STANDEES_DIR) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        const ext = path.extname(fp).toLowerCase();
        const mime = ext === '.png' ? 'image/png' : (ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/webp');
        res.writeHead(200, { 'Content-Type': mime });
        res.end(fs.readFileSync(fp));
        return;
      }
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    if (req.method === 'POST' && (urlPath === '/upload' || urlPath === '/done' || urlPath === '/error')) {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        try {
          const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (urlPath === '/error') {
            res.writeHead(200);
            res.end('ok');
            rejectDone(new Error(`Browser error on ${payload.file}: ${payload.error}`));
            return;
          }
          if (urlPath === '/done') {
            res.writeHead(200);
            res.end('ok');
            resolveDone(payload);
            return;
          }
          const { file, dataUrl, calibration, matted, clearedPixels } = payload;
          const prefix = 'data:image/webp;base64,';
          if (typeof dataUrl !== 'string' || !dataUrl.startsWith(prefix)) {
            res.writeHead(400);
            res.end(`Expected WebP data URL for ${file}`);
            return;
          }
          const buf = Buffer.from(dataUrl.slice(prefix.length), 'base64');
          if (!isWebpWithAlpha(buf)) {
            res.writeHead(400);
            res.end(`Output for ${file} is not a VP8X alpha-WebP`);
            return;
          }
          const dims = readWebpDimensions(buf);
          if (!dims || dims.width <= 0 || dims.height <= 0) {
            res.writeHead(400);
            res.end(`Invalid WebP dimensions for ${file}`);
            return;
          }
          const relInput = String(file).replace(/\\/g, '/').replace(/^\/+/, '');
          const inPath = path.resolve(STANDEES_DIR, relInput);
          if (!inPath.startsWith(STANDEES_DIR + path.sep)) {
            res.writeHead(403);
            res.end(`Forbidden path for ${file}`);
            return;
          }
          const ext = path.extname(relInput).toLowerCase();
          const relOut = ext === '.webp' ? relInput : relInput.slice(0, -ext.length) + '.webp';
          const outPath = path.resolve(STANDEES_DIR, relOut);
          const beforeBytes = fs.existsSync(inPath) ? fs.statSync(inPath).size : 0;
          if (!dryRun) {
            fs.mkdirSync(path.dirname(outPath), { recursive: true });
            fs.writeFileSync(outPath, buf);
            if (inPath !== outPath && fs.existsSync(inPath)) {
              fs.unlinkSync(inPath);
            }
          }
          calibrations[relOut] = calibration;
          stats.push({ file: relOut, width: dims.width, height: dims.height, beforeBytes, afterBytes: buf.length, matted, clearedPixels });
          console.log(
            `  ${relOut}: ${dims.width}x${dims.height} | ${(beforeBytes / 1024).toFixed(1)} KB -> ${(buf.length / 1024).toFixed(1)} KB | matted=${matted} (${clearedPixels} px cleared)`
          );
          res.writeHead(200);
          res.end('ok');
        } catch (err) {
          res.writeHead(500);
          res.end(String(err));
        }
      });
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  const { port } = server.address();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exceed-prematte-'));

  const browserArgs = [
    ...(browserPath.includes('headless-shell') ? [] : ['--headless=new']),
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    `--user-data-dir=${userDataDir}`,
    `http://127.0.0.1:${port}/`,
  ];
  const browser = spawn(browserPath, browserArgs, { stdio: 'ignore' });

  const timeout = setTimeout(() => {
    rejectDone(new Error('Timed out waiting for headless browser pre-matting'));
  }, 90000);

  try {
    await donePromise;
    clearTimeout(timeout);
    fs.writeFileSync(CALIBRATIONS_OUT, JSON.stringify(calibrations, null, 2) + '\n', 'utf8');
    const totalBefore = stats.reduce((s, r) => s + r.beforeBytes, 0);
    const totalAfter = stats.reduce((s, r) => s + r.afterBytes, 0);
    console.log(
      `\nPre-matted ${stats.length} standees (${dryRun ? 'dry-run' : 'written'}): ${(totalBefore / 1024).toFixed(1)} KB -> ${(totalAfter / 1024).toFixed(1)} KB`
    );
    console.log(`Calibrations saved to: ${CALIBRATIONS_OUT}`);
  } finally {
    clearTimeout(timeout);
    try {
      browser.kill();
    } catch {}
    server.close();
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
