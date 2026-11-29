import type { ExternalFundingRecord } from '../prism-external-stablecoin-settlement/types.ts';
import { EXTERNAL_STABLECOIN_SETTLEMENT_CAPABILITY } from '../prism-external-stablecoin-settlement/types.ts';

export type StablecoinAssistedSettlementStage =
  | 'SOURCE_FIAT_FUNDED'
  | 'PROVIDER_FX_CONVERSION'
  | 'EXTERNAL_STABLECOIN_TRANSPORT'
  | 'DESTINATION_FIAT_CONVERSION'
  | 'LOCAL_FIAT_PAYOUT'
  | 'FINALITY_VERIFIED'
  | 'RECONCILED';

export type StablecoinAssistedWorkflowState = {
  readonly stagesCompleted: readonly StablecoinAssistedSettlementStage[];
  readonly externalToNativeLedger: false;
  readonly simulationOnly: true;
  readonly providerId: string;
  readonly fundingRecord: ExternalFundingRecord | null;
};

export function describeStablecoinAssistedWorkflow(
  fundingRecord: ExternalFundingRecord | null,
): StablecoinAssistedWorkflowState {
  const stages: StablecoinAssistedSettlementStage[] = ['SOURCE_FIAT_FUNDED'];
  if (!fundingRecord) {
    return Object.freeze({
      stagesCompleted: Object.freeze(stages),
      externalToNativeLedger: false,
      simulationOnly: true,
      providerId: 'none',
      fundingRecord: null,
    });
  }
  stages.push('PROVIDER_FX_CONVERSION');
  if (
    fundingRecord.lifecycleStage === 'EXTERNAL_FINALITY_PENDING' ||
    fundingRecord.lifecycleStage === 'EXTERNAL_FINALITY_VERIFIED'
  ) {
    stages.push('EXTERNAL_STABLECOIN_TRANSPORT');
  }
  if (
    fundingRecord.lifecycleStage === 'FIAT_CONVERSION_PENDING' ||
    fundingRecord.lifecycleStage === 'FIAT_SETTLEMENT_CONFIRMED'
  ) {
    stages.push('DESTINATION_FIAT_CONVERSION', 'LOCAL_FIAT_PAYOUT');
  }
  if (fundingRecord.lifecycleStage === 'FIAT_SETTLEMENT_CONFIRMED' || fundingRecord.lifecycleStage === 'CREDITED') {
    stages.push('FINALITY_VERIFIED');
  }
  if (fundingRecord.reconciliationStatus === 'MATCHED') {
    stages.push('RECONCILED');
  }
  return Object.freeze({
    stagesCompleted: Object.freeze(stages),
    externalToNativeLedger: false,
    simulationOnly: EXTERNAL_STABLECOIN_SETTLEMENT_CAPABILITY.environment === 'simulation',
    providerId: fundingRecord.providerId,
    fundingRecord,
  });
}