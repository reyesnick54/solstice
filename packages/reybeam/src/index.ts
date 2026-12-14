/**
 * ReyBeam — offline messaging and transfer-proposal contracts (Wave 0).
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