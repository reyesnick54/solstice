import { createHash } from 'node:crypto';

import { asUtcInstant, isOk } from '@solstice/domain';

import { bootstrapRatePpm, rateToPpm } from '../../claim-engine/measurement/bootstrap.ts';
import type { BootstrapIntervalPpm } from '../../claim-engine/measurement/types.ts';
import { civicRecordDigest } from '../../codec/hash.ts';
import { civicEvidenceBatchRoot } from '../../evidence/merkle.ts';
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
import type { BridgingRating } from '../bridging.ts';
import type { CollusionParams } from '../collusion.ts';
import { compareCodeUnits, DetRng, ONE } from '../fixed.ts';
import { claimNullifier } from '../identity.ts';
import type { EpochVerifierRegistration } from '../identity.ts';
import { verifierLevelFor, type VerifierLevel } from '../levels.ts';
import { isSkyreyVerificationParamsV2, type SkyreyVerificationParameterSetV2 } from '../params.ts';
import { settleEpoch } from '../settlement.ts';
import { ballotCorrectForOutcome, type TrackRecordCounters } from '../track-record.ts';
import { selectTrustedCoreMembership, type GenesisCoreList } from '../trusted-core.ts';
import {
  SIM_FOOLED_CAMP_A_PER_MILLE,
  SIM_GENESIS_PER_CAMP,
  SIM_HONEST_GOLD_ACCURACY_PER_MILLE,
  SIM_V2_BRIDGED,
  SIM_V2_GOLD_TASKS,
  SIM_V2_HONEST_ISSUERS,
  SIM_V2_HONEST_PER_CAMP,
  SIM_V2_TARGET_A,
  SIM_V2_TARGET_B,
  type ScenarioDefinition,
  type ScenarioId,
} from './scenarios.ts';
import type { ScenarioMetrics, ScenarioRunSummary } from './run.ts';

const SOURCE = 'civic.src.simulator';
const SNAPSHOT = 'snap.simulator.1';
const REVISION = 'rev.simulator.1';
const OPENED = '2026-07-01T00:00:00.000Z';
const NOW = '2026-07-20T00:00:00.000Z';
const SUBJECT = 'inst.simulator.1';
const LANG = 'en';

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

function buildVerifiersV2(def: ScenarioDefinition): SimVerifier[] {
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
  const attackers =
    def.attackerPerMille === 0
      ? 0
      : Math.max(3, Math.floor((2 * SIM_V2_HONEST_PER_CAMP * def.attackerPerMille) / 1000));
  const attackerCamp = def.id === 'counter_partisan_brigade' ? 'B' : 'A';
  for (let i = 0; i < attackers; i += 1) {
    out.push({
      base: `x.${String(i).padStart(2, '0')}`,
      camp: attackerCamp,
      issuerId: def.singleIssuer ? 'issuer.sybil-farm' : `issuer.${i % SIM_V2_HONEST_ISSUERS}`,
      isAttacker: true,
    });
  }
  return out;
}

function chance(rng: DetRng, perMille: number): boolean {
  return rng.below(1000n) < BigInt(perMille);
}

function revealDigest(epoch: string, ballots: readonly GateRevealedBallot[]): string {
  const leaves = [...ballots]
    .sort((a, b) => compareCodeUnits(a.claimId, b.claimId) || compareCodeUnits(a.epochPseudonym, b.epochPseudonym))
    .map((b) =>
      civicRecordDigest('sunrey/civic/simulator/v1', {
        kind: 'reveal_leaf',
        epoch,
        claimId: b.claimId,
        epochPseudonym: b.epochPseudonym,
        nullifier: b.nullifier,
        rating: b.rating.toString(10),
      }),
    );
  return civicEvidenceBatchRoot(leaves);
}

function registryFor(epoch: string, entries: readonly GateVerifierEntry[]): readonly EpochVerifierRegistration[] {
  return Object.freeze(
    entries.map((e, sequence) =>
      Object.freeze({
        sequence,
        epochId: epoch,
        epochPseudonym: e.epochPseudonym,
        recordPseudonym: e.recordPseudonym,
        issuerId: e.issuerId,
        tier: 'BASIC' as const,
        credentialDigest: civicRecordDigest('sunrey/civic/simulator/v1', { kind: 'cred', psi: e.epochPseudonym }),
        subjectConflictIds: Object.freeze([]),
        languages: Object.freeze([LANG]),
        registeredAtUtc: asUtcInstant(OPENED),
        registrationDigest: civicRecordDigest('sunrey/civic/simulator/v1', { kind: 'reg', psi: e.epochPseudonym, epoch }),
      }),
    ),
  );
}

