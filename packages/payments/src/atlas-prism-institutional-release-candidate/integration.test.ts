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

  it('declares simulation-only integration RC capability', () => {
    assert.equal(ATLAS_PRISM_INTEGRATION_RC_CAPABILITY.productionActivated, false);
    assert.equal(ATLAS_PRISM_INTEGRATION_RC_CAPABILITY.mayPostLedger, false);
  });
});