import type { UtcInstant } from '@solstice/domain';

import type { AssignableClaim, AssignmentEpochRecord } from '../../verification/assignment.ts';
import { buildAssignments } from '../../verification/assignment.ts';
import { InMemoryBallotStore, type BallotStorePort, type BallotWindow } from '../../verification/ballots.ts';
import type { EpochVerifierRegistration } from '../../verification/identity.ts';
import {
  ParticipationEpochRegistry,
  ParticipationTokenKeyRegistry,
  type ParticipationTokenV1,
} from '../../privacy/participation-tokens.ts';
import type { VerifierIssuerRegistry } from '../../verification/identity.ts';
import {
  SKYREY_VERIFICATION_PARAMS_TEST_FIXTURE,
  verificationEpochWindowSchedule,
  type VerificationEpochWindowSchedule,
} from '../../verification/params.ts';
import { VoucherAuthority, VoucherKeyDirectory } from '../../privacy/vouchers.ts';
import { TrackRecordStore } from '../../verification/track-record.ts';
import type { GoldTaskItem } from '../../verification/gold-tasks.ts';
import type { BallotPlaintext } from '../../verification/ballots.ts';

import type { VerifierApiSession } from './session.ts';
import { deriveVerifierSessionBearer, newVerifierServerNonce } from './session.ts';

export type CivicVerificationEpochConfig = Readonly<{
  readonly epochId: string;
  readonly epochStartUtc: UtcInstant;
  readonly beaconDigest: string;
  readonly claims: readonly AssignableClaim[];
  readonly goldItems: readonly GoldTaskItem[];
  readonly shareMinorByEpochPseudonym: Readonly<Record<string, string>>;
}>;

export type CivicVerificationApiRuntime = Readonly<{
  readonly issuerRegistry: VerifierIssuerRegistry;
  readonly tokenKeys: ParticipationTokenKeyRegistry;
  readonly participation: ParticipationEpochRegistry;
  readonly ballotStore: BallotStorePort;
  readonly voucherAuthority: VoucherAuthority;
  readonly voucherDirectory: VoucherKeyDirectory;
  readonly trackRecord: TrackRecordStore;
  readonly sessions: Map<string, VerifierApiSession>;
  readonly usedParticipationTokens: Set<string>;
  readonly auditRows: Record<string, unknown>[];
  readonly epochConfigs: Map<string, CivicVerificationEpochConfig>;
  readonly assignments: Map<string, AssignmentEpochRecord>;
  readonly schedules: Map<string, VerificationEpochWindowSchedule>;
  readonly goldOutcomes: Map<string, Map<string, GoldTaskItem['adjudicatedOutcome']>>;
}>;

export async function createCivicVerificationApiRuntime(input: {
  readonly issuerRegistry: VerifierIssuerRegistry;
  readonly tokenKeys: ParticipationTokenKeyRegistry;
  readonly epochs: readonly CivicVerificationEpochConfig[];
}): Promise<CivicVerificationApiRuntime> {
  const participation = new ParticipationEpochRegistry(input.issuerRegistry, input.tokenKeys);
  const ballotStore = new InMemoryBallotStore();
  const voucherDirectory = new VoucherKeyDirectory();
  const voucherAuthority = new VoucherAuthority(voucherDirectory);
  const sessions = new Map<string, VerifierApiSession>();
  const usedParticipationTokens = new Set<string>();
  const auditRows: Record<string, unknown>[] = [];
  const epochConfigs = new Map<string, CivicVerificationEpochConfig>();
  const assignments = new Map<string, AssignmentEpochRecord>();
  const schedules = new Map<string, VerificationEpochWindowSchedule>();
  const goldOutcomes = new Map<string, Map<string, GoldTaskItem['adjudicatedOutcome']>>();

  const params = SKYREY_VERIFICATION_PARAMS_TEST_FIXTURE;

  for (const epoch of input.epochs) {
    epochConfigs.set(epoch.epochId, epoch);
    const schedule = verificationEpochWindowSchedule(epoch.epochId, epoch.epochStartUtc, params);
    schedules.set(epoch.epochId, schedule);
    await voucherAuthority.openEpoch(epoch.epochId);
    const registry = participation.entries().filter((e) => e.epochId === epoch.epochId);
    const record = buildAssignments({
      epoch: epoch.epochId,
      beaconDigest: epoch.beaconDigest,
      k: Math.min(params.assignKPerClaim, 3),
      claims: epoch.claims,
      registry,
    });
    assignments.set(epoch.epochId, record);
    const goldMap = new Map<string, GoldTaskItem['adjudicatedOutcome']>();
    for (const item of epoch.goldItems) {
      goldMap.set(item.claimId, item.adjudicatedOutcome);
    }
    goldOutcomes.set(epoch.epochId, goldMap);
  }

  return Object.freeze({
    issuerRegistry: input.issuerRegistry,
    tokenKeys: input.tokenKeys,
    participation,
    ballotStore,
    voucherAuthority,
    voucherDirectory,
    trackRecord: new TrackRecordStore(),
    sessions,
    usedParticipationTokens,
    auditRows,
    epochConfigs,
    assignments,
    schedules,
    goldOutcomes,
  });
}

