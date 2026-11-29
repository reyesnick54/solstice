import type { MatrixDisposition, QualificationMatrixRow } from './types.ts';
import type { NexusTargetEvaluation } from './nexus-target-evaluation.ts';

export type MatrixBuildInput = {
  readonly suiteStatuses: Readonly<Record<string, string>>;
  readonly nexusTargets: NexusTargetEvaluation | null;
  readonly financialInvariantsOk: boolean;
  readonly securityRows: readonly QualificationMatrixRow[];
  readonly environmentLimitedSuites: readonly string[];
};

function row(
  requirementId: string,
  category: string,
  description: string,
  disposition: MatrixDisposition,
  evidenceRef: string | null,
  notes: readonly string[] = [],
): QualificationMatrixRow {
  return Object.freeze({ requirementId, category, description, disposition, evidenceRef, notes });
}

function suiteDisposition(status: string | undefined): MatrixDisposition {
  if (!status) return 'NOT_TESTED';
  if (status === 'BENCHMARKED' || status === 'TARGET_MET') return 'PASSED';
  if (status === 'ENVIRONMENT_LIMITED') return 'PARTIALLY_VERIFIED';
  if (status === 'NOT_TESTED') return 'NOT_TESTED';
  return 'FAILED';
}

export function buildReleaseQualificationMatrix(input: MatrixBuildInput): readonly QualificationMatrixRow[] {
  const rows: QualificationMatrixRow[] = [];

  const api = suiteDisposition(input.suiteStatuses.api);
  const financial = suiteDisposition(input.suiteStatuses.financial);
  const atlas = suiteDisposition(input.suiteStatuses.atlas);
  const prism = suiteDisposition(input.suiteStatuses.prism);
  const nexus = suiteDisposition(input.suiteStatuses.nexus);
  const helios = suiteDisposition(input.suiteStatuses.helios);
  const blockchain = suiteDisposition(input.suiteStatuses.blockchain);
  const load = suiteDisposition(input.suiteStatuses.load);

  rows.push(
    row('PERF-API-001', 'api', 'HTTP throughput, latency, and auth overhead under sandbox load', api, 'performance/sff3/suites/api'),
    row(
      'PERF-FIN-001',
      'financial',
      'Account retrieval, balance, reservation, ledger posting, exchange and settlement paths',
      financial,
      'performance/sff3/suites/financial-ops',
    ),
    row('PERF-ATLAS-001', 'atlas', 'Institutional sync, spendability, policy, certificates, reconciliation', atlas, 'performance/sff3/suites/atlas'),
    row('PERF-PRISM-001', 'prism', 'Rail quotation, routing, ESC, liquidity contention, treasury exposure', prism, 'performance/sff3/suites/prism'),
    row('PERF-NEXUS-001', 'nexus', 'Relay delivery, replication, PEI verification, concurrent clients', nexus, 'performance/sff3/suites/nexus'),
    row('PERF-HELIOS-001', 'helios', 'Mandate compile, work-order assembly, model-call attribution split', helios, 'performance/sff3/suites/helios'),
    row(
      'PERF-CHAIN-001',
      'blockchain',
      'Qualified chain sanity and seven-validator finalized throughput (not isolated TPS claims)',
      blockchain,
      'performance/blockchain/run.ts',
    ),
    row(
      'PERF-LOAD-001',
      'load',
      'Progressive, sustained mini-soak, and burst load without integrity bypass',
      load,
      'performance/sff3/suites/load-profiles',
    ),
    row(
      'PERF-INV-001',
      'financial_integrity',
      'Kernel gating and ledger invariants remain active under measured load',
      input.financialInvariantsOk ? 'PASSED' : 'FAILED',
      'performance/sff3/lib/invariants.ts',
    ),
  );

  if (input.nexusTargets) {
    rows.push(
      row(
        'PERF-NEXUS-TGT-001',
        'nexus_targets',
        'Same-region delivery p95 below 500ms (simulation)',
        input.nexusTargets.sameRegion.disposition,
        'packages/sovereign-financial-fabric/src/nexus/message-replication/benchmarks.ts',
        [`measured=${input.nexusTargets.sameRegion.measuredMs}`],
      ),
      row(
        'PERF-NEXUS-TGT-002',
        'nexus_targets',
        'Inter-regional delivery p95 below 2s (simulation)',
        input.nexusTargets.interRegional.disposition,
        'packages/sovereign-financial-fabric/src/nexus/message-replication/benchmarks.ts',
        [`measured=${input.nexusTargets.interRegional.measuredMs}`],
      ),
      row(
        'PERF-NEXUS-TGT-003',
        'nexus_targets',
        'Replication across three failure domains where supported',
        input.nexusTargets.replication.disposition,
        'performance/sff3/suites/nexus',
      ),
      row(
        'PERF-NEXUS-TGT-004',
        'nexus_targets',
        'Progressive load toward 10,000 concurrent simulated clients',
        input.nexusTargets.concurrentClients.disposition,
        'performance/sff3/suites/nexus',
        [`attempted=${input.nexusTargets.concurrentClients.attempted}`],
      ),
      row(
        'PERF-NEXUS-TGT-005',
        'nexus_targets',
        'Continued operation after loss of one eligible relay',
        input.nexusTargets.relayLoss.disposition,
        'performance/sff3/suites/nexus',
      ),
    );
  }

  for (const sec of input.securityRows) {
    rows.push(sec);
  }

  for (const limited of input.environmentLimitedSuites) {
    rows.push(
      row(
        `ENV-LIMIT-${limited}`,
        'environment',
        `Suite ${limited} environment-limited on this host`,
        'PARTIALLY_VERIFIED',
        null,
        ['See suite notes for reproduction steps'],
      ),
    );
  }

  return Object.freeze(rows);
}

export function deriveReleaseBlockers(matrix: readonly QualificationMatrixRow[]): readonly string[] {
  const blockingPrefixes = ['PERF-INV', 'SEC-BLOCK', 'SEC-AUTH', 'SEC-CUSTODY'];
  return Object.freeze(
    matrix
      .filter((r) => r.disposition === 'FAILED' && blockingPrefixes.some((p) => r.requirementId.startsWith(p)))
      .map((r) => `${r.requirementId}: ${r.description}`),
  );
}