import { asUtcInstant } from '../../../../domain/src/time.ts';
import { classifyProviderRoute } from './routes.ts';
import { buildInstitutionalTreasuryState } from './state.ts';
import type { HardTreasuryConstraints, InstitutionalTreasuryState, SettlementRouteQuote } from './types.ts';

export const SIM_BANK_INSTITUTION_ID = 'inst:atlas_multi_currency_bank';
export const SIM_BANK_ACCOUNT_ID = 'acct:atlas_multi_currency_bank';
export const SIM_BANK_AS_OF = asUtcInstant('2026-11-28T14:00:00.000Z');

export const SIM_USD_OPERATING = 'treasury:usd_operating';
export const SIM_EUR_OPERATING = 'treasury:eur_operating';
export const SIM_GBP_OPERATING = 'treasury:gbp_operating';

const USD_AVAILABLE = 12_000_000n;
const EUR_AVAILABLE = 4_500_000n;
const GBP_AVAILABLE = 3_200_000n;
const USD_RESERVED = 2_000_000n;

export function buildSimulatedInstitutionState(): InstitutionalTreasuryState {
  return buildInstitutionalTreasuryState({
    institutionId: SIM_BANK_INSTITUTION_ID,
    asOf: SIM_BANK_AS_OF,
    accounts: Object.freeze([
      Object.freeze({
        accountRef: SIM_USD_OPERATING,
        currency: 'USD',
        verifiedAvailableMinor: USD_AVAILABLE,
        reservedMinor: USD_RESERVED,
        evidenceRef: 'ev_sim_usd_v1',
        evidenceObservedAt: SIM_BANK_AS_OF,
      }),
      Object.freeze({
        accountRef: SIM_EUR_OPERATING,
        currency: 'EUR',
        verifiedAvailableMinor: EUR_AVAILABLE,
        reservedMinor: 500_000n,
        evidenceRef: 'ev_sim_eur_v1',
        evidenceObservedAt: SIM_BANK_AS_OF,
      }),
      Object.freeze({
        accountRef: SIM_GBP_OPERATING,
        currency: 'GBP',
        verifiedAvailableMinor: GBP_AVAILABLE,
        reservedMinor: 300_000n,
        evidenceRef: 'ev_sim_gbp_v1',
        evidenceObservedAt: SIM_BANK_AS_OF,
      }),
    ]),
    incoming: Object.freeze([
      Object.freeze({
        obligationRef: 'in_swift_usd_1',
        currency: 'USD',
        amountMinor: 1_500_000n,
        dueAt: asUtcInstant('2026-11-29T10:00:00.000Z'),
        direction: 'INBOUND' as const,
      }),
    ]),
    outgoing: Object.freeze([
      Object.freeze({
        obligationRef: 'out_fedwire_usd_payroll',
        currency: 'USD',
        amountMinor: 10_600_000n,
        dueAt: asUtcInstant('2026-11-28T22:00:00.000Z'),
        direction: 'OUTBOUND' as const,
      }),
      Object.freeze({
        obligationRef: 'out_sepa_eur_vendor',
        currency: 'EUR',
        amountMinor: 1_000_000n,
        dueAt: asUtcInstant('2026-11-29T08:00:00.000Z'),
        direction: 'OUTBOUND' as const,
      }),
    ]),
    pending: Object.freeze([
      Object.freeze({
        obligationRef: 'pending_gbp_withdrawal',
        currency: 'GBP',
        amountMinor: 250_000n,
        dueAt: asUtcInstant('2026-11-28T20:00:00.000Z'),
        direction: 'OUTBOUND' as const,
      }),
    ]),
    counterpartyExposure: Object.freeze([
      Object.freeze({
        counterpartyRef: 'cp:vendor_acme',
        currency: 'USD',
        exposureMinor: 2_000_000n,
        limitMinor: 10_000_000n,
      }),
    ]),
    providerExposure: Object.freeze([
      Object.freeze({
        providerId: 'sim_provider_a',
        currency: 'USD',
        reportedAvailableMinor: USD_AVAILABLE,
        stale: false,
        lastObservedAt: SIM_BANK_AS_OF,
      }),
      Object.freeze({
        providerId: 'sim_provider_b',
        currency: 'EUR',
        reportedAvailableMinor: EUR_AVAILABLE,
        stale: false,
        lastObservedAt: SIM_BANK_AS_OF,
      }),
    ]),
    liquidityBuffersMinor: Object.freeze({
      USD: 5_000_000n,
      EUR: 1_000_000n,
      GBP: 500_000n,
    }),
    treasuryPolicies: Object.freeze([
      Object.freeze({
        policyId: 'policy:institutional-treasury-v1',
        version: '2026.11.28',
        contentHash: 'hash_policy_inst_treasury_v1',
      }),
    ]),
  });
}

