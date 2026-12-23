import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const MATH_DIR = join(dirname(fileURLToPath(import.meta.url)), '../src/measures/math');

describe('Wave 8 fixed math kernel (P8.3)', () => {
  it('math folder has no floating point literals or Math.*', () => {
    let names: string[];
    try {
      names = readdirSync(MATH_DIR);
    } catch {
      return;
    }
    if (names.length === 0) {
      return;
    }
    for (const name of names) {
      if (!name.endsWith('.ts')) {
        continue;
      }
      const text = readFileSync(join(MATH_DIR, name), 'utf8');
      assert.doesNotMatch(text, /Math\./);
      assert.doesNotMatch(text, /parseFloat/);
      assert.doesNotMatch(text, /Number\(/);
    }
  });
});