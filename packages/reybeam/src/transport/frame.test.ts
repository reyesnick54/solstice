import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, verify } from 'node:crypto';
import { describe, it } from 'node:test';

import { cborMap, encodeCanonicalCbor } from '../codec/cbor.ts';
import {
  buildReyBeamProtectedHeaders,
  COSE_ALG_EDDSA,
  decodeCoseSign1,
  encodeCoseSign1,
  REYBEAM_COSE_PROFILE,
} from '../codec/cose-profile.ts';
import { asReyBeamObjectKey } from '../ids.ts';
import {
  REYBEAM_TRANSPORT_FRAME_FORMAT_VERSION,
  ReyBeamTransportFrameError,
  buildTransportFrameCoseSign1,
  buildTransportFrameSign1Payload,
  coseSign1ToBeSigned,
  decodeReyBeamTransportFrame,
  encodeReyBeamTransportFrame,
  encodeTransportFrameHeaderMap,
  extractReyBeamTransportFrameRouting,
  verifyReyBeamTransportFrameSignature,
  type ReyBeamTransportFrame,
  type ReyBeamTransportFrameHeader,
  type ReyBeamTransportFrameMaterial,
  type ReyBeamTransportFrameSigner,
  type ReyBeamTransportFrameVerifier,
} from './cose-transport-frame.ts';

function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function bytesEqual(left: Uint8Array, right: Uint8Array): boolean {
  return hex(left) === hex(right);
}

function createEd25519TransportFrameSigningPair(): Readonly<{
  signer: ReyBeamTransportFrameSigner;
  verifier: ReyBeamTransportFrameVerifier;
}> {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const protectedHeaders = buildReyBeamProtectedHeaders(REYBEAM_COSE_PROFILE, 'sign', COSE_ALG_EDDSA);

  const signer: ReyBeamTransportFrameSigner = Object.freeze({
    sign(material: ReyBeamTransportFrameMaterial): Uint8Array {
      const signPayload = buildTransportFrameSign1Payload(material.header, material.payload);
      const toSign = coseSign1ToBeSigned(protectedHeaders, signPayload);
      const signature = sign(null, Buffer.from(toSign), privateKey);
      return buildTransportFrameCoseSign1(material, new Uint8Array(signature));
    },
  });

  const verifier: ReyBeamTransportFrameVerifier = Object.freeze({
    verify(frame: ReyBeamTransportFrame): boolean {
      const signParts = decodeCoseSign1(frame.cose_signature, REYBEAM_COSE_PROFILE);
      const signPayload = buildTransportFrameSign1Payload(frame.header, frame.payload);
      if (hex(signParts.payload ?? new Uint8Array(0)) !== hex(signPayload)) {
        return false;
      }
      const toSign = coseSign1ToBeSigned(signParts.protectedHeaders, signPayload);
      return verify(null, Buffer.from(toSign), publicKey, Buffer.from(signParts.signature));
    },
  });

  return Object.freeze({ signer, verifier });
}

function sampleMaterial(overrides: Partial<ReyBeamTransportFrameHeader> = {}): ReyBeamTransportFrameMaterial {
  const header = Object.freeze({
    version: REYBEAM_TRANSPORT_FRAME_FORMAT_VERSION,
    object_key: asReyBeamObjectKey('origin:relay-test|obj:fragment-1'),
    fragment_index: 0,
    fragment_count: 3,
    ...overrides,
  });
  return Object.freeze({
    header,
    payload: Uint8Array.from([0x10, 0x20, 0x30, 0x40, 0x50]),
  });
}

