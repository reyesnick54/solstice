import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export type Sff3ImplementationClassification =
  | 'IMPLEMENTED_AND_RUNTIME_VERIFIED'
  | 'IMPLEMENTED_AND_TESTED'
  | 'IMPLEMENTED_BUT_NOT_RUNTIME_VERIFIED'
  | 'PARTIALLY_IMPLEMENTED'
  | 'SIMULATION_ONLY'
  | 'SPECIFICATION_ONLY'
  | 'BLOCKED'
  | 'NOT_IMPLEMENTED';

export type Sff3WorkPackageRow = {
  readonly chunk: string;
  readonly title: string;
  readonly family: 'FOUNDATION' | 'ATLAS' | 'PRISM' | 'NEXUS' | 'INTEGRATION';
  readonly classification: Sff3ImplementationClassification;
  readonly chunkDeclared: boolean;
  readonly acceptanceTestPresent: boolean;
  readonly constitutionTestPresent: boolean;
  readonly packageTestPresent: boolean;
  readonly evidence: readonly string[];
  readonly notes: string;
};

const WORK_PACKAGES: readonly {
  readonly chunk: string;
  readonly title: string;
  readonly family: Sff3WorkPackageRow['family'];
  readonly testPrefix?: string;
  readonly packageOwner?: string;
  readonly runtimeVerified?: boolean;
}[] = Object.freeze([
  { chunk: 'SFF3-001', title: 'Repository baseline audit', family: 'FOUNDATION' },
  { chunk: 'SFF3-002', title: 'Sovereign financial fabric constitution', family: 'FOUNDATION', testPrefix: 'chunk-sff3-constitution' },
  { chunk: 'SFF3-003', title: 'Closed native-asset economic constitution', family: 'FOUNDATION', testPrefix: 'sff3-003' },
  { chunk: 'SFF3-004', title: 'Shared protocol foundations', family: 'FOUNDATION' },
  {
    chunk: 'SFF3-005',
    title: 'ATLAS institutional integration gateway',
    family: 'ATLAS',
    packageOwner: 'packages/treasury/src/atlas',
  },
  { chunk: 'SFF3-006', title: 'ATLAS ISO 20022 messaging', family: 'ATLAS' },
  {
    chunk: 'SFF3-007',
    title: 'ATLAS cryptographic ledger twin',
    family: 'ATLAS',
    packageOwner: 'packages/treasury/src/atlas',
  },
  { chunk: 'SFF3-008', title: 'ATLAS institutional state', family: 'ATLAS', testPrefix: 'sff3-008' },
  { chunk: 'SFF3-009', title: 'ATLAS evidence-gated spendability', family: 'ATLAS', testPrefix: 'sff3-009' },
  { chunk: 'SFF3-010', title: 'ATLAS institutional monetary policy compiler', family: 'ATLAS', testPrefix: 'sff3-010' },
  { chunk: 'SFF3-011', title: 'ATLAS multi-domain settlement certificates', family: 'ATLAS', testPrefix: 'sff3-011' },
  { chunk: 'SFF3-012', title: 'ATLAS settlement certificate', family: 'ATLAS', testPrefix: 'sff3-012' },
  {
    chunk: 'SFF3-013',
    title: 'ATLAS reconciliation mesh',
    family: 'ATLAS',
    packageOwner: 'packages/sunrey-chain/src/atlas/reconciliation-mesh',
  },
  { chunk: 'SFF3-014', title: 'ATLAS settlement resilience', family: 'ATLAS', testPrefix: 'sff3-014' },
  { chunk: 'SFF3-015', title: 'ATLAS agent financial firewall', family: 'ATLAS', testPrefix: 'sff3-015' },
  { chunk: 'SFF3-016', title: 'ATLAS Helios predictive treasury', family: 'ATLAS', testPrefix: 'sff3-016' },
  { chunk: 'SFF3-017', title: 'ATLAS programmable deposit gateway', family: 'ATLAS', testPrefix: 'sff3-017' },
  {
    chunk: 'SFF3-018',
    title: 'ATLAS institutional release candidate',
    family: 'ATLAS',
    testPrefix: 'sff3-018',
    packageOwner: 'packages/treasury/src/atlas/release-candidate',
    runtimeVerified: true,
  },
  { chunk: 'SFF3-019', title: 'PRISM sovereign asset firewall', family: 'PRISM', testPrefix: 'sff3-019' },
  { chunk: 'SFF3-020', title: 'PRISM universal financial rail', family: 'PRISM', testPrefix: 'sff3-020' },
  { chunk: 'SFF3-021', title: 'PRISM external stablecoin settlement', family: 'PRISM', testPrefix: 'sff3-021' },
  { chunk: 'SFF3-022', title: 'PRISM economic settlement capsule', family: 'PRISM', testPrefix: 'sff3-022' },
  { chunk: 'SFF3-023', title: 'PRISM route optimizer', family: 'PRISM', testPrefix: 'sff3-023' },
  { chunk: 'SFF3-024', title: 'PRISM native asset fiat on-ramp', family: 'PRISM', testPrefix: 'sff3-024' },
  { chunk: 'SFF3-025', title: 'PRISM native asset fiat off-ramp', family: 'PRISM', testPrefix: 'sff3-025' },
  { chunk: 'SFF3-026', title: 'PRISM executable quotations', family: 'PRISM', testPrefix: 'sff3-026' },
  { chunk: 'SFF3-027', title: 'PRISM native custody settlement', family: 'PRISM', testPrefix: 'sff3-027' },
  { chunk: 'SFF3-028', title: 'PRISM cross-rail settlement', family: 'PRISM', testPrefix: 'sff3-028' },
  { chunk: 'SFF3-029', title: 'PRISM native liquidity', family: 'PRISM', testPrefix: 'sff3-029' },
  { chunk: 'SFF3-030', title: 'PRISM treasury liquidity stress', family: 'PRISM', testPrefix: 'sff3-030' },
  { chunk: 'SFF3-031', title: 'PRISM merchant economic translation', family: 'PRISM', testPrefix: 'sff3-031' },
  { chunk: 'SFF3-032', title: 'PRISM international payments', family: 'PRISM', testPrefix: 'sff3-032' },
  {
    chunk: 'SFF3-033',
    title: 'PRISM infrastructure release candidate',
    family: 'PRISM',
    testPrefix: 'sff3-033',
    packageOwner: 'packages/payments/src/prism-infrastructure-release-candidate',
    runtimeVerified: true,
  },
  { chunk: 'SFF3-034', title: 'NEXUS sovereign economic identity', family: 'NEXUS', testPrefix: 'sff3-034' },
  { chunk: 'SFF3-035', title: 'NEXUS relay fabric', family: 'NEXUS', testPrefix: 'sff3-035' },
  { chunk: 'SFF3-036', title: 'NEXUS E2E encryption', family: 'NEXUS', testPrefix: 'sff3-036' },
  {
    chunk: 'SFF3-037',
    title: 'NEXUS sovereign inbox',
    family: 'NEXUS',
    packageOwner: 'packages/sovereign-financial-fabric/src/nexus/sovereign-inbox',
  },
  { chunk: 'SFF3-038', title: 'NEXUS message replication', family: 'NEXUS', testPrefix: 'sff3-038' },
  { chunk: 'SFF3-039', title: 'NEXUS economic message protocol', family: 'NEXUS', testPrefix: 'sff3-039' },
  { chunk: 'SFF3-040', title: 'NEXUS proof of economic intent', family: 'NEXUS', testPrefix: 'sff3-040' },
  { chunk: 'SFF3-041', title: 'NEXUS economic communication firewall', family: 'NEXUS', testPrefix: 'sff3-041' },
  { chunk: 'SFF3-042', title: 'NEXUS commercial documents', family: 'NEXUS', testPrefix: 'sff3-042' },
  { chunk: 'SFF3-043', title: 'NEXUS verified economic receipt', family: 'NEXUS', testPrefix: 'sff3-043' },
  { chunk: 'SFF3-044', title: 'NEXUS agent negotiation', family: 'NEXUS', testPrefix: 'sff3-044' },
  { chunk: 'SFF3-045', title: 'NEXUS machine economic communications', family: 'NEXUS', testPrefix: 'sff3-045' },
  { chunk: 'SFF3-046', title: 'NEXUS productive capacity protocol', family: 'NEXUS', testPrefix: 'sff3-046' },
  { chunk: 'SFF3-047', title: 'NEXUS verified delivery', family: 'NEXUS', testPrefix: 'sff3-047' },
  {
    chunk: 'SFF3-048',
    title: 'NEXUS infrastructure release candidate',
    family: 'NEXUS',
    testPrefix: 'sff3-048',
    packageOwner: 'packages/sovereign-financial-fabric/src/nexus/infrastructure-release-candidate',
    runtimeVerified: true,
  },
  {
    chunk: 'SFF3-049',
    title: 'ATLAS-PRISM institutional integration',
    family: 'INTEGRATION',
    testPrefix: 'sff3-049',
    packageOwner: 'packages/payments/src/atlas-prism-institutional-release-candidate',
    runtimeVerified: true,
  },
  {
    chunk: 'SFF3-050',
    title: 'NEXUS-PRISM economic messaging payment',
    family: 'INTEGRATION',
    testPrefix: 'sff3-050',
    packageOwner: 'packages/sovereign-financial-fabric/src/nexus/economic-messaging-payment-integration',
    runtimeVerified: true,
  },
]);

