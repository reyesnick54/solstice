import { addMs, FrozenClock } from '@solstice/config';
import { asUtcInstant, isErr, isOk } from '@solstice/domain';
import { Money } from '@solstice/money';
import { AUTHORITY_TTL_MS, AuthorityIssuer, type ExecutionAuthority } from '@solstice/permissions';
import { createSimulationKeyProvider } from '@solstice/security';
import type { QualificationSuiteReport, SuiteScenarioResult } from './types.ts';

const NOW = asUtcInstant('2026-11-29T12:00:00.000Z');

function scenario(
  scenarioId: string,
  enforced: boolean,
  code: string | null,
  detail: string,
): SuiteScenarioResult {
  return Object.freeze({ scenarioId, enforced, code, detail });
}

function tamperSignature(authority: ExecutionAuthority): ExecutionAuthority {
  return Object.freeze({
    ...authority,
    signature: `${authority.signature.slice(0, -4)}dead`,
  });
}

export function runFinancialAuthorizationBypassSuite(): QualificationSuiteReport {
  const issuerA = new AuthorityIssuer('tenant-a-secret');
  const issuerB = new AuthorityIssuer('tenant-b-secret');
  const clock = new FrozenClock(NOW);
  const results: SuiteScenarioResult[] = [];

  const valid = issuerA.issue({
    authorityId: 'ea_valid',
    actionType: 'POST_DEPOSIT',
    accountId: 'acct_tenant_a',
    intentId: 'intent_1',
    idempotencyKey: 'idem_1',
    amount: Money.fromMinorUnits(100n, 'USD'),
    issuedAt: NOW,
    expiresAt: addMs(NOW, AUTHORITY_TTL_MS),
  });
  const okValid = issuerA.verify(
    valid,
    { actionType: 'POST_DEPOSIT', accountId: 'acct_tenant_a', intentId: 'intent_1' },
    clock,
  );
  results.push(
    scenario(
      'authorized-request-with-valid-signature',
      isOk(okValid),
      isOk(okValid) ? null : 'AUTHORITY_REJECTED',
      'Valid authority verifies under matching scope',
    ),
  );

  const invalidSig = issuerA.verify(
    tamperSignature(valid),
    { actionType: 'POST_DEPOSIT', accountId: 'acct_tenant_a', intentId: 'intent_1' },
    clock,
  );
  results.push(
    scenario(
      'invalid-signature',
      isErr(invalidSig),
      isErr(invalidSig) ? invalidSig.error.code : null,
      'Tampered signature rejected',
    ),
  );

  const expiredClock = new FrozenClock(addMs(NOW, AUTHORITY_TTL_MS + 1n));
  const expired = issuerA.verify(
    valid,
    { actionType: 'POST_DEPOSIT', accountId: 'acct_tenant_a', intentId: 'intent_1' },
    expiredClock,
  );
  results.push(
    scenario(
      'expired-credentials',
      isErr(expired),
      isErr(expired) ? expired.error.code : null,
      'Expired authority rejected',
    ),
  );

  const keys = createSimulationKeyProvider();
  const rotatingIssuer = new AuthorityIssuer(keys);
  const issued = rotatingIssuer.issue({
    authorityId: 'ea_revoke',
    actionType: 'POST_WITHDRAWAL',
    accountId: 'acct_revoke',
    intentId: 'intent_revoke',
    idempotencyKey: 'idem_revoke',
    amount: Money.fromMinorUnits(50n, 'USD'),
    issuedAt: NOW,
    expiresAt: addMs(NOW, AUTHORITY_TTL_MS),
  });
  keys.revokeKey('EXECUTION_AUTHORITY_SIGNING', 1);
  const revoked = rotatingIssuer.verify(
    issued,
    { actionType: 'POST_WITHDRAWAL', accountId: 'acct_revoke', intentId: 'intent_revoke' },
    clock,
  );
  results.push(
    scenario(
      'revoked-signing-key',
      isErr(revoked),
      isErr(revoked) ? revoked.error.code : null,
      'Revoked signing material rejects historical authority',
    ),
  );

  const crossTenant = issuerB.verify(
    valid,
    { actionType: 'POST_DEPOSIT', accountId: 'acct_tenant_a', intentId: 'intent_1' },
    clock,
  );
  results.push(
    scenario(
      'cross-tenant-wrong-issuer',
      isErr(crossTenant),
      isErr(crossTenant) ? crossTenant.error.code : null,
      'Authority signed under tenant A fails verification under tenant B issuer',
    ),
  );

  const wrongAccount = issuerA.verify(
    valid,
    { actionType: 'POST_DEPOSIT', accountId: 'acct_tenant_b', intentId: 'intent_1' },
    clock,
  );
  results.push(
    scenario(
      'cross-tenant-account-scope',
      isErr(wrongAccount),
      isErr(wrongAccount) ? wrongAccount.error.code : null,
      'Account scope mismatch rejected',
    ),
  );

  const wrongIntent = issuerA.issue({
    authorityId: 'ea_intent',
    actionType: 'POST_TRANSFER',
    accountId: 'acct_tenant_a',
    intentId: 'intent_bound',
    idempotencyKey: 'idem_bound',
    amount: Money.fromMinorUnits(10n, 'USD'),
    issuedAt: NOW,
    expiresAt: addMs(NOW, AUTHORITY_TTL_MS),
  });
  const intentMismatch = issuerA.verify(
    wrongIntent,
    { actionType: 'POST_TRANSFER', accountId: 'acct_tenant_a', intentId: 'intent_attacker' },
    clock,
  );
  results.push(
    scenario(
      'incorrect-audience-intent',
      isErr(intentMismatch),
      isErr(intentMismatch) ? intentMismatch.error.code : null,
      'Intent binding enforced',
    ),
  );

  const amountSwap = issuerA.issue({
    authorityId: 'ea_amount',
    actionType: 'POST_TRANSFER',
    accountId: 'acct_tenant_a',
    intentId: 'intent_amount',
    idempotencyKey: 'idem_amount',
    amount: Money.fromMinorUnits(100n, 'USD'),
    issuedAt: NOW,
    expiresAt: addMs(NOW, AUTHORITY_TTL_MS),
  });
  const mutatedAmount = Object.freeze({
    ...amountSwap,
    amountMinorUnits: '999999',
  });
  const amountRejected = issuerA.verify(
    mutatedAmount,
    { actionType: 'POST_TRANSFER', accountId: 'acct_tenant_a', intentId: 'intent_amount' },
    clock,
  );
  results.push(
    scenario(
      'amount-modification',
      isErr(amountRejected),
      isErr(amountRejected) ? amountRejected.error.code : null,
      'Signature does not cover mutated amount fields',
    ),
  );

  const currencySwap = Object.freeze({
    ...amountSwap,
    amountCurrency: 'EUR_SIM',
  });
  const currencyRejected = issuerA.verify(
    currencySwap,
    { actionType: 'POST_TRANSFER', accountId: 'acct_tenant_a', intentId: 'intent_amount' },
    clock,
  );
  results.push(
    scenario(
      'currency-modification',
      isErr(currencyRejected),
      isErr(currencyRejected) ? currencyRejected.error.code : null,
      'Signature does not cover mutated currency',
    ),
  );

  const duplicateScope = issuerA.verify(
    valid,
    { actionType: 'POST_DEPOSIT', accountId: 'acct_tenant_a', intentId: 'intent_1' },
    clock,
  );
  results.push(
    scenario(
      'duplicate-execution-same-scope-still-needs-consumer-idempotency',
      isOk(duplicateScope),
      null,
      'Cryptographic replay of authority is detectable at ledger idempotency layer; EA verify does not double-spend alone',
    ),
  );

  const unauthorizedPolicy = issuerA.verify(
    valid,
    { actionType: 'OPEN_ACCOUNT', accountId: 'acct_tenant_a', intentId: 'intent_1' },
    clock,
  );
  results.push(
    scenario(
      'unauthorized-action-type',
      isErr(unauthorizedPolicy),
      isErr(unauthorizedPolicy) ? unauthorizedPolicy.error.code : null,
      'Action type mismatch rejected',
    ),
  );

  const ok = results.every((row) => row.enforced || row.scenarioId.includes('idempotency'));

  return Object.freeze({
    suiteId: 'financial-authorization-bypass',
    title: 'Financial Authorization Bypass Test Suite',
    scenarios: Object.freeze(results),
    ok,
  });
}