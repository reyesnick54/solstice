import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  asReyBeamEnvelopeDigest,
  asReyBeamNodeId,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../ids.ts';
import {
  advanceRelayHop,
  createMeshRelayFrame,
  meshRelayIdentityUnchanged,
  REYBEAM_RELAY_HOP_LIMIT,
} from './transport-relay-frame.ts';

const DIGEST =
  'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc' as const;

describe('ReyBeam mesh relay frame', () => {
  it('preserves envelope_digest across relay hop advancement', () => {
    const frame = createMeshRelayFrame({
      frame_id: 'frame-hop',
      object_id: asReyBeamObjectId('object-hop'),
      object_key: asReyBeamObjectKey('key-hop'),
      envelope_digest: asReyBeamEnvelopeDigest(DIGEST),
      origin_node_id: asReyBeamNodeId('alpha'),
      destination_node_id: asReyBeamNodeId('beta'),
      hop_limit: REYBEAM_RELAY_HOP_LIMIT,
      hop_count: 0,
      payload_bytes: new Uint8Array([1, 2, 3]),
    });
    const relayed = advanceRelayHop(frame);
    if (relayed === 'HOP_LIMIT_EXCEEDED') {
      assert.fail('expected relay hop within hop_limit');
    }
    assert.equal(meshRelayIdentityUnchanged(frame, relayed), true);
    assert.equal(relayed.hop_count, 1);
  });
});