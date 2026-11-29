export {
  NEXUS_MESSAGE_REPLICATION_CAPABILITY,
  NEXUS_MESSAGE_REPLICATION_REFERENCE,
} from './capability.ts';

export {
  AVAILABILITY_CLASSIFICATIONS,
  DEFAULT_REPLICATION_TARGET,
  DISTRIBUTED_DELETION_DISCLAIMER,
  NEXUS_ENCRYPTED_MESSAGE_PROTOCOL_VERSION,
  RELAY_INDEPENDENCE_CLASSES,
  REPLICATION_ACK_DISCLAIMER,
  RETENTION_POLICY_KINDS,
  type AvailabilityClassification,
  type RelayIndependenceClass,
  type RetentionPolicyKind,
} from './constants.ts';

export type {
  DeliveryStateRecord,
  EncryptedAvailabilityManifest,
  EncryptedMessageObject,
  NexusRoutingMetadata,
  OperatorServiceQualityView,
  ParticipantReplicationPreferences,
  QuotaEnvelope,
  RelayOperatorProfile,
  RelayReliabilitySnapshot,
  ReplicationPolicy,
  ReplicationStorageAcknowledgement,
} from './types.ts';

export {
  ciphertextIntegrityCommitment,
  deriveEncryptedMessageRef,
  manifestIntegrityCommitment,
  verifyCiphertextIntegrity,
} from './commitment.ts';

export { buildEncryptedMessageObject, rejectPlaintextDerivedMessageRef } from './objects.ts';

export { signReplicationAcknowledgement, verifyReplicationAcknowledgement } from './acknowledgement.ts';

export { ReplicationPlacementEngine, type PlacementDecision } from './placement.ts';

export { classifyAvailability, needsReplicationRepair } from './availability.ts';

export { buildEncryptedAvailabilityManifest } from './manifest.ts';

export {
  enforceExpiryAcrossRelays,
  isMessageExpired,
  recordSecureLocalDeletion,
  secureLocalDeletionNotice,
  type SecureDeletionRecord,
} from './retention.ts';

export { ResourceExhaustionGuard, type QuotaViolation } from './quotas.ts';

export { NEXUS_ORDERING_SEMANTICS, compareSenderSequence, type MessageOrderingSemantics } from './ordering.ts';

export { TRANSPORT_SEMANTICS, TransportDeduplicator, type EndpointDeliveryEvent } from './transport.ts';

export { reconcilePartitionedInventories, type PartitionInventory, type PartitionReconciliationResult } from './partition.ts';

export { SimulatedNexusRelay, type StoredReplica } from './relay.ts';

export { aggregateOperatorServiceQuality } from './metrics.ts';

export {
  NexusRelayFabric,
  buildDefaultReplicationPolicy,
  buildFixtureFabric,
  buildFixtureRelayProfiles,
} from './fabric.ts';

export { runNexusRelayFabricBenchmark, type BenchmarkReport } from './benchmarks.ts';