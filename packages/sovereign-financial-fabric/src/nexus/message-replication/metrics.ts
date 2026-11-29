import type { OperatorServiceQualityView, RelayReliabilitySnapshot } from './types.ts';

export function aggregateOperatorServiceQuality(
  operatorRef: string,
  snapshots: readonly RelayReliabilitySnapshot[],
): OperatorServiceQualityView {
  const avg =
    snapshots.length === 0
      ? 0
      : snapshots.reduce((sum, s) => sum + s.operationalUptimeRatio, 0) / snapshots.length;
  return Object.freeze({
    operatorRef,
    relays: Object.freeze([...snapshots]),
    aggregateUptimeRatio: avg,
    governanceReady: true,
    compensationEligibility: 'NOT_IMPLEMENTED',
  });
}