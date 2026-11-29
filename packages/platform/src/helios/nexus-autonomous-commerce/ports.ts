import type {
  BoundedCounteroffer,
  CommercialQuotation,
  ProposedCommercialTerms,
} from './types.ts';

export type NexusAutonomousCommercePorts = {
  readonly requestQuotations: (input: {
    readonly providerRefs: readonly string[];
    readonly objective: string;
  }) => Promise<readonly CommercialQuotation[]>;
  readonly verifyDeliveryEvidence: (input: {
    readonly providerRef: string;
    readonly attestationRef: string;
  }) => Promise<{ readonly valid: boolean; readonly qualityScore: number }>;
  readonly reserveProductiveCapacity: (input: {
    readonly providerRef: string;
    readonly priceMinor: bigint;
    readonly currency: string;
  }) => Promise<{ readonly reserved: boolean; readonly reservationRef: string | null }>;
  readonly recommendPrismSettlement: (input: {
    readonly obligationRef: string;
    readonly amountMinor: bigint;
    readonly currency: string;
  }) => Promise<{ readonly recommendationRef: string; readonly atlasConditional: boolean }>;
  readonly issueVerifiedEconomicReceipt: (input: {
    readonly transactionRef: string;
  }) => Promise<{ readonly verRef: string | null }>;
  readonly atlasFinancialFirewallCheck: (input: {
    readonly amountMinor: bigint;
    readonly agentRef: string;
    readonly principalRef: string;
  }) => Promise<{ readonly permitted: boolean; readonly code?: string }>;
  readonly submitPeiProposal: (input: {
    readonly terms: ProposedCommercialTerms;
  }) => Promise<{ readonly peiRef: string | null }>;
  readonly applyCounteroffer?: (input: BoundedCounteroffer) => Promise<CommercialQuotation | null>;
};