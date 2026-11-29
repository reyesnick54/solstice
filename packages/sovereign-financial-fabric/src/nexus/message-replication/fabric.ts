import { signReplicationAcknowledgement, verifyReplicationAcknowledgement } from './acknowledgement.ts';
import { verifyCiphertextIntegrity } from './commitment.ts';
import { buildEncryptedAvailabilityManifest } from './manifest.ts';
import { needsReplicationRepair } from './availability.ts';
import { classifyAvailability } from './availability.ts';
import { ReplicationPlacementEngine, type PlacementDecision } from './placement.ts';
import { reconcilePartitionedInventories } from './partition.ts';
import { SimulatedNexusRelay } from './relay.ts';
import { DEFAULT_REPLICATION_TARGET } from './constants.ts';
import type {
  EncryptedAvailabilityManifest,
  EncryptedMessageObject,
  ParticipantReplicationPreferences,
  QuotaEnvelope,
  RelayOperatorProfile,
  ReplicationPolicy,
} from './types.ts';
import { TransportDeduplicator } from './transport.ts';
import { buildEncryptedMessageObject } from './objects.ts';

export type NexusRelayFabricOptions = {
  readonly relays: readonly RelayOperatorProfile[];
  readonly relayQuotas: QuotaEnvelope;
  readonly policy: ReplicationPolicy;
  readonly preferences: ParticipantReplicationPreferences | null;
  readonly messageJurisdiction: string | null;
};

export class NexusRelayFabric {
  private readonly placement = new ReplicationPlacementEngine();
  private readonly relays = new Map<string, SimulatedNexusRelay>();
  private readonly profiles = new Map<string, RelayOperatorProfile>();
  private readonly deduplicator = new TransportDeduplicator();
  private chainAvailable = true;

  readonly options: NexusRelayFabricOptions;

  constructor(options: NexusRelayFabricOptions) {
    this.options = options;
    for (const profile of options.relays) {
      this.profiles.set(profile.relayRef, profile);
      this.relays.set(
        profile.relayRef,
        new SimulatedNexusRelay(profile.relayRef, options.relayQuotas, profile.operatorRef),
      );
    }
  }

  setChainAvailable(flag: boolean): void {
    this.chainAvailable = flag;
  }

  ingestAndReplicate(
    message: EncryptedMessageObject,
    nowUtc: string,
  ): {
    readonly placement: PlacementDecision;
    readonly manifest: EncryptedAvailabilityManifest;
    readonly acksVerified: boolean;
  } {
    void this.chainAvailable;
    const candidates = [...this.profiles.values()];
    const placement = this.placement.evaluate({
      message,
      policy: this.options.policy,
      candidates,
      preferences: this.options.preferences,
      messageJurisdiction: this.options.messageJurisdiction,
      nowUtc,
    });
    const acks = [];
    for (const profile of placement.selected) {
      const relay = this.relays.get(profile.relayRef);
      if (!relay) continue;
      const ack = signReplicationAcknowledgement({
        encryptedMessageRef: message.encryptedMessageRef,
        relayRef: profile.relayRef,
        retentionPolicyRef: message.replicationPolicyRef,
        acknowledgedAt: nowUtc,
      });
      const accept = relay.acceptReplica(message, ack, nowUtc);
      if (accept.ok) {
        acks.push(ack);
      }
    }
    const liveCount = acks.length;
    const manifest = buildEncryptedAvailabilityManifest({
      message,
      policy: this.options.policy,
      eligibleReplicaRefs: placement.selected.map((r) => r.relayRef),
      storageAcknowledgements: acks,
      lastVerificationAt: nowUtc,
      manifestExpiresAt: message.expiresAt,
      liveReplicaCount: liveCount,
      nowUtc,
    });
    const acksVerified = acks.every((a) => verifyReplicationAcknowledgement(a, a.relayRef));
    return { placement, manifest, acksVerified };
  }

  retrieve(encryptedMessageRef: string): EncryptedMessageObject | null {
    for (const relay of this.relays.values()) {
      const msg = relay.fetch(encryptedMessageRef);
      if (msg && verifyCiphertextIntegrity(msg)) {
        return msg;
      }
    }
    return null;
  }

  deliverToEndpoint(message: EncryptedMessageObject, relayRef: string, deliveredAt: string, latencyMs: number) {
    const relay = this.relays.get(relayRef);
    relay?.recordDelivery(latencyMs);
    return this.deduplicator.deliver(message, relayRef, deliveredAt);
  }

