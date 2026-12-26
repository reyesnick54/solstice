import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import {
  sealTestimonyAtPartner,
  testimonyIntakeEvidenceAnchorPayload,
  SIMULATION_CUSTODIAN_SET_ID,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';

describe('Wave 10 threat T7 — traffic and volume analysis', () => {
  it('T7 — public anchor and chain payload expose month bucket only (no per-testimony URLs)', () => {
    const commitmentKey = secureRandomBytes(32);
    const contentSalt = secureRandomBytes(32);
    const bundle = sealTestimonyAtPartner({
      testimonyId: 'tst_t7',
      partnerId: 'partner_sim_hrdoc',
      custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
      custodianSetVersion: 1,
      monthBucket: '2026-03',
      commitmentKey,
      contentSalt,
      plaintext: testimonyPlaintext(Buffer.from('t7', 'utf8')),
    });
    assert.match(bundle.publicAnchor.monthBucket, /^\d{4}-\d{2}$/);
    const anchor = testimonyIntakeEvidenceAnchorPayload(bundle.publicAnchor);
    assert.match(anchor.purpose, /^cip\.testimony\.public_anchor:[0-9a-f]{64}$/);
    const serialized = JSON.stringify(bundle.publicAnchor);
    assert.equal(serialized.includes('testimonyId'), false);
    assert.equal(serialized.includes('http'), false);
    assert.equal(serialized.includes('wt_'), false);
  });
});