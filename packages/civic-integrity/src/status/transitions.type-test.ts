import { asUtcInstant } from '@solstice/domain';
import { issueGateDecision } from '../gate/decision.ts';
import { claimId, createProposedClaim } from './status.ts';
import { applyTransition } from './transitions.ts';

const T0 = asUtcInstant('2026-01-01T00:00:00.000Z');
const T1 = asUtcInstant('2026-01-02T00:00:00.000Z');

/** Compile-time: gated transitions require GateDecision (I5). */
function _gateDecisionRequiredAtCompileTime(): void {
  const under = applyTransition(
    createProposedClaim({
      claimId: claimId('c-tc'),
      recordedAt: T0,
    }) as ReturnType<typeof createProposedClaim> & { readonly status: 'PROPOSED' },
    'UNDER_VERIFICATION',
    T1,
  );
  if (!under.ok) {
    return;
  }

  // @ts-expect-error leaving UNDER_VERIFICATION requires GateDecision
  applyTransition(under.value, 'CORROBORATED', T1);

  applyTransition(
    under.value,
    'CORROBORATED',
    issueGateDecision({
      claimId: under.value.claimId,
      from: 'UNDER_VERIFICATION',
      to: 'CORROBORATED',
      conditions: { C1: true, C2: true, C3: true, C4: true, C5: true, C6: true },
      bridgingModelDigest: 'd',
      epochReference: 'e',
      parameterSetVersion: 'v',
    }),
  );
}

void _gateDecisionRequiredAtCompileTime;