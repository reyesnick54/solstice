import { openMaterialFindings } from './finding-registry.ts';
import type { QualificationSuiteReport } from './types.ts';

export type ReleaseBlockEvaluation = {
  readonly releaseBlocked: boolean;
  readonly reasons: readonly string[];
  readonly openCriticalCount: number;
  readonly openHighCount: number;
  readonly failedSuites: readonly string[];
};

export function evaluateReleaseBlockingPolicy(
  suites: readonly QualificationSuiteReport[],
): ReleaseBlockEvaluation {
  const findings = openMaterialFindings();
  const critical = findings.filter((f) => f.severity === 'CRITICAL');
  const high = findings.filter((f) => f.severity === 'HIGH');
  const failedSuites = suites.filter((s) => !s.ok).map((s) => s.suiteId);
  const reasons: string[] = [];

  if (critical.length > 0) {
    reasons.push(`Unresolved CRITICAL findings: ${critical.map((f) => f.findingId).join(', ')}`);
  }
  if (failedSuites.length > 0) {
    reasons.push(`Failed adversarial suites: ${failedSuites.join(', ')}`);
  }
  for (const suite of suites) {
    const unenforced = suite.scenarios.filter((row) => !row.enforced);
    if (unenforced.length > 0) {
      reasons.push(
        `${suite.suiteId}: ${unenforced.length} scenario(s) not enforced (${unenforced
          .slice(0, 3)
          .map((r) => r.scenarioId)
          .join(', ')})`,
      );
    }
  }

  const releaseBlocked = reasons.length > 0;

  if (high.length > 0 && !releaseBlocked) {
    reasons.push(
      `HIGH findings require remediation or documented release restrictions: ${high.map((f) => f.findingId).join(', ')}`,
    );
  }

  return Object.freeze({
    releaseBlocked,
    reasons: Object.freeze(reasons),
    openCriticalCount: critical.length,
    openHighCount: high.length,
    failedSuites: Object.freeze(failedSuites),
  });
}