#!/usr/bin/env node
/**
 * scripts/train-texel.mjs
 *
 * ADR-0027: Direct Scalar Texel Calibrator over the single live evaluator backbones.
 * Tunes:
 *   1. `phiPost`: 17 named scalar component weights of `evaluateSinglePlayerPotential`
 *   2. `vLeaf`:   18 named scalar component weights of `evaluateSinglePlayerNeutralEquity`
 *                 (including `vStrikeStar` fusion weight and calibrated logistic temperature)
 *
 * Uses prior-centered L2 regularization (`lambda * (w - w0)^2`) and sign-preserving bounds
 * so Exceed's damage-to-Gauge / losing-side-resource confounders cannot invert causal signs.
 * Writes `< 2 KB` human-readable `schema: 'scalar-v2'` JSON.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

export const POST_STRIKE_COMPONENT_NAMES = Object.freeze([
  'life',
  'logSurv',
  'handUtil',
  'handQuality',
  'deckLen',
  'gauge',
  'livePairs',
  'exceedReadiness',
  'liveUltraBonus',
  'deckDanger',
  'center',
  'corner',
  'rangeFit',
  'advantage',
  'boostSum',
  'exceededState',
  'kitAndHazards',
]);

export const POST_STRIKE_PRIORS = Object.freeze([
  1.0, 4.5, 1.0, 0.24, 0.3, 0.55, 0.45, 0.85, 1.0, 2.5, 0.6, 0.9, 0.8, 1.4, 1.0, 2.2, 1.0,
]);

export const POST_STRIKE_BOUNDS = Object.freeze([
  { min: 0.25, max: 3.0 },
  { min: 0.0, max: 12.0 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 1.5 },
  { min: 0.2, max: 1.2 },
  { min: 0.0, max: 2.5 },
  { min: 0.0, max: 2.0 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 8.0 },
  { min: 0.0, max: 2.5 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 4.5 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 6.0 },
  { min: 0.0, max: 3.0 },
]);

export const NEUTRAL_LEAF_COMPONENT_NAMES = Object.freeze([
  'life',
  'logSurv',
  'lethalThreat',
  'handVal',
  'deckFatigue',
  'deckClock',
  'exPairs',
  'center',
  'corner',
  'rangeFit',
  'posExtras',
  'initiative',
  'boostTerm',
  'gaugeRaw',
  'gaugeReadinessAndUltra',
  'exceedTerm',
  'kitActionsAndTokens',
  'vStrikeStar',
]);

export const NEUTRAL_LEAF_PRIORS = Object.freeze([
  1.0, 4.5, 1.0, 1.0, 14.0, 0.22, 1.0, 0.65, 1.0, 0.9, 1.0, 1.0, 1.0, 0.55, 1.0, 1.0, 1.0, 0.0,
]);

export const NEUTRAL_LEAF_BOUNDS = Object.freeze([
  { min: 0.25, max: 3.0 },
  { min: 0.0, max: 12.0 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 40.0 },
  { min: 0.0, max: 1.5 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 2.5 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 2.5 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 3.0 },
  { min: 0.0, max: 12.0 },
]);

function createPrng(seed = 1337) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function sigmoid(z) {
  if (z >= 35) return 1 - 1e-15;
  if (z <= -35) return 1e-15;
  return 1 / (1 + Math.exp(-z));
}

function binaryCrossEntropy(p, y) {
  const pc = Math.max(1e-7, Math.min(1 - 1e-7, p));
  return -(y * Math.log(pc) + (1 - y) * Math.log(1 - pc));
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function round4(v) {
  return Math.round(v * 10000) / 10000;
}

function loadNdjson(filePath, inputDim) {
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  if (!raw) return [];
  const lines = raw.split('\n');
  const samples = new Array(lines.length);
  for (let i = 0; i < lines.length; i++) {
    const obj = JSON.parse(lines[i]);
    const x = new Float64Array(obj.x);
    if (x.length !== inputDim * 2) {
      throw new Error(`Expected ${inputDim * 2} components in ${filePath}:${i + 1}, got ${x.length}`);
    }
    samples[i] = { g: obj.g, b: obj.b, y: obj.y, x };
  }
  return samples;
}

/**
 * Finds best single-parameter logistic scaling `k` on held-out baseline scores `b`
 * so the analytic baseline comparison is strictly temperature-optimal.
 */
