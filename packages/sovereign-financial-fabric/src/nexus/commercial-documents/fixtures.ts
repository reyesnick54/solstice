import { computeLineSubtotalMinor } from './invoice-arithmetic.ts';
import { pcdFixtureCredential } from './fixtures-credential.ts';
import type { BuildAgreementInput, BuildInvoiceInput, BuildPaymentRequestInput } from './signing.ts';

export const PCD_FIXTURE_NOW = '2026-11-29T10:00:00.000Z';
export const PCD_FIXTURE_DUE = '2026-12-29T10:00:00.000Z';
export const PCD_FIXTURE_EXPIRES = '2026-12-31T10:00:00.000Z';
export const PCD_FIXTURE_HIDING_SALT = 'pcd-fixture-salt-v1';

export { pcdFixtureCredential };

const LINE_QTY = '10';
const LINE_UNIT = '2500';

export function buildFixtureInvoiceInput(overrides: Partial<BuildInvoiceInput> = {}): BuildInvoiceInput {
  const currency = 'USD';
  const lineSubtotal = computeLineSubtotalMinor(currency, LINE_QTY, LINE_UNIT);
  return {
    invoiceId: 'invoice:acme-2026-0042',
    issuerLegalEntityRef: 'legal-entity:acme-corp',
    customerIdentityRef: 'identity:buyer-enterprise',
    contractReference: 'contract:msa-2026-001',
    invoiceNumber: 'INV-2026-0042',
    issueDate: PCD_FIXTURE_NOW,
    dueDate: PCD_FIXTURE_DUE,
    currency,
    lineItems: Object.freeze([
      Object.freeze({
        lineId: 'line-1',
        description: 'Platform subscription',
        quantity: LINE_QTY,
        unitPriceMinor: LINE_UNIT,
        lineSubtotalMinor: lineSubtotal,
      }),
    ]),
    subtotalMinor: lineSubtotal,
    taxes: Object.freeze([
      Object.freeze({ taxCode: 'US-SALES', description: 'Sales tax', amountMinor: '2000' }),
    ]),
    discounts: Object.freeze([]),
    totalPayableMinor: (BigInt(lineSubtotal) + 2000n).toString(),
    verifiedPaymentDestinationRef: 'account:acme-receivables',
    paymentTerms: 'NET30',
    deliveryEvidenceRequirementRefs: Object.freeze(['evidence:delivery-template']),
    supportingDocumentationRefs: Object.freeze(['evidence:contract-msa']),
    attachmentCommitments: Object.freeze([]),
    lifecycleStatus: 'ISSUED',
    supersededByInvoiceId: null,
    economicMessageRef: 'emp-msg-invoice-pcd-001',
    accountingMetadataRef: 'acct-meta:sim-us-gaap',
    taxMetadataRef: 'tax-meta:sim-sales',
    ...overrides,
  };
}

export function buildFixtureAgreementInput(overrides: Partial<BuildAgreementInput> = {}): BuildAgreementInput {
  return {
    agreementId: 'agreement:svc-2026-001',
    agreementVersion: '1.0.0',
    parentAgreementVersionId: null,
    counterofferOfVersionId: null,
    participatingParties: Object.freeze([
      Object.freeze({ partyRef: 'legal-entity:acme-corp', role: 'SELLER' }),
      Object.freeze({ partyRef: 'identity:buyer-enterprise', role: 'BUYER' }),
    ]),
    authorizedRepresentatives: Object.freeze([
      Object.freeze({
        representativeRef: 'identity:acme-signer',
        partyRef: 'legal-entity:acme-corp',
        mandateRef: 'mandate:acme-commercial-v1',
        mandateVersion: '1.0.0',
      }),
    ]),
    commercialSubject: 'Managed integration services',
    deliverables: Object.freeze(['Monthly platform integration', 'SLA reporting']),
    pricingTermsUtf8: 'Fixed fee USD 25000 minor per month',
    paymentScheduleRef: 'schedule:svc-2026-001',
    performanceConditions: Object.freeze(['Monthly delivery attestation']),
    deliveryVerificationRequirementRefs: Object.freeze(['evidence:delivery-template']),
    acceptanceCriteria: Object.freeze(['Buyer sign-off within 5 business days']),
    cancellationTerms: '30-day written notice',
    disputeProcess: 'Escalation to commercial counsel',
    applicableJurisdiction: 'US-DE-SIMULATION',
    requiredApprovalRefs: Object.freeze(['approval:buyer-procurement']),
    effectiveDate: PCD_FIXTURE_NOW,
    expirationDate: PCD_FIXTURE_EXPIRES,
    lifecycleStatus: 'OFFERED',
    attachmentCommitments: Object.freeze([]),
    ...overrides,
  };
}

export function buildFixturePaymentRequestInput(overrides: Partial<BuildPaymentRequestInput> = {}): BuildPaymentRequestInput {
  return {
    requestId: 'payreq:2026-0042',
    requestingParticipantRef: 'legal-entity:acme-corp',
    intendedPayerRef: 'identity:buyer-enterprise',
    invoiceRef: 'invoice:acme-2026-0042',
    agreementRef: 'agreement:svc-2026-001',
    amountMinor: '27000',
    currency: 'USD',
    verifiedBeneficiaryRef: 'account:acme-receivables',
    paymentPurpose: 'Invoice INV-2026-0042',
    permittedSettlementOptionRefs: Object.freeze(['prism-quote:sim-001', 'ledger:internal-transfer']),
    expiration: PCD_FIXTURE_EXPIRES,
    proofOfEconomicIntentRef: null,
    quotationRef: 'prism-quote:sim-001',
    ...overrides,
  };
}