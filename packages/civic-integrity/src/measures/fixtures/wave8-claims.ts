import assert from 'node:assert/strict';

import { asUtcInstant, isOk, type UtcInstant } from '@solstice/domain';

import { issueGateDecision } from '../../gate/decision.ts';
import { gateDecisionRef } from '../../gate/decision.ts';
import { applyTransition } from '../../status/transitions.ts';
import { claimId, createProposedClaim, type Claim, type ClaimStatus } from '../../status/status.ts';
import type { GateDecisionWitness } from '../gate-witness.ts';

const T0 = asUtcInstant('2026-01-01T00:00:00.000Z');
const T1 = asUtcInstant('2026-01-02T00:00:00.000Z');

function gateFixture(claim: Claim, to: ClaimStatus): ReturnType<typeof issueGateDecision> {
  return issueGateDecision({
    claimId: claim.claimId,
    from: claim.status,
    to,
    conditions: { C1: true, C2: true, C3: true, C4: true, C5: true, C6: true },
    bridgingModelDigest: 'bridge-digest-wave8-fixture',
    epochReference: 'epoch-wave8-fixture',
    parameterSetVersion: 'cip-params-v0',
  });
}

export function wave8ClaimAtStatus(id: string, status: ClaimStatus): Claim {
  const proposed = createProposedClaim({
    claimId: claimId(`civic.claim.wave8.${id}`),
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
    const under = wave8ClaimAtStatus(id, 'UNDER_VERIFICATION') as Claim & { readonly status: 'UNDER_VERIFICATION' };
    const decided = applyTransition(under, 'CORROBORATED', gateFixture(under, 'CORROBORATED'), T1);
    assert.ok(isOk(decided));
    return decided.value;
  }
  return proposed;
}

export function corroboratedFixtureClaim(id: string): {
  readonly claim: Claim;
  readonly witness: GateDecisionWitness;
} {
  const under = wave8ClaimAtStatus(id, 'UNDER_VERIFICATION') as Claim & { readonly status: 'UNDER_VERIFICATION' };
  const gate = gateFixture(under, 'CORROBORATED');
  const decided = applyTransition(under, 'CORROBORATED', gate, T1);
  assert.ok(isOk(decided));
  return Object.freeze({
    claim: decided.value,
    witness: Object.freeze({
      claimId: gate.claimId,
      from: gate.from,
      to: gate.to,
      conditions: { ...gate.conditions },
      bridgingModelDigest: gate.bridgingModelDigest,
      epochReference: gate.epochReference,
      parameterSetVersion: gate.parameterSetVersion,
      ref: gateDecisionRef(gate),
    }),
  });
}

export function wave8FixtureRecordedAt(): UtcInstant {
  return T1;
}