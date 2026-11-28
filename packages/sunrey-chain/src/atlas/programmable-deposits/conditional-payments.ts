import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { ConditionalPaymentSchedule, EscrowReservation, InstitutionalDepositClaim } from './types.ts';
import { pdcErr, pdcOk, type ProgrammableDepositResult } from './types.ts';

export function scheduleConditionalPayment(input: {
  readonly claim: InstitutionalDepositClaim;
  readonly scheduleId: string;
  readonly executeAtUtc: UtcInstant;
  readonly beneficiaryRef: string;
  readonly amountMinorUnits: bigint;
  readonly allowedBeneficiaries: readonly string[];
  readonly deliveryPredicateRef: string | null;
  readonly correlationId: string;
}): ProgrammableDepositResult<ConditionalPaymentSchedule> {
  if (input.claim.lifecycleStatus !== 'ISSUED' && input.claim.lifecycleStatus !== 'TRANSFERRED') {
    return pdcErr('PDC_LIFECYCLE_INVALID', 'conditional payment requires an active issued claim', input.correlationId);
  }
  if (!input.allowedBeneficiaries.includes(input.beneficiaryRef)) {
    return pdcErr('PDC_BENEFICIARY_RESTRICTED', 'beneficiary is not institution-approved', input.correlationId);
  }
  if (input.amountMinorUnits > input.claim.outstandingAmountMinorUnits) {
    return pdcErr('PDC_INSUFFICIENT_OUTSTANDING', 'payment exceeds outstanding claim', input.correlationId);
  }
  return pdcOk(
    Object.freeze({
      scheduleId: input.scheduleId,
      executeAtUtc: input.executeAtUtc,
      beneficiaryRef: input.beneficiaryRef,
      amountMinorUnits: input.amountMinorUnits,
      currency: input.claim.currency,
      deliveryPredicateRef: input.deliveryPredicateRef,
      status: 'SCHEDULED',
    }),
    input.correlationId,
  );
}

export function createEscrowReservation(input: {
  readonly claim: InstitutionalDepositClaim;
  readonly reservationId: string;
  readonly amountMinorUnits: bigint;
  readonly purpose: string;
  readonly expiresAtUtc: UtcInstant;
  readonly correlationId: string;
}): ProgrammableDepositResult<EscrowReservation> {
  if (input.amountMinorUnits > input.claim.outstandingAmountMinorUnits) {
    return pdcErr('PDC_INSUFFICIENT_OUTSTANDING', 'reservation exceeds outstanding claim', input.correlationId);
  }
  return pdcOk(
    Object.freeze({
      reservationId: input.reservationId,
      amountMinorUnits: input.amountMinorUnits,
      purpose: input.purpose,
      expiresAtUtc: input.expiresAtUtc,
      status: 'HELD',
    }),
    input.correlationId,
  );
}