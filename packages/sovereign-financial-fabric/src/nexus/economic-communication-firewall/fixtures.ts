import { buildNexusEconomicMessageEnvelope } from '../economic-message-protocol/builder.ts';
import {
  EMP_FIXTURE_EXPIRES,
  EMP_FIXTURE_NOW,
  FIXTURE_INVOICE,
} from '../economic-message-protocol/fixtures.ts';
import { asSff3CorrelationId } from '../../correlation/index.ts';
import { signRelayEnvelope } from '../relay-fabric/envelope.ts';
import type { EcfAuthorizedContractRef, EcfCommunicationRestrictions, EcfEvaluationInput, EcfIdentityContext } from './types.ts';

export const ECF_FIXTURE_NOW = EMP_FIXTURE_NOW;
export const ECF_FIXTURE_EXPIRES = EMP_FIXTURE_EXPIRES;
export const ECF_FIXTURE_POLICY = 'policy:nexus-ecf-simulation-v1';
export const ECF_RELAY_SECRET = 'relay-participant-secret-sim';

export const ECF_AUTHORIZED_CONTRACT: EcfAuthorizedContractRef = Object.freeze({
  contractRef: 'contract:acme-saas-2026',
  counterpartyRef: 'identity:enterprise-acme',
  beneficiaryRef: 'account:acme-receivables',
  amountMinor: '125000',
  currency: 'USD',
  invoiceRefs: new Set(['inv-2026-001']),
  mandateRef: 'mandate:buyer-treasury',
  expiresAt: ECF_FIXTURE_EXPIRES,
});

export function baselineIdentity(overrides: Partial<EcfIdentityContext> = {}): EcfIdentityContext {
  return Object.freeze({
    senderCredentialVerified: true,
    senderCredentialRevoked: false,
    senderDeviceEnrolled: true,
    recipientBindingValid: true,
    institutionalClassification: null,
    ...overrides,
  });
}

export function baselineRestrictions(
  overrides: Partial<EcfCommunicationRestrictions> = {},
): EcfCommunicationRestrictions {
  return Object.freeze({
    blockedParticipants: new Set<string>(),
    restrictedCounterparties: new Set<string>(),
    institutionOnly: false,
    approvedMerchants: null,
    agentCapabilityRestricted: false,
    machineCommunicationRestricted: false,
    policyRef: ECF_FIXTURE_POLICY,
    ...overrides,
  }) as EcfCommunicationRestrictions;
}

export function baselineEvaluationInput(
  overrides: Partial<EcfEvaluationInput> = {},
): EcfEvaluationInput {
  return Object.freeze({
    nowUtc: ECF_FIXTURE_NOW,
    policyRef: ECF_FIXTURE_POLICY,
    relayEnvelope: null,
    relayParticipantSecret: null,
    relayOperatorQualified: true,
    economicEnvelope: FIXTURE_INVOICE,
    decryptedPayload: {
      payloadSchema: 'sunrey.sff3.emp.payment-request.v1',
      requestingPartyRef: 'identity:enterprise-acme',
      amount: { kind: 'MONEY_MINOR_UNITS', currency: 'USD', minorUnits: '125000' },
      permittedDestinationRef: 'account:acme-receivables',
      invoiceRef: 'inv-2026-001',
      paymentPurpose: 'SaaS subscription Q4',
      supportingEvidenceRefs: ['evidence:contract-ref-12'],
      expiresAt: ECF_FIXTURE_EXPIRES,
    },
    identity: baselineIdentity(),
    restrictions: baselineRestrictions(),
    consumedNonces: new Set(),
    seenInvoiceRefs: new Set(),
    authorizedContracts: [ECF_AUTHORIZED_CONTRACT],
    mandateRef: 'mandate:buyer-treasury',
    mandateActive: true,
    naturalLanguageForHelios: null,
    agentMandateRef: null,
    agentMandateOwnerRef: null,
    attachmentSha256: null,
    attachmentAllowed: true,
    settlementClaimed: false,
    settlementEvidenceRef: null,
    historyDisclosureRequested: false,
    historyDisclosureAuthorized: false,
    communicationPermissionGranted: true,
    ...overrides,
  }) as EcfEvaluationInput;
}

export function fixtureRelayEnvelope(nonce: string, ciphertextRef = 'cipher:opaque:001') {
  return signRelayEnvelope(
    {
      envelopeId: `relay-env-${nonce}`,
      correlationId: asSff3CorrelationId('corr-relay-a'),
      protocolVersion: 'nexus-relay/1.0.0',
      senderServiceRef: 'svc:alice',
      recipientServiceRef: 'svc:bob',
      ciphertextRef,
      contentType: 'ECONOMIC_MESSAGE',
      createdAt: ECF_FIXTURE_NOW,
      expiresAt: ECF_FIXTURE_EXPIRES,
      nonce,
    },
    ECF_RELAY_SECRET,
  );
}

export function fixtureBankImpersonationInvoice() {
  return buildNexusEconomicMessageEnvelope({
    messageId: 'emp-fraud-bank-001',
    conversationId: 'conv-fraud',
    messageType: 'PAYMENT_REQUEST',
    senderIdentityRef: 'identity:fake-national-bank',
    recipientScopeRef: 'identity:customer-victim',
    decryptedPayload: {
      payloadSchema: 'sunrey.sff3.emp.payment-request.v1',
      requestingPartyRef: 'identity:institution-trusted-bank',
      amount: { kind: 'MONEY_MINOR_UNITS', currency: 'USD', minorUnits: '500000' },
      permittedDestinationRef: 'account:attacker-mule',
      invoiceRef: null,
      paymentPurpose: 'urgent wire now — verify account immediately',
      supportingEvidenceRefs: [],
      expiresAt: ECF_FIXTURE_EXPIRES,
    },
    ciphertextRef: 'cipher:fraud',
    correlationId: 'corr-fraud-a',
    createdAt: ECF_FIXTURE_NOW,
    expiresAt: ECF_FIXTURE_EXPIRES,
    nonce: 'ecf-nonce-fraud-bank',
    signatureBindingDigest: 'sig-fraud',
  });
}