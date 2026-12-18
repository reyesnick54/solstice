import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CborDecodeError,
  cborMap,
  decodeCanonicalCbor,
  encodeCanonicalCbor,
} from './cbor.ts';
import {
  COSE_ALG_EDDSA,
  COSE_ALG_A256GCM,
  COSE_HEADER_CRIT,
  CoseProfileError,
  REYBEAM_COSE_PROFILE,
  REYBEAM_COSE_PROFILE_VERSION,
  REYBEAM_DOMAIN_SEPARATOR,
  buildReyBeamProtectedHeaders,
  decodeCoseEncrypt0,
  decodeCoseSign1,
  encodeCoseEncrypt0,
  encodeCoseSign1,
  selectCoseStructure,
} from './cose-profile.ts';

function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

describe('canonical CBOR', () => {
  const fixture = cborMap({
    amount: 150000n,
    currency: 'USD',
    message: 'offline-transfer',
    meta: cborMap({
      version: 1,
      z_last: true,
    }),
    seq: 42,
  });

  const goldenHex =
    'a563736571182a646d657461a2667a5f6c617374f56776657273696f6e0166616d6f756e74d8dc1a000249f0676d657373616765706f66666c696e652d7472616e736665726863757272656e637963555344';

  it('byte-stable round-trip for a fixed ReyBeam-shaped object', () => {
    const encoded = encodeCanonicalCbor(fixture);
    assert.equal(hex(encoded), goldenHex);
    const decoded = decodeCanonicalCbor(encoded);
    assert.ok(decoded instanceof Map);
    assert.equal(decoded.get('currency'), 'USD');
    assert.equal(decoded.get('amount'), 150000n);
    const meta = decoded.get('meta');
    assert.ok(meta instanceof Map);
    assert.equal(meta.get('version'), 1);
    assert.equal(meta.get('z_last'), true);
    assert.equal(hex(encodeCanonicalCbor(decoded)), hex(encoded));
  });

  it('rejects non-canonical integer encodings', () => {
  const nonMinimal = Uint8Array.from([0x18, 0x00]);
    assert.throws(() => decodeCanonicalCbor(nonMinimal), CborDecodeError);
  });

  it('rejects map keys out of canonical order', () => {
    const badMap = Uint8Array.from([
      0xa2, 0x63, 0x66, 0x6f, 0x6f, 0x01, 0x63, 0x62, 0x61, 0x72, 0x02,
    ]);
    assert.throws(() => decodeCanonicalCbor(badMap), CborDecodeError);
  });
});

describe('ReyBeam COSE profile', () => {
  it('carries profile version and domain separator in protected headers', () => {
    const protectedHeaders = buildReyBeamProtectedHeaders(REYBEAM_COSE_PROFILE, 'sign', COSE_ALG_EDDSA);
    assert.equal(protectedHeaders.get(String(256)), REYBEAM_COSE_PROFILE_VERSION);
    assert.equal(protectedHeaders.get(String(257)), REYBEAM_DOMAIN_SEPARATOR);
    assert.deepEqual(protectedHeaders.get(String(COSE_HEADER_CRIT)), [
      1, 256, 257,
    ]);
  });

  it('selects Sign1 vs Encrypt0 structures by purpose', () => {
    assert.equal(selectCoseStructure(REYBEAM_COSE_PROFILE, 'sign'), 'COSE_Sign1');
    assert.equal(selectCoseStructure(REYBEAM_COSE_PROFILE, 'encrypt'), 'COSE_Encrypt0');
  });

  it('round-trips COSE_Sign1 under the profile', () => {
    const protectedHeaders = buildReyBeamProtectedHeaders(REYBEAM_COSE_PROFILE, 'sign', COSE_ALG_EDDSA);
    const payload = encodeCanonicalCbor(cborMap({ hello: 'reybeam' }));
    const signature = new Uint8Array([0xde, 0xad, 0xbe, 0xef]);
    const encoded = encodeCoseSign1({
      protectedHeaders,
      unprotectedHeaders: new Map(),
      payload,
      signature,
    });
    const decoded = decodeCoseSign1(encoded);
    assert.deepEqual(decoded.signature, signature);
    assert.deepEqual(decoded.payload, payload);
  });

  it('round-trips COSE_Encrypt0 under the profile', () => {
    const protectedHeaders = buildReyBeamProtectedHeaders(
      REYBEAM_COSE_PROFILE,
      'encrypt',
      COSE_ALG_A256GCM,
    );
    const ciphertext = new Uint8Array([1, 2, 3, 4]);
    const encoded = encodeCoseEncrypt0({
      protectedHeaders,
      unprotectedHeaders: new Map(),
      ciphertext,
    });
    const decoded = decodeCoseEncrypt0(encoded);
    assert.deepEqual(decoded.ciphertext, ciphertext);
  });

  it('encoding rejects non-integer COSE header labels in unprotected maps', () => {
    const protectedHeaders = buildReyBeamProtectedHeaders(REYBEAM_COSE_PROFILE, 'sign', COSE_ALG_EDDSA);
    assert.throws(
      () =>
        encodeCoseSign1({
          protectedHeaders,
          unprotectedHeaders: cborMap({ 'sim-mac': 'deadbeef' }),
          payload: null,
          signature: new Uint8Array([0]),
        }),
      CoseProfileError,
    );
  });

  it('decoding rejects unsupported critical fields', () => {
    const protectedHeaders = cborMap({
      '1': COSE_ALG_EDDSA,
      '256': REYBEAM_COSE_PROFILE_VERSION,
      '257': REYBEAM_DOMAIN_SEPARATOR,
      '2': [999],
    });
    const encoded = encodeCoseSign1({
      protectedHeaders,
      unprotectedHeaders: new Map(),
      payload: null,
      signature: new Uint8Array([0]),
    });
    assert.throws(() => decodeCoseSign1(encoded), CoseProfileError);
  });
});