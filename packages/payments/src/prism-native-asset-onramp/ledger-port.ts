/**
 * Simulation fiat ledger accounting for on-ramp funding and purchase reserves.
 * Production paths must post through Ledger.postJournal with Execution Authority.
 */

import type { CurrencyCode } from '../../../domain/src/currency.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';
import type { Money } from '../../../money/src/money.ts';
import type { FiatFundingBalance } from './types.ts';

export type FiatLedgerPosting = {
  readonly postingId: string;
  readonly accountId: string;
  readonly kind:
    | 'CONFIRMED_FUNDING'
    | 'PROVIDER_FEE'
    | 'RESTRICTED_HOLD'
    | 'AVAILABLE_CREDIT'
    | 'PURCHASE_RESERVE'
    | 'RESERVE_RELEASE'
    | 'REVERSAL'
    | 'CHARGEBACK';
  readonly amountMinor: bigint;
  readonly currency: CurrencyCode;
  readonly at: UtcInstant;
  readonly idempotencyKey: string;
};

export type OnRampFiatLedgerPort = {
  readonly accountId: string;
  balance(): FiatFundingBalance;
  creditConfirmedFunding(input: {
    readonly amount: Money;
    readonly fee: Money;
    readonly restricted: Money;
    readonly now: UtcInstant;
    readonly idempotencyKey: string;
  }): FiatLedgerPosting;
  reserveForPurchase(input: {
    readonly amount: Money;
    readonly now: UtcInstant;
    readonly idempotencyKey: string;
  }): FiatLedgerPosting;
  releasePurchaseReserve(input: {
    readonly amount: Money;
    readonly now: UtcInstant;
    readonly idempotencyKey: string;
  }): FiatLedgerPosting;
  applyReversal(input: {
    readonly amount: Money;
    readonly now: UtcInstant;
    readonly idempotencyKey: string;
  }): FiatLedgerPosting;
  postings(): readonly FiatLedgerPosting[];
};

export function createSimulationOnRampFiatLedger(accountId: string, currency: CurrencyCode): OnRampFiatLedgerPort {
  let confirmed = 0n;
  let restricted = 0n;
  let reserved = 0n;
  let fees = 0n;
  const rows: FiatLedgerPosting[] = [];
  const seenKeys = new Set<string>();
  let seq = 0;

  const snapshot = (): FiatFundingBalance =>
    Object.freeze({
      accountId,
      currency,
      confirmedMinor: confirmed,
      restrictedMinor: restricted,
      availableMinor: confirmed - restricted - reserved,
      reservedForPurchaseMinor: reserved,
      providerFeesMinor: fees,
    });

  const post = (kind: FiatLedgerPosting['kind'], amountMinor: bigint, now: UtcInstant, idempotencyKey: string): FiatLedgerPosting => {
    if (seenKeys.has(idempotencyKey)) {
      const existing = rows.find((r) => r.idempotencyKey === idempotencyKey);
      if (existing) return existing;
    }
    seenKeys.add(idempotencyKey);
    const row: FiatLedgerPosting = Object.freeze({
      postingId: `flp_${++seq}`,
      accountId,
      kind,
      amountMinor,
      currency,
      at: now,
      idempotencyKey,
    });
    rows.push(row);
    return row;
  };

  return {
    accountId,
    balance: snapshot,
    creditConfirmedFunding({ amount, fee, restricted: restrictedAmount, now, idempotencyKey }) {
      confirmed += amount.minorUnits;
      restricted += restrictedAmount.minorUnits;
      fees += fee.minorUnits;
      confirmed -= fee.minorUnits;
      post('CONFIRMED_FUNDING', amount.minorUnits, now, `${idempotencyKey}:credit`);
      if (fee.minorUnits > 0n) post('PROVIDER_FEE', fee.minorUnits, now, `${idempotencyKey}:fee`);
      if (restrictedAmount.minorUnits > 0n) post('RESTRICTED_HOLD', restrictedAmount.minorUnits, now, `${idempotencyKey}:restricted`);
      return post('AVAILABLE_CREDIT', amount.minorUnits - fee.minorUnits - restrictedAmount.minorUnits, now, idempotencyKey);
    },
    reserveForPurchase({ amount, now, idempotencyKey }) {
      if (snapshot().availableMinor < amount.minorUnits) {
        throw new Error('INSUFFICIENT_AVAILABLE_FUNDS');
      }
      reserved += amount.minorUnits;
      return post('PURCHASE_RESERVE', amount.minorUnits, now, idempotencyKey);
    },
    releasePurchaseReserve({ amount, now, idempotencyKey }) {
      reserved = reserved > amount.minorUnits ? reserved - amount.minorUnits : 0n;
      return post('RESERVE_RELEASE', amount.minorUnits, now, idempotencyKey);
    },
    applyReversal({ amount, now, idempotencyKey }) {
      confirmed = confirmed > amount.minorUnits ? confirmed - amount.minorUnits : 0n;
      return post('REVERSAL', amount.minorUnits, now, idempotencyKey);
    },
    postings: () => Object.freeze([...rows]),
  };
}