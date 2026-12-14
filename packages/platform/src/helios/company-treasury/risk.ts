import type { HeliosCompanyTreasuryMandateLimits } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';

import type {
  CompanyTreasuryDeskState,
  CompanyTreasuryOrderDecision,
  CompanyTreasuryOrderProposal,
} from './types.ts';

function tradingHoursPermit(limits: HeliosCompanyTreasuryMandateLimits, now: UtcInstant): boolean {
  if (limits.tradingHours.length === 0) return true;
  const date = new Date(now);
  const weekday = date.getUTCDay();
  const minute = date.getUTCHours() * 60 + date.getUTCMinutes();
  return limits.tradingHours.some(
    (window) =>
      window.weekdays.includes(weekday) &&
      minute >= window.startMinuteOfDayUtc &&
      minute < window.endMinuteOfDayUtc,
  );
}

function lossMinor(reference: bigint, current: bigint): bigint {
  if (reference <= current) return 0n;
  return reference - current;
}

function drawdownBps(peak: bigint, current: bigint): number {
  if (peak <= 0n || current >= peak) return 0;
  const loss = peak - current;
  return Number((loss * 10_000n) / peak);
}

export type AutoKillEvaluation = {
  readonly trip: boolean;
  readonly reason: 'DAILY_LOSS' | 'DRAWDOWN' | null;
};

export function evaluateAutoKillSwitch(
  state: Pick<
    CompanyTreasuryDeskState,
    'equityMinor' | 'peakEquityMinor' | 'dayStartEquityMinor' | 'killSwitchEngaged'
  >,
  limits: HeliosCompanyTreasuryMandateLimits,
): AutoKillEvaluation {
  if (state.killSwitchEngaged) return Object.freeze({ trip: false, reason: null });
  const daily = lossMinor(state.dayStartEquityMinor, state.equityMinor);
  if (daily >= limits.maxDailyLossMinor) {
    return Object.freeze({ trip: true, reason: 'DAILY_LOSS' });
  }
  if (drawdownBps(state.peakEquityMinor, state.equityMinor) >= limits.maxDrawdownFromPeakBps) {
    return Object.freeze({ trip: true, reason: 'DRAWDOWN' });
  }
  return Object.freeze({ trip: false, reason: null });
}

export function evaluateCompanyTreasuryOrder(input: {
  readonly proposal: CompanyTreasuryOrderProposal;
  readonly state: CompanyTreasuryDeskState;
  readonly limits: HeliosCompanyTreasuryMandateLimits;
  readonly now: UtcInstant;
}): CompanyTreasuryOrderDecision {
  const reasons: string[] = [];
  const { proposal, state, limits, now } = input;

  if (state.killSwitchEngaged) reasons.push('KILL_SWITCH_ENGAGED');
  if (!limits.allowedOrderTypes.includes(proposal.orderType)) {
    reasons.push('ORDER_TYPE_NOT_ALLOWED');
  }
  if (!limits.allowedUniverseGroups.includes(proposal.universeGroup)) {
    reasons.push('UNIVERSE_GROUP_NOT_ALLOWED');
  }
  if (!tradingHoursPermit(limits, now)) {
    reasons.push('OUTSIDE_TRADING_HOURS');
  }
  if (state.openOrderCount >= limits.maxOpenOrders) {
    reasons.push('MAX_OPEN_ORDERS');
  }

  const nextTotal = state.deployedTotalMinor + (proposal.side === 'BUY' ? proposal.notionalMinor : 0n);
  if (nextTotal > limits.totalCapitalCapMinor) {
    reasons.push('TOTAL_CAPITAL_CAP');
  }

  const instDeployed = (state.deployedByInstrument[proposal.instrumentId] ?? 0n) + proposal.notionalMinor;
  if (proposal.side === 'BUY' && instDeployed > limits.perInstrumentCapMinor) {
    reasons.push('PER_INSTRUMENT_CAP');
  }

  const classDeployed =
    (state.deployedByAssetClass[proposal.assetClass] ?? 0n) + (proposal.side === 'BUY' ? proposal.notionalMinor : 0n);
  if (classDeployed > limits.perAssetClassCapMinor) {
    reasons.push('PER_ASSET_CLASS_CAP');
  }

  const stratDeployed =
    (state.deployedByStrategy[proposal.strategyId] ?? 0n) + (proposal.side === 'BUY' ? proposal.notionalMinor : 0n);
  if (stratDeployed > limits.perStrategyCapMinor) {
    reasons.push('PER_STRATEGY_CAP');
  }

  if (proposal.side === 'BUY' && proposal.isCrypto && nextTotal > 0n) {
    const existingCryptoMinor = (BigInt(state.cryptoExposureBps) * state.deployedTotalMinor) / 10_000n;
    const cryptoAfterBps = Number(((existingCryptoMinor + proposal.notionalMinor) * 10_000n) / nextTotal);
    if (cryptoAfterBps > limits.maxCryptoShareBps) {
      reasons.push('MAX_CRYPTO_SHARE');
    }
  }

  const daily = lossMinor(state.dayStartEquityMinor, state.equityMinor);
  if (daily >= limits.maxDailyLossMinor) {
    reasons.push('MAX_DAILY_LOSS');
  }
  if (drawdownBps(state.peakEquityMinor, state.equityMinor) >= limits.maxDrawdownFromPeakBps) {
    reasons.push('MAX_DRAWDOWN');
  }

  return Object.freeze({
    permitted: reasons.length === 0,
    reasons: Object.freeze(reasons),
  });
}