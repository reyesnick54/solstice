import { NEXUS_DELIVERY_TARGETS } from './constants.ts';
import type { MatrixDisposition } from './types.ts';

export type NexusMeasuredDelivery = {
  readonly sameRegionDeliveryP95Ms: number | null;
  readonly interRegionalDeliveryP95Ms: number | null;
  readonly concurrentClientsSimulated: number;
  readonly redundancyMetAfterOneRelayLoss: boolean;
  readonly redundancyEligibleReplicaCount: number | null;
  readonly constraints: readonly string[];
};

export type NexusTargetEvaluation = {
  readonly sameRegion: { readonly targetMs: number; readonly measuredMs: number | null; readonly disposition: MatrixDisposition };
  readonly interRegional: { readonly targetMs: number; readonly measuredMs: number | null; readonly disposition: MatrixDisposition };
  readonly replication: { readonly targetDomains: number; readonly disposition: MatrixDisposition };
  readonly concurrentClients: {
    readonly target: number;
    readonly attempted: number;
    readonly disposition: MatrixDisposition;
  };
  readonly relayLoss: { readonly disposition: MatrixDisposition };
};

export function evaluateNexusDeliveryTargets(measured: NexusMeasuredDelivery): NexusTargetEvaluation {
  const sameOk =
    measured.sameRegionDeliveryP95Ms !== null &&
    measured.sameRegionDeliveryP95Ms < NEXUS_DELIVERY_TARGETS.sameRegionP95Ms;
  const interOk =
    measured.interRegionalDeliveryP95Ms !== null &&
    measured.interRegionalDeliveryP95Ms < NEXUS_DELIVERY_TARGETS.interRegionalP95Ms;

  const replicationOk =
    measured.redundancyMetAfterOneRelayLoss &&
    (measured.redundancyEligibleReplicaCount ?? 0) >= NEXUS_DELIVERY_TARGETS.redundancyDomains;

  const clientDisposition: MatrixDisposition =
    measured.concurrentClientsSimulated >= NEXUS_DELIVERY_TARGETS.progressiveConcurrentClients
      ? 'PASSED'
      : measured.concurrentClientsSimulated >= 500
        ? 'PARTIALLY_VERIFIED'
        : 'FAILED';

  return Object.freeze({
    sameRegion: {
      targetMs: NEXUS_DELIVERY_TARGETS.sameRegionP95Ms,
      measuredMs: measured.sameRegionDeliveryP95Ms,
      disposition: sameOk ? 'PASSED' : measured.sameRegionDeliveryP95Ms === null ? 'NOT_TESTED' : 'FAILED',
    },
    interRegional: {
      targetMs: NEXUS_DELIVERY_TARGETS.interRegionalP95Ms,
      measuredMs: measured.interRegionalDeliveryP95Ms,
      disposition: interOk ? 'PASSED' : measured.interRegionalDeliveryP95Ms === null ? 'NOT_TESTED' : 'FAILED',
    },
    replication: {
      targetDomains: NEXUS_DELIVERY_TARGETS.redundancyDomains,
      disposition: replicationOk ? 'PASSED' : 'PARTIALLY_VERIFIED',
    },
    concurrentClients: {
      target: NEXUS_DELIVERY_TARGETS.progressiveConcurrentClients,
      attempted: measured.concurrentClientsSimulated,
      disposition: clientDisposition,
    },
    relayLoss: {
      disposition: measured.redundancyMetAfterOneRelayLoss ? 'PASSED' : 'FAILED',
    },
  });
}