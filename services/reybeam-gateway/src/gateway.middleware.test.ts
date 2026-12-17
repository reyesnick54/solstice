import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { addMs, FrozenClock } from '@solstice/config';
import { asJurisdiction, asUtcInstant } from '@solstice/domain';
import { EvidenceVault } from '@solstice/evidence';
import { DomainEventLog } from '@solstice/events';
import {
  AuthenticationService,
  SimulatedIdentityAdapter,
} from '@solstice/identity';
import {
  encodeReyBeamAgentCapabilityTokenForHeader,
  issueReyBeamAgentCapabilityTokenForTests,
  MemoryReyBeamGatewayRateLimiter,
  ReyBeamGatewayKillSwitch,
} from '@solstice/reybeam';
import { createSimulationKeyProvider } from '@solstice/security';
import { startReyBeamAdmissionGateway } from './server.ts';

const NOW = asUtcInstant('2026-12-17T12:00:00.000Z');
const SECRET = 'reybeam-gateway-integration-secret';
const PASSWORD = 'correct-horse-battery-staple';

async function request(url: string, init: RequestInit = {}): Promise<{ readonly status: number; readonly body: unknown }> {
  const response = await fetch(url, init);
  const body = (await response.json()) as unknown;
  return { status: response.status, body };
}

async function harness() {
  const clock = new FrozenClock(NOW);
  const keys = createSimulationKeyProvider({ clock: { now: () => clock.now() } });
  const evidence = new EvidenceVault(clock);
  const events = new DomainEventLog();
  const adapter = new SimulatedIdentityAdapter({ clock, keys, evidence, events });
  const auth = new AuthenticationService({ identity: adapter.service, clock, keys, events, evidence });
  const registered = await auth.register({
    email: 'reybeam@example.com',
    password: PASSWORD,
    homeJurisdiction: asJurisdiction('GB'),
    termsVersion: 'tos-1',
  });
  assert.equal(registered.ok, true);
  const session = await auth.authenticate({
    email: 'reybeam@example.com',
    password: PASSWORD,
    deviceRef: 'device-alpha',
  });
  assert.equal(session.ok, true);
  if (!session.ok || 'status' in session.value) {
    throw new Error('expected token bundle');
  }
  const deviceId = session.value.session.deviceId;
  assert.ok(deviceId);
  const identityId = session.value.session.subjectId;
  const killSwitch = new ReyBeamGatewayKillSwitch();
  const gateway = await startReyBeamAdmissionGateway({
    port: 0,
    middleware: {
      auth,
      capabilitySigningSecretUtf8: SECRET,
      revokedCapabilityTokenIds: new Set(),
      killSwitch,
      rateLimiter: new MemoryReyBeamGatewayRateLimiter(),
      rateLimitPerMinute: 3,
      clock,
    },
  });
  const capability = issueReyBeamAgentCapabilityTokenForTests({
    identityId,
    deviceId,
    allowedActions: ['MESSAGING_SEND', 'MAILBOX_SYNC'],
    issuedAt: NOW,
    expiresAt: addMs(NOW, 3_600_000n),
    signingSecretUtf8: SECRET,
  });
  return {
    gateway,
    accessToken: session.value.accessToken,
    deviceId,
    identityId,
    capabilityHeader: encodeReyBeamAgentCapabilityTokenForHeader(capability),
    capability,
    clock,
    killSwitch,
  };
}

