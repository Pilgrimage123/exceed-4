import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';

const ROOT = path.resolve(import.meta.dirname);
const PORT = Number(process.env.PORT) || 3000;
const HTML_PATH = path.join(ROOT, 'exceed_poc.html');
const PUBLIC_DIR = path.join(ROOT, 'public');
const FAST_DIR = path.join(PUBLIC_DIR, 'assets', 'portraits', 'fast');
const ASSETS_DIR = path.join(ROOT, 'assets');

interface HtmlBundleCache {
  mtimeMs: number;
  raw: Buffer;
  gzip: Buffer;
  br: Buffer;
}

let htmlCache: HtmlBundleCache | null = null;

function getHtmlBundle(): HtmlBundleCache {
  const stat = fs.statSync(HTML_PATH);
  if (htmlCache && htmlCache.mtimeMs === stat.mtimeMs) {
    return htmlCache;
  }
  const raw = fs.readFileSync(HTML_PATH);
  const gzip = zlib.gzipSync(raw, { level: 6 });
  const br = zlib.brotliCompressSync(raw, {
    params: {
      [zlib.constants.BROTLI_PARAM_QUALITY]: 5,
    },
  });
  htmlCache = { mtimeMs: stat.mtimeMs, raw, gzip, br };
  return htmlCache;
}

function sendHtml(req: Request, res: Response): void {
  if (!fs.existsSync(HTML_PATH)) {
    res.status(404).type('text/plain').send('exceed_poc.html not found. Run npm run build.');
    return;
  }
  const bundle = getHtmlBundle();
  const acceptEncoding = String(req.headers['accept-encoding'] ?? '').toLowerCase();

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Vary', 'Accept-Encoding');
  res.setHeader('Cache-Control', 'no-cache');

  if (acceptEncoding.includes('br')) {
    res.setHeader('Content-Encoding', 'br');
    res.setHeader('Content-Length', bundle.br.length);
    res.send(bundle.br);
    return;
  }
  if (acceptEncoding.includes('gzip')) {
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Content-Length', bundle.gzip.length);
    res.send(bundle.gzip);
    return;
  }
  res.setHeader('Content-Length', bundle.raw.length);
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

const app = express();
app.disable('x-powered-by');

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.get(['/', '/index.html', '/exceed_poc.html'], (req: Request, res: Response) => {
  sendHtml(req, res);
});

// Pre-optimized WebP content negotiation for portraits and title banner (with ?raw=1 bypass)
app.get(/^\/assets\/(portraits\/(photos|headshots|popouts)\/|aistudio\/)([^/]+)$/, (req: Request, res: Response, next: NextFunction) => {
  const rawParam = String(req.query.raw ?? '');
  const bypassRaw = rawParam === '1' || rawParam.toLowerCase() === 'true';
  const accept = String(req.headers.accept ?? '').toLowerCase();
  const wantsWebp = !bypassRaw && accept.includes('image/webp');

  res.setHeader('Vary', 'Accept');

  if (!wantsWebp) {
    next();
    return;
  }

  const reqPath = req.path;
  let fastRel: string | null = null;
  const portraitMatch = reqPath.match(/^\/assets\/portraits\/(photos|headshots)\/([^/]+)\.jpg$/i);
  const popoutMatch = reqPath.match(/^\/assets\/portraits\/popouts\/([^/]+\.webp)$/i);
  const aistudioMatch = reqPath.match(/^\/assets\/aistudio\/([^/]+)\.(png|jpe?g|webp)$/i);

  if (portraitMatch) {
    fastRel = `${portraitMatch[1]}/${portraitMatch[2]}.webp`;
  } else if (popoutMatch) {
    fastRel = `popouts/${popoutMatch[1]}`;
  } else if (aistudioMatch) {
    fastRel = `aistudio/${aistudioMatch[1]}.webp`;
  }

  if (fastRel) {
    const fastAbs = resolveSafePath(FAST_DIR, fastRel);
    if (fastAbs && fs.existsSync(fastAbs) && fs.statSync(fastAbs).isFile()) {
      res.setHeader('Cache-Control', 'public, no-cache');
      res.type('image/webp');
      res.sendFile(fastAbs);
      return;
    }
  }

  next();
});

app.use(express.static(PUBLIC_DIR, { maxAge: 0, etag: true, setHeaders: (res) => { res.setHeader('Cache-Control', 'public, no-cache'); } }));

app.get(/^\/assets\/portraits\/(photos|headshots|popouts)\/([^/]+)$/, (req: Request, res: Response, next: NextFunction) => {
  const folder = req.params[0];
  const fileName = req.params[1];
  const fastName = fileName.replace(/\.jpg$/i, '.webp');
  const fastAbs = resolveSafePath(FAST_DIR, `${folder}/${fastName}`);
  if (fastAbs && fs.existsSync(fastAbs) && fs.statSync(fastAbs).isFile()) {
    res.setHeader('Cache-Control', 'public, no-cache');
    res.type('image/webp');
    res.sendFile(fastAbs);
    return;
  }
  next();
});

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
});
