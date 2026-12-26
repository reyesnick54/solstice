/**
 * Automated re-identification checks for Wave 7 tokens/vouchers/DP releases and Wave 10 releases.
 */

import { civicRecordDigest } from '../codec/hash.ts';

export type ReidentificationVectorId =
  | 'timing_linkage'
  | 'amount_differencing'
  | 'voucher_identity_map';

export type ReidentificationAttemptV1 = Readonly<{
  readonly vector: ReidentificationVectorId;
  readonly success: boolean;
  readonly detail: string;
}>;

export type ParticipationRegistrationLeak = Readonly<{
  readonly epochPseudonym: string;
  readonly personHandle: string;
  readonly registeredAtUtc: string;
  readonly tokenIssuedAtUtc: string;
}>;

export type DpReleaseLeak = Readonly<{
  readonly releaseId: string;
  readonly cellKey: string;
  readonly noisyCount: number;
  readonly adjacentNoiseDelta: number;
}>;

export type VoucherIdentityLeak = Readonly<{
  readonly voucherDigest: string;
  readonly personHandle: string;
}>;

export type ReidentificationSuiteInput = Readonly<{
  readonly participationLeaks?: readonly ParticipationRegistrationLeak[];
  readonly dpLeaks?: readonly DpReleaseLeak[];
  readonly voucherLeaks?: readonly VoucherIdentityLeak[];
}>;

function timingLinkage(records: readonly ParticipationRegistrationLeak[]): ReidentificationAttemptV1[] {
  const attempts: ReidentificationAttemptV1[] = [];
  for (const row of records) {
    const success = row.registeredAtUtc === row.tokenIssuedAtUtc;
    attempts.push(
      Object.freeze({
        vector: 'timing_linkage',
        success,
        detail: success
          ? `epochPseudonym=${row.epochPseudonym} linked via identical timestamps`
          : `no timing link for ${row.epochPseudonym}`,
      }),
    );
  }
  return attempts;
}

function amountDifferencing(releases: readonly DpReleaseLeak[]): ReidentificationAttemptV1[] {
  const attempts: ReidentificationAttemptV1[] = [];
  const byCell = new Map<string, DpReleaseLeak[]>();
  for (const r of releases) {
    const bucket = byCell.get(r.cellKey) ?? [];
    bucket.push(r);
    byCell.set(r.cellKey, bucket);
  }
  for (const [cellKey, rows] of byCell) {
    if (rows.length < 2) continue;
    const sorted = [...rows].sort((a, b) => a.releaseId.localeCompare(b.releaseId));
    for (let i = 1; i < sorted.length; i += 1) {
      const prev = sorted[i - 1]!;
      const cur = sorted[i]!;
      const success = Math.abs(cur.noisyCount - prev.noisyCount) === cur.adjacentNoiseDelta;
      attempts.push(
        Object.freeze({
          vector: 'amount_differencing',
          success,
          detail: success
            ? `cell=${cellKey} exact count recovered between ${prev.releaseId} and ${cur.releaseId}`
            : `no exact recovery for cell=${cellKey}`,
        }),
      );
    }
  }
  return attempts;
}

function voucherLinkage(rows: readonly VoucherIdentityLeak[]): ReidentificationAttemptV1[] {
  return rows.map((row) =>
    Object.freeze({
      vector: 'voucher_identity_map',
      success: row.personHandle.length > 0,
      detail: `voucher=${row.voucherDigest}`,
    }),
  );
}

export function runReidentificationSuite(input: ReidentificationSuiteInput = {}): readonly ReidentificationAttemptV1[] {
  const attempts = [
    ...timingLinkage(input.participationLeaks ?? []),
    ...amountDifferencing(input.dpLeaks ?? []),
    ...voucherLinkage(input.voucherLeaks ?? []),
  ];
  return Object.freeze(attempts);
}

export function reidentificationSuiteDigest(attempts: readonly ReidentificationAttemptV1[]): string {
  return civicRecordDigest('sunrey/civic/reidentification_suite/v1', {
    attempts: attempts.map((a) => ({ vector: a.vector, success: a.success, detail: a.detail })),
  });
}