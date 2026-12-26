import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import {
  quorumDecryptTestimonyEnvelope,
  sealTestimonyAtPartner,
  splitTestimonyDataKey,
  testimonyShareCommitmentDigest,
  verifyTestimonyShareCommitments,
  buildSimulationCustodianDirectory,
  SIMULATION_CUSTODIAN_SET_ID,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';

describe('Wave 10 threat T9 — bad custodian share', () => {
  it('T9 — bad custodian share is dropped; quorum still decrypts', () => {
    const commitmentKey = secureRandomBytes(32);
    const contentSalt = secureRandomBytes(32);
    const plaintextBytes = Buffer.from('t9', 'utf8');
    const directory = buildSimulationCustodianDirectory();
    const custodianIds = directory.map((c) => c.custodianId);
    const bundle = sealTestimonyAtPartner({
      testimonyId: 'tst_t9',
      partnerId: 'partner_sim_hrdoc',
      custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
      custodianSetVersion: 1,
      monthBucket: '2026-01',
      commitmentKey,
      contentSalt,
      plaintext: testimonyPlaintext(plaintextBytes),
    });
    const dataKey = Buffer.from(bundle.dataKeyBase64, 'base64');
    const { shares } = splitTestimonyDataKey({
      dataKey,
      custodianIds,
      setVersion: 1,
      randomBytes: { randomBytes: (n) => secureRandomBytes(n) },
    });
    const sharesWithCommitments = shares.map((share) =>
      Object.freeze({
        share,
        commitmentDigest: testimonyShareCommitmentDigest({
          testimonyId: bundle.partnerEnvelope.testimonyId,
          custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
          setVersion: 1,
          custodianId: share.custodianId,
          shareIndex: share.shareIndex,
          shareBytes: share.shareBytes,
        }),
      }),
    );
    const corrupted = sharesWithCommitments.map((row, index) => {
      if (index !== 1) return row;
      const shareBytes = row.share.shareBytes;
      assert.ok(shareBytes !== undefined && shareBytes.length > 0);
      const badBytes = new Uint8Array(shareBytes);
      badBytes[0]! ^= 0xff;
      return Object.freeze({
        share: Object.freeze({ ...row.share, shareBytes: badBytes }),
        commitmentDigest: row.commitmentDigest,
      });
    });
    const honest = verifyTestimonyShareCommitments({
      testimonyId: bundle.partnerEnvelope.testimonyId,
      custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
      setVersion: 1,
      shares: corrupted,
    });
    assert.equal(honest.length, 4);
    const outcome = quorumDecryptTestimonyEnvelope({
      envelope: bundle.partnerEnvelope,
      shares: corrupted,
      commitmentKey,
    });
    assert.equal(outcome.ok, true);
    if (!outcome.ok) return;
    assert.deepEqual(Buffer.from(outcome.plaintext.bytes), plaintextBytes);
  });
});