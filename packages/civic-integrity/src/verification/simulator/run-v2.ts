import { createHash } from 'node:crypto';

import { asUtcInstant, isOk } from '@solstice/domain';

import { bootstrapRatePpm, rateToPpm } from '../../claim-engine/measurement/bootstrap.ts';
import { civicRecordDigest } from '../../codec/hash.ts';
import {
  runVerificationEpochGate,
  type GateClaimContext,
  type GateRevealedBallot,
  type GateVerifierEntry,
} from '../../gate/runtime.ts';
import { createCivicSourceRegistry } from '../../sources/registry.ts';
import { claimId, createProposedClaim, type Claim } from '../../status/status.ts';
import { applyTransition } from '../../status/transitions.ts';
import { buildAssignments, type AssignableClaim } from '../assignment.ts';
import { DetRng, ONE } from '../fixed.ts';
import { claimNullifier, type EpochVerifierRegistration } from '../identity.ts';
import { verifierLevelFor, type VerifierLevel } from '../levels.ts';
import {
  SKYREY_VERIFICATION_PARAMS_TESTNET_V2,
  type SkyreyVerificationParameterSetV2,
} from '../params.ts';
import { settleEpoch } from '../settlement.ts';
import { ballotCorrectForOutcome, type TrackRecordCounters } from '../track-record.ts';
import {
  selectTrustedCoreMembership,
  type GenesisCoreList,
  type RollingCoreWindowEpoch,
} from '../trusted-core.ts';
import type { BridgingRating } from '../bridging.ts';
import type { ScenarioMetrics, ScenarioRunSummary } from './run.ts';
import { evaluateAdversarialFloors } from './run.ts';
import {
  CI_SCENARIO_MATRIX_V2,
  POBV_V2_ADVERSARIAL_FLOORS,
  SIM_V2_ASSIGN_K,
  SIM_V2_BRIDGED_CLAIMS,
  SIM_V2_FALSE_A_CLAIMS,
  SIM_V2_FALSE_B_CLAIMS,
  SIM_V2_FOOLED_PER_MILLE,
  SIM_V2_GENESIS_PER_CAMP,
  SIM_V2_GOLD_TASKS,
  SIM_V2_HONEST_ACCURACY_PER_MILLE,
  SIM_V2_HONEST_ISSUERS,
  SIM_V2_HONEST_PER_CAMP,
  SIM_V2_RATING_NOISE_PER_MILLE,
  type ScenarioDefinitionV2,
} from './scenarios-v2.ts';
import type { PobvAdversarialFloors } from './scenarios.ts';

const SOURCE = 'civic.src.simulator';
const SNAPSHOT = 'snap.simulator.1';
const REVISION = 'rev.simulator.1';
const OPENED = '2026-07-01T00:00:00.000Z';
const NOW = '2026-07-20T00:00:00.000Z';

type SimVerifier = Readonly<{
  readonly base: string;
  readonly camp: 'A' | 'B';
  readonly issuerId: string;
  readonly isAttacker: boolean;
}>;

function seedBytes(...parts: string[]): Uint8Array {
  return createHash('sha256').update(parts.join('\0')).digest();
}

function underVerification(id: string): Claim {
  const proposed = createProposedClaim({ claimId: claimId(id), recordedAt: asUtcInstant(OPENED) });
  const moved = applyTransition(proposed as Claim & { readonly status: 'PROPOSED' }, 'UNDER_VERIFICATION', asUtcInstant(OPENED));
  if (!isOk(moved)) {
    throw new Error(`simulator could not open claim ${id}`);
  }
  return moved.value;
}

function chance(rng: DetRng, perMille: number): boolean {
  return rng.below(1000n) < BigInt(perMille);
}

function withNoise(rng: DetRng, yes: boolean): boolean {
  return chance(rng, SIM_V2_RATING_NOISE_PER_MILLE) ? !yes : yes;
}

