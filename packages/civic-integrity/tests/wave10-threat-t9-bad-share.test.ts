import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import {
  quorumDecryptTestimonyEnvelope,
  sealTestimonyAtPartner,
  splitTestimonyDataKey,
  testimonyShareCommitmentDigest,
  verifyTestimonyShareCommitments,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';
import { buildSimulationCustodianDirectory, SIMULATION_CUSTODIAN_SET_ID } from '../src/testimony/simulation-custodians.ts';

describe('wave10-threat-t9-bad-share', () => {
  it('drops corrupted share commitments and still decrypts with quorum', () => {
    const commitmentKey = secureRandomBytes(32);
    const contentSalt = secureRandomBytes(32);
    const directory = buildSimulationCustodianDirectory();
    const plaintextBytes = Buffer.from('bad-share path', 'utf8');
    const bundle = sealTestimonyAtPartner({
      testimonyId: 'tst_threat_t9',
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
      custodianIds: directory.map((c) => c.custodianId),
      setVersion: 1,
      randomBytes: { randomBytes: (n) => secureRandomBytes(n) },
    });
    const withCommitments = shares.map((share, index) => {
      const commitmentDigest = testimonyShareCommitmentDigest({
        testimonyId: bundle.partnerEnvelope.testimonyId,
        custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
        setVersion: 1,
        custodianId: share.custodianId,
        shareIndex: share.shareIndex,
        shareBytes: share.shareBytes,
      });
      if (index !== 1) {
        return Object.freeze({ share, commitmentDigest });
      }
      const shareBytes = share.shareBytes;
      if (!shareBytes || shareBytes.length === 0) {
        throw new Error('fixture shareBytes missing');
      }
      const badBytes = new Uint8Array(shareBytes);
      badBytes[0]! ^= 0xff;
      return Object.freeze({
        share: Object.freeze({ ...share, shareBytes: badBytes }),
        commitmentDigest,
      });
    });
    const honest = verifyTestimonyShareCommitments({
      testimonyId: bundle.partnerEnvelope.testimonyId,
      custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
      setVersion: 1,
      shares: withCommitments,
    });
    assert.equal(honest.length, 4);
    const outcome = quorumDecryptTestimonyEnvelope({
      envelope: bundle.partnerEnvelope,
      shares: withCommitments,
      commitmentKey,
    });
    assert.equal(outcome.ok, true);
    if (!outcome.ok) return;
    assert.deepEqual(Buffer.from(outcome.plaintext.bytes), plaintextBytes);
  });
});