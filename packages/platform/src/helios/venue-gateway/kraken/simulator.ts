import type { Clock } from '@solstice/config';
import { decimalToUnits, unitsToDecimal } from '../decimal.ts';
import { KRAKEN_INSTRUMENTS, type KrakenInstrument } from './instruments.ts';
import { decodeKrakenForm, signKrakenRequest } from './signing.ts';
import {
  KrakenTransportError,
  type KrakenHttpRequest,
  type KrakenHttpResponse,
  type KrakenTransport,
} from './transport.ts';

/**
 * In-memory Kraken Spot exchange speaking the documented REST wire format.
 *
 * It verifies API-Sign and nonces exactly as Kraken does, enforces key
 * permissions, minimum sizes and balances, and can inject timeouts and service
 * errors. It is a test double: fees, fill prices and some error strings are
 * simulator assumptions, listed in the venue-gateway README.
 */

export type SimPermission = 'query_funds' | 'withdraw' | 'create_orders' | 'cancel_orders' | 'query_orders';

export type SimFault =
  | 'TIMEOUT_BEFORE_PROCESSING'
  | 'TIMEOUT_AFTER_PROCESSING'
  | 'SERVICE_UNAVAILABLE'
  | 'RATE_LIMIT';

type SimOrder = {
  readonly txid: string;
  readonly clOrdId: string | null;
  readonly instrument: KrakenInstrument;
  readonly side: 'buy' | 'sell';
  readonly orderType: 'market' | 'limit';
  readonly limitPrice10: bigint | null;
  readonly vol10: bigint;
  vol10Exec: bigint;
  status: 'open' | 'closed' | 'canceled';
  readonly trades: string[];
  readonly opentm: number;
  closetm: number | null;
  cost10: bigint;
  fee10: bigint;
};

type SimTrade = {
  readonly tradeId: string;
  readonly ordertxid: string;
  readonly pair: string;
  readonly time: number;
  readonly side: 'buy' | 'sell';
  readonly price10: bigint;
  readonly vol10: bigint;
  readonly cost10: bigint;
  readonly fee10: bigint;
  readonly maker: boolean;
};

const S = 10; // internal decimal scale
const SCALE = 10n ** BigInt(S);

function d10(value: string): bigint {
  return decimalToUnits(value, S, 'EXACT');
}
function out(value10: bigint, decimals: number): string {
  // Round half-up from the internal scale to the wire precision.
  const step = 10n ** BigInt(S - decimals);
  const q = value10 / step + ((value10 % step) * 2n >= step ? 1n : 0n);
  return unitsToDecimal(q, decimals);
}
function decimalsOf(value: string): number {
  const dot = value.indexOf('.');
  return dot === -1 ? 0 : value.length - dot - 1;
}

export class SimulatedKrakenExchange implements KrakenTransport {
  readonly takerFeeBps: bigint;
  readonly makerFeeBps: bigint;
  private readonly clock: Clock;
  private readonly keys = new Map<string, { secretBase64: string; permissions: Set<SimPermission>; lastNonce: bigint }>();
  private readonly balances10 = new Map<string, bigint>();
  private readonly quotes = new Map<string, { bid10: bigint; ask10: bigint; last10: bigint }>();
  private readonly orders = new Map<string, SimOrder>();
  private readonly tradesById = new Map<string, SimTrade>();
  private readonly faults: { endpoint: string; fault: SimFault }[] = [];
  private readonly pairMeta = new Map<string, { lot_decimals: number; pair_decimals: number; ordermin: string; status: string }>();
  private seq = 0;
  /** Count of orders the exchange actually accepted (excludes validate-only). */
  acceptedOrders = 0;
  /** Count of requests that reached the exchange, by endpoint. */
  readonly requests = new Map<string, number>();

