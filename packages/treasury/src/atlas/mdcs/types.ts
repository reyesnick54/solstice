import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { IntentId } from '../../../../permissions/src/action-intent.ts';
import type { ExecutionAuthority } from '../../../../permissions/src/execution-authority.ts';
import type { SpendabilityReservationId } from '../ids.ts';
import type {
  DvpAbstractionKind,
  SettlementFinalityStage,
  SettlementInstructionLifecycle,
  SettlementLegKind,
  SettlementPredicateKind,
} from './taxonomy.ts';
import type { AtlasSettlementCorrelationId, AtlasSettlementId, AtlasSettlementLegId } from './ids.ts';

export type SettlementAssetRef = {
  readonly kind: 'FIAT' | 'NATIVE_SR' | 'NATIVE_MR' | 'FX_PAIR' | 'CUSTODY_ASSET' | 'EXTERNAL_STABLECOIN';
  readonly currencyOrAssetCode: string;
  readonly networkRef: string | null;
};

export type SettlementAmount = {
  readonly amountMinor: bigint;
  readonly asset: SettlementAssetRef;
};

export type SettlementDependencyEdge = {
  readonly prerequisiteLegId: AtlasSettlementLegId;
  readonly dependentLegId: AtlasSettlementLegId;
};

export type AuthenticatedEvidenceRef = {
  readonly evidenceRef: string;
  readonly sealedAt: UtcInstant;
  readonly evidenceKind: string;
};

export type SettlementPredicate = {
  readonly predicateId: string;
  readonly kind: SettlementPredicateKind;
  readonly legId: AtlasSettlementLegId | null;
  readonly requiredEvidenceKinds: readonly string[];
  readonly satisfiedEvidenceRefs: readonly AuthenticatedEvidenceRef[];
  readonly satisfied: boolean;
};

export type SettlementLegFinality = {
  readonly stage: SettlementFinalityStage;
  readonly observedAt: UtcInstant;
  readonly providerRef: string | null;
  readonly reversible: boolean;
};

export type SettlementLeg = {
  readonly legId: AtlasSettlementLegId;
  readonly settlementId: AtlasSettlementId;
  readonly kind: SettlementLegKind;
  readonly enabled: boolean;
  readonly sourceAmount: SettlementAmount;
  readonly destinationAmount: SettlementAmount | null;
  readonly institutionId: string | null;
  readonly accountRef: string | null;
  readonly counterpartyRef: string;
  readonly prerequisiteLegIds: readonly AtlasSettlementLegId[];
  readonly requiredFinality: SettlementFinalityStage;
  readonly requiredPredicates: readonly SettlementPredicateKind[];
  readonly authorityRequired: boolean;
  readonly atomicExecutionSupported: boolean;
  readonly lifecycleState: SettlementInstructionLifecycle;
  readonly finality: SettlementLegFinality | null;
  readonly submissionRef: string | null;
  readonly submissionAttemptCount: number;
  readonly lastSubmissionAt: UtcInstant | null;
  readonly compensationLegId: AtlasSettlementLegId | null;
  readonly idempotencyKey: string;
};

export type SettlementInstruction = {
  readonly settlementId: AtlasSettlementId;
  readonly originalActionIntentRef: IntentId;
  readonly authorizedPrincipalId: string;
  readonly institutionId: string;
  readonly sourceAccountRef: string;
  readonly destinationAccountRef: string;
  readonly sourceAsset: SettlementAssetRef;
  readonly destinationAsset: SettlementAssetRef;
  readonly principalAmount: SettlementAmount;
  readonly counterpartyRefs: readonly string[];
  readonly policyVersion: string;
  readonly authorizationEvidenceRefs: readonly string[];
  readonly reservationRefs: readonly SpendabilityReservationId[];
  readonly dependencyEdges: readonly SettlementDependencyEdge[];
  readonly executionDeadline: UtcInstant;
  readonly idempotencyKey: string;
  readonly correlationId: AtlasSettlementCorrelationId;
  readonly legs: readonly SettlementLeg[];
  readonly predicates: readonly SettlementPredicate[];
  readonly lifecycleState: SettlementInstructionLifecycle;
  readonly dvpKind: DvpAbstractionKind;
  readonly claimsUniversalAtomicity: false;
  readonly createdAt: UtcInstant;
  readonly updatedAt: UtcInstant;
  readonly executionAuthority: ExecutionAuthority | null;
};

export type SettlementLegSubmissionOutcome =
  | {
      readonly kind: 'ACCEPTED';
      readonly submissionRef: string;
      readonly finalityStage: SettlementFinalityStage;
      readonly httpStatusNotSettlementProof: true;
    }
  | {
      readonly kind: 'PENDING';
      readonly submissionRef: string;
      readonly finalityStage: SettlementFinalityStage;
    }
  | { readonly kind: 'SUBMISSION_UNKNOWN'; readonly submissionRef: string | null; readonly reason: string }
  | { readonly kind: 'REJECTED'; readonly reason: string }
  | { readonly kind: 'LEG_UNAVAILABLE'; readonly reason: string };

export type SettlementCoordinationSnapshot = {
  readonly instruction: SettlementInstruction;
  readonly sealedEvidenceRefs: readonly string[];
  readonly workflowGeneration: number;
};