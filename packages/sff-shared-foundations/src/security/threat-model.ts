/**
 * SFF 3.0 shared threat model — mitigations are protocol requirements, not bypass hooks.
 */

export const SFF_THREATS = [
  'REPLAY_ATTACK',
  'DUPLICATE_FINANCIAL_EFFECT',
  'COMPROMISED_PROVIDER_CREDENTIALS',
  'FALSE_SETTLEMENT_CONFIRMATION',
  'MALICIOUS_AI_AGENT',
  'IDENTITY_SPOOFING',
  'CROSS_TENANT_DATA_EXPOSURE',
  'UNAUTHORIZED_ASSET_ISSUANCE',
  'NETWORK_PARTITION',
  'STALE_FINANCIAL_STATE',
  'MESSAGE_TAMPERING',
  'EXTERNAL_PROVIDER_INSOLVENCY',
  'METADATA_LEAKAGE',
] as const;

export type SffThreatId = (typeof SFF_THREATS)[number];

export type ThreatControl = {
  readonly threatId: SffThreatId;
  readonly mitigations: readonly string[];
  readonly detectionSignals: readonly string[];
};

export const SFF_THREAT_CONTROLS: Readonly<Record<SffThreatId, ThreatControl>> = Object.freeze({
  REPLAY_ATTACK: Object.freeze({
    threatId: 'REPLAY_ATTACK',
    mitigations: Object.freeze(['NONCE_AND_EXPIRY', 'IDEMPOTENCY_FINGERPRINT', 'DOMAIN_SEPARATED_HASH']),
    detectionSignals: Object.freeze(['REPLAY_REJECTED', 'EXPIRED_MESSAGE']),
  }),
  DUPLICATE_FINANCIAL_EFFECT: Object.freeze({
    threatId: 'DUPLICATE_FINANCIAL_EFFECT',
    mitigations: Object.freeze(['EFFECTIVELY_ONCE_IDEMPOTENCY', 'KERNEL_EXECUTION_AUTHORITY', 'CANONICAL_LEDGER_ONLY']),
    detectionSignals: Object.freeze(['DUPLICATE_FINANCIAL_EFFECT', 'CONFLICTING_COMMITMENT']),
  }),
  COMPROMISED_PROVIDER_CREDENTIALS: Object.freeze({
    threatId: 'COMPROMISED_PROVIDER_CREDENTIALS',
    mitigations: Object.freeze(['PROVIDER_KEY_SEPARATION', 'CREDENTIAL_ENVELOPE', 'SIMULATION_ONLY_CONNECTIVITY']),
    detectionSignals: Object.freeze(['PROVIDER_SIGNATURE_INVALID', 'PROVIDER_RISK_ELEVATED']),
  }),
  FALSE_SETTLEMENT_CONFIRMATION: Object.freeze({
    threatId: 'FALSE_SETTLEMENT_CONFIRMATION',
    mitigations: Object.freeze(['PROVIDER_FINALITY_EVIDENCE', 'RECONCILIATION_BEFORE_FINALIZED', 'MULTI_LEG_COMMITMENT']),
    detectionSignals: Object.freeze(['FINALITY_MISMATCH', 'EXCEPTION_STATE']),
  }),
  MALICIOUS_AI_AGENT: Object.freeze({
    threatId: 'MALICIOUS_AI_AGENT',
    mitigations: Object.freeze(['PROPOSAL_GATE_ONLY', 'NO_AGENT_EXECUTION_AUTHORITY', 'HUMAN_OR_KERNEL_ALLOW']),
    detectionSignals: Object.freeze(['AGENT_PROPOSAL_REFUSED', 'MANDATE_NARROWING']),
  }),
  IDENTITY_SPOOFING: Object.freeze({
    threatId: 'IDENTITY_SPOOFING',
    mitigations: Object.freeze(['CANONICAL_IDENTITY', 'USER_IDENTITY_KEY_SEPARATION', 'SIGNED_ACTOR_CONTEXT']),
    detectionSignals: Object.freeze(['IDENTITY_PROOF_FAILED']),
  }),
  CROSS_TENANT_DATA_EXPOSURE: Object.freeze({
    threatId: 'CROSS_TENANT_DATA_EXPOSURE',
    mitigations: Object.freeze(['PRIVACY_CLASS', 'COMMITMENT_REDACTION', 'TENANT_BOUND_CORRIDOR']),
    detectionSignals: Object.freeze(['CROSS_TENANT_REJECTED']),
  }),
  UNAUTHORIZED_ASSET_ISSUANCE: Object.freeze({
    threatId: 'UNAUTHORIZED_ASSET_ISSUANCE',
    mitigations: Object.freeze(['NO_PROTOCOL_MINT_IN_SFF', 'KERNEL_MONETARY_PROOFS', 'SIMULATION_FLAGS_CLOSED']),
    detectionSignals: Object.freeze(['ISSUANCE_REFUSED']),
  }),
  NETWORK_PARTITION: Object.freeze({
    threatId: 'NETWORK_PARTITION',
    mitigations: Object.freeze(['PENDING_EXTERNAL_FINALITY', 'RECONCILIATION', 'STALE_STATE_FRESHNESS']),
    detectionSignals: Object.freeze(['PARTITION_TIMEOUT', 'RECONCILIATION_REQUIRED']),
  }),
  STALE_FINANCIAL_STATE: Object.freeze({
    threatId: 'STALE_FINANCIAL_STATE',
    mitigations: Object.freeze(['LEDGER_STATE_COMMITMENT', 'ATTESTATION_MAX_AGE', 'RE_READ_BEFORE_RESERVE']),
    detectionSignals: Object.freeze(['STALE_ATTESTATION', 'RESERVATION_REFUSED']),
  }),
  MESSAGE_TAMPERING: Object.freeze({
    threatId: 'MESSAGE_TAMPERING',
    mitigations: Object.freeze(['DOMAIN_SEPARATED_HASH', 'SIGNATURE_OVER_COMMITMENT', 'LENGTH_PREFIXED_CODEC']),
    detectionSignals: Object.freeze(['COMMITMENT_MISMATCH', 'SIGNATURE_INVALID']),
  }),
  EXTERNAL_PROVIDER_INSOLVENCY: Object.freeze({
    threatId: 'EXTERNAL_PROVIDER_INSOLVENCY',
    mitigations: Object.freeze(['EXCEPTION_STATE', 'RESERVATION_RELEASE', 'NO_HISTORICAL_REWRITE']),
    detectionSignals: Object.freeze(['PROVIDER_INSOLVENCY_FLAG', 'EXCEPTION']),
  }),
  METADATA_LEAKAGE: Object.freeze({
    threatId: 'METADATA_LEAKAGE',
    mitigations: Object.freeze(['PRIVACY_DISCLOSURE_RULES', 'PUBLIC_COMMITMENT_REDACTION', 'MINIMUM_NECESSARY_FIELDS']),
    detectionSignals: Object.freeze(['METADATA_POLICY_VIOLATION']),
  }),
});