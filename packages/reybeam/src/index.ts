/**
 * ReyBeam — offline messaging and transfer-proposal contracts (Wave 1 durable core).
 * Does not move money, open accounts, post journals, or open network transports.
 */

export * from './object/index.ts';
export * from './wire/index.ts';
export * from './durable/index.ts';
export * from './messaging/index.ts';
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

export const REYBEAM_WAVE = 5 as const;

/** Wave 5 experience read projections (simulation). */
export const REYBEAM_EXPERIENCE_WAVE = 5 as const;

/** Wave 5 API command surface (simulation; gateway transport lives in services). */
export const REYBEAM_API_WAVE = 5 as const;

/** Wave 1 durable inbox / receipt / crash-recovery core (domain-only). */
export const REYBEAM_DURABLE_CORE_WAVE = 1 as const;

/** Wave 3 borrowed-link transport conformance and release gates (simulation only). */
export const REYBEAM_TRANSPORT_WAVE = 3 as const;

/** Wave 4 messaging: mailbox, contacts, threading, federation, abuse controls, consent gate, request-money types, notify, conformance, release gates, and E2E flow (settlement on Wave 2; simulation). */
export const REYBEAM_MESSAGING_WAVE = 4 as const;

/** Wave 5 API wiring harness: offline gateway telemetry, full-stack conformance, and master release gate (simulation only). */
export const REYBEAM_FULL_STACK_WAVE = 5 as const;

/** Wave 5 API wiring, observability, health, and ops hardening (simulation). */
export const REYBEAM_OBSERVABILITY_WAVE = 5 as const;

/** Wave 5 HTTP command API contracts (domain handlers; no live transport). */
export const REYBEAM_COMMAND_WAVE = 5 as const;

/** Wave 5 API gateway: infrastructure auth, agent-capability tokens, and rate limits (simulation). */
export const REYBEAM_GATEWAY_WAVE = 5 as const;

/** Wave 5 ops: runbooks, DR drill, independent kill switches, reconciliation, and auditor evidence export (simulation). */
export const REYBEAM_OPS_WAVE = 5 as const;

export type ReyBeamWave = typeof REYBEAM_WAVE;

/** Compile-time product posture for Wave 1 (durable core + relational ports; still no financial mutation). */
export type ReyBeamWave1Posture = {
  readonly wave: 1;
  readonly domainOnly: true;
  readonly durableEvidenceEnabled: true;
  readonly durableCoreEnabled: true;
  readonly transportEnabled: false;
  readonly financialMutationEnabled: false;
  readonly liveConnectivity: false;
};

export function reybeamWave1Posture(): ReyBeamWave1Posture {
  return {
    wave: 1,
    domainOnly: true,
    durableEvidenceEnabled: true,
    durableCoreEnabled: true,
    transportEnabled: false,
    financialMutationEnabled: false,
    liveConnectivity: false,
  };
}

export type ReyBeamWave3Posture = {
  readonly wave: typeof REYBEAM_TRANSPORT_WAVE;
  readonly domainOnly: true;
  readonly durableEvidenceEnabled: true;
  readonly durableCoreEnabled: true;
  readonly transportEnabled: true;
  readonly financialMutationEnabled: false;
  readonly liveConnectivity: false;
};

export function reybeamWave3Posture(): ReyBeamWave3Posture {
  return {
    wave: REYBEAM_TRANSPORT_WAVE,
    domainOnly: true,
    durableEvidenceEnabled: true,
    durableCoreEnabled: true,
    transportEnabled: true,
    financialMutationEnabled: false,
    liveConnectivity: false,
  };
}

export type ReyBeamWave4Posture = {
  readonly wave: typeof REYBEAM_MESSAGING_WAVE;
  readonly domainOnly: true;
  readonly durableEvidenceEnabled: true;
  readonly durableCoreEnabled: true;
  readonly transportEnabled: true;
  readonly messagingFlowEnabled: true;
  readonly financialMutationEnabled: false;
  readonly liveConnectivity: false;
};

