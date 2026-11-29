import { createHash } from 'node:crypto';

import type { EmpPaymentRequestPayload, EmpValidationContext } from '../economic-message-protocol/types.ts';
import { NexusRelayAdmissionController } from '../relay-fabric/admission.ts';
import { ECF_REFERENCE, type EcfSecurityClassification } from './constants.ts';
import { sealSecurityDecision } from './evidence-integration.ts';
import { evaluateEconomicLayer } from './layer-economic.ts';
import { evaluateEndpointLayer } from './layer-endpoint.ts';
import { evaluateExecutionLayer } from './layer-execution.ts';
import { evaluateRelayLayer } from './layer-relay.ts';
import { openEconomicIncident } from './incidents.ts';
import { evaluatePromptInjectionGateway } from './prompt-injection-gateway.ts';
import type { EconomicCounterpartyTrustProfile } from './trust-profiles.ts';
import type {
  EconomicCommunicationSecurityDecision,
  EcfEvaluationInput,
  EcfEvidenceSealer,
  EcfKernelPort,
  EcfLayerResult,
  EcfRiskEnginePort,
} from './types.ts';

export type EconomicCommunicationFirewallOptions = {
  readonly evidence?: EcfEvidenceSealer;
  readonly kernel?: EcfKernelPort;
  readonly risk?: EcfRiskEnginePort;
  readonly admission?: NexusRelayAdmissionController;
  readonly trustProfileResolver?: (counterpartyRef: string) => EconomicCounterpartyTrustProfile | null;
};

const DEFAULT_KERNEL: EcfKernelPort = {
  requiresKernelForMessage(messageType) {
    return messageType !== 'TEXT_MESSAGE' && messageType !== 'DATA_PERMISSION';
  },
};

const DEFAULT_RISK: EcfRiskEnginePort = {
  assess(input) {
    if (input.counterpartyRef.includes('attacker')) {
      return { classification: 'BLOCKED', reasonCode: 'KNOWN_BAD_COUNTERPARTY' };
    }
    if (input.amountMinor !== null && BigInt(input.amountMinor) > 1_000_000_000n) {
      return { classification: 'HIGH', reasonCode: 'LARGE_AMOUNT' };
    }
    return { classification: 'LOW', reasonCode: 'BASELINE' };
  },
};

function layerFailed(results: readonly EcfLayerResult[]): EcfLayerResult | null {
  return results.find((r) => !r.ok) ?? null;
}

function classifyDecision(input: {
  readonly failed: EcfLayerResult | null;
  readonly suspicious: boolean;
  readonly identity: EcfEvaluationInput['identity'];
  readonly nowUtc: string;
  readonly expiresAt: string;
}): EcfSecurityClassification {
  if (input.identity.senderCredentialRevoked) {
    return 'REVOKED';
  }
  if (input.expiresAt <= input.nowUtc) {
    return 'EXPIRED';
  }
  if (input.failed !== null) {
    const codes = input.failed.reasonCodes;
    if (codes.some((c) => c.includes('REVOKED') || c === 'REVOKED_COMMUNICATION_CREDENTIAL')) {
      return 'REVOKED';
    }
    if (codes.some((c) => c.includes('EXPIRED'))) {
      return 'EXPIRED';
    }
    const policyRestrictionCodes = new Set([
      'INSTITUTION_ONLY_VIOLATION',
      'MERCHANT_NOT_ON_APPROVED_LIST',
      'AGENT_CAPABILITY_RESTRICTED',
      'MACHINE_COMMUNICATION_RESTRICTED',
      'SENDER_BLOCKED',
      'RECIPIENT_BLOCKED',
      'RESTRICTED_COUNTERPARTY',
    ]);
    if (codes.some((c) => policyRestrictionCodes.has(c))) {
      return 'RESTRICTED';
    }
    return 'REJECTED';
  }
  if (input.suspicious) {
    return 'SUSPICIOUS';
  }
  if (!input.identity.senderCredentialVerified) {
    return 'VERIFICATION_REQUIRED';
  }
  return 'VERIFIED';
}

function buildDecisionId(messageRef: string, evaluatedAt: string): string {
  return createHash('sha256').update(`${messageRef}|${evaluatedAt}|${ECF_REFERENCE}`).digest('hex').slice(0, 32);
}

export class EconomicCommunicationFirewallService {
  private readonly evidence: EcfEvidenceSealer | undefined;
  private readonly kernel: EcfKernelPort;
  private readonly risk: EcfRiskEnginePort;
  private readonly admission: NexusRelayAdmissionController;
  private readonly trustProfileResolver: (counterpartyRef: string) => EconomicCounterpartyTrustProfile | null;

  constructor(options: EconomicCommunicationFirewallOptions = {}) {
    this.evidence = options.evidence;
    this.kernel = options.kernel ?? DEFAULT_KERNEL;
    this.risk = options.risk ?? DEFAULT_RISK;
    this.admission = options.admission ?? new NexusRelayAdmissionController();
    this.trustProfileResolver = options.trustProfileResolver ?? (() => null);
  }

