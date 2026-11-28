import type { Pool } from 'pg';

import { asUtcInstant } from '../../../domain/src/time.ts';
import {
  asAccountStateVersionId,
  asEvidenceRefId,
  asInstitutionId,
  asInstitutionalObservationId,
  asLedgerTwinSnapshotId,
  asPseudonymousAccountRef,
  asTenantId,
} from '../../../treasury/src/atlas/ids.ts';
import { commitAccountState } from '../../../treasury/src/atlas/commitment.ts';
import type { LedgerTwinStoreSnapshot } from '../../../treasury/src/atlas/clt-store.ts';
import type {
  AccountSequenceCursor,
  InstitutionalAccountState,
  InstitutionalFinancialObservation,
  InstitutionalLedgerTwinSnapshot,
  SequenceAnomaly,
} from '../../../treasury/src/atlas/clt-types.ts';
import { withClient } from '../postgres/pools.ts';

function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, item) => (typeof item === 'bigint' ? item.toString() : item));
}

export async function persistLedgerTwinSnapshot(pool: Pool, snapshot: LedgerTwinStoreSnapshot): Promise<void> {
  await withClient(pool, async (client) => {
    await client.query('BEGIN');
    try {
      for (const row of snapshot.observations) {
        await client.query(
          `INSERT INTO atlas.institutional_observation
             (observation_id, institution_id, tenant_id, pseudonymous_account_ref, currency,
              reported_ledger_minor, reported_available_minor, reserved_minor, restricted_minor,
              source_event_sequence, source_timestamp, ingested_at, source_evidence_ref,
              attestation_status, idempotency_key, sequence_assurance, body_canonical)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
           ON CONFLICT (observation_id) DO NOTHING`,
          [
            row.observationId,
            row.institutionId,
            row.tenantId,
            row.pseudonymousAccountRef,
            row.currency,
            row.reportedLedgerBalanceMinor.toString(),
            row.reportedAvailableBalanceMinor.toString(),
            row.reservedBalanceMinor?.toString() ?? null,
            row.restrictedBalanceMinor?.toString() ?? null,
            row.sourceEventSequence?.toString() ?? null,
            row.sourceTimestamp,
            row.ingestedAt,
            row.sourceEvidenceRef,
            row.attestationStatus,
            row.idempotencyKey,
            row.sequenceAssurance,
            JSON.parse(
              canonicalJson({
                ...row,
                reportedLedgerBalanceMinor: row.reportedLedgerBalanceMinor.toString(),
                reportedAvailableBalanceMinor: row.reportedAvailableBalanceMinor.toString(),
                reservedBalanceMinor: row.reservedBalanceMinor?.toString() ?? null,
                restrictedBalanceMinor: row.restrictedBalanceMinor?.toString() ?? null,
                sourceEventSequence: row.sourceEventSequence?.toString() ?? null,
                grantsExecutionAuthority: false,
                grantsFinancialEffect: false,
              }),
            ),
          ],
        );
      }
      for (const row of snapshot.stateHistory) {
        await client.query(
          `INSERT INTO atlas.account_state_projection
             (state_version_id, observation_id, institution_id, tenant_id, pseudonymous_account_ref,
              state_version, classification, policy_version, state_commitment, body_canonical, projected_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
           ON CONFLICT (state_version_id) DO NOTHING`,
          [
            row.stateVersionId,
            row.observationId,
            row.institutionId,
            row.tenantId,
            row.pseudonymousAccountRef,
            row.stateVersion,
            row.classification,
            row.policyVersion,
            commitAccountState(row),
            JSON.parse(canonicalJson(row)),
            row.observationTimestamp,
          ],
        );
      }
      for (const row of snapshot.anomalies) {
        await client.query(
          `INSERT INTO atlas.sequence_anomaly (anomaly_id, tenant_id, observation_id, kind, details, detected_at)
           VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (anomaly_id) DO NOTHING`,
          [
            `anom_${row.observationId}_${row.kind}`,
            snapshot.observations.find((o) => o.observationId === row.observationId)?.tenantId ?? 'unknown',
            row.observationId,
            row.kind,
            row.details,
            row.detectedAt,
          ],
        );
      }
      for (const row of snapshot.cursors) {
        await client.query(
          `INSERT INTO atlas.sequence_cursor
             (institution_id, tenant_id, pseudonymous_account_ref, last_accepted_sequence, sequence_assurance, last_observation_id)
           VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (institution_id, tenant_id, pseudonymous_account_ref) DO UPDATE SET
             last_accepted_sequence = EXCLUDED.last_accepted_sequence,
             sequence_assurance = EXCLUDED.sequence_assurance,
             last_observation_id = EXCLUDED.last_observation_id`,
          [
            row.institutionId,
            row.tenantId,
            row.pseudonymousAccountRef,
            row.lastAcceptedSequence?.toString() ?? null,
            row.sequenceAssurance,
            row.lastObservationId,
          ],
        );
      }
      for (const row of snapshot.snapshots) {
        await client.query(
          `INSERT INTO atlas.ledger_twin_snapshot
             (snapshot_id, institution_id, tenant_id, captured_at, state_version, policy_version,
              verification_status, state_commitment, merkle_root_placeholder, body_canonical)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           ON CONFLICT (snapshot_id) DO NOTHING`,
          [
            row.snapshotId,
            row.institutionId,
            row.tenantId,
            row.capturedAt,
            row.stateVersion,
            row.policyVersion,
            row.verificationStatus,
            row.stateCommitment,
            row.merkleRootPlaceholder,
            JSON.parse(canonicalJson(row)),
          ],
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  });
}

export async function loadLedgerTwinSnapshot(pool: Pool): Promise<LedgerTwinStoreSnapshot> {
  return withClient(pool, async (client) => {
    const observations = await client.query('SELECT * FROM atlas.institutional_observation ORDER BY ingested_at');
    const states = await client.query('SELECT * FROM atlas.account_state_projection ORDER BY projected_at');
    const anomalies = await client.query('SELECT * FROM atlas.sequence_anomaly ORDER BY detected_at');
    const cursors = await client.query('SELECT * FROM atlas.sequence_cursor');
    const snapshots = await client.query('SELECT * FROM atlas.ledger_twin_snapshot ORDER BY captured_at');

    const obs: InstitutionalFinancialObservation[] = observations.rows.map((row) => ({
      observationId: asInstitutionalObservationId(String(row.observation_id)),
      institutionId: asInstitutionId(String(row.institution_id)),
      tenantId: asTenantId(String(row.tenant_id)),
      pseudonymousAccountRef: asPseudonymousAccountRef(String(row.pseudonymous_account_ref)),
      currency: String(row.currency),
      reportedLedgerBalanceMinor: BigInt(String(row.reported_ledger_minor)),
      reportedAvailableBalanceMinor: BigInt(String(row.reported_available_minor)),
      reservedBalanceMinor: row.reserved_minor === null ? null : BigInt(String(row.reserved_minor)),
      restrictedBalanceMinor: row.restricted_minor === null ? null : BigInt(String(row.restricted_minor)),
      sourceEventSequence: row.source_event_sequence === null ? null : BigInt(String(row.source_event_sequence)),
      sourceTimestamp: asUtcInstant(String(row.source_timestamp)),
      ingestedAt: asUtcInstant(String(row.ingested_at)),
      sourceEvidenceRef: asEvidenceRefId(String(row.source_evidence_ref)),
      attestationStatus: row.attestation_status,
      idempotencyKey: String(row.idempotency_key),
      sequenceAssurance: row.sequence_assurance,
    }));

    const stateHistory: InstitutionalAccountState[] = states.rows.map((row) => {
      const body = row.body_canonical as InstitutionalAccountState;
      return {
        ...body,
        reportedLedgerBalanceMinor: BigInt(String(row.body_canonical.reportedLedgerBalanceMinor ?? 0)),
        reportedAvailableBalanceMinor: BigInt(String(row.body_canonical.reportedAvailableBalanceMinor ?? 0)),
        reservedBalanceMinor:
          row.body_canonical.reservedBalanceMinor === null || row.body_canonical.reservedBalanceMinor === undefined
            ? null
            : BigInt(String(row.body_canonical.reservedBalanceMinor)),
        restrictedBalanceMinor:
          row.body_canonical.restrictedBalanceMinor === null || row.body_canonical.restrictedBalanceMinor === undefined
            ? null
            : BigInt(String(row.body_canonical.restrictedBalanceMinor)),
        sourceEventSequence:
          row.body_canonical.sourceEventSequence === null || row.body_canonical.sourceEventSequence === undefined
            ? null
            : BigInt(String(row.body_canonical.sourceEventSequence)),
        stateVersionId: asAccountStateVersionId(String(row.state_version_id)),
      };
    });

    const accountStates = dedupeCurrentStates(stateHistory);

    const anomalyRows: SequenceAnomaly[] = anomalies.rows.map((row) => ({
      kind: row.kind,
      observationId: asInstitutionalObservationId(String(row.observation_id)),
      details: String(row.details),
      detectedAt: asUtcInstant(String(row.detected_at)),
    }));

    const cursorRows: AccountSequenceCursor[] = cursors.rows.map((row) => ({
      institutionId: asInstitutionId(String(row.institution_id)),
      tenantId: asTenantId(String(row.tenant_id)),
      pseudonymousAccountRef: asPseudonymousAccountRef(String(row.pseudonymous_account_ref)),
      lastAcceptedSequence: row.last_accepted_sequence === null ? null : BigInt(String(row.last_accepted_sequence)),
      sequenceAssurance: row.sequence_assurance,
      lastObservationId:
        row.last_observation_id === null ? null : asInstitutionalObservationId(String(row.last_observation_id)),
    }));

    const snapshotRows: InstitutionalLedgerTwinSnapshot[] = snapshots.rows.map((row) => {
      const body = row.body_canonical as InstitutionalLedgerTwinSnapshot;
      return {
        ...body,
        snapshotId: asLedgerTwinSnapshotId(String(row.snapshot_id)),
        stateCommitment: String(row.state_commitment),
        merkleRootPlaceholder: row.merkle_root_placeholder === null ? null : String(row.merkle_root_placeholder),
      };
    });

    return {
      observations: obs,
      accountStates,
      stateHistory,
      anomalies: anomalyRows,
      cursors: cursorRows,
      snapshots: snapshotRows,
    };
  });
}

function dedupeCurrentStates(history: readonly InstitutionalAccountState[]): InstitutionalAccountState[] {
  const latest = new Map<string, InstitutionalAccountState>();
  for (const row of history) {
    const key = `${row.institutionId}|${row.tenantId}|${row.pseudonymousAccountRef}`;
    const prev = latest.get(key);
    if (!prev || row.stateVersion >= prev.stateVersion) {
      latest.set(key, row);
    }
  }
  return [...latest.values()];
}