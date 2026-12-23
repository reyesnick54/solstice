import type { UtcInstant } from '@solstice/domain';

import { recordPseudonym, verifierPseudonymFromSecret } from '../../verification/identity.ts';
import { issueBlindVerifierCredential, type BlindIssueResult } from './issue.ts';
import type { CivicBbsIssuerKeyMaterial } from './bbs.ts';

export type CredentialRenewalInput = Readonly<{
  readonly issuerKeys: CivicBbsIssuerKeyMaterial;
  readonly tier: 'BASIC' | 'ESTABLISHED';
  readonly validFromUtc: UtcInstant;
  readonly validUntilUtc: UtcInstant;
  /** Same 32-byte secret as the previous credential (blind commitment continuity). */
  readonly proverSecret: Uint8Array;
}>;

export type CredentialRenewalResult = BlindIssueResult &
  Readonly<{
    readonly recordPseudonym: string;
    readonly priorRecordPseudonym: string;
  }>;

/**
 * Renewal with the same prover secret preserves recordPseudonym (track-record continuity).
 * The issuer still never sees the secret.
 */
export async function renewBlindVerifierCredential(input: CredentialRenewalInput): Promise<CredentialRenewalResult> {
  const issued = await issueBlindVerifierCredential({
    issuerKeys: input.issuerKeys,
    tier: input.tier,
    validFromUtc: input.validFromUtc,
    validUntilUtc: input.validUntilUtc,
    proverSecret: input.proverSecret,
  });
  const pseudonym = verifierPseudonymFromSecret(input.proverSecret);
  const rp = recordPseudonym(pseudonym);
  return Object.freeze({
    ...issued,
    recordPseudonym: rp,
    priorRecordPseudonym: rp,
  });
}