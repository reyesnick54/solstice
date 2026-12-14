import { sha256Hex } from '@solstice/security';

export const REYBEAM_DURABLE_CORRUPTION_CODES = [
  'CONTENT_HASH_MISMATCH',
  'EMPTY_CANONICAL',
  'INVALID_DIGEST_FORMAT',
] as const;
export type ReyBeamDurableCorruptionCode = (typeof REYBEAM_DURABLE_CORRUPTION_CODES)[number];

export class ReyBeamDurableCorruptionError extends Error {
  readonly code: ReyBeamDurableCorruptionCode;

  constructor(code: ReyBeamDurableCorruptionCode, message: string) {
    super(message);
    this.name = 'ReyBeamDurableCorruptionError';
    this.code = code;
  }
}

const DIGEST_HEX = /^[0-9a-f]{64}$/;

export function durableContentHash(canonical: string): string {
  if (!canonical.trim()) {
    throw new ReyBeamDurableCorruptionError('EMPTY_CANONICAL', 'canonical payload is required for durable storage');
  }
  return sha256Hex(canonical);
}

export function assertDurableContentHash(canonical: string, contentHash: string): void {
  const expected = durableContentHash(canonical);
  if (expected !== contentHash) {
    throw new ReyBeamDurableCorruptionError(
      'CONTENT_HASH_MISMATCH',
      'durable row content_hash does not match canonical payload; fail closed',
    );
  }
}

export function assertEnvelopeDigestFormat(digest: string): void {
  if (!DIGEST_HEX.test(digest)) {
    throw new ReyBeamDurableCorruptionError(
      'INVALID_DIGEST_FORMAT',
      'envelope digest must be a 64-char lowercase hex sha256',
    );
  }
}