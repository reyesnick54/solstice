import {
  DEFAULT_HELIOS_PAPER_TO_LIVE_MIN_TRADING_DAYS,
  isLiveCapabilityActive,
  type LiveCapabilityEnv,
  type ResolveLiveCapabilitiesOptions,
} from '@solstice/config';

import { hasLiveMandateApproval } from './mandate.ts';
import { HELIOS_VENUE_ALPACA_LIVE, HELIOS_VENUE_ALPACA_PAPER } from './taxonomy.ts';
import type { CompanyTreasuryMandateVersion, PaperTradingRecord } from './types.ts';

export type VenueSwitchDecision = {
  readonly permitted: boolean;
  readonly reasons: readonly string[];
};

export function evaluatePaperToLiveVenueSwitch(input: {
  readonly fromVenueId: string;
  readonly toVenueId: string;
  readonly mandate: CompanyTreasuryMandateVersion;
  readonly paperRecord: PaperTradingRecord | null;
  readonly minPaperTradingDays?: number;
  readonly liveEnv?: LiveCapabilityEnv;
  readonly liveCapabilityOptions?: ResolveLiveCapabilitiesOptions;
}): VenueSwitchDecision {
  const reasons: string[] = [];
  const minDays = input.minPaperTradingDays ?? DEFAULT_HELIOS_PAPER_TO_LIVE_MIN_TRADING_DAYS;
  const env = input.liveEnv ?? process.env;

  if (input.fromVenueId !== HELIOS_VENUE_ALPACA_PAPER) {
    reasons.push(`expected paper venue ${HELIOS_VENUE_ALPACA_PAPER}`);
  }
  if (input.toVenueId !== HELIOS_VENUE_ALPACA_LIVE) {
    reasons.push(`expected live venue ${HELIOS_VENUE_ALPACA_LIVE}`);
  }
  if (!isLiveCapabilityActive(HELIOS_VENUE_ALPACA_LIVE, env, input.liveCapabilityOptions)) {
    reasons.push('live capability helios.venue.alpaca_live is not active in this deployment');
  }
  if (!hasLiveMandateApproval(input.mandate)) {
    reasons.push('mandate version is not LIVE_APPROVED by two distinct approvers');
  }
  if (!input.paperRecord) {
    reasons.push('paper trading record evidence is missing');
  } else {
    if (input.paperRecord.venueId !== HELIOS_VENUE_ALPACA_PAPER) {
      reasons.push('paper record venue does not match Alpaca paper');
    }
    if (input.paperRecord.tradingDays < minDays) {
      reasons.push(`paper record has ${input.paperRecord.tradingDays} trading days; need at least ${minDays}`);
    }
    if (!input.paperRecord.evidenceRef.trim()) {
      reasons.push('paper record evidence reference is empty');
    }
  }

  return Object.freeze({
    permitted: reasons.length === 0,
    reasons: Object.freeze(reasons),
  });
}