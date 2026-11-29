import {
  RISK_RESPONSE_ACTIONS,
  TREASURY_RISK_STATES,
  type RiskResponseAction,
  type TreasuryRiskState,
} from './taxonomy.ts';
import type { LimitBreach } from './types.ts';

export function deriveRiskResponses(
  state: TreasuryRiskState,
  breaches: readonly LimitBreach[],
): readonly RiskResponseAction[] {
  const responses = new Set<RiskResponseAction>();
  responses.add(RISK_RESPONSE_ACTIONS.ENHANCED_MONITORING);

  if (state === TREASURY_RISK_STATES.ELEVATED) {
    responses.add(RISK_RESPONSE_ACTIONS.NEW_EXPOSURE_RESTRICTION);
  }
  if (state === TREASURY_RISK_STATES.RESTRICTED) {
    responses.add(RISK_RESPONSE_ACTIONS.REDUCED_TRANSACTION_CEILING);
    responses.add(RISK_RESPONSE_ACTIONS.SUSPEND_MARKET_MAKING);
  }
  if (state === TREASURY_RISK_STATES.CRITICAL) {
    responses.add(RISK_RESPONSE_ACTIONS.SUSPEND_PAYMENT_ROUTE);
    responses.add(RISK_RESPONSE_ACTIONS.EMERGENCY_MARKET_CONTROLS);
    responses.add(RISK_RESPONSE_ACTIONS.HUMAN_ESCALATION);
  }
  if (state === TREASURY_RISK_STATES.RECOVERY_PENDING) {
    responses.add(RISK_RESPONSE_ACTIONS.HUMAN_ESCALATION);
  }

  if (breaches.some((b) => b.thresholdKind === 'SUSPENSION')) {
    responses.add(RISK_RESPONSE_ACTIONS.SUSPEND_PAYMENT_ROUTE);
  }

  return Object.freeze([...responses]);
}

export type ConfigurableRiskResponse = {
  readonly action: RiskResponseAction;
  readonly requiresLawfulAuthorization: true;
  readonly mayFreezeCustomerWithdrawalsToDefendNativePrice: false;
  readonly documented: true;
  readonly independentlyReviewable: true;
};

export function configurableRiskResponses(): readonly ConfigurableRiskResponse[] {
  return Object.freeze(
    (Object.values(RISK_RESPONSE_ACTIONS) as RiskResponseAction[]).map((action) =>
      Object.freeze({
        action,
        requiresLawfulAuthorization: true,
        mayFreezeCustomerWithdrawalsToDefendNativePrice: false,
        documented: true,
        independentlyReviewable: true,
      }),
    ),
  );
}