describe('ReyBeam transport frame codec', () => {
  it('round-trips on-wire bytes byte-for-byte', () => {
    const { signer, verifier } = createEd25519TransportFrameSigningPair();
    const material = sampleMaterial();
    const encoded = encodeReyBeamTransportFrame(material, signer);
    const decoded = decodeReyBeamTransportFrame(encoded);
    assert.equal(decoded.header.object_key, material.header.object_key);
    assert.equal(decoded.header.fragment_index, material.header.fragment_index);
    assert.equal(decoded.header.fragment_count, material.header.fragment_count);
    assert.ok(bytesEqual(decoded.payload, material.payload));
    verifyReyBeamTransportFrameSignature(decoded, verifier);
    const reencoded = encodeReyBeamTransportFrame(
      { header: decoded.header, payload: decoded.payload },
      signer,
    );
    assert.equal(hex(reencoded), hex(encoded));
    assert.deepEqual(decodeReyBeamTransportFrame(reencoded), decoded);
  });

  it('exposes routing header without decrypting payload ciphertext', () => {
    const { signer } = createEd25519TransportFrameSigningPair();
    const material = sampleMaterial({ fragment_index: 2, fragment_count: 5 });
    const frame = decodeReyBeamTransportFrame(encodeReyBeamTransportFrame(material, signer));
    const routing = extractReyBeamTransportFrameRouting(frame);
    assert.equal(routing.fragment_index, 2);
    assert.equal(routing.fragment_count, 5);
    assert.equal(routing.object_key, material.header.object_key);
    assert.ok(bytesEqual(frame.payload, material.payload));
  });

  it('rejects tampered routing header fields', () => {
    const { signer, verifier } = createEd25519TransportFrameSigningPair();
    const decoded = decodeReyBeamTransportFrame(encodeReyBeamTransportFrame(sampleMaterial(), signer));
    const tamperedHeader = Object.freeze({ ...decoded.header, fragment_index: decoded.header.fragment_index + 1 });
    assert.throws(
      () =>
        verifyReyBeamTransportFrameSignature(
          Object.freeze({ ...decoded, header: tamperedHeader }),
          verifier,
        ),
      ReyBeamTransportFrameError,
    );
  });

  it('rejects tampered on-wire bytes', () => {
    const { signer } = createEd25519TransportFrameSigningPair();
    const encoded = encodeReyBeamTransportFrame(sampleMaterial(), signer);
    const tampered = Uint8Array.from(encoded);
    const tamperAt = Math.floor(tampered.length / 2);
    const prior = tampered[tamperAt] ?? 0;
    tampered[tamperAt] = prior ^ 0xff;
    assert.throws(() => decodeReyBeamTransportFrame(tampered), ReyBeamTransportFrameError);
  });

  it('rejects tampered payload bytes on decode', () => {
    const { signer, verifier } = createEd25519TransportFrameSigningPair();
    const decoded = decodeReyBeamTransportFrame(encodeReyBeamTransportFrame(sampleMaterial(), signer));
    const tamperedPayload = Uint8Array.from(decoded.payload);
    tamperedPayload[0] = (tamperedPayload[0] ?? 0) ^ 0xff;
    const tamperedWire = encodeCanonicalCbor(
      cborMap({
        header: encodeTransportFrameHeaderMap(decoded.header),
        payload: tamperedPayload,
        cose_signature: decoded.cose_signature,
      }),
    );
    assert.throws(() => decodeReyBeamTransportFrame(tamperedWire), ReyBeamTransportFrameError);
    assert.throws(
      () =>
        verifyReyBeamTransportFrameSignature(
          Object.freeze({ ...decoded, payload: tamperedPayload }),
          verifier,
        ),
      ReyBeamTransportFrameError,
    );
  });

  it('rejects tampered COSE signature bytes', () => {
    const { signer, verifier } = createEd25519TransportFrameSigningPair();
    const decoded = decodeReyBeamTransportFrame(encodeReyBeamTransportFrame(sampleMaterial(), signer));
    const badSig = Uint8Array.from(decoded.cose_signature);
    const sigTail = badSig.length - 1;
    badSig[sigTail] = (badSig[sigTail] ?? 0) ^ 0x80;
    const tampered = Object.freeze({ ...decoded, cose_signature: badSig });
    assert.throws(
      () => verifyReyBeamTransportFrameSignature(tampered, verifier),
      ReyBeamTransportFrameError,
    );
  });

  it('builds COSE signatures via canonical encoders (not ad-hoc bytes)', () => {
    const { signer } = createEd25519TransportFrameSigningPair();
    const material = sampleMaterial();
    const encoded = encodeReyBeamTransportFrame(material, signer);
    const frame = decodeReyBeamTransportFrame(encoded);

    const headerMap = encodeTransportFrameHeaderMap(material.header);
    const expectedSignPayload = encodeCanonicalCbor(
      cborMap({
        header: headerMap,
        payload: material.payload,
      }),
    );
    const protectedHeaders = buildReyBeamProtectedHeaders(REYBEAM_COSE_PROFILE, 'sign', COSE_ALG_EDDSA);
    const expectedCose = encodeCoseSign1({
      protectedHeaders,
      unprotectedHeaders: new Map(),
      payload: expectedSignPayload,
      signature: new Uint8Array(frame.cose_signature.slice(-64)),
    });

    assert.equal(
      hex(frame.cose_signature),
      hex(buildTransportFrameCoseSign1(material, frame.cose_signature.slice(-64))),
    );
    assert.equal(hex(frame.cose_signature), hex(expectedCose));
  });
});