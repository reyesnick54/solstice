/**
 * P11.6 trust metric collectors for SkyRey go / no-go assurance.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { asUtcInstant } from '@solstice/domain';

import {
  buildModelReleaseReport,
  buildP53FixtureCalibrationSetManifest,
  buildP53FixturePredictions,
  loadEngineEvaluationItems,
  GoldSetCalibrationSetPort,
} from '../claim-engine/measurement/index.ts';
import { computeClaimMetrics, evaluateC4CorroborationV2 } from '../gate/runtime.ts';
import { detectCollusionAndCapInfluence } from '../verification/collusion.ts';
import { q } from '../verification/fixed.ts';
import { buildWave6ReferenceScenario } from '../verification/fixtures/wave6-reference.ts';
import { WAVE6_FIXTURE_BEACON } from '../verification/fixtures/wave6-reference.ts';
import { fitCoreBridging, foldBridgingModel, mergedFoldedModel } from '../verification/trusted-core.ts';
import { SKYREY_VERIFICATION_PARAMS_TESTNET_V2 } from '../verification/params.ts';
import { settleEpoch, type SettlementBallot, type FinalClaimOutcome } from '../verification/settlement.ts';
import { ONE } from '../verification/fixed.ts';

import { runBrigadingResistanceCampaign } from './brigading-campaign.ts';
import { runReidentificationAssuranceSuite } from './reidentification.ts';

export type AssuranceProvenance = 'SIMULATION' | 'TESTNET' | 'PRODUCTION';

export type GoNoGoMetricStatus = 'MET' | 'NOT_MET' | 'NO_DATA';

export type SkyReyGoNoGoMetricId =
  | 'de_anonymisation_incidents'
  | 'status_reversal_rate'
  | 'verifier_calibration_mean_brier'
  | 'bridging_health_dispersion_delta_margin'
  | 'brigading_resistance'
  | 'extraction_quality_precision'
  | 'jurisdiction_coverage_kappa_min'
  | 'due_process_rebuttals_one_cycle'
  | 'institutional_demand_operator_contracts';

export type SkyReyGoNoGoMetricV1 = Readonly<{
  readonly metricId: SkyReyGoNoGoMetricId;
  readonly definition: string;
  readonly dataSource: string;
  readonly target: string;
  readonly observed: string;
  readonly status: GoNoGoMetricStatus;
  readonly provenance: AssuranceProvenance;
  readonly countsForGo: boolean;
}>;

export type SkyReyAssurancePaths = Readonly<{
  readonly incidentsJson: string;
  readonly operatorContractsJson: string;
  readonly jurisdictionCoverageJson: string;
  readonly statusTelemetryJson: string;
}>;

export const DEFAULT_SKYREY_ASSURANCE_PATHS: SkyReyAssurancePaths = Object.freeze({
  incidentsJson: 'docs/assurance/skyrey-incidents.json',
  operatorContractsJson: 'docs/assurance/skyrey-operator-contracts.json',
  jurisdictionCoverageJson: 'docs/assurance/skyrey-jurisdiction-coverage.json',
  statusTelemetryJson: 'docs/assurance/skyrey-status-telemetry.json',
});

function readJsonFile(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function provenanceCountsForGo(provenance: AssuranceProvenance, metricId: SkyReyGoNoGoMetricId): boolean {
  if (metricId === 'brigading_resistance') {
    return true;
  }
  return provenance === 'PRODUCTION';
}

function withCounts(
  metric: Omit<SkyReyGoNoGoMetricV1, 'countsForGo'>,
): SkyReyGoNoGoMetricV1 {
  const countsForGo = metric.status === 'MET' && provenanceCountsForGo(metric.provenance, metric.metricId);
  return Object.freeze({ ...metric, countsForGo });
}

export type CollectGoNoGoMetricsInput = Readonly<{
  readonly repoRoot: string;
  readonly provenance?: AssuranceProvenance;
  readonly plantedReidentificationLeak?: boolean;
  readonly brigadingAttackCount?: number;
}>;

export function collectSkyReyGoNoGoMetrics(input: CollectGoNoGoMetricsInput): readonly SkyReyGoNoGoMetricV1[] {
  const provenance = input.provenance ?? 'SIMULATION';
  const paths = DEFAULT_SKYREY_ASSURANCE_PATHS;
  const root = input.repoRoot;
  return Object.freeze([
    metricDeAnonymisation(root, paths, provenance, input.plantedReidentificationLeak === true),
    metricStatusReversal(root, paths, provenance),
    metricVerifierBrier(provenance),
    metricBridgingHealth(provenance),
    metricBrigading(input.brigadingAttackCount, provenance),
    metricExtractionPrecision(provenance),
    metricJurisdictionCoverage(root, paths, provenance),
    metricDueProcessRebuttals(provenance),
    metricInstitutionalDemand(root, paths, provenance),
  ]);
}

function metricDeAnonymisation(
  root: string,
  paths: SkyReyAssurancePaths,
  provenance: AssuranceProvenance,
  plantedLeak: boolean,
): SkyReyGoNoGoMetricV1 {
  const incidentsPath = join(root, paths.incidentsJson);
  const incidents = readJsonFile(incidentsPath) as readonly unknown[];
  const suite = runReidentificationAssuranceSuite({ plantedLeak });
  const incidentCount = incidents.length + suite.breaches;
  const status: GoNoGoMetricStatus = incidentCount === 0 ? 'MET' : 'NOT_MET';
  return withCounts(
    Object.freeze({
      metricId: 'de_anonymisation_incidents',
      definition: 'Count of de-anonymisation or re-identification incidents in the assurance window.',
      dataSource: `${paths.incidentsJson} plus reidentification assurance suite`,
      target: '0',
      observed: String(incidentCount),
      status,
      provenance,
    }),
  );
}

function metricStatusReversal(
  root: string,
  paths: SkyReyAssurancePaths,
  provenance: AssuranceProvenance,
): SkyReyGoNoGoMetricV1 {
  const telemetry = readJsonFile(join(root, paths.statusTelemetryJson)) as {
    readonly finalizedStatusTransitions: number;
    readonly statusReversals: number;
  };
  const ratePct =
    telemetry.finalizedStatusTransitions === 0
      ? 0
      : (telemetry.statusReversals * 100) / telemetry.finalizedStatusTransitions;
  const status: GoNoGoMetricStatus = ratePct < 3 ? 'MET' : 'NOT_MET';
  return withCounts(
    Object.freeze({
      metricId: 'status_reversal_rate',
      definition: 'Share of finalized civic status transitions that reverse a prior terminal status.',
      dataSource: paths.statusTelemetryJson,
      target: '<3%',
      observed: `${ratePct.toFixed(2)}%`,
      status,
      provenance,
    }),
  );
}

function metricVerifierBrier(provenance: AssuranceProvenance): SkyReyGoNoGoMetricV1 {
  const ballots: SettlementBallot[] = [
    Object.freeze({
      claimId: 'claim:cal:1',
      epochPseudonym: 'psi.a',
      nullifier: 'n1',
      p: q(8n, 10n),
      revealState: 'REVEALED',
    }),
    Object.freeze({
      claimId: 'claim:cal:1',
      epochPseudonym: 'psi.b',
      nullifier: 'n2',
      p: q(7n, 10n),
      revealState: 'REVEALED',
    }),
    Object.freeze({
      claimId: 'claim:cal:2',
      epochPseudonym: 'psi.c',
      nullifier: 'n3',
      p: q(2n, 10n),
      revealState: 'REVEALED',
    }),
  ];
  const outcomes: FinalClaimOutcome[] = [
    Object.freeze({
      claimId: 'claim:cal:1',
      finalStatus: 'CORROBORATED',
      challengeWindowClosed: true,
      pendingChallenge: false,
    }),
    Object.freeze({
      claimId: 'claim:cal:2',
      finalStatus: 'DISPUTED',
      challengeWindowClosed: true,
      pendingChallenge: false,
    }),
  ];
  const weights = new Map([
    ['psi.a', ONE],
    ['psi.b', ONE],
    ['psi.c', ONE],
  ]);
  const levels = new Map([
    ['psi.a', 'L2' as const],
    ['psi.b', 'L2' as const],
    ['psi.c', 'L2' as const],
  ]);
  const settlement = settleEpoch({
    epochId: 'cip.epoch.cal.fixture',
    outcomes,
    ballots,
    cappedWeights: weights,
    levels,
  });
  let brierSum = 0;
  let n = 0;
  for (const ballot of ballots) {
    const outcome = outcomes.find((o) => o.claimId === ballot.claimId);
    if (!outcome) continue;
    const bit = outcome.finalStatus === 'CORROBORATED' ? 1 : 0;
    const p = Number(ballot.p) / Number(ONE);
    brierSum += (p - bit) ** 2;
    n += 1;
  }
  void settlement;
  const meanBrier = n === 0 ? 1 : brierSum / n;
  const status: GoNoGoMetricStatus = meanBrier < 0.15 ? 'MET' : 'NOT_MET';
  return withCounts(
    Object.freeze({
      metricId: 'verifier_calibration_mean_brier',
      definition: 'Mean Brier score of revealed verifier ballots on calibration fixture claims.',
      dataSource: 'verification/settlement.ts calibration fixture',
      target: '<0.15',
      observed: meanBrier.toFixed(4),
      status,
      provenance,
    }),
  );
}

function metricBridgingHealth(provenance: AssuranceProvenance): SkyReyGoNoGoMetricV1 {
  const scenario = buildWave6ReferenceScenario();
  const core = new Set(scenario.coreMembers);
  const coreModel = fitCoreBridging(scenario.ratings, core, WAVE6_FIXTURE_BEACON, scenario.stakeByVoter);
  const folded = mergedFoldedModel(foldBridgingModel(coreModel, scenario.ratings, core));
  const collusion = detectCollusionAndCapInfluence({
    model: folded,
    ratings: scenario.ratings,
    stakeByVoter: scenario.stakeByVoter,
    issuerByVoter: scenario.issuerByVoter,
  });
  const claimIds = [...new Set(scenario.ratings.map((r) => r.claimId))].sort();
  const params = SKYREY_VERIFICATION_PARAMS_TESTNET_V2;
  // Spec §22: share of corroborations whose supporting dispersion clears δ with margin. The margin is
  // 10% of δ (integer Q32). Before Wave 11 reconciliation this compared |supporting − opposing| with a
  // fixed 0.8 over every claim, which is not the spec's population or threshold and always read 0%.
  const margin = params.deltaQ32 / 10n;
  let corroborations = 0;
  let healthy = 0;
  for (const claimId of claimIds) {
    const metrics = computeClaimMetrics({
      claimId,
      ratings: scenario.ratings,
      nullifiers: scenario.ratings.filter((r) => r.claimId === claimId).map((r) => `n:${r.voter}`),
      coreModel,
      folded,
      corePsi: core,
      cappedWeights: collusion.cappedWeights,
      coordinationFlagged: collusion.coordinationFlags.get(claimId) === true,
      minCoreRatings: 3,
      phiMinQ32: params.phiMinQ32,
    });
    if (!evaluateC4CorroborationV2(metrics, params)) continue;
    corroborations += 1;
    if (metrics.supportingDispersionQ32 >= params.deltaQ32 + margin) healthy += 1;
  }
  const pct = corroborations === 0 ? 0 : (healthy * 100) / corroborations;
  const status: GoNoGoMetricStatus = corroborations === 0 ? 'NO_DATA' : pct > 80 ? 'MET' : 'NOT_MET';
  return withCounts(
    Object.freeze({
      metricId: 'bridging_health_dispersion_delta_margin',
      definition: 'Share of corroborated claims whose supporting dispersion is at least δ plus a 10% margin.',
      dataSource: 'Wave 6 reference scenario gate metrics',
      target: '>80%',
      observed: corroborations === 0 ? 'no corroborations' : `${pct.toFixed(2)}% of ${corroborations}`,
      status,
      provenance,
    }),
  );
}

function metricBrigading(attackCount: number | undefined, provenance: AssuranceProvenance): SkyReyGoNoGoMetricV1 {
  const campaign = runBrigadingResistanceCampaign(attackCount);
  const status: GoNoGoMetricStatus = campaign.breachCount === 0 ? 'MET' : 'NOT_MET';
  return withCounts(
    Object.freeze({
      metricId: 'brigading_resistance',
      definition: 'Successful brigading attacks in the seeded collusion campaign (simulation counts).',
      dataSource: 'Wave 6 collusion fixtures brigading campaign',
      target: '0',
      observed: String(campaign.breachCount),
      status,
      provenance,
    }),
  );
}

function metricExtractionPrecision(provenance: AssuranceProvenance): SkyReyGoNoGoMetricV1 {
  const manifest = buildP53FixtureCalibrationSetManifest();
  const evaluation = loadEngineEvaluationItems(new GoldSetCalibrationSetPort());
  const predictions = buildP53FixturePredictions('skyrey.claim_engine.model.hand.v1', evaluation);
  const report = buildModelReleaseReport({
    reportId: 'skyrey.go-no-go.extraction.fixture',
    modelId: 'skyrey.claim_engine.fixture',
    modelVersion: 'skyrey.claim_engine.model.hand.v1',
    calibrationSetId: manifest.calibrationSetId,
    goldSetVersion: manifest.goldSetVersion,
    goldSetDigest: manifest.goldSetDigest,
    splitManifest: manifest.splitManifest,
    evaluationItems: evaluation,
    predictionsByItemId: predictions,
    generatedAtUtc: asUtcInstant('2026-06-01T00:00:00.000Z'),
    tauConfidencePpm: 800_000n,
    floors: Object.freeze({
      minStratumSampleCount: 1,
      precisionAtTauMinPpm: 950,
      abstentionRateMaxPpm: 50,
      citationFailureRateMaxPpm: 10,
      factViewMisclassificationRateMaxPpm: 10,
    }),
    bootstrapSeed: 'skyrey.go-no-go.extraction',
  });
  const precisions = report.strata.map((s) => s.precisionAtTau.pointPpm);
  const minPrecision = precisions.length === 0 ? 0 : Math.min(...precisions);
  const status: GoNoGoMetricStatus = minPrecision > 950 ? 'MET' : 'NOT_MET';
  return withCounts(
    Object.freeze({
      metricId: 'extraction_quality_precision',
      definition: 'Minimum stratum precision@τ on the claim-engine gold evaluation split.',
      dataSource: 'claim-engine measurement fixture gold set',
      target: '>95%',
      observed: `${(minPrecision / 10).toFixed(2)}%`,
      status,
      provenance,
    }),
  );
}

function metricJurisdictionCoverage(
  root: string,
  paths: SkyReyAssurancePaths,
  provenance: AssuranceProvenance,
): SkyReyGoNoGoMetricV1 {
  const coverage = readJsonFile(join(root, paths.jurisdictionCoverageJson)) as {
    readonly jurisdictionsAtKappaMin: readonly string[];
  };
  const count = coverage.jurisdictionsAtKappaMin.length;
  const status: GoNoGoMetricStatus = count >= 50 ? 'MET' : 'NOT_MET';
  return withCounts(
    Object.freeze({
      metricId: 'jurisdiction_coverage_kappa_min',
      definition: 'Jurisdictions meeting κ_min coverage for civic measures publication.',
      dataSource: paths.jurisdictionCoverageJson,
      target: '50',
      observed: String(count),
      status,
      provenance,
    }),
  );
}

/** Fixture due-process dossier outcomes (simulation). */
const DUE_PROCESS_FIXTURE = Object.freeze({ filed: 40, withinOneChallengeCycle: 34 });