export function reybeamWave4Posture(): ReyBeamWave4Posture {
  return {
    wave: REYBEAM_MESSAGING_WAVE,
    domainOnly: true,
    durableEvidenceEnabled: true,
    durableCoreEnabled: true,
    transportEnabled: true,
    messagingFlowEnabled: true,
    financialMutationEnabled: false,
    liveConnectivity: false,
  };
}

export type ReyBeamWave5Posture = {
  readonly wave: typeof REYBEAM_FULL_STACK_WAVE;
  readonly domainOnly: true;
  readonly durableEvidenceEnabled: true;
  readonly durableCoreEnabled: true;
  readonly transportEnabled: true;
  readonly messagingFlowEnabled: true;
  readonly fullStackConformanceEnabled: true;
  readonly observabilityEnabled: true;
  readonly commandApiEnabled: true;
  readonly experienceReadEnabled: true;
  readonly opsRunbooksEnabled: true;
  readonly gatewayEnforcementEnabled: true;
  readonly infrastructureKillSwitchesEnabled: true;
  readonly auditorEvidenceExportEnabled: true;
  readonly financialMutationEnabled: false;
  readonly liveConnectivity: false;
};

export function reybeamWave5Posture(): ReyBeamWave5Posture {
  return Object.freeze({
    wave: REYBEAM_FULL_STACK_WAVE,
    domainOnly: true,
    durableEvidenceEnabled: true,
    durableCoreEnabled: true,
    transportEnabled: true,
    messagingFlowEnabled: true,
    fullStackConformanceEnabled: true,
    observabilityEnabled: true,
    commandApiEnabled: true,
    experienceReadEnabled: true,
    opsRunbooksEnabled: true,
    gatewayEnforcementEnabled: true,
    infrastructureKillSwitchesEnabled: true,
    auditorEvidenceExportEnabled: true,
    financialMutationEnabled: false,
    liveConnectivity: false,
  });
}

export * from './experience/index.ts';
export * from './policy/index.ts';
export * from './wave5/index.ts';
/** Alias for {@link reybeamWave1Posture}. */
export const reybeamWavePosture = reybeamWave1Posture;

/** @deprecated Use {@link reybeamWave1Posture}. */
export type ReyBeamWave0Posture = ReyBeamWave1Posture;

/** @deprecated Use {@link reybeamWave1Posture}. */
export function reybeamWave0Posture(): ReyBeamWave1Posture {
  return reybeamWave1Posture();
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

export {
  REYBEAM_GATEWAY_ACTIONS,
  REYBEAM_GATEWAY_REFUSAL_CODES,
  REYBEAM_AGENT_CAPABILITY_TOKEN_VERSION,
  MemoryReyBeamGatewayRateLimiter,
  ReyBeamGatewayKillSwitch,
  evaluateReyBeamGatewayAdmission,
  issueReyBeamAgentCapabilityToken,
  issueReyBeamAgentCapabilityTokenForTests,
  encodeReyBeamAgentCapabilityTokenForHeader,
  verifyReyBeamDeviceBinding,
  isReyBeamGatewayAction,
  type ReyBeamGatewayAction,
  type ReyBeamGatewayAdmissionInput,
  type ReyBeamGatewayAdmissionSuccess,
  type ReyBeamGatewayAuthFacts,
  type ReyBeamGatewayKillSwitchPort,
  type ReyBeamGatewayRateLimiter,
  type ReyBeamGatewayRefusal,
  type ReyBeamGatewayRefusalCode,
  type ReyBeamAgentCapabilityToken,
} from './gateway/index.ts';

export * from './ops/index.ts';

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
  ReyBeamNodeId,
  ReyBeamObjectKey as ReyBeamTransportObjectKey,
  ReyBeamObjectId as ReyBeamTransportObjectId,
  ReyBeamTransportProfile,
} from './ids.ts';
export {
  asReyBeamAttemptId,
  asReyBeamBundleId,
  asReyBeamDomain,
  asReyBeamEnvelopeDigest,
  asReyBeamNodeId,
  asReyBeamObjectId,
  asReyBeamObjectKey,
  asReyBeamObjectId as asReyBeamTransportObjectId,
  asReyBeamObjectKey as asReyBeamTransportObjectKey,
  asReyBeamTransportProfile,
} from './ids.ts';

