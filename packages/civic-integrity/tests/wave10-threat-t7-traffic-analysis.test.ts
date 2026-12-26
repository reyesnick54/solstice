import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import { testimonyIntakeAnchorPurpose, testimonyIntakeEvidenceAnchorPayload } from '../src/testimony/intake-anchor.ts';
import { sealTestimonyAtPartner } from '../src/testimony/envelope.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';

describe('wave10-threat-t7-traffic-analysis', () => {
  it('public anchor and chain purpose expose month buckets and digests only', () => {
    const commitmentKey = secureRandomBytes(32);
    const contentSalt = secureRandomBytes(32);
    const bundle = sealTestimonyAtPartner({
      testimonyId: 'tst_threat_t7_secret_id',
      partnerId: 'partner_sim_hrdoc',
      custodianSetId: 'cip.testimony.custodian_set.simulation.v1',
      custodianSetVersion: 1,
      monthBucket: '2026-03',
      commitmentKey,
      contentSalt,
      plaintext: testimonyPlaintext(Buffer.from('traffic-analysis fixture', 'utf8')),
    });
    const anchor = bundle.publicAnchor;
    assert.deepEqual(Object.keys(anchor).sort(), [
      'custodianSetId',
      'custodianSetVersion',
      'monthBucket',
      'partnerId',
      'schema',
      'testimonyCommitmentDigest',
    ]);
    assert.equal(anchor.monthBucket, '2026-03');
    const payload = testimonyIntakeEvidenceAnchorPayload(anchor);
    const purpose = testimonyIntakeAnchorPurpose(anchor.testimonyCommitmentDigest);
    assert.match(purpose, /^cip\.testimony\.public_anchor:[0-9a-f]{64}$/);
    assert.equal(purpose.includes('tst_threat_t7_secret_id'), false);
    assert.equal(JSON.stringify(payload).includes('tst_threat_t7_secret_id'), false);
  });
});