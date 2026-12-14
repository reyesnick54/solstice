export const REYBEAM_AUTHENTICATED_ENVELOPE_SCHEMA_VERSION =
  'reybeam.authenticated-envelope.v0' as const;

export type AuthenticatedOriginIdentity = string & {
  readonly __reybeamAuthenticatedOriginIdentity: unique symbol;
};

export type ReyBeamObjectId = string & {
  readonly __reybeamObjectId: unique symbol;
};

export function asAuthenticatedOriginIdentity(value: string): AuthenticatedOriginIdentity {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new TypeError('authenticated origin identity is required');
  }
  return trimmed as AuthenticatedOriginIdentity;
}

export function asReyBeamObjectId(value: string): ReyBeamObjectId {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new TypeError('reybeam object id is required');
  }
  return trimmed as ReyBeamObjectId;
}

/**
 * Authentication material bound into the envelope digest. Origin identity is
 * only meaningful after authentication succeeds upstream.
 */
export type ReyBeamEnvelopeAuthentication = Readonly<{
  readonly originIdentity: AuthenticatedOriginIdentity;
  readonly proofType: string;
  readonly proof: string;
}>;

/**
 * Complete authenticated envelope for a ReyBeam object. Digest is computed
 * outside this structure — there is no envelope_digest field.
 */
export type ReyBeamAuthenticatedEnvelope = Readonly<{
  readonly schemaVersion: typeof REYBEAM_AUTHENTICATED_ENVELOPE_SCHEMA_VERSION;
  readonly objectId: ReyBeamObjectId;
  readonly payload: unknown;
  readonly authentication: ReyBeamEnvelopeAuthentication;
}>;

export type ReyBeamObjectKey = Readonly<{
  readonly originIdentity: AuthenticatedOriginIdentity;
  readonly objectId: ReyBeamObjectId;
}>;

export type ReyBeamEnvelopeIdentity = Readonly<{
  readonly objectKey: ReyBeamObjectKey;
  readonly envelopeDigest: string;
}>;

export const REYBEAM_ENVELOPE_DIGEST_DOMAIN = 'reybeam.authenticated-envelope.digest.v0' as const;

export type ReyBeamEnvelopeDigestScope = 'FULL_AUTHENTICATED_ENVELOPE' | 'PAYLOAD_ONLY';