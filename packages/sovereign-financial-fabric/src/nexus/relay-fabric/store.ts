import type { RelayEnvelope } from './envelope.ts';

export type PendingRelayMessage = {
  readonly envelope: RelayEnvelope;
  readonly storedAt: string;
  readonly ciphertextBytes: number;
  readonly duplicateOf?: string;
};

export class EncryptedPendingMessageStore {
  private readonly pending = new Map<string, PendingRelayMessage>();
  private bytes = 0;
  private readonly maxBytes: number;

  constructor(maxBytes: number) {
    this.maxBytes = maxBytes;
  }

  put(message: PendingRelayMessage): boolean {
    if (this.bytes + message.ciphertextBytes > this.maxBytes) {
      return false;
    }
    if (this.pending.has(message.envelope.envelopeId)) {
      return true;
    }
    this.pending.set(message.envelope.envelopeId, Object.freeze(message));
    this.bytes += message.ciphertextBytes;
    return true;
  }

  get(envelopeId: string): PendingRelayMessage | null {
    return this.pending.get(envelopeId) ?? null;
  }

  listForRecipient(recipientServiceRef: string): readonly PendingRelayMessage[] {
    return Object.freeze(
      [...this.pending.values()].filter((row) => row.envelope.recipientServiceRef === recipientServiceRef),
    );
  }

  remove(envelopeId: string): boolean {
    const row = this.pending.get(envelopeId);
    if (!row) {
      return false;
    }
    this.pending.delete(envelopeId);
    this.bytes -= row.ciphertextBytes;
    return true;
  }

  purgeExpired(nowIso: string): number {
    let removed = 0;
    for (const [id, row] of this.pending) {
      if (row.envelope.expiresAt <= nowIso) {
        this.remove(id);
        removed += 1;
      }
    }
    return removed;
  }

  metrics(): { pendingCount: number; pendingBytes: number } {
    return Object.freeze({ pendingCount: this.pending.size, pendingBytes: this.bytes });
  }
}