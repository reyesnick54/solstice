import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { lintSkyReyCipSource } from '../../../tools/architectural-linter/src/skyrey-constitution.ts';
import { runVerificationGate } from '../src/gate/runtime.ts';
import {
  buildVerificationEpochRoot,
  gateDecisionRecordDigests,
  replayVerificationEpochRoot,
  trackRecordUpdateDigests,
  VERIFICATION_EPOCH_ROOT_ANCHOR_SCHEMA,
} from '../src/verification/epoch-root.ts';
import {
  WAVE6_BRIDGED_CLAIM_ID,
  WAVE6_EPOCH_ID,
  WAVE6_EPOCH_REFERENCE,
  WAVE6_NOW_UTC,
  WAVE6_PARTISAN_CLAIM_A,
  WAVE6_PARTISAN_CLAIM_B,
  wave6BridgedBallots,
  wave6ClaimContext,
  wave6Params,
  wave6PartisanBallots,
  wave6Registry,
  wave6RevisionIndex,
  wave6SurpriseVectors,
  wave6TrackRecords,
  wave6UnderVerificationClaim,
} from '../src/verification/fixtures/wave6-epoch.ts';
import { applyTransition } from '../src/status/transitions.ts';
import { asUtcInstant } from '@solstice/domain';
const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');

function baseGateInput(claimKey: string, ballots = wave6BridgedBallots()) {
  const claim = wave6UnderVerificationClaim(claimKey);
  return {
    epochId: WAVE6_EPOCH_ID,
    epochReference: WAVE6_EPOCH_REFERENCE,
    params: wave6Params(),
    registry: wave6Registry(),
    revisionIndex: wave6RevisionIndex(),
    nowUtc: WAVE6_NOW_UTC,
    claim,
    context: wave6ClaimContext(claimKey),
    ballots,
    trackRecords: wave6TrackRecords(),
    surpriseVectors: wave6SurpriseVectors(),
    workPackageRecords: [Object.freeze({ claimRef: claimKey, ballotsDigest: 'abc' })],
  };
}

