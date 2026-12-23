import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runBayesC2gV1 } from '../src/measures/c2g/bayes-v1.ts';
import { CIP_MEASURES_KAPPA_MIN_Q32 } from '../src/measures/c2g/commitment-rows.ts';

describe('Wave 8 per-commitment C2G (P8.4)', () => {
  it('returns no interval when coverage below kappa_min', () => {
    const result = runBayesC2gV1({
      rows: [],
      coverageQ32: CIP_MEASURES_KAPPA_MIN_Q32 - 1n,
      alpha0: 1n,
      beta0: 1n,
      s0Q32: 1n << 31n,
      drawCount: 100,
      rngSeed: Buffer.from('00'.repeat(32), 'hex'),
    });
    assert.equal(result.interval, null);
  });
});