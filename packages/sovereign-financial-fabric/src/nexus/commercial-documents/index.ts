export {
  PCD_CAPABILITY_ID,
  PCD_REFERENCE,
  PCD_SCHEMA_VERSION,
  PCD_PROTOCOL_VERSION,
  PCD_SIGNATURE_ALGORITHM,
  INVOICE_LIFECYCLE_STATES,
  AGREEMENT_LIFECYCLE_STATES,
  PCD_DISCLOSURE_PROFILES,
  MILESTONE_PAYMENT_KINDS,
  type InvoiceLifecycleStatus,
  type AgreementLifecycleStatus,
  type PcdDisclosureProfile,
  type MilestonePaymentKind,
} from './constants.ts';

export * from './types.ts';
export * from './sdk.ts';
export { createCommercialDocumentService, verifyStoredInvoice, type CommercialDocumentService } from './service.ts';
export {
  signEconomicInvoice,
  signCommercialAgreement,
  signPaymentRequest,
  type BuildInvoiceInput,
  type BuildAgreementInput,
  type BuildPaymentRequestInput,
} from './signing.ts';
export {
  verifySignedEconomicInvoice,
  verifySignedPaymentRequest,
  verifyCommercialAgreementSignature,
  acceptCommercialAgreement,
  detectInvoiceMaterialTamper,
} from './verification.ts';
export { computeInvoiceTotals, assertLineItemsConsistent } from './invoice-arithmetic.ts';
export { assertInvoiceLifecycleTransition, assertAgreementLifecycleTransition, deriveInvoicePaymentStatus } from './lifecycle.ts';
export { InMemoryDuplicateInvoiceTracker, duplicateInvoiceKey } from './duplicate-tracker.ts';
export { issueSupersedingInvoiceAmendment, issueCreditNote } from './amendments.ts';
export { commitEncryptedAttachment, verifyAttachmentCommitment } from './attachments.ts';
export { exportContractualEvidence } from './disclosure.ts';
export {
  heliosSummarizeInvoice,
  heliosCompareAgreementTerms,
  heliosDetectDuplicateObligations,
  heliosAnalyzePaymentSchedule,
} from './helios.ts';
export { bindPaymentRequestToPei, bindPaymentRequestToPrismQuotation, correlateInvoiceToEconomicMessage } from './integration.ts';
export { runPcdSimulationScenarios, type PcdScenarioResult } from './scenarios.ts';
export {
  PCD_FIXTURE_NOW,
  PCD_FIXTURE_DUE,
  PCD_FIXTURE_EXPIRES,
  PCD_FIXTURE_HIDING_SALT,
  buildFixtureInvoiceInput,
  buildFixtureAgreementInput,
  buildFixturePaymentRequestInput,
  pcdFixtureCredential,
} from './fixtures.ts';

export const NEXUS_COMMERCIAL_DOCUMENTS_CAPABILITY = Object.freeze({
  capabilityId: 'sunrey-nexus-commercial-documents',
  family: 'NEXUS' as const,
  reference: 'SFF3-042',
  schemaVersion: 'sunrey.nexus.commercial-documents.v1',
  environment: 'simulation' as const,
  mayVerifyCommercialDocuments: true,
  mayNegotiateAgreements: true,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayBypassKernel: false,
  mayClaimLegalEnforceability: false,
  heliosMayCreateObligations: false,
  isNotFinancialAuthority: true,
});