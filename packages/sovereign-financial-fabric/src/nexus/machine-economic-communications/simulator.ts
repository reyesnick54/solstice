import { applyEconomicMessageToState, initialMachineEconomicState } from './economic-state.ts';
import { buildOperatorDashboard } from './dashboard.ts';
import { createProductiveClaimLedger } from './deduplication.ts';
import { buildEafObservationInput, buildPegEvidenceRef } from './integration.ts';
import { createReplayTracker } from './replay.ts';
import { normalizeMachineTelemetry } from './telemetry.ts';
import { validateMachineEconomicMessage } from './validation.ts';
import {
  FIXTURE_CAPABILITY_AD,
  FIXTURE_MACHINE_ID,
  FIXTURE_NOW,
  buildSignedEnvelope,
  fixtureGpuClusterProfile,
  fixtureOperatorMandate,
} from './fixtures.ts';
import type { MachineEconomicStateSlice } from './types.ts';

export type GpuClusterSimulationResult = {
  readonly machineId: string;
  readonly steps: readonly string[];
  readonly finalState: MachineEconomicStateSlice;
  readonly duplicateBlocked: boolean;
  readonly dashboardSummary: string;
};

/**
 * Simulated GPU cluster commercial flow:
 * advertise → quote → reserve → start → meter → complete → settlement reference (evidence only).
 */
