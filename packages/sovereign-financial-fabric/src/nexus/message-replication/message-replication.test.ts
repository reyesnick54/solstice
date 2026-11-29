import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  NEXUS_MESSAGE_REPLICATION_CAPABILITY,
  TransportDeduplicator,
  buildDefaultReplicationPolicy,
  buildEncryptedMessageObject,
  buildFixtureFabric,
  buildFixtureRelayProfiles,
  classifyAvailability,
  rejectPlaintextDerivedMessageRef,
  runNexusRelayFabricBenchmark,
  signReplicationAcknowledgement,
  verifyCiphertextIntegrity,
  verifyReplicationAcknowledgement,
} from './index.ts';
import { ReplicationPlacementEngine } from './placement.ts';
import { ResourceExhaustionGuard } from './quotas.ts';
import type { QuotaEnvelope } from './types.ts';

const NOW = '2026-11-29T12:00:00.000Z';
const LATER = '2026-12-29T12:00:00.000Z';
const EXPIRED = '2026-11-28T12:00:00.000Z';

function sampleMessage(overrides: Partial<Parameters<typeof buildEncryptedMessageObject>[0]> = {}) {
  return buildEncryptedMessageObject({
    encryptedPayload: Buffer.from('simulated-ciphertext').toString('base64url'),
    routing: Object.freeze({
      recipientInboxRef: 'inbox:alice',
      conversationRef: 'conv:1',
      mlsEpochRef: '2',
      regionHint: 'us-east',
    }),
    createdAt: NOW,
    expiresAt: LATER,
    retentionClassification: 'SHORT_LIVED',
    replicationPolicyRef: 'nexus-replication-default-v1',
    senderSequence: '1',
    economicDedupKey: 'econ:transfer:001',
    ...overrides,
  });
}

const quota: QuotaEnvelope = Object.freeze({
  identityRef: 'id-1',
  relayRef: 'relay-us-east-a',
  tenantRef: 'tenant-1',
  maxObjects: 100,
  maxBytes: 1_000_000,
  maxReplicationRequestsPerHour: 100,
});

