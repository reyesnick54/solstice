import { buildAtlasPrismIntegrationTruthAudit } from './truth-audit.ts';
import { ATLAS_PRISM_INTEGRATION_POSTURE, ATLAS_PRISM_SFF3_049_REFERENCE } from './constants.ts';
import { resolveRepositoryReleaseSha } from './readiness-report.ts';

export type AtlasPrismTechnicalIntegrationReport = {
  readonly schemaVersion: 'sunrey.atlas-prism.integration-report.v1';
  readonly reference: typeof ATLAS_PRISM_SFF3_049_REFERENCE;
  readonly releaseSha: string;
  readonly generatedAt: string;
  readonly runtimeCapabilities: readonly string[];
  readonly unresolvedDependencies: readonly string[];
  readonly qualificationEvidence: readonly string[];
  readonly futureProductionActivationRequirements: readonly string[];
  readonly posture: typeof ATLAS_PRISM_INTEGRATION_POSTURE;
  readonly truthAuditSummary: {
    readonly atlasImplemented: number;
    readonly prismImplemented: number;
    readonly nexusNotDeclared: number;
  };
};

export function buildAtlasPrismTechnicalIntegrationReport(repoRoot: string): AtlasPrismTechnicalIntegrationReport {
  const audit = buildAtlasPrismIntegrationTruthAudit(repoRoot);
  const atlasImplemented = audit.atlasRows.filter((r) => r.implementationStatus === 'IMPLEMENTED').length;
  const prismImplemented = audit.prismRows.filter((r) => r.implementationStatus === 'IMPLEMENTED').length;
  const nexusNotDeclared = audit.nexusRows.filter((r) => r.implementationStatus === 'NOT_DECLARED').length;

  return Object.freeze({
    schemaVersion: 'sunrey.atlas-prism.integration-report.v1',
    reference: ATLAS_PRISM_SFF3_049_REFERENCE,
    releaseSha: resolveRepositoryReleaseSha(repoRoot),
    generatedAt: new Date().toISOString(),
    runtimeCapabilities: Object.freeze([
      'InstitutionalSettlementContext binding',
      'Unified reservation coordinator',
      'Cross-domain finality model',
      'ATLAS gateway + PRISM universal rail adapter ownership map',
      'Ledger Twin evidence consumption without balance authority',
      'Evidence-gated spendability with PRISM quotation path',
      'IMPC policy with route selection and treasury operations',
      'ATLAS conditional settlement with PRISM ESC capsule terms',
      'Reconciliation mesh across institutional and provider records',
      'Unified recovery ownership (no duplicate resubmission)',
      'Helios advisory route optimization bridge',
      'Settlement certificate binding to PRISM transaction evidence',
      'Shared correlation identifiers for observability',
      'Simulation institutional API contracts',
      'Multi-institution sandbox qualification',
    ]),
    unresolvedDependencies: Object.freeze([
      ...audit.sff3049.unresolvedDependencies,
      'SFF3-041 through SFF3-048 NEXUS packages not on main',
      'Production HSM/KMS and LIVE_* activation frozen',
    ]),
    qualificationEvidence: Object.freeze([
      'tests/sff3-049-atlas-prism-integration.test.ts',
      'Integrated demonstrations A–D',
      'Architecture constitution test sff3-049',
      'In-memory persistence round-trip',
    ]),
    futureProductionActivationRequirements: Object.freeze([
      'Chunk 152 provider-candidate certification',
      'Chunk 161 operating-scope authorization',
      'Kernel counsel-confirmed corridor rules',
      'Multi-party production ceremony (Chunks 164–166)',
      'External security and penetration review',
    ]),
    posture: ATLAS_PRISM_INTEGRATION_POSTURE,
    truthAuditSummary: Object.freeze({
      atlasImplemented,
      prismImplemented,
      nexusNotDeclared,
    }),
  });
}