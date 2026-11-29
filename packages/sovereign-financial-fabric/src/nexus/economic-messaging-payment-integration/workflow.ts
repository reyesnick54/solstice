import { asIntentId, type ActionIntent } from '@solstice/permissions';

import { defaultEmpValidationEngine } from '../economic-message-protocol/validation-engine.ts';
import { translateEconomicMessageToActionIntent } from '../economic-message-protocol/action-intent-translation.ts';
import type { EmpDecryptedPayload, EmpValidationContext, NexusEconomicMessageEnvelope } from '../economic-message-protocol/types.ts';
import { correlateEconomicEvidence } from '../proof-of-economic-intent/integration.ts';
import type { CanonicalEconomicTerms } from '../proof-of-economic-intent/types.ts';
import { evaluateEconomicCommunicationFirewall } from './economic-communication-firewall.ts';
import { buildIndependentlyVerifiedAuthorizationView } from './authorization-view.ts';
import { buildEconomicConversationStatusBridgeNotification } from './status-bridge.ts';
import { extractedTermsToCanonical, extractFinancialTermsFromPayload } from './financial-terms.ts';
import { buildPrivacyAwareFinancialSlice } from './privacy-filter.ts';
import type { InMemoryEconomicInstructionStore } from './store.ts';
import type {
  AgentFirewallPort,
  AtlasSettlementPort,
  EconomicActionSubmissionResult,
  EconomicActionSubmissionStage,
  EconomicConversationTransactionContext,
  EscExecutionPort,
  KernelSubmissionPort,
  PeiVerificationPort,
  PrismQuotationPort,
} from './types.ts';

function baseContext(
  envelope: NexusEconomicMessageEnvelope,
  now: string,
): EconomicConversationTransactionContext {
  return Object.freeze({
    correlationId: envelope.correlationId,
    conversationRef: envelope.conversationId,
    economicMessageRef: envelope.messageId,
    originatingParticipantRef: envelope.senderIdentityRef,
    intendedCounterpartyRef: envelope.recipientScopeRef,
    commercialAgreementRef: null,
    invoiceRef: null,
    proofOfEconomicIntentRef: null,
    candidateActionIntent: null,
    applicablePolicyRef: envelope.policyRef,
    independentExecutionAuthorizationRef: null,
    paymentQuotationRef: null,
    financialReservationRef: null,
    settlementCapsuleRef: null,
    deliveryEvidenceRef: null,
    settlementCertificateRef: null,
    economicReceiptRef: null,
    financialStatus: 'PAYMENT_REQUEST_RECEIVED',
    communicationStatus: 'DELIVERED',
    extractedTerms: null,
    isOrchestrationOnly: true,
    updatedAt: now,
  });
}

