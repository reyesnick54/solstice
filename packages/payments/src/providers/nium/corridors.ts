import { SWIFT_BIC, type PayoutCorridor, type PayoutCountry } from '../treasury/types.ts';

export { isValidIban, minorToDecimal } from '../treasury/types.ts';

/**
 * Nium payout corridors for the SunRey team beta.
 *
 * Coverage comes from Nium's published country list (local transfer, SEPA or
 * SWIFT per country). Routing-code labels follow Nium's documented beneficiary
 * examples and must be confirmed against Nium's Payout Validation Schema on
 * the first sandbox call; a mismatch surfaces as a Nium rejection.
 */
export type NiumCorridor = PayoutCorridor & {
  /** Nium routingCodeType1 label. ASSUMPTION per Nium examples. */
  readonly niumRoutingType: string | null;
};

const corridor = (c: NiumCorridor): NiumCorridor => Object.freeze(c);

export const NIUM_CORRIDORS: Readonly<Record<PayoutCountry, NiumCorridor>> = Object.freeze({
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
    notes: 'Domestic ACH.',
    niumRoutingType: 'ACH CODE',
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
    niumRoutingType: 'SORT CODE',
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
    niumRoutingType: null,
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
    notes: 'International wire. BHD has three decimal places.',
    niumRoutingType: 'SWIFT',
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
    coverageConfirmed: true,
    notes: 'International wire in USD; local XCD payout is not confirmed for Nium.',
    niumRoutingType: 'SWIFT',
  }),
  SA: corridor({
    countryCode: 'SA',
    countryName: 'Saudi Arabia',
    currency: 'SAR',
    minorDecimals: 2,
    method: 'LOCAL',
    account: 'IBAN',
    routing: null,
    iban: { prefix: 'SA', length: 24 },
    coverageConfirmed: true,
    notes: 'Local bank transfer to a Saudi IBAN.',
    niumRoutingType: null,
  }),
});

export function niumCorridor(countryCode: string): NiumCorridor | null {
  return (NIUM_CORRIDORS as Record<string, NiumCorridor>)[countryCode] ?? null;
}
