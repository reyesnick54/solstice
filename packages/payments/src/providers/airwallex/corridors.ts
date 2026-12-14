import { SWIFT_BIC, type PayoutCorridor, type PayoutCountry } from '../treasury/types.ts';

/**
 * Airwallex payout corridors for the SunRey team beta.
 *
 * Airwallex documents local payouts for the US, UK and SEPA, and SWIFT payouts
 * to over 200 countries. For Bahrain it documents SWIFT in BHD (local BHD
 * payouts are only for customers based in mainland China, Hong Kong or
 * Singapore). Antigua and Saudi Arabia are not named specifically, so those
 * routes are marked coverageConfirmed: false and should go through Nium until
 * Airwallex's transfer validation confirms them.
 *
 * Field names follow Airwallex's beneficiary schema; exact requirements per
 * route come from Airwallex's dynamic schema and are confirmed on the first
 * sandbox call.
 */
export type AirwallexCorridor = PayoutCorridor & {
  /** bank_details.local_clearing_system for LOCAL routes. */
  readonly localClearingSystem: string | null;
  /** bank_details.account_routing_type1 when a domestic routing code is used. */
  readonly routingType: string | null;
};

const corridor = (c: AirwallexCorridor): AirwallexCorridor => Object.freeze(c);

export const AIRWALLEX_CORRIDORS: Readonly<Record<PayoutCountry, AirwallexCorridor>> = Object.freeze({
  US: corridor({
    countryCode: 'US',
    countryName: 'United States',
    currency: 'USD',
    minorDecimals: 2,
    method: 'LOCAL',
    account: 'ACCOUNT_NUMBER',
    routing: { pattern: /^\d{9}$/, label: 'ABA routing number (9 digits)' },
    iban: null,
    coverageConfirmed: true,
    notes: 'ACH.',
    localClearingSystem: 'ACH',
    routingType: 'aba',
  }),
  GB: corridor({
    countryCode: 'GB',
    countryName: 'United Kingdom',
    currency: 'GBP',
    minorDecimals: 2,
    method: 'LOCAL',
    account: 'ACCOUNT_NUMBER',
    routing: { pattern: /^\d{6}$/, label: 'sort code (6 digits)' },
    iban: null,
    coverageConfirmed: true,
    notes: 'Faster Payments.',
    localClearingSystem: 'FASTER_PAYMENTS',
    routingType: 'sort_code',
  }),
  GR: corridor({
    countryCode: 'GR',
    countryName: 'Greece',
    currency: 'EUR',
    minorDecimals: 2,
    method: 'LOCAL',
    account: 'IBAN',
    routing: null,
    iban: { prefix: 'GR', length: 27 },
    coverageConfirmed: true,
    notes: 'SEPA.',
    localClearingSystem: 'SEPA',
    routingType: null,
  }),
  BH: corridor({
    countryCode: 'BH',
    countryName: 'Bahrain',
    currency: 'BHD',
    minorDecimals: 3,
    method: 'SWIFT',
    account: 'IBAN',
    routing: { pattern: SWIFT_BIC, label: 'SWIFT/BIC' },
    iban: { prefix: 'BH', length: 22 },
    coverageConfirmed: true,
    notes: 'SWIFT in BHD; local BHD payout is not available to US-based customers.',
    localClearingSystem: null,
    routingType: null,
  }),
  AG: corridor({
    countryCode: 'AG',
    countryName: 'Antigua and Barbuda',
    currency: 'USD',
    minorDecimals: 2,
    method: 'SWIFT',
    account: 'ACCOUNT_NUMBER',
    routing: { pattern: SWIFT_BIC, label: 'SWIFT/BIC' },
    iban: null,
    coverageConfirmed: false,
    notes: 'SWIFT in USD; Antigua not named in Airwallex coverage docs. Prefer Nium until validated.',
    localClearingSystem: null,
    routingType: null,
  }),
  SA: corridor({
    countryCode: 'SA',
    countryName: 'Saudi Arabia',
    currency: 'USD',
    minorDecimals: 2,
    method: 'SWIFT',
    account: 'IBAN',
    routing: { pattern: SWIFT_BIC, label: 'SWIFT/BIC' },
    iban: { prefix: 'SA', length: 24 },
    coverageConfirmed: false,
    notes: 'SWIFT in USD; Saudi Arabia not named in Airwallex coverage docs. Prefer Nium (local SAR) until validated.',
    localClearingSystem: null,
    routingType: null,
  }),
});

export function airwallexCorridor(countryCode: string): AirwallexCorridor | null {
  return (AIRWALLEX_CORRIDORS as Record<string, AirwallexCorridor>)[countryCode] ?? null;
}
