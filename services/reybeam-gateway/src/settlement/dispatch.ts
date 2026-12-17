import type { ImmutableApplicationObject } from '@solstice/reybeam';
import type {
  ReyBeamOfflineSettlementContext,
  ReyBeamOfflineTransferSettlementFacts,
  ReyBeamOfflineTransferSettlementPorts,
  ReyBeamOfflineTransferSettlementRefusal,
  ReyBeamOfflineTransferSettlementResult,
  ReyBeamOpsEvidencePort,
} from '@solstice/reybeam';
import {
  REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
  materializeOfflineTransferSettlementIntent,
  refuseReyBeamGatewayIfHalted,
  settleOfflineTransferThroughKernel,
} from '@solstice/reybeam';

import type { ReyBeamKillSwitchControlPlane } from '../infrastructure/kill-switch-control.ts';

export type ReyBeamSettlementDispatchInput = Readonly<{
  readonly control: ReyBeamKillSwitchControlPlane;
  readonly evidence: ReyBeamOpsEvidencePort;
  readonly object: ImmutableApplicationObject;
  readonly context: ReyBeamOfflineSettlementContext;
  readonly facts: ReyBeamOfflineTransferSettlementFacts;
  readonly ports: ReyBeamOfflineTransferSettlementPorts;
  readonly stampKey: string;
  readonly customerId?: string;
  readonly jurisdictionId?: string;
}>;

/**
 * Gateway settlement dispatch: kill-switch gate at the boundary, then canonical Wave 2 path.
 */
export function dispatchOfflineTransferSettlement(
  input: ReyBeamSettlementDispatchInput,
): ReyBeamOfflineTransferSettlementResult {
  const intent = materializeOfflineTransferSettlementIntent(input.object, input.context);
  const haltContext = Object.freeze({ capability: 'payments' as const });
  const withCustomer =
    input.customerId !== undefined
      ? Object.freeze({ ...haltContext, customerId: input.customerId })
      : haltContext;
  const halted = refuseReyBeamGatewayIfHalted({
    context:
      input.jurisdictionId !== undefined
        ? Object.freeze({ ...withCustomer, jurisdictionId: input.jurisdictionId })
        : withCustomer,
    records: input.control.readState(),
    evidence: input.evidence,
    observedAt: input.context.requestedAt,
    intentId: intent.id,
    actionType: REYBEAM_OFFLINE_TRANSFER_SETTLEMENT_ACTION_TYPE,
  });
  if (halted !== null) {
    const refused: ReyBeamOfflineTransferSettlementRefusal = Object.freeze({
      kind: 'refused',
      decision: halted.kernelRefusal,
    });
    return refused;
  }
  return settleOfflineTransferThroughKernel({
    object: input.object,
    context: input.context,
    facts: input.facts,
    ports: input.ports,
    stampKey: input.stampKey,
  });
}