import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { buildPrismSff3019To030QualificationReport } from '../prism/treasury-exposure/qualification.ts';

export type IntegrationAuditRow = {
  readonly chunk: string;
  readonly family: 'ATLAS' | 'PRISM' | 'NEXUS';
  readonly title: string;
  readonly implementationStatus: 'IMPLEMENTED' | 'PARTIAL' | 'NOT_DECLARED';
  readonly runtimeIntegration: boolean;
  readonly duplicateAuthorityRisk: boolean;
  readonly unresolvedDependencies: readonly string[];
};

const ATLAS_CHUNKS: readonly { chunk: string; title: string; owner: string; testPrefix: string }[] = Object.freeze([
  Object.freeze({ chunk: 'SFF3-005', title: 'ATLAS institutional gateway', owner: 'packages/treasury/src/atlas', testPrefix: 'sff3-005' }),
  Object.freeze({ chunk: 'SFF3-008', title: 'ATLAS institutional state', owner: 'packages/treasury/src/atlas', testPrefix: 'sff3-008' }),
  Object.freeze({ chunk: 'SFF3-009', title: 'ATLAS evidence-gated spendability', owner: 'packages/treasury/src/atlas', testPrefix: 'sff3-009' }),
  Object.freeze({ chunk: 'SFF3-010', title: 'ATLAS institutional monetary policy compiler', owner: 'packages/kernel/src/policy/institutional-impc', testPrefix: 'sff3-010' }),
  Object.freeze({ chunk: 'SFF3-011', title: 'ATLAS MDCS', owner: 'packages/sunrey-chain/src/atlas', testPrefix: 'sff3-011' }),
  Object.freeze({ chunk: 'SFF3-012', title: 'ATLAS settlement certificate', owner: 'packages/sunrey-chain/src/atlas', testPrefix: 'sff3-012' }),
  Object.freeze({ chunk: 'SFF3-013', title: 'ATLAS reconciliation mesh', owner: 'packages/sunrey-chain/src/atlas/reconciliation-mesh', testPrefix: 'sff3-013' }),
  Object.freeze({ chunk: 'SFF3-014', title: 'ATLAS settlement resilience', owner: 'packages/payments/src/atlas/settlement-resilience', testPrefix: 'sff3-014' }),
  Object.freeze({ chunk: 'SFF3-015', title: 'ATLAS agent financial firewall', owner: 'packages/sunrey-chain/src/atlas', testPrefix: 'sff3-015' }),
  Object.freeze({ chunk: 'SFF3-016', title: 'ATLAS Helios predictive treasury', owner: 'packages/platform/src/helios', testPrefix: 'sff3-016' }),
  Object.freeze({ chunk: 'SFF3-051', title: 'ATLAS Helios institutional financial intelligence', owner: 'packages/platform/src/helios/institutional-intelligence', testPrefix: 'sff3-051' }),
  Object.freeze({ chunk: 'SFF3-017', title: 'ATLAS programmable deposit gateway', owner: 'packages/sunrey-chain/src/atlas', testPrefix: 'sff3-017' }),
  Object.freeze({ chunk: 'SFF3-018', title: 'ATLAS institutional release candidate', owner: 'packages/treasury/src/atlas/release-candidate', testPrefix: 'sff3-018' }),
]);

const NEXUS_THROUGH_040: readonly { chunk: string; title: string; testPrefix: string }[] = Object.freeze([
  Object.freeze({ chunk: 'SFF3-034', title: 'NEXUS sovereign economic identity', testPrefix: 'sff3-034' }),
  Object.freeze({ chunk: 'SFF3-035', title: 'NEXUS relay fabric', testPrefix: 'sff3-035' }),
  Object.freeze({ chunk: 'SFF3-036', title: 'NEXUS E2E encryption', testPrefix: 'sff3-036' }),
  Object.freeze({ chunk: 'SFF3-037', title: 'NEXUS sovereign inbox', testPrefix: 'sff3-037' }),
  Object.freeze({ chunk: 'SFF3-038', title: 'NEXUS message replication', testPrefix: 'sff3-038' }),
  Object.freeze({ chunk: 'SFF3-039', title: 'NEXUS economic message protocol', testPrefix: 'sff3-039' }),
  Object.freeze({ chunk: 'SFF3-040', title: 'NEXUS proof of economic intent', testPrefix: 'sff3-040' }),
]);

