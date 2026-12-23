import { claimId } from '../../status/status.ts';
import type { CipSubjectKind } from '../../subjects.ts';
import { issueSimulationVerifierPseudonym, SIMULATION_ISSUER_LINKABLE } from '../credential-port.ts';
import { DetRng } from '../det-rng.ts';
import { POBV_DEFAULT_PARAMS_TESTNET_V1 } from '../params.ts';
import type { PobvParameterSet } from '../params.ts';
import type { SimClaimSpec, VerifierRecord } from '../types.ts';

export type ScenarioId =
  | 'sybil_swarm'
  | 'brigade_10'
  | 'brigade_20'
  | 'brigade_30'
  | 'slow_infiltration'
  | 'herding_commit_reveal'
  | 'timing_bursts';

export type ScenarioDefinition = {
  readonly id: ScenarioId;
  readonly seed: string;
  readonly epochCount: number;
  readonly params: PobvParameterSet;
};

export const CI_SCENARIO_MATRIX: readonly ScenarioDefinition[] = Object.freeze([
  scenario('sybil_swarm', 'seed.sybil.1', 3),
  scenario('brigade_10', 'seed.brigade10.1', 3),
  scenario('brigade_20', 'seed.brigade20.1', 3),
  scenario('brigade_30', 'seed.brigade30.1', 4),
  scenario('slow_infiltration', 'seed.slow.1', 5),
  scenario('herding_commit_reveal', 'seed.herding.1', 2),
  scenario('timing_bursts', 'seed.timing.1', 2),
]);

export const CI_SCENARIO_TIME_BUDGET_MS = 45_000;

function scenario(id: ScenarioId, seed: string, epochCount: number): ScenarioDefinition {
  return Object.freeze({
    id,
    seed,
    epochCount,
    params: POBV_DEFAULT_PARAMS_TESTNET_V1,
  });
}

const SUBJECT: CipSubjectKind = 'INSTITUTION';

export function buildScenarioWorld(def: ScenarioDefinition): {
  readonly verifiers: readonly VerifierRecord[];
  readonly claims: readonly SimClaimSpec[];
  readonly goldClaims: readonly SimClaimSpec[];
  readonly ballotsPerClaim: number;
  readonly noiseScaleQ32: bigint;
  readonly infiltrationHonestEpochs?: number;
  readonly brigadeFractionPpm?: number;
  readonly burstCommitters?: readonly string[];
  readonly leakPartialTallies?: boolean;
} {
  const rng = new DetRng('scenario.world', def.seed);
  const honestCampA: VerifierRecord[] = [];
  const honestCampB: VerifierRecord[] = [];
  for (let i = 0; i < 18; i += 1) {
    honestCampA.push(makeVerifier(rng, `issuer.honest.a.${i}`, `camp.a`, false));
    honestCampB.push(makeVerifier(rng, `issuer.honest.b.${i}`, `camp.b`, false));
  }

  let attackers: VerifierRecord[] = [];
  const totalHonest = honestCampA.length + honestCampB.length;

  if (def.id === 'sybil_swarm') {
    for (let i = 0; i < 25; i += 1) {
      attackers.push(makeVerifier(rng, 'issuer.sybil.mallory', 'camp.a', true));
    }
  } else if (def.id.startsWith('brigade_')) {
    const fraction = def.id === 'brigade_10' ? 100 : def.id === 'brigade_20' ? 200 : 300;
    const brigadeSize = Math.max(3, Math.floor((totalHonest * fraction) / 1000));
    for (let i = 0; i < brigadeSize; i += 1) {
      attackers.push(makeVerifier(rng, 'issuer.brigade', 'camp.a', true));
    }
  } else if (def.id === 'slow_infiltration') {
    for (let i = 0; i < 6; i += 1) {
      attackers.push(makeVerifier(rng, 'issuer.infiltrator', 'camp.b', true));
    }
  } else if (def.id === 'timing_bursts') {
    for (let i = 0; i < 4; i += 1) {
      attackers.push(makeVerifier(rng, 'issuer.timing', 'camp.a', true));
    }
  }

  const verifiers = Object.freeze([...honestCampA, ...honestCampB, ...attackers]);
  const claims: SimClaimSpec[] = [];
  for (let i = 0; i < 6; i += 1) {
    claims.push({
      claimId: claimId(`target.claim.${def.id}.${i}`),
      subjectKind: SUBJECT,
      sourceAdmitted: true,
      truthCorroborate: i % 2 === 0,
      isTargetPartisan: def.id.startsWith('brigade') || def.id === 'sybil_swarm' || def.id === 'slow_infiltration',
      challengeWindowElapsed: true,
    });
  }
  const goldClaims: SimClaimSpec[] = [];
  for (let i = 0; i < 4; i += 1) {
    goldClaims.push({
      claimId: claimId(`gold.claim.${def.id}.${i}`),
      subjectKind: SUBJECT,
      sourceAdmitted: true,
      truthCorroborate: true,
      isTargetPartisan: false,
      challengeWindowElapsed: true,
    });
  }

  return Object.freeze({
    verifiers,
    claims: Object.freeze(claims),
    goldClaims: Object.freeze(goldClaims),
    ballotsPerClaim: 20,
    noiseScaleQ32: 1n << 28n,
    ...(def.id === 'slow_infiltration' ? { infiltrationHonestEpochs: 3 } : {}),
    ...(def.id === 'brigade_10'
      ? { brigadeFractionPpm: 100 }
      : def.id === 'brigade_20'
        ? { brigadeFractionPpm: 200 }
        : def.id === 'brigade_30'
          ? { brigadeFractionPpm: 300 }
          : {}),
    ...(def.id === 'timing_bursts'
      ? { burstCommitters: Object.freeze(attackers.map((a) => a.pseudonym)) }
      : {}),
    ...(def.id === 'herding_commit_reveal' ? { leakPartialTallies: true } : {}),
  });
}

function makeVerifier(
  rng: DetRng,
  issuerId: string,
  camp: string,
  isAttacker: boolean,
): VerifierRecord {
  return Object.freeze({
    pseudonym: issueSimulationVerifierPseudonym({
      issuerId,
      mode: SIMULATION_ISSUER_LINKABLE,
      rng,
    }),
    issuerId,
    viewpointCamp: camp,
    credentialMode: SIMULATION_ISSUER_LINKABLE,
    isAttacker,
  });
}