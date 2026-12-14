import type { Clock } from '@solstice/config';
import { decimalToUnits, unitsToDecimal } from '../decimal.ts';
import { ALPACA_DEFAULT_TAKER_FEE_BPS } from './fees.ts';
import { ALPACA_INSTRUMENTS, type AlpacaInstrument } from './instruments.ts';
import {
  AlpacaTransportError,
  type AlpacaHttpRequest,
  type AlpacaHttpResponse,
  type AlpacaTransport,
} from './transport.ts';

export type SimFault =
  | 'TIMEOUT_BEFORE_PROCESSING'
  | 'TIMEOUT_AFTER_PROCESSING'
  | 'SERVICE_UNAVAILABLE'
  | 'RATE_LIMIT';

type SimOrder = {
  readonly id: string;
  readonly clientOrderId: string;
  readonly instrument: AlpacaInstrument;
  readonly side: 'buy' | 'sell';
  readonly orderType: 'market' | 'limit';
  readonly limitPrice10: bigint | null;
  readonly qty10: bigint;
  qtyExec10: bigint;
  feeCharged10: bigint;
  status: string;
  readonly createdAt: string;
  filledAvgPrice10: bigint;
};

const S = 10;
const SCALE = 10n ** BigInt(S);

function d10(value: string): bigint {
  return decimalToUnits(value, S, 'EXACT');
}

function out(value10: bigint, decimals: number): string {
  const step = 10n ** BigInt(S - decimals);
  const q = value10 / step + ((value10 % step) * 2n >= step ? 1n : 0n);
  return unitsToDecimal(q, decimals);
}

function decimalsOf(value: string): number {
  const dot = value.indexOf('.');
  return dot === -1 ? 0 : value.length - dot - 1;
}

/**
 * In-memory Alpaca exchange speaking the documented REST wire format (simulator only).
 */
export class SimulatedAlpacaExchange implements AlpacaTransport {
  readonly takerFeeBps: bigint;
  private readonly clock: Clock;
  private readonly keys = new Map<string, { canTrade: boolean }>();
  private cashUsd10: bigint;
  private readonly positions10 = new Map<string, bigint>();
  private readonly quotes = new Map<string, { bid10: bigint; ask10: bigint }>();
  private readonly orders = new Map<string, SimOrder>();
  private readonly byClientId = new Map<string, SimOrder>();
  private readonly faults: { endpoint: string; fault: SimFault }[] = [];
  private readonly partialFillOnNextExecute = new Set<string>();
  private seq = 0;
  acceptedOrders = 0;
  readonly requests = new Map<string, number>();

  constructor(input: { readonly clock: Clock; readonly takerFeeBps?: bigint; readonly startingCashUsd?: string }) {
    this.clock = input.clock;
    this.takerFeeBps = input.takerFeeBps ?? ALPACA_DEFAULT_TAKER_FEE_BPS;
    this.cashUsd10 = d10(input.startingCashUsd ?? '500');
  }

  addKey(apiKeyId: string, options: { readonly canTrade?: boolean } = {}): void {
    this.keys.set(apiKeyId, { canTrade: options.canTrade ?? true });
  }

  setCash(amount: string): void {
    this.cashUsd10 = d10(amount);
  }

  cash(): string {
    return out(this.cashUsd10, 4);
  }

  setQuote(instrumentId: AlpacaInstrument['instrumentId'], bid: string, ask: string): void {
    const instrument = ALPACA_INSTRUMENTS[instrumentId];
    this.quotes.set(instrument.symbol, { bid10: d10(bid), ask10: d10(ask) });
    for (const order of this.orders.values()) {
      if (!['new', 'accepted', 'partially_filled'].includes(order.status) || order.limitPrice10 === null) continue;
      if (order.instrument.symbol !== instrument.symbol) continue;
      const q = this.quotes.get(instrument.symbol)!;
      const crosses = order.side === 'buy' ? q.ask10 <= order.limitPrice10 : q.bid10 >= order.limitPrice10;
      if (crosses) this.execute(order, order.limitPrice10, order.qty10 - order.qtyExec10);
    }
  }

  injectFault(endpoint: string, fault: SimFault): void {
    this.faults.push({ endpoint, fault });
  }

  markPartialFillNext(clientOrderId: string): void {
    this.partialFillOnNextExecute.add(clientOrderId);
  }

  openOrderCount(): number {
    return [...this.orders.values()].filter((o) => ['new', 'accepted', 'partially_filled'].includes(o.status)).length;
  }

