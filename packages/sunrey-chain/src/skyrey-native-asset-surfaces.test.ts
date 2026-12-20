import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const REPO = join(import.meta.dirname, '..', '..', '..');
const LITERAL_ASSET_ARRAY = /\[['"]SUNREY_COIN['"]\s*,\s*['"]MOONREY_COIN['"]/;

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'target') {
        continue;
      }
      walk(path, out);
    } else if (entry.isFile() && (path.endsWith('.ts') || path.endsWith('.rs'))) {
      out.push(path);
    }
  }
  return out;
}

describe('SkyRey Wave 1 — no hard-coded dual-asset id arrays in surfaces', () => {
  it('wallet, rpc, and explorer sources do not embed SUNREY+MOONREY literal arrays', () => {
    const roots = [
      join(REPO, 'packages/sunrey-chain/src/wallet'),
      join(REPO, 'packages/sunrey-chain/rust/crates/rpc/src'),
      join(REPO, 'packages/sunrey-explorer/src'),
    ];
  const offenders: string[] = [];
    for (const root of roots) {
      for (const file of walk(root)) {
        if (file.endsWith('skyrey-native-asset-surfaces.test.ts')) {
          continue;
        }
        const text = readFileSync(file, 'utf8');
        if (LITERAL_ASSET_ARRAY.test(text)) {
          offenders.push(file.replace(`${REPO}/`, ''));
        }
      }
    }
    assert.deepEqual(offenders, []);
  });
});