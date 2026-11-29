import { buildNexusEconomicMessageEnvelope } from './builder.ts';

export const EMP_FIXTURE_NOW = '2026-11-28T12:00:00.000Z';
export const EMP_FIXTURE_EXPIRES = '2026-12-28T12:00:00.000Z';
export const EMP_FIXTURE_NONCE = 'emp-nonce-fixture-0001';

export const FIXTURE_TEXT_MESSAGE = buildNexusEconomicMessageEnvelope({
  messageId: 'emp-msg-text-001',
  conversationId: 'conv-human-001',
  messageType: 'TEXT_MESSAGE',
  senderIdentityRef: 'identity:human-alice',
  recipientScopeRef: 'identity:human-bob',
  decryptedPayload: {
    payloadSchema: 'sunrey.sff3.emp.text-message.v1',
    bodyUtf8: 'Hello via NEXUS EMP',
    attachmentRefs: [],
  },
  ciphertextRef: 'cipher:sim:text-001',
  correlationId: 'corr-emp-a',
  createdAt: EMP_FIXTURE_NOW,
  expiresAt: EMP_FIXTURE_EXPIRES,
  nonce: `${EMP_FIXTURE_NONCE}-text`,
});

export const FIXTURE_INVOICE = buildNexusEconomicMessageEnvelope({
  messageId: 'emp-msg-invoice-001',
  conversationId: 'conv-enterprise-001',
  messageType: 'INVOICE',
  senderIdentityRef: 'identity:enterprise-acme',
  recipientScopeRef: 'identity:enterprise-buyer',
  decryptedPayload: {
    payloadSchema: 'sunrey.sff3.emp.payment-request.v1',
    requestingPartyRef: 'identity:enterprise-acme',
    amount: { kind: 'MONEY_MINOR_UNITS', currency: 'USD', minorUnits: '125000' },
    permittedDestinationRef: 'account:acme-receivables',
    invoiceRef: 'inv-2026-001',
    paymentPurpose: 'SaaS subscription Q4',
    supportingEvidenceRefs: ['evidence:contract-ref-12'],
    expiresAt: EMP_FIXTURE_EXPIRES,
  },
  ciphertextRef: 'cipher:sim:invoice-001',
  correlationId: 'corr-emp-b',
  createdAt: EMP_FIXTURE_NOW,
  expiresAt: EMP_FIXTURE_EXPIRES,
  nonce: `${EMP_FIXTURE_NONCE}-invoice`,
  signatureBindingDigest: 'sig-bind-invoice-sim',
});

export const FIXTURE_PAYMENT_REQUEST = buildNexusEconomicMessageEnvelope({
  messageId: 'emp-msg-payreq-001',
  conversationId: 'conv-merchant-001',
  messageType: 'PAYMENT_REQUEST',
  senderIdentityRef: 'identity:merchant-verified',
  recipientScopeRef: 'identity:customer-001',
  decryptedPayload: {
    payloadSchema: 'sunrey.sff3.emp.payment-request.v1',
    requestingPartyRef: 'identity:merchant-verified',
    amount: { kind: 'MONEY_MINOR_UNITS', currency: 'USD', minorUnits: '4999' },
    permittedDestinationRef: 'account:merchant-settlement',
    invoiceRef: null,
    paymentPurpose: 'POS purchase',
    supportingEvidenceRefs: [],
    expiresAt: EMP_FIXTURE_EXPIRES,
  },
  ciphertextRef: 'cipher:sim:payreq-001',
  correlationId: 'corr-emp-c',
  createdAt: EMP_FIXTURE_NOW,
  expiresAt: EMP_FIXTURE_EXPIRES,
  nonce: `${EMP_FIXTURE_NONCE}-payreq`,
  signatureBindingDigest: 'sig-bind-payreq-sim',
});

export const FIXTURE_AGENT_QUOTE_REQUEST = buildNexusEconomicMessageEnvelope({
  messageId: 'emp-msg-agent-quote-001',
  conversationId: 'conv-agent-compute-001',
  messageType: 'MACHINE_SERVICE_REQUEST',
  senderIdentityRef: 'identity:agent-runtime',
  recipientScopeRef: 'identity:compute-provider',
  controllingPrincipalRef: 'identity:human-principal',
  decryptedPayload: {
    payloadSchema: 'sunrey.sff3.emp.reserved.v1',
    reserved: true,
    note: 'AGENT_CAPABILITY_REQUEST tier reserved',
  },
  ciphertextRef: 'cipher:sim:agent-001',
  correlationId: 'corr-emp-d',
  createdAt: EMP_FIXTURE_NOW,
  expiresAt: EMP_FIXTURE_EXPIRES,
  nonce: `${EMP_FIXTURE_NONCE}-agent`,
});

