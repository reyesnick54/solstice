/**
 * SFF3-022 — PRISM Economic Settlement Capsule (ESC).
 * Simulation only. Binds settlement workflows to authorized economic terms.
 */

export const ESC_SCHEMA_VERSION = 'sunrey.sff3.prism.economic-settlement-capsule.v1' as const;
export const ESC_CAPABILITY_ID = 'sunrey-prism-economic-settlement-capsule' as const;
export const ESC_SIGNATURE_DOMAIN = 'sunrey.prism.esc.signature.v1' as const;
export const ESC_MATERIAL_TERMS_DOMAIN = 'sunrey.prism.esc.material-terms.v1' as const;
export const ESC_DISCLOSURE_DOMAIN = 'sunrey.prism.esc.disclosure.v1' as const;

export const ESC_SIMULATION_POSTURE = Object.freeze({
  productionActive: false as const,
  liveConnectivityEnabled: false as const,
  mayPostLedger: false as const,
  mayIssueExecutionAuthority: false as const,
  capsuleIsExecutionAuthority: false as const,
});

export const ESC_LIFECYCLE_STATES = [
  'DRAFT',
  'VALIDATED',
  'QUOTED',
  'AUTHORIZATION_PENDING',
  'AUTHORIZED',
  'RESERVATION_PENDING',
  'RESERVED',
  'READY_FOR_EXECUTION',
  'EXECUTING',
  'PARTIALLY_SETTLED',
  'FINALITY_PENDING',
  'FINALIZED',
  'RECONCILED',
  'EXPIRED',
  'CANCELLED',
  'EXCEPTION',
  'COMPENSATION_PENDING',
  'COMPENSATED',
] as const;

export type EscLifecycleStatus = (typeof ESC_LIFECYCLE_STATES)[number];

export const ESC_TERMINAL_STATES: ReadonlySet<EscLifecycleStatus> = new Set([
  'RECONCILED',
  'EXPIRED',
  'CANCELLED',
  'COMPENSATED',
]);

export const ESC_DISCLOSURE_PROFILES = ['OPERATIONAL', 'INSTITUTIONAL', 'AUDIT_MINIMAL'] as const;
export type EscDisclosureProfile = (typeof ESC_DISCLOSURE_PROFILES)[number];

export const ESC_DISCLOSURE_FIELDS: Readonly<Record<EscDisclosureProfile, readonly string[]>> = Object.freeze({
  OPERATIONAL: Object.freeze([
    'capsuleId',
    'protocolVersion',
    'lifecycleStatus',
    'capsuleCommitmentId',
    'economicIntentCommitment',
    'sourceAssetId',
    'destinationAssetId',
    'sourceAmountMinor',
    'minimumDestinationAmountMinor',
    'settlementRouteRef',
    'quoteExpiresAt',
    'capsuleExpiresAt',
    'createdAt',
  ]),
  INSTITUTIONAL: Object.freeze([
    'capsuleId',
    'protocolVersion',
    'lifecycleStatus',
    'capsuleCommitmentId',
    'economicIntentCommitment',
    'authorizedPrincipalRef',
    'sourceAccountRef',
    'destinationAccountRef',
    'sourceAssetId',
    'destinationAssetId',
    'sourceAmountMinor',
    'minimumDestinationAmountMinor',
    'maximumAuthorizedFeesMinor',
    'maximumAcceptableSlippageBps',
    'settlementRouteRef',
    'executableQuoteRef',
    'quoteExpiresAt',
    'complianceEvidenceCommitment',
    'institutionalPolicyCommitment',
    'executionAuthorizationRef',
    'capsuleExpiresAt',
    'createdAt',
  ]),
  AUDIT_MINIMAL: Object.freeze(['capsuleId', 'capsuleCommitmentId', 'lifecycleStatus', 'createdAt', 'capsuleExpiresAt']),
});

export const ESC_FORBIDDEN_DISCLOSURE_KEYS = Object.freeze([
  'principalSigningSecret',
  'rawPrivateKey',
  'paymentCredentials',
  'beneficiaryFullName',
  'beneficiaryAccountNumber',
] as const);

export const ESC_EVIDENCE_KIND = 'PRISM_ECONOMIC_SETTLEMENT_CAPSULE' as const;
export const ESC_LIFECYCLE_EVIDENCE_KIND = 'PRISM_ESC_LIFECYCLE' as const;