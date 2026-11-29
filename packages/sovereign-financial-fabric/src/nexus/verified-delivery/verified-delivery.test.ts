import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  NEXUS_VERIFIED_DELIVERY_CAPABILITY,
  VDEL_PRODUCTION_ACTIVE,
  runGpuEnterpriseVerifiedDeliverySandbox,
  runVerifiedDeliveryAdversarialSuite,
} from './index.ts';

const memoryVault = Object.freeze({
  rows: [] as { kind: string }[],
  seal(kind: string, _payload: unknown) {
    memoryVault.rows.push({ kind });
    return { evidenceId: `ev:${memoryVault.rows.length}` };
  },
});

describe('SFF3-047 NEXUS Verified Delivery (package)', () => {
  it('capability metadata refuses financial and monetary authority', () => {
    assert.equal(NEXUS_VERIFIED_DELIVERY_CAPABILITY.reference, 'SFF3-047');
    assert.equal(NEXUS_VERIFIED_DELIVERY_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(NEXUS_VERIFIED_DELIVERY_CAPABILITY.mayMintMoonRey, false);
    assert.equal(VDEL_PRODUCTION_ACTIVE, false);
  });

  it('GPU enterprise sandbox reconciles partial and final settlement', () => {
    const result = runGpuEnterpriseVerifiedDeliverySandbox(memoryVault);
    assert.equal(result.reconciliationPass, true);
    assert.equal(result.partialPaymentMinor, '12000');
    assert.equal(result.finalPaymentMinor, '8000');
    assert.equal(result.totalSettledMinor, '20000');
    assert.equal(result.remainingObligationQuantity, '0');
    assert.equal(result.performanceCertificates.length, 2);
  });

  it('adversarial suite passes', () => {
    const rows = runVerifiedDeliveryAdversarialSuite(memoryVault);
    for (const row of rows) {
      assert.equal(row.passed, true, `${row.scenarioId}: ${row.detail}`);
    }
  });
});