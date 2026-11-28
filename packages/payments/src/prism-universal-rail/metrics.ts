import type { FinancialRailResponseClassification } from './types.ts';

export type FinancialRailMetricSnapshot = {
  readonly quotationAttempts: number;
  readonly quotationSuccesses: number;
  readonly settlementsObserved: number;
  readonly failures: number;
  readonly unknownOutcomes: number;
  readonly reconciliationRecords: number;
  readonly providerOutages: number;
  readonly avgSettlementLatencyMs: number;
  readonly costAccuracyHits: number;
  readonly costAccuracyMisses: number;
  readonly liquidityDenials: number;
};

export class FinancialRailMetricsCollector {
  private quotationAttempts = 0;
  private quotationSuccesses = 0;
  private settlementsObserved = 0;
  private failures = 0;
  private unknownOutcomes = 0;
  private reconciliationRecords = 0;
  private providerOutages = 0;
  private settlementLatencyTotalMs = 0;
  private settlementLatencyCount = 0;
  private costAccuracyHits = 0;
  private costAccuracyMisses = 0;
  private liquidityDenials = 0;

  recordQuotation(ok: boolean): void {
    this.quotationAttempts += 1;
    if (ok) {
      this.quotationSuccesses += 1;
    }
  }

  recordOutcome(classification: FinancialRailResponseClassification, settlementLatencyMs?: number): void {
    if (classification === 'FINALIZED' || classification === 'PROVISIONALLY_SETTLED') {
      this.settlementsObserved += 1;
      if (settlementLatencyMs != null) {
        this.settlementLatencyTotalMs += settlementLatencyMs;
        this.settlementLatencyCount += 1;
      }
    }
    if (classification === 'REJECTED' || classification === 'UNAVAILABLE') {
      this.failures += 1;
    }
    if (classification === 'UNKNOWN') {
      this.unknownOutcomes += 1;
    }
  }

  recordReconciliation(count: number): void {
    this.reconciliationRecords += count;
  }

  recordOutage(): void {
    this.providerOutages += 1;
  }

  recordCostAccuracy(hit: boolean): void {
    if (hit) {
      this.costAccuracyHits += 1;
    } else {
      this.costAccuracyMisses += 1;
    }
  }

  recordLiquidityDenial(): void {
    this.liquidityDenials += 1;
  }

  snapshot(): FinancialRailMetricSnapshot {
    const avg =
      this.settlementLatencyCount === 0
        ? 0
        : Math.round(this.settlementLatencyTotalMs / this.settlementLatencyCount);
    return Object.freeze({
      quotationAttempts: this.quotationAttempts,
      quotationSuccesses: this.quotationSuccesses,
      settlementsObserved: this.settlementsObserved,
      failures: this.failures,
      unknownOutcomes: this.unknownOutcomes,
      reconciliationRecords: this.reconciliationRecords,
      providerOutages: this.providerOutages,
      avgSettlementLatencyMs: avg,
      costAccuracyHits: this.costAccuracyHits,
      costAccuracyMisses: this.costAccuracyMisses,
      liquidityDenials: this.liquidityDenials,
    });
  }
}