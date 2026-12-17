import {
  COSE_ALG_A256GCM,
  CoseProfileError,
  REYBEAM_COSE_PROFILE,
  buildReyBeamProtectedHeaders,
  decodeCoseEncrypt0,
  encodeCoseEncrypt0,
  type CoseEncrypt0Parts,
} from '../codec/cose-profile.ts';
import { cborMap, encodeCanonicalCbor } from '../codec/cbor.ts';
import type { ReyBeamEnvelopeDigest } from '../ids.ts';

/**
 * Simulation-only seal: wraps plaintext in a valid ReyBeam COSE_Encrypt0 structure.
 * Deterministic ciphertext length; no live crypto.
 */
export function sealMessagingContentForSimulation(plaintext: Uint8Array): Uint8Array {
  const protectedHeaders = buildReyBeamProtectedHeaders(REYBEAM_COSE_PROFILE, 'encrypt', COSE_ALG_A256GCM);
  const syntheticCiphertext = encodeCanonicalCbor(
    cborMap({
      'sim-seal': 'reybeam.messaging/e2e-simulation/v1',
      body: plaintext,
    }),
  );
  return encodeCoseEncrypt0({
    protectedHeaders,
    unprotectedHeaders: cborMap({}),
    ciphertext: syntheticCiphertext,
  });
}

export function isMessagingContentEndToEndEncrypted(encoded: Uint8Array): boolean {
  try {
    decodeCoseEncrypt0(encoded, REYBEAM_COSE_PROFILE);
    return true;
  } catch (error) {
    if (error instanceof CoseProfileError) {
      return false;
    }
    throw error;
  }
}

export function decodeMessagingEnvelope(encoded: Uint8Array): CoseEncrypt0Parts {
  return decodeCoseEncrypt0(encoded, REYBEAM_COSE_PROFILE);
}

/** Heuristic for release-gate planted violations (raw UTF-8 without COSE wrapper). */
export function looksLikeUtf8PlaintextPayload(bytes: Uint8Array): boolean {
  if (bytes.length === 0) {
    return false;
  }
  if (isMessagingContentEndToEndEncrypted(bytes)) {
    return false;
  }
  const sample = bytes.subarray(0, Math.min(bytes.length, 64));
  let printable = 0;
  for (const byte of sample) {
    if (byte === 0x09 || byte === 0x0a || byte === 0x0d || (byte >= 0x20 && byte <= 0x7e)) {
      printable += 1;
    }
  }
  return printable * 100 >= sample.length * 85;
}

export type ReyBeamMessagingSealedEnvelope = Readonly<{
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly content_ciphertext: Uint8Array;
}>;

export function assertSealedMessagingEnvelope(
  envelope: ReyBeamMessagingSealedEnvelope,
): ReyBeamMessagingSealedEnvelope {
  if (!isMessagingContentEndToEndEncrypted(envelope.content_ciphertext)) {
    throw new Error('ReyBeam messaging content must be COSE_Encrypt0 end-to-end encrypted');
  }
  return envelope;
}