import { recordPseudonymSanctioned } from './sanctions/store.ts';

/** P6.2 / P7.7 — assignment eligibility respects tier elsewhere; sanctions gate by recordPseudonym only. */
export function verifierEligibleForAssignment(recordPseudonym: string, epochId: string): boolean {
  return !recordPseudonymSanctioned(recordPseudonym, epochId);
}