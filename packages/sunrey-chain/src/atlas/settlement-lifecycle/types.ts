import type {
  SETTLEMENT_INSTRUCTION_SCHEMA_VERSION,
  SettlementFinalityClassification,
  SettlementLifecycleStage,
} from './constants.ts';

/** Amount in minor units — never floating point. */
export type SettlementAmountCommitment = {
  readonly currencyCode: string;
  readonly amountMinor: string;
  readonly assetId: string;
};

export type SettlementLegEvidenceRef = {
  readonly legIndex: string;
  readonly legEvidenceCommitment: string;
  readonly providerOperationRef: string | null;
  readonly finalityClassification: SettlementFinalityClassification;
};

export type AtlasSettlementInstruction = {
  readonly schemaVersion: typeof SETTLEMENT_INSTRUCTION_SCHEMA_VERSION;
  readonly instructionId: string;
  readonly instructionCommitment: string;
  readonly economicIntentCommitment: string;
  readonly authorizationEvidenceCommitment: string;
  readonly policyCommitment: string;
  readonly reservationCommitment: string;
  readonly sourceAmount: SettlementAmountCommitment;
  readonly destinationAmount: SettlementAmountCommitment;
  readonly legEvidenceRefs: readonly SettlementLegEvidenceRef[];
  readonly lifecycleStage: SettlementLifecycleStage;
  readonly finalityClassification: SettlementFinalityClassification;
  readonly createdAt: string;
  readonly updatedAt: string;
};

export type BuildSettlementInstructionInput = {
  readonly instructionId: string;
  readonly economicIntentCommitment: string;
  readonly authorizationEvidenceCommitment: string;
  readonly policyCommitment: string;
  readonly reservationCommitment: string;
  readonly sourceAmount: SettlementAmountCommitment;
  readonly destinationAmount: SettlementAmountCommitment;
  readonly legEvidenceRefs: readonly SettlementLegEvidenceRef[];
  readonly lifecycleStage: SettlementLifecycleStage;
  readonly finalityClassification: SettlementFinalityClassification;
  readonly createdAt: string;
  readonly updatedAt: string;
};