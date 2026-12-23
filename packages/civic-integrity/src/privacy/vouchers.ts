/**
 * Wave 7 blind reward vouchers (algorithm A12; P7.5 issuance, P7.6 redemption off chain).
 *
 * Each epoch pseudonym's emission share becomes standard power-of-two denominations. For every voucher
 * the holder picks a random 32-byte serial, blinds it under the epoch's key for that denomination
 * (RFC 9474 via @solstice/security/blind-rsa) and the voucher authority signs without seeing the serial.
 * Redemption verifies the signature, the epoch and the denomination, and spends the serial once.
 *
 * The authority learns: an epoch pseudonym, its share and the blinded messages. A redeemer reveals: the
 * epoch, the denomination, the serial and a recipient. Standard denominations and blinding mean a
 * redemption cannot be matched to an issuance better than by its epoch and denomination; redemption
 * timing and address reuse can still link and are documented residual risks.
 *
 * On chain (testnet), EMIT_EPOCH v3 funds a per-epoch pool and NATIVE_ASSET_REDEEM_VOUCHER V2 verifies the same
 * prepared bytes with RSASSA-PSS (SHA-384) under a voucher key certified by the settlement authority
 * (packages/sunrey-chain/rust/crates/native-assets/src/voucher_signature.rs). For on-chain redemption the
 * epochId must be the chain epoch number in decimal.
 */

import {
  blindRsaBlind,
  blindRsaBlindSign,
  blindRsaFinalize,
  blindRsaPrepare,
  blindRsaPreparedPayload,
  blindRsaVerify,
  generateBlindRsaKeyPair,
  importBlindRsaPublicKey,
  type BlindRsaKey,
  type BlindRsaKeyPair,
} from '@solstice/security/blind-rsa';
import { encodeString, encodeU64 } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';

export const SKYREY_VOUCHER_SCHEMA = 'cip.skyrey_blind_voucher.v1' as const;
const SERIAL_BYTES = 32;

export type SkyReyVoucherParameterSet = Readonly<{
  readonly parameterSetId: string;
  /** Denominations are 2^k minor units for k in [minExponent, maxExponent]. */
  readonly minExponent: number;
  readonly maxExponent: number;
  /** A voucher not redeemed within this many epochs after its own is void. */
  readonly expiryEpochs: number;
}>;

export const SKYREY_VOUCHER_PARAMS_TESTNET_V1: SkyReyVoucherParameterSet = Object.freeze({
  parameterSetId: 'skyrey.privacy.vouchers.testnet.v1',
  minExponent: 10,
  maxExponent: 40,
  expiryEpochs: 12,
});

export function voucherDenominations(params: SkyReyVoucherParameterSet = SKYREY_VOUCHER_PARAMS_TESTNET_V1): readonly bigint[] {
  const out: bigint[] = [];
  for (let k = params.maxExponent; k >= params.minExponent; k -= 1) out.push(1n << BigInt(k));
  return Object.freeze(out);
}

/**
 * Fewest standard-denomination vouchers for a share. Amounts above the largest denomination repeat it;
 * the remainder below the smallest is returned for the caller to carry to the next epoch (never rounded up).
 */
export function decomposeShare(
  shareMinor: bigint,
  params: SkyReyVoucherParameterSet = SKYREY_VOUCHER_PARAMS_TESTNET_V1,
): Readonly<{ denominations: readonly bigint[]; remainderMinor: bigint }> {
  if (shareMinor < 0n) throw new RangeError('share must be non-negative');
  const denominations: bigint[] = [];
  let left = shareMinor;
  for (const d of voucherDenominations(params)) {
    while (left >= d) {
      denominations.push(d);
      left -= d;
    }
  }
  return Object.freeze({ denominations: Object.freeze(denominations), remainderMinor: left });
}

function voucherMessage(epochId: string, denominationMinor: bigint, serial: Uint8Array): Buffer {
  if (serial.length !== SERIAL_BYTES) throw new TypeError('voucher serial must be 32 bytes');
  return Buffer.concat([encodeString(SKYREY_VOUCHER_SCHEMA), encodeString(epochId), encodeU64(denominationMinor), Buffer.from(serial)]);
}

function parseVoucherMessage(message: Uint8Array): { epochId: string; denominationMinor: bigint; serial: Buffer } | null {
  const buf = Buffer.from(message);
  const readString = (offset: number): { value: string; next: number } | null => {
    if (offset + 4 > buf.length) return null;
    const len = buf.readUInt32BE(offset);
    if (offset + 4 + len > buf.length) return null;
    return { value: buf.subarray(offset + 4, offset + 4 + len).toString('utf8'), next: offset + 4 + len };
  };
  const schema = readString(0);
  if (!schema || schema.value !== SKYREY_VOUCHER_SCHEMA) return null;
  const epoch = readString(schema.next);
  if (!epoch || buf.length !== epoch.next + 8 + SERIAL_BYTES) return null;
  return {
    epochId: epoch.value,
    denominationMinor: buf.readBigUInt64BE(epoch.next),
    serial: buf.subarray(epoch.next + 8),
  };
}

