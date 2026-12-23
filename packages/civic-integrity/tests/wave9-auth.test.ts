import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  credentialHasScope,
  DeveloperPlatformEngine,
  type DeveloperPermission,
} from '@solstice/sunrey-sdk/developer-platform';

import {
  CIVIC_INTEGRITY_API_ENVELOPE_SCHEMA,
  civicIntegrityExportAccessDecision,
  civicIntegrityPermissionGranted,
  evaluateCivicIntegrityRouteAuth,
  handleCivicIntegrityBootstrap,
  normalizeCivicIntegrityScopes,
} from '../src/api/index.ts';
import { workPackagePassesI3 } from '../src/gate/i3-scan.ts';

describe('P9.1 civic integrity API envelope', () => {
  it('wraps bootstrap data with state labels and notARanking', () => {
    const envelope = handleCivicIntegrityBootstrap({
      requestId: 'req_wave9_envelope',
      platformEnvironment: 'SIMULATION',
      networkState: 'simulation',
    });
    assert.equal(envelope.schema, CIVIC_INTEGRITY_API_ENVELOPE_SCHEMA);
    assert.equal(envelope.state.notARanking, true);
    assert.equal(envelope.state.anchoredRecordLabel, 'PUBLIC_INSTITUTIONAL_RECORD');
    assert.equal(envelope.state.measurePublication, 'PUBLICATION_DISABLED');
    assert.equal(envelope.data.schema, 'sunrey.civic_integrity.bootstrap.v1');
    assert.ok(workPackagePassesI3([envelope as unknown as Record<string, unknown>]));
  });
});

describe('P9.2 civic integrity API auth', () => {
  it('maps civic:export alias to CIVIC_INTEGRITY_EXPORT', () => {
    const normalized = normalizeCivicIntegrityScopes(['civic:export', 'civic:read']);
    assert.ok(normalized.includes('CIVIC_INTEGRITY_EXPORT'));
    assert.ok(normalized.includes('CIVIC_INTEGRITY_READ'));
    assert.equal(civicIntegrityPermissionGranted(['civic:export'], 'CIVIC_INTEGRITY_EXPORT'), true);
  });

  it('allows PUBLIC_READ without developer authentication', () => {
    const decision = evaluateCivicIntegrityRouteAuth({
      spec: {
        operationId: 'getIntegrityBootstrap',
        method: 'GET',
        path: '/v1/integrity/bootstrap',
        accessClass: 'PUBLIC_READ',
        requiredPermission: null,
      },
      grantedScopes: [],
      developerAuthenticated: false,
    });
    assert.equal(decision.allowed, true);
    assert.equal(decision.code, 'ALLOWED');
  });

  it('requires developer authentication and export scope for export', () => {
    const unauth = civicIntegrityExportAccessDecision({
      grantedScopes: [],
      developerAuthenticated: false,
    });
    assert.equal(unauth.allowed, false);
    assert.equal(unauth.code, 'AUTHENTICATION_REQUIRED');

    const wrongScope = civicIntegrityExportAccessDecision({
      grantedScopes: ['CIVIC_INTEGRITY_READ'],
      developerAuthenticated: true,
    });
    assert.equal(wrongScope.allowed, false);
    assert.equal(wrongScope.code, 'WRONG_SCOPE');

    const licenseRequiredEvenWhenListed = civicIntegrityExportAccessDecision({
      grantedScopes: ['civic:export'],
      developerAuthenticated: true,
      liveEnv: {
        SUNREY_LIVE_CAPABILITIES: 'skyrey-integrity-api-paid-access',
        SUNREY_LIVE_AUTHORIZED_BY: 'fixture-operator',
      },
    });
    assert.equal(licenseRequiredEvenWhenListed.allowed, false);
    assert.equal(licenseRequiredEvenWhenListed.code, 'LICENSE_REQUIRED');

    const licenseRequired = civicIntegrityExportAccessDecision({
      grantedScopes: ['CIVIC_INTEGRITY_EXPORT'],
      developerAuthenticated: true,
    });
    assert.equal(licenseRequired.allowed, false);
    assert.equal(licenseRequired.code, 'LICENSE_REQUIRED');
  });

  it('registers civic scopes on the developer platform', () => {
    const portal = new DeveloperPlatformEngine();
    const account = portal.registerDeveloper({ email: 'civic@fixture.test', displayName: 'Civic' });
    const orgResult = portal.createOrganization({ name: 'Civic Org', ownerAccountId: account.accountId });
    assert.ok(orgResult.ok);
    if (!orgResult.ok) return;
    const app = portal.createApplication({
      actorAccountId: account.accountId,
      organizationId: orgResult.value.organizationId,
      name: 'civic-app',
      environment: 'SANDBOX',
      permissions: ['CIVIC_INTEGRITY_READ', 'CIVIC_INTEGRITY_EXPORT'] as readonly DeveloperPermission[],
    });
    assert.ok(app.ok);
    if (!app.ok) return;
    const key = portal.createCredential({
      actorAccountId: account.accountId,
      appId: app.value.appId,
      kind: 'SERVER_SECRET',
      scopes: ['CIVIC_INTEGRITY_EXPORT'],
    });
    assert.ok(key.ok);
    if (!key.ok) return;
    const secret = key.value.plaintextSecret;
    const auth = portal.authenticate({
      credentialId: key.value.credential.credentialId,
      secret,
      scope: 'CIVIC_INTEGRITY_EXPORT',
    });
    assert.ok(auth.ok);
    if (!auth.ok) return;
    assert.equal(credentialHasScope(auth.value.scopes, 'CIVIC_INTEGRITY_EXPORT'), true);
  });
});