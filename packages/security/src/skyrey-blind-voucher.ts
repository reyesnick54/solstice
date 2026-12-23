/**
 * Blind SkyRey reward vouchers (@cloudflare/blindrsa-ts 0.4.6 RFC 9474 fallback, ADR-0054).
 */

import { BlindRSA } from '@cloudflare/blindrsa-ts';
import type { webcrypto } from 'node:crypto';

type CryptoKey = webcrypto.CryptoKey;

export const SKYREY_BLIND_VOUCHER_LIBRARY_PIN = '@cloudflare/blindrsa-ts@0.4.6' as const;

const BLIND_RSA = new BlindRSA({
  name: 'RSA-PSS',
  hash: 'SHA-256',
  saltLength: 32,
  prepareType: 0,
  supportsRSARAW: false,
});

export type SkyreyVoucherIssuerKeys = Readonly<{
  readonly publicKey: CryptoKey;
  readonly privateKey: CryptoKey;
}>;

export async function skyreyVoucherGenerateIssuerKeys(): Promise<SkyreyVoucherIssuerKeys> {
  const pair = await BLIND_RSA.generateKey({
    modulusLength: 2048,
    publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
    hash: 'SHA-256',
  });
  return Object.freeze({ publicKey: pair.publicKey, privateKey: pair.privateKey });
}

export async function skyreyBlindVoucherBegin(input: Readonly<{
  readonly issuerPublicKey: CryptoKey;
  readonly voucherPayload: Uint8Array;
}>): Promise<Readonly<{ readonly blindedMsg: Uint8Array; readonly inv: Uint8Array }>> {
  const out = await BLIND_RSA.blind(input.issuerPublicKey, input.voucherPayload);
  return Object.freeze({ blindedMsg: out.blindedMsg, inv: out.inv });
}

export async function skyreyBlindVoucherSign(input: Readonly<{
  readonly issuerPrivateKey: CryptoKey;
  readonly blindedMsg: Uint8Array;
}>): Promise<Uint8Array> {
  return BLIND_RSA.blindSign(input.issuerPrivateKey, input.blindedMsg);
}

export async function skyreyBlindVoucherFinalize(input: Readonly<{
  readonly issuerPublicKey: CryptoKey;
  readonly voucherPayload: Uint8Array;
  readonly blindSignature: Uint8Array;
  readonly inv: Uint8Array;
}>): Promise<Uint8Array> {
  return BLIND_RSA.finalize(
    input.issuerPublicKey,
    input.voucherPayload,
    input.blindSignature,
    input.inv,
  );
}

export async function skyreyBlindVoucherVerify(input: Readonly<{
  readonly issuerPublicKey: CryptoKey;
  readonly voucherPayload: Uint8Array;
  readonly signature: Uint8Array;
}>): Promise<boolean> {
  return BLIND_RSA.verify(input.issuerPublicKey, input.signature, input.voucherPayload);
}