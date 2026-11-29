import type { EconomicMessageType } from '../economic-message-protocol/message-type-registry.ts';
import { NEGOTIATION_MESSAGE_KINDS, type NegotiationMessageKind } from './constants.ts';
import type { NegotiationEmpBinding, NegotiationMessagePayload } from './types.ts';

const EMP_BINDINGS: Record<NegotiationMessageKind, EconomicMessageType> = {
  CAPABILITY_QUERY: 'AGENT_CAPABILITY_REQUEST',
  CAPABILITY_RESPONSE: 'AGENT_CAPABILITY_RESPONSE',
  REQUEST_FOR_QUOTE: 'SERVICE_REQUEST',
  QUOTE_RESPONSE: 'SERVICE_QUOTE',
  NEGOTIATION_OFFER: 'CONTRACT_OFFER',
  NEGOTIATION_COUNTEROFFER: 'CONTRACT_COUNTEROFFER',
  OFFER_ACCEPTANCE_PROPOSAL: 'CONTRACT_ACCEPTANCE',
  OFFER_REJECTION: 'CONTRACT_REJECTION',
  NEGOTIATION_TERMINATION: 'CONTRACT_CANCELLATION',
  AUTHORIZATION_REQUEST: 'ECONOMIC_INTENT_REFERENCE',
};

export function isNegotiationMessageKind(value: string): value is NegotiationMessageKind {
  return (NEGOTIATION_MESSAGE_KINDS as readonly string[]).includes(value);
}

export function negotiationKindToEmpType(kind: NegotiationMessageKind): EconomicMessageType {
  return EMP_BINDINGS[kind];
}

export function listNegotiationEmpBindings(): readonly NegotiationEmpBinding[] {
  return Object.freeze(
    NEGOTIATION_MESSAGE_KINDS.map((negotiationKind) =>
      Object.freeze({
        negotiationKind,
        economicMessageType: EMP_BINDINGS[negotiationKind],
      }),
    ),
  );
}

export function buildNegotiationMessagePayload(input: {
  readonly negotiationKind: NegotiationMessageKind;
  readonly sessionId: string;
  readonly round: number;
  readonly commitmentPhase: NegotiationMessagePayload['commitmentPhase'];
  readonly bodyUtf8: string | null;
  readonly structuredFields: Record<string, unknown>;
}): NegotiationMessagePayload {
  return Object.freeze({
    payloadSchema: 'sunrey.sff3.emp.agent-negotiation.v1',
    negotiationKind: input.negotiationKind,
    sessionId: input.sessionId,
    round: input.round,
    commitmentPhase: input.commitmentPhase,
    bodyUtf8: input.bodyUtf8,
    structuredFields: Object.freeze({ ...input.structuredFields }),
  });
}