function chunkDeclared(repoRoot: string, chunk: string): boolean {
  const dir = join(repoRoot, 'docs/architecture/chunks');
  if (!existsSync(dir)) return false;
  const needle = chunk.toLowerCase().replace('sff3-', 'sff3-');
  return readdirSync(dir).some((f) => f.toLowerCase().includes(needle));
}

function acceptanceTest(repoRoot: string, prefix: string): boolean {
  const dir = join(repoRoot, 'tests');
  if (!existsSync(dir)) return false;
  return readdirSync(dir).some((f) => f.includes(prefix) && f.endsWith('.test.ts'));
}

function constitutionTest(repoRoot: string, chunk: string, altPrefix?: string): boolean {
  const linter = join(repoRoot, 'tools/architectural-linter/src');
  if (!existsSync(linter)) return false;
  const slug = chunk.toLowerCase();
  const files = readdirSync(linter);
  if (files.some((f) => f.includes(slug) && f.endsWith('.test.ts'))) return true;
  if (altPrefix && files.some((f) => f.includes(altPrefix) && f.endsWith('.test.ts'))) return true;
  return false;
}

function operationsDoc(repoRoot: string, chunk: string): boolean {
  const dir = join(repoRoot, 'docs/operations');
  if (!existsSync(dir)) return false;
  const slug = chunk.toLowerCase();
  return readdirSync(dir).some((f) => f.includes(slug));
}

