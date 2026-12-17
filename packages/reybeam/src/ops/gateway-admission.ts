import type { UtcInstant } from '@solstice/domain';

import type { ReyBeamKernelSettlementDecision } from '../settlement/offline-transfer.ts';
import {
  evaluateReyBeamKillSwitchHalt,
  type ReyBeamGatewayAdmissionContext,
} from './kill-switch-evaluate.ts';
import { REYBEAM_OPS_EVENT_KINDS } from './ops-taxonomy.ts';
import type { ReyBeamOpsEvidencePort } from './evidence-port.ts';
import type { ReyBeamKillSwitchHalt, ReyBeamKillSwitchRecord } from './kill-switch-types.ts';

export type ReyBeamGatewayHaltRefusal = Readonly<{
  readonly kind: 'halted';
  readonly halt: ReyBeamKillSwitchHalt;
  readonly evidenceRecordId: string;
  readonly kernelRefusal: ReyBeamKernelSettlementDecision;
}>;

/**
 * Gateway boundary check: refuses cleanly (settles nothing) when a kill switch is engaged.
 */
export function refuseReyBeamGatewayIfHalted(input: Readonly<{
  readonly context: ReyBeamGatewayAdmissionContext;
  readonly records: readonly ReyBeamKillSwitchRecord[];
  readonly evidence: ReyBeamOpsEvidencePort;
  readonly observedAt: UtcInstant;
  readonly intentId: string;
  readonly actionType: string;
}>): ReyBeamGatewayHaltRefusal | null {
  const halt = evaluateReyBeamKillSwitchHalt(input.context, input.records);
  if (halt === null) {
    return null;
  }
  const sealed = input.evidence.seal({
    kind: REYBEAM_OPS_EVENT_KINDS.CAPABILITY_HALTED,
    observed_at: input.observedAt,
    payload: Object.freeze({
      capability: halt.capability,
      scope: halt.scope,
      target_ref: halt.targetRef,
      kill_switch_id: halt.killSwitchId,
      intent_id: input.intentId,
      action_type: input.actionType,
      code: halt.code,
    }),
  });
  const kernelRefusal: ReyBeamKernelSettlementDecision = Object.freeze({
    status: 'BLOCK',
    intentId: input.intentId,
    actionType: input.actionType,
    evidenceRecordId: sealed.evidenceId,
    executionAuthority: null,
  });
  return Object.freeze({
    kind: 'halted',
    halt,
    evidenceRecordId: sealed.evidenceId,
    kernelRefusal,
  });
}