describe('Wave 6 verification gate', () => {
  it('corroborates bridged claim on synthetic fixtures', () => {
    const outcome = runVerificationGate(baseGateInput(WAVE6_BRIDGED_CLAIM_ID));
    assert.equal(outcome.ok, true);
    if (outcome.ok) {
      assert.equal(outcome.value.claim.status, 'CORROBORATED');
      assert.equal(outcome.value.gateDecision.conditions.C4, true);
    }
  });

  it('leaves partisan claims OPEN when dispersion fails', () => {
    for (const [claimKey, ballots] of [
      [WAVE6_PARTISAN_CLAIM_A, wave6PartisanBallots(true)],
      [WAVE6_PARTISAN_CLAIM_B, wave6PartisanBallots(false)],
    ] as const) {
      const outcome = runVerificationGate(baseGateInput(claimKey, ballots));
      assert.equal(outcome.ok, true);
      if (outcome.ok) {
        assert.equal(outcome.value.claim.status, 'OPEN');
      }
    }
  });

  const blockers: Array<{
    name: string;
    mutate: (input: ReturnType<typeof baseGateInput>) => ReturnType<typeof baseGateInput>;
  }> = [
    {
      name: 'C1 source admission',
      mutate: (input) => ({
        ...input,
        revisionIndex: {
          revisionDigestBySnapshotId: new Map(),
          admittedRevisionDigestsBySource: new Map(),
        },
      }),
    },
    {
      name: 'C2 institutional subject',
      mutate: (input) => ({
        ...input,
        context: { ...input.context, subjectKind: 'PERSON' as never },
      }),
    },
    {
      name: 'C3 quorum',
      mutate: (input) => ({ ...input, ballots: input.ballots.slice(0, 5) }),
    },
    {
      name: 'C4 bridged support',
      mutate: (input) => ({
        ...input,
        ballots: input.ballots.map((row) => ({ ...row, ratingQ32: 0n })),
      }),
    },
    {
      name: 'C5 challenge window',
      mutate: (input) => ({ ...input, nowUtc: '2026-04-21T00:00:00.000Z' }),
    },
    {
      name: 'C6 I3 scan',
      mutate: (input) => ({
        ...input,
        workPackageRecords: [Object.freeze({ email: 'blocked@example.com' })],
      }),
    },
  ];

  for (const blocker of blockers) {
    it(`blocks CORROBORATED when ${blocker.name} fails`, () => {
      const outcome = runVerificationGate(blocker.mutate(baseGateInput(WAVE6_BRIDGED_CLAIM_ID)));
      assert.equal(outcome.ok, true);
      if (outcome.ok) {
        assert.notEqual(outcome.value.claim.status, 'CORROBORATED');
      }
    });
  }

  it('produces DISPUTED under mirror conditions', () => {
    const input = baseGateInput(WAVE6_BRIDGED_CLAIM_ID);
    const disputedBallots = input.ballots.map((row) => ({
      ...row,
      ratingQ32: 0n,
    }));
    const outcome = runVerificationGate({
      ...input,
      ballots: disputedBallots,
      surpriseVectors: [],
    });
    assert.equal(outcome.ok, true);
    if (outcome.ok) {
      assert.equal(outcome.value.claim.status, 'DISPUTED');
    }
  });

  it('rebuttal (CHALLENGED) uses the same gate runtime path', () => {
    const corroborated = runVerificationGate(baseGateInput(WAVE6_BRIDGED_CLAIM_ID));
    assert.equal(corroborated.ok, true);
  if (!corroborated.ok) {
      return;
    }
    const challenged = applyTransition(
      corroborated.value.claim as typeof corroborated.value.claim & { status: 'CORROBORATED' },
      'CHALLENGED',
      asUtcInstant(WAVE6_NOW_UTC),
    );
    assert.equal(challenged.ok, true);
    if (!challenged.ok) {
      return;
    }
    const input = {
      ...baseGateInput(WAVE6_BRIDGED_CLAIM_ID),
      claim: challenged.value,
      context: { ...wave6ClaimContext(WAVE6_BRIDGED_CLAIM_ID), status: 'CHALLENGED' as const },
    };
    const outcome = runVerificationGate(input);
    assert.equal(outcome.ok, true);
    if (outcome.ok) {
      assert.equal(outcome.value.gateDecision.from, 'CHALLENGED');
    }
  });

  it('replays verification epoch root identically', () => {
    const gateRecords = [
      Object.freeze({
        schemaVersion: 'cip.gate_decision.v1' as const,
        claimId: WAVE6_BRIDGED_CLAIM_ID,
        decisionId: 'decision-1',
        inputsDigest: 'b'.repeat(64),
        bridgingModelDigest: 'c'.repeat(64),
        parameterVersion: wave6Params().parameterSetVersion,
        criteria: { c1: true, c2: true, c3: true, c4: true, c5: true, c6: true },
      }),
    ];
    const bundle = Object.freeze({
      beaconRecordDigest: 'd'.repeat(64),
      epochRegistryRootDigest: 'e'.repeat(64),
      assignmentRootDigest: 'f'.repeat(64),
      ballotCommitmentRootDigest: '1'.repeat(64),
      revealRootDigest: '2'.repeat(64),
      coreMembershipDigest: '3'.repeat(64),
      foldedModelDigest: '4'.repeat(64),
      coordinationFlagDigest: '5'.repeat(64),
      gateDecisionRecordDigests: gateDecisionRecordDigests(gateRecords),
      trackRecordUpdateDigests: trackRecordUpdateDigests([]),
    });
    const first = buildVerificationEpochRoot(bundle);
    const second = replayVerificationEpochRoot(bundle);
    assert.equal(first, second);
    assert.equal(VERIFICATION_EPOCH_ROOT_ANCHOR_SCHEMA, 'sunrey.civic_integrity.verification_epoch_root.v1');
  });
});

describe('CIP I5 linter', () => {
  it('still rejects GateDecision construction outside gate/', () => {
    const rel = 'packages/civic-integrity/src/claim-engine/evil-gate.ts';
    const source = "import { issueGateDecision } from '../gate/decision.ts';\nexport const x = issueGateDecision;\n";
    const hits = lintSkyReyCipSource(rel, source, REPO_ROOT);
    assert.ok(
      hits.some((hit) => hit.rule === 'cip-i5-gate-decision-constructor' || hit.rule === 'cip-i5-claim-engine-gate-import'),
    );
  });
});