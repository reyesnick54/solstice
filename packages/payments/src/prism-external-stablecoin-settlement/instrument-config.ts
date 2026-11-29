import { createHash } from 'node:crypto';

import { prismSettlementInstrumentKey } from '../prism/settlement-registry.ts';

export const SETTLEMENT_INSTRUMENT_CONFIG_SCHEMA =
  'sunrey.prism.settlement-instrument-config.v1' as const;

export type ApprovedSettlementInstrument = {
  readonly schema: typeof SETTLEMENT_INSTRUMENT_CONFIG_SCHEMA;
  readonly instrumentKey: string;
  readonly issuerIdentity: string;
  readonly externalNetworkId: string;
  readonly contractIdentifier: string | null;
  readonly tokenDenomination: string;
  readonly tokenPrecision: number;
  readonly supportedProviderId: string;
  readonly supportedJurisdictions: readonly string[];
  readonly issuerRiskClassification: 'INSTITUTIONAL_LOW' | 'REGULATED_MEDIUM' | 'ELEVATED' | 'PROHIBITED';
  readonly redemptionAvailable: boolean;
  readonly operationalLimits: {
    readonly minExternalMinor: bigint;
    readonly maxExternalMinor: bigint;
    readonly dailyVolumeMinor: bigint;
  };
  readonly requiredFinalityConfirmations: number;
  readonly activationState: 'DISABLED' | 'SIMULATION_ONLY' | 'RESTRICTED' | 'REVOKED';
};

export function settlementInstrumentKey(input: {
  readonly issuerIdentity: string;
  readonly externalNetworkId: string;
  readonly contractIdentifier: string | null;
  readonly supportedProviderId: string;
}): string {
  return prismSettlementInstrumentKey({
    issuerIdentity: input.issuerIdentity,
    externalNetwork: input.externalNetworkId,
    contractIdentifier: input.contractIdentifier,
    providerIdentity: input.supportedProviderId,
  });
}

function instrument(
  input: Omit<ApprovedSettlementInstrument, 'schema' | 'instrumentKey'>,
): ApprovedSettlementInstrument {
  const instrumentKey = settlementInstrumentKey({
    issuerIdentity: input.issuerIdentity,
    externalNetworkId: input.externalNetworkId,
    contractIdentifier: input.contractIdentifier,
    supportedProviderId: input.supportedProviderId,
  });
  return Object.freeze({
    schema: SETTLEMENT_INSTRUMENT_CONFIG_SCHEMA,
    instrumentKey,
    ...input,
  });
}

