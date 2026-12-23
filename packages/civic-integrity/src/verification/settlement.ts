import { createHash } from 'node:crypto';

import {
  computeEmissionComputation,
  type SettledClaimWork,
  type SettledVerifierWork,
  type SettledWork,
} from '@solstice/sunrey-chain/skyrey/emission';
import {
  SKYREY_TESTNET_EMISSION_PARAMS_V3,
  wiseParameterSetForEpoch,
} from '@solstice/sunrey-chain/native-assets/wise';

import type { ClaimStatus } from '../status/status.ts';
import { ONE, qmul } from './fixed.ts';
import { rhoForLevel, type VerifierLevel } from './levels.ts';
import { cappedInfluence, stakeFromTrackRecord, type VerifierTrackRecord } from './gate-influence.ts';
import type { SkyreyVerificationParameterSetV1 } from './params.ts';
import type { RevealedBallot } from './types.ts';

export type SettlementContribution = Readonly<{
  readonly epochPseudonym: string;
  readonly deltaRMinor: bigint;
}>;

/** Fixed Q32.32 → minor-units floor (inverse of `workMinorToWQ32`). */
export const DELTA_R_Q32_TO_MINOR_RULE =
  'deltaRMinor = floor(deltaRQ32 / 2^32) via arithmetic right-shift by 32 bits' as const;

export const CIP_NON_REVEAL_PENALTY_Q32 = ONE / 10n;

export type SettleClaimInput = Readonly<{
  readonly claimId: string;
  readonly finalStatus: ClaimStatus;
  readonly ballots: readonly RevealedBallot[];
  readonly trackRecords: Readonly<Record<string, VerifierTrackRecord>>;
  readonly levels: Readonly<Record<string, VerifierLevel>>;
  readonly params: SkyreyVerificationParameterSetV1;
}>;

function gateOutcomeBit(status: ClaimStatus): 0 | 1 | null {
  if (status === 'CORROBORATED') {
    return 1;
  }
  if (status === 'DISPUTED') {
    return 0;
  }
  return null;
}

export function deltaRQ32ForBallot(input: {
  readonly probabilityQ32: bigint;
  readonly outcomeBit: 0 | 1;
  readonly rhoQ32: bigint;
  readonly influenceQ32: bigint;
}): bigint {
  const target = input.outcomeBit === 1 ? ONE : 0n;
  const d = input.probabilityQ32 - target;
  const quarter = ONE / 4n;
  const scoring = 4n * (quarter - qmul(d, d));
  return qmul(qmul(input.rhoQ32, input.influenceQ32), scoring);
}

export function deltaRQ32ToMinor(deltaRQ32: bigint): bigint {
  if (deltaRQ32 <= 0n) {
    return 0n;
  }
  return deltaRQ32 >> 32n;
}

export function settleClaimBallots(input: SettleClaimInput): readonly SettledVerifierWork[] {
  const outcome = gateOutcomeBit(input.finalStatus);
  if (outcome === null) {
    return Object.freeze([]);
  }
  const byPseudonym = new Map<string, bigint>();
  for (const ballot of input.ballots) {
    const record = input.trackRecords[ballot.epochPseudonym];
    const stake = record ? stakeFromTrackRecord(record) : 0n;
    const influence = cappedInfluence(stake);
    const level = input.levels[ballot.epochPseudonym] ?? 'L0';
    const rho = rhoForLevel(level);
    if (ballot.revealState === 'NON_REVEAL') {
      const prior = byPseudonym.get(ballot.epochPseudonym) ?? 0n;
      byPseudonym.set(ballot.epochPseudonym, prior - CIP_NON_REVEAL_PENALTY_Q32);
      continue;
    }
    const delta = deltaRQ32ForBallot({
      probabilityQ32: ballot.probabilityQ32,
      outcomeBit: outcome,
      rhoQ32: rho,
      influenceQ32: influence,
    });
    const earn = delta > 0n ? delta : 0n;
    const prior = byPseudonym.get(ballot.epochPseudonym) ?? 0n;
    byPseudonym.set(ballot.epochPseudonym, prior + earn);
  }
  const rows: SettledVerifierWork[] = [];
  const keys = [...byPseudonym.keys()].sort((a, b) => a.localeCompare(b));
  for (const pseudonym of keys) {
    const totalQ32 = byPseudonym.get(pseudonym) ?? 0n;
    const workMinor = deltaRQ32ToMinor(totalQ32);
    if (workMinor <= 0n) {
      continue;
    }
    rows.push(Object.freeze({ verifierPseudonym: pseudonym, workMinor }));
  }
  return Object.freeze(rows);
}

export function settlementContributionsFromClaims(
  claims: readonly SettledClaimWork[],
): readonly SettlementContribution[] {
  const merged = new Map<string, bigint>();
  for (const claim of claims) {
    for (const row of claim.verifiers) {
      if (row.workMinor <= 0n) {
        continue;
      }
      merged.set(row.verifierPseudonym, (merged.get(row.verifierPseudonym) ?? 0n) + row.workMinor);
    }
  }
  return Object.freeze(
    [...merged.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([epochPseudonym, deltaRMinor]) => Object.freeze({ epochPseudonym, deltaRMinor })),
  );
}

export function settlementRootDigest(epochId: string, contributions: readonly SettlementContribution[]): Uint8Array {
  const canonical = contributions.map((row) => ({
    epochPseudonym: row.epochPseudonym,
    deltaRMinor: row.deltaRMinor.toString(),
  }));
  const bytes = Buffer.from(JSON.stringify({ epochId, contributions: canonical }), 'utf8');
  return new Uint8Array(createHash('sha256').update(bytes).digest());
}

export function buildSettledWork(input: {
  readonly epochId: string;
  readonly claims: readonly SettledClaimWork[];
}): SettledWork {
  const digest = settlementRootDigest(
    input.epochId,
    settlementContributionsFromClaims(input.claims),
  );
  return Object.freeze({
    epochId: input.epochId,
    settlementRootDigest: digest,
    claims: Object.freeze([...input.claims]),
  });
}

export function wiseEpochFromSettledWork(settled: SettledWork, epoch: bigint = 1n) {
  const contributions = settlementContributionsFromClaims(settled.claims);
  const wiseParams = wiseParameterSetForEpoch(
    SKYREY_TESTNET_EMISSION_PARAMS_V3.parameterSetVersion,
    epoch,
  );
  const computation = computeEmissionComputation({
    settled,
    capMinor: wiseParams.capEMinor,
    phiPpm: wiseParams.phiMinorPpm,
  });
  return Object.freeze({
    settled,
    contributions,
    computation,
    parameterSetVersion: SKYREY_TESTNET_EMISSION_PARAMS_V3.parameterSetVersion,
  });
}