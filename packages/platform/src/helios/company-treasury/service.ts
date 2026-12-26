import type { HeliosCompanyTreasuryMandateLimits, ResolveLiveCapabilitiesOptions } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';

import {
  approveCompanyTreasuryMandateLive,
  createCompanyTreasuryMandateVersion,
  hasLiveMandateApproval,
  hasTwoMandateApprovers,
  signCompanyTreasuryMandateLimits,
} from './mandate.ts';
import { evaluateAutoKillSwitch, evaluateCompanyTreasuryOrder } from './risk.ts';
import { HELIOS_VENUE_ALPACA_LIVE, HELIOS_VENUE_ALPACA_PAPER } from './taxonomy.ts';
import type {
  CompanyTreasuryDeskState,
  CompanyTreasuryMandateVersion,
  CompanyTreasuryOrderDecision,
  CompanyTreasuryOrderProposal,
  PaperTradingRecord,
} from './types.ts';
import { evaluatePaperToLiveVenueSwitch } from './venue-switch.ts';

/**
 * HELIOS company-treasury trading desk: versioned mandate, deterministic risk,
 * two-person live approval, and paper-to-live venue switching.
 */
export class HeliosCompanyTreasuryDeskService {
  private mandate: CompanyTreasuryMandateVersion;
  private state: CompanyTreasuryDeskState;
  private paperRecord: PaperTradingRecord | null;

  constructor(input: {
    readonly deskId: string;
    readonly mandateId: string;
    readonly limits: HeliosCompanyTreasuryMandateLimits;
    readonly startingEquityMinor: bigint;
    readonly tradingDay: string;
    readonly paperRecord?: PaperTradingRecord | null;
  }) {
    this.mandate = createCompanyTreasuryMandateVersion({
      mandateId: input.mandateId,
      version: 1,
      limits: input.limits,
    });
    this.paperRecord = input.paperRecord ?? null;
    this.state = Object.freeze({
      deskId: input.deskId,
      venueId: HELIOS_VENUE_ALPACA_PAPER,
      mandateId: input.mandateId,
      mandateVersion: 1,
      killSwitchEngaged: false,
      killSwitchAutoTripped: false,
      peakEquityMinor: input.startingEquityMinor,
      dayStartEquityMinor: input.startingEquityMinor,
      equityMinor: input.startingEquityMinor,
      deployedTotalMinor: 0n,
      deployedByInstrument: Object.freeze({}),
      deployedByAssetClass: Object.freeze({}),
      deployedByStrategy: Object.freeze({}),
      cryptoExposureBps: 0,
      openOrderCount: 0,
      tradingDay: input.tradingDay,
    });
  }

  getMandate(): CompanyTreasuryMandateVersion {
    return this.mandate;
  }

  getState(): CompanyTreasuryDeskState {
    return this.state;
  }

  getPaperRecord(): PaperTradingRecord | null {
    return this.paperRecord;
  }

  signMandateLimits(approverName: string, signedAt: UtcInstant): { readonly ok: boolean; readonly reason?: string } {
    const result = signCompanyTreasuryMandateLimits(this.mandate, approverName, signedAt);
    if (!result.ok) return result;
    this.mandate = result.version;
    return { ok: true };
  }

  approveLive(approverName: string, signedAt: UtcInstant): { readonly ok: boolean; readonly reason?: string } {
    const result = approveCompanyTreasuryMandateLive(this.mandate, approverName, signedAt);
    if (!result.ok) return result;
    this.mandate = result.version;
    return { ok: true };
  }

  attachPaperRecord(record: PaperTradingRecord): void {
    this.paperRecord = record;
  }

  mandateReadyForTrading(): boolean {
    return hasTwoMandateApprovers(this.mandate);
  }

  liveMandateApproved(): boolean {
    return hasLiveMandateApproval(this.mandate);
  }