const NEXUS_041_048: readonly { chunk: string; title: string }[] = Object.freeze([
  Object.freeze({ chunk: 'SFF3-041', title: 'NEXUS work package (not declared on main)' }),
  Object.freeze({ chunk: 'SFF3-042', title: 'NEXUS work package (not declared on main)' }),
  Object.freeze({ chunk: 'SFF3-043', title: 'NEXUS work package (not declared on main)' }),
  Object.freeze({ chunk: 'SFF3-044', title: 'NEXUS work package (not declared on main)' }),
  Object.freeze({ chunk: 'SFF3-045', title: 'NEXUS work package (not declared on main)' }),
  Object.freeze({ chunk: 'SFF3-046', title: 'NEXUS work package (not declared on main)' }),
  Object.freeze({ chunk: 'SFF3-047', title: 'NEXUS work package (not declared on main)' }),
  Object.freeze({ chunk: 'SFF3-048', title: 'NEXUS work package (not declared on main)' }),
]);

function testsFor(repoRoot: string, prefix: string): boolean {
  const testsDir = join(repoRoot, 'tests');
  if (!existsSync(testsDir)) {
    return false;
  }
  return readdirSync(testsDir).some((name) => name.includes(prefix) && name.endsWith('.test.ts'));
}

function chunkDeclared(repoRoot: string, chunk: string): boolean {
  const dir = join(repoRoot, 'docs/architecture/chunks');
  if (!existsSync(dir)) {
    return false;
  }
  return readdirSync(dir).some((f) => f.toLowerCase().includes(chunk.toLowerCase().replace('SFF3-', 'sff3-')));
}

function rowStatus(declared: boolean, ownerExists: boolean, tests: boolean): IntegrationAuditRow['implementationStatus'] {
  if (declared && ownerExists && tests) {
    return 'IMPLEMENTED';
  }
  if (declared || tests || ownerExists) {
    return 'PARTIAL';
  }
  return 'NOT_DECLARED';
}

export type AtlasPrismTruthAudit = {
  readonly schemaVersion: 'sff3-atlas-prism-truth-audit-v1';
  readonly atlasRows: readonly IntegrationAuditRow[];
  readonly prismRows: readonly IntegrationAuditRow[];
  readonly nexusRows: readonly IntegrationAuditRow[];
  readonly integrationFindings: readonly {
    readonly category: string;
    readonly severity: 'MATERIAL' | 'INFORMATIONAL';
    readonly resolution: string;
  }[];
  readonly sff3049: IntegrationAuditRow;
};