  async send(request: AlpacaHttpRequest): Promise<AlpacaHttpResponse> {
    const endpoint = request.path.includes(':by_client_order_id')
      ? 'orders:by_client_order_id'
      : request.path.split('/').pop() ?? '';
    this.requests.set(endpoint, (this.requests.get(endpoint) ?? 0) + 1);
    const faultIndex = this.faults.findIndex((f) => f.endpoint === endpoint);
    const fault = faultIndex === -1 ? null : this.faults.splice(faultIndex, 1)[0]!.fault;

    if (fault === 'TIMEOUT_BEFORE_PROCESSING') throw new AlpacaTransportError('TIMEOUT', `${endpoint}: simulated timeout`);
    if (fault === 'SERVICE_UNAVAILABLE') return this.json({ message: 'internal error' }, 500);
    if (fault === 'RATE_LIMIT') return this.json({ message: 'rate limit exceeded' }, 429);

    const response =
      request.host === 'data' ? this.handleData(request) : this.handleTrading(endpoint, request);
    if (fault === 'TIMEOUT_AFTER_PROCESSING') throw new AlpacaTransportError('TIMEOUT', `${endpoint}: simulated timeout after processing`);
    return response;
  }

  private json(body: unknown, status = 200): AlpacaHttpResponse {
    return { status, body: status === 204 ? '' : JSON.stringify(body) };
  }

  private authKey(request: AlpacaHttpRequest): string | null {
    const key = request.headers['APCA-API-KEY-ID'] ?? '';
    return this.keys.has(key) ? key : null;
  }

  private handleData(request: AlpacaHttpRequest): AlpacaHttpResponse {
    if (!this.authKey(request)) return this.json({ message: 'unauthorized' }, 401);
    if (request.path === '/v1beta1/crypto/quotes/latest') {
      const symbols = (request.query.symbols ?? '').split(',').filter(Boolean);
      const quotes: Record<string, unknown> = {};
      for (const symbol of symbols) {
        const q = this.quotes.get(symbol);
        if (!q) continue;
        quotes[symbol] = {
          ap: Number(out(q.ask10, 2)),
          bp: Number(out(q.bid10, 2)),
          t: this.clock.now(),
        };
      }
      return this.json({ quotes });
    }
    const parts = request.path.split('/');
    if (parts.length >= 5 && parts[2] === 'stocks' && parts[4] === 'quotes') {
      const symbol = parts[3]!;
      const q = this.quotes.get(symbol);
      if (!q) return this.json({ message: 'not found' }, 404);
      return this.json({
        symbol,
        quote: { ap: Number(out(q.ask10, 2)), bp: Number(out(q.bid10, 2)), t: this.clock.now() },
      });
    }
    return this.json({ message: 'unknown data path' }, 404);
  }

  private handleTrading(endpoint: string, request: AlpacaHttpRequest): AlpacaHttpResponse {
    const key = this.authKey(request);
    if (!key) return this.json({ message: 'unauthorized' }, 401);
    const meta = this.keys.get(key)!;

    if (endpoint === 'account') {
      return this.json({
        status: meta.canTrade ? 'ACTIVE' : 'ACCOUNT_CLOSED',
        buying_power: out(this.cashUsd10, 2),
        cash: out(this.cashUsd10, 4),
        trading_blocked: !meta.canTrade,
        account_blocked: !meta.canTrade,
      });
    }
    if (endpoint === 'positions') {
      const result = [...this.positions10.entries()]
        .filter(([, qty]) => qty > 0n)
        .map(([symbol, qty10]) => ({
          symbol,
          qty: out(qty10, 8),
          market_value: '0',
          current_price: '0',
        }));
      return this.json(result);
    }
    if (endpoint === 'orders' && request.method === 'POST') {
      if (!meta.canTrade) return this.json({ message: 'trading blocked' }, 403);
      return this.createOrder(JSON.parse(request.body) as Record<string, unknown>);
    }
    if (endpoint === 'orders:by_client_order_id' && request.method === 'GET') {
      const clientOrderId = request.query.client_order_id ?? '';
      const order = this.byClientId.get(clientOrderId);
      if (!order) return this.json({ message: 'order not found' }, 404);
      return this.json(this.orderView(order));
    }
    if (endpoint !== 'orders' && request.method === 'DELETE' && request.path.startsWith('/v2/orders/')) {
      const id = request.path.slice('/v2/orders/'.length);
      const order = this.orders.get(id);
      if (!order) return this.json({ message: 'order not found' }, 404);
      if (order.status === 'filled') return this.json({ message: 'order is not cancelable' }, 422);
      order.status = 'canceled';
      return this.json({}, 204);
    }
    return this.json({ message: 'unknown trading path' }, 404);
  }

