import { ECF_ABUSE_REPORT_EVIDENCE_KIND, ECF_EVIDENCE_KIND, ECF_INCIDENT_EVIDENCE_KIND } from './constants.ts';
import type { EconomicCommunicationSecurityDecision, EcfEvidenceSealer } from './types.ts';

export type EcfEvidenceDisclosureProfile = 'SECURITY_OPERATIONS' | 'USER_AUDIT' | 'REGULATOR_MINIMAL';

export function sealSecurityDecision(
  evidence: EcfEvidenceSealer,
  decision: EconomicCommunicationSecurityDecision,
): string {
  const row = evidence.seal(ECF_EVIDENCE_KIND, {
    decisionId: decision.decisionId,
    messageRef: decision.messageRef,
    securityClassification: decision.securityClassification,
    reasonCodes: decision.decisionReasonCodes,
    policyRef: decision.policyRef,
    evaluatedAt: decision.evaluatedAt,
  });
  return row.evidenceId;
}

export function discloseDecisionForProfile(
  decision: EconomicCommunicationSecurityDecision,
  profile: EcfEvidenceDisclosureProfile,
): Record<string, unknown> {
  const base = {
    decisionId: decision.decisionId,
    securityClassification: decision.securityClassification,
    evaluatedAt: decision.evaluatedAt,
  };
  if (profile === 'USER_AUDIT') {
    return Object.freeze({
      ...base,
      messageRef: decision.messageRef,
      requiredUserAction: decision.requiredUserAction,
      decisionReasonCodes: decision.decisionReasonCodes,
    });
  }
  if (profile === 'SECURITY_OPERATIONS') {
    return Object.freeze({
      ...base,
      messageRef: decision.messageRef,
      senderIdentityRef: decision.senderIdentityRef,
      recipientIdentityRef: decision.recipientIdentityRef,
      riskClassification: decision.riskClassification,
      decisionReasonCodes: decision.decisionReasonCodes,
    });
  }
  return Object.freeze({
    decisionId: decision.decisionId,
    securityClassification: decision.securityClassification,
    policyRef: decision.policyRef,
  });
}

export function sealAbuseReport(
  evidence: EcfEvidenceSealer,
  input: {
    readonly reportId: string;
    readonly reporterRef: string;
    readonly subjectRef: string;
    readonly messageRef: string | null;
    readonly category: string;
    readonly disclosedFields: readonly string[];
  },
): string {
  const row = evidence.seal(ECF_ABUSE_REPORT_EVIDENCE_KIND, input);
  return row.evidenceId;
}

export function sealIncident(
  evidence: EcfEvidenceSealer,
  input: {
    readonly incidentId: string;
    readonly severity: string;
    readonly reasonCodes: readonly string[];
    readonly messageRef: string | null;
    readonly escalationRef: string | null;
  },
): string {
  const row = evidence.seal(ECF_INCIDENT_EVIDENCE_KIND, input);
  return row.evidenceId;
}