import { ok, type Result, type UtcInstant } from '@solstice/domain';

import { applyTransition, type TransitionRefusal } from '../status/transitions.ts';
import type { Claim } from '../status/status.ts';
import type { GateDecision } from './decision.ts';

export function applyGateDecision(
  claim: Claim & { readonly status: 'UNDER_VERIFICATION' | 'CHALLENGED' },
  decision: GateDecision,
  recordedAt: UtcInstant,
): Result<Claim, TransitionRefusal> {
  return applyTransition(claim, decision.to, decision, recordedAt);
}