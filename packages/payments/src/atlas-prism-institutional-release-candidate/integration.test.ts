import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildAtlasPrismIntegrationTruthAudit } from './truth-audit.ts';
import { ATLAS_PRISM_INTEGRATION_RC_CAPABILITY } from './constants.ts';

const REPO_ROOT = new URL('../../../../', import.meta.url).pathname;

describe('SFF3-049 ATLAS-PRISM integration package', () => {
  it('truth audit marks SFF3-049 implemented', () => {
    const audit = buildAtlasPrismIntegrationTruthAudit(REPO_ROOT);
    assert.equal(audit.sff3049.implementationStatus, 'IMPLEMENTED');
  });

  it('integrated demonstrations A–D succeed', async () => {
    const { runIntegratedAtlasPrismDemonstrations } = await import('./e2e-scenarios.ts');
    const demo = await runIntegratedAtlasPrismDemonstrations();
    assert.equal(demo.ok, true);
    assert.equal(ATLAS_PRISM_INTEGRATION_RC_CAPABILITY.productionActivated, false);
  });
});