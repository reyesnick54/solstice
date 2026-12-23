import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { publishable } from '../src/measures/publish.ts';
import type { LensComparison } from '../src/measures/types.ts';
import { asUtcInstant } from '@solstice/domain';

describe('Wave 8 explainability (P8.8)', () => {
  it('publishable stays false without traces while flag disabled', () => {
    const comparison: LensComparison = Object.freeze({
      subjectNodeId: 's',
      policyDomainId: 'cip.domain.public_finance.v1',
      asOf: asUtcInstant('2026-01-01T00:00:00.000Z'),
      results: Object.freeze([]),
      disagreement: Object.freeze({
        intervalsOverlap: true,
        medianGapDifferenceQ32: 0n,
        coverageDifferenceQ32: 0n,
        outcomeStatesDiffer: false,
      }),
      flagged: false,
    });
    assert.equal(publishable(comparison, false).ok, false);
  });
});