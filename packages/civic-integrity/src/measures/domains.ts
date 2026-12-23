/** Fixture policy-domain taxonomy (public administration areas only, CIP I2/I4). */
export const CIP_FIXTURE_POLICY_DOMAIN_TAXONOMY_VERSION = 'cip.fixture.policy_domain.v1' as const;

export type CivicPolicyDomainId =
  | 'cip.domain.public_finance.v1'
  | 'cip.domain.transparency.v1'
  | 'cip.domain.health_services.v1';

export const CIP_FIXTURE_POLICY_DOMAIN_IDS: readonly CivicPolicyDomainId[] = Object.freeze([
  'cip.domain.public_finance.v1',
  'cip.domain.transparency.v1',
  'cip.domain.health_services.v1',
]);

export function parsePolicyDomainFromScope(scope: string): CivicPolicyDomainId | null {
  for (const domainId of CIP_FIXTURE_POLICY_DOMAIN_IDS) {
    if (scope.includes(domainId)) {
      return domainId;
    }
  }
  return null;
}