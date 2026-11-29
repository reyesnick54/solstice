import { buildSovereignEcosystemIntegrationAudit, auditRowsWithDuplicateAuthorities, auditRowsWithGaps } from './integration-audit.ts';
import { SFF3_SOVEREIGN_ECONOMIC_ECOSYSTEM_CAPABILITY } from './constants.ts';

export type EcosystemHealthSnapshot = {
  readonly schemaVersion: 'sunrey.sff3.ecosystem-health.v1';
  readonly integrationRowCount: number;
  readonly duplicateAuthorityCount: number;
  readonly openBindingGaps: number;
  readonly simulationOnly: boolean;
  readonly productionActivated: boolean;
};

export function buildEcosystemHealthSnapshot(): EcosystemHealthSnapshot {
  const audit = buildSovereignEcosystemIntegrationAudit();
  return Object.freeze({
    schemaVersion: 'sunrey.sff3.ecosystem-health.v1',
    integrationRowCount: audit.length,
    duplicateAuthorityCount: auditRowsWithDuplicateAuthorities(audit).length,
    openBindingGaps: auditRowsWithGaps(audit).length,
    simulationOnly: SFF3_SOVEREIGN_ECONOMIC_ECOSYSTEM_CAPABILITY.environment === 'simulation',
    productionActivated: SFF3_SOVEREIGN_ECONOMIC_ECOSYSTEM_CAPABILITY.productionActivated,
  });
}