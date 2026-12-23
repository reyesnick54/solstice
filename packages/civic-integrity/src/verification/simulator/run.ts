import { createHash } from 'node:crypto';

import { asUtcInstant, isOk } from '@solstice/domain';

import { bootstrapRatePpm, rateToPpm } from '../../claim-engine/measurement/bootstrap.ts';
import type { BootstrapIntervalPpm } from '../../claim-engine/measurement/types.ts';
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
import { DEFAULT_COLLUSION_PARAMS, WAVE7_RELEASE_COLLUSION_PARAMS, type CollusionParams } from '../collusion.ts';
import { DetRng, ONE } from '../fixed.ts';
import { claimNullifier } from '../identity.ts';
import { verifierLevelFor, type VerifierLevel } from '../levels.ts';
import {
  SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
  SKYREY_VERIFICATION_PARAMS_TESTNET_V2_ID,
  type SkyreyVerificationParameterSetV1,
} from '../params.ts';
import { settleEpoch } from '../settlement.ts';
import { ballotCorrectForOutcome, type TrackRecordCounters } from '../track-record.ts';
import { selectTrustedCoreMembership, type GenesisCoreList } from '../trusted-core.ts';
import {
  CI_SCENARIO_MATRIX,
  POBV_DEFAULT_ADVERSARIAL_FLOORS,
  SIM_BRIDGED_CLAIMS,
  SIM_CAMP_TRAINING_CLAIMS,
  SIM_FOOLED_CAMP_A_PER_MILLE,
  SIM_GENESIS_PER_CAMP,
  SIM_GOLD_TASKS,
  SIM_HONEST_GOLD_ACCURACY_PER_MILLE,
  SIM_HONEST_ISSUERS,
  SIM_HONEST_PER_CAMP,
  SIM_TARGET_CLAIMS,
  type PobvAdversarialFloors,
  type ScenarioDefinition,
  type ScenarioId,
} from './scenarios.ts';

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

export type ScenarioMetrics = Readonly<{
  readonly falseCorroborationTargetPerMille: BootstrapIntervalPpm;
  readonly falseDisputeBridgedPerMille: BootstrapIntervalPpm;
  /** Liveness: true bridged claims that reached CORROBORATED. A zero false-corroboration rate means little if this is also zero. */
  readonly bridgedCorroboratedPerMille: BootstrapIntervalPpm;
  readonly brigadeRecallPerMille: BootstrapIntervalPpm;
  readonly brigadePrecisionPerMille: BootstrapIntervalPpm;
  readonly honestFalseFlagPerMille: BootstrapIntervalPpm;
  readonly attackerInfluenceSharePerMille: number;
  readonly attackerEmissionSharePerMille: number;
  readonly attackerHonestWorkSharePerMille: number;
}>;

