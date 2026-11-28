import { commitCanonical } from '../../hash.ts';

import { ATLAS_ATTESTATION_DOMAIN } from './constants.ts';
import { atlasSimulationHmacHex, atlasSimulationVerifyHmac } from './signing-simulation.ts';
import type { InstitutionAttestation, InstitutionAttestationCredential, InstitutionalStateCommitment } from './types.ts';

export type InstitutionSigningSecret = {
  readonly credentialId: string;
  readonly institutionId: string;
  readonly secretUtf8: string;
};

export function attestationMaterial(input: {
  readonly institutionId: string;
  readonly snapshotId: string;
  readonly commitmentHash: string;
  readonly credentialId: string;
  readonly signedAt: string;
}): string {
  return commitCanonical({
    domain: ATLAS_ATTESTATION_DOMAIN,
    institutionId: input.institutionId,
    snapshotId: input.snapshotId,
    commitmentHash: input.commitmentHash,
    credentialId: input.credentialId,
    signedAt: input.signedAt,
  });
}

export function signInstitutionAttestation(
  commitment: InstitutionalStateCommitment,
  credential: InstitutionAttestationCredential,
  signingSecret: InstitutionSigningSecret,
  signedAt: string,
): InstitutionAttestation {
  if (credential.institutionId !== commitment.institutionId) {
    throw new Error('credential institution mismatch');
  }
  if (signingSecret.institutionId !== commitment.institutionId) {
    throw new Error('signing secret institution mismatch');
  }
  if (credential.credentialId !== signingSecret.credentialId) {
    throw new Error('credential id mismatch for signing secret');
  }
  const material = attestationMaterial({
    institutionId: commitment.institutionId,
    snapshotId: commitment.snapshotId,
    commitmentHash: commitment.commitmentHash,
    credentialId: credential.credentialId,
    signedAt,
  });
  const signatureHex = atlasSimulationHmacHex(signingSecret.secretUtf8, material);
  return Object.freeze({
    attestationId: commitCanonical({ domain: `${ATLAS_ATTESTATION_DOMAIN}.id`, material }),
    institutionId: commitment.institutionId,
    snapshotId: commitment.snapshotId,
    commitmentHash: commitment.commitmentHash,
    credentialId: credential.credentialId,
    signedAt,
    signatureHex,
    algorithmId: commitment.commitmentAlgorithmId,
  });
}

export type AttestationVerificationInput = {
  readonly attestation: InstitutionAttestation;
  readonly credential: InstitutionAttestationCredential;
  readonly signingSecret: InstitutionSigningSecret;
  readonly nowUtc: string;
};

export function verifyInstitutionAttestation(input: AttestationVerificationInput): {
  readonly valid: boolean;
  readonly reasons: readonly string[];
} {
  const reasons: string[] = [];
  if (input.credential.revokedAt !== null) {
    reasons.push('CREDENTIAL_REVOKED');
  }
  if (Date.parse(input.nowUtc) > Date.parse(input.credential.expiresAt)) {
    reasons.push('CREDENTIAL_EXPIRED');
  }
  if (input.attestation.credentialId !== input.credential.credentialId) {
    reasons.push('CREDENTIAL_MISMATCH');
  }
  if (input.attestation.institutionId !== input.credential.institutionId) {
    reasons.push('INSTITUTION_MISMATCH');
  }
  const material = attestationMaterial({
    institutionId: input.attestation.institutionId,
    snapshotId: input.attestation.snapshotId,
    commitmentHash: input.attestation.commitmentHash,
    credentialId: input.attestation.credentialId,
    signedAt: input.attestation.signedAt,
  });
  const signatureValid = atlasSimulationVerifyHmac(
    input.signingSecret.secretUtf8,
    material,
    input.attestation.signatureHex,
  );
  if (!signatureValid) {
    reasons.push('SIGNATURE_INVALID');
  }
  return Object.freeze({
    valid: reasons.length === 0,
    reasons: Object.freeze(reasons),
  });
}

export function detectReplayedAttestation(
  attestations: readonly InstitutionAttestation[],
  candidate: InstitutionAttestation,
): boolean {
  return attestations.some(
    (row) =>
      row.attestationId !== candidate.attestationId &&
      row.institutionId === candidate.institutionId &&
      row.snapshotId === candidate.snapshotId &&
      row.signedAt === candidate.signedAt,
  );
}