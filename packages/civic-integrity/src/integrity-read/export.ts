import { compareCodeUnits } from '../verification/fixed.ts';
import { civicRecordDigest } from '../codec/hash.ts';
import { queryCegEdges, queryCegNodes } from '../graph/query.ts';
import type { UtcInstant } from '@solstice/domain';

import type { IntegrityFixtureCatalog } from './fixture-catalog.ts';
import { DEFAULT_INTEGRITY_AS_OF, parseGraphMode, parseIntegrityAsOf } from './request.ts';
import { assertCipCursorWithinBounds } from '../api/input-bounds.ts';

export const CIVIC_INTEGRITY_EXPORT_MANIFEST_SCHEMA = 'sunrey.civic_integrity.export_manifest.v1' as const;
export const CIVIC_INTEGRITY_EXPORT_RECORD_SCHEMA = 'sunrey.civic_integrity.export_record.v1' as const;
const EXPORT_MANIFEST_DOMAIN = 'sunrey/civic/integrity_export_manifest/v1' as const;
const EXPORT_RECORD_DOMAIN = 'sunrey/civic/integrity_export_record/v1' as const;

export const INTEGRITY_EXPORT_PAGE_SIZE = 64;

function stableExportJson(value: unknown): string {
  return JSON.stringify(value, (_key, nested) => (typeof nested === 'bigint' ? nested.toString() : nested));
}


/**
 * Record digest binds the kind, the as-of instant and the full payload, so a verifier holding the
 * export can detect any change to any record (P9.8 rebuildAsOf). Canonical JSON renders bigints as
 * decimal strings, so the digest recomputes identically from the parsed NDJSON.
 */
export function exportRecordDigest(kind: string, payload: unknown, asOf: string): string {
  return civicRecordDigest(EXPORT_RECORD_DOMAIN, { kind, asOf, payload: payload as Record<string, unknown> });
}

export function exportManifestDigest(asOf: string, recordDigests: readonly string[]): string {
  return civicRecordDigest(EXPORT_MANIFEST_DOMAIN, { asOf, recordDigests: [...recordDigests] });
}

export type IntegrityExportCursor = Readonly<{
  readonly offset: number;
}>;

export type IntegrityExportRecordLine = Readonly<{
  readonly digest: string;
  readonly kind: string;
  readonly payload: unknown;
}>;

export type IntegrityExportChunk = Readonly<{
  readonly manifestDigest: string;
  readonly asOf: UtcInstant;
  readonly ndjson: string;
  readonly nextCursor: string | null;
  readonly recordCount: number;
}>;

function encodeCursor(cursor: IntegrityExportCursor): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

export function decodeIntegrityExportCursor(raw: string | undefined): IntegrityExportCursor {
  if (!raw) {
    return Object.freeze({ offset: 0 });
  }
  assertCipCursorWithinBounds(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    throw new TypeError('invalid export cursor encoding');
  }
  const offset = (parsed as { offset?: unknown } | null)?.offset;
  if (typeof offset !== 'number' || offset < 0 || !Number.isSafeInteger(offset)) {
    // A malformed cursor is refused; it never silently restarts the export from offset 0.
    throw new TypeError('invalid export cursor');
  }
  return Object.freeze({ offset });
}

function collectExportLines(catalog: IntegrityFixtureCatalog, asOf: UtcInstant): readonly IntegrityExportRecordLine[] {
  const graphMode = parseGraphMode('asKnown');
  const nodes = Object.freeze([...catalog.claimPipeline.evidence.graph.nodes.nodes.values()]);
  const edges = Object.freeze([...catalog.claimPipeline.evidence.graph.edges.edges.values()]);
  const visibleNodes = queryCegNodes(nodes, graphMode, asOf);
  const visibleEdges = queryCegEdges(edges, graphMode, asOf);
  const lines: IntegrityExportRecordLine[] = [];

  for (const node of visibleNodes) {
    const digest = exportRecordDigest('graph_node', node, asOf);
    lines.push(Object.freeze({ digest, kind: 'graph_node', payload: node }));
  }
  for (const edge of visibleEdges) {
    const digest = exportRecordDigest('graph_edge', edge, asOf);
    lines.push(Object.freeze({ digest, kind: 'graph_edge', payload: edge }));
  }
  for (const source of catalog.sources) {
    const digest = exportRecordDigest('source_admission', source, asOf);
    lines.push(Object.freeze({ digest, kind: 'source_admission', payload: source }));
  }
  for (const batch of catalog.claimPipeline.evidence.anchoredBatches) {
    const digest = exportRecordDigest('evidence_batch', batch, asOf);
    lines.push(Object.freeze({ digest, kind: 'evidence_batch', payload: batch }));
  }
  for (const record of catalog.claimPipeline.records) {
    const digest = exportRecordDigest('claim_engine_record', record, asOf);
    lines.push(Object.freeze({ digest, kind: 'claim_engine_record', payload: record }));
  }

  return Object.freeze(
    lines.sort((left, right) => compareCodeUnits(left.digest, right.digest)),
  );
}

export function buildIntegrityExportChunk(input: {
  readonly catalog: IntegrityFixtureCatalog;
  readonly asOf?: string;
  readonly cursor?: string;
  readonly pageSize?: number;
}): IntegrityExportChunk {
  const asOf = input.asOf ? parseIntegrityAsOf(input.asOf) : parseIntegrityAsOf(DEFAULT_INTEGRITY_AS_OF);
  const cursor = decodeIntegrityExportCursor(input.cursor);
  const pageSize = input.pageSize ?? INTEGRITY_EXPORT_PAGE_SIZE;
  const allLines = collectExportLines(input.catalog, asOf);
  const manifestDigest = exportManifestDigest(asOf, allLines.map((line) => line.digest));
  const slice = allLines.slice(cursor.offset, cursor.offset + pageSize);
  const ndjsonLines = [
    stableExportJson(
      Object.freeze({
        schema: CIVIC_INTEGRITY_EXPORT_MANIFEST_SCHEMA,
        manifestDigest,
        asOf,
        recordCount: allLines.length,
      }),
    ),
    ...slice.map((line) =>
      stableExportJson(
        Object.freeze({
          schema: CIVIC_INTEGRITY_EXPORT_RECORD_SCHEMA,
          digest: line.digest,
          kind: line.kind,
          payload: line.payload,
        }),
      ),
    ),
  ];
  const nextOffset = cursor.offset + slice.length;
  const nextCursor = nextOffset < allLines.length ? encodeCursor(Object.freeze({ offset: nextOffset })) : null;
  return Object.freeze({
    manifestDigest,
    asOf,
    ndjson: `${ndjsonLines.join('\n')}\n`,
    nextCursor,
    recordCount: allLines.length,
  });
}