/**
 * Exceed Fighting System — Layer 2: Zero-Sum Game-Theory Kernels (Milestone 2)
 *
 * Pure zero-dependency TypeScript mathematical kernels:
 *   1. Lethal-Scale Payoff Normalization (prevents +/-10,000 terminal blow-up)
 *   2. Iterated Strict Row Dominance Pruning (type-safe: preserves opponent columns)
 *   3. Formulation A: Sampled-Type Harsanyi Bayesian CFR+ (real-time < 5ms)
 *   4. Formulation B: Availability-Capped Water-Filling Polymatroid CFR+ (IS-MCTS < 0.2ms)
 *   5. Core Matrix Zero-Sum CFR+ with Restricted Nash Response RNR(lambda) (parity with native/src/lib.rs)
 *   6. Availability-Normalized IS-PUCT (`selectPuct`)
 */

import type { MixedStrategyResult, PuctEdge } from './types.ts';

const TERMINAL_THRESHOLD = 5_000;
const EPS = 1e-12;

function normalizeArray(values: Float64Array | readonly number[]): number[] {
  const n = values.length;
  if (n === 0) return [];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = values[i];
    if (v > 0) sum += v;
  }
  const out = new Array<number>(n);
  if (sum <= EPS) {
    const u = 1 / n;
    for (let i = 0; i < n; i++) out[i] = u;
  } else {
    const inv = 1 / sum;
    for (let i = 0; i < n; i++) out[i] = values[i] > 0 ? values[i] * inv : 0;
  }
  return out;
}

function fillRegretStrategy(regret: Float64Array, out: Float64Array): void {
  const n = regret.length;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = regret[i] > 0 ? regret[i] : 0;
    out[i] = v;
    sum += v;
  }
  if (sum <= EPS) {
    const u = 1 / n;
    out.fill(u);
  } else {
    const inv = 1 / sum;
    for (let i = 0; i < n; i++) out[i] *= inv;
  }
}

/**
 * Compresses +/-10,000 terminal payoffs smoothly into a solver-scaled band +/-M_term
 * where M_term = max(50, 5 * maxNonTerminalAbs). Retains strict dominance over all
 * non-terminal trades while keeping regret magnitudes well-conditioned for fast CFR+.
 */
export function normalizePayoffMatrixForSolver(
  payoffs: readonly (readonly number[])[],
): { scaled: number[][]; scale: number; hasTerminals: boolean } {
  const rows = payoffs.length;
  const cols = rows > 0 ? payoffs[0].length : 0;
  let maxNonTerm = 0;
  let hasTerminals = false;
  for (let r = 0; r < rows; r++) {
    const row = payoffs[r];
    for (let c = 0; c < cols; c++) {
      const a = Math.abs(row[c]);
      if (a >= TERMINAL_THRESHOLD) {
        hasTerminals = true;
      } else if (a > maxNonTerm) {
        maxNonTerm = a;
      }
    }
  }
  const mTerm = Math.max(50.0, 5.0 * maxNonTerm);
  const scaled: number[][] = new Array(rows);
  let maxScaledAbs = 0;
  for (let r = 0; r < rows; r++) {
    const src = payoffs[r];
    const dst = new Array<number>(cols);
    for (let c = 0; c < cols; c++) {
      let v = src[c];
      if (Math.abs(v) >= TERMINAL_THRESHOLD) {
        const sign = v >= 0 ? 1 : -1;
        // Preserve life tiebreak slope within terminal band without blowing up regret scale
        const excess = Math.min(300, Math.max(0, Math.abs(v) - 10_000));
        v = sign * (mTerm + excess * 0.01);
      }
      dst[c] = v;
      const av = Math.abs(v);
      if (av > maxScaledAbs) maxScaledAbs = av;
    }
    scaled[r] = dst;
  }
  return { scaled, scale: Math.max(1.0, maxScaledAbs), hasTerminals };
}