function evaluateBestBaselineLogLoss(valSamples) {
  if (!valSamples.length) return { logLoss: 0.6931, acc: 0.5, bestK: 1.0 };
  let bestLoss = Infinity;
  let bestK = 1.0;
  let bestAcc = 0.5;
  const grid = [
    0.04, 0.06, 0.08, 0.1, 0.12, 0.14, 0.16, 0.18, 0.2, 0.25, 0.35, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 2.25, 2.5,
    3.0, 3.5, 4.5, 6.0,
  ];
  for (const k of grid) {
    let loss = 0;
    let correct = 0;
    let decisive = 0;
    for (let i = 0; i < valSamples.length; i++) {
      const s = valSamples[i];
      const p = sigmoid(k * s.b);
      loss += binaryCrossEntropy(p, s.y);
      if (s.y !== 0.5) {
        decisive++;
        if ((p >= 0.5 && s.y > 0.5) || (p < 0.5 && s.y < 0.5)) correct++;
      }
    }
    const meanLoss = loss / valSamples.length;
    if (meanLoss < bestLoss) {
      bestLoss = meanLoss;
      bestK = k;
      bestAcc = decisive > 0 ? correct / decisive : 0.5;
    }
  }
  return { logLoss: bestLoss, acc: bestAcc, bestK };
}

function evalScalarSplit(samples, w, k, D, scaleDiv) {
  if (!samples.length) return { logLoss: 0.6931, acc: 0.5 };
  let loss = 0;
  let correct = 0;
  let decisive = 0;
  for (let i = 0; i < samples.length; i++) {
    const { x, y } = samples[i];
    let diff = 0;
    for (let d = 0; d < D; d++) {
      diff += w[d] * (x[d] - x[D + d]);
    }
    const p = sigmoid((k * diff) / scaleDiv);
    loss += binaryCrossEntropy(p, y);
    if (y !== 0.5) {
      decisive++;
      if ((p >= 0.5 && y > 0.5) || (p < 0.5 && y < 0.5)) correct++;
    }
  }
  return {
    logLoss: loss / samples.length,
    acc: decisive > 0 ? correct / decisive : 0.5,
  };
}

/**
 * Trains named scalar weights directly via mini-batch Adam on regularized Texel log-loss:
 *   z = k * (dot(w, x1) - dot(w, x2)) / scaleDiv
 *   loss = BCE(sigmoid(z), y) + 0.5 * lambda * sum((w[d] - prior[d])^2)
 * with sign-preserving projection onto `bounds[d]`.
 */
