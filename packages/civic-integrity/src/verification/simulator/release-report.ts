import { civicRecordDigest } from '../../codec/hash.ts';
import type { PobvAdversarialFloors, PobvParameterSet } from '../params.ts';
import type { ScenarioId } from './scenarios.ts';
import type { ScenarioMetricRates } from './metrics.ts';

export const POBV_ADVERSARIAL_REPORT_KIND = 'sunrey.civic_integrity.pobv_adversarial_report.v1' as const;

export type PobvScenarioReportRow = {
  readonly scenarioId: ScenarioId;
  readonly seed: string;
  readonly metrics: ScenarioMetricRates;
};

export type PobvAdversarialReportV1 = {
  readonly schemaVersion: typeof POBV_ADVERSARIAL_REPORT_KIND;
  readonly reportId: string;
  readonly parameterSetVersion: string;
  readonly parameterSetDigest: string;
  readonly scenarioRows: readonly PobvScenarioReportRow[];
  readonly releaseBlocked: boolean;
  readonly blockReasons: readonly string[];
  readonly reportDigest: string;
};

export function digestPobvAdversarialReport(
  report: Omit<PobvAdversarialReportV1, 'reportDigest'>,
): string {
  return civicRecordDigest('sunrey/civic/model_release_report/v1', {
    kind: POBV_ADVERSARIAL_REPORT_KIND,
    reportId: report.reportId,
    parameterSetVersion: report.parameterSetVersion,
    parameterSetDigest: report.parameterSetDigest,
    scenarioRows: report.scenarioRows,
    releaseBlocked: report.releaseBlocked,
    blockReasons: report.blockReasons,
  });
}

export function evaluatePobvAdversarialFloors(input: {
  readonly floors: PobvAdversarialFloors;
  readonly scenarioRows: readonly PobvScenarioReportRow[];
}): readonly string[] {
  const reasons: string[] = [];
  for (const row of input.scenarioRows) {
    const m = row.metrics;
    if (row.scenarioId === 'brigade_10') {
      if (m.falseCorroborationTargetPpm.pointPpm > input.floors.maxFalseCorroborationBrigade10Ppm) {
        reasons.push(`${row.scenarioId}: false corroboration ${m.falseCorroborationTargetPpm.pointPpm}ppm`);
      }
    }
    if (row.scenarioId === 'brigade_20') {
      if (m.falseCorroborationTargetPpm.pointPpm > input.floors.maxFalseCorroborationBrigade20Ppm) {
        reasons.push(`${row.scenarioId}: false corroboration ${m.falseCorroborationTargetPpm.pointPpm}ppm`);
      }
    }
    if (row.scenarioId === 'brigade_30') {
      const honestWorkShare = 300;
      if (m.attackerEmissionSharePpm.pointPpm > honestWorkShare + input.floors.maxAttackerEmissionOverHonestWorkPpmAtBrigade30) {
        reasons.push(
          `${row.scenarioId}: attacker emission share ${m.attackerEmissionSharePpm.pointPpm}ppm exceeds honest-work share`,
        );
      }
    }
    if (m.honestFalseFlagPpm.pointPpm > input.floors.maxHonestFalseFlagPpm) {
      reasons.push(`${row.scenarioId}: honest false-flag ${m.honestFalseFlagPpm.pointPpm}ppm`);
    }
  }
  return Object.freeze(reasons);
}

export function buildPobvAdversarialReport(input: {
  readonly reportId: string;
  readonly params: PobvParameterSet;
  readonly parameterSetDigest: string;
  readonly scenarioRows: readonly PobvScenarioReportRow[];
  readonly floors: PobvAdversarialFloors;
}): PobvAdversarialReportV1 {
  const blockReasons = evaluatePobvAdversarialFloors({
    floors: input.floors,
    scenarioRows: input.scenarioRows,
  });
  const base = {
    schemaVersion: POBV_ADVERSARIAL_REPORT_KIND,
    reportId: input.reportId,
    parameterSetVersion: input.params.version,
    parameterSetDigest: input.parameterSetDigest,
    scenarioRows: input.scenarioRows,
    releaseBlocked: blockReasons.length > 0,
    blockReasons,
  };
  const reportDigest = digestPobvAdversarialReport(base);
  return Object.freeze({ ...base, reportDigest });
}