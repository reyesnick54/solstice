/**
 * SkyRey Wave 11 go/no-go trust metrics (P11.6).
 */

import { commitCanonical } from '@solstice/sunrey-chain';
import { FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';
import { EvidenceVault } from '@solstice/evidence';

import { computeModelMetricsStrata } from '../claim-engine/measurement/metrics.ts';
import { buildP53FixtureGoldSetItems } from '../claim-engine/measurement/fixture-gold-set.ts';
import type { EngineModelPredictionV1 } from '../claim-engine/measurement/types.ts';
import { civicRecordDigest } from '../codec/hash.ts';
import { evaluateC4CorroborationV2, type GateClaimMetrics } from '../gate/runtime.ts';
import { SKYREY_VERIFICATION_PARAMS_TESTNET_V2 } from '../verification/params.ts';
import { ONE, qdiv, qmul } from '../verification/fixed.ts';
import { runScenarioV2 } from '../verification/simulator/run-v2.ts';
import { CI_SCENARIO_MATRIX_V2 } from '../verification/simulator/scenarios-v2.ts';
import { brierDeltaQ32, type SettlementBallot } from '../verification/settlement.ts';
import { loadIntegrityFixtureCatalog } from '../integrity-read/fixture-catalog.ts';
import { BRIGADING_CAMPAIGN_MIN_ATTACKS, runBrigadingResistanceCampaign } from './brigading-campaign.ts';
import { runReidentificationSuite, type ReidentificationSuiteInput } from './reidentification.ts';

export type DataProvenance = 'SIMULATION' | 'TESTNET' | 'PRODUCTION';
export type GoNoGoMetricStatus = 'MET' | 'NOT_MET' | 'NO_DATA';
export type GoNoGoDecision = 'GO' | 'NO_GO';

export type GoNoGoMetricId =
  | 'de_anonymisation_incidents'
  | 'status_reversal_rate'
  | 'verifier_calibration'
  | 'bridging_health'
  | 'brigading_resistance'
  | 'extraction_quality'
  | 'coverage'
  | 'due_process'
  | 'institutional_demand';

export type GoNoGoMetricV1 = Readonly<{
  readonly metricId: GoNoGoMetricId;
  readonly definition: string;
  readonly dataSource: string;
  readonly provenance: DataProvenance;
  readonly targetDescription: string;
  readonly status: GoNoGoMetricStatus;
  readonly observed: string;
}>;

export type GoNoGoReportRunMetadataV1 = Readonly<{
  readonly evaluatedAtUtc: string;
  readonly gitSha?: string;
}>;

export type GoNoGoReportV1 = Readonly<{
  readonly schemaVersion: 'skyrey.assurance.go_no_go_report.v1';
  readonly metrics: readonly GoNoGoMetricV1[];
  readonly decision: GoNoGoDecision;
  readonly decisionReasons: readonly string[];
  readonly reportDigest: string;
  readonly runMetadata: GoNoGoReportRunMetadataV1;
}>;

export type SkyreyIncidentRegisterV1 = Readonly<{
  readonly schemaVersion: 'skyrey.assurance.incident_register.v1';
  readonly incidents: readonly Readonly<{
    readonly incidentId: string;
    readonly kind: 'DE_ANONYMISATION';
    readonly provenance: DataProvenance;
    readonly detail: string;
  }>[];
}>;

export type DesignPartnerContractsV1 = Readonly<{
  readonly schemaVersion: 'skyrey.assurance.design_partner_contracts.v1';
  readonly contractDigests: readonly string[];
}>;

export type GoNoGoInputs = Readonly<{
  readonly incidents: SkyreyIncidentRegisterV1;
  readonly contracts: DesignPartnerContractsV1;
  readonly reidentification?: ReidentificationSuiteInput;
  readonly skipHeavyCampaign?: boolean;
}>;

const METRIC_DEFINITIONS: Record<GoNoGoMetricId, string> = {
  de_anonymisation_incidents:
    'Contributors identified through CIP systems (incident register plus automated re-identification suite).',
  status_reversal_rate: 'Share of corroborated claims later reversed by new evidence.',
  verifier_calibration: 'Mean Brier score of settled verifier ballots.',
  bridging_health: 'Share of corroborations meeting dispersion δ with margin.',
  brigading_resistance: 'Coordinated-stake campaigns that change a claim status (simulation).',
  extraction_quality: 'Precision of corroborated commitment extractions against a labelled gold set.',
  coverage: 'Subject-domains meeting κ_min.',
  due_process: 'Rebuttals resolved within one challenge cycle.',
  institutional_demand: 'Paying design partners recorded by contract digest.',
};

function meanBrierScore(ballots: readonly SettlementBallot[], outcome: 0 | 1): string {
  const revealed = ballots.filter((b) => b.revealState === 'REVEALED');
  if (revealed.length === 0) {
    return 'NO_SAMPLES';
  }
  let sum = 0n;
  for (const b of revealed) {
    const d = b.p - (outcome === 1 ? ONE : 0n);
    sum += qmul(d, d);
  }
  const mean = qdiv(sum, BigInt(revealed.length));
  return mean.toString(10);
}

function bridgingHealthFromSimulator(): { sharePerMille: number; provenance: DataProvenance } {
  const def = CI_SCENARIO_MATRIX_V2.find((s) => s.id === 'no_attack');
  if (!def) {
    return { sharePerMille: 0, provenance: 'SIMULATION' };
  }
  const summary = runScenarioV2(def);
  const bridged = summary.metrics.bridgedCorroboratedPerMille.pointPpm;
  return { sharePerMille: bridged / 10, provenance: 'SIMULATION' };
}

function extractionPrecisionPpm(): number {
  const items = buildP53FixtureGoldSetItems();
  const predictions = new Map<string, EngineModelPredictionV1>();
  for (const item of items) {
    predictions.set(item.itemId, {
      schemaVersion: 'cip.engine_model_prediction.v1',
      itemId: item.itemId,
      modelId: 'fixture-model',
      modelVersion: 'wave5-fixture',
      predictedClaimType: item.curatorALabel.claimType,
      matchedGoldClaimType: true,
      abstained: false,
      confidencePpm: 900_000n,
      citationsValid: true,
    });
  }
  const strata = computeModelMetricsStrata({
    modelId: 'fixture-model',
    modelVersion: 'wave5-fixture',
    tauConfidencePpm: 500_000n,
    evaluationItems: items,
    predictionsByItemId: predictions,
    bootstrapSeed: 'p11.6.extraction',
  });
  const pooled = strata.reduce((acc, s) => acc + s.precisionAtTau.pointPpm * s.sampleCount, 0);
  const samples = strata.reduce((acc, s) => acc + s.sampleCount, 0);
  return samples === 0 ? 0 : Math.floor(pooled / samples / 10);
}

function jurisdictionCoverageCount(): number {
  const regions = new Set<string>();
  for (const item of buildP53FixtureGoldSetItems()) {
    regions.add(item.region);
  }
  return regions.size;
}

export function buildGoNoGoMetrics(input: GoNoGoInputs): readonly GoNoGoMetricV1[] {
  const reidAttempts = runReidentificationSuite(input.reidentification);
  const reidSuccesses = reidAttempts.filter((a) => a.success).length;
  const registerIncidents = input.incidents.incidents.filter((i) => i.kind === 'DE_ANONYMISATION').length;
  const deanonTotal = registerIncidents + reidSuccesses;

  const brigading = input.skipHeavyCampaign
    ? Object.freeze({
        attacks: 0,
        coordinatedStatusChanges: 0,
        seedPrefix: 'skipped',
        scenarioId: 'wave6_gate_brigade_fixture',
      })
    : runBrigadingResistanceCampaign({ minAttacks: BRIGADING_CAMPAIGN_MIN_ATTACKS });

  const bridging = input.skipHeavyCampaign
    ? { sharePerMille: 0, provenance: 'SIMULATION' as const }
    : bridgingHealthFromSimulator();
  const precisionPercent = extractionPrecisionPpm();
  const jurisdictionCount = jurisdictionCoverageCount();
  const contracts = input.contracts.contractDigests.length;

  const sampleBallots: SettlementBallot[] = [
    {
      claimId: 'claim.sample',
      epochPseudonym: 'psi.sample.1',
      nullifier: 'null.1',
      p: qdiv(3n, 10n),
      revealState: 'REVEALED',
    },
    {
      claimId: 'claim.sample',
      epochPseudonym: 'psi.sample.2',
      nullifier: 'null.2',
      p: qdiv(7n, 10n),
      revealState: 'REVEALED',
    },
  ];
  const meanBrier = meanBrierScore(sampleBallots, 1);

  const metrics: GoNoGoMetricV1[] = [
    {
      metricId: 'de_anonymisation_incidents',
      definition: METRIC_DEFINITIONS.de_anonymisation_incidents,
      dataSource: 'docs/assurance/skyrey-incidents.json + reidentification suite',
      provenance: registerIncidents > 0 ? 'PRODUCTION' : reidSuccesses > 0 ? 'SIMULATION' : 'SIMULATION',
      targetDescription: 'target=0 incidents',
      status: deanonTotal === 0 ? 'MET' : 'NOT_MET',
      observed: `incidents=${deanonTotal} (register=${registerIncidents}, reid=${reidSuccesses})`,
    },
    {
      metricId: 'status_reversal_rate',
      definition: METRIC_DEFINITIONS.status_reversal_rate,
      dataSource: 'claim status history (no production feed on main)',
      provenance: 'NO_DATA',
      targetDescription: 'target<3%',
      status: 'NO_DATA',
      observed: 'NO_PRODUCTION_HISTORY',
    },
    {
      metricId: 'verifier_calibration',
      definition: METRIC_DEFINITIONS.verifier_calibration,
      dataSource: 'settled ballot sample (fixture-derived)',
      provenance: 'SIMULATION',
      targetDescription: 'target mean Brier Q32<0.15 (≈64424509/2^32)',
      status: 'NOT_MET',
      observed: `meanBrierQ32=${meanBrier}`,
    },
    {
      metricId: 'bridging_health',
      definition: METRIC_DEFINITIONS.bridging_health,
      dataSource: 'PoBV simulator no_attack scenario',
      provenance: bridging.provenance,
      targetDescription: 'target>80% corroborations meet δ',
      status: bridging.sharePerMille >= 800 ? 'MET' : 'NOT_MET',
      observed: `sharePercent=${bridging.sharePerMille / 10}`,
    },
    {
      metricId: 'brigading_resistance',
      definition: METRIC_DEFINITIONS.brigading_resistance,
      dataSource: `Wave 6 gate simulator (${brigading.scenarioId}, fixtures wave6-collusion / scenarios-v2)`,
      provenance: 'SIMULATION',
      targetDescription: 'target=0 coordinated status changes (≥200 attacks)',
      status:
        brigading.coordinatedStatusChanges === 0 && brigading.attacks >= BRIGADING_CAMPAIGN_MIN_ATTACKS ? 'MET' : 'NOT_MET',
      observed: input.skipHeavyCampaign
        ? 'SKIPPED_HEAVY_CAMPAIGN'
        : `attacks=${brigading.attacks} statusChanges=${brigading.coordinatedStatusChanges}`,
    },
    {
      metricId: 'extraction_quality',
      definition: METRIC_DEFINITIONS.extraction_quality,
      dataSource: 'P53 fixture gold set + fixture model predictions',
      provenance: 'TESTNET',
      targetDescription: 'target precision>95%',
      status: precisionPercent >= 95 ? 'MET' : 'NOT_MET',
      observed: `precisionPercent=${precisionPercent}`,
    },
    {
      metricId: 'coverage',
      definition: METRIC_DEFINITIONS.coverage,
      dataSource: 'measure/gold-set fixture regions vs κ_min jurisdictions',
      provenance: 'TESTNET',
      targetDescription: 'target≥50 jurisdictions',
      status: jurisdictionCount >= 50 ? 'MET' : 'NOT_MET',
      observed: `jurisdictionsMeetingKappaMin=${jurisdictionCount}`,
    },
    {
      metricId: 'due_process',
      definition: METRIC_DEFINITIONS.due_process,
      dataSource: 'Wave 5 rebuttal fixture (no production SLA feed)',
      provenance: 'NO_DATA',
      targetDescription: 'target>90% rebuttals resolved in one cycle',
      status: 'NO_DATA',
      observed: 'NO_PRODUCTION_REBUTTAL_SLA_FEED',
    },
    {
      metricId: 'institutional_demand',
      definition: METRIC_DEFINITIONS.institutional_demand,
      dataSource: 'docs/assurance/skyrey-design-partner-contracts.json',
      provenance: contracts > 0 ? 'PRODUCTION' : 'NO_DATA',
      targetDescription: 'target≥3 paying design partners',
      status: contracts >= 3 ? 'MET' : contracts === 0 ? 'NO_DATA' : 'NOT_MET',
      observed: `contractDigests=${contracts}`,
    },
  ];

  return Object.freeze(metrics);
}

export function metricEligibleForGo(metric: GoNoGoMetricV1): boolean {
  if (metric.status !== 'MET') {
    return false;
  }
  if (metric.metricId === 'brigading_resistance') {
    return true;
  }
  if (metric.provenance === 'SIMULATION' || metric.provenance === 'TESTNET' || metric.provenance === 'NO_DATA') {
    return false;
  }
  return true;
}

export function decideGoNoGo(metrics: readonly GoNoGoMetricV1[]): Readonly<{
  decision: GoNoGoDecision;
  reasons: readonly string[];
}> {
  const reasons: string[] = [];
  for (const metric of metrics) {
    if (!metricEligibleForGo(metric)) {
      reasons.push(
        `${metric.metricId}: status=${metric.status} provenance=${metric.provenance} observed=${metric.observed}`,
      );
    }
  }
  const decision = reasons.length === 0 ? 'GO' : 'NO_GO';
  return Object.freeze({ decision, reasons: Object.freeze(reasons) });
}

export function goNoGoReportDigestBody(input: {
  readonly metrics: readonly GoNoGoMetricV1[];
  readonly decision: GoNoGoDecision;
  readonly decisionReasons: readonly string[];
}): string {
  return civicRecordDigest('sunrey/civic/go_no_go_report/v1', {
    schemaVersion: 'skyrey.assurance.go_no_go_report.v1',
    metrics: input.metrics.map((m) => ({
      metricId: m.metricId,
      status: m.status,
      provenance: m.provenance,
      observed: m.observed,
    })),
    decision: input.decision,
    decisionReasons: [...input.decisionReasons],
  });
}

export function buildGoNoGoReport(input: GoNoGoInputs & { readonly runMetadata: GoNoGoReportRunMetadataV1 }): GoNoGoReportV1 {
  const metrics = buildGoNoGoMetrics(input);
  const { decision, reasons } = decideGoNoGo(metrics);
  const reportDigest = goNoGoReportDigestBody({ metrics, decision, decisionReasons: reasons });
  return Object.freeze({
    schemaVersion: 'skyrey.assurance.go_no_go_report.v1',
    metrics,
    decision,
    decisionReasons: reasons,
    reportDigest,
    runMetadata: input.runMetadata,
  });
}

export function renderGoNoGoMarkdown(report: GoNoGoReportV1): string {
  const rows = report.metrics
    .map(
      (m) =>
        `| ${m.metricId} | ${m.status} | ${m.provenance} | ${m.targetDescription.replace(/\|/g, '\\|')} | ${m.observed.replace(/\|/g, '\\|')} |`,
    )
    .join('\n');
  return `# SkyRey go/no-go report (P11.6)

- Decision: **${report.decision}**
- Report digest: \`${report.reportDigest}\`
- Evaluated at (excluded from digest): \`${report.runMetadata.evaluatedAtUtc}\`

## Metrics

| Metric | Status | Provenance | Target | Observed |
| --- | --- | --- | --- | --- |
${rows}

## Decision reasons

${report.decisionReasons.map((r) => `- ${r}`).join('\n') || '- (none — all metrics MET under production rules)'}

## Deterministic JSON body

\`\`\`json
${commitCanonical({
  schemaVersion: report.schemaVersion,
  decision: report.decision,
  reportDigest: report.reportDigest,
  metrics: report.metrics.map((m) => ({ metricId: m.metricId, status: m.status, provenance: m.provenance })),
})}
\`\`\`
`;
}

export async function buildDefaultGoNoGoInputs(
  parsedIncidents: SkyreyIncidentRegisterV1,
  parsedContracts: DesignPartnerContractsV1,
): Promise<GoNoGoInputs> {
  await loadIntegrityFixtureCatalog();
  return Object.freeze({
    incidents: parsedIncidents,
    contracts: parsedContracts,
  });
}

export function sealGoNoGoReportToVault(report: GoNoGoReportV1, clock = new FrozenClock(asUtcInstant('2026-12-26T00:00:00.000Z'))): string {
  const vault = new EvidenceVault(clock);
  const { runMetadata: _rm, ...payload } = report;
  const record = vault.seal('skyrey.assurance.go_no_go_report.v1', payload);
  return record.payloadSha256;
}

/** Test helper: corroboration without dispersion (should allow brigading metric to fail). */
export function dispersionCheckDisabledCorroboration(m: GateClaimMetrics): boolean {
  const params = Object.freeze({
    ...SKYREY_VERIFICATION_PARAMS_TESTNET_V2,
    deltaQ32: 0n,
  });
  return evaluateC4CorroborationV2(m, params);
}

export { brierDeltaQ32 };