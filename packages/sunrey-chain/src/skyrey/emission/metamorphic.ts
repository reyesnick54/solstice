import type { SettledWork } from './settled-work.ts';

/**
 * Decoy civic graph outputs carried beside emission inputs for metamorphic proofs only.
 * Consensus validators never receive this bag (CIP I1).
 */
export type DecoyCivicOutput = {
  readonly outputId: string;
  readonly digest: string;
  readonly polarity: 'random' | 'inverted' | 'zeroed' | 'extreme';
};

/** @deprecated Non-consensus reference helper — use `consensus-metamorphic.ts` for I1 proofs. */
export type EmissionMetamorphicContext = {
  readonly settled: SettledWork;
  readonly capMinor: bigint;
  readonly phiPpm: bigint;
  readonly decoyOutputs: readonly DecoyCivicOutput[];
};