import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { runFinancialAuthorizationBypassSuite } from './financial-authorization-suite.ts';
import { runSff3AdversarialSecurityQualification } from './orchestrator.ts';

const ROOT = join(import.meta.dirname, '../../../../..');

describe('SFF3-057 adversarial-security-qualification package', () => {
  it('financial authorization bypass suite passes', () => {
    const suite = runFinancialAuthorizationBypassSuite();
    assert.equal(suite.ok, true);
    assert.ok(suite.scenarios.length >= 10);
  });

  it('orchestrator produces non-blocked qualification in simulation', () => {
    const report = runSff3AdversarialSecurityQualification(ROOT);
    assert.equal(report.releaseBlock.releaseBlocked, false);
    assert.ok(report.suites.every((s) => s.ok));
  });
});