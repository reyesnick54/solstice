/**
 * Constrained COSE (RFC 9052) structure profile for ReyBeam objects.
 *
 * Wave 0: structure selection, header validation, and canonical CBOR wiring
 * only. No live signing or encryption is performed here.
 */

import {
  CborDecodeError,
  type CborMap,
  type CborValue,
  cborMap,
  decodeCanonicalCbor,
  encodeCanonicalCbor,
} from './cbor.ts';

/** COSE header parameter: algorithm. */
export const COSE_HEADER_ALG = 1 as const;
/** COSE header parameter: critical headers. */
export const COSE_HEADER_CRIT = 2 as const;

/** Private header: ReyBeam profile version (positive integer). */
export const REYBEAM_COSE_HEADER_PROFILE_VERSION = 256 as const;
/** Private header: ReyBeam domain separator (UTF-8 string). */
export const REYBEAM_COSE_HEADER_DOMAIN_SEPARATOR = 257 as const;

/** IANA COSE algorithm: ECDSA w/ SHA-256. */
export const COSE_ALG_ES256 = -7 as const;
/** IANA COSE algorithm: EdDSA. */
export const COSE_ALG_EDDSA = -8 as const;
/** IANA COSE algorithm: AES-GCM 256-bit. */
export const COSE_ALG_A256GCM = 3 as const;
/** IANA COSE algorithm: ChaCha20/Poly1305. */
export const COSE_ALG_CHACHA20_POLY1305 = 24 as const;

export const REYBEAM_COSE_PROFILE_VERSION = 1 as const;
export const REYBEAM_DOMAIN_SEPARATOR = 'reybeam.sunrey.v1' as const;

export type ReyBeamCosePurpose = 'sign' | 'encrypt';

export type ReyBeamCoseStructure = 'COSE_Sign1' | 'COSE_Encrypt0';

const SIGNING_ALGORITHMS: readonly number[] = Object.freeze([COSE_ALG_ES256, COSE_ALG_EDDSA]);
const ENCRYPTION_ALGORITHMS: readonly number[] = Object.freeze([
  COSE_ALG_A256GCM,
  COSE_ALG_CHACHA20_POLY1305,
]);

const KNOWN_CRITICAL_LABELS = new Set<number>([
  COSE_HEADER_ALG,
  REYBEAM_COSE_HEADER_PROFILE_VERSION,
  REYBEAM_COSE_HEADER_DOMAIN_SEPARATOR,
]);

const ALLOWED_COSE_HEADER_LABELS = new Set<number>([
  COSE_HEADER_ALG,
  COSE_HEADER_CRIT,
  REYBEAM_COSE_HEADER_PROFILE_VERSION,
  REYBEAM_COSE_HEADER_DOMAIN_SEPARATOR,
]);

export type ReyBeamCoseProfile = Readonly<{
  readonly version: number;
  readonly domainSeparator: string;
  readonly signing: Readonly<{
    readonly structure: 'COSE_Sign1';
    readonly allowedAlgorithms: readonly number[];
  }>;
  readonly encryption: Readonly<{
    readonly structure: 'COSE_Encrypt0';
    readonly allowedAlgorithms: readonly number[];
  }>;
}>;

export const REYBEAM_COSE_PROFILE: ReyBeamCoseProfile = Object.freeze({
  version: REYBEAM_COSE_PROFILE_VERSION,
  domainSeparator: REYBEAM_DOMAIN_SEPARATOR,
  signing: Object.freeze({
    structure: 'COSE_Sign1',
    allowedAlgorithms: SIGNING_ALGORITHMS,
  }),
  encryption: Object.freeze({
    structure: 'COSE_Encrypt0',
    allowedAlgorithms: ENCRYPTION_ALGORITHMS,
  }),
});

export class CoseProfileError extends Error {
  override readonly name = 'CoseProfileError';
}

function coseErr(message: string): never {
  throw new CoseProfileError(message);
}

export function selectCoseStructure(
  profile: ReyBeamCoseProfile,
  purpose: ReyBeamCosePurpose,
): ReyBeamCoseStructure {
  return purpose === 'sign' ? profile.signing.structure : profile.encryption.structure;
}

function assertAlgorithmAllowed(
  profile: ReyBeamCoseProfile,
  purpose: ReyBeamCosePurpose,
  algorithm: number,
): void {
  const allowed =
    purpose === 'sign' ? profile.signing.allowedAlgorithms : profile.encryption.allowedAlgorithms;
  if (!allowed.includes(algorithm)) {
    coseErr(`COSE algorithm ${algorithm} is not permitted for ${purpose}`);
  }
}

function assertCoseHeaderMapUsesIntegerLabels(map: CborMap, bucket: 'protected' | 'unprotected'): void {
  for (const key of map.keys()) {
    if (!/^\d+$/.test(key)) {
      coseErr(`COSE ${bucket} header map keys must be unsigned integer labels`);
    }
  }
}

