import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { coverageQ32ForRows } from '../src/measures/c2g/commitment-rows.ts';

describe('Wave 8 domain coverage (P8.5)', () => {
  it('coverage boundaries use weighted eligible rows', () => {
    const full: Parameters<typeof coverageQ32ForRows>[0] = [
      {
        commitmentNodeId: 'c1',
        policyDomainId: 'cip.domain.public_finance.v1',
        boundKind: 'FLOOR',
        due: true,
        gapQ32: 0n,
        evidenceWeightQ32: 1n << 32n,
        eligibleForCoverage: true,
      },
      {
        commitmentNodeId: 'c2',
        policyDomainId: 'cip.domain.public_finance.v1',
        boundKind: 'FLOOR',
        due: true,
        gapQ32: 0n,
        evidenceWeightQ32: 1n << 32n,
        eligibleForCoverage: true,
      },
    ];
    assert.equal(coverageQ32ForRows(full, 1n << 32n), 1n << 32n);
  });
});