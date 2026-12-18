import { hmacSha256Hex, verifyHmacSha256Hex } from '@solstice/security';

import { CborDecodeError, cborMap, decodeCanonicalCbor, encodeCanonicalCbor } from '../codec/cbor.ts';
import {
  COSE_ALG_A256GCM,
  CoseProfileError,
  REYBEAM_COSE_PROFILE,
  buildReyBeamProtectedHeaders,
  decodeCoseEncrypt0,
  encodeCoseEncrypt0,
} from '../codec/cose-profile.ts';

const SEALED_PAYLOAD_INNER_VERSION = 'reybeam.messaging/sealed-payload-sim/v1' as const;

function simulationCiphertext(sharedSecret: string, plaintextUtf8: string): Uint8Array {
  return encodeCanonicalCbor(
    cborMap({
      seal: SEALED_PAYLOAD_INNER_VERSION,
      body: plaintextUtf8,
      mac: hmacSha256Hex(sharedSecret, plaintextUtf8),
    }),
  );
}

/**
 * Deterministic simulation sealing for message bodies (COSE_Encrypt0).
 * Production adapters inject device keys; relays only see ciphertext.
 *
 * Integrity for simulation lives inside the ciphertext (HMAC-SHA256), not COSE
 * unprotected headers, so {@link decodeCoseEncrypt0} profile validation passes.
 */
export function sealMessagingPayloadB64(sharedSecret: string, plaintextUtf8: string): string {
  const protectedHeaders = buildReyBeamProtectedHeaders(
    REYBEAM_COSE_PROFILE,
    'encrypt',
    COSE_ALG_A256GCM,
  );
  const encoded = encodeCoseEncrypt0({
    protectedHeaders,
    unprotectedHeaders: cborMap({}),
    ciphertext: simulationCiphertext(sharedSecret, plaintextUtf8),
  });
  return Buffer.from(encoded).toString('base64');
}

export type OpenSealedMessagingPayloadFailureCode =
  | 'MALFORMED_COSE'
  | 'MALFORMED_INNER'
  | 'MAC_INVALID'
  | 'UNSUPPORTED_INNER_VERSION';

export type OpenSealedMessagingPayloadResult =
  | Readonly<{ readonly ok: true; readonly plaintextUtf8: string }>
  | Readonly<{ readonly ok: false; readonly code: OpenSealedMessagingPayloadFailureCode }>;

/** Simulation-only open path: verifies inner HMAC after COSE profile decode. */
export function openSealedMessagingPayloadB64(
  sharedSecret: string,
  sealedPayloadB64: string,
): OpenSealedMessagingPayloadResult {
  let parts;
  try {
    parts = decodeCoseEncrypt0(Buffer.from(sealedPayloadB64, 'base64'), REYBEAM_COSE_PROFILE);
  } catch (error) {
    if (error instanceof CoseProfileError || error instanceof CborDecodeError) {
      return Object.freeze({ ok: false, code: 'MALFORMED_COSE' });
    }
    throw error;
  }

  let inner: ReturnType<typeof decodeCanonicalCbor>;
  try {
    inner = decodeCanonicalCbor(parts.ciphertext);
  } catch (error) {
    if (error instanceof CborDecodeError) {
      return Object.freeze({ ok: false, code: 'MALFORMED_INNER' });
    }
    throw error;
  }
  if (!(inner instanceof Map)) {
    return Object.freeze({ ok: false, code: 'MALFORMED_INNER' });
  }
  if (inner.get('seal') !== SEALED_PAYLOAD_INNER_VERSION) {
    return Object.freeze({ ok: false, code: 'UNSUPPORTED_INNER_VERSION' });
  }
  const body = inner.get('body');
  const mac = inner.get('mac');
  if (typeof body !== 'string' || typeof mac !== 'string') {
    return Object.freeze({ ok: false, code: 'MALFORMED_INNER' });
  }
  if (!verifyHmacSha256Hex(sharedSecret, body, mac)) {
    return Object.freeze({ ok: false, code: 'MAC_INVALID' });
  }
  return Object.freeze({ ok: true, plaintextUtf8: body });
}

export function sealedPayloadHashFromB64(sealedPayloadB64: string): string {
  return `sha256:${hmacSha256Hex('reybeam:sealed-payload-hash', sealedPayloadB64)}`;
}