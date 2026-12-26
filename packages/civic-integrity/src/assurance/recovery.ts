import { createHash } from 'node:crypto';

import type { EvidenceRecord } from '@solstice/evidence';

import { computeClaimEngineBatchRoot } from '../claim-engine/replay.ts';
import type { CivicAnchoredClaimProposalBatch } from '../claim-engine/batch.ts';
import { civicRecordDigest } from '../codec/hash.ts';
import {
  buildIntegrityExportChunk,
  decodeIntegrityExportCursor,
  exportManifestDigest,
  exportRecordDigest,
} from '../integrity-read/export.ts';
import { loadIntegrityFixtureCatalog, type IntegrityFixtureCatalog } from '../integrity-read/fixture-catalog.ts';
import { digestCipApiEnvelope, type CipApiEnvelope } from '../api/envelope.ts';
import { CivicEventLog, type CivicCanonicalRecordEvent } from '../api/events/civic-event-stream.ts';
import { buildSimulationCivicEventLog } from '../integrity-read/event-log-fixture.ts';
import { graphDigestsAtTimes, rebuildCivicEvidenceFromAnchors } from '../evidence/rebuild.ts';
import type { CivicAnchoredEvidenceBatch } from '../evidence/anchor.ts';
import { createInMemorySnapshotStore, type SnapshotStore } from '../evidence/snapshot.ts';
import { rebuildAsOf } from '../verifiers/index.ts';
import { compareCodeUnits } from '../verification/fixed.ts';
import { asUtcInstant } from '@solstice/domain';
import { generateHybridKemKeyPair, shamirSplitGf256 } from '@solstice/security';

import { openPrivacyBlob, sealPrivacyBlob } from '../privacy/sealed-state.ts';
import { combineRemainingShares, testimonyKeyRecoverable } from '../testimony/recovery.ts';
import { stableAssuranceJson } from './canonical-json.ts';

export const CIVIC_DURABLE_SNAPSHOT_SCHEMA = 'cip.assurance.durable_snapshot.v1' as const;

export type CivicDurableSnapshotV1 = Readonly<{
  readonly schemaVersion: typeof CIVIC_DURABLE_SNAPSHOT_SCHEMA;
  readonly evidenceVaultRecords: readonly EvidenceRecord[];
  readonly claimVaultRecords: readonly EvidenceRecord[];
  readonly integrityExportNdjson: string;
  readonly anchoredEvidenceBatches: readonly CivicAnchoredEvidenceBatch[];
  readonly anchoredClaimBatch: CivicAnchoredClaimProposalBatch;
  readonly graphDigestChecks: readonly Readonly<{ readonly atUtc: string; readonly expectedDigest: string }>[];
  readonly snapshotDigests: readonly string[];
}>;

export type CivicRebuildResultV1 = Readonly<{
  readonly ok: boolean;
  readonly stateDigest: string;
  readonly exportManifestDigest: string;
  readonly evidenceBatchRoots: Readonly<Record<string, string>>;
  readonly claimBatchRoot: string;
  readonly graphDigestMatches: readonly Readonly<{ readonly atUtc: string; readonly pass: boolean }>[];
}>;

export type CivicCorruptionFindingV1 = Readonly<{
  readonly recordId: string;
  readonly kind: string;
  readonly expectedDigest: string;
  readonly storedDigest: string;
}>;

export type CivicPersistedRowV1 = Readonly<{
  readonly recordId: string;
  readonly kind: string;
  readonly payload: unknown;
  readonly storedDigest: string;
  readonly asOfUtc: string;
}>;

function fullIntegrityExportNdjson(catalog: IntegrityFixtureCatalog): string {
  const parts: string[] = [];
  let cursor: string | undefined;
  do {
    const chunk = buildIntegrityExportChunk({ catalog, cursor });
    parts.push(chunk.ndjson);
    cursor = chunk.nextCursor ?? undefined;
    if (cursor) {
      decodeIntegrityExportCursor(cursor);
    }
  } while (cursor !== undefined);
  return parts.join('');
}

export async function captureCivicDurableSnapshot(
  catalogInput?: IntegrityFixtureCatalog,
): Promise<CivicDurableSnapshotV1> {
  const catalog = catalogInput ?? (await loadIntegrityFixtureCatalog());
  const evidence = catalog.claimPipeline.evidence;
  const graphDigestChecks = [...evidence.graphDigests.entries()]
    .sort(([left], [right]) => compareCodeUnits(left, right))
    .map(([atUtc, expectedDigest]) => Object.freeze({ atUtc, expectedDigest }));

  return Object.freeze({
    schemaVersion: CIVIC_DURABLE_SNAPSHOT_SCHEMA,
    evidenceVaultRecords: Object.freeze([...evidence.vault.list()]),
    claimVaultRecords: Object.freeze([...catalog.claimPipeline.vault.list()]),
    integrityExportNdjson: fullIntegrityExportNdjson(catalog),
    anchoredEvidenceBatches: evidence.anchoredBatches,
    anchoredClaimBatch: catalog.claimPipeline.anchoredBatch,
    graphDigestChecks,
    snapshotDigests: Object.freeze([...evidence.snapshotStore.listDigests()].sort(compareCodeUnits)),
  });
}

