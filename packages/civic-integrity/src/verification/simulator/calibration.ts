/**
 * P7.1 parameter grid search for testnet.v2. Training seeds fixed; held-out evaluated once.
 */

import { q } from '../fixed.ts';
import {
  SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
  SKYREY_VERIFICATION_PARAMS_TESTNET_V2_ID,
  type SkyreyVerificationParameterSetV2,
} from '../params.ts';
import { CI_SCENARIO_MATRIX_V2, type ScenarioDefinition } from './scenarios.ts';
import { buildAdversarialReleaseReport, evaluateAdversarialFloors, runScenario, type PobvAdversarialReportV1 } from './run.ts';
import { POBV_DEFAULT_ADVERSARIAL_FLOORS } from './scenarios.ts';

export const POBV_V2_TRAINING_MATRIX: readonly ScenarioDefinition[] = Object.freeze(
  CI_SCENARIO_MATRIX_V2.filter((s) => s.seed.endsWith('.v2') && !s.seed.includes('heldout')),
);

export const POBV_V2_HELDOUT_MATRIX: readonly ScenarioDefinition[] = Object.freeze(
  POBV_V2_TRAINING_MATRIX.map((s) =>
    Object.freeze({ ...s, seed: s.seed.replace('.v2', '.heldout.v2') }),
  ),
);

/** Declared search grid (≤ 200 points). */
export const POBV_V2_CALIBRATION_GRID = Object.freeze({
  lambdaPlus: [q(26n, 100n), q(28n, 100n), q(30n, 100n), q(32n, 100n)],
  phiMin: [q(0n, 1n), q(5n, 100n), q(8n, 100n)],
  z: [q(18n, 10n), q(2n, 1n)],
  surpriseEps: [q(25n, 100n), q(3n, 10n)],
  W: [4, 5],
} as const);

export type CalibrationPoint = Readonly<{
  readonly lambdaPlusQ32: bigint;
  readonly phiMinQ32: bigint;
  readonly collusionZQ32: bigint;
  readonly surpriseEpsQ32: bigint;
  readonly coreWindowEpochs: number;
}>;

function paramSetFromPoint(point: CalibrationPoint): SkyreyVerificationParameterSetV2 {
  return Object.freeze({
    ...SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
    parameterSetVersion: SKYREY_VERIFICATION_PARAMS_TESTNET_V2_ID,
    lambdaPlusQ32: point.lambdaPlusQ32,
    lambdaMinusQ32: q(100n - 52n, 100n),
    phiMinQ32: point.phiMinQ32,
    coreWindowEpochs: point.coreWindowEpochs,
    collusionZQ32: point.collusionZQ32,
    collusionMinShared: 8,
    ratingNoisePerMille: 25,
    quorum: 15,
  });
}

export type CalibrationSearchResult = Readonly<{
  readonly bestPoint: CalibrationPoint | null;
  readonly trainingReport: PobvAdversarialReportV1 | null;
  readonly heldOutReport: PobvAdversarialReportV1 | null;
  readonly gridPointsTried: number;
}>;

/** Highest bridged-corroboration liveness among training points that pass every floor. */
export function searchPobvV2Calibration(grid: typeof POBV_V2_CALIBRATION_GRID = POBV_V2_CALIBRATION_GRID): CalibrationSearchResult {
  let best: CalibrationPoint | null = null;
  let bestLiveness = -1;
  let bestTraining: PobvAdversarialReportV1 | null = null;
  let tried = 0;
  for (const lambdaPlusQ32 of grid.lambdaPlus) {
    for (const phiMinQ32 of grid.phiMin) {
      for (const collusionZQ32 of grid.z) {
        for (const surpriseEpsQ32 of grid.surpriseEps) {
          for (const coreWindowEpochs of grid.W) {
            tried += 1;
            const point: CalibrationPoint = Object.freeze({
              lambdaPlusQ32,
              phiMinQ32,
              collusionZQ32,
              surpriseEpsQ32,
              coreWindowEpochs,
            });
            const params = paramSetFromPoint(point);
            const scenarios = POBV_V2_TRAINING_MATRIX.map((def) => runScenario(def, params));
            const reasons = evaluateAdversarialFloors(scenarios);
            if (reasons.length > 0) {
              continue;
            }
            const liveness =
              scenarios.reduce((sum, s) => sum + s.metrics.bridgedCorroboratedPerMille.pointPpm, 0) / scenarios.length;
            if (liveness > bestLiveness) {
              bestLiveness = liveness;
              best = point;
              bestTraining = buildAdversarialReleaseReport(params, POBV_V2_TRAINING_MATRIX);
            }
          }
        }
      }
    }
  }
  let heldOut: PobvAdversarialReportV1 | null = null;
  if (best) {
    heldOut = buildAdversarialReleaseReport(paramSetFromPoint(best), POBV_V2_HELDOUT_MATRIX);
  }
  return Object.freeze({ bestPoint: best, trainingReport: bestTraining, heldOutReport: heldOut, gridPointsTried: tried });
}