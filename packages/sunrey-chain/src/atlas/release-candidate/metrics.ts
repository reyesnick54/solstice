/**
 * ATLAS operational metrics (simulation).
 */

export type AtlasOperationalMetrics = {
  readonly settlementVolumeMinorUnits: bigint;
  readonly settlementCount: number;
  readonly settlementLatencyMsP50: number;
  readonly settlementLatencyMsP95: number;
  readonly reconciliationSuccessRate: number;
  readonly unresolvedFinancialDiscrepancies: number;
  readonly providerAvailabilityRate: number;
  readonly rejectedAgentInstructions: number;
  readonly liquidityExposureMinorUnits: bigint;
  readonly financialStateFreshnessMsP95: number;
  readonly certificatesIssued: number;
  readonly certificateVerificationMsP95: number;
};

export class AtlasMetricsCollector {
  #settlementVolumeMinorUnits = 0n;
  #settlementCount = 0;
  #latencies: number[] = [];
  #reconciliationAttempts = 0;
  #reconciliationSuccesses = 0;
  #unresolvedDiscrepancies = 0;
  #providerChecks = 0;
  #providerAvailable = 0;
  #rejectedAgents = 0;
  #liquidityExposureMinorUnits = 0n;
  #freshnessSamples: number[] = [];
  #certificatesIssued = 0;
  #certificateVerifyMs: number[] = [];

  recordSettlement(amountMinorUnits: bigint, latencyMs: number): void {
    this.#settlementVolumeMinorUnits += amountMinorUnits;
    this.#settlementCount += 1;
    this.#latencies.push(latencyMs);
  }

  recordReconciliation(success: boolean, unresolved: number): void {
    this.#reconciliationAttempts += 1;
    if (success) {
      this.#reconciliationSuccesses += 1;
    }
    this.#unresolvedDiscrepancies += unresolved;
  }

  recordProviderAvailability(available: boolean): void {
    this.#providerChecks += 1;
    if (available) {
      this.#providerAvailable += 1;
    }
  }

  recordRejectedAgent(): void {
    this.#rejectedAgents += 1;
  }

  recordLiquidityExposure(minorUnits: bigint): void {
    this.#liquidityExposureMinorUnits += minorUnits;
  }

  recordFinancialStateFreshness(ageMs: number): void {
    this.#freshnessSamples.push(ageMs);
  }

  recordCertificateIssued(verifyMs: number): void {
    this.#certificatesIssued += 1;
    this.#certificateVerifyMs.push(verifyMs);
  }

  snapshot(): AtlasOperationalMetrics {
    const percentile = (values: readonly number[], p: number): number => {
      if (values.length === 0) {
        return 0;
      }
      const sorted = [...values].sort((a, b) => a - b);
      const index = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
      return sorted[index] ?? 0;
    };
    return Object.freeze({
      settlementVolumeMinorUnits: this.#settlementVolumeMinorUnits,
      settlementCount: this.#settlementCount,
      settlementLatencyMsP50: percentile(this.#latencies, 50),
      settlementLatencyMsP95: percentile(this.#latencies, 95),
      reconciliationSuccessRate:
        this.#reconciliationAttempts === 0 ? 1 : this.#reconciliationSuccesses / this.#reconciliationAttempts,
      unresolvedFinancialDiscrepancies: this.#unresolvedDiscrepancies,
      providerAvailabilityRate: this.#providerChecks === 0 ? 1 : this.#providerAvailable / this.#providerChecks,
      rejectedAgentInstructions: this.#rejectedAgents,
      liquidityExposureMinorUnits: this.#liquidityExposureMinorUnits,
      financialStateFreshnessMsP95: percentile(this.#freshnessSamples, 95),
      certificatesIssued: this.#certificatesIssued,
      certificateVerificationMsP95: percentile(this.#certificateVerifyMs, 95),
    });
  }
}