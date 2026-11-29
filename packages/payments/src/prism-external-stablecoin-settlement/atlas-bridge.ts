import type { UtcInstant } from '../../../domain/src/time.ts';

import type { ExternalFundingRecord } from './types.ts';

export type AtlasExternalSettlementEvidence = {
  readonly fundingId: string;
  readonly correlationId: string;
  readonly providerId: string;
  readonly lifecycleStage: ExternalFundingRecord['lifecycleStage'];
  readonly fiatAmountMinor: bigint | null;
  readonly fiatCurrency: string;
  readonly reconciliationStatus: ExternalFundingRecord['reconciliationStatus'];
  readonly ledgerAuthority: false;
  readonly observedAt: UtcInstant;
};

export function atlasEvidenceFromExternalFunding(
  record: ExternalFundingRecord,
  observedAt: UtcInstant,
): AtlasExternalSettlementEvidence {
  return Object.freeze({
    fundingId: record.fundingId,
    correlationId: record.fundingId,
    providerId: record.providerId,
    lifecycleStage: record.lifecycleStage,
    fiatAmountMinor: record.confirmedFiatMinor,
    fiatCurrency: record.fiatCurrency,
    reconciliationStatus: record.reconciliationStatus,
    ledgerAuthority: false as const,
    observedAt,
  });
}