export function approvedSettlementInstrumentRegistry(): readonly ApprovedSettlementInstrument[] {
  return Object.freeze([
    instrument({
      issuerIdentity: 'circle',
      externalNetworkId: 'ethereum-simulation',
      contractIdentifier: '0xsim_usdc',
      tokenDenomination: 'USD',
      tokenPrecision: 6,
      supportedProviderId: 'prism-settlement-sim',
      supportedJurisdictions: Object.freeze(['US', 'GB', 'IE']),
      issuerRiskClassification: 'REGULATED_MEDIUM',
      redemptionAvailable: true,
      operationalLimits: Object.freeze({
        minExternalMinor: 1_00_0000n,
        maxExternalMinor: 2_000_000_000000n,
        dailyVolumeMinor: 10_000_000_000000n,
      }),
      requiredFinalityConfirmations: 12,
      activationState: 'SIMULATION_ONLY',
    }),
    instrument({
      issuerIdentity: 'circle',
      externalNetworkId: 'ethereum-simulation',
      contractIdentifier: '0xsim_eurc',
      tokenDenomination: 'EUR',
      tokenPrecision: 6,
      supportedProviderId: 'prism-settlement-sim',
      supportedJurisdictions: Object.freeze(['DE', 'FR', 'ES']),
      issuerRiskClassification: 'REGULATED_MEDIUM',
      redemptionAvailable: true,
      operationalLimits: Object.freeze({
        minExternalMinor: 1_00_0000n,
        maxExternalMinor: 1_000_000_000000n,
        dailyVolumeMinor: 5_000_000_000000n,
      }),
      requiredFinalityConfirmations: 12,
      activationState: 'SIMULATION_ONLY',
    }),
    instrument({
      issuerIdentity: 'bridge-issuer-simulation',
      externalNetworkId: 'base-simulation',
      contractIdentifier: '0xsim_bridge_usd',
      tokenDenomination: 'USD',
      tokenPrecision: 6,
      supportedProviderId: 'prism-stablecoin-sim-bridge',
      supportedJurisdictions: Object.freeze(['US']),
      issuerRiskClassification: 'ELEVATED',
      redemptionAvailable: false,
      operationalLimits: Object.freeze({
        minExternalMinor: 5_00_0000n,
        maxExternalMinor: 500_000_000000n,
        dailyVolumeMinor: 2_000_000_000000n,
      }),
      requiredFinalityConfirmations: 20,
      activationState: 'SIMULATION_ONLY',
    }),
    instrument({
      issuerIdentity: 'bvnk-issuer-simulation',
      externalNetworkId: 'solana-simulation',
      contractIdentifier: 'SimBVNKUsdMint111111111111111111111111111',
      tokenDenomination: 'USD',
      tokenPrecision: 6,
      supportedProviderId: 'prism-stablecoin-sim-bvnk',
      supportedJurisdictions: Object.freeze(['AE', 'GB']),
      issuerRiskClassification: 'ELEVATED',
      redemptionAvailable: true,
      operationalLimits: Object.freeze({
        minExternalMinor: 1_00_0000n,
        maxExternalMinor: 750_000_000000n,
        dailyVolumeMinor: 3_000_000_000000n,
      }),
      requiredFinalityConfirmations: 32,
      activationState: 'SIMULATION_ONLY',
    }),
    instrument({
      issuerIdentity: 'migrated-issuer-simulation',
      externalNetworkId: 'ethereum-simulation',
      contractIdentifier: '0xdeprecated_contract',
      tokenDenomination: 'USD',
      tokenPrecision: 6,
      supportedProviderId: 'prism-stablecoin-sim-circle',
      supportedJurisdictions: Object.freeze(['US']),
      issuerRiskClassification: 'PROHIBITED',
      redemptionAvailable: false,
      operationalLimits: Object.freeze({
        minExternalMinor: 0n,
        maxExternalMinor: 0n,
        dailyVolumeMinor: 0n,
      }),
      requiredFinalityConfirmations: 12,
      activationState: 'REVOKED',
    }),
  ]);
}

export function findApprovedInstrument(
  registry: readonly ApprovedSettlementInstrument[],
  instrumentKey: string,
): ApprovedSettlementInstrument | undefined {
  return registry.find((row) => row.instrumentKey === instrumentKey);
}

export function findInstrumentByContract(
  registry: readonly ApprovedSettlementInstrument[],
  providerId: string,
  externalNetworkId: string,
  contractIdentifier: string,
): ApprovedSettlementInstrument | undefined {
  return registry.find(
    (row) =>
      row.supportedProviderId === providerId &&
      row.externalNetworkId === externalNetworkId &&
      row.contractIdentifier === contractIdentifier,
  );
}

/** Reject lookups that identify an instrument by ticker symbol alone. */
export function rejectTickerOnlyLookup(ticker: string): { readonly accepted: false; readonly reason: 'TICKER_ONLY_FORBIDDEN' } {
  const normalized = ticker.trim();
  if (!normalized) {
    return { accepted: false, reason: 'TICKER_ONLY_FORBIDDEN' };
  }
  const hash = createHash('sha256').update(normalized).digest('hex');
  if (hash.length < 8) {
    return { accepted: false, reason: 'TICKER_ONLY_FORBIDDEN' };
  }
  return { accepted: false, reason: 'TICKER_ONLY_FORBIDDEN' };
}

export function instrumentUsable(record: ApprovedSettlementInstrument): boolean {
  return record.activationState === 'SIMULATION_ONLY' && record.issuerRiskClassification !== 'PROHIBITED';
}