export function runGpuClusterCommercialSimulation(): GpuClusterSimulationResult {
  const profile = fixtureGpuClusterProfile();
  const mandate = fixtureOperatorMandate();
  const replay = createReplayTracker();
  const claimLedger = createProductiveClaimLedger();
  const steps: string[] = [];
  let duplicateBlocked = false;
  let state = initialMachineEconomicState('ONLINE');

  const messages = [
    FIXTURE_CAPABILITY_AD,
    buildSignedEnvelope({
      envelopeId: 'env:capacity-01',
      messageType: 'PRODUCTIVE_CAPACITY_UPDATE',
      profile,
      correlationId: 'corr:capacity-01',
      nonce: 'nonce:capacity-01',
      payload: Object.freeze({
        kind: 'PRODUCTIVE_CAPACITY_UPDATE',
        unit: 'GPU_HOUR',
        availableAmountMinor: '7200',
        reservedAmountMinor: '0',
      }),
    }),
    buildSignedEnvelope({
      envelopeId: 'env:quote-01',
      messageType: 'SERVICE_QUOTE',
      profile,
      correlationId: 'enterprise-agent:acme-research',
      nonce: 'nonce:quote-01',
      payload: Object.freeze({
        kind: 'SERVICE_QUOTE',
        quoteId: 'quote:gpu-001',
        unit: 'GPU_HOUR',
        quotedAmountMinor: '120',
        priceMinor: '4500000',
        currencyCode: 'USD',
        validUntil: '2026-11-29T12:00:00.000Z',
      }),
    }),
    buildSignedEnvelope({
      envelopeId: 'env:reserve-req-01',
      messageType: 'CAPACITY_RESERVATION_REQUEST',
      profile,
      correlationId: 'corr:reserve-01',
      nonce: 'nonce:reserve-req-01',
      payload: Object.freeze({
        kind: 'CAPACITY_RESERVATION_REQUEST',
        reservationWorkflowRef: 'workflow:capacity-reservation:sim-01',
        unit: 'GPU_HOUR',
        amountMinor: '120',
        windowNotBefore: FIXTURE_NOW,
        windowNotAfter: '2026-11-29T12:00:00.000Z',
      }),
    }),
    buildSignedEnvelope({
      envelopeId: 'env:reserve-confirm-01',
      messageType: 'CAPACITY_RESERVATION_CONFIRMATION',
      profile,
      correlationId: 'corr:reserve-01',
      nonce: 'nonce:reserve-confirm-01',
      payload: Object.freeze({
        kind: 'CAPACITY_RESERVATION_CONFIRMATION',
        reservationWorkflowRef: 'workflow:capacity-reservation:sim-01',
        reservationId: 'reservation:sim-01',
        confirmedAmountMinor: '120',
      }),
    }),
    buildSignedEnvelope({
      envelopeId: 'env:start-01',
      messageType: 'SERVICE_START_CONFIRMATION',
      profile,
      correlationId: 'corr:service-01',
      nonce: 'nonce:start-01',
      payload: Object.freeze({
        kind: 'SERVICE_START_CONFIRMATION',
        serviceSessionRef: 'session:gpu-sim-01',
        startedAt: FIXTURE_NOW,
      }),
    }),
    buildSignedEnvelope({
      envelopeId: 'env:meter-01',
      messageType: 'METERED_USAGE_REPORT',
      profile,
      correlationId: 'corr:service-01',
      nonce: 'nonce:meter-01',
      payload: Object.freeze({
        kind: 'METERED_USAGE_REPORT',
        serviceSessionRef: 'session:gpu-sim-01',
        unit: 'GPU_HOUR',
        usageAmountMinor: '60',
        intervalNotBefore: FIXTURE_NOW,
        intervalNotAfter: '2026-11-29T11:00:00.000Z',
      }),
    }),
    buildSignedEnvelope({
      envelopeId: 'env:complete-01',
      messageType: 'SERVICE_COMPLETION_REPORT',
      profile,
      correlationId: 'corr:service-01',
      nonce: 'nonce:complete-01',
      payload: Object.freeze({
        kind: 'SERVICE_COMPLETION_REPORT',
        serviceSessionRef: 'session:gpu-sim-01',
        deliveredUnit: 'GPU_HOUR',
        deliveredAmountMinor: '118',
        completionWorkflowRef: 'workflow:delivery-verify:sim-01',
      }),
    }),
    buildSignedEnvelope({
      envelopeId: 'env:settlement-ref-01',
      messageType: 'SETTLEMENT_RECEIPT_REFERENCE',
      profile,
      correlationId: 'corr:service-01',
      nonce: 'nonce:settlement-ref-01',
      payload: Object.freeze({
        kind: 'SETTLEMENT_RECEIPT_REFERENCE',
        settlementCapsuleRef: 'esc:capsule:sim-reference-only',
        prismReceiptRef: null,
        evidenceOnly: true,
      }),
    }),
  ];

  const telemetry = normalizeMachineTelemetry(
    {
      measurementType: 'GPU_UTILIZATION',
      measurementUnit: 'GPU_HOUR',
      measurementIntervalSeconds: 300,
      sourceDeviceRef: FIXTURE_MACHINE_ID,
      observedAt: FIXTURE_NOW,
      authenticatedSourceRef: 'cred:gpu-cluster-sim-01',
      valueMinor: '118',
    },
    'obs:gpu-sim-01',
  );

  for (const envelope of messages) {
    const result = validateMachineEconomicMessage(envelope, {
      nowUtc: FIXTURE_NOW,
      profile,
      mandate,
      replay,
      claimLedger,
    });
    if (!result.ok) {
      steps.push(`FAILED:${envelope.messageType}:${result.reason}`);
      continue;
    }
    state = applyEconomicMessageToState(state, envelope);
    steps.push(`OK:${envelope.messageType}`);
    buildPegEvidenceRef({
      machineId: profile.machineIdentity.machineId,
      productiveAssetRef: profile.productiveAssetRef,
      envelope,
    });
    buildEafObservationInput(telemetry, `eaf:obs:${envelope.envelopeId}`);
  }

  const replayAttempt = validateMachineEconomicMessage(messages[1]!, {
    nowUtc: FIXTURE_NOW,
    profile,
    mandate,
    replay,
    claimLedger,
  });
  if (!replayAttempt.ok && replayAttempt.code === 'REPLAY_DETECTED') {
    duplicateBlocked = true;
    steps.push('OK:REPLAY_BLOCKED');
  }

  const dashboard = buildOperatorDashboard({
    profile,
    state,
    telemetry: Object.freeze([telemetry]),
    duplicateClaimsBlocked: duplicateBlocked ? 1 : 0,
  });

  return Object.freeze({
    machineId: FIXTURE_MACHINE_ID,
    steps: Object.freeze(steps),
    finalState: state,
    duplicateBlocked,
    dashboardSummary: `${dashboard.machineId}:${dashboard.reportedCapacity}:${dashboard.reservedCapacity}`,
  });
}

export const SIMULATED_MACHINE_ASSETS = Object.freeze([
  'GPU_CLUSTER',
  'INDUSTRIAL_ROBOT',
  'SOLAR_GENERATION',
  'BATTERY_STORAGE',
  'DATA_CENTER',
] as const);