export const FIXTURE_CAPACITY_OFFER = buildNexusEconomicMessageEnvelope({
  messageId: 'emp-msg-capacity-001',
  conversationId: 'conv-capacity-001',
  messageType: 'PRODUCTIVE_CAPACITY_OFFER',
  senderIdentityRef: 'identity:machine-operator',
  recipientScopeRef: 'identity:buyer-enterprise',
  decryptedPayload: {
    payloadSchema: 'sunrey.sff3.emp.productive-capacity.v1',
    productiveAssetId: 'productive:facility-hour:west-1',
    resourceClassification: 'COMPUTE_FACILITY',
    availableCapacity: '120',
    unitOfMeasurement: 'facility_hour',
    availabilityWindowStart: EMP_FIXTURE_NOW,
    availabilityWindowEnd: EMP_FIXTURE_EXPIRES,
    serviceConditions: 'simulation-only metering',
    price: { kind: 'MONEY_MINOR_UNITS', currency: 'USD', minorUnits: '8500' },
    deliveryEvidenceRequirementRefs: ['evidence:delivery-attestation-template'],
  },
  ciphertextRef: 'cipher:sim:capacity-001',
  correlationId: 'corr-emp-e',
  createdAt: EMP_FIXTURE_NOW,
  expiresAt: EMP_FIXTURE_EXPIRES,
  nonce: `${EMP_FIXTURE_NONCE}-capacity`,
});

export function buildContractOfferFixture(priorRef: string | null = null) {
  return buildNexusEconomicMessageEnvelope({
    messageId: priorRef ? 'emp-msg-counter-001' : 'emp-msg-offer-001',
    conversationId: 'conv-contract-001',
    messageType: priorRef ? 'CONTRACT_COUNTEROFFER' : 'CONTRACT_OFFER',
    senderIdentityRef: priorRef ? 'identity:enterprise-buyer' : 'identity:enterprise-seller',
    recipientScopeRef: priorRef ? 'identity:enterprise-seller' : 'identity:enterprise-buyer',
    previousMessageRef: priorRef,
    decryptedPayload: {
      payloadSchema: 'sunrey.sff3.emp.contract-negotiation.v1',
      threadId: 'thread-contract-001',
      priorOfferMessageRef: priorRef,
      acceptedTermsCommitment: null,
      offeredTermsCommitment: {
        termsCommitmentId: priorRef ? 'terms-commit-counter-v1' : 'terms-commit-offer-v1',
        summaryLabel: priorRef ? 'Revised SLA 99.5%' : 'Base SLA 99.0%',
      },
      expiresAt: EMP_FIXTURE_EXPIRES,
    },
    ciphertextRef: 'cipher:sim:contract-001',
    correlationId: 'corr-emp-f',
    createdAt: EMP_FIXTURE_NOW,
    expiresAt: EMP_FIXTURE_EXPIRES,
    nonce: `${EMP_FIXTURE_NONCE}-contract-${priorRef ? 'counter' : 'offer'}`,
    signatureBindingDigest: 'sig-bind-contract-sim',
  });
}

export const FIXTURE_DATA_PERMISSION = buildNexusEconomicMessageEnvelope({
  messageId: 'emp-msg-data-001',
  conversationId: 'conv-hin-001',
  messageType: 'DATA_PERMISSION_REQUEST',
  senderIdentityRef: 'identity:authorized-user',
  recipientScopeRef: 'identity:hin-subject',
  decryptedPayload: {
    payloadSchema: 'sunrey.sff3.emp.data-permission.v1',
    hinSubjectRef: 'hin:subject-001',
    purposeCode: 'CUSTOMER_ONBOARDING',
    requestedDatasetRefs: ['dataset:sim-income-band'],
    vaultPolicyRef: 'pdv-policy:purpose-limited',
    computeToData: true,
  },
  ciphertextRef: 'cipher:sim:data-001',
  correlationId: 'corr-emp-g',
  createdAt: EMP_FIXTURE_NOW,
  expiresAt: EMP_FIXTURE_EXPIRES,
  nonce: `${EMP_FIXTURE_NONCE}-data`,
});

export const FIXTURE_SETTLEMENT_CERTIFICATE = buildNexusEconomicMessageEnvelope({
  messageId: 'emp-msg-asc-001',
  conversationId: 'conv-settlement-001',
  messageType: 'SETTLEMENT_CERTIFICATE',
  senderIdentityRef: 'identity:atlas-institution',
  recipientScopeRef: 'identity:customer-001',
  decryptedPayload: {
    payloadSchema: 'sunrey.sff3.emp.settlement-certificate.v1',
    atlasCertificateRef: 'asc:sim-cert-001',
    certificateDigest: 'digest:asc-sim-001',
    capsuleCommitmentId: 'capsule:sim-001',
    verificationInterfaceRef: 'atlas:verify-settlement-certificate:sim',
  },
  ciphertextRef: 'cipher:sim:asc-001',
  correlationId: 'corr-emp-h',
  createdAt: EMP_FIXTURE_NOW,
  expiresAt: EMP_FIXTURE_EXPIRES,
  nonce: `${EMP_FIXTURE_NONCE}-asc`,
  signatureBindingDigest: 'sig-bind-asc-sim',
  atlasSettlementCertificateRef: 'asc:sim-cert-001',
  settlementCapsuleRef: 'capsule:sim-001',
});