function paymentsDoc(repoRoot: string, chunk: string): boolean {
  const dir = join(repoRoot, 'docs/payments');
  if (!existsSync(dir)) return false;
  const slug = chunk.toLowerCase();
  return readdirSync(dir).some((f) => f.includes(slug));
}

function architectureDoc(repoRoot: string, chunk: string): boolean {
  const dir = join(repoRoot, 'docs/architecture');
  if (!existsSync(dir)) return false;
  const slug = chunk.toLowerCase();
  return readdirSync(dir).some((f) => f.includes(slug));
}

function engineeringEvidence(repoRoot: string, chunk: string): boolean {
  return operationsDoc(repoRoot, chunk) || paymentsDoc(repoRoot, chunk) || architectureDoc(repoRoot, chunk);
}

function packageTests(repoRoot: string, owner?: string): boolean {
  if (!owner) return false;
  const dir = join(repoRoot, owner);
  if (!existsSync(dir)) return false;
  return readdirSync(dir).some((f) => f.endsWith('.test.ts'));
}

function classify(
  repoRoot: string,
  wp: (typeof WORK_PACKAGES)[number],
  declared: boolean,
  acceptance: boolean,
  constitution: boolean,
  pkgTest: boolean,
): Sff3ImplementationClassification {
  if (wp.chunk === 'SFF3-001') {
    return 'SPECIFICATION_ONLY';
  }
  if (wp.chunk === 'SFF3-004' && declared && !acceptance) {
    return 'IMPLEMENTED_BUT_NOT_RUNTIME_VERIFIED';
  }
  if (wp.chunk === 'SFF3-005' || wp.chunk === 'SFF3-006' || wp.chunk === 'SFF3-007' || wp.chunk === 'SFF3-013') {
    if (!acceptance && (constitution || engineeringEvidence(repoRoot, wp.chunk))) return 'SIMULATION_ONLY';
    if (!acceptance) return 'PARTIALLY_IMPLEMENTED';
  }
  if (wp.runtimeVerified && acceptance) {
    return 'IMPLEMENTED_AND_RUNTIME_VERIFIED';
  }
  if (acceptance || (pkgTest && declared)) {
    return constitution ? 'IMPLEMENTED_AND_TESTED' : 'IMPLEMENTED_BUT_NOT_RUNTIME_VERIFIED';
  }
  if (constitution && declared) {
    return 'IMPLEMENTED_BUT_NOT_RUNTIME_VERIFIED';
  }
  if (declared || constitution || engineeringEvidence(repoRoot, wp.chunk)) {
    return declared ? 'PARTIALLY_IMPLEMENTED' : 'SIMULATION_ONLY';
  }
  return 'NOT_IMPLEMENTED';
}

