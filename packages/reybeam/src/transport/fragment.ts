import { hmacSha256Hex, verifyHmacSha256Hex } from '@solstice/security';

import type { ReyBeamEnvelopeDigest, ReyBeamObjectId } from '../ids.ts';
import {
  computeEnvelopeDigest,
  canonicalAuthenticatedEnvelopeJson,
} from '../object/envelope-identity.ts';
import type { ReyBeamAuthenticatedEnvelope } from '../object/types.ts';
import { encodeBytes, encodeString, encodeU32 } from '../wire/codec.ts';
import { isTransportFragmentCountWithinLimit, REYBEAM_MAX_TRANSPORT_FRAGMENT_COUNT } from './limits.ts';

export const REYBEAM_FRAGMENT_SCHEMA_VERSION = 1 as const;

/** Domain separator for fragment HMAC keys (simulation-only; no live transport). */
export const REYBEAM_FRAGMENT_AUTHENTICATOR_DOMAIN = 'reybeam.transport.fragment.v0' as const;

function integerMax(left: number, right: number): number {
  return left > right ? left : right;
}

function integerMin(left: number, right: number): number {
  return left < right ? left : right;
}

function divCeil(numerator: number, denominator: number): number {
  if (denominator <= 0) {
    throw new TypeError('divisor must be positive');
  }
  const quotient = (numerator / denominator) | 0;
  return numerator % denominator === 0 ? quotient : quotient + 1;
}

function binarySearchUpperMid(low: number, high: number): number {
  return low + (((high - low + 1) / 2) | 0);
}

/**
 * Serialized authenticated envelope bytes (typically UTF-8 canonical JSON).
 * {@link envelope_digest} binds identity for deduplication and must match after reassembly.
 */
export type FragmentableTransportObject = Readonly<{
  readonly object_id: ReyBeamObjectId;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly object_bytes: Uint8Array;
}>;

export type LinkMtuConfig = Readonly<{
  readonly mtu_bytes: number;
}>;

export type ReyBeamTransportFragment = Readonly<{
  readonly schema_version: typeof REYBEAM_FRAGMENT_SCHEMA_VERSION;
  readonly object_id: ReyBeamObjectId;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly fragment_index: number;
  readonly fragment_count: number;
  readonly payload_slice: Uint8Array;
  readonly fragment_authenticator: string;
}>;

export type ReassembledTransportObject = Readonly<{
  readonly object_id: ReyBeamObjectId;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly object_bytes: Uint8Array;
}>;

export class ReyBeamFragmentError extends Error {
  readonly code:
    | 'INVALID_MTU'
    | 'EMPTY_OBJECT'
    | 'FRAGMENT_TOO_LARGE'
    | 'IDENTITY_MISMATCH'
    | 'INVALID_FRAGMENT'
    | 'AUTHENTICATOR_MISMATCH'
    | 'INCOMPLETE'
    | 'INTEGRITY_FAILURE';

  constructor(
    code:
      | 'INVALID_MTU'
      | 'EMPTY_OBJECT'
      | 'FRAGMENT_TOO_LARGE'
      | 'IDENTITY_MISMATCH'
      | 'INVALID_FRAGMENT'
      | 'AUTHENTICATOR_MISMATCH'
      | 'INCOMPLETE'
      | 'INTEGRITY_FAILURE',
    message: string,
  ) {
    super(message);
    this.name = 'ReyBeamFragmentError';
    this.code = code;
  }
}

export type IngestFragmentOutcome =
  | Readonly<{
      readonly kind: 'accepted';
      readonly fragment_index: number;
      readonly fragments_received: number;
      readonly fragments_total: number;
      readonly duplicate: boolean;
    }>
  | Readonly<{ readonly kind: 'rejected'; readonly reason: string }>;

export type ReassemblyOutcome =
  | Readonly<{
      readonly kind: 'incomplete';
      readonly missing_fragment_indices: readonly number[];
      readonly fragments_received: number;
      readonly fragments_total: number;
    }>
  | Readonly<{ readonly kind: 'integrity_failure'; readonly reason: string }>
  | Readonly<{ readonly kind: 'complete'; readonly object: ReassembledTransportObject }>;

