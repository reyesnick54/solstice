import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant, isOk } from '@solstice/domain';
import { runWave5ClaimPipeline } from '../src/claim-engine/pipeline.ts';
import { ClaimEngine } from '../src/claim-engine/engine.ts';
import { createProposedClaim } from '../src/status/status.ts';
import { claimId } from '../src/status/status.ts';

describe('Wave 5 claim engine end-to-end (offline)', () => {
  it('runs pipeline on Wave 4 synthetic fixtures with rebuild parity', () => {
    const result = runWave5ClaimPipeline();
    assert.equal(result.rebuildMatches, true);
    const kinds = result.outcomes.map((row) => row.kind);
    assert.ok(kinds.includes('PROPOSAL') || kinds.includes('HUMAN_REVIEW'));
    assert.ok(kinds.includes('VALUE_RECORDED'));
    assert.ok(kinds.includes('NO_OUTPUT'));
  });

  it('records bonded challenge digest without changing claim status', () => {
    const engine = new ClaimEngine();
    const claim = createProposedClaim({
      claimId: claimId('civic.claim.bond.test'),
      recordedAt: asUtcInstant('2026-04-21T00:00:00.000Z'),
    });
    assert.equal(claim.status, 'PROPOSED');
    const bond = Object.freeze({
      schemaVersion: 'cip.claim_challenge_bond.v1' as const,
      challengeId: 'challenge.wave5.001',
      claimId: claim.claimId as string,
      bondMinor: 2_000_000n,
      bondAssetId: 'SKYREY_COIN' as const,
      challengerPseudonymRef: 'pseudo.challenger.fixture',
      filedAtUtc: '2026-04-21T01:00:00.000Z',
    });
    const digest = engine.recordBondedChallenge(bond);
    assert.ok(isOk(digest));
    assert.equal(digest.value.length, 64);
    assert.equal(claim.status, 'PROPOSED');
  });
});