/**
 * Branded testimony plaintext envelope (partner-side only). Must not be imported outside src/testimony.
 */

declare const TestimonyPlaintextBrand: unique symbol;

export type TestimonyPlaintextBytes = Uint8Array & { readonly [TestimonyPlaintextBrand]: true };

export function brandTestimonyPlaintext(bytes: Uint8Array): TestimonyPlaintextBytes {
  return bytes as TestimonyPlaintextBytes;
}