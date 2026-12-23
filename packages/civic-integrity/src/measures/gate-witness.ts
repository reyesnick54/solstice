import type { ClaimId, ClaimStatus } from '../status/status.ts';

/** Read-only gate seal witness for measures traces — not a GateDecision (I5). */
export type GateDecisionWitness = {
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
  readonly ref: string;
};