import { err, ok, type Result, type UtcInstant } from '@solstice/domain';

import { civicRecordDigest } from '../codec/hash.ts';
import { validateEvidenceCitationRef } from '../sources/citation.ts';
import type { CipCanonicalCitationRef } from '../sources/citation.ts';
import type { Claim } from '../status/status.ts';
import type { CivicClaimDossier, CivicThirdPartyChallengeRecord } from './claim-context.ts';
import { CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS } from './params.ts';
import type { DueProcessRefusal } from './propose-intake.ts';
import type { ChallengeBondPort } from './ports.ts';
import { transitionClaimToChallenged } from './transition-to-challenged.ts';

/** Bonded challenge metadata (Wave 5 pipeline) — bond is recorded, not settled (Wave 6+). */
export type CivicChallengeBondV1 = Readonly<{
  readonly schemaVersion: 'cip.claim_challenge_bond.v1';
  readonly challengeId: string;
  readonly claimId: string;
  readonly bondMinor: bigint;
  readonly bondAssetId: 'SKYREY_COIN';
  readonly challengerPseudonymRef: string;
  readonly filedAtUtc: string;
}>;

export function digestChallengeBond(bond: CivicChallengeBondV1): string {
  return civicRecordDigest('sunrey/civic/claim_challenge_bond/v1', {
    schemaVersion: bond.schemaVersion,
    challengeId: bond.challengeId,
    claimId: bond.claimId,
    bondMinor: bond.bondMinor.toString(),
    bondAssetId: bond.bondAssetId,
    challengerPseudonymRef: bond.challengerPseudonymRef,
    filedAtUtc: bond.filedAtUtc,
  });
}

/** Legacy pipeline constant; due-process intake uses {@link CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS}. */
export const CIP_MIN_CHALLENGE_BOND_MINOR = 1_000_000n;

export type FileChallengeInput = Readonly<{
  readonly challengeId: string;
  readonly dossier: CivicClaimDossier;
  readonly challengerMemberId: string;
  readonly citations: readonly CipCanonicalCitationRef[];
  readonly filedAtUtc: UtcInstant;
  readonly bondLockId: string;
  readonly bonds: ChallengeBondPort;
}>;

export function fileThirdPartyChallenge(
  input: FileChallengeInput,
): Result<{ readonly dossier: CivicClaimDossier; readonly claim: Claim }, DueProcessRefusal> {
  if (input.citations.length === 0) {
    return err({ code: 'MISSING_CITATIONS', message: 'challenge requires cited evidence byte spans' });
  }
  const citations: CipCanonicalCitationRef[] = [];
  for (const citation of input.citations) {
    citations.push(validateEvidenceCitationRef(citation));
  }
  const bondOk = input.bonds.requireLockedBond(
    Object.freeze({
      challengerMemberId: input.challengerMemberId,
      lockId: input.bondLockId,
      assetId: 'SKYREY_COIN',
      amountMinor: CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS,
      lockPurpose: 'ESCROW',
    }),
  );
  if (!bondOk) {
    return err({ code: 'MISSING_BOND', message: 'third-party challenge requires escrow bond lock' });
  }
  const claim = input.dossier.context.claim;
  const challenged = transitionClaimToChallenged(claim, input.filedAtUtc);
  if (!challenged.ok) {
    return err({ code: 'ILLEGAL_STATUS', message: challenged.error.message });
  }
  const challenge: CivicThirdPartyChallengeRecord = Object.freeze({
    challengeId: input.challengeId,
    claimId: input.dossier.context.claim.claimId as string,
    challengerMemberId: input.challengerMemberId,
    bondLockId: input.bondLockId,
    bondAmountMinor: CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS,
    citations: Object.freeze([...citations]),
    filedAtUtc: input.filedAtUtc,
  });
  const dossier: CivicClaimDossier = Object.freeze({
    context: Object.freeze({
      ...input.dossier.context,
      claim: challenged.value,
    }),
    rebuttals: input.dossier.rebuttals,
    thirdPartyChallenges: Object.freeze([...input.dossier.thirdPartyChallenges, challenge]),
  });
  return ok(Object.freeze({ dossier, claim: challenged.value }));
}