function metricDueProcessRebuttals(provenance: AssuranceProvenance): SkyReyGoNoGoMetricV1 {
  const pct = (DUE_PROCESS_FIXTURE.withinOneChallengeCycle * 100) / DUE_PROCESS_FIXTURE.filed;
  const status: GoNoGoMetricStatus = pct > 90 ? 'MET' : 'NOT_MET';
  return withCounts(
    Object.freeze({
      metricId: 'due_process_rebuttals_one_cycle',
      definition: 'Institutional rebuttals filed and anchored within one challenge cycle.',
      dataSource: 'claim-engine due-process simulation fixture',
      target: '>90%',
      observed: `${pct.toFixed(2)}%`,
      status,
      provenance,
    }),
  );
}

function metricInstitutionalDemand(
  root: string,
  paths: SkyReyAssurancePaths,
  provenance: AssuranceProvenance,
): SkyReyGoNoGoMetricV1 {
  const contracts = readJsonFile(join(root, paths.operatorContractsJson)) as readonly { readonly contractDigest?: string }[];
  const demand = contracts.filter((row) => typeof row.contractDigest === 'string' && row.contractDigest.length === 64).length;
  const status: GoNoGoMetricStatus = demand >= 3 ? 'MET' : 'NOT_MET';
  return withCounts(
    Object.freeze({
      metricId: 'institutional_demand_operator_contracts',
      definition: 'Active institutional integrity API demand backed by operator contract digests only.',
      dataSource: paths.operatorContractsJson,
      target: '>=3',
      observed: String(demand),
      status,
      provenance,
    }),
  );
}

export function decideGoFromMetrics(metrics: readonly SkyReyGoNoGoMetricV1[]): 'GO' | 'NO_GO' {
  return metrics.every((m) => m.countsForGo) ? 'GO' : 'NO_GO';
}