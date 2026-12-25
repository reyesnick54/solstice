import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { describe, it } from 'node:test';

import { generateHybridKemKeyPair, secureRandomBytes } from '@solstice/security';

import {
  TESTIMONY_VAULT_PUBLICATION_ENABLED,
  assertTestimonyVaultDisabledForWave10,
  buildSimulationCustodianDirectory,
  encodeTestimonyShareHybridAad,
  openTestimonyHybridShare,
  openTestimonyPlaintextAtPartner,
  sealTestimonyAtPartner,
  sealTestimonyHybridShare,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';

describe('Wave 10 testimony envelope (P10.3)', () => {
  it('keeps publication disabled and exposes public anchors only', () => {
    assert.equal(TESTIMONY_VAULT_PUBLICATION_ENABLED, false);
    assertTestimonyVaultDisabledForWave10();
  });

  it('seals and opens testimony with key commitment and AAD', () => {
    const commitmentKey = secureRandomBytes(32);
    const contentSalt = secureRandomBytes(32);
    const plaintext = testimonyPlaintext(Buffer.from('fixture testimony payload', 'utf8'));
    const bundle = sealTestimonyAtPartner({
      testimonyId: 'tst_wave10_001',
      partnerId: 'partner_sim_hrdoc',
      custodianSetId: 'cip.testimony.custodian_set.simulation.v1',
      custodianSetVersion: 1,
      monthBucket: '2025-11',
      commitmentKey,
      contentSalt,
      plaintext,
    });
    assert.match(bundle.publicAnchor.testimonyCommitmentDigest, /^[0-9a-f]{64}$/);
    assert.equal(bundle.publicAnchor.partnerId, 'partner_sim_hrdoc');
    assert.equal(bundle.publicAnchor.monthBucket, '2025-11');
    assert.equal(
      bundle.partnerEnvelope.testimonyCommitmentDigest,
      bundle.publicAnchor.testimonyCommitmentDigest,
    );
    const dataKey = Buffer.from(bundle.dataKeyBase64, 'base64');
    const opened = openTestimonyPlaintextAtPartner(bundle.partnerEnvelope, dataKey, commitmentKey);
    assert.equal(opened.ok, true);
    if (!opened.ok) return;
    assert.equal(Buffer.from(opened.value.bytes).toString('utf8'), 'fixture testimony payload');
    const wrongKey = secureRandomBytes(32);
    const bad = openTestimonyPlaintextAtPartner(bundle.partnerEnvelope, wrongKey, commitmentKey);
    assert.equal(bad.ok, false);
    const tamperedEnvelope = {
      ...bundle.partnerEnvelope,
      testimonyCommitmentDigest: '0'.repeat(64),
    };
    const badCommitment = openTestimonyPlaintextAtPartner(tamperedEnvelope, dataKey, commitmentKey);
    assert.equal(badCommitment.ok, false);
  });

  it('wraps custodian shares with hybrid KEM + AAD', () => {
    const custodians = buildSimulationCustodianDirectory();
    assert.equal(custodians.length, 5);
    const share = secureRandomBytes(32);
    const custodian = custodians[0]!;
    const aad = encodeTestimonyShareHybridAad({
      testimonyId: 'tst_share',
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
    const opened = openTestimonyHybridShare(custodian.kemSecretKey, wrapped);
    assert.equal(Buffer.from(opened).equals(share), true);
  });

  it('simulation custodians span at least three jurisdictions with at most one SunRey operator', () => {
    const custodians = buildSimulationCustodianDirectory();
    const jurisdictions = new Set(custodians.map((c) => c.jurisdiction));
    assert.ok(jurisdictions.size >= 3);
    const sunreyCount = custodians.filter((c) => c.operatorKind === 'SUNREY').length;
    assert.equal(sunreyCount, 1);
    for (const row of custodians) {
      const seed = createHash('sha256').update(row.custodianId).digest();
      const keys = generateHybridKemKeyPair(seed);
      assert.notEqual(Buffer.from(keys.publicKey).equals(row.kemPublicKey), true);
    }
  });
});