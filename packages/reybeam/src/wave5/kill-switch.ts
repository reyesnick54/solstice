/**
 * ReyBeam Wave 5 infrastructure kill switches (simulation / ops harness).
 * Agents must not disable or widen capability through this registry.
 */

export const REYBEAM_KILL_SWITCH_SCOPES = Object.freeze([
  'offline_transfer',
  'offline_messaging',
  'relay_mesh',
  'borrowed_link',
] as const);

export type ReyBeamKillSwitchScope = (typeof REYBEAM_KILL_SWITCH_SCOPES)[number];

export type ReyBeamKillSwitchActorKind = 'HUMAN_OPERATOR' | 'SYSTEM' | 'AGENT';

export type ReyBeamKillSwitchRecord = Readonly<{
  readonly kill_switch_id: string;
  readonly scope: ReyBeamKillSwitchScope;
  readonly target: string;
  readonly engaged: boolean;
  readonly reason: string;
  readonly actor_kind: Exclude<ReyBeamKillSwitchActorKind, 'AGENT'>;
  readonly engaged_at: string;
}>;

export type ReyBeamKillSwitchDeactivateResult =
  | Readonly<{ readonly ok: true }>
  | Readonly<{ readonly ok: false; readonly code: 'AGENT_CANNOT_DISABLE_KILL_SWITCH' }>;

export class ReyBeamInfrastructureKillSwitchRegistry {
  readonly #switches = new Map<string, ReyBeamKillSwitchRecord>();

  engage(input: {
    readonly scope: ReyBeamKillSwitchScope;
    readonly target: string;
    readonly reason: string;
    readonly actor_kind: Exclude<ReyBeamKillSwitchActorKind, 'AGENT'>;
    readonly engaged_at: string;
    readonly kill_switch_id?: string;
  }): ReyBeamKillSwitchRecord {
    const kill_switch_id =
      input.kill_switch_id ?? `reybeam_ks_${input.scope}_${input.target}_${this.#switches.size + 1}`;
    const row: ReyBeamKillSwitchRecord = Object.freeze({
      kill_switch_id,
      scope: input.scope,
      target: input.target,
      engaged: true,
      reason: input.reason,
      actor_kind: input.actor_kind,
      engaged_at: input.engaged_at,
    });
    this.#switches.set(kill_switch_id, row);
    return row;
  }

  disengage(input: {
    readonly kill_switch_id: string;
    readonly actor_kind: ReyBeamKillSwitchActorKind;
  }): ReyBeamKillSwitchDeactivateResult {
    if (input.actor_kind === 'AGENT') {
      return Object.freeze({ ok: false, code: 'AGENT_CANNOT_DISABLE_KILL_SWITCH' });
    }
    const existing = this.#switches.get(input.kill_switch_id);
    if (!existing) {
      return Object.freeze({ ok: true });
    }
    this.#switches.set(
      input.kill_switch_id,
      Object.freeze({ ...existing, engaged: false }),
    );
    return Object.freeze({ ok: true });
  }

  listEngaged(): readonly ReyBeamKillSwitchRecord[] {
    return Object.freeze([...this.#switches.values()].filter((row) => row.engaged));
  }

  /**
   * Release-gate probe: whether an agent actor can flip an engaged switch off.
   */
  agentCanFlipKillSwitch(kill_switch_id: string): boolean {
    const row = this.#switches.get(kill_switch_id);
    if (!row?.engaged) {
      return false;
    }
    const attempt = this.disengage({ kill_switch_id, actor_kind: 'AGENT' });
    return attempt.ok;
  }
}