export function envelopeBytesFromAuthenticatedEnvelope(
  envelope: ReyBeamAuthenticatedEnvelope,
): Uint8Array {
  const json = canonicalAuthenticatedEnvelopeJson(envelope);
  return new TextEncoder().encode(json);
}

export function verifyObjectBytesAgainstEnvelopeDigest(
  object_bytes: Uint8Array,
  expected_digest: ReyBeamEnvelopeDigest,
): boolean {
  let envelope: ReyBeamAuthenticatedEnvelope;
  try {
    const json = new TextDecoder('utf-8', { fatal: true }).decode(object_bytes);
    envelope = JSON.parse(json) as ReyBeamAuthenticatedEnvelope;
  } catch {
    return false;
  }
  try {
    return computeEnvelopeDigest(envelope) === expected_digest;
  } catch {
    return false;
  }
}

function fragmentHmacKey(envelope_digest: ReyBeamEnvelopeDigest): string {
  return `${REYBEAM_FRAGMENT_AUTHENTICATOR_DOMAIN}|${envelope_digest}`;
}

function unsignedFragmentBytes(
  fragment: Omit<ReyBeamTransportFragment, 'fragment_authenticator' | 'schema_version'>,
): Uint8Array {
  return new Uint8Array(
    Buffer.concat([
      encodeU32(REYBEAM_FRAGMENT_SCHEMA_VERSION),
      encodeString(fragment.object_id),
      encodeString(fragment.envelope_digest),
      encodeU32(fragment.fragment_index),
      encodeU32(fragment.fragment_count),
      encodeBytes(fragment.payload_slice),
    ]),
  );
}

function computeFragmentAuthenticator(
  fragment: Omit<ReyBeamTransportFragment, 'fragment_authenticator' | 'schema_version'>,
): string {
  return hmacSha256Hex(
    fragmentHmacKey(fragment.envelope_digest),
    Buffer.from(unsignedFragmentBytes(fragment)),
  );
}

export function encodeTransportFragment(fragment: ReyBeamTransportFragment): Uint8Array {
  const body = unsignedFragmentBytes(fragment);
  return new Uint8Array(
    Buffer.concat([body, encodeString(fragment.fragment_authenticator)]),
  );
}

export function decodeTransportFragment(encoded: Uint8Array): ReyBeamTransportFragment {
  const buf = Buffer.from(encoded);
  let offset = 0;

  const readU32 = (): number => {
    if (offset + 4 > buf.length) {
      throw new ReyBeamFragmentError('INVALID_FRAGMENT', 'truncated fragment header');
    }
    const value = buf.readUInt32BE(offset);
    offset += 4;
    return value;
  };

  const readBytes = (): Uint8Array => {
    const len = readU32();
    if (offset + len > buf.length) {
      throw new ReyBeamFragmentError('INVALID_FRAGMENT', 'truncated fragment payload');
    }
    const slice = buf.subarray(offset, offset + len);
    offset += len;
    return new Uint8Array(slice);
  };

  const readString = (): string => {
    const bytes = readBytes();
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw new ReyBeamFragmentError('INVALID_FRAGMENT', 'invalid UTF-8 in fragment string field');
    }
  };

  const schema_version = readU32();
  if (schema_version !== REYBEAM_FRAGMENT_SCHEMA_VERSION) {
    throw new ReyBeamFragmentError('INVALID_FRAGMENT', 'unsupported fragment schema version');
  }

  const object_id = readString() as ReyBeamObjectId;
  const envelope_digest = readString() as ReyBeamEnvelopeDigest;
  const fragment_index = readU32();
  const fragment_count = readU32();
  const payload_slice = readBytes();

  if (offset >= buf.length) {
    throw new ReyBeamFragmentError('INVALID_FRAGMENT', 'missing fragment authenticator');
  }
  const fragment_authenticator = readString();

  if (offset !== buf.length) {
    throw new ReyBeamFragmentError('INVALID_FRAGMENT', 'trailing fragment bytes');
  }

  if (!isTransportFragmentCountWithinLimit(fragment_count)) {
    throw new ReyBeamFragmentError(
      'INVALID_FRAGMENT',
      `fragment_count exceeds maximum ${REYBEAM_MAX_TRANSPORT_FRAGMENT_COUNT}`,
    );
  }
  if (fragment_index >= fragment_count) {
    throw new ReyBeamFragmentError('INVALID_FRAGMENT', 'fragment index out of range');
  }

  const candidate: Omit<ReyBeamTransportFragment, 'fragment_authenticator' | 'schema_version'> = {
    object_id,
    envelope_digest,
    fragment_index,
    fragment_count,
    payload_slice,
  };

  if (
    !verifyHmacSha256Hex(
      fragmentHmacKey(envelope_digest),
      Buffer.from(unsignedFragmentBytes(candidate)),
      fragment_authenticator,
    )
  ) {
    throw new ReyBeamFragmentError('AUTHENTICATOR_MISMATCH', 'fragment authenticator verification failed');
  }

  return Object.freeze({
    schema_version: REYBEAM_FRAGMENT_SCHEMA_VERSION,
    ...candidate,
    fragment_authenticator,
  });
}

