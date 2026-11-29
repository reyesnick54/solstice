import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { buildPrismSff3019To030QualificationReport } from '../prism/treasury-exposure/qualification.ts';

export type PrismWorkPackageAuditRow = {
  readonly chunk: string;
  readonly title: string;
  readonly implementationStatus: 'IMPLEMENTED' | 'PARTIAL' | 'NOT_DECLARED';
  readonly runtimeIntegration: boolean;
  readonly persistence: boolean;
  readonly testCoverage: boolean;
  readonly unresolvedDependencies: readonly string[];
};

const SFF3_031_032: readonly { chunk: string; title: string; testPrefix: string; owner: string }[] = Object.freeze([
  Object.freeze({
    chunk: 'SFF3-031',
    title: 'PRISM merchant payments and settlement (undeclared)',
    testPrefix: 'sff3-031',
    owner: '',
  }),
  Object.freeze({
    chunk: 'SFF3-032',
    title: 'PRISM international payment corridor hardening (undeclared)',
    testPrefix: 'sff3-032',
    owner: '',
  }),
]);

function testsFor(repoRoot: string, prefix: string): boolean {
  const testsDir = join(repoRoot, 'tests');
  if (!existsSync(testsDir)) {
    return false;
  }
  return readdirSync(testsDir).some((name) => name.includes(prefix) && name.endsWith('.test.ts'));
}

export function buildPrismWorkPackageTruthAudit(repoRoot: string): {
  readonly schemaVersion: 'sff3-prism-truth-audit-v1';
  readonly sff3019To030: ReturnType<typeof buildPrismSff3019To030QualificationReport>;
  readonly extensions: readonly PrismWorkPackageAuditRow[];
  readonly sff3033: PrismWorkPackageAuditRow;
} {
  const sff3019To030 = buildPrismSff3019To030QualificationReport(repoRoot);
  const extensions: PrismWorkPackageAuditRow[] = [];
  for (const row of SFF3_031_032) {
    const declared = existsSync(join(repoRoot, 'docs/architecture/chunks'))
      ? readdirSync(join(repoRoot, 'docs/architecture/chunks')).some((f) =>
          f.toLowerCase().startsWith(row.chunk.toLowerCase()),
        )
      : false;
    const ownerExists = row.owner ? existsSync(join(repoRoot, row.owner)) : false;
    const testCoverage = testsFor(repoRoot, row.testPrefix);
    extensions.push(
      Object.freeze({
        chunk: row.chunk,
        title: row.title,
        implementationStatus: declared && ownerExists && testCoverage ? 'IMPLEMENTED' : declared || testCoverage ? 'PARTIAL' : 'NOT_DECLARED',
        runtimeIntegration: ownerExists,
        persistence: false,
        testCoverage,
        unresolvedDependencies: Object.freeze([
          'Chunk declaration on main',
          'Canonical owner package',
          'Persistence qualification beyond in-memory fixtures',
        ]),
      }),
    );
  }
  const ownerPath = 'packages/payments/src/prism-infrastructure-release-candidate';
  const sff3033: PrismWorkPackageAuditRow = Object.freeze({
    chunk: 'SFF3-033',
    title: 'PRISM Infrastructure Release Candidate',
    implementationStatus: existsSync(join(repoRoot, ownerPath)) ? 'IMPLEMENTED' : 'PARTIAL',
    runtimeIntegration: existsSync(join(repoRoot, ownerPath)),
    persistence: existsSync(join(repoRoot, `${ownerPath}/store.ts`)),
    testCoverage: testsFor(repoRoot, 'sff3-033'),
    unresolvedDependencies: Object.freeze([
      'Live regulated provider certification',
      'Production PostgreSQL durability for recovery store',
      'External security review',
      'Counsel-confirmed corridor activation',
    ]),
  });
  return Object.freeze({
    schemaVersion: 'sff3-prism-truth-audit-v1',
    sff3019To030,
    extensions: Object.freeze(extensions),
    sff3033,
  });
}