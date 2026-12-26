import { compareCodeUnits } from '../verification/fixed.ts';
import { commitCanonical } from '@solstice/sunrey-chain';
import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import { compareUtcInstant } from '../graph/time.ts';
import { measureVisibleAt, selectLatestMeasureResults } from './bitemporal.ts';
import { filterBoardDecisions } from './store.ts';
import type {
  BoardDecisionRecord,
  StoredGapIntervalQ32,
  LensComparisonRecord,
  LensVersionRecord,
  MeasureOutcomeKind,
  MeasureReadMode,
  MeasureResultRecord,
  MeasureTraceRecord,
  SubjectDirectoryEntry,
} from './store-types.ts';
import type { MeasureStorePort, MeasureStoreSnapshot } from './store.ts';

export type SubjectDomainMeasureRow = Readonly<{
  readonly policyDomainId: string;
  readonly lensId: string;
  readonly lensVersion: string;
  readonly asOfUtc: UtcInstant;
  readonly outcome: MeasureOutcomeKind;
  readonly gapInterval: StoredGapIntervalQ32 | null;
  readonly coverageKappaPpm: bigint;
  readonly evidencedCommitmentCount: number;
  readonly dueCommitmentCount: number;
  readonly boardDecisionId: string;
  readonly traceDigest: string;
  readonly resultDigest: string;
  readonly graphSnapshotDigest: string;
}>;

export type SubjectDomainMeasureView = Readonly<{
  readonly subjectNodeId: string;
  readonly policyDomainId: string;
  readonly mode: MeasureReadMode;
  readonly at: UtcInstant;
  readonly lenses: readonly SubjectDomainMeasureRow[];
  readonly latestComparison: LensComparisonRecord | null;
}>;

export type LensCatalogView = Readonly<{
  readonly mode: MeasureReadMode;
  readonly at: UtcInstant;
  readonly active: readonly LensVersionRecord[];
  readonly retired: readonly LensVersionRecord[];
}>;

export type BoardDecisionLogView = Readonly<{
  readonly mode: MeasureReadMode;
  readonly at: UtcInstant;
  readonly decisions: readonly BoardDecisionRecord[];
}>;

export type CoverageView = Readonly<{
  readonly subjectNodeId: string;
  readonly policyDomainId: string;
  readonly mode: MeasureReadMode;
  readonly at: UtcInstant;
  readonly dueCommitmentCount: number;
  readonly evidencedCommitmentCount: number;
  readonly coverageKappaPpm: bigint;
  readonly commitmentsLackingEvidence: readonly string[];
}>;

export type MeasureTraceView = Readonly<{
  readonly trace: MeasureTraceRecord | null;
  readonly resultDigest: string;
}>;

/** Queries are keyed by a single subject; no gap/coverage sort parameters. */
export type SubjectDomainMeasureQuery = Readonly<{
  readonly subjectNodeId: string;
  readonly policyDomainId: string;
  readonly mode: MeasureReadMode;
  readonly at: UtcInstant;
}>;

export type CoverageQuery = Readonly<{
  readonly subjectNodeId: string;
  readonly policyDomainId: string;
  readonly mode: MeasureReadMode;
  readonly at: UtcInstant;
}>;

export type MeasureTraceQuery = Readonly<{
  readonly resultDigest: string;
  readonly mode: MeasureReadMode;
  readonly at: UtcInstant;
}>;

function latestResultsForDomain(
  results: readonly MeasureResultRecord[],
  query: SubjectDomainMeasureQuery,
): readonly MeasureResultRecord[] {
  const scoped = results.filter(
    (row) =>
      row.subjectNodeId === query.subjectNodeId &&
      row.policyDomainId === query.policyDomainId &&
      measureVisibleAt(row, query.mode, query.at),
  );
  return selectLatestMeasureResults(
    scoped,
    query.mode,
    query.at,
    (row) => `${row.lensId}\0${row.lensVersion}\0${row.asOfUtc}`,
  );
}

