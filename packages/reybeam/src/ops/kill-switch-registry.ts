import type { UtcInstant } from '@solstice/domain';

import { killSwitchAuditDigest } from './kill-switch-audit.ts';
import { REYBEAM_OPS_EVENT_KINDS } from './ops-taxonomy.ts';
import type { ReyBeamOpsEvidencePort } from './evidence-port.ts';
import {
  asReyBeamKillSwitchId,
  isReyBeamKillSwitchControlActor,
  type ReyBeamKillSwitchActorKind,
  type ReyBeamKillSwitchControlActor,
  type ReyBeamKillSwitchFlip,
  type ReyBeamKillSwitchId,
  type ReyBeamKillSwitchRecord,
  type ReyBeamKillSwitchScope,
} from './kill-switch-types.ts';

export type ReyBeamKillSwitchFlipInput = Readonly<{
  readonly scope: ReyBeamKillSwitchScope;
  readonly targetRef?: string;
  readonly engaged: boolean;
  readonly reason: string;
  readonly actorKind: ReyBeamKillSwitchActorKind;
  readonly observedAt: UtcInstant;
  readonly killSwitchId?: ReyBeamKillSwitchId;
}>;

export type ReyBeamKillSwitchFlipRejected = Readonly<{
  readonly ok: false;
  readonly code:
    | 'AGENT_CANNOT_CONTROL_KILL_SWITCH'
    | 'AI_CANNOT_CONTROL_KILL_SWITCH'
    | 'MODEL_CANNOT_CONTROL_KILL_SWITCH';
  readonly message: string;
}>;

export type ReyBeamKillSwitchFlipAccepted = Readonly<{
  readonly ok: true;
  readonly record: ReyBeamKillSwitchRecord;
  readonly flip: ReyBeamKillSwitchFlip;
}>;

export type ReyBeamKillSwitchFlipOutcome = ReyBeamKillSwitchFlipAccepted | ReyBeamKillSwitchFlipRejected;

function forbiddenActorRejection(
  actorKind: ReyBeamKillSwitchActorKind,
): ReyBeamKillSwitchFlipRejected {
  if (actorKind === 'AGENT') {
    return Object.freeze({
      ok: false,
      code: 'AGENT_CANNOT_CONTROL_KILL_SWITCH',
      message: 'agents cannot engage or disengage ReyBeam kill switches',
    });
  }
  if (actorKind === 'AI') {
    return Object.freeze({
      ok: false,
      code: 'AI_CANNOT_CONTROL_KILL_SWITCH',
      message: 'AI runtimes cannot engage or disengage ReyBeam kill switches',
    });
  }
  return Object.freeze({
    ok: false,
    code: 'MODEL_CANNOT_CONTROL_KILL_SWITCH',
    message: 'models cannot engage or disengage ReyBeam kill switches',
  });
}

function targetRefForScope(scope: ReyBeamKillSwitchScope, targetRef: string | undefined): string {
  if (scope === 'CUSTOMER' || scope === 'JURISDICTION') {
    if (targetRef === undefined || targetRef.length === 0) {
      throw new TypeError(`targetRef is required for ${scope} kill switch`);
    }
    return targetRef;
  }
  return '*';
}

function storageKey(scope: ReyBeamKillSwitchScope, targetRef: string): string {
  return `${scope}:${targetRef}`;
}

/**
 * In-memory kill-switch registry with hash-chained flip audit. Mutations require a
 * control actor and seal evidence through the injected ops port.
 */
export class ReyBeamKillSwitchRegistry {
  private flipSequence = 0;
  private readonly records = new Map<string, ReyBeamKillSwitchRecord>();
  private readonly flips: ReyBeamKillSwitchFlip[] = [];
  private readonly evidence: ReyBeamOpsEvidencePort;

  constructor(evidence: ReyBeamOpsEvidencePort) {
    this.evidence = evidence;
  }

  flipKillSwitch(input: ReyBeamKillSwitchFlipInput): ReyBeamKillSwitchFlipOutcome {
    if (!isReyBeamKillSwitchControlActor(input.actorKind)) {
      return forbiddenActorRejection(input.actorKind);
    }
    const controlActor: ReyBeamKillSwitchControlActor = input.actorKind;

    const targetRef = targetRefForScope(input.scope, input.targetRef);
    this.flipSequence += 1;
    const killSwitchId =
      input.killSwitchId ??
      asReyBeamKillSwitchId(`reybeam_ks_${input.scope.toLowerCase()}_${targetRef}_${this.flipSequence}`);
    const auditDigest = killSwitchAuditDigest({
      scope: input.scope,
      targetRef,
      engaged: input.engaged,
      reason: input.reason,
      flipSequence: this.flipSequence,
      observedAt: input.observedAt,
      actorKind: controlActor,
    });
    const evidence = this.evidence.seal({
      kind: input.engaged
        ? REYBEAM_OPS_EVENT_KINDS.KILL_SWITCH_ENGAGED
        : REYBEAM_OPS_EVENT_KINDS.KILL_SWITCH_DISENGAGED,
      observed_at: input.observedAt,
      payload: Object.freeze({
        kill_switch_id: killSwitchId,
        scope: input.scope,
        target_ref: targetRef,
        engaged: input.engaged,
        reason: input.reason,
        actor_kind: controlActor,
        flip_sequence: this.flipSequence,
        audit_digest: auditDigest,
      }),
    });
    const record: ReyBeamKillSwitchRecord = Object.freeze({
      killSwitchId,
      scope: input.scope,
      targetRef,
      engaged: input.engaged,
      reason: input.reason,
      actorKind: controlActor,
      flipSequence: this.flipSequence,
      observedAt: input.observedAt,
      auditDigest,
    });
    this.records.set(storageKey(input.scope, targetRef), record);
    const flip: ReyBeamKillSwitchFlip = Object.freeze({
      flipSequence: this.flipSequence,
      killSwitchId,
      scope: input.scope,
      targetRef,
      engaged: input.engaged,
      reason: input.reason,
      actorKind: controlActor,
      observedAt: input.observedAt,
      evidenceRecordId: evidence.evidenceId,
      auditDigest,
    });
    this.flips.push(flip);
    return Object.freeze({ ok: true, record, flip });
  }

  snapshot(): readonly ReyBeamKillSwitchRecord[] {
    return Object.freeze([...this.records.values()]);
  }

  auditTrail(): readonly ReyBeamKillSwitchFlip[] {
    return Object.freeze([...this.flips]);
  }
}