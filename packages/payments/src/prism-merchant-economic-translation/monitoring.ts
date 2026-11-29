import type { MetlMonitoringSignal } from './taxonomy.ts';
import type { MetlMonitoringAlert } from './types.ts';

export type MetlMonitoringSnapshot = {
  readonly pendingPurchases: number;
  readonly pendingRefunds: number;
  readonly pendingPayouts: number;
  readonly fulfillmentGaps: number;
  readonly financialDiscrepancies: number;
  readonly alerts: readonly MetlMonitoringAlert[];
};

export class MetlMonitoringCollector {
  private readonly alerts: MetlMonitoringAlert[] = [];

  raise(signal: MetlMonitoringSignal, detail: string, now: string, refs: { paymentIntentId?: string; merchantId?: string } = {}): void {
    this.alerts.push(
      Object.freeze({
        alertId: `metl-alert:${signal}:${this.alerts.length}`,
        signal,
        paymentIntentId: refs.paymentIntentId ?? null,
        merchantId: refs.merchantId ?? null,
        detail,
        raisedAt: now,
      }),
    );
  }

  snapshot(counts: Omit<MetlMonitoringSnapshot, 'alerts'>): MetlMonitoringSnapshot {
    return Object.freeze({
      ...counts,
      alerts: Object.freeze([...this.alerts]),
    });
  }
}