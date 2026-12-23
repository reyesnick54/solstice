import type { BlindCredentialPresentationV1, BlindVerifierCredentialV1 } from './types.ts';

/** Full disclosure presentation for registration (tier and validity are public by design). */
export function fullDisclosurePresentation(credential: BlindVerifierCredentialV1): BlindCredentialPresentationV1 {
  return Object.freeze({
    schemaVersion: 'cip.blind_credential_presentation.v1',
    credentialDigest: credential.credentialDigest,
    disclosed: Object.freeze({
      tier: credential.tier,
      validFromWeek: credential.validFromWeek,
      validUntilWeek: credential.validUntilWeek,
      issuerId: credential.issuerId,
      proverCommitmentHex: credential.proverCommitmentHex,
    }),
    proofHex: credential.signatureHex,
  });
}