import type { FormalModel } from '../explore.ts';
import type { FormalProfile } from '../types.ts';
import { createConsensusModel } from './consensus.ts';
import { createAdaptiveFeeMarketModel } from './adaptive-fee-market.ts';
import { createCryptoPolicyModel } from './crypto-policy.ts';
import { createDvpModel } from './dvp.ts';
import { createFeeModel } from './fees.ts';
import { createGovernanceModel } from './governance.ts';
import { createInteropAssetModel } from './interop-asset.ts';
import { createInteropPacketModel } from './interop-packet.ts';
import { createMoonReyModel } from './moonrey.ts';
import { createMoonReyPolicyGovernanceModel } from './moonrey-policy-governance.ts';
import { createCapabilityActivationModel } from './capability-activation.ts';
import { createAutomatedCapabilityActivationModel } from './automated-capability-activation.ts';
import { createCrossEconomicModel } from './cross-economic.ts';
import { createGenesisExecutionAuthorizationModel } from './genesis-execution.ts';
import { createWalletAuthorizationModel } from './wallet-authorization.ts';
import { createGenesisAllocationModel } from './genesis-allocation.ts';
import { createGovernanceOpsModel } from './governance-ops.ts';
import { createMonetaryPolicyModel } from './monetary-policy.ts';
import { createProtocolTreasuryModel } from './protocol-treasury.ts';
import { createNativeAssetModel } from './native-asset.ts';
import { createSignerModel } from './signer.ts';
import { createValidatorEconomicsModel } from './validator-economics.ts';
import { createValidatorSetModel } from './validator-set.ts';
import { createCivicClaimStatusModel } from './civic-claim-status.ts';
import { createSkyReyEmissionModel } from './skyrey-emission.ts';
import { createScoreBlindnessI1Model } from './score-blindness-i1.ts';
import { createTestimonyQuorumModel } from './testimony-quorum.ts';

export function modelsForProfile(profile: FormalProfile) {
  const bounds = {
    validators: profile.consensusValidators,
    maxHeight: profile.consensusMaxHeight,
    maxRound: profile.consensusMaxRound,
    byzantineValidators: profile.byzantineValidators,
    maxQuantity: profile.maxQuantity,
    maxOrders: profile.maxOrders,
    maxPackets: profile.maxPackets,
    maxEpochs: profile.maxEpochs,
  };
  return [
    createConsensusModel(bounds),
    createSignerModel(bounds),
    createValidatorSetModel(bounds),
    createGovernanceModel(bounds),
    createNativeAssetModel(bounds),
    createFeeModel(bounds),
    createDvpModel(bounds),
    createMoonReyModel(bounds),
    createMoonReyPolicyGovernanceModel(bounds),
    createInteropPacketModel(bounds),
    createInteropAssetModel(bounds),
    createCryptoPolicyModel(bounds),
    createAdaptiveFeeMarketModel(bounds),
    createValidatorEconomicsModel(bounds),
    createMonetaryPolicyModel(bounds),
    createGenesisAllocationModel(bounds),
    createGovernanceOpsModel(bounds),
    createProtocolTreasuryModel(bounds),
    createCrossEconomicModel(bounds),
    createCapabilityActivationModel(bounds),
    createAutomatedCapabilityActivationModel(bounds),
    createGenesisExecutionAuthorizationModel(bounds),
    createWalletAuthorizationModel(bounds),
    createCivicClaimStatusModel(bounds),
    createSkyReyEmissionModel(bounds),
    createScoreBlindnessI1Model(bounds),
    createTestimonyQuorumModel(bounds),
  ] as FormalModel<unknown>[];
}

export { createConsensusModel, quorumBoundaryCases } from './consensus.ts';
export { createSignerModel } from './signer.ts';
export { createValidatorSetModel, setHash } from './validator-set.ts';
export { createGovernanceModel } from './governance.ts';
export { createNativeAssetModel } from './native-asset.ts';
export { createFeeModel } from './fees.ts';
export { createDvpModel } from './dvp.ts';
export { createMoonReyModel, contributionFingerprint } from './moonrey.ts';
export { createMoonReyPolicyGovernanceModel, policyContentHash } from './moonrey-policy-governance.ts';
export { createInteropPacketModel } from './interop-packet.ts';
export { createInteropAssetModel, MODEL_INTEROP_ASSET } from './interop-asset.ts';
export { createCryptoPolicyModel, MODEL_CRYPTO_STATES } from './crypto-policy.ts';
export { createAdaptiveFeeMarketModel } from './adaptive-fee-market.ts';
export { createValidatorEconomicsModel } from './validator-economics.ts';
export { createMonetaryPolicyModel } from './monetary-policy.ts';
export { createGenesisAllocationModel } from './genesis-allocation.ts';
export { createGovernanceOpsModel } from './governance-ops.ts';
export { createProtocolTreasuryModel } from './protocol-treasury.ts';
export { createCrossEconomicModel } from './cross-economic.ts';
export { createCapabilityActivationModel } from './capability-activation.ts';
export { automatedActivationDecision, createAutomatedCapabilityActivationModel } from './automated-capability-activation.ts';
export { createGenesisExecutionAuthorizationModel } from './genesis-execution.ts';
export { createWalletAuthorizationModel } from './wallet-authorization.ts';
export {
  createCivicClaimStatusModel,
  createBrokenCivicClaimStatusModel,
  FORMAL_CIVIC_CLAIM_TRANSITION_TABLE,
} from './civic-claim-status.ts';
export {
  createSkyReyEmissionModel,
  createBrokenSkyReyEmissionModel,
  emissionModelArithmeticCheck,
} from './skyrey-emission.ts';
export { createScoreBlindnessI1Model, createBrokenScoreBlindnessI1Model } from './score-blindness-i1.ts';
export { createTestimonyQuorumModel, createBrokenTestimonyQuorumModel } from './testimony-quorum.ts';
