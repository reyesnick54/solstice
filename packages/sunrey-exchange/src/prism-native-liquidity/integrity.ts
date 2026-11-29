import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '../../../domain/src/time.ts';
import type { ExchangeMarketId } from '../ids.ts';
import type { MarketIntegrityAlert, NativeLiquidityState } from './types.ts';

function alert(
  kind: MarketIntegrityAlert['kind'],
  marketId: ExchangeMarketId,
  detail: string,
  at: UtcInstant,
): MarketIntegrityAlert {
  return Object.freeze({
    alertId: `mint_${randomUUID().replace(/-/g, '')}`,
    kind,
    marketId,
    detail,
    at,
  });
}

export function evaluateMarketIntegrity(input: {
  readonly state: NativeLiquidityState;
  readonly referencePrice: bigint | null;
  readonly maxSpreadUnits: bigint;
  readonly maxDeviationBps: bigint;
  readonly at: UtcInstant;
}): readonly MarketIntegrityAlert[] {
  const out: MarketIntegrityAlert[] = [];
  if (!input.state.marketDataFresh) {
    out.push(alert('STALE_MARKET_DATA', input.state.marketId, 'market data freshness exceeded threshold', input.at));
  }
  if (input.state.bidAskSpread !== null && input.state.bidAskSpread > input.maxSpreadUnits) {
    out.push(alert('ABNORMAL_SPREAD', input.state.marketId, 'spread exceeds surveillance band', input.at));
  }
  if (
    input.referencePrice !== null &&
    input.state.bestAsk !== null &&
    input.referencePrice > 0n
  ) {
    const deviation = ((input.state.bestAsk - input.referencePrice) * 10_000n) / input.referencePrice;
    const abs = deviation < 0n ? -deviation : deviation;
    if (abs > input.maxDeviationBps) {
      out.push(alert('PRICE_DEVIATION', input.state.marketId, 'executable price deviates from reference', input.at));
    }
  }
  if (input.state.volatilityEstimateBps > 3_000n) {
    out.push(alert('VOLATILITY_INTERRUPTION', input.state.marketId, 'volatility interruption threshold', input.at));
  }
  if (input.state.executableBidDepth === 0n || input.state.executableAskDepth === 0n) {
    out.push(alert('INSUFFICIENT_LIQUIDITY', input.state.marketId, 'one-sided or empty executable book', input.at));
  }
  return Object.freeze(out);
}

export function shouldSuspendMarket(alerts: readonly MarketIntegrityAlert[]): boolean {
  return alerts.some((a) => a.kind === 'VOLATILITY_INTERRUPTION' || a.kind === 'INSUFFICIENT_LIQUIDITY');
}