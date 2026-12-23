import { q } from './fixed.ts';

export const SKYREY_POBV_PARAMETER_SET_VERSION = 'skyrey.pobv.params.testnet.v1' as const;

/** Governance-bounded defaults (ADR-0053 §8). */
export const SKYREY_POBV_DEFAULTS = Object.freeze({
  betaPlus: q(40n, 100n),
  theta: q(67n, 100n),
  delta: q(25n, 100n),
  quorum: 15n,
  iota: q(10n, 100n),
  gamma: q(15n, 100n),
  challengeWindowDays: 14n,
  trustedCoreThreshold: q(60n, 100n),
  wilsonZ: q(196n, 100n),
} as const);

export type SkyreyPobvParameters = Readonly<{
  readonly parameterSetVersion: typeof SKYREY_POBV_PARAMETER_SET_VERSION;
  readonly betaPlus: bigint;
  readonly theta: bigint;
  readonly delta: bigint;
  readonly quorum: bigint;
  readonly iota: bigint;
  readonly gamma: bigint;
  readonly challengeWindowDays: bigint;
  readonly trustedCoreThreshold: bigint;
  readonly wilsonZ: bigint;
}>;

export function defaultSkyreyPobvParameters(): SkyreyPobvParameters {
  return Object.freeze({
    parameterSetVersion: SKYREY_POBV_PARAMETER_SET_VERSION,
    ...SKYREY_POBV_DEFAULTS,
  });
}