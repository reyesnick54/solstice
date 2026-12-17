import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FrozenClock } from '../../config/src/clock.ts';
import { asUtcInstant } from '../../domain/src/time.ts';
import { assertEvidenceVaultUnchanged, createEvidenceVaultReadPort } from './read-only.ts';
import { EvidenceVault } from './vault.ts';

describe('Evidence Vault', () => {
  it('seals records and verifies the hash chain', () => {
    const vault = new EvidenceVault(new FrozenClock(asUtcInstant('2026-08-13T15:00:00.000Z')));
    vault.seal('A', { n: 1 });
    vault.seal('B', { n: 2 });
    const result = vault.verifyChain();
    assert.equal(result.ok, true);
    assert.equal(result.length, 2);
    assert.equal(vault.list()[1]?.prevRecordSha256, vault.list()[0]?.recordSha256);
  });

  it('read-only port lists and verifies without sealing', () => {
    const vault = new EvidenceVault(new FrozenClock(asUtcInstant('2026-12-17T14:00:00.000Z')));
    vault.seal('KERNEL_DECISION', { status: 'ALLOW' });
    const readPort = createEvidenceVaultReadPort(vault);
    assert.equal(readPort.list().length, 1);
    assert.equal(readPort.verifyChain().length, 1);
    assertEvidenceVaultUnchanged(readPort.list(), readPort.list());
  });
});
