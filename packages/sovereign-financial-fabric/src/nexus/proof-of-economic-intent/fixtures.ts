import type { CanonicalEconomicTerms, PeiPermittedAudience, PeiSigningCredential } from './types.ts';

export const PEI_FIXTURE_NOW = '2026-03-15T10:00:00.000Z' as const;
export const PEI_FIXTURE_EXPIRES = '2026-03-15T10:30:00.000Z' as const;
export const PEI_FIXTURE_NOT_BEFORE = '2026-03-15T09:55:00.000Z' as const;
export const PEI_FIXTURE_NONCE = 'pei-fixture-nonce-7f3a' as const;
export const PEI_FIXTURE_DOMAIN = 'domain:enterprise:acme-corp' as const;
export const PEI_FIXTURE_TENANT = 'tenant:acme-simulation' as const;
export const PEI_FIXTURE_AUDIENCE_ID = 'institution:sim-bank-001' as const;

export const PEI_FIXTURE_AUDIENCE: PeiPermittedAudience = Object.freeze({
  audienceKind: 'INSTITUTION',
  audienceId: PEI_FIXTURE_AUDIENCE_ID,
  tenantId: PEI_FIXTURE_TENANT,
  domainId: PEI_FIXTURE_DOMAIN,
});

export const PEI_FIXTURE_PRINCIPAL = 'principal:acme-treasurer' as const;
export const PEI_FIXTURE_SIGNER = 'signer:acme-treasurer-device-01' as const;
export const PEI_FIXTURE_IDENTITY = 'identity:acme-enterprise-verified' as const;
export const PEI_FIXTURE_COUNTERPARTY = 'merchant:vendor-globex' as const;

export const PEI_FIXTURE_TERMS: CanonicalEconomicTerms = Object.freeze({
  actionType: 'CUSTOMER_TRANSFER',
  sourceAccountRef: 'acct:acme:operating:usd',
  destinationAccountRef: 'acct:globex:receivables:usd',
  currency: 'USD',
  amountMinor: '12500000',
  maximumFeesMinor: '25000',
  minimumProceedsMinor: '12475000',
  maximumSlippageBps: '0',
  transactionPurpose: 'INVOICE_PAYMENT',
  deliveryConditions: 'PAY_ON_INVOICE_APPROVAL',
  quoteRef: 'quote:sim:inv-2026-0315',
  settlementRouteConstraints: 'rail:sim:internal-book',
  executionDeadline: PEI_FIXTURE_EXPIRES,
});

export function peiFixtureCredential(secret = 'pei-fixture-signing-secret-v1'): PeiSigningCredential {
  return Object.freeze({
    credentialId: 'cred:pei-fixture-01',
    principalId: PEI_FIXTURE_PRINCIPAL,
    signerRef: PEI_FIXTURE_SIGNER,
    keyId: 'key:device-01',
    keyVersion: 'v3',
    secretUtf8: secret,
    audience: PEI_FIXTURE_AUDIENCE,
  });
}

export const PEI_FIXTURE_HIDING_SALT = 'pei-hiding-salt-fixture-9c2e' as const;
export const PEI_FIXTURE_INVOICE_PAYLOAD = '{"invoiceId":"inv-2026-0315","lineItems":[{"sku":"SVC-001","qty":"1"}]}';