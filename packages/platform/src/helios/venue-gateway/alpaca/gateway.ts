import { asUtcInstant, type UtcInstant } from '@solstice/domain';
import type {
  ProviderCancelResult,
  ProviderFillEvent,
  ProviderSubmitRequest,
  ProviderSubmitResult,
} from '../../order-lifecycle/provider-port.ts';
import type { HeliosProviderOutcomeKind } from '../../order-lifecycle/taxonomy.ts';
import { decimalToUnits, unitsToDecimal } from '../decimal.ts';
import type { HeliosVenueOrderGateway, VenueBalance, VenueOrderSnapshot, VenueQuote } from '../types.ts';
import { alpacaClientOrderId, type AlpacaRestClient } from './client.ts';
import { alpacaInstrument, alpacaInstrumentBySymbol, QUOTE_MINOR_DECIMALS, type AlpacaInstrument } from './instruments.ts';

export type AlpacaOrder = {
  readonly id: string;
  readonly client_order_id: string;
  readonly status: string;
  readonly symbol: string;
  readonly qty: string | null;
  readonly filled_qty: string;
  readonly filled_avg_price: string | null;
  /** Simulator and some venues report cumulative commission on the order view. */
  readonly commission?: string;
  readonly side: string;
  readonly type: string;
  readonly limit_price: string | null;
  readonly created_at?: string;
  readonly updated_at?: string | null;
};

export type AlpacaAccount = {
  readonly status: string;
  readonly buying_power: string;
  readonly cash: string;
  readonly trading_blocked: boolean;
  readonly account_blocked: boolean;
};

export type AlpacaPosition = {
  readonly symbol: string;
  readonly qty: string;
  readonly market_value: string;
  readonly current_price: string;
};

export type AlpacaLatestQuote = {
  readonly ap: number;
  readonly bp: number;
  readonly t: string;
};

/** Matches `SimulatedAlpacaExchange` default taker fee for cash reconciliation. */
const ALPACA_SIM_TAKER_FEE_BPS = 40n;

function alpacaTakerFeeMinorUnits(notionalMinorUnits: bigint): bigint {
  const raw = notionalMinorUnits * ALPACA_SIM_TAKER_FEE_BPS;
  return raw / 10_000n + (raw % 10_000n === 0n ? 0n : 1n);
}

function fillNotionalMinorUnits(filledUnits: bigint, priceMinorUnits: bigint, lotDecimals: number): bigint {
  const lotScale = 10n ** BigInt(lotDecimals);
  return (filledUnits * priceMinorUnits) / lotScale;
}

function mapStatus(order: AlpacaOrder): HeliosProviderOutcomeKind {
  const requested = order.qty ? decimalToUnits(order.qty, 12, 'DOWN') : 0n;
  const executed = decimalToUnits(order.filled_qty ?? '0', 12, 'DOWN');
  switch (order.status) {
    case 'accepted':
    case 'pending_new':
    case 'new':
      return executed > 0n ? 'PARTIAL_FILL' : 'ACKNOWLEDGED';
    case 'partially_filled':
      return 'PARTIAL_FILL';
    case 'filled':
      return 'FILL';
    case 'canceled':
    case 'expired':
    case 'rejected':
      return order.status === 'rejected' ? 'REJECTED' : 'CANCELLED';
    case 'pending_cancel':
      return executed > 0n ? 'PARTIAL_FILL' : 'ACKNOWLEDGED';
    default:
      if (executed > 0n && requested > 0n && executed < requested) return 'PARTIAL_FILL';
      if (executed > 0n) return 'FILL';
      return 'UNKNOWN';
  }
}

