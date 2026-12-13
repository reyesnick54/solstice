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
import type { KrakenCallResult, KrakenRestClient } from './client.ts';
import { krakenInstrument, krakenInstrumentByPair, QUOTE_MINOR_DECIMALS, type KrakenInstrument } from './instruments.ts';
import { krakenClientOrderId } from './signing.ts';

type KrakenOrderEntry = {
  readonly status: string;
  readonly vol: string;
  readonly vol_exec: string;
  readonly cl_ord_id?: string;
  readonly trades?: readonly string[];
  readonly descr?: { readonly pair?: string };
};

type KrakenTradeEntry = {
  readonly ordertxid: string;
  readonly pair: string;
  readonly time: number | string;
  readonly price: string;
  readonly fee: string;
  readonly vol: string;
  readonly maker?: boolean;
};

type KrakenTickerEntry = {
  readonly a: readonly string[];
  readonly b: readonly string[];
  readonly c: readonly string[];
};

export type KrakenAssetPairInfo = {
  readonly altname: string;
  readonly lot_decimals: number;
  readonly pair_decimals: number;
  readonly ordermin: string;
  readonly status?: string;
};

export type KrakenPermissionProbe = 'DISABLED' | 'ENABLED' | 'UNKNOWN';

function toInstant(epochSeconds: number | string): UtcInstant {
  const ms = decimalToUnits(String(epochSeconds), 3, 'DOWN');
  return asUtcInstant(new Date(Number(ms)).toISOString());
}

/** Price minor units (cents) to the decimal string Kraken accepts for this pair. */
export function krakenPriceString(instrument: KrakenInstrument, priceMinorUnits: bigint): string | null {
  const diff = QUOTE_MINOR_DECIMALS - instrument.priceDecimals;
  if (diff > 0) {
    const step = 10n ** BigInt(diff);
    if (priceMinorUnits % step !== 0n) return null; // not on the pair's price grid
    return unitsToDecimal(priceMinorUnits / step, instrument.priceDecimals);
  }
  return unitsToDecimal(priceMinorUnits * 10n ** BigInt(-diff), instrument.priceDecimals);
}

function mapStatus(entry: KrakenOrderEntry): HeliosProviderOutcomeKind {
  const executed = decimalToUnits(entry.vol_exec, 8, 'DOWN');
  switch (entry.status) {
    case 'pending':
      return 'PENDING';
    case 'open':
      return executed > 0n ? 'PARTIAL_FILL' : 'ACKNOWLEDGED';
    case 'closed':
      return 'FILL';
    case 'canceled':
    case 'expired':
      return 'CANCELLED';
    default:
      return 'UNKNOWN';
  }
}

/**
 * HELIOS order gateway for Kraken Spot. Speaks Kraken's REST wire format through
 * an injected transport. Every order carries a deterministic cl_ord_id so an
 * ambiguous submit can always be looked up instead of re-sent.
 */
export class KrakenVenueGateway implements HeliosVenueOrderGateway {
  readonly venueId = 'kraken_spot';
  private readonly client: KrakenRestClient;
  private readonly clockNow: () => UtcInstant;
  private readonly lastErrors = new Map<string, readonly string[]>();

  constructor(input: { readonly client: KrakenRestClient; readonly now: () => UtcInstant }) {
    this.client = input.client;
    this.clockNow = input.now;
  }

  /** The venue's error strings from the latest submit for an operation, for the audit log. */
  lastErrorFor(externalOperationId: string): readonly string[] {
    return this.lastErrors.get(externalOperationId) ?? [];
  }

