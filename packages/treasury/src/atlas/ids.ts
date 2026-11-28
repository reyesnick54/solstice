import type { Brand } from '../../../domain/src/brand.ts';

export type SpendabilityDecisionId = Brand<string, 'SpendabilityDecisionId'>;
export type SpendabilityRequestId = Brand<string, 'SpendabilityRequestId'>;
export type SpendabilityReservationId = Brand<string, 'SpendabilityReservationId'>;

export function asSpendabilityDecisionId(value: string): SpendabilityDecisionId {
  return value as SpendabilityDecisionId;
}

export function asSpendabilityRequestId(value: string): SpendabilityRequestId {
  return value as SpendabilityRequestId;
}

export function asSpendabilityReservationId(value: string): SpendabilityReservationId {
  return value as SpendabilityReservationId;
}