import { brandAs, type Brand, type UtcInstant } from '@solstice/domain';

export const CLAIM_STATUSES = [
  'PROPOSED',
  'ABSTAINED',
  'UNDER_VERIFICATION',
  'CORROBORATED',
  'DISPUTED',
  'OPEN',
  'NEEDS_EVIDENCE',
  'CHALLENGED',
  'SUPERSEDED',
] as const;

export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export type ClaimId = Brand<string, 'CipClaimId'>;

export function claimId(value: string): ClaimId {
  if (value.length === 0) {
    throw new TypeError('claimId must be non-empty');
  }
  return brandAs<string, 'CipClaimId'>(value);
}

/** Append-only status observation; prior rows stay readable after transitions (I6). */
export type ClaimStatusRecord = {
  readonly status: ClaimStatus;
  readonly recordedAt: UtcInstant;
  /** Present when a verification gate sealed the transition. */
  readonly gateDecisionRef: string | null;
};

export type Claim = {
  readonly claimId: ClaimId;
  readonly status: ClaimStatus;
  readonly statusHistory: readonly ClaimStatusRecord[];
};

export function createProposedClaim(input: {
  readonly claimId: ClaimId;
  readonly recordedAt: UtcInstant;
}): Claim {
  const record: ClaimStatusRecord = Object.freeze({
    status: 'PROPOSED',
    recordedAt: input.recordedAt,
    gateDecisionRef: null,
  });
  return Object.freeze({
    claimId: input.claimId,
    status: 'PROPOSED',
    statusHistory: Object.freeze([record]),
  });
}