export function ballotWindowFromSchedule(schedule: VerificationEpochWindowSchedule): BallotWindow {
  return Object.freeze({
    commitStartUtc: schedule.commitOpenUtc,
    commitEndUtc: schedule.commitCloseUtc,
    revealStartUtc: schedule.revealOpenUtc,
    revealEndUtc: schedule.revealCloseUtc,
  });
}

export function openVerifierSession(input: {
  readonly runtime: CivicVerificationApiRuntime;
  readonly epochId: string;
  readonly registration: EpochVerifierRegistration;
  readonly expiresAtUtc: UtcInstant;
}): VerifierApiSession {
  const serverNonce = newVerifierServerNonce();
  const bearer = deriveVerifierSessionBearer({
    epochPseudonym: input.registration.epochPseudonym,
    epochId: input.epochId,
    serverNonce,
  });
  const session: VerifierApiSession = Object.freeze({
    epochId: input.epochId,
    epochPseudonym: input.registration.epochPseudonym,
    bearer,
    serverNonce,
    expiresAtUtc: input.expiresAtUtc,
  });
  input.runtime.sessions.set(bearer, session);
  return session;
}

export function sessionForBearer(runtime: CivicVerificationApiRuntime, bearer: string): VerifierApiSession | null {
  const session = runtime.sessions.get(bearer);
  if (!session) {
    return null;
  }
  return session;
}

export function purgeExpiredSessions(runtime: CivicVerificationApiRuntime, nowUtc: UtcInstant): void {
  for (const [bearer, session] of runtime.sessions.entries()) {
    if (nowUtc >= session.expiresAtUtc) {
      runtime.sessions.delete(bearer);
    }
  }
}

export function participationTokenDedupeKey(token: ParticipationTokenV1): string {
  return `${token.epochId}\0${token.preparedHex}`;
}

export function recordGoldRevealIfApplicable(input: {
  readonly runtime: CivicVerificationApiRuntime;
  readonly ballot: BallotPlaintext;
}): void {
  const outcomes = input.runtime.goldOutcomes.get(input.ballot.epoch);
  if (!outcomes?.has(input.ballot.claimId)) {
    return;
  }
  const outcome = outcomes.get(input.ballot.claimId)!;
  input.runtime.trackRecord.applyGold({
    pseudonym: input.ballot.epochPseudonym,
    claimId: input.ballot.claimId,
    epoch: input.ballot.epoch,
    rating: input.ballot.rating,
    outcome,
  });
}

export function rebuildEpochAssignments(runtime: CivicVerificationApiRuntime, epochId: string): void {
  const config = runtime.epochConfigs.get(epochId);
  if (!config) {
    return;
  }
  const params = SKYREY_VERIFICATION_PARAMS_TEST_FIXTURE;
  const registry = runtime.participation.entries().filter((entry) => entry.epochId === epochId);
  const record = buildAssignments({
    epoch: epochId,
    beaconDigest: config.beaconDigest,
    k: Math.min(params.assignKPerClaim, 3),
    claims: config.claims,
    registry,
  });
  runtime.assignments.set(epochId, record);
}