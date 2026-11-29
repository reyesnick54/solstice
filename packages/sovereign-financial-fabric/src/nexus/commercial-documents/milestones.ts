import { Money } from '@solstice/money';

import { pcdObjectCommitment } from './crypto.ts';
import { PCD_AGREEMENT_TERMS_DOMAIN } from './constants.ts';
import type { MilestonePaymentSpec, PaymentSchedule } from './types.ts';

export function buildPaymentScheduleCommitment(schedule: Omit<PaymentSchedule, 'scheduleCommitmentId'>): string {
  return pcdObjectCommitment(PCD_AGREEMENT_TERMS_DOMAIN, {
    kind: 'PAYMENT_SCHEDULE',
    scheduleId: schedule.scheduleId,
    agreementId: schedule.agreementId,
    agreementVersion: schedule.agreementVersion,
    milestones: schedule.milestones,
  });
}

export function freezePaymentSchedule(schedule: Omit<PaymentSchedule, 'scheduleCommitmentId'>): PaymentSchedule {
  const scheduleCommitmentId = buildPaymentScheduleCommitment(schedule);
  return Object.freeze({ ...schedule, scheduleCommitmentId });
}

export type MilestoneEligibilityInput = {
  readonly milestone: MilestonePaymentSpec;
  readonly deliveryEvidencePresent: boolean;
  readonly fulfillmentFractionBps: string | null;
  readonly priorMilestonesPaid: boolean;
};

export function evaluateMilestonePaymentEligibility(input: MilestoneEligibilityInput): {
  readonly eligible: boolean;
  readonly reasons: readonly string[];
} {
  const reasons: string[] = [];
  switch (input.milestone.kind) {
    case 'INITIAL':
      if (!input.priorMilestonesPaid) {
        // first milestone — no prior requirement
      }
      break;
    case 'VERIFIED_DELIVERY':
      if (!input.deliveryEvidencePresent) {
        reasons.push('delivery evidence required');
      }
      break;
    case 'PARTIAL_FULFILLMENT':
    case 'FINAL_ACCEPTANCE':
      if (input.milestone.eligibleAfterFulfillmentFractionBps && input.fulfillmentFractionBps) {
        if (BigInt(input.fulfillmentFractionBps) < BigInt(input.milestone.eligibleAfterFulfillmentFractionBps)) {
          reasons.push('insufficient fulfillment fraction');
        }
      } else {
        reasons.push('fulfillment fraction not recorded');
      }
      break;
    case 'SCHEDULED_INSTALLMENT':
      break;
    case 'AUTHORIZED_REFUND':
      reasons.push('refund milestones require explicit authorization workflow');
      break;
    default:
      break;
  }
  return Object.freeze({ eligible: reasons.length === 0, reasons: Object.freeze(reasons) });
}

export function sumMilestoneAmounts(currency: string, milestones: readonly MilestonePaymentSpec[]): string {
  let total = Money.fromMinorUnits(0n, currency);
  for (const m of milestones) {
    if (m.currency !== currency) {
      throw new Error('milestone currency mismatch');
    }
    total = total.plus(Money.fromMinorUnits(BigInt(m.amountMinor), currency));
  }
  return total.minorUnits.toString();
}