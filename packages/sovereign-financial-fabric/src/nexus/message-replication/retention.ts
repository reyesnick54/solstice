import { DISTRIBUTED_DELETION_DISCLAIMER } from './constants.ts';
import type { EncryptedMessageObject } from './types.ts';

export function isMessageExpired(message: EncryptedMessageObject, nowUtc: string): boolean {
  if (!message.expiresAt) {
    return false;
  }
  return message.expiresAt <= nowUtc;
}

export function enforceExpiryAcrossRelays(
  messages: readonly EncryptedMessageObject[],
  nowUtc: string,
): { readonly retained: readonly EncryptedMessageObject[]; readonly purgedRefs: readonly string[] } {
  const retained: EncryptedMessageObject[] = [];
  const purgedRefs: string[] = [];
  for (const message of messages) {
    if (isMessageExpired(message, nowUtc)) {
      purgedRefs.push(message.encryptedMessageRef);
    } else {
      retained.push(message);
    }
  }
  return Object.freeze({
    retained: Object.freeze(retained),
    purgedRefs: Object.freeze(purgedRefs),
  });
}

export function secureLocalDeletionNotice(): string {
  return DISTRIBUTED_DELETION_DISCLAIMER;
}

export type SecureDeletionRecord = {
  readonly encryptedMessageRef: string;
  readonly deletedAt: string;
  readonly keyMaterialDestroyed: boolean;
};

export function recordSecureLocalDeletion(
  encryptedMessageRef: string,
  nowUtc: string,
): SecureDeletionRecord {
  return Object.freeze({
    encryptedMessageRef,
    deletedAt: nowUtc,
    keyMaterialDestroyed: true,
  });
}