/**
 * SFF 3.0 shared protocol and security foundations.
 * Non-authoritative specifications for ATLAS, PRISM, and NEXUS. Simulation only.
 */

export {
  SFF_PROTOCOL_VERSION,
  SFF_PROTOCOL_SCHEMA_VERSION,
  SFF_SIMULATION_CORRIDOR_ID,
  SFF_SIMULATION_NETWORK_ID,
  SFF_OBJECT_SCHEMA_PREFIX,
  sffObjectSchema,
} from './version.ts';

export {
  type ProtocolMoneyAmount,
  assertNoFloatingPointAmount,
  parseProtocolMoneyAmount,
  protocolMoneyFromMoney,
} from './amounts.ts';

export { encodeCanonicalValue, protocolRecordToCanonical, type CanonicalValue } from './serialization/codec.ts';
export { SFF_HASH_DOMAINS, type SffHashDomain, isSffHashDomain } from './serialization/domains.ts';
export {
  domainSeparatedSffHash,
  objectCommitmentId,
  rejectJsonConsensusHash,
} from './serialization/hash.ts';

export {
  ECONOMIC_TRANSACTION_STATES,
  TERMINAL_ECONOMIC_TRANSACTION_STATES,
  type EconomicTransactionState,
  isTerminalEconomicState,
} from './lifecycle/states.ts';
export {
  ECONOMIC_STATE_RANK,
  PERMITTED_ECONOMIC_TRANSITIONS,
  applyEconomicTransition,
  type EconomicTransactionRecord,
} from './lifecycle/transitions.ts';

export { createCorrelationBundle, type EconomicCorrelationBundle } from './correlation/correlation.ts';

export {
  SFF_IDEMPOTENCY_KEY_MIN_LENGTH,
  SFF_IDEMPOTENCY_KEY_MAX_LENGTH,
  SFF_REPLAY_NONCE_MIN_LENGTH,
  assertValidIdempotencyKey,
  idempotencyFingerprint,
  assertReplayProtection,
  applyIdempotentReplay,
  type IdempotencyScope,
  type IdempotencyRecord,
  type IdempotencyRecordState,
  type ReplayProtectionFields,
} from './idempotency/requirements.ts';

export {
  PRIVACY_CLASSES,
  DEFAULT_DISCLOSURE_BY_CLASS,
  OBJECT_PRIVACY_CLASS,
  commitmentSafeProjection,
  type PrivacyClass,
  type DisclosureRule,
} from './privacy/classification.ts';

export {
  CRYPTOGRAPHIC_KEY_PURPOSES,
  KEY_SEPARATION_RULES,
  assertKeyPurposeForDomain,
  type CryptographicKeyPurpose,
  type KeySeparationRule,
} from './keys/key-separation.ts';

export { SFF_THREATS, SFF_THREAT_CONTROLS, type SffThreatId, type ThreatControl } from './security/threat-model.ts';
export { verifyReplayAdmission, type ReplayAdmissionRecord } from './security/replay.ts';

export {
  SFF_OBJECT_SCHEMAS,
  type SffProtocolObject,
  type SffProtocolObjectHeader,
  type InstitutionalAccountReference,
  type InstitutionalStateAttestation,
  type LedgerStateCommitment,
  type EconomicIntent,
  type AuthorizationReference,
  type FinancialReservation,
  type SettlementLeg,
  type EconomicSettlementCapsule,
  type SettlementEvidence,
  type AtlasSettlementCertificate,
  type NexusEconomicMessage,
  type ProofOfEconomicIntent,
  type EconomicReceipt,
  type ProviderFinalityEvidence,
} from './objects/types.ts';

export {
  FIXTURE_AMOUNT,
  FIXTURE_CORRELATION,
  FIXTURE_ECONOMIC_INTENT_RECORD,
  FIXTURE_ECONOMIC_INTENT_COMMITMENT_ID,
  FIXTURE_INSTANT,
  FIXTURE_REPLAY,
  GOLDEN_HASH_VECTORS,
} from './fixtures/vectors.ts';

export {
  assertSimulationOnlyHarness,
  runSffIntegrationHarness,
  type HarnessRunReport,
  type HarnessStepResult,
} from './harness/integration.ts';