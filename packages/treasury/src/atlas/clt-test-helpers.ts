import { asUtcInstant } from '../../../domain/src/time.ts';

/** ISO instants for CLT tests — satisfies UtcInstant branded typing. */
export const CLT_TEST_TS = {
  t09: asUtcInstant('2026-11-28T09:00:00.000Z'),
  t10: asUtcInstant('2026-11-28T10:00:00.000Z'),
  t11_55: asUtcInstant('2026-11-28T11:55:00.000Z'),
  t11_58: asUtcInstant('2026-11-28T11:58:00.000Z'),
  t12: asUtcInstant('2026-11-28T12:00:00.000Z'),
  t27: asUtcInstant('2026-11-27T09:00:00.000Z'),
  t30: asUtcInstant('2026-11-30T10:00:00.000Z'),
} as const;