export type EcfSecurityMetricEvent = {
  readonly kind: 'CLASSIFICATION' | 'INCIDENT' | 'REVOCATION' | 'RELAY_REJECTION';
  readonly count: number;
  readonly windowStart: string;
  readonly containsMessageContent: false;
};

export class EcfSecurityMonitor {
  private readonly counters = new Map<string, number>();

  record(kind: EcfSecurityMetricEvent['kind']): void {
    const key = kind;
    this.counters.set(key, (this.counters.get(key) ?? 0) + 1);
  }

  snapshot(windowStart: string): readonly EcfSecurityMetricEvent[] {
    return [...this.counters.entries()].map(([kind, count]) =>
      Object.freeze({
        kind: kind as EcfSecurityMetricEvent['kind'],
        count,
        windowStart,
        containsMessageContent: false as const,
      }),
    );
  }
}