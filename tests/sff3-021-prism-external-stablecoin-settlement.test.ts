import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  EXTERNAL_STABLECOIN_SETTLEMENT_CAPABILITY,
  EXTERNAL_FUNDING_LIFECYCLE_STAGES,
} from '../packages/payments/src/prism-external-stablecoin-settlement/index.ts';
import { evaluateExternalSettlementPerimeter } from '../packages/payments/src/prism-external-stablecoin-settlement/perimeter.ts';

const ROOT = join(import.meta.dirname, '..');

describe('SFF3-021 acceptance — PRISM external stablecoin settlement', () => {
  it('keeps simulation posture and documentation', () => {
    assert.equal(EXTERNAL_STABLECOIN_SETTLEMENT_CAPABILITY.environment, 'simulation');
    assert.equal(EXTERNAL_STABLECOIN_SETTLEMENT_CAPABILITY.mayActivateLiveProviders, false);
    assert.equal(EXTERNAL_STABLECOIN_SETTLEMENT_CAPABILITY.mayPostLedger, false);
    assert.equal(EXTERNAL_STABLECOIN_SETTLEMENT_CAPABILITY.mayMintNative, false);
    assert.equal(EXTERNAL_STABLECOIN_SETTLEMENT_CAPABILITY.mayListOnExchange, false);
    assert.equal(existsSync(join(ROOT, 'docs/payments/sff3-021-prism-external-stablecoin-settlement.md')), true);
    assert.equal(EXTERNAL_FUNDING_LIFECYCLE_STAGES.includes('LEDGER_POSTING_AUTHORIZED'), true);
  });

  it('preserves segregated external settlement perimeter', () => {
    const mint = evaluateExternalSettlementPerimeter({ action: 'MINT_SR_MR' });
    assert.equal(mint.allowed, false);
    if (!mint.allowed) {
      assert.equal(mint.violation, 'SR_MR_MINT');
    }
  });
});