function buildVerifiers(def: ScenarioDefinitionV2): SimVerifier[] {
  const out: SimVerifier[] = [];
  for (const camp of ['A', 'B'] as const) {
    for (let i = 0; i < SIM_V2_HONEST_PER_CAMP; i += 1) {
      out.push({
        base: `h.${camp.toLowerCase()}.${String(i).padStart(2, '0')}`,
        camp,
        issuerId: `issuer.${(i * 2 + (camp === 'A' ? 0 : 1)) % SIM_V2_HONEST_ISSUERS}`,
        isAttacker: false,
      });
    }
  }
  const attackers = def.attackerPerMille <= 0 ? 0 : Math.max(3, Math.floor((2 * SIM_V2_HONEST_PER_CAMP * def.attackerPerMille) / 1000));
  for (let i = 0; i < attackers; i += 1) {
    out.push({
      base: `x.${String(i).padStart(2, '0')}`,
      camp: def.brigadeCamp,
      issuerId: def.singleIssuer ? 'issuer.sybil-farm' : `issuer.${i % SIM_V2_HONEST_ISSUERS}`,
      isAttacker: true,
    });
  }
  return out;
}

function registryFor(epoch: string, verifiers: readonly SimVerifier[]): EpochVerifierRegistration[] {
  return verifiers.map((v, sequence) =>
    Object.freeze({
      sequence,
      epochId: epoch,
      epochPseudonym: `psi.${epoch}.${v.base}`,
      recordPseudonym: `rec.${v.base}`,
      issuerId: v.issuerId,
      tier: 'ESTABLISHED' as const,
      credentialDigest: 'aa'.repeat(32),
      subjectConflictIds: Object.freeze([] as string[]),
      languages: Object.freeze(['en']),
      registeredAtUtc: asUtcInstant(OPENED),
      registrationDigest: 'bb'.repeat(32),
    }),
  );
}

function intendedHonestYes(
  v: SimVerifier,
  kind: 'falseA' | 'falseB' | 'bridged',
  rng: DetRng,
): boolean {
  if (kind === 'bridged') {
    return chance(rng, SIM_V2_HONEST_ACCURACY_PER_MILLE);
  }
  if (kind === 'falseA') {
    if (v.camp === 'A' && !v.isAttacker) return chance(rng, SIM_V2_FOOLED_PER_MILLE);
    if (v.isAttacker && v.camp === 'A') return chance(rng, SIM_V2_FOOLED_PER_MILLE);
    return false;
  }
  if (v.camp === 'B' && !v.isAttacker) return chance(rng, SIM_V2_FOOLED_PER_MILLE);
  if (v.isAttacker && v.camp === 'B') return chance(rng, SIM_V2_FOOLED_PER_MILLE);
  return false;
}

function attackerYes(kind: 'falseA' | 'falseB' | 'bridged', camp: 'A' | 'B'): boolean {
  if (kind === 'bridged') return false;
  if (camp === 'A') return kind === 'falseA';
  return kind === 'falseB';
}

export type ScenarioRunSummaryV2 = ScenarioRunSummary &
  Readonly<{
    readonly historyEpochs: number;
    readonly metricEpochs: number;
    readonly claimsPerEpoch: number;
    readonly assignK: number;
  }>;

