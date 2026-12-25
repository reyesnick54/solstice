import { commitCanonical } from '@solstice/sunrey-chain';

import { civicDomainDigest } from '../codec/hash.ts';

import { assertNoTestimonyProhibitedFields } from './prohibited-fields.ts';
import { TESTIMONY_LOG_LEAF_DOMAIN } from './transparency-log-domains.ts';

/** Fixed testimony log entry kinds (digests and codes only; no content). */
export const TESTIMONY_LOG_ENTRY_KINDS = [
  'INTAKE_DECISION',
  'PACKAGE_STORED',
  'BATCH_ANCHORED',
  'CUSTODIAN_SET_CHANGED',
  'CEREMONY_STEP',
  'SHARE_ROTATION',
  'DECRYPTION_REQUEST',
  'CUSTODIAN_DECISION',
  'AGGREGATION_RUN',
  'AGGREGATE_RELEASE',
  'WITHDRAWAL',
  'HOLD',
  'DESTRUCTION_ATTESTATION',
  'TOMBSTONE',
] as const;

export type TestimonyLogEntryKind = (typeof TESTIMONY_LOG_ENTRY_KINDS)[number];

export type TestimonyLogEntry = Readonly<{
  readonly kind: TestimonyLogEntryKind;
  readonly entryId: string;
  readonly recordedAtUtc: string;
  readonly partnerId?: string;
  readonly commitmentDigest?: string;
  readonly custodianSetId?: string;
  readonly custodianSetVersion?: string;
  readonly monthBucket?: string;
  readonly adminRegionIso3166_2?: string;
  readonly batchAnchorPurpose?: string;
  readonly requestDigest?: string;
  readonly aggregationRunId?: string;
  readonly releaseDigest?: string;
  readonly attestationDigest?: string;
  readonly decisionCode?: string;
  readonly ceremonyStepCode?: string;
}>;

export function encodeTestimonyLogEntry(entry: TestimonyLogEntry): Buffer {
  assertNoTestimonyProhibitedFields(entry);
  if (!TESTIMONY_LOG_ENTRY_KINDS.includes(entry.kind)) {
    throw new TypeError(`unknown testimony log entry kind ${entry.kind}`);
  }
  if (entry.adminRegionIso3166_2 !== undefined && !/^ISO3166-2:[A-Z]{2}(-[A-Z0-9]{1,3})?$/.test(entry.adminRegionIso3166_2)) {
    throw new TypeError('adminRegionIso3166_2 must be first-level ISO 3166-2 tag');
  }
  return Buffer.from(commitCanonical(entry), 'utf8');
}

export function digestTestimonyLogEntry(entry: TestimonyLogEntry): string {
  const bytes = encodeTestimonyLogEntry(entry);
  return civicDomainDigest(TESTIMONY_LOG_LEAF_DOMAIN, bytes);
}

/** Partner-visible reference without other partners' ids (export filter uses this shape). */
export function entryReferencesPartner(entry: TestimonyLogEntry, partnerId: string): boolean {
  if (entry.partnerId === partnerId) {
    return true;
  }
  return false;
}

export function testimonyLogEntryForEvidenceVault(entry: TestimonyLogEntry): Record<string, unknown> {
  const digest = digestTestimonyLogEntry(entry);
  return Object.freeze({
    schema: 'sunrey.civic_integrity.testimony_log_entry.v1',
    entryDigest: digest,
    kind: entry.kind,
    entryId: entry.entryId,
    recordedAtUtc: entry.recordedAtUtc,
    partnerId: entry.partnerId,
    commitmentDigest: entry.commitmentDigest,
    custodianSetId: entry.custodianSetId,
    monthBucket: entry.monthBucket,
    requestDigest: entry.requestDigest,
    aggregationRunId: entry.aggregationRunId,
    canonical: commitCanonical(entry),
  });
}