  constructor(input: { readonly clock: Clock; readonly takerFeeBps?: bigint; readonly makerFeeBps?: bigint }) {
    this.clock = input.clock;
    this.takerFeeBps = input.takerFeeBps ?? 40n;
    this.makerFeeBps = input.makerFeeBps ?? 25n;
    for (const instrument of Object.values(KRAKEN_INSTRUMENTS)) {
      this.pairMeta.set(instrument.resultKey, {
        lot_decimals: instrument.lotDecimals,
        pair_decimals: instrument.priceDecimals,
        ordermin: unitsToDecimal(instrument.orderMinUnits, instrument.lotDecimals),
        status: 'online',
      });
    }
  }

  // ---- test controls ----

  addKey(apiKey: string, secretBase64: string, permissions: readonly SimPermission[]): void {
    this.keys.set(apiKey, { secretBase64, permissions: new Set(permissions), lastNonce: 0n });
  }

  setBalance(asset: string, amount: string): void {
    this.balances10.set(asset, d10(amount));
  }

  balance(asset: string): string {
    return out(this.balances10.get(asset) ?? 0n, 10);
  }

  /** Sets the book for a pair and fills any resting limit orders it crosses. */
  setQuote(instrumentId: KrakenInstrument['instrumentId'], bid: string, ask: string): void {
    const instrument = KRAKEN_INSTRUMENTS[instrumentId];
    const prev = this.quotes.get(instrument.resultKey);
    this.quotes.set(instrument.resultKey, { bid10: d10(bid), ask10: d10(ask), last10: prev?.last10 ?? d10(ask) });
    for (const order of this.orders.values()) {
      if (order.status !== 'open' || order.instrument !== instrument || order.limitPrice10 === null) continue;
      const q = this.quotes.get(instrument.resultKey)!;
      const crosses = order.side === 'buy' ? q.ask10 <= order.limitPrice10 : q.bid10 >= order.limitPrice10;
      if (crosses) this.execute(order, order.limitPrice10, order.vol10 - order.vol10Exec, true);
    }
  }

  overridePairMeta(resultKey: string, meta: Partial<{ lot_decimals: number; pair_decimals: number; ordermin: string; status: string }>): void {
    const current = this.pairMeta.get(resultKey);
    if (current) this.pairMeta.set(resultKey, { ...current, ...meta });
  }

  injectFault(endpoint: string, fault: SimFault): void {
    this.faults.push({ endpoint, fault });
  }

  openOrderCount(): number {
    return [...this.orders.values()].filter((o) => o.status === 'open').length;
  }

  // ---- transport ----

  async send(request: KrakenHttpRequest): Promise<KrakenHttpResponse> {
    const endpoint = request.path.split('/').pop() ?? '';
    this.requests.set(endpoint, (this.requests.get(endpoint) ?? 0) + 1);
    const faultIndex = this.faults.findIndex((f) => f.endpoint === endpoint);
    const fault = faultIndex === -1 ? null : this.faults.splice(faultIndex, 1)[0]!.fault;

    if (fault === 'TIMEOUT_BEFORE_PROCESSING') throw new KrakenTransportError('TIMEOUT', `${endpoint}: simulated timeout`);
    if (fault === 'SERVICE_UNAVAILABLE') return this.reply({ error: ['EService:Unavailable'] }, 200);
    if (fault === 'RATE_LIMIT') return this.reply({ error: ['EAPI:Rate limit exceeded'] }, 200);

    const response = request.path.startsWith('/0/public/') ? this.handlePublic(endpoint, request) : this.handlePrivate(endpoint, request);
    if (fault === 'TIMEOUT_AFTER_PROCESSING') throw new KrakenTransportError('TIMEOUT', `${endpoint}: simulated timeout after processing`);
    return response;
  }

  private reply(payload: { error: string[]; result?: unknown }, status = 200): KrakenHttpResponse {
    return { status, body: JSON.stringify(payload) };
  }

