import { createHash } from 'node:crypto';

import type { SettledWork } from '@solstice/sunrey-chain/skyrey/emission';
import { wiseEmissionTotal, wiseSplit, workMinorToWQ32 } from '@solstice/sunrey-chain/native-assets/wise';
import {
  SKYREY_TESTNET_EMISSION_PARAMS_V3,
  wiseParameterSetForEpoch,
} from '@solstice/sunrey-chain/native-assets/wise';

import { civicDomainDigest } from '../codec/hash.ts';
import { compareCodeUnit } from './fixed.ts';
import type { EpochSettlementRow } from './types.ts';

export function accumulateDeltaR(
  ledger: Map<string, bigint>,
  epochPseudonym: string,
  delta: bigint,
): void {
  if (delta <= 0n) {
    return;
  }
  ledger.set(epochPseudonym, (ledger.get(epochPseudonym) ?? 0n) + delta);
}

export function workMinorFromBallot(input: {
  readonly influenceQ32: bigint;
  readonly baseBallotWorkMinor: bigint;
}): bigint {
  return (input.baseBallotWorkMinor * input.influenceQ32) / (1n << 32n);
}

export function buildSettlementContributions(ledger: Map<string, bigint>): readonly EpochSettlementRow[] {
  const rows: EpochSettlementRow[] = [];
  for (const [epochPseudonym, deltaRMinor] of [...ledger.entries()].sort(([a], [b]) =>
    compareCodeUnit(a, b),
  )) {
    if (deltaRMinor > 0n) {
      rows.push(Object.freeze({ epochPseudonym, deltaRMinor }));
    }
  }
  return Object.freeze(rows);
}

export function settlementRootDigest(epochId: string, rows: readonly EpochSettlementRow[]): Uint8Array {
  const canonical = rows.map((r) => `${r.epochPseudonym}:${r.deltaRMinor.toString()}`).join(',');
  const hex = civicDomainDigest('sunrey/civic/settlement_root/v1', Buffer.from(`${epochId}|${canonical}`, 'utf8'));
  return Uint8Array.from(Buffer.from(hex, 'hex'));
}

export function buildSettledWork(epochId: string, rows: readonly EpochSettlementRow[]): SettledWork {
  const claims = Object.freeze([
    Object.freeze({
      claimId: `epoch.settlement.${epochId}`,
      verifiers: Object.freeze(
        rows.map((row) =>
          Object.freeze({
            verifierPseudonym: row.epochPseudonym,
            workMinor: row.deltaRMinor,
          }),
        ),
      ),
    }),
  ]);
  const digest = settlementRootDigest(epochId, rows);
  return Object.freeze({
    epochId,
    settlementRootDigest: digest,
    claims,
  });
}

export function emissionSharesForSettlement(rows: readonly EpochSettlementRow[], epochIndex: bigint) {
  const params = wiseParameterSetForEpoch(
    SKYREY_TESTNET_EMISSION_PARAMS_V3.parameterSetVersion,
    epochIndex,
  );
  const contributions = rows.map((r) =>
    Object.freeze({ epochPseudonym: r.epochPseudonym, deltaRMinor: r.deltaRMinor }),
  );
  let totalWork = 0n;
  for (const row of rows) {
    totalWork += row.deltaRMinor;
  }
  const wQ32 = workMinorToWQ32(totalWork);
  const emissionTotal = wiseEmissionTotal(wQ32, params);
  const shares = wiseSplit(contributions, emissionTotal);
  return Object.freeze({ emissionTotal, shares, totalWork });
}

export function emissionShareByPseudonym(
  rows: readonly EpochSettlementRow[],
  epochIndex: bigint,
): ReadonlyMap<string, bigint> {
  const { shares } = emissionSharesForSettlement(rows, epochIndex);
  const out = new Map<string, bigint>();
  for (const share of shares) {
    out.set(share.epochPseudonym, share.quantity);
  }
  return out;
}

export function settledWorkDigest(settled: SettledWork): string {
  return createHash('sha256').update(Buffer.from(settled.settlementRootDigest)).digest('hex');
}