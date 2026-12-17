import { correlateReyBeamSpan } from './correlation.ts';
import type { ReyBeamTraceCollector } from './core.ts';
import {
  REYBEAM_OFFLINE_TRANSFER_TRACE_MILESTONES,
  type ReyBeamOfflineTransferTraceMilestone,
  type ReyBeamSpanRecord,
} from './types.ts';

export type ReyBeamTracedOfflineTransfer = Readonly<{
  readonly correlationId: string;
  readonly traceId: string;
  readonly milestones: readonly ReyBeamOfflineTransferTraceMilestone[];
  readonly spans: readonly ReyBeamSpanRecord[];
}>;

const MILESTONE_SERVICES: Record<ReyBeamOfflineTransferTraceMilestone, string> = {
  'reybeam.action_intent.materialize': 'reybeam-domain',
  'reybeam.kernel.authorization': 'reybeam-kernel-bridge',
  'reybeam.execution_authority.verify': 'reybeam-permissions-bridge',
  'reybeam.ledger.post_journal': 'reybeam-ledger-bridge',
  'reybeam.settlement.stamp': 'reybeam-domain',
  'reybeam.evidence.seal': 'reybeam-evidence-bridge',
};

export function traceSpanForOfflineTransferMilestone(
  traces: ReyBeamTraceCollector,
  milestone: ReyBeamOfflineTransferTraceMilestone,
  refs: {
    readonly correlationId: string;
    readonly requestId: string;
    readonly intentId?: string;
    readonly evidenceRecordId?: string;
    readonly journalId?: string;
    readonly decisionStatus?: string;
  },
  parent?: ReyBeamSpanRecord,
): ReyBeamSpanRecord {
  const started = traces.start(milestone, MILESTONE_SERVICES[milestone], parent, {
    flow: 'REYBEAM_OFFLINE_TRANSFER',
    correlationId: refs.correlationId,
    requestId: refs.requestId,
  });
  return correlateReyBeamSpan(started, {
    correlationId: refs.correlationId,
    requestId: refs.requestId,
    traceId: started.traceId,
    ...(refs.intentId !== undefined ? { intentId: refs.intentId } : {}),
    ...(refs.evidenceRecordId !== undefined ? { evidenceRecordId: refs.evidenceRecordId } : {}),
    ...(refs.journalId !== undefined ? { journalId: refs.journalId } : {}),
    ...(refs.decisionStatus !== undefined ? { decisionStatus: refs.decisionStatus } : {}),
    phase: milestone,
  });
}

export function offlineTransferTracePropagated(spans: readonly ReyBeamSpanRecord[]): boolean {
  if (spans.length === 0) {
    return false;
  }
  const traceId = spans[0]!.traceId;
  return spans.every((span) => span.traceId === traceId);
}

export function assertOfflineTransferMilestoneCoverage(
  spans: readonly ReyBeamSpanRecord[],
): asserts spans is readonly ReyBeamSpanRecord[] {
  const names = new Set(spans.map((span) => span.name));
  for (const milestone of REYBEAM_OFFLINE_TRANSFER_TRACE_MILESTONES) {
    if (!names.has(milestone)) {
      throw new Error(`missing offline transfer trace milestone ${milestone}`);
    }
  }
}