  private handlePublic(endpoint: string, request: KrakenHttpRequest): KrakenHttpResponse {
    const nowSec = Math.floor(Date.parse(this.clock.now()) / 1000);
    if (endpoint === 'Time') return this.reply({ error: [], result: { unixtime: nowSec, rfc1123: new Date(nowSec * 1000).toUTCString() } });
    const pairs = (request.query.pair ?? '').split(',').filter(Boolean);
    const selected = Object.values(KRAKEN_INSTRUMENTS).filter(
      (i) => pairs.length === 0 || pairs.includes(i.pair) || pairs.includes(i.resultKey),
    );
    if (endpoint === 'AssetPairs') {
      const result: Record<string, unknown> = {};
      for (const i of selected) {
        result[i.resultKey] = { altname: i.pair, base: i.baseAsset, quote: i.quoteAsset, ...this.pairMeta.get(i.resultKey) };
      }
      return this.reply({ error: [], result });
    }
    if (endpoint === 'Ticker') {
      const result: Record<string, unknown> = {};
      for (const i of selected) {
        const q = this.quotes.get(i.resultKey);
        if (!q) continue;
        result[i.resultKey] = {
          a: [out(q.ask10, i.priceDecimals), '1', '1.000'],
          b: [out(q.bid10, i.priceDecimals), '1', '1.000'],
          c: [out(q.last10, i.priceDecimals), '0.1'],
        };
      }
      if (Object.keys(result).length === 0) return this.reply({ error: ['EQuery:Unknown asset pair'] });
      return this.reply({ error: [], result });
    }
    return this.reply({ error: ['EGeneral:Unknown method'] });
  }

  private handlePrivate(endpoint: string, request: KrakenHttpRequest): KrakenHttpResponse {
    const key = this.keys.get(request.headers['API-Key'] ?? '');
    if (!key) return this.reply({ error: ['EAPI:Invalid key'] });
    const params = decodeKrakenForm(request.body);
    const nonce = params.nonce ?? '';
    const expected = signKrakenRequest({ uriPath: request.path, nonce, postData: request.body, secretBase64: key.secretBase64 });
    if (expected !== request.headers['API-Sign']) return this.reply({ error: ['EAPI:Invalid signature'] });
    if (!/^\d+$/.test(nonce) || BigInt(nonce) <= key.lastNonce) return this.reply({ error: ['EAPI:Invalid nonce'] });
    key.lastNonce = BigInt(nonce);

    const need = (...perms: SimPermission[]): boolean => perms.every((p) => key.permissions.has(p));
    const denied = this.reply({ error: ['EGeneral:Permission denied'] });

    switch (endpoint) {
      case 'Balance': {
        if (!need('query_funds')) return denied;
        const result: Record<string, string> = {};
        for (const [asset, v] of this.balances10) result[asset] = out(v, asset.startsWith('Z') ? 4 : 10);
        return this.reply({ error: [], result });
      }
      case 'WithdrawInfo': {
        if (!need('query_funds', 'withdraw')) return denied;
        return this.reply({ error: ['EFunding:Unknown withdraw key'] });
      }
      case 'AddOrder':
        if (!need('create_orders')) return denied;
        return this.addOrder(params);
      case 'OpenOrders':
      case 'ClosedOrders': {
        if (!need('query_orders')) return denied;
        const wantOpen = endpoint === 'OpenOrders';
        const entries: Record<string, unknown> = {};
        for (const o of this.orders.values()) {
          if ((o.status === 'open') !== wantOpen) continue;
          if (params.cl_ord_id && o.clOrdId !== params.cl_ord_id) continue;
          entries[o.txid] = this.orderView(o, params.trades === 'true');
        }
        return this.reply({ error: [], result: wantOpen ? { open: entries } : { closed: entries, count: Object.keys(entries).length } });
      }
      case 'QueryTrades': {
        if (!need('query_orders')) return denied;
        const result: Record<string, unknown> = {};
        for (const id of (params.txid ?? '').split(',').filter(Boolean)) {
          const t = this.tradesById.get(id);
          if (!t) return this.reply({ error: ['EQuery:Unknown trade'] });
          const i = Object.values(KRAKEN_INSTRUMENTS).find((x) => x.resultKey === t.pair)!;
          result[id] = {
            ordertxid: t.ordertxid,
            pair: t.pair,
            time: t.time,
            type: t.side,
            ordertype: 'limit',
            price: out(t.price10, i.priceDecimals),
            cost: out(t.cost10, 5),
            fee: out(t.fee10, 5),
            vol: out(t.vol10, i.lotDecimals),
            maker: t.maker,
          };
        }
        return this.reply({ error: [], result });
      }
      case 'CancelOrder': {
        if (!need('cancel_orders') && !need('create_orders')) return denied;
        const order = [...this.orders.values()].find(
          (o) => o.status === 'open' && ((params.cl_ord_id && o.clOrdId === params.cl_ord_id) || (params.txid && o.txid === params.txid)),
        );
        if (!order) return this.reply({ error: ['EOrder:Unknown order'] });
        order.status = 'canceled';
        order.closetm = Date.parse(this.clock.now()) / 1000;
        return this.reply({ error: [], result: { count: 1 } });
      }
      default:
        return this.reply({ error: ['EGeneral:Unknown method'] });
    }
  }

