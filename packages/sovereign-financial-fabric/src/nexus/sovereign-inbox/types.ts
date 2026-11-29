import type { Sff3CorrelationId } from '../../correlation/index.ts';
import {
  NEXUS_SOVEREIGN_INBOX_SCHEMA_VERSION,
  type BackupMode,
  type ClientEnvironment,
  type DeviceAuthorizationState,
  type FinancialInstructionStatus,
  type LocalMessageStatus,
  type RetentionClass,
} from './taxonomy.ts';

export type SovereignInboxId = string;
export type DeviceRef = string;
export type ConversationRef = string;
export type EncryptedMessageRef = string;
export type AttachmentRef = string;

export type DeviceCredential = {
  readonly deviceRef: DeviceRef;
  readonly publicKeyFingerprint: string;
  readonly environment: ClientEnvironment;
  readonly enrolledAt: string;
  readonly authorizationState: DeviceAuthorizationState;
  readonly historyTransferAuthorized: boolean;
  readonly syncCheckpoint: number;
};

export type InboxRetentionPolicy = {
  readonly retentionClass: RetentionClass;
  readonly retainUntil: string | null;
  readonly userDays: number | null;
};

export type SynchronizationCheckpoint = {
  readonly deviceRef: DeviceRef;
  readonly sequence: number;
  readonly updatedAt: string;
  readonly conversationEpoch: number;
};

export type BackupConfiguration = {
  readonly mode: BackupMode;
  readonly vaultResourceRef: string | null;
  readonly recoveryKeyFingerprint: string | null;
  readonly explicitUserAuthorized: boolean;
};

export type SovereignInbox = {
  readonly schemaVersion: typeof NEXUS_SOVEREIGN_INBOX_SCHEMA_VERSION;
  readonly inboxId: SovereignInboxId;
  readonly ownerIdentityRef: string;
  readonly authorizedDevices: readonly DeviceCredential[];
  readonly conversationRefs: readonly ConversationRef[];
  readonly encryptedMessageRefs: readonly EncryptedMessageRef[];
  readonly deliveryStateByMessage: Readonly<Record<EncryptedMessageRef, LocalMessageStatus>>;
  readonly retentionPolicy: InboxRetentionPolicy;
  readonly syncCheckpoints: readonly SynchronizationCheckpoint[];
  readonly revokedDeviceRefs: readonly DeviceRef[];
  readonly backup: BackupConfiguration;
};

export type ConversationMembership = {
  readonly conversationRef: ConversationRef;
  readonly participantRefs: readonly string[];
  readonly epoch: number;
  readonly archived: boolean;
  readonly mutedDeviceRefs: readonly DeviceRef[];
  readonly retentionClass: RetentionClass;
};

export type EncryptedMessageBlob = {
  readonly messageRef: EncryptedMessageRef;
  readonly conversationRef: ConversationRef;
  readonly correlationId: Sff3CorrelationId;
  readonly ciphertextBase64: string;
  readonly contentAuthTagBase64: string;
  readonly senderRef: string;
  readonly sentAt: string;
  readonly relayId: string | null;
  readonly localStatus: LocalMessageStatus;
  readonly financialInstructionStatus: FinancialInstructionStatus;
  readonly retentionClass: RetentionClass;
  readonly attachmentRefs: readonly AttachmentRef[];
};

export type ServerCiphertextRecord = {
  readonly messageRef: EncryptedMessageRef;
  readonly inboxId: SovereignInboxId;
  readonly conversationRef: ConversationRef;
  readonly ciphertextBase64: string;
  readonly contentAuthTagBase64: string;
  readonly senderFingerprint: string;
  readonly sizeBytes: number;
  readonly deliveredToRelayAt: string;
  readonly expiresAt: string | null;
  /** Operational metadata only — no plaintext fields. */
  readonly hasFinancialIntentSlot: boolean;
};

export type EncryptedAttachmentRecord = {
  readonly attachmentRef: AttachmentRef;
  readonly messageRef: EncryptedMessageRef;
  readonly ciphertextBase64: string;
  readonly contentAuthTagBase64: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly integrityHash: string;
  readonly expiresAt: string;
};

export type PrivacyPreservingNotification = {
  readonly notificationId: string;
  readonly inboxId: SovereignInboxId;
  readonly title: string;
  readonly body: string;
  readonly conversationRef: ConversationRef | null;
  readonly createdAt: string;
};

export type InboxFailureCode =
  | 'DEVICE_NOT_AUTHORIZED'
  | 'DEVICE_REVOKED'
  | 'ENROLLMENT_PENDING'
  | 'HISTORY_TRANSFER_DENIED'
  | 'DECRYPT_FAILED'
  | 'VAULT_PERMISSION_DENIED'
  | 'HELIOS_SCOPE_DENIED'
  | 'ATTACHMENT_REJECTED'
  | 'RETENTION_MANDATORY'
  | 'MEMBERSHIP_CONFLICT'
  | 'VALIDATION_FAILED';

export type InboxResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: InboxFailureCode; readonly message: string };

export function inboxOk<T>(value: T): InboxResult<T> {
  return { ok: true, value };
}

export function inboxErr<T>(code: InboxFailureCode, message: string): InboxResult<T> {
  return { ok: false, code, message };
}