function hydrateSnapshotStore(durable: CivicDurableSnapshotV1, catalog: IntegrityFixtureCatalog): SnapshotStore {
  const store = createInMemorySnapshotStore();
  const evidence = catalog.claimPipeline.evidence;
  for (const digest of durable.snapshotDigests) {
    const bytes = evidence.snapshotStore.get(digest);
    if (!bytes) {
      throw new Error(`missing snapshot bytes for ${digest}`);
    }
    store.put(digest, bytes);
  }
  return store;
}

/** Full civic PostgreSQL-equivalent rebuild from Evidence Vault, snapshots, export, and anchors. */
export async function rebuildCivicStoreAfterDbLoss(input: {
  readonly durable: CivicDurableSnapshotV1;
  readonly catalog?: IntegrityFixtureCatalog;
}): Promise<CivicRebuildResultV1> {
  const catalog = input.catalog ?? (await loadIntegrityFixtureCatalog());
  const snapshotStore = hydrateSnapshotStore(input.durable, catalog);

  const rebuilt = rebuildCivicEvidenceFromAnchors({
    snapshotStore,
    anchoredBatches: input.durable.anchoredEvidenceBatches,
    vaultRecords: input.durable.evidenceVaultRecords,
  });

  const graphDigestMatches = input.durable.graphDigestChecks.map((row) => {
    const actual = graphDigestsAtTimes(rebuilt.graph, [asUtcInstant(row.atUtc)]).get(row.atUtc);
    return Object.freeze({ atUtc: row.atUtc, pass: actual === row.expectedDigest });
  });
  if (graphDigestMatches.some((row) => !row.pass)) {
    throw new Error('graph snapshot digest mismatch after rebuild');
  }

  const { batchRoot: claimBatchRoot } = computeClaimEngineBatchRoot(
    input.durable.anchoredClaimBatch.batchId,
    catalog.claimPipeline.records,
  );
  if (claimBatchRoot !== input.durable.anchoredClaimBatch.batchRoot) {
    throw new Error('claim batch root mismatch after rebuild');
  }

  const exportRebuild = rebuildAsOf(input.durable.integrityExportNdjson);
  if (!exportRebuild.ok || !exportRebuild.manifestDigest) {
    throw new Error(exportRebuild.reason ?? 'export rebuild failed');
  }

  const evidenceBatchRoots = Object.fromEntries(
  [...rebuilt.batchRoots.entries()].sort(([left], [right]) => compareCodeUnits(left, right)),
  );

  const stateDigest = civicRecordDigest('sunrey/civic/recovery_state/v1', {
    exportManifestDigest: exportRebuild.manifestDigest,
    claimBatchRoot,
    evidenceBatchRoots,
    graphDigests: graphDigestMatches.map((row) => Object.freeze({ atUtc: row.atUtc, digest: row.expectedDigest })),
  });

  return Object.freeze({
    ok: true,
    stateDigest,
    exportManifestDigest: exportRebuild.manifestDigest,
    evidenceBatchRoots,
    claimBatchRoot,
    graphDigestMatches,
  });
}

export function serializeCivicEventEnvelopes(events: readonly CipApiEnvelope[]): string {
  const lines = events.map((event) => stableAssuranceJson(event));
  return `${lines.join('\n')}\n`;
}

/** Replaying the fixture canonical records from sequence 0 yields byte-identical envelopes. */
export async function replayCivicEventLogFromSequenceZero(input: {
  readonly canonicalRecords: readonly CivicCanonicalRecordEvent[];
  readonly referenceLog?: CivicEventLog;
}): Promise<Readonly<{ readonly ok: boolean; readonly digest: string; readonly envelopeCount: number }>> {
  const reference = input.referenceLog ?? (await buildSimulationCivicEventLog());
  const referenceSerialized = serializeCivicEventEnvelopes(reference.replay({ fromSequence: 0n }));

  const replayLog = new CivicEventLog({ dataState: 'SIMULATION_FIXTURE', networkState: 'simulation' });
  for (const record of input.canonicalRecords) {
    replayLog.append(record);
  }
  const replaySerialized = serializeCivicEventEnvelopes(replayLog.replay({ fromSequence: 0n }));

  for (const event of replayLog.replay({ fromSequence: 0n })) {
    const { envelopeDigest, ...rest } = event;
    if (digestCipApiEnvelope(rest) !== envelopeDigest) {
      throw new Error('replayed envelope digest mismatch');
    }
  }

  const digest = createHash('sha256').update(replaySerialized, 'utf8').digest('hex');
  const referenceDigest = createHash('sha256').update(referenceSerialized, 'utf8').digest('hex');

  return Object.freeze({
    ok: replaySerialized === referenceSerialized && digest === referenceDigest,
    digest,
    envelopeCount: replayLog.size,
  });
}