export * from './transport/index.ts';

export {
  REYBEAM_AUDITOR_EVIDENCE_EXPORT_FORMAT_VERSION,
  asReyBeamEvidenceVaultReadPort,
  buildReyBeamTransferEvidenceIndex,
  exportTransferEvidenceForAuditor,
  reconstructTransferPcfeChain,
  resolveEvidenceIdsByCustomer,
  resolveEvidenceIdsByJurisdiction,
  resolveEvidenceIdsByPolicyVersion,
  resolveEvidenceIdsByTransaction,
  type ProofCarryingFinancialEvent,
  type ReyBeamAuditorEvidenceExport,
  type ReyBeamEvidenceIndexKeys,
  type ReyBeamEvidenceVaultReadPort,
  type ReyBeamTransferEvidenceAnchor,
  type ReyBeamTransferEvidenceIndex,
  type ReyBeamWormEvidenceRecord,
} from './ops/evidence-export/public.ts';

export {
  REYBEAM_KERNEL_DECISIONS_THAT_SETTLE_NOTHING,
  REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID,
  REYBEAM_WAVE2_SETTLEMENT_STEPS,
  isCanonicalWave2SettlementPathId,
  kernelDecisionSettlesNothing,
  validateWave2SettlementAttempt,
  type ReyBeamKernelDecisionThatSettlesNothing,
  type ReyBeamSettlementPathViolation,
  type ReyBeamSettlementPathViolationCode,
  type ReyBeamWave2CanonicalSettlementPathId,
  type ReyBeamWave2KernelDecision,
  type ReyBeamWave2SettlementAttempt,
  type ReyBeamWave2SettlementStep,
} from './settlement/wave2-path.ts';

export {
  createBleTransportSimulator,
  createLinkedBleTransportPair,
  type BleTransportSimulatorOptions,
} from './testing/ble-simulator.ts';

export {
  createMessagingSimulator,
  digestOnlyGlobalObservation,
  emptyApprovedSenderRegistry,
  plaintextBytesForReleaseGateFixture,
  type ReyBeamMessagingSimulatorOptions,
} from './testing/messaging-simulator.ts';

export {
  addRouteHint,
  applyTransitObservation,
  createTransportAttempt,
  transitPatchDisjointFromImmutable,
} from './transport/transport-attempt.ts';
export {
  TRANSPORT_MILESTONE_RECEIPT_SCOPES,
  TRANSPORT_ONLY_FORBIDDEN_RECEIPT_SCOPES,
  TRANSPORT_STORAGE_MILESTONES,
  advanceReceiptOnTransportMilestone,
  emptyTransportReceiptAdvanceState,
  isPureTransportReceiptScope,
  issuerKindForTransportMilestone,
  receiptScopeForTransportMilestone,
  transportMilestoneForReceiptScope,
  transportMilestoneRank,
  type AdvanceTransportReceiptInput,
  type ReceiptAdvanceFailure,
  type TransportMilestoneReceiptScope,
  type TransportReceiptAdvanceOutcome,
  type TransportReceiptAdvanceState,
  type TransportStorageMilestone,
} from './transport/receipt-advance.ts';

export {
  REYBEAM_TRANSPORT_FRAME_FORMAT_VERSION,
  ReyBeamTransportFrameError,
  buildTransportFrameCoseSign1,
  buildTransportFrameSign1Payload,
  coseSign1ToBeSigned,
  decodeReyBeamTransportFrame,
  decodeTransportFrameHeaderMap,
  encodeReyBeamTransportFrame,
  encodeTransportFrameHeaderMap,
  extractReyBeamTransportFrameRouting,
  verifyReyBeamTransportFrameCoseBinding,
  verifyReyBeamTransportFrameSignature,
  type ReyBeamTransportFrame,
  type ReyBeamTransportFrameHeader,
  type ReyBeamTransportFrameMaterial,
  type ReyBeamTransportFrameSigner,
  type ReyBeamTransportFrameVerifier,
} from './transport/cose-transport-frame.ts';

