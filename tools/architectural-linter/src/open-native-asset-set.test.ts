import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const REPO_ROOT = join(import.meta.dirname, '../../..');

describe('open protocol-native asset set (ADR-0052)', () => {
  it('does not cap currency count in AGENTS.md', () => {
    const agents = readFileSync(join(REPO_ROOT, 'AGENTS.md'), 'utf8');
    assert.equal(/no third currency/i.test(agents), false);
    assert.match(
      agents,
      /supports any number of native assets registered in the native-asset registry/,
    );
  });
});