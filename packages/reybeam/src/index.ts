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

export type ReyBeamWave = typeof REYBEAM_WAVE;

/** Compile-time product posture for Wave 1 (durable core; still no financial mutation). */
export type ReyBeamWave1Posture = {
  readonly wave: ReyBeamWave;
  readonly domainOnly: true;
  readonly durableEvidenceEnabled: true;
  readonly transportEnabled: false;
  readonly financialMutationEnabled: false;
  readonly liveConnectivity: false;
};

export function reybeamWave1Posture(): ReyBeamWave1Posture {
  return {
    wave: REYBEAM_WAVE,
    domainOnly: true,
    durableEvidenceEnabled: true,
    transportEnabled: false,
    financialMutationEnabled: false,
    liveConnectivity: false,
  };
}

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
  asReyBeamObjectId,
  asReyBeamObjectKey,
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

export {
  EVIDENCE_KIND_REYBEAM,
  REYBEAM_DURABLE_EVENT_KINDS,
  type ReyBeamDurableEventKind,
} from './durable/taxonomy.ts';
export type {
  ReyBeamDurableEvidencePort,
  ReyBeamDurableEvidenceRef,
  ReyBeamDurableEvidenceSealInput,
} from './durable/evidence-port.ts';
export {
  ReyBeamDurableEventRecorder,
  type ReyBeamDurableEventOutcome,
  type ReyBeamObjectAcceptedInput,
  type ReyBeamObjectExpiredInput,
  type ReyBeamObjectQuarantinedInput,
  type ReyBeamReceiptIssuedInput,
} from './durable/recorder.ts';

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
