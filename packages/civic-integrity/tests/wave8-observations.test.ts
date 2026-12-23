import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const CATALOG_PATH = join(dirname(fileURLToPath(import.meta.url)), '../src/graph/predicates/catalog.ts');

describe('Wave 8 observations (P8.2)', () => {
  it('predicate catalog v1 bytes are unchanged (digest pinned)', () => {
    const src = readFileSync(CATALOG_PATH, 'utf8');
    const start = src.indexOf('const CATALOG_V1');
    const end = src.indexOf('const byKey', start);
    const block = src.slice(start, end);
    const digest = createHash('sha256').update(block, 'utf8').digest('hex');
    assert.equal(digest, '82e77a7b66d85be8f2563a02a8b50368f87a18e2f56a6035896b04e5e90345e8');
  });
});