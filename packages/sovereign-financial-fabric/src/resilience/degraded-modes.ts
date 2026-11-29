export type DegradedModeId =
  | 'FINANCIAL_READ_ONLY'
  | 'INSTITUTION_SERVICE_SUSPENSION'
  | 'PROVIDER_ROUTE_SUSPENSION'
  | 'NATIVE_MARKET_RESTRICTION'
  | 'AGENT_RECOMMENDATION_ONLY'
  | 'REDUCED_RELAY_REDUNDANCY'
  | 'OFFLINE_COMMUNICATION_QUEUE'
  | 'EVIDENCE_VERIFICATION_UNAVAILABLE'
  | 'RECONCILIATION_PENDING';

export type DegradedModeDefinition = {
  readonly modeId: DegradedModeId;
  readonly scope: string;
  readonly unrelatedFunctionsRemainEnabled: boolean;
  readonly financialMutationsAllowed: boolean;
  readonly description: string;
};

export const SFF3_DEGRADED_MODES: readonly DegradedModeDefinition[] = Object.freeze([
  Object.freeze({
    modeId: 'FINANCIAL_READ_ONLY',
    scope: 'platform-wide',
    unrelatedFunctionsRemainEnabled: true,
    financialMutationsAllowed: false,
    description: 'Kernel refuses consequential intents; reads and evidence export continue.',
  }),
  Object.freeze({
    modeId: 'INSTITUTION_SERVICE_SUSPENSION',
    scope: 'institution',
    unrelatedFunctionsRemainEnabled: true,
    financialMutationsAllowed: false,
    description: 'Per legal-entity pause without global kill switch.',
  }),
  Object.freeze({
    modeId: 'PROVIDER_ROUTE_SUSPENSION',
    scope: 'provider',
    unrelatedFunctionsRemainEnabled: true,
    financialMutationsAllowed: false,
    description: 'Affected PRISM route only; alternate permitted routes remain.',
  }),
  Object.freeze({
    modeId: 'NATIVE_MARKET_RESTRICTION',
    scope: 'exchange',
    unrelatedFunctionsRemainEnabled: true,
    financialMutationsAllowed: false,
    description: 'New native trades blocked; custody and ledger reads continue.',
  }),
  Object.freeze({
    modeId: 'AGENT_RECOMMENDATION_ONLY',
    scope: 'helios',
    unrelatedFunctionsRemainEnabled: true,
    financialMutationsAllowed: false,
    description: 'Agent proposals only; ProposalGate and Kernel unchanged.',
  }),
  Object.freeze({
    modeId: 'REDUCED_RELAY_REDUNDANCY',
    scope: 'nexus',
    unrelatedFunctionsRemainEnabled: true,
    financialMutationsAllowed: true,
    description: 'Fewer relays; E2E encryption and financial isolation preserved.',
  }),
  Object.freeze({
    modeId: 'OFFLINE_COMMUNICATION_QUEUE',
    scope: 'nexus',
    unrelatedFunctionsRemainEnabled: true,
    financialMutationsAllowed: true,
    description: 'Queue encrypted envelopes until relay returns.',
  }),
  Object.freeze({
    modeId: 'EVIDENCE_VERIFICATION_UNAVAILABLE',
    scope: 'verification',
    unrelatedFunctionsRemainEnabled: true,
    financialMutationsAllowed: false,
    description: 'New VERIFIED classifications deferred; prior seals remain.',
  }),
  Object.freeze({
    modeId: 'RECONCILIATION_PENDING',
    scope: 'atlas',
    unrelatedFunctionsRemainEnabled: true,
    financialMutationsAllowed: false,
    description: 'Reservations held; exposure explicit until reconciliation completes.',
  }),
]);

export function degradedModeFor(modeId: DegradedModeId): DegradedModeDefinition {
  const found = SFF3_DEGRADED_MODES.find((m) => m.modeId === modeId);
  if (!found) {
    throw new Error(`unknown degraded mode: ${modeId}`);
  }
  return found;
}