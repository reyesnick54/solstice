import type { Pool } from 'pg';

import type { UtcInstant } from '@solstice/domain';

import type {
  BoardDecisionRecord,
  LensComparisonRecord,
  LensVersionRecord,
  MeasureResultRecord,
  MeasureTraceRecord,
  MeasureStoreAppendResult,
  MeasureStorePort,
  MeasureStoreSnapshot,
} from '@solstice/civic-integrity/measures';
import {
  digestProjectionState,
  measureEntityCanonicalJson,
  normalizeBoardDecision,
  normalizeLensComparison,
  normalizeLensVersion,
  normalizeMeasureResult,
  normalizeMeasureTrace,
  parseMeasureEntityCanonical,
} from '@solstice/civic-integrity/measures';
import { requireCanonicalCegUtcInstant } from '@solstice/civic-integrity/graph';

import { isUniqueViolation } from '../postgres/write.ts';
import { withClient } from '../postgres/pools.ts';

export type PgMeasureStore = MeasureStorePort;

function rejectNonCanonical(instant: UtcInstant): MeasureStoreAppendResult | null {
  try {
    requireCanonicalCegUtcInstant(instant);
    return null;
  } catch {
    return { ok: false, code: 'NON_CANONICAL_INSTANT' };
  }
}

async function insertRow(
  pool: Pool,
  sql: string,
  params: readonly unknown[],
): Promise<MeasureStoreAppendResult> {
  try {
    await withClient(pool, async (client) => {
      await client.query(sql, [...params]);
    });
    return { ok: true };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, code: 'DUPLICATE_ID' };
    }
    throw error;
  }
}

