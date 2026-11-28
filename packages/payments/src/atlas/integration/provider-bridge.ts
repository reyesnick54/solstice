import type { UtcInstant } from '../../../../domain/src/time.ts';

import type { InstitutionalFinancialMessage } from '../canonical-message.ts';
import { normalizeProviderOrIsoStatus } from '../status-engine.ts';
import type { PhaseCReconciliationSnapshot } from '../../production-adapters/reconciliation/bridge.ts';
import { snapshotFinancialReconciliation } from '../../production-adapters/reconciliation/bridge.ts';
import type { FinancialProviderReconciliationPort, FinancialReconciliationWindow } from '../../production-adapters/reconciliation/contract.ts';

export type AtlasProviderRuntimeBinding = {
  readonly providerId: string;
  readonly reconciliationPort: FinancialProviderReconciliationPort | null;
};

export type AtlasNormalizedPaymentObservation = {
  readonly message: InstitutionalFinancialMessage;
  readonly providerStatus: string;
  readonly normalizedStatus: ReturnType<typeof normalizeProviderOrIsoStatus>;
  readonly observedAt: UtcInstant;
};

export function observeAtlasPaymentStatus(
  message: InstitutionalFinancialMessage,
  providerStatus: string,
  observedAt: UtcInstant,
): AtlasNormalizedPaymentObservation {
  return Object.freeze({
    message,
    providerStatus,
    normalizedStatus: normalizeProviderOrIsoStatus(providerStatus),
    observedAt,
  });
}

export function atlasReconciliationSnapshot(
  binding: AtlasProviderRuntimeBinding,
  window: FinancialReconciliationWindow,
): PhaseCReconciliationSnapshot | null {
  if (!binding.reconciliationPort) {
    return null;
  }
  return snapshotFinancialReconciliation(binding.reconciliationPort, window);
}