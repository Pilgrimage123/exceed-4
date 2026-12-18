/**
 * Exceed Fighting System — Milestone 4: Two-Head Non-Circular Calibration Types
 *
 * Defines the `< 10 KB` checked-in JSON weights format and `< 5 us` inference contract
 * for:
 *   1. Post-Strike Potential Head `Phi_post(s')` (`< 2 us`, zero recursive Strike calls)
 *   2. Neutral Leaf Value Head `V_leaf(s)` (`< 5 us`, incorporating cached `V*_Strike(s)`)
 *
 * Strictly zero-sum antisymmetric by algebraic construction:
 *   eval(p1, p2) = (w_lin . x_p1 + sum_h a_h tanh(W_h x_p1 + b_h))
 *                - (w_lin . x_p2 + sum_h a_h tanh(W_h x_p2 + b_h))
 */

export interface ResidualMlpHead {
  readonly inputDim: number;
  readonly hiddenDim: number;
  /** Weight on analytic backbone Phi_0 / H_neutral_raw (0 for pure MLP, >0 for residual calibration). */
  readonly anchorWeight?: number;
  readonly outputScale: number;
  /** Logistic Texel calibration temperature fit against P(Win | s). */
  readonly logisticScale: number;
  /** Linear skip weights [inputDim]. */
  readonly wLin: readonly number[];
  /** Hidden layer weights flattened row-major [hiddenDim * inputDim]. */
  readonly wHidden: readonly number[];
  /** Hidden layer biases [hiddenDim]. */
  readonly bHidden: readonly number[];
  /** Output projection weights [hiddenDim]. */
  readonly wOut: readonly number[];
}

export interface CalibratedWeightsArtifact {
  readonly version: number;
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
  readonly phiPost: ResidualMlpHead;
  readonly vLeaf: ResidualMlpHead;
}
