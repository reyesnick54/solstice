export {
  REYBEAM_TRANSPORT_FRAME_SCHEMA_VERSION,
  decodeTransportWireFrame,
  encodeTransportWireFrame,
  framesShareObjectIdentity,
  type EncodedTransportFrame,
  type TransportWireFrame,
} from './frame.ts';
export type {
  ReyBeamBorrowedLinkTransportAdapterKind,
  ReyBeamBorrowedLinkTransportAdapterMetadata,
  ReyBeamBorrowedLinkTransportPort,
  TransportTransmitOutcome,
} from './port.ts';
export {
  computeFragmentPayloadDigest,
  fragmentTransportObject,
  reassembleTransportFragments,
  type FragmentableTransportObject,
  type FragmentSet,
  type ReassemblyFailure,
  type ReassemblyResult,
  type TransportFragmentFrameTemplate,
} from './fragmentation.ts';
export {
  applyRelayHop,
  evaluateBorrowedLinkRelayPolicy,
  type RelayPolicyDecision,
  type ReyBeamRelayDelegation,
  type ReyBeamRelayNodePosture,
} from './relay.ts';
export {
  advanceTransportReceiptScope,
  assertMonotonicTransportScopeAdvance,
  nextTransportReceiptScope,
  transportScopeRank,
  type TransportScopeAdvancement,
} from './scope-advancement.ts';
export {
  REYBEAM_TRANSPORT_CONFORMANCE_QUALIFIED,
  runReyBeamBorrowedLinkTransportConformanceSuite,
  type TransportConformanceCaseId,
  type TransportConformanceCaseResult,
  type TransportConformanceSuiteResult,
} from './conformance-suite.ts';
export {
  REYBEAM_WAVE3_RELEASE_GATE_MARKER,
  evaluateReyBeamWave3ReleaseGate,
  syntheticWave3ReleaseGateBaseline,
  type ReyBeamRelayEventRecord,
  type ReyBeamWave3ReleaseGateInput,
  type ReyBeamWave3ReleaseGateResult,
  type ReyBeamWave3ReleaseGateViolation,
  type ReyBeamWave3ReleaseGateViolationCode,
} from './release-gate.ts';
export {
  addRouteHint,
  applyTransitObservation,
  createTransportAttempt,
  transitPatchDisjointFromImmutable,
  type CreateTransportAttemptInput,
  type DurableHandoffState,
  type FragmentProgress,
  type NextContactHint,
  type RemainingLifetimeBound,
  type TransitObservationPatch,
  type TransportAttempt,
  type TransportOnlyUpdate,
  type TransportRetries,
} from './transport-attempt.ts';