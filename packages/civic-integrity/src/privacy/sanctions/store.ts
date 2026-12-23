/**
 * Pseudonymous misconduct sanctions (P7.7). Effects apply to recordPseudonym only.
 * No issuer callback and no link to natural identity.
 */
import { civicRecordDigest } from '../../codec/hash.ts';

export type RecordPseudonymSanctionKind = 'LEVEL_RESET' | 'EXCLUDE_ASSIGNMENT';

export type RecordPseudonymSanctionV1 = Readonly<{
  readonly schemaVersion: 'cip.record_pseudonym_sanction.v1';
  readonly recordPseudonym: string;
  readonly kind: RecordPseudonymSanctionKind;
  readonly excludeEpochs: number;
  readonly effectiveFromEpochId: string;
  readonly sanctionDigest: string;
}>;

const sealed: RecordPseudonymSanctionV1[] = [];

export function applyRecordPseudonymSanction(input: {
  readonly recordPseudonym: string;
  readonly kind: RecordPseudonymSanctionKind;
  readonly excludeEpochs: number;
  readonly effectiveFromEpochId: string;
}): RecordPseudonymSanctionV1 {
  const sanctionDigest = civicRecordDigest('sunrey/civic/record_pseudonym_sanction/v1', {
    ...input,
    excludeEpochs: String(input.excludeEpochs),
  });
  const row = Object.freeze({ schemaVersion: 'cip.record_pseudonym_sanction.v1' as const, ...input, sanctionDigest });
  sealed.push(row);
  return row;
}

export function sanctionsForTest(): readonly RecordPseudonymSanctionV1[] {
  return Object.freeze([...sealed]);
}

export function resetSanctionsForTest(): void {
  sealed.length = 0;
}

export function recordPseudonymSanctioned(recordPseudonym: string, epochId: string): boolean {
  for (const s of sealed) {
    if (s.recordPseudonym !== recordPseudonym || epochId < s.effectiveFromEpochId) {
      continue;
    }
    if (s.kind === 'EXCLUDE_ASSIGNMENT') {
      return true;
    }
  }
  return false;
}

export function recordPseudonymLevelResetSanction(recordPseudonym: string, epochId: string): RecordPseudonymSanctionV1 | undefined {
  return sealed.find(
    (s) => s.recordPseudonym === recordPseudonym && s.kind === 'LEVEL_RESET' && epochId >= s.effectiveFromEpochId,
  );
}

/** Types and persisted fields an issuer may observe — must not include pseudonym lookup hooks. */
export const ISSUER_OBSERVABLE_STORE_FIELDS = Object.freeze([
  'issuerId',
  'tier',
  'validFromWeek',
  'validUntilWeek',
  'proverCommitmentHex',
  'issuerKeyFingerprint',
  'suiteId',
  'signatureHex',
  'credentialDigest',
] as const);