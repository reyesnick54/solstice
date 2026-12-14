import { createHash } from 'node:crypto';

import type { Clock } from '@solstice/config';

import { decimalToUnits, unitsToDecimal } from '../decimal.ts';
import { alpacaInstrument, type AlpacaInstrument } from './instruments.ts';
import type {
  ProviderCancelResult,
  ProviderFillEvent,
  ProviderSubmitRequest,
  ProviderSubmitResult,
} from '../../order-lifecycle/provider-port.ts';
import type { HeliosVenueOrderGateway, VenueBalance, VenueOrderSnapshot, VenueQuote } from '../types.ts';

type SimOrder = {
  readonly id: string;
  readonly clientOrderId: string;
  instrument: AlpacaInstrument;
  side: 'buy' | 'sell';
  qtyUnits: bigint;
  filledUnits: bigint;
  status: 'new' | 'filled' | 'canceled' | 'rejected';
  // mutable in sim only
  limitPriceMinor: bigint | null;
};

/**
 * In-memory Alpaca paper-style exchange for HELIOS tests. Speaks a small subset of
 * the Alpaca trading API shape through {@link AlpacaVenueGateway}.
 */
export class SimulatedAlpacaExchange implements HeliosVenueOrderGateway {
  readonly venueId = 'alpaca_paper' as const;
  private readonly clock: Clock;
  private readonly balanceLedger = new Map<string, bigint>();
  private readonly quotes = new Map<string, { bidMinor: bigint; askMinor: bigint; lastMinor: bigint }>();
  private readonly orders = new Map<string, SimOrder>();
  private seq = 0;
  acceptedOrders = 0;

  constructor(input: { readonly clock: Clock }) {
    this.clock = input.clock;
    this.balanceLedger.set('USD', 500_000_00n); // $500k paper cash (minor cents)
  }

  setBalanceUsd(decimal: string): void {
    this.balanceLedger.set('USD', decimalToUnits(decimal, 2, 'EXACT'));
  }

  setQuote(instrumentId: string, bid: string, ask: string): void {
    const bidMinor = decimalToUnits(bid, 2, 'EXACT');
    const askMinor = decimalToUnits(ask, 2, 'EXACT');
    const lastMinor = (bidMinor + askMinor) / 2n;
    this.quotes.set(instrumentId, { bidMinor, askMinor, lastMinor });
  }

  async submit(request: ProviderSubmitRequest): Promise<ProviderSubmitResult> {
    const instrument = alpacaInstrument(request.instrumentId);
    if (!instrument) {
      return {
        outcome: 'REJECTED',
        providerOrderId: `rej_${request.externalOperationId}`,
        evidenceRef: `alpaca:reject:${request.externalOperationId}`,
      };
    }
  const qtyUnits = BigInt(request.quantityUnits);
    if (qtyUnits < instrument.orderMinUnits) {
      return {
        outcome: 'REJECTED',
        providerOrderId: `rej_${request.externalOperationId}`,
        evidenceRef: `alpaca:min:${request.externalOperationId}`,
      };
    }
    const quote = this.quotes.get(request.instrumentId);
    if (!quote) {
      return {
        outcome: 'UNAVAILABLE',
        message: 'no quote',
      };
    }
    const existing = [...this.orders.values()].find((o) => o.clientOrderId === request.externalOperationId);
    if (existing) {
      return {
        outcome: 'ACKNOWLEDGED',
        providerOrderId: existing.id,
        evidenceRef: `alpaca:dup:${request.externalOperationId}`,
      };
    }

    const id = `alp_ord_${++this.seq}`;
    const side = request.side === 'BUY' ? 'buy' : 'sell';
    const priceMinor = side === 'buy' ? quote.askMinor : quote.bidMinor;
    const notionalMinor = (qtyUnits * priceMinor) / 10n ** BigInt(instrument.qtyDecimals);
    const cash = this.balanceLedger.get('USD') ?? 0n;
    if (side === 'buy' && notionalMinor > cash) {
      return {
        outcome: 'REJECTED',
        providerOrderId: `rej_${request.externalOperationId}`,
        evidenceRef: `alpaca:cash:${request.externalOperationId}`,
      };
    }

    const order: SimOrder = {
      id,
      clientOrderId: request.externalOperationId,
      instrument,
      side,
      qtyUnits,
      filledUnits: qtyUnits,
      status: 'filled',
      limitPriceMinor: request.limitPriceMinorUnits ? BigInt(request.limitPriceMinorUnits) : null,
    };
    this.orders.set(id, order);
    this.acceptedOrders += 1;

    const feeMinor = (notionalMinor * 1n) / 1000n; // 10 bps sim fee
    if (side === 'buy') {
      this.balanceLedger.set('USD', cash - notionalMinor - feeMinor);
      const posKey = `pos:${instrument.instrumentId}`;
      const held = this.balanceLedger.get(posKey) ?? 0n;
      this.balanceLedger.set(posKey, held + qtyUnits);
    } else {
      const posKey = `pos:${instrument.instrumentId}`;
      const held = this.balanceLedger.get(posKey) ?? 0n;
      if (held < qtyUnits) {
        this.orders.set(id, { ...order, status: 'rejected', filledUnits: 0n });
        return {
          outcome: 'REJECTED',
          providerOrderId: id,
          evidenceRef: `alpaca:pos:${request.externalOperationId}`,
        };
      }
      this.balanceLedger.set(posKey, held - qtyUnits);
      this.balanceLedger.set('USD', cash + notionalMinor - feeMinor);
    }

    return {
      outcome: 'ACKNOWLEDGED',
      providerOrderId: id,
      evidenceRef: `alpaca:ack:${request.externalOperationId}`,
    };
  }

