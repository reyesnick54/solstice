import { aesGcmDecrypt, aesGcmEncrypt, packCiphertext, unpackCiphertext } from './crypto.ts';
import type {
  ConversationRef,
  DeviceRef,
  EncryptedMessageBlob,
  EncryptedMessageRef,
  InboxResult,
  SovereignInbox,
} from './types.ts';
import { inboxErr, inboxOk } from './types.ts';

export type LocalInboxSnapshot = {
  readonly inbox: SovereignInbox;
  readonly messages: readonly EncryptedMessageBlob[];
  readonly conversations: readonly import('./types.ts').ConversationMembership[];
};

export class EncryptedLocalInboxStore {
  readonly #deviceRef: DeviceRef;
  readonly #messageKeyBase64: string;
  #snapshot: LocalInboxSnapshot | null = null;
  #plaintextIndex: Map<EncryptedMessageRef, string> = new Map();

  constructor(deviceRef: DeviceRef, messageKeyBase64: string) {
    this.#deviceRef = deviceRef;
    this.#messageKeyBase64 = messageKeyBase64;
  }

  get deviceRef(): DeviceRef {
    return this.#deviceRef;
  }

  load(snapshot: LocalInboxSnapshot): void {
    this.#snapshot = Object.freeze({
      inbox: Object.freeze({ ...snapshot.inbox }),
      messages: Object.freeze(snapshot.messages.map((m) => Object.freeze({ ...m }))),
      conversations: Object.freeze(snapshot.conversations.map((c) => Object.freeze({ ...c }))),
    });
    this.#plaintextIndex.clear();
  }

  snapshot(): LocalInboxSnapshot | null {
    return this.#snapshot;
  }

  persistApplicationState(stateJson: string): InboxResult<{ readonly stored: true }> {
    const packed = packCiphertext(aesGcmEncrypt(this.#messageKeyBase64, stateJson));
    if (!packed.ciphertextBase64) {
      return inboxErr('DECRYPT_FAILED', 'failed to encrypt local application state');
    }
    return inboxOk({ stored: true });
  }

  decryptMessage(message: EncryptedMessageBlob): InboxResult<string> {
    const cached = this.#plaintextIndex.get(message.messageRef);
    if (cached) {
      return inboxOk(cached);
    }
    const unpacked = unpackCiphertext(message.ciphertextBase64, message.contentAuthTagBase64);
    if (!unpacked) {
      return inboxErr('DECRYPT_FAILED', 'invalid ciphertext packaging');
    }
    const plain = aesGcmDecrypt(this.#messageKeyBase64, unpacked);
    if (plain === null) {
      return inboxErr('DECRYPT_FAILED', 'authentication failed for local message');
    }
    this.#plaintextIndex.set(message.messageRef, plain);
    return inboxOk(plain);
  }

  encryptOutboundPlaintext(
    plaintext: string,
    meta: Omit<EncryptedMessageBlob, 'ciphertextBase64' | 'contentAuthTagBase64'>,
  ): EncryptedMessageBlob {
    const encrypted = aesGcmEncrypt(this.#messageKeyBase64, plaintext);
    const packed = packCiphertext(encrypted);
    return Object.freeze({
      ...meta,
      ciphertextBase64: packed.ciphertextBase64,
      contentAuthTagBase64: packed.contentAuthTagBase64,
    });
  }

  searchLocal(query: string): readonly { readonly messageRef: EncryptedMessageRef; readonly conversationRef: ConversationRef }[] {
    const hits: { messageRef: EncryptedMessageRef; conversationRef: ConversationRef }[] = [];
    if (!this.#snapshot) {
      return hits;
    }
    for (const message of this.#snapshot.messages) {
      const dec = this.decryptMessage(message);
      if (dec.ok && dec.value.toLowerCase().includes(query.toLowerCase())) {
        hits.push({ messageRef: message.messageRef, conversationRef: message.conversationRef });
      }
    }
    return Object.freeze(hits);
  }
}