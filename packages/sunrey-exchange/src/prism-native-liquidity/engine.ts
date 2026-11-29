import type { UtcInstant } from '../../../domain/src/time.ts';
import { LIVE_EXCHANGE_ENABLED } from '../../../config/src/flags.ts';
import type { ExchangeMarketId } from '../ids.ts';
import type { MarketOperationsEngine } from '../ops/engine.ts';
import type { DigitalOrder, ImmutableTrade } from '../types.ts';
import { buildNativeLiquidityDashboard } from './dashboard.ts';
import { assertApprovedNativeMarket } from './markets.ts';
import { measureLiquidityQuality } from './quality.ts';
import { LiquidityProviderRegistry } from './registry.ts';
import { buildNativeLiquidityState } from './state.ts';
import { evaluateMarketIntegrity } from './integrity.ts';
import { NativeLiquidityStore } from './store.ts';
import { PRISM_NATIVE_LIQUIDITY_CAPABILITY, PRISM_NATIVE_LIQUIDITY_POLICY_VERSION } from './taxonomy.ts';
import type { NativeLiquidityDashboard, NativeLiquidityState } from './types.ts';

export const PRODUCTION_MARKET_MAKING_ENABLED = false as const;

export class PrismNativeLiquidityEngine {
  readonly registry = new LiquidityProviderRegistry();
  readonly store = new NativeLiquidityStore();
  readonly capability = PRISM_NATIVE_LIQUIDITY_CAPABILITY;
  readonly policyVersion = PRISM_NATIVE_LIQUIDITY_POLICY_VERSION;
  readonly makerAccountIds = new Set<string>();
  private lastSnapshotAt: UtcInstant | null = null;

  registerMakerAccount(accountId: string): void {
    this.makerAccountIds.add(accountId);
  }

  marketState(input: {
    readonly ops: MarketOperationsEngine;
    readonly marketId: ExchangeMarketId;
    readonly at: UtcInstant;
    readonly volatilityEstimateBps?: bigint;
  }): NativeLiquidityState {
    assertApprovedNativeMarket(input.marketId);
    const orders = [...input.ops.orders.values()].filter((o) => o.marketId === input.marketId);
    const reserved = [...this.store.reservations.values()]
      .filter((r) => r.marketId === input.marketId)
      .reduce((sum, r) => sum + r.quantity, 0n);
    const state = buildNativeLiquidityState({
      marketId: input.marketId,
      orders,
      trades: input.ops.trades,
      marketMakerAccountIds: this.makerAccountIds,
      reservedLiquidity: reserved,
      at: input.at,
      priorSnapshotAt: this.lastSnapshotAt,
      volatilityEstimateBps: input.volatilityEstimateBps ?? 100n,
    });
    this.lastSnapshotAt = input.at;
    return state;
  }

  dashboard(input: {
    readonly ops: MarketOperationsEngine;
    readonly marketIds: readonly ExchangeMarketId[];
    readonly at: UtcInstant;
  }): NativeLiquidityDashboard {
    const rows = input.marketIds.map((marketId) => {
      const state = this.marketState({ ops: input.ops, marketId, at: input.at });
      const orders = [...input.ops.orders.values()];
      const providerOrderCounts: Record<string, number> = {};
      for (const provider of this.registry.providers.values()) {
        providerOrderCounts[provider.providerId] = orders.filter((o) => o.beneficialParticipantId === provider.providerId).length;
      }
      const quality = measureLiquidityQuality({
        marketId,
        orders,
        trades: input.ops.trades,
        state,
        providerOrderCounts,
        at: input.at,
      });
      return { state, quality };
    });
    const alerts = rows.flatMap((row) =>
      evaluateMarketIntegrity({
        state: row.state,
        referencePrice: row.state.bestBid,
        maxSpreadUnits: 5_000_000n,
        maxDeviationBps: 2_500n,
        at: input.at,
      }),
    );
    return buildNativeLiquidityDashboard({
      at: input.at,
      rows,
      providerCount: this.registry.providers.size,
      integrityAlerts: alerts,
      unresolvedReconciliationCount: 0,
    });
  }

  persist(): ReturnType<NativeLiquidityStore['snapshot']> {
    return this.store.snapshot(this.registry);
  }

  restore(snapshot: ReturnType<NativeLiquidityStore['snapshot']>): void {
    this.store.restore(snapshot, this.registry);
  }

  assertSimulationPosture(): void {
    if (LIVE_EXCHANGE_ENABLED) {
      throw new Error('LIVE_EXCHANGE_ENABLED must remain false');
    }
    if (PRODUCTION_MARKET_MAKING_ENABLED) {
      throw new Error('production market making remains disabled');
    }
  }
}

export function ordersForMarket(ops: MarketOperationsEngine, marketId: ExchangeMarketId): readonly DigitalOrder[] {
  return [...ops.orders.values()].filter((o) => o.marketId === marketId);
}

export function tradesForMarket(ops: MarketOperationsEngine, marketId: ExchangeMarketId): readonly ImmutableTrade[] {
  return ops.trades.filter((t) => t.marketId === marketId);
}