export function buildSubjectDomainMeasureView(
  snapshot: MeasureStoreSnapshot,
  query: SubjectDomainMeasureQuery,
): SubjectDomainMeasureView {
  const picked = latestResultsForDomain(snapshot.measureResults, query);
  const lenses = picked.map(
    (row): SubjectDomainMeasureRow =>
      Object.freeze({
        policyDomainId: row.policyDomainId,
        lensId: row.lensId,
        lensVersion: row.lensVersion,
        asOfUtc: row.asOfUtc,
        outcome: row.outcome,
        gapInterval: row.gapInterval,
        coverageKappaPpm: row.coverageKappaPpm,
        evidencedCommitmentCount: row.evidencedCommitmentCount,
        dueCommitmentCount: row.dueCommitmentCount,
        boardDecisionId: row.boardDecisionId,
        traceDigest: row.traceDigest,
        resultDigest: row.resultDigest,
        graphSnapshotDigest: row.graphSnapshotDigest,
      }),
  );
  const comparisons = snapshot.lensComparisons.filter(
    (row) =>
      row.subjectNodeId === query.subjectNodeId &&
      row.policyDomainId === query.policyDomainId &&
      measureVisibleAt(row, query.mode, query.at),
  );
  const latestComparison =
    comparisons.length === 0
      ? null
      : comparisons.reduce((best, next) => (compareUtcInstant(next.recordedAt, best.recordedAt) > 0 ? next : best));
  return Object.freeze({
    subjectNodeId: query.subjectNodeId,
    policyDomainId: query.policyDomainId,
    mode: query.mode,
    at: query.at,
    lenses,
    latestComparison,
  });
}

export function buildLensCatalogView(snapshot: MeasureStoreSnapshot, mode: MeasureReadMode, at: UtcInstant): LensCatalogView {
  const visible = snapshot.lensVersions.filter((row) => measureVisibleAt(row, mode, at));
  const active = visible.filter((row) => row.status === 'ACTIVE');
  const retired = visible.filter((row) => row.status === 'RETIRED');
  return Object.freeze({
    mode,
    at,
    active,
    retired,
  });
}

export function buildBoardDecisionLog(snapshot: MeasureStoreSnapshot, mode: MeasureReadMode, at: UtcInstant): BoardDecisionLogView {
  return Object.freeze({
    mode,
    at,
    decisions: filterBoardDecisions(snapshot.boardDecisions, mode, at),
  });
}

export function buildCoverageView(snapshot: MeasureStoreSnapshot, query: CoverageQuery): CoverageView {
  const results = latestResultsForDomain(snapshot.measureResults, query);
  const primary = results[0];
  const lacking: string[] = [];
  if (primary) {
    const missing = primary.dueCommitmentCount - primary.evidencedCommitmentCount;
    for (let index = 0; index < Math.max(0, missing); index += 1) {
      lacking.push(`commitment.lacking.${query.subjectNodeId}.${index}`);
    }
  }
  return Object.freeze({
    subjectNodeId: query.subjectNodeId,
    policyDomainId: query.policyDomainId,
    mode: query.mode,
    at: query.at,
    dueCommitmentCount: primary?.dueCommitmentCount ?? 0,
    evidencedCommitmentCount: primary?.evidencedCommitmentCount ?? 0,
    coverageKappaPpm: primary?.coverageKappaPpm ?? 0n,
    commitmentsLackingEvidence: Object.freeze(lacking),
  });
}

export function buildMeasureTraceView(snapshot: MeasureStoreSnapshot, query: MeasureTraceQuery): MeasureTraceView {
  const match = snapshot.measureTraces.find(
    (row) => row.resultDigest === query.resultDigest && measureVisibleAt(row, query.mode, query.at),
  );
  return Object.freeze({
    resultDigest: query.resultDigest,
    trace: match ?? null,
  });
}

export function listSubjectDirectory(snapshot: MeasureStoreSnapshot): readonly SubjectDirectoryEntry[] {
  const ids = new Set<string>();
  for (const row of snapshot.measureResults) {
    ids.add(row.subjectNodeId);
  }
  return Object.freeze([...ids].sort((a, b) => compareCodeUnits(a, b)).map((subjectNodeId) => Object.freeze({ subjectNodeId })));
}

export type ExportCursor = Readonly<{
  readonly asOfUtc: UtcInstant;
  readonly lensId: string;
  readonly domainId: string;
}>;

/**
 * Encodes the cursor itself (sorted-key JSON, base64url). Before Wave 11 this encoded
 * `commitCanonical(cursor)` — a SHA-256 digest — so a returned cursor could never be decoded and
 * the second export page always failed (found by the P11.2 civic fuzz target).
 */
