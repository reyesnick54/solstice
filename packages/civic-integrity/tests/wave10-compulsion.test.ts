import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import {
  buildSimulationCustodianDirectory,
  isTestimonyPlaintext,
  quorumDecryptTestimonyEnvelope,
  operatorCompulsionCannotReconstructDataKey,
  jurisdictionCompulsionBelowThreshold,
  recoverTestimonyDataKeyFromShares,
  sealTestimonyAtPartner,
  SIMULATION_CUSTODIAN_SET_ID,
  splitTestimonyDataKey,
  submitTestimonyIntake,
  createInMemoryTestimonyIntakeLog,
  testimonyShareCommitmentDigest,
  verifyTestimonyShareCommitments,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';

describe('P10.6 testimony compulsion threat matrix', () => {
  const commitmentKey = secureRandomBytes(32);
  const contentSalt = secureRandomBytes(32);
  const directory = buildSimulationCustodianDirectory();
  const custodianIds = directory.map((c) => c.custodianId);

  const plaintextBytes = Buffer.from('compulsion-matrix testimony', 'utf8');
  const bundle = sealTestimonyAtPartner({
    testimonyId: 'tst_compulsion_001',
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

  it('T1 — SunRey compulsion: one operator share cannot reconstruct data key', () => {
    assert.ok(
      operatorCompulsionCannotReconstructDataKey({ directory, shares }),
    );
    const sunreyShare = shares.filter((s) => s.custodianId === 'cust_sim_sunrey');
    assert.equal(sunreyShare.length, 1);
    assert.equal(recoverTestimonyDataKeyFromShares(sunreyShare).ok, false);
  });

  it('T2 — single-jurisdiction compulsion holds fewer than threshold shares', () => {
    for (const jurisdiction of new Set(directory.map((m) => m.jurisdiction))) {
      assert.ok(
        jurisdictionCompulsionBelowThreshold({
          directory,
          shares,
          jurisdiction,
        }),
      );
    }
  });

  it('T3 — malicious insider (SunRey + one custodian) still below threshold', () => {
    const insider = shares.filter(
      (s) => s.custodianId === 'cust_sim_sunrey' || s.custodianId === 'cust_sim_alpha',
    );
    assert.equal(insider.length, 2);
    assert.equal(recoverTestimonyDataKeyFromShares(insider).ok, false);
  });

  it('T4 — compromised partner cannot block Shamir-only quorum decryption', () => {
    assert.ok(bundle.dataKeyBase64.length > 0);
    const outcome = quorumDecryptTestimonyEnvelope({
      envelope: bundle.partnerEnvelope,
      shares: sharesWithCommitments.slice(0, 3),
      commitmentKey,
    });
    assert.equal(outcome.ok, true);
    if (!outcome.ok) {
      return;
    }
    assert.ok(isTestimonyPlaintext(outcome.plaintext));
    assert.deepEqual(Buffer.from(outcome.plaintext.bytes), plaintextBytes);
  });

  it('T8 — retargeted envelope fails intake commitment binding', () => {
    const tampered = {
      ...bundle,
      partnerEnvelope: {
        ...bundle.partnerEnvelope,
        monthBucket: '2026-02',
      },
    };
    const log = createInMemoryTestimonyIntakeLog();
    const intake = submitTestimonyIntake({
      bundle: tampered,
      receivedAtUtc: '2026-01-12T00:00:00.000Z',
      log,
    });
    assert.equal(intake.ok, false);
    if (intake.ok) {
      return;
    }
    assert.equal(intake.code, 'INVALID_PUBLIC_ANCHOR');
  });

  it('T9 — bad custodian share is dropped; quorum still decrypts', () => {
    const corrupted = sharesWithCommitments.map((row, index) => {
      if (index !== 1) {
        return row;
      }
      const badBytes = new Uint8Array(row.share.shareBytes);
      badBytes[0] ^= 0xff;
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
    if (!outcome.ok) {
      return;
    }
    assert.deepEqual(Buffer.from(outcome.plaintext.bytes), plaintextBytes);
  });
});