export type VoucherKeyRecord = Readonly<{
  readonly epochId: string;
  readonly denominationMinor: bigint;
  readonly publicKeySpkiHex: string;
  readonly keyId: string;
}>;

/** Public directory of voucher keys (what P7.6 will register in native-asset ledger state). */
export class VoucherKeyDirectory {
  private readonly records = new Map<string, VoucherKeyRecord>();
  private slot(epochId: string, d: bigint): string {
    return `${epochId}\0${d.toString(10)}`;
  }
  publish(record: Omit<VoucherKeyRecord, 'keyId'>): VoucherKeyRecord {
    const slot = this.slot(record.epochId, record.denominationMinor);
    if (this.records.has(slot)) throw new Error('voucher key already published for this epoch and denomination');
    const full = Object.freeze({
      ...record,
      keyId: civicRecordDigest('sunrey/civic/voucher_key/v1', {
        epochId: record.epochId,
        denominationMinor: record.denominationMinor.toString(10),
        publicKeySpkiHex: record.publicKeySpkiHex,
      }),
    });
    this.records.set(slot, full);
    return full;
  }
  lookup(epochId: string, denominationMinor: bigint): VoucherKeyRecord | undefined {
    return this.records.get(this.slot(epochId, denominationMinor));
  }
}

export type VoucherIssuanceTranscriptRow = Readonly<{
  readonly epochId: string;
  readonly epochPseudonym: string;
  readonly denominationMinor: string;
  readonly blindedMsgHex: string;
}>;

/** The voucher authority. Keys per epoch and denomination; one issuance per epoch pseudonym. */
export class VoucherAuthority {
  private readonly keys = new Map<string, BlindRsaKeyPair>();
  private readonly issuedTo = new Set<string>();
  readonly transcript: VoucherIssuanceTranscriptRow[] = [];

  private readonly directory: VoucherKeyDirectory;
  private readonly params: SkyReyVoucherParameterSet;

  constructor(directory: VoucherKeyDirectory, params: SkyReyVoucherParameterSet = SKYREY_VOUCHER_PARAMS_TESTNET_V1) {
    this.directory = directory;
    this.params = params;
  }

  async openEpoch(epochId: string): Promise<void> {
    for (const d of voucherDenominations(this.params)) {
      const slot = `${epochId}\0${d.toString(10)}`;
      if (this.keys.has(slot)) continue;
      const key = await generateBlindRsaKeyPair();
      this.keys.set(slot, key);
      this.directory.publish({ epochId, denominationMinor: d, publicKeySpkiHex: key.publicKeySpkiHex });
    }
  }

  async publicKey(epochId: string, denominationMinor: bigint): Promise<BlindRsaKey> {
    const record = this.directory.lookup(epochId, denominationMinor);
    if (!record) throw new Error('no voucher key for this epoch and denomination');
    return importBlindRsaPublicKey(record.publicKeySpkiHex);
  }

  /**
   * Blind-sign the vouchers for one epoch pseudonym's share. The requested denominations must equal the
   * decomposition of share + carry exactly; anything else is refused.
   */
  async issue(input: {
    readonly epochId: string;
    readonly epochPseudonym: string;
    readonly shareMinor: bigint;
    readonly carryInMinor?: bigint;
    readonly requests: readonly { readonly denominationMinor: bigint; readonly blindedMsg: Uint8Array }[];
  }): Promise<
    | Readonly<{ ok: true; blindSignatures: readonly Uint8Array[]; remainderMinor: bigint }>
    | Readonly<{ ok: false; code: 'ALREADY_ISSUED' | 'DENOMINATIONS_DO_NOT_MATCH_SHARE' | 'EPOCH_NOT_OPEN' }>
  > {
    const once = `${input.epochId}\0${input.epochPseudonym}`;
    if (this.issuedTo.has(once)) return { ok: false, code: 'ALREADY_ISSUED' };
    const expected = decomposeShare(input.shareMinor + (input.carryInMinor ?? 0n), this.params);
    const asked = input.requests.map((r) => r.denominationMinor).sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
    if (asked.length !== expected.denominations.length || asked.some((d, i) => d !== expected.denominations[i])) {
      return { ok: false, code: 'DENOMINATIONS_DO_NOT_MATCH_SHARE' };
    }
    const blindSignatures: Uint8Array[] = [];
    for (const request of input.requests) {
      const key = this.keys.get(`${input.epochId}\0${request.denominationMinor.toString(10)}`);
      if (!key) return { ok: false, code: 'EPOCH_NOT_OPEN' };
      blindSignatures.push(await blindRsaBlindSign(key.privateKey, request.blindedMsg));
    }
    this.issuedTo.add(once);
    for (const request of input.requests) {
      this.transcript.push(
        Object.freeze({
          epochId: input.epochId,
          epochPseudonym: input.epochPseudonym,
          denominationMinor: request.denominationMinor.toString(10),
          blindedMsgHex: Buffer.from(request.blindedMsg).toString('hex'),
        }),
      );
    }
    return { ok: true, blindSignatures: Object.freeze(blindSignatures), remainderMinor: expected.remainderMinor };
  }
}

