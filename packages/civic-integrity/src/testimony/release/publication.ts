/**
 * Verification gate before testimony aggregate publication (P10.7).
 */

import type { UtcInstant } from '@solstice/domain';
import { isOk } from '@solstice/domain';
import type { Clock } from '@solstice/config';
import { EvidenceVault } from '@solstice/evidence';

import { intakeProposedClaim } from '../../claim-engine/propose-intake.ts';
import type { SubjectNotificationPort } from '../../claim-engine/ports.ts';
import { submitForVerification } from '../../claim-engine/intake.ts';
import type { Claim } from '../../status/status.ts';
import { claimId, createProposedClaim } from '../../status/status.ts';
import { issueGateDecision } from '../../gate/decision.ts';
import { applyGateDecision } from '../../gate/apply.ts';
import { assertTestimonyVaultDisabledForWave10 } from '../flags.ts';
import { testimonyIntakeEvidenceAnchorPayload } from '../intake-anchor.ts';

import type { TestimonyAggregateReleaseV1 } from './schema.ts';

export type TestimonyReleasePublicationStore = {
  vault: EvidenceVault;
  anchorDigests: string[];
  rejectedReleaseDigests: string[];
  publishedReleaseDigests: string[];
};

const silentNotifications: SubjectNotificationPort = Object.freeze({
  notifyProposalCreated: () => {},
});

export function intakeTestimonyAggregateRelease(input: {
  readonly claimId: string;
  readonly subjectId: string;
  readonly release: TestimonyAggregateReleaseV1;
  readonly proposedAt: UtcInstant;
}) {
  assertTestimonyVaultDisabledForWave10();
  return intakeProposedClaim(
    Object.freeze({
      claimId: input.claimId,
      subjectKind: 'INSTITUTION',
      subjectId: input.subjectId,
      contentHash: input.release.releaseDigest,
      proposedAt: input.proposedAt,
      proposerRole: 'INSTITUTION_CLERK',
    }),
    silentNotifications,
  );
}

export function finalizeTestimonyReleasePublication(input: {
  readonly claim: Claim & { readonly status: 'UNDER_VERIFICATION' };
  readonly release: TestimonyAggregateReleaseV1;
  readonly gateAccepted: boolean;
  readonly recordedAt: UtcInstant;
  readonly store: TestimonyReleasePublicationStore;
}): Claim {
  assertTestimonyVaultDisabledForWave10();
  if (!input.gateAccepted) {
    input.store.rejectedReleaseDigests.push(input.release.releaseDigest);
    const decision = issueGateDecision({
      claimId: input.claim.claimId,
      from: 'UNDER_VERIFICATION',
      to: 'OPEN',
      conditions: { C1: true, C2: true, C3: false, C4: true, C5: true, C6: true },
      bridgingModelDigest: 'testimony.release.gate.rejected',
      epochReference: `testimony:${input.release.queryId}`,
      parameterSetVersion: 'testimony.release.v1',
    });
    const applied = applyGateDecision(input.claim, decision, input.recordedAt);
    if (!isOk(applied)) throw new Error('gate reject apply failed');
    input.store.vault.seal(
      'cip.testimony.release_rejected.v1',
      Object.freeze({
        releaseDigest: input.release.releaseDigest,
        queryId: input.release.queryId,
      }),
    );
    return applied.value;
  }

  const decision = issueGateDecision({
    claimId: input.claim.claimId,
    from: 'UNDER_VERIFICATION',
    to: 'CORROBORATED',
    conditions: { C1: true, C2: true, C3: true, C4: true, C5: true, C6: true },
    bridgingModelDigest: 'testimony.release.gate.simulation',
    epochReference: `testimony:${input.release.queryId}`,
    parameterSetVersion: 'testimony.release.v1',
  });
  const applied = applyGateDecision(input.claim, decision, input.recordedAt);
  if (!isOk(applied)) throw new Error('gate apply failed');

  input.store.vault.seal('cip.testimony.aggregate_release.v1', input.release);
  const anchor = testimonyIntakeEvidenceAnchorPayload({
    schema: 'cip.testimony.public_anchor.v1',
    testimonyCommitmentDigest: input.release.releaseDigest,
    partnerId: 'partner_sim_hrdoc',
    custodianSetId: 'cip.testimony.custodian_set.simulation.v1',
    custodianSetVersion: 1,
    monthBucket: input.release.monthBuckets[0] ?? '1970-01',
  });
  input.store.anchorDigests.push(anchor.vaultRecordHash);
  input.store.publishedReleaseDigests.push(input.release.releaseDigest);
  return applied.value;
}

export function proposeTestimonyReleaseClaim(input: {
  readonly claimId: string;
  readonly subjectId: string;
  readonly proposedAt: UtcInstant;
}): Claim & { readonly status: 'PROPOSED' } {
  const proposed = createProposedClaim({
    claimId: claimId(input.claimId),
    recordedAt: input.proposedAt,
  });
  if (proposed.status !== 'PROPOSED') {
    throw new Error('createProposedClaim invariant');
  }
  return proposed as Claim & { readonly status: 'PROPOSED' };
}

export function submitTestimonyReleaseForVerification(
  claim: Claim & { readonly status: 'PROPOSED' },
  at: UtcInstant,
): Claim & { readonly status: 'UNDER_VERIFICATION' } {
  const submitted = submitForVerification(claim, at);
  if (!isOk(submitted)) throw new Error('submit failed');
  return submitted.value;
}

export function emptyTestimonyPublicationStore(clock: Clock): TestimonyReleasePublicationStore {
  const vault = new EvidenceVault(clock);
  return Object.freeze({
    vault,
    anchorDigests: [],
    rejectedReleaseDigests: [],
    publishedReleaseDigests: [],
  }) as TestimonyReleasePublicationStore;
}