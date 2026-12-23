import { asUtcInstant, type UtcInstant } from '@solstice/domain';

import {
  ParticipationEpochRegistry,
  ParticipationTokenKeyRegistry,
} from '../privacy/participation-tokens.ts';
import type { AssignableClaim } from '../verification/assignment.ts';
import { InMemoryBallotStore } from '../verification/ballots.ts';
import { VerifierIssuerRegistry } from '../verification/identity.ts';
import { rebuildFixtureAssignments, SKYREY_VERIFICATION_FIXTURE_NOW } from './verification-handlers.ts';
import type { SkyreyVerificationApiContext } from './verification-context.ts';

export const SKYREY_VERIFICATION_FIXTURE_NETWORK_ID = 'net_sunrey_testnet_1' as const;
export const SKYREY_VERIFICATION_FIXTURE_EPOCH = '2026-W20' as const;
export const SKYREY_VERIFICATION_FIXTURE_BEACON = '22'.repeat(32);

const FIXTURE_CLAIMS: readonly AssignableClaim[] = Object.freeze([
  Object.freeze({
    claimId: 'claim.wave9.fixture',
    claimKind: 'FACT' as const,
    subjectId: 'inst.fixture.wave9',
    languages: Object.freeze(['en']),
  }),
]);

export function createSkyreyVerificationFixtureContext(input?: {
  readonly networkId?: string;
}): SkyreyVerificationApiContext & { refreshAssignments(): void; setClock(instant: UtcInstant): void } {
  const networkId = input?.networkId ?? SKYREY_VERIFICATION_FIXTURE_NETWORK_ID;
  const issuerRegistry = new VerifierIssuerRegistry();
  const tokenKeys = new ParticipationTokenKeyRegistry();
  const epochRegistry = new ParticipationEpochRegistry(issuerRegistry, tokenKeys);
  const ballotStore = new InMemoryBallotStore();
  const ballotWindow = Object.freeze({
    commitStartUtc: asUtcInstant('2026-05-01T00:00:00.000Z'),
    commitEndUtc: asUtcInstant('2026-05-05T00:00:00.000Z'),
    revealStartUtc: asUtcInstant('2026-05-05T00:00:00.000Z'),
    revealEndUtc: asUtcInstant('2026-05-10T00:00:00.000Z'),
  });
  const assignmentByEpoch = new Map<string, ReturnType<typeof rebuildFixtureAssignments>>();

  const refreshAssignments = () => {
    assignmentByEpoch.set(
      SKYREY_VERIFICATION_FIXTURE_EPOCH,
      rebuildFixtureAssignments({
        epochId: SKYREY_VERIFICATION_FIXTURE_EPOCH,
        beaconDigest: SKYREY_VERIFICATION_FIXTURE_BEACON,
        claims: FIXTURE_CLAIMS,
        registry: epochRegistry.entries(),
        k: 1,
      }),
    );
  };
  refreshAssignments();
  let clockInstant = SKYREY_VERIFICATION_FIXTURE_NOW;

  return Object.freeze({
    networkId,
    issuerRegistry,
    tokenKeys,
    epochRegistry,
    ballotStore,
    ballotWindow,
    assignmentByEpoch,
    clock: () => clockInstant,
    refreshAssignments,
    setClock: (instant: UtcInstant) => {
      clockInstant = instant;
    },
  });
}