import { execSync } from 'node:child_process';

import {
  ATLAS_PRISM_INTEGRATION_RC_CAPABILITY,
  ATLAS_PRISM_INTEGRATION_POSTURE,
  ATLAS_PRISM_SFF3_049_REFERENCE,
} from './constants.ts';
import { buildAtlasPrismIntegrationTruthAudit } from './truth-audit.ts';

export type AtlasPrismReadinessEntry = {
  readonly item: string;
  readonly category:
    | 'IMPLEMENTED_COMPONENT'
    | 'INTEGRATED_COMPONENT'
    | 'RUNTIME_VERIFIED'
    | 'SIMULATION_ONLY'
    | 'EXTERNAL_PROVIDER_CERTIFICATION'
    | 'REGULATORY_DEPENDENCY'
    | 'SECURITY_REVIEW_REQUIRED';
  readonly notes: string;
};

export type AtlasPrismInstitutionalReleaseCandidateReadinessReport = {
  readonly schemaVersion: typeof ATLAS_PRISM_INTEGRATION_RC_CAPABILITY.schemaVersion;
  readonly capabilityId: typeof ATLAS_PRISM_INTEGRATION_RC_CAPABILITY.capabilityId;
  readonly reference: typeof ATLAS_PRISM_SFF3_049_REFERENCE;
  readonly releaseSha: string;
  readonly generatedAt: string;
  readonly productionActivated: false;
  readonly readyForLiveRegulatedBanking: false;
  readonly entries: readonly AtlasPrismReadinessEntry[];
  readonly unresolvedLimitations: readonly string[];
  readonly futureProductionActivationRequirements: readonly string[];
  readonly posture: typeof ATLAS_PRISM_INTEGRATION_POSTURE;
};

export function resolveRepositoryReleaseSha(repoRoot: string): string {
  try {
    return execSync('git rev-parse HEAD', { cwd: repoRoot, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

export function buildAtlasPrismInstitutionalReleaseCandidateReadinessReport(
  repoRoot: string,
  releaseSha?: string,
): AtlasPrismInstitutionalReleaseCandidateReadinessReport {
  const audit = buildAtlasPrismIntegrationTruthAudit(repoRoot);
  const entries: AtlasPrismReadinessEntry[] = [
    Object.freeze({
      item: 'ATLAS-PRISM unified orchestrator',
      category: 'RUNTIME_VERIFIED',
      notes: 'packages/payments/src/atlas-prism-institutional-release-candidate',
    }),
    Object.freeze({
      item: 'ATLAS SFF3-005..018 composition',
      category: 'INTEGRATED_COMPONENT',
      notes: `${audit.atlasRows.filter((r) => r.implementationStatus === 'IMPLEMENTED').length} ATLAS chunks qualified on main.`,
    }),
    Object.freeze({
      item: 'PRISM SFF3-019..033 composition',
      category: 'INTEGRATED_COMPONENT',
      notes: `${audit.prismRows.filter((r) => r.implementationStatus === 'IMPLEMENTED').length} PRISM chunks qualified on main.`,
    }),
    Object.freeze({
      item: 'NEXUS SFF3-041..048',
      category: 'REGULATORY_DEPENDENCY',
      notes: 'Not declared on main; integration does not assume availability.',
    }),
    Object.freeze({
      item: 'Live regulated banking',
      category: 'EXTERNAL_PROVIDER_CERTIFICATION',
      notes: 'All connectivity remains simulation; LIVE_* false.',
    }),
    Object.freeze({
      item: 'Independent security review',
      category: 'SECURITY_REVIEW_REQUIRED',
      notes: 'Engineering RC only.',
    }),
  ];

  return Object.freeze({
    schemaVersion: ATLAS_PRISM_INTEGRATION_RC_CAPABILITY.schemaVersion,
    capabilityId: ATLAS_PRISM_INTEGRATION_RC_CAPABILITY.capabilityId,
    reference: ATLAS_PRISM_SFF3_049_REFERENCE,
    releaseSha: releaseSha ?? resolveRepositoryReleaseSha(repoRoot),
    generatedAt: new Date().toISOString(),
    productionActivated: false,
    readyForLiveRegulatedBanking: false,
    entries: Object.freeze(entries),
    unresolvedLimitations: Object.freeze([
      'NEXUS work packages 041-048 not merged',
      'Production persistence for unified reservations',
      'External partner MOUs and corridor counsel sign-off',
    ]),
    futureProductionActivationRequirements: Object.freeze([
      'Provider certification and operating-scope authorization',
      'Production ceremony and staged activation (Chunks 164-166)',
      'PostgreSQL durable recovery and reservation stores',
    ]),
    posture: ATLAS_PRISM_INTEGRATION_POSTURE,
  });
}