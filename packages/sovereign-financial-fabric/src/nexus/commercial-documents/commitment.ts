import {
  PCD_AGREEMENT_TERMS_DOMAIN,
  PCD_INVOICE_TERMS_DOMAIN,
  PCD_PAYMENT_REQUEST_DOMAIN,
  PCD_PROTOCOL_VERSION,
  PCD_SCHEMA_VERSION,
} from './constants.ts';
import { pcdObjectCommitment } from './crypto.ts';
import type {
  ProgrammableCommercialAgreement,
  SignedEconomicInvoice,
  SignedPaymentRequest,
} from './types.ts';

export const INVOICE_MATERIAL_FIELD_KEYS = [
  'amount',
  'currency',
  'beneficiary',
  'lineItems',
  'paymentTerms',
  'dueDate',
  'contractReference',
] as const;

export function invoiceMaterialTermsCommitment(invoice: Pick<
  SignedEconomicInvoice,
  | 'currency'
  | 'lineItems'
  | 'subtotalMinor'
  | 'taxes'
  | 'discounts'
  | 'totalPayableMinor'
  | 'verifiedPaymentDestinationRef'
  | 'paymentTerms'
  | 'dueDate'
  | 'contractReference'
>): string {
  return pcdObjectCommitment(PCD_INVOICE_TERMS_DOMAIN, {
    schemaVersion: PCD_SCHEMA_VERSION,
    kind: 'INVOICE_MATERIAL_TERMS',
    currency: invoice.currency,
    lineItems: invoice.lineItems,
    subtotalMinor: invoice.subtotalMinor,
    taxes: invoice.taxes,
    discounts: invoice.discounts,
    totalPayableMinor: invoice.totalPayableMinor,
    verifiedPaymentDestinationRef: invoice.verifiedPaymentDestinationRef,
    paymentTerms: invoice.paymentTerms,
    dueDate: invoice.dueDate,
    contractReference: invoice.contractReference,
  });
}

export function stripInvoiceCommitmentFields(
  invoice: SignedEconomicInvoice,
): Omit<SignedEconomicInvoice, 'digitalSignatureHex' | 'invoiceCommitmentId'> {
  const { digitalSignatureHex: _signature, invoiceCommitmentId: _commitment, ...body } = invoice;
  return body;
}

export function invoiceBodyCommitment(invoice: Omit<SignedEconomicInvoice, 'digitalSignatureHex' | 'invoiceCommitmentId'>): string {
  const material = invoiceMaterialTermsCommitment(invoice);
  return pcdObjectCommitment(PCD_INVOICE_TERMS_DOMAIN, {
    schemaVersion: PCD_SCHEMA_VERSION,
    kind: 'SIGNED_ECONOMIC_INVOICE',
    protocolVersion: PCD_PROTOCOL_VERSION,
    invoiceId: invoice.invoiceId,
    issuerLegalEntityRef: invoice.issuerLegalEntityRef,
    customerIdentityRef: invoice.customerIdentityRef,
    invoiceNumber: invoice.invoiceNumber,
    issueDate: invoice.issueDate,
    materialTermsCommitment: material,
    attachmentCommitments: invoice.attachmentCommitments,
    lifecycleStatus: invoice.lifecycleStatus,
    isNotExecutionAuthority: true,
  });
}

export function agreementTermsCommitment(
  agreement: Pick<
    ProgrammableCommercialAgreement,
    | 'agreementId'
    | 'agreementVersion'
    | 'parentAgreementVersionId'
    | 'participatingParties'
    | 'commercialSubject'
    | 'deliverables'
    | 'pricingTermsUtf8'
    | 'paymentScheduleRef'
    | 'effectiveDate'
    | 'expirationDate'
  >,
): string {
  return pcdObjectCommitment(PCD_AGREEMENT_TERMS_DOMAIN, {
    schemaVersion: PCD_SCHEMA_VERSION,
    kind: 'COMMERCIAL_AGREEMENT_TERMS',
    agreementId: agreement.agreementId,
    agreementVersion: agreement.agreementVersion,
    parentAgreementVersionId: agreement.parentAgreementVersionId,
    participatingParties: agreement.participatingParties,
    commercialSubject: agreement.commercialSubject,
    deliverables: agreement.deliverables,
    pricingTermsDigest: agreement.pricingTermsUtf8,
    paymentScheduleRef: agreement.paymentScheduleRef,
    effectiveDate: agreement.effectiveDate,
    expirationDate: agreement.expirationDate,
  });
}

export function paymentRequestCommitment(
  request: Pick<
    SignedPaymentRequest,
    | 'requestId'
    | 'requestingParticipantRef'
    | 'intendedPayerRef'
    | 'invoiceRef'
    | 'agreementRef'
    | 'amountMinor'
    | 'currency'
    | 'verifiedBeneficiaryRef'
    | 'paymentPurpose'
    | 'expiration'
    | 'proofOfEconomicIntentRef'
    | 'quotationRef'
  >,
): string {
  return pcdObjectCommitment(PCD_PAYMENT_REQUEST_DOMAIN, {
    schemaVersion: PCD_SCHEMA_VERSION,
    kind: 'SIGNED_PAYMENT_REQUEST',
    protocolVersion: PCD_PROTOCOL_VERSION,
    requestId: request.requestId,
    requestingParticipantRef: request.requestingParticipantRef,
    intendedPayerRef: request.intendedPayerRef,
    invoiceRef: request.invoiceRef,
    agreementRef: request.agreementRef,
    amountMinor: request.amountMinor,
    currency: request.currency,
    verifiedBeneficiaryRef: request.verifiedBeneficiaryRef,
    paymentPurpose: request.paymentPurpose,
    expiration: request.expiration,
    proofOfEconomicIntentRef: request.proofOfEconomicIntentRef,
    quotationRef: request.quotationRef,
    isNotExecutionAuthority: true,
  });
}

export function deriveInvoiceId(commitmentId: string, issuerRef: string): string {
  return pcdObjectCommitment(PCD_INVOICE_TERMS_DOMAIN, {
    kind: 'INVOICE_ID',
    commitmentId,
    issuerRef,
  });
}