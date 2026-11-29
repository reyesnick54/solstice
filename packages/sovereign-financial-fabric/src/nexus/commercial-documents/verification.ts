import { invoiceBodyCommitment, invoiceMaterialTermsCommitment } from './commitment.ts';
import { assertInvoiceTotalsMatch } from './invoice-arithmetic.ts';
import { deriveInvoicePaymentStatus } from './lifecycle.ts';
import { pcdSimulationHmacHex, pcdSimulationVerifyHmac } from './crypto.ts';
import { PCD_SIGNATURE_DOMAIN } from './constants.ts';
import {
  agreementSignatureMaterial,
  invoiceSignatureMaterial,
  paymentRequestSignatureMaterial,
} from './signing.ts';
import { paymentRequestCommitment } from './commitment.ts';
import type {
  PcdAgreementAcceptanceContext,
  PcdAgreementAcceptanceResult,
  PcdInvoiceVerificationContext,
  PcdInvoiceVerificationResult,
  PcdSigningCredential,
  ProgrammableCommercialAgreement,
  SignedEconomicInvoice,
  SignedPaymentRequest,
  AgreementAcceptanceRecord,
} from './types.ts';

const TAMPER_MATERIAL_KEYS: (keyof SignedEconomicInvoice)[] = [
  'totalPayableMinor',
  'currency',
  'verifiedPaymentDestinationRef',
  'lineItems',
  'paymentTerms',
  'dueDate',
  'contractReference',
];

export function detectInvoiceMaterialTamper(
  original: SignedEconomicInvoice,
  candidate: SignedEconomicInvoice,
): readonly string[] {
  const reasons: string[] = [];
  for (const key of TAMPER_MATERIAL_KEYS) {
    const a = JSON.stringify(original[key]);
    const b = JSON.stringify(candidate[key]);
    if (a !== b) {
      reasons.push(`material field mutated: ${key}`);
    }
  }
  const origMat = invoiceMaterialTermsCommitment(original);
  const candMat = invoiceMaterialTermsCommitment(candidate);
  if (origMat !== candMat && reasons.length === 0) {
    reasons.push('material terms commitment mismatch');
  }
  return Object.freeze(reasons);
}

export function verifySignedEconomicInvoice(
  invoice: SignedEconomicInvoice,
  credential: PcdSigningCredential,
  ctx: PcdInvoiceVerificationContext,
  duplicateKeySeen: boolean,
): PcdInvoiceVerificationResult {
  const reasons: string[] = [];
  const expectedCommitment = invoiceBodyCommitment({
    ...invoice,
    digitalSignatureHex: '',
    invoiceCommitmentId: '',
  });
  const commitmentIntact = expectedCommitment === invoice.invoiceCommitmentId;
  if (!commitmentIntact) {
    reasons.push('invoice commitment mismatch');
  }

  const signatureValid = pcdSimulationVerifyHmac(
    credential.secretUtf8,
    invoiceSignatureMaterial(invoice),
    invoice.digitalSignatureHex,
  );
  if (!signatureValid) {
    reasons.push('signature invalid');
  }

  const arithmeticValid = assertInvoiceTotalsMatch(invoice.currency, invoice.lineItems, invoice.taxes, invoice.discounts, {
    subtotalMinor: invoice.subtotalMinor,
    totalPayableMinor: invoice.totalPayableMinor,
  });
  if (!arithmeticValid) {
    reasons.push('invoice arithmetic invalid');
  }

  if (ctx.expectedIssuerRef && ctx.expectedIssuerRef !== invoice.issuerLegalEntityRef) {
    reasons.push('unexpected issuer');
  }
  if (ctx.revokedInvoiceIds?.has(invoice.invoiceId)) {
    reasons.push('invoice revoked');
  }
  if (duplicateKeySeen) {
    reasons.push('duplicate invoice obligation');
  }

  const derivedPaymentStatus = deriveInvoicePaymentStatus({
    declaredStatus: invoice.lifecycleStatus,
    invoiceId: invoice.invoiceId,
    currency: invoice.currency,
    totalPayableMinor: invoice.totalPayableMinor,
    dueDate: invoice.dueDate,
    nowUtc: ctx.nowUtc,
    settlementRecords: ctx.settlementRecords ?? [],
  });

  const valid = reasons.length === 0;
  return Object.freeze({
    valid,
    commitmentIntact,
    signatureValid,
    arithmeticValid,
    duplicateRisk: duplicateKeySeen,
    reasons: Object.freeze(reasons),
    derivedPaymentStatus,
  });
}

