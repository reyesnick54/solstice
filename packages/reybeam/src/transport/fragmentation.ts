import type { ImmutableApplicationObject } from '../application/application-object.ts';
import type { ReyBeamEnvelopeDigest, ReyBeamObjectKey } from '../ids.ts';
import { stableRelayObjectBytes, verifyRelayObjectBytes } from './relay-serialize.ts';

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