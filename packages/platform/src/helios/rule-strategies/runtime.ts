import type { UtcInstant } from '@solstice/domain';
import {
  evaluateCashSweep,
  evaluateCryptoMomentumBreakout,
  evaluateEarningsDrift,
  evaluateMultiAssetTrend,
  evaluateSectorRotation,
  proposalsFromDecisions,
  registerProductionRuleCapsules,
  type ProductionRuleProposal,
} from '@solstice/strategy-lab';

import { HeliosMetaAllocatorService } from '../meta-allocator/service.ts';
import type { MetaAllocationEvaluateInput } from '../meta-allocator/types.ts';
import { applyOverlayToProposal, runAiResearchOverlayScreening } from './ai-research-overlay.ts';
import { productionRuleMetaAllocatorCandidates } from './meta-allocator-caps.ts';
import { HELIOS_RULE_STRATEGIES_SCHEMA } from './taxonomy.ts';
import type { ProduceRuleStrategyProposalsInput, RuleStrategyRuntimePorts } from './types.ts';

export type { ProduceRuleStrategyProposalsInput, RuleStrategyRuntimePorts } from './types.ts';

export function bootstrapProductionRuleStrategies(input: {
  readonly ports: RuleStrategyRuntimePorts;
  readonly createdAt: UtcInstant;
  readonly createdBy: string;
}): ReturnType<typeof registerProductionRuleCapsules> {
  return registerProductionRuleCapsules({
    capsuleService: input.ports.capsuleService,
    createdAt: input.createdAt,
    createdBy: input.createdBy,
  });
}

export function produceProductionRuleProposals(
  input: ProduceRuleStrategyProposalsInput,
): readonly ProductionRuleProposal[] {
  const at = input.now;
  const decisions = [
    ...evaluateMultiAssetTrend({
      barsByInstrument: input.barsByInstrument,
      now: at,
      openPositions: input.openPositions,
      rebalanceDue: input.rebalanceDue,
    }),
    ...evaluateSectorRotation({
      barsByInstrument: input.barsByInstrument,
      now: at,
      openPositions: input.openPositions,
      rebalanceDue: input.rebalanceDue,
    }),
    ...evaluateCryptoMomentumBreakout({
      barsByInstrument: input.barsByInstrument,
      now: at,
      openPositions: input.cryptoPositions,
    }),
    ...evaluateCashSweep({
      now: at,
      uncommittedCashMinor: input.uncommittedCashMinor,
      bilPositionUnits: input.bilPositionUnits,
      releaseForStrategyMinor: input.capitalNeedMinor,
      currency: input.currency,
    }),
    ...(input.earningsEvents ?? []).map((ev) =>
      evaluateEarningsDrift({
        now: at,
        instrumentId: ev.instrumentId,
        tensor: ev.tensor,
        tradingDaysSinceEvent: ev.tradingDaysSinceEvent,
        openPositionUnits: ev.openPositionUnits,
        earningsEventRef: ev.earningsEventRef,
      }),
    ),
  ];

  return proposalsFromDecisions({
    decisions,
    notionalByInstrument: Object.freeze({ default: input.uncommittedCashMinor.toString() }),
    currency: input.currency,
    capsuleVersion: '1',
    evidenceRefs: input.evidenceRefs,
    now: at,
  });
}

export function evaluateProductionRulesWithMetaAllocator(input: {
  readonly metaAllocator: HeliosMetaAllocatorService;
  readonly metaInput: MetaAllocationEvaluateInput;
  readonly proposals: readonly ProductionRuleProposal[];
  readonly overlayNewsByInstrument: Readonly<Record<string, readonly string[]>>;
  readonly overlayFilingsByInstrument: Readonly<Record<string, readonly string[]>>;
}): {
  readonly schema: typeof HELIOS_RULE_STRATEGIES_SCHEMA;
  readonly proposals: readonly ProductionRuleProposal[];
  readonly metaResult: ReturnType<HeliosMetaAllocatorService['evaluate']>;
} {
  const strategyIds = input.proposals.map((p) => p.strategyId);
  const cappedCandidates = productionRuleMetaAllocatorCandidates(
    input.metaInput.candidates,
    strategyIds,
    BigInt(input.metaInput.accountState.availableCashMinor),
  );
  const metaResult = input.metaInput.candidates.length
    ? input.metaAllocator.evaluate({
        ...input.metaInput,
        candidates: cappedCandidates,
      })
    : { ok: false as const, error: { code: 'EMPTY_CANDIDATES' as const, message: 'no candidates' } };

  const screened = input.proposals.map((proposal) => {
    const flag = runAiResearchOverlayScreening({
      proposal,
      newsRefs: input.overlayNewsByInstrument[proposal.decision.instrumentId] ?? [],
      filingRefs: input.overlayFilingsByInstrument[proposal.decision.instrumentId] ?? [],
      screeningModelId: 'helios.h14.screening-model.v1',
      now: input.metaInput.now,
    });
    return applyOverlayToProposal({ proposal, flag }).proposal;
  });

  return Object.freeze({
    schema: HELIOS_RULE_STRATEGIES_SCHEMA,
    proposals: Object.freeze(screened),
    metaResult,
  });
}