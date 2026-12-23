/**
 * Blind RSA reward vouchers — settlement pays voucher serials, not identity or pseudonym→address maps.
 */

import { createHash, type webcrypto } from 'node:crypto';

type CryptoKey = webcrypto.CryptoKey;

import {
  skyreyBlindVoucherBegin,
  skyreyBlindVoucherFinalize,
  skyreyBlindVoucherSign,
  skyreyBlindVoucherVerify,
  skyreyVoucherGenerateIssuerKeys,
  type SkyreyVoucherIssuerKeys,
} from '@solstice/security';

import { civicRecordDigest } from '../codec/hash.ts';

export type SkyreyVoucherPayloadV1 = Readonly<{
  readonly schemaVersion: 'cip.skyrey_voucher.v1';
  readonly epochId: string;
  readonly workMinor: bigint;
  readonly expiryUtc: string;
}>;

function encodeVoucherPayload(payload: SkyreyVoucherPayloadV1): Uint8Array {
  const body = civicRecordDigest('sunrey/civic/voucher_payload/v1', {
    schemaVersion: payload.schemaVersion,
    epochId: payload.epochId,
    workMinor: payload.workMinor.toString(10),
    expiryUtc: payload.expiryUtc,
  });
  return new Uint8Array(Buffer.from(body, 'hex'));
}

export function voucherSerialFromSignature(signature: Uint8Array): string {
  return civicRecordDigest('sunrey/civic/voucher_serial/v1', {
    signatureHex: Buffer.from(signature).toString('hex'),
  });
}

export type BlindVoucherArtifact = Readonly<{
  readonly voucherSerial: string;
  readonly voucherPayloadDigest: string;
  readonly signature: Uint8Array;
}>;

export async function issueBlindVoucher(input: Readonly<{
  readonly issuerKeys: SkyreyVoucherIssuerKeys;
  readonly payload: SkyreyVoucherPayloadV1;
}>): Promise<BlindVoucherArtifact> {
  const bytes = encodeVoucherPayload(input.payload);
  const blind = await skyreyBlindVoucherBegin({ issuerPublicKey: input.issuerKeys.publicKey, voucherPayload: bytes });
  const blindSig = await skyreyBlindVoucherSign({
    issuerPrivateKey: input.issuerKeys.privateKey,
    blindedMsg: blind.blindedMsg,
  });
  const signature = await skyreyBlindVoucherFinalize({
    issuerPublicKey: input.issuerKeys.publicKey,
    voucherPayload: bytes,
    blindSignature: blindSig,
    inv: blind.inv,
  });
  const voucherSerial = voucherSerialFromSignature(signature);
  const voucherPayloadDigest = createHash('sha256').update(bytes).digest('hex');
  return Object.freeze({ voucherSerial, voucherPayloadDigest, signature });
}

export async function verifyBlindVoucher(input: Readonly<{
  readonly issuerPublicKey: CryptoKey;
  readonly payload: SkyreyVoucherPayloadV1;
  readonly signature: Uint8Array;
}>): Promise<boolean> {
  const bytes = encodeVoucherPayload(input.payload);
  return skyreyBlindVoucherVerify({
    issuerPublicKey: input.issuerPublicKey,
    voucherPayload: bytes,
    signature: input.signature,
  });
}

export async function createSimulationVoucherIssuerKeys(seed: string): Promise<SkyreyVoucherIssuerKeys> {
  void seed;
  return skyreyVoucherGenerateIssuerKeys();
}

export type RedemptionRecord = Readonly<{
  readonly voucherSerial: string;
  readonly redemptionAddress: string;
  readonly redeemedAtUtc: string;
}>;