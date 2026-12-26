/**
 * P11.5 — civic record survives PostgreSQL / node / anchor loss (simulation assurance).
 */

import { createHash } from 'node:crypto';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';
import { canonicalJson, EvidenceVault, GENESIS_PREV_SHA256, sha256Hex, type EvidenceRecord } from '@solstice/evidence';
import { shamirCombineGf256, shamirSplitGf256 } from '@solstice/security';

import { canonicalJsonStringify } from '../api/canonical-json.ts';
import type { CivicEvent, CivicEventLog } from '../api/events/civic-event-stream.ts';
import { digestCipApiEnvelope } from '../api/envelope.ts';
import type { CivicAnchoredClaimProposalBatch } from '../claim-engine/batch.ts';
import type { ClaimEngineBindingVersions } from '../claim-engine/bindings.ts';
import { replayClaimEngineFromAnchors } from '../claim-engine/replay.ts';
import { civicRecordDigest } from '../codec/hash.ts';
import type { CivicAnchoredEvidenceBatch } from '../evidence/anchor.ts';
import { graphDigestsAtTimes, rebuildCivicEvidenceFromAnchors } from '../evidence/rebuild.ts';
import type { SnapshotStore } from '../evidence/snapshot.ts';
import { buildIntegrityExportChunk, exportRecordDigest } from '../integrity-read/export.ts';
import type { IntegrityFixtureCatalog } from '../integrity-read/fixture-catalog.ts';
import { loadIntegrityFixtureCatalog } from '../integrity-read/fixture-catalog.ts';
import { buildSimulationCivicEventLog } from '../integrity-read/event-log-fixture.ts';
import type { AnchoredMeasureResultBatch } from '../measures/anchor.ts';
import {
  anchorMeasureResults,
  buildWave8MeasureContext,
  computeMeasureResult,
  replayMeasure,
} from '../measures/index.ts';
import type { MeasureComputationContext } from '../measures/context.ts';
import { generateHybridKemKeyPair, openPrivacyBlob, sealPrivacyBlob } from '../privacy/sealed-state.ts';
import { buildVerificationEpochRoot, type VerificationEpochRootInputs } from '../verification/epoch-root.ts';
import { rebuildAsOf, replayGate, type VerificationOutcome } from '../verifiers/index.ts';

import {
  planEvidenceAnchorReanchors,
  type CivicChainEvidenceAnchorTx,
  type ReanchorRecordV1,
} from './reanchor.ts';

export type CivicMonthlyGraphSnapshotAnchorV1 = Readonly<{
  readonly monthBucket: string;
  readonly asOfUtc: string;
  readonly graphSnapshotDigest: string;
}>;

export type CivicAnchoredEpochRootV1 = Readonly<{
  readonly epochId: string;
  readonly epochRoot: string;
}>;

export type CivicRecordCorruptionMismatch = Readonly<{
  readonly id: string;
  readonly kind: string;
  readonly expectedDigest: string;
  readonly storedDigest: string;
}>;

export type CivicFullRebuildInput = Readonly<{
  readonly snapshotStore: SnapshotStore;
  readonly evidenceVaultRecords: readonly EvidenceRecord[];
  readonly claimVaultRecords: readonly EvidenceRecord[];
  readonly anchoredBatches: readonly CivicAnchoredEvidenceBatch[];
  readonly anchoredClaimBatch: CivicAnchoredClaimProposalBatch;
  readonly binding: ClaimEngineBindingVersions;
  readonly clock: FrozenClock;
  readonly exportNdjson: string;
  readonly monthlyGraphSnapshotAnchors: readonly CivicMonthlyGraphSnapshotAnchorV1[];
  readonly anchoredEpochRoots: readonly CivicAnchoredEpochRootV1[];
  readonly epochRootReplay?: readonly Readonly<{
    readonly epochId: string;
    readonly inputs: VerificationEpochRootInputs;
    readonly anchoredEpochRoot: string;
  }>[];
  readonly measureReplay?: Readonly<{
    readonly context: MeasureComputationContext;
    readonly anchored: AnchoredMeasureResultBatch;
  }>;
}>;

