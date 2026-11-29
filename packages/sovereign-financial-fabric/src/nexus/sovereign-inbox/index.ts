export { SFF3_NEXUS_SOVEREIGN_INBOX_CAPABILITY } from './capability.ts';
export {
  aesGcmDecrypt,
  aesGcmEncrypt,
  generateDeviceMessageKey,
  packCiphertext,
  unpackCiphertext,
} from './crypto.ts';
export { runSovereignInboxSandboxScenarios, type ScenarioResult } from './demo.ts';
export { EncryptedLocalInboxStore } from './local-store.ts';
export { buildPrivacyPreservingNotification, assertNotificationHasNoFinancialLeak } from './notifications.ts';
export type {
  EconomicEvidenceRetentionPort,
  HeliosCommunicationPermissionPort,
  NexusIdentityVerificationPort,
  VaultStoragePermissionPort,
} from './ports.ts';
export { SovereignInboxService, type SovereignInboxServiceOptions } from './service.ts';
export { MandatoryEvidenceLedger, RelayCiphertextStore } from './store.ts';
export { buildSyncDelta, dedupeMessagesByRef, mergeMembershipDeterministic } from './sync.ts';
export {
  NEXUS_SOVEREIGN_INBOX_SCHEMA_VERSION,
  RETENTION_CLASS_MANDATORY,
  type BackupMode,
  type ClientEnvironment,
  type FinancialInstructionStatus,
  type LocalMessageStatus,
  type RetentionClass,
} from './taxonomy.ts';
export type {
  ConversationMembership,
  ConversationRef,
  DeviceCredential,
  DeviceRef,
  EncryptedAttachmentRecord,
  EncryptedMessageBlob,
  EncryptedMessageRef,
  InboxResult,
  PrivacyPreservingNotification,
  ServerCiphertextRecord,
  SovereignInbox,
  SovereignInboxId,
} from './types.ts';
export { inboxErr, inboxOk } from './types.ts';
export { sealAttachment, validateAttachmentMime, verifyAttachmentIntegrity } from './attachments.ts';