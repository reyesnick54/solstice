/**
 * Claim Engine calibration wiring (P5.3).
 *
 * Until governed gold sets publish scored calibration data, tables are fitted
 * from a labelled FIXTURE set behind {@link CipScoredCalibrationSetPort}. Every
 * fixture table carries `fixture: true` so it can never be mistaken for a
 * governed release.
 */

import { CIP_FIXTURE_MODEL_RELEASE_ID } from './fixture-model.ts';
import {
  buildAbstentionThresholds,
  buildCalibrationTable,
  CipCalibrationRegistry,
  CIP_Q32_ONE,
  type CipCalibrationPoint,
} from './isotonic.ts';
import type { CipClaimKind } from './taxonomy.ts';

export const CIP_FIXTURE_CALIBRATION_SET_ID = 'cip.calibration.scored.fixture.wave5.v1' as const;
export const CIP_FIXTURE_CALIBRATION_TABLE_VERSION = 'cip.calibration.table.fixture.wave5.v1' as const;
export const CIP_FIXTURE_THRESHOLDS_VERSION = 'cip.abstention.thresholds.fixture.wave5.v1' as const;

export type CipScoredCalibrationRow = Readonly<{
  readonly modelReleaseId: string;
  readonly claimKind: CipClaimKind;
  readonly language: string;
  readonly points: readonly CipCalibrationPoint[];
}>;

export type CipScoredCalibrationSet = Readonly<{
  readonly calibrationSetId: string;
  readonly fixture: boolean;
  readonly rows: readonly CipScoredCalibrationRow[];
}>;

/** Loads labelled (score, correct) calibration rows; never evaluation rows. */
export type CipScoredCalibrationSetPort = {
  loadScoredCalibrationSet(calibrationSetId: string): CipScoredCalibrationSet;
};

/** Q32.32 from a ratio of integers (floor). */
export function q32Ratio(numerator: bigint, denominator: bigint): bigint {
  return (numerator * CIP_Q32_ONE) / denominator;
}

function pts(rows: ReadonlyArray<readonly [bigint, boolean]>): readonly CipCalibrationPoint[] {
  return Object.freeze(rows.map(([percent, correct]) => Object.freeze({ scoreQ32: q32Ratio(percent, 100n), correct })));
}

const FIXTURE_SET: CipScoredCalibrationSet = Object.freeze({
  calibrationSetId: CIP_FIXTURE_CALIBRATION_SET_ID,
  fixture: true,
  rows: Object.freeze([
    Object.freeze({
      modelReleaseId: CIP_FIXTURE_MODEL_RELEASE_ID,
      claimKind: 'FACT' as const,
      language: 'en',
      points: pts([
        [20n, false], [30n, false], [40n, false], [45n, true], [50n, false], [55n, true],
        [60n, false], [65n, true], [70n, true], [75n, true], [78n, true], [80n, true],
        [85n, true], [90n, true], [95n, true], [72n, false],
      ]),
    }),
    Object.freeze({
      modelReleaseId: CIP_FIXTURE_MODEL_RELEASE_ID,
      claimKind: 'VIEW' as const,
      language: 'en',
      points: pts([
        [20n, false], [35n, false], [50n, false], [60n, true], [65n, false], [70n, false],
        [75n, true], [80n, false], [85n, true], [90n, true], [95n, true],
      ]),
    }),
  ]),
});

export const FIXTURE_SCORED_CALIBRATION_PORT: CipScoredCalibrationSetPort = Object.freeze({
  loadScoredCalibrationSet(calibrationSetId: string): CipScoredCalibrationSet {
    if (calibrationSetId !== CIP_FIXTURE_CALIBRATION_SET_ID) {
      throw new Error(`unknown scored calibration set ${calibrationSetId}`);
    }
    return FIXTURE_SET;
  },
});

/** Fixture tau per claim kind: FACT 0.75, VIEW 0.80 (Q32.32). VALUE has none. */
export const CIP_FIXTURE_TAU_Q32: Readonly<Partial<Record<CipClaimKind, bigint>>> = Object.freeze({
  FACT: q32Ratio(75n, 100n),
  VIEW: q32Ratio(80n, 100n),
});

/** Fit and publish one table per (model, claim kind, language) row of a scored set. */
export function buildCalibrationRegistry(input: {
  readonly port: CipScoredCalibrationSetPort;
  readonly calibrationSetId: string;
  readonly tableVersion: string;
  readonly thresholdsVersion: string;
  readonly tauQ32: Partial<Record<CipClaimKind, bigint>>;
}): CipCalibrationRegistry {
  const set = input.port.loadScoredCalibrationSet(input.calibrationSetId);
  const registry = new CipCalibrationRegistry(buildAbstentionThresholds(input.thresholdsVersion, input.tauQ32));
  for (const row of set.rows) {
    registry.publish(
      buildCalibrationTable({
        tableVersion: input.tableVersion,
        modelReleaseId: row.modelReleaseId,
        claimKind: row.claimKind,
        language: row.language,
        points: row.points,
        fixture: set.fixture,
      }),
    );
  }
  return registry;
}

export function buildFixtureCalibrationRegistry(): CipCalibrationRegistry {
  return buildCalibrationRegistry({
    port: FIXTURE_SCORED_CALIBRATION_PORT,
    calibrationSetId: CIP_FIXTURE_CALIBRATION_SET_ID,
    tableVersion: CIP_FIXTURE_CALIBRATION_TABLE_VERSION,
    thresholdsVersion: CIP_FIXTURE_THRESHOLDS_VERSION,
    tauQ32: CIP_FIXTURE_TAU_Q32,
  });
}
