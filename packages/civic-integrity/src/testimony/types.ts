/** Wave 10 testimony vault public types (ADR-0058). */

export const TESTIMONY_VAULT_ENABLED = false as const;

export const TESTIMONY_COMMITMENT_SCHEMA = 'sunrey.civic_integrity.testimony.commitment.v1' as const;

export type PartnerId = string & { readonly __brand: 'PartnerId' };
export type CustodianSetId = string & { readonly __brand: 'CustodianSetId' };
/** UTC calendar month `YYYY-MM`. */
export type MonthBucket = string & { readonly __brand: 'MonthBucket' };

export function asPartnerId(value: string): PartnerId {
  if (!/^partner\.[a-z0-9][a-z0-9._-]{0,62}$/.test(value)) {
    throw new TypeError('PartnerId must match partner.<slug>');
  }
  return value as PartnerId;
}

export function asCustodianSetId(value: string): CustodianSetId {
  if (!/^custodians\.v[0-9]+\.[a-z0-9][a-z0-9._-]{0,48}$/.test(value)) {
    throw new TypeError('CustodianSetId must match custodians.v<version>.<slug>');
  }
  return value as CustodianSetId;
}

export function asMonthBucket(value: string): MonthBucket {
  if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(value)) {
    throw new TypeError('MonthBucket must be YYYY-MM');
  }
  return value as MonthBucket;
}

/** Fields that must never appear in testimony plaintext or public commitments. */
export const TESTIMONY_PROHIBITED_FIELDS = Object.freeze([
  'actorId',
  'personId',
  'userId',
  'email',
  'phone',
  'ballotId',
  'ballotRef',
  'wallet',
  'walletAddress',
  'accountId',
  'customerId',
  'civicMeasure',
  'lensOutput',
  'subjectScore',
  'countryScore',
  'rank',
  'rating',
  'grade',
  'apy',
  'apr',
  'yield',
  'amountMinor',
  'quantityMinor',
] as const);

export type TestimonyProhibitedField = (typeof TESTIMONY_PROHIBITED_FIELDS)[number];

export type TestimonyCommitmentV1 = Readonly<{
  readonly schemaId: typeof TESTIMONY_COMMITMENT_SCHEMA;
  readonly partnerId: PartnerId;
  readonly monthBucket: MonthBucket;
  readonly regionIso3166_2: string;
  readonly categoryCode: string;
  /** SHA-256 hex over canonical partner ciphertext envelope (no witness fields). */
  readonly ciphertextDigest: string;
  readonly anchoredAtUtc: string | null;
}>;