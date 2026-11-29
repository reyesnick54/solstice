import type { RelayOperatorRecord, RelaySelectionCandidate, RelaySelectionCriteria } from './types.ts';

function averageLatency(relay: RelayOperatorRecord): number {
  const samples = relay.availabilityHistory.filter((s) => s.healthy);
  if (samples.length === 0) {
    return 9999;
  }
  return samples.reduce((sum, row) => sum + row.latencyP50Ms, 0) / samples.length;
}

export function scoreRelay(relay: RelayOperatorRecord, criteria: RelaySelectionCriteria): RelaySelectionCandidate {
  const reasons: string[] = [];
  let score = 0;

  if (!relay.protocolVersions.includes(criteria.requiredProtocol)) {
    return Object.freeze({ relay, score: -1, reasons: Object.freeze(['unsupported protocol']) });
  }
  score += 40;
  reasons.push('protocol match');

  if (relay.dataResidency.regionCode !== criteria.dataResidencyRegion) {
    return Object.freeze({ relay, score: -1, reasons: Object.freeze(['data residency mismatch']) });
  }
  score += 25;
  reasons.push('data residency match');

  if (relay.securityQualification === 'QUALIFIED') {
    score += 20;
    reasons.push('security qualified');
  } else if (relay.securityQualification === 'PROBATION') {
    score += 8;
    reasons.push('security probation');
  } else {
    return Object.freeze({ relay, score: -1, reasons: Object.freeze(['security disqualification']) });
  }

  const latency = averageLatency(relay);
  if (latency > criteria.maxLatencyP50Ms) {
    score -= 15;
    reasons.push('high latency');
  } else {
    score += Math.max(0, 15 - Math.floor(latency / 10));
    reasons.push('acceptable latency');
  }

  const availability = relay.availabilityHistory.filter((s) => s.healthy).length;
  score += Math.min(15, availability);
  reasons.push('availability history');

  return Object.freeze({ relay, score, reasons: Object.freeze(reasons) });
}

export function selectRelays(
  relays: readonly RelayOperatorRecord[],
  criteria: RelaySelectionCriteria,
): readonly RelaySelectionCandidate[] {
  const scored = relays
    .map((relay) => scoreRelay(relay, criteria))
    .filter((row) => row.score >= 0)
    .sort((a, b) => b.score - a.score);

  if (!criteria.preferOperatorDiversity) {
    return Object.freeze(scored);
  }

  const operators = new Set<string>();
  const diverse: RelaySelectionCandidate[] = [];
  for (const row of scored) {
    if (operators.has(row.relay.operatorIdentityRef)) {
      continue;
    }
    operators.add(row.relay.operatorIdentityRef);
    diverse.push(row);
  }
  return Object.freeze(diverse);
}