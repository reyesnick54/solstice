/**
 * Canonical WISE (Work Integrity Scaled Emission) — shared by chain and civic-integrity.
 */

export const WISE_PHI_SCALE_PPM = 1_000_000n;
export const Q32_SCALE = 1n << 32n;

/** Matches `SKYREY_CHALLENGE_WINDOW_BLOCKS_TESTNET` in emit-epoch.ts (not imported — circular). */
const TESTNET_V2_CHALLENGE_WINDOW_BLOCKS = 14n * 24n * 60n * 60n;

export const SKYREY_TESTNET_EMISSION_PARAMS_V2 = Object.freeze({
  parameterSetVersion: 'skyrey.emission.params.testnet.v2',
  capEMinor: 10_000_000_000_000n,
  phiMinorPpm: 500_000n,
  emissionDelayBlocks: 1n,
  challengeWindowBlocks: TESTNET_V2_CHALLENGE_WINDOW_BLOCKS,
  blocksPerEpoch: 0n,
} as const);

/** Same economics as v2; new stabilisation emission rules ship under v3 only. */
export const SKYREY_TESTNET_EMISSION_PARAMS_V3 = Object.freeze({
  parameterSetVersion: 'skyrey.emission.params.testnet.v3',
  capEMinor: 10_000_000_000_000n,
  phiMinorPpm: 500_000n,
  emissionDelayBlocks: 1n,
  challengeWindowBlocks: 10n,
  blocksPerEpoch: 6n,
  maxEpochs: 520n,
} as const);

export type WiseParameterSet = {
  readonly capEMinor: bigint;
  readonly phiMinorPpm: bigint;
  readonly emissionDelayBlocks: bigint;
  readonly challengeWindowBlocks?: bigint;
  readonly blocksPerEpoch?: bigint;
};

const ASCII_EPOCH_LABEL = /^[a-z0-9._:-]+$/;

export function validateAsciiEpochLabel(label: string): void {
  if (!label || !ASCII_EPOCH_LABEL.test(label)) {
    throw new TypeError('epoch label must match [a-z0-9._:-]');
  }
}

export function compareAsciiEpochLabels(left: string, right: string): number {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

export function workMinorToWQ32(workMinor: bigint): bigint {
  const max = (1n << 127n) >> 32n;
  if (workMinor > max) {
    throw new RangeError('work minor overflows Q32.32 integer lane');
  }
  return workMinor << 32n;
}

export function wQ32ToWorkMinor(wQ32: bigint): bigint {
  if (wQ32 < 0n || (wQ32 & (Q32_SCALE - 1n)) !== 0n) {
    throw new TypeError('w_q32 must be a non-negative whole Q32.32 integer');
  }
  return wQ32 >> 32n;
}

export function wiseEmissionTotal(wQ32: bigint, params: WiseParameterSet): bigint {
  if (wQ32 < 0n) {
    throw new TypeError('w_q32 must be non-negative');
  }
  const workMinor = wQ32ToWorkMinor(wQ32);
  if (workMinor === 0n) {
    return 0n;
  }
  const uncapped = (workMinor * params.phiMinorPpm) / WISE_PHI_SCALE_PPM;
  return uncapped < params.capEMinor ? uncapped : params.capEMinor;
}

export type WiseContributionShare = {
  readonly epochPseudonym: string;
  readonly deltaRMinor: bigint;
  readonly quantity: bigint;
};

type ContributionRow = {
  readonly epochPseudonym: string;
  readonly deltaRMinor: bigint;
};

function sortedContributions(
  contributions: readonly ContributionRow[],
): readonly ContributionRow[] {
  return Object.freeze(
    [...contributions].sort((a, b) => compareAsciiEpochLabels(a.epochPseudonym, b.epochPseudonym)),
  );
}

function validateContributionRows(contributions: readonly ContributionRow[]): bigint {
  if (contributions.length === 0) {
    throw new TypeError('contributions required');
  }
  let workTotal = 0n;
  for (const row of contributions) {
    validateAsciiEpochLabel(row.epochPseudonym);
    if (row.deltaRMinor <= 0n) {
      throw new TypeError('deltaR must be positive');
    }
    workTotal += row.deltaRMinor;
  }
  return workTotal;
}

/** Legacy testnet v2 — floor split then spare units in pseudonym sort order (replay only). */
export function wiseSplitLegacyV2(
  contributions: readonly ContributionRow[],
  emissionTotal: bigint,
): readonly WiseContributionShare[] {
  if (emissionTotal === 0n) {
    if (contributions.some((c) => c.deltaRMinor > 0n)) {
      throw new TypeError('non-zero work with zero emission');
    }
    return Object.freeze([]);
  }
  const workTotal = validateContributionRows(contributions);
  const sorted = sortedContributions(contributions);
  let assigned = 0n;
  const floors: { pseudonym: string; delta: bigint; floor: bigint }[] = [];
  for (const row of sorted) {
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

/** Largest-remainder split (testnet v3+). */
export function wiseSplit(
  contributions: readonly ContributionRow[],
  emissionTotal: bigint,
): readonly WiseContributionShare[] {
  if (emissionTotal === 0n) {
    if (contributions.some((c) => c.deltaRMinor > 0n)) {
      throw new TypeError('non-zero work with zero emission');
    }
    return Object.freeze([]);
  }
  const workTotal = validateContributionRows(contributions);
  const sorted = sortedContributions(contributions);
  let assigned = 0n;
  const rows: {
    readonly pseudonym: string;
    readonly delta: bigint;
    readonly floor: bigint;
    readonly remainder: bigint;
  }[] = [];
  for (const row of sorted) {
    const product = emissionTotal * row.deltaRMinor;
    const floor = product / workTotal;
    const remainder = product % workTotal;
    assigned += floor;
    rows.push({
      pseudonym: row.epochPseudonym,
      delta: row.deltaRMinor,
      floor,
      remainder,
    });
  }
  let spare = emissionTotal - assigned;
  const extras = new Array<bigint>(rows.length).fill(0n);
  if (spare > 0n) {
    const order = rows
      .map((_, index) => index)
      .sort((left, right) => {
        const remCmp = rows[right]!.remainder - rows[left]!.remainder;
        if (remCmp !== 0n) {
          return remCmp > 0n ? 1 : -1;
        }
        return compareAsciiEpochLabels(rows[left]!.pseudonym, rows[right]!.pseudonym);
      });
    for (let i = 0; i < Number(spare); i += 1) {
      extras[order[i]!] = 1n;
    }
  }
  return Object.freeze(
    rows.map((row, index) =>
      Object.freeze({
        epochPseudonym: row.pseudonym,
        deltaRMinor: row.delta,
        quantity: row.floor + extras[index]!,
      }),
    ),
  );
}

export function wiseSplitForParameterSet(
  parameterSetVersion: string,
  contributions: readonly ContributionRow[],
  emissionTotal: bigint,
): readonly WiseContributionShare[] {
  if (parameterSetVersion === SKYREY_TESTNET_EMISSION_PARAMS_V2.parameterSetVersion) {
    return wiseSplitLegacyV2(contributions, emissionTotal);
  }
  if (parameterSetVersion === SKYREY_TESTNET_EMISSION_PARAMS_V3.parameterSetVersion) {
    return wiseSplit(contributions, emissionTotal);
  }
  throw new TypeError('unsupported parameter set for WISE split');
}