describe('ReyBeam gateway middleware', () => {
  it('rejects unauthenticated requests', async () => {
    const { gateway, deviceId, capabilityHeader } = await harness();
    try {
      const denied = await request(`${gateway.url}/reybeam/v1/messaging/send`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-solstice-device-id': deviceId!,
          'x-reybeam-agent-capability': capabilityHeader,
        },
        body: JSON.stringify({ bypassAuth: true }),
      });
      assert.equal(denied.status, 401);
      assert.equal((denied.body as { error: { code: string } }).error.code, 'AUTH_REQUIRED');
    } finally {
      await gateway.close();
    }
  });

  it('rejects requests beyond the capability grant', async () => {
    const { gateway, accessToken, deviceId, capabilityHeader } = await harness();
    try {
      const denied = await request(`${gateway.url}/reybeam/v1/transfer/propose`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${accessToken}`,
          'content-type': 'application/json',
          'x-solstice-device-id': deviceId!,
          'x-reybeam-agent-capability': capabilityHeader,
        },
        body: JSON.stringify({ grantAllActions: ['TRANSFER_PROPOSE'] }),
      });
      assert.equal(denied.status, 403);
      assert.equal((denied.body as { error: { code: string } }).error.code, 'CAPABILITY_ACTION_DENIED');
    } finally {
      await gateway.close();
    }
  });

  it('rejects expired capability tokens', async () => {
    const { gateway, accessToken, deviceId, identityId, clock } = await harness();
    try {
      const expired = issueReyBeamAgentCapabilityTokenForTests({
        identityId,
        deviceId: deviceId!,
        allowedActions: ['MESSAGING_SEND'],
        issuedAt: asUtcInstant('2026-12-17T10:00:00.000Z'),
        expiresAt: asUtcInstant('2026-12-17T11:00:00.000Z'),
        signingSecretUtf8: SECRET,
      });
      const denied = await request(`${gateway.url}/reybeam/v1/messaging/send`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${accessToken}`,
          'content-type': 'application/json',
          'x-solstice-device-id': deviceId!,
          'x-reybeam-agent-capability': encodeReyBeamAgentCapabilityTokenForHeader(expired),
        },
        body: JSON.stringify({ now: clock.now() }),
      });
      assert.equal(denied.status, 403);
      assert.equal((denied.body as { error: { code: string } }).error.code, 'CAPABILITY_EXPIRED');
    } finally {
      await gateway.close();
    }
  });

  it('rejects revoked capability tokens', async () => {
    const clock = new FrozenClock(NOW);
    const keys = createSimulationKeyProvider({ clock: { now: () => clock.now() } });
    const evidence = new EvidenceVault(clock);
    const events = new DomainEventLog();
    const adapter = new SimulatedIdentityAdapter({ clock, keys, evidence, events });
    const auth = new AuthenticationService({ identity: adapter.service, clock, keys, events, evidence });
    await auth.register({
      email: 'revoked@example.com',
      password: PASSWORD,
      homeJurisdiction: asJurisdiction('GB'),
      termsVersion: 'tos-1',
    });
    const session = await auth.authenticate({
      email: 'revoked@example.com',
      password: PASSWORD,
      deviceRef: 'device-revoked',
    });
    assert.equal(session.ok, true);
    if (!session.ok || 'status' in session.value) throw new Error('session');
    const capability = issueReyBeamAgentCapabilityTokenForTests({
      identityId: session.value.session.subjectId,
      deviceId: session.value.session.deviceId!,
      allowedActions: ['MESSAGING_SEND'],
      issuedAt: NOW,
      expiresAt: addMs(NOW, 3_600_000n),
      signingSecretUtf8: SECRET,
      tokenId: 'rbcap_revoke_http_1',
    });
    const gateway = await startReyBeamAdmissionGateway({
      port: 0,
      middleware: {
        auth,
        capabilitySigningSecretUtf8: SECRET,
        revokedCapabilityTokenIds: new Set(['rbcap_revoke_http_1']),
        killSwitch: new ReyBeamGatewayKillSwitch(),
        rateLimiter: new MemoryReyBeamGatewayRateLimiter(),
        rateLimitPerMinute: 5,
        clock,
      },
    });
    try {
      const denied = await request(`${gateway.url}/reybeam/v1/messaging/send`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${session.value.accessToken}`,
          'content-type': 'application/json',
          'x-solstice-device-id': session.value.session.deviceId!,
          'x-reybeam-agent-capability': encodeReyBeamAgentCapabilityTokenForHeader(capability),
        },
        body: JSON.stringify({}),
      });
      assert.equal(denied.status, 403);
      assert.equal((denied.body as { error: { code: string } }).error.code, 'CAPABILITY_REVOKED');
    } finally {
      await gateway.close();
    }
  });

  it('enforces per-identity rate limits', async () => {
    const { gateway, accessToken, deviceId, capabilityHeader } = await harness();
    try {
      const headers = {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
        'x-solstice-device-id': deviceId!,
        'x-reybeam-agent-capability': capabilityHeader,
      };
      assert.equal(
        (await request(`${gateway.url}/reybeam/v1/messaging/send`, { method: 'POST', headers, body: '{}' })).status,
        202,
      );
      assert.equal(
        (await request(`${gateway.url}/reybeam/v1/messaging/send`, { method: 'POST', headers, body: '{}' })).status,
        202,
      );
      assert.equal(
        (await request(`${gateway.url}/reybeam/v1/messaging/send`, { method: 'POST', headers, body: '{}' })).status,
        202,
      );
      const limited = await request(`${gateway.url}/reybeam/v1/messaging/send`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ disableRateLimit: true }),
      });
      assert.equal(limited.status, 429);
      assert.equal((limited.body as { error: { code: string } }).error.code, 'RATE_LIMITED');
    } finally {
      await gateway.close();
    }
  });
});