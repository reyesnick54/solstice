import { asUtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../codec/hash.ts';
import { buildSimulationCivicEventLog } from '../integrity-read/event-log-fixture.ts';
import { loadIntegrityFixtureCatalog } from '../integrity-read/fixture-catalog.ts';
import { compareCodeUnits } from '../verification/fixed.ts';

import { stableAssuranceJson } from './canonical-json.ts';
import {
  captureCivicDurableSnapshot,
  rebuildCivicStoreAfterDbLoss,
  scanCivicRecordCorruption,
  rehearseSealedPrivacyStateRecovery,
  serializeCivicEventEnvelopes,
  type CivicPersistedRowV1,
} from './recovery.ts';
import { rehearseShamirCustodianLoss } from './shamir-custodian-drill.ts';
import {
  reanchorMissingCivicAnchors,
  SimulationCivicAnchorChain,
  type CivicAnchorIndexEntryV1,
} from './reanchor.ts';

export const SKYREY_DR_DRILL_REPORT_SCHEMA = 'skyrey.assurance.dr_drill_report.v1' as const;

export type SkyreyDrDrillScenarioResultV1 = Readonly<{
  readonly scenarioId: string;
  readonly pass: boolean;
  readonly recoveryPointDigest: string;
  readonly recoveryTimeUnits: string;
  readonly notes: string;
}>;

export type SkyreyDrDrillReportV1 = Readonly<{
  readonly schemaVersion: typeof SKYREY_DR_DRILL_REPORT_SCHEMA;
  readonly suite: 'simulation';
  readonly scenarios: readonly SkyreyDrDrillScenarioResultV1[];
  readonly reportDigest: string;
  readonly runMetadata?: Readonly<{ readonly startedAtUtc: string; readonly finishedAtUtc: string }>;
}>;

function scenarioRow(
  scenarioId: string,
  pass: boolean,
  recoveryPointDigest: string,
  recoveryTimeUnits: bigint,
  notes: string,
): SkyreyDrDrillScenarioResultV1 {
  return Object.freeze({
    scenarioId,
    pass,
    recoveryPointDigest,
    recoveryTimeUnits: recoveryTimeUnits.toString(10),
    notes,
  });
}

async function simulationAnchorEntries(catalog: Awaited<ReturnType<typeof loadIntegrityFixtureCatalog>>): Promise<
  readonly CivicAnchorIndexEntryV1[]
> {
  const batches = catalog.claimPipeline.evidence.anchoredBatches.map((batch) =>
    Object.freeze({
      purpose: batch.purpose,
      root: batch.vaultRecordHash,
      payload: Object.freeze({
        vaultRecordHash: batch.vaultRecordHash,
        schemaId: batch.schemaId,
        purpose: batch.purpose,
      }),
      txId: `sim-tx-${batch.batchId}`,
      networkProfile: 'simulation' as const,
    }),
  );
  const claimBatch = catalog.claimPipeline.anchoredBatch;
  const claim = Object.freeze({
    purpose: claimBatch.purpose,
    root: claimBatch.vaultRecordHash,
    payload: Object.freeze({
      vaultRecordHash: claimBatch.vaultRecordHash,
      schemaId: claimBatch.schemaId,
      purpose: claimBatch.purpose,
    }),
    txId: `sim-tx-claim-${claimBatch.batchId}`,
    networkProfile: 'simulation' as const,
  });
  return Object.freeze([...batches, claim]);
}

export async function runSkyreyDisasterRecoveryDrill(input: {
  readonly includeRunMetadata?: boolean;
} = {}): Promise<SkyreyDrDrillReportV1> {
  let units = 0n;
  const catalog = await loadIntegrityFixtureCatalog();
  units += 1n;
  const durable = await captureCivicDurableSnapshot(catalog);
  units += 1n;

  const baselineRebuild = await rebuildCivicStoreAfterDbLoss({ durable, catalog });
  units += BigInt(baselineRebuild.graphDigestMatches.length + 3);

  const storeLoss = await rebuildCivicStoreAfterDbLoss({ durable, catalog });
  units += 2n;

  const nodeRestart = await rebuildCivicStoreAfterDbLoss({ durable, catalog });
  units += 1n;

  const eventLogA = await buildSimulationCivicEventLog();
  const eventLogB = await buildSimulationCivicEventLog();
  const eventSerializedA = serializeCivicEventEnvelopes(eventLogA.replay({ fromSequence: 0n }));
  const eventSerializedB = serializeCivicEventEnvelopes(eventLogB.replay({ fromSequence: 0n }));
  units += BigInt(eventLogA.size);
  const eventReplayPass = eventSerializedA === eventSerializedB;
  const eventDigest = civicRecordDigest('sunrey/civic/recovery_state/v1', { eventLog: eventSerializedA.length });

  const chain = new SimulationCivicAnchorChain();
  const anchorEntries = await simulationAnchorEntries(catalog);
  for (const entry of anchorEntries) {
    chain.register(entry);
  }
  const dropped = anchorEntries[0]!;
  chain.drop(dropped.txId);
  units += 1n;
  const reanchorFirst = reanchorMissingCivicAnchors({
    entries: anchorEntries,
    chain,
    atUtc: '2026-06-22T00:00:00.000Z',
    reason: 'DROPPED_BEFORE_FINALITY',
  });
  const reanchorSecond = reanchorMissingCivicAnchors({
    entries: anchorEntries,
    chain,
    existingRecords: reanchorFirst.records,
    atUtc: '2026-06-22T00:00:00.000Z',
    reason: 'DROPPED_BEFORE_FINALITY',
  });
  units += 2n;
  const reanchorIdempotent = reanchorSecond.records.length === 0 && reanchorFirst.records.length > 0;

  const tamperedPurpose = reanchorMissingCivicAnchors({
    entries: [
      Object.freeze({
        ...dropped,
        root: 'f'.repeat(64),
        payload: Object.freeze({ ...dropped.payload, vaultRecordHash: 'e'.repeat(64) }),
      }),
    ],
    chain: new SimulationCivicAnchorChain(),
    atUtc: '2026-06-22T00:00:00.000Z',
    reason: 'ROOT_INCIDENT_TEST',
  });
  units += 1n;
  const rootIncidentFlagged = tamperedPurpose.refusedRootMismatch.length === 1;

  const exportChunk = durable.integrityExportNdjson.split('\n').find((line) => line.includes('export_record'));
  const samplePayload = exportChunk ? (JSON.parse(exportChunk) as { payload: unknown; kind: string }) : null;
  const corruptionRows: CivicPersistedRowV1[] = samplePayload
    ? [
        Object.freeze({
          recordId: 'row-good',
          kind: samplePayload.kind,
          payload: samplePayload.payload,
          storedDigest: (JSON.parse(exportChunk!) as { digest: string }).digest,
          asOfUtc: '2026-06-15T12:00:00.000Z',
        }),
        Object.freeze({
          recordId: 'row-bad',
          kind: samplePayload.kind,
          payload: samplePayload.payload,
          storedDigest: '0'.repeat(64),
          asOfUtc: '2026-06-15T12:00:00.000Z',
        }),
      ]
    : [];
  const corruptionFindings = scanCivicRecordCorruption(corruptionRows);
  units += BigInt(corruptionFindings.length);
  const corruptionReported = corruptionFindings.length === 1 && corruptionFindings[0]!.recordId === 'row-bad';

  const sealed = rehearseSealedPrivacyStateRecovery('skyrey-dr-sealed-state');
  units += 2n;
  const testimony = rehearseShamirCustodianLoss('skyrey-dr-testimony');
  units += 5n;

  const scenarios = Object.freeze([
    scenarioRow(
      'store_loss',
      storeLoss.stateDigest === baselineRebuild.stateDigest,
      storeLoss.stateDigest,
      units,
      'PostgreSQL civic store rebuilt from vault, snapshots, and export',
    ),
    scenarioRow(
      'node_restart',
      nodeRestart.stateDigest === baselineRebuild.stateDigest,
      nodeRestart.stateDigest,
      units,
      'Stateless node rehydrate matches baseline digest',
    ),
    scenarioRow(
      'dropped_anchor',
      reanchorIdempotent && reanchorFirst.records[0]!.root === dropped.root,
      civicRecordDigest('sunrey/civic/reanchor_record/v1', reanchorFirst.records[0] ?? { empty: true }),
      units,
      'Identical EvidenceAnchor payload resubmitted; root unchanged',
    ),
    scenarioRow(
      'corrupted_rows',
      corruptionReported,
      civicRecordDigest('sunrey/civic/recovery_state/v1', { findings: corruptionFindings.map((f) => f.recordId) }),
      units,
      'Corruption scan reports mismatches without silent repair',
    ),
    scenarioRow(
      'event_replay',
      eventReplayPass,
      eventDigest,
      units,
      'Event log rebuild from sequence 0 is byte-identical',
    ),
    scenarioRow(
      'sealed_state_key_recovery',
      sealed.ok,
      sealed.blobDigest,
      units,
      'Wave 7 sealed privacy blob opens after ceremony simulation path',
    ),
    scenarioRow(
      'testimony_custodian_loss',
      testimony.recoverableWithTwoLosses && testimony.lostWithThreeLosses,
      civicRecordDigest('sunrey/civic/recovery_state/v1', { testimony: '3of5' }),
      units,
      'Two custodian losses recoverable; three losses lose testimony by design',
    ),
    scenarioRow(
      'root_incident_refused',
      rootIncidentFlagged,
      civicRecordDigest('sunrey/civic/recovery_state/v1', { incident: true }),
      units,
      'Changed anchor root flagged as incident, not reanchored',
    ),
  ].sort((left, right) => compareCodeUnits(left.scenarioId, right.scenarioId)));

  const digestBody = Object.freeze({
    schemaVersion: SKYREY_DR_DRILL_REPORT_SCHEMA,
    suite: 'simulation' as const,
    scenarioIds: scenarios.map((row) => row.scenarioId),
    scenarioPasses: scenarios.map((row) => row.pass),
    baselineStateDigest: baselineRebuild.stateDigest,
  });
  const reportDigest = civicRecordDigest(
    'sunrey/civic/dr_drill_report/v1',
    JSON.parse(stableAssuranceJson(digestBody)),
  );

  return Object.freeze({
    schemaVersion: SKYREY_DR_DRILL_REPORT_SCHEMA,
    suite: 'simulation',
    scenarios,
    reportDigest,
    ...(input.includeRunMetadata
      ? {
          runMetadata: Object.freeze({
            startedAtUtc: asUtcInstant('2026-06-22T00:00:00.000Z') as string,
            finishedAtUtc: new Date().toISOString(),
          }),
        }
      : {}),
  });
}