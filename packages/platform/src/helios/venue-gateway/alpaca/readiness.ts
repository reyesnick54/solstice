import type { Clock } from '@solstice/config';
import { decimalToUnits, unitsToDecimal } from '../decimal.ts';
import type { ExperimentRiskLimits } from '../experiment/policy.ts';
import type { AlpacaVenueGateway } from './gateway.ts';
import { alpacaInstrument, QUOTE_MINOR_DECIMALS } from './instruments.ts';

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
 * Pre-flight for an Alpaca account before HELIOS may trade it. Moves no money.
 */
export async function runAlpacaReadinessCheck(input: {
  readonly gateway: AlpacaVenueGateway;
  readonly limits: ExperimentRiskLimits;
  readonly clock: Clock;
}): Promise<ReadinessReport> {
  const { gateway, limits, clock } = input;
  const checks: ReadinessCheck[] = [];
  const add = (id: string, status: ReadinessStatus, detail: string): void => {
    checks.push(Object.freeze({ id, status, detail }));
  };
  const instruments = limits.allowedInstruments.map((id) => alpacaInstrument(id));
  if (instruments.some((i) => i === null)) {
    add('instruments_known', 'FAIL', 'an allowed instrument has no Alpaca mapping');
  }
  const known = instruments.filter((i): i is NonNullable<typeof i> => i !== null);

  const account = await gateway.account();
  if ('error' in account) {
    add('venue_reachable', 'FAIL', `account unavailable: ${account.error}`);
  } else {
    add('venue_reachable', 'PASS', 'account answered');
    add(
      'account_status',
      account.status === 'ACTIVE' ? 'PASS' : 'FAIL',
      `status ${account.status}`,
    );
    const buyingPower = decimalToUnits(account.buying_power, QUOTE_MINOR_DECIMALS, 'DOWN');
    add(
      'buying_power_present',
      buyingPower > 0n ? 'PASS' : 'WARN',
      `buying power ${unitsToDecimal(buyingPower, QUOTE_MINOR_DECIMALS)} USD`,
    );
    add(
      'trading_not_blocked',
      !account.trading_blocked && !account.account_blocked ? 'PASS' : 'FAIL',
      account.trading_blocked
        ? 'trading_blocked is true'
        : account.account_blocked
          ? 'account_blocked is true'
          : 'trading allowed',
    );
  }

  for (const instrument of known) {
    const quote = await gateway.quote(instrument.instrumentId);
    if ('error' in quote) {
      add(`quote_${instrument.instrumentId}`, 'FAIL', quote.error);
    } else {
      add(`quote_${instrument.instrumentId}`, 'PASS', `ask ${unitsToDecimal(quote.askMinorUnits, QUOTE_MINOR_DECIMALS)} USD`);
    }
  }

  const trade = await gateway.probeTradePermission();
  add(
    'trading_enabled',
    trade === 'ENABLED' ? 'PASS' : 'FAIL',
    trade === 'ENABLED' ? 'account can trade' : trade === 'DISABLED' ? 'key cannot trade' : 'could not confirm trading',
  );

  const balances = await gateway.balances();
  if ('error' in balances) {
    add('credentials', 'FAIL', `balances refused: ${balances.error}`);
  } else {
    add('credentials', 'PASS', 'signed account request accepted');
    const usd = balances.find((b) => b.asset === 'USD');
    const equity = usd ? decimalToUnits(usd.amount, QUOTE_MINOR_DECIMALS, 'DOWN') : 0n;
    add(
      'capital_within_cap',
      equity <= limits.capitalCapMinorUnits ? 'PASS' : 'FAIL',
      `cash ${unitsToDecimal(equity, 2)} USD, cap ${unitsToDecimal(limits.capitalCapMinorUnits, 2)} USD`,
    );
    if (equity === 0n) add('funded', 'WARN', 'account has no cash yet');
  }

  return Object.freeze({
    ready: !checks.some((c) => c.status === 'FAIL'),
    checkedAt: clock.now(),
    checks: Object.freeze(checks),
  });
}