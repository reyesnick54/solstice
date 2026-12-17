import { sha256Hex } from '@solstice/security';

import type { ReyBeamBundleId, ReyBeamEnvelopeDigest, ReyBeamObjectId } from '../ids.ts';
import type { TransportWireFrame } from './frame.ts';
import { encodeTransportWireFrame, REYBEAM_TRANSPORT_FRAME_SCHEMA_VERSION } from './frame.ts';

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
  | { readonly code: 'BUNDLE_ID_MISMATCH' };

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