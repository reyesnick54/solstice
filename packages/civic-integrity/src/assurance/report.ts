import { loadSkyreyInvariantRegistry } from './registry.ts';
import { runAllSkyreyFormalModelChecks } from './models/index.ts';
import type { SkyreyFormalAssuranceReport, SkyreyVerificationStatus } from './types.ts';

function mapStatus(status: string): SkyreyVerificationStatus {
  switch (status) {
    case 'model_checked_within_stated_bounds':
      return 'model_checked_within_stated_bounds';
    case 'property_tested':
      return 'property_tested';
    case 'implementation_conformance':
      return 'implementation_conformance';
    case 'constitution_lint':
      return 'constitution_lint';
    case 'integration_tested':
      return 'integration_tested';
    case 'failed':
      return 'failed';
    case 'blocked':
      return 'blocked';
    default:
      return 'not_yet_verified';
  }
}

export function buildSkyreyFormalAssuranceReport(nowUtc: string): SkyreyFormalAssuranceReport {
  const registry = loadSkyreyInvariantRegistry();
  const modelResults = runAllSkyreyFormalModelChecks();
  const rows = registry.invariants.map((inv) => ({
    invariantId: inv.invariantId,
    classification: mapStatus(inv.verificationStatus),
    notes: inv.knownLimitations.join('; ') || 'none stated',
  }));
  const cipCritical = new Set([
    'CIP-INV-I1',
    'CIP-INV-I3',
    'CIP-INV-I5',
    'CIP-INV-I6',
  ]);
  const blocked = rows.filter(
    (row) =>
      cipCritical.has(row.invariantId) &&
      (row.classification === 'failed' ||
        row.classification === 'blocked' ||
        row.classification === 'not_yet_verified'),
  );
  return {
    reference: 'P11.3',
    generatedAtUtc: nowUtc,
    claimLanguage: registry.claimLanguage,
    notWholeSystemVerification: true,
    rows,
    modelResults,
    qualificationBlocked: blocked.length > 0 || modelResults.some((m) => m.result !== 'VERIFIED_WITHIN_MODEL_BOUNDS'),
  };
}