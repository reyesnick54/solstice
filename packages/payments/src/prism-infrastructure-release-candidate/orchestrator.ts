import type { Clock } from '../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../evidence/src/vault.ts';

import { createAtlasSettlementResilienceService } from '../atlas/settlement-resilience/index.ts';
import { PrismTreasuryExposureEngine } from '../prism/treasury-exposure/engine.ts';

import { PrismOperationalControls } from './operational-controls.ts';
import { InMemoryPrismInfrastructureStore, type PrismInfrastructureStore } from './store.ts';
import { PrismWithdrawalOrchestrator } from './withdrawal-orchestrator.ts';

export type PrismInfrastructureReleaseCandidateRuntime = {
  readonly clock: Clock;
  readonly vault: EvidenceVault;
  readonly store: PrismInfrastructureStore;
  readonly withdrawals: PrismWithdrawalOrchestrator;
  readonly operationalControls: PrismOperationalControls;
  readonly treasuryStress: PrismTreasuryExposureEngine;
  readonly atlasSettlement: ReturnType<typeof createAtlasSettlementResilienceService>;
};

export function createPrismInfrastructureReleaseCandidateRuntime(input: {
  readonly clock: Clock;
  readonly vault: EvidenceVault;
  readonly store?: PrismInfrastructureStore;
}): PrismInfrastructureReleaseCandidateRuntime {
  const store = input.store ?? new InMemoryPrismInfrastructureStore();
  const atlasSettlement = createAtlasSettlementResilienceService({
    clock: input.clock,
    vault: input.vault,
    paymentPorts: {
      submit: async () => ({
        kind: 'ACCEPTED',
        providerOperationRef: 'sim_default',
      }),
      query: async () => ({ kind: 'CONFIRMED', providerOperationRef: 'sim_default' }),
    },
  });
  return Object.freeze({
    clock: input.clock,
    vault: input.vault,
    store,
    withdrawals: new PrismWithdrawalOrchestrator(),
    operationalControls: new PrismOperationalControls(),
    treasuryStress: new PrismTreasuryExposureEngine(),
    atlasSettlement,
  });
}