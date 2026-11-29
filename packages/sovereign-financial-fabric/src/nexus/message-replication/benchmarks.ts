import { performance } from 'node:perf_hooks';

import { buildEncryptedMessageObject } from './objects.ts';
import { buildFixtureFabric } from './fabric.ts';

export type BenchmarkReport = {
  readonly profile: 'SFF3-038_NEXUS_RELAY_FABRIC';
  readonly environment: 'simulation';
  readonly constraints: readonly string[];
  readonly sameRegionDeliveryP95Ms: number | null;
  readonly interRegionalDeliveryP95Ms: number | null;
  readonly concurrentClientsSimulated: number;
  readonly redundancyTarget: number;
  readonly redundancyMetAfterOneRelayLoss: boolean;
  readonly measured: true;
};

const FIXTURE_NOW = '2026-11-29T12:00:00.000Z';
const FIXTURE_EXPIRES = '2026-12-29T12:00:00.000Z';

export function runNexusRelayFabricBenchmark(clientCount = 500): BenchmarkReport {
  const constraints = [
    'In-process simulated relays only; no live operator network.',
    'Latencies are synthetic placement and accept timings, not internet RTT.',
    `Load progression capped at ${clientCount} simulated clients on this VM.`,
  ];

  const fabric = buildFixtureFabric();
  const sameRegionSamples: number[] = [];
  const interRegionSamples: number[] = [];

  for (let i = 0; i < clientCount; i += 1) {
    const t0 = performance.now();
    const message = buildEncryptedMessageObject({
      encryptedPayload: Buffer.from(`cipher-${i}`).toString('base64url'),
      routing: Object.freeze({
        recipientInboxRef: `inbox:${i % 100}`,
        conversationRef: `conv:${i}`,
        mlsEpochRef: '1',
        regionHint: i % 2 === 0 ? 'us-east' : 'eu-central',
      }),
      createdAt: FIXTURE_NOW,
      expiresAt: FIXTURE_EXPIRES,
      retentionClassification: 'SHORT_LIVED',
      replicationPolicyRef: 'nexus-replication-default-v1',
      senderSequence: String(i),
      economicDedupKey: i % 50 === 0 ? `econ:${Math.floor(i / 50)}` : null,
    });
    const { manifest } = fabric.ingestAndReplicate(message, FIXTURE_NOW);
    const t1 = performance.now();
    const elapsed = t1 - t0;
    if (message.routing.regionHint === 'us-east') {
      sameRegionSamples.push(elapsed);
    } else {
      interRegionSamples.push(elapsed);
    }
    fabric.deliverToEndpoint(message, manifest.eligibleReplicaRefs[0] ?? 'relay-us-east-a', FIXTURE_NOW, elapsed);
  }

  const p95 = (samples: number[]): number | null => {
    if (samples.length === 0) return null;
    const sorted = [...samples].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.95)] ?? null;
  };

  const message = buildEncryptedMessageObject({
    encryptedPayload: 'bench-loss-test',
    routing: Object.freeze({
      recipientInboxRef: 'inbox:loss',
      conversationRef: null,
      mlsEpochRef: null,
      regionHint: 'us-east',
    }),
    createdAt: FIXTURE_NOW,
    expiresAt: FIXTURE_EXPIRES,
    retentionClassification: 'SHORT_LIVED',
    replicationPolicyRef: 'nexus-replication-default-v1',
    senderSequence: '999999',
  });
  const initial = fabric.ingestAndReplicate(message, FIXTURE_NOW);
  fabric.relay('relay-us-east-a')?.setUnavailable(true);
  fabric.relay('relay-us-east-a')?.simulateReplicaLoss();
  const retrieved = fabric.retrieve(message.encryptedMessageRef);
  const redundancyMetAfterOneRelayLoss =
    retrieved !== null && initial.manifest.eligibleReplicaRefs.length >= 2;

  return Object.freeze({
    profile: 'SFF3-038_NEXUS_RELAY_FABRIC',
    environment: 'simulation',
    constraints: Object.freeze(constraints),
    sameRegionDeliveryP95Ms: p95(sameRegionSamples),
    interRegionalDeliveryP95Ms: p95(interRegionSamples),
    concurrentClientsSimulated: clientCount,
    redundancyTarget: 3,
    redundancyMetAfterOneRelayLoss,
    measured: true,
  });
}