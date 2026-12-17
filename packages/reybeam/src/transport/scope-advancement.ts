import type { ReceiptScope } from '../receipt/scope.ts';
import { isReceiptScope, TRANSPORT_RECEIPT_SCOPES } from '../receipt/scope.ts';

const TRANSPORT_SCOPE_PROGRESSION: readonly ReceiptScope[] = TRANSPORT_RECEIPT_SCOPES;

export type TransportScopeAdvancement =
  | Readonly<{ readonly ok: true; readonly from: ReceiptScope; readonly to: ReceiptScope }>
  | Readonly<{ readonly ok: false; readonly code: 'NOT_TRANSPORT_SCOPE' | 'ALREADY_AT_TERMINAL' | 'NON_MONOTONIC' }>;

export function transportScopeRank(scope: ReceiptScope): number | null {
  const index = TRANSPORT_SCOPE_PROGRESSION.indexOf(scope);
  return index === -1 ? null : index;
}

export function nextTransportReceiptScope(current: ReceiptScope): ReceiptScope | null {
  const rank = transportScopeRank(current);
  if (rank === null) {
    return null;
  }
  const next = TRANSPORT_SCOPE_PROGRESSION[rank + 1];
  return next ?? null;
}

export function advanceTransportReceiptScope(current: ReceiptScope): TransportScopeAdvancement {
  if (!isReceiptScope(current)) {
    return { ok: false, code: 'NOT_TRANSPORT_SCOPE' };
  }
  const rank = transportScopeRank(current);
  if (rank === null) {
    return { ok: false, code: 'NOT_TRANSPORT_SCOPE' };
  }
  const next = TRANSPORT_SCOPE_PROGRESSION[rank + 1];
  if (!next) {
    return { ok: false, code: 'ALREADY_AT_TERMINAL' };
  }
  return Object.freeze({ ok: true, from: current, to: next });
}

export function assertMonotonicTransportScopeAdvance(
  prior: ReceiptScope,
  next: ReceiptScope,
): TransportScopeAdvancement {
  const priorRank = transportScopeRank(prior);
  const nextRank = transportScopeRank(next);
  if (priorRank === null || nextRank === null) {
    return { ok: false, code: 'NOT_TRANSPORT_SCOPE' };
  }
  if (nextRank <= priorRank) {
    return { ok: false, code: 'NON_MONOTONIC' };
  }
  return Object.freeze({ ok: true, from: prior, to: next });
}