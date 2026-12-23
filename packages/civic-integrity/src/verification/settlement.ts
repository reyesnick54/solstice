/**
 * Brier settlement (P6.9, algorithm A7 part 2).
 *
 * After a claim's challenge window closes with a final gate outcome, every revealed ballot earns
 *   ΔR = qmul(qmul(rho, s_eff), 4·(ONE/4 − qmul(d, d))),  d = p − o
 * with rho from the verifier's level and s_eff its capped influence from the epoch's collusion step.
 * OPEN and NEEDS_EVIDENCE claims settle nothing. A NON_REVEAL costs a fixed penalty and never earns.
 * Per epoch pseudonym the total is floor-at-zero, converted to work minor units with a fixed rule,
 * and fed to the existing WISE emission (SettledWork has no score field; I1).
 */

import {
  computeEmissionComputation,
  type SettledClaimWork,
  type SettledVerifierWork,
  type SettledWork,
} from '@solstice/sunrey-chain/skyrey/emission';
import { SKYREY_TESTNET_EMISSION_PARAMS_V3, wiseParameterSetForEpoch } from '@solstice/sunrey-chain/native-assets/wise';

import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';
import { compareCodeUnits, ONE, qmul } from './fixed.ts';
import { CIP_VERIFIER_LEVELS_TESTNET_V1, rhoForLevel, type VerifierLevel, type VerifierLevelThresholds } from './levels.ts';

/** Fixed rule: one ΔR point (ONE in Q32.32) is 10^6 work minor units, the SkyRey coin's 6-decimal minor unit. */
export const SETTLEMENT_WORK_MINOR_PER_POINT = 1_000_000n;
export const DELTA_R_TO_WORK_MINOR_RULE = 'workMinor = floor(deltaRQ32 * 10^6 / 2^32)' as const;

/** Fixed NON_REVEAL penalty in Q32.32 ΔR points (a parameter, never derived from any score). */
export const CIP_NON_REVEAL_PENALTY_Q32 = ONE / 10n;

export type SettlementBallot = Readonly<{
  readonly claimId: string;
  readonly epochPseudonym: string;
  readonly nullifier: string;
  /** Stated probability that the claim is CORROBORATED, Q32.32 in [0, ONE]. */
  readonly p: bigint;
  readonly revealState: 'REVEALED' | 'NON_REVEAL';
}>;

export type FinalClaimOutcome = Readonly<{
  readonly claimId: string;
  readonly finalStatus: 'CORROBORATED' | 'DISPUTED' | 'OPEN' | 'NEEDS_EVIDENCE';
  /** Settlement waits until the challenge window has closed with no pending challenge. */
  readonly challengeWindowClosed: boolean;
  readonly pendingChallenge: boolean;
}>;

export type SettlementContribution = Readonly<{
  readonly epochPseudonym: string;
  readonly deltaRMinor: bigint;
}>;

export function brierDeltaQ32(input: Readonly<{ rhoQ32: bigint; sEffQ32: bigint; pQ32: bigint; outcome: 0 | 1 }>): bigint {
  const d = input.pQ32 - (input.outcome === 1 ? ONE : 0n);
  return qmul(qmul(input.rhoQ32, input.sEffQ32), 4n * (ONE / 4n - qmul(d, d)));
}

export function deltaRQ32ToWorkMinor(deltaRQ32: bigint): bigint {
  return deltaRQ32 <= 0n ? 0n : (deltaRQ32 * SETTLEMENT_WORK_MINOR_PER_POINT) >> 32n;
}

function settledOutcomeBit(outcome: FinalClaimOutcome): 0 | 1 | null {
  if (!outcome.challengeWindowClosed || outcome.pendingChallenge) {
    return null;
  }
  if (outcome.finalStatus === 'CORROBORATED') return 1;
  if (outcome.finalStatus === 'DISPUTED') return 0;
  return null;
}

export type EpochSettlementInput = Readonly<{
  readonly epochId: string;
  readonly outcomes: readonly FinalClaimOutcome[];
  readonly ballots: readonly SettlementBallot[];
  /** Capped influence s_eff per epoch pseudonym, from the gate epoch's collusion step. */
  readonly cappedWeights: ReadonlyMap<string, bigint>;
  /** Level per epoch pseudonym (sealed at the epoch boundary). */
  readonly levels: ReadonlyMap<string, VerifierLevel>;
  readonly thresholds?: VerifierLevelThresholds;
}>;

