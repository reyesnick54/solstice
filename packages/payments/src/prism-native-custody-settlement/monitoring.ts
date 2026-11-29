import type { PerFillFinancialSettlement } from './types.ts';

export type NativeSettlementMonitoringSnapshot = {
  readonly pendingNativeSettlements: number;
  readonly custodyLiabilitiesMinor: bigint;
  readonly reservedNativeScaled: bigint;
  readonly custodyControlledScaled: bigint;
  readonly unresolvedExposureMinor: bigint;
  readonly failedWithdrawals: number;
  readonly reconciliationDiscrepancies: number;
};

export class NativeSettlementMonitor {
  private readonly fills: PerFillFinancialSettlement[] = [];
  private failedWithdrawals = 0;
  private custodyLiabilitiesMinor = 0n;
  private reservedNativeScaled = 0n;
  private custodyControlledScaled = 0n;
  private unresolvedExposureMinor = 0n;
  private reconciliationDiscrepancies = 0;

  recordFill(fill: PerFillFinancialSettlement): void {
    this.fills.push(fill);
    if (fill.reconciliationStatus !== 'MATCHED') {
      this.reconciliationDiscrepancies += 1;
    }
    if (fill.settlementStatus !== 'COMPLETED') {
      this.unresolvedExposureMinor += fill.considerationSettledMinor;
    }
    this.reservedNativeScaled += fill.remainingNativeReservation;
  }

  recordWithdrawalFailure(): void {
    this.failedWithdrawals += 1;
  }

  setCustodyTotals(input: {
    readonly liabilitiesMinor: bigint;
    readonly reservedNative: bigint;
    readonly controlledNative: bigint;
  }): void {
    this.custodyLiabilitiesMinor = input.liabilitiesMinor;
    this.reservedNativeScaled = input.reservedNative;
    this.custodyControlledScaled = input.controlledNative;
  }

  snapshot(): NativeSettlementMonitoringSnapshot {
    const pending = this.fills.filter(
      (f) => f.settlementStatus !== 'COMPLETED' && f.settlementStatus !== 'FAILED',
    ).length;
    return Object.freeze({
      pendingNativeSettlements: pending,
      custodyLiabilitiesMinor: this.custodyLiabilitiesMinor,
      reservedNativeScaled: this.reservedNativeScaled,
      custodyControlledScaled: this.custodyControlledScaled,
      unresolvedExposureMinor: this.unresolvedExposureMinor,
      failedWithdrawals: this.failedWithdrawals,
      reconciliationDiscrepancies: this.reconciliationDiscrepancies,
    });
  }

  resetForTests(): void {
    this.fills.length = 0;
    this.failedWithdrawals = 0;
    this.custodyLiabilitiesMinor = 0n;
    this.reservedNativeScaled = 0n;
    this.custodyControlledScaled = 0n;
    this.unresolvedExposureMinor = 0n;
    this.reconciliationDiscrepancies = 0;
  }
}