import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant, isOk, type UtcInstant } from '@solstice/domain';
import { issueGateDecision } from '../gate/decision.ts';
import { claimId, createProposedClaim, type Claim, type ClaimStatus } from './status.ts';
import {
  ALLOWED_TRANSITIONS,
  applyTransition,
  isAllowedTransition,
  transitionRequiresGateDecision,
} from './transitions.ts';

const T0 = asUtcInstant('2026-01-01T00:00:00.000Z');
const T1 = asUtcInstant('2026-01-02T00:00:00.000Z');
const T2 = asUtcInstant('2026-01-03T00:00:00.000Z');

function gateFixture(claim: Claim, to: ClaimStatus): ReturnType<typeof issueGateDecision> {
  return issueGateDecision({
    claimId: claim.claimId,
    from: claim.status,
    to,
    conditions: { C1: true, C2: true, C3: true, C4: true, C5: true, C6: true },
    bridgingModelDigest: 'bridge-digest-wave0',
    epochReference: 'epoch-1',
    parameterSetVersion: 'cip-params-v0',
  });
}

function claimAtStatus(status: ClaimStatus): Claim {
  const proposed = createProposedClaim({
    claimId: claimId(`c-${status}`),
    recordedAt: T0,
  }) as Claim & { readonly status: 'PROPOSED' };
  if (status === 'PROPOSED') {
    return proposed;
  }
  if (status === 'UNDER_VERIFICATION') {
    const moved = applyTransition(proposed, 'UNDER_VERIFICATION', T1);
    assert.ok(isOk(moved));
    return moved.value;
  }
  if (status === 'CORROBORATED') {
    const under = claimAtStatus('UNDER_VERIFICATION') as Claim & { readonly status: 'UNDER_VERIFICATION' };
    const decided = applyTransition(under, 'CORROBORATED', gateFixture(under, 'CORROBORATED'), T1);
    assert.ok(isOk(decided));
    return decided.value;
  }
  if (status === 'CHALLENGED') {
    const corroborated = claimAtStatus('CORROBORATED') as Claim & {
      readonly status: 'CORROBORATED';
    };
    const challenged = applyTransition(corroborated, 'CHALLENGED', T2);
    assert.ok(isOk(challenged));
    return challenged.value;
  }
  return { ...proposed, status } as Claim;
}

describe('CIP claim status transitions (I5)', () => {
  it('rejects illegal transitions', () => {
    const pairs: Array<[ClaimStatus, ClaimStatus]> = [
      ['PROPOSED', 'CORROBORATED'],
      ['CORROBORATED', 'OPEN'],
      ['CORROBORATED', 'DISPUTED'],
      ['SUPERSEDED', 'PROPOSED'],
      ['CHALLENGED', 'UNDER_VERIFICATION'],
    ];
    for (const [from, to] of pairs) {
      assert.equal(isAllowedTransition(from, to), false);
      const claim = claimAtStatus(from);
      const runTransition = applyTransition as (
        claimArg: Claim,
        toArg: ClaimStatus,
        gateOrRecordedAt?: ReturnType<typeof issueGateDecision> | UtcInstant,
        recordedAt?: UtcInstant,
      ) => ReturnType<typeof applyTransition>;
      const result = transitionRequiresGateDecision(from)
        ? runTransition(claim, to)
        : runTransition(claim, to, T1);
      assert.equal(result.ok, false);
      if (!result.ok) {
        assert.equal(result.error.code, 'ILLEGAL_TRANSITION');
      }
    }
  });

  it('rejects forged GateDecision objects without a gate seal', () => {
    const under = claimAtStatus('UNDER_VERIFICATION') as Claim & { readonly status: 'UNDER_VERIFICATION' };
    const forged = {
      claimId: under.claimId,
      from: 'UNDER_VERIFICATION' as const,
      to: 'CORROBORATED' as const,
      conditions: { C1: true, C2: true, C3: true, C4: true, C5: true, C6: true },
      bridgingModelDigest: 'forged',
      epochReference: 'forged',
      parameterSetVersion: 'forged',
    } as ReturnType<typeof issueGateDecision>;
    const refused = applyTransition(under, 'CORROBORATED', forged, T2);
    assert.equal(refused.ok, false);
    if (!refused.ok) {
      assert.equal(refused.error.code, 'GATE_DECISION_MISMATCH');
    }
  });

  it('requires GateDecision at runtime when leaving UNDER_VERIFICATION', () => {
    const under = claimAtStatus('UNDER_VERIFICATION') as Claim & { readonly status: 'UNDER_VERIFICATION' };
    // @ts-expect-error intentional missing GateDecision for runtime enforcement test
    const refused = applyTransition(under, 'CORROBORATED', undefined, T2);
    assert.equal(refused.ok, false);
    if (!refused.ok) {
      assert.equal(refused.error.code, 'GATE_DECISION_REQUIRED');
    }
  });

  it('requires GateDecision at runtime when leaving CHALLENGED', () => {
    const challenged = claimAtStatus('CHALLENGED') as Claim & { readonly status: 'CHALLENGED' };
    // @ts-expect-error intentional missing GateDecision for runtime enforcement test
    const refused = applyTransition(challenged, 'DISPUTED', undefined, T2);
    assert.equal(refused.ok, false);
    if (!refused.ok) {
      assert.equal(refused.error.code, 'GATE_DECISION_REQUIRED');
    }
  });

  it('CORROBORATED may only become CHALLENGED or SUPERSEDED', () => {
    const allowed = ALLOWED_TRANSITIONS.CORROBORATED;
    assert.deepEqual([...allowed].sort(), ['CHALLENGED', 'SUPERSEDED'].sort());
    assert.equal(isAllowedTransition('CORROBORATED', 'OPEN'), false);
    assert.equal(transitionRequiresGateDecision('CORROBORATED'), false);
  });

  it('preserves prior status records after transitions', () => {
    const under = claimAtStatus('UNDER_VERIFICATION') as Claim & { readonly status: 'UNDER_VERIFICATION' };
    const corroborated = applyTransition(under, 'CORROBORATED', gateFixture(under, 'CORROBORATED'), T2);
    assert.ok(isOk(corroborated));
    assert.equal(corroborated.value.statusHistory.length, 3);
    assert.equal(corroborated.value.statusHistory[0]!.status, 'PROPOSED');
    assert.equal(corroborated.value.statusHistory[1]!.status, 'UNDER_VERIFICATION');
    assert.equal(corroborated.value.statusHistory[2]!.status, 'CORROBORATED');
    assert.equal(corroborated.value.statusHistory[2]!.gateDecisionRef !== null, true);
  });

  it('rebuttal moves CORROBORATED to CHALLENGED without a GateDecision', () => {
    const corroborated = claimAtStatus('CORROBORATED') as Claim & { readonly status: 'CORROBORATED' };
    const challenged = applyTransition(corroborated, 'CHALLENGED', T2);
    assert.ok(isOk(challenged));
    assert.equal(challenged.value.status, 'CHALLENGED');
  });
});