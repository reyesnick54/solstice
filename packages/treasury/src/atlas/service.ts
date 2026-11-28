import type { Clock } from '../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../evidence/src/vault.ts';
import type { TenantId } from './ids.ts';
import type { PseudonymousAccountRef } from './ids.ts';
import { createAtlasCltEvidenceSink } from './evidence.ts';
import type { InstitutionalIntegrationGateway } from './gateway.ts';
import { observationFromGatewayReport } from './gateway.ts';
import { projectAccountState, shouldApplyProjection } from './projection.ts';
import { analyzeSequence } from './sequence.ts';
import { captureLedgerTwinSnapshot } from './snapshot.ts';
import { CryptographicLedgerTwinStore } from './clt-store.ts';
import type { AccountStateClassification } from './taxonomy.ts';
import type { InstitutionalAccountState, InstitutionalLedgerTwinSnapshot } from './clt-types.ts';

export type CryptographicLedgerTwinService = {
  synchronizeFromGateway(gateway: InstitutionalIntegrationGateway): Promise<{ accepted: number; rejected: number }>;
  ingestObservation(
    observation: ReturnType<typeof observationFromGatewayReport>,
  ): { accepted: boolean; state?: InstitutionalAccountState };
  captureSnapshot(input: {
    readonly tenantId: TenantId;
    readonly accountScope: readonly PseudonymousAccountRef[];
    readonly verificationStatus: AccountStateClassification;
  }): InstitutionalLedgerTwinSnapshot;
  readonly store: CryptographicLedgerTwinStore;
};

export function createCryptographicLedgerTwinService(input: {
  readonly clock: Clock;
  readonly evidence?: EvidenceVault;
  readonly store?: CryptographicLedgerTwinStore;
}): CryptographicLedgerTwinService {
  const store = input.store ?? new CryptographicLedgerTwinStore();
  const evidence = createAtlasCltEvidenceSink(input.evidence);

  const ingestObservation = (
    observation: ReturnType<typeof observationFromGatewayReport>,
  ): { accepted: boolean; state?: InstitutionalAccountState } => {
    const accountObs = store.listObservationsForAccount(observation.tenantId, observation.pseudonymousAccountRef);
    const cursor = store.getCursor({
      institutionId: observation.institutionId,
      tenantId: observation.tenantId,
      pseudonymousAccountRef: observation.pseudonymousAccountRef,
      lastAcceptedSequence: null,
      sequenceAssurance: observation.sequenceAssurance,
      lastObservationId: null,
    });
    const analysis = analyzeSequence(observation, cursor, accountObs, input.clock.now());
    for (const anomaly of analysis.anomalies) {
      store.appendAnomaly(anomaly);
      evidence.sealAnomaly(anomaly);
    }
    if (!analysis.accepted) {
      return { accepted: false };
    }
    store.appendObservation(observation);
    evidence.sealObservationAccepted(observation);
    store.putCursor(analysis.nextCursor);

    const prior = store.getCurrentState(observation.tenantId, observation.pseudonymousAccountRef);
    const nextVersion = (prior?.stateVersion ?? 0) + 1;
    const projected = projectAccountState({
      observation,
      priorState: prior,
      anomalies: analysis.anomalies,
      now: input.clock.now(),
      nextStateVersion: nextVersion,
    });
    if (!shouldApplyProjection(prior, projected)) {
      return { accepted: true };
    }
    store.putCurrentState(projected);
    evidence.sealStateProjected(projected);
    return { accepted: true, state: projected };
  };

  return {
    store,
  async synchronizeFromGateway(gateway: InstitutionalIntegrationGateway): Promise<{ accepted: number; rejected: number }> {
      let accepted = 0;
      let rejected = 0;
      const reports = await gateway.pullAccountReports();
      for (const report of reports) {
        const observation = observationFromGatewayReport(report, input.clock);
        const outcome = ingestObservation(observation);
        if (outcome.accepted) {
          accepted += 1;
        } else {
          rejected += 1;
        }
      }
      return { accepted, rejected };
    },
    ingestObservation,
    captureSnapshot(snapshotInput) {
      const states = store
        .listCurrentStates(snapshotInput.tenantId)
        .filter((s) => snapshotInput.accountScope.includes(s.pseudonymousAccountRef));
      const first = states[0];
      if (!first) {
        throw new Error('no account state available for snapshot');
      }
      const snapshot = captureLedgerTwinSnapshot({
        institutionId: first.institutionId,
        tenantId: snapshotInput.tenantId,
        accountScope: snapshotInput.accountScope,
        states,
        capturedAt: input.clock.now(),
        verificationStatus: snapshotInput.verificationStatus,
      });
      store.putSnapshot(snapshot);
      evidence.sealSnapshot(snapshot);
      return snapshot;
    },
  };
}