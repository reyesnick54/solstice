import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildLensRegistryFromDecisions,
  publishableLensesFor,
} from '../src/measures/lens/board.ts';
import {
  WAVE8_FIXTURE_BOARD_DECISIONS,
  WAVE8_FIXTURE_LENS_SPECS,
} from '../src/measures/lens/fixture-board.ts';

describe('Wave 8 lens registry (P8.6)', () => {
  const registry = buildLensRegistryFromDecisions(WAVE8_FIXTURE_BOARD_DECISIONS, WAVE8_FIXTURE_LENS_SPECS);

  it('returns two independent lenses per fixture domain', () => {
    const lenses = publishableLensesFor(registry, 'cip.domain.public_finance.v1');
    assert.equal(lenses.length, 2);
    assert.notEqual(lenses[0]!.lensId, lenses[1]!.lensId);
    assert.notEqual(lenses[0]!.parameters.kind, lenses[1]!.parameters.kind);
  });

  it('orders by lensId code units', () => {
    const lenses = publishableLensesFor(registry, 'cip.domain.transparency.v1');
    assert.ok(lenses[0]!.lensId <= lenses[1]!.lensId);
  });
});