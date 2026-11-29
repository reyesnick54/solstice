import { pcdEncryptedAttachmentCommitment } from './crypto.ts';
import type { DocumentAttachmentCommitment } from './types.ts';

export function commitEncryptedAttachment(input: {
  readonly attachmentId: string;
  readonly ciphertextRef: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly hidingSalt: string;
}): DocumentAttachmentCommitment {
  if (!input.ciphertextRef.startsWith('cipher:') && !input.ciphertextRef.startsWith('pdv:')) {
    throw new Error('attachments must reference encrypted storage only');
  }
  const commitmentId = pcdEncryptedAttachmentCommitment(input.hidingSalt, input.ciphertextRef, input.sizeBytes);
  return Object.freeze({
    attachmentId: input.attachmentId,
    ciphertextRef: input.ciphertextRef,
    commitmentId,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
  });
}

export function verifyAttachmentCommitment(
  attachment: DocumentAttachmentCommitment,
  hidingSalt: string,
): boolean {
  const expected = pcdEncryptedAttachmentCommitment(hidingSalt, attachment.ciphertextRef, attachment.sizeBytes);
  return expected === attachment.commitmentId;
}