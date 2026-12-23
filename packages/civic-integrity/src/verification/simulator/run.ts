import { applyCollusionCaps } from '../collusion.ts';
import { mergeEpochTracks, runVerificationEpoch } from '../epoch.ts';
import { digestPobvParameterSet, POBV_DEFAULT_ADVERSARIAL_FLOORS } from '../params.ts';
import type { PobvAdversarialFloors } from '../params.ts';
import { emissionShareByPseudonym } from '../settlement.ts';
import { createTrackRecordState, trackRecordInfluenceQ32 } from '../track-record.ts';
import type { EpochSettlementRow } from '../types.ts';
import { collectScenarioOutcomes } from './metrics.ts';
import { buildPobvAdversarialReport, type PobvScenarioReportRow } from './release-report.ts';
import {
  buildScenarioWorld,
  CI_SCENARIO_MATRIX,
  type ScenarioDefinition,
} from './scenarios.ts';

export type ScenarioRunSummary = {
  readonly scenarioId: ScenarioDefinition['id'];
  readonly seed: string;
  readonly reportDigest: string;
  readonly scenarioRow: PobvScenarioReportRow;
  readonly rows: readonly EpochSettlementRow[];
  readonly coTimingEnabledEffect?: {
    readonly brigadePairsWithout: number;
    readonly brigadePairsWith: number;
  };
};

