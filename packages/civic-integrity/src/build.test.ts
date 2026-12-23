import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  assertAllCipInvariantsDocumented,
  CIP_INVARIANT_IDS,
  civicIntegrityPackageManifest,
  defaultCipLegalReview,
  isCipSubjectKind,
} from './index.ts';

describe('civic-integrity package scaffold', () => {
  it('documents all seven invariants', () => {
    assert.equal(CIP_INVARIANT_IDS.length, 7);
    assert.doesNotThrow(() => assertAllCipInvariantsDocumented());
  });

  it('exports Wave 0 manifest with RESEARCH_REQUIRED legal review', () => {
    const manifest = civicIntegrityPackageManifest();
    assert.equal(manifest.wave, 0);
    assert.equal(manifest.legalReviewState, 'RESEARCH_REQUIRED');
    assert.equal(manifest.layers.length, 5);
    assert.ok(manifest.layers.includes('L4_MEASURES'));
    assert.equal(defaultCipLegalReview().legalReviewState, 'RESEARCH_REQUIRED');
  });

  it('accepts only institutional subject kinds', () => {
    assert.equal(isCipSubjectKind('INSTITUTION'), true);
    assert.equal(isCipSubjectKind('NATURAL_PERSON'), false);
  });
});