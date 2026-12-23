/**
 * P7.1 calibration grid for skyrey.verification.params.testnet.v2.
 * Training seeds and held-out seeds are fixed in this file. The grid is at most 200 points.
 * The best training point is validated on held-out seeds; a miss marks the set BLOCKED
 * without weakening floors.
 */

import { civicRecordDigest } from '../codec/hash.ts';
import { q } from './fixed.ts';
import {
  SKYREY_VERIFICATION_PARAMS_TESTNET_V2,
  SKYREY_VERIFICATION_PARAMS_TESTNET_V2_DEFAULTS,
  SKYREY_VERIFICATION_PARAMS_TESTNET_V2_ID,
  type SkyreyVerificationParameterSetV2,
} from './params.ts';
import { buildAdversarialReleaseReportV2, evaluateAdversarialFloorsV2, runScenarioV2 } from './simulator/run-v2.ts';
import {
  CI_SCENARIO_MATRIX_V2,
  POBV_V2_ADVERSARIAL_FLOORS,
  type ScenarioDefinitionV2,
} from './simulator/scenarios-v2.ts';
import type { ScenarioId } from './simulator/scenarios.ts';

export const POBV_CALIBRATION_TRAINING_SEEDS = Object.freeze(['train.p71.a', 'train.p71.b'] as const);
export const POBV_CALIBRATION_HELDOUT_SEEDS = Object.freeze(['heldout.p71.a', 'heldout.p71.b'] as const);

export const POBV_CALIBRATION_GRID_MAX = 200;

export type CalibrationGridPoint = Readonly<{
  readonly lambdaPlusHundredths: number;
  readonly lambdaMinusHundredths: number;
  readonly phiMinHundredths: number;
  readonly zTenths: number;
}>;

const LAMBDA_PLUS = Object.freeze([58, 62, 66, 70]);
const LAMBDA_MINUS = Object.freeze([25, 30, 35]);
const PHI_MIN = Object.freeze([5, 10, 15]);
const Z_TENTHS = Object.freeze([30, 40, 50]);

export function pobvCalibrationGrid(): readonly CalibrationGridPoint[] {
  const points: CalibrationGridPoint[] = [];
  for (const lambdaPlusHundredths of LAMBDA_PLUS) {
    for (const lambdaMinusHundredths of LAMBDA_MINUS) {
      if (lambdaMinusHundredths >= lambdaPlusHundredths) continue;
      for (const phiMinHundredths of PHI_MIN) {
        for (const zTenths of Z_TENTHS) {
          points.push(Object.freeze({ lambdaPlusHundredths, lambdaMinusHundredths, phiMinHundredths, zTenths }));
        }
      }
    }
  }
  if (points.length > POBV_CALIBRATION_GRID_MAX) {
    throw new Error(`calibration grid has ${points.length} points; max is ${POBV_CALIBRATION_GRID_MAX}`);
  }
  return Object.freeze(points);
}

export function paramsFromGridPoint(
  point: CalibrationGridPoint,
  base: SkyreyVerificationParameterSetV2 = SKYREY_VERIFICATION_PARAMS_TESTNET_V2_DEFAULTS,
): SkyreyVerificationParameterSetV2 {
  return Object.freeze({
    ...base,
    parameterSetVersion: SKYREY_VERIFICATION_PARAMS_TESTNET_V2_ID,
    lambdaPlusQ32: q(BigInt(point.lambdaPlusHundredths), 100n),
    lambdaMinusQ32: q(BigInt(point.lambdaMinusHundredths), 100n),
    phiMinQ32: q(BigInt(point.phiMinHundredths), 100n),
    collusionZQ32: q(BigInt(point.zTenths), 10n),
  });
}

const TRAINING_SCENARIO_IDS: readonly ScenarioId[] = Object.freeze([
  'no_attack',
  'brigade_10',
  'brigade_20',
  'counter_partisan_brigade',
]);

function matrixForSeeds(seeds: readonly string[], ids: readonly ScenarioId[]): ScenarioDefinitionV2[] {
  const byId = new Map(CI_SCENARIO_MATRIX_V2.map((d) => [d.id, d] as const));
  const out: ScenarioDefinitionV2[] = [];
  for (const seed of seeds) {
    for (const id of ids) {
      const base = byId.get(id);
      if (!base) throw new Error(`unknown scenario ${id}`);
      out.push(Object.freeze({ ...base, seed: `${seed}.${id}` }));
    }
  }
  return out;
}

export type CalibrationPointResult = Readonly<{
  readonly point: CalibrationGridPoint;
  readonly trainingMisses: number;
  readonly trainingReasons: readonly string[];
  readonly minBridgedLivePerMille: number;
  readonly maxHonestFlagPerMille: number;
}>;

