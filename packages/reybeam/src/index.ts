/**
 * ReyBeam — offline messaging and transfer-proposal contracts (Wave 1 durable core).
 * Does not move money, open accounts, post journals, or open network transports.
 */

export * from './object/index.ts';
export * from './wire/index.ts';
export {
  RECEIPT_SCOPES,
  RECEIPT_ISSUER_KINDS,
  FINANCIAL_RECEIPT_SCOPES,
  TRANSPORT_RECEIPT_SCOPES,
  authorizedIssuerKindsForScope,
  financialScopeRank,
  isFinancialReceiptScope,
  isIssuerAuthorizedForScope,
  isReceiptIssuerKind,
  isReceiptScope,
  strongestFinancialScope,
  type ReceiptIssuerKind,
  type ReceiptScope,
} from './receipt/scope.ts';
export {
  FINANCIAL_DOWNGRADE_OUTCOMES,
  TIME_QUALITIES,
  asUtcInstant,
  emptyScopedReceiptAggregate,
  ingestScopedReceipt,
  observedFinancialScopeFromReceipts,
  validateScopedReceipt,
  validateScopedReceiptAuthorization,
  validateScopedReceiptStructure,
  validateScopedReceiptsOutOfOrder,
  type EstablishedFinancialOutcome,
  type FinancialDowngradeOutcome,
  type RetentionTerms,
  type ResultOrEvidenceReference,
  type ScopedReceipt,
  type ScopedReceiptAggregate,
  type ScopedReceiptAuthentication,
  type ScopedReceiptAuthorizationFailure,
  type ScopedReceiptIngestFailure,
  type ScopedReceiptStructureFailure,
  type TimeQuality,
} from './receipt/scoped-receipt.ts';

export const REYBEAM_CAPABILITY_ID = 'reybeam' as const;

export const REYBEAM_WAVE = 1 as const;

/** Wave 1 durable inbox / receipt / crash-recovery core (domain-only). */
export const REYBEAM_DURABLE_CORE_WAVE = 1 as const;

export type ReyBeamWave = typeof REYBEAM_WAVE;

/** Compile-time product posture for Wave 0 (contracts and scaffolding). */
export type ReyBeamWave0Posture = {
  readonly wave: ReyBeamWave;
  readonly domainOnly: true;
  readonly transportEnabled: false;
  readonly financialMutationEnabled: false;
  readonly liveConnectivity: false;
};

export function reybeamWave0Posture(): ReyBeamWave0Posture {
  return {
    wave: REYBEAM_WAVE,
    domainOnly: true,
    transportEnabled: false,
    financialMutationEnabled: false,
    liveConnectivity: false,
  };
}

export type ReyBeamPackageIdentity = {
  readonly npmName: '@solstice/reybeam';
  readonly capabilityId: typeof REYBEAM_CAPABILITY_ID;
};

export function reybeamPackageIdentity(): ReyBeamPackageIdentity {
  return {
    npmName: '@solstice/reybeam',
    capabilityId: REYBEAM_CAPABILITY_ID,
  };
}

export { REYBEAM_ISOLATION } from './isolation.ts';

export type {
  ApplicationObjectIdentity,
  ApplicationObjectMutator,
  ImmutableApplicationObject,
  ImmutableApplicationObjectInput,
  ReyBeamEconomicTerms,
  ReyBeamRecipientAuthority,
} from './application/application-object.ts';
export {
  applicationObjectIdentity,
  createImmutableApplicationObject,
} from './application/application-object.ts';

export type {
  ReyBeamAttemptId,
  ReyBeamBundleId,
  ReyBeamDomain,
  ReyBeamEnvelopeDigest,
  ReyBeamObjectKey as ReyBeamTransportObjectKey,
  ReyBeamObjectId as ReyBeamTransportObjectId,
  ReyBeamTransportProfile,
} from './ids.ts';
export {
  asReyBeamAttemptId,
  asReyBeamBundleId,
  asReyBeamDomain,
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId as asReyBeamTransportObjectId,
  asReyBeamObjectKey as asReyBeamTransportObjectKey,
  asReyBeamTransportProfile,
} from './ids.ts';

export type {
  CreateTransportAttemptInput,
  DurableHandoffState,
  FragmentProgress,
  NextContactHint,
  RemainingLifetimeBound,
  TransitObservationPatch,
  TransportAttempt,
  TransportOnlyUpdate,
  TransportRetries,
} from './transport/transport-attempt.ts';
export {
  addRouteHint,
  applyTransitObservation,
  createTransportAttempt,
  transitPatchDisjointFromImmutable,
} from './transport/transport-attempt.ts';

export type {
  DurableConflictQuarantine,
  DurableObjectArrival,
  DurableQuarantineIngestOutcome,
  EnvelopeDigestConflict,
} from './durable/quarantine.ts';
export {
  createDurableConflictQuarantine,
  envelopeDigestConflict,
} from './durable/quarantine.ts';

