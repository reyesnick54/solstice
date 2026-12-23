/**
 * RFC 9474 RSA blind signatures (RSABSSA-SHA384-PSS-Randomized) through the ADR-0054 pinned library
 * @cloudflare/blindrsa-ts 0.4.6. This module only invokes the library; no primitive is implemented here.
 *
 * Used by the SkyRey privacy plane (ADR-0055) for per-epoch participation tokens and reward vouchers:
 * the signer sees only a blinded message, and a finalized signature cannot be linked to the blinding
 * session that produced it.
 */

import type { webcrypto } from 'node:crypto';

import { RSABSSA } from '@cloudflare/blindrsa-ts';

export const SUITE_SUNREY_RSABSSA_SHA384_PSS_RANDOMIZED_V1 = 'sunrey-rsabssa-sha384-pss-randomized-v1' as const;
export const BLIND_RSA_MODULUS_BITS = 2048;

/** WebCrypto key handle (Node's webcrypto type, so callers need no DOM typings). */
export type BlindRsaKey = webcrypto.CryptoKey;

// The library is typed against the DOM CryptoKey; Node's webcrypto key is the same object at runtime.
type LibKey = Parameters<ReturnType<typeof RSABSSA.SHA384.PSS.Randomized>['blindSign']>[0];
const lib = (key: BlindRsaKey): LibKey => key as unknown as LibKey;

const suite = () => RSABSSA.SHA384.PSS.Randomized();

/**
 * The library reads `.buffer` in places, so a pooled Node Buffer (non-zero byteOffset) would hand it the
 * wrong bytes. Every input is copied into a fresh, exactly-sized Uint8Array first.
 */
function own(bytes: Uint8Array): Uint8Array {
  return Uint8Array.from(bytes);
}

export type BlindRsaKeyPair = Readonly<{
  readonly suiteId: typeof SUITE_SUNREY_RSABSSA_SHA384_PSS_RANDOMIZED_V1;
  readonly publicKey: BlindRsaKey;
  readonly privateKey: BlindRsaKey;
  /** SubjectPublicKeyInfo DER bytes, hex; what registries and verifiers store. */
  readonly publicKeySpkiHex: string;
}>;

export async function generateBlindRsaKeyPair(modulusBits: number = BLIND_RSA_MODULUS_BITS): Promise<BlindRsaKeyPair> {
  if (modulusBits < 2048) {
    throw new RangeError('blind RSA keys must be at least 2048 bits');
  }
  const { publicKey, privateKey } = await RSABSSA.SHA384.generateKey({
    publicExponent: Uint8Array.from([1, 0, 1]),
    modulusLength: modulusBits,
  });
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', publicKey as unknown as BlindRsaKey));
  return Object.freeze({
    suiteId: SUITE_SUNREY_RSABSSA_SHA384_PSS_RANDOMIZED_V1,
    publicKey: publicKey as unknown as BlindRsaKey,
    privateKey: privateKey as unknown as BlindRsaKey,
    publicKeySpkiHex: Buffer.from(spki).toString('hex'),
  });
}

export async function importBlindRsaPublicKey(publicKeySpkiHex: string): Promise<BlindRsaKey> {
  return crypto.subtle.importKey(
    'spki',
    own(Buffer.from(publicKeySpkiHex, 'hex')),
    { name: 'RSA-PSS', hash: 'SHA-384' },
    true,
    ['verify'],
  );
}

/** Client: randomize the message (RFC 9474 §4.1, 32-byte prefix). The prepared bytes are what gets signed. */
export function blindRsaPrepare(message: Uint8Array): Uint8Array {
  return suite().prepare(own(message));
}

/** Client: blind a prepared message. `inv` stays with the client. */
export async function blindRsaBlind(
  publicKey: BlindRsaKey,
  prepared: Uint8Array,
): Promise<Readonly<{ blindedMsg: Uint8Array; inv: Uint8Array }>> {
  const { blindedMsg, inv } = await suite().blind(lib(publicKey), own(prepared));
  return Object.freeze({ blindedMsg, inv });
}

/** Signer: sign a blinded message. The signer never sees the prepared message. */
export async function blindRsaBlindSign(privateKey: BlindRsaKey, blindedMsg: Uint8Array): Promise<Uint8Array> {
  return suite().blindSign(lib(privateKey), own(blindedMsg));
}

/** Client: unblind; the library verifies the result before returning it. */
export async function blindRsaFinalize(
  publicKey: BlindRsaKey,
  prepared: Uint8Array,
  blindSignature: Uint8Array,
  inv: Uint8Array,
): Promise<Uint8Array> {
  return suite().finalize(lib(publicKey), own(prepared), own(blindSignature), own(inv));
}

/** Anyone: verify a finalized signature over the prepared message. */
export async function blindRsaVerify(publicKey: BlindRsaKey, signature: Uint8Array, prepared: Uint8Array): Promise<boolean> {
  try {
    return await suite().verify(lib(publicKey), own(signature), own(prepared));
  } catch {
    return false;
  }
}

/** RFC 9474 randomized preparation prepends 32 random bytes; return the original message. */
export const BLIND_RSA_PREPARE_PREFIX_BYTES = 32;
export function blindRsaPreparedPayload(prepared: Uint8Array): Uint8Array {
  if (prepared.length <= BLIND_RSA_PREPARE_PREFIX_BYTES) {
    throw new RangeError('prepared message too short');
  }
  return prepared.subarray(BLIND_RSA_PREPARE_PREFIX_BYTES);
}
