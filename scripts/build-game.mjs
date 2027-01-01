import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { validateCardCatalog } from './validate-card-schema.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const GAME_DIR = path.join(ROOT, 'game');
const SHELL_PATH = path.join(GAME_DIR, 'shell.html');
const OUT_PATH = path.join(ROOT, 'exceed_poc.html');
const MANIFEST_PATH = path.join(ROOT, 'assets', 'portraits', 'manifest.json');
const CERT_MANIFEST_PATH = path.join(GAME_DIR, 'certification-manifest.json');
const MODERN_BUNDLE_CACHE = path.join(import.meta.dirname, 'modern-ai-bundle.js');
const AI_WORKER_ENTRY = path.join(ROOT, 'src', 'ai', 'worker', 'index.ts');
const MARKER = '<!-- EXCEED_BUNDLE_SCRIPTS -->';

function resolvePortraitAssetRev() {
  if (!fs.existsSync(MANIFEST_PATH)) return '';
  return crypto.createHash('sha256').update(fs.readFileSync(MANIFEST_PATH)).digest('hex').slice(0, 10);
}

function resolveStaticAssetRev() {
  const hash = crypto.createHash('sha256');
  let found = false;
  for (const sub of ['ui', 'standees', 'standees/summons', 'audio']) {
    const dir = path.join(ROOT, 'public', 'assets', sub);
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir).sort();
    for (const file of files) {
      const full = path.join(dir, file);
      if (!fs.statSync(full).isFile()) continue;
      hash.update(`${sub}/${file}:`);
      hash.update(fs.readFileSync(full));
      found = true;
    }
  }
  return found ? hash.digest('hex').slice(0, 10) : '';
}

function readGameFile(relPath) {
  return fs.readFileSync(path.join(GAME_DIR, relPath), 'utf8').trimEnd();
}

function collectJsFiles(dir, prefix = '') {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  const out = [];
  for (const ent of entries) {
    const rel = prefix ? `${prefix}/${ent.name}` : ent.name;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      out.push(...collectJsFiles(full, rel));
    } else if (ent.isFile() && ent.name.endsWith('.js')) {
      out.push({ id: rel, code: fs.readFileSync(full, 'utf8') });
    }
  }
  return out;
}