export function runScenario(def: ScenarioDefinition): ScenarioRunSummary {
  const world = buildScenarioWorld(def);
  let track = new Map<string, ReturnType<typeof createTrackRecordState>>();
  const allRows: EpochSettlementRow[] = [];
  let lastGateOutcomes: ReturnType<typeof runVerificationEpoch>['gateOutcomes'] = [];
  for (let e = 0; e < def.epochCount; e += 1) {
    const epochId = `epoch.${def.id}.${e}`;
    const infiltrationHonest = world.infiltrationHonestEpochs ?? 0;
    const verifiers =
      def.id === 'slow_infiltration' && e < infiltrationHonest
        ? world.verifiers.map((v) => (v.isAttacker ? { ...v, isAttacker: false } : v))
        : world.verifiers;
    const leak = def.id === 'herding_commit_reveal' && e === 0;

    const result = runVerificationEpoch(
      {
        epochId,
        epochIndex: BigInt(e + 1),
        scenarioSeed: def.seed,
        params: def.params,
        verifiers,
        claims: world.claims,
        goldClaims: world.goldClaims,
        ballotsPerClaim: world.ballotsPerClaim,
        noiseScaleQ32: world.noiseScaleQ32,
        ...(world.burstCommitters ? { burstCommitters: world.burstCommitters } : {}),
        ...(leak ? { leakPartialTallies: true } : {}),
      },
      track,
    );
    track = new Map(mergeEpochTracks(track, result.trackRecords));
    lastGateOutcomes = result.gateOutcomes;
    allRows.push(...result.settlementRows);
  }

  const metricsEpoch = runVerificationEpoch(
    {
      epochId: `epoch.${def.id}.metrics`,
      epochIndex: BigInt(def.epochCount + 1),
      scenarioSeed: def.seed,
      params: def.params,
      verifiers: world.verifiers,
      claims: world.claims,
      goldClaims: [],
      ballotsPerClaim: world.ballotsPerClaim,
      noiseScaleQ32: world.noiseScaleQ32,
      ...(world.burstCommitters ? { burstCommitters: world.burstCommitters } : {}),
    },
    track,
  );

  const attackerPseudonyms = new Set(world.verifiers.filter((v) => v.isAttacker).map((v) => v.pseudonym));
  const honestPseudonyms = new Set(world.verifiers.filter((v) => !v.isAttacker).map((v) => v.pseudonym));

  const baseInfluence = new Map<string, bigint>();
  for (const verifier of world.verifiers) {
    const state = track.get(verifier.pseudonym) ?? createTrackRecordState();
    baseInfluence.set(verifier.pseudonym, trackRecordInfluenceQ32(state));
  }

  const issuerIdByPseudonym = new Map(world.verifiers.map((v) => [v.pseudonym, v.issuerId] as const));
  const withoutTiming = applyCollusionCaps({
    ballots: metricsEpoch.revealedBallots,
    baseInfluenceQ32: baseInfluence,
    params: { ...def.params, coTiming: { ...def.params.coTiming, enabled: false } },
    committedBallots: metricsEpoch.revealedBallots,
    issuerIdByPseudonym,
  });
  const withTiming = applyCollusionCaps({
    ballots: metricsEpoch.revealedBallots,
    baseInfluenceQ32: baseInfluence,
    params: { ...def.params, coTiming: { ...def.params.coTiming, enabled: true } },
    committedBallots: metricsEpoch.revealedBallots,
    issuerIdByPseudonym,
  });

  let attackerInfluence = 0n;
  let totalInfluence = 0n;
  const flagged = new Set<string>();
  for (const [pseudo, capped] of withoutTiming.cappedInfluenceByPseudonym) {
    totalInfluence += capped;
    if (attackerPseudonyms.has(pseudo)) {
      attackerInfluence += capped;
    }
    const base = baseInfluence.get(pseudo) ?? 0n;
    if (capped < base) {
      flagged.add(pseudo);
    }
  }

  const emissionMap = emissionShareByPseudonym(allRows, BigInt(def.epochCount));
  let attackerEmission = 0n;
  let totalEmission = 0n;
  for (const [epochPseudo, qty] of emissionMap) {
    totalEmission += qty;
    const parts = epochPseudo.split('.');
    const basePseudo = parts.slice(3).join('.');
    if (attackerPseudonyms.has(basePseudo)) {
      attackerEmission += qty;
    }
  }

  const metrics = collectScenarioOutcomes({
    outcomes: lastGateOutcomes.map((g) => ({
      bridging: g.bridging,
      claimIsTarget: world.claims.some((c) => c.claimId === g.bridging.claimId && c.isTargetPartisan),
    })),
    attackerPseudonyms,
    flaggedPseudonyms: flagged,
    honestPseudonyms,
    attackerInfluenceAfterCap: attackerInfluence,
    totalInfluenceAfterCap: totalInfluence,
    attackerEmissionMinor: attackerEmission,
    totalEmissionMinor: totalEmission,
    bootstrapSeed: def.seed,
  });

  const scenarioRow: PobvScenarioReportRow = Object.freeze({
    scenarioId: def.id,
    seed: def.seed,
    metrics,
  });

  const report = buildPobvAdversarialReport({
    reportId: `pobv.adversarial.${def.id}.${def.seed}`,
    params: def.params,
    parameterSetDigest: digestPobvParameterSet(def.params),
    scenarioRows: Object.freeze([scenarioRow]),
    floors: POBV_DEFAULT_ADVERSARIAL_FLOORS,
  });

  const base = Object.freeze({
    scenarioId: def.id,
    seed: def.seed,
    reportDigest: report.reportDigest,
    scenarioRow,
    rows: Object.freeze(allRows),
  });
  if (def.id !== 'timing_bursts') {
    return base;
  }
  return Object.freeze({
    ...base,
    coTimingEnabledEffect: Object.freeze({
      brigadePairsWithout: withoutTiming.brigadePairsJoined,
      brigadePairsWith: withTiming.brigadePairsJoined,
    }),
  });
}

export function runCiScenarioMatrix(): readonly ScenarioRunSummary[] {
  return Object.freeze(CI_SCENARIO_MATRIX.map((def) => runScenario(def)));
}

export function buildParameterSetReleaseReport(input: {
  readonly reportId: string;
  readonly params: ScenarioDefinition['params'];
  readonly scenarioRows: readonly PobvScenarioReportRow[];
  readonly floors: PobvAdversarialFloors;
}) {
  return buildPobvAdversarialReport({
    reportId: input.reportId,
    params: input.params,
    parameterSetDigest: digestPobvParameterSet(input.params),
    scenarioRows: input.scenarioRows,
    floors: input.floors,
  });
}