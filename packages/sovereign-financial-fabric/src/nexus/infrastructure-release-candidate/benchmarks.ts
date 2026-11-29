import { performance } from 'node:perf_hooks';

import { runNexusRelayFabricBenchmark, type BenchmarkReport as ReplicationBenchmarkReport } from '../message-replication/benchmarks.ts';
import { intentCommitmentId, buildIntentCommitmentMaterial } from '../proof-of-economic-intent/commitment.ts';
import { PEI_GOLDEN_VECTOR } from '../proof-of-economic-intent/vectors.ts';

export type NexusRcBenchmarkReport = {
  readonly schemaVersion: 'sunrey.nexus.rc-benchmarks.v1';
  readonly measured: true;
  readonly replication: ReplicationBenchmarkReport;
  readonly peiVerificationThroughputPerSecond: number;
  readonly economicMessageProcessingSamples: number;
  readonly targetConcurrentClients: number;
  readonly attemptedConcurrentClients: number;
  readonly constraints: readonly string[];
};

const DEFAULT_TARGET_CLIENTS = 10_000;
const DEFAULT_CAP_WHEN_SLOW_MS = 2_000;

export function runNexusReleaseCandidateBenchmarks(options?: {
  readonly targetConcurrentClients?: number;
}): NexusRcBenchmarkReport {
  const target = options?.targetConcurrentClients ?? DEFAULT_TARGET_CLIENTS;
  const probe = runNexusRelayFabricBenchmark(100);
  const p95 = probe.sameRegionDeliveryP95Ms ?? 0;
  const attempt =
    p95 > DEFAULT_CAP_WHEN_SLOW_MS && target > 1_000
      ? Math.min(target, 2_000)
      : target;

  const replication = runNexusRelayFabricBenchmark(attempt);

  const peiIterations = 2_000;
  const t0 = performance.now();
  for (let i = 0; i < peiIterations; i += 1) {
    void intentCommitmentId(
      buildIntentCommitmentMaterial({
        domainId: PEI_GOLDEN_VECTOR.domainId,
        economicMessageRef: `${PEI_GOLDEN_VECTOR.economicMessageRef}:${i}`,
        economicPayloadCommitment: PEI_GOLDEN_VECTOR.economicPayloadCommitment,
        originatingIdentityRef: PEI_GOLDEN_VECTOR.originatingIdentityRef,
        controllingPrincipalRef: PEI_GOLDEN_VECTOR.controllingPrincipalRef,
        mandateRef: PEI_GOLDEN_VECTOR.mandateRef,
        mandateVersion: PEI_GOLDEN_VECTOR.mandateVersion,
        policyCommitment: PEI_GOLDEN_VECTOR.policyCommitment,
        intendedCounterpartyRef: PEI_GOLDEN_VECTOR.intendedCounterpartyRef,
        permittedAudience: PEI_GOLDEN_VECTOR.permittedAudience,
        economicTerms: PEI_GOLDEN_VECTOR.economicTerms,
        replay: PEI_GOLDEN_VECTOR.replay,
        notBefore: PEI_GOLDEN_VECTOR.notBefore,
      }),
    );
  }
  const t1 = performance.now();
  const peiPerSecond = (peiIterations / (t1 - t0)) * 1000;

  return Object.freeze({
    schemaVersion: 'sunrey.nexus.rc-benchmarks.v1',
    measured: true,
    replication,
    peiVerificationThroughputPerSecond: Math.round(peiPerSecond * 100) / 100,
    economicMessageProcessingSamples: attempt,
    targetConcurrentClients: target,
    attemptedConcurrentClients: attempt,
    constraints: Object.freeze([
      ...replication.constraints,
      'PEI verification benchmark uses in-process simulation credentials only.',
      attempt < target
        ? `Concurrent client target ${target} reduced to ${attempt} after probe p95 ${p95.toFixed(2)}ms.`
        : `Attempted full ${target} concurrent simulated clients.`,
    ]),
  });
}