export function trainScalarHead(trainSamples, valSamples, opts = {}) {
  const names = opts.names;
  const priors = opts.priors;
  const bounds = opts.bounds;
  const D = names.length;
  const scaleDiv = opts.scaleDiv ?? 1.0;
  const epochs = opts.epochs ?? 60;
  const batchSize = Math.min(opts.batchSize ?? 128, Math.max(1, trainSamples.length));
  const baseLr = opts.lr ?? 0.02;
  const priorLambda = opts.priorLambda ?? 0.02;
  const dropoutFeatureIdx = typeof opts.dropoutFeatureIdx === 'number' ? opts.dropoutFeatureIdx : -1;
  const dropoutProb = opts.dropoutProb ?? 0.25;
  const minK = opts.minK ?? 0.02;
  const maxK = opts.maxK ?? 8.0;
  const storeLogisticAsHalfK = !!opts.storeLogisticAsHalfK;
  const rng = createPrng(opts.seed ?? 2026);

  const w = Float64Array.from(priors);
  let k = clamp(opts.initK ?? 1.0, minK, maxK);

  const mW = new Float64Array(D);
  const vW = new Float64Array(D);
  const gW = new Float64Array(D);
  let mK = 0;
  let vK = 0;

  let bestValLoss = Infinity;
  let bestSnapshot = null;

  const indices = new Int32Array(trainSamples.length);
  for (let i = 0; i < indices.length; i++) indices[i] = i;

  let step = 0;
  const beta1 = 0.9;
  const beta2 = 0.999;
  const eps = 1e-8;

  for (let ep = 0; ep < epochs; ep++) {
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = indices[i];
      indices[i] = indices[j];
      indices[j] = tmp;
    }

    const cosineFactor = 0.1 + 0.9 * 0.5 * (1 + Math.cos((Math.PI * ep) / Math.max(1, epochs - 1)));
    const lr = baseLr * cosineFactor;

    for (let start = 0; start < indices.length; start += batchSize) {
      const end = Math.min(indices.length, start + batchSize);
      const count = end - start;
      if (count <= 0) continue;

      gW.fill(0);
      let gK = 0;

      for (let bi = start; bi < end; bi++) {
        const s = trainSamples[indices[bi]];
        const dropFeat = dropoutFeatureIdx >= 0 && rng() < dropoutProb;
        let diff = 0;
        for (let d = 0; d < D; d++) {
          if (dropFeat && d === dropoutFeatureIdx) continue;
          diff += w[d] * (s.x[d] - s.x[D + d]);
        }
        const scaledDiff = diff / scaleDiv;
        const p = sigmoid(k * scaledDiff);
        const dz = p - s.y;
        const dzOverScale = (dz * k) / scaleDiv;

        gK += dz * scaledDiff;
        for (let d = 0; d < D; d++) {
          if (dropFeat && d === dropoutFeatureIdx) continue;
          gW[d] += dzOverScale * (s.x[d] - s.x[D + d]);
        }
      }

      step++;
      const invBatch = 1 / count;
      const bc1 = 1 - Math.pow(beta1, step);
      const bc2 = 1 - Math.pow(beta2, step);

      for (let d = 0; d < D; d++) {
        const gi = gW[d] * invBatch + priorLambda * (w[d] - priors[d]);
        mW[d] = beta1 * mW[d] + (1 - beta1) * gi;
        vW[d] = beta2 * vW[d] + (1 - beta2) * gi * gi;
        const mHat = mW[d] / bc1;
        const vHat = vW[d] / bc2;
        const b = bounds[d];
        w[d] = clamp(w[d] - lr * (mHat / (Math.sqrt(vHat) + eps)), b.min, b.max);
      }

      const gkNorm = gK * invBatch;
      mK = beta1 * mK + (1 - beta1) * gkNorm;
      vK = beta2 * vK + (1 - beta2) * gkNorm * gkNorm;
      k = clamp(k - lr * 0.5 * (mK / bc1 / (Math.sqrt(vK / bc2) + eps)), minK, maxK);
    }

    const valMetrics = evalScalarSplit(valSamples, w, k, D, scaleDiv);
    if (valMetrics.logLoss < bestValLoss) {
      bestValLoss = valMetrics.logLoss;
      bestSnapshot = {
        w: Array.from(w),
        k,
        valMetrics,
      };
    }
  }

  const chosen = bestSnapshot || {
    w: Array.from(w),
    k,
    valMetrics: evalScalarSplit(valSamples, w, k, D, scaleDiv),
  };

  return {
    schema: 'scalar-v2',
    names: [...names],
    weights: chosen.w.map(round4),
    priors: [...priors],
    logisticScale: round4(storeLogisticAsHalfK ? 0.5 * chosen.k : 1.0),
    fitLogitK: round4(chosen.k),
    trained: true,
    metrics: chosen.valMetrics,
  };
}

function formatWeightTable(title, head) {
  const lines = [`  [${title}] (fitLogitK=${head.fitLogitK}, storedLogisticScale=${head.logisticScale})`];
  for (let i = 0; i < head.names.length; i++) {
    const name = head.names[i].padEnd(23);
    const p = head.priors[i];
    const w = head.weights[i];
    const delta = w - p;
    const sign = delta >= 0 ? '+' : '';
    lines.push(`    ${name} ${p.toFixed(4).padStart(7)} -> ${w.toFixed(4).padStart(7)} (${sign}${delta.toFixed(4)})`);
  }
  return lines.join('\n');
}