export type {
  InMemoryReyBeamDedupSnapshot,
  InMemoryReyBeamDedupStore,
  ReyBeamDedupAdmission,
  ReyBeamDedupIdentity,
  ReyBeamDedupStore,
  ReyBeamIdempotentDeliveryDisposition,
  ReyBeamObjectTombstone,
  ReyBeamObjectTombstoneReason,
  ReyBeamProcessedObjectRecord,
  TombstoneObjectKeyInput,
} from './durable/dedup.ts';
export {
  ReyBeamDedupDigestConflictError,
  commitObjectProcessed,
  createInMemoryReyBeamDedupStore,
  dedupIdentityFromApplication,
  evaluateObjectDelivery,
  tombstoneObjectKey,
  withIdempotentObjectDelivery,
} from './durable/dedup.ts';

export {
  createInMemoryDurableAcceptPort,
  emptyCommitGatedReceiptRegistry,
  finalizeDurableAccept,
  isDurableAcceptCommitted,
  issueScopedReceiptForCommittedAccept,
  issueScopedReceiptOnScopeTransition,
  stageDurableAccept,
  EMPTY_REYBEAM_DURABLE_SNAPSHOT,
  ReyBeamDurableCrashError,
  ReyBeamDurableStore,
  REYBEAM_WAVE1_INVARIANT_IDS,
  allReyBeamWave1InvariantsHeld,
  checkReyBeamWave1Invariants,
  observeTransportPatch,
  assertUtcNow,
  type AtomicAcceptCommitOptions,
  type AtomicAcceptFailure,
  type CommitGatedReceiptRegistry,
  type CommittedDurableAccept,
  type DurableAcceptId,
  type DurableAcceptPayload,
  type DurableAcceptPort,
  type DurableAcceptReadPort,
  type DurableAcceptRecord,
  type DurableAcceptWritePort,
  type IssueScopedReceiptOutcome,
  type ReceiptIssueFailure,
  type ReyBeamAdmitInboxInput,
  type ReyBeamDurableCrashPhase,
  type ReyBeamDurableMutation,
  type ReyBeamDurableRejectCode,
  type ReyBeamDurableResult,
  type ReyBeamDurableSnapshot,
  type ReyBeamInboxRecord,
  type ReyBeamObjectDurableState,
  type ReyBeamObjectLifecycle,
  type ReyBeamWave1InvariantId,
  type ReyBeamWave1InvariantResult,
  type UncommittedDurableAccept,
  acceptInboundReceipt,
  acceptPayloadMismatchError,
  resumeAcceptOperation,
  computeAcceptPayloadDigest,
  countReceiptIdsInAggregate,
  recoverAcceptOperationsOnRestart,
  InMemoryDurableAcceptStore,
  ensureObjectAggregate,
  isAcceptPayloadConflict,
  ACCEPT_PAYLOAD_MISMATCH,
  ACCEPT_STATES,
  SimulatedAcceptCrash,
  isTerminalAcceptState,
  type AcceptPorts,
  type AcceptCrashPoint,
  type AcceptDraft,
  type AcceptFailure,
  type AcceptOperationRecord,
  type AcceptOutcome,
  type AcceptState,
  type DurableAcceptStore,
  type RecoverAcceptPorts,
  type RecoveryStats,
} from './durable/index.ts';

export {
  ReyBeamFaultSimulator,
  createSeededRng,
  simulateMessageBatch,
  DEFAULT_FAULT_SIM_CONFIG,
  REYBEAM_FAULT_PROBABILITY_SCALE,
  type ReyBeamFaultKind,
  type ReyBeamFaultSimulatorConfig,
  type ReyBeamFaultSimulatorRun,
  type ReyBeamSimulatedMessage,
} from './testing/fault-sim.ts';

export {
  CborDecodeError,
  type CborMap,
  type CborValue,
  cborMap,
  decodeCanonicalCbor,
  encodeCanonicalCbor,
} from './codec/cbor.ts';
export {
  COSE_ALG_A256GCM,
  COSE_ALG_CHACHA20_POLY1305,
  COSE_ALG_EDDSA,
  COSE_ALG_ES256,
  COSE_HEADER_ALG,
  COSE_HEADER_CRIT,
  CoseProfileError,
  REYBEAM_COSE_HEADER_DOMAIN_SEPARATOR,
  REYBEAM_COSE_HEADER_PROFILE_VERSION,
  REYBEAM_COSE_PROFILE,
  REYBEAM_COSE_PROFILE_VERSION,
  REYBEAM_DOMAIN_SEPARATOR,
  type CoseEncrypt0Parts,
  type CoseSign1Parts,
  type ReyBeamCoseProfile,
  type ReyBeamCosePurpose,
  type ReyBeamCoseStructure,
  buildReyBeamProtectedHeaders,
  decodeCoseEncrypt0,
  decodeCoseForPurpose,
  decodeCoseSign1,
  encodeCoseEncrypt0,
  encodeCoseSign1,
  selectCoseStructure,
} from './codec/cose-profile.ts';

