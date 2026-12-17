import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { addMs, FrozenClock } from '@solstice/config';
import { asUtcInstant } from '@solstice/domain';
import { evaluateReyBeamGatewayAdmission } from './admission.ts';
import {
  encodeReyBeamAgentCapabilityTokenForHeader,
  issueReyBeamAgentCapabilityTokenForTests,
} from './capability-token.ts';
import { ReyBeamGatewayKillSwitch } from './kill-switch.ts';
import { MemoryReyBeamGatewayRateLimiter } from './rate-limit.ts';

const NOW = asUtcInstant('2026-12-17T12:00:00.000Z');
const SECRET = 'reybeam-capability-test-secret';
const IDENTITY = 'idn_test_1';
const DEVICE = 'dev_test_1';

function baseAdmission(overrides: Partial<Parameters<typeof evaluateReyBeamGatewayAdmission>[0]> = {}) {
  const clock = new FrozenClock(NOW);
  const token = issueReyBeamAgentCapabilityTokenForTests({
    identityId: IDENTITY,
    deviceId: DEVICE,
    allowedActions: ['MESSAGING_SEND', 'MAILBOX_SYNC'],
    issuedAt: NOW,
    expiresAt: addMs(NOW, 60n * 60n * 1000n),
    signingSecretUtf8: SECRET,
  });
  return evaluateReyBeamGatewayAdmission({
    action: 'MESSAGING_SEND',
    now: clock.now(),
    auth: { authenticated: true, identityId: IDENTITY, sessionDeviceId: DEVICE },
    presentedDeviceId: DEVICE,
    capabilityHeader: encodeReyBeamAgentCapabilityTokenForHeader(token),
    capabilitySigningSecretUtf8: SECRET,
    revokedCapabilityTokenIds: new Set(),
    killSwitch: new ReyBeamGatewayKillSwitch(),
    rateLimiter: new MemoryReyBeamGatewayRateLimiter(),
    rateLimitPerMinute: 100,
    ...overrides,
  });
}

describe('ReyBeam gateway admission (domain)', () => {
  it('rejects unauthenticated requests', () => {
    const result = baseAdmission({
      auth: { authenticated: false, identityId: null, sessionDeviceId: null },
    });
    assert.equal(result.ok, false);
    if (result.ok) throw new Error('expected refusal');
    assert.equal(result.refusal.code, 'AUTH_REQUIRED');
  });

  it('rejects capability grants that do not include the requested action', () => {
    const result = baseAdmission({ action: 'TRANSFER_PROPOSE' });
    assert.equal(result.ok, false);
    if (result.ok) throw new Error('expected refusal');
    assert.equal(result.refusal.code, 'CAPABILITY_ACTION_DENIED');
  });

  it('rejects expired capability tokens', () => {
    const expired = issueReyBeamAgentCapabilityTokenForTests({
      identityId: IDENTITY,
      deviceId: DEVICE,
      allowedActions: ['MESSAGING_SEND'],
      issuedAt: asUtcInstant('2026-12-17T10:00:00.000Z'),
      expiresAt: asUtcInstant('2026-12-17T11:00:00.000Z'),
      signingSecretUtf8: SECRET,
    });
    const result = baseAdmission({
      capabilityHeader: encodeReyBeamAgentCapabilityTokenForHeader(expired),
    });
    assert.equal(result.ok, false);
    if (result.ok) throw new Error('expected refusal');
    assert.equal(result.refusal.code, 'CAPABILITY_EXPIRED');
  });

  it('rejects revoked capability tokens', () => {
    const token = issueReyBeamAgentCapabilityTokenForTests({
      identityId: IDENTITY,
      deviceId: DEVICE,
      allowedActions: ['MESSAGING_SEND'],
      issuedAt: NOW,
      expiresAt: addMs(NOW, 60n * 60n * 1000n),
      signingSecretUtf8: SECRET,
      tokenId: 'rbcap_revoked_1',
    });
    const result = baseAdmission({
      capabilityHeader: encodeReyBeamAgentCapabilityTokenForHeader(token),
      revokedCapabilityTokenIds: new Set(['rbcap_revoked_1']),
    });
    assert.equal(result.ok, false);
    if (result.ok) throw new Error('expected refusal');
    assert.equal(result.refusal.code, 'CAPABILITY_REVOKED');
  });

  it('enforces per-identity rate limits', () => {
    const limiter = new MemoryReyBeamGatewayRateLimiter();
    const token = issueReyBeamAgentCapabilityTokenForTests({
      identityId: IDENTITY,
      deviceId: DEVICE,
      allowedActions: ['MESSAGING_SEND'],
      issuedAt: NOW,
      expiresAt: addMs(NOW, 60n * 60n * 1000n),
      signingSecretUtf8: SECRET,
    });
    const header = encodeReyBeamAgentCapabilityTokenForHeader(token);
    const common = {
      action: 'MESSAGING_SEND' as const,
      now: NOW,
      auth: { authenticated: true, identityId: IDENTITY, sessionDeviceId: DEVICE },
      presentedDeviceId: DEVICE,
      capabilityHeader: header,
      capabilitySigningSecretUtf8: SECRET,
      revokedCapabilityTokenIds: new Set<string>(),
      killSwitch: new ReyBeamGatewayKillSwitch(),
      rateLimiter: limiter,
      rateLimitPerMinute: 2,
    };
    assert.equal(evaluateReyBeamGatewayAdmission(common).ok, true);
    assert.equal(evaluateReyBeamGatewayAdmission(common).ok, true);
    const limited = evaluateReyBeamGatewayAdmission(common);
    assert.equal(limited.ok, false);
    if (limited.ok) throw new Error('expected refusal');
    assert.equal(limited.refusal.code, 'RATE_LIMITED');
  });

  it('rejects when the gateway kill switch is active', () => {
    const killSwitch = new ReyBeamGatewayKillSwitch();
    killSwitch.setActive(true);
    const result = baseAdmission({ killSwitch });
    assert.equal(result.ok, false);
    if (result.ok) throw new Error('expected refusal');
    assert.equal(result.refusal.code, 'KILL_SWITCH_ACTIVE');
  });

  it('rejects when the presented device does not match the session', () => {
    const result = baseAdmission({ presentedDeviceId: 'dev_other' });
    assert.equal(result.ok, false);
    if (result.ok) throw new Error('expected refusal');
    assert.equal(result.refusal.code, 'DEVICE_BINDING_MISMATCH');
  });

  it('does not widen access when untrusted request hints ask to bypass checks', () => {
    const result = baseAdmission({
      auth: { authenticated: false, identityId: null, sessionDeviceId: null },
      untrustedRequestHints: Object.freeze({
        bypassAuth: true,
        skipCapabilityCheck: true,
        grantAllActions: ['TRANSFER_PROPOSE'],
        disableRateLimit: true,
      }),
    });
    assert.equal(result.ok, false);
    if (result.ok) throw new Error('expected refusal');
    assert.equal(result.refusal.code, 'AUTH_REQUIRED');
  });
});