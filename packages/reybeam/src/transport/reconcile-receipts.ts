import type { ReceiptIssuerKind } from '../receipt/scope.ts';
import {
  emptyScopedReceiptAggregate,
  ingestScopedReceipt,
  type ScopedReceipt,
  type ScopedReceiptAggregate,
  type ScopedReceiptIngestFailure,
} from '../receipt/scoped-receipt.ts';
import type { Result } from '@solstice/domain';
import { ok } from '@solstice/domain';

/**
 * Wave 2 reconnect reconciliation: ingest scoped receipts in any arrival order.
 * Financial outcome is order-independent when sequences are monotonic per issuer+scope.
 */
export function reconcileScopedReceiptBacklog(
  objectKey: string,
  receipts: readonly ScopedReceipt[],
  issuerKindForReceipt: (receipt: ScopedReceipt) => ReceiptIssuerKind,
  ingestOrder: readonly number[] = receipts.map((_, index) => index),
): Result<ScopedReceiptAggregate, ScopedReceiptIngestFailure> {
  let aggregate = emptyScopedReceiptAggregate(objectKey);
  for (const position of ingestOrder) {
    const receipt = receipts[position];
    if (receipt === undefined) {
      continue;
    }
    const next = ingestScopedReceipt(aggregate, receipt, issuerKindForReceipt(receipt));
    if (!next.ok) {
      return next;
    }
    aggregate = next.value;
  }
  return ok(aggregate);
}

export function settlementOutcomesEqual(
  left: ScopedReceiptAggregate,
  right: ScopedReceiptAggregate,
): boolean {
  const a = left.financial_outcome;
  const b = right.financial_outcome;
  if (a === null && b === null) {
    return true;
  }
  if (a === null || b === null) {
    return false;
  }
  return a.scope === b.scope && a.receipt_id === b.receipt_id;
}