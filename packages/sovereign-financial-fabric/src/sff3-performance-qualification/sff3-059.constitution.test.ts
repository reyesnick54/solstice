import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ENVIRONMENT } from '../../../config/src/flags.ts';
import { SFF3_PERFORMANCE_QUALIFICATION_CAPABILITY } from './capability.ts';

describe('SFF3-059 performance qualification constitution', () => {
  it('remains simulation-only without financial authority', () => {
    assert.equal(ENVIRONMENT, 'simulation');
    assert.equal(SFF3_PERFORMANCE_QUALIFICATION_CAPABILITY.mayPostJournal, false);
    assert.equal(SFF3_PERFORMANCE_QUALIFICATION_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(SFF3_PERFORMANCE_QUALIFICATION_CAPABILITY.mayDisableKernelGating, false);
    assert.equal(SFF3_PERFORMANCE_QUALIFICATION_CAPABILITY.measuredResultsOnly, true);
  });
});