import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');

describe('SFF shared foundations architecture guards', () => {
  it('does not create a competing canonical protocol package', () => {
    assert.equal(existsSync(join(ROOT, 'packages/sunrey-protocol')), false);
  });

  it('does not add a second ledger package', () => {
    assert.equal(existsSync(join(ROOT, 'packages/sff-ledger')), false);
    assert.equal(existsSync(join(ROOT, 'packages/atlas-ledger')), false);
  });
});