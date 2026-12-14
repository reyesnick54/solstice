/**
 * Nium payout corridors for the SunRey team beta: where company money can go.
 *
 * Coverage comes from Nium's published country list (local transfer, SEPA or
 * SWIFT per country). Field names marked ASSUMPTION follow Nium's documented
 * beneficiary examples but must be confirmed against Nium's Payout Validation
 * Schema on the first sandbox call; a mismatch surfaces as a Nium rejection.
 */

export type NiumPayoutMethod = 'LOCAL' | 'SWIFT';

export type NiumCorridor = {
  readonly countryCode: 'US' | 'GB' | 'GR' | 'BH' | 'AG' | 'SA';
  readonly countryName: string;
  readonly currency: 'USD' | 'GBP' | 'EUR' | 'BHD' | 'SAR';
  /** Minor-unit decimals of the payout currency (ISO 4217). */
  readonly minorDecimals: number;
  readonly payoutMethod: NiumPayoutMethod;
  /** How the beneficiary account is identified. */
  readonly account: 'ACCOUNT_NUMBER' | 'IBAN';
  /** Routing code Nium expects, if any. ASSUMPTION: type labels per Nium examples. */
  readonly routing: { readonly type: string; readonly pattern: RegExp; readonly label: string } | null;
  /** IBAN country prefix and length, when account is IBAN. */
  readonly iban: { readonly prefix: string; readonly length: number } | null;
  readonly notes: string;
};

export const NIUM_CORRIDORS: Readonly<Record<NiumCorridor['countryCode'], NiumCorridor>> = Object.freeze({
  US: Object.freeze({
    countryCode: 'US',
    countryName: 'United States',
    currency: 'USD',
    minorDecimals: 2,
    payoutMethod: 'LOCAL',
    account: 'ACCOUNT_NUMBER',
    routing: { type: 'ACH CODE', pattern: /^\d{9}$/, label: 'ABA routing number (9 digits)' },
    iban: null,
    notes: 'Domestic ACH.',
  }),
  GB: Object.freeze({
    countryCode: 'GB',
    countryName: 'United Kingdom',
    currency: 'GBP',
    minorDecimals: 2,
    payoutMethod: 'LOCAL',
    account: 'ACCOUNT_NUMBER',
    routing: { type: 'SORT CODE', pattern: /^\d{6}$/, label: 'sort code (6 digits)' },
    iban: null,
    notes: 'Faster Payments.',
  }),
  GR: Object.freeze({
    countryCode: 'GR',
    countryName: 'Greece',
    currency: 'EUR',
    minorDecimals: 2,
    payoutMethod: 'LOCAL',
    account: 'IBAN',
    routing: null,
    iban: { prefix: 'GR', length: 27 },
    notes: 'SEPA.',
  }),
  BH: Object.freeze({
    countryCode: 'BH',
    countryName: 'Bahrain',
    currency: 'BHD',
    minorDecimals: 3,
    payoutMethod: 'SWIFT',
    account: 'IBAN',
    routing: { type: 'SWIFT', pattern: /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/, label: 'SWIFT/BIC' },
    iban: { prefix: 'BH', length: 22 },
    notes: 'International wire. BHD has three decimal places.',
  }),
  AG: Object.freeze({
    countryCode: 'AG',
    countryName: 'Antigua and Barbuda',
    currency: 'USD',
    minorDecimals: 2,
    payoutMethod: 'SWIFT',
    account: 'ACCOUNT_NUMBER',
    routing: { type: 'SWIFT', pattern: /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/, label: 'SWIFT/BIC' },
    iban: null,
    notes: 'International wire in USD; local XCD payout is not confirmed for Nium.',
  }),
  SA: Object.freeze({
    countryCode: 'SA',
    countryName: 'Saudi Arabia',
    currency: 'SAR',
    minorDecimals: 2,
    payoutMethod: 'LOCAL',
    account: 'IBAN',
    routing: null,
    iban: { prefix: 'SA', length: 24 },
    notes: 'Local bank transfer to a Saudi IBAN.',
  }),
});

export function niumCorridor(countryCode: string): NiumCorridor | null {
  return (NIUM_CORRIDORS as Record<string, NiumCorridor>)[countryCode] ?? null;
}

/** ISO 13616 mod-97 IBAN check. */
export function isValidIban(raw: string): boolean {
  const iban = raw.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const value = ch >= 'A' && ch <= 'Z' ? String(ch.charCodeAt(0) - 55) : ch;
    for (const digit of value) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

/** Minor units to an exact decimal string, e.g. (12345n, 3) -> "12.345". Never floats. */
export function minorToDecimal(minor: bigint, decimals: number): string {
  const negative = minor < 0n;
  const abs = negative ? -minor : minor;
  if (decimals === 0) return `${negative ? '-' : ''}${abs}`;
  const scale = 10n ** BigInt(decimals);
  return `${negative ? '-' : ''}${abs / scale}.${(abs % scale).toString().padStart(decimals, '0')}`;
}
