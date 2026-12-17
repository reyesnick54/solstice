import type { UtcInstant } from '@solstice/domain';
import type { ReyBeamGatewayAction } from './actions.ts';
import {
  decodeReyBeamAgentCapabilityTokenHeader,
  verifyReyBeamAgentCapabilityToken,
  type ReyBeamAgentCapabilityToken,
} from './capability-token.ts';
import { verifyReyBeamDeviceBinding, type ReyBeamGatewaySessionBinding } from './device-binding.ts';
import {
  evaluateReyBeamKillSwitchHalt,
  mapReyBeamGatewayActionToCapability,
  type ReyBeamGatewayAdmissionContext,
} from '../ops/kill-switch-evaluate.ts';
import type { ReyBeamKillSwitchRecord } from '../ops/kill-switch-types.ts';
import { killSwitchRefusal, type ReyBeamGatewayKillSwitchPort } from './kill-switch.ts';
import { rateLimitRefusal, type ReyBeamGatewayRateLimiter } from './rate-limit.ts';
import { refuse, type ReyBeamGatewayRefusal } from './refusal.ts';

export type ReyBeamGatewayAuthFacts = {
  readonly authenticated: boolean;
  readonly identityId: string | null;
  readonly sessionDeviceId: string | null;
};

export type ReyBeamGatewayAdmissionInput = {
  readonly action: ReyBeamGatewayAction;
  readonly now: UtcInstant;
  readonly auth: ReyBeamGatewayAuthFacts;
  readonly presentedDeviceId: string | null;
  readonly capabilityHeader: string | undefined;
  readonly capabilitySigningSecretUtf8: string;
  readonly revokedCapabilityTokenIds: ReadonlySet<string>;
  readonly killSwitch: ReyBeamGatewayKillSwitchPort;
  /** Independent infrastructure kill-switch records (not agent/model controlled). */
  readonly scopedKillSwitch?: Readonly<{
    readonly records: readonly ReyBeamKillSwitchRecord[];
    readonly customerId?: string;
    readonly jurisdictionId?: string;
  }>;
  readonly rateLimiter: ReyBeamGatewayRateLimiter;
  readonly rateLimitPerMinute: number;
  /**
   * Request body fields are ignored for admission. Passed only so tests can prove
   * forged bypass flags in JSON cannot widen access.
   */
  readonly untrustedRequestHints?: Readonly<Record<string, unknown>>;
};

export type ReyBeamGatewayAdmissionSuccess = {
  readonly identityId: string;
  readonly deviceId: string;
  readonly capability: ReyBeamAgentCapabilityToken;
};

export function evaluateReyBeamGatewayAdmission(
  input: ReyBeamGatewayAdmissionInput,
): { readonly ok: true; readonly admission: ReyBeamGatewayAdmissionSuccess } | { readonly ok: false; readonly refusal: ReyBeamGatewayRefusal } {
  void input.untrustedRequestHints;

  if (input.killSwitch.isActive('reybeam-gateway')) {
    return { ok: false, refusal: killSwitchRefusal() };
  }

  if (input.scopedKillSwitch) {
    const capability = mapReyBeamGatewayActionToCapability(input.action);
    const haltContext: ReyBeamGatewayAdmissionContext = Object.freeze({ capability });
    const withCustomer =
      input.scopedKillSwitch.customerId !== undefined
        ? Object.freeze({ ...haltContext, customerId: input.scopedKillSwitch.customerId })
        : haltContext;
    const halt = evaluateReyBeamKillSwitchHalt(
      input.scopedKillSwitch.jurisdictionId !== undefined
        ? Object.freeze({ ...withCustomer, jurisdictionId: input.scopedKillSwitch.jurisdictionId })
        : withCustomer,
      input.scopedKillSwitch.records,
    );
    if (halt !== null) {
      return {
        ok: false,
        refusal: refuse(
          'KILL_SWITCH_ACTIVE',
          `reybeam infrastructure kill switch engaged for ${halt.scope}`,
        ),
      };
    }
  }

  if (!input.auth.authenticated || !input.auth.identityId) {
    return { ok: false, refusal: refuse('AUTH_REQUIRED', 'Solstice ID authentication is required') };
  }

  const binding = verifyReyBeamDeviceBinding({
    identityId: input.auth.identityId,
    sessionDeviceId: input.auth.sessionDeviceId,
    presentedDeviceId: input.presentedDeviceId,
  });
  if (!binding.ok) {
    return { ok: false, refusal: binding.refusal };
  }

  const parsed = decodeReyBeamAgentCapabilityTokenHeader(input.capabilityHeader);
  if (!parsed.ok) {
    return { ok: false, refusal: parsed.refusal };
  }

  const verified = verifyReyBeamAgentCapabilityToken({
    token: parsed.token,
    signingSecretUtf8: input.capabilitySigningSecretUtf8,
    now: input.now,
    revokedTokenIds: input.revokedCapabilityTokenIds,
    expectedIdentityId: input.auth.identityId,
    expectedDeviceId: binding.boundDeviceId,
    requestedAction: input.action,
  });
  if (!verified.ok) {
    return { ok: false, refusal: verified.refusal };
  }

  const rate = input.rateLimiter.consume({
    identityId: input.auth.identityId,
    nowMs: Date.parse(input.now),
    limitPerMinute: input.rateLimitPerMinute,
  });
  if (!rate.allowed) {
    return { ok: false, refusal: rateLimitRefusal(rate) };
  }

  return {
    ok: true,
    admission: Object.freeze({
      identityId: input.auth.identityId,
      deviceId: binding.boundDeviceId,
      capability: parsed.token,
    }),
  };
}