import { integrityHash, packCiphertext } from './crypto.ts';
import { aesGcmEncrypt } from './crypto.ts';
import { ALLOWED_ATTACHMENT_MIME_PREFIXES, MAX_ATTACHMENT_BYTES } from './taxonomy.ts';
import type { AttachmentRef, EncryptedAttachmentRecord, EncryptedMessageRef, InboxResult } from './types.ts';
import { inboxErr, inboxOk } from './types.ts';

export function validateAttachmentMime(mimeType: string): boolean {
  return ALLOWED_ATTACHMENT_MIME_PREFIXES.some((prefix) => mimeType === prefix || mimeType.startsWith(`${prefix};`));
}

export function sealAttachment(input: {
  readonly attachmentRef: AttachmentRef;
  readonly messageRef: EncryptedMessageRef;
  readonly mimeType: string;
  readonly plaintextBase64: string;
  readonly deviceKeyBase64: string;
  readonly expiresAt: string;
}): InboxResult<EncryptedAttachmentRecord> {
  const sizeBytes = Buffer.from(input.plaintextBase64, 'base64').length;
  if (sizeBytes > MAX_ATTACHMENT_BYTES) {
    return inboxErr('ATTACHMENT_REJECTED', 'attachment exceeds size limit');
  }
  if (!validateAttachmentMime(input.mimeType)) {
    return inboxErr('ATTACHMENT_REJECTED', 'attachment mime type not permitted');
  }
  const encrypted = aesGcmEncrypt(input.deviceKeyBase64, input.plaintextBase64);
  const packed = packCiphertext(encrypted);
  const record: EncryptedAttachmentRecord = Object.freeze({
    attachmentRef: input.attachmentRef,
    messageRef: input.messageRef,
    ciphertextBase64: packed.ciphertextBase64,
    contentAuthTagBase64: packed.contentAuthTagBase64,
    mimeType: input.mimeType,
    sizeBytes,
    integrityHash: integrityHash(packed.ciphertextBase64),
    expiresAt: input.expiresAt,
  });
  return inboxOk(record);
}

export function verifyAttachmentIntegrity(record: EncryptedAttachmentRecord): boolean {
  return integrityHash(record.ciphertextBase64) === record.integrityHash;
}