export type { RelayDelegation, RelayDelegationInput } from './transport/relay-delegation.ts';
export {
  createRelayDelegation,
  consumeRelayHop,
  partitionHopAllowed,
} from './transport/relay-delegation.ts';
export type { ReyBeamRelayObjectFrame, ReyBeamRelayObjectFrameIdentity } from './transport/relay-frame.ts';
export { relayFrameIdentity, withRelayHop } from './transport/relay-frame.ts';
export type {
  ReyBeamRelayFragment,
  ReyBeamFragmentReassembly,
} from './transport/fragmentation.ts';
export {
  fragmentRelayObject,
  beginFragmentReassembly,
  absorbRelayFragment,
  reassembledRelayObject,
} from './transport/fragmentation.ts';
export { stableRelayObjectBytes, verifyRelayObjectBytes } from './transport/relay-serialize.ts';
export type {
  ReyBeamOfflineSettlementRequest,
  ReyBeamOfflineSettlementResult,
  ReyBeamSettlementPort,
} from './transport/settlement-port.ts';
export type {
  ReyBeamRelayMeshNodeId,
  ReyBeamRelayMeshNodeView,
  ReyBeamRelayDeliveryState,
  ReyBeamRelayMeshPort,
} from './transport/relay-mesh-port.ts';
export { asReyBeamRelayMeshNodeId } from './transport/relay-mesh-port.ts';
export {
  reconcileScopedReceiptBacklog,
  settlementOutcomesEqual,
} from './transport/reconcile-receipts.ts';
export type {
  ReyBeamRelayPaymentInput,
  ReyBeamRelayPaymentOutcome,
  ReyBeamRelayStampFactory,
} from './transport/relay-chain.ts';
export { ReyBeamRelayChain, defaultRelayDelegation } from './transport/relay-chain.ts';
export {
  SimRelayMesh,
  asSimRelayNodeId,
  domainForSimNode,
  type SimRelayNodeConfig,
  type SimRelayMeshConfig,
  type SimRelayMeshEdge,
  type SimRelayDeliveryState,
} from './testing/sim-relay-mesh.ts';

export type {
  NonParticipatingDevice,
  ParticipatingReyBeamNode,
  RelayDropReason,
  RelayFrameCarryAuthorization,
  RelayPolicyDrop,
  RelayPolicyForward,
  RelayPolicyOutcome,
  ReyBeamLocalParticipation,
  ReyBeamOpaqueRelayPayload,
  ReyBeamRelayFrame,
  ReyBeamRelayHopDelegation,
} from './transport/relay-policy.ts';
export {
  RELAY_DROP_REASONS,
  evaluateRelayPolicy,
  isParticipatingReyBeamNode,
  participationGate,
} from './transport/relay-policy.ts';

export type {
  ReyBeamBorrowedLinkForwardFrame,
  ReyBeamBorrowedLinkRelayForwarded,
  ReyBeamBorrowedLinkRelayInput,
  ReyBeamBorrowedLinkRelayOutcome,
  ReyBeamBorrowedLinkRelayRejected,
  ReyBeamBorrowedLinkRelaySettlementRefused,
  ReyBeamBorrowedLinkRelaySettled,
  ReyBeamConnectivityState,
  ReyBeamParticipatingRelayNode,
} from './transport/borrowed-link.ts';
export { processBorrowedLinkRelay } from './transport/borrowed-link.ts';

export type {
  ReyBeamAuthorityVerification,
  ReyBeamJournalPosted,
  ReyBeamKernelSettlementDecision,
  ReyBeamOfflineSettlementContext,
  ReyBeamOfflineTransferActionIntent,
  ReyBeamOfflineTransferSettlementFacts,
  ReyBeamOfflineTransferSettlementPayload,
  ReyBeamOfflineTransferSettlementPorts,
  ReyBeamOfflineTransferSettlementRefusal,
  ReyBeamOfflineTransferSettlementResult,
  ReyBeamOfflineTransferSettlementSettled,
  ReyBeamRecordedExecutionAuthority,
  ReyBeamSettlementDecisionStatus,
} from './settlement/offline-transfer.ts';
export {
  REYBEAM_OFFLINE_SETTLEMENT_PHASES,
  type ReyBeamOfflineSettlementPhase,
  type ReyBeamOfflineSettlementPhaseEvent,
  type ReyBeamOfflineTransferSettlementObservability,
} from './settlement/offline-transfer.ts';

