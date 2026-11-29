import type {
  PeiConsumptionMode,
  PeiDisclosureProfile,
  PeiProofClassification,
} from './constants.ts';

export type PeiReplayFields = {
  readonly nonce: string;
  readonly issuedAt: string;
  readonly expiresAt: string;
};

export type PeiCorrelationBundle = {
  readonly bundleId: string;
  readonly economicMessageId: string;
  readonly proofOfEconomicIntentId: string | null;
  readonly userOrAgentIntentId: string | null;
  readonly financialAuthorizationId: string | null;
  readonly reservationId: string | null;
  readonly executionId: string | null;
  readonly settlementCapsuleId: string | null;
  readonly settlementCertificateId: string | null;
  readonly evidenceIds: readonly string[];
  readonly createdAt: string;
};

export type PeiPermittedAudience = {
  readonly audienceKind: 'INSTITUTION' | 'MERCHANT' | 'AGENT' | 'APPLICATION' | 'AUDITOR' | 'REGULATOR';
  readonly audienceId: string;
  readonly tenantId: string;
  readonly domainId: string;
};

export type CanonicalEconomicTerms = {
  readonly actionType: string;
  readonly sourceAccountRef: string;
  readonly destinationAccountRef: string;
  readonly currency: string;
  readonly amountMinor: string;
  readonly maximumFeesMinor: string;
  readonly minimumProceedsMinor: string;
  readonly maximumSlippageBps: string;
  readonly transactionPurpose: string;
  readonly deliveryConditions: string | null;
  readonly quoteRef: string | null;
  readonly settlementRouteConstraints: string;
  readonly executionDeadline: string;
};

export type ProofOfEconomicIntent = {
  readonly schemaVersion: typeof import('./constants.ts').PEI_SCHEMA_VERSION;
  readonly protocolVersion: string;
  readonly proofId: string;
  readonly domainId: string;
  readonly economicMessageRef: string;
  readonly economicPayloadCommitment: string;
  readonly originatingIdentityRef: string;
  readonly controllingPrincipalRef: string;
  readonly authorizedSignerRef: string;
  readonly signingKeyId: string;
  readonly signingKeyVersion: string;
  readonly economicActionClassification: string;
  readonly mandateRef: string;
  readonly mandateVersion: string;
  readonly policyRef: string;
  readonly policyCommitment: string;
  readonly intendedCounterpartyRef: string;
  readonly permittedAudience: PeiPermittedAudience;
  readonly economicTermsCommitment: string;
  readonly actionIntentRef: string | null;
  readonly correlation: PeiCorrelationBundle;
  readonly replay: PeiReplayFields;
  readonly notBefore: string | null;
  readonly createdAt: string;
  readonly intentCommitmentId: string;
  readonly signatureAlgorithm: string;
  readonly digitalSignatureHex: string;
  readonly evidenceRefs: readonly string[];
  readonly verificationClassification: PeiProofClassification;
  readonly consumptionMode: PeiConsumptionMode;
  readonly consumptionLimit: string | null;
  readonly isNotExecutionAuthority: true;
};

export type PeiSigningCredential = {
  readonly credentialId: string;
  readonly principalId: string;
  readonly signerRef: string;
  readonly keyId: string;
  readonly keyVersion: string;
  readonly secretUtf8: string;
  readonly audience: PeiPermittedAudience;
};

export type PeiVerificationContext = {
  readonly nowUtc: string;
  readonly tenantId: string;
  readonly domainId: string;
  readonly expectedAudienceId: string;
  readonly revokedProofIds?: ReadonlySet<string>;
  readonly revokedMandateRefs?: ReadonlySet<string>;
  readonly revokedKeyIds?: ReadonlySet<string>;
  readonly nonceRegistry?: ReadonlyMap<string, string>;
  readonly economicMessageBodyCommitment?: string;
  readonly expectedPolicyCommitment?: string;
  readonly mandateActive?: boolean;
  readonly signerAuthorized?: boolean;
};

export type PeiVerificationResult = {
  readonly valid: boolean;
  readonly historicallyValid: boolean;
  readonly executionEligible: boolean;
  readonly reasons: readonly string[];
  readonly commitmentIntact: boolean;
  readonly signatureValid: boolean;
  readonly audienceBound: boolean;
  readonly mandateInScope: boolean;
  readonly notExpired: boolean;
  readonly notRevoked: boolean;
  readonly messageIntegrity: boolean;
  readonly isExecutionAuthority: false;
};

export type PeiDisclosedProof = {
  readonly profile: PeiDisclosureProfile;
  readonly proofId: string;
  readonly disclosedFields: Readonly<Record<string, string | null>>;
  readonly disclosedAt: string;
  readonly disclosureDigest: string;
};

export type PeiConsumptionRecord = {
  readonly proofId: string;
  readonly consumptionId: string;
  readonly consumedAt: string;
  readonly amountMinor: string;
  readonly remainingUses: string | null;
  readonly executionRef: string | null;
  readonly cancelled: boolean;
};

export type PeiConsumptionLedger = {
  readonly proofId: string;
  readonly mode: PeiConsumptionMode;
  readonly limit: string | null;
  readonly consumedCount: string;
  readonly consumedAmountMinor: string;
  readonly revoked: boolean;
  readonly expiredAt: string | null;
};

export type PeiBuildInput = {
  readonly domainId: string;
  readonly economicMessageRef: string;
  readonly economicPayloadCommitment: string;
  readonly originatingIdentityRef: string;
  readonly controllingPrincipalRef: string;
  readonly economicActionClassification: string;
  readonly mandateRef: string;
  readonly mandateVersion: string;
  readonly policyRef: string;
  readonly policyCommitment: string;
  readonly intendedCounterpartyRef: string;
  readonly permittedAudience: PeiPermittedAudience;
  readonly economicTerms: CanonicalEconomicTerms;
  readonly actionIntentRef?: string | null;
  readonly correlation: PeiCorrelationBundle;
  readonly replay: PeiReplayFields;
  readonly notBefore?: string | null;
  readonly createdAt: string;
  readonly evidenceRefs?: readonly string[];
  readonly verificationClassification: PeiProofClassification;
  readonly consumptionMode: PeiConsumptionMode;
  readonly consumptionLimit?: string | null;
  readonly proofId?: string;
};

export type PeiPqcAgilityDescriptor = {
  readonly currentAlgorithm: string;
  readonly supportedFutureAlgorithms: readonly string[];
  readonly verificationOnlyLegacy: readonly string[];
};