  private addOrder(params: Record<string, string>): KrakenHttpResponse {
    const instrument = Object.values(KRAKEN_INSTRUMENTS).find((i) => i.pair === params.pair || i.resultKey === params.pair);
    if (!instrument) return this.reply({ error: ['EQuery:Unknown asset pair'] });
    const meta = this.pairMeta.get(instrument.resultKey)!;
    if (meta.status !== 'online') return this.reply({ error: ['EService:Market in cancel_only mode'] });
    const side = params.type === 'buy' || params.type === 'sell' ? params.type : null;
    const orderType = params.ordertype === 'market' || params.ordertype === 'limit' ? params.ordertype : null;
    const volume = params.volume ?? '';
    if (!side || !orderType || !/^\d+(\.\d+)?$/.test(volume)) return this.reply({ error: ['EGeneral:Invalid arguments'] });
    if (decimalsOf(volume) > meta.lot_decimals) return this.reply({ error: ['EGeneral:Invalid arguments:volume'] });
    const vol10 = d10(volume);
    if (vol10 < d10(meta.ordermin)) return this.reply({ error: ['EOrder:Order minimum not met'] });

    let limit10: bigint | null = null;
    if (orderType === 'limit') {
      const price = params.price ?? '';
      if (!/^\d+(\.\d+)?$/.test(price)) return this.reply({ error: ['EGeneral:Invalid arguments:price'] });
      if (decimalsOf(price) > meta.pair_decimals) return this.reply({ error: ['EGeneral:Invalid arguments:price'] });
      limit10 = d10(price);
    }
    const clOrdId = params.cl_ord_id ?? null;
    if (clOrdId && [...this.orders.values()].some((o) => o.status === 'open' && o.clOrdId === clOrdId)) {
      // Simulator assumption: Kraken documents cl_ord_id as unique among open orders.
      return this.reply({ error: ['EGeneral:Invalid arguments:cl_ord_id already in use'] });
    }
    const q = this.quotes.get(instrument.resultKey);
    if (!q) return this.reply({ error: ['EService:Unavailable'] });

    // Funds check at the price the order could execute at.
    const refPrice10 = side === 'buy' ? (limit10 !== null && limit10 < q.ask10 ? limit10 : q.ask10) : null;
    if (side === 'buy') {
      const cost10 = (vol10 * refPrice10!) / SCALE;
      const fee10 = this.fee(cost10, this.takerFeeBps);
      if ((this.balances10.get(instrument.quoteAsset) ?? 0n) < cost10 + fee10) return this.reply({ error: ['EOrder:Insufficient funds'] });
    } else if ((this.balances10.get(instrument.baseAsset) ?? 0n) < vol10) {
      return this.reply({ error: ['EOrder:Insufficient funds'] });
    }

    const descr = { order: `${side} ${volume} ${instrument.pair} @ ${orderType}${limit10 !== null ? ` ${params.price}` : ''}` };
    if (params.validate === 'true') return this.reply({ error: [], result: { descr } });

    this.seq += 1;
    this.acceptedOrders += 1;
    const txid = `OSIM${String(this.seq).padStart(2, '0')}-HELIO-${String(this.seq).padStart(6, '0')}`;
    const order: SimOrder = {
      txid,
      clOrdId,
      instrument,
      side,
      orderType,
      limitPrice10: limit10,
      vol10,
      vol10Exec: 0n,
      status: 'open',
      trades: [],
      opentm: Date.parse(this.clock.now()) / 1000,
      closetm: null,
      cost10: 0n,
      fee10: 0n,
    };
    this.orders.set(txid, order);

    const marketable =
      orderType === 'market' || (side === 'buy' ? q.ask10 <= limit10! : q.bid10 >= limit10!);
    if (marketable) this.execute(order, side === 'buy' ? q.ask10 : q.bid10, vol10, false);
    return this.reply({ error: [], result: { descr, txid: [txid] } });
  }