export function calibrateFromNdjson(opts = {}) {
  const postPath = opts.postPath || path.join(rootDir, 'dist', 'selfplay-post.ndjson');
  const leafPath = opts.leafPath || path.join(rootDir, 'dist', 'selfplay-leaf.ndjson');
  const outWeightsPath = opts.outWeightsPath || path.join(rootDir, 'src', 'ai', 'calibration', 'weights.json');

  const postAll = loadNdjson(postPath, POST_STRIKE_COMPONENT_NAMES.length);
  const leafAll = loadNdjson(leafPath, NEUTRAL_LEAF_COMPONENT_NAMES.length);

  const splitByGame = (arr) => {
    const train = [];
    const val = [];
    for (let i = 0; i < arr.length; i++) {
      if (arr[i].g % 7 === 0) val.push(arr[i]);
      else train.push(arr[i]);
    }
    return {
      train,
      val: val.length > 0 ? val : train.slice(0, Math.max(1, Math.floor(train.length * 0.25))),
    };
  };

  const postSplit = splitByGame(postAll);
  const leafSplit = splitByGame(leafAll);

  const postBase = evaluateBestBaselineLogLoss(postSplit.val);
  const leafBase = evaluateBestBaselineLogLoss(leafSplit.val);

  // Phi_post stays strictly in HP units (`logisticScale = 1.0`) so Layer 2 CFR+ remains calibrated to terminalBase.
  const trainedPost = trainScalarHead(postSplit.train, postSplit.val, {
    names: POST_STRIKE_COMPONENT_NAMES,
    priors: POST_STRIKE_PRIORS,
    bounds: POST_STRIKE_BOUNDS,
    scaleDiv: 1.0,
    initK: postBase.bestK,
    minK: 0.02,
    maxK: 2.0,
    priorLambda: opts.priorLambda ?? 0.025,
    epochs: opts.epochs ?? 60,
    lr: opts.lr ?? 0.02,
    storeLogisticAsHalfK: false,
    seed: 202601,
  });

  // V_leaf maps to exact Bayes win-advantage: tanh(0.5 * logit) = 2 * P(Win | s) - 1.
  const trainedLeaf = trainScalarHead(leafSplit.train, leafSplit.val, {
    names: NEUTRAL_LEAF_COMPONENT_NAMES,
    priors: NEUTRAL_LEAF_PRIORS,
    bounds: NEUTRAL_LEAF_BOUNDS,
    scaleDiv: 16.0,
    initK: leafBase.bestK,
    minK: 0.2,
    maxK: 8.0,
    priorLambda: opts.priorLambda ?? 0.025,
    dropoutFeatureIdx: 17, // vStrikeStar dropout so uncached deep leaves stay well-calibrated
    dropoutProb: 0.25,
    epochs: opts.epochs ?? 60,
    lr: opts.lr ?? 0.02,
    storeLogisticAsHalfK: true,
    seed: 202602,
  });

  let oodValidationMetrics;
  if (opts.oodDir && fs.existsSync(path.join(opts.oodDir, 'selfplay-post.ndjson'))) {
    const oodPost = loadNdjson(path.join(opts.oodDir, 'selfplay-post.ndjson'), POST_STRIKE_COMPONENT_NAMES.length);
    const oodLeaf = fs.existsSync(path.join(opts.oodDir, 'selfplay-leaf.ndjson'))
      ? loadNdjson(path.join(opts.oodDir, 'selfplay-leaf.ndjson'), NEUTRAL_LEAF_COMPONENT_NAMES.length)
      : [];
    const oodPostBase = evaluateBestBaselineLogLoss(oodPost);
    const oodLeafBase = evaluateBestBaselineLogLoss(oodLeaf);
    const oodPostEval = evalScalarSplit(oodPost, trainedPost.weights, trainedPost.fitLogitK, POST_STRIKE_COMPONENT_NAMES.length, 1.0);
    const oodLeafEval = evalScalarSplit(oodLeaf, trainedLeaf.weights, trainedLeaf.fitLogitK, NEUTRAL_LEAF_COMPONENT_NAMES.length, 16.0);
    oodValidationMetrics = {
      postStrikeLogLoss: round4(oodPostEval.logLoss),
      postStrikeBaselineLogLoss: round4(oodPostBase.logLoss),
      neutralLeafLogLoss: round4(oodLeafEval.logLoss),
      neutralLeafBaselineLogLoss: round4(oodLeafBase.logLoss),
      postStrikeSamples: oodPost.length,
      neutralLeafSamples: oodLeaf.length,
    };
  }

  const maxGameId = Math.max(
    postAll.reduce((m, s) => Math.max(m, s.g), 0),
    leafAll.reduce((m, s) => Math.max(m, s.g), 0),
  );

  const artifact = {
    version: 2,
    trainedAt: new Date().toISOString(),
    selfPlayGames: maxGameId + 1,
    postStrikeSamples: postAll.length,
    neutralLeafSamples: leafAll.length,
    validationMetrics: {
      postStrikeLogLoss: round4(trainedPost.metrics.logLoss),
      postStrikeBaselineLogLoss: round4(postBase.logLoss),
      neutralLeafLogLoss: round4(trainedLeaf.metrics.logLoss),
      neutralLeafBaselineLogLoss: round4(leafBase.logLoss),
    },
    ...(oodValidationMetrics ? { oodValidationMetrics } : {}),
    phiPost: {
      schema: trainedPost.schema,
      names: trainedPost.names,
      weights: trainedPost.weights,
      priors: trainedPost.priors,
      logisticScale: trainedPost.logisticScale,
      trained: true,
    },
    vLeaf: {
      schema: trainedLeaf.schema,
      names: trainedLeaf.names,
      weights: trainedLeaf.weights,
      priors: trainedLeaf.priors,
      logisticScale: trainedLeaf.logisticScale,
      trained: true,
    },
  };

  const compactJson = JSON.stringify(artifact) + '\n';
  const bytes = Buffer.byteLength(compactJson, 'utf8');
  if (bytes >= 10240) {
    throw new Error(`Calibrated weights JSON exceeded 10 KB budget (${bytes} bytes >= 10240)`);
  }

  if (!opts.dryRun) {
    fs.mkdirSync(path.dirname(outWeightsPath), { recursive: true });
    fs.writeFileSync(outWeightsPath, compactJson, 'utf8');
  }

  return {
    bytes,
    artifact,
    postBase,
    leafBase,
    postVal: trainedPost.metrics,
    leafVal: trainedLeaf.metrics,
    trainedPost,
    trainedLeaf,
    oodValidationMetrics,
    outWeightsPath,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const dataDirArg = process.argv.find((a) => a.startsWith('--data-dir=') || a.startsWith('--in-dir='));
  const oodDirArg = process.argv.find((a) => a.startsWith('--ood-dir='));
  const outArg = process.argv.find((a) => a.startsWith('--out='));
  const epochsArg = process.argv.find((a) => a.startsWith('--epochs='));
  const dryRun = process.argv.includes('--dry-run');

  const opts = { dryRun };
  if (dataDirArg) {
    const dir = path.resolve(rootDir, dataDirArg.split('=')[1]);
    opts.postPath = path.join(dir, 'selfplay-post.ndjson');
    opts.leafPath = path.join(dir, 'selfplay-leaf.ndjson');
  }
  if (oodDirArg) {
    opts.oodDir = path.resolve(rootDir, oodDirArg.split('=')[1]);
  }
  if (outArg) {
    opts.outWeightsPath = path.resolve(rootDir, outArg.split('=')[1]);
  }
  if (epochsArg) {
    opts.epochs = parseInt(epochsArg.split('=')[1], 10);
  }

  const t0 = Date.now();
  const res = calibrateFromNdjson(opts);
  const dt = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(
    `[train-texel] Direct scalar calibration finished in ${dt}s (${dryRun ? 'dry-run' : path.relative(rootDir, res.outWeightsPath)}, ${res.bytes} bytes < 10 KB).`,
  );
  console.log(
    `- Phi_post (17 scalars, N=${res.artifact.postStrikeSamples}): valLogLoss=${res.postVal.logLoss.toFixed(4)} (acc ${(res.postVal.acc * 100).toFixed(1)}%) vs best baseline ${res.postBase.logLoss.toFixed(4)} (acc ${(res.postBase.acc * 100).toFixed(1)}%)`,
  );
  console.log(
    `- V_leaf   (18 scalars, N=${res.artifact.neutralLeafSamples}): valLogLoss=${res.leafVal.logLoss.toFixed(4)} (acc ${(res.leafVal.acc * 100).toFixed(1)}%) vs best baseline ${res.leafBase.logLoss.toFixed(4)} (acc ${(res.leafBase.acc * 100).toFixed(1)}%)`,
  );
  if (res.oodValidationMetrics) {
    const o = res.oodValidationMetrics;
    console.log(
      `- OOD Val  (Phi N=${o.postStrikeSamples}, Leaf N=${o.neutralLeafSamples}): Phi=${o.postStrikeLogLoss.toFixed(4)} vs ${o.postStrikeBaselineLogLoss.toFixed(4)} | Leaf=${o.neutralLeafLogLoss.toFixed(4)} vs ${o.neutralLeafBaselineLogLoss.toFixed(4)}`,
    );
  }
  console.log(formatWeightTable('phiPost', res.trainedPost));
  console.log(formatWeightTable('vLeaf', res.trainedLeaf));
}
