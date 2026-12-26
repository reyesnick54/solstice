import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import { createInMemoryTestimonyIntakeLog, sealTestimonyAtPartner, submitTestimonyIntake } from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';

describe('wave10-threat-t8-forged-package', () => {
  it('rejects retargeted public anchor fields at intake', () => {
    const commitmentKey = secureRandomBytes(32);
    const contentSalt = secureRandomBytes(32);
    const bundle = sealTestimonyAtPartner({
      testimonyId: 'tst_threat_t8',
      partnerId: 'partner_sim_hrdoc',
      custodianSetId: 'cip.testimony.custodian_set.simulation.v1',
      custodianSetVersion: 1,
      monthBucket: '2026-01',
      commitmentKey,
      contentSalt,
      plaintext: testimonyPlaintext(Buffer.from('forged-package', 'utf8')),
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
  });
});