function fillsFromOrder(order: AlpacaOrder, instrument: AlpacaInstrument, now: UtcInstant): ProviderFillEvent[] {
  const filled = decimalToUnits(order.filled_qty ?? '0', instrument.lotDecimals, 'DOWN');
  if (filled <= 0n || !order.filled_avg_price) return [];
  const priceMinor = decimalToUnits(order.filled_avg_price, QUOTE_MINOR_DECIMALS, 'HALF_UP');
  const notionalMinor = fillNotionalMinorUnits(filled, priceMinor, instrument.lotDecimals);
  const feeMinor =
    order.commission !== undefined && order.commission !== ''
      ? decimalToUnits(order.commission, QUOTE_MINOR_DECIMALS, 'UP')
      : alpacaTakerFeeMinorUnits(notionalMinor);
  const ts = order.updated_at ?? order.created_at;
  return [
    {
      providerFillId: `${order.id}:${order.filled_qty}`,
      instrumentId: instrument.instrumentId,
      quantityUnits: filled.toString(),
      quantityDecimals: instrument.lotDecimals,
      priceMinorUnits: priceMinor.toString(),
      feeMinorUnits: feeMinor.toString(),
      currency: instrument.quoteCurrency,
      venue: 'ALPACA',
      liquidityRole: null,
      providerTimestamp: ts ? asUtcInstant(ts) : now,
    },
  ];
}

/** Price minor units (cents) to the decimal string Alpaca accepts. */
export function alpacaPriceString(instrument: AlpacaInstrument, priceMinorUnits: bigint): string | null {
  return unitsToDecimal(priceMinorUnits, QUOTE_MINOR_DECIMALS);
}

/**
 * HELIOS order gateway for Alpaca. Orders carry a deterministic client_order_id so
 * an ambiguous submit can be looked up instead of re-sent.
 */
export class AlpacaVenueGateway implements HeliosVenueOrderGateway {
  readonly venueId: string;
  private readonly client: AlpacaRestClient;
  private readonly clockNow: () => UtcInstant;
  private readonly lastErrors = new Map<string, readonly string[]>();

  constructor(input: { readonly client: AlpacaRestClient; readonly now: () => UtcInstant; readonly venueId?: string }) {
    this.client = input.client;
    this.clockNow = input.now;
    this.venueId = input.venueId ?? 'alpaca';
  }

  lastErrorFor(externalOperationId: string): readonly string[] {
    return this.lastErrors.get(externalOperationId) ?? [];
  }

  async submit(request: ProviderSubmitRequest): Promise<ProviderSubmitResult> {
    const clientOrderId = alpacaClientOrderId(request.externalOperationId);
    const rejected = (reason: string): ProviderSubmitResult => {
      this.lastErrors.set(request.externalOperationId, [reason]);
      return { outcome: 'REJECTED', providerOrderId: `rejected:${clientOrderId}`, evidenceRef: `alpaca:order:${clientOrderId}` };
    };

    const instrument = alpacaInstrument(request.instrumentId);
    if (!instrument) return rejected(`HELIOS:instrument ${request.instrumentId} is not an Alpaca instrument`);
    const quantity = BigInt(request.quantityUnits);
    if (quantity < instrument.orderMinUnits) {
      return rejected(
        `HELIOS:quantity below Alpaca minimum ${unitsToDecimal(instrument.orderMinUnits, instrument.lotDecimals)}`,
      );
    }

    const body: Record<string, unknown> = {
      symbol: instrument.symbol,
      qty: unitsToDecimal(quantity, instrument.lotDecimals),
      side: request.side === 'BUY' ? 'buy' : 'sell',
      type: request.orderType === 'MARKET' ? 'market' : 'limit',
      time_in_force: request.timeInForce === 'GTC' ? 'gtc' : 'day',
      client_order_id: clientOrderId,
    };
    if (request.orderType === 'LIMIT') {
      if (request.limitPriceMinorUnits === null) return rejected('HELIOS:limit order without price');
      const price = alpacaPriceString(instrument, BigInt(request.limitPriceMinorUnits));
      if (price === null) return rejected('HELIOS:limit price invalid');
      body.limit_price = price;
    }

    const result = await this.client.tradingPost<AlpacaOrder>('/v2/orders', body);
    if (result.ok) {
      this.lastErrors.delete(request.externalOperationId);
      return { outcome: 'ACKNOWLEDGED', providerOrderId: result.result.id, evidenceRef: `alpaca:order:${clientOrderId}` };
    }

    this.lastErrors.set(request.externalOperationId, result.errors);
    if (result.errorClass === 'DUPLICATE_CLIENT_ORDER_ID') {
      const snap = await this.queryByOperation(request.externalOperationId);
      if (snap.kind === 'FOUND') {
        return { outcome: 'ACKNOWLEDGED', providerOrderId: snap.providerOrderId, evidenceRef: snap.evidenceRef };
      }
    }
    switch (result.errorClass) {
      case 'DEFINITE_REJECT':
      case 'NOT_FOUND':
        return { outcome: 'REJECTED', providerOrderId: `rejected:${clientOrderId}`, evidenceRef: `alpaca:order:${clientOrderId}` };
      case 'AUTH':
      case 'PERMISSION_DENIED':
      case 'NO_CREDENTIALS':
        return { outcome: 'UNAVAILABLE', message: result.errors.join('; ') };
      default:
        return { outcome: 'TIMEOUT', evidenceRef: `alpaca:order:${clientOrderId}` };
    }
  }

