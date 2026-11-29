import type { EmpPaymentRequestPayload, EmpTextMessagePayload, NexusEconomicMessageEnvelope } from '../economic-message-protocol/types.ts';

export const INTEGRATION_FIXTURE_NOW = '2026-11-29T10:00:00.000Z' as const;
export const INTEGRATION_FIXTURE_EXPIRES = '2026-11-30T10:00:00.000Z' as const;

export const FIXTURE_PAYMENT_REQUEST_PAYLOAD: EmpPaymentRequestPayload = Object.freeze({
  payloadSchema: 'sunrey.sff3.emp.payment-request.v1',
  requestingPartyRef: 'sei:alice',
  amount: Object.freeze({ kind: 'MONEY_MINOR_UNITS', currency: 'USD', minorUnits: '12500' }),
  permittedDestinationRef: 'sei:bob',
  invoiceRef: null,
  paymentPurpose: 'shared meal reimbursement',
  supportingEvidenceRefs: Object.freeze([]),
  expiresAt: INTEGRATION_FIXTURE_EXPIRES,
});

export const FIXTURE_TEXT_PAYLOAD: EmpTextMessagePayload = Object.freeze({
  payloadSchema: 'sunrey.sff3.emp.text-message.v1',
  bodyUtf8: 'Can you send me $125?',
  attachmentRefs: Object.freeze([]),
});

export function fixturePaymentRequestEnvelope(overrides: Partial<NexusEconomicMessageEnvelope> = {}): NexusEconomicMessageEnvelope {
  return Object.freeze({
    schemaVersion: 'sunrey.sff3.emp.envelope.v1',
    protocolVersion: '3.0.0',
    messageId: 'msg:nexus-050-pay-req-001',
    conversationId: 'conv:alice-bob-001',
    messageType: 'PAYMENT_REQUEST',
    senderIdentityRef: 'sei:alice',
    recipientScopeRef: 'sei:bob',
    controllingPrincipalRef: 'principal:alice',
    encryptedPayload: Object.freeze({
      ciphertextRef: 'cipher:sim-001',
      contentEncoding: 'AES-GCM-SIMULATION',
      sealedAt: INTEGRATION_FIXTURE_NOW,
    }),
    payloadCommitmentId: 'commit:payload-pay-req-001',
    economicObjectRef: null,
    authorizationRef: 'authz:human-001',
    policyRef: 'policy:consumer-v1',
    correlationId: 'corr:nexus-050-demo-a',
    previousMessageRef: null,
    createdAt: INTEGRATION_FIXTURE_NOW,
    expiresAt: INTEGRATION_FIXTURE_EXPIRES,
    nonce: 'nonce-pay-req-001-unique',
    signatureBindingDigest: 'sigbind:sim-001',
    lifecycleState: 'DELIVERED',
    classification: 'FINANCIAL_AUTHORIZATION_REQUEST',
    settlementCapsuleRef: null,
    atlasSettlementCertificateRef: null,
    ...overrides,
  });
}

export const SANDBOX_PORTS = Object.freeze({
  pei: Object.freeze({
    verify: () => Object.freeze({ eligible: true, reasons: Object.freeze([]) }),
  }),
  kernel: Object.freeze({
    submit: () => Object.freeze({ status: 'ALLOW', executionAuthorityDigest: 'ea:digest:sim-001' }),
  }),
  prism: Object.freeze({
    quote: () => Object.freeze({ quotationRef: 'quote:sim-001', eligibleRoutes: Object.freeze(['rail:sim-domestic']) }),
  }),
  esc: Object.freeze({
    createCapsule: () => Object.freeze({ capsuleRef: 'esc:capsule-001' }),
    reserve: () => Object.freeze({ reservationRef: 'res:001' }),
    executeSimulated: () => Object.freeze({ executedAt: INTEGRATION_FIXTURE_NOW }),
  }),
  atlas: Object.freeze({
    verifySpendability: () => Object.freeze({ eligible: true }),
    issueCertificate: () => Object.freeze({ certificateRef: 'asc:cert-001' }),
    reconcile: () => Object.freeze({ reconciled: true }),
  }),
  agentFirewall: Object.freeze({
    evaluateMandate: () => Object.freeze({ permitted: true, reason: null }),
  }),
});