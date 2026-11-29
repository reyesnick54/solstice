/**
 * SFF3-051 integrated demonstration — ATLAS-Helios institutional financial intelligence.
 */

import { FrozenClock } from '../../../packages/config/src/clock.ts';
import { asUtcInstant } from '../../../packages/domain/src/time.ts';
import { EvidenceVault } from '../../../packages/evidence/src/vault.ts';
import { ComplianceKernel } from '../../../packages/kernel/src/kernel.ts';
import { AuthorityIssuer } from '../../../packages/permissions/src/execution-authority.ts';
import {
  HELIOS_SFF3_051_QUALIFIED,
  HeliosInstitutionalFinancialIntelligenceOrchestrator,
  assessInstitutionalIntelligenceQualification,
  sealMaterialRecommendationEvidence,
} from '../../../packages/platform/src/helios/institutional-intelligence/index.ts';
import { SIM_BANK_AS_OF } from '../../../packages/platform/src/helios/institutional-treasury/simulation.ts';

const NOW = SIM_BANK_AS_OF;

export type AtlasHeliosInstitutionalIntelligenceE2eReport = {
  readonly ok: boolean;
  readonly verifiedStateRetrieved: boolean;
  readonly shortfallForecast: boolean;
  readonly fundingAlternativesCompared: boolean;
  readonly competingRecommendations: boolean;
  readonly preferredSelected: boolean;
  readonly intentCandidateValid: boolean;
  readonly kernelDecisionSealed: boolean;
  readonly atlasPrismSettlementSimulated: boolean;
  readonly realizedVsExpectedMeasured: boolean;
  readonly qualificationMarker: string;
};

export async function runAtlasHeliosInstitutionalIntelligenceDemonstration(): Promise<AtlasHeliosInstitutionalIntelligenceE2eReport> {
  const clock = new FrozenClock(NOW);
  const vault = new EvidenceVault(clock);
  const orchestrator = new HeliosInstitutionalFinancialIntelligenceOrchestrator(clock);

  const run = orchestrator.run({
    actorId: 'agent:helios_institutional_intel',
    authorizedPrincipalId: 'principal:treasury_ops',
    agentMandateRef: 'mandate:atlas-helios-treasury-v1',
    focusCurrency: 'USD',
    seed: 'sff3-051-e2e',
  });

  const qualification = assessInstitutionalIntelligenceQualification(run);
  const preferred = run.preferredRecommendation;

  let intentValid = false;
  let kernelSealed = false;
  if (preferred?.intentCandidate) {
    intentValid = preferred.intentCandidate.actionType.length > 0;
    const kernel = new ComplianceKernel(new AuthorityIssuer('sff3-051-e2e'), vault, clock);
    const decision = kernel.submit(preferred.intentCandidate, Object.freeze({
      actor: Object.freeze({ id: 'agent:helios_institutional_intel', capabilities: Object.freeze([]) }),
      jurisdiction: 'US',
    }));
    kernelSealed = decision.evidenceRecordId.length > 0;
    sealMaterialRecommendationEvidence({
      recommendation: preferred,
      at: NOW,
      retentionDays: 30,
    });
  }

  let atlasPrismOk = false;
  try {
    const { runIntegratedAtlasPrismDemonstrations } = await import('./atlas-prism-integration-e2e.ts');
    const prism = await runIntegratedAtlasPrismDemonstrations();
    atlasPrismOk = prism.ok;
  } catch {
    atlasPrismOk = false;
  }

  const shadow = run.treasuryRun.shadowOutcome;
  const realizedMeasured = shadow !== null && shadow.paperOnly === true;

  return Object.freeze({
    ok:
      qualification.marker === HELIOS_SFF3_051_QUALIFIED &&
      run.treasuryRun.shortfallDetected &&
      intentValid &&
      kernelSealed &&
      atlasPrismOk &&
      realizedMeasured,
    verifiedStateRetrieved: run.context.verifiedFinancialStateRefs.length >= 3,
    shortfallForecast: run.treasuryRun.shortfallDetected,
    fundingAlternativesCompared: run.scenarioComparisons.length >= 3,
    competingRecommendations: run.competingRecommendations.length >= 1,
    preferredSelected: preferred !== null,
    intentCandidateValid: intentValid,
    kernelDecisionSealed: kernelSealed,
    atlasPrismSettlementSimulated: atlasPrismOk,
    realizedVsExpectedMeasured: realizedMeasured,
    qualificationMarker: qualification.marker,
  });
}
