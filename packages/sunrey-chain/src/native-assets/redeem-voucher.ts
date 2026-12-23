/**
 * Blind SkyRey voucher redemption transaction builder (`NATIVE_ASSET_REDEEM_VOUCHER`).
 * Wire format must match `packages/sunrey-chain/rust/crates/native-assets/src/redeem_voucher.rs`.
 */

import { encodeString, encodeU32, encodeU64 } from '../blocks/codec.ts';
import { validateAsciiEpochLabel } from './wise.ts';

export const REDEEM_VOUCHER_PAYLOAD_TAG = 'NativeAssetRedeemVoucherV1' as const;
export const REDEEM_VOUCHER_TX_VERSION = 1 as const;
export const NATIVE_ASSET_REDEEM_VOUCHER_OP = 'NATIVE_ASSET_REDEEM_VOUCHER' as const;

export type RedeemVoucherPayload = {
  readonly version: number;
  readonly epoch: bigint;
  readonly denominationMinor: bigint;
  readonly serialDigest: Uint8Array;
  readonly signatureHex: string;
  readonly recipient: string;
};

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

export function encodeRedeemVoucherPayload(payload: RedeemVoucherPayload): Buffer {
  return Buffer.concat([
    encodeString(REDEEM_VOUCHER_PAYLOAD_TAG),
    encodeU32(payload.version),
    encodeString(NATIVE_ASSET_REDEEM_VOUCHER_OP),
    encodeU64(payload.epoch),
    encodeU128(payload.denominationMinor),
    encodeBytes(payload.serialDigest),
    encodeString(payload.signatureHex),
    encodeString(payload.recipient),
  ]);
}

export type RedeemVoucherValidationResult =
  | { readonly ok: true; readonly encoded: Buffer }
  | { readonly ok: false; readonly code: string };

export function validateRedeemVoucherPayload(payload: RedeemVoucherPayload): RedeemVoucherValidationResult {
  if (payload.version !== REDEEM_VOUCHER_TX_VERSION) {
    return { ok: false, code: 'SCHEMA_INVALID' };
  }
  if (payload.epoch < 1n) {
    return { ok: false, code: 'STATELESS_INVALID' };
  }
  if (payload.denominationMinor <= 0n) {
    return { ok: false, code: 'STATELESS_INVALID' };
  }
  if (payload.serialDigest.length !== 32) {
    return { ok: false, code: 'SCHEMA_INVALID' };
  }
  if (payload.signatureHex.length !== 64 || !/^[0-9a-f]+$/.test(payload.signatureHex)) {
    return { ok: false, code: 'STATELESS_INVALID' };
  }
  try {
    validateAsciiEpochLabel(payload.recipient);
  } catch {
    return { ok: false, code: 'STATELESS_INVALID' };
  }
  if (!payload.recipient) {
    return { ok: false, code: 'STATELESS_INVALID' };
  }
  return { ok: true, encoded: encodeRedeemVoucherPayload(payload) };
}