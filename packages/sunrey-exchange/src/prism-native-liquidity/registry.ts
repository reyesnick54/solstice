import type { UtcInstant } from '../../../domain/src/time.ts';
import type { ExchangeMarketId } from '../ids.ts';
import { assertApprovedNativeMarket } from './markets.ts';
import type { LiquidityProviderRecord, MarketMakerMandate } from './types.ts';

export class LiquidityProviderRegistry {
  readonly providers = new Map<string, LiquidityProviderRecord>();
  readonly mandates = new Map<string, MarketMakerMandate>();
  readonly mandatesByProvider = new Map<string, string[]>();

  registerProvider(record: LiquidityProviderRecord): LiquidityProviderRecord {
    for (const marketId of record.authorizedMarkets) {
      assertApprovedNativeMarket(marketId);
    }
    if (record.operationalStatus !== 'QUALIFIED' && record.operationalStatus !== 'PENDING') {
      throw new TypeError('provider must start PENDING or QUALIFIED');
    }
    this.providers.set(record.providerId, Object.freeze({ ...record }));
    return record;
  }

  qualifyProvider(providerId: string, at: UtcInstant): LiquidityProviderRecord {
    const current = this.requireProvider(providerId);
    const next: LiquidityProviderRecord = Object.freeze({
      ...current,
      operationalStatus: 'QUALIFIED',
      fundingStatus: current.fundingStatus === 'PENDING' ? 'VERIFIED' : current.fundingStatus,
    });
    this.providers.set(providerId, next);
    return next;
  }

  requireProvider(providerId: string): LiquidityProviderRecord {
    const row = this.providers.get(providerId);
    if (!row) {
      throw new TypeError(`unknown liquidity provider ${providerId}`);
    }
    return row;
  }

  registerMandate(mandate: MarketMakerMandate): MarketMakerMandate {
    const provider = this.requireProvider(mandate.providerId);
    if (provider.operationalStatus !== 'QUALIFIED') {
      throw new TypeError('mandate requires qualified provider');
    }
    for (const marketId of mandate.eligibleMarkets) {
      assertApprovedNativeMarket(marketId);
      if (!provider.authorizedMarkets.includes(marketId)) {
        throw new TypeError(`provider not authorized for market ${marketId}`);
      }
    }
    const frozen = Object.freeze({ ...mandate });
    this.mandates.set(mandate.mandateId, frozen);
    const list = this.mandatesByProvider.get(mandate.providerId) ?? [];
    this.mandatesByProvider.set(mandate.providerId, [...list, mandate.mandateId]);
    return frozen;
  }

  activeMandateFor(providerId: string, marketId: ExchangeMarketId, at: UtcInstant): MarketMakerMandate | null {
    const ids = this.mandatesByProvider.get(providerId) ?? [];
    for (const mandateId of ids) {
      const mandate = this.mandates.get(mandateId);
      if (!mandate) {
        continue;
      }
      if (!mandate.eligibleMarkets.includes(marketId)) {
        continue;
      }
      if (at < mandate.effectiveFrom || at >= mandate.expiresAt) {
        continue;
      }
      return mandate;
    }
    return null;
  }

  qualifiedProvidersForMarket(marketId: ExchangeMarketId): readonly LiquidityProviderRecord[] {
    assertApprovedNativeMarket(marketId);
    return [...this.providers.values()].filter(
      (p) => p.operationalStatus === 'QUALIFIED' && p.authorizedMarkets.includes(marketId),
    );
  }
}