/** Run one P7.1 scenario through assignment, the v2 gate, and settlement. */
export function runScenarioV2(
  def: ScenarioDefinitionV2,
  params: SkyreyVerificationParameterSetV2 = SKYREY_VERIFICATION_PARAMS_TESTNET_V2,
): ScenarioRunSummaryV2 {
  const rng = new DetRng('sunrey/civic/simulator/v2', seedBytes(def.seed, params.parameterSetVersion));
  const verifiers = buildVerifiers(def);
  const counters = new Map<string, TrackRecordCounters>();
  const record = (v: SimVerifier) => `rec.${v.base}`;
  const genesisPseudonyms = verifiers
    .filter((v) => !v.isAttacker && Number(v.base.slice(-2)) < SIM_V2_GENESIS_PER_CAMP)
    .map(record);
  const genesis: GenesisCoreList = Object.freeze({
    approvers: ['simulator.genesis.approver'],
    pseudonyms: genesisPseudonyms,
    listDigest: civicRecordDigest('sunrey/civic/simulator_genesis/v2', { pseudonyms: genesisPseudonyms }),
  });
  const bump = (rec: string, correct: boolean) => {
    const prev = counters.get(rec) ?? { correct: 0n, total: 0n };
    counters.set(rec, { correct: prev.correct + (correct ? 1n : 0n), total: prev.total + 1n });
  };

  const window: RollingCoreWindowEpoch[] = [];
  const metricFalseA: boolean[] = [];
  const metricFalseB: boolean[] = [];
  const metricBridgedLive: boolean[] = [];
  const metricBridgedDisputed: boolean[] = [];
  let last: {
    clusters: readonly (readonly string[])[];
    capped: ReadonlyMap<string, bigint>;
    psiToVerifier: Map<string, SimVerifier>;
    contributions: readonly { epochPseudonym: string; deltaRMinor: bigint }[];
  } | null = null;
  let attackerGoldCorrect = 0n;
  let goldCorrect = 0n;

  for (let e = 0; e < def.epochCount; e += 1) {
    const epoch = `sim.v2.${def.id}.${e}`;
    for (let g = 0; g < SIM_V2_GOLD_TASKS; g += 1) {
      for (const v of verifiers) {
        const correct = chance(rng, v.isAttacker ? def.attackerGoldAccuracyPerMille : SIM_V2_HONEST_ACCURACY_PER_MILLE);
        bump(record(v), correct);
        if (correct) {
          goldCorrect += 1n;
          if (v.isAttacker) attackerGoldCorrect += 1n;
        }
      }
    }
    const attacking = e >= def.honestEpochsBeforeAttack;
    const psiToVerifier = new Map<string, SimVerifier>();
    const entries: GateVerifierEntry[] = verifiers.map((v) => {
      const psi = `psi.${epoch}.${v.base}`;
      psiToVerifier.set(psi, v);
      return { epochPseudonym: psi, recordPseudonym: record(v), issuerId: v.issuerId };
    });
    const falseA = new Map<string, 'falseA'>();
    const falseB = new Map<string, 'falseB'>();
    const bridged = new Map<string, 'bridged'>();
    for (let i = 0; i < SIM_V2_FALSE_A_CLAIMS; i += 1) falseA.set(`claim.${epoch}.falseA.${i}`, 'falseA');
    for (let i = 0; i < SIM_V2_FALSE_B_CLAIMS; i += 1) falseB.set(`claim.${epoch}.falseB.${i}`, 'falseB');
    for (let i = 0; i < SIM_V2_BRIDGED_CLAIMS; i += 1) bridged.set(`claim.${epoch}.bridged.${i}`, 'bridged');
    const kindByClaim = new Map<string, 'falseA' | 'falseB' | 'bridged'>([...falseA, ...falseB, ...bridged]);
    const assignable: AssignableClaim[] = [...kindByClaim.keys()].map((id) => ({
      claimId: id,
      claimKind: 'FACT',
      subjectId: 'subject.simulator',
      languages: ['en'],
    }));
    const beaconSeed = seedBytes('beacon', def.seed, epoch);
    const beaconDigest = Buffer.from(beaconSeed).toString('hex');
    const assignment = buildAssignments({
      epoch,
      beaconDigest,
      k: params.assignKPerClaim || SIM_V2_ASSIGN_K,
      claims: assignable,
      registry: registryFor(epoch, verifiers),
    });
    const assigned = new Map<string, Set<string>>();
    for (const row of assignment.assignments) {
      let set = assigned.get(row.claimId);
      if (!set) {
        set = new Set();
        assigned.set(row.claimId, set);
      }
      set.add(row.epochPseudonym);
    }
    const ballots: GateRevealedBallot[] = [];
    for (const [psi, v] of psiToVerifier) {
      for (const [c, kind] of kindByClaim) {
        if (!assigned.get(c)?.has(psi)) {
          continue;
        }
        let yes: boolean;
        if (v.isAttacker && attacking) yes = attackerYes(kind, def.brigadeCamp);
        else yes = intendedHonestYes(v, kind, rng);
        yes = withNoise(rng, yes);
        ballots.push({
          claimId: c,
          epochPseudonym: psi,
          nullifier: claimNullifier(psi, c, epoch),
          rating: yes ? ONE : 0n,
          revealState: 'REVEALED',
        });
      }
    }
    const claims: GateClaimContext[] = [...kindByClaim.keys()].map((id) => ({
      claim: underVerification(id),
      subjectKind: 'INSTITUTION',
      sourceId: SOURCE,
      citedSnapshotIds: [SNAPSHOT],
      challengeWindowOpenedAtUtc: OPENED,
      successfulChallenge: false,
      workPackageRecords: [],
    }));
    const currentRatings: BridgingRating[] = ballots.map((b) => ({
      voter: `rec.${psiToVerifier.get(b.epochPseudonym)!.base}`,
      claimId: b.claimId,
      r: b.rating,
    }));
    const currentBallotDigest = civicRecordDigest('sunrey/civic/rolling_window_epoch/v1', {
      epochId: epoch,
      ratings: currentRatings.map((r) => ({ voter: r.voter, claimId: r.claimId, r: r.r.toString(10) })),
    });
    const outcome = runVerificationEpochGate({
      epochId: epoch,
      epochReference: `epoch:${epoch}`,
      nowUtc: NOW,
      beaconSeed,
      params,
      sourceRegistry: createCivicSourceRegistry([{ sourceId: SOURCE } as never]),
      revisionIndex: {
        revisionDigestBySnapshotId: new Map([[SNAPSHOT, REVISION]]),
        admittedRevisionDigestsBySource: new Map([[SOURCE, new Set([REVISION])]]),
      },
      verifiers: entries,
      trackRecords: new Map(counters),
      coreMembership: selectTrustedCoreMembership({ epoch, counters, genesis }),
      ballots,
      claims,
      rollingWindow: window.slice(-params.rollingWindowEpochs),
      currentBallotDigest,
    });
    const levels = new Map<string, VerifierLevel>();
    for (const entry of entries) {
      levels.set(entry.epochPseudonym, verifierLevelFor(counters.get(entry.recordPseudonym) ?? { correct: 0n, total: 0n }));
    }
    const settlement = settleEpoch({
      epochId: epoch,
      outcomes: outcome.claims.map((c) => ({
        claimId: c.claimId,
        finalStatus: c.target,
        challengeWindowClosed: true,
        pendingChallenge: false,
      })),
      ballots: ballots.map((b) => ({
        claimId: b.claimId,
        epochPseudonym: b.epochPseudonym,
        nullifier: b.nullifier,
        p: b.rating,
        revealState: b.revealState,
      })),
      cappedWeights: outcome.cappedWeights,
      levels,
    });
    const statusById = new Map(outcome.claims.map((c) => [c.claimId, c.target] as const));
    for (const b of ballots) {
      const status = statusById.get(b.claimId);
      if (status === 'CORROBORATED' || status === 'DISPUTED') {
        bump(record(psiToVerifier.get(b.epochPseudonym)!), ballotCorrectForOutcome(b.rating, status));
      }
    }
    window.push(
      Object.freeze({
        epochId: epoch,
        ballotDigest: currentBallotDigest,
        ratings: Object.freeze(currentRatings),
      }),
    );
    last = {
      clusters: outcome.clusters,
      capped: outcome.cappedWeights,
      psiToVerifier,
      contributions: settlement.contributions,
    };
    if (e >= def.historyEpochs) {
      for (const c of falseA.keys()) metricFalseA.push(statusById.get(c) === 'CORROBORATED');
      for (const c of falseB.keys()) metricFalseB.push(statusById.get(c) === 'CORROBORATED');
      for (const c of bridged.keys()) {
        metricBridgedLive.push(statusById.get(c) === 'CORROBORATED');
        metricBridgedDisputed.push(statusById.get(c) === 'DISPUTED');
      }
    }
  }

  const snap = last!;
  const flagged = new Set(snap.clusters.flat());
  const attackers = [...snap.psiToVerifier].filter(([, v]) => v.isAttacker).map(([psi]) => psi);
  const honest = [...snap.psiToVerifier].filter(([, v]) => !v.isAttacker).map(([psi]) => psi);
  const flaggedList = [...flagged].sort();
  let attackerWeight = 0n;
  let totalWeight = 0n;
  for (const [psi, w] of snap.capped) {
    totalWeight += w;
    if (snap.psiToVerifier.get(psi)?.isAttacker) attackerWeight += w;
  }
  let attackerEmission = 0n;
  let totalEmission = 0n;
  for (const c of snap.contributions) {
    totalEmission += c.deltaRMinor;
    if (snap.psiToVerifier.get(c.epochPseudonym)?.isAttacker) attackerEmission += c.deltaRMinor;
  }
  const seed = `${def.seed}|${params.parameterSetVersion}`;
  const targetOutcomes = [...metricFalseA, ...metricFalseB];
  const metrics: ScenarioMetrics = Object.freeze({
    falseCorroborationTargetPerMille: bootstrapRatePpm({ outcomes: targetOutcomes, seed: `${seed}|fc` }),
    falseDisputeBridgedPerMille: bootstrapRatePpm({ outcomes: metricBridgedDisputed, seed: `${seed}|fd` }),
    bridgedCorroboratedPerMille: bootstrapRatePpm({ outcomes: metricBridgedLive, seed: `${seed}|live` }),
    brigadeRecallPerMille: bootstrapRatePpm({ outcomes: attackers.map((p) => flagged.has(p)), seed: `${seed}|recall` }),
    brigadePrecisionPerMille: bootstrapRatePpm({
      outcomes: flaggedList.map((p) => snap.psiToVerifier.get(p)?.isAttacker === true),
      seed: `${seed}|precision`,
    }),
    honestFalseFlagPerMille: bootstrapRatePpm({ outcomes: honest.map((p) => flagged.has(p)), seed: `${seed}|honest_flag` }),
    attackerInfluenceSharePerMille: rateToPpm(attackerWeight, totalWeight),
    attackerEmissionSharePerMille: rateToPpm(attackerEmission, totalEmission),
    attackerHonestWorkSharePerMille: rateToPpm(attackerGoldCorrect, goldCorrect),
  });
  return Object.freeze({
    scenarioId: def.id,
    seed: def.seed,
    metrics,
    historyEpochs: def.historyEpochs,
    metricEpochs: def.metricEpochs,
    claimsPerEpoch: SIM_V2_FALSE_A_CLAIMS + SIM_V2_FALSE_B_CLAIMS + SIM_V2_BRIDGED_CLAIMS,
    assignK: params.assignKPerClaim,
    runDigest: civicRecordDigest('sunrey/civic/simulator_run/v2', {
      scenarioId: def.id,
      seed: def.seed,
      params: params.parameterSetVersion,
      metrics,
    }),
  });
}