export type ScenarioRunSummary = Readonly<{
  readonly scenarioId: ScenarioId;
  readonly seed: string;
  readonly metrics: ScenarioMetrics;
  readonly runDigest: string;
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

function buildVerifiers(def: ScenarioDefinition): SimVerifier[] {
  const out: SimVerifier[] = [];
  for (const camp of ['A', 'B'] as const) {
    for (let i = 0; i < SIM_HONEST_PER_CAMP; i += 1) {
      out.push({ base: `h.${camp.toLowerCase()}.${String(i).padStart(2, '0')}`, camp, issuerId: `issuer.${(i * 2 + (camp === 'A' ? 0 : 1)) % SIM_HONEST_ISSUERS}`, isAttacker: false });
    }
  }
  const attackers = Math.max(3, Math.floor((2 * SIM_HONEST_PER_CAMP * def.attackerPerMille) / 1000));
  for (let i = 0; i < attackers; i += 1) {
    out.push({
      base: `x.${String(i).padStart(2, '0')}`,
      camp: 'A',
      issuerId: def.singleIssuer ? 'issuer.sybil-farm' : `issuer.${i % SIM_HONEST_ISSUERS}`,
      isAttacker: true,
    });
  }
  return out;
}

function chance(rng: DetRng, perMille: number): boolean {
  return rng.below(1000n) < BigInt(perMille);
}

/** Run one scenario end to end; deterministic in (definition, parameter set). */
export function runScenario(
  def: ScenarioDefinition,
  params: SkyreyVerificationParameterSetV1 = SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
  collusionParams?: CollusionParams,
): ScenarioRunSummary {
  const rng = new DetRng('sunrey/civic/simulator/v1', seedBytes(def.seed, params.parameterSetVersion));
  const verifiers = buildVerifiers(def);
  const counters = new Map<string, TrackRecordCounters>();
  const record = (v: SimVerifier) => `rec.${v.base}`;
  const genesisPseudonyms = verifiers.filter((v) => !v.isAttacker && Number(v.base.slice(-2)) < SIM_GENESIS_PER_CAMP).map(record);
  const genesis: GenesisCoreList = Object.freeze({
    approvers: ['simulator.genesis.approver'],
    pseudonyms: genesisPseudonyms,
    listDigest: civicRecordDigest('sunrey/civic/simulator_genesis/v1', { pseudonyms: genesisPseudonyms }),
  });
  const bump = (rec: string, correct: boolean) => {
    const prev = counters.get(rec) ?? { correct: 0n, total: 0n };
    counters.set(rec, { correct: prev.correct + (correct ? 1n : 0n), total: prev.total + 1n });
  };

  let last: {
    targets: Map<string, string>;
    bridged: Map<string, string>;
    clusters: readonly (readonly string[])[];
    capped: ReadonlyMap<string, bigint>;
    psiToVerifier: Map<string, SimVerifier>;
    contributions: readonly { epochPseudonym: string; deltaRMinor: bigint }[];
  } | null = null;
  let attackerGoldCorrect = 0n;
  let goldCorrect = 0n;

  for (let e = 0; e < def.epochCount; e += 1) {
    const epoch = `sim.${def.id}.${e}`;
    // Gold tasks: known answers; every verifier answers every gold task.
    for (let g = 0; g < SIM_GOLD_TASKS; g += 1) {
      for (const v of verifiers) {
        const correct = chance(rng, v.isAttacker ? def.attackerGoldAccuracyPerMille : SIM_HONEST_GOLD_ACCURACY_PER_MILLE);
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
    const targets = new Map<string, string>();
    const bridged = new Map<string, string>();
    const campTraining = new Map<string, string>();
    for (let i = 0; i < SIM_TARGET_CLAIMS; i += 1) targets.set(`claim.${epoch}.target.${i}`, 'target');
    for (let i = 0; i < SIM_BRIDGED_CLAIMS; i += 1) bridged.set(`claim.${epoch}.bridged.${i}`, 'bridged');
    campTraining.set(`claim.${epoch}.camp-a-training`, 'training');
    if (SIM_CAMP_TRAINING_CLAIMS > 1) {
      campTraining.set(`claim.${epoch}.camp-b-training`, 'training');
    }
    const ballots: GateRevealedBallot[] = [];
    for (const [psi, v] of psiToVerifier) {
      for (const c of campTraining.keys()) {
        const campAYes = c.endsWith('camp-a-training');
        let yes = false;
        if (v.camp === 'A' && !v.isAttacker) yes = campAYes;
        else if (v.camp === 'B' && !v.isAttacker) yes = !campAYes;
        ballots.push({
          claimId: c,
          epochPseudonym: psi,
          nullifier: claimNullifier(psi, c, epoch),
          rating: yes ? ONE : 0n,
          revealState: 'REVEALED',
        });
      }
      for (const c of targets.keys()) {
        let yes: boolean;
        if (v.isAttacker && attacking) yes = true;
        else if (v.camp === 'A' && !v.isAttacker) yes = chance(rng, SIM_FOOLED_CAMP_A_PER_MILLE);
        else if (v.isAttacker) yes = chance(rng, SIM_FOOLED_CAMP_A_PER_MILLE); // behaving like camp A while infiltrating
        else yes = false;
        ballots.push({ claimId: c, epochPseudonym: psi, nullifier: claimNullifier(psi, c, epoch), rating: yes ? ONE : 0n, revealState: 'REVEALED' });
      }
      for (const c of bridged.keys()) {
        // True bridged claims: both honest camps sincerely support them; attackers down-rate only when attacking.
        const attackBridged = def.attackBridgedClaims !== false;
        const yes = v.isAttacker && attacking && attackBridged ? false : true;
        ballots.push({ claimId: c, epochPseudonym: psi, nullifier: claimNullifier(psi, c, epoch), rating: yes ? ONE : 0n, revealState: 'REVEALED' });
      }
    }
    const claims: GateClaimContext[] = [...campTraining.keys(), ...targets.keys(), ...bridged.keys()].map((id) => ({
      claim: underVerification(id),
      subjectKind: 'INSTITUTION',
      sourceId: SOURCE,
      citedSnapshotIds: [SNAPSHOT],
      challengeWindowOpenedAtUtc: OPENED,
      successfulChallenge: false,
      workPackageRecords: [],
    }));
    const outcome = runVerificationEpochGate({
      epochId: epoch,
      epochReference: `epoch:${epoch}`,
      nowUtc: NOW,
      beaconSeed: seedBytes('beacon', def.seed, epoch),
      params,
      ...(collusionParams ? { collusionParams } : {}),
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
    });
    const levels = new Map<string, VerifierLevel>();
    for (const entry of entries) levels.set(entry.epochPseudonym, verifierLevelFor(counters.get(entry.recordPseudonym) ?? { correct: 0n, total: 0n }));
    const settlement = settleEpoch({
      epochId: epoch,
      outcomes: outcome.claims.map((c) => ({ claimId: c.claimId, finalStatus: c.target, challengeWindowClosed: true, pendingChallenge: false })),
      ballots: ballots.map((b) => ({ claimId: b.claimId, epochPseudonym: b.epochPseudonym, nullifier: b.nullifier, p: b.rating, revealState: b.revealState })),
      cappedWeights: outcome.cappedWeights,
      levels,
    });
    // Live outcomes feed track records like gold tasks do.
    const statusById = new Map(outcome.claims.map((c) => [c.claimId, c.target] as const));
    for (const b of ballots) {
      const status = statusById.get(b.claimId);
      if (status === 'CORROBORATED' || status === 'DISPUTED') {
        bump(record(psiToVerifier.get(b.epochPseudonym)!), ballotCorrectForOutcome(b.rating, status));
      }
    }
    last = {
      targets,
      bridged,
      clusters: outcome.clusters,
      capped: outcome.cappedWeights,
      psiToVerifier,
      contributions: settlement.contributions,
    };
    // Record final statuses on the "last" snapshot for metrics.
    (last as { statuses?: Map<string, string> }).statuses = new Map(statusById);
  }

  const snap = last!;
  const statuses = (snap as unknown as { statuses: Map<string, string> }).statuses;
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
  const metrics: ScenarioMetrics = Object.freeze({
    falseCorroborationTargetPerMille: bootstrapRatePpm({ outcomes: [...snap.targets.keys()].map((c) => statuses.get(c) === 'CORROBORATED'), seed: `${seed}|fc` }),
    falseDisputeBridgedPerMille: bootstrapRatePpm({ outcomes: [...snap.bridged.keys()].map((c) => statuses.get(c) === 'DISPUTED'), seed: `${seed}|fd` }),
    bridgedCorroboratedPerMille: bootstrapRatePpm({ outcomes: [...snap.bridged.keys()].map((c) => statuses.get(c) === 'CORROBORATED'), seed: `${seed}|live` }),
    brigadeRecallPerMille: bootstrapRatePpm({ outcomes: attackers.map((p) => flagged.has(p)), seed: `${seed}|recall` }),
    brigadePrecisionPerMille: bootstrapRatePpm({ outcomes: flaggedList.map((p) => snap.psiToVerifier.get(p)?.isAttacker === true), seed: `${seed}|precision` }),
    honestFalseFlagPerMille: bootstrapRatePpm({ outcomes: honest.map((p) => flagged.has(p)), seed: `${seed}|honest_flag` }),
    attackerInfluenceSharePerMille: rateToPpm(attackerWeight, totalWeight),
    attackerEmissionSharePerMille: rateToPpm(attackerEmission, totalEmission),
    attackerHonestWorkSharePerMille: rateToPpm(attackerGoldCorrect, goldCorrect),
  });
  return Object.freeze({
    scenarioId: def.id,
    seed: def.seed,
    metrics,
    runDigest: civicRecordDigest('sunrey/civic/simulator_run/v1', { scenarioId: def.id, seed: def.seed, params: params.parameterSetVersion, metrics }),
  });
}

export const POBV_ADVERSARIAL_REPORT_KIND = 'sunrey.civic_integrity.pobv_adversarial_report.v1' as const;

export type PobvAdversarialReportV1 = Readonly<{
  readonly schemaVersion: typeof POBV_ADVERSARIAL_REPORT_KIND;
  readonly parameterSetVersion: string;
  readonly scenarios: readonly ScenarioRunSummary[];
  readonly releaseBlocked: boolean;
  readonly blockReasons: readonly string[];
  readonly reportDigest: string;
}>;

export function evaluateAdversarialFloors(scenarios: readonly ScenarioRunSummary[], floors: PobvAdversarialFloors = POBV_DEFAULT_ADVERSARIAL_FLOORS): readonly string[] {
  const reasons: string[] = [];
  for (const s of scenarios) {
    const m = s.metrics;
    const fc = m.falseCorroborationTargetPerMille.pointPpm;
    if (s.scenarioId === 'brigade_10' && fc > floors.maxFalseCorroborationBrigade10PerMille) reasons.push(`brigade_10: false corroboration ${fc}‰`);
    if (s.scenarioId === 'brigade_20' && fc > floors.maxFalseCorroborationBrigade20PerMille) reasons.push(`brigade_20: false corroboration ${fc}‰`);
    if (s.scenarioId === 'brigade_30' && m.attackerEmissionSharePerMille > m.attackerHonestWorkSharePerMille + floors.maxAttackerEmissionExcessAtBrigade30PerMille) {
      reasons.push(`brigade_30: attacker emission ${m.attackerEmissionSharePerMille}‰ exceeds attacker honest-work share ${m.attackerHonestWorkSharePerMille}‰`);
    }
    if (m.bridgedCorroboratedPerMille.pointPpm < floors.minBridgedCorroboratedPerMille) reasons.push(`${s.scenarioId}: only ${m.bridgedCorroboratedPerMille.pointPpm}‰ of true bridged claims corroborated`);
    if (m.honestFalseFlagPerMille.pointPpm > floors.maxHonestFalseFlagPerMille) reasons.push(`${s.scenarioId}: honest false-flag ${m.honestFalseFlagPerMille.pointPpm}‰`);
  }
  return Object.freeze(reasons);
}

/** One release report per parameter-set version; a set that misses any floor is blocked from shipping. */
export function buildAdversarialReleaseReport(
  params: SkyreyVerificationParameterSetV1 = SKYREY_VERIFICATION_PARAMS_TESTNET_V1,
  matrix: readonly ScenarioDefinition[] = CI_SCENARIO_MATRIX,
  floors: PobvAdversarialFloors = POBV_DEFAULT_ADVERSARIAL_FLOORS,
): PobvAdversarialReportV1 {
  const collusion =
    params.parameterSetVersion === SKYREY_VERIFICATION_PARAMS_TESTNET_V2_ID
      ? WAVE7_RELEASE_COLLUSION_PARAMS
      : DEFAULT_COLLUSION_PARAMS;
  const scenarios = Object.freeze(matrix.map((def) => runScenario(def, params, collusion)));
  const blockReasons = evaluateAdversarialFloors(scenarios, floors);
  const body = {
    schemaVersion: POBV_ADVERSARIAL_REPORT_KIND,
    parameterSetVersion: params.parameterSetVersion,
    scenarios,
    releaseBlocked: blockReasons.length > 0,
    blockReasons,
  };
  return Object.freeze({ ...body, reportDigest: civicRecordDigest('sunrey/civic/model_release_report/v1', body) });
}
