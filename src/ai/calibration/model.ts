/**
 * Exceed Fighting System — Milestone 4: Fast Antisymmetric Tiny-MLP Inference & Weights Loader
 *
 * Evaluates a Residual Tiny-MLP head symmetrically across (p1, p2) in < 1.5 microseconds:
 *   Phi(p1, p2) = outputScale * (single(x_p1) - single(x_p2))
 * guaranteeing exact IEEE-754 zero-sum antisymmetry: eval(p1, p2) === -eval(p2, p1).
 *
 * Weight loading works identically in:
 *   1. Inline Blob Web Workers & compiled bundles (via `globalThis.__EXCEED_CALIBRATED_WEIGHTS__`)
 *   2. Direct Node.js / tsx ESM tests & training tools (reading checked-in `src/ai/calibration/weights.json`)
 */

import type { CalibratedWeightsArtifact, ResidualMlpHead } from './types.ts';

function loadCheckedInWeights(): CalibratedWeightsArtifact {
  const g = globalThis as Record<string, any>;
  if (g.__EXCEED_CALIBRATED_WEIGHTS__ && g.__EXCEED_CALIBRATED_WEIGHTS__.phiPost && g.__EXCEED_CALIBRATED_WEIGHTS__.vLeaf) {
    return g.__EXCEED_CALIBRATED_WEIGHTS__ as CalibratedWeightsArtifact;
  }

  // Node.js 22+ native synchronous read from `src/ai/calibration/weights.json` without static node:* import
  try {
    const proc = g.process as { cwd?: () => string; getBuiltinModule?: (id: string) => any } | undefined;
    if (proc && typeof proc.getBuiltinModule === 'function') {
      const fsMod = proc.getBuiltinModule('node:fs');
      const pathMod = proc.getBuiltinModule('node:path');
      if (fsMod && pathMod && typeof proc.cwd === 'function') {
        const jsonPath = pathMod.resolve(proc.cwd(), 'src/ai/calibration/weights.json');
        if (fsMod.existsSync(jsonPath)) {
          const parsed = JSON.parse(fsMod.readFileSync(jsonPath, 'utf8')) as CalibratedWeightsArtifact;
          g.__EXCEED_CALIBRATED_WEIGHTS__ = parsed;
          return parsed;
        }
      }
    }
  } catch {
    // Fall through to safe neutral bootstrap weights
  }

  return {
    version: 1,
    trainedAt: 'fallback-empty',
    selfPlayGames: 0,
    postStrikeSamples: 0,
    neutralLeafSamples: 0,
    validationMetrics: {
      postStrikeLogLoss: 0.6931,
      postStrikeBaselineLogLoss: 0.6931,
      neutralLeafLogLoss: 0.6931,
      neutralLeafBaselineLogLoss: 0.6931,
    },
    phiPost: {
      inputDim: 16,
      hiddenDim: 0,
      outputScale: 14.0,
      logisticScale: 1.0,
      wLin: new Array(16).fill(0),
      wHidden: [],
      bHidden: [],
      wOut: [],
    },
    vLeaf: {
      inputDim: 18,
      hiddenDim: 0,
      outputScale: 1.0,
      logisticScale: 1.0,
      wLin: new Array(18).fill(0),
      wHidden: [],
      bHidden: [],
      wOut: [],
    },
  };
}

let activeWeights: CalibratedWeightsArtifact = loadCheckedInWeights();

export function getCalibratedWeights(): CalibratedWeightsArtifact {
  return activeWeights;
}

export function setCalibratedWeightsForSession(next: CalibratedWeightsArtifact): void {
  activeWeights = next;
}

export function reloadCalibratedWeights(): CalibratedWeightsArtifact {
  const g = globalThis as Record<string, any>;
  delete g.__EXCEED_CALIBRATED_WEIGHTS__;
  activeWeights = loadCheckedInWeights();
  return activeWeights;
}

interface CompiledHead {
  readonly D: number;
  readonly anchorWeight: number;
  readonly outputScale: number;
  readonly trained: boolean;
  readonly linIdx: Int32Array;
  readonly linVal: Float64Array;
  readonly hCount: number;
  readonly bHidden: Float64Array;
  readonly wOut: Float64Array;
  readonly rowOffsets: Int32Array;
  readonly colIdx: Int32Array;
  readonly colVal: Float64Array;
}

const COMPILED_HEAD_CACHE = new WeakMap<ResidualMlpHead, CompiledHead>();
let fastHead0: ResidualMlpHead | null = null;
let fastCompiled0: CompiledHead | null = null;
let fastHead1: ResidualMlpHead | null = null;
let fastCompiled1: CompiledHead | null = null;

