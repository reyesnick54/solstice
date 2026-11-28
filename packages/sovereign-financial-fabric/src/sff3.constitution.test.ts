import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SFF3_DOCTRINE } from './doctrine/index.ts';
import { SFF3_LIFECYCLE_STAGES, SFF3_LIFECYCLE_CANONICAL_EVENT } from './lifecycle/index.ts';
import { sff3ProductionActive } from './gates/index.ts';
import { SFF3_ATLAS_CAPABILITY } from './atlas/index.ts';
import { SFF3_PRISM_CAPABILITY } from './prism/index.ts';
import { SFF3_NEXUS_CAPABILITY } from './nexus/index.ts';

describe('SFF3 sovereign financial fabric constitution', () => {
  it('keeps doctrine fail-closed for production and monetary mutation', () => {
    assert.equal(SFF3_DOCTRINE.environment, 'simulation');
    assert.equal(SFF3_DOCTRINE.mayPostJournal, false);
    assert.equal(SFF3_DOCTRINE.mayIssueExecutionAuthority, false);
    assert.equal(SFF3_DOCTRINE.mayMintSunRey, false);
    assert.equal(SFF3_DOCTRINE.mayActivateProduction, false);
    assert.equal(sff3ProductionActive(), false);
  });

  it('defines non-overlapping family capabilities', () => {
    assert.equal(SFF3_ATLAS_CAPABILITY.mayPostJournal, false);
    assert.equal(SFF3_PRISM_CAPABILITY.mayPostJournal, false);
    assert.equal(SFF3_NEXUS_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.notEqual(SFF3_ATLAS_CAPABILITY.capabilityId, SFF3_PRISM_CAPABILITY.capabilityId);
    assert.notEqual(SFF3_PRISM_CAPABILITY.capabilityId, SFF3_NEXUS_CAPABILITY.capabilityId);
  });

  it('covers the required lifecycle vocabulary', () => {
    assert.equal(SFF3_LIFECYCLE_STAGES.length, 10);
    for (const stage of SFF3_LIFECYCLE_STAGES) {
      assert.ok(stage in SFF3_LIFECYCLE_CANONICAL_EVENT);
    }
  });
});