export function verifySignedPaymentRequest(
  request: SignedPaymentRequest,
  credential: PcdSigningCredential,
): { readonly valid: boolean; readonly reasons: readonly string[] } {
  const reasons: string[] = [];
  const commitment = paymentRequestCommitment(request);
  if (commitment !== request.requestCommitmentId) {
    reasons.push('payment request commitment mismatch');
  }
  if (
    !pcdSimulationVerifyHmac(credential.secretUtf8, paymentRequestSignatureMaterial(request), request.digitalSignatureHex)
  ) {
    reasons.push('payment request signature invalid');
  }
  return Object.freeze({ valid: reasons.length === 0, reasons: Object.freeze(reasons) });
}

export function verifyCommercialAgreementSignature(
  agreement: ProgrammableCommercialAgreement,
  credential: PcdSigningCredential,
): boolean {
  return pcdSimulationVerifyHmac(
    credential.secretUtf8,
    agreementSignatureMaterial(agreement),
    agreement.digitalSignatureHex,
  );
}

function acceptanceSignatureMaterial(record: AgreementAcceptanceRecord): string {
  return JSON.stringify({
    domain: PCD_SIGNATURE_DOMAIN,
    documentKind: 'AGREEMENT_ACCEPTANCE',
    acceptanceId: record.acceptanceId,
    signedTermsCommitmentId: record.signedTermsCommitmentId,
    authorizesPayment: false,
  });
}

export function acceptCommercialAgreement(input: {
  readonly agreement: ProgrammableCommercialAgreement;
  readonly acceptance: Omit<
    AgreementAcceptanceRecord,
    'acceptanceId' | 'authorizesPayment' | 'digitalSignatureHex' | 'signatureAlgorithm'
  >;
  readonly agreementIssuerCredential: PcdSigningCredential;
  readonly acceptanceCredential: PcdSigningCredential;
  readonly context: PcdAgreementAcceptanceContext;
}): PcdAgreementAcceptanceResult {
  const reasons: string[] = [];
  if (!verifyCommercialAgreementSignature(input.agreement, input.agreementIssuerCredential)) {
    reasons.push('agreement signature invalid');
  }
  if (input.acceptance.signedTermsCommitmentId !== input.agreement.signedTermsCommitmentId) {
    reasons.push('acceptance does not bind exact agreement version');
  }
  if (input.acceptance.agreementVersion !== input.agreement.agreementVersion) {
    reasons.push('agreement version mismatch');
  }
  if (!input.context.signerAuthorized) {
    reasons.push('signer not authorized');
  }
  if (!input.context.mandateActive) {
    reasons.push('mandate inactive');
  }
  if (
    input.context.representativeMandateRef !== input.acceptance.mandateRef ||
    input.context.representativeMandateVersion !== input.acceptance.mandateVersion
  ) {
    reasons.push('representative mandate mismatch');
  }
  if (!input.context.humanApprovalsPresent && input.agreement.requiredApprovalRefs.length > 0) {
    reasons.push('required human approvals missing');
  }
  if (!input.context.audienceAllowed) {
    reasons.push('audience restriction violated');
  }
  if (!input.context.agreementNotExpired) {
    reasons.push('agreement expired');
  }

  const acceptanceId = `acceptance:${input.agreement.agreementId}:${input.agreement.agreementVersion}`;
  const recordUnsigned: AgreementAcceptanceRecord = Object.freeze({
    ...input.acceptance,
    acceptanceId,
    authorizesPayment: false,
    signatureAlgorithm: input.agreement.signatureAlgorithm,
    digitalSignatureHex: '',
  });
  const acceptanceSig = pcdSimulationHmacHex(
    input.acceptanceCredential.secretUtf8,
    acceptanceSignatureMaterial(recordUnsigned),
  );
  const record: AgreementAcceptanceRecord = Object.freeze({
    ...recordUnsigned,
    digitalSignatureHex: acceptanceSig,
  });

  return Object.freeze({
    accepted: reasons.length === 0,
    authorizesPayment: false,
    reasons: Object.freeze(reasons),
    acceptanceRecord: reasons.length === 0 ? record : null,
  });
}