import type { CivicClaimDossier } from './claim-context.ts';

/** Rebuttals stay visible on the claim dossier (never summarized away). */
export function presentClaimDossier(dossier: CivicClaimDossier): CivicClaimDossier {
  return Object.freeze({
    context: dossier.context,
    rebuttals: Object.freeze([...dossier.rebuttals]),
    thirdPartyChallenges: Object.freeze([...dossier.thirdPartyChallenges]),
  });
}