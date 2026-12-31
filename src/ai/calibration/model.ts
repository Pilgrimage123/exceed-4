/**
 * Exceed Fighting System — Direct Scalar Texel Calibration Model & Loader (ADR-0027)
 *
 * Evaluates named scalar component vectors directly from the single live analytic
 * evaluators in `< 1 us`:
 *   Phi(p1, p2) = (logisticScale * (dot(w, x_p1) - dot(w, x_p2))) / scaleDivisor
 * guaranteeing exact IEEE-754 zero-sum antisymmetry: eval(p1, p2) === -eval(p2, p1).
 *
 * Weight loading works identically in:
 *   1. Inline Blob Web Workers & compiled bundles (via `globalThis.__EXCEED_CALIBRATED_WEIGHTS__`)
 *   2. Direct Node.js / tsx ESM tests & training tools (reading checked-in `src/ai/calibration/weights.json`)
 */

import type { CalibratedWeightsArtifact, ScalarTexelHead, ScalarWeightBound } from './types.ts';

export const POST_STRIKE_FEATURE_DIM = 17;
export const NEUTRAL_LEAF_FEATURE_DIM = 18;

export const POST_STRIKE_COMPONENT_NAMES: readonly string[] = Object.freeze([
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

export const POST_STRIKE_PRIORS: readonly number[] = Object.freeze([
  1.0,  // life
  4.5,  // logSurv
  1.0,  // handUtil
  0.24, // handQuality
  0.3,  // deckLen
  0.55, // gauge
  0.45, // livePairs
  0.85, // exceedReadiness
  1.0,  // liveUltraBonus
  2.5,  // deckDanger (component is <= 0)
  0.6,  // center
  0.9,  // corner (component is signed by prefersEdge)
  0.8,  // rangeFit
  1.4,  // advantage
  1.0,  // boostSum
  2.2,  // exceededState (component carries exceedSign * odScale)
  1.0,  // kitAndHazards
]);

export const POST_STRIKE_BOUNDS: readonly ScalarWeightBound[] = Object.freeze([
  { min: 0.25, max: 3.0 },  // life
  { min: 0.0, max: 12.0 },  // logSurv
  { min: 0.0, max: 3.0 },   // handUtil
  { min: 0.0, max: 1.5 },   // handQuality
  { min: 0.2, max: 1.2 },   // deckLen
  { min: 0.0, max: 2.5 },   // gauge
  { min: 0.0, max: 2.0 },   // livePairs
  { min: 0.0, max: 3.0 },   // exceedReadiness
  { min: 0.0, max: 3.0 },   // liveUltraBonus
  { min: 0.0, max: 8.0 },   // deckDanger
  { min: 0.0, max: 2.5 },   // center
  { min: 0.0, max: 3.0 },   // corner
  { min: 0.0, max: 3.0 },   // rangeFit
  { min: 0.0, max: 4.5 },   // advantage
  { min: 0.0, max: 3.0 },   // boostSum
  { min: 0.0, max: 6.0 },   // exceededState
  { min: 0.0, max: 3.0 },   // kitAndHazards
]);

export const NEUTRAL_LEAF_COMPONENT_NAMES: readonly string[] = Object.freeze([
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

export const NEUTRAL_LEAF_PRIORS: readonly number[] = Object.freeze([
  1.0,  // life
  4.5,  // logSurv
  1.0,  // lethalThreat (component is <= 0)
  1.0,  // handVal
  14.0, // deckFatigue (component is <= 0)
  0.22, // deckClock
  1.0,  // exPairs
  0.65, // center
  1.0,  // corner
  0.9,  // rangeFit
  1.0,  // posExtras
  1.0,  // initiative
  1.0,  // boostTerm
  0.55, // gaugeRaw
  1.0,  // gaugeReadinessAndUltra
  1.0,  // exceedTerm
  1.0,  // kitActionsAndTokens
  0.0,  // vStrikeStar
]);

export const NEUTRAL_LEAF_BOUNDS: readonly ScalarWeightBound[] = Object.freeze([
  { min: 0.25, max: 3.0 },  // life
  { min: 0.0, max: 12.0 },  // logSurv
  { min: 0.0, max: 3.0 },   // lethalThreat
  { min: 0.0, max: 3.0 },   // handVal
  { min: 0.0, max: 40.0 },  // deckFatigue
  { min: 0.0, max: 1.5 },   // deckClock
  { min: 0.0, max: 3.0 },   // exPairs
  { min: 0.0, max: 2.5 },   // center
  { min: 0.0, max: 3.0 },   // corner
  { min: 0.0, max: 3.0 },   // rangeFit
  { min: 0.0, max: 3.0 },   // posExtras
  { min: 0.0, max: 3.0 },   // initiative
  { min: 0.0, max: 3.0 },   // boostTerm
  { min: 0.0, max: 2.5 },   // gaugeRaw
  { min: 0.0, max: 3.0 },   // gaugeReadinessAndUltra
  { min: 0.0, max: 3.0 },   // exceedTerm
  { min: 0.0, max: 3.0 },   // kitActionsAndTokens
  { min: 0.0, max: 12.0 },  // vStrikeStar
]);

function makeBootstrapArtifact(trainedAt = 'fallback-empty'): CalibratedWeightsArtifact {
  return {
    version: 2,
    trainedAt,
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
      schema: 'scalar-v2',
      names: [...POST_STRIKE_COMPONENT_NAMES],
      weights: [...POST_STRIKE_PRIORS],
      priors: [...POST_STRIKE_PRIORS],
      logisticScale: 1.0,
      trained: false,
    },
    vLeaf: {
      schema: 'scalar-v2',
      names: [...NEUTRAL_LEAF_COMPONENT_NAMES],
      weights: [...NEUTRAL_LEAF_PRIORS],
      priors: [...NEUTRAL_LEAF_PRIORS],
      logisticScale: 1.0,
      trained: false,
    },
  };
}

function isValidScalarArtifact(x: any): x is CalibratedWeightsArtifact {
  return !!(
    x &&
    x.version === 2 &&
    x.phiPost &&
    x.phiPost.schema === 'scalar-v2' &&
    Array.isArray(x.phiPost.weights) &&
    x.phiPost.weights.length === POST_STRIKE_FEATURE_DIM &&
    x.vLeaf &&
    x.vLeaf.schema === 'scalar-v2' &&
    Array.isArray(x.vLeaf.weights) &&
    x.vLeaf.weights.length === NEUTRAL_LEAF_FEATURE_DIM
  );
}

function loadCheckedInWeights(): CalibratedWeightsArtifact {
  const g = globalThis as Record<string, any>;
  if (isValidScalarArtifact(g.__EXCEED_CALIBRATED_WEIGHTS__)) {
    return g.__EXCEED_CALIBRATED_WEIGHTS__;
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
          const parsed = JSON.parse(fsMod.readFileSync(jsonPath, 'utf8'));
          if (isValidScalarArtifact(parsed)) {
            g.__EXCEED_CALIBRATED_WEIGHTS__ = parsed;
            return parsed;
          }
        }
      }
    }
  } catch {
    // Fall through to safe neutral bootstrap weights
  }

  return makeBootstrapArtifact('fallback-empty');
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

interface CompiledScalarHead {
  readonly dim: number;
  readonly weights: Float64Array;
  readonly logisticScale: number;
  readonly trained: boolean;
}

const COMPILED_HEAD_CACHE = new WeakMap<ScalarTexelHead, CompiledScalarHead>();
let fastHead0: ScalarTexelHead | null = null;
let fastCompiled0: CompiledScalarHead | null = null;
let fastHead1: ScalarTexelHead | null = null;
let fastCompiled1: CompiledScalarHead | null = null;

function compileScalarHead(head: ScalarTexelHead): CompiledScalarHead {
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

  const dim = head.names.length;
  const weights = Float64Array.from(head.weights);
  const compiled: CompiledScalarHead = {
    dim,
    weights,
    logisticScale: Number.isFinite(head.logisticScale) && head.logisticScale > 0 ? head.logisticScale : 1.0,
    trained: head.trained === true && weights.length === dim,
  };
  COMPILED_HEAD_CACHE.set(head, compiled);
  fastHead1 = fastHead0;
  fastCompiled1 = fastCompiled0;
  fastHead0 = head;
  fastCompiled0 = compiled;
  return compiled;
}

/**
 * Evaluates a strictly zero-sum antisymmetric scalar Texel head given packed
 * `[xMe (dim), xOpp (dim)]` component vectors:
 *   raw = (logisticScale * (dot(w, xMe) - dot(w, xOpp))) / scaleDivisor
 * Guarantees exact IEEE-754 antisymmetry: eval(p1, p2) === -eval(p2, p1).
 */
export function evaluateScalarHead(
  pairComponents: Float64Array,
  head: ScalarTexelHead,
  applyTanh = false,
  scaleDivisor = 1.0,
): number {
  const c = compileScalarHead(head);
  const D = c.dim;
  const w = c.weights;
  let sMe = 0;
  let sOpp = 0;
  for (let i = 0; i < D; i++) {
    const wi = w[i];
    if (wi !== 0) {
      sMe += wi * pairComponents[i];
      sOpp += wi * pairComponents[D + i];
    }
  }
  const raw = (c.logisticScale * (sMe - sOpp)) / scaleDivisor;
  return applyTanh ? Math.tanh(raw) : raw;
}

/**
 * Checks whether a scalar Texel head has empirically trained weights enabled (O(1) cached).
 */
export function hasTrainedWeights(head: ScalarTexelHead): boolean {
  return compileScalarHead(head).trained;
}
