export const EMP_CAPABILITY_ID = 'sunrey-nexus-economic-message-protocol' as const;

export const EMP_SCHEMA_VERSION = 'sunrey.sff3.nexus-emp.v1' as const;

export const EMP_PROTOCOL_VERSION = '3.0.0' as const;

export const EMP_PAYLOAD_COMMITMENT_DOMAIN = 'SFF_NEXUS_ECONOMIC_MESSAGE_V1' as const;

export const EMP_SIGNATURE_DOMAIN = 'SFF_NEXUS_ECONOMIC_MESSAGE_SIGNATURE_V1' as const;

export const EMP_SIMULATION_POSTURE = Object.freeze({
  environment: 'simulation' as const,
  liveConnectivity: false,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
});

export const EMP_MESSAGE_LIFECYCLE_STATES = [
  'CREATED',
  'ENCRYPTED',
  'SUBMITTED',
  'DELIVERED',
  'ACKNOWLEDGED',
  'VALIDATED',
  'REJECTED',
  'EXPIRED',
  'SUPERSEDED',
] as const;

export type EmpMessageLifecycleState = (typeof EMP_MESSAGE_LIFECYCLE_STATES)[number];

export const EMP_CLASSIFICATIONS = [
  'INFORMATIONAL_COMMUNICATION',
  'NON_BINDING_COMMERCIAL_PROPOSAL',
  'FINANCIAL_AUTHORIZATION_REQUEST',
  'CONTRACTUAL_ACCEPTANCE',
  'INDEPENDENTLY_AUTHORIZED_INSTRUCTION',
  'VERIFIED_SETTLEMENT_EVIDENCE',
] as const;

export type EmpMessageClassification = (typeof EMP_CLASSIFICATIONS)[number];