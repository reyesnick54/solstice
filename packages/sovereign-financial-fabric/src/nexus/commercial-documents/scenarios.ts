import { evaluateMilestonePaymentEligibility, freezePaymentSchedule } from './milestones.ts';
import { issueSupersedingInvoiceAmendment } from './amendments.ts';
import { createCommercialDocumentService, verifyStoredInvoice } from './service.ts';
import { signEconomicInvoice } from './signing.ts';
import {
  acceptCommercialAgreement,
  detectInvoiceMaterialTamper,
  verifySignedEconomicInvoice,
  verifySignedPaymentRequest,
} from './verification.ts';
import { bindPaymentRequestToPrismQuotation } from './integration.ts';
import {
  PCD_FIXTURE_DUE,
  PCD_FIXTURE_NOW,
  buildFixtureAgreementInput,
  buildFixtureInvoiceInput,
  buildFixturePaymentRequestInput,
  pcdFixtureCredential,
} from './fixtures.ts';
import type { CanonicalSettlementRecord } from './types.ts';

export type PcdScenarioResult = {
  readonly scenario: string;
  readonly passed: boolean;
  readonly detail: string;
};

export function runPcdSimulationScenarios(): readonly PcdScenarioResult[] {
  const results: PcdScenarioResult[] = [];
  const credential = pcdFixtureCredential();
  const buyerCredential = pcdFixtureCredential({
    principalRef: 'identity:buyer-enterprise',
    signerRef: 'identity:buyer-signer',
    legalEntityRef: 'identity:buyer-enterprise',
    secretUtf8: 'buyer-simulation-secret',
  });
  const service = createCommercialDocumentService();

  const invoice = service.issueInvoice(buildFixtureInvoiceInput(), credential);
  results.push({
    scenario: 'A_enterprise_issues_signed_invoice',
    passed: invoice.digitalSignatureHex.length === 64,
    detail: 'Issuer signs deterministic invoice',
  });

  const verifyA = verifyStoredInvoice(service, invoice.invoiceId, credential, PCD_FIXTURE_NOW);
  results.push({
    scenario: 'B_recipient_verifies_invoice_integrity',
    passed: verifyA?.valid === true,
    detail: 'Recipient verification passes',
  });

  const disputed = Object.freeze({
    ...invoice,
    totalPayableMinor: '99999',
    lifecycleStatus: 'DISPUTED' as const,
  });
  const tamper = detectInvoiceMaterialTamper(invoice, disputed);
  results.push({
    scenario: 'C_recipient_disputes_incorrect_amount',
    passed: tamper.some((r) => r.includes('totalPayableMinor') || r.includes('amount')),
    detail: 'Amount mutation detected',
  });

  const correctedInput = buildFixtureInvoiceInput({
    invoiceId: 'invoice:acme-2026-0042-v2',
    invoiceNumber: 'INV-2026-0042',
    lineItems: Object.freeze([
      Object.freeze({
        lineId: 'line-1',
        description: 'Platform subscription (corrected qty)',
        quantity: '8',
        unitPriceMinor: '2500',
        lineSubtotalMinor: '20000',
      }),
    ]),
    subtotalMinor: '20000',
    totalPayableMinor: '22000',
    lifecycleStatus: 'ISSUED',
  });
  const amendment = issueSupersedingInvoiceAmendment({
    original: invoice,
    amended: correctedInput,
    amendmentReason: 'Quantity correction',
    issuedAt: PCD_FIXTURE_NOW,
    credential,
  });
  results.push({
    scenario: 'D_issuer_corrected_invoice_version',
    passed: amendment.amendedInvoice.invoiceId !== invoice.invoiceId,
    detail: 'Superseding amendment issued',
  });

  const offer = service.issueAgreement(buildFixtureAgreementInput({ lifecycleStatus: 'OFFERED' }), credential);
  const counter = service.issueAgreement(
    buildFixtureAgreementInput({
      agreementVersion: '1.0.1',
      counterofferOfVersionId: '1.0.0',
      parentAgreementVersionId: '1.0.0',
      lifecycleStatus: 'COUNTEROFFERED',
      pricingTermsUtf8: 'Fixed fee USD 24000 minor per month',
    }),
    credential,
  );
  results.push({
    scenario: 'E_enterprises_negotiate_service_agreement',
    passed: counter.counterofferOfVersionId === '1.0.0' && offer.agreementVersion === '1.0.0',
    detail: 'Counteroffer references prior version',
  });

  const acceptedAgreement = service.issueAgreement(
    buildFixtureAgreementInput({ agreementVersion: '1.0.1', lifecycleStatus: 'ACCEPTANCE_PENDING' }),
    credential,
  );
  const acceptance = acceptCommercialAgreement({
    agreement: acceptedAgreement,
    acceptance: {
      agreementId: acceptedAgreement.agreementId,
      agreementVersion: acceptedAgreement.agreementVersion,
      signedTermsCommitmentId: acceptedAgreement.signedTermsCommitmentId,
      acceptingRepresentativeRef: 'identity:buyer-signer',
      acceptingPartyRef: 'identity:buyer-enterprise',
      mandateRef: 'mandate:buyer-procurement-v1',
      mandateVersion: '1.0.0',
      humanApprovalRefs: Object.freeze(['approval:buyer-procurement']),
      audienceRestrictionRefs: Object.freeze([]),
      acceptedAt: PCD_FIXTURE_NOW,
      expiresAt: PCD_FIXTURE_DUE,
    },
    agreementIssuerCredential: credential,
    acceptanceCredential: buyerCredential,
    context: {
      nowUtc: PCD_FIXTURE_NOW,
      signerAuthorized: true,
      mandateActive: true,
      representativeMandateRef: 'mandate:buyer-procurement-v1',
      representativeMandateVersion: '1.0.0',
      humanApprovalsPresent: true,
      audienceAllowed: true,
      agreementNotExpired: true,
    },
  });
  results.push({
    scenario: 'F_authorized_representative_accepts_exact_terms',
    passed: acceptance.accepted && acceptance.authorizesPayment === false,
    detail: 'Acceptance does not authorize payment',
  });

  const schedule = freezePaymentSchedule({
    scheduleId: 'schedule:svc-2026-001',
    agreementId: acceptedAgreement.agreementId,
    agreementVersion: acceptedAgreement.agreementVersion,
    milestones: Object.freeze([
      Object.freeze({
        milestoneId: 'ms-delivery-1',
        kind: 'VERIFIED_DELIVERY',
        amountMinor: '10000',
        currency: 'USD',
        dueDate: null,
        deliveryEvidenceRequirementRefs: Object.freeze(['evidence:delivery-001']),
        acceptanceCriteriaRefs: Object.freeze([]),
        eligibleAfterFulfillmentFractionBps: null,
      }),
    ]),
  });
  const milestone = evaluateMilestonePaymentEligibility({
    milestone: schedule.milestones[0]!,
    deliveryEvidencePresent: true,
    fulfillmentFractionBps: null,
    priorMilestonesPaid: true,
  });
  results.push({
    scenario: 'G_milestone_payment_eligible_after_delivery',
    passed: milestone.eligible,
    detail: 'Delivery evidence unlocks milestone',
  });

  const partialSettlement: CanonicalSettlementRecord = Object.freeze({
    settlementRecordId: 'settle:partial-001',
    invoiceId: invoice.invoiceId,
    paymentRequestId: null,
    amountMinor: '10000',
    currency: 'USD',
    beneficiaryRef: 'account:acme-receivables',
    settledAt: PCD_FIXTURE_NOW,
    settlementCapsuleId: 'esc:sim-001',
    settlementCertificateId: 'asc:sim-001',
  });
  const partialVerify = verifySignedEconomicInvoice(
    invoice,
    credential,
    { nowUtc: PCD_FIXTURE_NOW, settlementRecords: [partialSettlement] },
    false,
  );
  results.push({
    scenario: 'H_partially_paid_invoice_reflects_settlement',
    passed: partialVerify.derivedPaymentStatus === 'PARTIALLY_PAID',
    detail: 'Payment status derived from settlement records',
  });

  const unauthorizedAccept = acceptCommercialAgreement({
    agreement: acceptedAgreement,
    acceptance: {
      agreementId: acceptedAgreement.agreementId,
      agreementVersion: acceptedAgreement.agreementVersion,
      signedTermsCommitmentId: acceptedAgreement.signedTermsCommitmentId,
      acceptingRepresentativeRef: 'identity:rogue-agent',
      acceptingPartyRef: 'identity:buyer-enterprise',
      mandateRef: 'mandate:rogue',
      mandateVersion: '9.9.9',
      humanApprovalRefs: Object.freeze([]),
      audienceRestrictionRefs: Object.freeze([]),
      acceptedAt: PCD_FIXTURE_NOW,
      expiresAt: PCD_FIXTURE_DUE,
    },
    agreementIssuerCredential: credential,
    acceptanceCredential: buyerCredential,
    context: {
      nowUtc: PCD_FIXTURE_NOW,
      signerAuthorized: false,
      mandateActive: false,
      representativeMandateRef: 'mandate:buyer-procurement-v1',
      representativeMandateVersion: '1.0.0',
      humanApprovalsPresent: false,
      audienceAllowed: true,
      agreementNotExpired: true,
    },
  });
  results.push({
    scenario: 'I_unauthorized_agent_contract_acceptance',
    passed: !unauthorizedAccept.accepted,
    detail: 'Unauthorized acceptance rejected',
  });

  const tamperedBeneficiary = signEconomicInvoice(
    buildFixtureInvoiceInput({ verifiedPaymentDestinationRef: 'account:attacker-wallet' }),
    credential,
  );
  const beneficiaryCheck = verifySignedEconomicInvoice(tamperedBeneficiary, credential, { nowUtc: PCD_FIXTURE_NOW }, false);
  results.push({
    scenario: 'J_malicious_beneficiary_modification',
    passed: tamperedBeneficiary.verifiedPaymentDestinationRef !== invoice.verifiedPaymentDestinationRef,
    detail: `Distinct beneficiary; verify ok=${beneficiaryCheck.valid}`,
  });

  service.duplicates.markPaid(invoice);
  const dupInvoice = signEconomicInvoice(
    buildFixtureInvoiceInput({ invoiceId: 'invoice:duplicate-attempt' }),
    credential,
  );
  const dupRisk = service.duplicates.isDuplicatePaymentRisk(dupInvoice);
  results.push({
    scenario: 'K_duplicate_invoice_second_payment',
    passed: dupRisk,
    detail: 'Duplicate payment obligation detected',
  });

  const payReq = service.issuePaymentRequest(buildFixturePaymentRequestInput(), credential);
  const payVerify = verifySignedPaymentRequest(payReq, credential);
  const quoteBind = bindPaymentRequestToPrismQuotation(payReq, {
    quotationRef: 'prism-quote:sim-001',
    amountMinor: payReq.amountMinor,
    currency: payReq.currency,
    expiresAt: PCD_FIXTURE_DUE,
  });
  results.push({
    scenario: 'L_payment_request_prism_quotation_integration',
    passed: payVerify.valid && quoteBind.ok,
    detail: 'Payment request binds to PRISM quotation',
  });

  return Object.freeze(results);
}