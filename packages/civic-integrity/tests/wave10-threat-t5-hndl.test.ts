import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';

import { generateHybridKemKeyPair, secureRandomBytes } from '@solstice/security';

import {
  buildSimulationCustodianDirectory,
  encodeTestimonyShareHybridAad,
  openTestimonyHybridShare,
  sealTestimonyHybridShare,
} from '../src/testimony/index.ts';

describe('wave10-threat-t5-hndl', () => {
  it('custodian shares use ML-KEM-768 + X25519 hybrid wrapping with AAD', () => {
    const custodians = buildSimulationCustodianDirectory();
    const share = secureRandomBytes(32);
    const custodian = custodians[0]!;
    const aad = encodeTestimonyShareHybridAad({
      testimonyId: 'tst_threat_t5',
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
    assert.ok(wrapped.kemCiphertextBase64.length > 0);
    assert.ok(wrapped.ciphertext.length > 0);
    const opened = openTestimonyHybridShare(custodian.kemSecretKey, wrapped);
    assert.equal(Buffer.from(opened).equals(share), true);
    const wrongSeed = createHash('sha256').update('wrong-kem-seed').digest();
    const wrongKeys = generateHybridKemKeyPair(wrongSeed);
    assert.throws(() => openTestimonyHybridShare(wrongKeys.secretKey, wrapped));
  });
});