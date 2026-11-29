import type { PerFillFinancialSettlement } from './types.ts';

export const CONSUMER_BFF_SETTLEMENT_SCHEMA = 'sunrey.consumer-bff.native-settlement.v1' as const;

export type ConsumerBffNativeSettlementView = {
  readonly schema: typeof CONSUMER_BFF_SETTLEMENT_SCHEMA;
  readonly settlementId: string;
  readonly fillRef: string;
  readonly status: 'PENDING' | 'SETTLED' | 'FAILED';
  readonly quantityDelivered: string;
  readonly considerationMinor: string;
  readonly currency: string;
  readonly balanceAuthority: 'CUSTODY_ENTITLEMENT' | 'CHAIN_FINALIZED' | 'EXCHANGE_INTERNAL';
  readonly frontendAuthoritativeBalance: false;
  readonly sandboxSimulation: true;
};

export function mapPrismFillToConsumerBffView(input: {
  readonly fill: PerFillFinancialSettlement;
  readonly currency: string;
  readonly balanceAuthority: ConsumerBffNativeSettlementView['balanceAuthority'];
}): ConsumerBffNativeSettlementView {
  const status =
    input.fill.settlementStatus === 'COMPLETED'
      ? 'SETTLED'
      : input.fill.settlementStatus === 'FAILED' || input.fill.duplicateFillBlocked
        ? 'FAILED'
        : 'PENDING';
  return Object.freeze({
    schema: CONSUMER_BFF_SETTLEMENT_SCHEMA,
    settlementId: input.fill.settlementId,
    fillRef: input.fill.fillRef,
    status,
    quantityDelivered: input.fill.quantityDelivered.toString(),
    considerationMinor: input.fill.considerationSettledMinor.toString(),
    currency: input.currency,
    balanceAuthority: input.balanceAuthority,
    frontendAuthoritativeBalance: false,
    sandboxSimulation: true,
  });
}