/**
 * Eliminates strictly dominated AI rows: row i is removed if there exists row i'
 * with U[i'][j] > U[i][j] + eta for ALL opponent columns j.
 * Never removes opponent columns globally (preserves Harsanyi type-safety!).
 */
export function pruneStrictlyDominatedRows(
  payoffs: readonly (readonly number[])[],
  eta = 1e-6,
): { keptRowIndices: number[]; reducedPayoffs: number[][]; prunedCount: number } {
  const rows = payoffs.length;
  const cols = rows > 0 ? payoffs[0].length : 0;
  if (rows <= 1 || cols === 0) {
    return {
      keptRowIndices: Array.from({ length: rows }, (_, i) => i),
      reducedPayoffs: payoffs.map((r) => [...r]),
      prunedCount: 0,
    };
  }

  const alive = new Uint8Array(rows);
  alive.fill(1);
  let aliveCount = rows;

  for (let i = 0; i < rows; i++) {
    if (!alive[i]) continue;
    const rowI = payoffs[i];
    for (let k = 0; k < rows; k++) {
      if (k === i || !alive[k]) continue;
      const rowK = payoffs[k];
      let strictlyBetter = true;
      for (let j = 0; j < cols; j++) {
        if (rowK[j] <= rowI[j] + eta) {
          strictlyBetter = false;
          break;
        }
      }
      if (strictlyBetter) {
        alive[i] = 0;
        aliveCount--;
        break;
      }
    }
  }

  // Safety guard: never prune all rows
  if (aliveCount === 0) {
    alive[0] = 1;
  }

  const keptRowIndices: number[] = [];
  const reducedPayoffs: number[][] = [];
  for (let i = 0; i < rows; i++) {
    if (alive[i]) {
      keptRowIndices.push(i);
      reducedPayoffs.push([...payoffs[i]]);
    }
  }
  return {
    keptRowIndices,
    reducedPayoffs,
    prunedCount: rows - keptRowIndices.length,
  };
}

/**
 * Noise-prunes residual CFR+ probabilities below `epsilon` and renormalizes.
 * Safety guard: if all entries fall below `epsilon`, retains argmax with prob 1.0.
 */
export function pruneAndNormalizeStrategy(
  probs: readonly number[],
  epsilon = 0.01,
): number[] {
  const n = probs.length;
  if (n === 0) return [];
  const out = new Array<number>(n);
  let sum = 0;
  let maxIdx = 0;
  let maxVal = -Infinity;
  for (let i = 0; i < n; i++) {
    const p = probs[i];
    if (p > maxVal) {
      maxVal = p;
      maxIdx = i;
    }
    if (p >= epsilon) {
      out[i] = p;
      sum += p;
    } else {
      out[i] = 0;
    }
  }
  if (sum <= EPS) {
    out.fill(0);
    out[maxIdx] = 1;
    return out;
  }
  const inv = 1 / sum;
  for (let i = 0; i < n; i++) out[i] *= inv;
  return out;
}

/**
 * Core Rectangular Zero-Sum Matrix CFR+ with Restricted Nash Response RNR(lambda).
 * Direct TypeScript port & refinement of `native/src/lib.rs::solve_zero_sum_cfr_rnr`.
 */
