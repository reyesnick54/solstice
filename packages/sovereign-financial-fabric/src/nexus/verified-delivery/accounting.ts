import type { AgreementDeliveryAccounting, ContractualDeliverySpecification } from './types.ts';

function parseQty(value: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`invalid quantity: ${value}`);
  }
  return n;
}

function fmtQty(n: number): string {
  return n.toFixed(6).replace(/\.?0+$/, '') || '0';
}

function intervalsOverlap(
  a: { readonly start: string; readonly end: string },
  b: { readonly start: string; readonly end: string },
): boolean {
  const a0 = Date.parse(a.start);
  const a1 = Date.parse(a.end);
  const b0 = Date.parse(b.start);
  const b1 = Date.parse(b.end);
  return a0 < b1 && b0 < a1;
}

export function createEmptyAccounting(
  spec: ContractualDeliverySpecification,
  reservedQuantity: string,
  now: string,
): AgreementDeliveryAccounting {
  return Object.freeze({
    agreementRef: spec.agreementRef,
    measurementUnit: spec.measurementUnit,
    contractedQuantity: spec.contractedResourceQuantity,
    reservedQuantity,
    reportedQuantity: '0',
    verifiedDeliveredQuantity: '0',
    previouslyCompensatedQuantity: '0',
    remainingEligibleQuantity: spec.contractedResourceQuantity,
    pendingPaymentAmountMinor: '0',
    settledPaymentAmountMinor: '0',
    disputedAmountMinor: '0',
    compensatedIntervals: Object.freeze([]),
    updatedAt: now,
  });
}

export function applyVerifiedDelivery(
  accounting: AgreementDeliveryAccounting,
  input: {
    readonly authorizedQuantity: string;
    readonly periodStart: string;
    readonly periodEnd: string;
    readonly pendingPaymentMinor: string;
    readonly now: string;
  },
): { readonly accounting: AgreementDeliveryAccounting; readonly duplicate: boolean } {
  for (const interval of accounting.compensatedIntervals) {
    if (
      intervalsOverlap(
        { start: interval.start, end: interval.end },
        { start: input.periodStart, end: input.periodEnd },
      )
    ) {
      return { accounting, duplicate: true };
    }
  }

  const verified = parseQty(accounting.verifiedDeliveredQuantity) + parseQty(input.authorizedQuantity);
  const contracted = parseQty(accounting.contractedQuantity);
  const cappedVerified = Math.min(verified, contracted);
  const compensated = parseQty(accounting.previouslyCompensatedQuantity);
  const remaining = Math.max(0, contracted - compensated);

  return {
    duplicate: false,
    accounting: Object.freeze({
      ...accounting,
      verifiedDeliveredQuantity: fmtQty(cappedVerified),
      remainingEligibleQuantity: fmtQty(remaining),
      pendingPaymentAmountMinor: input.pendingPaymentMinor,
      compensatedIntervals: Object.freeze([
        ...accounting.compensatedIntervals,
        Object.freeze({
          start: input.periodStart,
          end: input.periodEnd,
          quantity: input.authorizedQuantity,
        }),
      ]),
      updatedAt: input.now,
    }),
  };
}

export function recordSettlement(
  accounting: AgreementDeliveryAccounting,
  input: {
    readonly compensatedQuantity: string;
    readonly settledMinor: string;
    readonly now: string;
  },
): AgreementDeliveryAccounting {
  const prevComp = parseQty(accounting.previouslyCompensatedQuantity) + parseQty(input.compensatedQuantity);
  const contracted = parseQty(accounting.contractedQuantity);
  const remaining = Math.max(0, contracted - prevComp);
  const settled = (BigInt(accounting.settledPaymentAmountMinor) + BigInt(input.settledMinor)).toString();
  return Object.freeze({
    ...accounting,
    previouslyCompensatedQuantity: fmtQty(Math.min(prevComp, contracted)),
    remainingEligibleQuantity: fmtQty(remaining),
    pendingPaymentAmountMinor: '0',
    settledPaymentAmountMinor: settled,
    updatedAt: input.now,
  });
}

export function calculateEligiblePaymentMinor(
  verifiedQuantity: string,
  unitPriceMinor: string,
  previouslyCompensatedQuantity: string,
): string {
  const billable = Math.max(0, parseQty(verifiedQuantity) - parseQty(previouslyCompensatedQuantity));
  const minor = BigInt(Math.floor(billable)) * BigInt(unitPriceMinor);
  return minor.toString();
}