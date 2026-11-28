import { asIntentId } from '../../../../permissions/src/action-intent.ts';
import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { SpendabilityReservationId } from '../ids.ts';
import { ATLAS_MDCS_POLICY_VERSION } from './taxonomy.ts';
import type {
  DvpAbstractionKind,
  SettlementFinalityStage,
  SettlementLegKind,
  SettlementPredicateKind,
} from './taxonomy.ts';
import {
  asAtlasSettlementCorrelationId,
  asAtlasSettlementId,
  newAtlasSettlementLegId,
} from './ids.ts';
import type {
  SettlementAmount,
  SettlementAssetRef,
  SettlementDependencyEdge,
  SettlementInstruction,
  SettlementLeg,
} from './types.ts';

export type BuildLegInput = {
  readonly kind: SettlementLegKind;
  readonly ordinal: number;
  readonly sourceAmount: SettlementAmount;
  readonly destinationAmount: SettlementAmount | null;
  readonly institutionId: string | null;
  readonly accountRef: string | null;
  readonly counterpartyRef: string;
  readonly prerequisiteOrdinals: readonly number[];
  readonly requiredPredicates: readonly SettlementPredicateKind[];
  readonly authorityRequired: boolean;
  readonly atomicExecutionSupported: boolean;
  readonly enabled?: boolean;
};

function defaultRequiredFinality(kind: SettlementLegKind): SettlementFinalityStage {
  switch (kind) {
    case 'INSTITUTIONAL_BANK_TRANSFER':
    case 'INTERNAL_FIAT_LEDGER_POSTING':
    case 'FX_CONVERSION':
    case 'NATIVE_BLOCKCHAIN_TRANSFER':
    case 'CUSTODY_MOVEMENT':
      return 'IRREVERSIBLE_SETTLEMENT';
    case 'EXTERNAL_PAYMENT_PROVIDER':
    case 'PRISM_STABLECOIN_SETTLEMENT':
      return 'RECONCILED_SETTLEMENT';
    default:
      return 'RECONCILED_SETTLEMENT';
  }
}

export type BuildSettlementInstructionInput = {
  readonly seed: string;
  readonly originalActionIntentRef: string;
  readonly authorizedPrincipalId: string;
  readonly institutionId: string;
  readonly sourceAccountRef: string;
  readonly destinationAccountRef: string;
  readonly sourceAsset: SettlementAssetRef;
  readonly destinationAsset: SettlementAssetRef;
  readonly principalAmount: SettlementAmount;
  readonly counterpartyRefs: readonly string[];
  readonly authorizationEvidenceRefs: readonly string[];
  readonly reservationRefs: readonly SpendabilityReservationId[];
  readonly dependencyEdges: readonly SettlementDependencyEdge[];
  readonly executionDeadline: UtcInstant;
  readonly idempotencyKey: string;
  readonly correlationId: string;
  readonly legs: readonly BuildLegInput[];
  readonly dvpKind: DvpAbstractionKind;
  readonly createdAt: UtcInstant;
};

export function buildSettlementInstruction(input: BuildSettlementInstructionInput): SettlementInstruction {
  const settlementId = asAtlasSettlementId(`aset_${input.seed}`);
  const legByOrdinal = new Map<number, SettlementLeg>();

  for (const legInput of input.legs) {
    const legId = newAtlasSettlementLegId(settlementId, legInput.ordinal);
    const prereqIds = legInput.prerequisiteOrdinals.map((o) => {
      const prereq = legByOrdinal.get(o);
      if (!prereq) {
        throw new Error(`missing prerequisite leg ordinal ${o}`);
      }
      return prereq.legId;
    });
    const leg: SettlementLeg = Object.freeze({
      legId,
      settlementId,
      kind: legInput.kind,
      enabled: legInput.enabled ?? true,
      sourceAmount: legInput.sourceAmount,
      destinationAmount: legInput.destinationAmount,
      institutionId: legInput.institutionId,
      accountRef: legInput.accountRef,
      counterpartyRef: legInput.counterpartyRef,
      prerequisiteLegIds: Object.freeze([...prereqIds]),
      requiredFinality: defaultRequiredFinality(legInput.kind),
      requiredPredicates: Object.freeze([...legInput.requiredPredicates]),
      authorityRequired: legInput.authorityRequired,
      atomicExecutionSupported: legInput.atomicExecutionSupported,
      lifecycleState: 'CREATED',
      finality: null,
      submissionRef: null,
      submissionAttemptCount: 0,
      lastSubmissionAt: null,
      compensationLegId: null,
      idempotencyKey: `${input.idempotencyKey}:leg:${legInput.ordinal}`,
    });
    legByOrdinal.set(legInput.ordinal, leg);
  }

  const legs = [...input.legs]
    .sort((a, b) => a.ordinal - b.ordinal)
    .map((l) => legByOrdinal.get(l.ordinal)!);

  return Object.freeze({
    settlementId,
    originalActionIntentRef: asIntentId(input.originalActionIntentRef),
    authorizedPrincipalId: input.authorizedPrincipalId,
    institutionId: input.institutionId,
    sourceAccountRef: input.sourceAccountRef,
    destinationAccountRef: input.destinationAccountRef,
    sourceAsset: input.sourceAsset,
    destinationAsset: input.destinationAsset,
    principalAmount: input.principalAmount,
    counterpartyRefs: Object.freeze([...input.counterpartyRefs]),
    policyVersion: ATLAS_MDCS_POLICY_VERSION,
    authorizationEvidenceRefs: Object.freeze([...input.authorizationEvidenceRefs]),
    reservationRefs: Object.freeze([...input.reservationRefs]),
    dependencyEdges: Object.freeze([...input.dependencyEdges]),
    executionDeadline: input.executionDeadline,
    idempotencyKey: input.idempotencyKey,
    correlationId: asAtlasSettlementCorrelationId(input.correlationId),
    legs: Object.freeze(legs),
    predicates: Object.freeze([]),
    lifecycleState: 'CREATED',
    dvpKind: input.dvpKind,
    claimsUniversalAtomicity: false,
    createdAt: input.createdAt,
    updatedAt: input.createdAt,
    executionAuthority: null,
  });
}