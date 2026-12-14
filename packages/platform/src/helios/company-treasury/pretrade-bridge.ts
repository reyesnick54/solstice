import type { UtcInstant } from '@solstice/domain';

import type { HeliosOrder } from '../order-lifecycle/types.ts';
import type { PreTradeOrderLifecycleFacts } from '../execution-connectivity/pretrade-firewall/order-lifecycle-bridge.ts';
import type { PreTradeStructuredProductPosture } from '../execution-connectivity/pretrade-firewall/types.ts';
import type { HeliosCompanyTreasuryDeskService } from './service.ts';
import type { CompanyTreasuryOrderProposal } from './types.ts';

const DEFAULT_STRUCTURED_POSTURE: PreTradeStructuredProductPosture = Object.freeze({
  shortSaleGoverned: false,
  shortSaleExternallyEnabled: false,
  marginLeverageGoverned: false,
  marginLeverageExternallyEnabled: false,
  derivativesGoverned: false,
  derivativesExternallyEnabled: false,
  nakedOptionsGoverned: false,
  nakedOptionsExternallyEnabled: false,
  uncoveredBorrowingGoverned: false,
  uncoveredBorrowingExternallyEnabled: false,
});

/**
 * Maps company-treasury mandate evaluation into HELIOS pre-trade firewall facts.
 * Risk is deterministic and outranks strategy inputs.
 */
export function preTradeFactsFromCompanyTreasuryDesk(input: {
  readonly desk: HeliosCompanyTreasuryDeskService;
  readonly order: HeliosOrder;
  readonly proposal: CompanyTreasuryOrderProposal;
  readonly now: UtcInstant;
  readonly requestId: string;
}): PreTradeOrderLifecycleFacts {
  const limits = input.desk.getMandate().limits;
  const state = input.desk.getState();
  const decision = input.desk.evaluateOrder(input.proposal, input.now);
  const notional = BigInt(input.order.notionalMinorUnits);

  return Object.freeze({
    requestId: input.requestId,
    evaluatedAt: input.now,
    jurisdiction: 'US',
    marketAccessAllowed: decision.permitted,
    marketAccessReasonCodes: Object.freeze([...decision.reasons]),
    instrumentEligible: input.proposal.universeGroup.length > 0,
    marketDataAuthoritative: true,
    marketDataFresh: true,
    referencePriceMinor: null,
    sunreyLimits: Object.freeze({
      maxOrderNotionalMinor: limits.perInstrumentCapMinor,
      maxOrderQuantity: 9_007_199_254_740_991n,
      maxParticipationRateBps: 10_000n,
      availableBuyingPowerMinor: limits.totalCapitalCapMinor - state.deployedTotalMinor,
    }),
    brokerLimits: null,
    sunreyRisk: Object.freeze({
      consulted: true,
      outcome: decision.permitted ? 'ALLOW_SIMULATION' : 'BLOCK',
      reasonCodes: Object.freeze([...decision.reasons]),
      triggeredLimitIds: Object.freeze([...decision.reasons]),
    }),
    brokerPreTradeRejection: null,
    capitalReserved: false,
    capitalReservationId: null,
    duplicateOrderDetected: false,
    dailyLossBreached: decision.reasons.includes('MAX_DAILY_LOSS') || state.killSwitchAutoTripped,
    dailyLossReviewBand: false,
    strategyContributionBreached: decision.reasons.includes('PER_STRATEGY_CAP'),
    participationRateBps: 0n,
    liquidityConstraintViolated: false,
    priceCollarBps: 500n,
    fatFingerThresholdBps: 500n,
    structuredProductPosture: DEFAULT_STRUCTURED_POSTURE,
    orderExtensions: Object.freeze({
      instrumentAssetClass: input.proposal.assetClass,
    }),
  });
}