export function runEconomicActionSubmissionWorkflow(input: {
  readonly envelope: NexusEconomicMessageEnvelope;
  readonly decryptedPayload: EmpDecryptedPayload;
  readonly validationContext: EmpValidationContext;
  readonly fundingSourceRef: string;
  readonly explicitUserAuthorizationRef: string | null;
  readonly proofId: string | null;
  readonly economicTerms: CanonicalEconomicTerms | null;
  readonly agentMandateActive: boolean;
  readonly communicationCredentialValid: boolean;
  readonly now: string;
  readonly store: InMemoryEconomicInstructionStore;
  readonly pei: PeiVerificationPort;
  readonly kernel: KernelSubmissionPort;
  readonly prism: PrismQuotationPort;
  readonly esc: EscExecutionPort;
  readonly atlas: AtlasSettlementPort;
  readonly agentFirewall: AgentFirewallPort;
  readonly requireHumanApproval: boolean;
}): EconomicActionSubmissionResult {
  const stages: EconomicActionSubmissionStage[] = [];
  let ctx = baseContext(input.envelope, input.now);

  const validation = defaultEmpValidationEngine.validateEnvelope(
    input.envelope,
    input.validationContext,
    input.decryptedPayload,
  );
  stages.push('MESSAGE_AUTHENTICATION', 'ECONOMIC_SCHEMA_VALIDATION');
  if (!validation.ok) {
    return { ok: false, failedStage: 'ECONOMIC_SCHEMA_VALIDATION', code: validation.code, financialStatus: 'REJECTED' };
  }

  const firewall = evaluateEconomicCommunicationFirewall({
    envelope: input.envelope,
    decryptedPayload: input.decryptedPayload,
    agentMandateActive: input.agentMandateActive,
    communicationCredentialValid: input.communicationCredentialValid,
  });
  stages.push('COMMUNICATION_FIREWALL');
  if (!firewall.ok) {
    return { ok: false, failedStage: 'COMMUNICATION_FIREWALL', code: firewall.code, financialStatus: 'REJECTED' };
  }

  const extracted = extractFinancialTermsFromPayload(
    input.envelope,
    input.decryptedPayload,
    input.fundingSourceRef,
  );
  if (!extracted) {
    return {
      ok: false,
      failedStage: 'COMMUNICATION_FIREWALL',
      code: 'TERMS_EXTRACTION_FAILED',
      financialStatus: 'REJECTED',
    };
  }
  ctx = Object.freeze({ ...ctx, extractedTerms: extracted });

  const canonicalTerms = input.economicTerms ?? extractedTermsToCanonical(extracted, 'CUSTOMER_TRANSFER');

  if (input.proofId) {
    stages.push('PEI_VERIFICATION');
    const peiResult = input.pei.verify({ proofId: input.proofId, economicTerms: canonicalTerms });
    if (!peiResult.eligible) {
      return {
        ok: false,
        failedStage: 'PEI_VERIFICATION',
        code: 'PEI_REJECTED',
        financialStatus: 'VERIFICATION_REQUIRED',
      };
    }
    ctx = Object.freeze({ ...ctx, proofOfEconomicIntentRef: input.proofId });
  }

  const translation = translateEconomicMessageToActionIntent({
    envelope: input.envelope,
    decryptedPayload: input.decryptedPayload,
    explicitUserAuthorizationRef: input.explicitUserAuthorizationRef,
  });
  stages.push('CANDIDATE_ACTIONINTENT');
  if (!translation.ok || !translation.isCandidateOnly) {
    return {
      ok: false,
      failedStage: 'CANDIDATE_ACTIONINTENT',
      code: translation.ok ? 'NOT_CANDIDATE_ONLY' : translation.code,
      financialStatus: 'REJECTED',
    };
  }

  const agentGate = input.agentFirewall.evaluateMandate({
    agentRef: input.envelope.controllingPrincipalRef ?? input.envelope.senderIdentityRef,
    mandateRef: input.envelope.authorizationRef,
    actionType: translation.candidateActionType,
  });
  stages.push('COMPLIANCE_EVALUATION', 'RISK_EVALUATION');
  if (!agentGate.permitted) {
    return {
      ok: false,
      failedStage: 'COMPLIANCE_EVALUATION',
      code: 'AGENT_FIREWALL_REFUSED',
      financialStatus: 'REJECTED',
    };
  }

  const spend = input.atlas.verifySpendability(canonicalTerms.amountMinor);
  stages.push('SPENDABILITY_EVALUATION');
  if (!spend.eligible) {
    return {
      ok: false,
      failedStage: 'SPENDABILITY_EVALUATION',
      code: 'SPENDABILITY_DENIED',
      financialStatus: 'REJECTED',
    };
  }

  if (input.requireHumanApproval && !input.explicitUserAuthorizationRef) {
    stages.push('INDEPENDENT_APPROVALS');
    buildIndependentlyVerifiedAuthorizationView({
      terms: extracted,
      requestingPartyRef: input.envelope.senderIdentityRef,
      receivingPartyRef: input.envelope.recipientScopeRef,
      exchangeRate: null,
      materialRisks: Object.freeze(['SIMULATION_CORRIDOR']),
      contractualConditions: Object.freeze(
        canonicalTerms.deliveryConditions ? [canonicalTerms.deliveryConditions] : [],
      ),
    });
    return {
      ok: false,
      failedStage: 'INDEPENDENT_APPROVALS',
      code: 'AUTHORIZATION_PENDING',
      financialStatus: 'AUTHORIZATION_PENDING',
    };
  }
  stages.push('INDEPENDENT_APPROVALS');
  ctx = Object.freeze({
    ...ctx,
    independentExecutionAuthorizationRef: input.explicitUserAuthorizationRef,
    financialStatus: 'AUTHORIZED',
  });

  const idempotency = input.store.consumeInstruction({
    actorId: input.envelope.senderIdentityRef,
    corridorId: 'nexus-prism-simulation',
    idempotencyKey: translation.idempotencyKey,
    actionType: translation.candidateActionType,
    economicMessageRef: input.envelope.messageId,
    now: input.now,
    incomingState: 'IN_PROGRESS',
    resultCommitmentId: null,
  });
  if (idempotency.duplicate) {
    return {
      ok: true,
      context: Object.freeze({
        ...ctx,
        financialStatus: 'RECONCILED',
        economicReceiptRef: idempotency.record.financialEffectDigest,
      }),
      stagesCompleted: stages,
      executionAuthorityDigest: idempotency.record.financialEffectDigest,
    };
  }

  const quote = input.prism.quote({ terms: extracted, correlationId: input.envelope.correlationId });
  ctx = Object.freeze({ ...ctx, paymentQuotationRef: quote.quotationRef, financialStatus: 'QUOTE_AVAILABLE' });

  const intent: ActionIntent = Object.freeze({
    id: asIntentId(`nexus-050:${input.envelope.messageId}`),
    actionType: translation.candidateActionType,
    payload: Object.freeze({
      proofId: input.proofId,
      quotationRef: quote.quotationRef,
      isExecutionAuthority: false,
    }),
    idempotencyKey: translation.idempotencyKey,
    actorId: input.envelope.controllingPrincipalRef ?? input.envelope.senderIdentityRef,
    requestedAt: input.now as ActionIntent['requestedAt'],
    purpose: 'CUSTOMER_TRANSFER',
  });
  ctx = Object.freeze({ ...ctx, candidateActionIntent: intent });

  const kernel = input.kernel.submit(intent);
  stages.push('EXECUTION_AUTHORIZATION');
  if (kernel.status === 'REQUIRE_MANUAL_REVIEW') {
    return {
      ok: false,
      failedStage: 'EXECUTION_AUTHORIZATION',
      code: 'KERNEL_REQUIRE_MANUAL_REVIEW',
      financialStatus: 'AUTHORIZATION_PENDING',
    };
  }
  if (kernel.status !== 'ALLOW') {
    return {
      ok: false,
      failedStage: 'EXECUTION_AUTHORIZATION',
      code: `KERNEL_${kernel.status}`,
      financialStatus: 'REJECTED',
    };
  }
  if (!kernel.executionAuthorityDigest) {
    return {
      ok: false,
      failedStage: 'EXECUTION_AUTHORIZATION',
      code: 'EXECUTION_AUTHORITY_DIGEST_REQUIRED',
      financialStatus: 'REJECTED',
    };
  }

  const capsule = input.esc.createCapsule({
    proofId: input.proofId ?? 'pei:none',
    actionIntentId: intent.id,
    quotationRef: quote.quotationRef,
  });
  const reservation = input.esc.reserve(capsule.capsuleRef);
  stages.push('FINANCIAL_RESERVATION');
  ctx = Object.freeze({
    ...ctx,
    settlementCapsuleRef: capsule.capsuleRef,
    financialReservationRef: reservation.reservationRef,
    financialStatus: 'FUNDS_RESERVED',
  });

  const exec = input.esc.executeSimulated(capsule.capsuleRef, kernel.executionAuthorityDigest);
  stages.push('SETTLEMENT_CAPSULE_EXECUTION');
  const cert = input.atlas.issueCertificate(capsule.capsuleRef);
  const reconciled = input.atlas.reconcile(cert.certificateRef);

  const correlation = correlateEconomicEvidence({
    economicMessageId: input.envelope.messageId,
    proofOfEconomicIntentId: input.proofId ?? 'pei:none',
    actionIntentId: intent.id,
    executionAuthorityDigest: kernel.executionAuthorityDigest,
    settlementCapsuleId: capsule.capsuleRef,
    settlementCertificateId: cert.certificateRef,
  });

  ctx = Object.freeze({
    ...ctx,
    settlementCertificateRef: cert.certificateRef,
    economicReceiptRef: `ver:${correlation}`,
    financialStatus: reconciled.reconciled ? 'RECONCILED' : 'SETTLEMENT_VERIFIED',
    updatedAt: exec.executedAt,
  });

  input.store.consumeInstruction({
    actorId: input.envelope.senderIdentityRef,
    corridorId: 'nexus-prism-simulation',
    idempotencyKey: translation.idempotencyKey,
    actionType: translation.candidateActionType,
    economicMessageRef: input.envelope.messageId,
    now: exec.executedAt,
    incomingState: 'COMPLETED',
    resultCommitmentId: ctx.economicReceiptRef,
  });

  buildPrivacyAwareFinancialSlice({
    envelope: input.envelope,
    decryptedPayload: input.decryptedPayload,
    fundingSourceRef: input.fundingSourceRef,
    proofOfEconomicIntentRef: input.proofId,
  });

  buildEconomicConversationStatusBridgeNotification(ctx, {
    notificationId: `nexus-status:${input.envelope.messageId}`,
    replayNonce: input.envelope.nonce,
    issuedAt: exec.executedAt,
    bodyCommitmentId: input.envelope.payloadCommitmentId,
    communicationStatus: 'DELIVERED',
  });

  return {
    ok: true,
    context: ctx,
    stagesCompleted: stages,
    executionAuthorityDigest: kernel.executionAuthorityDigest,
  };
}