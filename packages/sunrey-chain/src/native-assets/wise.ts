/**
 * WISE (Work Integrity Scaled Emission) — must match `packages/civic-integrity/src/emission/wise.ts`.
 */

export const WISE_PHI_SCALE_PPM = 1_000_000n;
export const Q32_SCALE = 1n << 32n;
export const SKYREY_TESTNET_EMISSION_PARAMS_V2 = Object.freeze({
  parameterSetVersion: 'skyrey.emission.params.testnet.v2',
  capEMinor: 10_000_000_000_000n,
  phiMinorPpm: 500_000n,
  emissionDelayBlocks: 1n,
} as const);

/** Same economics as v2; new stabilisation emission rules ship under v3 only. */
export const SKYREY_TESTNET_EMISSION_PARAMS_V3 = Object.freeze({
  parameterSetVersion: 'skyrey.emission.params.testnet.v3',
  capEMinor: 10_000_000_000_000n,
  phiMinorPpm: 500_000n,
  emissionDelayBlocks: 1n,
} as const);

export type WiseParameterSet = {
  readonly capEMinor: bigint;
  readonly phiMinorPpm: bigint;
  readonly emissionDelayBlocks: bigint;
};

export function workMinorToWQ32(workMinor: bigint): bigint {
  const max = (1n << 127n) >> 32n;
  if (workMinor > max) {
    throw new RangeError('work minor overflows Q32.32 integer lane');
  }
  return workMinor << 32n;
}

export function wQ32ToWorkMinor(wQ32: bigint): bigint {
  if ((wQ32 & (Q32_SCALE - 1n)) !== 0n) {
    throw new TypeError('w_q32 must be a non-negative whole Q32.32 integer');
  }
  return wQ32 >> 32n;
}

export function wiseEmissionTotal(wQ32: bigint, params: WiseParameterSet): bigint {
  const workMinor = wQ32ToWorkMinor(wQ32);
  if (workMinor === 0n) {
    return 0n;
  }
  const uncapped = (workMinor * params.phiMinorPpm) / WISE_PHI_SCALE_PPM;
  return uncapped < params.capEMinor ? uncapped : params.capEMinor;
}

export function wiseSplit(
  contributions: readonly { readonly epochPseudonym: string; readonly deltaRMinor: bigint }[],
  emissionTotal: bigint,
): readonly { readonly epochPseudonym: string; readonly deltaRMinor: bigint; readonly quantity: bigint }[] {
  if (emissionTotal === 0n) {
    if (contributions.some((c) => c.deltaRMinor > 0n)) {
      throw new TypeError('non-zero work with zero emission');
    }
    return Object.freeze([]);
  }
  if (contributions.length === 0) {
    throw new TypeError('contributions required');
  }
  const sorted = [...contributions].sort((a, b) => a.epochPseudonym.localeCompare(b.epochPseudonym));
  const workTotal = sorted.reduce((acc, row) => acc + row.deltaRMinor, 0n);
  let assigned = 0n;
  const floors: { pseudonym: string; delta: bigint; floor: bigint }[] = [];
  for (const row of sorted) {
    if (row.deltaRMinor <= 0n) {
      throw new TypeError('deltaR must be positive');
    }
    const floor = (emissionTotal * row.deltaRMinor) / workTotal;
    assigned += floor;
    floors.push({ pseudonym: row.epochPseudonym, delta: row.deltaRMinor, floor });
  }
  let remainder = emissionTotal - assigned;
  return Object.freeze(
    floors.map((row) => {
      const extra = remainder > 0n ? (remainder--, 1n) : 0n;
      return Object.freeze({
        epochPseudonym: row.pseudonym,
        deltaRMinor: row.delta,
        quantity: row.floor + extra,
      });
    }),
  );
}