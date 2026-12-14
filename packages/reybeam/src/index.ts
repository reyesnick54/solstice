/**
 * ReyBeam — offline messaging and transfer-proposal contracts (Wave 0).
 * Does not move money, open accounts, post journals, or open network transports.
 */

export * from './object/index.ts';
export * from './wire/index.ts';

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