import { randomUUID } from 'node:crypto';

import type { OffRampCustomerDisclosure, OffRampSaleRecord, OffRampWithdrawalRecord } from './types.ts';

export function buildSaleDisclosure(record: OffRampSaleRecord, estimatedSettlementSeconds: number | null): OffRampCustomerDisclosure {
  return Object.freeze({
    disclosureId: `dis_sale_${randomUUID().replace(/-/g, '')}`,
    kind: 'SALE',
    executedSalePriceUnits: record.averagePriceUnits,
    nativeQuantitySold: record.executedQuantity,
    grossFiatProceedsMinor: record.grossProceedsMinor,
    exchangeFeesMinor: record.exchangeFeesMinor,
    paymentFeesMinor: 0n,
    fxFeesMinor: 0n,
    netExpectedPayoutMinor: record.netProceedsMinor,
    estimatedSettlementSeconds,
    statusLabel: record.status,
    noGuaranteedRedemptionPrice: true,
  });
}

export function buildWithdrawalDisclosure(
  record: OffRampWithdrawalRecord,
  estimatedSettlementSeconds: number,
): OffRampCustomerDisclosure {
  return Object.freeze({
    disclosureId: `dis_wdr_${randomUUID().replace(/-/g, '')}`,
    kind: 'WITHDRAWAL',
    executedSalePriceUnits: null,
    nativeQuantitySold: null,
    grossFiatProceedsMinor: record.intent.availableWithdrawalMinor,
    exchangeFeesMinor: 0n,
    paymentFeesMinor: record.paymentFeesMinor,
    fxFeesMinor: record.fxFeesMinor,
    netExpectedPayoutMinor: record.netPayoutMinor,
    estimatedSettlementSeconds,
    statusLabel: record.status,
    noGuaranteedRedemptionPrice: true,
  });
}