function scoreTraining(params: SkyreyVerificationParameterSetV2): Omit<CalibrationPointResult, 'point'> {
  const matrix = matrixForSeeds(POBV_CALIBRATION_TRAINING_SEEDS, TRAINING_SCENARIO_IDS);
  const scenarios = matrix.map((def) => runScenarioV2(def, params));
  const reasons = evaluateAdversarialFloorsV2(scenarios, POBV_V2_ADVERSARIAL_FLOORS);
  let minLive = 1000;
  let maxFlag = 0;
  for (const s of scenarios) {
    if (s.metrics.bridgedCorroboratedPerMille.pointPpm < minLive) minLive = s.metrics.bridgedCorroboratedPerMille.pointPpm;
    if (s.metrics.honestFalseFlagPerMille.pointPpm > maxFlag) maxFlag = s.metrics.honestFalseFlagPerMille.pointPpm;
  }
  return {
    trainingMisses: reasons.length,
    trainingReasons: reasons,
    minBridgedLivePerMille: minLive,
    maxHonestFlagPerMille: maxFlag,
  };
}

function better(a: CalibrationPointResult, b: CalibrationPointResult): boolean {
  if (a.trainingMisses !== b.trainingMisses) return a.trainingMisses < b.trainingMisses;
  if (a.minBridgedLivePerMille !== b.minBridgedLivePerMille) return a.minBridgedLivePerMille > b.minBridgedLivePerMille;
  if (a.maxHonestFlagPerMille !== b.maxHonestFlagPerMille) return a.maxHonestFlagPerMille < b.maxHonestFlagPerMille;
  return (
    a.point.lambdaPlusHundredths < b.point.lambdaPlusHundredths ||
    (a.point.lambdaPlusHundredths === b.point.lambdaPlusHundredths && a.point.zTenths > b.point.zTenths)
  );
}

export type PobvCalibrationReportV1 = Readonly<{
  readonly schemaVersion: 'sunrey.civic_integrity.pobv_calibration.v1';
  readonly gridSize: number;
  readonly trainingSeeds: readonly string[];
  readonly heldOutSeeds: readonly string[];
  readonly bestPoint: CalibrationGridPoint;
  readonly training: CalibrationPointResult;
  readonly heldOutBlocked: boolean;
  readonly heldOutReasons: readonly string[];
  readonly chosenParams: SkyreyVerificationParameterSetV2;
  readonly reportDigest: string;
}>;

export function runPobvCalibrationGrid(
  grid: readonly CalibrationGridPoint[] = pobvCalibrationGrid(),
): PobvCalibrationReportV1 {
  if (grid.length === 0 || grid.length > POBV_CALIBRATION_GRID_MAX) {
    throw new Error('calibration grid must contain 1..200 points');
  }
  let best: CalibrationPointResult | null = null;
  for (const point of grid) {
    const scored = scoreTraining(paramsFromGridPoint(point));
    const row: CalibrationPointResult = Object.freeze({ point, ...scored });
    if (!best || better(row, best)) {
      best = row;
    }
  }
  const chosen = paramsFromGridPoint(best!.point);
  const heldOutMatrix = matrixForSeeds(
    POBV_CALIBRATION_HELDOUT_SEEDS,
    CI_SCENARIO_MATRIX_V2.map((d) => d.id),
  );
  const heldOut = heldOutMatrix.map((def) => runScenarioV2(def, chosen));
  const heldOutReasons = evaluateAdversarialFloorsV2(heldOut, POBV_V2_ADVERSARIAL_FLOORS);
  const body = {
    schemaVersion: 'sunrey.civic_integrity.pobv_calibration.v1' as const,
    gridSize: grid.length,
    trainingSeeds: POBV_CALIBRATION_TRAINING_SEEDS,
    heldOutSeeds: POBV_CALIBRATION_HELDOUT_SEEDS,
    bestPoint: best!.point,
    training: best!,
    heldOutBlocked: heldOutReasons.length > 0,
    heldOutReasons,
    chosenParams: chosen,
  };
  return Object.freeze({
    ...body,
    reportDigest: civicRecordDigest('sunrey/civic/pobv_calibration/v1', {
      gridSize: body.gridSize,
      bestPoint: body.bestPoint,
      heldOutBlocked: body.heldOutBlocked,
      heldOutReasons: body.heldOutReasons,
      trainingMisses: body.training.trainingMisses,
    }),
  });
}

export function buildHeldOutReleaseReportV2(
  params: SkyreyVerificationParameterSetV2 = SKYREY_VERIFICATION_PARAMS_TESTNET_V2,
) {
  const matrix = matrixForSeeds(POBV_CALIBRATION_HELDOUT_SEEDS, CI_SCENARIO_MATRIX_V2.map((d) => d.id));
  return buildAdversarialReleaseReportV2(params, matrix, POBV_V2_ADVERSARIAL_FLOORS);
}
