import type { UtcInstant } from '@solstice/domain';

import { NYSE_EQUITY_CALENDAR } from '../multi-asset/market-calendar/fixtures.ts';
import { marketStatePermitsExecution, resolveMarketSession } from '../multi-asset/market-calendar/calendar.ts';
import { RUNNER_CYCLE_INTERVAL_MS, type HeliosRunnerScheduleKind } from './taxonomy.ts';

export function isUsEquitySessionOpen(now: UtcInstant): boolean {
  const session = resolveMarketSession({ calendar: NYSE_EQUITY_CALENDAR, at: now });
  return marketStatePermitsExecution(session.state);
}

export function isEquityCloseRebalanceWindow(now: UtcInstant): boolean {
  const session = resolveMarketSession({ calendar: NYSE_EQUITY_CALENDAR, at: now });
  if (session.state !== 'POST_MARKET' && session.state !== 'CLOSED') return false;
  const minutes = new Date(now).getUTCHours() * 60 + new Date(now).getUTCMinutes();
  // Approximate US equity close rebalance window: 20:00–21:00 UTC on weekdays.
  return minutes >= 20 * 60 && minutes < 21 * 60;
}

export function scheduleDue(input: {
  readonly kind: HeliosRunnerScheduleKind;
  readonly now: UtcInstant;
  readonly lastRunAt: UtcInstant | null;
}): boolean {
  const interval = RUNNER_CYCLE_INTERVAL_MS[input.kind];
  if (input.lastRunAt !== null && Date.parse(input.now) - Date.parse(input.lastRunAt) < interval) {
    return false;
  }
  switch (input.kind) {
    case 'CRYPTO_15M':
      return true;
    case 'PUBLIC_DATA':
      return true;
    case 'EQUITY_15M':
      return isUsEquitySessionOpen(input.now);
    case 'EQUITY_CLOSE_REBALANCE':
      return isEquityCloseRebalanceWindow(input.now);
    default:
      return false;
  }
}