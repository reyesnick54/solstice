import { execSync } from 'node:child_process';
import { join } from 'node:path';

import { ENVIRONMENT, LIVE_PAYMENTS_ENABLED } from '@solstice/config';

import { SFF3_053_REFERENCE, SFF3_SOVEREIGN_ECONOMIC_ECOSYSTEM_CAPABILITY } from './constants.ts';
import { buildSovereignEcosystemIntegrationAudit } from './integration-audit.ts';
import { buildEcosystemHealthSnapshot } from './health.ts';
import { buildEcosystemCapabilityGateMatrix, productionActiveRows } from './capability-gates.ts';

export type SovereignEcosystemIntegrationReadinessReport = {
  readonly reference: typeof SFF3_053_REFERENCE;
  readonly releaseSha: string;
  readonly environment: string;
  readonly livePaymentsEnabled: boolean;
  readonly readyForProductionExecution: false;
  readonly capability: typeof SFF3_SOVEREIGN_ECONOMIC_ECOSYSTEM_CAPABILITY;
  readonly integratedCapabilities: readonly string[];
  readonly unresolvedBlockers: readonly string[];
  readonly productionActivationDependencies: readonly string[];
  readonly integrationAuditRows: ReturnType<typeof buildSovereignEcosystemIntegrationAudit>;
  readonly health: ReturnType<typeof buildEcosystemHealthSnapshot>;
};

export const SFF3_053_REMAINING_BLOCKERS = Object.freeze([
  'Live regulated banking and payment corridors remain disabled',
  'PostgreSQL-backed ecosystem correlation persistence not yet bound to integration registry',
  'Production Execution Authority and mainnet activation require Chunk 164–166 ceremony',
  'Partner-certified PRISM corridors not activated',
  'HIN compute-to-data production paths remain simulation fixtures',
  'EAF production oracle feeds remain inactive',
]);

export function resolveRepositoryReleaseSha(repoRoot: string): string {
  try {
    return execSync('git rev-parse HEAD', { cwd: repoRoot, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

export function buildSovereignEcosystemIntegrationReadinessReport(
  repoRoot: string = join(import.meta.dirname, '../../../../..'),
): SovereignEcosystemIntegrationReadinessReport {
  const gates = buildEcosystemCapabilityGateMatrix();
  void productionActiveRows(gates);
  return Object.freeze({
    reference: SFF3_053_REFERENCE,
    releaseSha: resolveRepositoryReleaseSha(repoRoot),
    environment: ENVIRONMENT,
    livePaymentsEnabled: LIVE_PAYMENTS_ENABLED,
    readyForProductionExecution: false,
    capability: SFF3_SOVEREIGN_ECONOMIC_ECOSYSTEM_CAPABILITY,
    integratedCapabilities: Object.freeze([
      'sunrey-sff3-sovereign-economic-ecosystem-integration',
      'sunrey-sff3-atlas',
      'sunrey-sff3-prism',
      'sunrey-sff3-nexus',
      'sunrey-nexus-prism-economic-messaging-payment',
      'sunrey-exchange',
      'information-market',
      'personal-economic-graph',
      'personal-data-vault',
    ]),
    unresolvedBlockers: SFF3_053_REMAINING_BLOCKERS,
    productionActivationDependencies: Object.freeze([
      'Chunk 164 launch freeze',
      'Chunk 165 multi-party ceremony',
      'Chunk 166 staged capability activation',
      'PRISM and ATLAS provider certification',
    ]),
    integrationAuditRows: buildSovereignEcosystemIntegrationAudit(),
    health: buildEcosystemHealthSnapshot(),
  });
}

export function buildSovereignEcosystemIntegrationEvidenceReport(
  repoRoot: string,
): {
  readonly reference: typeof SFF3_053_REFERENCE;
  readonly readiness: SovereignEcosystemIntegrationReadinessReport;
  readonly demonstrationsRequired: 5;
  readonly adversarialScenariosRequired: number;
} {
  return Object.freeze({
    reference: SFF3_053_REFERENCE,
    readiness: buildSovereignEcosystemIntegrationReadinessReport(repoRoot),
    demonstrationsRequired: 5,
    adversarialScenariosRequired: 5,
  });
}