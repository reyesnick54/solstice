import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  PRISM_UNIVERSAL_FINANCIAL_RAIL_CAPABILITY,
  FINANCIAL_RAIL_REGISTRY_VERSION,
  createSimulationFinancialRailRegistry,
} from '../packages/payments/src/prism/universal-rail/index.ts';
import { evaluateClosedNativeAdmission } from '../packages/sunrey-chain/src/closed-native-economy/admission.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-020 acceptance — PRISM Universal Financial Rail Adapter', () => {
  it('keeps simulation posture and documentation', () => {
    assert.equal(PRISM_UNIVERSAL_FINANCIAL_RAIL_CAPABILITY.environment, 'simulation');
    assert.equal(PRISM_UNIVERSAL_FINANCIAL_RAIL_CAPABILITY.mayActivateLiveProviders, false);
    assert.equal(PRISM_UNIVERSAL_FINANCIAL_RAIL_CAPABILITY.mayPostLedger, false);
    assert.equal(existsSync(join(ROOT, 'docs/payments/sff3-020-prism-universal-financial-rail.md')), true);
    assert.equal(existsSync(join(ROOT, 'docs/developers/prism-universal-rail-sandbox.md')), true);
  });

  it('versioned registry lists multiple rail types', () => {
    const registry = createSimulationFinancialRailRegistry();
    assert.equal(registry.version, FINANCIAL_RAIL_REGISTRY_VERSION);
    const classes = new Set(registry.rails.map((r) => r.classification));
    assert.ok(classes.has('DOMESTIC_BANK_TRANSFER'));
    assert.ok(classes.has('EXTERNAL_STABLECOIN_SETTLEMENT_PROVIDER'));
    assert.ok(classes.has('FX_SETTLEMENT_PROVIDER'));
  });

  it('rejects unsupported external crypto funding via sovereign admission policy', () => {
    const decision = evaluateClosedNativeAdmission({
      action: 'NATIVE_LIST',
      identity: {
        issuerId: 'external',
        externalNetwork: 'sim',
        contractAddress: null,
        declaredSymbol: 'RANDOM_COIN',
      },
      marketFamily: 'DIGITAL_ASSET',
    });
    assert.equal(decision.allowed, false);
  });
});