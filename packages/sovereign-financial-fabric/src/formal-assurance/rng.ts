/** Deterministic mulberry32 PRNG for bounded property sequences. */

export type SeededRng = {
  readonly seed: number;
  int: (min: number, max: number) => number;
  pick: <T>(items: readonly T[]) => T;
  bigint: (min: bigint, max: bigint) => bigint;
};

export function createSeededRng(seed: number): SeededRng {
  let state = seed >>> 0;
  const next = (): number => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    seed,
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    pick(items) {
      if (items.length === 0) {
        throw new Error('pick from empty array');
      }
      return items[this.int(0, items.length - 1)]!;
    },
    bigint(min, max) {
      const span = max - min;
      if (span <= 0n) {
        return min;
      }
      const bits = span.toString(2).length;
      let candidate = 0n;
      for (let i = 0; i < bits; i += 1) {
        if (next() > 0.5) {
          candidate |= 1n << BigInt(i);
        }
      }
      return min + (candidate % (span + 1n));
    },
  };
}