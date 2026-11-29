import { sealIncident } from './evidence-integration.ts';
import type { EcfSecurityClassification } from './constants.ts';
import type { EcfEvidenceSealer } from './types.ts';

export type EcfIncidentRecord = {
  readonly incidentId: string;
  readonly severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  readonly classification: EcfSecurityClassification;
  readonly reasonCodes: readonly string[];
  readonly messageRef: string | null;
  readonly escalationRef: string | null;
  readonly createdAt: string;
  readonly evidenceId: string | null;
};

export function openEconomicIncident(input: {
  readonly incidentId: string;
  readonly severity: EcfIncidentRecord['severity'];
  readonly classification: EcfSecurityClassification;
  readonly reasonCodes: readonly string[];
  readonly messageRef: string | null;
  readonly createdAt: string;
  readonly evidence?: EcfEvidenceSealer;
}): EcfIncidentRecord {
  const escalationRef =
    input.severity === 'CRITICAL' || input.severity === 'HIGH'
      ? `escalation:${input.incidentId}`
      : null;
  const evidenceId =
    input.evidence !== undefined
      ? sealIncident(input.evidence, {
          incidentId: input.incidentId,
          severity: input.severity,
          reasonCodes: input.reasonCodes,
          messageRef: input.messageRef,
          escalationRef,
        })
      : null;
  return Object.freeze({
    incidentId: input.incidentId,
    severity: input.severity,
    classification: input.classification,
    reasonCodes: input.reasonCodes,
    messageRef: input.messageRef,
    escalationRef,
    createdAt: input.createdAt,
    evidenceId,
  });
}