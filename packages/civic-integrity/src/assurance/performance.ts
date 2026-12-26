import { digestCipApiEnvelope } from '../api/envelope.ts';
import { buildSimulationCivicEventLog } from '../integrity-read/event-log-fixture.ts';
import { buildIntegrityExportChunk, decodeIntegrityExportCursor } from '../integrity-read/export.ts';
import {
  loadIntegrityFixtureCatalog,
  type IntegrityFixtureCatalog,
} from '../integrity-read/fixture-catalog.ts';
import { rebuildCivicEvidenceFromAnchors } from '../evidence/rebuild.ts';
import { createInMemorySnapshotStore } from '../evidence/snapshot.ts';
import { rebuildAsOf } from '../verifiers/index.ts';
import { computeClaimEngineBatchRoot } from '../claim-engine/replay.ts';
import { civicRecordDigest } from '../codec/hash.ts';
import { stableAssuranceJson } from './canonical-json.ts';

export const SKYREY_CIVIC_PERFORMANCE_REPORT_SCHEMA = 'skyrey.assurance.performance_report.v1' as const;

/** Generous simulation go/no-go ceilings (engineering measurement, not an SLA). */
export const SKYREY_CIVIC_GO_NO_GO_THRESHOLDS_MS = Object.freeze({
  evidence_rebuild_p99: 5_000,
  integrity_export_rebuild_p99: 5_000,
  claim_engine_replay_p99: 5_000,
  event_envelope_digest_p99: 5_000,
});

export type SkyreyCivicLatencySample = Readonly<{
  readonly name: string;
  readonly iterations: number;
  readonly minMs: number;
  readonly maxMs: number;
  readonly meanMs: number;
  readonly p99Ms: number;
}>;

export type SkyreyCivicGoNoGoRow = Readonly<{
  readonly metric: string;
  readonly thresholdMs: number;
  readonly observedMs: number;
  readonly pass: boolean;
}>;

export type SkyreyCivicPerformanceReportV1 = Readonly<{
  readonly schemaVersion: typeof SKYREY_CIVIC_PERFORMANCE_REPORT_SCHEMA;
  readonly suite: 'simulation';
  readonly productionSlaClaimed: false;
  readonly goNoGo: readonly SkyreyCivicGoNoGoRow[];
  readonly cases: readonly SkyreyCivicLatencySample[];
  readonly reportDigest: string;
  readonly runMetadata?: Readonly<{
    readonly measuredAtUtc: string;
    readonly nodeVersion: string;
  }>;
}>;

function summarizeMs(samples: readonly number[]): Omit<SkyreyCivicLatencySample, 'name' | 'iterations'> {
  const sorted = [...samples].sort((left, right) => left - right);
  const count = sorted.length;
  const sum = sorted.reduce((acc, value) => acc + value, 0);
  const mean = count === 0 ? 0 : sum / count;
  const p99 = count === 0 ? 0 : sorted[Math.max(0, Math.ceil(0.99 * count) - 1)] ?? 0;
  return Object.freeze({
    minMs: sorted[0] ?? 0,
    maxMs: sorted[count - 1] ?? 0,
    meanMs: mean,
    p99Ms: p99,
  });
}

function ms(fn: () => void | Promise<void>): Promise<number> {
  const started = process.hrtime.bigint();
  return Promise.resolve(fn()).then(() => Number(process.hrtime.bigint() - started) / 1_000_000);
}

async function bench(name: string, iterations: number, fn: () => void | Promise<void>): Promise<SkyreyCivicLatencySample> {
  const samples: number[] = [];
  for (let i = 0; i < iterations; i += 1) {
    samples.push(await ms(fn));
  }
  return Object.freeze({ name, iterations, ...summarizeMs(samples) });
}

function fullIntegrityExportNdjson(catalog: IntegrityFixtureCatalog): string {
  const parts: string[] = [];
  let cursor: string | undefined;
  do {
    const chunk =
      cursor === undefined ? buildIntegrityExportChunk({ catalog }) : buildIntegrityExportChunk({ catalog, cursor });
    parts.push(chunk.ndjson);
    cursor = chunk.nextCursor ?? undefined;
    if (cursor) {
      decodeIntegrityExportCursor(cursor);
    }
  } while (cursor !== undefined);
  return parts.join('');
}

