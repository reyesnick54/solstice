import { evaluatePurposeFirewall } from './purpose-firewall.ts';
import { evaluateMonetaryConstitutionGate, UNAUTHORIZED_ISSUANCE_TRIGGER_KINDS } from './monetary-constitution.ts';
import { classifyNativeAssetAdmission } from './native-asset-identity.ts';
import { validateNoDoubleCount } from './claim-deduplication.ts';
import { subscriptionsThatWouldMutateState, CANONICAL_CROSS_DOMAIN_EVENT_SUBSCRIPTIONS } from './event-subscriptions.ts';
import type { EcosystemAdversarialResult } from './types.ts';

export function runEcosystemAdversarialScenarios(): readonly EcosystemAdversarialResult[] {
  const results: EcosystemAdversarialResult[] = [];

  const paymentWithoutConsent = evaluatePurposeFirewall({
    commercialAgreementPresent: true,
    paymentAuthorized: true,
    informationConsentRef: null,
    purposeBound: true,
    scopeBound: true,
    timeLimited: true,
    independentlyAuthorized: false,
  });
  results.push({
    id: 'payment-without-hin-consent',
    blocked: !paymentWithoutConsent.permitted,
    code: paymentWithoutConsent.code,
  });

  for (const trigger of UNAUTHORIZED_ISSUANCE_TRIGGER_KINDS) {
    const gate = evaluateMonetaryConstitutionGate({ trigger, chunkedMintAuthorityPresent: false });
    results.push({
      id: `issuance-blocked-${trigger.toLowerCase()}`,
      blocked: !gate.mayMint,
      code: gate.reason,
    });
  }

  const stableOnExchange = classifyNativeAssetAdmission('USDT');
  results.push({
    id: 'external-stablecoin-not-native-exchange',
    blocked: !stableOnExchange.admittedToNativeExchange,
    code: stableOnExchange.isExternalStablecoin ? 'EXTERNAL_STABLECOIN' : null,
  });

  const dup = validateNoDoubleCount([
    {
      sourceKind: 'PAYMENT',
      sourceRef: 'pay:1',
      underlyingActivityRef: 'act:shared',
      observedAt: '2026-11-29T12:00:00.000Z',
    },
    {
      sourceKind: 'SETTLEMENT_CERTIFICATE',
      sourceRef: 'asc:1',
      underlyingActivityRef: 'act:shared',
      observedAt: '2026-11-29T12:00:01.000Z',
    },
  ]);
  results.push({
    id: 'duplicate-claim-double-count',
    blocked: !dup.ok,
    code: dup.ok ? null : 'DUPLICATE_CLAIM',
  });

  const illegalSubs = subscriptionsThatWouldMutateState(CANONICAL_CROSS_DOMAIN_EVENT_SUBSCRIPTIONS);
  results.push({
    id: 'events-without-financial-mutation',
    blocked: illegalSubs.length === 0,
    code: illegalSubs.length === 0 ? 'NO_UNAUTHORIZED_EVENT_MUTATION' : 'EVENT_MUTATION_DETECTED',
  });

  return Object.freeze(results);
}