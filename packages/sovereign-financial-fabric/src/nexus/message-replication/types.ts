import type { AvailabilityClassification, RetentionPolicyKind, RelayIndependenceClass } from './constants.ts';

export type NexusRoutingMetadata = {
  readonly recipientInboxRef: string;
  readonly conversationRef: string | null;
  readonly mlsEpochRef: string | null;
  readonly regionHint: string | null;
};

export type EncryptedMessageObject = {
  readonly protocolVersion: string;
  readonly encryptedMessageRef: string;
  readonly ciphertextIntegrityCommitment: string;
  readonly routing: NexusRoutingMetadata;
  readonly createdAt: string;
  readonly expiresAt: string | null;
  readonly encryptedPayload: string;
  readonly retentionClassification: RetentionPolicyKind;
  readonly replicationPolicyRef: string;
  readonly deliveryStateRef: string;
  readonly senderSequence: string;
  readonly transportNonce: string;
  readonly economicDedupKey: string | null;
};

export type ReplicationPolicy = {
  readonly policyRef: string;
  readonly targetReplicaCount: number;
  readonly requireDistinctFailureDomains: boolean;
  readonly requireIndependentOperators: boolean;
  readonly allowedJurisdictions: readonly string[];
  readonly blockedJurisdictions: readonly string[];
  readonly minRetentionCapability: RetentionPolicyKind;
  readonly participantPreferencesRef: string | null;
};

export type RelayOperatorProfile = {
  readonly relayRef: string;
  readonly operatorRef: string;
  readonly jurisdiction: string;
  readonly region: string;
  readonly infrastructureProvider: string;
  readonly failureDomain: string;
  readonly independenceClass: RelayIndependenceClass;
  readonly securityQualified: boolean;
  readonly available: boolean;
  readonly storageCapacityBytes: number;
  readonly storageUsedBytes: number;
  readonly networkLatencyMsP95: number;
  readonly supportedRetention: readonly RetentionPolicyKind[];
  readonly attestedUptimeRatio: number;
};

export type ReplicationStorageAcknowledgement = {
  readonly ackRef: string;
  readonly encryptedMessageRef: string;
  readonly relayRef: string;
  readonly retentionPolicyRef: string;
  readonly acknowledgedAt: string;
  readonly signatureHex: string;
  readonly attestationKind: 'STORAGE_ACCEPTED';
};

export type EncryptedAvailabilityManifest = {
  readonly manifestRef: string;
  readonly encryptedMessageRef: string;
  readonly replicationPolicyRef: string;
  readonly eligibleReplicaRefs: readonly string[];
  readonly storageAcknowledgements: readonly ReplicationStorageAcknowledgement[];
  readonly lastVerificationAt: string | null;
  readonly manifestExpiresAt: string | null;
  readonly availabilityClassification: AvailabilityClassification;
  readonly integrityCommitment: string;
};

export type DeliveryStateRecord = {
  readonly deliveryStateRef: string;
  readonly encryptedMessageRef: string;
  readonly transportArrivalOrder: string;
  readonly senderLocalSequence: string;
  readonly conversationCausalRef: string | null;
  readonly mlsEpochOrder: string | null;
  readonly economicLifecycleRef: string | null;
  readonly deduplicatedDeliveryCount: number;
  readonly lastDeliveredAt: string | null;
};

export type QuotaEnvelope = {
  readonly identityRef: string;
  readonly relayRef: string | null;
  readonly tenantRef: string;
  readonly maxObjects: number;
  readonly maxBytes: number;
  readonly maxReplicationRequestsPerHour: number;
};

export type RelayReliabilitySnapshot = {
  readonly relayRef: string;
  readonly operatorRef: string;
  readonly windowStartedAt: string;
  readonly windowEndedAt: string;
  readonly acceptedObjectCount: number;
  readonly verifiedAvailabilityCount: number;
  readonly deliverySuccessCount: number;
  readonly deliveryLatencyMsP95: number | null;
  readonly replicaLossCount: number;
  readonly replicationRepairCount: number;
  readonly expirationProcessedCount: number;
  readonly operationalUptimeRatio: number;
};

export type OperatorServiceQualityView = {
  readonly operatorRef: string;
  readonly relays: readonly RelayReliabilitySnapshot[];
  readonly aggregateUptimeRatio: number;
  readonly governanceReady: true;
  readonly compensationEligibility: 'NOT_IMPLEMENTED';
};

export type ParticipantReplicationPreferences = {
  readonly preferencesRef: string;
  readonly identityRef: string;
  readonly preferredRegions: readonly string[];
  readonly blockedRelayRefs: readonly string[];
  readonly requireCrossBorderRestriction: boolean;
};