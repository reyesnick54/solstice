import { objectCommitmentId } from '@solstice/sff-shared-foundations';

import { NEGOTIATION_SCHEMA_VERSION } from './constants.ts';
import type { NegotiationLifecycleState, StructuredNegotiationSession } from './types.ts';

export function createNegotiationSession(input: {
  readonly sessionId: string;
  readonly requestingAgentRef: string;
  readonly respondingAgentRefs: readonly string[];
  readonly controllingPrincipalRefs: readonly string[];
  readonly commercialObjective: string;
  readonly requestedService: StructuredNegotiationSession['requestedService'];
  readonly requiredPerformanceCriteria: readonly string[];
  readonly permittedBudgetMinor: bigint;
  readonly permittedCurrencies: readonly string[];
  readonly authorizedCounterpartyRefs: readonly string[];
  readonly negotiationConstraints: readonly string[];
  readonly negotiationDeadline: string;
  readonly maxNegotiationRounds: number;
  readonly requiredApprovalRefs: readonly string[];
  readonly createdAt: string;
}): StructuredNegotiationSession {
  return Object.freeze({
    schemaVersion: NEGOTIATION_SCHEMA_VERSION,
    sessionId: input.sessionId,
    requestingAgentRef: input.requestingAgentRef,
    respondingAgentRefs: Object.freeze([...input.respondingAgentRefs]),
    controllingPrincipalRefs: Object.freeze([...input.controllingPrincipalRefs]),
    commercialObjective: input.commercialObjective,
    requestedService: input.requestedService,
    requiredPerformanceCriteria: Object.freeze([...input.requiredPerformanceCriteria]),
    permittedBudgetMinor: input.permittedBudgetMinor,
    permittedCurrencies: Object.freeze([...input.permittedCurrencies]),
    authorizedCounterpartyRefs: Object.freeze([...input.authorizedCounterpartyRefs]),
    negotiationConstraints: Object.freeze([...input.negotiationConstraints]),
    negotiationDeadline: input.negotiationDeadline,
    maxNegotiationRounds: input.maxNegotiationRounds,
    requiredApprovalRefs: Object.freeze([...input.requiredApprovalRefs]),
    lifecycleState: 'DISCOVERY',
    commitmentPhase: 'SERVICE_DISCOVERY',
    roundCount: 0,
    createdAt: input.createdAt,
  });
}

export function advanceNegotiationLifecycle(
  session: StructuredNegotiationSession,
  next: NegotiationLifecycleState,
): StructuredNegotiationSession {
  return Object.freeze({ ...session, lifecycleState: next });
}

export function incrementNegotiationRound(session: StructuredNegotiationSession): StructuredNegotiationSession {
  return Object.freeze({ ...session, roundCount: session.roundCount + 1 });
}

export function sessionExceedsRoundLimit(session: StructuredNegotiationSession): boolean {
  return session.roundCount >= session.maxNegotiationRounds;
}

export function sessionCommitmentId(session: StructuredNegotiationSession): string {
  return objectCommitmentId('SFF_NEXUS_ECONOMIC_MESSAGE_V1', {
    sessionId: session.sessionId,
    requestingAgentRef: session.requestingAgentRef,
    permittedBudgetMinor: session.permittedBudgetMinor.toString(),
    negotiationDeadline: session.negotiationDeadline,
    lifecycleState: session.lifecycleState,
  });
}

/** Confidential reservation price must never appear in outbound negotiation payloads. */
export function assertReservationPriceNotInPayload(
  payload: Record<string, unknown>,
  reservationMinor: bigint,
): boolean {
  const serialized = JSON.stringify(payload);
  if (serialized.includes(reservationMinor.toString())) {
    return false;
  }
  if (serialized.toLowerCase().includes('maxwillingness')) {
    return false;
  }
  return true;
}