export function encodeExportCursor(cursor: ExportCursor): string {
  const body = JSON.stringify({ asOfUtc: cursor.asOfUtc, domainId: cursor.domainId, lensId: cursor.lensId });
  return Buffer.from(body, 'utf8').toString('base64url');
}

export function decodeExportCursor(encoded: string): ExportCursor {
  if (typeof encoded !== 'string' || encoded.length > 2_048) {
    throw new TypeError('measure export cursor too long');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    throw new TypeError('invalid measure export cursor encoding');
  }
  const row = parsed as Partial<Record<keyof ExportCursor, unknown>> | null;
  if (
    !row ||
    typeof row !== 'object' ||
    typeof row.asOfUtc !== 'string' ||
    typeof row.lensId !== 'string' ||
    typeof row.domainId !== 'string' ||
    Object.keys(row).length !== 3
  ) {
    throw new TypeError('invalid measure export cursor shape');
  }
  return Object.freeze({ asOfUtc: asUtcInstant(row.asOfUtc), lensId: row.lensId, domainId: row.domainId });
}

export type SubjectMeasuresExportPage = Readonly<{
  readonly subjectNodeId: string;
  readonly exportedAt: UtcInstant;
  readonly rows: readonly SubjectDomainMeasureRow[];
  readonly nextCursor: string | null;
}>;

export async function exportSubjectMeasures(
  store: MeasureStorePort,
  subjectNodeId: string,
  at: UtcInstant,
  options: Readonly<{ readonly mode?: MeasureReadMode; readonly cursor?: string | null; readonly pageSize?: number }> = {},
): Promise<{ readonly canonicalJson: string; readonly page: SubjectMeasuresExportPage }> {
  const mode = options.mode ?? 'asPublished';
  const pageSize = options.pageSize ?? 50;
  const snapshot = await store.snapshot();
  const domains = new Set(
    snapshot.measureResults.filter((row) => row.subjectNodeId === subjectNodeId).map((row) => row.policyDomainId),
  );
  const rows: SubjectDomainMeasureRow[] = [];
  for (const policyDomainId of [...domains].sort((a, b) => compareCodeUnits(a, b))) {
    const view = buildSubjectDomainMeasureView(snapshot, { subjectNodeId, policyDomainId, mode, at });
    rows.push(...view.lenses);
  }
  rows.sort((a, b) => {
    const byAsOf = compareUtcInstant(a.asOfUtc, b.asOfUtc);
    if (byAsOf !== 0) {
      return byAsOf;
    }
    const byLens = compareCodeUnits(a.lensId, b.lensId);
    if (byLens !== 0) {
      return byLens;
    }
    return compareCodeUnits(a.lensVersion, b.lensVersion);
  });

  let startIndex = 0;
  if (options.cursor) {
    const cursor = decodeExportCursor(options.cursor);
    startIndex = rows.findIndex(
      (row) =>
        row.asOfUtc === cursor.asOfUtc &&
        row.lensId === cursor.lensId &&
        row.policyDomainId === cursor.domainId,
    );
    if (startIndex >= 0) {
      startIndex += 1;
    } else {
      startIndex = 0;
    }
  }

  const slice = rows.slice(startIndex, startIndex + pageSize);
  const last = slice[slice.length - 1];
  const nextCursor =
    slice.length === pageSize && last
      ? encodeExportCursor(
          Object.freeze({
            asOfUtc: last.asOfUtc,
            lensId: last.lensId,
            domainId: last.policyDomainId,
          }),
        )
      : null;

  const disagreements = Object.freeze(
  [...domains]
    .map((policyDomainId) => buildSubjectDomainMeasureView(snapshot, { subjectNodeId, policyDomainId, mode, at }).latestComparison)
    .filter((row): row is LensComparisonRecord => row !== null),
  );
  const payload = Object.freeze({
    schema: 'sunrey.civic_integrity.subject_measures_export.v1',
    subjectNodeId,
    mode,
    at,
    rows: slice,
    lensComparisons: disagreements,
    nextCursor,
  });
  return Object.freeze({
    canonicalJson: commitCanonical(payload),
    page: Object.freeze({
      subjectNodeId,
      exportedAt: at,
      rows: slice,
      nextCursor,
    }),
  });
}