  private fee(cost10: bigint, bps: bigint): bigint {
    const raw = cost10 * bps;
    return raw / 10_000n + (raw % 10_000n === 0n ? 0n : 1n);
  }

  private execute(order: SimOrder, price10: bigint, vol10: bigint, maker: boolean): void {
    const cost10 = (vol10 * price10) / SCALE;
    const fee10 = this.fee(cost10, maker ? this.makerFeeBps : this.takerFeeBps);
    const base = order.instrument.baseAsset;
    const quote = order.instrument.quoteAsset;
    // Round to wire precision so balances agree with what QueryTrades reports.
    const costWire = d10(out(cost10, 5));
    const feeWire = d10(out(fee10, 5));
    if (order.side === 'buy') {
      this.balances10.set(quote, (this.balances10.get(quote) ?? 0n) - costWire - feeWire);
      this.balances10.set(base, (this.balances10.get(base) ?? 0n) + vol10);
    } else {
      this.balances10.set(base, (this.balances10.get(base) ?? 0n) - vol10);
      this.balances10.set(quote, (this.balances10.get(quote) ?? 0n) + costWire - feeWire);
    }
    this.seq += 1;
    const tradeId = `TSIM${String(this.seq).padStart(2, '0')}-HELIO-${String(this.seq).padStart(6, '0')}`;
    const time = Date.parse(this.clock.now()) / 1000;
    this.tradesById.set(tradeId, {
      tradeId,
      ordertxid: order.txid,
      pair: order.instrument.resultKey,
      time,
      side: order.side,
      price10,
      vol10,
      cost10: costWire,
      fee10: feeWire,
      maker,
    });
    order.trades.push(tradeId);
    order.vol10Exec += vol10;
    order.cost10 += costWire;
    order.fee10 += feeWire;
    const q = this.quotes.get(order.instrument.resultKey);
    if (q) q.last10 = price10;
    if (order.vol10Exec >= order.vol10) {
      order.status = 'closed';
      order.closetm = time;
    }
  }

  private orderView(o: SimOrder, withTrades: boolean): Record<string, unknown> {
    const i = o.instrument;
    return {
      status: o.status,
      cl_ord_id: o.clOrdId ?? undefined,
      opentm: o.opentm,
      closetm: o.closetm ?? undefined,
      vol: out(o.vol10, i.lotDecimals),
      vol_exec: out(o.vol10Exec, i.lotDecimals),
      cost: out(o.cost10, 5),
      fee: out(o.fee10, 5),
      price: o.vol10Exec > 0n ? out((o.cost10 * SCALE) / o.vol10Exec, i.priceDecimals) : '0',
      descr: { pair: i.pair, type: o.side, ordertype: o.orderType, price: o.limitPrice10 === null ? '0' : out(o.limitPrice10, i.priceDecimals) },
      ...(withTrades && o.trades.length > 0 ? { trades: [...o.trades] } : {}),
    };
  }
}
