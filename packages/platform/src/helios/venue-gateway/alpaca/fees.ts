import { decimalToUnits } from '../decimal.ts';
import { QUOTE_MINOR_DECIMALS } from './instruments.ts';

/** Default taker fee (bps); keep aligned with `SimulatedAlpacaExchange` and fill estimation. */
export const ALPACA_DEFAULT_TAKER_FEE_BPS = 40n;

export function fillNotionalMinorUnits(filled: bigint, priceMinor: bigint, quantityDecimals: number): bigint {
  const raw = filled * priceMinor;
  if (quantityDecimals <= 0) return raw;
  const scale = 10n ** BigInt(quantityDecimals);
  return raw / scale + ((raw % scale) * 2n >= scale ? 1n : 0n);
}

export function alpacaCommissionMinorUnits(commission: string | undefined, notionalMinor: bigint): bigint {
  if (commission !== undefined && commission !== '' && commission !== '0') {
    const feeUsd4 = decimalToUnits(commission, 4, 'EXACT');
    return (feeUsd4 + 50n) / 100n;
  }
  const raw = notionalMinor * ALPACA_DEFAULT_TAKER_FEE_BPS;
  return raw / 10_000n + (raw % 10_000n === 0n ? 0n : 1n);
}

export function alpacaCashMinorUnits(cashUsd: string): bigint {
  return decimalToUnits(cashUsd, QUOTE_MINOR_DECIMALS, 'DOWN');
}