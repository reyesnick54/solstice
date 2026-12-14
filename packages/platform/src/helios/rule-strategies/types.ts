import type { UtcInstant } from '@solstice/domain';
import type {
  DailyBar,
  EarningsSurpriseTensorSlice,
  OpenPositionSnapshot,
  StrategyCapsuleService,
} from '@solstice/strategy-lab';

import type { HeliosMetaAllocatorService } from '../meta-allocator/service.ts';

export type RuleStrategyRuntimePorts = {
  readonly capsuleService: StrategyCapsuleService;
  readonly metaAllocator: HeliosMetaAllocatorService;
};

export type ProductionRuleEarningsEventInput = {
  readonly instrumentId: string;
  readonly tensor: EarningsSurpriseTensorSlice;
  readonly tradingDaysSinceEvent: number;
  readonly earningsEventRef: string;
  readonly openPositionUnits: bigint;
};

export type ProduceRuleStrategyProposalsInput = {
  readonly now: UtcInstant;
  readonly barsByInstrument: Readonly<Record<string, readonly DailyBar[]>>;
  readonly openPositions: Readonly<Record<string, bigint>>;
  readonly cryptoPositions: Readonly<Record<string, OpenPositionSnapshot>>;
  readonly uncommittedCashMinor: bigint;
  readonly bilPositionUnits: bigint;
  readonly capitalNeedMinor: bigint;
  readonly earningsEvents?: readonly ProductionRuleEarningsEventInput[];
  readonly rebalanceDue: boolean;
  readonly currency: string;
  readonly evidenceRefs: readonly string[];
};