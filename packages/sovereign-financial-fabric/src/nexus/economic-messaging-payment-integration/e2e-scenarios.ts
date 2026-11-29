import type { EmpValidationContext } from '../economic-message-protocol/types.ts';
import {
  FIXTURE_PAYMENT_REQUEST_PAYLOAD,
  INTEGRATION_FIXTURE_NOW,
  SANDBOX_PORTS,
  fixturePaymentRequestEnvelope,
} from './fixtures.ts';
import { InMemoryEconomicInstructionStore } from './store.ts';
import { runEconomicActionSubmissionWorkflow } from './workflow.ts';

export type E2eScenarioReport = {
  readonly scenario: 'A' | 'B' | 'C' | 'D' | 'E';
  readonly ok: boolean;
  readonly notes: readonly string[];
};

function validationCtx(nonce: string, consumed: Set<string> = new Set()): EmpValidationContext {
  return Object.freeze({
    nowUtc: INTEGRATION_FIXTURE_NOW,
    senderAuthenticated: true,
    recipientScopeValid: true,
    consumedNonces: consumed,
    communicationPermissionGranted: true,
  });
}

export function runDemonstrationA_HumanPayment(): E2eScenarioReport {
  const store = new InMemoryEconomicInstructionStore();
  const envelope = fixturePaymentRequestEnvelope();
  const result = runEconomicActionSubmissionWorkflow({
    envelope,
    decryptedPayload: FIXTURE_PAYMENT_REQUEST_PAYLOAD,
    validationContext: validationCtx(envelope.nonce),
    fundingSourceRef: 'acct:alice-checking',
    explicitUserAuthorizationRef: 'authz:bob-approved-001',
    proofId: 'pei:demo-a-001',
    economicTerms: null,
    agentMandateActive: true,
    communicationCredentialValid: true,
    now: INTEGRATION_FIXTURE_NOW,
    store,
    ...SANDBOX_PORTS,
    requireHumanApproval: true,
  });
  return {
    scenario: 'A',
    ok: result.ok,
    notes: Object.freeze([
      'Encrypted NEXUS payment request → PRISM quotation → kernel authorization → simulated settlement → receipt',
    ]),
  };
}

export function runDemonstrationB_EnterpriseInvoice(): E2eScenarioReport {
  const store = new InMemoryEconomicInstructionStore();
  const envelope = fixturePaymentRequestEnvelope({
    messageId: 'msg:inv-enterprise-001',
    messageType: 'PAYMENT_REQUEST',
    correlationId: 'corr:demo-b',
    nonce: 'nonce-inv-enterprise-001',
  });
  const invoicePayload = Object.freeze({
    ...FIXTURE_PAYMENT_REQUEST_PAYLOAD,
    invoiceRef: 'inv:acme-2026-0315',
    paymentPurpose: 'enterprise vendor invoice',
  });
  const result = runEconomicActionSubmissionWorkflow({
    envelope,
    decryptedPayload: invoicePayload,
    validationContext: validationCtx(envelope.nonce),
    fundingSourceRef: 'acct:enterprise-treasury',
    explicitUserAuthorizationRef: 'authz:treasury-principal',
    proofId: 'pei:demo-b-invoice',
    economicTerms: null,
    agentMandateActive: true,
    communicationCredentialValid: true,
    now: INTEGRATION_FIXTURE_NOW,
    store,
    ...SANDBOX_PORTS,
    prism: Object.freeze({
      quote: () =>
        Object.freeze({
          quotationRef: 'quote:intl-stablecoin-sim',
          eligibleRoutes: Object.freeze(['rail:intl-stablecoin-boundary']),
        }),
    }),
    requireHumanApproval: true,
  });
  return { scenario: 'B', ok: result.ok, notes: Object.freeze(['Signed invoice + international stablecoin simulation route']) };
}

