import type {
  AttachmentRef,
  ConversationRef,
  EncryptedAttachmentRecord,
  EncryptedMessageRef,
  ServerCiphertextRecord,
  SovereignInboxId,
} from './types.ts';

export class RelayCiphertextStore {
  readonly #messages = new Map<EncryptedMessageRef, ServerCiphertextRecord>();
  readonly #attachments = new Map<AttachmentRef, EncryptedAttachmentRecord>();
  readonly #deliveredMessageIds = new Set<string>();

  putMessage(record: ServerCiphertextRecord): void {
    this.#messages.set(record.messageRef, Object.freeze({ ...record }));
  }

  getMessage(messageRef: EncryptedMessageRef): ServerCiphertextRecord | null {
    return this.#messages.get(messageRef) ?? null;
  }

  listPendingForInbox(inboxId: SovereignInboxId): readonly ServerCiphertextRecord[] {
    return [...this.#messages.values()].filter((row) => row.inboxId === inboxId);
  }

  markRelayDelivered(dedupeKey: string): boolean {
    if (this.#deliveredMessageIds.has(dedupeKey)) {
      return false;
    }
    this.#deliveredMessageIds.add(dedupeKey);
    return true;
  }

  putAttachment(record: EncryptedAttachmentRecord): void {
    this.#attachments.set(record.attachmentRef, Object.freeze({ ...record }));
  }

  getAttachment(ref: AttachmentRef): EncryptedAttachmentRecord | null {
    return this.#attachments.get(ref) ?? null;
  }

  /** Server index: ciphertext metadata only; no plaintext search index. */
  searchIndexSize(): number {
    return 0;
  }
}

/** In-memory mandatory-evidence ref index; not the canonical `packages/ledger` journal. */
export class MandatoryEvidenceLedger {
  readonly #byConversation = new Map<ConversationRef, readonly string[]>();

  retain(conversationRef: ConversationRef, evidenceRefs: readonly string[]): void {
    const existing = this.#byConversation.get(conversationRef) ?? [];
    this.#byConversation.set(conversationRef, Object.freeze([...existing, ...evidenceRefs]));
  }

  hasMandatory(conversationRef: ConversationRef): boolean {
    return (this.#byConversation.get(conversationRef)?.length ?? 0) > 0;
  }

  evidenceFor(conversationRef: ConversationRef): readonly string[] {
    return this.#byConversation.get(conversationRef) ?? [];
  }
}