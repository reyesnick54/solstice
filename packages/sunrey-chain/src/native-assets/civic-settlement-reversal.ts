/**
 * SkyRey civic settlement reversal (`CIVIC_SETTLEMENT_REVERSAL`) — wire format matches
 * `packages/sunrey-chain/rust/crates/native-assets/src/civic_settlement.rs`.
 */

import { encodeString, encodeU32, encodeU64 } from '../blocks/codec.ts';
import type { DistributionEntry, SettlementContribution } from './emit-epoch.ts';

export const CIVIC_SETTLEMENT_REVERSAL_TAG = 'CivicSettlementReversalV1' as const;
export const CIVIC_SETTLEMENT_REVERSAL_TAG_V2 = 'CivicSettlementReversalV2' as const;
export const CIVIC_SETTLEMENT_REVERSAL_OP = 'CIVIC_SETTLEMENT_REVERSAL' as const;
export const CIVIC_SETTLEMENT_REVERSAL_TX_VERSION = 1 as const;
export const CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2 = 2 as const;
export const SKYREY_CIVIC_SETTLEMENT_ISSUER = 'skyrey.civic.settlement.authority.development' as const;
export const SKYREY_CIVIC_SETTLEMENT_ISSUER_TESTNET = 'skyrey.civic.settlement.authority.testnet' as const;
export const SKYREY_CIVIC_SETTLEMENT_REVERSAL_POLICY =
  'skyrey.issuance.civic_settlement_reversal.v2' as const;
export const SKYREY_TESTNET_PARAMETER_SET_VERSION_V3 = 'skyrey.emission.params.testnet.v3' as const;

export type CivicSettlementReversalPayloadV1 = {
  readonly version: typeof CIVIC_SETTLEMENT_REVERSAL_TX_VERSION;
  readonly reversalId: string;
  readonly epoch: bigint;
  readonly reasonCode: string;
  readonly correctedDistribution: readonly DistributionEntry[];
  readonly settlementAuthority: typeof SKYREY_CIVIC_SETTLEMENT_ISSUER;
  readonly evidenceDigest: Uint8Array;
};

export type CivicSettlementReversalPayloadV2 = {
  readonly version: typeof CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2;
  readonly reversalId: string;
  readonly epoch: bigint;
  readonly reasonCode: string;
  readonly correctedSettlementContributions: readonly SettlementContribution[];
  readonly evidenceDigest: Uint8Array;
};

export type CivicSettlementReversalPayload =
  | CivicSettlementReversalPayloadV1
  | CivicSettlementReversalPayloadV2;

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

function decodeString(buf: Buffer, offset: { index: number }): string {
  const len = buf.readUInt32BE(offset.index);
  offset.index += 4;
  const slice = buf.subarray(offset.index, offset.index + len);
  offset.index += len;
  return slice.toString('utf8');
}

function decodeU32(buf: Buffer, offset: { index: number }): number {
  const value = buf.readUInt32BE(offset.index);
  offset.index += 4;
  return value;
}

function decodeU64(buf: Buffer, offset: { index: number }): bigint {
  const value = buf.readBigUInt64BE(offset.index);
  offset.index += 8;
  return value;
}

function decodeU128(buf: Buffer, offset: { index: number }): bigint {
  const hi = buf.readBigUInt64BE(offset.index);
  const lo = buf.readBigUInt64BE(offset.index + 8);
  offset.index += 16;
  return (hi << 64n) | lo;
}

function decodeBytes(buf: Buffer, offset: { index: number }): Buffer {
  const len = decodeU32(buf, offset);
  const slice = buf.subarray(offset.index, offset.index + len);
  offset.index += len;
  return slice;
}

export function encodeCivicSettlementReversalPrefix(payload: CivicSettlementReversalPayload): Buffer {
  const isV2 = payload.version === CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2;
  const tag = isV2 ? CIVIC_SETTLEMENT_REVERSAL_TAG_V2 : CIVIC_SETTLEMENT_REVERSAL_TAG;
  const parts: Buffer[] = [
    encodeString(tag),
    encodeU32(payload.version),
    encodeString(CIVIC_SETTLEMENT_REVERSAL_OP),
    encodeU64(payload.epoch),
    encodeString(payload.reversalId),
    encodeString(payload.reasonCode),
  ];
  if (isV2) {
    parts.push(encodeU32(payload.correctedSettlementContributions.length));
    for (const row of payload.correctedSettlementContributions) {
      parts.push(encodeString(row.epochPseudonym), encodeU128(row.deltaRMinor));
    }
  } else {
    parts.push(encodeU32(payload.correctedDistribution.length));
    for (const row of payload.correctedDistribution) {
      parts.push(encodeString(row.recipient), encodeU128(row.quantity));
    }
  }
  return Buffer.concat(parts);
}

export function encodeCivicSettlementReversalPayload(payload: CivicSettlementReversalPayload): Buffer {
  const parts = [encodeCivicSettlementReversalPrefix(payload)];
  if (payload.version === CIVIC_SETTLEMENT_REVERSAL_TX_VERSION) {
    parts.push(encodeString(payload.settlementAuthority));
  }
  if (payload.evidenceDigest.length !== 32) {
    throw new TypeError('evidenceDigest must be 32 bytes');
  }
  parts.push(encodeBytes(payload.evidenceDigest));
  return Buffer.concat(parts);
}

