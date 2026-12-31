/**
 * Exceed Fighting System — Direct Scalar Texel Calibration Types (ADR-0027)
 *
 * Defines the `< 10 KB` checked-in JSON weights format and `< 5 us` inference contract
 * for the single live evaluator backbones:
 *   1. Post-Strike Potential Head `Phi_post(s')` (`< 2 us`, zero recursive Strike calls)
 *   2. Neutral Leaf Value Head `V_leaf(s)` (`< 5 us`, incorporating cached `V*_Strike(s)`)
 *
 * Strictly zero-sum antisymmetric by algebraic construction:
 *   eval(p1, p2) = dot(w, x_p1) - dot(w, x_p2)
 */

export interface ScalarTexelHead {
  readonly schema: 'scalar-v2';
  readonly names: readonly string[];
  readonly weights: readonly number[];
  readonly priors: readonly number[];
  /** Logistic Texel calibration temperature fit against P(Win | s). */
  readonly logisticScale: number;
  /** True only when empirically trained weights have cleared the ADR-0027 release gate. */
  readonly trained: boolean;
}

export interface CalibratedWeightsArtifact {
  readonly version: 2;
  readonly trainedAt: string;
  readonly selfPlayGames: number;
  readonly postStrikeSamples: number;
  readonly neutralLeafSamples: number;
  readonly validationMetrics: {
    readonly postStrikeLogLoss: number;
    readonly postStrikeBaselineLogLoss: number;
    readonly neutralLeafLogLoss: number;
    readonly neutralLeafBaselineLogLoss: number;
  };
  readonly oodValidationMetrics?: {
    readonly postStrikeLogLoss: number;
    readonly postStrikeBaselineLogLoss: number;
    readonly neutralLeafLogLoss: number;
    readonly neutralLeafBaselineLogLoss: number;
    readonly postStrikeSamples: number;
    readonly neutralLeafSamples: number;
  };
  readonly phiPost: ScalarTexelHead;
  readonly vLeaf: ScalarTexelHead;
}

export interface ScalarWeightBound {
  readonly min: number;
  readonly max: number;
}
