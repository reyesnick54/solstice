import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  rfc9162ConsistencyProof,
  rfc9162InclusionProof,
  rfc9162LeafDigestHex,
  rfc9162MerkleRoot,
  rfc9162VerifyInclusion,
} from './rfc9162-merkle.ts';

describe('RFC 9162 Merkle proofs', () => {
  it('builds roots, inclusion proofs, and consistency proofs', () => {
    const leaves = ['aa'.repeat(32), 'bb'.repeat(32), 'cc'.repeat(32), 'dd'.repeat(32)].map((hex) =>
      rfc9162LeafDigestHex(Buffer.from(hex, 'hex')),
    );
    const root = rfc9162MerkleRoot(leaves);
    const proof = rfc9162InclusionProof(leaves, 2);
    assert.ok(proof);
    assert.equal(
      rfc9162VerifyInclusion({ rootHex: root, leafHex: leaves[2]!, proof }),
      true,
    );
    const consistency = rfc9162ConsistencyProof(2, leaves);
    assert.ok(consistency);
    assert.equal(consistency.firstRootHex, rfc9162MerkleRoot(leaves.slice(0, 2)));
    assert.equal(consistency.secondRootHex, root);
  });
});