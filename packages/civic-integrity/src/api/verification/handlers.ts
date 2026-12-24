import type { UtcInstant } from '@solstice/domain';

import {
  finalizeParticipationToken,
  type ParticipationTokenV1,
} from '../../privacy/participation-tokens.ts';
import {
  ballotCommitmentSubmission,
  commitBallot,
  revealBallot,
  type BallotPlaintext,
  type BallotCommitmentSubmission,
} from '../../verification/ballots.ts';
import { requestVoucher, type PendingVoucher } from '../../privacy/vouchers.ts';
import { goldTaskAssignmentIndistinguishable } from '../../verification/gold-tasks.ts';
import { SKYREY_VERIFICATION_PARAMS_TEST_FIXTURE } from '../../verification/params.ts';
import { canonicalizeCegUtcInstant } from '../../graph/canonical-instant.ts';
import { cipApiError, type CipApiErrorBody, type CipApiErrorCode } from '../conventions.ts';
import { buildCipApiEnvelope, type CipApiEnvelope } from '../envelope.ts';

import {
  ballotWindowFromSchedule,
  createCivicVerificationApiRuntime,
  openVerifierSession,
  participationTokenDedupeKey,
  purgeExpiredSessions,
  rebuildEpochAssignments,
  recordGoldRevealIfApplicable,
  sessionForBearer,
  type CivicVerificationApiRuntime,
} from './runtime.ts';
import { parseVerifierSessionAuthorization } from './session.ts';

/** Error body for verifier routes: the P9.1 error shape; the verification reason is in details.reason. */
export type CivicVerificationErrorBody = Readonly<{ readonly error: CipApiErrorBody }>;

export type CivicVerificationHandlerResult<T> =
  | { readonly kind: 'ok'; readonly envelope: CipApiEnvelope<T>; readonly httpStatus: number }
  | { readonly kind: 'err'; readonly envelope: CivicVerificationErrorBody; readonly httpStatus: number };

function cipCodeForStatus(httpStatus: number): CipApiErrorCode {
  switch (httpStatus) {
    case 401:
      return 'UNAUTHENTICATED';
    case 403:
      return 'FORBIDDEN_SCOPE';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 429:
      return 'RATE_LIMITED';
    default:
      return 'INVALID_REQUEST';
  }
}

export function decimalStringFromBigint(value: bigint): string {
  return value.toString(10);
}

function fail(
  _nowUtc: UtcInstant,
  reason: string,
  message: string,
  httpStatus: number,
  category = 'VALIDATION',
): CivicVerificationHandlerResult<never> {
  return {
    kind: 'err',
    httpStatus,
    envelope: Object.freeze({
      error: cipApiError(cipCodeForStatus(httpStatus), message, { details: { reason, category } }),
    }),
  };
}

function ok<T>(nowUtc: UtcInstant, result: T, httpStatus = 200): CivicVerificationHandlerResult<T> {
  return {
    kind: 'ok',
    httpStatus,
    envelope: buildCipApiEnvelope({
      data: result,
      dataState: 'SIMULATION_FIXTURE',
      networkState: 'simulation',
      asOf: canonicalizeCegUtcInstant(nowUtc),
      mode: 'asKnown',
      provenance: Object.freeze({
        anchorRefs: Object.freeze([]),
        parameterSetVersions: Object.freeze([SKYREY_VERIFICATION_PARAMS_TEST_FIXTURE.parameterSetVersion]),
      }),
      labels: Object.freeze(['NON_PRODUCTION_TEST_COINS'] as const),
    }),
  };
}

export type RedeemParticipationTokenRequest = Readonly<{
  readonly epochId: string;
  readonly token: ParticipationTokenV1;
  readonly recordPublicKeyHex: string;
  readonly recordSignatureHex: string;
}>;

