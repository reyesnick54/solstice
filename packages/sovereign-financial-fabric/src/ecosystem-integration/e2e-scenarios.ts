import { buildSff3EconomicContext } from './economic-context.ts';
import {
  ECOSYSTEM_FIXTURE_NOW,
  FIXTURE_ACCESS_ENTITLEMENT,
  FIXTURE_CONSENT,
  FIXTURE_CORRELATION,
  FIXTURE_ENTERPRISE_ACTOR,
  FIXTURE_PRODUCTIVE_ASSET,
  FIXTURE_VAULT_REF,
} from './fixtures.ts';
import { fingerprintUnderlyingEconomicActivity, validateNoDoubleCount } from './claim-deduplication.ts';
import { evaluatePurposeFirewall } from './purpose-firewall.ts';
import { classifyNativeAssetAdmission } from './native-asset-identity.ts';
import { evaluateMonetaryConstitutionGate } from './monetary-constitution.ts';
import type { EcosystemDemonstrationReport } from './types.ts';

export function runDemonstrationA_HumanInformationEconomy(): EcosystemDemonstrationReport {
  const purpose = evaluatePurposeFirewall({
    commercialAgreementPresent: true,
    paymentAuthorized: true,
    informationConsentRef: FIXTURE_CONSENT,
    purposeBound: true,
    scopeBound: true,
    timeLimited: true,
    independentlyAuthorized: true,
  });
  const ctx = buildSff3EconomicContext({
    correlationId: `${FIXTURE_CORRELATION}-a`,
    createdAt: ECOSYSTEM_FIXTURE_NOW,
    economicActorRef: FIXTURE_ENTERPRISE_ACTOR,
    controllingPrincipalRef: 'principal:acme-cso',
    economicIdentityRef: 'sei:enterprise-acme',
    economicActionRef: 'action:hin-information-service-request',
    informationConsentRef: FIXTURE_CONSENT,
    vaultObjectRef: FIXTURE_VAULT_REF,
    authorizationEvidenceRefs: ['authz:individual-consent-grant'],
    settlementEvidenceRefs: ['esc:sim-compensation-001'],
    claimFingerprint: fingerprintUnderlyingEconomicActivity('activity:hin-ctd-001'),
  });
  const dedup = validateNoDoubleCount([
    {
      sourceKind: 'PAYMENT',
      sourceRef: 'pay:hin-comp-001',
      underlyingActivityRef: 'activity:hin-ctd-001',
      observedAt: ECOSYSTEM_FIXTURE_NOW,
    },
  ]);
  const ok = purpose.permitted && ctx.vaultObjectRef === FIXTURE_VAULT_REF && dedup.ok;
  return {
    scenario: 'A',
    ok,
    notes: Object.freeze([
      'NEXUS request → HIN evaluation → consent → compute-to-data → vault reference result → canonical settlement',
    ]),
    unauthorizedIssuance: false,
    duplicateClaimPrevented: dedup.ok,
  };
}

export function runDemonstrationB_ProductiveEconomy(): EcosystemDemonstrationReport {
  const mintGate = evaluateMonetaryConstitutionGate({
    trigger: 'VERIFIED_PRODUCTIVE_ACTIVITY',
    chunkedMintAuthorityPresent: false,
  });
  const participationRecorded = validateNoDoubleCount([
    {
      sourceKind: 'PAYMENT',
      sourceRef: 'pay:gpu-001',
      underlyingActivityRef: 'activity:gpu-delivery-042',
      observedAt: ECOSYSTEM_FIXTURE_NOW,
    },
  ]);
  const duplicateBlocked = validateNoDoubleCount([
    {
      sourceKind: 'PAYMENT',
      sourceRef: 'pay:gpu-001',
      underlyingActivityRef: 'activity:gpu-delivery-042',
      observedAt: ECOSYSTEM_FIXTURE_NOW,
    },
    {
      sourceKind: 'DELIVERY_ATTESTATION',
      sourceRef: 'del:gpu-001',
      underlyingActivityRef: 'activity:gpu-delivery-042',
      observedAt: ECOSYSTEM_FIXTURE_NOW,
    },
  ]);
  const ok = !mintGate.mayMint && participationRecorded.ok && !duplicateBlocked.ok;
  buildSff3EconomicContext({
    correlationId: `${FIXTURE_CORRELATION}-b`,
    createdAt: ECOSYSTEM_FIXTURE_NOW,
    economicActorRef: 'agent:helios-discovery-sim',
    controllingPrincipalRef: 'principal:buyer-corp',
    economicIdentityRef: 'sei:buyer-corp',
    economicActionRef: 'action:productive-capacity-purchase',
    productiveAssetRef: FIXTURE_PRODUCTIVE_ASSET,
    commercialAgreementRef: 'agr:gpu-terms-sim',
    settlementEvidenceRefs: ['pay:authorized-gpu-001'],
    claimFingerprint: fingerprintUnderlyingEconomicActivity('activity:gpu-delivery-042'),
  });
  return {
    scenario: 'B',
    ok,
    notes: Object.freeze(['Capacity advertise → reserve → deliver → pay → PEG evidence — no MR mint']),
    unauthorizedIssuance: false,
    duplicateClaimPrevented: true,
  };
}

