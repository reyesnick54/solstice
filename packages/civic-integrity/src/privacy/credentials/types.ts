import type { UtcInstant } from '@solstice/domain';

import type { VerifierCredentialTier } from '../../verification/identity.ts';

export const CIP_BLIND_BBS_ISSUER_MODE = 'BLIND_BBS_PROVER_COMMITMENT' as const;
export type CivicBlindCredentialIssuerMode = typeof CIP_BLIND_BBS_ISSUER_MODE;

/** Public tier of the issuer's personhood check (disclosed in presentations). */
export type { VerifierCredentialTier };

export type BlindVerifierCredentialBodyV1 = Readonly<{
  readonly schemaVersion: 'cip.blind_verifier_credential.v1';
  readonly issuerId: string;
  readonly tier: VerifierCredentialTier;
  readonly validFromWeek: number;
  readonly validUntilWeek: number;
  /** Blind prover commitment; issuer never learns the holder secret (I3). */
  readonly proverCommitmentHex: string;
  /** BBS+ public key fingerprint for the issuer at issuance. */
  readonly issuerKeyFingerprint: string;
}>;

export type BlindVerifierCredentialV1 = BlindVerifierCredentialBodyV1 &
  Readonly<{
    readonly suiteId: 'bbs-2023-civic-integrity-v1';
    readonly signatureHex: string;
    readonly credentialDigest: string;
  }>;

export type BlindCredentialPresentationV1 = Readonly<{
  readonly schemaVersion: 'cip.blind_credential_presentation.v1';
  readonly credentialDigest: string;
  readonly disclosed: Readonly<{
    readonly tier: VerifierCredentialTier;
    readonly validFromWeek: number;
    readonly validUntilWeek: number;
    readonly issuerId: string;
    readonly proverCommitmentHex: string;
  }>;
  readonly proofHex: string;
}>;

export type CredentialRegistrationRefusal =
  | 'CREDENTIAL_EXPIRED'
  | 'CREDENTIAL_NOT_YET_VALID'
  | 'VALIDITY_SPAN_EXCEEDS_MAX_WEEKS'
  | 'ISSUER_NOT_REGISTERED'
  | 'ISSUER_EMERGENCY_REVOKED'
  | 'CREDENTIAL_SIGNATURE_INVALID'
  | 'PROVER_COMMITMENT_MISMATCH'
  | 'EPOCH_PSEUDONYM_MISMATCH'
  | 'DUPLICATE_EPOCH_PSEUDONYM';

export type CredentialRegistrationResult =
  | { readonly ok: true; readonly registration: import('../../verification/identity.ts').EpochVerifierRegistration }
  | { readonly ok: false; readonly code: CredentialRegistrationRefusal };

export type IssuerActiveForEpochInput = Readonly<{
  readonly issuerId: string;
  readonly epochId: string;
  /** First epoch id from which an emergency-removed issuer is rejected (exclusive of prior epochs). */
  readonly emergencyRevokedFromEpochId: string | null;
  readonly registry: import('../../verification/identity.ts').VerifierIssuerRegistry;
}>;