export async function handleRedeemParticipationToken(input: {
  readonly runtime: CivicVerificationApiRuntime;
  readonly body: RedeemParticipationTokenRequest;
  readonly nowUtc: UtcInstant;
}): Promise<CivicVerificationHandlerResult<{ readonly sessionBearer: string; readonly epochId: string; readonly expiresAtUtc: UtcInstant }>> {
  purgeExpiredSessions(input.runtime, input.nowUtc);
  const schedule = input.runtime.schedules.get(input.body.epochId);
  if (!schedule) {
    return fail(input.nowUtc, 'EPOCH_NOT_FOUND', 'unknown verification epoch', 404, 'NOT_FOUND');
  }
  if (input.nowUtc < schedule.registrationOpenUtc || input.nowUtc >= schedule.registrationCloseUtc) {
    return fail(input.nowUtc, 'REGISTRATION_CLOSED', 'participation token redemption outside registration window', 403, 'POLICY');
  }
  const dedupe = participationTokenDedupeKey(input.body.token);
  if (input.runtime.usedParticipationTokens.has(dedupe)) {
    return fail(input.nowUtc, 'TOKEN_ALREADY_USED', 'participation token was already redeemed', 409, 'CONFLICT');
  }
  const registered = await input.runtime.participation.register({
    epochId: input.body.epochId,
    token: input.body.token,
    recordPublicKeyHex: input.body.recordPublicKeyHex,
    recordSignatureHex: input.body.recordSignatureHex,
    subjectConflictIds: [],
    languages: ['en'],
    registeredAtUtc: input.nowUtc,
  });
  if (!registered.ok) {
    return fail(input.nowUtc, registered.code, `participation token refused: ${registered.code}`, 403, 'POLICY');
  }
  input.runtime.usedParticipationTokens.add(dedupe);
  const session = openVerifierSession({
    runtime: input.runtime,
    epochId: input.body.epochId,
    registration: registered.registration,
    expiresAtUtc: schedule.settlementCloseUtc,
  });
  rebuildEpochAssignments(input.runtime, input.body.epochId);
  input.runtime.auditRows.push(
    Object.freeze({
      kind: 'verifier_session_opened',
      epochId: input.body.epochId,
      atUtc: input.nowUtc,
    }),
  );
  return ok(input.nowUtc, {
    sessionBearer: session.bearer,
    epochId: session.epochId,
    expiresAtUtc: session.expiresAtUtc,
  });
}

export type VerifierAssignmentRow = Readonly<{
  readonly claimId: string;
  readonly claimKind: string;
  readonly subjectId: string;
  readonly languages: readonly string[];
}>;

export async function handleGetAssignments(input: {
  readonly runtime: CivicVerificationApiRuntime;
  readonly authorization: string | undefined;
  readonly nowUtc: UtcInstant;
}): Promise<CivicVerificationHandlerResult<{ readonly epochId: string; readonly assignments: readonly VerifierAssignmentRow[] }>> {
  purgeExpiredSessions(input.runtime, input.nowUtc);
  const bearer = parseVerifierSessionAuthorization(input.authorization);
  if (!bearer) {
    return fail(input.nowUtc, 'VERIFIER_SESSION_REQUIRED', 'VerifierSession bearer required', 401, 'AUTHENTICATION');
  }
  const session = sessionForBearer(input.runtime, bearer);
  if (!session) {
    return fail(input.nowUtc, 'VERIFIER_SESSION_INVALID', 'verifier session unknown or expired', 401, 'AUTHENTICATION');
  }
  if (input.nowUtc >= session.expiresAtUtc) {
    input.runtime.sessions.delete(bearer);
    return fail(input.nowUtc, 'VERIFIER_SESSION_EXPIRED', 'verifier session expired at epoch close', 401, 'AUTHENTICATION');
  }
  const assignment = input.runtime.assignments.get(session.epochId);
  if (!assignment) {
    return fail(input.nowUtc, 'ASSIGNMENTS_UNAVAILABLE', 'assignments not ready for epoch', 404, 'NOT_FOUND');
  }
  const rows: VerifierAssignmentRow[] = [];
  const config = input.runtime.epochConfigs.get(session.epochId);
  const claimById = new Map((config?.claims ?? []).map((c) => [c.claimId, c]));
  for (const row of assignment.assignments) {
    if (row.epochPseudonym !== session.epochPseudonym) {
      continue;
    }
    const claim = claimById.get(row.claimId);
    if (!claim) {
      continue;
    }
    const apiRow = Object.freeze({
      claimId: claim.claimId,
      claimKind: claim.claimKind,
      subjectId: claim.subjectId,
      languages: claim.languages,
    });
    if (!goldTaskAssignmentIndistinguishable(apiRow as unknown as Record<string, unknown>)) {
      return fail(input.nowUtc, 'INTERNAL_ERROR', 'assignment row failed gold indistinguishability check', 500, 'INTERNAL');
    }
    rows.push(apiRow);
  }
  return ok(input.nowUtc, { epochId: session.epochId, assignments: Object.freeze(rows) });
}

