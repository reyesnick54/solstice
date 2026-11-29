import { CORRIDOR_ACTIVATION_STATUSES, COMPLIANCE_CONTROL_KINDS } from './taxonomy.ts';
import type {
  CorridorProviderCapabilityManifest,
  InternationalPaymentCorridorRecord,
} from './types.ts';

function manifest(
  input: Omit<CorridorProviderCapabilityManifest, 'manifestId' | 'simulationOnly'>,
): CorridorProviderCapabilityManifest {
  const manifestId = `${input.providerId}:${input.originJurisdiction}-${input.destinationJurisdiction}:${input.sourceCurrency}-${input.destinationCurrency}`;
  return Object.freeze({
    manifestId,
    ...input,
    simulationOnly: true as const,
  });
}

function corridor(input: {
  readonly corridorId: string;
  readonly originJurisdiction: string;
  readonly destinationJurisdiction: string;
  readonly sourceCurrency: string;
  readonly destinationCurrency: string;
  readonly activationStatus: (typeof CORRIDOR_ACTIVATION_STATUSES)[keyof typeof CORRIDOR_ACTIVATION_STATUSES];
  readonly min: bigint;
  readonly max: bigint;
  readonly liquidityMinor: bigint;
  readonly providers: readonly string[];
  readonly manifests: readonly CorridorProviderCapabilityManifest[];
}): InternationalPaymentCorridorRecord {
  return Object.freeze({
    corridorId: input.corridorId,
    originJurisdiction: input.originJurisdiction,
    destinationJurisdiction: input.destinationJurisdiction,
    sourceCurrency: input.sourceCurrency,
    destinationCurrency: input.destinationCurrency,
    eligibleFundingMethods: Object.freeze(['BANK_ACCOUNT', 'INSTITUTIONAL_PREFUND']),
    eligiblePayoutMethods: Object.freeze(['LOCAL_BANK_ACCOUNT', 'REAL_TIME_PAYOUT']),
    approvedFinancialProviders: Object.freeze(input.providers),
    permittedSettlementInstruments: Object.freeze([
      'FIAT_NOSTRO',
      'REGULATED_REMITTANCE',
      'EXTERNAL_STABLECOIN_TRANSPORT',
    ]),
    transactionPurposeRestrictions: Object.freeze([
      'FAMILY_SUPPORT',
      'PERSONAL_TRANSFER',
      'INVOICE_PAYMENT',
    ]),
    regulatoryControls: Object.freeze([
      Object.freeze({
        controlId: 'sim-reg-filter',
        jurisdiction: input.originJurisdiction,
        status: 'SIMULATION_ONLY' as const,
      }),
      Object.freeze({
        controlId: 'sim-reg-filter-dest',
        jurisdiction: input.destinationJurisdiction,
        status: 'SIMULATION_ONLY' as const,
      }),
    ]),
    minimumTransferMinor: input.min,
    maximumTransferMinor: input.max,
    settlementOperatingSchedules: Object.freeze(['UTC_BUSINESS_HOURS_SIM']),
    liquidityRequirementsMinor: input.liquidityMinor,
    requiredComplianceEvidence: Object.freeze([
      COMPLIANCE_CONTROL_KINDS.AML,
      COMPLIANCE_CONTROL_KINDS.SANCTIONS,
      COMPLIANCE_CONTROL_KINDS.PURPOSE_OF_PAYMENT,
    ]),
    activationStatus: input.activationStatus,
    capabilityManifests: Object.freeze(input.manifests),
    pricingSimulationOnly: true as const,
  });
}