export {
  REYBEAM_NON_SETTLING_DECISION_STATUSES,
  REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
  asSettlementRequestedAt,
  materializeOfflineTransferSettlementIntent,
  settleOfflineTransferThroughKernel,
  settlementDecisionSettles,
  verifyOfflineSettlementStamp,
  offlineTransferExecutionAuthorityScope,
} from './settlement/offline-transfer.ts';

export type { ReyBeamRelayDelegation } from './settlement/relay-delegation.ts';
export {
  consumeRelayHop as consumeBorrowedLinkRelayHop,
  createRelayDelegation as createBorrowedLinkRelayDelegation,
  isRelayHopBudgetExhausted as isBorrowedLinkRelayHopBudgetExhausted,
  relayHopsRemaining as borrowedLinkRelayHopsRemaining,
} from './settlement/relay-delegation.ts';

export type { ReyBeamSettlementStamp, ReyBeamSettlementStampMaterial } from './settlement/settlement-stamp.ts';
export {
  REYBEAM_SETTLEMENT_STAMP_VERSION,
  signSettlementStamp,
  verifySettlementStampSignature,
} from './settlement/settlement-stamp.ts';

export type {
  OpenReyBeamTransportSessionInput,
  ReyBeamFramedObject,
  ReyBeamTransportCloseSessionResult,
  ReyBeamTransportFailure,
  ReyBeamTransportFailureCode,
  ReyBeamTransportLinkState,
  ReyBeamTransportOpenSessionResult,
  ReyBeamTransportPeer,
  ReyBeamTransportPeerId,
  ReyBeamTransportPort,
  ReyBeamTransportReceiveInput,
  ReyBeamTransportReceiveResult,
  ReyBeamTransportSendInput,
  ReyBeamTransportSendResult,
  ReyBeamTransportSession,
  ReyBeamTransportSessionId,
} from './transport/transport-port.ts';
export {
  REYBEAM_TRANSPORT_LINK_STATES,
  asReyBeamTransportPeerId,
  asReyBeamTransportSessionId,
  bindReyBeamTransportPort,
  framedObjectIdentity,
  freezeReyBeamFramedObject,
  isReyBeamTransportLinkState,
  receiveEmptyFailure,
  transportFailure,
} from './transport/transport-port.ts';
export type {
  ReyBeamTransportConformanceCheck,
  ReyBeamTransportConformanceCheckId,
  ReyBeamTransportConformanceReport,
  RunReyBeamTransportConformanceInput,
} from './transport/transport-conformance.ts';
export {
  REYBEAM_TRANSPORT_CONFORMANCE_CHECK_IDS,
  runReyBeamTransportConformanceSuite,
} from './transport/transport-conformance.ts';
export type {
  DeliverBundleToPeerIngressInput,
  DeliverBundleToPeerIngressOutcome,
  EnqueueBundleWhenNoPathInput,
  EnqueueBundleWhenNoPathOutcome,
  ForwardBundleDeliveryOutcome,
  ForwardQueuedBundlesOnContactResult,
  ReyBeamTransportPathState,
} from './transport/store-and-forward.ts';
export {
  deliverBundleToPeerIngress,
  enqueueBundleWhenNoPath,
  forwardQueuedBundlesOnContact,
  isBundleTransportExpired,
} from './transport/store-and-forward.ts';

export type {
  FragmentableTransportObject,
  FragmentReassemblyBuffer,
  IngestFragmentOutcome,
  LinkMtuConfig,
  ReassembledTransportObject,
  ReassemblyOutcome,
  ReyBeamTransportFragment,
} from './transport/fragment.ts';
export {
  REYBEAM_FRAGMENT_AUTHENTICATOR_DOMAIN,
  REYBEAM_FRAGMENT_SCHEMA_VERSION,
  ReyBeamFragmentError,
  createFragmentReassemblyBuffer,
  decodeTransportFragment,
  encodeTransportFragment,
  envelopeBytesFromAuthenticatedEnvelope,
  fragmentTransportObject,
  ingestTransportFragment,
  missingTransportFragmentIndices,
  reassembleTransportFragments,
  tryReassembleTransportObject,
  verifyObjectBytesAgainstEnvelopeDigest,
} from './transport/fragment.ts';

