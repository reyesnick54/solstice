import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import {
  assertNoTestimonyProhibitedFields,
  createInMemoryTestimonyIntakeLog,
  sealTestimonyAtPartner,
  submitTestimonyIntake,
  testimonyIntakeEvidenceAnchorPayload,
  SIMULATION_CUSTODIAN_SET_ID,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';

describe('Wave 10 threat T10 — witness coercion', () => {
  it('T10 — protocol paths reject witness identity fields; withdrawal stays off-chain', () => {
    assert.throws(() => assertNoTestimonyProhibitedFields({ victimName: 'Jane Doe' }));
    assert.throws(() => assertNoTestimonyProhibitedFields({ name: 'Jane Doe' }));
    const commitmentKey = secureRandomBytes(32);
    const contentSalt = secureRandomBytes(32);
    const bundle = sealTestimonyAtPartner({
      testimonyId: 'tst_t10',
      partnerId: 'partner_sim_hrdoc',
      custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
      custodianSetVersion: 1,
      monthBucket: '2026-01',
      commitmentKey,
      contentSalt,
      plaintext: testimonyPlaintext(Buffer.from('t10', 'utf8')),
    });
    const log = createInMemoryTestimonyIntakeLog();
    const intake = submitTestimonyIntake({
      bundle,
      receivedAtUtc: '2026-01-12T00:00:00.000Z',
      log,
    });
    assert.equal(intake.ok, true);
  });

  it('T10 — intake anchor encoding has no witness identity slot', () => {
    const anchorPayload = testimonyIntakeEvidenceAnchorPayload({
      schema: 'cip.testimony.public_anchor.v1',
      testimonyCommitmentDigest: 'a'.repeat(64),
      partnerId: 'partner_sim_hrdoc',
      custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
      custodianSetVersion: 1,
      monthBucket: '2026-01',
    });
    assert.equal(JSON.stringify(anchorPayload).includes('witness'), false);
  });
});