export function solveZeroSumCfrRnr(
  payoffs: readonly (readonly number[])[],
  iterations = 400,
  oppPrior: readonly number[] | null = null,
  exploitLambda = 0.0,
): MixedStrategyResult {
  const rows = payoffs.length;
  const cols = rows > 0 ? payoffs[0].length : 0;
  if (rows === 0 || cols === 0) {
    throw new Error('Payoff matrix must be rectangular and non-empty');
  }
  for (let r = 0; r < rows; r++) {
    if (payoffs[r].length !== cols) {
      throw new Error('Payoff matrix must be rectangular');
    }
  }

  const { scaled } = normalizePayoffMatrixForSolver(payoffs);
  const lambda = Math.max(0, Math.min(0.35, exploitLambda));
  const normPrior = oppPrior && oppPrior.length === cols ? normalizeArray(oppPrior) : null;

  const rowRegret = new Float64Array(rows);
  const colRegret = new Float64Array(cols);
  const rowAvg = new Float64Array(rows);
  const colAvg = new Float64Array(cols);
  const rowStrat = new Float64Array(rows);
  const colStrat = new Float64Array(cols);
  const rowVals = new Float64Array(rows);
  const colVals = new Float64Array(cols);

  const iters = Math.max(1, iterations | 0);
  const delay = Math.floor(0.1 * iters);
  const tauPrior = lambda * 8.0;

  const fillOppRnrStrategy = (step: number) => {
    if (lambda > 0 && normPrior) {
      const invStep = 1 / step;
      let tot = 0;
      for (let c = 0; c < cols; c++) {
        const v = (colRegret[c] > 0 ? colRegret[c] : 0) * invStep + tauPrior * normPrior[c];
        colStrat[c] = v;
        tot += v;
      }
      if (tot > EPS) {
        const invTot = 1 / tot;
        const oneMinusL = 1 - lambda;
        for (let c = 0; c < cols; c++) {
          colStrat[c] = oneMinusL * (colStrat[c] * invTot) + lambda * normPrior[c];
        }
      } else {
        for (let c = 0; c < cols; c++) colStrat[c] = normPrior[c];
      }
    } else {
      fillRegretStrategy(colRegret, colStrat);
    }
  };

  for (let t = 1; t <= iters; t++) {
    fillRegretStrategy(rowRegret, rowStrat);

    // Alternating CFR+: compute opponent utilities under current AI mix, update opponent regrets
    colVals.fill(0);
    for (let r = 0; r < rows; r++) {
      const pRow = scaled[r];
      const rp = rowStrat[r];
      for (let c = 0; c < cols; c++) {
        colVals[c] += rp * pRow[c];
      }
    }

    // Current opponent mix (with optional RNR prior blend)
    fillOppRnrStrategy(t);

    let curVal = 0;
    for (let c = 0; c < cols; c++) curVal += colStrat[c] * colVals[c];

    for (let c = 0; c < cols; c++) {
      // Opponent minimizes AI payoff -> opponent utility is -colVals[c]
      const reg = colRegret[c] + (curVal - colVals[c]);
      colRegret[c] = reg > 0 ? reg : 0;
    }

    // Recompute updated opponent strategy for alternating AI regret update
    fillOppRnrStrategy(t);

    rowVals.fill(0);
    let newVal = 0;
    for (let r = 0; r < rows; r++) {
      const pRow = scaled[r];
      let rv = 0;
      for (let c = 0; c < cols; c++) {
        rv += colStrat[c] * pRow[c];
      }
      rowVals[r] = rv;
      newVal += rowStrat[r] * rv;
    }

    for (let r = 0; r < rows; r++) {
      const reg = rowRegret[r] + (rowVals[r] - newVal);
      rowRegret[r] = reg > 0 ? reg : 0;
    }

    const w = t > delay ? t - delay : 0;
    if (w > 0) {
      for (let r = 0; r < rows; r++) rowAvg[r] += w * rowStrat[r];
      for (let c = 0; c < cols; c++) colAvg[c] += w * colStrat[c];
    }
  }

  const probabilities = normalizeArray(rowAvg);
  const opponentProbabilities = normalizeArray(colAvg);

  // Evaluate true unscaled game value & exploitability
  let worst = Infinity;
  for (let c = 0; c < cols; c++) {
    let ev = 0;
    for (let r = 0; r < rows; r++) ev += probabilities[r] * payoffs[r][c];
    if (ev < worst) worst = ev;
  }
  let bestResp = -Infinity;
  for (let r = 0; r < rows; r++) {
    let ev = 0;
    for (let c = 0; c < cols; c++) ev += opponentProbabilities[c] * payoffs[r][c];
    if (ev > bestResp) bestResp = ev;
  }
  // When RNR lambda > 0, opponent plays blended strategy; value against blended opponent is also tracked
  const value = lambda > 0 && normPrior
    ? probabilities.reduce((acc, p, r) => {
        let ev = 0;
        for (let c = 0; c < cols; c++) ev += opponentProbabilities[c] * payoffs[r][c];
        return acc + p * ev;
      }, 0)
    : worst;

  return {
    probabilities,
    opponentProbabilities,
    value,
    exploitability: Math.max(0, bestResp - worst),
    iterations: iters,
  };
}

