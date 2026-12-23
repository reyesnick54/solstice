import { civicRecordDigest } from '../../codec/hash.ts';
import type { BlindSkyReyVoucherV1 } from './types.ts';

export type BlindVoucherDenominationCountV1 = Readonly<{
  readonly denominationMinor: string;
  readonly count: number;
}>;

export type BlindVoucherIssuanceManifestV1 = Readonly<{
  readonly schemaVersion: 'cip.blind_voucher_issuance_manifest.v1';
  readonly epochSettlementDigest: string;
  readonly denominationCounts: readonly BlindVoucherDenominationCountV1[];
  readonly manifestDigest: string;
}>;

function denominationCountsFromVouchers(
  vouchers: readonly BlindSkyReyVoucherV1[],
): readonly BlindVoucherDenominationCountV1[] {
  const tallies = new Map<string, number>();
  for (const voucher of vouchers) {
    const key = voucher.denominationMinor.toString(10);
    tallies.set(key, (tallies.get(key) ?? 0) + 1);
  }
  return Object.freeze(
    [...tallies.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([denominationMinor, count]) => Object.freeze({ denominationMinor, count })),
  );
}

/** Canonical digest carried on-chain by EMIT_EPOCH v3 (count per denomination, no serials). */
export function buildBlindVoucherIssuanceManifestV1(input: {
  readonly epochSettlementDigest: string;
  readonly vouchers: readonly BlindSkyReyVoucherV1[];
}): BlindVoucherIssuanceManifestV1 {
  const denominationCounts = denominationCountsFromVouchers(input.vouchers);
  const body = {
    schemaVersion: 'cip.blind_voucher_issuance_manifest.v1' as const,
    epochSettlementDigest: input.epochSettlementDigest,
    denominationCounts,
  };
  return Object.freeze({
    ...body,
    manifestDigest: civicRecordDigest('sunrey/civic/blind_voucher_issuance_manifest/v1', body),
  });
}