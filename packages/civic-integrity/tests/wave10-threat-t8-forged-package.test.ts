import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import {
  createInMemoryTestimonyIntakeLog,
  sealTestimonyAtPartner,
  submitTestimonyIntake,
  SIMULATION_CUSTODIAN_SET_ID,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';

describe('Wave 10 threat T8 — forged or replayed testimony package', () => {
  it('T8 — retargeted envelope fails intake commitment binding', () => {
    const commitmentKey = secureRandomBytes(32);
    const contentSalt = secureRandomBytes(32);
    const bundle = sealTestimonyAtPartner({
      testimonyId: 'tst_t8',
      partnerId: 'partner_sim_hrdoc',
      custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
      custodianSetVersion: 1,
      monthBucket: '2026-01',
      commitmentKey,
      contentSalt,
      plaintext: testimonyPlaintext(Buffer.from('t8', 'utf8')),
    });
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
    if (intake.ok) return;
    assert.equal(intake.code, 'INVALID_PUBLIC_ANCHOR');
    const sharedLog = createInMemoryTestimonyIntakeLog();
    const replay = submitTestimonyIntake({
      bundle,
      receivedAtUtc: '2026-01-10T00:00:00.000Z',
      log: sharedLog,
    });
    assert.equal(replay.ok, true);
    const dup = submitTestimonyIntake({
      bundle,
      receivedAtUtc: '2026-01-11T00:00:00.000Z',
      log: sharedLog,
    });
    assert.equal(dup.ok, false);
    if (dup.ok) return;
    assert.equal(dup.code, 'DUPLICATE_COMMITMENT');
  });
});