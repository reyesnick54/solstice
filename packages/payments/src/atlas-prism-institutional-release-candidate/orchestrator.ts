import type { Clock } from '../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../evidence/src/vault.ts';

import { createAtlasSettlementResilienceService } from '../atlas/settlement-resilience/index.ts';
import { createPrismInfrastructureReleaseCandidateRuntime } from '../prism-infrastructure-release-candidate/orchestrator.ts';
import type { PrismInfrastructureReleaseCandidateRuntime } from '../prism-infrastructure-release-candidate/orchestrator.ts';

import { UnifiedReservationCoordinator } from './reservation-coordinator.ts';
import { InMemoryAtlasPrismIntegrationStore, type AtlasPrismIntegrationStore } from './store.ts';

export type AtlasPrismInstitutionalReleaseCandidateRuntime = {
  readonly clock: Clock;
  readonly vault: EvidenceVault;
  readonly prism: PrismInfrastructureReleaseCandidateRuntime;
  readonly reservations: UnifiedReservationCoordinator;
  readonly store: AtlasPrismIntegrationStore;
  readonly unifiedRecovery: ReturnType<typeof createAtlasSettlementResilienceService>;
};

export function createAtlasPrismInstitutionalReleaseCandidateRuntime(input: {
  readonly clock: Clock;
  readonly vault: EvidenceVault;
  readonly store?: AtlasPrismIntegrationStore;
}): AtlasPrismInstitutionalReleaseCandidateRuntime {
  const prism = createPrismInfrastructureReleaseCandidateRuntime({
    clock: input.clock,
    vault: input.vault,
  });
  const unifiedRecovery = createAtlasSettlementResilienceService({
    clock: input.clock,
    vault: input.vault,
    paymentPorts: {
      submit: async () => ({ kind: 'ACCEPTED' as const, providerOperationRef: 'sim_unified' }),
      query: async () => ({ kind: 'CONFIRMED' as const, providerOperationRef: 'sim_unified' }),
    },
  });

  return Object.freeze({
    clock: input.clock,
    vault: input.vault,
    prism,
    reservations: new UnifiedReservationCoordinator(),
    store: input.store ?? new InMemoryAtlasPrismIntegrationStore(),
    unifiedRecovery,
  });
}

export function persistAtlasPrismIntegrationSnapshot(runtime: AtlasPrismInstitutionalReleaseCandidateRuntime): {
  readonly store: ReturnType<AtlasPrismIntegrationStore['snapshot']>;
  readonly reservations: ReturnType<UnifiedReservationCoordinator['snapshot']>;
} {
  return Object.freeze({
    store: runtime.store.snapshot(),
    reservations: runtime.reservations.snapshot(),
  });
}

export function restoreAtlasPrismIntegrationSnapshot(
  runtime: AtlasPrismInstitutionalReleaseCandidateRuntime,
  snapshot: ReturnType<typeof persistAtlasPrismIntegrationSnapshot>,
): void {
  runtime.store.restore(snapshot.store);
  runtime.reservations.restore(snapshot.reservations);
}