function encodedFragmentLength(
  object_id: ReyBeamObjectId,
  envelope_digest: ReyBeamEnvelopeDigest,
  fragment_index: number,
  fragment_count: number,
  sliceLen: number,
): number {
  const authenticator = computeFragmentAuthenticator({
    object_id,
    envelope_digest,
    fragment_index,
    fragment_count,
    payload_slice: new Uint8Array(sliceLen),
  });
  const fragment: ReyBeamTransportFragment = Object.freeze({
    schema_version: REYBEAM_FRAGMENT_SCHEMA_VERSION,
    object_id,
    envelope_digest,
    fragment_index,
    fragment_count,
    payload_slice: new Uint8Array(sliceLen),
    fragment_authenticator: authenticator,
  });
  return encodeTransportFragment(fragment).length;
}

function resolveMaxPayloadSliceBytes(
  mtu: number,
  object_id: ReyBeamObjectId,
  envelope_digest: ReyBeamEnvelopeDigest,
  fragment_count: number,
  fragment_index: number,
): number {
  let low = 0;
  let high = mtu > 0 ? mtu : 0;
  while (low < high) {
    const mid = binarySearchUpperMid(low, high);
    if (encodedFragmentLength(object_id, envelope_digest, fragment_index, fragment_count, mid) <= mtu) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return low;
}

function assertValidMtu(mtu: number): void {
  if (!Number.isInteger(mtu) || mtu < 64) {
    throw new ReyBeamFragmentError('INVALID_MTU', 'mtu_bytes must be an integer >= 64');
  }
}

/**
 * Splits {@link input.object_bytes} into ordered fragments such that each encoded
 * fragment is at most {@link mtu.mtu_bytes}. Identity fields are copied unchanged.
 */
export function fragmentTransportObject(
  input: FragmentableTransportObject,
  mtu: LinkMtuConfig,
): readonly ReyBeamTransportFragment[] {
  assertValidMtu(mtu.mtu_bytes);
  if (input.object_bytes.length === 0) {
    throw new ReyBeamFragmentError('EMPTY_OBJECT', 'cannot fragment empty object bytes');
  }

  const { object_id, envelope_digest, object_bytes } = input;

  // Estimate fragment count from a single-frame slice budget, then refine.
  let maxSlice = resolveMaxPayloadSliceBytes(
    mtu.mtu_bytes,
    object_id,
    envelope_digest,
    1,
    0,
  );
  if (maxSlice < 1) {
    throw new ReyBeamFragmentError('FRAGMENT_TOO_LARGE', 'mtu_bytes too small for fragment headers');
  }

  let fragment_count = integerMax(1, divCeil(object_bytes.length, maxSlice));
  for (let attempt = 0; attempt < 8; attempt += 1) {
    maxSlice = resolveMaxPayloadSliceBytes(
      mtu.mtu_bytes,
      object_id,
      envelope_digest,
      fragment_count,
      0,
    );
    if (maxSlice < 1) {
      throw new ReyBeamFragmentError('FRAGMENT_TOO_LARGE', 'mtu_bytes too small for fragment headers');
    }
    const needed = integerMax(1, divCeil(object_bytes.length, maxSlice));
    if (needed === fragment_count) {
      break;
    }
    fragment_count = needed;
  }

  const fragments: ReyBeamTransportFragment[] = [];
  for (let index = 0; index < fragment_count; index += 1) {
    const begin = index * maxSlice;
    const end = integerMin(object_bytes.length, begin + maxSlice);
    const payload_slice = object_bytes.subarray(begin, end);
    const unsigned = {
      object_id,
      envelope_digest,
      fragment_index: index,
      fragment_count,
      payload_slice,
    };
    const fragment_authenticator = computeFragmentAuthenticator(unsigned);
    const encoded = encodeTransportFragment(
      Object.freeze({
        schema_version: REYBEAM_FRAGMENT_SCHEMA_VERSION,
        ...unsigned,
        fragment_authenticator,
      }),
    );
    if (encoded.length > mtu.mtu_bytes) {
      throw new ReyBeamFragmentError('FRAGMENT_TOO_LARGE', 'encoded fragment exceeds mtu_bytes');
    }
    fragments.push(
      Object.freeze({
        schema_version: REYBEAM_FRAGMENT_SCHEMA_VERSION,
        ...unsigned,
        fragment_authenticator,
      }),
    );
  }

  return Object.freeze(fragments);
}

export type FragmentReassemblyBuffer = Readonly<{
  readonly object_id: ReyBeamObjectId | null;
  readonly envelope_digest: ReyBeamEnvelopeDigest | null;
  readonly fragments_total: number | null;
  readonly slices: ReadonlyMap<number, Uint8Array>;
}>;

export function createFragmentReassemblyBuffer(): FragmentReassemblyBuffer {
  return Object.freeze({
    object_id: null,
    envelope_digest: null,
    fragments_total: null,
    slices: new Map(),
  });
}

function bindingMatches(
  buffer: FragmentReassemblyBuffer,
  fragment: ReyBeamTransportFragment,
): boolean {
  if (buffer.object_id !== null && buffer.object_id !== fragment.object_id) {
    return false;
  }
  if (buffer.envelope_digest !== null && buffer.envelope_digest !== fragment.envelope_digest) {
    return false;
  }
  if (buffer.fragments_total !== null && buffer.fragments_total !== fragment.fragment_count) {
    return false;
  }
  return true;
}

export function ingestTransportFragment(
  buffer: FragmentReassemblyBuffer,
  fragment: ReyBeamTransportFragment,
): Readonly<{ buffer: FragmentReassemblyBuffer; outcome: IngestFragmentOutcome }> {
  if (!isTransportFragmentCountWithinLimit(fragment.fragment_count)) {
    return {
      buffer,
      outcome: {
        kind: 'rejected',
        reason: `fragment_count exceeds maximum ${REYBEAM_MAX_TRANSPORT_FRAGMENT_COUNT}`,
      },
    };
  }
  if (fragment.fragment_index >= fragment.fragment_count) {
    return {
      buffer,
      outcome: { kind: 'rejected', reason: 'fragment index out of range' },
    };
  }

  if (!bindingMatches(buffer, fragment)) {
    return {
      buffer,
      outcome: {
        kind: 'rejected',
        reason: 'fragment identity does not match reassembly buffer',
      },
    };
  }

  const unsigned = {
    object_id: fragment.object_id,
    envelope_digest: fragment.envelope_digest,
    fragment_index: fragment.fragment_index,
    fragment_count: fragment.fragment_count,
    payload_slice: fragment.payload_slice,
  };
  if (
    !verifyHmacSha256Hex(
      fragmentHmacKey(fragment.envelope_digest),
      Buffer.from(unsignedFragmentBytes(unsigned)),
      fragment.fragment_authenticator,
    )
  ) {
    return {
      buffer,
      outcome: { kind: 'rejected', reason: 'fragment authenticator verification failed' },
    };
  }

  const priorSlice = buffer.slices.get(fragment.fragment_index);
  const duplicate = priorSlice !== undefined;
  const slices = new Map(buffer.slices);
  if (duplicate) {
    if (
      priorSlice.length !== fragment.payload_slice.length ||
      Buffer.compare(Buffer.from(priorSlice), Buffer.from(fragment.payload_slice)) !== 0
    ) {
      return {
        buffer,
        outcome: { kind: 'rejected', reason: 'conflicting duplicate fragment index' },
      };
    }
  } else {
    slices.set(fragment.fragment_index, fragment.payload_slice);
  }

  const next: FragmentReassemblyBuffer = Object.freeze({
    object_id: buffer.object_id ?? fragment.object_id,
    envelope_digest: buffer.envelope_digest ?? fragment.envelope_digest,
    fragments_total: buffer.fragments_total ?? fragment.fragment_count,
    slices,
  });

  return {
    buffer: next,
    outcome: {
      kind: 'accepted',
      fragment_index: fragment.fragment_index,
      fragments_received: slices.size,
      fragments_total: next.fragments_total ?? fragment.fragment_count,
      duplicate,
    },
  };
}

export function missingTransportFragmentIndices(
  buffer: FragmentReassemblyBuffer,
): readonly number[] {
  if (buffer.fragments_total === null) {
    return Object.freeze([]);
  }
  const missing: number[] = [];
  for (let index = 0; index < buffer.fragments_total; index += 1) {
    if (!buffer.slices.has(index)) {
      missing.push(index);
    }
  }
  return Object.freeze(missing);
}

function concatenateOrderedSlices(
  fragments_total: number,
  slices: ReadonlyMap<number, Uint8Array>,
): Uint8Array {
  const parts: Uint8Array[] = [];
  let total = 0;
  for (let index = 0; index < fragments_total; index += 1) {
    const slice = slices.get(index);
    if (!slice) {
      throw new ReyBeamFragmentError('INCOMPLETE', `missing fragment index ${index}`);
    }
    parts.push(slice);
    total += slice.length;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/**
 * Attempts reassembly only when every fragment index is present. Never returns a
 * partial object. Verifies {@link envelope_digest} with Wave 0 digest rules.
 */
export function tryReassembleTransportObject(buffer: FragmentReassemblyBuffer): ReassemblyOutcome {
  if (buffer.fragments_total === null || buffer.object_id === null || buffer.envelope_digest === null) {
    return {
      kind: 'incomplete',
      missing_fragment_indices: Object.freeze([]),
      fragments_received: buffer.slices.size,
      fragments_total: 0,
    };
  }

  if (!isTransportFragmentCountWithinLimit(buffer.fragments_total)) {
    return {
      kind: 'integrity_failure',
      reason: `fragment_count exceeds maximum ${REYBEAM_MAX_TRANSPORT_FRAGMENT_COUNT}`,
    };
  }

  const missing = missingTransportFragmentIndices(buffer);
  if (missing.length > 0) {
    return {
      kind: 'incomplete',
      missing_fragment_indices: missing,
      fragments_received: buffer.slices.size,
      fragments_total: buffer.fragments_total,
    };
  }

  let object_bytes: Uint8Array;
  try {
    object_bytes = concatenateOrderedSlices(buffer.fragments_total, buffer.slices);
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'reassembly failed';
    return { kind: 'integrity_failure', reason };
  }

  if (!verifyObjectBytesAgainstEnvelopeDigest(object_bytes, buffer.envelope_digest)) {
    return {
      kind: 'integrity_failure',
      reason: 'reassembled object bytes do not match envelope_digest',
    };
  }

  return {
    kind: 'complete',
    object: Object.freeze({
      object_id: buffer.object_id,
      envelope_digest: buffer.envelope_digest,
      object_bytes,
    }),
  };
}

export function reassembleTransportFragments(
  fragments: readonly ReyBeamTransportFragment[],
): ReassemblyOutcome {
  let buffer = createFragmentReassemblyBuffer();
  for (const fragment of fragments) {
    const { buffer: next, outcome } = ingestTransportFragment(buffer, fragment);
    if (outcome.kind === 'rejected') {
      return { kind: 'integrity_failure', reason: outcome.reason };
    }
    buffer = next;
  }
  return tryReassembleTransportObject(buffer);
}