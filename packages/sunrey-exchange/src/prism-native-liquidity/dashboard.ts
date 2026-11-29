import type { UtcInstant } from '../../../domain/src/time.ts';
import type { LiquidityQualityReport, MarketIntegrityAlert, NativeLiquidityDashboard, NativeLiquidityState } from './types.ts';

export function buildNativeLiquidityDashboard(input: {
  readonly at: UtcInstant;
  readonly rows: readonly { readonly state: NativeLiquidityState; readonly quality: LiquidityQualityReport }[];
  readonly providerCount: number;
  readonly integrityAlerts: readonly MarketIntegrityAlert[];
  readonly unresolvedReconciliationCount: number;
}): NativeLiquidityDashboard {
  return Object.freeze({
    at: input.at,
    markets: Object.freeze(
      input.rows.map((row) =>
        Object.freeze({
          marketId: row.state.marketId,
          state: row.state,
          quality: row.quality,
        }),
      ),
    ),
    providerCount: input.providerCount,
    integrityAlerts: Object.freeze([...input.integrityAlerts]),
    unresolvedReconciliationCount: input.unresolvedReconciliationCount,
  });
}