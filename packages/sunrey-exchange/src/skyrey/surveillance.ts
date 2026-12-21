import type { UtcInstant } from '../../../domain/src/time.ts';
import { observeFamilyMarket, type FamilySurveillanceSnapshot } from '../family-surveillance.ts';
import { observeNativeLiquidityMarket } from '../prism-native-liquidity/surveillance.ts';
import type { ObservedOrder, ObservedTrade } from '../../../market-surveillance/src/types.ts';
import { observeSkyReySpotMarket, type SkyReyMarketObservationInput } from '../../../market-surveillance/src/skyrey/observe.ts';
import type { SkyReyChainProtocolEvent, SkyReyTradeObservation } from '../../../market-surveillance/src/skyrey/settlement-window.ts';
import { SKYREY_SPOT_MARKET_IDS } from './markets.ts';

export type SkyReyExchangeSurveillanceInput = {
  readonly marketId: string;
  readonly orders: readonly ObservedOrder[];
  readonly trades: readonly SkyReyTradeObservation[];
  readonly linkedAccounts?: Readonly<Record<string, string>>;
  readonly chainEvents: readonly SkyReyChainProtocolEvent[];
  readonly currentBlockHeight: bigint;
  readonly now: UtcInstant;
  readonly familySnapshot?: FamilySurveillanceSnapshot;
};

/**
 * SkyRey spot surveillance: reuses `detectSurveillanceAlerts` (via native liquidity and family helpers)
 * and the settlement-window detector. Candidate alerts only — no automatic enforcement.
 */
export function observeSkyReyExchangeMarket(input: SkyReyExchangeSurveillanceInput) {
  const coreInput: SkyReyMarketObservationInput = {
    marketId: input.marketId,
    orders: input.orders,
    trades: input.trades,
    chainEvents: input.chainEvents,
    currentBlockHeight: input.currentBlockHeight,
    ...(input.linkedAccounts !== undefined ? { linkedAccounts: input.linkedAccounts } : {}),
  };
  const core = observeSkyReySpotMarket(coreInput, input.now);

  const familyExtras =
    input.familySnapshot !== undefined ? observeFamilyMarket(input.familySnapshot, input.now) : [];

  return Object.freeze([...core, ...familyExtras]);
}

/** Run standard native-liquidity detectors on each approved SkyRey spot market (smoke / ops wiring). */
export function observeAllSkyReyNativeLiquidityMarkets(input: {
  readonly orders: readonly ObservedOrder[];
  readonly trades: readonly ObservedTrade[];
  readonly linkedAccounts?: Readonly<Record<string, string>>;
  readonly now: UtcInstant;
}) {
  return SKYREY_SPOT_MARKET_IDS.map((marketId) =>
    observeNativeLiquidityMarket({
      marketId,
      orders: input.orders,
      trades: input.trades,
      ...(input.linkedAccounts !== undefined ? { linkedAccounts: input.linkedAccounts } : {}),
      now: input.now,
    }),
  );
}

export { observeSkyReySpotMarket, observeNativeLiquidityMarket, observeFamilyMarket };