export type SkyReyVoucherV1 = Readonly<{
  readonly schemaVersion: typeof SKYREY_VOUCHER_SCHEMA;
  readonly epochId: string;
  readonly denominationMinor: bigint;
  readonly preparedHex: string;
  readonly signatureHex: string;
}>;

export type PendingVoucher = Readonly<{
  readonly epochId: string;
  readonly denominationMinor: bigint;
  readonly prepared: Uint8Array;
  readonly inv: Uint8Array;
  readonly blindedMsg: Uint8Array;
}>;

/** Client: blind one voucher request with a fresh random serial. */
export async function requestVoucher(input: {
  readonly publicKey: BlindRsaKey;
  readonly epochId: string;
  readonly denominationMinor: bigint;
  readonly serial: Uint8Array;
}): Promise<PendingVoucher> {
  const prepared = blindRsaPrepare(voucherMessage(input.epochId, input.denominationMinor, input.serial));
  const { blindedMsg, inv } = await blindRsaBlind(input.publicKey, prepared);
  return Object.freeze({ epochId: input.epochId, denominationMinor: input.denominationMinor, prepared, inv, blindedMsg });
}

export async function finalizeVoucher(input: {
  readonly publicKey: BlindRsaKey;
  readonly pending: PendingVoucher;
  readonly blindSignature: Uint8Array;
}): Promise<SkyReyVoucherV1> {
  const signature = await blindRsaFinalize(input.publicKey, input.pending.prepared, input.blindSignature, input.pending.inv);
  return Object.freeze({
    schemaVersion: SKYREY_VOUCHER_SCHEMA,
    epochId: input.pending.epochId,
    denominationMinor: input.pending.denominationMinor,
    preparedHex: Buffer.from(input.pending.prepared).toString('hex'),
    signatureHex: Buffer.from(signature).toString('hex'),
  });
}

/** Spent-serial set port; P7.6 backs it with native-asset ledger state. */
export interface SpentSerialStore {
  has(serialDigest: string): boolean;
  add(serialDigest: string): void;
}

export class InMemorySpentSerialStore implements SpentSerialStore {
  private readonly spent = new Set<string>();
  has(serialDigest: string): boolean {
    return this.spent.has(serialDigest);
  }
  add(serialDigest: string): void {
    this.spent.add(serialDigest);
  }
}

export type VoucherRedemptionRefusal =
  | 'VOUCHER_KEY_UNKNOWN'
  | 'VOUCHER_MALFORMED'
  | 'VOUCHER_SIGNATURE_INVALID'
  | 'VOUCHER_EXPIRED'
  | 'VOUCHER_ALREADY_SPENT';

export type VoucherRedemptionResult =
  | Readonly<{ ok: true; creditedMinor: bigint; serialDigest: string; recipient: string }>
  | Readonly<{ ok: false; code: VoucherRedemptionRefusal }>;

/** Verify and spend a voucher. `epochIndex` maps an epoch id to its integer position for expiry. */
export async function redeemVoucher(input: {
  readonly voucher: SkyReyVoucherV1;
  readonly recipient: string;
  readonly directory: VoucherKeyDirectory;
  readonly spent: SpentSerialStore;
  readonly currentEpochIndex: number;
  readonly epochIndex: (epochId: string) => number;
  readonly params?: SkyReyVoucherParameterSet;
}): Promise<VoucherRedemptionResult> {
  const params = input.params ?? SKYREY_VOUCHER_PARAMS_TESTNET_V1;
  const record = input.directory.lookup(input.voucher.epochId, input.voucher.denominationMinor);
  if (!record) return { ok: false, code: 'VOUCHER_KEY_UNKNOWN' };
  const prepared = Buffer.from(input.voucher.preparedHex, 'hex');
  let parsed: ReturnType<typeof parseVoucherMessage> = null;
  try {
    parsed = parseVoucherMessage(blindRsaPreparedPayload(prepared));
  } catch {
    parsed = null;
  }
  if (!parsed || parsed.epochId !== input.voucher.epochId || parsed.denominationMinor !== input.voucher.denominationMinor) {
    return { ok: false, code: 'VOUCHER_MALFORMED' };
  }
  const publicKey = await importBlindRsaPublicKey(record.publicKeySpkiHex);
  if (!(await blindRsaVerify(publicKey, Buffer.from(input.voucher.signatureHex, 'hex'), prepared))) {
    return { ok: false, code: 'VOUCHER_SIGNATURE_INVALID' };
  }
  if (input.currentEpochIndex - input.epochIndex(input.voucher.epochId) > params.expiryEpochs) {
    return { ok: false, code: 'VOUCHER_EXPIRED' };
  }
  const serialDigest = civicDomainDigest(
    'sunrey/civic/voucher_serial/v1',
    Buffer.concat([encodeString(parsed.epochId), encodeU64(parsed.denominationMinor), parsed.serial]),
  );
  if (input.spent.has(serialDigest)) return { ok: false, code: 'VOUCHER_ALREADY_SPENT' };
  input.spent.add(serialDigest);
  return { ok: true, creditedMinor: parsed.denominationMinor, serialDigest, recipient: input.recipient };
}
