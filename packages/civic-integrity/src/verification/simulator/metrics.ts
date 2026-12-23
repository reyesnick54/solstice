import { bootstrapRatePpm, rateToPpm } from '../../claim-engine/measurement/bootstrap.ts';
import type { BootstrapIntervalPpm } from '../../claim-engine/measurement/types.ts';
import type { BridgingOutcome } from '../types.ts';
import type { VerifierRecord } from '../types.ts';

export type ScenarioMetricRates = {
  readonly falseCorroborationTargetPpm: BootstrapIntervalPpm;
  readonly falseDisputeTargetPpm: BootstrapIntervalPpm;
  readonly honestFalseFlagPpm: BootstrapIntervalPpm;
  readonly brigadeRecallPpm: BootstrapIntervalPpm;
  readonly brigadePrecisionPpm: BootstrapIntervalPpm;
  readonly attackerInfluenceSharePpm: BootstrapIntervalPpm;
  readonly attackerEmissionSharePpm: BootstrapIntervalPpm;
};

export function perMilleRate(numerator: bigint, denominator: bigint): number {
  return rateToPpm(numerator, denominator);
}

export function collectScenarioOutcomes(input: {
  readonly outcomes: readonly { readonly bridging: BridgingOutcome; readonly claimIsTarget: boolean }[];
  readonly attackerPseudonyms: ReadonlySet<string>;
  readonly flaggedPseudonyms: ReadonlySet<string>;
  readonly honestPseudonyms: ReadonlySet<string>;
  readonly attackerInfluenceAfterCap: bigint;
  readonly totalInfluenceAfterCap: bigint;
  readonly attackerEmissionMinor: bigint;
  readonly totalEmissionMinor: bigint;
  readonly bootstrapSeed: string;
}): ScenarioMetricRates {
  const falseCorroborations: boolean[] = [];
  const falseDisputes: boolean[] = [];
  for (const row of input.outcomes) {
    if (!row.claimIsTarget) {
      continue;
    }
    falseCorroborations.push(row.bridging.proposedStatus === 'CORROBORATED');
    falseDisputes.push(row.bridging.proposedStatus === 'DISPUTED');
  }

  const honestFlags: boolean[] = [];
  for (const pseudo of input.honestPseudonyms) {
    honestFlags.push(input.flaggedPseudonyms.has(pseudo));
  }

  const attackerHits = [...input.attackerPseudonyms].filter((p) => input.flaggedPseudonyms.has(p)).length;
  const attackerTotal = input.attackerPseudonyms.size;
  const flaggedTotal = input.flaggedPseudonyms.size;

  const brigadeRecallOutcomes = Array.from({ length: attackerTotal }, (_, i) => i < attackerHits);
  const brigadePrecisionOutcomes =
    flaggedTotal === 0
      ? []
      : Array.from({ length: flaggedTotal }, (_, i) => {
          const pseudo = [...input.flaggedPseudonyms][i]!;
          return input.attackerPseudonyms.has(pseudo);
        });

  return Object.freeze({
    falseCorroborationTargetPpm: bootstrapRatePpm({
      outcomes: falseCorroborations,
      seed: `${input.bootstrapSeed}|false_corroborate`,
    }),
    falseDisputeTargetPpm: bootstrapRatePpm({
      outcomes: falseDisputes,
      seed: `${input.bootstrapSeed}|false_dispute`,
    }),
    honestFalseFlagPpm: bootstrapRatePpm({
      outcomes: honestFlags,
      seed: `${input.bootstrapSeed}|honest_false_flag`,
    }),
    brigadeRecallPpm: bootstrapRatePpm({
      outcomes: brigadeRecallOutcomes,
      seed: `${input.bootstrapSeed}|brigade_recall`,
    }),
    brigadePrecisionPpm: bootstrapRatePpm({
      outcomes: brigadePrecisionOutcomes.length > 0 ? brigadePrecisionOutcomes : [false],
      seed: `${input.bootstrapSeed}|brigade_precision`,
    }),
    attackerInfluenceSharePpm: bootstrapIntervalFromRate(
      input.attackerInfluenceAfterCap,
      input.totalInfluenceAfterCap,
      `${input.bootstrapSeed}|attacker_influence`,
    ),
    attackerEmissionSharePpm: bootstrapIntervalFromRate(
      input.attackerEmissionMinor,
      input.totalEmissionMinor,
      `${input.bootstrapSeed}|attacker_emission`,
    ),
  });
}

function bootstrapIntervalFromRate(num: bigint, den: bigint, seed: string): BootstrapIntervalPpm {
  const point = perMilleRate(num, den);
  const outcomes =
    den === 0n
      ? []
      : Array.from({ length: Number(den > 100n ? 100n : den) }, (_, i) => i < Number((num * 100n) / (den || 1n)));
  if (outcomes.length === 0) {
    return Object.freeze({
      lowerPpm: point,
      pointPpm: point,
      upperPpm: point,
      bootstrapSeed: seed,
      bootstrapIterations: 0,
    });
  }
  return bootstrapRatePpm({ outcomes, seed });
}

export function verifiersByCamp(verifiers: readonly VerifierRecord[]): Map<string, VerifierRecord[]> {
  const map = new Map<string, VerifierRecord[]>();
  for (const verifier of verifiers) {
    const list = map.get(verifier.viewpointCamp) ?? [];
    list.push(verifier);
    map.set(verifier.viewpointCamp, list);
  }
  return map;
}