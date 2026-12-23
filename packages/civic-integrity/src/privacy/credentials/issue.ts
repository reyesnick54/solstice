import type { UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../../graph/canonical-instant.ts';
import { verifierPseudonymFromSecret } from '../../verification/identity.ts';
import {
  CIP_CREDENTIAL_MAX_VALIDITY_WEEKS,
  utcWeekIndex,
  weeksBetweenInclusive,
} from '../week.ts';
import {
  credentialDigestFromMessages,
  credentialMessages,
  proverCommitmentFromSecret,
  signBlindCredentialMessages,
  type CivicBbsIssuerKeyMaterial,
} from './bbs.ts';
import {
  CIP_BLIND_BBS_ISSUER_MODE,
  type BlindVerifierCredentialBodyV1,
  type BlindVerifierCredentialV1,
  type CivicBlindCredentialIssuerMode,
} from './types.ts';

export type BlindIssueInput = Readonly<{
  readonly issuerKeys: CivicBbsIssuerKeyMaterial;
  readonly tier: BlindVerifierCredentialBodyV1['tier'];
  readonly validFromUtc: UtcInstant;
  readonly validUntilUtc: UtcInstant;
  readonly proverSecret: Uint8Array;
}>;

export type BlindIssueResult = Readonly<{
  readonly credential: BlindVerifierCredentialV1;
  readonly pseudonym: string;
  readonly issuerMode: CivicBlindCredentialIssuerMode;
}>;

/** Issue a short-lived credential; issuer never receives the prover secret (I3). */
export async function issueBlindVerifierCredential(input: BlindIssueInput): Promise<BlindIssueResult> {
  const from = requireCanonicalCegUtcInstant(input.validFromUtc);
  const until = requireCanonicalCegUtcInstant(input.validUntilUtc);
  const validFromWeek = utcWeekIndex(from);
  const validUntilWeek = utcWeekIndex(until);
  const spanWeeks = weeksBetweenInclusive(from, until);
  if (spanWeeks > CIP_CREDENTIAL_MAX_VALIDITY_WEEKS) {
    throw new RangeError(`credential validity exceeds ${CIP_CREDENTIAL_MAX_VALIDITY_WEEKS} weeks`);
  }
  const proverCommitmentHex = proverCommitmentFromSecret(input.proverSecret);
  const body: BlindVerifierCredentialBodyV1 = Object.freeze({
    schemaVersion: 'cip.blind_verifier_credential.v1',
    issuerId: input.issuerKeys.issuerId,
    tier: input.tier,
    validFromWeek,
    validUntilWeek,
    proverCommitmentHex,
    issuerKeyFingerprint: input.issuerKeys.keyFingerprint,
  });
  const messages = credentialMessages(body);
  const signature = await signBlindCredentialMessages(input.issuerKeys, messages);
  const credentialDigest = credentialDigestFromMessages(messages, signature);
  const credential = Object.freeze({
    ...body,
    suiteId: 'bbs-2023-civic-integrity-v1' as const,
    signatureHex: Buffer.from(signature).toString('hex'),
    credentialDigest,
  });
  return Object.freeze({
    credential,
    pseudonym: verifierPseudonymFromSecret(input.proverSecret),
    issuerMode: CIP_BLIND_BBS_ISSUER_MODE,
  });
}

export function blindCredentialBodyDigest(credential: BlindVerifierCredentialBodyV1): string {
  return civicRecordDigest('sunrey/civic/blind_verifier_credential/v1', credential);
}