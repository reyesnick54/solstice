import type { SettlementEscalationStatus } from './taxonomy.ts';
import type { SettlementException } from './types.ts';

export type EscalationThresholds = {
  readonly warningAgeSeconds: number;
  readonly criticalAgeSeconds: number;
  readonly executiveAgeSeconds: number;
  readonly warningExposureMinor: bigint;
  readonly criticalExposureMinor: bigint;
};

export const DEFAULT_ESCALATION_THRESHOLDS: EscalationThresholds = Object.freeze({
  warningAgeSeconds: 3_600,
  criticalAgeSeconds: 21_600,
  executiveAgeSeconds: 86_400,
  warningExposureMinor: 1_000_000n,
  criticalExposureMinor: 10_000_000n,
});

export type OperationalAlert = {
  readonly alertId: string;
  readonly exceptionId: string;
  readonly severity: SettlementEscalationStatus;
  readonly message: string;
  readonly createdAt: string;
};

export function evaluateEscalation(
  exception: SettlementException,
  now: string,
  thresholds: EscalationThresholds = DEFAULT_ESCALATION_THRESHOLDS,
): SettlementEscalationStatus {
  const ageSeconds = Math.max(0, Math.floor((Date.parse(now) - Date.parse(exception.createdAt)) / 1000));
  const exposureTotal = exception.financialExposure.reduce(
    (acc, row) => acc + BigInt(row.amountMinor),
    0n,
  );

  if (
    ageSeconds >= thresholds.executiveAgeSeconds ||
    exposureTotal >= thresholds.criticalExposureMinor * 10n ||
    exception.failureClassification === 'SECURITY_INCIDENT'
  ) {
    return 'EXECUTIVE';
  }
  if (ageSeconds >= thresholds.criticalAgeSeconds || exposureTotal >= thresholds.criticalExposureMinor) {
    return 'CRITICAL';
  }
  if (ageSeconds >= thresholds.warningAgeSeconds || exposureTotal >= thresholds.warningExposureMinor) {
    return 'WARNING';
  }
  return 'NONE';
}

export class SettlementEscalationAlerter {
  private sequence = 0;
  private readonly alerts: OperationalAlert[] = [];

  ingest(exception: SettlementException, now: string, thresholds?: EscalationThresholds): OperationalAlert | null {
    const severity = evaluateEscalation(exception, now, thresholds);
    if (severity === 'NONE' || severity === exception.escalationStatus) {
      return null;
    }
    this.sequence += 1;
    const alert: OperationalAlert = Object.freeze({
      alertId: `atlas_alert_${this.sequence}`,
      exceptionId: exception.exceptionId,
      severity,
      message: `settlement exception ${exception.exceptionId} escalated to ${severity}`,
      createdAt: now,
    });
    this.alerts.push(alert);
    return alert;
  }

  list(): readonly OperationalAlert[] {
    return Object.freeze([...this.alerts]);
  }
}