  async submit(request: ProviderSubmitRequest): Promise<ProviderSubmitResult> {
    const clOrdId = krakenClientOrderId(request.externalOperationId);
    const rejected = (reason: string): ProviderSubmitResult => {
      this.lastErrors.set(request.externalOperationId, [reason]);
      return { outcome: 'REJECTED', providerOrderId: `rejected:${clOrdId}`, evidenceRef: `kraken:addorder:${clOrdId}` };
    };

    const instrument = krakenInstrument(request.instrumentId);
    if (!instrument) return rejected(`HELIOS:instrument ${request.instrumentId} is not a Kraken instrument`);
    const quantity = BigInt(request.quantityUnits);
    if (quantity < instrument.orderMinUnits) {
      return rejected(`HELIOS:quantity below Kraken minimum ${unitsToDecimal(instrument.orderMinUnits, instrument.lotDecimals)}`);
    }
    if (request.timeInForce === 'DAY') return rejected('HELIOS:Kraken has no DAY time in force');

    const params: Record<string, string> = {
      pair: instrument.pair,
      type: request.side === 'BUY' ? 'buy' : 'sell',
      ordertype: request.orderType === 'MARKET' ? 'market' : 'limit',
      volume: unitsToDecimal(quantity, instrument.lotDecimals),
      cl_ord_id: clOrdId,
    };
    if (request.orderType === 'LIMIT') {
      if (request.limitPriceMinorUnits === null) return rejected('HELIOS:limit order without price');
      const price = krakenPriceString(instrument, BigInt(request.limitPriceMinorUnits));
      if (price === null) return rejected('HELIOS:limit price is not on the pair price grid');
      params.price = price;
      params.timeinforce = request.timeInForce;
    }

    const result = await this.client.privatePost<{ txid?: readonly string[] }>('AddOrder', params);
    if (result.ok) {
      const txid = result.result.txid?.[0];
      if (!txid) {
        this.lastErrors.set(request.externalOperationId, ['AddOrder returned no txid']);
        return { outcome: 'TIMEOUT', evidenceRef: `kraken:addorder:${clOrdId}` };
      }
      this.lastErrors.delete(request.externalOperationId);
      return { outcome: 'ACKNOWLEDGED', providerOrderId: txid, evidenceRef: `kraken:addorder:${clOrdId}` };
    }

    this.lastErrors.set(request.externalOperationId, result.errors);
    switch (result.errorClass) {
      case 'DEFINITE_REJECT':
        return { outcome: 'REJECTED', providerOrderId: `rejected:${clOrdId}`, evidenceRef: `kraken:addorder:${clOrdId}` };
      case 'PERMISSION_DENIED':
      case 'AUTH':
      case 'NONCE':
      case 'RATE_LIMIT':
      case 'NO_CREDENTIALS':
        // Refused before processing: the order definitely does not exist.
        return { outcome: 'UNAVAILABLE', message: result.errors.join('; ') };
      default:
        // Timeout, network failure, service error: it may or may not exist.
        return { outcome: 'TIMEOUT', evidenceRef: `kraken:addorder:${clOrdId}` };
    }
  }

  async queryByOperation(externalOperationId: string): Promise<VenueOrderSnapshot> {
    const clOrdId = krakenClientOrderId(externalOperationId);
    const open = await this.client.privatePost<{ open?: Record<string, KrakenOrderEntry> }>('OpenOrders', {
      trades: 'true',
      cl_ord_id: clOrdId,
    });
    if (!open.ok) return { kind: 'UNREACHABLE', message: `OpenOrders: ${open.errors.join('; ')}` };
    let found = this.pick(open.result.open, clOrdId);
    if (!found) {
      const closed = await this.client.privatePost<{ closed?: Record<string, KrakenOrderEntry> }>('ClosedOrders', {
        trades: 'true',
        cl_ord_id: clOrdId,
      });
      if (!closed.ok) return { kind: 'UNREACHABLE', message: `ClosedOrders: ${closed.errors.join('; ')}` };
      found = this.pick(closed.result.closed, clOrdId);
    }
    if (!found) return { kind: 'ABSENT', evidenceRef: `kraken:lookup:${clOrdId}` };

    const [txid, entry] = found;
    const executed = decimalToUnits(entry.vol_exec, 8, 'DOWN');
    let fills: ProviderFillEvent[] = [];
    if (executed > 0n) {
      const tradeIds = entry.trades ?? [];
      if (tradeIds.length === 0) return { kind: 'UNREACHABLE', message: `order ${txid} executed but lists no trades` };
      const trades = await this.client.privatePost<Record<string, KrakenTradeEntry>>('QueryTrades', {
        txid: tradeIds.join(','),
      });
      if (!trades.ok) return { kind: 'UNREACHABLE', message: `QueryTrades: ${trades.errors.join('; ')}` };
      const mapped = this.mapTrades(trades, txid);
      if (mapped === null) return { kind: 'UNREACHABLE', message: `trades for ${txid} could not be parsed` };
      fills = mapped;
    }

    const instrument = entry.descr?.pair ? krakenInstrumentByPair(entry.descr.pair) : null;
    const lot = instrument?.lotDecimals ?? 8;
    return {
      kind: 'FOUND',
      providerOrderId: txid,
      status: mapStatus(entry),
      requestedQuantityUnits: decimalToUnits(entry.vol, lot, 'DOWN').toString(),
      filledQuantityUnits: decimalToUnits(entry.vol_exec, lot, 'DOWN').toString(),
      fills,
      evidenceRef: `kraken:lookup:${clOrdId}:${txid}`,
    };
  }

