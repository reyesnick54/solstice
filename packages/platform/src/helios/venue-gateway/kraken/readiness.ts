import type { Clock } from '@solstice/config';
import { decimalToUnits, mulDivHalfUp, unitsToDecimal } from '../decimal.ts';
import type { ExperimentRiskLimits } from '../experiment/policy.ts';
import type { KrakenVenueGateway } from './gateway.ts';
import { krakenInstrument, QUOTE_MINOR_DECIMALS } from './instruments.ts';

export type ReadinessStatus = 'PASS' | 'WARN' | 'FAIL';

export type ReadinessCheck = {
  readonly id: string;
  readonly status: ReadinessStatus;
  readonly detail: string;
};

export type ReadinessReport = {
  readonly ready: boolean;
  readonly checkedAt: string;
  readonly checks: readonly ReadinessCheck[];
};

/**
 * Pre-flight for a Kraken account before HELIOS may trade it. Moves no money.
 * `ready` is true only when no check FAILs.
 */
export async function runKrakenReadinessCheck(input: {
  readonly gateway: KrakenVenueGateway;
  readonly limits: ExperimentRiskLimits;
  readonly clock: Clock;
  readonly maxClockSkewMs?: number;
}): Promise<ReadinessReport> {
  const { gateway, limits, clock } = input;
  const checks: ReadinessCheck[] = [];
  const add = (id: string, status: ReadinessStatus, detail: string): void => {
    checks.push(Object.freeze({ id, status, detail }));
  };
  const instruments = limits.allowedInstruments.map((id) => krakenInstrument(id));
  if (instruments.some((i) => i === null)) {
    add('instruments_known', 'FAIL', 'an allowed instrument has no Kraken mapping');
  }
  const known = instruments.filter((i): i is NonNullable<typeof i> => i !== null);

  // 1. Venue reachable and clocks agree (nonces depend on time).
  const time = await gateway.serverTime();
  if ('error' in time) {
    add('venue_reachable', 'FAIL', `server time unavailable: ${time.error}`);
  } else {
    const skew = Math.abs(Date.parse(clock.now()) - time.unixtime * 1000);
    const max = input.maxClockSkewMs ?? 5_000;
    add('venue_reachable', 'PASS', 'server time answered');
    add('clock_skew', skew <= max ? 'PASS' : 'FAIL', `skew ${skew} ms (limit ${max} ms)`);
  }

  // 2. Pair metadata matches what the adapter assumes.
  const pairs = await gateway.assetPairs(known.map((i) => i.pair));
  if ('error' in pairs) {
    add('pair_metadata', 'FAIL', `AssetPairs unavailable: ${pairs.error}`);
  } else {
    for (const instrument of known) {
      const info = pairs[instrument.resultKey];
      if (!info) {
        add(`pair_metadata_${instrument.instrumentId}`, 'FAIL', `${instrument.pair} missing from AssetPairs`);
        continue;
      }
      const problems: string[] = [];
      if (info.lot_decimals !== instrument.lotDecimals) problems.push(`lot_decimals ${info.lot_decimals} != ${instrument.lotDecimals}`);
      if (info.pair_decimals !== instrument.priceDecimals) problems.push(`pair_decimals ${info.pair_decimals} != ${instrument.priceDecimals}`);
      if (decimalToUnits(info.ordermin, instrument.lotDecimals, 'UP') !== instrument.orderMinUnits) {
        problems.push(`ordermin ${info.ordermin} != ${unitsToDecimal(instrument.orderMinUnits, instrument.lotDecimals)}`);
      }
      if (info.status !== undefined && info.status !== 'online') problems.push(`status ${info.status}`);
      add(
        `pair_metadata_${instrument.instrumentId}`,
        problems.length === 0 ? 'PASS' : 'FAIL',
        problems.length === 0 ? `${instrument.pair} matches adapter assumptions` : problems.join('; '),
      );
    }
  }

  // 3. Quotes available.
  const asks = new Map<string, bigint>();
  for (const instrument of known) {
    const quote = await gateway.quote(instrument.instrumentId);
    if ('error' in quote) {
      add(`quote_${instrument.instrumentId}`, 'FAIL', quote.error);
    } else {
      asks.set(instrument.instrumentId, quote.askMinorUnits);
      add(`quote_${instrument.instrumentId}`, 'PASS', `ask ${unitsToDecimal(quote.askMinorUnits, QUOTE_MINOR_DECIMALS)} USD`);
    }
  }

  // 4. Credentials work and the balance is inside the experiment cap.
  const balances = await gateway.balances();
  let equity: bigint | null = null;
  if ('error' in balances) {
    add('credentials', 'FAIL', `Balance refused: ${balances.error}`);
  } else {
    add('credentials', 'PASS', 'signed Balance request accepted');
    let total = 0n;
    let valued = true;
    for (const balance of balances) {
      if (balance.asset === 'ZUSD' || balance.asset === 'USD') {
        total += decimalToUnits(balance.amount, QUOTE_MINOR_DECIMALS, 'DOWN');
        continue;
      }
      const instrument = known.find((i) => i.baseAsset === balance.asset);
      const ask = instrument ? asks.get(instrument.instrumentId) : undefined;
      const units = decimalToUnits(balance.amount, 10, 'DOWN');
      if (units === 0n) continue;
      if (!instrument || ask === undefined) {
        valued = false;
        continue;
      }
      total += mulDivHalfUp(decimalToUnits(balance.amount, instrument.lotDecimals, 'DOWN'), ask, instrument.lotDecimals);
    }
    equity = total;
    if (!valued) add('capital_within_cap', 'WARN', 'account holds an asset HELIOS cannot value; check it by hand');
    add(
      'capital_within_cap',
      total <= limits.capitalCapMinorUnits ? 'PASS' : 'FAIL',
      `account value ${unitsToDecimal(total, 2)} USD, cap ${unitsToDecimal(limits.capitalCapMinorUnits, 2)} USD`,
    );
    if (total === 0n) add('funded', 'WARN', 'account has no funds yet');
  }

  // 5. The key can trade but cannot withdraw.
  const withdraw = await gateway.probeWithdrawPermission();
  add(
    'withdrawals_disabled',
    withdraw === 'DISABLED' ? 'PASS' : 'FAIL',
    withdraw === 'DISABLED'
      ? 'key is refused withdrawal access'
      : withdraw === 'ENABLED'
        ? 'KEY CAN WITHDRAW: create a new key without Withdraw Funds'
        : 'could not confirm withdrawals are disabled',
  );
  const btc = known[0];
  const refAsk = btc ? asks.get(btc.instrumentId) : undefined;
  if (btc && refAsk !== undefined) {
    const trade = await gateway.probeTradePermission(btc, refAsk);
    add(
      'trading_enabled',
      trade === 'ENABLED' ? 'PASS' : 'FAIL',
      trade === 'ENABLED' ? 'validate-only order accepted' : 'key cannot create orders',
    );
  } else {
    add('trading_enabled', 'FAIL', 'no quote to build a validate-only order');
  }

  // 6. The venue minimum fits inside the per-order limit.
  if (equity !== null && equity > 0n) {
    const sizing = equity < limits.capitalCapMinorUnits ? equity : limits.capitalCapMinorUnits;
    const maxOrder = (sizing * BigInt(limits.maxOrderBpsOfEquity)) / 10_000n;
    for (const instrument of known) {
      const ask = asks.get(instrument.instrumentId);
      if (ask === undefined) continue;
      const minCost = mulDivHalfUp(instrument.orderMinUnits, ask, instrument.lotDecimals);
      add(
        `min_order_fits_${instrument.instrumentId}`,
        minCost <= maxOrder ? 'PASS' : 'WARN',
        `smallest order ${unitsToDecimal(minCost, 2)} USD, per-order limit ${unitsToDecimal(maxOrder, 2)} USD`,
      );
    }
  }

  return Object.freeze({
    ready: !checks.some((c) => c.status === 'FAIL'),
    checkedAt: clock.now(),
    checks: Object.freeze(checks),
  });
}