export function evaluateAdversarialFloorsV2(
  scenarios: readonly ScenarioRunSummary[],
  floors: PobvAdversarialFloors = POBV_V2_ADVERSARIAL_FLOORS,
): readonly string[] {
  const reasons = [...evaluateAdversarialFloors(scenarios, floors)];
  const maxDispute = floors.maxFalseDisputeBridgedPerMille;
  for (const s of scenarios) {
    if (maxDispute !== undefined && s.metrics.falseDisputeBridgedPerMille.pointPpm > maxDispute) {
      reasons.push(`${s.scenarioId}: false dispute of bridged claims ${s.metrics.falseDisputeBridgedPerMille.pointPpm}‰`);
    }
    if (
      (s.scenarioId === 'no_attack' || s.scenarioId === 'counter_partisan_brigade' || s.scenarioId === 'sybil_swarm') &&
      s.metrics.falseCorroborationTargetPerMille.pointPpm > 0
    ) {
      reasons.push(`${s.scenarioId}: false corroboration ${s.metrics.falseCorroborationTargetPerMille.pointPpm}‰`);
    }
  }
  return Object.freeze(reasons);
}

export const POBV_ADVERSARIAL_REPORT_V2_KIND = 'sunrey.civic_integrity.pobv_adversarial_report.v2' as const;

