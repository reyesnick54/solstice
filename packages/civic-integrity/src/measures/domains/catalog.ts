import { civicRecordDigest } from '../../codec/hash.ts';

export const CIP_POLICY_DOMAIN_CATALOG_VERSION = 'cip.policy_domain.catalog.v1' as const;

/** Areas of public administration (I2/I4). Never parties, ideologies, or candidates. */
export type CipPolicyDomainDefinition = Readonly<{
  readonly policyDomainId: string;
  readonly label: string;
  readonly description: string;
}>;

const CATALOG_V1: readonly CipPolicyDomainDefinition[] = Object.freeze([
  Object.freeze({
    policyDomainId: 'cip.domain.public_finance.v1',
    label: 'Public finance',
    description: 'Budgets, allocations, and fiscal reporting for public institutions.',
  }),
  Object.freeze({
    policyDomainId: 'cip.domain.transparency.v1',
    label: 'Transparency',
    description: 'Publication of official reports and open data releases.',
  }),
  Object.freeze({
    policyDomainId: 'cip.domain.health_services.v1',
    label: 'Health services',
    description: 'Public health programme delivery and service indicators.',
  }),
  Object.freeze({
    policyDomainId: 'cip.domain.procurement.v1',
    label: 'Public procurement',
    description: 'Official purchasing, awards, and contract execution.',
  }),
]);

const byId = new Map(CATALOG_V1.map((entry) => [entry.policyDomainId, entry]));

export function resolvePolicyDomain(policyDomainId: string): CipPolicyDomainDefinition | undefined {
  return byId.get(policyDomainId);
}

export function policyDomainCatalogEntries(): readonly CipPolicyDomainDefinition[] {
  return CATALOG_V1;
}

export function policyDomainCatalogDigest(): string {
  return civicRecordDigest('sunrey/civic/policy_domain_catalog/v1', {
    catalogVersion: CIP_POLICY_DOMAIN_CATALOG_VERSION,
    domains: CATALOG_V1.map((row) => ({ ...row })),
  });
}

export function assertPolicyDomainCatalogVersion(version: string): void {
  if (version !== CIP_POLICY_DOMAIN_CATALOG_VERSION) {
    throw new TypeError(`unsupported policy domain catalog ${version}`);
  }
}