  evaluate(input: EcfEvaluationInput): EconomicCommunicationSecurityDecision {
    const layers: EcfLayerResult[] = [];

    const relay = evaluateRelayLayer({
      envelope: input.relayEnvelope,
      participantSecret: input.relayParticipantSecret,
      participantServiceRef: input.relayEnvelope?.senderServiceRef ?? 'unknown',
      nowUtc: input.nowUtc,
      nowMs: Date.parse(input.nowUtc),
      relayOperatorQualified: input.relayOperatorQualified,
      admission: this.admission,
    });
    layers.push(relay);

    const validationCtx: EmpValidationContext = {
      nowUtc: input.nowUtc,
      senderAuthenticated: input.identity.senderCredentialVerified,
      recipientScopeValid: input.identity.recipientBindingValid,
      consumedNonces: input.consumedNonces,
      communicationPermissionGranted: input.communicationPermissionGranted,
    };

    const endpoint = evaluateEndpointLayer({
      envelope: input.economicEnvelope,
      decryptedPayload: input.decryptedPayload,
      validationCtx,
      identity: input.identity,
      attachmentSha256: input.attachmentSha256,
      attachmentAllowed: input.attachmentAllowed,
    });
    layers.push(endpoint);

    const trust =
      input.economicEnvelope !== null
        ? this.trustProfileResolver(input.economicEnvelope.senderIdentityRef)
        : null;

    const economic = evaluateEconomicLayer(input, trust);
    layers.push(economic);

    let amountMinor: string | null = null;
    if (
      input.decryptedPayload !== null &&
      input.decryptedPayload.payloadSchema === 'sunrey.sff3.emp.payment-request.v1'
    ) {
      amountMinor = (input.decryptedPayload as EmpPaymentRequestPayload).amount.minorUnits;
    }

    const execution = evaluateExecutionLayer({
      evaluation: input,
      kernel: this.kernel,
      risk: this.risk,
      amountMinor,
    });
    layers.push(execution);

    const helios = evaluatePromptInjectionGateway({
      naturalLanguage: input.naturalLanguageForHelios,
      agentMandateRef: input.agentMandateOwnerRef,
      requestedAgentMandateRef: input.agentMandateRef,
      senderIsAgent: input.economicEnvelope?.senderIdentityRef.startsWith('identity:agent-') ?? false,
    });
    if (!helios.permitted) {
      layers.push(
        Object.freeze({
          ok: false,
          layer: 'ENDPOINT' as const,
          reasonCodes: ['PROMPT_INJECTION_BLOCKED', ...helios.strippedPatterns],
        }),
      );
    }

    if (input.historyDisclosureRequested && !input.historyDisclosureAuthorized) {
      layers.push(
        Object.freeze({
          ok: false,
          layer: 'ENDPOINT' as const,
          reasonCodes: ['UNAUTHORIZED_HISTORY_DISCLOSURE'],
        }),
      );
    }

    const failed = layerFailed(layers);
    const suspicious = economic.suspicious === true;
    const allReasons = layers.flatMap((l) => l.reasonCodes);
    const expiresAt = input.economicEnvelope?.expiresAt ?? input.relayEnvelope?.expiresAt ?? input.nowUtc;

    const securityClassification = classifyDecision({
      failed,
      suspicious,
      identity: input.identity,
      nowUtc: input.nowUtc,
      expiresAt,
    });

    const credentialStatus = input.identity.senderCredentialRevoked
      ? 'REVOKED'
      : input.identity.senderCredentialVerified
        ? 'VERIFIED'
        : 'UNVERIFIED';

    const decision: EconomicCommunicationSecurityDecision = Object.freeze({
      decisionId: buildDecisionId(
        input.economicEnvelope?.messageId ?? input.relayEnvelope?.envelopeId ?? 'none',
        input.nowUtc,
      ),
      messageRef: input.economicEnvelope?.messageId ?? input.relayEnvelope?.envelopeId ?? 'none',
      senderIdentityRef:
        input.economicEnvelope?.senderIdentityRef ?? input.relayEnvelope?.senderServiceRef ?? 'unknown',
      recipientIdentityRef:
        input.economicEnvelope?.recipientScopeRef ?? input.relayEnvelope?.recipientServiceRef ?? 'unknown',
      messageClassification: input.economicEnvelope?.classification ?? 'RELAY_ONLY',
      credentialVerificationStatus: credentialStatus,
      economicPayloadVerificationStatus:
        input.decryptedPayload !== null ? 'INTEGRITY_OK' : input.economicEnvelope !== null ? 'PENDING' : 'NOT_APPLICABLE',
      applicableMandateRef: input.mandateRef,
      riskClassification:
        failed?.reasonCodes.some((c) => c.includes('RISK')) === true
          ? 'HIGH'
          : suspicious
            ? 'ELEVATED'
            : 'LOW',
      requiredVerification: failed !== null ? 'HUMAN' : suspicious ? 'COUNTERPARTY' : 'NONE',
      requiredUserAction:
        securityClassification === 'SUSPICIOUS'
          ? 'REVIEW_PAYMENT'
          : securityClassification === 'REVOKED'
            ? 'REVOKE_CREDENTIAL'
            : failed !== null
              ? 'CONTACT_INSTITUTION'
              : 'NONE',
      policyRef: input.policyRef,
      decisionReasonCodes: Object.freeze(allReasons),
      securityClassification,
      layersEvaluated: Object.freeze(layers.map((l) => l.layer)),
      expiresAt,
      evaluatedAt: input.nowUtc,
      trustScoreNote: 'TRUST_SCORE_NON_AUTHORITATIVE',
    });

    if (this.evidence !== undefined) {
      sealSecurityDecision(this.evidence, decision);
    }

    if (securityClassification === 'REJECTED' || securityClassification === 'RESTRICTED') {
      const incidentInput = {
        incidentId: `incident:${decision.decisionId}`,
        severity: securityClassification === 'RESTRICTED' ? ('HIGH' as const) : ('MEDIUM' as const),
        classification: securityClassification,
        reasonCodes: decision.decisionReasonCodes,
        messageRef: decision.messageRef,
        createdAt: input.nowUtc,
        ...(this.evidence !== undefined ? { evidence: this.evidence } : {}),
      };
      openEconomicIncident(incidentInput);
    }

    return decision;
  }
}