export interface HarsanyiTypeSpec {
  /** Indices into shared opponent column space [0..M-1] that are legal in this sampled hand type. */
  readonly legalColIndices: readonly number[];
  /** Optional per-type Wild Swing column payoff override for each AI row (length N). */
  readonly wildSwingPayoffs?: readonly number[] | null;
  /** Column index of Wild Swing in shared opponent space (or -1 if none). */
  readonly wildSwingColIndex?: number;
}

export interface HarsanyiSolveOptions {
  readonly maxIterations?: number;
  readonly exploitabilityTol?: number;
  readonly exploitLambda?: number;
  readonly oppPrior?: readonly number[] | null;
  readonly pruneEpsilon?: number;
}

/**
 * Formulation A: Sampled-Type Harsanyi Bayesian CFR+ (Real-Time Mode).
 *
 * Solves:
 *   max_{sigma in Delta^N} min_{tau_k in Delta(A_k)} (1/K) sum_k sigma^T U^(k) tau_k
 * over K independent exact Layer 1 hand determinizations sharing payoff matrix U.
 */
export function solveHarsanyiCfrPlus(
  payoffs: readonly (readonly number[])[],
  types: readonly HarsanyiTypeSpec[],
  opts: HarsanyiSolveOptions = {},
): MixedStrategyResult {
  const rows = payoffs.length;
  const cols = rows > 0 ? payoffs[0].length : 0;
  const K = types.length;
  if (rows === 0 || cols === 0 || K === 0) {
    throw new Error('Harsanyi CFR+ requires non-empty payoff matrix and at least one type');
  }

  const { scaled, scale } = normalizePayoffMatrixForSolver(payoffs);
  const maxIters = Math.max(1, opts.maxIterations ?? 250);
  const tol = opts.exploitabilityTol ?? 1e-3;
  const lambda = Math.max(0, Math.min(0.35, opts.exploitLambda ?? 0));
  const rawPrior = opts.oppPrior && opts.oppPrior.length === cols ? opts.oppPrior : null;
  const delay = Math.floor(0.1 * maxIters);

  // Pre-build per-type compact payoff views & type-projected empirical priors
  const typePayoffs: Float64Array[][] = new Array(K);
  const typeRegrets: Float64Array[] = new Array(K);
  const typeStrats: Float64Array[] = new Array(K);
  const typeAvgs: Float64Array[] = new Array(K);
  const typePriors: (Float64Array | null)[] = new Array(K);

  // Normalize per-type wild-swing overrides using the same terminal scale
  const mTerm = Math.max(50.0, scale);
  const normVal = (v: number): number => {
    if (Math.abs(v) >= TERMINAL_THRESHOLD) {
      const sign = v >= 0 ? 1 : -1;
      const excess = Math.min(300, Math.max(0, Math.abs(v) - 10_000));
      return sign * (mTerm + excess * 0.01);
    }
    return v;
  };

  for (let k = 0; k < K; k++) {
    const spec = types[k];
    const legals = spec.legalColIndices;
    const mk = legals.length;
    const mat: Float64Array[] = new Array(rows);
    const wsCol = spec.wildSwingColIndex ?? -1;
    const wsOverride = spec.wildSwingPayoffs ?? null;

    for (let r = 0; r < rows; r++) {
      const arr = new Float64Array(mk);
      const srcRow = scaled[r];
      for (let j = 0; j < mk; j++) {
        const colIdx = legals[j];
        if (wsOverride && colIdx === wsCol) {
          arr[j] = normVal(wsOverride[r]);
        } else {
          arr[j] = srcRow[colIdx];
        }
      }
      mat[r] = arr;
    }
    typePayoffs[k] = mat;
    typeRegrets[k] = new Float64Array(mk);
    typeStrats[k] = new Float64Array(mk);
    typeAvgs[k] = new Float64Array(mk);

    if (lambda > 0 && rawPrior) {
      const pArr = new Float64Array(mk);
      let pSum = 0;
      for (let j = 0; j < mk; j++) {
        const pv = Math.max(0, rawPrior[legals[j]] || 0);
        pArr[j] = pv;
        pSum += pv;
      }
      if (pSum > EPS) {
        const inv = 1 / pSum;
        for (let j = 0; j < mk; j++) pArr[j] *= inv;
      } else {
        pArr.fill(1 / mk);
      }
      typePriors[k] = pArr;
    } else {
      typePriors[k] = null;
    }
  }

  const rowRegret = new Float64Array(rows);
  const rowStrat = new Float64Array(rows);
  const rowAvg = new Float64Array(rows);
  const aggRowVals = new Float64Array(rows);
  const invK = 1 / K;
  let itersRun = 0;
  let lastGapScaled = Infinity;

  for (let t = 1; t <= maxIters; t++) {
    itersRun = t;
    fillRegretStrategy(rowRegret, rowStrat);
    aggRowVals.fill(0);

    const w = t > delay ? t - delay : 0;

    // Alternating update across all K opponent hand types
    for (let k = 0; k < K; k++) {
      const mat = typePayoffs[k];
      const qReg = typeRegrets[k];
      const tau = typeStrats[k];
      const mk = tau.length;
      const priorK = typePriors[k];

      // Current opponent strategy for type k
      fillRegretStrategy(qReg, tau);
      if (lambda > 0 && priorK) {
        const oneMinusL = 1 - lambda;
        for (let j = 0; j < mk; j++) tau[j] = oneMinusL * tau[j] + lambda * priorK[j];
      }

      // Compute E[U(sigma, j)] for each legal column j in type k
      const colEv = new Float64Array(mk);
      for (let r = 0; r < rows; r++) {
        const rp = rowStrat[r];
        if (rp <= 0) continue;
        const mRow = mat[r];
        for (let j = 0; j < mk; j++) {
          colEv[j] += rp * mRow[j];
        }
      }
      let curTypeVal = 0;
      for (let j = 0; j < mk; j++) curTypeVal += tau[j] * colEv[j];

      // Opponent minimizes -> regret for j is (curTypeVal - colEv[j])
      for (let j = 0; j < mk; j++) {
        const nextReg = qReg[j] + (curTypeVal - colEv[j]);
        qReg[j] = nextReg > 0 ? nextReg : 0;
      }

      // Recompute updated opponent mix immediately (alternating CFR+)
      fillRegretStrategy(qReg, tau);
      if (lambda > 0 && priorK) {
        const oneMinusL = 1 - lambda;
        for (let j = 0; j < mk; j++) tau[j] = oneMinusL * tau[j] + lambda * priorK[j];
      }

      if (w > 0) {
        const avgK = typeAvgs[k];
        for (let j = 0; j < mk; j++) avgK[j] += w * tau[j];
      }

      // Accumulate AI action payoffs against updated opponent type k
      for (let r = 0; r < rows; r++) {
        const mRow = mat[r];
        let rv = 0;
        for (let j = 0; j < mk; j++) rv += mRow[j] * tau[j];
        aggRowVals[r] += rv * invK;
      }
    }

    let curAiVal = 0;
    for (let r = 0; r < rows; r++) curAiVal += rowStrat[r] * aggRowVals[r];

    for (let r = 0; r < rows; r++) {
      const nextReg = rowRegret[r] + (aggRowVals[r] - curAiVal);
      rowRegret[r] = nextReg > 0 ? nextReg : 0;
    }

    if (w > 0) {
      for (let r = 0; r < rows; r++) rowAvg[r] += w * rowStrat[r];
    }

    // Check duality gap every 25 iterations after delay for early stopping
    if (t >= Math.max(delay + 25, 40) && t % 25 === 0) {
      const barSigma = normalizeArray(rowAvg);
      let aiBr = -Infinity;
      const aiActionEv = new Float64Array(rows);
      let oppBrSum = 0;

      for (let k = 0; k < K; k++) {
        const mat = typePayoffs[k];
        const barTauK = normalizeArray(typeAvgs[k]);
        const mk = barTauK.length;
        let minCol = Infinity;
        for (let j = 0; j < mk; j++) {
          let ev = 0;
          for (let r = 0; r < rows; r++) ev += barSigma[r] * mat[r][j];
          if (ev < minCol) minCol = ev;
        }
        oppBrSum += minCol * invK;

        for (let r = 0; r < rows; r++) {
          const mRow = mat[r];
          let rv = 0;
          for (let j = 0; j < mk; j++) rv += mRow[j] * barTauK[j];
          aiActionEv[r] += rv * invK;
        }
      }
      for (let r = 0; r < rows; r++) {
        if (aiActionEv[r] > aiBr) aiBr = aiActionEv[r];
      }
      lastGapScaled = Math.max(0, aiBr - oppBrSum);
      if (lastGapScaled <= tol * scale) {
        break;
      }
    }
  }

  const rawProbs = normalizeArray(rowAvg);
  const probabilities =
    opts.pruneEpsilon != null && opts.pruneEpsilon > 0
      ? pruneAndNormalizeStrategy(rawProbs, opts.pruneEpsilon)
      : rawProbs;

  // Aggregate marginal opponent strategy across all K types onto global [0..cols-1]
  const oppAgg = new Float64Array(cols);
  for (let k = 0; k < K; k++) {
    const legals = types[k].legalColIndices;
    const barTauK = normalizeArray(typeAvgs[k]);
    for (let j = 0; j < legals.length; j++) {
      oppAgg[legals[j]] += barTauK[j] * invK;
    }
  }
  const opponentProbabilities = normalizeArray(oppAgg);

  // Compute true unscaled Harsanyi equilibrium value & exploitability
  let oppBrUnscaled = 0;
  const aiEvUnscaled = new Float64Array(rows);
  for (let k = 0; k < K; k++) {
    const spec = types[k];
    const legals = spec.legalColIndices;
    const wsCol = spec.wildSwingColIndex ?? -1;
    const wsOverride = spec.wildSwingPayoffs ?? null;
    const barTauK = normalizeArray(typeAvgs[k]);

    let minCol = Infinity;
    for (let j = 0; j < legals.length; j++) {
      const colIdx = legals[j];
      let ev = 0;
      for (let r = 0; r < rows; r++) {
        const u = wsOverride && colIdx === wsCol ? wsOverride[r] : payoffs[r][colIdx];
        ev += probabilities[r] * u;
      }
      if (ev < minCol) minCol = ev;
    }
    oppBrUnscaled += minCol * invK;

    for (let r = 0; r < rows; r++) {
      let rv = 0;
      for (let j = 0; j < legals.length; j++) {
        const colIdx = legals[j];
        const u = wsOverride && colIdx === wsCol ? wsOverride[r] : payoffs[r][colIdx];
        rv += barTauK[j] * u;
      }
      aiEvUnscaled[r] += rv * invK;
    }
  }

  let aiBrUnscaled = -Infinity;
  let expectedVal = 0;
  for (let r = 0; r < rows; r++) {
    if (aiEvUnscaled[r] > aiBrUnscaled) aiBrUnscaled = aiEvUnscaled[r];
    expectedVal += probabilities[r] * aiEvUnscaled[r];
  }

  return {
    probabilities,
    opponentProbabilities,
    value: lambda > 0 ? expectedVal : oppBrUnscaled,
    exploitability: Math.max(0, aiBrUnscaled - oppBrUnscaled),
    iterations: itersRun,
  };
}

