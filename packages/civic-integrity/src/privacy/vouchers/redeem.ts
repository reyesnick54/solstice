import { createHash } from 'node:crypto';

import { civicRecordDigest } from '../../codec/hash.ts';
import type { BlindSkyReyVoucherV1, VoucherRedemptionRefusal } from './types.ts';

const spentSerials = new Set<string>();

export function resetVoucherLedgerForTest(): void {
  spentSerials.clear();
}

export type VoucherRedemptionResult =
  | { readonly ok: true; readonly creditedMinor: bigint; readonly spendDigest: string }
  | { readonly ok: false; readonly code: VoucherRedemptionRefusal };

export function redeemBlindSkyReyVoucher(input: {
  readonly voucher: BlindSkyReyVoucherV1;
  readonly settlementSignerSeed: Uint8Array;
}): VoucherRedemptionResult {
  const body = {
    denominationMinor: input.voucher.denominationMinor.toString(10),
    epochSettlementDigest: input.voucher.epochSettlementDigest,
    serialDigest: input.voucher.serialDigest,
  };
  const message = Buffer.from(civicRecordDigest('sunrey/civic/blind_skyrey_voucher/v1', body), 'hex');
  const expected = createHash('sha256').update(input.settlementSignerSeed).update(message).digest('hex');
  if (expected !== input.voucher.signatureHex) {
    return { ok: false, code: 'VOUCHER_SIGNATURE_INVALID' };
  }
  if (spentSerials.has(input.voucher.serialDigest)) {
    return { ok: false, code: 'VOUCHER_ALREADY_SPENT' };
  }
  spentSerials.add(input.voucher.serialDigest);
  const spendDigest = civicRecordDigest('sunrey/civic/blind_voucher_spent/v1', { serialDigest: input.voucher.serialDigest });
  return { ok: true, creditedMinor: input.voucher.denominationMinor, spendDigest };
}