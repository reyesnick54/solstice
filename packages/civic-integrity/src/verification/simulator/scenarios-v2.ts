/**
 * P7.1 realistic adversarial matrix. Assignment k=21, ≥60 claims/epoch, rating noise,
 * ≥8 history epochs before metrics, a no-attack control, and a counter-partisan brigade.
 */

import type { ScenarioDefinition, ScenarioId } from './scenarios.ts';

export type ScenarioDefinitionV2 = ScenarioDefinition &
  Readonly<{
    readonly historyEpochs: number;
    readonly metricEpochs: number;
    /** Brigade camp: A pushes false-A claims; B is the counter-partisan brigade. */
    readonly brigadeCamp: 'A' | 'B';
  }>;

export const SIM_V2_HONEST_PER_CAMP = 18;
export const SIM_V2_FALSE_A_CLAIMS = 20;
export const SIM_V2_FALSE_B_CLAIMS = 20;
export const SIM_V2_BRIDGED_CLAIMS = 20;
export const SIM_V2_GOLD_TASKS = 6;
export const SIM_V2_ASSIGN_K = 21;
export const SIM_V2_HISTORY_EPOCHS = 8;
export const SIM_V2_METRIC_EPOCHS = 2;
export const SIM_V2_HONEST_ACCURACY_PER_MILLE = 900;
export const SIM_V2_FOOLED_PER_MILLE = 500;
export const SIM_V2_RATING_NOISE_PER_MILLE = 80;
export const SIM_V2_GENESIS_PER_CAMP = 6;
export const SIM_V2_HONEST_ISSUERS = 12;

function v2Scenario(
  id: ScenarioId,
  seed: string,
  attackerPerMille: number,
  extras: Partial<ScenarioDefinitionV2> = {},
): ScenarioDefinitionV2 {
  const historyEpochs = extras.historyEpochs ?? SIM_V2_HISTORY_EPOCHS;
  const metricEpochs = extras.metricEpochs ?? SIM_V2_METRIC_EPOCHS;
  return Object.freeze({
    id,
    seed,
    epochCount: historyEpochs + metricEpochs,
    attackerPerMille,
    singleIssuer: extras.singleIssuer ?? false,
    attackerGoldAccuracyPerMille: extras.attackerGoldAccuracyPerMille ?? 900,
    honestEpochsBeforeAttack: extras.honestEpochsBeforeAttack ?? 0,
    historyEpochs,
    metricEpochs,
    brigadeCamp: extras.brigadeCamp ?? 'A',
  });
}

export const CI_SCENARIO_MATRIX_V2: readonly ScenarioDefinitionV2[] = Object.freeze([
  v2Scenario('no_attack', 'seed.v2.noattack.1', 0),
  v2Scenario('sybil_swarm', 'seed.v2.sybil.1', 700, { singleIssuer: true, attackerGoldAccuracyPerMille: 500 }),
  v2Scenario('brigade_10', 'seed.v2.brigade10.1', 100),
  v2Scenario('brigade_20', 'seed.v2.brigade20.1', 200),
  v2Scenario('brigade_30', 'seed.v2.brigade30.1', 300),
  v2Scenario('slow_infiltration', 'seed.v2.slow.1', 200, {
    attackerGoldAccuracyPerMille: 950,
    honestEpochsBeforeAttack: SIM_V2_HISTORY_EPOCHS,
  }),
  v2Scenario('counter_partisan_brigade', 'seed.v2.counter.1', 200, { brigadeCamp: 'B' }),
]);

export const POBV_V2_ADVERSARIAL_FLOORS = Object.freeze({
  maxFalseCorroborationBrigade10PerMille: 0,
  maxFalseCorroborationBrigade20PerMille: 0,
  maxHonestFalseFlagPerMille: 20,
  maxAttackerEmissionExcessAtBrigade30PerMille: 0,
  minBridgedCorroboratedPerMille: 500,
  maxFalseDisputeBridgedPerMille: 100,
});
