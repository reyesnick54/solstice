import { execSync } from 'node:child_process';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '@solstice/config';

import { buildInfrastructureAudit } from './infrastructure-audit.ts';
import { auditDurableFinancialWorkflows } from './durable-workflow-audit.ts';
import { qualifyBackupAndDisasterRecovery } from './backup-qualification.ts';
import { buildInfrastructureDependencyGraph } from './dependency-graph.ts';
import { runSandboxChaosSuite, type SandboxChaosSuiteReport } from './chaos-sandbox.ts';
import {
  runIntegratedRecoveryExercises,
  type IntegratedRecoveryExerciseReport,
} from './integrated-scenarios.ts';
import {
  SFF3_058_REFERENCE,
  SFF3_RESILIENCE_DISASTER_RECOVERY_CAPABILITY,
  SFF3_RESILIENCE_POSTURE,
} from './constants.ts';
import { SFF3_RECOVERY_OBJECTIVES } from './recovery-objectives.ts';
import { SFF3_SERVICE_CRITICALITY_REGISTRY } from './service-criticality-registry.ts';
import { emptyResilienceMetrics, mergeResilienceMetrics, resilienceMetricsPassGate } from './operational-metrics.ts';

export type DelegatedChaosSuiteResults = {
  readonly atlasSettlementAllPassed?: boolean;
  readonly crossRailAllPassed?: boolean;
  readonly blockchainSyncOk?: boolean;
};

export type Sff3058ResilienceQualificationReport = {
  readonly reference: typeof SFF3_058_REFERENCE;
  readonly capabilityId: typeof SFF3_RESILIENCE_DISASTER_RECOVERY_CAPABILITY.capabilityId;
  readonly releaseSha: string;
  readonly generatedAt: string;
  readonly environment: typeof ENVIRONMENT;
  readonly livePaymentsEnabled: boolean;
  readonly productionActivated: false;
  readonly releaseQualificationBlocked: boolean;
  readonly infrastructure: ReturnType<typeof buildInfrastructureAudit>;
  readonly durableWorkflows: ReturnType<typeof auditDurableFinancialWorkflows>;
  readonly backupQualification: ReturnType<typeof qualifyBackupAndDisasterRecovery>;
  readonly dependencyGraph: ReturnType<typeof buildInfrastructureDependencyGraph>;
  readonly sandboxChaos: SandboxChaosSuiteReport;
  readonly integratedExercises: IntegratedRecoveryExerciseReport;
  readonly delegatedChaos: DelegatedChaosSuiteResults;
  readonly serviceCount: number;
  readonly recoveryObjectives: typeof SFF3_RECOVERY_OBJECTIVES;
  readonly metrics: ReturnType<typeof mergeResilienceMetrics>;
  readonly unresolvedLimitations: readonly string[];
  readonly posture: typeof SFF3_RESILIENCE_POSTURE;
};

export function resolveRepositoryReleaseSha(repoRoot: string): string {
  try {
    return execSync('git rev-parse HEAD', { cwd: repoRoot, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

export async function buildSff3058ResilienceQualificationReport(
  repoRoot: string,
  delegatedChaos: DelegatedChaosSuiteResults = {},
): Promise<Sff3058ResilienceQualificationReport> {
  const infrastructure = buildInfrastructureAudit(repoRoot);
  const durableWorkflows = auditDurableFinancialWorkflows(repoRoot);
  const backupQualification = qualifyBackupAndDisasterRecovery(repoRoot);
  const dependencyGraph = buildInfrastructureDependencyGraph();
  const sandboxChaos = await runSandboxChaosSuite();
  const integratedExercises = await runIntegratedRecoveryExercises();

  const delegatedOk =
    (delegatedChaos.atlasSettlementAllPassed ?? false) &&
    (delegatedChaos.crossRailAllPassed ?? false) &&
    (delegatedChaos.blockchainSyncOk ?? false);

  const criticalFailures = [
    !infrastructure.requiredPresent,
    !durableWorkflows.allVerified,
    !backupQualification.allPassed,
    !sandboxChaos.allPassed,
    !integratedExercises.allPassed,
    !delegatedOk,
  ].some(Boolean);

  const metrics = mergeResilienceMetrics(emptyResilienceMetrics(), {
    recoveredWorkflowCount: integratedExercises.scenarios.filter((s) => s.passed).length,
    failedWorkflowCount: integratedExercises.scenarios.filter((s) => !s.passed).length,
    duplicateFinancialEffects: integratedExercises.scenarios.reduce((n, s) => n + s.duplicateFinancialEffects, 0),
    backupRestorationSuccess: backupQualification.restorationDemonstrated,
  });

  const unresolvedLimitations = Object.freeze([
    'Sandbox PostgreSQL is single-primary; zero RPO is not guaranteed without operator PITR.',
    'Geographic HA is not claimed for Hetzner sandbox compose.',
    'Live provider and mainnet failure modes are fixture-simulated only.',
    'Measured RTO/RPO in registry are engineering targets until production operations record actuals.',
    ...(infrastructure.hetznerSimulationOnly === false ? ['Hetzner compose posture check failed or missing.'] : []),
  ]);

  return Object.freeze({
    reference: SFF3_058_REFERENCE,
    capabilityId: SFF3_RESILIENCE_DISASTER_RECOVERY_CAPABILITY.capabilityId,
    releaseSha: resolveRepositoryReleaseSha(repoRoot),
    generatedAt: new Date().toISOString(),
    environment: ENVIRONMENT,
    livePaymentsEnabled: LIVE_PAYMENTS_ENABLED,
    productionActivated: false,
    releaseQualificationBlocked: criticalFailures || !resilienceMetricsPassGate(metrics),
    infrastructure,
    durableWorkflows,
    backupQualification,
    dependencyGraph,
    sandboxChaos,
    integratedExercises,
    delegatedChaos,
    serviceCount: SFF3_SERVICE_CRITICALITY_REGISTRY.length,
    recoveryObjectives: SFF3_RECOVERY_OBJECTIVES,
    metrics,
    unresolvedLimitations,
    posture: SFF3_RESILIENCE_POSTURE,
  });
}