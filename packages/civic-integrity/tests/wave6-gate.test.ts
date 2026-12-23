import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant, isOk } from '@solstice/domain';

import { issueGateDecision } from '../src/gate/decision.ts';
import {
  decideGateTarget,
  evaluateC4Disputed,
  runVerificationEpochGate,
  type GateClaimContext,
  type GateEpochInput,
  type GateRevealedBallot,
} from '../src/gate/runtime.ts';
import { createCivicSourceRegistry } from '../src/sources/registry.ts';
import { claimId, createProposedClaim, type Claim } from '../src/status/status.ts';
import { applyTransition } from '../src/status/transitions.ts';
import {
  buildVerificationEpochRoot,
  gateDecisionRecordDigests,
  replayVerificationEpochRoot,
  verificationEpochRootLeaves,
} from '../src/verification/epoch-root.ts';
import { ONE, q } from '../src/verification/fixed.ts';
import { claimNullifier } from '../src/verification/identity.ts';
import { SKYREY_VERIFICATION_PARAMS_TESTNET_V1 } from '../src/verification/params.ts';
import { selectTrustedCoreMembership } from '../src/verification/trusted-core.ts';
import type { TrackRecordCounters } from '../src/verification/track-record.ts';

const EPOCH = '2026-W30';
const OPENED = '2026-07-01T00:00:00.000Z';
const NOW = '2026-07-20T00:00:00.000Z';
const SOURCE = 'civic.src.fixture.gate';
const SNAPSHOT = 'snap.fixture.gate.1';
const REVISION = 'rev.fixture.gate.1';

const campA = Array.from({ length: 15 }, (_, i) => `psi.a.${String(i).padStart(2, '0')}`);
const campB = Array.from({ length: 15 }, (_, i) => `psi.b.${String(i).padStart(2, '0')}`);
const brigade = Array.from({ length: 6 }, (_, i) => `psi.brigade.${i}`);

const partisanA = Array.from({ length: 4 }, (_, i) => `claim.gate.partisan-a.${i}`);
const partisanB = Array.from({ length: 4 }, (_, i) => `claim.gate.partisan-b.${i}`);
const rejected = ['claim.gate.rejected.0', 'claim.gate.rejected.1'];
const BRIDGED = 'claim.gate.bridged';

function underVerification(id: string): Claim {
  const proposed = createProposedClaim({ claimId: claimId(id), recordedAt: asUtcInstant(OPENED) });
  const result = applyTransition(proposed as Claim & { readonly status: 'PROPOSED' }, 'UNDER_VERIFICATION', asUtcInstant(OPENED));
  assert.ok(isOk(result));
  return result.value;
}

