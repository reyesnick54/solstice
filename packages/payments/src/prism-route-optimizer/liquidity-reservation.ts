import { randomUUID } from 'node:crypto';

import type { Money } from '../../../money/src/money.ts';
import type { RouteLiquidityReservationPort } from './types.ts';

export type InMemoryLiquidityReservationRecord = {
  readonly reservationId: string;
  readonly pathId: string;
  readonly amount: Money;
  readonly authorityId: string;
  readonly idempotencyKey: string;
};

export function createInMemoryRouteLiquidityReservationPort(): RouteLiquidityReservationPort & {
  readonly list: () => readonly InMemoryLiquidityReservationRecord[];
} {
  const store = new Map<string, InMemoryLiquidityReservationRecord>();
  return Object.freeze({
    reserve: (input) => {
      if (!input.authorityId) {
        return { ok: false, reason: 'authority_required' };
      }
      const existing = store.get(input.idempotencyKey);
      if (existing) {
        return { ok: true, reservationId: existing.reservationId };
      }
      const reservationId = `liq_res_${randomUUID()}`;
      const record = Object.freeze({
        reservationId,
        pathId: input.pathId,
        amount: input.amount,
        authorityId: input.authorityId,
        idempotencyKey: input.idempotencyKey,
      });
      store.set(input.idempotencyKey, record);
      return { ok: true, reservationId };
    },
    list: () => Object.freeze([...store.values()]),
  });
}