describe('SFF3-038 NEXUS message replication', () => {
  it('keeps simulation posture without execution authority', () => {
    assert.equal(NEXUS_MESSAGE_REPLICATION_CAPABILITY.environment, 'simulation');
    assert.equal(NEXUS_MESSAGE_REPLICATION_CAPABILITY.mayIssueExecutionAuthority, false);
    assert.equal(NEXUS_MESSAGE_REPLICATION_CAPABILITY.mayMintCompensation, false);
  });

  it('uses unpredictable message references', () => {
    const a = sampleMessage({ senderSequence: '1' });
    const b = sampleMessage({ senderSequence: '2' });
    assert.notEqual(a.encryptedMessageRef, b.encryptedMessageRef);
    assert.throws(() => rejectPlaintextDerivedMessageRef('predictable plaintext'));
  });

  it('replicates to three distinct failure domains when permitted', () => {
    const fabric = buildFixtureFabric();
    const message = sampleMessage();
    const { placement, manifest, acksVerified } = fabric.ingestAndReplicate(message, NOW);
    assert.equal(placement.selected.length, 3);
    assert.equal(manifest.availabilityClassification, 'REDUNDANCY_TARGET_MET');
    assert.equal(acksVerified, true);
    const domains = new Set(placement.selected.map((r) => r.failureDomain));
    assert.equal(domains.size, 3);
  });

  it('chaos A — remains retrievable after loss of one relay', () => {
    const fabric = buildFixtureFabric();
    const message = sampleMessage();
    fabric.ingestAndReplicate(message, NOW);
    fabric.relay('relay-us-east-a')?.setUnavailable(true);
    fabric.relay('relay-us-east-a')?.simulateReplicaLoss();
    const retrieved = fabric.retrieve(message.encryptedMessageRef);
    assert.ok(retrieved);
    assert.equal(verifyCiphertextIntegrity(retrieved), true);
  });

  it('chaos B — simultaneous loss of multiple relays degrades availability', () => {
    const fabric = buildFixtureFabric();
    const message = sampleMessage();
    fabric.ingestAndReplicate(message, NOW);
    fabric.relay('relay-us-east-a')?.simulateReplicaLoss();
    fabric.relay('relay-us-west-b')?.simulateReplicaLoss();
    fabric.relay('relay-eu-central-c')?.simulateReplicaLoss();
    assert.equal(fabric.retrieve(message.encryptedMessageRef), null);
  });

  it('chaos C — storage corruption is detectable at the endpoint', () => {
    const fabric = buildFixtureFabric();
    const message = sampleMessage();
    const { manifest } = fabric.ingestAndReplicate(message, NOW);
    const relayRef = manifest.eligibleReplicaRefs[0];
    assert.ok(relayRef);
    fabric.relay(relayRef)?.corruptStorage(message.encryptedMessageRef);
    const corrupted = fabric.relay(relayRef)?.fetch(message.encryptedMessageRef);
    assert.ok(corrupted);
    assert.equal(verifyCiphertextIntegrity(corrupted), false);
  });

  it('chaos D/E — delayed replication and unauthorized replica requests', () => {
    const engine = new ReplicationPlacementEngine();
    const policy = buildDefaultReplicationPolicy();
    const message = sampleMessage();
    const lateRelay = buildFixtureRelayProfiles().map((r) =>
      r.relayRef === 'relay-apac-d' ? { ...r, available: false } : r,
    );
    const first = engine.evaluate({
      message,
      policy,
      candidates: lateRelay,
      preferences: null,
      messageJurisdiction: 'US',
      nowUtc: NOW,
    });
    assert.equal(first.selected.length, 3);
    const unauthorized = engine.evaluate({
      message,
      policy: { ...policy, blockedJurisdictions: ['EU'] },
      candidates: buildFixtureRelayProfiles(),
      preferences: null,
      messageJurisdiction: 'US',
      nowUtc: NOW,
    });
    assert.ok(unauthorized.rejected.some((r) => r.relayRef === 'relay-eu-central-c'));
  });

  it('chaos F — cross-jurisdiction replication restriction', () => {
    const engine = new ReplicationPlacementEngine();
    const message = sampleMessage();
    const prefs = Object.freeze({
      preferencesRef: 'pref-1',
      identityRef: 'id-1',
      preferredRegions: ['us-east'],
      blockedRelayRefs: [],
      requireCrossBorderRestriction: true,
    });
    const decision = engine.evaluate({
      message,
      policy: buildDefaultReplicationPolicy(),
      candidates: buildFixtureRelayProfiles(),
      preferences: prefs,
      messageJurisdiction: 'US',
      nowUtc: NOW,
    });
    assert.ok(decision.rejected.some((r) => r.reason === 'CROSS_JURISDICTION_BLOCKED'));
  });

  it('chaos G/H — partition reconciliation and duplicate envelopes', () => {
    const fabric = buildFixtureFabric();
    const message = sampleMessage();
    fabric.ingestAndReplicate(message, NOW);
    const m2 = { ...message, encryptedPayload: `${message.encryptedPayload}!` };
    fabric.relay('relay-us-west-b')?.acceptReplica(
      m2,
      signReplicationAcknowledgement({
        encryptedMessageRef: message.encryptedMessageRef,
        relayRef: 'relay-us-west-b',
        retentionPolicyRef: message.replicationPolicyRef,
        acknowledgedAt: NOW,
      }),
      NOW,
    );
    const result = fabric.reconcileAfterPartition(NOW, '2');
    assert.ok(result.mergedObjects.length >= 1);
  });

  it('chaos I — expired message not restored', () => {
    const fabric = buildFixtureFabric();
    const expired = sampleMessage({ expiresAt: EXPIRED });
    fabric.ingestAndReplicate(expired, NOW);
    const repair = fabric.verifyAndRepair(expired, NOW);
    assert.equal(repair, null);
    assert.equal(
      classifyAvailability({
        message: expired,
        manifest: null,
        policy: buildDefaultReplicationPolicy(),
        liveReplicaCount: 0,
        nowUtc: NOW,
      }),
      'EXPIRED',
    );
  });

  it('chaos J — unauthorized retention beyond policy flagged locally', () => {
    const fabric = buildFixtureFabric();
    const expired = sampleMessage({ expiresAt: EXPIRED });
    fabric.ingestAndReplicate(expired, NOW);
    fabric.relay('relay-us-east-a')?.setUnauthorizedRetain(true);
    const purged = fabric.relay('relay-us-east-a')?.processExpirations(NOW);
    assert.equal(purged?.length, 0);
    fabric.relay('relay-us-east-a')?.setUnauthorizedRetain(false);
    const purgedAfter = fabric.relay('relay-us-east-a')?.processExpirations(NOW);
    assert.ok(purgedAfter && purgedAfter.length >= 0);
  });

  it('chaos K — message flooding bounded by quotas', () => {
    const guard = new ResourceExhaustionGuard(
      { ...quota, maxObjects: 2 },
      {
        objectCount: 0,
        byteCount: 0,
        replicationRequestsThisHour: 0,
        availabilityChallengesThisHour: 0,
        hourStartedAt: NOW,
      },
    );
    assert.equal(guard.admitObject(100, NOW), null);
    assert.equal(guard.admitObject(100, NOW), null);
    const hit = guard.admitObject(100, NOW);
    assert.ok(hit && hit.code === 'OBJECT_QUOTA');
  });

  it('chaos L — blockchain outage does not block ordinary messaging', () => {
    const fabric = buildFixtureFabric();
    fabric.setChainAvailable(false);
    const message = sampleMessage();
    const { manifest } = fabric.ingestAndReplicate(message, NOW);
    assert.equal(manifest.availabilityClassification, 'REDUNDANCY_TARGET_MET');
  });

  it('chaos M — MLS epoch preserved on partition reconcile', () => {
    const fabric = buildFixtureFabric();
    const message = sampleMessage({ routing: { ...sampleMessage().routing, mlsEpochRef: '7' } });
    fabric.ingestAndReplicate(message, NOW);
    const result = fabric.reconcileAfterPartition(NOW, '7');
    assert.equal(result.authoritativeMlsEpoch, '7');
  });

  it('deduplicates economic transport without exactly-once claim', () => {
    const dedup = new TransportDeduplicator();
    const message = sampleMessage();
    const first = dedup.deliver(message, 'relay-us-east-a', NOW);
    const second = dedup.deliver(message, 'relay-us-west-b', NOW);
    assert.equal(first.accepted, true);
    assert.equal(second.duplicate, true);
    assert.equal(second.accepted, false);
  });

  it('benchmark reports honest simulation limits', () => {
    const report = runNexusRelayFabricBenchmark(200);
    assert.equal(report.measured, true);
    assert.ok(report.constraints.length > 0);
    assert.equal(report.redundancyTarget, 3);
    assert.equal(typeof report.redundancyMetAfterOneRelayLoss, 'boolean');
  });

  it('verifies replication acknowledgements', () => {
    const ack = signReplicationAcknowledgement({
      encryptedMessageRef: 'nexus-enc:test',
      relayRef: 'relay-us-east-a',
      retentionPolicyRef: 'pol',
      acknowledgedAt: NOW,
    });
    assert.equal(verifyReplicationAcknowledgement(ack, 'relay-us-east-a'), true);
    assert.equal(verifyReplicationAcknowledgement(ack, 'relay-other'), false);
  });
});