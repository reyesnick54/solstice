import {
  openHybridKemRecipientEnvelope,
  sealToHybridKemRecipient,
  type HybridKemAadEncryptedEnvelope,
} from '@solstice/security';
export function sealTestimonyHybridShare(input: Readonly<{
  readonly keyId: string;
  readonly keyVersion: number;
  readonly purpose: 'DATA_ENCRYPTION';
  readonly recipientPublicKey: Uint8Array;
  readonly shareBytes: Uint8Array;
  readonly associatedData: Buffer;
}>): HybridKemAadEncryptedEnvelope {
  const sealed = sealToHybridKemRecipient({
    keyId: input.keyId,
    keyVersion: input.keyVersion,
    purpose: input.purpose,
    recipientPublicKey: input.recipientPublicKey,
    plaintext: Buffer.from(input.shareBytes),
    associatedData: input.associatedData,
  });
  if (!sealed.ok) {
    throw new Error(sealed.error.message);
  }
  return sealed.value;
}

export function openTestimonyHybridShare(
  recipientSecretKey: Uint8Array,
  envelope: HybridKemAadEncryptedEnvelope,
): Uint8Array {
  const opened = openHybridKemRecipientEnvelope(recipientSecretKey, envelope);
  if (!opened.ok) {
    throw new Error(opened.error.message);
  }
  return new Uint8Array(opened.value);
}