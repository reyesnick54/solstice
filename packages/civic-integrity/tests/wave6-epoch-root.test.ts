import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildVerificationEpochRoot,
  gateDecisionRecordDigests,
  replayVerificationEpochRoot,
  trackRecordUpdateDigests,
  VERIFICATION_EPOCH_ROOT_ANCHOR_SCHEMA,
} from '../src/verification/epoch-root.ts';
const FIXTURE_CLAIM_ID = 'civic.claim.wave6.bridged';
const FIXTURE_PARAM_VERSION = 'skyrey.pobv.params.test.fixture.v1';

describe('Wave 6 verification epoch root (P6.8)', () => {
  it('replays verification epoch root identically', () => {
    const gateRecords = [
      Object.freeze({
        schemaVersion: 'cip.gate_decision.v1' as const,
        claimId: FIXTURE_CLAIM_ID,
        decisionId: 'decision-1',
        inputsDigest: 'b'.repeat(64),
        bridgingModelDigest: 'c'.repeat(64),
        parameterVersion: FIXTURE_PARAM_VERSION,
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