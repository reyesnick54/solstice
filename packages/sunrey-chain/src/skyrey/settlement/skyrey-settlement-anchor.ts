/**
 * `SkyReySettlementAnchorV1` wire encoder — matches `skyrey_settlement.rs`.
 */

import { encodeString, encodeU32, encodeU64 } from '../../blocks/codec.ts';
import type { WithoutI1ForbiddenFieldNames } from '../emission/i1-type-guard.ts';

export const SETTLEMENT_ANCHOR_TAG = 'SkyReySettlementAnchorV1' as const;

export type SettlementContribution = {
  readonly epochPseudonym: string;
  readonly deltaRMinor: bigint;
};

export type PseudonymAddressMapping = {
  readonly epochPseudonym: string;
  readonly testnetAddress: string;
};

export type SkyReySettlementAnchorPayload = WithoutI1ForbiddenFieldNames<{
  readonly settlementEpoch: bigint;
  readonly settlementId: string;
  readonly recordedAtUtc: string;
  readonly emissionRecordDigest: Uint8Array;
  readonly parameterSetVersion: string;
  readonly contributions: readonly SettlementContribution[];
  readonly mappings: readonly PseudonymAddressMapping[];
}>;

function encodeU128(value: bigint): Buffer {
  const out = Buffer.alloc(16);
  const hi = value >> 64n;
  const lo = value & ((1n << 64n) - 1n);
  out.writeBigUInt64BE(hi);
  out.writeBigUInt64BE(lo, 8);
  return out;
}

function encodeBytes(value: Uint8Array): Buffer {
  return Buffer.concat([encodeU32(value.length), Buffer.from(value)]);
}

export function encodeSkyReySettlementAnchorPayload(payload: SkyReySettlementAnchorPayload): Buffer {
  const parts: Buffer[] = [
    encodeString(SETTLEMENT_ANCHOR_TAG),
    encodeU64(payload.settlementEpoch),
    encodeString(payload.settlementId),
    encodeString(payload.recordedAtUtc),
    encodeBytes(payload.emissionRecordDigest),
    encodeString(payload.parameterSetVersion),
    encodeU32(payload.contributions.length),
  ];
  for (const row of payload.contributions) {
    parts.push(encodeString(row.epochPseudonym), encodeU128(row.deltaRMinor));
  }
  parts.push(encodeU32(payload.mappings.length));
  for (const row of payload.mappings) {
    parts.push(encodeString(row.epochPseudonym), encodeString(row.testnetAddress));
  }
  return Buffer.concat(parts);
}