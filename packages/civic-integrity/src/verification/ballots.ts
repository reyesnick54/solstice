import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest } from '../codec/hash.ts';
import { civicEvidenceBatchRoot } from '../evidence/merkle.ts';
import { ONE, q } from './fixed.ts';
import type { AssignmentEpochRecord } from './assignment.ts';
import { isAssigned } from './assignment.ts';
import { claimNullifier } from './identity.ts';

export const BALLOT_RATINGS = Object.freeze({
  UNHELPFUL: 0n,
  SOMEWHAT: ONE / 2n,
  HELPFUL: ONE,
} as const);

export type BallotPlaintext = Readonly<{
  readonly claimId: string;
  readonly epoch: string;
  readonly epochPseudonym: string;
  readonly nullifier: string;
  readonly rating: bigint;
  readonly p: bigint;
  readonly salt: string;
}>;

/**
 * What the client sends at commit time: the commitment digest only. Rating, probability and salt
 * stay on the client until the reveal window, so the server cannot see or tally votes early.
 */
export type BallotCommitmentSubmission = Readonly<{
  readonly claimId: string;
  readonly epoch: string;
  readonly epochPseudonym: string;
  readonly nullifier: string;
  readonly commitmentDigest: string;
}>;

/** Client-side helper: build the submission from a plaintext ballot that never leaves the device. */
export function ballotCommitmentSubmission(ballot: BallotPlaintext): BallotCommitmentSubmission {
  return Object.freeze({
    claimId: ballot.claimId,
    epoch: ballot.epoch,
    epochPseudonym: ballot.epochPseudonym,
    nullifier: ballot.nullifier,
    commitmentDigest: ballotCommitmentDigestFromPlaintext(ballot),
  });
}

export type StoredBallotCommitment = Readonly<{
  readonly ballotCommitmentId: string;
  readonly claimId: string;
  readonly epoch: string;
  readonly epochPseudonym: string;
  readonly nullifier: string;
  readonly commitmentDigest: string;
  readonly committedAtUtc: string;
}>;

export type BallotRevealOutcome = Readonly<{
  readonly claimId: string;
  readonly epoch: string;
  readonly nullifier: string;
  readonly rating: bigint;
  readonly p: bigint;
  readonly revealedAtUtc: string;
  readonly outcome: 'REVEALED' | 'NON_REVEAL';
}>;

export type BallotWindow = Readonly<{
  readonly commitStartUtc: string;
  readonly commitEndUtc: string;
  readonly revealStartUtc: string;
  readonly revealEndUtc: string;
}>;

export function ballotCommitmentDigestFromPlaintext(ballot: BallotPlaintext): string {
  return civicDomainDigest(
    'sunrey/civic/ballot/v1',
    Buffer.concat([
      encodeString(ballot.claimId),
      encodeString(ballot.epoch),
      encodeString(ballot.nullifier),
      encodeString(ballot.rating.toString()),
      encodeString(ballot.p.toString()),
      encodeString(ballot.salt),
    ]),
  );
}

export function assertValidBallotRating(rating: bigint): void {
  const allowed = [BALLOT_RATINGS.UNHELPFUL, BALLOT_RATINGS.SOMEWHAT, BALLOT_RATINGS.HELPFUL];
  if (!allowed.some((value) => value === rating)) {
    throw new RangeError('rating must be 0, ONE/2, or ONE in Q32.32');
  }
}

export function assertValidProbabilityQ(p: bigint): void {
  const step = q(1n, 100n);
  if (p < 0n || p > ONE) {
    throw new RangeError('p must be within [0, ONE]');
  }
  for (let i = 0n; i <= 100n; i += 1n) {
    if (p === q(i, 100n)) {
      return;
    }
  }
  throw new RangeError('p must be steps of q(1,100) within [0, ONE]');
}

export type BallotStorePort = Readonly<{
  putCommitment(row: StoredBallotCommitment): Promise<void>;
  getCommitmentByNullifier(epoch: string, nullifier: string): Promise<StoredBallotCommitment | undefined>;
  listCommitments(epoch: string): Promise<readonly StoredBallotCommitment[]>;
  putReveal(outcome: BallotRevealOutcome): Promise<void>;
  listReveals(epoch: string): Promise<readonly BallotRevealOutcome[]>;
}>;

export class InMemoryBallotStore implements BallotStorePort {
  private readonly commitments: StoredBallotCommitment[] = [];
  private readonly reveals: BallotRevealOutcome[] = [];

  async putCommitment(row: StoredBallotCommitment): Promise<void> {
    if (await this.getCommitmentByNullifier(row.epoch, row.nullifier)) {
      throw new Error('duplicate nullifier');
    }
    this.commitments.push(row);
  }

  async getCommitmentByNullifier(epoch: string, nullifier: string): Promise<StoredBallotCommitment | undefined> {
    return this.commitments.find((row) => row.epoch === epoch && row.nullifier === nullifier);
  }

  async listCommitments(epoch: string): Promise<readonly StoredBallotCommitment[]> {
    return Object.freeze(this.commitments.filter((row) => row.epoch === epoch));
  }

  async putReveal(outcome: BallotRevealOutcome): Promise<void> {
    this.reveals.push(outcome);
  }

