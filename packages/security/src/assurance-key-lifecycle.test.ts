import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  allAssuranceStatesMapToCanonical,
  assertAssuranceTransition,
  assuranceSignAllowed,
  assuranceVerifyAllowed,
  canonicalStatusFromAssurance,
} from './assurance-key-lifecycle.ts';

describe('assurance key lifecycle', () => {
  it('maps every assurance state to canonical KeyStatus', () => {
    assert.equal(allAssuranceStatesMapToCanonical(), true);
    assert.equal(canonicalStatusFromAssurance('GENERATED'), 'PENDING');
    assert.equal(canonicalStatusFromAssurance('COMPROMISED'), 'REVOKED');
  });

  it('enforces sign and verify rules', () => {
    assert.equal(assuranceSignAllowed('ACTIVE'), true);
    assert.equal(assuranceSignAllowed('SUSPENDED'), false);
    assert.equal(assuranceVerifyAllowed('ROTATED'), true);
    assert.equal(assuranceVerifyAllowed('REVOKED'), false);
  });

  it('allows legal transitions only', () => {
    assert.doesNotThrow(() => assertAssuranceTransition('GENERATED', 'ACTIVE'));
    assert.throws(() => assertAssuranceTransition('DESTROYED', 'ACTIVE'));
  });
});