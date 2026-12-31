#!/usr/bin/env node
/**
 * scripts/selfplay-generate.mjs
 *
 * ADR-0027: Headless Multi-Core On-Policy Self-Play Dataset Generator (`node:worker_threads`).
 * Defaults to zero-persona `champion` self-play over the 14-fighter ADR-0022 Balance Gauntlet,
 * with `--pool=gauntlet|official|ood|all` support for out-of-distribution validation shards.
 * Logs single-backbone named component vectors for:
 *   1. Post-Strike Potential Head `Phi_post(s')` (17 components, zero recursive Strike calls)
 *   2. Neutral Leaf Value Head `V_leaf(s)` (18 components incl. Layer 2 `V*_Strike(s)`)
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { compileModernAiBundle } from './build-game.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const gameDir = path.join(rootDir, 'game');

export const GAUNTLET_FIGHTERS = Object.freeze([
  'ragna',
  'ramlethal',
  'akuma',
  'may',
  'tager',
  'zangief',
  'axl',
  'guile',
  'bang',
  'millia',
  'hakumen',
  'baiken',
  'platinum',
  'faust',
]);

function selectRoster(characters, pool) {
  const all = Object.keys(characters).sort();
  if (pool === 'all') return all;
  const gauntletSet = new Set(GAUNTLET_FIGHTERS);
  if (pool === 'gauntlet') {
    const filtered = GAUNTLET_FIGHTERS.filter((k) => Boolean(characters[k]));
    return filtered.length >= 2 ? filtered : all;
  }
  if (pool === 'official') {
    const filtered = all.filter((k) => !characters[k]?.isCustom);
    return filtered.length >= 2 ? filtered : all;
  }
  if (pool === 'ood') {
    const filtered = all.filter((k) => !characters[k]?.isCustom && !gauntletSet.has(k));
    return filtered.length >= 2 ? filtered : all;
  }
  throw new Error(`Unknown --pool value "${pool}". Expected gauntlet|official|ood|all.`);
}

function createWorkerSandbox(coreSources, modernBundle) {
  const sb = {
    console,
    Math,
    Date,
    Set,
    Map,
    Array,
    Object,
    Number,
    String,
    Boolean,
    RegExp,
    JSON,
    Error,
    TypeError,
    RangeError,
    Promise,
    Float64Array,
    Uint8Array,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    performance,
    setTimeout: () => 0,
    clearTimeout: () => {},
  };
  sb.globalThis = sb;
  const ctx = vm.createContext(sb);
  for (const mod of coreSources) {
    vm.runInContext(mod.code, ctx, { filename: mod.name });
  }
  vm.runInContext(
    'globalThis.CHARACTERS = CHARACTERS; globalThis.NORMALS = NORMALS; if (typeof GG_NORMALS !== "undefined") globalThis.GG_NORMALS = GG_NORMALS; globalThis.Engine = Engine;',
    ctx,
  );
  vm.runInContext(modernBundle, ctx, { filename: 'compiled-modern-ai-bundle.js' });
  return ctx;
}

function runWorkerBatch(data) {
  const ctx = createWorkerSandbox(data.coreSources, data.modernBundle);
  const { Engine, CHARACTERS, NORMALS, GG_NORMALS, ExceedModernAI } = ctx;
  const {
    createModernAiPolicy,
    solveStrike,
    evaluateNormalizedUtility,
    StrikeTranspositionCache,
    extractPostStrikeSideComponents,
    extractNeutralLeafSideComponents,
    POST_STRIKE_FEATURE_DIM,
    NEUTRAL_LEAF_FEATURE_DIM,
  } = ExceedModernAI;

  const globals = { CHARACTERS, NORMALS, GG_NORMALS, Engine };
  const fighters = selectRoster(CHARACTERS, data.pool || 'gauntlet');
  const numFighters = fighters.length;

  const postLines = [];
  const leafLines = [];
  let illegalFallbacks = 0;

  const pFeat = new Float64Array(POST_STRIKE_FEATURE_DIM * 2);
  const lFeat = new Float64Array(NEUTRAL_LEAF_FEATURE_DIM * 2);
  const roundArr = (typed) => {
    const out = new Array(typed.length);
    for (let i = 0; i < typed.length; i++) {
      out[i] = Math.round(typed[i] * 10000) / 10000;
    }
    return out;
  };

  for (let offset = 0; offset < data.count; offset++) {
    const gameId = data.startIdx + offset;
    const f1 = fighters[gameId % numFighters];
    const step = 1 + (Math.floor(gameId / numFighters) % (numFighters - 1));
    const f2 = fighters[(gameId + step) % numFighters];
    const seed = (data.baseSeed + gameId * 1315423911) >>> 0 || 1;
    const gameRng = Engine.createRng(seed ^ 0x9e3779b9);

    const postReservoir = [];
    let postSeen = 0;
    let leafReservoir = null;
    let leafSeen = 0;
    const strikeCache = new StrikeTranspositionCache();
    let lastActionWasStrike = false;

    const makeActorPolicy = (actorSeed) => {
      const base = createModernAiPolicy(data.tier || 'champion', globals, {
        seed: actorSeed,
        rollouts: data.rollouts ?? 24,
        rootStrikeSamples: data.rootStrikeSamples ?? 12,
        rootStrikeIterations: data.rootStrikeIterations ?? 40,
        useAnalyticBaseline: true,
      });
      const origChooseAction = base.chooseAction.bind(base);
      const origChooseStrike = base.chooseStrike.bind(base);

      base.chooseAction = (engine, player, opp) => {
        const justFinishedStrike = lastActionWasStrike;
        lastActionWasStrike = false;

        if (!engine.gameOver && engine.turn >= 2) {
          const p1 = engine.P('p1');
          const p2 = engine.P('p2');
          const nextAct = engine.active === 'p2' ? 'p2' : 'p1';

          if (justFinishedStrike) {
            postSeen++;
            const slot = postSeen <= 3 ? postSeen - 1 : Math.floor(gameRng() * postSeen);
            if (slot < 3) {
              const b1 = extractPostStrikeSideComponents(engine, p1, p2, nextAct, CHARACTERS, pFeat, 0);
              const b2 = extractPostStrikeSideComponents(engine, p2, p1, nextAct, CHARACTERS, pFeat, POST_STRIKE_FEATURE_DIM);
              postReservoir[slot] = {
                g: gameId,
                b: Math.round((b1 - b2) * 10000) / 10000,
                x: roundArr(pFeat),
              };
            }
          } else if (engine.turn <= 70) {
            leafSeen++;
            if (leafSeen === 1 || gameRng() < 1 / leafSeen) {
              leafReservoir = {
                sim: engine.cloneForSearch({ seed: ((gameRng() * 0x7fffffff) | 0) || 1 }),
                actorId: player.id,
              };
            }
          }
        }

        return origChooseAction(engine, player, opp);
      };

      base.chooseStrike = (engine, player, opp, cctx) => {
        lastActionWasStrike = true;
        return origChooseStrike(engine, player, opp, cctx);
      };

      return base;
    };

    const p1Pol = makeActorPolicy(seed * 17 + 1);
    const p2Pol = makeActorPolicy(seed * 31 + 7);
    const res = Engine.runHeadlessMatch(f1, f2, {
      seed,
      maxTurns: data.maxTurns,
      p1Policy: p1Pol,
      p2Policy: p2Pol,
    });
    illegalFallbacks += res.illegalFallbacks || 0;

    const y = res.winner === 'p1' ? 1.0 : res.winner === 'p2' ? 0.0 : 0.5;
    for (const s of postReservoir) {
      if (!s) continue;
      s.y = y;
      postLines.push(JSON.stringify(s));
    }

    if (leafReservoir && !leafReservoir.sim.gameOver) {
      const sim = leafReservoir.sim;
      const actId = leafReservoir.actorId;
      let vStrikeP1 = 0;
      try {
        strikeCache.clear();
        const infoSet = sim.getInformationSet(actId);
        const eq = solveStrike(infoSet, globals, {
          mode: 'waterfill',
          actorInitiates: true,
          maxIterations: 12,
          fastWildSwing: true,
          useAnalyticBaseline: true,
          seed: ((gameRng() * 0x7fffffff) | 0) || 1,
          cache: strikeCache,
        });
        const vActor = evaluateNormalizedUtility(eq.gameValue, 14.0);
        vStrikeP1 = actId === 'p1' ? vActor : -vActor;
      } catch {
        vStrikeP1 = 0;
      }
      const p1 = sim.P('p1');
      const p2 = sim.P('p2');
      const b1 = extractNeutralLeafSideComponents(sim, p1, p2, vStrikeP1, CHARACTERS, lFeat, 0);
      const b2 = extractNeutralLeafSideComponents(sim, p2, p1, -vStrikeP1, CHARACTERS, lFeat, NEUTRAL_LEAF_FEATURE_DIM);
      leafLines.push(
        JSON.stringify({
          g: gameId,
          b: Math.round(((b1 - b2) / 16.0) * 10000) / 10000,
          x: roundArr(lFeat),
          y,
        }),
      );
    }
  }

  return {
    gamesCompleted: data.count,
    rosterSize: numFighters,
    illegalFallbacks,
    postLines,
    leafLines,
  };
}

if (!isMainThread && workerData) {
  const out = runWorkerBatch(workerData);
  parentPort.postMessage(out);
}

/**
 * Generates headless multi-core on-policy self-play tuples using `node:worker_threads`.
 */
