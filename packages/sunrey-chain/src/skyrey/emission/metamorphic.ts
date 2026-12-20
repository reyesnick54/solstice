import { computeEmissionComputation, type EmissionComputation } from './emission-computation.ts';
import type { SettledWork } from './settled-work.ts';

/**
 * Decoy civic graph outputs carried beside emission inputs for metamorphic proofs only.
 * Emission code must never read this bag (CIP I1).
 */
export type DecoyCivicOutput = {
  readonly outputId: string;
  readonly digest: string;
  readonly polarity: 'random' | 'inverted' | 'zeroed';
};

export type EmissionMetamorphicContext = {
  readonly settled: SettledWork;
  readonly capMinor: bigint;
  readonly phiPpm: bigint;
  /** Ignored by `runScoreBlindEmission`; present only to perturb tests. */
  readonly decoyOutputs: readonly DecoyCivicOutput[];
};

export function runWorkIndexedEmission(context: EmissionMetamorphicContext): EmissionComputation {
  return computeEmissionComputation({
    settled: context.settled,
    capMinor: context.capMinor,
    phiPpm: context.phiPpm,
  });
}

export function emissionComputationDigestHex(computation: EmissionComputation): string {
  const parts: string[] = [
    computation.epochId,
    computation.workUnitsMinor.toString(),
    computation.capMinor.toString(),
    computation.phiPpm.toString(),
    computation.emissionMinor.toString(),
  ];
  for (const share of computation.shares) {
    parts.push(`${share.recipient}:${share.quantity.toString()}`);
  }
  let h = 2166136261;
  const text = parts.join('|');
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}