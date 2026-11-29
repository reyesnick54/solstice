export const NEGOTIATION_CAPABILITY_ID = 'sunrey-nexus-agent-negotiation' as const;
export const NEGOTIATION_SCHEMA_VERSION = 'sunrey.sff3.agent-negotiation.v1' as const;
export const NEGOTIATION_PAYLOAD_SCHEMA = 'sunrey.sff3.emp.agent-negotiation.v1' as const;

export const NEGOTIATION_COMMITMENT_PHASES = [
  'SERVICE_DISCOVERY',
  'INDICATIVE_QUOTATION',
  'NON_BINDING_NEGOTIATION',
  'FIRM_COMMERCIAL_OFFER',
  'PROPOSED_ACCEPTANCE',
  'INDEPENDENTLY_AUTHORIZED_ACCEPTANCE',
  'FINANCIAL_EXECUTION',
] as const;

export type NegotiationCommitmentPhase = (typeof NEGOTIATION_COMMITMENT_PHASES)[number];

export const NEGOTIATION_MESSAGE_KINDS = [
  'CAPABILITY_QUERY',
  'CAPABILITY_RESPONSE',
  'REQUEST_FOR_QUOTE',
  'QUOTE_RESPONSE',
  'NEGOTIATION_OFFER',
  'NEGOTIATION_COUNTEROFFER',
  'OFFER_ACCEPTANCE_PROPOSAL',
  'OFFER_REJECTION',
  'NEGOTIATION_TERMINATION',
  'AUTHORIZATION_REQUEST',
] as const;

export type NegotiationMessageKind = (typeof NEGOTIATION_MESSAGE_KINDS)[number];

export const NEGOTIATION_SIMULATION_POSTURE = Object.freeze({
  environment: 'simulation' as const,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayBypassKernel: false,
  mayInventBudget: false,
  mayModifyMandate: false,
});

export const DEFAULT_NEGOTIATION_RESOURCE_BUDGET = Object.freeze({
  maxModelCalls: 32,
  maxTokens: 120_000,
  maxNetworkRequests: 64,
  maxDurationMs: 900_000,
  maxCounterpartyInteractions: 12,
  maxComputationalUnits: 10_000,
});