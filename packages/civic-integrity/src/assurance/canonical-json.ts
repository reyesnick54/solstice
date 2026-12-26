import { compareCodeUnits } from '../verification/fixed.ts';

/** Deterministic JSON for assurance reports and digests (sorted object keys, bigint as decimal). */
export function stableAssuranceJson(value: unknown): string {
  return JSON.stringify(value, (_key, nested) => {
    if (typeof nested === 'bigint') {
      return nested.toString(10);
    }
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      return Object.fromEntries(
        Object.entries(nested as Record<string, unknown>).sort(([left], [right]) =>
          compareCodeUnits(left, right),
        ),
      );
    }
    return nested;
  });
}