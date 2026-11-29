import type { ExtractedFinancialTerms } from './financial-terms.ts';
import type { UserAuthorizationView } from './types.ts';

export function buildIndependentlyVerifiedAuthorizationView(input: {
  readonly terms: ExtractedFinancialTerms;
  readonly requestingPartyRef: string;
  readonly receivingPartyRef: string;
  readonly exchangeRate: string | null;
  readonly materialRisks: readonly string[];
  readonly contractualConditions: readonly string[];
}): UserAuthorizationView {
  return Object.freeze({
    requestingPartyRef: input.requestingPartyRef,
    receivingPartyRef: input.receivingPartyRef,
    amountMinor: input.terms.amountMinor,
    currency: input.terms.assetOrCurrency,
    feesMinor: input.terms.maximumFeesMinor,
    exchangeRate: input.exchangeRate,
    fundingSourceRef: input.terms.sourceAccountRef,
    transactionPurpose: input.terms.commercialPurpose,
    contractualConditions: Object.freeze([...input.contractualConditions]),
    materialRisks: Object.freeze([...input.materialRisks]),
    notAiSummaryOnly: true,
    termsCommitmentId: input.terms.termsCommitmentId,
  });
}