export async function handleCommitBallot(input: {
  readonly runtime: CivicVerificationApiRuntime;
  readonly authorization: string | undefined;
  readonly submission: BallotCommitmentSubmission;
  readonly nowUtc: UtcInstant;
}): Promise<CivicVerificationHandlerResult<{ readonly ballotCommitmentId: string; readonly committedAtUtc: string }>> {
  purgeExpiredSessions(input.runtime, input.nowUtc);
  const bearer = parseVerifierSessionAuthorization(input.authorization);
  if (!bearer) {
    return fail(input.nowUtc, 'VERIFIER_SESSION_REQUIRED', 'VerifierSession bearer required', 401, 'AUTHENTICATION');
  }
  const session = sessionForBearer(input.runtime, bearer);
  if (!session || session.epochPseudonym !== input.submission.epochPseudonym || session.epochId !== input.submission.epoch) {
    return fail(input.nowUtc, 'VERIFIER_SESSION_INVALID', 'session does not match ballot epoch pseudonym', 403, 'AUTHORIZATION');
  }
  const schedule = input.runtime.schedules.get(session.epochId);
  if (!schedule) {
    return fail(input.nowUtc, 'EPOCH_NOT_FOUND', 'unknown epoch', 404, 'NOT_FOUND');
  }
  const assignment = input.runtime.assignments.get(session.epochId);
  if (!assignment) {
    return fail(input.nowUtc, 'ASSIGNMENTS_UNAVAILABLE', 'assignments missing', 404, 'NOT_FOUND');
  }
  const window = ballotWindowFromSchedule(schedule);
  try {
    const row = await commitBallot({
      submission: input.submission,
      nowUtc: input.nowUtc,
      window,
      assignment,
      store: input.runtime.ballotStore,
    });
    input.runtime.auditRows.push(
      Object.freeze({
        kind: 'ballot_commit',
        epochId: session.epochId,
        claimId: row.claimId,
        atUtc: input.nowUtc,
      }),
    );
    return ok(input.nowUtc, { ballotCommitmentId: row.ballotCommitmentId, committedAtUtc: row.committedAtUtc });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'commit failed';
    return fail(input.nowUtc, 'BALLOT_COMMIT_REFUSED', message, 403, 'POLICY');
  }
}

export async function handleRevealBallot(input: {
  readonly runtime: CivicVerificationApiRuntime;
  readonly authorization: string | undefined;
  readonly ballot: BallotPlaintext;
  readonly nowUtc: UtcInstant;
}): Promise<CivicVerificationHandlerResult<{ readonly outcome: 'REVEALED' | 'NON_REVEAL'; readonly revealedAtUtc: string }>> {
  purgeExpiredSessions(input.runtime, input.nowUtc);
  const bearer = parseVerifierSessionAuthorization(input.authorization);
  if (!bearer) {
    return fail(input.nowUtc, 'VERIFIER_SESSION_REQUIRED', 'VerifierSession bearer required', 401, 'AUTHENTICATION');
  }
  const session = sessionForBearer(input.runtime, bearer);
  if (!session || session.epochPseudonym !== input.ballot.epochPseudonym) {
    return fail(input.nowUtc, 'VERIFIER_SESSION_INVALID', 'session does not match ballot', 403, 'AUTHORIZATION');
  }
  const schedule = input.runtime.schedules.get(session.epochId);
  if (!schedule) {
    return fail(input.nowUtc, 'EPOCH_NOT_FOUND', 'unknown epoch', 404, 'NOT_FOUND');
  }
  const window = ballotWindowFromSchedule(schedule);
  try {
    const outcome = await revealBallot({
      ballot: input.ballot,
      nowUtc: input.nowUtc,
      window,
      store: input.runtime.ballotStore,
    });
    recordGoldRevealIfApplicable({ runtime: input.runtime, ballot: input.ballot });
    input.runtime.auditRows.push(
      Object.freeze({
        kind: 'ballot_reveal',
        epochId: session.epochId,
        claimId: input.ballot.claimId,
        atUtc: input.nowUtc,
      }),
    );
    return ok(input.nowUtc, { outcome: outcome.outcome, revealedAtUtc: outcome.revealedAtUtc });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'reveal failed';
    return fail(input.nowUtc, 'BALLOT_REVEAL_REFUSED', message, 403, 'POLICY');
  }
}

export async function handleGoldFeedback(input: {
  readonly runtime: CivicVerificationApiRuntime;
  readonly authorization: string | undefined;
  readonly nowUtc: UtcInstant;
}): Promise<CivicVerificationHandlerResult<{ readonly epochId: string; readonly correctCount: string; readonly totalCount: string }>> {
  const bearer = parseVerifierSessionAuthorization(input.authorization);
  if (!bearer) {
    return fail(input.nowUtc, 'VERIFIER_SESSION_REQUIRED', 'VerifierSession bearer required', 401, 'AUTHENTICATION');
  }
  const session = sessionForBearer(input.runtime, bearer);
  if (!session) {
    return fail(input.nowUtc, 'VERIFIER_SESSION_INVALID', 'verifier session unknown or expired', 401, 'AUTHENTICATION');
  }
  const schedule = input.runtime.schedules.get(session.epochId);
  if (!schedule || input.nowUtc < schedule.settlementCloseUtc) {
    return fail(input.nowUtc, 'GOLD_FEEDBACK_NOT_READY', 'gold-task feedback is available only after the epoch closes', 403, 'POLICY');
  }
  const counters = input.runtime.trackRecord.counters(session.epochPseudonym);
  return ok(input.nowUtc, {
    epochId: session.epochId,
    correctCount: decimalStringFromBigint(counters.correct),
    totalCount: decimalStringFromBigint(counters.total),
  });
}

