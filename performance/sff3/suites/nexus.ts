import { runNexusReleaseCandidateBenchmarks } from '../../../packages/sovereign-financial-fabric/src/nexus/infrastructure-release-candidate/benchmarks.ts';
import { runNexusRelayFabricBenchmark } from '../../../packages/sovereign-financial-fabric/src/nexus/message-replication/benchmarks.ts';
import {
  evaluateNexusDeliveryTargets,
  type NexusMeasuredDelivery,
} from '../../../packages/sovereign-financial-fabric/src/sff3-performance-qualification/index.ts';
import { captureEnvironment } from '../../lib/env-metadata.ts';
import type { SuiteResult } from '../../lib/report.ts';
import type { QualificationStatus } from '../../lib/targets.ts';

function aggregateStatus(targetDispositions: readonly string[]): QualificationStatus {
  if (targetDispositions.includes('FAILED')) return 'TARGET_NOT_MET';
  if (targetDispositions.every((d) => d === 'PASSED')) return 'TARGET_MET';
  return 'BENCHMARKED';
}

export async function runNexusSuite(profile: 'ci' | 'full'): Promise<SuiteResult & { readonly nexusMeasured: NexusMeasuredDelivery }> {
  const started = Date.now();
  const maxClients = profile === 'ci' ? 250 : 10_000;
  const rc = runNexusReleaseCandidateBenchmarks({ targetConcurrentClients: maxClients });
  const relay = rc.replication;

  const nexusMeasured: NexusMeasuredDelivery = Object.freeze({
    sameRegionDeliveryP95Ms: relay.sameRegionDeliveryP95Ms,
    interRegionalDeliveryP95Ms: relay.interRegionalDeliveryP95Ms,
    concurrentClientsSimulated: rc.attemptedConcurrentClients,
    redundancyMetAfterOneRelayLoss: relay.redundancyMetAfterOneRelayLoss,
    redundancyEligibleReplicaCount: relay.redundancyTarget,
    constraints: Object.freeze([...relay.constraints, ...rc.constraints]),
  });

  const targets = evaluateNexusDeliveryTargets(nexusMeasured);
  const dispositions = [
    targets.sameRegion.disposition,
    targets.interRegional.disposition,
    targets.replication.disposition,
    targets.concurrentClients.disposition,
    targets.relayLoss.disposition,
  ];

  return {
    suite: 'nexus',
    status: aggregateStatus(dispositions),
    durationMs: Date.now() - started,
    cases: [
      {
        name: 'relay_fabric_delivery',
        sameRegionP95Ms: relay.sameRegionDeliveryP95Ms,
        interRegionalP95Ms: relay.interRegionalDeliveryP95Ms,
        status: 'BENCHMARKED',
      },
      {
        name: 'pei_verification_throughput',
        peiPerSecond: rc.peiVerificationThroughputPerSecond,
        status: 'BENCHMARKED',
      },
      {
        name: 'concurrent_clients',
        target: rc.targetConcurrentClients,
        attempted: rc.attemptedConcurrentClients,
        status: targets.concurrentClients.disposition,
      },
      {
        name: 'nexus_engineering_targets',
        targets,
        status: aggregateStatus(dispositions),
      },
    ],
    nexusMeasured,
    environment: captureEnvironment({ benchmarkTool: 'sff3-059', benchmarkToolVersion: 'nexus-suite' }),
    notes: nexusMeasured.constraints,
  };
}

export function runNexusBurstProbe(): Record<string, unknown> {
  const probe = runNexusRelayFabricBenchmark(200);
  return {
    name: 'burst_probe_200_clients',
    sameRegionP95Ms: probe.sameRegionDeliveryP95Ms,
    status: 'BENCHMARKED',
  };
}