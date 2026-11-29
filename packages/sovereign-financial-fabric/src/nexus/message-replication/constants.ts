export const NEXUS_ENCRYPTED_MESSAGE_PROTOCOL_VERSION = 'sunrey.sff3.nexus.encrypted-message.v1' as const;

export const DEFAULT_REPLICATION_TARGET = 3;

export const AVAILABILITY_CLASSIFICATIONS = [
  'LOCAL_ONLY',
  'REPLICATION_PENDING',
  'REDUNDANCY_TARGET_MET',
  'DEGRADED',
  'UNAVAILABLE',
  'EXPIRATION_PENDING',
  'EXPIRED',
] as const;

export type AvailabilityClassification = (typeof AVAILABILITY_CLASSIFICATIONS)[number];

export const RETENTION_POLICY_KINDS = [
  'SHORT_LIVED',
  'USER_SELECTED',
  'INSTITUTIONAL',
  'ENCRYPTED_BACKUP',
  'CONTRACTUAL_EVIDENCE',
  'LEGAL_SETTLEMENT',
] as const;

export type RetentionPolicyKind = (typeof RETENTION_POLICY_KINDS)[number];

export const RELAY_INDEPENDENCE_CLASSES = [
  'SAME_PROCESS',
  'SAME_SERVER',
  'SAME_PROVIDER',
  'INDEPENDENT_OPERATOR',
] as const;

export type RelayIndependenceClass = (typeof RELAY_INDEPENDENCE_CLASSES)[number];

/** Acknowledgement proves acceptance at a point in time, not future availability. */
export const REPLICATION_ACK_DISCLAIMER =
  'Authenticated storage acknowledgement attests acceptance under a retention policy at acknowledgement time; it is not proof of continuous future availability.';

export const DISTRIBUTED_DELETION_DISCLAIMER =
  'Distributed expiry and secure local deletion cannot guarantee erasure of ciphertext previously retained by malicious operators or authorized endpoints.';