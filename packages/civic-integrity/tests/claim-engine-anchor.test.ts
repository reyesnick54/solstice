import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';

import {
  batchClaimEngineOutputs,
  claimProposalBatchLeafDigest,
  civicEvidenceBatchInclusionProof,
  digestClaimEngineBinding,
  runClaimEngineFixturePipeline,
  verifyClaimEngineRecordInclusion,
  WAVE5_FIXTURE_BINDING_VERSIONS,
} from '../src/claim-engine/index.ts';
import { buildProposalRecord } from '../src/claim-engine/records.ts';
import { replayClaimEngineFromAnchors } from '../src/claim-engine/replay.ts';
import { verifyCivicEvidenceBatchInclusion } from '../src/evidence/merkle.ts';
import { WAVE5_CLAIM_ENGINE_BATCH_SEED } from '../src/claim-engine/batch-fixture-pipeline.ts';

describe('Claim Engine tamper-evident batches (Wave 5)', () => {
  it('inclusion proofs verify and tampered proofs fail', () => {
    const clock = new FrozenClock(asUtcInstant('2026-05-01T12:00:00.000Z'));
    const result = runClaimEngineFixturePipeline(clock);
    const record = result.records.find((row) => row.kind === 'PROPOSAL')!;
    const stableIndex = [...result.records]
      .sort((a, b) => a.recordDigest.localeCompare(b.recordDigest))
      .findIndex((row) => row.recordId === record.recordId);
    const leafDigest = claimProposalBatchLeafDigest({
      batchId: result.anchoredBatch.batchId,
      leafIndex: BigInt(stableIndex),
      recordDigest: record.recordDigest,
    });
    const proof = civicEvidenceBatchInclusionProof(result.anchoredBatch.leafDigests, leafDigest);
    assert.ok(proof);
    const sortedLeaves = [...result.anchoredBatch.leafDigests].sort((a, b) => a.localeCompare(b));
    assert.equal(verifyCivicEvidenceBatchInclusion(result.anchoredBatch.batchRoot, proof, sortedLeaves), true);
    const tampered = Object.freeze({
      ...proof,
      siblings: Object.freeze([...proof.siblings, 'deadbeef'.repeat(8)]),
    });
    assert.equal(verifyCivicEvidenceBatchInclusion(result.anchoredBatch.batchRoot, tampered, sortedLeaves), false);

    const batchVault = result.vault
      .list()
      .find((row) => row.recordSha256 === result.anchoredBatch.vaultRecordHash)!;
    const verified = verifyClaimEngineRecordInclusion({
      record,
      proof,
      anchored: result.anchoredBatch,
      vaultRecord: batchVault,
      onChainSchemaId: 'cip.claim_proposal_batch.v1',
    });
    assert.equal(verified.ok, true);
  });

  it('replay is bit-identical for batch roots and proposal digests', () => {
    const clock = new FrozenClock(asUtcInstant('2026-05-01T12:00:00.000Z'));
    const first = runClaimEngineFixturePipeline(clock);
    const replayed = replayClaimEngineFromAnchors({
      clock,
      anchoredBatch: first.anchoredBatch,
      binding: first.binding,
      vaultRecords: first.vault.list(),
      evidenceSnapshots: first.evidence,
    });
    assert.equal(replayed.batchRoot, first.anchoredBatch.batchRoot);
    assert.deepEqual(
      replayed.records.map((row) => row.recordDigest),
      first.records.map((row) => row.recordDigest),
    );
    const second = runClaimEngineFixturePipeline(clock);
    assert.equal(second.anchoredBatch.batchRoot, first.anchoredBatch.batchRoot);
  });

  it('changes to bound versions change the proposal digest', () => {
    const clock = new FrozenClock(asUtcInstant('2026-05-01T12:00:00.000Z'));
    const recordedAt = clock.now();
    const base = buildProposalRecord({
      recordId: 'cip.claim_engine.version-bind.test',
      claimId: 'cip.claim.version-bind',
      subjectId: 'inst.alpina.finance',
      contentHash: 'content-hash-fixture',
      structuredOutput: Object.freeze({ claimClass: 'CONDUCT' }),
      binding: WAVE5_FIXTURE_BINDING_VERSIONS,
      recordedAt,
    });
    const alteredBinding = Object.freeze({
      ...WAVE5_FIXTURE_BINDING_VERSIONS,
      goldSetVersion: 'cip.goldset.wave5-fixture.v2',
    });
    const altered = buildProposalRecord({
      recordId: 'cip.claim_engine.version-bind.test',
      claimId: 'cip.claim.version-bind',
      subjectId: 'inst.alpina.finance',
      contentHash: 'content-hash-fixture',
      structuredOutput: Object.freeze({ claimClass: 'CONDUCT' }),
      binding: alteredBinding,
      recordedAt,
    });
    assert.notEqual(digestClaimEngineBinding(WAVE5_FIXTURE_BINDING_VERSIONS), digestClaimEngineBinding(alteredBinding));
    assert.notEqual(base.recordDigest, altered.recordDigest);
    void batchClaimEngineOutputs;
    void WAVE5_CLAIM_ENGINE_BATCH_SEED;
  });
});