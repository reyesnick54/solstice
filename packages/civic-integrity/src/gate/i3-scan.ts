import { CIVIC_GRAPH_FIELD_DENYLIST, CIVIC_POLITICAL_DATA_FIELD_DENYLIST } from '../graph/denylist.ts';

const I3_TRACE_FORBIDDEN = Object.freeze([
  'verifierPseudonym',
  'ballot',
  'ballotCommitment',
  'ballotReveal',
  'nullifier',
  'nullifierDigest',
  'claimNullifier',
] as const);

const IDENTITY_FIELDS = Object.freeze([
  'actorId',
  'personId',
  'userId',
  'humanId',
  'identityId',
  'sunreyIdentity',
  'customerId',
  'principalId',
  'identityRef',
  'accountId',
  'kycId',
  'email',
  'phone',
  'deviceId',
  'walletAddress',
  'wallet',
  'name',
  'fullName',
  'legalName',
] as const);

const WORK_PACKAGE_DENY = new Set<string>([
  ...CIVIC_POLITICAL_DATA_FIELD_DENYLIST,
  ...CIVIC_GRAPH_FIELD_DENYLIST,
  ...IDENTITY_FIELDS,
]);

const MEASURE_TRACE_DENY = new Set<string>([...WORK_PACKAGE_DENY, ...I3_TRACE_FORBIDDEN]);

/** Runtime scan for I3 — work-package records must not carry identity linkage fields. */
export function workPackagePassesI3(records: readonly Record<string, unknown>[]): boolean {
  return recordsPassDenylist(records, WORK_PACKAGE_DENY);
}

/**
 * Measure trace payloads must not carry ballot/nullifier linkage fields (I3);
 * gate work packages may include those fields for verification.
 */
export function measureTracePassesI3(records: readonly Record<string, unknown>[]): boolean {
  return recordsPassDenylist(records, MEASURE_TRACE_DENY);
}

function recordsPassDenylist(records: readonly Record<string, unknown>[], deny: ReadonlySet<string>): boolean {
  for (const record of records) {
    if (!scanRecord(record, deny)) {
      return false;
    }
  }
  return true;
}

function scanRecord(value: unknown, deny: ReadonlySet<string>): boolean {
  if (value === null || typeof value !== 'object') {
    return true;
  }
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (!scanRecord(entry, deny)) {
        return false;
      }
    }
    return true;
  }
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (deny.has(key)) {
      return false;
    }
    if (!scanRecord(nested, deny)) {
      return false;
    }
  }
  return true;
}