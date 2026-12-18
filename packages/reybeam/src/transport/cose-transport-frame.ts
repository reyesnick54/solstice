/**
 * ReyBeam Wave 3 on-air transport frame (canonical CBOR envelope + COSE_Sign1).
 *
 * Routing header fields are readable without decrypting the object ciphertext.
 * Authenticity binds header and payload via COSE_Sign1 over a canonical inner payload.
 */

import {
  type CborMap,
  type CborValue,
  cborMap,
  decodeCanonicalCbor,
  encodeCanonicalCbor,
} from '../codec/cbor.ts';
import {
  COSE_ALG_EDDSA,
  CoseProfileError,
  REYBEAM_COSE_PROFILE,
  buildReyBeamProtectedHeaders,
  decodeCoseSign1,
  encodeCoseSign1,
} from '../codec/cose-profile.ts';
import { asReyBeamObjectKey, type ReyBeamObjectKey } from '../ids.ts';
import { isTransportFragmentCountWithinLimit, REYBEAM_MAX_TRANSPORT_FRAGMENT_COUNT } from './limits.ts';

export const REYBEAM_TRANSPORT_FRAME_FORMAT_VERSION = 1 as const;

const WIRE_KEY_HEADER = 'header' as const;
const WIRE_KEY_PAYLOAD = 'payload' as const;
const WIRE_KEY_COSE_SIGNATURE = 'cose_signature' as const;

const HEADER_KEY_VERSION = 'version' as const;
const HEADER_KEY_OBJECT_KEY = 'object_key' as const;
const HEADER_KEY_FRAGMENT_INDEX = 'fragment_index' as const;
const HEADER_KEY_FRAGMENT_COUNT = 'fragment_count' as const;

export class ReyBeamTransportFrameError extends Error {
  override readonly name = 'ReyBeamTransportFrameError';
}

function frameErr(message: string): never {
  throw new ReyBeamTransportFrameError(message);
}

export type ReyBeamTransportFrameHeader = Readonly<{
  readonly version: number;
  readonly object_key: ReyBeamObjectKey;
  readonly fragment_index: number;
  readonly fragment_count: number;
}>;

export type ReyBeamTransportFrame = Readonly<{
  readonly header: ReyBeamTransportFrameHeader;
  /** Encrypted ReyBeam object bytes (opaque to relays). */
  readonly payload: Uint8Array;
  /** COSE_Sign1 bytes authenticating header routing and payload binding. */
  readonly cose_signature: Uint8Array;
}>;

export type ReyBeamTransportFrameMaterial = Readonly<{
  readonly header: ReyBeamTransportFrameHeader;
  readonly payload: Uint8Array;
}>;

export type ReyBeamTransportFrameSigner = Readonly<{
  sign(material: ReyBeamTransportFrameMaterial): Uint8Array;
}>;

export type ReyBeamTransportFrameVerifier = Readonly<{
  verify(frame: ReyBeamTransportFrame): boolean;
}>;

function assertNonEmptyBytes(label: string, bytes: Uint8Array): void {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
    frameErr(`${label} must be a non-empty byte string`);
  }
}

function assertFragmentBounds(header: ReyBeamTransportFrameHeader): void {
  if (!Number.isInteger(header.fragment_count) || header.fragment_count <= 0) {
    frameErr('fragment_count must be a positive integer');
  }
  if (!isTransportFragmentCountWithinLimit(header.fragment_count)) {
    frameErr(`fragment_count must not exceed ${REYBEAM_MAX_TRANSPORT_FRAGMENT_COUNT}`);
  }
  if (!Number.isInteger(header.fragment_index) || header.fragment_index < 0) {
    frameErr('fragment_index must be a non-negative integer');
  }
  if (header.fragment_index >= header.fragment_count) {
    frameErr('fragment_index must be less than fragment_count');
  }
}

function assertHeaderVersion(version: number): void {
  if (version !== REYBEAM_TRANSPORT_FRAME_FORMAT_VERSION) {
    frameErr(`unsupported transport frame header version ${String(version)}`);
  }
}

export function encodeTransportFrameHeaderMap(
  header: ReyBeamTransportFrameHeader,
): CborMap {
  assertHeaderVersion(header.version);
  assertFragmentBounds(header);
  return cborMap({
    [HEADER_KEY_VERSION]: header.version,
    [HEADER_KEY_OBJECT_KEY]: String(header.object_key),
    [HEADER_KEY_FRAGMENT_INDEX]: header.fragment_index,
    [HEADER_KEY_FRAGMENT_COUNT]: header.fragment_count,
  });
}

export function decodeTransportFrameHeaderMap(map: CborMap): ReyBeamTransportFrameHeader {
  const version = map.get(HEADER_KEY_VERSION);
  const objectKeyRaw = map.get(HEADER_KEY_OBJECT_KEY);
  const fragmentIndex = map.get(HEADER_KEY_FRAGMENT_INDEX);
  const fragmentCount = map.get(HEADER_KEY_FRAGMENT_COUNT);

  if (typeof version !== 'number' || !Number.isInteger(version)) {
    frameErr('header.version must be an integer');
  }
  assertHeaderVersion(version);

  if (typeof objectKeyRaw !== 'string' || !objectKeyRaw.trim()) {
    frameErr('header.object_key must be a non-empty string');
  }

  if (typeof fragmentIndex !== 'number' || !Number.isInteger(fragmentIndex)) {
    frameErr('header.fragment_index must be an integer');
  }
  if (typeof fragmentCount !== 'number' || !Number.isInteger(fragmentCount)) {
    frameErr('header.fragment_count must be an integer');
  }

  const header = Object.freeze({
    version,
    object_key: asReyBeamObjectKey(objectKeyRaw),
    fragment_index: fragmentIndex,
    fragment_count: fragmentCount,
  });
  assertFragmentBounds(header);
  return header;
}

