import { loadSff3InvariantRegistry } from './registry.ts';
import type { Sff3FormalAssuranceClassification, Sff3FormalAssuranceReport } from './types.ts';

function mapStatus(status: string): Sff3FormalAssuranceClassification {
  switch (status) {
    case 'formally_verified_under_stated_assumptions':
      return 'formally_verified_under_stated_assumptions';
    case 'model_checked_within_stated_bounds':
      return 'model_checked_within_stated_bounds';
    case 'property_tested':
      return 'property_tested';
    case 'integration_tested':
      return 'integration_tested';
    case 'runtime_monitored':
      return 'runtime_monitored';
    case 'failed':
      return 'failed';
    case 'blocked':
      return 'blocked';
    default:
      return 'not_yet_verified';
  }
}

export function buildFormalAssuranceReport(nowUtc: string): Sff3FormalAssuranceReport {
  const registry = loadSff3InvariantRegistry();
  const rows = registry.invariants.map((inv) => ({
    invariantId: inv.invariantId,
    classification: mapStatus(inv.verificationStatus),
    notes: inv.knownLimitations.join('; ') || 'none stated',
  }));
  const criticalFailed = rows
    .filter((row) => row.classification === 'failed' || row.classification === 'blocked')
    .map((row) => row.invariantId);
  const monetaryIds = new Set([
    'SFF3-INV-MON-001',
    'SFF3-INV-MON-002',
    'SFF3-INV-LED-001',
    'SFF3-INV-RES-001',
    'SFF3-INV-SET-001',
  ]);
  const monetaryCovered = rows.filter(
    (row) => monetaryIds.has(row.invariantId) && row.classification !== 'not_yet_verified',
  );
  return {
    reference: 'SFF3-055',
    generatedAtUtc: nowUtc,
    claimLanguage: registry.claimLanguage,
    notWholeSystemVerification: true,
    rows,
    criticalFailed,
    releaseQualificationBlocked: criticalFailed.length > 0 || monetaryCovered.length < monetaryIds.size,
  };
}