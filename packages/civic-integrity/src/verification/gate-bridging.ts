import { civicRecordDigest } from '../codec/hash.ts';
import { ONE, qdiv, qmul } from './fixed.ts';
import type { SkyreyVerificationParameterSetV1 } from './params.ts';

export type GateBridgingBallot = Readonly<{
  readonly probabilityQ32: bigint;
  readonly influenceQ32: bigint;
  readonly trustedCoreEligible: boolean;
}>;

export type GateBridgingResult = Readonly<{
  readonly bridgedSignalQ32: bigint;
  readonly trustedCoreTrialCount: bigint;
  readonly trustedCoreSuccessWeightQ32: bigint;
  readonly bridgingModelDigest: string;
}>;

export type GateBridgingOutcome =
  | 'CORROBORATED'
  | 'DISPUTED'
  | 'OPEN'
  | 'NEEDS_EVIDENCE';

export function computeGateBridgedSignal(ballots: readonly GateBridgingBallot[]): bigint {
  let weightSum = 0n;
  let weighted = 0n;
  for (const ballot of ballots) {
    weightSum += ballot.influenceQ32;
    weighted += qmul(ballot.influenceQ32, ballot.probabilityQ32);
  }
  if (weightSum === 0n) {
    return ONE / 2n;
  }
  return qdiv(weighted, weightSum);
}

export function digestGateBridgingModel(
  params: SkyreyVerificationParameterSetV1,
  ballots: readonly GateBridgingBallot[],
  bridgedSignalQ32: bigint,
): string {
  const rows = ballots
    .map((b, index) => ({
      index,
      p: b.probabilityQ32.toString(),
      w: b.influenceQ32.toString(),
      core: b.trustedCoreEligible,
    }))
    .sort((a, b) => a.index - b.index);
  return civicRecordDigest('sunrey/civic/bridging_model/v1', {
    parameterSetVersion: params.parameterSetVersion,
    bridgedSignalQ32: bridgedSignalQ32.toString(),
    ballots: rows,
  });
}

function wilsonLowerBoundQ32(successesQ32: bigint, trials: bigint, z2Q32: bigint): bigint {
  if (trials <= 0n) {
    return 0n;
  }
  const n = trials;
  const p = qdiv(successesQ32, n);
  const z2 = z2Q32;
  const numInner = qmul(p, ONE - p);
  const sqrtTerm = qdiv(numInner, n);
  const underRoot = sqrtTerm + qdiv(z2, 4n * n * n);
  const root = qSqrt(qmul(underRoot, ONE));
  const z = qSqrt(z2);
  const numerator = p + qdiv(z2, 2n * n) - qmul(z, root);
  const denominator = ONE + qdiv(z2, n);
  return qdiv(numerator, denominator);
}

function qSqrt(a: bigint): bigint {
  if (a <= 0n) {
    return 0n;
  }
  let x = a;
  let y = (x + ONE) / 2n;
  while (y < x) {
    x = y;
    y = (x + qdiv(a, x)) / 2n;
  }
  return x;
}

function gateTrustedCoreWilsonOk(
  coreSuccessWeightQ32: bigint,
  coreTrialCount: bigint,
  thresholdQ32: bigint,
  z2Q32: bigint,
): boolean {
  const lb = wilsonLowerBoundQ32(coreSuccessWeightQ32, coreTrialCount, z2Q32);
  return lb >= thresholdQ32;
}

export function decideGateBridgingOutcome(
  params: SkyreyVerificationParameterSetV1,
  ballots: readonly GateBridgingBallot[],
): { readonly result: GateBridgingResult; readonly outcome: GateBridgingOutcome } {
  const bridged = computeGateBridgedSignal(ballots);
  let coreTrials = 0n;
  let coreSuccessWeight = 0n;
  for (const ballot of ballots) {
    if (!ballot.trustedCoreEligible) {
      continue;
    }
    coreTrials += 1n;
    coreSuccessWeight += ballot.probabilityQ32;
  }
  const digest = digestGateBridgingModel(params, ballots, bridged);
  const result: GateBridgingResult = Object.freeze({
    bridgedSignalQ32: bridged,
    trustedCoreTrialCount: coreTrials,
    trustedCoreSuccessWeightQ32: coreSuccessWeight,
    bridgingModelDigest: digest,
  });
  const half = ONE / 2n;
  const abstainHalfBand = qdiv(params.deltaQ32, 2n);
  const lowOpen = half - abstainHalfBand;
  const highOpen = half + abstainHalfBand;
  const wilsonOk =
    coreTrials > 0n &&
    gateTrustedCoreWilsonOk(
      coreSuccessWeight,
      coreTrials,
      params.trustedCoreThresholdQ32,
      params.wilsonZ2Q32,
    );
  let outcome: GateBridgingOutcome;
  if (bridged >= params.thetaQ32 && wilsonOk) {
    outcome = 'CORROBORATED';
  } else if (bridged <= ONE - params.thetaQ32) {
    outcome = 'DISPUTED';
  } else if (bridged >= lowOpen && bridged <= highOpen) {
    outcome = 'OPEN';
  } else {
    outcome = 'NEEDS_EVIDENCE';
  }
  return { result, outcome };
}