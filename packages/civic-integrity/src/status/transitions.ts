import { err, ok, type Result, type UtcInstant } from '@solstice/domain';
import { gateDecisionRef, isSealedGateDecision, type GateDecision } from '../gate/decision.ts';
import type { Claim, ClaimStatus, ClaimStatusRecord } from './status.ts';

/**
 * Pure allowed-transition table for CIP claim status (Wave 0).
 * Rebuttals (I7) enter CHALLENGED; CORROBORATED may only exit to CHALLENGED or SUPERSEDED.
 */
const ALLOWED_TRANSITION_TABLE: Record<ClaimStatus, readonly ClaimStatus[]> = {
  PROPOSED: ['UNDER_VERIFICATION', 'ABSTAINED', 'SUPERSEDED'],
  ABSTAINED: ['UNDER_VERIFICATION', 'SUPERSEDED'],
  UNDER_VERIFICATION: ['CORROBORATED', 'DISPUTED', 'OPEN', 'NEEDS_EVIDENCE', 'ABSTAINED'],
  NEEDS_EVIDENCE: ['UNDER_VERIFICATION', 'CHALLENGED', 'SUPERSEDED'],
  OPEN: ['UNDER_VERIFICATION', 'CHALLENGED', 'SUPERSEDED'],
  DISPUTED: ['UNDER_VERIFICATION', 'CHALLENGED', 'SUPERSEDED'],
  CORROBORATED: ['CHALLENGED', 'SUPERSEDED'],
  CHALLENGED: ['CORROBORATED', 'DISPUTED', 'OPEN', 'NEEDS_EVIDENCE', 'SUPERSEDED'],
  SUPERSEDED: [],
};

export const ALLOWED_TRANSITIONS: Readonly<Record<ClaimStatus, readonly ClaimStatus[]>> =
  Object.freeze(ALLOWED_TRANSITION_TABLE);

export type TransitionRefusalCode =
  | 'ILLEGAL_TRANSITION'
  | 'GATE_DECISION_REQUIRED'
  | 'UNEXPECTED_GATE_DECISION'
  | 'GATE_DECISION_MISMATCH';

export type TransitionRefusal = {
  readonly code: TransitionRefusalCode;
  readonly message: string;
};

export function isAllowedTransition(from: ClaimStatus, to: ClaimStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function transitionRequiresGateDecision(from: ClaimStatus): boolean {
  return from === 'UNDER_VERIFICATION' || from === 'CHALLENGED';
}

type GateRequiredFrom = 'UNDER_VERIFICATION' | 'CHALLENGED';

export type ApplyTransitionArgs<
  From extends ClaimStatus,
  To extends ClaimStatus,
> = From extends GateRequiredFrom ? [claim: Claim & { status: From }, to: To, decision: GateDecision] : [claim: Claim & { status: From }, to: To];

function validateGateDecision(
  claim: Claim,
  to: ClaimStatus,
  decision: GateDecision,
): TransitionRefusal | null {
  if (!isSealedGateDecision(decision)) {
    return {
      code: 'GATE_DECISION_MISMATCH',
      message: 'GateDecision is not gate-sealed (I5)',
    };
  }
  if (decision.claimId !== claim.claimId) {
    return {
      code: 'GATE_DECISION_MISMATCH',
      message: 'GateDecision claimId does not match claim',
    };
  }
  if (decision.from !== claim.status) {
    return {
      code: 'GATE_DECISION_MISMATCH',
      message: 'GateDecision from does not match claim status',
    };
  }
  if (decision.to !== to) {
    return {
      code: 'GATE_DECISION_MISMATCH',
      message: 'GateDecision to does not match requested target status',
    };
  }
  return null;
}

export function applyTransition<To extends ClaimStatus>(
  claim: Claim & { readonly status: GateRequiredFrom },
  to: To,
  gateDecision: GateDecision,
  recordedAt?: UtcInstant,
): Result<Claim & { readonly status: To }, TransitionRefusal>;
export function applyTransition<
  From extends Exclude<ClaimStatus, GateRequiredFrom>,
  To extends ClaimStatus,
>(
  claim: Claim & { readonly status: From },
  to: To,
  recordedAt?: UtcInstant,
): Result<Claim & { readonly status: To }, TransitionRefusal>;
export function applyTransition(
  claim: Claim,
  to: ClaimStatus,
  gateDecisionOrRecordedAt?: GateDecision | UtcInstant,
  maybeRecordedAt?: UtcInstant,
): Result<Claim, TransitionRefusal> {
  let gateDecision: GateDecision | undefined;
  let recordedAt: UtcInstant | undefined;
  if (transitionRequiresGateDecision(claim.status)) {
    gateDecision = gateDecisionOrRecordedAt as GateDecision | undefined;
    recordedAt = maybeRecordedAt;
  } else {
    gateDecision = undefined;
    recordedAt = gateDecisionOrRecordedAt as UtcInstant | undefined;
  }
  if (!isAllowedTransition(claim.status, to)) {
    return err({
      code: 'ILLEGAL_TRANSITION',
      message: `Transition ${claim.status} -> ${to} is not allowed`,
    });
  }

  const needsGate = transitionRequiresGateDecision(claim.status);
  if (needsGate && gateDecision === undefined) {
    return err({
      code: 'GATE_DECISION_REQUIRED',
      message: `Transition ${claim.status} -> ${to} requires a GateDecision`,
    });
  }
  if (!needsGate && gateDecision !== undefined) {
    return err({
      code: 'UNEXPECTED_GATE_DECISION',
      message: `Transition ${claim.status} -> ${to} must not carry a GateDecision`,
    });
  }

  if (gateDecision !== undefined) {
    const mismatch = validateGateDecision(claim, to, gateDecision);
    if (mismatch !== null) {
      return err(mismatch);
    }
  }

  const instant = recordedAt ?? claim.statusHistory[claim.statusHistory.length - 1]!.recordedAt;
  const record: ClaimStatusRecord = Object.freeze({
    status: to,
    recordedAt: instant,
    gateDecisionRef: gateDecision === undefined ? null : gateDecisionRef(gateDecision),
  });

  const next: Claim = Object.freeze({
    claimId: claim.claimId,
    status: to,
    statusHistory: Object.freeze([...claim.statusHistory, record]),
  });

  return ok(next);
}