import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { generateHybridKemKeyPair, secureRandomBytes } from '@solstice/security';

import {
  encodeTestimonyShareHybridAad,
  openTestimonyHybridShare,
  sealTestimonyHybridShare,
  buildSimulationCustodianDirectory,
} from '../src/testimony/index.ts';

describe('Wave 10 threat T5 — harvest now decrypt later', () => {
  it('T5 — custodian share wraps use ML-KEM-768 + X25519 hybrid envelope', () => {
    const custodians = buildSimulationCustodianDirectory();
    const custodian = custodians[0]!;
    const share = secureRandomBytes(32);
    const aad = encodeTestimonyShareHybridAad({
      testimonyId: 'tst_t5',
      custodianId: custodian.custodianId,
      x: custodian.x,
      custodianSetId: 'cip.testimony.custodian_set.simulation.v1',
      version: 1,
    });
    const wrapped = sealTestimonyHybridShare({
      keyId: custodian.custodianId,
      keyVersion: 1,
      purpose: 'DATA_ENCRYPTION',
      recipientPublicKey: custodian.kemPublicKey,
      shareBytes: share,
      associatedData: aad,
    });
    assert.equal(wrapped.wrappingAlgorithm, 'ML-KEM-768+X25519');
    const wrongSecret = generateHybridKemKeyPair(secureRandomBytes(32)).secretKey;
    assert.throws(() => openTestimonyHybridShare(wrongSecret, wrapped));
    const opened = openTestimonyHybridShare(custodian.kemSecretKey, wrapped);
    assert.equal(Buffer.from(opened).equals(share), true);
  });
});