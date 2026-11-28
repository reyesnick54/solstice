import type { EvidenceVault } from '../../../evidence/src/vault.ts';
import type {
  InstitutionalAccountState,
  InstitutionalFinancialObservation,
  InstitutionalLedgerTwinSnapshot,
  SequenceAnomaly,
} from './clt-types.ts';

export const ATLAS_CLT_EVIDENCE_PREFIX = 'ATLAS_CLT_SIMULATION' as const;

export type AtlasCltEvidenceSink = {
  sealObservationAccepted(observation: InstitutionalFinancialObservation): string | null;
  sealStateProjected(state: InstitutionalAccountState): string | null;
  sealAnomaly(anomaly: SequenceAnomaly): string | null;
  sealSnapshot(snapshot: InstitutionalLedgerTwinSnapshot): string | null;
};

export function createAtlasCltEvidenceSink(vault: EvidenceVault | undefined): AtlasCltEvidenceSink {
  const base = (kind: string, payload: Record<string, unknown>) => {
    if (!vault) {
      return null;
    }
    const record = vault.seal(`${ATLAS_CLT_EVIDENCE_PREFIX}:${kind}`, {
      ...payload,
      simulation: true,
      grantsExecutionAuthority: false,
      grantsFinancialEffect: false,
      ledgerTwinAuthority: false,
    });
    return record.evidenceId;
  };
  return {
    sealObservationAccepted: (observation) =>
      base('observation_accepted', {
        observationId: observation.observationId,
        institutionId: observation.institutionId,
        tenantId: observation.tenantId,
        pseudonymousAccountRef: observation.pseudonymousAccountRef,
        sourceEvidenceRef: observation.sourceEvidenceRef,
      }),
    sealStateProjected: (state) =>
      base('state_projected', {
        stateVersionId: state.stateVersionId,
        classification: state.classification,
        institutionId: state.institutionId,
        tenantId: state.tenantId,
      }),
    sealAnomaly: (anomaly) =>
      base('sequence_anomaly', {
        kind: anomaly.kind,
        observationId: anomaly.observationId,
        details: anomaly.details,
      }),
    sealSnapshot: (snapshot) =>
      base('snapshot_captured', {
        snapshotId: snapshot.snapshotId,
        stateCommitment: snapshot.stateCommitment,
        merkleRoot: snapshot.merkleRootPlaceholder,
      }),
  };
}