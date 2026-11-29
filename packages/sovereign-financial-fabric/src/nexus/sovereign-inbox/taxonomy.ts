export const NEXUS_SOVEREIGN_INBOX_SCHEMA_VERSION = 'sunrey.sff3.nexus.sovereign-inbox.v1' as const;

export type ClientEnvironment =
  | 'MOBILE'
  | 'DESKTOP'
  | 'BROWSER'
  | 'INSTITUTIONAL_ENDPOINT'
  | 'AI_AGENT'
  | 'AUTONOMOUS_MACHINE';

export type RetentionClass =
  | 'ORDINARY_PRIVATE'
  | 'USER_RETAINED'
  | 'INSTITUTIONAL_BUSINESS'
  | 'SIGNED_CONTRACTUAL'
  | 'FINANCIAL_AUTHORIZATION_EVIDENCE'
  | 'LEGAL_ACCOUNTING_SETTLEMENT';

export type LocalMessageStatus =
  | 'PENDING'
  | 'DELIVERED'
  | 'OPENED'
  | 'ACKNOWLEDGED'
  | 'ARCHIVED';

/** Distinct from local message status — never conflated in APIs or notifications. */
export type FinancialInstructionStatus =
  | 'NOT_APPLICABLE'
  | 'PROPOSED'
  | 'KERNEL_PENDING'
  | 'AUTHORIZED'
  | 'SETTLED'
  | 'REFUSED';

export type DeviceAuthorizationState = 'PENDING_APPROVAL' | 'AUTHORIZED' | 'REVOKED';

export type BackupMode = 'USER_MANAGED_ENCRYPTED' | 'DEVICE_TO_DEVICE' | 'RECOVERY_KEY' | 'INSTITUTION_MANAGED';

export type ConversationParticipantRole = 'OWNER' | 'MEMBER' | 'BLOCKED' | 'MUTED';

export const RETENTION_CLASS_MANDATORY: ReadonlySet<RetentionClass> = new Set([
  'FINANCIAL_AUTHORIZATION_EVIDENCE',
  'LEGAL_ACCOUNTING_SETTLEMENT',
  'SIGNED_CONTRACTUAL',
]);

export const ALLOWED_ATTACHMENT_MIME_PREFIXES = Object.freeze([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
] as const);

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;