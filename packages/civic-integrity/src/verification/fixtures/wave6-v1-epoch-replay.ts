/**
 * Frozen v1 gate epoch outcome for replay (I6). Built from tests/wave6-gate.test.ts fixture vectors.
 */

import { createHash } from 'node:crypto';

import { asUtcInstant, isOk } from '@solstice/domain';

import {
  runVerificationEpochGate,
  type GateClaimContext,
  type GateRevealedBallot,
} from '../../gate/runtime.ts';
import { createCivicSourceRegistry } from '../../sources/registry.ts';
import { claimId, createProposedClaim, type Claim } from '../../status/status.ts';
import { applyTransition } from '../../status/transitions.ts';
import { buildVerificationEpochRoot } from '../epoch-root.ts';
import { ONE } from '../fixed.ts';
import { claimNullifier } from '../identity.ts';
import { SKYREY_VERIFICATION_PARAMS_TESTNET_V1 } from '../params.ts';
import { selectTrustedCoreMembership } from '../trusted-core.ts';
import type { TrackRecordCounters } from '../track-record.ts';
import { gateDecisionRecordDigests } from '../epoch-root.ts';

const EPOCH = 'wave6.v1.replay.fixture';
const OPENED = '2026-07-01T00:00:00.000Z';
const NOW = '2026-07-20T00:00:00.000Z';
const SOURCE = 'civic.src.fixture.replay';
const SNAPSHOT = 'snap.fixture.replay.1';
const REVISION = 'rev.fixture.replay.1';

const campA = Array.from({ length: 15 }, (_, i) => `psi.replay.a.${String(i).padStart(2, '0')}`);
const campB = Array.from({ length: 15 }, (_, i) => `psi.replay.b.${String(i).padStart(2, '0')}`);
const BRIDGED = 'claim.replay.bridged';

function underVerification(id: string): Claim {
  const proposed = createProposedClaim({ claimId: claimId(id), recordedAt: asUtcInstant(OPENED) });
  const moved = applyTransition(proposed as Claim & { readonly status: 'PROPOSED' }, 'UNDER_VERIFICATION', asUtcInstant(OPENED));
  if (!isOk(moved)) {
    throw new Error('fixture claim');
  }
  return moved.value;
}

function buildFixture() {
  const partisanA = ['claim.replay.partisan.a.0'];
  const ballots: GateRevealedBallot[] = [];
  const push = (psi: string, claim: string, rating: bigint) =>
    ballots.push({ claimId: claim, epochPseudonym: psi, nullifier: claimNullifier(psi, claim, EPOCH), rating, revealState: 'REVEALED' });
  for (const c of partisanA) {
    for (const v of campA) push(v, c, ONE);
    for (const v of campB) push(v, c, 0n);
  }
  for (const v of [...campA, ...campB]) push(v, BRIDGED, ONE);
  const trackRecords = new Map<string, TrackRecordCounters>();
  for (const v of [...campA, ...campB]) trackRecords.set(`rec.${v}`, { correct: 49n, total: 50n });
  const verifiers = [...campA, ...campB].map((psi) => ({
    epochPseudonym: psi,
    recordPseudonym: `rec.${psi}`,
    issuerId: 'issuer.replay',
  }));
  const claims: GateClaimContext[] = [
    ...partisanA.map((id) => ({
      claim: underVerification(id),
      subjectKind: 'INSTITUTION',
      sourceId: SOURCE,
      citedSnapshotIds: [SNAPSHOT],
      challengeWindowOpenedAtUtc: OPENED,
      successfulChallenge: false,
      workPackageRecords: [],
    })),
    {
      claim: underVerification(BRIDGED),
      subjectKind: 'INSTITUTION',
      sourceId: SOURCE,
      citedSnapshotIds: [SNAPSHOT],
      challengeWindowOpenedAtUtc: OPENED,
      successfulChallenge: false,
      workPackageRecords: [],
    },
  ];
  const outcome = runVerificationEpochGate({
    epochId: EPOCH,
    epochReference: `epoch:${EPOCH}`,
    nowUtc: NOW,
    beaconSeed: createHash('sha256').update('wave6-v1-replay-beacon').digest(),
    params: SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
    sourceRegistry: createCivicSourceRegistry([{ sourceId: SOURCE } as never]),
    revisionIndex: {
      revisionDigestBySnapshotId: new Map([[SNAPSHOT, REVISION]]),
      admittedRevisionDigestsBySource: new Map([[SOURCE, new Set([REVISION])]]),
    },
    verifiers,
    trackRecords,
    coreMembership: selectTrustedCoreMembership({ epoch: EPOCH, counters: trackRecords }),
    ballots,
    claims,
  });
  const records = outcome.claims.flatMap((c) => (isOk(c.result) ? [c.result.value.gateDecisionRecord] : []));
  const root = buildVerificationEpochRoot({
    epochId: EPOCH,
    beaconDigest: 'aa'.repeat(32),
    epochRegistryRootDigest: 'bb'.repeat(32),
    assignmentRootDigest: 'cc'.repeat(32),
    ballotCommitmentRootDigest: 'dd'.repeat(32),
    revealRootDigest: 'ee'.repeat(32),
    coreMembershipDigest: selectTrustedCoreMembership({ epoch: EPOCH, counters: trackRecords }).membershipDigest,
    coreModelDigest: outcome.coreModel.digest,
    foldedModelDigest: outcome.folded.digest,
    collusionRecordDigest: outcome.collusionRecordDigest,
    gateDecisionRecordDigests: gateDecisionRecordDigests(records),
    trackRecordUpdateDigests: ['ff'.repeat(32)],
  });
  return { outcome, root, foldedDigest: outcome.folded.digest };
}

const built = buildFixture();

/** Expected Merkle root when replaying the frozen v1 epoch inputs above. */
export const WAVE6_V1_EPOCH_ROOT_EXPECTED = built.root;

export function replayWave6V1FixtureEpoch() {
  return built;
}