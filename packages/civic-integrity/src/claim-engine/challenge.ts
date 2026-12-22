import { err, ok, type Result, type UtcInstant } from '@solstice/domain';

import { validateEvidenceCitationRef } from '../sources/citation.ts';
import type { CipCanonicalCitationRef } from '../sources/citation.ts';
import type { Claim } from '../status/status.ts';
import { applyTransition } from '../status/transitions.ts';
import type { CivicClaimDossier, CivicThirdPartyChallengeRecord } from './claim-context.ts';
import { CIVIC_THIRD_PARTY_CHALLENGE_BOND_MINOR_UNITS } from './params.ts';
import type { DueProcessRefusal } from './propose-intake.ts';
import type { ChallengeBondPort } from './ports.ts';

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
  const fromStatus = input.dossier.context.claim.status;
  const challenged = applyTransition(
    input.dossier.context.claim as Claim & { status: typeof fromStatus },
    'CHALLENGED',
    input.filedAtUtc,
  );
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