  evaluateOrder(proposal: CompanyTreasuryOrderProposal, now: UtcInstant): CompanyTreasuryOrderDecision {
    if (!this.mandateReadyForTrading()) {
      return Object.freeze({ permitted: false, reasons: Object.freeze(['MANDATE_NOT_DUAL_SIGNED']) });
    }
    return evaluateCompanyTreasuryOrder({
      proposal,
      state: this.state,
      limits: this.mandate.limits,
      now,
    });
  }

  refreshRiskAfterNav(input: {
    readonly equityMinor: bigint;
    readonly tradingDay: string;
    readonly deployedTotalMinor: bigint;
    readonly deployedByInstrument: Readonly<Record<string, bigint>>;
    readonly deployedByAssetClass: Readonly<Record<string, bigint>>;
    readonly deployedByStrategy: Readonly<Record<string, bigint>>;
    readonly cryptoExposureBps: number;
    readonly openOrderCount: number;
  }): { readonly killTripped: boolean; readonly reason: string | null } {
    const peak =
      input.equityMinor > this.state.peakEquityMinor ? input.equityMinor : this.state.peakEquityMinor;
    const dayStart =
      input.tradingDay !== this.state.tradingDay ? input.equityMinor : this.state.dayStartEquityMinor;
    const nextState: CompanyTreasuryDeskState = Object.freeze({
      ...this.state,
      equityMinor: input.equityMinor,
      peakEquityMinor: peak,
      dayStartEquityMinor: dayStart,
      tradingDay: input.tradingDay,
      deployedTotalMinor: input.deployedTotalMinor,
      deployedByInstrument: input.deployedByInstrument,
      deployedByAssetClass: input.deployedByAssetClass,
      deployedByStrategy: input.deployedByStrategy,
      cryptoExposureBps: input.cryptoExposureBps,
      openOrderCount: input.openOrderCount,
    });
    const auto = evaluateAutoKillSwitch(nextState, this.mandate.limits);
    if (auto.trip) {
      this.state = Object.freeze({
        ...nextState,
        killSwitchEngaged: true,
        killSwitchAutoTripped: true,
      });
      return { killTripped: true, reason: auto.reason };
    }
    this.state = nextState;
    return { killTripped: false, reason: null };
  }

  rearmKillSwitch(actor: string): { readonly ok: boolean; readonly reason?: string } {
    void actor;
    if (!this.state.killSwitchEngaged) {
      return { ok: false, reason: 'kill switch is not engaged' };
    }
    if (!this.state.killSwitchAutoTripped) {
      return { ok: false, reason: 'only auto-tripped kill switches may be re-armed here' };
    }
    this.state = Object.freeze({
      ...this.state,
      killSwitchEngaged: false,
      killSwitchAutoTripped: false,
    });
    return { ok: true };
  }

  requestLiveVenueSwitch(
    liveEnv?: Record<string, string | undefined>,
    liveCapabilityOptions?: ResolveLiveCapabilitiesOptions,
  ): {
    readonly ok: boolean;
    readonly reasons: readonly string[];
  } {
    const decision = evaluatePaperToLiveVenueSwitch({
      fromVenueId: this.state.venueId,
      toVenueId: HELIOS_VENUE_ALPACA_LIVE,
      mandate: this.mandate,
      paperRecord: this.paperRecord,
      ...(liveEnv !== undefined ? { liveEnv } : {}),
      ...(liveCapabilityOptions !== undefined ? { liveCapabilityOptions } : {}),
    });
    if (!decision.permitted) return { ok: false, reasons: decision.reasons };
    this.state = Object.freeze({ ...this.state, venueId: HELIOS_VENUE_ALPACA_LIVE });
    return { ok: true, reasons: Object.freeze([]) };
  }

  orderEnvironment(): 'PAPER' | 'LIVE' {
    return this.state.venueId === HELIOS_VENUE_ALPACA_LIVE ? 'LIVE' : 'PAPER';
  }
}