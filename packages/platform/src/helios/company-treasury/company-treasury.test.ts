import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DEFAULT_HELIOS_COMPANY_TREASURY_MANDATE_LIMITS,
  DEFAULT_HELIOS_PAPER_TO_LIVE_MIN_TRADING_DAYS,
  capabilityActivationStoreWithActive,
  runWithLiveCapabilityResolutionOptions,
} from '@solstice/config';
import { liveGateFor } from '../../../../../tests/helpers/live-capability-gate.ts';
import { asUtcInstant } from '@solstice/domain';

import { evaluatePaperToLiveVenueSwitch } from './venue-switch.ts';
import { evaluateAutoKillSwitch, evaluateCompanyTreasuryOrder } from './risk.ts';
import {
  approveCompanyTreasuryMandateLive,
  createCompanyTreasuryMandateVersion,
  signCompanyTreasuryMandateLimits,
} from './mandate.ts';
import { HeliosCompanyTreasuryDeskService } from './service.ts';
import { HELIOS_VENUE_ALPACA_LIVE, HELIOS_VENUE_ALPACA_PAPER } from './taxonomy.ts';
import type {
  CompanyTreasuryDeskState,
  CompanyTreasuryMandateVersion,
  CompanyTreasuryOrderProposal,
} from './types.ts';

const NOW = asUtcInstant('2026-12-15T15:00:00.000Z');
const OFF_HOURS = asUtcInstant('2026-12-15T02:00:00.000Z');

function baseState(overrides: Partial<CompanyTreasuryDeskState> = {}): CompanyTreasuryDeskState {
  return Object.freeze({
    deskId: 'desk_1',
    venueId: HELIOS_VENUE_ALPACA_PAPER,
    mandateId: 'mandate_1',
    mandateVersion: 1,
    killSwitchEngaged: false,
    killSwitchAutoTripped: false,
    peakEquityMinor: 10_000n,
    dayStartEquityMinor: 10_000n,
    equityMinor: 10_000n,
    deployedTotalMinor: 0n,
    deployedByInstrument: Object.freeze({}),
    deployedByAssetClass: Object.freeze({}),
    deployedByStrategy: Object.freeze({}),
    cryptoExposureBps: 0,
    openOrderCount: 0,
    tradingDay: '2026-12-15',
    ...overrides,
  });
}

function proposal(overrides: Partial<CompanyTreasuryOrderProposal> = {}): CompanyTreasuryOrderProposal {
  return Object.freeze({
    instrumentId: 'ETF:SPY:us:etf:USD',
    universeGroup: 'us_etf_core',
    assetClass: 'ETF',
    strategyId: 'strat_core',
    side: 'BUY',
    orderType: 'MARKET',
    notionalMinor: 1_000n,
    isCrypto: false,
    ...overrides,
  });
}

function expectSigned(
  result:
    | { readonly ok: true; readonly version: CompanyTreasuryMandateVersion }
    | { readonly ok: false; readonly reason: string },
): CompanyTreasuryMandateVersion {
  assert.equal(result.ok, true);
  if (!result.ok) throw new Error('unreachable');
  return result.version;
}

function dualSignedMandate() {
  let version = createCompanyTreasuryMandateVersion({
    mandateId: 'mandate_1',
    version: 1,
    limits: DEFAULT_HELIOS_COMPANY_TREASURY_MANDATE_LIMITS,
  });
  version = expectSigned(signCompanyTreasuryMandateLimits(version, 'Alice', NOW));
  version = expectSigned(signCompanyTreasuryMandateLimits(version, 'Bob', NOW));
  return version;
}