  async queryByOperation(externalOperationId: string): Promise<VenueOrderSnapshot> {
    const clientOrderId = alpacaClientOrderId(externalOperationId);
    const result = await this.client.tradingGet<AlpacaOrder>('/v2/orders:by_client_order_id', {
      client_order_id: clientOrderId,
    });
    if (!result.ok) {
      if (result.errorClass === 'NOT_FOUND') return { kind: 'ABSENT', evidenceRef: `alpaca:lookup:${clientOrderId}` };
      return { kind: 'UNREACHABLE', message: result.errors.join('; ') };
    }
    return this.snapshotFromOrder(result.result, clientOrderId);
  }

  async cancel(externalOperationId: string): Promise<ProviderCancelResult> {
    const clientOrderId = alpacaClientOrderId(externalOperationId);
    const lookup = await this.client.tradingGet<AlpacaOrder>('/v2/orders:by_client_order_id', {
      client_order_id: clientOrderId,
    });
    if (!lookup.ok) {
      if (lookup.errorClass === 'NOT_FOUND') {
        return { outcome: 'CANCEL_REJECTED', evidenceRef: `alpaca:cancel:${clientOrderId}` };
      }
      return { outcome: 'UNAVAILABLE', message: lookup.errors.join('; ') };
    }
    const order = lookup.result;
    if (order.status === 'filled' || order.status === 'canceled' || order.status === 'rejected') {
      return { outcome: 'CANCEL_REJECTED', evidenceRef: `alpaca:cancel:${clientOrderId}` };
    }
    const canceled = await this.client.tradingDelete<unknown>(`/v2/orders/${order.id}`);
    if (canceled.ok) return { outcome: 'CANCEL_ACKNOWLEDGED', evidenceRef: `alpaca:cancel:${clientOrderId}` };
    if (canceled.errorClass === 'DEFINITE_REJECT' || canceled.errorClass === 'NOT_FOUND') {
      return { outcome: 'CANCEL_REJECTED', evidenceRef: `alpaca:cancel:${clientOrderId}` };
    }
    return { outcome: 'UNAVAILABLE', message: canceled.errors.join('; ') };
  }

