import type { UtcInstant } from '../../../domain/src/time.ts';
import type { SolsticeIdentityId } from '../ids.ts';
import { NEXUS_SEI_PROTOCOL_VERSION } from './capability.ts';
import type {
  SeiActorClassification,
  SeiAssuranceClassification,
  SeiCommunicationCapability,
  SeiCommunicationPublicKeyRef,
  SovereignEconomicIdentity,
} from './types.ts';

export function buildSovereignEconomicIdentity(input: {
  readonly identityId: string;
  readonly canonicalSubjectRef: SolsticeIdentityId | string;
  readonly actorClassification: SeiActorClassification;
  readonly pseudonymousCommunicationId: string;
  readonly controllingPrincipalRef: string | null;
  readonly credentialIssuerRefs: readonly string[];
  readonly assuranceClassification: SeiAssuranceClassification;
  readonly communicationPublicKeys: readonly SeiCommunicationPublicKeyRef[];
  readonly permittedCommunicationCapabilities: readonly SeiCommunicationCapability[];
  readonly credentialExpiresAt: UtcInstant;
  readonly now: UtcInstant;
  readonly keyVersion?: number;
}): SovereignEconomicIdentity {
  const revoked = false;
  const verificationStatus = assuranceMapsToVerification(input.assuranceClassification);
  return Object.freeze({
    protocolVersion: NEXUS_SEI_PROTOCOL_VERSION,
    identityId: input.identityId,
    canonicalSubjectRef: input.canonicalSubjectRef,
    actorClassification: input.actorClassification,
    pseudonymousCommunicationId: input.pseudonymousCommunicationId,
    controllingPrincipalRef: input.controllingPrincipalRef,
    credentialIssuerRefs: Object.freeze([...input.credentialIssuerRefs]),
    verificationStatus,
    assuranceClassification: input.assuranceClassification,
    communicationPublicKeys: Object.freeze(input.communicationPublicKeys.map((k) => Object.freeze({ ...k }))),
    deviceCredentialRefs: Object.freeze([]),
    permittedCommunicationCapabilities: Object.freeze([...input.permittedCommunicationCapabilities]),
    serviceDiscoveryPermissions: Object.freeze(['INVITATION_ONLY', 'RESTRICTED_RELAY']),
    credentialExpiresAt: input.credentialExpiresAt,
    revoked,
    keyVersion: input.keyVersion ?? 1,
    financialAuthorizationSeparated: true,
    grantsExecutionAuthority: false,
  });
}

function assuranceMapsToVerification(
  assurance: SeiAssuranceClassification,
): SovereignEconomicIdentity['verificationStatus'] {
  if (assurance === 'UNVERIFIED_COMMUNICATION_PARTICIPANT') {
    return 'PENDING';
  }
  return 'VERIFIED';
}

/** Actor classification does not imply regulatory or financial permission. */
export function actorClassificationImpliesFinancialPermission(_classification: SeiActorClassification): false {
  return false;
}