  async cancel(externalOperationId: string): Promise<ProviderCancelResult> {
    const clOrdId = krakenClientOrderId(externalOperationId);
    const result = await this.client.privatePost<{ count?: number; pending?: boolean }>('CancelOrder', { cl_ord_id: clOrdId });
    if (result.ok) {
      if ((result.result.count ?? 0) > 0) return { outcome: 'CANCEL_ACKNOWLEDGED', evidenceRef: `kraken:cancel:${clOrdId}` };
      if (result.result.pending) return { outcome: 'PENDING', evidenceRef: `kraken:cancel:${clOrdId}` };
      return { outcome: 'CANCEL_REJECTED', evidenceRef: `kraken:cancel:${clOrdId}` };
    }
    if (result.errorClass === 'NOT_FOUND' || result.errorClass === 'DEFINITE_REJECT') {
      return { outcome: 'CANCEL_REJECTED', evidenceRef: `kraken:cancel:${clOrdId}` };
    }
    return { outcome: 'UNAVAILABLE', message: result.errors.join('; ') };
  }

  async quote(instrumentId: string): Promise<VenueQuote | { readonly error: string }> {
    const instrument = krakenInstrument(instrumentId);
    if (!instrument) return { error: `unknown instrument ${instrumentId}` };
    const result = await this.client.publicGet<Record<string, KrakenTickerEntry>>('Ticker', { pair: instrument.pair });
    if (!result.ok) return { error: result.errors.join('; ') };
    const entry = result.result[instrument.resultKey] ?? Object.values(result.result)[0];
    const ask = entry?.a[0];
    const bid = entry?.b[0];
    const last = entry?.c[0];
    if (!ask || !bid || !last) return { error: 'ticker is missing bid, ask or last' };
    return {
      instrumentId,
      askMinorUnits: decimalToUnits(ask, QUOTE_MINOR_DECIMALS, 'HALF_UP'),
      bidMinorUnits: decimalToUnits(bid, QUOTE_MINOR_DECIMALS, 'HALF_UP'),
      lastMinorUnits: decimalToUnits(last, QUOTE_MINOR_DECIMALS, 'HALF_UP'),
      observedAt: this.clockNow(),
    };
  }

  async balances(): Promise<readonly VenueBalance[] | { readonly error: string }> {
    const result = await this.client.privatePost<Record<string, string>>('Balance');
    if (!result.ok) return { error: `${result.errorClass}: ${result.errors.join('; ')}` };
    return Object.entries(result.result).map(([asset, amount]) => ({ asset, amount: String(amount) }));
  }

  // ---- readiness probes (no money moves) ----