export function compileModernAiBundle() {
  if (!fs.existsSync(AI_WORKER_ENTRY)) {
    throw new Error(`Missing Modern AI worker entrypoint: ${AI_WORKER_ENTRY}`);
  }
  const tscJs = path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
  const tscBin = path.join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'tsc.cmd' : 'tsc');
  if (!fs.existsSync(tscJs) && !fs.existsSync(tscBin)) {
    throw new Error(`TypeScript compiler binary not found at ${tscBin}`);
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'exceed-ai-bundle-'));
  try {
    const tscArgs = [
      '--ignoreConfig',
      '--target', 'ES2022',
      '--module', 'CommonJS',
      '--rewriteRelativeImportExtensions',
      '--rootDir', path.join(ROOT, 'src', 'ai'),
      '--outDir', tmpDir,
      '--skipLibCheck',
      AI_WORKER_ENTRY,
    ];
    if (fs.existsSync(tscJs)) {
      execFileSync(process.execPath, [tscJs, ...tscArgs], { cwd: ROOT, stdio: 'pipe' });
    } else {
      execFileSync(tscBin, tscArgs, { cwd: ROOT, stdio: 'pipe', shell: process.platform === 'win32' });
    }

    const modules = collectJsFiles(tmpDir);
    if (modules.length === 0) {
      throw new Error('TypeScript compilation produced zero JS modules for src/ai');
    }

    const moduleEntries = modules.map(({ id, code }) => {
      return `  ${JSON.stringify(id)}: function(require, module, exports) {\n${code}\n  }`;
    });

    const weightsPath = path.join(ROOT, 'src', 'ai', 'calibration', 'weights.json');
    let weightsDecl = '';
    if (fs.existsSync(weightsPath)) {
      const parsedWeights = JSON.parse(fs.readFileSync(weightsPath, 'utf8'));
      weightsDecl = `  g.__EXCEED_CALIBRATED_WEIGHTS__ = ${JSON.stringify(parsedWeights)};\n`;
    }

    const bundle = [
      '(function() {',
      '  "use strict";',
      '  const __modules = {',
      moduleEntries.join(',\n'),
      '  };',
      '  const __cache = Object.create(null);',
      '  function __resolve(fromId, req) {',
      '    const base = fromId.split("/");',
      '    base.pop();',
      '    for (const part of req.split("/")) {',
      '      if (!part || part === ".") continue;',
      '      if (part === "..") base.pop();',
      '      else base.push(part);',
      '    }',
      '    const joined = base.join("/");',
      '    if (Object.prototype.hasOwnProperty.call(__modules, joined)) return joined;',
      '    if (Object.prototype.hasOwnProperty.call(__modules, joined + ".js")) return joined + ".js";',
      '    if (Object.prototype.hasOwnProperty.call(__modules, joined + "/index.js")) return joined + "/index.js";',
      '    throw new Error("Unknown Modern AI module: " + req + " (from " + fromId + ")");',
      '  }',
      '  function __require(id) {',
      '    if (__cache[id]) return __cache[id].exports;',
      '    const mod = { exports: {} };',
      '    __cache[id] = mod;',
      '    __modules[id]((req) => __require(__resolve(id, req)), mod, mod.exports);',
      '    return mod.exports;',
      '  }',
      '  const g = typeof globalThis !== "undefined" ? globalThis : self;',
      weightsDecl + '  g.ExceedModernAI = __require("worker/index.js");',
      '})();',
    ].join('\n');

    new vm.Script(bundle, { filename: 'compiled-modern-ai-bundle.js' });
    return bundle;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * @param {string | null} [compiledAiBundle]
 */
export function assembleWorkerSource(compiledAiBundle = null) {
  const cardsSrc = readGameFile('cards.js');
  const engineSrc = readGameFile('engine.js');
  const aiSrc = compiledAiBundle || compileModernAiBundle();
  return [
    '// Exceed Fighting System — Inline Blob Web Worker (cards.js + engine.js + src/ai/*)',
    cardsSrc,
    ';',
    engineSrc,
    ';',
    'globalThis.CHARACTERS = CHARACTERS;',
    'globalThis.NORMALS = NORMALS;',
    'if (typeof GG_NORMALS !== "undefined") globalThis.GG_NORMALS = GG_NORMALS;',
    'globalThis.Engine = Engine;',
    aiSrc,
  ].join('\n');
}

function resolveModernAiBundleLine() {
  if (fs.existsSync(AI_WORKER_ENTRY)) {
    const compiled = compileModernAiBundle();
    const line = `globalThis.__EXCEED_MODERN_AI_BUNDLE__ = ${JSON.stringify(compiled)};`;
    fs.writeFileSync(MODERN_BUNDLE_CACHE, `${line}\n`, 'utf8');
    return line;
  }
  if (fs.existsSync(MODERN_BUNDLE_CACHE)) {
    const cached = fs.readFileSync(MODERN_BUNDLE_CACHE, 'utf8').trim();
    if (cached.startsWith('globalThis.__EXCEED_MODERN_AI_BUNDLE__')) {
      return cached;
    }
  }
  if (fs.existsSync(OUT_PATH)) {
    const existing = fs.readFileSync(OUT_PATH, 'utf8');
    const idx = existing.indexOf('globalThis.__EXCEED_MODERN_AI_BUNDLE__ = ');
    if (idx !== -1) {
      const endIdx = existing.indexOf('\n', idx);
      const extracted = (endIdx === -1 ? existing.slice(idx) : existing.slice(idx, endIdx)).trim();
      fs.writeFileSync(MODERN_BUNDLE_CACHE, `${extracted}\n`, 'utf8');
      return extracted;
    }
  }
  throw new Error('Could not locate Modern AI bundle (scripts/modern-ai-bundle.js or exceed_poc.html)');
}

function validateCardsBeforeBundle(cardsCode) {
  const ctx = {};
  vm.runInNewContext(
    `${cardsCode}\nthis.NORMALS=NORMALS;this.GG_NORMALS=GG_NORMALS;this.CHARACTERS=CHARACTERS;`,
    ctx,
    { filename: 'game/cards.js' }
  );
  const res = validateCardCatalog(ctx);
  if (!res.ok) {
    throw new Error(`Card schema validation failed:\n${res.errors.join('\n')}`);
  }
}

export function buildGame() {
  const shell = fs.readFileSync(SHELL_PATH, 'utf8');
  const markerIdx = shell.indexOf(MARKER);
  if (markerIdx === -1) {
    throw new Error(`Missing placeholder ${MARKER} in game/shell.html`);
  }

  const eventsCode = readGameFile('events.js');
  const cardsCode = readGameFile('cards.js');
  validateCardsBeforeBundle(cardsCode);
  const engineCode = readGameFile('engine.js');
  const previewCode = readGameFile('preview.js');
  const nativeAiCode = readGameFile('native-ai.js');
  const modernBundleLine = resolveModernAiBundleLine();
  const modernWorkerCode = readGameFile('modern-worker.js');
  const coachCode = readGameFile('coach.js');
  const aiCode = readGameFile('ai.js');

  const coreBundle = [
    eventsCode,
    '/* __EXCEED_WORKER_CARDS_START__ */',
    cardsCode,
    '/* __EXCEED_WORKER_CARDS_END__ */',
    '/* __EXCEED_WORKER_ENGINE_START__ */',
    engineCode,
    '/* __EXCEED_WORKER_ENGINE_END__ */',
    previewCode,
    nativeAiCode,
    modernBundleLine,
    modernWorkerCode,
    coachCode,
    aiCode,
  ].join('\n');

  const secondaryModules = [
    'i18n.js',
    'locales/cs-ui.js',
    'locales/cs-howtoplay.js',
    'locales/cs-cards-normals.js',
    'locales/cs-cards-sf.js',
    'locales/cs-cards-gg.js',
    'locales/cs-cards-bb.js',
    'locales/cs-cards-mk.js',
    'locales/cs-cards-ga.js',
    'locales/cs-cards-ff.js',
    'locales/cs-cards-sor.js',
    'locales/cs-log-coach.js',
    'ui.js',
    'telegraph.js',
    'playback.js',
    'audio.js',
    'input.js',
    'howtoplay.js',
    'portraits.js',
    'standees.js',
    'standee-stage.js',
    'render.js',
    'fighter-preview.js',
    'standee-lab.js',
  ];

  const portraitRev = resolvePortraitAssetRev();
  const staticAssetRev = resolveStaticAssetRev();
  const revScriptLines = [];
  if (portraitRev) revScriptLines.push(`const PORTRAIT_ASSET_REV = '${portraitRev}';`);
  if (staticAssetRev) revScriptLines.push(`const STATIC_ASSET_REV = '${staticAssetRev}';`);
  if (fs.existsSync(CERT_MANIFEST_PATH)) {
    const certManifest = JSON.parse(fs.readFileSync(CERT_MANIFEST_PATH, 'utf8'));
    revScriptLines.push(`const CERTIFICATION_MANIFEST = ${JSON.stringify(certManifest)};`);
  }
  const revScript = revScriptLines.length ? [`<script>\n${revScriptLines.join('\n')}\n</script>`] : [];

  const scriptTags = [
    `<script>\n${coreBundle}\n</script>`,
    ...revScript,
    ...secondaryModules.map((rel) => `<script>\n${readGameFile(rel)}\n</script>`),
  ].join('\n');

  const prefix = shell.slice(0, markerIdx).replaceAll('__EXCEED_ASSET_REV__', staticAssetRev || portraitRev || '1');
  const suffix = shell.slice(markerIdx + MARKER.length).replaceAll('__EXCEED_ASSET_REV__', staticAssetRev || portraitRev || '1');
  const bundled = `${prefix}${scriptTags}${suffix}`;
  fs.writeFileSync(OUT_PATH, bundled, 'utf8');

  const bytes = Buffer.byteLength(bundled, 'utf8');
  console.log(`Built exceed_poc.html (${bytes.toLocaleString('en-US')} bytes)`);
  return { bytes, outPath: OUT_PATH };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  buildGame();
}
