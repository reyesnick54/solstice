import { createHash } from 'node:crypto';

import type { MerchantSettlementCertificate } from './types.ts';

export type MerchantReconciliationRow = {
  readonly paymentIntentId: string;
  readonly merchantId: string;
  readonly settledMinor: bigint;
  readonly currency: string;
  readonly certificateId: string;
  readonly atlasCertificateRef: string;
  readonly reconciled: boolean;
};

export function bindMetlAtlasSettlementCertificate(
  certificate: MerchantSettlementCertificate,
  now: string,
): MerchantReconciliationRow {
  const atlasCertificateRef = createHash('sha256')
    .update(
      `asc:${certificate.paymentIntentId}:${certificate.atlasConditionalSettlementRef ?? certificate.certificateId}:${now}`,
    )
    .digest('hex');
  return Object.freeze({
    paymentIntentId: certificate.paymentIntentId,
    merchantId: certificate.merchantId,
    settledMinor: certificate.settledAmountMinor,
    currency: certificate.settlementCurrency,
    certificateId: certificate.certificateId,
    atlasCertificateRef,
    reconciled: certificate.deliveryEvidenceRefs.length > 0,
  });
}