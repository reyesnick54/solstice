import { execSync } from 'node:child_process';

import { PRISM_INFRASTRUCTURE_RC_CAPABILITY, PRISM_INFRASTRUCTURE_RC_POSTURE } from './constants.ts';
import { buildPrismWorkPackageTruthAudit } from './truth-audit.ts';

export type PrismReadinessCategory =
  | 'IMPLEMENTED_COMPONENT'
  | 'INTEGRATED_COMPONENT'
  | 'RUNTIME_VERIFIED'
  | 'SIMULATION_ONLY'
  | 'EXTERNAL_PROVIDER_CERTIFICATION'
  | 'REGULATORY_DEPENDENCY'
  | 'SECURITY_REVIEW_REQUIRED'
  | 'ENGINEERING_DEFECT';

export type PrismReadinessEntry = {
  readonly item: string;
  readonly category: PrismReadinessCategory;
  readonly notes: string;
};

export type PrismInfrastructureReleaseCandidateReadinessReport = {
  readonly schemaVersion: typeof PRISM_INFRASTRUCTURE_RC_CAPABILITY.schemaVersion;
  readonly capabilityId: typeof PRISM_INFRASTRUCTURE_RC_CAPABILITY.capabilityId;
  readonly reference: 'SFF3-033';
  readonly releaseSha: string;
  readonly generatedAt: string;
  readonly productionActivated: false;
  readonly liveConnectivityEnabled: boolean;
  readonly readyForProductionExecution: false;
  readonly entries: readonly PrismReadinessEntry[];
  readonly unresolvedLimitations: readonly string[];
  readonly futureProductionActivationRequirements: readonly string[];
  readonly truthAuditSummary: {
    readonly implementedChunks: number;
    readonly partialChunks: number;
    readonly notDeclaredChunks: number;
  };
};

export function resolveRepositoryReleaseSha(repoRoot: string): string {
  try {
    return execSync('git rev-parse HEAD', { cwd: repoRoot, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

export function buildPrismInfrastructureReleaseCandidateReadinessReport(
  repoRoot: string,
  releaseSha?: string,
): PrismInfrastructureReleaseCandidateReadinessReport {
  const audit = buildPrismWorkPackageTruthAudit(repoRoot);
  const allRows = [...audit.sff3019To030.rows];
  const implemented = allRows.filter((r) => r.status === 'IMPLEMENTED').length;
  const partial = allRows.filter((r) => r.status === 'PARTIAL').length;
  const notDeclared = allRows.filter((r) => r.status === 'NOT_DECLARED').length;

  const entries: PrismReadinessEntry[] = [
    {
      item: 'Withdrawal orchestration and RefundAndReturnInstruction',
      category: 'RUNTIME_VERIFIED',
      notes: 'packages/payments/src/prism-infrastructure-release-candidate — simulation qualification.',
    },
    {
      item: 'ATLAS settlement exception integration',
      category: 'INTEGRATED_COMPONENT',
      notes: 'packages/payments/src/atlas/settlement-resilience composed in sandbox e2e.',
    },
    {
      item: 'PRISM liquidity stress engine',
      category: 'INTEGRATED_COMPONENT',
      notes: 'packages/payments/src/prism/treasury-exposure — provider and withdrawal stress scenarios.',
    },
    {
      item: 'Operational recovery dashboard',
      category: 'IMPLEMENTED_COMPONENT',
      notes: 'In-memory durable snapshot with restore for service restart rehearsal.',
    },
    {
      item: 'Live regulated rails',
      category: 'EXTERNAL_PROVIDER_CERTIFICATION',
      notes: 'All rails remain simulation adapters; LIVE_* flags stay false.',
    },
    {
      item: 'Regulatory corridor activation',
      category: 'REGULATORY_DEPENDENCY',
      notes: 'RESEARCH_REQUIRED corridors remain disabled; not claimed by this RC.',
    },
    {
      item: 'Independent security review',
      category: 'SECURITY_REVIEW_REQUIRED',
      notes: 'Engineering qualification only; external audit not performed in-repo.',
    },
    {
      item: 'SFF3-024..026, SFF3-029, SFF3-031..032',
      category: 'ENGINEERING_DEFECT',
      notes: 'Truth audit marks undeclared or partial packages; not silently assumed integrated.',
    },
  ];

  return Object.freeze({
    schemaVersion: PRISM_INFRASTRUCTURE_RC_CAPABILITY.schemaVersion,
    capabilityId: PRISM_INFRASTRUCTURE_RC_CAPABILITY.capabilityId,
    reference: 'SFF3-033',
    releaseSha: releaseSha ?? resolveRepositoryReleaseSha(repoRoot),
    generatedAt: new Date().toISOString(),
    productionActivated: false,
    liveConnectivityEnabled: PRISM_INFRASTRUCTURE_RC_POSTURE.livePaymentsEnabled,
    readyForProductionExecution: false,
    entries: Object.freeze(entries),
    unresolvedLimitations: Object.freeze([
      'Chunks SFF3-024 through SFF3-026 and SFF3-029 remain undeclared on main',
      'SFF3-031 and SFF3-032 have no canonical owners',
      'PostgreSQL-backed recovery persistence not qualified in this RC',
      'Production provider certification and counsel confirmation outstanding',
    ]),
    futureProductionActivationRequirements: Object.freeze([
      'Complete external provider certification per Chunk 151 production-candidate profiles',
      'Kernel and counsel CONFIRMED_BY_COUNSEL for target corridors',
      'Independent security review with remediation closure',
      'LIVE_* flags remain off until explicit production authorization ceremony',
      'Durable outbox and operation store PostgreSQL qualification',
    ]),
    truthAuditSummary: Object.freeze({
      implementedChunks: implemented + (audit.sff3033.implementationStatus === 'IMPLEMENTED' ? 1 : 0),
      partialChunks: partial + audit.extensions.filter((e) => e.implementationStatus === 'PARTIAL').length,
      notDeclaredChunks: notDeclared + audit.extensions.filter((e) => e.implementationStatus === 'NOT_DECLARED').length,
    }),
  });
}