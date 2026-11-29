import type { UtcInstant } from '../../../domain/src/time.ts';
import { detectSurveillanceAlerts } from '../../../market-surveillance/src/detectors.ts';
import type { MarketSnapshot, ObservedOrder, ObservedTrade } from '../../../market-surveillance/src/types.ts';

export const NATIVE_LIQUIDITY_SURVEILLANCE_KINDS = [
  'WASH_TRADING_PATTERN',
  'SELF_TRADING',
  'SPOOFING_CANDIDATE',
  'LAYERING_CANDIDATE',
  'COORDINATED_TRADING',
  'ABNORMAL_CANCELLATION',
] as const;

export function observeNativeLiquidityMarket(input: {
  readonly marketId: string;
  readonly orders: readonly ObservedOrder[];
  readonly trades: readonly ObservedTrade[];
  readonly linkedAccounts?: Readonly<Record<string, string>>;
  readonly now: UtcInstant;
}) {
  const snapshot: MarketSnapshot = {
    marketId: input.marketId,
    orders: input.orders,
    trades: input.trades,
    family: 'DIGITAL_ASSET',
    ...(input.linkedAccounts !== undefined ? { linkedAccounts: input.linkedAccounts } : {}),
  };
  return detectSurveillanceAlerts(snapshot, input.now);
}

export function beneficialOwnershipLink(
  accountId: string,
  beneficialOwnerId: string,
  registry: Readonly<Record<string, string>>,
): Readonly<Record<string, string>> {
  return Object.freeze({ ...registry, [accountId]: beneficialOwnerId });
}