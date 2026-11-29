import type { PcdDisclosureBundle, PcdDisclosureProfile, SignedEconomicInvoice } from './types.ts';

const PROFILE_REDACTIONS: Readonly<Record<PcdDisclosureProfile, readonly string[]>> = Object.freeze({
  ORIGINAL_PARTIES: [],
  AUTHORIZED_FINANCIAL_INSTITUTION: ['lineItems.description'],
  MERCHANT_COUNTERPARTY: ['taxMetadataRef', 'accountingMetadataRef'],
  APPROVED_AUDITOR: ['attachmentCommitments'],
  REGULATOR: ['attachmentCommitments.ciphertextRef'],
  EXTERNAL_VERIFIER: ['verifiedPaymentDestinationRef', 'attachmentCommitments'],
});

export function exportContractualEvidence(input: {
  readonly profile: PcdDisclosureProfile;
  readonly invoices: readonly SignedEconomicInvoice[];
  readonly exportedAt: string;
}): PcdDisclosureBundle {
  const redactedFields = PROFILE_REDACTIONS[input.profile];
  return Object.freeze({
    profile: input.profile,
    documentCommitmentIds: Object.freeze(input.invoices.map((inv) => inv.invoiceCommitmentId)),
    redactedFields,
    exportedAt: input.exportedAt,
  });
}