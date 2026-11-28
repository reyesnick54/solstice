import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-014 ATLAS settlement resilience', () => {
  it('extends payments ATLAS without parallel recovery packages', () => {
    const chunkDoc = join(REPO_ROOT, 'docs/architecture/chunks/sff3-014-atlas-settlement-exception.md');
    assert.equal(existsSync(chunkDoc), true);
    const owner = join(REPO_ROOT, 'packages/payments/src/atlas/settlement-resilience/service.ts');
    assert.equal(existsSync(owner), true);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/atlas-settlement-recovery')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/settlement-exception')), false);

    const ops = join(REPO_ROOT, 'docs/operations/sff3-014-atlas-settlement-resilience.md');
    assert.equal(existsSync(ops), true);
    for (const runbook of [
      'atlas-settlement-failure.md',
      'atlas-reconciliation-incident.md',
      'atlas-provider-outage.md',
      'atlas-restart-recovery.md',
    ]) {
      assert.equal(existsSync(join(REPO_ROOT, 'docs/runbooks', runbook)), true);
    }

    const constants = readFileSync(
      join(REPO_ROOT, 'packages/payments/src/atlas/settlement-resilience/constants.ts'),
      'utf8',
    );
    assert.match(constants, /productionActive:\s*false/);
    assert.match(constants, /liveConnectivityEnabled:\s*false/);
  });
});