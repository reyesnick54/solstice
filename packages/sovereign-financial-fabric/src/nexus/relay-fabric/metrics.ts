import type { NexusRelayMesh } from './mesh.ts';
import type { NexusRelayTopologyMetrics } from './types.ts';

export function collectRelayTopologyMetrics(mesh: NexusRelayMesh, nowIso: string): NexusRelayTopologyMetrics {
  const nodes = mesh.list();
  let edgeCount = 0;
  for (const node of nodes) {
    const health = node.healthReport(nowIso);
    edgeCount += health.upstreamRelayCount;
  }
  return Object.freeze({
    asOf: nowIso,
    relayCount: nodes.length,
    admittedRelayCount: nodes.filter((n) => n.record.operationalStatus === 'ADMITTED').length,
    edgeCount,
    partitionDetected: false,
  });
}

export function collectRelayHealthReports(mesh: NexusRelayMesh, nowIso: string) {
  return Object.freeze(mesh.list().map((node) => node.healthReport(nowIso)));
}