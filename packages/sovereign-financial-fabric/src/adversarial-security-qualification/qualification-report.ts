import { execSync } from 'node:child_process';
import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '@solstice/config';
import { SFF3_057_REFERENCE, SFF3_ADVERSARIAL_SECURITY_CAPABILITY } from './constants.ts';
import { listSecurityFindings } from './finding-registry.ts';
import { buildSff3ThreatModel } from './threat-model.ts';
import type { QualificationSuiteReport } from './types.ts';
import type { ReleaseBlockEvaluation } from './release-blocking-policy.ts';

export type Sff3AdversarialQualificationReport = {
  readonly reference: typeof SFF3_057_REFERENCE;
  readonly releaseSha: string;
  readonly generatedAt: string;
  readonly environment: typeof ENVIRONMENT;
  readonly livePaymentsEnabled: boolean;
  readonly capability: typeof SFF3_ADVERSARIAL_SECURITY_CAPABILITY;
  readonly threatModelEntries: number;
  readonly suites: readonly QualificationSuiteReport[];
  readonly releaseBlock: ReleaseBlockEvaluation;
  readonly findings: ReturnType<typeof listSecurityFindings>;
  readonly testedControls: readonly string[];
  readonly enforcedControls: readonly string[];
  readonly remainingFindings: readonly string[];
  readonly untestedAttackSurfaces: readonly string[];
  readonly requiresIndependentPenetrationTest: true;
  readonly requiresExternalPartnerQualification: readonly string[];
  readonly readyForProductionExecution: false;
  readonly replacesIndependentAudit: false;
};

export function resolveRepositoryReleaseSha(repoRoot: string): string {
  try {
    return execSync('git rev-parse HEAD', { cwd: repoRoot, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

export function buildSff3AdversarialQualificationReport(input: {
  readonly repoRoot: string;
  readonly suites: readonly QualificationSuiteReport[];
  readonly releaseBlock: ReleaseBlockEvaluation;
}): Sff3AdversarialQualificationReport {
  const findings = listSecurityFindings();
  const enforcedControls = input.suites.flatMap((suite) =>
    suite.scenarios.filter((row) => row.enforced).map((row) => `${suite.suiteId}:${row.scenarioId}`),
  );
  const testedControls = input.suites.flatMap((suite) =>
    suite.scenarios.map((row) => `${suite.suiteId}:${row.scenarioId}`),
  );

  return Object.freeze({
    reference: SFF3_057_REFERENCE,
    releaseSha: resolveRepositoryReleaseSha(input.repoRoot),
    generatedAt: new Date().toISOString(),
    environment: ENVIRONMENT,
    livePaymentsEnabled: LIVE_PAYMENTS_ENABLED,
    capability: SFF3_ADVERSARIAL_SECURITY_CAPABILITY,
    threatModelEntries: buildSff3ThreatModel().length,
    suites: input.suites,
    releaseBlock: input.releaseBlock,
    findings,
    testedControls: Object.freeze(testedControls),
    enforcedControls: Object.freeze(enforcedControls),
    remainingFindings: Object.freeze(
      findings.filter((f) => f.status === 'OPEN').map((f) => `${f.findingId} (${f.severity})`),
    ),
    untestedAttackSurfaces: Object.freeze([
      'Live banking and payment provider integrations (simulation-only in repo)',
      'Geographically distributed multi-relay Byzantine behavior',
      'Production HSM/KMS and hardware wallet ceremonies',
      'Full PostgreSQL multi-tenant penetration (external pentest scope)',
      'Mobile client compromise on end-user devices',
    ]),
    requiresIndependentPenetrationTest: true,
    requiresExternalPartnerQualification: Object.freeze([
      'Institutional correspondent banking (ATLAS live)',
      'External stablecoin issuers and custodians (PRISM live)',
      'MLS / WebRTC relay operators (NEXUS live)',
    ]),
    readyForProductionExecution: false,
    replacesIndependentAudit: false,
  });
}