export type VoucherRequestItem = Readonly<{
  readonly denominationMinor: string;
  readonly blindedMsgHex: string;
}>;

export async function handleVoucherRequest(input: {
  readonly runtime: CivicVerificationApiRuntime;
  readonly authorization: string | undefined;
  readonly body: Readonly<{ readonly requests: readonly VoucherRequestItem[] }>;
  readonly nowUtc: UtcInstant;
}): Promise<CivicVerificationHandlerResult<{ readonly blindSignaturesHex: readonly string[]; readonly remainderMinor: string }>> {
  const bearer = parseVerifierSessionAuthorization(input.authorization);
  if (!bearer) {
    return fail(input.nowUtc, 'VERIFIER_SESSION_REQUIRED', 'VerifierSession bearer required', 401, 'AUTHENTICATION');
  }
  const session = sessionForBearer(input.runtime, bearer);
  if (!session) {
    return fail(input.nowUtc, 'VERIFIER_SESSION_INVALID', 'verifier session unknown or expired', 401, 'AUTHENTICATION');
  }
  const config = input.runtime.epochConfigs.get(session.epochId);
  const shareRaw = config?.shareMinorByEpochPseudonym[session.epochPseudonym] ?? '0';
  const shareMinor = BigInt(shareRaw);
  const requests = input.body.requests.map((r) =>
    Object.freeze({
      denominationMinor: BigInt(r.denominationMinor),
      blindedMsg: Buffer.from(r.blindedMsgHex, 'hex'),
    }),
  );
  const issued = await input.runtime.voucherAuthority.issue({
    epochId: session.epochId,
    epochPseudonym: session.epochPseudonym,
    shareMinor,
    requests,
  });
  if (!issued.ok) {
    return fail(input.nowUtc, issued.code, `voucher issuance refused: ${issued.code}`, 403, 'POLICY');
  }
  return ok(input.nowUtc, {
    blindSignaturesHex: issued.blindSignatures.map((sig) => Buffer.from(sig).toString('hex')),
    remainderMinor: decimalStringFromBigint(issued.remainderMinor),
  });
}

export async function handleGetEpochStatus(input: {
  readonly runtime: CivicVerificationApiRuntime;
  readonly epochId: string;
  readonly nowUtc: UtcInstant;
}): Promise<CivicVerificationHandlerResult<{
  readonly epochId: string;
  readonly parameterSetVersion: string;
  readonly schedule: VerificationEpochWindowSchedulePublic;
  readonly phase: string;
}>> {
  const schedule = input.runtime.schedules.get(input.epochId);
  if (!schedule) {
    return fail(input.nowUtc, 'EPOCH_NOT_FOUND', 'unknown verification epoch', 404, 'NOT_FOUND');
  }
  const phase = epochPhase(input.nowUtc, schedule);
  return ok(input.nowUtc, {
    epochId: input.epochId,
    parameterSetVersion: SKYREY_VERIFICATION_PARAMS_TEST_FIXTURE.parameterSetVersion,
    schedule: publicSchedule(schedule),
    phase,
  });
}

export type VerificationEpochWindowSchedulePublic = Readonly<{
  readonly epochStartUtc: UtcInstant;
  readonly registrationOpenUtc: UtcInstant;
  readonly registrationCloseUtc: UtcInstant;
  readonly commitOpenUtc: UtcInstant;
  readonly commitCloseUtc: UtcInstant;
  readonly revealOpenUtc: UtcInstant;
  readonly revealCloseUtc: UtcInstant;
  readonly settlementOpenUtc: UtcInstant;
  readonly settlementCloseUtc: UtcInstant;
}>;

function publicSchedule(schedule: import('../../verification/params.ts').VerificationEpochWindowSchedule): VerificationEpochWindowSchedulePublic {
  return Object.freeze({ ...schedule });
}

function epochPhase(nowUtc: UtcInstant, schedule: import('../../verification/params.ts').VerificationEpochWindowSchedule): string {
  if (nowUtc < schedule.registrationCloseUtc) {
    return 'REGISTRATION';
  }
  if (nowUtc < schedule.commitCloseUtc) {
    return 'COMMIT';
  }
  if (nowUtc < schedule.revealCloseUtc) {
    return 'REVEAL';
  }
  if (nowUtc < schedule.settlementCloseUtc) {
    return 'SETTLEMENT';
  }
  return 'CLOSED';
}

export { createCivicVerificationApiRuntime, finalizeParticipationToken, requestVoucher, ballotCommitmentSubmission, type CivicVerificationApiRuntime, type PendingVoucher };