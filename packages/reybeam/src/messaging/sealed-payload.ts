import { hmacSha256Hex } from '@solstice/security';

import {
  COSE_ALG_A256GCM,
  REYBEAM_COSE_PROFILE,
  buildReyBeamProtectedHeaders,
  encodeCoseEncrypt0,
} from '../codec/cose-profile.ts';

/**
 * Deterministic simulation sealing for message bodies (COSE_Encrypt0).
 * Production adapters inject device keys; relays only see ciphertext.
 */
export function sealMessagingPayloadB64(sharedSecret: string, plaintextUtf8: string): string {
  const protectedHeaders = buildReyBeamProtectedHeaders(
    REYBEAM_COSE_PROFILE,
    'encrypt',
    COSE_ALG_A256GCM,
  );
  const ciphertext = new TextEncoder().encode(plaintextUtf8);
  const encoded = encodeCoseEncrypt0({
    protectedHeaders,
    unprotectedHeaders: new Map([['sim-mac', hmacSha256Hex(sharedSecret, plaintextUtf8)]]),
    ciphertext,
  });
  return Buffer.from(encoded).toString('base64');
}

export function sealedPayloadHashFromB64(sealedPayloadB64: string): string {
  return `sha256:${hmacSha256Hex('reybeam:sealed-payload-hash', sealedPayloadB64)}`;
}