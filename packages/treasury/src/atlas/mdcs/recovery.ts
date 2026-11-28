import type { SettlementInstructionLifecycle } from './taxonomy.ts';
import type { SettlementInstruction } from './types.ts';

const RESUMABLE: ReadonlySet<SettlementInstructionLifecycle> = new Set([
  'SUBMITTED',
  'PENDING_FINALITY',
  'PARTIALLY_SETTLED',
  'COMPENSATION_PENDING',
  'RESERVATION_PENDING',
  'READY_FOR_EXECUTION',
]);

export type RecoveryGuidance =
  | { readonly action: 'RESUME'; readonly reason: string }
  | { readonly action: 'INVESTIGATE_UNKNOWN'; readonly reason: string }
  | { readonly action: 'NOOP'; readonly reason: string };

export function recoveryGuidanceForInstruction(instruction: SettlementInstruction): RecoveryGuidance {
  if (!RESUMABLE.has(instruction.lifecycleState)) {
    return Object.freeze({ action: 'NOOP', reason: 'terminal or pre-execution state' });
  }

  const unknownLeg = instruction.legs.find(
    (leg) => leg.submissionRef && leg.finality?.stage === 'REQUEST_ACCEPTED' && leg.submissionAttemptCount > 0,
  );
  if (unknownLeg) {
    return Object.freeze({
      action: 'INVESTIGATE_UNKNOWN',
      reason: 'leg submitted with unknown outcome — reconcile before resubmit',
    });
  }

  return Object.freeze({ action: 'RESUME', reason: 'durable workflow may continue without blind resubmit' });
}

export function legMayResubmit(instruction: SettlementInstruction, legId: string): boolean {
  const leg = instruction.legs.find((l) => l.legId === legId);
  if (!leg) {
    return false;
  }
  if (leg.submissionRef && leg.finality && leg.finality.stage !== 'REQUEST_ACCEPTED') {
    return false;
  }
  if (leg.submissionAttemptCount > 0 && leg.finality?.stage === 'REQUEST_ACCEPTED') {
    return false;
  }
  return instruction.lifecycleState === 'READY_FOR_EXECUTION' || instruction.lifecycleState === 'PARTIALLY_SETTLED';
}