export type EpochSettlement = Readonly<{
  readonly epochId: string;
  readonly settledClaims: readonly SettledClaimWork[];
  readonly contributions: readonly SettlementContribution[];
  readonly settled: SettledWork;
  readonly settlementDigest: string;
}>;

/** Settle every claim with a final outcome; claims still open or under challenge settle nothing. */
export function settleEpoch(input: EpochSettlementInput): EpochSettlement {
  const thresholds = input.thresholds ?? CIP_VERIFIER_LEVELS_TESTNET_V1;
  const outcomes = new Map(input.outcomes.map((o) => [o.claimId, o] as const));
  const perClaim = new Map<string, Map<string, bigint>>();
  for (const ballot of [...input.ballots].sort(
    (a, b) => compareCodeUnits(a.claimId, b.claimId) || compareCodeUnits(a.nullifier, b.nullifier),
  )) {
    const outcome = outcomes.get(ballot.claimId);
    const bit = outcome ? settledOutcomeBit(outcome) : null;
    if (bit === null) {
      continue;
    }
    const row = perClaim.get(ballot.claimId) ?? new Map<string, bigint>();
    const prior = row.get(ballot.epochPseudonym) ?? 0n;
    if (ballot.revealState === 'NON_REVEAL') {
      row.set(ballot.epochPseudonym, prior - CIP_NON_REVEAL_PENALTY_Q32);
    } else {
      const delta = brierDeltaQ32({
        rhoQ32: rhoForLevel(input.levels.get(ballot.epochPseudonym) ?? 'L0', thresholds),
        sEffQ32: input.cappedWeights.get(ballot.epochPseudonym) ?? 0n,
        pQ32: ballot.p,
        outcome: bit,
      });
      row.set(ballot.epochPseudonym, prior + (delta > 0n ? delta : 0n));
    }
    perClaim.set(ballot.claimId, row);
  }

  // Per claim and pseudonym: positive Brier earnings minus any NON_REVEAL penalty, floored at zero and
  // converted once. Contributions are the per-pseudonym sums of exactly these rows, so the WISE work
  // total and the settlement anchor contributions always agree to the minor unit.
  const settledClaims: SettledClaimWork[] = [];
  const totals = new Map<string, bigint>();
  for (const claimId of [...perClaim.keys()].sort(compareCodeUnits)) {
    const verifiers: SettledVerifierWork[] = [];
    for (const [psi, q32] of [...perClaim.get(claimId)!.entries()].sort((a, b) => compareCodeUnits(a[0], b[0]))) {
      const workMinor = deltaRQ32ToWorkMinor(q32);
      if (workMinor > 0n) {
        verifiers.push(Object.freeze({ verifierPseudonym: psi, workMinor }));
        totals.set(psi, (totals.get(psi) ?? 0n) + workMinor);
      }
    }
    settledClaims.push(Object.freeze({ claimId, verifiers: Object.freeze(verifiers) }));
  }
  const contributions = Object.freeze(
    [...totals.entries()]
      .sort((a, b) => compareCodeUnits(a[0], b[0]))
      .map(([epochPseudonym, deltaRMinor]) => Object.freeze({ epochPseudonym, deltaRMinor })),
  );
  const settlementDigest = civicRecordDigest('sunrey/civic/epoch_settlement/v1', {
    epochId: input.epochId,
    rule: DELTA_R_TO_WORK_MINOR_RULE,
    contributions: contributions.map((c) => ({ epochPseudonym: c.epochPseudonym, deltaRMinor: c.deltaRMinor.toString() })),
  });
  const settled: SettledWork = Object.freeze({
    epochId: input.epochId,
    settlementRootDigest: new Uint8Array(Buffer.from(civicDomainDigest('sunrey/civic/epoch_settlement_root/v1', Buffer.from(settlementDigest, 'hex')), 'hex')),
    claims: Object.freeze(settledClaims),
  });
  return Object.freeze({ epochId: input.epochId, settledClaims: Object.freeze(settledClaims), contributions, settled, settlementDigest });
}

/** Feed the epoch's SettledWork to the existing WISE emission under skyrey.emission.params.testnet.v3. */
export function wiseEmissionForEpoch(settlement: EpochSettlement, epoch: bigint) {
  const params = wiseParameterSetForEpoch(SKYREY_TESTNET_EMISSION_PARAMS_V3.parameterSetVersion, epoch);
  return computeEmissionComputation({ settled: settlement.settled, capMinor: params.capEMinor, phiPpm: params.phiMinorPpm });
}
