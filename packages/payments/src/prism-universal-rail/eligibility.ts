import type { Money } from '../../../money/src/money.ts';
import { evaluateFundingAssetFirewall, type AssetFirewallDecision } from './asset-firewall.ts';
import type { FinancialRailRecord } from './types.ts';

export type RouteEligibilityInput = {
  readonly institutionId: string;
  readonly jurisdiction: string;
  readonly currency: string;
  readonly customerEligible: boolean;
  readonly purpose: string;
  readonly providerAvailable: boolean;
  readonly regulatoryCapabilityOk: boolean;
  readonly liquidityOk: boolean;
  readonly riskOk: boolean;
  readonly amount: Money;
  readonly fundingMethod: string;
  readonly declaredAssetSymbol?: string;
};

export type RouteEligibilityDecision =
  | { readonly eligible: true; readonly firewall: AssetFirewallDecision }
  | {
      readonly eligible: false;
      readonly reasons: readonly string[];
      readonly firewall?: AssetFirewallDecision;
    };

export function evaluateRouteEligibility(
  rail: FinancialRailRecord,
  input: RouteEligibilityInput,
): RouteEligibilityDecision {
  const reasons: string[] = [];
  if (!rail.enabled || rail.productionActivation === 'INACTIVE') {
    reasons.push('rail_disabled');
  }
  if (!rail.supportedJurisdictions.includes(input.jurisdiction)) {
    reasons.push('jurisdiction_unsupported');
  }
  if (!rail.supportedCurrencies.includes(input.currency as never)) {
    reasons.push('currency_unsupported');
  }
  if (!input.customerEligible) {
    reasons.push('customer_ineligible');
  }
  if (!input.providerAvailable) {
    reasons.push('provider_unavailable');
  }
  if (!input.regulatoryCapabilityOk) {
    reasons.push('regulatory_capability');
  }
  if (!input.liquidityOk) {
    reasons.push('liquidity');
  }
  if (!input.riskOk) {
    reasons.push('risk');
  }
  const minor = input.amount.minorUnits;
  if (minor < rail.amountBounds.minMinorUnits || minor > rail.amountBounds.maxMinorUnits) {
    reasons.push('amount_out_of_bounds');
  }
  if (!rail.fundingMethods.includes(input.fundingMethod as never)) {
    reasons.push('funding_method_unsupported');
  }

  const firewall = evaluateFundingAssetFirewall({
    fundingMethod: input.fundingMethod,
    providerIdentity: rail.providerId,
    ...(input.declaredAssetSymbol !== undefined
      ? { declaredAssetSymbol: input.declaredAssetSymbol }
      : {}),
  });
  if (!firewall.allowed) {
    reasons.push(firewall.code);
  }

  if (reasons.length > 0) {
    return Object.freeze({ eligible: false, reasons: Object.freeze(reasons), firewall });
  }
  return Object.freeze({ eligible: true, firewall });
}

export function recommendFailoverRail(
  rails: readonly FinancialRailRecord[],
  input: Omit<RouteEligibilityInput, 'providerAvailable'> & {
    readonly excludeRailId: string;
    readonly sameClassificationAs?: string;
  },
): FinancialRailRecord | null {
  const excluded = rails.find((row) => row.railId === input.excludeRailId);
  const targetClass = input.sameClassificationAs ?? excluded?.classification;
  const ordered = targetClass
    ? [...rails].sort((a, b) => {
        const aMatch = a.classification === targetClass ? 0 : 1;
        const bMatch = b.classification === targetClass ? 0 : 1;
        return aMatch - bMatch;
      })
    : rails;
  for (const rail of ordered) {
    if (rail.railId === input.excludeRailId) {
      continue;
    }
    const decision = evaluateRouteEligibility(rail, { ...input, providerAvailable: true });
    if (decision.eligible) {
      return rail;
    }
  }
  return null;
}