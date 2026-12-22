/**
 * Algorithm A3 (part 2) — isotonic calibration tables and abstention
 * thresholds (P5.3).
 *
 * Pool-adjacent-violators in Q32.32 integers, fitted per
 * (model release, claim kind, language). Tables and threshold parameters are
 * versioned, content-addressed records. Missing calibration means abstention.
 */

import { civicRecordDigest } from '../codec/hash.ts';
import type { CipClaimKind } from './taxonomy.ts';

/** Q32.32 one. */
export const CIP_Q32_ONE = 1n << 32n;

export type CipCalibrationPoint = Readonly<{ readonly scoreQ32: bigint; readonly correct: boolean }>;
export type CipCalibrationStep = Readonly<{ readonly x: bigint; readonly y: bigint }>;

export type CipCalibrationTableV1 = Readonly<{
  readonly schemaVersion: 'cip.calibration_table.v1';
  readonly tableVersion: string;
  readonly modelReleaseId: string;
  readonly claimKind: CipClaimKind;
  readonly language: string;
  readonly fittedOnSetDigest: string;
  /** True when fitted from a labelled fixture set (no governed gold set yet). */
  readonly fixture: boolean;
  readonly points: readonly CipCalibrationStep[];
  readonly tableDigest: string;
}>;

export type CipAbstentionThresholdsV1 = Readonly<{
  readonly schemaVersion: 'cip.abstention_thresholds.v1';
  readonly parameterVersion: string;
  /** tau per claim kind in Q32.32; kinds absent here can never be proposed. */
  readonly tauQ32: Readonly<Partial<Record<CipClaimKind, bigint>>>;
  readonly thresholdsDigest: string;
}>;

function compareQ(a: bigint, b: bigint): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Pool-adjacent-violators. Points are ordered by (score, correct) so equal
 * scores produce the same table whatever the input order. Blocks merge while
 * mean(a) > mean(b), compared by cross-multiplication (no division until the end).
 */
export function fitIsotonicQ32(points: readonly CipCalibrationPoint[]): readonly CipCalibrationStep[] {
  for (const point of points) {
    if (point.scoreQ32 < 0n) {
      throw new RangeError('calibration scores must be non-negative Q32.32');
    }
  }
  const sorted = [...points].sort(
    (a, b) => compareQ(a.scoreQ32, b.scoreQ32) || Number(a.correct) - Number(b.correct),
  );
  const blocks: { sum: bigint; n: bigint; xmax: bigint }[] = [];
  for (const point of sorted) {
    blocks.push({ sum: point.correct ? CIP_Q32_ONE : 0n, n: 1n, xmax: point.scoreQ32 });
    while (blocks.length > 1) {
      const b = blocks[blocks.length - 1]!;
      const a = blocks[blocks.length - 2]!;
      if (a.sum * b.n <= b.sum * a.n) {
        break;
      }
      blocks.splice(blocks.length - 2, 2, { sum: a.sum + b.sum, n: a.n + b.n, xmax: b.xmax });
    }
  }
  return Object.freeze(blocks.map((block) => Object.freeze({ x: block.xmax, y: block.sum / block.n })));
}

/** First step whose x is at least the score, else the last y (0 for an empty table). */
export function calibrateQ32(table: readonly CipCalibrationStep[], scoreQ32: bigint): bigint {
  for (const step of table) {
    if (scoreQ32 <= step.x) {
      return step.y;
    }
  }
  return table.length > 0 ? table[table.length - 1]!.y : 0n;
}

export function digestCalibrationPoints(points: readonly CipCalibrationPoint[]): string {
  const ordered = [...points].sort(
    (a, b) => compareQ(a.scoreQ32, b.scoreQ32) || Number(a.correct) - Number(b.correct),
  );
  return civicRecordDigest('sunrey/civic/calibration_set/v1', {
    points: ordered.map((p) => ({ scoreQ32: p.scoreQ32.toString(), correct: p.correct })),
  });
}

