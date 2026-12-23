/**
 * Blind BBS verifier credentials (Wave 7). Issuance transcripts never carry ballot fields.
 */

import {
  skyreyBbsDerivePresentation,
  skyreyBbsGenerateKeyPair,
  skyreyBbsMessageFromHexDigest,
  skyreyBbsSignCredential,
  skyreyBbsVerifyCredential,
  skyreyBbsVerifyPresentation,
} from '@solstice/security';

import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';
import {
  epochPseudonym,
  recordPseudonym,
  VERIFIER_CREDENTIAL_ISSUER_MODE_SIMULATION_LINKABLE,
  verifierPseudonymFromSecret,
  type VerifierCredentialTier,
} from '../verification/identity.ts';

export const VERIFIER_CREDENTIAL_ISSUER_MODE_BLIND_BBS = 'BLIND_BBS' as const;
export type VerifierCredentialIssuerModeBlind =
  | typeof VERIFIER_CREDENTIAL_ISSUER_MODE_SIMULATION_LINKABLE
  | typeof VERIFIER_CREDENTIAL_ISSUER_MODE_BLIND_BBS;

export type BlindIssuanceCommitment = Readonly<{
  readonly commitmentHex: string;
  readonly blindDigestHex: string;
}>;

export function blindIssuanceCommitmentFromSecret(secret: Uint8Array): BlindIssuanceCommitment {
  const pseudonym = verifierPseudonymFromSecret(secret);
  const commitmentHex = civicDomainDigest('sunrey/civic/blind_issuance_commitment/v1', secret);
  const blindDigestHex = civicRecordDigest('sunrey/civic/blind_issuance_blind/v1', {
    commitmentHex,
    pseudonym,
  });
  return Object.freeze({ commitmentHex, blindDigestHex });
}

export type SkyreyBlindBbsCredentialArtifact = Readonly<{
  readonly mode: typeof VERIFIER_CREDENTIAL_ISSUER_MODE_BLIND_BBS;
  readonly issuerPublicKey: Uint8Array;
  readonly credentialDigest: string;
  readonly pseudonym: string;
  readonly recordPseudonym: string;
  readonly tier: VerifierCredentialTier;
  readonly signature: Uint8Array;
}>;

export async function issueBlindBbsCredential(input: Readonly<{
  readonly issuerKeySeed: Uint8Array;
  readonly verifierSecret: Uint8Array;
  readonly issuerId: string;
  readonly tier: VerifierCredentialTier;
  readonly validFromUtc: string;
  readonly validUntilUtc: string;
}>): Promise<SkyreyBlindBbsCredentialArtifact> {
  const commitment = blindIssuanceCommitmentFromSecret(input.verifierSecret);
  const pseudonym = verifierPseudonymFromSecret(input.verifierSecret);
  const keyPair = await skyreyBbsGenerateKeyPair(input.issuerKeySeed);
  const messages = [
    skyreyBbsMessageFromHexDigest(commitment.commitmentHex),
    skyreyBbsMessageFromHexDigest(
      civicRecordDigest('sunrey/civic/verifier_credential/v1', {
        schemaVersion: 'cip.verifier_credential.v1',
        pseudonym,
        issuerId: input.issuerId,
        tier: input.tier,
        validFromUtc: input.validFromUtc,
        validUntilUtc: input.validUntilUtc,
      }),
    ),
  ];
  const signature = await skyreyBbsSignCredential({ keyPair, attributeMessages: messages });
  const credentialDigest = civicRecordDigest('sunrey/civic/blind_bbs_credential/v1', {
    issuerId: input.issuerId,
    commitmentHex: commitment.commitmentHex,
    tier: input.tier,
  });
  return Object.freeze({
    mode: VERIFIER_CREDENTIAL_ISSUER_MODE_BLIND_BBS,
    issuerPublicKey: keyPair.publicKey,
    credentialDigest,
    pseudonym,
    recordPseudonym: recordPseudonym(pseudonym),
    tier: input.tier,
    signature,
  });
}

export async function presentBlindBbsCredential(input: Readonly<{
  readonly artifact: SkyreyBlindBbsCredentialArtifact;
  readonly verifierSecret: Uint8Array;
  readonly issuerId: string;
  readonly tier: VerifierCredentialTier;
  readonly validFromUtc: string;
  readonly validUntilUtc: string;
}>): Promise<Readonly<{ readonly proof: Uint8Array; readonly disclosedPseudonym: string }>> {
  const commitment = blindIssuanceCommitmentFromSecret(input.verifierSecret);
  const pseudonym = verifierPseudonymFromSecret(input.verifierSecret);
  const messages = [
    skyreyBbsMessageFromHexDigest(commitment.commitmentHex),
    skyreyBbsMessageFromHexDigest(
      civicRecordDigest('sunrey/civic/verifier_credential/v1', {
        schemaVersion: 'cip.verifier_credential.v1',
        pseudonym,
        issuerId: input.issuerId,
        tier: input.tier,
        validFromUtc: input.validFromUtc,
        validUntilUtc: input.validUntilUtc,
      }),
    ),
  ];
  const ok = await skyreyBbsVerifyCredential({
    publicKey: input.artifact.issuerPublicKey,
    signature: input.artifact.signature,
    attributeMessages: messages,
  });
  if (!ok) {
    throw new Error('credential signature invalid');
  }
  const proof = await skyreyBbsDerivePresentation({
    issuerPublicKey: input.artifact.issuerPublicKey,
    signature: input.artifact.signature,
    allAttributeMessages: messages,
    disclosedMessageIndexes: [1],
  });
  const verified = await skyreyBbsVerifyPresentation({
    issuerPublicKey: input.artifact.issuerPublicKey,
    proof,
    disclosedMessages: [messages[1]!],
    disclosedMessageIndexes: [1],
  });
  if (!verified) {
    throw new Error('presentation proof invalid');
  }
  return Object.freeze({ proof, disclosedPseudonym: pseudonym });
}

export function registrationEpochPseudonym(verifierSecret: Uint8Array, epochId: string): string {
  return epochPseudonym(verifierPseudonymFromSecret(verifierSecret), epochId);
}