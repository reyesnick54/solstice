import type { MerchantEconomicOffer, MerchantRegistryEntry } from './types.ts';

export type MerchantRegistryStore = {
  readonly getMerchant: (merchantId: string) => MerchantRegistryEntry | null;
  readonly listActiveMerchants: () => readonly MerchantRegistryEntry[];
  readonly registerMerchant: (entry: MerchantRegistryEntry) => void;
  readonly getOffer: (offerId: string) => MerchantEconomicOffer | null;
  readonly registerOffer: (offer: MerchantEconomicOffer) => void;
  readonly listOffersForMerchant: (merchantId: string) => readonly MerchantEconomicOffer[];
};

export class InMemoryMerchantRegistryStore implements MerchantRegistryStore {
  private readonly merchants = new Map<string, MerchantRegistryEntry>();
  private readonly offers = new Map<string, MerchantEconomicOffer>();

  getMerchant(merchantId: string): MerchantRegistryEntry | null {
    return this.merchants.get(merchantId) ?? null;
  }

  listActiveMerchants(): readonly MerchantRegistryEntry[] {
    return Object.freeze(
      [...this.merchants.values()].filter((row) => row.operationalStatus === 'ACTIVE'),
    );
  }

  registerMerchant(entry: MerchantRegistryEntry): void {
    this.merchants.set(entry.merchantId, entry);
  }

  getOffer(offerId: string): MerchantEconomicOffer | null {
    return this.offers.get(offerId) ?? null;
  }

  registerOffer(offer: MerchantEconomicOffer): void {
    this.offers.set(offer.offerId, offer);
  }

  listOffersForMerchant(merchantId: string): readonly MerchantEconomicOffer[] {
    return Object.freeze([...this.offers.values()].filter((row) => row.merchantId === merchantId));
  }
}

export function merchantAcceptsCurrency(merchant: MerchantRegistryEntry, currency: string): boolean {
  return merchant.acceptedSettlementCurrencies.includes(currency);
}

export function resolveVerifiedPayoutDestination(
  merchant: MerchantRegistryEntry,
  destinationId: string,
): MerchantRegistryEntry['verifiedPayoutDestinations'][number] | null {
  return merchant.verifiedPayoutDestinations.find((row) => row.destinationId === destinationId) ?? null;
}