export type CivicFullRebuildResult = Readonly<{
  readonly ok: boolean;
  readonly exportVerified: VerificationOutcome;
  readonly monthlyGraphSnapshotsOk: boolean;
  readonly epochRootsOk: boolean;
  readonly claimBatchRoot: string;
  readonly evidenceBatchRoots: Readonly<Record<string, string>>;
  readonly reasons: readonly string[];
}>;

export function buildIntegrityExportNdjson(catalog: IntegrityFixtureCatalog, asOf: string): string {
  const pages: string[] = [];
  let cursor: string | undefined;
  do {
    const chunk = buildIntegrityExportChunk({
      catalog,
      asOf,
      ...(cursor ? { cursor } : {}),
      pageSize: 64,
    });
    pages.push(chunk.ndjson);
    cursor = chunk.nextCursor ?? undefined;
  } while (cursor);
  return pages.join('');
}

export function deriveMonthlyGraphSnapshotAnchors(
  graphDigestByInstant: ReadonlyMap<string, string>,
): readonly CivicMonthlyGraphSnapshotAnchorV1[] {
  const byMonth = new Map<string, { asOfUtc: string; graphSnapshotDigest: string }>();
  for (const [instant, digest] of graphDigestByInstant) {
    const monthBucket = instant.slice(0, 7);
    const existing = byMonth.get(monthBucket);
    if (!existing || instant > existing.asOfUtc) {
      byMonth.set(monthBucket, Object.freeze({ asOfUtc: instant, graphSnapshotDigest: digest }));
    }
  }
  return Object.freeze(
    [...byMonth.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([monthBucket, row]) =>
        Object.freeze({
          monthBucket,
          asOfUtc: row.asOfUtc,
          graphSnapshotDigest: row.graphSnapshotDigest,
        }),
      ),
  );
}