/**
 * Exact O(M log M) Polymatroid Water-Filling minimizer over:
 *   Q(w, W) = { q >= 0 : sum q_j = 1, 0 <= q_j <= w_j, sum_{j in f} q_j <= W_f }
 * Returns exact global argmin_{q in Q} e^T q and its objective value.
 */
export function waterFillMinimize(
  colExpectedPayoffs: Float64Array | readonly number[],
  colCaps: readonly number[],
  familyIds?: readonly number[],
  familyCaps?: readonly number[],
): { q: Float64Array; value: number } {
  const cols = colExpectedPayoffs.length;
  const order = new Array<number>(cols);
  for (let j = 0; j < cols; j++) order[j] = j;
  order.sort((a, b) => colExpectedPayoffs[a] - colExpectedPayoffs[b]);

  const q = new Float64Array(cols);
  const famRem = familyCaps ? Float64Array.from(familyCaps) : null;
  let rem = 1.0;
  let value = 0.0;

  for (let idx = 0; idx < cols && rem > EPS; idx++) {
    const j = order[idx];
    let cap = Math.max(0, Math.min(1, colCaps[j] ?? 1));
    if (famRem && familyIds) {
      const f = familyIds[j];
      if (f >= 0 && f < famRem.length) {
        if (famRem[f] < cap) cap = famRem[f];
      }
    }
    const take = cap < rem ? cap : rem;
    if (take <= 0) continue;
    q[j] = take;
    rem -= take;
    value += take * colExpectedPayoffs[j];
    if (famRem && familyIds) {
      const f = familyIds[j];
      if (f >= 0 && f < famRem.length) famRem[f] -= take;
    }
  }

  // Fallback normalization if total caps summed < 1 due to numerical rounding
  if (rem > 1e-6 && cols > 0) {
    const fallbackIdx = order[cols - 1];
    q[fallbackIdx] += rem;
    value += rem * colExpectedPayoffs[fallbackIdx];
  }

  return { q, value };
}

