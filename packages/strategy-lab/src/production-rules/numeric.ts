import type { DailyBar } from './types.ts';

const TRADING_DAYS_PER_MONTH = 21;

export function tradingDaysForMonths(months: number): number {
  return months * TRADING_DAYS_PER_MONTH;
}

export function trendReturnBps(closes: readonly bigint[]): bigint | null {
  if (closes.length < 2) {
    return null;
  }
  const start = closes[0]!;
  const end = closes[closes.length - 1]!;
  if (start <= 0n) {
    return null;
  }
  return ((end - start) * 10_000n) / start;
}

export function realizedVolBps(closes: readonly bigint[]): bigint | null {
  if (closes.length < 3) {
    return null;
  }
  const returns: bigint[] = [];
  for (let i = 1; i < closes.length; i++) {
    const prev = closes[i - 1]!;
    const cur = closes[i]!;
    if (prev <= 0n) {
      continue;
    }
    returns.push(((cur - prev) * 10_000n) / prev);
  }
  if (returns.length === 0) {
    return null;
  }
  const mean = returns.reduce((a, b) => a + b, 0n) / BigInt(returns.length);
  let varAcc = 0n;
  for (const r of returns) {
    const d = r - mean;
    varAcc += d * d;
  }
  const variance = varAcc / BigInt(returns.length);
  return bigintSqrt(variance);
}

function bigintSqrt(value: bigint): bigint {
  if (value <= 0n) {
    return 0n;
  }
  let x = value;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + value / x) / 2n;
  }
  return x;
}

export function volScaledWeightBps(input: {
  readonly realizedVolBps: bigint;
  readonly targetVolBps: number;
  readonly maxWeightBps: number;
}): number {
  if (input.realizedVolBps <= 0n) {
    return input.maxWeightBps;
  }
  const vol = Number(input.realizedVolBps);
  const scaled = Math.floor((input.targetVolBps / vol) * 10_000);
  return Math.min(input.maxWeightBps, Math.max(0, scaled));
}

export function rollingHighMinor(bars: readonly DailyBar[], lookback: number): bigint | null {
  if (bars.length < lookback) {
    return null;
  }
  const window = bars.slice(-lookback);
  return window.reduce((max, b) => (b.highMinor > max ? b.highMinor : max), 0n);
}

export function rollingLowMinor(bars: readonly DailyBar[], lookback: number): bigint | null {
  if (bars.length < lookback) {
    return null;
  }
  const window = bars.slice(-lookback);
  return window.reduce((min, b) => (b.lowMinor < min ? b.lowMinor : min), bars[0]!.lowMinor);
}

export function averageVolumeUnits(bars: readonly DailyBar[], lookback: number): bigint | null {
  if (bars.length < lookback) {
    return null;
  }
  const window = bars.slice(-lookback);
  const sum = window.reduce((acc, b) => acc + b.volumeUnits, 0n);
  return sum / BigInt(lookback);
}

export function momentumBpsExcludingRecent(
  closes: readonly bigint[],
  totalDays: number,
  skipRecentDays: number,
): bigint | null {
  if (closes.length < totalDays) {
    return null;
  }
  const endIdx = closes.length - skipRecentDays;
  if (endIdx <= 0) {
    return null;
  }
  const startIdx = endIdx - totalDays;
  if (startIdx < 0) {
    return null;
  }
  return trendReturnBps(closes.slice(startIdx, endIdx));
}