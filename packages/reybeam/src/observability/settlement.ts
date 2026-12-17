import {
  materializeOfflineTransferSettlementIntent,
  settleOfflineTransferThroughKernel,
  type ReyBeamOfflineTransferSettlementObservability,
  type ReyBeamOfflineTransferSettlementResult,
} from '../settlement/offline-transfer.ts';
import type { ImmutableApplicationObject } from '../application/application-object.ts';
import type {
  ReyBeamOfflineSettlementContext,
  ReyBeamOfflineTransferSettlementFacts,
  ReyBeamOfflineTransferSettlementPorts,
} from '../settlement/offline-transfer.ts';
import { correlationIdFromIdempotencyKey } from './correlation.ts';
import type { ReyBeamObservabilityBundle } from './core.ts';
import {
  assertOfflineTransferMilestoneCoverage,
  offlineTransferTracePropagated,
  traceSpanForOfflineTransferMilestone,
  type ReyBeamTracedOfflineTransfer,
} from './tracing.ts';
import {
  REYBEAM_OFFLINE_TRANSFER_TRACE_MILESTONES,
  type ReyBeamOfflineTransferTraceMilestone,
} from './types.ts';

const MILESTONE_BY_PHASE: Record<string, ReyBeamOfflineTransferTraceMilestone> = {
  action_intent: 'reybeam.action_intent.materialize',
  kernel_authorization: 'reybeam.kernel.authorization',
  execution_authority: 'reybeam.execution_authority.verify',
  ledger_post: 'reybeam.ledger.post_journal',
  settlement_stamp: 'reybeam.settlement.stamp',
  evidence_seal: 'reybeam.evidence.seal',
};

export type ReyBeamOfflineTransferObservabilityInput = Readonly<{
  readonly bundle: ReyBeamObservabilityBundle;
  readonly correlationId?: string;
  readonly requestId?: string;
}>;

export type ReyBeamOfflineTransferObservabilityResult = Readonly<{
  readonly result: ReyBeamOfflineTransferSettlementResult;
  readonly trace: ReyBeamTracedOfflineTransfer;
}>;

export function settleOfflineTransferWithObservability(input: {
  readonly object: ImmutableApplicationObject;
  readonly context: ReyBeamOfflineSettlementContext;
  readonly facts: ReyBeamOfflineTransferSettlementFacts;
  readonly ports: ReyBeamOfflineTransferSettlementPorts;
  readonly stampKey: string;
  readonly observability: ReyBeamOfflineTransferObservabilityInput;
}): ReyBeamOfflineTransferObservabilityResult {
  const intentPreview = materializeOfflineTransferSettlementIntent(input.object, input.context);
  const correlationId = input.observability.correlationId ?? correlationIdFromIdempotencyKey(intentPreview.idempotencyKey);
  const requestId = input.observability.requestId ?? `req:${correlationId}`;
  const spans: ReturnType<typeof traceSpanForOfflineTransferMilestone>[] = [];
  const milestones: ReyBeamOfflineTransferTraceMilestone[] = [];
  let parent: ReturnType<typeof traceSpanForOfflineTransferMilestone> | undefined;

  const observability: ReyBeamOfflineTransferSettlementObservability = Object.freeze({
    correlationId,
    requestId,
    onPhase(event) {
      const milestone = MILESTONE_BY_PHASE[event.phase];
      if (milestone === undefined) {
        return;
      }
      parent = traceSpanForOfflineTransferMilestone(
        input.observability.bundle.traces,
        milestone,
        {
          correlationId,
          requestId,
          intentId: event.intentId,
          ...(event.evidenceRecordId !== undefined ? { evidenceRecordId: event.evidenceRecordId } : {}),
          ...(event.journalId !== undefined ? { journalId: event.journalId } : {}),
          ...(event.decisionStatus !== undefined ? { decisionStatus: event.decisionStatus } : {}),
        },
        parent,
      );
      spans.push(parent);
      milestones.push(milestone);
      input.observability.bundle.logs.emit({
        service: 'reybeam-domain',
        severity: 'INFO',
        message: `offline transfer phase ${event.phase}`,
        correlationId,
        traceId: parent.traceId,
        requestId,
        attributes: Object.freeze({
          phase: event.phase,
          flow: 'REYBEAM_OFFLINE_TRANSFER',
          ...(event.decisionStatus !== undefined ? { decisionStatus: event.decisionStatus } : {}),
        }),
      });
    },
  });

  input.observability.bundle.metrics.observe('reybeam_offline_settlement_attempts_total', 1n, {
    flow: 'offline_transfer',
  });

  const result = settleOfflineTransferThroughKernel({
    object: input.object,
    context: input.context,
    facts: input.facts,
    ports: input.ports,
    stampKey: input.stampKey,
    observability,
  });

  if (result.kind === 'refused') {
    input.observability.bundle.metrics.observe('reybeam_offline_settlement_refusals_total', 1n, {
      outcome: result.decision.status,
    });
  }

  const traceId = spans[0]?.traceId ?? '';
  const trace: ReyBeamTracedOfflineTransfer = Object.freeze({
    correlationId,
    traceId,
    milestones: Object.freeze(milestones.slice()),
    spans: Object.freeze(input.observability.bundle.traces.spans()),
  });

  return Object.freeze({ result, trace });
}

function milestoneSpansFromTrace(trace: ReyBeamTracedOfflineTransfer) {
  return trace.spans.filter((span) =>
    (REYBEAM_OFFLINE_TRANSFER_TRACE_MILESTONES as readonly string[]).includes(span.name),
  );
}

export function validateOfflineTransferObservability(trace: ReyBeamTracedOfflineTransfer): boolean {
  const milestones = milestoneSpansFromTrace(trace);
  if (!offlineTransferTracePropagated(milestones)) {
    return false;
  }
  const correlationOk = milestones.every(
    (span) => span.attributes.correlationId === trace.correlationId,
  );
  if (!correlationOk) {
    return false;
  }
  try {
    assertOfflineTransferMilestoneCoverage(milestones);
  } catch {
    return false;
  }
  return true;
}