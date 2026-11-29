import type { DeviceId, SolsticeIdentityId } from '@solstice/identity';

export const CONVERSATION_KINDS = [
  'DIRECT',
  'GROUP',
  'INSTITUTION_MANAGED',
  'AI_AGENT_SESSION',
  'MACHINE_ENTERPRISE',
] as const;

export type ConversationKind = (typeof CONVERSATION_KINDS)[number];

export const PARTICIPANT_ROLES = [
  'HUMAN',
  'INSTITUTION',
  'AI_AGENT',
  'MACHINE',
  'RELAY',
] as const;

export type ParticipantRole = (typeof PARTICIPANT_ROLES)[number];

export const PROPOSAL_TYPES = [
  'INVITE_PARTICIPANT',
  'ACCEPT_INVITE',
  'ADD_DEVICE',
  'REMOVE_DEVICE',
  'REMOVE_PARTICIPANT',
  'REVOKE_CREDENTIAL',
] as const;

export type ProposalType = (typeof PROPOSAL_TYPES)[number];

export type NexusCommunicationIdentityRef = {
  readonly identityId: SolsticeIdentityId;
  readonly role: ParticipantRole;
  readonly institutionRef?: string;
};

export type NexusDeviceCredentialRef = {
  readonly deviceId: DeviceId;
  readonly identityId: SolsticeIdentityId;
  readonly credentialStatus: 'ACTIVE' | 'REVOKED' | 'EXPIRED';
  readonly hardwareBacked: boolean;
  readonly expiresAt: string;
};

export type NexusMessagingFailureCode =
  | 'UNSUPPORTED_PROTOCOL'
  | 'INVALID_SIGNATURE'
  | 'EXPIRED_CREDENTIAL'
  | 'REVOKED_CREDENTIAL'
  | 'UNAUTHORIZED_PARTICIPANT'
  | 'REPLAY_DETECTED'
  | 'CONFLICTING_COMMIT'
  | 'STALE_EPOCH'
  | 'CIPHERTEXT_INTEGRITY'
  | 'DECRYPTION_FAILED'
  | 'AI_PLAINTEXT_DENIED'
  | 'NO_PLAINTEXT_FALLBACK';

export type NexusMessagingResult<T> =
  | { readonly outcome: 'OK'; readonly value: T }
  | { readonly outcome: 'REFUSE'; readonly code: NexusMessagingFailureCode; readonly reason: string };

export type ConversationId = string & { readonly __brand: 'ConversationId' };
export type EpochId = string & { readonly __brand: 'EpochId' };
export type MessageId = string & { readonly __brand: 'MessageId' };
export type ProposalId = string & { readonly __brand: 'ProposalId' };
export type CommitId = string & { readonly __brand: 'CommitId' };