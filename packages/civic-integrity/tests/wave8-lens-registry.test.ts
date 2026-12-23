import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CIP_FIXTURE_POLICY_DOMAIN_IDS } from '../src/measures/domains.ts';
import {
  buildLensRegistryFromDecisions,
  displayDefaultLensId,
  publishableLensesFor,
} from '../src/measures/lens/board.ts';
import {
  BAYES_LENS_ID,
  STRICT_LENS_ID,
  WAVE8_FIXTURE_BOARD_DECISIONS,
  WAVE8_FIXTURE_LENS_SPECS,
} from '../src/measures/lens/fixture-board.ts';

describe('P8.6 lens registry', () => {
  const registry = buildLensRegistryFromDecisions(WAVE8_FIXTURE_BOARD_DECISIONS, WAVE8_FIXTURE_LENS_SPECS);

  it('approves two independent lenses for every fixture domain', () => {
    for (const domainId of CIP_FIXTURE_POLICY_DOMAIN_IDS) {
      const lenses = publishableLensesFor(registry, domainId);
      assert.equal(lenses.length, 2);
      const ids = lenses.map((row) => row.lensId);
      assert.deepEqual(ids, [BAYES_LENS_ID, STRICT_LENS_ID].sort());
      assert.notEqual(lenses[0]!.algorithm, lenses[1]!.algorithm);
      assert.notEqual(lenses[0]!.evidenceWeights.decisionRef, lenses[1]!.evidenceWeights.decisionRef);
    }
  });

  it('sets the Bayesian lens as display default without reordering storage', () => {
    for (const domainId of CIP_FIXTURE_POLICY_DOMAIN_IDS) {
      assert.equal(displayDefaultLensId(registry, domainId), BAYES_LENS_ID);
      const lenses = publishableLensesFor(registry, domainId);
      assert.equal(lenses[0]!.lensId, BAYES_LENS_ID);
    }
  });
});