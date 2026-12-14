import type { CanonicalRailStatus } from '../../rail-types.ts';

/**
 * Provider-neutral contract for company treasury payouts (ADR-0048,
 * COMPANY_TREASURY capabilities). Nium and Airwallex implement it; the
 * TreasuryPayoutService applies the same controls whichever provider sends.
 */

export type PayoutCountry = 'US' | 'GB' | 'GR' | 'BH' | 'AG' | 'SA';

export type PayoutCorridor = {
  readonly countryCode: PayoutCountry;
  readonly countryName: string;
  readonly currency: string;
  /** ISO 4217 minor-unit decimals of the payout currency. */
  readonly minorDecimals: number;
  readonly method: 'LOCAL' | 'SWIFT';
  readonly account: 'ACCOUNT_NUMBER' | 'IBAN';
  readonly routing: { readonly pattern: RegExp; readonly label: string } | null;
  readonly iban: { readonly prefix: string; readonly length: number } | null;
  /** False where the provider's coverage for this route is not confirmed in its documentation. */
  readonly coverageConfirmed: boolean;
  readonly notes: string;
};

export type BeneficiaryInput = {
  readonly recipientId: string;
  readonly name: string;
  readonly email: string | null;
  readonly corridor: PayoutCorridor;
  /** Account number or IBAN, per the corridor. */
  readonly account: string;
  readonly routingCode: string | null;
};

export type BeneficiaryResult =
  | { readonly ok: true; readonly beneficiaryId: string }
  | { readonly ok: false; readonly retryable: boolean; readonly message: string };

export type ProviderPayoutInput = {
  readonly payoutId: string;
  readonly beneficiaryId: string;
  readonly corridor: PayoutCorridor;
  readonly amountMinor: bigint;
  readonly purposeCode: string;
  readonly memo: string | null;
};

/**
 * ACCEPTED: the provider took it. REJECTED: refused; nothing was sent.
 * NOT_SENT: refused before processing (auth, rate limit, no credentials).
 * AMBIGUOUS: unknown; look it up by the payout's idempotency id before anything else.
 */
export type ProviderPayoutResult =
  | { readonly outcome: 'ACCEPTED'; readonly providerReference: string }
  | { readonly outcome: 'REJECTED' | 'NOT_SENT' | 'AMBIGUOUS'; readonly message: string };

export type ProviderLookupResult =
  | {
      readonly kind: 'FOUND';
      readonly providerReference: string | null;
      readonly providerStatus: string;
      readonly status: CanonicalRailStatus;
    }
  | { readonly kind: 'ABSENT' }
  | { readonly kind: 'UNREACHABLE'; readonly message: string };

export type ProviderBalance = { readonly currency: string; readonly amount: string };

export interface TreasuryPayoutProvider {
  readonly providerId: string;
  corridor(countryCode: string): PayoutCorridor | null;
  createBeneficiary(input: BeneficiaryInput): Promise<BeneficiaryResult>;
  sendPayout(input: ProviderPayoutInput): Promise<ProviderPayoutResult>;
  /** Finds a payout by the SunRey payout id (via the provider's idempotency id). */
  lookup(payoutId: string): Promise<ProviderLookupResult>;
  balances(): Promise<readonly ProviderBalance[] | { readonly error: string }>;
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

/** JSON body with exact decimal amounts spliced in as number literals; no float is formed. */
export function jsonWithDecimals(value: Record<string, unknown>, decimals: Readonly<Record<string, string>>): string {
  let text = JSON.stringify(value);
  for (const [placeholder, literal] of Object.entries(decimals)) {
    if (!/^-?\d+(\.\d+)?$/.test(literal)) throw new TypeError(`not a decimal literal: ${literal}`);
    text = text.replace(`"${placeholder}"`, literal);
  }
  return text;
}

export const SWIFT_BIC = /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/;
