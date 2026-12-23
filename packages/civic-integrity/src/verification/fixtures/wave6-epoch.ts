import { asUtcInstant } from '@solstice/domain';

import { claimId, createProposedClaim } from '../../status/status.ts';
import { createCivicSourceRegistry } from '../../sources/registry.ts';
import { wave4SourceAdmissions } from '../../sources/fixtures.ts';
import { applyTransition } from '../../status/transitions.ts';
import { q } from '../fixed.ts';
import { defaultSkyreyPobvParameters } from '../params.ts';
import type { ClaimVerificationContextV1, EpochPseudonym, RevealedBallotV1, VerifierTrackRecordV1 } from '../types.ts';
import type { SurpriseVectorV1 } from '../collusion.ts';
import type { SourceRevisionAdmissionIndex } from '../../gate/conditions.ts';

export const WAVE6_EPOCH_ID = 'civic.epoch.wave6.fixture.001' as const;
export const WAVE6_EPOCH_REFERENCE = 'epoch-ref-wave6-fixture-001' as const;
export const WAVE6_NOW_UTC = '2026-05-15T12:00:00.000Z' as const;
export const WAVE6_CHALLENGE_OPENED = '2026-04-20T00:00:00.000Z' as const;

export const WAVE6_BRIDGED_CLAIM_ID = 'civic.claim.wave6.bridged' as const;
export const WAVE6_PARTISAN_CLAIM_A = 'civic.claim.wave6.partisan.a' as const;
export const WAVE6_PARTISAN_CLAIM_B = 'civic.claim.wave6.partisan.b' as const;

const SOURCE_ID = 'civic.src.synthetic.alpina.gazette.en';
const SNAPSHOT_ID = 'snap.wave6.alpina.gazette.v1';
const REVISION_DIGEST = 'a'.repeat(64);

export function wave6RevisionIndex(): SourceRevisionAdmissionIndex {
  return Object.freeze({
    revisionDigestBySnapshotId: new Map([[SNAPSHOT_ID, REVISION_DIGEST]]),
    admittedRevisionDigestsBySource: new Map([[SOURCE_ID, new Set([REVISION_DIGEST])]]),
  });
}

export function wave6Registry() {
  return createCivicSourceRegistry(wave4SourceAdmissions());
}

function pseudonym(index: number): EpochPseudonym {
  return `ver.epo.wave6.p${index.toString().padStart(2, '0')}` as EpochPseudonym;
}

function trackFor(index: number): VerifierTrackRecordV1 {
  return Object.freeze({
    epochPseudonym: pseudonym(index),
    correctCount: 92n + BigInt(index % 3),
    totalCount: 100n,
    brierSumQ32: 0n,
  });
}

function supportiveBallot(index: number, rating: bigint, viewpoint: bigint): RevealedBallotV1 {
  return Object.freeze({
    nullifier: `null.wave6.${index.toString().padStart(3, '0')}`,
    epochPseudonym: pseudonym(index),
    ratingQ32: rating,
    viewpointQ32: viewpoint,
  });
}

export function wave6BridgedBallots(): readonly RevealedBallotV1[] {
  const ballots: RevealedBallotV1[] = [];
  for (let index = 0; index < 15; index += 1) {
    const viewpoint = index % 2 === 0 ? q(40n, 100n) : q(-35n, 100n);
    ballots.push(supportiveBallot(index, q(84n, 100n), viewpoint));
  }
  return Object.freeze(ballots);
}

export function wave6PartisanBallots(skewPositive: boolean): readonly RevealedBallotV1[] {
  const ballots: RevealedBallotV1[] = [];
  for (let index = 0; index < 15; index += 1) {
    const viewpoint = skewPositive ? q(90n, 100n) : q(-90n, 100n);
    ballots.push(supportiveBallot(index, q(70n, 100n), viewpoint));
  }
  return Object.freeze(ballots);
}

export function wave6TrackRecords(): readonly VerifierTrackRecordV1[] {
  return Object.freeze(Array.from({ length: 15 }, (_, index) => trackFor(index)));
}

export function wave6SurpriseVectors(): readonly SurpriseVectorV1[] {
  return Object.freeze([]);
}

export function wave6ClaimContext(claim: string): ClaimVerificationContextV1 {
  return Object.freeze({
    claimId: claimId(claim),
    subjectKind: 'PUBLIC_AUTHORITY',
    sourceId: SOURCE_ID,
    citedSnapshotIds: Object.freeze([SNAPSHOT_ID]),
    citedRevisionDigests: Object.freeze([REVISION_DIGEST]),
    status: 'UNDER_VERIFICATION',
    challengeWindowOpenedAtUtc: WAVE6_CHALLENGE_OPENED,
    successfulChallenge: false,
  });
}

export function wave6UnderVerificationClaim(id: string) {
  const proposed = createProposedClaim({
    claimId: claimId(id),
    recordedAt: asUtcInstant('2026-04-01T00:00:00.000Z'),
  });
  const under = applyTransition(proposed, 'UNDER_VERIFICATION', asUtcInstant('2026-04-02T00:00:00.000Z'));
  if (!under.ok) {
    throw new Error(under.error.message);
  }
  return under.value;
}

export function wave6Params() {
  return defaultSkyreyPobvParameters();
}