import { createHash } from 'node:crypto';

const MIN_PADDED_PAYLOAD_BYTES = 256;

export function privacyAwareEnvelope(input: {
  readonly conversationRef: string;
  readonly epoch: number;
  readonly ciphertext: string;
  readonly iv: string;
}): {
  readonly opaqueConversationRef: string;
  readonly paddedCiphertext: string;
  readonly iv: string;
  readonly epoch: number;
} {
  const opaqueConversationRef = createHash('sha256').update(input.conversationRef).digest('base64');
  const raw = Buffer.from(input.ciphertext, 'base64');
  const padLen = Math.max(0, MIN_PADDED_PAYLOAD_BYTES - raw.length);
  const padded = padLen > 0 ? Buffer.concat([raw, Buffer.alloc(padLen)]) : raw;
  return {
    opaqueConversationRef,
    paddedCiphertext: padded.toString('base64'),
    iv: input.iv,
    epoch: input.epoch,
  };
}

export function stripPadding(paddedBase64: string, originalLength: number): string {
  const buf = Buffer.from(paddedBase64, 'base64');
  return buf.subarray(0, originalLength).toString('base64');
}

export class NexusReplayGuard {
  readonly #seen = new Set<string>();

  register(messageId: string, epoch: number): boolean {
    const key = `${epoch}:${messageId}`;
    if (this.#seen.has(key)) {
      return false;
    }
    this.#seen.add(key);
    return true;
  }
}