export function createPgMeasureStore(pool: Pool): PgMeasureStore {
  const listBoardDecisions = async (): Promise<readonly BoardDecisionRecord[]> => {
    const result = await pool.query<{ body_canonical: string }>(
      `SELECT body_canonical FROM civic_integrity.measure_board_decision ORDER BY decision_id ASC`,
    );
    return Object.freeze(result.rows.map((row) => parseMeasureEntityCanonical<BoardDecisionRecord>(row.body_canonical)));
  };

  const listLensVersions = async (): Promise<readonly LensVersionRecord[]> => {
    const result = await pool.query<{ body_canonical: string }>(
      `SELECT body_canonical FROM civic_integrity.measure_lens_version ORDER BY lens_version_key ASC`,
    );
    return Object.freeze(result.rows.map((row) => parseMeasureEntityCanonical<LensVersionRecord>(row.body_canonical)));
  };

  const listMeasureResults = async (): Promise<readonly MeasureResultRecord[]> => {
    const result = await pool.query<{ body_canonical: string }>(
      `SELECT body_canonical FROM civic_integrity.measure_read_result ORDER BY result_id ASC`,
    );
    return Object.freeze(result.rows.map((row) => parseMeasureEntityCanonical<MeasureResultRecord>(row.body_canonical)));
  };

  const listLensComparisons = async (): Promise<readonly LensComparisonRecord[]> => {
    const result = await pool.query<{ body_canonical: string }>(
      `SELECT body_canonical FROM civic_integrity.measure_lens_comparison ORDER BY comparison_id ASC`,
    );
    return Object.freeze(result.rows.map((row) => parseMeasureEntityCanonical<LensComparisonRecord>(row.body_canonical)));
  };

  const listMeasureTraces = async (): Promise<readonly MeasureTraceRecord[]> => {
    const result = await pool.query<{ body_canonical: string }>(
      `SELECT body_canonical FROM civic_integrity.measure_read_trace ORDER BY trace_digest ASC`,
    );
    return Object.freeze(result.rows.map((row) => parseMeasureEntityCanonical<MeasureTraceRecord>(row.body_canonical)));
  };

  const snapshot = async (): Promise<MeasureStoreSnapshot> => {
    const partial = Object.freeze({
      boardDecisions: await listBoardDecisions(),
      lensVersions: await listLensVersions(),
      measureResults: await listMeasureResults(),
      lensComparisons: await listLensComparisons(),
      measureTraces: await listMeasureTraces(),
    });
    return Object.freeze({
      ...partial,
      digest: digestProjectionState(partial),
    });
  };

  const appendBoardDecision = async (record: BoardDecisionRecord): Promise<MeasureStoreAppendResult> => {
    for (const instant of [record.validTime, record.knowableAt, record.recordedAt]) {
      const reject = rejectNonCanonical(instant);
      if (reject) {
        return reject;
      }
    }
    let normalized: BoardDecisionRecord;
    try {
      normalized = normalizeBoardDecision(record);
    } catch {
      return { ok: false, code: 'VALIDATION_FAILED' };
    }
    const body = measureEntityCanonicalJson(normalized as unknown as Record<string, unknown>);
    return insertRow(
      pool,
      `INSERT INTO civic_integrity.measure_board_decision
        (decision_id, lens_version, valid_time, knowable_at, recorded_at, body_canonical)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [
        normalized.decisionId,
        normalized.lensVersion,
        normalized.validTime,
        normalized.knowableAt,
        normalized.recordedAt,
        body,
      ],
    );
  };

  const appendLensVersion = async (record: LensVersionRecord): Promise<MeasureStoreAppendResult> => {
    for (const instant of [record.validTime, record.knowableAt, record.recordedAt]) {
      const reject = rejectNonCanonical(instant);
      if (reject) {
        return reject;
      }
    }
    let normalized: LensVersionRecord;
    try {
      normalized = normalizeLensVersion(record);
    } catch {
      return { ok: false, code: 'VALIDATION_FAILED' };
    }
    const body = measureEntityCanonicalJson(normalized as unknown as Record<string, unknown>);
    const lensVersionKey = `${normalized.lensId}\0${normalized.lensVersion}`;
    return insertRow(
      pool,
      `INSERT INTO civic_integrity.measure_lens_version
        (lens_version_key, lens_id, lens_version, valid_time, knowable_at, recorded_at, body_canonical)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        lensVersionKey,
        normalized.lensId,
        normalized.lensVersion,
        normalized.validTime,
        normalized.knowableAt,
        normalized.recordedAt,
        body,
      ],
    );
  };

  const appendMeasureResult = async (record: MeasureResultRecord): Promise<MeasureStoreAppendResult> => {
    for (const instant of [record.validTime, record.knowableAt, record.recordedAt, record.asOfUtc]) {
      const reject = rejectNonCanonical(instant);
      if (reject) {
        return reject;
      }
    }
    let normalized: MeasureResultRecord;
    try {
      normalized = normalizeMeasureResult(record);
    } catch {
      return { ok: false, code: 'VALIDATION_FAILED' };
    }
    const body = measureEntityCanonicalJson(normalized as unknown as Record<string, unknown>);
    return insertRow(
      pool,
      `INSERT INTO civic_integrity.measure_read_result
        (result_id, subject_node_id, policy_domain_id, valid_time, knowable_at, recorded_at, body_canonical)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        normalized.resultId,
        normalized.subjectNodeId,
        normalized.policyDomainId,
        normalized.validTime,
        normalized.knowableAt,
        normalized.recordedAt,
        body,
      ],
    );
  };

  const appendLensComparison = async (record: LensComparisonRecord): Promise<MeasureStoreAppendResult> => {
    for (const instant of [record.validTime, record.knowableAt, record.recordedAt, record.asOfUtc]) {
      const reject = rejectNonCanonical(instant);
      if (reject) {
        return reject;
      }
    }
    let normalized: LensComparisonRecord;
    try {
      normalized = normalizeLensComparison(record);
    } catch {
      return { ok: false, code: 'VALIDATION_FAILED' };
    }
    const body = measureEntityCanonicalJson(normalized as unknown as Record<string, unknown>);
    return insertRow(
      pool,
      `INSERT INTO civic_integrity.measure_lens_comparison
        (comparison_id, subject_node_id, policy_domain_id, valid_time, knowable_at, recorded_at, body_canonical)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        normalized.comparisonId,
        normalized.subjectNodeId,
        normalized.policyDomainId,
        normalized.validTime,
        normalized.knowableAt,
        normalized.recordedAt,
        body,
      ],
    );
  };

  const appendMeasureTrace = async (record: MeasureTraceRecord): Promise<MeasureStoreAppendResult> => {
    for (const instant of [record.validTime, record.knowableAt, record.recordedAt, record.asOfUtc]) {
      const reject = rejectNonCanonical(instant);
      if (reject) {
        return reject;
      }
    }
    let normalized: MeasureTraceRecord;
    try {
      normalized = normalizeMeasureTrace(record);
    } catch {
      return { ok: false, code: 'VALIDATION_FAILED' };
    }
    const body = measureEntityCanonicalJson(normalized as unknown as Record<string, unknown>);
    return insertRow(
      pool,
      `INSERT INTO civic_integrity.measure_read_trace
        (trace_digest, result_digest, subject_node_id, policy_domain_id, valid_time, knowable_at, recorded_at, body_canonical)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        normalized.traceDigest,
        normalized.resultDigest,
        normalized.subjectNodeId,
        normalized.policyDomainId,
        normalized.validTime,
        normalized.knowableAt,
        normalized.recordedAt,
        body,
      ],
    );
  };

  return Object.freeze({
    appendBoardDecision,
    appendLensVersion,
    appendMeasureResult,
    appendLensComparison,
    appendMeasureTrace,
    listBoardDecisions,
    listLensVersions,
    listMeasureResults,
    listLensComparisons,
    listMeasureTraces,
    snapshot,
  });
}