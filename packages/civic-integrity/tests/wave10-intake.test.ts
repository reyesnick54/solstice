import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { secureRandomBytes } from '@solstice/security';

import {
  SIMULATION_CUSTODIAN_SET_ID,
  TESTIMONY_INTAKE_ANCHOR_SCHEMA,
  createInMemoryTestimonyIntakeLog,
  sealTestimonyAtPartner,
  submitTestimonyIntake,
} from '../src/testimony/index.ts';
import { testimonyPlaintext } from '../src/testimony/plaintext.ts';

describe('Wave 10 P10.2 testimony intake', () => {
  const commitmentKey = secureRandomBytes(32);
  const contentSalt = secureRandomBytes(32);

  const bundle = sealTestimonyAtPartner({
    testimonyId: 'tst_intake_001',
    partnerId: 'partner_sim_hrdoc',
    custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
    custodianSetVersion: 1,
    monthBucket: '2026-01',
    commitmentKey,
    contentSalt,
    plaintext: testimonyPlaintext(Buffer.from('simulation testimony bytes', 'utf8')),
  });

  it('accepts sealed bundle public anchor and returns EvidenceAnchor payload', () => {
    const log = createInMemoryTestimonyIntakeLog();
    const outcome = submitTestimonyIntake({
      bundle,
      receivedAtUtc: '2026-01-10T00:00:00.000Z',
      log,
    });
    assert.equal(outcome.ok, true);
    if (!outcome.ok) {
      return;
    }
    assert.equal(outcome.record.sequence, 1n);
    assert.equal(outcome.anchor.schemaId, TESTIMONY_INTAKE_ANCHOR_SCHEMA);
    assert.match(outcome.anchor.vaultRecordHash, /^[0-9a-f]{64}$/);
    assert.equal(log.list().length, 1);
  });

  it('rejects duplicate commitment digest', () => {
    const log = createInMemoryTestimonyIntakeLog();
    assert.equal(
      submitTestimonyIntake({
        bundle,
        receivedAtUtc: '2026-01-10T00:00:00.000Z',
        log,
      }).ok,
      true,
    );
    const dup = submitTestimonyIntake({
      bundle,
      receivedAtUtc: '2026-01-11T00:00:00.000Z',
      log,
    });
    assert.equal(dup.ok, false);
    if (dup.ok) {
      return;
    }
    assert.equal(dup.code, 'DUPLICATE_COMMITMENT');
  });

  it('rejects public anchor that disagrees with partner envelope', () => {
    const tampered = {
      ...bundle,
      publicAnchor: {
        ...bundle.publicAnchor,
        testimonyCommitmentDigest: 'f'.repeat(64),
      },
    };
    const outcome = submitTestimonyIntake({
      bundle: tampered,
      receivedAtUtc: '2026-01-10T00:00:00.000Z',
      log: createInMemoryTestimonyIntakeLog(),
    });
    assert.equal(outcome.ok, false);
    if (outcome.ok) {
      return;
    }
    assert.equal(outcome.code, 'INVALID_PUBLIC_ANCHOR');
  });

  it('rejects unknown partner id on public anchor', () => {
    const tampered = {
      ...bundle,
      publicAnchor: { ...bundle.publicAnchor, partnerId: 'partner_unknown' },
    };
    const outcome = submitTestimonyIntake({
      bundle: tampered,
      receivedAtUtc: '2026-01-10T00:00:00.000Z',
      log: createInMemoryTestimonyIntakeLog(),
    });
    assert.equal(outcome.ok, false);
    if (outcome.ok) {
      return;
    }
    assert.equal(outcome.code, 'UNKNOWN_PARTNER');
  });
});