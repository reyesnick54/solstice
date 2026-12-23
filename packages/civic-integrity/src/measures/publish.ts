import { PUBLICATION_ENABLED } from './common.ts';
import type { LensComparison } from './types.ts';

export type Publishability =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: string; readonly path?: string };

export function publishable(comparison: LensComparison, traceComplete = false): Publishability {
  if (!PUBLICATION_ENABLED) {
    return { ok: false, reason: 'PUBLICATION_ENABLED is false' };
  }
  if (comparison.results.length < 2) {
    return { ok: false, reason: 'fewer than two lenses' };
  }
  if (!traceComplete) {
    return { ok: false, reason: 'incomplete measure trace', path: 'trace.root' };
  }
  return { ok: true };
}