/** Canonical COSE_Sign1 payload: binds routing header to ciphertext without decryption. */
export function buildTransportFrameSign1Payload(
  header: ReyBeamTransportFrameHeader,
  payload: Uint8Array,
): Uint8Array {
  assertNonEmptyBytes('payload', payload);
  const headerMap = encodeTransportFrameHeaderMap(header);
  return encodeCanonicalCbor(
    cborMap({
      [WIRE_KEY_HEADER]: headerMap,
      [WIRE_KEY_PAYLOAD]: payload,
    }),
  );
}

export function coseSign1ToBeSigned(protectedHeaders: CborMap, payload: Uint8Array): Uint8Array {
  const protectedBytes = encodeCanonicalCbor(protectedHeaders);
  const structure: CborValue[] = [
    'Signature1',
    protectedBytes,
    new Uint8Array(0),
    payload,
  ];
  return encodeCanonicalCbor(structure);
}

export function buildTransportFrameCoseSign1(
  material: ReyBeamTransportFrameMaterial,
  signature: Uint8Array,
): Uint8Array {
  assertNonEmptyBytes('signature', signature);
  const signPayload = buildTransportFrameSign1Payload(material.header, material.payload);
  const protectedHeaders = buildReyBeamProtectedHeaders(REYBEAM_COSE_PROFILE, 'sign', COSE_ALG_EDDSA);
  return encodeCoseSign1({
    protectedHeaders,
    unprotectedHeaders: new Map(),
    payload: signPayload,
    signature,
  });
}

export function encodeReyBeamTransportFrame(
  material: ReyBeamTransportFrameMaterial,
  signer: ReyBeamTransportFrameSigner,
): Uint8Array {
  const headerMap = encodeTransportFrameHeaderMap(material.header);
  const coseSignature = signer.sign(material);
  return encodeCanonicalCbor(
    cborMap({
      [WIRE_KEY_HEADER]: headerMap,
      [WIRE_KEY_PAYLOAD]: material.payload,
      [WIRE_KEY_COSE_SIGNATURE]: coseSignature,
    }),
  );
}

function expectWireMap(value: CborValue): CborMap {
  if (!(value instanceof Map)) {
    frameErr('transport frame body must be a CBOR map');
  }
  return value;
}

function expectWireField(map: CborMap, key: string): CborValue {
  const value = map.get(key);
  if (value === undefined) {
    frameErr(`missing transport frame field ${key}`);
  }
  return value;
}

function expectByteString(label: string, value: CborValue): Uint8Array {
  if (!(value instanceof Uint8Array)) {
    frameErr(`${label} must be a byte string`);
  }
  return value;
}

export function decodeReyBeamTransportFrame(encoded: Uint8Array): ReyBeamTransportFrame {
  const decoded = decodeCanonicalCbor(encoded);
  const wire = expectWireMap(decoded);

  const headerRaw = expectWireField(wire, WIRE_KEY_HEADER);
  const payload = expectByteString(WIRE_KEY_PAYLOAD, expectWireField(wire, WIRE_KEY_PAYLOAD));
  const coseSignature = expectByteString(
    WIRE_KEY_COSE_SIGNATURE,
    expectWireField(wire, WIRE_KEY_COSE_SIGNATURE),
  );

  if (!(headerRaw instanceof Map)) {
    frameErr('header must be a CBOR map');
  }

  const header = decodeTransportFrameHeaderMap(headerRaw);
  assertNonEmptyBytes('payload', payload);
  assertNonEmptyBytes('cose_signature', coseSignature);

  let signParts;
  try {
    signParts = decodeCoseSign1(coseSignature, REYBEAM_COSE_PROFILE);
  } catch (error) {
    if (error instanceof CoseProfileError) {
      frameErr(error.message);
    }
    throw error;
  }

  const expectedSignPayload = buildTransportFrameSign1Payload(header, payload);
  if (!byteEqual(signParts.payload ?? new Uint8Array(0), expectedSignPayload)) {
    frameErr('COSE signature payload does not match frame header and ciphertext binding');
  }

  return Object.freeze({
    header,
    payload,
    cose_signature: coseSignature,
  });
}

export function extractReyBeamTransportFrameRouting(
  frame: ReyBeamTransportFrame,
): ReyBeamTransportFrameHeader {
  return frame.header;
}

export function verifyReyBeamTransportFrameCoseBinding(
  frame: ReyBeamTransportFrame,
): CborMap {
  const signParts = decodeCoseSign1(frame.cose_signature, REYBEAM_COSE_PROFILE);
  const expectedSignPayload = buildTransportFrameSign1Payload(frame.header, frame.payload);
  if (!byteEqual(signParts.payload ?? new Uint8Array(0), expectedSignPayload)) {
    frameErr('COSE signature payload does not match frame header and ciphertext binding');
  }
  return signParts.protectedHeaders;
}

export function verifyReyBeamTransportFrameSignature(
  frame: ReyBeamTransportFrame,
  verifier: ReyBeamTransportFrameVerifier,
): void {
  verifyReyBeamTransportFrameCoseBinding(frame);
  if (!verifier.verify(frame)) {
    frameErr('transport frame COSE signature verification failed');
  }
}

function byteEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) {
    return false;
  }
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] !== right[i]) {
      return false;
    }
  }
  return true;
}