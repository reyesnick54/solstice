import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildTestimonyAnchorPayload, digestTestimonyCommitment } from '../src/testimony/anchor.ts';
import {
  WAVE10_CUSTODIAN_SET,
  WAVE10_COMMITMENT_SALT,
  wave10CombineShares,
  wave10FixtureRecords,
  wave10SplitDataKey,
} from './fixtures/wave10/fixture-pack.ts';
import { openTestimony } from '../src/testimony/crypto/envelope.ts';

describe('Wave 10 testimony ceremony (P10.5)', () => {
  it('defines a versioned custodian set with distinct jurisdictions', () => {
    assert.equal(WAVE10_CUSTODIAN_SET.version, 1);
    assert.equal(WAVE10_CUSTODIAN_SET.threshold, 3);
    assert.equal(WAVE10_CUSTODIAN_SET.members.length, 5);
    const jurisdictions = new Set(WAVE10_CUSTODIAN_SET.members.map((m) => m.jurisdictionIso3166_1_alpha2));
    assert.equal(jurisdictions.size, 5);
  });

  it('splits and recombines data keys with 3-of-5 Shamir (GF256 0x11B)', () => {
    const record = wave10FixtureRecords()[0]!;
    const shares = wave10SplitDataKey(record.dataKey);
    assert.equal(shares.length, 5);
    const recovered = wave10CombineShares(shares);
    assert.ok(record.dataKey.equals(recovered));
    const reopened = openTestimony(recovered, record.ciphertext, WAVE10_COMMITMENT_SALT);
    assert.equal(reopened.witnessToken, record.plaintext.witnessToken);
  });

  it('anchors hash-only commitments with stable purposes', () => {
    const record = wave10FixtureRecords()[0]!;
    const digest = digestTestimonyCommitment(record.commitment);
    const anchor = buildTestimonyAnchorPayload(record.commitment);
    assert.match(anchor.purpose, /^cip\.testimony\.commitment\.anchor:/);
    assert.equal(anchor.commitmentDigest, digest);
    assert.equal(anchor.partnerId, record.partnerId);
  });
});