function context(id: string, overrides: Partial<GateClaimContext> = {}): GateClaimContext {
  return Object.freeze({
    claim: underVerification(id),
    subjectKind: 'INSTITUTION',
    sourceId: SOURCE,
    citedSnapshotIds: [SNAPSHOT],
    challengeWindowOpenedAtUtc: OPENED,
    successfulChallenge: false,
    workPackageRecords: [],
    ...overrides,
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
  for (const c of rejected) for (const v of [...campA, ...campB]) push(v, c, 0n);
  for (const v of [...campA, ...campB]) push(v, BRIDGED, ONE);
  // A low-reputation brigade copies camp A and pushes the camp-A partisan claims.
  for (const v of brigade) {
    for (const c of partisanA) push(v, c, ONE);
    for (const c of partisanB) push(v, c, 0n);
    push(v, BRIDGED, ONE);
  }
  return rows;
}

function epochInput(overrides: Partial<GateEpochInput> = {}): GateEpochInput {
  const all = [...campA, ...campB, ...brigade];
  const trackRecords = new Map<string, TrackRecordCounters>();
  for (const v of [...campA, ...campB]) trackRecords.set(`rec.${v}`, { correct: 49n, total: 50n });
  for (const v of brigade) trackRecords.set(`rec.${v}`, { correct: 3n, total: 20n });
  return Object.freeze({
    epochId: EPOCH,
    epochReference: `epoch:${EPOCH}`,
    nowUtc: NOW,
    beaconSeed: Buffer.alloc(32, 7),
    params: SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
    sourceRegistry: createCivicSourceRegistry([{ sourceId: SOURCE } as never]),
    revisionIndex: {
      revisionDigestBySnapshotId: new Map([[SNAPSHOT, REVISION]]),
      admittedRevisionDigestsBySource: new Map([[SOURCE, new Set([REVISION])]]),
    },
    verifiers: all.map((v, i) => ({ epochPseudonym: v, recordPseudonym: `rec.${v}`, issuerId: `issuer.${i % 12}` })),
    trackRecords,
    coreMembership: selectTrustedCoreMembership({ epoch: EPOCH, counters: trackRecords }),
    ballots: ballots(),
    claims: [BRIDGED, ...partisanA, ...partisanB, ...rejected].map((id) => context(id)),
    ...overrides,
  });
}

describe('P6.8 verification gate runtime', () => {
  const outcome = runVerificationEpochGate(epochInput());
  const byId = new Map(outcome.claims.map((c) => [c.claimId, c] as const));

  it('end to end: the bridged claim is corroborated with all six conditions; partisan claims stay OPEN', () => {
    const bridged = byId.get(BRIDGED)!;
    assert.equal(bridged.target, 'CORROBORATED');
    assert.ok(bridged.metrics.coreInterceptQ32! >= SKYREY_VERIFICATION_PARAMS_TESTNET_V1.betaPlusQ32);
    for (const key of ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'] as const) assert.equal(bridged.conditions[key], true, key);
    assert.ok(isOk(bridged.result));
    if (isOk(bridged.result)) {
      assert.equal(bridged.result.value.claim.status, 'CORROBORATED');
      assert.equal(bridged.result.value.statusChangedEvent.toStatus, 'CORROBORATED');
      assert.equal(bridged.result.value.gateDecision.bridgingModelDigest, outcome.folded.digest);
    }
    for (const c of [...partisanA, ...partisanB]) {
      assert.equal(byId.get(c)!.target, 'OPEN', `${c} stays open`);
    }
  });

  it('the brigade gains nothing: core intercepts ignore it and partisan claims stay below beta_plus', () => {
    assert.ok(!outcome.corePseudonyms.some((p) => brigade.includes(p)));
    for (const c of partisanA) {
      assert.ok(byId.get(c)!.metrics.coreInterceptQ32! < SKYREY_VERIFICATION_PARAMS_TESTNET_V1.betaPlusQ32);
    }
  });

  it('each condition failing on its own blocks CORROBORATED', () => {
    const cases: Array<[string, Partial<GateEpochInput> | ((i: GateEpochInput) => GateEpochInput)]> = [
      ['C1', (i) => ({ ...i, claims: [context(BRIDGED, { citedSnapshotIds: ['snap.unadmitted'] })] })],
      ['C2', (i) => ({ ...i, claims: [context(BRIDGED, { subjectKind: 'PERSON' })] })],
      ['C3', (i) => ({ ...i, params: { ...i.params, quorum: 1000 } })],
      ['C4', (i) => ({ ...i, params: { ...i.params, betaPlusQ32: ONE } })],
      ['C5', (i) => ({ ...i, claims: [context(BRIDGED, { challengeWindowOpenedAtUtc: '2026-07-15T00:00:00.000Z' })] })],
      ['C6', (i) => ({ ...i, claims: [context(BRIDGED, { workPackageRecords: [{ email: 'x@example.test' }] })] })],
    ];
    for (const [key, change] of cases) {
      const base = epochInput();
      const input = typeof change === 'function' ? change(base) : { ...base, ...change };
      const result = runVerificationEpochGate(input).claims.find((c) => c.claimId === BRIDGED)!;
      assert.notEqual(result.target, 'CORROBORATED', `${key} must block`);
      assert.equal(result.conditions[key as 'C1'], false, `${key} recorded false`);
      if (key === 'C1') assert.equal(result.target, 'NEEDS_EVIDENCE');
    }
  });

  it('a successful challenge blocks corroboration (C5) and the same path serves rebuttals', () => {
    const challenged = runVerificationEpochGate(
      epochInput({ claims: [context(BRIDGED, { successfulChallenge: true })] }),
    ).claims[0]!;
    assert.equal(challenged.conditions.C5, false);
    assert.equal(challenged.target, 'OPEN');
  });

  it('the mirror condition gives DISPUTED', () => {
    const metrics = {
      coreModelMuQ32: 0n,
      coreInterceptQ32: -q(50n, 100n),
      bridgedLevelQ32: q(20n, 100n),
      weightedSupportQ32: q(10n, 100n),
      supportingDispersionQ32: 0n,
      opposingDispersionQ32: q(45n, 100n),
      coordinationFlagged: false,
      distinctNullifiers: 30,
    };
    const disputedC4 = evaluateC4Disputed(metrics, SKYREY_VERIFICATION_PARAMS_TESTNET_V1);
    assert.equal(disputedC4, true);
    assert.equal(decideGateTarget({ c1: true, c2: true, c3: true, c5: true, c6: true, corroborationC4: false, disputedC4 }), 'DISPUTED');
    assert.equal(
      evaluateC4Disputed({ ...metrics, coordinationFlagged: true, bridgedLevelQ32: metrics.bridgedLevelQ32 }, SKYREY_VERIFICATION_PARAMS_TESTNET_V1),
      false,
    );
  });

  it('a decision cannot claim CORROBORATED with a false condition or OPEN with all true', () => {
    const base = {
      claimId: claimId('claim.decision.check'),
      from: 'UNDER_VERIFICATION' as const,
      bridgingModelDigest: 'aa'.repeat(32),
      epochReference: 'epoch:x',
      parameterSetVersion: 'p',
    };
    const all = { C1: true, C2: true, C3: true, C4: true, C5: true, C6: true };
    assert.throws(() => issueGateDecision({ ...base, to: 'CORROBORATED', conditions: { ...all, C4: false } }));
    assert.throws(() => issueGateDecision({ ...base, to: 'OPEN', conditions: all }));
    assert.throws(() => issueGateDecision({ ...base, to: 'NEEDS_EVIDENCE', conditions: all }));
  });

  it('the verification epoch root replays byte for byte and changes with any input', () => {
    const records = outcome.claims.flatMap((c) => (isOk(c.result) ? [c.result.value.gateDecisionRecord] : []));
    const inputs = {
      epochId: EPOCH,
      beaconDigest: '11'.repeat(32),
      epochRegistryRootDigest: '22'.repeat(32),
      assignmentRootDigest: '33'.repeat(32),
      ballotCommitmentRootDigest: '44'.repeat(32),
      revealRootDigest: '55'.repeat(32),
      coreMembershipDigest: epochInput().coreMembership.membershipDigest,
      coreModelDigest: outcome.coreModel.digest,
      foldedModelDigest: outcome.folded.digest,
      collusionRecordDigest: outcome.collusionRecordDigest,
      gateDecisionRecordDigests: gateDecisionRecordDigests(records),
      trackRecordUpdateDigests: ['66'.repeat(32)],
    };
    const root = buildVerificationEpochRoot(inputs);
    assert.equal(replayVerificationEpochRoot({ ...inputs, gateDecisionRecordDigests: [...inputs.gateDecisionRecordDigests].reverse() }), root);
    assert.notEqual(buildVerificationEpochRoot({ ...inputs, revealRootDigest: '56'.repeat(32) }), root);
    assert.equal(verificationEpochRootLeaves(inputs).length, 11);
    const again = runVerificationEpochGate(epochInput());
    assert.equal(again.folded.digest, outcome.folded.digest, 'the whole epoch is deterministic');
  });
});
