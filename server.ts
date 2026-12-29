import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { buildGame } from './scripts/build-game.mjs';

const ROOT = path.resolve(import.meta.dirname);
const PORT = Number(process.env.PORT) || 3000;
const HTML_PATH = path.join(ROOT, 'exceed_poc.html');
const PUBLIC_DIR = path.join(ROOT, 'public');
const ASSETS_DIR = path.join(ROOT, 'assets');

interface HtmlBundleCache {
  mtimeMs: number;
  raw: Buffer;
  gzip?: Buffer;
  br?: Buffer;
}

let htmlCache: HtmlBundleCache | null = null;

function ensureHtmlBuilt(): boolean {
  if (fs.existsSync(HTML_PATH)) return true;
  try {
    buildGame();
    return fs.existsSync(HTML_PATH);
  } catch (err) {
    console.error('Failed to auto-build exceed_poc.html:', err);
    return false;
  }
}

function getHtmlBundle(): HtmlBundleCache {
  const stat = fs.statSync(HTML_PATH);
  if (htmlCache && htmlCache.mtimeMs === stat.mtimeMs) {
    return htmlCache;
  }
  const raw = fs.readFileSync(HTML_PATH);
  htmlCache = { mtimeMs: stat.mtimeMs, raw };
  return htmlCache;
}

function getCompressedHtml(bundle: HtmlBundleCache, encoding: 'br' | 'gzip'): Buffer {
  if (encoding === 'br') {
    if (!bundle.br) {
      bundle.br = zlib.brotliCompressSync(bundle.raw, {
        params: {
          [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
        },
      });
    }
    return bundle.br;
  }
  if (!bundle.gzip) {
    bundle.gzip = zlib.gzipSync(bundle.raw, { level: 5 });
  }
  return bundle.gzip;
}

function warmHtmlCacheAsync(): void {
  if (!fs.existsSync(HTML_PATH)) return;
  const bundle = getHtmlBundle();
  zlib.brotliCompress(
    bundle.raw,
    { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } },
    (err, compressed) => {
      if (!err && htmlCache === bundle) {
        bundle.br = compressed;
      }
    }
  );
  zlib.gzip(bundle.raw, { level: 5 }, (err, compressed) => {
    if (!err && htmlCache === bundle) {
      bundle.gzip = compressed;
    }
  });
}

function sendHtml(req: Request, res: Response): void {
  if (!ensureHtmlBuilt()) {
    res.status(404).type('text/plain').send('exceed_poc.html not found. Run npm run build.');
    return;
  }
  const bundle = getHtmlBundle();
  const acceptEncoding = String(req.headers['accept-encoding'] ?? '').toLowerCase();

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Vary', 'Accept-Encoding');
  res.setHeader('Cache-Control', 'no-cache');

  if (acceptEncoding.includes('br')) {
    const buf = getCompressedHtml(bundle, 'br');
    res.setHeader('Content-Encoding', 'br');
    res.setHeader('Content-Length', buf.length);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    res.send(buf);
    return;
  }
  if (acceptEncoding.includes('gzip')) {
    const buf = getCompressedHtml(bundle, 'gzip');
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Content-Length', buf.length);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    res.send(buf);
    return;
  }
  res.setHeader('Content-Length', bundle.raw.length);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  res.send(bundle.raw);
}

function resolveSafePath(baseDir: string, relPath: string): string | null {
  const normalized = path.posix.normalize(relPath).replace(/^\/+/, '');
  if (normalized.startsWith('..') || normalized.includes('\0')) {
    return null;
  }
  const resolved = path.resolve(baseDir, normalized);
  if (!resolved.startsWith(baseDir + path.sep) && resolved !== baseDir) {
    return null;
  }
  return resolved;
}

function assetCacheControl(req: Request): string {
  const ver = String(req.query.v ?? '').trim();
  return ver ? 'public, max-age=31536000, immutable' : 'public, max-age=3600';
}

const app = express();
app.disable('x-powered-by');

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.head(['/', '/index.html', '/exceed_poc.html'], (req: Request, res: Response) => {
  sendHtml(req, res);
});

app.get(['/', '/index.html', '/exceed_poc.html'], (req: Request, res: Response) => {
  sendHtml(req, res);
});

// Single-source WebP asset delivery for portraits, references, popouts, standees, and UI assets.
// Legacy .jpg/.png -> .webp fallback is kept only for /assets/portraits/.
app.get(/^\/assets\/(portraits\/(?:photos|headshots|popouts|reference)\/|standees\/(?:summons\/)?|ui\/|audio\/)([^/]+)$/, (req: Request, res: Response, next: NextFunction) => {
  const subDir = req.params[0];
  const fileName = req.params[1];
  const targetName = subDir.startsWith('portraits/')
    ? fileName.replace(/\.(jpe?g|png)$/i, '.webp')
    : fileName;
  const candidate = resolveSafePath(path.join(PUBLIC_DIR, 'assets'), `${subDir}${targetName}`);
  if (candidate && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    res.setHeader('Cache-Control', assetCacheControl(req));
    if (targetName.endsWith('.webp')) {
      res.type('image/webp');
    } else if (targetName.endsWith('.mp3')) {
      res.type('audio/mpeg');
    }
    res.sendFile(candidate);
    return;
  }
  next();
});

app.use(express.static(PUBLIC_DIR, {
  maxAge: '1h',
  etag: true,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.webp')) {
      res.setHeader('Content-Type', 'image/webp');
    } else if (filePath.endsWith('.mp3')) {
      res.setHeader('Content-Type', 'audio/mpeg');
    }
  },
}));

app.use('/assets', (req: Request, res: Response, next: NextFunction) => {
  const abs = resolveSafePath(ASSETS_DIR, req.path);
  if (abs && fs.existsSync(abs) && fs.statSync(abs).isFile()) {
    res.setHeader('Cache-Control', 'public, no-cache');
    res.sendFile(abs);
    return;
  }
  next();
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Exceed server running at http://localhost:${PORT}`);
  if (ensureHtmlBuilt()) {
    setImmediate(warmHtmlCacheAsync);
  }
});