export function scanCivicRecordCorruption(rows: readonly CivicPersistedRowV1[]): readonly CivicCorruptionFindingV1[] {
  const findings: CivicCorruptionFindingV1[] = [];
  for (const row of rows) {
    const expectedDigest = exportRecordDigest(row.kind, row.payload, row.asOfUtc);
    if (expectedDigest !== row.storedDigest) {
      findings.push(
        Object.freeze({
          recordId: row.recordId,
          kind: row.kind,
          expectedDigest,
          storedDigest: row.storedDigest,
        }),
      );
    }
  }
  return Object.freeze(findings.sort((left, right) => compareCodeUnits(left.recordId, right.recordId)));
}

export function corroborateExportManifest(ndjson: string): string {
  const lines = ndjson.split('\n').filter((line) => line.trim().length > 0);
  const recordDigests: string[] = [];
  let asOf = '';
  for (const line of lines) {
    const parsed = JSON.parse(line) as Record<string, unknown>;
    if (parsed.schema === 'sunrey.civic_integrity.export_manifest.v1') {
      asOf = String(parsed.asOf);
      continue;
    }
    if (parsed.digest) {
      recordDigests.push(String(parsed.digest));
    }
  }
  return exportManifestDigest(asOf, recordDigests.sort(compareCodeUnits));
}

/** Wave 7 operator-sealed privacy blob recovery through the ceremony simulation HSM path. */
export function rehearseSealedPrivacyStateRecovery(seedLabel: string): Readonly<{ readonly ok: boolean; readonly blobDigest: string }> {
  const kem = generateHybridKemKeyPair(createHash('sha256').update(seedLabel).digest());
  const blob = sealPrivacyBlob({
    blobId: 'dr-sealed-privacy',
    purpose: 'DP_SEED',
    plaintext: { fixture: seedLabel, sequence: 1 },
    recipientPublicKey: kem.publicKey,
    keyId: 'operator-privacy-seal',
    keyVersion: 1,
  });
  const opened = openPrivacyBlob<{ readonly fixture: string }>(kem.secretKey, blob);
  return Object.freeze({ ok: opened.fixture === seedLabel, blobDigest: blob.blobDigest });
}

/** Wave 10 testimony custodian loss within 3-of-5 tolerance (two shares destroyed). */
export function rehearseTestimonyCustodianLoss(secretSeed: string): Readonly<{
  readonly recoverableWithTwoLosses: boolean;
  readonly lostWithThreeLosses: boolean;
}> {
  const secret = createHash('sha256').update(secretSeed).digest();
  let coefficientCounter = 0;
  const split = shamirSplitGf256({
    threshold: 3,
    shareCount: 5,
    secret,
    randomCoefficient: (count) => {
      coefficientCounter += 1;
      return Uint8Array.from({ length: count }, (_, index) => (coefficientCounter + index) & 0xff);
    },
  });
  if (!split.ok) {
    throw new Error(split.error.message);
  }
  const sharesByIndex = new Map<number, Uint8Array>();
  for (const share of split.value) {
    sharesByIndex.set(share.shareIndex, share.shareBytes);
  }
  const twoLost = new Set([1, 5]);
  const recoverable = combineRemainingShares({
    thresholdShares: 3,
    totalShares: 5,
    sharesByIndex,
    destroyedShareIndexes: twoLost,
  });
  const threeLost = new Set([1, 2, 3]);
  const lost = combineRemainingShares({
    thresholdShares: 3,
    totalShares: 5,
    sharesByIndex,
    destroyedShareIndexes: threeLost,
  });
  return Object.freeze({
    recoverableWithTwoLosses: recoverable !== null && testimonyKeyRecoverable({
      thresholdShares: 3,
      destroyedShareIndexes: twoLost,
      totalShares: 5,
    }),
    lostWithThreeLosses: lost === null && !testimonyKeyRecoverable({
      thresholdShares: 3,
      destroyedShareIndexes: threeLost,
      totalShares: 5,
    }),
  });
}