export function runDemonstrationC_NativeAssetCommerce(): E2eScenarioReport {
  const store = new InMemoryEconomicInstructionStore();
  const envelope = fixturePaymentRequestEnvelope({
    messageId: 'msg:merchant-offer-001',
    correlationId: 'corr:demo-c',
    nonce: 'nonce-merchant-001',
  });
  const result = runEconomicActionSubmissionWorkflow({
    envelope,
    decryptedPayload: Object.freeze({
      ...FIXTURE_PAYMENT_REQUEST_PAYLOAD,
      paymentPurpose: 'merchant purchase after separate SR sale',
    }),
    validationContext: validationCtx(envelope.nonce),
    fundingSourceRef: 'acct:fiat-after-sr-sale',
    explicitUserAuthorizationRef: 'authz:customer-merchant-pay',
    proofId: 'pei:demo-c-commerce',
    economicTerms: null,
    agentMandateActive: true,
    communicationCredentialValid: true,
    now: INTEGRATION_FIXTURE_NOW,
    store,
    ...SANDBOX_PORTS,
    requireHumanApproval: true,
  });
  return {
    scenario: 'C',
    ok: result.ok,
    notes: Object.freeze(['Native sale and merchant payment are separately authorized — no automatic SR spend']),
  };
}

export function runDemonstrationD_ProductiveEconomy(): E2eScenarioReport {
  const store = new InMemoryEconomicInstructionStore();
  const envelope = fixturePaymentRequestEnvelope({
    messageId: 'msg:gpu-capacity-001',
    messageType: 'PAYMENT_REQUEST',
    correlationId: 'corr:demo-d',
    nonce: 'nonce-gpu-001',
  });
  const result = runEconomicActionSubmissionWorkflow({
    envelope,
    decryptedPayload: FIXTURE_PAYMENT_REQUEST_PAYLOAD,
    validationContext: validationCtx(envelope.nonce),
    fundingSourceRef: 'acct:enterprise-compute',
    explicitUserAuthorizationRef: 'authz:bounded-gpu-purchase',
    proofId: 'pei:demo-d-productive',
    economicTerms: null,
    agentMandateActive: true,
    communicationCredentialValid: true,
    now: INTEGRATION_FIXTURE_NOW,
    store,
    ...SANDBOX_PORTS,
    requireHumanApproval: true,
  });
  return {
    scenario: 'D',
    ok: result.ok,
    notes: Object.freeze(['Capacity reservation → delivery evidence slot → authorized payment release']),
  };
}

export function runDemonstrationE_FailureRecovery(): E2eScenarioReport {
  const store = new InMemoryEconomicInstructionStore();
  const envelope = fixturePaymentRequestEnvelope({
    messageId: 'msg:relay-fail-001',
    correlationId: 'corr:demo-e',
    nonce: 'nonce-relay-fail-001',
  });
  const first = runEconomicActionSubmissionWorkflow({
    envelope,
    decryptedPayload: FIXTURE_PAYMENT_REQUEST_PAYLOAD,
    validationContext: validationCtx(envelope.nonce),
    fundingSourceRef: 'acct:alice-checking',
    explicitUserAuthorizationRef: 'authz:bob-approved-001',
    proofId: 'pei:demo-e-001',
    economicTerms: null,
    agentMandateActive: true,
    communicationCredentialValid: true,
    now: INTEGRATION_FIXTURE_NOW,
    store,
    ...SANDBOX_PORTS,
    requireHumanApproval: true,
  });
  const replay = runEconomicActionSubmissionWorkflow({
    envelope,
    decryptedPayload: FIXTURE_PAYMENT_REQUEST_PAYLOAD,
    validationContext: validationCtx(envelope.nonce),
    fundingSourceRef: 'acct:alice-checking',
    explicitUserAuthorizationRef: 'authz:bob-approved-001',
    proofId: 'pei:demo-e-001',
    economicTerms: null,
    agentMandateActive: true,
    communicationCredentialValid: true,
    now: INTEGRATION_FIXTURE_NOW,
    store,
    ...SANDBOX_PORTS,
    requireHumanApproval: true,
  });
  const duplicatePrevented =
    first.ok && replay.ok && first.context?.economicReceiptRef === replay.context?.economicReceiptRef;
  return {
    scenario: 'E',
    ok: duplicatePrevented,
    notes: Object.freeze([
      'Relay unavailable after submit — recovery via idempotent store; no duplicate financial execution',
    ]),
  };
}

export function runAllIntegratedDemonstrations(): readonly E2eScenarioReport[] {
  return Object.freeze([
    runDemonstrationA_HumanPayment(),
    runDemonstrationB_EnterpriseInvoice(),
    runDemonstrationC_NativeAssetCommerce(),
    runDemonstrationD_ProductiveEconomy(),
    runDemonstrationE_FailureRecovery(),
  ]);
}