  private createOrder(body: Record<string, unknown>): AlpacaHttpResponse {
    const symbol = String(body.symbol ?? '');
    const instrument = Object.values(ALPACA_INSTRUMENTS).find((i) => i.symbol === symbol);
    if (!instrument) return this.json({ message: 'asset not found' }, 422);
    const side = body.side === 'buy' || body.side === 'sell' ? body.side : null;
    const type = body.type === 'market' || body.type === 'limit' ? body.type : null;
    const qtyStr = String(body.qty ?? '');
    if (!side || !type || !/^\d+(\.\d+)?$/.test(qtyStr)) return this.json({ message: 'invalid order' }, 422);
    if (decimalsOf(qtyStr) > instrument.lotDecimals) return this.json({ message: 'invalid qty precision' }, 422);
    const qty10 = d10(qtyStr);
    if (qty10 < d10(unitsToDecimal(instrument.orderMinUnits, instrument.lotDecimals))) {
      return this.json({ message: 'order size too small' }, 422);
    }
    const clientOrderId = String(body.client_order_id ?? '');
    if (clientOrderId && this.byClientId.has(clientOrderId)) {
      return this.json({ message: 'duplicate client_order_id' }, 422);
    }
    const q = this.quotes.get(instrument.symbol);
    if (!q) return this.json({ message: 'market data unavailable' }, 503);

    let limit10: bigint | null = null;
    if (type === 'limit') {
      const price = String(body.limit_price ?? '');
      if (!/^\d+(\.\d+)?$/.test(price)) return this.json({ message: 'invalid limit_price' }, 422);
      limit10 = d10(price);
    }

    const refPrice10 = side === 'buy' ? (limit10 !== null && limit10 < q.ask10 ? limit10 : q.ask10) : q.bid10;
    const cost10 = (qty10 * refPrice10) / SCALE;
    const fee10 = this.fee(cost10, this.takerFeeBps);
    if (side === 'buy' && this.cashUsd10 < cost10 + fee10) {
      return this.json({ message: 'insufficient buying power' }, 403);
    }
    const held = this.positions10.get(instrument.symbol) ?? 0n;
    if (side === 'sell' && held < qty10) return this.json({ message: 'insufficient position' }, 403);

    this.seq += 1;
    this.acceptedOrders += 1;
    const id = `alpaca-sim-${String(this.seq).padStart(8, '0')}`;
    const order: SimOrder = {
      id,
      clientOrderId,
      instrument,
      side,
      orderType: type,
      limitPrice10: limit10,
      qty10,
      qtyExec10: 0n,
      feeCharged10: 0n,
      status: 'accepted',
      createdAt: this.clock.now(),
      filledAvgPrice10: 0n,
    };
    this.orders.set(id, order);
    if (clientOrderId) this.byClientId.set(clientOrderId, order);

    const marketable = type === 'market' || (side === 'buy' ? q.ask10 <= limit10! : q.bid10 >= limit10!);
    if (marketable) this.execute(order, side === 'buy' ? q.ask10 : q.bid10, qty10);
    return this.json(this.orderView(order));
  }

  private fee(cost10: bigint, bps: bigint): bigint {
    const raw = cost10 * bps;
    return raw / 10_000n + (raw % 10_000n === 0n ? 0n : 1n);
  }

  private execute(order: SimOrder, price10: bigint, qty10: bigint): void {
    let fillQty10 = qty10;
    if (this.partialFillOnNextExecute.delete(order.clientOrderId)) {
      fillQty10 = qty10 / 2n;
      if (fillQty10 === 0n) fillQty10 = qty10;
    }
    const cost10 = (fillQty10 * price10) / SCALE;
    const fee10 = this.fee(cost10, this.takerFeeBps);
    order.feeCharged10 += fee10;
    if (order.side === 'buy') {
      this.cashUsd10 -= cost10 + fee10;
      this.positions10.set(order.instrument.symbol, (this.positions10.get(order.instrument.symbol) ?? 0n) + fillQty10);
    } else {
      this.positions10.set(order.instrument.symbol, (this.positions10.get(order.instrument.symbol) ?? 0n) - fillQty10);
      this.cashUsd10 += cost10 - fee10;
    }
    order.qtyExec10 += fillQty10;
    order.filledAvgPrice10 = price10;
    if (order.qtyExec10 >= order.qty10) {
      order.status = 'filled';
    } else {
      order.status = 'partially_filled';
    }
  }

  private orderView(order: SimOrder): Record<string, unknown> {
    return {
      id: order.id,
      client_order_id: order.clientOrderId,
      status: order.status,
      symbol: order.instrument.symbol,
      qty: out(order.qty10, order.instrument.lotDecimals),
      filled_qty: out(order.qtyExec10, order.instrument.lotDecimals),
      filled_avg_price: order.qtyExec10 > 0n ? out(order.filledAvgPrice10, 2) : null,
      commission: order.feeCharged10 > 0n ? out(order.feeCharged10, 4) : '0',
      side: order.side,
      type: order.orderType,
      limit_price: order.limitPrice10 === null ? null : out(order.limitPrice10, 2),
      created_at: order.createdAt,
      updated_at: this.clock.now(),
    };
  }
}