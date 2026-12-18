#!/usr/bin/env node
/**
 * scripts/train-texel.mjs
 *
 * Milestone 4: Two-Head Non-Circular Texel / Antisymmetric Residual Tiny-MLP Calibrator.
 * Trains both:
 *   1. `phiPost`: Post-Strike Potential head (D=16 -> H=12 + linear skip)
 *   2. `vLeaf`:   Neutral Leaf Evaluator head (D=18 incl. V*_Strike -> H=12 + linear skip)
 *
 * Strictly splits train/validation by `gameId`, benchmarks against the best temperature-scaled
 * analytic baseline on held-out games, compresses to `< 10 KB` JSON, and writes
 * `src/ai/calibration/weights.json`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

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

function loadNdjson(filePath, inputDim) {
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  if (!raw) return [];
  const lines = raw.split('\n');
  const samples = new Array(lines.length);
  for (let i = 0; i < lines.length; i++) {
    const obj = JSON.parse(lines[i]);
    const x = new Float64Array(obj.x);
    if (x.length !== inputDim * 2) {
      throw new Error(`Expected ${inputDim * 2} features in ${filePath}:${i + 1}, got ${x.length}`);
    }
    samples[i] = { g: obj.g, b: obj.b, y: obj.y, x };
  }
  return samples;
}

/**
 * Finds best single-parameter logistic scaling `k` on held-out baseline scores `b`
 * so the analytic baseline comparison is strictly temperature-optimal.
 */
