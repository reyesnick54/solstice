import { sha256Hex } from '@solstice/security';

import type { ImmutableApplicationObject } from '../application/application-object.ts';
import type { ReyBeamBundleId, ReyBeamEnvelopeDigest, ReyBeamObjectId, ReyBeamObjectKey } from '../ids.ts';
import type { TransportWireFrame } from './frame.ts';
import { encodeTransportWireFrame, REYBEAM_TRANSPORT_FRAME_SCHEMA_VERSION } from './frame.ts';
import { isTransportFragmentCountWithinLimit, REYBEAM_MAX_TRANSPORT_FRAGMENT_COUNT } from './limits.ts';
import { stableRelayObjectBytes, verifyRelayObjectBytes } from './relay-serialize.ts';

export type FragmentableTransportObject = Readonly<{
  readonly bundle_id: ReyBeamBundleId;
  readonly object_id: ReyBeamObjectId;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly payload: Uint8Array;
  readonly max_fragment_payload_bytes: number;
}>;

export type FragmentSet = Readonly<{
  readonly bundle_id: ReyBeamBundleId;
  readonly object_id: ReyBeamObjectId;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly fragment_total: number;
  readonly frames: readonly TransportWireFrame[];
  readonly payload_digest: string;
}>;

function assertPositiveChunkSize(max: number): void {
  if (!Number.isInteger(max) || max < 16) {
    throw new TypeError('max_fragment_payload_bytes must be at least 16');
  }
}

export function computeFragmentPayloadDigest(payload: Uint8Array): string {
  return sha256Hex(`reybeam/fragment-payload|${Buffer.from(payload).toString('hex')}`);
}

/**
 * Splits a transport object payload into frames. Each frame carries the same envelope_digest.
 */
export type TransportFragmentFrameTemplate = Readonly<{
  hop_remaining: number;
  ingress_domain: TransportWireFrame['ingress_domain'];
  egress_domain: TransportWireFrame['egress_domain'];
  relay_node_domain: TransportWireFrame['relay_node_domain'];
  selected_profile: TransportWireFrame['selected_profile'];
  transport_scope: TransportWireFrame['transport_scope'];
  observed_at: TransportWireFrame['observed_at'];
}>;

export function fragmentTransportObject(
  input: FragmentableTransportObject,
  frameTemplate: TransportFragmentFrameTemplate,
): FragmentSet {
  assertPositiveChunkSize(input.max_fragment_payload_bytes);
  const payload = input.payload;
  const fragment_total =
    payload.length === 0
      ? 1
      : (payload.length + input.max_fragment_payload_bytes - 1) / input.max_fragment_payload_bytes | 0;
  const frames: TransportWireFrame[] = [];
  for (let index = 0; index < fragment_total; index += 1) {
    const start = index * input.max_fragment_payload_bytes;
    const end = Math.min(payload.length, start + input.max_fragment_payload_bytes);
    const chunk = payload.subarray(start, end);
    const frame: TransportWireFrame = Object.freeze({
      schema_version: REYBEAM_TRANSPORT_FRAME_SCHEMA_VERSION,
      frame_id: '',
      bundle_id: input.bundle_id,
      object_id: input.object_id,
      envelope_digest: input.envelope_digest,
      fragment_index: index,
      fragment_total,
      hop_remaining: frameTemplate.hop_remaining,
      ingress_domain: frameTemplate.ingress_domain,
      egress_domain: frameTemplate.egress_domain,
      relay_node_domain: frameTemplate.relay_node_domain,
      selected_profile: frameTemplate.selected_profile,
      transport_scope: frameTemplate.transport_scope,
      observed_at: frameTemplate.observed_at,
      payload: Uint8Array.from(chunk),
    });
    const encoded = encodeTransportWireFrame(frame);
    frames.push(
      Object.freeze({
        ...frame,
        frame_id: encoded.frame_id,
      }),
    );
  }
  return Object.freeze({
    bundle_id: input.bundle_id,
    object_id: input.object_id,
    envelope_digest: input.envelope_digest,
    fragment_total,
    frames: Object.freeze(frames),
    payload_digest: computeFragmentPayloadDigest(payload),
  });
}

export type ReassemblyFailure =
  | { readonly code: 'FRAGMENT_SET_INCOMPLETE'; readonly missing_index: number }
  | { readonly code: 'ENVELOPE_DIGEST_MISMATCH'; readonly expected: ReyBeamEnvelopeDigest; readonly actual: ReyBeamEnvelopeDigest }
  | { readonly code: 'FRAGMENT_TOTAL_MISMATCH' }
  | { readonly code: 'BUNDLE_ID_MISMATCH' }
  | { readonly code: 'FRAGMENT_INDEX_CONFLICT'; readonly fragment_index: number }
  | { readonly code: 'FRAGMENT_TOTAL_EXCEEDED'; readonly fragment_total: number; readonly max: number };

export type ReassemblyResult =
  | Readonly<{ readonly ok: true; readonly payload: Uint8Array; readonly envelope_digest: ReyBeamEnvelopeDigest }>
  | Readonly<{ readonly ok: false; readonly failure: ReassemblyFailure }>;

