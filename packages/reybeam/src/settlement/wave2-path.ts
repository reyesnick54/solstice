/**
 * Wave 2 settlement path contract (domain-only). Integration composes Kernel and Ledger;
 * this module names the only permitted path and validates attempt records.
 */

export const REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID = 'reybeam/wave2/kernel-ledger' as const;

export type ReyBeamWave2CanonicalSettlementPathId = typeof REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID;

export const REYBEAM_WAVE2_SETTLEMENT_STEPS = Object.freeze([
  'MATERIALIZE_ACTION_INTENT',
  'KERNEL_SUBMIT',
  'KERNEL_DECISION',
  'VERIFY_EXECUTION_AUTHORITY',
  'LEDGER_POST_JOURNAL',
] as const);

export type ReyBeamWave2SettlementStep = (typeof REYBEAM_WAVE2_SETTLEMENT_STEPS)[number];

export const REYBEAM_KERNEL_DECISIONS_THAT_SETTLE_NOTHING = Object.freeze([
  'HOLD',
  'BLOCK',
  'DEFER',
  'REQUIRE_MANUAL_REVIEW',
] as const);

export type ReyBeamKernelDecisionThatSettlesNothing =
  (typeof REYBEAM_KERNEL_DECISIONS_THAT_SETTLE_NOTHING)[number];

export type ReyBeamWave2KernelDecision = ReyBeamKernelDecisionThatSettlesNothing | 'ALLOW';

export type ReyBeamWave2SettlementAttempt = Readonly<{
  readonly path_id: string;
  readonly intent_materialized: boolean;
  readonly kernel_submitted: boolean;
  readonly kernel_decision?: ReyBeamWave2KernelDecision;
  readonly execution_authority_verified?: boolean;
  readonly journal_posted?: boolean;
  readonly evidence_sealed?: boolean;
}>;

export type ReyBeamSettlementPathViolationCode =
  | 'NON_CANONICAL_SETTLEMENT_PATH'
  | 'JOURNAL_WITHOUT_KERNEL_ALLOW'
  | 'JOURNAL_WITHOUT_EXECUTION_AUTHORITY'
  | 'SETTLEMENT_WITHOUT_INTENT'
  | 'TRANSPORT_ONLY_SETTLEMENT';

export type ReyBeamSettlementPathViolation = Readonly<{
  readonly code: ReyBeamSettlementPathViolationCode;
  readonly detail: string;
}>;

export function isCanonicalWave2SettlementPathId(pathId: string): pathId is ReyBeamWave2CanonicalSettlementPathId {
  return pathId === REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID;
}

export function kernelDecisionSettlesNothing(
  decision: ReyBeamWave2KernelDecision,
): decision is ReyBeamKernelDecisionThatSettlesNothing {
  return (REYBEAM_KERNEL_DECISIONS_THAT_SETTLE_NOTHING as readonly string[]).includes(decision);
}

/**
 * Validates that a settlement attempt stayed on the Wave 2 path and never posted without Kernel ALLOW + EA.
 */
export function validateWave2SettlementAttempt(
  attempt: ReyBeamWave2SettlementAttempt,
): ReyBeamSettlementPathViolation | null {
  if (!isCanonicalWave2SettlementPathId(attempt.path_id)) {
    return {
      code: 'NON_CANONICAL_SETTLEMENT_PATH',
      detail: `settlement path ${attempt.path_id} is not ${REYBEAM_WAVE2_CANONICAL_SETTLEMENT_PATH_ID}`,
    };
  }
  if (attempt.journal_posted && !attempt.intent_materialized) {
    return {
      code: 'SETTLEMENT_WITHOUT_INTENT',
      detail: 'ledger journal posted without materialized ActionIntent',
    };
  }
  if (attempt.journal_posted && attempt.kernel_decision !== 'ALLOW') {
    return {
      code: 'JOURNAL_WITHOUT_KERNEL_ALLOW',
      detail: 'ledger journal posted without Kernel ALLOW',
    };
  }
  if (attempt.journal_posted && attempt.execution_authority_verified !== true) {
    return {
      code: 'JOURNAL_WITHOUT_EXECUTION_AUTHORITY',
      detail: 'ledger journal posted without verified Execution Authority',
    };
  }
  if (
    attempt.kernel_decision !== undefined &&
    kernelDecisionSettlesNothing(attempt.kernel_decision) &&
    attempt.journal_posted === true
  ) {
    return {
      code: 'JOURNAL_WITHOUT_KERNEL_ALLOW',
      detail: `${attempt.kernel_decision} must not post a journal`,
    };
  }
  return null;
}