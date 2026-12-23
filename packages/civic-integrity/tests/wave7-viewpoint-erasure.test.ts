import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant, isOk } from '@solstice/domain';

import { runVerificationEpochGate, type GateClaimContext, type GateEpochInput, type GateRevealedBallot } from '../src/gate/runtime.ts';
import { createCivicSourceRegistry } from '../src/sources/registry.ts';
import { claimId, createProposedClaim, type Claim } from '../src/status/status.ts';
import { applyTransition } from '../src/status/transitions.ts';
import { gateDecisionRecordDigests } from '../src/verification/epoch-root.ts';
import { ONE } from '../src/verification/fixed.ts';
import { claimNullifier } from '../src/verification/identity.ts';
import { SKYREY_VERIFICATION_PARAMS_TEST_FIXTURE } from '../src/verification/params.ts';
import { selectTrustedCoreMembership } from '../src/verification/trusted-core.ts';
import type { TrackRecordCounters } from '../src/verification/track-record.ts';
import {
  assertDurableViewpointErasure,
  DURABLE_VERIFICATION_EPOCH_SEAL_SCHEMA,
  findViewpointMaterialPaths,
  sealVerificationEpochDurable,
} from '../src/verification/viewpoint-erasure.ts';

const EPOCH = 'epoch:wave7-viewpoint-erasure';
const OPENED = '2026-07-01T00:00:00.000Z';
const NOW = '2026-07-20T00:00:00.000Z';
const SOURCE = 'civic.src.fixture.viewpoint-erasure';
const SNAPSHOT = 'snap.fixture.viewpoint.1';
const REVISION = 'rev.fixture.viewpoint.1';

const campA = Array.from({ length: 12 }, (_, i) => `psi.ve.a.${String(i).padStart(2, '0')}`);
const campB = Array.from({ length: 12 }, (_, i) => `psi.ve.b.${String(i).padStart(2, '0')}`);
const partisanA = ['claim.ve.partisan-a.0', 'claim.ve.partisan-a.1'];
const partisanB = ['claim.ve.partisan-b.0', 'claim.ve.partisan-b.1'];
const BRIDGED = 'claim.ve.bridged';

function underVerification(id: string): Claim {
  const proposed = createProposedClaim({ claimId: claimId(id), recordedAt: asUtcInstant(OPENED) });
  const result = applyTransition(proposed as Claim & { readonly status: 'PROPOSED' }, 'UNDER_VERIFICATION', asUtcInstant(OPENED));
  assert.ok(isOk(result));
  return result.value;
}

function context(id: string): GateClaimContext {
  return Object.freeze({
    claim: underVerification(id),
    subjectKind: 'INSTITUTION',
    sourceId: SOURCE,
    citedSnapshotIds: [SNAPSHOT],
    challengeWindowOpenedAtUtc: OPENED,
    successfulChallenge: false,
    workPackageRecords: [],
  });
}

function ballots(): GateRevealedBallot[] {
  const rows: GateRevealedBallot[] = [];
  const push = (psi: string, claim: string, rating: bigint) =>
    rows.push({ claimId: claim, epochPseudonym: psi, nullifier: claimNullifier(psi, claim, EPOCH), rating, revealState: 'REVEALED' });
  for (const c of partisanA) {
    for (const v of campA) push(v, c, ONE);
    for (const v of campB) push(v, c, 0n);
  }
  for (const c of partisanB) {
    for (const v of campB) push(v, c, ONE);
    for (const v of campA) push(v, c, 0n);
  }
  for (const v of [...campA, ...campB]) push(v, BRIDGED, ONE);
  return rows;
}

function epochInput(): GateEpochInput {
  const all = [...campA, ...campB];
  const trackRecords = new Map<string, TrackRecordCounters>();
  for (const v of all) trackRecords.set(`rec.${v}`, { correct: 40n, total: 42n });
  return Object.freeze({
    epochId: EPOCH,
    epochReference: `epoch:${EPOCH}`,
    nowUtc: NOW,
    beaconSeed: Buffer.alloc(32, 9),
    params: SKYREY_VERIFICATION_PARAMS_TEST_FIXTURE,
    sourceRegistry: createCivicSourceRegistry([{ sourceId: SOURCE } as never]),
    revisionIndex: {
      revisionDigestBySnapshotId: new Map([[SNAPSHOT, REVISION]]),
      admittedRevisionDigestsBySource: new Map([[SOURCE, new Set([REVISION])]]),
    },
    verifiers: all.map((v, i) => ({ epochPseudonym: v, recordPseudonym: `rec.${v}`, issuerId: `issuer.${i % 8}` })),
    trackRecords,
    coreMembership: selectTrustedCoreMembership({ epoch: EPOCH, counters: trackRecords }),
    ballots: ballots(),
    claims: [BRIDGED, ...partisanA, ...partisanB].map((id) => context(id)),
  });
}

describe('P7.4 viewpoint erasure (durable storage)', () => {
  const outcome = runVerificationEpochGate(epochInput());
  const records = outcome.claims.flatMap((c) => (isOk(c.result) ? [c.result.value.gateDecisionRecord] : []));
  const rootExtras = {
    beaconDigest: 'aa'.repeat(32),
    epochRegistryRootDigest: 'bb'.repeat(32),
    assignmentRootDigest: 'cc'.repeat(32),
    ballotCommitmentRootDigest: 'dd'.repeat(32),
    revealRootDigest: 'ee'.repeat(32),
    coreMembershipDigest: epochInput().coreMembership.membershipDigest,
    gateDecisionRecordDigests: gateDecisionRecordDigests(records),
    trackRecordUpdateDigests: ['ff'.repeat(32)],
  };
  const seal = sealVerificationEpochDurable(EPOCH, outcome, rootExtras);

  it('durable seal carries only bridging digests, not factor maps', () => {
    assert.equal(seal.schemaVersion, DURABLE_VERIFICATION_EPOCH_SEAL_SCHEMA);
    assert.equal(seal.coreModelDigest, outcome.coreModel.digest);
    assert.equal(seal.foldedModelDigest, outcome.folded.digest);
    assert.match(seal.sealDigest, /^[0-9a-f]{64}$/u);
    assertDurableViewpointErasure(seal);
  });

  it('rejects persisting the full in-memory gate outcome (maps would deanonymise viewpoints)', () => {
    const paths = findViewpointMaterialPaths(outcome);
    assert.ok(paths.some((p) => p.includes('coreModel') || p.includes('folded') || p.includes('fV')));
    assert.throws(() => assertDurableViewpointErasure(outcome));
  });

  it('serialized durable seal does not embed per-voter factor map entries', () => {
    const serialized = JSON.stringify(seal);
    for (const voter of outcome.folded.fV.keys()) {
      assert.equal(serialized.includes(voter), false, `epoch pseudonym ${voter} must not appear in durable seal`);
    }
    assert.equal(serialized.includes('"fV"'), false);
    assert.equal(serialized.includes('"fC"'), false);
  });

  it('is reproducible for the same epoch inputs', () => {
    const again = sealVerificationEpochDurable(EPOCH, runVerificationEpochGate(epochInput()), rootExtras);
    assert.equal(again.sealDigest, seal.sealDigest);
    assert.equal(again.verificationEpochRoot, seal.verificationEpochRoot);
  });
});