const SIMULATION_CORRIDORS: readonly InternationalPaymentCorridorRecord[] = Object.freeze([
  corridor({
    corridorId: 'US-EU-USD-EUR',
    originJurisdiction: 'US',
    destinationJurisdiction: 'DE',
    sourceCurrency: 'USD',
    destinationCurrency: 'EUR',
    activationStatus: CORRIDOR_ACTIVATION_STATUSES.SIMULATION_ACTIVE,
    min: 10_00n,
    max: 50_000_00n,
    liquidityMinor: 5_000_000_00n,
    providers: Object.freeze(['fixture-bank-us', 'fixture-fx-eu', 'fixture-rail-international']),
    manifests: Object.freeze([
      manifest({
        providerId: 'fixture-bank-us',
        originJurisdiction: 'US',
        destinationJurisdiction: 'DE',
        sourceCurrency: 'USD',
        destinationCurrency: 'EUR',
        fundingMethods: ['BANK_ACCOUNT'],
        payoutMethods: ['LOCAL_BANK_ACCOUNT'],
        settlementInstruments: ['FIAT_NOSTRO'],
        railKinds: ['CONVENTIONAL_INTERNATIONAL_BANKING'],
      }),
      manifest({
        providerId: 'fixture-rail-international',
        originJurisdiction: 'US',
        destinationJurisdiction: 'DE',
        sourceCurrency: 'USD',
        destinationCurrency: 'EUR',
        fundingMethods: ['BANK_ACCOUNT'],
        payoutMethods: ['LOCAL_BANK_ACCOUNT'],
        settlementInstruments: ['REGULATED_REMITTANCE'],
        railKinds: ['REGULATED_REMITTANCE', 'FX_PROVIDER'],
      }),
    ]),
  }),
  corridor({
    corridorId: 'US-SA-USD-SAR',
    originJurisdiction: 'US',
    destinationJurisdiction: 'SA',
    sourceCurrency: 'USD',
    destinationCurrency: 'SAR',
    activationStatus: CORRIDOR_ACTIVATION_STATUSES.SIMULATION_ACTIVE,
    min: 10_00n,
    max: 25_000_00n,
    liquidityMinor: 2_000_000_00n,
    providers: Object.freeze([
      'fixture-bank-us',
      'fixture-rail-international',
      'fixture-stablecoin-bridge-sim',
    ]),
    manifests: Object.freeze([
      manifest({
        providerId: 'fixture-stablecoin-bridge-sim',
        originJurisdiction: 'US',
        destinationJurisdiction: 'SA',
        sourceCurrency: 'USD',
        destinationCurrency: 'SAR',
        fundingMethods: ['BANK_ACCOUNT', 'INSTITUTIONAL_PREFUND'],
        payoutMethods: ['LOCAL_BANK_ACCOUNT'],
        settlementInstruments: ['EXTERNAL_STABLECOIN_TRANSPORT'],
        railKinds: ['EXTERNAL_STABLECOIN_INSTITUTIONAL', 'FX_PROVIDER', 'LOCAL_PAYOUT'],
      }),
      manifest({
        providerId: 'fixture-rail-international',
        originJurisdiction: 'US',
        destinationJurisdiction: 'SA',
        sourceCurrency: 'USD',
        destinationCurrency: 'SAR',
        fundingMethods: ['BANK_ACCOUNT'],
        payoutMethods: ['LOCAL_BANK_ACCOUNT'],
        settlementInstruments: ['REGULATED_REMITTANCE'],
        railKinds: ['REGULATED_REMITTANCE'],
      }),
    ]),
  }),
  corridor({
    corridorId: 'GB-EU-GBP-EUR',
    originJurisdiction: 'GB',
    destinationJurisdiction: 'DE',
    sourceCurrency: 'GBP',
    destinationCurrency: 'EUR',
    activationStatus: CORRIDOR_ACTIVATION_STATUSES.SIMULATION_ACTIVE,
    min: 5_00n,
    max: 100_000_00n,
    liquidityMinor: 8_000_000_00n,
    providers: Object.freeze(['fixture-bank-gb', 'fixture-rail-eu-local']),
    manifests: Object.freeze([
      manifest({
        providerId: 'fixture-rail-eu-local',
        originJurisdiction: 'GB',
        destinationJurisdiction: 'DE',
        sourceCurrency: 'GBP',
        destinationCurrency: 'EUR',
        fundingMethods: ['BANK_ACCOUNT'],
        payoutMethods: ['REAL_TIME_PAYOUT', 'LOCAL_BANK_ACCOUNT'],
        settlementInstruments: ['FIAT_NOSTRO'],
        railKinds: ['DOMESTIC_RTP', 'LOCAL_PAYOUT', 'FX_PROVIDER'],
      }),
    ]),
  }),
  corridor({
    corridorId: 'US-XX-USD-JPY',
    originJurisdiction: 'US',
    destinationJurisdiction: 'JP',
    sourceCurrency: 'USD',
    destinationCurrency: 'JPY',
    activationStatus: CORRIDOR_ACTIVATION_STATUSES.RESEARCH_REQUIRED,
    min: 1n,
    max: 1n,
    liquidityMinor: 0n,
    providers: Object.freeze([]),
    manifests: Object.freeze([]),
  }),
]);

export type InternationalPaymentCorridorRegistry = {
  readonly schemaVersion: typeof import('./constants.ts').INTERNATIONAL_CORRIDOR_REGISTRY_SCHEMA;
  readonly corridors: readonly InternationalPaymentCorridorRecord[];
};

export function createInternationalPaymentCorridorRegistry(): InternationalPaymentCorridorRegistry {
  return Object.freeze({
    schemaVersion: 'prism.international-corridor-registry.v1',
    corridors: SIMULATION_CORRIDORS,
  });
}

export function findInternationalCorridor(
  registry: InternationalPaymentCorridorRegistry,
  corridorId: string,
): InternationalPaymentCorridorRecord | undefined {
  return registry.corridors.find((row) => row.corridorId === corridorId);
}

export function findCorridorByCurrencies(
  registry: InternationalPaymentCorridorRegistry,
  originJurisdiction: string,
  destinationJurisdiction: string,
  sourceCurrency: string,
  destinationCurrency: string,
): InternationalPaymentCorridorRecord | undefined {
  return registry.corridors.find(
    (row) =>
      row.originJurisdiction === originJurisdiction &&
      row.destinationJurisdiction === destinationJurisdiction &&
      row.sourceCurrency === sourceCurrency &&
      row.destinationCurrency === destinationCurrency,
  );
}

export function providerSupportsCorridor(
  corridor: InternationalPaymentCorridorRecord,
  providerId: string,
  destinationJurisdiction: string,
  destinationCurrency: string,
): boolean {
  return corridor.capabilityManifests.some(
    (m) =>
      m.providerId === providerId &&
      m.destinationJurisdiction === destinationJurisdiction &&
      m.destinationCurrency === destinationCurrency,
  );
}