  async serverTime(): Promise<{ readonly unixtime: number } | { readonly error: string }> {
    const result = await this.client.publicGet<{ unixtime: number }>('Time');
    return result.ok ? { unixtime: result.result.unixtime } : { error: result.errors.join('; ') };
  }

  async assetPairs(pairs: readonly string[]): Promise<Record<string, KrakenAssetPairInfo> | { readonly error: string }> {
    const result = await this.client.publicGet<Record<string, KrakenAssetPairInfo>>('AssetPairs', { pair: pairs.join(',') });
    return result.ok ? result.result : { error: result.errors.join('; ') };
  }

  /**
   * Asks for withdrawal fee info on a withdrawal key that does not exist.
   * Moves no money. "Permission denied" proves the key cannot withdraw;
   * any other answer means it can, and readiness fails.
   */
  async probeWithdrawPermission(): Promise<KrakenPermissionProbe> {
    const result = await this.client.privatePost('WithdrawInfo', {
      asset: 'XBT',
      key: 'helios-readiness-probe-absent',
      amount: '0.0001',
    });
    if (result.ok) return 'ENABLED';
    if (result.errorClass === 'PERMISSION_DENIED') return 'DISABLED';
    if (result.errorClass === 'DEFINITE_REJECT') return 'ENABLED';
    return 'UNKNOWN';
  }

  /** Validates (does not place) a minimum-size order: proves the key can trade. */
  async probeTradePermission(instrument: KrakenInstrument, priceMinorUnits: bigint): Promise<KrakenPermissionProbe> {
    // Half the market price, whole dollars: far from marketable even if validate were ignored.
    const half = priceMinorUnits / 2n;
    const price = krakenPriceString(instrument, half - (half % 100n)) ?? '1';
    const result = await this.client.privatePost('AddOrder', {
      pair: instrument.pair,
      type: 'buy',
      ordertype: 'limit',
      price,
      volume: unitsToDecimal(instrument.orderMinUnits, instrument.lotDecimals),
      validate: 'true',
    });
    if (result.ok) return 'ENABLED';
    if (result.errorClass === 'PERMISSION_DENIED') return 'DISABLED';
    return 'UNKNOWN';
  }

  private pick(
    entries: Record<string, KrakenOrderEntry> | undefined,
    clOrdId: string,
  ): readonly [string, KrakenOrderEntry] | null {
    if (!entries) return null;
    for (const [txid, entry] of Object.entries(entries)) {
      // Never accept an entry without our client id: a venue that ignored the
      // filter would otherwise hand back someone else's order.
      if (entry.cl_ord_id === clOrdId) return [txid, entry];
    }
    return null;
  }

  private mapTrades(result: KrakenCallResult<Record<string, KrakenTradeEntry>>, txid: string): ProviderFillEvent[] | null {
    if (!result.ok) return null;
    const fills: ProviderFillEvent[] = [];
    try {
      for (const [tradeId, trade] of Object.entries(result.result)) {
        if (trade.ordertxid !== txid) continue;
        const instrument = krakenInstrumentByPair(trade.pair);
        if (!instrument) return null;
        fills.push({
          providerFillId: tradeId,
          instrumentId: instrument.instrumentId,
          quantityUnits: decimalToUnits(trade.vol, instrument.lotDecimals, 'DOWN').toString(),
          quantityDecimals: instrument.lotDecimals,
          priceMinorUnits: decimalToUnits(trade.price, QUOTE_MINOR_DECIMALS, 'HALF_UP').toString(),
          // Fees round up to the cent so P&L is never flattered.
          feeMinorUnits: decimalToUnits(trade.fee, QUOTE_MINOR_DECIMALS, 'UP').toString(),
          currency: instrument.quoteCurrency,
          venue: 'KRAKEN',
          liquidityRole: trade.maker === undefined ? null : trade.maker ? 'MAKER' : 'TAKER',
          providerTimestamp: toInstant(trade.time),
        });
      }
    } catch {
      return null;
    }
    return fills.sort((a, b) => a.providerFillId.localeCompare(b.providerFillId));
  }
}
