/**
 * Blind SkyRey voucher redemption transaction builder (`NATIVE_ASSET_REDEEM_VOUCHER`, payload V2).
 * Wire format must match `packages/sunrey-chain/rust/crates/native-assets/src/redeem_voucher.rs`.
 *
 * A voucher is an RFC 9474 (RSABSSA-SHA384-PSS-Randomized) signature over a prepared voucher message
 * (packages/civic-integrity/src/privacy/vouchers.ts). The redemption carries the epoch voucher key and the
 * settlement authority's certificate over it; consensus verifies both and spends the serial once.
 * V1 (a fixed-seed SHA-256 value) was forgeable and is rejected on chain.
 */

import { domainPayload, encodeString, encodeU32, encodeU64 } from '../blocks/codec.ts';
import { createHash } from 'node:crypto';
import { validateAsciiEpochLabel } from './wise.ts';

export const REDEEM_VOUCHER_PAYLOAD_TAG = 'NativeAssetRedeemVoucherV2' as const;
export const REDEEM_VOUCHER_TX_VERSION = 2 as const;
export const NATIVE_ASSET_REDEEM_VOUCHER_OP = 'NATIVE_ASSET_REDEEM_VOUCHER' as const;
export const VOUCHER_KEY_CERTIFICATE_DOMAIN = 'sunrey/skyrey/voucher_key_certificate/v1' as const;

export type RedeemVoucherPayload = {
  readonly version: number;
  readonly epoch: bigint;
  readonly denominationMinor: bigint;
  /** RFC 9474 prepared message bytes (32-byte randomizer ‖ voucher message). */
  readonly prepared: Uint8Array;
  /** Finalized RSASSA-PSS (SHA-384) signature over `prepared`. */
  readonly signature: Uint8Array;
  /** SubjectPublicKeyInfo DER of the epoch voucher key for this denomination. */
  readonly voucherKeySpkiDer: Uint8Array;
  /** Settlement-authority signature over voucherKeyCertificateMessage(epoch, denomination, spki). */
  readonly keyCertificateSignature: Uint8Array;
  readonly recipient: string;
};

function encodeU128(value: bigint): Buffer {
  const out = Buffer.alloc(16);
  out.writeBigUInt64BE(value >> 64n);
  out.writeBigUInt64BE(value & ((1n << 64n) - 1n), 8);
  return out;
}

function encodeBytes(value: Uint8Array): Buffer {
  return Buffer.concat([encodeU32(value.length), Buffer.from(value)]);
}

/** SHA-256(domain ‖ u64 epoch ‖ u128 denomination ‖ bytes spki): what the settlement authority signs. */
export function voucherKeyCertificateMessage(epoch: bigint, denominationMinor: bigint, spkiDer: Uint8Array): Buffer {
  const payload = Buffer.concat([encodeU64(epoch), encodeU128(denominationMinor), encodeBytes(spkiDer)]);
  return createHash('sha256').update(domainPayload(VOUCHER_KEY_CERTIFICATE_DOMAIN, payload)).digest();
}

export function encodeRedeemVoucherPayload(payload: RedeemVoucherPayload): Buffer {
  return Buffer.concat([
    encodeString(REDEEM_VOUCHER_PAYLOAD_TAG),
    encodeU32(payload.version),
    encodeString(NATIVE_ASSET_REDEEM_VOUCHER_OP),
    encodeU64(payload.epoch),
    encodeU128(payload.denominationMinor),
    encodeBytes(payload.prepared),
    encodeBytes(payload.signature),
    encodeBytes(payload.voucherKeySpkiDer),
    encodeBytes(payload.keyCertificateSignature),
    encodeString(payload.recipient),
  ]);
}

export type RedeemVoucherValidationResult =
  | { readonly ok: true; readonly encoded: Buffer }
  | { readonly ok: false; readonly code: string };

export function validateRedeemVoucherPayload(payload: RedeemVoucherPayload): RedeemVoucherValidationResult {
  if (payload.version !== REDEEM_VOUCHER_TX_VERSION) return { ok: false, code: 'SCHEMA_INVALID' };
  if (payload.epoch < 1n) return { ok: false, code: 'STATELESS_INVALID' };
  const d = payload.denominationMinor;
  if (d <= 0n || (d & (d - 1n)) !== 0n) return { ok: false, code: 'STATELESS_INVALID' };
  if (payload.prepared.length <= 32 || payload.signature.length < 256 || payload.voucherKeySpkiDer.length === 0) {
    return { ok: false, code: 'STATELESS_INVALID' };
  }
  if (payload.keyCertificateSignature.length === 0) return { ok: false, code: 'STATELESS_INVALID' };
  try {
    validateAsciiEpochLabel(payload.recipient);
  } catch {
    return { ok: false, code: 'STATELESS_INVALID' };
  }
  if (!payload.recipient) return { ok: false, code: 'STATELESS_INVALID' };
  return { ok: true, encoded: encodeRedeemVoucherPayload(payload) };
}
