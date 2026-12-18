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
const FAST_DIR = path.join(PORTRAITS_DIR, 'fast');

const JOBS = [
  {
    name: 'photos',
    srcDir: path.join(PORTRAITS_DIR, 'photos'),
    dstDir: path.join(FAST_DIR, 'photos'),
    ext: '.jpg',
    args: (src, dst) => [
      src,
      '-strip',
      '-resize', '480x480>',
      '-quality', '82',
      '-define', 'webp:method=4',
      dst,
    ],
  },
  {
    name: 'headshots',
    srcDir: path.join(PORTRAITS_DIR, 'headshots'),
    dstDir: path.join(FAST_DIR, 'headshots'),
    ext: '.jpg',
    args: (src, dst) => [
      src,
      '-strip',
      '-resize', '320x400>',
      '-quality', '82',
      '-define', 'webp:method=4',
      dst,
    ],
  },
  {
    name: 'popouts',
    srcDir: path.join(PORTRAITS_DIR, 'popouts'),
    dstDir: path.join(FAST_DIR, 'popouts'),
    ext: '.webp',
    args: (src, dst) => [
      src,
      '-strip',
      '-resize', '540x540>',
      '-quality', '82',
      '-define', 'webp:lossless=false',
      '-define', 'webp:alpha-compression=1',
      '-define', 'webp:alpha-filtering=1',
      '-define', 'webp:alpha-quality=65',
      '-define', 'webp:method=4',
      dst,
    ],
  },
  {
    name: 'aistudio',
    srcDir: path.join(ROOT, 'public', 'assets', 'aistudio'),
    dstDir: path.join(FAST_DIR, 'aistudio'),
    ext: '.png',
    onlyFiles: new Set(['image_8e2d2a86.png']),
    args: (src, dst) => [
      src,
      '-strip',
      '-resize', '1200x1200>',
      '-quality', '85',
      '-define', 'webp:method=4',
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
  const force = process.argv.includes('--force');
  const concurrency = Math.max(2, Math.min(8, os.cpus().length));
  const tasks = [];

  for (const job of JOBS) {
    fs.mkdirSync(job.dstDir, { recursive: true });
    if (!fs.existsSync(job.srcDir)) continue;
    for (const file of fs.readdirSync(job.srcDir).sort()) {
      if (!file.endsWith(job.ext)) continue;
      if (job.onlyFiles && !job.onlyFiles.has(file)) continue;
      const src = path.join(job.srcDir, file);
      const base = file.slice(0, -job.ext.length);
      const dst = path.join(job.dstDir, `${base}.webp`);
      const srcStat = fs.statSync(src);
      let skip = false;
      if (!force && fs.existsSync(dst)) {
        const dstStat = fs.statSync(dst);
        if (dstStat.mtimeMs >= srcStat.mtimeMs && dstStat.size > 1000) {
          skip = true;
        }
      }
      tasks.push({ job, src, dst, srcBytes: srcStat.size, skip });
    }
  }

  let built = 0;
  let skipped = 0;
  const totals = {
    photos: { src: 0, dst: 0, count: 0 },
    headshots: { src: 0, dst: 0, count: 0 },
    popouts: { src: 0, dst: 0, count: 0 },
    aistudio: { src: 0, dst: 0, count: 0 },
  };

  await runPool(tasks, concurrency, async (t) => {
    if (!t.skip) {
      await execFileAsync('convert', t.job.args(t.src, t.dst));
      built++;
    } else {
      skipped++;
    }
    const dstBytes = fs.statSync(t.dst).size;
    const bucket = totals[t.job.name];
    bucket.src += t.srcBytes;
    bucket.dst += dstBytes;
    bucket.count++;
  });

  const fmtMB = (b) => `${(b / 1024 / 1024).toFixed(2)} MB`;
  const pct = (s, d) => (s > 0 ? `${Math.round((1 - d / s) * 100)}%` : '0%');
  console.log(`Optimized portraits (${built} generated, ${skipped} up-to-date):`);
  let allSrc = 0;
  let allDst = 0;
  for (const [name, b] of Object.entries(totals)) {
    allSrc += b.src;
    allDst += b.dst;
    console.log(`  ${name.padEnd(10)} ${String(b.count).padStart(3)} files: ${fmtMB(b.src)} -> ${fmtMB(b.dst)} (-${pct(b.src, b.dst)})`);
  }
  console.log(`  TOTAL          : ${fmtMB(allSrc)} -> ${fmtMB(allDst)} (-${pct(allSrc, allDst)})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
