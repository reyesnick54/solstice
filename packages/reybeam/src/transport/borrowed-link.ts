import type { ImmutableApplicationObject } from '../application/application-object.ts';
import type { ReyBeamLocalNodeId } from '../durable/relational/records.ts';
import {
  settleOfflineTransferThroughKernel,
  type ReyBeamOfflineSettlementContext,
  type ReyBeamOfflineTransferSettlementFacts,
  type ReyBeamOfflineTransferSettlementPorts,
  type ReyBeamOfflineTransferSettlementRefusal,
  type ReyBeamOfflineTransferSettlementResult,
} from '../settlement/offline-transfer.ts';
import {
  consumeRelayHop,
  isRelayHopBudgetExhausted,
  type ReyBeamRelayDelegation,
} from '../settlement/relay-delegation.ts';
import type { ReyBeamSettlementStamp } from '../settlement/settlement-stamp.ts';
import type { TransportAttempt } from './transport-attempt.ts';
import { applyTransitObservation } from './transport-attempt.ts';

export type ReyBeamConnectivityState = 'ONLINE' | 'OFFLINE';

export type ReyBeamParticipatingRelayNode = Readonly<{
  readonly localNodeId: ReyBeamLocalNodeId;
  /** Device is running ReyBeam (not a passive carrier-only forwarder). */
  readonly runsReyBeam: boolean;
  /** Node is authorized to relay for the current delegation domain. */
  readonly authorizedRelay: boolean;
}>;

export type ReyBeamBorrowedLinkForwardFrame = Readonly<{
  readonly frame_id: string;
}>;

export type ReyBeamBorrowedLinkRelayInput = Readonly<{
  readonly connectivity: ReyBeamConnectivityState;
  readonly node: ReyBeamParticipatingRelayNode;
  readonly delegation: ReyBeamRelayDelegation;
  readonly attempt: TransportAttempt;
  readonly object: ImmutableApplicationObject;
  readonly frame: ReyBeamBorrowedLinkForwardFrame;
  readonly settlementContext: ReyBeamOfflineSettlementContext;
  readonly settlementFacts: ReyBeamOfflineTransferSettlementFacts;
  readonly settlementPorts: ReyBeamOfflineTransferSettlementPorts;
  readonly settlementStampKey: string;
}>;

export type ReyBeamBorrowedLinkRelayForwarded = Readonly<{
  readonly kind: 'forwarded';
  readonly attempt: TransportAttempt;
  readonly delegation: ReyBeamRelayDelegation;
  readonly frame: ReyBeamBorrowedLinkForwardFrame;
  readonly settlementAttempted: false;
}>;

export type ReyBeamBorrowedLinkRelaySettled = Readonly<{
  readonly kind: 'settled';
  readonly attempt: TransportAttempt;
  readonly delegation: ReyBeamRelayDelegation;
  readonly frame: ReyBeamBorrowedLinkForwardFrame;
  readonly settlement: ReyBeamOfflineTransferSettlementResult;
  readonly stamp: ReyBeamSettlementStamp;
}>;

export type ReyBeamBorrowedLinkRelaySettlementRefused = Readonly<{
  readonly kind: 'settlement_refused';
  readonly attempt: TransportAttempt;
  readonly delegation: ReyBeamRelayDelegation;
  readonly frame: ReyBeamBorrowedLinkForwardFrame;
  readonly settlement: ReyBeamOfflineTransferSettlementRefusal;
}>;

export type ReyBeamBorrowedLinkRelayRejected = Readonly<{
  readonly kind: 'rejected';
  readonly code:
    | 'NON_REYBEAM_NODE'
    | 'UNAUTHORIZED_RELAY'
    | 'HOP_BUDGET_EXHAUSTED'
    | 'ENVELOPE_BINDING_MISMATCH';
  readonly message: string;
}>;

export type ReyBeamBorrowedLinkRelayOutcome =
  | ReyBeamBorrowedLinkRelayForwarded
  | ReyBeamBorrowedLinkRelaySettled
  | ReyBeamBorrowedLinkRelaySettlementRefused
  | ReyBeamBorrowedLinkRelayRejected;

