import { stableWireBytes } from './crypto.ts';

/** Deterministic interop vector inputs (simulation profile — not RFC 9420 wire). */
export const NEXUS_MESSAGING_TEST_VECTORS = Object.freeze({
  cipherSuite: 'SUNREY_NEXUS_MLS_SIMULATION_V1',
  protocolVersion: 'sunrey.nexus.messaging.simulation.v1',
  sampleConversationId: 'conv_test_vector_alpha',
  sampleEpoch: 1,
  sampleMessageId: 'msg_test_vector_alpha',
  samplePlaintextUtf8: 'SunRey NEXUS MLS simulation test vector α',
  sampleWireDigest: stableWireBytes([
    'conv_test_vector_alpha',
    '1',
    'msg_test_vector_alpha',
    'SunRey NEXUS MLS simulation test vector α',
  ]),
});