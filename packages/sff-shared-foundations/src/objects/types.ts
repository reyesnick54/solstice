/**
 * Versioned SFF 3.0 economic protocol objects.
 * Specifications only — canonical ledger, Kernel, and Evidence Vault remain authoritative.
 */

import type { ProtocolMoneyAmount } from '../amounts.ts';
import type { EconomicCorrelationBundle } from '../correlation/correlation.ts';
import type { ReplayProtectionFields } from '../idempotency/requirements.ts';
import type { PrivacyClass } from '../privacy/classification.ts';
import { sffObjectSchema, SFF_PROTOCOL_VERSION } from '../version.ts';

export type SffProtocolObjectHeader = {
  readonly schema: string;
  readonly protocolVersion: typeof SFF_PROTOCOL_VERSION;
  readonly objectId: string;
  readonly commitmentId: string;
  readonly privacyClass: PrivacyClass;
  readonly correlation: EconomicCorrelationBundle;
  readonly replay: ReplayProtectionFields;
  readonly createdAt: string;
};

export type InstitutionalAccountReference = SffProtocolObjectHeader & {
  readonly institutionalRef: string;
  readonly institutionId: string;
  readonly accountClass: string;
  readonly jurisdiction: string;
  readonly ledgerAccountRef: string;
};

export type InstitutionalStateAttestation = SffProtocolObjectHeader & {
  readonly institutionId: string;
  readonly attestedAt: string;
  readonly attestationKind: 'SOLVENCY' | 'LICENSE' | 'OPERATIONAL_POSTURE';
  readonly stateDigest: string;
  readonly maxAgeSeconds: string;
};

export type LedgerStateCommitment = SffProtocolObjectHeader & {
  readonly ledgerTipSeq: string;
  readonly journalRootHash: string;
  readonly asOf: string;
  readonly readOnly: true;
};

export type EconomicIntent = SffProtocolObjectHeader & {
  readonly actionType: string;
  readonly purposeCode: string;
  readonly actorId: string;
  readonly idempotencyKey: string;
  readonly amount: ProtocolMoneyAmount | null;
  readonly canonicalActionIntentRef: string | null;
};

export type AuthorizationReference = SffProtocolObjectHeader & {
  readonly kernelDecisionRef: string;
  readonly executionAuthorityDigest: string;
  readonly authorizedAt: string;
  readonly expiresAt: string;
  readonly scopedActionType: string;
};

export type FinancialReservation = SffProtocolObjectHeader & {
  readonly reservationLabel: string;
  readonly amount: ProtocolMoneyAmount;
  readonly holdUntil: string;
  readonly releaseOn: 'AUTHORIZED_EXECUTION' | 'EXPIRY' | 'CANCEL' | 'MANUAL_REVIEW';
};

export type SettlementLeg = SffProtocolObjectHeader & {
  readonly legIndex: string;
  readonly direction: 'DEBIT' | 'CREDIT';
  readonly amount: ProtocolMoneyAmount;
  readonly counterpartyRef: string;
  readonly assetRail: 'FIAT_LEDGER' | 'CHAIN_NATIVE' | 'SIMULATED_PROVIDER';
};

export type EconomicSettlementCapsule = SffProtocolObjectHeader & {
  readonly capsuleLabel: string;
  readonly legs: readonly SettlementLeg[];
  readonly settlementMode: 'ATOMIC' | 'SEQUENTIAL' | 'NETTED';
};

export type SettlementEvidence = SffProtocolObjectHeader & {
  readonly evidenceKind: string;
  readonly evidenceVaultRef: string;
  readonly payloadCommitmentId: string;
  readonly sealedAt: string;
};

export type AtlasSettlementCertificate = SffProtocolObjectHeader & {
  readonly atlasProfile: 'SIMULATION';
  readonly capsuleCommitmentId: string;
  readonly certificateDigest: string;
  readonly issuedAt: string;
};

export type NexusEconomicMessage = SffProtocolObjectHeader & {
  readonly messageKind: 'INTENT' | 'AUTHORIZATION' | 'SETTLEMENT' | 'RECEIPT' | 'EXCEPTION';
  readonly sourceSystem: 'ATLAS' | 'PRISM' | 'NEXUS' | 'SUNREY_CORE';
  readonly targetSystem: 'ATLAS' | 'PRISM' | 'NEXUS' | 'SUNREY_CORE';
  readonly bodyCommitmentId: string;
};

export type ProofOfEconomicIntent = SffProtocolObjectHeader & {
  readonly intentCommitmentId: string;
  readonly bindingKind: 'USER_SIGNED' | 'AGENT_PROPOSAL' | 'INSTITUTIONAL_POLICY';
  readonly presentationDigest: string;
};

export type EconomicReceipt = SffProtocolObjectHeader & {
  readonly outcome: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  readonly settledAmount: ProtocolMoneyAmount | null;
  readonly finalizedAt: string;
  readonly immutable: true;
};

export type ProviderFinalityEvidence = SffProtocolObjectHeader & {
  readonly providerId: string;
  readonly providerOperationRef: string;
  readonly finalityState: 'PROVISIONAL' | 'FINAL' | 'UNKNOWN';
  readonly observedAt: string;
  readonly signatureDigest: string;
};

export const SFF_OBJECT_SCHEMAS = Object.freeze({
  InstitutionalAccountReference: sffObjectSchema('institutional-account-reference'),
  InstitutionalStateAttestation: sffObjectSchema('institutional-state-attestation'),
  LedgerStateCommitment: sffObjectSchema('ledger-state-commitment'),
  EconomicIntent: sffObjectSchema('economic-intent'),
  AuthorizationReference: sffObjectSchema('authorization-reference'),
  FinancialReservation: sffObjectSchema('financial-reservation'),
  EconomicSettlementCapsule: sffObjectSchema('settlement-capsule'),
  SettlementLeg: sffObjectSchema('settlement-leg'),
  SettlementEvidence: sffObjectSchema('settlement-evidence'),
  AtlasSettlementCertificate: sffObjectSchema('atlas-settlement-certificate'),
  NexusEconomicMessage: sffObjectSchema('nexus-economic-message'),
  ProofOfEconomicIntent: sffObjectSchema('proof-of-economic-intent'),
  EconomicReceipt: sffObjectSchema('economic-receipt'),
  ProviderFinalityEvidence: sffObjectSchema('provider-finality-evidence'),
});

export type SffProtocolObject =
  | InstitutionalAccountReference
  | InstitutionalStateAttestation
  | LedgerStateCommitment
  | EconomicIntent
  | AuthorizationReference
  | FinancialReservation
  | EconomicSettlementCapsule
  | SettlementLeg
  | SettlementEvidence
  | AtlasSettlementCertificate
  | NexusEconomicMessage
  | ProofOfEconomicIntent
  | EconomicReceipt
  | ProviderFinalityEvidence;