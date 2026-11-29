import type { ESC_SCHEMA_VERSION, EscLifecycleStatus } from './constants.ts';

export type ReplayProtectionFields = {
  readonly nonce: string;
  readonly issuedAt: string;
  readonly expiresAt: string;
};

export type SettlementDependencyNode = {
  readonly dependencyId: string;
  readonly kind: 'RESERVATION' | 'QUOTE' | 'RAIL_LEG' | 'COMPLIANCE' | 'EXTERNAL_PROVIDER' | 'ASC_CERTIFICATE';
  readonly ref: string;
  readonly satisfied: boolean;
};

export type SettlementDependencyGraph = {
  readonly graphId: string;
  readonly nodes: readonly SettlementDependencyNode[];
};

export type EscProtocolAmount = {
  readonly kind: 'MONEY_MINOR_UNITS';
  readonly currency: string;
  readonly minorUnits: string;
};

export type EscCorrelationBundle = {
  readonly schema: string;
  readonly protocolVersion: string;
  readonly bundleId: string;
  readonly economicMessageId: string;
  readonly userOrAgentIntentId: string;
  readonly financialAuthorizationId: string | null;
  readonly reservationId: string | null;
  readonly executionId: string | null;
  readonly externalSettlementId: string | null;
  readonly accountingEntryIds: readonly string[];
  readonly evidenceIds: readonly string[];
  readonly finalReceiptId: string | null;
  readonly privacyClass: string;
  readonly createdAt: string;
};

export type EscAssetAmount = {
  readonly assetId: string;
  readonly amount: EscProtocolAmount;
};

export type EconomicSettlementCapsule = {
  readonly schemaVersion: typeof ESC_SCHEMA_VERSION;
  readonly protocolVersion: string;
  readonly capsuleId: string;
  readonly capsuleCommitmentId: string;
  readonly correlation: EscCorrelationBundle;
  readonly replay: ReplayProtectionFields;
  readonly actionIntentRef: string;
  readonly economicIntentCommitment: string;
  readonly authorizedPrincipalRef: string;
  readonly authorizedAgentRef: string | null;
  readonly sourceAccountRef: string;
  readonly destinationAccountRef: string;
  readonly sourceAsset: EscAssetAmount;
  readonly destinationAsset: EscAssetAmount;
  readonly sourceAmountMinor: string;
  readonly minimumDestinationAmountMinor: string;
  readonly maximumAuthorizedFeesMinor: string;
  readonly maximumAcceptableSlippageBps: string;
  readonly executableQuoteRef: string | null;
  readonly quoteExpiresAt: string | null;
  readonly settlementRouteRef: string;
  readonly settlementDependencies: SettlementDependencyGraph;
  readonly liquidityReservationRefs: readonly string[];
  readonly complianceEvidenceCommitment: string;
  readonly institutionalPolicyCommitment: string;
  readonly executionAuthorizationRef: string | null;
  readonly materialTermsCommitment: string;
  readonly tenantId: string;
  readonly idempotencyKey: string;
  readonly createdAt: string;
  readonly capsuleExpiresAt: string;
  readonly lifecycleStatus: EscLifecycleStatus;
  readonly authorizationBindingDigest: string | null;
  readonly principalSignatureHex: string;
  readonly invalidatedAt: string | null;
  readonly executedAt: string | null;
  readonly atlasSettlementCertificateRef: string | null;
  readonly nexusMessageSlotRef: string | null;
};

export type EscCapsuleLifecycleHistoryEntry = {
  readonly capsuleId: string;
  readonly fromStatus: EscLifecycleStatus | null;
  readonly toStatus: EscLifecycleStatus;
  readonly transitionedAt: string;
  readonly reason: string;
  readonly materialTermsCommitment: string;
  readonly sealedEvidenceRef: string | null;
};

export type EscSigningCredential = {
  readonly credentialId: string;
  readonly principalId: string;
  readonly secretUtf8: string;
};

export type EscVerificationContext = {
  readonly nowUtc: string;
  readonly tenantId: string;
  readonly revokedCapsuleIds?: ReadonlySet<string>;
  readonly nonceOwners?: ReadonlyMap<string, string>;
  readonly idempotencyOwners?: ReadonlyMap<string, string>;
  readonly executedCapsuleIds?: ReadonlySet<string>;
  readonly requireQuote?: boolean;
  readonly requireReservation?: boolean;
  readonly requireExecutionAuthorization?: boolean;
  readonly expectedSettlementRouteRef?: string;
};

export type EscVerificationResult = {
  readonly valid: boolean;
  readonly reasons: readonly string[];
  readonly commitmentIntact: boolean;
  readonly signatureValid: boolean;
  readonly nonceUnique: boolean;
  readonly notExpired: boolean;
  readonly quoteValid: boolean;
  readonly reservationValid: boolean;
  readonly dependenciesSatisfied: boolean;
  readonly authorizationBindingIntact: boolean;
  readonly tenantBound: boolean;
  readonly notReplayed: boolean;
};

export type EscDisclosedCapsule = {
  readonly profile: import('./constants.ts').EscDisclosureProfile;
  readonly capsuleId: string;
  readonly disclosedFields: Readonly<Record<string, string | null>>;
  readonly disclosedAt: string;
  readonly disclosureDigest: string;
};

export type EscExecutionGateInput = {
  readonly capsule: EconomicSettlementCapsule;
  readonly executionAuthorityDigest: string;
  readonly scopedActionType: string;
  readonly authorityExpiresAt: string;
};

export type EscExecutionGateResult = {
  readonly permitted: boolean;
  readonly reasons: readonly string[];
};

/** Future NEXUS Economic Message integration slot — messaging protocol not implemented here. */
export type NexusEconomicMessageSlot = {
  readonly slotRef: string;
  readonly messageKind: 'INTENT' | 'AUTHORIZATION' | 'SETTLEMENT' | 'RECEIPT' | 'EXCEPTION';
  readonly bodyCommitmentId: string;
  readonly boundCapsuleCommitmentId: string;
};

export type ProofOfEconomicIntentSlot = {
  readonly presentationDigest: string;
  readonly intentCommitmentId: string;
  readonly bindingKind: 'USER_SIGNED' | 'AGENT_PROPOSAL' | 'INSTITUTIONAL_POLICY';
};