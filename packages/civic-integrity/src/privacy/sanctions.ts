/**
 * Pseudonymous misconduct sanctions (P7.7). A sanction attaches to a recordPseudonym inside the sealed
 * store and is never resolved by asking an issuer who the verifier is.
 */

import { civicRecordDigest } from '../codec/hash.ts';

export type RecordPseudonymSanctionKind = 'LEVEL_RESET' | 'EXCLUDE_ASSIGNMENT';

export type RecordPseudonymSanctionV1 = Readonly<{
  readonly schemaVersion: 'cip.record_pseudonym_sanction.v1';
  readonly recordPseudonym: string;
  readonly kind: RecordPseudonymSanctionKind;
  /** EXCLUDE_ASSIGNMENT lasts this many epochs from effectiveFromEpochIndex. */
  readonly excludeEpochs: number;
  readonly effectiveFromEpochIndex: number;
  readonly reasonCode: string;
  readonly sanctionDigest: string;
}>;

/** Append-only sanction store; one instance per deployment, held with the sealed track-record store. */
export class RecordPseudonymSanctionStore {
  private readonly rows: RecordPseudonymSanctionV1[] = [];

  apply(input: {
    readonly recordPseudonym: string;
    readonly kind: RecordPseudonymSanctionKind;
    readonly excludeEpochs: number;
    readonly effectiveFromEpochIndex: number;
    readonly reasonCode: string;
  }): RecordPseudonymSanctionV1 {
    if (!Number.isInteger(input.excludeEpochs) || input.excludeEpochs < 0) {
      throw new RangeError('excludeEpochs must be a non-negative integer');
    }
    const prev = this.rows.length === 0 ? '0'.repeat(64) : this.rows[this.rows.length - 1]!.sanctionDigest;
    const sanctionDigest = civicRecordDigest('sunrey/civic/record_pseudonym_sanction/v1', {
      ...input,
      excludeEpochs: String(input.excludeEpochs),
      effectiveFromEpochIndex: String(input.effectiveFromEpochIndex),
      prev,
    });
    const row = Object.freeze({ schemaVersion: 'cip.record_pseudonym_sanction.v1' as const, ...input, sanctionDigest });
    this.rows.push(row);
    return row;
  }

  /** True when an exclusion covers this epoch. */
  excludedFromAssignment(recordPseudonym: string, epochIndex: number): boolean {
    return this.rows.some(
      (s) =>
        s.recordPseudonym === recordPseudonym &&
        s.kind === 'EXCLUDE_ASSIGNMENT' &&
        epochIndex >= s.effectiveFromEpochIndex &&
        epochIndex < s.effectiveFromEpochIndex + s.excludeEpochs,
    );
  }

  /** Latest level reset at or before this epoch, if any (the track-record store zeroes counters from it). */
  levelResetAt(recordPseudonym: string, epochIndex: number): RecordPseudonymSanctionV1 | undefined {
    return [...this.rows]
      .reverse()
      .find((s) => s.recordPseudonym === recordPseudonym && s.kind === 'LEVEL_RESET' && epochIndex >= s.effectiveFromEpochIndex);
  }

  entries(): readonly RecordPseudonymSanctionV1[] {
    return Object.freeze([...this.rows]);
  }
}
