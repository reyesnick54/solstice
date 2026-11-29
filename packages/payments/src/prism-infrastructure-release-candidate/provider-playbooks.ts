import type { ProviderIncidentKind } from './taxonomy.ts';

export type ProviderPlaybookStep = {
  readonly order: number;
  readonly action: string;
  readonly requiresQuery: boolean;
  readonly requiresApproval: boolean;
};

export type ProviderIncidentPlaybook = {
  readonly incidentKind: ProviderIncidentKind;
  readonly title: string;
  readonly reservationPolicy: 'HOLD_UNTIL_RESOLVED' | 'PARTIAL_RELEASE_ALLOWED' | 'ESCALATE_IMMEDIATELY';
  readonly steps: readonly ProviderPlaybookStep[];
  readonly atlasBridge: 'SETTLEMENT_EXCEPTION' | 'PAYMENT_RECOVERY' | 'BOTH';
};

export const PROVIDER_INCIDENT_PLAYBOOKS: readonly ProviderIncidentPlaybook[] = Object.freeze([
  playbook('PROVIDER_UNAVAILABLE', 'Provider unavailability', 'HOLD_UNTIL_RESOLVED', 'SETTLEMENT_EXCEPTION', [
    step(1, 'Mark corridor degraded; suspend new submissions', false, true),
    step(2, 'Query in-flight operations before retry', true, false),
    step(3, 'Open ATLAS settlement exception for ambiguous legs', false, false),
  ]),
  playbook('LOST_ACKNOWLEDGEMENT', 'Lost acknowledgement', 'HOLD_UNTIL_RESOLVED', 'BOTH', [
    step(1, 'Require provider status query', true, false),
    step(2, 'Block blind retry', true, false),
    step(3, 'Seal evidence of last known state', false, false),
  ]),
  playbook('UNKNOWN_EXECUTION_OUTCOME', 'Unknown execution outcome', 'HOLD_UNTIL_RESOLVED', 'BOTH', [
    step(1, 'Classify UNKNOWN_PROVIDER_RESULT', false, false),
    step(2, 'Query provider idempotency key', true, false),
    step(3, 'Authorize compensation only after query', true, true),
  ]),
  playbook('DELAYED_SETTLEMENT', 'Delayed settlement', 'PARTIAL_RELEASE_ALLOWED', 'SETTLEMENT_EXCEPTION', [
    step(1, 'Extend monitoring window per rail finality profile', false, false),
    step(2, 'Notify ops console', false, false),
  ]),
  playbook('DUPLICATE_NOTIFICATION', 'Duplicate notification', 'HOLD_UNTIL_RESOLVED', 'PAYMENT_RECOVERY', [
    step(1, 'Digest callback payload', false, false),
    step(2, 'Reject duplicate without duplicate payment', false, false),
  ]),
  playbook('CONFLICTING_EVIDENCE', 'Conflicting evidence', 'ESCALATE_IMMEDIATELY', 'SETTLEMENT_EXCEPTION', [
    step(1, 'Freeze reservation release', false, true),
    step(2, 'Escalate to manual review', false, true),
  ]),
  playbook('INCORRECT_PAYOUT_AMOUNT', 'Incorrect payout amount', 'HOLD_UNTIL_RESOLVED', 'SETTLEMENT_EXCEPTION', [
    step(1, 'Record variance exposure', false, false),
    step(2, 'Plan compensating transaction with authority', true, true),
  ]),
  playbook('RETURNED_PAYMENT', 'Returned payment', 'HOLD_UNTIL_RESOLVED', 'BOTH', [
    step(1, 'Classify provider payment return', false, false),
    step(2, 'Open source-aware refund instruction', false, true),
  ]),
  playbook('PROVIDER_INSOLVENCY', 'Provider insolvency', 'ESCALATE_IMMEDIATELY', 'SETTLEMENT_EXCEPTION', [
    step(1, 'Suspend provider scope', false, true),
    step(2, 'Aggregate customer exposure', false, true),
    step(3, 'Coordinate treasury stress engine scenario', false, true),
  ]),
  playbook('EXTERNAL_STABLECOIN_DISRUPTION', 'External stablecoin disruption', 'ESCALATE_IMMEDIATELY', 'SETTLEMENT_EXCEPTION', [
    step(1, 'Restrict funding method per admission firewall', false, true),
    step(2, 'Isolate incident domain', false, true),
  ]),
]);

function step(order: number, action: string, requiresQuery: boolean, requiresApproval: boolean): ProviderPlaybookStep {
  return Object.freeze({ order, action, requiresQuery, requiresApproval });
}

function playbook(
  incidentKind: ProviderIncidentKind,
  title: string,
  reservationPolicy: ProviderIncidentPlaybook['reservationPolicy'],
  atlasBridge: ProviderIncidentPlaybook['atlasBridge'],
  steps: ProviderPlaybookStep[],
): ProviderIncidentPlaybook {
  return Object.freeze({
    incidentKind,
    title,
    reservationPolicy,
    atlasBridge,
    steps: Object.freeze(steps),
  });
}

export function playbookForIncident(kind: ProviderIncidentKind): ProviderIncidentPlaybook {
  const found = PROVIDER_INCIDENT_PLAYBOOKS.find((p) => p.incidentKind === kind);
  if (!found) {
    throw new Error(`missing playbook: ${kind}`);
  }
  return found;
}