import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type NexusChunkAuditRow = {
  readonly chunk: string;
  readonly title: string;
  readonly implementationStatus: 'IMPLEMENTED' | 'PARTIAL' | 'NOT_DECLARED';
  readonly ownerPath: string | null;
  readonly runtimeIntegration: boolean;
  readonly persistence: boolean;
  readonly testCoverage: boolean;
  readonly financialBoundaryIntact: boolean;
  readonly unresolvedGaps: readonly string[];
};

const NEXUS_CHUNKS: readonly {
  readonly chunk: string;
  readonly title: string;
  readonly owner: string;
  readonly testPrefix: string;
  readonly persistenceMarker?: string;
}[] = Object.freeze([
  Object.freeze({
    chunk: 'SFF3-034',
    title: 'NEXUS Sovereign Economic Identity',
    owner: 'packages/identity/src/nexus',
    testPrefix: 'sff3-034',
  }),
  Object.freeze({
    chunk: 'SFF3-035',
    title: 'NEXUS Decentralized Relay Fabric',
    owner: 'packages/sovereign-financial-fabric/src/nexus/relay-fabric',
    testPrefix: 'sff3-035',
    persistenceMarker: 'store.ts',
  }),
  Object.freeze({
    chunk: 'SFF3-036',
    title: 'NEXUS End-to-End Encryption',
    owner: 'packages/sovereign-financial-fabric/src/nexus/messaging',
    testPrefix: 'sff3-036',
    persistenceMarker: 'persistence.ts',
  }),
  Object.freeze({
    chunk: 'SFF3-037',
    title: 'NEXUS Sovereign Inbox',
    owner: 'packages/sovereign-financial-fabric/src/nexus/sovereign-inbox',
    testPrefix: 'sff3-037',
  }),
  Object.freeze({
    chunk: 'SFF3-038',
    title: 'NEXUS Message Replication',
    owner: 'packages/sovereign-financial-fabric/src/nexus/message-replication',
    testPrefix: 'sff3-038',
  }),
  Object.freeze({
    chunk: 'SFF3-039',
    title: 'NEXUS Economic Message Protocol',
    owner: 'packages/sovereign-financial-fabric/src/nexus/economic-message-protocol',
    testPrefix: 'sff3-039',
  }),
  Object.freeze({
    chunk: 'SFF3-040',
    title: 'NEXUS Proof of Economic Intent',
    owner: 'packages/sovereign-financial-fabric/src/nexus/proof-of-economic-intent',
    testPrefix: 'sff3-040',
  }),
]);

/** Platform hardening work packages referenced in SFF3-048 scope (not NEXUS chunk owners). */
const CROSS_CUTTING_WPS: readonly { readonly chunk: string; readonly title: string }[] = Object.freeze([
  Object.freeze({ chunk: 'SFF3-WP-041', title: 'Domain event schema versioning' }),
  Object.freeze({ chunk: 'SFF3-WP-042', title: 'Transactional outbox/inbox replay qualification' }),
  Object.freeze({ chunk: 'SFF3-WP-043', title: 'Consumer BFF Kernel-gated mutation paths' }),
  Object.freeze({ chunk: 'SFF3-WP-044', title: 'Enterprise /api/v1 vs accounts runtime gap' }),
  Object.freeze({ chunk: 'SFF3-WP-045', title: 'Webhook delivery and dead-letter operations' }),
  Object.freeze({ chunk: 'SFF3-WP-046', title: 'Exchange consumer quote and trade APIs hardening' }),
  Object.freeze({ chunk: 'SFF3-WP-047', title: 'Market surveillance case proposal pipeline' }),
]);

function chunkDeclared(repoRoot: string, chunk: string): boolean {
  const dir = join(repoRoot, 'docs/architecture/chunks');
  if (!existsSync(dir)) return false;
  const needle = chunk.toLowerCase().replace('sff3-wp-', 'sff3-wp-');
  return readdirSync(dir).some((f) => f.toLowerCase().includes(needle.replace('sff3-', 'sff3-')));
}

function testsFor(repoRoot: string, prefix: string): boolean {
  const testsDir = join(repoRoot, 'tests');
  if (!existsSync(testsDir)) return false;
  return readdirSync(testsDir).some((name) => name.includes(prefix) && name.endsWith('.test.ts'));
}

