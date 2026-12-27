import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PORTRAITS_DIR = path.join(ROOT, 'public', 'assets', 'portraits');
const UI_DIR = path.join(ROOT, 'public', 'assets', 'ui');
const STANDEES_DIR = path.join(ROOT, 'public', 'assets', 'standees');

const JOBS = [
  {
    name: 'photos',
    dir: path.join(PORTRAITS_DIR, 'photos'),
    args: (src, dst) => [src, '-strip', '-resize', '720x720>', '-quality', '72', '-define', 'webp:method=5', dst],
  },
  {
    name: 'headshots',
    dir: path.join(PORTRAITS_DIR, 'headshots'),
    args: (src, dst) => [src, '-strip', '-resize', '480x600>', '-quality', '72', '-define', 'webp:method=5', dst],
  },
  {
    name: 'popouts',
    dir: path.join(PORTRAITS_DIR, 'popouts'),
    args: (src, dst) => [
      src, '-strip', '-resize', '720x720>', '-quality', '68',
      '-define', 'webp:lossless=false',
      '-define', 'webp:alpha-compression=1',
      '-define', 'webp:alpha-filtering=1',
      '-define', 'webp:alpha-quality=55',
      '-define', 'webp:method=5',
      dst,
    ],
  },
  {
    name: 'reference',
    dir: path.join(PORTRAITS_DIR, 'reference'),
    args: (src, dst) => [src, '-strip', '-quality', '76', '-define', 'webp:method=5', dst],
  },
  {
    name: 'ui',
    dir: UI_DIR,
    args: (src, dst, file) => {
      if (file === 'logo.webp') {
        return [src, '-strip', '-resize', '1024x576>', '-quality', '80', '-define', 'webp:method=5', dst];
      }
      if (file === 'arena-bg.webp') {
        return [src, '-strip', '-resize', '1280x720>', '-quality', '74', '-define', 'webp:method=5', dst];
      }
      return [src, '-strip', '-quality', '78', '-define', 'webp:method=5', dst];
    },
  },
  {
    name: 'standees',
    dir: STANDEES_DIR,
    args: (src, dst) => [
      src, '-strip', '-resize', '480x640>', '-quality', '76',
      '-define', 'webp:lossless=false',
      '-define', 'webp:alpha-compression=1',
      '-define', 'webp:alpha-filtering=1',
      '-define', 'webp:alpha-quality=65',
      '-define', 'webp:method=5',
      dst,
    ],
  },
];

async function runPool(items, concurrency, worker) {
  let idx = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const current = items[idx++];
      await worker(current);
    }
  });
  await Promise.all(runners);
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const concurrency = Math.max(2, Math.min(8, os.cpus().length));
  const tasks = [];

  for (const job of JOBS) {
    if (!fs.existsSync(job.dir)) continue;
    for (const file of fs.readdirSync(job.dir).sort()) {
      if (!file.endsWith('.webp')) continue;
      const filePath = path.join(job.dir, file);
      tasks.push({ job, file, filePath, srcBytes: fs.statSync(filePath).size });
    }
  }

  let savedBytes = 0;
  await runPool(tasks, concurrency, async (t) => {
    if (dryRun) return;
    const tmp = `${t.filePath}.tmp.webp`;
    await execFileAsync('convert', t.job.args(t.filePath, tmp, t.file));
    const newBytes = fs.statSync(tmp).size;
    if (newBytes > 1000 && newBytes < t.srcBytes) {
      fs.renameSync(tmp, t.filePath);
      savedBytes += t.srcBytes - newBytes;
    } else {
      fs.unlinkSync(tmp);
    }
  });

  console.log(`Checked ${tasks.length} canonical WebP assets (${(savedBytes / 1024).toFixed(1)} KB saved).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