export async function measureSkyreyCivicPerformance(input: {
  readonly iterations?: number;
  readonly includeRunMetadata?: boolean;
  readonly catalog?: IntegrityFixtureCatalog;
} = {}): Promise<SkyreyCivicPerformanceReportV1> {
  const iterations = input.iterations ?? 5;
  const catalog = input.catalog ?? (await loadIntegrityFixtureCatalog());
  const evidence = catalog.claimPipeline.evidence;
  const snapshotOnly = createInMemorySnapshotStore();
  for (const digest of evidence.snapshotStore.listDigests()) {
    const bytes = evidence.snapshotStore.get(digest);
    if (bytes) {
      snapshotOnly.put(digest, bytes);
    }
  }
  const exportNdjson = fullIntegrityExportNdjson(catalog);

  const cases = await Promise.all([
    bench('evidence_rebuild', iterations, () => {
      rebuildCivicEvidenceFromAnchors({
        snapshotStore: snapshotOnly,
        anchoredBatches: evidence.anchoredBatches,
        vaultRecords: evidence.vault.list(),
      });
    }),
    bench('integrity_export_rebuild', iterations, () => {
      const rebuilt = rebuildAsOf(exportNdjson);
      if (!rebuilt.ok) {
        throw new Error(rebuilt.reason);
      }
    }),
    bench('claim_engine_replay', iterations, () => {
      const { batchRoot } = computeClaimEngineBatchRoot(
        catalog.claimPipeline.anchoredBatch.batchId,
        catalog.claimPipeline.records,
      );
      if (batchRoot !== catalog.claimPipeline.anchoredBatch.batchRoot) {
        throw new Error('claim engine batch root mismatch');
      }
    }),
    bench('event_envelope_digest', iterations, async () => {
      const log = await buildSimulationCivicEventLog();
      for (const event of log.replay()) {
        const { envelopeDigest, ...rest } = event;
        if (digestCipApiEnvelope(rest) !== envelopeDigest) {
          throw new Error('envelope digest mismatch');
        }
      }
    }),
  ]);

  const thresholdByName: Record<string, number> = {
    evidence_rebuild: SKYREY_CIVIC_GO_NO_GO_THRESHOLDS_MS.evidence_rebuild_p99,
    integrity_export_rebuild: SKYREY_CIVIC_GO_NO_GO_THRESHOLDS_MS.integrity_export_rebuild_p99,
    claim_engine_replay: SKYREY_CIVIC_GO_NO_GO_THRESHOLDS_MS.claim_engine_replay_p99,
    event_envelope_digest: SKYREY_CIVIC_GO_NO_GO_THRESHOLDS_MS.event_envelope_digest_p99,
  };

  const goNoGo = Object.freeze(
    cases.map((row) => {
      const thresholdMs = thresholdByName[row.name] ?? 10_000;
      const observedMs = row.p99Ms;
      return Object.freeze({
        metric: row.name,
        thresholdMs,
        observedMs,
        pass: observedMs <= thresholdMs,
      });
    }),
  );

  const digestBody = Object.freeze({
    schemaVersion: SKYREY_CIVIC_PERFORMANCE_REPORT_SCHEMA,
    suite: 'simulation' as const,
    productionSlaClaimed: false as const,
    iterations,
    thresholds: SKYREY_CIVIC_GO_NO_GO_THRESHOLDS_MS,
    caseNames: Object.freeze(cases.map((row) => row.name).sort()),
  });

  const reportDigest = civicRecordDigest(
    'sunrey/civic/performance_report/v1',
    JSON.parse(stableAssuranceJson(digestBody)),
  );

  const body = Object.freeze({
    schemaVersion: SKYREY_CIVIC_PERFORMANCE_REPORT_SCHEMA,
    suite: 'simulation' as const,
    productionSlaClaimed: false as const,
    goNoGo,
    cases,
  });

  return Object.freeze({
    ...body,
    reportDigest,
    ...(input.includeRunMetadata
      ? {
          runMetadata: Object.freeze({
            measuredAtUtc: new Date().toISOString(),
            nodeVersion: process.version,
          }),
        }
      : {}),
  });
}