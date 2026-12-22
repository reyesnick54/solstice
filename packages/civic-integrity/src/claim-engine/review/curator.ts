/**
 * Civic review curators are staff operators with explicit compliance curation capability.
 * Authority model: `packages/identity/src/admin-roles.ts` (`COMPLIANCE_ANALYST` → `ADMIN_COMPLIANCE`).
 */

export const CIVIC_REVIEW_CURATOR_CAPABILITY = 'ADMIN_COMPLIANCE' as const;

export type CivicReviewCuratorPrincipal = Readonly<{
  readonly operatorId: string;
  readonly capabilities: readonly string[];
}>;

export function isCivicReviewCurator(principal: CivicReviewCuratorPrincipal): boolean {
  return principal.capabilities.includes(CIVIC_REVIEW_CURATOR_CAPABILITY);
}

export function assertCivicReviewCurator(principal: CivicReviewCuratorPrincipal): void {
  if (!isCivicReviewCurator(principal)) {
    throw new TypeError(
      `operator ${principal.operatorId} lacks ${CIVIC_REVIEW_CURATOR_CAPABILITY} civic review capability`,
    );
  }
}