function cborHeaderMapToNumbers(map: CborMap, bucket: 'protected' | 'unprotected'): Map<number, CborValue> {
  assertCoseHeaderMapUsesIntegerLabels(map, bucket);
  const out = new Map<number, CborValue>();
  for (const [key, value] of map.entries()) {
    out.set(+key, value);
  }
  return out;
}

function numbersToCborHeaderMap(headers: ReadonlyMap<number, CborValue>): CborMap {
  const entries: Record<string, CborValue> = {};
  const sorted = [...headers.entries()].sort((a, b) => a[0] - b[0]);
  for (const [label, value] of sorted) {
    entries[String(label)] = value;
  }
  return cborMap(entries);
}

export function buildReyBeamProtectedHeaders(
  profile: ReyBeamCoseProfile,
  purpose: ReyBeamCosePurpose,
  algorithm: number,
): CborMap {
  assertAlgorithmAllowed(profile, purpose, algorithm);
  const headers = new Map<number, CborValue>([
    [COSE_HEADER_ALG, algorithm],
    [REYBEAM_COSE_HEADER_PROFILE_VERSION, profile.version],
    [REYBEAM_COSE_HEADER_DOMAIN_SEPARATOR, profile.domainSeparator],
    [COSE_HEADER_CRIT, [COSE_HEADER_ALG, REYBEAM_COSE_HEADER_PROFILE_VERSION, REYBEAM_COSE_HEADER_DOMAIN_SEPARATOR]],
  ]);
  return numbersToCborHeaderMap(headers);
}

/** Canonical CBOR bytes of the protected header map (stored as a COSE bstr). */
function encodeProtectedBstr(headers: CborMap): Uint8Array {
  return encodeCanonicalCbor(headers);
}

function decodeProtectedBstr(bytes: Uint8Array): CborMap {
  const inner = decodeCanonicalCbor(bytes);
  if (!(inner instanceof Map)) {
    coseErr('COSE protected headers must be a CBOR map');
  }
  assertCoseHeaderMapUsesIntegerLabels(inner, 'protected');
  return inner;
}

function validateProtectedHeaders(
  profile: ReyBeamCoseProfile,
  purpose: ReyBeamCosePurpose,
  protectedHeaders: CborMap,
  unprotectedHeaders: CborMap,
): void {
  const merged = new Map<number, CborValue>();
  for (const [k, v] of cborHeaderMapToNumbers(protectedHeaders, 'protected')) {
    merged.set(k, v);
  }
  for (const [k, v] of cborHeaderMapToNumbers(unprotectedHeaders, 'unprotected')) {
    if (merged.has(k)) {
      coseErr('COSE header label appears in both protected and unprotected buckets');
    }
    merged.set(k, v);
  }

  const crit = merged.get(COSE_HEADER_CRIT);
  if (!Array.isArray(crit)) {
    coseErr('COSE crit header is required');
  }
  for (const label of crit) {
    if (typeof label !== 'number' || !Number.isInteger(label)) {
      coseErr('COSE crit labels must be integers');
    }
    if (!KNOWN_CRITICAL_LABELS.has(label)) {
      coseErr(`unsupported critical COSE header ${label}`);
    }
    if (!merged.has(label)) {
      coseErr(`critical header ${label} is missing`);
    }
  }

  for (const label of merged.keys()) {
    if (!ALLOWED_COSE_HEADER_LABELS.has(label)) {
      coseErr(`unsupported COSE header ${label}`);
    }
    if (label === COSE_HEADER_CRIT) {
      continue;
    }
    if (crit.includes(label) && !KNOWN_CRITICAL_LABELS.has(label)) {
      coseErr(`unsupported critical COSE header ${label}`);
    }
  }

  const alg = merged.get(COSE_HEADER_ALG);
  if (typeof alg !== 'number' || !Number.isInteger(alg)) {
    coseErr('COSE alg header is required');
  }
  assertAlgorithmAllowed(profile, purpose, alg);

  const version = merged.get(REYBEAM_COSE_HEADER_PROFILE_VERSION);
  if (version !== profile.version) {
    coseErr('reybeam COSE profile version mismatch');
  }
  const domain = merged.get(REYBEAM_COSE_HEADER_DOMAIN_SEPARATOR);
  if (domain !== profile.domainSeparator) {
    coseErr('reybeam COSE domain separator mismatch');
  }
}

export type CoseSign1Parts = Readonly<{
  readonly structure: 'COSE_Sign1';
  readonly protectedHeaders: CborMap;
  readonly unprotectedHeaders: CborMap;
  readonly payload: Uint8Array | null;
  readonly signature: Uint8Array;
}>;

