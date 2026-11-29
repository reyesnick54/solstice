import type { PcdDisclosureProfile } from './constants.ts';
import type { PcdDisclosureBundle, SignedEconomicInvoice } from './types.ts';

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
  return Object.freeze({
    profile: input.profile,
    documentCommitmentIds: Object.freeze(input.invoices.map((inv) => inv.invoiceCommitmentId)),
    redactedFields: Object.freeze([...PROFILE_REDACTIONS[input.profile]]),
    exportedAt: input.exportedAt,
  });
}