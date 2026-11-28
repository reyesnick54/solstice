import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('SFF3-011 ATLAS MDCS constitution', () => {
  it('extends treasury ATLAS without a competing settlement package', () => {
    assert.equal(existsSync(join(REPO_ROOT, 'packages/treasury/src/atlas/mdcs/coordinator.ts')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'packages/settlement-engine-v2')), false);
    assert.equal(existsSync(join(REPO_ROOT, 'db/customer/migrations/V074__atlas_conditional_settlement.sql')), true);
    assert.equal(existsSync(join(REPO_ROOT, 'docs/operations/sff3-011-atlas-mdcs.md')), true);
  });
});