export async function generateSelfPlayDataset(opts = {}) {
  const totalGames = Math.max(1, opts.games || 25000);
  const startOffset = Math.max(0, opts.startIdx ?? 0);
  const append = !!opts.append;
  const pool = opts.pool || 'gauntlet';
  const tier = opts.tier || 'champion';
  const workers = Math.max(1, Math.min(opts.workers || os.cpus().length || 4, totalGames));
  const maxTurns = opts.maxTurns || 80;
  const baseSeed = opts.baseSeed || 42000;
  const rollouts = opts.rollouts ?? 24;
  const rootStrikeSamples = opts.rootStrikeSamples ?? 12;
  const rootStrikeIterations = opts.rootStrikeIterations ?? 40;
  const outDir = opts.outDir || path.join(rootDir, 'dist');
  const outPostPath = opts.outPostPath || path.join(outDir, 'selfplay-post.ndjson');
  const outLeafPath = opts.outLeafPath || path.join(outDir, 'selfplay-leaf.ndjson');

  fs.mkdirSync(path.dirname(outPostPath), { recursive: true });
  fs.mkdirSync(path.dirname(outLeafPath), { recursive: true });
  if (!append || !fs.existsSync(outPostPath)) fs.writeFileSync(outPostPath, '', 'utf8');
  if (!append || !fs.existsSync(outLeafPath)) fs.writeFileSync(outLeafPath, '', 'utf8');

  const coreSources = ['events.js', 'cards.js', 'engine.js'].map((name) => ({
    name,
    code: fs.readFileSync(path.join(gameDir, name), 'utf8'),
  }));
  const modernBundle = compileModernAiBundle();

  const perWorker = Math.floor(totalGames / workers);
  const rem = totalGames % workers;

  let curStartIdx = startOffset;
  const promises = [];
  for (let w = 0; w < workers; w++) {
    const count = perWorker + (w < rem ? 1 : 0);
    if (count === 0) continue;
    const workerStart = curStartIdx;
    curStartIdx += count;

    promises.push(
      new Promise((resolve, reject) => {
        const worker = new Worker(__filename, {
          workerData: {
            coreSources,
            modernBundle,
            pool,
            tier,
            startIdx: workerStart,
            count,
            maxTurns,
            baseSeed,
            rollouts,
            rootStrikeSamples,
            rootStrikeIterations,
          },
        });
        worker.on('message', resolve);
        worker.on('error', reject);
        worker.on('exit', (code) => {
          if (code !== 0) reject(new Error(`Self-play worker exited with code ${code}`));
        });
      }),
    );
  }

  const results = await Promise.all(promises);
  let postCount = 0;
  let leafCount = 0;
  let illegalFallbacks = 0;
  const rosterSize = results[0]?.rosterSize ?? 0;

  for (const r of results) {
    illegalFallbacks += r.illegalFallbacks;
    if (r.postLines.length > 0) {
      fs.appendFileSync(outPostPath, r.postLines.join('\n') + '\n', 'utf8');
      postCount += r.postLines.length;
    }
    if (r.leafLines.length > 0) {
      fs.appendFileSync(outLeafPath, r.leafLines.join('\n') + '\n', 'utf8');
      leafCount += r.leafLines.length;
    }
  }

  return {
    totalGames,
    startIdx: startOffset,
    pool,
    tier,
    rosterSize,
    workers,
    postCount,
    leafCount,
    illegalFallbacks,
    outPostPath,
    outLeafPath,
  };
}

