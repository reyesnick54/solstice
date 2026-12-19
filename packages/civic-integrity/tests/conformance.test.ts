import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import {
  ballotCommitmentDigest,
  civicDomainDigest,
  digestCivicClaim,
  digestCivicEvidence,
  digestEmissionRecord,
  digestGateDecision,
  digestRebuttalAnchor,
  digestStatusTransition,
  evidenceBatchLeafDigest,
  settlementRootHeaderDigest,
  sourceVersionHeadDigest,
  verificationEpochRootHeaderDigest,
} from '../src/codec/index.ts';
import { CIVIC_EVENT_TYPES } from '../src/events/common.ts';
import {
  CIVIC_EVENT_INVALID_IDENTITY_SAMPLE,
  CIVIC_EVENT_SAMPLES,
  CIVIC_WIRE_FIXTURES,
} from '../src/events/fixtures.ts';
import { validateCivicEventPayload } from '../src/events/schema-validate.ts';

const VECTORS_PATH = join(dirname(fileURLToPath(import.meta.url)), 'vectors/wire-formats.v1.json');

type VectorFile = {
  readonly vectors: readonly { readonly id: string; readonly domain: string; readonly digest: string }[];
};

function loadVectors(): VectorFile {
  return JSON.parse(readFileSync(VECTORS_PATH, 'utf8')) as VectorFile;
}

function digestForId(id: string): string {
  const f = CIVIC_WIRE_FIXTURES;
  switch (id) {
    case 'evidence':
      return digestCivicEvidence(f.evidence);
    case 'claim':
      return digestCivicClaim(f.claim);
    case 'gate_decision':
      return digestGateDecision(f.gateDecision);
    case 'evidence_batch_leaf':
      return evidenceBatchLeafDigest(f.evidenceBatchLeaf);
    case 'source_version':
      return sourceVersionHeadDigest(f.sourceVersion);
    case 'ballot_commitment':
      return ballotCommitmentDigest(f.ballotCommitment);
    case 'verification_epoch_root':
      return verificationEpochRootHeaderDigest(f.verificationEpochRoot);
    case 'status_transition':
      return digestStatusTransition(f.statusTransition);
    case 'rebuttal_anchor':
      return digestRebuttalAnchor(f.rebuttalAnchor);
    case 'emission_record':
      return digestEmissionRecord(f.emissionRecord);
    case 'settlement_root':
      return settlementRootHeaderDigest(f.settlementRoot);
    default:
      throw new Error(`unknown vector id ${id}`);
  }
}

describe('CIP event schemas', () => {
  for (const eventType of CIVIC_EVENT_TYPES) {
    it(`validates sample payload for ${eventType}`, () => {
      validateCivicEventPayload(eventType, CIVIC_EVENT_SAMPLES[eventType]);
    });
  }

  it('rejects denylisted identity linkage on ClaimProposed', () => {
    assert.throws(
      () => validateCivicEventPayload('ClaimProposed', CIVIC_EVENT_INVALID_IDENTITY_SAMPLE),
      /denylisted field identityId/,
    );
  });
});

describe('CIP wire-format conformance', () => {
  it('matches golden digest vectors', () => {
    const golden = loadVectors();
    assert.equal(golden.vectors.length, 11);
    for (const row of golden.vectors) {
      assert.equal(digestForId(row.id), row.digest, row.id);
    }
  });

  it('domain tags produce distinct digests for the same canonical bytes', () => {
    const bytes = Buffer.from('fixed-payload-for-domain-separation-test', 'utf8');
    const claim = civicDomainDigest('sunrey/civic/claim/v1', bytes);
    const evidence = civicDomainDigest('sunrey/civic/evidence/v1', bytes);
    assert.notEqual(claim, evidence);
  });

  it('detects a one-byte mutation against golden claim digest', () => {
    const golden = loadVectors();
    const claimRow = golden.vectors.find((row) => row.id === 'claim');
    assert.ok(claimRow);
    const mutated = { ...CIVIC_WIRE_FIXTURES.claim, claimId: 'civic.claim.fixture.00X' };
    assert.notEqual(digestCivicClaim(mutated), claimRow!.digest);
  });

  it('round-trips source version chain encoding deterministically', () => {
    const first = sourceVersionHeadDigest(CIVIC_WIRE_FIXTURES.sourceVersion);
    const second = sourceVersionHeadDigest(CIVIC_WIRE_FIXTURES.sourceVersion);
    assert.equal(first, second);
    assert.equal(first, digestForId('source_version'));
  });
});