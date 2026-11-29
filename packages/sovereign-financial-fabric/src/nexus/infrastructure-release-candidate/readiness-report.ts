import { execSync } from 'node:child_process';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '@solstice/config';

import { NEXUS_INFRASTRUCTURE_RC_CAPABILITY, NEXUS_INFRASTRUCTURE_RC_POSTURE } from './constants.ts';
import { buildNexusWorkPackageTruthAudit } from './truth-audit.ts';
import { runNexusReleaseCandidateBenchmarks } from './benchmarks.ts';
import { runNexusProtocolConformanceSuite } from './conformance.ts';
import { buildNexusReleaseCandidateSbom } from './supply-chain.ts';

export type NexusReadinessCategory =
  | 'IMPLEMENTED_COMPONENT'
  | 'INTEGRATED_COMPONENT'
  | 'RUNTIME_VERIFIED'
  | 'SIMULATION_ONLY'
  | 'EXTERNAL_SECURITY_AUDIT'
  | 'REGULATORY_DEPENDENCY'
  | 'ENGINEERING_DEFECT'
  | 'DECENTRALIZATION_DEPENDENCY';

export type NexusReadinessEntry = {
  readonly item: string;
  readonly category: NexusReadinessCategory;
  readonly notes: string;
};

export type NexusInfrastructureReleaseCandidateReadinessReport = {
  readonly schemaVersion: typeof NEXUS_INFRASTRUCTURE_RC_CAPABILITY.schemaVersion;
  readonly capabilityId: typeof NEXUS_INFRASTRUCTURE_RC_CAPABILITY.capabilityId;
  readonly reference: 'SFF3-048';
  readonly releaseSha: string;
  readonly generatedAt: string;
  readonly productionActivated: false;
  readonly liveConnectivityEnabled: boolean;
  readonly readyForProductionExecution: false;
  readonly entries: readonly NexusReadinessEntry[];
  readonly unresolvedLimitations: readonly string[];
  readonly independentSecurityAuditRequirements: readonly string[];
  readonly futureProductionActivationRequirements: readonly string[];
  readonly truthAuditSummary: {
    readonly nexusChunksImplemented: number;
    readonly nexusChunksPartial: number;
    readonly crossCuttingGaps: number;
  };
  readonly benchmarks: ReturnType<typeof runNexusReleaseCandidateBenchmarks>;
  readonly conformance: ReturnType<typeof runNexusProtocolConformanceSuite>;
  readonly sbom: ReturnType<typeof buildNexusReleaseCandidateSbom>;
};

export function resolveRepositoryReleaseSha(repoRoot: string): string {
  try {
    return execSync('git rev-parse HEAD', { cwd: repoRoot, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

export function buildNexusInfrastructureReleaseCandidateReadinessReport(
  repoRoot: string,
  releaseSha?: string,
): NexusInfrastructureReleaseCandidateReadinessReport {
  const audit = buildNexusWorkPackageTruthAudit(repoRoot);
  const benchmarks = runNexusReleaseCandidateBenchmarks({ targetConcurrentClients: 10_000 });
  const conformance = runNexusProtocolConformanceSuite(repoRoot);
  const sbom = buildNexusReleaseCandidateSbom(repoRoot);

  const entries: NexusReadinessEntry[] = [
    {
      item: 'NEXUS Protocol Specification (v1.0.0-rc1)',
      category: 'IMPLEMENTED_COMPONENT',
      notes: 'docs/nexus/NEXUS_PROTOCOL_SPECIFICATION.md',
    },
    {
      item: 'Consolidated Developer SDK surfaces',
      category: 'INTEGRATED_COMPONENT',
      notes: '@solstice/sunrey-sdk ./nexus-developer re-exports canonical NEXUS ports.',
    },
    {
      item: 'Three-relay sandbox and integrated e2e demonstration',
      category: 'RUNTIME_VERIFIED',
      notes: 'runNexusInfrastructureSandboxE2e — 15 qualification steps.',
    },
    {
      item: 'MLS profile and relay transport',
      category: 'SIMULATION_ONLY',
      notes: `${NEXUS_INFRASTRUCTURE_RC_POSTURE.mlsLibrary}; no RFC 9420 interop claim.`,
    },
    {
      item: 'Live multi-operator relay fleet',
      category: 'DECENTRALIZATION_DEPENDENCY',
      notes: `Node control: ${NEXUS_INFRASTRUCTURE_RC_POSTURE.nodeControlIndependence}.`,
    },
    {
      item: 'Independent third-party security audit',
      category: 'EXTERNAL_SECURITY_AUDIT',
      notes: 'Engineering qualification and test vectors in-repo only.',
    },
    {
      item: 'Cross-cutting platform work packages SFF3-WP-041..047',
      category: 'ENGINEERING_DEFECT',
      notes: 'Tracked as platform gaps; not silently assumed complete.',
    },
    {
      item: 'Production financial execution',
      category: 'REGULATORY_DEPENDENCY',
      notes: 'ENVIRONMENT simulation; Kernel and counsel confirmation required for live execution.',
    },
  ];

  return Object.freeze({
    schemaVersion: NEXUS_INFRASTRUCTURE_RC_CAPABILITY.schemaVersion,
    capabilityId: NEXUS_INFRASTRUCTURE_RC_CAPABILITY.capabilityId,
    reference: 'SFF3-048',
    releaseSha: releaseSha ?? resolveRepositoryReleaseSha(repoRoot),
    generatedAt: new Date().toISOString(),
    productionActivated: false,
    liveConnectivityEnabled: LIVE_PAYMENTS_ENABLED,
    readyForProductionExecution: false,
    entries: Object.freeze(entries),
    unresolvedLimitations: Object.freeze([
      'Relay network remains in-process simulation fixtures (not geographically distributed operators).',
      'SFF3-WP-041 through SFF3-WP-047 platform hardening work packages remain open.',
      'RFC 9420 MLS library interoperability not implemented.',
      'No live libp2p or WebRTC relay sockets.',
      'PostgreSQL-backed sovereign inbox durability not part of this RC qualification.',
    ]),
    independentSecurityAuditRequirements: Object.freeze([
      'End-to-end messaging key lifecycle and rotation under adversarial review',
      'PEI binding and Economic Message Protocol semantic security review',
      'Third-party relay operator isolation — confirm no plaintext or custody key exfiltration paths',
      'SDK dependency and supply-chain review using generated NEXUS SBOM',
    ]),
    futureProductionActivationRequirements: Object.freeze([
      'Governed operator admission on public relay registry with counsel-reviewed data handling',
      'Kernel CONFIRMED_BY_COUNSEL for economic message to ActionIntent corridors in scope',
      'Production MLS or approved cipher suite with documented downgrade prevention',
      'Measured inter-regional relay benchmarks on independent operator hardware',
      'LIVE_* flags remain false until production activation firewall authorizes (Chunk 143)',
    ]),
    truthAuditSummary: Object.freeze({
      nexusChunksImplemented: audit.nexusFoundation.implementedCount,
      nexusChunksPartial: audit.nexusFoundation.partialCount,
      crossCuttingGaps: audit.crossCutting.length,
    }),
    benchmarks,
    conformance,
    sbom,
  });
}

export const NEXUS_RC_ENVIRONMENT_POSTURE = Object.freeze({
  environment: ENVIRONMENT,
  livePaymentsEnabled: LIVE_PAYMENTS_ENABLED,
});