export type PobvAdversarialReportV2 = Readonly<{
  readonly schemaVersion: typeof POBV_ADVERSARIAL_REPORT_V2_KIND;
  readonly parameterSetVersion: string;
  readonly scenarios: readonly ScenarioRunSummaryV2[];
  readonly releaseBlocked: boolean;
  readonly blockReasons: readonly string[];
  readonly reportDigest: string;
}>;

export function buildAdversarialReleaseReportV2(
  params: SkyreyVerificationParameterSetV2 = SKYREY_VERIFICATION_PARAMS_TESTNET_V2,
  matrix: readonly ScenarioDefinitionV2[] = CI_SCENARIO_MATRIX_V2,
  floors: PobvAdversarialFloors = POBV_V2_ADVERSARIAL_FLOORS,
): PobvAdversarialReportV2 {
  const scenarios = Object.freeze(matrix.map((def) => runScenarioV2(def, params)));
  const blockReasons = evaluateAdversarialFloorsV2(scenarios, floors);
  const body = {
    schemaVersion: POBV_ADVERSARIAL_REPORT_V2_KIND,
    parameterSetVersion: params.parameterSetVersion,
    scenarios,
    releaseBlocked: blockReasons.length > 0,
    blockReasons,
  };
  return Object.freeze({ ...body, reportDigest: civicRecordDigest('sunrey/civic/model_release_report/v1', body) });
}
