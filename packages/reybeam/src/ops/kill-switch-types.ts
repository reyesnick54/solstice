import type { UtcInstant } from '@solstice/domain';

/**
 * Independent ReyBeam kill-switch scopes (Wave 5). Each scope halts only its mapped
 * gateway capabilities; customer and jurisdiction scopes apply across capabilities.
 */
export const REYBEAM_KILL_SWITCH_SCOPES = Object.freeze([
  'PAYMENTS',
  'EXTERNAL_RELAY',
  'MESSAGING',
  'CUSTOMER',
  'JURISDICTION',
] as const);

export type ReyBeamKillSwitchScope = (typeof REYBEAM_KILL_SWITCH_SCOPES)[number];

/** Gateway capability surface guarded at the infrastructure boundary (before Kernel submit). */
export const REYBEAM_GATEWAY_CAPABILITIES = Object.freeze([
  'payments',
  'external_relay',
  'messaging',
] as const);

export type ReyBeamGatewayCapability = (typeof REYBEAM_GATEWAY_CAPABILITIES)[number];

export type ReyBeamKillSwitchTarget = Readonly<{
  /** Required for CUSTOMER and JURISDICTION scopes; ignored for capability scopes. */
  readonly targetRef: string;
}>;

/** Who may mutate kill-switch state. Agents and models are never permitted. */
export const REYBEAM_KILL_SWITCH_CONTROL_ACTORS = Object.freeze([
  'HUMAN_OPERATOR',
  'SYSTEM',
] as const);

export type ReyBeamKillSwitchControlActor = (typeof REYBEAM_KILL_SWITCH_CONTROL_ACTORS)[number];

export const REYBEAM_KILL_SWITCH_FORBIDDEN_ACTORS = Object.freeze([
  'AGENT',
  'AI',
  'MODEL',
] as const);

export type ReyBeamKillSwitchForbiddenActor = (typeof REYBEAM_KILL_SWITCH_FORBIDDEN_ACTORS)[number];

export type ReyBeamKillSwitchActorKind =
  | ReyBeamKillSwitchControlActor
  | ReyBeamKillSwitchForbiddenActor;

export type ReyBeamKillSwitchId = string & { readonly __reybeamKillSwitchId: unique symbol };

export function asReyBeamKillSwitchId(value: string): ReyBeamKillSwitchId {
  if (value.length === 0) {
    throw new TypeError('reybeam kill switch id is required');
  }
  return value as ReyBeamKillSwitchId;
}

export type ReyBeamKillSwitchRecord = Readonly<{
  readonly killSwitchId: ReyBeamKillSwitchId;
  readonly scope: ReyBeamKillSwitchScope;
  readonly targetRef: string;
  readonly engaged: boolean;
  readonly reason: string;
  readonly actorKind: ReyBeamKillSwitchControlActor;
  readonly flipSequence: number;
  readonly observedAt: UtcInstant;
  readonly auditDigest: string;
}>;

export type ReyBeamKillSwitchFlip = Readonly<{
  readonly flipSequence: number;
  readonly killSwitchId: ReyBeamKillSwitchId;
  readonly scope: ReyBeamKillSwitchScope;
  readonly targetRef: string;
  readonly engaged: boolean;
  readonly reason: string;
  readonly actorKind: ReyBeamKillSwitchControlActor;
  readonly observedAt: UtcInstant;
  readonly evidenceRecordId: string;
  readonly auditDigest: string;
}>;

export type ReyBeamKillSwitchHalt = Readonly<{
  readonly scope: ReyBeamKillSwitchScope;
  readonly targetRef: string;
  readonly killSwitchId: ReyBeamKillSwitchId;
  readonly capability: ReyBeamGatewayCapability;
  readonly code: 'REYBEAM_CAPABILITY_KILL_SWITCH_HALT';
}>;

export function scopeForGatewayCapability(
  capability: ReyBeamGatewayCapability,
): ReyBeamKillSwitchScope {
  switch (capability) {
    case 'payments':
      return 'PAYMENTS';
    case 'external_relay':
      return 'EXTERNAL_RELAY';
    case 'messaging':
      return 'MESSAGING';
    default: {
      const _exhaustive: never = capability;
      return _exhaustive;
    }
  }
}

export function isReyBeamKillSwitchControlActor(
  actorKind: ReyBeamKillSwitchActorKind,
): actorKind is ReyBeamKillSwitchControlActor {
  return (REYBEAM_KILL_SWITCH_CONTROL_ACTORS as readonly string[]).includes(actorKind);
}