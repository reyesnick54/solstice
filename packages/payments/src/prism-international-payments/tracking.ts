import { Money } from '../../../money/src/money.ts';
import type {
  CustomerInternationalPaymentTrackingView,
  InternationalPaymentOrchestrationRecord,
} from './types.ts';

export function mapOrchestrationToCustomerTrackingView(
  record: InternationalPaymentOrchestrationRecord,
): CustomerInternationalPaymentTrackingView {
  const rate =
    record.routeRecommendation &&
    record.routeRecommendation.effectiveFxRateDenominator !== 0n
      ? `${record.routeRecommendation.effectiveFxRateNumerator}/${record.routeRecommendation.effectiveFxRateDenominator}`
      : null;
  const requiredAction =
    record.status === 'REJECTED'
      ? 'Contact support'
      : record.status === 'UNKNOWN_EXTERNAL'
        ? 'Awaiting settlement confirmation'
        : record.status === 'PENDING'
          ? 'Authorize payment'
          : null;
  const expected =
    record.destinationDisclosure?.expectedDestinationAmount ??
    (record.routeRecommendation
      ? record.routeRecommendation.expectedDestinationAmount
      : Money.fromMinorUnits(0n, record.intent.destinationCurrency));
  return Object.freeze({
    schema: 'sunrey.consumer-bff.international-payment.v1',
    paymentId: record.orchestrationId,
    sendingAmount: record.intent.sourceAmount,
    exchangeRateLabel: rate,
    totalDisclosedFeesMinor: record.costBreakdown?.totalDisclosedFeesMinor ?? 0n,
    expectedRecipientAmount: expected,
    guaranteedRecipientAmount: record.destinationDisclosure?.guaranteedDestinationAmount ?? null,
    settlementEstimateUtc: record.routeRecommendation
      ? (new Date(
          Date.parse(record.createdAt) + Number(record.routeRecommendation.settlementEstimateMs),
        ).toISOString() as import('../../../domain/src/time.ts').UtcInstant)
      : null,
    status: record.status,
    requiredCustomerAction: requiredAction,
    receiptAvailable: record.status === 'COMPLETED',
    sandboxSimulation: true,
  });
}