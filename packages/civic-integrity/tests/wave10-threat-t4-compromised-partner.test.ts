import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import {
  assertNoTestimonyProhibitedFields,
  createInMemoryTestimonyIntakeLog,
  quorumDecryptTestimonyEnvelope,
  sealTestimonyAtPartner,
  submitTestimonyIntake,
  testimonyShareCommitmentDigest,
  splitTestimonyDataKey,
  buildSimulationCustodianDirectory,
  SIMULATION_CUSTODIAN_SET_ID,
  verifyTestimonyShareCommitments,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';

describe('Wave 10 threat T4 — compromised partner', () => {
  it('T4 — protocol stores commitments only; quorum decrypts without partner after intake', () => {
    const commitmentKey = secureRandomBytes(32);
    const contentSalt = secureRandomBytes(32);
    const plaintextBytes = Buffer.from('post-submission partner compromise', 'utf8');
    const bundle = sealTestimonyAtPartner({
      testimonyId: 'tst_t4',
      partnerId: 'partner_sim_hrdoc',
      custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
      custodianSetVersion: 1,
      monthBucket: '2026-01',
      commitmentKey,
      contentSalt,
      plaintext: testimonyPlaintext(plaintextBytes),
    });
    const log = createInMemoryTestimonyIntakeLog();
    const intake = submitTestimonyIntake({
      bundle,
      receivedAtUtc: '2026-01-12T00:00:00.000Z',
      log,
    });
    assert.equal(intake.ok, true);
    const record = log.list()[0]!;
    assert.deepEqual(Object.keys(record.publicAnchor).sort(), [
      'custodianSetId',
      'custodianSetVersion',
      'monthBucket',
      'partnerId',
      'schema',
      'testimonyCommitmentDigest',
    ]);
    assert.doesNotThrow(() => assertNoTestimonyProhibitedFields(record.publicAnchor));
    const directory = buildSimulationCustodianDirectory();
    const custodianIds = directory.map((c) => c.custodianId);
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
    verifyTestimonyShareCommitments({
      testimonyId: bundle.partnerEnvelope.testimonyId,
      custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
      setVersion: 1,
      shares: sharesWithCommitments,
    });
    const outcome = quorumDecryptTestimonyEnvelope({
      envelope: bundle.partnerEnvelope,
      shares: sharesWithCommitments.slice(0, 3),
      commitmentKey,
    });
    assert.equal(outcome.ok, true);
    if (!outcome.ok) return;
    assert.deepEqual(Buffer.from(outcome.plaintext.bytes), plaintextBytes);
  });
});