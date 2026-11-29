import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { join } from 'node:path';

import { ENVIRONMENT } from '@solstice/config';

import {
  buildSff3058ResilienceQualificationReport,
  runCallbackIdempotencySmoke,
  runSandboxChaosSuite,
  SFF3_RESILIENCE_DISASTER_RECOVERY_CAPABILITY,
} from './index.ts';

const REPO_ROOT = join(import.meta.dirname, '../../../..');

describe('SFF3-058 resilience package', () => {
  it('remains simulation-only', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(SFF3_RESILIENCE_DISASTER_RECOVERY_CAPABILITY.productionActivated, false);
    assert.equal(SFF3_RESILIENCE_DISASTER_RECOVERY_CAPABILITY.claimsZeroDataLoss, false);
  });

  it('sandbox chaos suite passes', async () => {
    const report = await runSandboxChaosSuite();
    assert.equal(report.allPassed, true);
    assert.ok(report.scenarios.length >= 20);
  });

  it('callback deduplication smoke passes', () => {
    assert.equal(runCallbackIdempotencySmoke(), true);
  });

  it('blocks release when delegated chaos results are omitted', async () => {
    const report = await buildSff3058ResilienceQualificationReport(REPO_ROOT);
    assert.equal(report.releaseQualificationBlocked, true);
  });

  it('qualification report is not release-blocked when gates pass', async () => {
    const report = await buildSff3058ResilienceQualificationReport(REPO_ROOT, {
      atlasSettlementAllPassed: true,
      crossRailAllPassed: true,
      blockchainSyncOk: true,
    });
    assert.equal(report.reference, 'SFF3-058');
    assert.equal(report.releaseQualificationBlocked, false);
    assert.equal(report.durableWorkflows.allVerified, true);
  });
});