import type { AutonomousCommercePerformanceAttribution, CommercialQuotation } from './types.ts';

export function attributeAutonomousCommercePerformance(input: {
  readonly taskId: string;
  readonly baselinePriceMinor: bigint;
  readonly selected: CommercialQuotation | null;
  readonly quotations: readonly CommercialQuotation[];
  readonly negotiationRounds: number;
  readonly deliveryQualityScore: number;
  readonly settlementCompleted: boolean;
  readonly constraintCompliance: boolean;
  readonly computationalExpenditureUnits: number;
}): AutonomousCommercePerformanceAttribution {
  const finalPrice = input.selected?.priceMinor ?? input.baselinePriceMinor;
  const savings =
    input.baselinePriceMinor > finalPrice ? input.baselinePriceMinor - finalPrice : 0n;
  const avgQuality =
    input.quotations.length === 0
      ? 0
      : input.quotations.reduce((acc, q) => acc + q.qualityScore, 0) / input.quotations.length;
  const negotiationScore = Math.min(1, input.negotiationRounds / 3);
  return Object.freeze({
    taskId: input.taskId,
    costSavingsAgainstBaselineMinor: savings,
    quotationQualityScore: avgQuality,
    negotiationEffectivenessScore: negotiationScore,
    resourceAcquisitionSuccess: input.selected !== null,
    deliveryQualityScore: input.deliveryQualityScore,
    settlementCompleted: input.settlementCompleted,
    constraintCompliance: input.constraintCompliance,
    computationalExpenditureUnits: input.computationalExpenditureUnits,
  });
}