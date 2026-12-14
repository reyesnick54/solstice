import type { UtcInstant } from '@solstice/domain';
import type { LedgerAmount } from '@solstice/money';

/** Immutable ReyBeam application object schema version (Wave 0). */
export const REYBEAM_APPLICATION_OBJECT_VERSION = 1 as const;

/** Wire `object_type` for an application-scoped ReyBeam object. */
export const REYBEAM_APPLICATION_OBJECT_TYPE = 'reybeam.application' as const;

export type ReyBeamObjectType = typeof REYBEAM_APPLICATION_OBJECT_TYPE;

export type ReyBeamTimeQuality = 'UTC_SYNCHRONIZED' | 'DEVICE_CLOCK' | 'ESTIMATED';

export type ReyBeamOriginIdentity = {
  readonly identityRef: string;
  readonly deviceRef: string | null;
};

export type ReyBeamRecipientBinding = {
  readonly bindingKind: 'MAILBOX' | 'SERVICE' | 'CONVERSATION';
  readonly targetRef: string;
};

export type ReyBeamMailboxOrService = {
  readonly serviceRef: string;
  readonly mailboxRef: string | null;
};

export type ReyBeamOriginalLifetime = {
  readonly ttlSeconds: number | null;
  readonly expiresAt: UtcInstant | null;
};

export type ReyBeamAuthorizedServiceClass =
  | 'OFFLINE_MESSAGING'
  | 'OFFLINE_MESSAGING_WITH_TRANSFER_INTENT'
  | 'RELAY_STORAGE_ONLY';

/**
 * Admission capability for ReyBeam application objects. Wave 0 stays
 * LICENSE_REQUIRED / inactive — no live adapter binding in this package.
 */
export type ReyBeamAdmissionCapability = {
  readonly capabilityId: string;
  readonly status: 'LICENSE_REQUIRED' | 'INACTIVE';
};

export type ReyBeamProtectionProfile = {
  readonly profileId: string;
  readonly contentEncryption: 'SEALED_OPAQUE' | 'NONE';
};

export type ReyBeamApplicationAuthentication = {
  readonly scheme: 'DEVICE_SIGNATURE' | 'HMAC_DIGEST' | 'UNAUTHENTICATED';
  readonly verifierRef: string;
  readonly digestAlgorithm: string;
  readonly authenticationDigest: string;
};

/**
 * Optional transfer intent reference carried beside sealed payload metadata.
 * Amounts use canonical ledger minor units when present.
 */
export type ReyBeamTransferIntentRef = {
  readonly intentRef: string;
  readonly amount: LedgerAmount | null;
};

/**
 * Canonical immutable ReyBeam application object (in-memory representation).
 * Wire encoding uses snake_case field names; see `ReyBeamApplicationObjectWire`.
 */
export type ReyBeamApplicationObject = {
  readonly version: typeof REYBEAM_APPLICATION_OBJECT_VERSION;
  readonly objectType: ReyBeamObjectType;
  readonly objectId: string;
  readonly originIdentity: ReyBeamOriginIdentity;
  readonly recipientBinding: ReyBeamRecipientBinding;
  readonly mailboxOrService: ReyBeamMailboxOrService;
  readonly conversationId: string;
  readonly transactionId: string | null;
  readonly parentObjectId: string | null;
  readonly createdTime: UtcInstant;
  readonly timeQuality: ReyBeamTimeQuality;
  readonly originalLifetime: ReyBeamOriginalLifetime;
  readonly contentLength: number;
  readonly sealedPayloadHash: string;
  readonly sealedPayload: string;
  readonly authorizedServiceClass: ReyBeamAuthorizedServiceClass;
  readonly admissionCapability: ReyBeamAdmissionCapability;
  readonly protectionProfile: ReyBeamProtectionProfile;
  readonly applicationAuthentication: ReyBeamApplicationAuthentication;
};

/** JSON / record representation before validation (snake_case keys). */
export type ReyBeamApplicationObjectWire = {
  readonly version: number;
  readonly object_type: string;
  readonly object_id: string;
  readonly origin_identity: {
    readonly identity_ref: string;
    readonly device_ref: string | null;
  };
  readonly recipient_binding: {
    readonly binding_kind: ReyBeamRecipientBinding['bindingKind'];
    readonly target_ref: string;
  };
  readonly mailbox_or_service: {
    readonly service_ref: string;
    readonly mailbox_ref: string | null;
  };
  readonly conversation_id: string;
  readonly transaction_id?: string | null;
  readonly parent_object_id?: string | null;
  readonly created_time: string;
  readonly time_quality: ReyBeamTimeQuality;
  readonly original_lifetime: {
    readonly ttl_seconds: number | null;
    readonly expires_at: string | null;
  };
  readonly content_length: number;
  readonly sealed_payload_hash: string;
  readonly sealed_payload: string;
  readonly authorized_service_class: ReyBeamAuthorizedServiceClass;
  readonly admission_capability: {
    readonly capability_id: string;
    readonly status: ReyBeamAdmissionCapability['status'];
  };
  readonly protection_profile: {
    readonly profile_id: string;
    readonly content_encryption: ReyBeamProtectionProfile['contentEncryption'];
  };
  readonly application_authentication: {
    readonly scheme: ReyBeamApplicationAuthentication['scheme'];
    readonly verifier_ref: string;
    readonly digest_algorithm: string;
    readonly authentication_digest: string;
  };
};