if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const gamesArg = process.argv.find((a) => a.startsWith('--games='));
  const startArg = process.argv.find((a) => a.startsWith('--start-idx='));
  const workersArg = process.argv.find((a) => a.startsWith('--workers='));
  const rolloutsArg = process.argv.find((a) => a.startsWith('--rollouts='));
  const rootSamplesArg = process.argv.find((a) => a.startsWith('--root-strike-samples='));
  const rootItersArg = process.argv.find((a) => a.startsWith('--root-strike-iterations='));
  const seedArg = process.argv.find((a) => a.startsWith('--seed='));
  const poolArg = process.argv.find((a) => a.startsWith('--pool='));
  const outDirArg = process.argv.find((a) => a.startsWith('--out-dir='));
  const append = process.argv.includes('--append');

  const games = gamesArg ? parseInt(gamesArg.split('=')[1], 10) : 25000;
  const startIdx = startArg ? parseInt(startArg.split('=')[1], 10) : 0;
  const workers = workersArg ? parseInt(workersArg.split('=')[1], 10) : os.cpus().length;
  const rollouts = rolloutsArg ? parseInt(rolloutsArg.split('=')[1], 10) : 24;
  const rootStrikeSamples = rootSamplesArg ? parseInt(rootSamplesArg.split('=')[1], 10) : 12;
  const rootStrikeIterations = rootItersArg ? parseInt(rootItersArg.split('=')[1], 10) : 40;
  const baseSeed = seedArg ? parseInt(seedArg.split('=')[1], 10) : 42000;
  const pool = poolArg ? poolArg.split('=')[1] : 'gauntlet';
  const outDir = outDirArg ? path.resolve(rootDir, outDirArg.split('=')[1]) : undefined;

  const t0 = Date.now();
  console.log(
    `[selfplay-generate] Starting ${games} on-policy champion games (pool=${pool}, rollouts=${rollouts}, rootStrikeSamples=${rootStrikeSamples}, rootStrikeIterations=${rootStrikeIterations}, startIdx=${startIdx}, append=${append}) using ${workers} worker_threads...`,
  );
  const summary = await generateSelfPlayDataset({
    games,
    startIdx,
    append,
    pool,
    rollouts,
    rootStrikeSamples,
    rootStrikeIterations,
    workers,
    baseSeed,
    outDir,
  });
  const dt = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(
    `[selfplay-generate] Completed ${summary.totalGames} games (${summary.rosterSize} fighters) in ${dt}s (${(summary.totalGames / Math.max(0.01, parseFloat(dt))).toFixed(1)} g/s).`,
  );
  console.log(`- Post-Strike tuples:  ${summary.postCount} -> ${path.relative(rootDir, summary.outPostPath)}`);
  console.log(`- Neutral Leaf tuples: ${summary.leafCount} -> ${path.relative(rootDir, summary.outLeafPath)}`);
  console.log(`- Illegal Fallbacks:   ${summary.illegalFallbacks}`);
}
