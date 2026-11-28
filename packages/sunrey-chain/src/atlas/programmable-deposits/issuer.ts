import type { InstitutionalRegistry } from '../registry.ts';
import type { QualifiedProgrammableDepositIssuer } from './types.ts';
import { pdcErr, type ProgrammableDepositResult } from './types.ts';

export function resolveQualifiedIssuer(
  registry: InstitutionalRegistry,
  institutionId: string,
  correlationId: string,
): ProgrammableDepositResult<QualifiedProgrammableDepositIssuer> {
  const record = registry.get(institutionId);
  if (!record) {
    return pdcErr('PDC_ISSUER_NOT_QUALIFIED', 'issuing institution is not registered', correlationId);
  }
  if (record.operationalStatus === 'SUSPENDED') {
    return pdcErr('PDC_ISSUER_SUSPENDED', 'issuer is suspended', correlationId);
  }
  if (record.operationalStatus === 'REVOKED') {
    return pdcErr('PDC_ISSUER_REVOKED', 'issuer credentials are revoked', correlationId);
  }
  if (record.operationalStatus !== 'SIMULATION_ACTIVE') {
    return pdcErr('PDC_ISSUER_NOT_QUALIFIED', 'issuer is not simulation-active', correlationId);
  }
  if (!record.permittedCapabilities.includes('PROGRAMMABLE_DEPOSIT')) {
    return pdcErr('PDC_CAPABILITY_DENIED', 'PROGRAMMABLE_DEPOSIT capability is not permitted', correlationId);
  }
  if (record.securityQualificationStatus !== 'QUALIFIED_SIMULATION') {
    return pdcErr('PDC_ISSUER_NOT_QUALIFIED', 'issuer lacks simulation security qualification', correlationId);
  }
  return {
    ok: true,
    value: Object.freeze({
      institutionId: record.institutionId,
      legalEntityId: record.legalEntityId,
      displayName: record.displayName,
      jurisdiction: record.jurisdiction,
      supportedCurrencies: record.supportedCurrencies,
      regulatoryStatusRefs: record.regulatoryStatusRefs,
      securityQualificationStatus: 'QUALIFIED_SIMULATION',
      operationalStatus: 'SIMULATION_ACTIVE',
      policyVersion: record.capabilityManifestId,
    }),
    correlationId,
  };
}