export type Sff30TruthAudit = {
  readonly schemaVersion: 'sff3-060-truth-audit-v1';
  readonly reference: 'SFF3-060';
  readonly workPackages: readonly Sff3WorkPackageRow[];
  readonly summary: {
    readonly total: number;
    readonly implementedAndTested: number;
    readonly runtimeVerified: number;
    readonly simulationOnly: number;
    readonly partialOrSpec: number;
    readonly notImplemented: number;
  };
};

export function buildSff30FinalReleaseTruthAudit(repoRoot: string): Sff30TruthAudit {
  const rows: Sff3WorkPackageRow[] = [];
  for (const wp of WORK_PACKAGES) {
    const declared = chunkDeclared(repoRoot, wp.chunk);
    const prefix = wp.testPrefix ?? wp.chunk.toLowerCase();
    const acceptance = wp.testPrefix ? acceptanceTest(repoRoot, prefix) : acceptanceTest(repoRoot, wp.chunk.toLowerCase());
    const constitution = constitutionTest(repoRoot, wp.chunk, wp.testPrefix);
    const pkgTest = packageTests(repoRoot, wp.packageOwner);
    const classification = classify(repoRoot, wp, declared, acceptance, constitution, pkgTest);
    const evidence: string[] = [];
    if (declared) evidence.push(`docs/architecture/chunks/${wp.chunk.toLowerCase()}`);
    if (acceptance) evidence.push(`tests/${prefix}*.test.ts`);
    if (constitution) evidence.push('tools/architectural-linter constitution');
    if (wp.packageOwner) evidence.push(wp.packageOwner);

    rows.push(
      Object.freeze({
        chunk: wp.chunk,
        title: wp.title,
        family: wp.family,
        classification,
        chunkDeclared: declared,
        acceptanceTestPresent: acceptance,
        constitutionTestPresent: constitution,
        packageTestPresent: pkgTest,
        evidence: Object.freeze(evidence),
        notes:
          classification === 'SIMULATION_ONLY'
            ? 'Engineering simulation; no LIVE_* connectivity.'
            : 'All activity remains simulation unless separately qualified sandbox evidence exists.',
      }),
    );
  }

  const summary = {
    total: rows.length,
    implementedAndTested: rows.filter((r) =>
      ['IMPLEMENTED_AND_TESTED', 'IMPLEMENTED_AND_RUNTIME_VERIFIED'].includes(r.classification),
    ).length,
    runtimeVerified: rows.filter((r) => r.classification === 'IMPLEMENTED_AND_RUNTIME_VERIFIED').length,
    simulationOnly: rows.filter((r) => r.classification === 'SIMULATION_ONLY').length,
    partialOrSpec: rows.filter((r) =>
      ['PARTIALLY_IMPLEMENTED', 'SPECIFICATION_ONLY', 'IMPLEMENTED_BUT_NOT_RUNTIME_VERIFIED'].includes(r.classification),
    ).length,
    notImplemented: rows.filter((r) => r.classification === 'NOT_IMPLEMENTED' || r.classification === 'BLOCKED').length,
  };

  return Object.freeze({
    schemaVersion: 'sff3-060-truth-audit-v1',
    reference: 'SFF3-060',
    workPackages: Object.freeze(rows),
    summary: Object.freeze(summary),
  });
}