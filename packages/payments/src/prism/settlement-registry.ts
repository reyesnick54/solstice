/**
 * PRISM-facing view of external settlement instruments.
 * Canonical constitution registry: packages/sunrey-chain/src/closed-native-economy/settlement-registry.ts
 */

import { createHash } from 'node:crypto';

export const PRISM_EXTERNAL_SETTLEMENT_SCHEMA = 'sunrey.prism.external-settlement-instrument.v1' as const;

export type PrismExternalSettlementRecord = {
  readonly instrumentKey: string;
  readonly issuerIdentity: string;
  readonly externalNetwork: string;
  readonly contractIdentifier: string | null;
  readonly providerIdentity: string;
  readonly supportedJurisdictions: readonly string[];
  readonly permittedTransactionTypes: readonly (
    | 'FIAT_INBOUND'
    | 'FIAT_OUTBOUND'
    | 'STABLECOIN_INBOUND_PROVIDER'
    | 'STABLECOIN_OUTBOUND_PROVIDER'
    | 'PAYMENT_CONFIRMATION'
  )[];
  readonly riskClassification: 'LOW' | 'MEDIUM' | 'HIGH' | 'PROHIBITED';
  readonly activationStatus: 'DISABLED' | 'SIMULATION_ONLY' | 'REVOKED';
  readonly regulatoryApprovalReferences: readonly string[];
  readonly mintsNativeAsset: false;
  readonly entersNativeCryptoTrading: false;
};

export function prismSettlementInstrumentKey(input: {
  readonly issuerIdentity: string;
  readonly externalNetwork: string;
  readonly contractIdentifier: string | null;
  readonly providerIdentity: string;
}): string {
  return createHash('sha256')
    .update([input.issuerIdentity, input.externalNetwork, input.contractIdentifier ?? 'native', input.providerIdentity].join('\0'))
    .digest('hex')
    .slice(0, 32);
}

export function prismSimulationSettlementRegistry(): readonly PrismExternalSettlementRecord[] {
  const active = Object.freeze({
    instrumentKey: prismSettlementInstrumentKey({
      issuerIdentity: 'circle',
      externalNetwork: 'ethereum-simulation',
      contractIdentifier: '0xsim_usdc',
      providerIdentity: 'prism-settlement-sim',
    }),
    issuerIdentity: 'circle',
    externalNetwork: 'ethereum-simulation',
    contractIdentifier: '0xsim_usdc',
    providerIdentity: 'prism-settlement-sim',
    supportedJurisdictions: Object.freeze(['GB', 'US']),
    permittedTransactionTypes: Object.freeze(['STABLECOIN_INBOUND_PROVIDER', 'STABLECOIN_OUTBOUND_PROVIDER', 'PAYMENT_CONFIRMATION']),
    riskClassification: 'MEDIUM' as const,
    activationStatus: 'SIMULATION_ONLY' as const,
    regulatoryApprovalReferences: Object.freeze(['RESEARCH_REQUIRED:stablecoin-settlement-sim']),
    mintsNativeAsset: false as const,
    entersNativeCryptoTrading: false as const,
  });
  const eurSim = Object.freeze({
    ...active,
    instrumentKey: prismSettlementInstrumentKey({
      issuerIdentity: 'circle',
      externalNetwork: 'ethereum-simulation',
      contractIdentifier: '0xsim_eurc',
      providerIdentity: 'prism-settlement-sim',
    }),
    contractIdentifier: '0xsim_eurc',
    supportedJurisdictions: Object.freeze(['DE', 'FR', 'ES']),
    permittedTransactionTypes: Object.freeze(['STABLECOIN_INBOUND_PROVIDER', 'PAYMENT_CONFIRMATION']),
  });
  const revoked = Object.freeze({
    ...active,
    instrumentKey: prismSettlementInstrumentKey({
      issuerIdentity: 'revoked-issuer',
      externalNetwork: 'ethereum-simulation',
      contractIdentifier: '0xrevoked',
      providerIdentity: 'prism-settlement-revoked',
    }),
    issuerIdentity: 'revoked-issuer',
    contractIdentifier: '0xrevoked',
    providerIdentity: 'prism-settlement-revoked',
    activationStatus: 'REVOKED' as const,
    riskClassification: 'PROHIBITED' as const,
  });
  return Object.freeze([active, eurSim, revoked]) as readonly PrismExternalSettlementRecord[];
}

export function findPrismSettlementInstrument(
  registry: readonly PrismExternalSettlementRecord[],
  key: string,
): PrismExternalSettlementRecord | undefined {
  return registry.find((row) => row.instrumentKey === key);
}

export function prismSettlementInstrumentUsable(record: PrismExternalSettlementRecord): boolean {
  return record.activationStatus === 'SIMULATION_ONLY' && record.riskClassification !== 'PROHIBITED';
}