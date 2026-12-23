/** P_k from sorted ascending draws: index min(N − 1, floor(N·k / 100)). */
export function percentileFromSorted(sortedAsc: readonly bigint[], k: 5 | 50 | 95): bigint {
  const n = sortedAsc.length;
  if (n === 0) {
    throw new RangeError('percentileFromSorted requires non-empty draws');
  }
  const idx = Math.min(n - 1, Math.floor((n * k) / 100));
  return sortedAsc[idx]!;
}