export type {
  ReyBeamMeshDeliveryKind,
  ReyBeamMeshRelayFrame,
  ReyBeamMeshRelayFrameInput,
} from './transport/transport-relay-frame.ts';
export {
  REYBEAM_RELAY_HOP_LIMIT,
  advanceRelayHop,
  buildObjectExchangeRelayFrame,
  createMeshRelayFrame,
  meshRelayIdentityUnchanged,
} from './transport/transport-relay-frame.ts';

export type {
  LifetimeDecision,
  LifetimeOperation,
  LifetimeRejectionCode,
  RecordTransportObservationResult,
  ReyBeamLifetimeObject,
} from './durable/lifetime.ts';
export {
  createReyBeamLifetimeObject,
  earlierApplicationDeadline,
  effectiveApplicationDeadline,
  evaluateLifetimeGate,
  isApplicationLifetimeExpired,
  isTransportLifetimeExpired,
  propagateApplicationExpiryToDependent,
  recordTransportObservation,
  validateDependentApplicationLifetime,
} from './durable/lifetime.ts';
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
  withIdempotentObjectDeliveryAsync,
} from './durable/dedup.ts';

export {
  createReyBeamOfflineReservePurse,
  offlineReserveConservationHolds,
  type ReyBeamOfflineReserveAllocateOutcome,
  type ReyBeamOfflineReservePurse,
  type ReyBeamOfflineReservePurseSnapshot,
} from './offline-reserve/index.ts';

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
  EVIDENCE_KIND_REYBEAM,
  REYBEAM_DURABLE_EVENT_KINDS,
  ReyBeamDurableEventRecorder,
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
  type ReyBeamDurableEventKind,
  type ReyBeamDurableEventOutcome,
  type ReyBeamDurableEvidencePort,
  type ReyBeamDurableEvidenceRef,
  type ReyBeamDurableEvidenceSealInput,
  type ReyBeamInboxRecord,
  type ReyBeamObjectAcceptedInput,
  type ReyBeamObjectDurableState,
  type ReyBeamObjectExpiredInput,
  type ReyBeamObjectLifecycle,
  type ReyBeamObjectQuarantinedInput,
  type ReyBeamReceiptIssuedInput,
  type ReyBeamWave1InvariantId,
  type ReyBeamWave1InvariantResult,
  type UncommittedDurableAccept,
  acceptReyBeamObject,
  acceptInboundReceipt,
  acceptPayloadMismatchError,
  MemoryReyBeamAtomicAcceptStore,
  MemoryReyBeamDurableStore,
  ReyBeamAcceptWriteError,
  resumeAcceptOperation,
  runReyBeamAtomicAcceptTransaction,
  runReyBeamStoreTransaction,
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
  type AcceptReyBeamObjectInput,
  type ReyBeamAcceptDedupEntry,
  type ReyBeamAcceptInboxCommit,
  type ReyBeamAcceptPendingReceipt,
  type ReyBeamAcceptPortSnapshot,
  type ReyBeamAcceptWriteStep,
  type ReyBeamAtomicAcceptStorePorts,
  type ReyBeamAtomicAcceptTransaction,
  type ReyBeamDurableStorePorts,
  type ReyBeamStoreTransaction,
} from './durable/index.ts';

