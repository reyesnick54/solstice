import { asUtcInstant } from '@solstice/domain';

import { participationEpochPseudonym } from '../privacy/participation-tokens.ts';
import { buildAssignments, type AssignableClaim, type AssignmentEpochRecord } from '../verification/assignment.ts';
import { commitBallot, revealBallot } from '../verification/ballots.ts';
import type { EpochVerifierRegistration } from '../verification/identity.ts';
import { wrapSkyreyWave9Body } from './envelope.ts';
import type {
  CommitBallotRequest,
  RegisterVerifierRequest,
  RevealBallotRequest,
  SkyreyVerificationApiContext,
} from './verification-context.ts';

export type SkyreyApiErrorBody = Readonly<{
  readonly error: string;
  readonly code?: string;
}>;

export type SkyreyApiHandlerResult<T> =
  | { readonly ok: true; readonly status: 200; readonly body: T }
  | { readonly ok: false; readonly status: number; readonly body: SkyreyApiErrorBody };

/** Privacy edge (P9.5): rate-limit keys must not use IP; use epoch pseudonym when token is present. */
export function verificationRateLimitKey(
  epochId: string,
  registerBody: RegisterVerifierRequest | null,
): string {
  const psi = registerBody ? participationEpochPseudonym(registerBody.token) : null;
  if (psi) {
    return `skyrey-verification:${epochId}:${psi}`;
  }
  return `skyrey-verification:${epochId}:anonymous`;
}

export async function handleRegisterVerifier(
  ctx: SkyreyVerificationApiContext,
  input: RegisterVerifierRequest,
): Promise<
  SkyreyApiHandlerResult<
    ReturnType<typeof wrapSkyreyWave9Body<{ registrationDigest: string; epochId: string }>>
  >
> {
  const result = await ctx.epochRegistry.register({
    epochId: input.epochId,
    token: input.token,
    recordPublicKeyHex: input.recordPublicKeyHex,
    recordSignatureHex: input.recordSignatureHex,
    subjectConflictIds: input.subjectConflictIds,
    languages: input.languages,
    registeredAtUtc: ctx.clock(),
  });
  if (!result.ok) {
    return { ok: false, status: 400, body: { error: 'REGISTRATION_REFUSED', code: result.code } };
  }
  return {
    ok: true,
    status: 200,
    body: wrapSkyreyWave9Body(ctx.networkId, {
      epochId: input.epochId,
      registrationDigest: result.registration.registrationDigest,
    }),
  };
}

export async function handleCommitBallot(
  ctx: SkyreyVerificationApiContext,
  input: CommitBallotRequest,
): Promise<
  SkyreyApiHandlerResult<
    ReturnType<typeof wrapSkyreyWave9Body<{ ballotCommitmentId: string; epochId: string }>>
  >
> {
  const assignment = ctx.assignmentByEpoch.get(input.epochId);
  if (!assignment) {
    return { ok: false, status: 404, body: { error: 'EPOCH_ASSIGNMENTS_NOT_READY' } };
  }
  const nowUtc = ctx.clock();
  try {
    const committed = await commitBallot({
      submission: input.submission,
      nowUtc,
      window: ctx.ballotWindow,
      assignment,
      store: ctx.ballotStore,
    });
    return {
      ok: true,
      status: 200,
      body: wrapSkyreyWave9Body(ctx.networkId, {
        epochId: input.epochId,
        ballotCommitmentId: committed.ballotCommitmentId,
      }),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'COMMIT_FAILED';
    return { ok: false, status: 400, body: { error: message } };
  }
}

export async function handleRevealBallot(
  ctx: SkyreyVerificationApiContext,
  input: RevealBallotRequest,
): Promise<
  SkyreyApiHandlerResult<
    ReturnType<
      typeof wrapSkyreyWave9Body<{
        epochId: string;
        claimId: string;
        nullifier: string;
        outcome: string;
      }>
    >
  >
> {
  const assignment = ctx.assignmentByEpoch.get(input.epochId);
  if (!assignment) {
    return { ok: false, status: 404, body: { error: 'EPOCH_ASSIGNMENTS_NOT_READY' } };
  }
  const nowUtc = ctx.clock();
  try {
    const revealed = await revealBallot({
      ballot: input.ballot,
      nowUtc,
      window: ctx.ballotWindow,
      assignment,
      store: ctx.ballotStore,
    });
    return {
      ok: true,
      status: 200,
      body: wrapSkyreyWave9Body(ctx.networkId, {
        epochId: input.epochId,
        claimId: revealed.claimId,
        nullifier: revealed.nullifier,
        outcome: revealed.outcome,
      }),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'REVEAL_FAILED';
    return { ok: false, status: 400, body: { error: message } };
  }
}

/** Build fixture assignments after registrations exist (same gate epoch snapshot). */
export function rebuildFixtureAssignments(input: {
  readonly epochId: string;
  readonly beaconDigest: string;
  readonly claims: readonly AssignableClaim[];
  readonly registry: readonly EpochVerifierRegistration[];
  readonly k: number;
}): AssignmentEpochRecord {
  return buildAssignments({
    epoch: input.epochId,
    beaconDigest: input.beaconDigest,
    k: input.k,
    claims: [...input.claims],
    registry: input.registry,
  });
}

export const SKYREY_VERIFICATION_FIXTURE_NOW = asUtcInstant('2026-05-02T12:00:00.000Z');