export interface WaterFillSolveOptions {
  /** Per-column upper caps w_j in [0, 1] (single -> P(>=1), EX -> P(>=2), WS -> 1.0). */
  readonly colCaps: readonly number[];
  /** Optional card-family index per column so single + EX + Crit share family cap P(>=1). */
  readonly familyIds?: readonly number[];
  /** Optional family upper caps W_f indexed by familyId. */
  readonly familyCaps?: readonly number[];
  readonly maxIterations?: number;
  readonly exploitLambda?: number;
  readonly oppPrior?: readonly number[] | null;
  readonly pruneEpsilon?: number;
}

/**
 * Formulation B: Availability-Capped Water-Filling Polymatroid CFR+ (IS-MCTS Rollout Mode).
 *
 * Solves:
 *   max_{sigma in Delta^N} min_{q in Q(w, W)} sigma^T U q
 * in < 0.2 ms using Regret-Matching+ on AI rows against exact O(M log M) polymatroid
 * water-filling best responses.
 */
export function solveWaterFillCfrPlus(
  payoffs: readonly (readonly number[])[],
  opts: WaterFillSolveOptions,
): MixedStrategyResult {
  const rows = payoffs.length;
  const cols = rows > 0 ? payoffs[0].length : 0;
  if (rows === 0 || cols === 0) {
    throw new Error('Water-Fill CFR+ requires non-empty payoff matrix');
  }

  const { scaled } = normalizePayoffMatrixForSolver(payoffs);
  const maxIters = Math.max(1, opts.maxIterations ?? 50);
  const lambda = Math.max(0, Math.min(0.35, opts.exploitLambda ?? 0));
  const delay = Math.floor(0.1 * maxIters);

  // Project optional empirical prior onto feasible polymatroid Q(w, W)
  let projectedPrior: Float64Array | null = null;
  if (lambda > 0 && opts.oppPrior && opts.oppPrior.length === cols) {
    // Prefer higher prior entries via negative-prior water-filling
    const negPrior = new Float64Array(cols);
    for (let c = 0; c < cols; c++) negPrior[c] = -(opts.oppPrior[c] || 0);
    projectedPrior = waterFillMinimize(negPrior, opts.colCaps, opts.familyIds, opts.familyCaps).q;
  }

  const rowRegret = new Float64Array(rows);
  const rowStrat = new Float64Array(rows);
  const rowAvg = new Float64Array(rows);
  const colAvg = new Float64Array(cols);
  const colEv = new Float64Array(cols);
  const rowVals = new Float64Array(rows);

  for (let t = 1; t <= maxIters; t++) {
    fillRegretStrategy(rowRegret, rowStrat);

    colEv.fill(0);
    for (let r = 0; r < rows; r++) {
      const rp = rowStrat[r];
      if (rp <= 0) continue;
      const pRow = scaled[r];
      for (let c = 0; c < cols; c++) colEv[c] += rp * pRow[c];
    }

    const { q } = waterFillMinimize(colEv, opts.colCaps, opts.familyIds, opts.familyCaps);
    if (lambda > 0 && projectedPrior) {
      const oneMinusL = 1 - lambda;
      for (let c = 0; c < cols; c++) {
        q[c] = oneMinusL * q[c] + lambda * projectedPrior[c];
      }
    }

    let curVal = 0;
    for (let r = 0; r < rows; r++) {
      const pRow = scaled[r];
      let rv = 0;
      for (let c = 0; c < cols; c++) rv += pRow[c] * q[c];
      rowVals[r] = rv;
      curVal += rowStrat[r] * rv;
    }

    for (let r = 0; r < rows; r++) {
      const nextReg = rowRegret[r] + (rowVals[r] - curVal);
      rowRegret[r] = nextReg > 0 ? nextReg : 0;
    }

    const w = t > delay ? t - delay : 0;
    if (w > 0) {
      for (let r = 0; r < rows; r++) rowAvg[r] += w * rowStrat[r];
      for (let c = 0; c < cols; c++) colAvg[c] += w * q[c];
    }
  }

  const rawProbs = normalizeArray(rowAvg);
  const probabilities =
    opts.pruneEpsilon != null && opts.pruneEpsilon > 0
      ? pruneAndNormalizeStrategy(rawProbs, opts.pruneEpsilon)
      : rawProbs;
  const opponentProbabilities = normalizeArray(colAvg);

  // Evaluate true unscaled saddle-point value & exploitability over Q(w, W)
  const unscaledColEv = new Float64Array(cols);
  for (let r = 0; r < rows; r++) {
    const rp = probabilities[r];
    if (rp <= 0) continue;
    const pRow = payoffs[r];
    for (let c = 0; c < cols; c++) unscaledColEv[c] += rp * pRow[c];
  }
  const worstAgainstQ = waterFillMinimize(unscaledColEv, opts.colCaps, opts.familyIds, opts.familyCaps).value;

  let aiBestResp = -Infinity;
  let expectedVal = 0;
  for (let r = 0; r < rows; r++) {
    const pRow = payoffs[r];
    let rv = 0;
    for (let c = 0; c < cols; c++) rv += pRow[c] * opponentProbabilities[c];
    if (rv > aiBestResp) aiBestResp = rv;
    expectedVal += probabilities[r] * rv;
  }

  return {
    probabilities,
    opponentProbabilities,
    value: lambda > 0 ? expectedVal : worstAgainstQ,
    exploitability: Math.max(0, aiBestResp - worstAgainstQ),
    iterations: maxIters,
  };
}

/**
 * Availability-normalized IS-PUCT edge selection (ported from `native/src/lib.rs::select_puct`).
 * Prevents an action from being under-explored merely because some determinizations did not make it legal.
 */
export function selectPuct(
  edges: readonly PuctEdge[],
  exploration = 1.4,
  fpu = 0.0,
): number | null {
  let bestIdx: number | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (e.availability <= 0) continue;
    const q = e.visits === 0 ? fpu : e.valueSum / e.visits;
    const score = q + exploration * e.prior * (Math.sqrt(e.availability) / (1 + e.visits));
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}