export function buildCalibrationTable(input: {
  readonly tableVersion: string;
  readonly modelReleaseId: string;
  readonly claimKind: CipClaimKind;
  readonly language: string;
  readonly points: readonly CipCalibrationPoint[];
  readonly fixture: boolean;
}): CipCalibrationTableV1 {
  if (input.claimKind === 'VALUE') {
    throw new TypeError('VALUE stances are never calibrated or verified');
  }
  const steps = fitIsotonicQ32(input.points);
  const fittedOnSetDigest = digestCalibrationPoints(input.points);
  const body = {
    schemaVersion: 'cip.calibration_table.v1' as const,
    tableVersion: input.tableVersion,
    modelReleaseId: input.modelReleaseId,
    claimKind: input.claimKind,
    language: input.language,
    fittedOnSetDigest,
    fixture: input.fixture,
    points: steps,
  };
  const tableDigest = civicRecordDigest('sunrey/civic/calibration_table/v1', {
    ...body,
    points: steps.map((s) => ({ x: s.x.toString(), y: s.y.toString() })),
  });
  return Object.freeze({ ...body, tableDigest });
}

export function buildAbstentionThresholds(
  parameterVersion: string,
  tauQ32: Partial<Record<CipClaimKind, bigint>>,
): CipAbstentionThresholdsV1 {
  const entries = Object.entries(tauQ32)
    .filter((entry): entry is [CipClaimKind, bigint] => entry[1] !== undefined)
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  for (const [kind, tau] of entries) {
    if (kind === 'VALUE') {
      throw new TypeError('VALUE stances have no threshold; they are never proposed for verification');
    }
    if (tau < 0n || tau > CIP_Q32_ONE) {
      throw new RangeError('tau must be within [0, 1] in Q32.32');
    }
  }
  const thresholdsDigest = civicRecordDigest('sunrey/civic/abstention_thresholds/v1', {
    parameterVersion,
    tauQ32: entries.map(([kind, tau]) => ({ kind, tau: tau.toString() })),
  });
  return Object.freeze({
    schemaVersion: 'cip.abstention_thresholds.v1',
    parameterVersion,
    tauQ32: Object.freeze(Object.fromEntries(entries)),
    thresholdsDigest,
  });
}

export type CipCalibrationOutcome =
  | {
      readonly decision: 'PROPOSE';
      readonly calibratedQ32: bigint;
      readonly tableDigest: string;
      readonly thresholdsDigest: string;
    }
  | {
      readonly decision: 'ABSTAIN';
      readonly reason: 'BELOW_THRESHOLD';
      readonly calibratedQ32: bigint;
      readonly tableDigest: string;
      readonly thresholdsDigest: string;
    }
  | { readonly decision: 'ABSTAIN'; readonly reason: 'NO_CALIBRATION' };

/** Holds published tables and thresholds. Lookups miss → abstain (fail closed). */
export class CipCalibrationRegistry {
  private readonly tables = new Map<string, CipCalibrationTableV1>();
  private readonly thresholds: CipAbstentionThresholdsV1 | null;

  constructor(thresholds: CipAbstentionThresholdsV1 | null = null) {
    this.thresholds = thresholds;
  }

  private static key(modelReleaseId: string, claimKind: CipClaimKind, language: string): string {
    return `${modelReleaseId}\u0000${claimKind}\u0000${language}`;
  }

  publish(table: CipCalibrationTableV1): void {
    const key = CipCalibrationRegistry.key(table.modelReleaseId, table.claimKind, table.language);
    if (this.tables.has(key)) {
      throw new Error(`calibration table already published for ${key}; publish a new model release`);
    }
    this.tables.set(key, table);
  }

  table(modelReleaseId: string, claimKind: CipClaimKind, language: string): CipCalibrationTableV1 | undefined {
    return this.tables.get(CipCalibrationRegistry.key(modelReleaseId, claimKind, language));
  }

  decide(input: {
    readonly modelReleaseId: string;
    readonly claimKind: CipClaimKind;
    readonly language: string;
    readonly rawScoreQ32: bigint;
  }): CipCalibrationOutcome {
    const table = this.table(input.modelReleaseId, input.claimKind, input.language);
    const tau = this.thresholds?.tauQ32[input.claimKind];
    if (!table || table.points.length === 0 || tau === undefined || !this.thresholds) {
      return Object.freeze({ decision: 'ABSTAIN', reason: 'NO_CALIBRATION' });
    }
    const calibratedQ32 = calibrateQ32(table.points, input.rawScoreQ32);
    const common = {
      calibratedQ32,
      tableDigest: table.tableDigest,
      thresholdsDigest: this.thresholds.thresholdsDigest,
    };
    return calibratedQ32 >= tau
      ? Object.freeze({ decision: 'PROPOSE', ...common })
      : Object.freeze({ decision: 'ABSTAIN', reason: 'BELOW_THRESHOLD', ...common });
  }
}