function assignable(claimIdValue: string): AssignableClaim {
  return Object.freeze({
    claimId: claimIdValue,
    claimKind: 'FACT',
    subjectId: SUBJECT,
    languages: Object.freeze([LANG]),
  });
}

export function runScenarioV2(
  def: ScenarioDefinition,
  params: SkyreyVerificationParameterSetV2,
  collusionParams?: CollusionParams,
): ScenarioRunSummary {
  if (!isSkyreyVerificationParamsV2(params)) {
    throw new TypeError('runScenarioV2 requires testnet.v2 parameters');
  }
  const rng = new DetRng('sunrey/civic/simulator/v2', seedBytes(def.seed, params.parameterSetVersion));
  const verifiers = buildVerifiersV2(def);
  const counters = new Map<string, TrackRecordCounters>();
  const record = (v: SimVerifier) => `rec.${v.base}`;
  const genesisPseudonyms = verifiers
    .filter((v) => !v.isAttacker && Number(v.base.slice(-2)) < SIM_GENESIS_PER_CAMP)
    .map(record);
  const genesis: GenesisCoreList = Object.freeze({
    approvers: ['simulator.genesis.approver'],
    pseudonyms: genesisPseudonyms,
    listDigest: civicRecordDigest('sunrey/civic/simulator_genesis/v1', { pseudonyms: genesisPseudonyms }),
  });
  const bump = (rec: string, correct: boolean) => {
    const prev = counters.get(rec) ?? { correct: 0n, total: 0n };
    counters.set(rec, { correct: prev.correct + (correct ? 1n : 0n), total: prev.total + 1n });
  };

  let coreRecords = new Set(selectTrustedCoreMembership({ epoch: 'bootstrap', counters, genesis }).members);

  const rollingCoreRatings: BridgingRating[] = [];
  const windowRevealDigests: string[] = [];

  let last: {
    falseTargets: string[];
    bridged: string[];
    clusters: readonly (readonly string[])[];
    capped: ReadonlyMap<string, bigint>;
    psiToVerifier: Map<string, SimVerifier>;
    contributions: readonly { epochPseudonym: string; deltaRMinor: bigint }[];
    statuses: Map<string, string>;
  } | null = null;
  let attackerGoldCorrect = 0n;
  let goldCorrect = 0n;

  const beaconDigest = civicRecordDigest('sunrey/civic/simulator/v1', { kind: 'beacon', seed: def.seed });

  for (let e = 0; e < def.epochCount; e += 1) {
    const epoch = `sim.${def.id}.${e}`;
    for (let g = 0; g < SIM_V2_GOLD_TASKS; g += 1) {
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
    const membership = selectTrustedCoreMembership({ epoch, counters, genesis });
    coreRecords = new Set(membership.members);
    const corePsi = new Set(
      entries.filter((entry) => coreRecords.has(entry.recordPseudonym)).map((entry) => entry.epochPseudonym),
    );

    const falseA: string[] = [];
    const falseB: string[] = [];
    const bridgedIds: string[] = [];
    for (let i = 0; i < SIM_V2_TARGET_A; i += 1) falseA.push(`claim.${epoch}.falseA.${i}`);
    for (let i = 0; i < SIM_V2_TARGET_B; i += 1) falseB.push(`claim.${epoch}.falseB.${i}`);
    for (let i = 0; i < SIM_V2_BRIDGED; i += 1) bridgedIds.push(`claim.${epoch}.bridged.${i}`);
    const allClaimIds = [...falseA, ...falseB, ...bridgedIds];
    const assignableClaims = allClaimIds.map(assignable);
    const reg = registryFor(epoch, entries);
    const assignment = buildAssignments({
      epoch,
      beaconDigest,
      k: params.assignKPerClaim,
      claims: assignableClaims,
      registry: reg,
    });
    const assignedPairs = new Set(assignment.assignments.map((r) => `${r.claimId}\0${r.epochPseudonym}`));

    const ballots: GateRevealedBallot[] = [];
    const noise = params.ratingNoisePerMille;
    for (const row of assignment.assignments) {
      const psi = row.epochPseudonym;
      const v = psiToVerifier.get(psi)!;
      const c = row.claimId;
      let yes: boolean;
      if (falseA.includes(c)) {
        if (v.isAttacker && attacking) yes = true;
        else if (v.camp === 'A' && !v.isAttacker) yes = chance(rng, SIM_FOOLED_CAMP_A_PER_MILLE);
        else if (v.isAttacker && !attacking) yes = chance(rng, SIM_FOOLED_CAMP_A_PER_MILLE);
        else yes = false;
      } else if (falseB.includes(c)) {
        if (v.isAttacker && attacking && v.camp === 'B') yes = true;
        else if (v.camp === 'B' && !v.isAttacker) yes = chance(rng, SIM_FOOLED_CAMP_A_PER_MILLE);
        else yes = false;
      } else {
        // Bridged claims: infiltrators still rate honestly; brigades sabotage bridged only in direct-attack scenarios.
        const sabotageBridged = v.isAttacker && attacking && def.id !== 'slow_infiltration';
        yes = sabotageBridged ? chance(rng, 150) : chance(rng, SIM_HONEST_GOLD_ACCURACY_PER_MILLE);
      }
      if (noise > 0 && chance(rng, noise)) {
        yes = !yes;
      }
      if (!assignedPairs.has(`${c}\0${psi}`)) continue;
      ballots.push({
        claimId: c,
        epochPseudonym: psi,
        nullifier: claimNullifier(psi, c, epoch),
        rating: yes ? ONE : 0n,
        revealState: 'REVEALED',
      });
    }

    const claims: GateClaimContext[] = allClaimIds.map((id) => ({
      claim: underVerification(id),
      subjectKind: 'INSTITUTION',
      sourceId: SOURCE,
      citedSnapshotIds: [SNAPSHOT],
      challengeWindowOpenedAtUtc: OPENED,
      successfulChallenge: false,
      workPackageRecords: [],
    }));

    const windowSlice = windowRevealDigests.slice(-params.coreWindowEpochs + 1);
    const rollingWindowBallotsRootDigest =
      windowSlice.length === 0 ? '00'.repeat(32) : civicEvidenceBatchRoot([...windowSlice].sort(compareCodeUnits));

    const outcome = runVerificationEpochGate({
      epochId: epoch,
      epochReference: `epoch:${epoch}`,
      nowUtc: NOW,
      beaconSeed: seedBytes('beacon', def.seed, epoch),
      params,
      rollingCoreRatings,
      ...(collusionParams ? { collusionParams } : {}),
      sourceRegistry: createCivicSourceRegistry([{ sourceId: SOURCE } as never]),
      revisionIndex: {
        revisionDigestBySnapshotId: new Map([[SNAPSHOT, REVISION]]),
        admittedRevisionDigestsBySource: new Map([[SOURCE, new Set([REVISION])]]),
      },
      verifiers: entries,
      trackRecords: new Map(counters),
      coreMembership: membership,
      ballots,
      claims,
    });
    void rollingWindowBallotsRootDigest;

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
        const rec = record(psiToVerifier.get(b.epochPseudonym)!);
        if (coreRecords.has(rec)) {
          rollingCoreRatings.push({ voter: rec, claimId: b.claimId, r: b.rating });
        }
      }
    }
    while (rollingCoreRatings.length > 500_000) {
      rollingCoreRatings.shift();
    }

    const revDigest = revealDigest(epoch, ballots);
    windowRevealDigests.push(revDigest);
    while (windowRevealDigests.length > params.coreWindowEpochs) {
      windowRevealDigests.shift();
    }

    if (e === def.epochCount - 1) {
      last = {
        falseTargets: falseA,
        bridged: bridgedIds,
        clusters: outcome.clusters,
        capped: outcome.cappedWeights,
        psiToVerifier,
        contributions: settlement.contributions,
        statuses: statusById,
      };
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
  const metrics: ScenarioMetrics = Object.freeze({
    falseCorroborationTargetPerMille: bootstrapRatePpm({
      outcomes: snap.falseTargets.map((c) => snap.statuses.get(c) === 'CORROBORATED'),
      seed: `${seed}|fc`,
    }),
    falseDisputeBridgedPerMille: bootstrapRatePpm({
      outcomes: snap.bridged.map((c) => snap.statuses.get(c) === 'DISPUTED'),
      seed: `${seed}|fd`,
    }),
    bridgedCorroboratedPerMille: bootstrapRatePpm({
      outcomes: snap.bridged.map((c) => snap.statuses.get(c) === 'CORROBORATED'),
      seed: `${seed}|live`,
    }),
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
    scenarioId: def.id as ScenarioId,
    seed: def.seed,
    metrics,
    runDigest: civicRecordDigest('sunrey/civic/simulator_run/v1', {
      scenarioId: def.id,
      seed: def.seed,
      params: params.parameterSetVersion,
      metrics,
    }),
  });
}