  async listReveals(epoch: string): Promise<readonly BallotRevealOutcome[]> {
    return Object.freeze(this.reveals.filter((row) => row.epoch === epoch));
  }
}

export type BallotTallySurface = Readonly<{
  readonly epoch: string;
  readonly commitmentCount: number;
}>;

export function preRevealTallySurface(epoch: string, commitments: readonly StoredBallotCommitment[]): BallotTallySurface {
  return Object.freeze({ epoch, commitmentCount: commitments.length });
}

export async function commitBallot(input: {
  readonly submission: BallotCommitmentSubmission;
  readonly nowUtc: string;
  readonly window: BallotWindow;
  readonly assignment: AssignmentEpochRecord;
  readonly store: BallotStorePort;
}): Promise<StoredBallotCommitment> {
  const { submission, window } = input;
  if (input.nowUtc < window.commitStartUtc || input.nowUtc >= window.commitEndUtc) {
    throw new Error('outside commit window');
  }
  if (!isAssigned(input.assignment, submission.claimId, submission.epochPseudonym)) {
    throw new Error('verifier not assigned to claim');
  }
  // One ballot per (verifier, claim, epoch): the nullifier must be the one derived from psi_e, so a
  // verifier cannot commit twice under different nullifiers.
  if (submission.nullifier !== claimNullifier(submission.epochPseudonym, submission.claimId, submission.epoch)) {
    throw new Error('nullifier does not match epoch pseudonym, claim and epoch');
  }
  if (!/^[0-9a-f]{64}$/u.test(submission.commitmentDigest)) {
    throw new Error('commitment digest must be 64 lowercase hex characters');
  }
  const row: StoredBallotCommitment = Object.freeze({
    ballotCommitmentId: submission.commitmentDigest,
    claimId: submission.claimId,
    epoch: submission.epoch,
    epochPseudonym: submission.epochPseudonym,
    nullifier: submission.nullifier,
    commitmentDigest: submission.commitmentDigest,
    committedAtUtc: input.nowUtc,
  });
  await input.store.putCommitment(row);
  return row;
}

export async function revealBallot(input: {
  readonly ballot: BallotPlaintext;
  readonly nowUtc: string;
  readonly window: BallotWindow;
  readonly store: BallotStorePort;
}): Promise<BallotRevealOutcome> {
  const stored = await input.store.getCommitmentByNullifier(input.ballot.epoch, input.ballot.nullifier);
  if (!stored) {
    throw new Error('unknown nullifier');
  }
  if (input.nowUtc < input.window.revealStartUtc || input.nowUtc >= input.window.revealEndUtc) {
    throw new Error('outside reveal window');
  }
  if (
    input.ballot.claimId !== stored.claimId ||
    input.ballot.epochPseudonym !== stored.epochPseudonym ||
    input.ballot.epoch !== stored.epoch
  ) {
    throw new Error('reveal does not match the committed claim, pseudonym or epoch');
  }
  assertValidBallotRating(input.ballot.rating);
  assertValidProbabilityQ(input.ballot.p);
  const digest = ballotCommitmentDigestFromPlaintext(input.ballot);
  if (digest !== stored.commitmentDigest) {
    throw new Error('reveal does not match commitment');
  }
  const outcome: BallotRevealOutcome = Object.freeze({
    claimId: input.ballot.claimId,
    epoch: input.ballot.epoch,
    nullifier: input.ballot.nullifier,
    rating: input.ballot.rating,
    p: input.ballot.p,
    revealedAtUtc: input.nowUtc,
    outcome: 'REVEALED',
  });
  await input.store.putReveal(outcome);
  return outcome;
}

export function markNonReveal(input: {
  readonly stored: StoredBallotCommitment;
  readonly nowUtc: string;
}): BallotRevealOutcome {
  return Object.freeze({
    claimId: input.stored.claimId,
    epoch: input.stored.epoch,
    nullifier: input.stored.nullifier,
    rating: 0n,
    p: 0n,
    revealedAtUtc: input.nowUtc,
    outcome: 'NON_REVEAL',
  });
}

export function ballotAnchorRoot(commitments: readonly StoredBallotCommitment[]): string {
  const leaves = commitments.map((row) => row.commitmentDigest).sort();
  return civicEvidenceBatchRoot(leaves);
}

/** Leaf for one reveal (or NON_REVEAL) record, anchored with CIVIC_BALLOT_REVEALS_ANCHOR_SCHEMA. */
export function ballotRevealLeafDigest(reveal: BallotRevealOutcome): string {
  return civicDomainDigest(
    'sunrey/civic/ballot_reveal/v1',
    Buffer.concat([
      encodeString(reveal.claimId),
      encodeString(reveal.epoch),
      encodeString(reveal.nullifier),
      encodeString(reveal.outcome),
      encodeString(reveal.rating.toString()),
      encodeString(reveal.p.toString()),
    ]),
  );
}

export function ballotRevealRoot(reveals: readonly BallotRevealOutcome[]): string {
  return civicEvidenceBatchRoot(reveals.map(ballotRevealLeafDigest).sort());
}

export const CIVIC_BALLOT_COMMITMENTS_ANCHOR_SCHEMA = 'sunrey.civic_integrity.ballot_commitments.v1' as const;
export const CIVIC_BALLOT_REVEALS_ANCHOR_SCHEMA = 'sunrey.civic_integrity.ballot_reveals.v1' as const;