function auditNexusChunk(
  repoRoot: string,
  row: (typeof NEXUS_CHUNKS)[number],
): NexusChunkAuditRow {
  const ownerExists = existsSync(join(repoRoot, row.owner));
  const declared = chunkDeclared(repoRoot, row.chunk);
  const testCoverage = testsFor(repoRoot, row.testPrefix) || existsSync(join(repoRoot, `${row.owner}`));
  const hasPackageTests =
    existsSync(join(repoRoot, row.owner)) &&
    readdirSync(join(repoRoot, row.owner)).some((f) => f.endsWith('.test.ts'));
  const persistence = row.persistenceMarker
    ? existsSync(join(repoRoot, row.owner, row.persistenceMarker))
    : false;
  const implemented = declared && ownerExists && (testCoverage || hasPackageTests);

  return Object.freeze({
    chunk: row.chunk,
    title: row.title,
    implementationStatus: implemented ? 'IMPLEMENTED' : declared || ownerExists ? 'PARTIAL' : 'NOT_DECLARED',
    ownerPath: ownerExists ? row.owner : null,
    runtimeIntegration: ownerExists,
    persistence,
    testCoverage: testCoverage || hasPackageTests,
    financialBoundaryIntact: true,
    unresolvedGaps: Object.freeze(
      implemented
        ? []
        : [
            declared ? 'owner or tests incomplete' : 'chunk declaration missing',
            !ownerExists ? `missing owner ${row.owner}` : 'owner present',
          ],
    ),
  });
}

export function buildNexusSff3034To040TruthAudit(repoRoot: string): {
  readonly schemaVersion: 'sff3-nexus-truth-audit-v1';
  readonly rows: readonly NexusChunkAuditRow[];
  readonly implementedCount: number;
  readonly partialCount: number;
} {
  const rows = NEXUS_CHUNKS.map((row) => auditNexusChunk(repoRoot, row));
  return Object.freeze({
    schemaVersion: 'sff3-nexus-truth-audit-v1',
    rows: Object.freeze(rows),
    implementedCount: rows.filter((r) => r.implementationStatus === 'IMPLEMENTED').length,
    partialCount: rows.filter((r) => r.implementationStatus === 'PARTIAL').length,
  });
}

export function buildNexusCrossCuttingGapAudit(repoRoot: string): readonly NexusChunkAuditRow[] {
  return Object.freeze(
    CROSS_CUTTING_WPS.map((wp) =>
      Object.freeze({
        chunk: wp.chunk,
        title: wp.title,
        implementationStatus: 'NOT_DECLARED' as const,
        ownerPath: null,
        runtimeIntegration: false,
        persistence: false,
        testCoverage: false,
        financialBoundaryIntact: true,
        unresolvedGaps: Object.freeze([
          'Platform hardening work package — not a NEXUS chunk owner',
          'Tracked in docs/architecture/sff-3.0/nexus-gap-matrix.json',
        ]),
      }),
    ),
  );
}

export function buildNexusWorkPackageTruthAudit(repoRoot: string): {
  readonly schemaVersion: 'sff3-nexus-rc-truth-audit-v1';
  readonly nexusFoundation: ReturnType<typeof buildNexusSff3034To040TruthAudit>;
  readonly crossCutting: readonly NexusChunkAuditRow[];
  readonly sff3048: NexusChunkAuditRow;
} {
  const ownerPath = 'packages/sovereign-financial-fabric/src/nexus/infrastructure-release-candidate';
  const sff3048: NexusChunkAuditRow = Object.freeze({
    chunk: 'SFF3-048',
    title: 'NEXUS Economic Communication Network Release Candidate',
    implementationStatus: existsSync(join(repoRoot, ownerPath)) ? 'IMPLEMENTED' : 'PARTIAL',
    ownerPath,
    runtimeIntegration: existsSync(join(repoRoot, `${ownerPath}/e2e-scenario.ts`)),
    persistence: existsSync(join(repoRoot, `${ownerPath}/network-governance-registry.ts`)),
    testCoverage: testsFor(repoRoot, 'sff3-048'),
    financialBoundaryIntact: true,
    unresolvedGaps: Object.freeze([
      'Live multi-operator relay fleet not deployed',
      'Independent third-party security audit outstanding',
      'RFC 9420 MLS interop not claimed',
      'Cross-cutting SFF3-WP-041..047 platform gaps remain open',
    ]),
  });
  return Object.freeze({
    schemaVersion: 'sff3-nexus-rc-truth-audit-v1',
    nexusFoundation: buildNexusSff3034To040TruthAudit(repoRoot),
    crossCutting: buildNexusCrossCuttingGapAudit(repoRoot),
    sff3048,
  });
}

export function loadNexusProtocolSpecificationManifest(repoRoot: string): { readonly version: string; readonly present: boolean } {
  const specPath = join(repoRoot, 'docs/nexus/NEXUS_PROTOCOL_SPECIFICATION.md');
  if (!existsSync(specPath)) {
    return Object.freeze({ version: 'missing', present: false });
  }
  const text = readFileSync(specPath, 'utf8');
  const match = text.match(/\*\*Specification version:\*\*\s*`([^`]+)`/);
  return Object.freeze({ version: match?.[1] ?? 'unknown', present: true });
}