/**
 * Off-consensus differential-privacy budget for published civic aggregates (OpenDP =0.17.0 target, ADR-0054).
 * Simulation: Laplace noise from a deterministic seed — not wired to opendp until release controls land.
 */

import { createHash } from 'node:crypto';

import { SKYREY_PRIVACY_PARAMS_TESTNET_V1 } from './params.ts';

export type DpBudgetLedgerEntry = Readonly<{
  readonly sequence: number;
  readonly releaseId: string;
  readonly epsilonMilliSpent: number;
  readonly deltaMilli: number;
  readonly entryDigest: string;
}>;

export class SkyreyDpBudgetLedger {
  private readonly log: DpBudgetLedgerEntry[] = [];
  private spentMilli = 0;

  remainingEpsilonMilli(): number {
    return SKYREY_PRIVACY_PARAMS_TESTNET_V1.dpEpsilonBudgetMilli - this.spentMilli;
  }

  spend(input: Readonly<{ readonly releaseId: string; readonly epsilonMilli: number; readonly deltaMilli: number }>): DpBudgetLedgerEntry {
    if (input.epsilonMilli <= 0) {
      throw new TypeError('epsilonMilli must be positive');
    }
    if (this.spentMilli + input.epsilonMilli > SKYREY_PRIVACY_PARAMS_TESTNET_V1.dpEpsilonBudgetMilli) {
      throw new Error('DP epsilon budget exhausted');
    }
    const sequence = this.log.length;
    const entryDigest = createHash('sha256')
      .update([String(sequence), input.releaseId, String(input.epsilonMilli), String(input.deltaMilli)].join('\0'))
      .digest('hex');
    const entry = Object.freeze({
      sequence,
      releaseId: input.releaseId,
      epsilonMilliSpent: input.epsilonMilli,
      deltaMilli: input.deltaMilli,
      entryDigest,
    });
    this.log.push(entry);
    this.spentMilli += input.epsilonMilli;
    return entry;
  }

  entries(): readonly DpBudgetLedgerEntry[] {
    return Object.freeze([...this.log]);
  }
}

/** Deterministic Laplace noise for simulation exports (never used on-chain). */
export function simulationLaplaceNoise(input: Readonly<{
  readonly seed: string;
  readonly sensitivity: number;
  readonly epsilonMilli: number;
}>): number {
  const h = createHash('sha256').update(input.seed).digest();
  const u = (h[0]! / 255 + h[1]! / 65_025) - 0.5;
  const scale = input.sensitivity * 1000 / Math.max(1, input.epsilonMilli);
  return u >= 0 ? -scale * Math.log(1 - u * 2) : scale * Math.log(1 + u * 2);
}