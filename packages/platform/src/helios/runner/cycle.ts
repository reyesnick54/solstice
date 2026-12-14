import { randomUUID } from 'node:crypto';

import type { UtcInstant } from '@solstice/domain';

import type { HeliosRunnerCyclePorts, HeliosRunnerKernelGate, HeliosRunnerRiskGate, HeliosRunnerVenueLane } from './ports.ts';
import type { HeliosRunnerCycleOutcome, HeliosRunnerCycleRecord } from './types.ts';
import type { HeliosRunnerScheduleKind } from './taxonomy.ts';
import { runnerKillBlocksTrading, type HeliosRunnerKillSwitchView } from './kill-switches.ts';

export async function runHeliosRunnerCycle(input: {
  readonly scheduleKind: HeliosRunnerScheduleKind;
  readonly now: UtcInstant;
  readonly idempotencyKey: string;
  readonly kill: HeliosRunnerKillSwitchView;
  readonly tradingPaused: boolean;
  readonly ports: HeliosRunnerCyclePorts;
  readonly lanes: readonly HeliosRunnerVenueLane[];
  readonly kernelGate: HeliosRunnerKernelGate;
  readonly riskGate: HeliosRunnerRiskGate;
}): Promise<{
  readonly record: HeliosRunnerCycleRecord;
  readonly operationIds: readonly string[];
  readonly tradingPaused: boolean;
  readonly pauseReason: string | null;
}> {
  const cycleId = `hrun_${randomUUID()}`;
  const startedAt = input.now;
  let outcome: HeliosRunnerCycleOutcome = 'COMPLETED';
  let ordersSubmitted = 0;
  const operationIds: string[] = [];
  let tradingPaused = input.tradingPaused;
  let pauseReason: string | null = tradingPaused ? 'prior reconciliation pause' : null;

  if (tradingPaused) {
    return finalize(cycleId, input, 'RECONCILIATION_PAUSE', 0, operationIds, tradingPaused, pauseReason);
  }

  if (runnerKillBlocksTrading(input.kill, { venueId: 'global', strategyId: 'any' }).blocked) {
    for (const lane of input.lanes) {
      await lane.cancelOpenOrders('kill-switch');
    }
    return finalize(cycleId, input, 'KILL_SWITCH', 0, operationIds, tradingPaused, pauseReason);
  }

  await input.ports.ingestMarketData({ scheduleKind: input.scheduleKind, now: input.now });
  await input.ports.updateFeatures({ scheduleKind: input.scheduleKind, now: input.now });

  const rawSignals = await input.ports.runStrategies({ scheduleKind: input.scheduleKind, now: input.now });
  const overlaid = await input.ports.applyAiOverlay({ proposals: rawSignals, now: input.now });
  const allocated = await input.ports.metaAllocate({ proposals: overlaid, now: input.now });

  for (const proposal of allocated) {
    const lane = input.lanes.find((l) => l.venueId === proposal.venueId);
    if (!lane) continue;
    if (runnerKillBlocksTrading(input.kill, { venueId: proposal.venueId, strategyId: proposal.strategyId }).blocked) {
      continue;
    }
    const proposalId = `${input.idempotencyKey}:${proposal.venueId}:${proposal.strategyId}`;
    const result = await lane.proposeOrder({
      proposalId,
      instrumentId: proposal.instrumentId,
      side: proposal.side,
      quantityUnits: proposal.quantityUnits,
      rationale: proposal.rationale,
      kernel: input.kernelGate,
      risk: input.riskGate,
      strategyId: proposal.strategyId,
      now: input.now,
    });
    if (result === 'SUBMITTED') {
      ordersSubmitted += 1;
    }
  }

  const activeVenues = new Set(allocated.map((row) => row.venueId));
  for (const lane of input.lanes) {
    if (allocated.length > 0 && !activeVenues.has(lane.venueId)) {
      continue;
    }
    const pump = await lane.pumpAndReconcile({ now: input.now });
    operationIds.push(...pump.operationIds);
    ordersSubmitted += pump.ordersSubmitted;
    if (pump.reconciliationMismatch) {
      tradingPaused = true;
      pauseReason = pump.mismatchDetail ?? 'reconciliation mismatch';
      outcome = 'RECONCILIATION_PAUSE';
    }
  }

  if (allocated.length === 0 && outcome === 'COMPLETED') {
    outcome = 'NO_ACTION';
  }

  if (outcome === 'RECONCILIATION_PAUSE') {
    for (const lane of input.lanes) {
      if (!activeVenues.has(lane.venueId)) continue;
      await lane.cancelOpenOrders('reconciliation-pause');
    }
  }

  await input.ports.writeEvidenceAndBook({
    cycleId,
    scheduleKind: input.scheduleKind,
    now: input.now,
    ordersSubmitted,
  });

  return finalize(cycleId, input, outcome, ordersSubmitted, operationIds, tradingPaused, pauseReason);
}

function finalize(
  cycleId: string,
  input: { readonly scheduleKind: HeliosRunnerScheduleKind; readonly idempotencyKey: string; readonly now: UtcInstant },
  outcome: HeliosRunnerCycleOutcome,
  ordersSubmitted: number,
  operationIds: string[],
  tradingPaused: boolean,
  pauseReason: string | null,
): {
  readonly record: HeliosRunnerCycleRecord;
  readonly operationIds: readonly string[];
  readonly tradingPaused: boolean;
  readonly pauseReason: string | null;
} {
  return Object.freeze({
    record: Object.freeze({
      cycleId,
      idempotencyKey: input.idempotencyKey,
      scheduleKind: input.scheduleKind,
      startedAt: input.now,
      completedAt: input.now,
      outcome,
      ordersSubmitted,
      evidenceRef: `ev_runner_${cycleId}`,
    }),
    operationIds: Object.freeze(operationIds),
    tradingPaused,
    pauseReason,
  });
}