function evaluateBestBaselineLogLoss(valSamples, transformFn = (b) => b) {
  if (!valSamples.length) return { logLoss: 0.6931, acc: 0.5, bestK: 1.0 };
  let bestLoss = Infinity;
  let bestK = 1.0;
  let bestAcc = 0.5;
  const grid = [
    0.04, 0.06, 0.08, 0.1, 0.12, 0.14, 0.16, 0.18, 0.2, 0.25, 0.35, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 2.25, 2.5,
    3.0, 3.5, 4.5,
  ];
  for (const k of grid) {
    let loss = 0;
    let correct = 0;
    let decisive = 0;
    for (let i = 0; i < valSamples.length; i++) {
      const s = valSamples[i];
      const z = k * transformFn(s.b);
      const p = sigmoid(z);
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

/**
 * Trains a Residual Antisymmetric Tiny-MLP over analytic backbone `b` via mini-batch AdamW on Texel log-loss:
 *   z(x1, x2, b) = kAnchor * b
 *                + [wLin . x1 + sum_h wOut[h] tanh(W_h x1 + b_h)]
 *                - [wLin . x2 + sum_h wOut[h] tanh(W_h x2 + b_h)]
 */
export function trainAntisymmetricHead(trainSamples, valSamples, opts = {}) {
  const D = opts.inputDim;
  const H = opts.hiddenDim ?? 12;
  const epochs = opts.epochs ?? 28;
  const batchSize = opts.batchSize ?? 128;
  const baseLr = opts.lr ?? 0.01;
  const weightDecay = opts.weightDecay ?? 3e-3;
  const hiddenDecay = opts.hiddenDecay ?? 6e-4;
  const useAnchor = opts.useAnchor !== false;
  const initAnchorK = useAnchor ? (opts.initAnchorK ?? 0.1) : 0;
  const minAnchorScale = opts.minAnchorScale ?? 0.96;
  const dropoutFeatureIdx = typeof opts.dropoutFeatureIdx === 'number' ? opts.dropoutFeatureIdx : -1;
  const dropoutProb = opts.dropoutProb ?? 0.25;
  const minLin = opts.minLin || null;
  const maxLin = opts.maxLin || null;
  const hiddenInputMask = opts.hiddenInputMask || null;
  const maxHiddenOut = opts.maxHiddenOut ?? 0.18;
  const rng = createPrng(opts.seed ?? 2026);

  let kAnchor = initAnchorK;
  let mAnc = 0;
  let vAnc = 0;

  const wLin = new Float64Array(D);
  const wHidden = new Float64Array(H * D);
  const bHidden = new Float64Array(H);
  const wOut = new Float64Array(H);

  // Small deterministic initialization with active hidden neurons on unmasked physics features
  const hScale = Math.sqrt(1 / D) * 0.45;
  for (let h = 0; h < H; h++) {
    const rb = h * D;
    for (let d = 0; d < D; d++) {
      wHidden[rb + d] = !hiddenInputMask || hiddenInputMask[d] ? (rng() * 2 - 1) * hScale : 0;
    }
    bHidden[h] = (rng() * 2 - 1) * 0.12;
    wOut[h] = (rng() * 2 - 1) * 0.06;
  }

  // Adam state
  const mLin = new Float64Array(D);
  const vLin = new Float64Array(D);
  const mHid = new Float64Array(H * D);
  const vHid = new Float64Array(H * D);
  const mB = new Float64Array(H);
  const vB = new Float64Array(H);
  const mOut = new Float64Array(H);
  const vOut = new Float64Array(H);

  const gLin = new Float64Array(D);
  const gHid = new Float64Array(H * D);
  const gB = new Float64Array(H);
  const gOut = new Float64Array(H);

  const act1 = new Float64Array(H);
  const act2 = new Float64Array(H);
  const xBuf = new Float64Array(D * 2);

  const evalSplit = (samples) => {
    if (!samples.length) return { logLoss: 0.6931, acc: 0.5, stdZ: 1.0 };
    let loss = 0;
    let correct = 0;
    let decisive = 0;
    let sumSq = 0;
    for (let i = 0; i < samples.length; i++) {
      const { x, b, y } = samples[i];
      let s1 = 0;
      let s2 = 0;
      for (let d = 0; d < D; d++) {
        s1 += wLin[d] * x[d];
        s2 += wLin[d] * x[D + d];
      }
      for (let h = 0; h < H; h++) {
        const rb = h * D;
        let z1 = bHidden[h];
        let z2 = bHidden[h];
        for (let d = 0; d < D; d++) {
          z1 += wHidden[rb + d] * x[d];
          z2 += wHidden[rb + d] * x[D + d];
        }
        s1 += wOut[h] * Math.tanh(z1);
        s2 += wOut[h] * Math.tanh(z2);
      }
      const z = (useAnchor ? kAnchor * b : 0) + (s1 - s2);
      sumSq += z * z;
      const p = sigmoid(z);
      loss += binaryCrossEntropy(p, y);
      if (y !== 0.5) {
        decisive++;
        if ((p >= 0.5 && y > 0.5) || (p < 0.5 && y < 0.5)) correct++;
      }
    }
    return {
      logLoss: loss / samples.length,
      acc: decisive > 0 ? correct / decisive : 0.5,
      stdZ: Math.sqrt(sumSq / samples.length),
    };
  };

  let bestValLoss = Infinity;
  let bestSnapshot = null;

  const indices = new Int32Array(trainSamples.length);
  for (let i = 0; i < indices.length; i++) indices[i] = i;

  let adamStep = 0;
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

    const cosineFactor = 0.12 + 0.88 * 0.5 * (1 + Math.cos((Math.PI * ep) / Math.max(1, epochs - 1)));
    const lr = baseLr * cosineFactor;

    for (let start = 0; start < indices.length; start += batchSize) {
      const end = Math.min(indices.length, start + batchSize);
      const count = end - start;
      if (count <= 0) continue;

      let gAnc = 0;
      gLin.fill(0);
      gHid.fill(0);
      gB.fill(0);
      gOut.fill(0);

      for (let bi = start; bi < end; bi++) {
        const s = trainSamples[indices[bi]];
        let x = s.x;
        if (dropoutFeatureIdx >= 0 && rng() < dropoutProb) {
          xBuf.set(s.x);
          xBuf[dropoutFeatureIdx] = 0;
          xBuf[D + dropoutFeatureIdx] = 0;
          x = xBuf;
        }
        let s1 = 0;
        let s2 = 0;
        for (let d = 0; d < D; d++) {
          s1 += wLin[d] * x[d];
          s2 += wLin[d] * x[D + d];
        }
        for (let h = 0; h < H; h++) {
          const rb = h * D;
          let z1 = bHidden[h];
          let z2 = bHidden[h];
          for (let d = 0; d < D; d++) {
            z1 += wHidden[rb + d] * x[d];
            z2 += wHidden[rb + d] * x[D + d];
          }
          const a1 = Math.tanh(z1);
          const a2 = Math.tanh(z2);
          act1[h] = a1;
          act2[h] = a2;
          s1 += wOut[h] * a1;
          s2 += wOut[h] * a2;
        }
        const z = (useAnchor ? kAnchor * s.b : 0) + (s1 - s2);
        const p = sigmoid(z);
        const dz = p - s.y;

        if (useAnchor) gAnc += dz * s.b;
        for (let d = 0; d < D; d++) {
          gLin[d] += dz * (x[d] - x[D + d]);
        }
        for (let h = 0; h < H; h++) {
          const a1 = act1[h];
          const a2 = act2[h];
          gOut[h] += dz * (a1 - a2);
          const dt1 = dz * wOut[h] * (1 - a1 * a1);
          const dt2 = -dz * wOut[h] * (1 - a2 * a2);
          gB[h] += dt1 + dt2;
          const rb = h * D;
          for (let d = 0; d < D; d++) {
            if (!hiddenInputMask || hiddenInputMask[d]) {
              gHid[rb + d] += dt1 * x[d] + dt2 * x[D + d];
            }
          }
        }
      }

      adamStep++;
      const invBatch = 1 / count;
      const bc1 = 1 - Math.pow(beta1, adamStep);
      const bc2 = 1 - Math.pow(beta2, adamStep);

      if (useAnchor) {
        const ga = gAnc * invBatch + 1e-2 * (kAnchor - initAnchorK);
        mAnc = beta1 * mAnc + (1 - beta1) * ga;
        vAnc = beta2 * vAnc + (1 - beta2) * ga * ga;
        kAnchor -= lr * 0.25 * (mAnc / bc1 / (Math.sqrt(vAnc / bc2) + eps));
        if (kAnchor < initAnchorK * minAnchorScale) kAnchor = initAnchorK * minAnchorScale;
      }

      const updateArr = (w, g, m, v, wd) => {
        for (let i = 0; i < w.length; i++) {
          const gi = g[i] * invBatch + wd * w[i];
          m[i] = beta1 * m[i] + (1 - beta1) * gi;
          v[i] = beta2 * v[i] + (1 - beta2) * gi * gi;
          const mHat = m[i] / bc1;
          const vHat = v[i] / bc2;
          w[i] -= lr * (mHat / (Math.sqrt(vHat) + eps));
        }
      };

      updateArr(wLin, gLin, mLin, vLin, weightDecay);
      updateArr(wOut, gOut, mOut, vOut, hiddenDecay);
      updateArr(wHidden, gHid, mHid, vHid, hiddenDecay);
      updateArr(bHidden, gB, mB, vB, 0);

      // Projected causal monotonicity constraints on linear skip & structural hidden mask
      for (let d = 0; d < D; d++) {
        if (minLin && wLin[d] < minLin[d]) wLin[d] = minLin[d];
        if (maxLin && wLin[d] > maxLin[d]) wLin[d] = maxLin[d];
      }
      if (hiddenInputMask) {
        for (let h = 0; h < H; h++) {
          const rb = h * D;
          for (let d = 0; d < D; d++) {
            if (!hiddenInputMask[d]) wHidden[rb + d] = 0;
          }
        }
      }
      for (let h = 0; h < H; h++) {
        if (wOut[h] > maxHiddenOut) wOut[h] = maxHiddenOut;
        if (wOut[h] < -maxHiddenOut) wOut[h] = -maxHiddenOut;
      }
    }

    const valMetrics = evalSplit(valSamples);
    if (valMetrics.logLoss < bestValLoss) {
      bestValLoss = valMetrics.logLoss;
      bestSnapshot = {
        kAnchor,
        wLin: Array.from(wLin),
        wHidden: Array.from(wHidden),
        bHidden: Array.from(bHidden),
        wOut: Array.from(wOut),
        valMetrics,
      };
    }
  }

  const chosen = bestSnapshot || {
    kAnchor,
    wLin: Array.from(wLin),
    wHidden: Array.from(wHidden),
    bHidden: Array.from(bHidden),
    wOut: Array.from(wOut),
    valMetrics: evalSplit(valSamples),
  };

  // Convert logit = kAnchor * b + mlp_diff into target runtime scale:
  //   out = (logitToOutScale * kAnchor) * b + logitToOutScale * mlp_diff
  const logitToOutScale = opts.logitToOutScale ?? 1.0;
  const round4 = (v) => Math.round(v * 10000) / 10000;

  return {
    inputDim: D,
    hiddenDim: H,
    anchorWeight: round4(useAnchor ? logitToOutScale * chosen.kAnchor : 0),
    outputScale: round4(logitToOutScale),
    logisticScale: round4(1 / Math.max(1e-6, logitToOutScale)),
    wLin: chosen.wLin.map(round4),
    wHidden: chosen.wHidden.map(round4),
    bHidden: chosen.bHidden.map(round4),
    wOut: chosen.wOut.map(round4),
    metrics: chosen.valMetrics,
  };
}

export function calibrateFromNdjson(opts = {}) {
  const postPath = opts.postPath || path.join(rootDir, 'dist', 'selfplay-post.ndjson');
  const leafPath = opts.leafPath || path.join(rootDir, 'dist', 'selfplay-leaf.ndjson');
  const outWeightsPath = opts.outWeightsPath || path.join(rootDir, 'src', 'ai', 'calibration', 'weights.json');

  const postAll = loadNdjson(postPath, 16);
  const leafAll = loadNdjson(leafPath, 18);

  const splitByGame = (arr) => {
    const train = [];
    const val = [];
    for (let i = 0; i < arr.length; i++) {
      if (arr[i].g % 7 === 0) val.push(arr[i]);
      else train.push(arr[i]);
    }
    return { train, val: val.length > 0 ? val : train.slice(0, Math.max(1, Math.floor(train.length * 0.15))) };
  };

  const postSplit = splitByGame(postAll);
  const leafSplit = splitByGame(leafAll);

  const postBase = evaluateBestBaselineLogLoss(postSplit.val, (b) => b);
  const leafBase = evaluateBestBaselineLogLoss(leafSplit.val, (b) => b);

  // Structural physics mask for Phi_post (D=16):
  // Nonlinear hidden layer refines life/lethal/deck-cliff/boost interactions without inverting corner/rangeFit
  // or eroding policy-dependent tactical resources (hand, EX, gauge, exceed, initiative).
  const postHiddenMask = [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0];
  const postMinLin = [0, 0, -0.18, -0.22, 0, 0, 0, 0, 0, 0, -0.18, 0, 0, 0, 0, 0];
  const postMaxLin = [0.2, 0.2, 0.0, 0.0, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.0, 0.15, 0.15, 0.18, 0.15, 0.15];

  // Head 1 (Phi_post): Bounded Physics-Residual Tiny-MLP anchored on Phi_0 (preserving exact HP scale)
  const postOutScale = Math.max(6.5, Math.min(10.0, 1 / Math.max(0.05, postBase.bestK)));
  const trainedPost = trainAntisymmetricHead(postSplit.train, postSplit.val, {
    inputDim: 16,
    hiddenDim: opts.hiddenDim ?? 12,
    epochs: opts.epochs ?? 28,
    useAnchor: true,
    initAnchorK: postBase.bestK,
    minAnchorScale: 0.98,
    logitToOutScale: postOutScale,
    weightDecay: 0.008,
    hiddenDecay: 0.0025,
    maxHiddenOut: 0.045,
    hiddenInputMask: postHiddenMask,
    minLin: postMinLin,
    maxLin: postMaxLin,
    seed: 202601,
  });

  // Structural physics + Layer 2 Equilibrium mask for V_leaf (D=18):
  // Nonlinear hidden layer fuses life/lethal/cliff/rangeFit/boost + Layer 2 V*_Strike (idx 16),
  // while policy-dependent tactical resources stay anchored to H_neutral without 1-ply dilution.
  const leafHiddenMask = [1, 1, 1, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  const leafMinLin = [0, 0, -0.18, -0.22, 0, -0.22, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.02, -0.2];
  const leafMaxLin = [0.2, 0.2, 0.0, 0.0, 0.15, 0.0, 0.15, 0.15, 0.2, 0.15, 0.15, 0.18, 0.15, 0.15, 0.15, 0.15, 0.45, 0.0];

  // Head 2 (V_leaf): Bounded Physics-Residual + V*_Strike Equilibrium Tiny-MLP anchored on H_neutral_raw (/16)
  // logitToOutScale = 0.5 => tanh(0.5 * logit) = 2*P(Win | s) - 1 on exact Bayes win-advantage scale!
  const trainedLeaf = trainAntisymmetricHead(leafSplit.train, leafSplit.val, {
    inputDim: 18,
    hiddenDim: opts.hiddenDim ?? 12,
    epochs: opts.epochs ?? 28,
    useAnchor: true,
    initAnchorK: leafBase.bestK,
    minAnchorScale: 0.98,
    logitToOutScale: 0.5,
    weightDecay: 0.008,
    hiddenDecay: 0.0025,
    maxHiddenOut: 0.06,
    hiddenInputMask: leafHiddenMask,
    minLin: leafMinLin,
    maxLin: leafMaxLin,
    dropoutFeatureIdx: 16,
    dropoutProb: 0.2,
    seed: 202602,
  });

  const maxGameId = Math.max(
    postAll.reduce((m, s) => Math.max(m, s.g), 0),
    leafAll.reduce((m, s) => Math.max(m, s.g), 0),
  );

  const artifact = {
    version: 1,
    trainedAt: new Date().toISOString(),
    selfPlayGames: maxGameId + 1,
    postStrikeSamples: postAll.length,
    neutralLeafSamples: leafAll.length,
    validationMetrics: {
      postStrikeLogLoss: Math.round(trainedPost.metrics.logLoss * 10000) / 10000,
      postStrikeBaselineLogLoss: Math.round(postBase.logLoss * 10000) / 10000,
      neutralLeafLogLoss: Math.round(trainedLeaf.metrics.logLoss * 10000) / 10000,
      neutralLeafBaselineLogLoss: Math.round(leafBase.logLoss * 10000) / 10000,
    },
    phiPost: {
      inputDim: trainedPost.inputDim,
      hiddenDim: trainedPost.hiddenDim,
      anchorWeight: trainedPost.anchorWeight,
      outputScale: trainedPost.outputScale,
      logisticScale: trainedPost.logisticScale,
      wLin: trainedPost.wLin,
      wHidden: trainedPost.wHidden,
      bHidden: trainedPost.bHidden,
      wOut: trainedPost.wOut,
    },
    vLeaf: {
      inputDim: trainedLeaf.inputDim,
      hiddenDim: trainedLeaf.hiddenDim,
      anchorWeight: trainedLeaf.anchorWeight,
      outputScale: trainedLeaf.outputScale,
      logisticScale: trainedLeaf.logisticScale,
      wLin: trainedLeaf.wLin,
      wHidden: trainedLeaf.wHidden,
      bHidden: trainedLeaf.bHidden,
      wOut: trainedLeaf.wOut,
    },
  };

  const compactJson = JSON.stringify(artifact) + '\n';
  const bytes = Buffer.byteLength(compactJson, 'utf8');
  if (bytes >= 10240) {
    throw new Error(`Calibrated weights JSON exceeded 10 KB budget (${bytes} bytes >= 10240)`);
  }

  fs.mkdirSync(path.dirname(outWeightsPath), { recursive: true });
  fs.writeFileSync(outWeightsPath, compactJson, 'utf8');

  return {
    bytes,
    artifact,
    postBase,
    leafBase,
    postVal: trainedPost.metrics,
    leafVal: trainedLeaf.metrics,
    outWeightsPath,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const inDirArg = process.argv.find((a) => a.startsWith('--in-dir='));
  const outArg = process.argv.find((a) => a.startsWith('--out='));
  const opts = {};
  if (inDirArg) {
    const dir = path.resolve(rootDir, inDirArg.split('=')[1]);
    opts.postPath = path.join(dir, 'selfplay-post.ndjson');
    opts.leafPath = path.join(dir, 'selfplay-leaf.ndjson');
  }
  if (outArg) {
    opts.outWeightsPath = path.resolve(rootDir, outArg.split('=')[1]);
  }
  const t0 = Date.now();
  const res = calibrateFromNdjson(opts);
  const dt = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(`[train-texel] Calibrated two-head Tiny-MLP in ${dt}s -> ${path.relative(rootDir, res.outWeightsPath)} (${res.bytes} bytes < 10 KB).`);
  console.log(
    `- Phi_post (16->12, N=${res.artifact.postStrikeSamples}): valLogLoss=${res.postVal.logLoss.toFixed(4)} (acc ${(res.postVal.acc * 100).toFixed(1)}%) vs best baseline ${res.postBase.logLoss.toFixed(4)} (acc ${(res.postBase.acc * 100).toFixed(1)}%)`,
  );
  console.log(
    `- V_leaf   (18->12, N=${res.artifact.neutralLeafSamples}): valLogLoss=${res.leafVal.logLoss.toFixed(4)} (acc ${(res.leafVal.acc * 100).toFixed(1)}%) vs best baseline ${res.leafBase.logLoss.toFixed(4)} (acc ${(res.leafBase.acc * 100).toFixed(1)}%)`,
  );
}
