import { createProductiveClaimLedger } from './deduplication.ts';
import { createReplayTracker } from './replay.ts';
import { assertEconomicPlaneOnly } from './separation-guards.ts';
import { runGpuClusterCommercialSimulation } from './simulator.ts';
import { validateMachineEconomicMessage } from './validation.ts';
import {
  FIXTURE_CAPABILITY_AD,
  FIXTURE_NOW,
  buildSignedEnvelope,
  fixtureGpuClusterProfile,
  fixtureOperatorMandate,
} from './fixtures.ts';
import { M2M_SIMULATION_POSTURE } from './constants.ts';

export type M2mScenarioResult = {
  readonly scenarioId: string;
  readonly passed: boolean;
  readonly detail: string;
};

export function runM2mSimulationScenarios(): readonly M2mScenarioResult[] {
  const profile = fixtureGpuClusterProfile();
  const mandate = fixtureOperatorMandate();
  const results: M2mScenarioResult[] = [];

  results.push({
    scenarioId: 'A_POSTURE_NO_FINANCIAL_AUTHORITY',
    passed:
      M2M_SIMULATION_POSTURE.mayIssueExecutionAuthority === false &&
      M2M_SIMULATION_POSTURE.mayMintNativeAsset === false,
    detail: 'simulation posture blocks financial authority',
  });

  const separation = assertEconomicPlaneOnly(FIXTURE_CAPABILITY_AD);
  results.push({
    scenarioId: 'B_ECONOMIC_PLANE_ONLY',
    passed: separation.ok,
    detail: separation.ok ? 'economic plane ok' : separation.reason,
  });

  const replay = createReplayTracker();
  const claims = createProductiveClaimLedger();
  const valid = validateMachineEconomicMessage(FIXTURE_CAPABILITY_AD, {
    nowUtc: FIXTURE_NOW,
    profile,
    mandate,
    replay,
    claimLedger: claims,
  });
  results.push({
    scenarioId: 'C_SIGNED_CAPABILITY_ADVERTISEMENT',
    passed: valid.ok,
    detail: valid.ok ? valid.claimKey : valid.reason,
  });

  const duplicate = validateMachineEconomicMessage(FIXTURE_CAPABILITY_AD, {
    nowUtc: FIXTURE_NOW,
    profile,
    mandate,
    replay: createReplayTracker(['nonce:cap-ad-01']),
    claimLedger: claims,
  });
  results.push({
    scenarioId: 'D_REPLAY_PROTECTION',
    passed: !duplicate.ok && duplicate.code === 'REPLAY_DETECTED',
    detail: duplicate.ok ? duplicate.claimKey : duplicate.reason,
  });

  const settlementWithoutApproval = buildSignedEnvelope({
    envelopeId: 'env:settlement-unauth',
    messageType: 'SETTLEMENT_RECEIPT_REFERENCE',
    profile,
    correlationId: 'corr:settlement',
    nonce: 'nonce:settlement-unauth',
    payload: Object.freeze({
      kind: 'SETTLEMENT_RECEIPT_REFERENCE',
      settlementCapsuleRef: 'esc:ref',
      prismReceiptRef: null,
      evidenceOnly: true,
    }),
  });
  const mandateDenied = validateMachineEconomicMessage(settlementWithoutApproval, {
    nowUtc: FIXTURE_NOW,
    profile,
    mandate,
    replay: createReplayTracker(),
    claimLedger: createProductiveClaimLedger(),
  });
  results.push({
    scenarioId: 'E_SETTLEMENT_REF_REQUIRES_OPERATOR_APPROVAL',
    passed: !mandateDenied.ok && mandateDenied.code === 'MANDATE_DENIED',
    detail: mandateDenied.ok ? mandateDenied.claimKey : mandateDenied.reason,
  });

  const gpuSim = runGpuClusterCommercialSimulation();
  results.push({
    scenarioId: 'F_GPU_CLUSTER_END_TO_END',
    passed: gpuSim.steps.includes('OK:SERVICE_COMPLETION_REPORT') && gpuSim.finalState.actualDeliveredService !== null,
    detail: gpuSim.steps.join('>'),
  });

  const controlPayload = buildSignedEnvelope({
    envelopeId: 'env:bad-control',
    messageType: 'SERVICE_EXCEPTION',
    profile,
    correlationId: 'corr:bad',
    nonce: 'nonce:bad-control',
    payload: Object.freeze({
      kind: 'SERVICE_EXCEPTION',
      serviceSessionRef: null,
      exceptionCode: 'SAFETY_INTERLOCK',
      description: 'attempted safetyInterlock override',
    }),
  });
  const controlRejected = assertEconomicPlaneOnly(controlPayload);
  results.push({
    scenarioId: 'G_NO_PHYSICAL_CONTROL_SIGNALS',
    passed: !controlRejected.ok,
    detail: controlRejected.ok ? 'unexpected allow' : controlRejected.reason,
  });

  return Object.freeze(results);
}