import type {
  ReyBeamEnvelopeDigest,
  ReyBeamNodeId,
  ReyBeamObjectId,
  ReyBeamObjectKey,
} from '../ids.ts';
import {
  asReyBeamEnvelopeDigest,
  asReyBeamNodeId,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../ids.ts';

/** Relay hop budget delegated from Wave 2 borrowed-link policy (simulation default). */
export const REYBEAM_RELAY_HOP_LIMIT = 8 as const;

const DIGEST_HEX = /^[0-9a-f]{64}$/;

export type ReyBeamMeshDeliveryKind = 'DIRECT' | 'RELAYED';

/**
 * Mesh relay envelope. Identity and payload bytes are immutable across hops;
 * only hop_count may advance while relaying.
 */
export type ReyBeamMeshRelayFrame = Readonly<{
  readonly frame_id: string;
  readonly object_id: ReyBeamObjectId;
  readonly object_key: ReyBeamObjectKey;
  readonly envelope_digest: ReyBeamEnvelopeDigest;
  readonly origin_node_id: ReyBeamNodeId;
  readonly destination_node_id: ReyBeamNodeId;
  readonly hop_limit: number;
  readonly hop_count: number;
  readonly payload_bytes: Uint8Array;
}>;

export type ReyBeamMeshRelayFrameInput = Readonly<{
  frame_id: string;
  object_id: ReyBeamObjectId;
  object_key: ReyBeamObjectKey;
  envelope_digest: ReyBeamEnvelopeDigest;
  origin_node_id: ReyBeamNodeId;
  destination_node_id: ReyBeamNodeId;
  hop_limit?: number;
  hop_count?: number;
  payload_bytes: Uint8Array;
}>;

function assertDigest(digest: ReyBeamEnvelopeDigest): void {
  if (!DIGEST_HEX.test(digest)) {
    throw new TypeError('envelope_digest must be a lowercase 64-char hex SHA-256 digest');
  }
}

function freezePayload(bytes: Uint8Array): Uint8Array {
  return Uint8Array.from(bytes);
}

export function createMeshRelayFrame(input: ReyBeamMeshRelayFrameInput): ReyBeamMeshRelayFrame {
  assertDigest(input.envelope_digest);
  const hop_limit = input.hop_limit ?? REYBEAM_RELAY_HOP_LIMIT;
  const hop_count = input.hop_count ?? 0;
  if (hop_limit < 1) {
    throw new TypeError('hop_limit must be at least 1');
  }
  if (hop_count < 0 || hop_count > hop_limit) {
    throw new TypeError('hop_count must be between 0 and hop_limit inclusive');
  }
  if (!input.frame_id.trim()) {
    throw new TypeError('frame_id must be non-empty');
  }
  return Object.freeze({
    frame_id: input.frame_id,
    object_id: input.object_id,
    object_key: input.object_key,
    envelope_digest: input.envelope_digest,
    origin_node_id: input.origin_node_id,
    destination_node_id: input.destination_node_id,
    hop_limit,
    hop_count,
    payload_bytes: freezePayload(input.payload_bytes),
  });
}

export function advanceRelayHop(
  frame: ReyBeamMeshRelayFrame,
): ReyBeamMeshRelayFrame | 'HOP_LIMIT_EXCEEDED' {
  if (frame.hop_count >= frame.hop_limit) {
    return 'HOP_LIMIT_EXCEEDED';
  }
  return Object.freeze({
    frame_id: frame.frame_id,
    object_id: frame.object_id,
    object_key: frame.object_key,
    envelope_digest: frame.envelope_digest,
    origin_node_id: frame.origin_node_id,
    destination_node_id: frame.destination_node_id,
    hop_limit: frame.hop_limit,
    hop_count: frame.hop_count + 1,
    payload_bytes: frame.payload_bytes,
  });
}

export function meshRelayIdentityUnchanged(
  before: ReyBeamMeshRelayFrame,
  after: ReyBeamMeshRelayFrame,
): boolean {
  return (
    before.frame_id === after.frame_id &&
    before.object_id === after.object_id &&
    before.object_key === after.object_key &&
    before.envelope_digest === after.envelope_digest &&
    before.origin_node_id === after.origin_node_id &&
    before.destination_node_id === after.destination_node_id &&
    before.payload_bytes.length === after.payload_bytes.length &&
    before.payload_bytes.every((byte, index) => byte === after.payload_bytes[index])
  );
}

export function buildObjectExchangeRelayFrame(input: {
  frame_id: string;
  object_id: ReyBeamObjectId | string;
  object_key: ReyBeamObjectKey | string;
  envelope_digest: ReyBeamEnvelopeDigest | string;
  origin_node_id: ReyBeamNodeId | string;
  destination_node_id: ReyBeamNodeId | string;
  payload_utf8: string;
}): ReyBeamMeshRelayFrame {
  const payload_bytes = new TextEncoder().encode(input.payload_utf8);
  return createMeshRelayFrame({
    frame_id: input.frame_id,
    object_id: typeof input.object_id === 'string' ? asReyBeamObjectId(input.object_id) : input.object_id,
    object_key: typeof input.object_key === 'string' ? asReyBeamObjectKey(input.object_key) : input.object_key,
    envelope_digest:
      typeof input.envelope_digest === 'string'
        ? asReyBeamEnvelopeDigest(input.envelope_digest)
        : input.envelope_digest,
    origin_node_id:
      typeof input.origin_node_id === 'string' ? asReyBeamNodeId(input.origin_node_id) : input.origin_node_id,
    destination_node_id:
      typeof input.destination_node_id === 'string'
        ? asReyBeamNodeId(input.destination_node_id)
        : input.destination_node_id,
    payload_bytes,
  });
}