export {
  InMemoryDedupIndex,
  InMemoryInboxStore,
  InMemoryOutboxStore,
  InMemoryPendingReceiptStore,
  InMemoryQuarantineStore,
  asReyBeamDurablePorts,
  createInMemoryReyBeamDurableStores,
  type DedupIndex,
  type InboxStore,
  type InMemoryReyBeamDurableStores,
  type OutboxStore,
  type PendingReceiptStore,
  type QuarantineStore,
  type ReyBeamDedupRecord,
  type ReyBeamDurablePorts,
  type ReyBeamEnvelopeIdentity,
  type ReyBeamInboxEntry,
  type ReyBeamObject,
  type ReyBeamOutboxEntry,
  type ReyBeamQuarantineEntry,
  type ReyBeamQuarantineReasonCode,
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
  checkReyBeamLedgerMonotonic,
  createFaultInjectingCommandIdempotencyStore,
  wrapSettlementPortsWithPhaseFault,
  type ReyBeamFaultInjectingIdempotencyStore,
  type ReyBeamLedgerJournalListPort,
  type ReyBeamLedgerMonotonicCheck,
  type ReyBeamSettlementFaultPhase,
} from './testing/mid-flow-fault.ts';
export {
  createInMemoryReyBeamTransportAdapter,
  createInMemoryReyBeamTransportBus,
  createPairedInMemoryReyBeamTransportAdapters,
  type InMemoryReyBeamTransportAdapterOptions,
  type PairedInMemoryReyBeamTransportAdapters,
} from './testing/in-memory-transport-adapter.ts';

export {
  REYBEAM_NOTIFICATION_MILESTONES,
  alertContainsForbiddenContent,
  asReyBeamNotificationAlertId,
  assertReyBeamAlertContentPolicy,
  bindReyBeamNotifyPort,
  buildPolicyPermittedAlertContent,
  createInMemoryReyBeamNotificationDedupStore,
  deterministicNotificationAlertId,
  isReyBeamNotificationMilestone,
  milestoneDedupKey,
  notificationAlertContentBlob,
  notifyDeliverFailure,
  raiseMilestoneNotification,
  type InMemoryReyBeamNotificationDedupSnapshot,
  type InMemoryReyBeamNotificationDedupStore,
  type RaiseMilestoneNotificationOutcome,
  type ResolveReyBeamNotificationAlertId,
  type ReyBeamNotificationAlert,
  type ReyBeamNotificationAlertId,
  type ReyBeamNotificationDedupStore,
  type ReyBeamNotificationMilestone,
  type ReyBeamNotificationMilestoneEvent,
  type ReyBeamNotifyDeliverFailure,
  type ReyBeamNotifyDeliverResult,
  type ReyBeamNotifyDeliverSuccess,
  type ReyBeamNotifyPort,
  type ReyBeamPolicyPermittedAlertContent,
} from './messaging/notify-port.ts';

export {
  REYBEAM_WAVE_5_COMMAND_API,
  executeReyBeamCommand,
  executeReyBeamCommandAsync,
  isMoneyMovingReyBeamCommand,
  asCommandDeadline,
  createInMemoryReyBeamCommandIdempotencyStore,
  commandRequestFingerprint,
  REYBEAM_COMMAND_IDEMPOTENCY_PENDING,
  isReyBeamCommandIdempotencyPending,
  type ReyBeamCommandName,
  type ReyBeamCommandInput,
  type ReyBeamCommandOutcome,
  type ReyBeamCommandDependencies,
  type ReyBeamCommandIdempotencyStore,
} from './api/index.ts';

export {
  createSimReyBeamNotifyAdapter,
  simNotificationAlertIdForEvent,
  type CreateSimReyBeamNotifyAdapterOptions,
  type SimReyBeamNotifyAdapter,
} from './testing/sim-notify-adapter.ts';

export {
  ReyBeamBleMeshSimulator,
  buildObjectExchangeFrame,
  createBleMeshReyBeamTransportAdapter,
  DEFAULT_BLE_MESH_SIM_CONFIG,
  digestBleSimTrace,
  type BleMeshReyBeamTransportAdapterOptions,
  type ReyBeamBleLinkSpec,
  type ReyBeamBleMeshSimulatorConfig,
  type ReyBeamBleNodeRole,
  type ReyBeamBlePartitionSpec,
  type ReyBeamBleSimEvent,
  type ReyBeamBleSimEventKind,
  type ReyBeamMeshRelayInbound,
  type ReyBeamMeshSendOutcome,
} from './testing/ble-sim.ts';

export * from './observability/index.ts';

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