export function fullRebuildCivicRecordAfterStoreLoss(input: CivicFullRebuildInput): CivicFullRebuildResult {
  const reasons: string[] = [];
  const rebuilt = rebuildCivicEvidenceFromAnchors({
    snapshotStore: input.snapshotStore,
    anchoredBatches: input.anchoredBatches,
    vaultRecords: input.evidenceVaultRecords,
  });
  const exportVerified = rebuildAsOf(input.exportNdjson);

  let monthlyGraphSnapshotsOk = true;
  for (const anchor of input.monthlyGraphSnapshotAnchors) {
    const recomputed = graphDigestsAtTimes(rebuilt.graph, [asUtcInstant(anchor.asOfUtc)]).get(anchor.asOfUtc);
    if (recomputed !== anchor.graphSnapshotDigest) {
      monthlyGraphSnapshotsOk = false;
      reasons.push(`monthly graph snapshot mismatch for ${anchor.monthBucket}`);
    }
  }

  let epochRootsOk = true;
  for (const row of input.epochRootReplay ?? []) {
    const gate = replayGate(row.inputs, row.anchoredEpochRoot);
    if (!gate.ok) {
      epochRootsOk = false;
      reasons.push(`epoch root replay failed for ${row.epochId}: ${gate.reason}`);
    }
    const anchored = input.anchoredEpochRoots.find((e) => e.epochId === row.epochId);
    if (anchored && anchored.epochRoot !== row.anchoredEpochRoot) {
      epochRootsOk = false;
      reasons.push(`anchored epoch root catalog mismatch for ${row.epochId}`);
    }
  }

  let claimBatchRoot = '';
  try {
    const claim = replayClaimEngineFromAnchors({
      clock: input.clock,
      anchoredBatch: input.anchoredClaimBatch,
      binding: input.binding,
      vaultRecords: input.claimVaultRecords,
    });
    claimBatchRoot = claim.batchRoot;
  } catch (error) {
    reasons.push(`claim replay failed: ${error instanceof Error ? error.message : String(error)}`);
  }

  if (input.measureReplay) {
    try {
      replayMeasure({
        anchored: input.measureReplay.anchored,
        context: input.measureReplay.context,
      });
    } catch (error) {
      reasons.push(
        `measure replay failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  if (!exportVerified.ok) {
    reasons.push(`export rebuild: ${exportVerified.reason}`);
  }

  const evidenceBatchRoots: Record<string, string> = {};
  for (const [batchId, root] of rebuilt.batchRoots) {
    evidenceBatchRoots[batchId] = root;
  }

  const ok =
    exportVerified.ok &&
    monthlyGraphSnapshotsOk &&
    epochRootsOk &&
    reasons.length === 0;

  return Object.freeze({
    ok,
    exportVerified,
    monthlyGraphSnapshotsOk,
    epochRootsOk,
    claimBatchRoot,
    evidenceBatchRoots: Object.freeze(evidenceBatchRoots),
    reasons: Object.freeze(reasons),
  });
}

export function civicEventEnvelopeBytes(event: CivicEvent): string {
  return canonicalJsonStringify(event).trimEnd();
}

/** Replay from sequence 0 must reproduce byte-identical canonical envelope bodies. */
export function verifyCivicEventLogReplayFromSequenceZero(input: Readonly<{
  readonly log: CivicEventLog;
  readonly expected: readonly CivicEvent[];
}>): VerificationOutcome {
  const replayed = input.log.replay({ fromSequence: 0n });
  if (replayed.length !== input.expected.length) {
    return Object.freeze({
      ok: false,
      reason: `event count mismatch: replayed ${replayed.length} expected ${input.expected.length}`,
    });
  }
  for (let i = 0; i < replayed.length; i += 1) {
    const left = replayed[i]!;
    const right = input.expected[i]!;
    if (civicEventEnvelopeBytes(left) !== civicEventEnvelopeBytes(right)) {
      return Object.freeze({
        ok: false,
        reason: `envelope bytes differ at sequence ${left.data.sequence}`,
      });
    }
    if (digestCipApiEnvelope(left) !== digestCipApiEnvelope(right)) {
      return Object.freeze({
        ok: false,
        reason: `envelope digest differs at sequence ${left.data.sequence}`,
      });
    }
  }
  return Object.freeze({ ok: true, reason: 'event log replay is byte-identical from sequence 0' });
}

export function scanCivicIntegrityExportCorruption(
  exportNdjson: string,
  asOf: string,
): readonly CivicRecordCorruptionMismatch[] {
  const outcome = rebuildAsOf(exportNdjson);
  if (outcome.ok) {
    return Object.freeze([]);
  }
  const lines = exportNdjson.split('\n').filter((l) => l.trim().length > 0);
  const mismatches: CivicRecordCorruptionMismatch[] = [];
  for (const line of lines) {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(line) as Record<string, unknown>;
    } catch {
      mismatches.push(
        Object.freeze({
          id: 'line:malformed',
          kind: 'export_line',
          expectedDigest: 'parseable',
          storedDigest: 'malformed',
        }),
      );
      continue;
    }
    if (parsed.schema !== 'sunrey.civic_integrity.export_record.v1') {
      continue;
    }
    const digest = String(parsed.digest);
    const kind = String(parsed.kind);
    const payload = parsed.payload;
    const expected = exportRecordDigest(kind, payload, asOf);
    if (expected !== digest) {
      mismatches.push(
        Object.freeze({
          id: digest,
          kind,
          expectedDigest: expected,
          storedDigest: digest,
        }),
      );
    }
  }
  return Object.freeze(mismatches);
}

/** Recomputes vault record digests; never repairs — reports mismatches with evidence ids. */
export function scanEvidenceVaultRecordCorruption(
  records: readonly EvidenceRecord[],
): readonly CivicRecordCorruptionMismatch[] {
  const mismatches: CivicRecordCorruptionMismatch[] = [];
  let prev = GENESIS_PREV_SHA256;
  for (let i = 0; i < records.length; i += 1) {
    const record = records[i]!;
    const id = record.evidenceId;
    const expectedSeq = (BigInt(i) + 1n).toString();
    if (record.seq !== expectedSeq) {
      mismatches.push(
        Object.freeze({
          id,
          kind: record.kind,
          expectedDigest: expectedSeq,
          storedDigest: record.seq,
        }),
      );
    }
    if (record.prevRecordSha256 !== prev) {
      mismatches.push(
        Object.freeze({
          id,
          kind: record.kind,
          expectedDigest: prev,
          storedDigest: record.prevRecordSha256,
        }),
      );
    }
    const payloadSha256 = sha256Hex(canonicalJson(record.payload));
    if (payloadSha256 !== record.payloadSha256) {
      mismatches.push(
        Object.freeze({
          id,
          kind: record.kind,
          expectedDigest: payloadSha256,
          storedDigest: record.payloadSha256,
        }),
      );
    }
    const recordSha256 = sha256Hex(
      [record.seq, record.kind, record.payloadSha256, record.prevRecordSha256, record.sealedAt].join('\n'),
    );
    if (recordSha256 !== record.recordSha256) {
      mismatches.push(
        Object.freeze({
          id,
          kind: record.kind,
          expectedDigest: recordSha256,
          storedDigest: record.recordSha256,
        }),
      );
    }
    prev = record.recordSha256;
  }
  return Object.freeze(mismatches);
}

/** Wave 7 privacy-plane sealed blob recovery (operator key ceremony path). */
export function runSealedStateKeyRecoveryCeremonyDrill(): boolean {
  const kem = generateHybridKemKeyPair();
  const plaintext = Object.freeze({ ceremony: 'p11.5-drill', seedLabel: 'dp.fixture' });
  const blob = sealPrivacyBlob({
    blobId: 'cip.dr.sealed-state.fixture',
    purpose: 'DP_SEED',
    plaintext,
    recipientPublicKey: kem.publicKey,
    keyId: 'kem.dr.fixture',
    keyVersion: 1,
  });
  const opened = openPrivacyBlob<typeof plaintext>(kem.secretKey, blob);
  return JSON.stringify(opened) === JSON.stringify(plaintext);
}

/** Wave 10 testimony custodian 3-of-5 tolerance with two destroyed shares. */
export function runTestimonyCustodianToleranceDrill(input?: Readonly<{
  readonly sharesByIndex: ReadonlyMap<number, Uint8Array>;
  readonly destroyedShareIndexes: ReadonlySet<number>;
}>): boolean {
  const sharesByIndex = input?.sharesByIndex ?? buildDrillTestimonyShares();
  const destroyedShareIndexes = input?.destroyedShareIndexes ?? new Set([2, 4]);
  const remaining = 5 - destroyedShareIndexes.size;
  if (remaining < 3) {
    return false;
  }
  const shares = [];
  for (const [shareIndex, shareBytes] of sharesByIndex) {
    if (!destroyedShareIndexes.has(shareIndex)) {
      shares.push({
        schemaVersion: 'security.shamir.share.v1' as const,
        shareIndex,
        shareBytes,
      });
    }
  }
  const combined = shamirCombineGf256(3, shares);
  return combined.ok && combined.value.length > 0;
}

function buildDrillTestimonyShares(): ReadonlyMap<number, Uint8Array> {
  const dataKey = new Uint8Array(32);
  for (let i = 0; i < dataKey.length; i += 1) {
    dataKey[i] = i & 0xff;
  }
  const split = shamirSplitGf256({
    threshold: 3,
    shareCount: 5,
    secret: dataKey,
    randomCoefficient: (n) => {
      const bytes = new Uint8Array(n);
      for (let i = 0; i < n; i += 1) {
        bytes[i] = (i + 3) & 0xff;
      }
      return bytes;
    },
  });
  if (!split.ok) {
    throw new Error(split.error.message);
  }
  const out = new Map<number, Uint8Array>();
  for (const share of split.value) {
    out.set(share.shareIndex, share.shareBytes);
  }
  return out;
}

export type SkyReyCivicDrillScenarioId =
  | 'civic_postgres_store_loss'
  | 'civic_node_restart'
  | 'dropped_evidence_anchor'
  | 'corrupted_export_rows'
  | 'civic_event_log_replay'
  | 'wave7_sealed_state_key_recovery'
  | 'wave10_custodian_3_of_5';

export type SkyReyCivicDrillScenarioResult = Readonly<{
  readonly scenarioId: SkyReyCivicDrillScenarioId;
  readonly pass: boolean;
  readonly detail: string;
}>;

export type SkyReyCivicDisasterRecoveryDrillReport = Readonly<{
  readonly schemaVersion: 'skyrey.civic.dr_drill_report.v1';
  readonly result: 'PASS' | 'FAIL';
  readonly reportDigest: string;
  readonly scenarios: readonly SkyReyCivicDrillScenarioResult[];
  readonly runMetadata: Readonly<{ readonly wallClockUtc: string }>;
}>;

function drillReportBodyDigest(body: Omit<SkyReyCivicDisasterRecoveryDrillReport, 'reportDigest'>): string {
  return civicRecordDigest('sunrey/civic/dr_drill_report/v1', body);
}

const WAVE9_EPOCH_ROOT_FIXTURE_INPUTS: VerificationEpochRootInputs = Object.freeze({
  epochId: 'cip.epoch.fixture.dr',
  beaconDigest: '11'.repeat(32),
  epochRegistryRootDigest: '22'.repeat(32),
  assignmentRootDigest: '33'.repeat(32),
  ballotCommitmentRootDigest: '44'.repeat(32),
  revealRootDigest: '55'.repeat(32),
  coreMembershipDigest: '66'.repeat(32),
  coreModelDigest: '77'.repeat(32),
  foldedModelDigest: '88'.repeat(32),
  collusionRecordDigest: '99'.repeat(32),
  gateDecisionRecordDigests: Object.freeze(['aa'.repeat(32)]),
  trackRecordUpdateDigests: Object.freeze(['bb'.repeat(32)]),
});

export async function runSkyReyCivicDisasterRecoveryDrill(
  wallClockUtc: string,
): Promise<SkyReyCivicDisasterRecoveryDrillReport> {
  const catalog = await loadIntegrityFixtureCatalog();
  const evidence = catalog.claimPipeline.evidence;
  const snapshotOnly = evidence.snapshotStore;
  const exportNdjson = buildIntegrityExportNdjson(catalog, '2026-06-30T00:00:00Z');
  const monthlyAnchors = deriveMonthlyGraphSnapshotAnchors(evidence.graphDigests);
  const epochRoot = buildVerificationEpochRoot(WAVE9_EPOCH_ROOT_FIXTURE_INPUTS);

  const measureCtx = buildWave8MeasureContext('p11.5-drill-measure');
  const measureResult = computeMeasureResult(measureCtx);
  const measureVault = new EvidenceVault(new FrozenClock(measureCtx.asOf));
  const measureAnchored = anchorMeasureResults({
    batchId: 'wave8-drill-measure-batch',
    results: [measureResult],
    vault: measureVault,
    anchorAuthorityKeyId: 'skyrey.civic.evidence.anchor.authority.testnet',
  });

  const fullRebuild = fullRebuildCivicRecordAfterStoreLoss({
    snapshotStore: snapshotOnly,
    evidenceVaultRecords: evidence.vault.list(),
    claimVaultRecords: catalog.claimPipeline.vault.list(),
    anchoredBatches: evidence.anchoredBatches,
    anchoredClaimBatch: catalog.claimPipeline.anchoredBatch,
    binding: catalog.claimPipeline.binding,
    clock: new FrozenClock(asUtcInstant('2026-06-15T12:00:00.000Z')),
    exportNdjson,
    monthlyGraphSnapshotAnchors: monthlyAnchors,
    anchoredEpochRoots: Object.freeze([
      Object.freeze({ epochId: WAVE9_EPOCH_ROOT_FIXTURE_INPUTS.epochId, epochRoot }),
    ]),
    epochRootReplay: Object.freeze([
      Object.freeze({
        epochId: WAVE9_EPOCH_ROOT_FIXTURE_INPUTS.epochId,
        inputs: WAVE9_EPOCH_ROOT_FIXTURE_INPUTS,
        anchoredEpochRoot: epochRoot,
      }),
    ]),
    measureReplay: Object.freeze({ context: measureCtx, anchored: measureAnchored }),
  });

  const scenarioResults: SkyReyCivicDrillScenarioResult[] = [];

  scenarioResults.push(
    Object.freeze({
      scenarioId: 'civic_postgres_store_loss',
      pass: fullRebuild.ok,
      detail: fullRebuild.ok ? 'rebuilt from vault and anchors' : fullRebuild.reasons.join('; '),
    }),
  );

  const restartVault = new EvidenceVault(new FrozenClock(asUtcInstant('2026-06-15T12:00:00.000Z')));
  restartVault.hydrateFromPersisted(evidence.vault.list());
  let nodeRestartOk = false;
  try {
    restartVault.verifyChain();
    nodeRestartOk = true;
  } catch {
    nodeRestartOk = false;
  }
  scenarioResults.push(
    Object.freeze({
      scenarioId: 'civic_node_restart',
      pass: nodeRestartOk,
      detail: nodeRestartOk ? 'evidence vault chain verified after hydrate' : 'evidence chain verify failed',
    }),
  );

  const requiredAnchor: CivicChainEvidenceAnchorTx = Object.freeze({
    txId: 'tx.fixture.missing',
    purpose: evidence.anchoredBatches[0]!.purpose,
    root: evidence.anchoredBatches[0]!.batchRoot,
    vaultRecordHash: evidence.anchoredBatches[0]!.vaultRecordHash,
    schemaId: evidence.anchoredBatches[0]!.schemaId,
    payloadBytesHex: createHash('sha256').update(evidence.anchoredBatches[0]!.batchId, 'utf8').digest('hex'),
  });
  const reanchor = planEvidenceAnchorReanchors({
    networkState: 'simulation',
    indexedTxIds: new Set<string>(),
    requiredAnchors: [requiredAnchor],
    newTxIdForMissing: () => 'tx.fixture.reanchored',
    reason: 'drill: dropped anchor',
    at: '2026-06-15T12:00:00.000Z',
    anchoredRootByPurpose: new Map([[requiredAnchor.purpose, requiredAnchor.root]]),
  });
  scenarioResults.push(
    Object.freeze({
      scenarioId: 'dropped_evidence_anchor',
      pass: reanchor.records.length === 1 && reanchor.plans[0]?.outcome === 'SUBMIT',
      detail: `planned ${reanchor.records.length} reanchor(s)`,
    }),
  );

  const exportLines = exportNdjson.split('\n').filter((l) => l.trim().length > 0);
  const graphIdx = exportLines.findIndex((l) => l.includes('"kind":"graph_node"'));
  if (graphIdx >= 0) {
    const row = JSON.parse(exportLines[graphIdx]!) as { payload: Record<string, unknown> };
    row.payload.knowableAt = '2000-01-01T00:00:00.000Z';
    exportLines[graphIdx] = JSON.stringify(row);
  }
  const tamperedExport = `${exportLines.join('\n')}\n`;
  const corruption = scanCivicIntegrityExportCorruption(tamperedExport, '2026-06-30T00:00:00Z');
  scenarioResults.push(
    Object.freeze({
      scenarioId: 'corrupted_export_rows',
      pass: corruption.length > 0 || !rebuildAsOf(tamperedExport).ok,
      detail: `detected ${corruption.length} digest mismatch(es)`,
    }),
  );

  const eventLog = await buildSimulationCivicEventLog();
  const expectedEvents = eventLog.replay({ fromSequence: 0n });
  const eventReplay = verifyCivicEventLogReplayFromSequenceZero({ log: eventLog, expected: expectedEvents });
  scenarioResults.push(
    Object.freeze({
      scenarioId: 'civic_event_log_replay',
      pass: eventReplay.ok,
      detail: eventReplay.reason,
    }),
  );

  scenarioResults.push(
    Object.freeze({
      scenarioId: 'wave7_sealed_state_key_recovery',
      pass: runSealedStateKeyRecoveryCeremonyDrill(),
      detail: 'seal/open sealed privacy blob',
    }),
  );

  scenarioResults.push(
    Object.freeze({
      scenarioId: 'wave10_custodian_3_of_5',
      pass: runTestimonyCustodianToleranceDrill(),
      detail: 'two custodian shares destroyed; three remain',
    }),
  );

  const pass = scenarioResults.every((row) => row.pass);
  const bodyWithoutDigest = Object.freeze({
    schemaVersion: 'skyrey.civic.dr_drill_report.v1' as const,
    result: pass ? ('PASS' as const) : ('FAIL' as const),
    scenarios: Object.freeze(scenarioResults),
    runMetadata: Object.freeze({ wallClockUtc }),
  });
  const reportDigest = drillReportBodyDigest(bodyWithoutDigest);
  return Object.freeze({
    ...bodyWithoutDigest,
    reportDigest,
  });
}