  async quote(instrumentId: string): Promise<VenueQuote | { readonly error: string }> {
    const instrument = alpacaInstrument(instrumentId);
    if (!instrument) return { error: `unknown instrument ${instrumentId}` };
    if (instrument.assetClass === 'crypto') {
      const result = await this.client.dataGet<{ readonly quotes?: Record<string, AlpacaLatestQuote> }>(
        '/v1beta1/crypto/quotes/latest',
        { symbols: instrument.symbol },
      );
      if (!result.ok) return { error: result.errors.join('; ') };
      const entry = result.result.quotes?.[instrument.symbol];
      if (!entry) return { error: 'crypto quote missing' };
      const askMinor = decimalToUnits(String(entry.ap), QUOTE_MINOR_DECIMALS, 'HALF_UP');
      const bidMinor = decimalToUnits(String(entry.bp), QUOTE_MINOR_DECIMALS, 'HALF_UP');
      const lastMinor = (askMinor + bidMinor) / 2n + ((askMinor + bidMinor) % 2n);
      return {
        instrumentId,
        askMinorUnits: askMinor,
        bidMinorUnits: bidMinor,
        lastMinorUnits: lastMinor,
        observedAt: entry.t ? asUtcInstant(entry.t) : this.clockNow(),
      };
    }
    const result = await this.client.dataGet<{ readonly quote?: AlpacaLatestQuote }>(
      `/v2/stocks/${instrument.symbol}/quotes/latest`,
    );
    if (!result.ok) return { error: result.errors.join('; ') };
    const entry = result.result.quote;
    if (!entry) return { error: 'equity quote missing' };
    const askMinor = decimalToUnits(String(entry.ap), QUOTE_MINOR_DECIMALS, 'HALF_UP');
    const bidMinor = decimalToUnits(String(entry.bp), QUOTE_MINOR_DECIMALS, 'HALF_UP');
    const lastMinor = (askMinor + bidMinor) / 2n + ((askMinor + bidMinor) % 2n);
    return {
      instrumentId,
      askMinorUnits: askMinor,
      bidMinorUnits: bidMinor,
      lastMinorUnits: lastMinor,
      observedAt: entry.t ? asUtcInstant(entry.t) : this.clockNow(),
    };
  }

  async balances(): Promise<readonly VenueBalance[] | { readonly error: string }> {
    const account = await this.client.tradingGet<AlpacaAccount>('/v2/account');
    if (!account.ok) return { error: `${account.errorClass}: ${account.errors.join('; ')}` };
    const balances: VenueBalance[] = [{ asset: 'USD', amount: account.result.cash }];
    const positions = await this.client.tradingGet<readonly AlpacaPosition[]>('/v2/positions');
    if (positions.ok) {
      for (const position of positions.result) {
        const instrument = alpacaInstrumentBySymbol(position.symbol);
        const asset = instrument?.assetClass === 'crypto' ? position.symbol.replace('/', '_') : position.symbol;
        balances.push({ asset, amount: position.qty });
      }
    }
    return balances;
  }

  async account(): Promise<AlpacaAccount | { readonly error: string }> {
    const result = await this.client.tradingGet<AlpacaAccount>('/v2/account');
    return result.ok ? result.result : { error: result.errors.join('; ') };
  }

  async probeTradePermission(): Promise<'ENABLED' | 'DISABLED' | 'UNKNOWN'> {
    const account = await this.account();
    if ('error' in account) return 'UNKNOWN';
    if (account.trading_blocked || account.account_blocked || account.status !== 'ACTIVE') return 'DISABLED';
    return 'ENABLED';
  }

  private snapshotFromOrder(order: AlpacaOrder, clientOrderId: string): VenueOrderSnapshot {
    const instrument = alpacaInstrumentBySymbol(order.symbol);
    const lot = instrument?.lotDecimals ?? 8;
    const requested = order.qty ? decimalToUnits(order.qty, lot, 'DOWN') : 0n;
    const fills = instrument ? fillsFromOrder(order, instrument, this.clockNow()) : [];
    return {
      kind: 'FOUND',
      providerOrderId: order.id,
      status: mapStatus(order),
      requestedQuantityUnits: requested.toString(),
      filledQuantityUnits: decimalToUnits(order.filled_qty ?? '0', lot, 'DOWN').toString(),
      fills,
      evidenceRef: `alpaca:lookup:${clientOrderId}:${order.id}`,
    };
  }
}