export function buildAtlasPrismIntegrationTruthAudit(repoRoot: string): AtlasPrismTruthAudit {
  const prismQual = buildPrismSff3019To030QualificationReport(repoRoot);
  const prismRows: IntegrationAuditRow[] = prismQual.rows.map((row) =>
    Object.freeze({
      chunk: row.chunk,
      family: 'PRISM' as const,
      title: row.title,
      implementationStatus: row.status,
      runtimeIntegration: row.runtimeIntegration,
      duplicateAuthorityRisk: false,
      unresolvedDependencies: Object.freeze(
        row.status === 'IMPLEMENTED' ? ['Live provider certification'] : ['Chunk qualification on main'],
      ),
    }),
  );

  const atlasRows: IntegrationAuditRow[] = [];
  for (const spec of ATLAS_CHUNKS) {
    const declared = chunkDeclared(repoRoot, spec.chunk);
    const ownerExists = existsSync(join(repoRoot, spec.owner));
    const testCoverage = testsFor(repoRoot, spec.testPrefix);
    atlasRows.push(
      Object.freeze({
        chunk: spec.chunk,
        family: 'ATLAS',
        title: spec.title,
        implementationStatus: rowStatus(declared, ownerExists, testCoverage),
        runtimeIntegration: ownerExists,
        duplicateAuthorityRisk: false,
        unresolvedDependencies: Object.freeze(['PostgreSQL institutional persistence beyond simulator snapshots']),
      }),
    );
  }

  const nexusRows: IntegrationAuditRow[] = [];
  for (const spec of NEXUS_THROUGH_040) {
    const declared = chunkDeclared(repoRoot, spec.chunk);
    const testCoverage = testsFor(repoRoot, spec.testPrefix);
    nexusRows.push(
      Object.freeze({
        chunk: spec.chunk,
        family: 'NEXUS',
        title: spec.title,
        implementationStatus: rowStatus(declared, testCoverage, testCoverage),
        runtimeIntegration: testCoverage,
        duplicateAuthorityRisk: false,
        unresolvedDependencies: Object.freeze(['Not in ATLAS-PRISM settlement critical path for SFF3-049']),
      }),
    );
  }
  for (const spec of NEXUS_041_048) {
    nexusRows.push(
      Object.freeze({
        chunk: spec.chunk,
        family: 'NEXUS',
        title: spec.title,
        implementationStatus: 'NOT_DECLARED',
        runtimeIntegration: false,
        duplicateAuthorityRisk: false,
        unresolvedDependencies: Object.freeze(['Awaiting future NEXUS work package merge']),
      }),
    );
  }

  const ownerPath = 'packages/payments/src/atlas-prism-institutional-release-candidate';
  const sff3049: IntegrationAuditRow = Object.freeze({
    chunk: 'SFF3-049',
    family: 'ATLAS',
    title: 'ATLAS-PRISM unified institutional banking and settlement integration',
    implementationStatus: existsSync(join(repoRoot, ownerPath)) ? 'IMPLEMENTED' : 'PARTIAL',
    runtimeIntegration: existsSync(join(repoRoot, ownerPath)),
    duplicateAuthorityRisk: false,
    unresolvedDependencies: Object.freeze([
      'Production PostgreSQL for unified reservation store',
      'Counsel-confirmed corridor activation',
      'Live regulated provider certification',
      'Independent security review',
    ]),
  });

  const integrationFindings = Object.freeze([
    Object.freeze({
      category: 'DUPLICATE_SETTLEMENT_ENGINE',
      severity: 'INFORMATIONAL' as const,
      resolution: 'No packages/settlement-engine-v2; ATLAS conditional settlement and PRISM ESC compose through SFF3-049 orchestrator.',
    }),
    Object.freeze({
      category: 'RECOVERY_WORKER_COLLISION',
      severity: 'MATERIAL' as const,
      resolution: 'Canonical recovery ownership record prevents independent ATLAS/PRISM resubmission in demonstration D.',
    }),
    Object.freeze({
      category: 'NEXUS_041_048',
      severity: 'INFORMATIONAL' as const,
      resolution: 'Truth audit marks SFF3-041..048 NOT_DECLARED; integration does not assume merged NEXUS extensions beyond SFF3-040.',
    }),
    Object.freeze({
      category: 'LEDGER_TWIN_AUTHORITY',
      severity: 'MATERIAL' as const,
      resolution: 'Payment routing consumes verified evidence; Ledger Twin does not independently authorize spend.',
    }),
  ]);

  return Object.freeze({
    schemaVersion: 'sff3-atlas-prism-truth-audit-v1',
    atlasRows: Object.freeze(atlasRows),
    prismRows: Object.freeze(prismRows),
    nexusRows: Object.freeze(nexusRows),
    integrationFindings,
    sff3049,
  });
}