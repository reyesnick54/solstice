import { PRISM_ARCHITECTURE_SCHEMA, type PrismSettlementBoundary } from './types.ts';
import {
  findPrismSettlementInstrument,
  prismSettlementInstrumentKey,
  prismSettlementInstrumentUsable,
  prismSimulationSettlementRegistry,
  type PrismExternalSettlementRecord,
} from './settlement-registry.ts';

export function prismSettlementBoundary(): PrismSettlementBoundary {
  return Object.freeze({
    schema: PRISM_ARCHITECTURE_SCHEMA,
    nativeStablecoinIssuance: false,
    nativeCryptoTrading: false,
    providerAuthoritative: true,
    altersNativeSupply: false,
  });
}

export type PrismProviderSettlementInput = {
  readonly issuerIdentity: string;
  readonly externalNetwork: string;
  readonly contractIdentifier: string | null;
  readonly providerIdentity: string;
  readonly transactionType: 'STABLECOIN_INBOUND_PROVIDER' | 'STABLECOIN_OUTBOUND_PROVIDER' | 'PAYMENT_CONFIRMATION';
  readonly confirmationId: string;
};

export type PrismProviderSettlementDecision =
  | { readonly ok: true; readonly instrument: PrismExternalSettlementRecord; readonly mintsNative: false }
  | { readonly ok: false; readonly code: 'PROVIDER_DISABLED' | 'SETTLEMENT_OUTSIDE_PRISM_BOUNDARY' | 'REGISTRY_MISS' };

export function evaluatePrismProviderSettlement(input: PrismProviderSettlementInput): PrismProviderSettlementDecision {
  const boundary = prismSettlementBoundary();
  if (boundary.nativeStablecoinIssuance || boundary.nativeCryptoTrading) {
    return { ok: false, code: 'SETTLEMENT_OUTSIDE_PRISM_BOUNDARY' };
  }
  const key = prismSettlementInstrumentKey({
    issuerIdentity: input.issuerIdentity,
    externalNetwork: input.externalNetwork,
    contractIdentifier: input.contractIdentifier,
    providerIdentity: input.providerIdentity,
  });
  const instrument = findPrismSettlementInstrument(prismSimulationSettlementRegistry(), key);
  if (!instrument) {
    return { ok: false, code: 'REGISTRY_MISS' };
  }
  if (!prismSettlementInstrumentUsable(instrument)) {
    return { ok: false, code: 'PROVIDER_DISABLED' };
  }
  if (!instrument.permittedTransactionTypes.includes(input.transactionType)) {
    return { ok: false, code: 'SETTLEMENT_OUTSIDE_PRISM_BOUNDARY' };
  }
  return { ok: true, instrument, mintsNative: false };
}