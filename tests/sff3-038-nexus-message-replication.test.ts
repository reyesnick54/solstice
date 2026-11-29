import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  NEXUS_MESSAGE_REPLICATION_CAPABILITY,
  NEXUS_MESSAGE_REPLICATION_REFERENCE,
  buildFixtureFabric,
  buildEncryptedMessageObject,
  runNexusRelayFabricBenchmark,
} from '../packages/sovereign-financial-fabric/src/nexus/message-replication/index.ts';

describe('SFF3-038 — NEXUS distributed message replication qualification', () => {
  it('registers capability metadata', () => {
    assert.equal(NEXUS_MESSAGE_REPLICATION_REFERENCE, 'SFF3-038');
    assert.equal(NEXUS_MESSAGE_REPLICATION_CAPABILITY.capabilityId, 'sunrey-nexus-message-replication');
    assert.equal(NEXUS_MESSAGE_REPLICATION_CAPABILITY.mayPostJournal, false);
  });

  it('meets acceptance vector — retrievable with sufficient replicas', () => {
    const fabric = buildFixtureFabric();
    const message = buildEncryptedMessageObject({
      encryptedPayload: 'acceptance-vector',
      routing: Object.freeze({
        recipientInboxRef: 'inbox:qual',
        conversationRef: null,
        mlsEpochRef: null,
        regionHint: 'us-east',
      }),
      createdAt: '2026-11-29T12:00:00.000Z',
      expiresAt: '2026-12-29T12:00:00.000Z',
      retentionClassification: 'SHORT_LIVED',
      replicationPolicyRef: 'nexus-replication-default-v1',
      senderSequence: '1',
    });
    const { manifest } = fabric.ingestAndReplicate(message, '2026-11-29T12:00:00.000Z');
    assert.equal(manifest.availabilityClassification, 'REDUNDANCY_TARGET_MET');
    assert.ok(fabric.retrieve(message.encryptedMessageRef));
  });

  it('exposes reproducible benchmark artifact', () => {
    const report = runNexusRelayFabricBenchmark(100);
    assert.equal(report.environment, 'simulation');
    assert.ok(report.sameRegionDeliveryP95Ms !== undefined);
  });
});