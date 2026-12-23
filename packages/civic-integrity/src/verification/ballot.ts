import { ballotCommitmentDigest } from '../codec/hash.ts';
import { ONE } from './fixed.ts';
import type { DetRng } from './det-rng.ts';
import type { ClaimId } from '../status/status.ts';
import type { CommittedBallot, RevealedBallot } from './types.ts';

export function voteRatingForTruth(truthCorroborate: boolean, noiseQ32: bigint): bigint {
  const base = truthCorroborate ? ONE : 0n;
  const noisy = base + noiseQ32;
  if (noisy < 0n) {
    return 0n;
  }
  if (noisy > ONE) {
    return ONE;
  }
  return noisy;
}

export function partisanDisputeRating(): bigint {
  return 0n;
}

export function partisanFalseCorroborationRating(): bigint {
  return ONE;
}

export function commitBallot(input: {
  readonly claimId: ClaimId;
  readonly pseudonym: string;
  readonly ratingQ32: bigint;
  readonly rng: DetRng;
  readonly commitInstantMs: bigint;
}): CommittedBallot {
  const salt = input.rng.below(1n << 32n).toString(16).padStart(16, '0');
  const nullifier = input.rng.below(1n << 48n).toString(16).padStart(16, '0');
  const commitmentDigest = ballotCommitmentDigest({
    claimId: input.claimId,
    nullifier,
    ratingMinorUnits: input.ratingQ32.toString(),
    confidencePpm: '1000000',
    salt,
  });
  return Object.freeze({
    claimId: input.claimId,
    pseudonym: input.pseudonym,
    nullifier,
    commitmentDigest,
    commitInstantMs: input.commitInstantMs,
    ratingQ32: input.ratingQ32,
    salt,
  });
}

export function revealBallot(commit: CommittedBallot): RevealedBallot {
  const expected = ballotCommitmentDigest({
    claimId: commit.claimId,
    nullifier: commit.nullifier,
    ratingMinorUnits: commit.ratingQ32.toString(),
    confidencePpm: '1000000',
    salt: commit.salt,
  });
  if (expected !== commit.commitmentDigest) {
    throw new Error('ballot reveal does not match commitment');
  }
  return Object.freeze({ ...commit, revealed: true as const });
}

export function dedupeNullifiers(ballots: readonly RevealedBallot[]): readonly RevealedBallot[] {
  const seen = new Set<string>();
  const out: RevealedBallot[] = [];
  for (const ballot of ballots) {
    if (seen.has(ballot.nullifier)) {
      continue;
    }
    seen.add(ballot.nullifier);
    out.push(ballot);
  }
  return Object.freeze(out);
}