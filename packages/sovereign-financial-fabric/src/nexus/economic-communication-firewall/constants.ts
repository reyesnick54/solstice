import { sffObjectSchema, SFF_PROTOCOL_VERSION } from '@solstice/sff-shared-foundations';

export const ECF_CAPABILITY_ID = 'sunrey-nexus-economic-communication-firewall' as const;
export const ECF_REFERENCE = 'SFF3-041' as const;
export const ECF_SCHEMA_VERSION = 'sunrey.nexus.economic-communication-firewall.v1' as const;
export const ECF_PROTOCOL_VERSION = SFF_PROTOCOL_VERSION;
export const ECF_OBJECT_SCHEMA = sffObjectSchema('economic-communication-security-decision');

export const ECF_EVIDENCE_KIND = 'NEXUS_ECONOMIC_COMMUNICATION_SECURITY_DECISION' as const;
export const ECF_INCIDENT_EVIDENCE_KIND = 'NEXUS_ECONOMIC_COMMUNICATION_INCIDENT' as const;
export const ECF_ABUSE_REPORT_EVIDENCE_KIND = 'NEXUS_ECONOMIC_COMMUNICATION_ABUSE_REPORT' as const;

/** User-facing classification — identity verification does not imply legitimate commercial intent. */
export const ECF_SECURITY_CLASSIFICATIONS = [
  'VERIFIED',
  'VERIFICATION_REQUIRED',
  'SUSPICIOUS',
  'RESTRICTED',
  'REJECTED',
  'EXPIRED',
  'REVOKED',
] as const;

export type EcfSecurityClassification = (typeof ECF_SECURITY_CLASSIFICATIONS)[number];

export const ECF_EVALUATION_LAYERS = ['RELAY', 'ENDPOINT', 'ECONOMIC', 'EXECUTION'] as const;
export type EcfEvaluationLayer = (typeof ECF_EVALUATION_LAYERS)[number];

export const ECF_CAPABILITY = Object.freeze({
  capabilityId: ECF_CAPABILITY_ID,
  parentCapabilityId: 'sunrey-sff3-nexus',
  reference: ECF_REFERENCE,
  family: 'NEXUS' as const,
  schemaVersion: ECF_SCHEMA_VERSION,
  environment: 'simulation' as const,
  mayInspectRelayPlaintext: false,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayBypassKernel: false,
  mayCentralizeConversationSurveillance: false,
  preservesEndToEndEncryption: true,
});