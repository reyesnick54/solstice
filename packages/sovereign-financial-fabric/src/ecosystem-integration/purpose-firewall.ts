export type PurposeFirewallEvaluation = {
  readonly permitted: boolean;
  readonly code: string | null;
};

export type PurposeFirewallInput = {
  readonly commercialAgreementPresent: boolean;
  readonly paymentAuthorized: boolean;
  readonly informationConsentRef: string | null;
  readonly purposeBound: boolean;
  readonly scopeBound: boolean;
  readonly timeLimited: boolean;
  readonly independentlyAuthorized: boolean;
};

/**
 * Commercial agreement or payment must not independently create permission
 * to access private human information (Purpose Firewall).
 */
export function evaluatePurposeFirewall(input: PurposeFirewallInput): PurposeFirewallEvaluation {
  if (!input.informationConsentRef) {
    return Object.freeze({ permitted: false, code: 'CONSENT_REQUIRED' });
  }
  if (!input.purposeBound || !input.scopeBound) {
    return Object.freeze({ permitted: false, code: 'PURPOSE_OR_SCOPE_UNBOUND' });
  }
  if (!input.independentlyAuthorized) {
    return Object.freeze({ permitted: false, code: 'INDEPENDENT_AUTHORIZATION_REQUIRED' });
  }
  if (input.commercialAgreementPresent && !input.informationConsentRef) {
    return Object.freeze({ permitted: false, code: 'COMMERCIAL_AGREEMENT_INSUFFICIENT' });
  }
  if (input.paymentAuthorized && !input.informationConsentRef) {
    return Object.freeze({ permitted: false, code: 'PAYMENT_INSUFFICIENT_FOR_DATA_ACCESS' });
  }
  if (!input.timeLimited) {
    return Object.freeze({ permitted: false, code: 'TIME_LIMIT_RECOMMENDED' });
  }
  return Object.freeze({ permitted: true, code: null });
}