export function reassembleTransportFragments(frames: readonly TransportWireFrame[]): ReassemblyResult {
  if (frames.length === 0) {
    return { ok: false, failure: { code: 'FRAGMENT_SET_INCOMPLETE', missing_index: 0 } };
  }
  const bundle_id = frames[0]!.bundle_id;
  const object_id = frames[0]!.object_id;
  const envelope_digest = frames[0]!.envelope_digest;
  const fragment_total = frames[0]!.fragment_total;
  if (!isTransportFragmentCountWithinLimit(fragment_total)) {
    return {
      ok: false,
      failure: {
        code: 'FRAGMENT_TOTAL_EXCEEDED',
        fragment_total,
        max: REYBEAM_MAX_TRANSPORT_FRAGMENT_COUNT,
      },
    };
  }
  const byIndex = new Map<number, TransportWireFrame>();
  for (const frame of frames) {
    if (frame.bundle_id !== bundle_id) {
      return { ok: false, failure: { code: 'BUNDLE_ID_MISMATCH' } };
    }
    if (frame.envelope_digest !== envelope_digest) {
      return {
        ok: false,
        failure: { code: 'ENVELOPE_DIGEST_MISMATCH', expected: envelope_digest, actual: frame.envelope_digest },
      };
    }
    if (frame.fragment_total !== fragment_total) {
      return { ok: false, failure: { code: 'FRAGMENT_TOTAL_MISMATCH' } };
    }
    const prior = byIndex.get(frame.fragment_index);
    if (prior !== undefined) {
      if (
        prior.payload.length !== frame.payload.length ||
        Buffer.compare(Buffer.from(prior.payload), Buffer.from(frame.payload)) !== 0
      ) {
        return { ok: false, failure: { code: 'FRAGMENT_INDEX_CONFLICT', fragment_index: frame.fragment_index } };
      }
      continue;
    }
    byIndex.set(frame.fragment_index, frame);
  }
  const parts: Uint8Array[] = [];
  for (let index = 0; index < fragment_total; index += 1) {
    const part = byIndex.get(index);
    if (!part) {
      return { ok: false, failure: { code: 'FRAGMENT_SET_INCOMPLETE', missing_index: index } };
    }
    parts.push(part.payload);
  }
  const payload = Uint8Array.from(Buffer.concat(parts.map((part) => Buffer.from(part))));
  return Object.freeze({ ok: true, payload, envelope_digest });
}

export type ReyBeamRelayFragment = Readonly<{
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly fragment_index: number;
  readonly fragments_total: number;
  readonly payload_chunk: Uint8Array;
}>;

export type ReyBeamFragmentReassembly = Readonly<{
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly fragments_total: number;
  readonly chunks: ReadonlyMap<number, Uint8Array>;
}>;

export function fragmentRelayObject(
  object: ImmutableApplicationObject,
  maxChunkBytes: number,
): readonly ReyBeamRelayFragment[] {
  const bytes = stableRelayObjectBytes(object);
  if (maxChunkBytes < 16) {
    throw new TypeError('maxChunkBytes must be at least 16');
  }
  let fragmentsTotal = 0;
  let remaining = bytes.length === 0 ? 1 : bytes.length;
  while (remaining > 0) {
    fragmentsTotal += 1;
    remaining -= maxChunkBytes;
  }
  const fragments: ReyBeamRelayFragment[] = [];
  for (let index = 0; index < fragmentsTotal; index += 1) {
    const start = index * maxChunkBytes;
    const end = Math.min(bytes.length, start + maxChunkBytes);
    fragments.push(
      Object.freeze({
        object_key: object.object_key,
        envelope_digest: object.envelope_digest,
        fragment_index: index,
        fragments_total: fragmentsTotal,
        payload_chunk: bytes.subarray(start, end),
      }),
    );
  }
  return Object.freeze(fragments);
}

export function beginFragmentReassembly(fragment: ReyBeamRelayFragment): ReyBeamFragmentReassembly {
  return Object.freeze({
    object_key: fragment.object_key,
    envelope_digest: fragment.envelope_digest,
    fragments_total: fragment.fragments_total,
    chunks: new Map([[fragment.fragment_index, fragment.payload_chunk]]),
  });
}

export function absorbRelayFragment(
  state: ReyBeamFragmentReassembly,
  fragment: ReyBeamRelayFragment,
): ReyBeamFragmentReassembly | { readonly kind: 'digest_mismatch' } {
  if (
    fragment.object_key !== state.object_key ||
    fragment.envelope_digest !== state.envelope_digest ||
    fragment.fragments_total !== state.fragments_total
  ) {
    return { kind: 'digest_mismatch' };
  }
  const chunks = new Map(state.chunks);
  chunks.set(fragment.fragment_index, fragment.payload_chunk);
  return Object.freeze({
    object_key: state.object_key,
    envelope_digest: state.envelope_digest,
    fragments_total: state.fragments_total,
    chunks,
  });
}

export function reassembledRelayObject(
  state: ReyBeamFragmentReassembly,
): ImmutableApplicationObject | { readonly kind: 'incomplete' } | { readonly kind: 'digest_mismatch' } {
  if (state.chunks.size !== state.fragments_total) {
    return { kind: 'incomplete' };
  }
  const parts: Uint8Array[] = [];
  for (let index = 0; index < state.fragments_total; index += 1) {
    const chunk = state.chunks.get(index);
    if (chunk === undefined) {
      return { kind: 'incomplete' };
    }
    parts.push(chunk);
  }
  const joined = concatBytes(parts);
  return verifyRelayObjectBytes(joined, state.object_key, state.envelope_digest);
}

function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}