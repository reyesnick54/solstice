import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const ROOT = join(import.meta.dirname, '..', '..', '..');

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) {
    return out;
  }
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.git') {
      continue;
    }
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, out);
    } else if (entry.endsWith('.ts')) {
      out.push(full);
    }
  }
  return out;
}

describe('reybeam architecture guards', () => {
  it('stays domain-only: no services, Execution Authority, ledger mutation, or live I/O', () => {
    const files = walk(join(ROOT, 'packages/reybeam/src'));
    for (const file of files) {
      if (file.endsWith('.test.ts')) {
        continue;
      }
      const source = readFileSync(file, 'utf8');
      assert.equal(/services\//.test(source), false, file);
      assert.equal(/postJournal\s*\(/.test(source), false, file);
      assert.equal(/\bAuthorityIssuer\b/.test(source), false, file);
      assert.equal(/from\s+['"]@solstice\/permissions/.test(source), false, file);
      assert.equal(/\bfetch\s*\(/.test(source), false, file);
    }
    for (const forbidden of [
      'packages/reybeam-messaging',
      'packages/reybeam-v2',
      'packages/rey-beam',
      'packages/offline-transfer',
      'packages/offline-ledger',
      'packages/offline-messaging',
      'packages/beam-ledger',
    ]) {
      assert.equal(existsSync(join(ROOT, forbidden)), false);
    }
  });
});