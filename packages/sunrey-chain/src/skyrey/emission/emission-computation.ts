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

const PPM_DENOMINATOR = 1_000_000n;

export function computeEmissionMinor(input: {
  readonly workUnitsMinor: bigint;
  readonly capMinor: bigint;
  readonly phiPpm: bigint;
}): bigint {
  if (input.workUnitsMinor <= 0n || input.phiPpm <= 0n) {
    return 0n;
  }
  const raw = (input.workUnitsMinor * input.phiPpm) / PPM_DENOMINATOR;
  return raw <= input.capMinor ? raw : input.capMinor;
}

function sortedVerifierEntries(settled: SettledWork): readonly { readonly recipient: string; readonly workMinor: bigint }[] {
  const rows: { recipient: string; workMinor: bigint }[] = [];
  for (const claim of settled.claims) {
    for (const verifier of claim.verifiers) {
      if (verifier.workMinor > 0n) {
        rows.push({ recipient: verifier.verifierPseudonym, workMinor: verifier.workMinor });
      }
    }
  }
  rows.sort((a, b) => a.recipient.localeCompare(b.recipient));
  return Object.freeze(rows);
}

export function allocateEmissionShares(emissionMinor: bigint, settled: SettledWork): readonly EmissionShare[] {
  const workTotal = totalSettledWorkMinor(settled);
  if (emissionMinor <= 0n || workTotal <= 0n) {
    return Object.freeze([]);
  }
  const entries = sortedVerifierEntries(settled);
  const shares: EmissionShare[] = [];
  let allocated = 0n;
  for (let index = 0; index < entries.length; index += 1) {
    const row = entries[index]!;
    let quantity: bigint;
    if (index === entries.length - 1) {
      quantity = emissionMinor - allocated;
    } else {
      quantity = (emissionMinor * row.workMinor) / workTotal;
      allocated += quantity;
    }
    shares.push(Object.freeze({ recipient: row.recipient, quantity }));
  }
  return Object.freeze(shares);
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