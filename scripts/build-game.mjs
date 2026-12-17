import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { validateCardCatalog } from './validate-card-schema.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const GAME_DIR = path.join(ROOT, 'game');
const SHELL_PATH = path.join(GAME_DIR, 'shell.html');
const OUT_PATH = path.join(ROOT, 'exceed_poc.html');
const MANIFEST_PATH = path.join(ROOT, 'assets', 'portraits', 'manifest.json');
const MODERN_BUNDLE_CACHE = path.join(import.meta.dirname, 'modern-ai-bundle.js');
const MARKER = '<!-- EXCEED_BUNDLE_SCRIPTS -->';

function resolvePortraitAssetRev() {
  if (!fs.existsSync(MANIFEST_PATH)) return '';
  return crypto.createHash('sha256').update(fs.readFileSync(MANIFEST_PATH)).digest('hex').slice(0, 10);
}

function readGameFile(relPath) {
  return fs.readFileSync(path.join(GAME_DIR, relPath), 'utf8').trimEnd();
}

function resolveModernAiBundleLine() {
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
    'portrait-tester.js',
  ];

  const portraitRev = resolvePortraitAssetRev();
  const revScript = portraitRev ? [`<script>\nconst PORTRAIT_ASSET_REV = '${portraitRev}';\n</script>`] : [];

  const scriptTags = [
    `<script>\n${coreBundle}\n</script>`,
    ...revScript,
    ...secondaryModules.map((rel) => `<script>\n${readGameFile(rel)}\n</script>`),
  ].join('\n');

  const prefix = shell.slice(0, markerIdx);
  const suffix = shell.slice(markerIdx + MARKER.length);
  const bundled = `${prefix}${scriptTags}${suffix}`;
  fs.writeFileSync(OUT_PATH, bundled, 'utf8');

  const bytes = Buffer.byteLength(bundled, 'utf8');
  console.log(`Built exceed_poc.html (${bytes.toLocaleString('en-US')} bytes)`);
  return { bytes, outPath: OUT_PATH };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  buildGame();
}
