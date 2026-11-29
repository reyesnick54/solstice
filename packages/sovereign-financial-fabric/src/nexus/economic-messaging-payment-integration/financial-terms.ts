import type { EmpDecryptedPayload, EmpPaymentRequestPayload, NexusEconomicMessageEnvelope } from '../economic-message-protocol/types.ts';
import type { CanonicalEconomicTerms } from '../proof-of-economic-intent/types.ts';

export type ExtractedFinancialTerms = {
  readonly sourceAccountRef: string;
  readonly beneficiaryRef: string;
  readonly assetOrCurrency: string;
  readonly amountMinor: string;
  readonly maximumFeesMinor: string;
  readonly minimumAcceptableProceedsMinor: string;
  readonly commercialPurpose: string;
  readonly quoteConstraints: readonly string[];
  readonly deliveryConditions: readonly string[];
  readonly expiration: string;
  readonly termsCommitmentId: string;
};

function termsCommitmentId(material: Record<string, unknown>): string {
  return `terms-commit:${JSON.stringify(material).length}:${Object.keys(material).join(',')}`;
}

export function extractFinancialTermsFromPayload(
  envelope: NexusEconomicMessageEnvelope,
  payload: EmpDecryptedPayload,
  fundingSourceRef: string,
): ExtractedFinancialTerms | null {
  if (payload.payloadSchema === 'sunrey.sff3.emp.payment-request.v1') {
    const pr = payload as EmpPaymentRequestPayload;
    const material = {
      messageId: envelope.messageId,
      amount: pr.amount.minorUnits,
      currency: pr.amount.currency,
      destination: pr.permittedDestinationRef,
    };
    return Object.freeze({
      sourceAccountRef: fundingSourceRef,
      beneficiaryRef: pr.permittedDestinationRef,
      assetOrCurrency: pr.amount.currency,
      amountMinor: pr.amount.minorUnits,
      maximumFeesMinor: '500',
      minimumAcceptableProceedsMinor: pr.amount.minorUnits,
      commercialPurpose: pr.paymentPurpose,
      quoteConstraints: Object.freeze([]),
      deliveryConditions: Object.freeze([]),
      expiration: pr.expiresAt,
      termsCommitmentId: termsCommitmentId(material),
    });
  }
  return null;
}

export function extractedTermsToCanonical(
  terms: ExtractedFinancialTerms,
  actionType: string,
): CanonicalEconomicTerms {
  return Object.freeze({
    actionType,
    sourceAccountRef: terms.sourceAccountRef,
    destinationAccountRef: terms.beneficiaryRef,
    currency: terms.assetOrCurrency,
    amountMinor: terms.amountMinor,
    maximumFeesMinor: terms.maximumFeesMinor,
    minimumProceedsMinor: terms.minimumAcceptableProceedsMinor,
    maximumSlippageBps: '50',
    transactionPurpose: terms.commercialPurpose,
    deliveryConditions: terms.deliveryConditions.length > 0 ? terms.deliveryConditions.join(';') : null,
    quoteRef: terms.quoteConstraints[0] ?? 'none',
    settlementRouteConstraints: 'SIMULATION_ONLY',
    executionDeadline: terms.expiration,
  });
}