export type CoseEncrypt0Parts = Readonly<{
  readonly structure: 'COSE_Encrypt0';
  readonly protectedHeaders: CborMap;
  readonly unprotectedHeaders: CborMap;
  readonly ciphertext: Uint8Array;
}>;

export function encodeCoseSign1(parts: Omit<CoseSign1Parts, 'structure'>): Uint8Array {
  assertCoseHeaderMapUsesIntegerLabels(parts.protectedHeaders, 'protected');
  assertCoseHeaderMapUsesIntegerLabels(parts.unprotectedHeaders, 'unprotected');
  const protectedBytes = encodeProtectedBstr(parts.protectedHeaders);
  const array: CborValue[] = [
    protectedBytes,
    parts.unprotectedHeaders,
    parts.payload ?? null,
    parts.signature,
  ];
  return encodeCanonicalCbor(array);
}

export function encodeCoseEncrypt0(parts: Omit<CoseEncrypt0Parts, 'structure'>): Uint8Array {
  assertCoseHeaderMapUsesIntegerLabels(parts.protectedHeaders, 'protected');
  assertCoseHeaderMapUsesIntegerLabels(parts.unprotectedHeaders, 'unprotected');
  const protectedBytes = encodeProtectedBstr(parts.protectedHeaders);
  const array: CborValue[] = [protectedBytes, parts.unprotectedHeaders, parts.ciphertext];
  return encodeCanonicalCbor(array);
}

function expectArray(value: CborValue, expectedLength: number): readonly CborValue[] {
  if (!Array.isArray(value) || value.length !== expectedLength) {
    coseErr('invalid COSE structure arity');
  }
  return value;
}

export function decodeCoseSign1(
  encoded: Uint8Array,
  profile: ReyBeamCoseProfile = REYBEAM_COSE_PROFILE,
): CoseSign1Parts {
  let decoded: CborValue;
  try {
    decoded = decodeCanonicalCbor(encoded);
  } catch (error) {
    if (error instanceof CborDecodeError) {
      coseErr(error.message);
    }
    throw error;
  }
  const items = expectArray(decoded, 4);
  const protectedRaw = items[0];
  const unprotected = items[1];
  const payload = items[2];
  const signature = items[3];
  if (!(protectedRaw instanceof Uint8Array)) {
    coseErr('COSE_Sign1 protected field must be a byte string');
  }
  if (!(unprotected instanceof Map)) {
    coseErr('COSE_Sign1 unprotected field must be a map');
  }
  if (payload !== null && !(payload instanceof Uint8Array)) {
    coseErr('COSE_Sign1 payload must be a byte string or null');
  }
  if (!(signature instanceof Uint8Array)) {
    coseErr('COSE_Sign1 signature must be a byte string');
  }
  const protectedHeaders = decodeProtectedBstr(protectedRaw);
  validateProtectedHeaders(profile, 'sign', protectedHeaders, unprotected);
  const payloadBytes: Uint8Array | null = payload;
  return Object.freeze({
    structure: 'COSE_Sign1' as const,
    protectedHeaders,
    unprotectedHeaders: unprotected,
    payload: payloadBytes,
    signature,
  });
}

export function decodeCoseEncrypt0(
  encoded: Uint8Array,
  profile: ReyBeamCoseProfile = REYBEAM_COSE_PROFILE,
): CoseEncrypt0Parts {
  let decoded: CborValue;
  try {
    decoded = decodeCanonicalCbor(encoded);
  } catch (error) {
    if (error instanceof CborDecodeError) {
      coseErr(error.message);
    }
    throw error;
  }
  const items = expectArray(decoded, 3);
  const protectedRaw = items[0];
  const unprotected = items[1];
  const ciphertext = items[2];
  if (!(protectedRaw instanceof Uint8Array)) {
    coseErr('COSE_Encrypt0 protected field must be a byte string');
  }
  if (!(unprotected instanceof Map)) {
    coseErr('COSE_Encrypt0 unprotected field must be a map');
  }
  if (!(ciphertext instanceof Uint8Array)) {
    coseErr('COSE_Encrypt0 ciphertext must be a byte string');
  }
  const protectedHeaders = decodeProtectedBstr(protectedRaw);
  validateProtectedHeaders(profile, 'encrypt', protectedHeaders, unprotected);
  return Object.freeze({
    structure: 'COSE_Encrypt0',
    protectedHeaders,
    unprotectedHeaders: unprotected,
    ciphertext,
  });
}

export function decodeCoseForPurpose(
  encoded: Uint8Array,
  profile: ReyBeamCoseProfile,
  purpose: ReyBeamCosePurpose,
): CoseSign1Parts | CoseEncrypt0Parts {
  const structure = selectCoseStructure(profile, purpose);
  if (structure === 'COSE_Sign1') {
    return decodeCoseSign1(encoded, profile);
  }
  return decodeCoseEncrypt0(encoded, profile);
}