/** Wave 7 P7.5 — voucher authority and blind voucher key registrations (hybrid co-signed). */

import { civicRecordDigest } from '../codec/hash.ts';
import {
  coSignPrivacyPlaneRecord,
  derivePrivacyHybridPublicKeys,
  verifyPrivacyHybridCoSignature,
  type PrivacyHybridCoSignatureV1,
  type PrivacyHybridKeyMaterial,
} from './hybrid-co-sign.ts';

export type VoucherKeyRegistrationV1 = Readonly<{
  readonly schemaVersion: 'cip.privacy.voucher_key_registration.v1';
  readonly voucherKeyId: string;
  readonly authorityId: string;
  readonly classicalPublicKeyHex: string;
  readonly postQuantumPublicKeyHex: string;
  readonly registrationDigest: string;
}>;

export type VoucherAuthorityRecordV1 = Readonly<{
  readonly schemaVersion: 'cip.privacy.voucher_authority_record.v1';
  readonly authorityId: string;
  readonly classicalPublicKeyHex: string;
  readonly postQuantumPublicKeyHex: string;
  readonly recordDigest: string;
}>;

export function registerVoucherKey(input: {
  readonly voucherKeyId: string;
  readonly authorityId: string;
  readonly keys: PrivacyHybridKeyMaterial;
  readonly governingKeyId: string;
}): { readonly registration: VoucherKeyRegistrationV1; readonly coSignature: PrivacyHybridCoSignatureV1 } {
  const derived = derivePrivacyHybridPublicKeys(
    input.keys.classicalSeedHex,
    input.keys.postQuantumSeedHex,
    input.voucherKeyId,
  );
  const body = {
    schemaVersion: 'cip.privacy.voucher_key_registration.v1' as const,
    voucherKeyId: input.voucherKeyId,
    authorityId: input.authorityId,
    classicalPublicKeyHex: derived.classicalPublicKeyHex,
    postQuantumPublicKeyHex: derived.postQuantumPublicKeyHex,
  };
  const registration = Object.freeze({
    ...body,
    registrationDigest: civicRecordDigest('sunrey/civic/privacy_voucher_key_registration/v1', body),
  });
  const coSignature = coSignPrivacyPlaneRecord({
    recordKind: 'cip.privacy.voucher_key_registration.v1',
    recordDigest: registration.registrationDigest,
    keys: input.keys,
    keyId: input.governingKeyId,
  });
  return { registration, coSignature };
}

export function registerVoucherAuthority(input: {
  readonly authorityId: string;
  readonly keys: PrivacyHybridKeyMaterial;
  readonly governingKeyId: string;
}): { readonly record: VoucherAuthorityRecordV1; readonly coSignature: PrivacyHybridCoSignatureV1 } {
  const derived = derivePrivacyHybridPublicKeys(
    input.keys.classicalSeedHex,
    input.keys.postQuantumSeedHex,
    input.authorityId,
  );
  const body = {
    schemaVersion: 'cip.privacy.voucher_authority_record.v1' as const,
    authorityId: input.authorityId,
    classicalPublicKeyHex: derived.classicalPublicKeyHex,
    postQuantumPublicKeyHex: derived.postQuantumPublicKeyHex,
  };
  const record = Object.freeze({
    ...body,
    recordDigest: civicRecordDigest('sunrey/civic/privacy_voucher_authority_record/v1', body),
  });
  const coSignature = coSignPrivacyPlaneRecord({
    recordKind: 'cip.privacy.voucher_authority_record.v1',
    recordDigest: record.recordDigest,
    keys: input.keys,
    keyId: input.governingKeyId,
  });
  return { record, coSignature };
}

export function verifyVoucherKeyRegistration(
  registration: VoucherKeyRegistrationV1,
  coSignature: PrivacyHybridCoSignatureV1,
): boolean {
  return (
    coSignature.recordDigest === registration.registrationDigest &&
    verifyPrivacyHybridCoSignature(coSignature)
  );
}

export function verifyVoucherAuthorityRecord(
  record: VoucherAuthorityRecordV1,
  coSignature: PrivacyHybridCoSignatureV1,
): boolean {
  return coSignature.recordDigest === record.recordDigest && verifyPrivacyHybridCoSignature(coSignature);
}