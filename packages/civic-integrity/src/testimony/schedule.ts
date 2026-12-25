import { TESTIMONY_CUSTODIAN_SET_MAX_AGE_DAYS_DEFAULT } from './constants.ts';
import type { TestimonyCustodianSetActivationV1 } from './ceremony-types.ts';

export type RotationScheduleReason = 'MAX_AGE' | 'COMPROMISE' | 'NOT_DUE';

export function testimonyCustodianSetRotationDue(input: {
  readonly activation: TestimonyCustodianSetActivationV1 | null;
  readonly asOfUtc: string;
  readonly maxAgeDays?: number;
  readonly compromiseSuspected?: boolean;
}): Readonly<{ readonly due: boolean; readonly reason: RotationScheduleReason }> {
  if (input.compromiseSuspected === true) {
    return Object.freeze({ due: true, reason: 'COMPROMISE' });
  }
  const activation = input.activation;
  if (!activation) {
    return Object.freeze({ due: false, reason: 'NOT_DUE' });
  }
  const maxAgeDays = input.maxAgeDays ?? TESTIMONY_CUSTODIAN_SET_MAX_AGE_DAYS_DEFAULT;
  const activatedMs = Date.parse(activation.activatedAtUtc);
  const asOfMs = Date.parse(input.asOfUtc);
  if (!Number.isFinite(activatedMs) || !Number.isFinite(asOfMs)) {
    return Object.freeze({ due: false, reason: 'NOT_DUE' });
  }
  const ageDays = (asOfMs - activatedMs) / (24 * 60 * 60 * 1000);
  if (ageDays > maxAgeDays) {
    return Object.freeze({ due: true, reason: 'MAX_AGE' });
  }
  return Object.freeze({ due: false, reason: 'NOT_DUE' });
}