  verifyAndRepair(message: EncryptedMessageObject, nowUtc: string): EncryptedAvailabilityManifest | null {
    let live = 0;
    for (const relay of this.relays.values()) {
      if (relay.fetch(message.encryptedMessageRef)) {
        live += 1;
      }
    }
    const classification = classifyAvailability({
      message,
      manifest: null,
      policy: this.options.policy,
      liveReplicaCount: live,
      nowUtc,
    });
    if (
      !needsReplicationRepair({
        classification,
        messageExpired: message.expiresAt !== null && message.expiresAt <= nowUtc,
        messageRevoked: false,
      })
    ) {
      return null;
    }
    const result = this.ingestAndReplicate(message, nowUtc);
    for (const relay of this.relays.values()) {
      relay.recordRepair();
    }
    return result.manifest;
  }

  relay(ref: string): SimulatedNexusRelay | undefined {
    return this.relays.get(ref);
  }

  reconcileAfterPartition(nowUtc: string, mlsEpoch: string | null) {
    const inventories = [...this.relays.values()].map((r) => ({
      relayRef: r.relayRef,
      objects: r.inventory(),
      acks: r.ackInventory(),
    }));
    return reconcilePartitionedInventories(inventories, nowUtc, mlsEpoch);
  }
}

export function buildDefaultReplicationPolicy(): ReplicationPolicy {
  return Object.freeze({
    policyRef: 'nexus-replication-default-v1',
    targetReplicaCount: DEFAULT_REPLICATION_TARGET,
    requireDistinctFailureDomains: true,
    requireIndependentOperators: true,
    allowedJurisdictions: [],
    blockedJurisdictions: [],
    minRetentionCapability: 'SHORT_LIVED',
    participantPreferencesRef: null,
  });
}

export function buildFixtureRelayProfiles(): readonly RelayOperatorProfile[] {
  const base = {
    securityQualified: true,
    available: true,
    storageCapacityBytes: 50_000_000,
    storageUsedBytes: 0,
    networkLatencyMsP95: 40,
    supportedRetention: ['SHORT_LIVED', 'USER_SELECTED', 'INSTITUTIONAL', 'ENCRYPTED_BACKUP', 'CONTRACTUAL_EVIDENCE', 'LEGAL_SETTLEMENT'] as const,
    attestedUptimeRatio: 0.98,
  };
  return Object.freeze([
    Object.freeze({
      ...base,
      relayRef: 'relay-us-east-a',
      operatorRef: 'operator-alpha',
      jurisdiction: 'US',
      region: 'us-east',
      infrastructureProvider: 'provider-a',
      failureDomain: 'fd-us-east-1',
      independenceClass: 'INDEPENDENT_OPERATOR' as const,
      networkLatencyMsP95: 35,
    }),
    Object.freeze({
      ...base,
      relayRef: 'relay-us-west-b',
      operatorRef: 'operator-beta',
      jurisdiction: 'US',
      region: 'us-west',
      infrastructureProvider: 'provider-b',
      failureDomain: 'fd-us-west-1',
      independenceClass: 'INDEPENDENT_OPERATOR' as const,
      networkLatencyMsP95: 42,
    }),
    Object.freeze({
      ...base,
      relayRef: 'relay-eu-central-c',
      operatorRef: 'operator-gamma',
      jurisdiction: 'EU',
      region: 'eu-central',
      infrastructureProvider: 'provider-c',
      failureDomain: 'fd-eu-central-1',
      independenceClass: 'INDEPENDENT_OPERATOR' as const,
      networkLatencyMsP95: 95,
    }),
    Object.freeze({
      ...base,
      relayRef: 'relay-apac-d',
      operatorRef: 'operator-delta',
      jurisdiction: 'SG',
      region: 'apac',
      infrastructureProvider: 'provider-d',
      failureDomain: 'fd-apac-1',
      independenceClass: 'INDEPENDENT_OPERATOR' as const,
      networkLatencyMsP95: 120,
    }),
  ]);
}

export function buildFixtureFabric(): NexusRelayFabric {
  return new NexusRelayFabric({
    relays: buildFixtureRelayProfiles(),
    relayQuotas: Object.freeze({
      identityRef: 'identity-fixture',
      relayRef: null,
      tenantRef: 'tenant-fixture',
      maxObjects: 10_000,
      maxBytes: 100_000_000,
      maxReplicationRequestsPerHour: 5000,
    }),
    policy: buildDefaultReplicationPolicy(),
    preferences: null,
    messageJurisdiction: 'US',
  });
}

export { buildEncryptedMessageObject };