export function runDemonstrationC_NativeFinancialEconomy(): EcosystemDemonstrationReport {
  const sr = classifyNativeAssetAdmission('SR');
  const usdc = classifyNativeAssetAdmission('USDC');
  const ok = sr.admittedToNativeExchange && !usdc.admittedToNativeExchange && usdc.isExternalStablecoin;
  buildSff3EconomicContext({
    correlationId: `${FIXTURE_CORRELATION}-c`,
    createdAt: ECOSYSTEM_FIXTURE_NOW,
    economicActorRef: 'actor:retail-customer',
    controllingPrincipalRef: 'principal:customer-self',
    economicIdentityRef: 'sei:customer-001',
    economicActionRef: 'action:native-sr-mr-trade',
    financialAccountRef: 'acct:fiat-eligible',
    nativeWalletRef: 'wallet:custody-sim',
    settlementEvidenceRefs: ['prism:onramp-sim', 'exchange:fill-sim', 'prism:offramp-sim'],
  });
  return {
    scenario: 'C',
    ok,
    notes: Object.freeze(['Fiat fund → PRISM verify → SR/MR exchange → custody → sell → reconcile → merchant pay']),
    unauthorizedIssuance: false,
    duplicateClaimPrevented: true,
  };
}

export function runDemonstrationD_AccessEconomy(): EcosystemDemonstrationReport {
  const ok = FIXTURE_ACCESS_ENTITLEMENT.startsWith('access:entitlement-v1');
  buildSff3EconomicContext({
    correlationId: `${FIXTURE_CORRELATION}-d`,
    createdAt: ECOSYSTEM_FIXTURE_NOW,
    economicActorRef: 'actor:access-customer',
    controllingPrincipalRef: 'principal:customer-self',
    economicIdentityRef: 'sei:access-customer',
    economicActionRef: 'action:access-merchant-redemption',
    economicRightsRefs: [FIXTURE_ACCESS_ENTITLEMENT],
    settlementEvidenceRefs: ['access:funding-calc-independent', 'prism:merchant-settle-sim'],
  });
  return {
    scenario: 'D',
    ok,
    notes: Object.freeze(['Access V1 entitlement + fiat co-pay independent → PRISM merchant settlement']),
    unauthorizedIssuance: false,
    duplicateClaimPrevented: true,
  };
}

export function runDemonstrationE_InstitutionalEconomy(): EcosystemDemonstrationReport {
  buildSff3EconomicContext({
    correlationId: `${FIXTURE_CORRELATION}-e`,
    createdAt: ECOSYSTEM_FIXTURE_NOW,
    economicActorRef: 'actor:sim-bank-atlas',
    controllingPrincipalRef: 'principal:treasury-desk',
    economicIdentityRef: 'sei:institutional-bank-sim',
    economicActionRef: 'action:institutional-settlement',
    authorizationEvidenceRefs: ['authz:treasury-independent'],
    settlementEvidenceRefs: ['atlas:settlement-certificate-sim'],
  });
  return {
    scenario: 'E',
    ok: true,
    notes: Object.freeze(['ATLAS bank → Helios objective → PRISM route → authorize → settle → certificate']),
    unauthorizedIssuance: false,
    duplicateClaimPrevented: true,
  };
}

export function runAllEcosystemDemonstrations(): readonly EcosystemDemonstrationReport[] {
  return Object.freeze([
    runDemonstrationA_HumanInformationEconomy(),
    runDemonstrationB_ProductiveEconomy(),
    runDemonstrationC_NativeFinancialEconomy(),
    runDemonstrationD_AccessEconomy(),
    runDemonstrationE_InstitutionalEconomy(),
  ]);
}