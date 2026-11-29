import type { DeviceId, SolsticeIdentityId } from '@solstice/identity';

import { signPayload, stableWireBytes, verifyPayload } from './crypto.ts';
import type { NexusDeviceCredentialRef, NexusMessagingResult } from './types.ts';
import { NEXUS_CIPHER_SUITE_ID } from './crypto.ts';
import type { SecretValue } from '@solstice/security';

export type NexusKeyPackage = {
  readonly packageId: string;
  readonly protocolVersion: string;
  readonly cipherSuite: string;
  readonly identityId: SolsticeIdentityId;
  readonly deviceId: DeviceId;
  readonly initKeyPem: string;
  readonly credential: NexusDeviceCredentialRef;
  readonly expiresAt: string;
  readonly signature: string;
};

export type NexusKeyPackageDraft = Omit<NexusKeyPackage, 'signature'>;

export function keyPackageWire(draft: NexusKeyPackageDraft): Uint8Array {
  return stableWireBytes([
    draft.packageId,
    draft.protocolVersion,
    draft.cipherSuite,
    draft.identityId,
    draft.deviceId,
    draft.initKeyPem,
    draft.credential.deviceId,
    draft.credential.identityId,
    draft.credential.credentialStatus,
    String(draft.credential.hardwareBacked),
    draft.credential.expiresAt,
    draft.expiresAt,
  ]);
}

export function signKeyPackage(
  draft: NexusKeyPackageDraft,
  privateKey: SecretValue,
): NexusKeyPackage {
  const signature = signPayload(privateKey, keyPackageWire(draft));
  return { ...draft, signature };
}

export function validateKeyPackage(
  input: NexusKeyPackage,
  nowIso: string,
): NexusMessagingResult<NexusKeyPackage> {
  if (input.cipherSuite !== NEXUS_CIPHER_SUITE_ID) {
    return { outcome: 'REFUSE', code: 'UNSUPPORTED_PROTOCOL', reason: 'cipher suite mismatch' };
  }
  if (input.expiresAt <= nowIso || input.credential.expiresAt <= nowIso) {
    return { outcome: 'REFUSE', code: 'EXPIRED_CREDENTIAL', reason: 'key package or credential expired' };
  }
  if (input.credential.credentialStatus === 'REVOKED') {
    return { outcome: 'REFUSE', code: 'REVOKED_CREDENTIAL', reason: 'device credential revoked' };
  }
  if (input.identityId !== input.credential.identityId || input.deviceId !== input.credential.deviceId) {
    return { outcome: 'REFUSE', code: 'INVALID_SIGNATURE', reason: 'identity binding mismatch' };
  }
  const { signature, ...draft } = input;
  const ok = verifyPayload(input.initKeyPem, keyPackageWire(draft), signature);
  if (!ok) {
    return { outcome: 'REFUSE', code: 'INVALID_SIGNATURE', reason: 'key package signature invalid' };
  }
  return { outcome: 'OK', value: input };
}