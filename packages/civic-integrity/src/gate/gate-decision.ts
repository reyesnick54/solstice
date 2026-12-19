import type { UtcInstant } from '@solstice/domain';

export const GATE_DECISION_OUTCOMES = Object.freeze([
  'VERIFIED',
  'REJECTED',
  'DEFERRED',
  'RIGHT_OF_REPLY_PENDING',
] as const);

export type GateDecisionOutcome = (typeof GATE_DECISION_OUTCOMES)[number];

export type GateDecisionRecord = {
  readonly claimId: string;
  readonly outcome: GateDecisionOutcome;
  readonly decidedAt: UtcInstant;
  readonly policyVersion: string;
  readonly evidenceRef: string;
};

export function recordGateDecisionOutcome(input: {
  readonly claimId: string;
  readonly outcome: GateDecisionOutcome;
  readonly decidedAt: UtcInstant;
  readonly policyVersion: string;
  readonly evidenceRef: string;
}): GateDecisionRecord {
  return Object.freeze({
    claimId: input.claimId,
    outcome: input.outcome,
    decidedAt: input.decidedAt,
    policyVersion: input.policyVersion,
    evidenceRef: input.evidenceRef,
  });
}