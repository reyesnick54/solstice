import { createHash } from 'node:crypto';

import { civicDomainDigest, civicRecordDigest } from '../../codec/hash.ts';
import { encodeString } from '@solstice/sunrey-chain/blocks';
import type { SettlementContribution } from '../../verification/settlement.ts';
import type { BlindSkyReyVoucherV1 } from './types.ts';

export type VoucherIssueInput = Readonly<{
  readonly epochId: string;
  readonly settlementDigest: string;
  readonly contribution: SettlementContribution;
  readonly settlementSignerSeed: Uint8Array;
  readonly holderBlindingFactor: Uint8Array;
}>;

/**
 * Issue a blind voucher for settled work without recording epochPseudonym → payout address (P7.6).
 * The serial digest mixes the blinding factor so observers cannot link to the verifier registration.
 */
export function issueBlindSkyReyVoucher(input: VoucherIssueInput): BlindSkyReyVoucherV1 {
  if (input.contribution.deltaRMinor <= 0n) {
    throw new RangeError('voucher requires positive settlement work');
  }
  const serialDigest = civicDomainDigest(
    'sunrey/civic/blind_voucher_serial/v1',
    Buffer.concat([encodeString(input.epochId), input.holderBlindingFactor]),
  );
  const body = {
    denominationMinor: input.contribution.deltaRMinor.toString(10),
    epochSettlementDigest: input.settlementDigest,
    serialDigest,
  };
  const message = Buffer.from(civicRecordDigest('sunrey/civic/blind_skyrey_voucher/v1', body), 'hex');
  const signatureHex = createHmacSignature(input.settlementSignerSeed, message);
  return Object.freeze({
    schemaVersion: 'cip.blind_skyrey_voucher.v1',
    denominationMinor: input.contribution.deltaRMinor,
    epochSettlementDigest: input.settlementDigest,
    serialDigest,
    signatureHex,
  });
}

function createHmacSignature(seed: Uint8Array, message: Buffer): string {
  return createHash('sha256').update(seed).update(message).digest('hex');
}