  async queryByOperation(externalOperationId: string): Promise<VenueOrderSnapshot> {
    const order = [...this.orders.values()].find((o) => o.clientOrderId === externalOperationId);
    if (!order) {
      return { kind: 'ABSENT', evidenceRef: `alpaca:absent:${externalOperationId}` };
    }
    const quote = this.quotes.get(order.instrument.instrumentId);
    const priceMinor = quote
      ? order.side === 'buy'
        ? quote.askMinor
        : quote.bidMinor
      : 0n;
    const fill: ProviderFillEvent = {
      providerFillId: `fill_${order.id}`,
      instrumentId: order.instrument.instrumentId,
      quantityUnits: order.filledUnits.toString(),
      quantityDecimals: order.instrument.qtyDecimals,
      priceMinorUnits: priceMinor.toString(),
      feeMinorUnits: '1',
      currency: 'USD',
      venue: this.venueId,
      liquidityRole: 'TAKER',
      providerTimestamp: this.clock.now(),
    };
    const status =
      order.status === 'filled' ? 'FILL' : order.status === 'canceled' ? 'CANCELLED' : order.status === 'rejected' ? 'REJECTED' : 'ACKNOWLEDGED';
    return {
      kind: 'FOUND',
      providerOrderId: order.id,
      status,
      requestedQuantityUnits: order.qtyUnits.toString(),
      filledQuantityUnits: order.filledUnits.toString(),
      fills: status === 'FILL' ? [fill] : [],
      evidenceRef: `alpaca:query:${externalOperationId}`,
    };
  }

  async cancel(externalOperationId: string): Promise<ProviderCancelResult> {
    const order = [...this.orders.values()].find((o) => o.clientOrderId === externalOperationId);
    if (!order) {
      return { outcome: 'CANCEL_REJECTED', evidenceRef: `alpaca:cancel_missing:${externalOperationId}` };
    }
    if (order.status === 'filled') {
      return { outcome: 'CANCEL_REJECTED', evidenceRef: `alpaca:cancel_filled:${externalOperationId}` };
    }
    order.status = 'canceled';
    return { outcome: 'CANCEL_ACKNOWLEDGED', evidenceRef: `alpaca:cancel:${externalOperationId}` };
  }

  async quote(instrumentId: string): Promise<VenueQuote | { readonly error: string }> {
    const q = this.quotes.get(instrumentId);
    if (!q) return { error: 'NO_QUOTE' };
    return {
      instrumentId,
      bidMinorUnits: q.bidMinor,
      askMinorUnits: q.askMinor,
      lastMinorUnits: q.lastMinor,
      observedAt: this.clock.now(),
    };
  }

  async balances(): Promise<readonly VenueBalance[] | { readonly error: string }> {
    const usd = this.balanceLedger.get('USD');
    if (usd === undefined) return { error: 'NO_CASH' };
    return Object.freeze([{ asset: 'USD', amount: unitsToDecimal(usd, 2) }]);
  }

  clientOrderIdFor(externalOperationId: string): string {
    return createHash('sha256').update(externalOperationId).digest('hex').slice(0, 32);
  }
}