export type CivicSettlementReversalDecodeResult = {
  readonly payload: CivicSettlementReversalPayload;
  readonly trailer: Buffer;
};

export function decodeCivicSettlementReversalWithTrailer(bytes: Buffer): CivicSettlementReversalDecodeResult {
  const offset = { index: 0 };
  const tag = decodeString(bytes, offset);
  const version = decodeU32(bytes, offset);
  if (
    (tag !== CIVIC_SETTLEMENT_REVERSAL_TAG && tag !== CIVIC_SETTLEMENT_REVERSAL_TAG_V2) ||
    (tag === CIVIC_SETTLEMENT_REVERSAL_TAG && version !== CIVIC_SETTLEMENT_REVERSAL_TX_VERSION) ||
    (tag === CIVIC_SETTLEMENT_REVERSAL_TAG_V2 && version !== CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2)
  ) {
    throw new TypeError('invalid civic settlement reversal tag/version');
  }
  const op = decodeString(bytes, offset);
  if (op !== CIVIC_SETTLEMENT_REVERSAL_OP) {
    throw new TypeError('invalid civic settlement reversal op');
  }
  const epoch = decodeU64(bytes, offset);
  const reversalId = decodeString(bytes, offset);
  const reasonCode = decodeString(bytes, offset);
  const count = decodeU32(bytes, offset);
  const isV2 = tag === CIVIC_SETTLEMENT_REVERSAL_TAG_V2;
  if (isV2) {
    const correctedSettlementContributions: SettlementContribution[] = [];
    for (let i = 0; i < count; i += 1) {
      correctedSettlementContributions.push({
        epochPseudonym: decodeString(bytes, offset),
        deltaRMinor: decodeU128(bytes, offset),
      });
    }
    const evidenceDigest = decodeBytes(bytes, offset);
    if (evidenceDigest.length !== 32) {
      throw new TypeError('evidenceDigest must be 32 bytes');
    }
    const trailer = bytes.subarray(offset.index);
    return {
      payload: {
        version: CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2,
        reversalId,
        epoch,
        reasonCode,
        correctedSettlementContributions: Object.freeze(correctedSettlementContributions),
        evidenceDigest: new Uint8Array(evidenceDigest),
      },
      trailer,
    };
  }
  const correctedDistribution: DistributionEntry[] = [];
  for (let i = 0; i < count; i += 1) {
    correctedDistribution.push({
      recipient: decodeString(bytes, offset),
      quantity: decodeU128(bytes, offset),
    });
  }
  const settlementAuthority = decodeString(bytes, offset);
  const evidenceDigest = decodeBytes(bytes, offset);
  if (evidenceDigest.length !== 32) {
    throw new TypeError('evidenceDigest must be 32 bytes');
  }
  const trailer = bytes.subarray(offset.index);
  return {
    payload: {
      version: CIVIC_SETTLEMENT_REVERSAL_TX_VERSION,
      reversalId,
      epoch,
      reasonCode,
      correctedDistribution: Object.freeze(correctedDistribution),
      settlementAuthority: settlementAuthority as typeof SKYREY_CIVIC_SETTLEMENT_ISSUER,
      evidenceDigest: new Uint8Array(evidenceDigest),
    },
    trailer,
  };
}

export type CivicSettlementReversalValidationResult =
  | { readonly ok: true; readonly encoded: Buffer }
  | { readonly ok: false; readonly code: string };

export function validateCivicSettlementReversalPayload(
  payload: CivicSettlementReversalPayload,
): CivicSettlementReversalValidationResult {
  if (!payload.reversalId || !payload.reasonCode) {
    return { ok: false, code: 'STATELESS_INVALID' };
  }
  if (payload.evidenceDigest.length !== 32 || payload.evidenceDigest.every((b) => b === 0)) {
    return { ok: false, code: 'STATELESS_INVALID' };
  }
  if (payload.version === CIVIC_SETTLEMENT_REVERSAL_TX_VERSION_V2) {
    if (payload.correctedSettlementContributions.length === 0) {
      return { ok: false, code: 'STATELESS_INVALID' };
    }
    const seen = new Set<string>();
    for (const row of payload.correctedSettlementContributions) {
      if (!row.epochPseudonym || row.deltaRMinor <= 0n) {
        return { ok: false, code: 'STATELESS_INVALID' };
      }
      if (seen.has(row.epochPseudonym)) {
        return { ok: false, code: 'STATELESS_INVALID' };
      }
      seen.add(row.epochPseudonym);
    }
  } else if (payload.version === CIVIC_SETTLEMENT_REVERSAL_TX_VERSION) {
    if (payload.settlementAuthority !== SKYREY_CIVIC_SETTLEMENT_ISSUER) {
      return { ok: false, code: 'UNAUTHORIZED_CIVIC_SETTLEMENT' };
    }
    const seen = new Set<string>();
    for (const row of payload.correctedDistribution) {
      if (!row.recipient || row.quantity <= 0n) {
        return { ok: false, code: 'STATELESS_INVALID' };
      }
      if (seen.has(row.recipient)) {
        return { ok: false, code: 'STATELESS_INVALID' };
      }
      seen.add(row.recipient);
    }
  } else {
    return { ok: false, code: 'SCHEMA_INVALID' };
  }
  return { ok: true, encoded: encodeCivicSettlementReversalPayload(payload) };
}