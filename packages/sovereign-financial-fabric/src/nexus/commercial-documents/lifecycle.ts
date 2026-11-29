import type { AgreementLifecycleStatus, InvoiceLifecycleStatus } from './constants.ts';
import type { CanonicalSettlementRecord } from './types.ts';
import { Money } from '@solstice/money';

const INVOICE_TRANSITIONS: Readonly<Record<InvoiceLifecycleStatus, readonly InvoiceLifecycleStatus[]>> = Object.freeze({
  DRAFT: ['ISSUED', 'CANCELLED'],
  ISSUED: ['DELIVERED', 'CANCELLED', 'SUPERSEDED'],
  DELIVERED: ['ACKNOWLEDGED', 'DISPUTED', 'OVERDUE', 'PAYMENT_PENDING'],
  ACKNOWLEDGED: ['PAYMENT_PENDING', 'DISPUTED', 'OVERDUE'],
  DISPUTED: ['ACKNOWLEDGED', 'CANCELLED', 'SUPERSEDED'],
  PAYMENT_PENDING: ['PARTIALLY_PAID', 'PAID', 'OVERDUE', 'DISPUTED'],
  PARTIALLY_PAID: ['PAID', 'OVERDUE', 'DISPUTED'],
  PAID: [],
  OVERDUE: ['PARTIALLY_PAID', 'PAID', 'DISPUTED', 'CANCELLED'],
  CANCELLED: [],
  SUPERSEDED: [],
});

const AGREEMENT_TRANSITIONS: Readonly<Record<AgreementLifecycleStatus, readonly AgreementLifecycleStatus[]>> =
  Object.freeze({
    DRAFT: ['OFFERED'],
    OFFERED: ['COUNTEROFFERED', 'ACCEPTANCE_PENDING', 'EXPIRED'],
    COUNTEROFFERED: ['OFFERED', 'ACCEPTANCE_PENDING', 'EXPIRED'],
    ACCEPTANCE_PENDING: ['ACCEPTED', 'COUNTEROFFERED', 'EXPIRED'],
    ACCEPTED: ['ACTIVE'],
    ACTIVE: ['PERFORMANCE_PENDING', 'DISPUTED', 'TERMINATED', 'EXPIRED'],
    PERFORMANCE_PENDING: ['PARTIALLY_FULFILLED', 'FULFILLED', 'DISPUTED'],
    PARTIALLY_FULFILLED: ['FULFILLED', 'DISPUTED'],
    FULFILLED: ['TERMINATED'],
    DISPUTED: ['ACTIVE', 'TERMINATED'],
    TERMINATED: [],
    EXPIRED: [],
  });

export function assertInvoiceLifecycleTransition(from: InvoiceLifecycleStatus, to: InvoiceLifecycleStatus): void {
  const allowed = INVOICE_TRANSITIONS[from];
  if (!allowed.includes(to)) {
    throw new Error(`invalid invoice lifecycle transition ${from} → ${to}`);
  }
}

export function assertAgreementLifecycleTransition(from: AgreementLifecycleStatus, to: AgreementLifecycleStatus): void {
  const allowed = AGREEMENT_TRANSITIONS[from];
  if (!allowed.includes(to)) {
    throw new Error(`invalid agreement lifecycle transition ${from} → ${to}`);
  }
}

export function deriveInvoicePaymentStatus(input: {
  readonly declaredStatus: InvoiceLifecycleStatus;
  readonly invoiceId: string;
  readonly currency: string;
  readonly totalPayableMinor: string;
  readonly dueDate: string;
  readonly nowUtc: string;
  readonly settlementRecords: readonly CanonicalSettlementRecord[];
}): InvoiceLifecycleStatus {
  const forInvoice = input.settlementRecords.filter((r) => r.invoiceId === input.invoiceId && r.currency === input.currency);
  if (forInvoice.length === 0) {
    if (input.nowUtc > input.dueDate && input.declaredStatus !== 'CANCELLED' && input.declaredStatus !== 'SUPERSEDED') {
      if (input.declaredStatus === 'DRAFT' || input.declaredStatus === 'ISSUED') {
        return input.declaredStatus;
      }
      return 'OVERDUE';
    }
    return input.declaredStatus;
  }

  let settled = Money.fromMinorUnits(0n, input.currency);
  for (const row of forInvoice) {
    settled = settled.plus(Money.fromMinorUnits(BigInt(row.amountMinor), input.currency));
  }
  const total = Money.fromMinorUnits(BigInt(input.totalPayableMinor), input.currency);
  if (settled.minorUnits === 0n) {
    return input.nowUtc > input.dueDate ? 'OVERDUE' : input.declaredStatus;
  }
  if (settled.minorUnits >= total.minorUnits) {
    return 'PAID';
  }
  return 'PARTIALLY_PAID';
}