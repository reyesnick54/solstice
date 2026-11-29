import {
  PCD_PROTOCOL_VERSION,
  PCD_SCHEMA_VERSION,
  PCD_SIGNATURE_ALGORITHM,
  PCD_SIGNATURE_DOMAIN,
} from './constants.ts';
import { agreementTermsCommitment, invoiceBodyCommitment, paymentRequestCommitment } from './commitment.ts';
import { assertInvoiceTotalsMatch } from './invoice-arithmetic.ts';
import { pcdSimulationHmacHex } from './crypto.ts';
import type {
  PcdSigningCredential,
  ProgrammableCommercialAgreement,
  SignedEconomicInvoice,
  SignedPaymentRequest,
} from './types.ts';

export type BuildInvoiceInput = Omit<
  SignedEconomicInvoice,
  'schemaVersion' | 'protocolVersion' | 'invoiceCommitmentId' | 'digitalSignatureHex' | 'signatureAlgorithm' | 'isNotExecutionAuthority' | 'isNotLegalEnforceabilityClaim'
>;

export type BuildAgreementInput = Omit<
  ProgrammableCommercialAgreement,
  | 'schemaVersion'
  | 'protocolVersion'
  | 'signedTermsCommitmentId'
  | 'digitalSignatureHex'
  | 'signatureAlgorithm'
  | 'isNotExecutionAuthority'
  | 'isNotLegalEnforceabilityClaim'
>;

export type BuildPaymentRequestInput = Omit<
  SignedPaymentRequest,
  | 'schemaVersion'
  | 'protocolVersion'
  | 'requestCommitmentId'
  | 'digitalSignatureHex'
  | 'signatureAlgorithm'
  | 'isNotExecutionAuthority'
>;

function invoiceSignatureMaterial(invoice: SignedEconomicInvoice): string {
  return JSON.stringify({
    domain: PCD_SIGNATURE_DOMAIN,
    documentKind: 'INVOICE',
    invoiceId: invoice.invoiceId,
    invoiceCommitmentId: invoice.invoiceCommitmentId,
    issuerLegalEntityRef: invoice.issuerLegalEntityRef,
    isNotExecutionAuthority: true,
  });
}

export function signEconomicInvoice(input: BuildInvoiceInput, credential: PcdSigningCredential): SignedEconomicInvoice {
  if (credential.legalEntityRef !== input.issuerLegalEntityRef) {
    throw new Error('issuer credential legal entity mismatch');
  }
  if (
    !assertInvoiceTotalsMatch(input.currency, input.lineItems, input.taxes, input.discounts, {
      subtotalMinor: input.subtotalMinor,
      totalPayableMinor: input.totalPayableMinor,
    })
  ) {
    throw new Error('invoice totals do not match line items');
  }

  const unsignedBody: Omit<SignedEconomicInvoice, 'digitalSignatureHex' | 'invoiceCommitmentId'> = Object.freeze({
    ...input,
    schemaVersion: PCD_SCHEMA_VERSION,
    protocolVersion: PCD_PROTOCOL_VERSION,
    signatureAlgorithm: PCD_SIGNATURE_ALGORITHM,
    isNotExecutionAuthority: true,
    isNotLegalEnforceabilityClaim: true,
  });
  const commitmentId = invoiceBodyCommitment(unsignedBody);
  const withCommitment: SignedEconomicInvoice = Object.freeze({
    ...unsignedBody,
    invoiceCommitmentId: commitmentId,
    digitalSignatureHex: '',
  });
  const sig = pcdSimulationHmacHex(credential.secretUtf8, invoiceSignatureMaterial(withCommitment));
  return Object.freeze({ ...withCommitment, digitalSignatureHex: sig });
}

function agreementSignatureMaterial(agreement: ProgrammableCommercialAgreement): string {
  return JSON.stringify({
    domain: PCD_SIGNATURE_DOMAIN,
    documentKind: 'AGREEMENT',
    agreementId: agreement.agreementId,
    agreementVersion: agreement.agreementVersion,
    signedTermsCommitmentId: agreement.signedTermsCommitmentId,
    isNotExecutionAuthority: true,
  });
}

export function signCommercialAgreement(
  input: BuildAgreementInput,
  credential: PcdSigningCredential,
): ProgrammableCommercialAgreement {
  const termsCommitment = agreementTermsCommitment(input);
  const unsigned: Omit<ProgrammableCommercialAgreement, 'digitalSignatureHex'> = Object.freeze({
    ...input,
    schemaVersion: PCD_SCHEMA_VERSION,
    protocolVersion: PCD_PROTOCOL_VERSION,
    signedTermsCommitmentId: termsCommitment,
    signatureAlgorithm: PCD_SIGNATURE_ALGORITHM,
    isNotExecutionAuthority: true,
    isNotLegalEnforceabilityClaim: true,
  });
  const sig = pcdSimulationHmacHex(
    credential.secretUtf8,
    agreementSignatureMaterial(unsigned as ProgrammableCommercialAgreement),
  );
  return Object.freeze({ ...unsigned, digitalSignatureHex: sig });
}

function paymentRequestSignatureMaterial(request: SignedPaymentRequest): string {
  return JSON.stringify({
    domain: PCD_SIGNATURE_DOMAIN,
    documentKind: 'PAYMENT_REQUEST',
    requestId: request.requestId,
    requestCommitmentId: request.requestCommitmentId,
    isNotExecutionAuthority: true,
  });
}

export function signPaymentRequest(input: BuildPaymentRequestInput, credential: PcdSigningCredential): SignedPaymentRequest {
  if (credential.principalRef !== input.requestingParticipantRef) {
    throw new Error('payment request credential principal mismatch');
  }
  const commitmentId = paymentRequestCommitment(input);
  const unsigned: Omit<SignedPaymentRequest, 'digitalSignatureHex'> = Object.freeze({
    ...input,
    schemaVersion: PCD_SCHEMA_VERSION,
    protocolVersion: PCD_PROTOCOL_VERSION,
    requestCommitmentId: commitmentId,
    signatureAlgorithm: PCD_SIGNATURE_ALGORITHM,
    isNotExecutionAuthority: true,
  });
  const sig = pcdSimulationHmacHex(
    credential.secretUtf8,
    paymentRequestSignatureMaterial(unsigned as SignedPaymentRequest),
  );
  return Object.freeze({ ...unsigned, digitalSignatureHex: sig });
}

export { invoiceSignatureMaterial, agreementSignatureMaterial, paymentRequestSignatureMaterial };