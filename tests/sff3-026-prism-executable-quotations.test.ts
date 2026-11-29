import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { PRISM_EXECUTABLE_QUOTATIONS_CAPABILITY } from '../packages/payments/src/prism-executable-quotes/index.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-026 acceptance — PRISM Executable Quotations', () => {
  it('keeps simulation posture and canonical documentation', () => {
    assert.equal(PRISM_EXECUTABLE_QUOTATIONS_CAPABILITY.environment, 'simulation');
    assert.equal(PRISM_EXECUTABLE_QUOTATIONS_CAPABILITY.mayPostLedger, false);
    assert.equal(PRISM_EXECUTABLE_QUOTATIONS_CAPABILITY.mayActivateLiveProviders, false);
    assert.equal(PRISM_EXECUTABLE_QUOTATIONS_CAPABILITY.mayUsePeveOrHinAsExecutablePrice, false);
    assert.equal(existsSync(join(ROOT, 'docs/payments/sff3-026-prism-executable-quotations.md')), true);
    assert.equal(existsSync(join(ROOT, 'docs/architecture/chunks/sff3-026-prism-executable-quotations.json')), true);
    assert.equal(existsSync(join(ROOT, 'packages/sunrey-exchange/src/prism/order-book-levels.ts')), true);
  });
});