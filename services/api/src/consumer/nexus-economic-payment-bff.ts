/**
 * Consumer BFF contracts for NEXUS economic payment flows (simulation).
 */

import {
  ECONOMIC_CONVERSATION_STATUS_VALUES,
  NEXUS_PRISM_INTEGRATION_POSTURE,
  buildIndependentlyVerifiedAuthorizationView,
  type EconomicConversationFinancialStatus,
} from '@solstice/sovereign-financial-fabric/nexus/economic-messaging-payment-integration';

export type NexusEconomicPaymentBffSurface = {
  readonly listFinancialStatuses: () => readonly EconomicConversationFinancialStatus[];
  readonly posture: typeof NEXUS_PRISM_INTEGRATION_POSTURE;
  readonly previewAuthorizationView: (input: {
    readonly amountMinor: string;
    readonly currency: string;
    readonly requestingPartyRef: string;
    readonly receivingPartyRef: string;
    readonly fundingSourceRef: string;
    readonly purpose: string;
  }) => ReturnType<typeof buildIndependentlyVerifiedAuthorizationView>;
};

export function createNexusEconomicPaymentBffSurface(): NexusEconomicPaymentBffSurface {
  return Object.freeze({
    listFinancialStatuses: () => ECONOMIC_CONVERSATION_STATUS_VALUES,
    posture: NEXUS_PRISM_INTEGRATION_POSTURE,
    previewAuthorizationView: (input) =>
      buildIndependentlyVerifiedAuthorizationView({
        terms: Object.freeze({
          sourceAccountRef: input.fundingSourceRef,
          beneficiaryRef: input.receivingPartyRef,
          assetOrCurrency: input.currency,
          amountMinor: input.amountMinor,
          maximumFeesMinor: '0',
          minimumAcceptableProceedsMinor: input.amountMinor,
          commercialPurpose: input.purpose,
          quoteConstraints: Object.freeze([]),
          deliveryConditions: Object.freeze([]),
          expiration: '2099-01-01T00:00:00.000Z',
          termsCommitmentId: `bff-preview:${input.amountMinor}:${input.currency}`,
        }),
        requestingPartyRef: input.requestingPartyRef,
        receivingPartyRef: input.receivingPartyRef,
        exchangeRate: null,
        materialRisks: Object.freeze(['SIMULATION_ONLY']),
        contractualConditions: Object.freeze([]),
      }),
  });
}