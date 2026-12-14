export {
  REYBEAM_AUTHENTICATED_ENVELOPE_SCHEMA_VERSION,
  REYBEAM_ENVELOPE_DIGEST_DOMAIN,
  asAuthenticatedOriginIdentity,
  asReyBeamObjectId,
  type AuthenticatedOriginIdentity,
  type ReyBeamAuthenticatedEnvelope,
  type ReyBeamEnvelopeAuthentication,
  type ReyBeamEnvelopeDigestScope,
  type ReyBeamEnvelopeIdentity,
  type ReyBeamObjectId,
  type ReyBeamObjectKey,
} from './object/types.ts';

export {
  ReyBeamEnvelopeDigestError,
  canonicalAuthenticatedEnvelopeJson,
  computeEnvelopeDigest,
  deriveEnvelopeIdentity,
  deriveReyBeamObjectKey,
  detectEnvelopeDigestConflict,
  envelopeDigestMaterial,
  objectKeyEquality,
} from './object/envelope-identity.ts';