export function simulatedProviderRoutes(now = SIM_BANK_AS_OF): readonly SettlementRouteQuote[] {
  return Object.freeze([
    classifyProviderRoute({
      routeId: 'route:usd_internal_book',
      providerId: 'sim_provider_a',
      rail: 'INTERNAL_BOOK',
      sourceCurrency: 'EUR',
      destinationCurrency: 'USD',
      feeMinor: 25_000n,
      fxSpreadBps: 12,
      settlementLatencyMs: 5n * 60n * 1000n,
      evidenceRef: 'ev_route_internal_book',
      quotedAt: now,
      maxTransferMinor: 20_000_000n,
      now,
    }),
    classifyProviderRoute({
      routeId: 'route:usd_fedwire_backup',
      providerId: 'sim_provider_a',
      rail: 'FEDWIRE',
      sourceCurrency: 'USD',
      destinationCurrency: 'USD',
      feeMinor: 45_000n,
      fxSpreadBps: 0,
      settlementLatencyMs: 30n * 60n * 1000n,
      evidenceRef: 'ev_route_fedwire',
      quotedAt: now,
      maxTransferMinor: 50_000_000n,
      now,
    }),
    classifyProviderRoute({
      routeId: 'route:usd_swift_stale',
      providerId: 'sim_provider_c',
      rail: 'SWIFT',
      sourceCurrency: 'GBP',
      destinationCurrency: 'USD',
      feeMinor: 30_000n,
      fxSpreadBps: 18,
      settlementLatencyMs: 2n * 60n * 60n * 1000n,
      evidenceRef: 'ev_route_swift_stale',
      quotedAt: asUtcInstant('2026-11-28T12:00:00.000Z'),
      maxTransferMinor: 15_000_000n,
      now,
    }),
    classifyProviderRoute({
      routeId: 'route:usd_stablecoin_future',
      providerId: 'sim_stablecoin_candidate',
      rail: 'STABLECOIN_SIM',
      sourceCurrency: 'USD',
      destinationCurrency: 'USD',
      feeMinor: null,
      fxSpreadBps: null,
      settlementLatencyMs: 10n * 60n * 1000n,
      evidenceRef: null,
      quotedAt: null,
      maxTransferMinor: null,
      now,
    }),
  ]);
}

export function simulatedHardConstraints(state: InstitutionalTreasuryState): HardTreasuryConstraints {
  const verified: Record<string, bigint> = {};
  for (const row of state.currencyExposure) {
    verified[row.currency] = row.verifiedAvailableMinor;
  }
  return Object.freeze({
    minReservesByCurrency: Object.freeze({ ...state.liquidityBuffersMinor }),
    verifiedAvailableByCurrency: Object.freeze(verified),
    riskLimitsByCurrency: Object.freeze({
      USD: 50_000_000n,
      EUR: 20_000_000n,
      GBP: 20_000_000n,
    }),
    counterpartyLimits: Object.freeze({ 'cp:vendor_acme': 10_000_000n }),
    authorizedCurrencies: Object.freeze(['USD', 'EUR', 'GBP']),
    permittedRails: Object.freeze(['INTERNAL_BOOK', 'FEDWIRE', 'SWIFT', 'SEPA', 'STABLECOIN_SIM']),
    jurisdictionBlocks: Object.freeze([]),
  });
}