import { createHash, randomUUID } from 'node:crypto';

import { Money } from '../../../money/src/money.ts';
import type { CurrencyCode } from '../../../domain/src/currency.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';

export type OffRampSettlementCapsule = {
  readonly capsuleId: string;
  readonly commitmentId: string;
  readonly capsuleLabel: string;
  readonly settlementMode: 'SEQUENTIAL';
  readonly withdrawalId: string;
  readonly payoutMinor: bigint;
  readonly currency: CurrencyCode;
  readonly beneficiaryFingerprint: string;
  readonly authorizedAt: UtcInstant;
};

export function buildPayoutSettlementCapsule(input: {
  readonly withdrawalId: string;
  readonly payoutMinor: bigint;
  readonly currency: CurrencyCode;
  readonly beneficiaryFingerprint: string;
  readonly now: UtcInstant;
}): OffRampSettlementCapsule {
  const capsuleId = `esc_${randomUUID().replace(/-/g, '')}`;
  const commitmentId = createHash('sha256')
    .update(
      JSON.stringify({
        withdrawalId: input.withdrawalId,
        payout: Money.fromMinorUnits(input.payoutMinor, input.currency).toJSON(),
        beneficiaryFingerprint: input.beneficiaryFingerprint,
        authorizedAt: input.now,
      }),
    )
    .digest('hex');
  return Object.freeze({
    capsuleId,
    commitmentId,
    capsuleLabel: 'PRISM_NATIVE_OFF_RAMP_FIAT_PAYOUT',
    settlementMode: 'SEQUENTIAL',
    withdrawalId: input.withdrawalId,
    payoutMinor: input.payoutMinor,
    currency: input.currency,
    beneficiaryFingerprint: input.beneficiaryFingerprint,
    authorizedAt: input.now,
  });
}

export type AtlasOffRampReconciliation = {
  readonly reconciliationId: string;
  readonly withdrawalId: string;
  readonly providerOperationRef: string | null;
  readonly finalized: boolean;
  readonly sealedAt: UtcInstant;
};

export function sealOffRampReconciliation(input: {
  readonly withdrawalId: string;
  readonly providerOperationRef: string | null;
  readonly finalized: boolean;
  readonly now: UtcInstant;
}): AtlasOffRampReconciliation {
  return Object.freeze({
    reconciliationId: `atlas_recon_${randomUUID().replace(/-/g, '')}`,
    withdrawalId: input.withdrawalId,
    providerOperationRef: input.providerOperationRef,
    finalized: input.finalized,
    sealedAt: input.now,
  });
}