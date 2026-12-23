import type { ClaimId, ClaimStatus } from '../status/status.ts';

const gateDecisionBrand = Symbol.for('@solstice/civic-integrity/GateDecision');

/** Nominal gate seal — only constructible inside src/gate/ (I5). */
export type GateDecision = {
  readonly [gateDecisionBrand]: true;
  readonly claimId: ClaimId;
  readonly from: ClaimStatus;
  readonly to: ClaimStatus;
  readonly conditions: {
    readonly C1: boolean;
    readonly C2: boolean;
    readonly C3: boolean;
    readonly C4: boolean;
    readonly C5: boolean;
    readonly C6: boolean;
  };
  readonly bridgingModelDigest: string;
  readonly epochReference: string;
  readonly parameterSetVersion: string;
};

export type GateConditionResults = GateDecision['conditions'];

export type IssueGateDecisionInput = {
  readonly claimId: ClaimId;
  readonly from: ClaimStatus;
  readonly to: ClaimStatus;
  readonly conditions: GateConditionResults;
  readonly bridgingModelDigest: string;
  readonly epochReference: string;
  readonly parameterSetVersion: string;
};

function assertAllConditionsMet(conditions: GateConditionResults): void {
  for (const key of ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'] as const) {
    if (!conditions[key]) {
      throw new Error(`GateDecision requires ${key}=true`);
    }
  }
}

/**
 * CORROBORATED and DISPUTED need all six conditions. NEEDS_EVIDENCE is only for a failed C1.
 * OPEN keeps C1 true and can never carry all-true conditions.
 */
function validateConditionsForTarget(to: ClaimStatus, conditions: GateConditionResults): void {
  if (to === 'CORROBORATED' || to === 'DISPUTED') {
    assertAllConditionsMet(conditions);
    return;
  }
  if (to === 'NEEDS_EVIDENCE') {
    if (conditions.C1) {
      throw new Error('NEEDS_EVIDENCE requires C1=false');
    }
    return;
  }
  if (to === 'OPEN') {
    if (!conditions.C1) {
      throw new Error('OPEN requires C1=true');
    }
    if ((['C1', 'C2', 'C3', 'C4', 'C5', 'C6'] as const).every((key) => conditions[key])) {
      throw new Error('OPEN cannot carry all-true gate conditions');
    }
    return;
  }
  throw new Error(`issueGateDecision does not support target status ${to}`);
}

/**
 * Internal gate constructor — not re-exported from the package index.
 * Wave 0 simulation only; production verification uses the governed gate runtime.
 */
export function issueGateDecision(input: IssueGateDecisionInput): GateDecision {
  if (input.bridgingModelDigest.length === 0) {
    throw new TypeError('bridgingModelDigest required');
  }
  if (input.epochReference.length === 0) {
    throw new TypeError('epochReference required');
  }
  if (input.parameterSetVersion.length === 0) {
    throw new TypeError('parameterSetVersion required');
  }
  validateConditionsForTarget(input.to, input.conditions);
  return Object.freeze({
    [gateDecisionBrand]: true as const,
    claimId: input.claimId,
    from: input.from,
    to: input.to,
    conditions: Object.freeze({ ...input.conditions }),
    bridgingModelDigest: input.bridgingModelDigest,
    epochReference: input.epochReference,
    parameterSetVersion: input.parameterSetVersion,
  }) as GateDecision;
}

export function gateDecisionRef(decision: GateDecision): string {
  return [
    decision.claimId,
    decision.from,
    decision.to,
    decision.epochReference,
    decision.parameterSetVersion,
    decision.bridgingModelDigest,
  ].join('|');
}