import type { Clock } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';

import { runAlpha24ForwardResearchBookPipeline } from '../forward-alpha/alpha24/pipeline.ts';
import type { ForwardResearchBookInput } from '../forward-alpha/alpha24/types.ts';
import type { HeliosRunnerCyclePorts } from './ports.ts';
import type { HeliosRunnerScheduleKind } from './taxonomy.ts';

export function createSimulationRunnerCyclePorts(input: {
  readonly clock: Clock;
  readonly equityVenueId: string;
  readonly cryptoVenueId: string;
}): HeliosRunnerCyclePorts {
  return {
    async ingestMarketData({ scheduleKind }) {
      void scheduleKind;
    },
    async updateFeatures({ scheduleKind }) {
      void scheduleKind;
    },
    async runStrategies({ scheduleKind, now }) {
      if (scheduleKind === 'PUBLIC_DATA') return Object.freeze([]);
      if (scheduleKind === 'EQUITY_CLOSE_REBALANCE') {
        return Object.freeze([
          {
            strategyId: 'strat_equity_rebalance',
            venueId: input.equityVenueId,
            instrumentId: 'SPY_USD',
            side: 'BUY' as const,
            quantityUnits: '10000',
            rationale: 'close-of-day rebalance',
          },
        ]);
      }
      if (scheduleKind === 'EQUITY_15M') {
        return Object.freeze([
          {
            strategyId: 'strat_equity_momentum',
            venueId: input.equityVenueId,
            instrumentId: 'SPY_USD',
            side: 'BUY' as const,
            quantityUnits: '10000',
            rationale: 'equity session cycle',
          },
        ]);
      }
      return Object.freeze([
        {
          strategyId: 'strat_crypto_momentum',
          venueId: input.cryptoVenueId,
          instrumentId: 'BTC_USD',
          side: 'BUY' as const,
          quantityUnits: '20000',
          rationale: `crypto cycle at ${now}`,
        },
      ]);
    },
    async applyAiOverlay({ proposals }) {
      return proposals;
    },
    async metaAllocate({ proposals }) {
      if (proposals.length === 0) return Object.freeze([]);
      return Object.freeze([proposals[0]!]);
    },
    async writeEvidenceAndBook({ cycleId, scheduleKind, now, ordersSubmitted }) {
      const bookInput = minimalResearchBookInput(now, scheduleKind, ordersSubmitted);
      void runAlpha24ForwardResearchBookPipeline(bookInput);
      void cycleId;
    },
  };
}

function minimalResearchBookInput(
  now: UtcInstant,
  scheduleKind: HeliosRunnerScheduleKind,
  ordersSubmitted: number,
): ForwardResearchBookInput {
  return Object.freeze({
    campaigns: Object.freeze([]),
    strategies: Object.freeze([]),
    operations: Object.freeze({
      asOf: now,
      periodStart: now,
      periodEnd: now,
      marketConditionsSummary: `runner ${scheduleKind}`,
      marketRegimeTag: 'simulation',
      newDecisionCount: ordersSubmitted,
      incidentCount: 0,
      portfolioCumulativePnLMinor: 0n,
      portfolioBenchmarkRelativeBps: 0,
      portfolioMaxDrawdownBps: 0,
      riskMetricVolatilityBps: 0,
      riskMetricTailLossBps: 0,
      multipleTestingStateSummary: 'n/a',
      sequentialEvidenceSummary: 'runner',
    }),
  });
}