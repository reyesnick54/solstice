import type { UtcInstant } from '../../../domain/src/time.ts';
import { detectSurveillanceAlerts } from '../detectors.ts';
import type { MarketSnapshot, ObservedOrder, ObservedTrade, SurveillanceAlert } from '../types.ts';
import { isSkyReySpotMarketId } from './markets.ts';
import {
  detectSettlementWindowTradingCandidates,
  stableSkyReySurveillanceAlertId,
} from './settlement-window.ts';
import type { SkyReyChainProtocolEvent, SkyReyTradeObservation } from './settlement-window.ts';

export type { SkyReyChainProtocolEvent, SkyReyTradeObservation } from './settlement-window.ts';

export type SkyReyMarketObservationInput = {
  readonly marketId: string;
  readonly orders: readonly ObservedOrder[];
  readonly trades: readonly SkyReyTradeObservation[];
  readonly linkedAccounts?: Readonly<Record<string, string>>;
  readonly chainEvents: readonly SkyReyChainProtocolEvent[];
  readonly currentBlockHeight: bigint;
};

function withStableId(alert: SurveillanceAlert): SurveillanceAlert {
  return Object.freeze({
    ...alert,
    alertId: stableSkyReySurveillanceAlertId(alert.kind, alert.marketId, alert.subjectRefs, alert.evidenceRefs),
  });
}

/**
 * Deterministic SkyRey spot surveillance: standard native-market detectors plus settlement-window logic.
 */
export function observeSkyReySpotMarket(
  input: SkyReyMarketObservationInput,
  now: UtcInstant,
): readonly SurveillanceAlert[] {
  if (!isSkyReySpotMarketId(input.marketId)) {
    throw new TypeError(`market ${input.marketId} is not an approved SkyRey spot market`);
  }

  const snapshot: MarketSnapshot = {
    marketId: input.marketId,
    orders: input.orders,
    trades: input.trades satisfies readonly ObservedTrade[],
    family: 'DIGITAL_ASSET',
    ...(input.linkedAccounts !== undefined ? { linkedAccounts: input.linkedAccounts } : {}),
  };

  const standard = detectSurveillanceAlerts(snapshot, now).map(withStableId);
  const settlement = detectSettlementWindowTradingCandidates({
    marketId: input.marketId,
    orders: input.orders,
    trades: input.trades,
    chainEvents: input.chainEvents,
    currentBlockHeight: input.currentBlockHeight,
    now,
  });

  const merged = [...standard, ...settlement];
  merged.sort((left, right) =>
    left.kind === right.kind
      ? left.alertId.localeCompare(right.alertId)
      : left.kind.localeCompare(right.kind),
  );
  return Object.freeze(merged);
}