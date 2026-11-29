import type { UtcInstant } from '../../../domain/src/time.ts';
import type { SolsticeIdentityId } from '../ids.ts';
import type { NEXUS_SEI_PROTOCOL_VERSION } from './capability.ts';

export const SEI_ACTOR_CLASSIFICATIONS = [
  'INDIVIDUAL_HUMAN',
  'ENTERPRISE',
  'FINANCIAL_INSTITUTION',
  'PUBLIC_INSTITUTION',
  'AI_AGENT',
  'AUTONOMOUS_MACHINE',
  'PRODUCTIVE_ASSET',
  'APPROVED_NETWORK_OPERATOR',
] as const;

export type SeiActorClassification = (typeof SEI_ACTOR_CLASSIFICATIONS)[number];

export const SEI_ASSURANCE_CLASSIFICATIONS = [
  'UNVERIFIED_COMMUNICATION_PARTICIPANT',
  'CRYPTOGRAPHICALLY_AUTHENTICATED_PARTICIPANT',
  'VERIFIED_INDIVIDUAL',
  'VERIFIED_ENTERPRISE',
  'VERIFIED_INSTITUTION',
  'QUALIFIED_AI_AGENT',
  'QUALIFIED_MACHINE_OR_PRODUCTIVE_ASSET',
] as const;

export type SeiAssuranceClassification = (typeof SEI_ASSURANCE_CLASSIFICATIONS)[number];

export const SEI_COMMUNICATION_CAPABILITIES = [
  'ECONOMIC_SIGNAL',
  'NEGOTIATION',
  'SETTLEMENT_COORDINATION',
  'ORACLE_REQUEST',
  'AGENT_CAPABILITY_DISCLOSURE',
  'RESTRICTED_SERVICE_DISCOVERY',
] as const;

export type SeiCommunicationCapability = (typeof SEI_COMMUNICATION_CAPABILITIES)[number];

export const SEI_KEY_ROLES = [
  'COMMUNICATION_ENCRYPTION',
  'COMMUNICATION_AUTHENTICATION',
  'DEVICE_IDENTITY',
  'ECONOMIC_INTENT_SIGNING',
  'FINANCIAL_AUTHORIZATION',
  'WALLET_CUSTODY',
  'BLOCKCHAIN_VALIDATOR',
] as const;

export type SeiKeyRole = (typeof SEI_KEY_ROLES)[number];

export type SeiCommunicationPublicKeyRef = {
  readonly keyId: string;
  readonly role: 'COMMUNICATION_ENCRYPTION' | 'COMMUNICATION_AUTHENTICATION';
  readonly publicKeyMultibase: string;
  readonly keyVersion: number;
  readonly activatedAt: UtcInstant;
  readonly revokedAt: UtcInstant | null;
};

export type SeiDeviceCredentialRef = {
  readonly deviceCredentialId: string;
  readonly deviceId: string;
  readonly enrollmentAssurance: SeiAssuranceClassification;
  readonly revoked: boolean;
};

export type SovereignEconomicIdentity = {
  readonly protocolVersion: typeof NEXUS_SEI_PROTOCOL_VERSION;
  readonly identityId: string;
  readonly canonicalSubjectRef: SolsticeIdentityId | string;
  readonly actorClassification: SeiActorClassification;
  readonly pseudonymousCommunicationId: string;
  readonly controllingPrincipalRef: string | null;
  readonly credentialIssuerRefs: readonly string[];
  readonly verificationStatus: 'PENDING' | 'VERIFIED' | 'REVOKED' | 'EXPIRED';
  readonly assuranceClassification: SeiAssuranceClassification;
  readonly communicationPublicKeys: readonly SeiCommunicationPublicKeyRef[];
  readonly deviceCredentialRefs: readonly SeiDeviceCredentialRef[];
  readonly permittedCommunicationCapabilities: readonly SeiCommunicationCapability[];
  readonly serviceDiscoveryPermissions: readonly ('INVITATION_ONLY' | 'ORG_DIRECTORY' | 'USER_APPROVED_CONTACT' | 'RESTRICTED_RELAY')[];
  readonly credentialExpiresAt: UtcInstant;
  readonly revoked: boolean;
  readonly keyVersion: number;
  readonly financialAuthorizationSeparated: true;
  readonly grantsExecutionAuthority: false;
};

export type PortableCommunicationCredential = {
  readonly credentialId: string;
  readonly schemaVersion: typeof NEXUS_SEI_PROTOCOL_VERSION;
  readonly issuerDid: string;
  readonly subjectCommunicationId: string;
  readonly actorClassification: SeiActorClassification;
  readonly assuranceClassification: SeiAssuranceClassification;
  readonly permittedCapabilities: readonly SeiCommunicationCapability[];
  readonly deviceCredentialId: string | null;
  readonly communicationAuthenticationKeyId: string;
  readonly issuedAt: UtcInstant;
  readonly expiresAt: UtcInstant;
  readonly proofMultibase: string;
  readonly grantsFinancialAuthority: false;
};