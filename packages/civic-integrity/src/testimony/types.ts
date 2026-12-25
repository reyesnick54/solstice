/**
 * Threshold Testimony Vault — public types and parsers (Wave 10 P10.1).
 * Plaintext types live in `./plaintext.ts` and are not re-exported here.
 */

/** Switched off for Wave 10 — not a LIVE_* flag; see ADR-0058. */
export const TESTIMONY_VAULT_ENABLED = false as const;

export type PartnerId = string & { readonly __brand: 'cip.PartnerId' };
export type CustodianId = string & { readonly __brand: 'cip.CustodianId' };
export type CustodianSetId = string & { readonly __brand: 'cip.CustodianSetId' };

/** Canonical UTC month bucket `YYYY-MM` (no day or time). */
export type MonthBucket = string & { readonly __brand: 'cip.MonthBucket' };

/** Random 128-bit identifier, Crockford base32 (26 chars). */
export type TestimonyId = string & { readonly __brand: 'cip.TestimonyId' };

export const TESTIMONY_COMMITMENT_SCHEMA = 'cip.testimony.commitment.v1' as const;

export type TestimonyCommitmentV1 = Readonly<{
  readonly schema: typeof TESTIMONY_COMMITMENT_SCHEMA;
  readonly commitmentDigest: string;
  readonly partnerId: PartnerId;
  readonly custodianSetId: CustodianSetId;
  readonly custodianSetVersion: bigint;
  readonly monthBucket: MonthBucket;
}>;

/** Field names that must never appear in testimony object literals or public payloads. */
export const TESTIMONY_PROHIBITED_FIELDS = Object.freeze([
  'name',
  'contact',
  'phone',
  'email',
  'address',
  'coordinates',
  'preciseLocation',
  'deviceId',
  'ip',
  'freeText',
  'victim',
  'perpetrator',
  'witnessIdentity',
] as const);

export type TestimonyProhibitedField = (typeof TESTIMONY_PROHIBITED_FIELDS)[number];

const MONTH_BUCKET_RE = /^\d{4}-\d{2}$/;

export function parseMonthBucket(raw: string): MonthBucket | { readonly code: 'INVALID_MONTH_BUCKET'; readonly message: string } {
  if (!MONTH_BUCKET_RE.test(raw)) {
    return { code: 'INVALID_MONTH_BUCKET', message: 'month bucket must be YYYY-MM' };
  }
  const month = Number.parseInt(raw.slice(5, 7), 10);
  if (month < 1 || month > 12) {
    return { code: 'INVALID_MONTH_BUCKET', message: 'month must be 01-12' };
  }
  return raw as MonthBucket;
}

export function brandPartnerId(raw: string): PartnerId {
  return raw as PartnerId;
}

export function brandCustodianId(raw: string): CustodianId {
  return raw as CustodianId;
}

export function brandCustodianSetId(raw: string): CustodianSetId {
  return raw as CustodianSetId;
}

export function brandTestimonyId(raw: string): TestimonyId {
  return raw as TestimonyId;
}