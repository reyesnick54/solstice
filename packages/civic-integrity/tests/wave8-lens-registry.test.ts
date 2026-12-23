import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '@solstice/domain';

import {
  CIP_FIXTURE_POLICY_DOMAINS,
  fixturePluralLensDecisions,
  BoardDecisionLog,
} from '../src/measures/board/index.ts';
import { displayDefaultLensId, publishableLensesFor } from '../src/measures/lens-registry.ts';
import { WAVE8_FIXTURE_LENS_LENIENT, WAVE8_FIXTURE_LENS_STRICT } from '../src/measures/lens.ts';

describe('P8.6 lens registry', () => {
  const asOf = asUtcInstant('2026-06-01T00:00:00.000Z');

  it('approves two independent lenses for every fixture domain', () => {
    const board = new BoardDecisionLog();
    fixturePluralLensDecisions(board);
    for (const domain of CIP_FIXTURE_POLICY_DOMAINS) {
      const lenses = publishableLensesFor(board, domain, asOf);
      assert.equal(lenses.length, 2);
      assert.deepEqual(
        lenses.map((row) => row.lensId),
        [WAVE8_FIXTURE_LENS_STRICT.lensId, WAVE8_FIXTURE_LENS_LENIENT.lensId].sort(),
      );
      assert.notEqual(lenses[0]!.spec.methodDigest, lenses[1]!.spec.methodDigest);
    }
  });

  it('sets the lenient lens as display default without reordering publishable lenses', () => {
    const board = new BoardDecisionLog();
    fixturePluralLensDecisions(board);
    assert.equal(displayDefaultLensId(board, asOf), WAVE8_FIXTURE_LENS_LENIENT.lensId);
    const lenses = publishableLensesFor(board, CIP_FIXTURE_POLICY_DOMAINS[0]!, asOf);
    assert.equal(lenses[0]!.lensId, WAVE8_FIXTURE_LENS_STRICT.lensId);
  });
});