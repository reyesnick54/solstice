import type { UtcInstant } from '@solstice/domain';

import type { HeliosProductionRuleId } from './taxonomy.ts';

export type ProductionRuleAction = 'BUY' | 'SELL' | 'NO_ACTION';

export type DailyBar = {
  readonly instrumentId: string;
  readonly asOf: UtcInstant;
  readonly closeMinor: bigint;
  readonly volumeUnits: bigint;
  readonly highMinor: bigint;
  readonly lowMinor: bigint;
};

export type ProductionRuleDecision = {
  readonly strategyId: HeliosProductionRuleId;
  readonly action: ProductionRuleAction;
  readonly instrumentId: string;
  /** Investment quantity scale (1 share = 1_000_000_000). */
  readonly quantityUnits: string;
  readonly rationale: string;
  readonly ruleVersion: string;
  readonly decidedAt: UtcInstant;
  readonly targetWeightBps?: number;
  readonly metadata?: Readonly<Record<string, string | number | boolean | null>>;
};

export type ProductionRuleProposal = {
  readonly proposalId: string;
  readonly strategyId: HeliosProductionRuleId;
  readonly decision: ProductionRuleDecision;
  readonly notionalMinor: string;
  readonly currency: string;
  readonly evidenceRefs: readonly string[];
  readonly capsuleVersion: string;
  readonly parameterFingerprint: string;
  readonly grantsOrderSubmission: false;
};

export type OpenPositionSnapshot = {
  readonly instrumentId: string;
  readonly quantityUnits: bigint;
  readonly entryAt: UtcInstant;
  readonly highWaterMarkMinor?: bigint;
};