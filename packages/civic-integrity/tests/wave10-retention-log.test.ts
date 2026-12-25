import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { systemClock } from '@solstice/config';
import { EvidenceVault } from '@solstice/evidence';

import {
  TestimonyTransparencyLog,
  testimonyDestructionAttested,
  testimonyPackageHeld,
  testimonyPackageWithdrawn,
} from '../src/testimony/index.ts';

describe('wave10 testimony retention log', () => {
  it('records withdrawal, hold, destruction attestation, and tombstone in append-only order', () => {
    const vault = new EvidenceVault(systemClock);
    const log = new TestimonyTransparencyLog(vault);
    testimonyPackageHeld(log, {
      entryId: 'hold-1',
      recordedAtUtc: '2026-01-01T00:00:00.000Z',
      partnerId: 'partner-a',
      commitmentDigest: 'a'.repeat(64),
      decisionCode: 'LEGAL_HOLD',
    });
    testimonyPackageWithdrawn(log, {
      entryId: 'wd-1',
      recordedAtUtc: '2026-02-01T00:00:00.000Z',
      partnerId: 'partner-a',
      commitmentDigest: 'b'.repeat(64),
      attestationDigest: 'c'.repeat(64),
    });
    testimonyDestructionAttested(log, {
      entryId: 'dest-1',
      recordedAtUtc: '2026-03-01T00:00:00.000Z',
      partnerId: 'partner-a',
      commitmentDigest: 'd'.repeat(64),
      attestationDigest: 'e'.repeat(64),
    });
    assert.equal(log.treeSize, 4);
    assert.equal(log.entries()[0]!.kind, 'HOLD');
    assert.equal(log.entries()[2]!.kind, 'DESTRUCTION_ATTESTATION');
    assert.equal(log.entries()[3]!.kind, 'TOMBSTONE');
    assert.equal(vault.count(), 4);
    assert.equal(vault.verifyChain().ok, true);
  });
});