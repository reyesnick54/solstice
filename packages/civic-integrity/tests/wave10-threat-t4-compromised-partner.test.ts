import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import {
  createInMemoryTestimonyIntakeLog,
  isTestimonyPlaintext,
  quorumDecryptTestimonyEnvelope,
  sealTestimonyAtPartner,
  splitTestimonyDataKey,
  submitTestimonyIntake,
  TESTIMONY_PROHIBITED_FIELDS,
  testimonyShareCommitmentDigest,
  verifyTestimonyShareCommitments,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';
import { buildSimulationCustodianDirectory, SIMULATION_CUSTODIAN_SET_ID } from '../src/testimony/simulation-custodians.ts';

describe('wave10-threat-t4-compromised-partner', () => {
  it('protocol stores commitment metadata only; quorum decrypt does not need partner online', () => {
    const commitmentKey = secureRandomBytes(32);
    const contentSalt = secureRandomBytes(32);
    const directory = buildSimulationCustodianDirectory();
    const plaintextBytes = Buffer.from('partner-offline quorum path', 'utf8');
    const bundle = sealTestimonyAtPartner({
      testimonyId: 'tst_threat_t4',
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
    const sealed = log.list();
    assert.equal(sealed.length, 1);
    const record = sealed[0]!;
    assert.equal(record.testimonyId, bundle.partnerEnvelope.testimonyId);
    assert.equal(record.publicAnchor.testimonyCommitmentDigest, bundle.publicAnchor.testimonyCommitmentDigest);
    for (const field of TESTIMONY_PROHIBITED_FIELDS) {
      assert.equal(Object.hasOwn(record as object, field), false);
      assert.equal(Object.hasOwn(record.publicAnchor as object, field), false);
    }
    const dataKey = Buffer.from(bundle.dataKeyBase64, 'base64');
    const { shares } = splitTestimonyDataKey({
      dataKey,
      custodianIds: directory.map((c) => c.custodianId),
      setVersion: 1,
      randomBytes: { randomBytes: (n) => secureRandomBytes(n) },
    });
    const withCommitments = shares.map((share) =>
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
    const honest = verifyTestimonyShareCommitments({
      testimonyId: bundle.partnerEnvelope.testimonyId,
      custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
      setVersion: 1,
      shares: withCommitments,
    });
    assert.equal(honest.length, 5);
    const outcome = quorumDecryptTestimonyEnvelope({
      envelope: bundle.partnerEnvelope,
      shares: withCommitments.slice(0, 3),
      commitmentKey,
    });
    assert.equal(outcome.ok, true);
    if (!outcome.ok) return;
    assert.ok(isTestimonyPlaintext(outcome.plaintext));
    assert.deepEqual(Buffer.from(outcome.plaintext.bytes), plaintextBytes);
    assert.ok(dataKey.length === 32);
  });
});