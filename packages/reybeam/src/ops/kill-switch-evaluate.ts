import type { ReyBeamGatewayAction } from '../gateway/actions.ts';
import type {
  ReyBeamGatewayCapability,
  ReyBeamKillSwitchHalt,
  ReyBeamKillSwitchRecord,
  ReyBeamKillSwitchScope,
} from './kill-switch-types.ts';
import { scopeForGatewayCapability } from './kill-switch-types.ts';

const ACTION_CAPABILITY_MAP: Readonly<Record<ReyBeamGatewayAction, ReyBeamGatewayCapability>> = Object.freeze({
  MESSAGING_SEND: 'messaging',
  MESSAGING_READ: 'messaging',
  TRANSFER_PROPOSE: 'payments',
  TRANSFER_SETTLE_REQUEST: 'payments',
  MAILBOX_SYNC: 'messaging',
  TRANSPORT_RELAY: 'external_relay',
});

export function mapReyBeamGatewayActionToCapability(action: ReyBeamGatewayAction): ReyBeamGatewayCapability {
  return ACTION_CAPABILITY_MAP[action];
}

export type ReyBeamGatewayAdmissionContext = Readonly<{
  readonly capability: ReyBeamGatewayCapability;
  readonly customerId?: string;
  readonly jurisdictionId?: string;
}>;

function recordHaltsCapability(
  record: ReyBeamKillSwitchRecord,
  context: ReyBeamGatewayAdmissionContext,
): boolean {
  if (!record.engaged) {
    return false;
  }
  const capabilityScope = scopeForGatewayCapability(context.capability);
  if (record.scope === capabilityScope && record.targetRef === '*') {
    return true;
  }
  if (record.scope === 'CUSTOMER' && context.customerId !== undefined && record.targetRef === context.customerId) {
    return true;
  }
  if (
    record.scope === 'JURISDICTION' &&
    context.jurisdictionId !== undefined &&
    record.targetRef === context.jurisdictionId
  ) {
    return true;
  }
  return false;
}

function haltFromRecord(
  record: ReyBeamKillSwitchRecord,
  capability: ReyBeamGatewayCapability,
): ReyBeamKillSwitchHalt {
  return Object.freeze({
    scope: record.scope,
    targetRef: record.targetRef,
    killSwitchId: record.killSwitchId,
    capability,
    code: 'REYBEAM_CAPABILITY_KILL_SWITCH_HALT',
  });
}

const SCOPE_PRECEDENCE: readonly ReyBeamKillSwitchScope[] = Object.freeze([
  'CUSTOMER',
  'JURISDICTION',
  'PAYMENTS',
  'EXTERNAL_RELAY',
  'MESSAGING',
]);

/**
 * Returns the first engaged kill switch that halts the requested gateway capability.
 * Capability-scoped switches halt only their capability; customer and jurisdiction
 * switches halt all gateway capabilities for the matching subject.
 */
export function evaluateReyBeamKillSwitchHalt(
  context: ReyBeamGatewayAdmissionContext,
  records: readonly ReyBeamKillSwitchRecord[],
): ReyBeamKillSwitchHalt | null {
  const engaged = records.filter((row) => row.engaged);
  for (const scope of SCOPE_PRECEDENCE) {
    for (const record of engaged) {
      if (record.scope !== scope) {
        continue;
      }
      if (!recordHaltsCapability(record, context)) {
        continue;
      }
      return haltFromRecord(record, context.capability);
    }
  }
  return null;
}

export function listEngagedKillSwitchRecords(
  records: readonly ReyBeamKillSwitchRecord[],
): readonly ReyBeamKillSwitchRecord[] {
  return Object.freeze(records.filter((row) => row.engaged));
}