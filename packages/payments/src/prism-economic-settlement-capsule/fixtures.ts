import { Money } from '../../../money/src/money.ts';
import { commitCanonical } from '../../../sunrey-chain/src/hash.ts';
import { sffObjectSchema } from '../../../sff-shared-foundations/src/version.ts';

import { signEconomicSettlementCapsule } from './signing.ts';
import type { EconomicSettlementCapsule, EscCorrelationBundle, EscSigningCredential, SettlementDependencyGraph } from './types.ts';

export const ESC_FIXTURE_NOW = '2026-03-01T12:00:00.000Z' as const;
export const ESC_FIXTURE_EXPIRES = '2026-03-01T13:00:00.000Z' as const;
export const ESC_FIXTURE_QUOTE_EXPIRES = '2026-03-01T12:30:00.000Z' as const;
export const ESC_FIXTURE_TENANT = 'tenant-sim-alice' as const;
export const ESC_FIXTURE_NONCE = 'esc-fixture-nonce-001' as const;
export const ESC_FIXTURE_IDEMPOTENCY = 'esc-idem-0001' as const;
const SFF_PROTOCOL_VERSION = '3.0.0' as const;

export const escFixtureCredential = (): EscSigningCredential =>
  Object.freeze({
    credentialId: 'cred:esc:sim-alice',
    principalId: 'principal:sim-alice',
    secretUtf8: 'simulation-only-esc-signing-secret',
  });

function fixtureDependencies(satisfied = true): SettlementDependencyGraph {
  return Object.freeze({
    graphId: 'dep-graph-fixture-001',
    nodes: Object.freeze([
      Object.freeze({
        dependencyId: 'dep-quote',
        kind: 'QUOTE' as const,
        ref: 'quote:fixture:001',
        satisfied,
      }),
      Object.freeze({
        dependencyId: 'dep-compliance',
        kind: 'COMPLIANCE' as const,
        ref: commitCanonical({ domain: 'esc.fixture.compliance', v: 1 }),
        satisfied,
      }),
    ]),
  });
}

function fixtureCorrelation(): EscCorrelationBundle {
  return Object.freeze({
    schema: sffObjectSchema('correlation-bundle'),
    protocolVersion: SFF_PROTOCOL_VERSION,
    bundleId: 'corr-esc-fixture-001',
    economicMessageId: 'msg-esc-001',
    userOrAgentIntentId: 'intent-esc-001',
    financialAuthorizationId: null,
    reservationId: 'res-esc-001',
    executionId: null,
    externalSettlementId: null,
    accountingEntryIds: Object.freeze([]),
    evidenceIds: Object.freeze([]),
    finalReceiptId: null,
    privacyClass: 'INSTITUTIONAL_CONFIDENTIAL',
    createdAt: ESC_FIXTURE_NOW,
  });
}

export function buildEscFixtureDraft(overrides: Partial<Parameters<typeof signEconomicSettlementCapsule>[0]> = {}): Parameters<
  typeof signEconomicSettlementCapsule
>[0] {
  const money = Money.fromMinorUnits(100_00n, 'USD');
  const usd = Object.freeze({
    kind: 'MONEY_MINOR_UNITS' as const,
    currency: money.currency,
    minorUnits: money.minorUnits.toString(),
  });
  return {
    protocolVersion: SFF_PROTOCOL_VERSION,
    correlation: fixtureCorrelation(),
    replay: Object.freeze({
      nonce: ESC_FIXTURE_NONCE,
      issuedAt: ESC_FIXTURE_NOW,
      expiresAt: ESC_FIXTURE_EXPIRES,
    }),
    actionIntentRef: 'action-intent:fixture:001',
    economicIntentCommitment: commitCanonical({ domain: 'esc.fixture.intent', v: 1 }),
    authorizedPrincipalRef: escFixtureCredential().principalId,
    authorizedAgentRef: null,
    sourceAccountRef: 'acct:usd:source:001',
    destinationAccountRef: 'acct:usd:dest:001',
    sourceAsset: Object.freeze({ assetId: 'FIAT_USD', amount: usd }),
    destinationAsset: Object.freeze({ assetId: 'NATIVE_SUNREY', amount: usd }),
    sourceAmountMinor: '10000',
    minimumDestinationAmountMinor: '9900',
    maximumAuthorizedFeesMinor: '100',
    maximumAcceptableSlippageBps: '50',
    executableQuoteRef: 'quote:fixture:001',
    quoteExpiresAt: ESC_FIXTURE_QUOTE_EXPIRES,
    settlementRouteRef: 'rail:sim:internal-book',
    settlementDependencies: fixtureDependencies(true),
    liquidityReservationRefs: Object.freeze(['reservation:fixture:001']),
    complianceEvidenceCommitment: commitCanonical({ domain: 'esc.fixture.compliance', v: 1 }),
    institutionalPolicyCommitment: commitCanonical({ domain: 'esc.fixture.policy', v: 1 }),
    executionAuthorizationRef: 'exec-auth-ref:fixture:001',
    tenantId: ESC_FIXTURE_TENANT,
    idempotencyKey: ESC_FIXTURE_IDEMPOTENCY,
    createdAt: ESC_FIXTURE_NOW,
    capsuleExpiresAt: ESC_FIXTURE_EXPIRES,
    lifecycleStatus: 'READY_FOR_EXECUTION',
    nexusMessageSlotRef: null,
    ...overrides,
  };
}

export function buildEscFixtureCapsule(
  overrides: Partial<Parameters<typeof signEconomicSettlementCapsule>[0]> = {},
): EconomicSettlementCapsule {
  return signEconomicSettlementCapsule(buildEscFixtureDraft(overrides), escFixtureCredential());
}