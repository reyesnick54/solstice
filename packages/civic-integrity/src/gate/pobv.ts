import type { ClaimId, ClaimStatus } from '../status/status.ts';
import { evaluateGateConditions, bridgingModelDigest } from '../verification/bridging.ts';
import type { BridgingOutcome } from '../verification/types.ts';
import type { PobvParameterSet } from '../verification/params.ts';
import type { SimClaimSpec } from '../verification/types.ts';
import { issueGateDecision, type GateDecision, type GateConditionResults } from './decision.ts';

export type PobvGateEvaluation = {
  readonly bridging: BridgingOutcome;
  readonly conditions: GateConditionResults;
  readonly decision: GateDecision | null;
};

export function evaluatePobvGate(input: {
  readonly claim: SimClaimSpec;
  readonly claimStatus: ClaimStatus;
  readonly bridging: BridgingOutcome;
  readonly params: PobvParameterSet;
  readonly epochReference: string;
}): PobvGateEvaluation {
  const conditions = evaluateGateConditions({
    claim: input.claim,
    bridging: input.bridging,
    params: input.params,
  });
  const allMet =
    conditions.C1 &&
    conditions.C2 &&
    conditions.C3 &&
    conditions.C4 &&
    conditions.C5 &&
    conditions.C6;
  const targetStatus = input.bridging.proposedStatus;
  let decision: GateDecision | null = null;
  if (
    allMet &&
    (targetStatus === 'CORROBORATED' || targetStatus === 'DISPUTED') &&
    (input.claimStatus === 'UNDER_VERIFICATION' || input.claimStatus === 'CHALLENGED')
  ) {
    decision = issueGateDecision({
      claimId: input.claim.claimId as ClaimId,
      from: input.claimStatus,
      to: targetStatus,
      conditions,
      bridgingModelDigest: bridgingModelDigest(input.params.version),
      epochReference: input.epochReference,
      parameterSetVersion: input.params.version,
    });
  }
  return Object.freeze({ bridging: input.bridging, conditions, decision });
}