describe('HELIOS company-treasury mandate', () => {
  it('defaults are conservative capital and daily loss caps', () => {
    assert.equal(DEFAULT_HELIOS_COMPANY_TREASURY_MANDATE_LIMITS.totalCapitalCapMinor, 10_000n);
    assert.equal(DEFAULT_HELIOS_COMPANY_TREASURY_MANDATE_LIMITS.maxDailyLossMinor, 500n);
    assert.equal(DEFAULT_HELIOS_PAPER_TO_LIVE_MIN_TRADING_DAYS, 30);
  });

  it('one person cannot sign the mandate or approve live twice', () => {
    let version = createCompanyTreasuryMandateVersion({
      mandateId: 'm',
      version: 1,
      limits: DEFAULT_HELIOS_COMPANY_TREASURY_MANDATE_LIMITS,
    });
    const first = signCompanyTreasuryMandateLimits(version, 'Alice', NOW);
    assert.equal(first.ok, true);
    version = expectSigned(first);
    const dup = signCompanyTreasuryMandateLimits(version, 'Alice', NOW);
    assert.equal(dup.ok, false);
    version = expectSigned(signCompanyTreasuryMandateLimits(version, 'Bob', NOW));
    const liveOnce = approveCompanyTreasuryMandateLive(version, 'Alice', NOW);
    assert.equal(liveOnce.ok, true);
    version = expectSigned(liveOnce);
    const liveDup = approveCompanyTreasuryMandateLive(version, 'Alice', NOW);
    assert.equal(liveDup.ok, false);
  });

  it('each configured limit blocks the corresponding order', () => {
    const limits = DEFAULT_HELIOS_COMPANY_TREASURY_MANDATE_LIMITS;
    const state = baseState();
    assert.ok(
      evaluateCompanyTreasuryOrder({ proposal: proposal(), state, limits, now: NOW }).permitted,
    );

    assert.ok(
      evaluateCompanyTreasuryOrder({
        proposal: proposal({ orderType: 'STOP' }),
        state,
        limits,
        now: NOW,
      }).reasons.includes('ORDER_TYPE_NOT_ALLOWED'),
    );
    assert.ok(
      evaluateCompanyTreasuryOrder({
        proposal: proposal({ universeGroup: 'crypto_beta' }),
        state,
        limits,
        now: NOW,
      }).reasons.includes('UNIVERSE_GROUP_NOT_ALLOWED'),
    );
    assert.ok(
      evaluateCompanyTreasuryOrder({
        proposal: proposal(),
        state,
        limits,
        now: OFF_HOURS,
      }).reasons.includes('OUTSIDE_TRADING_HOURS'),
    );
    assert.ok(
      evaluateCompanyTreasuryOrder({
        proposal: proposal(),
        state: baseState({ openOrderCount: limits.maxOpenOrders }),
        limits,
        now: NOW,
      }).reasons.includes('MAX_OPEN_ORDERS'),
    );
    assert.ok(
      evaluateCompanyTreasuryOrder({
        proposal: proposal({ notionalMinor: limits.totalCapitalCapMinor + 1n }),
        state,
        limits,
        now: NOW,
      }).reasons.includes('TOTAL_CAPITAL_CAP'),
    );
    assert.ok(
      evaluateCompanyTreasuryOrder({
        proposal: proposal({ notionalMinor: limits.perInstrumentCapMinor + 1n }),
        state,
        limits,
        now: NOW,
      }).reasons.includes('PER_INSTRUMENT_CAP'),
    );
    assert.ok(
      evaluateCompanyTreasuryOrder({
        proposal: proposal({ notionalMinor: limits.perAssetClassCapMinor + 1n }),
        state,
        limits,
        now: NOW,
      }).reasons.includes('PER_ASSET_CLASS_CAP'),
    );
    assert.ok(
      evaluateCompanyTreasuryOrder({
        proposal: proposal({ notionalMinor: limits.perStrategyCapMinor + 1n }),
        state,
        limits,
        now: NOW,
      }).reasons.includes('PER_STRATEGY_CAP'),
    );
    assert.ok(
      evaluateCompanyTreasuryOrder({
        proposal: proposal({ isCrypto: true, notionalMinor: 9_000n }),
        state,
        limits,
        now: NOW,
      }).reasons.includes('MAX_CRYPTO_SHARE'),
    );
  });

  it('auto-trips kill switch on daily loss and drawdown', () => {
    const limits = DEFAULT_HELIOS_COMPANY_TREASURY_MANDATE_LIMITS;
    const daily = evaluateAutoKillSwitch(
      baseState({ dayStartEquityMinor: 10_000n, equityMinor: 10_000n - limits.maxDailyLossMinor }),
      limits,
    );
    assert.equal(daily.trip, true);
    assert.equal(daily.reason, 'DAILY_LOSS');

    const drawdown = evaluateAutoKillSwitch(
      baseState({
        peakEquityMinor: 20_000n,
        dayStartEquityMinor: 19_000n,
        equityMinor: 19_000n,
      }),
      limits,
    );
    assert.equal(drawdown.trip, true);
    assert.equal(drawdown.reason, 'DRAWDOWN');
  });

  it('desk service trips kill switch and requires human re-arm', () => {
    const desk = new HeliosCompanyTreasuryDeskService({
      deskId: 'desk_1',
      mandateId: 'mandate_1',
      limits: DEFAULT_HELIOS_COMPANY_TREASURY_MANDATE_LIMITS,
      startingEquityMinor: 10_000n,
      tradingDay: '2026-12-15',
    });
    desk.signMandateLimits('Alice', NOW);
    desk.signMandateLimits('Bob', NOW);

    const trip = desk.refreshRiskAfterNav({
      equityMinor: 9_400n,
      tradingDay: '2026-12-15',
      deployedTotalMinor: 0n,
      deployedByInstrument: {},
      deployedByAssetClass: {},
      deployedByStrategy: {},
      cryptoExposureBps: 0,
      openOrderCount: 0,
    });
    assert.equal(trip.killTripped, true);
    assert.equal(desk.getState().killSwitchEngaged, true);
    assert.equal(
      desk.evaluateOrder(proposal(), NOW).reasons.includes('KILL_SWITCH_ENGAGED'),
      true,
    );
    assert.equal(desk.rearmKillSwitch('Carol').ok, true);
    assert.equal(desk.getState().killSwitchEngaged, false);
  });

  it('refuses paper-to-live switch for each missing gate independently', () => {
    const mandate = dualSignedMandate();
    const liveEnv = {
      SUNREY_LIVE_CAPABILITIES: HELIOS_VENUE_ALPACA_LIVE,
      SUNREY_LIVE_AUTHORIZED_BY: 'Nick',
    };
    const liveGate = liveGateFor([HELIOS_VENUE_ALPACA_LIVE]);
    const paperRecord = Object.freeze({
      deskId: 'desk_1',
      venueId: HELIOS_VENUE_ALPACA_PAPER,
      tradingDays: 30,
      firstTradingDay: '2026-10-01',
      lastTradingDay: '2026-11-15',
      evidenceRef: 'evidence:paper:desk_1',
    });

    assert.equal(
      evaluatePaperToLiveVenueSwitch({
        fromVenueId: 'wrong',
        toVenueId: 'helios.venue.alpaca_live',
        mandate,
        paperRecord,
        liveEnv,
      }).reasons.length > 0,
      true,
    );
    assert.ok(
      evaluatePaperToLiveVenueSwitch({
        fromVenueId: HELIOS_VENUE_ALPACA_PAPER,
        toVenueId: 'helios.venue.alpaca_live',
        mandate,
        paperRecord,
        liveEnv: {},
      }).reasons.some((r) => r.includes('not active')),
    );

    let unsignedLive = dualSignedMandate();
    assert.ok(
      evaluatePaperToLiveVenueSwitch({
        fromVenueId: HELIOS_VENUE_ALPACA_PAPER,
        toVenueId: 'helios.venue.alpaca_live',
        mandate: unsignedLive,
        paperRecord,
        liveEnv,
        liveGate,
      }).reasons.some((r) => r.includes('LIVE_APPROVED')),
    );

    assert.ok(
      evaluatePaperToLiveVenueSwitch({
        fromVenueId: HELIOS_VENUE_ALPACA_PAPER,
        toVenueId: 'helios.venue.alpaca_live',
        mandate: dualSignedMandate(),
        paperRecord: null,
        liveEnv,
        liveGate,
      }).reasons.some((r) => r.includes('paper trading record')),
    );

    assert.ok(
      evaluatePaperToLiveVenueSwitch({
        fromVenueId: HELIOS_VENUE_ALPACA_PAPER,
        toVenueId: 'helios.venue.alpaca_live',
        mandate: dualSignedMandate(),
        paperRecord: { ...paperRecord, tradingDays: 10 },
        liveEnv,
        liveGate,
      }).reasons.some((r) => r.includes('trading days')),
    );
  });

  it('permits live switch only with capability, dual live approval, and paper record', () => {
    runWithLiveCapabilityResolutionOptions(
      { activationStore: capabilityActivationStoreWithActive(['helios.venue.alpaca_live']) },
      () => {
    const desk = new HeliosCompanyTreasuryDeskService({
      deskId: 'desk_1',
      mandateId: 'mandate_1',
      limits: DEFAULT_HELIOS_COMPANY_TREASURY_MANDATE_LIMITS,
      startingEquityMinor: 10_000n,
      tradingDay: '2026-12-15',
    });
    desk.signMandateLimits('Alice', NOW);
    desk.signMandateLimits('Bob', NOW);
    desk.approveLive('Carol', NOW);
    desk.approveLive('Dan', NOW);
    desk.attachPaperRecord({
      deskId: 'desk_1',
      venueId: HELIOS_VENUE_ALPACA_PAPER,
      tradingDays: 31,
      firstTradingDay: '2026-10-01',
      lastTradingDay: '2026-11-15',
      evidenceRef: 'evidence:paper:desk_1',
    });
    const result = desk.requestLiveVenueSwitch(
      {
        SUNREY_LIVE_CAPABILITIES: HELIOS_VENUE_ALPACA_LIVE,
        SUNREY_LIVE_AUTHORIZED_BY: 'Nick',
      },
      liveGateFor([HELIOS_VENUE_ALPACA_LIVE]),
    );
    assert.equal(result.ok, true);
    assert.equal(desk.orderEnvironment(), 'LIVE');
      },
    );
  });
});