function assertEnvelopeBinding(
  attempt: TransportAttempt,
  object: ImmutableApplicationObject,
): ReyBeamBorrowedLinkRelayRejected | null {
  const binding = attempt.immutable_binding;
  if (binding.object_id !== object.object_id) {
    return Object.freeze({
      kind: 'rejected',
      code: 'ENVELOPE_BINDING_MISMATCH',
      message: 'transport attempt object_id does not match immutable application object',
    });
  }
  if (binding.envelope_digest !== object.envelope_digest) {
    return Object.freeze({
      kind: 'rejected',
      code: 'ENVELOPE_BINDING_MISMATCH',
      message: 'transport attempt envelope_digest does not match immutable application object',
    });
  }
  if (binding.object_key !== object.object_key) {
    return Object.freeze({
      kind: 'rejected',
      code: 'ENVELOPE_BINDING_MISMATCH',
      message: 'transport attempt object_key does not match immutable application object',
    });
  }
  return null;
}

function forwardOnly(
  attempt: TransportAttempt,
  delegation: ReyBeamRelayDelegation,
  frame: ReyBeamBorrowedLinkForwardFrame,
  handoffAt: ReyBeamOfflineSettlementContext['requestedAt'],
): ReyBeamBorrowedLinkRelayForwarded {
  const nextDelegation = consumeRelayHop(delegation);
  const nextAttempt = applyTransitObservation(attempt, {
    durable_handoff_state: {
      kind: 'handed_off',
      holder_domain: attempt.egress_domain,
      at: handoffAt,
    },
    retries: { count: attempt.retries.count + 1, last_outcome: 'borrowed-link-forward' },
  });
  return Object.freeze({
    kind: 'forwarded',
    attempt: nextAttempt,
    delegation: nextDelegation,
    frame,
    settlementAttempted: false,
  });
}

/**
 * Borrowed-link relay: when connectivity is available on an authorized ReyBeam node,
 * submit the Wave 2 offline-transfer settlement intent; on ALLOW return a verifiable stamp.
 * Offline nodes forward only and never settle.
 */
export function processBorrowedLinkRelay(input: ReyBeamBorrowedLinkRelayInput): ReyBeamBorrowedLinkRelayOutcome {
  const bindingError = assertEnvelopeBinding(input.attempt, input.object);
  if (bindingError) {
    return bindingError;
  }

  if (!input.node.runsReyBeam) {
    return Object.freeze({
      kind: 'rejected',
      code: 'NON_REYBEAM_NODE',
      message: 'only devices running ReyBeam may relay frames',
    });
  }

  if (!input.node.authorizedRelay) {
    return Object.freeze({
      kind: 'rejected',
      code: 'UNAUTHORIZED_RELAY',
      message: 'relay node is not authorized for this delegation',
    });
  }

  if (isRelayHopBudgetExhausted(input.delegation)) {
    return Object.freeze({
      kind: 'rejected',
      code: 'HOP_BUDGET_EXHAUSTED',
      message: 'relay delegation hop budget is exhausted',
    });
  }

  if (input.connectivity === 'OFFLINE') {
    return forwardOnly(input.attempt, input.delegation, input.frame, input.settlementContext.requestedAt);
  }

  const settlement = settleOfflineTransferThroughKernel({
    object: input.object,
    context: input.settlementContext,
    facts: input.settlementFacts,
    ports: input.settlementPorts,
    stampKey: input.settlementStampKey,
  });

  if (settlement.kind === 'refused') {
    return Object.freeze({
      kind: 'settlement_refused',
      attempt: applyTransitObservation(input.attempt, {
        retries: {
          count: input.attempt.retries.count + 1,
          last_outcome: `settlement-refused:${settlement.decision.status}`,
        },
      }),
      delegation: input.delegation,
      frame: input.frame,
      settlement,
    });
  }

  return Object.freeze({
    kind: 'settled',
    attempt: applyTransitObservation(input.attempt, {
      retries: { count: input.attempt.retries.count, last_outcome: 'borrowed-link-settled' },
    }),
    delegation: input.delegation,
    frame: input.frame,
    settlement,
    stamp: settlement.stamp,
  });
}