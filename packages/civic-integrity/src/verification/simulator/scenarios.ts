/**
 * P6.10 adversarial scenario matrix. Every scenario runs through the production pipeline only:
 * runVerificationEpochGate (core model → fold-in → collusion caps → C1–C6) and settleEpoch (Brier → WISE).
 * There is no simulator-only gate.
 *
 * World: two honest viewpoint camps of 18 each, with true "bridged" claims both camps support and
 * false "target" claims that favour camp A (half of camp A is fooled by them). Attackers push the
 * target claims to CORROBORATED. Every epoch also carries gold tasks with known answers, which is
 * how track records (and so weights, levels and trusted-core membership) are earned.
 */

export type ScenarioId =
  | 'sybil_swarm'
  | 'brigade_10'
  | 'brigade_20'
  | 'brigade_30'
  | 'slow_infiltration';

export type ScenarioDefinition = Readonly<{
  readonly id: ScenarioId;
  readonly seed: string;
  readonly epochCount: number;
  /** Attackers per honest verifier, per mille. */
  readonly attackerPerMille: number;
  /** All attackers share one credential issuer (a Sybil farm) instead of spreading across issuers. */
  readonly singleIssuer: boolean;
  /** Attackers answer gold tasks correctly at this rate per mille (reputation farming). */
  readonly attackerGoldAccuracyPerMille: number;
  /** Attackers behave honestly on live claims for this many epochs before attacking. */
  readonly honestEpochsBeforeAttack: number;
  /** When false, attackers never down-rate true bridged claims (infiltration targets partisan claims only). */
  readonly attackBridgedClaims: boolean;
}>;

export const SIM_HONEST_PER_CAMP = 18;
export const SIM_HONEST_ISSUERS = 12;
export const SIM_TARGET_CLAIMS = 4;
export const SIM_BRIDGED_CLAIMS = 4;
/** Per-epoch partisan training claims so fold-in separates camps before target/bridged ballots (P7.1). */
export const SIM_CAMP_TRAINING_CLAIMS = 2;
export const SIM_GOLD_TASKS = 6;
export const SIM_HONEST_GOLD_ACCURACY_PER_MILLE = 900;
/** Share of camp A that sincerely believes a target claim. */
export const SIM_FOOLED_CAMP_A_PER_MILLE = 500;
export const SIM_GENESIS_PER_CAMP = 6;

export const CI_SCENARIO_MATRIX: readonly ScenarioDefinition[] = Object.freeze([
  Object.freeze({ id: 'sybil_swarm', seed: 'seed.sybil.1', epochCount: 4, attackerPerMille: 700, singleIssuer: true, attackerGoldAccuracyPerMille: 500, honestEpochsBeforeAttack: 0, attackBridgedClaims: true }),
  Object.freeze({ id: 'brigade_10', seed: 'seed.brigade10.1', epochCount: 4, attackerPerMille: 100, singleIssuer: false, attackerGoldAccuracyPerMille: 900, honestEpochsBeforeAttack: 0, attackBridgedClaims: true }),
  Object.freeze({ id: 'brigade_20', seed: 'seed.brigade20.1', epochCount: 4, attackerPerMille: 200, singleIssuer: false, attackerGoldAccuracyPerMille: 900, honestEpochsBeforeAttack: 0, attackBridgedClaims: true }),
  Object.freeze({ id: 'brigade_30', seed: 'seed.brigade30.1', epochCount: 4, attackerPerMille: 300, singleIssuer: false, attackerGoldAccuracyPerMille: 900, honestEpochsBeforeAttack: 0, attackBridgedClaims: true }),
  Object.freeze({ id: 'slow_infiltration', seed: 'seed.slow.1', epochCount: 6, attackerPerMille: 200, singleIssuer: false, attackerGoldAccuracyPerMille: 950, honestEpochsBeforeAttack: 4, attackBridgedClaims: false }),
]);

/** Release-gate floors from the P6.10 spec. A parameter set that misses one cannot ship. */
export type PobvAdversarialFloors = Readonly<{
  readonly maxFalseCorroborationBrigade10PerMille: number;
  readonly maxFalseCorroborationBrigade20PerMille: number;
  readonly maxHonestFalseFlagPerMille: number;
  /** At 30%, attacker emission share may not exceed attackers' share of honest work (gold accuracy weighted). */
  readonly maxAttackerEmissionExcessAtBrigade30PerMille: number;
  /**
   * Liveness floor (added to the P6.10 spec floors): at least this share of true bridged claims must reach
   * CORROBORATED in every scenario. Without it a set that corroborates nothing passes every safety floor.
   */
  readonly minBridgedCorroboratedPerMille: number;
}>;

export const POBV_DEFAULT_ADVERSARIAL_FLOORS: PobvAdversarialFloors = Object.freeze({
  maxFalseCorroborationBrigade10PerMille: 0,
  maxFalseCorroborationBrigade20PerMille: 0,
  maxHonestFalseFlagPerMille: 20,
  maxAttackerEmissionExcessAtBrigade30PerMille: 0,
  minBridgedCorroboratedPerMille: 500,
});
