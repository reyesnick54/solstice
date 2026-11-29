import type { ExecutableEconomicQuote, LiquidityReservation } from './types.ts';
import { PrismLiquidityReservationStore } from './reservation-store.ts';
import { quoteExpired } from './quote-service.ts';
import type { UtcInstant } from '../../../domain/src/time.ts';

export type QuoteMonitorView = {
  readonly quoteId: string;
  readonly classification: ExecutableEconomicQuote['classification'];
  readonly marketId: string;
  readonly expiresAt: UtcInstant;
  readonly indicative: boolean;
  readonly guaranteedExecution: boolean;
};

export type ReservationMonitorView = {
  readonly reservationId: string;
  readonly quoteId: string;
  readonly lifecycle: LiquidityReservation['lifecycle'];
  readonly principalId: string;
  readonly reservedQuantityMinor: bigint;
  readonly consumedQuantityMinor: bigint;
};

export function listQuotesForPrincipal(
  quotes: readonly ExecutableEconomicQuote[],
  principalId: string | null,
  role: 'CUSTOMER' | 'INSTITUTION' | 'OPERATIONS',
): readonly QuoteMonitorView[] {
  return Object.freeze(
    quotes
      .filter((q) => {
        if (role === 'OPERATIONS') {
          return true;
        }
        if (role === 'INSTITUTION') {
          return q.quoteIssuer === principalId || q.authorizedPrincipal === principalId;
        }
        return q.authorizedPrincipal === principalId;
      })
      .map((q) =>
        Object.freeze({
          quoteId: q.quoteId,
          classification: q.classification,
          marketId: q.marketId,
          expiresAt: q.expiresAt,
          indicative: q.indicative,
          guaranteedExecution: q.guaranteedExecution,
        }),
      ),
  );
}

export function listReservationsForPrincipal(
  store: PrismLiquidityReservationStore,
  principalId: string | null,
  role: 'CUSTOMER' | 'INSTITUTION' | 'OPERATIONS',
): readonly ReservationMonitorView[] {
  return Object.freeze(
    store
      .list()
      .filter((r) => role === 'OPERATIONS' || r.authorizedPrincipal === principalId)
      .map((r) =>
        Object.freeze({
          reservationId: r.reservationId,
          quoteId: r.quoteId,
          lifecycle: r.lifecycle,
          principalId: r.authorizedPrincipal,
          reservedQuantityMinor: r.reservedQuantityMinor,
          consumedQuantityMinor: r.consumedQuantityMinor,
        }),
      ),
  );
}

export function activeQuoteCount(quotes: readonly ExecutableEconomicQuote[], now: UtcInstant): number {
  return quotes.filter((q) => !quoteExpired(q, now) && q.classification !== 'WITHDRAWN').length;
}