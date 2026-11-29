import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  PRISM_ROUTE_OPTIMIZER_CAPABILITY,
  PAYMENT_ROUTE_GRAPH_VERSION,
  sandboxOptimizePaymentRoute,
  ROUTE_OPTIMIZATION_PREFERENCES,
  QUOTE_CLASSIFICATIONS,
} from '../packages/payments/src/prism-route-optimizer/index.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-023 acceptance — PRISM route optimizer', () => {
  it('keeps simulation posture and documentation', () => {
    assert.equal(PRISM_ROUTE_OPTIMIZER_CAPABILITY.environment, 'simulation');
    assert.equal(PRISM_ROUTE_OPTIMIZER_CAPABILITY.mayActivateLiveProviders, false);
    assert.equal(PRISM_ROUTE_OPTIMIZER_CAPABILITY.mayPostLedger, false);
    assert.equal(existsSync(join(ROOT, 'docs/payments/sff3-023-prism-route-optimizer.md')), true);
    assert.equal(existsSync(join(ROOT, 'docs/developers/prism-route-optimizer-sandbox.md')), true);
    assert.equal(existsSync(join(ROOT, 'docs/architecture/chunks/sff3-023-prism-route-optimizer.json')), true);
  });

  it('optimizes USD→SAR sandbox corridors with eligibility filtering', () => {
    const response = sandboxOptimizePaymentRoute({
      sourceAmountMinor: 10_000_00n,
      sourceCurrency: 'USD',
      destinationCurrency: 'SAR',
      preference: ROUTE_OPTIMIZATION_PREFERENCES.BALANCED,
    });
    assert.equal(response.simulation, true);
    assert.equal(PAYMENT_ROUTE_GRAPH_VERSION, 'sff3-023/1');
    assert.ok(response.result.eligiblePathCount >= 3);
    assert.ok(response.result.rejected.length >= 3);
    assert.equal(response.result.recommendation?.quoteClassification, QUOTE_CLASSIFICATIONS.EXECUTABLE);
    assert.ok(response.result.recommendation!.explanation.includes('eligible'));
  });
});