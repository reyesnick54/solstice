import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asJurisdiction } from '../../../domain/src/jurisdiction.ts';
import { EvidenceVault } from '../../../evidence/src/vault.ts';
import { systemClock } from '../../../config/src/clock.ts';
import { InMemorySecretProvider } from '../../../security/src/secrets.ts';
import { secretRef } from '../../../security/src/secrets.ts';
import { SimulationInstitutionAuthenticator } from './auth.ts';
import { createAtlasHarness } from './harness.ts';
import { AtlasInstitutionalGateway } from './gateway.ts';
import { SIM_BANK_NORTH_ID, SIM_BANK_SOUTH_ID } from './simulator/fixtures.ts';

describe('ATLAS institutional integration gateway', () => {
  it('configures three simulated institutions independently', () => {
    const { gateway } = createAtlasHarness();
    const institutions = gateway.registry().list();
    assert.equal(institutions.length, 3);
    const ids = institutions.map((i) => i.institutionId).sort();
    assert.deepEqual(ids, [SIM_BANK_NORTH_ID, SIM_BANK_SOUTH_ID, 'inst:sim-bank-west'].sort());
    for (const row of institutions) {
      assert.equal(row.operationalStatus, 'SIMULATION_ACTIVE');
      assert.equal(row.activationPolicy.liveCapabilitiesPermitted, false);
    }
  });

  it('enforces tenant isolation with negative tests', async () => {
    const { gateway } = createAtlasHarness();
    const crossTenant = await gateway.getAvailableBalance(
      SIM_BANK_NORTH_ID,
      { institutionId: SIM_BANK_SOUTH_ID, accountId: 'acct-south-001', currency: 'USD' },
      'corr-tenant-1',
    );
    assert.equal(crossTenant.ok, false);
    if (!crossTenant.ok) {
      assert.equal(crossTenant.error.code, 'TENANT_ISOLATION_VIOLATION');
    }
  });

  it('serves read-only balances end-to-end', async () => {
    const { gateway, vault } = createAtlasHarness();
    const before = vault.list().length;
    const balance = await gateway.getAvailableBalance(
      SIM_BANK_NORTH_ID,
      { institutionId: SIM_BANK_NORTH_ID, accountId: 'acct-north-001', currency: 'GBP' },
      'corr-read-1',
    );
    assert.equal(balance.ok, true);
    if (balance.ok) {
      assert.equal(balance.value.availableBalanceMinorUnits, 1_200_000n);
    }
    assert.ok(vault.list().length > before, 'balance read seals evidence');
  });

  it('fails unsupported payment initiation safely on read-only institution', async () => {
    const { gateway } = createAtlasHarness();
    const payment = await gateway.submitAuthorizedPayment(
      SIM_BANK_NORTH_ID,
      {
        ref: { institutionId: SIM_BANK_NORTH_ID, accountId: 'acct-north-001', currency: 'GBP' },
        amountMinorUnits: 10_00n,
        currency: 'GBP',
        externalAuthorizationRef: 'ext-auth-1',
        beneficiaryReference: 'beneficiary-1',
      },
      'corr-pay-fail',
      'idem-1',
    );
    assert.equal(payment.ok, false);
    if (!payment.ok) {
      assert.equal(payment.error.code, 'CAPABILITY_NOT_PERMITTED');
    }
  });

  it('does not duplicate financial effects for duplicate payment submissions', async () => {
    const { gateway } = createAtlasHarness();
    const submission = {
      ref: { institutionId: SIM_BANK_SOUTH_ID, accountId: 'acct-south-001', currency: 'USD' },
      amountMinorUnits: 1000n,
      currency: 'USD',
      externalAuthorizationRef: 'ext-auth-south-1',
      beneficiaryReference: 'beneficiary-south-1',
    };
    const first = await gateway.submitAuthorizedPayment(SIM_BANK_SOUTH_ID, submission, 'corr-pay-1', 'idem-south-1');
    const second = await gateway.submitAuthorizedPayment(SIM_BANK_SOUTH_ID, submission, 'corr-pay-2', 'idem-south-1');
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    if (first.ok && second.ok) {
      assert.equal(first.value.paymentId, second.value.paymentId);
      assert.equal(first.value.status, second.value.status);
    }
  });

  it('never exposes institution secret material in configuration', () => {
    const secrets = new InMemorySecretProvider('simulation', { 'atlas/north/api-key': 'simulation-only' });
    const auth = new SimulationInstitutionAuthenticator(SIM_BANK_NORTH_ID, secrets);
    const resolved = auth.resolve({
      institutionId: SIM_BANK_NORTH_ID,
      mechanism: 'API_KEY',
      credentialRef: secretRef('simulation', 'atlas/north/api-key'),
      signingKeyRef: null,
      keyVersion: '1',
      rotationDueAtUtc: null,
    });
    assert.equal(resolved.ok, true);
    const record = createAtlasHarness().gateway.registry().get(SIM_BANK_NORTH_ID);
    assert.ok(record);
    assert.match(JSON.stringify(record), /secret:\/\/simulation\//);
    assert.doesNotMatch(JSON.stringify(record), /simulation-only/);
  });

  it('onboarding alone does not activate live capabilities', () => {
    const clock = systemClock;
    const gateway = new AtlasInstitutionalGateway({ clock, vault: new EvidenceVault(clock) });
    const onboarded = gateway.onboardInstitution(
      {
        institutionId: 'inst:draft-only',
        legalEntityId: 'le_draft_only',
        displayName: 'Draft Bank',
        classification: 'BANK',
        jurisdiction: asJurisdiction('US'),
        regulatoryStatusRefs: Object.freeze([]),
        supportedCurrencies: Object.freeze(['USD']),
        permittedCapabilities: Object.freeze(['BALANCE_INFORMATION']),
        approvedEndpoints: Object.freeze([]),
        credentialReferences: Object.freeze([secretRef('simulation', 'atlas/draft/api-key')]),
        settlementConfiguration: Object.freeze({
          settlementMode: 'INSTITUTION_LED',
          defaultSettlementLagBusinessDays: 1,
          supportedSettlementCurrencies: Object.freeze(['USD']),
        }),
        adapterBindingId: 'draft-adapter',
        nowUtc: clock.now(),
      },
      'corr-onboard',
    );
    assert.equal(onboarded.ok, true);
    if (onboarded.ok) {
      assert.equal(onboarded.value.operationalStatus, 'ONBOARDING');
      assert.equal(onboarded.value.securityQualificationStatus, 'NOT_STARTED');
    }
    assert.equal(gateway.liveConnectivityEnabled, false);
  });

  it('provider outage does not corrupt gateway registry state', async () => {
    const harness = createAtlasHarness();
    const revisionBefore = harness.gateway.registry().get(SIM_BANK_NORTH_ID)?.revision;
    harness.simulators.north.state.flags.providerOutage = true;
    const outage = await harness.gateway.getAvailableBalance(
      SIM_BANK_NORTH_ID,
      { institutionId: SIM_BANK_NORTH_ID, accountId: 'acct-north-001', currency: 'GBP' },
      'corr-outage',
    );
    assert.equal(outage.ok, false);
    if (!outage.ok) {
      assert.equal(outage.error.code, 'PROVIDER_UNAVAILABLE');
    }
    assert.equal(harness.gateway.registry().get(SIM_BANK_NORTH_ID)?.revision, revisionBefore);
  });
});