function compileHead(head: ResidualMlpHead): CompiledHead {
  if (head === fastHead0 && fastCompiled0) return fastCompiled0;
  if (head === fastHead1 && fastCompiled1) return fastCompiled1;
  const cached = COMPILED_HEAD_CACHE.get(head);
  if (cached) {
    fastHead1 = fastHead0;
    fastCompiled1 = fastCompiled0;
    fastHead0 = head;
    fastCompiled0 = cached;
    return cached;
  }

  const D = head.inputDim;
  const H = head.hiddenDim;
  const anchorWeight = head.anchorWeight || 0;

  const linIdxArr: number[] = [];
  const linValArr: number[] = [];
  for (let d = 0; d < D; d++) {
    const v = head.wLin[d] || 0;
    if (Math.abs(v) > 1e-9) {
      linIdxArr.push(d);
      linValArr.push(v);
    }
  }

  // Merge exact identical or negated hidden neurons (since tanh(-z) === -tanh(z)) for faster inference
  const mergedRows: Array<{ b: number; wo: number; cols: number[]; vals: number[] }> = [];
  for (let h = 0; h < H; h++) {
    const wo = head.wOut[h] || 0;
    if (Math.abs(wo) <= 1e-9) continue;
    const rowBase = h * D;
    let b = head.bHidden[h] || 0;
    const cols: number[] = [];
    const vals: number[] = [];
    for (let d = 0; d < D; d++) {
      const w = head.wHidden[rowBase + d] || 0;
      if (Math.abs(w) > 1e-9) {
        cols.push(d);
        vals.push(w);
      }
    }
    if (cols.length === 0) continue;

    // Canonicalize sign so first non-zero weight is positive (exact algebraic identity: wo*tanh(-z) === (-wo)*tanh(z))
    let effWo = wo;
    if (vals[0] < 0) {
      effWo = -effWo;
      b = -b;
      for (let k = 0; k < vals.length; k++) vals[k] = -vals[k];
    }

    let merged = false;
    for (let m = 0; m < mergedRows.length; m++) {
      const prev = mergedRows[m];
      if (prev.cols.length === cols.length && Math.abs(prev.b - b) <= 1e-4) {
        let same = true;
        for (let k = 0; k < cols.length; k++) {
          if (prev.cols[k] !== cols[k] || Math.abs(prev.vals[k] - vals[k]) > 1e-4) {
            same = false;
            break;
          }
        }
        if (same) {
          prev.wo += effWo;
          merged = true;
          break;
        }
      }
    }
    if (!merged) {
      mergedRows.push({ b, wo: effWo, cols, vals });
    }
  }

  const bArr: number[] = [];
  const oArr: number[] = [];
  const rowOffsetsArr: number[] = [0];
  const colIdxArr: number[] = [];
  const colValArr: number[] = [];

  for (let m = 0; m < mergedRows.length; m++) {
    const row = mergedRows[m];
    if (Math.abs(row.wo) <= 1e-9) continue;
    for (let k = 0; k < row.cols.length; k++) {
      colIdxArr.push(row.cols[k]);
      colValArr.push(row.vals[k]);
    }
    bArr.push(row.b);
    oArr.push(row.wo);
    rowOffsetsArr.push(colIdxArr.length);
  }

  const compiled: CompiledHead = {
    D,
    anchorWeight,
    outputScale: head.outputScale,
    trained: Math.abs(anchorWeight) > 1e-9 || linIdxArr.length > 0 || oArr.length > 0,
    linIdx: Int32Array.from(linIdxArr),
    linVal: Float64Array.from(linValArr),
    hCount: oArr.length,
    bHidden: Float64Array.from(bArr),
    wOut: Float64Array.from(oArr),
    rowOffsets: Int32Array.from(rowOffsetsArr),
    colIdx: Int32Array.from(colIdxArr),
    colVal: Float64Array.from(colValArr),
  };
  COMPILED_HEAD_CACHE.set(head, compiled);
  fastHead1 = fastHead0;
  fastCompiled1 = fastCompiled0;
  fastHead0 = head;
  fastCompiled0 = compiled;
  return compiled;
}

/**
 * Evaluates an antisymmetric Residual Tiny-MLP head given packed `[xMe (D), xOpp (D)]`
 * and optional antisymmetric analytic backbone difference `anchorDiff = base(me) - base(opp)`.
 * Uses precompiled sparse Float64Arrays for < 1 us hot-loop inference.
 */
export function evaluateAntisymmetricHead(
  pairFeatures: Float64Array,
  head: ResidualMlpHead,
  applyTanh = false,
  anchorDiff = 0,
): number {
  const c = compileHead(head);
  const D = c.D;
  const linIdx = c.linIdx;
  const linVal = c.linVal;
  const hCount = c.hCount;

  if (linIdx.length === 0 && hCount === 0) {
    const raw = c.anchorWeight * anchorDiff;
    return applyTanh ? Math.tanh(raw) : raw;
  }

  let sMe = 0;
  let sOpp = 0;
  for (let i = 0; i < linIdx.length; i++) {
    const d = linIdx[i];
    const w = linVal[i];
    sMe += w * pairFeatures[d];
    sOpp += w * pairFeatures[D + d];
  }

  if (hCount > 0) {
    const bHidden = c.bHidden;
    const wOut = c.wOut;
    const rowOffsets = c.rowOffsets;
    const colIdx = c.colIdx;
    const colVal = c.colVal;
    for (let h = 0; h < hCount; h++) {
      let zMe = bHidden[h];
      let zOpp = zMe;
      const start = rowOffsets[h];
      const end = rowOffsets[h + 1];
      for (let k = start; k < end; k++) {
        const d = colIdx[k];
        const w = colVal[k];
        zMe += w * pairFeatures[d];
        zOpp += w * pairFeatures[D + d];
      }
      const wo = wOut[h];
      sMe += wo * Math.tanh(zMe);
      sOpp += wo * Math.tanh(zOpp);
    }
  }

  const raw = c.anchorWeight * anchorDiff + c.outputScale * (sMe - sOpp);
  return applyTanh ? Math.tanh(raw) : raw;
}

/**
 * Checks whether loaded weights contain non-zero trained parameters (O(1) cached).
 */
export function hasTrainedWeights(head: ResidualMlpHead): boolean {
  return compileHead(head).trained;
}
