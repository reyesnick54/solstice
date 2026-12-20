import {
  compareAsciiEpochLabels,
  wiseEmissionTotal,
  wiseSplit,
  workMinorToWQ32,
} from '../../native-assets/wise.ts';
import type { WithoutI1ForbiddenFieldNames } from './i1-type-guard.ts';
import { totalSettledWorkMinor, type SettledWork } from './settled-work.ts';

export type EmissionShare = WithoutI1ForbiddenFieldNames<{
  readonly recipient: string;
  readonly quantity: bigint;
}>;

/**
 * Deterministic WISE emission result for epoch e: E_e = min(Cap_e, floor(phi_ppm * W_e / 1_000_000)).
 * CIP I1: shares and totals depend only on settled work and governance parameters.
 */
export type EmissionComputation = WithoutI1ForbiddenFieldNames<{
  readonly epochId: string;
  readonly workUnitsMinor: bigint;
  readonly capMinor: bigint;
  readonly phiPpm: bigint;
  readonly emissionMinor: bigint;
  readonly shares: readonly EmissionShare[];
}>;

export function computeEmissionMinor(input: {
  readonly workUnitsMinor: bigint;
  readonly capMinor: bigint;
  readonly phiPpm: bigint;
}): bigint {
  if (input.workUnitsMinor <= 0n || input.phiPpm <= 0n) {
    return 0n;
  }
  const wQ32 = workMinorToWQ32(input.workUnitsMinor);
  return wiseEmissionTotal(wQ32, {
    capEMinor: input.capMinor,
    phiMinorPpm: input.phiPpm,
    // Delay blocks are enforced at epoch settlement; not part of the WISE total formula.
    emissionDelayBlocks: 1n,
  });
}

function sortedVerifierEntries(settled: SettledWork): readonly { readonly recipient: string; readonly workMinor: bigint }[] {
  const merged = new Map<string, bigint>();
  for (const claim of settled.claims) {
    for (const verifier of claim.verifiers) {
      if (verifier.workMinor > 0n) {
        const prior = merged.get(verifier.verifierPseudonym) ?? 0n;
        merged.set(verifier.verifierPseudonym, prior + verifier.workMinor);
      }
    }
  }
  const rows = [...merged.entries()].map(([recipient, workMinor]) => ({ recipient, workMinor }));
  rows.sort((a, b) => compareAsciiEpochLabels(a.recipient, b.recipient));
  return Object.freeze(rows);
}

export function allocateEmissionShares(emissionMinor: bigint, settled: SettledWork): readonly EmissionShare[] {
  const workTotal = totalSettledWorkMinor(settled);
  if (emissionMinor <= 0n || workTotal <= 0n) {
    return Object.freeze([]);
  }
  const entries = sortedVerifierEntries(settled);
  const shares = wiseSplit(
    entries.map((row) => ({ epochPseudonym: row.recipient, deltaRMinor: row.workMinor })),
    emissionMinor,
  );
  return Object.freeze(
    shares.map((row) => Object.freeze({ recipient: row.epochPseudonym, quantity: row.quantity })),
  );
}

export function computeEmissionComputation(input: {
  readonly settled: SettledWork;
  readonly capMinor: bigint;
  readonly phiPpm: bigint;
}): EmissionComputation {
  const workUnitsMinor = totalSettledWorkMinor(input.settled);
  const emissionMinor = computeEmissionMinor({
    workUnitsMinor,
    capMinor: input.capMinor,
    phiPpm: input.phiPpm,
  });
  const shares = allocateEmissionShares(emissionMinor, input.settled);
  return Object.freeze({
    epochId: input.settled.epochId,
    workUnitsMinor,
    capMinor: input.capMinor,
    phiPpm: input.phiPpm,
    emissionMinor,
    shares,
  });
}